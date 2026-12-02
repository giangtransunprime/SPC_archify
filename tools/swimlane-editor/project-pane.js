// ---------- Project: several tabs (sheets) in one file, history, versions, export dialog ----------
// A project holds sheets of three kinds. The editors still work on the three globals S (flow), E (erd) and F (free);
// switching a sheet stores the globals back into the sheet and loads the next one.
const KINDS = { flow: ['Lưu đồ', '≣', '#007aff'], erd: ['Bảng CSDL', '▦', '#5856d6'], free: ['Vẽ tự do', '◇', '#ff9f0a'] };
const AUTO_KEEP = 20, AUTO_EVERY_MS = 10 * 60 * 1000;
const clone = (o) => JSON.parse(JSON.stringify(o));
const puid = (p) => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

// Key-value store: IndexedDB, or localStorage when IndexedDB is not available.
const kv = (() => {
  let db = null, tried = false;
  const open = () => new Promise((res) => {
    if (tried) return res(db); tried = true;
    try {
      const rq = indexedDB.open('spcflowchart-store', 1);
      rq.onupgradeneeded = () => rq.result.createObjectStore('kv');
      rq.onsuccess = () => { db = rq.result; res(db); };
      rq.onerror = () => res(null);
    } catch (e) { res(null); }
  });
  const run = async (mode, fn) => { const d = await open(); if (!d) return undefined; return new Promise((res, rej) => { const tx = d.transaction('kv', mode), st = tx.objectStore('kv'), r = fn(st); tx.oncomplete = () => res(r && r.result); tx.onerror = () => rej(tx.error); }); };
  const L = 'spckv.';
  return {
    async get(k) { try { if (await open()) { const v = await run('readonly', (s) => s.get(k)); return v === undefined ? null : v; } } catch (e) { return null; } try { const t = localStorage.getItem(L + k); return t ? JSON.parse(t) : null; } catch (e) { return null; } },
    async set(k, v) { try { if (await open()) { await run('readwrite', (s) => s.put(v, k)); return true; } } catch (e) { return false; } try { localStorage.setItem(L + k, JSON.stringify(v)); return true; } catch (e) { return false; } },
    async del(k) { try { if (await open()) { await run('readwrite', (s) => s.delete(k)); return; } } catch (e) { return; } try { localStorage.removeItem(L + k); } catch (e) { /* ignore */ } },
    async keys(prefix) { try { if (await open()) { const ks = await run('readonly', (s) => s.getAllKeys()); return (ks || []).filter((k) => String(k).startsWith(prefix)); } } catch (e) { return []; } const out = []; try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k.startsWith(L + prefix)) out.push(k.slice(L.length)); } } catch (e) { /* ignore */ } return out; },
  };
})();

let P = null;            // the open project
const PH = {};           // undo history per sheet id (kept while the app is open, not saved)
let pSaved = '', pInit = '', lastVerAt = Date.now(), lastVerSnap = '', pSaving = false;

function blankData(kind) {
  if (kind === 'flow') return { meta: { title: 'Quy trình mới' }, lanes: [{ id: 'l1', label: 'Vai trò 1' }, { id: 'l2', label: 'Vai trò 2' }], steps: [{ id: 's1', lane: 'l1', row: 1, shape: 'terminator', label: '1. Bắt đầu', description: '' }], edges: [] };
  if (kind === 'erd') return { meta: { title: 'Sơ đồ CSDL mới' }, entities: [{ id: 'Bang_1', label: 'Bang_1', pos: [60, 60], attributes: [{ name: 'id', type: 'bigint', key: 'pk' }] }], relationships: [] };
  return { meta: { title: 'Trang vẽ tự do' }, grid: true, layers: [{ id: 'L1', name: 'Lớp 1' }], curLayer: 'L1', cur: 0, shapes: [], edges: [], pages: [{ id: 'p1', name: 'Trang 1', shapes: [], edges: [] }] };
}
const dataOf = (kind) => { if (kind === 'flow') return clone(S); if (kind === 'erd') return clone(E); syncPage(); return clone(F); };
const titleFromData = (kind, d) => (d && d.meta && d.meta.title) || KINDS[kind][0];

// Put the active sheet's live state (and undo history) back into the project.
function storeSheet() {
  if (!P) return; const sh = P.sheets[P.active]; if (!sh) return;
  sh.data = dataOf(sh.kind);
  PH[sh.id] = sh.kind === 'flow' ? { h: hist, f: fut } : sh.kind === 'erd' ? { h: eHist, f: eFut } : { h: fHist, f: fFut };
}
function loadSheet(sh) {
  const d = clone(sh.data), ph = PH[sh.id];
  if (sh.kind === 'flow') { resetFlow(d); if (ph) { hist = ph.h; fut = ph.f; } setTab('flow'); panel(); buttons(); }
  else if (sh.kind === 'erd') { E = d; eNorm(); eHist = ph ? ph.h : []; eFut = ph ? ph.f : []; eSel = null; erdFitted = false; setTab('erd'); }
  else {
    F = d; fHist = ph ? ph.h : []; fFut = ph ? ph.f : []; fSel = new Set(); fNorm(); $('cFGrid').checked = F.grid !== false; syncPage(); freePages(); fFitted = false;
    setTab('free'); freeFit(); freePanel();
  }
}
function pSnapshot() { return JSON.stringify({ name: P.name, active: P.active, sheets: P.sheets.map((s) => ({ id: s.id, title: s.title, kind: s.kind, data: s.data })) }); }

