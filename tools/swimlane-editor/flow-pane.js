/* Flow editor: vertical swimlanes drawn by archify's swimlane renderer. The model S follows the archify `swimlane`
   schema plus `links` {stepId: link}, see core/links.mjs. The picture is archify's own; the selection, handles and drag previews are
   drawn on top of it from the renderer's layout report R. */
const TONES = [['backend', 'Xanh lá', '#059669'], ['frontend', 'Xanh lơ', '#0891b2'], ['database', 'Tím', '#7c3aed'], ['security', 'Đỏ hồng (quyết định)', '#e11d48'], ['cloud', 'Vàng cam', '#d97706'], ['messagebus', 'Cam', '#ea580c'], ['external', 'Xám', '#64748b']];
const STEP_SHAPES = [['step', 'Bước (chữ nhật)'], ['decision', 'Quyết định (hình thoi)'], ['terminator', 'Bắt đầu hoặc kết thúc (hình bầu dục)'], ['subprocess', 'Quy trình con (hai vạch bên)']];
const EDGE_VARIANTS = [['', 'Liền'], ['dashed', 'Đứt nét'], ['emphasis', 'Nhấn mạnh'], ['security', 'Cảnh báo']];
const EDGE_ROUTES = [['', 'Tự động'], ['side-first', 'Đi ngang trước'], ['down-first', 'Đi xuống trước']];
const PRESETS = [['classic', 'Cổ điển'], ['signal-flow', 'Tín hiệu'], ['blueprint', 'Bản vẽ kỹ thuật'], ['editorial', 'Tạp chí']];
const SIDES = ['top', 'bottom', 'left', 'right'];
const ACCENT = '#2563eb';
const optList = (list, cur) => list.map(([v, t]) => `<option value="${esc(v)}"${String(cur ?? '') === String(v) ? ' selected' : ''}>${esc(t)}</option>`).join('');

let S = JSON.parse($('seed').textContent);
let sel = null, connectMode = false, connectFrom = null;   // sel: {kind:'step',id} | {kind:'steps',ids} | {kind:'edge',index} | {kind:'lane',id}
let hist = [], fut = [], seq = 1;
let R = null, lastHtml = '', lastFlow = null, flowErr = '', fLinks = {};   // R: layout report of the picture on screen; flowErr: why archify cannot draw the current model; fLinks: {step id: [links]} with those to the tables of a step

function norm() {
  S.meta ||= {}; S.lanes ||= []; S.steps ||= []; S.edges ||= [];
  let r = 0;
  for (const s of S.steps) { r = s.row ?? r + 1; s.row = r; s.shape ||= 'step'; s.type ||= s.shape === 'decision' ? 'security' : 'backend'; }
  if (S.meta.legend?.mode === 'none') S.meta.legend = { ...S.meta.legend, mode: 'hidden' };   // written by earlier versions, archify knows it as hidden
  for (const id of [...S.steps.map((s) => s.id), ...Object.keys(S.links || {})]) { const m = /^s(\d+)$/.exec(id); if (m) seq = Math.max(seq, +m[1] + 1); }
}
function norm2() {   // rows 1..n in order; a fractional row (inserted copy) slots in between
  const rows = [...new Set(S.steps.map((s) => s.row))].sort((a, b) => a - b), m = new Map(rows.map((r, i) => [r, i + 1]));
  S.steps.forEach((s) => { s.row = m.get(s.row); });
}
norm(); norm2();
const snap = () => JSON.stringify(S);
const nid = () => { let id; do id = 's' + (seq++); while (S.steps.some((s) => s.id === id)); return id; };
const laneIdx = (id) => S.lanes.findIndex((l) => l.id === id);
const stepOf = (id) => S.steps.find((s) => s.id === id);
const maxRow = () => Math.max(0, ...S.steps.map((s) => s.row));

// ---------- the archify document, drawing it, changing it ----------
function clean(o) { const c = { ...o }; for (const k of Object.keys(c)) if (c[k] === '' || c[k] == null) delete c[k]; return c; }
function out(d = S) {
  const li = (id) => (d.lanes || []).findIndex((l) => l.id === id);
  const o = Core.stripOwn({ ...d, schema_version: 1, diagram_type: 'swimlane' });   // tab links and the like are ours, archify's schema does not know them
  o.meta = { locale: 'vi', ...clean(d.meta || {}) }; if (!o.meta.title) o.meta.title = 'Quy trình';
  if (!o.meta.output) o.meta.output = (slug(o.meta.title).toLowerCase().replace(/_/g, '-') || 'quy-trinh') + '.html';
  o.steps = [...(d.steps || [])].sort((a, b) => a.row - b.row || li(a.lane) - li(b.lane)).map((s) => { const c = clean(s); if (!c.label) c.label = 'Bước'; if (c.shape === 'step') delete c.shape; return c; });
  o.edges = (d.edges || []).map(clean);
  o.lanes = (d.lanes || []).map((l) => { const c = clean(l); if (!c.label) c.label = 'Làn'; return c; });
  return Core.peopleLegend(o);
}
const flowPart = (d) => { const o = ArchifyBrowser.buildPage(out(d)); return { ...o, preset: d.meta?.visual_preset || 'classic' }; };
const flowFrame = archFrame($('pv'), { attach: flowAttach, placed: () => drawOverlay(), zoomed: () => { if (tab === 'flow') syncZoom(); } });
const view = flowFrame;   // view.doc and view.svg: the page and the picture now on screen
function render() {   // returns an error text, or '' when archify drew the model
  try {
    fLinks = flowLinks(S); lastFlow = flowPart(S); R = lastFlow.report; lastHtml = lastFlow.html; flowErr = '';
    if (tab === 'flow') showFlow();
    return '';
  } catch (e) { return explain(e, (id) => stepOf(id)?.label || id); }
}
function showFlow() { if (mode === 'view') flowFrame.view(lastHtml); else flowFrame.edit(lastFlow); }
// Apply a change. A change archify cannot draw is taken back, so picture and data never disagree; when the model could not be drawn before either, the change stays (it may be the first of several repairs).
function mutate(...attempts) {
  const before = snap(); let last = '';
  for (const fn of attempts) {
    S = JSON.parse(before); if (fn() === false) { S = JSON.parse(before); return false; }
    norm2(); if (snap() === before) { drawOverlay(); return true; }
    const broken = flowErr, err = render();
    if (!err || broken) {
      hist.push(before); if (hist.length > 100) hist.shift(); fut = []; if (err) flowErr = err;
      panel(); buttons(); autosave(); if (err) say('archify vẫn chưa vẽ được: ' + err, true); return true;
    }
    last = err;
  }
  S = JSON.parse(before); norm(); render(); panel(); say('Đã hoàn tác: archify không vẽ được bố cục này (' + last + ')', true);
  return false;
}
function afterHistory() { sel = null; connectFrom = null; const err = render(); if (err) { flowErr = err; say(err, true); } panel(); buttons(); autosave(); }
function undo() { if (!hist.length) return; fut.push(snap()); S = JSON.parse(hist.pop()); afterHistory(); }
function redo() { if (!fut.length) return; hist.push(snap()); S = JSON.parse(fut.pop()); afterHistory(); }
function buttons() {
  if (tab !== 'flow') return; syncUndo();
  $('bConn').classList.toggle('on', connectMode); $('bDel').disabled = !sel; $('bLane').disabled = S.lanes.length >= 12; ddFollow();
}

