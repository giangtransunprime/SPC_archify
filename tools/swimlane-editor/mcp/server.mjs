#!/usr/bin/env node
// MCP server for SPC Flowchart: lets Claude Code (or any MCP client) create and edit project files
// (.spcproj.json, the same file the app opens and saves), validate them with the real archify renderers,
// and export HTML or PDF, without reading the schemas first. No dependencies. Speaks MCP over stdio.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, '../../..');
const VERSION = fs.readFileSync(path.join(here, '../mac-app/VERSION'), 'utf8').trim();

// ---------- rendering with the real archify renderers (loaded on first use) ----------
let R = null;
async function renderers() {
  if (R) return R;
  const [{ renderSwimlane }, { renderErd }, utils, notices] = await Promise.all([
    import(path.join(repo, 'archify/renderers/swimlane/swimlane-core.mjs')),
    import(path.join(repo, 'archify/renderers/erd/render-erd-core.mjs')),
    import(path.join(repo, 'archify/renderers/shared/utils.mjs')),
    import(path.join(repo, 'archify/renderers/shared/software-notices.mjs')),
  ]);
  const template = fs.readFileSync(path.join(repo, 'archify/assets/template.html'), 'utf8').replace('</head>', `${notices.softwareNoticesHtml}\n</head>`);
  R = { renderSwimlane, renderErd, utils, template };
  return R;
}
const diagnostics = (e) => { const l = e?.archifyDiagnostics || e?.diagnostics; return Array.isArray(l) && l.length ? l.map((d) => d.message || String(d)) : [String(e?.message || e)]; };
async function page(kind, data) {
  const r = await renderers();
  const { links: _links, ...plain } = data || {};   // tab links belong to SPC Flowchart, not to archify's schema
  const d = kind === 'flow' ? { ...plain, schema_version: 1, diagram_type: 'swimlane' } : { ...plain, schema_version: 1, diagram_type: 'erd' };
  const { svg, report } = kind === 'flow' ? r.renderSwimlane(d) : r.renderErd(d), meta = d.meta || {};
  const html = r.utils.applyTemplate(r.template, { title: meta.title, subtitle: meta.subtitle, svg, cards: r.utils.renderCards(d.cards), locale: meta.locale, visualPreset: meta.visual_preset || 'classic', sourceEvidence: null });
  return { html, report };
}

// ---------- project files ----------
const KINDS = { flow: 'Lưu đồ', erd: 'Bảng CSDL', free: 'Vẽ tự do' };
const abs = (p) => path.resolve(String(p).replace(/^~(?=$|\/)/, os.homedir()));
const uid = (p) => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
function blank(kind) {
  if (kind === 'flow') return { meta: { title: 'Quy trình mới' }, lanes: [{ id: 'l1', label: 'Vai trò 1' }], steps: [], edges: [] };
  if (kind === 'erd') return { meta: { title: 'Sơ đồ CSDL mới' }, entities: [], relationships: [] };
  return { meta: { title: 'Trang vẽ tự do' }, grid: true, layers: [{ id: 'L1', name: 'Lớp 1' }], curLayer: 'L1', cur: 0, shapes: [], edges: [], pages: [{ id: 'p1', name: 'Trang 1', shapes: [], edges: [] }] };
}
function readProject(p) {
  const f = abs(p); if (!fs.existsSync(f)) throw new Error('Không thấy tệp: ' + f + '. Tạo bằng spc_project_create.');
  const j = JSON.parse(fs.readFileSync(f, 'utf8')); if (j.diagram_type !== 'spc-project') throw new Error('Không phải tệp dự án SPC (.spcproj.json).');
  return { f, j };
}
function writeProject(f, j) { const tmp = f + '.tmp'; fs.writeFileSync(tmp, JSON.stringify(j, null, 2)); fs.renameSync(tmp, f); }
function pickSheet(j, tab) {
  const list = j.sheets || []; if (!list.length) throw new Error('Dự án chưa có tab nào');
  if (tab === undefined || tab === null || tab === '') return list[Math.min(j.active || 0, list.length - 1)];
  if (typeof tab === 'number' || /^\d+$/.test(String(tab))) { const s = list[+tab]; if (s) return s; }
  const t = String(tab).toLowerCase(), s = list.find((x) => x.title.toLowerCase() === t) || list.find((x) => x.title.toLowerCase().includes(t));
  if (!s) throw new Error('Không thấy tab "' + tab + '". Các tab: ' + list.map((x, i) => i + ':' + x.title).join(', '));
  return s;
}
const count = (s) => (s.kind === 'flow' ? `${s.data.steps?.length || 0} bước, ${s.data.lanes?.length || 0} làn, ${s.data.edges?.length || 0} mũi tên` : s.kind === 'erd' ? `${s.data.entities?.length || 0} bảng, ${s.data.relationships?.length || 0} quan hệ` : `${(s.data.pages || []).reduce((n, p) => n + (p.shapes || []).length, 0) || s.data.shapes?.length || 0} hình`);
function freePage(d) {   // the page being edited, creating the pages list for old files
  d.pages ||= [{ id: 'p1', name: 'Trang 1', shapes: d.shapes || [], edges: d.edges || [] }]; d.cur = Math.min(d.cur || 0, d.pages.length - 1);
  const pg = d.pages[d.cur]; pg.shapes ||= []; pg.edges ||= []; return pg;
}
const d_sync = (d, pg) => { d.shapes = pg.shapes; d.edges = pg.edges; };
async function check(s) {   // returns [] when archify renders it
  if (s.kind === 'free') return [];
  try { await page(s.kind, s.data); return []; } catch (e) { return diagnostics(e); }
}
async function saveSheet(f, j, s, note) {
  const bad = await check(s);
  if (bad.length) return { text: 'Chưa lưu: archify báo lỗi. ' + bad.slice(0, 6).join(' | '), isError: true };
  writeProject(f, j); return { text: note + ` Tab "${s.title}": ${count(s)}.` };
}
const sanitize = (s) => String(s).replace(/[^A-Za-z0-9_]+/g, '_').replace(/^_+|_+$/g, '') || 'x';

