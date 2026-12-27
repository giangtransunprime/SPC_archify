/* Tabs for the nine other archify diagrams: architecture, workflow, sequence, dataflow, lifecycle, class, tree, timeline,
   waterfall. The model D is the archify document itself (`diagram_type` says which one) plus `links` {id: link}, see core/links.mjs. What
   may be changed and how a document stays drawable is decided by core/diagram-edit.mjs; the lists, fields and labels come
   from diagram-models.json; the picture is archify's own, drawn again after every change. */
const MODELS = JSON.parse($('models').textContent);
let D = null, dSel = null, dHist = [], dFut = [];   // dSel: {kind: 'node', ids} | {kind: 'edge', id} | {kind: 'part', k, i}
let dPart = null, dErr = '', dGood = null, dTurn = 0;   // dPart: the picture on screen; dErr: why the document cannot be drawn; dGood: the last document archify drew
let dConn = false, dFrom = null, dDrag = null, dNameNext = '', dLast = { key: '', t: 0 }, dClip = null;
let dOpen = false, dTab = '', dGrid = null;   // the data drawer under the picture
const dModel = (d = D) => MODELS[d.diagram_type], dNode = (id) => Core.nodeOf(D, id), dEdge = (id) => Core.edgeOf(D, id), dName = (id) => Core.nameIn(D, id);
const upFirst = (t) => (t ? t[0].toUpperCase() + t.slice(1) : t);
const dMk = (tag, attrs) => { const e = document.createElementNS('http://www.w3.org/2000/svg', tag); for (const k in attrs) e.setAttribute(k, attrs[k]); return e; };
const diaFrame = archFrame($('diaPv'), { attach: diaAttach, placed: diaPlaced, zoomed: () => { if (tab === 'dia') syncZoom(); } });

// ---------- drawing ----------
async function diaPart(d) { const o = await ArchifyBrowser.buildDiagramPage(d.diagram_type, Core.archDoc(d), { report: true }); return { ...o, preset: d.meta?.visual_preset || 'classic' }; }
const diaExplain = (e, d = D) => explain(e, (id) => Core.nameIn(d, id));
async function dDraw() {   // '' when drawn, the reason when not, null when a newer document has taken its place meanwhile
  const my = ++dTurn, doc = D; let part = null, err = '';
  try { part = await diaPart(doc); } catch (e) { err = diaExplain(e, doc) || 'archify chưa vẽ được sơ đồ này'; dWhy = e?.archifyDiagnostics || []; }
  if (my !== dTurn || doc !== D) return null;
  if (part) { dPart = part; dGood = { text: JSON.stringify(D), n: dHist.length }; } dErr = err;
  if (tab === 'dia') { if (part) dShowPart(); dNote(); } return err;
}
let dWhy = [];
const dShowPart = () => { if (mode === 'view') diaFrame.view(dPart.html); else diaFrame.edit(dPart); };
function dNote() {
  const box = $('diaNote'); box.hidden = !dErr; if (!dErr) return;
  box.innerHTML = `<span><b>archify chưa vẽ được nội dung hiện tại</b>${esc(upFirst(dErr))}. ${dPart ? 'Hình bên dưới là lần vẽ được gần nhất.' : 'Nội dung vẫn còn đủ, sửa ở bảng dữ liệu.'}</span>${dHist.length ? '<button type="button" id="dnUndo">Hoàn tác</button>' : ''}<button type="button" id="dnGrid">Bảng dữ liệu</button>`;
  if ($('dnUndo')) $('dnUndo').onclick = doUndo; $('dnGrid').onclick = () => { dOpen = true; dDrawer(); };
}

// ---------- changing ----------
/* Every change works on a copy. It shows at once in the panels; when archify then cannot draw the result, lines that only
   need another way round are re-routed, further attempts are tried, and otherwise the change is taken back with the reason. */
const D_ROUTES = {   // other ways for a line, in the order they are tried
  architecture: [{ route: 'orthogonal-h' }, { route: 'orthogonal-v' }, { fromSide: 'bottom', toSide: 'bottom' }, { fromSide: 'top', toSide: 'top' }, { fromSide: 'right', toSide: 'right' }, { fromSide: 'left', toSide: 'left' }],
  dataflow: [{ route: 'bottom-channel' }, { route: 'top-channel' }, { route: 'vertical-channel' }], class: [{ route: 'orthogonal-h' }, { route: 'orthogonal-v' }],
  workflow: [{ route: 'drop' }, { route: 'outside-right' }, { route: 'bottom-channel' }, { route: 'return-left' }],
};
const lineKeys = ['route', 'fromSide', 'toSide', 'via', 'labelAt', 'labelDx', 'labelDy', 'labelSegment', 'channelX', 'channelY'];
const plainLine = (e) => { for (const k of lineKeys) delete e[k]; delete e._way; };
function lineToMove(d) {   // the line a refusal is about, when another way round may help
  for (const w of dWhy) { const m = /\bid "([^"]+)"/.exec(w.message || ''), id = w.subject?.relationshipId || w.subject?.edgeId || w.subject?.id || m?.[1], e = id && Core.edgeOf(d, id); if (e) return e; const p = /"([^"]+)" -> "([^"]+)"/.exec(w.message || ''), q = p && Core.edgesOf(d).find((x) => x.from === p[1] && x.to === p[2]); if (q) return q; } return null;
}
async function dEdit(...tries) {   // each fn(copy) returns whatever the caller wants back; resolves to it, or to false when nothing came of it
  const before = D, was = JSON.stringify(D), broken = !!dErr, kept = dHist.length; let out = false, last = '';
  for (const [i, fn] of tries.entries()) {
    const next = clone(before); try { out = fn(next); if (out === false) return false; Core.normDiagram(next); } catch (e) { if (i) continue; say(upFirst(e.message), true); dPanel(); return false; }
    if (JSON.stringify(next) === was) { dOverlay(); return out ?? true; }
    if (!i) { dHist.push(was); if (dHist.length > 100) dHist.shift(); dFut = []; }
    D = next; dSelCheck(); autosave(); dPanel(); dButtons(); dRefill();
    let err = await dDraw(); if (err === null) return out ?? true;
    const ways = D_ROUTES[D.diagram_type] || [];
    for (let n = 0; err && ways.length && n < 14; n++) {   // let the line that stands in the way take another route
      const e = lineToMove(D), at = e ? (e._way ?? -1) + 1 : ways.length; if (at >= ways.length) break;
      const again = clone(D), q = Core.edgeOf(again, e.id); plainLine(q); Object.assign(q, ways[at], { _way: at }); D = again; const e2 = await dDraw(); if (e2 === null) return out ?? true; err = e2;
    }
    if (!err) { dPanel(); return out ?? true; }
    last = err;
  }
  if (broken) { dButtons(); say('archify vẫn chưa vẽ được: ' + last, true); return out ?? true; }   // it was not drawable before either, so this may be one of several repairs
  D = JSON.parse(was); dHist.length = Math.min(dHist.length, kept); dNameNext = ''; dSelCheck(); autosave(); dRefill(); dPanel(); dButtons(); await dDraw(); say('Đã hoàn tác: archify không vẽ được thay đổi này (' + last + ')', true); return false;
}
function dStep(from, to) { if (!from.length) return; to.push(JSON.stringify(D)); D = JSON.parse(from.pop()); dSelCheck(); autosave(); dPanel(); dButtons(); dRefill(); dDraw().then((err) => { if (err) say('archify chưa vẽ được: ' + err, true); }); }
const dUndo = () => dStep(dHist, dFut), dRedo = () => dStep(dFut, dHist);
function dSelCheck() {   // a selection never points at something that is gone
  if (dSel?.kind === 'node') { dSel.ids = dSel.ids.filter(dNode); if (!dSel.ids.length) dSel = null; } else if (dSel?.kind === 'edge' && !dEdge(dSel.id)) dSel = null; else if (dSel?.kind === 'part' && !D[dSel.k]?.[dSel.i]) dSel = null; if (dFrom && !dNode(dFrom)) dFrom = null;
}
const dOne = () => (dSel?.kind === 'node' && dSel.ids.length === 1 ? dSel.ids[0] : ''), dIds = () => (dSel?.kind === 'node' ? dSel.ids : []);
function dPick(s, quiet) { dSel = s; dOverlay(); dPanel(); dButtons(); if (!quiet) dFollow(); }
function dButtons() {
  if (tab !== 'dia') return; syncUndo(); const t = Core.TYPES[D.diagram_type], lines = !!t.edges;
  $('bDConn').hidden = D.diagram_type === 'timeline'; $('bDConn').textContent = lines ? '➜ Nối' : '➜ Đổi nhánh cha'; $('bDConn').classList.toggle('on', dConn); $('bDDel').disabled = !dSel; $('bDGrid').classList.toggle('on', dOpen);
}

