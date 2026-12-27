// Links from an object to another diagram of the project, and blocks that show another diagram inside a drawing page.
// No browser is needed here: the editor, the exported pages and the MCP server read and draw them the same way.
import { FONT, color, cutText, num, r2, xesc } from './text.mjs';

export const KIND_ICON = {   // 16 x 16, drawn with lines; by kind of tab, or by diagram type for the tabs archify draws
  flow: '<rect x="2" y="2.500" width="12" height="11" rx="1.500"/><path d="M6 2.500v11M10 2.500v11"/><path d="M3.300 5.500h1.400M7.300 8h1.400M11.300 10.500h1.400" stroke-width="2.200"/>',
  erd: '<rect x="2" y="2.500" width="12" height="11" rx="1.500"/><path d="M2 6h12M2 9.700h12M6.500 6v7.500"/>',
  free: '<rect x="2" y="2" width="7" height="7" rx="1.200"/><circle cx="10.700" cy="10.700" r="3.300"/>',
  architecture: '<rect x="1.800" y="2.200" width="5.400" height="4.200" rx="1"/><rect x="8.800" y="9.600" width="5.400" height="4.200" rx="1"/><path d="M4.500 6.400v5.300h4.300M7.200 4.300h4.300v5.300"/>',
  workflow: '<rect x="2" y="2.500" width="12" height="11" rx="1.500"/><path d="M2 8h12"/><path d="M4.300 5.300h2.400M9.300 10.800h2.400" stroke-width="2.200"/>',
  sequence: '<path d="M4 2v12M12 2v12" stroke-dasharray="2 1.600"/><path d="M4 5.500h7.300M9.700 3.700l1.900 1.800-1.900 1.800M12 10.500H4.700M6.300 8.700l-1.900 1.800 1.900 1.800"/>',
  dataflow: '<circle cx="3.600" cy="8" r="1.900"/><circle cx="12.400" cy="3.900" r="1.900"/><circle cx="12.400" cy="12.100" r="1.900"/><path d="M5.400 7.200l5.200-2.500M5.400 8.800l5.200 2.500"/>',
  lifecycle: '<path d="M12.900 9.200A5.200 5.200 0 1 1 11.600 4.300"/><path d="M12.300 1.800v3h-3"/>',
  class: '<rect x="2.500" y="2" width="11" height="12" rx="1.500"/><path d="M2.500 5.500h11M2.500 9.700h11"/>',
  tree: '<rect x="5.400" y="1.800" width="5.200" height="3.600" rx=".9"/><rect x="1.400" y="10.600" width="4.600" height="3.600" rx=".9"/><rect x="10" y="10.600" width="4.600" height="3.600" rx=".9"/><path d="M8 5.400V8M3.700 10.600V8h8.600v2.600"/>',
  timeline: '<path d="M1.500 8h13M4 8V3.800M8.300 8v4.200M12.600 8V3.800"/><g fill="currentColor"><circle cx="4" cy="8" r="1.500"/><circle cx="8.300" cy="8" r="1.500"/><circle cx="12.600" cy="8" r="1.500"/></g>',
  waterfall: '<path d="M2.200 3.500h5M5 8h5.500M8.500 12.500h5.300" stroke-width="2.600"/>',
  unknown: '<circle cx="8" cy="8" r="6"/><path d="M6.200 6.400a1.800 1.800 0 1 1 2.600 1.600c-.6.300-.8.600-.8 1.200M8 11.400v.1"/>',
};
export const kindIconOf = (kind, type) => KIND_ICON[kind] || KIND_ICON[type] || KIND_ICON.unknown;

// ---------- links ----------
/* A link is stored in the shortest form that says it: 'Mua hàng' | {to, how, at} | {url, text} | a list of those.
   to   title of the tab it leads to
   how  'tab' goes to that tab; otherwise the diagram opens in a window on top of the page
   at   id, or list of ids, of the objects to show there
   url  a web page, a mail address or a file on this computer; text is the name to show for it */