// ---------- geometry from the renderer's report ----------
const stepRep = (id) => R.steps.find((s) => s.id === id);
const anchor = (s, side) => (side === 'top' ? [s.x + s.width / 2, s.y] : side === 'bottom' ? [s.x + s.width / 2, s.y + s.height] : side === 'left' ? [s.x, s.y + s.height / 2] : [s.x + s.width, s.y + s.height / 2]);
const inRect = (x, y, r) => x >= r.x && x <= r.x + r.width && y >= r.y && y <= r.y + r.height;
function distSeg(x, y, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy || 1, t = clamp(((x - a[0]) * dx + (y - a[1]) * dy) / l2, 0, 1);
  return Math.hypot(x - (a[0] + t * dx), y - (a[1] + t * dy));
}
function sideAt(s, x, y) {
  const dx = (x - (s.x + s.width / 2)) / s.width, dy = (y - (s.y + s.height / 2)) / s.height;
  return Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'bottom' : 'top');
}
function cellAt(x, y) {   // lane and row under a point; ri = rows.length means below the last row; gap = the row a new row would be inserted before
  const L = R.lanes, lane = clamp(Math.floor((x - L[0].x) / L[0].width), 0, L.length - 1), rows = R.rows; let ri = rows.length;
  for (let i = 0; i < rows.length; i++) if (y < rows[i].top + rows[i].height) { ri = i; break; }
  let gap = -1; for (let i = 0; i < rows.length; i++) if (Math.abs(y - rows[i].top) < 13) gap = i;
  return { lane, ri, gap };
}
const EPS = 1e-6, SNAP = 0.125, PADL = 17;   // widths and positions move in eighths of a lane; PADL is the gap between a box and its lane edge
const offOf = (s) => clamp(+s.offset || 0, 0, 1);
const spanOf = (s) => Math.max(1, Math.min(+s.span || 1, S.lanes.length - laneIdx(s.lane) - offOf(s)));   // width in lanes (may be fractional)
const startOf = (s) => laneIdx(s.lane) + offOf(s), endOf = (s) => startOf(s) + spanOf(s);
const cellRange = (start, end) => [Math.floor(start + EPS), Math.ceil(end - EPS) - 1];
function blocker(id, row, start, end) {   // the step that already sits in one of the lane cells the range start..end touches on this row
  const [a, b] = cellRange(start, end);
  return S.steps.find((q) => { if (q.id === id || q.row !== row) return false; const [c, d] = cellRange(startOf(q), endOf(q)); return c <= b && d >= a; });
}
let laneHot = -1;   // the lane whose heading the pointer is over: its buttons show
const laneButton = (i) => i === laneHot || (sel?.kind === 'lane' && laneIdx(sel.id) === i);
const grips = (s) => [{ side: 'l', x: s.x, y: s.y + s.height }, { side: 'r', x: s.x + s.width, y: s.y + s.height }];
function hit(x, y, scale) {
  const k = 1 / scale;
  for (const [i, l] of R.lanes.entries()) {   // only the buttons that are on screen
    if (!laneButton(i) && !laneButton(i + 1)) continue;
    if (laneButton(i) && Math.hypot(x - (l.x + l.width - 13), y - (R.top + 13)) < 11 * k) return { t: 'lanedel', id: l.id };
    if (Math.hypot(x - (l.x + l.width), y - (R.top + 26)) < 11 * k) return { t: 'laneadd', i };
  }
  if (sel?.kind === 'edge') {
    const e = R.edges.find((q) => q.index === sel.index);
    if (e) { const p0 = e.points[0], p1 = e.points[e.points.length - 1];
      if (Math.hypot(x - p0[0], y - p0[1]) < 11 * k) return { t: 'ehandle', index: sel.index, end: 'from' };
      if (Math.hypot(x - p1[0], y - p1[1]) < 11 * k) return { t: 'ehandle', index: sel.index, end: 'to' }; }
  }
  if (sel?.kind === 'step') {
    const s = stepRep(sel.id); if (s && Math.abs(x - s.x - s.width / 2) < s.width * .3 && Math.abs(y - s.y - s.height / 2) < s.height * .28) return { t: 'step', id: s.id };   // zoomed out, the handles would cover the whole step
    if (s) for (const g of grips(s)) if (Math.abs(x - g.x) < 9 * k && Math.abs(y - g.y) < 9 * k) return { t: 'rz', id: s.id, side: g.side };
    if (s) for (const sd of SIDES) { const [hx, hy] = anchor(s, sd); if (Math.hypot(x - hx, y - hy) < 11 * k) return { t: 'handle', id: s.id, side: sd }; }
  }
  for (const s of R.steps) if (inRect(x, y, s)) return { t: 'step', id: s.id };
  for (const d of R.descriptions) if (inRect(x, y, d)) return { t: 'desc', id: d.id };
  for (const c of R.cells || []) if (c.step && inRect(x, y, c)) return { t: 'cell', id: c.step, col: c.column };
  for (const c of R.cells || []) if (c.span && inRect(x, y, c)) return { t: 'span', col: c.column, from: c.span[0], to: c.span[1] };
  if (y > R.headerBottom && y < R.bodyBottom) {   // an empty box right of the lanes belongs to the first step on that row
    const ri = R.rows.find((q) => y >= q.top && y < q.top + q.height), owner = ri && S.steps.filter((q) => q.row === ri.row).sort((a, b) => laneIdx(a.lane) - laneIdx(b.lane))[0];
    const col = (R.columns || []).find((q) => x >= q.x && x < q.x + q.width);
    if (owner && col) return { t: 'cell', id: owner.id, col: col.id, empty: true };
    const right = R.columns?.length ? R.columns[0].x : R.viewBox[0];
    if (owner && x >= R.descriptionX - 10 && x < right) return { t: 'desc', id: owner.id, empty: true };
  }
  if (y >= R.top && y <= R.headerBottom) { const l = R.lanes.find((q) => x >= q.x && x < q.x + q.width); if (l) return { t: 'lhead', id: l.id }; }
  for (const e of R.edges) for (let i = 0; i < e.points.length - 1; i++) if (distSeg(x, y, e.points[i], e.points[i + 1]) < 7 * k) return { t: 'edge', index: e.index };
  return null;
}

// ---------- overlay ----------
const SVGNS = 'http://www.w3.org/2000/svg';
const ov = () => view.svg?.querySelector('#ed-ov');
function mk(tag, attrs) { const e = view.doc.createElementNS(SVGNS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); return e; }
function drawOverlay() {
  if (!view.svg || !R || tab !== 'flow') return;
  view.svg.querySelector('#ed-ov')?.remove(); badgeLayer(view.svg, fLinks, (id) => { const q = stepRep(id); return q && { x: q.x, y: q.y, width: q.width, height: q.height, slim: stepOf(id)?.shape === 'decision' }; }, flowFrame.editing ? notesNow() : null);   // a round mark on every step that leads to another tab
  if (!view.editing) return;
  const g = mk('g', { id: 'ed-ov', 'font-family': 'system-ui,sans-serif' }); view.svg.appendChild(g);
  const circle = (cx, cy, r, fill, stroke) => g.appendChild(mk('circle', { cx, cy, r, fill, stroke, 'stroke-width': 2 }));
  const txt = (x, y, t, size = 13) => { const e = mk('text', { x, y, 'text-anchor': 'middle', 'font-size': size, 'font-weight': 700, fill: '#1d2430', 'pointer-events': 'none' }); e.textContent = t; g.appendChild(e); };
  const frame = (s) => g.appendChild(mk('rect', { x: s.x - 4, y: s.y - 4, width: s.width + 8, height: s.height + 8, rx: 10, fill: 'none', stroke: ACCENT, 'stroke-width': 2.5, 'stroke-dasharray': '6 3' }));
  R.lanes.forEach((l, i) => {
    if (laneButton(i)) { circle(l.x + l.width - 13, R.top + 13, 9, '#fff', '#667085'); txt(l.x + l.width - 13, R.top + 18, '×'); }
    if (laneButton(i) || laneButton(i + 1)) { circle(l.x + l.width, R.top + 26, 9, '#fff', '#667085'); txt(l.x + l.width, R.top + 31, '+'); }
  });
  if (sel?.kind === 'lane') { const l = R.lanes.find((q) => q.id === sel.id); if (l) g.appendChild(mk('rect', { x: l.x, y: R.top, width: l.width, height: R.bodyBottom - R.top, fill: 'none', stroke: ACCENT, 'stroke-width': 3 })); }
  if (sel?.kind === 'step') {
    const s = stepRep(sel.id);
    if (s) { frame(s);
      for (const sd of SIDES) { const [hx, hy] = anchor(s, sd); circle(hx, hy, 6, ACCENT, '#fff'); }
      for (const gr of grips(s)) g.appendChild(mk('rect', { x: gr.x - 6, y: gr.y - 6, width: 12, height: 12, rx: 2, fill: '#fff', stroke: ACCENT, 'stroke-width': 2, cursor: 'ew-resize' })); }
    const d = R.descriptions.find((q) => q.id === sel.id);
    if (d) g.appendChild(mk('rect', { x: d.x - 4, y: d.y - 2, width: d.width + 8, height: d.height + 4, rx: 4, fill: ACCENT, 'fill-opacity': .08, stroke: ACCENT, 'stroke-width': 1.5 }));
  }
  if (sel?.kind === 'steps') for (const id of sel.ids) { const s = stepRep(id); if (s) frame(s); }
  if (sel?.kind === 'edge') {
    const e = R.edges.find((q) => q.index === sel.index);
    if (e) { g.appendChild(mk('polyline', { points: e.points.map((p) => p.join(',')).join(' '), fill: 'none', stroke: ACCENT, 'stroke-width': 5, 'stroke-opacity': .45, 'stroke-linejoin': 'round' }));
      for (const p of [e.points[0], e.points[e.points.length - 1]]) circle(p[0], p[1], 7, '#fff', ACCENT); }
  }
}
function ghost(markup) { const g = ov(); if (!g) return; g.querySelector('#ed-ghost')?.remove(); if (!markup) return; const w = mk('g', { id: 'ed-ghost', 'pointer-events': 'none' }); w.innerHTML = markup; g.appendChild(w); }
const ghostBox = (x, y, w, h) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${ACCENT}" fill-opacity=".15" stroke="${ACCENT}" stroke-dasharray="6 4"/>`;
const ghostLine = (x1, y1, x2, y2) => `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${ACCENT}" stroke-width="3" stroke-dasharray="6 4"/>`;

