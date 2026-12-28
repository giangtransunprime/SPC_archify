/* Table editor (ERD). Model E = the archify `erd` schema with every table placed by `pos`, plus two fields of ours:
   `links` {tableId: tab title} and `opts` {anchor, text}. The picture is archify's own (renderErd); the selection,
   handles and drag previews are drawn on top of it from the renderer's layout report. When archify refuses the model
   (tables overlapping, a foreign key without a target...) the pane draws its own draft with a report of the same
   shape, so every gesture keeps working and the diagram can be repaired by dragging. */
const HEAD_H = 30, ROW_H = 20, PAD_B = 6, DEF_W = 240;
const TAG_HUES = ['#2563eb', '#16a34a', '#c2410c', '#9333ea', '#be185d', '#0f766e', '#a16207'];
const KEY_COL = { pk: '#b7791f', fk: '#be185d', uk: '#667085' };
const KEY_OPTS = [['', '—'], ['pk', 'PK'], ['fk', 'FK'], ['uk', 'UK'], ['pk,fk', 'PK, FK'], ['fk,uk', 'FK, UK']];
const REL_HUES = [['', 'Theo kiểu nét'], ['database', 'Tím'], ['frontend', 'Xanh lơ'], ['backend', 'Xanh lá'], ['cloud', 'Vàng cam'], ['messagebus', 'Cam'], ['security', 'Đỏ hồng']];

let E = JSON.parse($('seedErd').textContent);
let eSel = null;                         // {kind:'table', id} | {kind:'multi', ids:[...]} | {kind:'rel', index}
const selIds = (s0 = eSel) => (s0?.kind === 'table' ? [s0.id] : s0?.kind === 'multi' ? s0.ids : []);
const snapStep = () => Math.max(1, +$('sSnap').value || 10);
const snapV = (v) => (!$('cSnap').checked ? Math.round(v) : Math.round(v / snapStep()) * snapStep());
let eClip = null;                        // tables (and the relationships among them) copied by Ctrl+C
let eHist = [], eFut = [], eOpen = new Set();   // eOpen: columns whose extra fields are unfolded in the panel
let eLast = null, eKey = '', ERep = null, eShift = [0, 0];   // the picture on screen, the model it was drawn from, its layout report, the offset from model to picture
const eSnap = () => JSON.stringify(E);
const eOpt = () => ({ anchor: E.opts?.anchor !== false, text: !!E.opts?.text });
const keysOf = (a) => (a.key == null ? [] : Array.isArray(a.key) ? a.key : [a.key]);
const setKeys = (a, ks) => {
  ks = [...new Set(ks)].sort((p, q) => 'pk,fk,uk'.indexOf(p) - 'pk,fk,uk'.indexOf(q));
  if (!ks.length) delete a.key; else a.key = ks.length === 1 ? ks[0] : ks;
  if (!ks.includes('fk')) delete a.references;
};
const tbl = (id) => E.entities.find((t) => t.id === id);
// archify refuses a table whose title or whose longest "name + type" row does not fit (erd/header-text-capacity,
// erd/attribute-text-capacity), so a table here is never narrower than archify's own measurement.
const units = (s) => ArchifyBrowser.textUnits(s || '');
function reqWidth(t) {
  const widest = Math.max(0, ...t.attributes.map((a) => { const n = keysOf(a).length; return n ? n * 22 + (n - 1) * 3 - 2 : 0; }));
  const keyCol = Math.max(30, widest ? widest + 5 : 0);
  return Math.ceil(Math.max(units(t.label) * 0.6 * 11 + 44, Math.max(0, ...t.attributes.map((a) => units(a.name) * 0.6 * 11 + (a.type ? units(a.type) * 0.6 * 10.5 + 8 : 0))) + 24 + keyCol));
}
const tw = (t) => Math.max(t.width || DEF_W, reqWidth(t));
function subLines(t) { // same greedy wrap as archify's source note: 9.5px text inside the table minus its padding
  const words = String(t.sublabel || '').replace(/\s+/g, ' ').trim().split(' ').filter(Boolean); if (!words.length) return 0;
  const room = tw(t) - 24, fit = (x) => units(x) * 0.6 * 9.5 <= room; let n = 0, line = '';
  for (const w of words) { const nx = line ? line + ' ' + w : w; if (fit(nx)) line = nx; else { if (line) n++; line = w; } }
  return Math.min(3, n + (line ? 1 : 0));
}
const th = (t) => HEAD_H + Math.max(1, t.attributes.length) * ROW_H + PAD_B + (subLines(t) ? subLines(t) * 12 + 6 : 0);
const hueOf = (t) => { const s = t.tag || ''; let h = 0; for (const c of s) h = (h * 31 + c.charCodeAt(0)) >>> 0; return s ? TAG_HUES[h % TAG_HUES.length] : '#475467'; };
const slug = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').replace(/[^A-Za-z0-9]+/g, '_').replace(/^_+|_+$/g, '');

function eNorm() {
  E.meta ||= {}; E.entities ||= []; E.relationships ||= [];
  const hasGrid = E.entities.some((t) => !Array.isArray(t.pos) && Number.isFinite(t.row) && Number.isFinite(t.col));
  if (hasGrid) { // a grid-placed spec: turn cells into coordinates once, then the grid block is gone
    const g = { gapX: 56, gapY: 44, entityW: DEF_W, ...(E.layout || {}) }, o = g.origin || [32, 40];
    const rowH = {}; E.entities.forEach((t) => { t.attributes ||= []; const r = t.row ?? 0; rowH[r] = Math.max(rowH[r] || 0, th(t)); });
    const rows = Object.keys(rowH).map(Number).sort((a, b) => a - b), top = {}; let y = o[1];
    rows.forEach((r) => { top[r] = y; y += rowH[r] + g.gapY; });
    E.entities.forEach((t) => { if (!Array.isArray(t.pos)) t.pos = [o[0] + (t.col ?? 0) * ((t.width || g.entityW) + g.gapX), top[t.row ?? 0] ?? o[1]]; });
  }
  E.entities.forEach((t, i) => {
    t.attributes ||= [];
    if (!Array.isArray(t.pos)) t.pos = [40 + (i % 3) * 330, 40 + Math.floor(i / 3) * 280];
    delete t.row; delete t.col;
  });
  if (E.layout?.anchor === 'column') E.opts = { ...(E.opts || {}), anchor: true };
  if (E.layout?.cardinalityStyle === 'text') E.opts = { ...(E.opts || {}), text: true };
  delete E.layout;
}
eNorm();
const withErd = (d, fn) => { const keep = E; E = clone(d); try { eNorm(); return fn(); } finally { E = keep; } };   // run fn on a document that is not on screen

// ---------- model operations ----------
function selectIds(ids) { // one id selects a table, several make a group, none clears
  ids = [...new Set(ids)].filter((id) => tbl(id));
  eSel = !ids.length ? null : ids.length === 1 ? { kind: 'table', id: ids[0] } : { kind: 'multi', ids };
}
const refreshSel = () => { erdDraw(); erdPanel(); erdButtons(); };
const fkPairs = () => new Set(E.entities.flatMap((t) => t.attributes.filter((a) => a.references).map((a) => t.id + '>' + a.references.split('.')[0])));
function emut(fn, keepSel) {
  const before = eSnap(), had = fkPairs();
  if (fn() === false) { E = JSON.parse(before); return false; } eNorm();
  const now = fkPairs(), keyed = (set, r) => set.has(r.from + '>' + r.to) || set.has(r.to + '>' + r.from);
  E.relationships = E.relationships.filter((r) => tbl(r.from) && tbl(r.to) && !(keyed(had, r) && !keyed(now, r)));   // a line that stood for a foreign key goes when the key goes
  for (const id of Object.keys(E.links || {})) if (!tbl(id)) Core.setLinks(E, id, undefined);
  if (Array.isArray(E.meta.views)) { E.meta.views.forEach((v) => { v.focus = (v.focus || []).filter((f) => tbl(f)); }); E.meta.views = E.meta.views.filter((v) => v.focus.length); if (!E.meta.views.length) delete E.meta.views; }
  if (eSnap() === before) return false;
  eHist.push(before); if (eHist.length > 100) eHist.shift(); eFut = [];
  if (!keepSel && eSel?.kind === 'table' && !tbl(eSel.id)) eSel = null;
  if (eSel?.kind === 'multi') selectIds(eSel.ids);
  if (eSel?.kind === 'rel' && !E.relationships[eSel.index]) eSel = null;
  refreshSel(); autosave(); return true;
}
function erdUndo() { if (!eHist.length) return; eFut.push(eSnap()); E = JSON.parse(eHist.pop()); eSel = null; refreshSel(); autosave(); }
function erdRedo() { if (!eFut.length) return; eHist.push(eSnap()); E = JSON.parse(eFut.pop()); eSel = null; refreshSel(); autosave(); }
function erdButtons() {
  if (tab !== 'erd') return; syncUndo();
  $('bAddCol').disabled = eSel?.kind !== 'table'; $('bDelE').disabled = !eSel;
  $('barAlign').style.display = selIds().length > 1 ? 'contents' : 'none';
  $('cAnchor').checked = eOpt().anchor; $('cText').checked = eOpt().text;
  ddFollow();
}
function newId(label) {
  let base = slug(label) || 'Bang'; if (!/^[A-Za-z]/.test(base)) base = 'T_' + base;
  let id = base, n = 2; while (tbl(id)) id = base + '_' + n++;
  return id;
}
const rectOf = (t) => [t.pos[0], t.pos[1], t.pos[0] + tw(t), t.pos[1] + th(t)];
const overlap = (a, b, m = 0) => a[0] < b[2] + m && b[0] < a[2] + m && a[1] < b[3] + m && b[1] < a[3] + m;
function overlapping() { // ids of tables that cover another table (archify refuses these)
  const bad = new Set();
  for (let i = 0; i < E.entities.length; i++) for (let j = i + 1; j < E.entities.length; j++) if (overlap(rectOf(E.entities[i]), rectOf(E.entities[j]))) { bad.add(E.entities[i].id); bad.add(E.entities[j].id); }
  return bad;
}
function freeSpot(start, w, h) { // first spot at or after `start` (scanning right, then down) that touches no table
  for (let y = start[1]; y < start[1] + 4000; y += 40) for (let x = start[0]; x < start[0] + 2400; x += 40) {
    const r = [x, y, x + w, y + h]; if (!E.entities.some((t) => overlap(r, rectOf(t), 30))) return [x, y];
  }
  return start;
}
function addTable(at) {
  const id = newId('Bang_Moi'), r = $('stage').getBoundingClientRect(), mid = at || (erdFrame.svg ? erdFrame.point({ clientX: r.width / 2 - 60, clientY: 90 }).map((v, i) => v - eShift[i]) : [40, 40]);
  const pos = freeSpot([Math.round(mid[0] / 20) * 20, Math.round(mid[1] / 20) * 20], DEF_W, HEAD_H + ROW_H + PAD_B);
  if (!emut(() => { E.entities.push({ id, label: id, pos, attributes: [{ name: 'id', type: 'bigint', key: 'pk' }] }); })) return;
  eSel = { kind: 'table', id }; refreshSel(); setTimeout(() => { if (tab === 'erd') erdDouble({ t: 'head', id }); }, 30);
}
function addCol(id) { const t = tbl(id || eSel?.id); if (t) editRow(t.id, t.attributes.length); }
function dropTables(ids) {   // take tables out; keys elsewhere that pointed at them lose their target
  const gone = new Set(ids); E.entities = E.entities.filter((q) => !gone.has(q.id)); E.relationships = E.relationships.filter((r) => !gone.has(r.from) && !gone.has(r.to));
  for (const q of E.entities) for (const a of q.attributes) if (a.references && gone.has(a.references.split('.')[0])) setKeys(a, keysOf(a).filter((k) => k !== 'fk'));
}
function dropCol(tid, i) { const [g] = tbl(tid).attributes.splice(i, 1); for (const t of E.entities) for (const a of t.attributes) if (a.references === tid + '.' + g.name) setKeys(a, keysOf(a).filter((k) => k !== 'fk')); }
function delSelErd() {
  if (!eSel || mode !== 'edit') return; const k = eSel; eSel = null;
  if (k.kind === 'rel') {
    const r = E.relationships[k.index], keys = E.entities.flatMap((t) => t.attributes.filter((a) => (t.id === r.from && (a.references || '').startsWith(r.to + '.')) || (t.id === r.to && (a.references || '').startsWith(r.from + '.'))).map((a) => t.label + '.' + a.name));
    emut(() => { E.relationships.splice(k.index, 1); for (const [a, b] of [[r.from, r.to], [r.to, r.from]]) for (const q of tbl(a)?.attributes || []) if ((q.references || '').startsWith(b + '.')) setKeys(q, keysOf(q).filter((x) => x !== 'fk')); });
    say('Đã xóa quan hệ' + (keys.length ? ' và bỏ khóa ngoại ' + keys.join(', ') : ''), false, ['Hoàn tác', doUndo]);
  } else { const ids = selIds(k), name = ids.length === 1 ? 'bảng "' + tbl(ids[0])?.label + '"' : ids.length + ' bảng'; emut(() => dropTables(ids)); say('Đã xóa ' + name, false, ['Hoàn tác', doUndo]); }
}
// Drag a column onto another table (or one of its columns): the source column becomes a foreign key and the
// 1-N relationship is added if the two tables have none yet. A table may point at itself (a tree of accounts).
function linkFK(sid, si, did, di) {
  const s = tbl(sid), d = tbl(did); if (!s || !d) return;
  if (sid === did && si === di) { say('Không nối một cột với chính nó', true); return; }
  const col = di == null ? d.attributes.find((a) => keysOf(a).includes('pk')) : d.attributes[di], a = s.attributes[si]; if (di != null && !col) return;
  if (sid === did && (!col || col === a)) { say('Thả lên cột khóa chính của bảng để tạo liên kết tự tham chiếu', true); return; }
  const joined = E.relationships.some((r) => (r.from === sid && r.to === did) || (r.from === did && r.to === sid));
  if (col && a.references === did + '.' + col.name && (joined || sid === did)) { say('Liên kết này đã có', true); return; }
  if (!col && joined) { say('Hai bảng đã có quan hệ; bảng đích chưa có khóa chính để gắn cột', true); return; }
  const ok = emut(() => {
    const A = tbl(sid).attributes[si]; if (col) { setKeys(A, [...keysOf(A), 'fk']); A.references = did + '.' + col.name; }
    if (!joined && sid !== did) E.relationships.push({ from: sid, to: did, fromCardinality: 'many', toCardinality: 'one' });
  });
  if (!ok) return;
  if (sid !== did) { eSel = { kind: 'rel', index: E.relationships.findIndex((r) => r.from === sid && r.to === did) }; if (eSel.index < 0) eSel = null; refreshSel(); }
  say(sid === did ? 'Đã nối ' + a.name + ' về ' + col.name + ' của chính bảng này' : col ? 'Đã nối ' + s.label + '.' + a.name + ' → ' + d.label + '.' + col.name : 'Đã nối hai bảng (bảng đích chưa có khóa chính nên chưa gắn cột khóa ngoại)');
}
function autoArrange() {   // the most connected table in the middle, its neighbours in columns left and right of it, the next ones further out
  if (!E.entities.length) return;
  const near = Object.fromEntries(E.entities.map((t) => [t.id, new Set()])); for (const r of E.relationships) { near[r.from]?.add(r.to); near[r.to]?.add(r.from); }
  const left = new Set(E.entities.map((t) => t.id)), pos = {}, byName = (a, b) => (tbl(a).tag || '').localeCompare(tbl(b).tag || '') || tbl(a).label.localeCompare(tbl(b).label, 'vi'); let top = 40;
  const single = [...left].filter((id) => !near[id].size); single.forEach((id) => left.delete(id));
  while (left.size) {
    const hub = [...left].sort((a, b) => near[b].size - near[a].size || byName(a, b))[0], cols = { 0: [hub] }, hgt = {}; left.delete(hub);
    const put = (id, c) => { (cols[c] ||= []).push(id); hgt[c] = (hgt[c] || 0) + th(tbl(id)) + 50; left.delete(id); };
    let ring = [[hub, 0]];
    while (ring.length) { const next = []; for (const [id, c] of ring) for (const q of [...near[id]].filter((x) => left.has(x)).sort(byName)) { const side = c === 0 ? ((hgt[-1] || 0) <= (hgt[1] || 0) ? -1 : 1) : Math.sign(c), k = c + side; put(q, k); next.push([q, k]); } ring = next; }
    const ks = Object.keys(cols).map(Number).sort((a, b) => a - b), size = (c) => cols[c].reduce((n, id) => n + th(tbl(id)) + 50, -50), H = Math.max(...ks.map(size)); let x = 40;
    for (const c of ks) { let y = top + (H - size(c)) / 2; const w = Math.max(...cols[c].map((id) => tw(tbl(id)))); for (const id of cols[c]) { pos[id] = [Math.round(x + (w - tw(tbl(id))) / 2), Math.round(y)]; y += th(tbl(id)) + 50; } x += w + 110; }
    top += H + 80;
  }
  let x = 40, rowH = 0; for (const id of single.sort(byName)) { const t = tbl(id); if (x > 40 && x + tw(t) > 1300) { x = 40; top += rowH + 50; rowH = 0; } pos[id] = [x, top]; x += tw(t) + 60; rowH = Math.max(rowH, th(t)); }
  emut(() => { for (const t of E.entities) t.pos = pos[t.id]; for (const r of E.relationships) delete r.via; }, true); zoomFit();
}

