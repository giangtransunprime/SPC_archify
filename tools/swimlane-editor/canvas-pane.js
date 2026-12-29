/* Free drawing page: state, pointer, keyboard, clipboard and operations. Everything on the page is drawn by
   Core.drawPage (core/free.mjs), the same code that writes the exports and that the MCP server uses.
   F = {meta, grid, layers, curLayer, cur, pages: [{id, name, shapes, edges}], backdrop, jumps}; F.shapes and F.edges are
   shortcuts to the page on screen. A drag changes F directly and fCommit() turns the result into one undo step, so
   Esc can always go back to fNow, the document as it was last committed. The side panel and the palette are in canvas-panel.js. */
const { SHAPE, PALETTE, ERD_ROW, RCARD, erdTop, erdH, erdRowAt, erdRowY, fieldHasNote, rotAbout, segDist, cardOf, isBox } = Core;
const mctx = document.createElement('canvas').getContext('2d');
Core.setMeasure((t, fs, bold) => { mctx.font = (bold ? '700 ' : '') + fs + 'px ' + FONT; return mctx.measureText(t).width; });

let F = null, fNow = '', fHist = [], fFut = [], fSel = new Set(), fvp = { x: 40, y: 40, k: 1, fresh: true }, fSeq = 1;
let fMapS = new Map(), fMapE = new Map(), fPts = new Map(), fElS = new Map(), fElE = new Map();   // shapes and lines by id, the points of every drawn line, the drawn elements
let fClip = null, fSpace = false, fDrag = null, fPin = null, fHover = null, fHoverRow = null, fHoverEdge = null, fLinkMode = false, fStyle = null, fGuides = [], fPasteN = 0;
const fShape = (id) => fMapS.get(id), fEdge = (id) => fMapE.get(id), fObj = (id) => fMapS.get(id) || fMapE.get(id);
const fNewId = (p) => { let id; do id = p + fSeq++; while (fMapS.has(id) || fMapE.has(id)); return id; };
const fLayer = (o) => F.layers.find((l) => l.id === o.ly) || F.layers[0];
const fVisible = (o) => !fLayer(o).hide && !o.off, fFree = (o) => fVisible(o) && !fLayer(o).lock;   // fFree: may be picked
const fsnap = (v) => (F.grid !== false ? Math.round(v / 10) * 10 : Math.round(v));
const erdEdge = (e) => Core.isRelation(e, fShape), relColor = (e) => Core.lineColor(e, true);
const edgePts = (e) => fPts.get(e.id) || Core.edgePoints(e, fShape);
const boxOf = (s) => { const b = Core.boundsOf([s], fShape); return { x: b[0], y: b[1], w: b[2] - b[0], h: b[3] - b[1] }; };   // as it lies on the page, turned and with its label
const bdOn = () => !!F.backdrop && F.cur === 0;

// ---------- the document ----------
function fIndex() {
  fMapS = new Map(F.shapes.map((s) => [s.id, s])); fMapE = new Map(F.edges.map((e) => [e.id, e])); fPts = new Map();
  for (const o of [...F.shapes, ...F.edges]) for (const m of `${o.id}/${o.grp || ''}`.matchAll(/(?:^|\/)[neg](\d+)(?=\/|$)/g)) fSeq = Math.max(fSeq, +m[1] + 1);
}
function freeSet(doc) {
  const page = (k) => ({ get() { return this.pages[this.cur][k]; }, set(v) { this.pages[this.cur][k] = v; } });
  F = Object.defineProperties(Core.normFree(doc), { shapes: page('shapes'), edges: page('edges') }); fIndex();
}
function fTidy() {   // after a change: tables as tall as their fields, no line without its shape
  fIndex(); for (const s of F.shapes) if (s.type === 'erd') s.h = erdH(s);
  const ok = (q) => q.shape === undefined || fMapS.has(q.shape); if (!F.edges.every((e) => ok(e.a) && ok(e.b))) { F.edges = F.edges.filter((e) => ok(e.a) && ok(e.b)); fIndex(); }
  for (const e of F.edges) for (const k of ['a', 'b']) if (e[k].row !== undefined && !(fShape(e[k].shape)?.attrs || [])[e[k].row]) delete e[k].row;
}
const fSnap = () => JSON.stringify(F);
function fCommit() {   // the live change becomes one undo step; false when nothing changed
  fTidy(); const now = fSnap(); if (now === fNow) { freeDraw(); return false; }
  fHist.push(fNow); fFut = []; fNow = now; let size = 0;
  for (let i = fHist.length - 1; i >= 0; i--) { size += fHist[i].length; if (fHist.length - i > 150 || size > 8e7) { fHist.splice(0, i + 1); break; } }
  freeDraw(); freePanel(); freePages(); syncUndo(); autosave(); return true;
}
const fmut = (fn) => { fn(); return fCommit(); };
function fRestore(text) {   // the document as saved in text, on the page where it was
  const page = F.pages[F.cur].id; keepView(); freeSet(JSON.parse(text)); fNow = text; fDrag = null; fGuides = []; fSel = new Set([...fSel].filter(fObj)); if (F.pages[F.cur].id !== page) { fSel = new Set(); showView(); } else freeDraw();
  freePanel(); freePages();
}
function freeUndo() { if (!fHist.length) return; fFut.push(fNow); fRestore(fHist.pop()); autosave(); }
function freeRedo() { if (!fFut.length) return; fHist.push(fNow); fRestore(fFut.pop()); autosave(); }
function freeSelect(ids) { fSel = new Set([...ids].filter(fObj)); freeOver(); freePanel(); }

// ---------- drawing ----------
/* #freeWorld holds the page (fBody) and, above it, selection marks, handles and glow (fOver). Pointing at things
   redraws only the upper group. */
$('freeWorld').innerHTML = '<g></g><g></g>';
const [fBody, fOver] = $('freeWorld').children;
function freeView() {
  const k = fvp.k, g = F.grid !== false; $('freeWorld').setAttribute('transform', `translate(${fvp.x} ${fvp.y}) scale(${k})`);
  const step = 10 * k < 6 ? 50 * k : 10 * k; $('freeGrid').setAttribute('width', step); $('freeGrid').setAttribute('height', step); $('freeGrid').setAttribute('patternTransform', `translate(${fvp.x} ${fvp.y})`); $('freeGridRect').setAttribute('fill', g ? 'url(#freeGrid)' : 'none');
}
function freeDraw() {
  if (tab !== 'free' || !F) return; freeView(); fPts = new Map();
  fBody.innerHTML = Core.drawPage(F.pages[F.cur], F, { ui: true, backdrop: bdOn(), edges: fPts, embed: embedInfo }) + relStripes(); placeEmbeds();
  fElS = new Map([...fBody.querySelectorAll('[data-s]')].map((g) => [g.dataset.s, g])); fElE = new Map([...fBody.querySelectorAll('[data-e]')].map((g) => [g.dataset.e, g]));
  freeOver();
}
function freeDrawMoved(ids) {   // during a drag: move the pictures of the shapes, redraw only the lines they carry
  if (F.jumps || bdOn()) { freeDraw(); return; } let table = false;
  for (const id of ids) { const s = fShape(id), g = s && fElS.get(id); if (!g) continue; table ||= s.type === 'erd'; g.setAttribute('transform', `translate(${s.x} ${s.y})${s.rot ? ` rotate(${s.rot} ${s.w / 2} ${s.h / 2})` : ''}`); }
  if (table) { freeDraw(); return; }
  for (const e of F.edges) { if (!ids.has(e.id) && !ids.has(e.a.shape) && !ids.has(e.b.shape)) continue; const g = fElE.get(e.id); if (!g) continue; const pts = Core.edgePoints(e, fShape), m = Core.edgeMarkup(e, fShape, { pts }); fPts.set(e.id, pts); g.innerHTML = m.slice(m.indexOf('>') + 1, m.lastIndexOf('</g>')); }
  freeOver();
}
function relStripes() {   // coloured bar at the left of every field that takes part in a relationship, same colour as its line
  let o = ''; const used = {};
  for (const e of F.edges) { if (!fVisible(e) || !erdEdge(e)) continue; for (const k of ['a', 'b']) { const q = fShape(e[k].shape), r = e[k].row; if (!fVisible(q) || !(r >= 0)) continue; const key = q.id + ':' + r, n = used[key] = (used[key] || 0) + 1; o += `<rect x="${q.x + 1 + (n - 1) * 5}" y="${erdTop(q) + r * ERD_ROW + 2}" width="4" height="${ERD_ROW - 4}" rx="2" fill="${relColor(e)}" pointer-events="none"/>`; } }
  return o;
}
function litEdges() {   // relationships of what the user points at: a pinned field, table or line, else a hovered line or field, else the selected tables
  const rel = F.edges.filter(erdEdge), touching = (pred) => new Set(rel.filter((e) => pred(e.a) || pred(e.b)).map((e) => e.id));
  if (fPin?.edge) { if (fEdge(fPin.edge)) return new Set([fPin.edge]); fPin = null; }
  if (fPin) { if (fShape(fPin.id)) return touching((q) => q.shape === fPin.id && (fPin.row < 0 || q.row === fPin.row)); fPin = null; }
  if (fDrag || !rel.length) return null; if (fHoverEdge && fEdge(fHoverEdge)) return new Set([fHoverEdge]);
  if (fHoverRow) return touching((q) => q.shape === fHoverRow.id && q.row === fHoverRow.row);
  const set = touching((q) => fSel.has(q.shape)); for (const e of rel) if (fSel.has(e.id)) set.add(e.id); return set.size ? set : null;
}
const px = (v) => v / fvp.k;   // a length on screen, in page units
const DOT = 15, turnBy = (s, x, y) => rotAbout(s, x, y, 1);
const handleAt = (s) => { const { x, y, w, h } = s, m = { nw: [0, 0], n: [.5, 0], ne: [1, 0], e: [1, .5], se: [1, 1], s: [.5, 1], sw: [0, 1], w: [0, .5] }, out = {}; for (const [k, [a, b]] of Object.entries(m)) { if (s.type === 'erd' && k !== 'e' && k !== 'w') continue; if (k.length === 1 && s.type !== 'erd' && (a === .5 ? w : h) * fvp.k < 34) continue; const q = turnBy(s, x + w * a, y + h * b); out[k] = [q.x, q.y]; } return out; };
const turnHandle = (s) => { const q = turnBy(s, s.x + s.w + px(14), s.y - px(14)); return [q.x, q.y]; };
function dotsOf(s, row) {   // where a connector may start: {x, y, port, row}
  const g = px(DOT); if (s.type === 'erd') { const out = []; (s.attrs || []).forEach((a, i) => { if (row === undefined || row === i) for (const p of ['l', 'r']) out.push({ x: p === 'l' ? s.x - g : s.x + s.w + g, y: erdRowY(s, i), port: p, row: i }); }); if (row === undefined) for (const p of ['t', 'b']) out.push({ x: s.x + s.w / 2 + (p === 'b' ? px(24) : 0), y: p === 't' ? s.y - g : s.y + s.h + g, port: p }); return out; }
  const e = Core.below(s); return [['t', s.x + s.w / 2, s.y - g], ['r', s.x + s.w + g, s.y + s.h / 2], ['b', s.x + s.w / 2, s.y + s.h + e + g], ['l', s.x - g, s.y + s.h / 2]].map(([port, x, y]) => ({ ...turnBy(s, x, y), port }));
}
const erdAddAt = (s) => [s.x + s.w / 2 - px(8), s.y + s.h + px(DOT + 3)];
const wpDots = (e) => (e.kind === 'elbow' ? [] : [Core.endPoint(e, 'a', fShape), ...(e.wp || []), Core.endPoint(e, 'b', fShape)]);
function bars(e) {   // the stretches of a stepped line that can be pushed sideways
  if (e.kind !== 'elbow') return []; const p = edgePts(e), n = p.length, out = []; if (n < 2) return out;
  for (let i = n === 2 ? 0 : 1; i < (n === 2 ? 1 : n - 2); i++) { const a = p[i], b = p[i + 1], flat = Math.abs(a.y - b.y) < .01; if (Math.hypot(b.x - a.x, b.y - a.y) * fvp.k > 16) out.push({ i, flat, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }); } return out;
}
const circ = (x, y, r, a = '') => `<circle cx="${x}" cy="${y}" r="${px(r)}" fill="#fff" stroke="#007aff" stroke-width="${px(1.6)}" ${a}/>`, bead = (x, y, r = 5) => `<circle cx="${x}" cy="${y}" r="${px(r)}" fill="#007aff" stroke="#fff" stroke-width="${px(1.5)}"/>`;
const frameOf = (s, pad, st) => { const e = Core.below(s); return `<rect x="${s.x - px(pad)}" y="${s.y - px(pad)}" width="${s.w + px(pad * 2)}" height="${s.h + e + px(pad * 2)}" rx="${px(4)}" ${st} pointer-events="none"${s.rot ? ` transform="rotate(${s.rot} ${s.x + s.w / 2} ${s.y + s.h / 2})"` : ''}/>`; };
function selBox() { const b = Core.boundsOf([...fSel].map(fShape).filter((s) => s && fVisible(s)), fShape); return b && { x: b[0], y: b[1], w: b[2] - b[0], h: b[3] - b[1] }; }
const manyShapes = () => [...fSel].filter(fShape).length > 1;
function freeOver() {   // selection, handles, glow, guides
  if (tab !== 'free' || !F) return; let o = ''; const lit = litEdges(), busy = fDrag && fDrag.kind !== 'press';
  const near = lit && fPin ? new Set([fPin.id, ...[...lit].flatMap((id) => [fEdge(id).a.shape, fEdge(id).b.shape])]) : null;   // pinned: tables that have no link to it fade away
  for (const [id, g] of fElE) { const e = fEdge(id), off = lit && e && erdEdge(e) && !lit.has(id); if (off) g.setAttribute('opacity', '.18'); else g.removeAttribute('opacity'); }
  for (const [id, g] of fElS) { if (near && fShape(id)?.type === 'erd' && !near.has(id)) g.setAttribute('opacity', '.3'); else g.removeAttribute('opacity'); }
  if (lit) for (const id of lit) {
    const e = fEdge(id); if (!e || !fVisible(e)) continue; const pts = edgePts(e).map((q) => q.x + ',' + q.y).join(' '), c = relColor(e), w = Core.num(e.sw, 1.6);
    o += `<polyline points="${pts}" fill="none" stroke="${c}" stroke-width="${w + 7}" stroke-opacity=".22" stroke-linejoin="round" pointer-events="none"/><polyline points="${pts}" fill="none" stroke="#007aff" stroke-width="${w + 2.5}" stroke-opacity=".5" stroke-linejoin="round" pointer-events="none"/>`;
    for (const k of ['a', 'b']) { const q = fShape(e[k].shape); if (q && e[k].row >= 0) o += `<rect x="${q.x + 2}" y="${erdTop(q) + e[k].row * ERD_ROW}" width="${q.w - 4}" height="${ERD_ROW}" rx="4" fill="${c}" fill-opacity=".22" pointer-events="none"/>`; }
  }
  for (const s of F.shapes) if (s.link && fVisible(s)) { const l = Core.linksOf(s.link), q = turnBy(s, ...peek.spot({ x: s.x, y: s.y, width: s.w, height: s.h }, s.type === 'diamond')); if (l.length) o += `<g transform="translate(${q.x} ${q.y}) scale(${clamp(.7 / fvp.k, 1, 3)})">${peek.badge(0, 0, peek.lead(l), ` data-bd="${s.id}"`)}</g>`; }   // leads to other tabs
  if (F.notes) { const pid = F.pages[F.cur].id; o += Core.noteMarks(notesNow().filter((n) => !n.page || n.page === pid), (id) => { const s = fShape(id); if (!s || !fVisible(s)) return null; const q = turnBy(s, s.x, s.y); return { x: q.x, y: q.y, width: s.w, height: s.h }; }, clamp(.8 / fvp.k, 1, 3)); }
  const shapes = [...fSel].map(fShape).filter((s) => s && fVisible(s)), lines = [...fSel].map(fEdge).filter((e) => e && fVisible(e));
  for (const s of shapes) o += frameOf(s, 3, `fill="none" stroke="#007aff" stroke-width="${px(1.5)}"${shapes.length > 1 ? ` stroke-dasharray="${px(5)} ${px(3)}"` : ''}`);
  for (const e of lines) o += `<polyline points="${edgePts(e).map((q) => q.x + ',' + q.y).join(' ')}" fill="none" stroke="#007aff" stroke-width="${Core.num(e.sw, 1.6) + px(5)}" stroke-opacity=".28" stroke-linejoin="round" pointer-events="none"/>`;
  if (!busy && shapes.length === 1 && !lines.length && fFree(shapes[0])) {
    const s = shapes[0]; for (const [x, y] of Object.values(handleAt(s))) o += `<rect x="${x - px(4)}" y="${y - px(4)}" width="${px(8)}" height="${px(8)}" rx="${px(1.5)}" fill="#fff" stroke="#007aff" stroke-width="${px(1.5)}"/>`;
    if (s.type !== 'erd') { const [x, y] = turnHandle(s); o += circ(x, y, 7) + `<path transform="translate(${x} ${y}) scale(${px(1)})" d="M-3 .8a3 3 0 1 1 3 2.400M-4.800 -.8l1.800 1.800l1.800 -1.800" fill="none" stroke="#007aff" stroke-width="1.300"/>`; } else { const [x, y] = erdAddAt(s); o += circ(x, y, 9) + `<path d="M${x - px(4)} ${y}h${px(8)}M${x} ${y - px(4)}v${px(8)}" stroke="#007aff" stroke-width="${px(1.8)}" stroke-linecap="round"/>`; }
    for (const q of dotsOf(s)) o += bead(q.x, q.y);
  } else if (!busy && shapes.length > 1) { const b = selBox(); for (const [x, y] of [[b.x, b.y], [b.x + b.w, b.y], [b.x + b.w, b.y + b.h], [b.x, b.y + b.h]]) o += `<rect x="${x - px(4.5)}" y="${y - px(4.5)}" width="${px(9)}" height="${px(9)}" fill="#fff" stroke="#007aff" stroke-width="${px(1.5)}"/>`; }
  if (!fDrag && fHover && !fSel.has(fHover)) { const s = fShape(fHover); if (s && fFree(s) && s.type !== 'erd') { o += frameOf(s, 2, `fill="none" stroke="#007aff" stroke-opacity=".45" stroke-width="${px(1.2)}"`); for (const q of dotsOf(s)) o += `<g opacity=".55">${bead(q.x, q.y, 4.5)}</g>`; } }
  if (fHoverRow && !fDrag) { const s = fShape(fHoverRow.id); if (s?.attrs?.[fHoverRow.row]) { o += `<rect x="${s.x + 2}" y="${erdTop(s) + fHoverRow.row * ERD_ROW}" width="${s.w - 4}" height="${ERD_ROW}" rx="4" fill="#007aff" fill-opacity=".09" pointer-events="none"/>`; if (!fSel.has(s.id)) for (const q of dotsOf(s, fHoverRow.row)) o += bead(q.x, q.y); } }
  if (lines.length === 1 && !shapes.length && fFree(lines[0])) {
    const e = lines[0]; for (const k of ['a', 'b']) { const p = Core.endPoint(e, k, fShape); o += circ(p.x, p.y, 6, `stroke-dasharray="${e[k].shape ? 'none' : px(3) + ' ' + px(2)}"`); }
    const c = wpDots(e); for (let i = 0; i < c.length - 1; i++) { const x = (c[i].x + c[i + 1].x) / 2, y = (c[i].y + c[i + 1].y) / 2, z = px(4); if (Math.hypot(c[i].x - c[i + 1].x, c[i].y - c[i + 1].y) * fvp.k > 44) o += `<rect x="${x - z}" y="${y - z}" width="${z * 2}" height="${z * 2}" transform="rotate(45 ${x} ${y})" fill="#fff" stroke="#007aff" stroke-width="${px(1.5)}" opacity=".85"/>`; } for (const q of e.wp && e.kind !== 'elbow' ? e.wp : []) o += bead(q.x, q.y);
    for (const b of bars(e)) o += `<rect x="${b.x - px(b.flat ? 8 : 3)}" y="${b.y - px(b.flat ? 3 : 8)}" width="${px(b.flat ? 16 : 6)}" height="${px(b.flat ? 6 : 16)}" rx="${px(3)}" fill="#007aff" stroke="#fff" stroke-width="${px(1.5)}"/>`;
  }
  if (busy && fDrag.over) { const s = fShape(fDrag.over.shape); if (s) { o += frameOf(s, 4, `fill="#007aff" fill-opacity=".08" stroke="#007aff" stroke-width="${px(2)}"`); if (fDrag.over.port && fDrag.over.row === undefined) { const q = Core.portPoint(s, fDrag.over.port, fDrag.over.at); o += bead(q.x, q.y); } if (fDrag.over.row >= 0) o += `<rect x="${s.x + 2}" y="${erdTop(s) + fDrag.over.row * ERD_ROW}" width="${s.w - 4}" height="${ERD_ROW}" rx="4" fill="#007aff" fill-opacity=".2" pointer-events="none"/>`; } }
  if (fDrag?.kind === 'link' && fDrag.edge) o += `<g opacity=".75" pointer-events="none">${Core.edgeMarkup(fDrag.edge, fShape, {})}</g>`;
  if (fDrag?.kind === 'band') { const b = bandBox(fDrag); o += `<rect x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}" fill="#007aff" fill-opacity=".1" stroke="#007aff" stroke-width="${px(1)}" stroke-dasharray="${px(5)} ${px(3)}" pointer-events="none"/>`; }
  for (const g of fGuides) o += `<line x1="${g[0]}" y1="${g[1]}" x2="${g[2]}" y2="${g[3]}" stroke="#ff2d78" stroke-width="${px(1)}" pointer-events="none"/>`;
  fOver.innerHTML = o;
}