// ---------- what can be done ----------
const dNear = () => dOne() || '';
async function dAdd(o = {}) {   // a new object beside the selected one, its name ready to be typed over
  const near = o.near ?? dNear(), n = near && dNode(near), tries = [{}];   // the usual place first, then others archify may draw more easily
  if (D.diagram_type === 'lifecycle') tries.push({ main: false }); if (n && o.link !== false) tries.push({ link: false });
  if (n && !o.cell && Core.onGrid(D) && !Core.isFree(n)) { const low = Math.max(...Core.nodesOf(D).filter((q) => !Core.isFree(q)).map((q) => Core.cellOf(D, q)[1])) + 1; if (low <= Core.cellMax(D)[1]) tries.push({ cell: [Core.cellOf(D, n)[0], low] }); }
  const id = await dEdit(...tries.map((more) => (d) => (dNameNext = Core.addNode(d, { ...o, near, ...more }))));
  if (id && typeof id === 'string') { dPick({ kind: 'node', ids: [id] }); if (dNameNext === id && diaFrame.svg && dBox(id)) { dNameNext = ''; dRename({ t: 'node', id }); } } return id;
}
async function dConnect(from, to, side) {
  if (D.diagram_type === 'sequence') { const after = dSel?.kind === 'edge' ? dSel.id : ''; const id = await dEdit((d) => Core.addEdge(d, from, to, { after })); if (id) { dPick({ kind: 'edge', id }); dRename({ t: 'edge', id }); } return; }
  const id = await dEdit(...(side && D_ROUTES[D.diagram_type] ? [(d) => { const e = Core.addEdge(d, from, to); Core.edgeOf(d, e).fromSide = side; return e; }] : []), (d) => Core.addEdge(d, from, to)); if (id) dPick(dEdge(id) ? { kind: 'edge', id } : { kind: 'node', ids: [id] });
}
async function dDelete(keep) {
  if (!dSel) return; const s = dSel, name = s.kind === 'part' ? Core.PART_VI[s.k] : ''; if (s.kind === 'part') { if (await dEdit((d) => { Core.removePart(d, s.k, s.i); }) !== false) { dPick(null); say(`Đã xóa ${name}`, false, ['Hoàn tác', doUndo]); } return; }
  const r = await dEdit((d) => Core.removeItems(d, s.kind === 'edge' ? [s.id] : s.ids, { keep })); if (!r) return; dPick(null); const t = Core.TYPES[D.diagram_type], parts = [r.nodes ? `${r.nodes} ${t.noun}` : '', r.lines ? `${r.lines} đường nối` : ''].filter(Boolean); say('Đã xóa ' + parts.join(' và '), false, ['Hoàn tác', doUndo]);
}
async function dDup() { const id = dOne(); if (!id) return; const made = await dEdit((d) => Core.duplicate(d, id)); if (made) dPick({ kind: 'node', ids: [made] }); }
async function dAddPart(k) { const near = dNear(), ids = dIds(), i = await dEdit((d) => Core.addPart(d, k, { near, ids })); if (i !== false) { dPick({ kind: 'part', k, i }); setTimeout(() => { const el = $('side').querySelector('input,textarea'); if (el) { el.focus(); el.select(); } }, 60); } }
function dAddMenu() {
  const t = Core.TYPES[D.diagram_type], one = dNear(), sib = D.diagram_type === 'tree' && dNode(one)?.parent, extra = Core.PARTS[D.diagram_type];
  popMenu($('bDAdd'), [...(D.diagram_type === 'tree' ? [[one ? `Nhánh con của "${dName(one)}"` : 'Nhánh con của gốc', () => dAdd()], sib ? ['Nhánh cùng cấp', () => dAdd({ side: 'after' })] : null] : [[upFirst(t.noun) + (one && t.edges && D.diagram_type !== 'sequence' ? ` nối từ "${dName(one)}"` : ' mới'), () => dAdd()]]), D.diagram_type === 'sequence' ? ['Thông điệp mới', () => { const [a, b] = D.participants, from = one || a.id; dConnect(from, (from === a.id ? b : a).id); }] : null, '-', ...extra.map((k) => [upFirst(Core.PART_VI[k]) + (k === 'boundaries' && dIds().length ? ' quanh mục đang chọn' : ''), () => dAddPart(k)])]);
}
$('bDAdd').onclick = dAddMenu; $('bDDel').onclick = () => dDelete(); $('bDGrid').onclick = () => { dOpen = !dOpen; dDrawer(); dButtons(); };
$('bDConn').onclick = () => { dConn = !dConn; dFrom = null; if (dConn && dOne()) dFrom = dOne(); dButtons(); say(dConn ? (dFrom ? 'Bấm đối tượng đích' : 'Bấm đối tượng nguồn, rồi đối tượng đích. Esc để thôi') : ''); $('diaPv').contentWindow?.focus(); };
function dCopy() { const ids = dIds(); if (!ids.length) return false; dClip = clone({ type: D.diagram_type, nodes: ids.map(dNode), edges: Core.edgesOf(D).filter((e) => ids.includes(e.from) && ids.includes(e.to)) }); say(`Đã sao chép ${ids.length} ${Core.TYPES[D.diagram_type].noun}`); return true; }
async function dPaste() {
  if (!dClip) { say('Chưa sao chép đối tượng nào', true); return; } if (dClip.type !== D.diagram_type) { say(`Nội dung đã sao chép thuộc loại "${MODELS[dClip.type].label}", không dán được vào "${dModel().label}"`, true); return; }
  const near = dNear(), made = await dEdit((d) => { const map = {}; let at = near; for (const n of dClip.nodes) { const id = Core.addNode(d, { near: at, link: false, side: 'after' }), q = Core.nodeOf(d, id); for (const [k, v] of Object.entries(clone(n))) if (!['id', 'row', 'col', 'lane', 'stage', 'pos', 'parent', 'at', 'start', 'end', 'duration'].includes(k)) q[k] = v; if (n.duration || n.end) q.duration = Core.spanEnd(n) - (n.start || 0); map[n.id] = id; at = id; } for (const n of dClip.nodes) if (map[n.parent]) Core.nodeOf(d, map[n.id]).parent = map[n.parent]; for (const e of dClip.edges) { if (d.diagram_type !== 'sequence' && Core.edgesOf(d).some((q) => q.from === map[e.from] && q.to === map[e.to])) continue; const id = Core.addEdge(d, map[e.from], map[e.to]); for (const k of ['label', 'variant', 'kind', 'note', 'classification', 'role']) if (e[k]) Core.edgeOf(d, id)[k] = e[k]; } return Object.values(map); });
  if (made) dPick({ kind: 'node', ids: made });
}

// ---------- what is where in the picture ----------
const D_CSS = '[data-node-id]{cursor:pointer}[data-node-id] *{transition:none!important}#ed-ov [data-h]{cursor:crosshair}#ed-ov [data-h=end]{cursor:ew-resize}.spc-conn [data-node-id]{cursor:crosshair}';
const dSvgAll = (q) => (diaFrame.svg ? [...diaFrame.svg.querySelectorAll(q)] : []);
let dBoxes = new Map(), dPaths = new Map(), dFrames = [];   // boxes of the objects, paths of the lines, frames of lanes, stages, areas and bands
const boxIn = (el) => { const b = el.getBBox(), m = el.getCTM(), r = diaFrame.svg.getCTM(); if (!m || !r) return { x: b.x, y: b.y, width: b.width, height: b.height }; const q = r.inverse().multiply(m); return { x: b.x * q.a + q.e, y: b.y * q.d + q.f, width: b.width * q.a, height: b.height * q.d }; };
function dMeasure() {
  dBoxes = new Map(); dPaths = new Map();
  for (const g of dSvgAll('[data-node-id]')) { const main = D.diagram_type === 'waterfall' || D.diagram_type === 'timeline' ? g : [...g.querySelectorAll('rect,path,polygon,ellipse')].sort((a, b) => { const p = a.getBBox(), q = b.getBBox(); return q.width * q.height - p.width * p.height; })[0] || g; dBoxes.set(g.dataset.nodeId, boxIn(main)); }
  const under = Core.TYPES[D.diagram_type].edges;   // tree and waterfall lines belong to the child
  for (const p of dSvgAll('path[data-edge-from],path[data-composition-edge-id]')) { const id = under ? p.dataset.edgeId || p.dataset.compositionEdgeId : p.dataset.edgeTo; if (id && !dPaths.has(id)) dPaths.set(id, p); }
  dFrames = dSvgAll('rect[data-graph-role="structural-frame"]').map((r) => ({ kind: r.dataset.compositionFrameKind, i: +String(r.dataset.compositionFrameId).replace(/\D+/g, ''), ...boxIn(r) }));
}
const dBox = (id) => dBoxes.get(id), midOf = (b) => [b.x + b.width / 2, b.y + b.height / 2];
const D_FRAME = { lane: 'lanes', stage: 'stages', region: 'boundaries', 'security-group': 'boundaries', segment: 'segments', group: 'groups' };
function partAt(el, x, y) {   // the lane, stage, area or band whose name is under the pointer
  const lane = el.closest?.('[data-timeline-lane]'); if (lane && el.closest('text')) { const i = (D.lanes || []).findIndex((l) => l.id === lane.dataset.timelineLane); if (i >= 0) return { t: 'part', k: 'lanes', i }; }
  const seg = el.closest?.('[data-segment-id]'); if (seg) return { t: 'part', k: 'segments', i: +seg.dataset.segmentId };
  const lab = el.closest?.('[data-graph-role="structural-frame-label"]'); if (lab) return { t: 'part', k: D_FRAME[lab.dataset.compositionFrameKind] || 'boundaries', i: +lab.dataset.compositionFrameId };
  const text = el.closest?.('text'); if (text) { const said = plainText(text.textContent).replace(/\s+/g, ''); for (const k of Core.PARTS[D.diagram_type]) { const i = (D[k] || []).findIndex((q) => { const n = plainText(q.label ?? q.title).replace(/\s+/g, ''); return n && (said === n || said.endsWith(n)); }); if (i >= 0) return { t: 'part', k, i }; } }
  const f = [...dFrames].reverse().find((q) => (q.kind === 'lane' || q.kind === 'stage') && x >= q.x && x <= q.x + q.width && y >= q.y && y <= q.y + 26); return f && D[D_FRAME[f.kind]]?.[f.i] ? { t: 'part', k: D_FRAME[f.kind], i: f.i } : null;
}
function dHit(ev) {
  const el = ev.target; if (!diaFrame.svg || !el.closest) return null; const [x, y] = diaFrame.point(ev), h = el.closest('#ed-ov [data-h]'); if (h) return { t: h.dataset.h, side: h.dataset.side, end: h.dataset.end };
  const n = el.closest('[data-node-id]'); if (n && dNode(n.dataset.nodeId)) return { t: 'node', id: n.dataset.nodeId, list: el.dataset?.classMember ? (el.dataset.classMember === 'methods' ? 'methods' : 'attributes') : '' };
  const e = el.closest('[data-hit],[data-edge-id],[data-composition-edge-id],[data-edge-to]'); if (e) { const id = e.dataset.hit || (Core.TYPES[D.diagram_type].edges ? e.dataset.edgeId || e.dataset.compositionEdgeId : e.dataset.edgeTo); if (dEdge(id)) return { t: 'edge', id }; if (dNode(id)) return { t: 'node', id }; }
  return partAt(el, x, y);
}