// ---------- interaction (attached once to every page the frame loads) ----------
let drag = null, lastDown = { key: '', t: 0 };
const flowScale = () => view.svg.getScreenCTM().a || 1;
const cancelDrag = () => { if (!drag) return false; drag = null; ghost(''); return true; };
function pickAt(ev) { const [x, y] = view.point(ev); return [x, y, hit(x, y, flowScale())]; }
function flowAttach(doc, editing) {
  doc.addEventListener('pointerdown', () => { commitField(); closeInline(true); closeMenus(); $('pv').contentWindow.focus(); }, true);   // a click on the drawing ends whatever was being typed elsewhere
  doc.addEventListener('keydown', onKey, true);
  const follow = frameLinks($('pv'), doc, editing, flowAd, (ev) => { if (!view.svg) return ''; const [, , h] = pickAt(ev); return h && ['step', 'handle', 'rz'].includes(h.t) ? h.id : ''; });
  if (!editing) return;
  doc.addEventListener('contextmenu', (ev) => { ev.preventDefault(); flowMenu(ev); });
  doc.addEventListener('pointerdown', (ev) => {
    if (!view.svg || drag) return;
    if (ev.button === 1) { ev.preventDefault(); flowFrame.pan(ev); return; }
    if (ev.button !== 0) return;
    const [x, y, h] = pickAt(ev), now = Date.now();
    ev.preventDefault(); if (h?.t === 'step' && goKey(ev) && follow(h.id, ev, true)) return;   // Cmd or Ctrl + click goes to the linked tab while editing
    const key = h ? h.t + ':' + (h.id ?? h.index ?? h.i ?? h.from) + (h.col ? ':' + h.col : '') : 'bg:' + Math.round(x / 8) + ':' + Math.round(y / 8);
    if ((!h || ['step', 'desc', 'cell', 'span', 'edge', 'lhead'].includes(h.t)) && lastDown.key === key && now - lastDown.t < 450 && !connectMode) { lastDown = { key: '', t: 0 }; h ? onDouble(h) : addAt(x, y); return; }
    lastDown = { key, t: now };
    if (!h) {
      if (ev.shiftKey) { drag = { kind: 'band', x0: x, y0: y, base: selSteps() }; return; }
      if (sel || connectFrom) { sel = null; connectFrom = null; drawOverlay(); panel(); buttons(); }
      flowFrame.pan(ev); return;
    }
    try { doc.documentElement.setPointerCapture(ev.pointerId); } catch (e) { /* synthetic events have no capture */ }
    if (h.t === 'lanedel') { delLane(h.id); return; }
    if (h.t === 'laneadd') { addLane(h.i); return; }
    if (h.t === 'ehandle') { drag = { kind: 'reend', index: h.index, end: h.end }; return; }
    if (h.t === 'rz') { const st = stepOf(h.id); drag = { kind: 'resize', id: h.id, side: h.side, start0: startOf(st), end0: endOf(st) }; return; }
    if (h.t === 'handle') { drag = { kind: 'connect', from: h.id, side: h.side }; return; }
    const pick = (s) => { sel = s; drawOverlay(); panel(); buttons(); };
    if (h.t === 'lhead') { pick({ kind: 'lane', id: h.id }); drag = { kind: 'lane', id: h.id, x0: x, moved: false }; return; }
    if (h.t === 'edge') { pick({ kind: 'edge', index: h.index }); return; }
    if (h.t === 'desc' || h.t === 'cell') { pick({ kind: 'step', id: h.id }); return; }
    if (h.t === 'span') { pick({ kind: 'step', id: h.from }); return; }
    if (connectMode) {
      if (!connectFrom) { connectFrom = h.id; pick({ kind: 'step', id: h.id }); say('Bấm bước đích'); } else { const a = connectFrom; connectFrom = null; addEdge(a, h.id); }
      return;
    }
    if (ev.shiftKey) { const ids = selSteps(); selectSteps(ids.includes(h.id) ? ids.filter((i) => i !== h.id) : [...ids, h.id]); return; }
    if (!(sel?.kind === 'steps' && sel.ids.includes(h.id)) && !(sel?.kind === 'step' && sel.id === h.id)) pick({ kind: 'step', id: h.id });
    drag = { kind: 'move', id: h.id, x0: x, y0: y, moved: false };
  });
  doc.addEventListener('pointermove', (ev) => {
    if (!view.svg) return; const [x, y] = view.point(ev);
    if (!drag) { hoverCursor(doc, x, y); return; }
    if (drag.kind === 'band') { ghost(ghostBox(Math.min(drag.x0, x), Math.min(drag.y0, y), Math.abs(x - drag.x0), Math.abs(y - drag.y0))); return; }
    if (drag.kind === 'resize') {
      const rg = resizeRange(drag, x, ev.shiftKey), rep0 = stepRep(drag.id), lw = R.lanes[0].width, x0 = R.lanes[0].x + rg.start * lw + PADL, x1 = R.lanes[0].x + rg.end * lw - PADL;
      ghost(ghostBox(x0, rep0.y - 6, x1 - x0, rep0.height + 12)); return;
    }
    if (drag.kind === 'move') {
      if (!drag.moved && Math.hypot(x - drag.x0, y - drag.y0) < 6) return;
      drag.moved = true;
      const c = cellAt(x, y), rows = R.rows, ms = stepOf(drag.id), need = Math.ceil(offOf(ms) + spanOf(ms) - EPS), first = Math.min(c.lane, R.lanes.length - need);
      const l0 = R.lanes[first], l1 = R.lanes[first + need - 1], insert = insertRow(c, ev);
      if (insert >= 0) { const yy = rows[insert].top; ghost(`<line x1="${R.lanes[0].x}" x2="${R.lanesRight}" y1="${yy}" y2="${yy}" stroke="${ACCENT}" stroke-width="4"/>` + ghostBox(l0.x, yy - 9, l1.x + l1.width - l0.x, 18)); return; }
      const top = c.ri < rows.length ? rows[c.ri].top : R.bodyBottom, hgt = c.ri < rows.length ? rows[c.ri].height : 90;
      ghost(ghostBox(l0.x, top, l1.x + l1.width - l0.x, hgt)); return;
    }
    if (drag.kind === 'lane') {
      if (!drag.moved && Math.abs(x - drag.x0) < 6) return;
      drag.moved = true; const l = R.lanes[cellAt(x, R.headerBottom + 1).lane]; ghost(ghostBox(l.x, R.top, l.width, R.bodyBottom - R.top)); return;
    }
    const over = R.steps.find((s) => inRect(x, y, s)), mark = over ? `<rect x="${over.x - 5}" y="${over.y - 5}" width="${over.width + 10}" height="${over.height + 10}" rx="10" fill="none" stroke="${ACCENT}" stroke-width="3"/>` : '';
    if (drag.kind === 'reend') { const e = R.edges.find((q) => q.index === drag.index), f = drag.end === 'from' ? e.points[e.points.length - 1] : e.points[0]; ghost(mark + ghostLine(f[0], f[1], x, y)); return; }
    const [ax, ay] = anchor(stepRep(drag.from), drag.side); ghost(mark + ghostLine(ax, ay, x, y));
  });
  doc.addEventListener('pointerup', (ev) => {
    if (!drag) return;
    const d = drag; drag = null; ghost(''); if (!view.svg) return;
    const [x, y, h] = pickAt(ev), target = h && (h.t === 'step' || h.t === 'handle') ? stepRep(h.id) : R.steps.find((s) => inRect(x, y, s));
    if (d.kind === 'band') {
      const b = { x: Math.min(d.x0, x), y: Math.min(d.y0, y), r: Math.max(d.x0, x), b: Math.max(d.y0, y) };
      selectSteps([...d.base, ...R.steps.filter((s) => s.x < b.r && s.x + s.width > b.x && s.y < b.b && s.y + s.height > b.y).map((s) => s.id)]);
    } else if (d.kind === 'move' && d.moved) dropStep(d, x, y, ev);
    else if (d.kind === 'connect') {
      if (target && target.id !== d.from) addEdge(d.from, target.id, d.side, sideAt(target, x, y));
      else if (!target && x > R.lanes[0].x && x < R.lanesRight && y > R.headerBottom) addAt(x, y, d.from);   // dropped on an empty cell: a new step there, already connected
      else say('Thả lên một bước khác để nối, hoặc lên ô trống để thêm bước mới');
    } else if (d.kind === 'reend') {
      const e = S.edges[d.index], other = d.end === 'from' ? e.to : e.from;
      if (!target) { say('Thả lên một bước để đổi chỗ nối'); return; }
      if (target.id === other) { say('Không nối một bước với chính nó', true); return; }
      if (S.edges.some((q, k) => k !== d.index && q.from === (d.end === 'from' ? target.id : e.from) && q.to === (d.end === 'to' ? target.id : e.to))) { say('Mũi tên này đã có', true); return; }
      const sd = sideAt(target, x, y);
      mutate(() => { const q = S.edges[d.index]; q[d.end] = target.id; q[d.end + 'Side'] = sd; }, () => { const q = S.edges[d.index]; q[d.end] = target.id; delete q.fromSide; delete q.toSide; });
    } else if (d.kind === 'lane') {
      if (!d.moved) return; const to = cellAt(x, R.headerBottom + 1).lane, from = laneIdx(d.id);
      if (from !== to) mutate(() => { const [l] = S.lanes.splice(from, 1); S.lanes.splice(to, 0, l); });
    } else if (d.kind === 'resize') {
      const rg = resizeRange(d, x, ev.shiftKey), st = stepOf(d.id);
      if (Math.abs(rg.start - d.start0) < EPS && Math.abs(rg.end - d.end0) < EPS) return;
      const b = blocker(d.id, st.row, rg.start, rg.end); if (b) { say('Ô bên cạnh đã có bước "' + b.label + '", không kéo rộng được', true); return; }
      mutate(() => { const t = stepOf(d.id), l0 = Math.floor(rg.start + EPS), off = Math.round((rg.start - l0) * 1000) / 1000, sp = Math.round((rg.end - rg.start) * 1000) / 1000;
        t.lane = S.lanes[l0].id; if (off > 0) t.offset = off; else delete t.offset; if (sp > 1) t.span = sp; else delete t.span; });
    }
  });
}
function hoverCursor(doc, x, y) {
  const hot = y >= R.top - 6 && y <= R.headerBottom + 6 ? R.lanes.findIndex((l, i) => x >= l.x && x < l.x + l.width + (i === R.lanes.length - 1 ? 12 : 0)) : -1; if (hot !== laneHot) { laneHot = hot; drawOverlay(); }
  const h = hit(x, y, flowScale()), c = !h ? 'default' : h.t === 'rz' ? 'ew-resize' : h.t === 'handle' || h.t === 'ehandle' ? 'crosshair' : h.t === 'step' ? (connectMode ? 'crosshair' : 'move') : h.t === 'desc' || h.t === 'cell' || h.t === 'span' ? 'text' : 'pointer';
  if (doc.documentElement.style.cursor !== c) doc.documentElement.style.cursor = c;
}
const insertRow = (c, ev) => (c.gap >= 0 ? c.gap : ev.shiftKey && c.ri < R.rows.length ? c.ri : -1);   // near a row border (or with Shift) a new row is opened there
function dropStep(d, x, y, ev) {
  if (sel?.kind === 'steps' && sel.ids.includes(d.id)) { moveGroup(d, x, y); return; }
  const s0 = stepOf(d.id), need = Math.ceil(offOf(s0) + spanOf(s0) - EPS), c = cellAt(x, y), li = Math.min(c.lane, S.lanes.length - need), lane = R.lanes[li].id, rows = R.rows, ins = insertRow(c, ev);
  if (ins >= 0) {   // open a new row; a step that already sits alone on the row next to that border stays where it is
    const row = rows[ins].row, alone = S.steps.filter((q) => q.row === s0.row).length === 1;
    if (alone && lane === s0.lane && (row === s0.row || row === s0.row + 1)) return;
    mutate(() => { S.steps.forEach((q) => { if (q.row >= row) q.row += 1; }); const s = stepOf(d.id); s.lane = lane; s.row = row; }); return;
  }
  const row = c.ri >= rows.length ? maxRow() + 1 : rows[c.ri].row; if (lane === s0.lane && row === s0.row) return;
  const other = blocker(d.id, row, li + offOf(s0), li + offOf(s0) + spanOf(s0)), plain = (q) => spanOf(q) === 1 && !offOf(q);
  if (other && !(plain(other) && plain(s0))) { say('Ô đích đã có bước "' + other.label + '", không dời được', true); return; }
  mutate(() => { const s = stepOf(d.id); if (other) { const o = stepOf(other.id); o.lane = s.lane; o.row = s.row; } s.lane = lane; s.row = row; });
}
function resizeRange(d, x, whole) {   // the edge under the pointer follows it in eighths of a lane (whole lanes with Shift); a step is never narrower than one lane
  const n = S.lanes.length, lw = R.lanes[0].width, u = (px) => (px - R.lanes[0].x) / lw, round = (v) => (whole ? Math.round(v) : Math.round(v / SNAP) * SNAP);
  if (d.side === 'r') return { start: d.start0, end: Math.min(n, Math.max(d.start0 + 1, round(u(x + PADL)))) };
  return { start: Math.max(0, Math.min(d.end0 - 1, round(u(x - PADL)))), end: d.end0 };
}
function onKey(ev) {
  if (tab !== 'flow' || typing()) return;
  if (commonKeys(ev)) return;
  if (mode !== 'edit') return;
  const mod = ev.ctrlKey || ev.metaKey, key = ev.key.toLowerCase(), arrows = { arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, -1], arrowdown: [0, 1] };
  const take = () => ev.preventDefault();
  if (ev.key === 'Escape') { if (cancelDrag()) take(); else if (connectMode || connectFrom || sel) { take(); connectMode = false; connectFrom = null; sel = null; drawOverlay(); panel(); buttons(); } }
  else if ((ev.key === 'Delete' || ev.key === 'Backspace') && sel) { take(); delSel(); }
  else if (mod && key === 'a') { take(); selectSteps(S.steps.map((s) => s.id)); }
  else if (mod && key === 'c') { take(); copySteps(); }
  else if (mod && key === 'x') { take(); if (copySteps()) delSel(); }
  else if (mod && key === 'v') { take(); pasteSteps(); }
  else if (mod && key === 'd') { take(); const keep = sClip; if (copySteps()) pasteSteps(); sClip = keep; }
  else if (mod || ev.altKey && !arrows[key]) return;
  else if (arrows[key] && selSteps().length) { take(); ev.altKey ? nudgeSteps(...arrows[key]) : walkSteps(...arrows[key]); }
  else if (ev.key === 'Tab' && sel?.kind === 'step') { take(); addStep('step'); }
  else if ((ev.key === 'Enter' || ev.key === 'F2') && sel) { take(); if (sel.kind === 'step') onDouble({ t: 'step', id: sel.id }); else if (sel.kind === 'edge') onDouble({ t: 'edge', index: sel.index }); else if (sel.kind === 'lane') onDouble({ t: 'lhead', id: sel.id }); }
}
document.addEventListener('keydown', onKey);
function walkSteps(dx, dy) {   // arrow keys go to the nearest step in that direction
  const s = stepRep(selSteps()[0]), cx = s.x + s.width / 2, cy = s.y + s.height / 2; let best = null, bd = Infinity;
  for (const q of R.steps) { const ax = q.x + q.width / 2 - cx, ay = q.y + q.height / 2 - cy, along = ax * dx + ay * dy, side = Math.abs(ax * dy) + Math.abs(ay * dx); if (q.id === s.id || along < 8) continue; const d = along + side * 2; if (d < bd) { bd = d; best = q; } }
  if (best) selectSteps([best.id]);
}
function nudgeSteps(dx, dy) {   // Alt + arrow moves the selected steps by one lane or one row
  const ids = selSteps(), s = stepOf(ids[0]), li = laneIdx(s.lane) + dx, row = s.row + dy; if (li < 0 || li >= S.lanes.length || row < 1) return;
  if (ids.length > 1) { moveBy(ids, dx, dy); return; }
  const o = blocker(s.id, row, li + offOf(s), li + offOf(s) + spanOf(s)); if (o) { say('Ô bên đó đã có bước "' + o.label + '"', true); return; }
  if (li + offOf(s) + spanOf(s) > S.lanes.length + EPS) return;
  mutate(() => { const t = stepOf(s.id); t.lane = S.lanes[li].id; t.row = row; });
}
function flowMenu(ev) {
  if (!view.svg || mode !== 'edit') return; const [x, y, h] = pickAt(ev), f = $('pv').getBoundingClientRect(), at = [f.left + ev.clientX, f.top + ev.clientY];
  const pick = (s) => { sel = s; drawOverlay(); panel(); buttons(); };
  if (h && ['step', 'desc', 'cell', 'handle', 'rz'].includes(h.t)) {
    if (!selSteps().includes(h.id)) pick({ kind: 'step', id: h.id }); const many = selSteps().length > 1;
    popAt(...at, [...(many ? [] : [['Sửa chữ', () => onDouble({ t: 'step', id: h.id })], ['Sửa mô tả', () => editDesc(h.id)], '-', ['Thêm bước sau', () => addStep('step')], ['Thêm quyết định sau', () => addStep('decision')], '-', ...STEP_SHAPES.map(([v, t]) => [t, () => mutate(() => { stepOf(h.id).shape = v; }), { on: stepOf(h.id).shape === v }]), '-', ...linkMenu(flowAd, h.id), '-']), ['Sao chép', copySteps], ['Nhân đôi', () => { copySteps(); pasteSteps(); }], ['Xóa', delSel, { danger: true }]]);
  } else if (h?.t === 'edge' || h?.t === 'ehandle') { pick({ kind: 'edge', index: h.index }); popAt(...at, [['Sửa nhãn', () => onDouble({ t: 'edge', index: h.index })], ['Đảo chiều', () => flipEdge(h.index)], ...EDGE_VARIANTS.map(([v, t]) => ['Nét: ' + t, () => mutate(() => { const q = S.edges[h.index]; if (v) q.variant = v; else delete q.variant; }), { on: (S.edges[h.index].variant || '') === v }]), '-', ['Xóa', delSel, { danger: true }]]); }
  else if (h && ['lhead', 'laneadd', 'lanedel'].includes(h.t)) { const id = h.id || S.lanes[h.i].id, i = laneIdx(id); pick({ kind: 'lane', id }); popAt(...at, [['Đổi tên làn', () => onDouble({ t: 'lhead', id })], ['Thêm làn bên trái', () => addLane(i - 1)], ['Thêm làn bên phải', () => addLane(i)], '-', ['Xóa làn', () => delLane(id), { danger: true }]]); }
  else popAt(...at, [['Thêm bước ở đây', () => addAt(x, y)], ['Dán', pasteSteps, { off: !sClip }], ['Chọn tất cả', () => selectSteps(S.steps.map((s) => s.id))], '-', ['Vừa khung', zoomFit], ['Cỡ 100%', () => zoomTo(1)]]);
}

