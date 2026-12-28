// A flow as a table of steps, and a table of steps as a flow: the data grid under the drawing, the Excel and Word files,
// the matrix of responsibilities, the time each department needs. d is always the flow document of the editor.
import { fmtNum, plain } from './text.mjs';
import { linksOf, setLinks } from './links.mjs';

export const STEP_KINDS = [['step', 'Bước'], ['decision', 'Quyết định'], ['terminator', 'Bắt đầu, kết thúc'], ['subprocess', 'Quy trình con']];
const NUMBERED = /^\s*(\d+(?:\.\d+)*[A-Za-z]?)[.)]\s+/;   // "3. Lập lệnh chi": the number the editor writes in front of a name
export const bareLabel = (t) => String(t ?? '').replace(NUMBERED, '').trim();
const laneNo = (d, id) => (d.lanes || []).findIndex((l) => l.id === id), laneName = (d, id) => (d.lanes || []).find((l) => l.id === id)?.label || '';
export const inOrder = (d) => [...(d.steps || [])].sort((a, b) => (a.row || 0) - (b.row || 0) || laneNo(d, a.lane) - laneNo(d, b.lane));
export function stepCodes(d) {   // {step id: its number}: the one in its name when every step has its own, otherwise its place in the table
  const all = inOrder(d), own = all.map((s) => NUMBERED.exec(s.label || '')?.[1]), good = all.length > 0 && own.every(Boolean) && new Set(own).size === own.length;
  return Object.fromEntries(all.map((s, i) => [s.id, good ? own[i] : String(i + 1)]));
}
export const lanesOf = (d, s) => { const i = laneNo(d, s.lane), from = i + (s.offset || 0), to = from + (s.span || 1); return (d.lanes || []).filter((_, k) => Math.min(k + 1, to) - Math.max(k, from) > .4); };   // every department the box covers

