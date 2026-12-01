/* Free drawing page and start screen of the editor. Inlined by build.mjs after the table pane, so it shares its
   globals ($, esc, say, save, tab, setTab, S, E...). The model F is the editor's own (not an archify diagram):
   shapes {id,type,x,y,w,h,text,fill,stroke,sw,fs,color,dash} and edges {id,a,b,kind,arrow,dash,color,sw,label}
   where an end is {shape,port:'t'|'r'|'b'|'l'} (glued to a shape) or {x,y} (free). Exports: JSON, SVG, PNG, PDF. */
const SHAPE_KINDS = [
  ['rect', 'Chữ nhật', 120, 60], ['rounded', 'Chữ nhật bo góc', 120, 60], ['text', 'Chữ', 110, 30], ['ellipse', 'Hình bầu dục', 120, 70],
  ['square', 'Hình vuông', 70, 70], ['circle', 'Hình tròn', 70, 70], ['process', 'Quy trình', 120, 60], ['diamond', 'Quyết định', 110, 80],
  ['parallelogram', 'Dữ liệu vào ra', 130, 60], ['hexagon', 'Chuẩn bị', 120, 70], ['triangle', 'Tam giác', 80, 70], ['cylinder', 'Cơ sở dữ liệu', 80, 90],
  ['cloud', 'Đám mây', 130, 80], ['document', 'Tài liệu', 110, 70], ['terminator', 'Bắt đầu hoặc kết thúc', 130, 50], ['note', 'Ghi chú', 120, 80], ['actor', 'Người dùng', 50, 90],
];
const LINE_KINDS = [
  ['line', 'Đường thẳng', { arrow: 'none' }], ['arrow', 'Mũi tên', { arrow: 'end' }], ['dashed', 'Mũi tên nét đứt', { arrow: 'end', dash: true }],
  ['both', 'Mũi tên hai đầu', { arrow: 'both' }], ['elbow', 'Mũi tên gấp khúc', { arrow: 'end', kind: 'elbow' }], ['elbowd', 'Gấp khúc nét đứt', { arrow: 'end', kind: 'elbow', dash: true }],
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
const fNewId = (p) => { let id; do id = p + (fSeq++); while (fShape(id) || fEdge(id)); return id; };
const mctx = document.createElement('canvas').getContext('2d');
const fmeasure = (str, fs, bold) => { mctx.font = (bold ? '700 ' : '') + fs + 'px ' + FONT; return mctx.measureText(str).width; };
function fwrap(text, maxW, fs) {
  const lines = [];
  for (const para of String(text || '').split('\n')) {
    let cur = '';
    for (const word of para.split(/\s+/).filter(Boolean)) {
      const next = cur ? cur + ' ' + word : word;
      if (!cur || fmeasure(next, fs) <= maxW) cur = next; else { lines.push(cur); cur = word; }
    }
    lines.push(cur);
  }
  return lines;
}
function fNorm() {
  F.shapes ||= []; F.edges ||= []; F.meta ||= { title: 'Trang vẽ tự do' };
  for (const s of [...F.shapes, ...F.edges]) { const m = /^[ne](\d+)$/.exec(s.id); if (m) fSeq = Math.max(fSeq, +m[1] + 1); }
  F.edges = F.edges.filter((e) => ['a', 'b'].every((k) => !e[k]?.shape || fShape(e[k].shape)));   // an edge never points at a deleted shape
  fSel = new Set([...fSel].filter((id) => fShape(id) || fEdge(id)));
}
fNorm();

// ---------- geometry ----------
const fsnap = (v) => ($('cFGrid')?.checked === false ? Math.round(v) : Math.round(v / 10) * 10);
const portPt = (s, p) => ({ t: { x: s.x + s.w / 2, y: s.y }, r: { x: s.x + s.w, y: s.y + s.h / 2 }, b: { x: s.x + s.w / 2, y: s.y + s.h }, l: { x: s.x, y: s.y + s.h / 2 } }[p]);
const portOut = (s, p) => { const q = portPt(s, p); return { x: q.x + (p === 'r' ? 15 : p === 'l' ? -15 : 0), y: q.y + (p === 'b' ? 15 : p === 't' ? -15 : 0) }; };   // blue dots sit just outside the shape, so they never cover a resize handle
const OPP = { t: 'b', b: 't', l: 'r', r: 'l' };
function endPt(e, k) {
  const end = e[k];
  if (end.shape) { const s = fShape(end.shape); const p = portPt(s, end.port); return { x: p.x, y: p.y, side: end.port }; }
  return { x: end.x, y: end.y, side: null };
}
function edgePts(e) {
  const A = endPt(e, 'a'), B = endPt(e, 'b');
  if (e.kind !== 'elbow') return [A, B];
  const dom = (P, Q) => (Math.abs(Q.x - P.x) >= Math.abs(Q.y - P.y) ? (Q.x >= P.x ? 'r' : 'l') : (Q.y >= P.y ? 'b' : 't'));
  const sa = A.side || dom(A, B), sb = B.side || dom(B, A);
  const ha = sa === 'l' || sa === 'r', hb = sb === 'l' || sb === 'r';
  if (ha && hb) { const mx = (A.x + B.x) / 2; return [A, { x: mx, y: A.y }, { x: mx, y: B.y }, B]; }
  if (!ha && !hb) { const my = (A.y + B.y) / 2; return [A, { x: A.x, y: my }, { x: B.x, y: my }, B]; }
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
    if (o.type) { add(o.x, o.y); add(o.x + o.w, o.y + o.h + (o.type === 'actor' ? 20 : 0)); } else for (const p of edgePts(o)) add(p.x, p.y);
  }
  return x0 === Infinity ? [0, 0, 400, 300] : [x0, y0, x1, y1];
}

