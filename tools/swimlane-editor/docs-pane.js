/* Documents around a diagram: what is wrong in it, tables read from Excel, facts about the document, Excel and Word files.
   Works on every kind through KIND[kind].check(data, ctx) -> findings, .tables(data) -> tables for Excel, .change(fn) -> one undo step. */

// ---------- findings ----------
const checkCtx = () => ({ titles: P.sheets.map((s) => s.title), tables: P.sheets.some((s) => s.kind === 'erd') ? P.sheets.filter((s) => s.kind === 'erd').flatMap((s) => (liveData(s).entities || []).map((t) => t.id)) : null });
function findingsOf(sh) { const k = kindOf(sh.kind); if (!k.check) return []; try { return k.check(liveData(sh), checkCtx()); } catch (e) { return []; } }
const CHECK_HEADS = { 1: 'Cần sửa', 2: 'Nên xem lại', 3: 'Gợi ý' };
function checkPart(host) {
  let list = []; const draw = () => {
    list = findingsOf(P.sheets[P.active]); let level = 0; host.innerHTML = `<div class="ckl">${list.map((q, i) => (q.level !== level ? `<h4>${CHECK_HEADS[(level = q.level)]}</h4>` : '') + `<button type="button" data-i="${i}" class="lv${q.level}"${q.ids.length || q.edge !== undefined || q.lane ? '' : ' disabled'}><i></i><span>${esc(q.text)}</span></button>`).join('') || '<p class="ckok">Không thấy điểm nào cần sửa.</p>'}</div>`;
    host.querySelectorAll('[data-i]').forEach((b) => { b.onclick = () => { const q = list[+b.dataset.i], k = kindOf(tab); host.querySelectorAll('.on').forEach((x) => x.classList.remove('on')); b.classList.add('on'); ddPick(() => { if (k.showFinding && k.showFinding(q)) return; if (q.ids.length) k.reveal(q.ids); }); }; });
  }; draw(); return { draw };
}

// ---------- tables of a file ----------
async function rowsOfFile(file) {   // [{name, rows}] of an .xlsx, .csv or .tsv file
  const u8 = new Uint8Array(await file.arrayBuffer()); if (u8[0] === 0x50 && u8[1] === 0x4b) { const all = (await Core.readXlsx(u8)).filter((s) => !s.hidden && s.rows.some((r) => r.some(Boolean))); if (!all.length) throw new Error('tệp Excel này không có trang nào có nội dung'); return all; }
  if (u8[0] === 0xd0 && u8[1] === 0xcf) throw new Error('đây là tệp Excel kiểu cũ (.xls). Mở bằng Excel rồi lưu lại dạng .xlsx');
  let text = u8[0] === 0xff && u8[1] === 0xfe ? new TextDecoder('utf-16le').decode(u8) : new TextDecoder().decode(u8); if (text.includes('\ufffd')) text = new TextDecoder('windows-1258').decode(u8); text = text.replace(/^\ufeff/, '');
  return [{ name: file.name, rows: Core.readCells(text) }];
}
const isTableFile = (name) => /\.(xlsx|xlsm|csv|tsv|xls)$/i.test(name || ''), headsAre = (rows, re) => rows.slice(0, 6).some((r) => re.every((x) => r.some((c) => x.test(plainText(c || '').trim()))));
async function newSheetFor(kind, data, title) {   // a tab of the open project, or a project of its own when Trang chủ is on screen
  if ($('start').hidden) { addSheet(kind, data, title); return; } hideStart(); await beginProject(makeProject(title, [makeSheet(kind, data || kindOf(kind).blank(), title)]), true);
}
async function openTableFile(file) {   // dropped on the window or chosen in Mở tệp: a list of columns goes to a database diagram, anything else is read as steps
  let pages; try { pages = await rowsOfFile(file); } catch (e) { say('Không mở được ' + file.name + ': ' + e.message, true); return; }
  const db = pages.find((p) => headsAre(p.rows, [/^(ten )?bang|^table/, /^(ten )?cot|^column|^truong/])); if (db) openErdImport(toTsv(db.rows)); else openStepImport({ pages, name: file.name });
}
function pickFile(accept, use) { const el = document.createElement('input'); el.type = 'file'; el.accept = accept; el.onchange = () => { if (el.files[0]) use(el.files[0]); }; el.click(); }

