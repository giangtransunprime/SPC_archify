/* Project: several tabs (sheets) in one file, their undo history, saving, versions.
   Every editor works on its own live document; activating a tab stores the live document of the tab that is left
   (KIND[kind].data()) and loads the next one (KIND[kind].load()). */
const AUTO_KEEP = 20, SAVE_KEEP = 60, AUTO_EVERY_MS = 10 * 60 * 1000;

// Key-value store: IndexedDB, or localStorage when IndexedDB is not available.
const kv = (() => {
  let ready = null;
  const open = () => (ready ||= new Promise((res) => {
    try {
      const rq = indexedDB.open('spcflowchart-store', 1);
      rq.onupgradeneeded = () => rq.result.createObjectStore('kv'); rq.onsuccess = () => res(rq.result); rq.onerror = () => res(null); rq.onblocked = () => res(null);
    } catch (e) { res(null); }
  }));
  const run = async (how, fn) => { const d = await open(); return new Promise((res, rej) => { const tx = d.transaction('kv', how), r = fn(tx.objectStore('kv')); tx.oncomplete = () => res(r && r.result); tx.onerror = tx.onabort = () => rej(tx.error || new Error('ghi không thành công')); }); };
  const L = 'spckv.';
  return {
    async get(k) { try { if (await open()) { const v = await run('readonly', (s) => s.get(k)); return v === undefined ? null : v; } const t = localStorage.getItem(L + k); return t ? JSON.parse(t) : null; } catch (e) { return null; } },
    async set(k, v) { try { if (await open()) await run('readwrite', (s) => s.put(v, k)); else localStorage.setItem(L + k, JSON.stringify(v)); return true; } catch (e) { return false; } },
    async del(k) { try { if (await open()) await run('readwrite', (s) => s.delete(k)); else localStorage.removeItem(L + k); } catch (e) { /* the entry stays */ } },
    async keys(prefix) { try { if (await open()) return ((await run('readonly', (s) => s.getAllKeys())) || []).filter((k) => String(k).startsWith(prefix)); return Object.keys(localStorage).filter((k) => k.startsWith(L + prefix)).map((k) => k.slice(L.length)); } catch (e) { return []; } },
  };
})();

let P = null;            // the open project
const PH = {};           // undo history and view per sheet id (kept while the app is open, not saved)
let pSaved = '', pInit = '', lastVerAt = Date.now(), lastVerSnap = '', pSaving = null, closedTab = null;

const titleFromData = (kind, d) => (d && d.meta && d.meta.title) || kindInfo({ kind, data: d }).label;
const makeSheet = (kind, data, title) => ({ id: puid('s'), title: title || titleFromData(kind, data), kind, data });
const makeProject = (name, sheets, more) => ({ id: puid('p'), name: name || 'Dự án chưa đặt tên', created: Date.now(), updated: Date.now(), active: 0, persisted: false, sheets, ...(more || {}) });
function freeTitle(t) { const used = new Set(P ? P.sheets.map((s) => s.title.trim().toLowerCase()) : []); if (!used.has(t.trim().toLowerCase())) return t; let n = 2; while (used.has((t + ' ' + n).toLowerCase())) n++; return t + ' ' + n; }   // links go by tab title, so two tabs do not share one

function storeSheet() {   // put the live state of the open tab back into the project
  if (!P) return; const sh = P.sheets[P.active]; if (!sh || badTab === sh) return; const k = kindOf(sh.kind); sh.data = k.data(); PH[sh.id] = k.hist();
}
let badTab = null, badWhy = '';   // the open tab when its data cannot be read: shown as such, and never written over
function loadSheet(sh) {
  badTab = null; try { kindOf(sh.kind).load(clone(sh.data), PH[sh.id]); setTab(sh.kind); } catch (e) { badTab = sh; badWhy = String(e?.message || e); setTab('bad'); }
}
const pSnapshot = () => JSON.stringify({ name: P.name, active: P.active, sheets: P.sheets.map((s) => ({ id: s.id, title: s.title, kind: s.kind, data: s.data })) });