// ---------- geometry ----------
function colIndex(t, name) { return t.attributes.findIndex((a) => a.name === name); }
function relEnds(r) { // [{x,y,dir}] for from/to; dir = outward unit vector along x (+1 right / -1 left)
  const A = tbl(r.from), B = tbl(r.to); if (!A || !B) return null;
  let ya = A.pos[1] + HEAD_H / 2, yb = B.pos[1] + HEAD_H / 2;
  const fk = A.attributes.findIndex((a) => (a.references || '').startsWith(B.id + '.'));
  if (fk >= 0) { ya = A.pos[1] + HEAD_H + fk * ROW_H + ROW_H / 2; const ci = colIndex(B, A.attributes[fk].references.slice(B.id.length + 1)); if (ci >= 0) yb = B.pos[1] + HEAD_H + ci * ROW_H + ROW_H / 2; }
  else { const bk = B.attributes.findIndex((a) => (a.references || '').startsWith(A.id + '.')); if (bk >= 0) { yb = B.pos[1] + HEAD_H + bk * ROW_H + ROW_H / 2; const ci = colIndex(A, B.attributes[bk].references.slice(A.id.length + 1)); if (ci >= 0) ya = A.pos[1] + HEAD_H + ci * ROW_H + ROW_H / 2; } }
  const aR = A.pos[0] + tw(A), bR = B.pos[0] + tw(B);
  if (aR + 24 <= B.pos[0]) return [{ x: aR, y: ya, d: 1 }, { x: B.pos[0], y: yb, d: -1 }];
  if (bR + 24 <= A.pos[0]) return [{ x: A.pos[0], y: ya, d: -1 }, { x: bR, y: yb, d: 1 }];
  const right = Math.max(aR, bR) + 34;    // overlapping columns: loop around on the right
  return [{ x: aR, y: ya, d: 1, loop: right }, { x: bR, y: yb, d: 1, loop: right }];
}
function relPath(r) {
  const e = relEnds(r); if (!e) return null;
  const [a, b] = e;
  if (a.loop) return [[a.x, a.y], [a.loop, a.y], [b.loop, b.y], [b.x, b.y]];
  const mx = Math.round((a.x + b.x) / 2);
  return [[a.x, a.y], [mx, a.y], [mx, b.y], [b.x, b.y]];
}
function distSeg2(x, y, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy || 1;
  const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / l2));
  return Math.hypot(x - (a[0] + t * dx), y - (a[1] + t * dy));
}

