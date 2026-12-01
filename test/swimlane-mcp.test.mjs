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
