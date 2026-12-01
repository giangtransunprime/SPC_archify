import assert from 'node:assert/strict';
import test from 'node:test';
import { renderErd } from '../archify/renderers/erd/render-erd-core.mjs';

const attrs = (...a) => a;
const base = (anchor) => ({
  schema_version: 1, diagram_type: 'erd', meta: { title: 'Anchor' },
  layout: { mode: 'grid', ...(anchor ? { anchor } : {}) },
  entities: [
    { id: 'dim_a', label: 'dim_a', row: 0, col: 0, width: 260, attributes: attrs({ name: 'a_id', type: 'bigint', key: 'pk' }, { name: 'name', type: 'text' }, { name: 'code', type: 'text' }) },
    { id: 'dim_b', label: 'dim_b', row: 1, col: 0, width: 260, attributes: attrs({ name: 'b_id', type: 'bigint', key: 'pk' }, { name: 'name', type: 'text' }) },
    { id: 'fact', label: 'fact', row: 0, col: 1, width: 260, attributes: attrs({ name: 'x', type: 'int' }, { name: 'a_id', type: 'bigint', key: 'fk', references: 'dim_a.a_id' }, { name: 'y', type: 'int' }, { name: 'b_id', type: 'bigint', key: 'fk', references: 'dim_b.b_id' }, { name: 'qty', type: 'int' }) },
  ],
  relationships: [
    { from: 'fact', to: 'dim_a', fromCardinality: 'many', toCardinality: 'one' },
    { from: 'fact', to: 'dim_b', fromCardinality: 'many', toCardinality: 'one' },
  ],
});
const center = (report, id, name) => {
  const row = report.entities.find((e) => e.id === id).rows.find((r) => r.name === name);
  return row.y + row.height / 2;
};

test('layout.anchor column lands each line on the row of its foreign key and its referenced column', () => {
  const { report } = renderErd(base('column'));
  const [toA, toB] = report.relationships.map((r) => r.points);
  assert.equal(toA[0][1], center(report, 'fact', 'a_id'));
  assert.equal(toA.at(-1)[1], center(report, 'dim_a', 'a_id'));
  assert.equal(toB[0][1], center(report, 'fact', 'b_id'));
  assert.equal(toB.at(-1)[1], center(report, 'dim_b', 'b_id'));
});

test('without layout.anchor the lines stay on the edge ports they had before', () => {
  const plain = renderErd(base(null)).report.relationships.map((r) => JSON.stringify(r.points));
  const anchored = renderErd(base('column')).report.relationships.map((r) => JSON.stringify(r.points));
  assert.notDeepEqual(plain, anchored);
  assert.equal(JSON.stringify(renderErd(base(null)).report), JSON.stringify(renderErd(base(null)).report));
});

test('ends meeting one row are spread so their glyphs stay apart', () => {
  const erd = base('column');
  erd.entities.push({ id: 'dim_c', label: 'dim_c', row: 2, col: 0, width: 260, attributes: attrs({ name: 'c_id', type: 'bigint', key: 'pk' }) });
  erd.entities[2].attributes.push({ name: 'a_id2', type: 'bigint', key: 'fk', references: 'dim_a.a_id' });
  erd.relationships.push({ from: 'fact', to: 'dim_a', fromCardinality: 'many', toCardinality: 'one' });
  const { report } = renderErd(erd);
  const ends = report.relationships.filter((r) => r.to === 'dim_a').map((r) => r.points.at(-1)[1]);
  assert.equal(ends.length, 2);
  assert.ok(Math.abs(ends[0] - ends[1]) >= 7);
});