// ---------- drawing ----------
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
    case 'actor': { const cx = x + w / 2, r = Math.min(w, h) * 0.2; return `<g fill="${s.fill}" stroke="${s.stroke}" stroke-width="${s.sw}" stroke-linecap="round"><circle cx="${cx}" cy="${y + r + 1}" r="${r}"/><path d="M${cx} ${y + 2 * r + 1} V${y + h * 0.65} M${x + 2} ${y + h * 0.42} H${x + w - 2} M${cx} ${y + h * 0.65} L${x + 4} ${y + h} M${cx} ${y + h * 0.65} L${x + w - 4} ${y + h}" fill="none"/></g>`; }
  }
  return '';
}
function shapeText(s) {
  if (!s.text) return '';
  const fs = s.fs || 13, pad = 8, lines = fwrap(s.text, Math.max(20, s.w - pad * 2), fs), lh = fs * 1.25;
  const cy = s.type === 'actor' ? s.y + s.h + lh : s.y + s.h / 2, top = cy - (lines.length * lh) / 2 + fs;
  const align = s.align || (s.type === 'text' ? 'l' : 'c'), tx = align === 'l' ? s.x + pad : align === 'r' ? s.x + s.w - pad : s.x + s.w / 2;
  return `<text font-family='${FONT}' font-size="${fs}" fill="${s.color || '#1d1d1f'}" text-anchor="${align === 'l' ? 'start' : align === 'r' ? 'end' : 'middle'}" pointer-events="none">${lines.map((l, i) => `<tspan x="${tx}" y="${top + i * lh - 3}">${esc(l)}</tspan>`).join('')}</text>`;
}
function arrowMarkup(p, from, color, sw) {
  const ang = Math.atan2(p.y - from.y, p.x - from.x), L = 9 + sw, W = 4.5 + sw / 2;
  const bx = p.x - Math.cos(ang) * L, by = p.y - Math.sin(ang) * L;
  return `<polygon points="${p.x},${p.y} ${bx - Math.sin(ang) * W},${by + Math.cos(ang) * W} ${bx + Math.sin(ang) * W},${by - Math.cos(ang) * W}" fill="${color}"/>`;
}
function edgeMarkup(e, selected) {
  const pts = edgePts(e), color = e.color || '#1d1d1f', sw = e.sw || 1.6, d = pts.map((p) => p.x + ',' + p.y).join(' ');
  let m = `<polyline points="${d}" fill="none" stroke="${color}" stroke-width="${sw}" stroke-linejoin="round"${e.dash ? ' stroke-dasharray="7 5"' : ''}/>`;
  const n = pts.length;
  if (e.arrow === 'end' || e.arrow === 'both') m += arrowMarkup(pts[n - 1], pts[n - 2], color, sw);
  if (e.arrow === 'both') m += arrowMarkup(pts[0], pts[1], color, sw);
  if (e.label) {
    const mid = n === 2 ? { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 } : { x: (pts[1].x + pts[n - 2].x) / 2, y: (pts[1].y + pts[n - 2].y) / 2 }, w = fmeasure(e.label, 12) + 10;
    m += `<rect x="${mid.x - w / 2}" y="${mid.y - 10}" width="${w}" height="20" rx="4" fill="#fff"/><text x="${mid.x}" y="${mid.y + 4}" font-family='${FONT}' font-size="12" fill="${color}" text-anchor="middle">${esc(e.label)}</text>`;
  }
  if (selected) m += `<polyline points="${d}" fill="none" stroke="#007aff" stroke-width="${sw + 5}" stroke-opacity=".28" stroke-linejoin="round" pointer-events="none"/>`;
  return `<g data-e="${e.id}">${m}</g>`;
}
const HANDLE = 7;
function handlesOf(s) { const [x0, y0, x1, y1] = rectOfS(s), xm = (x0 + x1) / 2, ym = (y0 + y1) / 2; return { nw: [x0, y0], n: [xm, y0], ne: [x1, y0], e: [x1, ym], se: [x1, y1], s: [xm, y1], sw: [x0, y1], w: [x0, ym] }; }
function freeContent(withUi) {
  let m = '';
  for (const s of F.shapes) m += `<g data-s="${s.id}">${shapeBody(s)}${shapeText(s)}</g>`;
  // edges are drawn under the shapes' text but over their fill, like draw.io connectors
  const edges = F.edges.map((e) => edgeMarkup(e, withUi && fSel.has(e.id))).join('');
  return edges + m + (withUi ? freeOverlay() : '');
}
function freeOverlay() {
  let o = '';
  const sel = [...fSel].map(fShape).filter(Boolean);
  for (const s of sel) o += `<rect x="${s.x - 3}" y="${s.y - 3}" width="${s.w + 6}" height="${s.h + 6 + (s.type === 'actor' ? 20 : 0)}" rx="4" fill="none" stroke="#007aff" stroke-width="1.5" stroke-dasharray="5 3" pointer-events="none"/>`;
  if (sel.length === 1 && !fDrag?.kind?.startsWith('e')) {
    const s = sel[0];
    for (const [k, [hx, hy]] of Object.entries(handlesOf(s))) o += `<rect x="${hx - HANDLE / 2}" y="${hy - HANDLE / 2}" width="${HANDLE}" height="${HANDLE}" fill="#fff" stroke="#007aff" stroke-width="1.5" data-h="${k}"/>`;
    for (const p of ['t', 'r', 'b', 'l']) { const q = portOut(s, p); o += `<circle cx="${q.x}" cy="${q.y}" r="6" fill="#007aff" stroke="#fff" stroke-width="1.5"/>`; }
  }
  if (fHover && fDrag?.kind === 'edge') { const s = fShape(fHover); if (s) o += `<rect x="${s.x - 4}" y="${s.y - 4}" width="${s.w + 8}" height="${s.h + 8}" rx="6" fill="#007aff" fill-opacity=".1" stroke="#007aff" stroke-width="2" pointer-events="none"/>`; }
  for (const id of fSel) {
    const e = fEdge(id); if (!e) continue;
    for (const k of ['a', 'b']) { const p = endPt(e, k); o += `<circle cx="${p.x}" cy="${p.y}" r="6" fill="#fff" stroke="#007aff" stroke-width="2" data-eend="${e.id}:${k}"/>`; }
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
  const [w, h] = [k[2], k[3]], id = fNewId('n');
  const s = { id, type, x: fsnap(cx - w / 2), y: fsnap(cy - h / 2), w, h, text: type === 'text' ? 'Chữ' : '', fill: type === 'text' || type === 'actor' ? 'transparent' : '#ffffff', stroke: type === 'text' ? 'transparent' : '#1d1d1f', sw: 1.5, fs: 13, color: '#1d1d1f' };
  fmut(() => { F.shapes.push(s); });
  fSel = new Set([id]); freeDraw(); freePanel();
}
function addLine(kind, x, y) {
  const k = LINE_KINDS.find((q) => q[0] === kind); if (!k) return;
  const id = fNewId('e'), e = { id, a: { x: fsnap(x - 60), y: fsnap(y) }, b: { x: fsnap(x + 60), y: fsnap(y + (k[2].kind === 'elbow' ? 40 : 0)) }, kind: k[2].kind || 'straight', arrow: k[2].arrow, dash: !!k[2].dash, color: '#1d1d1f', sw: 1.6 };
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
  const shapes = fClip.shapes.map((s) => { const id = fNewId('n'); map[s.id] = id; ids.push(id); return { ...s, id, x: s.x + dx, y: s.y + dy }; });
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
  const w = sq ? 24 : 38, h = type === 'actor' ? 30 : sq ? 24 : 24;
  const s = { type, x: (48 - w) / 2, y: (36 - h) / 2, w, h, fill: '#ffffff', stroke: '#444', sw: 1.2, dash: false };
  return `<svg viewBox="0 0 48 36" width="44" height="34">${type === 'text' ? '<text x="24" y="23" font-size="11" text-anchor="middle" fill="#444">Text</text>' : shapeBody(s)}</svg>`;
}
function iconLine(k) {
  const o = k[2], dash = o.dash ? ' stroke-dasharray="3 2"' : '', path = o.kind === 'elbow' ? 'M6 28 H20 V10 H38' : 'M6 28 L38 10';
  const head = o.arrow !== 'none' ? '<polygon points="42,8 33,8.6 36.5,15" fill="#444" transform="translate(-1 0)"/>' : '';
  return `<svg viewBox="0 0 48 36" width="44" height="34"><path d="${path}" fill="none" stroke="#444" stroke-width="1.4"${dash}/>${o.arrow === 'both' ? '<polygon points="4,31 12,28 8,25" fill="#444"/>' : ''}${o.kind === 'elbow' ? (o.arrow !== 'none' ? '<polygon points="42,10 34,6.5 34,13.5" fill="#444"/>' : '') : head}</svg>`;
}
function buildPalette(filter) {
  const q = (filter || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  const ok = (t) => !q || t.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').includes(q);
  const sh = SHAPE_KINDS.filter((k) => ok(k[1])), ln = LINE_KINDS.filter((k) => ok(k[1]));
  $('freePal').innerHTML = `${sh.length ? `<div class="palh">Chung</div><div class="palg">${sh.map((k) => `<button class="pali" draggable="true" data-shape="${k[0]}" title="${esc(k[1])}">${iconShape(k[0])}</button>`).join('')}</div>` : ''}
    ${ln.length ? `<div class="palh">Đường nối và mũi tên</div><div class="palg">${ln.map((k) => `<button class="pali" draggable="true" data-line="${k[0]}" title="${esc(k[1])}">${iconLine(k)}</button>`).join('')}</div>` : ''}
    ${!sh.length && !ln.length ? '<div class="hint">Không có hình phù hợp</div>' : ''}`;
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
    const e = fEdge(id); if (!e) continue;
    for (const kk of ['a', 'b']) { const p = endPt(e, kk); if (Math.hypot(x - p.x, y - p.y) < 9 * k) return { t: 'eend', id, k: kk }; }
  }
  const sel = [...fSel].map(fShape).filter(Boolean);
  if (sel.length === 1) {
    const s = sel[0];
    for (const [hk, [hx, hy]] of Object.entries(handlesOf(s))) if (Math.abs(x - hx) < 7 * k && Math.abs(y - hy) < 7 * k) return { t: 'resize', id: s.id, h: hk };
    for (const p of ['t', 'r', 'b', 'l']) { const q = portOut(s, p); if (Math.hypot(x - q.x, y - q.y) < 9 * k) return { t: 'port', id: s.id, p }; }
  }
  for (let i = F.shapes.length - 1; i >= 0; i--) { const s = F.shapes[i]; if (inR(x, y, [s.x, s.y, s.x + s.w, s.y + s.h + (s.type === 'actor' ? 20 : 0)])) return { t: 'shape', id: s.id }; }
  for (let i = F.edges.length - 1; i >= 0; i--) { const e = F.edges[i], pts = edgePts(e); for (let j = 0; j < pts.length - 1; j++) if (dseg(x, y, pts[j], pts[j + 1]) < 7 * k) return { t: 'edge', id: e.id }; }
  return null;
}
function freeSelect(ids, add) { fSel = add ? new Set([...fSel, ...ids]) : new Set(ids); freeDraw(); freePanel(); }
(() => {
  const svg = $('freeSvg'), stage = $('freeCanvas');
  svg.addEventListener('pointerdown', (ev) => {
    if (ev.button !== 0 && ev.button !== 1) return;
    $('freeEdit')?.remove();
    const [x, y] = fworld(ev), h = ev.button === 1 || fSpace ? null : fhit(x, y);
    svg.setPointerCapture(ev.pointerId);
    if (ev.button === 1 || fSpace) { fDrag = { kind: 'pan', sx: ev.clientX, sy: ev.clientY, vx: fvp.x, vy: fvp.y }; return; }
    if (!h) { if (!ev.shiftKey && fSel.size) { fSel = new Set(); freePanel(); } fDrag = { kind: 'band', x0: x, y0: y, x, y, base: ev.shiftKey ? [...fSel] : [] }; freeDraw(); return; }
    if (h.t === 'eend') { fDrag = { kind: 'eend', id: h.id, k: h.k, before: fSnap(), moved: false }; return; }
    if (h.t === 'resize') { const s = fShape(h.id); fDrag = { kind: 'resize', id: h.id, h: h.h, o: { x: s.x, y: s.y, w: s.w, h: s.h }, before: fSnap(), moved: false }; return; }
    if (h.t === 'port') { fDrag = { kind: 'edge', from: { shape: h.id, port: h.p }, x0: x, y0: y, moved: false }; return; }
    if (h.t === 'edge') { fSel = ev.shiftKey ? new Set([...fSel, h.id]) : new Set([h.id]); freeDraw(); freePanel(); fDrag = { kind: 'moveE', id: h.id, before: fSnap(), x0: x, y0: y, moved: false, orig: JSON.parse(JSON.stringify(fEdge(h.id))) }; return; }
    // a shape: shift toggles, otherwise select (keeping a group) and start moving
    if (ev.shiftKey) { fSel.has(h.id) ? fSel.delete(h.id) : fSel.add(h.id); freeDraw(); freePanel(); return; }
    if (!fSel.has(h.id)) { fSel = new Set([h.id]); freePanel(); }
    const ids = [...fSel].filter(fShape);
    fDrag = { kind: 'move', ids, orig: Object.fromEntries(ids.map((i) => [i, [fShape(i).x, fShape(i).y]])), x0: x, y0: y, before: fSnap(), moved: false, primary: h.id };
    freeDraw();
  });
  svg.addEventListener('pointermove', (ev) => {
    if (!fDrag) return;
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
      const hit = F.shapes.filter((s) => s.x < box[2] && s.x + s.w > box[0] && s.y < box[3] && s.y + s.h > box[1]).map((s) => s.id);
      const hitE = F.edges.filter((e) => edgePts(e).every((p) => inR(p.x, p.y, box))).map((e) => e.id);
      fSel = new Set([...d.base, ...hit, ...hitE]); freeDraw(); freePanel(); return;
    }
    const commit = () => { fHist.push(d.before); if (fHist.length > 150) fHist.shift(); fFut = []; autosave(); freeDraw(); freePanel(); };
    if (d.kind === 'move' || d.kind === 'moveE' || d.kind === 'resize') { if (d.moved) commit(); else freeDraw(); return; }
    if (d.kind === 'edge') {
      if (!d.moved) { freeDraw(); return; }
      const t = fhit(x, y), tgt = t && (t.t === 'shape' || t.t === 'port') ? fShape(t.id) : null, id = fNewId('e');
      const src = portPt(fShape(d.from.shape), d.from.port), b = tgt && tgt.id !== d.from.shape ? { shape: tgt.id, port: nearestPort(tgt, x, y, src) } : { x: fsnap(x), y: fsnap(y) };
      fmut(() => { F.edges.push({ id, a: d.from, b, kind: 'straight', arrow: 'end', dash: false, color: '#1d1d1f', sw: 1.6 }); });
      fSel = new Set([id]); freeDraw(); freePanel(); return;
    }
    if (d.kind === 'eend') {
      const e = fEdge(d.id), t = fhit(x, y), tgt = t && (t.t === 'shape' || t.t === 'port') ? fShape(t.id) : null;
      if (tgt) e[d.k] = { shape: tgt.id, port: nearestPort(tgt, x, y, endPt(e, d.k === 'a' ? 'b' : 'a')) };
      commit();
    }
  });
  svg.addEventListener('dblclick', (ev) => {
    const [x, y] = fworld(ev), h = fhit(x, y);
    if (h && (h.t === 'shape' || h.t === 'edge')) freeEditText(h.id);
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
  stage.addEventListener('dragover', (ev) => { if (ev.dataTransfer.types.includes('text/spc-free')) { ev.preventDefault(); ev.dataTransfer.dropEffect = 'copy'; } });
  stage.addEventListener('drop', (ev) => {
    const raw = ev.dataTransfer.getData('text/spc-free'); if (!raw) return; ev.preventDefault();
    const o = JSON.parse(raw), [x, y] = fworld(ev);
    if (o.shape) addShape(o.shape, x, y); else if (o.line) addLine(o.line, x, y);
  });
})();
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
  else if (mod && key === 'a') { ev.preventDefault(); freeSelect([...F.shapes, ...F.edges].map((o) => o.id)); }
  else if (mod && key === 'c') { ev.preventDefault(); freeCopy(); }
  else if (mod && key === 'v') { ev.preventDefault(); freePaste(); }
  else if (mod && key === 'd') { ev.preventDefault(); freeCopy(); freePaste(); }
  else if (mod && key === 'z') { ev.preventDefault(); ev.shiftKey ? freeRedo() : freeUndo(); }
  else if (mod && key === 'y') { ev.preventDefault(); freeRedo(); }
  else if (ev.key === 'Escape') { fSel = new Set(); freeDraw(); freePanel(); }
  else if (key.startsWith('arrow') && fSel.size) {
    ev.preventDefault(); const st = ev.shiftKey ? 50 : 10, dx = key === 'arrowleft' ? -st : key === 'arrowright' ? st : 0, dy = key === 'arrowup' ? -st : key === 'arrowdown' ? st : 0;
    fmut(() => { for (const id of fSel) { const s = fShape(id); if (s) { s.x += dx; s.y += dy; } } });
  }
});
document.addEventListener('keyup', (ev) => { if (ev.key === ' ') fSpace = false; });

