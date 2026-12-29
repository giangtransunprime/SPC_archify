/* Home (recent projects), files on disk, the version browser, two windows side by side, the show and hide state of the
   side panels, and drawing on top of a diagram. The last pane: it starts the app with projectBoot(). */
const ICONS = { cloud: '<path d="M7 18a4.5 4.5 0 0 1-.6-8.96A6 6 0 0 1 18 10.5a3.8 3.8 0 0 1-.5 7.5z"/>', book: '<path d="M12 6c-2-1.5-5-2-8-2v14c3 0 6 .5 8 2 2-1.5 5-2 8-2V4c-3 0-6 .5-8 2z"/><path d="M12 6v14"/>', clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>', pin: '<path d="M12 17v5M9 3h6l-1 6 3 3H7l3-3z"/>', folder: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>', file: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/>', grid: '<rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="4" width="7" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="7" rx="1.5"/><rect x="13" y="13" width="7" height="7" rx="1.5"/>', search: '<circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4-4"/>', check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>', dots: '<circle cx="5" cy="12" r="1.2"/><circle cx="12" cy="12" r="1.2"/><circle cx="19" cy="12" r="1.2"/>', arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>', dot: '<circle cx="12" cy="12" r="5" fill="currentColor"/>', sbl: '<rect x="3.5" y="5" width="17" height="14" rx="2.5"/><path d="M9.5 5v14"/>', sbr: '<rect x="3.5" y="5" width="17" height="14" rx="2.5"/><path d="M14.5 5v14"/>' };
const ic = (n, c) => `<svg class="ic${c ? ' ' + c : ''}" viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[n] || ''}</svg>`;
const fmtWhen = (t) => {
  const d = new Date(t), now = new Date(), hm = d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }), day = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  if (day(d) === day(now)) return 'Hôm nay ' + hm; if (day(d) === day(now) - 86400000) return 'Hôm qua ' + hm;
  return d.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: d.getFullYear() === now.getFullYear() ? undefined : 'numeric' }) + ' ' + hm;
};

// ---------- comparing two states of a project ----------
function diffSheet(a, b) {   // a = older, b = newer (either may be null)
  const k = kindOf((b || a).kind), items = (s) => { try { return s ? k.items(s.data || {}) : []; } catch (e) { return []; } }, map = (s) => new Map(items(s).map((x) => [x[0] + ':' + x[1], x])), ia = map(a), ib = map(b), name = (s, x) => { try { return k.nameOf(s.data, x[0], x[1]) || x[1]; } catch (e) { return x[1]; } }, r = { add: [], del: [], mod: [], sh: b || a, nouns: kindInfo(b || a).nouns };
  for (const [key, x] of ib) { const o = ia.get(key); if (!o) r.add.push([x[0], name(b, x)]); else if (o[2] !== x[2]) r.mod.push([x[0], name(b, x)]); }
  for (const [key, x] of ia) if (!ib.has(key)) r.del.push([x[0], name(a, x)]);
  return r;
}
function diffProject(oldS, newS) {   // tabs matched by id, then by kind and title
  const used = new Set(), res = [];
  for (const n of newS) { const o = oldS.find((x) => !used.has(x) && x.id && x.id === n.id) || oldS.find((x) => !used.has(x) && x.kind === n.kind && x.title === n.title); if (o) used.add(o); res.push({ title: n.title, state: o ? 'same' : 'new', ...diffSheet(o || null, n) }); }
  for (const o of oldS) if (!used.has(o)) res.push({ title: o.title, state: 'gone', ...diffSheet(o, null) });
  return res;
}
function diffSummary(diff) {
  const count = (key) => { const m = new Map(); for (const d of diff) for (const x of d[key]) { const n = d.nouns[x[0]] || 'mục'; m.set(n, (m.get(n) || 0) + 1); } return m; }, text = (m) => (m.size === 1 ? [...m].map(([n, c]) => c + ' ' + n)[0] : [...m.values()].reduce((a, b) => a + b, 0) + ' mục');
  const add = count('add'), del = count('del'), mod = diff.reduce((n, d) => n + d.mod.length, 0), tabs = diff.filter((d) => d.state !== 'same').length, parts = [];
  if (add.size) parts.push('+' + text(add)); if (del.size) parts.push('−' + text(del)); if (mod) parts.push('sửa ' + mod + ' mục'); if (tabs) parts.push(tabs + ' tab đổi');
  return parts.length ? parts.join(', ') : 'không đổi';
}
const indexOf = (p) => ({ id: p.id, name: p.name, updated: p.updated, tabs: p.sheets.map((s) => [s.kind, s.title, kindInfo(s).label]), file: p.file || null, fileName: p.fileName || '', pinned: !!p.pinned, dirty: !!p.file && behindFile(p) });

// ---------- the project file on disk ----------
/* fileHash  text of the file when it was last read or written, to notice a change made elsewhere
   fileClean the project text at that moment, to know whether the app holds newer work (looking at another tab is not a change)
   Both are needed: another program may write the same project with other spacing. */
