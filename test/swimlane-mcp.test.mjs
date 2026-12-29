import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { chromePath } from '../tools/swimlane-editor/mcp/draw.mjs';

const server = path.resolve('tools/swimlane-editor/mcp/server.mjs');
const NOWHERE = path.join(os.tmpdir(), 'spc-no-library-' + process.pid, 'library.json');   // never the library or the knowledge store of whoever runs the tests

function client(env = {}) {
  const p = spawn('node', [server], { stdio: ['pipe', 'pipe', 'inherit'], env: { ...process.env, SPC_FLOWCHART_LIBRARY: NOWHERE, ...env } });
  let buf = ''; const waiters = {}; let n = 0;
  p.stdout.on('data', (d) => { buf += d; let i; while ((i = buf.indexOf('\n')) >= 0) { const m = JSON.parse(buf.slice(0, i)); buf = buf.slice(i + 1); waiters[m.id]?.(m); } });
  const rpc = (method, params) => new Promise((res) => { const id = ++n; waiters[id] = res; p.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n'); });
  const call = async (name, args) => (await rpc('tools/call', { name, arguments: args })).result;
  return { rpc, call, close: () => p.kill() };
}

// the diagrams inside an exported page
const tabsIn = (file) => JSON.parse(/<script type="application\/json" id="spcTabs">([\s\S]*?)<\/script>/.exec(fs.readFileSync(file, 'utf8'))[1]);

test('MCP server creates, edits, validates and exports a project', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'spc-mcp-')), f = path.join(dir, 'p.spcproj.json'), c = client();
  try {
    const init = await c.rpc('initialize', { protocolVersion: '2024-11-05', capabilities: {}, clientInfo: { name: 'test', version: '1' } });
    assert.equal(init.result.serverInfo.name, 'spc-flowchart');
    const names = (await c.rpc('tools/list', {})).result.tools.map((t) => t.name);
    for (const n of ['spc_guide', 'spc_project_create', 'spc_flow_add_steps', 'spc_erd_add_tables', 'spc_validate', 'spc_export']) assert.ok(names.includes(n), n);
    assert.ok(!(await c.call('spc_project_create', { path: f, sheets: [{ kind: 'flow', title: 'Quy trình' }, { kind: 'erd', title: 'CSDL' }] })).isError);
    assert.ok(!(await c.call('spc_flow_add_steps', { path: f, tab: 0, chain: true, steps: [{ lane: 'Khách', label: '1. Đặt', shape: 'terminator' }, { lane: 'Bán', label: '2. Nhận' }] })).isError);
    assert.ok(!(await c.call('spc_erd_add_tables', { path: f, tab: 'CSDL', tables: [{ id: 'A', columns: [{ name: 'id', key: 'pk' }] }, { id: 'B', columns: [{ name: 'a_id', references: 'A.id' }] }] })).isError);
    const j = JSON.parse(fs.readFileSync(f, 'utf8'));
    assert.equal(j.sheets[1].data.relationships.length, 1);
    const before = fs.readFileSync(f, 'utf8');
    const bad = await c.call('spc_sheet_patch', { path: f, tab: 0, ops: [{ op: 'replace', path: '/steps/0/lane', value: 'khong-co' }] });
    assert.ok(bad.isError);
    assert.equal(fs.readFileSync(f, 'utf8'), before, 'a rejected edit must leave the file untouched');
    assert.ok(!(await c.call('spc_validate', { path: f })).isError);
    const ex = await c.call('spc_export', { path: f, format: 'html', out_dir: dir });
    assert.ok(!ex.isError);
    assert.deepEqual(tabsIn(path.join(dir, 'p.html')).map((t) => t.title), ['Quy trình', 'CSDL']);
  } finally { c.close(); fs.rmSync(dir, { recursive: true, force: true }); }
});

