// What is probably wrong in a diagram, in words for the user. Nothing here stops anybody from saving.
// Every finding: {level: 1 wrong | 2 should be looked at | 3 a hint, text, ids: the objects to show, edge: index of an arrow}
import { plain } from './text.mjs';
import { linksOf } from './links.mjs';
import { TYPES, edgesOf, nameIn, nodesOf } from './diagram-edit.mjs';
import { bareLabel, flowStats, formColumn, inOrder, lanesOf, stepCodes, stepCols, stepRows, timeColumn } from './flow-table.mjs';

const short = (t, n = 42) => { t = String(t || '').replace(/\s+/g, ' ').trim(); return '"' + (t.length > n ? t.slice(0, n - 1).trim() + '…' : t || 'chưa đặt tên') + '"'; }, listed = (l, n = 5) => l.slice(0, n).join(', ') + (l.length > n ? ' và ' + (l.length - n) + ' mục khác' : '');
const groups = (list, key) => { const m = new Map(); for (const q of list) { const k = key(q); if (!k) continue; if (!m.has(k)) m.set(k, []); m.get(k).push(q); } return [...m.values()].filter((l) => l.length > 1); };
/* o.titles: names of the tabs of the project; a link to none of them is reported. */
function lostLinks(add, map, nameOf, o) { if (!o.titles) return; const known = new Set(o.titles.map(plain)); for (const [id, v] of Object.entries(map || {})) for (const q of linksOf(v)) if (q.to && !known.has(plain(q.to))) add(1, nameOf(id) + ' dẫn tới tab "' + q.to + '" không còn trong dự án', [id]); }

