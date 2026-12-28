import test from 'node:test';
import assert from 'node:assert/strict';
import { drawioPage, fromDrawio, normFree, toDrawio } from '../tools/swimlane-editor/core/index.mjs';

const erd = (id, x, text, attrs) => ({ id, ly: 'L1', type: 'erd', x, y: 0, w: 300, h: 160, text, sub: 'Nguồn: x', fill: '#ffffff', stroke: '#7c3aed', attrs });
const bare = (xml) => xml.replace(/ spc="[^"]*"/g, '');   // what a file made by draw.io itself would hold

test('drawio export keeps every field of a database table and joins lines to the field cells', () => {
  const doc = normFree({ pages: [{
    id: 'p1', name: 'T',
    shapes: [erd('n1', 0, 'Dim_A', [{ name: 'id', type: 'int', key: 'pk' }, { name: 'ten', type: 'text', key: '' }]), erd('n2', 500, 'Fact_B', [{ name: 'a_id', type: 'int', key: 'fk' }])],
    edges: [{ id: 'e3', ly: 'L1', a: { shape: 'n1', port: 'r', row: 0 }, b: { shape: 'n2', port: 'l', row: 0 }, kind: 'elbow', ca: '1', cb: 'N', color: '', sw: 1.6, dstyle: 'dash' }],
  }] });
  const xml = drawioPage(doc.pages[0], doc);
  assert.match(xml, /id="n1_r0"[^>]*value="PK  id  :  int"/);
  assert.match(xml, /id="n1_r1"[^>]*value="ten  :  text"/);
  assert.match(xml, /id="n2_r0"/);
  assert.match(xml, /source="n1_r0"/);
  assert.match(xml, /target="n2_r0"/);
  assert.match(xml, /startArrow=ERone/);
  assert.match(xml, /endArrow=ERmany/);
  assert.match(xml, /dashed=1/);
  assert.ok(!/&(?!amp;|lt;|gt;|quot;|#)/.test(xml), 'attributes are escaped');
});

test('a drawing comes back from draw.io with the same shapes, lines, layers and links', async () => {
  const doc = normFree({
    meta: { title: 'Thử' }, layers: [{ id: 'L1', name: 'Nền' }, { id: 'L2', name: 'Ghi chú', hide: true }],
    pages: [{ id: 'p1', name: 'Một', shapes: [
      { id: 'n1', type: 'diamond', x: 10, y: 20, w: 120, h: 80, text: 'Đủ "hồ sơ" & chữ ký?\nDòng hai', fill: '#fee2e2', stroke: '#e11d48', sw: 2, bold: true, ly: 'L1' },
      { id: 'n2', type: 'smart', x: 300, y: 20, w: 400, h: 200, gen: 'swot', data: { text: 'A\n  b' }, ly: 'L2' },
      { id: 'n3', type: 'rounded', x: 10, y: 300, w: 120, h: 60, text: 'Mẫu 05-TT', link: { url: 'https://trangweb.vn/mau?a=1&b=2', text: 'Biểu mẫu' }, ly: 'L1' },
    ], edges: [{ id: 'e4', a: { shape: 'n1', port: 'b' }, b: { shape: 'n3', port: 't' }, kind: 'elbow', arrow: 'end', label: 'Đủ', color: '#2563eb', sw: 1.5, ly: 'L1' }] }, { id: 'p2', name: 'Hai', shapes: [{ id: 'n1', type: 'cylinder', x: 0, y: 0, w: 90, h: 90, text: 'Kho' }], edges: [] }],
  });
  const back = await fromDrawio(toDrawio(doc), 'thu.drawio');
  assert.equal(back.pages.length, 2);
  assert.deepEqual(back.pages.map((p) => p.name), ['Một', 'Hai']);
  assert.deepEqual(back.layers.map((l) => [l.name, !!l.hide]), [['Nền', false], ['Ghi chú', true]]);
  const [a, b, c] = ['diamond', 'smart', 'rounded'].map((t) => back.pages[0].shapes.find((s) => s.type === t));
  assert.equal(a.text, 'Đủ "hồ sơ" & chữ ký?\nDòng hai');
  assert.deepEqual([a.x, a.y, a.w, a.h, a.fill, a.stroke, a.sw, a.bold], [10, 20, 120, 80, '#fee2e2', '#e11d48', 2, true]);
  assert.deepEqual([b.gen, b.data], ['swot', { text: 'A\n  b' }]);
  assert.deepEqual(c.link, { url: 'https://trangweb.vn/mau?a=1&b=2', text: 'Biểu mẫu' });
  const [line] = back.pages[0].edges;
  assert.deepEqual([line.a.shape, line.b.shape, line.kind, line.label, line.color], [a.id, c.id, 'elbow', 'Đủ', '#2563eb']);
  // without our own notes the address of a shape is still read, and nothing but an address is
  const plain = await fromDrawio(bare(toDrawio(doc)).replace('</root>', '<UserObject label="Xấu" link="javascript:alert(1)" id="z1"><mxCell style="rounded=0" vertex="1" parent="1"><mxGeometry x="0" y="0" width="80" height="40" as="geometry"/></mxCell></UserObject></root>'), 'thu.drawio');
  assert.equal(plain.pages[0].shapes.find((s) => s.text === 'Mẫu 05-TT').link.url, 'https://trangweb.vn/mau?a=1&b=2');
  assert.equal(plain.pages[0].shapes.find((s) => s.text === 'Xấu').link, undefined);
});

test('a block that shows another tab becomes a picture that leads to the page of that tab', async () => {
  const doc = normFree({ pages: [{ id: 'p1', name: 'Tổng hợp', shapes: [{ id: 'n1', type: 'embed', src: 'Mua hàng', x: 0, y: 0, w: 300, h: 200 }], edges: [] }] });
  const xml = drawioPage(doc.pages[0], doc, { embed: () => ({ title: 'Mua hàng', color: '#007aff', icon: '', pic: { w: 100, h: 50, vb: '0 0 100 50', inner: '<rect width="100" height="50" fill="#abcdef"/>' } }), pageOf: (t) => (t === 'Mua hàng' ? 'tab2' : '') });
  assert.match(xml, /link="data:page\/id,tab2"/);
  const picture = Buffer.from(/image=data:image\/svg\+xml,([A-Za-z0-9+/=]+)/.exec(xml)[1], 'base64').toString('utf8');
  assert.match(picture, /#abcdef/);
  assert.match(picture, /Mua hàng/);
  const [back] = (await fromDrawio(`<mxfile>${xml}</mxfile>`, 'x.drawio')).pages[0].shapes;
  assert.deepEqual([back.type, back.src, back.w, back.h], ['embed', 'Mua hàng', 300, 200]);
});