test('template library: save into three levels, find, reuse', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'spc-lib-')), lib = path.join(dir, 'library.json'), f = path.join(dir, 'a.spcproj.json'), g = path.join(dir, 'b.spcproj.json'), c = client({ SPC_FLOWCHART_LIBRARY: lib });
  try {
    await c.rpc('initialize', { protocolVersion: '2024-11-05', capabilities: {}, clientInfo: { name: 'test', version: '1' } });
    await c.call('spc_project_create', { path: f, sheets: [{ kind: 'flow', title: 'Chấm công' }] });
    await c.call('spc_flow_add_steps', { path: f, tab: 0, chain: true, steps: [{ lane: 'NV', label: '1. Vào ca', shape: 'terminator' }, { lane: 'Quản lý', label: '2. Duyệt' }] });
    const saved = await c.call('spc_library_save', { path: f, name: 'Chấm công tăng ca', category: ['Nhân sự', 'Chấm công', 'Tăng ca'], note: 'thử' });
    assert.ok(!saved.isError, saved.content[0].text);
    const j = JSON.parse(fs.readFileSync(lib, 'utf8'));
    assert.deepEqual(j.cats.map((x) => x.join('>')).sort(), ['Nhân sự', 'Nhân sự>Chấm công', 'Nhân sự>Chấm công>Tăng ca']);
    const list = await c.call('spc_library_list', { category: ['Nhân sự', 'Chấm công'] });
    assert.match(list.content[0].text, /Chấm công tăng ca/);
    assert.ok((await c.call('spc_library_list', { category: ['Kinh doanh'] })).content[0].text.includes('(không có)'));
    const use = await c.call('spc_library_use', { template: 'tăng ca', path: g });
    assert.ok(!use.isError, use.content[0].text);
    assert.equal(JSON.parse(fs.readFileSync(g, 'utf8')).sheets[0].data.steps.length, 2);
    assert.ok(!(await c.call('spc_library_organize', { op: 'move_template', template: 'tăng ca', category: ['Nhân sự', 'Tính lương'] })).isError);
    assert.deepEqual(JSON.parse(fs.readFileSync(lib, 'utf8')).templates[0].path, ['Nhân sự', 'Tính lương']);
    assert.ok((await c.call('spc_library_use', { template: 'không có mẫu này', path: path.join(dir, 'c.spcproj.json') })).isError);
  } finally { c.close(); fs.rmSync(dir, { recursive: true, force: true }); }
});

test('MCP builds a free-canvas database diagram: tables, field-to-field relations and field notes', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'spc-free-erd-')), f = path.join(dir, 'p.spcproj.json'), c = client();
  try {
    await c.rpc('initialize', { protocolVersion: '2024-11-05', capabilities: {}, clientInfo: { name: 'test', version: '1' } });
    const names = (await c.rpc('tools/list', {})).result.tools.map((t) => t.name);
    for (const n of ['spc_free_erd', 'spc_field_note']) assert.ok(names.includes(n), n);
    await c.call('spc_project_create', { path: f, sheets: [{ kind: 'free', title: 'Bảng tự do' }] });
    const r = await c.call('spc_free_erd', {
      path: f,
      tables: [
        { key: 'a', text: 'Dim_Gian_Hang', x: 0, y: 0, attrs: [{ name: 'Gian_Hang', key: 'pk', type: 'text', note: 'Gian hàng trên sàn', use: 'ok' }, { name: 'San_Du_An' }] },
        { key: 'b', text: 'Fact_Don_San', x: 500, y: 0, attrs: [{ name: 'Gian_Hang', key: 'fk' }, { name: 'SL', type: 'int' }] },
      ],
      relations: [{ from: 'Fact_Don_San.Gian_Hang', to: 'Dim_Gian_Hang.Gian_Hang', card: 'N:1', line: 'dash', label: 'kênh bán' }],
    });
    assert.ok(!r.isError, r.content[0].text);
    let pg = JSON.parse(fs.readFileSync(f, 'utf8')).sheets[0].data.pages[0];
    assert.equal(pg.shapes.filter((s) => s.type === 'erd').length, 2);
    const e = pg.edges[0], from = pg.shapes.find((s) => s.id === e.a.shape), to = pg.shapes.find((s) => s.id === e.b.shape);
    assert.equal(from.text, 'Fact_Don_San'); assert.equal(from.attrs[e.a.row].name, 'Gian_Hang');
    assert.equal(to.text, 'Dim_Gian_Hang'); assert.equal(to.attrs[e.b.row].name, 'Gian_Hang');
    assert.deepEqual([e.ca, e.cb, e.dstyle, e.label], ['N', '1', 'dash', 'kênh bán']);
    const n = await c.call('spc_field_note', { path: f, items: [{ table: 'Dim_Gian_Hang', field: 'San_Du_An', note: 'Sàn và dự án', who: 'nhanh.vn', ex: 'Shopee DA1', use: 'mid' }, { table: 'Dim_Gian_Hang', field: 'Gian_Hang', use: '' }] });
    assert.ok(!n.isError, n.content[0].text);
    pg = JSON.parse(fs.readFileSync(f, 'utf8')).sheets[0].data.pages[0];
    const dim = pg.shapes.find((s) => s.text === 'Dim_Gian_Hang');
    assert.deepEqual([dim.attrs[1].note, dim.attrs[1].who, dim.attrs[1].ex, dim.attrs[1].use], ['Sàn và dự án', 'nhanh.vn', 'Shopee DA1', 'mid']);
    assert.equal(dim.attrs[0].use, undefined);
    assert.ok((await c.call('spc_free_erd', { path: f, relations: [{ from: 'Fact_Don_San.khong_co', to: 'Dim_Gian_Hang.Gian_Hang' }] })).isError);
  } finally { c.close(); fs.rmSync(dir, { recursive: true, force: true }); }
});