// ---------- model operations ----------
function onDouble(h) {
  if (h.t === 'desc') { sel = { kind: 'step', id: h.id }; drawOverlay(); panel(); editDesc(h.id); }
  else if (h.t === 'cell') { sel = { kind: 'step', id: h.id }; drawOverlay(); panel(); editDesc(h.id, h.col); }
  else if (h.t === 'span') editDesc(h.from, h.col, h.to);
  else if (h.t === 'step') { const s = stepOf(h.id), r = stepRep(h.id); if (s && r) inlineEdit(view.toClient(r), s.label, { minWidth: 150, minHeight: 44 }, (v, after) => { if (v !== null && v.trim() && v !== s.label) mutate(() => { stepOf(h.id).label = v.trim(); }); if (after === 'tab') addStep('step'); }); }
  else if (h.t === 'edge') {
    const e = S.edges[h.index], p = R.edges.find((q) => q.index === h.index)?.points; if (!e || !p) return; const i = Math.max(0, Math.floor((p.length - 1) / 2)), a = p[i], b = p[i + 1] || a;
    inlineEdit(view.toClient({ x: (a[0] + b[0]) / 2 - 60, y: (a[1] + b[1]) / 2 - 14, width: 120, height: 28 }), e.label || '', { minWidth: 130, placeholder: 'Nhãn mũi tên' }, (v) => { if (v === null || v.trim() === (e.label || '')) return; mutate(() => { const q = S.edges[h.index]; if (v.trim()) q.label = v.trim(); else delete q.label; }); });
  } else if (h.t === 'lhead') { const l = S.lanes.find((q) => q.id === h.id), r = R.lanes.find((q) => q.id === h.id); if (l && r) inlineEdit(view.toClient({ x: r.x + 4, y: R.top + 3, width: r.width - 8, height: R.headerBottom - R.top - 6 }), l.label, { minWidth: 140 }, (v) => { if (v !== null && v.trim() && v !== l.label) mutate(() => { S.lanes.find((q) => q.id === h.id).label = v.trim(); }); }); }
}
function rowBox(s, col) {   // an empty description or extra-column box is not in the report: take the column's width and the step's row
  const c = col ? (R.columns || []).find((q) => q.id === col) : { x: R.descriptionX, width: (R.columns?.length ? R.columns[0].x : R.viewBox[0]) - R.descriptionX }, r = R.rows.find((q) => q.row === s.row); if (!c || !r) return null;
  return { x: c.x + 6, y: r.top + 8, width: c.width - 12, height: Math.max(24, r.height - 16) };
}
function editDesc(id, col, spanTo) {   // col given: edit that extra-column box of the step (or the merged box id..spanTo); otherwise the description
  const s = stepOf(id); if (!s) return;
  const rect = (spanTo ? (R.cells || []).find((q) => q.span?.[0] === id && q.span[1] === spanTo && q.column === col) : col ? (R.cells || []).find((q) => q.step === id && q.column === col) : R.descriptions.find((q) => q.id === id)) || rowBox(s, col); if (!rect) return;
  const spanNow = () => S.layout?.columns?.find((c) => c.id === col)?.spans?.find((q) => q.from === id && q.to === spanTo);
  const old = (spanTo ? spanNow()?.text : col ? s.cells?.[col] : s.description) || '';
  inlineEdit(view.toClient(rect), old, { lines: true, align: 'left', minWidth: 260, minHeight: 110, caret: 'end' }, (v) => {
    if (v === null || v === old) return;
    mutate(() => {
      if (spanTo) { const c = S.layout.columns.find((q) => q.id === col); if (v.trim()) spanNow().text = v; else { c.spans = c.spans.filter((q) => !(q.from === id && q.to === spanTo)); if (!c.spans.length) delete c.spans; } return; }
      const t = stepOf(id); if (!col) { t.description = v; return; }
      t.cells ||= {}; if (v.trim()) t.cells[col] = v; else delete t.cells[col]; if (!Object.keys(t.cells).length) delete t.cells;
    });
  });
}
const newStep = (shape) => ({ id: nid(), shape, type: shape === 'decision' ? 'security' : 'backend', label: shape === 'decision' ? 'Điều kiện?' : shape === 'terminator' ? 'Kết thúc' : 'Bước mới', description: '' });
function focusStep(id) { sel = { kind: 'step', id }; drawOverlay(); panel(); buttons(); setTimeout(() => { if (tab === 'flow' && sel?.id === id && stepRep(id) && view.svg) onDouble({ t: 'step', id }); }, 30); }
function addStep(shape) {
  if (!S.lanes.length) { say('Thêm làn trước', true); return; }
  const from = sel?.kind === 'step' ? stepOf(sel.id) : null, n = newStep(shape);
  if (mutate(() => {
    n.lane = from?.lane || (sel?.kind === 'lane' ? sel.id : S.lanes[0].id);
    if (from) { n.row = from.row + 1; if (S.steps.some((s) => s.row === n.row)) S.steps.forEach((s) => { if (s.row >= n.row) s.row += 1; }); } else n.row = maxRow() + 1;
    S.steps.push({ ...n });
    if (from && $('autoLink').checked) S.edges.push({ from: from.id, to: n.id });
  })) focusStep(n.id);
}
function addAt(x, y, fromId) {   // a new step in the empty cell under the pointer
  if (x < R.lanes[0].x || x > R.lanesRight || y < R.headerBottom) return;
  const c = cellAt(x, y), row = c.ri < R.rows.length ? R.rows[c.ri].row : maxRow() + 1, o = blocker('', row, c.lane, c.lane + 1), n = newStep('step');
  if (o) { say('Ô này đã có bước "' + o.label + '"', true); return; }
  n.lane = S.lanes[c.lane].id; n.row = row;
  if (mutate(() => { S.steps.push({ ...n }); if (fromId) S.edges.push({ from: fromId, to: n.id }); })) focusStep(n.id);
}
function addLane(after) {
  if (S.lanes.length >= 12) { say('Một lưu đồ có tối đa 12 làn', true); return; }
  let n = S.lanes.length + 1, id = 'l' + n; while (S.lanes.some((l) => l.id === id)) id = 'l' + (++n);
  if (mutate(() => { S.lanes.splice(typeof after === 'number' ? after + 1 : S.lanes.length, 0, { id, label: 'Bộ phận mới' }); })) {
    sel = { kind: 'lane', id }; drawOverlay(); panel(); buttons(); setTimeout(() => { if (tab === 'flow' && view.svg) onDouble({ t: 'lhead', id }); }, 30);
    if (S.lanes.length > 8) say('Lưu đồ có ' + S.lanes.length + ' làn. App vẫn vẽ và xuất được, nhưng lệnh archify finalize chỉ nhận tối đa 8 làn.', true);
  }
}
function delLane(id) {
  const n = S.steps.filter((s) => s.lane === id).length;
  if (S.lanes.length <= 2) { say('Lưu đồ cần ít nhất hai làn', true); return; }
  if (n && n >= S.steps.length) { say('Lưu đồ cần ít nhất một bước, mà mọi bước đang nằm ở làn này', true); return; }
  const name = S.lanes[laneIdx(id)].label; sel = null;
  mutate(() => { dropSteps(S.steps.filter((s) => s.lane === id).map((s) => s.id)); S.lanes = S.lanes.filter((l) => l.id !== id); });
  drawOverlay(); panel(); buttons(); say('Đã xóa làn "' + name + '"' + (n ? ' và ' + n + ' bước trong đó' : ''), false, ['Hoàn tác', doUndo]);
}
const dropSteps = (ids) => Core.removeSteps(S, ids);   // together with everything that names them
function delSel() {
  if (!sel || mode !== 'edit') return;
  const k = sel; if (k.kind === 'lane') { delLane(k.id); return; }
  if (k.kind !== 'edge' && selSteps().length >= S.steps.length) { say('Lưu đồ cần ít nhất một bước', true); return; }
  const n = k.kind === 'steps' ? k.ids.length : 1; sel = null; mutate(() => { if (k.kind === 'edge') S.edges.splice(k.index, 1); else dropSteps(k.kind === 'steps' ? k.ids : [k.id]); });
  drawOverlay(); panel(); buttons(); if (n > 1) say('Đã xóa ' + n + ' bước', false, ['Hoàn tác', doUndo]);
}
function addEdge(a, b, fromSide, toSide) {
  if (a === b) return;
  if (S.edges.some((e) => e.from === a && e.to === b)) { say('Mũi tên này đã có', true); return; }
  const idx = S.edges.length, plain = () => { S.edges.push({ from: a, to: b }); };
  const sided = () => { const e = { from: a, to: b }; if (fromSide) e.fromSide = fromSide; if (toSide) e.toSide = toSide; S.edges.push(e); };
  if (mutate(sided, plain)) { sel = { kind: 'edge', index: idx }; drawOverlay(); panel(); buttons(); }
}
const flipEdge = (i) => mutate(() => { const q = S.edges[i]; [q.from, q.to] = [q.to, q.from]; [q.fromSide, q.toSide] = [q.toSide, q.fromSide]; for (const k of ['fromSide', 'toSide']) if (!q[k]) delete q[k]; });
function renumber() {   // only the "1. " the editor writes is replaced; a number that belongs to the label (131, 5S, 30 ngày) stays
  mutate(() => { Core.inOrder(S).forEach((s, i) => { s.label = (i + 1) + '. ' + Core.bareLabel(s.label); }); });
}

