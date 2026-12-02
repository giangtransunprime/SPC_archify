/* Free drawing page and start screen of the editor. Inlined by build.mjs after the table pane, so it shares its
   globals ($, esc, say, save, tab, setTab, S, E...). The model F is the editor's own (not an archify diagram):
   shapes {id,type,x,y,w,h,text,fill,stroke,sw,fs,color,dash} and edges {id,a,b,kind,arrow,dash,color,sw,label}
   where an end is {shape,port:'t'|'r'|'b'|'l'} (glued to a shape) or {x,y} (free). Exports: JSON, SVG, PNG, PDF. */
const SHAPE_CATS = { g: 'Chung', f: 'Lưu đồ', q: 'Làn và quy trình', d: 'Bảng CSDL', a: 'Mũi tên khối', u: 'UML', b: 'Hình cơ bản' };
const SHAPE_KINDS = [   // [type, label, width, height, category]
  ['rect', 'Chữ nhật', 120, 60, 'g'], ['rounded', 'Chữ nhật bo góc', 120, 60, 'g'], ['text', 'Chữ', 110, 30, 'g'], ['ellipse', 'Hình bầu dục', 120, 70, 'g'],
  ['square', 'Hình vuông', 70, 70, 'g'], ['circle', 'Hình tròn', 70, 70, 'g'], ['process', 'Quy trình', 120, 60, 'g'], ['diamond', 'Quyết định', 110, 80, 'g'],
  ['parallelogram', 'Dữ liệu vào ra', 130, 60, 'g'], ['hexagon', 'Chuẩn bị', 120, 70, 'g'], ['triangle', 'Tam giác', 80, 70, 'g'], ['cylinder', 'Cơ sở dữ liệu', 80, 90, 'g'],
  ['cloud', 'Đám mây', 130, 80, 'g'], ['document', 'Tài liệu', 110, 70, 'g'], ['terminator', 'Bắt đầu hoặc kết thúc', 130, 50, 'g'], ['note', 'Ghi chú', 120, 80, 'g'], ['actor', 'Người dùng', 50, 90, 'g'],
  ['manual', 'Nhập tay', 120, 60, 'f'], ['display', 'Hiển thị', 120, 60, 'f'], ['delay', 'Chờ', 110, 60, 'f'], ['storage', 'Dữ liệu lưu trữ', 120, 60, 'f'], ['internal', 'Lưu trữ trong', 100, 70, 'f'],
  ['card', 'Thẻ', 110, 70, 'f'], ['or', 'Hoặc', 50, 50, 'f'], ['sum', 'Tổng', 50, 50, 'f'], ['merge', 'Hợp nhất', 80, 70, 'f'], ['collate', 'Đối chiếu', 70, 80, 'f'],
  ['arrow-r', 'Mũi tên phải', 130, 70, 'a'], ['arrow-l', 'Mũi tên trái', 130, 70, 'a'], ['arrow-u', 'Mũi tên lên', 70, 130, 'a'], ['arrow-d', 'Mũi tên xuống', 70, 130, 'a'], ['arrow-lr', 'Mũi tên hai chiều', 150, 70, 'a'],
  ['class', 'Lớp', 140, 100, 'u'], ['package', 'Gói', 140, 90, 'u'], ['component', 'Thành phần', 140, 70, 'u'], ['interface', 'Giao diện', 40, 40, 'u'], ['lifeline', 'Đường sống', 100, 180, 'u'],
  ['trapezoid', 'Hình thang', 120, 70, 'b'], ['pentagon', 'Ngũ giác', 90, 85, 'b'], ['octagon', 'Bát giác', 90, 90, 'b'], ['star', 'Ngôi sao', 90, 85, 'b'], ['cross', 'Dấu cộng', 80, 80, 'b'],
  ['lanev', 'Làn dọc', 170, 320, 'q'], ['laneh', 'Làn ngang', 420, 120, 'q'], ['pool', 'Nhóm (khung nét đứt)', 300, 200, 'q'], ['milestone', 'Cột mốc', 120, 40, 'q'], ['subproc', 'Quy trình con', 130, 60, 'q'],
  ['erd', 'Bảng CSDL (sửa được trường)', 210, 120, 'd'], ['dbkey', 'Khóa chính', 150, 28, 'd'], ['dbnote', 'Ghi chú nguồn', 190, 50, 'd'],
  ['ring', 'Vòng khuyên', 90, 90, 'b'], ['cube', 'Khối hộp', 100, 90, 'b'], ['callout', 'Bong bóng thoại', 130, 90, 'b'],
];
const LINE_KINDS = [
  ['line', 'Đường thẳng', { arrow: 'none' }], ['arrow', 'Mũi tên', { arrow: 'end' }], ['dashed', 'Mũi tên nét đứt', { arrow: 'end', dash: true }],
  ['both', 'Mũi tên hai đầu', { arrow: 'both' }], ['elbow', 'Mũi tên gấp khúc', { arrow: 'end', kind: 'elbow' }], ['elbowd', 'Gấp khúc nét đứt', { arrow: 'end', kind: 'elbow', dash: true }],
  ['curve', 'Đường cong', { arrow: 'end', kind: 'curved' }], ['curved', 'Đường cong nét đứt', { arrow: 'end', kind: 'curved', dash: true }],
];
const SWATCHES = ['#ffffff', '#f5f5f7', '#dbeafe', '#dcfce7', '#fef9c3', '#fee2e2', '#ede9fe', '#fce7f3', '#ffedd5', '#e2e8f0'];
const FSTROKES = ['#1d1d1f', '#2563eb', '#16a34a', '#d97706', '#dc2626', '#7c3aed', '#64748b'];
const FKEY = 'spcflowchart.autosave';
const FONT = '-apple-system, BlinkMacSystemFont, "SF Pro Text", "Helvetica Neue", Arial, sans-serif';

let F = JSON.parse($('seedFree').textContent) || { meta: { title: 'Trang vẽ tự do' }, grid: true, shapes: [], edges: [] };
let fSel = new Set(), fHist = [], fFut = [], fSeq = 1, fDrag = null, fClip = null, fvp = { x: 40, y: 40, k: 1 }, fSpace = false, fHover = null;
const fSnap = () => JSON.stringify(F);
const fShape = (id) => F.shapes.find((s) => s.id === id);
const fEdge = (id) => F.edges.find((e) => e.id === id);
// Layers belong to the whole drawing: a shape or edge names its layer in `ly`; none means the bottom layer.
const fLayer = (o) => F.layers.find((l) => l.id === o.ly) || F.layers[0];
const fVisible = (o) => !fLayer(o).hide;
const fFree = (o) => { const l = fLayer(o); return !l.hide && !l.lock && !o.off; };   // can be picked with the mouse
const fNewId = (p) => { let id; do id = p + (fSeq++); while (fShape(id) || fEdge(id)); return id; };
const mctx = document.createElement('canvas').getContext('2d');
const fmeasure = (str, fs, bold) => { mctx.font = (bold ? '700 ' : '') + fs + 'px ' + FONT; return mctx.measureText(str).width; };
function fwrap(text, maxW, fs, bold) {
  const lines = [];
  for (const para of String(text || '').split('\n')) {
    let cur = '';
    for (const word of para.split(/\s+/).filter(Boolean)) {
      const next = cur ? cur + ' ' + word : word;
      if (!cur || fmeasure(next, fs, bold) <= maxW) cur = next; else { lines.push(cur); cur = word; }
    }
    lines.push(cur);
  }
  return lines;
}
function fNorm() {
  if (!Array.isArray(F.layers) || !F.layers.length) F.layers = [{ id: 'L1', name: 'Lớp 1' }];
  if (!F.layers.some((l) => l.id === F.curLayer)) F.curLayer = F.layers[0].id;
  for (const q of F.shapes || []) if (q.type === 'erd') { q.attrs ||= []; q.h = erdH(q); }
  F.shapes ||= []; F.edges ||= []; F.meta ||= { title: 'Trang vẽ tự do' };
  for (const s of [...F.shapes, ...F.edges]) { const m = /^[ne](\d+)$/.exec(s.id); if (m) fSeq = Math.max(fSeq, +m[1] + 1); }
  F.edges = F.edges.filter((e) => ['a', 'b'].every((k) => !e[k]?.shape || fShape(e[k].shape)));   // an edge never points at a deleted shape
  fSel = new Set([...fSel].filter((id) => fShape(id) || fEdge(id)));
}
fNorm();