// ----- sheets -----
function activateSheet(i) {
  if (!P || !P.sheets[i] || i === P.active) return;
  commitField(); closeInline(true); storeSheet(); P.active = i; loadSheet(P.sheets[i]); drawDocTabs(); autosave(true);
}
function addSheet(kind, data, title) {
  commitField(); closeInline(true); storeSheet(); const d = data || kindOf(kind).blank(), sh = makeSheet(kind, d, title); sh.title = freeTitle(sh.title);
  P.sheets.push(sh); P.active = P.sheets.length - 1; loadSheet(sh); drawDocTabs(); autosave(true); return sh;
}
function addBehind(kind, data, title) {   // a new tab while the open one stays in front
  storeSheet(); const sh = makeSheet(kind, data || kindOf(kind).blank(), title); sh.title = freeTitle(sh.title); P.sheets.push(sh); drawDocTabs(); autosave(); return sh;
}
function addSheets(list) {   // several tabs that may lead to each other: where one has to take another name, the links between them follow
  commitField(); closeInline(true); storeSheet(); const made = list.map((s) => { const sh = makeSheet(s.kind, clone(s.data), s.title), was = sh.title; sh.title = freeTitle(was); P.sheets.push(sh); return [was, sh]; });
  for (const [, sh] of made) { const k = kindOf(sh.kind); if (k.relink) try { k.relink(sh.data, (t) => made.find(([was]) => sameTitle(was, t))?.[1].title ?? t); } catch (e) { /* its own tab says what is wrong */ } } P.active = P.sheets.length - 1; loadSheet(P.sheets[P.active]); drawDocTabs(); autosave(true);
}
function closeSheet(i) {
  if (P.sheets.length < 2) { say('Dự án phải còn ít nhất một tab', true); return; }
  storeSheet(); const was = i === P.active, [sh] = P.sheets.splice(i, 1); closedTab = { sh, i, ph: PH[sh.id], pid: P.id }; delete PH[sh.id];
  if (i < P.active) P.active--; if (P.active >= P.sheets.length) P.active = P.sheets.length - 1;
  if (was) loadSheet(P.sheets[P.active]); drawDocTabs(); autosave(true); const n = refsTo(sh.title); say('Đã đóng tab "' + sh.title + '"' + (n ? '. Còn ' + n + ' chỗ trong dự án dẫn tới tab này' : ''), false, ['Mở lại', reopenTab]);
}
function reopenTab() {
  if (!closedTab || closedTab.pid !== P.id) { say('Không có tab nào vừa đóng', true); return; }
  storeSheet(); const { sh, i, ph } = closedTab; closedTab = null; if (ph) PH[sh.id] = ph; P.active = Math.min(i, P.sheets.length); P.sheets.splice(P.active, 0, sh); loadSheet(sh); drawDocTabs(); autosave(true);
}
function copySheet(i) { storeSheet(); const s = P.sheets[i]; addSheet(s.kind, clone(s.data), s.title + ' (bản sao)'); moveSheet(P.sheets.length - 1, i + 1); }
// ----- links between tabs go by title, see links-pane.js -----
const sameTitle = (a, b) => String(a || '').trim().toLowerCase() === String(b || '').trim().toLowerCase();
function retitleLinks(oldT, newT) {   // after a tab is renamed, links that pointed at it follow, in the undo history too
  const fn = (t) => (sameTitle(t, oldT) ? newT : t), past = (list) => (list || []).map((x) => { try { const d = JSON.parse(x); return d && typeof d === 'object' ? (kindRelink(d, fn), JSON.stringify(d)) : x; } catch (e) { return x; } });
  let kindRelink = null; storeSheet();
  for (const sh of P.sheets) { const k = kindOf(sh.kind); if (!k.relink) continue; try { k.relink(sh.data, fn); } catch (e) { continue; /* its own tab says what is wrong */ } kindRelink = k.relink; const h = PH[sh.id]; if (h) { h.h = past(h.h); h.f = past(h.f); } }
  loadSheet(P.sheets[P.active]);
}
function setTitle(i, v) {
  const old = P.sheets[i].title; v = String(v || '').trim(); if (!v || v === old) { drawDocTabs(); return; }
  if (P.sheets.some((s, j) => j !== i && sameTitle(s.title, v))) { say('Đã có tab tên "' + v + '". Mỗi tab cần một tên riêng để liên kết đúng.', true); drawDocTabs(); return; }
  P.sheets[i].title = v; peek.renamed(old, v); if (!sameTitle(old, v)) retitleLinks(old, v); drawDocTabs(); autosave(true);
}
function renameSheet(i) {   // edit the name inside the tab itself
  const el = $('docTabs').querySelector(`.dtab[data-i="${i}"]`), t = el?.querySelector('.dt'); if (!t) return;
  const inp = document.createElement('input'); inp.className = 'dtin'; inp.value = P.sheets[i].title; inp.size = Math.max(8, inp.value.length + 1); el.draggable = false; t.replaceWith(inp); inp.focus(); inp.select(); let open = true;
  const fin = (keep) => { if (!open) return; open = false; keep ? setTitle(i, inp.value) : drawDocTabs(); };
  inp.onblur = () => fin(true); inp.onkeydown = (ev) => { ev.stopPropagation(); if (ev.key === 'Enter' && !ev.isComposing) fin(true); else if (ev.key === 'Escape') fin(false); }; inp.onclick = inp.ondblclick = (ev) => ev.stopPropagation();
}
function moveSheet(from, to) {
  if (from === to || to < 0 || to >= P.sheets.length) return; storeSheet(); const cur = P.sheets[P.active], [m] = P.sheets.splice(from, 1); P.sheets.splice(to, 0, m); P.active = P.sheets.indexOf(cur); drawDocTabs(); autosave(true);
}
const fitName = () => { $('pName').style.width = clamp(Core.textWidth($('pName').value || $('pName').placeholder, 13.5, true) + 24, 90, 300) + 'px'; };   // as wide as the name of the project
function drawDocTabs() {
  if (!P) return; $('pName').value = P.name; fitName();
  $('docTabs').innerHTML = P.sheets.map((s, i) => `<div class="dtab${i === P.active ? ' on' : ''}" draggable="true" role="tab" aria-selected="${i === P.active}" data-i="${i}" title="${esc(kindInfo(s).label)}. Nhấp đúp để đổi tên. Kéo để đổi chỗ, hoặc kéo vào hình để nối. Bấm chuột phải để xem lệnh">${kindMark(s)}<span class="dt">${esc(s.title)}</span><button class="dx" title="Đóng tab" aria-label="Đóng tab ${esc(s.title)}">×</button></div>`).join('');
  $('docTabs').querySelectorAll('.dtab').forEach((el) => {
    const i = +el.dataset.i;
    el.onclick = (ev) => { if (ev.target.classList.contains('dx')) { closeSheet(i); return; } activateSheet(i); };
    el.ondblclick = (ev) => { if (!ev.target.classList.contains('dx')) renameSheet(i); };
    el.oncontextmenu = (ev) => { ev.preventDefault(); popAt(ev.clientX, ev.clientY, [['Đổi tên', () => renameSheet(i)], ['Nhân bản tab', () => copySheet(i)], ['Sang trái', () => moveSheet(i, i - 1), { off: i === 0 }], ['Sang phải', () => moveSheet(i, i + 1), { off: i === P.sheets.length - 1 }], '-', ['Mở lại tab vừa đóng', reopenTab, { off: !closedTab || closedTab.pid !== P.id }], ['Đóng tab', () => closeSheet(i), { danger: true, off: P.sheets.length < 2 }]]); };
    el.ondragstart = (ev) => { ev.dataTransfer.setData('text/spc-tab', String(i)); ev.dataTransfer.effectAllowed = 'all'; };   // onto another tab: change places; onto a drawing: link or show it there
    el.ondragover = (ev) => { if (ev.dataTransfer.types.includes('text/spc-tab')) { ev.preventDefault(); el.classList.add('over'); } };
    el.ondragleave = () => el.classList.remove('over');
    el.ondrop = (ev) => { el.classList.remove('over'); const f = ev.dataTransfer.getData('text/spc-tab'); if (f !== '') { ev.preventDefault(); moveSheet(+f, i); } };
  });
  $('docTabs').querySelector('.dtab.on')?.scrollIntoView({ block: 'nearest', inline: 'nearest' }); tabArrows();
  $('bCombo').disabled = !(P.sheets.some((s) => s.kind === 'flow') && P.sheets.some((s) => s.kind === 'erd')); fileMark(); emStale(); drawBack();
}
function tabArrows() { const el = $('docTabs'), over = el.scrollWidth > el.clientWidth + 2; $('tabL').hidden = $('tabR').hidden = !over; if (over) { $('tabL').disabled = el.scrollLeft < 2; $('tabR').disabled = el.scrollLeft + el.clientWidth > el.scrollWidth - 2; } }
$('tabL').onclick = () => $('docTabs').scrollBy({ left: -240, behavior: 'smooth' }); $('tabR').onclick = () => $('docTabs').scrollBy({ left: 240, behavior: 'smooth' }); $('docTabs').onscroll = tabArrows; window.addEventListener('resize', tabArrows);