const fileBridge = () => window.webkit?.messageHandlers?.spcFile, nativeFiles = () => !!fileBridge(), fileCall = (m) => fileBridge().postMessage(m);
const fileSlug = (p) => p.fileName || (slugT(p.name) || 'du-an') + '.spcproj.json', shortPath = (f) => String(f || '').split('/').pop();
const contentHash = (p) => hashText(projectFileText({ ...p, active: 0 }));
const behindFile = (p) => !!p.fileHash && (p.fileClean ? contentHash(p) !== p.fileClean : hashText(projectFileText(p)) !== p.fileHash);
function fileMark() { const b = !!P && behindFile(P); $('pSave').classList.toggle('behind', b); $('pSave').title = (b ? 'Tệp ' + fileLabel(P) + ' chưa có các thay đổi mới nhất. ' : '') + 'Lưu ra tệp (Cmd hoặc Ctrl + S), mỗi lần lưu tạo một phiên bản'; }
const linkFile = (p, r) => Object.assign(p, r, { fileSeenHash: r.fileHash, fileMissing: false, diskText: null });
async function keepProject() { pSaved = ''; await projectSave(); }   // also stores what the snapshot leaves out: the file link, the pin
let gdQuiet = false;   // the last quiet write failed and the person was told
async function writeToDisk(saveAs, versionName, pin, quiet) {   // saveAs: true or 'drive' for a new file; quiet: written by itself, no version and no message
  if (!quiet) { commitField(); closeInline(true); } storeSheet(); const p = P, text = projectFileText(p), hash = hashText(text), clean = contentHash(p);   // taken now: what is typed while the file is being written still has to go out
  try {
    if (saveAs === 'drive') { linkFile(p, { ...(await driveSaveNew(p, text)), fileHash: hash, fileClean: clean }); }
    else if (!nativeFiles() && (saveAs || !isDrive(p))) { const name = fileSlug(p), sent = save(name, text, 'application/json'); if (sent && !(await sent)) return false; p.fileHash = hash; p.fileClean = clean; if (coarse.matches) p.fileName = name; }
    else if (!p.file || saveAs) { const r = await fileCall({ op: 'saveAs', name: fileSlug(p), text }); if (!r) return false; linkFile(p, { file: r.path, fileMtime: r.mtime, fileHash: hash, fileClean: clean }); }
    else {
      const disk = await diskCall(p, { op: 'read', path: p.file }), now = disk?.text ? hashText(disk.text) : '';
      if (now && now !== p.fileHash && now !== hash && now !== p.fileSeenHash) { p.diskText = disk.text; p.fileDiskHash = now; p.fileMtime = disk.mtime; if (p !== P) return false; if (quiet) showFileBanner('changed'); else askClash(versionName, pin); return false; }
      if (quiet && (p !== P || typing() || inlineBox)) { driveSoon(); return false; }
      const mt = await diskCall(p, { op: 'write', path: p.file, text }); linkFile(p, { fileMtime: mt, fileHash: hash, fileClean: clean });
    }
  } catch (e) { if (e?.login) { gdWarned = false; driveNote(); return false; } if (!quiet || !gdQuiet) say((isDrive(p) || saveAs === 'drive' ? 'Chưa lưu được lên Google Drive: ' : 'Chưa ghi được tệp: ') + (e?.message || e), true); if (quiet) { gdQuiet = true; driveSoon(30000); } return false; }
  if (quiet) { gdQuiet = false; if (p === P) { await keepProject(); fileMark(); } else { const b = bodyOf(p); await kv.set('p:' + p.id, b); await kv.set('i:' + p.id, indexOf(b)); } return true; }
  if (p !== P) return true;
  const key = await createVersion(versionName || null, false, 'save', pin); p.persisted = true; await keepProject(); hideFileBanner(); fileMark();
  const info = key ? await kv.get('vi:' + key) : null; say((p.file ? 'Đã lưu ' + fileLabel(p) + (isDrive(p) ? ' lên Google Drive' : '') : coarse.matches ? 'Đã lưu ' + p.fileName : 'Đã lưu dự án vào thư mục Tải về') + (info?.sum && info.sum !== 'không đổi' ? ' · ' + info.sum : ''));
  return true;
}
function askClash(versionName, pin) {   // the file was changed elsewhere since it was read: nothing is overwritten without asking
  const box = openDialog('Tệp trên ' + whereOf(P) + ' đã thay đổi', `<p style="margin:0 0 6px;line-height:1.5"><b>${esc(fileLabel(P))}</b> vừa được ${P.fileBy ? esc(P.fileBy) + ' sửa' : 'sửa ở nơi khác'} sau lần lưu trước. Chưa ghi gì vào tệp.</p><div class="xfoot"><button type="button" data-a="cmp">So sánh</button><button type="button" data-a="as">Lưu thành tệp khác…</button><button type="button" data-a="load">Lấy bản trên ${whereOf(P)}</button><button type="button" data-a="over" class="primary">Ghi đè bằng bản của tôi</button></div>`, 620);
  const on = (a, fn) => { box.querySelector(`[data-a=${a}]`).onclick = fn; };
  on('cmp', compareWithDisk); on('as', () => { box.close(); spcSaveAs(); }); on('load', () => { box.close(); reloadFromDisk(P.diskText); }); on('over', () => { box.close(); P.fileSeenHash = P.fileDiskHash; writeToDisk(false, versionName, pin); });
}
function saveSheetDialog(saveAs) {
  storeSheet(); const first = saveAs || !P.file, cloud = first && !!gdConf(); if (cloud) driveReady().catch(() => {});
  const box = openDialog(first ? 'Lưu "' + P.name + '"' : 'Lưu vào ' + fileLabel(P), `
    <div class="sv"><div class="svrow"><span class="svl">Vị trí</span><span class="svv">${cloud ? '<select id="vAt" aria-label="Vị trí"><option value="drive">Google Drive</option><option value="file">Tệp trên máy này</option></select>' : !first ? esc(isDrive(P) ? 'Google Drive: ' + fileLabel(P) : P.file) : nativeFiles() || coarse.matches ? 'Chọn ở bước tiếp theo' : 'Thư mục Tải về của trình duyệt'}</span></div>
    <label class="svl" for="vName">Tên phiên bản (không bắt buộc)</label><input id="vName" type="text" placeholder="Ví dụ: Bản gửi khách duyệt">
    <label class="svck"><input id="vPin" type="checkbox"> Ghim phiên bản này, giữ mãi</label>
    <p class="svnote">Mỗi lần lưu tạo một phiên bản kèm tóm tắt thay đổi. Giữ ${AUTO_KEEP} phiên bản tự động và ${SAVE_KEEP} phiên bản lưu gần nhất; phiên bản có tên hoặc được ghim giữ mãi.</p></div>
    <div class="xfoot"><button type="button" id="vNo">Hủy</button><button type="button" id="vGo" class="primary">Lưu</button></div>`, 460), name = box.querySelector('#vName');
  const go = async () => { const n = name.value.trim(), pin = box.querySelector('#vPin').checked, drive = box.querySelector('#vAt')?.value === 'drive', signed = drive ? driveLogin() : null; if (drive) { try { await signed; } catch (e) { driveOops('Chưa kết nối được', e); return; } } box.close(); await writeToDisk(drive ? 'drive' : saveAs, n, pin); };
  box.querySelector('#vNo').onclick = box.close; box.querySelector('#vGo').onclick = go; name.onkeydown = (ev) => { if (ev.key === 'Enter' && !ev.isComposing) { ev.preventDefault(); go(); } }; name.focus();
}
async function spcSave() { if (!P) return; if (P.file && reachable(P) && !P.fileRO) { if (isDrive(P) && !gdLive()) { try { await driveLogin(); } catch (e) { driveOops('Chưa kết nối được', e); return; } } await writeToDisk(false); } else saveSheetDialog(!!P.file); }
async function spcSaveAs() { if (P) saveSheetDialog(true); }