// ---------- what lies under a point ----------
const fworld = (ev) => { const r = $('freeSvg').getBoundingClientRect(); return [(ev.clientX - r.left - fvp.x) / fvp.k, (ev.clientY - r.top - fvp.y) / fvp.k]; };
const freeBox = (b) => { const r = $('freeSvg').getBoundingClientRect(); return { left: r.left + fvp.x + b.x * fvp.k, top: r.top + fvp.y + b.y * fvp.k, width: b.w * fvp.k, height: b.h * fvp.k }; };   // page box to client pixels
function inPoly(p, x, y) { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > y) !== (p[j][1] > y) && x < (p[j][0] - p[i][0]) * (y - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) c = !c; return c; }
function shapeHit(s, x, y) {   // '' | 'edge' (its border) | 'body' | 'head' (title strip of a frame) | 'inside' (the empty inside of a frame or of a shape without fill)
  const k = SHAPE[s.type], q = rotAbout(s, x, y, -1), dx = q.x - s.x, dy = q.y - s.y, t = px(5), low = Core.below(s);
  if (low && dy > s.h && dy < s.h + low && Math.abs(dx - s.w / 2) < 80) return 'body'; if (dx < -t || dy < -t || dx > s.w + t || dy > s.h + t) return '';
  const rim = dx < t || dy < t || dx > s.w - t || dy > s.h - t; if (k.box) return rim ? 'edge' : (k.box === 'l' ? dx < 34 : dy < 32) ? 'head' : 'inside';
  const small = s.w * fvp.k < 26 || s.h * fvp.k < 26; if (!small && k.pg && !inPoly(k.pg(s.w, s.h), dx, dy)) return ''; if (!small && k.round && ((dx - s.w / 2) / (s.w / 2 + t)) ** 2 + ((dy - s.h / 2) / (s.h / 2 + t)) ** 2 > 1) return '';
  return s.fill === 'transparent' && !k.own && !k.below && s.type !== 'text' && s.type !== 'image' && !s.text && !rim && !small ? 'inside' : 'body';
}
function fhit(x, y, only) {   // topmost object under the point; the empty inside of a frame gives way to anything else
  const list = Core.paintList(F.pages[F.cur], F); let weak = null;
  for (let i = list.length - 1; i >= 0; i--) {
    const [o, isShape] = list[i]; if (!fFree(o)) continue;
    if (isShape) { const at = shapeHit(o, x, y); if (!at) continue; const r = { t: 'shape', id: o.id, at, row: o.type === 'erd' ? erdRowAt(o, y) : -1 }; if (at !== 'inside') return r; weak ||= r; continue; }
    if (only === 'shape') continue; const p = edgePts(o); if (o.label) { const b = Core.labelBox(o, p); if (x > b.x && x < b.x + b.w && y > b.y && y < b.y + b.h) return { t: 'edge', id: o.id, at: 'label' }; }
    for (let j = 0; j < p.length - 1; j++) if (segDist(x, y, p[j], p[j + 1]) < px(6)) return { t: 'edge', id: o.id, at: 'line', seg: j };
  }
  return weak;
}
function gripAt(x, y) {   // handles of the selection come before everything else
  const near = (a, b, r) => Math.hypot(x - a, y - b) <= px(r), sh = [...fSel].map(fShape).filter((s) => s && fFree(s)), ed = [...fSel].map(fEdge).filter((e) => e && fFree(e));
  if (ed.length === 1 && !sh.length) {
    const e = ed[0]; for (const k of ['a', 'b']) { const p = Core.endPoint(e, k, fShape); if (near(p.x, p.y, 9)) return { g: 'end', id: e.id, k }; }
    if (e.kind !== 'elbow') { const i = (e.wp || []).findIndex((q) => near(q.x, q.y, 9)); if (i >= 0) return { g: 'wp', id: e.id, i }; const c = wpDots(e); for (let j = 0; j < c.length - 1; j++) if (Math.hypot(c[j].x - c[j + 1].x, c[j].y - c[j + 1].y) * fvp.k > 44 && near((c[j].x + c[j + 1].x) / 2, (c[j].y + c[j + 1].y) / 2, 8)) return { g: 'wp', id: e.id, i: j, add: true }; }
    const b = bars(e).find((q) => near(q.x, q.y, 10)); if (b) return { g: 'bar', id: e.id, i: b.i, flat: b.flat };
  }
  if (sh.length === 1 && !ed.length) {
    const s = sh[0]; if (s.type === 'erd') { const [ax, ay] = erdAddAt(s); if (near(ax, ay, 11)) return { g: 'field', id: s.id }; } else { const [tx, ty] = turnHandle(s); if (near(tx, ty, 10)) return { g: 'turn', id: s.id }; }
    for (const q of dotsOf(s)) if (near(q.x, q.y, 9)) return { g: 'dot', id: s.id, ...q };
    for (const [k, [hx, hy]] of Object.entries(handleAt(s))) if (near(hx, hy, 8)) return { g: 'size', id: s.id, k };
  } else if (sh.length > 1) { const b = selBox(); for (const [k, hx, hy] of [['nw', b.x, b.y], ['ne', b.x + b.w, b.y], ['se', b.x + b.w, b.y + b.h], ['sw', b.x, b.y + b.h]]) if (near(hx, hy, 9)) return { g: 'scale', k }; }
  if (fHoverRow && fShape(fHoverRow.id)) for (const q of dotsOf(fShape(fHoverRow.id), fHoverRow.row)) if (near(q.x, q.y, 9)) return { g: 'dot', id: fHoverRow.id, ...q };
  if (fHover && fShape(fHover) && !fSel.has(fHover)) for (const q of dotsOf(fShape(fHover))) if (near(q.x, q.y, 9)) return { g: 'dot', id: fHover, ...q };
  return null;
}
const bandBox = (d) => ({ x: Math.min(d.x0, d.x), y: Math.min(d.y0, d.y), w: Math.abs(d.x - d.x0), h: Math.abs(d.y - d.y0) });
function glueAt(s, x, y) {   // the end of a line dropped on a shape: on a field, on a fixed point of the border, or (near the middle) wherever is closest
  if (s.type === 'erd') { const row = erdRowAt(s, y); return row >= 0 ? { shape: s.id, port: x < s.x + s.w / 2 ? 'l' : 'r', row } : { shape: s.id }; }
  const q = rotAbout(s, x, y, -1), fx = clamp((q.x - s.x) / s.w, 0, 1), fy = clamp((q.y - s.y) / s.h, 0, 1), d = { l: fx, r: 1 - fx, t: fy, b: 1 - fy }, port = Object.keys(d).sort((a, b) => d[a] - d[b])[0], span = port === 'l' || port === 'r' ? s.w : s.h;
  if (d[port] > .28 && d[port] * span > px(8)) return { shape: s.id }; let at = port === 'l' || port === 'r' ? fy : fx; at = Math.abs(at - .5) < .13 ? .5 : Math.round(at * 20) / 20; return { shape: s.id, port, ...(at === .5 ? {} : { at }) };
}