function openStepImport(o = {}) {   // a list of steps from Excel, Word or a CSV file becomes a flowchart
  const onFlow = tab === 'flow' && $('start').hidden, box = openDialog('Tạo lưu đồ từ bảng', `<div class="imp">
    <div class="impa"><div class="row" style="margin:0"><button type="button" id="iFile">Chọn tệp Excel hoặc CSV…</button><select id="iPage" title="Trang tính" hidden></select><button type="button" id="iTry" class="mini" title="Một bảng Excel có sẵn tiêu đề cột để điền">Tải bảng mẫu</button></div>
      <textarea id="iText" class="sqlbox" spellcheck="false" placeholder="Hoặc dán vùng chép từ Excel, Word vào đây. Mỗi dòng một bước, ví dụ:&#10;STT&#9;Công việc&#9;Bộ phận&#9;Thời gian&#9;Bước tiếp theo"></textarea>
      <div id="iCols" class="impt"></div></div>
    <div class="impb"><div id="iPic" class="gth"></div><div id="iNote" class="impn"></div></div></div>
    <div class="xfoot"><label style="margin:0 auto 0 0;display:flex;gap:8px;align-items:center;flex:1">Tên lưu đồ <input id="iName" style="flex:1;max-width:320px" value="${esc(o.name ? bareName(o.name).replace(/\.(xlsx|xlsm|csv|tsv)$/i, '') : '')}"></label>${onFlow ? '<label style="display:flex;gap:7px;align-items:center;margin:0"><input type="checkbox" id="iRep"> Thay nội dung tab này</label>' : ''}<button type="button" id="iGo" class="primary" disabled>Tạo lưu đồ</button></div>`, 980), q = (s) => box.querySelector(s);
  let pages = o.pages || [], table = null, made = null, turn = 0;
  const build = () => {
    made = null; q('#iGo').disabled = true; const like = q('#iRep')?.checked ? S : null; if (!table) { q('#iPic').innerHTML = ''; q('#iNote').innerHTML = ''; return; }
    try { made = Core.flowFromTable(table, { title: q('#iName').value.trim() || pages[+q('#iPage').value || 0]?.name || 'Quy trình mới', use: table.use, like: like ? { meta: like.meta, lanes: [], layout: like.layout } : null }); } catch (e) { q('#iPic').innerHTML = ''; q('#iNote').innerHTML = `<p class="err">${esc(e.message)}</p>`; return; }
    const d = made.data, n = made.notes; q('#iGo').disabled = false; q('#iNote').innerHTML = `<p><b>${d.steps.length} bước, ${d.lanes.length} bộ phận, ${d.edges.length} mũi tên.</b></p>${n.length ? `<ul>${n.slice(0, 40).map((x) => `<li>${x.line ? 'Dòng ' + x.line + ': ' : ''}${esc(x.text)}</li>`).join('')}${n.length > 40 ? `<li>và ${n.length - 40} mục khác</li>` : ''}</ul>` : ''}`;
    const my = ++turn; clearTimeout(build.t); build.t = setTimeout(async () => { let src = ''; try { src = await pictureOf({ kind: 'flow', data: fixFlow(clone(d)), title: '' }); } catch (e) { src = ''; } if (my === turn && box.isConnected) q('#iPic').innerHTML = src ? `<img alt="" src="${src}">` : '<span class="nopic">Chưa vẽ được hình xem trước</span>'; }, 250);
  };
  const columns = () => {   // what every column of the table means, to be corrected by hand
    const host = q('#iCols'); if (!table) { host.innerHTML = ''; return; }
    host.innerHTML = `<table><thead><tr>${table.use.map((u, i) => `<th><select data-u="${i}">${optList(Core.TABLE_FIELDS, u)}</select></th>`).join('')}</tr>${table.head >= 0 ? `<tr class="hd">${table.heads.map((h) => `<td>${esc(h)}</td>`).join('')}</tr>` : ''}</thead><tbody>${table.rows.slice(0, 7).map((r) => `<tr>${r.v.map((v) => `<td>${esc(v.length > 90 ? v.slice(0, 90) + '…' : v)}</td>`).join('')}</tr>`).join('')}</tbody></table>${table.rows.length > 7 ? `<small>và ${table.rows.length - 7} dòng nữa</small>` : ''}`;
    host.querySelectorAll('[data-u]').forEach((s) => { s.onchange = () => { const i = +s.dataset.u; if (s.value && s.value !== 'extra') table.use = table.use.map((u, k) => (k !== i && u === s.value ? 'extra' : u)); table.use[i] = s.value; columns(); build(); }; });
  };
  const read = (rows) => { table = rows && rows.some((r) => r.some((c) => String(c || '').trim())) ? Core.readStepTable(rows) : null; columns(); build(); };
  const usePages = (list, name) => { pages = list; const el = q('#iPage'); el.hidden = list.length < 2; el.innerHTML = list.map((p, i) => `<option value="${i}">${esc(p.name)}</option>`).join(''); if (name && !q('#iName').value) q('#iName').value = bareName(name).replace(/\.(xlsx|xlsm|csv|tsv)$/i, ''); const score = (p) => { const t = Core.readStepTable(p.rows); return t.use.filter((u) => u && u !== 'extra').length * 100 + Math.min(99, t.rows.length); }, best = list.map((p, i) => [score(p), -i]).sort((a, b) => b[0] - a[0] || b[1] - a[1])[0]; el.value = String(-best[1]); q('#iText').value = toTsv(list[-best[1]].rows); read(list[-best[1]].rows); };
  q('#iPage').onchange = () => { const p = pages[+q('#iPage').value]; q('#iText').value = toTsv(p.rows); read(p.rows); }; q('#iText').oninput = () => { pages = []; q('#iPage').hidden = true; const t = q('#iText').value; read(t.trim() ? Core.readCells(t) : null); };
  q('#iFile').onclick = () => pickFile('.xlsx,.xlsm,.csv,.tsv,.xls', async (f) => { try { usePages(await rowsOfFile(f), f.name); } catch (e) { q('#iNote').innerHTML = `<p class="err">${esc(upFirst(e.message))}</p>`; } });
  q('#iTry').onclick = () => { const t = Core.flowTables(Gal.galleryDoc('flow:duyet-chi').data)[0]; downloadBlob('bang-mau-quy-trinh.xlsx', new Blob([Core.xlsxBytes([t])], { type: XLSX_TYPE })); };
  q('#iName').oninput = build; if (q('#iRep')) q('#iRep').onchange = build;
  q('#iGo').onclick = async () => {
    const d = made.data, title = d.meta.title, note = made.notes.length ? ' Có ' + made.notes.length + ' điểm cần xem lại.' : ''; box.close();
    if (q('#iRep')?.checked) { if (mutate(() => { d.info = S.info; S = JSON.parse(JSON.stringify(d)); norm(); })) { if (!P.sheets.some((q, j) => j !== P.active && sameTitle(q.title, title))) setTitle(P.active, title); say('Đã thay nội dung lưu đồ bằng ' + d.steps.length + ' bước trong bảng.' + note, false, ['Hoàn tác', doUndo]); } } else { await newSheetFor('flow', d, title); say('Đã tạo lưu đồ "' + title + '" gồm ' + d.steps.length + ' bước.' + note); }
  };
  if (pages.length) usePages(pages, o.name); else q('#iText').focus();
}
const XLSX_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', DOCX_TYPE = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