// ---------- link between a step and the tables it uses ----------
// The ids live in the step (steps[].tables) and name tables of the ERD tabs of the same project.
const liveData = (sh) => (P && P.sheets[P.active] === sh && badTab !== sh ? kindOf(sh.kind).data() : sh.data);
function tableList() {   // [{id, label, tabs:[title], i}] from every ERD tab; an id used in two tabs is listed once
  const outList = []; if (!P) return outList;
  P.sheets.forEach((sh, i) => { if (sh.kind !== 'erd') return; for (const t of liveData(sh).entities || []) { const o = outList.find((q) => q.id === t.id); if (o) o.tabs.push(sh.title); else outList.push({ id: t.id, label: t.label || t.id, tabs: [sh.title], i }); } });
  return outList;
}
/* {step id: [links]} of a flow. A step that reads or writes tables also leads to the tab that holds them, with those tables marked. */
function flowLinks(d) {
  const map = Core.linkMap(d), steps = (d.steps || []).filter((s) => s.tables?.length); if (!steps.length) return map; const known = tableList();
  for (const s of steps) {
    const by = new Map(); for (const id of s.tables) { const t = known.find((q) => q.id === id); if (t) by.set(t.tabs[0], [...(by.get(t.tabs[0]) || []), id]); }
    for (const [to, at] of by) { const own = (map[s.id] ||= []).find((q) => sameTitle(q.to, to)); if (own) { if (!own.at.length) own.at = at; } else map[s.id].push({ to, how: '', at, auto: true }); }
  } return map;
}
const flowAd = { own: (id) => S.links?.[id], map: () => fLinks, set: (id, v) => mutate(() => Core.setLinks(S, id, v)), name: (id) => stepOf(id)?.label || '' };
function tablesField(s) {
  const known = tableList(), mine = s.tables || [], many = new Set(known.flatMap((t) => t.tabs)).size > 1, box = 'display:flex;gap:6px;align-items:center;font-weight:400';
  if (!known.length && !mine.length) return '';
  const rows = known.map((t) => `<label style="${box}"><input type="checkbox" data-tbl="${esc(t.id)}"${mine.includes(t.id) ? ' checked' : ''}> ${esc(t.label)}${many ? ` <small>(${esc(t.tabs.join(', '))})</small>` : ''}</label>`);
  const lost = mine.filter((id) => !known.some((t) => t.id === id)).map((id) => `<label class="err" style="${box}"><input type="checkbox" data-tbl="${esc(id)}" checked> ${esc(id)}: không còn trong các tab bảng CSDL (bỏ chọn để gỡ)</label>`);
  const jumps = known.filter((t) => mine.includes(t.id)).map((t) => `<a href="#" data-goto="${esc(t.id)}">Mở bảng ${esc(t.label)} →</a>`);
  return `<details class="sec"${mine.length ? ' open' : ''}><summary>Bảng CSDL bước này đọc hoặc ghi${mine.length ? ' (' + mine.length + ')' : ''}</summary>${rows.join('')}${lost.join('')}${jumps.length ? `<div class="hint">${jumps.join('<br>')}</div>` : ''}</details>`;
}
function bindTables(p, stepId) {
  p.querySelectorAll('[data-tbl]').forEach((el) => el.addEventListener('change', () => {
    const list = [...p.querySelectorAll('[data-tbl]')].filter((x) => x.checked).map((x) => x.dataset.tbl);
    mutate(() => { const t = stepOf(stepId); if (list.length) t.tables = list; else delete t.tables; });
  }));
  p.querySelectorAll('[data-goto]').forEach((a) => a.addEventListener('click', (ev) => { ev.preventDefault(); gotoTable(a.dataset.goto); }));
}
function gotoTable(id) {
  const t = tableList().find((q) => q.id === id); if (!t) { say('Không còn bảng này trong các tab bảng CSDL', true); return; }
  jumpTo(t.tabs[0], [id]);
}
function gotoStep(id, i) { jumpTo(P.sheets[i ?? P.active].title, [id]); }

