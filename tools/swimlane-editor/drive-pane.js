/* Projects kept as files in Google Drive (the web version only). The page has no server: each person signs in with their own Google
   account and Drive decides who may read or change a file. window.SPC_GOOGLE {clientId, apiKey, appId} comes from web-app/google.json;
   without it nothing of this shows.
   Permission asked for: drive.file, which covers only files this app made or files the person picked in Google's own file window. So a
   file shared by a colleague has to be picked once; after that it is in the list. The access token lives about an hour, stays in
   memory only, and a new one needs a click.
   A project in Drive has file = "gdrive:<file id>" and goes through the same steps as a file on the disk (home-pane.js), with
   driveCall in place of fileCall; "mtime" is Drive's version number. Kept under the key "gd": {hint, folder: {id, name}} */
const GD_SCOPE = 'https://www.googleapis.com/auth/drive.file', GD_API = 'https://www.googleapis.com/drive/v3/files', GD_POLL_MS = 15000, GD_WRITE_MS = 4000;
let gd = null, gdToken = null, gdClient = null, gdAsk = null, gdTimer = 0, gdLook = 0, gdWarned = false;
const gdConf = () => (window.__embed || nativeFiles() ? null : window.SPC_GOOGLE || null), isDrive = (p) => /^gdrive:/.test(p?.file || ''), gdLive = () => !!gdToken && gdToken.until > Date.now();
const reachable = (p) => (isDrive(p) ? !!gdConf() : nativeFiles()), diskCall = (p, m) => (isDrive(p) ? driveCall(m) : fileCall(m));
const fileLabel = (p) => (p.file && !isDrive(p) ? shortPath(p.file) : p.fileName || ''), whereOf = (p) => (isDrive(p) ? 'Google Drive' : 'đĩa');
const gdScript = (src) => new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => { s.remove(); no(new Error('không tải được phần đăng nhập của Google, hãy kiểm tra mạng')); }; document.head.appendChild(s); });
let gdReady = null;
function driveReady() {   // fetched ahead of the click: a browser lets the sign-in window open only straight from one
  return (gdReady ||= (async () => { gd ||= (await kv.get('gd')) || {}; if (!window.google?.accounts?.oauth2) await gdScript('https://accounts.google.com/gsi/client'); if (!window.gapi) await gdScript('https://apis.google.com/js/api.js'); })().catch((e) => { gdReady = null; throw e; }));
}
function driveLogin() {   // call it first thing in a click
  if (gdLive()) return Promise.resolve(); if (gdAsk) return gdAsk; if (!window.google?.accounts?.oauth2) return driveReady().then(() => { throw new Error('phần đăng nhập vừa tải xong, hãy bấm lại một lần nữa'); });
  gdAsk = new Promise((ok, no) => {
    gdClient = google.accounts.oauth2.initTokenClient({ client_id: gdConf().clientId, scope: GD_SCOPE, login_hint: gd?.hint || undefined, callback: (r) => { if (r.error || !google.accounts.oauth2.hasGrantedAllScopes(r, GD_SCOPE)) { no(new Error('chưa được cấp quyền dùng Google Drive')); return; } gdToken = { value: r.access_token, until: Date.now() + (Number(r.expires_in) - 60) * 1000 }; gdWarned = false; ok(); }, error_callback: (e) => no(new Error(e.type === 'popup_failed_to_open' ? 'trình duyệt chặn cửa sổ đăng nhập' : 'cửa sổ đăng nhập đã đóng')) });
    gdClient.requestAccessToken({ prompt: '' });
  }).then(async () => { if (!gd.hint) { const a = await driveFetch('https://www.googleapis.com/drive/v3/about?fields=user(emailAddress)').then((r) => r.json()).catch(() => null); if (a?.user?.emailAddress) { gd.hint = a.user.emailAddress; await kv.set('gd', gd); } } }).finally(() => { gdAsk = null; });
  return gdAsk;
}
async function driveFetch(url, o = {}) {
  if (!gdLive()) throw Object.assign(new Error('cần kết nối lại Google Drive'), { login: true });
  let r; try { r = await fetch(url, { ...o, headers: { ...(o.headers || {}), Authorization: 'Bearer ' + gdToken.value } }); } catch (e) { throw new Error('không có mạng'); }
  if (r.ok) return r; if (r.status === 401) { gdToken = null; throw Object.assign(new Error('cần kết nối lại Google Drive'), { login: true }); }
  const why = (await r.json().catch(() => null))?.error; throw Object.assign(new Error(r.status === 404 ? 'không còn tệp này, hoặc bạn không còn được chia sẻ' : r.status === 403 && /insufficient|permission/i.test(why?.message || '') ? 'bạn không có quyền sửa tệp này' : 'Google Drive báo lỗi ' + r.status), { status: r.status });
}
const GD_FIELDS = 'id,name,version,trashed,modifiedTime,capabilities(canEdit),lastModifyingUser(displayName,me)', gdUrl = (id, q) => `${GD_API}/${encodeURIComponent(id)}?supportsAllDrives=true&${q}`;
const driveMeta = async (id) => (await driveFetch(gdUrl(id, 'fields=' + GD_FIELDS))).json();
async function driveCall(m) {   // the same questions the macOS app answers for a file on the disk
  const id = String(m.path || '').slice(7);
  if (m.op === 'stat') { let f; try { f = await driveMeta(id); } catch (e) { if (e.status === 404) return -1; throw e; } if (f.trashed) return -1; if (P && P.file === m.path) { P.fileName = f.name; P.fileRO = !f.capabilities?.canEdit; P.fileBy = f.lastModifyingUser?.me ? '' : f.lastModifyingUser?.displayName || ''; } return +f.version; }
  if (m.op === 'read') { const f = await driveMeta(id); if (f.trashed) throw new Error('tệp đã bị bỏ vào thùng rác của Google Drive'); return { text: await (await driveFetch(gdUrl(id, 'alt=media'))).text(), mtime: +f.version, name: f.name, canEdit: !!f.capabilities?.canEdit }; }
  if (m.op === 'write') return +(await (await driveFetch(`https://www.googleapis.com/upload/drive/v3/files/${encodeURIComponent(id)}?uploadType=media&supportsAllDrives=true&fields=version`, { method: 'PATCH', headers: { 'Content-Type': 'application/json; charset=UTF-8' }, body: m.text })).json()).version;
  throw new Error('không hỗ trợ ' + m.op);
}
async function driveCreate(meta, text) {
  const cut = 'spc' + puid('b').replace(/\W/g, ''), body = `--${cut}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(meta)}\r\n--${cut}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${text}\r\n--${cut}--`;
  return (await driveFetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&supportsAllDrives=true&fields=id,name,version', { method: 'POST', headers: { 'Content-Type': 'multipart/related; boundary=' + cut }, body })).json();
}
async function driveFolder() {   // the folder new files go to; the first time the app makes its own
  if (gd.folder) return gd.folder; const r = await (await driveFetch(GD_API + '?fields=id,name', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: 'SPC Flowchart', mimeType: 'application/vnd.google-apps.folder' }) })).json();
  gd.folder = { id: r.id, name: r.name }; await kv.set('gd', gd); return gd.folder;
}
async function driveSaveNew(p, text) { const dir = await driveFolder(), f = await driveCreate({ name: (slugT(p.name) || 'du-an') + '.spcproj.json', parents: [dir.id], mimeType: 'application/json' }, text); return { file: 'gdrive:' + f.id, fileName: f.name, fileRO: false, fileMtime: +f.version }; }
function drivePick(folders) {   // Google's own file window; picking a file is what lets this app read it
  return new Promise((ok, no) => gapi.load('picker', { onerror: () => no(new Error('không mở được cửa sổ chọn tệp của Google')), callback: () => {
    const g = google.picker, c = gdConf(), view = new g.DocsView(folders ? g.ViewId.FOLDERS : g.ViewId.DOCS).setMode(g.DocsViewMode.LIST);
    if (folders) view.setIncludeFolders(true).setSelectFolderEnabled(true).setMimeTypes('application/vnd.google-apps.folder'); else { view.setIncludeFolders(true).setQuery('.spcproj.json'); }
    const b = new g.PickerBuilder().setAppId(c.appId).setDeveloperKey(c.apiKey).setOAuthToken(gdToken.value).setLocale('vi').setTitle(folders ? 'Chọn thư mục lưu dự án' : 'Chọn dự án được chia sẻ').addView(view).setCallback((r) => { if (r.action === g.Action.PICKED) ok(r.docs); else if (r.action === g.Action.CANCEL) ok([]); }); if (!folders) b.enableFeature(g.Feature.MULTISELECT_ENABLED);
    b.setSize(Math.min(innerWidth - 20, 900), Math.min(innerHeight - 40, 600)).build().setVisible(true);
  } }));
}
const driveOops = (what, e) => say(what + ': ' + (e?.message || e), true);
async function driveOpen(files) {   // [{id, name}]
  const list = []; for (const f of files) { try { const r = await driveCall({ op: 'read', path: 'gdrive:' + f.id }); list.push({ name: r.name, text: r.text, path: 'gdrive:' + f.id, mtime: r.mtime, canEdit: r.canEdit }); } catch (e) { driveOops('Không mở được "' + f.name + '"', e); } }
  if (list.length) await openEntries(list, false); if (P && isDrive(P)) driveNote();
}
async function openDrive() {
  const box = openDialog('Google Drive', '<div id="gdB"></div>', 620), at = box.querySelector('#gdB'), act = (sel, fn) => { const b = at.querySelector(sel); if (b) b.onclick = fn; };
  const login = () => { at.innerHTML = `<p style="line-height:1.55;margin:0 0 12px">Đăng nhập bằng tài khoản Google của bạn để mở và lưu dự án trên Google Drive. Ứng dụng chỉ thấy các tệp do nó tạo hoặc tệp bạn đã chọn, không đọc phần còn lại của Drive.</p><div class="xfoot"><button type="button" id="gdL" class="primary">Kết nối Google Drive</button></div>`; act('#gdL', () => driveLogin().then(show, (e) => driveOops('Chưa kết nối được', e))); };
  const show = async () => {
    if (!box.isConnected) return; at.innerHTML = '<p class="svnote">Đang đọc danh sách…</p>'; let files = [];
    try { const q = encodeURIComponent("trashed = false and mimeType != 'application/vnd.google-apps.folder' and name contains 'spcproj'"); files = (await (await driveFetch(`${GD_API}?q=${q}&orderBy=modifiedTime desc&pageSize=200&supportsAllDrives=true&includeItemsFromAllDrives=true&fields=files(${GD_FIELDS})`)).json()).files || []; } catch (e) { if (e.login) login(); else at.innerHTML = `<p class="svnote">${esc('Không đọc được danh sách: ' + e.message)}</p>`; return; }
    if (!box.isConnected) return;
    at.innerHTML = `<div class="svrow" style="margin-bottom:10px;display:flex;flex-wrap:wrap;gap:8px;align-items:center"><span class="svl">Thư mục lưu</span><span class="svv">${esc(gd.folder?.name || 'SPC Flowchart (tạo khi lưu lần đầu)')}</span> <button type="button" id="gdF">Đổi…</button>${gd.folder ? ` <a href="https://drive.google.com/drive/folders/${encodeURIComponent(gd.folder.id)}" target="_blank" rel="noopener">Mở và chia sẻ trên Drive</a>` : ''}</div>
      <div class="bkl">${files.length ? files.map((f, i) => `<div class="bkr"><div><b>${esc(f.name.replace(/\.spcproj\.json$/i, ''))}</b><small>${esc(fmtWhen(Date.parse(f.modifiedTime)))}${f.lastModifyingUser?.displayName ? ' · ' + esc(f.lastModifyingUser.me ? 'bạn sửa' : f.lastModifyingUser.displayName) : ''}${f.capabilities?.canEdit ? '' : ' · chỉ xem'}</small></div><button type="button" data-o="${i}">Mở</button></div>`).join('') : '<p class="svnote">Chưa có dự án nào ở đây.</p>'}</div>
      <p class="svnote">Dự án người khác chia sẻ cho bạn cần được chọn một lần, sau đó sẽ có trong danh sách này.</p><div class="xfoot"><button type="button" id="gdP" class="primary">Chọn dự án được chia sẻ…</button></div>`;
    at.querySelectorAll('[data-o]').forEach((b) => { b.onclick = () => { box.close(); driveOpen([files[+b.dataset.o]]); }; });
    act('#gdP', () => drivePick(false).then((d) => { if (d.length) { box.close(); return driveOpen(d); } return null; }).catch((e) => driveOops('Chưa mở được', e)));
    act('#gdF', () => drivePick(true).then(async (d) => { if (!d.length) return; gd.folder = { id: d[0].id, name: d[0].name }; await kv.set('gd', gd); show(); }).catch((e) => driveOops('Chưa đổi được thư mục', e)));
  };
  at.innerHTML = '<p class="svnote">Đang chuẩn bị…</p>'; try { await driveReady(); } catch (e) { at.innerHTML = `<p class="svnote">${esc('Chưa dùng được Google Drive: ' + e.message)}</p>`; return; } if (gdLive()) show(); else login();
}