// ---------- facts about the document ----------
const infoOf = (sh) => liveData(sh).info || {}, STATUS_COLOR = { 'Nháp': '#8e8e93', 'Chờ duyệt': '#d97706', 'Đã duyệt': '#16a34a', 'Hết hiệu lực': '#dc2626' };
function infoSection(d) {   // for the side panel when nothing is chosen
  const i = d.info || {}, bits = [i.code, i.version && 'lần ' + i.version, i.effective && 'hiệu lực ' + i.effective].filter(Boolean), due = Core.reviewDate(i), late = due && due < new Date();
  return `<details class="sec" ${d.info ? 'open' : ''}><summary>Thông tin tài liệu</summary><div class="hint" style="margin-top:6px">${i.status ? `<span class="stt" style="--c:${STATUS_COLOR[i.status] || '#8e8e93'}">${esc(i.status)}</span> ` : ''}${bits.length ? esc(bits.join(', ')) + '. ' : ''}${i.approved?.name ? 'Người duyệt: ' + esc(i.approved.name) + '. ' : ''}${due ? `<span${late ? ' class="err"' : ''}>${late ? 'Đã quá hạn rà soát từ ' : 'Rà soát lại ngày '}${Core.dayText(due)}.</span>` : ''}${d.info ? '' : 'Mã số, lần ban hành, người duyệt, mục đích, phạm vi. Được in ở đầu văn bản Word và tệp PDF.'}</div><div class="row"><button type="button" data-docinfo>${d.info ? 'Sửa thông tin…' : 'Ghi thông tin…'}</button></div></details>`;
}
$('side').addEventListener('click', (ev) => { if (ev.target.closest('[data-docinfo]')) openDocInfo(); });
function openDocInfo() {
  storeSheet(); const sh = P.sheets[P.active], k = kindOf(sh.kind); if (!k.change) { say('Loại sơ đồ này chưa có thông tin tài liệu', true); return; } const own = infoOf(sh), other = P.sheets.filter((s) => s !== sh).map(infoOf).find((i) => i.company) || {}, i = Object.keys(own).length ? own : { company: other.company };
  const field = ([key, label, kind, more]) => (kind === 'person' ? `<fieldset class="pers"><legend>${label}</legend><input data-n="${key}.name" placeholder="Họ và tên" value="${esc(i[key]?.name || '')}"><input data-n="${key}.role" placeholder="Chức danh" value="${esc(i[key]?.role || '')}"><input data-n="${key}.date" placeholder="Ngày" value="${esc(i[key]?.date || '')}"></fieldset>` : kind === 'long' ? `<label class="wide">${label}<textarea data-n="${key}" rows="3" placeholder="${esc(more || '')}">${esc(i[key] || '')}</textarea></label>` : kind === 'list' ? `<label>${label}<select data-n="${key}">${optList([['', '(chưa ghi)'], ...more.map((v) => [v, v])], i[key] || '')}</select></label>` : `<label>${label}<input data-n="${key}" placeholder="${esc(more || '')}" value="${esc(i[key] || '')}"${kind === 'number' ? ' inputmode="numeric"' : ''}></label>`);
  const box = openDialog('Thông tin tài liệu: ' + sh.title, `<div class="dinfo">${Core.INFO.map(field).join('')}</div><div id="nMsg" class="hint err"></div><div class="xfoot"><span class="hint" style="margin:0 auto 0 0">Ô để trống thì không in ra.</span><button type="button" id="nGo" class="primary">Lưu thông tin</button></div>`, 760);
  box.querySelector('#nGo').onclick = () => {
    const v = {}; box.querySelectorAll('[data-n]').forEach((el) => { const [a, b] = el.dataset.n.split('.'), t = el.value.trim(); if (b) (v[a] ||= {})[b] = t; else v[a] = t; }); const bad = [['effective', 'Ngày hiệu lực']].find(([a]) => v[a] && !Core.readDate(v[a])); if (bad) { box.querySelector('#nMsg').textContent = bad[1] + ' cần ghi dạng ngày/tháng/năm, ví dụ 01/02/2027.'; return; }
    const info = Core.cleanInfo(v); box.close(); k.change((d) => { if (info) d.info = info; else delete d.info; }); say('Đã lưu thông tin tài liệu.');
  }; box.querySelector('[data-n]').focus();
}

