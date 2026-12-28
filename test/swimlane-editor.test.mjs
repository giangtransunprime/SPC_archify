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

test('every pane has one slot in the page and the build fills all of them', () => {
  const slots = [...source.matchAll(/\/\*__([A-Z_]+)__\*\//g)].map((m) => m[1]);
  assert.equal(new Set(slots).size, slots.length, 'no slot twice');
  for (const slot of ['KINDS_PANE', 'FLOW_PANE', 'ERD_PANE', 'CANVAS_PANE', 'DIAGRAM_PANE', 'PROJECT_PANE', 'LINKS_PANE', 'EXPORT_PANE', 'LIBRARY_PANE', 'GALLERY_PANE', 'HOME_PANE', 'ARCHIFY_BUNDLE']) assert.ok(slots.includes(slot), slot);
  for (const slot of slots) assert.ok(!built.includes(`/*__${slot}__*/`), `${slot} is filled`);
  assert.doesNotMatch(built, /__VERSION__|__MODELS__/);
});

test('erd pane keeps its seed and archify-compatible export rules', () => {
  assert.match(source, /<script id="seedErd" type="application\/json">__SEED_ERD__<\/script>/);
  assert.doesNotMatch(built, /__SEED_ERD__/);
  // the pane lives inside the main script so "Lưu file làm việc" (which re-serialises the page) keeps it
  assert.match(built, /function erdOut\(\)/);
  const seed = JSON.parse(/<script id="seedErd" type="application\/json">([\s\S]*?)<\/script>/.exec(built)[1]);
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
  assert.match(app('main.swift'), /spcOpenEntries/);
  assert.match(app('build.sh'), /arm64-apple-macos/);
  // the editor exposes the hooks the shell calls
  for (const hook of ['spcOpenJson', 'spcSave', 'spcSaveAs', 'spcOpenFiles']) assert.match(built, new RegExp(`Object\\.assign\\(window, \\{[^}]*\\b${hook}\\b`), hook);
  assert.match(built, /messageHandlers\?\.spcPrint/);
  const skill = fs.readFileSync(new URL('skill/spc_flowchart2/SKILL.md', dir), 'utf8');
  assert.match(skill, /^---\nname: spc_flowchart2\ndescription: .+\n---/);
  assert.doesNotMatch(skill, /—/, 'no long dash in Vietnamese text');
});

test('editor has a start screen, a gallery of diagrams and a free drawing page with a shape palette', async () => {
  for (const name of ['function addShape(', 'function addLine(', 'function freePaste(', 'function openGallery(', 'function galCreate(', 'function showHome(']) assert.ok(built.includes(name), name);
  for (const id of ['id="freeStage"', 'id="freePal"', 'id="start"']) assert.ok(source.includes(id), id);
  const { SHAPE, ENDS } = await import(new URL('core/index.mjs', dir));
  for (const kind of ['rect', 'rounded', 'ellipse', 'diamond', 'parallelogram', 'hexagon', 'cylinder', 'cloud', 'document', 'actor', 'terminator']) assert.ok(SHAPE[kind] && !SHAPE[kind].hide, kind);
  assert.ok(Object.values(SHAPE).filter((k) => !k.hide).length >= 100, 'at least 100 shapes in the palette');
  for (const end of ['none', 'arrow', 'open', 'tri', 'dia', 'diaf', 'one', 'many']) assert.ok(ENDS[end] !== undefined || JSON.stringify(ENDS).includes(`"${end}"`), end);
  assert.match(built, /'spc-freeform'/);
});

test('free canvas groups, turns and pages its shapes, takes pictures and reads draw.io files', () => {
  for (const name of ['function groupSel(', 'function ungroupSel(', 'function switchPage(', 'function addPage(', 'function addImageFile(']) assert.ok(built.includes(name), name);
  assert.match(source, /id="bFImg"/);
  assert.match(source, /accept="[^"]*\.drawio/);
  const swift = fs.readFileSync(new URL('mac-app/main.swift', dir), 'utf8');
  assert.match(swift, /static let readable: \[UTType\] = .*"drawio"/);
  const plist = fs.readFileSync(new URL('mac-app/Info.plist', dir), 'utf8');
  assert.match(plist, /<string>drawio<\/string>/);
});

test('linked diagrams open in a window, as blocks on a drawing page and on one overview page', () => {
  for (const name of ['function jumpTo(', 'function goBack(', 'function linkField(', 'function insertEmbeds(', 'function overviewPage(', 'function openAddress(']) assert.ok(built.includes(name), name);
  for (const id of ['id="bFTab"', 'id="pOver"', 'id="backPill"']) assert.ok(source.includes(id), id);
  // an address that leaves the project goes through the app shell, which opens documents and only shows anything else in Finder
  const swift = fs.readFileSync(new URL('mac-app/main.swift', dir), 'utf8');
  assert.match(swift, /case "url":/);
  assert.match(swift, /activateFileViewerSelecting\(\[file\]\)/);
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
  const top = tree.nodes.find((n) => !n.parent), branch = tree.nodes.find((n) => n.parent === top.id && tree.nodes.some((k) => k.parent === n.id)), kid = tree.nodes.find((n) => n.parent === branch.id);
  const hidden = (svg, id) => new RegExp(`<g[^>]*data-node-id="${id}"[^>]*data-tree-hidden`).test(svg), fold = async (shut) => (await browser.buildDiagramPage('tree', { ...tree, nodes: tree.nodes.map((n) => ({ ...n, collapsed: shut && n.id === branch.id })) })).svg;
  const closed = await fold(true), open = await fold(false); assert.equal(hidden(closed, kid.id), true); assert.equal(hidden(closed, branch.id), false); assert.equal(hidden(open, kid.id), false);
});