test('MCP links tabs together: a step opens another tab, and the project still validates', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'spc-link-')), f = path.join(dir, 'p.spcproj.json'), c = client();
  try {
    await c.rpc('initialize', { protocolVersion: '2024-11-05', capabilities: {}, clientInfo: { name: 'test', version: '1' } });
    assert.ok((await c.rpc('tools/list', {})).result.tools.some((t) => t.name === 'spc_link'));
    await c.call('spc_project_create', { path: f, sheets: [{ kind: 'flow', title: 'Mua hàng' }, { kind: 'flow', title: 'Nhập kho' }, { kind: 'erd', title: 'CSDL' }] });
    await c.call('spc_flow_add_steps', { path: f, tab: 0, chain: true, steps: [{ lane: 'Mua', label: '1. Đặt hàng', shape: 'terminator' }, { lane: 'Mua', label: '2. Giao về' }] });
    await c.call('spc_flow_add_steps', { path: f, tab: 1, chain: true, steps: [{ lane: 'Kho', label: '1. Nhận hàng', shape: 'terminator' }] });
    const id = JSON.parse(fs.readFileSync(f, 'utf8')).sheets[0].data.steps[1].id;
    const r = await c.call('spc_link', { path: f, links: [{ tab: 'Mua hàng', id, to: 'Nhập kho' }] });
    assert.ok(!r.isError, r.content[0].text);
    assert.equal(JSON.parse(fs.readFileSync(f, 'utf8')).sheets[0].data.links[id], 'Nhập kho');
    const v = await c.call('spc_validate', { path: f });
    assert.ok(!v.isError, v.content[0].text);   // archify must not see the links key
    assert.ok((await c.call('spc_link', { path: f, links: [{ tab: 'Mua hàng', id, to: 'Không có tab' }] })).isError);
    assert.ok((await c.call('spc_link', { path: f, links: [{ tab: 'CSDL', id: 'x', to: 'Nhập kho' }] })).isError);
    assert.ok(!(await c.call('spc_link', { path: f, links: [{ tab: 'Mua hàng', id, to: '' }] })).isError);
    assert.equal(JSON.parse(fs.readFileSync(f, 'utf8')).sheets[0].data.links, undefined);
  } finally { c.close(); fs.rmSync(dir, { recursive: true, force: true }); }
});

test('MCP html export keeps tab links clickable in the bundle', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'spc-link-exp-')), f = path.join(dir, 'p.spcproj.json'), c = client();
  try {
    await c.rpc('initialize', { protocolVersion: '2024-11-05', capabilities: {}, clientInfo: { name: 'test', version: '1' } });
    await c.call('spc_project_create', { path: f, name: 'Lk', sheets: [{ kind: 'flow', title: 'Một' }, { kind: 'flow', title: 'Hai' }] });
    await c.call('spc_flow_add_steps', { path: f, tab: 0, chain: true, steps: [{ lane: 'A', label: '1. Đi', shape: 'terminator' }, { lane: 'A', label: '2. Sang tab hai' }] });
    await c.call('spc_flow_add_steps', { path: f, tab: 1, chain: true, steps: [{ lane: 'B', label: '1. Đến', shape: 'terminator' }] });
    const id = JSON.parse(fs.readFileSync(f, 'utf8')).sheets[0].data.steps[1].id;
    await c.call('spc_link', { path: f, links: [{ tab: 0, id, to: 'Hai' }] });
    const ex = await c.call('spc_export', { path: f, format: 'html', out_dir: dir });
    assert.ok(!ex.isError, ex.content[0].text);
    assert.equal(tabsIn(path.join(dir, 'lk.html'))[0].links[id][0].to, 'Hai');
  } finally { c.close(); fs.rmSync(dir, { recursive: true, force: true }); }
});

test('MCP links a database table to another tab, validates, and exports it clickable', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'spc-link-erd-')), f = path.join(dir, 'p.spcproj.json'), c = client();
  try {
    await c.rpc('initialize', { protocolVersion: '2024-11-05', capabilities: {}, clientInfo: { name: 'test', version: '1' } });
    await c.call('spc_project_create', { path: f, name: 'Lke', sheets: [{ kind: 'erd', title: 'CSDL' }, { kind: 'flow', title: 'Quy trình' }] });
    await c.call('spc_erd_add_tables', { path: f, tab: 0, tables: [{ id: 'Dim_A', columns: [{ name: 'id', key: 'pk' }] }] });
    await c.call('spc_flow_add_steps', { path: f, tab: 1, chain: true, steps: [{ lane: 'A', label: '1. Đi', shape: 'terminator' }] });
    const r = await c.call('spc_link', { path: f, links: [{ tab: 'CSDL', id: 'Dim_A', to: 'Quy trình' }] });
    assert.ok(!r.isError, r.content[0].text);
    assert.equal(JSON.parse(fs.readFileSync(f, 'utf8')).sheets[0].data.links.Dim_A, 'Quy trình');
    assert.ok(!(await c.call('spc_validate', { path: f })).isError);
    assert.ok((await c.call('spc_link', { path: f, links: [{ tab: 'CSDL', id: 'Khong_co', to: 'Quy trình' }] })).isError);
    const ex = await c.call('spc_export', { path: f, format: 'html', out_dir: dir });
    assert.ok(!ex.isError, ex.content[0].text);
    assert.equal(tabsIn(path.join(dir, 'lke.html'))[0].links.Dim_A[0].to, 'Quy trình');
  } finally { c.close(); fs.rmSync(dir, { recursive: true, force: true }); }
});

