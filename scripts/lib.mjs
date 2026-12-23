import fs from 'node:fs';
import { createEngine, DATA_FILES } from '../app/js/engine.js';
export function load() {
  const data = {};
  for (const f of DATA_FILES) data[f] = JSON.parse(fs.readFileSync(new URL(`../app/data/${f}.json`, import.meta.url)));
  return createEngine(data);
}
// Plays everything it can for one set of choices, completing items until nothing changes.
export function playthrough(E, choices, edition, { only, stopAt } = {}) {
  const p = { done: {}, doing: {}, counts: {}, actions: {}, choices: { ...choices }, recent: [] };
  const order = [...E.items.filter(i => !E.isMain(i)), ...E.items.filter(E.isMain)];
  const reached = new Set(); let steps = 0;
  for (;;) {
    let moved = false;
    for (const i of order) {
      if (i.isGroup || (only && !only(i))) continue;
      const v = E.view(p, { edition });
      if (v.isDone(i.id)) continue;
      let s = v.status(i.id);
      if (s === 'conditional') {
        const tick = r => r.type === 'action' || r.type === 'uncertain' ? (p.actions[r.id] = true) : r.of?.forEach(tick);
        i.additionalConditions.forEach(tick); i.prerequisites.forEach(tick);
        s = E.view(p, { edition }).status(i.id);
      }
      if (s !== 'available') continue;
      if (i.count) p.counts[i.id] = i.count; else p.done[i.id] = 1;
      reached.add(i.id); moved = true; steps++;
      if (stopAt === i.id) return { p, reached, steps };
      break; // re-evaluate from the top after each completion, side content first, story last
    }
    if (!moved) return { p, reached, steps };
  }
}
