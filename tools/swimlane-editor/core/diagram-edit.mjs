// Editing rules of the nine archify diagram types, shared by the editor and the MCP server. Every function changes the
// document it is given, keeps it drawable, and throws an Error with a Vietnamese message when a change is not possible.
//   nodes  components, nodes, participants, states, types, events or spans      edges  the collection of lines, if any
//   parts  everything else that is a list: lanes, stages, boundaries, segments, activations, phases, groups, cards
import { stripOwn } from './text.mjs';

export const TYPES = {
  architecture: { schema: 1, nodes: 'components', edges: 'connections', field: 'type', kind: 'backend', least: 1, noun: 'thành phần', output: true },
  workflow: { schema: 2, nodes: 'nodes', edges: 'edges', field: 'type', kind: 'backend', least: 1, noun: 'bước', output: true },
  sequence: { schema: 1, nodes: 'participants', edges: 'messages', field: 'type', kind: 'backend', least: 2, noun: 'bên tham gia', output: true },
  dataflow: { schema: 1, nodes: 'nodes', edges: 'flows', field: 'type', kind: 'backend', least: 2, noun: 'nút dữ liệu', output: true },
  lifecycle: { schema: 3, nodes: 'states', edges: 'transitions', field: 'type', kind: 'active', least: 2, noun: 'trạng thái', output: true },
  class: { schema: 1, nodes: 'types', edges: 'relationships', field: 'kind', kind: 'class', least: 1, noun: 'lớp' },
  tree: { schema: 1, nodes: 'nodes', edges: '', field: '', kind: '', least: 1, noun: 'nút' },
  timeline: { schema: 1, nodes: 'events', edges: '', field: 'kind', kind: 'default', least: 1, noun: 'sự kiện' },
  waterfall: { schema: 1, nodes: 'spans', edges: '', field: 'status', kind: 'ok', least: 1, noun: 'thao tác' },
};
const no = (text) => { throw new Error(text); }, has = (v) => v !== undefined && v !== null && v !== '';
export const typeOf = (d) => TYPES[d?.diagram_type] || no('không phải loại sơ đồ này');
const list = (d, k) => (Array.isArray(d[k]) ? d[k] : (d[k] = []));
export const nodesOf = (d) => list(d, typeOf(d).nodes);
export const edgesOf = (d) => (typeOf(d).edges ? list(d, typeOf(d).edges) : []);
export const textKey = (d) => (d.diagram_type === 'timeline' ? 'title' : d.diagram_type === 'waterfall' ? 'name' : 'label');
const subKey = (d) => (d.diagram_type === 'timeline' || d.diagram_type === 'waterfall' ? 'detail' : 'sublabel');
export const nodeOf = (d, id) => nodesOf(d).find((n) => n.id === id), edgeOf = (d, id) => edgesOf(d).find((e) => e.id === id);
export const nameIn = (d, id) => { const n = nodeOf(d, id); return n ? n[textKey(d)] || id : id; };
const cap = (s) => s[0].toUpperCase() + s.slice(1), upto = (v, a, b) => Math.max(a, Math.min(b, v));
function freshId(d, base) { const used = new Set([...nodesOf(d), ...edgesOf(d), ...(d.lanes || []), ...(d.phases || []), ...(d.groups || [])].map((q) => q.id)); let i = 1; while (used.has(base + i)) i++; return base + i; }
const okId = (v) => typeof v === 'string' && /^[a-zA-Z][a-zA-Z0-9_-]*$/.test(v);

