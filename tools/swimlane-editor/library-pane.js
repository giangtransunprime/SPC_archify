// ---------- Template library (kho mẫu): three levels of categories, saved templates, reuse ----------
// One JSON file shared with the MCP server (the desktop app reads and writes it through the spcLib bridge;
// in a plain browser it lives in IndexedDB). {version, cats:[[l1],[l1,l2],[l1,l2,l3]], templates:[{id,name,path,note,created,sheets}]}
const NO_CAT = 'Chưa phân loại';
const libNative = () => window.webkit?.messageHandlers?.spcLib;
const sameP = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);
const startsP = (p, pre) => pre.length <= p.length && pre.every((x, i) => x === p[i]);

async function libRead() {
  let text = '';
  try { const n = libNative(); text = n ? await n.postMessage({ op: 'read' }) : await kv.get('library'); } catch (e) { text = ''; }
  let lib = null;
  try { lib = typeof text === 'string' ? (text ? JSON.parse(text) : null) : text; } catch (e) { lib = null; }
  if (!lib || !Array.isArray(lib.templates)) lib = await libSeed();
  lib.cats = Array.isArray(lib.cats) ? lib.cats : [];
  for (const t of lib.templates) for (let i = 1; i <= t.path.length; i++) if (!lib.cats.some((c) => sameP(c, t.path.slice(0, i)))) lib.cats.push(t.path.slice(0, i));
  return lib;
}
async function libWrite(lib) {
  const n = libNative();
  if (n) await n.postMessage({ op: 'write', text: JSON.stringify(lib, null, 1) }); else await kv.set('library', JSON.stringify(lib));
}
async function libUpdate(fn) { const lib = await libRead(); const r = fn(lib); await libWrite(lib); return r === undefined ? lib : r; }
async function libSeed() {
  const lib = { version: 1, cats: [['Mẫu có sẵn'], ['Mẫu có sẵn', 'Ví dụ']], templates: [] };
  try {
    const f = JSON.parse($('seed').textContent), e = JSON.parse($('seedErd').textContent);
    lib.templates.push({ id: puid('t'), name: 'Quy trình giao hàng (4 làn)', path: ['Mẫu có sẵn', 'Ví dụ'], note: 'Lưu đồ làn dọc có hình quyết định và làn ngoại lệ.', created: Date.now(), sheets: [{ title: titleFromData('flow', f), kind: 'flow', data: f }] });
    lib.templates.push({ id: puid('t'), name: 'Mô hình Dim - Fact đơn sàn', path: ['Mẫu có sẵn', 'Ví dụ'], note: 'Sơ đồ bảng có ghi nguồn từng bảng, đường nối tới đúng cột.', created: Date.now(), sheets: [{ title: titleFromData('erd', e), kind: 'erd', data: e }] });
  } catch (err) { /* seeds unavailable */ }
  await libWrite(lib); return lib;
}
const tplKinds = (t) => [...new Map(t.sheets.map((s) => [kindInfo(s).label, s])).values()];   // one tab of each kind in the template
const pathText = (p) => (p.length ? p.join(' › ') : NO_CAT);

