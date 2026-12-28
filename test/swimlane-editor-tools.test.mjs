// Finding and replacing, comments, printing on several sheets, pictures that carry their diagram, and Mermaid text.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as Core from '../tools/swimlane-editor/core/index.mjs';
import { galleryDoc } from '../tools/swimlane-editor/core/gallery.mjs';

test('find ignores accents only when the question has none, and replace keeps keys together', () => {
  assert.equal(Core.matchText('Kho hàng, hãng tàu', 'hang').length, 2);
  assert.equal(Core.matchText('Kho hàng, hãng tàu', 'hàng').length, 1);
  assert.equal(Core.matchText('Đơn đặt', 'don', { exact: true }).length, 0);
  assert.equal(Core.matchText('nhà kho', 'kh', { word: true }).length, 0);
  const d = { entities: [{ id: 'A', label: 'A', attributes: [{ name: 'ma_kh', key: 'pk' }] }, { id: 'B', label: 'B', attributes: [{ name: 'kh', key: 'fk', references: 'A.ma_kh' }] }], relationships: [] };
  assert.equal(Core.replaceText('erd', d, 'ma_kh', 'ma_khach'), 1);
  assert.equal(d.entities[1].attributes[0].references, 'A.ma_khach');
  const flow = galleryDoc('flow:mua-hang').data, ids = JSON.stringify(flow.steps.map((s) => s.id));
  assert.ok(Core.replaceText('flow', flow, 'kho', 'Kho chính') > 0); assert.equal(JSON.stringify(flow.steps.map((s) => s.id)), ids);
});

test('comments are cleaned, survive the drawing page and stay out of the marks when done', () => {
  assert.equal(Core.cleanNotes([{ text: '  ' }, null, 5]), undefined);
  const list = Core.cleanNotes([{ id: 'x"y', at: 'n1', text: 'Sửa', re: [{ text: 'Rồi' }, {}] }, { id: 'g1', text: 'Chung', done: 1 }]);
  assert.equal(new Set(list.map((n) => n.id)).size, 2); assert.equal(list[0].re.length, 1);
  const box = () => ({ x: 0, y: 0, width: 10, height: 10 }); assert.match(Core.noteMarks(list, box), /data-nt="n1"/); assert.equal(Core.noteMarks([{ ...list[0], done: true }], box), '');
  assert.deepEqual(Core.normFree({ ...Core.blankFree('T'), notes: list }).notes, list);
});

test('a long picture is cut between rows and repeats its heading', () => {
  const pg = { vb: '0 0 900 3000', w: 900, h: 3000, inner: '<g/>', font: 'x', geo: { head: [0, 40], rows: [200, 500, 800, 1100, 1500, 1900, 2300, 2700] } };
  const wins = Core.sheetsOf(pg, 190, 260, { fit: 'width' }); assert.ok(wins.length > 1);
  for (const q of wins.slice(1)) { assert.ok(pg.geo.rows.includes(q.y)); assert.deepEqual(q.head, [0, 40]); }
  assert.equal(wins.reduce((n, q) => n + q.h, 0), 3000);
  const out = Core.printHtml([{ title: 'A <b>', mark: 'NHÁP', pages: [pg] }, { title: 'B', pages: [pg] }], { pw: 210, ph: 297, margin: 10, fit: 'page', head: true, mark: null });
  assert.equal(out.count, 2); assert.equal(out.html.match(/NHÁP/g).length, 1); assert.ok(!out.html.includes('A <b>')); assert.match(out.html, /Trang 2 \/ 2/);
});