// ---------- Excel and Word ----------
function tablesOfSheets(idxs) {   // the tables of the chosen tabs; names carry the tab when there are several
  storeSheet(); const list = [], warn = []; for (const i of idxs) { const sh = P.sheets[i], k = kindOf(sh.kind); let t = []; try { t = k.tables ? k.tables(clone(sh.data), sh.title).filter((q) => q.rows.length) : []; } catch (e) { warn.push('Tab "' + sh.title + '" không xuất được: ' + e.message + '.'); continue; } if (!t.length) warn.push('Tab "' + sh.title + '" không có bảng số liệu.'); for (const q of t) list.push(idxs.length > 1 ? { ...q, name: sh.title.slice(0, 16).trim() + ' - ' + q.name } : q); } return { list, warn };
}
function exportTables(idxs) {
  const { list, warn } = tablesOfSheets(idxs); if (!list.length) { say(warn.join(' ') || 'Không có bảng nào để xuất', true); return false; }
  downloadBlob(slugT(idxs.length > 1 ? P.name : P.sheets[idxs[0]].title) + '.xlsx', new Blob([Core.xlsxBytes(list)], { type: XLSX_TYPE })); say('Đã xuất tệp Excel gồm ' + list.length + ' trang tính. ' + warn.join(' '), !!warn.length); return true;
}
async function wordOf(idxs) {   // {bytes, warn}: every tab is a chapter with its picture
  storeSheet(); const items = [], warn = [], names = Object.fromEntries(P.sheets.filter((s) => s.kind === 'erd').flatMap((s) => (s.data.entities || []).map((t) => [t.id, t.label || t.id])));
  for (const i of idxs) {
    const sh = P.sheets[i], k = kindOf(sh.kind), data = clone(sh.data), it = { title: sh.title, kind: sh.kind, data, pictures: [] }; try { for (const pg of await k.pages(clone(data), { pool: P.sheets, trail: [sh.title] })) it.pictures.push({ name: pg.name, w: pg.w, h: pg.h, png: await svgToPng(pg, Math.min(3, 4200 / pg.w, 4200 / pg.h)) }); } catch (e) { warn.push('Chưa vẽ được hình của tab "' + sh.title + '": ' + e.message + '.'); }
    it.picture = it.pictures[0]; if (it.pictures.length === 1) it.pictures[0].name = ''; if (sh.kind !== 'flow' && sh.kind !== 'erd' && k.tables) try { it.tables = k.tables(data, sh.title); } catch (e) { it.tables = []; } items.push(it);
  } return { bytes: Core.wordBytes(items, { title: idxs.length > 1 ? P.name : items[0].title, names }), warn };
}

