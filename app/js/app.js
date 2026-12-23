import { createEngine, DATA_FILES } from './engine.js';
import { createStore, cleanProfile } from './store.js';
import { createTree } from './tree.js';
import { createPanels } from './panels.js';
import { icon } from './icons.js';
import { esc, KIND, CATEGORY_NAME, WHEN_NAME, TYPE_NAME, STATE_NAME, STATE_ICON } from './text.js';
const $ = id => document.getElementById(id), app = $('app');

const EDITIONS = { original: 'Original (PS3, Xbox 360)', special: 'Special or Collector\'s Edition (PS3, Xbox 360)', enhanced: 'PS4, Xbox One, PC or later', returning: 'PS4, Xbox One, PC or later, as a returning player' };
start().catch(e => { console.error(e); $('empty').hidden = false; $('empty').textContent = 'The mission data did not load. Check your connection and refresh the page.'; });

async function start() {
  const data = Object.fromEntries(await Promise.all(DATA_FILES.map(async f => { const r = await fetch(new URL(`../data/${f}.json`, import.meta.url)); if (!r.ok) throw new Error(f + ' ' + r.status); return [f, await r.json()]; })));
  const engine = createEngine(data), store = await createStore(engine), unl = new Map(data.unlocks.map(u => [u.id, u]));
  const filters = { kinds: new Set(), chars: new Set(), acts: new Set(), flags: new Set() }, revealed = new Set();
  let cache = null, tab = 'next', open = null, returnTo = null;

  const ctx = {
    engine, store, EDITIONS,
    view: () => cache ||= engine.view(store.profile.progress, store.profile.settings),
    spoilerFree: () => store.profile.settings.spoilerFree,
    masked: (i, v) => store.profile.settings.spoilerFree && !revealed.has(i.id) && ['locked', 'unavailable'].includes(v.status(i.id)) && ['main', 'side'].includes(KIND(i)),
    nameOf: (i, v) => ctx.masked(i, v) ? `${i.characters.length === 1 ? i.characters[0][0].toUpperCase() + i.characters[0].slice(1) + ': ' : ''}later ${KIND(i) === 'main' ? 'mission' : 'side mission'}` : i.name,
    unlocksOf: (i, v) => i.unlocks.map(u => ({ ...unl.get(u.id), when: u.when, label: ctx.masked(i, v) ? CATEGORY_NAME[unl.get(u.id).category] : unl.get(u.id).name })),
    collapsed: () => { const c = store.profile.ui.collapsed; return filters.acts.size ? Object.fromEntries(Object.entries(c).filter(([k]) => !filters.acts.has(k))) : c; },
    actStats: (a, v) => { const l = engine.items.filter(i => i.act === a && !i.isGroup && v.status(i.id) !== 'unavailable'); return { all: l.length, done: l.filter(i => v.isDone(i.id)).length }; },
    actName: (a, v) => ctx.spoilerFree() && a.number > 1 && !engine.items.some(i => i.act === a.id && engine.isMain(i) && !['locked', 'unavailable'].includes(v.status(i.id))) ? 'Later in the story' : a.name,
    actSub: (a, v) => ctx.actName(a, v) === a.name ? a.subtitle : '',
    filtered: () => Object.values(filters).some(s => s.size),
    visible(i, v) {
      const f = filters, k = i.isGroup ? engine.children(i.id) : [i];
      if (f.kinds.size && !f.kinds.has(KIND(i))) return false;
      if (f.chars.size && !i.characters.some(c => f.chars.has(c))) return false;
      if (f.acts.size && !f.acts.has(i.act)) return false;
      if (f.flags.has('available') && !k.some(x => ['available', 'in-progress'].includes(v.status(x.id)))) return false;
      if (f.flags.has('incomplete') && ['completed', 'unavailable'].includes(v.status(i.id))) return false;
      const off = i.requiredFor100Percent || i.countsTowards100;
      if (f.flags.has('official') && !f.flags.has('optional') && !off) return false;
      if (f.flags.has('optional') && !f.flags.has('official') && off) return false;
      if (f.flags.has('unlocks') && !i.unlocks.length) return false;
      return true;
    }
  };
  const tree = createTree(ctx), panels = createPanels(ctx);

  // ---- rendering
  function renderSide() { $('side').innerHTML = `<div class="seg" role="tablist">${[['next', 'Next'], ['progress', 'Progress'], ['filters', 'Filters']].map(([k, l]) => `<button role="tab" data-tab="${k}" aria-selected="${(tab === 'tree' ? 'next' : tab) === k}">${l}${k === 'filters' && ctx.filtered() ? ' (on)' : ''}</button>`).join('')}</div>` + (tab === 'progress' ? panels.progress() : tab === 'filters' ? panels.filters(filters) : panels.next()); }
  function renderTop() {
    const u = store.undoLabel();
    $('top-actions').innerHTML = `<button class="btn icon" data-undo ${u ? '' : 'disabled'} aria-label="${u ? 'Undo: ' + esc(u) : 'Nothing to undo'}" title="${u ? 'Undo: ' + esc(u) : 'Nothing to undo'}">${icon('undo')}</button><button class="btn icon wide" data-dialog="help" aria-label="How to read the tree" title="How to read the tree">${icon('info')}</button><button class="btn" data-dialog="settings">${icon('profile')}<span class="wide">${esc(store.profile.name)}</span><span class="sr">Playthrough and settings</span></button>`;
    $('tabs').innerHTML = [['tree', 'Tree', 'tree'], ['next', 'Next', 'next'], ['progress', 'Progress', 'dash'], ['filters', ctx.filtered() ? 'Filters on' : 'Filters', 'filter']].map(([k, l, ic]) => `<button data-tab="${k}" aria-current="${(app.dataset.tab || 'tree') === k}">${icon(ic)}${l}</button>`).join('');
  }
  function renderPanel() {
    const p = $('panel'); if (!open) { p.hidden = true; tree.select(null); return; }
    const top = p.scrollTop, same = p.dataset.key === open.key; p.dataset.key = open.key;
    p.innerHTML = open.kind === 'item' ? panels.item(open.id) : open.kind === 'unlock' ? panels.unlock(open.id, open.from) : panels.hiddenList(open.id, open.ids);
    p.hidden = false; p.scrollTop = same ? top : 0; const base = open.kind === 'unlock' ? open.from : open.id, i = engine.byId.get(base); tree.select(i?.parent || base);
  }
  function show(o) { if (!open) returnTo = document.activeElement?.closest?.('[data-id]')?.dataset.id; open = { ...o, key: o.kind + o.id }; renderPanel(); $('p-title')?.focus({ preventScroll: true }); }
  function close() { open = null; renderPanel(); if (returnTo) tree.focus(`[data-open="${returnTo}"]`); returnTo = null; }
  const openItem = id => show({ kind: 'item', id });
  function refresh(full) { cache = null; renderTop(); renderSide(); if (full || ctx.filtered()) tree.relayout(true); else tree.draw(); if (open) renderPanel(); }
  store.subscribe(why => { if (why !== 'progress') tree.setFresh([]); refresh(why !== 'progress'); if (why === 'profile') { openProgressActs(); tree.relayout(); jump(); } });

  // ---- progress
  let toastT; function toast(text, action, label = 'Undo') { const t = $('toast'); t.innerHTML = `<span>${text}</span>${action ? `<button>${label}</button>` : ''}`; if (action) t.querySelector('button').onclick = () => { t.classList.remove('on'); action(); }; t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), action ? 7000 : 3500); }
  async function undo() { tree.setFresh([]); const l = await store.undo(); if (l) toast(`Undone: ${esc(l)}`); }
  async function change(label, fn, quiet) {
    const focus = document.activeElement, sel = focus?.dataset && Object.entries(focus.dataset).map(([k, v]) => `[data-${k}="${CSS.escape(v)}"]`).join(''), inPanel = $('panel').contains(focus);
    const old = structuredClone(store.profile.progress); let opened = [];
    await store.change(label, n => { fn(n); opened = engine.diff(old, n, store.profile.settings); const top = opened.filter(id => !engine.byId.get(id).parent || engine.byId.get(id).key); if (top.length) n.recent = top; tree.setFresh(opened.map(id => engine.byId.get(id).parent || id)); });
    if (sel) (inPanel ? $('panel') : document).querySelector(sel)?.focus({ preventScroll: true });
    if (quiet) return;
    const v = ctx.view(), names = store.profile.progress.recent.filter(id => opened.includes(id)).map(id => ctx.nameOf(engine.byId.get(id), v));
    toast(esc(label) + (names.length ? `. Now open: ${esc(names.slice(0, 3).join(', '))}${names.length > 3 ? ` and ${names.length - 3} more` : ''}` : ''), undo);
  }
  const nameOf = id => ctx.nameOf(engine.byId.get(id), ctx.view());
  function complete(id) { const i = engine.byId.get(id); return change(`${nameOf(id)} done`, n => { if (i.count) n.counts[id] = i.count; else n.done[id] = Date.now(); delete n.doing[id]; if (i.approach) n.choices[i.approach.group] ||= i.approach.option; }); }
  const uncomplete = id => change(`${nameOf(id)} marked as not done`, n => { delete n.done[id]; const a = engine.byId.get(id).approach; if (a && !engine.byGroup[a.group].some(x => n.done[x.id] || n.doing[x.id])) delete n.choices[a.group]; });
  const setCount = (id, c) => { const i = engine.byId.get(id); c = Math.max(0, Math.min(i.count, Math.round(+c) || 0)); if (c !== ctx.view().count(id)) return change(`${nameOf(id)}: ${c} of ${i.count}`, n => { n.counts[id] = c; }, c < i.count); };

  function upTo(id, includeSelf) {
    const picks = {}, p = store.profile.progress; const i = engine.byId.get(id);
    const body = () => { const r = engine.pathTo(id, p, picks), v = ctx.view(); return { r, html: `<h2>${includeSelf ? 'Mark what comes before' : `Mark progress up to ${esc(ctx.nameOf(i, v))}`}</h2><p class="soft">This marks ${r.missions.length} ${r.missions.length === 1 ? 'thing' : 'things'} as done${Object.keys(r.counts).length ? ', and fills in the collectibles it needs' : ''}. ${includeSelf ? '' : `${esc(ctx.nameOf(i, v))} itself stays open.`} You can undo it.</p>${r.groups.map(g => { const a = data.approaches.find(a => a.id === g); return `<label class="f">${esc(a.name)}: which approach did you use?<select data-pick="${g}">${a.options.map(o => `<option value="${o.id}" ${picks[g] === o.id ? 'selected' : ''}>${esc(o.name)}</option>`).join('')}</select></label>`; }).join('')}<h3>Will be marked</h3><div class="list">${r.missions.map(m => esc(ctx.nameOf(engine.byId.get(m), v))).join('<br>') || 'Nothing: everything before it is already done.'}</div><div class="foot"><button class="btn" data-cancel>Cancel</button><button class="btn main" data-ok>Mark as done</button></div>` }; };
    const d = $('dialog'); let cur; const draw = () => { cur = body(); d.innerHTML = cur.html; }; draw(); if (!d.open) d.showModal();
    d.onchange = e => { if (e.target.dataset.pick) { picks[e.target.dataset.pick] = e.target.value; draw(); } };
    d.onclick = e => { if (e.target.closest('[data-cancel]') || e.target === d) d.close(); if (e.target.closest('[data-ok]')) { d.close(); const r = cur.r; change(`Progress marked up to ${nameOf(id)}`, n => { r.missions.forEach(m => { n.done[m] ||= Date.now(); delete n.doing[m]; const a = engine.byId.get(m).approach; if (a) n.choices[a.group] ||= a.option; }); for (const [k, c] of Object.entries(r.counts)) n.counts[k] = Math.max(n.counts[k] || 0, c); r.actions.forEach(a => { n.actions[a] = true; }); }).then(() => { openProgressActs(); tree.relayout(true); tree.goTo(engine.byId.get(id).parent || id); }); } };
  }

  // ---- navigation
  function currentAct() { const v = ctx.view(), all = engine.mainTargets(v), last = all.reduce((m, i) => i.act > m ? i.act : m, ''), t = all.find(i => i.act === last); return t ? { act: t.act, id: t.id } : { act: v.isDone('prologue') ? 'act7' : 'act1', id: null }; }
  function openProgressActs() { const c = store.profile.ui.collapsed; if (Object.keys(c).length) { delete c[currentAct().act]; return; } const n = data.acts.find(a => a.id === currentAct().act).number; for (const a of data.acts) c[a.id] = a.number !== n && a.number !== n + 1; store.ui(() => {}); }
  function setTab(t) { app.dataset.tab = t; if (t !== 'tree') tab = t; renderTop(); renderSide(); if (t !== 'tree') $('side').scrollTop = 0; else tree.drawMini(); }
  function jump() { const c = currentAct(); if (store.profile.ui.collapsed[c.act]) { store.ui(u => { u.collapsed[c.act] = false; }); tree.relayout(); } if (innerWidth <= 820) setTab('tree'); if (!c.id || !tree.goTo(c.id)) tree.goAct(c.act); }
  function reveal(id) {
    const i = engine.byId.get(id), base = i.parent || id, b = engine.byId.get(base); if (innerWidth <= 820) setTab('tree');
    if (!ctx.visible(b, ctx.view())) { for (const s of Object.values(filters)) s.clear(); toast('Filters cleared to show it'); }
    if (store.profile.ui.collapsed[b.act]) store.ui(u => { u.collapsed[b.act] = false; });
    renderTop(); renderSide(); tree.relayout(true); requestAnimationFrame(() => { tree.goTo(base); tree.select(base); });
  }

  // ---- search
  const index = engine.items.map(i => ({ i, name: i.name.toLowerCase(), text: [i.name, i.chain, TYPE_NAME[i.type], ...i.characters, ...i.rewards.map(r => r.text), ...i.unlocks.map(u => unl.get(u.id).name), i.parent ? engine.byId.get(i.parent).name : ''].join(' ').toLowerCase().replace(/[’']/g, '') }));
  const q = $('q'), res = $('results'); let hit = -1; $('q-icon').innerHTML = icon('search');
  function search() {
    const w = q.value.toLowerCase().replace(/[’']/g, '').split(/\s+/).filter(Boolean); hit = -1; if (!w.length) { res.hidden = true; q.setAttribute('aria-expanded', 'false'); return; }
    const v = ctx.view(), found = index.filter(x => !ctx.masked(x.i, v) && w.every(t => x.text.includes(t))).sort((a, b) => w.every(t => b.name.includes(t)) - w.every(t => a.name.includes(t)) || a.i.order - b.i.order).slice(0, 30);
    res.innerHTML = found.length ? found.map((x, k) => { const why = w.every(t => x.name.replace(/'/g, '').includes(t)) ? '' : x.i.unlocks.map(u => unl.get(u.id).name).find(n => w.some(t => n.toLowerCase().includes(t))); return `<button role="option" id="r${k}" class="lane-${x.i.lane}" data-hit="${x.i.id}"><span>${esc(x.i.name)}</span><small>${STATE_NAME[v.status(x.i.id)]}</small><small>${TYPE_NAME[x.i.type]}${why ? ', opens ' + esc(why) : ''}</small></button>`; }).join('') : `<p>No matches${ctx.spoilerFree() ? '. Spoiler-free mode leaves out missions you have not reached' : ''}.</p>`;
    res.hidden = false; q.setAttribute('aria-expanded', 'true');
  }
  q.addEventListener('input', search); q.addEventListener('focus', search);
  q.addEventListener('keydown', e => { const b = [...res.querySelectorAll('button')]; if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (!b.length) return; hit = (hit + (e.key === 'ArrowDown' ? 1 : -1) + b.length) % b.length; b.forEach((x, k) => x.classList.toggle('on', k === hit)); b[hit].scrollIntoView({ block: 'nearest' }); q.setAttribute('aria-activedescendant', 'r' + hit); } else if (e.key === 'Enter' && b.length) b[Math.max(0, hit)].click(); else if (e.key === 'Escape') { res.hidden = true; q.blur(); } });

  // ---- dialogs
  function settings() {
    const p = store.profile, d = $('dialog');
    d.innerHTML = `<h2>Playthrough and settings</h2><label class="f">Current playthrough<select data-switch>${store.profiles.map(x => `<option value="${esc(x.id)}" ${x.id === p.id ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select></label><label class="f">Name<input type="text" maxlength="40" value="${esc(p.name)}" data-rename></label><div class="acts"><button class="btn" data-add>${icon('plus')}New playthrough</button><button class="btn" data-export>${icon('export')}Export</button><button class="btn" data-import>${icon('upload')}Import</button><input type="file" accept="application/json,.json" hidden data-file></div>
<h3>Game</h3><label class="f">Version you are playing<select data-set="edition">${Object.entries(EDITIONS).map(([k, l]) => `<option value="${k}" ${p.settings.edition === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label><label class="f">How to weight official completion<select data-set="weighting">${data.completion.weightings.map(w => `<option value="${w.id}" ${p.settings.weighting === w.id ? 'selected' : ''}>${esc(w.name)}</option>`).join('')}</select></label>
<label class="tick" style="margin-top:12px"><input type="checkbox" data-spoil ${p.settings.spoilerFree ? 'checked' : ''}><span>Spoiler-free mode<small>Hides names, unlocks and descriptions of missions you have not reached</small></span></label>
<h3>Start over</h3><div class="acts" style="padding:0"><button class="btn danger" data-reset>Reset this playthrough</button><button class="btn danger" data-remove ${store.profiles.length < 2 ? 'disabled' : ''}>${icon('trash')}Delete it</button></div><p class="muted" style="margin-top:12px">Progress is saved in this browser only. Export a copy to move it to another device.</p><div class="foot"><button class="btn" data-dialog="help">How to read the tree</button><button class="btn main" data-cancel>Done</button></div>`;
    if (!d.open) d.showModal(); let arm = null;
    d.onchange = async e => { const t = e.target; if ('switch' in t.dataset) { await store.switchTo(t.value); settings(); } else if ('rename' in t.dataset) { if (t.value.trim()) { await store.rename(t.value.trim()); settings(); } } else if (t.dataset.set) await store.setting(t.dataset.set, t.value); else if ('spoil' in t.dataset) await store.setting('spoilerFree', t.checked);
      else if ('file' in t.dataset && t.files[0]) { try { const raw = JSON.parse(await t.files[0].text()); if (raw?.app !== 'gtav-mission-flow') throw 0; const { profile, dropped } = cleanProfile(raw, engine); await store.add(profile.name + ' (imported)', profile); d.close(); toast(`Imported ${esc(profile.name)}${dropped ? `. ${dropped} entries were not recognised and were left out` : ''}`); } catch { toast('That file is not a Mission Flow export. Nothing was changed.'); } } };
    d.onclick = async e => { const t = e.target.closest('button'); if (e.target === d || t?.matches('[data-cancel]')) return d.close(); if (!t) return;
      if (t.matches('[data-add]')) { await store.add(`Playthrough ${store.profiles.length + 1}`); settings(); d.querySelector('[data-rename]').select(); } else if (t.matches('[data-export]')) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([store.exportText()], { type: 'application/json' })); a.download = `gtav-${store.profile.name.replace(/[^\w-]+/g, '-').toLowerCase()}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); } else if (t.matches('[data-import]')) d.querySelector('[data-file]').click();
      else if (t.matches('[data-reset],[data-remove]')) { const what = t.matches('[data-reset]') ? 'reset' : 'remove'; if (arm !== what) { arm = what; t.textContent = what === 'reset' ? 'Reset: press again to confirm' : 'Delete for good: press again'; return; } d.close(); if (what === 'reset') { await store.reset(); await store.ui(u => { u.collapsed = {}; }); openProgressActs(); tree.relayout(); jump(); toast('Playthrough reset', undo); } else { await store.remove(); toast('Playthrough deleted'); } } };
  }
  function help() {
    const d = $('dialog'), card = (s, l) => `<div class="key-row"><span class="card lane-michael ${s}"><span class="state">${icon(s === 'available' ? 'circle' : STATE_ICON[s])}</span></span><span>${l}</span></div>`;
    d.innerHTML = `<h2>How to read the tree</h2><p class="soft">The story runs from top to bottom. A line means the mission below needs the one above. Missions on the same level can be done in any order. Press the circle on a card to mark it done; press the card for details.</p><h3>Cards</h3><div class="cols">${card('available', 'Available')}${card('in-progress', 'In progress')}${card('completed', 'Completed')}${card('locked', 'Locked')}${card('conditional', 'Conditional: one more step, or a wait')}${card('unavailable', 'Ruled out on this save')}</div><h3>Unlock icons</h3><div class="key-row"><span class="u">${icon('activity')}</span>${WHEN_NAME.immediate}</div><div class="key-row"><span class="u action">${icon('activity')}</span>${WHEN_NAME.action}</div><div class="key-row"><span class="u relevant">${icon('activity')}</span>${WHEN_NAME.relevant}</div><div class="cols" style="margin-top:8px">${Object.entries(CATEGORY_NAME).map(([k, l]) => `<div class="key-row"><span class="u">${icon(k)}</span>${l}</div>`).join('')}</div><h3>Moving around</h3><p class="soft">Scroll or drag to move. Hold Ctrl and scroll, or pinch, to zoom. Press / to search.</p><h3>Accuracy</h3><p class="soft">Every record lists its sources and whether they agree. Links that could not be confirmed are marked, not guessed. This is an unofficial fan project, not connected with Rockstar Games. Icons are Bootstrap Icons (MIT).</p><div class="foot"><button class="btn main" data-cancel>Close</button></div>`;
    if (!d.open) d.showModal(); d.onchange = null; d.onclick = e => { if (e.target === d || e.target.closest('[data-cancel]')) d.close(); };
  }

  // ---- tools
  $('tools').innerHTML = `<button class="btn" data-jump>${icon('jump')}My progress</button><button class="btn icon" data-zoom="1.2" aria-label="Zoom in" title="Zoom in">${icon('plus')}</button><button class="btn icon" data-zoom=".83" aria-label="Zoom out" title="Zoom out">${icon('minus')}</button><button class="btn" data-fit title="Fit to width"><span id="zoom-label">100%</span><span class="sr">, fit to width</span></button><button class="btn icon" data-mini aria-label="Overview" title="Overview" aria-pressed="true">${icon('map')}</button>${document.fullscreenEnabled ? `<button class="btn icon" data-full aria-label="Full screen" title="Full screen">${icon('full')}</button>` : ''}`;
  function setMini(on) { $('mini').hidden = !on; app.classList.toggle('has-mini', on); document.querySelector('[data-mini]').setAttribute('aria-pressed', on); if (on) tree.drawMini(); }

  // ---- one listener for every button
  document.addEventListener('click', e => {
    if (!e.target.closest('.search')) res.hidden = true;
    const t = e.target.closest('button'); if (!t || t.closest('#dialog') && !t.dataset.dialog) return; const d = t.dataset, v = ctx.view();
    if (d.open) openItem(d.open);
    else if (d.tick) v.isDone(d.tick) ? uncomplete(d.tick) : complete(d.tick);
    else if (d.undone) uncomplete(d.undone);
    else if (d.start) change(`${nameOf(d.start)} started`, n => { n.doing[d.start] = true; const a = engine.byId.get(d.start).approach; if (a) n.choices[a.group] ||= a.option; });
    else if (d.stop) change(`${nameOf(d.stop)} not started`, n => { delete n.doing[d.stop]; });
    else if (d.unlock) show({ kind: 'unlock', id: d.unlock, from: d.from });
    else if (d.hidden) { const ids = [...hiddenOf(d.hidden)]; show({ kind: 'hidden', id: d.hidden, ids }); }
    else if (d.unhide) reveal(d.unhide);
    else if (d.go) { openItem(d.go); if (innerWidth > 820) { const b = engine.byId.get(d.go).parent || d.go; if (tree.has(b)) tree.goTo(b); } }
    else if (d.show) { if (innerWidth <= 820) { open = null; renderPanel(); } reveal(d.show); }
    else if (d.hit) { res.hidden = true; q.value = ''; q.blur(); openItem(d.hit); if (innerWidth > 820) reveal(d.hit); }
    else if ('close' in d) close();
    else if (d.upto) upTo(d.upto); else if (d.fix) upTo(d.fix, true);
    else if (d.reveal) { revealed.add(d.reveal); if (ctx.spoilerFree()) engine.byId.get(d.reveal).spoilerLevel = 1; refresh(); }
    else if (d.count) setCount(d.count, v.count(d.count) + +d.by);
    else if (d.choice) change(d.opt ? `${data.approaches.find(a => a.id === d.choice).name}: ${t.querySelector('strong').textContent}` : 'Choice cleared', n => { if (d.opt) n.choices[d.choice] = d.opt; else delete n.choices[d.choice]; });
    else if (d.act) { store.ui(u => { u.collapsed[d.act] = !u.collapsed[d.act]; }); tree.relayout(); tree.focus(`[data-act="${d.act}"]`); }
    else if (d.tab) setTab(d.tab);
    else if (d.filter) { const s = d.filter === 'flag' ? filters.flags : filters[d.filter]; s.has(d.val) ? s.delete(d.val) : s.add(d.val); if (d.filter === 'acts' && s.has(d.val)) store.ui(u => { u.collapsed[d.val] = false; }); renderSide(); renderTop(); tree.relayout(true); document.querySelector(`[data-filter="${d.filter}"][data-val="${d.val}"]`)?.focus(); }
    else if ('clearfilters' in d) { Object.values(filters).forEach(s => s.clear()); renderSide(); renderTop(); tree.relayout(true); }
    else if ('undo' in d) undo(); else if ('jump' in d) jump(); else if (d.zoom) tree.setZoom(tree.zoom * d.zoom); else if ('fit' in d) tree.fit(); else if ('mini' in d) setMini($('mini').hidden);
    else if ('full' in d) document.fullscreenElement ? document.exitFullscreen() : app.requestFullscreen().catch(() => toast('Full screen is not available here'));
    else if (d.dialog === 'settings') settings(); else if (d.dialog === 'help') help();
  });
  function hiddenOf(id) { const up = new Set(), walk = r => { if (r.of) r.of.forEach(walk); else if (r.id && engine.byId.has(r.id)) { const b = engine.byId.get(r.id).parent || r.id; if (!tree.has(b)) up.add(b); } }; engine.byId.get(id).prerequisites.forEach(walk); return up; }
  document.addEventListener('change', e => { const d = e.target.dataset; if (d.action) change('Condition updated', n => { if (e.target.checked) n.actions[d.action] = true; else delete n.actions[d.action]; }); else if (d.kid) e.target.checked ? complete(d.kid) : uncomplete(d.kid); else if (d.setcount) setCount(d.setcount, e.target.value); });
  addEventListener('keydown', e => { if (e.target.matches('input,select') || $('dialog').open) return; if (e.key === '/') { e.preventDefault(); q.focus(); } else if (e.key === 'Escape' && open) close(); else if (e.key === '+' || e.key === '=') tree.setZoom(tree.zoom * 1.2); else if (e.key === '-') tree.setZoom(tree.zoom * .83); });
  // Unlock tooltips, for mouse and keyboard
  const tip = $('tip'); function tipFor(b) { const u = unl.get(b.dataset.unlock), i = engine.byId.get(b.dataset.from); tip.innerHTML = `${esc(b.getAttribute('aria-label')?.replace('Unlocks: ', '') || u.name)}<small>${CATEGORY_NAME[u.category]}. ${WHEN_NAME[i.unlocks.find(x => x.id === u.id).when]}</small>`; tip.hidden = false; const r = b.getBoundingClientRect(), w = tip.offsetWidth, h = tip.offsetHeight; tip.style.left = Math.max(8, Math.min(innerWidth - w - 8, r.left + r.width / 2 - w / 2)) + 'px'; tip.style.top = (r.top - h - 8 > 4 ? r.top - h - 8 : r.bottom + 8) + 'px'; }
  for (const [on, off] of [['pointerover', 'pointerout'], ['focusin', 'focusout']]) { document.addEventListener(on, e => { if (e.pointerType === 'touch') return; const b = e.target.closest?.('.foot .u'); if (b) tipFor(b); }); document.addEventListener(off, e => { if (e.target.closest?.('.foot .u')) tip.hidden = true; }); }
  document.fonts?.ready.then(() => tree.drawMini());

  app.dataset.tab = 'tree'; openProgressActs(); setMini(innerWidth > 820); renderTop(); renderSide(); tree.relayout(); jump();
  window.__gtav = { engine, store, ctx }; // for tests and debugging
}
