// Database tables as rows: the data grid under the drawing, the data dictionary for Excel and Word.
// d is the document of the table tab: entities [{id, label, sublabel, tag, attributes: [{name, type, key, references, nullable, default, description, details}]}], relationships.
import { plain } from './text.mjs';
import { linksOf } from './links.mjs';

export const keysIn = (a) => (a.key == null ? [] : Array.isArray(a.key) ? a.key : [a.key]);
export function putKeys(a, list) { const ks = ['pk', 'uk', 'fk'].filter((k) => list.includes(k)); if (!ks.length) delete a.key; else a.key = ks.length > 1 ? ks : ks[0]; if (!ks.includes('fk')) delete a.references; }
const KEYS = [['', ''], ['pk', 'PK'], ['fk', 'FK'], ['uk', 'UK'], ['pk,fk', 'PK, FK'], ['uk,fk', 'UK, FK']], ENDS = [['one', '1'], ['many', 'N'], ['one?', '0..1'], ['many?', '0..N']];
const keyText = (a) => ['pk', 'uk', 'fk'].filter((k) => keysIn(a).includes(k)).join(','), at = (t, i) => t.id + '|' + i;
const tableBy = (d, text) => { const p = plain(text).trim(); return d.entities.find((t) => t.id === text) || d.entities.find((t) => plain(t.label).trim() === p) || d.entities.find((t) => plain(t.id) === p); };
export function renameColumn(d, t, a, name) { for (const o of d.entities) for (const b of o.attributes || []) if (b.references === t.id + '.' + a.name) b.references = t.id + '.' + name; a.name = name; }   // foreign keys that point at it follow
export function newTableId(d, label) { let base = plain(label).replace(/[^a-z0-9]+/gi, ' ').trim().split(' ').map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join('_') || 'Bang'; if (!/^[A-Za-z]/.test(base)) base = 'T_' + base; let id = base, n = 2; while (d.entities.some((t) => t.id === id)) id = base + '_' + n++; return id; }
function newTable(d, label) { const t = { id: newTableId(d, label), label, pos: [40, 40], attributes: [], isNew: true }; d.entities.push(t); return t; }
const joined = (d, a, b) => d.entities.some((t) => (t.id === a || t.id === b) && t.attributes.some((c) => String(c.references || '').startsWith((t.id === a ? b : a) + '.')));