export function safeUrl(v) {   // the address in full, or '' when it cannot or must not be opened (scripts, files on other computers)
  let t = String(v ?? '').trim().replace(/^["'<\u201c]+|["'>\u201d]+$/g, ''); if (!t || t.length > 2000 || /[\x00-\x1f]/.test(t)) return ''; const path = (p) => encodeURI(p).replace(/#/g, '%23').replace(/\?/g, '%3F');
  if (/^[a-z]:[\\/]/i.test(t)) t = 'file:///' + path(t.replace(/\\/g, '/')); else if (/^\/[^/]/.test(t)) t = 'file://' + path(t); else if (/^[^\s@:/]+@[^\s@:/]+\.[^\s@:/]+$/.test(t)) t = 'mailto:' + t; else if (!/^tel:/i.test(t) && /^[\w.-]+:\d+(\/|$)/.test(t)) t = 'http://' + t; else if (!/^[a-z][a-z0-9+.-]*:/i.test(t)) { if (!/^[^\s/\\]+\.[^\s/\\.]{2,}(\/.*)?$/.test(t) || /^[^/]*\.(xlsx?|xlsm|docx?|pptx?|pdf|csv|txt|png|jpe?g|zip)$/i.test(t)) return ''; t = 'https://' + t; }   // a bare file name says nothing about where the file is
  if (!/^(https?|mailto|tel|file):/i.test(t)) return ''; try { const u = new URL(t); return u.protocol === 'file:' && u.host ? '' : u.href; } catch { return ''; }
}
export function linksOf(v) {   // always a list of {to, how, at: []}, or {url, text} with an empty "to"
  const out = [];
  for (const it of Array.isArray(v) ? v : [v]) {
    const q = typeof it === 'string' ? (/^(https?:\/\/|mailto:|file:\/\/)/i.test(it.trim()) ? { url: it } : { to: it }) : it && typeof it === 'object' ? it : {};
    if (q.url !== undefined) { const url = safeUrl(q.url); if (url && !out.some((o) => o.url === url)) out.push({ to: '', how: '', at: [], url, text: String(q.text ?? '').trim().slice(0, 200) }); continue; }
    const to = typeof q.to === 'string' ? q.to.trim() : '', at = (Array.isArray(q.at) ? q.at : [q.at]).filter((x) => (typeof x === 'string' && x) || Number.isFinite(x)).map(String);
    if (to && !out.some((o) => o.to === to && String(o.at) === String(at))) out.push({ to, how: q.how === 'tab' ? 'tab' : '', at });
  }
  return out;
}
export function packLinks(list) {   // the form to store; undefined when there is no link
  const all = linksOf(list).map(({ to, how, at, url, text }) => (url ? { url, ...(text ? { text } : {}) } : how || at.length ? { to, ...(how ? { how } : {}), ...(at.length ? { at: at.length > 1 ? at : at[0] } : {}) } : to)); return all.length > 1 ? all : all[0];
}
export const mapLinks = (v, fn) => packLinks(linksOf(v).map((q) => (q.url ? q : { ...q, to: String(fn(q.to) || '') })));
export function setLinks(d, id, v) {   // for the kinds that keep links in d.links {object id: link}
  const p = packLinks(v); d.links ||= {}; if (p) d.links[id] = p; else delete d.links[id]; if (!Object.keys(d.links).length) delete d.links;
}
export const relinkMap = (d, fn) => { for (const k of Object.keys(d.links || {})) setLinks(d, k, mapLinks(d.links[k], fn)); };
export const linkMap = (d) => Object.fromEntries(Object.entries(d.links || {}).map(([k, v]) => [k, linksOf(v)]).filter(([, l]) => l.length));

// ---------- blocks that show another diagram ----------
/* A shape of type 'embed': {src: title of the tab, view: '' picture | 'card' | 'name', fit: '' whole diagram | 'w' full width from the top, oy: how far down (0 to 1), page, text: other caption}.
   The picture is never stored. Whoever draws the page looks the tab up and hands over q:
   {title, label, color, icon, note, lost, loop, wait, bad, live, pic: {w, h, vb, inner} or {w, h, vb, node}}
   node: the page fills in the image itself (the editor keeps it from one redraw to the next); live: an exported page draws it when it opens */
export const EMBED_HEAD = 28, EMBED_VIEWS = [['', 'Khung hình'], ['card', 'Thẻ có biểu tượng'], ['name', 'Chỉ tên']], EMBED_FITS = [['', 'Cả sơ đồ'], ['w', 'Vừa chiều rộng, từ trên xuống']];
export const embedsOf = (doc) => (doc.pages || [doc]).flatMap((p) => (p.shapes || []).filter((s) => s && s.type === 'embed'));
export const embedKey = (s) => String(s.src || '').trim().toLowerCase() + '|' + Math.trunc(num(s.page, 0, 0, 999));
export function embedSize(pic, view) {   // a size that suits the picture
  if (view === 'card') return { w: 250, h: 60 }; if (view === 'name') return { w: 220, h: 34 };
  const w = num(pic?.w, 640, 1), h = num(pic?.h, 420, 1), k = Math.min(1, 560 / w, 560 / h); return { w: Math.round(Math.max(260, w * k + 16) / 10) * 10, h: Math.round(Math.max(150, h * k + EMBED_HEAD + 14) / 10) * 10 };
}
export function scopeIds(inner, pre) {   // two pictures on one page must not share ids: each gets its own prefix (exported pages carry this function as text)
  return String(inner || '').replace(/<[A-Za-z](?:[^>"']|"[^"]*"|'[^']*')*>/g, (t) => t.replace(/(\sid=["'])/g, `$1${pre}`).replace(/url\((?:&quot;|&#39;|["'])?[^)#"'&]*#([^)"'&]+)(?:&quot;|&#39;|["'])?\)/g, (_, id) => `url(#${pre}${id})`).replace(/(\s(?:xlink:)?href=["'])#/g, `$1#${pre}`));
}
const say = (t, x, y, fs, fill, more = '') => `<text x="${r2(x)}" y="${r2(y)}" font-family='${FONT}' font-size="${fs}" fill="${fill}"${more} pointer-events="none">${xesc(t)}</text>`;
const icon = (q, c, x, y, size) => `<svg x="${r2(x)}" y="${r2(y)}" width="${size}" height="${size}" viewBox="0 0 16 16" fill="none" stroke="${c}" stroke-width="1.500" stroke-linecap="round" stroke-linejoin="round" color="${c}" pointer-events="none">${q?.icon || KIND_ICON.unknown}</svg>`;
export const openGlyph = (x, y, c = '#8e8e93') => `<path transform="translate(${r2(x)} ${r2(y)})" d="M5.500 1.500h-3a1 1 0 0 0-1 1v8a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1v-3M8 1.500h3.500V5M11.300 1.700L6.200 6.800" fill="none" stroke="${c}" stroke-width="1.500" stroke-linecap="round" stroke-linejoin="round" pointer-events="none"/>`;
export const embedGlyph = (s) => (s.view ? { x: s.w - 24, y: s.h / 2 - 6.5 } : { x: s.w - 24, y: 7.5 });   // its corner; the sign is 13 wide and high
const why = (s, q) => (!s.src ? 'Chưa chọn sơ đồ' : !q ? 'Sơ đồ "' + s.src + '"' : q.lost ? 'Không còn tab "' + s.src + '" trong dự án' : q.loop ? 'Sơ đồ này chứa chính trang đang xem' : q.bad ? 'Chưa vẽ được: ' + q.bad : q.wait ? 'Đang vẽ…' : 'Sơ đồ còn trống');
export function embedInner(s, q) {   // drawn at the origin, s comes from safeShape
  const { w, h } = s, at = embedGlyph(s), open = openGlyph(at.x, at.y), name = String(s.text || q?.title || s.src || 'Sơ đồ nhúng'), c = q && !q.lost ? color(q.color, '#6e6e73') : '#8e8e93', box = `fill="${s.fill}" stroke="${s.stroke}" stroke-width="${r2(s.sw)}"${s.dash ? ` stroke-dasharray="${r2(s.sw * 4)} ${r2(s.sw * 2.6)}"` : ''}`, bold = ' font-weight="600"', ink = s.color;
  if (s.view === 'name') return `<rect width="${r2(w)}" height="${r2(h)}" rx="${r2(Math.min(9, h / 2))}" ${box}/>${icon(q, c, 10, h / 2 - 8, 16)}${say(cutText(name, w - 62, 13, true), 33, h / 2 + 4.6, 13, ink, bold)}${open}`;
  if (s.view === 'card') { const note = q ? (q.lost ? 'Không còn tab này' : [q.label, q.note].filter(Boolean).join(' · ')) : ''; return `<rect width="${r2(w)}" height="${r2(h)}" rx="10" ${box}/><rect x="11" y="${r2(h / 2 - 18)}" width="36" height="36" rx="8" fill="${c}" fill-opacity=".12"/>${icon(q, c, 19, h / 2 - 10, 20)}${say(cutText(name, w - 88, 13, true), 57, note ? h / 2 - 3 : h / 2 + 4.6, 13, ink, bold)}${note ? say(cutText(note, w - 88, 11), 57, h / 2 + 14, 11, '#6e6e73') : ''}${open}`; }
  const bw = Math.max(1, w - 16), bh = Math.max(1, h - EMBED_HEAD - 12), side = q?.label ? cutText(q.label, Math.max(0, w * .34), 10.5) : '', room = Math.max(20, w - 66 - (side ? side.length * 5.8 + 8 : 0));
  let body = '';
  if (q?.live) body = `<svg data-live="${xesc(s.src)}" data-live-page="${Math.trunc(num(s.page, 0, 0, 999))}" data-live-fit="${s.fit === 'w' ? r2(num(s.oy, 0, 0, 1)) : ''}" x="8" y="${EMBED_HEAD + 4}" width="${r2(bw)}" height="${r2(bh)}"></svg>`;
  else if (q?.pic) {
    const p = q.pic, v = String(p.vb || '').trim().split(/[\s,]+/).map(Number), [vx, vy, vw, vh] = v.length === 4 && v[2] > 0 && v[3] > 0 ? v : [0, 0, Math.max(1, num(p.w, 1)), Math.max(1, num(p.h, 1))], seen = s.fit === 'w' ? Math.min(vh, vw * bh / bw) : vh, top = vy + (vh - seen) * num(s.oy, 0, 0, 1);
    body = `<svg x="8" y="${EMBED_HEAD + 4}" width="${r2(bw)}" height="${r2(bh)}" viewBox="${r2(vx)} ${r2(top)} ${r2(vw)} ${r2(seen)}" preserveAspectRatio="xMidY${s.fit === 'w' ? 'Min' : 'Mid'} meet" font-family='${FONT}'>${p.node ? `<image data-em="${xesc(p.node)}" x="${r2(vx)}" y="${r2(vy)}" width="${r2(vw)}" height="${r2(vh)}" preserveAspectRatio="none" pointer-events="none"/>` : p.inner}</svg>`;
  } else body = say(cutText(why(s, q), w - 24, 12), w / 2, EMBED_HEAD + bh / 2 + 6, 12, '#8e8e93', ' text-anchor="middle"');
  const r = Math.min(10, w / 2, h / 2); return `<rect width="${r2(w)}" height="${r2(h)}" rx="${r2(r)}" ${box}/><path d="M${r2(r)} 0H${r2(w - r)}a${r2(r)} ${r2(r)} 0 0 1 ${r2(r)} ${r2(r)}V${EMBED_HEAD}H0V${r2(r)}a${r2(r)} ${r2(r)} 0 0 1 ${r2(r)} ${r2(-r)}Z" fill="${c}" fill-opacity=".09"/>${icon(q, c, 10, 6, 16)}${say(cutText(name, room, 12.5, true), 32, 18.6, 12.5, ink, bold)}${side ? say(side, w - 32, 18.4, 10.5, '#8e8e93', ' text-anchor="end"') : ''}${open}${body}`;
}
