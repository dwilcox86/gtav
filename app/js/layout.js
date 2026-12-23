// Layered, lane-constrained layout. Rows run top to bottom by dependency; each act restarts its rows.
import { refs } from './engine.js';
export const LANES = [['franklin', 1], ['michael', 1], ['trevor', 1], ['multi', 2], ['side', 3]];
const CARD_H = 96, ROW = 130, ACT_H = 58, ACT_GAP = 26, COL_GAP = 14, LANE_GAP = 18, PAD = 14;

export function layout(engine, { visible, collapsed, narrow, width }) {
  const cols = [], lanes = {}; let x = PAD;
  let cardW = 150;
  if (narrow) {
    const n = Math.max(2, Math.floor((width - PAD) / 190));
    cardW = Math.floor((width - 2 * 12 - (n - 1) * COL_GAP) / n); x = 12;
    for (let i = 0; i < n; i++) { cols.push(x); x += cardW + COL_GAP; }
    for (const [l] of LANES) lanes[l] = { from: 0, n };
    x = width;
  } else {
    for (const [l, n] of LANES) { lanes[l] = { from: cols.length, n, x }; for (let i = 0; i < n; i++) { cols.push(x); x += cardW + COL_GAP; } lanes[l].w = x - COL_GAP - lanes[l].x; x += LANE_GAP - COL_GAP; }
    x = x - LANE_GAP + PAD;
  }
  const nodes = new Map(), acts = [];
  const shown = engine.items.filter(i => !i.parent && visible(i));
  // Direct prerequisites, following filtered-out items up to the nearest visible ones.
  const showIds = new Set(shown.map(i => i.id));
  const nodeOf = id => { const i = engine.byId.get(id); return i?.parent ? i.parent : id; };
  const direct = i => [...new Set(i.prerequisites.flatMap(refs).map(nodeOf))].filter(id => id !== i.id);
  const edges = [], hidden = new Map();
  for (const i of shown) {
    const seen = new Set(), hid = [];
    const up = (id, via) => { if (seen.has(id)) return; seen.add(id); if (showIds.has(id)) { edges.push({ from: id, to: i.id, via }); return; } if (!via) hid.push(id); direct(engine.byId.get(id)).forEach(p => up(p, true)); };
    direct(i).forEach(id => up(id, false));
    if (hid.length) hidden.set(i.id, hid);
  }
  const inEdges = new Map(); for (const e of edges) (inEdges.get(e.to) || inEdges.set(e.to, []).get(e.to)).push(e.from);

  let y = narrow ? 8 : 12;
  for (const a of engine.data.acts) {
    const list = shown.filter(i => i.act === a.id);
    const act = { ...a, y, count: list.length, open: !collapsed[a.id] && list.length > 0 };
    acts.push(act); y += ACT_H;
    if (act.open) {
      const ids = new Set(list.map(i => i.id)), depth = new Map();
      const d = id => { if (depth.has(id)) return depth.get(id); depth.set(id, 0); const v = Math.max(-1, ...(inEdges.get(id) || []).filter(p => ids.has(p)).map(d)) + 1; depth.set(id, v); return v; };
      list.forEach(i => d(i.id));
      const side = i => i.lane === 'side' ? 1 : 0;
      const order = [...list].sort((p, q) => depth.get(p.id) - depth.get(q.id) || side(p) - side(q) || p.order - q.order);
      const taken = new Set(), row = new Map(); let rows = 0;
      for (const i of order) {
        const L = lanes[i.lane], par = (inEdges.get(i.id) || []).filter(p => row.has(p));
        let r = Math.max(-1, ...par.map(p => row.get(p).r)) + 1, c = -1;
        const pref = par.map(p => row.get(p).c).filter(k => k >= L.from && k < L.from + L.n);
        for (; c < 0; r++) {
          const free = []; for (let k = L.from; k < L.from + L.n; k++) if (!taken.has(r + ':' + k)) free.push(k);
          if (free.length) { c = pref.find(k => free.includes(k)) ?? free[0]; break; }
        }
        taken.add(r + ':' + c); row.set(i.id, { r, c }); rows = Math.max(rows, r + 1);
        nodes.set(i.id, { id: i.id, x: cols[c], y: y + 12 + r * ROW, w: cardW, h: CARD_H, r, c, act: a.id });
      }
      y += 12 + rows * ROW - (ROW - CARD_H);
    }
    act.end = y; y += ACT_GAP;
  }
  const paths = edges.filter(e => nodes.has(e.from) && nodes.has(e.to)).map(e => ({ ...e, d: route(nodes.get(e.from), nodes.get(e.to)) }));
  // Prerequisites that exist but are not on screen because their act is folded away.
  for (const e of edges) if (nodes.has(e.to) && !nodes.has(e.from)) { const h = hidden.get(e.to) || []; if (!e.via && !h.includes(e.from)) hidden.set(e.to, [...h, e.from]); }
  return { nodes, acts, paths, hidden, lanes, width: x, height: y, cardW };
}

// Orthogonal connector with rounded corners. Long runs travel in the gutter beside the target column.
function route(a, b) {
  const x1 = a.x + a.w / 2, y1 = a.y + a.h, x2 = b.x + b.w / 2, y2 = b.y;
  const near = y2 - y1 < ROW, gap = ROW - CARD_H;
  const jig = ((a.c * 7 + b.c * 3) % 5 - 2) * 3; // small offsets keep parallel runs apart
  if (near && Math.abs(x1 - x2) < 1) return `M${x1} ${y1}V${y2}`;
  if (near) return poly([[x1, y1], [x1, y1 + gap / 2 + jig], [x2, y1 + gap / 2 + jig], [x2, y2]]);
  const gx = b.x - COL_GAP / 2 + jig / 3;
  return poly([[x1, y1], [x1, y1 + gap / 2 + jig], [gx, y1 + gap / 2 + jig], [gx, y2 - gap / 2 + jig], [x2, y2 - gap / 2 + jig], [x2, y2]]);
}
function poly(p) {
  let d = `M${p[0]}`;
  for (let i = 1; i < p.length - 1; i++) {
    const [px, py] = p[i - 1], [cx, cy] = p[i], [nx, ny] = p[i + 1];
    const r = Math.min(7, Math.hypot(cx - px, cy - py) / 2, Math.hypot(nx - cx, ny - cy) / 2);
    const u = (ax, ay) => { const l = Math.hypot(ax - cx, ay - cy) || 1; return [cx + (ax - cx) / l * r, cy + (ay - cy) / l * r]; };
    d += `L${u(px, py)}Q${cx} ${cy} ${u(nx, ny)}`;
  }
  return d + `L${p.at(-1)}`;
}
