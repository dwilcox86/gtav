// Details drawer and companion column. Everything here returns HTML; app.js handles the clicks.
import { refs } from './engine.js';
import { icon } from './icons.js';
import { esc, STATE_NAME, STATE_ICON, TYPE_NAME, CATEGORY_NAME, WHEN_NAME, VERIFY, KIND, KIND_NAME, LANE_NAME } from './text.js';

export function createPanels(ctx) {
  const { engine } = ctx, D = engine.data, src = new Map(D.sources.map(s => [s.id, s])), unl = new Map(D.unlocks.map(u => [u.id, u]));
  const link = (id, v) => { const i = engine.byId.get(id); return `<button class="lnk" data-go="${id}">${esc(ctx.nameOf(i, v))}</button>`; };
  const ICON = { met: 'check', unmet: 'circle', never: 'no', pending: 'wait' };

  function reqHTML(r, v) {
    const t = v.test(r), row = (html, inner = '') => `<div class="req ${t}">${icon(ICON[t])}<div>${html}${inner}<span class="sr"> (${{ met: 'done', unmet: 'not done', never: 'no longer possible', pending: 'to confirm' }[t]})</span></div></div>`;
    switch (r.type) {
      case 'mission': return row(link(r.id, v));
      case 'property': return row('Own ' + link(r.id, v));
      case 'group': return row('Finish all of ' + link(r.id, v));
      case 'collectible': return row(`${link(r.id, v)}: ${v.count(r.id)} of ${r.min}`);
      case 'any': return row('Any one of these', r.of.map(x => reqHTML(x, v)).join(''));
      case 'all': return row('All of these', r.of.map(x => reqHTML(x, v)).join(''));
      case 'version': return row('Game version: ' + r.in.map(e => ctx.EDITIONS[e]).join(' or '));
      case 'completion100': return row('100% game completion') + tick('game-100', 'The game shows 100% on my save', v);
      case 'time': return `<div class="req">${icon('challenge')}<div>${esc(r.text)}</div></div>`;
      case 'action': case 'uncertain': return tick(r.id, r.text, v);
      default: return '';
    }
  }
  const tick = (id, text, v) => `<label class="tick"><input type="checkbox" data-action="${id}" ${v.progress.actions[id] ? 'checked' : ''}><span>${esc(text)}</span></label>`;

  const badge100 = i => i.requiredFor100Percent ? 'Needed for 100%' : i.countsTowards100 ? `Counts towards 100% (${i.countsTowards100})` : 'Optional, not needed for 100%';
  const sec = (h, body) => body ? `<section><h3>${h}</h3>${body}</section>` : '';
  const head = (lane, over, title, line) => `<div class="p-head lane-${lane}"><p class="muted">${over}</p><h2 tabindex="-1" id="p-title">${title}</h2><div class="p-line">${line}</div><button class="close" data-close aria-label="Close details">${icon('close')}</button></div>`;
  const pill = s => `<span class="pill ${s}">${icon(STATE_ICON[s])}${STATE_NAME[s]}</span>`;

  function item(id) {
    const i = engine.byId.get(id), v = ctx.view(), s = v.status(id), masked = ctx.masked(i, v), hideText = masked || (ctx.spoilerFree() && i.spoilerLevel > 1 && s !== 'completed');
    const parent = i.parent && engine.byId.get(i.parent), act = D.acts.find(a => a.id === i.act);
    let h = head(i.lane, `${TYPE_NAME[i.type]}${parent ? ', part of ' + link(parent.id, v) : ''}${i.chain ? ', ' + esc(i.chain) : ''}`, esc(ctx.nameOf(i, v)), `${pill(s)}<span>${i.characters.map(c => LANE_NAME[c]).join(', ')}</span><span>Act ${act.number}</span>`);
    h += '<div class="p-body">';
    // actions
    const b = [];
    if (!i.isGroup && !i.count) {
      if (s === 'completed') b.push(`<button class="btn" data-undone="${id}">${icon('undo')}Mark as not done</button>`);
      else if (s !== 'unavailable') {
        b.push(`<button class="btn main" data-tick="${id}">${icon('check')}${i.type === 'property' ? 'I own this' : 'Mark done'}</button>`);
        if (i.type !== 'property') b.push(s === 'in-progress' ? `<button class="btn" data-stop="${id}">Not started</button>` : `<button class="btn" data-start="${id}">${icon('play')}Started</button>`);
      }
    }
    if (!parent) b.push(`<button class="btn" data-show="${id}">${icon('jump')}Show on tree</button>`);
    if (!i.isGroup && s !== 'completed' && s !== 'unavailable' && ['locked', 'conditional'].includes(s)) b.push(`<button class="btn" data-upto="${id}">I am up to here</button>`);
    h += `<div class="acts">${b.join('')}</div>`;
    if (i.count) h += `<section><h3>${v.count(id)} of ${i.count} found${i.threshold ? `. ${i.threshold} needed for 100%` : ''}</h3>${s === 'unavailable' ? '<p class="soft">Not available on this save.</p>' : `<div class="count"><button class="btn icon" data-count="${id}" data-by="-1" aria-label="One fewer">${icon('minus')}</button><input type="number" min="0" max="${i.count}" value="${v.count(id)}" data-setcount="${id}" aria-label="Number found"><button class="btn icon" data-count="${id}" data-by="1" aria-label="One more">${icon('plus')}</button><input type="range" min="0" max="${i.count}" value="${v.count(id)}" data-setcount="${id}" aria-label="Number found, slider"></div>`}</section>`;
    const bl = v.blockers(id); if (bl.length) h += sec('Right now', bl.map(x => `<p class="note"><strong>${esc(x.text)}</strong></p>`).join(''));
    if (masked) h += sec('Hidden', `<p class="soft">Spoiler-free mode hides missions you have not reached. <button class="lnk" data-reveal="${id}">Show this one</button></p>`);
    else if (hideText) h += sec('About', `<p class="soft">The description gives away part of the story. <button class="lnk" data-reveal="${id}">Show it</button></p>`);
    else h += sec('About', `<p class="soft">${esc(i.description)}</p>${i.contentNote ? `<p class="muted" style="margin-top:6px">Content: ${esc(i.contentNote)}</p>` : ''}${i.consequence ? `<p class="note" style="margin-top:10px"><strong>This is permanent.</strong> ${esc(i.consequence)}</p>` : ''}`);
    if (i.decides) h += choice(i.decides, v);
    if (i.isGroup) h += kids(i, v);
    if (['casing-the-jewel-store', 'paleto-score-setup', 'architects-plans', 'planning-the-big-score'].includes(id) && !masked) h += crew(v);
    const pre = i.prerequisites.map(r => reqHTML(r, v)).join('');
    h += sec('Needs first', pre || '<p class="soft">Nothing. This is where the game begins.</p>');
    h += sec('Also needed', i.additionalConditions.map(r => reqHTML(r, v)).join(''));
    if (!masked) {
      const next = engine.items.filter(x => !x.parent && x.id !== id && x.prerequisites.flatMap(refs).includes(id)), M = next.filter(x => ['main', 'side'].includes(KIND(x))), O = next.filter(x => !M.includes(x));
      h += sec('Leads to', M.map(x => `<div class="req">${icon(STATE_ICON[v.status(x.id)])}<div>${link(x.id, v)}</div></div>`).join(''));
      const uns = ctx.unlocksOf(i, v), hit = new Set(uns.map(u => u.target)), extra = O.filter(x => !hit.has(x.id));
      const groups = {}; for (const u of uns) (groups[u.when] ||= []).push(u);
      h += sec('Opens up', ['immediate', 'action', 'relevant'].filter(w => groups[w]).map(w => `<p class="muted" style="margin-top:6px">${WHEN_NAME[w]}</p>` + groups[w].map(u => `<button class="ul" data-unlock="${u.id}" data-from="${id}"><span class="u ${u.when}">${icon(u.category)}</span><span><strong>${esc(u.label)}</strong><small>${CATEGORY_NAME[u.category]}</small></span></button>`).join('')).join('') + extra.map(x => `<div class="req">${icon(STATE_ICON[v.status(x.id)])}<div>${link(x.id, v)}</div></div>`).join(''));
      h += sec('Rewards', i.rewards.map(r => `<p class="soft">${esc(r.text)}</p>`).join('') + (i.price ? `<p class="soft">Earns ${esc(i.income || 'nothing: it is storage')}.</p>` : ''));
      if (['main', 'side'].includes(KIND(i)) && i.type !== 'property-mission') h += sec('Gold medal', i.noGold ? '<p class="soft">This mission has no gold medal.</p>' : i.goldMedalObjectives.length ? `<ul class="gold">${i.goldMedalObjectives.map(g => `<li>${esc(g)}</li>`).join('')}</ul><p class="muted" style="margin-top:6px">From one source. The linked walkthrough has the full list.</p>` : '<p class="soft">Not listed in the sources read for this project. The walkthrough below covers it.</p>');
      h += sec('Good to know', i.recommendedTiming ? `<p class="soft">${esc(i.recommendedTiming)}</p>` : '');
    }
    h += sec('Completion', `<p class="soft">${badge100(i)}${i.adult ? '. Adult content' : ''}</p>`);
    h += sec(`Order: ${VERIFY[i.verificationStatus].toLowerCase()}`, (i.unlockVerification === 'verified' ? '<p class="muted">What it opens is confirmed by two or more sources.</p>' : '') + (i.note ? `<p class="note">${esc(i.note)}</p>` : '') + `<ul class="srcs" style="margin-top:8px">${i.sources.map(srcHTML).join('')}</ul>`);
    return h + '</div>';
  }
  const srcHTML = s => { const o = src.get(s.source); return `<li><a href="${esc(s.url || o.url)}" target="_blank" rel="noopener noreferrer">${esc(s.label ? s.label + ' (PowerPyx)' : o.name)}</a></li>`; };

  function choice(g, v) {
    const a = D.approaches.find(x => x.id === g), cur = v.decision(g);
    return sec('Choose the approach', `<div class="opts">${a.options.map(o => `<button data-choice="${g}" data-opt="${o.id}" aria-pressed="${cur === o.id}"><strong>${o.name}</strong><small>${esc(o.summary)}</small></button>`).join('')}</div>${cur ? `<button class="btn" style="margin-top:8px" data-choice="${g}" data-opt="">Clear choice</button>` : '<p class="muted" style="margin-top:6px">Both stay open until you choose, or mark one as done.</p>'}`);
  }
  function crew(v) {
    const row = c => `<div class="req ${c.recruitedVia && v.isDone(c.recruitedVia) ? 'met' : ''}">${icon(c.recruitedVia ? (v.isDone(c.recruitedVia) ? 'check' : 'circle') : 'character')}<div>${c.recruitedVia ? `<button class="lnk" data-go="${c.recruitedVia}">${esc(c.name)}</button>` : esc(c.name)}, ${c.role}. ${esc(c.note)}</div></div>`;
    return sec('Heist crew', `<p class="muted">Linked names have to be recruited first. Not everyone is offered for every heist, and the ratings here are general knowledge rather than sourced.</p>${D.crew.map(row).join('')}`);
  }
  function kids(g, v) {
    const k = engine.children(g.id), done = k.filter(c => v.isDone(c.id)).length;
    return sec(`${done} of ${k.length} done`, k.map(c => { const s = v.status(c.id), off = s === 'locked' || s === 'unavailable' || s === 'conditional', sub = [c.description, c.rewards.map(r => r.text).join('. ')].filter(Boolean).join('. ').replace(/\.\. /g, '. ');
      return `<div class="tick ${off ? 'off' : ''}"><input type="checkbox" id="k-${c.id}" data-kid="${c.id}" ${v.isDone(c.id) ? 'checked' : ''} ${s === 'unavailable' ? 'disabled' : ''}><label for="k-${c.id}">${esc(c.name)}${c.key ? ' <span class="key">Worth doing</span>' : ''}<small>${esc(sub)}${off ? ` ${STATE_NAME[s]}.` : ''}</small></label><button class="lnk muted" data-go="${c.id}">Details</button></div>`; }).join(''));
  }

  function unlock(id, from) {
    const u = unl.get(id), v = ctx.view(), i = engine.byId.get(from), t = u.target && engine.byId.get(u.target), when = i.unlocks.find(x => x.id === id)?.when, hide = ctx.masked(i, v);
    let h = head(i.lane, CATEGORY_NAME[u.category], esc(hide ? 'Hidden for now' : u.name), `<span>${WHEN_NAME[when]}</span>${t && !hide ? pill(v.status(t.id)) : ''}`) + '<div class="p-body">';
    if (hide) return h + sec('Hidden', `<p class="soft">Spoiler-free mode hides unlocks from missions you have not reached.</p>`) + '</div>';
    h += sec('What it is', `<p class="soft">${esc(u.detail)}</p>`) + sec('Comes from', `<div class="req">${icon(STATE_ICON[v.status(from)])}<div>${link(from, v)}</div></div>`);
    if (t) {
      h += sec('What it needs', [...t.prerequisites, ...t.additionalConditions].map(r => reqHTML(r, v)).join(''));
      h += sec('Rewards', t.rewards.map(r => `<p class="soft">${esc(r.text)}</p>`).join('') + (t.income ? `<p class="soft">Costs $${t.price.toLocaleString('en')}. Earns ${esc(t.income)}.</p>` : ''));
      h += sec('To complete it', `<p class="soft">${t.count ? `Find all ${t.count}${t.threshold ? `; ${t.threshold} are enough for 100%` : ''}.` : t.isGroup ? `Finish all ${engine.children(t.id).length} parts.` : esc(t.description)} ${badge100(t)}.</p><button class="btn" style="margin-top:10px" data-go="${t.id}">Open ${esc(ctx.nameOf(t, v))}</button>`);
    }
    h += sec('Sources', `<ul class="srcs">${i.sources.filter(s => !s.url).map(srcHTML).join('')}</ul>${u.verificationStatus ? `<p class="muted">${VERIFY[u.verificationStatus]}</p>` : ''}`);
    return h + '</div>';
  }

  function hiddenList(id, ids) {
    const i = engine.byId.get(id), v = ctx.view();
    return head(i.lane, 'Hidden from view', `Before ${esc(ctx.nameOf(i, v))}`, '') + `<div class="p-body">${sec('Not shown because of filters or a folded act', ids.map(x => `<div class="req">${icon(STATE_ICON[v.status(x)])}<div>${link(x, v)}</div></div>`).join(''))}<div class="acts"><button class="btn main" data-unhide="${ids[0]}">Show them</button></div></div>`;
  }

  // Companion column
  const row = (i, v, extra = '') => `<button class="lane-${i.lane}" data-go="${i.id}"><i></i><span>${esc(ctx.nameOf(i, v))}</span><small>${extra || TYPE_NAME[i.type]}</small></button>`;
  const some = (list, v, n, label) => list.length ? `<div class="rows">${list.slice(0, n).map(i => row(i, v)).join('')}</div>${list.length > n ? `<p class="muted" style="margin-top:6px">and ${list.length - n} more</p>` : ''}` : `<p class="soft">${label}</p>`;

  function next() {
    const v = ctx.view(), main = engine.mainTargets(v), side = engine.items.filter(i => !i.parent && KIND(i) === 'side' && i.type !== 'assassination' && !engine.isMain(i) && ['available', 'in-progress'].includes(v.status(i.id))), recs = engine.recommendations(v), W = v.warnings();
    let h = '';
    if (ctx.store.saveError) h += `<div class="block"><p class="warnbox">This browser is not letting the page save. Export your progress before you close it.</p></div>`;
    if (W.length) h += `<div class="block"><h2>Check these <small>${W.length}</small></h2>${W.slice(0, 4).map(w => `<div class="warnbox">${esc(w.text)}<br>${w.kind === 'order' ? `<button class="btn" data-fix="${w.id}">Mark what comes before</button> <button class="btn" data-go="${w.id}">Look</button>` : `<button class="btn" data-go="${w.id}">Look</button>`}</div>`).join('')}${W.length > 4 ? `<p class="muted" style="margin-top:8px">and ${W.length - 4} more</p>` : ''}</div>`;
    h += `<div class="block"><h2>Continue the story</h2>${some(main, v, 6, v.official().categories[0].done >= 69 ? 'The main story is finished.' : 'Nothing is open. Check side missions the story needs, such as Pulling Favors.')}</div>`;
    h += `<div class="block"><h2>Suggestions <small>all optional</small></h2>${recs.length ? `<ul class="recs">${recs.slice(0, 7).map(r => `<li><button ${r.target ? `data-go="${r.target}"` : 'disabled'}><strong>${esc(r.title)}</strong><span>${esc(r.why)}</span></button></li>`).join('')}</ul>` : '<p class="soft">Suggestions appear as you progress.</p>'}</div>`;
    h += `<div class="block"><h2>Side missions open now <small>${side.length || ''}</small></h2>${some(side, v, 6, 'None at the moment.')}</div>`;
    const rec = v.progress.recent.map(x => engine.byId.get(x)).filter(i => i && !['locked', 'completed', 'unavailable'].includes(v.status(i.id)));
    if (rec.length) h += `<div class="block"><h2>Just opened</h2>${some(rec, v, 8, '')}</div>`;
    return h;
  }

  function progress() {
    const v = ctx.view(), o = v.official(), t = v.total(), m = (n, a, b, x = '') => `<div class="meter"><span>${n}</span><span>${a} of ${b}${x}</span><div class="bar"><i style="width:${b ? 100 * a / b : 0}%"></i></div></div>`;
    const leaf = engine.items.filter(i => !i.isGroup), open = i => v.status(i.id) === 'available', side = leaf.filter(i => i.type === 'stranger' && v.status(i.id) !== 'unavailable'), cols = leaf.filter(i => i.count && v.status(i.id) !== 'unavailable'), owned = leaf.filter(i => i.type === 'property' && v.isDone(i.id));
    let h = `<div class="block"><h2>Official completion <small>estimate</small></h2><div class="big"><b>${(Math.floor(o.percent * 10) / 10).toFixed(1).replace(/\.0$/, '')}%</b></div>${o.categories.map(c => m(c.name, c.done, c.target, `, worth ${c.weight}%`)).join('')}<p class="muted" style="margin-top:12px">Sources disagree on how the game weights each part. This uses ${esc(o.weighting.name)}. <button class="lnk" data-dialog="settings">Change</button></p></div>`;
    h += `<div class="block"><h2>Everything in the game</h2><div class="big"><b>${Math.floor(t.percent)}%</b></div><p class="muted" style="margin-top:4px">${Math.floor(t.done)} of ${t.all} things you can still do on this save, counted equally</p>${m('Stranger missions', side.filter(i => v.isDone(i.id)).length, side.length)}</div>`;
    const av = leaf.filter(open), AM = av.filter(i => ['main', 'side'].includes(KIND(i))), AA = av.filter(i => KIND(i) === 'activity');
    h += `<div class="block"><h2>Open now</h2><div class="rows">${[['Missions', AM.length], ['Activities', AA.length], ['Random events', av.filter(i => KIND(i) === 'event').length], ['Properties to buy', av.filter(i => i.type === 'property').length]].map(([n, c]) => `<div class="meter" style="margin-top:4px"><span>${n}</span><span>${c}</span></div>`).join('')}</div></div>`;
    h += `<div class="block"><h2>Collectibles</h2><div class="rows">${cols.map(i => row(i, v, `${v.count(i.id)} of ${i.count}`)).join('')}</div></div>`;
    h += `<div class="block"><h2>Properties owned <small>${owned.length || ''}</small></h2>${owned.length ? `<div class="rows">${owned.map(i => row(i, v, '$' + i.price.toLocaleString('en'))).join('')}</div>` : '<p class="soft">None yet. Businesses go on sale after Nervous Ron.</p>'}</div>`;
    return h;
  }

  function filters(f) {
    const chip = (k, val, label, on, lane) => `<button class="chip ${lane ? 'lane-' + lane : ''}" data-filter="${k}" data-val="${val}" aria-pressed="${on}">${lane ? '<i></i>' : ''}${label}</button>`, v = ctx.view();
    return `<div class="block"><h2>Show only</h2><div class="chips">${[['available', 'Available now'], ['incomplete', 'Not finished'], ['official', 'Needed for 100%'], ['optional', 'Optional'], ['unlocks', 'Opens something up']].map(([k, l]) => chip('flag', k, l, f.flags.has(k))).join('')}</div></div>
<div class="block"><h2>Type</h2><div class="chips">${Object.entries(KIND_NAME).map(([k, l]) => chip('kinds', k, l, f.kinds.has(k))).join('')}</div></div>
<div class="block"><h2>Character</h2><div class="chips">${['franklin', 'michael', 'trevor'].map(c => chip('chars', c, LANE_NAME[c], f.chars.has(c), c)).join('')}</div></div>
<div class="block"><h2>Act</h2><div class="chips">${D.acts.map(a => chip('acts', a.id, `${a.number}. ${esc(ctx.actName(a, v))}`, f.acts.has(a.id))).join('')}</div></div>
<div class="block"><button class="btn" data-clearfilters ${ctx.filtered() ? '' : 'disabled'}>Clear filters</button><p class="muted" style="margin-top:10px">Dashed lines and "hidden above" tags mark steps that a filter has taken out.</p></div>`;
  }
  return { item, unlock, hiddenList, next, progress, filters };
}