// ----- save the current work as a template -----
async function openSaveTemplate() {
  commitField(); storeSheet(); const lib = await libRead(), cur = P.sheets[P.active];
  const l1s = [...new Set(lib.cats.filter((c) => c.length === 1).map((c) => c[0]))];
  const box = openDialog('Lưu làm mẫu', `
    <div class="xgrid">
      <label>Tên mẫu<input id="tName" value="${esc(cur.title)}"></label>
      <div class="xcol"><span class="xl">Lưu</span>
        <label class="xrow"><input type="radio" name="tScope" value="tab" checked> Tab đang xem: <b>${esc(cur.title)}</b> <small>${esc(kindInfo(cur).label)}</small></label>
        <label class="xrow"><input type="radio" name="tScope" value="project"> Cả dự án (${P.sheets.length} tab)</label></div>
      <div class="xcol"><span class="xl">Phân loại (gõ tên mới để tạo nhóm; bỏ trống cấp 2, 3 nếu mẫu nằm ngay ở cấp trên)</span>
        <div class="tcats"><label>Cấp 1<input id="tC1" list="dl1" placeholder="Ví dụ: Nhân sự"></label><label>Cấp 2<input id="tC2" list="dl2" placeholder="Ví dụ: Chấm công"></label><label>Cấp 3<input id="tC3" list="dl3" placeholder="Ví dụ: Chấm công tăng ca"></label></div>
        <datalist id="dl1">${l1s.map((x) => `<option value="${esc(x)}">`).join('')}</datalist><datalist id="dl2"></datalist><datalist id="dl3"></datalist></div>
      <label>Ghi chú (không bắt buộc)<textarea id="tNote" rows="2" placeholder="Dùng khi nào, lưu ý gì"></textarea></label>
    </div><div id="tMsg" class="hint"></div><div class="xfoot"><button type="button" id="tGo" class="primary">Lưu vào kho mẫu</button></div>`, 640);
  const q = (s) => box.querySelector(s), fill = (id, items) => { q(id).innerHTML = items.map((x) => `<option value="${esc(x)}">`).join(''); };
  const sync = () => { const a = q('#tC1').value.trim(), b = q('#tC2').value.trim(); fill('#dl2', [...new Set(lib.cats.filter((c) => c.length === 2 && c[0] === a).map((c) => c[1]))]); fill('#dl3', [...new Set(lib.cats.filter((c) => c.length === 3 && c[0] === a && c[1] === b).map((c) => c[2]))]); };
  ['#tC1', '#tC2'].forEach((id) => q(id).addEventListener('input', sync)); sync();
  q('#tGo').onclick = async () => {
    const name = q('#tName').value.trim(); if (!name) { q('#tMsg').textContent = 'Nhập tên mẫu.'; q('#tMsg').className = 'hint err'; return; }
    let path = [q('#tC1').value.trim(), q('#tC2').value.trim(), q('#tC3').value.trim()];
    if (!path[0]) path = [NO_CAT]; else if (!path[1]) path = [path[0]]; else if (!path[2]) path = [path[0], path[1]];
    const scope = box.querySelector('input[name=tScope]:checked').value; storeSheet();
    const sheets = (scope === 'tab' ? [P.sheets[P.active]] : P.sheets).map((s) => ({ title: s.title, kind: s.kind, data: clone(s.data) }));
    await libUpdate((l) => { l.templates.push({ id: puid('t'), name, path, note: q('#tNote').value.trim(), created: Date.now(), sheets }); for (let i = 1; i <= path.length; i++) if (!l.cats.some((c) => sameP(c, path.slice(0, i)))) l.cats.push(path.slice(0, i)); });
    box.close(); say('Đã lưu mẫu "' + name + '" vào ' + pathText(path));
  };
}