// ---------- the document as it is kept ----------
const deepNfc = (v) => (typeof v === 'string' ? v.normalize('NFC') : Array.isArray(v) ? v.map(deepNfc) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, q]) => [k, deepNfc(q)])) : v);   // decomposed accents measure wider than they are
const slug = (t) => String(t).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/gi, 'd').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60);
export function normDiagram(d) {   // fills in what archify requires and what the editor relies on; keeps everything else
  const t = typeOf(d), type = d.diagram_type; Object.assign(d, deepNfc(d)); d.schema_version = t.schema;
  d.meta = d.meta && typeof d.meta === 'object' ? d.meta : {}; d.meta.locale ||= 'vi'; d.meta.title ||= 'Sơ đồ mới';
  if (t.output && !d.meta.output) d.meta.output = (slug(d.meta.title) || 'so-do') + '.html';
  for (const [k, q] of Object.entries(d.meta.legend?.entries || {})) if (q?.label === LEGEND[type]?.[k]) { delete q.label; if (!Object.keys(q).length) delete d.meta.legend.entries[k]; } dropLegend(d.meta);
  if (type === 'architecture' || type === 'dataflow') d.meta.quality_profile ||= 'showcase';   // only this profile places the labels by itself
  if (type === 'timeline' || type === 'waterfall') d.meta.evidence ||= 'illustrative'; if (type === 'timeline') d.meta.timezone ||= 'Asia/Ho_Chi_Minh'; if (type === 'waterfall') d.meta.unit ||= 'ms';
  const seen = new Set(); nodesOf(d).forEach((n) => { if (!okId(n.id) || seen.has(n.id)) { delete n.id; n.id = freshId(d, 'n'); } seen.add(n.id); if (t.field && !n[t.field] && type !== 'timeline' && type !== 'waterfall') n[t.field] = t.kind; });
  for (const e of edgesOf(d)) { if (!okId(e.id) || seen.has(e.id)) { delete e.id; e.id = freshId(d, 'e'); } seen.add(e.id); if (type === 'class' && !e.kind) e.kind = 'association'; }
  for (const k of ['lanes', 'phases', 'groups']) for (const l of d[k] || []) if (!okId(l.id)) { delete l.id; l.id = freshId(d, k[0]); }
  if (type === 'architecture' && d.components.some((c) => has(c.row) || has(c.col) || !Array.isArray(c.pos))) d.layout = { ...(d.layout || {}), mode: 'grid' };
  if (AXES[type]) { for (const n of nodesOf(d)) if (!isFree(n) && !hasCell(d, n)) setCell(d, n, freeCell(d, 0, 0, n)); fitGrid(d); }
  if (type === 'sequence') spaceMessages(d);
  if (type === 'lifecycle') { const ids = new Set(d.states.map((s) => s.id)); d.mainPath = [...new Set((d.mainPath || []).filter((id) => ids.has(id)))]; for (const s of d.states) if (d.mainPath.length < 2 && !d.mainPath.includes(s.id)) d.mainPath.push(s.id); bridgeMain(d); }
  if (type === 'workflow' && d.mainPath) { const col = (id) => nodeOf(d, id).col, ok = (a, b) => col(b) >= col(a) && d.edges?.some((e) => e.from === a && e.to === b); let best = [], run = []; for (const id of d.mainPath.filter((q) => seen.has(q))) { if (run.length && !ok(run[run.length - 1], id)) run = []; run.push(id); if (run.length > best.length) best = [...run]; } if (best.length > 1) d.mainPath = best; else delete d.mainPath; }
  for (const k of ['boundaries', 'segments', 'activations', 'phases', 'groups', 'cards']) if (Array.isArray(d[k]) && !d[k].length) delete d[k]; if (type === 'timeline' && d.lanes && !d.lanes.length) delete d.lanes;
  return d;
}
// Words of the legend: archify's own are about software, these fit any office. They are written into the document given to
// archify unless the user chose others, and taken out again when such a document is read.
const LEGEND_NODES = { frontend: 'Nơi tiếp nhận', backend: 'Xử lý', database: 'Sổ sách, dữ liệu', cloud: 'Cổng, dịch vụ', security: 'Kiểm soát, duyệt', messagebus: 'Trung chuyển', external: 'Bên ngoài' };
export const LEGEND = {
  architecture: LEGEND_NODES, workflow: LEGEND_NODES, sequence: { default: 'Trao đổi', emphasis: 'Nội dung chính', security: 'Cảnh báo', dashed: 'Thông tin phụ', return: 'Phản hồi' }, dataflow: { default: 'Luồng số liệu', emphasis: 'Luồng chính', security: 'Cần kiểm soát', dashed: 'Luồng phụ, định kỳ', database: 'Sổ sách, dữ liệu' },
  lifecycle: { start: 'Bắt đầu', active: 'Đang xử lý', waiting: 'Đang chờ', decision: 'Quyết định', success: 'Hoàn tất', failure: 'Hủy, thất bại', neutral: 'Trung tính', external: 'Bên ngoài' }, class: { dependency: 'Phụ thuộc', association: 'Liên kết', inheritance: 'Kế thừa', realization: 'Hiện thực giao diện', composition: 'Bao gồm', aggregation: 'Tập hợp' },
};
export function legendOf(d) {   // the entries the legend of this document shows: [{kind, name (the usual word), label (the user's own, '' when none)}]
  const type = d.diagram_type, names = LEGEND[type]; if (!names) return []; const used = new Set(['sequence', 'dataflow'].includes(type) ? edgesOf(d).map((e) => e.variant || 'default') : type === 'class' ? edgesOf(d).map((e) => e.kind || 'association') : nodesOf(d).map((n) => n.type)); if (type === 'dataflow' && nodesOf(d).some((n) => n.type === 'database')) used.add('database');
  return Object.keys(names).filter((k) => used.has(k)).map((kind) => ({ kind, name: names[kind], label: d.meta?.legend?.entries?.[kind]?.label || '' }));
}
export function setLegend(d, kind, label) {   // '' = back to the usual word
  const m = d.meta, l = (m.legend ||= {}), all = (l.entries ||= {}), q = { ...(all[kind] || {}) }; label = String(label || '').trim().slice(0, 80); if (label && label !== LEGEND[d.diagram_type]?.[kind]) q.label = label; else delete q.label; if (Object.keys(q).length) all[kind] = q; else delete all[kind]; dropLegend(m);
}
const dropLegend = (m) => { if (m.legend?.entries && !Object.keys(m.legend.entries).length) delete m.legend.entries; if (m.legend && !Object.keys(m.legend).length) delete m.legend; };
const FALL = { label: 'Chưa đặt tên', title: 'Chưa đặt tên', name: 'Chưa đặt tên' };
function bare(o, need = []) { const c = {}; for (const [k, v] of Object.entries(o)) if (has(v) && !(Array.isArray(v) && !v.length && k !== 'wraps')) c[k] = v; for (const k of need) if (!has(c[k])) c[k] = FALL[k]; return c; }
export function archDoc(d) {   // what archify is given: no empty values, a name on everything, no tab links
  const t = typeOf(d), type = d.diagram_type, o = JSON.parse(JSON.stringify(d)), key = textKey(d); stripOwn(o); o.meta = bare(o.meta || {}, ['title']); if (o.meta.legend) { o.meta.legend = bare(o.meta.legend); dropLegend(o.meta); }
  if (o.meta.legend?.mode !== 'hidden') for (const q of legendOf(d)) if (!q.label) { const l = (o.meta.legend ||= {}), all = (l.entries ||= {}); all[q.kind] = { ...(all[q.kind] || {}), label: q.name }; }
  o[t.nodes] = o[t.nodes].map((n) => bare(n, [key])); for (const n of o[t.nodes]) for (const k of ['attributes', 'methods']) if (n[k]) n[k] = n[k].map((a) => bare(a, ['name']));
  if (t.edges) o[t.edges] = o[t.edges].map((e) => bare(e, type === 'sequence' || type === 'dataflow' ? ['label'] : [])); if (type === 'sequence') o.messages.sort((a, b) => a.y - b.y);
  for (const [k, need] of [['lanes', 'label'], ['stages', 'label'], ['boundaries', 'label'], ['segments', 'label'], ['activations', ''], ['phases', 'label'], ['groups', 'label'], ['cards', 'title']]) if (Array.isArray(o[k])) o[k] = o[k].map((q) => bare(q, need ? [need] : [])); for (const c of o.cards || []) if (!c.items?.length) c.items = ['…'];
  if (o.layout) { o.layout = bare(o.layout); if (!Object.keys(o.layout).length) delete o.layout; } fitNames(o); return o;
}
// archify refuses a name that is longer than its box. Architecture boxes and gaps are made as wide as their words need;
// where a box cannot grow, the words that do not fit go on to the empty line below the name.
export const textUnits = (t) => { let n = 0; for (const c of String(t ?? '').normalize('NFC')) n += /[\u1100-\u115f\u2e80-\ua4cf\uac00-\ud7a3\uf900-\ufaff\ufe30-\ufe6f\uff00-\uff60\uffe0-\uffe6]/.test(c) ? 2 : 1; return n; };
const ROOM = { architecture: 37, workflow: 30, dataflow: 28, lifecycle: 32 }, ROW = { 2: 28, 3: 28, 4: 28, 5: 25, 6: 20, 7: 17, 8: 15 };   // ROW: by the number of participants
function fitNames(o) {
  const type = o.diagram_type, all = o[TYPES[type].nodes]; let room = type === 'sequence' ? ROW[all.length] : ROOM[type];
  if (type === 'sequence' && !o.meta.viewBox) {   // many participants, or long names, need a wider canvas than archify picks by itself
    const most = Math.max(...all.map((n) => Math.min(28, textUnits(n.label)))); if (!room || most > room) { const low = Math.max(...o.messages.map((m) => m.y + (m.note ? 60 : 6)), ...[...(o.segments || []), ...(o.activations || [])].map((r) => r.to)); o.meta.viewBox = [Math.max(720, all.length * (Math.max(110, Math.ceil(most * 6.8 - 5)) + 24) + 124), Math.max(480, Math.ceil(low + 104))]; room = 28; }
  }
  if (!room) return;
  for (const n of all) if (textUnits(n.label) > room) { const w = n.label.split(' '); let i = 1; while (i < w.length && textUnits(w.slice(0, i + 1).join(' ')) <= room) i++; if (i < w.length) { n.sublabel = w.slice(i).join(' ') + (n.sublabel ? ', ' + n.sublabel : ''); n.label = w.slice(0, i).join(' '); } }
  if (type !== 'architecture' || o.layout?.mode !== 'grid') return;
  if (!o.layout.cellW) { const loose = all.filter((c) => !c.size), need = Math.min(240, Math.ceil(Math.max(120, ...loose.map((c) => Math.max(textUnits(c.label) * 6.6 - 8, textUnits(c.sublabel) * 4.4 + 10, textUnits(c.tag) * 4.4 + 10))))); if (need > 120) { o.layout.cellW = need + 10; for (const c of loose) c.size = [need, 60]; } }
  const at = new Map(all.map((c) => [c.id, c])), say = (o.connections || []).filter((e) => e.label && at.get(e.from)?.row === at.get(e.to)?.row), gap = Math.max(0, ...say.map((e) => Math.min(260, textUnits(e.label) * 5 + 12))) - 10; if (gap > (o.layout.gapX ?? 30)) o.layout.gapX = Math.ceil(gap);
}