// ---------- groups and frames ----------
const topGroup = (s) => (s?.grp ? s.grp.split('/')[0] : '');   // nested groups are stored outermost first: "outer/inner"
let fInside = '';   // the group entered by double-click: its members can be picked one by one
function expandGroups(ids) {   // a shape in a group brings the whole group along
  const out = new Set(ids), gs = new Set([...ids].map((id) => topGroup(fShape(id))).filter((g) => g && g !== fInside));
  if (gs.size) for (const s of F.shapes) if (gs.has(topGroup(s))) out.add(s.id); return out;
}
function withContents(ids) {   // a frame carries the shapes and loose lines that lie completely inside it
  const out = new Set(ids), boxes = [...ids].map(fShape).filter((s) => s && isBox(s)); if (!boxes.length) return out; const inside = (b, x0, y0, x1, y1) => x0 >= b.x - 1 && y0 >= b.y - 1 && x1 <= b.x + b.w + 1 && y1 <= b.y + b.h + 1;
  for (const b of boxes) { for (const s of F.shapes) if (s !== b && !out.has(s.id) && fFree(s) && inside(b, s.x, s.y, s.x + s.w, s.y + s.h)) out.add(s.id); for (const e of F.edges) if (fFree(e) && loose(e) && ['a', 'b'].every((k) => (e[k].shape ? out.has(e[k].shape) : inside(b, e[k].x, e[k].y, e[k].x, e[k].y)))) out.add(e.id); }
  return out;
}
const lineOf = (e) => clone({ a: e.a, b: e.b, wp: e.wp, cp: e.cp, bend: e.bend });
function moving(ids) {   // what a move of these objects changes: shapes, and lines whose two ends move
  const shapes = new Map(), lines = new Map(); for (const id of ids) { const s = fShape(id); if (s) shapes.set(id, { x: s.x, y: s.y }); }
  for (const e of F.edges) { const own = ids.has(e.id), goes = (q) => (q.shape ? shapes.has(q.shape) : own); if ((goes(e.a) && goes(e.b)) || (own && loose(e))) lines.set(e.id, lineOf(e)); }
  return { shapes, lines };
}
function shiftBy(m, dx, dy) {
  for (const [id, p] of m.shapes) { const s = fShape(id); s.x = p.x + dx; s.y = p.y + dy; } const at = (q) => ({ ...q, x: q.x + dx, y: q.y + dy });
  for (const [id, b] of m.lines) { const e = fEdge(id), both = ['a', 'b'].every((k) => !b[k].shape || m.shapes.has(b[k].shape)); for (const k of ['a', 'b']) if (!b[k].shape) e[k] = at(b[k]); if (!both) continue; if (b.wp) e.wp = b.wp.map(at); if (b.cp) e.cp = at(b.cp); if (Number.isFinite(b.bend)) e.bend = b.bend + (benton(b) ? dx : dy); }
}
const benton = (b) => { const p = b.a.port || (b.a.shape && b.b.shape ? Core.facingSide(fShape(b.a.shape), fShape(b.b.shape)) : 'r'); return p === 'l' || p === 'r'; };   // whether the old single bend is a vertical stretch
function guidesFor(ids) {   // lines other shapes offer to line up with
  const r = $('freeSvg').getBoundingClientRect(), v = { x: -fvp.x / fvp.k, y: -fvp.y / fvp.k, w: r.width / fvp.k, h: r.height / fvp.k }, xs = [], ys = [];
  for (const s of F.shapes) { if (ids.has(s.id) || !fVisible(s) || s.rot || s.x > v.x + v.w || s.y > v.y + v.h || s.x + s.w < v.x || s.y + s.h < v.y) continue; for (const f of [0, .5, 1]) { xs.push([s.x + s.w * f, s]); ys.push([s.y + s.h * f, s]); } if (xs.length > 900) break; }
  return { xs, ys };
}
function pull(vals, list) { let best = null; for (const v of vals) for (const [g, s] of list) { const d = g - v; if (Math.abs(d) < px(6) && (!best || Math.abs(d) < Math.abs(best.d) - .01)) best = { d, g, s }; } return best; }

