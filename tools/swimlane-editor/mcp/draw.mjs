// What the MCP tools draw with: the same bundle of archify renderers the editor uses (read from the built page), and
// the same exports. Everything here takes a tab {title, kind, data} and never changes it.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import * as Core from '../core/index.mjs';

const here = path.dirname(fileURLToPath(import.meta.url)), built = path.join(here, '../swimlane-editor.html');
export const MODELS = JSON.parse(fs.readFileSync(path.join(here, '../diagram-models.json'), 'utf8'));
let A = null;
function archify() {   // loaded on first use
  if (A) return A; if (!fs.existsSync(built)) throw new Error('Chưa có tệp swimlane-editor.html. Chạy: node tools/swimlane-editor/build.mjs');
  const code = /<script>([\s\S]*?)<\/script>/.exec(fs.readFileSync(built, 'utf8'))[1], box = { URL, URLSearchParams, TextEncoder, TextDecoder, console: { log() {}, warn() {}, error() {}, info() {}, debug() {} }, structuredClone, setTimeout, clearTimeout };
  box.globalThis = box; vm.createContext(box); vm.runInContext(code + '\nglobalThis.ArchifyBrowser = ArchifyBrowser;', box); return (A = box.ArchifyBrowser);
}
const copy = (v) => JSON.parse(JSON.stringify(v));
const plainDoc = (s) => (s.kind === 'dia' ? Core.archDoc(copy(s.data)) : Core.stripOwn({ ...copy(s.data), schema_version: 1, diagram_type: s.kind === 'flow' ? 'swimlane' : 'erd', meta: { locale: 'vi', ...s.data.meta, title: s.data.meta?.title || s.title } }));   // headings and legend in Vietnamese unless the document says otherwise
export const archifyDoc = (s) => (s.kind === 'flow' ? Core.peopleLegend(plainDoc(s)) : plainDoc(s));
async function drawn(s) { const a = archify(), d = archifyDoc(s); return s.kind === 'flow' ? a.buildPage(d) : s.kind === 'erd' ? a.buildErdPage(d) : a.buildDiagramPage(d.diagram_type, d); }

export function reasons(e, s) {   // why archify refused, in the words the editor uses, and the original when there are none
  const raw = archify().diagnosticsOf(e), nameOf = (id) => { const d = s?.data || {}; if (s?.kind === 'dia') return Core.nameIn(d, id); const q = [...(d.steps || []), ...(d.entities || []), ...(d.lanes || [])].find((x) => x.id === id); return q?.label || id; };
  let told = ''; try { const list = e?.archifyDiagnostics || e?.diagnostics; if (Array.isArray(list)) told = String(Core.explainDiagnostics(list, nameOf) || ''); } catch { /* the original text is enough */ } return [...(told ? [told] : []), ...raw];
}
export async function check(s) {   // [] when it can be drawn
  try { if (s.kind === 'free') freePages(s); else if (['flow', 'erd', 'dia'].includes(s.kind)) await drawn(s); else return ['loại tab "' + s.kind + '" chưa được hỗ trợ']; return []; } catch (e) { return reasons(e, s); }
}
const info = (s) => (s.kind === 'dia' ? { label: MODELS[s.data?.diagram_type]?.label, color: MODELS[s.data?.diagram_type]?.color } : { flow: { label: 'Lưu đồ', color: '#2563eb' }, erd: { label: 'Bảng CSDL', color: '#7c3aed' }, free: { label: 'Vẽ tự do', color: '#d97706' } }[s.kind] || {});
export const face = (s) => ({ title: s.title, ...info(s), icon: Core.kindIconOf(s.kind, s.data?.diagram_type) });
const same = (a, b) => String(a || '').trim().toLowerCase() === String(b || '').trim().toLowerCase();
/* pool: the tabs a block may show. live: the exported page draws them itself; otherwise a block is a card with a name */
export function freePages(s, { pool = [], live = false, links = false, pics } = {}) {
  const doc = Core.normFree(copy(s.data)); return Core.freePages(doc, { links, embed: (q) => { const t = pool.find((x) => same(x.title, q.src)); return t ? { ...face(t), live, ...(live ? {} : pics?.get(picKey(t, q)) ? { pic: pics.get(picKey(t, q)) } : { bad: 'Mở tab để xem' }) } : q.src ? { lost: true } : null; } });
}
export async function htmlOf(name, sheets, pool, notes) {
  const items = []; for (const s of sheets) try { items.push({ ...face(s), ...(s.kind === 'free' ? { pages: freePages(s, { pool, live: true, links: true }) } : { html: (await drawn(s)).html, links: Core.linkMap(s.data) }) }); } catch (e) { notes.push(`Tab "${s.title}" lỗi: ${reasons(e, s).slice(0, 2).join(' | ')}`); }
  if (!items.length) return null; return { n: items.length, html: items.length > 1 || Core.hasUrl(items[0]) ? Core.bundleHtml(name, items) : items[0].html || Core.drawingHtml(items[0].title, items[0].pages) };
}