// ---------- template library: the same file the app uses ----------
const NO_CAT = 'Chưa phân loại';
function libPath() {
  if (process.env.SPC_FLOWCHART_LIBRARY) return abs(process.env.SPC_FLOWCHART_LIBRARY);
  return process.platform === 'darwin' ? path.join(os.homedir(), 'Library/Application Support/SPC Flowchart/library.json') : path.join(os.homedir(), '.config/spc-flowchart/library.json');
}
function readLib() {
  let lib = { version: 1, cats: [], templates: [] };
  try { const j = JSON.parse(fs.readFileSync(libPath(), 'utf8')); if (Array.isArray(j.templates)) lib = j; } catch { /* no library yet */ }
  lib.cats = Array.isArray(lib.cats) ? lib.cats : [];
  for (const t of lib.templates) for (let i = 1; i <= t.path.length; i++) addCat(lib, t.path.slice(0, i));
  return lib;
}
function writeLib(lib) { const f = libPath(); fs.mkdirSync(path.dirname(f), { recursive: true }); const tmp = f + '.tmp'; fs.writeFileSync(tmp, JSON.stringify(lib, null, 1)); fs.renameSync(tmp, f); }
const sameP = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);
const startsP = (p, pre) => pre.length <= p.length && pre.every((x, i) => x === p[i]);
function addCat(lib, p) { for (let i = 1; i <= p.length; i++) if (!lib.cats.some((c) => sameP(c, p.slice(0, i)))) lib.cats.push(p.slice(0, i)); }
const normCat = (c) => { const p = (Array.isArray(c) ? c : String(c || '').split('>')).map((x) => String(x).trim()).filter(Boolean).slice(0, 3); return p.length ? p : [NO_CAT]; };
function findTemplate(lib, key) {
  const k = String(key).toLowerCase(), byId = lib.templates.find((t) => t.id === key); if (byId) return byId;
  const exact = lib.templates.filter((t) => t.name.toLowerCase() === k); if (exact.length === 1) return exact[0];
  const part = lib.templates.filter((t) => t.name.toLowerCase().includes(k)); if (part.length === 1) return part[0];
  throw new Error(part.length > 1 || exact.length > 1 ? 'Nhiều mẫu khớp "' + key + '": ' + (exact.length ? exact : part).map((t) => t.id + ' ' + t.name).join('; ') + '. Dùng id.' : 'Không thấy mẫu "' + key + '". Dùng spc_library_list để tìm.');
}
const tplKinds = (t) => [...new Set(t.sheets.map((s) => s.kind))].join('+');

// ---------- the guide (kept short on purpose) ----------
const GUIDE = {
  all: `SPC Flowchart: dự án = tệp .spcproj.json gồm nhiều tab. Mỗi tab có kind: flow (lưu đồ làn dọc), erd (bảng CSDL), free (vẽ tự do, chỉ chỉnh được trong app).
Kho mẫu (nhóm cấp 1-2-3, dùng chung với app): spc_library_list để tìm, spc_library_use để dùng, spc_library_save để lưu thành mẫu.\nQuy trình làm việc nhanh: spc_project_create -> spc_flow_add_steps / spc_flow_connect hoặc spc_erd_add_tables -> spc_validate -> spc_export -> spc_open.
Tab chọn bằng số thứ tự (0, 1...) hoặc tên; bỏ trống là tab đang xem. Hỏi spc_guide topic=flow|erd|free|export để xem chi tiết từng loại.`,
  flow: `flow (swimlane): lanes[{id,label}], steps[{id,lane,row,span? (trải nhiều làn),label,shape?,description?,cells?,tables?}], edges[{from,to,label?}].
shape: step (mặc định) | decision | terminator (bước đầu và cuối) | subprocess. row là số hàng, tăng dần từ 1. Mỗi bước nằm đúng 1 làn.
Cột phụ (thời gian, biểu mẫu): layout.columns[{id,title,width,spans?}], rồi mỗi bước điền cells:{<id cột>:"chữ"}. steps[].tables: id bảng CSDL bước đó đọc ghi.
Dùng spc_flow_add_steps (tự đặt id, hàng, nối mũi tên tuần tự nếu chain=true) và spc_flow_connect cho nhánh rẽ.
Nối sang quy trình khác: spc_link {tab, id bước, to: tên tab đích}; trong app bấm bước (chế độ xem) hoặc Cmd/Ctrl + bấm (đang sửa) để chuyển tab.`,
  erd: `erd: entities[{id,label,pos:[x,y] hoặc row/col,sublabel?,attributes[{name,type?,key?(pk|fk|uk),references?("Bang.cot"),description?,style?(muted|manual),details?}]}], relationships[{from,to,fromCardinality,toCardinality,hue?}].
sublabel ghi nguồn bảng, dùng **đậm**. Cột có references thì spc_erd_add_tables tự thêm quan hệ many -> one. layout:{mode:"grid",anchor:"column",cardinalityStyle:"text"} để đường nối chạy tới đúng cột và hiện 1, N.`,
  free: `free (vẽ tự do): shapes[{id,type,x,y,w,h,text,fill,stroke}], edges[{id,a:{shape,port}|{x,y},b:...,kind:straight|elbow|curved,arrow}]. Có 45 hình (rect, round, diamond, ellipse, cylinder, cloud...). Dùng spc_free_add để thêm hình và đường nối; xem và xuất trong app.`,
  free_erd: `Bảng CSDL trong tab vẽ tự do (kéo thả, sửa trường, nối trường với trường như Power BI): dùng spc_free_erd (bảng + quan hệ \"Bang.cot\", card 1:1|1:N|N:1|N:N, line solid|dash|dot|dashdot, mỗi quan hệ tự có màu) và spc_field_note (ý nghĩa, ai cấp, ví dụ, dùng nối). Trong app: rê vào trường để xem ghi chú, nhấp đúp để ghim sáng cả chuỗi quan hệ, chú giải quan hệ ở bảng bên phải cho ẩn hoặc hiện từng đường.`,
  export: `spc_export: format html (một tệp, nhiều tab có thanh chọn) hoặc pdf (khổ A5,A4,A3,A2,Letter,Legal,Tabloid hoặc width_mm x height_mm; lề mm; hướng auto|landscape|portrait). PDF dùng Chrome headless: đặt ARCHIFY_CHROME nếu Chrome không ở chỗ mặc định. Tab free không xuất được qua MCP, dùng app.`,
};

