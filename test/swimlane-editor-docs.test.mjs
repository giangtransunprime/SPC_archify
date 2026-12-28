// Diagrams as documents: the tables behind a flow and a database, Excel and Word files, database structures, and the list
// of things to correct. The same files run in the editor and in the MCP server.
import assert from 'node:assert/strict';
import test from 'node:test';

const dir = new URL('../tools/swimlane-editor/core/', import.meta.url);
const C = await import(new URL('index.mjs', dir)), G = await import(new URL('gallery.mjs', dir));
const flows = G.GALLERY.filter((g) => g.by === 'flow').map((g) => g.id), erds = G.GALLERY.filter((g) => g.by === 'erd').map((g) => g.id);
const doc = (id) => G.galleryDoc(id).data, same = (rows) => rows.map((r) => ({ k: r.k, v: [...r.v] })), text = (bytes, name) => C.openZip(bytes).text(name);

test('the tables of a flow and of a database can be saved unchanged', () => {
  for (const id of flows) { const d = doc(id), before = structuredClone(d); C.setStepRows(d, same(C.stepRows(d))); assert.deepEqual(d, before, id); }
  for (const id of erds) { const d = doc(id), before = structuredClone(d); C.setColumnRows(d, same(C.columnRows(d))); C.setTableRows(d, same(C.tableRows(d))); C.setRelRows(d, same(C.relRows(d))); assert.deepEqual(d, before, id); }
});

test('the column "Bước tiếp theo" draws the arrows, and a number that does not exist is refused', () => {
  const d = doc('flow:duyet-chi'), rows = same(C.stepRows(d)), next = C.stepCols(d).findIndex((c) => c.label === 'Bước tiếp theo');
  rows[3].v[next] = '5; Thiếu tiền: 1'; C.setStepRows(d, rows);
  assert.ok(d.edges.some((e) => e.from === 's4' && e.to === 's1' && e.label === 'Thiếu tiền'));
  assert.throws(() => { const r = same(C.stepRows(d)); r[3].v[next] = '99'; C.setStepRows(d, r); }, /99/);
});

test('a list copied from Excel becomes a flow: columns recognised, branches, lanes and arrows', () => {
  const rows = C.readCells('STT\tCông việc\tPhòng ban\tDiễn giải\tThời gian\tBước tiếp theo\n1\tNhận đơn\tKinh doanh\t"Qua điện thoại\nhoặc email"\t2 giờ\t2\n2\tCòn hàng?\tKho\t\t1 giờ\tCó: 3; Không: 1\n3\tXuất hàng\tKho\t\t1 ngày\t\n');
  const t = C.readStepTable(rows), { data } = C.flowFromTable(t, { title: 'Bán hàng' });
  assert.deepEqual(data.lanes.map((l) => l.label), ['Kinh doanh', 'Kho']); assert.equal(data.steps.length, 3); assert.equal(data.steps[1].shape, 'decision'); assert.match(data.steps[0].description, /email/);
  assert.deepEqual(data.edges.map((e) => [e.from, e.to, e.label || '']), [[data.steps[0].id, data.steps[1].id, ''], [data.steps[1].id, data.steps[2].id, 'Có'], [data.steps[1].id, data.steps[0].id, 'Không']]);
});

test('working time is read in the words people use', () => {
  for (const [t, h] of [['4 giờ', 4], ['1,5 ngày', 12], ['2 đến 3 ngày', 24], ['1 ngày 4 giờ', 12], ['30 phút', .5], ['1 tuần', 40]]) assert.equal(C.readHours(t), h, t);
  assert.equal(C.readHours('Khi hàng về'), null);
});

test('an Excel file keeps its sheets, and is read back cell by cell', async () => {
  const d = doc('flow:duyet-chi'), bytes = C.xlsxBytes(C.flowTables(d)), back = await C.readXlsx(bytes);
  assert.deepEqual(back.map((s) => s.name), ['Các bước', 'Trách nhiệm', 'Theo bộ phận', 'Biểu mẫu']);
  const head = back[0].rows.findIndex((r) => r.includes('Bước tiếp theo')); assert.ok(head >= 0); assert.equal(back[0].rows.length - head - 1, d.steps.length);
  assert.equal(C.flowFromTable(C.readStepTable(back[0].rows), { title: 'Lại' }).data.edges.length, d.edges.length);
  const odd = C.xlsxBytes([{ name: 'a/b:c*?[1]', cols: [{ label: 'x' }], rows: [['=1+1'], ['<b>&"'], [12.5], [null]] }]); const [s] = await C.readXlsx(odd);
  assert.ok(!/[\\/:*?[\]]/.test(s.name)); assert.deepEqual(s.rows.slice(-4).map((r) => r[0] ?? ''), ['=1+1', '<b>&"', '12,5', '']);   // text stays text, never a formula
});