// ----- sheets -----
function activateSheet(i) {
  if (!P || !P.sheets[i] || i === P.active) return;
  storeSheet(); P.active = i; loadSheet(P.sheets[i]); drawDocTabs(); projectAutosave(true);
}
function addSheet(kind, data, title) {
  storeSheet();
  const d = data || blankData(kind);
  P.sheets.push({ id: puid('s'), title: title || titleFromData(kind, d), kind, data: d });
  P.active = P.sheets.length - 1; loadSheet(P.sheets[P.active]); drawDocTabs(); projectAutosave(true);
}
function closeSheet(i) {
  if (P.sheets.length < 2) { say('Dự án phải còn ít nhất một tab', true); return; }
  if (!confirm('Đóng tab "' + P.sheets[i].title + '"? Có thể lấy lại từ phiên bản đã lưu.')) return;
  storeSheet(); createVersion('Trước khi đóng tab "' + P.sheets[i].title + '"', true);
  const wasActive = i === P.active; delete PH[P.sheets[i].id]; P.sheets.splice(i, 1);
  if (i < P.active) P.active--; if (P.active >= P.sheets.length) P.active = P.sheets.length - 1;
  if (wasActive) loadSheet(P.sheets[P.active]);
  drawDocTabs(); projectAutosave(true);
}
// ----- links between tabs: a step (or table, or shape) can open another tab; the target is kept by tab title -----
const sameTitle = (a, b) => String(a || '').trim().toLowerCase() === String(b || '').trim().toLowerCase();
function gotoSheetByTitle(t) {
  if (!P) return false; const i = P.sheets.findIndex((s) => sameTitle(s.title, t));
  if (i < 0) { say('Không thấy tab "' + t + '" (tab đã đổi tên hoặc bị xóa).', true); return false; }
  if (i === P.active) { say('Đang ở tab này rồi.'); return true; }
  activateSheet(i); return true;
}
function linkOptions(cur) {   // <option> list of the other tabs, keeping a dangling target visible so it can be seen and cleared
  const others = P ? P.sheets.filter((_, i) => i !== P.active) : [], known = others.some((s) => sameTitle(s.title, cur));
  return '<option value="">(không liên kết)</option>' + others.map((s) => `<option value="${esc(s.title)}"${sameTitle(s.title, cur) ? ' selected' : ''}>${esc(s.title)}</option>`).join('') + (cur && !known ? `<option value="${esc(cur)}" selected>${esc(cur)} (không còn)</option>` : '');
}
function retitleLinks(oldT, newT) {   // after a tab is renamed, links that pointed at it follow
  storeSheet();
  for (const sh of P.sheets) {
    const d = sh.data || {};
    if (d.links) for (const k of Object.keys(d.links)) if (sameTitle(d.links[k], oldT)) d.links[k] = newT;
    for (const pg of d.pages || []) for (const q of pg.shapes || []) if (q.link && sameTitle(q.link, oldT)) q.link = newT;
    for (const q of d.shapes || []) if (q.link && sameTitle(q.link, oldT)) q.link = newT;
  }
  loadSheet(P.sheets[P.active]);
}
function renameSheet(i) { const v = prompt('Tên tab:', P.sheets[i].title); if (v && v.trim()) { const old = P.sheets[i].title; P.sheets[i].title = v.trim(); if (!sameTitle(old, v)) retitleLinks(old, v.trim()); drawDocTabs(); projectAutosave(true); } }
function moveSheet(from, to) {
  if (from === to) return; storeSheet(); const cur = P.sheets[P.active], [m] = P.sheets.splice(from, 1); P.sheets.splice(to, 0, m); P.active = P.sheets.indexOf(cur); drawDocTabs(); projectAutosave(true);
}

function drawDocTabs() {
  if (!P) return; $('pName').value = P.name;
  $('docTabs').innerHTML = P.sheets.map((s, i) => `<div class="dtab${i === P.active ? ' on' : ''}" draggable="true" data-i="${i}" title="${esc(KINDS[s.kind][0])}. Nhấp đúp để đổi tên, kéo để đổi chỗ"><i style="color:${KINDS[s.kind][2]}">${KINDS[s.kind][1]}</i><span class="dt">${esc(s.title)}</span><button class="dx" title="Đóng tab">×</button></div>`).join('');
  $('docTabs').querySelectorAll('.dtab').forEach((el) => {
    const i = +el.dataset.i;
    el.onclick = (ev) => { if (ev.target.classList.contains('dx')) { closeSheet(i); return; } activateSheet(i); };
    el.ondblclick = (ev) => { if (!ev.target.classList.contains('dx')) renameSheet(i); };
    el.ondragstart = (ev) => { ev.dataTransfer.setData('text/spc-tab', String(i)); ev.dataTransfer.effectAllowed = 'move'; };
    el.ondragover = (ev) => { if (ev.dataTransfer.types.includes('text/spc-tab')) { ev.preventDefault(); el.classList.add('over'); } };
    el.ondragleave = () => el.classList.remove('over');
    el.ondrop = (ev) => { el.classList.remove('over'); const f = ev.dataTransfer.getData('text/spc-tab'); if (f !== '') { ev.preventDefault(); moveSheet(+f, i); } };
  });
  $('bCombo').disabled = !(P.sheets.some((s) => s.kind === 'flow') && P.sheets.some((s) => s.kind === 'erd'));
}