// ---------- pointer ----------
let fLast = { t: 0, x: 0, y: 0, id: '' }, fRaf = 0, fMoveEv = null, fEditT = 0;
$('freeSvg').addEventListener('pointerdown', (ev) => {
  if (tab !== 'free') return; closeInline(true); closeMenus(); clearTimeout(fEditT); if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur(); window.focus();
  const [x, y] = fworld(ev), mod = ev.metaKey || ev.ctrlKey; try { $('freeSvg').setPointerCapture(ev.pointerId); } catch (e) { /* synthetic events have no capture */ }
  if (ev.button === 1 || fSpace) { fDrag = { kind: 'pan', sx: ev.clientX, sy: ev.clientY, x: fvp.x, y: fvp.y }; $('freeSvg').style.cursor = 'grabbing'; ev.preventDefault(); return; }
  if (ev.button !== 0 || (ev.ctrlKey && /Mac/.test(navigator.platform))) return;   // Ctrl + click on a Mac opens the menu
  const said = ev.target.closest?.('[data-nt]')?.getAttribute('data-nt'); if (said) { ev.preventDefault(); openNoted(said); return; }
  const mark = ev.target.closest?.('[data-bd]')?.getAttribute('data-bd'); if (mark && fShape(mark)) { fDrag = { kind: 'press', x0: x, y0: y, x, y, cx: ev.clientX, cy: ev.clientY, hit: { t: 'shape', id: mark, at: 'body', row: -1 }, link: Core.linksOf(fShape(mark).link), tab: goKey(ev), mark: true }; return; }
  const grip = gripAt(x, y), hit = grip ? null : fhit(x, y), key = grip ? grip.g + grip.id + (grip.i ?? '') : hit ? hit.id + ':' + hit.row : '', now = Date.now(), twice = now - fLast.t < 420 && Math.hypot(ev.clientX - fLast.x, ev.clientY - fLast.y) < 6 && (key === fLast.id || (!!grip && !!fLast.obj && grip.id === fLast.obj)); fLast = { t: twice ? 0 : now, x: ev.clientX, y: ev.clientY, id: key, obj: hit?.id || '' };
  const base = { x0: x, y0: y, x, y, cx: ev.clientX, cy: ev.clientY, moved: false, shift: ev.shiftKey, alt: ev.altKey, mod };
  if (twice) { fDrag = null; freeDouble(grip, hit, x, y); return; }
  if (grip) {
    if (grip.g === 'field') { erdAddField(grip.id); return; }
    if (grip.g === 'dot') { fDrag = { ...base, kind: 'link', wait: true, from: { shape: grip.id, port: grip.port, ...(grip.row >= 0 ? { row: grip.row } : {}) } }; return; }
    if (grip.g === 'size') { const s = fShape(grip.id); fDrag = { ...base, kind: 'size', id: s.id, k: grip.k, s0: { ...s }, g: guidesFor(new Set([s.id])) }; return; }
    if (grip.g === 'scale') { const b = selBox(); fDrag = { ...base, kind: 'scale', k: grip.k, b, list: [...fSel].map(fShape).filter(Boolean).map((s) => ({ ...s })), m: moving(new Set(fSel)) }; return; }
    if (grip.g === 'turn') { fDrag = { ...base, kind: 'turn', id: grip.id }; return; }
    if (grip.g === 'end') { fDrag = { ...base, kind: 'end', id: grip.id, k: grip.k }; return; }
    if (grip.g === 'bar') { fDrag = { ...base, kind: 'bar', id: grip.id, i: grip.i, flat: grip.flat, pts: edgePts(fEdge(grip.id)).map((q) => ({ x: q.x, y: q.y })) }; return; }
    fDrag = { ...base, kind: 'wp', id: grip.id, i: grip.i, add: grip.add }; return;
  }
  if (hit && fLinkMode && hit.t === 'shape' && fShape(hit.id).type === 'erd' && hit.row >= 0) { fDrag = { ...base, kind: 'link', from: { shape: hit.id, row: hit.row, port: x < fShape(hit.id).x + fShape(hit.id).w / 2 ? 'l' : 'r' } }; return; }
  if (hit?.t === 'shape' && !ev.shiftKey) { const s = fShape(hit.id), l = Core.linksOf(s.type === 'embed' ? s.src : s.link), sign = s.type === 'embed' && onSign(s, x, y); if (l.length && (sign || goKey(ev))) { fDrag = { ...base, kind: 'press', hit, link: l, tab: goKey(ev), mark: sign }; return; } }   // Cmd or Ctrl + click goes to the linked tab
  if (!hit || (hit.at === 'inside' && !fSel.has(hit.id))) { fDrag = { ...base, kind: 'band', hit, had: ev.shiftKey || mod ? new Set(fSel) : new Set() }; return; }
  if (hit.t === 'edge' && fSel.has(hit.id) && fSel.size === 1 && hit.at === 'label') { const e = fEdge(hit.id); fDrag = { ...base, kind: 'label', id: e.id, lo: Array.isArray(e.lo) ? e.lo : [0, 0] }; return; }
  const was = fSel.has(hit.id), box = hit.t === 'shape' && isBox(fShape(hit.id)); let later = null;   // a press on one of several selected objects keeps them, the click that follows picks one
  if (ev.shiftKey || (mod && !box)) { const ids = expandGroups(new Set([hit.id])); if (was) later = () => freeSelect([...fSel].filter((id) => !ids.has(id))); else freeSelect([...fSel, ...ids]); }
  else if (!was) { if (topGroup(fShape(hit.id)) !== fInside) fInside = ''; freeSelect(expandGroups(new Set([hit.id]))); } else if (fSel.size > 1) later = () => freeSelect(expandGroups(new Set([hit.id])));
  fDrag = { ...base, kind: 'press', hit, was, later };
});
function startMove(d) {   // the press has turned into a drag
  let ids = new Set([...fSel].filter((id) => fObj(id) && fFree(fObj(id)))); if (!d.mod) ids = withContents(ids);
  if (d.alt) { const c = clipOf(ids), r = pasteClip(c, 0, 0); ids = new Set(r); fSel = new Set(r.filter((id) => fShape(id) || fEdge(id))); freeDraw(); }   // Alt drags a copy away
  const m = moving(ids), list = [...m.shapes.keys()].map(fShape), b = Core.boundsOf(list.length ? list : [...ids].map(fEdge).filter(Boolean), fShape);
  return { ...d, kind: 'move', m, ids, b, g: guidesFor(ids), lone: list.length ? null : [...ids][0] };
}
function dragTo(ev) {
  const d = fDrag, [x, y] = fworld(ev), free = ev.metaKey || ev.ctrlKey; d.x = x; d.y = y; fGuides = [];
  if (!d.moved) { if (Math.hypot(ev.clientX - d.cx, ev.clientY - d.cy) < 4) return; d.moved = true; if (d.kind === 'press') { if (d.mark) { if (!fSel.has(d.hit.id)) freeSelect(expandGroups(new Set([d.hit.id]))); d.link = null; } if (d.link || (d.hit.t === 'edge' && !loose(fEdge(d.hit.id)) && fSel.size === 1)) { if (d.link) { fDrag = { ...d, kind: 'band', hit: null, had: new Set() }; dragTo(ev); return; } const e = fEdge(d.hit.id); fDrag = e.kind === 'elbow' ? pushBar(d, e) : { ...d, kind: 'wp', id: e.id, i: wpSlot(e, d.x0, d.y0), add: true }; if (!fDrag) return; } else fDrag = startMove(d); dragTo(ev); return; } }
  if (d.kind === 'move') {
    let dx = x - d.x0, dy = y - d.y0; if (ev.shiftKey) { if (Math.abs(dx) > Math.abs(dy)) dy = 0; else dx = 0; }
    if (!free && d.b) {
      const [x0, y0, x1, y1] = d.b, gx = pull([x0 + dx, (x0 + x1) / 2 + dx, x1 + dx], d.g.xs), gy = pull([y0 + dy, (y0 + y1) / 2 + dy, y1 + dy], d.g.ys), first = d.m.shapes.size ? [...d.m.shapes.values()][0] : { x: 0, y: 0 };
      dx = gx ? dx + gx.d : fsnap(first.x + dx) - first.x; dy = gy ? dy + gy.d : fsnap(first.y + dy) - first.y; if (ev.shiftKey) { if (Math.abs(x - d.x0) > Math.abs(y - d.y0)) dy = 0; else dx = 0; }
      if (gx) fGuides.push([gx.g, Math.min(gx.s.y, y0 + dy) - 8, gx.g, Math.max(gx.s.y + gx.s.h, y1 + dy) + 8]); if (gy) fGuides.push([Math.min(gy.s.x, x0 + dx) - 8, gy.g, Math.max(gy.s.x + gy.s.w, x1 + dx) + 8, gy.g]);
    } else { dx = Math.round(dx); dy = Math.round(dy); }
    shiftBy(d.m, dx, dy); freeDrawMoved(d.ids); return;
  }
  if (d.kind === 'size') { resizeTo(d, x, y, ev); freeDraw(); return; }
  if (d.kind === 'scale') { scaleTo(d, x, y); freeDraw(); return; }
  if (d.kind === 'turn') { const s = fShape(d.id), a0 = Math.atan2(-s.h / 2, s.w / 2), a = (Math.atan2(y - (s.y + s.h / 2), x - (s.x + s.w / 2)) - a0) * 180 / Math.PI, step = free ? 1 : 15, r = ((Math.round(a / step) * step) % 360 + 360) % 360; if (r) s.rot = r; else delete s.rot; freeDraw(); return; }
  if (d.kind === 'link' || d.kind === 'end') {
    d.wait = false; const h = fhit(x, y, 'shape'), other = d.kind === 'link' ? d.from.shape : fEdge(d.id)[d.k === 'a' ? 'b' : 'a'].shape, s = h && (h.at !== 'inside' || !isBox(fShape(h.id))) ? fShape(h.id) : null, self = s && s.id === other && (d.kind === 'end' || s.type !== 'erd' || erdRowAt(s, y) === d.from.row);
    d.over = s && !self ? glueAt(s, x, y) : null; const to = d.over || { x: fsnap(x), y: fsnap(y) };
    if (d.kind === 'link') { const rel = fShape(d.from.shape).type === 'erd' && (!s || s.type === 'erd'); d.edge = { id: '~', a: d.from, b: to, ...newLine(rel) }; freeOver(); } else { fEdge(d.id)[d.k] = to; fIndex(); freeDraw(); }
    return;
  }
  if (d.kind === 'bar') { const e = fEdge(d.id), p = clone(d.pts), n = p.length, v = d.flat ? 'y' : 'x', to = fsnap(d.flat ? y : x); if (n === 2) { const a = p[0], b = p[1], q = d.flat ? 'x' : 'y', z = b[q] > a[q] ? 24 : -24; e.wp = [{ ...a, [q]: a[q] + z, [v]: to }, { ...b, [q]: b[q] - z, [v]: to }]; } else { p[d.i][v] = to; p[d.i + 1][v] = to; e.wp = p.slice(1, -1); } delete e.bend; freeDraw(); return; }
  if (d.kind === 'wp') { const e = fEdge(d.id); if (d.add) { delete e.cp; (e.wp ||= []).splice(d.i, 0, { x, y }); d.add = false; } e.wp[d.i] = free ? { x: Math.round(x), y: Math.round(y) } : { x: fsnap(x), y: fsnap(y) }; freeDraw(); return; }
  if (d.kind === 'label') { fEdge(d.id).lo = [Math.round(d.lo[0] + x - d.x0), Math.round(d.lo[1] + y - d.y0)]; freeDraw(); return; }
  if (d.kind === 'band') { const b = bandBox(d), hold = (q) => q.x >= b.x && q.y >= b.y && q.x + q.w <= b.x + b.w && q.y + q.h <= b.y + b.h, meet = (q) => q.x < b.x + b.w && q.x + q.w > b.x && q.y < b.y + b.h && q.y + q.h > b.y; const ids = new Set(F.shapes.filter((s) => fFree(s) && (isBox(s) ? hold(s) : meet(boxOf(s)))).map((s) => s.id)); fSel = new Set([...d.had, ...expandGroups(ids), ...F.edges.filter((e) => fFree(e) && edgePts(e).every((p) => p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h)).map((e) => e.id)]); freeOver(); }
}
const loose = (e) => !e.a.shape || !e.b.shape;   // a line with a free end can be carried around
const wpSlot = (e, x, y) => { const c = wpDots(e); let best = 0, low = Infinity; for (let i = 0; i < c.length - 1; i++) { const d = segDist(x, y, c[i], c[i + 1]); if (d < low) { low = d; best = i; } } return best; };
function pushBar(d, e) { const p = edgePts(e), n = p.length; let b = null, low = Infinity; for (const q of bars(e)) { const l = segDist(d.x0, d.y0, p[q.i], p[q.i + 1]); if (l < low) { low = l; b = q; } } if (!b || low > px(8)) { fDrag = null; return null; } return { ...d, kind: 'bar', id: e.id, i: b.i, flat: b.flat, pts: p.map((q) => ({ x: q.x, y: q.y })), n }; }
function resizeTo(d, x, y, ev) {
  const s = fShape(d.id), o = d.s0, k = SHAPE[o.type], p = rotAbout(o, x, y, -1), q0 = rotAbout(o, d.x0, d.y0, -1), min = o.type === 'erd' ? 120 : 8, free = ev.metaKey || ev.ctrlKey, ratio = d.k.length === 2 && (k.ratio || k.keepRatio || o.type === 'image' ? !ev.shiftKey : ev.shiftKey);
  let l = o.x, t = o.y, r = o.x + o.w, b = o.y + o.h; const dx = p.x - q0.x, dy = p.y - q0.y, fit = (v, list, line) => { if (o.rot || free) return Math.round(v); const g = pull([v], list); if (g) { line(g); return g.g; } return fsnap(v); };
  if (d.k.includes('w')) l = Math.min(r - min, fit(l + dx, d.g.xs, (g) => fGuides.push([g.g, Math.min(g.s.y, t) - 8, g.g, Math.max(g.s.y + g.s.h, b) + 8]))); if (d.k.includes('e')) r = Math.max(l + min, fit(r + dx, d.g.xs, (g) => fGuides.push([g.g, Math.min(g.s.y, t) - 8, g.g, Math.max(g.s.y + g.s.h, b) + 8])));
  if (d.k.includes('n')) t = Math.min(b - min, fit(t + dy, d.g.ys, (g) => fGuides.push([Math.min(g.s.x, l) - 8, g.g, Math.max(g.s.x + g.s.w, r) + 8, g.g]))); if (d.k.includes('s')) b = Math.max(t + min, fit(b + dy, d.g.ys, (g) => fGuides.push([Math.min(g.s.x, l) - 8, g.g, Math.max(g.s.x + g.s.w, r) + 8, g.g])));
  if (ratio) { fGuides = []; const z = Math.max((r - l) / o.w, (b - t) / o.h, min / Math.min(o.w, o.h)), w = Math.round(o.w * z), h = Math.round(o.h * z); if (d.k.includes('w')) l = r - w; else r = l + w; if (d.k.includes('n')) t = b - h; else b = t + h; } else if (k.keepRatio) { const z = d.k === 'n' || d.k === 's' ? (b - t) / o.h : (r - l) / o.w, w = Math.round(o.w * z), h = Math.round(o.h * z); if (d.k === 'w') l = r - w; else r = l + w; if (d.k === 'n') t = b - h; else b = t + h; }
  const w = r - l, h = b - t, c = rotAbout(o, l + w / 2, t + h / 2, 1); if (s.type === 'text') s.wide = true; Object.assign(s, { w, h, x: Math.round((c.x - w / 2) * 100) / 100, y: Math.round((c.y - h / 2) * 100) / 100 });   // the corner across stays where it is, also on a turned shape
  if (s.type === 'erd') s.h = erdH(s);
}
function scaleTo(d, x, y) {
  const { b, k } = d, ax = k.includes('w') ? b.x + b.w : b.x, ay = k.includes('n') ? b.y + b.h : b.y, z = clamp(Math.max(Math.abs(x - ax) / b.w, Math.abs(y - ay) / b.h), .1, 20), X = (v) => Math.round((ax + (v - ax) * z) * 10) / 10, Y = (v) => Math.round((ay + (v - ay) * z) * 10) / 10;
  for (const o of d.list) { const s = fShape(o.id); if (!s) continue; s.w = Math.max(6, Math.round(o.w * z * 10) / 10); if (s.type !== 'erd') { s.h = Math.max(6, Math.round(o.h * z * 10) / 10); s.fs = clamp(Math.round((o.fs || 13) * z * 10) / 10, 5, 200); } s.x = X(o.x); s.y = Y(o.y); }
  for (const [id, o] of d.m.lines) { const e = fEdge(id), at = (q) => ({ ...q, x: X(q.x), y: Y(q.y) }); for (const q of ['a', 'b']) if (!o[q].shape) e[q] = at(o[q]); if (o.wp) e.wp = o.wp.map(at); if (o.cp) e.cp = at(o.cp); if (Number.isFinite(o.bend)) e.bend = benton(o) ? X(o.bend) : Y(o.bend); }
}
$('freeSvg').addEventListener('pointermove', (ev) => {
  if (tab !== 'free') return; if (!fDrag) { freeHover(ev); return; }
  if (fDrag.kind === 'pan') { fvp.x = fDrag.x + ev.clientX - fDrag.sx; fvp.y = fDrag.y + ev.clientY - fDrag.sy; freeView(); return; }
  fMoveEv = ev; if (!fRaf) fRaf = requestAnimationFrame(() => { fRaf = 0; if (fDrag && fMoveEv) dragTo(fMoveEv); });
});
setInterval(() => {   // a drag held near the rim scrolls the page
  if (!fDrag || !fDrag.moved || fDrag.kind === 'pan' || !fMoveEv || tab !== 'free') return; const r = $('freeSvg').getBoundingClientRect(), e = fMoveEv, by = (v, a, b) => (v < a + 26 ? 14 : v > b - 26 ? -14 : 0), dx = by(e.clientX, r.left, r.right), dy = by(e.clientY, r.top, r.bottom); if (!dx && !dy) return; fvp.x += dx; fvp.y += dy; freeView(); dragTo(e);
}, 40);
function fRelease(ev) {
  if (!fDrag) return; if (fRaf) { cancelAnimationFrame(fRaf); fRaf = 0; } if (fMoveEv && fDrag.kind !== 'pan') dragTo(ev); fMoveEv = null; const d = fDrag; fDrag = null; fGuides = []; if (!d) { fCommit(); return; } $('freeSvg').style.cursor = '';
  if (d.kind === 'pan') return;
  if (d.kind === 'press') {
    if (d.link) { const s = fShape(d.hit.id); if (s) peek.follow(d.link, { tab: d.tab, x: ev.clientX, y: ev.clientY, near: freeBox(boxOf(s)) }); return; } if (d.later) { d.later(); return; } const s = d.hit.t === 'shape' ? fShape(d.hit.id) : null;
    if (s?.type === 'erd' && d.was && fSel.size === 1 && !d.shift && !d.mod) { const at = d.x > s.x + s.w * .5 ? 'type' : 'name'; fEditT = setTimeout(() => { if (tab === 'free' && !fDrag && fShape(s.id)) erdEdit(s.id, d.hit.row, d.hit.row < 0 ? 'title' : at); }, 280); }   // a field of a table that was already selected is edited in place; a double-click pins its links instead
    freeOver(); return;
  }
  if (d.kind === 'band') { if (!d.moved) freeSelect(d.hit ? [...d.had, ...expandGroups(new Set([d.hit.id]))] : d.had); else { freeOver(); freePanel(); } if (!d.moved && !d.hit) { fPin = null; fInside = ''; freeOver(); } return; }
  if (d.kind === 'link') {
    if (!d.moved) { if (d.wait && fShape(d.from.shape)?.type !== 'erd') growFrom(d.from.shape, d.from.port); else freeOver(); return; }
    if (d.over) { linkTo(d.from, d.over); return; } if (Math.hypot(d.x - d.x0, d.y - d.y0) < px(24)) { freeOver(); return; }
    if (ev.altKey) { linkTo(d.from, { x: fsnap(d.x), y: fsnap(d.y) }); return; } freeOver(); dropMenu(d.from, d.x, d.y, ev); return;
  }
  if (!d.moved) { freeOver(); return; } if (d.kind === 'end') { const e = fEdge(d.id); if (erdEdge(e)) autoPorts(e); } fCommit();
}
$('freeSvg').addEventListener('pointerup', fRelease); $('freeSvg').addEventListener('pointercancel', () => { if (fDrag) fRestore(fNow); });
$('freeSvg').addEventListener('pointerleave', () => { if (fDrag) return; const any = fHover || fHoverRow || fHoverEdge; fHover = fHoverRow = fHoverEdge = null; fieldNote(null); if (any) freeOver(); });
function freeDouble(grip, hit, x, y) {
  if (grip?.g === 'wp' && !grip.add) { fmut(() => { const e = fEdge(grip.id); e.wp.splice(grip.i, 1); if (!e.wp.length) delete e.wp; }); return; } if (grip?.g === 'bar' || grip?.g === 'wp') { freeEditText(grip.id); return; }   // the handle sits in the middle of the line, where a label is written
  if (grip && !(grip.g === 'size' || grip.g === 'dot')) return; hit ||= fhit(x, y);
  if (!hit || (hit.at === 'inside' && fShape(hit.id) && isBox(fShape(hit.id)))) { if (bdOn() && !hit && x > 0 && y > 0 && x < F.backdrop.w && y < F.backdrop.h) { editBackdropSource(); return; } let s; fmut(() => { s = makeShape(PALETTE.find((p) => p.id === 'text'), x, y); s.text = ''; F.shapes.push(s); }); freeSelect([s.id]); freeEditText(s.id); return; }
  const s = hit.t === 'shape' ? fShape(hit.id) : null; if (!s) { freeSelect([hit.id]); freeEditText(hit.id); return; }
  if (s.type === 'erd') { const same = fPin && fPin.id === s.id && fPin.row === hit.row; fPin = same ? null : { id: s.id, row: hit.row }; freeOver(); freePanel(); return; }
  if (s.grp && fInside !== topGroup(s)) { fInside = topGroup(s); freeSelect([s.id]); say('Đang sửa trong nhóm. Bấm ra ngoài để thôi.'); return; }
  if (s.type === 'embed') { openEmbed(s.id); return; } if (s.type === 'smart' || s.type === 'chart') { openDataEditor(s.id); return; } freeEditText(s.id);
}
const onSign = (s, x, y) => { const q = rotAbout(s, x, y, -1), g = Core.embedGlyph(s), m = Math.max(5, px(4)); return q.x > s.x + g.x - m && q.x < s.x + g.x + 13 + m && q.y > s.y + g.y - m && q.y < s.y + g.y + 13 + m; };   // the sign that opens the diagram of a block in a window
function openEmbed(id) { const s = fShape(id); if (s.src && findTab(s.src)) jumpTo(s.src); else { freeSelect([id]); chooseSource(id); } }
const freeAd = { own: (id) => fShape(id)?.link, map: () => Object.fromEntries(F.shapes.filter((s) => s.link).map((s) => [s.id, Core.linksOf(s.link)])), set: (id, v) => fmut(() => { const s = fShape(id), p = Core.packLinks(v); if (!s) return; if (p) s.link = p; else delete s.link; }), name: (id) => shapeName(fShape(id)) };
function freeHover(ev) {   // a shape under the cursor offers connector dots; a table field lights up its links
  const [x, y] = fworld(ev), grip = gripAt(x, y); let row = null, line = null, over = null;
  if (grip?.g === 'dot') { over = fHover; row = fHoverRow; } else {
    for (let i = F.shapes.length - 1; i >= 0 && !row; i--) { const q = F.shapes[i]; if (q.type !== 'erd' || !fFree(q) || x < q.x - px(24) || x > q.x + q.w + px(24) || y < q.y || y > q.y + q.h) continue; const r = erdRowAt(q, y); if (r >= 0) row = { id: q.id, row: r }; break; }
    const h = row ? null : fhit(x, y); if (h?.t === 'edge' && erdEdge(fEdge(h.id))) line = h.id; if (h?.t === 'shape' && h.at !== 'inside') over = h.id;
    if (!over && fHover && fShape(fHover) && fFree(fShape(fHover))) { const b = boxOf(fShape(fHover)), z = px(DOT + 12); if (x > b.x - z && y > b.y - z && x < b.x + b.w + z && y < b.y + b.h + z) over = fHover; }   // the dots lie outside the shape: do not lose it on the way there
  }
  const same = over === fHover && line === fHoverEdge && row?.id === fHoverRow?.id && row?.row === fHoverRow?.row; fHover = over; fHoverEdge = line; fHoverRow = row; if (!same) freeOver();
  const sign = over && fShape(over)?.type === 'embed' && onSign(fShape(over), x, y); $('freeSvg').style.cursor = fSpace ? 'grab' : sign ? 'pointer' : grip ? { dot: 'crosshair', size: grip.k === 'n' || grip.k === 's' ? 'ns-resize' : grip.k === 'e' || grip.k === 'w' ? 'ew-resize' : grip.k === 'nw' || grip.k === 'se' ? 'nwse-resize' : 'nesw-resize', scale: grip.k === 'nw' || grip.k === 'se' ? 'nwse-resize' : 'nesw-resize', turn: 'grab', bar: grip.flat ? 'ns-resize' : 'ew-resize', field: 'pointer' }[grip.g] || 'move' : fLinkMode && row ? 'crosshair' : over || line || row ? 'move' : '';
  if (row) fieldNote(ev, row); else edgeNote(ev, line);
}
function linkTo(from, to) {   // a finished connector
  const id = fNewId('e'), rel = fShape(from.shape).type === 'erd' && to.shape && fShape(to.shape).type === 'erd';
  fmut(() => { const e = { id, ly: F.curLayer, a: { ...from }, b: { ...to }, ...newLine(rel) }; if (!rel && to.shape) delete e.a.at; if (rel) autoPorts(e); F.edges.push(e); }); freeSelect([id]); return id;
}
const newLine = (rel) => (rel ? { kind: 'elbow', arrow: 'none', color: '', sw: 1.6, ca: 'N', cb: '1' } : { kind: 'elbow', arrow: 'end', color: '#4b5563', sw: 1.6, ...(fStyle?.line || {}) });
function autoPorts(e) {
  const A = fShape(e.a.shape), B = fShape(e.b.shape); if (!A || !B) return; const left = A.x + A.w / 2 < B.x + B.w / 2;
  if (Math.abs(A.x - B.x) < Math.min(A.w, B.w) * 0.6) { e.a.port = 'r'; e.b.port = 'r'; } else { e.a.port = left ? 'r' : 'l'; e.b.port = left ? 'l' : 'r'; }
}
function growFrom(id, port) {   // a click on a blue dot (or Tab) adds the next shape on that side, already connected
  const s = fShape(id), box = isBox(s), gap = box ? 0 : 60, [dx, dy] = Core.SIDES[port], n = { ...clone(s), id: fNewId('n'), text: '', x: s.x + dx * (s.w + gap), y: s.y + dy * (s.h + Core.below(s) + gap) }; delete n.link; delete n.grp; delete n.rot; if (n.data || n.type === 'embed') { say(n.data ? 'Hình này lấy nội dung từ bảng dữ liệu, không thêm hình nối tiếp được.' : 'Khối này lấy hình từ tab khác, không thêm hình nối tiếp được. Kéo chấm xanh tới hình cần nối.', true); return; }
  const side = dx ? 'y' : 'x', step = (dx ? s.h : s.w) + 24, taken = () => F.shapes.some((q) => !isBox(q) && q.x < n.x + n.w && q.x + q.w > n.x && q.y < n.y + n.h && q.y + q.h > n.y); for (let i = 0; i < 40 && !box && taken(); i++) n[side] += step;
  if (box) { fmut(() => F.shapes.unshift(n)); freeSelect([n.id]); intoView(n); freeEditText(n.id); return; }   // a lane or frame gets a neighbour, not a connector
  fmut(() => { F.shapes.push(n); F.edges.push({ id: fNewId('e'), ly: F.curLayer, a: { shape: id, port }, b: { shape: n.id, port: Core.OPP[port] }, ...newLine(false) }); }); freeSelect([n.id]); intoView(n); freeEditText(n.id);
}
function dropMenu(from, x, y, ev) {   // a connector let go over empty paper
  const s = fShape(from.shape), put = (id) => () => { const p = id ? PALETTE.find((q) => q.id === id) : null; let n; fmut(() => { n = p ? makeShape(p, x, y) : { ...clone(s), id: fNewId('n'), text: '', x: fsnap(x - s.w / 2), y: fsnap(y - s.h / 2) }; delete n.link; delete n.grp; F.shapes.push(n); fIndex(); F.edges.push({ id: fNewId('e'), ly: F.curLayer, a: { ...from }, b: { shape: n.id }, ...newLine(s.type === 'erd' && n.type === 'erd') }); }); freeSelect([n.id]); if (n.type !== 'erd') freeEditText(n.id); };
  popAt(ev.clientX, ev.clientY, [!s.data && s.type !== 'embed' && ['Thêm hình giống hình nguồn', put('')], s.type !== 'rect' && ['Thêm hình chữ nhật', put('rect')], s.type !== 'diamond' && ['Thêm hình thoi (quyết định)', put('diamond')], s.type !== 'terminator' && ['Thêm hình bắt đầu, kết thúc', put('terminator')], '-', ['Chỉ vẽ mũi tên tới đây', () => linkTo(from, { x: fsnap(x), y: fsnap(y) })]]);
}
$('freeSvg').addEventListener('contextmenu', (ev) => {
  ev.preventDefault(); if (tab !== 'free') return; clearTimeout(fEditT); const [x, y] = fworld(ev), h = fhit(x, y); if (h && !fSel.has(h.id)) freeSelect(expandGroups(new Set([h.id]))); else if (!h) freeSelect([]); fDrag = null;
  const one = fSel.size === 1 ? fObj([...fSel][0]) : null, sh = [...fSel].filter(fShape), some = fSel.size > 0;
  popAt(ev.clientX, ev.clientY, [
    ...(one?.type === 'embed' ? embedMenu(one.id) : []), one && !one.data && one.type !== 'embed' && ['Sửa chữ', () => (one.type === 'erd' ? erdEdit(one.id, -1, 'title') : freeEditText(one.id))], one?.data && ['Sửa dữ liệu…', () => openDataEditor(one.id)], one?.data && ['Tách thành hình rời', explodeSel, { off: one.type !== 'smart' }], one && '-', ...(one?.type && one.type !== 'embed' ? [...linkMenu(freeAd, one.id), '-'] : []),
    some && ['Cắt', () => { freeCopy(); delFree(); }], some && ['Sao chép', freeCopy], ['Dán vào đây', () => freePaste([x, y]), { off: !fClip }], some && ['Nhân đôi', freeDuplicate], some && ['Lưu vào Hình của tôi…', saveMine], some && ['Xóa', delFree, { danger: true }],
    some && '-', some && ['Đưa lên trước', () => freeOrder('front')], some && ['Đưa ra sau', () => freeOrder('back')], sh.length > 1 && ['Nhóm lại', groupSel], sh.some((id) => fShape(id).grp) && ['Bỏ nhóm', ungroupSel],
    some && '-', one && ['Chép kiểu dáng', copyStyle], some && ['Dán kiểu dáng', pasteStyle, { off: !fStyle }], one && !one.type && (one.wp || one.bend || one.lo) && ['Xếp lại đường đi', resetLines],
    !some && ['Chèn sơ đồ từ tab khác…', insertTabs], !some && '-', !some && ['Chọn tất cả', selectAll], !some && ['Vừa khung', zoomFit],
  ]);
});