// ----- saving in the app -----
let saveTimer = 0;
function autosave(now) { clearTimeout(saveTimer); ddSoon(); if (now) return projectSave(); saveTimer = setTimeout(projectSave, 700); return undefined; }
const bodyOf = (p) => ({ id: p.id, name: p.name, created: p.created, updated: p.updated, active: p.active, sheets: p.sheets, file: p.file || null, fileName: p.fileName || '', fileRO: !!p.fileRO, fileMtime: p.fileMtime || 0, fileHash: p.fileHash || '', fileClean: p.fileClean || '', fileSeenHash: p.fileSeenHash || '', pinned: !!p.pinned, source: p.source || null });
async function projectSave() {   // runs one at a time; a change made while a save is under way is saved right after it
  while (pSaving) await pSaving; if (!P) return;
  storeSheet(); fileMark(); const snap = pSnapshot(), p = P; if (snap === pSaved || (snap === pInit && !p.persisted)) return;
  pSaving = (async () => {
    p.updated = Date.now(); p.persisted = true; const body = JSON.parse(JSON.stringify(bodyOf(p)));
    const ok = await kv.set('p:' + p.id, body); await kv.set('i:' + p.id, indexOf(body));
    if (ok) { pSaved = snap; backupSoon(body); driveSoon(); } else say('Chưa lưu được vào bộ nhớ của ứng dụng (có thể đã đầy). Hãy lưu dự án ra tệp.', true);
    if (p === P) { emStale(); peek.refresh(); } if (p === P && snap !== lastVerSnap && Date.now() - lastVerAt > AUTO_EVERY_MS) await createVersion('Tự động', true);
  })();
  try { await pSaving; } finally { pSaving = null; }
}
window.spcDirty = () => { try { if (!P) return false; storeSheet(); if (P.file && P.fileHash) return behindFile(P); const s = pSnapshot(); return s !== pSaved && !(s === pInit && !P.persisted); } catch (e) { return false; } };
window.addEventListener('pagehide', () => { projectSave(); }); window.addEventListener('blur', () => { projectSave(); });