// ---------- the picture ----------
const INK = { panel: '#ffffff', bg: '#ffffff', text: '#1d2430', muted: '#667085', line: '#c5ccd8', accent: ACCENT };
function ends(p, dir, card, optional, col) { // cardinality glyph at the end p; dir points away from the table
  const [x, y] = p; let s = '';
  const ln = (x1, y1, x2, y2) => `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${col}" stroke-width="1.6"/>`;
  if (card === 'many') s += ln(x + dir * 13, y, x, y - 6) + ln(x + dir * 13, y, x, y + 6) + ln(x + dir * 13, y, x, y);
  else s += ln(x + dir * 9, y - 6, x + dir * 9, y + 6);
  if (optional) s += `<circle cx="${x + dir * (card === 'many' ? 19 : 16)}" cy="${y}" r="4" fill="#fff" stroke="${col}" stroke-width="1.6"/>`;
  return s;
}
function erdMarkup() {   // the editor's own drawing, used while archify refuses the model
  const P = INK; let s = tagBoxMarkup();
  E.relationships.forEach((r, i) => {
    const pts = relPath(r), e = relEnds(r); if (!pts) return;
    const col = P.muted;
    const dash = r.variant === 'dashed' ? ' stroke-dasharray="6 4"' : '';
    s += `<g data-rel="${i}"><polyline points="${pts.map((q) => q.join(',')).join(' ')}" fill="none" stroke="${col}" stroke-width="1.5" stroke-linejoin="round"${dash}/>`
      + ends([e[0].x, e[0].y], e[0].d, r.fromCardinality, r.fromOptional, col) + ends([e[1].x, e[1].y], e[1].d, r.toCardinality, r.toOptional, col);
    if (r.label) { const m = pts[1][0] === pts[2][0] ? [pts[1][0], (pts[1][1] + pts[2][1]) / 2] : [(pts[1][0] + pts[2][0]) / 2, pts[1][1]]; s += `<text x="${m[0]}" y="${m[1] - 5}" text-anchor="middle" font-size="11" fill="${P.text}" stroke="${P.bg}" stroke-width="4" paint-order="stroke">${esc(r.label)}</text>`; }
    s += '</g>';
  });
  const clash = overlapping();
  for (const t of E.entities) {
    const [x, y] = t.pos, w = tw(t), h = th(t), hue = hueOf(t);
    const slots = Math.max(1, ...t.attributes.map((a) => keysOf(a).length)), nameX = x + 10 + slots * 24;
    s += `<g data-t="${esc(t.id)}"><title>${esc(t.sublabel || t.label)}</title>`
      + `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="8" fill="${P.panel}" stroke="${clash.has(t.id) ? '#d92d20' : hue}" stroke-opacity="${clash.has(t.id) ? 1 : .6}" stroke-width="${clash.has(t.id) ? 2.4 : 1.4}"${clash.has(t.id) ? ' stroke-dasharray="5 3"' : ''}/>`
      + `<path d="M${x} ${y + 8}a8 8 0 0 1 8-8h${w - 16}a8 8 0 0 1 8 8v${HEAD_H - 8}h${-w}z" fill="${hue}" fill-opacity=".16"/>`
      + `<line x1="${x}" x2="${x + w}" y1="${y + HEAD_H}" y2="${y + HEAD_H}" stroke="${hue}" stroke-opacity=".4"/>`;
    const tagW = t.tag ? Math.max(30, t.tag.length * 6.6 + 14) : 0;
    const maxLab = Math.max(4, Math.floor((w - 24 - tagW) / 7.6)), lab = t.label.length > maxLab ? t.label.slice(0, maxLab - 1) + '…' : t.label;
    s += `<text x="${x + 12}" y="${y + 20}" font-size="13.5" font-weight="700" fill="${P.text}">${esc(lab)}</text>`;
    if (t.tag) s += `<rect x="${x + w - tagW - 8}" y="${y + 7}" width="${tagW}" height="16" rx="8" fill="${P.panel}" stroke="${hue}"/><text x="${x + w - 8 - tagW / 2}" y="${y + 18.5}" text-anchor="middle" font-size="9.5" font-weight="700" fill="${hue}">${esc(t.tag)}</text>`;
    if (!t.attributes.length) s += `<text x="${x + 12}" y="${y + HEAD_H + 14}" font-size="11" fill="${P.muted}">(chưa có cột)</text>`;
    t.attributes.forEach((a, i) => {
      const ry = y + HEAD_H + i * ROW_H, ks = keysOf(a);
      if (i % 2) s += `<rect x="${x + 1}" y="${ry}" width="${w - 2}" height="${ROW_H}" fill="${hue}" fill-opacity=".05"/>`;
      ks.forEach((k, j) => { s += `<rect x="${x + 10 + j * 24}" y="${ry + 4}" width="21" height="12" rx="3" fill="${KEY_COL[k]}" fill-opacity="${k === 'uk' ? 0 : 1}" stroke="${KEY_COL[k]}"/><text x="${x + 20.5 + j * 24}" y="${ry + 13.2}" text-anchor="middle" font-size="8" font-weight="700" fill="${k === 'uk' ? KEY_COL[k] : '#fff'}">${k.toUpperCase()}</text>`; });
      s += `<text x="${nameX}" y="${ry + 14}" font-size="11.5" ${ks.includes('pk') ? 'font-weight="700" ' : ''}fill="${P.text}">${esc(a.name)}</text>`;
      if (a.type) { const maxC = Math.floor((w - (nameX - x) - units(a.name) * 6.9 - 16) / 6.1); if (maxC > 2) s += `<text x="${x + w - 10}" y="${ry + 14}" text-anchor="end" font-size="10.5" fill="${P.muted}">${esc(a.type.length > maxC ? a.type.slice(0, maxC - 1) + '…' : a.type)}</text>`; }
    });
    s += '</g>';
  }
  return s;
}
function gridMarkup() { // faint dots at the snap step, so the draft shows where a table will land
  if (!$('cSnap').checked) return '';
  const st = snapStep(); return `<defs><pattern id="eGrid" width="${st}" height="${st}" patternUnits="userSpaceOnUse"><circle cx="0" cy="0" r="0.9" fill="${INK.line}"/></pattern></defs><rect x="-6000" y="-6000" width="14000" height="14000" fill="url(#eGrid)" pointer-events="none"/>`;
}
function bbox() {
  if (!E.entities.length) return [0, 0, 400, 300];
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  for (const t of E.entities) { x0 = Math.min(x0, t.pos[0]); y0 = Math.min(y0, t.pos[1]); x1 = Math.max(x1, t.pos[0] + tw(t)); y1 = Math.max(y1, t.pos[1] + th(t)); }
  return [x0 - 40, y0 - 40, x1 + 70, y1 + 40];
}
function erdShiftOf() { // archify wants a positive canvas: erdOut moves every table by this much
  if (!E.entities.length) return [0, 0];
  const mx = Math.min(...E.entities.map((t) => t.pos[0])), my = Math.min(...E.entities.map((t) => t.pos[1]));
  return [mx < 32 ? 40 - mx : 0, my < 32 ? 40 - my : 0];
}
function selfLoops(rep) {   // archify draws no line from a table to itself; the key that points back at its own table gets a small loop at the right edge
  let s = '';
  for (const t of E.entities) {
    const e = rep.entities.find((q) => q.id === t.id); if (!e) continue; let n = 0;
    t.attributes.forEach((a, i) => {
      if (!(a.references || '').startsWith(t.id + '.')) return; const j = colIndex(t, a.references.slice(t.id.length + 1)); if (j < 0 || j === i || !e.rows[i] || !e.rows[j]) return;
      const x = e.x + e.width, y1 = e.rows[i].y + e.rows[i].height / 2, y2 = e.rows[j].y + e.rows[j].height / 2, out = x + 26 + n++ * 9;
      s += `<path d="M${x} ${y1}H${out}V${y2}H${x}" fill="none" stroke="${INK.muted}" stroke-width="1.5" stroke-linejoin="round"/>` + ends([x, y1], 1, 'many', false, INK.muted) + ends([x, y2], 1, 'one', false, INK.muted);
    });
  }
  return s;
}
/* {html, svg, report, shift, preset, err}: err is empty when archify drew the model, otherwise the reason and the picture is the draft */
function erdPart() {
  const bad = erdIssues(); let err = bad[0] || '';
  if (!err) {
    try {
      const o = ArchifyBrowser.buildErdPage(erdOut()), sh = erdShiftOf(), back = tagBoxMarkup(sh[0], sh[1]), loops = selfLoops(o.report); let svg = o.svg;
      if (back) svg = svg.replace('</defs>', () => '</defs>' + back);   // group frames lie behind the tables, in the exported page too
      if (loops) svg = svg.replace(/<\/svg>\s*$/, () => `<g data-self-reference="">${loops}</g></svg>`);
      return { html: svg === o.svg ? o.html : o.html.replace(o.svg, () => svg), svg, report: o.report, shift: sh, preset: E.meta.visual_preset || 'classic', err: '' };
    } catch (e) { err = explain(e, (id) => tbl(id)?.label || id); }
  }
  const b = bbox(), dx = -b[0], dy = -b[1], w = Math.round(b[2] - b[0]), h = Math.round(b[3] - b[1]);
  const report = { entities: E.entities.map((t) => ({ id: t.id, x: t.pos[0] + dx, y: t.pos[1] + dy, width: tw(t), height: th(t), headerHeight: HEAD_H, rows: t.attributes.map((a, i) => ({ y: t.pos[1] + dy + HEAD_H + i * ROW_H, height: ROW_H })) })),
    relationships: E.relationships.map((r) => ({ points: (relPath(r) || []).map((q) => [q[0] + dx, q[1] + dy]) })) };
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" font-family="system-ui,-apple-system,Segoe UI,Roboto,sans-serif"><rect width="${w}" height="${h}" fill="#fff"/><g transform="translate(${dx} ${dy})">${gridMarkup()}${erdMarkup()}</g>${selfLoops(report)}</svg>`;
  return { html: '', svg, report, shift: [dx, dy], preset: 'classic', err };
}
const erdFrame = archFrame($('erdPv'), { attach: erdAttach, placed: () => erdOverlay(), zoomed: () => { if (tab === 'erd') syncZoom(); } });
function erdDraw(force) {   // redraws only when the model changed; a new selection needs just the overlay
  if (tab !== 'erd') return; const key = eSnap();
  if (!force && eLast && key === eKey) { erdOverlay(); return; }
  eKey = key; eLast = erdPart(); ERep = eLast.report; eShift = eLast.shift;
  if (mode === 'view' && !eLast.err) erdFrame.view(eLast.html); else erdFrame.edit(eLast);
  if (eLast.err && E.entities.length) say('archify chưa vẽ được: ' + eLast.err + '. Đang hiện bản nháp, sửa xong sẽ tự chuyển lại.', true);
}