// ---------- selection, handles, previews on top of the picture ----------
const dLayer = (id, before) => { diaFrame.svg.querySelector('#' + id)?.remove(); const g = dMk('g', { id, 'font-family': 'system-ui,sans-serif' }); if (before) before.parentNode.insertBefore(g, before); else diaFrame.svg.appendChild(g); return g; };
function diaPlaced() {
  if (tab !== 'dia' || !D || !diaFrame.svg) return; dMeasure();
  if (diaFrame.editing) { const ln = dLayer('ed-hits', dSvgAll('[data-node-id]')[0]); for (const [id, p] of dPaths) ln.appendChild(dMk('path', { d: p.getAttribute('d'), fill: 'none', stroke: 'transparent', 'stroke-width': 13, 'pointer-events': 'stroke', 'data-hit': id, cursor: 'pointer' })); }   // a wide invisible copy of every line, so thin ones can be clicked
  dOverlay(); if (dNameNext && dNode(dNameNext) && dBox(dNameNext)) { const id = dNameNext; dNameNext = ''; dSel = { kind: 'node', ids: [id] }; dOverlay(); dRename({ t: 'node', id }); }
}
const dFrameBox = (b, pad = 4) => dMk('rect', { x: b.x - pad, y: b.y - pad, width: b.width + 2 * pad, height: b.height + 2 * pad, rx: 9, fill: 'none', stroke: ACCENT, 'stroke-width': 2.4, 'stroke-dasharray': '6 3', 'pointer-events': 'none' });
const sidePoint = (b, s) => (s === 'top' ? [b.x + b.width / 2, b.y] : s === 'bottom' ? [b.x + b.width / 2, b.y + b.height] : s === 'left' ? [b.x, b.y + b.height / 2] : [b.x + b.width, b.y + b.height / 2]);
function dOverlay() {
  if (tab !== 'dia' || !diaFrame.svg) return; diaFrame.svg.querySelector('#ed-ov')?.remove(); badgeLayer(diaFrame.svg, Core.linkMap(D), dBox); const g = dLayer('ed-ov');
  if (!diaFrame.editing) return; const type = D.diagram_type, dot = (x, y, attrs) => g.appendChild(dMk('circle', { cx: x, cy: y, r: 6, fill: ACCENT, stroke: '#fff', 'stroke-width': 2, ...attrs }));
  for (const id of dIds()) { const b = dBox(id); if (b) g.appendChild(dFrameBox(b)); } if (dFrom && dBox(dFrom)) g.appendChild(dFrameBox(dBox(dFrom), 7));
  const one = dOne(), b = one && dBox(one);
  if (b && type === 'waterfall') { const r = dRow(one); if (r) dot(r.x1, b.y + b.height / 2, { 'data-h': 'end', r: 5.5 }); } else if (b && type !== 'timeline') for (const s of type === 'sequence' ? ['left', 'right', 'bottom'] : SIDES) { const [x, y] = sidePoint({ x: b.x - 10, y: b.y - 10, width: b.width + 20, height: b.height + 20 }, s); dot(x, y, { 'data-h': 'conn', 'data-side': s }); }   // a little outside, so the words of a small box stay readable
  if (dSel?.kind === 'edge') { const p = dPaths.get(dSel.id); if (p) { g.appendChild(dMk('path', { d: p.getAttribute('d'), fill: 'none', stroke: ACCENT, 'stroke-width': 5, 'stroke-opacity': .4, 'pointer-events': 'none' })); const n = p.getTotalLength(), a = p.getPointAtLength(0), z = p.getPointAtLength(n); dot(a.x, a.y, { fill: '#fff', stroke: ACCENT, 'data-h': 'tip', 'data-end': 'from' }); dot(z.x, z.y, { fill: '#fff', stroke: ACCENT, 'data-h': 'tip', 'data-end': 'to' }); } }
  if (dSel?.kind === 'part') { const f = dFrames.find((q) => D_FRAME[q.kind] === dSel.k && q.i === dSel.i); if (f) g.appendChild(dFrameBox(f, 0)); }
}
function dGhost(markup) { const g = diaFrame.svg?.querySelector('#ed-ov'); if (!g) return; g.querySelector('#ed-gh')?.remove(); if (!markup) return; const w = dMk('g', { id: 'ed-gh', 'pointer-events': 'none' }); w.innerHTML = markup; g.appendChild(w); }
const ghostTag = (x, y, t) => { const w = Core.textWidth(t, 13, true) + 16; return `<rect x="${x - w / 2}" y="${y - 26}" width="${w}" height="21" rx="6" fill="${ACCENT}"/><text x="${x}" y="${y - 11}" text-anchor="middle" font-size="13" font-weight="600" fill="#fff">${esc(t)}</text>`; };

// ---------- grids, axes and rows, read back from the picture ----------
function dGrid2() {   // centres of the columns and rows, empty ones included: {x(i), y(i), w, h}
  const type = D.diagram_type, X = new Map(), Y = new Map(), put = (m, i, v) => { if (!m.has(i)) m.set(i, []); m.get(i).push(v); }; let w = 0, h = 0, n = 0;
  for (const q of Core.nodesOf(D)) { const b = dBox(q.id); if (!b || Core.isFree(q)) continue; const [cx, cy] = midOf(b), [x, y] = Core.cellOf(D, q); put(X, x, cx); put(Y, y, cy); w += b.width; h += b.height; n++; }
  for (const f of dFrames) if (f.kind === 'lane') { Y.set(f.i, [f.y + f.height / 2 + 6]); } else if (f.kind === 'stage') X.set(f.i, [f.x + f.width / 2]);
  const line = (m, pitch0) => { const ks = [...m.keys()].sort((a, b) => a - b), at = new Map(ks.map((k) => [k, m.get(k).reduce((a, b) => a + b, 0) / m.get(k).length])); let pitch = 0; for (let i = 1; i < ks.length; i++) { const p = (at.get(ks[i]) - at.get(ks[i - 1])) / (ks[i] - ks[i - 1]); if (p > 20 && (!pitch || p < pitch)) pitch = p; } pitch ||= pitch0; return (i) => { if (at.has(i)) return at.get(i); if (!ks.length) return i * pitch; const near = ks.reduce((a, b) => (Math.abs(b - i) < Math.abs(a - i) ? b : a)); return at.get(near) + (i - near) * pitch; }; };
  const P0 = { architecture: [200, 124], class: [300, 220], workflow: [130, 110], dataflow: [215, 114] }[type]; return { x: line(X, P0[0]), y: line(Y, P0[1]), w: w / (n || 1) || 120, h: h / (n || 1) || 60 };
}
function dCellAt(x, y, half) { const g = dGrid2(), [mx, my] = Core.cellMax(D), near = (f, v, max, step) => { let best = 0; for (let i = 0; i <= Math.min(max, 40); i += step) if (Math.abs(f(i) - v) < Math.abs(f(best) - v)) best = i; return best; }; const used = Core.nodesOf(D).filter((n) => !Core.isFree(n)).map((n) => Core.cellOf(D, n)), room = (k) => Math.max(0, ...used.map((c) => c[k])) + 1; return { x: near(g.x, x, Math.min(mx, room(0)), half ? .5 : 1), y: near(g.y, y, Math.min(my, room(1)), 1), g }; }
function dMoveTo(id, x, y) {   // to a cell; a component joins the areas it lands in and leaves the others
  const g = dGrid2(), X = g.x(x), Y = g.y(y), at = (D.boundaries || []).map((_, i) => { const f = dFrames.find((q) => D_FRAME[q.kind] === 'boundaries' && q.i === i); return !!f && X >= f.x && X <= f.x + f.width && Y >= f.y && Y <= f.y + f.height; });
  return dEdit(...(at.length ? [(d) => Core.moveNode(d, id, x, y, at)] : []), (d) => Core.moveNode(d, id, x, y));
}
const dRow = (id) => dPart?.report?.rows?.find((r) => r.id === id);
function dTimeAt(x) { const r = dPart.report, s = r.segments, q = s.find((k) => x <= k.x1) || s[s.length - 1], t = q.end === q.start || q.x1 === q.x0 ? q.start : q.start + (Math.max(x, q.x0 - 400) - q.x0) / (q.x1 - q.x0) * (q.end - q.start); return t; }
function dDateFor(old, t) { const m = /T(\d\d:\d\d)(?::\d\d(?:\.\d+)?)?(Z|[+-]\d\d:\d\d)$/.exec(old), z = m?.[2] || '+07:00', off = z === 'Z' ? 0 : (z[0] === '-' ? -1 : 1) * (+z.slice(1, 3) * 60 + +z.slice(4, 6)); return new Date(t + off * 60000).toISOString().slice(0, 10) + 'T' + (m?.[1] || '08:00') + ':00' + z; }   // the day under the pointer, the hour stays

