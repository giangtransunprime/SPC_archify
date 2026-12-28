// Short forms for writing starter documents by hand (starters-flow.mjs, starters-dia.mjs, starters-free.mjs).
// Every function returns the plain document of one kind of tab, the same JSON a person would get by drawing it.
import { outline } from './smart.mjs';
import { PALETTE, SHAPE, erdH, isBox } from './shapes.mjs';
import { blankFree } from './free.mjs';

const slug = (t) => String(t).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').toLowerCase().slice(0, 60) || 'so-do';
const meta = (title, o = {}) => ({ title, ...(o.sub ? { subtitle: o.sub } : {}), locale: 'vi', output: slug(title) + '.html', ...(o.meta || {}), ...(o.legend ? { legend: { entries: Object.fromEntries(Object.entries(o.legend).map(([k, label]) => [k, { label }])) } } : {}) });
const doc = (type, title, o, body, version = 1) => ({ schema_version: version, diagram_type: type, meta: meta(title, o), ...body });
const some = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== ''));

/* Vertical swimlane. rows: [lane number from 0, label, description, [cells of the extra columns], {row, type, span, offset, tag}]
   A label that starts with "(" is a start or end, "?" a decision, "|" a sub-process.
   edges: "1>2, 2>3:Đạt, 2>1:Chưa đạt!dashed" with the step numbers from 1. columns: [[title, width]] */
export function flow(title, lanes, rows, edges, o = {}) {
  let at = 0; const cols = (o.columns || []).map(([t, width], i) => ({ id: 'c' + (i + 1), title: t, width }));
  return {
    meta: { title, ...(o.sub ? { subtitle: o.sub } : {}) }, lanes: lanes.map((l, i) => ({ id: 'l' + (i + 1), label: String(l).replace(/^!/, ''), ...(String(l).startsWith('!') ? { variant: 'exception' } : {}) })),
    ...(cols.length || o.layout ? { layout: { ...(o.layout || {}), ...(cols.length ? { columns: cols } : {}) } } : {}),
    steps: rows.map(([lane, label, description, cells, more = {}], i) => { at = more.row || at + 1; const shape = { '(': 'terminator', '?': 'decision', '|': 'subprocess' }[label[0]]; const c = Object.fromEntries((cells || []).map((v, j) => ['c' + (j + 1), v]).filter(([, v]) => v)); return { id: 's' + (i + 1), lane: 'l' + (lane + 1), row: at, ...(shape ? { shape } : {}), label: shape ? label.slice(1) : label, ...some({ description, type: more.type, tag: more.tag, span: more.span, offset: more.offset }), ...(Object.keys(c).length ? { cells: c } : {}) }; }),
    edges: String(edges).split(/\s*,\s*/).filter(Boolean).map((q) => { const [, a, b, , label, , variant] = /^(\d+)>(\d+)(:([^!]*))?(!(\w+))?$/.exec(q) || []; if (!a) throw new Error('mũi tên viết sai: ' + q); return { from: 's' + a, to: 's' + b, ...some({ label, variant }) }; }),
  };
}