// ---------- selection, handles, gestures ----------
const rent = (id) => ERep?.entities.find((q) => q.id === id);
const eAcc = ACCENT;
function erdOverlay() {
  const svg = erdFrame.svg; if (!svg || !ERep || tab !== 'erd') return; svg.querySelector('#ed-ov')?.remove();
  const layer = (id, m) => { const g = svg.ownerDocument.createElementNS(SVGNS, 'g'); g.id = id; g.innerHTML = m; svg.appendChild(g); };
  badgeLayer(svg, Core.linkMap(E), rent, erdFrame.editing ? notesNow() : null); if (!erdFrame.editing) return; let m = '';
  if (eSel?.kind === 'table') {
    const e = rent(eSel.id);
    if (e) {
      m += `<rect x="${e.x - 4}" y="${e.y - 4}" width="${e.width + 8}" height="${e.height + 8}" rx="11" fill="none" stroke="${eAcc}" stroke-width="2.2" stroke-dasharray="6 3"/>`;
      for (const r of e.rows) for (const sx of [e.x, e.x + e.width]) m += `<circle cx="${sx}" cy="${r.y + r.height / 2}" r="5" fill="${eAcc}" stroke="#fff" stroke-width="1.5"/>`;
    }
  } else if (eSel?.kind === 'multi') {
    for (const id of eSel.ids) { const e = rent(id); if (e) m += `<rect x="${e.x - 4}" y="${e.y - 4}" width="${e.width + 8}" height="${e.height + 8}" rx="11" fill="none" stroke="${eAcc}" stroke-width="2.2" stroke-dasharray="6 3"/>`; }
  } else if (eSel?.kind === 'rel') {
    const r = ERep.relationships[eSel.index];
    if (r?.points.length) {
      m += `<polyline points="${r.points.map((q) => q.join(',')).join(' ')}" fill="none" stroke="${eAcc}" stroke-width="6" stroke-opacity=".4" stroke-linejoin="round"/>`;
      for (const q of [r.points[0], r.points[r.points.length - 1]]) m += `<circle cx="${q[0]}" cy="${q[1]}" r="6" fill="#fff" stroke="${eAcc}" stroke-width="2.2"/>`;
      for (let i = 1; i + 2 < r.points.length; i++) { const a = r.points[i], b = r.points[i + 1]; m += `<rect x="${(a[0] + b[0]) / 2 - 5}" y="${(a[1] + b[1]) / 2 - 5}" width="10" height="10" rx="2" fill="${eAcc}" stroke="#fff" stroke-width="1.5"/>`; }
    }
  }
  layer('ed-ov', m);
}
function rhit(x, y, k, noDots) { // x,y in the report's coordinates
  if (!noDots && eSel?.kind === 'rel') {
    const r = ERep.relationships[eSel.index];
    if (r?.points.length) {
      const n = r.points.length;
      if (Math.hypot(x - r.points[0][0], y - r.points[0][1]) < 9 * k) return { t: 'rend', index: eSel.index, end: 'from' };
      if (Math.hypot(x - r.points[n - 1][0], y - r.points[n - 1][1]) < 9 * k) return { t: 'rend', index: eSel.index, end: 'to' };
      for (let i = 1; i + 2 < n; i++) {
        const a = r.points[i], b = r.points[i + 1];
        if (Math.hypot(x - (a[0] + b[0]) / 2, y - (a[1] + b[1]) / 2) < 9 * k) return { t: 'rseg', index: eSel.index, i, vertical: Math.abs(a[0] - b[0]) < 0.01 };
      }
    }
  }
  if (!noDots && eSel?.kind === 'table') {
    const e = rent(eSel.id);
    if (e) for (let i = 0; i < e.rows.length; i++) for (const sx of [e.x, e.x + e.width]) if (Math.hypot(x - sx, y - (e.rows[i].y + e.rows[i].height / 2)) < 8 * k) return { t: 'dot', id: e.id, idx: i };
  }
  for (const e of [...ERep.entities].reverse()) {
    if (x >= e.x && x <= e.x + e.width && y >= e.y && y <= e.y + e.height) {
      if (y < e.y + e.headerHeight) return { t: 'head', id: e.id };
      const i = e.rows.findIndex((r) => y >= r.y && y < r.y + r.height);
      return i >= 0 ? { t: 'row', id: e.id, idx: i } : { t: 'body', id: e.id };
    }
  }
  for (let i = 0; i < ERep.relationships.length; i++) { const p = ERep.relationships[i].points; for (let j = 0; j < p.length - 1; j++) if (distSeg2(x, y, p[j], p[j + 1]) < 6 * k) return { t: 'rel', index: i }; }
  return null;
}
let eDrag = null, eDown = { key: '', t: 0 };
const erdScale = () => erdFrame.svg.getScreenCTM().a || 1;
const erdGhost = (html) => { const o = erdFrame.svg?.querySelector('#ed-ov'); if (!o) return; o.querySelector('#ed-ghost')?.remove(); if (!html) return; const w = o.ownerDocument.createElementNS(SVGNS, 'g'); w.id = 'ed-ghost'; w.setAttribute('pointer-events', 'none'); w.innerHTML = html; o.appendChild(w); };
function erdAttach(doc, editing) {
  const k = () => 1 / erdScale(), at = (ev) => { const [x, y] = erdFrame.point(ev); return [x, y, rhit(x, y, k())]; };
  doc.addEventListener('pointerdown', () => { commitField(); closeInline(true); closeMenus(); $('erdPv').contentWindow.focus(); }, true);
  doc.addEventListener('keydown', erdKeyHandler, true);
  const follow = frameLinks($('erdPv'), doc, editing, erdAd, (ev) => (erdFrame.svg && at(ev)[2]?.id) || ''); if (!editing) return;
  doc.addEventListener('contextmenu', (ev) => { ev.preventDefault(); if (erdFrame.svg) erdMenu(ev, at(ev)); });
  doc.addEventListener('pointerdown', (ev) => {
    if (!erdFrame.svg || eDrag) return; if (ev.button === 1) { ev.preventDefault(); erdFrame.pan(ev); return; } if (ev.button !== 0) return;
    const [x, y, h] = at(ev), now = Date.now(); ev.preventDefault();
    if (h && ['head', 'row', 'body'].includes(h.t) && goKey(ev) && follow(h.id, ev, true)) return;   // Cmd or Ctrl + click goes to the linked tab
    const key = h ? h.t + ':' + (h.id ?? h.index) + ':' + (h.idx ?? '') : 'bg:' + Math.round(x / 8) + ':' + Math.round(y / 8);
    if ((!h || ['head', 'row', 'rel', 'body'].includes(h.t)) && eDown.key === key && now - eDown.t < 450) { eDown = { key: '', t: 0 }; h ? erdDouble(h) : addTable([x - eShift[0], y - eShift[1]]); return; }
    eDown = { key, t: now };
    if (!h) { if (ev.shiftKey) { eDrag = { kind: 'band', x0: x, y0: y, base: selIds() }; return; } if (eSel) { eSel = null; refreshSel(); } erdFrame.pan(ev); return; }
    try { doc.documentElement.setPointerCapture(ev.pointerId); } catch (e) { /* synthetic events have no capture */ }
    if (h.t === 'dot') { eDrag = { kind: 'link', id: h.id, idx: h.idx }; return; }
    if (h.t === 'rend') { eDrag = { kind: 'rend', index: h.index, end: h.end }; return; }
    if (h.t === 'rseg') { eDrag = { kind: 'rseg', index: h.index, i: h.i, vertical: h.vertical, x0: x, y0: y }; return; }
    if (h.t === 'rel') { eSel = { kind: 'rel', index: h.index }; refreshSel(); return; }
    if (ev.shiftKey) { const ids = selIds(); selectIds(ids.includes(h.id) ? ids.filter((i) => i !== h.id) : [...ids, h.id]); refreshSel(); return; }
    if (!selIds().includes(h.id)) { selectIds([h.id]); refreshSel(); }
    const ids = selIds(); eDrag = { kind: 'move', id: h.id, ids, orig: Object.fromEntries(ids.map((i) => [i, [...tbl(i).pos]])), x0: x, y0: y, moved: false };
  });
  doc.addEventListener('pointermove', (ev) => {
    if (!erdFrame.svg) return; const [x, y] = erdFrame.point(ev), d = eDrag;
    if (!d) { const h = rhit(x, y, k()), c = !h ? 'default' : h.t === 'head' ? 'move' : h.t === 'dot' || h.t === 'rend' ? 'crosshair' : h.t === 'rseg' ? (h.vertical ? 'ew-resize' : 'ns-resize') : h.t === 'rel' ? 'pointer' : 'move'; if (doc.documentElement.style.cursor !== c) doc.documentElement.style.cursor = c; return; }
    const box = (te, t) => (te ? `<rect x="${te.x - 3}" y="${te.y - 3}" width="${te.width + 6}" height="${te.height + 6}" rx="10" fill="${eAcc}" fill-opacity=".1" stroke="${eAcc}" stroke-width="2"/>` + (t.t === 'row' ? `<rect x="${te.x}" y="${te.rows[t.idx].y}" width="${te.width}" height="${te.rows[t.idx].height}" fill="${eAcc}" fill-opacity=".25"/>` : '') : '');
    const line = (x1, y1) => `<line x1="${x1}" y1="${y1}" x2="${x}" y2="${y}" stroke="${eAcc}" stroke-width="2.5" stroke-dasharray="6 4"/>`;
    if (d.kind === 'move') {
      if (!d.moved && Math.hypot(x - d.x0, y - d.y0) < 6) return; d.moved = true;
      const o = d.orig[d.id], dx = snapV(o[0] + x - d.x0) - o[0], dy = snapV(o[1] + y - d.y0) - o[1];
      erdGhost(d.ids.map((i) => { const e = rent(i), q = d.orig[i]; return `<rect x="${q[0] + dx + eShift[0]}" y="${q[1] + dy + eShift[1]}" width="${e.width}" height="${e.height}" rx="8" fill="${eAcc}" fill-opacity=".12" stroke="${eAcc}" stroke-width="2" stroke-dasharray="6 4"/>`; }).join(''));
    } else if (d.kind === 'rend') { const r = ERep.relationships[d.index], f = d.end === 'from' ? r.points[r.points.length - 1] : r.points[0], t = rhit(x, y, k(), true); erdGhost(box(t && t.id !== undefined ? rent(t.id) : null, t) + line(f[0], f[1])); }
    else if (d.kind === 'rseg') erdGhost(`<polyline points="${bentPoints(d, x, y).map((q) => q.join(',')).join(' ')}" fill="none" stroke="${eAcc}" stroke-width="3" stroke-dasharray="6 4"/>`);
    else if (d.kind === 'band') erdGhost(ghostBox(Math.min(d.x0, x), Math.min(d.y0, y), Math.abs(x - d.x0), Math.abs(y - d.y0)));
    else { const e = rent(d.id), r = e.rows[d.idx], t = rhit(x, y, k(), true); erdGhost(box(t && t.id !== undefined ? rent(t.id) : null, t) + line(x < e.x + e.width / 2 ? e.x : e.x + e.width, r.y + r.height / 2)); }
  });
  doc.addEventListener('pointerup', (ev) => {
    const d = eDrag; if (!d) return; eDrag = null; erdGhost(''); if (!erdFrame.svg) return; const [x, y] = erdFrame.point(ev);
    if (d.kind === 'rend') applyRelEnd(d.index, d.end, rhit(x, y, k(), true));
    else if (d.kind === 'rseg') {
      const pts = bentPoints(d, x, y), was = ERep.relationships[d.index].points;
      if (pts.some((q, i) => q[0] !== was[i][0] || q[1] !== was[i][1])) emut(() => { E.relationships[d.index].via = pts.slice(1, -1).map((q) => [q[0] - eShift[0], q[1] - eShift[1]]); }, true);
    } else if (d.kind === 'band') {
      const b = [Math.min(d.x0, x), Math.min(d.y0, y), Math.max(d.x0, x), Math.max(d.y0, y)];
      selectIds([...d.base, ...ERep.entities.filter((e) => overlap([e.x, e.y, e.x + e.width, e.y + e.height], b)).map((e) => e.id)]); refreshSel();
    } else if (d.kind === 'move' && d.moved) {
      const o = d.orig[d.id], dx = snapV(o[0] + x - d.x0) - o[0], dy = snapV(o[1] + y - d.y0) - o[1];
      if (dx || dy) emut(() => { for (const i of d.ids) { const q = d.orig[i]; tbl(i).pos = [q[0] + dx, q[1] + dy]; } unvia(d.ids); }, true);
    } else if (d.kind === 'link') {
      const t = rhit(x, y, k(), true);
      if (t && t.id !== undefined) linkFK(d.id, d.idx, t.id, t.t === 'row' ? t.idx : null); else say('Thả lên một bảng (hoặc một cột của bảng) để tạo khóa ngoại');
    }
  });
}
function bentPoints(d, x, y) { // the selected relationship's path with one inner segment slid sideways (vertical) or up and down (horizontal)
  const pts = ERep.relationships[d.index].points.map((q) => [...q]), st = snapStep(), a = pts[d.i], b = pts[d.i + 1];
  if (d.vertical) { const v = Math.round((a[0] + x - d.x0) / st) * st; a[0] = v; b[0] = v; } else { const v = Math.round((a[1] + y - d.y0) / st) * st; a[1] = v; b[1] = v; }
  return pts;
}
function erdDouble(h) {
  const e = h.id !== undefined ? rent(h.id) : null, t = e && tbl(h.id); if (h.id !== undefined && !e) return;
  if (h.t === 'head') inlineEdit(erdFrame.toClient({ x: e.x, y: e.y, width: e.width, height: e.headerHeight }), t.label, { minWidth: 180, align: 'left' }, (v, after) => { if (v !== null && v.trim() && v !== t.label) emut(() => { tbl(h.id).label = v.trim(); }, true); if (after === 'enter' || after === 'tab') editRow(h.id, 0); });
  else if (h.t === 'row') editRow(h.id, h.idx); else if (h.t === 'body') editRow(h.id, t.attributes.length);
  else if (h.t === 'rel') {
    const r = E.relationships[h.index], p = ERep.relationships[h.index]?.points; if (!r || !p?.length) return; const i = Math.max(0, Math.floor((p.length - 1) / 2)), a = p[i], b = p[i + 1] || a;
    inlineEdit(erdFrame.toClient({ x: (a[0] + b[0]) / 2 - 60, y: (a[1] + b[1]) / 2 - 14, width: 120, height: 28 }), r.label || '', { minWidth: 140, placeholder: 'Nhãn quan hệ' }, (v) => { if (v === null || v.trim() === (r.label || '')) return; emut(() => { const q = E.relationships[h.index]; if (v.trim()) q.label = v.trim(); else delete q.label; }, true); });
  }
}
/* One line per column, "tên: kiểu", with pk, fk or uk at the end for the key. Enter goes on to the next column and,
   after the last one, to a new column, so a table is typed in one go; an empty line ends it. */
