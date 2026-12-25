import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const dir = new URL('../tools/swimlane-editor/', import.meta.url);
const built = fs.readFileSync(new URL('swimlane-editor.html', dir), 'utf8');
const source = fs.readFileSync(new URL('swimlane-editor.src.html', dir), 'utf8');

test('swimlane editor source keeps its seed and bundle slots', () => {
  assert.match(source, /<script id="seed" type="application\/json">__SEED__<\/script>/);
  assert.match(source, /\/\*__ARCHIFY_BUNDLE__\*\//);
});

test('built swimlane editor is one offline file whose scripts parse', () => {
  assert.doesNotMatch(built, /<script[^>]+src=/);
  assert.doesNotMatch(built, /__SEED__|__ARCHIFY_BUNDLE__/);
  const scripts = [...built.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
  assert.equal(scripts.length, 2);
  for (const script of scripts) assert.doesNotThrow(() => new vm.Script(script));
});

test('built swimlane editor bundles the shared renderer', () => {
  const [bundle] = [...built.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
  const sandbox = { URL, URLSearchParams, TextEncoder, TextDecoder, console };
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(`${bundle}\nglobalThis.ArchifyBrowser = ArchifyBrowser;`, sandbox);
  const diagram = JSON.parse(fs.readFileSync(new URL('../../archify/examples/order-fulfilment.swimlane.json', dir), 'utf8'));
  const { html, report } = sandbox.ArchifyBrowser.buildPage(diagram);
  assert.match(html, /^<!DOCTYPE html>/i);
  assert.equal(report.steps.length, diagram.steps.length);
  assert.equal(report.descriptions.length, diagram.steps.length);
});

test('erd pane keeps its slots, seed and archify-compatible export rules', () => {
  assert.match(source, /<script id="seedErd" type="application\/json" data-tab="flow">__SEED_ERD__<\/script>/);
  assert.match(source, /\/\*__ERD_PANE__\*\//);
  assert.doesNotMatch(built, /__SEED_ERD__|__ERD_PANE__/);
  // the pane lives inside the main script so "Lưu file làm việc" (which re-serialises the page) keeps it
  assert.match(built, /function erdOut\(\)/);
  const seed = JSON.parse(fs.readFileSync(new URL('erd-seed.json', dir), 'utf8'));
  assert.equal(seed.diagram_type, 'erd');
  const ids = new Set(seed.entities.map((t) => t.id));
  for (const t of seed.entities) for (const a of t.attributes) {
    if (a.references) assert.ok(ids.has(a.references.split('.')[0]), `${t.id}.${a.name} references a table in the seed`);
  }
});

test('built editor previews an erd with the shared archify renderer and reports row boxes', () => {
  const [bundle] = [...built.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
  const sandbox = { URL, URLSearchParams, TextEncoder, TextDecoder, console };
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(`${bundle}\nglobalThis.ArchifyBrowser = ArchifyBrowser;`, sandbox);
  const erd = {
    schema_version: 1, diagram_type: 'erd', meta: { title: 'Thử nghiệm' },
    entities: [
      { id: 'A', label: 'A', pos: [40, 40], width: 260, attributes: [{ name: 'id', type: 'bigint', key: 'pk' }, { name: 'b_id', type: 'bigint', key: 'fk', references: 'B.id' }] },
      { id: 'B', label: 'B', pos: [400, 40], width: 260, attributes: [{ name: 'id', type: 'bigint', key: 'pk' }] },
    ],
    relationships: [{ from: 'A', to: 'B', fromCardinality: 'many', toCardinality: 'one' }],
  };
  const { html, report } = sandbox.ArchifyBrowser.buildErdPage(erd);
  assert.match(html, /data-erd-ui/);
  assert.equal(JSON.stringify(report.entities.map((e) => [e.id, e.x, e.y])), JSON.stringify([['A', 40, 40], ['B', 400, 40]]));
  assert.equal(report.entities[0].rows.length, 2);
  assert.equal(report.entities[0].rows[1].y, 40 + report.entities[0].headerHeight + report.entities[0].rows[0].height);
  assert.equal(report.relationships.length, 1);
});

test('grid export keeps domain tags: archify draws one band per tag for row/col placement', () => {
  assert.match(built, /function erdExportGrid\(\)/);
  const [bundle] = [...built.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
  const sandbox = { URL, URLSearchParams, TextEncoder, TextDecoder, console };
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(`${bundle}\nglobalThis.ArchifyBrowser = ArchifyBrowser;`, sandbox);
  const attrs = [{ name: 'id', type: 'bigint', key: 'pk' }];
  const erd = {
    schema_version: 1, diagram_type: 'erd', meta: { title: 'Lưới' }, layout: { mode: 'grid' },
    entities: [
      { id: 'D1', label: 'D1', tag: 'DIM', row: 0, col: 0, attributes: attrs },
      { id: 'D2', label: 'D2', tag: 'DIM', row: 1, col: 0, attributes: attrs },
      { id: 'F1', label: 'F1', tag: 'FACT', row: 0, col: 1, attributes: attrs },
    ],
    relationships: [{ from: 'F1', to: 'D1', fromCardinality: 'many', toCardinality: 'one' }],
  };
  const { html } = sandbox.ArchifyBrowser.buildErdPage(erd);
  assert.equal((html.match(/class="er-band-pill"/g) || []).length, 2);
});

test('editor links steps and tables both ways and builds one page with two diagrams', () => {
  for (const name of ['function tablesField(', 'function gotoTable(', 'function gotoStep(', 'function combinedPage(', 'function exportCombined(', 'function usedBy(']) {
    assert.ok(built.includes(name), name);
  }
  assert.match(source, /id="bCombo"/);
  assert.match(built, /<iframe id="f1"/);
  assert.match(built, /data-swimlane-tables|lk-on/);
});

test('table editor offers multi-select, copy and paste, align and a snap grid', () => {
  for (const name of ['function selectIds(', 'function erdCopy(', 'function erdPaste(', 'function erdAlign(', 'function gridMarkup(']) assert.ok(built.includes(name), name);
  for (const id of ['id="barAlign"', 'id="cSnap"', 'id="sSnap"']) assert.ok(source.includes(id), id);
  for (const kind of ['left', 'cx', 'right', 'top', 'cy', 'bottom', 'distH', 'distV']) assert.ok(source.includes(`data-al="${kind}"`), kind);
});

test('editor moves relationship ends and bends, draws group boxes, selects several steps and prints', () => {
  for (const name of ['function applyRelEnd(', 'function bentPoints(', 'function tagBoxes(', 'function copySteps(', 'function pasteSteps(', 'function moveGroup(', 'function selectSteps(']) assert.ok(built.includes(name), name);
  assert.match(source, /id="bPdf"/);
  assert.match(built, /\.print\(\)/);
  // a hand-set bend is shifted with the tables when the editor builds its archify file
  assert.match(built, /r\.via = r\.via\.map\(\(q\) => \[Math\.round\(q\[0\] \+ dx\)/);
});

test('desktop app shell, its build script and the spc_flowchart2 skill are in place', () => {
  const app = (name) => fs.readFileSync(new URL(`mac-app/${name}`, dir), 'utf8');
  assert.match(app('Info.plist'), /<key>CFBundleName<\/key><string>SPC Flowchart<\/string>/);
  assert.match(app('Info.plist'), /local\.sunprime\.spcflowchart/);
  assert.match(app('main.swift'), /spcPrint/);
  assert.match(app('main.swift'), /spcOpenJson/);
  assert.match(app('build.sh'), /arm64-apple-macos/);
  // the editor exposes the hooks the shell calls
  assert.match(built, /window\.spcOpenJson = openJsonText/);
  assert.match(built, /messageHandlers\?\.spcPrint/);
  const skill = fs.readFileSync(new URL('skill/spc_flowchart2/SKILL.md', dir), 'utf8');
  assert.match(skill, /^---\nname: spc_flowchart2\ndescription: .+\n---/);
  assert.doesNotMatch(skill, /—/, 'no long dash in Vietnamese text');
});

test('editor has a start screen and a free drawing page with a shape palette', () => {
  const pane = fs.readFileSync(new URL('canvas-pane.js', dir), 'utf8');
  for (const name of ['function addShape(', 'function addLine(', 'function freePaste(', 'function freeExportPng(', 'function freeLoad(', 'function startNew(', 'function buildStart(']) assert.ok(built.includes(name), name);
  for (const id of ['id="tFree"', 'id="freeStage"', 'id="freePal"', 'id="start"', 'id="seedFree"']) assert.ok(source.includes(id), id);
  assert.match(source, /\/\*__CANVAS_PANE__\*\//);
  assert.doesNotMatch(built, /__CANVAS_PANE__/);
  // the shape palette covers the basic draw.io set
  for (const kind of ['rect', 'rounded', 'ellipse', 'diamond', 'parallelogram', 'hexagon', 'cylinder', 'cloud', 'document', 'actor', 'terminator']) assert.ok(pane.includes(`['${kind}',`), kind);
  for (const kind of ['line', 'arrow', 'dashed', 'both', 'elbow']) assert.ok(pane.includes(`['${kind}',`), kind);
  assert.match(pane, /diagram_type: 'spc-freeform'/);
});

test('free canvas has the extended palette, rotation, groups, pages and draw.io files', () => {
  const pane = fs.readFileSync(new URL('canvas-pane.js', dir), 'utf8');
  for (const name of ['function groupSel(', 'function ungroupSel(', 'function switchPage(', 'function addPage(', 'function freeExportDrawio(', 'function freeImportDrawio(', 'function drawioInflate(', 'const bendHandle', 'const rotHandle']) assert.ok(built.includes(name), name);
  const kinds = [...pane.matchAll(/^\s*\['([a-z-]+)', '[^']+', \d+, \d+, '[gfaub]'\]/gm)].length + [...pane.matchAll(/\['([a-z-]+)', '[^']+', \d+, \d+, '[gfaub]'\]/g)].length;
  assert.ok(kinds >= 45, 'at least 45 shapes in the palette');
  assert.match(pane, /\['curve', 'Đường cong'/);
  assert.match(pane, /new DecompressionStream\('deflate-raw'\)/);
  assert.match(source, /accept="\.json,\.drawio,\.xml/);
  const swift = fs.readFileSync(new URL('mac-app/main.swift', dir), 'utf8');
  assert.match(swift, /filenameExtension: "drawio"/);
});

test('free canvas inserts pictures and styles text, and the app registers .drawio files', () => {
  for (const name of ['function addImageFile(', "case 'image':"]) assert.ok(built.includes(name), name);
  assert.match(source, /id="bFImg"/);
  assert.match(built, /addEventListener\('paste'/);
  assert.match(built, /fontStyle=/);
  const plist = fs.readFileSync(new URL('mac-app/Info.plist', dir), 'utf8');
  assert.match(plist, /<string>drawio<\/string>/);
});

test('built editor draws the other archify types exactly as their command-line renderers do', async () => {
  const [bundle] = [...built.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
  const sandbox = { URL, URLSearchParams, TextEncoder, TextDecoder, console };
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(`${bundle}\nglobalThis.ArchifyBrowser = ArchifyBrowser;`, sandbox);
  const browser = sandbox.ArchifyBrowser;
  const archify = fileURLToPath(new URL('../../archify/', dir));
  const examples = {
    architecture: 'web-app.architecture.json', workflow: 'holiday-planning.workflow.json', sequence: 'cache-miss-request.sequence.json',
    dataflow: 'product-analytics.dataflow.json', lifecycle: 'agent-run.lifecycle.json', class: 'payments.class.json',
    tree: 'payment-platform.tree.json', timeline: 'payment-incident.timeline.json', waterfall: 'checkout-request.waterfall.json',
  };
  assert.deepEqual([...browser.diagramTypes].sort(), Object.keys(examples).sort());
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'spc-editor-types-'));
  for (const [type, file] of Object.entries(examples)) {
    const input = path.join(archify, 'examples', file), target = path.join(out, `${type}.html`);
    const cli = spawnSync(process.execPath, [path.join(archify, 'renderers', type, `render-${type}.mjs`), input, target], { cwd: out, encoding: 'utf8' });
    assert.equal(cli.status, 0, `${type}: ${cli.stderr}`);
    const diagram = JSON.parse(fs.readFileSync(input, 'utf8'));
    const page = await browser.buildDiagramPage(type, diagram);
    assert.equal(page.html, fs.readFileSync(target, 'utf8'), `${type}: the editor preview differs from the command-line page`);
    assert.match(page.svg, /data-node-id="/, `${type}: nodes can be picked in the preview`);
    assert.ok(browser.schemas[type] && browser.schemas[type].properties, `${type}: the schema is bundled`);
  }
  // a broken diagram is refused with the renderer's own message, and the next render still works
  const tree = JSON.parse(fs.readFileSync(path.join(archify, 'examples', examples.tree), 'utf8'));
  await assert.rejects(browser.buildDiagramPage('tree', { ...tree, nodes: [...tree.nodes, { id: 'lost', label: 'Lost', parent: 'nobody' }] }), /nobody/);
  assert.match((await browser.buildDiagramPage('tree', tree)).svg, /<svg/);
});