// ----- saving -----
async function projectSave() {
  if (!P || pSaving) return;
  storeSheet(); const snap = pSnapshot();
  if (snap === pSaved || (snap === pInit && !P.persisted)) return;
  pSaving = true;
  try {
    P.updated = Date.now(); P.persisted = true;
    const body = { id: P.id, name: P.name, created: P.created, updated: P.updated, active: P.active, sheets: P.sheets, file: P.file || null, fileMtime: P.fileMtime || 0, fileHash: P.fileHash || '', fileSeenHash: P.fileSeenHash || '', pinned: !!P.pinned, source: P.source || null };
    const ok = await kv.set('p:' + P.id, body);
    await kv.set('i:' + P.id, typeof indexOf === 'function' ? indexOf(body) : { id: P.id, name: P.name, updated: P.updated, tabs: P.sheets.map((s) => [s.kind, s.title]) });
    if (ok !== false) pSaved = snap;
    if (snap !== lastVerSnap && Date.now() - lastVerAt > AUTO_EVERY_MS) await createVersion('Tự động', true);
  } finally { pSaving = false; }
}
function projectAutosave(now) { if (now) projectSave(); else projectSave(); }
window.spcDirty = () => { try { if (!P) return false; storeSheet(); const s = pSnapshot(); return s !== pSaved && !(s === pInit && !P.persisted); } catch (e) { return false; } };
window.addEventListener('beforeunload', () => { try { projectSave(); } catch (e) { /* ignore */ } });