async function project(run) {   // a folder and a client of its own; say() gives the text and stops on an error, no() expects one
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'spc-all-')), f = path.join(dir, 'p.spcproj.json'), c = client();
  const say = async (name, args) => { const r = await c.call(name, { path: f, ...args }); assert.ok(!r.isError, name + ': ' + r.content[0].text); return r.content[0].text; }, no = async (name, args) => { const before = fs.readFileSync(f, 'utf8'), r = await c.call(name, { path: f, ...args }); assert.ok(r.isError, name + ' should be refused: ' + r.content[0].text); assert.equal(fs.readFileSync(f, 'utf8'), before, 'a refused call leaves the file alone'); return r.content[0].text; };
  try { await run({ dir, f, c, say, no, read: () => JSON.parse(fs.readFileSync(f, 'utf8')) }); } finally { c.close(); fs.rmSync(dir, { recursive: true, force: true }); }
}

test('MCP makes every kind of tab, blank and from the gallery, and exports them together', () => project(async ({ dir, say, no, read }) => {
  const types = ['flow', 'erd', 'free', 'architecture', 'workflow', 'sequence', 'dataflow', 'lifecycle', 'class', 'tree', 'timeline', 'waterfall'];
  await say('spc_project_create', { name: 'Đủ loại', sheets: types.filter((k) => k !== 'flow' && k !== 'erd').map((kind) => ({ kind, title: 'Tab ' + kind })) });
  assert.match(await say('spc_gallery', { query: 'phê duyệt đề nghị' }), /flow:duyet-chi/); await say('spc_tab', { op: 'add', gallery: 'flow:duyet-chi', title: 'Duyệt chi' }); await say('spc_tab', { op: 'add', gallery: 'erd:ban-hang', title: 'CSDL' }); await no('spc_tab', { op: 'add', gallery: 'khong:co' });
  await say('spc_validate', {}); await say('spc_free_add', { tab: 'Tab free', shapes: [{ type: 'embed', src: 'Duyệt chi' }] }); await no('spc_free_add', { tab: 'Tab free', shapes: [{ type: 'embed', src: 'Không có' }] });
  assert.match(await say('spc_export', { format: 'html', out_dir: dir }), /12 tab/); const tabs = tabsIn(path.join(dir, 'du-loai.html')); assert.equal(tabs.length, 12); assert.match(tabs.find((t) => t.title === 'Tab free').html, /data-live="Duyệt chi"/);
  await say('spc_export', { format: 'xlsx', out_dir: dir }); await say('spc_export', { format: 'sql', out_dir: dir, dialect: 'postgres' }); assert.match(fs.readFileSync(path.join(dir, 'du-loai.sql'), 'utf8'), /CREATE TABLE/i); assert.equal(fs.readFileSync(path.join(dir, 'du-loai.xlsx')).subarray(0, 2).toString(), 'PK');
  for (const t of types) await say('spc_guide', { topic: t }); assert.equal(read().sheets.length, 12);
}));

test('MCP reads Mermaid, a table of steps, SQL and an outline', () => project(async ({ say, no, read }) => {
  await say('spc_project_create', {}); await say('spc_from_text', { format: 'mermaid', title: 'Trạng thái', text: 'stateDiagram-v2\n[*] --> A\nA --> B: đi' });
  await say('spc_from_text', { format: 'table', title: 'Mua hàng', text: 'STT\tCông việc\tBộ phận\tBước tiếp theo\n1\tLập đề nghị\tKho\t2\n2\tDuyệt\tGiám đốc\t3\n3\tĐặt hàng\tMua hàng\t' });
  await say('spc_from_text', { format: 'sql', title: 'DB', text: 'create table khach(id int primary key); create table don(id int primary key, khach_id int references khach(id));' }); await say('spc_from_text', { format: 'outline', title: 'Tổ chức', text: 'Giám đốc\n  Kế toán\n  Kho' });
  const j = read(), by = (t) => j.sheets.find((s) => s.title === t).data; assert.deepEqual(by('Mua hàng').lanes.map((l) => l.label), ['Kho', 'Giám đốc', 'Mua hàng']); assert.equal(by('DB').relationships.length, 1); assert.equal(by('Tổ chức').nodes.length, 3); assert.equal(by('Trạng thái').pages[0].edges.length, 2);
  await no('spc_from_text', { format: 'mermaid', text: 'xin chào' }); await no('spc_from_text', { format: 'sql', text: 'xin chào' });
}));

