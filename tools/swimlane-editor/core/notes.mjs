// Comments on a diagram: data.notes = [{id, at: the object it is about, page: of a drawing, text, by, when, done, re: [{text, by, when}]}].
// They stay in the project and are left out of every export.
const short = (v, n) => String(typeof v === 'string' || typeof v === 'number' ? v : '').trim().slice(0, n);
function one(n) { const text = short(n?.text, 4000); if (!text) return null; const when = short(n.when, 30), by = short(n.by, 80); return { text, ...(by ? { by } : {}), ...(Number.isNaN(Date.parse(when)) ? {} : { when }) }; }
export function cleanNotes(v) {   // undefined when there is none
  const used = new Set(), out = []; for (const n of Array.isArray(v) ? v : []) {
    const q = one(n); if (!q) continue; let id = /^[\w-]{1,40}$/.test(n.id) && !used.has(n.id) ? n.id : ''; for (let i = 1; !id; i++) if (!used.has('g' + i)) id = 'g' + i; used.add(id);
    const at = short(n.at, 120), page = short(n.page, 60), re = (Array.isArray(n.re) ? n.re : []).map(one).filter(Boolean); out.push({ id, ...(at ? { at } : {}), ...(page ? { page } : {}), ...q, ...(n.done ? { done: true } : {}), ...(re.length ? { re } : {}) });
  } return out.length ? out : undefined;
}
export function putNote(d, note) { const list = cleanNotes([...(d.notes || []), { ...note, id: '' }]); d.notes = list; return list[list.length - 1].id; }
export const openNotes = (d) => (cleanNotes(d?.notes) || []).filter((n) => !n.done);
/* The marks on a picture: one bubble for each object with open comments. boxOf(id) -> {x, y, width, height, slim}; k: how much larger than drawn */
export function noteMarks(list, boxOf, k = 1) {
  const by = new Map(); for (const n of list || []) if (!n.done && n.at) by.set(n.at, (by.get(n.at) || 0) + 1); let out = '';
  for (const [id, n] of by) { const b = boxOf(id); if (!b) continue; const x = b.x + (b.slim ? b.width * .22 : 0) - 7 * k, y = b.y + (b.slim ? b.height * .22 : 0) - 11 * k; out += `<g data-nt="${String(id).replace(/[^\w:-]/g, '')}" transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${k.toFixed(2)})" style="cursor:pointer"><path d="M4 0H18a4 4 0 0 1 4 4V11a4 4 0 0 1 -4 4H10L5 19V15H4a4 4 0 0 1 -4 -4V4a4 4 0 0 1 4 -4Z" fill="#f59e0b" stroke="#ffffff" stroke-width="1.5"/>${n > 1 ? `<text x="11" y="11" font-size="9.5" font-weight="700" text-anchor="middle" fill="#ffffff" style="fill:#ffffff;font-family:Arial,sans-serif">${n}</text>` : '<path d="M5.5 7.5h.01M11 7.5h.01M16.5 7.5h.01" stroke="#ffffff" stroke-width="2.2" stroke-linecap="round"/>'}</g>`; } return out;
}