// ---------- the steps of a flow in numbers ----------
function statsPart(host) {
  const draw = () => {
    const st = Core.flowStats(S), codes = Core.stepCodes(S), T = (h) => Core.hoursText(h) || '0', top = Math.max(...st.lanes.map((l) => (st.time ? l.hours : l.steps)), 1e-9), card = (n, t, more = '') => `<div><b>${esc(String(n))}</b><span>${esc(t)}</span>${more}</div>`;
    host.innerHTML = `<div class="fst"><div class="fstc">${card(S.steps.length, 'bước')}${card(S.steps.filter((s) => s.shape === 'decision').length, 'bước quyết định')}${card(st.handoffs, 'lần chuyển việc giữa các bộ phận')}${st.time ? card(T(st.hours), 'tổng thời gian các bước') + card(T(st.longest.hours), 'từ bước đầu đến bước cuối, theo đường dài nhất', '<button type="button" id="stWay" class="mini">Chọn các bước này</button>') : ''}</div>
      <table><thead><tr><th>Bộ phận</th><th>Số bước</th><th>Quyết định</th>${st.time ? '<th>Thời gian</th>' : ''}<th class="barh">${st.time ? 'Tỷ trọng thời gian' : 'Tỷ trọng số bước'}</th></tr></thead><tbody>${st.lanes.map((l) => `<tr><td>${esc(l.label)}</td><td>${l.steps}</td><td>${l.decisions || ''}</td>${st.time ? `<td>${esc(l.hours ? T(l.hours) : '')}</td>` : ''}<td><i style="width:${Math.round(((st.time ? l.hours : l.steps) / top) * 100)}%"></i></td></tr>`).join('')}</tbody></table>
      <p class="hint">${st.time ? 'Một ngày làm việc tính 8 giờ, một tuần 5 ngày. Khoảng thời gian như "2 đến 3 ngày" lấy số lớn; các lần trả lại không tính.' + (st.unread.length ? ' Chưa tính được bước ' + esc(st.unread.map((id) => codes[id]).join(', ')) + ' vì không ghi số phút, giờ hoặc ngày.' : '') : 'Thêm cột phụ tên "Thời gian" và ghi dạng 30 phút, 4 giờ, 2 ngày để tính thời gian của từng bộ phận.'}</p></div>`;
    if ($('stWay')) $('stWay').onclick = () => selectSteps(st.longest.ids);
  }; draw(); return { draw };
}