const rowText = (a) => a.name + (a.type ? ': ' + a.type : '') + (keysOf(a).includes('pk') ? ' pk' : keysOf(a).includes('uk') ? ' uk' : '');
function parseRow(v) {
  const ks = []; let s = v.trim(), m; while ((m = /\s(pk|fk|uk)$/i.exec(s))) { ks.push(m[1].toLowerCase()); s = s.slice(0, m.index).trim(); }
  const i = s.indexOf(':'); return { name: (i < 0 ? s : s.slice(0, i)).trim(), type: i < 0 ? '' : s.slice(i + 1).trim(), ks };
}
const renameCol = (t, a, name) => Core.renameColumn(E, t, a, name);
function editRow(id, i) {
  const t = tbl(id), e = rent(id); if (!t || !e) return; const a = t.attributes[i], last = e.rows[e.rows.length - 1], r = e.rows[i] || { y: last ? last.y + last.height : e.y + e.headerHeight, height: ROW_H };
  if (eSel?.kind !== 'table' || eSel.id !== id) { eSel = { kind: 'table', id }; refreshSel(); }
  inlineEdit(erdFrame.toClient({ x: e.x, y: r.y, width: e.width, height: r.height }), a ? rowText(a) : '', { minWidth: 230, align: 'left', placeholder: 'tên cột: kiểu dữ liệu pk' }, (v, after) => {
    if (v === null || !v.trim()) return; const n = parseRow(v); if (!n.name) return;
    if (t.attributes.some((q, j) => j !== i && q.name === n.name)) { say('Bảng này đã có cột "' + n.name + '"', true); return; }
    if (!a || v.trim() !== rowText(a)) emut(() => {
      const T = tbl(id), q = a ? T.attributes[i] : {}; if (a) { if (n.name !== q.name) renameCol(T, q, n.name); } else { q.name = n.name; T.attributes.push(q); }
      if (n.type) q.type = n.type; else delete q.type; setKeys(q, [...new Set([...n.ks, ...keysOf(q).filter((k) => k === 'fk')])]);
    }, true);
    if (after === 'enter' || after === 'tab') setTimeout(() => { if (tab === 'erd') editRow(id, i + 1); }, 0);
  });
}
const erdAd = { own: (id) => E.links?.[id], map: () => Core.linkMap(E), set: (id, v) => emut(() => Core.setLinks(E, id, v), true), name: (id) => tbl(id)?.label || '' };
function erdMenu(ev, [x, y, h]) {
  const f = $('erdPv').getBoundingClientRect(), at = [f.left + ev.clientX, f.top + ev.clientY];
  if (h && h.id !== undefined) {
    if (!selIds().includes(h.id)) { selectIds([h.id]); refreshSel(); } const many = selIds().length > 1, row = h.t === 'row';
    popAt(...at, [...(many ? [] : [['Đổi tên bảng', () => erdDouble({ t: 'head', id: h.id })], ['Thêm cột', () => addCol(h.id)], ...(row ? [['Sửa cột "' + tbl(h.id).attributes[h.idx].name + '"', () => editRow(h.id, h.idx)], ['Xóa cột này', () => emut(() => dropCol(h.id, h.idx), true), { danger: true }]] : []), '-', ...linkMenu(erdAd, h.id), '-']), ['Sao chép', erdCopy], ['Nhân đôi', () => { erdCopy(); erdPaste(); }], ['Xóa bảng', delSelErd, { danger: true }]]);
  } else if (h && h.index !== undefined) { eSel = { kind: 'rel', index: h.index }; refreshSel(); popAt(...at, [['Sửa nhãn', () => erdDouble({ t: 'rel', index: h.index })], ['Đảo chiều', () => flipRel(h.index)], ['Xóa quan hệ', delSelErd, { danger: true }]]); }
  else popAt(...at, [['Thêm bảng ở đây', () => addTable([x - eShift[0], y - eShift[1]])], ['Dán', erdPaste, { off: !eClip }], ['Chọn tất cả', () => { selectIds(E.entities.map((t) => t.id)); refreshSel(); }], '-', ['Tự xếp các bảng', autoArrange], ['Vừa khung', zoomFit], ['Cỡ 100%', () => zoomTo(1)]]);
}
// ---------- relationship ends, bends and groups ----------
const unvia = (ids) => { for (const r of E.relationships) if (r.via && (ids.includes(r.from) || ids.includes(r.to))) delete r.via; };   // a hand-set bend is stale once a table moves
const flipRel = (i) => emut(() => { const q = E.relationships[i]; [q.from, q.to] = [q.to, q.from]; [q.fromCardinality, q.toCardinality] = [q.toCardinality, q.fromCardinality]; [q.fromOptional, q.toOptional] = [q.toOptional, q.fromOptional]; for (const k of ['fromOptional', 'toOptional']) if (!q[k]) delete q[k]; if (q.via) q.via.reverse(); }, true);
function applyRelEnd(index, end, tgt) { // drag an end of the selected relationship onto another column
  const r = E.relationships[index]; if (!r || !tgt || tgt.id === undefined) { say('Thả lên một dòng cột của bảng', true); return; }
  const keyOf = (q) => tbl(q.from).attributes.find((a) => (a.references || '').startsWith(q.to + '.'));
  if (end === 'to') {
    const T = tbl(tgt.id), col = tgt.t === 'row' ? T.attributes[tgt.idx] : T.attributes.find((a) => keysOf(a).includes('pk'));
    if (!col) { say('Bảng đích chưa có khóa chính để nối', true); return; }
    if (T.id === r.from) { say('Muốn nối bảng với chính nó, hãy kéo chấm xanh của cột khóa ngoại lên cột khóa chính', true); return; }
    if (T.id !== r.to && E.relationships.some((q) => q !== r && ((q.from === r.from && q.to === T.id) || (q.to === r.from && q.from === T.id)))) { say('Hai bảng này đã có quan hệ khác', true); return; }
    if (emut(() => { const q = E.relationships[index], fk = keyOf(q); q.to = T.id; delete q.via; if (fk) fk.references = T.id + '.' + col.name; }, true)) say('Đã nối tới ' + T.label + '.' + col.name);
  } else {
    if (tgt.id !== r.from || tgt.t !== 'row') { say('Đầu này chỉ dời được sang một cột khác của cùng bảng', true); return; }
    if (!keyOf(r)) { say('Quan hệ này chưa gắn cột khóa ngoại: chọn bảng rồi kéo chấm xanh ở cột cần nối', true); return; }
    if (emut(() => { const q = E.relationships[index], old = keyOf(q), nu = tbl(q.from).attributes[tgt.idx]; if (old === nu) return; const to = old.references; setKeys(old, keysOf(old).filter((k) => k !== 'fk')); setKeys(nu, [...keysOf(nu), 'fk']); nu.references = to; delete q.via; }, true)) say('Đã chuyển khóa ngoại sang cột ' + tbl(r.from).attributes[tgt.idx].name);
  }
}
function tagBoxes() { // one box per group of two or more tables that share a tag
  const by = {};
  for (const t of E.entities) if (t.tag) (by[t.tag] ||= []).push(t);
  return Object.entries(by).filter(([, m]) => m.length > 1).map(([tag, m]) => ({
    tag, hue: hueOf(m[0]),
    x0: Math.min(...m.map((t) => t.pos[0])) - 14, y0: Math.min(...m.map((t) => t.pos[1])) - 26,
    x1: Math.max(...m.map((t) => t.pos[0] + tw(t))) + 14, y1: Math.max(...m.map((t) => t.pos[1] + th(t))) + 12,
  }));
}
const tagBoxMarkup = (dx = 0, dy = 0) => tagBoxes().map((b) => `<g pointer-events="none"><rect x="${b.x0 + dx}" y="${b.y0 + dy}" width="${b.x1 - b.x0}" height="${b.y1 - b.y0}" rx="12" fill="${b.hue}" fill-opacity=".05" stroke="${b.hue}" stroke-opacity=".55" stroke-dasharray="6 4"/><text x="${b.x0 + dx + 10}" y="${b.y0 + dy + 15}" font-size="11" font-weight="700" fill="${b.hue}" letter-spacing=".06em">${esc(b.tag)}</text></g>`).join('');

// ---------- copy, paste, align ----------
function erdCopy() {
  const ids = selIds();
  if (!ids.length) { say('Chưa chọn bảng nào để sao chép', true); return false; }
  eClip = { tables: ids.map((i) => JSON.parse(JSON.stringify(tbl(i)))), rels: E.relationships.filter((r) => ids.includes(r.from) && ids.includes(r.to)).map((r) => JSON.parse(JSON.stringify(r))) };
  say('Đã sao chép ' + ids.length + ' bảng'); return true;
}
function erdPaste() {
  if (!eClip) { say('Chưa sao chép bảng nào', true); return; }
  const used = new Set(E.entities.map((t) => t.id)), map = {};
  for (const t of eClip.tables) { const base = t.id.replace(/_\d+$/, ''); let n = 2, id = base + '_' + n; while (used.has(id)) id = base + '_' + (++n); used.add(id); map[t.id] = id; }
  const L = Math.min(...eClip.tables.map((t) => t.pos[0])), T = Math.min(...eClip.tables.map((t) => t.pos[1]));
  const W = Math.max(...eClip.tables.map((t) => t.pos[0] + tw(t))) - L, H = Math.max(...eClip.tables.map((t) => t.pos[1] + th(t))) - T;
  const spot = freeSpot([L + 40, T + 40], W, H), dx = spot[0] - L, dy = spot[1] - T;
  const made = eClip.tables.map((t) => {
    const c = JSON.parse(JSON.stringify(t)); c.id = map[t.id]; c.label = t.label + ' (bản sao)'; c.pos = [t.pos[0] + dx, t.pos[1] + dy];
    for (const a of c.attributes) if (a.references) { const [tid, ...rest] = a.references.split('.'); if (map[tid]) a.references = map[tid] + '.' + rest.join('.'); }   // a key between two pasted tables follows the copies
    return c;
  });
  emut(() => {
    E.entities.push(...made);
    for (const r of eClip.rels) { const q = JSON.parse(JSON.stringify(r)); q.from = map[q.from]; q.to = map[q.to]; if (q.via) q.via = q.via.map(([x, y]) => [x + dx, y + dy]); E.relationships.push(q); }
  });
  selectIds(made.map((t) => t.id)); refreshSel(); say('Đã dán ' + made.length + ' bảng');
}
function erdAlign(kind) {
  const ids = selIds(), ts = ids.map(tbl).filter(Boolean);
  if (ts.length < 2 || (kind.startsWith('dist') && ts.length < 3)) { say(kind.startsWith('dist') ? 'Chia đều cần chọn từ ba bảng' : 'Cần chọn từ hai bảng', true); return; }
  const L = Math.min(...ts.map((t) => t.pos[0])), R = Math.max(...ts.map((t) => t.pos[0] + tw(t)));
  const T = Math.min(...ts.map((t) => t.pos[1])), B = Math.max(...ts.map((t) => t.pos[1] + th(t)));
  emut(() => {
    unvia(ids);
    const list = ids.map(tbl);
    if (kind === 'distH' || kind === 'distV') {
      const h = kind === 'distH', size = (t) => (h ? tw(t) : th(t)), at = h ? 0 : 1;
      const sorted = [...list].sort((a, b) => a.pos[at] - b.pos[at]);
      const span = (h ? R - L : B - T) - sorted.reduce((n, t) => n + size(t), 0), gap = span / (sorted.length - 1);
      let cur = h ? L : T;
      for (const t of sorted) { t.pos[at] = Math.round(cur); cur += size(t) + gap; }
      return;
    }
    for (const t of list) {
      if (kind === 'left') t.pos[0] = L; else if (kind === 'right') t.pos[0] = R - tw(t); else if (kind === 'cx') t.pos[0] = Math.round((L + R) / 2 - tw(t) / 2);
      else if (kind === 'top') t.pos[1] = T; else if (kind === 'bottom') t.pos[1] = B - th(t); else if (kind === 'cy') t.pos[1] = Math.round((T + B) / 2 - th(t) / 2);
    }
  }, true);
}
function erdKeyHandler(ev) {
  if (tab !== 'erd' || typing()) return; if (commonKeys(ev)) return; if (mode !== 'edit') return;
  const mod = ev.ctrlKey || ev.metaKey, key = ev.key.toLowerCase(), take = () => ev.preventDefault();
  if (ev.key === 'Escape') { if (eDrag || eSel) ev.preventDefault(); if (eDrag) { eDrag = null; erdGhost(''); } else if (eSel) { eSel = null; refreshSel(); } }
  else if ((ev.key === 'Delete' || ev.key === 'Backspace') && eSel) { take(); delSelErd(); }
  else if (mod && key === 'a') { take(); selectIds(E.entities.map((t) => t.id)); refreshSel(); }
  else if (mod && key === 'c') { take(); erdCopy(); }
  else if (mod && key === 'x') { take(); if (erdCopy()) delSelErd(); }
  else if (mod && key === 'v') { take(); erdPaste(); }
  else if (mod && key === 'd') { take(); const keep = eClip; if (erdCopy()) erdPaste(); eClip = keep; }
  else if (!mod && key.startsWith('arrow') && selIds().length) {
    take(); const st = ev.shiftKey ? 50 : snapStep(), dx = key === 'arrowleft' ? -st : key === 'arrowright' ? st : 0, dy = key === 'arrowup' ? -st : key === 'arrowdown' ? st : 0;
    emut(() => { for (const id of selIds()) { const t = tbl(id); t.pos = [t.pos[0] + dx, t.pos[1] + dy]; } unvia(selIds()); }, true);
  }
  else if (!mod && (ev.key === 'Enter' || ev.key === 'F2') && eSel?.kind === 'table') { take(); erdDouble({ t: 'head', id: eSel.id }); }
}
document.addEventListener('keydown', erdKeyHandler);