test('MCP edits and removes single objects, with everything that names them', () => project(async ({ say, no, read }) => {
  await say('spc_project_create', { sheets: [{ kind: 'flow', title: 'A' }, { kind: 'erd', title: 'B' }, { kind: 'free', title: 'C' }, { kind: 'tree', title: 'D' }] }); const d = (i) => read().sheets[i].data;
  await say('spc_flow_add_steps', { tab: 'A', chain: true, steps: [{ lane: 'Kế toán thu', label: '1. Một', shape: 'terminator' }, { lane: 'Kế toán thuế', label: '2. Hai' }, { lane: 'Kế toán thu', label: '3. Ba', shape: 'terminator' }] });
  assert.deepEqual(d(0).lanes.map((l) => l.id), ['ke_toan_thu', 'ke_toan_thue'], 'names that differ by an accent get lanes of their own, the placeholder goes'); await say('spc_edit', { tab: 'A', items: [{ id: 's2', remove: true }, { id: 's1', set: { description: 'Ghi sổ' } }] }); assert.equal(d(0).edges.length, 0); assert.equal(d(0).steps[0].description, 'Ghi sổ');
  await say('spc_flow_add_steps', { tab: 'A', steps: [{ lane: 'Kế toán thu', label: '4. Bốn' }] }); assert.equal(new Set(d(0).steps.map((s) => s.id)).size, 3); await no('spc_edit', { tab: 'A', items: [{ id: 's1', set: { lane: 'khong-co' } }] }); await no('spc_edit', { tab: 'A', items: [{ id: 's99', remove: true }] });
  await say('spc_flow_connect', { tab: 'A', edges: [{ from: 's1', to: 's3' }] }); assert.match(await say('spc_flow_connect', { tab: 'A', edges: [{ from: 's1', to: 's3', label: 'Có' }] }), /cập nhật 1/); assert.equal(d(0).edges[0].label, 'Có');
  await say('spc_erd_add_tables', { tab: 'B', tables: [{ id: 'K', columns: [{ name: 'id', key: 'pk' }] }, { id: 'D', columns: [{ name: 'id', key: 'pk' }, { name: 'k', references: 'K.id' }] }] }); await say('spc_edit', { tab: 'B', items: [{ id: 'K.id', set: { name: 'ma' } }] }); assert.equal(d(1).entities[1].attributes[1].references, 'K.ma');
  await say('spc_edit', { tab: 'B', items: [{ id: 'K', remove: true }] }); assert.equal(d(1).relationships.length, 0); assert.equal(d(1).entities[0].attributes[1].references, undefined);
  await say('spc_free_add', { tab: 'C', shapes: [{ key: 'a', type: 'round', text: 'Đầu' }, { key: 'b', type: 'diamond', text: 'Hỏi' }], edges: [{ from: 'a', to: 'b' }] }); const [a, b] = d(2).pages[0].shapes; assert.equal(a.type, 'rounded'); assert.ok(b.y >= a.y + a.h, 'placed along the arrow'); await no('spc_free_add', { tab: 'C', shapes: [{ type: 'banana' }] }); await no('spc_free_add', { tab: 'C', edges: [{ from: 'Đầu', to: 'zz' }] });
  await say('spc_edit', { tab: 'C', items: [{ id: 'Hỏi', remove: true }] }); assert.equal(d(2).pages[0].edges.length, 0); await say('spc_link', { links: [{ tab: 'C', id: 'Đầu', to: 'A' }] }); assert.equal(d(2).pages[0].shapes[0].link, 'A'); assert.equal(d(2).shapes, undefined);
  for (const p of ['/steps/abc', '/steps/99', '/meta/tittle']) await no('spc_sheet_patch', { tab: 'A', ops: [{ op: p === '/meta/tittle' ? 'replace' : 'remove', path: p, value: 1 }] }); await say('spc_sheet_patch', { tab: 'A', ops: [{ op: 'replace', path: '/steps/s3/label', value: '3. Xong' }] }); assert.equal(d(0).steps.find((s) => s.id === 's3').label, '3. Xong');
}));