// ---------- several steps at once ----------
const selSteps = () => (sel?.kind === 'step' ? [sel.id] : sel?.kind === 'steps' ? sel.ids : []);
function selectSteps(ids) {
  ids = [...new Set(ids)].filter((id) => stepOf(id));
  sel = !ids.length ? null : ids.length === 1 ? { kind: 'step', id: ids[0] } : { kind: 'steps', ids };
  drawOverlay(); panel(); buttons();
}
let sClip = null;   // {steps, edges, lanes}: copied steps carry their lanes, so they can be pasted into another flow
function copySteps() {
  const ids = selSteps(), set = new Set(ids); if (!ids.length) { say('Chưa chọn bước nào để sao chép', true); return false; }
  const steps = clone(S.steps.filter((s) => set.has(s.id))), used = new Set(steps.map((s) => s.lane));
  sClip = { steps, edges: clone(S.edges.filter((e) => set.has(e.from) && set.has(e.to))), lanes: clone(S.lanes.filter((l) => used.has(l.id))) };
  say('Đã sao chép ' + ids.length + ' bước'); return true;
}
function pasteSteps() {
  if (!sClip) { say('Chưa sao chép bước nào', true); return; }
  const map = {}, lanes = {}, extra = []; for (const s of sClip.steps) map[s.id] = nid();
  for (const l of sClip.lanes || []) {   // reuse the lane with the same id and name, else the same name, else bring the lane along
    const have = S.lanes.find((q) => q.id === l.id && q.label === l.label) || S.lanes.find((q) => plainText(q.label) === plainText(l.label)); if (have) { lanes[l.id] = have.id; continue; }
    let id = l.id, n = 2; while (S.lanes.some((q) => q.id === id) || extra.some((q) => q.id === id)) id = l.id + '_' + n++; extra.push({ ...l, id }); lanes[l.id] = id;
  }
  const first = Math.min(...sClip.steps.map((s) => s.row)), last = maxRow(), cols = new Set((S.layout?.columns || []).map((c) => c.id));
  const made = clone(sClip.steps).map((s) => { const n = { ...s, id: map[s.id], lane: lanes[s.lane] || s.lane, row: last + 1 + (s.row - first) }; if (n.cells) { for (const k of Object.keys(n.cells)) if (!cols.has(k)) delete n.cells[k]; if (!Object.keys(n.cells).length) delete n.cells; } return n; });
  if (mutate(() => { S.lanes.push(...extra); S.steps.push(...made); for (const e of clone(sClip.edges)) S.edges.push({ ...e, from: map[e.from], to: map[e.to] }); })) {
    selectSteps(made.map((s) => s.id)); say('Đã dán ' + made.length + ' bước ở cuối quy trình, kéo về chỗ cần');
  }
}
function mergeCells(colId) {   // one box of the extra column over the rows of every selected step
  const list = selSteps().map(stepOf).filter(Boolean).sort((a, b) => a.row - b.row), top = list[0], bot = list[list.length - 1];
  if (!top || top.row === bot.row) { say('Chọn các bước ở ít nhất hai hàng khác nhau', true); return; }
  const a = rowBox(top, colId), b = rowBox(bot, colId); if (!a || !b) return;
  const under = S.steps.filter((q) => q.row >= top.row && q.row <= bot.row && q.cells?.[colId]).sort((x, y) => x.row - y.row);   // steps in between are covered too, chosen or not: their words are offered with the rest
  inlineEdit(view.toClient({ x: a.x, y: a.y, width: a.width, height: b.y + b.height - a.y }), [...new Set(under.map((q) => q.cells[colId]))].join('; '), { lines: true, align: 'left', minWidth: 220, minHeight: 90, placeholder: 'Nội dung chung cho các bước đang chọn' }, (text) => {
    if (!text || !text.trim()) return;
    mutate(() => {
      const col = S.layout.columns.find((c) => c.id === colId); col.spans ||= [];
      for (const q of S.steps) if (q.row >= top.row && q.row <= bot.row && q.cells?.[colId] !== undefined) { delete q.cells[colId]; if (!Object.keys(q.cells).length) delete q.cells; }
      col.spans.push({ from: top.id, to: bot.id, text: text.trim() });
    });
    if (under.some((q) => !list.includes(q))) say('Ô gộp phủ cả các bước nằm giữa. Nội dung cũ của chúng được thay bằng nội dung chung; bấm Hoàn tác để lấy lại.');
  });
}
function moveGroup(d, x, y) {   // the whole selection moves by the same lanes and rows as the step that was dragged
  const c = cellAt(x, y), prim = stepOf(d.id); moveBy(sel.ids, c.lane - laneIdx(prim.lane), (c.ri < R.rows.length ? R.rows[c.ri].row : maxRow() + 1) - prim.row);
}
function moveBy(ids, dl, dr) {
  if (!dl && !dr) return;
  const set = new Set(ids), rest = S.steps.filter((s) => !set.has(s.id)), moves = [];
  for (const id of ids) {
    const s = stepOf(id), li = laneIdx(s.lane) + dl, row = s.row + dr, a = li + offOf(s), b = a + spanOf(s);
    if (li < 0 || b > S.lanes.length + EPS || row < 1) { say('Nhóm bước ra ngoài khuôn làn hoặc hàng, không dời được', true); return; }
    const [c0, c1] = cellRange(a, b); if (rest.some((q) => { const [e0, e1] = cellRange(startOf(q), endOf(q)); return q.row === row && e0 <= c1 && e1 >= c0; })) { say('Ô đích đã có bước khác, không dời được', true); return; }
    moves.push([id, S.lanes[li].id, row]);
  }
  mutate(() => { for (const [id, lane, row] of moves) { const s = stepOf(id); s.lane = lane; s.row = row; } });
}