// ---------- Mermaid ----------
function openMermaid(text) {   // code written by an assistant or kept in a README, as a diagram that can be edited
  const box = openDialog('Tạo sơ đồ từ mã Mermaid', `<p class="hint">Dán mã Mermaid, ví dụ phần mã do Claude, ChatGPT hoặc tệp README cung cấp. Đọc được: lưu đồ, trình tự, bảng CSDL, lớp, trạng thái, sơ đồ tư duy, Gantt, biểu đồ tròn, dòng thời gian.</p><div class="mmg"><textarea id="mmT" spellcheck="false" aria-label="Mã Mermaid" placeholder="flowchart TD&#10;  A[Nhận đơn] --> B{Còn hàng?}&#10;  B -->|Có| C[Xuất kho]&#10;  B -->|Không| D[Đặt mua]"></textarea><div id="mmV" class="mmv"></div></div><div id="mmS" class="hint"></div><div class="xfoot"><button type="button" id="mmF">Chọn tệp…</button><button type="button" id="mmGo" class="primary" disabled>Tạo sơ đồ</button></div>`, 980);
  const q = (s) => box.querySelector(s); let got = null, turn = 0, wait = 0;
  const read = async () => {
    const my = ++turn, code = q('#mmT').value; got = null; q('#mmGo').disabled = true; q('#mmS').className = 'hint'; if (!code.trim()) { q('#mmV').innerHTML = ''; q('#mmS').textContent = ''; return; }
    try {
      const r = Core.readMermaid(code), [pg] = await kindOf(r.kind).pages(await kindOf(r.kind).read(clone(r.data)), { bare: true, pad: 12 }); if (my !== turn) return; got = r; q('#mmGo').disabled = false;
      q('#mmV').innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${esc(pg.vb)}" preserveAspectRatio="xMidYMid meet" font-family="${esc(pg.font)}">${Core.scopeIds(pg.inner, 'mm' + my + '-')}</svg>`; q('#mmS').textContent = r.what + '.' + (r.skipped.length ? ' Bỏ qua ' + r.skipped.length + ' dòng chưa hiểu: ' + r.skipped.slice(0, 3).join('; ') : '');
    } catch (e) { if (my === turn) { q('#mmV').innerHTML = ''; q('#mmS').textContent = upFirst(e.message); q('#mmS').className = 'hint err'; } }
  };
  q('#mmT').oninput = () => { clearTimeout(wait); wait = setTimeout(read, 260); }; q('#mmF').onclick = () => pickFile('.mmd,.mermaid,.md,.txt', async (f) => { q('#mmT').value = await f.text(); read(); });
  q('#mmGo').onclick = async () => { if (!got) return; const r = got; box.close(); await newSheetFor(r.kind, await kindOf(r.kind).read(r.data), r.title); if (tab === 'erd') autoArrange(); }; if (text) { q('#mmT').value = text; read(); } q('#mmT').focus();
}