// ---------- cells: architecture and class (column, row), workflow (column, lane), dataflow (stage, row) ----------
const AXES = { architecture: ['col', 'row'], class: ['col', 'row'], workflow: ['col', 'lane'], dataflow: ['stage', 'row'] };
export const onGrid = (d) => !!AXES[d.diagram_type];
export const isFree = (n) => Array.isArray(n.pos) && !Number.isFinite(n.row) && !Number.isFinite(n.col);   // placed by coordinates instead of by cell
const hasCell = (d, n) => (d.diagram_type === 'workflow' ? Number.isFinite(n.col) && (d.lanes || []).some((l) => l.id === n.lane) : AXES[d.diagram_type].every((k) => Number.isFinite(n[k])));
export const cellOf = (d, n) => (d.diagram_type === 'workflow' ? [n.col, d.lanes.findIndex((l) => l.id === n.lane)] : AXES[d.diagram_type].map((k) => n[k]));
export const cellMax = (d) => ({ architecture: [11, 40], class: [12, 12], workflow: [5, (d.lanes || []).length - 1], dataflow: [(d.stages || []).length - 1, 4] })[d.diagram_type];
function setCell(d, n, [x, y]) { if (d.diagram_type === 'workflow') { n.col = x; n.lane = d.lanes[y].id; } else [n[AXES[d.diagram_type][0]], n[AXES[d.diagram_type][1]]] = [x, y]; delete n.pos; }
const nodeAt = (d, x, y, but) => nodesOf(d).find((n) => n !== but && !isFree(n) && hasCell(d, n) && (([a, b]) => b === y && Math.floor(a) <= Math.ceil(x) && Math.ceil(a) >= Math.floor(x))(cellOf(d, n)));   // a class may sit on a half column, then it takes both neighbours
function freeCell(d, x0, y0, but, prefer) {   // the nearest empty cell, right and below first
  const [mx, my] = cellMax(d); let best = null; if (my < 0 || mx < 0) no('cần có làn hoặc giai đoạn trước');
  for (let y = 0; y <= my; y++) for (let x = 0; x <= mx; x++) { if (nodeAt(d, x, y, but)) continue; const dx = x - x0, dy = y - y0, cost = Math.abs(dx) * (prefer === 'y' ? 1.6 : 1) + Math.abs(dy) * (prefer === 'x' ? 1.6 : 1.2) + (dx < 0 ? .7 : 0) + (dy < 0 ? .7 : 0); if (!best || cost < best[2]) best = [x, y, cost]; }
  return best ? [best[0], best[1]] : no(d.diagram_type === 'workflow' ? 'các làn đã kín 6 cột. Hãy thêm làn, hoặc dùng tab Lưu đồ cho quy trình dài' : 'không còn ô trống');
}
function fitGrid(d) { if (d.diagram_type !== 'architecture' || d.layout?.mode !== 'grid') return; const most = Math.max(0, ...d.components.map((c) => c.col || 0)) + 1; if (most > (d.layout.cols || 4)) d.layout.cols = upto(most, 1, 12); }
const inArea = (d, b, n, plus) => { const c = [...b.wraps.map((q) => nodeOf(d, q)), plus].filter((q) => q && !isFree(q)).map((q) => cellOf(d, q)); if (!c.length || isFree(n)) return false; return cellOf(d, n).every((v, k) => v >= Math.min(...c.map((q) => q[k])) && v <= Math.max(...c.map((q) => q[k]))); };   // the block of cells an area covers (with one more member)
export function moveNode(d, id, x, y, inside) {   // to a cell; whatever sits there takes the old one. inside: for every area, whether that cell lies in it: the component joins and leaves areas accordingly
  const n = nodeOf(d, id) || no('đối tượng này không còn'), [mx, my] = cellMax(d); x = upto(d.diagram_type === 'class' ? Math.round(x * 2) / 2 : Math.round(x), 0, mx); y = upto(Math.round(y), 0, my);
  const was = isFree(n) || !hasCell(d, n) ? null : cellOf(d, n), other = nodeAt(d, x, y, n); if (was && was[0] === x && was[1] === y) return id;
  if (inside) (d.boundaries || []).forEach((b, i) => { const mine = b.wraps.includes(id), set = (q, on) => { if (on === b.wraps.includes(q)) return; if (on) b.wraps.push(q); else if (b.wraps.length > 1) b.wraps.splice(b.wraps.indexOf(q), 1); }; if (mine && b.wraps.length === 1) return; if (inside[i]) set(id, true); if (other) set(other.id, mine); if (!inside[i]) set(id, false); });
  if (other) { if (was) setCell(d, other, was); else { setCell(d, n, [x, y]); setCell(d, other, freeCell(d, x, y, other)); } } setCell(d, n, [x, y]);
  if (d.diagram_type === 'class') for (const q of nodesOf(d)) if (!isFree(q) && nodeAt(d, ...cellOf(d, q), q)) no('ô này đã có lớp khác'); fitGrid(d); return id;
}
export function shiftNode(d, id, dx, dy) { const n = nodeOf(d, id); n.pos = [Math.round((n.pos[0] + dx) / 10) * 10, Math.round((n.pos[1] + dy) / 10) * 10].map((v) => Math.max(0, v)); return id; }