// ---------- pointer ----------
function diaAttach(doc, editing) {
  doc.addEventListener('pointerdown', () => { commitField(); closeInline(true); closeMenus(); $('diaPv').contentWindow.focus(); }, true); doc.addEventListener('keydown', dKey, true);
  const follow = frameLinks($('diaPv'), doc, editing, diaAd, (ev) => { const h = dHit(ev); return h?.t === 'node' ? h.id : ''; }); if (!editing) return;
  const st = doc.createElement('style'); st.textContent = D_CSS; doc.head.appendChild(st);
  doc.addEventListener('contextmenu', (ev) => { ev.preventDefault(); dMenu(ev); });
  doc.addEventListener('pointerdown', (ev) => {
    if (!diaFrame.svg || dDrag) return; if (ev.button === 1) { ev.preventDefault(); diaFrame.pan(ev); return; } if (ev.button !== 0) return;
    const h = dHit(ev), [x, y] = diaFrame.point(ev), now = Date.now(); ev.preventDefault(); if (h?.t === 'node' && goKey(ev) && follow(h.id, ev, true)) return;   // Cmd or Ctrl + click goes to the linked tab
    const key = h ? [h.t, h.id ?? h.k ?? '', h.i ?? ''].join(':') : 'bg:' + Math.round(x / 8) + ':' + Math.round(y / 8);
    if (dLast.key === key && now - dLast.t < 450 && !dConn && (!h || ['node', 'edge', 'part'].includes(h.t))) { dLast = { key: '', t: 0 }; h ? dRename(h) : dAddAt(x, y); return; } dLast = { key, t: now };
    if (!h) { if (dSel || dFrom) { dFrom = null; dPick(null, true); } diaFrame.pan(ev); return; }
    try { doc.documentElement.setPointerCapture(ev.pointerId); } catch (e) { /* synthetic events have no capture */ }
    if (h.t === 'conn') { dDrag = { t: 'conn', from: dOne(), side: h.side }; return; } if (h.t === 'tip') { dDrag = { t: 'tip', id: dSel.id, end: h.end }; return; } if (h.t === 'end') { dDrag = { t: 'end', id: dOne(), x0: x }; return; }
    if (h.t === 'part') { dPick({ kind: 'part', k: h.k, i: h.i }); return; }
    if (h.t === 'edge') { dPick({ kind: 'edge', id: h.id }); if (D.diagram_type === 'sequence') dDrag = { t: 'msg', id: h.id, x0: x, y0: y }; return; }
    if (dConn) { if (!dFrom) { dFrom = h.id; dPick({ kind: 'node', ids: [h.id] }); say('Bấm đối tượng đích'); } else { const a = dFrom; dFrom = null; dConnect(a, h.id); } return; }
    if (ev.shiftKey) { const ids = dIds(); dPick(ids.includes(h.id) ? (ids.length > 1 ? { kind: 'node', ids: ids.filter((i) => i !== h.id) } : null) : { kind: 'node', ids: [...ids, h.id] }); return; }
    if (dOne() !== h.id) dPick({ kind: 'node', ids: [h.id] }); dDrag = { t: D_MOVE[D.diagram_type], id: h.id, x0: x, y0: y };
  });
  doc.addEventListener('pointermove', (ev) => { if (!dDrag || !diaFrame.svg) return; const [x, y] = diaFrame.point(ev); if (dDrag.x0 !== undefined && !dDrag.moved && Math.hypot(x - dDrag.x0, y - (dDrag.y0 ?? y)) * diaFrame.k < 5) return; dDrag.moved = true; dDrag.to = D_DRAG[dDrag.t]?.(dDrag, x, y, ev); });
  doc.addEventListener('pointerup', () => { if (!dDrag) return; const d = dDrag; dDrag = null; dGhost(''); if (d.moved && diaFrame.svg && d.to) d.to(); });
  doc.addEventListener('pointercancel', () => { dDrag = null; dGhost(''); });
}
const D_MOVE = { architecture: 'cell', class: 'cell', workflow: 'cell', dataflow: 'cell', sequence: 'col', tree: 'branch', lifecycle: 'fixed', timeline: 'date', waterfall: 'span' };
const nodeUnder = (x, y, but) => { for (const [id, b] of dBoxes) if (id !== but && x >= b.x && x <= b.x + b.width && y >= b.y && y <= b.y + b.height) return id; return ''; };
const ghostOn = (id, pad = 5) => { const b = dBox(id); return b ? `<rect x="${b.x - pad}" y="${b.y - pad}" width="${b.width + 2 * pad}" height="${b.height + 2 * pad}" rx="10" fill="none" stroke="${ACCENT}" stroke-width="3"/>` : ''; };
/* while dragging: draw the preview and return what letting go will do */
const D_DRAG = {
  cell(d, x, y) {
    const n = dNode(d.id), b = dBox(d.id); if (Core.isFree(n)) { const dx = x - d.x0, dy = y - d.y0; dGhost(ghostBox(b.x + dx, b.y + dy, b.width, b.height)); return () => dEdit((q) => Core.shiftNode(q, d.id, dx, dy)); }
    const c = dCellAt(x, y, D.diagram_type === 'class'), cx = c.g.x(c.x), cy = c.g.y(c.y), w = Math.max(b.width, 60), h = Math.max(b.height, 40); dGhost(ghostBox(cx - w / 2, cy - h / 2, w, h)); return () => dMoveTo(d.id, c.x, c.y);
  },
  fixed() { return () => say('archify tự xếp chỗ cho các trạng thái. Đổi thứ tự ở mục "Đường chính" trong bảng bên phải.'); },
  col(d, x) { const rest = D.participants.filter((p) => p.id !== d.id), at = rest.filter((p) => midOf(dBox(p.id))[0] < x).length, b = dBox(d.id), L = rest[at - 1] && dBox(rest[at - 1].id), R1 = rest[at] && dBox(rest[at].id), gx = L && R1 ? (L.x + L.width + R1.x) / 2 : L ? L.x + L.width + 14 : R1.x - 14; dGhost(`<rect x="${gx - 2}" y="${b.y - 8}" width="4" height="${b.height + 60}" rx="2" fill="${ACCENT}"/>`); return () => dEdit((q) => (Core.putAt(q, d.id, at) ? d.id : false)); },
  msg(d, x, y) { const rest = D.messages.filter((m) => m.id !== d.id), at = rest.filter((m) => m.y < y).length, up = rest[at - 1]?.y, dn = rest[at]?.y, gy = up !== undefined && dn !== undefined ? (up + dn) / 2 : up !== undefined ? up + 14 : dn - 14, [, , w] = (diaFrame.svg.getAttribute('viewBox') || '0 0 900 0').split(/\s+/).map(Number); dGhost(`<rect x="60" y="${gy - 2}" width="${w - 120}" height="4" rx="2" fill="${ACCENT}"/>`); return () => dEdit((q) => (Core.putAt(q, d.id, at) ? d.id : false)); },
  branch(d, x, y) {
    const to = nodeUnder(x, y, d.id); if (!to || Core.branchOf(D, d.id).includes(to)) { dGhost(ghostTag(x, y - 6, 'Thả lên một nút khác')); return null; } const b = dBox(to), right = D.layout?.direction === 'right', f = right ? (y - b.y) / b.height : (x - b.x) / b.width, n = dNode(to), side = n.parent && f < .25 ? -1 : n.parent && f > .75 ? 1 : 0;
    if (!side) { dGhost(ghostOn(to) + ghostTag(b.x + b.width / 2, b.y - 4, 'Vào nhánh con')); return () => dEdit((q) => Core.moveUnder(q, d.id, to, '')); } const bro = D.nodes.filter((q) => q.parent === n.parent && q.id !== d.id), i = bro.findIndex((q) => q.id === to), before = side < 0 ? to : bro[i + 1]?.id || '';
    dGhost(right ? `<rect x="${b.x}" y="${side < 0 ? b.y - 7 : b.y + b.height + 3}" width="${b.width}" height="4" rx="2" fill="${ACCENT}"/>` : `<rect x="${side < 0 ? b.x - 7 : b.x + b.width + 3}" y="${b.y}" width="4" height="${b.height}" rx="2" fill="${ACCENT}"/>`); return () => dEdit((q) => Core.moveUnder(q, d.id, n.parent, before));
  },
  date(d, x, y) { const n = dNode(d.id), r = dPart?.report; if (!r?.segments?.length) return null; const e = r.events.find((q) => q.id === d.id), t = dTimeAt(e.x + x - d.x0), at = dDateFor(n.at, t), lane = (r.lanes || []).find((l) => y >= l.y && y <= l.y + l.height)?.id, b = dBox(d.id); dGhost(ghostBox(b.x + x - d.x0, b.y + y - d.y0, b.width, b.height) + ghostTag(b.x + x - d.x0 + b.width / 2, b.y + y - d.y0, Core.viDate(at))); return () => dEdit((q) => { const m = Core.nodeOf(q, d.id); m.at = at; if (lane && q.lanes) m.lane = lane; return d.id; }); },
  span(d, x) { const r = dRow(d.id), k = dPart.report.pxPerUnit, s = Math.max(0, dSnap(r.start + (x - d.x0) / k)), e = s + (r.end - r.start); return dSpanTo(d.id, r, s, e, k); },
  end(d, x) { const r = dRow(d.id), k = dPart.report.pxPerUnit, e = Math.max(r.start + dStepOf(), dSnap(r.start + (x - r.x0) / k)); return dSpanTo(d.id, r, r.start, e, k); },
  conn(d, x, y) { const [ax, ay] = sidePoint(dBox(d.from), d.side), to = nodeUnder(x, y, d.from); dGhost((to ? ghostOn(to) : '') + ghostLine(ax, ay, x, y)); return () => (to ? dConnect(d.from, to, d.side) : dAddAt(x, y, d.from)); },
  tip(d, x, y) { const e = dEdge(d.id), p = dPaths.get(d.id), o = p.getPointAtLength(d.end === 'from' ? p.getTotalLength() : 0), to = nodeUnder(x, y, d.end === 'from' ? e.to : e.from); dGhost((to ? ghostOn(to) : '') + ghostLine(o.x, o.y, x, y)); return () => (to ? dEdit((q) => Core.setEnd(q, d.id, d.end, to)) : say('Thả lên một đối tượng để đổi chỗ nối')); },
};
const dStepOf = () => { const w = dPart?.report?.wall || 1, p = 10 ** Math.floor(Math.log10(w / 100)); return w / 100 / p >= 5 ? p * 10 : w / 100 / p >= 2 ? p * 5 : p; }, dSnap = (v) => +(Math.round(v / dStepOf()) * dStepOf()).toPrecision(10);
const dSpanTo = (id, r, s, e, k) => { const x0 = r.x0 + (s - r.start) * k, u = D.meta?.unit || 'ms', f = (v) => Core.fmtNum(v, 3); dGhost(ghostBox(x0, r.y - 14, Math.max(3, (e - s) * k), 20) + ghostTag(x0 + (e - s) * k / 2, r.y - 16, `${f(s)} đến ${f(e)} ${u}`)); return () => dEdit((q) => Core.shiftSpan(q, id, s, e)); };
function dAddAt(x, y, from) {   // double-click on an empty place, or a line dropped there
  const o = from ? { near: from } : { near: '', link: false }; if (Core.onGrid(D) && !Core.nodesOf(D).some(Core.isFree)) { const c = dCellAt(x, y); o.cell = [c.x, c.y]; }
  else if (D.diagram_type === 'timeline' && dPart?.report?.segments?.length) { const last = D.events[D.events.length - 1]; o.at = dDateFor(last?.at || '', dTimeAt(x)); o.lane = (dPart.report.lanes || []).find((l) => y >= l.y && y <= l.y + l.height)?.id; } else if (!from) o.near = dNear(); return dAdd(o);
}

