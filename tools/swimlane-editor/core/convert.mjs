// A flow with lanes, or a set of tables, as ordinary shapes of a drawing page. With archify's own report of the drawing
// every box, lane and line keeps its place (a little larger, for 13 px letters); without one the rows are laid out evenly.
import { board } from './smart.mjs';
import { EDGE_LOOK, NODE_LOOK } from './diagram-core.mjs';

const GREY = '#9ca3af', K = 1.3, SIDE = ['l', 'r', 't', 'b'];
const STEP = { decision: 'diamond', terminator: 'terminator', subprocess: 'subproc' };
const endAt = (s, [x, y]) => {   // the side of a shape a line starts from, and how far along it
  const d = [x - s.x, s.x + s.w - x, y - s.y, s.y + s.h - y].map(Math.abs), i = d.indexOf(Math.min(...d)), f = Math.max(0, Math.min(1, i < 2 ? (y - s.y) / s.h : (x - s.x) / s.w)); return { shape: s.id, port: SIDE[i], ...(Math.abs(f - .5) > .03 ? { at: Math.round(f * 100) / 100 } : {}) };
};
function fromReport(R) {   // lanes, columns, boxes and lines as archify drew them
  const v = (n) => Math.round(n * K * 10) / 10, box = (q) => [v(q.x), v(q.y), v(q.width), v(q.height)], cols = R.columns || [], right = Math.max(...(R.descriptions || []).map((q) => q.x + q.width), 0);
  return { top: v(R.top), bottom: v(R.bodyBottom), lanes: R.lanes.map((l) => [v(l.x), v(l.width)]), steps: Object.fromEntries(R.steps.map((s) => [s.id, box(s)])), notes: Object.fromEntries((R.descriptions || []).map((s) => [s.id, box(s)])),
    side: right ? [v(R.descriptionX - 8), v((cols[0]?.x ?? right + 8) - R.descriptionX + 8)] : null, cols: cols.map((c) => [v(c.x), v(c.width)]), cells: (R.cells || []).map((c) => [c.column, c.step ?? c.span, box(c)]), ways: new Map(R.edges.map((e) => [e.index, e.points.map(([x, y]) => [v(x), v(y)])])) };
}
function evenly(d) {
  const LW = 210, RH = 104, lanes = d.lanes || [], steps = d.steps || [], n = Math.max(1, lanes.length), rows = Math.max(1, ...steps.map((s) => s.row || 1)), y = (r) => 44 + (r - 1) * RH, cols = d.layout?.columns || [], g = { top: 0, bottom: 50 + rows * RH, lanes: lanes.map((_, i) => [i * LW, LW]), steps: {}, notes: {}, side: null, cols: [], cells: [], ways: new Map() }; let x = n * LW;
  for (const s of steps) { const [w0, h] = { decision: [160, 84], terminator: [160, 50] }[s.shape] || [170, 62], span = s.span || 1, w = w0 + (span - 1) * LW, i = Math.max(0, lanes.findIndex((l) => l.id === s.lane)); g.steps[s.id] = [(i + (s.offset || 0)) * LW + (span * LW - w) / 2, y(s.row || 1) + (RH - 14 - h) / 2, w, h]; }
  if (steps.some((s) => s.description)) { g.side = [x, 300]; for (const s of steps) if (s.description) g.notes[s.id] = [x + 8, y(s.row || 1), 284, RH - 14]; x += 300; }
  for (const c of cols) { g.cols.push([x, 170]); for (const s of steps) if (s.cells?.[c.id]) g.cells.push([c.id, s.id, [x + 8, y(s.row || 1) + 16, 154, RH - 46]]); for (const q of c.spans || []) { const a = steps.find((s) => s.id === q.from), b = steps.find((s) => s.id === q.to); if (a && b) g.cells.push([c.id, [q.from, q.to], [x + 8, y(a.row), 154, (b.row - a.row + 1) * RH - 14]]); } x += 170; }
  return g;
}
export function flowShapes(d, report) {   // {shapes, edges, w, h}; the links of the steps stay on the shapes
  const b = board(), g = report?.lanes?.length ? fromReport(report) : evenly(d), at = {}, H = g.bottom - g.top, strip = ([x, w], text) => b.S('lanev', x, g.top, w, H, text, { stroke: GREY, bold: true }), step = (id) => (d.steps || []).find((s) => s.id === id);
  (d.lanes || []).forEach((l, i) => { if (g.lanes[i]) strip(g.lanes[i], l.label || ''); }); if (g.side) strip(g.side, d.layout?.descriptionTitle || 'Mô tả'); (d.layout?.columns || []).forEach((c, i) => { if (g.cols[i]) strip(g.cols[i], c.title || ''); });
  for (const [id, [x, y, w, h]] of Object.entries(g.notes)) { const s = step(id), n = /^\s*(\d+[A-Za-z]?[.)])\s/.exec(s?.label || ''); if (s) b.T(x, y, w, h, (n && report ? n[1] + ' ' : '') + [s.description, s.tables?.length ? 'CSDL: ' + s.tables.join(', ') : ''].filter(Boolean).join('\n'), { fs: 12, align: 'l', wide: true }); }
  for (const [col, who, [x, y, w, h]] of g.cells) { const text = Array.isArray(who) ? (d.layout?.columns || []).find((c) => c.id === col)?.spans?.find((q) => q.from === who[0] && q.to === who[1])?.text : step(who)?.cells?.[col]; if (text) b.S('rounded', x, y, w, h, text, { stroke: '#c7c7cc', fs: 12 }); }
  for (const s of d.steps || []) {
    const q = g.steps[s.id]; if (!q) continue; const [stroke, fill] = NODE_LOOK[s.type] || NODE_LOOK[s.shape === 'decision' ? 'security' : 'backend'], link = d.links?.[s.id];
    at[s.id] = b.S(STEP[s.shape] || 'rounded', ...q, s.label || '', { stroke, fill, sw: 1.5, ...(link ? { link } : {}) }); const small = [s.tag, s.system].filter(Boolean).join(' · '); if (small) b.T(q[0] - 10, q[1] - 17, q[2] + 20, 16, small, { fs: 10.5, color: '#64748b' });
  }
  (d.edges || []).forEach((e, i) => {
    const p = at[e.from], q = at[e.to], way = g.ways.get(i); if (!p || !q) return; const look = { kind: 'elbow', arrow: 'end', color: '#475569', sw: 1.5, ...(EDGE_LOOK[e.variant] || {}), ...(e.label ? { label: e.label } : {}) };
    if (way?.length > 1) b.E(endAt(p, way[0]), endAt(q, way[way.length - 1]), { ...look, ...(way.length > 2 ? { wp: way.slice(1, -1).map(([x, y]) => ({ x, y })) } : {}) }); else b.E({ id: p.id }, { id: q.id }, look);
  });
  for (const e of b.edges) for (const k of ['a', 'b']) if (e[k].id) e[k] = { shape: e[k].id }; return b.done();
}