// ---------- opening files, several at once ----------
let opening = Promise.resolve();   // one batch at a time: files opened from Finder can arrive together
const openEntries = (list, asTabs) => (opening = opening.then(() => openNow(list, asTabs)).catch((e) => say('Không mở được tệp: ' + e.message, true)));
async function linkedProject(e) {   // the project this app already keeps for that file
  const phone = !e.path && coarse.matches && /\.json$/i.test(e.name); if (!e.path && !phone) return null; if (P) await projectSave();
  for (const k of await kv.keys('i:')) {
    const ix = await kv.get(k); if (!ix || (phone ? ix.fileName !== e.name : ix.file !== e.path)) continue; const p = await kv.get('p:' + ix.id); if (!p) continue; p.persisted = true;
    return { p, disk: hashText(e.text) === p.fileHash ? 'same' : behindFile(p) ? 'clash' : 'newer' };
  }
  return null;
}
const bytesOf = (b64) => Uint8Array.from(atob(b64 || ''), (c) => c.charCodeAt(0));
async function openNow(list, asTabs) {
  list = list.map((e) => (/\.(png|svg)$/i.test(e.name) ? { ...e, path: null, text: e.text ?? Core.unpackPng(bytesOf(e.b64)) } : e));   // a picture is read, never written back
  const lists = list.filter((e) => isTableFile(e.name)), made = [], parts = [], bad = []; list = list.filter((e) => !isTableFile(e.name));
  if (lists.length) { const e = lists[0]; await openTableFile(e.file || { name: e.name, arrayBuffer: async () => bytesOf(e.b64).buffer }); if (lists.length > 1) say('Mỗi lần đọc một bảng: đã mở "' + e.name + '" trước.'); if (!list.length) return; }
  for (const e of list) {
    try {
      const have = await linkedProject(e); if (have) { made.push({ ...have, text: e.text }); continue; }
      const r = await readFile(e.name, e.text);
      if (r.project) { if (!e.path && coarse.matches) Object.assign(r.project, { fileName: e.name, fileHash: hashText(e.text), fileClean: contentHash(r.project) }); if (e.path) linkFile(r.project, { file: e.path, fileMtime: e.mtime || 0, fileHash: hashText(e.text) }); if (isDrive(r.project)) Object.assign(r.project, { fileName: e.name, fileRO: !e.canEdit }); made.push({ p: r.project, disk: 'new' }); } else parts.push({ ...r, path: e.path });
    } catch (err) { bad.push(e.name + ': ' + err.message); }
  }
  if (asTabs && !made.length) for (const t of parts) addSheet(t.kind, t.data, t.title); else for (const t of parts) made.push({ p: makeProject(t.title, [makeSheet(t.kind, t.data, t.title)], { source: t.path || null }), disk: 'new' });
  if (made.length) {
    hideStart(); const first = made[0]; await beginProject(first.p, true); if (first.disk === 'new' && P.file) { P.fileClean = contentHash(P); await keepProject(); }
    if (first.disk === 'newer') await reloadFromDisk(first.text, true); else if (first.disk === 'clash' && !P.file) { const q = importProject(JSON.parse(first.text), ''); q.name += ' (bản trong tệp)'; Object.assign(q, { fileHash: '', fileClean: '' }); await beginProject(q, true); say('Dự án này đã sửa ở cả hai nơi. Bản trong tệp được mở riêng, bản cũ còn trong Trang chủ.', true); } else if (first.disk === 'clash') { P.diskText = first.text; P.fileDiskHash = hashText(first.text); showFileBanner('changed'); }
    for (const m of made.slice(1)) if (m.disk === 'new') { m.p.persisted = true; await kv.set('p:' + m.p.id, bodyOf(m.p)); await kv.set('i:' + m.p.id, indexOf(m.p)); }
    if (made.length > 1) await openSplitWith(made[1].p); if (made.length > 2) say('Đã mở ' + made.length + ' dự án. Hai dự án đầu ở hai khung, các dự án khác có trong Trang chủ.');
  } else if (parts.length) { hideStart(); say(parts.length > 1 ? 'Đã mở ' + parts.length + ' tệp thành tab mới' : 'Đã mở "' + parts[0].title + '" thành tab mới'); }
  if (bad.length) say('Không mở được ' + bad.join('; '), true);
}
async function spcOpenFiles() {   // from Trang chủ a file opens as a project, inside a project a diagram file becomes a tab
  const asTabs = $('start').hidden; if (!nativeFiles()) { $('fLoad').click(); return; }
  try { const list = await fileCall({ op: 'open' }); if (list && list.length) await openEntries(list, asTabs); } catch (e) { say('Không mở được tệp: ' + (e?.message || e), true); }
}
const entryOf = async (f) => (isTableFile(f.name) ? { name: f.name, file: f, path: null } : /\.png$/i.test(f.name) ? { name: f.name, text: Core.unpackPng(new Uint8Array(await f.arrayBuffer())), path: null } : { name: f.name, text: await f.text(), path: null });   // Excel files are not text
$('fLoad').onchange = async (ev) => { const files = [...ev.target.files], asTabs = $('start').hidden; ev.target.value = ''; if (files.length) await openEntries(await Promise.all(files.map(entryOf)), asTabs); };

// ---------- the file was changed outside the app ----------
function hideFileBanner() { $('fileBanner').hidden = true; }
async function fileWatchTick(force) {
  const p = P; if (!p || !p.file || !reachable(p)) return; if (isDrive(p)) { if (!gdLive() || document.hidden || (!force && Date.now() - gdLook < GD_POLL_MS)) { if (gdToken && !gdLive()) driveNote(); return; } gdLook = Date.now(); }
  try {
    const ro = p.fileRO, mt = await diskCall(p, { op: 'stat', path: p.file }); if (p !== P) return;
    if (mt < 0) { if (!p.fileMissing) { p.fileMissing = true; showFileBanner('missing'); } return; } if (p.fileMissing) { p.fileMissing = false; hideFileBanner(); } if (ro !== p.fileRO) driveNote();
    if (!force && mt === p.fileMtime) return; const r = await diskCall(p, { op: 'read', path: p.file }); if (!r || !r.text || p !== P) return; p.fileMtime = r.mtime;
    const h = hashText(r.text); if (h === p.fileHash || h === p.fileSeenHash) return; storeSheet(); p.diskText = r.text; p.fileDiskHash = h;
    if (!behindFile(p) && !typing() && !inlineBox) await reloadFromDisk(r.text, true); else showFileBanner('changed');
  } catch (e) { /* the next tick tries again */ }
}
function keepIds(old, now) { const free = [...old]; for (const s of now) { const i = free.findIndex((o) => o.kind === s.kind && sameTitle(o.title, s.title)); if (i >= 0) s.id = free.splice(i, 1)[0].id; } }   // tabs keep their id by name, so the view, the links and the version history follow them
async function replaceProject(q, label) {   // other content for the open project; the state before it becomes a version
  const p = P; storeSheet(); const cur = p.sheets[p.active]?.title; await createVersion(label, true); if (p !== P) return false; keepIds(p.sheets, q.sheets);
  for (const id of Object.keys(PH)) PH[id] = { h: [], f: [], v: PH[id].v }; const at = q.sheets.findIndex((s) => sameTitle(s.title, cur));
  p.name = q.name || p.name; p.sheets = q.sheets; p.active = at >= 0 ? at : q.active; loadSheet(p.sheets[p.active]); storeSheet(); drawDocTabs(); return true;
}
async function reloadFromDisk(text, auto) {
  const p = P; let q; try { q = importProject(JSON.parse(text), p.file); } catch (e) { say('Không đọc được tệp trên đĩa: ' + e.message, true); return; }
  storeSheet(); const before = p.sheets.map((s) => ({ ...s })); if (!(await replaceProject(q, 'Trước khi tải lại từ đĩa'))) return;
  linkFile(p, { fileHash: hashText(text), fileClean: contentHash(p) }); drawDocTabs(); await keepProject(); hideFileBanner();
  say(auto ? fileLabel(p) + (p.file ? ' vừa được sửa ở nơi khác, đã nạp bản mới.' : ' mới hơn bản trong ứng dụng, đã nạp bản mới.') : 'Đã tải lại từ đĩa. Bản trước đó giữ trong Phiên bản.', false, ['Xem thay đổi', () => openCompareDialog('Trước đó', before, 'Bản mới', p.sheets)]);
}
const compareWithDisk = () => { try { storeSheet(); openCompareDialog('Bản trong ứng dụng', P.sheets, 'Tệp trên đĩa', importProject(JSON.parse(P.diskText), '').sheets.map((s) => ({ ...s, id: '' }))); } catch (e) { say('Không đọc được tệp trên đĩa: ' + e.message, true); } };
function showFileBanner(kind) {
  const b = $('fileBanner'); b.hidden = false; delete b.dataset.gd; const name = fileLabel(P), on = (id, fn) => { b.querySelector(id).onclick = fn; };
  if (kind === 'missing') { b.innerHTML = `<span><b>${esc(name)}</b> không còn ở vị trí cũ. Dự án vẫn được giữ trong ứng dụng.</span><span><button type="button" id="fbAs">Lưu thành…</button><button type="button" id="fbNo">Bỏ qua</button></span>`; on('#fbAs', () => { hideFileBanner(); spcSaveAs(); }); on('#fbNo', hideFileBanner); return; }
  b.innerHTML = `<span><b>${esc(name)}</b> vừa được ${P.fileBy ? esc(P.fileBy) + ' sửa' : 'sửa ở nơi khác'}.${behindFile(P) ? ' Trong ứng dụng cũng có thay đổi chưa lưu vào tệp.' : ''}</span><span><button type="button" id="fbCmp">So sánh</button><button type="button" id="fbLoad" class="primary">Lấy bản trên ${whereOf(P)}</button><button type="button" id="fbKeep">Giữ bản của tôi</button></span>`;
  on('#fbCmp', compareWithDisk); on('#fbLoad', () => reloadFromDisk(P.diskText)); on('#fbKeep', () => { P.fileSeenHash = P.fileDiskHash; hideFileBanner(); keepProject(); say('Giữ bản của bạn. Lần lưu sau sẽ ghi đè tệp trên ' + whereOf(P) + '.'); driveSoon(); });
}
setInterval(() => fileWatchTick(false), 3000);