// ---------- cards next to the cursor ----------
const noteCard = () => { let c = document.getElementById('fieldNote'); if (!c) { c = document.createElement('div'); c.id = 'fieldNote'; c.className = 'fcard'; c.hidden = true; document.body.appendChild(c); } return c; };
function showCard(ev, html) { const c = noteCard(); c.innerHTML = html; c.hidden = false; const w = c.offsetWidth, h = c.offsetHeight; c.style.left = Math.min(ev.clientX + 18, innerWidth - w - 8) + 'px'; c.style.top = clamp(ev.clientY - 10, 8, Math.max(8, innerHeight - h - 8)) + 'px'; }
const endName = (q) => { const s = fShape(q.shape), a = s?.attrs?.[q.row]; return `${esc(s ? s.text : '?')}${a ? '.<b>' + esc(a.name) + '</b>' : ''}`; };
const KEY_VI = { pk: 'Khóa chính', fk: 'Khóa ngoại', uk: 'Khóa duy nhất' }, USE_VI = { ok: ['Có, dùng để nối', '#16a34a'], mid: ['Khóa phụ, để lọc', '#d97706'], no: ['Không dùng nối', '#dc2626'] };
function fieldNote(ev, hit) {   // what the field under the cursor is, its note, and what it is linked to
  const s = hit && fShape(hit.id), a = s?.attrs?.[hit.row]; if (!a) { noteCard().hidden = true; return; }
  const links = F.edges.filter((e) => erdEdge(e) && ['a', 'b'].some((k) => e[k].shape === s.id && e[k].row === hit.row)).map((e) => { const mine = e.a.shape === s.id && e.a.row === hit.row ? 'a' : 'b'; return `<div><i style="background:${relColor(e)}"></i>${endName(e[mine === 'a' ? 'b' : 'a'])} <small>${cardOf(e)}</small></div>`; }), use = USE_VI[a.use];
  const row = (l, v) => (v ? `<div class="fr"><small>${l}</small><span>${v}</span></div>` : '');
  showCard(ev, `<b class="mono">${esc(a.name || '(chưa đặt tên)')}</b><small>${esc(s.text || '')}${KEY_VI[a.key] ? ' · ' + KEY_VI[a.key] : ''}</small>` + row('Mô tả', esc(a.type)) + row('Ý nghĩa', esc(a.note).replace(/\n/g, '<br>')) + row('Ai cấp', esc(a.who)) + row('Ví dụ', a.ex ? `<span class="mono">${esc(a.ex)}</span>` : '') + row('Dùng nối?', use ? `<b style="color:${use[1]}">${use[0]}</b>` : '') + row('Nối với', links.join('')) + (!fieldHasNote(a) && !a.type && !links.length ? '<small>Chưa có ghi chú. Chọn bảng rồi mở "ghi chú" dưới trường này để ghi ý nghĩa, ai cấp, ví dụ.</small>' : ''));
}
function edgeNote(ev, id) { const e = id && fEdge(id); if (!e) { noteCard().hidden = true; return; } showCard(ev, `<div><i style="background:${relColor(e)}"></i><b>Quan hệ ${cardOf(e)}</b></div><div>${endName(e.a)} → ${endName(e.b)}</div>${e.label ? `<small>${esc(e.label)}</small>` : ''}<small>Nhấp đúp một trường để giữ sáng các đường của nó.</small>`); }