test('PNG and SVG files give back the diagram they carry', () => {
  const png = Uint8Array.from(Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64')), text = JSON.stringify({ a: 'Tiếng Việt & <b> "x"' });
  assert.equal(Core.unpackPng(png), ''); assert.equal(Core.unpackPng(Core.packPng(png, text)), text); assert.equal(Core.unpackPng(new Uint8Array(3)), '');
  const svg = Core.packSvg('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1"><g/></svg>', text); assert.equal(Core.unpackSvg(svg), text); assert.equal(Core.unpackSvg('<svg></svg>'), '');
});

test('a reduced copy keeps the keys and the columns others point to', () => {
  const src = galleryDoc('erd:ban-hang').data, d = Core.reduceErd({ ...src, notes: [{ id: 'a', text: 'x' }] }); assert.equal(d.notes, undefined);
  assert.equal(d.entities.length, src.entities.length); assert.ok(d.entities.every((t) => t.attributes.every((a) => a.key || a.references))); assert.ok(Core.reduceErd(src, 'names').entities.every((t) => !t.attributes.length));
});

const mmd = (t) => Core.readMermaid(t);
test('Mermaid flowcharts: shapes, labels, groups and styles', () => {
  const r = mmd('```mermaid\nflowchart TD\n  A([Bắt đầu]) --> B{Đủ?}\n  B -->|Có| C[(Kho)]\n  B -- Không --> D["Trả (lại)"]; D -.-> A\n  subgraph g [Phòng]\n    C & E --> F\n  end\n  classDef x fill:#f00\n  class D x\n```'), p = r.data.pages[0], by = (t) => p.shapes.find((s) => s.text === t);
  assert.deepEqual(r.skipped, []); assert.equal(by('Bắt đầu').type, 'terminator'); assert.equal(by('Đủ?').type, 'diamond'); assert.equal(by('Kho').type, 'cylinder'); assert.equal(by('Trả (lại)').fill, '#ff0000'); assert.equal(p.edges.length, 6);
  assert.deepEqual(p.edges.map((e) => e.label).filter(Boolean), ['Có', 'Không']); const f = by('Phòng'), c = by('Kho'); assert.ok(c.x > f.x && c.y > f.y && c.x + c.w < f.x + f.w && c.y + c.h < f.y + f.h);
  const solid = p.shapes.filter((s) => s !== f); for (const a of solid) for (const b of solid) if (a !== b) assert.ok(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y, a.text + ' đè ' + b.text);
});
test('Mermaid sequence, table, class, state, list and chart text', () => {
  const s = mmd('sequenceDiagram\nactor K as Khách\nK->>+W: Đặt\nloop Mỗi ngày\nW-->>-K: Xong\nend\nW->>W: Ghi sổ').data; assert.equal(s.messages.length, 2); assert.equal(s.messages[1].variant, 'return'); assert.equal(s.segments[0].label, 'Mỗi ngày'); assert.match(s.cards[0].items[0], /Ghi sổ/);
  const e = mmd('erDiagram\nKHACH ||--o{ DON : dat\nKHACH {\nint id PK\n}\nDON {\nint khach_id FK\nint la FK\n}').data; assert.equal(e.entities[1].attributes[0].references, 'KHACH.id'); assert.equal(e.entities[1].attributes[1].key, undefined); assert.equal(e.relationships[0].toCardinality, 'many');
  const c = mmd('classDiagram\nAnimal <|-- Duck\nDuck : +swim(speed) bool\nDuck "1" *-- "2" Wing').data; assert.deepEqual(c.relationships.map((r) => [r.from, r.to, r.kind]), [['Duck', 'Animal', 'inheritance'], ['Duck', 'Wing', 'composition']]); assert.equal(c.types.find((t) => t.id === 'Duck').methods[0].returns, 'bool');
  const st = mmd('stateDiagram-v2\n[*] --> A\nstate B {\n[*] --> C\n}\nA --> B : đi').data.pages[0]; assert.equal(st.shapes.filter((q) => q.type === 'frame').length, 1); assert.equal(st.edges.length, 3);
  assert.match(mmd('mindmap\n  root((Gốc))\n    Một\n      Hai').data.pages[0].shapes[0].data.text, /^Gốc\n {2}Một\n {4}Hai$/);
  const g = mmd('gantt\ndateFormat YYYY-MM-DD\nsection S\nA :done, a1, 2027-01-04, 5d\nB :after a1, 2d').data.pages[0].shapes[0].data.rows; assert.deepEqual(g[1].slice(0, 4), ['A', '04/01/2027', '08/01/2027', '100']); assert.deepEqual(g[2].slice(1, 3), ['09/01/2027', '10/01/2027']); assert.equal(g[2][5], '2');
  assert.deepEqual(mmd('pie title T\n"A" : 1.5').data.pages[0].shapes[0].data.rows[1], ['A', '1,5']); assert.equal(mmd('timeline\n2020 : X : Y').data.pages[0].shapes[0].data.rows[0][2], 'Y');
});
test('Mermaid text that cannot be read says why, and other text is left alone', () => {
  assert.throws(() => mmd('gitGraph\ncommit'), /Chưa đọc được loại/); assert.throws(() => mmd('xin chào'), /Không nhận ra/); assert.throws(() => mmd(''), /Chưa có mã/); assert.throws(() => mmd('flowchart TD'), /không có đối tượng/);
  for (const t of ['timeline của dự án', 'pie ngon', 'Ghi chú thường', '']) assert.equal(Core.isMermaid(t), false); assert.equal(Core.isMermaid('graph LR\nA-->B'), true);
});

test('a sheet ends beside a column of words, and a small label on the line between two rows moves to the next sheet', () => {
  assert.deepEqual(Core.cutAxis(0, 1500, 1000, 1000, { spans: [[800, 1040]] }), [[0, 798], [798, 1500]]);
  assert.deepEqual(Core.cutAxis(0, 1500, 1000, 1000, { lines: [600, 900], spans: [[892, 908], [400, 1100]] }), [[0, 890], [890, 1500]]);
  assert.deepEqual(Core.cutAxis(0, 1500, 1000, 1000, { lines: [900] }), [[0, 900], [900, 1500]]);
});
