// Finding and replacing text in any kind of document. Text is recognised by the name of the entry that holds it, so new
// kinds of diagram need nothing here; ids, colours, links and settings are never touched.
import { renameColumn } from './erd-table.mjs';

const WHAT = { label: 'Tên', sublabel: 'Dòng phụ', title: 'Tiêu đề', subtitle: 'Phụ đề', description: 'Mô tả', detail: 'Chi tiết', text: 'Chữ', name: 'Tên', note: 'Ghi chú', system: 'Hệ thống', service: 'Dịch vụ', group: 'Nhóm', tag: 'Nhãn', unit: 'Đơn vị', default: 'Mặc định', parameters: 'Tham số', returns: 'Kết quả', value: 'Giá trị', descriptionTitle: 'Tên cột mô tả',
  company: 'Đơn vị ban hành', code: 'Mã tài liệu', owner: 'Bộ phận chủ trì', purpose: 'Mục đích', scope: 'Phạm vi', terms: 'Định nghĩa', refs: 'Tài liệu liên quan', role: 'Chức danh' };
const PART = { lanes: 'Làn', stages: 'Giai đoạn', columns: 'Cột', entries: 'Chú giải', boundaries: 'Khung', segments: 'Đoạn', edges: 'Đường nối', connections: 'Đường nối', flows: 'Đường nối', transitions: 'Đường nối', messages: 'Thông điệp', relationships: 'Quan hệ', attributes: 'Cột dữ liệu', methods: 'Thao tác', info: 'Thông tin tài liệu', notes: 'Nhận xét' };
const LISTS = new Set(['rows', 'cells', 'tables', 'tags', 'items', 'lines']);   // text directly inside these, however deep
const SKIP = new Set(['links', 'link', 'raci', 'backdrop', 'src', 'img', 'layers', 'opts', 'output', 'locale', 'timezone', 'evidence', 'quality_profile', 'wraps', 'mainPath']);
/* Every text of a document: {path, text, what, ids: objects to show, edge, lane, page}, in reading order. */
export function textsOf(kind, d) {
  const out = [], isTable = kind === 'erd' || d?.diagram_type === 'class';
  const walk = (v, path, at) => {
    const key = path[path.length - 1];
    if (typeof v === 'string') {
      const inList = path.some((k) => LISTS.has(k)), named = typeof key === 'string' && WHAT[key], type = key === 'type' && path.includes('attributes') && (isTable || kind === 'free'); if (!v || !(inList || named || type)) return;
      const part = [...path].reverse().find((k) => PART[k]); out.push({ path, text: v, what: path[0] === 'meta' && key === 'title' ? 'Tiêu đề sơ đồ' : type ? 'Kiểu dữ liệu' : path.includes('cells') ? 'Cột phụ' : part ? PART[part] + (part === 'info' || part === 'attributes' ? ': ' + (part === 'info' ? (WHAT[key] || '').toLowerCase() : key === 'name' ? 'tên' : (WHAT[key] || '').toLowerCase()) : '') : WHAT[key] || 'Nội dung', ...at }); return;
    }
    if (!v || typeof v !== 'object') return;
    if (Array.isArray(v)) { v.forEach((q, i) => { const own = { ...at }; if (key === 'pages' && kind === 'free') own.page = i; else if (key === 'lanes' && q?.id) own.lane = q.id; else if (q && typeof q === 'object' && !Array.isArray(q) && !['columns', 'layers', 'notes', 'attributes', 'methods'].includes(key)) { if (kind === 'flow' && key === 'edges') { own.edge = i; own.ids = [q.from, q.to]; } else if (q.id) own.ids = [q.id]; } else if (key === 'notes' && q?.at) own.ids = [q.at]; walk(q, [...path, i], own); }); return; }
    for (const [k, q] of Object.entries(v)) if (!SKIP.has(k)) walk(q, [...path, k], at);
  };
  walk(d, [], { ids: [] }); return out;
}
const MARK = /\p{M}/gu, units = (t) => String(t).match(/\P{M}\p{M}*|\p{M}+/gsu) || [], WORD = /[\p{L}\p{N}_]/u;
const bare = (u) => u.normalize('NFD').replace(MARK, '').toLowerCase().replace(/đ/g, 'd');
/* Places of q in a text: [[start, end]]. Small letters find capitals; without accents in q, accents do not matter. o: {exact, word} */
export function matchText(text, q, o = {}) {
  const loose = !o.exact && ![...units(q)].some((u) => bare(u) !== u.normalize('NFC').toLowerCase()), fold = (u) => (o.exact ? u.normalize('NFC') : loose ? bare(u) : u.normalize('NFC').toLowerCase());
  const want = units(q).map(fold), have = units(text); if (!want.length || want.length > have.length) return []; const h = have.map(fold), at = [0]; for (const u of have) at.push(at[at.length - 1] + u.length); const out = [];
  for (let i = 0; i + want.length <= h.length; i++) { let n = 0; while (n < want.length && h[i + n] === want[n]) n++; if (n < want.length) continue; if (o.word && ((i && WORD.test(have[i - 1]) && WORD.test(have[i])) || (i + n < have.length && WORD.test(have[i + n]) && WORD.test(have[i + n - 1])))) continue; out.push([at[i], at[i + n]]); i += n - 1; }
  return out;
}
export const findText = (kind, d, q, o) => textsOf(kind, d).map((p) => ({ ...p, spans: matchText(p.text, q, o) })).filter((p) => p.spans.length);
/* Replaces in place; only: the paths to change (all when left out). Returns how many times. A renamed column keeps the keys that point to it. */
export function replaceText(kind, d, q, to, o = {}, only) {
  const keep = only && new Set(only.map((p) => p.join('\u0000'))); let n = 0;
  for (const p of findText(kind, d, q, o)) {
    if (keep && !keep.has(p.path.join('\u0000'))) continue; let next = '', from = 0; for (const [a, b] of p.spans) { next += p.text.slice(from, a) + to; from = b; } next += p.text.slice(from); if (next === p.text) continue;
    const last = p.path[p.path.length - 1], box = p.path.slice(0, -1).reduce((v, k) => v[k], d); if (kind === 'erd' && last === 'name' && p.path[2] === 'attributes') { const t = d.entities[p.path[1]]; if (!next.trim() || t.attributes.some((a) => a !== box && a.name === next.trim())) continue; renameColumn(d, t, box, next.trim()); } else { if (!next.trim() && ['label', 'name'].includes(last) && p.path.length > 1 && !p.edge && !/edges|connections|flows|transitions|messages|relationships/.test(String(p.path[0]))) continue; box[last] = next; }
    n += p.spans.length;
  } return n;
}
