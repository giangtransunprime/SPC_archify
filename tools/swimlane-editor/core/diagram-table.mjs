// The contents of an archify diagram as tables: one table per list of the document, for the data drawer of the editor.
// Columns follow diagram-models.json; ids stay out of sight, lines show the names of their ends, dates and numbers are written the Vietnamese way.
import { plain, parseNum } from './text.mjs';
import { addEdge, addNode, addPart, edgesOf, isoDate, memberLines, nodesOf, PART_VI, rangeOf, readMembers, removeItems, removePart, setRange, spanEnd, textKey, typeOf, viDate } from './diagram-edit.mjs';

const LENGTH = new Set(['end', 'duration']);
const has = (v) => v !== undefined && v !== null && v !== '', ONE = new Set(['row', 'col', 'fromCol', 'toCol']);   // counted from 1 on screen
const same = (a, b) => plain(a) === plain(b);
export const refList = (d, f) => (d[f.ref] || []).map((q, i) => [f.refBy === 'index' ? String(i) : q.id, q[f.ref === typeOf(d).nodes ? textKey(d) : 'label'] || q.id]);
const span = (k) => k === 'segments' || k === 'activations';
export function fieldsOf(d, model, k) {   // the columns of a list
  const c = model.collections.find((q) => q.path === k); if (!c) return [];
  return c.fields.filter((f) => f.name !== 'id' && !f.adv && !(k === 'messages' && f.name === 'y')).map((f) => (span(k) && (f.name === 'from' || f.name === 'to') ? { ...f, label: f.name === 'from' ? 'Từ thông điệp số' : 'Đến thông điệp số', kind: 'range' } : k === 'events' && f.name === 'at' ? { ...f, label: 'Ngày (31/03/2027 17:30)', kind: 'date' } : f));
}
const WIDE = { string: 150, text: 220, enum: 130, ref: 140, date: 150, list: 190, number: 70, boolean: 60, range: 110 };
export function readField(d, q, f, k) {   // the text a value is shown as
  const v = q[f.name]; if (f.kind === 'range') return String(rangeOf(d, q)[f.name === 'from' ? 0 : 1]); if (f.kind === 'date') return viDate(v);
  if (f.name === 'attributes' || f.name === 'methods') return memberLines(v, f.name === 'methods'); if (k === 'spans' && LENGTH.has(f.name) && (has(q.end) || has(q.duration))) return String(+(spanEnd(q) - (f.name === 'end' ? 0 : q.start || 0)).toPrecision(12)).replace('.', ',');   // a task states its end or its length, both are shown
  if (!has(v)) return '';
  if (f.kind === 'boolean') return v ? '1' : ''; if (f.kind === 'number') return String(ONE.has(f.name) ? v + 1 : v).replace('.', ',');
  if (f.kind === 'list') return f.item === 'ref' ? v.map((id) => refList(d, f).find((r) => r[0] === id)?.[1] || '').filter(Boolean).join(', ') : f.tuple ? v.join('; ') : f.item === 'string' ? v.join('\n') : JSON.stringify(v); return String(v);
}
const find = (all, text) => (all.find((r) => r[0] === text) || all.find((r) => same(r[1], text)) || [])[0];
export function writeField(d, q, f, text, k) {   // the other way; an empty text clears an optional value
  text = String(text ?? ''); const t = text.trim(), what = f.label.toLowerCase();
  if (f.kind === 'range') { const now = rangeOf(d, q), n = Math.round(parseNum(t) || 0); if (!n) throw new Error(what + ' phải là số'); setRange(d, q, f.name === 'from' ? n : now[0], f.name === 'to' ? n : Math.max(now[1], f.name === 'from' ? n : 1), k === 'activations'); return; }
  if (f.name === 'attributes' || f.name === 'methods') { const all = readMembers(text, q[f.name], f.name === 'methods'); if (all.length) q[f.name] = all; else delete q[f.name]; return; }
  if (f.kind === 'boolean') { if (/^(1|x|có|co|true|✓)$/i.test(t)) q[f.name] = true; else delete q[f.name]; return; }
  if (!t) { if (f.required) { if (f.kind === 'string' || f.kind === 'text') throw new Error(what + ' không để trống'); if (f.kind === 'list') q[f.name] = []; return; } delete q[f.name]; return; }
  if (f.kind === 'date') { q[f.name] = isoDate(t, q[f.name]); return; }
  if (f.kind === 'number') { let n = parseNum(t); if (n === null) throw new Error(what + ' phải là số'); if (ONE.has(f.name)) n -= 1; if (f.integer) n = Math.round(n); if (k === 'spans') { const from = q.start || 0, to = spanEnd(q); if (f.name === 'start') { if (n < 0) throw new Error('thời điểm bắt đầu không được âm'); if (has(q.end)) q.end = +(to + n - from).toPrecision(12); } else if (f.name === 'end') { if (!(n > from)) throw new Error('thời gian kết thúc phải sau thời gian bắt đầu'); delete q.duration; } else if (f.name === 'duration') { if (!(n > 0)) throw new Error('thời lượng phải lớn hơn 0'); delete q.end; } }
    q[f.name] = Math.max(f.min ?? (ONE.has(f.name) ? 0 : -1e9), Math.min(f.max ?? 1e9, n)); return; }
  if (f.kind === 'enum') { const v = find(f.enum, t); if (v === undefined) throw new Error(`${what} không có mục "${t}"`); q[f.name] = v; return; }
  if (f.kind === 'ref') { const v = find(refList(d, f), t); if (v === undefined) throw new Error(`${what}: không có "${t}"`); q[f.name] = f.refBy === 'index' ? +v : v; return; }
  if (f.kind === 'list') { if (f.item === 'ref') { const ids = t.split(/[,;\n]/).map((s) => s.trim()).filter(Boolean).map((s) => { const v = find(refList(d, f), s); if (!v) throw new Error(`${what}: không có "${s}"`); return v; }); q[f.name] = [...new Set(ids)]; } else if (f.item === 'string') q[f.name] = text.split('\n').map((s) => s.trim()).filter(Boolean); else if (f.tuple) { const n = t.split(/[;\s]+/).map((s) => parseNum(s)).filter((v) => v !== null); if (n.length !== 2) throw new Error(what + ' gồm hai số, cách nhau bằng dấu chấm phẩy'); q[f.name] = n; } else { let v; try { v = JSON.parse(t); } catch (e) { throw new Error(what + ' chưa đúng dạng'); } q[f.name] = v; } return; }
  q[f.name] = f.kind === 'text' ? text.trim() : t.replace(/\s*\n\s*/g, ' ');
}
export const keyOf = (d, k, i) => (d[k][i].id && (k === typeOf(d).nodes || k === typeOf(d).edges) ? d[k][i].id : i);
export function tableOf(d, model, k) {   // {cols, rows} for a data grid
  const fields = fieldsOf(d, model, k), items = Array.isArray(d[k]) ? d[k] : [];
  return { cols: fields.map((f) => ({ label: f.label, name: f.name, width: WIDE[f.kind] || 120, ...(f.kind === 'enum' ? { kind: 'list', list: [...(f.required ? [] : [['', '']]), ...f.enum] } : f.kind === 'ref' ? { kind: 'list', list: [...(f.required ? [] : [['', '']]), ...refList(d, f)] } : f.kind === 'boolean' ? { kind: 'bool' } : { kind: 'text' }) })), rows: items.map((q, i) => ({ k: keyOf(d, k, i), v: fields.map((f) => (f.kind === 'enum' || f.kind === 'ref' ? (has(q[f.name]) ? String(q[f.name]) : '') : readField(d, q, f, k))) })) };
}
export function setTable(d, model, k, rows) {   // rows as the grid hands them back; k is missing on new ones
  const t = typeOf(d), fields = fieldsOf(d, model, k), before = tableOf(d, model, k), nodes = k === t.nodes, edges = k === t.edges, kept = new Set(rows.map((r) => r.k).filter((x) => x !== undefined)), gone = before.rows.filter((r) => !kept.has(r.k)).map((r) => r.k);
  const made = new Map(), items = () => d[k] || [], held = new Map(before.rows.map((r, i) => [r.k, d[k][i]]));   // the objects themselves, so indexes may shift
  for (const [n, r] of rows.entries()) {
    if (r.k !== undefined) continue; const prev = rows.slice(0, n).reverse().find((q) => q.k !== undefined || made.has(q)), near = prev && (made.get(prev) || held.get(prev.k));
    if (nodes) { const key = fields.findIndex((f) => f.name === textKey(d)); made.set(r, nodesOf(d).find((q) => q.id === addNode(d, { near: near?.id, link: false, side: 'after', text: r.v[key]?.trim() || undefined }))); }
    else if (edges) { const at = (x) => { const f = fields.find((q) => q.name === x), v = r.v[fields.indexOf(f)]?.trim(); return v ? find(refList(d, f), v) : ''; }, all = nodesOf(d).map((q) => q.id), from = at('from') || all.find((a) => all.some((b) => b !== a && !edgesOf(d).some((e) => e.from === a && e.to === b))), to = at('to') || all.find((b) => b !== from && (d.diagram_type === 'sequence' || !edgesOf(d).some((e) => e.from === from && e.to === b))); if (!from || !to) throw new Error('hãy chọn hai đầu của đường nối'); const id = addEdge(d, from, to, { after: near?.id }); made.set(r, edgesOf(d).find((e) => e.id === id)); }
    else { const i = addPart(d, k); made.set(r, d[k][i]); }
  }
  for (const r of rows) { const q = r.k !== undefined ? held.get(r.k) : made.get(r), old = r.k !== undefined ? before.rows.find((b) => b.k === r.k).v : null; if (!q) continue; fields.forEach((f, c) => { const v = r.v[c] ?? ''; if (old ? v !== old[c] : v.trim()) writeField(d, q, f, v, k); }); }
  if (gone.length) { if (nodes || edges) removeItems(d, gone); else for (const x of gone.map((g) => items().indexOf(held.get(g))).filter((i) => i >= 0).sort((a, b) => b - a)) removePart(d, k, x); }
  const want = rows.map((r) => (r.k !== undefined ? held.get(r.k) : made.get(r))), now = items(); if (now.length && k !== 'stages' && k !== 'messages') { const order = want.filter((q) => now.includes(q)); if (order.length === now.length) d[k] = order; }
  return d;
}
export const tablesOf = (d, model) => model.collections.filter((c) => !c.parent).map((c) => ({ k: c.path, label: c.label, add: PART_VI[c.path] || '' }));
/* Every list of the diagram as a table for Excel and Word; model is its entry in diagram-models.json. */
export function diaTables(d, model, title) {
  const name = title || d.meta?.title || model.label; return tablesOf(d, model).map((q) => {
    const t = tableOf(d, model, q.k), shown = (v, c) => (c.kind === 'list' ? (c.list.find((x) => x[0] === v) || [v, v])[1] : c.kind === 'bool' ? (v ? 'Có' : '') : v), used = t.cols.map((_, i) => t.rows.some((r) => has(r.v[i])));
    return { name: q.label, title: q.label + ' - ' + name, cols: [{ label: 'STT', width: 7 }, ...t.cols.filter((_, i) => used[i]).map((c) => ({ label: c.label, width: Math.max(12, Math.round((c.width || 120) / 6.5)) }))], rows: t.rows.map((r, n) => [n + 1, ...r.v.map((v, i) => shown(v, t.cols[i])).filter((_, i) => used[i])]) };
  }).filter((t) => t.rows.length);
}