test('MCP keeps links right when tabs change, finds and replaces, and handles comments', () => project(async ({ say, no, read }) => {
  await say('spc_project_create', { sheets: [{ gallery: 'flow:mua-hang', title: 'Mua hàng' }, { kind: 'free', title: 'Vẽ' }, { kind: 'tree', title: 'Cây' }] }); const id = read().sheets[0].data.steps[0].id, node = read().sheets[2].data.nodes[0].id;
  await say('spc_link', { links: [{ tab: 0, id, to: 'Vẽ' }, { tab: 0, id, url: 'https://example.com/a', add: true }, { tab: 2, id: node, to: 'Mua hàng', how: 'tab' }] }); await no('spc_link', { links: [{ tab: 0, id, url: 'javascript:alert(1)' }] });
  await say('spc_tab', { op: 'rename', tab: 'Vẽ', title: 'Bản vẽ' }); assert.equal(read().sheets[0].data.links[id][0], 'Bản vẽ'); await no('spc_tab', { op: 'rename', tab: 'Cây', title: 'mua hàng' }); assert.match(await say('spc_tab', { op: 'delete', tab: 'Bản vẽ' }), /Còn liên kết trỏ tới tab này ở: Mua hàng/);
  assert.match(await say('spc_find', { query: 'dat hang' }), /chỗ có/); assert.match(await say('spc_find', { query: 'Kho', replace: 'Kho chính' }), /Đã thay/); await say('spc_note', { op: 'add', tab: 0, at: id, text: 'Xem lại' }); assert.match(await say('spc_note', {}), /Xem lại/); assert.match(await say('spc_project_info', {}), /1 nhận xét chưa xử lý/); await say('spc_note', { op: 'done', tab: 0, id: 'g1' }); assert.ok(read().sheets[0].data.notes[0].done);
}));

test('MCP calls sent together do not lose each other', () => project(async ({ c, f, say, read }) => {
  await say('spc_project_create', { sheets: [{ kind: 'flow', title: 'A' }, { kind: 'free', title: 'B' }] });
  await Promise.all([...Array(5).keys()].map((i) => c.call('spc_flow_add_steps', { path: f, tab: 0, steps: [{ lane: 'X', label: 'Bước ' + i }] })).concat(c.call('spc_free_add', { path: f, tab: 1, shapes: [{ type: 'rect', text: 'h' }] })));
  assert.equal(read().sheets[0].data.steps.length, 5); assert.equal(read().sheets[1].data.pages[0].shapes.length, 1);
}));

test('MCP refuses arguments of the wrong kind before anything is lost, and says what is right', () => project(async ({ say, no, read }) => {
  await say('spc_project_create', { sheets: [{ gallery: 'flow:mua-hang', title: 'A' }] }); const n = read().sheets[0].data.steps.length, whole = read().sheets[0].data;
  assert.match(await no('spc_sheet_set', { tab: 'A', data: { ...whole, steps: null } }), /"steps" phải là danh sách/); assert.equal(read().sheets[0].data.steps.length, n);
  assert.match(await no('spc_sheet_patch', { ops: [{ op: 'explode', path: '/steps/0/label', value: 'x' }] }), /add, replace, remove/); await no('spc_sheet_patch', { ops: [{ op: 'replace', path: '/steps/0/label', value: null }] }); await no('spc_sheet_patch', { ops: [{ op: 'add', path: '/steps/-', value: 'x' }] }); await no('spc_sheet_patch', { ops: [{ op: 'remove', path: '/steps' }, { op: 'add', path: '/steps', value: 'x' }] });
  assert.match(await no('spc_edit', { items: 'abc' }), /items phải là danh sách/); assert.match(await no('spc_edit', { items: null }), /items phải là/); assert.match(await no('spc_edit', {}), /items/); assert.match(await no('spc_edit', { items: [], tabb: 1 }), /Không có tham số tabb/); await no('spc_tab', { op: 'rename', tab: 'A', title: 123 }); await no('spc_note', { op: 'bogus' }); assert.match(await no('spc_note', { op: 'add', id: 's1', text: 'x' }), /đặt ở at/);
  await say('spc_from_text', { format: 'sql', title: 'B', text: 'create table don_hang(id int primary key);' }); assert.equal(read().sheets[1].data.entities[0].id, 'don_hang');
}));

