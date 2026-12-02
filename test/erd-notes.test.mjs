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

test('erd column style draws muted and manual rows and adds a legend entry for manual', () => {
  const { svg, report } = renderErd(example());
  assert.match(svg, /data-er-row="2" class="er-row-muted"/);
  assert.match(svg, /class="t-primary er-name-manual"[^>]*>seller_sku</);
  assert.match(svg, /class="er-manual-glyph"/);
  assert.match(svg, /data-legend-semantic-kind="manual"/);
  assert.equal(report.entities[0].rows[2].style, 'muted');
  const plain = example();
  for (const a of plain.entities[0].attributes) delete a.style;
  assert.doesNotMatch(renderErd(plain).svg, /er-row-muted|er-name-manual|er-manual-glyph|semantic-kind="manual"/);
});

test('erd sublabel bold marks become tspans and are stripped from the tooltip and data attribute', () => {
  const { svg } = renderErd(example());
  assert.match(svg, /<tspan font-weight="700">product export<\/tspan>/);
  assert.match(svg, /data-node-sublabel="Source: product export, sheet Full SP\./);
  assert.doesNotMatch(svg, /\*\*/);
});

test('erd column details become a hidden card shown by a CSS rule on hover or focus', () => {
  const { svg, report } = renderErd(example());
  assert.match(svg, /<g id="er-card-dim_product-1" class="er-card"/);
  assert.match(svg, /svg\[data-erd-ui="cards"\]:has\(\[data-er-card="dim_product-1"\]:is\(:hover, :focus-visible\)\) #er-card-dim_product-1 \{ display: block; \}/);
  assert.match(svg, /data-er-card="dim_product-1" tabindex="0" role="group" aria-label="barcode: Barcode, equal to the warehouse SKU; Meaning: /);
  // the card replaces the native tooltip of that row, but another row keeps its own
  assert.doesNotMatch(svg, /<title>barcode:/);
  assert.match(svg, /<title>seller_sku: Typed by the seller/);
  assert.equal(report.entities[0].rows[1].details.length, 4);
});

test('erd detail card stays inside the canvas and a schema without details has no card', () => {
  const { svg } = renderErd(example());
  const [x, y] = svg.match(/id="er-card-dim_product-1" class="er-card" transform="translate\((-?\d+) (-?\d+)\)"/).slice(1).map(Number);
  assert.ok(x >= 4 && y >= 4);
  const plain = example();
  for (const entity of plain.entities) for (const a of entity.attributes) delete a.details;
  assert.doesNotMatch(renderErd(plain).svg, /er-card|data-er-card/);
});