// ----- versions -----
async function createVersion(label, auto, kind, pin) {
  if (!P) return null; storeSheet(); const snap = pSnapshot(); if (snap === lastVerSnap && (auto || (kind === 'save' && !label && !pin && (await listVersionsOf(P.id)).length))) return null;   // nothing new: a plain save adds nothing, a named, pinned or first one is still kept
  const at = Date.now(), key = P.id + ':' + at, pid = P.id; let sum = ''; try { if (lastVerSnap) sum = diffSummary(diffProject(JSON.parse(lastVerSnap).sheets, P.sheets)); } catch (e) { sum = ''; }
  const nm = label || (kind === 'save' ? 'Lưu ' + new Date(at).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }) : auto ? 'Tự động' : 'Phiên bản'), tabs = P.sheets.length;
  lastVerAt = at; lastVerSnap = snap; await kv.set('v:' + key, JSON.parse(snap));
  await kv.set('vi:' + key, { at, label: nm, auto: !!auto, kind: kind || (auto ? 'auto' : 'named'), named: !!label && !auto, sum, pinned: !!pin, size: snap.length, tabs });
  await pruneVersions(pid); return key;
}
async function listVersionsOf(pid) { const out = []; for (const k of await kv.keys('vi:' + pid + ':')) { const v = await kv.get(k); if (v) out.push({ ...v, key: k.slice(3) }); } return out.sort((a, b) => b.at - a.at); }
async function pruneVersions(pid) {   // named and pinned versions stay; automatic ones and plain saves keep the newest
  const free = (await listVersionsOf(pid)).filter((v) => !v.pinned && !v.named);
  for (const v of [...free.filter((x) => x.auto).slice(AUTO_KEEP), ...free.filter((x) => x.kind === 'save').slice(SAVE_KEEP)]) { await kv.del('v:' + v.key); await kv.del('vi:' + v.key); }
}
async function restoreVersion(key) {
  const v = await kv.get('v:' + key); if (!v) { say('Không đọc được phiên bản này', true); return; }
  await createVersion('Trước khi khôi phục', true); for (const s of P.sheets) delete PH[s.id];
  P.name = v.name || P.name; P.sheets = v.sheets.map((s) => ({ ...s })); P.active = Math.min(v.active || 0, P.sheets.length - 1);
  loadSheet(P.sheets[P.active]); drawDocTabs(); await projectSave(); say('Đã khôi phục phiên bản. Bản trước đó được giữ trong lịch sử.');
}

