/* Export: PDF, HTML, PNG, SVG, JSON of any tab, and the combined page of a flow with its tables.
   Tabs are rendered from their data (KIND[kind].html / .pages), so the tab on screen, its selection and its undo
   history stay as they are. */
const PAPERS = { A5: [148, 210], A4: [210, 297], A3: [297, 420], A2: [420, 594], Letter: [215.9, 279.4], Legal: [215.9, 355.6], Tabloid: [279.4, 431.8] };
/* items: {title, label, color, icon, html, links} for pages of archify, {title, label, color, icon, pages} for drawings.
   want: 'image' everything as drawings, 'page' archify pages as they are, 'click' the same with links that can be followed */
async function gatherSheets(idxs, want) {
  storeSheet(); const items = [], warn = [];
  for (const i of idxs) {
    const sh = P.sheets[i], k = kindOf(sh.kind);
    try { items.push({ ...tabFace(sh), ...(want === 'image' || k.drawn ? { pages: await k.pages(clone(sh.data), { links: want === 'click', pool: P.sheets, trail: [sh.title] }) } : await k.html(clone(sh.data))) }); } catch (e) { warn.push('Tab "' + sh.title + '" không xuất được: ' + e.message + '.'); }
  }
  return { items, warn };
}
async function drawioText(idxs) {   // one page per tab, a drawing keeps its own pages; links between tabs become links between pages
  storeSheet(); const warn = [], pages = [], idOf = (i) => 'tab' + (i + 1), pageOf = (t) => { const i = idxs.find((j) => sameTitle(P.sheets[j].title, t)); return i === undefined ? '' : idOf(i); };
  for (const i of idxs) {
    const sh = P.sheets[i], k = kindOf(sh.kind), d = clone(sh.data);
    try {
      if (!k.drawn && !k.shapes) throw new Error('loại sơ đồ này chưa đổi được thành hình rời');
      const doc = Core.normFree(k.drawn ? d : { pages: [{ id: 'p1', name: '', ...(await k.shapes(d)) }] }), embed = k.drawn ? await embedLook(doc, { pool: P.sheets, trail: [sh.title] }) : undefined;
      doc.pages.forEach((p, n) => pages.push(Core.drawioPage({ ...p, id: idOf(i) + (n ? '-' + (n + 1) : ''), name: sh.title + (doc.pages.length > 1 ? ' - ' + p.name : '') }, doc, { embed, pageOf })));
    } catch (e) { warn.push('Tab "' + sh.title + '" không xuất được: ' + e.message + '.'); }
  }
  return { xml: pages.length ? Core.drawioFile(pages) : '', warn };
}
const escAttr = (s) => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
function archifyPrintCss(chMm) {
  return `@media print{.reader-rail,.cards,.toolbar,.archify-toast{display:none!important}html,body{height:auto!important;min-height:0!important;padding:0!important;overflow:visible!important}.container{height:auto!important;max-width:none!important}.diagram-container{height:${chMm}mm!important;width:100%!important;overflow:visible!important;transform:none!important}.diagram-container>svg{width:100%!important;height:100%!important;max-width:none!important;max-height:none!important;min-width:0!important}}`;
}
function pdfHtml(items, o) {
  const [bw, bh] = o.paper === 'custom' ? [o.cw, o.ch] : PAPERS[o.paper] || PAPERS.A4;
  const firstFree = items[0]?.pages?.[0] || null;
  const land = o.orient === 'l' || (o.orient === 'auto' && (firstFree ? firstFree.w >= firstFree.h : true));
  const pw = land ? Math.max(bw, bh) : Math.min(bw, bh), ph = land ? Math.min(bw, bh) : Math.max(bw, bh), m = o.margin;
  const cw = +(pw - 2 * m - 1).toFixed(1), ch = +(ph - 2 * m - 3).toFixed(1), parts = []; let n = 0;   // a little slack: a block that exactly fills the sheet makes WebKit add a blank one
  for (const it of items) {
    if (it.pages) for (const pg of it.pages) parts.push(`<section class="pg"><svg viewBox="${pg.vb}" preserveAspectRatio="xMidYMid meet" xmlns="http://www.w3.org/2000/svg" font-family="${escAttr(pg.font)}">${Core.scopeIds(pg.inner, 'p' + ++n + '-')}</svg></section>`);
    else { const css = archifyPrintCss(Math.max(40, ch - 16)); parts.push(`<section class="pg"><iframe style="width:${cw}mm;height:${ch}mm;border:0" srcdoc="${escAttr(it.html.replace('</head>', '<style>' + css + '</style></head>'))}"></iframe></section>`); }
  }
  const html = `<!doctype html><html><head><meta charset="utf-8"><title>${escAttr(P.name)}</title><style>@page{size:${pw}mm ${ph}mm;margin:${m}mm}html,body{margin:0;background:#fff}.pg{width:${cw}mm;height:${ch}mm;break-after:page;page-break-after:always;overflow:hidden}.pg:last-child{break-after:auto;page-break-after:auto}.pg>svg{width:100%;height:100%;display:block}</style></head><body>${parts.join('')}</body></html>`;
  return { html, paperW: Math.min(pw, ph), paperH: Math.max(pw, ph), landscape: land };
}
const htmlBundle = (items) => (items.length > 1 || Core.hasUrl(items[0]) ? Core.bundleHtml(P.name, items) : items[0].html || Core.drawingHtml(items[0].title, items[0].pages));
function missedLinks(idxs) {   // tabs that the chosen ones lead to and that are not chosen themselves
  const out = new Set(), walk = (i) => { const sh = P.sheets[i], k = kindOf(sh.kind); let map = {}; try { map = k.links ? k.links(sh.data) : {}; } catch (e) { map = {}; } for (const l of Object.values(map)) for (const q of l) { const j = P.sheets.findIndex((s) => sameTitle(s.title, q.to)); if (j >= 0 && !idxs.includes(j) && !out.has(j)) { out.add(j); walk(j); } } };
  idxs.forEach(walk); return [...out];
}
// Minimal ZIP (stored, no compression) for exporting several PNG or SVG files at once.
function crc32(u8) { let c, crc = -1; if (!crc32.t) { crc32.t = []; for (let n = 0; n < 256; n++) { c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; crc32.t[n] = c; } } for (let i = 0; i < u8.length; i++) crc = crc32.t[(crc ^ u8[i]) & 255] ^ (crc >>> 8); return (crc ^ -1) >>> 0; }
function makeZip(files) {
  const enc = new TextEncoder(), parts = [], cen = []; let off = 0;
  const dt = new Date(), time = (dt.getHours() << 11) | (dt.getMinutes() << 5) | (dt.getSeconds() >> 1), date = ((dt.getFullYear() - 1980) << 9) | ((dt.getMonth() + 1) << 5) | dt.getDate();
  for (const f of files) {
    const name = enc.encode(f.name), crc = crc32(f.data), h = new DataView(new ArrayBuffer(30));
    h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(10, time, true); h.setUint16(12, date, true); h.setUint32(14, crc, true); h.setUint32(18, f.data.length, true); h.setUint32(22, f.data.length, true); h.setUint16(26, name.length, true);
    parts.push(new Uint8Array(h.buffer), name, f.data);
    const c = new DataView(new ArrayBuffer(46)); c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true); c.setUint16(12, time, true); c.setUint16(14, date, true); c.setUint32(16, crc, true); c.setUint32(20, f.data.length, true); c.setUint32(24, f.data.length, true); c.setUint16(28, name.length, true); c.setUint32(42, off, true);
    cen.push(new Uint8Array(c.buffer), name); off += 30 + name.length + f.data.length;
  }
  const cenLen = cen.reduce((n, a) => n + a.length, 0), e = new DataView(new ArrayBuffer(22));
  e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, cenLen, true); e.setUint32(16, off, true);
  return new Blob([...parts, ...cen, new Uint8Array(e.buffer)], { type: 'application/zip' });
}
function downloadBlob(name, blob) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); }
function svgToPng(pg, scale, transparent) {
  return new Promise((res, rej) => {
    const w = Math.round(pg.w), h = Math.round(pg.h), img = new Image();
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${pg.vb}" width="${w}" height="${h}" font-family="${escAttr(pg.font)}">${transparent ? pg.inner.replace(/^<rect[^>]*fill="#ffffff"\/>/, '') : pg.inner}</svg>`;
    img.onload = () => { const c = document.createElement('canvas'); c.width = Math.round(w * scale); c.height = Math.round(h * scale); const g = c.getContext('2d'); if (!transparent) { g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); } g.drawImage(img, 0, 0, c.width, c.height); c.toBlob(async (b) => res(new Uint8Array(await b.arrayBuffer())), 'image/png'); };
    img.onerror = () => rej(new Error('Không tạo được PNG'));
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  });
}
function openExport(fmt) {
  storeSheet();
  const rows = P.sheets.map((s, i) => `<label class="xrow"><input type="checkbox" data-i="${i}" checked> ${kindMark(s)} ${esc(s.title)} <small>${esc(kindInfo(s).label)}</small></label>`).join('');
  const box = openDialog('Xuất ' + P.name, `
    <div class="xgrid">
      <label>Định dạng<select id="xFmt"><option value="pdf">PDF hoặc in (chọn khổ giấy)</option><option value="html">Trang HTML (một tệp, có thanh chọn tab)</option><option value="png">Ảnh PNG (chọn độ nét)</option><option value="svg">Hình SVG (vector)</option><option value="drawio">Tệp draw.io (mỗi tab một trang, sửa được bằng draw.io)</option></select></label>
      <div class="xcol"><span class="xl">Tab cần xuất</span><div class="xsel"><button id="xAll" class="mini">Chọn hết</button><button id="xCur" class="mini">Chỉ tab đang xem</button></div>${rows}<div id="xMiss" class="hint" hidden></div></div>
      <div id="xPdf" class="xopts"><label>Khổ giấy<select id="xPaper">${Object.keys(PAPERS).map((k) => `<option value="${k}"${k === 'A4' ? ' selected' : ''}>${k} (${PAPERS[k][0]} × ${PAPERS[k][1]} mm)</option>`).join('')}<option value="custom">Tùy chỉnh (mm)</option></select></label>
        <span id="xCustom" hidden><input id="xCw" type="number" value="210" min="50"> × <input id="xCh" type="number" value="297" min="50"> mm</span>
        <label>Hướng giấy<select id="xOri"><option value="auto">Tự động (theo tab đầu)</option><option value="l">Ngang</option><option value="p">Dọc</option></select></label>
        <label>Lề<select id="xMargin"><option value="0">Không lề</option><option value="5">5 mm</option><option value="10" selected>10 mm</option><option value="15">15 mm</option><option value="20">20 mm</option></select></label>
        <p class="hint">Hình vector nên nét ở mọi cỡ phóng. Mỗi tab vừa đúng một tờ.</p></div>
      <div id="xPng" class="xopts" hidden><label>Độ nét<select id="xScale"><option value="1">Chuẩn (1×)</option><option value="2" selected>Nét (2×)</option><option value="3">Rất nét (3×)</option><option value="4">In ấn (4×)</option></select></label>
        <label class="ck"><input type="checkbox" id="xTrans"> Nền trong suốt</label><p class="hint">Nhiều tab hoặc nhiều trang thì gộp vào một tệp .zip.</p></div>
    </div><div id="xMsg" class="hint"></div><div class="xfoot"><button id="xGo" class="primary">Xuất</button></div>`, 680);
  const $q = (s) => box.querySelector(s);
  const chosen = () => [...box.querySelectorAll('.xrow input:checked')].map((c) => +c.dataset.i);
  const miss = () => {   // a page with links is only complete with the diagrams they open
    const list = /^(html|drawio)$/.test($q('#xFmt').value) ? missedLinks(chosen()) : [], el = $q('#xMiss'); el.hidden = !list.length; if (!list.length) return;
    el.innerHTML = `Các tab đã chọn có liên kết tới ${list.map((i) => '"' + esc(P.sheets[i].title) + '"').join(', ')}. Không xuất kèm thì liên kết đó không bấm được. <button type="button" class="mini" id="xMore">Chọn thêm</button>`; $q('#xMore').onclick = () => { for (const i of list) box.querySelector(`.xrow input[data-i="${i}"]`).checked = true; miss(); };
  };
  const upd = () => { const f = $q('#xFmt').value; $q('#xPdf').hidden = f !== 'pdf'; $q('#xPng').hidden = f !== 'png'; $q('#xCustom').hidden = $q('#xPaper').value !== 'custom'; miss(); };
  $q('#xFmt').value = fmt; $q('#xFmt').onchange = upd; $q('#xPaper').onchange = upd; upd();
  $q('#xAll').onclick = () => { box.querySelectorAll('.xrow input').forEach((c) => { c.checked = true; }); miss(); };
  $q('#xCur').onclick = () => { box.querySelectorAll('.xrow input').forEach((c) => { c.checked = +c.dataset.i === P.active; }); miss(); }; box.querySelectorAll('.xrow input').forEach((c) => { c.onchange = miss; });
  $q('#xGo').onclick = async () => {
    const f = $q('#xFmt').value, idxs = chosen(), note = (t, bad) => { $q('#xMsg').textContent = t; $q('#xMsg').className = 'hint' + (bad ? ' err' : ''); };
    if (!idxs.length) { note('Chọn ít nhất một tab để xuất.', true); return; }
    $q('#xGo').disabled = true; note('Đang dựng…');
    try {
      if (f === 'drawio') { const { xml, warn } = await drawioText(idxs); if (!xml) throw new Error(warn.join(' ') || 'Không có gì để xuất'); downloadBlob(slugT(idxs.length > 1 ? P.name : P.sheets[idxs[0]].title) + '.drawio', new Blob([xml], { type: 'application/xml' })); box.close(); say('Đã xuất tệp draw.io. ' + warn.join(' '), !!warn.length); return; }
      const { items, warn } = await gatherSheets(idxs, f === 'png' || f === 'svg' ? 'image' : f === 'html' ? 'click' : 'page'), base = slugT(P.name); if (!items.length) throw new Error(warn.join(' ') || 'Không có gì để xuất');
      if (f === 'pdf') {
        const o = { paper: $q('#xPaper').value, cw: +$q('#xCw').value || 210, ch: +$q('#xCh').value || 297, orient: $q('#xOri').value, margin: +$q('#xMargin').value }, r = pdfHtml(items, o), native = window.webkit?.messageHandlers?.spcPrint;
        box.close();
        if (native) native.postMessage({ html: r.html, paperW: r.paperW, paperH: r.paperH, landscape: r.landscape });
        else { const fr = document.createElement('iframe'); fr.style.cssText = 'position:fixed;width:0;height:0;border:0'; document.body.appendChild(fr); fr.srcdoc = r.html; fr.onload = () => { fr.contentWindow.focus(); fr.contentWindow.print(); setTimeout(() => fr.remove(), 4000); }; }
        say('Trong hộp thoại in, chọn "Lưu dưới dạng PDF". ' + warn.join(' '), !!warn.length);
      } else if (f === 'html') { downloadBlob(base + '.html', new Blob([htmlBundle(items)], { type: 'text/html' })); box.close(); say('Đã xuất HTML ' + items.length + ' tab. ' + warn.join(' '), !!warn.length); }
      else {
        const files = [], enc = new TextEncoder(), scale = +$q('#xScale').value, trans = $q('#xTrans').checked, used = new Set();
        for (const it of items) for (let k = 0; k < it.pages.length; k++) {
          const pg = it.pages[k]; let nm = slugT(it.title) + (it.pages.length > 1 ? '-' + slugT(pg.name || 'trang-' + (k + 1)) : ''), n = 2; const b0 = nm; while (used.has(nm)) nm = b0 + '-' + n++; used.add(nm);
          files.push({ name: nm + '.' + f, data: f === 'png' ? await svgToPng(pg, scale, trans) : enc.encode(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${pg.vb}" width="${Math.round(pg.w)}" height="${Math.round(pg.h)}" font-family="${escAttr(pg.font)}">${pg.inner}</svg>`) });
        }
        if (files.length === 1) downloadBlob(files[0].name, new Blob([files[0].data], { type: f === 'png' ? 'image/png' : 'image/svg+xml' })); else downloadBlob(base + '.zip', makeZip(files));
        box.close(); say('Đã xuất ' + files.length + ' tệp ' + f.toUpperCase() + '. ' + warn.join(' '), !!warn.length);
      }
    } catch (e) { note(e.message, true); $q('#xGo').disabled = false; }
  };
}

// ---------- one page with a flow and the tables its steps use ----------
function combinedPage({ title, flow, erdHtml, links, labels }){
  const byStep = {}, byTable = {};
  for (const l of links){ byStep[l.id] = l.tables; for (const t of l.tables) (byTable[t] ||= []).push(l.id); }
  const data = JSON.stringify({ byStep, byTable }).replace(/</g, '\\u003c');
  const rows = links.map((l) => `<tr data-step="${esc(l.id)}"><td>${esc(l.label)}</td><td>${l.tables.map((t) => l.missing.includes(t) ? `<span class="chip bad" title="Bảng này không còn trong sơ đồ bảng">⚠ ${esc(t)}</span>` : `<span class="chip">${esc(labels[t] || t)}</span>`).join(' ')}</td></tr>`).join('');
  const css = 'body{margin:0;font:14px/1.45 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;background:#f6f7f9;color:#1d2430}@media(prefers-color-scheme:dark){body{background:#12161c;color:#e6eaf0}iframe,table{border-color:#3b4658!important}.chip{background:#1a2029!important}}header{padding:12px 16px;display:flex;gap:12px;align-items:center;flex-wrap:wrap}h1{font-size:18px;margin:0}h2{font-size:14px;margin:0 0 6px}main{padding:0 16px 16px}.grid{display:grid;grid-template-columns:1fr 1fr;gap:12px}@media(max-width:1000px){.grid{grid-template-columns:1fr}}iframe{width:100%;height:72vh;border:1px solid #c5ccd8;border-radius:8px;background:#fff}table{border-collapse:collapse;width:100%;margin-top:14px;border:1px solid #c5ccd8}td,th{padding:6px 10px;border-bottom:1px solid #c5ccd8;text-align:left;vertical-align:top}tbody tr{cursor:pointer}tr.on{background:rgba(37,99,235,.14)}.chip{display:inline-block;padding:1px 8px;border:1px solid #c5ccd8;border-radius:10px;background:#fff;font-size:12px}.chip.bad{color:#d92d20;border-color:#d92d20}button{font:inherit;padding:4px 10px;border:1px solid #c5ccd8;border-radius:6px;background:transparent;color:inherit;cursor:pointer}.hint{color:#667085;font-size:12px}';
  const script = `(function(){var L=JSON.parse(document.getElementById('lk').textContent),f1=document.getElementById('f1'),f2=document.getElementById('f2');
var css='.lk-on rect,.lk-on polygon,.lk-on path.er-table-header{stroke:#2563eb!important;stroke-width:3.2!important}.lk-on{filter:drop-shadow(0 0 5px rgba(37,99,235,.6))}';
function prep(fr){var d=fr.contentDocument;if(d&&!d.getElementById('lk-style')){var st=d.createElement('style');st.id='lk-style';st.textContent=css;d.head.appendChild(st);}return d;}
function node(fr,id){var d=fr.contentDocument;return d&&d.getElementById('node-'+id);}
function clear(){[f1,f2].forEach(function(fr){var d=fr.contentDocument;if(d)d.querySelectorAll('.lk-on').forEach(function(e){e.classList.remove('lk-on');});});document.querySelectorAll('tr.on').forEach(function(r){r.classList.remove('on');});}
function show(steps,tables){clear();var first=[];steps.forEach(function(id){var n=node(f1,id);if(n){n.classList.add('lk-on');first.push([f1,n]);}document.querySelectorAll('tr[data-step="'+id+'"]').forEach(function(r){r.classList.add('on');});});
tables.forEach(function(id){var n=node(f2,id);if(n){n.classList.add('lk-on');first.push([f2,n]);}});
var seen={};first.forEach(function(p){var k=p[0].id;if(seen[k])return;seen[k]=1;try{p[1].scrollIntoView({block:'center',inline:'center'});}catch(e){}});}
function wire(fr,kind){var d=prep(fr);if(!d||d.__lk)return;d.__lk=1;d.addEventListener('click',function(ev){var g=ev.target.closest&&ev.target.closest('[data-node-id]');if(!g)return;var id=g.getAttribute('data-node-id');
if(kind==='flow')show([id],L.byStep[id]||[]);else show(L.byTable[id]||[],[id]);},true);}
f1.addEventListener('load',function(){wire(f1,'flow');});f2.addEventListener('load',function(){wire(f2,'erd');});
if(f1.contentDocument&&f1.contentDocument.readyState==='complete')wire(f1,'flow');if(f2.contentDocument&&f2.contentDocument.readyState==='complete')wire(f2,'erd');
document.querySelectorAll('tbody tr').forEach(function(r){r.addEventListener('click',function(){var id=r.dataset.step;show([id],L.byStep[id]||[]);});});
document.getElementById('off').addEventListener('click',clear);document.addEventListener('keydown',function(e){if(e.key==='Escape')clear();});})();`;
  return `<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title><style>${css}</style></head><body>
<header><h1>${esc(title)}</h1><button id="off" type="button">Bỏ làm nổi bật</button><span class="hint">Bấm một bước, một bảng hoặc một dòng ở bảng đối chiếu để thấy phần liên quan ở bên kia. Esc để bỏ.</span></header>
<main><div class="grid"><section><h2>Lưu đồ</h2><iframe id="f1" title="Lưu đồ" srcdoc="${esc(flow)}"></iframe></section><section><h2>Bảng cơ sở dữ liệu</h2><iframe id="f2" title="Bảng cơ sở dữ liệu" srcdoc="${esc(erdHtml)}"></iframe></section></div>
<table><thead><tr><th>Bước</th><th>Bảng CSDL liên quan</th></tr></thead><tbody>${rows || '<tr><td colspan="2">Chưa có bước nào gắn với bảng.</td></tr>'}</tbody></table></main>
<script type="application/json" id="lk">${data}<\/script><script>${script}<\/script></body></html>`;
}
async function exportCombined() {
  storeSheet(); const flows = P.sheets.filter((s) => s.kind === 'flow'), erds = P.sheets.filter((s) => s.kind === 'erd'); if (!flows.length || !erds.length) { say('Dự án cần có một tab lưu đồ và một tab bảng CSDL', true); return; }
  const make = async (fs, es) => {
    try {
      const a = (await KIND.flow.html(fs.data)).html, b = (await KIND.erd.html(es.data)).html, ids = new Set(es.data.entities.map((t) => t.id)), labels = Object.fromEntries(es.data.entities.map((t) => [t.id, t.label]));
      const links = fs.data.steps.filter((s) => (s.tables || []).length).map((s) => ({ id: s.id, label: s.label, tables: s.tables, missing: s.tables.filter((t) => !ids.has(t)) })), lost = links.reduce((n, l) => n + l.missing.length, 0);
      save(slugT(fs.title) + '.chung.html', combinedPage({ title: fs.title + ' và ' + es.title, flow: a, erdHtml: b, links, labels }), 'text/html');
      say('Đã tải trang chung' + (lost ? '. Có ' + lost + ' liên kết tới bảng không thuộc tab "' + es.title + '", đã đánh dấu ⚠ trong bảng đối chiếu' : ''), !!lost);
    } catch (e) { say('Chưa xuất được trang chung: ' + e.message, true); }
  };
  if (flows.length === 1 && erds.length === 1) { await make(flows[0], erds[0]); return; }
  const cur = P.sheets[P.active], opts = (list) => list.map((s, i) => `<option value="${i}"${s === cur ? ' selected' : ''}>${esc(s.title)}</option>`).join('');
  const box = openDialog('Trang chung lưu đồ và bảng CSDL', `<div class="xgrid"><label>Lưu đồ<select id="kF">${opts(flows)}</select></label><label>Bảng CSDL<select id="kE">${opts(erds)}</select></label></div><div class="xfoot"><button id="kGo" class="primary">Xuất</button></div>`, 460);
  box.querySelector('#kGo').onclick = async () => { const a = flows[+box.querySelector('#kF').value], b = erds[+box.querySelector('#kE').value]; box.close(); await make(a, b); };
}
function exportJson() {
  storeSheet(); const sh = P.sheets[P.active];
  try { const [ext, doc] = kindOf(sh.kind).json(clone(sh.data)); save(slugT(sh.title) + ext, JSON.stringify(doc, null, 2), 'application/json'); say('Đã xuất tệp JSON của tab "' + sh.title + '"'); } catch (e) { say('Chưa xuất được: ' + e.message, true); }
}
function exportEditor() {   // this editor with the whole project inside, as one file
  storeSheet(); const json = projectFileText().replace(/</g, '\\u003c');
  save(slugT(P.name) + '.editor.html', SRC.replace(/(<script id="seedProject" type="application\/json">)[\s\S]*?(<\/script>)/, (_, a, b) => a + json + b), 'text/html'); say('Đã lưu trình sửa kèm cả dự án vào một tệp HTML');
}
$('bPdf').onclick = () => openExport('pdf'); $('bPage').onclick = () => openExport('html'); $('bPng').onclick = () => openExport('png'); $('bSvg').onclick = () => openExport('svg'); $('bFDrawio').onclick = () => openExport('drawio');
$('bJson').onclick = exportJson; $('bCombo').onclick = exportCombined; $('bHtml').onclick = exportEditor;