// ---------- validation / export ----------
function erdIssues() {
  const out = [];
  if (!E.entities.length) out.push('Chưa có bảng nào');
  if (new Set(E.entities.map((t) => t.id)).size < E.entities.length) out.push('Có hai bảng trùng mã');
  for (const t of E.entities) {
    if (!t.label?.trim()) out.push('Bảng ' + t.id + ' chưa có tên');
    const seen = new Set();
    for (const a of t.attributes) {
      if (!a.name?.trim()) out.push(t.label + ': có cột chưa đặt tên');
      if (seen.has(a.name)) out.push(t.label + ': trùng tên cột "' + a.name + '"'); seen.add(a.name);
      if (keysOf(a).includes('fk')) {
        if (!a.references) out.push(t.label + '.' + a.name + ': khóa ngoại chưa chọn cột tham chiếu');
        else { const [tid, ...c] = a.references.split('.'), q = tbl(tid); if (!q || colIndex(q, c.join('.')) < 0) out.push(t.label + '.' + a.name + ': cột tham chiếu "' + a.references + '" không còn tồn tại'); }
      }
    }
  }
  for (const id of overlapping()) out.push('Bảng ' + (tbl(id)?.label || id) + ' đang đè lên bảng khác (kéo ra cho tách nhau)');
  return out;
}
function erdColOut(a) {   // NOT NULL and the default value have no place of their own in archify: they are listed with the details of the column
  const c = clean(a), more = [...(a.nullable === false ? [{ label: 'Bắt buộc', value: 'Có' }] : []), ...(a.default ? [{ label: 'Mặc định', value: String(a.default) }] : [])]; delete c.nullable; delete c.default; if (more.length) c.details = [...(c.details || []), ...more].slice(0, 6); return c;
}
function erdOut() {
  const o = clone(E), opt = eOpt(), lay = { ...(opt.anchor ? { anchor: 'column' } : {}), ...(opt.text ? { cardinalityStyle: 'text' } : {}) };
  o.schema_version = 1; o.diagram_type = 'erd'; o.meta ||= {}; o.meta.locale ||= 'vi'; if (!o.meta.title) o.meta.title = 'Sơ đồ CSDL';
  o.meta.output = (slug(o.meta.title).toLowerCase().replace(/_/g, '-') || 'erd') + '.html';
  Core.stripOwn(o);   // ours, archify's schema does not know them
  if (Object.keys(lay).length) o.layout = { mode: 'grid', ...lay };   // every table has a pos, so the grid block only switches the options on
  const [dx, dy] = erdShiftOf();   // archify wants a positive canvas
  for (const t of o.entities) {
    if (!t.sublabel) delete t.sublabel;
    t.width = tw(tbl(t.id)); if (t.width === DEF_W) delete t.width;
    delete t.tag; // archify draws a domain band only for tables placed on its row/col grid, never for free `pos`; the group frame is added by erdPart
    t.pos = [Math.round(t.pos[0] + dx), Math.round(t.pos[1] + dy)]; t.attributes = t.attributes.map(erdColOut); if (!t.attributes.length) delete t.attributes;
  }
  for (const r of o.relationships) {   // hand-set bends (via) are stored in the editor's frame and move with the same offset
    if (Array.isArray(r.via) && r.via.length) r.via = r.via.map((q) => [Math.round(q[0] + dx), Math.round(q[1] + dy)]); else delete r.via;
  }
  return o;
}
// Grid export. Columns are the groups of tables whose horizontal spans overlap, rows the groups whose tops lie
// within one header of each other; the cell of a table is its (row, col) rank. archify draws a domain band only
// when the tables of one tag fill a solid rectangle of cells, so anything else is reported, never exported.
const cellName = (r, c) => 'hàng ' + (r + 1) + ', cột ' + (c + 1);
function erdGridPlan() {
  const ts = E.entities, errors = [];
  const byX = [...ts].sort((a, b) => a.pos[0] - b.pos[0]), col = new Map();
  let ci = -1, end = -Infinity;
  for (const t of byX) { if (t.pos[0] >= end) ci++; col.set(t.id, ci); end = Math.max(end, t.pos[0] + tw(t)); }
  const byY = [...ts].sort((a, b) => a.pos[1] - b.pos[1] || a.pos[0] - b.pos[0]), row = new Map();
  let ri = -1, anchor = -Infinity;
  for (const t of byY) { if (t.pos[1] - anchor > HEAD_H + 18) { ri++; anchor = t.pos[1]; } row.set(t.id, ri); }
  const cells = new Map();
  for (const t of ts) {
    const k = row.get(t.id) + ',' + col.get(t.id), o = cells.get(k);
    if (o) errors.push('Bảng ' + o.label + ' và ' + t.label + ' cùng rơi vào ô ' + cellName(row.get(t.id), col.get(t.id)) + '. Kéo một trong hai bảng sang hàng hoặc cột khác cho tách nhau.');
    else cells.set(k, t);
  }
  const tags = new Map();
  for (const t of ts) if (t.tag) (tags.get(t.tag) || tags.set(t.tag, []).get(t.tag)).push(t);
  for (const [tag, ms] of tags) {
    const rs = ms.map((t) => row.get(t.id)), cs = ms.map((t) => col.get(t.id));
    const [r0, r1, c0, c1] = [Math.min(...rs), Math.max(...rs), Math.min(...cs), Math.max(...cs)];
    for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) {
      const held = cells.get(r + ',' + c);
      if (held && held.tag === tag) continue;
      errors.push('Nhóm ' + tag + ' chưa lấp đầy một hình chữ nhật ô: ô ' + cellName(r, c) + (held ? ' đang do bảng ' + held.label + (held.tag ? ' (nhóm ' + held.tag + ')' : ' (chưa có nhóm)') + ' giữ' : ' còn trống')
        + '. Xếp các bảng của nhóm thành một hàng, một cột hoặc một khối đầy ô, hoặc bỏ nhóm của bảng lệch.');
    }
  }
  return { errors, row, col };
}
function erdOutGrid() {
  const bad = erdIssues(); if (bad.length) return { errors: bad };
  const plan = erdGridPlan(); if (plan.errors.length) return { errors: plan.errors };
  const o = erdOut();
  for (const t of o.entities) { const m = tbl(t.id); delete t.pos; t.row = plan.row.get(t.id); t.col = plan.col.get(t.id); if (m.tag) t.tag = m.tag; }
  for (const r of o.relationships) delete r.via;   // bends belong to the free placement
  o.layout = { ...(o.layout || {}), mode: 'grid' };
  try { ArchifyBrowser.buildErdPage(o); } catch (e) { return { errors: ['archify không vẽ được bố cục lưới này: ' + explain(e, (id) => tbl(id)?.label || id)] }; }
  return { out: o };
}
function erdExportGrid() {
  const r = erdOutGrid();
  if (r.errors) { say('Chưa xuất được bản lưới: ' + r.errors[0] + (r.errors.length > 1 ? ' (còn ' + (r.errors.length - 1) + ' lỗi nữa)' : ''), true); return; }
  save(slugT(E.meta.title) + '.grid.erd.json', JSON.stringify(r.out, null, 2), 'application/json');
  say('Đã xuất JSON lưới: archify tự tính vị trí theo hàng và cột nên bảng có thể xê dịch so với trên màn hình, nhóm được vẽ thành khung.');
}

// ---------- database structures in and out ----------
function addRead(list, replace) {   // put parsed tables into E and lay them out, as one step to undo
  let missing = []; const ok = emut(() => { missing = Core.addTables(E, list, replace).missing; }); if (ok) { autoArrange(); eHist.splice(-1, 1); syncUndo(); } return [ok, missing];
}
const readSummary = (list) => 'Đọc được ' + list.length + ' bảng, ' + list.reduce((n, t) => n + t.cols.length, 0) + ' cột, ' + list.reduce((n, t) => n + t.cols.filter((c) => c.ref).length, 0) + ' khóa ngoại.';
const STRUCT_HOW = `<details class="sec" style="margin:0 0 10px"><summary>Lấy cấu trúc từ CSDL đang chạy</summary><div class="hint" style="margin-top:6px">Chọn hệ quản trị, chép câu truy vấn, chạy trong công cụ quản lý CSDL, chép toàn bộ kết quả kèm tiêu đề cột rồi dán vào ô bên dưới. Câu truy vấn chỉ đọc tên bảng, cột, khóa và ghi chú, không đọc dữ liệu.</div><div class="row" style="margin-top:8px">${[['mssql', 'SQL Server'], ['mysql', 'MySQL, MariaDB'], ['postgres', 'PostgreSQL']].map(([v, t]) => `<button type="button" class="mini" data-cat="${v}">Chép câu truy vấn ${t}</button>`).join('')}</div></details>`;
const copyText = async (t) => { try { await navigator.clipboard.writeText(t); return true; } catch (e) { const ta = document.createElement('textarea'); ta.value = t; ta.style.cssText = 'position:fixed;opacity:0'; document.body.appendChild(ta); ta.select(); let ok = false; try { ok = document.execCommand('copy'); } catch (e2) { ok = false; } ta.remove(); return ok; } };
function structureBox(box, q, use) {   // the text box that reads SQL, DBML or a list of columns, with its file button and the queries
  const read = () => { let list = []; const t = q('#qT').value; try { list = Core.readStructure(t); } catch (e) { list = []; } q('#qMsg').textContent = !t.trim() ? '' : list.length ? readSummary(list) : 'Chưa đọc được bảng nào từ nội dung này.'; use(list); };
  q('#qT').oninput = read; box.querySelectorAll('[data-cat]').forEach((b) => { b.onclick = async () => { const ok = await copyText(Core.CATALOG[b.dataset.cat]); q('#qMsg').textContent = ok ? 'Đã chép câu truy vấn. Chạy trong CSDL rồi dán kết quả kèm tiêu đề cột vào ô trên.' : 'Chưa chép được.'; }; });
  q('#qFile').onclick = () => pickFile('.xlsx,.xlsm,.csv,.tsv,.sql,.dbml,.txt', async (f) => { try { q('#qT').value = isTableFile(f.name) ? toTsv((await rowsOfFile(f)).map((p) => p.rows).find((r) => Core.readColumnList(r).some((t) => t.cols.length)) || []) : new TextDecoder().decode(await f.arrayBuffer()); read(); } catch (e) { q('#qMsg').textContent = upFirst(e.message); } }); return read;
}
function openErdImport(text) {   // text: already read from a file dropped on the window
  const here = tab === 'erd' && $('start').hidden, box = openDialog('Nhập bảng CSDL', `${STRUCT_HOW}<div class="row" style="margin:0 0 8px"><button type="button" id="qFile">Chọn tệp Excel, CSV hoặc SQL…</button></div>
    <textarea id="qT" class="sqlbox" spellcheck="false" placeholder="Dán câu lệnh CREATE TABLE (SQL Server, MySQL, PostgreSQL), nội dung DBML, hoặc vùng chép từ Excel có các cột Bảng, Cột, Kiểu, Khóa, Tham chiếu, Bắt buộc, Mặc định, Ghi chú.&#10;&#10;CREATE TABLE khach_hang (&#10;  ma_kh varchar(20) PRIMARY KEY, -- Mã khách&#10;  ten_kh nvarchar(200)&#10;);"></textarea><div id="qMsg" class="hint"></div>
    <div class="xfoot">${here ? '<label style="margin-right:auto;display:flex;gap:7px;align-items:center"><input type="checkbox" id="qRep"> Thay toàn bộ bảng đang có</label>' : ''}<button id="qGo" class="primary" disabled>${here ? 'Thêm vào sơ đồ' : 'Tạo sơ đồ bảng'}</button></div>`, 760);
  const q = (s) => box.querySelector(s); let list = []; const read = structureBox(box, q, (l) => { list = l; q('#qGo').disabled = !l.length; });
  q('#qGo').onclick = async () => {
    const rep = !here || q('#qRep').checked; box.close(); if (!here) await newSheetFor('erd', null, 'Bảng CSDL'); const [ok, missing] = addRead(list, rep); if (!here) { eHist = []; eFut = []; syncUndo(); }
    if (ok) say('Đã ' + (here ? 'thêm ' : 'tạo sơ đồ gồm ') + list.length + ' bảng.' + (missing.length ? ' Không thấy bảng được tham chiếu: ' + missing.join(', ') + '.' : ''), !!missing.length, here ? ['Hoàn tác', doUndo] : undefined);
  }; if (typeof text === 'string') { q('#qT').value = text; read(); } else q('#qT').focus();
}
function openSqlExport() {
  const box = openDialog('Xuất câu lệnh SQL', `<div class="row" style="margin:0 0 8px;align-items:center"><label style="margin:0;display:flex;gap:8px;align-items:center">Hệ quản trị CSDL <select id="sD">${optList(Core.DIALECTS, sqlKind)}</select></label></div><textarea id="sT" class="sqlbox" style="height:min(46vh,420px)" readonly spellcheck="false"></textarea><div class="xfoot"><span class="hint" style="margin:0 auto 0 0">Kiểu dữ liệu được đổi theo hệ quản trị đã chọn.</span><button type="button" id="sC">Sao chép</button><button type="button" id="sS" class="primary">Tải tệp .sql</button></div>`, 760), q = (s) => box.querySelector(s), draw = () => { sqlKind = q('#sD').value; q('#sT').value = Core.sqlText(E, sqlKind); };
  q('#sD').onchange = draw; draw(); q('#sC').onclick = async () => { const ok = await copyText(q('#sT').value); box.close(); say(ok ? 'Đã sao chép câu lệnh SQL' : 'Chưa sao chép được', !ok); }; q('#sS').onclick = () => { save(slugT(P.sheets[P.active].title) + '.sql', q('#sT').value, 'text/plain'); box.close(); say('Đã tải câu lệnh SQL của ' + E.entities.length + ' bảng'); };
}
let sqlKind = 'mssql';
function openErdCompare() {   // the diagram against the structure of a real database
  const box = openDialog('So sơ đồ với CSDL thật', `${STRUCT_HOW}<div class="row" style="margin:0 0 8px"><button type="button" id="qFile">Chọn tệp Excel, CSV hoặc SQL…</button></div><textarea id="qT" class="sqlbox" style="height:120px" spellcheck="false" placeholder="Dán câu lệnh CREATE TABLE của CSDL, hoặc kết quả câu truy vấn ở trên kèm tiêu đề cột."></textarea><div id="qMsg" class="hint"></div><div id="cmpL" class="cmpl"></div>
    <div class="xfoot"><label style="margin-right:auto;display:flex;gap:7px;align-items:center"><input type="checkbox" id="cAll"> Chọn hết</label><button id="qGo" class="primary" disabled>Đưa các mục đã chọn vào sơ đồ</button></div>`, 820);
  const q = (s) => box.querySelector(s); let list = [], diff = []; const on = () => [...box.querySelectorAll('[data-d]:checked')].map((c) => diff[+c.dataset.d]), sync = () => { q('#qGo').disabled = !on().length; };
  structureBox(box, q, (l) => { list = l; diff = l.length ? Core.compareStructure(E, l) : []; q('#cmpL').innerHTML = !l.length ? '' : diff.length ? diff.map((x, i) => `<label class="ck"><input type="checkbox" data-d="${i}"${/-$/.test(x.kind) ? '' : ' checked'}> ${esc(x.text)}</label>`).join('') : '<p class="ckok">Sơ đồ khớp với CSDL: đủ bảng, đủ cột, cùng kiểu và khóa.</p>'; q('#cmpL').onchange = sync; sync(); });
  q('#cAll').onchange = (ev) => { box.querySelectorAll('[data-d]').forEach((c) => { c.checked = ev.target.checked; }); sync(); };
  q('#qGo').onclick = () => { const some = on(), n = some.length; let r = null; const had = new Set(E.entities.map((t) => t.id)), ok = emut(() => { r = Core.takeStructure(E, list, some); for (const t of E.entities) if (!had.has(t.id)) { t.pos = [-9999, -9999]; t.pos = freeSpot([40, 40], tw(t), th(t)); } }); box.close(); if (ok) say('Đã đưa ' + n + ' thay đổi vào sơ đồ. Mục bỏ chọn được giữ như cũ.' + (r.missing.length ? ' Không thấy bảng được tham chiếu: ' + r.missing.join(', ') + '.' : ''), !!r.missing.length, ['Hoàn tác', doUndo]); };
  q('#qT').focus();
}

