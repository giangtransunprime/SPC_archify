// The nine archify diagram types (architecture, workflow, sequence, dataflow, lifecycle, class, tree, timeline, waterfall):
// diagramShapes() draws the content of a document with ordinary shapes, for thumbnails and for taking it apart on a drawing page.
import { board } from './smart.mjs';
import { textWidth, wrapText } from './text.mjs';

export const NODE_LOOK = { frontend: ['#0891b2', '#ecfeff'], backend: ['#059669', '#ecfdf5'], database: ['#7c3aed', '#f5f3ff'], cloud: ['#d97706', '#fffbeb'], security: ['#e11d48', '#fff1f2'], messagebus: ['#ea580c', '#fff7ed'], external: ['#64748b', '#f8fafc'], start: ['#0891b2', '#ecfeff'], active: ['#059669', '#ecfdf5'], waiting: ['#d97706', '#fffbeb'], decision: ['#e11d48', '#fff1f2'], success: ['#059669', '#d1fae5'], failure: ['#e11d48', '#ffe4e6'], neutral: ['#64748b', '#f8fafc'], change: ['#2563eb', '#eff6ff'], alert: ['#e11d48', '#fff1f2'], action: ['#d97706', '#fffbeb'], recovery: ['#059669', '#ecfdf5'], class: ['#059669', '#ecfdf5'], abstract: ['#059669', '#ecfdf5'], interface: ['#0891b2', '#ecfeff'], enum: ['#ea580c', '#fff7ed'], record: ['#7c3aed', '#f5f3ff'], ok: ['#059669', '#a7f3d0'], error: ['#e11d48', '#fecdd3'], cancelled: ['#64748b', '#e2e8f0'], incomplete: ['#d97706', '#fde68a'] };
export const EDGE_LOOK = { emphasis: { color: '#059669', sw: 2.2 }, security: { color: '#e11d48', dstyle: 'dash' }, dashed: { color: '#7c3aed', dstyle: 'dash' }, return: { color: '#64748b', dstyle: 'dash' } };
const look = (t) => { const [stroke, fill] = NODE_LOOK[t] || ['#475569', '#ffffff']; return { stroke, fill }; }, line = (v, label, more) => ({ kind: 'elbow', arrow: 'end', color: '#475569', sw: 1.5, ...(EDGE_LOOK[v] || {}), ...(label ? { label } : {}), ...more });
const words = (n) => [n.label ?? n.title ?? n.name ?? '', n.sublabel, n.tag ? '[' + n.tag + ']' : ''].filter(Boolean).join('\n'), tall = (t, w, fs = 13) => wrapText(t, Math.max(20, w - 16), fs).length * fs * 1.25 + 18;
const day = (v) => { const m = /^(\d{4})-(\d\d)-(\d\d)(?:T(\d\d):(\d\d))?/.exec(v || ''); return m ? [`${m[3]}/${m[2]}/${m[1]}`, m[4] ? `${m[4]}:${m[5]}` : ''] : [String(v || ''), '']; };

const gap = (links, least) => Math.max(least, ...(links || []).map((e) => Math.min(170, textWidth(e.label || '', 12)) + 44));   // room between two boxes for the longest label
function spread(b) {   // two lines between the same boxes run side by side instead of on top of each other
  const pairs = new Map(), get = (id) => b.shapes.find((s) => s.id === id); for (const e of b.edges) if (e.a.shape && e.b.shape) { const k = [e.a.shape, e.b.shape].sort().join(); pairs.set(k, [...(pairs.get(k) || []), e]); }
  for (const list of pairs.values()) if (list.length > 1) list.forEach((e, i) => { const p = get(e.a.shape), q = get(e.b.shape), dx = q.x + q.w / 2 - p.x - p.w / 2, dy = q.y + q.h / 2 - p.y - p.h / 2, flat = Math.abs(dx) > Math.abs(dy), f = (i + 1) / (list.length + 1); e.a.port = flat ? (dx > 0 ? 'r' : 'l') : dy > 0 ? 'b' : 't'; e.b.port = flat ? (dx > 0 ? 'l' : 'r') : dy > 0 ? 't' : 'b'; e.a.at = e.b.at = f; if (e.label && !flat) e.lo = [0, (i - (list.length - 1) / 2) * 24]; });
}