// ---------- names ----------
export const wordsOf = (d, n) => [n[textKey(d)] || '', n[subKey(d)]].filter(Boolean).join('\n');   // first line the name, the rest the small text under it
export function setWords(d, id, text) {
  const n = nodeOf(d, id) || no('đối tượng này không còn'), [first, ...rest] = String(text).split('\n').map((s) => s.trim()), more = rest.filter(Boolean).join(' '); if (!first && !more) no('tên không để trống');
  n[textKey(d)] = first || more; if (first && more) n[subKey(d)] = more; else delete n[subKey(d)]; return id;
}

// ---------- adding ----------
export function addNode(d, o = {}) {   // o: {near: id, cell: [x, y], kind, text, link: false, side: 'after' (tree: a sibling), at, parent}; returns the id
  const t = typeOf(d), type = d.diagram_type, near = nodeOf(d, o.near), all = nodesOf(d), n = { id: freshId(d, 'n') }, link = near && o.link !== false; n[textKey(d)] = o.text || cap(t.noun) + ' mới'; if (t.field && !(type === 'timeline' && !o.kind) && !(type === 'waterfall' && !o.kind)) n[t.field] = o.kind || (near && t.field === 'type' && type !== 'lifecycle' ? near[t.field] : t.kind);
  if (type === 'tree') { const root = all.find((q) => !q.parent), up = o.side === 'after' && near?.parent ? near.parent : near?.id || root?.id; if (up) n.parent = up; const i = o.side === 'after' && near?.parent ? all.indexOf(near) + 1 : all.length; all.splice(i, 0, n); const p = nodeOf(d, up); if (p) delete p.collapsed; return n.id; }
  if (type === 'timeline') { const last = near || [...all].sort((a, b) => (Date.parse(a.at) || 0) - (Date.parse(b.at) || 0)).pop(); n.at = o.at || addDays(last?.at, 7) || '2027-01-05T08:00:00+07:00'; const lane = o.lane || last?.lane || d.lanes?.[0]?.id; if (lane) n.lane = lane; all.push(n); return n.id; }
  if (type === 'waterfall') { const end = near ? spanEnd(near) : Math.max(0, ...all.filter((s) => !s.parent).map(spanEnd)), total = Math.max(...all.map(spanEnd), 1); n.start = o.at ?? tidy(end); n.duration = tidy(total / 8) || 1; if (o.parent || near?.parent) n.parent = o.parent || near.parent; all.splice(near ? all.indexOf(near) + 1 : all.length, 0, n); return n.id; }
  if (type === 'sequence') { all.splice(near ? all.indexOf(near) + 1 : all.length, 0, n); return n.id; }
  if (type === 'lifecycle') {
    const from = near || nodeOf(d, d.mainPath[d.mainPath.length - 1]), last = d.mainPath[d.mainPath.length - 1] === from.id; all.splice(all.indexOf(from) + 1, 0, n); list(d, 'transitions').push({ id: freshId(d, 'e'), from: from.id, to: n.id }); if (last && o.main !== false && d.mainPath.length < 5) d.mainPath.push(n.id); return n.id;
  }
  all.push(n);
  if (type === 'architecture' && d.layout?.mode !== 'grid' && all.length > 1) { const low = near?.pos || all.slice(0, -1).map((q) => q.pos).filter(Boolean).sort((p, q) => q[1] - p[1])[0] || [40, 40]; n.pos = [low[0], low[1] + 130]; }
  else {
    let [x, y] = o.cell || (near && !isFree(near) && hasCell(d, near) ? cellOf(d, near) : [0, 0]); if (!o.cell && near) { if (type === 'dataflow') x = link ? Math.min(x + 1, d.stages.length - 1) : x; else if (type !== 'class' || link) x += 1; } else if (!o.cell && all.length > 1) { const placed = all.slice(0, -1).filter((q) => !isFree(q) && hasCell(d, q)).map((q) => cellOf(d, q)); if (type === 'dataflow') { x = 0; y = 0; } else { y = Math.max(0, ...placed.map((p) => p[1])); x = Math.max(0, ...placed.filter((p) => p[1] === y).map((p) => p[0])) + 1; } }
    const [mx, my] = cellMax(d); if (type === 'architecture' && !o.cell && x >= Math.max(d.layout?.cols || 4, 4)) { x = near ? cellOf(d, near)[0] : 0; y += 1; } if (type === 'class' && !o.cell && x > 4) { x = near ? cellOf(d, near)[0] : 0; y += 1; }
    x = upto(x, 0, mx); y = upto(y, 0, my); if (type === 'workflow') n.lane = d.lanes[y].id; setCell(d, n, nodeAt(d, x, y, n) ? freeCell(d, x, y, n, type === 'dataflow' ? 'x' : '') : [x, y]); fitGrid(d);
    if (type === 'architecture') for (const b of d.boundaries || []) if (inArea(d, b, n) || (near && !o.cell && b.wraps.includes(near.id) && !all.some((q) => q !== n && !b.wraps.includes(q.id) && inArea(d, b, q, n)))) b.wraps.push(n.id);   // among the members of an area it is one of them; beside a member too, unless the area would then swallow others
  }
  if (link) addEdge(d, near.id, n.id); return n.id;
}
export function addEdge(d, from, to, o = {}) {   // tree and waterfall have no lines of their own: `to` moves under `from`
  const type = d.diagram_type, t = typeOf(d); if (!nodeOf(d, from) || !nodeOf(d, to)) no('đối tượng cần nối không còn'); if (from === to) no('không nối một đối tượng với chính nó'); if (type === 'timeline') no('dòng thời gian không có đường nối giữa các mốc');
  if (type === 'tree' || type === 'waterfall') { moveUnder(d, to, from); return to; }
  const all = edgesOf(d); if (type !== 'sequence' && all.some((e) => e.from === from && e.to === to)) no('đường nối này đã có');
  const e = { id: freshId(d, 'e'), from, to }; if (o.label) e.label = o.label; if (o.variant) e.variant = o.variant;
  if (type === 'sequence') { e.label ||= 'nội dung trao đổi'; const after = o.after ? all.findIndex((q) => q.id === o.after) : -1; all.splice(after < 0 ? all.length : after + 1, 0, e); spaceMessages(d, true); return e.id; }
  if (type === 'dataflow') e.label ||= 'số liệu'; if (type === 'class') e.kind = o.kind || (nodeOf(d, to).kind === 'interface' ? 'realization' : 'association'); all.push(e); return e.id;
}
export function setEnd(d, id, end, node) { const e = edgeOf(d, id) || no('đường nối này không còn'), other = end === 'from' ? e.to : e.from; if (other === node) no('không nối một đối tượng với chính nó'); if (d.diagram_type !== 'sequence' && edgesOf(d).some((q) => q !== e && q.from === (end === 'from' ? node : e.from) && q.to === (end === 'to' ? node : e.to))) no('đường nối này đã có'); mainNeeds(d, e); e[end] = node; for (const k of [end + 'Side', 'via', 'labelAt']) delete e[k]; return id; }
export function duplicate(d, id) {
  const n = nodeOf(d, id) || no('đối tượng này không còn'), type = d.diagram_type, copy = JSON.parse(JSON.stringify(n)); if (type === 'tree' && !n.parent) no('cây chỉ có một gốc');
  const made = addNode(d, { near: id, link: false, main: false, side: 'after' }), m = nodeOf(d, made); for (const [k, v] of Object.entries(copy)) if (!['id', 'row', 'col', 'lane', 'stage', 'pos', 'parent', 'at', 'start', 'end', 'duration'].includes(k)) m[k] = v; if (type === 'waterfall') { delete m.end; m.duration = spanEnd(copy) - (copy.start || 0); } return made;
}

