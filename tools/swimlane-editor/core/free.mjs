// The free drawing document: {meta, grid, layers, curLayer, cur, pages: [{id, name, shapes, edges}], backdrop, jumps}.
// Shared by the editor, the exports and the MCP server; a page is always drawn by drawPage(), so every output looks the same.
import { FONT, cutText, num, r2, xesc } from './text.mjs';
import { EMBED_VIEWS, embedInner, linksOf, packLinks } from './links.mjs';
import { SHAPE, below, erdH, isBox, placed, safeShape, shapeInner } from './shapes.mjs';
import { edgeMarkup, edgePoints, headsOf, isRelation, labelBox, rotAbout } from './edges.mjs';
import { cleanInfo } from './info.mjs';
import { cleanNotes } from './notes.mjs';

const ID = /^[\w.:-]{1,80}$/;
export const blankFree = (title = 'Trang vẽ tự do') => ({ meta: { title }, grid: true, layers: [{ id: 'L1', name: 'Lớp 1' }], curLayer: 'L1', cur: 0, pages: [{ id: 'p1', name: 'Trang 1', shapes: [], edges: [] }] });

/* A picture used as background arrives as svg markup inside the file: only drawing elements and harmless attributes pass. */
const TAGS = new Set('svg g rect circle ellipse line polyline polygon path text tspan textPath defs marker linearGradient radialGradient stop pattern clipPath mask use symbol image'.split(' '));
export function cleanSvg(src) {
  const s = String(src || '').replace(/<!--[\s\S]*?-->/g, '').replace(/<(script|style|foreignObject|iframe|object|embed|title|desc|animate\w*|set|a)\b[^>]*\/>/gi, '').replace(/<(script|style|foreignObject|iframe|object|embed|title|desc)\b[\s\S]*?<\/\1\s*>/gi, '');
  return s.replace(/<(\/?)([A-Za-z][\w:-]*)((?:[^>"']|"[^"]*"|'[^']*')*)>|<|>/g, (all, close, name, rest) => {
    if (!name) return ''; if (!TAGS.has(name)) return ''; if (close) return `</${name}>`; let at = '';
    for (const m of rest.matchAll(/([A-Za-z_:][\w:.-]*)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) { const k = m[1], v = m[2] ?? m[3]; if (/^on/i.test(k) || /^(xmlns|style)$/i.test(k) && /[<>]|javascript:|expression|@import|url\(\s*['"]?\s*(?!#|['"]?data:image)/i.test(v)) continue; if (/href$/i.test(k) && !/^\s*(#|data:image\/)/i.test(v)) continue; if (/url\(\s*['"]?\s*(?!#|&quot;#|data:image)/i.test(v) || /javascript:/i.test(v)) continue; at += ` ${k}="${v.replace(/"/g, '&quot;').replace(/</g, '&lt;')}"`; }
    return `<${name}${at}${/\/\s*$/.test(rest) ? '/' : ''}>`;
  });
}

const RENAMED = { round: 'rounded', rectangle: 'rect', box: 'rect', decision: 'diamond', start: 'terminator', end: 'terminator', table: 'erd', database: 'cylinder', user: 'i-user' };   // words people and programs use for a shape
export function normFree(j) {   // any saved or hand-written drawing as a valid document; throws nothing, drops only what cannot be drawn
  const src = j && typeof j === 'object' ? j : {}, d = { meta: { ...(src.meta && typeof src.meta === 'object' ? src.meta : {}) }, grid: src.grid !== false }; d.meta.title = String(d.meta.title || 'Trang vẽ tự do');
  d.layers = (Array.isArray(src.layers) ? src.layers : []).filter((l) => l && ID.test(l.id)).map((l) => ({ id: l.id, name: String(l.name || l.id), ...(l.hide ? { hide: true } : {}), ...(l.lock ? { lock: true } : {}) })); if (!d.layers.length) d.layers = [{ id: 'L1', name: 'Lớp 1' }];
  d.curLayer = d.layers.some((l) => l.id === src.curLayer) ? src.curLayer : d.layers[0].id;
  let pages = Array.isArray(src.pages) && src.pages.length ? src.pages : [{ id: 'p1', name: 'Trang 1' }]; const cur = Math.trunc(num(src.cur, 0, 0, pages.length - 1));
  if (Array.isArray(src.shapes) || Array.isArray(src.edges)) pages = pages.map((p, i) => (i === cur ? { ...p, shapes: src.shapes || [], edges: src.edges || [] } : p));   // older files keep the page on screen beside the list
  const pids = new Set(); d.cur = cur; d.pages = pages.map((p, i) => { p = p || {}; let id = ID.test(p.id) && !pids.has(p.id) ? p.id : 'p' + (i + 1); while (pids.has(id)) id += '_'; pids.add(id); return { id, name: String(p.name || 'Trang ' + (i + 1)), ...normPage(p, d) }; });
  if (src.backdrop && typeof src.backdrop === 'object' && src.backdrop.inner) d.backdrop = { ...src.backdrop, w: num(src.backdrop.w, 800, 1, 50000), h: num(src.backdrop.h, 600, 1, 50000), inner: cleanSvg(src.backdrop.inner) };
  if (src.jumps) d.jumps = true; const info = cleanInfo(src.info), notes = cleanNotes(src.notes); if (info) d.info = info; if (notes) d.notes = notes; return d;
}
function normPage(p, d) {
  const used = new Set(), map = new Map(), lay = new Set(d.layers.map((l) => l.id)); let seq = 1; const fresh = (pre) => { let id; do id = pre + seq++; while (used.has(id)); return id; };
  const list = (v) => (Array.isArray(v) ? v.filter((o) => o && typeof o === 'object') : []); for (const o of [...list(p.shapes), ...list(p.edges)]) { const m = /^[ne](\d+)$/.exec(o.id); if (m) seq = Math.max(seq, +m[1] + 1); }
  const take = (o, pre) => { const id = ID.test(o.id) && !used.has(o.id) ? o.id : fresh(pre); used.add(id); return id; };
  const shapes = list(p.shapes).map((o) => {
    const id = take(o, 'n'), type = SHAPE[o.type] ? o.type : SHAPE[RENAMED[o.type]] ? RENAMED[o.type] : 'rect', k = SHAPE[type]; if (o.id !== undefined && !map.has(o.id)) map.set(o.id, id);
    const s = { ...o, id, type, x: num(o.x, 0, -1e6, 1e6), y: num(o.y, 0, -1e6, 1e6), w: num(o.w, k.w, 1, 20000), h: num(o.h, k.h, 1, 20000) }; if (!lay.has(s.ly)) s.ly = d.layers[0].id; if (s.text !== undefined && s.text !== null) s.text = String(s.text); if (s.rot !== undefined) { s.rot = ((num(s.rot, 0) % 360) + 360) % 360; if (!s.rot) delete s.rot; }
    if (s.link !== undefined) { const l = packLinks(s.link); if (l) s.link = l; else delete s.link; }
    if (type === 'embed') { delete s.link; s.src = typeof s.src === 'string' ? s.src : ''; if (!EMBED_VIEWS.some(([v]) => v === s.view) || !s.view) delete s.view; if (s.fit !== 'w') delete s.fit; for (const [k, hi] of [['oy', 1], ['page', 999]]) if (s[k] !== undefined) { s[k] = num(s[k], 0, 0, hi); if (!s[k]) delete s[k]; } }
    if (type === 'erd') { s.attrs = list(s.attrs).map((a) => ({ ...a, name: String(a.name ?? ''), type: String(a.type ?? ''), key: ['pk', 'fk', 'uk'].includes(a.key) ? a.key : '' })); s.h = erdH(s); } return s;
  });
  const ids = new Set(shapes.map((s) => s.id)), pt = (q) => ({ x: num(q?.x, 0, -1e6, 1e6), y: num(q?.y, 0, -1e6, 1e6) });
  const edges = list(p.edges).map((o) => {
    const e = { ...o, id: take(o, 'e') }; for (const k of ['a', 'b']) { const q = o[k] && typeof o[k] === 'object' ? { ...o[k] } : {}; if (q.shape !== undefined) { q.shape = map.get(q.shape) ?? q.shape; if (!ids.has(q.shape)) return null; if (q.at !== undefined) q.at = num(q.at, .5, 0, 1); if (!['t', 'r', 'b', 'l'].includes(q.port)) delete q.port; e[k] = q; } else e[k] = pt(q); }
    if (e.arelrow !== undefined) { e.arrow = e.arelrow; delete e.arelrow; }   // written by an older version under a mistyped name
    e.kind = ['straight', 'elbow', 'curved'].includes(e.kind) ? e.kind : 'straight'; if (!lay.has(e.ly)) e.ly = d.layers[0].id; if (e.wp !== undefined) { e.wp = list(e.wp).map(pt); if (!e.wp.length) delete e.wp; } if (e.cp) e.cp = pt(e.cp); if (e.label !== undefined) { if (e.label) e.label = String(e.label); else delete e.label; } return e;
  }).filter(Boolean);
  return { shapes, edges };
}

// ---------- order of painting: per layer frames, lines sent back, shapes, lines ----------
export const isBack = (e, get) => (e.back === undefined ? isRelation(e, get) : !!e.back);
export function paintList(page, doc, all) {   // bottom to top: [object, isShape]
  const m = new Map(page.shapes.map((s) => [s.id, s])), get = (id) => m.get(id), base = doc.layers[0].id, out = [], known = new Set(doc.layers.map((l) => l.id));
  for (const l of doc.layers) { if (l.hide && !all) continue; const mine = (o) => (known.has(o.ly) ? o.ly : base) === l.id, sh = page.shapes.filter(mine), ed = page.edges.filter((e) => mine(e) && !e.off); for (const s of sh) if (isBox(s)) out.push([s, true]); for (const e of ed) if (isBack(e, get)) out.push([e, false]); for (const s of sh) if (!isBox(s)) out.push([s, true]); for (const e of ed) if (!isBack(e, get)) out.push([e, false]); }
  return out;
}
const cache = new Map();   // the drawing of a data-driven object, kept while its data stays the same
export function innerOf(s) {
  const z = safeShape(s); if (!SHAPE[z.type].heavy) return shapeInner(z); const key = JSON.stringify([z.type, z.w, z.h, z.fill, z.stroke, z.color, z.fs, z.op, s.text, s.gen, s.chart, s.data, s.opts]); let m = cache.get(key); if (m === undefined) { try { m = shapeInner(z); } catch (e) { m = `<rect width="${z.w}" height="${z.h}" fill="#fff7ed" stroke="#d97706"/><text x="${z.w / 2}" y="${z.h / 2}" text-anchor="middle" font-size="12" fill="#92400e">${xesc(cutText('Dữ liệu chưa vẽ được' + (e instanceof TypeError || e instanceof RangeError ? '' : ': ' + e.message), Math.max(20, z.w - 12), 12))}</text>`; } if (cache.size > 200) cache.clear(); cache.set(key, m); } return m;
}
const opacity = (s, m) => (s.op !== undefined && num(s.op, 1, 0, 1) < 1 ? `<g opacity="${num(s.op, 1, 0, 1)}">${m}</g>` : m);
const leads = (q, page) => { const em = q.type === 'embed', l = em ? linksOf(q.src) : linksOf(q.link); return ` data-n="${xesc((page.id || '') + ':' + q.id)}"` + (l.length ? ` data-tab-link="${xesc(JSON.stringify(l))}"${em ? '' : ' data-lkb="1"'}` : ''); };   // data-lkb: gets a round mark (a block has its own sign in the title bar)
export function drawPage(page, doc, o = {}) {   // o: ui (ids for the editor), links (object ids and links, for pages that can be clicked), embed (s -> what a block of another tab shows, see links.mjs), lit, fade, skip, edges Map to fill with the points of each line
  const m = new Map(page.shapes.map((s) => [s.id, s])), get = (id) => m.get(id), done = []; let out = '';
  if (doc.backdrop && o.backdrop) out += `<svg x="0" y="0" width="${r2(doc.backdrop.w)}" height="${r2(doc.backdrop.h)}" viewBox="0 0 ${r2(doc.backdrop.w)} ${r2(doc.backdrop.h)}" overflow="visible" pointer-events="none">${doc.backdrop.inner}</svg>`;
  for (const [q, isShape] of paintList(page, doc)) {
    if (isShape) { const z = { ...q, w: num(q.w, 1), h: num(q.h, 1), x: num(q.x, 0), y: num(q.y, 0), rot: num(q.rot, 0) }; out += placed(z, q.type === 'embed' && o.embed ? opacity(q, embedInner(safeShape(q), o.embed(q))) : innerOf(o.skip === q.id ? { ...q, text: '' } : q), (o.ui ? ` data-s="${q.id}"` : '') + (o.links ? leads(q, page) : '') + (o.fade?.has(q.id) ? ' opacity=".3"' : '')); continue; }
    const pts = edgePoints(q, get); if (o.edges) o.edges.set(q.id, pts); out += edgeMarkup(q, get, { pts, lit: o.lit ? o.lit.has(q.id) : undefined, jumps: doc.jumps ? done.slice() : null, attrs: o.ui ? ` data-e="${q.id}"` : '' }); if (doc.jumps && q.kind !== 'curved') done.push(pts);
  }
  return out;
}
export function boundsOf(list, get) {   // [x0, y0, x1, y1] of shapes and lines with their labels, or null
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; const add = (x, y) => { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); };
  for (const o of list) {
    if (o.type) { const e = below(o); for (const [x, y] of [[o.x, o.y], [o.x + o.w, o.y], [o.x, o.y + o.h + e], [o.x + o.w, o.y + o.h + e]]) { const q = rotAbout(o, x, y, 1); add(q.x, q.y); } continue; }
    const pts = edgePoints(o, get), h = headsOf(o); for (const p of pts) add(p.x, p.y); if (h.a !== 'none' || h.b !== 'none') for (const p of [pts[0], pts[pts.length - 1]]) { add(p.x - 6, p.y - 6); add(p.x + 6, p.y + 6); } if (o.label) { const b = labelBox(o, pts); add(b.x, b.y); add(b.x + b.w, b.y + b.h); }
  }
  return x0 === Infinity ? null : [x0, y0, x1, y1];
}
export function pageBounds(page, doc, withBackdrop) {
  const m = new Map(page.shapes.map((s) => [s.id, s])), b = boundsOf(paintList(page, doc).map((q) => q[0]), (id) => m.get(id)); if (!withBackdrop || !doc.backdrop) return b; const k = [0, 0, doc.backdrop.w, doc.backdrop.h]; return b ? [Math.min(b[0], 0), Math.min(b[1], 0), Math.max(b[2], k[2]), Math.max(b[3], k[3])] : k;
}
export function freePages(doc, o = {}) {   // every page as a picture for the exports; blank pages are left out unless nothing else is left
  const list = doc.pages.map((p, i) => ({ p, i })).filter(({ p, i }) => paintList(p, doc).length || (i === 0 && doc.backdrop)), use = list.length ? list : [{ p: doc.pages[0], i: 0 }], pad = o.pad ?? 24;
  return use.map(({ p, i }) => { const bd = i === 0 && !!doc.backdrop, [x0, y0, x1, y1] = pageBounds(p, doc, bd) || [0, 0, 400, 260], w = Math.round(x1 - x0 + pad * 2), h = Math.round(y1 - y0 + pad * 2), x = r2(x0 - pad), y = r2(y0 - pad); return { name: p.name, i, w, h, vb: `${x} ${y} ${w} ${h}`, font: FONT, inner: (o.bare ? '' : `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#ffffff"/>`) + drawPage(p, doc, { links: o.links, embed: o.embed, backdrop: bd }), geo: { boxes: paintList(p, doc).filter(([s, shape]) => shape && !isBox(s)).map(([s]) => [num(s.x, 0), num(s.y, 0), num(s.w, 0), num(s.h, 0)]) } }; });
}
export const svgFile = (q) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${q.vb}" width="${q.w}" height="${q.h}" font-family='${q.font}'>${q.inner}</svg>`;

// ---------- layered layout, used by "Tự xếp" and by the data-driven diagrams ----------
/* nodes [{id, w, h}], links [[from, to]] -> Map id -> {x, y, rank}; dir: 'r' left to right, 'd' top down. Loops are cut where they close. */
export function layered(nodes, links, o = {}) {
  const dir = o.dir || 'r', gapRank = o.gapRank ?? 70, gapNode = o.gapNode ?? 28, by = new Map(nodes.map((n) => [n.id, { ...n, out: [], in: [], rank: 0 }])), uniq = new Set();
  for (const [a, b] of links) { const p = by.get(a), q = by.get(b), k = a + '\u0001' + b; if (!p || !q || a === b || uniq.has(k)) continue; uniq.add(k); p.out.push(q); }
  const state = new Map(), visit = (n) => { state.set(n, 1); n.out = n.out.filter((q) => { if (state.get(q) === 1) return false; if (!state.has(q)) visit(q); return true; }); state.set(n, 2); }; for (const n of by.values()) if (!state.has(n)) visit(n);
  for (const n of by.values()) for (const q of n.out) q.in.push(n);
  const deg = new Map([...by.values()].map((n) => [n, n.in.length])), queue = [...by.values()].filter((n) => !n.in.length), order = []; while (queue.length) { const n = queue.shift(); order.push(n); for (const q of n.out) { q.rank = Math.max(q.rank, n.rank + 1); deg.set(q, deg.get(q) - 1); if (!deg.get(q)) queue.push(q); } }
  for (const n of [...order].reverse()) if (n.out.length && !n.in.length) n.rank = Math.max(0, Math.min(...n.out.map((q) => q.rank)) - 1);   // a source stands right before what it feeds
  const ranks = []; for (const n of by.values()) (ranks[n.rank] ||= []).push(n); for (let i = 0; i < ranks.length; i++) ranks[i] ||= [];
  const across = dir === 'r' ? 'h' : 'w', along = dir === 'r' ? 'w' : 'h', put = (r) => { let c = 0; for (const n of r) { n.c = c + n[across] / 2; c += n[across] + gapNode; } const off = c / 2; for (const n of r) n.c -= off; }; ranks.forEach(put);
  for (let pass = 0; pass < 12; pass++) { const down = pass % 2 === 0; for (const r of down ? ranks : [...ranks].reverse()) { const side = down ? 'in' : 'out'; r.forEach((n, i) => { const l = n[side]; n.key = l.length ? l.reduce((a, q) => a + q.c, 0) / l.length : n.c + i * 1e-6; }); r.sort((a, b) => a.key - b.key); let last = -Infinity; for (const n of r) { n.c = Math.max(n.key, last + n[across] / 2); last = n.c + n[across] / 2 + gapNode; } const want = r.reduce((a, n) => a + n.key, 0) / (r.length || 1), got = r.reduce((a, n) => a + n.c, 0) / (r.length || 1); for (const n of r) n.c += want - got; } }
  const out = new Map(); let at = 0; for (const r of ranks) { const deep = Math.max(0, ...r.map((n) => n[along])); for (const n of r) out.set(n.id, dir === 'r' ? { x: at + (deep - n.w) / 2, y: n.c - n.h / 2, rank: n.rank } : { x: n.c - n.w / 2, y: at + (deep - n.h) / 2, rank: n.rank }); if (r.length) at += deep + gapRank; }
  let mx = Infinity, my = Infinity; for (const p of out.values()) { mx = Math.min(mx, p.x); my = Math.min(my, p.y); } for (const p of out.values()) { p.x = Math.round(p.x - mx); p.y = Math.round(p.y - my); } return out;
}
