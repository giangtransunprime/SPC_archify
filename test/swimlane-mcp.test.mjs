import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

const server = path.resolve('tools/swimlane-editor/mcp/server.mjs');

function client(env = {}) {
  const p = spawn('node', [server], { stdio: ['pipe', 'pipe', 'inherit'], env: { ...process.env, ...env } });
  let buf = ''; const waiters = {}; let n = 0;
  p.stdout.on('data', (d) => { buf += d; let i; while ((i = buf.indexOf('\n')) >= 0) { const m = JSON.parse(buf.slice(0, i)); buf = buf.slice(i + 1); waiters[m.id]?.(m); } });
  const rpc = (method, params) => new Promise((res) => { const id = ++n; waiters[id] = res; p.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n'); });
  const call = async (name, args) => (await rpc('tools/call', { name, arguments: args })).result;
  return { rpc, call, close: () => p.kill() };
}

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
    assert.ok(fs.readFileSync(path.join(dir, 'p.html'), 'utf8').includes('<iframe'));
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
    const html = fs.readFileSync(path.join(dir, 'lk.html'), 'utf8');
    assert.match(html, /spcGoto/);
    assert.match(html, new RegExp(`&quot;${id}&quot;:&quot;Hai&quot;|"${id}":"Hai"`));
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
    assert.match(fs.readFileSync(path.join(dir, 'lke.html'), 'utf8'), /spcGoto/);
  } finally { c.close(); fs.rmSync(dir, { recursive: true, force: true }); }
});
