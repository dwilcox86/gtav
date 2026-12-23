// Draws the tree, and handles zoom, pan and the overview.
import { layout, LANES } from './layout.js';
import { icon } from './icons.js';
import { esc, STATE_ICON, STATE_NAME, TYPE_NAME, LANE_NAME } from './text.js';
const $ = id => document.getElementById(id);

export function createTree(ctx) {
  const { engine } = ctx, scroll = $('scroll'), world = $('world'), sizer = $('sizer'), svg = $('edges'), host = $('nodes'), mini = $('mini');
  let L = null, zoom = 1, userZoom = false, narrow = false, sel = null, fresh = new Set();
  const letters = i => i.characters.map(c => `<i class="lane-${c}">${c[0].toUpperCase()}</i>`).join('');

  function cardHTML(i, n, v) {
    const s = v.status(i.id), name = ctx.nameOf(i, v), hid = L.hidden.get(i.id);
    const un = ctx.unlocksOf(i, v), max = Math.max(2, Math.floor((n.w - 60) / 23)), show = un.length > max ? un.slice(0, max - 1) : un;
    const canTick = !i.isGroup && !i.count && ['available', 'in-progress', 'completed'].includes(s);
    const pct = i.count ? 100 * v.count(i.id) / i.count : i.isGroup ? groupPct(i, v) : 0;
    const badge = i.requiredFor100Percent ? '<span class="hundred" title="Counts towards 100%">100%</span>' : i.countsTowards100 ? `<span class="hundred" title="Counts towards 100%: ${i.countsTowards100}">${/\d+/.test(i.countsTowards100) ? 'any ' + i.countsTowards100.match(/\d+/)[0] : 'any 5'}</span>` : '';
    return `<article class="card${i.isGroup || i.count ? ' group' : ''} lane-${i.lane} ${s}${sel === i.id ? ' sel' : ''}${fresh.has(i.id) ? ' fresh' : ''}" data-id="${i.id}" style="left:${n.x}px;top:${n.y}px;width:${n.w}px;height:${n.h}px">
<button class="open" data-open="${i.id}" aria-label="${esc(name)}, ${TYPE_NAME[i.type]}, ${STATE_NAME[s]}"><span class="meta"><span class="who">${letters(i)}</span>${TYPE_NAME[i.type]}</span><span class="name">${esc(name)}</span></button>
${canTick ? `<button class="state" data-tick="${i.id}" aria-label="${s === 'completed' ? 'Mark as not done' : 'Mark as done'}: ${esc(name)}">${icon(s === 'in-progress' ? 'play' : 'check')}</button>` : `<span class="state">${icon((i.isGroup || i.count) && ['available', 'in-progress'].includes(s) ? 'right' : STATE_ICON[s])}</span>`}
<div class="foot">${show.map(u => `<button class="u ${u.when}" data-unlock="${u.id}" data-from="${i.id}" aria-label="Unlocks: ${esc(u.label)}">${icon(u.category)}</button>`).join('')}${un.length > show.length ? `<span class="more">+${un.length - show.length}</span>` : ''}${i.count ? `<span class="n">${v.count(i.id)} of ${i.count}</span>` : i.isGroup ? `<span class="n">${engine.children(i.id).filter(c => v.isDone(c.id)).length} of ${engine.children(i.id).length}</span>` : ''}${badge}</div>
${pct > 0 && pct < 100 ? `<div class="prog"><i style="width:${pct}%"></i></div>` : ''}${hid ? `<button class="hid" data-hidden="${i.id}">${hid.length} hidden above</button>` : ''}</article>`;
  }
  const groupPct = (g, v) => { const k = engine.children(g.id).filter(c => v.status(c.id) !== 'unavailable'); return k.length ? 100 * k.filter(c => v.isDone(c.id)).length / k.length : 0; };

  function relayout(keep, full) {
    const v = ctx.view(), anchor = keep && nearest();
    narrow = innerWidth <= 820; $('app').classList.toggle('narrow', narrow);
    L = layout(engine, { visible: i => ctx.visible(i, v), collapsed: ctx.collapsed(), narrow, width: scroll.clientWidth });
    if (narrow && !userZoom) zoom = 1; else if (!userZoom && (!sel || full)) zoom = fitZoom();
    svg.setAttribute('width', L.width); svg.setAttribute('height', L.height); world.style.width = L.width + 'px'; world.style.height = L.height + 'px';
    $('lanes').innerHTML = narrow ? '' : LANES.map(([l]) => `<span class="lane-${l}" data-x="${L.lanes[l].x}" data-w="${L.lanes[l].w}">${LANE_NAME[l]}</span>`).join('');
    draw(v); applyZoom();
    if (anchor && L.nodes.has(anchor.id)) scroll.scrollTop = L.nodes.get(anchor.id).y * zoom - anchor.dy;
    $('empty').hidden = L.nodes.size > 0 || L.acts.some(a => a.count);
  }
  function draw(v = ctx.view()) {
    host.innerHTML = L.acts.map(a => {
      const st = ctx.actStats(a.id, v);
      return `<button class="act" data-act="${a.id}" aria-expanded="${a.open}" style="top:${a.y}px" ${a.count ? '' : 'disabled'}><span>${icon('right')}<strong>${a.number}. ${esc(ctx.actName(a, v))}</strong><em>${a.count ? esc(ctx.actSub(a, v)) : 'Nothing matches the filters here'}</em></span><b>${st.done} of ${st.all} done</b></button>` +
        engine.items.filter(i => i.act === a.id && L.nodes.has(i.id)).sort((p, q) => L.nodes.get(p.id).y - L.nodes.get(q.id).y || L.nodes.get(p.id).x - L.nodes.get(q.id).x).map(i => cardHTML(i, L.nodes.get(i.id), v)).join('');
    }).join('');
    svg.innerHTML = L.paths.map(p => `<path d="${p.d}" class="${p.via ? 'via ' : ''}${v.isDone(p.from) ? 'lit ' : ''}" data-a="${p.from}" data-b="${p.to}"/>`).join('');
    light(sel); drawMini();
  }
  // Highlights the direct connections of one card, or the whole chain that leads to it.
  function light(id, chain = true) {
    const on = new Set();
    if (id) { const up = x => { for (const p of L.paths) if (p.to === x && !on.has(p)) { on.add(p); if (chain) up(p.from); } }; up(id); L.paths.forEach(p => { if (p.from === id) on.add(p); }); }
    [...svg.children].forEach((el, k) => el.classList.toggle('hot', on.has(L.paths[k])));
  }
  const fitZoom = () => Math.min(1.15, Math.max(.55, scroll.clientWidth / L.width));
  function applyZoom() {
    world.style.transform = `scale(${zoom})`; sizer.style.width = L.width * zoom + 'px'; sizer.style.height = L.height * zoom + 90 + 'px'; placeLanes(); drawMini();
    const z = $('zoom-label'); if (z) z.textContent = Math.round(zoom * 100) + '%';
  }
  function placeLanes() { const off = Math.max(0, (scroll.clientWidth - L.width * zoom) / 2) - scroll.scrollLeft; for (const s of $('lanes').children) { s.style.left = off + s.dataset.x * zoom + 'px'; s.style.width = s.dataset.w * zoom + 'px'; } }
  function setZoom(z, cx = scroll.clientWidth / 2, cy = scroll.clientHeight / 2) {
    z = Math.min(2, Math.max(.3, z)); const off = () => Math.max(0, (scroll.clientWidth - L.width * zoom) / 2);
    const wx = (scroll.scrollLeft + cx - off()) / zoom, wy = (scroll.scrollTop + cy) / zoom; zoom = z; userZoom = true; applyZoom(); scroll.scrollLeft = wx * zoom + off() - cx; scroll.scrollTop = wy * zoom - cy; placeLanes();
  }
  const nearest = () => { let best = null; const top = scroll.scrollTop / zoom; if (L) for (const n of L.nodes.values()) if (n.y >= top && (!best || n.y < best.y)) best = n; return best && { id: best.id, dy: best.y * zoom - scroll.scrollTop }; };
  const smooth = () => matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
  function goTo(id) { const n = L.nodes.get(id); if (!n) return false; const off = Math.max(0, (scroll.clientWidth - L.width * zoom) / 2); scroll.scrollTo({ top: n.y * zoom - scroll.clientHeight * .35, left: (n.x + n.w / 2) * zoom + off - scroll.clientWidth / 2, behavior: smooth() }); return true; }
  function goAct(id) { const a = L.acts.find(a => a.id === id); if (a) scroll.scrollTo({ top: a.y * zoom - 8, behavior: smooth() }); }

  // Overview
  function drawMini() {
    if (!L || mini.hidden) return; const v = ctx.view(), w = mini.clientWidth, h = mini.clientHeight, r = devicePixelRatio || 1; if (!w) return;
    mini.width = w * r; mini.height = h * r; const g = mini.getContext('2d'); g.scale(r, r); const sx = (w - 8) / L.width, sy = h / L.height, css = getComputedStyle(document.documentElement), col = {}; LANES.forEach(([l]) => col[l] = css.getPropertyValue('--' + l));
    g.font = '600 10px "Archivo Variable", sans-serif'; for (const a of L.acts) { g.fillStyle = 'rgba(244,244,242,.12)'; g.fillRect(0, a.y * sy, w, Math.max(2, 46 * sy)); }
    for (const n of L.nodes.values()) { const i = engine.byId.get(n.id), s = v.status(n.id); g.globalAlpha = { locked: .28, unavailable: .12, conditional: .5, completed: .5 }[s] ?? 1; g.fillStyle = s === 'completed' ? '#8FA88B' : col[i.lane]; g.fillRect(4 + n.x * sx, n.y * sy, Math.max(3, n.w * sx), Math.max(2, n.h * sy)); }
    g.globalAlpha = 1; for (const a of L.acts) { g.fillStyle = '#F4F4F2'; g.fillText(a.number, 4, a.y * sy + 10); }
    const y = scroll.scrollTop / zoom * sy, vh = scroll.clientHeight / zoom * sy; g.strokeStyle = '#EEFF41'; g.lineWidth = 1.5; g.fillStyle = 'rgba(238,255,65,.08)'; const x = narrow ? 1 : Math.max(1, 4 + scroll.scrollLeft / zoom * sx), vw = Math.min(w - x - 1, scroll.clientWidth / zoom * sx); g.fillRect(x, y, vw, vh); g.strokeRect(x, y + .75, vw, Math.max(4, vh - 1.5));
  }
  const miniGo = e => { const b = mini.getBoundingClientRect(); scroll.scrollTop = (e.clientY - b.top) / b.height * L.height * zoom - scroll.clientHeight / 2; };
  mini.addEventListener('pointerdown', e => { mini.setPointerCapture(e.pointerId); miniGo(e); }); mini.addEventListener('pointermove', e => { if (e.buttons) miniGo(e); });

  let raf = 0; scroll.addEventListener('scroll', () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; placeLanes(); drawMini(); }); }, { passive: true });
  scroll.addEventListener('wheel', e => { if (!e.ctrlKey && !e.metaKey) return; e.preventDefault(); const b = scroll.getBoundingClientRect(); setZoom(zoom * Math.exp(-e.deltaY * .004), e.clientX - b.left, e.clientY - b.top); }, { passive: false });
  // Drag to pan with a mouse; touch keeps native scrolling, with two fingers to zoom.
  let drag = null, moved = false;
  scroll.addEventListener('pointerdown', e => { moved = false; if (e.pointerType === 'mouse' && e.button === 0) drag = { x: e.clientX, y: e.clientY, l: scroll.scrollLeft, t: scroll.scrollTop }; });
  addEventListener('pointermove', e => { if (!drag) return; const dx = e.clientX - drag.x, dy = e.clientY - drag.y; if (!moved && Math.hypot(dx, dy) < 5) return; moved = true; scroll.classList.add('drag'); scroll.scrollLeft = drag.l - dx; scroll.scrollTop = drag.t - dy; });
  addEventListener('pointerup', () => { drag = null; scroll.classList.remove('drag'); });
  scroll.addEventListener('click', e => { if (moved) { e.stopPropagation(); e.preventDefault(); moved = false; } }, true);
  let pinch = null; const span = t => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
  scroll.addEventListener('touchstart', e => { if (e.touches.length === 2) pinch = { d: span(e.touches), z: zoom }; }, { passive: true });
  scroll.addEventListener('touchmove', e => { if (!pinch || e.touches.length !== 2) return; e.preventDefault(); const b = scroll.getBoundingClientRect(); setZoom(pinch.z * span(e.touches) / pinch.d, (e.touches[0].clientX + e.touches[1].clientX) / 2 - b.left, (e.touches[0].clientY + e.touches[1].clientY) / 2 - b.top); }, { passive: false });
  scroll.addEventListener('touchend', () => { pinch = null; }); host.addEventListener('pointerover', e => { const c = e.target.closest('.card'); if (e.pointerType === 'mouse' && !drag) light(c ? c.dataset.id : sel, true); });
  // Opening the details drawer narrows the stage; keep the zoom and slide the chosen card into view instead of shrinking everything.
  let winW = innerWidth, stageW = 0; new ResizeObserver(() => { if (!L || !scroll.clientWidth) return; const same = innerWidth === winW && !narrow; winW = innerWidth; if (Math.abs(scroll.clientWidth - stageW) < 3) return drawMini(); stageW = scroll.clientWidth; if (!same) return relayout(true); applyZoom(); inView(sel); }).observe(scroll);
  function inView(id) { const n = L.nodes.get(id); if (!n) return; const l = n.x * zoom, r = (n.x + n.w) * zoom, m = 24; if (r + m > scroll.scrollLeft + scroll.clientWidth) scroll.scrollLeft = r + m - scroll.clientWidth; else if (l - m < scroll.scrollLeft) scroll.scrollLeft = l - m; }

  return { relayout, draw, goTo, goAct, light, setZoom, get zoom() { return zoom; }, fit() { userZoom = false; relayout(true, true); }, select(id) { host.querySelector('.card.sel')?.classList.remove('sel'); sel = id; if (id) host.querySelector(`[data-id="${CSS.escape(id)}"]`)?.classList.add('sel'); light(id); }, setFresh(ids) { fresh = new Set(ids); }, has: id => L.nodes.has(id), drawMini, focus(sel) { host.querySelector(sel)?.focus({ preventScroll: true }); } };
}
