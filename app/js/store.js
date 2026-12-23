// Profiles and persistence. The adapter is async so a cloud one with the same three methods can replace it.
import { emptyProgress } from './engine.js';
const KEY = 'gtav-flow-v1';

export const localAdapter = {
  async load() { try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; } },
  async save(doc) { localStorage.setItem(KEY, JSON.stringify(doc)); },
  watch(fn) { addEventListener('storage', e => { if (e.key === KEY && e.newValue) { try { fn(JSON.parse(e.newValue)); } catch { /* ignore a bad write */ } } }); }
};

const newId = () => 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const DEFAULT_SETTINGS = { edition: 'enhanced', weighting: 'gtabase', spoilerFree: false };
export const newProfile = name => ({ id: newId(), name, created: new Date().toISOString(), updated: new Date().toISOString(), settings: { ...DEFAULT_SETTINGS }, progress: emptyProgress(), ui: { collapsed: {} } });

const obj = x => (x && typeof x === 'object' && !Array.isArray(x)) ? x : {};
const EDITIONS = ['original', 'special', 'enhanced', 'returning'];

// Accepts anything a file might contain and keeps only what makes sense. Returns { profile, dropped }.
export function cleanProfile(raw, engine) {
  const src = obj(raw), pr = obj(src.progress), p = newProfile(String(src.name || 'Imported').slice(0, 40)); let dropped = 0;
  const known = (o, fn) => Object.fromEntries(Object.entries(obj(o)).filter(([k, v]) => { const ok = fn(k, v); if (!ok) dropped++; return ok; }));
  const item = k => engine.byId.get(k);
  p.progress.done = known(pr.done, (k, v) => v && item(k) && !item(k).isGroup && !item(k).count);
  p.progress.doing = known(pr.doing, (k, v) => v && item(k) && !item(k).isGroup);
  p.progress.counts = known(pr.counts, (k, v) => item(k)?.count && Number.isInteger(v) && v >= 0 && v <= item(k).count);
  p.progress.choices = known(pr.choices, (k, v) => engine.data.approaches.find(a => a.id === k)?.options.some(o => o.id === v));
  p.progress.actions = known(pr.actions, (k, v) => v === true && /^[\w-]{1,60}$/.test(k));
  p.progress.recent = Array.isArray(pr.recent) ? pr.recent.filter(k => typeof k === 'string' && item(k)).slice(0, 60) : [];
  const s = obj(src.settings);
  if (EDITIONS.includes(s.edition)) p.settings.edition = s.edition;
  if (engine.data.completion.weightings.some(w => w.id === s.weighting)) p.settings.weighting = s.weighting;
  p.settings.spoilerFree = s.spoilerFree === true;
  return { profile: p, dropped };
}

export async function createStore(engine, adapter = localAdapter) {
  let doc = await adapter.load();
  if (!doc?.profiles?.length) { const p = newProfile('Playthrough 1'); doc = { version: 1, active: p.id, profiles: [p] }; }
  // Pass stored data through the same cleaning as an import, keeping ids, so an old or damaged save cannot break the page.
  doc.profiles = doc.profiles.map(r => { const { profile } = cleanProfile(r, engine); return { ...profile, id: String(r.id || profile.id), created: r.created || profile.created, updated: r.updated || profile.updated, ui: { collapsed: obj(r.ui?.collapsed), zoom: r.ui?.zoom } }; });
  const undo = new Map(), subs = new Set(); let saveError = false;
  const active = () => doc.profiles.find(p => p.id === doc.active) || doc.profiles[0];
  const persist = async () => { try { await adapter.save(doc); saveError = false; } catch { saveError = true; } };
  const emit = why => subs.forEach(f => f(why));
  adapter.watch?.(d => { if (d?.profiles?.length) { doc = d; emit('external'); } });
  return {
    get profile() { return active(); }, get profiles() { return doc.profiles; }, get saveError() { return saveError; },
    subscribe(f) { subs.add(f); },
    // Every progress change goes through here, so every change can be undone.
    async change(label, fn) {
      const p = active(), before = structuredClone(p.progress), next = structuredClone(p.progress);
      fn(next);
      const stack = undo.get(p.id) || []; stack.push({ label, before }); if (stack.length > 60) stack.shift(); undo.set(p.id, stack);
      p.progress = next; p.updated = new Date().toISOString();
      await persist(); emit('progress'); return { before, after: next };
    },
    undoLabel() { return undo.get(active().id)?.at(-1)?.label; },
    async undo() { const e = undo.get(active().id)?.pop(); if (!e) return null; active().progress = e.before; await persist(); emit('progress'); return e.label; },
    async setting(k, v) { active().settings[k] = v; await persist(); emit('settings'); },
    async ui(fn) { fn(active().ui); await persist(); },
    async switchTo(id) { doc.active = id; await persist(); emit('profile'); },
    async add(name, from) { const p = from || newProfile(name); if (name) p.name = name; doc.profiles.push(p); doc.active = p.id; await persist(); emit('profile'); },
    async rename(name) { active().name = name.slice(0, 40); await persist(); emit('profile'); },
    async reset() { await this.change('Reset playthrough', n => Object.assign(n, emptyProgress())); },
    async remove() { if (doc.profiles.length < 2) return; doc.profiles = doc.profiles.filter(p => p.id !== doc.active); doc.active = doc.profiles[0].id; await persist(); emit('profile'); },
    exportText() { const p = active(); return JSON.stringify({ app: 'gtav-mission-flow', version: 1, exported: new Date().toISOString(), name: p.name, settings: p.settings, progress: p.progress }, null, 2); }
  };
}