// ---------- comparing ----------
const diffLines = (d, sign) => [...d.add.map((x) => ['ad', sign[0], x]), ...d.del.map((x) => ['rm', sign[1], x]), ...d.mod.map((x) => ['md', '~', x])].map(([c, s, x]) => `<div class="cl ${c}"><b>${s}</b><span>${esc(x[1])}</span><em>${esc(d.nouns[x[0]] || '')}</em></div>`);
const diffBlock = (d, lines, badge, max) => `<div class="cg"><div class="cgt">${kindMark(d.sh)}${esc(d.title)}${badge ? ` <span class="badge">${badge}</span>` : ''}</div>${lines.length ? lines.slice(0, max).join('') + (lines.length > max ? `<div class="cl"><b></b><span>và ${lines.length - max} mục khác</span></div>` : '') : '<div class="cl none">Giống nhau</div>'}</div>`;
function openCompareDialog(nameA, sheetsA, nameB, sheetsB) {
  const diff = diffProject(sheetsA, sheetsB);
  openDialog('So sánh', `<div class="cmphead"><span>${esc(nameA)}</span>${ic('arrow')}<span>${esc(nameB)}</span></div><p class="svnote" style="margin:0 0 10px">Tóm tắt: ${esc(diffSummary(diff))}. Dấu + là có thêm ở bên phải, − là bên phải thiếu, ~ là khác nội dung.</p><div class="cgs">${diff.map((d) => diffBlock(d, diffLines(d, '+−'), d.state === 'new' ? 'chỉ ở bên phải' : d.state === 'gone' ? 'chỉ ở bên trái' : '', 60)).join('')}</div>`, 600);
}

// ---------- the version browser ----------
async function openVersionBrowser(pid) {
  pid = pid || P.id; const live = !!P && pid === P.id; let name, cur;
  if (live) { commitField(); storeSheet(); name = P.name; cur = P.sheets.map((s) => ({ ...s })); } else { const b = await kv.get('p:' + pid); if (!b) { say('Không đọc được dự án', true); return; } name = b.name; cur = b.sheets; }
  let vers = await listVersionsOf(pid), idx = 0, view = 'now', at = 0, turn = 0; const box = openDialog(name, '<div id="vbw"></div>', 940); box.classList.add('vbox');
  const draw = async () => {
    const my = ++turn, snap = idx ? await kv.get('v:' + vers[idx - 1].key) : null; if (my !== turn) return; const v = idx ? vers[idx - 1] : null, old = snap ? snap.sheets : cur, diff = diffProject(old, cur), list = view === 'now' ? cur : old; at = Math.min(at, Math.max(0, list.length - 1)); const shown = list[at], title = v ? v.label || 'Phiên bản' : 'Hiện tại';
    const changed = diff.filter((d) => d.state !== 'same' || d.add.length + d.del.length + d.mod.length).map((d) => diffBlock(d, diffLines({ ...d, add: d.del, del: d.add }, '+−'), d.state === 'new' ? 'chưa có ở bản này' : d.state === 'gone' ? 'chỉ có ở bản này' : '', 40)).join('') || '<div class="cl none">Giống bản hiện tại.</div>';
    const rail = [`<button type="button" class="rv${idx ? '' : ' on'}" data-i="0">Hiện tại<small>bản đang làm</small></button>`, ...vers.map((x, i) => `<button type="button" class="rv${idx === i + 1 ? ' on' : ''}" data-i="${i + 1}">${x.pinned ? ic('pin') + ' ' : ''}${esc(x.label || 'Phiên bản')}<small>${esc(fmtWhen(x.at))}${x.sum ? ' · ' + esc(x.sum) : ''}</small></button>`)].join(''), w = box.querySelector('#vbw'), top = w.querySelector('.vbrail')?.scrollTop || 0;
    w.innerHTML = `<div class="vbhead"><div><div class="vbt">${esc(title)}</div><div class="vbs">${v ? esc(fmtWhen(v.at)) + (v.sum ? ' · ' + esc(v.sum) : '') : vers.length + ' phiên bản đã lưu'}</div></div><div class="seg3">${[['old', 'Bản này'], ['diff', 'So với hiện tại'], ['now', 'Hiện tại']].map(([k, t]) => `<button type="button" data-m="${k}"${view === k ? ' class="on"' : ''}${!idx && k !== 'now' ? ' disabled' : ''}>${t}</button>`).join('')}</div></div>
      <div class="vbmain"><div class="vbl">${view === 'diff' ? `<p class="svnote" style="margin:0 0 8px">Dấu + là có ở bản này mà bản hiện tại không còn, − là bản này chưa có, ~ là khác nội dung.</p><div class="vbchg">${changed}</div>` : `<div class="chips">${list.map((s, i) => `<button type="button" class="chipb${i === at ? ' on' : ''}" data-s="${i}">${kindMark(s)} ${esc(s.title)}</button>`).join('')}</div><div class="vbprev"></div>`}</div><div class="vbrail">${rail}</div></div>
      <div class="vbfoot"><span class="svnote">Khôi phục không xóa gì: bản hiện tại được lưu thành một phiên bản trước.</span><span class="vbacts">${idx ? `<button type="button" data-a="pin">${v.pinned ? 'Bỏ ghim' : 'Đặt tên, ghim…'}</button><button type="button" data-a="del">Xóa</button><button type="button" data-a="copy">Mở thành tab</button><button type="button" data-a="side">Mở ở khung phải</button><button type="button" data-a="dup">Thành dự án mới</button><button type="button" data-a="restore" class="primary">Khôi phục</button>` : ''}</span></div>`;
    w.querySelector('.vbrail').scrollTop = top; if (shown && w.querySelector('.vbprev')) fillPic(w.querySelector('.vbprev'), shown, undefined, list); const all = (q, fn) => w.querySelectorAll(q).forEach((el) => { el.onclick = () => fn(el); });
    all('.rv', (el) => { idx = +el.dataset.i; view = !idx ? 'now' : view === 'now' ? 'old' : view; at = 0; draw(); }); all('[data-m]', (el) => { view = el.dataset.m; draw(); }); all('[data-s]', (el) => { at = +el.dataset.s; draw(); });
    const when = v ? v.label || fmtWhen(v.at) : '', copies = () => old.map((s) => makeSheet(s.kind, clone(s.data), s.title + ' · ' + when)), here = async () => { box.close(); hideStart(); if (!live) await openProject(pid); };
    const act = { pin: async () => { const k = vers[idx - 1]; if (k.pinned) k.pinned = false; else { const l = await askText('Tên phiên bản', k.label || ''); if (l === null) return; Object.assign(k, { label: l.trim() || k.label, pinned: true, named: true, auto: false }); } const { key, ...rest } = k; await kv.set('vi:' + key, rest); draw(); },
      del: async () => { if (!await askYes('Xóa phiên bản', 'Xóa phiên bản "' + when + '"? Việc này không hoàn tác được.', 'Xóa', true)) return; const k = vers[idx - 1]; await kv.del('v:' + k.key); await kv.del('vi:' + k.key); vers = await listVersionsOf(pid); idx = 0; view = 'now'; draw(); },
      copy: async () => { const c = copies(); await here(); for (const s of c) addSheet(s.kind, s.data, s.title); say('Đã mở bản cũ thành ' + c.length + ' tab mới (bản sao, sửa được).'); },
      side: async () => { const c = copies(); await here(); await openSplitWith(makeProject(name + ' · ' + when, c)); },
      dup: async () => { box.close(); hideStart(); await beginProject(makeProject(name + ' (bản sao)', old.map((s) => makeSheet(s.kind, clone(s.data), s.title))), true); say('Đã tạo dự án mới từ phiên bản này.'); },
      restore: async () => { if (!await askYes('Khôi phục phiên bản', 'Khôi phục "' + when + '"? Bản hiện tại được lưu thành một phiên bản trước.', 'Khôi phục')) return; await here(); await restoreVersion(v.key); } };
    w.querySelectorAll('[data-a]').forEach((b) => { b.onclick = act[b.dataset.a]; });
  };
  await draw();
}