// ----- versions -----
async function createVersion(label, auto, kind, pin) {
  if (!P) return null; storeSheet(); const snap = pSnapshot();
  if ((auto || kind === 'save') && snap === lastVerSnap) return null;
  const at = Date.now(), key = P.id + ':' + at;
  let sum = ''; try { if (lastVerSnap && typeof diffProject === 'function') sum = diffSummary(diffProject(JSON.parse(lastVerSnap).sheets, P.sheets)); } catch (e) { /* ignore */ }
  const nm = label || (kind === 'save' ? 'Lưu ' + new Date(at).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }) : auto ? 'Tự động' : 'Phiên bản');
  await kv.set('v:' + key, JSON.parse(snap));
  await kv.set('vi:' + key, { at, label: nm, auto: !!auto, kind: kind || (auto ? 'auto' : 'named'), sum, pinned: !!pin, size: snap.length, tabs: P.sheets.length });
  lastVerAt = at; lastVerSnap = snap;
  if (auto) await pruneVersions();
  return key;
}
async function listVersions() {
  const ks = await kv.keys('vi:' + P.id + ':'); const out = [];
  for (const k of ks) { const v = await kv.get(k); if (v) out.push({ ...v, key: k.slice(3) }); }
  return out.sort((a, b) => b.at - a.at);
}
async function pruneVersions() {
  const list = (await listVersions()).filter((v) => v.auto && !v.pinned);
  for (const v of list.slice(AUTO_KEEP)) { await kv.del('v:' + v.key); await kv.del('vi:' + v.key); }
}
async function restoreVersion(key) {
  const v = await kv.get('v:' + key); if (!v) { say('Không đọc được phiên bản này', true); return; }
  await createVersion('Trước khi khôi phục', true, 'auto');
  for (const s of P.sheets) delete PH[s.id];
  P.name = v.name || P.name; P.sheets = v.sheets.map((s) => ({ ...s })); P.active = Math.min(v.active || 0, P.sheets.length - 1);
  loadSheet(P.sheets[P.active]); drawDocTabs(); await projectSave(); say('Đã khôi phục phiên bản. Bản trước đó được giữ trong lịch sử.');
}
const fmtSize = (n) => (n > 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB');
async function showVersions() {
  const box = openDialog('Phiên bản của dự án', '<div class="vbar"><input id="vLabel" placeholder="Tên phiên bản (ví dụ: Bản gửi anh Giang)"><button id="vSave" class="primary">Lưu phiên bản</button></div><div id="vList" class="vlist">Đang đọc…</div><p class="hint">Phiên bản tự động tạo mỗi 10 phút khi có thay đổi, giữ ' + AUTO_KEEP + ' bản gần nhất. Phiên bản bạn đặt tên được giữ mãi cho đến khi bạn xóa.</p>');
  const draw = async () => {
    const list = await listVersions(); const el = box.querySelector('#vList');
    el.innerHTML = list.length ? list.map((v) => `<div class="vrow"><div><b>${esc(v.label)}</b>${v.auto ? ' <span class="vtag">tự động</span>' : ''}<small>${esc(new Date(v.at).toLocaleString('vi-VN'))} · ${v.tabs} tab · ${fmtSize(v.size)}</small></div><span><button data-r="${esc(v.key)}">Khôi phục</button><button data-d="${esc(v.key)}" class="dangerb">Xóa</button></span></div>`).join('') : '<div class="hint">Chưa có phiên bản nào. Bấm "Lưu phiên bản" để tạo mốc đầu tiên.</div>';
    el.querySelectorAll('[data-r]').forEach((b) => { b.onclick = async () => { if (confirm('Khôi phục phiên bản này? Bản hiện tại được lưu lại trước khi thay.')) { await restoreVersion(b.dataset.r); box.close(); } }; });
    el.querySelectorAll('[data-d]').forEach((b) => { b.onclick = async () => { if (confirm('Xóa phiên bản này?')) { await kv.del('v:' + b.dataset.d); await kv.del('vi:' + b.dataset.d); draw(); } }; });
  };
  box.querySelector('#vSave').onclick = async () => { const l = box.querySelector('#vLabel').value.trim(); await createVersion(l || 'Phiên bản ' + new Date().toLocaleString('vi-VN'), false); box.querySelector('#vLabel').value = ''; draw(); };
  draw();
}

// Small modal built on the start-screen look.
function openDialog(title, html, wide) {
  const ov = document.createElement('div'); ov.className = 'start dlg';
  ov.innerHTML = `<div class="startbox" style="width:min(${wide || 620}px,94vw)"><button class="startx" title="Đóng">✕</button><h2 class="dtitle">${esc(title)}</h2>${html}</div>`;
  document.body.appendChild(ov);
  ov.close = () => ov.remove(); ov.querySelector('.startx').onclick = ov.close;
  return ov;
}

// ----- projects -----
async function recentProjects() { const ks = await kv.keys('i:'); const out = []; for (const k of ks) { const v = await kv.get(k); if (v) out.push(v); } return out.sort((a, b) => b.updated - a.updated); }
async function leaveProject() { if (P) { await projectSave(); if (P.persisted) await createVersion('Khi đóng dự án', true); } }
function startProject(p, fresh) {
  P = p; for (const k of Object.keys(PH)) delete PH[k];
  P.active = Math.min(P.active || 0, P.sheets.length - 1);
  if (!fresh) { pSaved = ''; }
  loadSheet(P.sheets[P.active]); drawDocTabs();
  pSaved = pSnapshot(); pInit = fresh ? pSaved : ''; lastVerSnap = pSaved; lastVerAt = Date.now();
  window.__mark = JSON.stringify([S, E, F]);
  if (typeof hideFileBanner === 'function') hideFileBanner();
}
async function newProject(kind) {
  await leaveProject();
  const d = blankData(kind), p = { id: puid('p'), name: 'Dự án chưa đặt tên', created: Date.now(), updated: Date.now(), active: 0, persisted: false, sheets: [{ id: puid('s'), title: titleFromData(kind, d), kind, data: d }] };
  startProject(p, true); await projectSave();
}
async function openProject(id) {
  const body = await kv.get('p:' + id); if (!body) { say('Không mở được dự án này', true); return false; }
  await leaveProject(); body.persisted = true; startProject(body, false); lastVerSnap = pSnapshot(); return true;
}
async function deleteProject(id) {
  for (const k of await kv.keys('vi:' + id + ':')) { await kv.del('v:' + k.slice(3)); await kv.del(k); }
  await kv.del('p:' + id); await kv.del('i:' + id);
}
function importProject(j, fileName) {
  const sheets = (j.sheets || []).filter((s) => KINDS[s.kind] && s.data).map((s) => ({ id: puid('s'), title: s.title || titleFromData(s.kind, s.data), kind: s.kind, data: s.data }));
  if (!sheets.length) throw new Error('Tệp dự án không có tab nào');
  return { id: puid('p'), name: j.name || (fileName || 'Dự án').replace(/\.(spcproj\.json|json)$/i, ''), created: Date.now(), updated: Date.now(), active: Math.min(j.active || 0, sheets.length - 1), persisted: false, sheets };
}
function exportProjectFile() {
  storeSheet(); const name = (P.name || 'du-an').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').toLowerCase() || 'du-an';
  save(name + '.spcproj.json', JSON.stringify({ diagram_type: 'spc-project', version: 1, name: P.name, active: P.active, sheets: P.sheets.map((s) => ({ title: s.title, kind: s.kind, data: s.data })) }, null, 2), 'application/json');
  say('Đã lưu tệp dự án ' + name + '.spcproj.json (mở lại bằng "Mở JSON", hoặc để Claude chỉnh qua MCP)');
}

// Opening a file adds a tab to the open project; from the start screen or Finder it becomes its own project.
const _openJsonText = openJsonText;
openJsonText = async function (name, text, asProject) {
  hideStart(); if (window.__openAsProject) { asProject = true; window.__openAsProject = false; }
  try {
    const j = /^\s*\{/.test(text) ? JSON.parse(text) : null;
    if (j && j.diagram_type === 'spc-project') { await leaveProject(); const p = importProject(j, name); startProject(p, false); await projectSave(); say('Đã mở dự án ' + p.name); return; }
  } catch (e) { say('Không đọc được tệp dự án: ' + e.message, true); return; }
  storeSheet(); const before = JSON.stringify([S, E, F]);
  await _openJsonText(name, text);
  if (JSON.stringify([S, E, F]) === before) return;   // nothing was opened
  const kind = tab, d = dataOf(kind), title = name.replace(/\.(swimlane|erd|spcflow|drawio)?\.?(json|xml|drawio)$/i, '') || titleFromData(kind, d);
  if (asProject) { await leaveProject(); const p = { id: puid('p'), name: title, created: Date.now(), updated: Date.now(), active: 0, persisted: false, sheets: [{ id: puid('s'), title, kind, data: d }] }; P = p; for (const k of Object.keys(PH)) delete PH[k]; pSaved = ''; pInit = ''; drawDocTabs(); await projectSave(); }
  else { P.sheets.push({ id: puid('s'), title, kind, data: d }); P.active = P.sheets.length - 1; drawDocTabs(); projectAutosave(true); }
};
window.spcOpenJson = (name, text) => openJsonText(name, text, true);

// ----- start screen: recent projects -----
async function fillRecent() {
  const box = $('sRecent'); if (!box) return;
  const list = await recentProjects();
  box.innerHTML = list.length ? `<div class="sgroup">Dự án gần đây</div><div class="recent">${list.slice(0, 12).map((p) => `<div class="rrow" data-id="${esc(p.id)}"><div><b>${esc(p.name)}</b><small>${esc(new Date(p.updated).toLocaleString('vi-VN'))} · ${p.tabs.map((t) => esc(t[1])).slice(0, 4).join(', ')}${p.tabs.length > 4 ? '…' : ''}</small></div><button class="rdel" title="Xóa dự án này" data-del="${esc(p.id)}">Xóa</button></div>`).join('')}</div>` : '';
  box.querySelectorAll('.rrow').forEach((r) => { r.onclick = async (ev) => { if (ev.target.dataset.del) return; hideStart(); await openProject(r.dataset.id); }; });
  box.querySelectorAll('[data-del]').forEach((b) => { b.onclick = async () => { if (confirm('Xóa dự án này cùng mọi phiên bản của nó? Không lấy lại được.')) { await deleteProject(b.dataset.del); if (P && P.id === b.dataset.del) P.persisted = false; fillRecent(); } }; });
}

// ----- export dialog -----
const PAPERS = { A5: [148, 210], A4: [210, 297], A3: [297, 420], A2: [420, 594], Letter: [215.9, 279.4], Legal: [215.9, 355.6], Tabloid: [279.4, 431.8] };
const kindOk = { pdf: ['flow', 'erd', 'free'], html: ['flow', 'erd', 'free'], png: ['free'], svg: ['free'] };
const slugT = (t) => String(t || 'tab').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').toLowerCase() || 'tab';

// Render every chosen sheet without leaving the user on a different tab.
function gatherSheets(idxs) {
  storeSheet(); const keep = P.active, items = [], warn = [];
  try {
    for (const i of idxs) {
      const sh = P.sheets[i]; P.active = i; loadSheet(sh);
      if (sh.kind === 'flow') items.push({ title: sh.title, kind: 'flow', html: lastHtml, links: S.links || null });
      else if (sh.kind === 'erd') { if (erdMode === 'archify' && erdPage) items.push({ title: sh.title, kind: 'erd', html: erdPage, links: E.links || null }); else warn.push('Tab "' + sh.title + '": sơ đồ bảng chưa vẽ được bằng archify nên không xuất.'); }
      else items.push({ title: sh.title, kind: 'free', pages: freePageSvgs() });
    }
  } finally { P.active = keep; loadSheet(P.sheets[keep]); drawDocTabs(); }
  return { items, warn };
}
const escAttr = (s) => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
function archifyPrintCss(chMm) {
  return `@media print{.reader-rail,.cards,.toolbar,.archify-toast{display:none!important}html,body{height:auto!important;min-height:0!important;padding:0!important;overflow:visible!important}.container{height:auto!important;max-width:none!important}.diagram-container{height:${chMm}mm!important;width:100%!important;overflow:visible!important;transform:none!important}.diagram-container>svg{width:100%!important;height:100%!important;max-width:none!important;max-height:none!important;min-width:0!important}}`;
}
function pdfHtml(items, o) {
  const [bw, bh] = o.paper === 'custom' ? [o.cw, o.ch] : PAPERS[o.paper] || PAPERS.A4;
  const firstFree = items[0] && items[0].kind === 'free' ? items[0].pages[0] : null;
  const land = o.orient === 'l' || (o.orient === 'auto' && (firstFree ? firstFree.w >= firstFree.h : true));
  const pw = land ? Math.max(bw, bh) : Math.min(bw, bh), ph = land ? Math.min(bw, bh) : Math.max(bw, bh), m = o.margin;
  const cw = +(pw - 2 * m - 1).toFixed(1), ch = +(ph - 2 * m - 3).toFixed(1), parts = [];   // a little slack: a block that exactly fills the sheet makes WebKit add a blank one
  for (const it of items) {
    if (it.kind === 'free') for (const pg of it.pages) parts.push(`<section class="pg"><svg viewBox="${pg.vb}" preserveAspectRatio="xMidYMid meet" xmlns="http://www.w3.org/2000/svg" font-family="${escAttr(pg.font)}">${pg.inner}</svg></section>`);
    else { const css = archifyPrintCss(Math.max(40, ch - 16)); parts.push(`<section class="pg"><iframe style="width:${cw}mm;height:${ch}mm;border:0" srcdoc="${escAttr(it.html.replace('</head>', '<style>' + css + '</style></head>'))}"></iframe></section>`); }
  }
  const html = `<!doctype html><html><head><meta charset="utf-8"><title>${escAttr(P.name)}</title><style>@page{size:${pw}mm ${ph}mm;margin:${m}mm}html,body{margin:0;background:#fff}.pg{width:${cw}mm;height:${ch}mm;break-after:page;page-break-after:always;overflow:hidden}.pg:last-child{break-after:auto;page-break-after:auto}.pg>svg{width:100%;height:100%;display:block}</style></head><body>${parts.join('')}</body></html>`;
  return { html, paperW: Math.min(pw, ph), paperH: Math.max(pw, ph), landscape: land };
}
function htmlBundle(items) {
  if (items.length === 1 && items[0].kind !== 'free') return items[0].html;
  const toHtml = (it) => it.kind === 'free' ? `<!doctype html><html><head><meta charset="utf-8"><style>html,body{margin:0;background:#fff}svg{width:100%;height:auto;display:block}</style></head><body>${it.pages.map((p) => `<svg viewBox="${p.vb}" xmlns="http://www.w3.org/2000/svg" font-family="${escAttr(p.font)}">${p.inner}</svg>`).join('')}</body></html>` : it.html;
  if (items.length === 1) return toHtml(items[0]);
  const tabs = items.map((it, i) => `<button data-i="${i}"${i ? '' : ' class="on"'}>${esc(it.title)}</button>`).join('');
  const withLinks = (it) => {   // a clickable step jumps to its tab in the bundle's own tab bar
    const html = toHtml(it); if (!it.links || (it.kind !== 'flow' && it.kind !== 'erd')) return html;
    const js = `(function(L){document.addEventListener('click',function(e){var g=e.target.closest&&e.target.closest('[data-node-id]');if(!g)return;var t=L[g.getAttribute('data-node-id')];if(t)parent.postMessage({spcGoto:t},'*')});Object.keys(L).forEach(function(id){var n=document.querySelector('[data-node-id="'+id+'"]');if(n)n.style.cursor='pointer'})})(${JSON.stringify(it.links).replace(/</g, '\\u003c')})`;
    const k = html.toLowerCase().lastIndexOf('</body>'); return k < 0 ? html : html.slice(0, k) + '<script>' + js + '<\/script>' + html.slice(k);
  };
  const frames = items.map((it, i) => `<iframe${i ? ' hidden' : ''} srcdoc="${escAttr(withLinks(it))}"></iframe>`).join('');
  return `<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(P.name)}</title><style>html,body{margin:0;height:100%;font:13px -apple-system,Segoe UI,sans-serif;background:#ececf0}.top{display:flex;gap:6px;align-items:center;padding:8px 12px;background:#fff;border-bottom:1px solid #ddd;position:sticky;top:0}.top b{margin-right:10px}.top button{border:0;background:#eee;padding:6px 12px;border-radius:8px;cursor:pointer}.top button.on{background:#007aff;color:#fff}iframe{width:100%;height:calc(100% - 46px);border:0;display:block}iframe[hidden]{display:none}</style></head><body><div class="top"><b>${esc(P.name)}</b>${tabs}</div>${frames}<script>document.querySelectorAll('.top button').forEach(function(b){b.onclick=function(){document.querySelectorAll('.top button').forEach(function(x){x.classList.toggle('on',x===b)});document.querySelectorAll('iframe').forEach(function(f,i){f.hidden=i!==+b.dataset.i})}});window.addEventListener('message',function(e){var t=e.data&&e.data.spcGoto;if(!t)return;var bs=document.querySelectorAll('.top button');for(var i=0;i<bs.length;i++){if(bs[i].textContent.trim().toLowerCase()===String(t).trim().toLowerCase()){bs[i].click();return}}})<\/script></body></html>`;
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
  const rows = P.sheets.map((s, i) => `<label class="xrow" data-k="${s.kind}"><input type="checkbox" data-i="${i}" ${i === P.active ? 'checked' : 'checked'}> <i style="color:${KINDS[s.kind][2]}">${KINDS[s.kind][1]}</i> ${esc(s.title)} <small>${KINDS[s.kind][0]}</small></label>`).join('');
  const box = openDialog('Xuất ' + P.name, `
    <div class="xgrid">
      <label>Định dạng<select id="xFmt"><option value="pdf">PDF (nhiều tab, chọn khổ giấy)</option><option value="html">HTML (một tệp, có thanh chọn tab)</option><option value="png">Ảnh PNG (chọn độ nét)</option><option value="svg">SVG (vector)</option></select></label>
      <div class="xcol"><span class="xl">Tab cần xuất</span><div class="xsel"><button id="xAll" class="mini">Chọn hết</button><button id="xCur" class="mini">Chỉ tab đang xem</button></div>${rows}</div>
      <div id="xPdf" class="xopts"><label>Khổ giấy<select id="xPaper">${Object.keys(PAPERS).map((k) => `<option value="${k}"${k === 'A4' ? ' selected' : ''}>${k} (${PAPERS[k][0]} × ${PAPERS[k][1]} mm)</option>`).join('')}<option value="custom">Tùy chỉnh (mm)</option></select></label>
        <span id="xCustom" hidden><input id="xCw" type="number" value="210" min="50"> × <input id="xCh" type="number" value="297" min="50"> mm</span>
        <label>Hướng giấy<select id="xOri"><option value="auto">Tự động (theo tab đầu)</option><option value="l">Ngang</option><option value="p">Dọc</option></select></label>
        <label>Lề<select id="xMargin"><option value="0">Không lề</option><option value="5">5 mm</option><option value="10" selected>10 mm</option><option value="15">15 mm</option><option value="20">20 mm</option></select></label>
        <p class="hint">PDF và HTML là vector nên luôn nét ở mọi cỡ phóng. Mỗi tab vừa đúng một tờ.</p></div>
      <div id="xPng" class="xopts" hidden><label>Độ nét<select id="xScale"><option value="1">Chuẩn (1×, 96 dpi)</option><option value="2" selected>Nét (2×, ~192 dpi)</option><option value="3">Rất nét (3×, ~288 dpi)</option><option value="4">In ấn (4×, ~384 dpi)</option></select></label>
        <label><input type="checkbox" id="xTrans"> Nền trong suốt</label><p class="hint">Chỉ áp dụng cho tab Vẽ tự do. Nhiều tab hoặc nhiều trang thì gộp vào một tệp .zip.</p></div>
    </div><div id="xMsg" class="hint"></div><div class="xfoot"><button id="xGo" class="primary">Xuất</button></div>`, 680);
  const $q = (s) => box.querySelector(s);
  const upd = () => {
    const f = $q('#xFmt').value; $q('#xPdf').hidden = f !== 'pdf'; $q('#xPng').hidden = f !== 'png';
    box.querySelectorAll('.xrow').forEach((r) => { const ok = kindOk[f].includes(r.dataset.k); r.classList.toggle('off', !ok); const cb = r.querySelector('input'); cb.disabled = !ok; if (!ok) cb.checked = false; });
    $q('#xCustom').hidden = $q('#xPaper').value !== 'custom';
  };
  $q('#xFmt').value = fmt; $q('#xFmt').onchange = upd; $q('#xPaper').onchange = upd; upd();
  $q('#xAll').onclick = () => box.querySelectorAll('.xrow input:not(:disabled)').forEach((c) => { c.checked = true; });
  $q('#xCur').onclick = () => box.querySelectorAll('.xrow input').forEach((c) => { c.checked = +c.dataset.i === P.active && !c.disabled; });
  $q('#xGo').onclick = async () => {
    const f = $q('#xFmt').value, idxs = [...box.querySelectorAll('.xrow input:checked')].map((c) => +c.dataset.i);
    if (!idxs.length) { $q('#xMsg').textContent = 'Chọn ít nhất một tab để xuất.'; $q('#xMsg').className = 'hint err'; return; }
    $q('#xGo').disabled = true; $q('#xMsg').className = 'hint'; $q('#xMsg').textContent = 'Đang dựng…';
    try {
      const { items, warn } = gatherSheets(idxs);
      if (!items.length) throw new Error(warn.join(' ') || 'Không có gì để xuất');
      const base = slugT(P.name);
      if (f === 'pdf') {
        const o = { paper: $q('#xPaper').value, cw: +$q('#xCw').value || 210, ch: +$q('#xCh').value || 297, orient: $q('#xOri').value, margin: +$q('#xMargin').value }, r = pdfHtml(items, o), native = window.webkit?.messageHandlers?.spcPrint;
        box.close();
        if (native) native.postMessage({ html: r.html, paperW: r.paperW, paperH: r.paperH, landscape: r.landscape });
        else { const fr = document.createElement('iframe'); fr.style.cssText = 'position:fixed;width:0;height:0;border:0'; document.body.appendChild(fr); fr.srcdoc = r.html; fr.onload = () => { fr.contentWindow.focus(); fr.contentWindow.print(); setTimeout(() => fr.remove(), 4000); }; }
        say('Trong hộp thoại in, chọn "Lưu dưới dạng PDF". ' + warn.join(' '), !!warn.length);
      } else if (f === 'html') {
        downloadBlob(base + '.html', new Blob([htmlBundle(items)], { type: 'text/html' })); box.close(); say('Đã xuất HTML ' + items.length + ' tab. ' + warn.join(' '), !!warn.length);
      } else {
        const files = [], enc = new TextEncoder(), scale = +$q('#xScale').value, trans = $q('#xTrans').checked;
        for (const it of items) { const many = it.pages.length > 1 || items.length > 1; for (let k = 0; k < it.pages.length; k++) { const pg = it.pages[k], nm = slugT(it.title) + (it.pages.length > 1 ? '-' + slugT(pg.name || 'trang-' + (k + 1)) : ''); files.push({ name: nm + (f === 'png' ? '.png' : '.svg'), data: f === 'png' ? await svgToPng(pg, scale, trans) : enc.encode(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${pg.vb}" width="${Math.round(pg.w)}" height="${Math.round(pg.h)}" font-family="${escAttr(pg.font)}">${pg.inner}</svg>`) }); } }
        if (files.length === 1) downloadBlob(base + '-' + files[0].name, new Blob([files[0].data], { type: f === 'png' ? 'image/png' : 'image/svg+xml' })); else downloadBlob(base + '.zip', makeZip(files));
        box.close(); say('Đã xuất ' + files.length + ' tệp ' + f.toUpperCase() + '. ' + warn.join(' '), !!warn.length);
      }
    } catch (e) { $q('#xMsg').textContent = e.message; $q('#xMsg').className = 'hint err'; $q('#xGo').disabled = false; }
  };
}

// ----- wiring -----
function addMenu(anchor) {
  document.querySelector('.addmenu')?.remove();
  const m = document.createElement('div'); m.className = 'addmenu';
  m.innerHTML = Object.entries(KINDS).map(([k, v]) => `<button data-k="${k}"><i style="color:${v[2]}">${v[1]}</i> ${v[0]}</button>`).join('');
  document.body.appendChild(m); const r = anchor.getBoundingClientRect(); m.style.left = r.left + 'px'; m.style.top = r.bottom + 4 + 'px';
  m.querySelectorAll('button').forEach((b) => { b.onclick = () => { m.remove(); addSheet(b.dataset.k); }; });
  setTimeout(() => document.addEventListener('click', function off() { m.remove(); document.removeEventListener('click', off); }, { once: true }), 0);
}
$('pAdd').onclick = (ev) => { ev.stopPropagation(); addMenu($('pAdd')); };
$('pName').onchange = () => { P.name = $('pName').value.trim() || 'Dự án chưa đặt tên'; $('pName').value = P.name; projectAutosave(true); };
$('bLoad').addEventListener('click', () => { window.__openAsProject = false; });
$('pVer').onclick = () => showVersions(); $('pSave').onclick = exportProjectFile;
$('bPdf').onclick = () => openExport('pdf'); $('bPage').onclick = () => openExport('html'); $('bFPng').onclick = () => openExport('png');
$('bPdf').textContent = 'Xuất PDF…'; $('bPage').textContent = 'Xuất HTML…';
$('bPdf').title = 'Xuất PDF: chọn tab, khổ giấy, lề'; $('bPage').title = 'Xuất HTML: chọn tab, gộp một tệp có thanh chọn tab';
const _setTab = setTab;
setTab = function (t) { _setTab(t); $('bPage').textContent = 'Xuất HTML…'; };

// ----- boot: the demo state becomes the first, unsaved project -----
async function projectBoot() {
  const kinds = [['flow', clone(S)], ['erd', clone(E)]];
  P = { id: puid('p'), name: 'Dự án mẫu', created: Date.now(), updated: Date.now(), active: 0, persisted: false, sheets: kinds.map(([k, d]) => ({ id: puid('s'), title: titleFromData(k, d), kind: k, data: d })) };
  if (tab === 'erd') P.active = 1;
  pSaved = ''; pInit = pSnapshot(); drawDocTabs();
  // bring in the single autosave of the older version, once
  try {
    const old = window.__embed ? null : JSON.parse(localStorage.getItem(FKEY) || 'null');
    if (old && !(await kv.get('migrated'))) {
      await kv.set('migrated', 1);
      const sheets = []; if (old.S) sheets.push({ id: puid('s'), title: titleFromData('flow', old.S), kind: 'flow', data: old.S }); if (old.E) sheets.push({ id: puid('s'), title: titleFromData('erd', old.E), kind: 'erd', data: old.E });
      if (old.F && (old.F.shapes || []).length + (old.F.pages || []).reduce((n, p) => n + (p.shapes || []).length, 0) > 0) sheets.push({ id: puid('s'), title: titleFromData('free', old.F), kind: 'free', data: old.F });
      if (sheets.length) { const id = puid('p'); await kv.set('p:' + id, { id, name: 'Bản làm dở trước đây', created: old.at, updated: old.at, active: Math.max(0, sheets.findIndex((s) => s.kind === old.tab)), sheets }); await kv.set('i:' + id, { id, name: 'Bản làm dở trước đây', updated: old.at, tabs: sheets.map((s) => [s.kind, s.title]) }); }
    }
  } catch (e) { /* ignore */ }
  if (!window.__noStart) showStart();
}
projectBoot();

async function openDemo() {
  await leaveProject();
  const kinds = [['flow', JSON.parse($('seed').textContent)], ['erd', JSON.parse($('seedErd').textContent)]];
  startProject({ id: puid('p'), name: 'Ví dụ', created: Date.now(), updated: Date.now(), active: 0, persisted: false, sheets: kinds.map(([k, d]) => ({ id: puid('s'), title: titleFromData(k, d), kind: k, data: d })) }, true);
}