// ----- the library window -----
let libSel = [], libQuery = '', libKind = '';
async function openLibrary() {
  const box = openDialog('Kho mẫu', `
    <div class="lbar"><input id="lSearch" placeholder="Tìm mẫu theo tên, ghi chú, nhóm" value="${esc(libQuery)}"><select id="lKind"><option value="">Mọi loại</option>${Object.entries(KIND).filter(([k]) => k !== 'unknown').map(([k, v]) => `<option value="${k}"${k === libKind ? ' selected' : ''}>${esc(v.label)}</option>`).join('')}</select><button id="lImp" class="mini">Nhập kho</button><button id="lExp" class="mini">Xuất kho</button><input type="file" id="lFile" accept=".json" hidden></div>
    <div class="lbody"><div class="ltree"><div class="ltools"><button id="cAdd" class="mini">＋ Nhóm</button><button id="cRen" class="mini">Đổi tên</button><button id="cDel" class="mini">Xóa nhóm</button></div><div id="lTree"></div></div><div id="lCards" class="lcards"></div></div>
    <p id="lInfo" class="hint"></p>`, 980);
  const q = (s) => box.querySelector(s); let lib = await libRead();
  const matchT = (t) => startsP(t.path, libSel) && (!libKind || t.sheets.some((s) => s.kind === libKind)) && plainText(t.name + ' ' + (t.note || '') + ' ' + t.path.join(' ')).includes(plainText(libQuery).trim());
  const drawTree = () => {
    const cnt = (p) => lib.templates.filter((t) => startsP(t.path, p)).length;
    const kids = (p) => lib.cats.filter((c) => c.length === p.length + 1 && startsP(c, p)).sort((a, b) => a[a.length - 1].localeCompare(b[b.length - 1], 'vi'));
    const row = (p, depth) => `<div class="tn${sameP(p, libSel) ? ' on' : ''}" style="padding-left:${8 + depth * 14}px" data-p='${esc(JSON.stringify(p))}'><span>${depth === 0 ? '▾ ' : '· '}${esc(p[p.length - 1])}</span><small>${cnt(p)}</small></div>` + (p.length < 3 ? kids(p).map((c) => row(c, depth + 1)).join('') : '');
    q('#lTree').innerHTML = `<div class="tn${libSel.length === 0 ? ' on' : ''}" data-p="[]"><span>Tất cả mẫu</span><small>${lib.templates.length}</small></div>` + kids([]).map((c) => row(c, 0)).join('');
    q('#lTree').querySelectorAll('.tn').forEach((n) => { n.onclick = () => { libSel = JSON.parse(n.dataset.p); draw(); }; });
    q('#cRen').disabled = q('#cDel').disabled = !libSel.length;
  };
  let io = null; box.onclosed = () => { if (io) io.disconnect(); };
  const drawCards = () => {
    const list = lib.templates.filter(matchT).sort((a, b) => b.created - a.created);
    q('#lCards').innerHTML = list.length ? list.map((t) => `<div class="tcard" data-id="${esc(t.id)}"><div class="gth" data-pic="${esc(t.id)}"></div><div class="tt"><b>${esc(t.name)}</b><span>${tplKinds(t).map(kindMark).join(' ')}</span></div><div class="tp">${esc(pathText(t.path))}</div>${t.note ? `<div class="tnote">${esc(t.note)}</div>` : ''}<div class="tm">${t.sheets.length} tab · ${esc(new Date(t.created).toLocaleDateString('vi-VN'))}</div><div class="tact"><button data-a="new" class="primary">Dự án mới</button><button data-a="add">Thêm vào dự án</button><button data-a="edit" class="mini">Sửa</button><button data-a="del" class="mini dangerb">Xóa</button></div></div>`).join('') : '<div class="hint">Chưa có mẫu ở nhóm này. Làm sơ đồ rồi bấm "Lưu làm mẫu" ở thanh dự án để thêm.</div>';
    if (io) io.disconnect(); io = lazyPics(q('#lCards'), null, (el, id) => { const t = lib.templates.find((x) => x.id === id); fillPic(el, t.sheets[0], undefined, t.sheets); });
    q('#lInfo').textContent = list.length + ' mẫu' + (libSel.length ? ' trong "' + pathText(libSel) + '"' : '') + '.';
    q('#lCards').querySelectorAll('.tcard').forEach((c) => {
      const t = lib.templates.find((x) => x.id === c.dataset.id);
      c.querySelector('[data-a=new]').onclick = async () => { box.close(); hideStart(); await beginProject(makeProject(t.name, t.sheets.map((s) => makeSheet(s.kind, clone(s.data), s.title))), true); say('Đã tạo dự án từ mẫu "' + t.name + '"'); };
      c.querySelector('[data-a=add]').onclick = () => { box.close(); hideStart(); addSheets(t.sheets); say('Đã thêm ' + t.sheets.length + ' tab từ mẫu "' + t.name + '"'); };
      c.querySelector('[data-a=del]').onclick = async () => { if (await askYes('Xóa mẫu', 'Xóa mẫu "' + t.name + '" khỏi kho? Việc này không hoàn tác được.', 'Xóa', true)) { lib = await libUpdate((l) => { l.templates = l.templates.filter((x) => x.id !== t.id); }); draw(); } };
      c.querySelector('[data-a=edit]').onclick = () => editTemplate(t.id);
    });
  };
  const draw = () => { drawTree(); drawCards(); };
  async function editTemplate(id) {
    const t = lib.templates.find((x) => x.id === id), name = await askText('Tên mẫu', t.name, { yes: 'Tiếp' }); if (name === null) return;
    const p = await askText('Nhóm của mẫu', t.path.join(' > '), { note: 'Tối đa ba cấp, cách nhau bằng dấu >. Ví dụ: Kế toán > Mua hàng > Đối chiếu công nợ' }); if (p === null) return;
    const path = p.split('>').map((x) => x.trim()).filter(Boolean).slice(0, 3);
    lib = await libUpdate((l) => { const x = l.templates.find((y) => y.id === id); x.name = name.trim() || x.name; x.path = path.length ? path : [NO_CAT]; for (let i = 1; i <= x.path.length; i++) if (!l.cats.some((c) => sameP(c, x.path.slice(0, i)))) l.cats.push(x.path.slice(0, i)); }); draw();
  }
  q('#lSearch').oninput = (e) => { libQuery = e.target.value; drawCards(); };
  q('#lKind').onchange = (e) => { libKind = e.target.value; drawCards(); };
  q('#cAdd').onclick = async () => {
    if (libSel.length >= 3) { say('Tối đa 3 cấp nhóm', true); return; }
    const nm = await askText(libSel.length ? 'Nhóm con của "' + libSel[libSel.length - 1] + '"' : 'Tên nhóm cấp 1', ''); if (!nm || !nm.trim()) return;
    const np = [...libSel, nm.trim()]; lib = await libUpdate((l) => { if (!l.cats.some((c) => sameP(c, np))) l.cats.push(np); }); libSel = np; draw();
  };
  q('#cRen').onclick = async () => {
    if (!libSel.length) return; const old = libSel[libSel.length - 1], nm = await askText('Đổi tên nhóm', old); if (!nm || !nm.trim() || nm.trim() === old) return;
    const pre = libSel.slice(0, -1).concat(nm.trim()), ren = (p) => (startsP(p, libSel) ? pre.concat(p.slice(libSel.length)) : p);
    lib = await libUpdate((l) => { l.cats = l.cats.map(ren); for (const t of l.templates) t.path = ren(t.path); }); libSel = pre; draw();
  };
  q('#cDel').onclick = async () => {
    if (!libSel.length) return; const n = lib.templates.filter((t) => startsP(t.path, libSel)).length;
    if (!await askYes('Xóa nhóm', 'Xóa nhóm "' + pathText(libSel) + '"?' + (n ? ' ' + n + ' mẫu bên trong chuyển lên nhóm cấp trên.' : ''), 'Xóa nhóm', true)) return;
    const up = libSel.slice(0, -1);
    lib = await libUpdate((l) => { l.cats = l.cats.filter((c) => !startsP(c, libSel)); for (const t of l.templates) if (startsP(t.path, libSel)) t.path = up.length ? up : [NO_CAT]; }); libSel = up; draw();
  };
  q('#lExp').onclick = () => { save('kho-mau.spclib.json', JSON.stringify(lib, null, 1), 'application/json'); say('Đã xuất kho mẫu (' + lib.templates.length + ' mẫu)'); };
  q('#lImp').onclick = () => q('#lFile').click();
  q('#lFile').onchange = async (e) => {
    const f = e.target.files[0]; if (!f) return;
    try {
      const inc = JSON.parse(await f.text()); if (!Array.isArray(inc.templates)) throw new Error('không phải tệp kho mẫu');
      const fine = (t) => t && t.id && t.name && Array.isArray(t.path) && Array.isArray(t.sheets) && t.sheets.length && t.sheets.every((s) => s && s.kind && s.data);
      let added = 0; lib = await libUpdate((l) => { for (const t of inc.templates.filter(fine)) { if (l.templates.some((x) => x.id === t.id)) continue; l.templates.push(t); added++; for (let i = 1; i <= t.path.length; i++) if (!l.cats.some((c) => sameP(c, t.path.slice(0, i)))) l.cats.push(t.path.slice(0, i)); } for (const c of inc.cats || []) if (!l.cats.some((x) => sameP(x, c))) l.cats.push(c); });
      say('Đã nhập ' + added + ' mẫu mới'); draw();
    } catch (err) { say('Không nhập được: ' + err.message, true); }
    e.target.value = '';
  };
  draw();
}

// ----- wiring -----
$('pLib').onclick = openLibrary; $('pTpl').onclick = openSaveTemplate;
kv.get('myshapes').then((l) => { myShapes = Array.isArray(l) ? l.filter((m) => m && m.id && m.clip) : []; if (myShapes.length) buildPalette($('freeSearch').value); }).catch(() => {});