// ---------- two editors side by side ----------
let splitFrame = null;
async function closeSplit() {
  const f = splitFrame; if (!f) return; splitFrame = null;
  try { const w = f.contentWindow; w.commitField(); w.closeInline(true); await w.projectSave(); } catch (e) { /* the frame never finished loading */ }
  f.remove(); document.body.classList.remove('split'); $('splitCtl').hidden = true; window.dispatchEvent(new Event('resize'));
}
async function openSplitWith(body) {
  if (!body) return; if (body.id === P.id) body = { ...clone(body), id: puid('p'), name: body.name + ' (khung phải)', persisted: false, file: null };
  await closeSplit(); hideStart(); if (nativeFiles()) try { await fileCall({ op: 'widen' }); } catch (e) { /* the window keeps its size */ }
  const f = document.createElement('iframe'); f.id = 'splitFrame'; f.title = 'Khung phải'; splitFrame = f; f.srcdoc = SRC.replace('<head>', '<head><script>window.__noStart=true;window.__embed=true;<\/script>');
  document.body.appendChild(f); document.body.classList.add('split'); $('splitCtl').hidden = false; await new Promise((res) => { f.onload = res; });
  for (let i = 0; i < 60 && !f.contentWindow.__ready; i++) await new Promise((r) => setTimeout(r, 100));
  f.contentWindow.spcLoadProject(clone(body)); window.dispatchEvent(new Event('resize')); say('Chia đôi: bên trái "' + P.name + '", bên phải "' + body.name + '". Hai nút mũi tên ở giữa chép phần đang chọn sang bên kia.');
}
const spcLoadProject = (body) => startProject(body, !body.persisted);
const spcCopyOut = () => { const k = kindOf(tab), clip = k.copy ? k.copy() : null; return clip ? { kind: tab, clip } : null; };
function spcPasteIn(m) { if (!m || m.kind !== tab || !kindOf(tab).paste) { say('Chỉ chép được giữa hai tab cùng loại sơ đồ', true); return false; } kindOf(tab).paste(m.clip); return true; }
function crossCopy(dir) {
  if (!splitFrame) return; const other = splitFrame.contentWindow, from = dir === 'right' ? window : other, to = dir === 'right' ? other : window, m = from.spcCopyOut(); if (!m) { say('Chọn hình, bước hoặc bảng ở khung nguồn trước', true); return; }
  if (to.spcPasteIn(clone(m))) say('Đã chép sang khung ' + (dir === 'right' ? 'phải' : 'trái')); else if (to !== window) say('Chỉ chép được giữa hai tab cùng loại sơ đồ', true);
}
$('scR').onclick = () => crossCopy('right'); $('scL').onclick = () => crossCopy('left'); $('scX').onclick = closeSplit; $('pSplit').onclick = () => (splitFrame ? closeSplit() : showHome('split'));

