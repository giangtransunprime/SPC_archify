import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

// canvas-pane.js is a browser script: pull out only the pure helpers drawioPage needs and run them in a sandbox
const src = fs.readFileSync(new URL('../tools/swimlane-editor/canvas-pane.js', import.meta.url), 'utf8');
const pick = (name) => { const m = src.match(new RegExp(`(?:const|function|let) ${name}\\b[\\s\\S]*?\\n(?=(?:const|function|let|async function) |\\n)`)); return m ? m[0] : ''; };
const names = ['ERD_HEAD', 'ERD_ROW', 'erdSubLines', 'erdTop', 'erdH', 'DRAWIO', 'PORTXY', 'xmlAttr', 'dashOf', 'REL_COLORS', 'relColor', 'cardOf', 'RCARD', 'fShape', 'drawioPage', 'erdEdge'];

function exportPage(pg) {
  const ctx = vm.createContext({ F: { layers: [{ id: 'L1', name: 'Lop 1' }], shapes: pg.shapes, edges: pg.edges }, fmeasure: (t) => String(t).length * 7, esc: (s) => s, fwrap: (t) => (String(t).length ? [String(t)] : []) });
  vm.runInContext(names.map(pick).join('\n') + '\nglobalThis.__d = drawioPage;', ctx);
  return ctx.__d(pg);
}

const erd = (id, x, text, attrs) => ({ id, ly: 'L1', type: 'erd', x, y: 0, w: 300, h: 160, text, sub: 'Nguon: x', fill: '#fff', stroke: '#7c3aed', attrs });

test('drawio export keeps every field of a database table and joins lines to the field cells', () => {
  const pg = {
    id: 'p1', name: 'T',
    shapes: [erd('s1', 0, 'Dim_A', [{ name: 'id', type: 'int', key: 'pk' }, { name: 'ten', type: 'text', key: '' }]), erd('s2', 500, 'Fact_B', [{ name: 'a_id', type: 'int', key: 'fk' }])],
    edges: [{ id: 'e1', ly: 'L1', a: { shape: 's1', port: 'r', row: 0 }, b: { shape: 's2', port: 'l', row: 0 }, kind: 'elbow', ca: '1', cb: 'N', color: '', sw: 1.6, dstyle: 'dash' }],
  };
  const xml = exportPage(pg);
  assert.match(xml, /id="s1_r0"[^>]*value="PK  id  :  int"/);
  assert.match(xml, /id="s1_r1"[^>]*value="ten  :  text"/);
  assert.match(xml, /id="s2_r0"/);
  assert.match(xml, /source="s1_r0"/);
  assert.match(xml, /target="s2_r0"/);
  assert.match(xml, /startArrow=ERone/);
  assert.match(xml, /endArrow=ERmany/);
  assert.match(xml, /dashed=1/);
  assert.ok(!/&(?!amp;|lt;|gt;|quot;|#)/.test(xml), 'attributes are escaped');
});