// ---------- geometry ----------
const fsnap = (v) => ($('cFGrid')?.checked === false ? Math.round(v) : Math.round(v / 10) * 10);
const rotAbout = (s, x, y, sign) => {   // a point turned about the centre of s by its angle (sign -1 turns it back)
  if (!s.rot) return { x, y };
  const cx = s.x + s.w / 2, cy = s.y + s.h / 2, a = sign * s.rot * Math.PI / 180, dx = x - cx, dy = y - cy;
  return { x: cx + dx * Math.cos(a) - dy * Math.sin(a), y: cy + dx * Math.sin(a) + dy * Math.cos(a) };
};
const ERD_HEAD = 30, ERD_ROW = 24;   // a database table: header, optional source note, then one row per field
const erdSubLines = (s) => (s.sub ? fwrap(String(s.sub).replace(/\*\*/g, ''), Math.max(40, s.w - 20), 10) : []);
const erdTop = (s) => s.y + ERD_HEAD + (erdSubLines(s).length ? erdSubLines(s).length * 13 + 10 : 0);
const erdH = (s) => erdTop(s) - s.y + Math.max(1, (s.attrs || []).length) * ERD_ROW + 8;
const erdRowY = (s, i) => erdTop(s) + i * ERD_ROW + ERD_ROW / 2;
const erdRowAt = (s, y) => { const i = Math.floor((y - erdTop(s)) / ERD_ROW); return i >= 0 && i < (s.attrs || []).length ? i : -1; };
const portBase = (s, p) => ({ t: { x: s.x + s.w / 2, y: s.y }, r: { x: s.x + s.w, y: s.y + s.h / 2 }, b: { x: s.x + s.w / 2, y: s.y + s.h }, l: { x: s.x, y: s.y + s.h / 2 } }[p]);
const portPt = (s, p) => { const q = portBase(s, p); return rotAbout(s, q.x, q.y, 1); };
const portOut = (s, p) => { const q = portBase(s, p); return rotAbout(s, q.x + (p === 'r' ? 15 : p === 'l' ? -15 : 0), q.y + (p === 'b' ? 15 : p === 't' ? -15 : 0), 1); };   // blue dots sit just outside the shape, so they never cover a resize handle
const endAt = (end) => endPt({ a: end }, 'a');
function endFor(tgt, x, y, src) {   // where a connector dropped on tgt attaches: a field row of a database table, else the nearest port
  if (tgt.type === 'erd') { const row = erdRowAt(tgt, y), port = src && src.x < tgt.x + tgt.w / 2 ? 'l' : 'r'; return row >= 0 ? { shape: tgt.id, port, row } : { shape: tgt.id, port }; }
  return { shape: tgt.id, port: nearestPort(tgt, x, y, src) };
}
const OPP = { t: 'b', b: 't', l: 'r', r: 'l' };
function endPt(e, k) {
  const end = e[k];
  if (end.shape) {
    const s = fShape(end.shape);
    if (s.type === 'erd' && end.row >= 0 && (end.port === 'l' || end.port === 'r') && (s.attrs || [])[end.row]) return { x: end.port === 'r' ? s.x + s.w : s.x, y: erdRowY(s, end.row), side: end.port };   // glued to one field
    const p = portPt(s, end.port); return { x: p.x, y: p.y, side: end.port };
  }
  return { x: end.x, y: end.y, side: null };
}
const NORMAL = { t: [0, -1], r: [1, 0], b: [0, 1], l: [-1, 0] };
const ctrlPts = (e) => [endPt(e, 'a'), ...(e.kind === 'elbow' ? [] : e.wp || []), endPt(e, 'b')];   // the points a user can grab on a straight or curved line
function edgePts(e) {
  const A = endPt(e, 'a'), B = endPt(e, 'b');
  if (e.kind === 'curved' && e.wp?.length) {   // a smooth curve through every waypoint (Catmull-Rom, sampled)
    const c = [A, ...e.wp, B], out = [];
    for (let i = 0; i < c.length - 1; i++) {
      const p0 = c[i - 1] || c[i], p1 = c[i], p2 = c[i + 1], p3 = c[i + 2] || c[i + 1];
      for (let k = 0; k < 14; k++) { const t = k / 14, t2 = t * t, t3 = t2 * t; out.push({ x: 0.5 * (2 * p1.x + (-p0.x + p2.x) * t + (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 + (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3), y: 0.5 * (2 * p1.y + (-p0.y + p2.y) * t + (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 + (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3) }); }
    }
    out.push({ x: B.x, y: B.y }); return out;
  }
  if (e.kind === 'curved') {   // a cubic curve leaving each glued end along its side, sampled into a polyline
    const dist = Math.hypot(B.x - A.x, B.y - A.y), d = Math.min(120, 30 + dist * 0.35);
    const dir = (P, Q) => (P.side ? NORMAL[P.side] : [(Q.x - P.x) / (dist || 1), (Q.y - P.y) / (dist || 1)]);
    const na = dir(A, B), nb = dir(B, A);
    let c1 = { x: A.x + na[0] * d, y: A.y + na[1] * d }, c2 = { x: B.x + nb[0] * d, y: B.y + nb[1] * d };
    if (e.cp) { const c = { x: (8 * e.cp.x - A.x - B.x) / 6, y: (8 * e.cp.y - A.y - B.y) / 6 }; c1 = c; c2 = c; }   // the curve passes through the dragged point at its middle
    const out = [];
    for (let i = 0; i <= 24; i++) { const t = i / 24, u = 1 - t; out.push({ x: u * u * u * A.x + 3 * u * u * t * c1.x + 3 * u * t * t * c2.x + t * t * t * B.x, y: u * u * u * A.y + 3 * u * u * t * c1.y + 3 * u * t * t * c2.y + t * t * t * B.y }); }
    return out;
  }
  if (e.kind !== 'elbow') return e.kind !== 'curved' && e.wp?.length ? [A, ...e.wp, B] : [A, B];   // a straight line may bend at waypoints
  const dom = (P, Q) => (Math.abs(Q.x - P.x) >= Math.abs(Q.y - P.y) ? (Q.x >= P.x ? 'r' : 'l') : (Q.y >= P.y ? 'b' : 't'));
  const sa = A.side || dom(A, B), sb = B.side || dom(B, A);
  const ha = sa === 'l' || sa === 'r', hb = sb === 'l' || sb === 'r';
  if (ha && hb) { const mx = Number.isFinite(e.bend) ? e.bend : sa === sb ? (sa === 'r' ? Math.max(A.x, B.x) + 34 : Math.min(A.x, B.x) - 34) : (A.x + B.x) / 2; return [A, { x: mx, y: A.y }, { x: mx, y: B.y }, B]; }   // both ends on the same side: go out and around
  if (!ha && !hb) { const my = Number.isFinite(e.bend) ? e.bend : (A.y + B.y) / 2; return [A, { x: A.x, y: my }, { x: B.x, y: my }, B]; }
  return ha ? [A, { x: B.x, y: A.y }, B] : [A, { x: A.x, y: B.y }, B];
}
const rectOfS = (s) => [s.x, s.y, s.x + s.w, s.y + s.h];
const inR = (x, y, r) => x >= r[0] && x <= r[2] && y >= r[1] && y <= r[3];
function dseg(x, y, a, b) {
  const dx = b.x - a.x, dy = b.y - a.y, l2 = dx * dx + dy * dy || 1, t = Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / l2));
  return Math.hypot(x - (a.x + t * dx), y - (a.y + t * dy));
}
function nearestPort(s, x, y, from) {   // the port nearest to the drop point; a drop near the middle picks the port facing the other end
  if (from && Math.hypot(x - (s.x + s.w / 2), y - (s.y + s.h / 2)) < Math.min(s.w, s.h) * 0.3) { x = from.x; y = from.y; }
  let best = 't', bd = Infinity;
  for (const p of ['t', 'r', 'b', 'l']) { const q = portPt(s, p), d = Math.hypot(q.x - x, q.y - y); if (d < bd) { bd = d; best = p; } }
  return best;
}
function fBounds(list) {
  const ids = list || [...F.shapes, ...F.edges];
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  const add = (x, y) => { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); };
  for (const o of ids) {
    if (o.type) { for (const [cx, cy] of [[o.x, o.y], [o.x + o.w, o.y], [o.x, o.y + o.h + (o.type === 'actor' ? 20 : 0)], [o.x + o.w, o.y + o.h + (o.type === 'actor' ? 20 : 0)]]) { const q = rotAbout(o, cx, cy, 1); add(q.x, q.y); } } else for (const p of edgePts(o)) add(p.x, p.y);
  }
  if (!list && bdOn()) { add(0, 0); add(F.backdrop.w, F.backdrop.h); }
  return x0 === Infinity ? [0, 0, 400, 300] : [x0, y0, x1, y1];
}

// ---------- drawing ----------
const poly = (pts, st) => `<polygon points="${pts.map((p) => p.join(',')).join(' ')}" ${st}/>`;
function shapeBody(s) {
  const { x, y, w, h } = s, st = `fill="${s.fill}" stroke="${s.stroke}" stroke-width="${s.sw}"${s.dash ? ' stroke-dasharray="6 4"' : ''} stroke-linejoin="round"`;
  switch (s.type) {
    case 'rect': case 'square': return `<rect x="${x}" y="${y}" width="${w}" height="${h}" ${st}/>`;
    case 'rounded': return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="12" ${st}/>`;
    case 'terminator': return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${h / 2}" ${st}/>`;
    case 'process': return `<rect x="${x}" y="${y}" width="${w}" height="${h}" ${st}/><line x1="${x + 10}" y1="${y}" x2="${x + 10}" y2="${y + h}" stroke="${s.stroke}" stroke-width="${s.sw}"/><line x1="${x + w - 10}" y1="${y}" x2="${x + w - 10}" y2="${y + h}" stroke="${s.stroke}" stroke-width="${s.sw}"/>`;
    case 'text': return `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="transparent" stroke="none"/>`;
    case 'ellipse': case 'circle': return `<ellipse cx="${x + w / 2}" cy="${y + h / 2}" rx="${w / 2}" ry="${h / 2}" ${st}/>`;
    case 'diamond': return `<polygon points="${x + w / 2},${y} ${x + w},${y + h / 2} ${x + w / 2},${y + h} ${x},${y + h / 2}" ${st}/>`;
    case 'parallelogram': return `<polygon points="${x + w * 0.2},${y} ${x + w},${y} ${x + w * 0.8},${y + h} ${x},${y + h}" ${st}/>`;
    case 'hexagon': return `<polygon points="${x + w * 0.22},${y} ${x + w * 0.78},${y} ${x + w},${y + h / 2} ${x + w * 0.78},${y + h} ${x + w * 0.22},${y + h} ${x},${y + h / 2}" ${st}/>`;
    case 'triangle': return `<polygon points="${x + w / 2},${y} ${x + w},${y + h} ${x},${y + h}" ${st}/>`;
    case 'cylinder': { const ry = Math.min(h * 0.16, 16); return `<path d="M${x} ${y + ry} a${w / 2} ${ry} 0 0 1 ${w} 0 v${h - 2 * ry} a${w / 2} ${ry} 0 0 1 ${-w} 0 z" ${st}/><path d="M${x} ${y + ry} a${w / 2} ${ry} 0 0 0 ${w} 0" fill="none" stroke="${s.stroke}" stroke-width="${s.sw}"/>`; }
    case 'cloud': return `<path d="M${x + 0.25 * w} ${y + 0.8 * h} C${x - 0.05 * w} ${y + 0.8 * h} ${x - 0.05 * w} ${y + 0.4 * h} ${x + 0.22 * w} ${y + 0.42 * h} C${x + 0.2 * w} ${y + 0.1 * h} ${x + 0.55 * w} ${y + 0.05 * h} ${x + 0.6 * w} ${y + 0.3 * h} C${x + 0.75 * w} ${y + 0.1 * h} ${x + w} ${y + 0.3 * h} ${x + 0.88 * w} ${y + 0.5 * h} C${x + 1.08 * w} ${y + 0.65 * h} ${x + 0.95 * w} ${y + 0.9 * h} ${x + 0.75 * w} ${y + 0.8 * h} Z" ${st}/>`;
    case 'document': return `<path d="M${x} ${y} H${x + w} V${y + h * 0.85} C${x + w * 0.75} ${y + h * 0.7} ${x + w * 0.5} ${y + h} ${x} ${y + h * 0.86} Z" ${st}/>`;
    case 'note': return `<polygon points="${x},${y} ${x + w - 16},${y} ${x + w},${y + 16} ${x + w},${y + h} ${x},${y + h}" ${st}/><polyline points="${x + w - 16},${y} ${x + w - 16},${y + 16} ${x + w},${y + 16}" fill="none" stroke="${s.stroke}" stroke-width="${s.sw}"/>`;
    case 'image': return `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="transparent" stroke="none"/><image href="${esc(s.src || '')}" x="${x}" y="${y}" width="${w}" height="${h}" preserveAspectRatio="xMidYMid meet"/>`;
    case 'trapezoid': return poly([[x + 0.15 * w, y], [x + 0.85 * w, y], [x + w, y + h], [x, y + h]], st);
    case 'pentagon': return poly(Array.from({ length: 5 }, (_, i) => [x + w / 2 + (w / 2) * Math.cos(-Math.PI / 2 + i * 2 * Math.PI / 5), y + h / 2 + (h / 2) * Math.sin(-Math.PI / 2 + i * 2 * Math.PI / 5)]), st);
    case 'star': return poly(Array.from({ length: 10 }, (_, i) => { const r = i % 2 ? 0.4 : 1, a = -Math.PI / 2 + i * Math.PI / 5; return [x + w / 2 + (w / 2) * r * Math.cos(a), y + h / 2 + (h / 2) * r * Math.sin(a)]; }), st);
    case 'octagon': return poly([[x + 0.29 * w, y], [x + 0.71 * w, y], [x + w, y + 0.29 * h], [x + w, y + 0.71 * h], [x + 0.71 * w, y + h], [x + 0.29 * w, y + h], [x, y + 0.71 * h], [x, y + 0.29 * h]], st);
    case 'cross': { const a = 0.33 * w, b = 0.33 * h; return poly([[x + a, y], [x + w - a, y], [x + w - a, y + b], [x + w, y + b], [x + w, y + h - b], [x + w - a, y + h - b], [x + w - a, y + h], [x + a, y + h], [x + a, y + h - b], [x, y + h - b], [x, y + b], [x + a, y + b]], st); }
    case 'ring': { const rx = w / 2, ry = h / 2, cx = x + rx, cy = y + ry, ix = rx * 0.55, iy = ry * 0.55; return `<path fill-rule="evenodd" d="M${cx - rx} ${cy} a${rx} ${ry} 0 1 0 ${2 * rx} 0 a${rx} ${ry} 0 1 0 ${-2 * rx} 0 z M${cx - ix} ${cy} a${ix} ${iy} 0 1 0 ${2 * ix} 0 a${ix} ${iy} 0 1 0 ${-2 * ix} 0 z" ${st}/>`; }
    case 'cube': { const d = Math.min(w, h) * 0.22; return `${poly([[x, y + d], [x + w - d, y + d], [x + w - d, y + h], [x, y + h]], st)}${poly([[x, y + d], [x + d, y], [x + w, y], [x + w - d, y + d]], st)}${poly([[x + w - d, y + d], [x + w, y], [x + w, y + h - d], [x + w - d, y + h]], st)}`; }
    case 'callout': return `<rect x="${x}" y="${y}" width="${w}" height="${h * 0.78}" rx="12" ${st}/>${poly([[x + 0.18 * w, y + h * 0.78 - 1], [x + 0.14 * w, y + h], [x + 0.4 * w, y + h * 0.78 - 1]], st)}`;
    case 'manual': return poly([[x, y + 0.22 * h], [x + w, y], [x + w, y + h], [x, y + h]], st);
    case 'display': return `<path d="M${x + 0.15 * w} ${y} H${x + 0.8 * w} Q${x + w} ${y} ${x + w} ${y + h / 2} Q${x + w} ${y + h} ${x + 0.8 * w} ${y + h} H${x + 0.15 * w} L${x} ${y + h / 2} Z" ${st}/>`;
    case 'delay': return `<path d="M${x} ${y} H${x + w / 2} A${w / 2} ${h / 2} 0 0 1 ${x + w / 2} ${y + h} H${x} Z" ${st}/>`;
    case 'storage': return `<path d="M${x + 0.12 * w} ${y} H${x + w} Q${x + 0.88 * w} ${y + h / 2} ${x + w} ${y + h} H${x + 0.12 * w} Q${x} ${y + h / 2} ${x + 0.12 * w} ${y} Z" ${st}/>`;
    case 'internal': return `<rect x="${x}" y="${y}" width="${w}" height="${h}" ${st}/><path d="M${x + 0.15 * w} ${y} V${y + h} M${x} ${y + 0.2 * h} H${x + w}" fill="none" stroke="${s.stroke}" stroke-width="${s.sw}"/>`;
    case 'card': return poly([[x + 0.2 * w, y], [x + w, y], [x + w, y + h], [x, y + h], [x, y + 0.25 * h]], st);
    case 'or': case 'sum': { const cx = x + w / 2, cy = y + h / 2, rx = w / 2, ry = h / 2, k = s.type === 'sum' ? 0.7071 : 0; return `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" ${st}/><path d="${s.type === 'or' ? `M${cx} ${y} V${y + h} M${x} ${cy} H${x + w}` : `M${cx - rx * k} ${cy - ry * k} L${cx + rx * k} ${cy + ry * k} M${cx + rx * k} ${cy - ry * k} L${cx - rx * k} ${cy + ry * k}`}" fill="none" stroke="${s.stroke}" stroke-width="${s.sw}"/>`; }
    case 'merge': return poly([[x, y], [x + w, y], [x + w / 2, y + h]], st);
    case 'collate': return poly([[x, y], [x + w, y], [x, y + h], [x + w, y + h]], st);
    case 'arrow-r': return poly([[x, y + 0.3 * h], [x + 0.62 * w, y + 0.3 * h], [x + 0.62 * w, y], [x + w, y + h / 2], [x + 0.62 * w, y + h], [x + 0.62 * w, y + 0.7 * h], [x, y + 0.7 * h]], st);
    case 'arrow-l': return poly([[x + w, y + 0.3 * h], [x + 0.38 * w, y + 0.3 * h], [x + 0.38 * w, y], [x, y + h / 2], [x + 0.38 * w, y + h], [x + 0.38 * w, y + 0.7 * h], [x + w, y + 0.7 * h]], st);
    case 'arrow-u': return poly([[x + 0.3 * w, y + h], [x + 0.3 * w, y + 0.38 * h], [x, y + 0.38 * h], [x + w / 2, y], [x + w, y + 0.38 * h], [x + 0.7 * w, y + 0.38 * h], [x + 0.7 * w, y + h]], st);
    case 'arrow-d': return poly([[x + 0.3 * w, y], [x + 0.3 * w, y + 0.62 * h], [x, y + 0.62 * h], [x + w / 2, y + h], [x + w, y + 0.62 * h], [x + 0.7 * w, y + 0.62 * h], [x + 0.7 * w, y]], st);
    case 'arrow-lr': return poly([[x, y + h / 2], [x + 0.22 * w, y], [x + 0.22 * w, y + 0.3 * h], [x + 0.78 * w, y + 0.3 * h], [x + 0.78 * w, y], [x + w, y + h / 2], [x + 0.78 * w, y + h], [x + 0.78 * w, y + 0.7 * h], [x + 0.22 * w, y + 0.7 * h], [x + 0.22 * w, y + h]], st);
    case 'erd': {
      const subs = erdSubLines(s), top = erdTop(s), at = s.attrs || [], mono = "ui-monospace,SFMono-Regular,Menlo,monospace";
      const KC = { pk: ['#ede9fe', '#6d28d9'], fk: ['#ffedd5', '#c2410c'], uk: ['#e2e8f0', '#475569'] };
      let m = `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="8" fill="${s.fill}" stroke="${s.stroke}" stroke-width="${s.sw}"/><path d="M${x} ${y + ERD_HEAD} V${y + 8} a8 8 0 0 1 8 -8 H${x + w - 8} a8 8 0 0 1 8 8 V${y + ERD_HEAD} Z" fill="#ede9fe"/><line x1="${x}" y1="${y + ERD_HEAD}" x2="${x + w}" y2="${y + ERD_HEAD}" stroke="${s.stroke}" stroke-opacity=".35"/><line x1="${x + 10}" y1="${y + 1}" x2="${x + w - 10}" y2="${y + 1}" stroke="#7c3aed" stroke-width="3" stroke-linecap="round"/>`;
      m += `<text x="${x + w / 2}" y="${y + 20}" text-anchor="middle" font-family="${mono}" font-size="${s.fs || 13}" font-weight="700" fill="${s.color || '#1d1d1f'}">${esc(s.text || 'Ten_Bang')}</text>`;
      subs.forEach((l, i) => { m += `<text x="${x + 10}" y="${y + ERD_HEAD + 15 + i * 13}" font-family="${mono}" font-size="10" fill="#6e6e73">${esc(l)}</text>`; });
      at.forEach((a, i) => {
        const ry = top + i * ERD_ROW, cy = ry + ERD_ROW / 2, kc = KC[a.key];
        if (i % 2) m += `<rect x="${x + 4}" y="${ry}" width="${w - 8}" height="${ERD_ROW}" rx="4" fill="#7c3aed" fill-opacity=".06"/>`;
        if (kc) m += `<rect x="${x + 10}" y="${cy - 8}" width="26" height="16" rx="4" fill="${kc[0]}"/><text x="${x + 23}" y="${cy + 3.5}" text-anchor="middle" font-family="${mono}" font-size="9" font-weight="700" fill="${kc[1]}">${a.key.toUpperCase()}</text>`;
        const x0 = kc ? 44 : 14, nameW = Math.max(30, w * 0.5 - x0 + 4), typeW = Math.max(30, w * 0.5 - 18), cut = (t, px, cw) => { t = String(t || ''); const n = Math.max(1, Math.floor(px / cw)); return t.length > n ? t.slice(0, n - 1) + '…' : t; };   // monospace: about 7.2px per char at 12px, 6.6 at 11px
        m += `<text x="${x + x0}" y="${cy + 4}" font-family="${mono}" font-size="12"${a.key === 'pk' ? ' font-weight="700"' : ''} fill="${s.color || '#1d1d1f'}">${esc(cut(a.name, nameW, 7.3))}</text>`;
        if (a.type) m += `<text x="${x + w - 10}" y="${cy + 4}" text-anchor="end" font-family="${mono}" font-size="11" fill="#6e6e73">${esc(cut(a.type, typeW, 6.7))}</text>`;
        if (fieldHasNote(a)) m += `<circle cx="${x + w - 6}" cy="${ry + 5}" r="2.5" fill="#f59e0b" pointer-events="none"/>`;   // amber dot: this field has a note
      });
      if (!at.length) m += `<text x="${x + w / 2}" y="${top + ERD_ROW / 2 + 4}" text-anchor="middle" font-family="${mono}" font-size="11" fill="#9a9aa0">chưa có trường</text>`;
      return m;
    }
    case 'lanev': return `<rect x="${x}" y="${y}" width="${w}" height="${h}" ${st}/><rect x="${x}" y="${y}" width="${w}" height="30" ${st} fill-opacity=".55"/>`;
    case 'laneh': return `<rect x="${x}" y="${y}" width="${w}" height="${h}" ${st}/><rect x="${x}" y="${y}" width="30" height="${h}" ${st} fill-opacity=".55"/>`;
    case 'pool': return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="10" fill="${s.fill === '#ffffff' ? 'none' : s.fill}" stroke="${s.stroke}" stroke-width="${s.sw}" stroke-dasharray="8 5"/>`;
    case 'milestone': return `<polygon points="${x},${y + h / 2} ${x + 14},${y} ${x + w - 14},${y} ${x + w},${y + h / 2} ${x + w - 14},${y + h} ${x + 14},${y + h}" ${st}/>`;
    case 'subproc': return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="8" ${st}/><rect x="${x + w / 2 - 8}" y="${y + h - 16}" width="16" height="12" fill="none" stroke="${s.stroke}" stroke-width="${s.sw}"/><path d="M${x + w / 2} ${y + h - 14}v8M${x + w / 2 - 4} ${y + h - 10}h8" stroke="${s.stroke}" stroke-width="${s.sw}"/>`;
    case 'dbtable': case 'dbtable-s': return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="6" ${st}/><path d="M${x} ${y + 28} H${x + w}" stroke="${s.stroke}" stroke-width="${s.sw}"/><path d="M${x + 6} ${y} H${x + w - 6}" stroke="#7c3aed" stroke-width="3" stroke-linecap="round"/>`;
    case 'dbkey': return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="5" ${st}/><rect x="${x + 6}" y="${y + h / 2 - 8}" width="26" height="16" rx="4" fill="#ede9fe" stroke="none"/>`;
    case 'dbnote': return `<path d="M${x} ${y} H${x + w - 14} L${x + w} ${y + 14} V${y + h} H${x} Z" ${st}/><path d="M${x + w - 14} ${y} V${y + 14} H${x + w}" fill="none" stroke="${s.stroke}" stroke-width="${s.sw}"/>`;
    case 'class': return `<rect x="${x}" y="${y}" width="${w}" height="${h}" ${st}/><path d="M${x} ${y + 0.24 * h} H${x + w} M${x} ${y + 0.62 * h} H${x + w}" fill="none" stroke="${s.stroke}" stroke-width="${s.sw}"/>`;
    case 'package': return `<rect x="${x}" y="${y}" width="${w * 0.4}" height="${h * 0.14}" ${st}/><rect x="${x}" y="${y + h * 0.14}" width="${w}" height="${h * 0.86}" ${st}/>`;
    case 'component': return `<rect x="${x + 10}" y="${y}" width="${w - 10}" height="${h}" ${st}/><rect x="${x}" y="${y + h * 0.22}" width="20" height="12" ${st}/><rect x="${x}" y="${y + h * 0.58}" width="20" height="12" ${st}/>`;
    case 'interface': return `<ellipse cx="${x + w / 2}" cy="${y + h / 2}" rx="${w / 2}" ry="${h / 2}" ${st}/>`;
    case 'lifeline': return `<rect x="${x}" y="${y}" width="${w}" height="${h * 0.18}" ${st}/><line x1="${x + w / 2}" y1="${y + h * 0.18}" x2="${x + w / 2}" y2="${y + h}" stroke="${s.stroke}" stroke-width="${s.sw}" stroke-dasharray="6 4"/>`;
    case 'actor': { const cx = x + w / 2, r = Math.min(w, h) * 0.2; return `<g fill="${s.fill}" stroke="${s.stroke}" stroke-width="${s.sw}" stroke-linecap="round"><circle cx="${cx}" cy="${y + r + 1}" r="${r}"/><path d="M${cx} ${y + 2 * r + 1} V${y + h * 0.65} M${x + 2} ${y + h * 0.42} H${x + w - 2} M${cx} ${y + h * 0.65} L${x + 4} ${y + h} M${cx} ${y + h * 0.65} L${x + w - 4} ${y + h}" fill="none"/></g>`; }
  }
  return '';
}
function shapeText(s) {
  if (!s.text || s.type === 'erd') return '';
  const fs = s.fs || 13, pad = 8, lines = fwrap(s.text, Math.max(20, s.w - pad * 2), fs, s.bold), lh = fs * 1.25;
  const cy = s.type === 'actor' ? s.y + s.h + lh : s.y + s.h / 2, top = cy - (lines.length * lh) / 2 + fs;
  const align = s.align || (s.type === 'text' ? 'l' : 'c'), tx = align === 'l' ? s.x + pad : align === 'r' ? s.x + s.w - pad : s.x + s.w / 2;
  return `<text font-family='${FONT}' font-size="${fs}" fill="${s.color || '#1d1d1f'}"${s.bold ? ' font-weight="700"' : ''}${s.italic ? ' font-style="italic"' : ''}${s.underline ? ' text-decoration="underline"' : ''} text-anchor="${align === 'l' ? 'start' : align === 'r' ? 'end' : 'middle'}" pointer-events="none">${lines.map((l, i) => `<tspan x="${tx}" y="${top + i * lh - 3}">${esc(l)}</tspan>`).join('')}</text>`;
}
function arrowMarkup(p, from, color, sw) {
  const ang = Math.atan2(p.y - from.y, p.x - from.x), L = 9 + sw, W = 4.5 + sw / 2;
  const bx = p.x - Math.cos(ang) * L, by = p.y - Math.sin(ang) * L;
  return `<polygon points="${p.x},${p.y} ${bx - Math.sin(ang) * W},${by + Math.cos(ang) * W} ${bx + Math.sin(ang) * W},${by - Math.cos(ang) * W}" fill="${color}"/>`;
}
const dashOf = (e) => (e.dstyle === 'dot' ? '2 4' : e.dstyle === 'dashdot' ? '10 4 2 4' : e.dstyle === 'dash' || e.dash ? '7 5' : '');
function midArrows(pts, dir, color) {   // filter direction like Power BI: small arrows in the middle of the line
  if (!dir || pts.length < 2) return '';
  let total = 0; for (let i = 0; i < pts.length - 1; i++) total += Math.hypot(pts[i + 1].x - pts[i].x, pts[i + 1].y - pts[i].y);
  let acc = 0, half = total / 2, mid = pts[0], t = { x: 1, y: 0 };
  for (let i = 0; i < pts.length - 1; i++) { const L = Math.hypot(pts[i + 1].x - pts[i].x, pts[i + 1].y - pts[i].y); if (acc + L >= half && L > 0) { const k = (half - acc) / L; mid = { x: pts[i].x + (pts[i + 1].x - pts[i].x) * k, y: pts[i].y + (pts[i + 1].y - pts[i].y) * k }; t = { x: (pts[i + 1].x - pts[i].x) / L, y: (pts[i + 1].y - pts[i].y) / L }; break; } acc += L; }
  const tri = (c, sg) => { const ux = t.x * sg, uy = t.y * sg, px = -uy, py = ux; return `<polygon points="${c.x + ux * 7},${c.y + uy * 7} ${c.x - ux * 5 + px * 5.5},${c.y - uy * 5 + py * 5.5} ${c.x - ux * 5 - px * 5.5},${c.y - uy * 5 - py * 5.5}" fill="${color}"/>`; };
  if (dir === 'ab') return tri(mid, 1); if (dir === 'ba') return tri(mid, -1);
  return tri({ x: mid.x - t.x * 8, y: mid.y - t.y * 8 }, -1) + tri({ x: mid.x + t.x * 8, y: mid.y + t.y * 8 }, 1);
}
const REL_COLORS = ['#1f6feb', '#0f9d58', '#c2185b', '#e08600', '#d1361b', '#8e44ad', '#00838f', '#5b6b7a'];
function relColor(e) {   // a relationship between two tables gets its own colour (stable per line) unless the user picked one; the linked fields wear the same colour
  if (!erdEdge(e)) return e.color || '#1d1d1f'; if (e.color && e.color !== '#1d1d1f' && e.color !== '#4b5563') return e.color;   // the two old default greys count as 'not chosen'
  let h = 7; for (const c of String(e.id)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return REL_COLORS[h % REL_COLORS.length];
}
function edgeMarkup(e, selected, lit) {   // lit: true = related to the focus (glows), false = dimmed, undefined = no focus
  const pts = edgePts(e), color = relColor(e), sw = e.sw || 1.6, d = pts.map((p) => p.x + ',' + p.y).join(' ');
  let m = `<polyline points="${d}" fill="none" stroke="${color}" stroke-width="${sw}" stroke-linejoin="round"${dashOf(e) ? ` stroke-dasharray="${dashOf(e)}"` : ''}/>`;
  const n = pts.length; m += midArrows(pts, e.fdir, color);
  if (e.arrow === 'end' || e.arrow === 'both') m += arrowMarkup(pts[n - 1], pts[n - 2], color, sw);
  if (e.arrow === 'both') m += arrowMarkup(pts[0], pts[1], color, sw);
  if (e.label) {
    const mid = n === 2 ? { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 } : n > 8 ? pts[n >> 1] : { x: (pts[1].x + pts[n - 2].x) / 2, y: (pts[1].y + pts[n - 2].y) / 2 }, w = fmeasure(e.label, 12) + 10;
    m += `<rect x="${mid.x - w / 2}" y="${mid.y - 10}" width="${w}" height="20" rx="4" fill="#fff"/><text x="${mid.x}" y="${mid.y + 4}" font-family='${FONT}' font-size="12" fill="${color}" text-anchor="middle">${esc(e.label)}</text>`;
  }
  for (const [t, a, b] of [[e.ca, pts[0], pts[1]], [e.cb, pts[n - 1], pts[n - 2]]]) if (t && a && b) { const dx = b.x - a.x, dy = b.y - a.y, L = Math.hypot(dx, dy) || 1; m += `<text x="${a.x + dx / L * 14 - dy / L * 9}" y="${a.y + dy / L * 14 + dx / L * 9 + 4}" font-family='${FONT}' font-size="12" font-weight="700" fill="${color}" text-anchor="middle">${esc(t)}</text>`; }
  if (selected) m += `<polyline points="${d}" fill="none" stroke="#007aff" stroke-width="${sw + 5}" stroke-opacity=".28" stroke-linejoin="round" pointer-events="none"/>`;
  if (lit) m = `<polyline points="${d}" fill="none" stroke="${color}" stroke-width="${sw + 7}" stroke-opacity=".22" stroke-linejoin="round" pointer-events="none"/><polyline points="${d}" fill="none" stroke="#007aff" stroke-width="${sw + 2.5}" stroke-opacity=".55" stroke-linejoin="round" pointer-events="none"/>` + m;
  return `<g data-e="${e.id}"${lit === false ? ' opacity=".18"' : ''}>${m}</g>`;
}
let fPin = null, fHoverEdge = null, fEditT = 0;   // fPin = {id,row}: a table (row -1) or a field kept lit by double-click
function litEdges() {   // edges that belong to what the user points at: a pinned field/table, else a hovered line or field, else the selection
  const touching = (pred) => new Set(F.edges.filter((e) => ['a', 'b'].some((k) => pred(e[k]))).map((e) => e.id));
  if (fPin?.edge) { if (fEdge(fPin.edge)) return new Set([fPin.edge]); fPin = null; }
  if (fPin) { if (fShape(fPin.id)) return touching((q) => q.shape === fPin.id && (fPin.row < 0 || q.row === fPin.row)); fPin = null; }
  if (fDrag) return null;
  if (fHoverEdge && fEdge(fHoverEdge)) return new Set([fHoverEdge]);
  if (fHoverRow) return touching((q) => q.shape === fHoverRow.id && q.row === fHoverRow.row);
  const shp = [...fSel].filter((id) => fShape(id)), ed = [...fSel].filter((id) => fEdge(id));
  if (!shp.length && !ed.length) return null;
  const set = new Set(ed);
  for (const e of F.edges) if (['a', 'b'].some((k) => e[k].shape && shp.includes(e[k].shape))) set.add(e.id);
  return set.size ? set : null;
}
function relStripes() {   // coloured bar at the left of every field that takes part in a relationship, same colour as its line
  let o = ''; const used = {};
  for (const e of F.edges.filter((q) => fVisible(q) && !q.off)) {
    if (!erdEdge(e)) continue;
    for (const k of ['a', 'b']) {
      const q = fShape(e[k].shape), r = e[k].row; if (!q || !(r >= 0) || !(q.attrs || [])[r]) continue;
      const key = q.id + ':' + r, n = used[key] = (used[key] || 0) + 1;
      o += `<rect x="${q.x + 1 + (n - 1) * 5}" y="${erdTop(q) + r * ERD_ROW + 2}" width="4" height="${ERD_ROW - 4}" rx="2" fill="${relColor(e)}" pointer-events="none"/>`;
    }
  }
  return o;
}
const HANDLE = 7;
const rotHandle = (s) => rotAbout(s, s.x + s.w / 2, s.y - 30, 1);
const bendHandle = (e) => { if (e.kind === 'curved') { if (e.wp?.length || !e.cp) return null;   // old files keep their single drag point
    const p = edgePts(e), m = p[12]; return { x: m.x, y: m.y, curve: true }; } if (e.kind !== 'elbow') return null; const p = edgePts(e); return p.length === 4 ? { x: (p[1].x + p[2].x) / 2, y: (p[1].y + p[2].y) / 2, horizontal: Math.abs(p[1].y - p[2].y) < 0.01 } : null; };
function handlesOf(s) { const [x0, y0, x1, y1] = rectOfS(s), xm = (x0 + x1) / 2, ym = (y0 + y1) / 2; return { nw: [x0, y0], n: [xm, y0], ne: [x1, y0], e: [x1, ym], se: [x1, y1], s: [xm, y1], sw: [x0, y1], w: [x0, ym] }; }
let fRenderPage = null, erdFocusReq = null, fHoverRow = null;
const bdOn = () => F.backdrop && (fRenderPage === null ? (F.cur || 0) : fRenderPage) === 0;
function freeContent(withUi) {
  let m = '';
  if (bdOn()) m += `<svg x="0" y="0" width="${F.backdrop.w}" height="${F.backdrop.h}" viewBox="0 0 ${F.backdrop.w} ${F.backdrop.h}" overflow="visible" pointer-events="none" data-bd="1">${F.backdrop.inner}</svg>`;
  const lit = withUi ? litEdges() : null; let inv = null;
  if (lit && fPin) { inv = new Set(fPin.id ? [fPin.id] : []); for (const id of lit) { const e = fEdge(id); if (e) { inv.add(e.a.shape); inv.add(e.b.shape); } } }   // pinned: tables with no link to it fade away
  for (const s of F.shapes.filter(fVisible)) m += `<g data-s="${s.id}"${s.rot ? ` transform="rotate(${s.rot} ${s.x + s.w / 2} ${s.y + s.h / 2})"` : ''}${inv && s.type === 'erd' && !inv.has(s.id) ? ' opacity=".3"' : ''}>${shapeBody(s)}${shapeText(s)}</g>`;
  m += relStripes();
  // edges are drawn under the shapes' text but over their fill, like draw.io connectors
  const edges = F.edges.filter((q) => fVisible(q) && !q.off).map((e) => edgeMarkup(e, withUi && fSel.has(e.id), lit ? lit.has(e.id) : undefined)).join('');
  return edges + m + (withUi ? freeOverlay() : '');
}
function freeOverlay() {
  let o = '';
  for (const q of F.shapes) if (q.link && fVisible(q)) o += `<circle cx="${q.x + q.w - 2}" cy="${q.y + 2}" r="9" fill="#007aff" stroke="#fff" stroke-width="2" pointer-events="none"/><text x="${q.x + q.w - 2}" y="${q.y + 6}" text-anchor="middle" font-size="12" font-weight="700" fill="#fff" pointer-events="none">↗</text>`;   // this shape opens another tab
  const sel = [...fSel].map(fShape).filter((q) => q && fVisible(q));
  for (const s of sel) o += `<rect x="${s.x - 3}" y="${s.y - 3}" width="${s.w + 6}" height="${s.h + 6 + (s.type === 'actor' ? 20 : 0)}" rx="4" fill="none" stroke="#007aff" stroke-width="1.5" stroke-dasharray="5 3" pointer-events="none"${s.rot ? ` transform="rotate(${s.rot} ${s.x + s.w / 2} ${s.y + s.h / 2})"` : ''}/>`;
  if (sel.length === 1 && !fDrag?.kind?.startsWith('e')) {
    const s = sel[0];
    if (!s.rot) for (const [k, [hx, hy]] of Object.entries(handlesOf(s))) o += `<rect x="${hx - HANDLE / 2}" y="${hy - HANDLE / 2}" width="${HANDLE}" height="${HANDLE}" fill="#fff" stroke="#007aff" stroke-width="1.5" data-h="${k}"/>`;
    const rh = rotHandle(s); o += `<line x1="${portPt(s, 't').x}" y1="${portPt(s, 't').y}" x2="${rh.x}" y2="${rh.y}" stroke="#007aff" stroke-width="1" pointer-events="none"/><circle cx="${rh.x}" cy="${rh.y}" r="6" fill="#fff" stroke="#007aff" stroke-width="1.8"/><path d="M${rh.x - 2.5} ${rh.y} a2.5 2.5 0 1 1 2.5 2.5" fill="none" stroke="#007aff" stroke-width="1.2" pointer-events="none"/>`;
    if (s.type === 'erd') { const ax = s.x + s.w / 2, ay = s.y + s.h + 18; o += `<circle cx="${ax}" cy="${ay}" r="9" fill="#fff" stroke="#007aff" stroke-width="1.5"/><path d="M${ax - 4} ${ay}h8M${ax} ${ay - 4}v8" stroke="#007aff" stroke-width="1.8" stroke-linecap="round"/>`; }
    if (s.type === 'erd') {   // one connector dot on each side of every field, plus top and bottom for the whole table
      (s.attrs || []).forEach((a, i) => { const cy = erdRowY(s, i); for (const [px, pp] of [[s.x - 13, 'l'], [s.x + s.w + 13, 'r']]) o += `<circle cx="${px}" cy="${cy}" r="5" fill="#007aff" stroke="#fff" stroke-width="1.5"/>`; });
      for (const p of ['t', 'b']) { const q = portOut(s, p); o += `<circle cx="${q.x}" cy="${q.y}" r="6" fill="#007aff" stroke="#fff" stroke-width="1.5"/>`; }
    } else for (const p of ['t', 'r', 'b', 'l']) { const q = portOut(s, p); o += `<circle cx="${q.x}" cy="${q.y}" r="6" fill="#007aff" stroke="#fff" stroke-width="1.5"/>`; }
  }
  { const lit = litEdges();
    if (lit) for (const id of lit) { const e = fEdge(id); if (!e || !erdEdge(e)) continue; for (const k of ['a', 'b']) { const q = fShape(e[k].shape), r = e[k].row; if (q && r >= 0 && (q.attrs || [])[r]) o += `<rect x="${q.x + 2}" y="${erdTop(q) + r * ERD_ROW}" width="${q.w - 4}" height="${ERD_ROW}" rx="4" fill="${relColor(e)}" fill-opacity=".22" pointer-events="none"/>`; } } }
  if (fHoverRow && !fDrag) { const hs = fShape(fHoverRow.id); if (hs && hs.type === 'erd' && (hs.attrs || [])[fHoverRow.row]) { const ry = erdTop(hs) + fHoverRow.row * ERD_ROW, cy = ry + ERD_ROW / 2; o += `<rect x="${hs.x + 2}" y="${ry}" width="${hs.w - 4}" height="${ERD_ROW}" rx="4" fill="#007aff" fill-opacity=".09" pointer-events="none"/>`; if (!fSel.has(hs.id)) for (const px of [hs.x - 13, hs.x + hs.w + 13]) o += `<circle cx="${px}" cy="${cy}" r="5" fill="#007aff" stroke="#fff" stroke-width="1.5"/>`; } }
  if (fHover && fDrag?.kind === 'edge') { const s = fShape(fHover); if (s) o += `<rect x="${s.x - 4}" y="${s.y - 4}" width="${s.w + 8}" height="${s.h + 8}" rx="6" fill="#007aff" fill-opacity=".1" stroke="#007aff" stroke-width="2" pointer-events="none"/>`; }
  for (const id of fSel) {
    const e = fEdge(id); if (!e) continue;
    for (const k of ['a', 'b']) { const p = endPt(e, k); o += `<circle cx="${p.x}" cy="${p.y}" r="6" fill="#fff" stroke="#007aff" stroke-width="2" data-eend="${e.id}:${k}"/>`; }
    if (e.kind !== 'elbow') {   // waypoint handles: round = existing point, small diamond = drag to add one
      const pts = ctrlPts(e);
      for (let i = 0; i < pts.length - 1; i++) { const mx = (pts[i].x + pts[i + 1].x) / 2, my = (pts[i].y + pts[i + 1].y) / 2; o += `<rect x="${mx - 4}" y="${my - 4}" width="8" height="8" transform="rotate(45 ${mx} ${my})" fill="#fff" stroke="#007aff" stroke-width="1.5" opacity=".8"/>`; }
      for (const q of e.wp || []) o += `<circle cx="${q.x}" cy="${q.y}" r="5" fill="#007aff" stroke="#fff" stroke-width="1.5"/>`;
    }
    const bh = bendHandle(e); if (bh) o += `<rect x="${bh.x - 5}" y="${bh.y - 5}" width="10" height="10" rx="2" fill="#007aff" stroke="#fff" stroke-width="1.5"/>`;
  }
  if (fDrag?.kind === 'band') o += `<rect x="${Math.min(fDrag.x0, fDrag.x)}" y="${Math.min(fDrag.y0, fDrag.y)}" width="${Math.abs(fDrag.x - fDrag.x0)}" height="${Math.abs(fDrag.y - fDrag.y0)}" fill="#007aff" fill-opacity=".1" stroke="#007aff" stroke-dasharray="5 3" pointer-events="none"/>`;
  if (fDrag?.kind === 'edge' && fDrag.preview) { const p = fDrag.preview; o += `<polyline points="${p.map((q) => q.x + ',' + q.y).join(' ')}" fill="none" stroke="#007aff" stroke-width="2" stroke-dasharray="6 4" pointer-events="none"/>`; }
  return o;
}
function freeDraw() {
  if (tab !== 'free') return;
  const k = fvp.k, g = $('cFGrid')?.checked !== false;
  $('freeWorld').setAttribute('transform', `translate(${fvp.x} ${fvp.y}) scale(${k})`);
  $('freeWorld').innerHTML = freeContent(true);
  $('freeGrid').setAttribute('width', 10 * k); $('freeGrid').setAttribute('height', 10 * k);
  $('freeGrid').setAttribute('patternTransform', `translate(${fvp.x} ${fvp.y})`);
  $('freeGridRect').setAttribute('fill', g ? 'url(#freeGrid)' : 'none');
  $('bFUndo').disabled = !fHist.length; $('bFRedo').disabled = !fFut.length;
}

// ---------- model operations ----------
function fmut(fn, keepSel) {
  const before = fSnap();
  fn(); fNorm();
  if (fSnap() === before) { freeDraw(); return false; }
  fHist.push(before); if (fHist.length > 150) fHist.shift(); fFut = [];
  freeDraw(); freePanel(); autosave(); return true;
}
function freeUndo() { if (!fHist.length) return; fFut.push(fSnap()); F = JSON.parse(fHist.pop()); fNorm(); freeDraw(); freePanel(); autosave(); }
function freeRedo() { if (!fFut.length) return; fHist.push(fSnap()); F = JSON.parse(fFut.pop()); fNorm(); freeDraw(); freePanel(); autosave(); }
function addShape(type, cx, cy) {
  const k = SHAPE_KINDS.find((q) => q[0] === type); if (!k) return;
  const [w, h] = [k[2], k[3]], id = fNewId('n');   // a database table starts with three fields
  const s = { id, ly: F.curLayer, type, x: fsnap(cx - w / 2), y: fsnap(cy - h / 2), w, h, text: type === 'erd' ? 'Ten_Bang' : type === 'text' ? 'Chữ' : ({ lanev: 'Vai trò', laneh: 'Vai trò', dbtable: 'Ten_Bang\nid (khóa chính)\ncot_1\ncot_2', 'dbtable-s': 'Ten_Bang\nid', dbkey: 'PK  id', dbnote: 'Nguồn: tên file, sheet', milestone: 'Cột mốc' })[type] || '', fill: type === 'text' || type === 'actor' ? 'transparent' : '#ffffff', stroke: type === 'text' ? 'transparent' : '#1d1d1f', sw: 1.5, fs: 13, color: '#1d1d1f' };
  if (type === 'erd') { s.stroke = '#6d5bd0'; s.sw = 1.4; s.sub = ''; s.attrs = [{ name: 'id', type: 'bigint', key: 'pk' }, { name: 'cot_1', type: 'text', key: '' }, { name: 'cot_2', type: 'text', key: '' }]; s.h = erdH(s); }
  fmut(() => { F.shapes.push(s); });
  fSel = new Set([id]); freeDraw(); freePanel();
}
function addImageFile(file, cx, cy) {
  if (!file || !/^image\//.test(file.type)) { say('Chỉ chèn được tệp ảnh (PNG, JPG, GIF, SVG, WebP)', true); return; }
  if (file.size > 6 * 1024 * 1024) { say('Ảnh lớn hơn 6 MB, hãy thu nhỏ trước khi chèn', true); return; }
  const reader = new FileReader();
  reader.onload = () => {
    const img = new Image();
    img.onload = () => {
      const k = Math.min(1, 320 / Math.max(img.naturalWidth, img.naturalHeight, 1)), w = Math.max(20, Math.round(img.naturalWidth * k)), h = Math.max(20, Math.round(img.naturalHeight * k)), id = fNewId('n');
      fmut(() => { F.shapes.push({ id, ly: F.curLayer, type: 'image', src: reader.result, x: fsnap(cx - w / 2), y: fsnap(cy - h / 2), w, h, text: '', fill: 'transparent', stroke: 'transparent', sw: 0, fs: 13, color: '#1d1d1f' }); });
      fSel = new Set([id]); freeDraw(); freePanel();
    };
    img.onerror = () => say('Không đọc được ảnh này', true);
    img.src = reader.result;
  };
  reader.readAsDataURL(file);
}
function addLine(kind, x, y) {
  const k = LINE_KINDS.find((q) => q[0] === kind); if (!k) return;
  const id = fNewId('e'), e = { id, ly: F.curLayer, a: { x: fsnap(x - 60), y: fsnap(y) }, b: { x: fsnap(x + 60), y: fsnap(y + (k[2].kind === 'elbow' ? 40 : 0)) }, kind: k[2].kind || 'straight', arrow: k[2].arrow, dash: !!k[2].dash, color: '#1d1d1f', sw: 1.6 };
  fmut(() => { F.edges.push(e); });
  fSel = new Set([id]); freeDraw(); freePanel();
}
function viewCenter() { const r = $('freeSvg').getBoundingClientRect(); return [(r.width / 2 - fvp.x) / fvp.k, (r.height / 2 - fvp.y) / fvp.k]; }
function delFree() {
  const ids = new Set(fSel); if (!ids.size) return;
  fSel = new Set();
  fmut(() => {
    F.shapes = F.shapes.filter((s) => !ids.has(s.id));
    F.edges = F.edges.filter((e) => !ids.has(e.id) && ['a', 'b'].every((k) => !e[k].shape || !ids.has(e[k].shape)));
  });
  freeDraw(); freePanel();
}
function freeCopy() {
  const sh = [...fSel].map(fShape).filter(Boolean), set = new Set(sh.map((s) => s.id));
  const ed = [...fSel].map(fEdge).filter(Boolean);
  for (const e of F.edges) if (!fSel.has(e.id) && ['a', 'b'].every((k) => !e[k].shape || set.has(e[k].shape)) && ['a', 'b'].some((k) => e[k].shape)) ed.push(e);   // a connector between two copied shapes comes along
  if (!sh.length && !ed.length) { say('Chưa chọn gì để sao chép', true); return; }
  fClip = JSON.parse(JSON.stringify({ shapes: sh, edges: ed.filter((e) => ['a', 'b'].every((k) => !e[k].shape || set.has(e[k].shape))) }));
  say('Đã sao chép ' + (sh.length + ed.length) + ' đối tượng');
}
function freePaste() {
  if (!fClip) { say('Chưa sao chép gì', true); return; }
  const map = {}, dx = 30, dy = 30, ids = [];
  const gmap = {};
  const shapes = fClip.shapes.map((s) => { const id = fNewId('n'); map[s.id] = id; ids.push(id); const n = { ...s, id, x: s.x + dx, y: s.y + dy }; if (s.grp) n.grp = s.grp.split('/').map((q) => (gmap[q] ||= fNewId('g'))).join('/'); return n; });
  const edges = fClip.edges.map((e) => {
    const id = fNewId('e'); ids.push(id); const n = { ...JSON.parse(JSON.stringify(e)), id };
    for (const k of ['a', 'b']) if (n[k].shape) n[k].shape = map[n[k].shape]; else { n[k].x += dx; n[k].y += dy; }
    return n;
  });
  fmut(() => { F.shapes.push(...shapes); F.edges.push(...edges); });
  fSel = new Set(ids); fClip = JSON.parse(JSON.stringify({ shapes: shapes.map((s) => ({ ...s })), edges })); freeDraw(); freePanel();
}
function freeOrder(dir) { // bring to front or send to back
  const ids = new Set(fSel);
  fmut(() => {
    const pick = F.shapes.filter((s) => ids.has(s.id)), rest = F.shapes.filter((s) => !ids.has(s.id));
    F.shapes = dir === 'front' ? [...rest, ...pick] : [...pick, ...rest];
  });
}
function freeAlign(kind) {
  const ss = [...fSel].map(fShape).filter(Boolean);
  if (ss.length < 2) { say('Cần chọn từ hai hình', true); return; }
  const L = Math.min(...ss.map((s) => s.x)), R = Math.max(...ss.map((s) => s.x + s.w)), T = Math.min(...ss.map((s) => s.y)), B = Math.max(...ss.map((s) => s.y + s.h));
  fmut(() => {
    const list = ss.map((s) => fShape(s.id));
    if (kind === 'distH' || kind === 'distV') {
      if (list.length < 3) return;
      const h = kind === 'distH', at = h ? 'x' : 'y', sz = h ? 'w' : 'h', sorted = [...list].sort((a, b) => a[at] - b[at]);
      const gap = ((h ? R - L : B - T) - sorted.reduce((n, s) => n + s[sz], 0)) / (sorted.length - 1);
      let cur = h ? L : T; for (const s of sorted) { s[at] = Math.round(cur); cur += s[sz] + gap; }
      return;
    }
    for (const s of list) {
      if (kind === 'left') s.x = L; else if (kind === 'right') s.x = R - s.w; else if (kind === 'cx') s.x = Math.round((L + R) / 2 - s.w / 2);
      else if (kind === 'top') s.y = T; else if (kind === 'bottom') s.y = B - s.h; else if (kind === 'cy') s.y = Math.round((T + B) / 2 - s.h / 2);
    }
  });
}
const expandGroups = (ids) => {   // a shape in a group brings the whole group along
  const out = new Set(ids);
  const top = (g) => g.split('/')[0];   // nested groups are stored outermost first ("outer/inner"); a click takes the outermost
  for (const id of ids) { const s = fShape(id); if (s?.grp) for (const q of F.shapes) if (q.grp && top(q.grp) === top(s.grp)) out.add(q.id); }
  return out;
};
function groupSel() {
  const ids = [...fSel].filter(fShape);
  if (ids.length < 2) { say('Cần chọn từ hai hình để nhóm', true); return; }
  const g = fNewId('g');
  fmut(() => { for (const id of ids) { const o = fShape(id); o.grp = o.grp ? g + '/' + o.grp : g; } });
  say('Đã nhóm ' + ids.length + ' hình (Cmd + Shift + G để bỏ nhóm)');
}
function ungroupSel() { fmut(() => { for (const id of fSel) { const s = fShape(id); if (s?.grp) { const r = s.grp.split('/').slice(1).join('/'); if (r) s.grp = r; else delete s.grp; } } }); }   // peels the outermost level
function freeFit() {
  const r = $('freeSvg').getBoundingClientRect(), b = fBounds(), bw = Math.max(1, b[2] - b[0]), bh = Math.max(1, b[3] - b[1]);
  fvp.k = Math.min(1.5, Math.max(0.15, Math.min((r.width - 80) / bw, (r.height - 80) / bh)));
  fvp.x = (r.width - bw * fvp.k) / 2 - b[0] * fvp.k; fvp.y = (r.height - bh * fvp.k) / 2 - b[1] * fvp.k;
  freeDraw();
}
function freeZoom(f) { const r = $('freeSvg').getBoundingClientRect(), px = r.width / 2, py = r.height / 2, k0 = fvp.k; fvp.k = Math.min(4, Math.max(0.15, k0 * f)); fvp.x = px - (px - fvp.x) * (fvp.k / k0); fvp.y = py - (py - fvp.y) * (fvp.k / k0); freeDraw(); }

// ---------- palette ----------
function iconShape(type) {
  const k = SHAPE_KINDS.find((q) => q[0] === type), sq = type === 'square' || type === 'circle' || type === 'actor' || type === 'cylinder';
  const tall = type === 'lifeline' || type === 'arrow-u' || type === 'arrow-d', w = sq || type === 'or' || type === 'sum' || type === 'interface' || tall || type === 'cross' || type === 'star' || type === 'pentagon' || type === 'octagon' || type === 'ring' ? 24 : 38, h = type === 'actor' || tall ? 30 : w === 24 ? 24 : 24;
  const s = { type, x: (48 - w) / 2, y: (36 - h) / 2, w, h, fill: '#ffffff', stroke: '#444', sw: 1.2, dash: false };
  return `<svg viewBox="0 0 48 36" width="44" height="34">${type === 'text' ? '<text x="24" y="23" font-size="11" text-anchor="middle" fill="#444">Text</text>' : shapeBody(s)}</svg>`;
}
function iconLine(k) {
  const o = k[2], dash = o.dash ? ' stroke-dasharray="3 2"' : '', path = o.kind === 'elbow' ? 'M6 28 H20 V10 H38' : 'M6 28 L38 10';
  const head = o.arrow !== 'none' ? '<polygon points="42,8 33,8.6 36.5,15" fill="#444" transform="translate(-1 0)"/>' : '';
  return `<svg viewBox="0 0 48 36" width="44" height="34"><path d="${path}" fill="none" stroke="#444" stroke-width="1.4"${dash}/>${o.arrow === 'both' ? '<polygon points="4,31 12,28 8,25" fill="#444"/>' : ''}${o.kind === 'elbow' ? (o.arrow !== 'none' ? '<polygon points="42,10 34,6.5 34,13.5" fill="#444"/>' : '') : head}</svg>`;
}
const PALK = 'spcflowchart.palhide'; let palHide = []; try { palHide = JSON.parse(localStorage.getItem(PALK) || '[]'); } catch (e) { palHide = []; }
function palMenu(anchor) {
  document.querySelector('.addmenu')?.remove();
  const cats = [...Object.entries(SHAPE_CATS), ['_line', 'Đường nối và mũi tên']], m = document.createElement('div'); m.className = 'addmenu palcfg'; m.style.zIndex = 400;
  m.innerHTML = '<div class="pch">Chọn bộ hình hiện trong bảng</div>' + cats.map(([k, t]) => `<label class="pci"><input type="checkbox" data-k="${k}"${palHide.includes(k) ? '' : ' checked'}> ${esc(t)}</label>`).join('') + '<div class="pcf"><button data-a="all">Hiện tất cả</button><button data-a="flow">Chỉ quy trình</button><button data-a="db">Chỉ CSDL</button></div>';
  document.body.appendChild(m); const r = anchor.getBoundingClientRect(); m.style.left = Math.min(r.left, innerWidth - 240) + 'px'; m.style.top = r.bottom + 4 + 'px'; m.onclick = (e) => e.stopPropagation();
  const apply = () => { try { localStorage.setItem(PALK, JSON.stringify(palHide)); } catch (e) { /* ignore */ } buildPalette($('freeSearch').value); };
  m.querySelectorAll('input').forEach((c) => { c.onchange = () => { palHide = palHide.filter((x) => x !== c.dataset.k); if (!c.checked) palHide.push(c.dataset.k); apply(); }; });
  m.querySelectorAll('[data-a]').forEach((b) => { b.onclick = () => { const a = b.dataset.a; palHide = a === 'all' ? [] : a === 'flow' ? ['d', 'a', 'u', 'b'] : ['f', 'q', 'a', 'u', 'b']; apply(); m.querySelectorAll('input').forEach((c) => { c.checked = !palHide.includes(c.dataset.k); }); }; });
  setTimeout(() => document.addEventListener('click', function off() { m.remove(); document.removeEventListener('click', off); }, { once: true }), 0);
}
function buildPalette(filter) {
  const q = (filter || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  const ok = (t) => !q || t.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').includes(q);
  const sh = SHAPE_KINDS.filter((k) => ok(k[1])), ln = LINE_KINDS.filter((k) => ok(k[1]));
  const sections = Object.entries(SHAPE_CATS).filter(([c]) => !palHide.includes(c)).map(([c, name]) => [name, sh.filter((k) => k[4] === c)]).filter(([, list]) => list.length);
  $('freePal').innerHTML = `${sections.map(([name, list]) => `<div class="palh">${name}</div><div class="palg">${list.map((k) => `<button class="pali" draggable="true" data-shape="${k[0]}" title="${esc(k[1])}">${iconShape(k[0])}</button>`).join('')}</div>`).join('')}
    ${ln.length && !palHide.includes('_line') ? `<div class="palh">Đường nối và mũi tên</div><div class="palg">${ln.map((k) => `<button class="pali" draggable="true" data-line="${k[0]}" title="${esc(k[1])}">${iconLine(k)}</button>`).join('')}</div>` : ''}
    ${!sections.length && (!ln.length || palHide.includes('_line')) ? '<div class="hint">Không có hình phù hợp, hoặc các bộ hình đang ẩn. Bấm biểu tượng bánh răng để chọn bộ hình.</div>' : ''}`;
  $('freePal').querySelectorAll('.pali').forEach((b) => {
    b.addEventListener('click', () => { const [cx, cy] = viewCenter(); const off = (F.shapes.length % 5) * 14; if (b.dataset.shape) addShape(b.dataset.shape, cx + off, cy + off); else addLine(b.dataset.line, cx + off, cy + off); });
    b.addEventListener('dragstart', (ev) => { ev.dataTransfer.setData('text/spc-free', JSON.stringify({ shape: b.dataset.shape, line: b.dataset.line })); ev.dataTransfer.effectAllowed = 'copy'; });
  });
}

// ---------- pointer interaction ----------
function fworld(ev) { const r = $('freeSvg').getBoundingClientRect(); return [(ev.clientX - r.left - fvp.x) / fvp.k, (ev.clientY - r.top - fvp.y) / fvp.k]; }
function fhit(x, y) {
  const k = 1 / fvp.k;
  for (const id of fSel) {
    const e = fEdge(id); if (!e) continue; let hitW = null;
    for (const kk of ['a', 'b']) { const p = endPt(e, kk); if (Math.hypot(x - p.x, y - p.y) < 9 * k) return { t: 'eend', id, k: kk }; }
    if (e.kind !== 'elbow') {
      (e.wp || []).forEach((q, i) => { if (!hitW && Math.hypot(x - q.x, y - q.y) < 9 * k) hitW = { t: 'ewp', id, i }; });
      if (hitW) return hitW;
      const pts = ctrlPts(e);
      for (let i = 0; i < pts.length - 1; i++) { const mx = (pts[i].x + pts[i + 1].x) / 2, my = (pts[i].y + pts[i + 1].y) / 2; if (Math.hypot(x - mx, y - my) < 8 * k) return { t: 'emid', id, i }; }
    }
    const bh = bendHandle(e); if (bh && Math.hypot(x - bh.x, y - bh.y) < 9 * k) return { t: 'ebend', id, horizontal: bh.horizontal, curve: bh.curve };
  }
  const sel = [...fSel].map(fShape).filter(Boolean);
  if (sel.length === 1) {
    const s = sel[0];
    const rh = rotHandle(s); if (Math.hypot(x - rh.x, y - rh.y) < 9 * k) return { t: 'rotate', id: s.id };
    if (!s.rot) for (const [hk, [hx, hy]] of Object.entries(handlesOf(s))) if (Math.abs(x - hx) < 7 * k && Math.abs(y - hy) < 7 * k) return { t: 'resize', id: s.id, h: hk };
    if (s.type === 'erd' && Math.hypot(x - (s.x + s.w / 2), y - (s.y + s.h + 18)) < 11 * k) return { t: 'erdadd', id: s.id };
    if (s.type === 'erd') {
      for (let i = 0; i < (s.attrs || []).length; i++) { const cy = erdRowY(s, i); if (Math.hypot(x - (s.x - 13), y - cy) < 8 * k) return { t: 'port', id: s.id, p: 'l', row: i }; if (Math.hypot(x - (s.x + s.w + 13), y - cy) < 8 * k) return { t: 'port', id: s.id, p: 'r', row: i }; }
      for (const p of ['t', 'b']) { const q = portOut(s, p); if (Math.hypot(x - q.x, y - q.y) < 9 * k) return { t: 'port', id: s.id, p }; }
    } else for (const p of ['t', 'r', 'b', 'l']) { const q = portOut(s, p); if (Math.hypot(x - q.x, y - q.y) < 9 * k) return { t: 'port', id: s.id, p }; }
  }
  if (fHoverRow) { const hs = fShape(fHoverRow.id); if (hs && hs.type === 'erd') { const cy = erdRowY(hs, fHoverRow.row); if (Math.hypot(x - (hs.x - 13), y - cy) < 8 * k) return { t: 'port', id: hs.id, p: 'l', row: fHoverRow.row }; if (Math.hypot(x - (hs.x + hs.w + 13), y - cy) < 8 * k) return { t: 'port', id: hs.id, p: 'r', row: fHoverRow.row }; } }
  for (let i = F.shapes.length - 1; i >= 0; i--) { const s = F.shapes[i]; if (!fFree(s)) continue; const u = rotAbout(s, x, y, -1); if (inR(u.x, u.y, [s.x, s.y, s.x + s.w, s.y + s.h + (s.type === 'actor' ? 20 : 0)])) return { t: 'shape', id: s.id }; }
  for (let i = F.edges.length - 1; i >= 0; i--) { const e = F.edges[i]; if (!fFree(e)) continue; const pts = edgePts(e); for (let j = 0; j < pts.length - 1; j++) if (dseg(x, y, pts[j], pts[j + 1]) < 7 * k) return { t: 'edge', id: e.id }; }
  return null;
}
function freeSelect(ids, add) { fSel = add ? new Set([...fSel, ...ids]) : new Set(ids); freeDraw(); freePanel(); }
(() => {
  const svg = $('freeSvg'), stage = $('freeCanvas');
  svg.addEventListener('pointerdown', (ev) => {
    clearTimeout(fEditT);
    if (ev.button !== 0 && ev.button !== 1) return;
    $('freeEdit')?.remove();
    const [x, y] = fworld(ev), h = ev.button === 1 || fSpace ? null : fhit(x, y);
    svg.setPointerCapture(ev.pointerId);
    if (ev.button === 1 || fSpace) { fDrag = { kind: 'pan', sx: ev.clientX, sy: ev.clientY, vx: fvp.x, vy: fvp.y }; return; }
    if (h?.t === 'shape' && (ev.metaKey || ev.ctrlKey) && fShape(h.id)?.link) { gotoSheetByTitle(fShape(h.id).link); return; }   // follow the link to another tab
    if (!h) { fPin = null; if (!ev.shiftKey && fSel.size) { fSel = new Set(); freePanel(); } fDrag = { kind: 'band', x0: x, y0: y, x, y, base: ev.shiftKey ? [...fSel] : [] }; freeDraw(); return; }
    if (h.t === 'eend') { fDrag = { kind: 'eend', id: h.id, k: h.k, before: fSnap(), moved: false }; return; }
    if (h.t === 'rotate') { fDrag = { kind: 'rotate', id: h.id, before: fSnap(), moved: false }; return; }
    if (h.t === 'ewp' && ev.altKey) { fmut(() => { const e = fEdge(h.id); e.wp.splice(h.i, 1); if (!e.wp.length) delete e.wp; }, true); return; }   // Alt + click removes a waypoint
    if (h.t === 'ewp' || h.t === 'emid') {
      const before = fSnap(), e = fEdge(h.id);
      if (h.t === 'emid') { e.wp = e.wp || []; e.wp.splice(h.i, 0, { x: fsnap(x), y: fsnap(y) }); }
      fDrag = { kind: 'ewp', id: h.id, i: h.t === 'emid' ? h.i : h.i, before, moved: h.t === 'emid' }; freeDraw(); return;
    }
    if (h.t === 'ebend') { fDrag = { kind: 'ebend', id: h.id, horizontal: h.horizontal, curve: h.curve, before: fSnap(), moved: false }; return; }
    if (h.t === 'resize') { const s = fShape(h.id); fDrag = { kind: 'resize', id: h.id, h: h.h, o: { x: s.x, y: s.y, w: s.w, h: s.h }, before: fSnap(), moved: false }; return; }
    if (h.t === 'erdadd') { erdAddField(h.id); return; }
    if (fLinkMode && h.t === 'shape' && fShape(h.id)?.type === 'erd') { const q = fShape(h.id), row = erdRowAt(q, y); if (row >= 0) { fDrag = { kind: 'edge', from: { shape: q.id, port: x < q.x + q.w / 2 ? 'l' : 'r', row }, x0: x, y0: y, moved: false }; return; } }
    if (h.t === 'port') { fDrag = { kind: 'edge', from: { shape: h.id, port: h.p, ...(h.row !== undefined ? { row: h.row } : {}) }, x0: x, y0: y, moved: false }; return; }
    if (h.t === 'edge') { fSel = ev.shiftKey ? new Set([...fSel, h.id]) : new Set([h.id]); freeDraw(); freePanel(); fDrag = { kind: 'moveE', id: h.id, before: fSnap(), x0: x, y0: y, moved: false, orig: JSON.parse(JSON.stringify(fEdge(h.id))) }; return; }
    // a shape: shift toggles, otherwise select (keeping a group) and start moving
    if (ev.shiftKey) { const on = fSel.has(h.id); for (const i of expandGroups([h.id])) on ? fSel.delete(i) : fSel.add(i); freeDraw(); freePanel(); return; }
    const sh0 = fShape(h.id), sole = fSel.size === 1 && fSel.has(h.id) && sh0.type === 'erd';   // a click on a field of an already selected table edits it, like a cell in a sheet
    const edit0 = sole ? { row: y < sh0.y + ERD_HEAD ? -1 : erdRowAt(sh0, y), part: x > sh0.x + sh0.w * 0.55 ? 'type' : 'name' } : null;
    if (!fSel.has(h.id)) { fSel = expandGroups([h.id]); freePanel(); }
    const ids = [...fSel].filter(fShape);
    fDrag = { kind: 'move', ids, orig: Object.fromEntries(ids.map((i) => [i, [fShape(i).x, fShape(i).y]])), x0: x, y0: y, before: fSnap(), moved: false, primary: h.id, edit: edit0 && (edit0.row >= 0 || y < sh0.y + ERD_HEAD) ? edit0 : null };
    freeDraw();
  });
  svg.addEventListener('pointerleave', () => { if (fHoverRow || fHoverEdge) { fHoverRow = null; fHoverEdge = null; freeDraw(); } fieldNote(null, null); });
  svg.addEventListener('pointermove', (ev) => {
    if (!fDrag) { hoverErd(ev); return; }
    if (fDrag.moved !== false) fieldNote(null, null);
    if (fDrag.kind === 'pan') { fvp.x = fDrag.vx + ev.clientX - fDrag.sx; fvp.y = fDrag.vy + ev.clientY - fDrag.sy; freeDraw(); return; }
    const [x, y] = fworld(ev), d = fDrag;
    if (d.kind === 'band') { d.x = x; d.y = y; freeDraw(); return; }
    if (d.kind === 'move') {
      if (!d.moved && Math.hypot(x - d.x0, y - d.y0) < 4 / fvp.k) return;
      d.moved = true;
      const o = d.orig[d.primary], dx = fsnap(o[0] + x - d.x0) - o[0], dy = fsnap(o[1] + y - d.y0) - o[1];
      for (const i of d.ids) { const q = d.orig[i], s = fShape(i); s.x = q[0] + dx; s.y = q[1] + dy; }
      freeDraw(); return;
    }
    if (d.kind === 'moveE') {
      if (!d.moved && Math.hypot(x - d.x0, y - d.y0) < 4 / fvp.k) return;
      d.moved = true; const e = fEdge(d.id), dx = x - d.x0, dy = y - d.y0;
      for (const k of ['a', 'b']) if (!d.orig[k].shape) { e[k].x = fsnap(d.orig[k].x + dx); e[k].y = fsnap(d.orig[k].y + dy); }
      freeDraw(); return;
    }
    if (d.kind === 'rotate') {
      d.moved = true; const s0 = fShape(d.id); let a = Math.atan2(y - (s0.y + s0.h / 2), x - (s0.x + s0.w / 2)) * 180 / Math.PI + 90;
      a = ((a % 360) + 360) % 360; if (!ev.altKey) a = Math.round(a / 15) * 15;
      if (a % 360) s0.rot = a % 360; else delete s0.rot;
      freeDraw(); return;
    }
    if (d.kind === 'ewp') { d.moved = true; fEdge(d.id).wp[d.i] = { x: fsnap(x), y: fsnap(y) }; freeDraw(); return; }
    if (d.kind === 'ebend') { d.moved = true; if (d.curve) fEdge(d.id).cp = { x: fsnap(x), y: fsnap(y) }; else fEdge(d.id).bend = fsnap(d.horizontal ? y : x); freeDraw(); return; }
    if (d.kind === 'resize') {
      d.moved = true; const s = fShape(d.id), o = d.o; let { x: nx, y: ny, w: nw, h: nh } = o;
      const px = fsnap(x), py = fsnap(y);
      if (d.h.includes('e')) nw = Math.max(20, px - o.x);
      if (d.h.includes('s')) nh = Math.max(20, py - o.y);
      if (d.h.includes('w')) { nx = Math.min(px, o.x + o.w - 20); nw = o.x + o.w - nx; }
      if (d.h.includes('n')) { ny = Math.min(py, o.y + o.h - 20); nh = o.y + o.h - ny; }
      if (ev.shiftKey && (o.w / o.h)) { const ratio = o.w / o.h; if (d.h.length === 2) nh = nw / ratio; }
      Object.assign(s, { x: nx, y: ny, w: nw, h: nh }); freeDraw(); return;
    }
    if (d.kind === 'edge') {
      if (!d.moved && Math.hypot(x - d.x0, y - d.y0) < 6 / fvp.k) return;
      d.moved = true;
      const t = fhit(x, y); fHover = t && (t.t === 'shape' || t.t === 'port') && t.id !== undefined ? t.id : null;
      const tmp = { a: d.from, b: { x, y }, kind: 'straight' }; d.preview = edgePts(tmp); freeDraw(); return;
    }
    if (d.kind === 'eend') {
      d.moved = true; const t = fhit(x, y); fHover = t && (t.t === 'shape' || t.t === 'port') ? t.id : null; const e = fEdge(d.id);
      e[d.k] = { x: fsnap(x), y: fsnap(y) }; freeDraw();
    }
  });
  svg.addEventListener('pointerup', (ev) => {
    const d = fDrag; fDrag = null; fHover = null; if (!d) return;
    const [x, y] = fworld(ev);
    if (d.kind === 'pan') return;
    if (d.kind === 'band') {
      const box = [Math.min(d.x0, x), Math.min(d.y0, y), Math.max(d.x0, x), Math.max(d.y0, y)];
      const hit = F.shapes.filter((s) => fFree(s) && s.x < box[2] && s.x + s.w > box[0] && s.y < box[3] && s.y + s.h > box[1]).map((s) => s.id);
      const hitE = F.edges.filter((e) => edgePts(e).every((p) => inR(p.x, p.y, box))).map((e) => e.id);
      fSel = expandGroups([...d.base, ...hit, ...hitE]); freeDraw(); freePanel(); return;
    }
    const commit = () => { fHist.push(d.before); if (fHist.length > 150) fHist.shift(); fFut = []; autosave(); freeDraw(); freePanel(); };
    if (['move', 'moveE', 'resize', 'rotate', 'ebend', 'ewp'].includes(d.kind)) { if (d.moved) commit(); else { freeDraw(); hoverErd(ev); if (d.edit) { const ed = d.edit, pid = d.primary; clearTimeout(fEditT); fEditT = setTimeout(() => erdEdit(pid, ed.row, ed.part), 280); } } return; }
    if (d.kind === 'edge') {
      if (!d.moved) { freeDraw(); return; }
      const t = fhit(x, y), tgt = t && (t.t === 'shape' || t.t === 'port') ? fShape(t.id) : null, id = fNewId('e');
      const src = endAt(d.from), b = tgt && (tgt.id !== d.from.shape || tgt.type === 'erd') ? endFor(tgt, x, y, src) : { x: fsnap(x), y: fsnap(y) };
      const rel = d.from.row !== undefined || (b.row !== undefined);   // field to field: a relationship, drawn as an elbow line with 1 and N
      fmut(() => { F.edges.push({ id, ly: F.curLayer, a: d.from, b, kind: rel ? 'elbow' : 'straight', arrow: rel ? 'none' : 'end', dash: false, color: rel ? '' : '#1d1d1f', sw: 1.6, ...(rel ? { ca: 'N', cb: '1' } : {}) }); });
      fSel = new Set([id]); freeDraw(); freePanel(); return;
    }
    if (d.kind === 'eend') {
      const e = fEdge(d.id), t = fhit(x, y), tgt = t && (t.t === 'shape' || t.t === 'port') ? fShape(t.id) : null;
      if (tgt) e[d.k] = endFor(tgt, x, y, endPt(e, d.k === 'a' ? 'b' : 'a'));
      commit();
    }
  });
  svg.addEventListener('dblclick', (ev) => {
    const [x, y] = fworld(ev), h = fhit(x, y);
    if (h && h.t === 'shape' && fShape(h.id)?.type === 'erd') { clearTimeout(fEditT); document.getElementById('freeEdit')?.remove(); const q = fShape(h.id), i = erdRowAt(q, y), row = y < q.y + ERD_HEAD ? -1 : i; fPin = fPin && fPin.id === h.id && fPin.row === row ? null : { id: h.id, row }; fSel = new Set([h.id]); freeDraw(); freePanel(); }   // double-click lights every link of the field (or table) and keeps it lit; again to release
    else if (h && h.t === 'edge' && fEdge(h.id) && erdEdge(fEdge(h.id))) openRelDialog(h.id);
    else if (h && (h.t === 'shape' || h.t === 'edge')) freeEditText(h.id);
    else if (!h && bdOn() && !ev.altKey && x >= 0 && y >= 0 && x <= F.backdrop.w && y <= F.backdrop.h && window.editBackdropSource) editBackdropSource();   // double-click the diagram itself: edit its source tab (Alt + double-click still adds text)
    else if (!h) { addShape('text', x, y); freeEditText(F.shapes[F.shapes.length - 1].id); }
  });
  svg.addEventListener('wheel', (ev) => {
    ev.preventDefault();
    const r = svg.getBoundingClientRect();
    if (ev.ctrlKey || ev.metaKey) {   // pinch or Cmd + scroll: zoom around the pointer
      const px = ev.clientX - r.left, py = ev.clientY - r.top, k0 = fvp.k;
      fvp.k = Math.min(4, Math.max(0.15, k0 * Math.exp(-ev.deltaY * 0.01)));
      fvp.x = px - (px - fvp.x) * (fvp.k / k0); fvp.y = py - (py - fvp.y) * (fvp.k / k0);
    } else { fvp.x -= ev.deltaX; fvp.y -= ev.deltaY; }   // two-finger scroll pans
    freeDraw();
  }, { passive: false });
  stage.addEventListener('dragover', (ev) => { if (ev.dataTransfer.types.includes('text/spc-free') || ev.dataTransfer.types.includes('Files')) { ev.preventDefault(); ev.dataTransfer.dropEffect = 'copy'; } });
  stage.addEventListener('drop', (ev) => {
    const file = ev.dataTransfer.files?.[0];
    if (file) { ev.preventDefault(); const [fx, fy] = fworld(ev); addImageFile(file, fx, fy); return; }
    const raw = ev.dataTransfer.getData('text/spc-free'); if (!raw) return; ev.preventDefault();
    const o = JSON.parse(raw), [x, y] = fworld(ev);
    if (o.shape) addShape(o.shape, x, y); else if (o.line) addLine(o.line, x, y);
  });
})();
const fieldHasNote = (a) => !!(a.note || a.who || a.ex || a.use);
function fieldNote(ev, hit) {   // floating card for the field under the cursor: what it is, its note, and what it is linked to
  let c = document.getElementById('fieldNote');
  if (!hit) { if (c) c.style.display = 'none'; return; }
  const q = fShape(hit.id), a = q && (q.attrs || [])[hit.row]; if (!a) { if (c) c.style.display = 'none'; return; }
  if (!c) { c = document.createElement('div'); c.id = 'fieldNote'; c.style.cssText = 'position:fixed;z-index:60;width:300px;background:var(--panel,#fff);color:var(--ink,#1d1d1f);border:1px solid var(--line,#d2d2d7);border-radius:10px;box-shadow:0 8px 24px rgba(0,0,0,.18);padding:10px 12px;font:12.5px/1.45 -apple-system,system-ui,sans-serif;pointer-events:none;display:none'; document.body.appendChild(c); }
  const links = F.edges.filter((e) => erdEdge(e) && ['a', 'b'].some((k) => e[k].shape === q.id && e[k].row === hit.row)).map((e) => { const me = e.a.shape === q.id && e.a.row === hit.row ? 'a' : 'b', ot = e[me === 'a' ? 'b' : 'a'], os = fShape(ot.shape), oa = os && ot.row >= 0 ? (os.attrs || [])[ot.row] : null; return `<div><i style="display:inline-block;width:14px;height:3px;border-radius:2px;background:${relColor(e)};vertical-align:middle;margin-right:6px"></i>${esc(os ? os.text : '?')}${oa ? '.<b>' + esc(oa.name) + '</b>' : ''} <span style="opacity:.6">${cardOf(e) || ''}</span></div>`; });
  const kd = { pk: 'Khóa chính', fk: 'Khóa ngoại', uk: 'Khóa duy nhất' }[a.key] || '';
  const row = (l, v) => v ? `<div style="display:grid;grid-template-columns:62px 1fr;gap:6px;margin-top:4px"><span style="opacity:.55;font-size:11px">${l}</span><span style="overflow-wrap:anywhere">${v}</span></div>` : '';
  c.innerHTML = `<div style="font:700 13px ui-monospace,Menlo,monospace">${esc(a.name || '(chưa đặt tên)')}</div><div style="opacity:.6;font-size:11px;margin-bottom:2px">${esc(q.text || '')}${kd ? ' · ' + kd : ''}</div>` + row('Mô tả', esc(a.type || '')) + row('Ý nghĩa', esc(a.note || '').replace(/\n/g, '<br>')) + row('Ai cấp', esc(a.who || '')) + row('Ví dụ', a.ex ? `<span style="font-family:ui-monospace,Menlo,monospace;font-size:12px">${esc(a.ex)}</span>` : '') + row('Dùng nối?', { ok: '<b style="color:#16a34a">Có, dùng để nối</b>', mid: '<b style="color:#d97706">Khóa phụ / để lọc</b>', no: '<b style="color:#dc2626">Không dùng nối</b>' }[a.use] || '') + row('Nối với', links.join('')) + (!fieldHasNote(a) && !a.type && !links.length ? '<div style="opacity:.55;margin-top:4px">Chưa có ghi chú. Chọn bảng, mở “ghi chú…” dưới trường này để ghi ý nghĩa, ai cấp, ví dụ.</div>' : '');
  c.style.display = 'block';
  const W = c.offsetWidth, H = c.offsetHeight; c.style.left = Math.min(ev.clientX + 18, innerWidth - W - 8) + 'px'; c.style.top = Math.max(8, Math.min(ev.clientY - 10, innerHeight - H - 8)) + 'px';
}
function edgeNote(ev, id) {   // card for a relationship line: which fields it joins, the kind, and its label
  let c = document.getElementById('fieldNote');
  const e = id && fEdge(id); if (!e) { if (c && c.dataset.edge) c.style.display = 'none'; return; }
  if (!c) { fieldNote(ev, { id: F.shapes.find((q) => q.type === 'erd')?.id, row: 0 }); c = document.getElementById('fieldNote'); }
  if (!c) return; c.dataset.edge = '1';
  const nm = (k) => { const q = fShape(e[k].shape), a = q && e[k].row >= 0 ? (q.attrs || [])[e[k].row] : null; return `<b>${esc(q ? q.text : '?')}</b>${a ? '.' + esc(a.name) : ''}`; };
  c.innerHTML = `<div style="display:flex;align-items:center;gap:6px"><i style="width:18px;height:3px;border-radius:2px;background:${relColor(e)}"></i><b>Quan hệ ${cardOf(e) || ''}</b></div><div style="margin-top:4px">${nm('a')} → ${nm('b')}</div>${e.label ? `<div style="opacity:.7;margin-top:3px">${esc(e.label)}</div>` : ''}<div style="opacity:.55;font-size:11px;margin-top:4px">Nhấp đúp vào một trường để ghim sáng · bấm đường rồi “Quản lý quan hệ…”</div>`;
  c.style.display = 'block'; const W = c.offsetWidth, H = c.offsetHeight; c.style.left = Math.min(ev.clientX + 18, innerWidth - W - 8) + 'px'; c.style.top = Math.max(8, Math.min(ev.clientY + 12, innerHeight - H - 8)) + 'px';
}
function hoverErd(ev) {   // a table row under the cursor lights up and offers connector dots without selecting the table first
  if (tab !== 'free') return; const [x, y] = fworld(ev); let hit = null;
  for (let i = F.shapes.length - 1; i >= 0; i--) { const q = F.shapes[i]; if (q.type !== 'erd' || !fFree(q)) continue; if (x >= q.x - 18 && x <= q.x + q.w + 18 && y >= q.y && y <= q.y + q.h) { const row = erdRowAt(q, y); if (row >= 0) hit = { id: q.id, row }; break; } }
  let he = null; if (!hit) { const h = fhit(x, y); if (h && h.t === 'edge' && fEdge(h.id) && erdEdge(fEdge(h.id))) he = h.id; }
  const same = ((!hit && !fHoverRow) || (hit && fHoverRow && hit.id === fHoverRow.id && hit.row === fHoverRow.row)) && he === fHoverEdge;
  if (!same) { fHoverRow = hit; fHoverEdge = he; freeDraw(); }
  fieldNote(ev, hit && !fDrag ? hit : null);
  if (!hit) edgeNote(ev, he && !fDrag ? he : null);
}
function erdAddField(id) {
  const q = fShape(id); if (!q) return; fmut(() => { fShape(id).attrs.push({ name: '', type: '', key: '' }); }, true); erdEdit(id, fShape(id).attrs.length - 1, 'name');
}
function erdEdit(id, row, part) {   // edit a field name, a type or the table name right on the canvas; Enter goes down, Tab goes across
  const q = fShape(id); if (!q) return; document.getElementById('freeEdit')?.remove();
  fieldNote(null, null);
  const svg = $('freeSvg').getBoundingClientRect(), host = $('freeCanvas').getBoundingClientRect(), k = fvp.k, ox = svg.left - host.left + fvp.x, oy = svg.top - host.top + fvp.y;
  let x, y, w, h, val; const a = row >= 0 ? q.attrs[row] : null;
  if (!a) { x = q.x + 8; y = q.y + 3; w = q.w - 16; h = 24; val = q.text || ''; part = 'title'; }
  else { y = erdTop(q) + row * ERD_ROW + 2; h = ERD_ROW - 4; if (part === 'type') { x = q.x + q.w * 0.5; w = q.w * 0.5 - 6; val = a.type || ''; } else { const x0 = a.key ? 42 : 8; x = q.x + x0; w = q.w * 0.5 - x0 + 4; val = a.name || ''; } }
  const inp = document.createElement('input'); inp.id = 'freeEdit'; inp.className = 'erdinp'; inp.value = val;
  Object.assign(inp.style, { left: ox + x * k + 'px', top: oy + y * k + 'px', width: Math.max(60, w * k) + 'px', height: Math.max(20, h * k) + 'px', fontSize: Math.max(11, 12 * k) + 'px' });
  $('freeCanvas').appendChild(inp); inp.focus(); inp.select();
  let done = false;
  const commit = (ok, next) => {
    if (done) return; done = true; const v = inp.value.trim(); inp.remove();
    if (!ok && a && !a.name && !a.type && !a.key) { fmut(() => { fShape(id).attrs.splice(row, 1); }, true); return; }   // Esc on a blank new field drops it
    if (ok) fmut(() => { const t = fShape(id); if (!t) return; if (part === 'title') t.text = v || t.text; else t.attrs[row][part] = v; }, true);
    if (next === 'down') { const t = fShape(id); if (row + 1 >= t.attrs.length) { if (v || part === 'type') fmut(() => { t.attrs.push({ name: '', type: '', key: '' }); }, true); else return; } erdEdit(id, row + 1, 'name'); }
    else if (next === 'across') erdEdit(id, row, part === 'name' ? 'type' : 'name');
    else if (next === 'up' && row > 0) erdEdit(id, row - 1, part);
  };
  const born = Date.now(); setTimeout(() => { if (!done) { inp.focus(); inp.select(); } }, 40);
  inp.addEventListener('blur', () => { if (!done && Date.now() - born < 300) { setTimeout(() => { if (!done) inp.focus(); }, 0); return; } commit(true); });   // the click that opened the editor may still be moving focus away
  inp.addEventListener('keydown', (ev) => { ev.stopPropagation(); if (ev.key === 'Escape') commit(false); else if (ev.key === 'Enter') { ev.preventDefault(); commit(true, 'down'); } else if (ev.key === 'Tab') { ev.preventDefault(); commit(true, a ? 'across' : null); } else if (ev.key === 'ArrowUp' && a) { ev.preventDefault(); commit(true, 'up'); } else if (ev.key === 'ArrowDown' && a) { ev.preventDefault(); commit(true, 'down'); } });
}
function freeEditText(id) {
  const o = fShape(id) || fEdge(id); if (!o) return;
  const svg = $('freeSvg').getBoundingClientRect(), host = $('freeCanvas').getBoundingClientRect();
  let x, y, w, h;
  if (o.type) { x = o.x; y = o.y; w = o.w; h = o.h; } else { const pts = edgePts(o), m = { x: (pts[0].x + pts[pts.length - 1].x) / 2, y: (pts[0].y + pts[pts.length - 1].y) / 2 }; x = m.x - 70; y = m.y - 14; w = 140; h = 28; }
  const ta = document.createElement('textarea'); ta.id = 'freeEdit'; ta.className = 'descbox';
  ta.value = o.type ? o.text || '' : o.label || '';
  Object.assign(ta.style, { left: svg.left - host.left + fvp.x + x * fvp.k + 'px', top: svg.top - host.top + fvp.y + y * fvp.k + 'px', width: Math.max(80, w * fvp.k) + 'px', height: Math.max(30, h * fvp.k) + 'px', fontSize: (o.fs || 13) * fvp.k + 'px', textAlign: 'center' });
  $('freeCanvas').appendChild(ta); ta.focus(); ta.select();
  let done = false;
  const commit = (ok) => { if (done) return; done = true; const v = ta.value; ta.remove(); if (ok) fmut(() => { const t = fShape(id) || fEdge(id); if (t) { if (t.type) t.text = v; else if (v) t.label = v; else delete t.label; } }); };
  ta.addEventListener('blur', () => commit(true));
  ta.addEventListener('keydown', (ev) => { if (ev.key === 'Escape') commit(false); else if (ev.key === 'Enter' && !ev.shiftKey) { ev.preventDefault(); commit(true); } ev.stopPropagation(); });
}
document.addEventListener('keydown', (ev) => {
  if (tab !== 'free' || /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName || '')) return;
  const mod = ev.ctrlKey || ev.metaKey, key = ev.key.toLowerCase();
  if (ev.key === ' ') { fSpace = true; ev.preventDefault(); return; }
  if (ev.key === 'Delete' || ev.key === 'Backspace') { ev.preventDefault(); delFree(); }
  else if (mod && key === 'a') { ev.preventDefault(); freeSelect([...F.shapes, ...F.edges].filter(fFree).map((o) => o.id)); }
  else if (mod && key === 'c') { ev.preventDefault(); freeCopy(); }
  else if (mod && key === 'v') { ev.preventDefault(); freePaste(); }
  else if (mod && key === 'd') { ev.preventDefault(); freeCopy(); freePaste(); }
  else if (mod && key === 'g') { ev.preventDefault(); ev.shiftKey ? ungroupSel() : groupSel(); }
  else if (mod && key === 'z') { ev.preventDefault(); ev.shiftKey ? freeRedo() : freeUndo(); }
  else if (mod && key === 'y') { ev.preventDefault(); freeRedo(); }
  else if (ev.key === 'Escape') { fSel = new Set(); fPin = null; freeDraw(); freePanel(); }
  else if (key.startsWith('arrow') && fSel.size) {
    ev.preventDefault(); const st = ev.shiftKey ? 50 : 10, dx = key === 'arrowleft' ? -st : key === 'arrowright' ? st : 0, dy = key === 'arrowup' ? -st : key === 'arrowdown' ? st : 0;
    fmut(() => { for (const id of fSel) { const s = fShape(id); if (s) { s.x += dx; s.y += dy; } } });
  }
});
document.addEventListener('keyup', (ev) => { if (ev.key === ' ') fSpace = false; });
document.addEventListener('paste', (ev) => {   // an image on the clipboard becomes a picture on the page
  if (tab !== 'free' || /INPUT|TEXTAREA/.test(document.activeElement?.tagName || '')) return;
  const file = [...(ev.clipboardData?.files || [])].find((f) => /^image\//.test(f.type));
  if (file) { ev.preventDefault(); const [cx, cy] = viewCenter(); addImageFile(file, cx, cy); }
});

// ---------- inspector ----------
function colorField(label, field, value, list) {
  return `<label>${label}</label><div class="swrow">${list.map((c) => `<button class="sw" data-f="${field}" data-v="${c}" style="background:${c === 'transparent' ? 'repeating-conic-gradient(#ccc 0 25%,#fff 0 50%) 50%/8px 8px' : c}" title="${c}"></button>`).join('')}<input type="color" data-f="${field}" value="${/^#[0-9a-f]{6}$/i.test(value) ? value : '#ffffff'}" title="Chọn màu khác"></div>`;
}
// ---------- relationships between tables, like Power Pivot and Power BI ----------
const RCARD = [['1:1', '1', '1'], ['1:N', '1', 'N'], ['N:1', 'N', '1'], ['N:N', 'N', 'N']];
const cardOf = (e) => (RCARD.find((c) => c[1] === (e.ca || '') && c[2] === (e.cb || '')) || [''])[0];
const erdEdge = (e) => !!(e.a.shape && e.b.shape && fShape(e.a.shape)?.type === 'erd' && fShape(e.b.shape)?.type === 'erd');
let fLinkMode = false;
function autoPorts(e) {
  const A = fShape(e.a.shape), B = fShape(e.b.shape), left = A.x + A.w / 2 < B.x + B.w / 2;
  if (Math.abs(A.x - B.x) < Math.min(A.w, B.w) * 0.6) { e.a.port = 'r'; e.b.port = 'r'; } else { e.a.port = left ? 'r' : 'l'; e.b.port = left ? 'l' : 'r'; }
}
function openRelDialog(focusId) {
  if (typeof openDialog !== 'function') return;
  const box = openDialog('Quan hệ giữa các bảng', '<div id="relBody"></div>', 980); box.classList.add('relbox');
  let nw = { ta: '', fa: 0, tb: '', fb: 0, card: 'N:1' };
  const tables = () => F.shapes.filter((q) => q.type === 'erd');
  const topt = (sel) => tables().map((t) => `<option value="${t.id}"${t.id === sel ? ' selected' : ''}>${esc(t.text || t.id)}</option>`).join('');
  const fopt = (tid, sel) => ((fShape(tid) || {}).attrs || []).map((a, i) => `<option value="${i}"${i === sel ? ' selected' : ''}>${esc(a.name || '(chưa đặt tên)')}</option>`).join('') || '<option value="-1">(bảng chưa có trường)</option>';
  const cardSel = (v) => `<select data-k="card">${RCARD.map((c) => `<option value="${c[0]}"${v === c[0] ? ' selected' : ''}>${c[0]}</option>`).join('')}${v ? '' : '<option value="" selected>Khác</option>'}</select>`;
  const draw = () => {
    const ts = tables(), rels = F.edges.filter(erdEdge);
    if (!nw.ta || !fShape(nw.ta)) { nw.ta = ts[0]?.id || ''; nw.tb = ts[1]?.id || ts[0]?.id || ''; }
    const body = box.querySelector('#relBody');
    body.innerHTML = `<p class="svnote" style="margin:0 0 12px">Chọn bảng và trường ở hai đầu, số lượng (1:1, 1:N, N:1, N:N), kiểu nét và màu. Nét liền là quan hệ đang hoạt động, nét đứt là không hoạt động. Cũng có thể kéo chấm xanh cạnh một trường sang trường khác, hoặc bật "Nối trường" rồi kéo thẳng từ trường này sang trường kia.</p>
      <div class="rlist">${rels.length ? rels.map((e) => `<div class="relrow${e.id === focusId ? ' hot' : ''}" data-e="${e.id}">
        <div class="rl1"><span class="rend"><select data-k="ta">${topt(e.a.shape)}</select><select data-k="fa">${fopt(e.a.shape, e.a.row ?? 0)}</select></span>${cardSel(cardOf(e))}<span class="rend"><select data-k="tb">${topt(e.b.shape)}</select><select data-k="fb">${fopt(e.b.shape, e.b.row ?? 0)}</select></span></div>
        <div class="rl2"><label>Nét<select data-k="dstyle">${[['', 'Liền'], ['dash', 'Nét đứt'], ['dot', 'Chấm'], ['dashdot', 'Đứt chấm']].map(([v, t]) => `<option value="${v}"${(e.dstyle || (e.dash ? 'dash' : '')) === v ? ' selected' : ''}>${t}</option>`).join('')}</select></label>
          <label>Màu<input type="color" data-k="color" value="${/^#[0-9a-f]{6}$/i.test(e.color || '') ? e.color : '#4b5563'}"></label>
          <label>Hướng lọc<select data-k="fdir">${[['', 'Không'], ['ab', 'A đến B'], ['ba', 'B đến A'], ['both', 'Hai chiều']].map(([v, t]) => `<option value="${v}"${(e.fdir || '') === v ? ' selected' : ''}>${t}</option>`).join('')}</select></label>
          <button data-k="swap">Đảo đầu</button><button data-k="del" class="dangerb">Xóa</button></div></div>`).join('') : '<div class="hint">Chưa có quan hệ nào giữa các bảng.</div>'}</div>
      <div class="rnew"><b>Thêm quan hệ</b>${ts.length < 1 ? '<div class="hint">Cần ít nhất một bảng CSDL trên trang.</div>' : `<div class="rl1"><span class="rend"><select id="nTa">${topt(nw.ta)}</select><select id="nFa">${fopt(nw.ta, nw.fa)}</select></span><select id="nCard">${RCARD.map((c) => `<option value="${c[0]}"${nw.card === c[0] ? ' selected' : ''}>${c[0]}</option>`).join('')}</select><span class="rend"><select id="nTb">${topt(nw.tb)}</select><select id="nFb">${fopt(nw.tb, nw.fb)}</select></span></div><div class="xfoot"><button id="nGo" class="primary">Tạo quan hệ</button></div>`}</div>`;
    body.querySelectorAll('.relrow').forEach((row) => {
      const id = row.dataset.e; row.onclick = (ev) => { if (ev.target.closest('select,input,button')) return; fSel = new Set([id]); freeDraw(); freePanel(); };
      row.querySelectorAll('[data-k]').forEach((el) => {
        const k = el.dataset.k, ev0 = el.tagName === 'BUTTON' ? 'click' : 'change';
        el.addEventListener(ev0, () => {
          fmut(() => {
            const e = fEdge(id); if (!e) return;
            if (k === 'ta' || k === 'tb') { const side = k === 'ta' ? e.a : e.b; side.shape = el.value; side.row = 0; autoPorts(e); }
            else if (k === 'fa' || k === 'fb') { (k === 'fa' ? e.a : e.b).row = +el.value; }
            else if (k === 'card') { const c = RCARD.find((x) => x[0] === el.value); if (c) { e.ca = c[1]; e.cb = c[2]; } }
            else if (k === 'dstyle') { if (el.value) e.dstyle = el.value; else delete e.dstyle; delete e.dash; }
            else if (k === 'color') e.color = el.value;
            else if (k === 'fdir') { if (el.value) e.fdir = el.value; else delete e.fdir; }
            else if (k === 'swap') { [e.a, e.b] = [e.b, e.a]; [e.ca, e.cb] = [e.cb, e.ca]; if (e.fdir === 'ab') e.fdir = 'ba'; else if (e.fdir === 'ba') e.fdir = 'ab'; autoPorts(e); }
            else if (k === 'del') F.edges = F.edges.filter((x) => x.id !== id);
          });
          draw();
        });
      });
    });
    const q = (i) => body.querySelector(i);
    if (q('#nTa')) {
      q('#nTa').onchange = (e) => { nw.ta = e.target.value; nw.fa = 0; draw(); }; q('#nTb').onchange = (e) => { nw.tb = e.target.value; nw.fb = 0; draw(); };
      q('#nFa').onchange = (e) => { nw.fa = +e.target.value; }; q('#nFb').onchange = (e) => { nw.fb = +e.target.value; }; q('#nCard').onchange = (e) => { nw.card = e.target.value; };
      q('#nGo').onclick = () => {
        const c = RCARD.find((x) => x[0] === nw.card), id = fNewId('e'); fmut(() => { const e = { id, ly: F.curLayer, a: { shape: nw.ta, port: 'r', row: nw.fa }, b: { shape: nw.tb, port: 'l', row: nw.fb }, kind: 'elbow', arelrow: 'none', color: '', sw: 1.6, ca: c[1], cb: c[2] }; if (e.a.row < 0) delete e.a.row; if (e.b.row < 0) delete e.b.row; autoPorts(e); F.edges.push(e); });
        focusId = id; draw(); box.querySelector('.relrow.hot')?.scrollIntoView({ block: 'nearest' });
      };
    }
    box.querySelector('.relrow.hot')?.scrollIntoView({ block: 'nearest' });
  };
  draw();
}
window.openRelDialog = openRelDialog;
function freePanel() {
  const ae = document.activeElement, row = ae && ae.closest ? ae.closest('#erdFields .erow') : null;   // the panel is rebuilt on every change: keep the box being typed in, its text and its caret
  const keep = row && ae.dataset.rf ? { i: +row.dataset.i, f: ae.dataset.rf, v: ae.value, a: ae.selectionStart, b: ae.selectionEnd } : null;
  freePanel0(); if (tab === 'free') { legendPanel($('side')); layersPanel($('side')); }
  if (keep && !document.querySelector('#side :focus')) {
    const el = document.querySelector(`#erdFields [data-i="${keep.i}"] [data-rf=${keep.f}]`);
    if (el) { if (el.value !== keep.v && el.tagName !== 'SELECT') el.value = keep.v; el.focus(); try { el.setSelectionRange(keep.a, keep.b); } catch (_) {} }
  }
}
function legendPanel(p) {   // every relationship with its colour: click to keep one lit, eye to hide or show the line
  const es = F.edges.filter(erdEdge); if (!es.length) return;
  const nm = (e, k) => { const q = fShape(e[k].shape), a = q && e[k].row >= 0 ? (q.attrs || [])[e[k].row] : null; return esc(q ? q.text : '?') + (a ? '.' + esc(a.name) : ''); };
  p.insertAdjacentHTML('beforeend', `<div class="lypanel"><h3>Chú giải quan hệ</h3><div class="hint">Bấm một dòng để giữ sáng đường đó, bấm lần nữa để thả. Bấm mắt để ẩn hoặc hiện đường.</div>${es.map((e) => `<div class="lgrow${fPin?.edge === e.id ? ' on' : ''}${e.off ? ' off' : ''}" data-le="${e.id}"><i style="background:${relColor(e)}"></i><span>${nm(e, 'a')} → ${nm(e, 'b')}</span><b>${cardOf(e) || ''}</b><button data-lo title="${e.off ? 'Hiện đường' : 'Ẩn đường'}">${e.off ? '🚫' : '👁'}</button></div>`).join('')}</div>`);
  p.querySelectorAll('.lgrow').forEach((r) => {
    r.onclick = (ev) => { const id = r.dataset.le; if (ev.target.closest('[data-lo]')) { fmut(() => { const e = fEdge(id); if (e.off) delete e.off; else e.off = true; if (fPin?.edge === id) fPin = null; }); return; } fPin = fPin?.edge === id ? null : { edge: id }; freeDraw(); freePanel(); };
  });
}
function layersPanel(p) {
  const sel = [...fSel].filter((id) => fShape(id) || fEdge(id)), n = F.layers.length;
  const rows = [...F.layers].reverse().map((l) => `<div class="lyrow${l.id === F.curLayer ? ' on' : ''}" data-ly="${l.id}"><button class="lyb" data-act="hide" title="${l.hide ? 'Hiện lớp' : 'Ẩn lớp'}">${l.hide ? '🚫' : '👁'}</button><button class="lyb" data-act="lock" title="${l.lock ? 'Mở khóa lớp' : 'Khóa lớp (không chọn được)'}">${l.lock ? '🔒' : '🔓'}</button><span class="lyn" data-act="cur" title="Bấm để vẽ vào lớp này">${esc(l.name)}${l.id === F.curLayer ? ' ✓' : ''}</span></div>`).join('');
  const mv = sel.length ? `<label>Chuyển phần chọn sang lớp</label><select id="lyMove"><option value="">Chọn lớp...</option>${F.layers.map((l) => `<option value="${l.id}">${esc(l.name)}</option>`).join('')}</select>` : '';
  if (F.backdrop) p.insertAdjacentHTML('beforeend', `<div class="lypanel"><h3>Nền sơ đồ</h3><div class="hint">Nền là sơ đồ của tab "${esc(F.backdrop.from || '')}", chỉ để vẽ lên trên. Muốn sửa nội dung sơ đồ: bấm "Sửa sơ đồ gốc" hoặc nhấp đúp vào sơ đồ; quay lại tab này thì nền tự cập nhật.</div><div class="row"><button id="bdEdit" class="primary">Sửa sơ đồ gốc</button><button id="bdRef">Cập nhật nền</button><button id="bdDel">Gỡ nền</button></div></div>`);
  if (F.backdrop) { $('bdEdit').onclick = () => window.editBackdropSource && editBackdropSource(); $('bdRef').onclick = () => window.refreshBackdrop && refreshBackdrop(); $('bdDel').onclick = () => { if (confirm('Gỡ nền sơ đồ khỏi tab này? Hình đã vẽ vẫn giữ.')) fmut(() => { delete F.backdrop; }); }; }
  p.insertAdjacentHTML('beforeend', `<div class="lypanel"><h3>Lớp</h3><div class="hint">Lớp trên cùng nằm phía trước. Hình mới vẽ vào lớp có dấu ✓.</div>${rows}<div class="row"><button id="lyAdd">＋ Thêm lớp</button><button id="lyRen">Đổi tên</button><button id="lyDel"${n < 2 ? ' disabled' : ''}>Xóa lớp</button></div>${mv}</div>`);
  p.querySelectorAll('.lyrow').forEach((r) => {
    const id = r.dataset.ly;
    r.querySelectorAll('[data-act]').forEach((b) => b.addEventListener('click', () => {
      const a = b.dataset.act;
      if (a === 'cur') fmut(() => { F.curLayer = id; });
      else fmut(() => { const l = F.layers.find((q) => q.id === id); if (a === 'hide') l.hide = !l.hide; else l.lock = !l.lock; if (l[a === 'hide' ? 'hide' : 'lock'] === false) delete l[a === 'hide' ? 'hide' : 'lock']; });
    }));
  });
  $('lyAdd')?.addEventListener('click', () => { const nm = prompt('Tên lớp mới:', 'Lớp ' + (n + 1)); if (!nm?.trim()) return; fmut(() => { const id = 'L' + Date.now().toString(36); F.layers.push({ id, name: nm.trim() }); F.curLayer = id; }); });
  $('lyRen')?.addEventListener('click', () => { const l = F.layers.find((q) => q.id === F.curLayer), nm = prompt('Tên lớp:', l.name); if (nm?.trim()) fmut(() => { l.name = nm.trim(); }); });
  $('lyDel')?.addEventListener('click', () => {
    const l = F.layers.find((q) => q.id === F.curLayer);
    if (n < 2 || !confirm('Xóa lớp "' + l.name + '"? Hình trên lớp này chuyển sang lớp dưới nó.')) return;
    fmut(() => { const i = F.layers.indexOf(l), to = F.layers[i > 0 ? i - 1 : 1].id; for (const o of [...F.shapes, ...F.edges]) if (o.ly === l.id) o.ly = to; F.layers.splice(i, 1); F.curLayer = to; for (const pg of F.pages || []) for (const o of [...(pg.shapes || []), ...(pg.edges || [])]) if (o.ly === l.id) o.ly = to; });
  });
  $('lyMove')?.addEventListener('change', (ev) => { const to = ev.target.value; if (to) fmut(() => { for (const id of sel) { const o = fShape(id) || fEdge(id); if (o) o.ly = to; } }); });
}
function freePanel0() {
  if (tab !== 'free') return;
  const p = $('side'), sel = [...fSel], shapes = sel.map(fShape).filter(Boolean), edges = sel.map(fEdge).filter(Boolean);
  const hint = '<div class="hint">Bấm một hình ở bảng bên trái, hoặc <b>kéo</b> nó vào trang. Chọn hình rồi <b>kéo chấm xanh</b> ở cạnh để nối đường. <b>Nhấp đúp</b> để gõ chữ. <b>Shift + bấm</b> chọn nhiều, kéo nền để quét khung, <b>Cmd + cuộn</b> thu phóng, giữ <b>Space</b> kéo để di chuyển trang. <b>Cmd + C, V, D, Z</b>, Delete.</div>';
  if (shapes.length === 1 && !edges.length && shapes[0].type === 'erd') {
    const s = shapes[0];
    p.innerHTML = `<h3>Bảng CSDL</h3>
      <label>Tên bảng</label><input data-f="text" value="${esc(s.text || '')}">
      <label>Nguồn, ghi chú (không bắt buộc)</label><textarea data-f="sub" style="min-height:48px" placeholder="Nguồn: file, sheet. Một dòng là gì">${esc(s.sub || '')}</textarea>
      <label>Các trường</label>
      <div id="erdFields">${(s.attrs || []).map((a, i) => `<div class="erow" data-i="${i}"><select data-rf="key" title="Loại khóa"><option value="">·</option>${['pk', 'fk', 'uk'].map((k) => `<option value="${k}"${a.key === k ? ' selected' : ''}>${k.toUpperCase()}</option>`).join('')}</select><input data-rf="name" value="${esc(a.name || '')}" placeholder="ten_truong"><input data-rf="type" value="${esc(a.type || '')}" placeholder="kiểu / mô tả ngắn"><details class="eddet"${fieldHasNote(a) ? ' open' : ''}><summary>${fieldHasNote(a) ? 'ghi chú ●' : 'ghi chú…'}</summary><input data-rf="note" value="${esc(a.note || '')}" placeholder="Ý nghĩa của trường"><input data-rf="who" value="${esc(a.who || '')}" placeholder="Ai cấp / nguồn gốc"><input data-rf="ex" value="${esc(a.ex || '')}" placeholder="Ví dụ giá trị"><select data-rf="use" title="Dùng để nối bảng?"><option value="">Dùng nối? (chưa ghi)</option><option value="ok"${a.use === 'ok' ? ' selected' : ''}>Có, dùng để nối</option><option value="mid"${a.use === 'mid' ? ' selected' : ''}>Khóa phụ / để lọc</option><option value="no"${a.use === 'no' ? ' selected' : ''}>Không dùng nối</option></select></details><button data-ra="up" title="Lên" ${i ? '' : 'disabled'}>↑</button><button data-ra="dn" title="Xuống" ${i < s.attrs.length - 1 ? '' : 'disabled'}>↓</button><button data-ra="rm" title="Xóa trường">✕</button></div>`).join('')}</div>
      <div class="row"><button id="erdAdd">＋ Thêm trường</button></div>
      <div class="hint">Chọn bảng rồi kéo chấm xanh cạnh một trường sang trường của bảng khác để nối. Nhấp đúp vào một trường để sửa tên.</div>
      ${colorField('Màu nền', 'fill', s.fill, [...SWATCHES])}${colorField('Màu viền', 'stroke', s.stroke, [...FSTROKES])}
      <div class="row2"><div><label>Rộng</label><input type="number" data-f="w" min="120" max="600" value="${Math.round(s.w)}"></div><div></div></div>
      <div class="row"><button id="erdDup">Nhân đôi</button><button id="erdDel">Xóa bảng</button></div>`;
    bindFree(p, s.id);
    const mut = (fn, focus) => { erdFocusReq = focus || null; fmut(() => { fn(F.shapes.find((q) => q.id === s.id)); }); };
    p.querySelectorAll('#erdFields .erow').forEach((row) => {
      const i = +row.dataset.i;
      row.querySelectorAll('[data-rf]').forEach((el) => {
        el.addEventListener('change', () => mut((q) => { q.attrs[i][el.dataset.rf] = el.value.trim(); }));
        el.addEventListener('keydown', (ev) => {
          if (ev.key === 'Tab') {   // the panel is redrawn after every saved change, so carry the cursor to the next box ourselves
            const all = [...p.querySelectorAll('#erdFields [data-rf]')].filter((x) => x.offsetParent), nx = all[all.indexOf(el) + (ev.shiftKey ? -1 : 1)];
            if (nx) { ev.preventDefault(); const r = nx.closest('.erow'), req = { i: +r.dataset.i, f: nx.dataset.rf }, v = el.tagName === 'SELECT' ? el.value : el.value.trim();
              if ((s.attrs[i][el.dataset.rf] || '') !== v) mut((q) => { q.attrs[i][el.dataset.rf] = v; }, req); else nx.focus(); }
            return;
          }
          if (ev.key === 'Enter') { ev.preventDefault(); const last = i === s.attrs.length - 1; if (el.dataset.rf === 'name' && last) mut((q) => { q.attrs[i].name = el.value.trim(); q.attrs.push({ name: '', type: '', key: '' }); }, { i: i + 1, f: 'name' }); else { const nx = row.nextElementSibling?.querySelector(`[data-rf=${el.dataset.rf}]`); if (nx) nx.focus(); } } });
      });
      row.querySelectorAll('[data-ra]').forEach((b) => { b.onclick = () => mut((q) => { const a = b.dataset.ra, r = q.attrs; if (a === 'rm') { r.splice(i, 1); for (const e of F.edges) for (const k of ['a', 'b']) if (e[k].shape === q.id && e[k].row !== undefined) { if (e[k].row === i) delete e[k].row; else if (e[k].row > i) e[k].row--; } } else { const j = a === 'up' ? i - 1 : i + 1; [r[i], r[j]] = [r[j], r[i]]; for (const e of F.edges) for (const k of ['a', 'b']) if (e[k].shape === q.id && (e[k].row === i || e[k].row === j)) e[k].row = e[k].row === i ? j : i; } }); });
    });
    $('erdAdd').onclick = () => mut((q) => { q.attrs.push({ name: '', type: '', key: '' }); }, { i: s.attrs.length, f: 'name' });
    $('erdDel').onclick = () => delFree(); $('erdDup').onclick = () => { freeCopy(); freePaste(); };
    if (erdFocusReq) { const el = document.querySelector(`#erdFields [data-i="${erdFocusReq.i}"] [data-rf=${erdFocusReq.f}]`); erdFocusReq = null; if (el) el.focus(); }
    return;
  }
  if (shapes.length === 1 && !edges.length) {
    const s = shapes[0];
    p.innerHTML = `<h3>Hình</h3>
      <label>Chữ trong hình</label><textarea data-f="text" style="min-height:60px">${esc(s.text || '')}</textarea>
      <label>Cmd hoặc Ctrl + bấm hình này thì mở tab</label><div class="row"><select data-f="link" style="flex:1">${linkOptions(s.link)}</select><button id="fGo"${s.link ? '' : ' disabled'}>Đi tới</button></div>
      <label>Loại hình</label><select data-f="type">${SHAPE_KINDS.map((k) => `<option value="${k[0]}"${s.type === k[0] ? ' selected' : ''}>${k[1]}</option>`).join('')}</select>
      ${colorField('Màu nền', 'fill', s.fill, [...SWATCHES, 'transparent'])}
      ${colorField('Màu viền', 'stroke', s.stroke, [...FSTROKES, 'transparent'])}
      ${colorField('Màu chữ', 'color', s.color || '#1d1d1f', FSTROKES)}
      <div class="row2"><div><label>Cỡ chữ</label><input type="number" data-f="fs" min="8" max="72" value="${s.fs || 13}"></div><div><label>Độ dày viền</label><input type="number" data-f="sw" min="0" max="8" step="0.5" value="${s.sw}"></div></div>
      <label>Căn chữ</label><select data-f="align">${[['', 'Giữa (mặc định)'], ['l', 'Trái'], ['c', 'Giữa'], ['r', 'Phải']].map(([v, t]) => `<option value="${v}"${(s.align || '') === v ? ' selected' : ''}>${t}</option>`).join('')}</select>
      <div class="swrow"><label><input type="checkbox" data-f="bold"${s.bold ? ' checked' : ''} style="width:auto"> <b>Đậm</b></label><label><input type="checkbox" data-f="italic"${s.italic ? ' checked' : ''} style="width:auto"> <i>Nghiêng</i></label><label><input type="checkbox" data-f="underline"${s.underline ? ' checked' : ''} style="width:auto"> <u>Gạch chân</u></label></div>
      <label><input type="checkbox" data-f="dash"${s.dash ? ' checked' : ''} style="width:auto"> viền nét đứt</label>
      <div class="row2"><div><label>Góc xoay (độ)</label><input type="number" data-f="rot" min="0" max="359" step="15" value="${s.rot || 0}"></div><div><label>&nbsp;</label><button id="fRot90">Xoay 90°</button></div></div>
      <div class="row2"><div><label>Rộng</label><input type="number" data-f="w" min="20" value="${Math.round(s.w)}"></div><div><label>Cao</label><input type="number" data-f="h" min="20" value="${Math.round(s.h)}"></div></div>
      <div class="row"><button id="fFront">Đưa lên trước</button><button id="fBack">Đưa ra sau</button><button id="fDup">Nhân đôi</button><button id="fDel">Xóa</button></div>${hint}`;
    bindFree(p, s.id);
  } else if (edges.length === 1 && !shapes.length) {
    const e = edges[0];
    p.innerHTML = `<h3>Đường nối</h3>
      <label>Nhãn</label><input data-f="label" value="${esc(e.label || '')}">
      <label>Kiểu</label><select data-f="kind"><option value="straight"${e.kind !== 'elbow' ? ' selected' : ''}>Thẳng</option><option value="elbow"${e.kind === 'elbow' ? ' selected' : ''}>Gấp khúc</option><option value="curved"${e.kind === 'curved' ? ' selected' : ''}>Cong</option></select>
      ${erdEdge(e) ? `<label>Kiểu quan hệ</label><select id="relCard">${[...RCARD.map((c) => [c[0], c[0]]), ['', 'Khác']].map(([v, t]) => `<option value="${v}"${cardOf(e) === v ? ' selected' : ''}>${t === '1:1' ? '1:1 (một một)' : t === '1:N' ? '1:N (một nhiều)' : t === 'N:1' ? 'N:1 (nhiều một)' : t === 'N:N' ? 'N:N (nhiều nhiều)' : t}</option>`).join('')}</select>` : ''}
      <div class="row2"><div><label>Đầu A</label><select data-f="ca">${[['', 'Không'], ['1', '1'], ['N', 'N'], ['0..1', '0..1'], ['1..N', '1..N']].map(([v, t]) => `<option value="${v}"${(e.ca || '') === v ? ' selected' : ''}>${t}</option>`).join('')}</select></div><div><label>Đầu B</label><select data-f="cb">${[['', 'Không'], ['1', '1'], ['N', 'N'], ['0..1', '0..1'], ['1..N', '1..N']].map(([v, t]) => `<option value="${v}"${(e.cb || '') === v ? ' selected' : ''}>${t}</option>`).join('')}</select></div></div>
      <label>Mũi tên</label><select data-f="arrow">${[['none', 'Không'], ['end', 'Một đầu (cuối)'], ['both', 'Hai đầu']].map(([v, t]) => `<option value="${v}"${(e.arrow || 'end') === v ? ' selected' : ''}>${t}</option>`).join('')}</select>
      ${colorField('Màu', 'color', e.color || '#1d1d1f', FSTROKES)}
      <div class="row2"><div><label>Độ dày</label><input type="number" data-f="sw" min="0.5" max="8" step="0.5" value="${e.sw || 1.6}"></div><div></div></div>
      <label>Kiểu nét</label><select data-f="dstyle">${[['', 'Liền (đang hoạt động)'], ['dash', 'Nét đứt (không hoạt động)'], ['dot', 'Chấm'], ['dashdot', 'Đứt chấm']].map(([v, t]) => `<option value="${v}"${(e.dstyle || (e.dash ? 'dash' : '')) === v ? ' selected' : ''}>${t}</option>`).join('')}</select>
      <label>Màu tùy chọn</label><input type="color" data-f="color" value="${/^#[0-9a-f]{6}$/i.test(e.color || '') ? e.color : '#1d1d1f'}" style="width:100%;height:30px;padding:2px">
      <label>Hướng lọc (mũi tên giữa đường)</label><select data-f="fdir">${[['', 'Không'], ['ab', 'A đến B'], ['ba', 'B đến A'], ['both', 'Hai chiều']].map(([v, t]) => `<option value="${v}"${(e.fdir || '') === v ? ' selected' : ''}>${t}</option>`).join('')}</select>
      <div class="row"><button id="fSwap">Đảo chiều</button><button id="fDel">Xóa</button></div>
      ${erdEdge(e) ? '<div class="row"><button id="fRel" class="primary">Quản lý quan hệ…</button></div>' : ''}${hint}`;
    bindFree(p, e.id);
    if ($('relCard')) $('relCard').onchange = (ev) => { const c = RCARD.find((x) => x[0] === ev.target.value); if (c) fmut(() => { const q = fEdge(e.id); q.ca = c[1]; q.cb = c[2]; }); };
    if ($('fRel')) $('fRel').onclick = () => openRelDialog(e.id);
  } else if (sel.length > 1) {
    p.innerHTML = `<h3>Đã chọn ${sel.length} đối tượng</h3>
      <div class="row"><button class="fal" data-al="left" title="Căn trái">⇤</button><button class="fal" data-al="cx" title="Căn giữa ngang">⇔</button><button class="fal" data-al="right" title="Căn phải">⇥</button><button class="fal" data-al="top" title="Căn trên">⤒</button><button class="fal" data-al="cy" title="Căn giữa dọc">⇕</button><button class="fal" data-al="bottom" title="Căn dưới">⤓</button></div>
      <div class="row"><button class="fal" data-al="distH">Chia đều ngang</button><button class="fal" data-al="distV">Chia đều dọc</button></div>
      <div class="row"><button id="fGroup">Nhóm hình</button><button id="fUngroup">Bỏ nhóm</button></div>
      <div class="row"><button id="fCopy">Sao chép</button><button id="fDup">Nhân đôi</button><button id="fFront">Lên trước</button><button id="fBack">Ra sau</button><button id="fDel">Xóa</button></div>${hint}`;
    p.querySelectorAll('.fal').forEach((b) => { b.onclick = () => freeAlign(b.dataset.al); });
    $('fGroup').onclick = groupSel; $('fUngroup').onclick = ungroupSel;
    $('fCopy').onclick = freeCopy; $('fDup').onclick = () => { freeCopy(); freePaste(); }; $('fFront').onclick = () => freeOrder('front'); $('fBack').onclick = () => freeOrder('back'); $('fDel').onclick = delFree;
  } else {
    p.innerHTML = `<h3>${esc(F.meta?.title || 'Trang vẽ tự do')}</h3>
      <label>Tiêu đề trang</label><input id="fTitle" value="${esc(F.meta?.title || '')}">
      <div class="hint">${F.shapes.length} hình, ${F.edges.length} đường nối.</div>${hint}`;
    $('fTitle').onchange = (ev) => fmut(() => { F.meta.title = ev.target.value || 'Trang vẽ tự do'; });
  }
}
function bindFree(p, id) {
  const set = (f, v) => fmut(() => { const o = fShape(id) || fEdge(id); if (!o) return; if ((v === '' && (f === 'align' || f === 'label' || f === 'ca' || f === 'cb' || f === 'dstyle' || f === 'fdir' || f === 'link')) || (f === 'rot' && !(v % 360)) || (v === false && ['bold', 'italic', 'underline'].includes(f))) delete o[f]; else o[f] = f === 'rot' ? ((v % 360) + 360) % 360 : v; if (f === 'kind') { delete o.bend; delete o.cp; if (v === 'elbow') delete o.wp; } });
  p.querySelectorAll('[data-f]').forEach((el) => {
    const f = el.dataset.f;
    if (el.classList.contains('sw')) { el.onclick = () => set(f, el.dataset.v); return; }
    el.addEventListener('change', () => {
      let v = el.type === 'checkbox' ? el.checked : el.type === 'number' ? +el.value : el.value;
      if ((f === 'w' || f === 'h') && !(v >= 20)) return;
      set(f, v);
    });
  });
  $('fGo') && ($('fGo').onclick = () => { const o = fShape(id); if (o?.link) gotoSheetByTitle(o.link); });
  $('fDel') && ($('fDel').onclick = delFree);
  $('fDup') && ($('fDup').onclick = () => { freeCopy(); freePaste(); });
  $('fFront') && ($('fFront').onclick = () => freeOrder('front'));
  $('fBack') && ($('fBack').onclick = () => freeOrder('back'));
  $('fRot90') && ($('fRot90').onclick = () => set('rot', ((fShape(id).rot || 0) + 90) % 360));
  $('fSwap') && ($('fSwap').onclick = () => fmut(() => { const e = fEdge(id); [e.a, e.b] = [e.b, e.a]; }));
}

// ---------- pages ----------
// F.shapes and F.edges always hold the page on screen; the other pages wait in F.pages until one is opened.
function syncPage() {
  F.pages ||= [{ id: 'p1', name: 'Trang 1' }]; F.cur ||= 0;
  F.pages[F.cur] = { ...F.pages[F.cur], shapes: F.shapes, edges: F.edges };
}
function freePages() {
  syncPage();
  $('freePages').innerHTML = F.pages.map((pg, i) => `<button class="pgtab${i === F.cur ? ' on' : ''}" data-pg="${i}" title="Nhấp đúp để đổi tên">${esc(pg.name)}</button>`).join('') + '<button class="pgtab" id="pgAdd" title="Thêm trang">＋</button>' + (F.pages.length > 1 ? '<button class="pgtab" id="pgDel" title="Xóa trang đang xem">Xóa trang</button>' : '');
  $('freePages').querySelectorAll('[data-pg]').forEach((b) => { b.onclick = () => switchPage(+b.dataset.pg); b.ondblclick = () => renamePage(+b.dataset.pg); });
  $('pgAdd').onclick = addPage; if ($('pgDel')) $('pgDel').onclick = delPage;
}
function openPage(i) {
  F.cur = i; F.shapes = F.pages[i].shapes || []; F.edges = F.pages[i].edges || [];
  fSel = new Set(); fHist = []; fFut = []; fNorm(); freeDraw(); freePanel(); freePages(); if (F.shapes.length) freeFit();
}
function switchPage(i) { syncPage(); if (i !== F.cur && F.pages[i]) openPage(i); }
function addPage() { syncPage(); F.pages.push({ id: 'p' + Date.now(), name: 'Trang ' + (F.pages.length + 1), shapes: [], edges: [] }); openPage(F.pages.length - 1); autosave(); }
function delPage() {
  if (F.pages.length < 2 || !confirm('Xóa trang "' + F.pages[F.cur].name + '" và mọi hình trên trang?')) return;
  syncPage(); F.pages.splice(F.cur, 1); openPage(Math.min(F.cur, F.pages.length - 1)); autosave();
}
function renamePage(i) { const v = prompt('Tên trang:', F.pages[i].name); if (v && v.trim()) { F.pages[i].name = v.trim(); freePages(); autosave(); } }

// ---------- draw.io files ----------
const DRAWIO = { rect: 'rounded=0', square: 'rounded=0', rounded: 'rounded=1', terminator: 'rounded=1;arcSize=50', ellipse: 'ellipse', circle: 'ellipse', diamond: 'rhombus', parallelogram: 'shape=parallelogram;perimeter=parallelogramPerimeter', hexagon: 'shape=hexagon;perimeter=hexagonPerimeter2', triangle: 'triangle', cylinder: 'shape=cylinder3;boundedLbl=1', cloud: 'ellipse;shape=cloud', document: 'shape=document', process: 'shape=process', note: 'shape=note', actor: 'shape=umlActor;verticalLabelPosition=bottom;verticalAlign=top', text: 'text', trapezoid: 'shape=trapezoid;perimeter=trapezoidPerimeter', octagon: 'shape=octagon', star: 'shape=mxgraph.basic.star', cube: 'shape=cube', 'arrow-r': 'shape=singleArrow', 'arrow-l': 'shape=singleArrow;direction=west', 'arrow-lr': 'shape=doubleArrow', class: 'swimlane;fontStyle=1;childLayout=stackLayout;horizontal=1;startSize=26', display: 'shape=display', delay: 'shape=delay', storage: 'shape=dataStorage', card: 'shape=card', merge: 'triangle;direction=south', or: 'shape=orEllipse', sum: 'shape=sumEllipse', internal: 'shape=internalStorage', manual: 'shape=manualInput', collate: 'shape=collate' };
const PORTXY = { t: [0.5, 0], r: [1, 0.5], b: [0.5, 1], l: [0, 0.5] };
const xmlAttr = (v) => String(v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/\n/g, '&#xa;');
function drawioPage(pg) {
  const lid = (o) => { const i = F.layers.findIndex((l) => l.id === o.ly); return i <= 0 ? '1' : 'ly_' + F.layers[i].id; };   // the bottom layer keeps draw.io's default id "1"
  let cells = '<mxCell id="0"/>' + F.layers.map((l, i) => `<mxCell id="${i === 0 ? '1' : 'ly_' + xmlAttr(l.id)}" value="${xmlAttr(l.name)}" parent="0"${l.hide ? ' visible="0"' : ''}${l.lock ? ' style="locked=1;"' : ''}/>`).join('');
  const none = (c) => (!c || c === 'transparent' ? 'none' : c);
  const rowId = (sh, i) => `${sh.id}_r${i}`;
  for (const sh of pg.shapes) {
    if (sh.type === 'erd') {   // a database table becomes a draw.io stack: header plus one child cell per field, so lines can join a field and the fields stay editable
      const top = erdTop(sh) - sh.y;
      cells += `<mxCell id="${sh.id}" value="${xmlAttr(sh.text || 'Ten_Bang')}" style="${xmlAttr(`swimlane;fontStyle=1;horizontal=1;startSize=${ERD_HEAD};childLayout=stackLayout;resizeParent=1;whiteSpace=wrap;html=1;fontFamily=Courier New;fillColor=${none(sh.fill)};strokeColor=${none(sh.stroke)};swimlaneFillColor=${none(sh.fill)};fontColor=${sh.color || '#1d1d1f'};`)}" vertex="1" parent="${lid(sh)}"><mxGeometry x="${Math.round(sh.x)}" y="${Math.round(sh.y)}" width="${Math.round(sh.w)}" height="${Math.round(sh.h)}" as="geometry"/></mxCell>`;
      const subs = erdSubLines(sh);
      if (subs.length) cells += `<mxCell id="${sh.id}_sub" value="${xmlAttr(subs.join('\n'))}" style="text;html=1;strokeColor=none;fillColor=none;align=left;verticalAlign=top;spacingLeft=6;fontSize=10;fontColor=#6e6e73;whiteSpace=wrap;" vertex="1" parent="${sh.id}"><mxGeometry y="${ERD_HEAD}" width="${Math.round(sh.w)}" height="${top - ERD_HEAD}" as="geometry"/></mxCell>`;
      (sh.attrs || []).forEach((a, i) => {
        const label = `${a.key ? a.key.toUpperCase() + '  ' : ''}${a.name || ''}${a.type ? '  :  ' + a.type : ''}`;
        cells += `<mxCell id="${rowId(sh, i)}" value="${xmlAttr(label)}" style="text;html=1;strokeColor=none;fillColor=none;align=left;verticalAlign=middle;spacingLeft=6;spacingRight=6;overflow=hidden;points=[[0,0.5],[1,0.5]];portConstraint=eastwest;rotatable=0;fontFamily=Courier New;fontSize=12;${a.key === 'pk' ? 'fontStyle=1;' : ''}" vertex="1" parent="${sh.id}"><mxGeometry y="${Math.round(top + i * ERD_ROW)}" width="${Math.round(sh.w)}" height="${ERD_ROW}" as="geometry"/></mxCell>`;
      });
      continue;
    }
    const fontStyle = (sh.bold ? 1 : 0) + (sh.italic ? 2 : 0) + (sh.underline ? 4 : 0);
    const st = `${sh.type === 'image' ? 'shape=image;imageAspect=1;image=' + String(sh.src || '').replace(';base64', '') : DRAWIO[sh.type] || 'rounded=0'};${fontStyle ? 'fontStyle=' + fontStyle + ';' : ''}whiteSpace=wrap;html=1;fillColor=${none(sh.fill)};strokeColor=${none(sh.stroke)};strokeWidth=${sh.sw ?? 1.5};fontSize=${sh.fs || 13};fontColor=${sh.color || '#1d1d1f'};${sh.dash ? 'dashed=1;' : ''}${sh.rot ? 'rotation=' + sh.rot + ';' : ''}${sh.align === 'l' ? 'align=left;' : sh.align === 'r' ? 'align=right;' : ''}`;
    cells += `<mxCell id="${sh.id}" value="${xmlAttr(sh.text || '')}" style="${xmlAttr(st)}" vertex="1" parent="${lid(sh)}"><mxGeometry x="${Math.round(sh.x)}" y="${Math.round(sh.y)}" width="${Math.round(sh.w)}" height="${Math.round(sh.h)}" as="geometry"/></mxCell>`;
  }
  const byId = Object.fromEntries(pg.shapes.map((x) => [x.id, x]));
  const ER = { N: 'ERmany', n: 'ERmany', 1: 'ERone', '0..1': 'ERzeroToOne', '0..N': 'ERzeroToMany' };
  for (const e of pg.edges) {
    const rel = erdEdge(e), ca = ER[e.ca || ''], cb = ER[e.cb || ''];
    let st = `${e.kind === 'elbow' ? 'edgeStyle=orthogonalEdgeStyle;' : ''}${e.kind === 'curved' ? 'curved=1;' : ''}endArrow=${rel && cb ? cb : e.arrow === 'none' || rel ? 'none' : 'classic'};startArrow=${rel && ca ? ca : e.arrow === 'both' ? 'classic' : 'none'};strokeColor=${rel ? relColor(e) : e.color || '#1d1d1f'};strokeWidth=${e.sw || 1.6};${dashOf(e) ? 'dashed=1;' : ''}html=1;`;
    let pts = '';
    for (const [k, a, exit] of [['a', 'source', 'exit'], ['b', 'target', 'entry']]) {
      const end = e[k];
      if (end.shape && byId[end.shape]) { const [px, py] = PORTXY[end.port] || [0.5, 0.5]; st += `${exit}X=${px};${exit}Y=${py};`; }
      else pts += `<mxPoint x="${Math.round(end.x)}" y="${Math.round(end.y)}" as="${a}Point"/>`;
    }
    if (e.wp?.length) pts += '<Array as="points">' + e.wp.map((q) => `<mxPoint x="${Math.round(q.x)}" y="${Math.round(q.y)}"/>`).join('') + '</Array>';
    cells += `<mxCell id="${e.id}" value="${xmlAttr(e.label || '')}" style="${xmlAttr(st)}" edge="1" parent="${lid(e)}"${e.a.shape && byId[e.a.shape] ? ` source="${e.a.row >= 0 && byId[e.a.shape].type === 'erd' && (byId[e.a.shape].attrs || [])[e.a.row] ? rowId(byId[e.a.shape], e.a.row) : e.a.shape}"` : ''}${e.b.shape && byId[e.b.shape] ? ` target="${e.b.row >= 0 && byId[e.b.shape].type === 'erd' && (byId[e.b.shape].attrs || [])[e.b.row] ? rowId(byId[e.b.shape], e.b.row) : e.b.shape}"` : ''}><mxGeometry relative="1" as="geometry">${pts}</mxGeometry></mxCell>`;
  }
  return `<diagram id="${xmlAttr(pg.id || 'p1')}" name="${xmlAttr(pg.name || 'Trang')}"><mxGraphModel dx="1200" dy="800" grid="1" gridSize="10" guides="1" tooltips="1" connect="1" arrows="1" page="0" math="0" shadow="0"><root>${cells}</root></mxGraphModel></diagram>`;
}
function freeExportDrawio() { syncPage(); save(freeFile() + '.drawio', `<mxfile host="SPC Flowchart" version="1">${F.pages.map(drawioPage).join('')}</mxfile>`, 'application/xml'); say('Đã xuất .drawio, mở được trong draw.io (diagrams.net)'); }
async function drawioInflate(b64) {
  const bytes = Uint8Array.from(atob(b64.replace(/\s+/g, '')), (c) => c.charCodeAt(0));
  const text = await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text();
  return decodeURIComponent(text);
}
const htmlText = (v) => { const d = new DOMParser().parseFromString(String(v || '').replace(/<br\s*\/?>/gi, '\n').replace(/<\/(div|p|li)>/gi, '\n'), 'text/html'); return (d.body.textContent || '').replace(/\n+$/, ''); };
function styleOf(str) { const o = {}, bare = new Set(); for (const kv of String(str || '').split(';')) { if (!kv) continue; const i = kv.indexOf('='); if (i < 0) bare.add(kv); else o[kv.slice(0, i)] = kv.slice(i + 1); } return { o, bare }; }
function drawioShapeType(st, w, h) {
  const { o, bare } = st, sh = o.shape || '';
  if (sh === 'cloud' || o.shape === 'cloud') return 'cloud';
  if (bare.has('rhombus') || sh === 'rhombus') return 'diamond';
  if (bare.has('triangle') || sh === 'triangle') return o.direction === 'south' ? 'merge' : 'triangle';
  if (bare.has('text')) return 'text';
  if (bare.has('ellipse') || sh === 'ellipse') return Math.abs(w - h) < 2 ? 'circle' : 'ellipse';
  const m = { cylinder3: 'cylinder', cylinder: 'cylinder', parallelogram: 'parallelogram', hexagon: 'hexagon', document: 'document', process: 'process', note: 'note', umlActor: 'actor', trapezoid: 'trapezoid', octagon: 'octagon', cube: 'cube', 'mxgraph.basic.star': 'star', display: 'display', delay: 'delay', dataStorage: 'storage', card: 'card', orEllipse: 'or', sumEllipse: 'sum', internalStorage: 'internal', manualInput: 'manual', collate: 'collate', doubleArrow: 'arrow-lr' };
  if (m[sh]) return m[sh];
  if (sh === 'singleArrow') return o.direction === 'west' ? 'arrow-l' : 'arrow-r';
  if (o.rounded === '1') return Number(o.arcSize) >= 40 ? 'terminator' : 'rounded';
  return 'rect';
}
function drawioModelToPage(model, name) {
  const cells = [...model.querySelectorAll('mxCell')], geo = {}, origin = {}, shapes = [], edges = [], idMap = {};
  for (const c of cells) { const g = c.querySelector(':scope > mxGeometry'); if (g) geo[c.getAttribute('id')] = g; }
  const abs = (id) => { if (origin[id]) return origin[id]; const c = cells.find((q) => q.getAttribute('id') === id), g = geo[id], par = c?.getAttribute('parent'); const base = par && par !== '0' && par !== '1' && geo[par] ? abs(par) : { x: 0, y: 0 }; return (origin[id] = { x: base.x + (+g?.getAttribute('x') || 0), y: base.y + (+g?.getAttribute('y') || 0) }); };
  const color = (v, d) => (v === undefined ? d : v === 'none' ? 'transparent' : v);
  let seqN = 1;
  const layerCells = cells.filter((c) => c.getAttribute('parent') === '0' && c.getAttribute('id') !== '0' && c.getAttribute('vertex') !== '1' && c.getAttribute('edge') !== '1');
  const layerOf = (c) => { let cur = c, n = 0; while (cur && n++ < 30) { const par = cur.getAttribute('parent'); if (par === '0') return cur.getAttribute('id'); cur = cells.find((q) => q.getAttribute('id') === par); } return null; };
  const lname = (id) => { const lc = layerCells.find((q) => q.getAttribute('id') === id); return lc ? lc.getAttribute('value') || 'Lớp ' + (layerCells.indexOf(lc) + 1) : null; };
  for (const c of cells) {
    if (c.getAttribute('vertex') !== '1') continue;
    const id = c.getAttribute('id'), g = geo[id]; if (!g) continue;
    const w = +g.getAttribute('width') || 100, h = +g.getAttribute('height') || 60, st = styleOf(c.getAttribute('style')), o = st.o, pos = abs(id), type = drawioShapeType(st, w, h), nid = 'n' + seqN++;
    idMap[id] = nid;
    const fs0 = +o.fontStyle || 0, imgSrc = o.image ? o.image.replace(/^(data:image\/[a-z+.-]+),/i, '$1;base64,') : '';
    const sh = { id: nid, type: imgSrc ? 'image' : type, ...(imgSrc ? { src: imgSrc } : {}), ...(fs0 & 1 ? { bold: true } : {}), ...(fs0 & 2 ? { italic: true } : {}), ...(fs0 & 4 ? { underline: true } : {}), x: Math.round(pos.x), y: Math.round(pos.y), w: Math.round(w), h: Math.round(h), text: htmlText(c.getAttribute('value')), fill: color(o.fillColor, type === 'text' ? 'transparent' : '#ffffff'), stroke: color(o.strokeColor, type === 'text' ? 'transparent' : '#1d1d1f'), sw: +o.strokeWidth || 1.5, fs: +o.fontSize || 13, color: o.fontColor || '#1d1d1f' };
    if (o.dashed === '1') sh.dash = true; if (+o.rotation) sh.rot = ((+o.rotation % 360) + 360) % 360; if (o.align === 'left') sh.align = 'l'; if (o.align === 'right') sh.align = 'r';
    sh.lyName = lname(layerOf(c)); shapes.push(sh);
  }
  const byNew = Object.fromEntries(shapes.map((x) => [x.id, x]));
  let en = 1;
  for (const c of cells) {
    if (c.getAttribute('edge') !== '1') continue;
    const st = styleOf(c.getAttribute('style')), o = st.o, g = c.querySelector(':scope > mxGeometry'), pt = (as) => { const p = g?.querySelector(`mxPoint[as="${as}"]`); return p ? { x: +p.getAttribute('x') || 0, y: +p.getAttribute('y') || 0 } : { x: 0, y: 0 }; };
    const ends = {};
    for (const [k, attr, ptName, ex, ey] of [['a', 'source', 'sourcePoint', 'exitX', 'exitY'], ['b', 'target', 'targetPoint', 'entryX', 'entryY']]) {
      const ref = idMap[c.getAttribute(attr)];
      if (ref) { const target = byNew[ref]; let port; if (o[ex] !== undefined && o[ey] !== undefined) port = Object.entries(PORTXY).sort((p, q) => Math.hypot(p[1][0] - o[ex], p[1][1] - o[ey]) - Math.hypot(q[1][0] - o[ex], q[1][1] - o[ey]))[0][0]; ends[k] = { shape: ref, port, target }; }
      else ends[k] = pt(ptName);
    }
    for (const [k, other] of [['a', 'b'], ['b', 'a']]) {
      const end = ends[k]; if (!end.shape) continue;
      if (!end.port) { const oth = ends[other].shape ? { x: ends[other].target.x + ends[other].target.w / 2, y: ends[other].target.y + ends[other].target.h / 2 } : ends[other], t = end.target, dx = oth.x - (t.x + t.w / 2), dy = oth.y - (t.y + t.h / 2); end.port = Math.abs(dx) * t.h > Math.abs(dy) * t.w ? (dx > 0 ? 'r' : 'l') : (dy > 0 ? 'b' : 't'); }
    }
    for (const k of ['a', 'b']) delete ends[k].target;
    edges.push({ lyName: lname(layerOf(c)), id: 'e' + en++, a: ends.a, b: ends.b, kind: o.curved === '1' ? 'curved' : /orthogonal|elbow/i.test(o.edgeStyle || '') ? 'elbow' : 'straight', arrow: o.endArrow === 'none' ? (o.startArrow && o.startArrow !== 'none' ? 'none' : 'none') : (o.startArrow && o.startArrow !== 'none' ? 'both' : 'end'), dash: o.dashed === '1', color: o.strokeColor || '#1d1d1f', sw: +o.strokeWidth || 1.6, ...(htmlText(c.getAttribute('value')) ? { label: htmlText(c.getAttribute('value')) } : {}) });
    { const ne = edges[edges.length - 1], wps = [...(g?.querySelectorAll('Array[as="points"] > mxPoint') || [])].map((q) => ({ x: Math.round(+q.getAttribute('x') || 0), y: Math.round(+q.getAttribute('y') || 0) })); if (wps.length && ne.kind !== 'elbow') ne.wp = wps; }
  }
  const layers = layerCells.map((c, i) => ({ name: c.getAttribute('value') || 'Lớp ' + (i + 1), hide: c.getAttribute('visible') === '0', lock: /locked=1/.test(c.getAttribute('style') || '') }));
  return { id: 'p' + Math.random().toString(36).slice(2, 7), name: name || 'Trang', shapes, edges, layers };
}
async function freeImportDrawio(text, fileName) {
  const doc = new DOMParser().parseFromString(text, 'text/xml');
  if (doc.querySelector('parsererror')) throw new Error('Tệp XML không hợp lệ');
  const roots = [...doc.querySelectorAll('diagram')], pages = [];
  for (const dg of roots.length ? roots : [doc.documentElement]) {
    let model = dg.tagName === 'mxGraphModel' ? dg : dg.querySelector('mxGraphModel');
    if (!model) { const raw = (dg.textContent || '').trim(); if (!raw) continue; model = new DOMParser().parseFromString(await drawioInflate(raw), 'text/xml').documentElement; }
    pages.push(drawioModelToPage(model, dg.getAttribute?.('name')));
  }
  if (!pages.length) throw new Error('Không thấy sơ đồ nào trong tệp .drawio');
  const layers = []; const idOf = (name) => { let l = layers.find((q) => q.name === name); if (!l) { l = { id: 'L' + (layers.length + 1), name }; layers.push(l); } return l; };   // layers are shared by name across pages
  for (const pg of pages) { for (const l of pg.layers || []) { const t = idOf(l.name); if (l.hide) t.hide = true; if (l.lock) t.lock = true; } for (const o of [...pg.shapes, ...pg.edges]) { if (o.lyName) o.ly = idOf(o.lyName).id; delete o.lyName; } delete pg.layers; }
  freeLoad({ meta: { title: (fileName || 'Sơ đồ draw.io').replace(/\.(drawio|xml)$/i, '') }, grid: true, layers: layers.length ? layers : undefined, pages, cur: 0 });
}

// ---------- export, load ----------
function freeSvgString() {
  const [x0, y0, x1, y1] = fBounds(), pad = 24, w = Math.round(x1 - x0 + pad * 2), h = Math.round(y1 - y0 + pad * 2);
  return { w, h, svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${x0 - pad} ${y0 - pad} ${w} ${h}" width="${w}" height="${h}" font-family='${FONT}'><rect x="${x0 - pad}" y="${y0 - pad}" width="${w}" height="${h}" fill="#ffffff"/>${freeContent(false)}</svg>` };
}
const freeFile = () => slug(F.meta?.title).toLowerCase().replace(/_/g, '-') || 'trang-ve';
function freeExportJson() { syncPage(); save(freeFile() + '.spcflow.json', JSON.stringify({ diagram_type: 'spc-freeform', version: 1, meta: F.meta, grid: F.grid !== false, layers: F.layers, curLayer: F.curLayer, cur: F.cur, pages: F.pages }, null, 2), 'application/json'); say('Đã xuất JSON của trang vẽ (mở lại bằng "Mở JSON")'); }
function freeExportSvg() { save(freeFile() + '.svg', freeSvgString().svg, 'image/svg+xml'); say('Đã tải SVG'); }
function freeExportPng() {
  const { w, h, svg } = freeSvgString(), img = new Image(), scale = 2;
  img.onload = () => {
    const c = document.createElement('canvas'); c.width = w * scale; c.height = h * scale;
    const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
    c.toBlob((b) => { const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = freeFile() + '.png'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); say('Đã tải PNG'); });
  };
  img.onerror = () => say('Không tạo được PNG', true);
  img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
}
function freePageSvgs() {   // every drawing page (blank ones skipped) as {name, w, h, vb, font, inner}, for the export dialog
  syncPage(); const keep = F.cur, out = [];
  try {
    const used = F.pages.map((pg, i) => i).filter((i) => (F.pages[i].shapes || []).some(fVisible) || (F.pages[i].edges || []).some(fVisible) || (i === 0 && F.backdrop));
    for (const i of used.length ? used : [keep]) {
      F.shapes = F.pages[i].shapes || []; F.edges = F.pages[i].edges || []; fRenderPage = i;
      const [x0, y0, x1, y1] = F.shapes.length || F.edges.length || bdOn() ? fBounds() : [0, 0, 400, 260], pad = 24, w = Math.round(x1 - x0 + pad * 2), h = Math.round(y1 - y0 + pad * 2);
      out.push({ name: F.pages[i].name, w, h, vb: `${x0 - pad} ${y0 - pad} ${w} ${h}`, font: FONT, inner: `<rect x="${x0 - pad}" y="${y0 - pad}" width="${w}" height="${h}" fill="#ffffff"/>${freeContent(false)}` });
    }
  } finally { fRenderPage = null; F.shapes = F.pages[keep].shapes; F.edges = F.pages[keep].edges; }
  return out;
}
function freePrintHtml() {   // one printed sheet per page of the drawing
  syncPage(); const keep = F.cur, parts = [];
  try {
    const used = F.pages.map((pg, i) => i).filter((i) => (F.pages[i].shapes || []).some(fVisible) || (F.pages[i].edges || []).some(fVisible));   // blank pages are not printed
    for (const i of used.length ? used : [keep]) { F.shapes = F.pages[i].shapes || []; F.edges = F.pages[i].edges || []; const { w, h, svg } = freeSvgString(); parts.push(`<section class="${w >= h ? 'l' : 'p'}">${svg}</section>`); }
  } finally { F.shapes = F.pages[keep].shapes; F.edges = F.pages[keep].edges; }
  const land = parts.length && parts[0].startsWith('<section class="l"');
  return `<!doctype html><html><head><meta charset="utf-8"><style>@page{size:${land ? 'landscape' : 'portrait'};margin:12mm}html,body{margin:0}section{break-after:page;page-break-after:always}section:last-child{break-after:auto;page-break-after:auto}svg{width:100%;height:auto;max-height:88vh}</style></head><body>${parts.join('')}</body></html>`;
}
function freePrint() {
  const html = freePrintHtml(), native = window.webkit?.messageHandlers?.spcPrint;
  if (native) { native.postMessage(html); return; }
  const f = document.createElement('iframe'); f.style.cssText = 'position:fixed;width:0;height:0;border:0'; document.body.appendChild(f);
  f.srcdoc = html; f.onload = () => { f.contentWindow.focus(); f.contentWindow.print(); setTimeout(() => f.remove(), 3000); };
}
function freeLoad(j) {
  const before = fSnap();
  const pages = (j.pages && j.pages.length ? j.pages : [{ id: 'p1', name: 'Trang 1', shapes: j.shapes || [], edges: j.edges || [] }]).map((p, i) => ({ id: p.id || 'p' + (i + 1), name: p.name || 'Trang ' + (i + 1), shapes: p.shapes || [], edges: p.edges || [] }));
  const cur = Math.min(Math.max(0, j.cur || 0), pages.length - 1);
  F = { meta: j.meta || { title: 'Trang vẽ tự do' }, grid: j.grid !== false, layers: j.layers, curLayer: j.curLayer, pages, cur, shapes: pages[cur].shapes, edges: pages[cur].edges };
  fHist = []; fFut = []; fSel = new Set(); fNorm(); $('cFGrid').checked = F.grid !== false; setTab('free'); freePages(); freeFit(); freePanel(); autosave();
}

// ---------- toolbar wiring ----------
$('bFUndo').onclick = freeUndo; $('bFRedo').onclick = freeRedo; $('bFDel').onclick = delFree;
$('bFFit').onclick = freeFit; $('bFZoomIn').onclick = () => freeZoom(1.2); $('bFZoomOut').onclick = () => freeZoom(1 / 1.2);
$('bFImg').onclick = () => $('fImg').click(); $('fImg').onchange = (ev) => { const [cx, cy] = viewCenter(); addImageFile(ev.target.files[0], cx, cy); ev.target.value = ''; };
{ const b1 = document.createElement('button'); b1.id = 'bFLink'; b1.textContent = 'Nối trường'; b1.title = 'Bật: kéo thẳng từ một trường sang trường của bảng khác để tạo quan hệ (như Power BI)'; b1.onclick = () => { fLinkMode = !fLinkMode; b1.classList.toggle('primary', fLinkMode); $('freeSvg').style.cursor = fLinkMode ? 'crosshair' : ''; say(fLinkMode ? 'Nối trường: kéo từ một trường sang trường khác. Bấm lại nút để tắt.' : 'Đã tắt nối trường'); };
  const b2 = document.createElement('button'); b2.id = 'bFRel'; b2.textContent = 'Quan hệ…'; b2.title = 'Mở bảng quản lý quan hệ giữa các bảng: chọn trường, 1:1, 1:N, nét liền hay đứt, màu'; b2.onclick = () => openRelDialog(); const anchor = $('bFImg').closest('.mnu') || $('bFImg'); anchor.parentNode.insertBefore(b2, anchor); anchor.parentNode.insertBefore(b1, b2); }
$('bFPng').onclick = freeExportPng; $('bFDrawio').onclick = freeExportDrawio;
$('cFGrid').onchange = () => { F.grid = $('cFGrid').checked; freeDraw(); };
$('freeSearch').oninput = (ev) => buildPalette(ev.target.value);
window.addEventListener('resize', () => { if (tab === 'free') freeDraw(); });
buildPalette('');
$('palCfg').onclick = (ev) => { ev.stopPropagation(); palMenu($('palCfg')); };
$('cFGrid').checked = F.grid !== false;

// ---------- autosave and start screen ----------
function autosave() { if (typeof projectSave === 'function') projectSave(); }
setInterval(autosave, 4000);
function resetFlow(data) {
  S = data; seq = 1; norm(); norm2(); hist = []; fut = []; sel = null; const err = render(); if (err) say(err, true);
}
function startNew(kind) { hideStart(); newProject(kind); }
function hideStart() { $('start').hidden = true; }
function showStart() { buildStart(); $('start').hidden = false; }
function buildStart() {
  let saved = null; try { saved = JSON.parse(localStorage.getItem(FKEY) || 'null'); } catch (e) { /* ignore */ }
  const when = saved ? new Date(saved.at).toLocaleString('vi-VN') : '';
  const names = { flow: 'lưu đồ', erd: 'bảng CSDL', free: 'trang vẽ tự do' };
  $('startBody').innerHTML = `
    <div class="sgroup">Tạo mới</div>
    <div class="scards">
      <button class="scard" data-new="free"><span class="sicon" style="background:linear-gradient(145deg,#ffd60a,#ff9f0a)">◇</span><b>Trang vẽ tự do</b><small>Bộ hình, đường nối, mũi tên như draw.io</small></button>
      <button class="scard" data-new="flow"><span class="sicon" style="background:linear-gradient(145deg,#5ac8fa,#007aff)">≣</span><b>Lưu đồ làn dọc</b><small>Quy trình theo vai trò, có cột thời gian, biểu mẫu</small></button>
      <button class="scard" data-new="erd"><span class="sicon" style="background:linear-gradient(145deg,#bf5af2,#5856d6)">▦</span><b>Sơ đồ bảng CSDL</b><small>Bảng, khóa, quan hệ 1-N, nguồn dữ liệu</small></button>
    </div>
    <div id="sRecent"></div>
    <div class="sgroup">Mở</div>
    <div class="scards">
      <button class="scard" id="sOpen"><span class="sicon" style="background:linear-gradient(145deg,#8e8e93,#636366)">↥</span><b>Mở tệp…</b><small>Tệp JSON của lưu đồ, bảng CSDL hoặc trang vẽ</small></button>
      <button class="scard" id="sResume"${saved ? '' : ' disabled'}><span class="sicon" style="background:linear-gradient(145deg,#30d158,#248a3d)">↺</span><b>Tiếp tục dự án gần nhất</b><small>${saved ? 'Lần lưu tự động: ' + esc(when) + ' (' + (names[saved.tab] || 'sơ đồ') + ')' : 'Chưa có bản nào'}</small></button>
      <button class="scard" id="sLib"><span class="sicon" style="background:linear-gradient(145deg,#64d2ff,#0a84ff)">▤</span><b>Kho mẫu</b><small>Mẫu theo nhóm cấp 1, 2, 3 để dùng lại cho nhanh</small></button>
      <button class="scard" id="sDemo"><span class="sicon" style="background:linear-gradient(145deg,#ff6482,#ff375f)">✦</span><b>Xem ví dụ</b><small>Quy trình giao hàng và mô hình Dim - Fact</small></button>
    </div>`;
  $('startBody').querySelectorAll('[data-new]').forEach((b) => { b.onclick = () => startNew(b.dataset.new); });
  $('sOpen').onclick = () => { hideStart(); window.__openAsProject = true; $('fLoad').click(); };
  $('sDemo').onclick = () => { hideStart(); openDemo(); };
  $('sLib').onclick = () => openLibrary();
  $('sResume').onclick = async () => { const r = (await recentProjects())[0]; if (r) { hideStart(); await openProject(r.id); } };
  fillRecent(); recentProjects().then((l) => { const b = $('sResume'); if (b && l[0]) { b.disabled = false; b.querySelector('small').textContent = 'Dự án "' + l[0].name + '", lưu ' + new Date(l[0].updated).toLocaleString('vi-VN'); } else if (b) { b.disabled = true; b.querySelector('small').textContent = 'Chưa có dự án nào được lưu'; } });
}
$('startClose').onclick = hideStart;
$('bStart').onclick = showStart;
// the start screen opens from projectBoot (project-pane.js), once the store exists
window.__mark = JSON.stringify([S, E, F]);   // state the desktop app compares against before it closes