// ---------- removing ----------
export const branchOf = (d, id) => { const out = [id]; for (let i = 0; i < out.length && i < 5000; i++) for (const n of nodesOf(d)) if (n.parent === out[i] && !out.includes(n.id)) out.push(n.id); return out; };
const mainNeeds = (d, e) => { if (d.diagram_type !== 'lifecycle') return; const i = d.mainPath.indexOf(e.from); if (i >= 0 && d.mainPath[i + 1] === e.to && !d.transitions.some((q) => q !== e && q.from === e.from && q.to === e.to)) no('hai trạng thái này đứng liền nhau trên đường chính nên phải có mũi tên nối. Hãy bỏ một trạng thái khỏi đường chính trước'); };
export function removeItems(d, ids, o = {}) {   // nodes and lines by id; o.keep: children of a removed tree node move up instead of going with it. Returns how many went
  const t = typeOf(d), type = d.diagram_type, gone = new Set(ids), all = nodesOf(d); if (type === 'tree' || type === 'waterfall') for (const id of ids) { const n = nodeOf(d, id); if (!n) continue; if (o.keep) { if (!n.parent && type === 'tree' && all.filter((q) => q.parent === id).length !== 1) no('gốc của cây có nhiều nhánh nên không bỏ riêng được'); for (const q of all) if (q.parent === id) { if (n.parent) q.parent = n.parent; else delete q.parent; } } else branchOf(d, id).forEach((x) => gone.add(x)); }
  const left = all.filter((n) => !gone.has(n.id)), count = all.length - left.length; if (left.length < t.least) no(t.least > 1 ? `sơ đồ phải còn ít nhất ${t.least} ${t.noun}` : `sơ đồ phải còn ít nhất một ${t.noun}`);
  if (type === 'lifecycle') { for (const e of edgesOf(d)) if (gone.has(e.id) && !gone.has(e.from) && !gone.has(e.to)) mainNeeds(d, e); const main = d.mainPath.filter((id) => !gone.has(id)); if (main.length < 2) for (const s of left) if (main.length < 2 && !main.includes(s.id)) main.push(s.id); d.mainPath = main; }
  let lines = 0; if (t.edges) { const keep = edgesOf(d).filter((e) => !gone.has(e.id) && !gone.has(e.from) && !gone.has(e.to)); if (type === 'sequence' && !keep.length) no('sơ đồ trình tự phải còn ít nhất một thông điệp'); lines = edgesOf(d).length - keep.length; if (type === 'sequence') pinRanges(d, keep); d[t.edges] = keep; }
  d[t.nodes] = left; if (type === 'workflow' && d.mainPath) { d.mainPath = d.mainPath.filter((id) => !gone.has(id)); if (d.mainPath.length < 2) delete d.mainPath; } for (const b of d.boundaries || []) b.wraps = (b.wraps || []).filter((id) => !gone.has(id)); if (d.boundaries) d.boundaries = d.boundaries.filter((b) => b.wraps.length); if (d.activations) d.activations = d.activations.filter((a) => !gone.has(a.participant));
  for (const id of Object.keys(d.links || {})) if (gone.has(id)) delete d.links[id]; if (d.links && !Object.keys(d.links).length) delete d.links; if (type === 'lifecycle') bridgeMain(d); if (type === 'sequence') spaceMessages(d, true); return { nodes: count, lines };
}