// ---------- the first screen of the web version: where to work ----------
async function driveWelcome() {   // Google opens its window only from a click, so this is one tap and not none; without a network it goes straight to what is on the device
  if (!gdConf() || !navigator.onLine || $('gdHi')) return; gd = (await kv.get('gd')) || {};
  const el = document.createElement('div'); el.id = 'gdHi'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', 'Đăng nhập');
  el.innerHTML = `<div class="gdc"><h2>SPC Flowchart</h2><p>Chọn nơi làm việc</p><button type="button" id="gdIn" class="primary">${ic('cloud')}<span><b>${gd.hint ? 'Tiếp tục với Google Drive' : 'Đăng nhập Google Drive'}</b><small>${gd.hint ? esc(gd.hint) : 'Mở và lưu dự án trên Drive, làm chung với người được chia sẻ'}</small></span></button><button type="button" id="gdOff">${ic('folder')}<span><b>Làm việc trên máy này</b><small>Dùng được khi không có mạng, dự án chỉ nằm trên máy này</small></span></button>${gd.hint ? '<button type="button" id="gdOther">Dùng tài khoản Google khác</button>' : ''}<p id="gdErr" role="alert"></p></div>`;
  document.body.appendChild(el); const q = (s) => el.querySelector(s), close = () => { el.remove(); if (P) driveNote(); };
  const go = () => { q('#gdErr').textContent = ''; driveLogin().then(() => { el.remove(); if (P) driveNote(); if (!$('start').hidden) openDrive(); }, (e) => { q('#gdErr').textContent = 'Chưa kết nối được: ' + (e?.message || e); }); };
  q('#gdIn').onclick = go; q('#gdOff').onclick = close; if (gd.hint) q('#gdOther').onclick = async () => { delete gd.hint; delete gd.folder; kv.set('gd', gd); go(); }; q('#gdIn').focus();
  driveReady().catch((e) => { if (el.isConnected) q('#gdErr').textContent = 'Chưa dùng được Google Drive: ' + (e?.message || e); });
}

