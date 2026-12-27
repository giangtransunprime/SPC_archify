// The part of the editor that needs no page: links between tabs, drawing pages, charts and diagrams built from data,
// edits on archify's own types, the gallery. The editor, the exported pages and the MCP server all run these files.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const dir = new URL('../tools/swimlane-editor/', import.meta.url);
const C = await import(new URL('core/index.mjs', dir)), G = await import(new URL('core/gallery.mjs', dir));
const models = JSON.parse(fs.readFileSync(new URL('diagram-models.json', dir), 'utf8'));
const BAD_NUMBER = /\b(?:NaN|Infinity|undefined)\b/;

let browser;
function editorBundle() {   // archify as the editor carries it
  if (browser) return browser;
  const [bundle] = [...fs.readFileSync(new URL('swimlane-editor.html', dir), 'utf8').matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
  const sandbox = { URL, URLSearchParams, TextEncoder, TextDecoder, console }; sandbox.globalThis = sandbox; vm.createContext(sandbox);
  vm.runInContext(`${bundle}\nglobalThis.ArchifyBrowser = ArchifyBrowser;`, sandbox); return (browser = sandbox.ArchifyBrowser);
}

test('a link keeps its shortest form, and an old plain name still works', () => {
  assert.deepEqual(C.linksOf('Mua hàng'), [{ to: 'Mua hàng', how: '', at: [] }]);
  assert.equal(C.packLinks('Mua hàng'), 'Mua hàng');
  assert.deepEqual(C.packLinks([{ to: 'Mua hàng', at: ['b1'] }]), { to: 'Mua hàng', at: 'b1' });
  assert.deepEqual(C.packLinks({ to: 'Kho', how: 'tab' }), { to: 'Kho', how: 'tab' });
  assert.deepEqual(C.packLinks(['A', 'B', 'A']), ['A', 'B']);
  assert.equal(C.packLinks([]), undefined);
  assert.equal(C.packLinks({ to: '  ' }), undefined);
  const d = {};
  C.setLinks(d, 's1', 'A'); C.setLinks(d, 's2', [{ to: 'A', at: 'x' }, 'B']); C.relinkMap(d, (t) => (t === 'A' ? 'A mới' : t));
  assert.deepEqual(d.links, { s1: 'A mới', s2: [{ to: 'A mới', at: 'x' }, 'B'] });
  C.relinkMap(d, () => ''); assert.equal(d.links, undefined, 'no empty map stays in the file');
});

test('only addresses that are safe to open are kept', () => {
  const ok = { 'https://a.vn/x?y=1#z': 'https://a.vn/x?y=1#z', 'www.a.vn': 'https://www.a.vn/', 'a.vn/b': 'https://a.vn/b', 'ban@a.vn': 'mailto:ban@a.vn', '/Users/x/Mẫu 1.xlsx': 'file:///Users/x/M%E1%BA%ABu%201.xlsx', 'C:\\Kế toán\\a#1.pdf': 'file:///C:/K%E1%BA%BF%20to%C3%A1n/a%231.pdf' };
  for (const [from, to] of Object.entries(ok)) assert.equal(C.safeUrl(from), to, from);
  for (const bad of ['javascript:alert(1)', ' JavaScript:alert(1)', 'data:text/html,x', 'vbscript:x', '\\\\may-chu\\x', 'file://may-chu/x', 'a.xlsx', 'không phải địa chỉ', '', null, 'https://']) assert.equal(C.safeUrl(bad), '', String(bad));
  assert.deepEqual(C.packLinks({ url: 'a.vn', text: 'Trang chủ' }), { url: 'https://a.vn/', text: 'Trang chủ' });
  assert.equal(C.packLinks({ url: 'javascript:alert(1)' }), undefined);
  const d = { links: { s1: [{ url: 'https://a.vn/' }, 'Cũ'] } }; C.relinkMap(d, () => 'Mới');
  assert.deepEqual(d.links.s1, [{ url: 'https://a.vn/' }, 'Mới'], 'renaming a tab leaves addresses alone');
});

test('an exported page opens linked diagrams, and says nothing about tabs that were left out', () => {
  const pages = C.freePages(C.normFree({ pages: [{ shapes: [{ id: 'n1', type: 'rect', x: 0, y: 0, w: 100, h: 50, text: '</script><b>', link: 'Hai' }] }] }), { links: true });
  const html = C.bundleHtml('Dự án "A" & B', [{ title: 'Một', label: 'Trang vẽ', color: '#007aff', icon: '', pages }, { title: 'Hai', label: 'Lưu đồ', color: '#007aff', icon: '', html: '<!doctype html><html><body><svg></svg></body></html>', links: { s1: [{ to: 'Một', how: '', at: [] }] } }]);
  assert.match(html, /<title>Dự án &quot;A&quot; &amp; B<\/title>/);
  assert.equal((html.match(/<button type="button" data-i="/g) || []).length, 2);
  const scripts = [...html.matchAll(/<script(?:[^>]*)>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
  assert.ok(scripts.length >= 2 && !scripts.some((s) => s.includes('</script')), 'nothing in the data can end a script early');
  assert.equal(JSON.parse(scripts.find((s) => s.trim().startsWith('['))).length, 2);
  for (const s of scripts.filter((x) => !x.trim().startsWith('['))) assert.doesNotThrow(() => new vm.Script(s));
});

test('a drawing from a file is repaired, and nothing unsafe in it reaches the picture', () => {
  const doc = C.normFree({ meta: { title: 'X' }, pages: [{ name: 'P', shapes: [
    { id: 'a"><script>', type: 'rect', x: 'NaN', y: null, w: -5, h: 1e9, fill: 'url(javascript:alert(1))', stroke: '"/><script>alert(1)</script>', text: '<img src=x onerror=alert(1)>' },
    { id: 'b', type: 'round', x: 10, y: 10, w: 100, h: 40 }, { id: 'b', type: 'rect', x: 20, y: 200, w: 100, h: 40 },
    { id: 'c', type: 'image', x: 0, y: 0, w: 50, h: 50, src: 'https://theo-doi.vn/a.png' }, { id: 'd', type: 'khong-co', x: 0, y: 0, w: 10, h: 10 }, null, 7,
  ], edges: [{ id: 'e1', a: { shape: 'b' }, b: { shape: 'mất' } }, { id: 'e2', a: { shape: 'b' }, b: { x: 5, y: 5 }, color: '"><script>' }] }] });
  const ids = doc.pages[0].shapes.map((s) => s.id);
  assert.equal(new Set(ids).size, ids.length, 'ids are unique');
  assert.ok(doc.pages[0].shapes.some((s) => s.type === 'rounded'), 'common other names of a shape are understood');
  const [page] = C.freePages(doc);
  assert.doesNotMatch(page.inner, /<script|<img|onerror=(?!alert\(1\)&gt;)|javascript:|theo-doi/i);
  assert.doesNotMatch(page.inner, BAD_NUMBER);
  assert.doesNotMatch(C.cleanSvg('<svg onload="x()"><a href="javascript:x"><rect width="1" height="1" style="fill:url(http://x)"/></a><foreignObject><b/></foreignObject><image href="http://x/a.png"/></svg>'), /onload|javascript|foreignObject|http/);
  assert.equal(C.normFree(null).pages.length, 1);
});

test('numbers are read the way people here write them', () => {
  const cases = { '1.234.567': 1234567, '1.234.567,5': 1234567.5, '1,234,567.5': 1234567.5, '(1.200)': -1200, '-5': -5, '12%': .12, '1,5': 1.5, '2 tỷ': 2e9, '1,2 triệu': 1.2e6 };
  for (const [text, value] of Object.entries(cases)) assert.ok(Math.abs(C.parseNum(text) - value) < 1e-6, `${text} → ${C.parseNum(text)}`);
  assert.equal(C.fmtNum(1234567.5, 1), '1.234.567,5'); assert.equal(C.fmtNum(-1200), '−1.200');
});

test('every self-building diagram and every chart draws itself, at its own size, squeezed and with no data', () => {
  for (const [list, make] of [[C.SMART, C.smartShape], [C.CHART, C.chartShape]]) for (const id of Object.keys(list)) {
    const s = make(id, 0, 0); assert.ok(s.w > 40 && s.h > 20, id);
    for (const [name, q] of Object.entries({ normal: s, small: { ...s, w: 60, h: 40 }, empty: { ...s, data: Array.isArray(s.data?.rows) ? { rows: [] } : { text: '' } }, odd: { ...s, data: s.data?.rows ? { rows: [['', '<b>'], ['x', 'abc'], []] } : { text: '\n  lẻ\n\n<b>' } } })) {
      const [page] = C.freePages(C.normFree({ pages: [{ shapes: [{ ...q, id: 'n1' }] }] }));
      if (page) { assert.doesNotMatch(page.inner, BAD_NUMBER, `${id} ${name}`); assert.doesNotMatch(page.inner, /<b>/, `${id} ${name}: text is escaped`); }
    }
  }
});

test('a self-building diagram falls apart into ordinary shapes', () => {
  let n = 0; const s = { ...C.smartShape('mindmap', 0, 0), id: 'n1', ly: 'L1' }, parts = C.explodeSmart(s, () => 'm' + ++n), shapes = parts.shapes || parts;
  assert.ok(shapes.length > 3); assert.ok(shapes.every((q) => C.SHAPE[q.type]), 'only known shapes'); assert.equal(new Set(shapes.map((q) => q.id)).size, shapes.length);
});

test('automatic layout puts what comes after further along, also when lines go round in a circle', () => {
  const nodes = ['a', 'b', 'c', 'd'].map((id) => ({ id, w: 100, h: 40 })), at = C.layered(nodes, [['a', 'b'], ['b', 'c'], ['a', 'c'], ['c', 'a'], ['c', 'd']], { dir: 'r' });
  assert.ok(at.get('a').x < at.get('b').x && at.get('b').x < at.get('c').x && at.get('c').x < at.get('d').x);
  const boxes = nodes.map((q) => ({ ...q, ...at.get(q.id) })); for (const p of boxes) for (const q of boxes) if (p !== q) assert.ok(p.x + p.w <= q.x || q.x + q.w <= p.x || p.y + p.h <= q.y || q.y + q.h <= p.y, `${p.id} and ${q.id} do not overlap`);
});

test('a flow and a set of tables become loose shapes with their lines and links', () => {
  const flow = G.galleryDoc('flow:mua-hang').data, id = flow.steps[1].id; C.setLinks(flow, id, 'Kho');
  const { report } = editorBundle().buildPage(JSON.parse(JSON.stringify({ schema_version: 1, diagram_type: 'swimlane', ...flow, links: undefined, meta: { ...flow.meta, locale: 'vi', output: 'x.html' } })));
  for (const [name, r] of [['as drawn', report], ['laid out evenly', undefined]]) {
    const { shapes, edges } = C.flowShapes(flow, r), of = (text) => shapes.find((s) => s.text === text && s.type !== 'text');
    for (const s of flow.steps) assert.ok(of(s.label), `${name}: ${s.label}`);
    assert.equal(edges.length, flow.edges.length, name); assert.equal(of(flow.steps[1].label).link, 'Kho', name);
    const ids = new Set(shapes.map((s) => s.id)); for (const e of edges) assert.ok(ids.has(e.a.shape) && ids.has(e.b.shape), name);
    assert.doesNotMatch(JSON.stringify([shapes, edges]), /null|NaN/, name);
  }
  const erd = G.galleryDoc('erd:ban-hang').data, out = C.erdShapes(erd); assert.equal(out.shapes.length, erd.entities.length);
  const refs = erd.entities.flatMap((t) => t.attributes.filter((a) => a.references)).length; assert.ok(out.edges.length >= refs && out.edges.every((e) => e.a.shape && e.b.shape));
});

test('adding, moving, copying and deleting keeps each archify type drawable', async () => {
  const A = editorBundle(); let seed = 7; const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; }, pick = (a) => a[Math.floor(rnd() * a.length)];
  for (const type of Object.keys(models)) {
    let d = C.normDiagram(structuredClone(models[type].starter)), kept = 0;
    for (let i = 0; i < 14; i++) {
      const next = structuredClone(d), n = C.nodesOf(d), a = pick(n), b = pick(n), op = pick(['add', 'add', 'near', 'edge', 'del', 'dup', 'order']);
      try { if (op === 'add') C.addNode(next, {}); else if (op === 'near') C.addNode(next, { near: a.id }); else if (op === 'edge') C.addEdge(next, a.id, b.id); else if (op === 'del') C.removeItems(next, [a.id]); else if (op === 'dup') C.duplicate(next, a.id); else C.reorder(next, a.id, 1); C.normDiagram(next); } catch (e) { assert.ok(e instanceof Error && !(e instanceof TypeError || e instanceof ReferenceError), `${type} ${op}: ${e.stack}`); continue; }
      d = next; kept++;
      try { const page = await A.buildDiagramPage(type, JSON.parse(JSON.stringify(C.archDoc(d)))); assert.match(page.svg, /<svg/); } catch (e) { assert.ok(C.explainDiagnostics(e.archifyDiagnostics || [{ message: e.message }], (x) => x).length, `${type}: a refused drawing is explained`); }
    }
    assert.ok(kept >= 5, `${type}: ${kept} edits were possible`);
  }
});

test('the lists behind an archify diagram come back unchanged from the data grid', () => {
  for (const type of Object.keys(models)) {
    const d = C.normDiagram(structuredClone(models[type].starter)), before = JSON.stringify(C.archDoc(d));
    for (const { k } of C.tablesOf(d, models[type])) { const t = C.tableOf(d, models[type], k); C.setTable(d, models[type], k, t.rows.map((r) => ({ k: r.k, v: [...r.v] }))); }
    assert.equal(JSON.stringify(C.archDoc(C.normDiagram(d))), before, type);
  }
});

test('the gallery finds kinds of diagram by Vietnamese and English words, with or without accents', () => {
  const first = (q) => G.gallerySearch(q).slice(0, 4).map((g) => g.name).join(' | ');
  for (const [q, name] of [['luu do mua', /mua hàng/i], ['mind map', /tư duy/i], ['erd', /bảng dữ liệu/i], ['raci', /raci|trách nhiệm/i], ['gantt', /gantt|tiến độ/i], ['waterfall', /thác|cầu/i], ['Trạng thái', /trạng thái/i]]) assert.match(first(q), name, q);
  assert.equal(G.gallerySearch('zzqx').length, 0); assert.equal(G.gallerySearch('').length, G.GALLERY.length);
  assert.ok(G.GALLERY.length >= 160); assert.equal(new Set(G.GALLERY.map((g) => g.id)).size, G.GALLERY.length);
});

test('every entry of the gallery opens as a diagram that can be drawn', async (t) => {
  const A = editorBundle(), bad = [];
  for (const g of G.GALLERY) {
    try {
      const { kind, data, title } = G.galleryDoc(g.id); assert.ok(title);
      const plainData = JSON.parse(JSON.stringify(data)); assert.doesNotMatch(JSON.stringify(plainData), /—|–/, 'no long dash in Vietnamese text');
      if (kind === 'flow') { const { report } = A.buildPage({ schema_version: 1, diagram_type: 'swimlane', ...plainData, meta: { ...plainData.meta, locale: 'vi', output: 'x.html' } }); assert.equal(report.steps.length, plainData.steps.length); }
      else if (kind === 'erd') { const { report } = A.buildErdPage({ schema_version: 1, diagram_type: 'erd', ...plainData }); assert.equal(report.entities.length, plainData.entities.length); }
      else if (kind === 'dia') { const page = await A.buildDiagramPage(plainData.diagram_type, JSON.parse(JSON.stringify(C.archDoc(C.normDiagram(plainData))))); assert.match(page.svg, /data-node-id="/); }
      else { const doc = C.normFree(plainData), pages = C.freePages(doc); assert.ok(pages.length); assert.equal(doc.pages.reduce((n, p) => n + p.shapes.length, 0), plainData.pages.reduce((n, p) => n + p.shapes.length, 0), 'no shape was dropped'); for (const p of pages) assert.doesNotMatch(p.inner, BAD_NUMBER); }
    } catch (e) { bad.push(`${g.id}: ${String(e.archifyDiagnostics?.map((q) => q.message).join('; ') || e.message).slice(0, 300)}`); }
  }
  assert.deepEqual(bad, []);
});
