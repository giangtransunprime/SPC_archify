/* ERD pane of the editor. Inlined by build.mjs after the swimlane script, so it shares its globals
   ($, esc, say, save, tab, setTab...). Data model = the archify `erd` schema, every table placed by `pos`.
   The preview is archify's own erd renderer (renderErd) in an iframe, with the editing overlay drawn on top
   of it from the renderer's layout report. When archify refuses the layout (tables overlapping, a foreign key
   without a target...) the editor falls back to its own draft canvas so the user can still fix it by dragging.
   Export JSON and run `archify finalize erd` for the real, gated page. */
const HEAD_H = 30, ROW_H = 20, PAD_B = 6, DEF_W = 240;
const TAG_HUES = ['#2563eb', '#16a34a', '#c2410c', '#9333ea', '#be185d', '#0f766e', '#a16207'];
const KEY_COL = { pk: '#b7791f', fk: '#be185d', uk: '#667085' };
const KEY_OPTS = [['', '—'], ['pk', 'PK khóa chính'], ['fk', 'FK khóa ngoại'], ['uk', 'UK duy nhất'], ['pk,fk', 'PK + FK'], ['fk,uk', 'FK + UK']];

let E = JSON.parse($('seedErd').textContent);
let eSel = null;                         // {kind:'table', id} | {kind:'multi', ids:[...]} | {kind:'rel', index}
const selIds = (s0 = eSel) => (s0?.kind === 'table' ? [s0.id] : s0?.kind === 'multi' ? s0.ids : []);
const snapStep = () => Math.max(1, +($('sSnap')?.value) || 10);
const snapV = (v) => ($('cSnap')?.checked === false ? Math.round(v) : Math.round(v / snapStep()) * snapStep());
let eClip = null;                        // tables (and the relationships among them) copied by Ctrl+C
let eHist = [], eFut = [], eDrag = null;
let vp = { x: 24, y: 24, k: 1 };
let ERep = null, eShift = [0, 0], erdMode = 'fallback', erdKeyRendered = '', erdFailKey = '', erdPage = '';   // archify layout report, its offset from the model, preview mode
const eSnap = () => JSON.stringify(E);
const keysOf = (a) => (a.key == null ? [] : Array.isArray(a.key) ? a.key : [a.key]);
const setKeys = (a, ks) => {
  ks = [...new Set(ks)].sort((p, q) => 'pk,fk,uk'.indexOf(p) - 'pk,fk,uk'.indexOf(q));
  if (!ks.length) delete a.key; else a.key = ks.length === 1 ? ks[0] : ks;
  if (!ks.includes('fk')) delete a.references;
};
const tbl = (id) => E.entities.find((t) => t.id === id);
// archify refuses a table whose longest "name + type" row does not fit (erd/attribute-text-capacity),
// so a table here is never narrower than archify's own measurement (same formula, same constants).
const units = (s) => ArchifyBrowser.textUnits(s || '');
function reqWidth(t) {
  const widest = Math.max(0, ...t.attributes.map((a) => { const n = keysOf(a).length; return n ? n * 22 + (n - 1) * 3 - 2 : 0; }));
  const keyCol = Math.max(30, widest ? widest + 5 : 0);
  return Math.ceil(Math.max(0, ...t.attributes.map((a) => units(a.name) * 0.6 * 11 + (a.type ? units(a.type) * 0.6 * 10.5 + 8 : 0))) + 24 + keyCol);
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
const darkMode = () => matchMedia('(prefers-color-scheme:dark)').matches;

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
  delete E.layout;
}
eNorm();