// ----- projects -----
async function recentProjects() { const list = await Promise.all((await kv.keys('i:')).map((k) => kv.get(k))); return list.filter(Boolean).sort((a, b) => b.updated - a.updated); }
async function leaveProject() { if (P) { commitField(); closeInline(true); await projectSave(); if (P.persisted) await createVersion('Khi đóng dự án', true); } }
function startProject(p, fresh) {
  peek.closeAll(); wayBack = { ids: [], at: '' }; P = p; for (const k of Object.keys(PH)) delete PH[k]; closedTab = null; P.active = clamp(P.active || 0, 0, P.sheets.length - 1);
  P.sheets.forEach((sh, i) => { if (i === P.active) return; const k = kindOf(sh.kind); try { k.load(clone(sh.data)); sh.data = k.data(); } catch (e) { /* its own tab says what is wrong */ } });   // every tab in its normal form, so looking at one later does not count as a change
  loadSheet(P.sheets[P.active]); storeSheet(); drawDocTabs();
  pSaved = pSnapshot(); pInit = fresh ? pSaved : ''; lastVerSnap = pSaved; lastVerAt = Date.now(); hideFileBanner(); fileMark(); gdWarned = false; driveNote();
}
async function beginProject(p, keep) {   // keep: listed in Trang chủ at once, otherwise only after its first change
  await leaveProject(); startProject(p, !keep); if (keep) { pSaved = ''; await projectSave(); }
}
async function newProject(kind, data, title) { const d = data || kindOf(kind).blank(), t = title || titleFromData(kind, d); await beginProject(makeProject(data ? t : '', [makeSheet(kind, d, t)]), !!data); }
async function openProject(id) {
  const body = await kv.get('p:' + id); if (!body) { say('Không mở được dự án này', true); return false; }
  await leaveProject(); body.persisted = true; startProject(body, false); return true;
}
async function deleteProject(id) { for (const k of await kv.keys('vi:' + id + ':')) { await kv.del('v:' + k.slice(3)); await kv.del(k); } await kv.del('p:' + id); await kv.del('i:' + id); await kv.del('bk:' + id); }