// ---------- typing on the page ----------
const shapeName = (s) => (s ? String(s.text || (s.type === 'embed' ? s.src : '') || SHAPE[s.type]?.name || s.type).split('\n')[0].slice(0, 60) : '');
const hasRows = (s) => /\n|\|/.test(s.text || '') || ['class', 'ui-grid', 'ui-list', 'ui-tabs'].includes(s.type);   // text whose lines mean something: Enter starts a new line
function freeEditText(id, first) {
  const o = fObj(id); if (!o) return; let b, opt; fieldNote(null);
  if (o.type) { const e = Core.below(o) ? { x: o.x + o.w / 2 - 80, y: o.y + o.h + 2, w: 160, h: 24 } : o.rot ? { x: o.x + o.w / 2 - Math.max(o.w, 120) / 2, y: o.y + o.h / 2 - 20, w: Math.max(o.w, 120), h: 40 } : isBox(o) ? (SHAPE[o.type].box === 'l' ? { x: o.x, y: o.y + o.h / 2 - 18, w: 180, h: 36 } : { x: o.x, y: o.y, w: Math.min(o.w, 320), h: 32 }) : o; b = freeBox(e); opt = { fs: (o.fs || 13) * fvp.k, align: { l: 'left', r: 'right' }[o.align] || 'center', lines: hasRows(o) }; }
  else { const p = edgePts(o), q = o.label ? Core.labelBox(o, p) : null, m = Core.alongPath(p, .5); b = freeBox(q || { x: m.x - 60, y: m.y - 13, w: 120, h: 26 }); opt = { fs: (o.fs || 12) * fvp.k, minWidth: 120, placeholder: 'Nhãn của đường nối' }; }
  const ta = inlineEdit(b, first ?? (o.type ? o.text : o.label), { ...opt, caret: first === undefined ? '' : 'end' }, (v, how) => {
    if (v !== null) fmut(() => { const t = fObj(id); if (!t) return; if (t.type) { t.text = v; if (t.type === 'text' && !v.trim()) { F.shapes = F.shapes.filter((s) => s !== t); return; } if (t.type === 'text') fitText(t); } else if (v.trim()) t.label = v.trim(); else delete t.label; });
    else if (o.type === 'text' && !o.text && fHist.length) { fSel = new Set(); fRestore(fHist.pop()); syncUndo(); } if (how === 'tab' && fShape(id)) growFrom(id, 'r');
  }); return ta;
}
function fitText(s) { const fs = s.fs || 13, rows = String(s.text).split('\n'), w = Math.max(...rows.map((t) => Core.textWidth(t, fs, s.bold))) + 18; if (s.wide) return; s.w = clamp(Math.ceil(w), 40, 420); s.h = Math.max(24, Math.ceil(Core.wrapText(s.text, s.w - 16, fs, s.bold).length * fs * 1.25 + 10)); }   // a loose text is as large as its words
function erdAddField(id) { const s = fShape(id); if (!s) return; fmut(() => { s.attrs.push({ name: '', type: '', key: '' }); }); erdEdit(id, fShape(id).attrs.length - 1, 'name'); }
function erdEdit(id, row, part) {   // the table name, a field name or a type, edited in place; Enter goes down, Tab goes across
  const s = fShape(id); if (!s) return; fieldNote(null); const a = row >= 0 ? s.attrs[row] : null; let b, v;
  if (!a) { b = { x: s.x + 6, y: s.y + 3, w: s.w - 12, h: 24 }; v = s.text || ''; } else { const x0 = a.key ? 40 : 8, y = erdTop(s) + row * ERD_ROW + 1; b = part === 'type' ? { x: s.x + s.w * .5, y, w: s.w * .5 - 4, h: ERD_ROW - 2 } : { x: s.x + x0, y, w: s.w * .5 - x0 + 4, h: ERD_ROW - 2 }; v = a[part] || ''; }
  const blank = () => { const t = fShape(id)?.attrs[row]; return t && !t.name && !t.type && !t.key; };
  inlineEdit(freeBox(b), v, { fs: 12 * fvp.k, align: a ? 'left' : 'center', mono: true, minHeight: 24, minWidth: 80, keys: { ArrowUp: 'up', ArrowDown: 'enter' } }, (t, how) => {
    if (!fShape(id)) return; if (t === null) { if (a && blank()) fmut(() => { fShape(id).attrs.splice(row, 1); }); return; }
    fmut(() => { const q = fShape(id); if (!a) q.text = t.trim() || q.text; else if (q.attrs[row]) q.attrs[row][part] = t.trim(); });
    if (how === 'enter') { const q = fShape(id); if (row + 1 >= q.attrs.length) { if (a && blank()) { fmut(() => { q.attrs.splice(row, 1); }); return; } erdAddField(id); } else erdEdit(id, row + 1, a ? part : 'name'); } else if (how === 'tab' && a) erdEdit(id, row, part === 'name' ? 'type' : 'name'); else if (how === 'back' && a) erdEdit(id, part === 'type' ? row : Math.max(0, row - 1), part === 'type' ? 'name' : 'type'); else if (how === 'up') erdEdit(id, row - 1, a && row ? part : 'title'); else if (!how && a && blank()) fmut(() => { fShape(id).attrs.splice(row, 1); });
  });
}