// ---------- inspector ----------
function colorField(label, field, value, list) {
  return `<label>${label}</label><div class="swrow">${list.map((c) => `<button class="sw" data-f="${field}" data-v="${c}" style="background:${c === 'transparent' ? 'repeating-conic-gradient(#ccc 0 25%,#fff 0 50%) 50%/8px 8px' : c}" title="${c}"></button>`).join('')}<input type="color" data-f="${field}" value="${/^#[0-9a-f]{6}$/i.test(value) ? value : '#ffffff'}" title="Chọn màu khác"></div>`;
}
function freePanel() {
  if (tab !== 'free') return;
  const p = $('side'), sel = [...fSel], shapes = sel.map(fShape).filter(Boolean), edges = sel.map(fEdge).filter(Boolean);
  const hint = '<div class="hint">Bấm một hình ở bảng bên trái, hoặc <b>kéo</b> nó vào trang. Chọn hình rồi <b>kéo chấm xanh</b> ở cạnh để nối đường. <b>Nhấp đúp</b> để gõ chữ. <b>Shift + bấm</b> chọn nhiều, kéo nền để quét khung, <b>Cmd + cuộn</b> thu phóng, giữ <b>Space</b> kéo để di chuyển trang. <b>Cmd + C, V, D, Z</b>, Delete.</div>';
  if (shapes.length === 1 && !edges.length) {
    const s = shapes[0];
    p.innerHTML = `<h3>Hình</h3>
      <label>Chữ trong hình</label><textarea data-f="text" style="min-height:60px">${esc(s.text || '')}</textarea>
      <label>Loại hình</label><select data-f="type">${SHAPE_KINDS.map((k) => `<option value="${k[0]}"${s.type === k[0] ? ' selected' : ''}>${k[1]}</option>`).join('')}</select>
      ${colorField('Màu nền', 'fill', s.fill, [...SWATCHES, 'transparent'])}
      ${colorField('Màu viền', 'stroke', s.stroke, [...FSTROKES, 'transparent'])}
      ${colorField('Màu chữ', 'color', s.color || '#1d1d1f', FSTROKES)}
      <div class="row2"><div><label>Cỡ chữ</label><input type="number" data-f="fs" min="8" max="72" value="${s.fs || 13}"></div><div><label>Độ dày viền</label><input type="number" data-f="sw" min="0" max="8" step="0.5" value="${s.sw}"></div></div>
      <label>Căn chữ</label><select data-f="align">${[['', 'Giữa (mặc định)'], ['l', 'Trái'], ['c', 'Giữa'], ['r', 'Phải']].map(([v, t]) => `<option value="${v}"${(s.align || '') === v ? ' selected' : ''}>${t}</option>`).join('')}</select>
      <label><input type="checkbox" data-f="dash"${s.dash ? ' checked' : ''} style="width:auto"> viền nét đứt</label>
      <div class="row2"><div><label>Rộng</label><input type="number" data-f="w" min="20" value="${Math.round(s.w)}"></div><div><label>Cao</label><input type="number" data-f="h" min="20" value="${Math.round(s.h)}"></div></div>
      <div class="row"><button id="fFront">Đưa lên trước</button><button id="fBack">Đưa ra sau</button><button id="fDup">Nhân đôi</button><button id="fDel">Xóa</button></div>${hint}`;
    bindFree(p, s.id);
  } else if (edges.length === 1 && !shapes.length) {
    const e = edges[0];
    p.innerHTML = `<h3>Đường nối</h3>
      <label>Nhãn</label><input data-f="label" value="${esc(e.label || '')}">
      <label>Kiểu</label><select data-f="kind"><option value="straight"${e.kind !== 'elbow' ? ' selected' : ''}>Thẳng</option><option value="elbow"${e.kind === 'elbow' ? ' selected' : ''}>Gấp khúc</option></select>
      <label>Mũi tên</label><select data-f="arrow">${[['none', 'Không'], ['end', 'Một đầu (cuối)'], ['both', 'Hai đầu']].map(([v, t]) => `<option value="${v}"${(e.arrow || 'end') === v ? ' selected' : ''}>${t}</option>`).join('')}</select>
      ${colorField('Màu', 'color', e.color || '#1d1d1f', FSTROKES)}
      <div class="row2"><div><label>Độ dày</label><input type="number" data-f="sw" min="0.5" max="8" step="0.5" value="${e.sw || 1.6}"></div><div></div></div>
      <label><input type="checkbox" data-f="dash"${e.dash ? ' checked' : ''} style="width:auto"> nét đứt</label>
      <div class="row"><button id="fSwap">Đảo chiều</button><button id="fDel">Xóa</button></div>${hint}`;
    bindFree(p, e.id);
  } else if (sel.length > 1) {
    p.innerHTML = `<h3>Đã chọn ${sel.length} đối tượng</h3>
      <div class="row"><button class="fal" data-al="left" title="Căn trái">⇤</button><button class="fal" data-al="cx" title="Căn giữa ngang">⇔</button><button class="fal" data-al="right" title="Căn phải">⇥</button><button class="fal" data-al="top" title="Căn trên">⤒</button><button class="fal" data-al="cy" title="Căn giữa dọc">⇕</button><button class="fal" data-al="bottom" title="Căn dưới">⤓</button></div>
      <div class="row"><button class="fal" data-al="distH">Chia đều ngang</button><button class="fal" data-al="distV">Chia đều dọc</button></div>
      <div class="row"><button id="fCopy">Sao chép</button><button id="fDup">Nhân đôi</button><button id="fFront">Lên trước</button><button id="fBack">Ra sau</button><button id="fDel">Xóa</button></div>${hint}`;
    p.querySelectorAll('.fal').forEach((b) => { b.onclick = () => freeAlign(b.dataset.al); });
    $('fCopy').onclick = freeCopy; $('fDup').onclick = () => { freeCopy(); freePaste(); }; $('fFront').onclick = () => freeOrder('front'); $('fBack').onclick = () => freeOrder('back'); $('fDel').onclick = delFree;
  } else {
    p.innerHTML = `<h3>${esc(F.meta?.title || 'Trang vẽ tự do')}</h3>
      <label>Tiêu đề trang</label><input id="fTitle" value="${esc(F.meta?.title || '')}">
      <div class="hint">${F.shapes.length} hình, ${F.edges.length} đường nối.</div>${hint}`;
    $('fTitle').onchange = (ev) => fmut(() => { F.meta.title = ev.target.value || 'Trang vẽ tự do'; });
  }
}
function bindFree(p, id) {
  const set = (f, v) => fmut(() => { const o = fShape(id) || fEdge(id); if (!o) return; if (v === '' && (f === 'align' || f === 'label')) delete o[f]; else o[f] = v; });
  p.querySelectorAll('[data-f]').forEach((el) => {
    const f = el.dataset.f;
    if (el.classList.contains('sw')) { el.onclick = () => set(f, el.dataset.v); return; }
    el.addEventListener('change', () => {
      let v = el.type === 'checkbox' ? el.checked : el.type === 'number' ? +el.value : el.value;
      if ((f === 'w' || f === 'h') && !(v >= 20)) return;
      set(f, v);
    });
  });
  $('fDel') && ($('fDel').onclick = delFree);
  $('fDup') && ($('fDup').onclick = () => { freeCopy(); freePaste(); });
  $('fFront') && ($('fFront').onclick = () => freeOrder('front'));
  $('fBack') && ($('fBack').onclick = () => freeOrder('back'));
  $('fSwap') && ($('fSwap').onclick = () => fmut(() => { const e = fEdge(id); [e.a, e.b] = [e.b, e.a]; }));
}