// ---------- side panel ----------
const refOptions = (cur) => '<option value="">— chọn cột —</option>' + E.entities.map((t) => t.attributes.map((a) => { const v = t.id + '.' + a.name; return `<option value="${esc(v)}"${cur === v ? ' selected' : ''}>${esc(t.label)}.${esc(a.name)}</option>`; }).join('')).join('');
const CARD = [['one', '1 (một)'], ['many', 'N (nhiều)']];
function usedBy(tableId) { // steps of the flow tabs that name this table (steps[].tables)
  const list = P ? P.sheets.flatMap((sh, i) => (sh.kind === 'flow' ? (liveData(sh).steps || []).filter((x) => (x.tables || []).includes(tableId)).map((x) => [x, i, sh.title]) : [])) : [];
  return list.length ? `<details class="sec" open><summary>Bước dùng bảng này (${list.length})</summary>${list.map(([x, i, t]) => `<div class="hint"><a href="#" data-step="${esc(x.id)}" data-tab="${i}">${esc(x.label)} →</a> <small>${esc(t)}</small></div>`).join('')}</details>` : '';
}
const ERD_HINT = `<details class="sec"><summary>Thao tác nhanh</summary><div class="hint"><b>Nhấp đúp nền</b> để thêm bảng, nhấp đúp tên bảng hoặc dòng cột để sửa. Gõ <b>tên cột: kiểu pk</b> rồi Enter để sang cột kế tiếp. <b>Kéo chấm xanh</b> ở mép một cột sang bảng khác để tạo khóa ngoại. <b>Kéo bảng</b> để dời. <b>Shift + bấm</b> hoặc Shift + kéo trên nền để chọn nhiều bảng. Phím mũi tên dời theo lưới (Shift: 50). Giữ Cmd hoặc Ctrl rồi cuộn để thu phóng, kéo nền để di chuyển.</div></details>`;
function erdPanel() { if (tab === 'erd') paintSide(erdPanel0); }
function erdPanel0() {
  const p = $('side');
  if (mode === 'view') { p.innerHTML = `<h3>${esc(E.meta?.title || 'Sơ đồ CSDL')}</h3><div class="hint">Đang xem trang hoàn chỉnh của archify, có sẵn thu phóng, tìm, lọc và xuất ảnh. Bấm bảng có dấu tròn màu để mở sơ đồ liên kết. Chọn <b>Sửa</b> trên thanh công cụ để quay lại chỉnh sửa.</div>`; return; }
  if (eSel?.kind === 'multi') {
    const ids = [...eSel.ids], ts = ids.map(tbl).filter(Boolean);
    p.innerHTML = `<h3>Đã chọn ${ts.length} bảng</h3><div class="hint">${ts.map((t) => esc(t.label)).join(', ')}</div>
      <label>Nhóm (khung bao quanh các bảng cùng nhóm)</label><div class="row tight"><input id="mTag" placeholder="ví dụ DIM, FACT, BRIDGE"><button id="mTagBtn">Gán</button></div>
      <div class="row"><button id="mCopy">Sao chép</button><button id="mDup">Nhân đôi</button><button id="mDel" class="dangerb">Xóa các bảng</button></div>${ERD_HINT}`;
    $('mTagBtn').onclick = () => { const v = $('mTag').value.trim(); emut(() => { for (const id of ids) { const q = tbl(id); if (v) q.tag = v; else delete q.tag; } }, true); };
    $('mCopy').onclick = erdCopy; $('mDup').onclick = () => { erdCopy(); erdPaste(); }; $('mDel').onclick = delSelErd;
  } else if (eSel?.kind === 'table') {
    const t = tbl(eSel.id), id = eSel.id; if (!t) { eSel = null; return erdPanel0(); }
    const col = (a, i) => {
      const ks = keysOf(a).join(','), more = eOpen.has(id + '.' + i);
      return `<div class="acol"><div class="r1"><select data-ci="${i}" data-f="key" title="Khóa chính, khóa ngoại hoặc duy nhất">${optList(KEY_OPTS, ks)}</select><input data-ci="${i}" data-f="name" value="${esc(a.name)}" placeholder="tên cột"><input data-ci="${i}" data-f="type" value="${esc(a.type || '')}" placeholder="kiểu"><button class="ib" data-more="${i}" title="Ghi chú, kiểu hiển thị, thứ tự, xóa" aria-expanded="${more}">⋯</button></div>
        ${ks.includes('fk') ? `<select data-ci="${i}" data-f="references" style="margin-top:4px" title="Cột được tham chiếu">${refOptions(a.references)}</select>` : ''}
        ${more ? `<div class="more"><input data-ci="${i}" data-f="description" value="${esc(a.description || '')}" placeholder="ghi chú cột (hiện khi rê chuột)">
        <textarea data-ci="${i}" data-f="details" rows="2" placeholder="chi tiết, mỗi dòng một mục dạng Nhãn: giá trị" class="short">${esc((a.details || []).map((d) => d.label + ': ' + d.value).join('\n'))}</textarea>
        <select data-ci="${i}" data-f="style">${optList([['', 'Cột bình thường'], ['muted', 'Mờ (cột không dùng)'], ['manual', 'Tự gõ, không nối (chữ đỏ, biểu tượng bút)']], a.style || '')}</select>
        <div class="row" style="margin-top:6px"><button data-act="up" data-ci="${i}">↑ Lên</button><button data-act="down" data-ci="${i}">↓ Xuống</button><button data-act="del" data-ci="${i}" class="dangerb">Xóa cột</button></div></div>` : ''}</div>`;
    };
    p.innerHTML = `<h3>Bảng</h3>
      <label>Tên bảng</label><input data-t="label" value="${esc(t.label)}">
      <label>Nguồn của bảng (hiện dưới tên, tối đa ba dòng; bọc **như vậy** để in đậm)</label><textarea data-t="sublabel" class="short">${esc(t.sublabel || '')}</textarea>
      <div class="row2"><div><label>Nhóm (DIM, FACT...)</label><input data-t="tag" value="${esc(t.tag || '')}"></div><div><label>Chiều rộng</label><input data-t="width" type="number" min="120" step="10" value="${tw(t)}"></div></div>
      <label>Cột (${t.attributes.length})</label>${t.attributes.map(col).join('')}<div class="row" style="margin-top:4px"><button id="pAddCol">＋ Thêm cột</button></div>
      ${linkField(erdAd, id)}
      ${usedBy(id)}
      <details class="sec"><summary>Mã bảng</summary><label>Mã dùng trong JSON và khi nối (chữ không dấu)</label><input id="pId" value="${esc(id)}"></details>
      <div class="row">${t.tag ? `<button id="pSelTag">Chọn cả nhóm ${esc(t.tag)}</button>` : ''}<button id="pDup">Nhân đôi</button><button id="pDelT" class="dangerb">Xóa bảng</button></div>${ERD_HINT}`;
    p.querySelectorAll('[data-step]').forEach((a) => a.addEventListener('click', (ev) => { ev.preventDefault(); gotoStep(a.dataset.step, +a.dataset.tab); }));
    p.querySelectorAll('[data-more]').forEach((b) => { b.onclick = () => { const k = id + '.' + b.dataset.more; eOpen.has(k) ? eOpen.delete(k) : eOpen.add(k); erdPanel(); }; });
    p.querySelectorAll('[data-t]').forEach((el) => el.addEventListener('change', () => {
      const f = el.dataset.t, q0 = tbl(id); if (!q0) return; let v = f === 'sublabel' ? el.value : el.value.trim(); if (f === 'label' && !v) { el.value = q0.label; return; } if (f === 'width') v = Math.max(120, Math.round(+v || DEF_W));
      emut(() => { const q = tbl(id); if (v === '' || (f === 'width' && v === DEF_W)) delete q[f]; else q[f] = v; if (f === 'width') unvia([id]); }, true);
    }));
    p.querySelectorAll('[data-f]').forEach((el) => el.addEventListener('change', () => {
      const i = +el.dataset.ci, f = el.dataset.f, v = f === 'details' || f === 'description' ? el.value : el.value.trim(), a0 = tbl(id)?.attributes[i]; if (!a0) return;
      if (f === 'name' && (!v || tbl(id).attributes.some((q, j) => j !== i && q.name === v))) { if (v) say('Bảng này đã có cột "' + v + '"', true); el.value = a0.name; return; }
      emut(() => {
        const q = tbl(id), a = q.attributes[i];
        if (f === 'name') renameCol(q, a, v);
        else if (f === 'key') setKeys(a, v ? v.split(',') : []);
        else if (f === 'references') { if (v) a.references = v; else delete a.references; if (v) { const [to] = v.split('.'); if (to !== id && !E.relationships.some((r) => (r.from === id && r.to === to) || (r.from === to && r.to === id))) E.relationships.push({ from: id, to, fromCardinality: 'many', toCardinality: 'one' }); } }
        else if (f === 'details') { const list = v.split('\n').map((l) => { const k = l.indexOf(':'); return k > 0 ? { label: l.slice(0, k).trim(), value: l.slice(k + 1).trim() } : null; }).filter((d) => d && d.label && d.value).slice(0, 6); if (list.length) a.details = list; else delete a.details; }
        else if (v === '') delete a[f]; else a[f] = v;
      }, true);
    }));
    p.querySelectorAll('[data-act]').forEach((el) => el.addEventListener('click', () => {
      const i = +el.dataset.ci, act = el.dataset.act, j = act === 'up' ? i - 1 : i + 1; if (act !== 'del' && (j < 0 || j >= t.attributes.length)) return;
      if (act === 'del') eOpen.delete(id + '.' + i); else { eOpen.delete(id + '.' + i); eOpen.add(id + '.' + j); }
      emut(() => { if (act === 'del') dropCol(id, i); else { const arr = tbl(id).attributes; [arr[i], arr[j]] = [arr[j], arr[i]]; } }, true);
    }));
    bindLinkField(p, erdAd, id);
    $('pId').onchange = () => { const v = slug($('pId').value); if (!v || !/^[A-Za-z]/.test(v) || (v !== id && tbl(v))) { say(tbl(v) ? 'Đã có bảng mang mã ' + v : 'Mã phải bắt đầu bằng chữ cái không dấu', true); $('pId').value = id; return; } emut(() => { tbl(id).id = v; for (const q of E.entities) for (const a of q.attributes) if ((a.references || '').startsWith(id + '.')) a.references = v + a.references.slice(id.length); for (const r of E.relationships) { if (r.from === id) r.from = v; if (r.to === id) r.to = v; } if (E.links?.[id]) { E.links[v] = E.links[id]; delete E.links[id]; } eSel = { kind: 'table', id: v }; }, true); };
    if (t.tag) $('pSelTag').onclick = () => { selectIds(E.entities.filter((q) => q.tag === t.tag).map((q) => q.id)); refreshSel(); };
    $('pAddCol').onclick = () => { let n = t.attributes.length + 1, name; do name = 'cot_' + n++; while (t.attributes.some((a) => a.name === name)); emut(() => { tbl(id).attributes.push({ name }); }, true); const f = $('side').querySelector(`[data-ci="${t.attributes.length}"][data-f="name"]`); f?.focus(); f?.select(); };
    $('pDup').onclick = () => { const keep = eClip; erdCopy(); erdPaste(); eClip = keep; }; $('pDelT').onclick = delSelErd;
  } else if (eSel?.kind === 'rel') {
    const i = eSel.index, r = E.relationships[i]; if (!r) { eSel = null; return erdPanel0(); }
    const A = tbl(r.from), B = tbl(r.to), card = (f, cur) => `<select data-r="${f}">${optList(CARD, cur)}</select>`, opt = (f, on) => `<label style="display:flex;gap:6px;align-items:center"><input type="checkbox" data-r="${f}"${on ? ' checked' : ''}> không bắt buộc (hình tròn)</label>`;
    p.innerHTML = `<h3>Quan hệ</h3><div class="hint">Từ <b>${esc(A?.label)}</b> đến <b>${esc(B?.label)}</b></div>
      <label>Phía ${esc(A?.label)}</label>${card('fromCardinality', r.fromCardinality)}${opt('fromOptional', r.fromOptional)}
      <label>Phía ${esc(B?.label)}</label>${card('toCardinality', r.toCardinality)}${opt('toOptional', r.toOptional)}
      <label>Nhãn</label><input data-r="label" value="${esc(r.label || '')}">
      <div class="row2"><div><label>Màu</label><select data-r="hue">${optList(REL_HUES, r.hue || '')}</select></div><div><label>Kiểu nét</label><select data-r="variant">${optList(EDGE_VARIANTS, r.variant || '')}</select></div></div>
      <div class="row"><button id="rRev">Đảo chiều</button>${r.via ? '<button id="rVia">Tự chọn đường nối</button>' : ''}<button id="rDel" class="dangerb">Xóa quan hệ</button></div>
      <div class="hint">Kéo <b>vòng tròn</b> ở hai đầu sang dòng cột khác để đổi cột nối. Kéo <b>ô vuông</b> giữa một đoạn để dời đoạn đó sang bên.</div>${ERD_HINT}`;
    if (r.via) $('rVia').onclick = () => emut(() => { delete E.relationships[i].via; }, true);
    p.querySelectorAll('[data-r]').forEach((el) => el.addEventListener('change', () => { const f = el.dataset.r, v = el.type === 'checkbox' ? el.checked : el.value; emut(() => { const q = E.relationships[i]; if (v === '' || v === false) delete q[f]; else q[f] = v; }, true); }));
    $('rRev').onclick = () => flipRel(i); $('rDel').onclick = delSelErd;
  } else {
    const bad = erdIssues();
    p.innerHTML = `<h3>${esc(E.meta?.title || 'Sơ đồ CSDL')}</h3><div class="hint">${E.entities.length} bảng, ${E.entities.reduce((n, t) => n + t.attributes.length, 0)} cột, ${E.relationships.length} quan hệ. Chọn một bảng hoặc đường nối để sửa chi tiết ở đây.</div>
      ${bad.length ? `<div class="hint err"><b>Cần sửa:</b><br>${bad.slice(0, 8).map(esc).join('<br>')}</div>` : ''}
      <label>Tiêu đề sơ đồ</label><input data-em="title" value="${esc(E.meta?.title || '')}"><label>Dòng phụ dưới tiêu đề</label><input data-em="subtitle" value="${esc(E.meta?.subtitle || '')}">
      <label>Phong cách</label><select data-em="visual_preset">${optList([['', 'Cổ điển'], ...PRESETS.slice(1)], E.meta?.visual_preset === 'classic' ? '' : E.meta?.visual_preset)}</select>
      <div class="row"><button id="eIn">Nhập từ SQL hoặc Excel…</button><button id="eArr">Tự xếp</button></div>${infoSection(E)}${ERD_HINT}`;
    p.querySelectorAll('[data-em]').forEach((el) => { el.onchange = () => emut(() => { const v = el.value.trim(); if (v) E.meta[el.dataset.em] = v; else delete E.meta[el.dataset.em]; }); }); $('eIn').onclick = openErdImport; $('eArr').onclick = autoArrange;
  }
}