// ---------- pictures for paper ----------
const picKey = (t, q) => t.title.trim().toLowerCase() + '|' + Math.trunc(+q.page || 0);
async function blockPics(s, pool, trail) {   // the diagrams shown inside a drawing, as pictures; trail: the tabs being drawn, so that two tabs showing each other stop
  const out = new Map(); if (trail.length > 3) return out;
  for (const p of Core.normFree(copy(s.data)).pages) for (const q of p.shapes) {
    if (q.type !== 'embed' || q.view) continue; const t = pool.find((x) => same(x.title, q.src)), k = t && picKey(t, q); if (!t || out.has(k) || trail.includes(t)) continue;
    try { const { w, h, vb, inner } = await vectorOf(t, pool, Math.trunc(+q.page || 0), trail); out.set(k, { w, h, vb, inner: ownIds(inner, 'b' + trail.length + '-' + out.size + '-') }); } catch { /* the block keeps its name */ }
  }
  return out;
}
const ownIds = (svg, pre) => svg.replace(/(\sid=")([^"]+)"/g, `$1${pre}$2"`).replace(/url\((["']|&quot;)?#([^)"'&]+)(["']|&quot;)?\)/g, `url(#${pre}$2)`).replace(/(\s(?:xlink:)?href=")#([^"]+)"/g, `$1#${pre}$2"`);   // two diagrams on one page may use the same names
async function vectorOf(s, pool, page, trail) {   // a tab as plain svg
  if (s.kind === 'free') { const list = freePages(s, { pool, pics: await blockPics(s, pool, [...trail, s]) }); return list.find((p) => p.i === page) || list[0]; }
  const [p] = await pictures(s, pool, trail), code = `<script>addEventListener('load',()=>{const r=(${Core.svgSnapshot.toString()})(document.querySelector('.diagram-container svg')),t=document.createElement('script');t.type='application/json';t.id='spc-snap';t.textContent=JSON.stringify({w:r.w,h:r.h,vb:r.vb,inner:r.inner}).replace(/</g,'\\u003c');document.body.replaceChildren(t)})</script>`;
  const m = /<script type="application\/json" id="spc-snap">([\s\S]*?)<\/script>/.exec(chrome(p.html.replace('</body>', () => code + '</body>'), () => ['--window-size=1400,900', '--dump-dom'])); if (!m) throw new Error('Chrome không đọc được hình'); return JSON.parse(m[1]);
}
async function pictures(s, pool, trail = []) {   // [{name, w, h, html}]: a page with nothing but the diagram in it
  if (s.kind === 'free') return freePages(s, { pool, pics: await blockPics(s, pool, [...trail, s]) }).map((p) => ({ name: p.name, w: p.w, h: p.h, html: shell('', `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${p.vb}" font-family='${p.font}'>${p.inner}</svg>`) }));
  const { html, svg } = await drawn(s), vb = /viewBox="([^"]+)"/.exec(svg)[1].split(/[\s,]+/).map(Number); return [{ name: '', w: vb[2], h: vb[3], html: shell([...html.matchAll(/<style[^>]*>[\s\S]*?<\/style>/g)].map((m) => m[0]).join(''), `<div class="diagram-container">${svg}</div>`, /data-preset="([^"]+)"/.exec(html)?.[1]) }];
}
const shell = (styles, body, preset = 'classic') => `<!doctype html><html data-theme="light" data-preset="${preset}"><head><meta charset="utf-8">${styles}<style>html,body{margin:0!important;padding:0!important;height:100%!important;min-height:0!important;background:#fff!important;overflow:hidden!important}.diagram-container{all:unset;display:block;width:100%;height:100%}svg{display:block;width:100%!important;height:100%!important;min-width:0!important;max-width:none!important;max-height:none!important}</style></head><body>${body}</body></html>`;
export function chromePath() {
  return [process.env.ARCHIFY_CHROME, '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser', 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'].filter(Boolean).find((p) => fs.existsSync(p));
}
function chrome(html, args, out) {   // runs in a folder of its own, removed afterwards; without a file to make it returns what Chrome printed
  const bin = chromePath(); if (!bin) throw new Error('Không thấy Chrome. Đặt biến ARCHIFY_CHROME trỏ tới Chrome, hoặc xuất html');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'spc-mcp-')), page = path.join(dir, 'p.html');
  try { fs.writeFileSync(page, html); const r = spawnSync(bin, ['--headless=new', '--disable-gpu', '--hide-scrollbars', '--no-first-run', `--user-data-dir=${path.join(dir, 'u')}`, '--virtual-time-budget=4000', ...args(out), 'file://' + page], { encoding: 'utf8', timeout: 90000, maxBuffer: 1 << 28 }); if (!out) return String(r.stdout || ''); if (!fs.existsSync(out)) throw new Error('Chrome không tạo được tệp. ' + String(r.stderr || '').slice(0, 300)); } finally { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }); }
}
const PAPERS = { A5: [148, 210], A4: [210, 297], A3: [297, 420], A2: [420, 594], Letter: [215.9, 279.4], Legal: [215.9, 355.6], Tabloid: [279.4, 431.8] };
export async function pdfOf(sheets, pool, a, file, notes) {
  const [bw, bh] = a.width_mm && a.height_mm ? [a.width_mm, a.height_mm] : PAPERS[a.paper] || PAPERS.A4, m = a.margin_mm ?? 10, pics = [];
  for (const s of sheets) try { for (const p of await pictures(s, pool)) pics.push({ ...p, title: s.title + (p.name && s.data.pages?.length > 1 ? ' - ' + p.name : '') }); } catch (e) { notes.push(`Tab "${s.title}" lỗi: ${reasons(e, s).slice(0, 2).join(' | ')}`); }
  if (!pics.length) return null; const auto = pics[0].h > pics[0].w, land = a.orientation === 'portrait' ? false : a.orientation === 'landscape' ? true : !auto, pw = land ? Math.max(bw, bh) : Math.min(bw, bh), ph = land ? Math.min(bw, bh) : Math.max(bw, bh), w = +(pw - 2 * m).toFixed(1), h = +(ph - 2 * m - .5).toFixed(1);
  const body = pics.map((p) => `<section><h1>${Core.xesc(p.title)}</h1><iframe srcdoc="${Core.xesc(p.html)}"></iframe></section>`).join('');
  chrome(`<!doctype html><html lang="vi"><head><meta charset="utf-8"><style>@page{size:${pw}mm ${ph}mm;margin:${m}mm}html,body{margin:0;background:#fff}section{width:${w}mm;height:${h}mm;break-after:page;overflow:hidden}section:last-child{break-after:auto}h1{margin:0;height:8mm;font:600 12pt/7mm -apple-system,"Segoe UI",Arial,sans-serif;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}iframe{display:block;border:0;width:${w}mm;height:${+(h - 8).toFixed(1)}mm}</style></head><body>${body}</body></html>`, (o) => ['--no-pdf-header-footer', '--print-to-pdf=' + o], file); return { n: pics.length, pw, ph, m };
}
export async function pngOf(s, pool, file, page = 0, trail = []) {   // twice the size on screen, never more than 8000 points wide
  const list = await pictures(s, pool, trail), p = list[page] || list[0], k = Math.min(2, 8000 / Math.max(p.w, p.h)), w = Math.max(16, Math.ceil(p.w)), h = Math.max(16, Math.ceil(p.h)); chrome(p.html, (o) => [`--window-size=${w},${h}`, `--force-device-scale-factor=${k}`, '--screenshot=' + o], file); return { w, h };
}
const tablesOf = (s) => (s.kind === 'flow' ? Core.flowTables(s.data) : s.kind === 'erd' ? Core.erdTables(s.data).filter(Boolean) : s.kind === 'free' ? Core.freeTables(Core.normFree(copy(s.data))) : Core.diaTables(s.data, MODELS[s.data.diagram_type], s.title));
export function xlsxOf(sheets) { const list = sheets.flatMap((s) => tablesOf(s).map((t) => ({ ...t, name: sheets.length > 1 ? s.title + ' - ' + t.name : t.name }))); if (!list.length) throw new Error('Các tab này không có bảng số liệu để xuất'); return { n: list.length, bytes: Core.xlsxBytes(list) }; }
export async function docxOf(name, sheets, pool, notes) {
  const names = Object.fromEntries(pool.filter((s) => s.kind === 'erd').flatMap((s) => (s.data.entities || []).map((t) => [t.id, t.label || t.id]))), items = [], dir = fs.mkdtempSync(path.join(os.tmpdir(), 'spc-mcp-')); let bare = !chromePath(); if (bare) notes.push('Không có Chrome nên tệp Word không có hình.');
  try { for (const s of sheets) { let picture; if (!bare) try { const f = path.join(dir, items.length + '.png'), { w, h } = await pngOf(s, pool, f); picture = { png: new Uint8Array(fs.readFileSync(f)), w, h }; } catch (e) { notes.push(`Tab "${s.title}" không có hình: ${reasons(e, s)[0]}`); } items.push({ title: s.title, kind: s.kind, data: s.data, picture, tables: tablesOf(s) }); } } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  return Core.wordBytes(items, { title: sheets.length > 1 ? name : items[0].title, names });
}