// ---------- side panel ----------
function bindFields(p, find, after) {   // find() returns the object the panel was opened for, whatever is selected by the time the field is saved
  p.querySelectorAll('[data-f]').forEach((el) => el.addEventListener('change', () => {
    const f = el.dataset.f, v = el.value, t0 = find(); if (!t0 || String(t0[f] ?? '') === v) return;
    mutate(() => { const t = find(); if (v === '') delete t[f]; else t[f] = v; }); if (after) after();
  }));
}
const swatches = (list, cur, attr) => `<div class="swrow">${list.map(([v, t, c]) => `<button class="sw${cur === v ? ' on' : ''}" ${attr}="${esc(v)}" style="background:${c}" title="${esc(t)}" aria-label="${esc(t)}"></button>`).join('')}</div>`;
const FLOW_HINT = `<details class="sec"><summary>Thao tác nhanh</summary><div class="hint"><b>Nhấp đúp</b> vào bước, mô tả, tên làn, mũi tên để sửa chữ ngay tại chỗ; nhấp đúp ô trống để thêm bước. <b>Kéo</b> bước sang ô khác; thả gần đường kẻ giữa hai hàng để chèn hàng mới. <b>Kéo chấm xanh</b> quanh bước để nối, thả vào ô trống thì tạo bước mới. <b>Kéo ô vuông</b> ở góc dưới để giãn bước cho nhiều bộ phận (Shift: cả làn). <b>Tab</b> thêm bước tiếp theo, <b>Enter</b> sửa chữ, phím mũi tên chuyển bước, <b>Alt + mũi tên</b> dời bước. <b>Shift + kéo</b> trên nền để quét chọn nhiều bước. <b>Bấm chuột phải</b> để xem các lệnh.</div></details>`;
function panel() { if (tab === 'flow') paintSide(panel0); }
function panel0() {
  const p = $('side');
  if (mode === 'view') { p.innerHTML = `<h3>${esc(S.meta?.title || 'Quy trình')}</h3><div class="hint">Đang xem trang hoàn chỉnh của archify, có sẵn thu phóng, tìm, lọc và xuất ảnh. Bấm bước có dấu tròn màu để mở sơ đồ liên kết. Chọn <b>Sửa</b> trên thanh công cụ để quay lại chỉnh sửa.</div>`; return; }
  if (sel?.kind === 'steps') {
    const names = sel.ids.map((id) => stepOf(id)?.label).filter(Boolean);
    p.innerHTML = `<h3>Đã chọn ${sel.ids.length} bước</h3><div class="hint">${names.map(esc).join('; ')}</div>
      <label>Màu cho các bước này</label>${swatches(TONES, '', 'data-tone')}
      <div class="row"><button id="sCopy">Sao chép</button><button id="sDup">Nhân đôi</button><button id="sDel" class="dangerb">Xóa các bước</button></div>
      ${(S.layout?.columns || []).map((c) => `<div class="row"><button data-merge="${esc(c.id)}" title="Một ô duy nhất của cột này phủ từ bước trên cùng đến bước dưới cùng đang chọn">Gộp ô cột "${esc(c.title)}"</button></div>`).join('')}
      <div class="hint">Kéo một bước trong nhóm để dời cả nhóm (các ô đích phải trống). Bản sao nằm ở cuối quy trình, kèm các mũi tên giữa các bước được chọn.</div>`;
    const ids = [...sel.ids]; p.querySelectorAll('[data-tone]').forEach((b) => { b.onclick = () => mutate(() => { for (const id of ids) stepOf(id).type = b.dataset.tone; }); });
    p.querySelectorAll('[data-merge]').forEach((b) => { b.onclick = () => mergeCells(b.dataset.merge); });
    $('sCopy').onclick = copySteps; $('sDup').onclick = () => { copySteps(); pasteSteps(); }; $('sDel').onclick = delSel;
  } else if (sel?.kind === 'step') {
    const id = sel.id, s = stepOf(id); if (!s) { sel = null; return panel0(); }
    p.innerHTML = `<h3>Bước</h3>
      <label>Nhãn (ví dụ "3. Kiểm tra tồn")</label><textarea data-f="label" class="short">${esc(s.label)}</textarea>
      <label>Mô tả chi tiết</label><textarea data-f="description">${esc(s.description || '')}</textarea>
      ${(S.layout?.columns || []).map((c) => `<label>${esc(c.title)} (cột phụ)</label><input data-cell="${esc(c.id)}" value="${esc(s.cells?.[c.id] || '')}">`).join('')}
      ${linkField(flowAd, id)}
      <label>Hình dạng</label><select data-f="shape">${optList(STEP_SHAPES, s.shape)}</select>
      <label>Màu</label>${swatches(TONES, s.type, 'data-tone')}
      <label>Làn</label><select id="sLane">${S.lanes.map((l) => `<option value="${esc(l.id)}"${s.lane === l.id ? ' selected' : ''}>${esc(l.label)}</option>`).join('')}</select>
      <div class="row2"><div><label title="Nhiều bộ phận cùng làm; có thể lẻ như 1.5">Độ rộng (số làn)</label><input id="sSpan" type="number" min="1" max="${S.lanes.length}" step="0.125" value="${spanOf(s)}"></div><div><label title="Từ 0 đến 1 làn">Dịch sang phải</label><input id="sOff" type="number" min="0" max="1" step="0.125" value="${offOf(s)}" title="Từ 0 đến 1 làn"></div></div>
      ${tablesField(s)}
      <label>Hệ thống hoặc chứng từ</label><input data-f="system" value="${esc(s.system || '')}">
      <label>Ghi chú nhỏ phía trên</label><input data-f="tag" value="${esc(s.tag || '')}">
      <div class="row"><button id="pDup">Nhân đôi</button><button id="pDel" class="dangerb">Xóa bước</button></div>${FLOW_HINT}`;
    bindFields(p, () => stepOf(id));
    p.querySelectorAll('[data-tone]').forEach((b) => { b.onclick = () => mutate(() => { stepOf(id).type = b.dataset.tone; }); });
    $('sLane').onchange = () => { const li = laneIdx($('sLane').value), b = blocker(id, s.row, li + offOf(s), li + offOf(s) + spanOf(s)); if (b) { say('Ở làn đó, hàng này đã có bước "' + b.label + '"', true); panel(); return; } mutate(() => { stepOf(id).lane = S.lanes[li].id; }); };
    const setBox = () => {
      const sp = Math.max(1, +$('sSpan').value || 1), off = clamp(+$('sOff').value || 0, 0, 1), st = laneIdx(s.lane) + off, b = blocker(id, s.row, st, st + sp);
      if (st + sp > S.lanes.length + EPS || b) { say(b ? 'Ô bên cạnh đã có bước "' + b.label + '", không đổi được' : 'Bước tràn ra ngoài làn cuối', true); $('sSpan').value = spanOf(s); $('sOff').value = offOf(s); return; }
      mutate(() => { const t = stepOf(id); if (sp > 1) t.span = sp; else delete t.span; if (off > 0) t.offset = off; else delete t.offset; });
    };
    $('sSpan').onchange = setBox; $('sOff').onchange = setBox; bindTables(p, id); bindLinkField(p, flowAd, id);
    p.querySelectorAll('[data-cell]').forEach((el) => el.addEventListener('change', () => { const c = el.dataset.cell, v = el.value.trim(); mutate(() => { const t = stepOf(id); t.cells ||= {}; if (v) t.cells[c] = v; else delete t.cells[c]; if (!Object.keys(t.cells).length) delete t.cells; }); }));
    $('pDel').onclick = delSel; $('pDup').onclick = () => { const n = { ...clone(s), id: nid(), row: s.row + 0.5 }; if (mutate(() => { S.steps.push(n); })) { sel = { kind: 'step', id: n.id }; drawOverlay(); panel(); } };
  } else if (sel?.kind === 'edge') {
    const i = sel.index, e = S.edges[i]; if (!e) { sel = null; return panel0(); }
    p.innerHTML = `<h3>Mũi tên</h3><div class="hint">Từ <b>${esc(stepOf(e.from)?.label || e.from)}</b> đến <b>${esc(stepOf(e.to)?.label || e.to)}</b></div>
      <label>Nhãn (ví dụ "Có", "Không")</label><input data-f="label" value="${esc(e.label || '')}">
      <label>Kiểu nét</label><select data-f="variant">${optList(EDGE_VARIANTS, e.variant)}</select>
      <label>Hướng đi</label><select data-f="route">${optList(EDGE_ROUTES, e.route === 'auto' ? '' : e.route)}</select>
      <div class="row"><button id="pRev">Đảo chiều</button><button id="pAuto" title="Bỏ các cạnh nối đã chọn tay">Tự chọn cạnh nối</button><button id="pDel" class="dangerb">Xóa mũi tên</button></div>${FLOW_HINT}`;
    bindFields(p, () => S.edges[i]); $('pDel').onclick = delSel; $('pRev').onclick = () => flipEdge(i);
    $('pAuto').onclick = () => mutate(() => { const q = S.edges[i]; delete q.fromSide; delete q.toSide; delete q.route; });
  } else if (sel?.kind === 'lane') {
    const id = sel.id, i = laneIdx(id), l = S.lanes[i]; if (!l) { sel = null; return panel0(); }
    p.innerHTML = `<h3>Làn</h3>
      <label>Tên làn</label><input data-f="label" value="${esc(l.label)}">
      <label>Kiểu</label><select data-f="variant">${optList([['', 'Thường'], ['exception', 'Ngoại lệ (viền đứt)']], l.variant === 'normal' ? '' : l.variant)}</select>
      <div class="row"><button id="lL"${i ? '' : ' disabled'}>← Sang trái</button><button id="lR"${i < S.lanes.length - 1 ? '' : ' disabled'}>Sang phải →</button><button id="lAdd">＋ Thêm làn</button><button id="pDel" class="dangerb">Xóa làn</button></div>${FLOW_HINT}`;
    bindFields(p, () => S.lanes.find((q) => q.id === id));
    const mv = (d) => { const j = i + d; mutate(() => { [S.lanes[i], S.lanes[j]] = [S.lanes[j], S.lanes[i]]; }); };
    $('lL').onclick = () => mv(-1); $('lR').onclick = () => mv(1); $('lAdd').onclick = () => addLane(i); $('pDel').onclick = delSel;
  } else {
    const L = S.layout || {}, cols = L.columns || [], lg = S.meta?.legend?.mode || '';
    p.innerHTML = `<h3>${esc(S.meta?.title || 'Quy trình')}</h3><div class="hint">${S.steps.length} bước, ${S.lanes.length} làn, ${S.edges.length} mũi tên. Chọn một bước, mũi tên hoặc tên làn để sửa chi tiết ở đây.</div>
      <label>Tiêu đề quy trình</label><input data-m="title" value="${esc(S.meta?.title || '')}">
      <label>Dòng phụ dưới tiêu đề</label><input data-m="subtitle" value="${esc(S.meta?.subtitle || '')}">
      <label>Tiêu đề cột mô tả</label><input data-l="descriptionTitle" value="${esc(L.descriptionTitle || '')}" placeholder="Mô tả chi tiết">
      <label>Cột phụ (ví dụ "Thời gian", "Biểu mẫu"; tối đa hai cột)</label>${cols.map((c, i) => `<div class="row tight"><input data-col="${i}" value="${esc(c.title)}"><button data-coldel="${i}" title="Xóa cột này và nội dung của nó">✕</button></div>`).join('')}${cols.length < 2 ? '<div class="row"><button id="colAdd">＋ Thêm cột phụ</button></div>' : ''}
      <details class="sec"><summary>Cách trình bày</summary>
      <div class="row2"><div><label>Rộng mỗi làn (110 đến 220)</label><input type="number" min="110" max="220" step="5" data-l="laneWidth" value="${L.laneWidth || ''}" placeholder="tự động"></div><div><label>Rộng cột mô tả (240 đến 640)</label><input type="number" min="240" max="640" step="10" data-l="descriptionWidth" value="${L.descriptionWidth || ''}" placeholder="tự động"></div></div>
      <label>Phong cách</label><select data-m="visual_preset">${optList([['', 'Cổ điển'], ...PRESETS.slice(1)], S.meta?.visual_preset === 'classic' ? '' : S.meta?.visual_preset)}</select>
      <label>Chú giải màu</label><select id="mLegend">${optList([['', 'Tự động'], ['hidden', 'Ẩn']], lg === 'hidden' ? lg : '')}</select>
      <label>Ngôn ngữ của trang xuất ra</label><select data-m="locale">${optList([['', 'Tiếng Việt'], ['en', 'English']], S.meta?.locale === 'vi' ? '' : S.meta?.locale)}</select></details>${infoSection(S)}${FLOW_HINT}`;
    p.querySelectorAll('[data-m]').forEach((el) => { el.onchange = () => mutate(() => { const k = el.dataset.m, v = el.value.trim(); if (v) S.meta[k] = v; else delete S.meta[k]; }); });
    p.querySelectorAll('[data-l]').forEach((el) => { el.onchange = () => { const k = el.dataset.l, num = el.type === 'number', v = num ? (el.value ? clamp(+el.value, +el.min, +el.max) : '') : el.value.trim(); if (num && v !== '') el.value = v; mutate(() => { S.layout ||= {}; if (v !== '') S.layout[k] = v; else delete S.layout[k]; if (!Object.keys(S.layout).length) delete S.layout; }); }; });
    p.querySelectorAll('[data-col]').forEach((el) => { el.onchange = () => { const i = +el.dataset.col, v = el.value.trim(); if (!v) { el.value = cols[i].title; return; } mutate(() => { S.layout.columns[i].title = v; }); }; });
    p.querySelectorAll('[data-coldel]').forEach((b) => { b.onclick = () => { const i = +b.dataset.coldel, c = cols[i]; mutate(() => { for (const st of S.steps) if (st.cells) { delete st.cells[c.id]; if (!Object.keys(st.cells).length) delete st.cells; } S.layout.columns.splice(i, 1); if (!S.layout.columns.length) delete S.layout.columns; }); say('Đã xóa cột "' + c.title + '"', false, ['Hoàn tác', doUndo]); }; });
    if ($('colAdd')) $('colAdd').onclick = () => { let n = 1; while (cols.some((c) => c.id === 'c' + n)) n++; mutate(() => { S.layout ||= {}; (S.layout.columns ||= []).push({ id: 'c' + n, title: cols.length ? 'Biểu mẫu' : 'Thời gian', width: cols.length ? 150 : 100 }); }); const el = $('side').querySelector(`[data-col="${cols.length}"]`); if (el) { el.focus(); el.select(); } };
    $('mLegend').onchange = () => mutate(() => { if ($('mLegend').value) S.meta.legend = { ...(S.meta.legend || {}), mode: 'hidden' }; else if (S.meta.legend) { delete S.meta.legend.mode; if (!Object.keys(S.meta.legend).length) delete S.meta.legend; } });
  }
}