// ---------- the kind ----------
/* The tables as loose tables and relationships of a drawing page */
KIND.erd = {
  label: 'Bảng CSDL', color: '#5856d6', nouns: ['bảng', 'cột', 'quan hệ'], bar: 'barErd', stage: 'erdPv', modes: true,
  blank: () => ({ meta: { title: 'Sơ đồ CSDL mới' }, entities: [{ id: 'Bang_1', label: 'Bang_1', pos: [60, 60], attributes: [{ name: 'id', type: 'bigint', key: 'pk' }] }], relationships: [] }),
  data: () => clone(E), hist: () => ({ h: eHist, f: eFut, v: erdFrame.state() }), frame: () => erdFrame, picked: () => selIds(),
  load(d, ph) { E = d; eNorm(); eHist = ph?.h || []; eFut = ph?.f || []; eSel = null; eDrag = null; eOpen = new Set(); eLast = null; eKey = ''; erdFrame.restore(ph?.v); },
  show() { erdDraw(true); erdPanel(); erdButtons(); }, undo: erdUndo, redo: erdRedo,
  items(d) {
    return [...(d.entities || []).flatMap((t) => [[0, t.id, [t.label, t.sublabel, t.tag].join('|')], ...(t.attributes || []).map((a) => [1, t.id + '.' + a.name, [a.type, a.key, a.references, a.description].join('|')])]), ...(d.relationships || []).map((r) => [2, r.from + '>' + r.to, [r.fromCardinality, r.toCardinality, r.label].join('|')])];
  },
  nameOf(d, g, id) { const name = (q) => (d.entities || []).find((t) => t.id === q)?.label || q; if (g === 0) return name(id); if (g === 1) { const i = id.indexOf('.'); return name(id.slice(0, i)) + id.slice(i); } return id.split('>').map(name).join(' → '); },
  accepts: (j) => j.diagram_type === 'erd',
  read(j) { const d = clone(j); delete d.schema_version; delete d.diagram_type; if (!Array.isArray(d.entities) || d.entities.some((t) => !t.id)) throw new Error('có bảng thiếu mã'); for (const t of d.entities) t.label ||= t.id; return withErd(d, () => clone(E)); },
  json: (d) => withErd(d, () => { const bad = erdIssues(); if (bad.length) throw new Error(bad[0]); return ['.erd.json', erdOut()]; }),
  async html(d) { const o = withErd(d, erdPart); if (o.err) throw new Error(o.err); return { html: o.html, links: Core.linkMap(d) }; },
  async pages(d, opt) { return [{ name: '', ...(await snapshotOf(withErd(d, erdPart), opt?.links ? Core.linkMap(d) : null)), font: FONT }]; },
  links: (d) => Core.linkMap(d), relink: (d, fn) => Core.relinkMap(d, fn), reveal(ids) { revealIn(erdFrame, ids, () => { selectIds(ids); refreshSel(); const q = rent(selIds()[0]); if (q) erdFrame.show(q); }); },
  copy: () => (erdCopy() ? eClip : null), paste(c) { eClip = c; erdPaste(); }, shapes: async (d) => Core.erdShapes(d),
  change: (fn) => emut(() => fn(E), true), check: Core.checkErd, tables: Core.erdTables,
  drawer: {
    tabs: () => [{ k: 'cols', label: 'Các cột', n: E.entities.reduce((n, t) => n + t.attributes.length, 0) }, { k: 'tables', label: 'Các bảng', n: E.entities.length }, { k: 'rels', label: 'Quan hệ', n: E.relationships.length }],
    open(host, k) {
      const change = (fn) => emut(() => { if (fn(E) === false) return false; for (const t of E.entities) if (t.isNew) { delete t.isNew; t.pos = [-9999, -9999]; const f = freeSpot([40, 40], tw(t), th(t)); t.pos = f; } return undefined; }), show = (id) => { selectIds([id]); refreshSel(); const r = rent(id); if (r) erdFrame.show(r); };
      if (k === 'tables') return docGrid(host, { cols: Core.tableCols, rows: () => Core.tableRows(E), put: Core.setTableRows, change, pick: show, at: () => E.entities.findIndex((t) => t.id === selIds()[0]) });
      if (k === 'rels') return docGrid(host, { cols: () => Core.relCols(E), rows: () => Core.relRows(E), put: Core.setRelRows, change, pick: (i) => { eSel = { kind: 'rel', index: i }; refreshSel(); }, at: () => (eSel?.kind === 'rel' ? eSel.index : -1), hint: 'Mỗi dòng là một đường nối. Cột Số dòng ghi 1, N, 0..1 hoặc 0..N cho mỗi đầu.' });
      return docGrid(host, { cols: () => Core.columnCols(E), rows: () => Core.columnRows(E), put: Core.setColumnRows, change, pick: (key) => show(key.slice(0, key.lastIndexOf('|'))), at: () => { const id = selIds()[0]; let n = 0; for (const t of E.entities) { if (t.id === id) return t.attributes.length ? n : -1; n += t.attributes.length; } return -1; }, hint: 'Tham chiếu tới ghi dạng Bảng.Cột. Gõ tên bảng mới ở cột Bảng thì bảng đó được tạo. Dán được từ Excel.' });
    },
  },
  zoom: { get: () => (erdFrame.editing && erdFrame.svg ? erdFrame.k : 0), set: (k) => erdFrame.zoom(k), fit: () => erdFrame.fit() },
};

// ---------- toolbar ----------
$('bTbl').onclick = () => addTable(); $('bAddCol').onclick = () => addCol(); $('bDelE').onclick = delSelErd; $('bArr').onclick = autoArrange;
$('bJsonGrid').onclick = erdExportGrid; $('bErdIn').onclick = openErdImport; $('bErdSql').onclick = openSqlExport; $('bErdCmp').onclick = openErdCompare;
$('bErdMin').onclick = () => {   // a second tab with the structure only; this one stays as it is
  const box = openDialog('Tạo bản rút gọn', `<p class="hint">Bản rút gọn nằm ở tab mới, dùng khi cần nhìn cấu trúc chung. Tab hiện tại giữ nguyên.</p><div class="xgrid"><label>Giữ lại<select id="mnK"><option value="keys">Các cột khóa và cột dùng để nối</option><option value="names">Chỉ tên bảng</option></select></label></div><div class="xfoot"><button id="mnGo" class="primary">Tạo</button></div>`, 420);
  box.querySelector('#mnGo').onclick = async () => { const d = Core.reduceErd(E, box.querySelector('#mnK').value), title = P.sheets[P.active].title + ' (rút gọn)'; box.close(); await newSheetFor('erd', d, title); if (tab === 'erd') autoArrange(); };
};
for (const [id, k] of [['cAnchor', 'anchor'], ['cText', 'text']]) $(id).onchange = () => emut(() => { E.opts = { ...eOpt(), [k]: $(id).checked }; }, true);
$('cSnap').onchange = $('sSnap').onchange = () => { if (eLast?.err) erdDraw(true); };
document.querySelectorAll('.al').forEach((b) => { b.onclick = () => erdAlign(b.dataset.al); });
window.__erd = { get E() { return E; }, out: erdOut, outGrid: erdOutGrid, issues: erdIssues, linkFK, emut };