test('a picture of a drawing page shows the diagrams inside its blocks', { skip: !chromePath() && 'needs Chrome' }, () => project(async ({ dir, say }) => {
  await say('spc_project_create', { name: 'Khối', sheets: [{ kind: 'free', title: 'Vẽ' }, { gallery: 'flow:mua-hang', title: 'Mua' }] }); const size = async () => { const out = path.join(dir, 'x'); await say('spc_export', { format: 'png', tabs: ['Vẽ'], out_dir: out }); const n = fs.readdirSync(out).filter((q) => q.endsWith('.png')).map((q) => fs.statSync(path.join(out, q)).size)[0]; fs.rmSync(out, { recursive: true }); return n; };
  await say('spc_free_add', { tab: 'Vẽ', shapes: [{ type: 'embed', src: 'Mua', w: 600, h: 420 }] }); const full = await size(); const pdf = path.join(dir, 'pdf'); await say('spc_export', { format: 'pdf', tabs: ['Vẽ'], out_dir: pdf });
  const text = fs.readFileSync(path.join(pdf, fs.readdirSync(pdf).find((q) => q.endsWith('.pdf'))), 'latin1'), photos = [...text.matchAll(/<<[^<>]*\/Subtype\s*\/Image[^<>]*>>/g)].map((m) => Number(/\/Length (\d+)/.exec(m[0])?.[1]));
  assert.ok(photos.every((n) => n < 5000), 'the block is drawn with lines, not as a photo: ' + photos);   // Chrome itself keeps faint layers as tiny images
  await say('spc_edit', { tab: 'Vẽ', items: [{ id: 'n1', set: { src: 'Vẽ' } }] }); const empty = await size();   // a page showing itself stays a card
  assert.ok(full > empty * 2, `${full} against ${empty}`);
}));

test('MCP picks a chart for a question, draws it from a table and says what to improve', () => project(async ({ c, say, no, read }) => {
  const months = [['', 'Doanh thu'], ['T1', 820.5], ['T2', 1.234], ['T3', 905], ['T4', 980]];
  const help = async (a) => (await c.call('spc_chart_help', a)).content[0].text;
  assert.match(await help({ goal: 'Khách hàng nào nợ nhiều nhất' }), /1\. bar /); assert.match(await help({ rows: months }), /1\. line /); assert.match(await help({ goal: 'từ doanh thu đến lợi nhuận' }), /1\. waterfall /);
  assert.match(await help({ type: 'sankey' }), /không có dòng tiêu đề, các cột: Từ \| Đến \| Số/); assert.match(await help({}), /Tiêu đề nói kết luận/);
  await say('spc_project_create', { sheets: [{ kind: 'flow', title: 'Quy trình' }] });
  const t = await say('spc_chart', { charts: [{ rows: months, title: 'Doanh thu', unit: 'Triệu đồng' }, { type: 'pie', title: 'Cơ cấu', rows: [['Mục', 'Tỷ lệ'], ['A', '50%'], ['B', '30%']], note: 'Nguồn: thử' }, { type: 'kpi', rows: [['Doanh thu', 980, 905, 1000, '']] }] });
  assert.match(t, /Đường \(tự chọn\)/); assert.match(t, /mới là tên chỉ tiêu/); assert.match(t, /cộng lại là 80%/); assert.match(t, /Chưa ghi nguồn/);
  let s = read().sheets; assert.deepEqual(s.map((q) => q.kind), ['flow', 'free']); const [a, b, k] = s[1].data.pages[0].shapes;
  assert.deepEqual(a.data.rows.map((r) => r[1]), ['Doanh thu', '820,5', '1,2340', '905', '980'], 'a decimal must not turn into a thousand'); assert.ok(b.x >= a.x + a.w && k.y >= a.y + a.h, 'charts must not overlap');
  assert.match(await say('spc_validate', { tab: 1 }), /cộng lại là 80%/);
  const u = await say('spc_chart', { tab: 1, charts: [{ id: a.id, title: 'Doanh thu tháng 4 đạt 980 triệu đồng', note: 'Nguồn: sổ kế toán' }] }); assert.match(u, /Đã cập nhật/); assert.doesNotMatch(u, /Sai|Cần xem|Gợi ý/);
  s = read().sheets[1].data.pages[0].shapes; assert.equal(s.length, 3); assert.equal(s[0].opts.unit, 'Triệu đồng'); assert.equal(s[0].data.rows.length, 5);
  await no('spc_chart', { tab: 0, charts: [{ rows: months }] }); await no('spc_chart', { tab: 1, charts: [{ type: 'bar', rows: months, options: { mau: 1 } }] }); await no('spc_chart', { tab: 1, charts: [{ type: 'bar', rows: [['', 'x'], ['A', 'chữ']] }] }); await no('spc_chart', { tab: 1, charts: [{ id: 'zz', title: 'x' }] }); await no('spc_chart', { tab: 1, charts: [{ title: 'thiếu số' }] });
}));

test('every chart type has guidance, and its sample is drawn by spc_chart', () => project(async ({ say, read }) => {
  const { CHART } = await import('../tools/swimlane-editor/core/charts.mjs'), { CHART_USE, chartHelp } = await import('../tools/swimlane-editor/core/chart-guide.mjs');
  assert.deepEqual(Object.keys(CHART_USE).sort(), Object.keys(CHART).sort()); for (const id in CHART) assert.ok(!/undefined/.test(chartHelp(id)), id);
  await say('spc_project_create', { sheets: [{ kind: 'free', title: 'Trang' }] }); const t = await say('spc_chart', { columns: 4, charts: Object.values(CHART).map((k) => ({ type: k.id, title: k.title, rows: k.sample.rows, unit: 'x', note: 'y' })) });
  assert.doesNotMatch(t, /Sai:/); assert.equal((t.match(/số liệu mẫu/g) || []).length, Object.keys(CHART).length); assert.equal(read().sheets[0].data.pages[0].shapes.length, Object.keys(CHART).length);
}));