// ---------- typing on the picture ----------
function dRename(h) {
  if (!diaFrame.svg || !diaFrame.editing) return; const box = (b) => diaFrame.toClient(b), k = diaFrame.k;
  if (h.t === 'node') {
    const n = dNode(h.id), b = dBox(h.id); if (!n || !b) return; const keys = D.diagram_type === 'tree' ? { minWidth: 150 } : {};
    if (h.list) { const ops = h.list === 'methods'; inlineEdit(box(b), Core.memberLines(n[h.list], ops), { lines: true, align: 'left', mono: true, minWidth: 260, minHeight: 90, placeholder: ops ? '+ tên(tham số): kiểu trả về' : '+ tên: kiểu', caret: 'end' }, (v) => { if (v !== null) dEdit((d) => { const q = Core.nodeOf(d, h.id), all = Core.readMembers(v, q[h.list], ops); if (all.length) q[h.list] = all; else delete q[h.list]; }); }); return; }
    const small = D.diagram_type === 'class' ? { ...b, height: Math.min(b.height, 40) } : D.diagram_type === 'waterfall' ? { ...b, width: Math.min(b.width, 260) } : b;
    inlineEdit(box(small), Core.wordsOf(D, n), { fs: 13 * k, minWidth: 170, minHeight: 34, placeholder: 'Tên, Shift + Enter để thêm dòng phụ', ...keys }, async (v, after) => {
      if (v !== null && v !== Core.wordsOf(D, dNode(h.id) || n)) await dEdit((d) => Core.setWords(d, h.id, v)); if (!dNode(h.id)) return;
      if (after === 'tab' && D.diagram_type !== 'timeline') { dPick({ kind: 'node', ids: [h.id] }); dAdd({ near: h.id }); } else $('diaPv').contentWindow?.focus();
    }); return;
  }
  if (h.t === 'edge') {
    const e = dEdge(h.id), p = dPaths.get(h.id); if (!e || !p) return; const lab = dSvgAll('g[data-edge-id] text, text[data-edge-id]').find((t) => t.closest('[data-edge-id]').dataset.edgeId === h.id), m = p.getPointAtLength(p.getTotalLength() / 2), b = lab ? boxIn(lab) : { x: m.x - 50, y: m.y - 10, width: 100, height: 20 };
    inlineEdit(box(b), e.label || '', { minWidth: 150, minHeight: 28, placeholder: 'Nhãn đường nối' }, (v) => { if (v !== null && v.trim() !== (e.label || '')) dEdit((d) => { const q = Core.edgeOf(d, h.id), t = v.trim(); if (t) q.label = t; else delete q.label; }); $('diaPv').contentWindow?.focus(); }); return;
  }
  const q = D[h.k]?.[h.i], key = h.k === 'cards' ? 'title' : 'label'; if (!q || !(key in q) && h.k === 'activations') return; const f = dFrames.find((x) => D_FRAME[x.kind] === h.k && x.i === h.i), said = plainText(q[key]).replace(/\s+/g, ''), t = dSvgAll('text').find((x) => plainText(x.textContent).replace(/\s+/g, '').endsWith(said)), b = t ? boxIn(t) : f ? { x: f.x + 8, y: f.y + 6, width: 140, height: 20 } : null; dPick({ kind: 'part', k: h.k, i: h.i }); if (!b) return;
  inlineEdit(box(b), q[key], { minWidth: 170, minHeight: 28 }, (v) => { if (v !== null && v.trim() && v.trim() !== q[key]) dEdit((d) => { d[h.k][h.i][key] = v.trim(); }); });
}

// ---------- menu and keyboard ----------
const diaAd = { own: (id) => D.links?.[id], map: () => Core.linkMap(D), set: (id, v) => dEdit((d) => { Core.setLinks(d, id, v); return id; }), name: (id) => dName(id) };
function dMenu(ev) {
  const h = dHit(ev), [x, y] = diaFrame.point(ev), f = $('diaPv').getBoundingClientRect(), at = [f.left + ev.clientX, f.top + ev.clientY], type = D.diagram_type, t = Core.TYPES[type];
  if (h?.t === 'node' && !dIds().includes(h.id)) dPick({ kind: 'node', ids: [h.id] }); else if (h?.t === 'edge') dPick({ kind: 'edge', id: h.id }); else if (h?.t === 'part') dPick({ kind: 'part', k: h.k, i: h.i });
  if (h?.t === 'node') { const n = dNode(h.id), kids = Core.nodesOf(D).some((q) => q.parent === h.id), many = dIds().length > 1; popAt(...at, [['Sửa tên', () => dRename({ t: 'node', id: h.id }), { off: many }], type === 'tree' ? ['Thêm nhánh con', () => dAdd({ near: h.id })] : t.edges && type !== 'sequence' ? [`Thêm ${t.noun} nối tiếp`, () => dAdd({ near: h.id })] : null, type === 'tree' && n.parent ? ['Thêm nhánh cùng cấp', () => dAdd({ near: h.id, side: 'after' })] : null, kids && type === 'tree' ? [n.collapsed ? 'Mở nhánh này' : 'Thu gọn nhánh này', () => dEdit((d) => { const q = Core.nodeOf(d, h.id); if (q.collapsed) delete q.collapsed; else q.collapsed = true; })] : null, '-', ...(many ? [] : [...linkMenu(diaAd, h.id), '-']), ['Nhân đôi', dDup, { off: many }], ['Sao chép', dCopy], ['Dán', dPaste, { off: !dClip }], '-', kids && n.parent ? ['Xóa, giữ lại nhánh con', () => dDelete(true)] : null, [kids && type === 'tree' ? 'Xóa cả nhánh' : 'Xóa', () => dDelete(), { danger: true }]]); return; }
  if (h?.t === 'edge') { popAt(...at, [['Sửa nhãn', () => dRename(h)], ['Đảo chiều', () => dFlip(h.id)], ...D_VARIANTS.filter(([v]) => type === 'sequence' || v !== 'return').filter(() => type !== 'class').map(([v, n]) => [n, () => dEdit((d) => { const q = Core.edgeOf(d, h.id); if (v) q.variant = v; else delete q.variant; }), { on: (dEdge(h.id).variant || '').replace('default', '') === v }]), '-', ['Xóa', () => dDelete(), { danger: true }]]); return; }
  if (h?.t === 'part') { popAt(...at, [['Sửa tên', () => dRename(h)], ...(['lanes', 'stages'].includes(h.k) ? [['Chuyển lên trước', () => dMovePart(-1), { off: !h.i }], ['Chuyển ra sau', () => dMovePart(1), { off: h.i >= D[h.k].length - 1 }], [`Thêm ${Core.PART_VI[h.k]}`, () => dAddPart(h.k)]] : []), '-', ['Xóa', () => dDelete(), { danger: true }]]); return; }
  popAt(...at, [[`Thêm ${t.noun} ở đây`, () => dAddAt(x, y)], ...Core.PARTS[type].map((k) => ['Thêm ' + Core.PART_VI[k], () => dAddPart(k)]), '-', ['Dán', dPaste, { off: !dClip }], ['Vừa khung', zoomFit]]);
}
const D_VARIANTS = [['', 'Nét liền'], ['emphasis', 'Nhấn mạnh'], ['security', 'Cảnh báo'], ['dashed', 'Nét đứt'], ['return', 'Phản hồi']];
const dFlip = (id) => dEdit((d) => { const e = Core.edgeOf(d, id), [a, b] = [e.from, e.to]; if (d.diagram_type !== 'sequence' && Core.edgesOf(d).some((q) => q !== e && q.from === b && q.to === a)) throw new Error('đã có đường nối theo chiều ngược lại'); plainLine(e); e.from = b; e.to = a; return id; });
async function dMovePart(step) { const { k, i } = dSel, to = i + step; if (await dEdit((d) => Core.movePart(d, k, i, to))) dPick({ kind: 'part', k, i: to }); }
function dWalk(dx, dy) {   // the nearest object that way
  const from = dOne() && dBox(dOne()); if (!from) { const n = Core.nodesOf(D)[0]; if (n) dPick({ kind: 'node', ids: [n.id] }); return; } const [cx, cy] = midOf(from); let best = null;
  for (const [id, b] of dBoxes) { if (id === dOne()) continue; const [x, y] = midOf(b), along = (x - cx) * dx + (y - cy) * dy, off = Math.abs((x - cx) * dy) + Math.abs((y - cy) * dx); if (along < 6) continue; const cost = along + off * 2.2; if (!best || cost < best[1]) best = [id, cost]; } if (best) dPick({ kind: 'node', ids: [best[0]] });
}
function dNudge(dx, dy) {   // Alt + arrow: one cell, one place, one day
  const id = dOne() || (dSel?.kind === 'edge' ? dSel.id : ''), type = D.diagram_type; if (!id) return; const n = dNode(id);
  if (n && Core.onGrid(D)) { if (Core.isFree(n)) dEdit((d) => Core.shiftNode(d, id, dx * 10, dy * 10)); else { const [x, y] = Core.cellOf(D, n); if (x + dx < 0 || y + dy < 0) return; dMoveTo(id, x + dx, y + dy); } }
  else if (type === 'timeline' && n) { if (dx) dEdit((d) => { const q = Core.nodeOf(d, id); q.at = Core.addDays(q.at, dx) || q.at; }); else if (D.lanes) { const i = D.lanes.findIndex((l) => l.id === n.lane) + dy; if (D.lanes[i]) dEdit((d) => { Core.nodeOf(d, id).lane = d.lanes[i].id; }); } }
  else if (type === 'waterfall' && n && dx) { const r = dRow(id), s = dStepOf() * dx; if (r && r.start + s >= 0) dEdit((d) => Core.shiftSpan(d, id, r.start + s, r.end + s)); } else if (type === 'lifecycle' && n) { if (dx) dEdit((d) => (Core.moveMain(d, id, dx) ? id : false)); } else dEdit((d) => (Core.reorder(d, id, dx + dy) ? id : false));
}
function dKey(ev) {
  if (tab !== 'dia' || typing()) return; if (commonKeys(ev)) return; if (mode !== 'edit') return;
  const mod = ev.ctrlKey || ev.metaKey, key = ev.key.toLowerCase(), arrows = { arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, -1], arrowdown: [0, 1] }, take = () => { ev.preventDefault(); ev.stopPropagation(); };
  if (ev.key === 'Escape') { if (dDrag || dConn || dFrom || dSel) take(); if (dDrag) { dDrag = null; dGhost(''); } else if (dConn || dFrom || dSel) { dConn = false; dFrom = null; dPick(null, true); say(''); } }
  else if ((ev.key === 'Delete' || ev.key === 'Backspace') && dSel) { take(); dDelete(); } else if (mod && key === 'a') { take(); dPick({ kind: 'node', ids: Core.nodesOf(D).map((n) => n.id) }); } else if (mod && key === 'c') { take(); dCopy(); } else if (mod && key === 'x') { take(); if (dCopy()) dDelete(); } else if (mod && key === 'v') { take(); dPaste(); } else if (mod && key === 'd') { take(); dDup(); }
  else if (mod || (ev.altKey && !arrows[key])) return; else if (arrows[key]) { take(); ev.altKey ? dNudge(...arrows[key]) : dWalk(...arrows[key]); }
  else if (ev.key === 'Tab' && dOne()) { take(); dAdd(); } else if (ev.key === 'F2' || (ev.key === 'Enter' && dSel)) { take(); if (dSel?.kind === 'edge') dRename({ t: 'edge', id: dSel.id }); else if (dSel?.kind === 'part') dRename({ t: 'part', k: dSel.k, i: dSel.i }); else if (dOne()) { if (ev.key === 'Enter' && D.diagram_type === 'tree' && dNode(dOne()).parent) dAdd({ side: 'after' }); else dRename({ t: 'node', id: dOne() }); } }
}
document.addEventListener('keydown', dKey);

