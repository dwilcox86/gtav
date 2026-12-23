// Progression engine. Pure logic: no DOM, no storage. Used by the app, the validator and the tests.

export const STATUS = ['locked', 'available', 'in-progress', 'completed', 'unavailable', 'conditional'];
export const ENTITY_FILES = ['missions', 'activities', 'random-events', 'collectibles', 'properties'];
export const DATA_FILES = [...ENTITY_FILES, 'unlocks', 'characters', 'acts', 'approaches', 'completion', 'recommendations', 'crew', 'sources'];

export function emptyProgress() {
  return { done: {}, doing: {}, counts: {}, actions: {}, choices: {}, recent: [] };
}

export function createEngine(data) {
  const items = ENTITY_FILES.flatMap(f => data[f]).sort((a, b) => a.order - b.order);
  const byId = new Map(items.map(i => [i.id, i]));
  const kids = new Map();
  for (const i of items) if (i.parent) (kids.get(i.parent) || kids.set(i.parent, []).get(i.parent)).push(i);
  const byGroup = {};
  for (const i of items) if (i.approach) (byGroup[i.approach.group] ||= []).push(i);
  const chars = new Map(data.characters.map(c => [c.id, c]));
  const events = items.filter(i => i.type === 'random-event' && !i.isGroup);
  const businesses = items.filter(i => i.countsTowards100 === 'any 5 businesses' && !i.isGroup);
  const children = id => kids.get(id) || [];

  // A view is one evaluation of one progress object; results are memoised for its lifetime.
  function view(p, settings = {}) {
    const edition = settings.edition || 'enhanced';
    const memo = new Map();

    const count = id => Math.min(p.counts[id] || 0, byId.get(id)?.count ?? Infinity);
    function isDone(id) {
      const i = byId.get(id);
      if (!i) return false;
      if (i.isGroup) { const k = children(id).filter(c => editionOk(c)); return k.length > 0 && k.every(c => isDone(c.id)); }
      if (i.count) return count(id) >= i.count;
      return !!p.done[id];
    }
    const editionOk = i => !i.prerequisites.some(r => r.type === 'version' && !r.in.includes(edition));

    function decision(group) {
      if (p.choices[group]) return p.choices[group];
      const hit = (byGroup[group] || []).find(i => p.done[i.id]) || (byGroup[group] || []).find(i => p.doing[i.id]);
      return hit ? hit.approach.option : null;
    }

    // met | unmet | never | pending
    function test(r) {
      switch (r.type) {
        case 'mission': return isDone(r.id) ? 'met' : status(r.id) === 'unavailable' ? 'never' : 'unmet';
        case 'property': return isDone(r.id) ? 'met' : status(r.id) === 'unavailable' ? 'never' : 'unmet';
        case 'group': return isDone(r.id) ? 'met' : 'unmet';
        case 'collectible': return count(r.id) >= r.min ? 'met' : status(r.id) === 'unavailable' ? 'never' : 'unmet';
        case 'any': { const t = r.of.map(test); return t.includes('met') ? 'met' : t.every(x => x === 'never') ? 'never' : t.includes('pending') ? 'pending' : 'unmet'; }
        case 'all': { const t = r.of.map(test); return t.includes('never') ? 'never' : t.every(x => x === 'met') ? 'met' : t.includes('unmet') ? 'unmet' : 'pending'; }
        case 'version': return r.in.includes(edition) ? 'met' : 'never';
        case 'completion100': return p.actions['game-100'] || official().percent >= 100 ? 'met' : 'unmet';
        case 'propertyCount': return businesses.filter(b => p.done[b.id]).length >= r.min ? 'met' : 'unmet';
        case 'eventCount': return events.filter(e => p.done[e.id]).length >= r.min ? 'met' : 'unmet';
        case 'action': case 'uncertain': return p.actions[r.id] ? 'met' : 'pending';
        case 'time': return 'met';
        default: throw new Error('Unknown requirement type: ' + r.type);
      }
    }
    // Requirements that only ask "has this been done?", without asking whether it still can be.
    const doneReq = r => r.type === 'any' ? r.of.some(doneReq) : r.type === 'all' ? r.of.every(doneReq) : isDone(r.id);

    function characterState(id) {
      const c = chars.get(id);
      if (c.lostAfter && doneReq(c.lostAfter)) return { state: 'lost', text: `${c.name} is no longer playable on this save.` };
      if (!doneReq(c.availableAfter)) return { state: 'locked', text: `${c.name} is not playable yet.` };
      const l = c.lockouts.find(l => doneReq(l.from) && !doneReq(l.until));
      return l ? { state: 'locked', text: l.text } : { state: 'ok' };
    }

    function status(id) {
      if (memo.has(id)) return memo.get(id);
      memo.set(id, 'locked'); // guards against cycles; the validator rejects them anyway
      const s = compute(byId.get(id));
      memo.set(id, s);
      return s;
    }
    function compute(i) {
      if (!i) return 'locked';
      if (i.isGroup) {
        if (isDone(i.id)) return 'completed';
        if (i.prerequisites.some(r => test(r) === 'never')) return 'unavailable';
        const k = children(i.id).map(c => status(c.id));
        const open = k.filter(s => s !== 'unavailable');
        if (!open.length) return 'unavailable';
        const own = i.prerequisites.some(r => test(r) === 'unmet');
        if (open.every(s => s === 'completed')) return 'completed';
        if (open.includes('in-progress') || open.includes('completed')) return 'in-progress';
        if (own) return 'locked';
        if (open.includes('available')) return i.additionalConditions.some(r => test(r) === 'pending') ? 'conditional' : 'available';
        return open.includes('conditional') ? 'conditional' : 'locked';
      }
      if (isDone(i.id)) return 'completed';
      if (i.approach) { const d = decision(i.approach.group); if (d && d !== i.approach.option) return 'unavailable'; }
      if (i.expires?.some(doneReq)) return 'unavailable';
      const pre = i.prerequisites.map(test);
      if (pre.includes('never')) return 'unavailable';
      const cs = (i.startableBy || []).map(characterState);
      if (cs.length && cs.every(c => c.state === 'lost')) return 'unavailable';
      if (p.doing[i.id] || (i.count && count(i.id) > 0)) return 'in-progress';
      if (pre.includes('unmet')) return 'locked';
      if (cs.length && !cs.some(c => c.state === 'ok')) return 'conditional';
      if (lockedOut(i)) return 'conditional';
      if (pre.includes('pending') || i.additionalConditions.some(r => test(r) === 'pending')) return 'conditional';
      return 'available';
    }
    const lockedOut = i => i.lockout && isDone(i.lockout.from) && !isDone(i.lockout.until);

    // Plain-language list of what still stands in the way.
    function blockers(id) {
      const i = byId.get(id), out = [];
      if (i.approach) { const d = decision(i.approach.group); if (d && d !== i.approach.option) out.push({ kind: 'never', text: 'Ruled out by the approach or ending you chose.' }); }
      if (i.expires?.some(doneReq)) out.push({ kind: 'never', text: 'No longer available: the story has moved past it.' });
      const cs = (i.startableBy || []).map(characterState);
      if (cs.length && !cs.some(c => c.state === 'ok')) for (const c of cs) out.push({ kind: c.state === 'lost' ? 'never' : 'wait', text: c.text });
      if (lockedOut(i)) out.push({ kind: 'wait', text: i.lockout.text });
      return out;
    }

    function official() {
      if (memo.has('#official')) return memo.get('#official');
      memo.set('#official', { percent: 0, categories: [] });
      const w = data.completion.weightings.find(x => x.id === settings.weighting) || data.completion.weightings[0];
      let percent = 0;
      const met = r => r.type === 'any' ? r.of.some(met) : r.type === 'all' ? r.of.every(met) : r.type === 'collectible' ? count(r.id) >= r.min : r.type === 'propertyCount' ? businesses.filter(b => p.done[b.id]).length >= r.min : isDone(r.id);
      const categories = data.completion.categories.map(c => {
        const done = c.countOf ? Math.min(c.target, events.filter(e => p.done[e.id]).length) : c.requirements.filter(q => met(q.requirement)).length;
        percent += w.weights[c.id] * done / c.target;
        return { id: c.id, name: c.name, done, target: c.target, weight: w.weights[c.id] };
      });
      const all = categories.every(c => c.done === c.target);
      const r = { percent: all ? 100 : Math.min(99.9, percent), categories, weighting: w };
      memo.set('#official', r);
      return r;
    }

    // Everything trackable, official or not. Content this playthrough has ruled out is left out of the total.
    function total() {
      let done = 0, all = 0;
      for (const i of items) {
        if (i.isGroup) continue;
        if (i.count) { if (status(i.id) !== 'unavailable') { all++; done += count(i.id) / i.count; } continue; }
        const s = status(i.id);
        if (s === 'unavailable') continue;
        all++; if (s === 'completed') done++;
      }
      return { done, all, percent: all ? 100 * done / all : 0 };
    }

    function warnings() {
      const out = [];
      for (const i of items) {
        if (i.isGroup || !(p.done[i.id] || p.doing[i.id] || (i.count && count(i.id) > 0))) continue;
        const missing = missingFor(i);
        if (missing.length) out.push({ id: i.id, kind: 'order', missing, text: `${i.name} is marked, but ${missing.map(m => byId.get(m).name).join(', ')} ${missing.length > 1 ? 'are' : 'is'} not.` });
      }
      for (const g of data.approaches) {
        const opts = new Set((byGroup[g.id] || []).filter(i => p.done[i.id]).map(i => i.approach.option));
        if (p.choices[g.id]) opts.add(p.choices[g.id]);
        if (opts.size > 1) out.push({ id: byGroup[g.id].find(i => p.done[i.id])?.id, kind: 'choice', group: g.id, text: `${g.name}: more than one option is marked. A single playthrough can only use one.` });
      }
      return out;
    }
    // Direct mission prerequisites that a completed item should already have.
    function missingFor(i) {
      const out = [];
      const walk = r => {
        if (r.type === 'mission' || r.type === 'property') { if (!isDone(r.id)) out.push(r.id); }
        else if (r.type === 'all') r.of.forEach(walk);
        else if (r.type === 'any') { if (!r.of.some(doneReq)) walk(r.of[0]); }
      };
      i.prerequisites.forEach(walk);
      return out;
    }

    return { status, isDone, test, count, decision, blockers, official, total, warnings, characterState, doneReq, progress: p, edition };
  }

  // Everything needed to reach a mission. `picks` chooses an option for each undecided approach.
  function pathTo(id, p, picks = {}) {
    const need = new Set(), counts = {}, actions = new Set(), groups = new Set();
    const v = view(p);
    const walk = r => {
      if (r.type === 'mission' || r.type === 'property') add(r.id);
      else if (r.type === 'group') children(r.id).forEach(c => add(c.id));
      else if (r.type === 'collectible') { add(r.id, true); counts[r.id] = Math.max(counts[r.id] || 0, r.min); }
      else if (r.type === 'all') r.of.forEach(walk);
      else if (r.type === 'action' || r.type === 'uncertain') actions.add(r.id);
      else if (r.type === 'any') {
        if (r.of.some(v.doneReq)) return;
        const first = byId.get(r.of[0].id), g = first?.approach?.group;
        if (g && r.of.every(o => byId.get(o.id)?.approach?.group === g)) {
          groups.add(g);
          const want = v.decision(g) || picks[g] || defaultOption(g, r);
          walk(r.of.find(o => byId.get(o.id).approach.option === want) || r.of[0]);
        } else walk(r.of[0]);
      }
    };
    const defaultOption = (g, r) => byId.get(r.of[0].id).approach.option;
    const add = (x, isCount) => {
      if (need.has(x) || v.isDone(x)) return;
      const i = byId.get(x);
      if (!isCount) need.add(x);
      i.prerequisites.forEach(walk); i.additionalConditions.forEach(walk);
    };
    add(id); need.delete(id);
    const target = byId.get(id);
    if (target.approach) groups.delete(target.approach.group);
    return { missions: items.filter(i => need.has(i.id)).map(i => i.id), counts, actions: [...actions], groups: [...groups].filter(g => !v.decision(g)) };
  }

  // What a change in progress opened up.
  function diff(before, after, settings) {
    const a = view(before, settings), b = view(after, settings), out = [];
    for (const i of items) {
      const s0 = a.status(i.id), s1 = b.status(i.id);
      if (['locked', 'unavailable'].includes(s0) && ['available', 'conditional'].includes(s1)) out.push(i.id);
    }
    return out;
  }

  function mainTargets(v) {
    return items.filter(i => isMain(i) && ['available', 'in-progress', 'conditional'].includes(v.status(i.id)));
  }
  const isMain = i => ['story', 'heist', 'heist-prep', 'heist-planning', 'ending'].includes(i.type) || i.id === 'the-hotel-assassination' || i.storyRequired;

  function recommendations(v) {
    const ok = r => r.type === 'mission' || r.type === 'any' || r.type === 'all' ? v.doneReq(r) : v.test(r) === 'met';
    return data.recommendations.filter(r => r.showWhen.every(ok) && !r.hideWhen.some(ok) && (!r.target || !['unavailable', 'locked'].includes(v.status(r.target))));
  }

  return { items, byId, children, byGroup, view, pathTo, diff, mainTargets, isMain, recommendations, data };
}

// Every id a requirement refers to, for drawing connectors and validating.
export function refs(r) {
  if (r.of) return r.of.flatMap(refs);
  return ['mission', 'property', 'collectible', 'group'].includes(r.type) ? [r.id] : [];
}
