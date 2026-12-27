// What a drawing holds as tables, for Excel and Word.
import { parseNum } from './text.mjs';
import { normFree } from './free.mjs';
import { SMART } from './smart.mjs';
import { CHART } from './charts.mjs';

const asCell = (v) => { const t = String(v ?? '').trim(); return /^[-−(]?\d[\d.,]*\)?$/.test(t) && parseNum(t) !== null ? parseNum(t) : t; };   // figures reach Excel as numbers
export function freeTables(d) {   // the data behind charts and self-building diagrams, then the database tables drawn on the pages
  const out = [], fields = []; for (const p of normFree(d).pages) for (const s of p.shapes) {
    if (s.type === 'erd') { (s.attrs || []).forEach((a, i) => fields.push([s.text || s.id, i + 1, a.name, a.type, a.key ? a.key.toUpperCase() : '', [a.note, a.who && 'Người nhập: ' + a.who, a.ex && 'Ví dụ: ' + a.ex, a.use && 'Dùng cho: ' + a.use].filter(Boolean).join('\n')])); continue; }
    if (s.type !== 'chart' && s.type !== 'smart') continue; const k = s.type === 'chart' ? CHART[s.chart] : SMART[s.gen]; if (!k) continue; const name = String(s.text || '').split('\n')[0].trim() || k.name;
    if (k.data === 'outline') { const lines = String(s.data?.text || '').split('\n').filter((l) => l.trim()), deep = lines.map((l) => Math.floor(/^[\t ]*/.exec(l)[0].replace(/\t/g, '  ').length / 2)), n = Math.max(0, ...deep) + 1; if (lines.length) out.push({ name, title: name, cols: Array.from({ length: n }, (_, i) => ({ label: 'Cấp ' + (i + 1), width: 34 })), rows: lines.map((l, i) => Array.from({ length: n }, (_, c) => (c === deep[i] ? l.trim().replace(/^[-+•*]\s+/, '') : ''))) }); continue; }
    const rows = (s.data?.rows || []).filter((r) => r.some((v) => String(v ?? '').trim())); if (!rows.length) continue; const heads = k.cols ? k.cols.map((c) => (typeof c === 'string' ? c : c.label)) : rows[0].map((v, i) => String(v || (i ? 'Cột ' + (i + 1) : ''))); out.push({ name, title: name, cols: heads.map((h, i) => ({ label: h, width: i ? 18 : 32 })), rows: (k.cols ? rows : rows.slice(1)).map((r) => heads.map((_, i) => asCell(r[i]))) });
  }
  if (fields.length) out.push({ name: 'Từ điển dữ liệu', title: d.meta?.title || 'Bảng dữ liệu', cols: [{ label: 'Bảng', width: 24 }, { label: 'STT', width: 7 }, { label: 'Cột', width: 26 }, { label: 'Kiểu', width: 18 }, { label: 'Khóa', width: 9, look: 'center' }, { label: 'Ghi chú', width: 46 }], rows: fields }); return out;
}