// ---------- side panel ----------
const dAt = (o, path) => path.split('.').reduce((q, k) => (q === undefined || q === null ? undefined : q[k]), o);
function dPut(o, path, v) { const ks = path.split('.'), last = ks.pop(), at = ks.reduce((q, k) => (q[k] && typeof q[k] === 'object' ? q[k] : (q[k] = {})), o); if (v === '' || v === undefined || v === null) delete at[last]; else at[last] = v; if (path === 'meta.legend.mode' && o.meta.legend && !Object.keys(o.meta.legend).length) delete o.meta.legend; }
const D_CELL = new Set(['row', 'col', 'lane', 'stage']);
function dField(k, key, q, f) {   // one labelled control; data-df finds it again after a redraw and tells what it belongs to
  const v = Core.readField(D, q, f, k), a = `data-df="${esc(k + '|' + key + '|' + f.name)}"`, lab = `<label>${esc(f.label)}</label>`;
  if (f.kind === 'boolean') return `<label class="ck"><input type="checkbox" ${a}${v ? ' checked' : ''}> ${esc(f.label)}</label>`;
  if (f.kind === 'enum') return lab + `<select ${a}>${optList([...(f.required ? [] : [['', '(mặc định)']]), ...f.enum], q[f.name] ?? '')}</select>`;
  if (f.kind === 'ref') return lab + `<select ${a}>${optList([...(f.required ? [] : [['', '(không)']]), ...Core.refList(D, f).filter(([id]) => id !== key)], q[f.name] ?? '')}</select>`;
  if (f.kind === 'list' && f.item === 'ref') return lab + `<div class="pickl">${Core.refList(D, f).map(([id, t]) => `<label class="ck"><input type="checkbox" data-dl="${esc(k + '|' + key + '|' + f.name + '|' + id)}"${(q[f.name] || []).includes(id) ? ' checked' : ''}> ${esc(t)}</label>`).join('')}</div>`;
  if (f.name === 'attributes' || f.name === 'methods') return lab + `<textarea ${a} class="mono" spellcheck="false" placeholder="${f.name === 'methods' ? '+ ghi sổ(kỳ): Bút toán' : '+ số tiền: Tiền'}">${esc(v)}</textarea>`;
  if (f.kind === 'text' || (f.kind === 'list' && f.item === 'string')) return lab + `<textarea ${a} class="short">${esc(v)}</textarea>`;
  return lab + `<input ${a} value="${esc(v)}"${f.kind === 'number' || f.kind === 'range' ? ' inputmode="decimal"' : ''}${f.kind === 'date' ? ' placeholder="31/03/2027 17:30"' : ''} autocomplete="off">`;
}
const dItem = (d, k, key) => (key === '' ? null : Core.TYPES[d.diagram_type].nodes === k ? Core.nodeOf(d, key) : Core.TYPES[d.diagram_type].edges === k ? Core.edgeOf(d, key) : d[k]?.[+key]);
function dWire(p) {
  const field = (d, k, name) => Core.fieldsOf(d, dModel(d), k).find((f) => f.name === name) || dModel(d).collections.find((c) => c.path === k).fields.find((f) => f.name === name);
  p.querySelectorAll('[data-df]').forEach((el) => { el.addEventListener('change', () => { const [k, key, name] = el.dataset.df.split('|'), v = el.type === 'checkbox' ? (el.checked ? '1' : '') : el.value; dEdit((d) => {
    const q = dItem(d, k, key), f = field(d, k, name); if (!q) return false; if (name === 'parent') { Core.moveUnder(d, key, v || undefined, ''); return key; } if (k === Core.TYPES[d.diagram_type].edges && (name === 'from' || name === 'to')) return Core.setEnd(d, key, name, v);
    if (k === Core.TYPES[d.diagram_type].nodes && Core.onGrid(d) && D_CELL.has(name) && !Core.isFree(q)) { const c = Core.cellOf(d, q), axis = name === 'col' || name === 'stage' ? 0 : 1; c[axis] = name === 'lane' ? d.lanes.findIndex((l) => l.id === v) : name === 'stage' ? +v : (Core.parseNum(v) || 1) - 1; return Core.moveNode(d, key, c[0], c[1]); }
    if (lineKeys.includes(name)) delete q._way; Core.writeField(d, q, f, v, k); }); }); });
  p.querySelectorAll('[data-dl]').forEach((el) => { el.onchange = () => { const [k, key, name, id] = el.dataset.dl.split('|'); dEdit((d) => { const q = dItem(d, k, key), all = q[name] || []; q[name] = el.checked ? [...all, id] : all.filter((x) => x !== id); if (!q[name].length) throw new Error('vùng bao phải có ít nhất một mục'); }); }; });
}
function dForm(k, key, q, skip = []) {
  const main = Core.fieldsOf(D, dModel(), k).filter((f) => !skip.includes(f.name)), more = dModel().collections.find((c) => c.path === k).fields.filter((f) => f.adv && !skip.includes(f.name)); return main.map((f) => dField(k, key, q, f)).join('') + (more.length ? `<details class="sec"><summary>Tùy chọn khác</summary>${more.map((f) => dField(k, key, q, f)).join('')}</details>` : '');
}
const D_HINT = () => `<details class="sec"><summary>Thao tác nhanh</summary><div class="hint">${{
  tree: '<b>Tab</b> thêm nhánh con, <b>Enter</b> thêm nhánh cùng cấp, <b>F2</b> hoặc nhấp đúp để sửa tên. <b>Kéo</b> một nút thả vào giữa nút khác để chuyển nhánh, thả vào mép để đổi thứ tự.', timeline: '<b>Kéo</b> một mốc sang ngang để đổi ngày, lên xuống để đổi làn. Nhấp đúp chỗ trống để thêm mốc ở ngày đó. Giờ 08:00 được hiểu là cả ngày.', waterfall: '<b>Kéo</b> thanh để dời thời gian, kéo chấm xanh ở đuôi thanh đang chọn để đổi thời lượng.', sequence: '<b>Kéo chấm xanh</b> từ một bên sang bên khác để thêm thông điệp, <b>kéo</b> thông điệp lên xuống để đổi thứ tự, kéo ô tên để đổi chỗ các bên.', lifecycle: 'archify tự xếp chỗ: đường chính nằm ngang, các trạng thái khác nằm dưới. <b>Kéo chấm xanh</b> để nối, <b>Tab</b> thêm trạng thái tiếp theo.',
}[D.diagram_type] || '<b>Kéo</b> một ô sang chỗ khác, thả lên ô đã có thì hai ô đổi chỗ. <b>Kéo chấm xanh</b> để nối, thả ra chỗ trống để thêm ô mới đã nối sẵn. <b>Tab</b> thêm ô tiếp theo.'} Nhấp đúp để sửa chữ, chuột phải để xem các lệnh. <b>Alt + mũi tên</b> dời đối tượng, <b>Cmd hoặc Ctrl + D</b> nhân đôi.</div></details>`;
function dPanel() { if (tab === 'dia') paintSide(dPanel0); }
function dPanel0() {
  const p = $('side'), t = Core.TYPES[D.diagram_type], type = D.diagram_type; if (mode === 'view') { p.innerHTML = `<h3>${esc(D.meta?.title || '')}</h3><div class="hint">Đang xem trang hoàn chỉnh của archify, có sẵn thu phóng, tìm, lọc và xuất ảnh. Bấm đối tượng có dấu tròn màu để mở sơ đồ liên kết. Chọn <b>Sửa</b> trên thanh công cụ để quay lại chỉnh sửa.</div>`; return; }
  const ids = dIds();
  if (ids.length > 1) { p.innerHTML = `<h3>Đã chọn ${ids.length} ${esc(t.noun)}</h3><div class="hint">${ids.map((id) => esc(dName(id))).join('; ')}</div>${t.field && type !== 'waterfall' ? dKindSelect(t) : ''}<div class="row"><button id="dCopyB">Sao chép</button>${type === 'architecture' ? '<button id="dWrap">Bao trong một vùng</button>' : ''}<button id="dDelB" class="dangerb">Xóa</button></div>${D_HINT()}`; $('dCopyB').onclick = dCopy; $('dDelB').onclick = () => dDelete(); if ($('dWrap')) $('dWrap').onclick = () => dAddPart('boundaries'); if ($('dKind')) $('dKind').onchange = () => { const v = $('dKind').value; if (v) dEdit((d) => { for (const id of ids) Core.nodeOf(d, id)[t.field] = v; }); }; return; }
  if (ids.length) {
    const id = ids[0], n = dNode(id), k = t.nodes, main = type === 'lifecycle' ? D.mainPath.indexOf(id) : -1, order = ['tree', 'sequence', 'waterfall'].includes(type), skip = type === 'tree' && !n.parent ? ['parent'] : [];
    p.innerHTML = `<h3>${esc(upFirst(t.noun))}</h3>${dForm(k, id, n, skip)}${type === 'lifecycle' ? `<label>Đường chính</label><div class="row tight"><label class="ck"><input type="checkbox" id="dMain"${main >= 0 ? ' checked' : ''}> nằm trên đường chính</label><button id="dML" title="Sớm hơn"${main > 0 ? '' : ' disabled'}>←</button><button id="dMR" title="Muộn hơn"${main >= 0 && main < D.mainPath.length - 1 ? '' : ' disabled'}>→</button></div>` : ''}${order ? `<label>Thứ tự</label><div class="row tight"><button data-ord="-1">${type === 'sequence' ? '← Sang trái' : '↑ Lên trước'}</button><button data-ord="1">${type === 'sequence' ? 'Sang phải →' : '↓ Ra sau'}</button></div>` : ''}
      ${linkField(diaAd, id)}
      <div class="row">${type === 'tree' ? '<button id="dKid">＋ Nhánh con</button>' : ''}<button id="dDupB"${type === 'tree' && !n.parent ? ' disabled' : ''}>Nhân đôi</button><button id="dDelB" class="dangerb"${type === 'tree' && !n.parent ? ' disabled' : ''}>Xóa</button></div>${D_HINT()}`;
    dWire(p); $('dDelB').onclick = () => dDelete(); $('dDupB').onclick = dDup; if ($('dKid')) $('dKid').onclick = () => dAdd({ near: id }); p.querySelectorAll('[data-ord]').forEach((b) => { b.onclick = () => dEdit((d) => (Core.reorder(d, id, +b.dataset.ord) ? id : false)); });
    if ($('dMain')) { $('dMain').onchange = () => { const on = $('dMain').checked; dEdit((d) => Core.setMain(d, id, on)); }; $('dML').onclick = () => dEdit((d) => (Core.moveMain(d, id, -1) ? id : false)); $('dMR').onclick = () => dEdit((d) => (Core.moveMain(d, id, 1) ? id : false)); }
    bindLinkField(p, diaAd, id); return;
  }
  if (dSel?.kind === 'edge') {
    const id = dSel.id, e = dEdge(id), i = Core.edgesOf(D).indexOf(e); p.innerHTML = `<h3>${esc(upFirst(dModel().edgeNoun || 'đường nối'))}</h3>${dForm(t.edges, id, e)}${type === 'sequence' ? `<label>Thứ tự: thông điệp ${i + 1} trên ${D.messages.length}</label><div class="row tight"><button data-ord="-1"${i ? '' : ' disabled'}>↑ Lên trước</button><button data-ord="1"${i < D.messages.length - 1 ? '' : ' disabled'}>↓ Ra sau</button></div>` : ''}<div class="row"><button id="dRev">Đảo chiều</button>${type !== 'sequence' && type !== 'lifecycle' ? '<button id="dAuto" title="Bỏ cạnh nối và kiểu đường đã chọn, để archify tự tìm đường">Tự tìm đường</button>' : ''}<button id="dDelB" class="dangerb">Xóa</button></div>${D_HINT()}`;
    dWire(p); $('dDelB').onclick = () => dDelete(); $('dRev').onclick = () => dFlip(id); if ($('dAuto')) $('dAuto').onclick = () => dEdit((d) => { plainLine(Core.edgeOf(d, id)); return id; }); p.querySelectorAll('[data-ord]').forEach((b) => { b.onclick = () => dEdit((d) => (Core.reorder(d, id, +b.dataset.ord) ? id : false)); }); return;
  }
  if (dSel?.kind === 'part') {
    const { k, i } = dSel, q = D[k][i], line = k === 'lanes' || k === 'stages' || k === 'cards'; p.innerHTML = `<h3>${esc(upFirst(Core.PART_VI[k]))}</h3>${dForm(k, i, q)}<div class="row">${line ? `<button data-mv="-1"${i ? '' : ' disabled'}>← Trước</button><button data-mv="1"${i < D[k].length - 1 ? '' : ' disabled'}>Sau →</button>` : ''}<button id="dMore">＋ Thêm ${esc(Core.PART_VI[k])}</button><button id="dDelB" class="dangerb">Xóa</button></div>${D_HINT()}`;
    dWire(p); $('dDelB').onclick = () => dDelete(); $('dMore').onclick = () => dAddPart(k); p.querySelectorAll('[data-mv]').forEach((b) => { b.onclick = () => dMovePart(+b.dataset.mv); }); return;
  }
  dDocPanel(p, t);
}
const dKindSelect = (t) => { const f = dModel().collections.find((c) => c.path === t.nodes).fields.find((q) => q.name === t.field); return `<label>${esc(f.label)}</label><select id="dKind">${optList([['', '(giữ nguyên)'], ...f.enum], '')}</select>`; };
function dDocPanel(p, t) {   // nothing selected: the diagram itself
  const m = dModel(), named = D.meta?.legend?.mode === 'hidden' ? [] : Core.legendOf(D), count = [`${Core.nodesOf(D).length} ${t.noun}`, t.edges ? `${Core.edgesOf(D).length} đường nối` : ''].filter(Boolean).join(', ');
  p.innerHTML = `<h3>${esc(m.label)}</h3><div class="hint">${esc(count)}. Chọn một đối tượng trên hình để sửa chi tiết ở đây.</div><label>Tiêu đề</label><input data-ds="meta.title" value="${esc(D.meta?.title || '')}">
    ${m.settings.filter((s) => s.path === 'meta.subtitle').map(dSetting).join('')}${Core.PARTS[D.diagram_type].map((k) => `<label>${esc(m.collections.find((c) => c.path === k).label)}</label><div class="plist">${(D[k] || []).map((q, i) => `<button type="button" data-part="${k}|${i}">${esc(q.label || q.title || (q.participant ? dName(q.participant) : '…'))}</button>`).join('')}<button type="button" class="add" data-padd="${k}">＋ Thêm</button></div>`).join('')}
    <details class="sec"><summary>Cách trình bày</summary>${m.settings.filter((s) => s.path !== 'meta.subtitle').map(dSetting).join('')}${named.length ? `<label>Tên trong chú giải</label>${named.map((q) => `<input data-lg="${esc(q.kind)}" value="${esc(q.label)}" placeholder="${esc(q.name)}" title="Để trống để dùng lại tên có sẵn">`).join('')}` : ''}</details>${D_HINT()}`;
  p.querySelectorAll('[data-ds]').forEach((el) => { el.addEventListener('change', () => { const s = m.settings.find((q) => q.path === el.dataset.ds), raw = el.value.trim(); dEdit((d) => { let v = raw; if (s?.kind === 'number' && raw) { v = Core.parseNum(raw); if (v === null) throw new Error(s.label.toLowerCase() + ' phải là số'); v = clamp(v, s.min ?? 0, s.max ?? 1e6); if (s.integer) v = Math.round(v); } if (el.dataset.ds === 'meta.title' && !raw) throw new Error('tiêu đề không để trống'); if (s?.kind === 'enum' && s.auto === raw) v = ''; dPut(d, el.dataset.ds, v); }); }); });
  p.querySelectorAll('[data-lg]').forEach((el) => { el.addEventListener('change', () => { dEdit((d) => { Core.setLegend(d, el.dataset.lg, el.value); }); }); });
  p.querySelectorAll('[data-part]').forEach((b) => { b.onclick = () => { const [k, i] = b.dataset.part.split('|'); dPick({ kind: 'part', k, i: +i }); }; }); p.querySelectorAll('[data-padd]').forEach((b) => { b.onclick = () => dAddPart(b.dataset.padd); });
}
function dSetting(s) { const v = dAt(D, s.path) ?? ''; return `<label>${esc(s.label)}</label>` + (s.kind === 'enum' ? `<select data-ds="${esc(s.path)}">${optList([...(s.required ? [] : [['', '(mặc định)']]), ...s.enum], v)}</select>` : `<input data-ds="${esc(s.path)}" value="${esc(String(v).replace('.', s.kind === 'number' ? ',' : '.'))}" placeholder="${s.kind === 'number' ? 'tự động' : ''}">`); }