/* archify types. Text parts are written as "Label | sublabel". */
const pair = (t) => { const [label, sublabel] = String(t).split('|').map((x) => x.trim()); return some({ label, sublabel }); };
const link = (list, kind = 'c') => list.map(([from, to, label, variant, more], i) => ({ id: kind + (i + 1), from, to, ...some({ label, variant }), ...(more || {}) }));
export function tree(title, dir, text, o = {}) {   // one root, two spaces per level; a line that starts with "+" is folded at first
  const nodes = [], walk = (n, parent) => { const shut = n.t.startsWith('+'), id = 'n' + (nodes.length + 1); nodes.push({ id, ...pair(shut ? n.t.slice(1) : n.t), ...(parent ? { parent } : {}), ...(shut ? { collapsed: true } : {}) }); n.kids.forEach((k) => walk(k, id)); };
  outline(text).forEach((n) => walk(n)); return doc('tree', title, o, { layout: { direction: dir || 'down' }, nodes });
}
export const timeline = (title, lanes, events, o = {}) => doc('timeline', title, { ...o, meta: { evidence: 'illustrative', timezone: 'Asia/Ho_Chi_Minh', ...(o.meta || {}) } }, { ...(lanes.length ? { lanes: lanes.map((label, i) => ({ id: 'l' + (i + 1), label })) } : {}), events: events.map(([day, name, lane, kind, detail], i) => ({ id: 'e' + (i + 1), at: day + (day.length > 10 ? ':00+07:00' : 'T08:00:00+07:00'), title: name, ...some({ detail, lane: lane === undefined ? undefined : 'l' + (lane + 1), kind }) })) });   // day: "2027-01-20" or "2027-01-20T14:30"
export const architecture = (title, cols, items, links, o = {}) => doc('architecture', title, { ...o, meta: { quality_profile: 'showcase', ...(o.meta || {}) } }, { layout: { mode: 'grid', cols, ...(o.layout || {}) }, components: items.map(([id, type, text, row, col, more]) => ({ id, type, ...pair(text), row, col, ...(more || {}) })), ...(o.areas ? { boundaries: o.areas.map(([label, wraps, kind]) => ({ kind: kind || 'region', label, wraps })) } : {}), connections: link(links) });
export const workflow = (title, lanes, items, links, main, o = {}) => doc('workflow', title, o, { lanes: lanes.map((l, i) => ({ id: 'l' + (i + 1), label: String(l).replace(/^!/, ''), ...(String(l).startsWith('!') ? { variant: 'exception' } : {}) })), mainPath: main, nodes: items.map(([id, lane, col, type, text, more]) => ({ id, lane: 'l' + (lane + 1), col, type, ...pair(text), ...(more || {}) })), edges: link(links, 'e') }, 2);
export const dataflow = (title, stages, items, links, o = {}) => doc('dataflow', title, { ...o, meta: { quality_profile: 'showcase', ...(o.meta || {}) } }, { stages: stages.map((label) => ({ label })), nodes: items.map(([id, stage, row, type, text, more]) => ({ id, type, ...pair(text), stage, row, ...(more || {}) })), flows: link(links, 'f') });
export const sequence = (title, people, talk, o = {}) => doc('sequence', title, o, { participants: people.map(([id, type, text]) => ({ id, type, ...pair(text) })), ...(o.parts ? { segments: o.parts.map(([a, b, label]) => ({ from: 164 + (a - 1) * 28 - 16, to: 164 + (b - 1) * 28 + 12, label })) } : {}), messages: link(talk, 'm').map((m, i) => ({ ...m, y: 164 + i * 28 })) });   // parts: [first message, last message, name] counted from 1
export const lifecycle = (title, main, items, links, o = {}) => doc('lifecycle', title, o, { mainPath: main, states: items.map(([id, type, text, more]) => ({ id, type, ...pair(text), ...(more || {}) })), transitions: link(links, 't') }, 3);
const member = (t, i, fn) => { const m = /^([+#~-])?\s*([^:()]+)(\(([^)]*)\))?\s*(?::\s*(.+))?$/.exec(t.trim()) || [], visibility = { '+': 'public', '#': 'protected', '~': 'package', '-': 'private' }[m[1]]; return fn ? some({ name: m[2]?.trim(), parameters: m[4], returns: m[5], visibility }) : some({ name: m[2]?.trim(), type: m[5], visibility }); };
export const classes = (title, items, links, o = {}) => doc('class', title, o, { layout: { mode: 'grid' }, types: items.map(([id, kind, text, row, col, attributes, methods]) => ({ id, ...pair(text), kind, row, col, ...(attributes ? { attributes: attributes.map((t, i) => member(t, i)) } : {}), ...(methods ? { methods: methods.map((t, i) => member(t, i, true)) } : {}) })), relationships: links.map(([from, to, kind, label], i) => ({ id: 'r' + (i + 1), from, to, kind, ...some({ label }) })) });   // members: "+ ten: kieu", "+ tinh(ky): so"
export const waterfall = (title, unit, items, o = {}) => doc('waterfall', title, { ...o, meta: { evidence: 'illustrative', unit, ...(o.meta || {}) } }, { spans: items.map(([id, name, start, end, parent, service, more]) => ({ id, name, start, end, ...some({ parent, service }), ...(more || {}) })) });

/* Database tables. tables: [id, "Tên | nguồn hoặc ghi chú", x, y, ["pk id: bigint", "fk khach_id: bigint > KhachHang.id", "ten: text"], {width}]
   Every "fk ... > Bang.cot" also draws the relationship many to one. */
export function erd(title, tables, o = {}) {
  const rels = new Map(), entities = tables.map(([id, text, x, y, cols, more]) => ({ id, ...pair(text), pos: [x, y], attributes: cols.map((c) => { const m = /^(?:(pk|fk|uk)\s+)?([^:>]+?)\s*(?::\s*([^>]+?))?\s*(?:>\s*(\S+))?$/.exec(c.trim()); if (!m) throw new Error('cột viết sai: ' + c); if (m[4]) { const to = m[4].slice(0, m[4].lastIndexOf('.')); if (to !== id) rels.set(id + '>' + to, { from: id, to, fromCardinality: 'many', toCardinality: 'one' }); } return some({ name: m[2], type: m[3], key: m[1], references: m[4] }); }), ...(more || {}) }));
  return { meta: { title, ...(o.sub ? { subtitle: o.sub } : {}) }, entities, relationships: [...rels.values()] };
}

/* Drawing page. rows: [key, palette id, x, y, text, {w, h, fill, stroke, color, fs, bold, ...}] with x, y the top left corner;
   lanes, frames and other containers are put at the back. lines: ["a>b", label, {kind, port, dstyle, ...}]; an end may name its side: "a.r>b.l" (r, l, t, b)
   or be a point "120,80". objects: ready shapes (smartShape, chartShape) with x, y set. */
export function page(title, rows, lines = [], o = {}) {
  const d = blankFree(title), p = d.pages[0], ids = {}; let n = 1;
  for (const [key, pal, x, y, text, more = {}] of rows) {
    const q = PALETTE.find((z) => z.id === pal); if (!q) throw new Error('không có hình ' + pal); if (ids[key]) throw new Error('trùng mã hình ' + key); const k = SHAPE[q.type], id = 'n' + n++; ids[key] = id;
    const s = { id, ly: 'L1', type: q.type, x, y, w: q.w, h: q.h, text: '', fill: '#ffffff', stroke: '#1d1d1f', sw: 1.4, fs: 13, color: '#1d1d1f', ...structuredClone(k.set || {}), ...structuredClone(q.set || {}), ...(text !== undefined ? { text } : {}), ...more };
    if (s.type === 'text' && more.w) s.wide = true; if (s.type === 'erd') { s.attrs = (s.attrs || []).map((a) => (typeof a === 'string' ? { name: a, type: '', key: '' } : a)); s.h = erdH(s); } if (isBox(s)) p.shapes.unshift(s); else p.shapes.push(s);
  }
  const boxes = p.shapes.filter(isBox).reverse(); p.shapes = [...boxes, ...p.shapes.filter((s) => !isBox(s))];
  const end = (t) => { const xy = /^(-?[\d.]+),(-?[\d.]+)$/.exec(t); if (xy) return { x: +xy[1], y: +xy[2] }; const [key, port] = t.split('.'); if (!ids[key]) throw new Error('đường nối trỏ tới hình không có: ' + key); return { shape: ids[key], ...(port ? { port } : {}) }; };
  for (const [path, label, more = {}] of lines) { const [a, b] = path.split('>').map((t) => t.trim()); p.edges.push({ id: 'e' + n++, ly: 'L1', a: end(a), b: end(b), kind: 'elbow', arrow: 'end', color: '#1d1d1f', sw: 1.5, ...(label ? { label } : {}), ...more }); }
  for (const s of o.objects || []) p.shapes.push({ id: 'n' + n++, ly: 'L1', ...s }); if (o.grid === false) d.grid = false; return d;
}
