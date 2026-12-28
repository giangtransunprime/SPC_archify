// Text and value helpers shared by the drawing code, the editor and the MCP server. No DOM here: the browser hands in
// an exact text measure with setMeasure, everything else uses the estimate below.
export const FONT = '-apple-system, BlinkMacSystemFont, "SF Pro Text", "Helvetica Neue", Arial, sans-serif';
export const MONO = 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
export const xesc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const NARROW = /[iljtfrI.,:;'|!()[\] ]/, WIDE = /[mwMWĐ@%–]/;
let measure = (text, fs, bold) => {
  let n = 0; for (const c of String(text).normalize('NFC')) n += NARROW.test(c) ? 0.31 : WIDE.test(c) ? 0.86 : c >= 'A' && c <= 'Z' ? 0.68 : /[⺀-鿿가-힯]/.test(c) ? 1 : 0.55;
  return n * fs * (bold ? 1.06 : 1);
};
export const setMeasure = (fn) => { measure = fn; wraps.clear(); };
export const textWidth = (text, fs, bold) => measure(String(text ?? ''), fs, bold);
const wraps = new Map();
export function wrapText(text, maxW, fs, bold) {   // lines that fit maxW; a word longer than a line is cut
  const key = maxW + '|' + fs + '|' + (bold ? 1 : 0) + '|' + text; let lines = wraps.get(key); if (lines) return lines; lines = [];
  for (const para of String(text ?? '').split('\n')) {
    let cur = '';
    for (let word of para.split(/\s+/).filter(Boolean)) {
      const next = cur ? cur + ' ' + word : word; if (measure(next, fs, bold) <= maxW) { cur = next; continue; }
      if (cur) lines.push(cur);
      while (measure(word, fs, bold) > maxW && word.length > 1) { let n = word.length - 1; while (n > 1 && measure(word.slice(0, n), fs, bold) > maxW) n--; lines.push(word.slice(0, n)); word = word.slice(n); }
      cur = word;
    }
    lines.push(cur);
  }
  if (wraps.size > 4000) wraps.clear(); wraps.set(key, lines); return lines;
}
export function cutText(text, maxW, fs, bold) { text = String(text ?? ''); if (measure(text, fs, bold) <= maxW) return text; let n = text.length; while (n > 1 && measure(text.slice(0, n) + '…', fs, bold) > maxW) n--; return text.slice(0, n) + '…'; }

/* Files come from anywhere, so nothing in them goes into the markup unchecked: a colour must look like a colour, a
   number must be a number, an id must be an id. */
const NAMED = /^(transparent|none|white|black|red|green|blue|gray|grey|orange|yellow|purple|pink|brown|cyan|magenta|navy|teal|gold|silver|maroon|olive|lime|aqua|coral|salmon|indigo|violet|beige|ivory|khaki|crimson|tomato|turquoise|lavender|plum|orchid|tan|snow|linen|wheat|azure|lightgray|lightgrey|darkgray|darkgrey|lightblue|darkblue|lightgreen|darkgreen|lightyellow|dodgerblue|steelblue|slategray|slategrey|dimgray|dimgrey|whitesmoke|gainsboro)$/i;
export const isColor = (v) => typeof v === 'string' && (/^#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(v) || /^rgba?\([\d\s.,%/]+\)$/i.test(v) || /^hsla?\([\d\s.,%/a-z]+\)$/i.test(v) || NAMED.test(v));
export const color = (v, fallback) => (isColor(v) ? v : fallback);
export const num = (v, fallback, lo = -Infinity, hi = Infinity) => { const n = typeof v === 'number' ? v : parseFloat(v); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : fallback; };
export const r2 = (v) => Math.round(v * 100) / 100;
export const safeSrc = (v) => (typeof v === 'string' && /^data:image\/(png|jpe?g|gif|webp|svg\+xml|bmp|avif)[;,]/i.test(v) ? v : '');   // pictures are carried inside the file, never fetched

// ---------- colours ----------
export const HUES = ['#2563eb', '#16a34a', '#d97706', '#dc2626', '#7c3aed', '#0891b2', '#db2777', '#64748b'];
export const SOFTS = ['#dbeafe', '#dcfce7', '#fef3c7', '#fee2e2', '#ede9fe', '#cffafe', '#fce7f3', '#e2e8f0'];
const rgbOf = (c) => { const h = String(c).replace('#', ''), f = h.length === 3 ? [...h].map((x) => x + x).join('') : h.slice(0, 6); return /^[0-9a-f]{6}$/i.test(f) ? [0, 2, 4].map((i) => parseInt(f.slice(i, i + 2), 16)) : null; };
export const mix = (a, b, t) => { const p = rgbOf(a), q = rgbOf(b); return p && q ? '#' + p.map((v, i) => Math.round(v + (q[i] - v) * t).toString(16).padStart(2, '0')).join('') : a; };
export const inkOn = (fill) => { const c = rgbOf(fill); if (!c) return '#1d1d1f'; const l = c.map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * l[0] + 0.7152 * l[1] + 0.0722 * l[2] > 0.42 ? '#1d1d1f' : '#ffffff'; };   // readable text colour on a fill

// ---------- numbers as people write them ----------
export function parseNum(v) {   // 1.234.567,5 | 1,234,567.5 | (1.200) | 12% | 1,2 tỷ
  if (typeof v === 'number') return Number.isFinite(v) ? v : null; let s = String(v ?? '').trim(); if (!s) return null;
  let k = 1; const unit = /(tỷ|tỉ|triệu|tr|nghìn|ngàn|k|%)\s*$/i.exec(s); if (unit) { const u = unit[1].toLowerCase(); k = /^t[ỷỉ]$/.test(u) ? 1e9 : /^tr/.test(u) ? 1e6 : u === '%' ? 0.01 : 1e3; s = s.slice(0, unit.index); }
  const neg = /^\(.*\)$/.test(s.trim()) || /^[-−]/.test(s.trim()); s = s.replace(/[^\d.,]/g, ''); if (!/\d/.test(s)) return null;
  const dot = s.lastIndexOf('.'), com = s.lastIndexOf(',');
  if (dot >= 0 && com >= 0) s = dot > com ? s.replace(/,/g, '') : s.replace(/\./g, '').replace(',', '.');
  else if (com >= 0) s = (s.match(/,/g).length > 1 || /^\d{1,3},\d{3}$/.test(s)) ? s.replace(/,/g, '') : s.replace(',', '.');
  else if (dot >= 0 && (s.match(/\./g).length > 1 || /^\d{1,3}\.\d{3}$/.test(s))) s = s.replace(/\./g, '');
  const n = parseFloat(s); return Number.isFinite(n) ? (neg ? -n : n) * k : null;
}
export function fmtNum(v, digits) {   // Vietnamese grouping: 1.234.567,5
  if (v === null || v === undefined || !Number.isFinite(v)) return ''; const d = digits ?? (Math.abs(v) >= 100 || Number.isInteger(v) ? 0 : Math.abs(v) >= 10 ? 1 : 2);
  const [a, b] = Math.abs(v).toFixed(d).split('.'); const f = b ? b.replace(/0+$/, '') : ''; return (v < 0 && +Math.abs(v).toFixed(d) ? '−' : '') + a.replace(/\B(?=(\d{3})+(?!\d))/g, '.') + (f ? ',' + f : '');
}
export const plain = (t) => String(t ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd');   // for searching without accents
/* What the editor keeps in a document and archify's schemas do not know: links to other tabs, facts about the document, who does what, review notes, switches of the picture. */
export const OWN = ['links', 'info', 'raci', 'notes', 'opts'];
export function stripOwn(d) { for (const k of OWN) delete d[k]; return d; }
