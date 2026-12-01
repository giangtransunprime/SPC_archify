import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { renderErd } from '../archify/renderers/erd/render-erd-core.mjs';

const example = () => JSON.parse(fs.readFileSync(new URL('../archify/examples/sales-notes.erd.json', import.meta.url), 'utf8'));

test('erd sublabel is drawn under the header and makes the table taller by its lines', () => {
  const withNote = renderErd(example());
  const bare = example();
  for (const entity of bare.entities) delete entity.sublabel;
  const without = renderErd(bare);
  assert.match(withNote.svg, /class="er-sublabel"/);
  assert.doesNotMatch(without.svg, /er-sublabel/);
  const [a, b] = [withNote.report.entities[0], without.report.entities[0]];
  assert.ok(a.height > b.height);
  assert.equal(a.rows[0].y - b.rows[0].y, a.height - b.height);
});

test('erd attribute description is a tooltip and a report field, never drawn on the row', () => {
  const { svg, report } = renderErd(example());
  assert.match(svg, /data-er-row="0" data-er-description="Product ID in the source system">\s*<title>product_id: Product ID in the source system<\/title>/);
  assert.doesNotMatch(svg, /<text[^>]*>Product ID in the source system<\/text>/);
  assert.equal(report.entities[0].rows[0].description, 'Product ID in the source system');
  assert.equal('description' in report.entities[0].rows[2], false);
});

test('erd source note longer than three lines ends in an ellipsis', () => {
  const erd = example();
  erd.entities[0].sublabel = 'Source note that keeps going '.repeat(12);
  const lines = [...renderErd(erd).svg.matchAll(/class="er-sublabel"[^>]*>([^<]*)</g)].map((m) => m[1]).slice(0, 3);
  assert.equal(lines.length, 3);
  assert.ok(lines[2].endsWith('…'));
});

test('erd schema without notes keeps its output unchanged', () => {
  const erd = example();
  for (const entity of erd.entities) { delete entity.sublabel; for (const a of entity.attributes) delete a.description; }
  const { svg } = renderErd(erd);
  assert.doesNotMatch(svg, /er-sublabel|data-er-description/);
});