// ---------- order ----------
const swapIn = (all, i, j) => { if (i < 0 || j < 0 || i >= all.length || j >= all.length) return false; [all[i], all[j]] = [all[j], all[i]]; return true; };
export function reorder(d, id, step) {   // one place earlier (-1) or later (+1): participants, messages, brothers in a tree, tasks; false at the end of the row
  const type = d.diagram_type, all = nodesOf(d), n = nodeOf(d, id);
  if (!n) { if (type !== 'sequence') return false; pinRanges(d); const i = d.messages.findIndex((m) => m.id === id); const ok = swapIn(d.messages, i, i + step); spaceMessages(d, true); return ok; }
  if (type === 'tree' || type === 'waterfall') { const bro = all.filter((q) => (q.parent || '') === (n.parent || '')), o = bro[bro.indexOf(n) + step]; return o ? swapIn(all, all.indexOf(n), all.indexOf(o)) : false; }
  return swapIn(all, all.indexOf(n), all.indexOf(n) + step);
}
export function putAt(d, id, index) { const m = d.diagram_type === 'sequence' && d.messages.find((q) => q.id === id), all = m ? d.messages : nodesOf(d), i = all.findIndex((q) => q.id === id); if (i < 0) return false; if (m) pinRanges(d); const [q] = all.splice(i, 1); all.splice(upto(index, 0, all.length), 0, q); if (m) spaceMessages(d, true); return true; }   // index counted without the item itself
export function moveUnder(d, id, parent, before) {   // tree and waterfall: hang a branch elsewhere; before: the brother it goes in front of ('' = last)
  const n = nodeOf(d, id) || no('nút này không còn'), all = nodesOf(d); if (!n.parent && d.diagram_type === 'tree') no('không dời được gốc của cây'); if (parent && branchOf(d, id).includes(parent)) no('không đưa một nhánh vào bên trong chính nó');
  if (parent) { n.parent = parent; delete nodeOf(d, parent).collapsed; } else if (d.diagram_type === 'tree') no('cây chỉ có một gốc'); else delete n.parent;
  if (before !== undefined) { all.splice(all.indexOf(n), 1); const at = before ? all.findIndex((q) => q.id === before) : -1; all.splice(at < 0 ? all.length : at, 0, n); } return id;
}

// ---------- sequence: messages are kept in order, 28 apart; bands and activity bars follow the messages they cover ----------
const Y0 = 164, DY = 28, COVER = Symbol('cover');
function pinRanges(d, keep) { const ms = [...d.messages].sort((a, b) => a.y - b.y); for (const r of [...(d.segments || []), ...(d.activations || [])]) { const inside = ms.filter((m) => m.y >= r.from - 1 && m.y <= r.to + 1 && (!keep || keep.includes(m))); r[COVER] = inside.map((m) => m.id); } }
export const rangeOf = (d, r) => { const ms = d.messages, inside = ms.filter((m) => m.y >= r.from - 1 && m.y <= r.to + 1); return inside.length ? [ms.indexOf(inside[0]) + 1, ms.indexOf(inside[inside.length - 1]) + 1] : [1, 1]; };   // first and last message inside, counted from 1
export const setRange = (d, r, a, b, bar) => { const n = d.messages.length; a = upto(Math.round(a) || 1, 1, n); b = upto(Math.round(b) || a, a, n); r.from = d.messages[a - 1].y - (bar ? 4 : 16); r.to = d.messages[b - 1].y + (bar ? 8 : 12); };
function spaceMessages(d, again) {   // again: the order of the list is the order wanted
  const ms = list(d, 'messages'), pinned = [...(d.segments || []), ...(d.activations || [])]; if (!again) ms.sort((a, b) => (Number.isFinite(a.y) ? a.y : 1e9) - (Number.isFinite(b.y) ? b.y : 1e9));
  if (!again && ms.every((m, i) => Number.isFinite(m.y) && m.y >= 160 && (!i || m.y - ms[i - 1].y >= DY - .01))) return;   // a layout made by hand stays
  if (pinned.length && !pinned[0][COVER]) pinRanges({ ...d, messages: ms.filter((m) => Number.isFinite(m.y)) });
  ms.forEach((m, i) => { m.y = Y0 + i * DY; });
  const bars = new Set(d.activations || []), at = (id) => ms.findIndex((m) => m.id === id); for (const r of pinned) { const ix = (r[COVER] || []).map(at).filter((i) => i >= 0); delete r[COVER]; if (ix.length) setRange(d, r, Math.min(...ix) + 1, Math.max(...ix) + 1, bars.has(r)); else r.dead = true; }
  for (const k of ['segments', 'activations']) if (d[k]) { d[k] = d[k].filter((r) => !r.dead); if (k === 'segments') { d[k].sort((a, b) => a.from - b.from); for (let i = 1; i < d[k].length; i++) if (d[k][i].from <= d[k][i - 1].to) { const p = rangeOf(d, d[k][i - 1]), q = rangeOf(d, d[k][i]); setRange(d, d[k][i - 1], p[0], Math.max(p[0], q[0] - 1)); if (d[k][i].from <= d[k][i - 1].to) d[k][i].dead = true; } d[k] = d[k].filter((r) => !r.dead); } if (!d[k].length) delete d[k]; }
}

// ---------- lifecycle: neighbours on the main path need a transition ----------
function bridgeMain(d) { const all = list(d, 'transitions'); for (let i = 1; i < d.mainPath.length; i++) { const [from, to] = [d.mainPath[i - 1], d.mainPath[i]]; if (!all.some((e) => e.from === from && e.to === to)) all.push({ id: freshId(d, 'e'), from, to }); } }
export function setMain(d, id, on) {   // put a state on the main path, after the state that leads to it, or take it off
  const i = d.mainPath.indexOf(id); if (on === (i >= 0)) return; if (!on) { if (d.mainPath.length < 3) no('đường chính phải có ít nhất hai trạng thái'); d.mainPath.splice(i, 1); if (!d.transitions.some((e) => e.to === id && e.from !== id)) d.transitions.push({ id: freshId(d, 'e'), from: d.mainPath[Math.max(0, i - 1)], to: id }); }
  else { const from = d.transitions.filter((e) => e.to === id).map((e) => d.mainPath.indexOf(e.from)).filter((k) => k >= 0), at = from.length ? Math.max(...from) + 1 : d.mainPath.length; d.mainPath.splice(at, 0, id); } bridgeMain(d);
}
export const moveMain = (d, id, step) => { const i = d.mainPath.indexOf(id); if (i < 0 || !swapIn(d.mainPath, i, i + step)) return false; bridgeMain(d); return true; };