// ----- reading files -----
function importProject(j, fileName) {   // a tab of a kind this version does not know is kept as it is
  const sheets = (Array.isArray(j.sheets) ? j.sheets : []).filter((s) => s && s.kind && s.data && typeof s.data === 'object').map((s) => ({ id: puid('s'), title: String(s.title || titleFromData(s.kind, s.data)), kind: String(s.kind), data: s.data }));
  if (!sheets.length) throw new Error('tệp dự án không có tab nào');
  return makeProject(j.name || (fileName || 'Dự án').replace(/\.(spcproj\.json|json)$/i, ''), sheets, { active: clamp(+j.active || 0, 0, sheets.length - 1) });
}
const bareName = (n) => String(n || '').split('/').pop().replace(/(\.[a-z]+)?\.(json|xml|drawio|png|svg|mmd|mermaid)$/i, '');
/* The one place that recognises a file. Returns {project} or {kind, data, title}; nothing on screen changes. */
async function readFile(name, text) {
  if (/\.(png|svg)$/i.test(name)) { const own = /\.svg$/i.test(name) ? Core.unpackSvg(text) : text; if (!own) throw new Error('ảnh này không kèm dữ liệu sơ đồ. Muốn dùng làm hình, hãy kéo ảnh vào trang vẽ tự do'); const r = await readFile(name.replace(/\.(drawio\.)?(png|svg)$/i, ''), own); if (!r.project) return r; if (r.project.sheets.length > 1) return r; const [s] = r.project.sheets; return { kind: s.kind, data: s.data, title: s.title }; }
  if (/^﻿?\s*</.test(text)) return { kind: 'free', data: await freeFromDrawio(text, name), title: bareName(name) || 'Bản vẽ' };
  if (/\.(mmd|mermaid)$/i.test(name) || Core.isMermaid(text)) { const r = Core.readMermaid(text); return { kind: r.kind, data: await kindOf(r.kind).read(r.data), title: r.title }; }
  let j; try { j = JSON.parse(text.replace(/^﻿/, '')); } catch (e) { throw new Error('nội dung không phải JSON hoặc .drawio'); }
  if (j && j.diagram_type === 'spc-project') return { project: importProject(j, name) };
  if (j && Array.isArray(j.templates)) throw new Error('đây là kho mẫu, hãy nhập ở Dự án > Kho mẫu > Nhập kho');
  for (const [kind, k] of Object.entries(KIND)) if (k.accepts && j && k.accepts(j)) { const data = await k.read(j); return { kind, data, title: bareName(name) || titleFromData(kind, data) }; }
  throw new Error('chưa hỗ trợ loại nội dung này' + (j && j.diagram_type ? ' (' + j.diagram_type + ')' : ''));
}
async function openJsonText(name, text) {   // a diagram file becomes a new tab of the open project, a project file opens as a project
  try {
    const r = await readFile(name, text); hideStart();
    if (r.project) { await beginProject(r.project, true); say('Đã mở dự án ' + r.project.name); } else { addSheet(r.kind, r.data, r.title); say('Đã mở ' + name + ' thành tab mới'); }
  } catch (e) { say('Không mở được ' + name + ': ' + e.message, true); }
}
function projectFileText(p) { p = p || P; return JSON.stringify({ diagram_type: 'spc-project', version: 1, name: p.name, active: p.active, sheets: p.sheets.map((s) => ({ title: s.title, kind: s.kind, data: s.data })) }, null, 2); }
const hashText = (t) => { let h = 5381; for (let i = 0; i < t.length; i++) h = ((h << 5) + h + t.charCodeAt(i)) | 0; return String(h); };
const slugT = (t) => String(t || 'tab').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').toLowerCase() || 'tab';

// ----- wiring -----
$('pAdd').onclick = () => openGallery('tab');
$('pName').onchange = () => { P.name = $('pName').value.trim() || 'Dự án chưa đặt tên'; $('pName').value = P.name; autosave(true); };
$('pName').oninput = fitName; $('pName').onkeydown = (ev) => { if (ev.key === 'Enter') $('pName').blur(); };

// ----- boot: a copy saved with its project opens that project, otherwise the example is behind the Home screen -----
const demoSheets = () => [makeSheet('flow', JSON.parse($('seed').textContent)), makeSheet('erd', JSON.parse($('seedErd').textContent))];
const openDemo = () => beginProject(makeProject('Ví dụ', demoSheets()), false);
async function projectBoot() {
  const own = JSON.parse($('seedProject').textContent); if (own) { startProject(importProject(own, ''), true); return; }
  startProject(makeProject('Dự án mẫu', demoSheets()), true);
  if (!window.__noStart) { showHome(); driveWelcome(); } setTimeout(backupSweep, 1500);
}