// ---------- model operations ----------
function selectIds(ids) { // one id selects a table, several make a group, none clears
  ids = [...new Set(ids)].filter((id) => tbl(id));
  eSel = !ids.length ? null : ids.length === 1 ? { kind: 'table', id: ids[0] } : { kind: 'multi', ids };
}
const refreshSel = () => { erdDraw(); erdPanel(); erdButtons(); };
function emut(fn, keepSel) {
  const before = eSnap();
  fn(); eNorm();
  if (eSnap() === before) return false;
  eHist.push(before); if (eHist.length > 100) eHist.shift(); eFut = [];
  if (!keepSel && eSel?.kind === 'table' && !tbl(eSel.id)) eSel = null;
  if (eSel?.kind === 'multi') selectIds(eSel.ids);
  if (eSel?.kind === 'rel' && !E.relationships[eSel.index]) eSel = null;
  erdDraw(); erdPanel(); erdButtons(); return true;
}
function erdUndo() { if (!eHist.length) return; eFut.push(eSnap()); E = JSON.parse(eHist.pop()); eSel = null; erdDraw(); erdPanel(); erdButtons(); }
function erdRedo() { if (!eFut.length) return; eHist.push(eSnap()); E = JSON.parse(eFut.pop()); eSel = null; erdDraw(); erdPanel(); erdButtons(); }
function erdButtons() {
  if (tab !== 'erd') return;
  $('bUndo').disabled = !eHist.length; $('bRedo').disabled = !eFut.length;
  $('bAddCol').disabled = eSel?.kind !== 'table';
  $('barAlign').style.display = selIds().length > 1 ? 'contents' : 'none';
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
function addTable() {
  const label = prompt('Tên bảng mới:', 'Bang_Moi'); if (!label) return;
  const id = newId(label);
  const c = [(-vp.x + 120) / vp.k, (-vp.y + 90) / vp.k];
  const pos = freeSpot([Math.round(c[0] / 40) * 40, Math.round(c[1] / 40) * 40], DEF_W, HEAD_H + ROW_H + PAD_B);
  emut(() => { E.entities.push({ id, label, pos, attributes: [{ name: 'id', type: 'bigint', key: 'pk' }] }); });
  eSel = { kind: 'table', id }; erdDraw(); erdPanel(); erdButtons();
}
function addCol(id) {
  const t = tbl(id || eSel?.id); if (!t) return;
  emut(() => { let n = t.attributes.length + 1, name = 'cot_' + n; while (t.attributes.some((a) => a.name === name)) name = 'cot_' + (++n); tbl(t.id).attributes.push({ name }); });
  const f = $('side').querySelector('[data-ci="' + (t.attributes.length - 1) + '"][data-f="name"]'); f?.focus(); f?.select();
}
function removeColumnRefs(tid, colName) { // other tables that pointed at this column lose their FK link
  for (const t of E.entities) for (const a of t.attributes) if (a.references === tid + '.' + colName) { setKeys(a, keysOf(a).filter((k) => k !== 'fk')); delete a.references; }
}
function delTable(id) {
  const t = tbl(id); if (!t) return;
  const nRel = E.relationships.filter((r) => r.from === id || r.to === id).length;
  if ((nRel || t.attributes.length > 1) && !confirm('Xóa bảng "' + t.label + '"' + (nRel ? ' và ' + nRel + ' quan hệ của nó' : '') + '?')) return;
  eSel = null;
  emut(() => {
    E.entities = E.entities.filter((q) => q.id !== id); if (E.links) { delete E.links[id]; if (!Object.keys(E.links).length) delete E.links; }
    E.relationships = E.relationships.filter((r) => r.from !== id && r.to !== id);
    for (const q of E.entities) for (const a of q.attributes) if ((a.references || '').startsWith(id + '.')) { setKeys(a, keysOf(a).filter((k) => k !== 'fk')); delete a.references; }
    if (Array.isArray(E.meta.views)) { E.meta.views.forEach((v) => { v.focus = (v.focus || []).filter((f) => f !== id); }); E.meta.views = E.meta.views.filter((v) => v.focus.length); if (!E.meta.views.length) delete E.meta.views; }
  });
}
function delSelErd() {
  if (eSel?.kind === 'multi') {
    const ids = eSel.ids;
    if (!confirm('Xóa ' + ids.length + ' bảng đang chọn và các quan hệ của chúng?')) return;
    eSel = null;
    emut(() => {
      E.entities = E.entities.filter((q) => !ids.includes(q.id));
      E.relationships = E.relationships.filter((r) => !ids.includes(r.from) && !ids.includes(r.to));
      for (const q of E.entities) for (const a of q.attributes) if (ids.some((id) => (a.references || '').startsWith(id + '.'))) { setKeys(a, keysOf(a).filter((k) => k !== 'fk')); delete a.references; }
    });
  } else if (eSel?.kind === 'table') delTable(eSel.id);
  else if (eSel?.kind === 'rel') { const i = eSel.index; eSel = null; emut(() => { E.relationships.splice(i, 1); }); }
}
// Drag a column onto another table (or one of its columns): the source column becomes a foreign key and the
// 1-N relationship is added if the two tables have none yet.
function linkFK(sid, si, did, di) {
  const s = tbl(sid), d = tbl(did); if (!s || !d) return;
  if (sid === did && si === di) { say('Không nối một cột với chính nó', true); return; }
  const col = di == null ? d.attributes.find((a) => keysOf(a).includes('pk')) : d.attributes[di];
  const a = s.attributes[si];
  if (di != null && !col) return;
  if (col && a.references === did + '.' + col.name && E.relationships.some((r) => r.from === sid && r.to === did)) { say('Liên kết này đã có', true); return; }
  emut(() => {
    const S0 = tbl(sid), A = S0.attributes[si];
    if (col) { setKeys(A, [...keysOf(A), 'fk']); A.references = did + '.' + col.name; }
    if (!E.relationships.some((r) => r.from === sid && r.to === did)) E.relationships.push({ from: sid, to: did, fromCardinality: 'many', toCardinality: 'one' });
  });
  eSel = { kind: 'rel', index: E.relationships.findIndex((r) => r.from === sid && r.to === did) }; erdDraw(); erdPanel();
  say(col ? 'Đã nối ' + s.label + '.' + a.name + ' → ' + d.label + '.' + col.name : 'Đã nối hai bảng (bảng đích chưa có khóa chính nên chưa gắn cột FK)');
}
function autoArrange() {
  const n = E.entities.length; if (!n) return;
  const cols = Math.max(1, Math.ceil(Math.sqrt(n * 1.4))), order = [...E.entities].sort((a, b) => (a.tag || '').localeCompare(b.tag || ''));
  emut(() => {
    const rowsH = []; order.forEach((t, i) => { const r = Math.floor(i / cols); rowsH[r] = Math.max(rowsH[r] || 0, th(tbl(t.id))); });
    const top = []; let y = 40; rowsH.forEach((h, r) => { top[r] = y; y += h + 50; });
    order.forEach((t, i) => { const q = tbl(t.id); q.pos = [40 + (i % cols) * (DEF_W + 90), top[Math.floor(i / cols)]]; });
  });
  erdFit();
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
function ehit(x, y, noDots) {
  const k = 1 / vp.k;
  if (!noDots && eSel?.kind === 'table') {
    const t = tbl(eSel.id);
    if (t) for (let i = 0; i < t.attributes.length; i++) for (const sx of [t.pos[0], t.pos[0] + tw(t)]) {
      if (Math.hypot(x - sx, y - (t.pos[1] + HEAD_H + i * ROW_H + ROW_H / 2)) < 8 * k) return { t: 'dot', id: t.id, idx: i };
    }
  }
  for (const t of [...E.entities].reverse()) {
    if (x >= t.pos[0] && x <= t.pos[0] + tw(t) && y >= t.pos[1] && y <= t.pos[1] + th(t)) {
      if (y < t.pos[1] + HEAD_H) return { t: 'head', id: t.id };
      const i = Math.floor((y - t.pos[1] - HEAD_H) / ROW_H);
      return i < t.attributes.length ? { t: 'row', id: t.id, idx: i } : { t: 'body', id: t.id };
    }
  }
  for (let i = 0; i < E.relationships.length; i++) { const p = relPath(E.relationships[i]); if (p) for (let j = 0; j < p.length - 1; j++) if (distSeg2(x, y, p[j], p[j + 1]) < 6 * k) return { t: 'rel', index: i }; }
  return null;
}

// ---------- drawing ----------
function palette(light) {
  const dark = !light && darkMode();
  return dark ? { bg: '#12161c', panel: '#1a2029', text: '#e6eaf0', muted: '#97a3b6', line: '#3b4658', accent: '#6ea0ff' }
    : { bg: '#f6f7f9', panel: '#ffffff', text: '#1d2430', muted: '#667085', line: '#c5ccd8', accent: '#2563eb' };
}
function ends(p, dir, card, optional, col) { // cardinality glyph at the end p; dir points away from the table
  const [x, y] = p; let s = '';
  const ln = (x1, y1, x2, y2) => `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${col}" stroke-width="1.6"/>`;
  if (card === 'many') s += ln(x + dir * 13, y, x, y - 6) + ln(x + dir * 13, y, x, y + 6) + ln(x + dir * 13, y, x, y);
  else s += ln(x + dir * 9, y - 6, x + dir * 9, y + 6);
  if (optional) s += `<circle cx="${x + dir * (card === 'many' ? 19 : 16)}" cy="${y}" r="4" fill="var(--e-bg)" stroke="${col}" stroke-width="1.6"/>`;
  return s;
}
function erdMarkup(light, withUi) {
  const P = palette(light), sel = withUi ? eSel : null;
  const vars = `--e-bg:${P.bg};`;
  let s = withUi ? tagBoxMarkup() : '';
  E.relationships.forEach((r, i) => {
    const pts = relPath(r), e = relEnds(r); if (!pts) return;
    const on = sel?.kind === 'rel' && sel.index === i, col = on ? P.accent : P.muted;
    const dash = r.variant === 'dashed' ? ' stroke-dasharray="6 4"' : '';
    s += `<g data-rel="${i}">${on ? `<polyline points="${pts.map((q) => q.join(',')).join(' ')}" fill="none" stroke="${P.accent}" stroke-opacity=".28" stroke-width="7" stroke-linejoin="round"/>` : ''}`
      + `<polyline points="${pts.map((q) => q.join(',')).join(' ')}" fill="none" stroke="${col}" stroke-width="${on ? 2 : 1.5}" stroke-linejoin="round"${dash}/>`
      + ends([e[0].x, e[0].y], e[0].d, r.fromCardinality, r.fromOptional, col) + ends([e[1].x, e[1].y], e[1].d, r.toCardinality, r.toOptional, col);
    if (r.label) { const m = pts[1][0] === pts[2][0] ? [pts[1][0], (pts[1][1] + pts[2][1]) / 2] : [(pts[1][0] + pts[2][0]) / 2, pts[1][1]]; s += `<text x="${m[0]}" y="${m[1] - 5}" text-anchor="middle" font-size="11" fill="${P.text}" stroke="${P.bg}" stroke-width="4" paint-order="stroke">${esc(r.label)}</text>`; }
    s += '</g>';
  });
  const clash = withUi ? overlapping() : new Set();
  const order = [...E.entities].sort((a, b) => (selIds(sel).includes(a.id) ? 1 : 0) - (selIds(sel).includes(b.id) ? 1 : 0));
  for (const t of order) {
    const [x, y] = t.pos, w = tw(t), h = th(t), hue = hueOf(t), on = selIds(sel).includes(t.id);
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
    if (on) {
      s += `<rect x="${x - 4}" y="${y - 4}" width="${w + 8}" height="${h + 8}" rx="11" fill="none" stroke="${P.accent}" stroke-width="2.2" stroke-dasharray="6 3"/>`;
      if (sel.kind === 'table') t.attributes.forEach((a, i) => { for (const sx of [x, x + w]) s += `<circle cx="${sx}" cy="${y + HEAD_H + i * ROW_H + ROW_H / 2}" r="5" fill="${P.accent}" stroke="#fff" stroke-width="1.5"/>`; });
    }
    s += '</g>';
  }
  return { vars, s };
}
function erdShiftOf() { // archify wants a positive canvas: erdOut moves every table by this much
  if (!E.entities.length) return [0, 0];
  const mx = Math.min(...E.entities.map((t) => t.pos[0])), my = Math.min(...E.entities.map((t) => t.pos[1]));
  return [mx < 32 ? 40 - mx : 0, my < 32 ? 40 - my : 0];
}
function erdShowMode(archify) {
  $('erdPv').hidden = !archify; $('erdSvg').hidden = archify;
  if (tab === 'erd') $('bPage').textContent = archify ? 'Xuất HTML archify' : 'Xuất SVG';
}
function erdDraw(force) {
  if (tab !== 'erd') return;
  if (eDrag?.kind === 'move' && erdMode === 'fallback') return legacyDraw();     // live drag on the draft canvas
  const key = eSnap();
  if (!force && erdMode === 'archify' && key === erdKeyRendered) return erdOverlay();   // selection change only
  if (!force && erdMode === 'fallback' && key === erdFailKey) return legacyDraw();        // same model archify already refused
  const bad = E.entities.length ? erdIssues() : ['Chưa có bảng nào'];
  let err = bad.length ? bad[0] : '';
  if (!err) {
    try {
      const o = ArchifyBrowser.buildErdPage(erdOut());
      ERep = o.report; erdPage = o.html; eShift = erdShiftOf(); erdKeyRendered = key; erdMode = 'archify';
      $('erdPv').srcdoc = o.html;
    } catch (e) { err = ArchifyBrowser.diagnosticsOf(e).join(' | '); }
  }
  if (!err) { erdShowMode(true); if (($('msg').textContent || '').startsWith('archify chưa vẽ')) say(''); return; }
  erdMode = 'fallback'; erdFailKey = key; erdPage = ''; erdShowMode(false); legacyDraw();
  say('archify chưa vẽ được (' + err.slice(0, 150) + '). Đang hiện bản nháp của editor, sửa xong sẽ tự chuyển lại.', true);
}
function gridMarkup() { // faint dots at the snap step, so the draft canvas shows where a table will land
  if ($('cSnap')?.checked === false) return '';
  const st = snapStep(), P = palette();
  return `<defs><pattern id="eGrid" width="${st}" height="${st}" patternUnits="userSpaceOnUse"><circle cx="0" cy="0" r="0.9" fill="${P.line}"/></pattern></defs><rect x="-6000" y="-6000" width="14000" height="14000" fill="url(#eGrid)" pointer-events="none"/>`;
}
function legacyDraw() {
  if (tab !== 'erd') return;
  const m = erdMarkup(false, true);
  $('erdWorld').setAttribute('transform', `translate(${vp.x} ${vp.y}) scale(${vp.k})`);
  $('erdWorld').innerHTML = gridMarkup() + m.s;
  $('erdSvg').style.cssText = m.vars + 'background:' + palette().bg;
  const g = document.getElementById('erdGhost'); if (g) $('erdWorld').appendChild(g);
}
function bbox() {
  if (!E.entities.length) return [0, 0, 400, 300];
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  for (const t of E.entities) { x0 = Math.min(x0, t.pos[0]); y0 = Math.min(y0, t.pos[1]); x1 = Math.max(x1, t.pos[0] + tw(t)); y1 = Math.max(y1, t.pos[1] + th(t)); }
  return [x0 - 40, y0 - 40, x1 + 70, y1 + 40];
}
function erdFit() {
  if (erdMode === 'archify') { erdDraw(true); return; }   // the archify page fits itself
  const r = $('erdSvg').getBoundingClientRect(), b = bbox();
  vp.k = Math.min(1.4, Math.max(0.2, Math.min(r.width / (b[2] - b[0]), r.height / (b[3] - b[1]))));
  vp.x = (r.width - (b[2] - b[0]) * vp.k) / 2 - b[0] * vp.k; vp.y = (r.height - (b[3] - b[1]) * vp.k) / 2 - b[1] * vp.k;
  erdDraw();
}

// ---------- pointer interaction ----------
(() => {
  const svg = $('erdSvg');
  const world = (ev) => { const r = svg.getBoundingClientRect(); return [(ev.clientX - r.left - vp.x) / vp.k, (ev.clientY - r.top - vp.y) / vp.k]; };
  const ghost = (html) => { document.getElementById('erdGhost')?.remove(); if (!html) return; const g = document.createElementNS('http://www.w3.org/2000/svg', 'g'); g.id = 'erdGhost'; g.setAttribute('pointer-events', 'none'); g.innerHTML = html; $('erdWorld').appendChild(g); };
  svg.addEventListener('pointerdown', (ev) => {
    if (ev.button !== 0 && ev.button !== 1) return;
    const [x, y] = world(ev), h = ehit(x, y);
    if (h && ['head', 'row', 'body'].includes(h.t) && (ev.metaKey || ev.ctrlKey) && E.links?.[h.id]) { gotoSheetByTitle(E.links[h.id]); return; }
    svg.setPointerCapture(ev.pointerId);
    if (!h && ev.shiftKey && ev.button === 0) { eDrag = { kind: 'band', x0: x, y0: y, base: selIds() }; return; }
    if (!h || ev.button === 1) { if (eSel && ev.button === 0) { eSel = null; erdDraw(); erdPanel(); erdButtons(); } eDrag = { kind: 'pan', sx: ev.clientX, sy: ev.clientY, vx: vp.x, vy: vp.y }; return; }
    if (h.t === 'dot') { eDrag = { kind: 'link', id: h.id, idx: h.idx }; return; }
    if (h.t === 'rel') { eSel = { kind: 'rel', index: h.index }; erdDraw(); erdPanel(); erdButtons(); return; }
    const t = tbl(h.id);
    if (ev.shiftKey) { const ids = selIds(); selectIds(ids.includes(h.id) ? ids.filter((i) => i !== h.id) : [...ids, h.id]); refreshSel(); return; }
    const keep = eSel?.kind === 'multi' && selIds().includes(h.id), changed = !keep && (eSel?.kind !== 'table' || eSel.id !== h.id);
    if (!keep) selectIds([h.id]);
    const ids = selIds();
    eDrag = { kind: 'move', id: h.id, ids, orig: Object.fromEntries(ids.map((i) => [i, [...tbl(i).pos]])), ox: x - t.pos[0], oy: y - t.pos[1], before: eSnap(), moved: false, x0: x, y0: y };
    if (changed) { erdDraw(); erdPanel(); } erdButtons();
  });
  svg.addEventListener('pointermove', (ev) => {
    if (!eDrag) return;
    if (eDrag.kind === 'pan') { vp.x = eDrag.vx + ev.clientX - eDrag.sx; vp.y = eDrag.vy + ev.clientY - eDrag.sy; $('erdWorld').setAttribute('transform', `translate(${vp.x} ${vp.y}) scale(${vp.k})`); return; }
    const [x, y] = world(ev);
    if (eDrag.kind === 'move') {
      if (!eDrag.moved && Math.hypot(x - eDrag.x0, y - eDrag.y0) < 4) return;
      eDrag.moved = true;
      const o = eDrag.orig[eDrag.id], np = [snapV(x - eDrag.ox), snapV(y - eDrag.oy)], dx = np[0] - o[0], dy = np[1] - o[1];
      for (const i of eDrag.ids) { const q = eDrag.orig[i]; tbl(i).pos = [q[0] + dx, q[1] + dy]; }
      erdDraw();
    } else if (eDrag.kind === 'band') {
      const a = palette().accent;
      ghost(`<rect x="${Math.min(eDrag.x0, x)}" y="${Math.min(eDrag.y0, y)}" width="${Math.abs(x - eDrag.x0)}" height="${Math.abs(y - eDrag.y0)}" fill="${a}" fill-opacity=".1" stroke="${a}" stroke-dasharray="5 3"/>`);
    } else if (eDrag.kind === 'link') {
      const t = tbl(eDrag.id), sx = t.pos[0] + tw(t), sy = t.pos[1] + HEAD_H + eDrag.idx * ROW_H + ROW_H / 2, tgt = ehit(x, y, true);
      const tt = tgt && tgt.id !== undefined ? tbl(tgt.id) : null;
      ghost((tt ? `<rect x="${tt.pos[0] - 3}" y="${tt.pos[1] - 3}" width="${tw(tt) + 6}" height="${th(tt) + 6}" rx="10" fill="${palette().accent}" fill-opacity=".1" stroke="${palette().accent}" stroke-width="2"/>`
        + (tgt.t === 'row' ? `<rect x="${tt.pos[0]}" y="${tt.pos[1] + HEAD_H + tgt.idx * ROW_H}" width="${tw(tt)}" height="${ROW_H}" fill="${palette().accent}" fill-opacity=".25"/>` : '') : '')
        + `<line x1="${sx}" y1="${sy}" x2="${x}" y2="${y}" stroke="${palette().accent}" stroke-width="2.5" stroke-dasharray="6 4"/>`);
    }
  });
  svg.addEventListener('pointerup', (ev) => {
    const d = eDrag; eDrag = null; if (!d) return;
    if (d.kind === 'pan') return;
    const [x, y] = world(ev);
    if (d.kind === 'band') {
      ghost('');
      const box = [Math.min(d.x0, x), Math.min(d.y0, y), Math.max(d.x0, x), Math.max(d.y0, y)];
      selectIds([...d.base, ...E.entities.filter((t) => overlap(rectOf(t), box)).map((t) => t.id)]); refreshSel(); return;
    }
    if (d.kind === 'move' && d.moved) { eHist.push(d.before); if (eHist.length > 100) eHist.shift(); eFut = []; erdDraw(); erdButtons(); }
    else if (d.kind === 'link') {
      ghost('');
      const tgt = ehit(x, y, true);
      if (tgt && (tgt.t === 'row' || tgt.t === 'head' || tgt.t === 'body')) linkFK(d.id, d.idx, tgt.id, tgt.t === 'row' ? tgt.idx : null);
      else say('Thả lên một bảng (hoặc một cột của bảng) khác để tạo khóa ngoại');
    }
  });
  svg.addEventListener('dblclick', (ev) => {
    const [x, y] = world(ev), h = ehit(x, y, true); if (!h) return;
    if (h.t === 'head') { const t = tbl(h.id), v = prompt('Tên bảng:', t.label); if (v) emut(() => { tbl(h.id).label = v; }); }
    else if (h.t === 'row') { eSel = { kind: 'table', id: h.id }; erdDraw(); erdPanel(); const f = $('side').querySelector('[data-ci="' + h.idx + '"][data-f="name"]'); f?.focus(); f?.select(); }
    else if (h.t === 'rel') { const r = E.relationships[h.index], v = prompt('Nhãn quan hệ (để trống = không nhãn):', r.label || ''); if (v != null) emut(() => { const q = E.relationships[h.index]; if (v) q.label = v; else delete q.label; }); }
  });
  svg.addEventListener('wheel', (ev) => {
    ev.preventDefault();
    const r = svg.getBoundingClientRect(), px = ev.clientX - r.left, py = ev.clientY - r.top, k0 = vp.k;
    vp.k = Math.min(3, Math.max(0.15, k0 * Math.exp(-ev.deltaY * 0.0015)));
    vp.x = px - (px - vp.x) * (vp.k / k0); vp.y = py - (py - vp.y) * (vp.k / k0); erdDraw();
  }, { passive: false });
})();
// ---------- overlay and interaction inside the archify page ----------
const ESVG = 'http://www.w3.org/2000/svg';
const rent = (id) => ERep?.entities.find((q) => q.id === id);
const eAcc = '#2563eb';
function erdOverlay() {
  const svg = $('erdPv').contentDocument?.querySelector('svg[data-erd-ui]'); if (!svg || !ERep) return;
  svg.querySelector('#ed-ov')?.remove();
  const g = svg.ownerDocument.createElementNS(ESVG, 'g'); g.id = 'ed-ov'; svg.appendChild(g);
  let m = tagBoxMarkup(eShift[0], eShift[1]);
  if (E.links) for (const id of Object.keys(E.links)) { const e = rent(id); if (!e) continue; const cx = e.x + e.width - 2, cy = e.y + 2; m += `<g pointer-events="none"><circle cx="${cx}" cy="${cy}" r="9" fill="#007aff" stroke="#fff" stroke-width="1.5"/><text x="${cx}" y="${cy + 4}" text-anchor="middle" font-size="11" font-weight="700" fill="#fff" font-family="system-ui,sans-serif">↗</text></g>`; }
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
    if (r) {
      m += `<polyline points="${r.points.map((q) => q.join(',')).join(' ')}" fill="none" stroke="${eAcc}" stroke-width="6" stroke-opacity=".4" stroke-linejoin="round"/>`;
      for (const q of [r.points[0], r.points[r.points.length - 1]]) m += `<circle cx="${q[0]}" cy="${q[1]}" r="6" fill="#fff" stroke="${eAcc}" stroke-width="2.2"/>`;
      for (let i = 1; i + 2 < r.points.length; i++) { const a = r.points[i], b = r.points[i + 1]; m += `<rect x="${(a[0] + b[0]) / 2 - 5}" y="${(a[1] + b[1]) / 2 - 5}" width="10" height="10" rx="2" fill="${eAcc}" stroke="#fff" stroke-width="1.5"/>`; }
    }
  }
  g.innerHTML = m;
}
function rhit(x, y, k, noDots) { // x,y in the report's coordinates
  if (!noDots && eSel?.kind === 'rel') {
    const r = ERep.relationships[eSel.index];
    if (r) {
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
let aDrag = null, aLast = { key: '', t: 0 }, aSwallow = false;
function erdAttach(doc) {
  const svg = doc.querySelector('svg[data-erd-ui]'); if (!svg || !ERep) return;
  erdOverlay();
  const win = doc.defaultView, k = () => 1 / (svg.getScreenCTM().a || 1);
  const pt = (ev) => { const p = new win.DOMPoint(ev.clientX, ev.clientY).matrixTransform(svg.getScreenCTM().inverse()); return [p.x, p.y]; };
  const stop = (ev) => { ev.preventDefault(); ev.stopImmediatePropagation(); };
  const ghost = (html) => { const o = svg.querySelector('#ed-ov'); if (!o) return; o.querySelector('#ed-ghost')?.remove(); if (!html) return; const w = doc.createElementNS(ESVG, 'g'); w.id = 'ed-ghost'; w.setAttribute('pointer-events', 'none'); w.innerHTML = html; o.appendChild(w); };
  for (const type of ['mousedown', 'click', 'dblclick']) doc.addEventListener(type, (ev) => { if (aSwallow) stop(ev); if (type === 'click') aSwallow = false; }, true);
  doc.addEventListener('keydown', erdKeyHandler, true);
  doc.addEventListener('pointerdown', (ev) => {
    if (ev.button !== 0) return;
    const [x, y] = pt(ev), h = rhit(x, y, k());
    if (h && ['head', 'row', 'body'].includes(h.t) && (ev.metaKey || ev.ctrlKey) && E.links?.[h.id]) { aSwallow = true; stop(ev); gotoSheetByTitle(E.links[h.id]); return; }   // Cmd or Ctrl + click follows the link
    aSwallow = !!h;
    if (!h && ev.shiftKey) { stop(ev); svg.setPointerCapture?.(ev.pointerId); aSwallow = true; aDrag = { kind: 'band', x0: x, y0: y, base: selIds() }; return; }   // shift + drag on empty space: box select
    if (!h) { if (eSel) { eSel = null; erdDraw(); erdPanel(); erdButtons(); } return; }   // empty space: let the viewer pan
    stop(ev);
    svg.setPointerCapture?.(ev.pointerId);
    const key = h.t + ':' + (h.id ?? h.index) + ':' + (h.idx ?? ''), now = Date.now();
    if (['head', 'row', 'rel'].includes(h.t) && aLast.key === key && now - aLast.t < 450) { aLast = { key: '', t: 0 }; return erdDouble(h); }
    aLast = { key, t: now };
    if (h.t === 'dot') { aDrag = { kind: 'link', id: h.id, idx: h.idx }; return; }
    if (h.t === 'rend') { aDrag = { kind: 'rend', index: h.index, end: h.end }; return; }
    if (h.t === 'rseg') { aDrag = { kind: 'rseg', index: h.index, i: h.i, vertical: h.vertical, x0: x, y0: y }; return; }
    if (h.t === 'rel') { eSel = { kind: 'rel', index: h.index }; erdDraw(); erdPanel(); erdButtons(); return; }
    if (ev.shiftKey) { const ids = selIds(); selectIds(ids.includes(h.id) ? ids.filter((i) => i !== h.id) : [...ids, h.id]); refreshSel(); return; }
    const keep = eSel?.kind === 'multi' && selIds().includes(h.id), changed = !keep && (eSel?.kind !== 'table' || eSel.id !== h.id);
    if (!keep) selectIds([h.id]);
    const ids = selIds();
    aDrag = { kind: 'move', id: h.id, ids, orig: Object.fromEntries(ids.map((i) => [i, [...tbl(i).pos]])), x0: x, y0: y, moved: false };
    if (changed) { erdDraw(); erdPanel(); } erdButtons();
  }, true);
  doc.addEventListener('pointermove', (ev) => {
    if (!aDrag) return;
    const [x, y] = pt(ev);
    if (aDrag.kind === 'move') {
      if (!aDrag.moved && Math.hypot(x - aDrag.x0, y - aDrag.y0) < 6) return;
      aDrag.moved = true;
      const o = aDrag.orig[aDrag.id], np = [snapV(o[0] + x - aDrag.x0), snapV(o[1] + y - aDrag.y0)], dx = np[0] - o[0], dy = np[1] - o[1];
      ghost(aDrag.ids.map((i) => { const e = rent(i), q = aDrag.orig[i]; return `<rect x="${q[0] + dx + eShift[0]}" y="${q[1] + dy + eShift[1]}" width="${e.width}" height="${e.height}" rx="8" fill="${eAcc}" fill-opacity=".12" stroke="${eAcc}" stroke-width="2" stroke-dasharray="6 4"/>`; }).join(''));
    } else if (aDrag.kind === 'rend') {
      const r = ERep.relationships[aDrag.index], fixed = aDrag.end === 'from' ? r.points[r.points.length - 1] : r.points[0], tgt = rhit(x, y, k(), true), te = tgt && tgt.id !== undefined ? rent(tgt.id) : null;
      ghost((te ? `<rect x="${te.x - 3}" y="${te.y - 3}" width="${te.width + 6}" height="${te.height + 6}" rx="10" fill="${eAcc}" fill-opacity=".1" stroke="${eAcc}" stroke-width="2"/>` + (tgt.t === 'row' ? `<rect x="${te.x}" y="${te.rows[tgt.idx].y}" width="${te.width}" height="${te.rows[tgt.idx].height}" fill="${eAcc}" fill-opacity=".25"/>` : '') : '')
        + `<line x1="${fixed[0]}" y1="${fixed[1]}" x2="${x}" y2="${y}" stroke="${eAcc}" stroke-width="2.5" stroke-dasharray="6 4"/>`);
    } else if (aDrag.kind === 'rseg') {
      const pts = bentPoints(aDrag, x, y);
      ghost(`<polyline points="${pts.map((q) => q.join(',')).join(' ')}" fill="none" stroke="${eAcc}" stroke-width="3" stroke-dasharray="6 4"/>`);
    } else if (aDrag.kind === 'band') {
      ghost(`<rect x="${Math.min(aDrag.x0, x)}" y="${Math.min(aDrag.y0, y)}" width="${Math.abs(x - aDrag.x0)}" height="${Math.abs(y - aDrag.y0)}" fill="${eAcc}" fill-opacity=".1" stroke="${eAcc}" stroke-dasharray="5 3"/>`);
    } else {
      const e = rent(aDrag.id), r = e.rows[aDrag.idx], tgt = rhit(x, y, k(), true), te = tgt && tgt.id !== undefined ? rent(tgt.id) : null;
      ghost((te ? `<rect x="${te.x - 3}" y="${te.y - 3}" width="${te.width + 6}" height="${te.height + 6}" rx="10" fill="${eAcc}" fill-opacity=".1" stroke="${eAcc}" stroke-width="2"/>`
        + (tgt.t === 'row' ? `<rect x="${te.x}" y="${te.rows[tgt.idx].y}" width="${te.width}" height="${te.rows[tgt.idx].height}" fill="${eAcc}" fill-opacity=".25"/>` : '') : '')
        + `<line x1="${e.x + e.width}" y1="${r.y + r.height / 2}" x2="${x}" y2="${y}" stroke="${eAcc}" stroke-width="2.5" stroke-dasharray="6 4"/>`);
    }
  }, true);
  doc.addEventListener('pointerup', (ev) => {
    const d = aDrag; if (!d) return; aDrag = null; stop(ev); ghost('');
    const [x, y] = pt(ev);
    if (d.kind === 'rend') applyRelEnd(d.index, d.end, rhit(x, y, k(), true));
    else if (d.kind === 'rseg') {
      const pts = bentPoints(d, x, y);
      if (pts.some((q, i) => q[0] !== ERep.relationships[d.index].points[i][0] || q[1] !== ERep.relationships[d.index].points[i][1])) emut(() => { E.relationships[d.index].via = pts.slice(1, -1).map((q) => [q[0] - eShift[0], q[1] - eShift[1]]); }, true);
    } else if (d.kind === 'band') {
      const box = [Math.min(d.x0, x), Math.min(d.y0, y), Math.max(d.x0, x), Math.max(d.y0, y)];
      selectIds([...d.base, ...ERep.entities.filter((e) => overlap([e.x, e.y, e.x + e.width, e.y + e.height], box)).map((e) => e.id)]); refreshSel();
    } else if (d.kind === 'move' && d.moved) {
      const o = d.orig[d.id], np = [snapV(o[0] + x - d.x0), snapV(o[1] + y - d.y0)], dx = np[0] - o[0], dy = np[1] - o[1];
      emut(() => { for (const i of d.ids) { const q = d.orig[i]; tbl(i).pos = [q[0] + dx, q[1] + dy]; } unvia(d.ids); }, true);
    } else if (d.kind === 'link') {
      const tgt = rhit(x, y, k(), true);
      if (tgt && (tgt.t === 'row' || tgt.t === 'head' || tgt.t === 'body')) linkFK(d.id, d.idx, tgt.id, tgt.t === 'row' ? tgt.idx : null);
      else say('Thả lên một bảng (hoặc một cột của bảng) khác để tạo khóa ngoại');
    }
  }, true);
}
function bentPoints(d, x, y) { // the selected relationship's path with one inner segment slid sideways (vertical) or up and down (horizontal)
  const pts = ERep.relationships[d.index].points.map((q) => [...q]), st = snapStep(), a = pts[d.i], b = pts[d.i + 1];
  if (d.vertical) { const v = Math.round((a[0] + x - d.x0) / st) * st; a[0] = v; b[0] = v; } else { const v = Math.round((a[1] + y - d.y0) / st) * st; a[1] = v; b[1] = v; }
  return pts;
}
function erdDouble(h) {
  if (h.t === 'head') { const t = tbl(h.id), v = prompt('Tên bảng:', t.label); if (v) emut(() => { tbl(h.id).label = v; }, true); }
  else if (h.t === 'row') { eSel = { kind: 'table', id: h.id }; erdDraw(); erdPanel(); const f = $('side').querySelector('[data-ci="' + h.idx + '"][data-f="name"]'); f?.focus(); f?.select(); }
  else if (h.t === 'rel') { const r = E.relationships[h.index], v = prompt('Nhãn quan hệ (để trống = không nhãn):', r.label || ''); if (v != null) emut(() => { const q = E.relationships[h.index]; if (v) q.label = v; else delete q.label; }, true); }
}
$('erdPv').addEventListener('load', () => { if (erdMode === 'archify') erdAttach($('erdPv').contentDocument); });
// ---------- relationship ends, bends and groups ----------
const unvia = (ids) => { for (const r of E.relationships) if (r.via && (ids.includes(r.from) || ids.includes(r.to))) delete r.via; };   // a hand-set bend is stale once a table moves
function applyRelEnd(index, end, tgt) { // drag an end of the selected relationship onto another column
  const r = E.relationships[index];
  if (!r || !tgt || !(tgt.t === 'row' || tgt.t === 'head' || tgt.t === 'body')) { say('Thả lên một dòng cột của bảng', true); return; }
  if (end === 'to') {
    const T = tbl(tgt.id), col = tgt.t === 'row' ? T.attributes[tgt.idx] : T.attributes.find((a) => keysOf(a).includes('pk'));
    if (!col) { say('Bảng đích chưa có khóa chính để nối', true); return; }
    emut(() => {
      const q = E.relationships[index], fk = tbl(q.from).attributes.find((a) => typeof a.references === 'string' && a.references.startsWith(q.to + '.'));
      q.to = T.id; delete q.via; if (fk) fk.references = T.id + '.' + col.name;
    }, true);
    say('Đã nối tới ' + T.label + '.' + col.name);
  } else {
    if (tgt.id !== r.from || tgt.t !== 'row') { say('Đầu này chỉ dời được sang một cột khác của cùng bảng', true); return; }
    emut(() => {
      const q = E.relationships[index], src = tbl(q.from), old = src.attributes.find((a) => typeof a.references === 'string' && a.references.startsWith(q.to + '.')), nu = src.attributes[tgt.idx];
      if (!old || old === nu) return;
      nu.references = old.references; setKeys(nu, [...keysOf(nu), 'fk']); setKeys(old, keysOf(old).filter((k) => k !== 'fk')); delete q.via;
    }, true);
    say('Đã chuyển khóa ngoại sang cột ' + tbl(r.from).attributes[tgt.idx].name);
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
  if (!ids.length) { say('Chưa chọn bảng nào để sao chép', true); return; }
  eClip = { tables: ids.map((i) => JSON.parse(JSON.stringify(tbl(i)))), rels: E.relationships.filter((r) => ids.includes(r.from) && ids.includes(r.to)).map((r) => JSON.parse(JSON.stringify(r))) };
  say('Đã sao chép ' + ids.length + ' bảng');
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
    for (const r of eClip.rels) { const q = JSON.parse(JSON.stringify(r)); q.from = map[q.from]; q.to = map[q.to]; E.relationships.push(q); }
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
  if (tab !== 'erd' || /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName || '')) return;
  const mod = ev.ctrlKey || ev.metaKey, key = ev.key.toLowerCase();
  if (ev.key === 'Delete' || ev.key === 'Backspace') { ev.preventDefault(); delSelErd(); }
  else if (mod && key === 'a') { ev.preventDefault(); selectIds(E.entities.map((t) => t.id)); refreshSel(); }
  else if (mod && key === 'c') { ev.preventDefault(); erdCopy(); }
  else if (mod && key === 'v') { ev.preventDefault(); erdPaste(); }
  else if (mod && key === 'd') { ev.preventDefault(); erdCopy(); erdPaste(); }
  else if (key.startsWith('arrow') && selIds().length) {
    ev.preventDefault(); const st = ev.shiftKey ? 50 : snapStep(), dx = key === 'arrowleft' ? -st : key === 'arrowright' ? st : 0, dy = key === 'arrowup' ? -st : key === 'arrowdown' ? st : 0;
    emut(() => { for (const id of selIds()) { const t = tbl(id); t.pos = [t.pos[0] + dx, t.pos[1] + dy]; } unvia(selIds()); }, true);
  }
  else if ((ev.ctrlKey || ev.metaKey) && ev.key === 'z') { ev.preventDefault(); ev.shiftKey ? erdRedo() : erdUndo(); }
  else if ((ev.ctrlKey || ev.metaKey) && ev.key === 'y') { ev.preventDefault(); erdRedo(); }
  else if (ev.key === 'Escape') { eSel = null; erdDraw(); erdPanel(); erdButtons(); }
}
document.addEventListener('keydown', erdKeyHandler);

// ---------- validation / export ----------
function erdIssues() {
  const out = [];
  if (!E.entities.length) out.push('Chưa có bảng nào');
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
function erdLayoutOpts() { // archify layout options chosen in the toolbar, or null when none is on
  const l = {};
  if ($('cAnchor')?.checked) l.anchor = 'column';
  if ($('cText')?.checked) l.cardinalityStyle = 'text';
  return Object.keys(l).length ? { mode: 'grid', ...l } : null;
}
function erdOut() {
  const o = JSON.parse(JSON.stringify(E));
  o.schema_version = 1; o.diagram_type = 'erd';
  o.meta ||= {}; if (!o.meta.title) o.meta.title = 'Sơ đồ CSDL';
  o.meta.output = (slug(o.meta.title).toLowerCase() || 'erd') + '.html';
  delete o.meta.locale; delete o.links;   // tab links are ours, archify's schema does not know them
  const lay = erdLayoutOpts(); if (lay) o.layout = lay;   // every table has a pos, so the grid block only switches the options on
  const mx = Math.min(...o.entities.map((t) => t.pos[0])), my = Math.min(...o.entities.map((t) => t.pos[1])); // archify wants a positive canvas
  const dx = mx < 32 ? 40 - mx : 0, dy = my < 32 ? 40 - my : 0;
  for (const t of o.entities) {
    for (const k of ['sublabel', 'tag']) if (!t[k]) delete t[k];
    t.width = tw(E.entities.find((q) => q.id === t.id)); if (t.width === DEF_W) delete t.width;
    delete t.tag; // archify draws a domain band only for tables placed on its row/col grid, never for free `pos`
    t.pos = [Math.round(t.pos[0] + dx), Math.round(t.pos[1] + dy)];
    t.attributes = t.attributes.map((a) => { const c = { ...a }; for (const k of Object.keys(c)) if (c[k] === '' || c[k] == null) delete c[k]; return c; });
    if (!t.attributes.length) delete t.attributes;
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
  o.layout = { mode: 'grid', ...(erdLayoutOpts() || {}) };
  try { ArchifyBrowser.buildErdPage(o); } catch (e) { return { errors: ['archify không vẽ được bố cục lưới này: ' + ArchifyBrowser.diagnosticsOf(e).join(' | ')] }; }
  return { out: o };
}
function erdExportGrid() {
  const r = erdOutGrid();
  if (r.errors) { say('Chưa xuất được bản lưới: ' + r.errors[0] + (r.errors.length > 1 ? ' (còn ' + (r.errors.length - 1) + ' lỗi nữa)' : ''), true); return; }
  save(erdFile() + '.grid.erd.json', JSON.stringify(r.out, null, 2), 'application/json');
  say('Đã xuất JSON lưới: archify tự tính vị trí theo hàng và cột nên bảng có thể xê dịch so với trên màn hình, nhóm được vẽ thành khung.');
}
const erdFile = () => slug(E.meta?.title).toLowerCase().replace(/_/g, '-') || 'so-do-csdl';
function erdExportJson() {
  const bad = erdIssues(); if (bad.length) { say('Chưa xuất được: ' + bad[0] + (bad.length > 1 ? ' (và ' + (bad.length - 1) + ' lỗi nữa)' : ''), true); return; }
  save(erdFile() + '.erd.json', JSON.stringify(erdOut(), null, 2), 'application/json');
  say('Đã xuất JSON. Nhóm (DIM/FACT...) chỉ hiện trong editor, archify chỉ vẽ nhóm với bảng đặt theo lưới. Kiểm bằng: archify finalize erd');
}
function erdExportPage() { // the real archify page when archify drew it, else the draft SVG
  if (!erdPage) return erdExportSvg();
  save(erdFile() + '.html', erdPage, 'text/html'); say('Đã tải trang archify (bản xem trước, chưa qua finalize)');
}
function erdExportSvg() {
  const b = bbox(), m = erdMarkup(true, false), w = Math.round(b[2] - b[0]), h = Math.round(b[3] - b[1]);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${b[0]} ${b[1]} ${w} ${h}" width="${w}" height="${h}" font-family="system-ui,-apple-system,Segoe UI,Roboto,sans-serif" style="${m.vars}background:#f6f7f9"><rect x="${b[0]}" y="${b[1]}" width="${w}" height="${h}" fill="#f6f7f9"/>${m.s}</svg>`;
  save(erdFile() + '.svg', svg, 'image/svg+xml'); say('Đã tải SVG');
}
function erdLoad(j) {
  const before = eSnap();
  try { E = j; eNorm(); const bad = E.entities.some((t) => !t.id || !t.label); if (bad) throw new Error('Bảng thiếu id hoặc tên'); }
  catch (e) { E = JSON.parse(before); throw e; }
  eHist.push(before); eFut = []; eSel = null; setTab('erd'); erdFit(); erdPanel(); erdButtons();
}

// ---------- side panel ----------
const refOptions = (cur) => '<option value="">— chọn cột —</option>' + E.entities.map((t) => t.attributes.map((a) => { const v = t.id + '.' + a.name; return `<option value="${esc(v)}"${cur === v ? ' selected' : ''}>${esc(t.label)}.${esc(a.name)}</option>`; }).join('')).join('');
const CARD = [['one', '1 (một)'], ['many', 'N (nhiều)']];
function usedBy(tableId) { // steps of the flow diagram that name this table (steps[].tables)
  const steps = S.steps.filter((x) => (x.tables || []).includes(tableId));
  if (!steps.length) return '<h3 style="margin-top:14px">Bước dùng bảng này</h3><div class="hint">Chưa có bước nào. Chọn bảng ở bước trong tab Lưu đồ.</div>';
  return `<h3 style="margin-top:14px">Bước dùng bảng này (${steps.length})</h3>${steps.map((x) => `<div><a href="#" data-step="${esc(x.id)}">${esc(x.label)} →</a></div>`).join('')}`;
}
function erdPanel() {
  if (tab !== 'erd') return;
  const p = $('side'), hint = `<div class="hint"><b>Kéo tiêu đề</b> để dời bảng. Chọn bảng rồi <b>kéo chấm xanh</b> ở mép một cột sang bảng khác (hoặc cột khác) để tạo khóa ngoại và quan hệ 1-N. <b>Nhấp đúp</b> tên bảng để đổi tên. Cuộn chuột để thu phóng, kéo nền để di chuyển.</div>`;
  if (eSel?.kind === 'multi') {
    const ts = eSel.ids.map(tbl).filter(Boolean);
    p.innerHTML = `<h3>Đã chọn ${ts.length} bảng</h3>
      <div class="hint">${ts.map((t) => esc(t.label)).join(', ')}</div>
      <label>Nhóm (khung chứa các bảng cùng nhóm)</label><div style="display:flex;gap:6px"><input id="mTag" placeholder="ví dụ DIM, FACT, BRIDGE" style="flex:1"><button id="mTagBtn">Gán</button></div>
      <div class="row"><button id="mCopy">Sao chép</button><button id="mDup">Nhân đôi</button><button id="mDel">Xóa các bảng</button></div>
      <div class="hint"><b>Shift + bấm</b> để thêm hoặc bớt một bảng, <b>Shift + kéo</b> trên nền để quét khung chọn, <b>Ctrl/Cmd + A</b> chọn tất cả. Kéo một bảng trong nhóm để dời cả nhóm; phím mũi tên dời một bước lưới (Shift: 50). <b>Ctrl/Cmd + C, V, D</b> sao chép, dán, nhân đôi. Các nút căn lề nằm trên thanh công cụ.</div>`;
    $('mTagBtn').onclick = () => { const v = $('mTag').value.trim(); emut(() => { for (const id of eSel.ids) { const q = tbl(id); if (v) q.tag = v; else delete q.tag; } }, true); say(v ? 'Đã gán nhóm ' + v + '. Khung nhóm hiện trong editor; muốn archify vẽ khung thì dùng "Xuất JSON lưới".' : 'Đã bỏ nhóm'); };
    $('mCopy').onclick = erdCopy; $('mDup').onclick = () => { erdCopy(); erdPaste(); }; $('mDel').onclick = delSelErd;
  } else if (eSel?.kind === 'table') {
    const t = tbl(eSel.id); if (!t) { eSel = null; return erdPanel(); }
    p.innerHTML = `<h3>Bảng ${esc(t.label)}</h3>
      <label>Tên bảng</label><input data-t="label" value="${esc(t.label)}">
      <label>Nguồn của bảng (hiện dưới tiêu đề, tối đa 3 dòng; bọc **như vậy** để in đậm)</label><textarea data-t="sublabel" style="min-height:54px">${esc(t.sublabel || '')}</textarea>
      <label>Nhóm (ví dụ DIM, FACT, BRIDGE; cùng nhóm cùng màu)</label><input data-t="tag" value="${esc(t.tag || '')}">
      <label>Chiều rộng</label><input data-t="width" type="number" min="120" step="10" value="${tw(t)}">
      <h3 style="margin-top:14px">Cột (${t.attributes.length})</h3>
      ${t.attributes.map((a, i) => { const ks = keysOf(a).join(','); return `<div style="border:1px solid var(--line);border-radius:8px;padding:6px;margin-bottom:6px">
        <div style="display:flex;gap:4px"><input data-ci="${i}" data-f="name" value="${esc(a.name)}" placeholder="tên cột" style="flex:1.1"><input data-ci="${i}" data-f="type" value="${esc(a.type || '')}" placeholder="kiểu dữ liệu" style="flex:1"></div>
        <input data-ci="${i}" data-f="description" value="${esc(a.description || '')}" placeholder="ghi chú cột (hiện khi rê chuột)" style="margin-top:4px">
        <textarea data-ci="${i}" data-f="details" rows="2" placeholder="chi tiết (hiện thẻ khi rê chuột), mỗi dòng một mục: Nhãn: giá trị" style="margin-top:4px;min-height:44px">${esc((a.details || []).map((d) => d.label + ': ' + d.value).join('\n'))}</textarea>
        <select data-ci="${i}" data-f="style" style="margin-top:4px">${[['', 'Cột bình thường'], ['muted', 'Mờ (cột không dùng)'], ['manual', 'Chữ tự gõ, không nối (chữ đỏ, biểu tượng bút)']].map(([v, l]) => `<option value="${v}"${(a.style || '') === v ? ' selected' : ''}>${l}</option>`).join('')}</select>
        <div style="display:flex;gap:4px;margin-top:4px"><select data-ci="${i}" data-f="key" style="flex:1">${KEY_OPTS.map(([v, l]) => `<option value="${v}"${ks === v ? ' selected' : ''}>${l}</option>`).join('')}</select>
        <button data-act="up" data-ci="${i}" title="Lên">↑</button><button data-act="down" data-ci="${i}" title="Xuống">↓</button><button data-act="del" data-ci="${i}" title="Xóa cột">✕</button></div>
        ${ks.includes('fk') ? `<select data-ci="${i}" data-f="references" style="margin-top:4px">${refOptions(a.references)}</select>` : ''}</div>`; }).join('')}
      <label>Khi bấm bảng này thì mở tab (quy trình khác)</label><div class="row"><select id="pLink" style="flex:1">${linkOptions(E.links?.[t.id])}</select><button id="pGo" title="Đi tới tab đã chọn"${E.links?.[t.id] ? '' : ' disabled'}>Đi tới</button></div>
      ${t.tag ? `<div class="row"><button id="pSelTag">Chọn cả nhóm ${esc(t.tag)}</button></div>` : ''}
      ${usedBy(t.id)}
      <div class="row"><button id="pAddCol">＋ Thêm cột</button><button id="pDelT">Xóa bảng</button></div>${hint}`;
    p.querySelectorAll('[data-step]').forEach((a) => a.addEventListener('click', (ev) => { ev.preventDefault(); gotoStep(a.dataset.step); }));
    p.querySelectorAll('[data-t]').forEach((el) => el.addEventListener('change', () => {
      const f = el.dataset.t; let v = el.value;
      if (f === 'label' && !v.trim()) { erdPanel(); return; }
      if (f === 'width') { v = Math.max(120, Math.round(+v || DEF_W)); }
      emut(() => { const q = tbl(t.id); if (v === '' || (f === 'width' && v === DEF_W)) delete q[f]; else q[f] = v; }, true);
    }));
    p.querySelectorAll('[data-f]').forEach((el) => el.addEventListener('change', () => {
      const i = +el.dataset.ci, f = el.dataset.f, v = el.value, a0 = tbl(t.id).attributes[i];
      if (f === 'name' && !v.trim()) { erdPanel(); return; }
      emut(() => {
        const q = tbl(t.id), a = q.attributes[i];
        if (f === 'name') { const old = a.name; for (const o of E.entities) for (const b of o.attributes) if (b.references === q.id + '.' + old) b.references = q.id + '.' + v; a.name = v; }
        else if (f === 'key') { setKeys(a, v ? v.split(',') : []); if (keysOf(a).includes('fk') && !a.references) { /* the select appears; the user picks a target */ } }
        else if (f === 'references') { if (v) a.references = v; else delete a.references; if (v) { const [tid] = v.split('.'); if (!E.relationships.some((r) => r.from === q.id && r.to === tid) && tid !== q.id) E.relationships.push({ from: q.id, to: tid, fromCardinality: 'many', toCardinality: 'one' }); } }
        else if (f === 'details') {
          const list = v.split('\n').map((l) => { const k = l.indexOf(':'); return k > 0 ? { label: l.slice(0, k).trim(), value: l.slice(k + 1).trim() } : null; }).filter((d) => d && d.label && d.value).slice(0, 6);
          if (list.length) a.details = list; else delete a.details;
        }
        else if (v === '') delete a[f]; else a[f] = v;
      }, true);
    }));
    p.querySelectorAll('[data-act]').forEach((el) => el.addEventListener('click', () => {
      const i = +el.dataset.ci, act = el.dataset.act;
      emut(() => {
        const q = tbl(t.id), arr = q.attributes;
        if (act === 'del') { const [g] = arr.splice(i, 1); removeColumnRefs(q.id, g.name); }
        else { const j = act === 'up' ? i - 1 : i + 1; if (j >= 0 && j < arr.length) [arr[i], arr[j]] = [arr[j], arr[i]]; }
      }, true);
    }));
    $('pLink').onchange = () => { const v = $('pLink').value, id = t.id; emut(() => { E.links ||= {}; if (v) E.links[id] = v; else delete E.links[id]; if (!Object.keys(E.links).length) delete E.links; }); };
    $('pGo').onclick = () => gotoSheetByTitle(E.links?.[t.id]);
    if (t.tag) $('pSelTag').onclick = () => { selectIds(E.entities.filter((q) => q.tag === t.tag).map((q) => q.id)); refreshSel(); };
    $('pAddCol').onclick = () => addCol(t.id); $('pDelT').onclick = () => delTable(t.id);
  } else if (eSel?.kind === 'rel') {
    const r = E.relationships[eSel.index]; if (!r) { eSel = null; return erdPanel(); }
    const A = tbl(r.from), B = tbl(r.to);
    const sel = (f, cur) => `<select data-r="${f}">${CARD.map(([v, l]) => `<option value="${v}"${cur === v ? ' selected' : ''}>${l}</option>`).join('')}</select>`;
    p.innerHTML = `<h3>Quan hệ ${esc(A?.label)} → ${esc(B?.label)}</h3>
      <label>Phía ${esc(A?.label)}</label>${sel('fromCardinality', r.fromCardinality)}
      <label><input type="checkbox" data-r="fromOptional"${r.fromOptional ? ' checked' : ''} style="width:auto"> không bắt buộc (hình tròn)</label>
      <label>Phía ${esc(B?.label)}</label>${sel('toCardinality', r.toCardinality)}
      <label><input type="checkbox" data-r="toOptional"${r.toOptional ? ' checked' : ''} style="width:auto"> không bắt buộc (hình tròn)</label>
      <label>Nhãn</label><input data-r="label" value="${esc(r.label || '')}">
      <label>Màu đường nối (cùng màu với vạch ở dòng cột)</label><select data-r="hue">${[['', 'Theo kiểu nét'], ['database', 'Tím'], ['frontend', 'Xanh nhạt'], ['backend', 'Xanh dương'], ['cloud', 'Xanh lá'], ['messagebus', 'Cam'], ['security', 'Vàng']].map(([v, l]) => `<option value="${v}"${(r.hue || '') === v ? ' selected' : ''}>${l}</option>`).join('')}</select>
      <label>Kiểu nét</label><select data-r="variant">${[['', 'Liền'], ['dashed', 'Đứt nét'], ['emphasis', 'Nhấn mạnh'], ['security', 'Cảnh báo']].map(([v, l]) => `<option value="${v}"${(r.variant || '') === v ? ' selected' : ''}>${l}</option>`).join('')}</select>
      <div class="row"><button id="rRev">Đảo chiều</button>${r.via ? '<button id="rVia">Tự chọn đường nối</button>' : ''}<button id="rDel">Xóa quan hệ</button></div>
      <div class="hint">Khi chọn quan hệ: kéo <b>vòng tròn</b> ở hai đầu sang một dòng cột khác để đổi cột nối (đầu khóa ngoại chỉ đổi trong cùng bảng); kéo <b>ô vuông</b> giữa một đoạn đường để dời đoạn đó sang bên.</div>${hint}`;
    if (r.via) $('rVia').onclick = () => emut(() => { delete E.relationships[eSel.index].via; }, true);
    p.querySelectorAll('[data-r]').forEach((el) => el.addEventListener('change', () => {
      const f = el.dataset.r, v = el.type === 'checkbox' ? el.checked : el.value;
      emut(() => { const q = E.relationships[eSel.index]; if (v === '' || v === false) delete q[f]; else q[f] = v; }, true);
    }));
    $('rRev').onclick = () => emut(() => { const q = E.relationships[eSel.index];[q.from, q.to] = [q.to, q.from];[q.fromCardinality, q.toCardinality] = [q.toCardinality, q.fromCardinality];[q.fromOptional, q.toOptional] = [q.toOptional, q.fromOptional]; for (const k of ['fromOptional', 'toOptional']) if (!q[k]) delete q[k]; }, true);
    $('rDel').onclick = delSelErd;
  } else {
    const bad = erdIssues();
    p.innerHTML = `<h3>${esc(E.meta?.title || 'Sơ đồ CSDL')}</h3>
      <label>Tiêu đề sơ đồ</label><input id="eTitle" value="${esc(E.meta?.title || '')}">
      <div class="hint">${E.entities.length} bảng, ${E.entities.reduce((n, t) => n + t.attributes.length, 0)} cột, ${E.relationships.length} quan hệ.</div>
      ${bad.length ? `<div class="hint err"><b>Cần sửa trước khi xuất:</b><br>${bad.slice(0, 8).map(esc).join('<br>')}</div>` : '<div class="hint">Không có lỗi: có thể xuất JSON.</div>'}${hint}`;
    $('eTitle').onchange = (ev) => emut(() => { E.meta.title = ev.target.value || 'Sơ đồ CSDL'; });
  }
}

// ---------- tabs / toolbar ----------
function setTab(t) {
  tab = t;
  for (const [id, name] of [['tFlow', 'flow'], ['tErd', 'erd'], ['tFree', 'free']]) $(id).classList.toggle('on', t === name);
  $('barFlow').style.display = t === 'flow' ? 'contents' : 'none'; $('barErd').style.display = t === 'erd' ? 'contents' : 'none'; $('barFree').style.display = t === 'free' ? 'contents' : 'none';
  $('pv').hidden = t !== 'flow'; $('erdStage').hidden = t !== 'erd'; $('freeStage').hidden = t !== 'free';
  document.querySelector('.descbox')?.remove(); $('msg').textContent = '';
  $('bPage').textContent = t === 'erd' ? 'Xuất SVG' : t === 'free' ? 'Xuất SVG' : 'Xuất HTML archify';
  $('bCombo').disabled = t === 'free';
  if (t === 'erd') { erdDraw(); erdShowMode(erdMode === 'archify'); erdPanel(); erdButtons(); if (!erdFitted) { erdFitted = true; erdFit(); } }
  else if (t === 'free') { freePages(); freeDraw(); freePanel(); if (!fFitted) { fFitted = true; if (F.shapes.length) freeFit(); } }
  else { panel(); buttons(); }
}
let fFitted = false;
let erdFitted = false;
$('tFlow').onclick = () => setTab('flow'); $('tErd').onclick = () => setTab('erd'); $('tFree').onclick = () => setTab('free');
$('bTbl').onclick = addTable; $('bAddCol').onclick = () => addCol(); $('bDelE').onclick = delSelErd;
$('bJsonGrid').onclick = erdExportGrid; $('cAnchor').onchange = $('cText').onchange = () => erdDraw(true);
$('cSnap').onchange = $('sSnap').onchange = () => { if (erdMode === 'fallback') legacyDraw(); };
document.querySelectorAll('.al').forEach((b) => { b.onclick = () => erdAlign(b.dataset.al); }); $('bFit').onclick = erdFit; $('bArr').onclick = autoArrange;
window.addEventListener('resize', () => { if (tab === 'erd') erdDraw(); });
window.__erd = { get E() { return E; }, out: erdOut, outGrid: erdOutGrid, issues: erdIssues, linkFK, emut, setTab, load: erdLoad };
if ($('seedErd').dataset.tab === 'erd') setTab('erd');