// ---------- Home ----------
let homeSel = new Set(), homeNav = 'recent', homeQuery = '', homePick = false, homeTurn = 0;
const NAVS = [['recent', 'Gần đây', 'clock'], ['pinned', 'Đã ghim', 'pin'], ['app', 'Chỉ trong ứng dụng', 'folder'], ['disk', 'Có tệp trên đĩa', 'file']];
function hideStart() { $('start').hidden = true; homePick = false; }
function showHome(how) { commitField(); closeInline(true); closeMenus(); homePick = how === 'split'; homeSel = new Set(); $('start').hidden = false; buildHome(); }
const capHtml = () => (homePick ? '<button type="button" data-c="side" class="primary">Mở ở khung phải</button>' : homeSel.size === 1 ? '<button type="button" data-c="one" class="primary">Mở</button><button type="button" data-c="side">Mở ở khung phải</button>' : '<button type="button" data-c="par" class="primary">Mở hai khung</button>' + (homeSel.size === 2 ? '<button type="button" data-c="cmp">So sánh</button>' : ''));
async function buildHome() {
  const my = ++homeTurn; if (P) await projectSave(); let list = await recentProjects(); const counts = {}, vk = await kv.keys('vi:'); for (const k of vk) { const id = k.split(':')[1]; counts[id] = (counts[id] || 0) + 1; } if (my !== homeTurn || $('start').hidden) return;
  const el = $('start'); el.classList.add('home'); el.classList.toggle('picking', homePick); const words = plainText(homeQuery).split(/\s+/).filter(Boolean), pass = (p) => (homeNav === 'pinned' ? p.pinned : homeNav === 'app' ? !p.file : homeNav === 'disk' ? !!p.file : true) && words.every((w) => plainText(p.name + ' ' + p.tabs.map((t) => t[1] + ' ' + (t[2] || '')).join(' ')).includes(w)), total = list.length;
  list = list.filter(pass); homeSel = new Set([...homeSel].filter((id) => list.some((p) => p.id === id)));
  $('startBody').innerHTML = `<div class="hm"><aside class="hs"><div class="hbrand"><i></i>SPC Flowchart</div>${NAVS.map(([k, t, i]) => `<button type="button" class="hnav${homeNav === k ? ' on' : ''}" data-n="${k}">${ic(i)}<span>${t}</span></button>`).join('')}<button type="button" class="hnav" id="hLib">${ic('grid')}<span>Kho mẫu</span></button><button type="button" class="hnav" id="hKb">${ic('book')}<span>Kho tri thức</span></button>${gdConf() ? `<button type="button" class="hnav" id="hGd">${ic('cloud')}<span>Google Drive</span></button>` : ''}${nativeFiles() ? `<button type="button" class="hnav" id="hBk">${ic('clock')}<span>Bản sao lưu</span></button>` : ''}${P && P.persisted ? `<div class="hsec">Đang mở</div><button type="button" class="hnav" id="hOpen">${ic('dot', 'dotc')}<span>${esc(P.name)}</span></button>` : ''}<div class="hver">Phiên bản ${esc(document.querySelector('.startver').textContent.replace(/^\D+/, ''))}</div></aside>
    <section class="hmain"><header class="hh"><div class="lead"><button type="button" id="hSb" class="hbtn" title="Ẩn hoặc hiện thanh bên" aria-label="Thanh bên">${ic('sbl')}</button><h1>${homePick ? 'Chọn dự án cho khung phải' : esc(NAVS.find((n) => n[0] === homeNav)[1])}</h1></div><div class="hact"><label class="hsearch">${ic('search')}<input id="hQ" placeholder="Tìm dự án, tên tab" value="${esc(homeQuery)}"></label>${homePick ? '<button type="button" id="hBack">Hủy</button>' : `<button type="button" id="hOpenF">Mở tệp…</button><button type="button" id="hNew" class="primary">Tạo sơ đồ mới</button>${P ? '<button type="button" id="hBack">Quay lại</button>' : ''}`}</div><div class="phnav">${gdConf() ? '<button type="button" id="hGd2">Google Drive</button>' : ''}${NAVS.map(([k, t]) => `<button type="button" class="${homeNav === k ? 'on' : ''}" data-n="${k}">${t}</button>`).join('')}<button type="button" id="hLib2">Kho mẫu</button><button type="button" id="hKb2">Kho tri thức</button></div></header>
    <div class="hgrid">${homePick || homeNav !== 'recent' || words.length ? '' : quickHtml()}${list.length ? list.map((p) => { const st = p.file ? (isDrive(p) ? (p.dirty ? ['warn', 'Chưa lên Google Drive'] : ['ok', 'Trên Google Drive']) : p.dirty ? ['warn', 'Chưa lưu ra tệp'] : ['ok', 'Khớp tệp trên đĩa']) : ['mute', 'Chỉ trong ứng dụng']; return `<div class="hc${homeSel.has(p.id) ? ' sel' : ''}" data-id="${esc(p.id)}" tabindex="0" role="button" aria-label="${esc(p.name)}"><div class="ht"><span class="hpic" data-pic="${esc(p.id)}"></span><button type="button" class="hck" title="Chọn" aria-label="Chọn">${ic('check')}</button><button type="button" class="hmore" title="Lệnh khác" aria-label="Lệnh khác">${ic('dots')}</button></div><div class="hn" title="${esc(p.name)}">${p.pinned ? ic('pin', 'pinc') : ''}${esc(p.name)}</div><div class="hmt" title="${esc(p.tabs.map((t) => t[1]).join(', '))}">${esc(fmtWhen(p.updated))} · ${p.tabs.length} tab</div><div class="hf"><span class="hst ${st[0]}"><i></i>${st[1]}</span><button type="button" class="hv">${counts[p.id] || 0} phiên bản</button></div></div>`; }).join('') : `<div class="hempty"><b>${total ? 'Không có dự án nào khớp' : 'Chưa có dự án nào'}</b><span>${total ? 'Thử từ khác hoặc chọn "Gần đây" ở bên trái.' : homePick ? 'Có thể mở bản sao của dự án đang làm, hoặc dự án ví dụ, ở khung phải.' : 'Bấm "Tạo sơ đồ mới" để bắt đầu, hoặc "Mở tệp…" để chọn một hay nhiều tệp.'}</span>${total ? '' : (homePick ? '<button type="button" id="hTwin" class="primary">Bản sao của dự án đang làm</button> ' : '') + '<button type="button" id="hDemo">Xem ví dụ</button>'}</div>`}</div>
    <div class="hcap" hidden><span></span><span class="hcb"></span></div></section></div>`;
  wireHome(list); syncHome(); const hm = document.querySelector('.hm'); hm.insertAdjacentHTML('beforeend', '<div class="rz" id="rzHs" title="Kéo để đổi cỡ thanh bên, nhấp đúp để về mặc định"></div>'); makeResizer($('rzHs'), hm, 'hs', 'left', 160, 340);
}
function syncHome() { const cap = document.querySelector('.hcap'); document.querySelectorAll('.hc').forEach((c) => c.classList.toggle('sel', homeSel.has(c.dataset.id))); cap.hidden = !homeSel.size; if (homeSel.size) { cap.firstElementChild.textContent = 'Đã chọn ' + homeSel.size; cap.lastElementChild.innerHTML = capHtml(); cap.querySelectorAll('[data-c]').forEach((b) => { b.onclick = () => homeDo(b.dataset.c); }); } }
async function homeDo(what) {
  const ids = [...homeSel], get = (i) => kv.get('p:' + i);
  if (what === 'one') await openFromHome(ids[0]); else if (what === 'side') await pickSide(ids[0]); else if (what === 'par') { const b = await get(ids[1]); await openFromHome(ids[0]); if (b) await openSplitWith({ ...b, persisted: true }); } else if (what === 'cmp') { const [a, b] = await Promise.all(ids.map(get)); if (a && b) openCompareDialog(a.name, a.sheets, b.name, b.sheets); }
}
async function openFromHome(id) { hideStart(); if (P && P.id === id) return; if (await openProject(id)) fileWatchTick(true); else showHome(); }
async function pickSide(id) { const b = await kv.get('p:' + id); if (!b) { say('Không đọc được dự án này', true); return; } b.persisted = true; await openSplitWith(b); }
async function editStored(id, fn) {   // rename or pin a project that may be the open one
  if (P && P.id === id) { fn(P); drawDocTabs(); await keepProject(); } else { const b = await kv.get('p:' + id); if (!b) return; fn(b); await kv.set('p:' + id, b); await kv.set('i:' + id, indexOf(b)); } buildHome();
}
function wireHome(list) {
  const root = $('startBody'), on = (id, fn) => { if ($(id)) $(id).onclick = fn; };
  root.querySelectorAll('.hnav[data-n],.phnav [data-n]').forEach((n) => { n.onclick = () => { homeNav = n.dataset.n; buildHome(); }; }); on('hLib', openLibrary); on('hLib2', openLibrary); on('hKb2', () => openKnowledge()); on('hKb', () => openKnowledge()); on('hBk', openBackups); on('hGd', openDrive); on('hGd2', openDrive); on('hOpen', hideStart); on('hBack', hideStart); on('hOpenF', spcOpenFiles); on('hNew', () => openGallery('project')); on('hSb', () => toggleUi('hs')); on('hTwin', () => { storeSheet(); openSplitWith(bodyOf(P)); }); on('hDemo', async () => { if (homePick) { await openSplitWith(makeProject('Ví dụ', demoSheets())); return; } hideStart(); await openDemo(); });
  $('hQ').oninput = (e) => { homeQuery = e.target.value; clearTimeout(buildHome.t); buildHome.t = setTimeout(async () => { await buildHome(); const i = $('hQ'); i.focus(); i.setSelectionRange(i.value.length, i.value.length); }, 180); };
  wireQuick(root); if (wireHome.io) wireHome.io.disconnect(); wireHome.io = lazyPics(root, null, async (el, id) => { if (el.closest('.quick')) { galFill(el, id); return; } const b = P && P.id === id ? P : await kv.get('p:' + id), sh = b && b.sheets[Math.min(b.active || 0, b.sheets.length - 1)]; if (sh) fillPic(el, sh, undefined, b.sheets); });
  root.querySelectorAll('.hc').forEach((c) => {
    const id = c.dataset.id, p = list.find((q) => q.id === id), open = () => (homePick ? pickSide(id) : openFromHome(id)), toggle = (many) => { if (many) homeSel.has(id) ? homeSel.delete(id) : homeSel.add(id); else homeSel = homeSel.size === 1 && homeSel.has(id) ? new Set() : new Set([id]); syncHome(); };
    const more = (x, y) => popAt(x, y, [['Mở', open], ['Mở ở khung phải', () => pickSide(id)], [p.pinned ? 'Bỏ ghim' : 'Ghim', () => editStored(id, (b) => { b.pinned = !p.pinned; })], ['Đổi tên…', async () => { const n = await askText('Tên dự án', p.name); if (n && n.trim()) await editStored(id, (b) => { b.name = n.trim(); }); }], ['Nhân bản', async () => { const b = await kv.get('p:' + id); if (!b) return; const q = makeProject(b.name + ' (bản sao)', b.sheets.map((s) => makeSheet(s.kind, clone(s.data), s.title)), { active: b.active, persisted: true }); await kv.set('p:' + q.id, q); await kv.set('i:' + q.id, indexOf(q)); buildHome(); }], ['Phiên bản…', () => openVersionBrowser(id)], p.file && nativeFiles() ? ['Hiện trong Finder', () => fileCall({ op: 'reveal', path: p.file }).catch(() => {})] : null, '-', ['Xóa khỏi ứng dụng…', async () => { if (!await askYes('Xóa dự án', 'Xóa "' + p.name + '" cùng mọi phiên bản trong ứng dụng? ' + (p.file ? ' Tệp ' + shortPath(p.file) + ' trên đĩa vẫn còn.' : ' Dự án này chưa có tệp trên đĩa.') + (nativeFiles() ? ' Các bản sao lưu tự động vẫn còn.' : ''), 'Xóa', true)) return; const mine = P && P.id === id; if (mine) P = null; await deleteProject(id); if (mine) startProject(makeProject('Dự án mẫu', demoSheets()), true); buildHome(); }, { danger: true }]]);
    c.onclick = (ev) => { if (ev.target.closest('.hmore')) { const r = ev.target.closest('.hmore').getBoundingClientRect(); more(r.left, r.bottom + 4); return; } if (ev.target.closest('.hv')) { openVersionBrowser(id); return; } if (ev.target.closest('.hck')) { toggle(!homePick); return; } if (ev.detail === 2 || (coarse.matches && !homePick)) { open(); return; } if (ev.detail < 2) toggle(!homePick && (ev.metaKey || ev.shiftKey || ev.ctrlKey)); };
    c.oncontextmenu = (ev) => { ev.preventDefault(); more(ev.clientX, ev.clientY); }; c.onkeydown = (ev) => { if (ev.target !== c) return; if (ev.key === 'Enter') { ev.preventDefault(); open(); } else if (ev.key === ' ') { ev.preventDefault(); toggle(!homePick); } };
  });
}
$('bStart').onclick = $('pHome').onclick = () => showHome(); $('startClose').onclick = hideStart; $('pSave').onclick = $('bSaveF').onclick = spcSave; $('bLoad').onclick = spcOpenFiles; $('pVer').onclick = () => openVersionBrowser();
document.addEventListener('keydown', (ev) => { if (ev.key === 'Escape' && !$('start').hidden && !ev.defaultPrevented && !dialogs.length && P) { ev.preventDefault(); hideStart(); } });
document.addEventListener('dragover', (ev) => { if (ev.dataTransfer?.types.includes('Files')) ev.preventDefault(); });   // a file dropped anywhere opens instead of replacing the page
document.addEventListener('drop', async (ev) => { const files = [...(ev.dataTransfer?.files || [])]; if (!files.length || ev.defaultPrevented) return; ev.preventDefault(); const asTabs = $('start').hidden; await openEntries(await Promise.all(files.map(entryOf)), asTabs); });
if (window.__embed) document.body.classList.add('embed');