export function checkFlow(d, o = {}) {   // o: {titles, tables: ids of the database tables of the project}
  const out = [], add = (level, text, ids = [], more = {}) => out.push({ level, text, ids, ...more }), all = inOrder(d), edges = d.edges || [], codes = stepCodes(d), of = new Map(all.map((s) => [s.id, s])), N = (s) => 'Bước ' + short(s.label), n = (s) => 'bước ' + short(s.label);
  const ins = (id) => edges.filter((e) => e.to === id && of.has(e.from)), outs = (id) => edges.filter((e) => e.from === id && of.has(e.to)), num = (l) => listed(l.map((s) => codes[s.id]), 8);
  if (all.length > 1 && !edges.length) add(1, 'Các bước chưa có mũi tên nối', all.map((s) => s.id));
  else if (all.length > 1) {
    for (const s of all) if (!ins(s.id).length && !outs(s.id).length) add(1, N(s) + ' chưa nối với bước nào', [s.id]);
    const joined = all.filter((s) => ins(s.id).length || outs(s.id).length), first = joined[0]?.shape === 'terminator' && outs(joined[0].id).length ? joined[0] : null, starts = joined.filter((s) => s === first || !ins(s.id).length), ends = joined.filter((s) => !outs(s.id).length), walk = (from, next) => { const seen = new Set(from), todo = [...from]; while (todo.length) for (const id of next(todo.pop())) if (!seen.has(id)) { seen.add(id); todo.push(id); } return seen; };
    if (!starts.length) add(1, 'Không có bước bắt đầu: bước nào cũng có mũi tên đi vào'); else if (starts.length > 1) add(2, 'Lưu đồ có ' + starts.length + ' điểm bắt đầu: bước ' + num(starts), starts.map((s) => s.id)); else if (starts[0].shape !== 'terminator') add(3, N(starts[0]) + ' là bước đầu, nên dùng hình Bắt đầu hoặc kết thúc', [starts[0].id]);
    if (!ends.length) add(1, 'Không có bước kết thúc: bước nào cũng dẫn tới bước khác'); for (const s of ends) if (s.shape !== 'terminator') add(2, N(s) + ' không dẫn tới bước nào. Nếu là bước cuối, chọn hình Bắt đầu hoặc kết thúc', [s.id]);
    const seen = walk(starts.map((s) => s.id), (id) => outs(id).map((e) => e.to)), back = walk(ends.map((s) => s.id), (id) => ins(id).map((e) => e.from));
    const cut = starts.length ? joined.filter((s) => !seen.has(s.id)) : [], stuck = ends.length ? joined.filter((s) => !back.has(s.id)) : [], named = (l) => (l.length > 1 ? 'các bước ' + listed(l.map((s) => codes[s.id])) : n(l[0]));   // one line for a whole stretch, not one for each step
    if (cut.length) add(1, 'Từ bước bắt đầu không có đường nào tới ' + named(cut), cut.map((s) => s.id)); if (stuck.length) add(1, 'Từ ' + named(stuck) + ' không có đường nào tới bước kết thúc', stuck.map((s) => s.id));
  }
  for (const s of all) {
    const go = outs(s.id), same = groups(go, (e) => plain(e.label).trim());
    if (s.shape === 'decision') { if (go.length === 1) add(2, 'Bước quyết định ' + short(s.label) + ' chỉ có một nhánh ra', [s.id]); else if (go.length > 1) for (const e of go) if (!e.label) add(2, 'Nhánh từ ' + n(s) + ' tới ' + n(of.get(e.to)) + ' chưa ghi điều kiện', [s.id], { edge: edges.indexOf(e) }); for (const l of same) add(2, 'Bước ' + short(s.label) + ' có hai nhánh cùng ghi "' + l[0].label + '"', [s.id]); }
    else if (go.length > 1 && !same.length && go.filter((e) => e.variant !== 'dashed').length > 1) add(3, N(s) + ' có ' + go.length + ' mũi tên ra mà không phải bước quyết định', [s.id]);
  }
  for (const l of groups(edges, (e) => e.from + '>' + e.to)) if (of.has(l[0].from) && of.has(l[0].to)) add(2, 'Có hai mũi tên giống nhau từ ' + n(of.get(l[0].from)) + ' tới ' + n(of.get(l[0].to)), [l[0].from, l[0].to], { edge: edges.indexOf(l[1]) });
  for (const l of groups(all, (s) => plain(bareLabel(s.label)).trim())) add(2, 'Có ' + l.length + ' bước cùng tên ' + short(bareLabel(l[0].label)), l.map((s) => s.id));
  const own = all.map((s) => /^\s*(\d+(?:\.\d+)*[A-Za-z]?)[.)]\s+/.exec(s.label || '')?.[1]), some = own.filter(Boolean).length; for (const l of groups(all.filter((_, i) => own[i]), (s) => own[all.indexOf(s)])) add(2, 'Số bước ' + own[all.indexOf(l[0])] + ' bị dùng ' + l.length + ' lần', l.map((s) => s.id));
  if (some && some < all.length) { const l = all.filter((_, i) => !own[i]); add(3, l.length + ' bước chưa đánh số', l.map((s) => s.id)); } else if (some && new Set(own).size === own.length && own.every((v) => /^\d+$/.test(v)) && own.some((v, i) => i && +v < +own[i - 1])) add(3, 'Số bước không theo thứ tự từ trên xuống', []);
  for (const l of d.lanes || []) if (!all.some((s) => lanesOf(d, s).some((q) => q.id === l.id))) add(3, 'Làn ' + short(l.label) + ' chưa có bước nào', [], { lane: l.id });
  const cols = stepCols(d), rows = stepRows(d), time = timeColumn(d), form = formColumn(d); for (const c of cols) { if (c.k !== 'description' && c.k !== 'c:' + time && c.k !== 'c:' + form) continue; const i = cols.indexOf(c), blank = rows.filter((r) => !r.v[i].trim()); if (blank.length && blank.length < rows.length) add(3, blank.length + ' bước chưa ghi ' + c.label.charAt(0).toLowerCase() + c.label.slice(1) + ': ' + listed(blank.map((r) => codes[r.k]), 8), blank.map((r) => r.k)); }
  if (time) { const u = flowStats(d).unread; if (u.length) add(3, 'Chưa tính được thời gian của bước ' + listed(u.map((id) => codes[id]), 8) + ' (cần ghi số phút, giờ hoặc ngày)', u); }
  if (d.raci) for (const s of all) { const v = d.lanes.filter((l) => /A/.test(d.raci[s.id]?.[l.id] || '')); if (v.length > 1) add(2, N(s) + ' có ' + v.length + ' bộ phận cùng chịu trách nhiệm (A)', [s.id]); else if (!v.length) add(3, N(s) + ' chưa có bộ phận chịu trách nhiệm (A)', [s.id]); }
  if ((d.lanes || []).length > 8) add(3, 'Lưu đồ có ' + d.lanes.length + ' làn, nên tách thành nhiều quy trình để dễ đọc'); if (all.length > 30) add(3, 'Lưu đồ có ' + all.length + ' bước, nên chuyển một phần thành quy trình con');
  if (o.tables) for (const s of all) { const lost = (s.tables || []).filter((t) => !o.tables.includes(t)); if (lost.length) add(2, N(s) + ' nhắc tới bảng CSDL không còn trong dự án: ' + lost.join(', '), [s.id]); }
  lostLinks(add, d.links, (id) => N(of.get(id) || { label: id }), o); return out.sort((a, b) => a.level - b.level);
}