test('MCP offers ready-made requests', async () => {
  const c = client(); try {
    assert.ok((await c.rpc('initialize', {})).result.capabilities.prompts); const l = (await c.rpc('prompts/list', {})).result.prompts; assert.ok(l.length >= 5 && l.every((p) => /^[a-z_]+$/.test(p.name) && p.description));
    const g = await c.rpc('prompts/get', { name: 'bieu_do', arguments: { so_lieu: 'A 1, B 2' } }); assert.match(g.result.messages[0].content.text, /A 1, B 2[\s\S]*spc_chart/); assert.match((await c.rpc('prompts/get', { name: 'bieu_do' })).error.message, /so_lieu/); assert.ok((await c.rpc('prompts/get', { name: 'khong' })).error);
  } finally { c.close(); }
});

test('MCP learns from a new book: rules change the choice and the comments, repeats and contradictions are told', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'spc-kb-')), c = client({ SPC_FLOWCHART_LIBRARY: path.join(dir, 'library.json') }), file = path.join(dir, 'knowledge.json');
  const run = async (name, a) => { const r = await c.call(name, a); return (r.isError ? 'LỖI ' : '') + r.content[0].text; }, first = async () => /1\. (\w+) /.exec(await run('spc_chart_help', { goal: 'Cơ cấu chi phí' }))[1];
  try {
    assert.match(await run('spc_knowledge', {}), /swd1 \|[\s\S]*swd2 \|[\s\S]*swd3 \|/); assert.equal(await first(), 'segment');
    const book = { title: 'Sách thử', author: 'Tác giả' }, rules = [{ text: 'Cơ cấu có nhiều cấp nên dùng ô vuông tỷ trọng.', ref: 'ch. 2', prefer: { when: ['cơ cấu'], charts: ['treemap'] } }, { text: 'Đường chỉ nên có hai chuỗi khi người xem bận.', limit: { charts: ['line'], what: 'series', max: 2 } }, { text: 'Biểu đồ nào cũng có tiêu đề.' }];
    assert.match(await run('spc_knowledge_add', { book, rules, preview: true }), /chưa ghi[\s\S]*2 quy tắc mới[\s\S]*trùng[\s\S]*Trái với/); assert.ok(!fs.existsSync(file)); assert.equal(await first(), 'segment');
    await run('spc_knowledge_add', { book, rules }); assert.equal(await first(), 'treemap'); assert.match(await run('spc_chart_help', { goal: 'Cơ cấu chi phí' }), /Sách thử, ch\. 2/);
    assert.match(await run('spc_knowledge_add', { book, rules }), /0 quy tắc mới/); assert.match(await run('spc_knowledge', { query: 'hai chuoi' }), /b-sach-thu\.2 /);
    await run('spc_knowledge', { op: 'off', id: 'b-sach-thu' }); assert.equal(await first(), 'segment'); await run('spc_knowledge', { op: 'on', id: 'b-sach-thu' }); assert.equal(await first(), 'treemap');
    for (const bad of [{ text: 'ngắn' }, { text: 'x'.repeat(401) }, { text: 'Loại biểu đồ không có thật.', prefer: { when: ['abc'], charts: ['khong-co'] } }]) assert.match(await run('spc_knowledge_add', { book, rules: [bad] }), /^LỖI/);
    assert.match(await run('spc_knowledge', { op: 'remove', id: 'swd1' }), /^LỖI/); await run('spc_knowledge', { op: 'remove', id: 'b-sach-thu' }); assert.equal(await first(), 'segment');
    fs.writeFileSync(file, '{hỏng'); assert.match(await run('spc_knowledge_add', { book, rules }), /^LỖI/); assert.equal(fs.readFileSync(file, 'utf8'), '{hỏng', 'a damaged store is never written over');
  } finally { c.close(); fs.rmSync(dir, { recursive: true, force: true }); }
});

test('the built-in knowledge is sound: usable rules, unique ids, short own words', async () => {
  const { BUILTIN, kbRule } = await import('../tools/swimlane-editor/core/knowledge.mjs'); assert.equal(new Set(BUILTIN.rules.map((r) => r.id)).size, BUILTIN.rules.length);
  for (const r of BUILTIN.rules) { assert.ok(BUILTIN.books.some((b) => b.id === r.book), r.id); kbRule(r); } for (const b of BUILTIN.books) assert.ok(BUILTIN.rules.filter((r) => r.book === b.id).length >= 5, b.id);
});