// ---------- lanes, stages, areas, bands, cards ----------
export const PART_VI = { lanes: 'làn', stages: 'giai đoạn', boundaries: 'vùng bao', segments: 'phân đoạn', activations: 'khoảng hoạt động', phases: 'giai đoạn', groups: 'nhóm bước', cards: 'thẻ ghi chú' };
export const PARTS = { architecture: ['boundaries', 'cards'], workflow: ['lanes', 'phases', 'groups', 'cards'], sequence: ['segments', 'activations', 'cards'], dataflow: ['stages', 'cards'], lifecycle: ['cards'], class: ['cards'], tree: ['cards'], timeline: ['lanes', 'cards'], waterfall: ['cards'] };
export function addPart(d, k, o = {}) {   // returns the index
  const all = list(d, k), near = nodeOf(d, o.near), type = d.diagram_type, name = cap(PART_VI[k]) + ' ' + (all.length + 1); let q;
  if (k === 'lanes') { q = { id: freshId(d, 'l'), label: o.text || name }; if (type === 'timeline' && !all.length) for (const e of d.events) e.lane = q.id; }
  else if (k === 'stages') { if (all.length >= 5) no('luồng dữ liệu có nhiều nhất 5 giai đoạn'); q = { label: o.text || name }; }
  else if (k === 'boundaries') q = { kind: 'region', label: o.text || name, wraps: o.ids?.length ? [...o.ids] : [near?.id || d.components[0].id] };
  else if (k === 'segments') { const taken = all.map((s) => rangeOf(d, s)), i = d.messages.findIndex((m, x) => !taken.some(([a, b]) => x + 1 >= a && x + 1 <= b)); if (i < 0) no('mọi thông điệp đã thuộc một phân đoạn. Hãy thu hẹp một phân đoạn trước'); let j = i; while (j + 1 < d.messages.length && !taken.some(([a, b]) => j + 2 >= a && j + 2 <= b)) j++; q = { from: 0, to: 0, label: o.text || name }; setRange(d, q, i + 1, j + 1); }
  else if (k === 'activations') { const who = near?.id || d.participants[1].id, mine = d.messages.map((m, i) => (m.from === who || m.to === who ? i + 1 : 0)).filter(Boolean); q = { participant: who, from: 0, to: 0, type: nodeOf(d, who).type }; setRange(d, q, mine[0] || 1, mine[mine.length - 1] || 1, true); }
  else if (k === 'phases') { const from = upto(Math.max(-1, ...all.map((p) => p.toCol)) + 1, 0, 5); if (all.some((p) => from >= p.fromCol && from <= p.toCol)) no('sáu cột đã thuộc các giai đoạn'); q = { id: freshId(d, 'p'), label: o.text || name, fromCol: from, toCol: Math.max(from, Math.max(0, ...d.nodes.map((n) => n.col))) }; }
  else if (k === 'groups') { const n = near || d.nodes[0]; q = { id: freshId(d, 'g'), label: o.text || name, lane: n.lane, fromCol: n.col, toCol: Math.min(5, n.col + 1) }; }
  else if (k === 'cards') q = { dot: 'cyan', title: o.text || 'Ghi chú', items: ['Nội dung ghi chú'] }; else no('không thêm được mục này');
  const at = o.index === undefined ? all.length : upto(o.index, 0, all.length); if (k === 'stages' && at < all.length) for (const n of d.nodes) if (n.stage >= at) n.stage++; all.splice(at, 0, q); return at;
}
export function removePart(d, k, i) {
  const all = list(d, k), q = all[i] || no('mục này không còn'), type = d.diagram_type;
  if (k === 'lanes' && type === 'workflow') { const n = d.nodes.filter((s) => s.lane === q.id).length; if (all.length < 2) no('quy trình phải còn ít nhất một làn'); if (n) no(`làn "${q.label}" còn ${n} bước. Hãy dời hoặc xóa các bước đó trước`); if (d.groups) d.groups = d.groups.filter((g) => g.lane !== q.id); }
  if (k === 'lanes' && type === 'timeline') for (const e of d.events) if (e.lane === q.id) { const to = all[i + 1] || all[i - 1]; if (to) e.lane = to.id; else delete e.lane; }
  if (k === 'stages') { const n = d.nodes.filter((s) => s.stage === i).length; if (all.length < 3) no('luồng dữ liệu phải còn ít nhất hai giai đoạn'); if (n) no(`giai đoạn "${q.label}" còn ${n} nút. Hãy dời hoặc xóa các nút đó trước`); for (const s of d.nodes) if (s.stage > i) s.stage--; }
  all.splice(i, 1); if (!all.length && k !== 'stages' && !(k === 'lanes' && type === 'workflow')) delete d[k];
}
export function movePart(d, k, i, to) {   // another place in the list: lanes, stages, cards
  const all = list(d, k); to = upto(to, 0, all.length - 1); if (i === to || !all[i]) return false; const order = all.map((_, x) => x), [x] = order.splice(i, 1); order.splice(to, 0, x); d[k] = order.map((q) => all[q]); if (k === 'stages') for (const n of d.nodes) n.stage = order.indexOf(n.stage); return true;
}