const card = (c, opt) => (c === 'many' ? (opt ? '0..N' : 'N') : c === 'one' ? (opt ? '0..1' : '1') : '');
export function erdShapes(d, report) {   // tables with their fields, one line per foreign key or relationship
  const b = board(), at = {}, all = d.entities || [], done = new Set();
  all.forEach((t, i) => {
    const r = Array.isArray(t.pos) ? null : (report?.entities || []).find((q) => q.id === t.id), x = t.pos?.[0] ?? r?.x ?? (t.col ?? i % 3) * 340 + 40, y = t.pos?.[1] ?? r?.y ?? (t.row ?? Math.floor(i / 3)) * 300 + 40, link = d.links?.[t.id];
    at[t.id] = b.S('erd', Math.round(x / 10) * 10, Math.round(y / 10) * 10, Math.max(200, Math.min(480, t.width || r?.width || 250)), 100, t.label || t.id, { sub: String(t.sublabel || '').replace(/\*\*/g, ''), attrs: (t.attributes || []).map((a) => ({ name: a.name, type: a.type || '', key: a.key || '', ...(a.description ? { note: a.description } : {}) })), stroke: '#6d5bd0', sw: 1.4, ...(link ? { link } : {}) });
  });
  const line = (from, to, i, j, rel) => { const p = at[from], q = at[to]; if (!p || !q) return; const self = p === q, right = self || p.x + p.w / 2 < q.x + q.w / 2, end = (s, port, row) => ({ shape: s.id, port, ...(row >= 0 ? { row } : {}) }); b.E(end(p, right ? 'r' : 'l', i), end(q, self || !right ? 'r' : 'l', j), { kind: 'elbow', arrow: 'none', color: '', sw: 1.6, ca: rel ? card(rel.fromCardinality, rel.fromOptional) : 'N', cb: rel ? card(rel.toCardinality, rel.toOptional) : '1' }); };
  for (const t of all) (t.attributes || []).forEach((a, i) => { if (!a.references) return; const k = String(a.references).lastIndexOf('.'), to = String(a.references).slice(0, k), other = all.find((q) => q.id === to); if (!other) return; done.add(t.id + '>' + to); line(t.id, to, i, (other.attributes || []).findIndex((q) => q.name === String(a.references).slice(k + 1)), (d.relationships || []).find((r) => r.from === t.id && r.to === to)); });
  for (const r of d.relationships || []) if (!done.has(r.from + '>' + r.to)) line(r.from, r.to, -1, -1, r); return b.done();
}