// ---------- side panels: show, hide, resize ----------
const UIK = 'spcflowchart.ui', UIDEF = { side: 310, pal: 206, hs: 216, dd: 320 };
let ui = { ...UIDEF, sideOff: false, palOff: false, hsOff: false }; try { ui = { ...ui, ...JSON.parse(localStorage.getItem(UIK) || '{}') }; } catch (e) { /* the defaults */ }
function applyUi() {
  const r = document.documentElement.style, drawn = !!kindOf(tab).drawn; r.setProperty('--side-w', ui.side + 'px'); r.setProperty('--pal-w', ui.pal + 'px'); r.setProperty('--hs-w', ui.hs + 'px'); r.setProperty('--dd-h', ui.dd + 'px');
  for (const k of ['side', 'pal', 'hs']) document.body.classList.toggle(k + '-off', !!ui[k + 'Off']); $('rzSide').hidden = !!ui.sideOff; $('rzPal').hidden = !!ui.palOff || !drawn; $('pPal').hidden = !drawn;
}
function saveUi() { try { localStorage.setItem(UIK, JSON.stringify(ui)); } catch (e) { /* only a preference */ } applyUi(); setTimeout(() => window.dispatchEvent(new Event('resize')), 30); }
const narrow = window.matchMedia('(max-width:820px),(pointer:coarse) and (max-height:600px)');   // too narrow for a panel beside the picture: the buttons slide it over the picture instead
function toggleUi(k) { if (narrow.matches && k !== 'hs') { for (const q of ['side', 'pal']) document.body.classList.toggle('over-' + q, q === k && !document.body.classList.contains('over-' + q)); return; } ui[k + 'Off'] = !ui[k + 'Off']; saveUi(); }
narrow.addEventListener('change', () => document.body.classList.remove('over-side', 'over-pal'));
function makeResizer(h, host, key, edge, min, max) {
  h.style[edge] = `calc(var(--${key}-w) - 4px)`;
  h.addEventListener('pointerdown', (ev) => {
    ev.preventDefault(); h.setPointerCapture(ev.pointerId); h.classList.add('drag'); const box = host.getBoundingClientRect();
    const move = (e) => { ui[key] = clamp(Math.round(edge === 'left' ? e.clientX - box.left : box.right - e.clientX), min, max); applyUi(); window.dispatchEvent(new Event('resize')); };
    const up = () => { h.classList.remove('drag'); h.removeEventListener('pointermove', move); h.removeEventListener('pointerup', up); h.removeEventListener('pointercancel', up); saveUi(); };
    h.addEventListener('pointermove', move); h.addEventListener('pointerup', up); h.addEventListener('pointercancel', up);
  });
  h.addEventListener('dblclick', () => { ui[key] = UIDEF[key]; saveUi(); });
}
document.querySelector('.main').insertAdjacentHTML('beforeend', '<div class="rz" id="rzSide" title="Kéo để đổi cỡ bảng bên phải, nhấp đúp để về mặc định"></div>'); $('freeStage').insertAdjacentHTML('beforeend', '<div class="rz" id="rzPal" title="Kéo để đổi cỡ bảng hình, nhấp đúp để về mặc định"></div>');
makeResizer($('rzSide'), document.querySelector('.main'), 'side', 'right', 220, 600); makeResizer($('rzPal'), $('freeStage'), 'pal', 'left', 120, 420);
$('pSideT').innerHTML = ic('sbr'); $('pPal').innerHTML = ic('sbl'); $('pSideT').onclick = () => toggleUi('side'); $('pPal').onclick = () => toggleUi('pal'); tabHooks.push(applyUi, () => document.body.classList.remove('over-pal')); applyUi();