// ---------- columns of every table ----------
export const columnCols = (d) => [{ k: 'table', label: 'Bảng', kind: 'list', open: true, width: 140, list: d.entities.map((t) => [t.id, t.label || t.id]) }, { k: 'name', label: 'Cột', width: 150 }, { k: 'type', label: 'Kiểu dữ liệu', width: 120 }, { k: 'key', label: 'Khóa', kind: 'list', width: 70, list: KEYS }, { k: 'ref', label: 'Tham chiếu tới', width: 170 }, { k: 'need', label: 'Bắt buộc', kind: 'bool', width: 70 }, { k: 'def', label: 'Mặc định', width: 90 }, { k: 'note', label: 'Ghi chú', width: 240 }];
const refText = (d, a) => { const k = String(a.references || ''), i = k.indexOf('.'), t = d.entities.find((q) => q.id === k.slice(0, i)); return t ? (t.label || t.id) + '.' + k.slice(i + 1) : k; };
const columnRow = (d, t, a) => [t.id, a.name || '', a.type || '', keyText(a), refText(d, a), a.nullable === false || (a.nullable === undefined && keysIn(a).includes('pk')) ? '1' : '', a.default ?? '', a.description || ''];
export const columnRows = (d) => d.entities.flatMap((t) => (t.attributes || []).map((a, i) => ({ k: at(t, i), v: columnRow(d, t, a) })));
function readRef(d, text, line) {   // "KhachHang.id", or a table alone when it has one primary key
  const k = text.lastIndexOf('.'), t = tableBy(d, text) || (k > 0 ? tableBy(d, text.slice(0, k)) : null); if (!t) throw new Error('Dòng ' + line + ': không có bảng "' + (k > 0 ? text.slice(0, k) : text) + '" để tham chiếu.');
  if (k > 0 && tableBy(d, text) !== t) { const c = t.attributes.find((a) => a.name === text.slice(k + 1)) || t.attributes.find((a) => plain(a.name) === plain(text.slice(k + 1))); if (!c) throw new Error('Dòng ' + line + ': bảng "' + t.label + '" không có cột "' + text.slice(k + 1) + '".'); return t.id + '.' + c.name; }
  const pk = t.attributes.filter((a) => keysIn(a).includes('pk')); if (pk.length !== 1) throw new Error('Dòng ' + line + ': ghi tham chiếu dạng Bảng.Cột, bảng "' + t.label + '" ' + (pk.length ? 'có nhiều cột khóa chính.' : 'chưa có khóa chính.')); return t.id + '.' + pk[0].name;
}
export function setColumnRows(d, rows) {
  const was = new Map(d.entities.flatMap((t) => (t.attributes || []).map((a, i) => [at(t, i), { t, a, v: columnRow(d, t, a) }]))), before = new Set((d.relationships || []).filter((r) => joined(d, r.from, r.to)).map((r) => r.from + '>' + r.to)), next = new Map(d.entities.map((t) => [t.id, []])), late = []; let last = d.entities[0];
  rows.forEach((r, i) => {
    const old = was.get(r.k), v = r.v.map((x) => String(x ?? '').trim()), t = v[0] ? tableBy(d, v[0]) || newTable(d, v[0]) : old?.t || last; last = t; if (!t) throw new Error('Dòng ' + (i + 1) + ': chưa ghi tên bảng.'); if (!next.has(t.id)) next.set(t.id, []); if (old && t === old.t && v.every((x, k) => k === 0 || x === old.v[k])) { next.get(t.id).push(old.a); return; }
    const a = old ? old.a : { name: '' }, list = next.get(t.id), name = v[1] || (old ? old.a.name : ''); if (!name && !v.slice(2).some(Boolean) && old) return; let n = name || 'cot_moi', c = 2; if (!name) while (list.some((q) => q.name === n) || t.attributes.some((q) => q.name === n)) n = 'cot_moi_' + c++;
    if (list.some((q) => q.name === n) || (!old && t.attributes.some((q) => q.name === n && rows.some((x) => was.get(x.k)?.a === q)))) throw new Error('Dòng ' + (i + 1) + ': bảng "' + (t.label || t.id) + '" đã có cột "' + n + '".');
    if (old && (n !== a.name || t !== old.t)) { const from = old.t.id + '.' + a.name, to = t.id + '.' + n; for (const q of d.entities) for (const b of q.attributes) if (b.references === from) b.references = to; } a.name = n; if (v[2]) a.type = v[2]; else delete a.type;
    const text = (k, x) => { if (x) a[k] = x; else delete a[k]; }; text('default', v[6]); text('description', v[7]); if (!old || v[5] !== old.v[5]) { if (v[5]) { if (keysIn(a).includes('pk') || v[3].includes('pk')) delete a.nullable; else a.nullable = false; } else if (v[3].includes('pk')) a.nullable = true; else delete a.nullable; }
    if (!old || v[3] !== old.v[3] || v[4] !== old.v[4]) late.push([a, v[3].split(',').filter(Boolean), v[4], i + 1, old?.v]); list.push(a);
  });
  for (const t of d.entities) t.attributes = next.get(t.id) || [];
  for (const [a, ks, ref, line, had] of late) {   // references are read when every column has its place
    if (ref && !(had && had[4] === ref && !ks.includes('fk'))) { a.references = readRef(d, ref, line); putKeys(a, [...ks, 'fk']); } else { if (ks.includes('fk') && !a.references) throw new Error('Dòng ' + line + ': khóa ngoại cần ghi cột Tham chiếu tới, dạng Bảng.Cột.'); putKeys(a, had && had[4] && !ref ? ks.filter((k) => k !== 'fk') : ks); }
  }
  for (const t of d.entities) for (const a of t.attributes) if (a.references) { const k = a.references.indexOf('.'), q = d.entities.find((x) => x.id === a.references.slice(0, k)); if (!q?.attributes.some((x) => x.name === a.references.slice(k + 1))) putKeys(a, keysIn(a).filter((x) => x !== 'fk')); }   // the column it pointed at is gone
  d.relationships = (d.relationships || []).filter((r) => !before.has(r.from + '>' + r.to) || joined(d, r.from, r.to));
  for (const t of d.entities) for (const a of t.attributes) if (a.references) { const to = a.references.slice(0, a.references.indexOf('.')); if (to !== t.id && !d.relationships.some((r) => (r.from === t.id && r.to === to) || (r.from === to && r.to === t.id))) d.relationships.push({ from: t.id, to, fromCardinality: 'many', toCardinality: 'one' }); }
  return d;
}