test('a procedure in Word has its numbered parts, and leaves out what was not written', async () => {
  const d = doc('flow:duyet-chi'), png = Uint8Array.from([137, 80, 78, 71]), make = (info) => text(C.wordBytes([{ title: 'Duyệt chi', kind: 'flow', data: { ...d, info }, picture: { png, w: 900, h: 600 } }]), 'word/document.xml');
  const bare = await make(undefined), full = await make({ company: 'Công ty <A> & B', code: 'QT-01', purpose: 'Thống nhất cách duyệt.', made: { name: 'Người lập thử' } });
  assert.ok(!bare.includes('Mục đích')); assert.match(full, /1\. Mục đích/); assert.match(full, /CÔNG TY &lt;A&gt; &amp; B/); assert.match(full, /Người lập thử/); assert.match(full, /w:orient="landscape"/);
  for (const xml of [bare, full]) { assert.match(xml, /Diễn giải các bước/); assert.equal((xml.match(/<w:tbl>/g) || []).length, (xml.match(/<\/w:tbl>/g) || []).length); assert.ok(!/undefined|NaN|\[object/.test(xml)); }
});

test('document information keeps only what is known, and the review date follows the effective date', () => {
  assert.equal(C.cleanInfo({ code: '  ', other: 1, made: {} }), undefined); assert.deepEqual(C.cleanInfo({ code: ' QT-01 ', review: 12, made: { name: 'A', x: 1 }, bad: '<script>' }), { code: 'QT-01', review: '12', made: { name: 'A' } });
  assert.equal(C.readDate('32/01/2027'), null); assert.equal(C.dayText(C.reviewDate({ effective: '15/01/2027', review: '6' })), '15/07/2027');
  assert.deepEqual(C.normFree({ info: { code: 'V-1', junk: 1 } }).info, { code: 'V-1' });
});

test('database structures are read from SQL Server, MySQL, PostgreSQL and DBML', () => {
  const [a, b, c] = C.readStructure(`CREATE TABLE [dbo].[khach_hang] ( -- Danh mục khách
    [ma_kh] [nvarchar](20) NOT NULL, -- Mã khách, duy nhất
    han_muc decimal(18, 2) DEFAULT ((0)),
    CONSTRAINT PK PRIMARY KEY CLUSTERED ([ma_kh] ASC));
  CREATE TABLE \`don_hang\` (\`id\` int unsigned NOT NULL AUTO_INCREMENT COMMENT 'Mã đơn, tự tăng', \`ma_kh\` varchar(20), PRIMARY KEY (\`id\`), CONSTRAINT f FOREIGN KEY (\`ma_kh\`) REFERENCES \`khach_hang\` (\`ma_kh\`)) ENGINE=InnoDB COMMENT='Đơn bán';
  CREATE TABLE public.chi_tiet (don_id integer references don_hang(id), sp character varying(50) not null, primary key (don_id, sp)); COMMENT ON COLUMN public.chi_tiet.sp IS 'Mã sản phẩm';`);
  assert.equal(a.note, 'Danh mục khách'); assert.deepEqual(a.cols[0], { name: 'ma_kh', type: 'nvarchar(20)', keys: ['pk'], ref: null, note: 'Mã khách, duy nhất', need: true, def: '' }); assert.equal(a.cols[1].def, '0');
  assert.equal(b.note, 'Đơn bán'); assert.equal(b.cols[0].note, 'Mã đơn, tự tăng'); assert.deepEqual(b.cols[1].ref, ['khach_hang', 'ma_kh']); assert.deepEqual(c.cols.map((q) => q.keys), [['pk'], ['pk']]); assert.equal(c.cols[1].note, 'Mã sản phẩm');
  const [u, p] = C.readStructure('Table users as U {\n id integer [primary key]\n}\nTable posts {\n id integer [pk]\n user_id integer [not null]\n}\nRef: posts.user_id > U.id'); assert.equal(u.cols.length, 1); assert.deepEqual(p.cols[1].ref, ['users', 'id']); assert.equal(p.cols[1].need, true);
  assert.deepEqual(C.readStructure('chỉ là một câu văn'), []);
});

test('statements written for each database are read back as the same diagram', () => {
  for (const id of erds) for (const [dialect] of C.DIALECTS) { const d = doc(id); d.entities[0].attributes[1].default = 'getdate()'; d.entities[0].attributes[1].nullable = false; const sql = C.sqlText(d, dialect); assert.deepEqual(C.compareStructure(d, C.readSql(sql)).map((q) => q.text), [], id + ' ' + dialect); assert.ok(!/undefined|NaN/.test(sql)); }
  const odd = { entities: [{ id: 'Order', label: 'Order', attributes: [{ name: 'select', type: 'int', key: 'pk' }, { name: 'ghi chú', type: 'nvarchar(max)', default: "it's" }] }] };
  assert.match(C.sqlText(odd, 'mssql'), /CREATE TABLE \[Order\] \(\n {2}\[select\] int NOT NULL,\n {2}\[ghi chú\] nvarchar\(max\) DEFAULT N'it''s'/); assert.match(C.sqlText(odd, 'postgres'), /"ghi chú" text/); assert.match(C.sqlText(odd, 'mysql'), /`ghi chú` longtext/);
});

test('differences with a real database are listed, and only the chosen ones are taken over', () => {
  const d = doc('erd:ke-toan'), list = C.readSql(C.sqlText(d)), first = d.entities[0]; list[0].cols.splice(2, 1); list[0].cols.push({ name: 'moi', type: 'int', keys: [], ref: null, note: '', need: false, def: '' }); list[1].cols[1].type = 'varchar(99)'; list.push({ name: 'BangMoi', note: '', cols: [{ name: 'id', type: 'int', keys: ['pk'], ref: null }, { name: 'ky', type: 'int', keys: [], ref: [list[0].name, 'id'] }] });
  const diff = C.compareStructure(d, list); assert.deepEqual(diff.map((q) => q.kind).sort(), ['col+', 'col-', 'table+', 'type']); const n = first.attributes.length;
  C.takeStructure(d, list, diff.filter((q) => q.kind !== 'col-')); assert.equal(first.attributes.length, n + 1); assert.deepEqual(C.compareStructure(d, list).map((q) => q.kind), ['col-']); const made = d.entities.find((t) => t.label === 'BangMoi'); assert.equal(made.attributes[1].references, first.id + '.id'); assert.ok(d.relationships.some((r) => r.from === made.id && r.to === first.id));
});

test('what is wrong in a diagram is named, and the starting diagrams have nothing to correct', () => {
  for (const id of flows) assert.deepEqual(C.checkFlow(doc(id), { titles: [], tables: [] }).filter((q) => q.level === 1), [], id); for (const id of erds) assert.deepEqual(C.checkErd(doc(id)).filter((q) => q.level === 1), [], id);
  const d = doc('flow:duyet-chi'); d.steps.push({ id: 'le', lane: d.lanes[0].id, row: 30, label: 'Bước lẻ', type: 'backend' }); d.links = { s1: 'Tab không có' }; d.edges = d.edges.filter((e) => e.from !== 's5' || e.label !== 'Duyệt'); const bad = C.checkFlow(d, { titles: ['Tab khác'], tables: [] });
  assert.ok(bad.some((q) => q.level === 1 && q.ids.includes('le'))); assert.ok(bad.some((q) => /Tab không có/.test(q.text))); assert.equal(bad.filter((q) => /bước kết thúc/.test(q.text)).length, 1);   // one line for the whole stretch that leads nowhere
  const e = doc('erd:ke-toan'); e.entities[1].attributes[1].references = 'KhongCo.id'; assert.ok(C.checkErd(e).some((q) => q.level === 1 && q.ids.includes(e.entities[1].id)));
});

test('the legend of a flow drawn by hand speaks of people, unless the document says otherwise', () => {
  assert.equal(C.peopleLegend({ meta: {} }).meta.legend.entries.backend.label, 'Bước thực hiện');
  const own = { meta: { legend: { mode: 'hidden', entries: { backend: { label: 'Máy làm' } } } } }; assert.equal(C.peopleLegend(own), own); assert.equal(C.peopleLegend({ meta: { locale: 'en' } }).meta.legend, undefined);
});
