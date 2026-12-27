// What is known about a document besides its drawing: who issued it, its number, its dates, who made, checked and approved it.
/* What is kept about a document besides its drawing: data.info. People are {name, role, date}. */
export const INFO = [
  ['company', 'Đơn vị ban hành', 'text'], ['code', 'Mã tài liệu', 'text', 'ví dụ QT-KT-01'], ['version', 'Lần ban hành', 'text', 'ví dụ 01'], ['effective', 'Ngày hiệu lực', 'text', 'ngày/tháng/năm'],
  ['status', 'Trạng thái', 'list', ['Nháp', 'Chờ duyệt', 'Đã duyệt', 'Hết hiệu lực']], ['owner', 'Bộ phận chủ trì', 'text'], ['review', 'Rà soát lại sau (tháng)', 'number'],
  ['purpose', 'Mục đích', 'long'], ['scope', 'Phạm vi áp dụng', 'long'], ['terms', 'Định nghĩa, từ viết tắt', 'long', 'mỗi dòng một mục'], ['refs', 'Tài liệu liên quan', 'long', 'mỗi dòng một tài liệu'],
  ['made', 'Người lập', 'person'], ['checked', 'Người kiểm tra', 'person'], ['approved', 'Người duyệt', 'person'],
];
export function cleanInfo(v) {   // only known entries with something in them; undefined when nothing is left
  const src = v && typeof v === 'object' ? v : {}, out = {}; for (const [k, , kind] of INFO) { const q = src[k]; if (kind === 'person') { const p = {}; for (const f of ['name', 'role', 'date']) { const t = String(q?.[f] ?? '').trim().slice(0, 200); if (t) p[f] = t; } if (Object.keys(p).length) out[k] = p; } else { const t = String(typeof q === 'number' || typeof q === 'string' ? q : '').trim().slice(0, 8000); if (t) out[k] = t; } } return Object.keys(out).length ? out : undefined;
}
export function readDate(text) { const m = /^\s*(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})\s*$/.exec(String(text || '')) || (/^\s*(\d{4})-(\d{1,2})-(\d{1,2})/.exec(String(text || '')) || []).map((v, i, a) => [a[0], a[3], a[2], a[1]][i]); if (!m?.[1]) return null; const d = new Date(+m[3], +m[2] - 1, +m[1]); return d.getMonth() === +m[2] - 1 && d.getDate() === +m[1] ? d : null; }
export function reviewDate(info) { const d = readDate(info?.effective), n = parseInt(info?.review, 10); return d && n > 0 ? new Date(d.getFullYear(), d.getMonth() + n, d.getDate()) : null; }
export const dayText = (d) => String(d.getDate()).padStart(2, '0') + '/' + String(d.getMonth() + 1).padStart(2, '0') + '/' + d.getFullYear();