// ---------- drawing on top of a diagram, and taking a diagram apart ----------
const bdSource = (bd) => P.sheets.find((s) => s.id === bd.srcId) || P.sheets.find((s) => s.kind !== 'free' && sameTitle(s.title, bd.from));   // ids change when a file is opened again, titles do not
async function backdropOf(sh) {
  const data = clone(sh.data), q = (await kindOf(sh.kind).pages(data, { pool: P.sheets, trail: [sh.title] }))[0], [x, y] = q.vb.split(/[\s,]+/).map(Number); if (q.inner.length > 1400000) throw new Error('sơ đồ quá lớn để làm nền');
  return { w: q.w, h: q.h, inner: x || y ? `<g transform="translate(${-x} ${-y})">${q.inner}</g>` : q.inner, from: sh.title, srcId: sh.id, srcHash: hashText(JSON.stringify(sh.data)), at: Date.now() };
}
async function drawOver() {
  storeSheet(); const src = P.sheets[P.active]; let bd; try { bd = await backdropOf(src); } catch (e) { say('Chưa dùng được sơ đồ này làm nền: ' + explain(e), true); return; }
  const d = KIND.free.blank(); d.meta.title = src.title + ' · vẽ thêm'; d.backdrop = bd; addSheet('free', d, d.meta.title); freeFit(); say('Đã mở tab vẽ thêm trên nền "' + src.title + '". Muốn sửa nội dung sơ đồ, nhấp đúp vào nền.');
}
async function refreshBackdrop(quiet) {
  const sh = P.sheets[P.active], src = F.backdrop && bdSource(F.backdrop); if (!src) { if (!quiet) say('Không còn tab gốc của nền này', true); return; }
  let bd; try { bd = await backdropOf(src); } catch (e) { say('Không lấy lại được sơ đồ gốc: ' + explain(e), true); return; } if (P.sheets[P.active] !== sh || !F.backdrop) return;
  if (quiet) { F.backdrop = bd; freeSet(JSON.parse(fSnap())); fNow = fSnap(); freeDraw(); freePanel(); autosave(); } else { fmut(() => { F.backdrop = bd; }); say('Đã cập nhật nền theo tab "' + src.title + '"'); }
}
function editBackdropSource() { const src = F.backdrop && bdSource(F.backdrop); if (!src) { say('Không còn tab gốc của nền này', true); return; } activateSheet(P.sheets.indexOf(src)); say('Đang sửa sơ đồ gốc "' + src.title + '". Quay lại tab vẽ thêm thì nền tự cập nhật.'); }
tabHooks.push((k) => { if (k !== 'free' || !F.backdrop || !P) return; const src = bdSource(F.backdrop); if (src && F.backdrop.srcHash !== hashText(JSON.stringify(src.data))) setTimeout(() => { if (tab === 'free' && F.backdrop) refreshBackdrop(true); }, 30); });
async function toEditable() {
  storeSheet(); const src = P.sheets[P.active], k = kindOf(src.kind); let g; try { g = await k.shapes(clone(src.data)); } catch (e) { say('Chưa chuyển được: ' + explain(e), true); return; } if (!g.shapes.length) { say('Sơ đồ còn trống, chưa có gì để chuyển', true); return; }
  const d = KIND.free.blank(); d.meta.title = src.title + ' · sửa tự do'; Object.assign(d.pages[0], g); addSheet('free', d, d.meta.title); freeFit(); say('Đã chuyển thành ' + g.shapes.length + ' hình sửa được. Tab gốc vẫn còn nguyên.');
}
$('bMmd').onclick = () => openMermaid(); $('pShow').onclick = () => startShow(); $('pFind').onclick = openFind;
document.querySelectorAll('.bar [data-dd]').forEach((b) => { b.onclick = () => ddShow(); }); document.querySelectorAll('.bar [data-ddk]').forEach((b) => { b.onclick = () => ddShow(b.dataset.ddk); }); document.querySelectorAll('.bar [data-docinfo]').forEach((b) => { b.onclick = openDocInfo; }); document.querySelectorAll('.bar [data-stepin]').forEach((b) => { b.onclick = () => openStepImport(); });
document.querySelectorAll('[data-tool]').forEach((b) => { b.onclick = b.dataset.tool === 'over' ? drawOver : toEditable; });

// ---------- what the desktop window and the other editor call ----------
Object.assign(window, { spcSave, spcSaveAs, spcOpenFiles, spcLoadProject, spcCopyOut, spcPasteIn, spcHome: () => showHome(), spcToggleSide: () => toggleUi('side'), spcTogglePal: () => toggleUi('pal'), spcToggleHome: () => toggleUi('hs'), spcOpenJson: (name, text, path) => openEntries([{ name, text, path: path || null }], false), spcOpenEntries: (list) => openEntries(list, false),
  // leaving the app: the project is kept inside it first; → '' nothing to ask, '!' could not be kept, or the name of the linked file that is behind
  spcQuitState: async () => { if (!P) return ''; commitField(); closeInline(true); await projectSave(); const s = pSnapshot(); if (s !== pSaved && !(s === pInit && !P.persisted)) return '!'; return P.file && behindFile(P) ? shortPath(P.file) : ''; }, spcQuitSave: () => writeToDisk(false) });
window.__ready = true; projectBoot(); if (coarse.matches) navigator.storage?.persist?.().catch(() => {});   // ask the phone not to clear the projects