// ---------- the column "next step" ----------
export function nextText(d, id, codes = stepCodes(d)) { return (d.edges || []).filter((e) => e.from === id && codes[e.to]).map((e) => (e.label ? e.label + ': ' : '') + codes[e.to]).join('; '); }
/* "4" | "Đúng: 4; Sai: 2" | "4 (Đúng), 2 (Sai)" | "Đúng → bước 4" as [{label, code}]; what cannot be read comes back as {bad} */
export function readNext(text) {
  const t = String(text ?? '').trim(); if (!t || /^(kết thúc|hết|end|không|stop|-+|x|\.)$/i.test(t)) return [];
  const parts = t.split(/[;\n]+/).flatMap((p) => (/:|→|->|=>|\(/.test(p) && !/^\s*[\d\s,]+$/.test(p) ? p.split(/,(?=[^,]*(?::|→|->|=>|\())/) : p.split(/[,+&]|\bvà\b|\bhoặc\b/i))).map((p) => p.trim()).filter(Boolean);
  return parts.map((p) => {
    let m = /^(.*?)\s*(?::|→|->|=>|>)\s*(?:(?:sang|đến|về|chuyển|quay lại)\s+)*(?:bước\s*)?(?:số\s*)?([A-Za-z]{0,3}\d+(?:[.,]\d+)*[A-Za-z]?)\.?$/i.exec(p); if (m) return { label: m[1].trim(), code: m[2] };
    m = /^(?:(?:sang|đến|về|chuyển|quay lại)\s+)*(?:bước\s*)?(?:số\s*)?([A-Za-z]{0,3}\d+(?:[.,]\d+)*[A-Za-z]?)\.?\s*(?:[(\[]\s*(.*?)\s*[)\]])?$/i.exec(p); return m ? { label: m[2] || '', code: m[1] } : { bad: p };
  });
}
const sameCode = (a, b) => plain(a).replace(',', '.').replace(/^0+(?=\d)/, '') === plain(b).replace(',', '.').replace(/^0+(?=\d)/, '');

// ---------- changes shared by the canvas and the table ----------
export const newStepId = (d) => { let n = 1 + Math.max(0, ...(d.steps || []).map((s) => +/^s(\d+)$/.exec(s.id)?.[1] || 0), ...Object.keys(d.links || {}).map((k) => +/^s(\d+)$/.exec(k)?.[1] || 0)); while (d.steps.some((s) => s.id === 's' + n)) n++; return 's' + n; };
export function removeSteps(d, ids) {   // together with everything that names them
  const gone = new Set(ids), left = d.steps.filter((s) => !gone.has(s.id)), of = (id) => d.steps.find((s) => s.id === id);
  for (const c of d.layout?.columns || []) if (c.spans) {   // a merged cell whose first or last step goes shrinks to the next step inside it
    c.spans = c.spans.map((q) => {
      const a = of(q.from), b = of(q.to); if (!a || !b) return null; if (!gone.has(q.from) && !gone.has(q.to)) return q;
      const inside = left.filter((s) => s.row >= a.row && s.row <= b.row).sort((x, y) => x.row - y.row); if (!inside.length) return null;
      const first = gone.has(q.from) ? inside[0] : a, last = gone.has(q.to) ? inside[inside.length - 1] : b;
      if (first.row === last.row) { first.cells = { ...(first.cells || {}), [c.id]: q.text }; return null; } return { ...q, from: first.id, to: last.id };
    }).filter(Boolean); if (!c.spans.length) delete c.spans;
  }
  d.steps = left; d.edges = (d.edges || []).filter((e) => !gone.has(e.from) && !gone.has(e.to));
  for (const id of gone) { setLinks(d, id, undefined); if (d.raci) delete d.raci[id]; } if (d.raci && !Object.keys(d.raci).length) delete d.raci;
}
function addLane(d, label) { let n = d.lanes.length + 1; while (d.lanes.some((l) => l.id === 'l' + n)) n++; const l = { id: 'l' + n, label }; d.lanes.push(l); return l; }

// ---------- the grid ----------
/* Columns of the step table: k is 'label', 'lane', 'shape', 'description', 'c:<column id>' or 'next'. */
export function stepCols(d) {
  return [{ k: 'label', label: 'Tên bước', width: 190 }, { k: 'lane', label: 'Bộ phận', kind: 'list', open: true, width: 130, list: (d.lanes || []).map((l) => [l.id, l.label]) }, { k: 'shape', label: 'Loại', kind: 'list', width: 100, list: STEP_KINDS },
    { k: 'description', label: d.layout?.descriptionTitle || 'Mô tả', width: 300 }, ...(d.layout?.columns || []).map((c) => ({ k: 'c:' + c.id, label: c.title, width: 120 })), { k: 'next', label: 'Bước tiếp theo', width: 150 }];
}
const spanCell = (d, col, id) => { const s = d.steps.find((q) => q.id === id); for (const q of (d.layout?.columns || []).find((c) => c.id === col)?.spans || []) { const a = d.steps.find((x) => x.id === q.from), b = d.steps.find((x) => x.id === q.to); if (a && b && s.row >= a.row && s.row <= b.row) return q; } return null; };
function cellText(d, s, k, codes) { return k === 'label' ? s.label || '' : k === 'lane' ? s.lane : k === 'shape' ? s.shape || 'step' : k === 'next' ? nextText(d, s.id, codes) : k.startsWith('c:') ? s.cells?.[k.slice(2)] ?? spanCell(d, k.slice(2), s.id)?.text ?? '' : s[k] || ''; }
export function stepRows(d) { const codes = stepCodes(d), cols = stepCols(d); return inOrder(d).map((s) => ({ k: s.id, v: cols.map((c) => cellText(d, s, c.k, codes)) })); }
/* Rows as the grid hands them back, k missing on new ones. Changes d, or throws what is wrong in words for the user. */
export function setStepRows(d, rows) {
  const cols = stepCols(d), codes = stepCodes(d), counted = inOrder(d).every((s, i) => NUMBERED.exec(s.label || '')?.[1] === String(i + 1)), was = new Map(inOrder(d).map((s) => [s.id, { s, v: cols.map((c) => cellText(d, s, c.k, codes)), row: s.row }])), kept = new Set(rows.map((r) => r.k).filter((k) => was.has(k)));
  removeSteps(d, [...was.keys()].filter((id) => !kept.has(id))); if (!rows.length) throw new Error('Lưu đồ cần ít nhất một bước.');
  const out = []; let prev = null;
  for (const r of rows) {
    let s = r.k && d.steps.find((q) => q.id === r.k); const old = s ? was.get(r.k).v : null; if (!s) { s = { id: newStepId(d), lane: prev?.lane || d.lanes[0].id, row: 0, shape: 'step', type: 'backend', label: '' }; d.steps.push(s); }
    cols.forEach((c, i) => {
      const v = String(r.v[i] ?? '').trim(); if ((old && v === old[i]) || c.k === 'next') return;
      if (c.k === 'label') s.label = v || (old ? 'Bước' : ''); else if (c.k === 'description') { if (v) s.description = v; else delete s.description; }
      else if (c.k === 'lane') { if (!v) { if (old) s.lane = old[i]; return; } const l = d.lanes.find((q) => q.id === v) || d.lanes.find((q) => plain(q.label).trim() === plain(v)) || addLane(d, v); if (l.id !== s.lane) { s.lane = l.id; const free = d.lanes.length - laneNo(d, l.id); if ((s.span || 1) + (s.offset || 0) > free) { delete s.span; delete s.offset; } } }
      else if (c.k === 'shape') { const was0 = s.shape; s.shape = STEP_KINDS.some((q) => q[0] === v) ? v : 'step'; if (s.shape === 'decision' && s.type === 'backend') s.type = 'security'; else if (was0 === 'decision' && s.type === 'security') s.type = 'backend'; }
      else { const id = c.k.slice(2), merged = old && s.cells?.[id] === undefined ? spanCell(d, id, s.id) : null; if (merged) { if (v) merged.text = v; else { const col = d.layout.columns.find((q) => q.id === id); col.spans = col.spans.filter((q) => q !== merged); if (!col.spans.length) delete col.spans; } } else { s.cells = { ...(s.cells || {}) }; if (v) s.cells[id] = v; else delete s.cells[id]; if (!Object.keys(s.cells).length) delete s.cells; } }
    });
    if (!s.label) s.label = 'Bước mới'; out.push(s); prev = s;
  }
  if (d.lanes.length > 12) throw new Error('Một lưu đồ có tối đa 12 bộ phận.');
  // rows of the drawing follow the rows of the table; steps that stood side by side stay so while they are neighbours here
  let n = 0; out.forEach((s, i) => { const p = out[i - 1], a = p && was.get(p.id), b = was.get(s.id); if (!(a && b && a.row === b.row && p.lane !== s.lane)) n++; s._ = n; }); for (const s of out) { s.row = s._; delete s._; }
  if (counted && (rows.length !== was.size || out.some((s, i) => NUMBERED.exec(s.label)?.[1] !== String(i + 1)))) out.forEach((s, i) => { s.label = i + 1 + '. ' + (bareLabel(s.label) || 'Bước'); });   // steps numbered 1, 2, 3 stay numbered after one is added, moved or removed
  // arrows: a cell nobody touched keeps its arrows as they are
  const now = stepCodes(d), nextAt = cols.length - 1, find = (code) => out.find((s) => sameCode(now[s.id], code)) || [...was].find(([id]) => kept.has(id) && sameCode(codes[id], code))?.[1].s;
  rows.forEach((r, i) => { const s = out[i], old = was.get(r.k)?.v[nextAt], v = String(r.v[nextAt] ?? '').trim(); if (old !== undefined ? v === old : !v) return; setNext(d, s, v, find, i + 1); });
  d.steps = out; return d;
}
function setNext(d, s, text, find, line) {
  const list = readNext(text).map((q) => { if (q.bad !== undefined) throw new Error('Dòng ' + line + ': chưa hiểu "' + q.bad + '" ở cột Bước tiếp theo. Ghi số bước, ví dụ 4, hoặc Đúng: 4; Sai: 2.'); const to = find(q.code); if (!to) throw new Error('Dòng ' + line + ': không có bước số ' + q.code + '.'); if (to.id === s.id) throw new Error('Dòng ' + line + ': bước không thể nối tới chính nó.'); return { ...q, to }; });
  const had = d.edges.filter((e) => e.from === s.id), next = [];
  for (const q of list) { if (next.some((e) => e.to === q.to.id)) continue; const e = had.find((x) => x.to === q.to.id) || { from: s.id, to: q.to.id, ...((q.to.row || 0) < (s.row || 0) ? { variant: 'dashed' } : {}) }; if (q.label) e.label = q.label; else delete e.label; next.push(e); }
  d.edges = [...d.edges.filter((e) => e.from !== s.id), ...next];
}

// ---------- a table from Excel ----------
const FIELDS = {   // headings people use, without accents; the first group that fits wins
  no: [/^(stt|so tt|tt|so thu tu|no\.?|#|ma so buoc|ma buoc|so buoc|buoc so)$/, /^(so|buoc|step|id)$/],
  label: [/^(ten buoc|ten cong viec|cong viec|cac buoc|buoc thuc hien|buoc cong viec|hoat dong|step name|task|activity)$/, /(ten buoc|cong viec|hoat dong|buoc thuc hien|task|activity)/, /^(noi dung( thuc hien| cong viec)?|buoc|ten|step)$/, /noi dung/],
  lane: [/^(bo phan|phong ban|bo phan thuc hien|nguoi thuc hien|don vi thuc hien|trach nhiem|vai tro|chuc danh|role|owner|department)/, /(bo phan|phong ban|nguoi thuc hien|don vi thuc hien|trach nhiem|phu trach|vai tro|role|responsible)/, /^thuc hien$/],
  shape: [/^(loai|loai buoc|kieu|hinh|type|shape)$/],
  next: [/(tiep theo|buoc sau|buoc ke tiep|chuyen (den|sang)|next)/],
  description: [/^(mo ta|dien giai|mo ta chi tiet|huong dan|cach thuc hien|noi dung chi tiet|chi tiet|description|details?)/, /(mo ta|dien giai|huong dan|cach thuc hien|chi tiet|yeu cau)/, /^noi dung/],
};
export const TABLE_FIELDS = [['', 'Bỏ qua'], ['no', 'Số bước'], ['label', 'Tên bước'], ['lane', 'Bộ phận thực hiện'], ['shape', 'Loại bước'], ['description', 'Mô tả'], ['next', 'Bước tiếp theo'], ['extra', 'Cột phụ']];
const headText = (v) => plain(v).replace(/[*:()"]/g, ' ').replace(/\s+/g, ' ').trim();
function guess(heads) {   // the field of every column
  const use = heads.map(() => ''), t = heads.map(headText); for (let level = 0; level < 4; level++) for (const [f, sets] of Object.entries(FIELDS)) { if (!sets[level] || use.includes(f)) continue; const i = t.findIndex((h, k) => h && !use[k] && sets[level].test(h)); if (i >= 0) use[i] = f; } return use;
}
/* rows: text as copied from a spreadsheet. Returns {head: index of the heading row or -1, heads, use: [field], rows: [{n: line in the sheet, v}]} */
export function readStepTable(rows) {
  const all = rows.map((v, i) => ({ n: i + 1, v: v.map((c) => String(c ?? '').trim()) })), wide = Math.max(0, ...all.map((r) => r.v.length)); for (const r of all) while (r.v.length < wide) r.v.push('');
  let head = -1, best = 1.5; all.slice(0, 25).forEach((r, i) => { const u = guess(r.v), score = u.filter(Boolean).length + (u.includes('label') ? .5 : 0) - r.v.filter((c) => c.length > 60).length; if (score > best) { best = score; head = i; } });
  const body = all.slice(head + 1).filter((r) => r.v.some(Boolean)), keep = Array.from({ length: wide }, (_, c) => c).filter((c) => (head >= 0 && all[head].v[c]) || body.some((r) => r.v[c]));
  const heads = keep.map((c) => (head >= 0 ? all[head].v[c] : '')), out = body.map((r) => ({ n: r.n, v: keep.map((c) => r.v[c]) })); let use = guess(heads);
  const col = (c) => out.map((r) => r.v[c]).filter(Boolean), mostly = (c, f) => { const l = col(c); return l.length > 0 && l.filter(f).length > l.length * .7; }, avg = (c) => { const l = col(c); return l.length ? l.reduce((n, v) => n + v.length, 0) / l.length : 0; }, isNo = (v) => /^\d{1,3}([.,]\d+)*[a-z]?[.)]?$/i.test(v);
  use = use.map((f, c) => (f === 'label' && mostly(c, isNo) ? 'no' : f));   // a column headed "Bước" that only holds numbers
  if (!use.includes('no')) { const c = use.findIndex((f, k) => !f && mostly(k, isNo) && k < 2); if (c >= 0) use[c] = 'no'; }
  if (!use.includes('label')) { const free = use.map((f, k) => k).filter((k) => !use[k] || use[k] === 'description').filter((k) => avg(k) > 2 && !mostly(k, isNo)); const pick = head < 0 ? free[0] : free.sort((x, y) => (use[x] ? 1 : 0) - (use[y] ? 1 : 0) || x - y)[0]; if (pick !== undefined) use[pick] = 'label'; }
  if (head < 0) { const l = use.indexOf('label'), free = use.map((_, k) => k).filter((k) => !use[k]); const few = free.filter((k) => { const v = col(k); return v.length > 1 && new Set(v.map(plain)).size <= Math.max(2, v.length * .6) && avg(k) < 40; }); if (few.length) use[few[0]] = 'lane'; const long = free.filter((k) => !use[k]).sort((x, y) => avg(y) - avg(x))[0]; if (long !== undefined && l >= 0 && avg(long) > 15) use[long] = 'description'; }
  return { head, heads, use: use.map((f, c) => f || (heads[c] || col(c).length ? 'extra' : '')), rows: out };
}
const KIND_WORDS = [['decision', /(quyet dinh|dieu kien|re nhanh|kiem tra|phe duyet|decision|thoi)/], ['terminator', /(bat dau|ket thuc|start|end)/], ['subprocess', /(quy trinh con|con|sub)/]];
/* Turns what readStepTable found into a flow. o: {title, use: chosen fields, like: a flow whose look and departments are kept}. Returns {data, notes: [{line, text}]}; throws when nothing can be made of it. */
/* archify calls an ordinary green step "Bước của hệ thống"; here the work is done by people, so the legend says "Bước thực hiện" unless the document names it itself. */
export function peopleLegend(doc) {
  const m = doc.meta || {}; if ((m.locale || 'vi') !== 'vi' || m.legend?.entries?.backend?.label) return doc;
  return { ...doc, meta: { ...m, legend: { ...m.legend, entries: { ...m.legend?.entries, backend: { ...m.legend?.entries?.backend, label: 'Bước thực hiện' } } } } };
}
export function flowFromTable(t, o = {}) {
  const use = o.use || t.use, at = (f) => use.indexOf(f), notes = [], note = (line, text) => notes.push({ line, text }), get = (r, f) => (at(f) < 0 ? '' : r.v[at(f)]); if (at('label') < 0) throw new Error('Chưa chọn cột nào là Tên bước.');
  const rows = [], several = use.filter((f) => f && f !== 'extra').length > 1 && t.rows.length > 2;
  for (const r of t.rows) {
    const said = [...new Set(r.v.filter(Boolean))]; if (several && said.length === 1) { note(r.n, 'chỉ có một nội dung "' + said[0].slice(0, 40) + '", coi là dòng tiêu đề nhóm và bỏ qua'); continue; }
    if (!get(r, 'label') && !get(r, 'description')) { if (said.length) note(r.n, 'không có tên bước, đã bỏ qua'); continue; } rows.push(r);
  }
  if (!rows.length) throw new Error('Không có dòng nào đọc được thành bước.');
  const like = o.like, d = { meta: { ...(like?.meta || {}), title: o.title || like?.meta?.title || 'Quy trình mới' }, lanes: (like?.lanes || []).map((l) => ({ ...l })), layout: { ...(like?.layout || {}) }, steps: [], edges: [] }; delete d.meta.output; delete d.meta.views;
  const extra = use.map((f, i) => (f === 'extra' ? i : -1)).filter((i) => i >= 0), cols = extra.slice(0, 2), rest = extra.slice(2); d.layout.columns = cols.map((i, k) => ({ id: 'c' + (k + 1), title: t.heads[i] || 'Cột ' + (k + 1) })); if (!cols.length) delete d.layout.columns; if (rest.length) note(0, 'Lưu đồ có tối đa hai cột phụ. Cột ' + rest.map((i) => '"' + (t.heads[i] || i + 1) + '"').join(', ') + ' được ghép vào mô tả');
  // departments: a cell with several names covers neighbouring lanes when every name is a department on its own
  const names = rows.map((r) => get(r, 'lane').replace(/\s+/g, ' ')), whole = new Set([...d.lanes.map((l) => plain(l.label)), ...names.filter((n) => n && !/[,;+&/]| và /.test(n)).map(plain)]), split = (n) => { const p = n.split(/\s*[,;+&/]\s*|\s+và\s+/i).filter(Boolean); return p.length > 1 && p.every((x) => whole.has(plain(x))) ? p : [n]; }, lane = (n) => d.lanes.find((l) => plain(l.label) === plain(n)) || addLane(d, n);
  let last = ''; const who = names.map((n, i) => { if (!n) { if (!last) note(rows[i].n, 'chưa ghi bộ phận thực hiện'); return last ? [last] : ['Chưa rõ bộ phận']; } const p = split(n); last = p[0]; return p; }); for (const p of who) for (const n of p) lane(n);
  if (d.lanes.length > 12) throw new Error('Bảng có ' + d.lanes.length + ' bộ phận, một lưu đồ có tối đa 12. Kiểm tra lại cột Bộ phận thực hiện.'); if (d.lanes.length < 2) { addLane(d, 'Bộ phận khác'); note(0, 'Lưu đồ cần ít nhất hai làn, đã thêm làn "Bộ phận khác"'); }
  const code = rows.map((r, i) => (get(r, 'no') || NUMBERED.exec(get(r, 'label'))?.[1] || String(i + 1)).replace(/[.)]$/, '')), twice = code.filter((c, i) => code.findIndex((x) => sameCode(x, c)) !== i); if (twice.length) note(0, 'Số bước bị trùng: ' + [...new Set(twice)].join(', ')); const hasNext = at('next') >= 0 && rows.some((r) => get(r, 'next'));
  rows.forEach((r, i) => {
    const raw = get(r, 'label') || get(r, 'description').slice(0, 60), text = bareLabel(raw), kind = plain(get(r, 'shape')), listed = STEP_KINDS.find((q) => plain(q[1]) === kind || q[0] === kind)?.[0], branches = readNext(get(r, 'next')).filter((q) => q.label).length;
    const shape = listed || (kind && KIND_WORDS.find((q) => q[1].test(kind))?.[0]) || (branches > 1 || /\?\s*$/.test(raw) ? 'decision' : i === 0 || i === rows.length - 1 ? 'terminator' : 'step'), p = who[i].map((n) => laneNo(d, lane(n).id)).sort((a, b) => a - b), near = p.every((v, k) => !k || v === p[k - 1] + 1);
    const s = { id: 's' + (i + 1), lane: d.lanes[near ? p[0] : laneNo(d, lane(who[i][0]).id)].id, row: i + 1, shape, type: shape === 'decision' ? 'security' : 'backend', label: (/^\d/.test(code[i]) ? code[i] : i + 1) + '. ' + text }; if (near && p.length > 1) s.span = p.length;
    const desc = [get(r, 'label') ? get(r, 'description') : '', ...rest.filter((c) => r.v[c]).map((c) => (t.heads[c] || 'Cột ' + (c + 1)) + ': ' + r.v[c]), !near ? 'Phối hợp: ' + who[i].slice(1).join(', ') : ''].filter(Boolean).join('\n'); if (desc) s.description = desc;
    const cells = Object.fromEntries(cols.map((c, k) => ['c' + (k + 1), r.v[c]]).filter((q) => q[1])); if (Object.keys(cells).length) s.cells = cells; d.steps.push(s);
  });
  rows.forEach((r, i) => {
    const s = d.steps[i], text = get(r, 'next'), next = d.steps[i + 1]; if (!text) { if (next && !(hasNext && s.shape === 'terminator' && i)) d.edges.push({ from: s.id, to: next.id }); return; }
    for (const q of readNext(text)) { const k = q.bad === undefined ? code.findIndex((c) => sameCode(c, q.code)) : -1; if (k < 0 || k === i) { note(r.n, q.bad !== undefined ? 'chưa hiểu "' + q.bad + '" ở cột Bước tiếp theo' : k === i ? 'bước ' + q.code + ' nối tới chính nó' : 'không có bước số ' + q.code); continue; } if (!d.edges.some((e) => e.from === s.id && e.to === d.steps[k].id)) d.edges.push({ from: s.id, to: d.steps[k].id, ...(q.label ? { label: q.label } : {}), ...(k < i ? { variant: 'dashed' } : {}) }); }
  });
  if (d.lanes.length > 8) note(0, 'Lưu đồ có ' + d.lanes.length + ' làn, nên tách thành nhiều quy trình để dễ đọc');
  return { data: d, notes };
}

// ---------- time ----------
const UNIT = [[/^(phut|min)/, 1 / 60], [/^(gio|tieng|h)/, 1], [/^(ngay|day)/, 8], [/^(tuan|week)/, 40], [/^(thang|month)/, 176]];   // a day of 8 hours, a week of 5 days, a month of 22
export function readHours(text) {   // working hours in "4 giờ", "1,5 ngày", "2 đến 3 ngày" (the longer one), "1 ngày 4 giờ", "Trong ngày"; null when there is no length of time in it
  const t = plain(text).replace(/\s+/g, ' ').trim(); if (!t) return null; if (/^(trong ngay|cung ngay|1 buoi sang va chieu)$/.test(t)) return 8; if (/^(ngay|ngay lap tuc|tuc thoi)$/.test(t)) return 0; if (/^(nua ngay|(1|mot) buoi)$/.test(t)) return 4;
  let sum = 0, seen = false; const re = /(\d+(?:[.,]\d+)?)(?:\s*(?:-|den|toi|~)\s*(\d+(?:[.,]\d+)?))?\s*(phut|minutes?|mins?|gio|tieng|hours?|h\b|ngay|days?|tuan|weeks?|thang|months?)/g;
  for (const m of t.matchAll(re)) { sum += parseFloat((m[2] || m[1]).replace(',', '.')) * UNIT.find((u) => u[0].test(m[3]))[1]; seen = true; } return seen ? sum : null;
}
export function hoursText(h) { if (h === null || h === undefined) return ''; if (h > 0 && h < 1) return fmtNum(Math.round(h * 60)) + ' phút'; const days = Math.floor(h / 8 + 1e-9), rest = Math.round((h - days * 8) * 60) / 60; return [days ? fmtNum(days) + ' ngày' : '', rest > .01 || !days ? (rest % 1 && rest < 1 ? Math.round(rest * 60) + ' phút' : fmtNum(rest, 1) + ' giờ') : ''].filter(Boolean).join(' '); }
export const timeColumn = (d) => (d.layout?.columns || []).find((c) => /(thoi gian|thoi luong|thoi han|duration|time)/.test(plain(c.title)))?.id;
export const formColumn = (d) => (d.layout?.columns || []).find((c) => /(bieu mau|ho so|chung tu|tai lieu|form)/.test(plain(c.title)))?.id;
function forward(d) {   // arrows without those that close a circle, so the longest way through can be measured
  const order = new Map(inOrder(d).map((s, i) => [s.id, i])); return (d.edges || []).filter((e) => order.has(e.from) && order.has(e.to) && order.get(e.from) < order.get(e.to));
}
export function flowStats(d) {   // {time: column id, lanes: [{id, label, steps, decisions, hours}], hours, unread: [step ids], handoffs, longest: {hours, ids}}
  const time = timeColumn(d), all = inOrder(d), h = {}, unread = []; for (const s of all) { const text = time ? cellText(d, s, 'c:' + time, {}) : '', v = readHours(text); h[s.id] = v || 0; if (time && v === null && text) unread.push(s.id); }
  const lanes = (d.lanes || []).map((l) => { const mine = all.filter((s) => lanesOf(d, s).some((q) => q.id === l.id)); return { id: l.id, label: l.label, steps: mine.length, decisions: mine.filter((s) => s.shape === 'decision').length, hours: mine.reduce((n, s) => n + h[s.id], 0) }; });
  const ways = forward(d), best = {}, from = {}; for (const s of all) { const came = ways.filter((e) => e.to === s.id).map((e) => e.from).sort((a, b) => best[b] - best[a])[0]; from[s.id] = came; best[s.id] = (came ? best[came] : 0) + h[s.id]; }
  let end = all.map((s) => s.id).sort((a, b) => best[b] - best[a])[0]; const ids = [], hours = end ? best[end] : 0; for (; end; end = from[end]) ids.unshift(end);
  const lane = (id) => all.find((s) => s.id === id)?.lane; return { time, lanes, hours: Object.values(h).reduce((a, b) => a + b, 0), unread, handoffs: (d.edges || []).filter((e) => lane(e.from) && lane(e.to) && lane(e.from) !== lane(e.to)).length, longest: { hours, ids } };
}

// ---------- who does what: R does it, A answers for it, C is asked, I is told ----------
export const RACI = [['', ''], ['R', 'R'], ['A', 'A'], ['C', 'C'], ['I', 'I'], ['A, R', 'A, R']];
export const raciOf = (d, s, lane) => d.raci?.[s.id]?.[lane] ?? (lanesOf(d, s).some((l) => l.id === lane) ? 'R' : '');
export const raciCols = (d) => [{ k: 'label', label: 'Bước', width: 230, kind: 'fixed' }, ...(d.lanes || []).map((l) => ({ k: l.id, label: l.label, kind: 'list', list: RACI, width: 90 }))];
export const raciRows = (d) => inOrder(d).map((s) => ({ k: s.id, v: [s.label, ...d.lanes.map((l) => raciOf(d, s, l.id))] }));
export function setRaciRows(d, rows) {
  const raci = {}; for (const r of rows) { const s = d.steps.find((q) => q.id === r.k); if (!s) continue; d.lanes.forEach((l, i) => { const v = String(r.v[i + 1] || '').trim(), own = lanesOf(d, s).some((q) => q.id === l.id) ? 'R' : ''; if (v !== own) (raci[s.id] ||= {})[l.id] = v; }); } if (Object.keys(raci).length) d.raci = raci; else delete d.raci; return d;
}

// ---------- tables for Excel, Word and the MCP server ----------
export function flowTables(d) {   // [{name, notes, cols: [{label, width, look}], rows}]
  const codes = stepCodes(d), all = inOrder(d), extra = d.layout?.columns || [], st = flowStats(d), title = d.meta?.title || 'Quy trình', links = (id) => linksOf(d.links?.[id]).map((q) => q.text || q.to || q.url).join(', '), linked = all.some((s) => links(s.id)), used = all.some((s) => s.tables?.length), sys = all.some((s) => s.system);
  const out = [{ name: 'Các bước', cols: [{ label: 'Số', width: 7, look: 'center' }, { label: 'Tên bước', width: 32 }, { label: 'Bộ phận', width: 20 }, { label: 'Loại', width: 14 }, { label: d.layout?.descriptionTitle || 'Mô tả', width: 60 }, ...extra.map((c) => ({ label: c.title, width: 20 })), { label: 'Bước tiếp theo', width: 22 }, ...(sys ? [{ label: 'Hệ thống hoặc chứng từ', width: 22 }] : []), ...(used ? [{ label: 'Bảng CSDL', width: 24 }] : []), ...(linked ? [{ label: 'Sơ đồ, tài liệu liên quan', width: 28 }] : [])],
    rows: all.map((s) => [codes[s.id], bareLabel(s.label), lanesOf(d, s).map((l) => l.label).join(', ') || laneName(d, s.lane), STEP_KINDS.find((q) => q[0] === (s.shape || 'step'))?.[1], s.description || '', ...extra.map((c) => cellText(d, s, 'c:' + c.id, codes)), nextText(d, s.id, codes), ...(sys ? [s.system || ''] : []), ...(used ? [(s.tables || []).join(', ')] : []), ...(linked ? [links(s.id)] : [])]) }];
  out.push({ name: 'Trách nhiệm', notes: ['R: thực hiện. A: chịu trách nhiệm, quyết định. C: được hỏi ý kiến. I: được thông báo.'], cols: [{ label: 'Số', width: 7, look: 'center' }, { label: 'Bước', width: 36 }, ...d.lanes.map((l) => ({ label: l.label, width: 16, look: 'center' }))], rows: all.map((s) => [codes[s.id], bareLabel(s.label), ...d.lanes.map((l) => raciOf(d, s, l.id))]) });
  out.push({ name: 'Theo bộ phận', portrait: true, notes: [st.time ? 'Thời gian tính theo ngày làm việc 8 giờ' + (st.unread.length ? '; chưa tính được bước ' + st.unread.map((id) => codes[id]).join(', ') : '') : 'Lưu đồ chưa có cột Thời gian'], cols: [{ label: 'Bộ phận', width: 30 }, { label: 'Số bước', width: 12 }, { label: 'Số bước quyết định', width: 14 }, { label: 'Thời gian (giờ)', width: 16 }, { label: 'Quy ra ngày làm việc', width: 22 }], rows: st.lanes.map((l) => [l.label, l.steps, l.decisions, Math.round(l.hours * 100) / 100, hoursText(l.hours)]) });
  const form = formColumn(d); if (form) { const m = new Map(); for (const s of all) for (const n of cellText(d, s, 'c:' + form, codes).split(/[,;\n]/).map((x) => x.trim()).filter(Boolean)) { const k = plain(n); if (!m.has(k)) m.set(k, [n, []]); m.get(k)[1].push(codes[s.id]); } if (m.size) out.push({ name: extra.find((c) => c.id === form).title, portrait: true, cols: [{ label: 'STT', width: 7, look: 'center' }, { label: 'Tên', width: 46 }, { label: 'Dùng ở bước', width: 18, look: 'center' }], rows: [...m.values()].map(([n, l], i) => [String(i + 1), n[0].toUpperCase() + n.slice(1), [...new Set(l)].join(', ')]) }); }
  return out.map((t) => ({ title: t.name === 'Các bước' ? title : t.name + ' - ' + title, ...t }));
}
