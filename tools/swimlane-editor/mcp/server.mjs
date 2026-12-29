#!/usr/bin/env node
// MCP server for SPC Flowchart: lets Claude Code (or any MCP client) create and edit project files
// (.spcproj.json, the same file the app opens and saves), validate them with the real archify renderers,
// and export them, without reading the schemas first. No dependencies. Speaks MCP over stdio.
// Drawing and exporting is in draw.mjs; what the documents mean is in ../core, the same files the editor runs.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import * as Core from '../core/index.mjs';
import { GALLERY, GALLERY_FAMS, galleryDoc, galleryEntry, gallerySearch } from '../core/gallery.mjs';
import { MODELS, archifyDoc, check, chromePath, docxOf, face, htmlOf, pdfOf, pngOf, xlsxOf } from './draw.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, '../../..');
const VERSION = fs.readFileSync(path.join(here, '../mac-app/VERSION'), 'utf8').trim();

// ---------- project files ----------
const KINDS = { flow: 'Lưu đồ', erd: 'Bảng CSDL', free: 'Vẽ tự do' }, DIA = Object.keys(MODELS), ALL_KINDS = [...Object.keys(KINDS), ...DIA];   // an archify type names a tab of kind 'dia'
const clone = (v) => JSON.parse(JSON.stringify(v)), low = (t) => String(t ?? '').trim().toLowerCase();
const kindName = (s) => (s.kind === 'dia' ? s.data?.diagram_type || 'dia' : s.kind);
const abs = (p) => path.resolve(String(p).replace(/^~(?=$|\/)/, os.homedir()));
const uid = (p) => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
function blank(kind) {   // → {kind, data}
  if (kind === 'flow') return { kind, data: { meta: { title: 'Quy trình mới' }, lanes: [{ id: 'l1', label: 'Vai trò 1' }], steps: [], edges: [] } };
  if (kind === 'erd') return { kind, data: { meta: { title: 'Sơ đồ CSDL mới' }, entities: [], relationships: [] } };
  if (kind === 'free') return { kind, data: Core.blankFree() };
  if (MODELS[kind]) return { kind: 'dia', data: Core.normDiagram(clone(MODELS[kind].minimal)) };
  throw new Error('Không có loại "' + kind + '". Các loại: ' + ALL_KINDS.join(', '));
}
function needLists(k, d) {   // what must be a list of objects is one: anything else would be read as "empty" and the content lost without a word
  const need = { flow: ['lanes', 'steps', 'edges'], erd: ['entities', 'relationships'], free: ['pages'], dia: (MODELS[d.diagram_type]?.collections || []).map((c) => c.path).filter((p) => !p.includes('.') && !p.includes('[')) }[k];
  for (const n of need) if (n in d && !(Array.isArray(d[n]) && d[n].every((q) => q && typeof q === 'object' && !Array.isArray(q)))) throw new Error(`"${n}" phải là danh sách các đối tượng [{...}]`);
}
function asSheet(kind, data, title) {   // data written by hand or taken from a file, as a tab
  const k = MODELS[data?.diagram_type] ? 'dia' : MODELS[kind] ? 'dia' : kind; if (k !== 'dia' && !KINDS[k]) throw new Error('Cần kind khi thêm tab mới: ' + ALL_KINDS.join(', '));
  const d = k === 'dia' ? Core.normDiagram({ diagram_type: MODELS[kind] ? kind : data.diagram_type, ...data }) : k === 'free' ? Core.normFree(data) : { ...data }; if (k === 'flow' || k === 'erd') { delete d.schema_version; delete d.diagram_type; }
  needLists(k, k === 'dia' ? { ...d, ...data } : k === 'free' ? data : d); return { title: title || d.meta?.title || KINDS[k] || MODELS[d.diagram_type].label, kind: k, data: d };
}
function freeTitle(j, want, but) { const used = new Set(j.sheets.filter((s) => s !== but).map((s) => low(s.title))); let t = String(want || 'Tab').trim() || 'Tab', n = 2; const base = t; while (used.has(low(t))) t = base + ' (' + n++ + ')'; return t; }   // links go by title, so two tabs never share one
function pushSheet(j, s, at) { s.title = freeTitle(j, s.title); if (at === undefined) j.sheets.push(s); else j.sheets.splice(at, 0, s); return s; }
function readProject(p) {
  const f = abs(p); if (!fs.existsSync(f)) throw new Error('Không thấy tệp: ' + f + '. Tạo bằng spc_project_create.');
  let j; try { j = JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { throw new Error('Tệp không phải JSON hợp lệ: ' + f); } if (j?.diagram_type !== 'spc-project') throw new Error('Không phải tệp dự án SPC (.spcproj.json).');
  j.sheets = Array.isArray(j.sheets) ? j.sheets : []; for (const s of j.sheets) if (s.kind === 'free') s.data = Core.normFree(s.data); return { f, j };
}
function writeProject(f, j) { const tmp = f + '.tmp'; fs.writeFileSync(tmp, JSON.stringify(j, null, 2)); fs.renameSync(tmp, f); }
function pickSheet(j, tab) {
  const list = j.sheets || []; if (!list.length) throw new Error('Dự án chưa có tab nào');
  if (tab === undefined || tab === null || tab === '') return list[Math.min(j.active || 0, list.length - 1)];
  if (typeof tab === 'number' || /^\d+$/.test(String(tab))) { const s = list[+tab]; if (s) return s; }
  const t = low(tab), part = list.filter((x) => low(x.title).includes(t)), s = list.find((x) => low(x.title) === t) || (part.length === 1 ? part[0] : null);
  if (!s && part.length > 1) throw new Error('Có ' + part.length + ' tab khớp "' + tab + '": ' + part.map((x) => list.indexOf(x) + ':' + x.title).join(', ') + '. Dùng số thứ tự.');
  if (!s) throw new Error('Không thấy tab "' + tab + '". Các tab: ' + list.map((x, i) => i + ':' + x.title).join(', '));
  return s;
}
const count = (s) => {
  const d = s.data || {}, notes = Core.openNotes(d).length, more = notes ? `, ${notes} nhận xét chưa xử lý` : '';
  if (s.kind === 'flow') return `${d.steps?.length || 0} bước, ${d.lanes?.length || 0} làn, ${d.edges?.length || 0} mũi tên${more}`; if (s.kind === 'erd') return `${d.entities?.length || 0} bảng, ${d.relationships?.length || 0} quan hệ${more}`;
  if (s.kind === 'dia') { const m = MODELS[d.diagram_type]; return m ? `${Core.nodesOf(d).length} ${m.nodeNoun}${Core.TYPES[d.diagram_type].edges ? `, ${Core.edgesOf(d).length} ${m.edgeNoun}` : ''}${more}` : 'loại chưa hỗ trợ'; }
  if (s.kind === 'free') { const all = d.pages || [d]; return `${all.reduce((n, p) => n + (p.shapes || []).length, 0)} hình, ${all.reduce((n, p) => n + (p.edges || []).length, 0)} đường nối${all.length > 1 ? `, ${all.length} trang` : ''}${more}`; } return 'loại chưa hỗ trợ';
};
const freePage = (d) => d.pages[d.cur];   // the page being edited
async function saveSheet(f, j, s, note) {
  const bad = await check(s);
  if (bad.length) return { text: 'Chưa lưu, tệp giữ nguyên: ' + bad.slice(0, 6).join(' | '), isError: true };
  writeProject(f, j); return { text: note + ` Tab "${s.title}": ${count(s)}.` };
}
const sanitize = (s) => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').replace(/[^A-Za-z0-9_]+/g, '_').replace(/^_+|_+$/g, '') || 'x';
const unused = (base, used) => { let id = base, n = 2; while (used.has(id)) id = base + '_' + n++; return id; };
function relink(s, fn) {   // the tab titles a tab leads to; fn(title) → title, or '' to drop the link
  const d = s.data; if (s.kind !== 'free') { Core.relinkMap(d, fn); return; }
  for (const p of d.pages) for (const q of p.shapes) { if (q.type === 'embed') q.src = String(fn(q.src || '') || ''); else if (q.link) { const v = Core.mapLinks(q.link, fn); if (v) q.link = v; else delete q.link; } } if (d.backdrop?.from) d.backdrop.from = fn(d.backdrop.from);
}

// ---------- one object of a tab, by id ----------
/* flow: step id, lane id, "s1>s2" an arrow; erd: table id, "Bang.cot" a column, "A>B" a relation; other types: node or line id;
   free: shape or line id, or the text in a shape. → {what, obj, remove(), done(patch)} */
function objectOf(s, id) {
  const d = s.data, key = String(id), arrow = key.split('>').map((t) => t.trim()), miss = (what) => { throw new Error(`Không thấy ${what} "${key}" trong tab "${s.title}"`); }, drop = (list, q) => () => { list.splice(list.indexOf(q), 1); };
  if (s.kind === 'flow') {
    const st = d.steps.find((q) => q.id === key); if (st) return { what: 'step', obj: st, remove: () => Core.removeSteps(d, [st.id]) }; const ln = d.lanes.find((q) => q.id === key); if (ln) return { what: 'lane', obj: ln, remove: () => { if (d.steps.some((q) => q.lane === ln.id)) throw new Error('Làn "' + ln.label + '" còn bước, hãy chuyển hoặc xóa các bước trước'); drop(d.lanes, ln)(); } };
    const e = arrow.length === 2 && (d.edges || []).find((q) => q.from === arrow[0] && q.to === arrow[1]); if (e) return { what: 'edge', obj: e, remove: drop(d.edges, e) }; return miss('bước, làn hoặc mũi tên');
  }
  if (s.kind === 'erd') {
    const t = d.entities.find((q) => q.id === key); if (t) return { what: 'table', obj: t, remove: () => { d.entities = d.entities.filter((q) => q !== t); d.relationships = (d.relationships || []).filter((r) => r.from !== t.id && r.to !== t.id); for (const q of d.entities) for (const a of q.attributes || []) if (String(a.references || '').startsWith(t.id + '.')) Core.putKeys(a, Core.keysIn(a).filter((k) => k !== 'fk')); Core.setLinks(d, t.id, undefined); } };
    const r = arrow.length === 2 && (d.relationships || []).find((q) => q.from === arrow[0] && q.to === arrow[1]); if (r) return { what: 'relation', obj: r, remove: drop(d.relationships, r) };
    const T = d.entities.find((q) => key.startsWith(q.id + '.')), a = T?.attributes?.find((q) => q.name === key.slice(T.id.length + 1)); if (a) return { what: 'column', obj: a, name: (v) => { if (T.attributes.some((q) => q !== a && q.name === v)) throw new Error('Bảng đã có cột "' + v + '"'); Core.renameColumn(d, T, a, v); }, remove: () => { for (const q of d.entities) for (const b of q.attributes || []) if (b.references === T.id + '.' + a.name) Core.putKeys(b, Core.keysIn(b).filter((k) => k !== 'fk')); drop(T.attributes, a)(); } }; return miss('bảng, cột hoặc quan hệ');
  }
  if (s.kind === 'dia') { const q = Core.nodeOf(d, key) || Core.edgeOf(d, key) || (arrow.length === 2 && Core.edgesOf(d).find((e) => e.from === arrow[0] && e.to === arrow[1])); if (!q) return miss('đối tượng'); return { what: 'node', obj: q, remove: () => Core.removeItems(d, [q.id]) }; }
  if (s.kind === 'free') for (const by of [(q) => q.id === key, (q) => low(q.text ?? q.label) === low(key)]) for (const p of [freePage(d), ...d.pages]) {
    const sh = p.shapes.find(by); if (sh) return { what: 'shape', obj: sh, remove: () => { p.shapes = p.shapes.filter((q) => q !== sh); p.edges = p.edges.filter((e) => e.a.shape !== sh.id && e.b.shape !== sh.id); } }; const e = p.edges.find(by); if (e) return { what: 'line', obj: e, remove: drop(p.edges, e) };
  } return miss('hình');
}

// ---------- knowledge store: beside the template library, the same file the app uses ----------
const kbPath = () => path.join(path.dirname(libPath()), 'knowledge.json');
function kbLoad() { let t; try { t = fs.readFileSync(kbPath(), 'utf8'); } catch { return Core.kbEmpty(); } return Core.kbRead(t); }
function kbSave(own) { const f = kbPath(); try { JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { if (e.code !== 'ENOENT') throw new Error('Tệp kho tri thức bị hỏng, chưa ghi gì: ' + f); } fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f + '.tmp', JSON.stringify(own, null, 1)); fs.renameSync(f + '.tmp', f); }
const kbLine = () => { const own = kbLoad(), on = Core.kbBooks(own).filter((b) => !Core.kbOff(own, b.id)); return `\n\nKho tri thức đang dùng ${Core.kbActive(own).length} quy tắc từ: ${on.map((b) => b.title).join('; ')}. Tra: spc_knowledge.`; };
const ruleText = (own, r) => `${r.id}${Core.kbOff(own, r.id) || Core.kbOff(own, r.book) ? ' (đang tắt)' : ''} [${Core.KB_TOPICS[r.topic]}${Core.kbHow(r).length ? '; ' + Core.kbHow(r).join(', ') : ''}] ${r.text} (${Core.kbFrom(own, r)})`;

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
const tplKinds = (t) => [...new Set(t.sheets.map(kindName))].join('+');

// ---------- the guide (kept short on purpose) ----------
const sample = (type) => { const d = clone(MODELS[type].minimal); delete d.schema_version; return JSON.stringify(d); };
const lists = (type) => MODELS[type].collections.map((c) => c.path + '[' + (c.fields || []).map((f) => f.name + (f.required ? '*' : '') + (f.enum ? '(' + f.enum.map((o) => (Array.isArray(o) ? o[0] : o)).slice(0, 12).join('|') + ')' : '')).join(', ') + ']').join('; ');
const GUIDE = {
  all: `SPC Flowchart: dự án = tệp .spcproj.json gồm nhiều tab. Loại tab: flow (lưu đồ làn dọc), erd (bảng CSDL), free (trang vẽ tự do, chứa được mọi thứ kể cả khối của tab khác), và ${DIA.map((t) => t + ' (' + MODELS[t].label.toLowerCase() + ')').join(', ')}.
Cách nhanh nhất: spc_gallery tìm mẫu gần giống (${GALLERY.length} mẫu) rồi sửa bằng spc_edit; hoặc spc_from_text với mã Mermaid, bảng bước dán từ Excel, câu lệnh SQL, dàn ý.
Lưu đồ từ đầu: spc_project_create -> spc_flow_add_steps / spc_flow_connect. Bảng CSDL: spc_erd_add_tables. Sau đó spc_validate -> spc_export -> spc_open.
Sửa: spc_edit theo id (spc_sheet_get để xem id), spc_find để tìm và thay cả dự án, spc_tab để thêm, đổi tên, xóa, sắp tab, spc_link để nối tab, spc_note để nhận xét.
Biểu đồ số liệu (cột, đường, thác nước, thẻ chỉ số...): spc_chart_help để chọn loại, spc_chart để vẽ từ bảng số.
Kho mẫu của người dùng: spc_library_list, spc_library_use, spc_library_save.
Tab chọn bằng số thứ tự (0, 1...) hoặc tên; bỏ trống là tab đang xem. spc_guide topic=<loại tab>|chart|app|free_erd|export|link để xem chi tiết.`,
  flow: `flow: lanes[{id,label}], steps[{id,lane,row,span? (trải nhiều làn),label,shape?,description?,system?,cells?,tables?}], edges[{from,to,label?}].
shape: step (mặc định) | decision | terminator (bước đầu và cuối) | subprocess. row là số hàng, tăng dần từ 1. Mỗi ô (làn, hàng) một bước.
Cột phụ (thời gian, biểu mẫu): layout.columns[{id,title,width,spans?}], rồi mỗi bước điền cells:{<id cột>:"chữ"}. steps[].tables: id bảng CSDL bước đó đọc ghi.
Dùng spc_flow_add_steps (tự đặt id, hàng, nối tuần tự nếu chain=true) và spc_flow_connect cho nhánh rẽ, hoặc spc_from_text format=table với bảng có cột Công việc, Bộ phận, Diễn giải, Bước tiếp theo.
Trách nhiệm: raci:{<id bước>:{<id làn>:"R|A|C|I"}}. Thông tin tài liệu (mã, ngày hiệu lực, người duyệt): info:{${Core.INFO.map((x) => x[0]).join(', ')}}, dùng khi xuất Word.`,
  erd: `erd: entities[{id,label,pos:[x,y] hoặc row/col,sublabel?,attributes[{name,type?,key?(pk|fk|uk),references?("Bang.cot"),description?,style?(muted|manual),details?}]}], relationships[{from,to,fromCardinality,toCardinality,fromOptional?,toOptional?,label?,hue?}].
sublabel ghi nguồn bảng, dùng **đậm**. Cột có references thì spc_erd_add_tables tự thêm quan hệ many -> one. layout:{mode:"grid",anchor:"column",cardinalityStyle:"text"} để đường nối chạy tới đúng cột và hiện 1, N.
Có sẵn câu lệnh CREATE TABLE hoặc mã dbdiagram: spc_from_text format=sql.`,
  free: `free: spc_free_add shapes[{key,type,text,x?,y?,w?,h?,fill?,stroke?,link?}], edges[{from,to,label?,kind,arrow}]. Bỏ trống x, y thì tự xếp theo mũi tên (layout: d từ trên xuống, r từ trái sang).
type là mã hình (${Core.PALETTE.length} hình). Hay dùng: ${['rect', 'rounded', 'diamond', 'ellipse', 'terminator', 'parallelogram', 'cylinder', 'document', 'hexagon', 'note', 'text', 'actor', 'cloud', 'frame'].filter((t) => Core.SHAPE[t]).join(', ')}. Nhóm hình: ${Object.entries(Core.SHAPE_CATS).map(([k, v]) => k + '=' + v).join(', ')}; spc_guide topic=shapes để xem mọi mã.
Khối của tab khác trên trang: {type:"embed", src:"<tên tab>"}; bấm vào thì mở tab đó.
Biểu đồ số liệu: spc_chart. Sơ đồ tự vẽ (tư duy, Gantt, ma trận...): lấy từ spc_gallery rồi sửa data bằng spc_edit.`,
  shapes: Object.entries(Core.SHAPE_CATS).map(([k, v]) => v + ': ' + Core.PALETTE.filter((p) => p.cat === k).map((p) => p.id + ' (' + p.name + ')').join(', ')).join('\n'),
  chart: () => Core.CHART_RULES + kbLine() + '\n\nCác loại:\n' + Core.chartTable() + '\n\nChi tiết một loại: spc_chart_help type=<mã>. Vẽ: spc_chart.',
  app: `Người dùng tự làm trong ứng dụng SPC Flowchart:
Thêm biểu đồ: mở tab vẽ tự do (hoặc + Tab, chọn trang vẽ), mở menu "Chèn ▾" trên thanh công cụ, bấm "Biểu đồ số liệu…", chọn loại; hoặc kéo từ nhóm "Biểu đồ số liệu" ở khay hình bên trái.
Nhập số: nhấp đúp vào biểu đồ (hoặc nút "Sửa dữ liệu…" ở khung bên phải), chép vùng ô trong Excel rồi dán vào bảng. Đổi loại ở ô "Kiểu" trong cùng hộp thoại, số liệu giữ nguyên.
Đơn vị, nguồn, màu, đường mục tiêu: các ô bên cạnh bảng số. Kéo góc biểu đồ để đổi cỡ.
Sơ đồ khác: + Tab để chọn mẫu hoặc dán mã Mermaid. Nối sơ đồ: chọn một bước, đặt tab cần mở ở khung bên phải. Trình chiếu: Cmd+Enter. Tìm và thay: Cmd+F. Chép thành ảnh: Cmd+Shift+C.
Khôi phục: Trang chủ, mục "Bản sao lưu". Tệp do Claude sửa: ứng dụng tự nạp bản mới; nếu bạn cũng đang sửa thì ứng dụng hỏi giữ bản nào.`,
  free_erd: `Bảng CSDL trong tab vẽ tự do (kéo thả, sửa trường, nối trường với trường như Power BI): dùng spc_free_erd (bảng + quan hệ "Bang.cot", card 1:1|1:N|N:1|N:N, line solid|dash|dot|dashdot, mỗi quan hệ tự có màu) và spc_field_note (ý nghĩa, ai cấp, ví dụ, dùng nối). Trong app: rê vào trường để xem ghi chú, nhấp đúp để ghim sáng cả chuỗi quan hệ, chú giải quan hệ ở bảng bên phải cho ẩn hoặc hiện từng đường.`,
  link: `spc_link nối tab với tab: links:[{tab, id, to}] với to = tên tab đích; hoặc url = địa chỉ web, thư, tệp. Trong app và trong trang HTML xuất ra: bấm vào đối tượng thì sơ đồ kia hiện trong cửa sổ nhỏ ngay trên trang, kèm nút mở hẳn tab; how="tab" thì sang tab luôn. Trên trang vẽ tự do còn đặt được khối của tab khác: spc_free_add shapes:[{type:"embed", src:"<tên tab>"}].`,
  export: `spc_export format: html (một tệp, nhiều tab, bấm được liên kết), pdf (khổ A5,A4,A3,A2,Letter,Legal,Tabloid hoặc width_mm x height_mm; lề mm; orientation auto|landscape|portrait), docx (lưu đồ thành văn bản quy trình, CSDL thành từ điển dữ liệu), xlsx (các bảng), sql (tab erd; dialect mssql|mysql|postgres), png (một ảnh mỗi tab). pdf, png và hình trong docx cần Chrome: đặt ARCHIFY_CHROME nếu Chrome không ở chỗ mặc định.`,
  ...Object.fromEntries(DIA.map((t) => [t, () => `${t}: ${MODELS[t].about}\nCác danh sách (* là bắt buộc): ${lists(t)}\nVí dụ tối thiểu cho spc_sheet_set data: ${sample(t)}\nMẫu đầy đủ: spc_gallery query="${MODELS[t].label}".${{ tree: ' Nhanh nhất: spc_from_text format=outline.', sequence: ' Nhanh nhất: spc_from_text format=mermaid (sequenceDiagram).', class: ' Nhanh nhất: spc_from_text format=mermaid (classDiagram).' }[t] || ''}`])),
};

// ---------- exports ----------
const slug = (t) => sanitize(t || 'du-an').replace(/_/g, '-').toLowerCase();
async function doExport(a) {
  const { f, j } = readProject(a.path), fmt = a.format || 'html', outDir = abs(a.out_dir || path.dirname(f)); fs.mkdirSync(outDir, { recursive: true });
  const want = a.tabs && a.tabs.length ? a.tabs.map((t) => pickSheet(j, t)) : j.sheets, notes = [], base = path.join(outDir, slug(want.length === 1 && j.sheets.length > 1 ? j.name + ' ' + want[0].title : j.name)), done = (file, what) => ({ text: `Đã xuất ${file} (${what}). ${notes.join(' ')}`.trim() }), none = () => ({ text: 'Không có tab nào xuất được. ' + notes.join(' '), isError: true });
  if (fmt === 'html') { const r = await htmlOf(j.name, want, j.sheets, notes); if (!r) return none(); fs.writeFileSync(base + '.html', r.html); return done(base + '.html', r.n + ' tab'); }
  if (fmt === 'pdf') { const r = await pdfOf(want, j.sheets, a, base + '.pdf', notes); return r ? done(base + '.pdf', `${r.n} trang, ${r.pw}x${r.ph} mm, lề ${r.m} mm`) : none(); }
  if (fmt === 'docx') { fs.writeFileSync(base + '.docx', await docxOf(j.name, want, j.sheets, notes)); return done(base + '.docx', want.length + ' tab'); }
  if (fmt === 'xlsx') { const r = xlsxOf(want); fs.writeFileSync(base + '.xlsx', r.bytes); return done(base + '.xlsx', r.n + ' trang tính'); }
  if (fmt === 'sql') { const list = want.filter((s) => s.kind === 'erd'); if (!list.length) return { text: 'Không có tab bảng CSDL nào để xuất câu lệnh SQL', isError: true }; fs.writeFileSync(base + '.sql', list.map((s) => Core.sqlText(s.data, a.dialect || 'mssql')).join('\n\n')); return done(base + '.sql', list.length + ' tab'); }
  if (fmt === 'png') { const made = []; for (const s of want) { const file = path.join(outDir, slug(j.name + ' ' + s.title) + '.png'); try { await pngOf(s, j.sheets, file); made.push(file); } catch (e) { notes.push(`Tab "${s.title}": ${e.message}`); } } return made.length ? done(made.join(', '), made.length + ' ảnh') : none(); }
  return { text: 'format phải là html, pdf, docx, xlsx, sql hoặc png', isError: true };
}

// ---------- tools ----------
const tabProp = { type: ['string', 'number'], description: 'Số thứ tự tab (0, 1...) hoặc tên tab. Bỏ trống là tab đang xem.' };
const kindProp = { type: 'string', enum: ALL_KINDS };
const known = (s) => ['flow', 'erd', 'free', 'dia'].includes(s.kind) && !!s.data;
const leadsTo = (s, title) => { let hit = false; relink({ kind: s.kind, data: clone(s.data) }, (t) => { if (low(t) === low(title)) hit = true; return t; }); return hit; };
function newSheet(q) { if (q.gallery) { if (!galleryEntry(q.gallery)) throw new Error('Không có mẫu "' + q.gallery + '". Tìm bằng spc_gallery.'); const g = galleryDoc(q.gallery); return asSheet(g.kind, g.data, q.title || g.title); } const b = blank(q.kind || 'flow'); if (q.title) b.data.meta = { ...b.data.meta, title: q.title }; return { title: q.title || b.data.meta?.title || KINDS[q.kind] || MODELS[q.kind].label, ...b }; }
function newId(pg) { const used = new Set([...pg.shapes, ...pg.edges].map((q) => q.id)); let n = 1; return (pre) => { let id; do id = pre + n++; while (used.has(id)); used.add(id); return id; }; }
function paletteOf(type) { const t = { round: 'rounded', rectangle: 'rect', oval: 'ellipse', decision: 'diamond', database: 'cylinder' }[low(type)] || low(type), p = Core.PALETTE.find((q) => q.id === t) || Core.PALETTE.find((q) => q.type === t) || Core.PALETTE.find((q) => low(q.name) === t); if (!p) throw new Error('Không có hình "' + type + '". Xem spc_guide topic=shapes.'); return p; }
function arrange(d) { const at = Core.layered(d.entities.map((t) => ({ id: t.id, w: 280, h: 80 + (t.attributes?.length || 0) * 24 })), (d.relationships || []).map((r) => [r.from, r.to]), { dir: 'r', gapRank: 110, gapNode: 50 }); for (const t of d.entities) { const q = at.get(t.id); t.pos = [40 + Math.round(q.x), 40 + Math.round(q.y)]; } }
const pathProp = { type: 'string', description: 'Đường dẫn tệp .spcproj.json' };
const TOOLS = [
  { name: 'spc_guide', description: 'Hướng dẫn rất ngắn về dự án, từng loại tab, vẽ tự do, liên kết và xuất. Gọi trước khi làm nếu chưa rõ.', inputSchema: { type: 'object', properties: { topic: { type: 'string', enum: Object.keys(GUIDE) } } }, run: async (a) => { const g = GUIDE[a.topic || 'all'] || GUIDE.all; return { text: typeof g === 'function' ? g() : g }; } },
  { name: 'spc_project_create', description: 'Tạo tệp dự án mới. sheets: [{kind, title}] là tab trống, [{gallery, title}] là tab từ mẫu có sẵn (id lấy ở spc_gallery). Mặc định một tab lưu đồ.', inputSchema: { type: 'object', required: ['path'], properties: { path: pathProp, name: { type: 'string' }, sheets: { type: 'array', items: { type: 'object', properties: { kind: kindProp, gallery: { type: 'string' }, title: { type: 'string' } } } }, overwrite: { type: 'boolean' } } },
    run: async (a) => {
      let f = abs(a.path); if (!/\.spcproj\.json$/.test(f)) f = f.replace(/\.json$/, '') + '.spcproj.json';
      if (fs.existsSync(f) && !a.overwrite) return { text: 'Tệp đã có: ' + f + '. Đặt overwrite=true nếu muốn ghi đè.', isError: true };
      const j = { diagram_type: 'spc-project', version: 1, name: a.name || path.basename(f).replace(/\.spcproj\.json$/, ''), active: 0, sheets: [] }; for (const q of a.sheets && a.sheets.length ? a.sheets : [{ kind: 'flow' }]) pushSheet(j, newSheet(q));
      fs.mkdirSync(path.dirname(f), { recursive: true }); writeProject(f, j);
      return { text: `Đã tạo ${f} với ${j.sheets.length} tab: ${j.sheets.map((s, i) => i + ':' + s.title + ' (' + kindName(s) + ')').join(', ')}.` };
    } },
  { name: 'spc_gallery', description: 'Tìm trong danh mục mẫu sơ đồ có sẵn (lưu đồ, kế toán, tổ chức, kế hoạch, CSDL, UML, mạng, biểu đồ...). Trả về id, tên, loại tab. Dùng id cho spc_project_create hoặc spc_tab op=add.', inputSchema: { type: 'object', properties: { query: { type: 'string', description: 'Từ khóa, ví dụ "thanh toán", "gantt". Bỏ trống là xem các nhóm.' } } },
    run: async (a) => {
      if (!String(a.query || '').trim()) return { text: Object.entries(GALLERY_FAMS).map(([k, v]) => v + ': ' + GALLERY.filter((g) => g.fam === k).map((g) => g.id).join(', ')).join('\n') };
      const hit = gallerySearch(a.query); return { text: hit.length ? hit.slice(0, 25).map((g) => `${g.id} | ${g.name} | ${g.about || ''}`).join('\n') + (hit.length > 25 ? `\n(còn ${hit.length - 25} mẫu)` : '') : 'Không có mẫu khớp "' + a.query + '".' };
    } },
  { name: 'spc_tab', description: 'Quản lý tab: op=add (kind hoặc gallery, title, at), rename (tab, title; các liên kết trỏ tới tab tự đổi theo), duplicate, move (at = vị trí mới), show (đặt làm tab đang xem), delete.', inputSchema: { type: 'object', required: ['path', 'op'], properties: { path: pathProp, op: { type: 'string', enum: ['add', 'rename', 'duplicate', 'move', 'show', 'delete'] }, tab: tabProp, title: { type: 'string' }, kind: kindProp, gallery: { type: 'string' }, at: { type: 'number' } } },
    run: async (a) => {
      const { f, j } = readProject(a.path), list = j.sheets, now = list[j.active], end = (text) => { j.active = Math.max(0, list.indexOf(now)); writeProject(f, j); return { text: text + ' Các tab: ' + list.map((s, i) => i + ':' + s.title).join(', ') + '.' }; }, at = Number.isInteger(a.at) ? Math.max(0, Math.min(list.length, a.at)) : undefined;
      if (a.op === 'add') { const s = pushSheet(j, newSheet(a), at); return end(`Đã thêm tab "${s.title}" (${kindName(s)}).`); }
      if (a.tab === undefined && a.op !== 'duplicate') throw new Error('Cần nêu tab'); const s = pickSheet(j, a.tab);
      if (a.op === 'rename') { const old = s.title, to = String(a.title || '').trim(); if (!to) throw new Error('Cần title'); if (list.some((q) => q !== s && low(q.title) === low(to))) throw new Error('Đã có tab tên "' + to + '"'); s.title = to; for (const q of list) if (known(q)) relink(q, (t) => (low(t) === low(old) ? to : t)); return end(`Đã đổi tên "${old}" thành "${to}".`); }
      if (a.op === 'duplicate') { const c = pushSheet(j, { ...clone(s), title: a.title || s.title + ' (bản sao)' }, at ?? list.indexOf(s) + 1); return end(`Đã nhân bản thành "${c.title}".`); }
      if (a.op === 'move') { if (at === undefined) throw new Error('Cần at'); list.splice(list.indexOf(s), 1); list.splice(at, 0, s); return end(`Đã chuyển "${s.title}".`); }
      if (a.op === 'show') { j.active = list.indexOf(s); writeProject(f, j); return { text: `Tab đang xem: "${s.title}".` }; }
      if (a.op === 'delete') { if (list.length < 2) throw new Error('Dự án phải còn ít nhất một tab'); list.splice(list.indexOf(s), 1); const left = list.filter((q) => known(q) && leadsTo(q, s.title)).map((q) => q.title); return end(`Đã xóa tab "${s.title}".${left.length ? ' Còn liên kết trỏ tới tab này ở: ' + left.join(', ') + '.' : ''}`); } throw new Error('op không hợp lệ');
    } },
  { name: 'spc_from_text', description: 'Tạo tab từ chữ có sẵn, ít token nhất. format: mermaid (flowchart, sequenceDiagram, erDiagram, classDiagram, stateDiagram, mindmap, gantt, pie, timeline), table (bảng bước chép từ Excel, dòng đầu là tên cột: Công việc, Bộ phận, Diễn giải, Thời gian, Biểu mẫu, Bước tiếp theo -> lưu đồ), sql (CREATE TABLE hoặc mã dbdiagram -> bảng CSDL), outline (dàn ý lùi hai dấu cách mỗi cấp -> sơ đồ cây).', inputSchema: { type: 'object', required: ['path', 'format', 'text'], properties: { path: pathProp, format: { type: 'string', enum: ['mermaid', 'table', 'sql', 'outline'] }, text: { type: 'string' }, title: { type: 'string', description: 'Tên tab' }, replace: { type: 'boolean', description: 'true: thay nội dung tab nêu ở tab thay vì thêm tab mới' }, tab: tabProp } },
    run: async (a) => {
      const { f, j } = readProject(a.path); let made, notes = [];
      if (a.format === 'mermaid') { const r = Core.readMermaid(a.text); if (r.skipped.length) notes.push('Bỏ qua ' + r.skipped.length + ' dòng chưa hiểu: ' + r.skipped.slice(0, 3).join('; ')); made = asSheet(r.kind, r.data, a.title || r.title); }
      else if (a.format === 'table') { const r = Core.flowFromTable(Core.readStepTable(Core.readCells(a.text)), { title: a.title || 'Quy trình' }); notes = r.notes.map((n) => n.text || String(n)); made = asSheet('flow', r.data, a.title); }
      else if (a.format === 'sql') { const list = Core.readStructure(a.text); if (!list.length) throw new Error('Không đọc được bảng nào'); const d = { ...blank('erd').data, meta: { title: a.title || 'Bảng CSDL' }, layout: { mode: 'grid', anchor: 'column', cardinalityStyle: 'text' } }, r = Core.addTables(d, list); arrange(d); if (r.missing.length) notes.push('Không thấy bảng được tham chiếu: ' + r.missing.join(', ')); notes.push('id các bảng: ' + d.entities.map((t) => t.id).join(', ')); made = asSheet('erd', d, a.title); }
      else if (a.format === 'outline') { const d = blank('tree').data; Core.readTree(d, a.text); d.meta = { ...d.meta, title: a.title || d.nodes[0].label }; made = asSheet('tree', d, a.title); } else throw new Error('format phải là mermaid, table, sql hoặc outline');
      let s; if (a.replace) { s = pickSheet(j, a.tab); s.kind = made.kind; s.data = made.data; if (a.title) s.title = freeTitle(j, a.title, s); } else s = pushSheet(j, made); const r = await saveSheet(f, j, s, a.replace ? 'Đã thay nội dung.' : 'Đã thêm tab.'); return r.isError || !notes.length ? r : { text: r.text + ' ' + notes.join('. ') };
    } },
  { name: 'spc_project_info', description: 'Xem nhanh dự án: tên và từng tab (loại, tiêu đề, số bước hoặc bảng). Không trả toàn bộ dữ liệu.', inputSchema: { type: 'object', required: ['path'], properties: { path: pathProp } },
    run: async (a) => { const { j } = readProject(a.path); return { text: `${j.name}. Tab đang xem: ${j.active || 0}.\n` + j.sheets.map((s, i) => `${i}. ${s.title} [${kindName(s)}] ${count(s)}`).join('\n') }; } },
  { name: 'spc_sheet_get', description: 'Đọc dữ liệu JSON của một tab. Dùng khi cần sửa chi tiết; ưu tiên spc_project_info để đỡ tốn token.', inputSchema: { type: 'object', required: ['path'], properties: { path: pathProp, tab: tabProp } },
    run: async (a) => { const { j } = readProject(a.path), s = pickSheet(j, a.tab); return { text: JSON.stringify({ title: s.title, kind: kindName(s), data: s.data }) }; } },
  { name: 'spc_sheet_set', description: 'Thay toàn bộ dữ liệu một tab, hoặc thêm tab mới (new=true, cần kind). Dạng dữ liệu từng loại: spc_guide topic=<loại>. Được vẽ thử trước khi lưu.', inputSchema: { type: 'object', required: ['path', 'data'], properties: { path: pathProp, tab: tabProp, data: { type: 'object' }, new: { type: 'boolean' }, kind: kindProp, title: { type: 'string' } } },
    run: async (a) => {
      const { f, j } = readProject(a.path); let s; if (a.new) s = pushSheet(j, asSheet(a.kind, a.data, a.title));
      else { s = pickSheet(j, a.tab); const q = asSheet(a.kind || kindName(s), a.data, a.title || s.title); s.kind = q.kind; s.data = q.data; if (a.title) s.title = freeTitle(j, a.title, s); }
      return saveSheet(f, j, s, a.new ? 'Đã thêm tab.' : 'Đã thay dữ liệu.');
    } },
  { name: 'spc_edit', description: 'Sửa hoặc xóa từng đối tượng theo id, giữ mọi thứ khác. items: [{id, set?: {trường: giá trị, null để xóa trường}, remove?: true}]. id theo loại tab: lưu đồ: id bước, id làn, "s1>s2" (mũi tên); CSDL: id bảng, "Bang.cot", "A>B" (quan hệ); loại khác: id nút hoặc đường nối; vẽ tự do: id hình hoặc chữ trong hình. Xóa thì các mũi tên, tham chiếu liên quan tự gỡ. Đổi tên cột thì khóa ngoại trỏ tới tự đổi theo.', inputSchema: { type: 'object', required: ['path', 'items'], properties: { path: pathProp, tab: tabProp, items: { type: 'array', items: { type: 'object', required: ['id'], properties: { id: { type: 'string' }, set: { type: 'object' }, remove: { type: 'boolean' } } } } } },
    run: async (a) => {
      const { f, j } = readProject(a.path), s = pickSheet(j, a.tab); let set = 0, gone = 0;
      for (const it of a.items) {
        const o = objectOf(s, it.id); if (it.remove) { o.remove(); gone++; continue; } if (!it.set || typeof it.set !== 'object') throw new Error('Mục "' + it.id + '" cần set hoặc remove');
        for (const [k, v] of Object.entries(it.set)) { if (k === 'id') throw new Error('Không đổi được id "' + it.id + '"'); if (k === '__proto__') continue; if (k === 'name' && o.name) o.name(String(v)); else if (v === null) delete o.obj[k]; else o.obj[k] = v; } set++;
      }
      if (s.kind === 'free') s.data = Core.normFree(s.data); else if (s.kind === 'dia') s.data = Core.normDiagram(s.data); return saveSheet(f, j, s, `Đã sửa ${set}, xóa ${gone} đối tượng.`);
    } },
  { name: 'spc_find', description: 'Tìm chữ trong cả dự án (hoặc một tab), không phân biệt hoa thường; gõ không dấu thì tìm cả chữ có dấu. Có replace thì thay hết.', inputSchema: { type: 'object', required: ['path', 'query'], properties: { path: pathProp, tab: tabProp, query: { type: 'string' }, replace: { type: 'string' }, exact: { type: 'boolean', description: 'Đúng hoa thường và dấu' }, word: { type: 'boolean', description: 'Trọn từ' } } },
    run: async (a) => {
      const { f, j } = readProject(a.path), list = (a.tab === undefined ? j.sheets : [pickSheet(j, a.tab)]).filter(known), o = { exact: !!a.exact, word: !!a.word }; if (!String(a.query).trim()) throw new Error('Cần chữ để tìm');
      if (a.replace === undefined) { const out = list.flatMap((s) => Core.findText(s.kind, s.data, a.query, o).map((p) => `${s.title}: ${p.id ? '[' + p.id + '] ' : ''}${String(p.text).replace(/\s+/g, ' ').slice(0, 120)}`)); return { text: out.length ? `${out.length} chỗ có "${a.query}":\n` + out.slice(0, 60).join('\n') : `Không thấy "${a.query}".` }; }
      let n = 0; const tabs = []; for (const s of list) { const k = Core.replaceText(s.kind, s.data, a.query, String(a.replace), o); if (!k) continue; const bad = await check(s); if (bad.length) return { text: `Chưa thay: tab "${s.title}" sẽ không vẽ được. ${bad[0]}`, isError: true }; n += k; tabs.push(s.title + ' (' + k + ')'); } if (n) writeProject(f, j); return { text: n ? `Đã thay ${n} chỗ: ${tabs.join(', ')}.` : `Không thấy "${a.query}".` };
    } },
  { name: 'spc_note', description: 'Nhận xét gắn vào đối tượng của sơ đồ (không in ra khi xuất). op=list (mặc định; bỏ trống tab là cả dự án), add (text, at = id đối tượng, by), reply (id, text), done (id).', inputSchema: { type: 'object', required: ['path'], properties: { path: pathProp, tab: tabProp, op: { type: 'string', enum: ['list', 'add', 'reply', 'done'] }, id: { type: 'string', description: 'id của nhận xét (g1...)' }, at: { type: 'string', description: 'id đối tượng được nhận xét (op=add)' }, text: { type: 'string' }, by: { type: 'string' } } },
    run: async (a) => {
      const { f, j } = readProject(a.path), op = a.op || 'list'; if (op === 'list') { const out = (a.tab === undefined ? j.sheets : [pickSheet(j, a.tab)]).flatMap((s) => (Core.cleanNotes(s.data?.notes) || []).map((n) => `${s.title} | ${n.id}${n.at ? ' | ' + n.at : ''} | ${n.done ? 'đã xử lý' : 'chưa xử lý'} | ${n.by || ''}: ${n.text}${(n.re || []).map((r) => ' / ' + (r.by || '') + ': ' + r.text).join('')}`)); return { text: out.join('\n') || 'Không có nhận xét.' }; }
      const s = pickSheet(j, a.tab), by = a.by || 'Claude', when = new Date().toISOString(); if (op === 'add') { if (!a.text) throw new Error('Cần text'); if (a.id) throw new Error('Với op=add, id đối tượng đặt ở at'); let at = ''; if (a.at) { const o = objectOf(s, a.at); at = o.obj.id || a.at; } const id = Core.putNote(s.data, { text: a.text, at, by, when, ...(s.kind === 'free' ? { page: freePage(s.data).id } : {}) }); writeProject(f, j); return { text: `Đã thêm nhận xét ${id} vào "${s.title}".` }; }
      const n = (s.data.notes = Core.cleanNotes(s.data.notes) || []).find((q) => q.id === a.id); if (!n) throw new Error('Không thấy nhận xét "' + a.id + '" trong tab "' + s.title + '"'); if (op === 'done') n.done = true; else { if (!a.text) throw new Error('Cần text'); n.re = [...(n.re || []), { text: a.text, by, when }]; } writeProject(f, j); return { text: op === 'done' ? 'Đã đánh dấu xử lý xong.' : 'Đã trả lời.' };
    } },
  { name: 'spc_sheet_patch', description: 'Sửa nhỏ một tab bằng danh sách thao tác kiểu JSON Patch: {op: add|replace|remove, path: "/steps/-", "/entities/0/label" hoặc "/steps/s3/label" (phần tử theo id), value}. Tiết kiệm token hơn ghi lại cả tab.', inputSchema: { type: 'object', required: ['path', 'ops'], properties: { path: pathProp, tab: tabProp, ops: { type: 'array', items: { type: 'object', required: ['op', 'path'], properties: { op: { type: 'string', enum: ['add', 'replace', 'remove'] }, path: { type: 'string' }, value: {} } } } } },
    run: async (a) => {
      const { f, j } = readProject(a.path), s = pickSheet(j, a.tab);
      for (const o of a.ops) {
        if (o.op !== 'remove' && (o.value === undefined || o.value === null)) throw new Error('Thao tác ' + o.op + ' ' + o.path + ' cần value. Muốn xóa thì dùng op remove');
        const keys = o.path.split('/').slice(1).map((k) => k.replace(/~1/g, '/').replace(/~0/g, '~')), last = keys.pop(); let cur = s.data;
        for (const k of keys) { cur = Array.isArray(cur) && !/^\d+$/.test(k) ? cur.find((q) => q?.id === k) : cur && Object.prototype.hasOwnProperty.call(cur, k) ? cur[k] : undefined; if (cur === undefined || cur === null) throw new Error('Không thấy đường dẫn ' + o.path); }
        if (last === undefined || typeof cur !== 'object') throw new Error('Đường dẫn không hợp lệ: ' + o.path);
        if (Array.isArray(cur)) { let i = last === '-' && o.op === 'add' ? cur.length : /^\d+$/.test(last) ? +last : cur.findIndex((q) => q?.id === last); if (i < 0 || i > cur.length - (o.op === 'add' ? 0 : 1)) throw new Error('Không có mục ' + o.path); if (o.op === 'add') cur.splice(i, 0, o.value); else if (o.op === 'replace') cur[i] = o.value; else cur.splice(i, 1); }
        else { if (last === '__proto__' || (o.op !== 'add' && !Object.prototype.hasOwnProperty.call(cur, last))) throw new Error('Không thấy đường dẫn ' + o.path + (o.op === 'replace' ? '. Dùng op add để thêm trường mới' : '')); if (o.op === 'remove') delete cur[last]; else cur[last] = o.value; }
      }
      needLists(s.kind, s.data); if (s.kind === 'free') s.data = Core.normFree(s.data);
      return saveSheet(f, j, s, `Đã áp ${a.ops.length} thao tác.`);
    } },
  { name: 'spc_flow_add_steps', description: 'Thêm làn và bước vào tab lưu đồ. steps: [{lane (id hoặc tên làn), label, span? (số làn trải ra), shape?, description?, cells?, tables?}]. Tự đặt id và hàng; chain=true nối mũi tên từ bước trước.', inputSchema: { type: 'object', required: ['path', 'steps'], properties: { path: pathProp, tab: tabProp, lanes: { type: 'array', items: { type: 'object', properties: { id: { type: 'string' }, label: { type: 'string' } } } }, steps: { type: 'array', items: { type: 'object', required: ['lane', 'label'], properties: { id: { type: 'string' }, lane: { type: 'string' }, label: { type: 'string' }, span: { type: 'number', minimum: 1, description: 'Độ rộng bước tính bằng số làn, từ làn của nó sang phải, có thể lẻ như 1.5 (nhiều bộ phận cùng làm một bước)' }, offset: { type: 'number', minimum: 0, maximum: 1, description: 'Dịch bước sang phải bao nhiêu làn (0 đến 1)' }, shape: { type: 'string', enum: ['step', 'decision', 'terminator', 'subprocess'] }, description: { type: 'string' }, row: { type: 'number' }, cells: { type: 'object' }, tables: { type: 'array', items: { type: 'string' } } } } }, chain: { type: 'boolean' } } },
    run: async (a) => {
      const { f, j } = readProject(a.path), s = pickSheet(j, a.tab); if (s.kind !== 'flow') throw new Error('Tab này không phải lưu đồ');
      const d = s.data; d.lanes ||= []; d.steps ||= []; d.edges ||= [];
      if (!d.steps.length) d.lanes = d.lanes.filter((l) => !/^Vai trò \d+$/.test(l.label));   // the placeholder of a new flow
      const addLane = (label, id) => { const n = { id: id || unused(sanitize(label).toLowerCase(), new Set(d.lanes.map((l) => l.id))), label: String(label || id) }; d.lanes.push(n); return n.id; };
      for (const l of a.lanes || []) if (!d.lanes.some((x) => (l.id ? x.id === l.id : low(x.label) === low(l.label)))) addLane(l.label || l.id, l.id);
      const laneId = (v) => { const m = d.lanes.find((l) => l.id === v) || d.lanes.find((l) => l.label.toLowerCase() === String(v).toLowerCase()); return m ? m.id : addLane(v); };
      let prev = d.steps.length ? d.steps[d.steps.length - 1] : null, row = d.steps.reduce((m, x) => Math.max(m, x.row || 0), 0);
      for (const st of a.steps) {
        const n = { id: st.id || Core.newStepId(d), lane: laneId(st.lane), row: st.row || ++row, label: st.label };
        if (st.row) row = Math.max(row, st.row); if (st.span > 1) n.span = st.span; if (st.offset > 0) n.offset = st.offset; if (st.shape && st.shape !== 'step') n.shape = st.shape; if (st.description) n.description = st.description; if (st.cells) n.cells = st.cells; if (st.tables) n.tables = st.tables;
        if (d.steps.some((q) => q.id === n.id)) throw new Error('Đã có bước id "' + n.id + '"'); d.steps.push(n); if (a.chain && prev && !(prev.shape === 'terminator' && d.edges.some((e) => e.to === prev.id))) d.edges.push({ from: prev.id, to: n.id }); prev = n;
      }
      return saveSheet(f, j, s, `Đã thêm ${a.steps.length} bước (${d.steps.slice(-a.steps.length).map((q) => q.id).join(', ')}).`);
    } },
  { name: 'spc_flow_connect', description: 'Thêm mũi tên giữa các bước (nhánh rẽ, vòng lại). edges: [{from, to, label?}] với from và to là id bước.', inputSchema: { type: 'object', required: ['path', 'edges'], properties: { path: pathProp, tab: tabProp, edges: { type: 'array', items: { type: 'object', required: ['from', 'to'], properties: { from: { type: 'string' }, to: { type: 'string' }, label: { type: 'string' }, fromSide: { type: 'string' }, toSide: { type: 'string' } } } } } },
    run: async (a) => { const { f, j } = readProject(a.path), s = pickSheet(j, a.tab); if (s.kind !== 'flow') throw new Error('Tab này không phải lưu đồ'); s.data.edges ||= []; let n = 0, was = 0; for (const e of a.edges) { const x = s.data.edges.find((q) => q.from === e.from && q.to === e.to); if (x) { Object.assign(x, e); was++; } else { s.data.edges.push(e); n++; } } return saveSheet(f, j, s, `Đã thêm ${n} mũi tên${was ? `, cập nhật ${was} mũi tên đã có` : ''}.`); } },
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
    run: async (a) => { const { f, j } = readProject(a.path), s = pickSheet(j, a.tab); if (s.kind !== 'erd') throw new Error('Tab này không phải sơ đồ bảng'); s.data.relationships ||= []; let n = 0, was = 0; for (const r of a.relations) { const x = s.data.relationships.find((q) => q.from === r.from && q.to === r.to); if (x) { Object.assign(x, r); was++; } else { s.data.relationships.push({ fromCardinality: 'many', toCardinality: 'one', ...r }); n++; } } return saveSheet(f, j, s, `Đã thêm ${n} quan hệ${was ? `, cập nhật ${was} quan hệ đã có` : ''}.`); } },
  { name: 'spc_free_add', description: 'Thêm hình và đường nối vào trang vẽ tự do. shapes: [{key?, type (mã hình, xem spc_guide topic=free), text?, x?, y?, w?, h?, fill?, stroke?, link? (tên tab), src? (với type embed: tên tab cần hiện)}]; bỏ trống x, y thì tự xếp theo đường nối. edges: [{from, to, label?, kind? (elbow|straight|curved), arrow? (end|both|none)}] với from, to là key, số thứ tự hình vừa thêm, id hoặc chữ của hình đã có.', inputSchema: { type: 'object', required: ['path'], properties: { path: pathProp, tab: tabProp, layout: { type: 'string', enum: ['d', 'r'], description: 'Hướng tự xếp: d xuống, r sang phải' }, shapes: { type: 'array', items: { type: 'object', required: ['type'], properties: { key: { type: 'string' }, type: { type: 'string' }, x: { type: 'number' }, y: { type: 'number' }, w: { type: 'number' }, h: { type: 'number' }, text: { type: 'string' }, fill: { type: 'string' }, stroke: { type: 'string' }, link: {}, src: { type: 'string' } } } }, edges: { type: 'array', items: { type: 'object', required: ['from', 'to'], properties: { from: {}, to: {}, label: { type: 'string' }, kind: { type: 'string', enum: ['elbow', 'straight', 'curved'] }, arrow: { type: 'string', enum: ['end', 'both', 'none'] } } } } } },
    run: async (a) => {
      const { f, j } = readProject(a.path), s = pickSheet(j, a.tab); if (s.kind !== 'free') throw new Error('Tab này không phải vẽ tự do');
      const pg = freePage(s.data), fresh = newId(pg), keys = {}, made = [], ly = s.data.curLayer;
      (a.shapes || []).forEach((q, i) => {
        const p = q.type === 'embed' ? { type: 'embed' } : paletteOf(q.type), base = Core.SHAPE[p.type]; if (q.type === 'embed') pickSheet(j, q.src);
        const n = { id: fresh('n'), ly, type: p.type, x: q.x, y: q.y, w: q.w || p.w || base.w, h: q.h || p.h || base.h, text: '', fill: '#ffffff', stroke: '#1d1d1f', sw: 1.5, fs: 13, color: '#1d1d1f', ...clone(base.set || {}), ...clone(p.set || {}), ...(q.text !== undefined ? { text: q.text } : {}), ...(q.fill ? { fill: q.fill } : {}), ...(q.stroke ? { stroke: q.stroke } : {}), ...(q.link ? { link: q.link } : {}), ...(q.src ? { src: pickSheet(j, q.src).title } : {}) };
        if (q.type === 'embed') { n.w = q.w || 360; n.h = q.h || 260; } else if (!q.w && !q.h && n.text && !n.data) { const lines = String(n.text).split('\n'); n.w = Math.max(n.w, Math.min(240, Math.ceil((Math.max(...lines.map((l) => Core.textWidth(l, n.fs, false))) * (p.type === 'diamond' ? 1.5 : 1) + 28) / 10) * 10)); }
        if (q.key) keys[q.key] = n.id; keys[i] = n.id; made.push(n);
      });
      const end = (v) => { if (keys[v]) return keys[v]; const q = pg.shapes.find((x) => x.id === v) || pg.shapes.find((x) => low(x.text) === low(v)); if (!q) throw new Error('Đường nối trỏ tới hình không có: "' + v + '"'); return q.id; }, links = (a.edges || []).map((e) => ({ e, A: end(e.from), B: end(e.to) }));
      const loose = made.filter((n) => !Number.isFinite(n.x) || !Number.isFinite(n.y)); if (loose.length) {   // placed by the arrows between them, under what is already there
        const at = Core.layered(loose, links.filter((l) => loose.some((n) => n.id === l.A) && loose.some((n) => n.id === l.B)).map((l) => [l.A, l.B]), { dir: a.layout || 'd', gapRank: 60, gapNode: 40 }), low0 = Math.max(0, ...[...pg.shapes, ...made.filter((n) => !loose.includes(n))].map((n) => n.y + n.h)); for (const n of loose) { const q = at.get(n.id); n.x = 40 + q.x; n.y = (low0 ? low0 + 60 : 40) + q.y; }
      }
      pg.shapes.push(...made); for (const { e, A, B } of links) pg.edges.push({ id: fresh('e'), ly, a: { shape: A }, b: { shape: B }, kind: e.kind || 'elbow', arrow: e.arrow || 'end', color: '#1d1d1f', sw: 1.5, ...(e.label ? { label: e.label } : {}) });
      s.data = Core.normFree(s.data); return saveSheet(f, j, s, `Đã thêm ${made.length} hình (${made.map((n) => { const k = Object.keys(keys).find((q) => keys[q] === n.id && !/^\d+$/.test(q)); return k ? k + ' = ' + n.id : n.id; }).join(', ') || 'không'}), ${links.length} đường nối.`);
    } },
  { name: 'spc_chart_help', description: 'Chọn biểu đồ và biết cách dùng. goal = câu hỏi cần trả lời (kèm rows nếu có số liệu) -> gợi ý loại phù hợp và lý do; type = mã loại -> khi nào dùng, cách đọc, dạng bảng số, tùy chọn. Bỏ trống: nguyên tắc trình bày và danh sách loại. Gọi trước spc_chart nếu chưa chắc.', inputSchema: { type: 'object', properties: { goal: { type: 'string', description: 'Ví dụ: "khách hàng nào nợ nhiều nhất"' }, rows: { type: 'array', items: { type: 'array' }, description: 'Bảng số, dòng đầu là tiêu đề' }, type: { type: 'string', enum: Object.keys(Core.CHART) } } },
    run: async (a) => {
      const own = kbLoad(), wise = (id) => '\nKho tri thức nói về loại này:\n' + Core.chartWisdom(id, own).map((q) => `- ${q.text} (${q.from})`).join('\n'); if (a.type) return { text: Core.chartHelp(a.type) + wise(a.type) }; if (!a.goal && !a.rows) return { text: GUIDE.chart() };
      const l = Core.suggestCharts(a.goal, a.rows, own); return { text: 'Nên dùng:\n' + l.map((q, i) => `${i + 1}. ${q.id} (${Core.CHART[q.id].name}): ${q.why}${q.from ? ' [' + q.from + ']' : ''}`).join('\n') + '\n\n' + Core.chartHelp(l[0].id) + wise(l[0].id) };
    } },
  { name: 'spc_chart', description: 'Vẽ một hoặc nhiều biểu đồ số liệu từ bảng số lên trang vẽ tự do, tự xếp chỗ, rồi soát và báo điểm cần sửa. charts: [{type (bỏ trống thì chọn theo goal và rows), goal?, title (câu kết luận), rows (dòng đầu là tiêu đề; waterfall, sankey, kpi, gauge, bullet, breakeven, candle không có tiêu đề), unit, note (nguồn, kỳ), options?, w?, h?}]. Sửa biểu đồ đã có: thêm id của nó, chỉ ghi phần cần đổi. Bỏ trống tab: dùng tab đang xem nếu là trang vẽ, không thì thêm tab mới.', inputSchema: { type: 'object', required: ['path', 'charts'], properties: { path: pathProp, tab: tabProp, new_tab: { type: 'string', description: 'Tên tab mới để đặt các biểu đồ' }, columns: { type: 'number', description: 'Số biểu đồ mỗi hàng, mặc định 2' }, charts: { type: 'array', items: { type: 'object', properties: { id: { type: 'string' }, type: { type: 'string', enum: Object.keys(Core.CHART) }, goal: { type: 'string' }, title: { type: 'string' }, rows: { type: 'array', items: { type: 'array' } }, unit: { type: 'string' }, note: { type: 'string' }, options: { type: 'object' }, w: { type: 'number' }, h: { type: 'number' } } } } } },
    run: async (a) => {
      if (!a.charts.length) throw new Error('charts đang trống'); const own = kbLoad(), { f, j } = readProject(a.path); let s = a.new_tab ? null : pickSheet(j, a.tab);
      if (s && s.kind !== 'free') { if (a.tab !== undefined) throw new Error(`Tab "${s.title}" không phải trang vẽ tự do. Bỏ trống tab hoặc dùng new_tab.`); if (a.charts.some((q) => q.id)) throw new Error('Sửa biểu đồ thì cần nêu tab chứa nó'); s = null; } if (!s) s = pushSheet(j, { ...blank('free'), title: a.new_tab || 'Biểu đồ' });
      const pg = freePage(s.data), fresh = newId(pg), made = [], lines = [], per = Math.max(1, Math.min(6, Math.round(a.columns) || 2)); let y = pg.shapes.length ? Math.max(...pg.shapes.map((n) => n.y + n.h)) + 40 : 40;
      for (const [i, q] of a.charts.entries()) {
        const old = q.id && pg.shapes.find((n) => n.id === q.id); if (q.id && old?.type !== 'chart') throw new Error(`Không có biểu đồ id "${q.id}" trên trang này`); if (!old && !q.rows) throw new Error(`charts[${i}] cần rows`);
        const rows = q.rows?.map((r) => r.map(Core.cellText)), type = q.type || old?.chart || Core.suggestCharts(q.goal || q.title, q.rows, own)[0].id, k = Core.CHART[type], known = k.opts.map((o) => o.f), odd = Object.keys(q.options || {}).filter((o) => !known.includes(o)); if (odd.length) throw new Error(`${type} không có tùy chọn ${odd.join(', ')}. Có: ${known.join(', ')}`);
        const opts = { ...(old?.opts || { unit: '' }), ...(q.options || {}), ...(q.unit !== undefined ? { unit: q.unit } : {}), ...(q.note !== undefined ? { note: q.note } : {}) }, n = old || { ...Core.chartShape(type, 0, 0), id: fresh('n'), ly: s.data.curLayer };
        Object.assign(n, { chart: type, opts, ...(rows ? { data: { rows } } : {}), ...(q.title !== undefined ? { text: q.title } : old ? {} : { text: '' }), ...(q.w ? { w: q.w } : {}), ...(q.h ? { h: q.h } : {}) }); try { Core.chartBody(n); } catch (e) { throw new Error(`charts[${i}] (${type}): ${e.message}. Dạng bảng: spc_chart_help type=${type}`); }
        if (!old) made.push(n); const look = Core.checkChart(n, own); lines.push(`${n.id}: ${k.name}${q.type || old ? '' : ' (tự chọn)'}${n.text ? ', "' + n.text + '"' : ''}` + look.map((w) => `\n  ${['', 'Sai', 'Cần xem', 'Gợi ý'][w.level]}: ${w.text}${w.from ? ' [' + w.from + ']' : ''}`).join(''));
      }
      for (let i = 0; i < made.length; i += per) { let x = 40; const row = made.slice(i, i + per); for (const n of row) { n.x = x; n.y = y; x += n.w + 24; } y += Math.max(...row.map((n) => n.h)) + 24; } pg.shapes.push(...made);
      const r = await saveSheet(f, j, s, made.length ? `Đã vẽ ${made.length} biểu đồ.` : 'Đã cập nhật biểu đồ.'); return r.isError ? r : { text: r.text + '\n' + lines.join('\n') };
    } },
  { name: 'spc_knowledge', description: 'Kho tri thức về trình bày số liệu, dùng chung với ứng dụng. op=books: danh sách sách; search: tìm quy tắc theo query, topic, chart, book; on, off: bật tắt một sách hoặc quy tắc theo id; remove: xóa sách hoặc quy tắc đã thêm (phần có sẵn chỉ tắt được).', inputSchema: { type: 'object', properties: { op: { type: 'string', enum: ['books', 'search', 'on', 'off', 'remove'] }, id: { type: 'string' }, query: { type: 'string' }, topic: { type: 'string', enum: Object.keys(Core.KB_TOPICS) }, chart: { type: 'string', enum: Object.keys(Core.CHART) }, book: { type: 'string' } } },
    run: async (a) => {
      const own = kbLoad(), op = a.op || (a.query || a.topic || a.chart || a.book ? 'search' : 'books');
      if (op === 'books') return { text: Core.kbBooks(own).map((b) => { const n = Core.kbAll(own).filter((r) => r.book === b.id).length; return `${b.id}${Core.kbOff(own, b.id) ? ' (đang tắt)' : ''} | ${b.title}${b.author ? ', ' + b.author : ''} | ${n} quy tắc | ${own.books.includes(b) ? 'đã thêm' + (b.added ? ' ngày ' + b.added : '') : 'có sẵn'}`; }).join('\n') + '\nTệp kho riêng: ' + kbPath() };
      if (op === 'search') { const l = Core.kbFind(own, a); return { text: l.length ? l.slice(0, 40).map((r) => ruleText(own, r)).join('\n') + (l.length > 40 ? `\n(còn ${l.length - 40} quy tắc)` : '') : 'Không có quy tắc nào khớp.' }; }
      if (!a.id) throw new Error('Cần id của sách hoặc quy tắc'); if (op === 'remove') { const n = Core.kbForget(own, a.id); kbSave(own); return { text: `Đã xóa ${n} quy tắc.` }; } Core.kbSwitch(own, a.id, op === 'on'); kbSave(own); return { text: `Đã ${op === 'on' ? 'bật' : 'tắt'} "${a.id}".` };
    } },
  { name: 'spc_knowledge_add', description: 'Dạy ứng dụng từ một quyển sách hoặc tài liệu mới. rules là các quy tắc rút ra, viết GỌN BẰNG LỜI CỦA MÌNH (tối đa 400 ký tự, không chép câu trong sách), mỗi quy tắc: {text, ref (chương), topic, charts? (loại được nói tới), prefer? {when: [từ khóa trong câu hỏi, không cần dấu, * là bất kỳ], charts: [ưu tiên trước]} để đổi cách chọn, avoid? {charts, instead} để tránh, limit? {charts, what: rows|series, min, max} và need? (title|conclusion|unit|note) để soát}. Trùng thì bỏ qua, trái với quy tắc đang có thì báo. preview=true chỉ kiểm, chưa ghi. Cho người dùng xem trước khi ghi.', inputSchema: { type: 'object', required: ['book', 'rules'], properties: { book: { type: 'object', required: ['title'], properties: { title: { type: 'string' }, author: { type: 'string' }, note: { type: 'string' } } }, rules: { type: 'array', items: { type: 'object', required: ['text'], properties: { text: { type: 'string' }, ref: { type: 'string' }, topic: { type: 'string', enum: Object.keys(Core.KB_TOPICS) }, charts: { type: 'array', items: { type: 'string' } }, prefer: { type: 'object' }, avoid: { type: 'object' }, limit: { type: 'object' }, need: { type: 'string' } } } }, preview: { type: 'boolean' } } },
    run: async (a) => {
      const own = kbLoad(), now = new Date(), r = Core.kbLearn(own, { ...a.book, added: `${String(now.getDate()).padStart(2, '0')}/${String(now.getMonth() + 1).padStart(2, '0')}/${now.getFullYear()}` }, a.rules); if (!a.preview) kbSave(own); const act = r.added.filter((q) => Core.kbHow(q).length).length;
      return { text: `${a.preview ? 'Xem trước, chưa ghi' : 'Đã học'} "${r.book.title}" (${r.book.id}): ${r.added.length} quy tắc mới, trong đó ${act} quy tắc máy dùng để chọn hoặc soát.` + (r.twice.length ? `\nBỏ qua ${r.twice.length} quy tắc trùng: ` + r.twice.slice(0, 8).map((q) => q.old.id).join(', ') : '') + (r.clash.length ? '\nTrái với quy tắc đang có, hỏi người dùng muốn theo bên nào (tắt bên kia bằng spc_knowledge op=off):\n' + r.clash.slice(0, 12).map((q) => `- MỚI: ${q.rule.text}\n  ĐANG CÓ ${ruleText(own, q.old)}`).join('\n') : '') };
    } },
  { name: 'spc_free_erd', description: 'Thêm bảng CSDL (có trường) và quan hệ trường-với-trường vào tab vẽ tự do, trộn được với hình lưu đồ trong cùng trang. tables: [{key?, text, sub? (ghi nguồn), x, y, w?, attrs:[{name, type?, key? (pk|fk|uk), note? (ý nghĩa), who? (ai cấp), ex? (ví dụ), use? (ok|mid|no = dùng nối)}]}]; relations: [{from:"Bang.cot", to:"Bang.cot", card? (1:1|1:N|N:1|N:N, mặc định N:1), line? (solid|dash|dot|dashdot), color?, label?}]. Bảng trong relations tìm theo key hoặc tên bảng, kể cả bảng đã có trên trang. Mỗi quan hệ tự có màu riêng nếu không chỉ định color.', inputSchema: { type: 'object', required: ['path'], properties: { path: pathProp, tab: tabProp, tables: { type: 'array', items: { type: 'object', required: ['text', 'x', 'y'], properties: { key: { type: 'string' }, text: { type: 'string' }, sub: { type: 'string' }, x: { type: 'number' }, y: { type: 'number' }, w: { type: 'number' }, fill: { type: 'string' }, stroke: { type: 'string' }, attrs: { type: 'array', items: { type: 'object', required: ['name'], properties: { name: { type: 'string' }, type: { type: 'string' }, key: { type: 'string', enum: ['', 'pk', 'fk', 'uk'] }, note: { type: 'string' }, who: { type: 'string' }, ex: { type: 'string' }, use: { type: 'string', enum: ['', 'ok', 'mid', 'no'] } } } } } } }, relations: { type: 'array', items: { type: 'object', required: ['from', 'to'], properties: { from: { type: 'string' }, to: { type: 'string' }, card: { type: 'string', enum: ['1:1', '1:N', 'N:1', 'N:N'] }, line: { type: 'string', enum: ['solid', 'dash', 'dot', 'dashdot'] }, color: { type: 'string' }, label: { type: 'string' } } } } } },
    run: async (a) => {
      const { f, j } = readProject(a.path), s = pickSheet(j, a.tab); if (s.kind !== 'free') throw new Error('Tab này không phải vẽ tự do');
      const pg = freePage(s.data), fresh = newId(pg), keys = {};
      for (const t of a.tables || []) {
        const id = fresh('n'); if (t.key) keys[t.key] = id; keys[t.text] = id;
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
        pg.edges.push({ id: fresh('e'), a: mk(A, left ? 'r' : 'l'), b: mk(B, left ? 'l' : 'r'), kind: 'elbow', arrow: 'none', dash: false, ...(r.line && r.line !== 'solid' ? { dstyle: r.line } : {}), color: r.color || '', sw: 1.6, ca, cb, ...(r.label ? { label: r.label } : {}) });
      }
      s.data = Core.normFree(s.data); writeProject(f, j);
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
      writeProject(f, j); return { text: `Đã ghi chú ${done} trường trong "${s.title}".` };
    } },
  { name: 'spc_link', description: 'Nối các tab với nhau: bấm một bước, bảng, nút hoặc hình ở tab này thì mở sơ đồ ở tab khác (hiện trong cửa sổ nhỏ, how="tab" thì sang hẳn tab), ví dụ "Quy trình thanh toán" có bước dẫn sang "Quy trình mua hàng". links: [{tab, id, to}] với id = id đối tượng (vẽ tự do: id hoặc chữ trong hình), to = tên tab đích, hoặc url = địa chỉ web, thư, tệp; to = "" để gỡ. Trang HTML xuất ra cũng bấm được.', inputSchema: { type: 'object', required: ['path', 'links'], properties: { path: pathProp, links: { type: 'array', items: { type: 'object', required: ['tab', 'id'], properties: { tab: tabProp, id: { type: 'string' }, to: { type: 'string' }, url: { type: 'string' }, text: { type: 'string', description: 'Tên hiện cho url' }, how: { type: 'string', enum: ['peek', 'tab'] }, add: { type: 'boolean', description: 'Thêm vào các liên kết đã có thay vì thay thế' } } } } } },
    run: async (a) => {
      const { f, j } = readProject(a.path);
      for (const l of a.links) {
        const s = pickSheet(j, l.tab), o = objectOf(s, l.id); if (!o.obj.id) throw new Error('Đối tượng "' + l.id + '" không đặt liên kết được'); let v = [];
        if (l.url) { const url = Core.safeUrl(l.url); if (!url) throw new Error('Địa chỉ không dùng được: ' + l.url); v = [{ url, text: l.text || '' }]; } else if (l.to) v = [{ to: pickSheet(j, l.to).title, how: l.how === 'tab' ? 'tab' : '' }];   // the target tab must exist
        const was = l.add ? Core.linksOf(s.kind === 'free' ? o.obj.link : s.data.links?.[o.obj.id]) : []; if (s.kind === 'free') { if (o.what !== 'shape') throw new Error('Chỉ hình mới đặt được liên kết'); const p = Core.packLinks([...was, ...v]); if (p) o.obj.link = p; else delete o.obj.link; } else Core.setLinks(s.data, o.obj.id, [...was, ...v]);
      }
      writeProject(f, j); return { text: `Đã đặt ${a.links.length} liên kết.` };
    } },
  { name: 'spc_validate', description: 'Kiểm tra dự án: vẽ thử từng tab bằng bộ vẽ thật và soát lỗi nội dung (bước cụt, nhánh thiếu nhãn, khóa ngoại sai, liên kết hỏng...). Nhanh, không cần Chrome.', inputSchema: { type: 'object', required: ['path'], properties: { path: pathProp, tab: tabProp } },
    run: async (a) => {
      const own = kbLoad(), { j } = readProject(a.path), list = a.tab === undefined ? j.sheets : [pickSheet(j, a.tab)], out = [], ctx = { titles: j.sheets.map((s) => s.title), tables: j.sheets.filter((s) => s.kind === 'erd').flatMap((s) => (s.data.entities || []).map((t) => t.id)), chart: (n) => Core.checkChart(n, own) }; let bad = false;
      for (const s of list) { const e = await check(s); if (e.length) bad = true; let look = []; if (known(s)) try { look = { flow: Core.checkFlow, erd: Core.checkErd, free: Core.checkFree, dia: Core.checkDia }[s.kind](s.data, ctx); } catch { /* cannot be read at all: the reason is above */ } out.push(`${s.title} [${kindName(s)}]: ${e.length ? 'KHÔNG VẼ ĐƯỢC ' + [...new Set(e)].slice(0, 5).join(' | ') : look.some((q) => q.level === 1) ? 'vẽ được, có lỗi nội dung' : look.some((q) => q.level === 2) ? 'vẽ được, có chỗ cần xem' : 'đạt'}` + look.slice(0, 12).map((q) => `\n  ${['', 'Sai', 'Cần xem', 'Gợi ý'][q.level]}: ${q.text}${q.ids?.length ? ' [' + q.ids.slice(0, 5).join(', ') + ']' : ''}`).join('') + (look.length > 12 ? `\n  (còn ${look.length - 12} mục)` : '')); } return { text: out.join('\n'), isError: bad };
    } },
  { name: 'spc_finalize', description: 'Chạy đủ 4 cổng kiểm của archify (validate, deliver, check, browser-check) cho một tab (mọi loại trừ vẽ tự do). Cần Chrome. Dùng trước khi giao bản chính thức.', inputSchema: { type: 'object', required: ['path'], properties: { path: pathProp, tab: tabProp, out_dir: { type: 'string' } } },
    run: async (a) => {
      const { f, j } = readProject(a.path), s = pickSheet(j, a.tab); if (s.kind === 'free') throw new Error('Tab vẽ tự do không qua cổng archify');
      const chrome = chromePath(); if (!chrome) return { text: 'Không thấy Chrome (đặt ARCHIFY_CHROME).', isError: true };
      const dir = abs(a.out_dir || path.join(path.dirname(f), 'finalize-' + Date.now())); fs.mkdirSync(dir, { recursive: true });
      const inp = path.join(dir, 'in.json'), doc = archifyDoc(s); fs.writeFileSync(inp, JSON.stringify(doc));
      const r = spawnSync('node', [path.join(repo, 'archify/bin/archify.mjs'), 'finalize', doc.diagram_type, inp, path.join(dir, 'out.html'), '--quality', 'showcase', '--out-dir', path.join(dir, 'gate'), '--json'], { encoding: 'utf8', env: { ...process.env, ARCHIFY_CHROME: chrome }, timeout: 180000 });
      const txt = (r.stdout || '') + (r.stderr || ''); let ok = r.status === 0; return { text: (ok ? 'Qua đủ 4 cổng. ' : 'Chưa qua. ') + `Kết quả ở ${dir}. ` + txt.slice(-600), isError: !ok };
    } },
  { name: 'spc_export', description: 'Xuất dự án: html (một tệp, nhiều tab, bấm được liên kết), pdf (khổ giấy, lề, hướng), docx (văn bản quy trình, từ điển dữ liệu), xlsx (các bảng), sql (tab CSDL), png. pdf và png cần Chrome.', inputSchema: { type: 'object', required: ['path'], properties: { path: pathProp, format: { type: 'string', enum: ['html', 'pdf', 'docx', 'xlsx', 'sql', 'png'] }, tabs: { type: 'array', items: {}, description: 'Danh sách tab cần xuất; bỏ trống là tất cả.' }, out_dir: { type: 'string' }, paper: { type: 'string', enum: ['A5', 'A4', 'A3', 'A2', 'Letter', 'Legal', 'Tabloid'] }, width_mm: { type: 'number' }, height_mm: { type: 'number' }, orientation: { type: 'string', enum: ['auto', 'landscape', 'portrait'] }, margin_mm: { type: 'number' }, dialect: { type: 'string', enum: ['mssql', 'mysql', 'postgres'] } } }, run: doExport },
  { name: 'spc_library_list', description: 'Xem kho mẫu: cây nhóm cấp 1-2-3 (kèm số mẫu) và danh sách mẫu khớp. Lọc theo query (tên, ghi chú, nhóm), category (ví dụ ["Nhân sự","Chấm công"]) hoặc kind (loại tab).', inputSchema: { type: 'object', properties: { query: { type: 'string' }, category: { type: 'array', items: { type: 'string' } }, kind: kindProp } },
    run: async (a) => {
      const lib = readLib(), cat = a.category || [], q = (a.query || '').toLowerCase();
      const hit = lib.templates.filter((t) => startsP(t.path, cat) && (!a.kind || t.sheets.some((s) => kindName(s) === a.kind)) && (!q || (t.name + ' ' + (t.note || '') + ' ' + t.path.join(' ')).toLowerCase().includes(q)));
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
      if ((a.mode || 'new') === 'add') { const { f, j } = readProject(a.path); for (const s of sheets) pushSheet(j, s); j.active = j.sheets.length - sheets.length; writeProject(f, j); return { text: `Đã thêm ${sheets.length} tab từ mẫu "${t.name}" vào ${f}.` }; }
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
let queue = Promise.resolve();   // one call at a time: two edits of one file would otherwise lose the first
// The arguments against the tool's own schema, before anything is read or changed: a wrong type never reaches a file.
const TYPE_VI = { string: 'chữ', number: 'số', boolean: 'true hoặc false', array: 'danh sách [...]', object: 'đối tượng {...}' }, typeOf = (v) => (Array.isArray(v) ? 'array' : v === null ? 'null' : typeof v);
// ---------- ready-made requests: the user picks one from the client's menu ----------
const ask = (name, title, args, text) => ({ name, title, args: args.map(([n, description, required]) => ({ name: n, description, required: !!required })), text });
const FILE = ['tep', 'Đường dẫn tệp .spcproj.json; bỏ trống thì tạo mới'], on = (a) => (a.tep ? 'Dùng dự án ' + a.tep + '.' : 'Hỏi tôi chỗ lưu nếu chưa rõ, rồi tạo dự án mới.'), END = 'Xong thì chạy spc_validate, sửa mục "Sai" và "Cần xem", rồi spc_open.';
const PROMPTS = [
  ask('bieu_do', 'Vẽ biểu đồ từ số liệu, tự chọn loại phù hợp', [['so_lieu', 'Bảng số dán vào, hoặc đường dẫn tệp Excel, CSV', true], ['cau_hoi', 'Điều người xem cần biết'], FILE], (a) => `Vẽ biểu đồ bằng SPC Flowchart. Số liệu: ${a.so_lieu}\nCâu hỏi cần trả lời: ${a.cau_hoi || 'chưa nêu, hãy hỏi tôi nếu số liệu không tự nói lên'}. ${on(a)}\nGọi spc_chart_help với goal và rows để chọn loại, nói ngắn vì sao chọn, rồi vẽ bằng spc_chart. Tiêu đề là câu kết luận lấy đúng từ số liệu; ghi đơn vị, nguồn, kỳ. Không tự thêm số. ${END}`),
  ask('trang_tong_hop', 'Trang tổng hợp nhiều biểu đồ', [['so_lieu', 'Bảng số hoặc đường dẫn tệp', true], ['nguoi_xem', 'Ai xem và cần quyết định gì'], FILE], (a) => `Làm một trang tổng hợp bằng SPC Flowchart. Số liệu: ${a.so_lieu}\nNgười xem: ${a.nguoi_xem || 'hãy hỏi tôi'}. ${on(a)}\nĐọc spc_guide topic=chart. Chọn 3 đến 5 chỉ số chính, rồi vẽ bằng spc_chart vào một tab: kpi trên cùng, xu hướng ở giữa, chi tiết theo nhóm bên dưới; 4 đến 6 khối. Đối chiếu tổng với số gốc. ${END}`),
  ask('quy_trinh', 'Vẽ lưu đồ quy trình theo bộ phận', [['mo_ta', 'Mô tả quy trình hoặc bảng các bước', true], FILE], (a) => `Vẽ lưu đồ làn dọc bằng SPC Flowchart cho quy trình: ${a.mo_ta}\n${on(a)} Tìm mẫu gần giống bằng spc_gallery trước; không có thì spc_from_text format=table hoặc spc_flow_add_steps. Nhánh rẽ phải có nhãn. ${END}`),
  ask('co_so_du_lieu', 'Vẽ sơ đồ bảng CSDL từ SQL hoặc mô tả', [['noi_dung', 'Câu lệnh CREATE TABLE hoặc mô tả các bảng', true], FILE], (a) => `Vẽ sơ đồ bảng CSDL bằng SPC Flowchart từ: ${a.noi_dung}\n${on(a)} Có SQL thì spc_from_text format=sql, không thì spc_erd_add_tables và spc_erd_relate. ${END}`),
  ask('hoc_sach', 'Dạy ứng dụng nguyên tắc từ một quyển sách mới', [['sach', 'Đường dẫn tệp PDF, Word hoặc ghi chú của sách', true], ['pham_vi', 'Chương hoặc chủ đề cần học; bỏ trống là cả quyển']], (a) => `Học quyển sách này vào kho tri thức của SPC Flowchart: ${a.sach}\nPhạm vi: ${a.pham_vi || 'cả quyển'}.\n1. Đọc hết phạm vi theo từng phần, không đoán phần chưa đọc; tệp quét không có chữ thì báo tôi.\n2. Xem kho đang có gì: spc_knowledge op=books, rồi op=search theo chủ đề.\n3. Rút 15 đến 40 quy tắc dùng được khi chọn và trình bày biểu đồ. Viết gọn bằng lời của mình, ghi chương, không chép câu trong sách. Quy tắc nào máy dùng được thì điền prefer, avoid, limit hoặc need; không ép khi sách không nói rõ.\n4. Chạy spc_knowledge_add với preview=true, cho tôi xem danh sách, chỗ trùng và chỗ trái với sách cũ.\n5. Tôi đồng ý mới ghi thật. Sau đó thử spc_chart_help với hai ba câu hỏi để thấy khác biệt.`),
  ask('huong_dan', 'Hướng dẫn tự thao tác trong ứng dụng', [['viec', 'Việc muốn làm']], (a) => `Đọc spc_guide topic=app (và spc_chart_help nếu là biểu đồ), rồi hướng dẫn tôi tự làm trong ứng dụng SPC Flowchart, từng bước ngắn: ${a.viec || 'các thao tác cơ bản và cách thêm biểu đồ'}. Không tự sửa tệp nào.`),
];
function misfit(v, q, at) {
  const want = q.type ? [].concat(q.type) : [], got = typeOf(v), name = at || 'Tham số';
  if (want.length && (!want.includes(got) || (got === 'number' && !Number.isFinite(v)))) return `${name} phải là ${want.map((t) => TYPE_VI[t]).join(' hoặc ')}`;
  if (q.enum && !q.enum.includes(v)) return `${name} = ${JSON.stringify(v).slice(0, 60)} không hợp lệ. Dùng một trong: ${q.enum.join(', ')}`;
  if (got === 'object' && q.properties) {
    const gone = (q.required || []).filter((k) => v[k] === undefined); if (gone.length) return `${at ? at + ' thiếu' : 'Thiếu tham số'} ${gone.join(', ')}`;
    if (!at) { const odd = Object.keys(v).filter((k) => k !== 'path' && !q.properties[k]); if (odd.length) return `Không có tham số ${odd.join(', ')}. Các tham số: ${Object.keys(q.properties).join(', ')}`; }
    for (const [k, p] of Object.entries(q.properties)) if (v[k] !== undefined) { const e = misfit(v[k], p, at ? at + '.' + k : k); if (e) return e; }
  }
  if (got === 'array' && q.items) for (const [i, x] of v.entries()) { const e = misfit(x, q.items, `${at}[${i}]`); if (e) return e; }
  return '';
}
async function handle(msg) {
  const { id, method, params } = msg;
  if (method === 'initialize') return send({ id, result: { protocolVersion: params?.protocolVersion || '2024-11-05', capabilities: { tools: {}, prompts: {} }, serverInfo: { name: 'spc-flowchart', version: VERSION }, instructions: 'Tạo và chỉnh lưu đồ, sơ đồ bảng CSDL, trang vẽ và nhiều loại sơ đồ khác trong tệp .spcproj.json của ứng dụng SPC Flowchart. Gọi spc_guide nếu chưa rõ định dạng. Có số liệu cần trình bày: spc_chart_help để chọn loại biểu đồ, spc_chart để vẽ; các lựa chọn dựa trên kho tri thức (spc_knowledge), người dùng đưa sách mới thì dạy bằng spc_knowledge_add.' } });
  if (method === 'notifications/initialized' || method?.startsWith('notifications/')) return;
  if (method === 'ping') return send({ id, result: {} });
  if (method === 'tools/list') return send({ id, result: { tools: TOOLS.map(({ name, description, inputSchema }) => ({ name, description, inputSchema })) } });
  if (method === 'prompts/list') return send({ id, result: { prompts: PROMPTS.map(({ name, title, args }) => ({ name, title, description: title, arguments: args })) } });
  if (method === 'prompts/get') {
    const q = PROMPTS.find((x) => x.name === params?.name), a = params?.arguments || {}, lack = q?.args.find((x) => x.required && !String(a[x.name] ?? '').trim()); if (!q || lack) return send({ id, error: { code: -32602, message: q ? 'Thiếu ' + lack.name + ': ' + lack.description : 'Không có mẫu yêu cầu ' + params?.name } });
    return send({ id, result: { description: q.title, messages: [{ role: 'user', content: { type: 'text', text: q.text(a) } }] } });
  }
  if (method === 'tools/call') {
    const t = TOOLS.find((x) => x.name === params?.name);
    if (!t) return send({ id, error: { code: -32602, message: 'Không có công cụ ' + params?.name } });
    const wrong = misfit(params.arguments || {}, t.inputSchema, ''); if (wrong) return send({ id, result: { content: [{ type: 'text', text: 'Lỗi: ' + wrong + '.' }], isError: true } });
    try { const r = await (queue = queue.then(() => t.run(params.arguments || {}), () => t.run(params.arguments || {}))); return send({ id, result: { content: [{ type: 'text', text: r.text }], isError: !!r.isError } }); }
    catch (e) { return send({ id, result: { content: [{ type: 'text', text: 'Lỗi: ' + (e.message || e) }], isError: true } }); }
  }
  if (id !== undefined) send({ id, error: { code: -32601, message: 'Không hỗ trợ ' + method } });
}
let buf = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', (c) => { buf += c; let i; while ((i = buf.indexOf('\n')) >= 0) { const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1); if (line) { try { handle(JSON.parse(line)); } catch (e) { send({ id: null, error: { code: -32700, message: 'JSON không hợp lệ' } }); } } } });
process.stdin.on('end', () => { queue.catch(() => {}).then(() => setImmediate(() => process.exit(0))); });