// ---------- exports ----------
const PAPERS = { A5: [148, 210], A4: [210, 297], A3: [297, 420], A2: [420, 594], Letter: [215.9, 279.4], Legal: [215.9, 355.6], Tabloid: [279.4, 431.8] };
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const slug = (t) => String(t || 'du-an').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').toLowerCase() || 'du-an';
function printCss(chMm) { return `@media print{.reader-rail,.cards,.toolbar,.archify-toast{display:none!important}html,body{height:auto!important;min-height:0!important;padding:0!important;overflow:visible!important}.container{height:auto!important;max-width:none!important}.diagram-container{height:${chMm}mm!important;width:100%!important;overflow:visible!important;transform:none!important}.diagram-container>svg{width:100%!important;height:100%!important;max-width:none!important;max-height:none!important;min-width:0!important}}`; }
// A linked step jumps to its tab inside the one-file bundle (the page posts a message to the bundle's tab bar).
function injectLinks(html, links) {
  if (!links || !Object.keys(links).length) return html;
  const js = `(function(L){document.addEventListener('click',function(e){var g=e.target.closest&&e.target.closest('[data-node-id]');if(!g)return;var t=L[g.getAttribute('data-node-id')];if(t)parent.postMessage({spcGoto:t},'*')});Object.keys(L).forEach(function(id){var n=document.querySelector('[data-node-id="'+id+'"]');if(n)n.style.cursor='pointer'})})(${JSON.stringify(links).replace(/</g, '\\u003c')})`;
  const i = html.toLowerCase().lastIndexOf('</body>'); return i < 0 ? html : html.slice(0, i) + '<script>' + js + '<\/script>' + html.slice(i);
}
function chromePath() {
  const c = [process.env.ARCHIFY_CHROME, '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser', 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'].filter(Boolean);
  return c.find((p) => fs.existsSync(p));
}
async function doExport(a) {
  const { f, j } = readProject(a.path), fmt = a.format || 'html', outDir = abs(a.out_dir || path.dirname(f)); fs.mkdirSync(outDir, { recursive: true });
  const want = a.tabs && a.tabs.length ? a.tabs.map((t) => pickSheet(j, t)) : j.sheets, items = [], notes = [];
  for (const s of want) {
    if (s.kind === 'free') { notes.push(`Bỏ qua tab "${s.title}" (vẽ tự do chỉ xuất được trong app).`); continue; }
    try { items.push({ title: s.title, html: injectLinks((await page(s.kind, s.data)).html, s.kind === 'flow' || s.kind === 'erd' ? s.data.links : null) }); } catch (e) { notes.push(`Tab "${s.title}" lỗi: ${diagnostics(e).slice(0, 3).join(' | ')}`); }
  }
  if (!items.length) return { text: 'Không có tab nào xuất được. ' + notes.join(' '), isError: true };
  const base = path.join(outDir, slug(j.name));
  if (fmt === 'html') {
    let html;
    if (items.length === 1) html = items[0].html;
    else html = `<!doctype html><html lang="vi"><head><meta charset="utf-8"><title>${esc(j.name)}</title><style>html,body{margin:0;height:100%;font:13px -apple-system,Segoe UI,sans-serif;background:#ececf0}.top{display:flex;gap:6px;align-items:center;padding:8px 12px;background:#fff;border-bottom:1px solid #ddd}.top button{border:0;background:#eee;padding:6px 12px;border-radius:8px;cursor:pointer}.top button.on{background:#007aff;color:#fff}iframe{width:100%;height:calc(100% - 46px);border:0}iframe[hidden]{display:none}</style></head><body><div class="top"><b>${esc(j.name)}</b>${items.map((it, i) => `<button data-i="${i}"${i ? '' : ' class="on"'}>${esc(it.title)}</button>`).join('')}</div>${items.map((it, i) => `<iframe${i ? ' hidden' : ''} srcdoc="${esc(it.html)}"></iframe>`).join('')}<script>document.querySelectorAll('.top button').forEach(function(b){b.onclick=function(){document.querySelectorAll('.top button').forEach(function(x){x.classList.toggle('on',x===b)});document.querySelectorAll('iframe').forEach(function(f,i){f.hidden=i!==+b.dataset.i})}});window.addEventListener('message',function(e){var t=e.data&&e.data.spcGoto;if(!t)return;var bs=document.querySelectorAll('.top button');for(var i=0;i<bs.length;i++){if(bs[i].textContent.trim().toLowerCase()===String(t).trim().toLowerCase()){bs[i].click();return}}})<\/script></body></html>`;
    fs.writeFileSync(base + '.html', html); return { text: `Đã xuất ${base}.html (${items.length} tab). ${notes.join(' ')}`.trim() };
  }
  if (fmt === 'pdf') {
    const chrome = chromePath(); if (!chrome) return { text: 'Không thấy Chrome để in PDF. Đặt biến ARCHIFY_CHROME trỏ tới Chrome, hoặc dùng format html.', isError: true };
    const [bw, bh] = a.width_mm && a.height_mm ? [a.width_mm, a.height_mm] : PAPERS[a.paper || 'A4'] || PAPERS.A4, land = (a.orientation || 'landscape') !== 'portrait', m = a.margin_mm ?? 10;
    const pw = land ? Math.max(bw, bh) : Math.min(bw, bh), ph = land ? Math.min(bw, bh) : Math.max(bw, bh), cw = +(pw - 2 * m - 1).toFixed(1), ch = +(ph - 2 * m - 3).toFixed(1);
    const secs = items.map((it) => `<section class="pg"><iframe style="width:${cw}mm;height:${ch}mm;border:0" srcdoc="${esc(it.html.replace('</head>', `<style>${printCss(Math.max(40, ch - 16))}</style></head>`))}"></iframe></section>`).join('');
    const tmp = path.join(os.tmpdir(), uid('spc-pdf-') + '.html');
    fs.writeFileSync(tmp, `<!doctype html><html><head><meta charset="utf-8"><style>@page{size:${pw}mm ${ph}mm;margin:${m}mm}html,body{margin:0;background:#fff}.pg{width:${cw}mm;height:${ch}mm;break-after:page;page-break-after:always;overflow:hidden}.pg:last-child{break-after:auto;page-break-after:auto}</style></head><body>${secs}</body></html>`);
    const r = spawnSync(chrome, ['--headless=new', '--disable-gpu', '--no-pdf-header-footer', `--print-to-pdf=${base}.pdf`, '--virtual-time-budget=4000', 'file://' + tmp], { encoding: 'utf8', timeout: 90000 });
    fs.rmSync(tmp, { force: true });
    if (!fs.existsSync(base + '.pdf')) return { text: 'Chrome không tạo được PDF. ' + String(r.stderr || '').slice(0, 300), isError: true };
    return { text: `Đã xuất ${base}.pdf (${items.length} tab, ${pw}x${ph} mm, lề ${m} mm). ${notes.join(' ')}`.trim() };
  }
  return { text: 'format phải là html hoặc pdf', isError: true };
}

// ---------- tools ----------
const tabProp = { description: 'Số thứ tự tab (0, 1...) hoặc tên tab. Bỏ trống là tab đang xem.' };
const pathProp = { type: 'string', description: 'Đường dẫn tệp .spcproj.json' };
const TOOLS = [
  { name: 'spc_guide', description: 'Hướng dẫn rất ngắn về định dạng dự án, lưu đồ, bảng CSDL, vẽ tự do và xuất. Gọi trước khi làm nếu chưa rõ.', inputSchema: { type: 'object', properties: { topic: { type: 'string', enum: ['all', 'flow', 'erd', 'free', 'free_erd', 'export'] } } }, run: async (a) => ({ text: GUIDE[a.topic || 'all'] || GUIDE.all }) },
  { name: 'spc_project_create', description: 'Tạo tệp dự án mới với các tab trống. sheets: [{kind: flow|erd|free, title}]. Mặc định một tab lưu đồ.', inputSchema: { type: 'object', required: ['path'], properties: { path: pathProp, name: { type: 'string' }, sheets: { type: 'array', items: { type: 'object', properties: { kind: { type: 'string', enum: ['flow', 'erd', 'free'] }, title: { type: 'string' } } } }, overwrite: { type: 'boolean' } } },
    run: async (a) => {
      let f = abs(a.path); if (!/\.spcproj\.json$/.test(f)) f = f.replace(/\.json$/, '') + '.spcproj.json';
      if (fs.existsSync(f) && !a.overwrite) return { text: 'Tệp đã có: ' + f + '. Đặt overwrite=true nếu muốn ghi đè.', isError: true };
      const sheets = (a.sheets && a.sheets.length ? a.sheets : [{ kind: 'flow' }]).map((s) => { const k = KINDS[s.kind] ? s.kind : 'flow', d = blank(k); if (s.title) d.meta.title = s.title; return { title: s.title || d.meta.title, kind: k, data: d }; });
      fs.mkdirSync(path.dirname(f), { recursive: true }); writeProject(f, { diagram_type: 'spc-project', version: 1, name: a.name || path.basename(f).replace(/\.spcproj\.json$/, ''), active: 0, sheets });
      return { text: `Đã tạo ${f} với ${sheets.length} tab: ${sheets.map((s, i) => i + ':' + s.title + ' (' + s.kind + ')').join(', ')}.` };
    } },
  { name: 'spc_project_info', description: 'Xem nhanh dự án: tên và từng tab (loại, tiêu đề, số bước hoặc bảng). Không trả toàn bộ dữ liệu.', inputSchema: { type: 'object', required: ['path'], properties: { path: pathProp } },
    run: async (a) => { const { j } = readProject(a.path); return { text: `${j.name}. Tab đang xem: ${j.active || 0}.\n` + j.sheets.map((s, i) => `${i}. ${s.title} [${s.kind}] ${count(s)}`).join('\n') }; } },
  { name: 'spc_sheet_get', description: 'Đọc dữ liệu JSON của một tab. Dùng khi cần sửa chi tiết; ưu tiên spc_project_info để đỡ tốn token.', inputSchema: { type: 'object', required: ['path'], properties: { path: pathProp, tab: tabProp } },
    run: async (a) => { const { j } = readProject(a.path), s = pickSheet(j, a.tab); return { text: JSON.stringify({ title: s.title, kind: s.kind, data: s.data }) }; } },
  { name: 'spc_sheet_set', description: 'Thay toàn bộ dữ liệu một tab, hoặc thêm tab mới (new=true, cần kind). Kiểm bằng archify trước khi lưu.', inputSchema: { type: 'object', required: ['path', 'data'], properties: { path: pathProp, tab: tabProp, data: { type: 'object' }, new: { type: 'boolean' }, kind: { type: 'string', enum: ['flow', 'erd', 'free'] }, title: { type: 'string' } } },
    run: async (a) => {
      const { f, j } = readProject(a.path); let s;
      if (a.new) { if (!KINDS[a.kind]) throw new Error('Cần kind khi thêm tab mới'); s = { title: a.title || a.data?.meta?.title || KINDS[a.kind], kind: a.kind, data: a.data }; j.sheets.push(s); }
      else { s = pickSheet(j, a.tab); s.data = a.data; if (a.title) s.title = a.title; }
      return saveSheet(f, j, s, a.new ? 'Đã thêm tab.' : 'Đã thay dữ liệu.');
    } },
  { name: 'spc_sheet_patch', description: 'Sửa nhỏ một tab bằng danh sách thao tác kiểu JSON Patch: {op: add|replace|remove, path: "/steps/-" hoặc "/entities/0/label", value}. Tiết kiệm token hơn ghi lại cả tab.', inputSchema: { type: 'object', required: ['path', 'ops'], properties: { path: pathProp, tab: tabProp, ops: { type: 'array', items: { type: 'object', required: ['op', 'path'], properties: { op: { type: 'string', enum: ['add', 'replace', 'remove'] }, path: { type: 'string' }, value: {} } } } } },
    run: async (a) => {
      const { f, j } = readProject(a.path), s = pickSheet(j, a.tab);
      for (const o of a.ops) {
        const keys = o.path.split('/').slice(1).map((k) => k.replace(/~1/g, '/').replace(/~0/g, '~')), last = keys.pop(); let cur = s.data;
        for (const k of keys) { cur = cur?.[k]; if (cur === undefined) throw new Error('Không thấy đường dẫn ' + o.path); }
        if (Array.isArray(cur)) { const i = last === '-' ? cur.length : +last; if (o.op === 'add') cur.splice(i, 0, o.value); else if (o.op === 'replace') cur[i] = o.value; else cur.splice(i, 1); }
        else if (o.op === 'remove') delete cur[last]; else cur[last] = o.value;
      }
      return saveSheet(f, j, s, `Đã áp ${a.ops.length} thao tác.`);
    } },
  { name: 'spc_flow_add_steps', description: 'Thêm làn và bước vào tab lưu đồ. steps: [{lane (id hoặc tên làn), label, span? (số làn trải ra), shape?, description?, cells?, tables?}]. Tự đặt id và hàng; chain=true nối mũi tên từ bước trước.', inputSchema: { type: 'object', required: ['path', 'steps'], properties: { path: pathProp, tab: tabProp, lanes: { type: 'array', items: { type: 'object', properties: { id: { type: 'string' }, label: { type: 'string' } } } }, steps: { type: 'array', items: { type: 'object', required: ['lane', 'label'], properties: { id: { type: 'string' }, lane: { type: 'string' }, label: { type: 'string' }, span: { type: 'number', minimum: 1, description: 'Độ rộng bước tính bằng số làn, từ làn của nó sang phải, có thể lẻ như 1.5 (nhiều bộ phận cùng làm một bước)' }, offset: { type: 'number', minimum: 0, maximum: 1, description: 'Dịch bước sang phải bao nhiêu làn (0 đến 1)' }, shape: { type: 'string', enum: ['step', 'decision', 'terminator', 'subprocess'] }, description: { type: 'string' }, row: { type: 'number' }, cells: { type: 'object' }, tables: { type: 'array', items: { type: 'string' } } } } }, chain: { type: 'boolean' } } },
    run: async (a) => {
      const { f, j } = readProject(a.path), s = pickSheet(j, a.tab); if (s.kind !== 'flow') throw new Error('Tab này không phải lưu đồ');
      const d = s.data; d.lanes ||= []; d.steps ||= []; d.edges ||= [];
      for (const l of a.lanes || []) { const id = l.id || sanitize(l.label).toLowerCase(); if (!d.lanes.some((x) => x.id === id)) d.lanes.push({ id, label: l.label || id }); }
      const laneId = (v) => { const m = d.lanes.find((l) => l.id === v) || d.lanes.find((l) => l.label.toLowerCase() === String(v).toLowerCase()); if (m) return m.id; const id = sanitize(v).toLowerCase(); d.lanes.push({ id, label: String(v) }); return id; };
      let prev = d.steps.length ? d.steps[d.steps.length - 1] : null, row = d.steps.reduce((m, x) => Math.max(m, x.row || 0), 0);
      for (const st of a.steps) {
        const n = { id: st.id || 's' + (d.steps.length + 1), lane: laneId(st.lane), row: st.row || ++row, label: st.label };
        if (st.row) row = Math.max(row, st.row); if (st.span > 1) n.span = st.span; if (st.offset > 0) n.offset = st.offset; if (st.shape && st.shape !== 'step') n.shape = st.shape; if (st.description) n.description = st.description; if (st.cells) n.cells = st.cells; if (st.tables) n.tables = st.tables;
        d.steps.push(n); if (a.chain && prev) d.edges.push({ from: prev.id, to: n.id }); prev = n;
      }
      return saveSheet(f, j, s, `Đã thêm ${a.steps.length} bước.`);
    } },
  { name: 'spc_flow_connect', description: 'Thêm mũi tên giữa các bước (nhánh rẽ, vòng lại). edges: [{from, to, label?}] với from và to là id bước.', inputSchema: { type: 'object', required: ['path', 'edges'], properties: { path: pathProp, tab: tabProp, edges: { type: 'array', items: { type: 'object', required: ['from', 'to'], properties: { from: { type: 'string' }, to: { type: 'string' }, label: { type: 'string' }, fromSide: { type: 'string' }, toSide: { type: 'string' } } } } } },
    run: async (a) => { const { f, j } = readProject(a.path), s = pickSheet(j, a.tab); if (s.kind !== 'flow') throw new Error('Tab này không phải lưu đồ'); s.data.edges ||= []; for (const e of a.edges) if (!s.data.edges.some((x) => x.from === e.from && x.to === e.to)) s.data.edges.push(e); return saveSheet(f, j, s, `Đã thêm ${a.edges.length} mũi tên.`); } },
  { name: 'spc_erd_add_tables', description: 'Thêm bảng vào tab sơ đồ CSDL. tables: [{id, sublabel? (ghi nguồn, hỗ trợ **đậm**), columns:[{name, type?, key? (pk|fk|uk), references? ("Bang.cot"), description?}]}]. Cột có references tự tạo quan hệ nhiều-một nếu chưa có. Tự đặt vị trí nếu thiếu.', inputSchema: { type: 'object', required: ['path', 'tables'], properties: { path: pathProp, tab: tabProp, tables: { type: 'array', items: { type: 'object', required: ['id', 'columns'], properties: { id: { type: 'string' }, label: { type: 'string' }, sublabel: { type: 'string' }, pos: { type: 'array', items: { type: 'number' } }, columns: { type: 'array', items: { type: 'object', required: ['name'], properties: { name: { type: 'string' }, type: { type: 'string' }, key: { type: 'string', enum: ['pk', 'fk', 'uk'] }, references: { type: 'string' }, description: { type: 'string' } } } } } } } } },
    run: async (a) => {
      const { f, j } = readProject(a.path), s = pickSheet(j, a.tab); if (s.kind !== 'erd') throw new Error('Tab này không phải sơ đồ bảng');
      const d = s.data; d.entities ||= []; d.relationships ||= []; let added = 0;
      for (const t of a.tables) {
        const i = d.entities.length, e = { id: t.id, label: t.label || t.id, pos: t.pos || [60 + (i % 3) * 340, 60 + Math.floor(i / 3) * 320], attributes: t.columns.map((c) => ({ ...c, ...(c.references && !c.key ? { key: 'fk' } : {}) })) };
        if (t.sublabel) e.sublabel = t.sublabel; const at = d.entities.findIndex((x) => x.id === t.id); if (at >= 0) { e.pos = d.entities[at].pos; d.entities[at] = e; } else { d.entities.push(e); added++; }
      }
      for (const e of d.entities) for (const c of e.attributes) if (c.references) { const to = c.references.split('.')[0]; if (d.entities.some((x) => x.id === to) && !d.relationships.some((r) => r.from === e.id && r.to === to)) d.relationships.push({ from: e.id, to, fromCardinality: 'many', toCardinality: 'one' }); }
      d.layout ||= { anchor: 'column', cardinalityStyle: 'text' };
      return saveSheet(f, j, s, `Đã thêm ${added} bảng (cập nhật ${a.tables.length - added}).`);
    } },
  { name: 'spc_erd_relate', description: 'Thêm quan hệ giữa hai bảng. relations: [{from, to, fromCardinality?, toCardinality?}], mặc định nhiều-một.', inputSchema: { type: 'object', required: ['path', 'relations'], properties: { path: pathProp, tab: tabProp, relations: { type: 'array', items: { type: 'object', required: ['from', 'to'], properties: { from: { type: 'string' }, to: { type: 'string' }, fromCardinality: { type: 'string' }, toCardinality: { type: 'string' }, hue: { type: 'string' } } } } } },
    run: async (a) => { const { f, j } = readProject(a.path), s = pickSheet(j, a.tab); if (s.kind !== 'erd') throw new Error('Tab này không phải sơ đồ bảng'); s.data.relationships ||= []; for (const r of a.relations) s.data.relationships.push({ fromCardinality: 'many', toCardinality: 'one', ...r }); return saveSheet(f, j, s, `Đã thêm ${a.relations.length} quan hệ.`); } },
  { name: 'spc_free_add', description: 'Thêm hình và đường nối vào tab vẽ tự do. shapes: [{type (rect|round|diamond|ellipse|text|cylinder...), x, y, w?, h?, text?, fill?, stroke?, key?}]; edges: [{from, to}] với from/to là key hoặc số thứ tự hình vừa thêm.', inputSchema: { type: 'object', required: ['path'], properties: { path: pathProp, tab: tabProp, shapes: { type: 'array', items: { type: 'object', required: ['type', 'x', 'y'], properties: { key: { type: 'string' }, type: { type: 'string' }, x: { type: 'number' }, y: { type: 'number' }, w: { type: 'number' }, h: { type: 'number' }, text: { type: 'string' }, fill: { type: 'string' }, stroke: { type: 'string' } } } }, edges: { type: 'array', items: { type: 'object', required: ['from', 'to'], properties: { from: {}, to: {}, label: { type: 'string' }, kind: { type: 'string' } } } } } },
    run: async (a) => {
      const { f, j } = readProject(a.path), s = pickSheet(j, a.tab); if (s.kind !== 'free') throw new Error('Tab này không phải vẽ tự do');
      const d = s.data; d.pages ||= [{ id: 'p1', name: 'Trang 1', shapes: d.shapes || [], edges: d.edges || [] }]; d.cur = Math.min(d.cur || 0, d.pages.length - 1);
      const pg = d.pages[d.cur]; pg.shapes ||= []; pg.edges ||= []; const keys = {}; let n = 0;
      for (const sh of a.shapes || []) { const id = uid('n') + n++; if (sh.key) keys[sh.key] = id; keys[(a.shapes || []).indexOf(sh)] = id; pg.shapes.push({ id, type: sh.type, x: sh.x, y: sh.y, w: sh.w || 120, h: sh.h || 60, text: sh.text || '', fill: sh.fill || '#ffffff', stroke: sh.stroke || '#1d1d1f', sw: 1.5, fs: 13, color: '#1d1d1f' }); }
      for (const e of a.edges || []) { const A = keys[e.from] || e.from, B = keys[e.to] || e.to; pg.edges.push({ id: uid('e') + n++, a: { shape: A, port: 'r' }, b: { shape: B, port: 'l' }, kind: e.kind || 'straight', arrow: 'end', dash: false, color: '#1d1d1f', sw: 1.6, ...(e.label ? { label: e.label } : {}) }); }
      d.shapes = pg.shapes; d.edges = pg.edges; writeProject(f, j); return { text: `Đã thêm ${(a.shapes || []).length} hình, ${(a.edges || []).length} đường nối vào "${s.title}".` };
    } },
  { name: 'spc_free_erd', description: 'Thêm bảng CSDL (có trường) và quan hệ trường-với-trường vào tab vẽ tự do, trộn được với hình lưu đồ trong cùng trang. tables: [{key?, text, sub? (ghi nguồn), x, y, w?, attrs:[{name, type?, key? (pk|fk|uk), note? (ý nghĩa), who? (ai cấp), ex? (ví dụ), use? (ok|mid|no = dùng nối)}]}]; relations: [{from:"Bang.cot", to:"Bang.cot", card? (1:1|1:N|N:1|N:N, mặc định N:1), line? (solid|dash|dot|dashdot), color?, label?}]. Bảng trong relations tìm theo key hoặc tên bảng, kể cả bảng đã có trên trang. Mỗi quan hệ tự có màu riêng nếu không chỉ định color.', inputSchema: { type: 'object', required: ['path'], properties: { path: pathProp, tab: tabProp, tables: { type: 'array', items: { type: 'object', required: ['text', 'x', 'y'], properties: { key: { type: 'string' }, text: { type: 'string' }, sub: { type: 'string' }, x: { type: 'number' }, y: { type: 'number' }, w: { type: 'number' }, fill: { type: 'string' }, stroke: { type: 'string' }, attrs: { type: 'array', items: { type: 'object', required: ['name'], properties: { name: { type: 'string' }, type: { type: 'string' }, key: { type: 'string', enum: ['', 'pk', 'fk', 'uk'] }, note: { type: 'string' }, who: { type: 'string' }, ex: { type: 'string' }, use: { type: 'string', enum: ['', 'ok', 'mid', 'no'] } } } } } } }, relations: { type: 'array', items: { type: 'object', required: ['from', 'to'], properties: { from: { type: 'string' }, to: { type: 'string' }, card: { type: 'string', enum: ['1:1', '1:N', 'N:1', 'N:N'] }, line: { type: 'string', enum: ['solid', 'dash', 'dot', 'dashdot'] }, color: { type: 'string' }, label: { type: 'string' } } } } } },
    run: async (a) => {
      const { f, j } = readProject(a.path), s = pickSheet(j, a.tab); if (s.kind !== 'free') throw new Error('Tab này không phải vẽ tự do');
      const pg = freePage(s.data), keys = {}; let n = 0;
      for (const t of a.tables || []) {
        const id = uid('t') + n++; if (t.key) keys[t.key] = id; keys[t.text] = id;
        pg.shapes.push({ id, type: 'erd', x: t.x, y: t.y, w: t.w || 300, h: 120, text: t.text, sub: t.sub || '', fill: t.fill || '#ffffff', stroke: t.stroke || '#6d5bd0', sw: 1.4, fs: 13, color: '#1d1d1f', attrs: (t.attrs || []).map((q) => ({ name: q.name, type: q.type || '', key: q.key || '', ...(q.note ? { note: q.note } : {}), ...(q.who ? { who: q.who } : {}), ...(q.ex ? { ex: q.ex } : {}), ...(q.use ? { use: q.use } : {}) })) });
      }
      const end = (ref) => {   // "Bang.cot" -> {shape,row}
        const dot = String(ref).lastIndexOf('.'), tn = dot < 0 ? ref : ref.slice(0, dot), fn = dot < 0 ? '' : ref.slice(dot + 1);
        const sh = pg.shapes.find((x) => x.type === 'erd' && (x.id === keys[tn] || x.text === tn)); if (!sh) throw new Error('Không thấy bảng "' + tn + '" trên trang');
        const row = fn ? sh.attrs.findIndex((q) => q.name === fn) : -1; if (fn && row < 0) throw new Error('Bảng "' + tn + '" không có trường "' + fn + '"');
        return { sh, row };
      };
      const CARD = { '1:1': ['1', '1'], '1:N': ['1', 'N'], 'N:1': ['N', '1'], 'N:N': ['N', 'N'] };
      for (const r of a.relations || []) {
        const A = end(r.from), B = end(r.to), [ca, cb] = CARD[r.card || 'N:1'] || CARD['N:1'], left = A.sh.x + A.sh.w / 2 <= B.sh.x + B.sh.w / 2;
        const mk = (e, port) => ({ shape: e.sh.id, port, ...(e.row >= 0 ? { row: e.row } : {}) });
        pg.edges.push({ id: uid('e') + n++, a: mk(A, left ? 'r' : 'l'), b: mk(B, left ? 'l' : 'r'), kind: 'elbow', arrow: 'none', dash: false, ...(r.line && r.line !== 'solid' ? { dstyle: r.line } : {}), color: r.color || '', sw: 1.6, ca, cb, ...(r.label ? { label: r.label } : {}) });
      }
      d_sync(s.data, pg); writeProject(f, j);
      return { text: `Đã thêm ${(a.tables || []).length} bảng, ${(a.relations || []).length} quan hệ vào "${s.title}". Mở trong app để xem; chọn một trường hoặc nhấp đúp để làm sáng đường nối.` };
    } },
  { name: 'spc_field_note', description: 'Ghi hoặc sửa ghi chú cho trường của bảng CSDL đã có trong tab vẽ tự do (hiện khi rê chuột vào trường trong app). items: [{table, field, note? (ý nghĩa), who? (ai cấp), ex? (ví dụ), use? (ok|mid|no = có dùng để nối bảng không)}]. Giá trị rỗng "" thì xóa mục đó.', inputSchema: { type: 'object', required: ['path', 'items'], properties: { path: pathProp, tab: tabProp, items: { type: 'array', items: { type: 'object', required: ['table', 'field'], properties: { table: { type: 'string' }, field: { type: 'string' }, note: { type: 'string' }, who: { type: 'string' }, ex: { type: 'string' }, use: { type: 'string', enum: ['', 'ok', 'mid', 'no'] } } } } } },
    run: async (a) => {
      const { f, j } = readProject(a.path), s = pickSheet(j, a.tab); if (s.kind !== 'free') throw new Error('Tab này không phải vẽ tự do');
      const pg = freePage(s.data); let done = 0;
      for (const it of a.items) {
        const sh = pg.shapes.find((x) => x.type === 'erd' && x.text === it.table); if (!sh) throw new Error('Không thấy bảng "' + it.table + '"');
        const at = sh.attrs.find((q) => q.name === it.field); if (!at) throw new Error('Bảng "' + it.table + '" không có trường "' + it.field + '"');
        for (const k of ['note', 'who', 'ex', 'use']) if (it[k] !== undefined) { if (it[k]) at[k] = it[k]; else delete at[k]; }
        done++;
      }
      d_sync(s.data, pg); writeProject(f, j); return { text: `Đã ghi chú ${done} trường trong "${s.title}".` };
    } },
  { name: 'spc_link', description: 'Nối các tab của một dự án với nhau: bấm một bước (lưu đồ) một bảng (sơ đồ CSDL) hoặc một hình (vẽ tự do) ở tab này thì mở tab khác, ví dụ hết quy trình 1 thì "bắt đầu quy trình 2". links: [{tab, id, to}] với tab = tab chứa bước, id = id bước (vẽ tự do: id hoặc chữ trong hình), to = tên tab đích (để trống "" để gỡ liên kết). Trong app: chế độ xem bấm bước, hoặc Cmd/Ctrl + bấm khi đang sửa; trang HTML xuất ra cũng bấm được.', inputSchema: { type: 'object', required: ['path', 'links'], properties: { path: pathProp, links: { type: 'array', items: { type: 'object', required: ['tab', 'id', 'to'], properties: { tab: { type: 'string' }, id: { type: 'string' }, to: { type: 'string' } } } } } },
    run: async (a) => {
      const { f, j } = readProject(a.path); let n = 0;
      for (const l of a.links) {
        const s = pickSheet(j, l.tab), d = s.data;
        if (l.to) pickSheet(j, l.to);   // the target tab must exist
        if (s.kind === 'free') {
          const pages = d.pages || [{ shapes: d.shapes || [] }], sh = pages.flatMap((p) => p.shapes || []).find((q) => q.id === l.id || q.text === l.id);
          if (!sh) throw new Error('Không thấy hình "' + l.id + '" trong tab "' + s.title + '"');
          if (l.to) sh.link = pickSheet(j, l.to).title; else delete sh.link;
        } else {
          const found = s.kind === 'erd' ? (d.entities || []).some((q) => q.id === l.id) : (d.steps || []).some((q) => q.id === l.id);
          if (!found) throw new Error('Không thấy ' + (s.kind === 'erd' ? 'bảng' : 'bước') + ' "' + l.id + '" trong tab "' + s.title + '"');
          d.links ||= {}; if (l.to) d.links[l.id] = pickSheet(j, l.to).title; else delete d.links[l.id]; if (!Object.keys(d.links).length) delete d.links;
        }
        n++;
      }
      writeProject(f, j); return { text: `Đã đặt ${n} liên kết giữa các tab.` };
    } },
  { name: 'spc_validate', description: 'Kiểm tra dự án bằng bộ vẽ archify thật. Trả về từng tab đạt hay lỗi (kèm lý do ngắn). Nhanh, không cần Chrome.', inputSchema: { type: 'object', required: ['path'], properties: { path: pathProp, tab: tabProp } },
    run: async (a) => { const { j } = readProject(a.path), list = a.tab === undefined ? j.sheets : [pickSheet(j, a.tab)], out = []; let bad = false; for (const s of list) { const e = await check(s); if (e.length) bad = true; out.push(`${s.title} [${s.kind}]: ${e.length ? 'LỖI ' + e.slice(0, 5).join(' | ') : 'đạt'}`); } return { text: out.join('\n'), isError: bad }; } },
  { name: 'spc_finalize', description: 'Chạy đủ 4 cổng kiểm của archify (validate, deliver, check, browser-check) cho một tab lưu đồ hoặc bảng. Cần Chrome. Dùng trước khi giao bản chính thức.', inputSchema: { type: 'object', required: ['path'], properties: { path: pathProp, tab: tabProp, out_dir: { type: 'string' } } },
    run: async (a) => {
      const { f, j } = readProject(a.path), s = pickSheet(j, a.tab); if (s.kind === 'free') throw new Error('Tab vẽ tự do không qua cổng archify');
      const chrome = chromePath(); if (!chrome) return { text: 'Không thấy Chrome (đặt ARCHIFY_CHROME).', isError: true };
      const dir = abs(a.out_dir || path.join(path.dirname(f), 'finalize-' + Date.now())); fs.mkdirSync(dir, { recursive: true });
      const inp = path.join(dir, 'in.json'); fs.writeFileSync(inp, JSON.stringify({ ...Object.fromEntries(Object.entries(s.data).filter(([k]) => k !== 'links')), schema_version: 1, diagram_type: s.kind === 'flow' ? 'swimlane' : 'erd' }));
      const r = spawnSync('node', [path.join(repo, 'archify/bin/archify.mjs'), 'finalize', s.kind === 'flow' ? 'swimlane' : 'erd', inp, path.join(dir, 'out.html'), '--quality', 'showcase', '--out-dir', path.join(dir, 'gate'), '--json'], { encoding: 'utf8', env: { ...process.env, ARCHIFY_CHROME: chrome }, timeout: 180000 });
      const txt = (r.stdout || '') + (r.stderr || ''); let ok = r.status === 0; return { text: (ok ? 'Qua đủ 4 cổng. ' : 'Chưa qua. ') + `Kết quả ở ${dir}. ` + txt.slice(-600), isError: !ok };
    } },
  { name: 'spc_export', description: 'Xuất dự án ra HTML (một tệp, nhiều tab có thanh chọn) hoặc PDF (chọn tab, khổ giấy, lề, hướng). Tab vẽ tự do bị bỏ qua (xuất trong app).', inputSchema: { type: 'object', required: ['path'], properties: { path: pathProp, format: { type: 'string', enum: ['html', 'pdf'] }, tabs: { type: 'array', items: {}, description: 'Danh sách tab cần xuất; bỏ trống là tất cả.' }, out_dir: { type: 'string' }, paper: { type: 'string', enum: ['A5', 'A4', 'A3', 'A2', 'Letter', 'Legal', 'Tabloid'] }, width_mm: { type: 'number' }, height_mm: { type: 'number' }, orientation: { type: 'string', enum: ['landscape', 'portrait'] }, margin_mm: { type: 'number' } } }, run: doExport },
  { name: 'spc_library_list', description: 'Xem kho mẫu: cây nhóm cấp 1-2-3 (kèm số mẫu) và danh sách mẫu khớp. Lọc theo query (tên, ghi chú, nhóm), category (ví dụ ["Nhân sự","Chấm công"]) hoặc kind (flow|erd|free).', inputSchema: { type: 'object', properties: { query: { type: 'string' }, category: { type: 'array', items: { type: 'string' } }, kind: { type: 'string', enum: ['flow', 'erd', 'free'] } } },
    run: async (a) => {
      const lib = readLib(), cat = a.category || [], q = (a.query || '').toLowerCase();
      const hit = lib.templates.filter((t) => startsP(t.path, cat) && (!a.kind || t.sheets.some((s) => s.kind === a.kind)) && (!q || (t.name + ' ' + (t.note || '') + ' ' + t.path.join(' ')).toLowerCase().includes(q)));
      const tree = lib.cats.slice().sort((x, y) => x.join('>').localeCompare(y.join('>'), 'vi')).map((c) => '  '.repeat(c.length - 1) + c[c.length - 1] + ' (' + lib.templates.filter((t) => startsP(t.path, c)).length + ')').join('\n');
      return { text: `Kho mẫu ${libPath()}\n${tree || '(chưa có nhóm)'}\n\nMẫu khớp (${hit.length}):\n` + (hit.slice(0, 50).map((t) => `${t.id} | ${t.name} | ${t.path.join(' > ')} | ${tplKinds(t)} ${t.sheets.length} tab${t.note ? ' | ' + t.note.slice(0, 80) : ''}`).join('\n') || '(không có)') };
    } },
  { name: 'spc_library_save', description: 'Lưu một tab (hoặc cả dự án) thành mẫu trong kho, kèm nhóm cấp 1-2-3 (tự tạo nhóm mới nếu chưa có). category: ["Nhân sự","Chấm công","Tăng ca"], có thể chỉ 1 hoặc 2 cấp.', inputSchema: { type: 'object', required: ['path', 'name'], properties: { path: pathProp, tab: tabProp, scope: { type: 'string', enum: ['tab', 'project'] }, name: { type: 'string' }, category: { type: 'array', items: { type: 'string' } }, note: { type: 'string' } } },
    run: async (a) => {
      const { j } = readProject(a.path), list = a.scope === 'project' ? j.sheets : [pickSheet(j, a.tab)], lib = readLib(), p = normCat(a.category);
      const t = { id: uid('t'), name: a.name, path: p, note: a.note || '', created: Date.now(), sheets: list.map((s) => ({ title: s.title, kind: s.kind, data: JSON.parse(JSON.stringify(s.data)) })) };
      lib.templates.push(t); addCat(lib, p); writeLib(lib); return { text: `Đã lưu mẫu "${a.name}" (${t.id}) vào ${p.join(' > ')}: ${list.length} tab.` };
    } },
  { name: 'spc_library_use', description: 'Dùng mẫu trong kho: mode=new tạo tệp dự án mới từ mẫu (path là tệp mới), mode=add thêm các tab của mẫu vào dự án có sẵn. template là id hoặc tên mẫu.', inputSchema: { type: 'object', required: ['template', 'path'], properties: { template: { type: 'string' }, path: pathProp, mode: { type: 'string', enum: ['new', 'add'] }, name: { type: 'string' } } },
    run: async (a) => {
      const lib = readLib(), t = findTemplate(lib, a.template), sheets = t.sheets.map((s) => ({ title: s.title, kind: s.kind, data: JSON.parse(JSON.stringify(s.data)) }));
      if ((a.mode || 'new') === 'add') { const { f, j } = readProject(a.path); j.sheets.push(...sheets); j.active = j.sheets.length - sheets.length; writeProject(f, j); return { text: `Đã thêm ${sheets.length} tab từ mẫu "${t.name}" vào ${f}.` }; }
      let f = abs(a.path); if (!/\.spcproj\.json$/.test(f)) f = f.replace(/\.json$/, '') + '.spcproj.json';
      if (fs.existsSync(f)) return { text: 'Tệp đã có: ' + f + '. Dùng mode=add hoặc đổi tên.', isError: true };
      fs.mkdirSync(path.dirname(f), { recursive: true }); writeProject(f, { diagram_type: 'spc-project', version: 1, name: a.name || t.name, active: 0, sheets });
      return { text: `Đã tạo ${f} từ mẫu "${t.name}" (${sheets.length} tab).` };
    } },
  { name: 'spc_library_organize', description: 'Sắp xếp kho mẫu: add_category (tạo nhóm rỗng), move_template (đổi nhóm của mẫu), delete_template.', inputSchema: { type: 'object', required: ['op'], properties: { op: { type: 'string', enum: ['add_category', 'move_template', 'delete_template'] }, category: { type: 'array', items: { type: 'string' } }, template: { type: 'string' } } },
    run: async (a) => {
      const lib = readLib();
      if (a.op === 'add_category') { const p = normCat(a.category); addCat(lib, p); writeLib(lib); return { text: 'Đã có nhóm ' + p.join(' > ') }; }
      const t = findTemplate(lib, a.template);
      if (a.op === 'delete_template') { lib.templates = lib.templates.filter((x) => x !== t); writeLib(lib); return { text: 'Đã xóa mẫu "' + t.name + '".' }; }
      t.path = normCat(a.category); addCat(lib, t.path); writeLib(lib); return { text: `Đã chuyển "${t.name}" sang ${t.path.join(' > ')}.` };
    } },
  { name: 'spc_open', description: 'Mở dự án trong ứng dụng SPC Flowchart (macOS) để xem và chỉnh bằng chuột.', inputSchema: { type: 'object', required: ['path'], properties: { path: pathProp } },
    run: async (a) => { const { f } = readProject(a.path); if (process.platform !== 'darwin') return { text: 'Chỉ mở app được trên macOS. Tệp: ' + f }; try { execFileSync('open', ['-a', 'SPC Flowchart', f]); return { text: 'Đã mở ' + f + ' trong SPC Flowchart.' }; } catch (e) { return { text: 'Không mở được app (đã cài chưa?). Tệp: ' + f, isError: true }; } } },
];

// ---------- MCP over stdio (newline-delimited JSON-RPC) ----------
const send = (m) => process.stdout.write(JSON.stringify({ jsonrpc: '2.0', ...m }) + '\n');
async function handle(msg) {
  const { id, method, params } = msg;
  if (method === 'initialize') return send({ id, result: { protocolVersion: params?.protocolVersion || '2024-11-05', capabilities: { tools: {} }, serverInfo: { name: 'spc-flowchart', version: VERSION }, instructions: 'Tạo và chỉnh lưu đồ, sơ đồ bảng CSDL và trang vẽ trong tệp .spcproj.json của ứng dụng SPC Flowchart. Gọi spc_guide nếu chưa rõ định dạng.' } });
  if (method === 'notifications/initialized' || method?.startsWith('notifications/')) return;
  if (method === 'ping') return send({ id, result: {} });
  if (method === 'tools/list') return send({ id, result: { tools: TOOLS.map(({ name, description, inputSchema }) => ({ name, description, inputSchema })) } });
  if (method === 'tools/call') {
    const t = TOOLS.find((x) => x.name === params?.name);
    if (!t) return send({ id, error: { code: -32602, message: 'Không có công cụ ' + params?.name } });
    try { const r = await t.run(params.arguments || {}); return send({ id, result: { content: [{ type: 'text', text: r.text }], isError: !!r.isError } }); }
    catch (e) { return send({ id, result: { content: [{ type: 'text', text: 'Lỗi: ' + (e.message || e) }], isError: true } }); }
  }
  if (id !== undefined) send({ id, error: { code: -32601, message: 'Không hỗ trợ ' + method } });
}
let buf = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', (c) => { buf += c; let i; while ((i = buf.indexOf('\n')) >= 0) { const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1); if (line) { try { handle(JSON.parse(line)); } catch (e) { send({ id: null, error: { code: -32700, message: 'JSON không hợp lệ' } }); } } } });
process.stdin.on('end', () => process.exit(0));