// ---------- the data drawer ----------
let dGridOf = '';
function dDrawer() {   // tables of everything in the diagram, and for a tree its outline
  const box = $('diaData'); box.hidden = !dOpen; $('bDGrid').classList.toggle('on', dOpen); if (!dOpen) { box.innerHTML = ''; dGrid = null; dGridOf = ''; return; }
  const tabs = [...(D.diagram_type === 'tree' ? [{ k: '#outline', label: 'Dàn ý' }] : []), ...Core.tablesOf(D, dModel())]; if (!tabs.some((q) => q.k === dTab)) dTab = tabs[0].k; const sign = D.diagram_type + '|' + dTab;
  if (dGridOf === sign && dGrid) { dRefill(); return; } dGridOf = sign; dGrid = null;
  box.innerHTML = `<div class="ddh">${tabs.map((q) => `<button type="button" data-k="${esc(q.k)}"${q.k === dTab ? ' class="on"' : ''}>${esc(q.label)}<small>${q.k[0] === '#' ? '' : (D[q.k] || []).length}</small></button>`).join('')}<span></span><button type="button" id="ddX" title="Đóng bảng dữ liệu" aria-label="Đóng">✕</button></div><div class="ddb"></div>`;
  box.querySelectorAll('[data-k]').forEach((b) => { b.onclick = () => { dGrid?.commit?.(); dTab = b.dataset.k; dDrawer(); }; }); $('ddX').onclick = () => { dGrid?.commit?.(); dOpen = false; dDrawer(); }; const host = box.querySelector('.ddb');
  if (dTab === '#outline') { host.innerHTML = '<textarea id="ddOut" class="mono" spellcheck="false" aria-label="Dàn ý của cây"></textarea><div class="hint">Mỗi dòng một nút, lùi hai dấu cách (hoặc phím Tab) cho mỗi cấp. Viết " | " để thêm dòng phụ.</div>'; const ta = $('ddOut'); ta.value = Core.treeText(D); ta.addEventListener('change', () => dEdit((d) => { Core.readTree(d, ta.value); })); ta.addEventListener('keydown', dOutKey); dGrid = { draw() { if (document.activeElement !== ta) ta.value = Core.treeText(D); } }; return; }
  const k = dTab, cols = [], read = () => { const q = Core.tableOf(D, dModel(), k); cols.splice(0, cols.length, ...q.cols); return q.rows; }; read();
  dGrid = dataGrid(host, { cols, rows: read, set: (rows) => { dEdit((d) => { Core.setTable(d, dModel(d), k, rows); }); }, pick: (r) => { if (!r || r.k === undefined) return; const t = Core.TYPES[D.diagram_type], s = k === t.nodes ? { kind: 'node', ids: [r.k] } : k === t.edges ? { kind: 'edge', id: r.k } : { kind: 'part', k, i: r.k }; dPick(s, true); } });
}
function dOutKey(ev) {   // Tab moves the lines of the selection in or out
  if (ev.key !== 'Tab') return; ev.preventDefault(); const ta = ev.target, v = ta.value, a = v.lastIndexOf('\n', ta.selectionStart - 1) + 1, z = ta.selectionEnd, part = v.slice(a, z), next = part.split('\n').map((l) => (ev.shiftKey ? l.replace(/^( {1,2}|\t)/, '') : '  ' + l)).join('\n'); ta.setRangeText(next, a, z, 'preserve'); if (a !== z) ta.setSelectionRange(part.includes('\n') ? a : ta.selectionStart, a + next.length);
}
function dRefill() { if (!dOpen) return; if (!dGrid || dGridOf !== D.diagram_type + '|' + dTab) { dDrawer(); return; } dGrid.draw(); for (const b of $('diaData').querySelectorAll('.ddh [data-k]')) { const s = b.querySelector('small'); if (s && b.dataset.k[0] !== '#') s.textContent = (D[b.dataset.k] || []).length; } }
function dFollow() {   // a pick on the picture shows its row
  if (!dOpen || !dSel || !dGrid?.select) return; const t = Core.TYPES[D.diagram_type], k = dSel.kind === 'node' ? t.nodes : dSel.kind === 'edge' ? t.edges : dSel.k; if (k !== dTab) { dTab = k; dDrawer(); } const i = dSel.kind === 'part' ? dSel.i : (D[k] || []).findIndex((q) => q.id === (dSel.kind === 'edge' ? dSel.id : dSel.ids[0])); if (i >= 0) dGrid?.select?.(i);
}