// ---------- the kind ----------
/* The flowchart as loose shapes and connectors of a drawing page */
function flowShapes(d) { let R = null; try { R = flowPart(fixFlow(clone(d))).report; } catch (e) { /* archify refuses it: laid out evenly instead */ } return Core.flowShapes(d, R); }
KIND.flow = {
  label: 'Lưu đồ', color: '#007aff', nouns: ['bước', 'làn', 'mũi tên'], bar: 'barFlow', stage: 'pv', modes: true,
  blank: () => ({ meta: { title: 'Quy trình mới' }, lanes: [{ id: 'l1', label: 'Vai trò 1' }, { id: 'l2', label: 'Vai trò 2' }], steps: [{ id: 's1', lane: 'l1', row: 1, shape: 'terminator', label: '1. Bắt đầu', description: '' }], edges: [] }),
  data: () => clone(S), hist: () => ({ h: hist, f: fut, v: flowFrame.state() }), frame: () => flowFrame, picked: () => selSteps(),
  load(d, ph) { S = d; seq = 1; norm(); norm2(); hist = ph?.h || []; fut = ph?.f || []; sel = null; drag = null; connectMode = false; connectFrom = null; flowFrame.restore(ph?.v); },
  show() {
    const err = render(); if (err) { flowErr = err; R = null; lastHtml = ''; lastFlow = null; flowFrame.clear(); say('archify chưa vẽ được lưu đồ này: ' + err, true); }
    panel(); buttons();
  },
  undo, redo,
  items(d) {
    return [...(d.steps || []).map((s) => [0, s.id, [s.label, s.lane, s.row, s.shape, s.type, s.description, s.system, s.tag, JSON.stringify(s.cells || '')].join('|')]), ...(d.lanes || []).map((l) => [1, l.id, l.label || '']), ...(d.edges || []).map((e) => [2, e.from + '>' + e.to, [e.label, e.variant].join('|')])];
  },
  nameOf(d, g, id) { const step = (q) => (d.steps || []).find((s) => s.id === q)?.label || q; if (g === 0) return step(id); if (g === 1) return (d.lanes || []).find((l) => l.id === id)?.label || id; const [a, b] = id.split('>'); return step(a) + ' → ' + step(b); },
  accepts: (j) => j.diagram_type === 'swimlane',
  json: (d) => ['.swimlane.json', out(fixFlow(clone(d)))],
  read(j) { const d = clone(j); delete d.schema_version; delete d.diagram_type; ArchifyBrowser.buildPage(out(fixFlow(d))); return d; },
  async html(d) { return { html: flowPart(fixFlow(clone(d))).html, links: flowLinks(d) }; },
  async pages(d, opt) { const c = await snapshotOf(flowPart(fixFlow(clone(d))), opt?.links ? flowLinks(d) : null); return [{ name: '', ...c, font: FONT }]; },
  links: flowLinks, relink: (d, fn) => Core.relinkMap(d, fn), reveal(ids) { revealIn(flowFrame, ids, () => { selectSteps(ids); const q = stepRep(selSteps()[0]); if (q) flowFrame.show(q); }); },
  copy: () => (copySteps() ? sClip : null), paste(c) { sClip = c; pasteSteps(); }, shapes: async (d) => flowShapes(d),
  change: (fn) => mutate(() => fn(S)), check: Core.checkFlow, tables: Core.flowTables,
  showFinding(q) {
    if (q.edge !== undefined && S.edges[q.edge]) { const e = S.edges[q.edge]; sel = { kind: 'edge', index: q.edge }; drawOverlay(); panel(); buttons(); const r = stepRep(e.from); if (r) flowFrame.show(r); return true; }
    if (q.lane && laneIdx(q.lane) >= 0) { sel = { kind: 'lane', id: q.lane }; drawOverlay(); panel(); buttons(); return true; } return false;
  },
  drawer: {
    tabs: () => [{ k: 'steps', label: 'Các bước', n: S.steps.length }, { k: 'raci', label: 'Trách nhiệm' }, { k: 'stats', label: 'Thống kê' }],
    open(host, k) {
      if (k === 'stats') return statsPart(host); const change = (fn) => mutate(() => fn(S)), pick = (id) => { selectSteps([id]); const r = stepRep(id); if (r && view.svg) flowFrame.show(r); }, at = () => { const id = selSteps()[0]; return id ? Core.inOrder(S).findIndex((s) => s.id === id) : -1; };
      if (k === 'raci') return docGrid(host, { cols: () => Core.raciCols(S), rows: () => Core.raciRows(S), put: Core.setRaciRows, change, pick, at, same: true, hint: 'R: thực hiện. A: chịu trách nhiệm, quyết định. C: được hỏi ý kiến. I: được thông báo. Gõ chữ cái hoặc nhấp đúp để chọn.' });
      return docGrid(host, { cols: () => Core.stepCols(S), rows: () => Core.stepRows(S), put: Core.setStepRows, change, pick, at, hint: 'Cột Bước tiếp theo ghi số bước, ví dụ 4, hoặc Đúng: 4; Sai: 2. Dán được từ Excel. Bấm chuột phải để chèn, xóa, đổi thứ tự.' });
    },
  },
  zoom: { get: () => (mode === 'edit' && flowFrame.svg ? flowFrame.k : 0), set: (k) => flowFrame.zoom(k), fit: () => flowFrame.fit() },
};
function fixFlow(d) { const keep = S, n = seq; S = d; norm(); norm2(); const r = S; S = keep; seq = n; return r; }   // fill in rows, shapes and colours of a document that is not on screen

// ---------- toolbar ----------
$('bAdd').onclick = () => addStep('step'); $('bDec').onclick = () => addStep('decision'); $('bTerm').onclick = () => addStep('terminator'); $('bSub').onclick = () => addStep('subprocess');
$('bLane').onclick = () => addLane(); $('bDel').onclick = delSel; $('bNum').onclick = renumber;
$('bConn').onclick = () => { connectMode = !connectMode; connectFrom = null; say(connectMode ? 'Bấm bước nguồn rồi bước đích (Esc để thoát)' : ''); buttons(); };
window.__editor = { get S() { return S; }, get R() { return R; }, out, mutate, addStep, addEdge };
