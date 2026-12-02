import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { renderSwimlane } from '../archify/renderers/swimlane/swimlane-core.mjs';

const training = () => JSON.parse(fs.readFileSync(new URL('../archify/examples/training-process.swimlane.json', import.meta.url), 'utf8'));
const order = () => JSON.parse(fs.readFileSync(new URL('../archify/examples/order-fulfilment.swimlane.json', import.meta.url), 'utf8'));

test('extra columns draw titles, step cells and a span, and widen the canvas', () => {
  const plain = training();
  delete plain.layout.columns;
  for (const step of plain.steps) delete step.cells;
  const withColumns = renderSwimlane(training());
  const without = renderSwimlane(plain);
  assert.ok(withColumns.width > without.width);
  assert.match(withColumns.svg, /data-swimlane-column="time"[^>]*>Time</);
  assert.match(withColumns.svg, /data-swimlane-cell="s3" data-swimlane-column="time"/);
  assert.match(withColumns.svg, /data-swimlane-span="s2:s5" data-swimlane-column="form"/);
  const span = withColumns.report.cells.find((cell) => cell.span);
  const rows = withColumns.report.rows;
  assert.ok(span.y < rows.find((r) => r.row === 3).top && span.y + span.height > rows.find((r) => r.row === 4).top);
  assert.doesNotMatch(without.svg, /sl-cell|data-swimlane-column/);
  assert.equal('columns' in without.report, false);
});

test('a diagram without columns renders as before', () => {
  const { svg } = renderSwimlane(order());
  assert.doesNotMatch(svg, /sl-cell|sl-subprocess-bar|data-swimlane-column/);
});

test('terminator is an oval and subprocess carries a bar on each side', () => {
  const { svg, report } = renderSwimlane(training());
  const oval = report.steps.find((s) => s.id === 's1');
  assert.match(svg, new RegExp(`<rect x="${oval.x}" y="${oval.y}" width="${oval.width}" height="${oval.height}" rx="${oval.height / 2}"`));
  assert.equal((svg.match(/class="sl-subprocess-bar"/g) || []).length, 2);
});

test('column mistakes are reported, not drawn', () => {
  const unknown = training(); unknown.steps[0].cells = { nope: 'x' };
  assert.throws(() => renderSwimlane(unknown), /swimlane\/unknown-column|validation failed/i);
  const clash = training(); clash.steps.find((s) => s.id === 's3').cells.form = 'inside span';
  assert.throws(() => renderSwimlane(clash), /validation failed/i);
  const upward = training(); upward.layout.columns[1].spans = [{ from: 's5', to: 's2', text: 'x' }];
  assert.throws(() => renderSwimlane(upward), /validation failed/i);
  const overlap = training(); overlap.layout.columns[1].spans.push({ from: 's4', to: 's6', text: 'y' });
  assert.throws(() => renderSwimlane(overlap), /validation failed/i);
});

test('steps[].tables is listed as a DB line, kept as data and reported', () => {
  const diagram = training();
  diagram.steps.find((s) => s.id === 's6').tables = ['Dim_Plan', 'Fact_Plan', 'Dim_Plan'];
  const { svg, report } = renderSwimlane(diagram);
  assert.match(svg, /data-swimlane-tables="Dim_Plan Fact_Plan"/);
  assert.match(svg, />DB: Dim_Plan, Fact_Plan</);
  assert.equal(JSON.stringify(report.steps.find((s) => s.id === 's6').tables), JSON.stringify(['Dim_Plan', 'Fact_Plan']));
  assert.doesNotMatch(renderSwimlane(training()).svg, /DB: |data-swimlane-tables/);
});