// ---------- time ----------
export const spanEnd = (s) => (Number.isFinite(s.end) ? s.end : (s.start || 0) + (s.duration || 0));
export const tidy = (v) => { if (!v) return 0; const p = 10 ** (Math.floor(Math.log10(Math.abs(v))) - 1); return +(Math.round(v / p) * p).toPrecision(12); };   // two significant digits
export function shiftSpan(d, id, start, end) { const s = nodeOf(d, id) || no('thao tác này không còn'); start = Math.max(0, start); if (!(end > start)) no('thời gian kết thúc phải sau thời gian bắt đầu'); const by = start - (s.start || 0), whole = Math.abs(end - start - (spanEnd(s) - (s.start || 0))) < 1e-9; if (whole && by) for (const q of branchOf(d, id).map((x) => nodeOf(d, x))) if (q !== s) { if (Number.isFinite(q.end)) q.end = +(q.end + by).toPrecision(12); q.start = Math.max(0, +((q.start || 0) + by).toPrecision(12)); } const dur = +(end - start).toPrecision(12); s.start = +start.toPrecision(12); if (Number.isFinite(s.end)) s.end = +end.toPrecision(12); else s.duration = dur; if (Number.isFinite(s.end)) delete s.duration; return id; }
const two = (n) => String(n).padStart(2, '0'), PARTSOF = /^(\d{4})-(\d\d)-(\d\d)T(\d\d):(\d\d)(?::\d\d(?:\.\d+)?)?(Z|[+-]\d\d:\d\d)$/;
export function viDate(iso) { const m = PARTSOF.exec(iso || ''); return m ? `${m[3]}/${m[2]}/${m[1]}${m[4] + m[5] === '0800' ? '' : ` ${m[4]}:${m[5]}`}` : String(iso || ''); }   // 08:00 stands for "that day", so it is not shown
export function isoDate(text, old) {   // 31/3/2027, 31/3/2027 17:30, 2027-03-31, 3/2027; the time zone of the old value is kept
  const t = String(text).trim(), zone = PARTSOF.exec(old || '')?.[6] || '+07:00'; if (PARTSOF.test(t)) return t;
  const a = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})(?:[ T,]+(\d{1,2})[:hg](\d{2})?)?$/i.exec(t), b = /^(\d{4})-(\d{1,2})-(\d{1,2})(?:[ T]+(\d{1,2}):(\d{2})(?::\d\d)?)?$/.exec(t), c = /^(\d{1,2})\/(\d{4})$/.exec(t), q = a ? [a[3], a[2], a[1], a[4], a[5]] : b ? b.slice(1) : c ? [c[2], c[1], 1] : null; if (!q) no('ngày chưa đúng. Hãy ghi theo mẫu 31/03/2027 hoặc 31/03/2027 17:30');
  const [y, m, day, h = 8, min = 0] = q.map((v) => (v === undefined ? undefined : +v)), real = new Date(Date.UTC(y, m - 1, day)); if (real.getUTCMonth() !== m - 1 || real.getUTCDate() !== day || h > 23 || min > 59) no('ngày "' + t + '" không có thật'); return `${y}-${two(m)}-${two(day)}T${two(h)}:${two(min)}:00${zone}`;
}
export function addDays(iso, n) { const m = PARTSOF.exec(iso || ''); if (!m) return ''; const q = new Date(Date.UTC(+m[1], m[2] - 1, +m[3] + n)); return `${q.getUTCFullYear()}-${two(q.getUTCMonth() + 1)}-${two(q.getUTCDate())}T${m[4]}:${m[5]}:00${m[6]}`; }

// ---------- members of a class, one per line: "+ số tiền: Tiền", "- ghi sổ(kỳ): Bút toán" ----------
const SIGN = { public: '+', protected: '#', package: '~', private: '-' }, SEEN = { '+': 'public', '#': 'protected', '~': 'package', '-': 'private', '−': 'private', '–': 'private' };
export const memberLines = (all, ops) => (all || []).map((a) => (a.visibility ? SIGN[a.visibility] + ' ' : '') + a.name + (ops ? `(${a.parameters || ''})` : '') + (ops ? (a.returns ? ': ' + a.returns : '') : a.type ? ': ' + a.type : '')).join('\n');
export function readMembers(text, old = [], ops) {   // flags that have no sign (static, abstract) stay with the name they belong to
  return String(text).split('\n').map((l) => l.trim()).filter(Boolean).map((l) => { const s = /^([+#~\-−–])\s*(.*)$/.exec(l), q = {}; if (s) { q.visibility = SEEN[s[1]]; l = s[2]; } const m = ops ? /^([^(:]+)(?:\(([^)]*)\))?\s*(?::\s*(.+))?$/.exec(l) : /^([^:]+?)\s*(?::\s*(.+))?$/.exec(l); q.name = (m ? m[1] : l).trim() || 'chưa đặt tên'; if (ops) { if (m?.[2]?.trim()) q.parameters = m[2].trim(); if (m?.[3]) q.returns = m[3].trim(); } else if (m?.[2]) q.type = m[2].trim(); const was = old.find((o) => o.name === q.name); for (const k of ['static', 'abstract']) if (was?.[k]) q[k] = true; return q; });
}

// ---------- a tree as an outline, two spaces or a tab a level ----------
export function treeText(d) { const out = [], walk = (n, k) => { out.push('  '.repeat(k) + n.label + (n.sublabel ? ' | ' + n.sublabel : '')); for (const q of d.nodes) if (q.parent === n.id) walk(q, k + 1); }; const r = d.nodes.find((n) => !n.parent); if (r) walk(r, 0); return out.join('\n'); }
export function readTree(d, text) {   // nodes keep their id by name, so links and folded branches stay
  const rows = String(text).split('\n').filter((l) => l.trim()).map((l) => { const lead = /^[\t ]*/.exec(l)[0].replace(/\t/g, '  ').length, [label, ...sub] = l.trim().replace(/^[-*•]\s+/, '').split('|'); return { lead, label: label.trim() || 'Chưa đặt tên', sub: sub.join('|').trim() }; }); if (!rows.length) no('dàn ý chưa có dòng nào');
  const old = [...d.nodes], stack = [], out = []; for (const r of rows) { while (stack.length && stack[stack.length - 1].lead >= r.lead) stack.pop(); if (!stack.length && out.length) { if (rows.filter((q) => q.lead <= rows[0].lead).length > 1) no('dàn ý phải có đúng một dòng gốc, các dòng khác lùi vào trong'); } const i = old.findIndex((n) => n.label === r.label), was = i >= 0 ? old.splice(i, 1)[0] : {}, n = { ...was, id: was.id || '', label: r.label }; delete n.parent; delete n.sublabel; if (r.sub) n.sublabel = r.sub; const up = stack[stack.length - 1]; out.push([n, up?.n]); stack.push({ lead: r.lead, n }); }
  const used = new Set(out.map(([n]) => n.id).filter(Boolean)); let k = 1; for (const [n] of out) if (!n.id) { while (used.has('n' + k)) k++; n.id = 'n' + k; used.add(n.id); } for (const [n, up] of out) if (up) n.parent = up.id; d.nodes = out.map(([n]) => n); for (const id of Object.keys(d.links || {})) if (!used.has(id)) delete d.links[id]; return d;
}
