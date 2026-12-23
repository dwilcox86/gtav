// node scripts/validate.mjs: checks the database. Exits 1 on any error.
import { load, playthrough } from './lib.mjs';
import { refs } from '../app/js/engine.js';
const E = load(), D = E.data, errors = [], warns = [];
const err = m => errors.push(m);
const src = new Set(D.sources.map(s => s.id)), unl = new Set(D.unlocks.map(u => u.id));
const seen = new Set(), names = new Map();
const types = new Set(['mission', 'property', 'collectible', 'group', 'any', 'all', 'version', 'completion100', 'propertyCount', 'eventCount', 'action', 'uncertain', 'time']);
const checkReq = (r, where) => {
  if (!types.has(r.type)) err(`${where}: unknown requirement type ${r.type}`);
  for (const id of refs(r)) if (!E.byId.has(id)) err(`${where}: broken reference ${id}`);
  if (r.type === 'collectible' && r.min > (E.byId.get(r.id)?.count ?? 0)) err(`${where}: needs more ${r.id} than exist`);
  r.of?.forEach(x => checkReq(x, where));
};
for (const i of E.items) {
  if (seen.has(i.id)) err(`duplicate id ${i.id}`); seen.add(i.id);
  if (!i.parent) { if (names.has(i.name)) err(`duplicate name ${i.name}`); names.set(i.name, i.id); }
  if (!i.prerequisites.length && i.id !== 'prologue') err(`${i.id}: missing prerequisites`);
  if (!i.sources.length) err(`${i.id}: no source`);
  if (!i.description) err(`${i.id}: no description`);
  if (!D.acts.some(a => a.id === i.act)) err(`${i.id}: unknown act`);
  for (const s of i.sources) if (!src.has(s.source)) err(`${i.id}: unknown source ${s.source}`);
  for (const u of i.unlocks) { if (!unl.has(u.id)) err(`${i.id}: unknown unlock ${u.id}`); if (!['immediate', 'action', 'relevant'].includes(u.when)) err(`${i.id}: bad unlock timing`); }
  if (i.parent && !E.byId.get(i.parent)?.isGroup) err(`${i.id}: parent is not a group`);
  if (i.approach && !D.approaches.find(a => a.id === i.approach.group)?.options.some(o => o.id === i.approach.option)) err(`${i.id}: unknown approach`);
  [...i.prerequisites, ...i.additionalConditions, ...(i.expires || [])].forEach(r => checkReq(r, i.id));
}
const used = new Set(E.items.flatMap(i => i.unlocks.map(u => u.id)));
for (const u of D.unlocks) { if (!used.has(u.id)) err(`unlock ${u.id} is never granted`); if (u.target && !E.byId.has(u.target)) err(`unlock ${u.id}: broken target`); }
for (const c of D.completion.categories) { c.requirements?.forEach(q => checkReq(q.requirement, 'completion/' + q.id)); if (c.requirements && c.requirements.length !== c.target) err(`completion ${c.id}: ${c.requirements.length} listed, target ${c.target}`); }
for (const w of D.completion.weightings) if (Object.values(w.weights).reduce((a, b) => a + b) !== 100) err(`weighting ${w.id} does not add to 100`);
for (const r of D.recommendations) { [...r.showWhen, ...r.hideWhen].forEach(q => checkReq(q, 'rec/' + r.id)); if (r.target && !E.byId.has(r.target)) err(`rec ${r.id}: broken target`); }
// cycles
const color = {}; const visit = (id, path) => {
  if (color[id] === 2) return; if (color[id] === 1) return err('dependency cycle: ' + [...path.slice(path.indexOf(id)), id].join(' > '));
  color[id] = 1; const i = E.byId.get(id); i.prerequisites.flatMap(refs).filter(x => E.byId.has(x)).forEach(x => visit(x, [...path, id])); color[id] = 2;
}; E.items.forEach(i => visit(i.id, []));
// an item should never sit in an earlier act than something it needs
const actNo = id => D.acts.findIndex(a => a.id === E.byId.get(id).act);
for (const i of E.items) if (!i.parent) for (const r of i.prerequisites) for (const x of refs(r)) if (actNo(x) > actNo(i.id)) err(`${i.id} is in an earlier act than its prerequisite ${x}`);
// reachability over every combination of choices
if (!errors.length) {
  const combos = D.approaches.reduce((a, g) => a.flatMap(c => g.options.map(o => ({ ...c, [g.id]: o.id }))), [{}]);
  const reached = new Set();
  for (const c of combos) { const r = playthrough(E, c, 'returning'); r.reached.forEach(x => reached.add(x)); const v = E.view(r.p, { edition: 'returning' }); if (v.official().percent !== 100) err(`choices ${JSON.stringify(c)} cannot reach 100%`); if (v.warnings().length) err(`choices ${JSON.stringify(c)} produce warnings`); }
  for (const i of E.items) if (!i.isGroup && !reached.has(i.id)) err(`unreachable: ${i.id}`);
  console.log(`${combos.length} choice combinations played to the end`);
}
const by = {}; E.items.forEach(i => by[i.verificationStatus] = (by[i.verificationStatus] || 0) + 1);
console.log(`${E.items.length} records, ${D.unlocks.length} unlocks, ${D.sources.length} sources. Verification:`, by);
if (errors.length) { console.error(errors.length + ' errors\n- ' + errors.join('\n- ')); process.exit(1); }
console.log('Database is valid.');