const keys = (a) => (a.key == null ? [] : Array.isArray(a.key) ? a.key : [a.key]);
export function checkErd(d, o = {}) {
  const out = [], add = (level, text, ids = [], more = {}) => out.push({ level, text, ids, ...more }), all = d.entities || [], of = new Map(all.map((t) => [t.id, t])), T = (t) => 'Bảng ' + short(t.label || t.id), base = (t) => plain(t).replace(/\(.*$/, '').replace(/\s+/g, ' ').trim().replace(/^(integer|int4)$/, 'int').replace(/^(numeric|number)$/, 'decimal').replace(/^int8$/, 'bigint');
  if (!all.length) add(1, 'Chưa có bảng nào'); for (const l of groups(all, (t) => t.id)) add(1, 'Có hai bảng trùng mã ' + l[0].id, [l[0].id]); for (const l of groups(all, (t) => plain(t.label).trim())) add(2, 'Có ' + l.length + ' bảng cùng tên ' + short(l[0].label), l.map((t) => t.id));
  for (const t of all) {
    const at = t.attributes || []; if (!String(t.label || '').trim()) add(1, 'Bảng ' + t.id + ' chưa có tên', [t.id]); if (!at.length) { add(2, T(t) + ' chưa có cột nào', [t.id]); continue; } if (at.some((a) => !String(a.name || '').trim())) add(1, T(t) + ' có cột chưa đặt tên', [t.id]);
    for (const l of groups(at, (a) => plain(a.name).trim())) add(1, T(t) + ' có hai cột cùng tên "' + l[0].name + '"', [t.id]); if (!at.some((a) => keys(a).includes('pk'))) add(at.filter((a) => keys(a).includes('fk')).length > 1 ? 3 : 2, T(t) + ' chưa có khóa chính', [t.id]);
    for (const a of at) if (keys(a).includes('fk') || a.references) {
      const k = String(a.references || '').indexOf('.'), q = of.get(String(a.references || '').slice(0, k)), c = q?.attributes?.find((x) => x.name === String(a.references).slice(k + 1)), who = t.label + '.' + a.name; if (!a.references) { add(1, who + ': khóa ngoại chưa chọn cột tham chiếu', [t.id]); continue; } if (!c) { add(1, who + ': cột tham chiếu "' + a.references + '" không còn tồn tại', [t.id]); continue; }
      if (!keys(c).some((x) => x === 'pk' || x === 'uk')) add(2, who + ' tham chiếu tới ' + q.label + '.' + c.name + ', cột này không phải khóa chính hay khóa duy nhất', [t.id, q.id]); if (a.type && c.type && base(a.type) !== base(c.type)) add(2, who + ' kiểu ' + a.type + ', khác kiểu ' + c.type + ' của ' + q.label + '.' + c.name, [t.id, q.id]);
    }
  }
  const typed = all.flatMap((t) => (t.attributes || []).map((a) => [t, a])), blank = typed.filter(([, a]) => !a.type); if (blank.length && blank.length < typed.length) add(3, blank.length + ' cột chưa ghi kiểu dữ liệu: ' + listed(blank.map(([t, a]) => t.label + '.' + a.name)), [...new Set(blank.map(([t]) => t.id))]);
  if (all.length > 1) for (const t of all) if (!(d.relationships || []).some((r) => r.from === t.id || r.to === t.id) && !all.some((q) => (q.attributes || []).some((a) => String(a.references || '').startsWith(t.id + '.') || (q === t && a.references)))) add(3, T(t) + ' chưa có quan hệ với bảng nào', [t.id]);
  lostLinks(add, d.links, (id) => T(of.get(id) || { label: id }), o); return out.sort((a, b) => a.level - b.level);
}

export function checkFree(d, o = {}) {
  const out = [], add = (level, text, ids = [], more = {}) => out.push({ level, text, ids, ...more }), known = o.titles && new Set(o.titles.map(plain));
  (d.pages || []).forEach((p, page) => {
    const on = d.pages.length > 1 ? ' (trang ' + p.name + ')' : '', loose = (p.edges || []).filter((e) => !e.off && (e.a?.shape ? 1 : 0) + (e.b?.shape ? 1 : 0) === 1); if (loose.length) add(3, loose.length + ' đường nối mới gắn một đầu vào hình' + on, loose.map((e) => e.id), { page });
    for (const s of p.shapes || []) if (known) { if (s.type === 'embed' && !(s.src && known.has(plain(s.src)))) add(1, s.src ? 'Khối nhúng trỏ tới tab "' + s.src + '" không còn trong dự án' + on : 'Khối nhúng chưa chọn sơ đồ' + on, [s.id], { page }); for (const q of linksOf(s.type === 'embed' ? null : s.link)) if (q.to && !known.has(plain(q.to))) add(1, 'Hình ' + short(s.text) + ' dẫn tới tab "' + q.to + '" không còn trong dự án' + on, [s.id], { page }); }
    for (const l of groups((p.shapes || []).filter((s) => s.type !== 'embed'), (s) => (s.w > 0 ? [s.type, s.x, s.y, s.w, s.h, s.text].join('|') : ''))) add(2, 'Có ' + l.length + ' hình giống hệt nhau nằm chồng lên nhau: ' + short(l[0].text) + on, l.map((s) => s.id), { page });
    if (o.chart) for (const s of (p.shapes || []).filter((q) => q.type === 'chart')) for (const w of o.chart(s)) if (w.level < 3) add(w.level, 'Biểu đồ ' + short(s.text || '') + ': ' + w.text + (w.from ? ' (' + w.from + ')' : '') + on, [s.id], { page });
  }); return out.sort((a, b) => a.level - b.level);
}

export function checkDia(d, o = {}) {
  const out = [], add = (level, text, ids = [], more = {}) => out.push({ level, text, ids, ...more }), nodes = nodesOf(d), t = TYPES[d.diagram_type], name = (id) => 'Đối tượng ' + short(nameIn(d, id)); if (!nodes.length) add(1, 'Sơ đồ chưa có đối tượng nào');
  if (t?.edges && nodes.length > 1) { const e = edgesOf(d), alone = nodes.filter((n) => !e.some((q) => q.from === n.id || q.to === n.id)); if (alone.length && alone.length < nodes.length) for (const n of alone.slice(0, 8)) add(3, name(n.id) + ' chưa nối với đối tượng nào', [n.id]); }
  for (const l of groups(nodes, (n) => plain(nameIn(d, n.id)).trim())) if (d.diagram_type !== 'timeline' && d.diagram_type !== 'waterfall') add(3, 'Có ' + l.length + ' đối tượng cùng tên ' + short(nameIn(d, l[0].id)), l.map((n) => n.id));
  lostLinks(add, d.links, name, o); return out.sort((a, b) => a.level - b.level);
}