// ---------- the tables themselves ----------
export const tableCols = () => [{ k: 'label', label: 'Tên bảng', width: 200 }, { k: 'sublabel', label: 'Mô tả', width: 320 }, { k: 'tag', label: 'Nhóm', width: 120 }];
export const tableRows = (d) => d.entities.map((t) => ({ k: t.id, v: [t.label || '', t.sublabel || '', t.tag || ''] }));
export function setTableRows(d, rows) {
  const kept = new Set(rows.map((r) => r.k)), gone = d.entities.filter((t) => !kept.has(t.id)).map((t) => t.id); if (!rows.length) throw new Error('Sơ đồ cần ít nhất một bảng.');
  d.entities = d.entities.filter((t) => kept.has(t.id)); d.relationships = (d.relationships || []).filter((r) => !gone.includes(r.from) && !gone.includes(r.to)); for (const t of d.entities) for (const a of t.attributes) if (a.references && gone.includes(a.references.slice(0, a.references.indexOf('.')))) putKeys(a, keysIn(a).filter((k) => k !== 'fk'));
  const out = rows.map((r) => { const name = String(r.v[0] || '').trim(), t = d.entities.find((q) => q.id === r.k) || newTable(d, name || 'Bảng mới'); if (name) t.label = name; if (t.isNew && !t.attributes.length) t.attributes.push({ name: 'id', type: 'bigint', key: 'pk' }); for (const [k, i] of [['sublabel', 1], ['tag', 2]]) { const v = String(r.v[i] || '').trim(); if (v) t[k] = v; else delete t[k]; } return t; }); d.entities = out; return d;
}

// ---------- relationships ----------
const endOf = (r, k) => r[k + 'Cardinality'] + (r[k + 'Optional'] ? '?' : ''), endText = (r, k) => ENDS.find((e) => e[0] === endOf(r, k))?.[1] || '';
export const relCols = (d) => { const list = d.entities.map((t) => [t.id, t.label || t.id]); return [{ k: 'from', label: 'Từ bảng', kind: 'list', list, width: 180 }, { k: 'fc', label: 'Số dòng', kind: 'list', list: ENDS, width: 80 }, { k: 'to', label: 'Tới bảng', kind: 'list', list, width: 180 }, { k: 'tc', label: 'Số dòng', kind: 'list', list: ENDS, width: 80 }, { k: 'label', label: 'Tên quan hệ', width: 200 }]; };
export const relRows = (d) => (d.relationships || []).map((r, i) => ({ k: i, v: [r.from, endOf(r, 'from'), r.to, endOf(r, 'to'), r.label || ''] }));
export function setRelRows(d, rows) {
  const old = d.relationships || [], out = []; rows.forEach((r, i) => {
    const v = r.v.map((x) => String(x ?? '').trim()), q = r.k === undefined ? {} : { ...old[r.k] }; if (!v[0] && !v[2] && r.k === undefined) { if (d.entities.length < 2) throw new Error('Cần ít nhất hai bảng để có quan hệ.'); const free = d.entities.flatMap((a) => d.entities.filter((b) => b !== a && !old.some((x) => (x.from === a.id && x.to === b.id) || (x.from === b.id && x.to === a.id))).map((b) => [a.id, b.id]))[0]; if (!free) throw new Error('Mọi cặp bảng đều đã có quan hệ.'); [v[0], v[2]] = free; }
    if (!v[0] || !v[2]) throw new Error('Dòng ' + (i + 1) + ': chọn cả hai bảng của quan hệ.'); if (v[0] === v[2]) throw new Error('Dòng ' + (i + 1) + ': quan hệ của một bảng với chính nó ghi bằng cột Tham chiếu tới ở phần Các cột.'); if (out.some((x) => (x.from === v[0] && x.to === v[2]) || (x.from === v[2] && x.to === v[0]))) throw new Error('Dòng ' + (i + 1) + ': hai bảng này đã có quan hệ.');
    if (q.from !== v[0] || q.to !== v[2]) { delete q.via; delete q.fromSide; delete q.toSide; } q.from = v[0]; q.to = v[2]; for (const [k, x] of [['from', v[1] || 'many'], ['to', v[3] || 'one']]) { q[k + 'Cardinality'] = x.replace('?', ''); if (x.endsWith('?')) q[k + 'Optional'] = true; else delete q[k + 'Optional']; } if (v[4]) q.label = v[4]; else delete q.label; out.push(q);
  }); d.relationships = out; return d;
}