const DRAW = {
  architecture(d, b, at) {
    const W = 190, list = d.components || [], H = Math.max(66, ...list.map((c) => tall(words(c), W))), G = gap(d.connections, 80); let spare = 0;
    for (const c of list) { const grid = Number.isFinite(c.row) && Number.isFinite(c.col), [x, y] = grid ? [c.col * (W + G), c.row * (H + 70)] : Array.isArray(c.pos) ? c.pos : [spare++ * (W + G), -(H + 70)]; at[c.id] = b.S(c.type === 'database' ? 'cylinder' : 'rounded', x, y, c.size?.[0] || W, Math.max(c.size?.[1] || 0, H), words(c), look(c.type)); }
    for (const q of d.boundaries || []) { const in_ = (q.wraps || []).map((id) => at[id]).filter(Boolean); if (!in_.length) continue; const p = 24, x = Math.min(...in_.map((s) => s.x)) - p, y = Math.min(...in_.map((s) => s.y)) - p - 14, x1 = Math.max(...in_.map((s) => s.x + s.w)) + p, y1 = Math.max(...in_.map((s) => s.y + s.h)) + p; b.shapes.unshift(b.S('pool', x, y, x1 - x, y1 - y, q.label || '', { stroke: q.kind === 'security-group' ? '#e11d48' : '#64748b', bold: true })); b.shapes.pop(); }
    for (const e of d.connections || []) if (at[e.from] && at[e.to]) b.E(at[e.from], at[e.to], line(e.variant, e.label));
  },
  workflow(d, b, at) {
    const lanes = d.lanes || [], nodes = d.nodes || [], W = 160, CW = W + gap(d.edges, 50), H = Math.max(58, ...nodes.map((n) => tall(words(n), W))), LH = Math.max(H + 46, ...lanes.map((l) => textWidth(l.label || '', 13, true) + 26)), cols = Math.max(1, ...nodes.map((n) => (n.col || 0) + 1));
    lanes.forEach((l, i) => b.S('laneh', 0, i * LH, 44 + cols * CW, LH, l.label || '', { stroke: l.variant === 'exception' ? '#e11d48' : '#9ca3af', bold: true }));
    for (const g of d.groups || []) { const i = lanes.findIndex((l) => l.id === g.lane); if (i >= 0) b.S('pool', 44 + g.fromCol * CW + 8, i * LH + 4, (g.toCol - g.fromCol + 1) * CW - 16, LH - 8, g.label || '', { stroke: '#94a3b8', fs: 11 }); }
    for (const p of d.phases || []) b.S('homeplate', 44 + p.fromCol * CW + 4, -40, (p.toCol - p.fromCol + 1) * CW - 8, 30, p.label || '', { fill: '#e0f2fe', stroke: '#0891b2', fs: 12 });
    for (const n of nodes) { const i = Math.max(0, lanes.findIndex((l) => l.id === n.lane)); at[n.id] = b.S('rounded', 44 + (n.col || 0) * CW + (CW - W) / 2, i * LH + (LH - H) / 2, W, H, words(n), look(n.type)); }
    for (const e of d.edges || []) if (at[e.from] && at[e.to]) b.E(at[e.from], at[e.to], line(e.variant, e.label));
  },
  dataflow(d, b, at) {
    const nodes = d.nodes || [], W = 170, CW = W + Math.max(100, gap(d.flows, 0) + 20), H = Math.max(56, ...nodes.map((n) => tall(words(n), W))), RH = H + 46, rows = Math.max(1, ...nodes.map((n) => (n.row || 0) + 1));
    (d.stages || []).forEach((s, i) => b.S('lanev', i * CW, 0, CW - 24, 52 + rows * RH, s.label || '', { stroke: '#cbd5e1', bold: true }));
    for (const n of nodes) at[n.id] = b.S(n.type === 'database' ? 'cylinder' : 'rounded', (n.stage || 0) * CW + (CW - 24 - W) / 2, 54 + (n.row || 0) * RH, W, H, words(n), look(n.type));
    for (const e of d.flows || []) if (at[e.from] && at[e.to]) b.E(at[e.from], at[e.to], line(e.variant, e.label));
  },
  sequence(d, b, at) {
    const who = d.participants || [], msgs = [...(d.messages || [])].sort((p, q) => p.y - q.y), PW = Math.max(200, ...msgs.map((m) => textWidth(m.label || '', 12) + 50)), H = Math.max(44, ...who.map((p) => tall(words(p), 160))), RH = 46, y = (i) => H + 40 + i * RH, end = y(msgs.length) + 6, X = {};
    const span = (q) => { const i = msgs.findIndex((m) => m.y >= q.from), top = y(i < 0 ? msgs.length : i); return [top, Math.max(top, y(msgs.filter((m) => m.y <= q.to).length - 1))]; };   // first and last message inside
    for (const s of d.segments || []) { const [p, q] = span(s); b.S('pool', -20, p - 34, who.length * PW + 20, q - p + 42, s.label || '', { stroke: '#94a3b8', fs: 12, bold: true }); }
    who.forEach((p, i) => { X[p.id] = i * PW + 80; at[p.id] = b.S('rounded', i * PW, 0, 160, H, words(p), look(p.type)); b.E({ x: X[p.id], y: H }, { x: X[p.id], y: end }, { color: '#94a3b8', dstyle: 'dash', sw: 1.2 }); });
    for (const a of d.activations || []) if (X[a.participant] !== undefined) { const [p, q] = span(a); b.S('rect', X[a.participant] - 5, p - 6, 10, q - p + 12, '', look(a.type || 'backend')); }
    msgs.forEach((m, i) => { if (X[m.from] === undefined || X[m.to] === undefined) return; b.E({ x: X[m.from], y: y(i) }, { x: X[m.to], y: y(i) }, line(m.variant, m.label, { kind: 'straight' })); if (m.note) b.T(who.length * PW - 10, y(i) - 16, 190, 34, m.note, { fs: 11.5, align: 'l', color: '#64748b' }); });
  },
  lifecycle(d, b, at) {
    const all = d.states || [], main = (d.mainPath || []).filter((id) => all.some((s) => s.id === id)), rest = all.filter((s) => !main.includes(s.id)), links = d.transitions || [], W = 164, CW = W + gap(links, 70), H = Math.max(58, ...all.map((s) => tall(words(s), W))), used = new Set();
    const put = (s, col, row) => { at[s.id] = b.S(s.type === 'decision' ? 'diamond' : s.type === 'start' ? 'terminator' : 'rounded', col * CW - (s.type === 'decision' ? 18 : 0), row * (H + 80) - (s.type === 'decision' ? 18 : 0), W + (s.type === 'decision' ? 36 : 0), H + (s.type === 'decision' ? 36 : 0), words(s), look(s.type)); };
    main.forEach((id, i) => put(all.find((s) => s.id === id), i, 0));
    for (const s of rest) { const near = links.filter((t) => t.from === s.id || t.to === s.id).map((t) => main.indexOf(t.from === s.id ? t.to : t.from)).filter((i) => i >= 0), want = near.length ? Math.round(near.reduce((p, q) => p + q, 0) / near.length) : 0; let col = want, row = 1; for (let k = 0; used.has(col + ',' + row); k++) { col = want + (k % 2 ? 1 : -1) * Math.ceil((k + 1) / 2); if (col < 0 || col > main.length) { col = want; row++; k = -1; } } used.add(col + ',' + row); put(s, col, row); }
    for (const t of links) if (at[t.from] && at[t.to]) b.E(at[t.from], at[t.to], line(t.variant, t.label));
  },
  class(d, b, at) {
    const sign = { public: '+ ', protected: '# ', package: '~ ', private: '- ' }, KIND = { interface: '«interface»', abstract: '«abstract»', enum: '«enumeration»', record: '«record»' }, list = d.types || [], size = new Map(); let spare = 0;
    for (const t of list) { const attrs = (t.attributes || []).map((a) => (sign[a.visibility] || '') + a.name + (a.type ? ': ' + a.type : '')), ops = (t.methods || []).map((m) => (sign[m.visibility] || '') + m.name + '(' + (m.parameters || '') + ')' + (m.returns ? ': ' + m.returns : '')), head = [KIND[t.kind], t.label, t.sublabel].filter(Boolean), text = [head.join('\n'), ...(attrs.length || ops.length ? ['--', attrs.join('\n') || ' '] : []), ...(ops.length ? ['--', ops.join('\n')] : [])].join('\n'), n = head.length + attrs.length + ops.length; size.set(t.id, { text, w: Math.min(320, Math.max(150, ...text.split('\n').map((l) => textWidth(l, 12) + 26))), h: n * 15.5 + 26 + (attrs.length || ops.length ? 12 : 0) + (ops.length ? 12 : 0) }); }
    const place = list.map((t) => [t, Number.isFinite(t.row) ? t.row : 0, Number.isFinite(t.col) ? t.col : 100 + spare++]), cw = {}, rh = {}; for (const [t, r, c] of place) { const s = size.get(t.id), k = Math.floor(c); cw[k] = Math.max(cw[k] || 0, s.w); rh[r] = Math.max(rh[r] || 0, s.h); } const X = {}, Y = {}; let x = 0, y = 0; for (const k of Object.keys(cw).map(Number).sort((p, q) => p - q)) { X[k] = x; x += cw[k] + gap(d.relationships, 90); } for (const k of Object.keys(rh).map(Number).sort((p, q) => p - q)) { Y[k] = y; y += rh[k] + 74; }
    for (const [t, r, c] of place) { const s = size.get(t.id), k = Math.floor(c), half = c !== k && X[k + 1] !== undefined ? (X[k + 1] + cw[k + 1] / 2 - X[k] - cw[k] / 2) / 2 : 0; at[t.id] = b.S('class', X[k] + (cw[k] - s.w) / 2 + half, Y[r] + (rh[r] - s.h) / 2, s.w, s.h, s.text, { ...look(t.kind), fs: 12 }); }
    const END = { dependency: { hb: 'open', dstyle: 'dash' }, association: { hb: 'open' }, inheritance: { hb: 'tri' }, realization: { hb: 'tri', dstyle: 'dash' }, composition: { ha: 'diaf', hb: 'none' }, aggregation: { ha: 'dia', hb: 'none' } };
    for (const e of d.relationships || []) if (at[e.from] && at[e.to]) b.E(at[e.from], at[e.to], line('', e.label, { arrow: 'none', ...(END[e.kind] || END.association) }));
  },
  tree(d, b, at) {
    const nodes = d.nodes || [], right = d.layout?.direction === 'right', kids = (id) => nodes.filter((n) => (n.parent || '') === id), W = 158, H = Math.max(42, ...nodes.map((n) => tall(words(n), W))), G = right ? 14 : 22, L = right ? W + 60 : H + 50, seen = new Set(); let next = 0;
    const walk = (n, depth) => { if (seen.has(n.id)) return 0; seen.add(n.id); const own = kids(n.id).map((k) => walk(k, depth + 1)), c = own.length ? (own[0] + own[own.length - 1]) / 2 : next++ * ((right ? H : W) + G); at[n.id] = right ? b.S('rounded', depth * L, c, W, H, words(n), depth ? { stroke: '#475569' } : { fill: '#1e3a5f', stroke: '#1e3a5f', color: '#ffffff', bold: true }) : b.S('rounded', c, depth * L, W, H, words(n), depth ? { stroke: '#475569' } : { fill: '#1e3a5f', stroke: '#1e3a5f', color: '#ffffff', bold: true }); return c; };
    for (const n of nodes.filter((q) => !q.parent || !nodes.some((z) => z.id === q.parent))) walk(n, 0);
    for (const n of nodes) if (at[n.parent] && at[n.id]) b.E({ id: at[n.parent].id }, { id: at[n.id].id }, { kind: 'elbow', color: '#94a3b8', sw: 1.5 });
    for (const e of b.edges) { e.a.port = right ? 'r' : 'b'; e.b.port = right ? 'l' : 't'; }
  },
  timeline(d, b, at) {
    const list = [...(d.events || [])].sort((p, q) => (p.at < q.at ? -1 : p.at > q.at ? 1 : 0)), lanes = d.lanes || [], W = 170, CW = lanes.length ? 186 : 106, long = Math.max(300, list.length * CW + (lanes.length ? 60 : 80)), H = Math.max(56, ...list.map((e) => tall([e.title, e.detail].filter(Boolean).join('\n'), W, 12)));
    const text = (e) => [e.title, e.detail].filter(Boolean).join('\n'), when = (e) => { const [p, q] = day(e.at); return q && q !== '08:00' && q !== '00:00' ? p + ' ' + q : p; };
    if (lanes.length) { const LH = Math.max(H + 48, ...lanes.map((l) => textWidth(l.label || '', 12, true) + 30)); lanes.forEach((l, i) => b.S('laneh', 0, i * LH, long + 30, LH, l.label || '', { stroke: '#cbd5e1', bold: true, fs: 12 })); list.forEach((e, i) => { const r = Math.max(0, lanes.findIndex((l) => l.id === e.lane)), x = 44 + i * CW; b.T(x, r * LH + 8, W, 18, when(e), { fs: 11.5, bold: true, color: '#64748b' }); at[e.id] = b.S('rounded', x, r * LH + 30, W, H, text(e), { ...look(e.kind), fs: 12 }); }); return; }
    b.E({ x: 0, y: 0 }, { x: long, y: 0 }, { arrow: 'end', sw: 2.4, color: '#475569' });
    list.forEach((e, i) => { const x = 40 + i * CW + CW / 2, up = i % 2 === 0, y = up ? -46 - H : 46; b.S('circle', x - 6, -6, 12, 12, '', { fill: look(e.kind).stroke, stroke: '#ffffff' }); b.E({ x, y: up ? -8 : 8 }, { x, y: up ? -46 : 46 }, { color: '#94a3b8', sw: 1.2 }); b.T(x - W / 2, up ? 10 : -28, W, 18, when(e), { fs: 11.5, bold: true, color: '#64748b' }); at[e.id] = b.S('rounded', x - W / 2, y, W, H, text(e), { ...look(e.kind), fs: 12 }); });
  },
  waterfall(d, b, at) {
    const list = d.spans || [], end = (s) => (Number.isFinite(s.end) ? s.end : (s.start || 0) + (s.duration || 0)), t0 = Math.min(0, ...list.map((s) => s.start || 0)), t1 = Math.max(1e-9, ...list.map(end)), k = 560 / (t1 - t0), depth = (s, n = 0) => { const p = n < 20 && s.parent ? list.find((q) => q.id === s.parent) : null; return p ? depth(p, n + 1) + 1 : 0; }, unit = d.meta?.unit || 'ms', round = (v) => String(Math.round(v * 100) / 100).replace('.', ',');
    const rule = (x, y, w, h) => b.S('rect', x, y, w, h, '', { fill: '#dbe1e8', stroke: 'transparent', sw: 0 }); rule(270, -8, 560, 1); for (let i = 0; i <= 4; i++) { const x = 270 + i * 140; b.T(x - 40, -30, 80, 18, round(t0 + (t1 - t0) * i / 4) + ' ' + unit, { fs: 11, color: '#64748b' }); rule(x, -8, 1, list.length * 34 + 8); }
    list.forEach((s, i) => { const y = i * 34, p = Math.min(5, depth(s)) * 14, x = 270 + ((s.start || 0) - t0) * k, w = Math.max(4, (end(s) - (s.start || 0)) * k), big = w > 70; b.T(p, y, 262 - p, 26, s.name + (s.service ? ' (' + s.service + ')' : ''), { fs: 12, align: 'l' }); at[s.id] = b.S('rounded', x, y + 3, w, 20, big ? round(end(s) - (s.start || 0)) + ' ' + unit : '', { ...look(s.status || 'ok'), fs: 11 }); if (!big) b.T(x + w + 4, y + 3, 70, 20, round(end(s) - (s.start || 0)) + ' ' + unit, { fs: 11, align: 'l' }); });
  },
};
export function diagramShapes(d) {   // {shapes, edges, w, h}, top left corner at 0, 0; tab links stay on the shapes
  const b = board(), at = {}, run = DRAW[d?.diagram_type]; if (!run) throw new Error('chưa hỗ trợ loại sơ đồ này'); run(d, b, at); spread(b);
  for (const [id, link] of Object.entries(d.links || {})) if (at[id] && link) at[id].link = link; return b.done();
}