// ---------- the kind ----------
KIND.dia = {
  label: 'Sơ đồ archify', color: '#0891b2', nouns: ['đối tượng', 'đường nối', 'mục'], bar: 'barDia', stage: 'diaStage', modes: true,
  info(d) { const m = MODELS[d.diagram_type], t = Core.TYPES[d.diagram_type]; return m ? { label: m.label, color: m.color, about: m.about, nouns: [t.noun, m.edgeNoun || 'đường nối', 'mục'] } : {}; },
  blank: (type = 'tree') => clone(MODELS[type].minimal), data: () => clone(D), hist: () => ({ h: dHist, f: dFut, v: diaFrame.state() }),
  load(d, ph) { D = d; try { Core.normDiagram(D); } catch (e) { dErr = e.message; } dHist = ph?.h || []; dFut = ph?.f || []; dSel = null; dDrag = null; dConn = false; dFrom = null; dNameNext = ''; dErr = ''; dGood = null; dPart = null; dTurn++; diaFrame.clear(); diaFrame.restore(ph?.v); },
  show() { if (dPart) dShowPart(); else dDraw().then((err) => { if (err) say('archify chưa vẽ được sơ đồ này: ' + err, true); }); dNote(); dPanel(); dButtons(); if (mode === 'view') { $('diaData').hidden = true; } else dDrawer(); },
  undo: dUndo, redo: dRedo,
  items(d) { const t = Core.TYPES[d.diagram_type]; if (!t) return []; const parts = Core.PARTS[d.diagram_type].flatMap((k) => (d[k] || []).map((q, i) => [2, k + ':' + (q.id || i), JSON.stringify({ ...q, id: 0 })])); return [...(d[t.nodes] || []).map((n) => [0, n.id, JSON.stringify(n)]), ...(t.edges ? d[t.edges] || [] : []).map((e) => [1, e.id || e.from + '>' + e.to, JSON.stringify({ ...e, y: 0 })]), ...parts]; },
  nameOf(d, g, id) { const t = Core.TYPES[d.diagram_type]; if (!t) return id; if (g === 0) return Core.nameIn(d, id); if (g === 1) { const e = (d[t.edges] || []).find((q) => q.id === id || q.from + '>' + q.to === id); return e ? (e.label ? e.label + ': ' : '') + Core.nameIn(d, e.from) + ' → ' + Core.nameIn(d, e.to) : id; } const [k, i] = id.split(':'), q = (d[k] || []).find((x) => x.id === i) || d[k]?.[+i]; return (Core.PART_VI[k] || k) + ' ' + (q?.label || q?.title || ''); },
  accepts: (j) => Object.prototype.hasOwnProperty.call(Core.TYPES, j.diagram_type), json: (d) => [`.${d.diagram_type}.json`, Core.archDoc(d)],
  async read(j) { const d = Core.normDiagram(clone(j)); try { await diaPart(d); } catch (e) { throw new Error(diaExplain(e, d)); } return d; },
  async html(d) { try { return { html: (await diaPart(Core.normDiagram(d))).html, links: Core.linkMap(d) }; } catch (e) { throw new Error(diaExplain(e, d)); } },
  async pages(d, opt) { let part; try { part = await diaPart(Core.normDiagram(d)); } catch (e) { throw new Error(diaExplain(e, d)); } return [{ name: '', ...(await snapshotOf(part, opt?.links ? Core.linkMap(d) : null)), font: FONT }]; },
  links: (d) => Core.linkMap(d), relink: (d, fn) => Core.relinkMap(d, fn), reveal(ids) { revealIn(diaFrame, ids, () => { const on = ids.filter(dNode); if (!on.length) return; dPick({ kind: 'node', ids: on }, true); const b = dBox(on[0]); if (b) diaFrame.show(b); }); }, copy: () => (dCopy() ? dClip : null), paste(c) { dClip = c; dPaste(); }, shapes: async (d) => Core.diagramShapes(Core.normDiagram(d)),
  zoom: { get: () => (mode === 'edit' && diaFrame.svg ? diaFrame.k : 0), set: (k) => diaFrame.zoom(k), fit: () => diaFrame.fit() },
};