// ---------- adding ----------
const viewCenter = () => { const r = $('freeSvg').getBoundingClientRect(); return [(r.width / 2 - fvp.x) / fvp.k, (r.height / 2 - fvp.y) / fvp.k]; };
function makeShape(p, cx, cy) {   // a palette entry as a new object centred at a point, with the usual colours
  const k = SHAPE[p.type], s = { id: fNewId('n'), ly: F.curLayer, type: p.type, x: fsnap(cx - p.w / 2), y: fsnap(cy - p.h / 2), w: p.w, h: p.h, text: '', fill: '#ffffff', stroke: '#1d1d1f', sw: 1.5, fs: 13, color: '#1d1d1f', ...clone(k.set || {}), ...clone(p.set || {}) };
  if (fStyle?.fresh && !k.set && !p.set) Object.assign(s, fStyle.shape); if (p.type === 'erd') { s.attrs ||= [{ name: 'id', type: 'bigint', key: 'pk' }, { name: 'cot_1', type: 'text', key: '' }, { name: 'cot_2', type: 'text', key: '' }]; s.h = erdH(s); } return s;
}
function freeSpotAt(w, h) {   // the middle of the view, or the nearest place there that is not taken
  const [cx, cy] = viewCenter(), r = $('freeSvg').getBoundingClientRect(), W = r.width / fvp.k / 2, H = r.height / fvp.k / 2, busy = (x, y) => F.shapes.some((s) => fVisible(s) && !isBox(s) && s.x < x + w / 2 + 10 && s.x + s.w > x - w / 2 - 10 && s.y < y + h / 2 + 10 && s.y + s.h > y - h / 2 - 10);
  if (!busy(cx, cy)) return [cx, cy];
  for (let ring = 0; ring < 14; ring++) for (let i = -ring; i <= ring; i++) for (const [a, b] of [[i, ring], [i, -ring], [ring, i], [-ring, i]]) { const x = cx + a * 40, y = cy + b * 40; if (Math.abs(x - cx) + w / 2 < W && Math.abs(y - cy) + h / 2 < H && !busy(x, y)) return [x, y]; }
  if (w > W || h > H) { const b = Core.pageBounds(F.pages[F.cur], F, bdOn()); if (b) return [b[2] + 40 + w / 2, b[1] + h / 2]; } return [cx + 20, cy + 20];   // something large goes to the right of everything else
}
function placeShape(p, x, y) { let s; fmut(() => { s = makeShape(p, x, y); if (isBox(s)) F.shapes.unshift(s); else F.shapes.push(s); }); freeSelect([s.id]); return s.id; }
function addObject(o, x, y) { const s = { ...o, id: fNewId('n'), ly: F.curLayer }; if (x !== undefined) { s.x = fsnap(x - s.w / 2); s.y = fsnap(y - s.h / 2); } fmut(() => { F.shapes.push(s); }); freeSelect([s.id]); intoView(s); return s.id; }   // a self-building diagram or a chart
function addShape(id, x, y) { const p = PALETTE.find((q) => q.id === id); if (!p) return ''; const [cx, cy] = x === undefined ? freeSpotAt(p.w, p.h) : [x, y]; return placeShape(p, cx, cy); }
const LINES = [['line', 'Đường thẳng', { arrow: 'none' }], ['arrow', 'Mũi tên', {}], ['dashed', 'Mũi tên nét đứt', { dstyle: 'dash' }], ['both', 'Mũi tên hai đầu', { arrow: 'both' }], ['elbow', 'Mũi tên gấp khúc', { kind: 'elbow' }], ['elbowd', 'Gấp khúc nét đứt', { kind: 'elbow', dstyle: 'dash' }], ['curve', 'Đường cong', { kind: 'curved' }], ['curved', 'Đường cong nét đứt', { kind: 'curved', dstyle: 'dash' }], ['inherit', 'Kế thừa (UML)', { ha: 'none', hb: 'tri', kind: 'elbow' }], ['implement', 'Cài đặt giao diện (UML)', { ha: 'none', hb: 'tri', kind: 'elbow', dstyle: 'dash' }], ['compose', 'Hợp thành (UML)', { ha: 'diaf', hb: 'none', kind: 'elbow' }], ['aggregate', 'Tập hợp (UML)', { ha: 'dia', hb: 'none', kind: 'elbow' }], ['crow', 'Một nhiều (chân chim)', { ha: 'one', hb: 'omany', kind: 'elbow' }], ['crow0', 'Một, không hoặc nhiều', { ha: 'one', hb: 'zmany', kind: 'elbow' }], ['message', 'Luồng thông điệp (BPMN)', { ha: 'circ', hb: 'open', dstyle: 'dash' }], ['cross', 'Đứt, không đi được', { hb: 'cross', ha: 'none' }]];
function addLine(kind, x, y) {
  const k = LINES.find((q) => q[0] === kind); if (!k) return ''; const step = k[2].kind ? 50 : 0, [cx, cy] = x === undefined ? freeSpotAt(150, 60) : [x, y], id = fNewId('e'); fmut(() => { F.edges.push({ id, ly: F.curLayer, a: { x: fsnap(cx - 70), y: fsnap(cy - step / 2) }, b: { x: fsnap(cx + 70), y: fsnap(cy + step / 2) }, kind: 'straight', arrow: 'end', color: '#1d1d1f', sw: 1.6, ...k[2] }); }); freeSelect([id]); return id;
}
function addImageFile(file, cx, cy) {
  if (!file || !/^image\//.test(file.type)) { say('Chỉ chèn được tệp ảnh (PNG, JPG, GIF, SVG, WebP)', true); return; } if (file.size > 6 * 1024 * 1024) { say('Ảnh lớn hơn 6 MB, hãy thu nhỏ trước khi chèn', true); return; }
  const rd = new FileReader(); rd.onload = () => { const img = new Image(); img.onerror = () => say('Không đọc được ảnh này', true); img.onload = () => { const k = Math.min(1, 360 / Math.max(img.naturalWidth, img.naturalHeight, 1)), w = Math.max(20, Math.round((img.naturalWidth || 200) * k)), h = Math.max(20, Math.round((img.naturalHeight || 200) * k)), [x, y] = cx === undefined ? freeSpotAt(w, h) : [cx, cy]; addObject({ type: 'image', src: rd.result, w, h, text: '', fill: 'transparent', stroke: 'transparent', sw: 0, fs: 13, color: '#1d1d1f' }, x, y); }; img.src = rd.result; }; rd.readAsDataURL(file);
}
function splitEdge(eid, s) {   // a shape dropped on a connector goes in between
  const e = fEdge(eid), n = { ...clone(e), id: fNewId('e'), a: { shape: s.id } }; for (const k of ['wp', 'cp', 'bend', 'lo', 'label', 'ca', 'ha']) delete n[k]; e.b = { shape: s.id }; for (const k of ['wp', 'cp', 'bend', 'cb']) delete e[k]; F.edges.push(n);
}
const linkable = (h) => h?.t === 'shape' && h.at !== 'inside' && fShape(h.id).type !== 'embed';   // a tab let go over a shape is linked to it, over empty paper it becomes a block
$('freeCanvas').addEventListener('dragover', (ev) => {
  if ([...ev.dataTransfer.types].some((t) => t === 'text/spc-free' || t === 'Files')) { ev.preventDefault(); return; } if (!isTab(ev)) return;
  ev.preventDefault(); const h = fhit(...fworld(ev), 'shape'), on = linkable(h) ? h.id : ''; ev.dataTransfer.dropEffect = on ? 'link' : 'copy'; dropHint(on ? freeAd.name(on) : ''); if (fHover !== (on || null)) { fHover = on || null; freeOver(); }
}); $('freeCanvas').addEventListener('dragleave', (ev) => { if (!$('freeCanvas').contains(ev.relatedTarget)) dropHint(''); });
$('freeCanvas').addEventListener('drop', (ev) => {
  const file = ev.dataTransfer.files?.[0], [x, y] = fworld(ev); if (file && /^image\//.test(file.type)) { ev.preventDefault(); ev.stopPropagation(); addImageFile(file, x, y); return; }
  if (isTab(ev)) { ev.preventDefault(); const sh = tabOf(ev), h = fhit(x, y, 'shape'); fHover = null; if (linkable(h)) { dropLink(freeAd, h.id, sh); return; } dropHint(''); if (sh === P.sheets[P.active]) { say('Không chèn được trang vào chính nó', true); return; } if (sh) insertEmbeds([sh.title], '', [x, y]); return; }
  const raw = ev.dataTransfer.getData('text/spc-free'); if (!raw) return; ev.preventDefault(); const o = JSON.parse(raw); $('freePal').blur();
  if (o.mine) putMine(o.mine, x, y); else if (o.line) addLine(o.line, x, y); else if (o.smart) addObject(Core.smartShape(o.smart, 0, 0), x, y); else if (o.chart) addObject(Core.chartShape(o.chart, 0, 0), x, y);
  else { const h = fhit(x, y), p = PALETTE.find((q) => q.id === o.shape), on = h?.t === 'edge' && !loose(fEdge(h.id)) && !erdEdge(fEdge(h.id)) && p && !SHAPE[p.type].box ? h.id : ''; if (!on) { addShape(o.shape, x, y); return; } let s; fmut(() => { s = makeShape(p, x, y); F.shapes.push(s); fIndex(); splitEdge(on, s); }); freeSelect([s.id]); }
});

// ---------- operations on the selection ----------
const selectAll = () => freeSelect([...F.shapes, ...F.edges].filter(fFree).map((o) => o.id));
function delFree() {
  const ids = new Set(fSel); if (!ids.size) return;
  fSel = new Set(); fmut(() => { F.shapes = F.shapes.filter((s) => !ids.has(s.id)); F.edges = F.edges.filter((e) => !ids.has(e.id) && !ids.has(e.a.shape) && !ids.has(e.b.shape)); });
}
function clipOf(ids) {   // shapes with the connectors between them
  const all = withContents(new Set(ids)), sh = F.shapes.filter((s) => all.has(s.id)), set = new Set(sh.map((s) => s.id)), ok = (q) => !q.shape || set.has(q.shape); return clone({ shapes: sh, edges: F.edges.filter((e) => ok(e.a) && ok(e.b) && (all.has(e.id) || e.a.shape || e.b.shape)) });
}
function pasteClip(c, dx, dy) {   // adds copies to the page without a commit; returns the new ids
  const map = {}, gs = {}, out = [], lay = new Set(F.layers.map((l) => l.id)), ly = (o) => (lay.has(o.ly) ? o.ly : F.curLayer), at = (q) => ({ ...q, x: q.x + dx, y: q.y + dy });
  for (const s of clone(c.shapes)) { const id = fNewId('n'); map[s.id] = id; out.push(id); const n = { ...s, id, ly: ly(s), x: s.x + dx, y: s.y + dy }; if (s.grp) n.grp = s.grp.split('/').map((g) => (gs[g] ||= fNewId('g'))).join('/'); F.shapes.push(n); }
  for (const e of clone(c.edges)) { const id = fNewId('e'), n = { ...e, id, ly: ly(e) }; if ((n.a.shape && !map[n.a.shape]) || (n.b.shape && !map[n.b.shape])) continue; for (const k of ['a', 'b']) n[k] = n[k].shape ? { ...n[k], shape: map[n[k].shape] } : at(n[k]); if (n.wp) n.wp = n.wp.map(at); if (n.cp) n.cp = at(n.cp); if (Number.isFinite(n.bend)) n.bend += e.a.port === 't' || e.a.port === 'b' ? dy : dx; out.push(id); F.edges.push(n); } fIndex(); return out;
}
function freeCopy() {
  if (!fSel.size) { say('Chưa chọn gì để sao chép', true); return null; } const c = clipOf(fSel); if (!c.shapes.length && !c.edges.length) { say('Đường nối này gắn với hình chưa được chọn. Hãy chọn cả hai hình ở hai đầu.', true); return null; }
  fClip = { ...c, page: F.pages[F.cur].id }; fPasteN = 0; say('Đã sao chép ' + (c.shapes.length + c.edges.length) + ' đối tượng'); return fClip;
}
function freePaste(at, clip) {
  const c = clip || fClip; if (!c) { say('Chưa sao chép gì', true); return; } const d = Core.normFree({ pages: [{ id: 'p', name: '', shapes: c.shapes, edges: c.edges }], layers: F.layers }).pages[0], m = new Map(d.shapes.map((s) => [s.id, s])), b = Core.boundsOf([...d.shapes, ...d.edges], (id) => m.get(id)); if (!b) return; let dx, dy;
  if (at) { dx = at[0] - (b[0] + b[2]) / 2; dy = at[1] - (b[1] + b[3]) / 2; } else { const r = $('freeSvg').getBoundingClientRect(), v = { x: -fvp.x / fvp.k, y: -fvp.y / fvp.k, w: r.width / fvp.k, h: r.height / fvp.k }, seen = b[0] < v.x + v.w && b[2] > v.x && b[1] < v.y + v.h && b[3] > v.y; fPasteN++; if (seen) { dx = dy = 20 * fPasteN; if (c.page && c.page !== F.pages[F.cur].id && fPasteN === 1) dx = dy = 0; } else { const [cx, cy] = viewCenter(); dx = cx - (b[0] + b[2]) / 2 + 20 * (fPasteN - 1); dy = cy - (b[1] + b[3]) / 2 + 20 * (fPasteN - 1); } }
  if (F.grid !== false) { dx = Math.round(dx / 10) * 10; dy = Math.round(dy / 10) * 10; } let ids; fmut(() => { ids = pasteClip(d, dx, dy); }); fInside = ''; freeSelect(ids);
}
function freeDuplicate() { if (!fSel.size) return; const c = clipOf(fSel); let ids; fmut(() => { ids = pasteClip(c, 20, 20); }); freeSelect(ids); }
function freeOrder(how) {   // within the list of shapes and the list of lines
  const move = (list) => { const pick = list.filter((o) => fSel.has(o.id)), rest = list.filter((o) => !fSel.has(o.id)); if (!pick.length) return list; if (how === 'front') return [...rest, ...pick]; if (how === 'back') return [...pick, ...rest]; const up = how === 'up', out = [...list]; for (let i = up ? out.length - 2 : 1; up ? i >= 0 : i < out.length; i += up ? -1 : 1) { const j = up ? i + 1 : i - 1; if (fSel.has(out[i].id) && !fSel.has(out[j].id)) [out[i], out[j]] = [out[j], out[i]]; } return out; };
  fmut(() => { F.shapes = move(F.shapes); F.edges = move(F.edges); });
}
function freeAlign(kind) {
  const ss = [...fSel].map(fShape).filter(Boolean), dist = kind === 'distH' || kind === 'distV'; if (ss.length < (dist ? 3 : 2)) { say(dist ? 'Cần chọn từ ba hình' : 'Cần chọn từ hai hình', true); return; }
  const L = Math.min(...ss.map((s) => s.x)), R = Math.max(...ss.map((s) => s.x + s.w)), T = Math.min(...ss.map((s) => s.y)), B = Math.max(...ss.map((s) => s.y + s.h));
  fmut(() => {
    if (dist) { const h = kind === 'distH', at = h ? 'x' : 'y', sz = h ? 'w' : 'h', list = [...ss].sort((a, b) => a[at] - b[at]), gap = ((h ? R - L : B - T) - list.reduce((n, s) => n + s[sz], 0)) / (list.length - 1); let cur = h ? L : T; for (const s of list) { s[at] = Math.round(cur * 10) / 10; cur += s[sz] + gap; } return; }
    for (const s of ss) { if (kind === 'left') s.x = L; else if (kind === 'right') s.x = R - s.w; else if (kind === 'cx') s.x = (L + R) / 2 - s.w / 2; else if (kind === 'top') s.y = T; else if (kind === 'bottom') s.y = B - s.h; else if (kind === 'cy') s.y = (T + B) / 2 - s.h / 2; else if (kind === 'sameW') s.w = ss[0].w; else if (kind === 'sameH' && s.type !== 'erd') s.h = ss[0].h; }
  });
}
function groupSel() { const ids = [...fSel].filter(fShape); if (ids.length < 2) { say('Cần chọn từ hai hình để nhóm', true); return; } const g = fNewId('g'); fmut(() => { for (const id of ids) { const s = fShape(id); s.grp = s.grp ? g + '/' + s.grp : g; } }); say('Đã nhóm ' + ids.length + ' hình. Nhấp đúp để sửa từng hình trong nhóm.'); }
function ungroupSel() { fInside = ''; fmut(() => { for (const id of fSel) { const s = fShape(id); if (s?.grp) { const r = s.grp.split('/').slice(1).join('/'); if (r) s.grp = r; else delete s.grp; } } }); }   // the outermost level only
const SHAPE_LOOK = ['fill', 'stroke', 'sw', 'color', 'fs', 'bold', 'italic', 'underline', 'align', 'va', 'dash', 'op'], LINE_LOOK = ['kind', 'arrow', 'ha', 'hb', 'color', 'sw', 'dash', 'dstyle', 'fs', 'bold', 'r'];
const lookOf = (o, list) => Object.fromEntries(list.filter((k) => o[k] !== undefined).map((k) => [k, o[k]]));
function copyStyle() { const o = fObj([...fSel][0]); if (!o) return; fStyle = o.type ? { ...(fStyle || {}), shape: lookOf(o, SHAPE_LOOK) } : { ...(fStyle || {}), line: lookOf(o, LINE_LOOK) }; say('Đã chép kiểu dáng. Chọn hình khác rồi "Dán kiểu dáng".'); }
function pasteStyle() { if (!fStyle) { say('Chưa chép kiểu dáng nào', true); return; } fmut(() => { for (const id of fSel) { const o = fObj(id), look = o.type ? fStyle.shape : fStyle.line; if (!look) continue; for (const k of o.type ? SHAPE_LOOK : LINE_LOOK) if (look[k] === undefined) delete o[k]; else o[k] = look[k]; } }); }
function resetLines() { fmut(() => { for (const id of fSel) { const e = fEdge(id); if (e) for (const k of ['wp', 'cp', 'bend', 'lo']) delete e[k]; } }); }
function autoLayout(dir) {   // shapes placed in ranks along their connectors: the selection, or everything that is connected
  const pick = [...fSel].map(fShape).filter((s) => s && !isBox(s)), whole = pick.length < 2, on = new Set(F.edges.filter((e) => e.a.shape && e.b.shape && e.a.shape !== e.b.shape).flatMap((e) => [e.a.shape, e.b.shape])), list = (whole ? F.shapes : pick).filter((s) => fFree(s) && !isBox(s) && !s.rot && (!whole || on.has(s.id)));
  if (list.length < 2) { say('Chưa có hình nào nối với nhau để xếp', true); return; } const ids = new Set(list.map((s) => s.id)), links = F.edges.filter((e) => ids.has(e.a.shape) && ids.has(e.b.shape)), pos = Core.layered(list.map((s) => ({ id: s.id, w: s.w, h: s.h + Core.below(s) })), links.map((e) => [e.a.shape, e.b.shape]), { dir, gapRank: links.some((e) => e.label) ? 110 : 70, gapNode: 34 }), x0 = Math.min(...list.map((s) => s.x)), y0 = Math.min(...list.map((s) => s.y));
  fmut(() => { for (const s of list) { const p = pos.get(s.id); s.x = fsnap(x0 + p.x); s.y = fsnap(y0 + p.y); } for (const e of links) { for (const k of ['wp', 'cp', 'bend', 'lo']) delete e[k]; if (erdEdge(e)) autoPorts(e); else for (const k of ['a', 'b']) { delete e[k].port; delete e[k].at; } } }); if (whole) freeFit();
}
function explodeSel() { const id = [...fSel][0], s = fShape(id); if (s?.type !== 'smart') return; const g = fNewId('g'), r = Core.explodeSmart(s, fNewId); fmut(() => { const i = F.shapes.indexOf(s); for (const q of r.shapes) q.grp = g; F.shapes.splice(i, 1, ...r.shapes); F.edges.push(...r.edges); }); freeSelect(r.shapes.map((q) => q.id)); say('Đã tách thành ' + r.shapes.length + ' hình rời, đang nhóm chung.', false, ['Hoàn tác', doUndo]); }

// ---------- view ----------
function freeFit() {
  const r = $('freeSvg').getBoundingClientRect(), b = Core.pageBounds(F.pages[F.cur], F, bdOn()); if (!r.width) return; if (!b) { fvp = { x: 40, y: 40, k: 1 }; freeDraw(); syncZoom(); return; }
  const w = Math.max(1, b[2] - b[0]), h = Math.max(1, b[3] - b[1]); fvp.k = clamp(Math.min((r.width - 80) / w, (r.height - 90) / h), .1, 1.25); fvp.x = (r.width - w * fvp.k) / 2 - b[0] * fvp.k; fvp.y = (r.height - 20 - h * fvp.k) / 2 - b[1] * fvp.k; fvp.fresh = false; freeDraw(); syncZoom();
}
function freeZoomAt(k, cx, cy) { const r = $('freeSvg').getBoundingClientRect(), x = cx === undefined ? r.width / 2 : cx - r.left, y = cy === undefined ? r.height / 2 : cy - r.top, k0 = fvp.k; k = clamp(k, .1, 5); fvp.k = k; fvp.x = x - (x - fvp.x) * k / k0; fvp.y = y - (y - fvp.y) * k / k0; freeView(); freeOver(); syncZoom(); }
function intoView(s) { const r = $('freeSvg').getBoundingClientRect(), b = freeBox(s), m = 30, L = b.left - r.left, T = b.top - r.top; let dx = 0, dy = 0; if (L + b.width > r.width - m) dx = r.width - m - L - b.width; if (L + dx < m) dx = m - L; if (T + b.height > r.height - 60) dy = r.height - 60 - T - b.height; if (T + dy < m) dy = m - T; if (dx || dy) { fvp.x += dx; fvp.y += dy; freeView(); } }
$('freeSvg').addEventListener('wheel', (ev) => { ev.preventDefault(); if (inlineBox) closeInline(true); if (ev.ctrlKey || ev.metaKey) { freeZoomAt(fvp.k * Math.exp(-wheelStep(ev) * 0.01), ev.clientX, ev.clientY); return; } const m = ev.deltaMode === 1 ? 16 : ev.deltaMode === 2 ? 400 : 1; fvp.x -= (ev.shiftKey && !ev.deltaX ? ev.deltaY : ev.deltaX) * m; fvp.y -= (ev.shiftKey && !ev.deltaX ? 0 : ev.deltaY) * m; freeView(); }, { passive: false });
let fPinch = 1; $('freeSvg').addEventListener('gesturestart', (ev) => { ev.preventDefault(); fPinch = fvp.k; }); $('freeSvg').addEventListener('gesturechange', (ev) => { ev.preventDefault(); freeZoomAt(fPinch * ev.scale, ev.clientX, ev.clientY); });

// ---------- keyboard and clipboard ----------
let fPasteT = 0, fCutT = 0;
document.addEventListener('keydown', (ev) => {
  if (tab !== 'free' || typing()) return; const mod = ev.ctrlKey || ev.metaKey, key = ev.key.toLowerCase(), one = fSel.size === 1 ? fObj([...fSel][0]) : null, stop = () => ev.preventDefault();
  if (ev.key === ' ' && !mod) { stop(); fSpace = true; $('freeSvg').style.cursor = 'grab'; return; }
  if (ev.key === 'Escape') { if (fDrag) { stop(); fRestore(fNow); return; } if (!fLinkMode && !fPin && !fInside && !fSel.size) return; stop(); if (fLinkMode) setLinkMode(false); fPin = null; fInside = ''; freeSelect([]); return; }
  if (fDrag) return; if (commonKeys(ev)) return;
  if (ev.key === 'Delete' || ev.key === 'Backspace') { stop(); delFree(); return; }
  if (mod && key === 'a') { stop(); selectAll(); return; } if (mod && ev.altKey && ev.code === 'KeyC') { stop(); copyStyle(); return; } if (mod && ev.altKey && ev.code === 'KeyV') { stop(); pasteStyle(); return; }
  if (mod && key === 'c') { freeCopy(); return; } if (mod && key === 'x') { clearTimeout(fCutT); if (freeCopy()) fCutT = setTimeout(delFree, 150); return; }   // the cut event below does it with the system clipboard; without one it is done here
  if (mod && key === 'v') { clearTimeout(fPasteT); fPasteT = setTimeout(() => freePaste(), 120); return; }   // the paste event below brings the system clipboard; without one the last copy made here is used
  if (mod && key === 'd') { stop(); freeDuplicate(); return; } if (mod && key === 'g') { stop(); if (ev.shiftKey) ungroupSel(); else groupSel(); return; }
  if (mod && (ev.key === ']' || ev.key === '[')) { stop(); freeOrder(ev.key === ']' ? (ev.shiftKey ? 'front' : 'up') : ev.shiftKey ? 'back' : 'down'); return; }
  if (mod) return;
  if (key.startsWith('arrow')) { stop(); if (!fSel.size) { const z = 60; fvp.x += key === 'arrowleft' ? z : key === 'arrowright' ? -z : 0; fvp.y += key === 'arrowup' ? z : key === 'arrowdown' ? -z : 0; freeView(); return; } const st = ev.shiftKey || F.grid === false ? 1 : 10, dx = key === 'arrowleft' ? -st : key === 'arrowright' ? st : 0, dy = key === 'arrowup' ? -st : key === 'arrowdown' ? st : 0; fmut(() => shiftBy(moving(withContents(new Set([...fSel].filter((id) => fFree(fObj(id)))))), dx, dy)); return; }
  if (ev.key === '/') { stop(); $('freeSearch').focus(); $('freeSearch').select(); return; }
  if (ev.key === 'Tab' && one?.type && one.type !== 'erd') { stop(); growFrom(one.id, ev.shiftKey ? 'b' : 'r'); return; }
  if (one && (ev.key === 'Enter' || ev.key === 'F2')) { stop(); if (one.type === 'embed') openEmbed(one.id); else if (one.data) openDataEditor(one.id); else if (one.type === 'erd') erdEdit(one.id, -1, 'title'); else freeEditText(one.id); return; }
  if (one?.type && !one.data && !['erd', 'image', 'embed'].includes(one.type) && ev.key.length === 1 && !ev.altKey && !ev.isComposing) freeEditText(one.id, '');   // typing over a selected shape replaces its text; the key itself goes on into the box, so Vietnamese typing works
});
document.addEventListener('keyup', (ev) => { if (ev.key === ' ') { fSpace = false; $('freeSvg').style.cursor = ''; } }); window.addEventListener('blur', () => { fSpace = false; });
const fKeys = () => tab === 'free' && !typing();
for (const t of ['beforecopy', 'beforecut', 'beforepaste']) document.addEventListener(t, (ev) => { if (fKeys()) ev.preventDefault(); });   // WebKit sends copy and paste events without a text selection only when asked to
const clipHtml = (c) => `<meta charset="utf-8"><span data-spc="${btoa(unescape(encodeURIComponent(JSON.stringify(c))))}">${c.shapes.map((s) => esc(s.text || '')).filter(Boolean).join('<br>')}</span>`;
for (const t of ['copy', 'cut']) document.addEventListener(t, (ev) => { if (!fKeys() || !fSel.size || !ev.clipboardData) return; const c = freeCopy(); if (!c) return; ev.preventDefault(); ev.clipboardData.setData('text/plain', c.shapes.map((s) => s.text || '').filter(Boolean).join('\n') || ' '); ev.clipboardData.setData('text/html', clipHtml(c)); if (t === 'cut') { clearTimeout(fCutT); delFree(); } });
document.addEventListener('paste', (ev) => {   // from this app, a picture, cells from a spreadsheet, or plain text
  if (!fKeys() || !ev.clipboardData) return; clearTimeout(fPasteT); const cd = ev.clipboardData, own = /data-spc="([A-Za-z0-9+/=]+)"/.exec(cd.getData('text/html') || ''); ev.preventDefault();
  if (own) { try { const c = JSON.parse(decodeURIComponent(escape(atob(own[1])))); if (JSON.stringify(c) !== JSON.stringify(fClip)) { fClip = c; fPasteN = 0; } freePaste(); return; } catch (e) { /* not ours after all */ } }
  const file = [...(cd.files || [])].find((f) => /^image\//.test(f.type)), text = cd.getData('text/plain') || ''; if (file && !text.includes('\t')) { addImageFile(file); return; }
  if (text.includes('\t')) { const o = Core.smartShape('table', 0, 0, { data: { rows: parseTsv(text) } }), [x, y] = freeSpotAt(o.w, o.h); addObject(o, x, y); say('Đã dán thành bảng. Nhấp đúp vào bảng để sửa.'); return; }
  if (Core.isMermaid(text)) { openMermaid(text); return; }
  if (text.trim() && text !== ' ') { if (/^\s*(<|%3C)(mxfile|mxGraphModel)/i.test(text)) { let xml = text.trim(); if (xml[0] === '%') try { xml = decodeURIComponent(xml); } catch (e) { /* as it came */ } freeFromDrawio(xml, '').then((d) => freePaste(null, d.pages[0])).catch((e) => say('Không đọc được đoạn draw.io: ' + e.message, true)); return; } const t = text.trim().slice(0, 4000), [x, y] = freeSpotAt(220, 60), p = PALETTE.find((q) => q.id === 'text'); let s; fmut(() => { s = makeShape(p, x, y); s.text = t; fitText(s); F.shapes.push(s); }); freeSelect([s.id]); return; }
  if (fClip) freePaste();
});

// ---------- pages ----------
function freePages() {
  $('freePages').innerHTML = F.pages.map((p, i) => `<button type="button" class="pgtab${i === F.cur ? ' on' : ''}" data-pg="${i}" title="Nhấp đúp để đổi tên, bấm chuột phải để xem lệnh">${esc(p.name)}</button>`).join('') + '<button type="button" class="pgtab" id="pgAdd" title="Thêm trang vào tab này" aria-label="Thêm trang">＋</button>';
  $('freePages').querySelectorAll('[data-pg]').forEach((b) => {
    const i = +b.dataset.pg; b.onclick = () => switchPage(i); b.ondblclick = () => renamePage(i);
    b.oncontextmenu = (ev) => { ev.preventDefault(); popAt(ev.clientX, ev.clientY, [['Đổi tên', () => renamePage(i)], ['Nhân bản trang', () => copyPage(i)], ['Sang trái', () => movePage(i, i - 1), { off: i === 0 }], ['Sang phải', () => movePage(i, i + 1), { off: i === F.pages.length - 1 }], '-', ['Xóa trang', () => delPage(i), { off: F.pages.length < 2, danger: true }]]); };
  }); $('pgAdd').onclick = addPage;
}
const pageViews = new Map(), viewKey = () => (P?.sheets[P.active]?.id || '') + '/' + F.pages[F.cur].id;   // where each page was scrolled to
const keepView = () => { pageViews.set(viewKey(), { ...fvp }); };
function showView() { const v = pageViews.get(viewKey()); if (v) { fvp = { ...v }; freeDraw(); syncZoom(); } else freeFit(); }
function openPage(i) { closeInline(true); F.cur = clamp(i, 0, F.pages.length - 1); fSel = new Set(); fPin = null; fInside = ''; fIndex(); showView(); freePanel(); freePages(); }
function switchPage(i) { if (i === F.cur || !F.pages[i]) return; keepView(); openPage(i); fNow = fSnap(); autosave(); }
const pageName = () => { let n = F.pages.length + 1; while (F.pages.some((p) => p.name === 'Trang ' + n)) n++; return 'Trang ' + n; }, pageId = () => { let n = F.pages.length + 1; while (F.pages.some((p) => p.id === 'p' + n)) n++; return 'p' + n; };
function pageChange(fn, open) { keepView(); fn(); if (open !== undefined) openPage(open); fCommit(); }   // adding, copying, moving and deleting pages can be undone like any other change
function addPage() { pageChange(() => F.pages.push({ id: pageId(), name: pageName(), shapes: [], edges: [] }), F.pages.length); }
function copyPage(i) { pageChange(() => F.pages.splice(i + 1, 0, { ...clone(F.pages[i]), id: pageId(), name: F.pages[i].name + ' (bản sao)' }), i + 1); }
function movePage(i, to) { const cur = F.pages[F.cur]; fmut(() => { const [p] = F.pages.splice(i, 1); F.pages.splice(to, 0, p); F.cur = F.pages.indexOf(cur); }); }
function delPage(i) { if (F.pages.length < 2) return; const name = F.pages[i].name, next = i < F.cur || F.cur >= F.pages.length - 1 ? Math.max(0, F.cur - (i <= F.cur ? 1 : 0)) : F.cur; pageChange(() => F.pages.splice(i, 1), Math.min(next, F.pages.length - 2)); say('Đã xóa trang "' + name + '"', false, ['Hoàn tác', doUndo]); }
async function renamePage(i) { const v = await askText('Tên trang', F.pages[i].name); if (v && v.trim()) fmut(() => { F.pages[i].name = v.trim(); }); }

// ---------- files ----------
const freeOut = (d) => { const o = Core.normFree(d || F); return { diagram_type: 'spc-freeform', version: 1, ...o }; };
const freeFromDrawio = (text, name) => Core.fromDrawio(text, name);
KIND.free = {
  label: 'Vẽ tự do', color: '#ff9f0a', nouns: ['hình', 'đường nối'], bar: 'barFree', stage: 'freeStage', drawn: true,
  blank: () => Core.blankFree(), data: () => JSON.parse(fSnap()), hist: () => ({ h: fHist, f: fFut, v: { ...fvp } }), picked: () => [...fSel].filter(fShape),
  load(d, ph) { freeSet(d); fNow = fSnap(); fHist = ph?.h || []; fFut = ph?.f || []; fSel = new Set(); fDrag = null; fPin = null; fInside = ''; fHover = fHoverRow = fHoverEdge = null; fvp = ph?.v ? { ...ph.v } : { x: 40, y: 40, k: 1, fresh: true }; },
  show() { $('cFGrid').checked = F.grid !== false; freeTools(); if (fvp.fresh && F.shapes.length + F.edges.length + (F.backdrop ? 1 : 0)) freeFit(); else freeDraw(); freePanel(); freePages(); },
  undo: freeUndo, redo: freeRedo,
  items(d) { return Core.normFree(d).pages.flatMap((p) => [...p.shapes.map((s) => [0, p.id + ':' + s.id, JSON.stringify({ ...s, id: 0 })]), ...p.edges.map((e) => [1, p.id + ':' + e.id, JSON.stringify({ ...e, id: 0 })])]); },
  nameOf(d, g, id) { const [pid, oid] = id.split(':'), p = Core.normFree(d).pages.find((q) => q.id === pid), s = (q) => { const o = p?.shapes.find((z) => z.id === q); return o ? shapeName(o) : '?'; }; if (g === 0) return s(oid); const e = p?.edges.find((q) => q.id === oid); return e ? (e.label ? e.label + ': ' : '') + (e.a.shape ? s(e.a.shape) : 'đầu tự do') + ' → ' + (e.b.shape ? s(e.b.shape) : 'đầu tự do') : id; },
  accepts: (j) => j.diagram_type === 'spc-freeform' || (!j.diagram_type && (Array.isArray(j.shapes) || (Array.isArray(j.pages) && !!j.pages[0]?.shapes))),
  read(j) { const d = Core.normFree(j); delete d.diagram_type; return d; }, json: (d) => ['.spcflow.json', freeOut(d)],
  parts: (d) => Core.normFree(d).pages.flatMap((p) => p.shapes.filter((s) => s.text || s.type === 'embed').map((s) => [p.id + ':' + s.id, shapeName(s)])),
  async html(d) { return { html: Core.drawingHtml(d.meta?.title || '', await this.pages(d)), links: {} }; }, async pages(d, opt) { const doc = Core.normFree(d); return Core.freePages(doc, { ...opt, embed: await embedLook(doc, opt) }); },
  links: (d) => Object.fromEntries((d.pages || [d]).flatMap((p) => (p.shapes || []).map((s) => [p.id + ':' + s.id, Core.linksOf(s.type === 'embed' ? s.src : s.link)])).filter(([, l]) => l.length)),
  relink(d, fn) { for (const p of d.pages || [d]) for (const s of p.shapes || []) { if (s.type === 'embed') s.src = String(fn(s.src || '') || ''); else if (s.link) { const v = Core.mapLinks(s.link, fn); if (v) s.link = v; else delete s.link; } } if (d.backdrop?.from) d.backdrop.from = fn(d.backdrop.from); },
  reveal(ids) { const i = F.pages.findIndex((p) => ids.some((id) => id.split(':')[0] === p.id)); if (i < 0) return; if (i !== F.cur) switchPage(i); const on = ids.map((id) => id.split(':')[1]).filter(fShape); if (!on.length) return; freeSelect(on); const b = selBox(); if (b) intoView(b); freeOver(); },
  change: (fn) => fmut(() => fn(F)), check: (d, o) => Core.checkFree(d, { ...o, chart: (s) => Core.checkChart(s, kbOwn) }), tables: (d) => Core.freeTables(d),
  showFinding(q) { if (!q.ids.length) return true; if (q.page !== undefined && q.page !== F.cur) switchPage(q.page); freeSelect(q.ids); const b = selBox(); if (b) intoView(b); freeOver(); return true; },
  copy: () => freeCopy(), paste(c) { fClip = c; fPasteN = 0; freePaste(); }, zoom: { get: () => fvp.k, set: (k) => freeZoomAt(k), fit: freeFit },
};
freeSet(Core.blankFree()); fNow = fSnap();
