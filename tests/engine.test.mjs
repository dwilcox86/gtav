import test from 'node:test'; import assert from 'node:assert/strict';
import { load, playthrough } from '../scripts/lib.mjs';
import { cleanProfile, createStore } from '../app/js/store.js';
const E = load(), P = (done = [], x = {}) => ({ done: Object.fromEntries(done.map(d => [d, 1])), doing: {}, counts: {}, actions: {}, choices: {}, recent: [], ...x });
const st = (id, p, s) => E.view(p, s).status(id);
const upTo = (id, picks = {}) => { const r = E.pathTo(id, P(), picks), p = P(r.missions, { counts: r.counts, actions: Object.fromEntries(r.actions.map(a => [a, true])) }); return p; };

test('only the prologue is open at the start', () => { const v = E.view(P()); assert.deepEqual(E.items.filter(i => ['available', 'in-progress', 'conditional'].includes(v.status(i.id))).map(i => i.id), ['prologue']); });
test('story alone reaches every ending, for every approach', () => {
  for (const jewel of ['loud', 'smart']) for (const merryweather of ['freighter', 'offshore']) for (const bureau of ['fire', 'roof']) for (const bigscore of ['subtle', 'obvious']) for (const [ending, id] of [['a', 'something-sensible'], ['b', 'the-times-come'], ['c', 'the-third-way']]) {
    const r = playthrough(E, { jewel, merryweather, bureau, bigscore, ending }, 'original', { only: E.isMain }); assert.ok(r.reached.has(id), JSON.stringify({ jewel, merryweather, bureau, bigscore, ending })); } });
test('choosing an approach rules out the other, and a rival heist still opens the next act', () => {
  const p = upTo('the-jewel-store-job-smart', { jewel: 'smart' }); p.done['the-jewel-store-job-smart'] = 1;
  assert.equal(st('the-jewel-store-job-loud', p), 'unavailable'); assert.equal(st('carbine-rifles', p), 'unavailable'); assert.equal(st('mr-philips', p), 'available'); });
test('undecided approaches stay open', () => { const p = upTo('carbine-rifles'); assert.equal(st('carbine-rifles', p), 'available'); assert.equal(st('bz-gas-grenades', p), 'available'); });
test('endings remove the right character', () => {
  const p = upTo('the-third-way'); p.done['minor-turbulence'] = 1;
  assert.equal(st('the-civil-border-patrol', { ...p, done: { ...p.done, 'something-sensible': 1 } }), 'unavailable');
  assert.equal(st('mrs-philips', { ...p, done: { ...p.done, 'something-sensible': 1 } }), 'unavailable');
  assert.equal(st('mrs-philips', { ...p, done: { ...p.done, 'the-third-way': 1 } }), 'available');
  assert.equal(st('yoga', { ...p, done: { ...p.done, 'the-times-come': 1 } }), 'unavailable'); });
test('Epsilon Tracts need the last Epsilon mission and the message', () => {
  const p = upTo('unknowing-the-truth'); assert.equal(st('c-epsilon-tracts', p), 'locked'); p.done['unknowing-the-truth'] = 1; assert.equal(st('c-epsilon-tracts', p), 'conditional'); p.actions['tract-text'] = true; assert.equal(st('c-epsilon-tracts', p), 'available'); });
test('characters are locked out during parts of the story', () => {
  const p = upTo('mr-philips'); assert.equal(st('exercising-demons-michael', p), 'conditional'); p.done['mr-philips'] = p.done['trevor-philips-industries'] = p.done['crystal-maze'] = p.done['friends-reunited'] = 1; assert.equal(st('exercising-demons-michael', p), 'available'); });
test('Simeon is missable', () => { const p = upTo('the-jewel-store-job-loud'); assert.equal(st('re-simeon', p), 'available'); p.done['the-jewel-store-job-loud'] = 1; assert.equal(st('re-simeon', p), 'unavailable'); });
test('collectible and property thresholds', () => { const p = upTo('far-out'); p.done['far-out'] = 1; p.counts['c-spaceship-parts'] = 49; assert.equal(st('the-final-frontier', p), 'locked'); p.counts['c-spaceship-parts'] = 50; assert.equal(st('the-final-frontier', p), 'available');
  const q = upTo('nervous-ron'); q.done['nervous-ron'] = 1; assert.equal(st('g-arms-air', q), 'locked'); q.done['p-hangar'] = 1; assert.equal(st('g-arms-air', q), 'available'); });
test('version-specific content', () => { const p = P(['prologue', 'franklin-and-lamar']); assert.equal(st('c-peyote', p, { edition: 'original' }), 'unavailable'); assert.equal(st('c-peyote', p, { edition: 'enhanced' }), 'available'); });
test('out-of-order progress produces a warning and changes nothing', () => { const p = P(['blitz-play']); const w = E.view(p).warnings(); assert.equal(w[0].id, 'blitz-play'); assert.deepEqual(Object.keys(p.done), ['blitz-play']); });
test('two approaches at once produce a warning', () => { const p = upTo('mr-philips'); p.done['the-jewel-store-job-loud'] = p.done['the-jewel-store-job-smart'] = 1; assert.ok(E.view(p).warnings().some(w => w.kind === 'choice')); });
test('official and total completion are separate', () => { const p = P([...['prologue', 'yoga']]); const v = E.view(p); assert.equal(v.official().categories[0].done, 1); assert.equal(v.total().done, 2); });
test('marking up to any mission leaves no warnings', () => { for (const i of E.items) if (!i.isGroup && i.id !== 'the-last-one' && i.id !== 'c-golden-peyote') { const v = E.view(upTo(i.id), { edition: 'returning' }); assert.deepEqual(v.warnings(), [], i.id); assert.ok(['available', 'completed', 'conditional'].includes(v.status(i.id)), i.id + ' ' + v.status(i.id)); } });
test('store: undo, profiles, export and import', async () => {
  let saved = null; const A = { load: async () => saved, save: async d => { saved = structuredClone(d); } }, s = await createStore(E, A);
  await s.change('x', n => { n.done.prologue = 1; }); assert.equal(saved.profiles[0].progress.done.prologue, 1); await s.undo(); assert.equal(s.profile.progress.done.prologue, undefined);
  await s.change('x', n => { n.done.prologue = 1; n.counts['c-letter-scraps'] = 12; }); const text = s.exportText(); await s.add('Second'); assert.deepEqual(s.profile.progress.done, {}); const { profile, dropped } = cleanProfile(JSON.parse(text), E); assert.equal(dropped, 0); assert.equal(profile.progress.counts['c-letter-scraps'], 12);
  const again = await createStore(E, A); assert.equal(again.profiles.length, 2); });
test('import drops anything unrecognised', () => { const { profile, dropped } = cleanProfile({ progress: { done: { prologue: 1, nope: 1, '__proto__x': 1 }, counts: { 'c-letter-scraps': 999 }, choices: { jewel: 'sideways' } }, settings: { edition: 'xbox' } }, E); assert.deepEqual(profile.progress.done, { prologue: 1 }); assert.deepEqual(profile.progress.counts, {}); assert.equal(dropped, 4); assert.equal(profile.settings.edition, 'enhanced'); });