/* The data dictionary: [{name, title, cols: [{label, width, look}], rows}]. Its headings are the ones the import reads. */
export function erdTables(d) {
  const title = d.meta?.title || 'Cơ sở dữ liệu', rows = d.entities.flatMap((t) => (t.attributes || []).map((a, i) => { const v = columnRow(d, t, a); return [t.label || t.id, i + 1, a.name, a.type || '', KEYS.find((k) => k[0] === v[3])?.[1] || '', v[4], v[5] ? 'Có' : '', v[6], [a.description, ...(a.details || []).map((q) => q.label + ': ' + q.value)].filter(Boolean).join('\n')]; }));
  const linked = d.entities.some((t) => linksOf(d.links?.[t.id]).length), out = [
    { name: 'Từ điển dữ liệu', title, cols: [{ label: 'Bảng', width: 24 }, { label: 'STT', width: 7 }, { label: 'Cột', width: 26 }, { label: 'Kiểu', width: 18 }, { label: 'Khóa', width: 9, look: 'center' }, { label: 'Tham chiếu', width: 28 }, { label: 'Bắt buộc', width: 10, look: 'center' }, { label: 'Mặc định', width: 14 }, { label: 'Ghi chú', width: 46 }], rows },
    { name: 'Danh sách bảng', title: 'Danh sách bảng - ' + title, cols: [{ label: 'STT', width: 7 }, { label: 'Bảng', width: 28 }, { label: 'Mô tả', width: 50 }, { label: 'Nhóm', width: 16 }, { label: 'Số cột', width: 9 }, { label: 'Khóa chính', width: 24 }, ...(linked ? [{ label: 'Sơ đồ, tài liệu liên quan', width: 28 }] : [])], rows: d.entities.map((t, i) => [i + 1, t.label || t.id, t.sublabel || '', t.tag || '', (t.attributes || []).length, (t.attributes || []).filter((a) => keysIn(a).includes('pk')).map((a) => a.name).join(', '), ...(linked ? [linksOf(d.links?.[t.id]).map((q) => q.text || q.to || q.url).join(', ')] : [])]) }];
  if (d.relationships?.length) { const name = (id) => d.entities.find((t) => t.id === id)?.label || id; out.push({ name: 'Quan hệ', title: 'Quan hệ giữa các bảng - ' + title, cols: [{ label: 'STT', width: 7 }, { label: 'Từ bảng', width: 28 }, { label: 'Số dòng', width: 10, look: 'center' }, { label: 'Tới bảng', width: 28 }, { label: 'Số dòng', width: 10, look: 'center' }, { label: 'Tên quan hệ', width: 28 }], rows: d.relationships.map((r, i) => [i + 1, name(r.from), endText(r, 'from'), name(r.to), endText(r, 'to'), r.label || '']) }); }
  return out;
}
/* A copy for discussing the structure: every table with its key columns only (keep: 'keys'), or with its name alone ('names'). */
export function reduceErd(d, keep = 'keys') {
  const out = JSON.parse(JSON.stringify(d)), aim = new Set(out.entities.flatMap((t) => (t.attributes || []).map((a) => a.references).filter(Boolean)));
  for (const t of out.entities) { if (keep === 'names') { t.attributes = []; continue; } const all = t.attributes || [], some = all.filter((a) => (a.key && a.key.length) || a.references || aim.has(t.id + '.' + a.name)); t.attributes = some.map(({ description, details, ...a }) => a); }
  for (const r of out.relationships || []) for (const k of ['via', 'labelAt', 'labelDx', 'labelDy', 'labelSegment']) delete r[k]; delete out.notes; return out;
}