// ---------- export, load ----------
function freeSvgString() {
  const [x0, y0, x1, y1] = fBounds(), pad = 24, w = Math.round(x1 - x0 + pad * 2), h = Math.round(y1 - y0 + pad * 2);
  return { w, h, svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${x0 - pad} ${y0 - pad} ${w} ${h}" width="${w}" height="${h}" font-family='${FONT}'><rect x="${x0 - pad}" y="${y0 - pad}" width="${w}" height="${h}" fill="#ffffff"/>${freeContent(false)}</svg>` };
}
const freeFile = () => slug(F.meta?.title).toLowerCase().replace(/_/g, '-') || 'trang-ve';
function freeExportJson() { save(freeFile() + '.spcflow.json', JSON.stringify({ diagram_type: 'spc-freeform', version: 1, meta: F.meta, grid: F.grid !== false, shapes: F.shapes, edges: F.edges }, null, 2), 'application/json'); say('Đã xuất JSON của trang vẽ (mở lại bằng "Mở JSON")'); }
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
function freePrintHtml() { const { w, h, svg } = freeSvgString(); return `<!doctype html><html><head><meta charset="utf-8"><style>@page{size:${w >= h ? 'landscape' : 'portrait'};margin:12mm}html,body{margin:0}svg{width:100%;height:auto;max-height:100vh}</style></head><body>${svg}</body></html>`; }
function freePrint() {
  const html = freePrintHtml(), native = window.webkit?.messageHandlers?.spcPrint;
  if (native) { native.postMessage(html); return; }
  const f = document.createElement('iframe'); f.style.cssText = 'position:fixed;width:0;height:0;border:0'; document.body.appendChild(f);
  f.srcdoc = html; f.onload = () => { f.contentWindow.focus(); f.contentWindow.print(); setTimeout(() => f.remove(), 3000); };
}
function freeLoad(j) {
  const before = fSnap();
  F = { meta: j.meta || { title: 'Trang vẽ tự do' }, grid: j.grid !== false, shapes: j.shapes || [], edges: j.edges || [] };
  fHist.push(before); fFut = []; fSel = new Set(); fNorm(); setTab('free'); freeFit(); freePanel(); autosave();
}

// ---------- toolbar wiring ----------
$('bFUndo').onclick = freeUndo; $('bFRedo').onclick = freeRedo; $('bFDel').onclick = delFree;
$('bFFit').onclick = freeFit; $('bFZoomIn').onclick = () => freeZoom(1.2); $('bFZoomOut').onclick = () => freeZoom(1 / 1.2);
$('bFPng').onclick = freeExportPng;
$('cFGrid').onchange = () => { F.grid = $('cFGrid').checked; freeDraw(); };
$('freeSearch').oninput = (ev) => buildPalette(ev.target.value);
window.addEventListener('resize', () => { if (tab === 'free') freeDraw(); });
buildPalette('');
$('cFGrid').checked = F.grid !== false;

// ---------- autosave and start screen ----------
let lastAuto = '';
function autosave() {
  try {
    const snap = JSON.stringify({ S, E, F, tab });
    if (snap === lastAuto) return; lastAuto = snap;
    localStorage.setItem(FKEY, JSON.stringify({ at: Date.now(), S, E, F, tab }));
  } catch (e) { /* storage may be unavailable; the editor still works */ }
}
setInterval(autosave, 4000);
function resetFlow(data) {
  S = data; seq = 1; norm(); norm2(); hist = []; fut = []; sel = null; const err = render(); if (err) say(err, true);
}
function startNew(kind) {
  hideStart();
  if (kind === 'free') { F = { meta: { title: 'Trang vẽ tự do' }, grid: true, shapes: [], edges: [] }; fHist = []; fFut = []; fSel = new Set(); $('cFGrid').checked = true; fvp = { x: 40, y: 40, k: 1 }; setTab('free'); freeDraw(); freePanel(); }
  else if (kind === 'flow') { resetFlow({ meta: { title: 'Quy trình mới' }, lanes: [{ id: 'l1', label: 'Vai trò 1' }, { id: 'l2', label: 'Vai trò 2' }], steps: [{ id: 's1', lane: 'l1', row: 1, shape: 'terminator', label: '1. Bắt đầu', description: '' }], edges: [] }); setTab('flow'); panel(); buttons(); }
  else if (kind === 'erd') { E = { meta: { title: 'Sơ đồ CSDL mới' }, entities: [{ id: 'Bang_1', label: 'Bang_1', pos: [60, 60], attributes: [{ name: 'id', type: 'bigint', key: 'pk' }] }], relationships: [] }; eNorm(); eHist = []; eFut = []; eSel = null; erdFitted = false; setTab('erd'); }
  window.__mark = JSON.stringify([S, E, F]);
}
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
    <div class="sgroup">Mở</div>
    <div class="scards">
      <button class="scard" id="sOpen"><span class="sicon" style="background:linear-gradient(145deg,#8e8e93,#636366)">↥</span><b>Mở tệp…</b><small>Tệp JSON của lưu đồ, bảng CSDL hoặc trang vẽ</small></button>
      <button class="scard" id="sResume"${saved ? '' : ' disabled'}><span class="sicon" style="background:linear-gradient(145deg,#30d158,#248a3d)">↺</span><b>Tiếp tục bản đang làm</b><small>${saved ? 'Lần lưu tự động: ' + esc(when) + ' (' + (names[saved.tab] || 'sơ đồ') + ')' : 'Chưa có bản nào'}</small></button>
      <button class="scard" id="sDemo"><span class="sicon" style="background:linear-gradient(145deg,#ff6482,#ff375f)">✦</span><b>Xem ví dụ</b><small>Quy trình giao hàng và mô hình Dim - Fact</small></button>
    </div>`;
  $('startBody').querySelectorAll('[data-new]').forEach((b) => { b.onclick = () => startNew(b.dataset.new); });
  $('sOpen').onclick = () => { hideStart(); $('fLoad').click(); };
  $('sDemo').onclick = () => { hideStart(); setTab('flow'); };
  $('sResume').onclick = () => {
    if (!saved) return;
    hideStart();
    resetFlow(saved.S); E = saved.E; eNorm(); eHist = []; eFut = []; eSel = null; erdFitted = false;
    F = saved.F || { meta: { title: 'Trang vẽ tự do' }, grid: true, shapes: [], edges: [] }; fHist = []; fFut = []; fSel = new Set(); fNorm(); $('cFGrid').checked = F.grid !== false;
    setTab(saved.tab || 'flow'); if (saved.tab === 'free') { freeFit(); freePanel(); }
    window.__mark = JSON.stringify([S, E, F]);
  };
}
$('startClose').onclick = hideStart;
$('bStart').onclick = showStart;
if (!window.__noStart) showStart();
window.__mark = JSON.stringify([S, E, F]);   // state the desktop app compares against before it closes