// ---------- the open project ----------
function driveNote() {   // what the person has to know about the open Drive file
  if (!P || !isDrive(P) || !gdConf()) return; const b = $('fileBanner'), put = (text, label, fn) => { b.hidden = false; b.dataset.gd = '1'; b.innerHTML = `<span>${text}</span><span>${label ? `<button type="button" id="fbGo" class="primary">${label}</button>` : ''}<button type="button" id="fbNo">Đóng</button></span>`; if (label) b.querySelector('#fbGo').onclick = fn; b.querySelector('#fbNo').onclick = hideFileBanner; };
  if (!gdLive()) { driveReady().catch(() => {}); if (!gdWarned) { gdWarned = true; put('Dự án này nằm trên Google Drive. Kết nối để nhận bản mới và lưu lên Drive.', 'Kết nối', () => driveLogin().then(async () => { hideFileBanner(); await fileWatchTick(true); driveSoon(0); }, (e) => { gdWarned = false; driveOops('Chưa kết nối được', e); })); } } else if (P.fileRO) put('Bạn chỉ có quyền xem tệp này. Thay đổi của bạn chỉ nằm trên máy này.', 'Lưu thành bản riêng…', () => { hideFileBanner(); spcSaveAs(); }); else if (b.dataset.gd) hideFileBanner();
}
function driveSoon(ms = GD_WRITE_MS) { if (!P || !isDrive(P) || !gdConf()) return; clearTimeout(gdTimer); gdTimer = setTimeout(driveAuto, ms); }
async function driveAuto() {   // changes go up by themselves; when someone else changed the file, the banner asks
  const p = P; if (!p || !isDrive(p) || p.fileRO || !behindFile(p)) return; if (!gdLive()) { driveNote(); return; } if (typing() || inlineBox) { driveSoon(); return; }
  if (!$('fileBanner').hidden && !$('fileBanner').dataset.gd) return; await writeToDisk(false, null, false, true);
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) { gdLook = 0; fileWatchTick(true); } });
