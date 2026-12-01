// ---------- Home (recent projects), files on disk, version browser, side-by-side ----------
const ICONS = { clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>', pin: '<path d="M12 17v5M9 3h6l-1 6 3 3H7l3-3z"/>', folder: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>', file: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/>', grid: '<rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="4" width="7" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="7" rx="1.5"/><rect x="13" y="13" width="7" height="7" rx="1.5"/>', search: '<circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4-4"/>', check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>', dots: '<circle cx="5" cy="12" r="1.2"/><circle cx="12" cy="12" r="1.2"/><circle cx="19" cy="12" r="1.2"/>', arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>', dot: '<circle cx="12" cy="12" r="5" fill="currentColor"/>', sbl: '<rect x="3.5" y="5" width="17" height="14" rx="2.5"/><path d="M9.5 5v14"/>', sbr: '<rect x="3.5" y="5" width="17" height="14" rx="2.5"/><path d="M14.5 5v14"/>' };
const ic = (n, c) => `<svg class="ic${c ? ' ' + c : ''}" viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[n] || ''}</svg>`;
const fileBridge = () => window.webkit?.messageHandlers?.spcFile;
const nativeFiles = () => !!fileBridge();
const hashText = (t) => { let h = 5381; for (let i = 0; i < t.length; i++) h = ((h << 5) + h + t.charCodeAt(i)) | 0; return String(h); };
const fmtWhen = (t) => {
  const d = new Date(t), now = new Date(), hm = d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
  const day = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  if (day(d) === day(now)) return 'Hôm nay ' + hm;
  if (day(d) === day(now) - 86400000) return 'Hôm qua ' + hm;
  return d.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: d.getFullYear() === now.getFullYear() ? undefined : 'numeric' }) + ' ' + hm;
};

// ----- project <-> file text -----
function projectFileText(p) {
  p = p || P;
  return JSON.stringify({ diagram_type: 'spc-project', version: 1, name: p.name, active: p.active, sheets: p.sheets.map((s) => ({ title: s.title, kind: s.kind, data: s.data })) }, null, 2);
}
const fileSlug = (p) => (slugT(p.name) || 'du-an') + '.spcproj.json';

// ----- comparing two states of a project -----
const NOUN = { flow: ['bước', 'làn', 'mũi tên'], erd: ['bảng', 'cột', 'quan hệ'], free: ['hình', 'đường nối', ''] };
function itemsOf(sh) {   // [[group, id, text]] so two states can be compared by id
  const d = sh.data || {}, out = [];
  if (sh.kind === 'flow') {
    for (const s of d.steps || []) out.push([0, s.id, (s.label || '') + '|' + s.lane + '|' + (s.shape || '') + '|' + (s.description || '')]);
    for (const l of d.lanes || []) out.push([1, l.id, l.label || '']);
    for (const e of d.edges || []) out.push([2, e.from + '>' + e.to, e.label || '']);
  } else if (sh.kind === 'erd') {
    for (const t of d.entities || []) { out.push([0, t.id, (t.label || '') + '|' + (t.sublabel || '')]); for (const a of t.attributes || []) out.push([1, t.id + '.' + a.name, (a.type || '') + '|' + (a.key || '') + '|' + (a.references || '')]); }
    for (const r of d.relationships || []) out.push([2, r.from + '>' + r.to, '']);
  } else {
    const pages = d.pages && d.pages.length ? d.pages : [{ shapes: d.shapes || [], edges: d.edges || [] }];
    for (const pg of pages) { for (const s of pg.shapes || []) out.push([0, s.id, (s.text || '') + '|' + s.type + '|' + Math.round(s.x) + ',' + Math.round(s.y) + '|' + Math.round(s.w) + ',' + Math.round(s.h) + (s.attrs ? '|' + JSON.stringify(s.attrs) : '')]); for (const e of pg.edges || []) out.push([1, e.id, JSON.stringify([e.a, e.b, e.kind])]); }
  }
  return out;
}
const labelOf = (sh, g, id) => { const d = sh.data || {}; if (sh.kind === 'flow') { if (g === 0) return (d.steps || []).find((s) => s.id === id)?.label || id; if (g === 1) return (d.lanes || []).find((l) => l.id === id)?.label || id; } return id; };
function diffSheet(a, b) {   // a = older, b = newer (either may be null)
  const ia = new Map((a ? itemsOf(a) : []).map((x) => [x[0] + ':' + x[1], x])), ib = new Map((b ? itemsOf(b) : []).map((x) => [x[0] + ':' + x[1], x]));
  const r = { add: [], del: [], mod: [], kind: (b || a).kind };
  for (const [k, x] of ib) { const o = ia.get(k); if (!o) r.add.push([x[0], labelOf(b, x[0], x[1])]); else if (o[2] !== x[2]) r.mod.push([x[0], labelOf(b, x[0], x[1])]); }
  for (const [k, x] of ia) if (!ib.has(k)) r.del.push([x[0], labelOf(a, x[0], x[1])]);
  return r;
}
function diffProject(oldS, newS) {   // sheets matched by id, then by kind and title
  const used = new Set(), res = [];
  for (const n of newS) {
    const o = oldS.find((x) => !used.has(x) && x.id && x.id === n.id) || oldS.find((x) => !used.has(x) && x.kind === n.kind && x.title === n.title);
    if (o) used.add(o); res.push({ title: n.title, kind: n.kind, state: o ? 'same' : 'new', ...diffSheet(o || null, n) });
  }
  for (const o of oldS) if (!used.has(o)) res.push({ title: o.title, kind: o.kind, state: 'gone', ...diffSheet(o, null) });
  return res;
}
function diffSummary(diff) {
  let add = [0, 0, 0], del = [0, 0, 0], mod = 0, tabs = 0;
  for (const d of diff) { if (d.state !== 'same') tabs++; d.add.forEach((x) => add[x[0]]++); d.del.forEach((x) => del[x[0]]++); mod += d.mod.length; }
  const parts = [], kinds = [...new Set(diff.map((d) => d.kind))], noun = (g) => (NOUN[kinds.length === 1 ? kinds[0] : 'flow'][g] || 'mục');
  const A = add.reduce((a, b) => a + b, 0), D = del.reduce((a, b) => a + b, 0);
  if (A) parts.push('+' + A + ' ' + (add.filter(Boolean).length === 1 ? noun(add.findIndex(Boolean)) : 'mục'));
  if (D) parts.push('−' + D + ' ' + (del.filter(Boolean).length === 1 ? noun(del.findIndex(Boolean)) : 'mục'));
  if (mod) parts.push('sửa ' + mod + ' mục');
  if (tabs) parts.push((tabs === 1 ? '' : tabs + ' ') + 'tab đổi');
  return parts.length ? parts.join(', ') : 'không đổi';
}

// ----- small previews (thumbnails and the larger preview) -----
function miniSvg(sh, w, h, labels) {
  const d = sh.data || {}, g = [], T = (x, y, t, fs) => labels ? `<text x="${x}" y="${y}" font-size="${fs}" text-anchor="middle" fill="currentColor" opacity=".8">${esc(String(t).slice(0, 16))}</text>` : '';
  const S = 'stroke="currentColor" stroke-opacity=".55" fill="none" stroke-width="1"';
  if (sh.kind === 'flow') {
    const lanes = d.lanes || [], steps = d.steps || [], rows = Math.max(1, ...steps.map((s) => s.row || 1)), cw = w / Math.max(1, lanes.length), rh = h / (rows + 0.6), pos = {};
    lanes.forEach((l, i) => { if (i) g.push(`<line x1="${i * cw}" y1="0" x2="${i * cw}" y2="${h}" stroke="currentColor" stroke-opacity=".12"/>`); });
    for (const s of steps) { const li = Math.max(0, lanes.findIndex((l) => l.id === s.lane)), bw = cw * 0.74, bh = Math.min(rh * 0.62, labels ? 22 : 14), x = li * cw + (cw - bw) / 2, y = ((s.row || 1) - 0.5) * rh; pos[s.id] = [x + bw / 2, y + bh / 2, bh]; }
    for (const e of d.edges || []) { const a = pos[e.from], b = pos[e.to]; if (a && b) g.push(`<line x1="${a[0]}" y1="${a[1] + a[2] / 2}" x2="${b[0]}" y2="${b[1] - b[2] / 2}" stroke="currentColor" stroke-opacity=".4"/>`); }
    for (const s of steps) { const p = pos[s.id], bw = cw * 0.74, bh = p[2], x = p[0] - bw / 2, y = p[1] - bh / 2; g.push(s.shape === 'decision' ? `<polygon points="${p[0]},${y} ${x + bw},${p[1]} ${p[0]},${y + bh} ${x},${p[1]}" ${S}/>` : `<rect x="${x}" y="${y}" width="${bw}" height="${bh}" rx="${s.shape === 'terminator' ? bh / 2 : 2.5}" ${S}/>`, T(p[0], p[1] + 3, s.label || '', Math.min(9, bh * 0.5))); }
  } else if (sh.kind === 'erd') {
    const ents = d.entities || [], P2 = ents.map((t, i) => ({ t, x: (t.pos ? t.pos[0] : (t.col || 0) * 340 + 40), y: (t.pos ? t.pos[1] : (t.row || 0) * 300 + 40), w: t.width || 260, h: 40 + (t.attributes || []).length * 22 }));
    const x0 = Math.min(0, ...P2.map((p) => p.x)), y0 = Math.min(0, ...P2.map((p) => p.y)), W = Math.max(300, ...P2.map((p) => p.x + p.w)) - x0, H = Math.max(200, ...P2.map((p) => p.y + p.h)) - y0, k = Math.min(w / W, h / H) * 0.94;
    for (const p of P2) { g.push(`<rect x="${(p.x - x0) * k + 2}" y="${(p.y - y0) * k + 2}" width="${p.w * k}" height="${p.h * k}" rx="2" ${S}/><line x1="${(p.x - x0) * k + 2}" y1="${(p.y - y0 + 28) * k + 2}" x2="${(p.x - x0 + p.w) * k + 2}" y2="${(p.y - y0 + 28) * k + 2}" stroke="currentColor" stroke-opacity=".3"/>`, T((p.x - x0 + p.w / 2) * k + 2, (p.y - y0 + 18) * k + 2 + 3, p.t.label || p.t.id, Math.min(10, 14 * k + 3))); }
    for (const r of d.relationships || []) { const a = P2.find((p) => p.t.id === r.from), b = P2.find((p) => p.t.id === r.to); if (a && b) g.push(`<line x1="${(a.x - x0 + a.w / 2) * k + 2}" y1="${(a.y - y0 + a.h / 2) * k + 2}" x2="${(b.x - x0 + b.w / 2) * k + 2}" y2="${(b.y - y0 + b.h / 2) * k + 2}" stroke="currentColor" stroke-opacity=".35"/>`); }
  } else {
    const pages = d.pages && d.pages.length ? d.pages : [{ shapes: d.shapes || [], edges: d.edges || [] }], pg = pages[Math.min(d.cur || 0, pages.length - 1)], sp = pg.shapes || [];
    if (sp.length) {
      const x0 = Math.min(...sp.map((s) => s.x)), y0 = Math.min(...sp.map((s) => s.y)), W = Math.max(...sp.map((s) => s.x + s.w)) - x0 || 1, H = Math.max(...sp.map((s) => s.y + s.h)) - y0 || 1, k = Math.min(w / W, h / H) * 0.94, ox = (w - W * k) / 2, oy = (h - H * k) / 2;
      for (const s of sp) if (s.type === 'image') g.push(`<rect x="${(s.x - x0) * k + ox}" y="${(s.y - y0) * k + oy}" width="${s.w * k}" height="${s.h * k}" fill="currentColor" fill-opacity=".12"/>`); else g.push(`<rect x="${(s.x - x0) * k + ox}" y="${(s.y - y0) * k + oy}" width="${s.w * k}" height="${s.h * k}" rx="${s.type === 'round' || s.type === 'ellipse' ? Math.min(s.h * k / 2, 8) : 1.5}" ${S}/>`, T((s.x - x0 + s.w / 2) * k + ox, (s.y - y0 + s.h / 2) * k + oy + 3, s.text || '', Math.min(9, s.h * k * 0.5)));
    }
  }
  return `<svg viewBox="0 0 ${w} ${h}" width="100%" height="100%" preserveAspectRatio="xMidYMid meet" aria-hidden="true" style="color:var(--text-secondary)">${g.join('')}</svg>`;
}

// ----- saving to a file on disk, with a version -----
function toastTop(msg, bad) { say(msg, !!bad); }
async function writeToDisk(saveAs, versionName, pin) {
  storeSheet(); const text = projectFileText();
  if (!nativeFiles()) { exportProjectFile(); await createVersion(versionName || null, false, 'save', pin); P.fileHash = hashText(text); await projectSave(); return true; }
  let r;
  if (!P.file || saveAs) { r = await fileBridge().postMessage({ op: 'saveAs', name: fileSlug(P), text }); if (!r) return false; P.file = r.path; P.fileMtime = r.mtime; }
  else { const mt = await fileBridge().postMessage({ op: 'write', path: P.file, text }); P.fileMtime = mt; }
  P.fileHash = hashText(text); P.fileSeenHash = P.fileHash;
  const key = await createVersion(versionName || null, false, 'save', pin);
  P.persisted = true; await projectSave(true); hideFileBanner(); drawDocTabs();
  const info = key ? (await kv.get('vi:' + key)) : null;
  toastTop('Đã lưu ' + P.file.split('/').pop() + (info && info.sum && info.sum !== 'không đổi' ? ' · ' + info.sum : ''));
  return true;
}
function saveSheetDialog(saveAs) {
  storeSheet(); const last = (P.file || '').split('/').pop();
  const box = openDialog(saveAs || !P.file ? 'Lưu "' + P.name + '"' : 'Lưu vào ' + last, `
    <div class="sv"><div class="svrow"><span class="svl">Vị trí</span><span class="svv">${P.file && !saveAs ? esc(P.file) : 'Chọn ở bước tiếp theo'}</span></div>
    <label class="svl" for="vName">Tên phiên bản (không bắt buộc)</label><input id="vName" type="text" placeholder="Ví dụ: Bản gửi anh Giang">
    <label class="svck"><input id="vPin" type="checkbox"> Ghim phiên bản này, giữ mãi</label>
    <p class="svnote">Mỗi lần lưu tạo một phiên bản kèm tóm tắt thay đổi. Phiên bản tự động giữ ${AUTO_KEEP} bản gần nhất, bản có tên hoặc ghim giữ mãi.</p></div>
    <div class="xfoot"><button id="vNo">Hủy</button><button id="vGo" class="primary">Lưu</button></div>`, 440);
  box.querySelector('#vNo').onclick = box.close; box.querySelector('#vName').focus();
  box.querySelector('#vGo').onclick = async () => { const n = box.querySelector('#vName').value.trim(), pin = box.querySelector('#vPin').checked; box.close(); await writeToDisk(saveAs, n, pin || !!n); };
}
async function spcSave() { if (!P) return; if (P.file && nativeFiles()) await writeToDisk(false); else saveSheetDialog(false); }
async function spcSaveAs() { if (P) saveSheetDialog(true); }
window.spcSave = spcSave; window.spcSaveAs = spcSaveAs;

// ----- opening files (several at once) -----
async function projectFromText(name, text, path) {
  const j = JSON.parse(text);
  if (j.diagram_type === 'spc-project') { const p = importProject(j, name); p.file = path || null; p.fileMtime = 0; p.fileHash = path ? hashText(text) : ''; return p; }
  const before = JSON.stringify([S, E, F]); storeSheet(); const keepP = P, keepA = P.active;
  await _openJsonText(name, text);   // the original opener fills S, E or F and sets the tab
  const kind = tab, d = dataOf(kind), title = name.replace(/\.(swimlane|erd|spcflow)?\.?(json|xml|drawio)$/i, '') || titleFromData(kind, d);
  P = keepP; P.active = keepA; loadSheet(P.sheets[P.active]);   // put the editor back where it was
  return { id: puid('p'), name: title, created: Date.now(), updated: Date.now(), active: 0, persisted: false, source: path || null, sheets: [{ id: puid('s'), title, kind, data: d }] };
}
async function openEntries(entries) {
  hideStart(); const made = [];
  for (const e of entries) {
    try {
      let p = null;
      if (e.path) { for (const k of await kv.keys('i:')) { const ix = await kv.get(k); if (ix && ix.file === e.path) { p = await kv.get('p:' + ix.id); if (p) { p.persisted = true; p.diskText = e.text; } break; } } }
      if (!p) p = await projectFromText(e.name, e.text, e.path);
      made.push(p);
    } catch (err) { toastTop('Không mở được ' + e.name + ': ' + err.message, true); }
  }
  if (!made.length) return;
  await leaveProject(); startProject(made[0], !made[0].persisted); made[0].persisted ? 0 : (P.persisted = false, await projectSave(true));
  if (made[0].diskText) { await fileWatchTick(true); }
  for (const p of made.slice(1)) { await kv.set('p:' + p.id, { ...p, persisted: true }); await kv.set('i:' + p.id, indexOf({ ...p, persisted: true })); }
  if (made.length >= 2) await openSplitWith(made[1]); else toastTop('Đã mở ' + made[0].name);
}
async function spcOpenFiles() {
  if (nativeFiles()) { const list = await fileBridge().postMessage({ op: 'open' }); if (list && list.length) await openEntries(list); return; }
  window.__openAsProject = true; $('fLoad').click();
}
window.spcOpenFiles = spcOpenFiles;
window.spcOpenJson = async (name, text, path) => { await openEntries([{ name, text, path: path || null }]); };

// ----- the file changed outside the app -----
function hideFileBanner() { $('fileBanner').hidden = true; }
async function fileWatchTick(force) {
  if (!P || !P.file || !nativeFiles()) return;
  try {
    const mt = await fileBridge().postMessage({ op: 'stat', path: P.file });
    if (mt < 0) { if (P.fileMissing !== true) { P.fileMissing = true; showFileBanner('missing'); } return; }
    if (!force && mt === P.fileMtime) return;
    const r = await fileBridge().postMessage({ op: 'read', path: P.file }); if (!r || !r.text) return;
    P.fileMtime = r.mtime;
    const h = hashText(r.text);
    if (h === P.fileHash || h === P.fileSeenHash) return;
    P.diskText = r.text; P.fileDiskHash = h; showFileBanner('changed');
  } catch (e) { /* ignore */ }
}
function showFileBanner(kind) {
  const b = $('fileBanner'); b.hidden = false; const name = (P.file || '').split('/').pop();
  b.innerHTML = kind === 'missing' ? `<span><b>${esc(name)}</b> không còn ở vị trí cũ.</span><span><button id="fbSaveAs">Lưu thành…</button><button id="fbIgnore">Bỏ qua</button></span>` :
    `<span><b>${esc(name)}</b> vừa được sửa ở nơi khác (ví dụ Claude qua MCP).${spcDirty() ? ' Bạn cũng có thay đổi chưa lưu.' : ''}</span><span><button id="fbCmp">So sánh</button><button id="fbReload" class="primary">Tải lại từ đĩa</button><button id="fbKeep">Giữ bản của tôi</button></span>`;
  const q = (id) => b.querySelector(id);
  if (q('#fbSaveAs')) { q('#fbSaveAs').onclick = () => { hideFileBanner(); spcSaveAs(); }; q('#fbIgnore').onclick = hideFileBanner; return; }
  q('#fbKeep').onclick = () => { P.fileSeenHash = P.fileDiskHash; hideFileBanner(); toastTop('Giữ bản của bạn. Lần Lưu sau sẽ ghi đè tệp trên đĩa.'); };
  q('#fbCmp').onclick = () => { try { const d = JSON.parse(P.diskText); openCompareDialog('Bản trong app', P.sheets, 'Tệp trên đĩa', (d.sheets || []).map((s) => ({ title: s.title, kind: s.kind, data: s.data }))); } catch (e) { toastTop('Không đọc được tệp trên đĩa', true); } };
  q('#fbReload').onclick = async () => {
    await createVersion('Trước khi tải lại từ đĩa', true, 'auto');
    const p = importProject(JSON.parse(P.diskText), P.file); P.sheets = p.sheets; P.name = p.name || P.name; P.active = Math.min(P.active, P.sheets.length - 1);
    for (const k of Object.keys(PH)) delete PH[k]; loadSheet(P.sheets[P.active]); P.fileHash = P.fileDiskHash; P.fileSeenHash = P.fileDiskHash; drawDocTabs(); await projectSave(true); hideFileBanner(); toastTop('Đã tải lại từ đĩa. Bản cũ giữ trong phiên bản.');
  };
}
setInterval(() => fileWatchTick(false), 3000);

// ----- compare two states -----
function openCompareDialog(nameA, sheetsA, nameB, sheetsB) {
  const diff = diffProject(sheetsA, sheetsB), sym = ['+', '−', '~'];
  const rows = diff.map((d) => {
    const lines = [...d.add.map((x) => ['ad', '+', x[1], NOUN[d.kind][x[0]]]), ...d.del.map((x) => ['rm', '−', x[1], NOUN[d.kind][x[0]]]), ...d.mod.map((x) => ['md', '~', x[1], NOUN[d.kind][x[0]]])];
    return `<div class="cg"><div class="cgt"><i style="color:${KINDS[d.kind][2]}">${KINDS[d.kind][1]}</i>${esc(d.title)}${d.state === 'new' ? ' <span class="badge">chỉ ở bên phải</span>' : d.state === 'gone' ? ' <span class="badge">chỉ ở bên trái</span>' : ''}</div>${lines.length ? lines.slice(0, 60).map((l) => `<div class="cl ${l[0]}"><b>${l[1]}</b><span>${esc(l[2])}</span><em>${esc(l[3] || '')}</em></div>`).join('') + (lines.length > 60 ? `<div class="cl"><span>và ${lines.length - 60} mục khác</span></div>` : '') : '<div class="cl none">Giống nhau</div>'}</div>`;
  }).join('');
  openDialog('So sánh', `<div class="cmphead"><span>${esc(nameA)}</span>${ic('arrow')}<span>${esc(nameB)}</span></div><p class="svnote" style="margin:0 0 10px">${esc(diffSummary(diff))}. Dấu + là có thêm ở bên phải, − là bên phải thiếu.</p><div class="cgs">${rows}</div>`, 600);
}

// ----- the version browser -----
async function listVersionsOf(pid) { const out = []; for (const k of await kv.keys('vi:' + pid + ':')) { const v = await kv.get(k); if (v) out.push({ ...v, key: k.slice(3) }); } return out.sort((a, b) => b.at - a.at); }
async function openVersionBrowser(pid) {
  pid = pid || P.id; const live = P && pid === P.id;
  let name, cur;
  if (live) { storeSheet(); name = P.name; cur = P.sheets.map((s) => ({ ...s })); } else { const b = await kv.get('p:' + pid); if (!b) { toastTop('Không đọc được dự án', true); return; } name = b.name; cur = b.sheets; }
  let vers = await listVersionsOf(pid), idx = 0, mode = 'old', sheetI = 0, snap = null;
  const box = openDialog(name, '<div id="vbw"></div>', 900); box.classList.add('vbox');
  const load = async () => { snap = idx === 0 ? null : await kv.get('v:' + vers[idx - 1].key); };
  const draw = async () => {
    await load(); const v = idx === 0 ? null : vers[idx - 1], oldSheets = snap ? snap.sheets : cur, diff = diffProject(oldSheets, cur);
    sheetI = Math.min(sheetI, Math.max(0, (mode === 'now' ? cur : oldSheets).length - 1));
    const shown = (mode === 'now' ? cur : oldSheets)[sheetI];
    const title = idx === 0 ? 'Hiện tại' : (v.label || 'Phiên bản'), when = idx === 0 ? 'Bản đang làm' : fmtWhen(v.at);
    const rail = [`<div class="rv${idx === 0 ? ' on' : ''}" data-i="0">Hiện tại<small>bản đang làm</small></div>`].concat(vers.map((x, i) => `<div class="rv${idx === i + 1 ? ' on' : ''}" data-i="${i + 1}">${x.pinned ? ic('pin') + ' ' : ''}${esc(x.label || 'Phiên bản')}<small>${esc(fmtWhen(x.at))}${x.sum ? ' · ' + esc(x.sum) : ''}</small></div>`)).join('');
    const chg = diff.map((d) => { const n = d.add.length + d.del.length + d.mod.length; return n || d.state !== 'same' ? `<div class="cg"><div class="cgt"><i style="color:${KINDS[d.kind][2]}">${KINDS[d.kind][1]}</i>${esc(d.title)}${d.state === 'new' ? ' <span class="badge">mới ở hiện tại</span>' : d.state === 'gone' ? ' <span class="badge">đã bỏ ở hiện tại</span>' : ''}</div>${[...d.del.map((x) => ['ad', '+', x[1], NOUN[d.kind][x[0]], 'có ở bản này']), ...d.add.map((x) => ['rm', '−', x[1], NOUN[d.kind][x[0]], 'chưa có ở bản này']), ...d.mod.map((x) => ['md', '~', x[1], NOUN[d.kind][x[0]], 'khác']) ].slice(0, 40).map((l) => `<div class="cl ${l[0]}"><b>${l[1]}</b><span>${esc(l[2])}</span><em>${esc(l[3] || '')}</em></div>`).join('')}</div>` : ''; }).join('') || '<div class="cl none">Bản này giống bản hiện tại.</div>';
    box.querySelector('#vbw').innerHTML = `
      <div class="vbhead"><div><div class="vbt">${esc(title)}</div><div class="vbs">${esc(when)}${v && v.sum ? ' · ' + esc(v.sum) : ''}</div></div>
        <div class="seg3">${[['old', 'Bản cũ'], ['diff', 'So sánh'], ['now', 'Hiện tại']].map(([k, t]) => `<button data-m="${k}"${mode === k ? ' class="on"' : ''}${idx === 0 && k !== 'now' ? ' disabled' : ''}>${t}</button>`).join('')}</div></div>
      <div class="vbmain"><div class="vbl">
        ${mode === 'diff' ? `<div class="vbchg">${chg}</div>` : `<div class="chips">${(mode === 'now' ? cur : oldSheets).map((s, i) => `<button class="chipb${i === sheetI ? ' on' : ''}" data-s="${i}">${esc(s.title)}</button>`).join('')}</div><div class="vbprev">${shown ? miniSvg(shown, 560, 300, true) : ''}</div><div class="vbchg small">${idx === 0 ? '' : chg}</div>`}
      </div><div class="vbrail">${rail}</div></div>
      <div class="vbfoot"><span class="svnote">Khôi phục không xóa gì: bản hiện tại được lưu lại trước.</span><span class="vbacts">
        ${idx === 0 ? '' : `<button data-a="pin">${v.pinned ? 'Bỏ ghim' : 'Đặt tên, ghim'}</button><button data-a="del">Xóa</button><button data-a="copy">Mở bản sao</button><button data-a="side">Mở song song</button><button data-a="dup">Nhân bản thành tệp</button><button data-a="restore" class="primary">Khôi phục</button>`}</span></div>`;
    const w = box.querySelector('#vbw');
    w.querySelectorAll('.rv').forEach((el) => { el.onclick = () => { idx = +el.dataset.i; mode = idx === 0 ? 'now' : mode === 'now' ? 'old' : mode; sheetI = 0; draw(); }; });
    w.querySelectorAll('[data-m]').forEach((el) => { el.onclick = () => { mode = el.dataset.m; draw(); }; });
    w.querySelectorAll('[data-s]').forEach((el) => { el.onclick = () => { sheetI = +el.dataset.s; draw(); }; });
    const act = (a, fn) => { const b = w.querySelector(`[data-a=${a}]`); if (b) b.onclick = fn; };
    act('pin', async () => { const k = vers[idx - 1]; if (!k.pinned) { const l = prompt('Tên phiên bản:', k.label || ''); if (l === null) return; k.label = l.trim() || k.label; k.pinned = true; k.auto = false; } else k.pinned = false; await kv.set('vi:' + k.key, { at: k.at, label: k.label, auto: k.auto, kind: k.kind, sum: k.sum, pinned: k.pinned, size: k.size, tabs: k.tabs }); draw(); });
    act('del', async () => { if (!confirm('Xóa phiên bản này?')) return; const k = vers[idx - 1]; await kv.del('v:' + k.key); await kv.del('vi:' + k.key); vers = await listVersionsOf(pid); idx = 0; mode = 'now'; draw(); });
    const copies = () => oldSheets.map((s) => ({ title: s.title + ' · ' + (v.label || fmtWhen(v.at)), kind: s.kind, data: clone(s.data) }));
    act('copy', async () => { box.close(); if (!live) await openProject(pid); for (const s of copies()) addSheet(s.kind, s.data, s.title); toastTop('Đã mở bản cũ thành tab mới (bản sao, sửa được).'); });
    act('side', async () => { box.close(); const body = { id: puid('p'), name: name + ' · ' + (v.label || fmtWhen(v.at)), created: Date.now(), updated: Date.now(), active: 0, persisted: false, sheets: copies().map((s) => ({ id: puid('s'), ...s })) }; if (!live) await openProject(pid); await openSplitWith(body); });
    act('dup', async () => { box.close(); await leaveProject(); startProject({ id: puid('p'), name: name + ' (bản sao)', created: Date.now(), updated: Date.now(), active: 0, persisted: false, sheets: oldSheets.map((s) => ({ id: puid('s'), title: s.title, kind: s.kind, data: clone(s.data) })) }, true); await projectSave(true); toastTop('Đã tạo dự án mới từ phiên bản này.'); });
    act('restore', async () => { if (!confirm('Khôi phục "' + (v.label || fmtWhen(v.at)) + '"? Bản hiện tại được lưu lại trước.')) return; box.close(); if (!live) await openProject(pid); await restoreVersion(v.key); });
  };
  draw();
}
showVersions = () => openVersionBrowser(P.id);

// ----- two editors side by side -----
let splitFrame = null;
function closeSplit() {
  if (!splitFrame) return;
  try { splitFrame.contentWindow.projectSave && splitFrame.contentWindow.projectSave(); } catch (e) { /* ignore */ }
  splitFrame.remove(); splitFrame = null; document.body.classList.remove('split'); $('splitCtl').hidden = true; setTimeout(() => { if (tab === 'free') freeDraw(); else if (tab === 'erd') erdDraw(); }, 50);
}
async function openSplitWith(body) {
  if (!body) return; if (body.id === P.id) { body = { ...clone(body), id: puid('p'), name: body.name + ' (khung phải)', persisted: false, file: null }; }
  closeSplit(); hideStart(); if (nativeFiles()) { try { await fileBridge().postMessage({ op: 'widen' }); } catch (e) { /* ignore */ } }
  const f = document.createElement('iframe'); f.id = 'splitFrame'; f.title = 'Khung phải'; splitFrame = f;
  f.srcdoc = SRC.replace('<head>', '<head><script>window.__noStart=true;window.__embed=true;<\/script>');
  document.body.appendChild(f); document.body.classList.add('split'); $('splitCtl').hidden = false;
  await new Promise((res) => { f.onload = res; });
  for (let i = 0; i < 60 && !(f.contentWindow.__ready); i++) await new Promise((r) => setTimeout(r, 100));
  f.contentWindow.spcLoadProject(clone(body));
  setTimeout(() => { if (tab === 'free') freeDraw(); else if (tab === 'erd') erdDraw(); }, 60);
  toastTop('Chia đôi: bên trái ' + P.name + ', bên phải ' + body.name);
}
window.spcLoadProject = (body) => { body.persisted = !!body.persisted; startProject(body, !body.persisted); };
function spcCopyOut() {   // used by the other editor: copy the current selection and hand it over
  if (tab === 'flow') { copySteps(); if (!sClip) return null; const used = new Set(sClip.steps.map((x) => x.lane)); return { kind: 'flow', clip: sClip, lanes: S.lanes.filter((l) => used.has(l.id)).map((l) => ({ ...l })) }; }
  if (tab === 'erd') { erdCopy(); return eClip ? { kind: 'erd', clip: eClip } : null; }
  freeCopy(); return fClip ? { kind: 'free', clip: fClip } : null;
}
function spcPasteIn(m) {
  if (!m || m.kind !== tab) { say('Chép được giữa hai tab cùng loại (lưu đồ với lưu đồ, bảng với bảng, vẽ tự do với vẽ tự do)', true); return false; }
  if (tab === 'flow') {   // steps need their lanes: reuse a lane with the same name, or add it
    const map = {}; for (const l of m.lanes || []) { const have = S.lanes.find((x) => x.id === l.id) || S.lanes.find((x) => x.label === l.label); if (have) map[l.id] = have.id; else { let id = l.id; while (S.lanes.some((x) => x.id === id)) id += '_2'; S.lanes.push({ ...l, id }); map[l.id] = id; } }
    sClip = { ...m.clip, steps: m.clip.steps.map((x) => ({ ...x, lane: map[x.lane] || x.lane })) }; pasteSteps();
  } else if (tab === 'erd') { eClip = m.clip; erdPaste(); } else { fClip = m.clip; freePaste(); }
  return true;
}
window.spcCopyOut = spcCopyOut; window.spcPasteIn = spcPasteIn;
function crossCopy(dir) {
  if (!splitFrame) return; const from = dir === 'right' ? window : splitFrame.contentWindow, to = dir === 'right' ? splitFrame.contentWindow : window;
  const m = from.spcCopyOut(); if (!m) { say('Chọn hình, bước hoặc bảng ở khung nguồn trước', true); return; }
  if (to.spcPasteIn(JSON.parse(JSON.stringify(m)))) say('Đã chép sang khung ' + (dir === 'right' ? 'phải' : 'trái'));
}
$('scR').onclick = () => crossCopy('right'); $('scL').onclick = () => crossCopy('left'); $('scX').onclick = closeSplit;
$('pSplit').onclick = async () => { if (splitFrame) { closeSplit(); return; } showHome('split'); };

// ----- home -----
let homeSel = new Set(), homeNav = 'recent', homeQuery = '', homePick = null;
const indexOf = (p) => ({ id: p.id, name: p.name, updated: p.updated, tabs: p.sheets.map((s) => [s.kind, s.title]), file: p.file || null, pinned: !!p.pinned, dirty: !!(p.file && p.fileHash && hashText(projectFileText(p)) !== p.fileHash), thumb: (typeof miniSvg === 'function' && p.sheets[p.active]) ? miniSvg(p.sheets[p.active], 190, 120, false) : '' });
const NAVS = [['recent', 'Gần đây', 'clock'], ['pinned', 'Đã ghim', 'pin'], ['app', 'Dự án', 'folder'], ['disk', 'Trên đĩa', 'file'], ['lib', 'Kho mẫu', 'grid']];
async function buildHome() {
  const el = $('start'); el.classList.add('home'); if (homePick) el.classList.add('picking'); else el.classList.remove('picking');
  let list = await recentProjects(); const counts = {};
  await Promise.all(list.map(async (p) => { counts[p.id] = (await kv.keys('vi:' + p.id + ':')).length; }));
  const q = homeQuery.toLowerCase();
  const pass = (p) => (homeNav === 'pinned' ? p.pinned : homeNav === 'app' ? !p.file : homeNav === 'disk' ? !!p.file : true) && (!q || (p.name + ' ' + p.tabs.map((t) => t[1]).join(' ')).toLowerCase().includes(q));
  list = list.filter(pass); homeSel = new Set([...homeSel].filter((id) => list.some((p) => p.id === id)));
  const open = P && P.persisted !== false ? P : P;
  $('startBody').innerHTML = `<div class="hm"><aside class="hs"><div class="hbrand"><i></i>SPC Flowchart</div>
    ${NAVS.map(([k, t, ic0]) => `<div class="hnav${homeNav === k ? ' on' : ''}" data-n="${k}">${ic(ic0)}<span>${t}</span></div>`).join('')}
    ${P ? `<div class="hsec">Đang mở</div><div class="hnav" id="hOpen">${ic('dot','dotc')}<span>${esc(P.name)}</span></div>` : ''}</aside>
    <section class="hmain"><header class="hh"><div class="lead"><button id="hSb" class="hbtn" title="Ẩn hoặc hiện thanh bên" aria-label="Thanh bên">${ic('sbl')}</button><h1>${homePick ? 'Chọn tệp cho khung phải' : esc(NAVS.find((n) => n[0] === homeNav)[1])}</h1></div><div class="hact"><label class="hsearch">${ic('search')}<input id="hQ" placeholder="Tìm" value="${esc(homeQuery)}"></label>${homePick ? '<button id="hCancel">Hủy</button>' : '<button id="hOpenF">Mở…</button><button id="hNew" class="primary">Dự án mới</button>'}${P && !homePick ? '<button id="hBack">Quay lại</button>' : ''}</div></header>
    <div class="hgrid">${list.length ? list.map((p) => {
      const st = p.file ? (p.dirty ? ['warn', 'Chưa lưu ra tệp'] : ['ok', 'Khớp tệp trên đĩa']) : ['mute', 'Chỉ trong app'];
      return `<div class="hc${homeSel.has(p.id) ? ' sel' : ''}" data-id="${esc(p.id)}"><div class="ht">${p.thumb || ic('file')}<button class="hck" title="Chọn" aria-label="Chọn">${ic('check')}</button><button class="hmore" title="Thêm" aria-label="Thêm">${ic('dots')}</button></div>
      <div class="hn" title="${esc(p.name)}">${p.pinned ? ic('pin', 'pinc') : ''}${esc(p.name)}</div><div class="hmt">${esc(fmtWhen(p.updated))} · ${p.tabs.length} tab</div>
      <div class="hf"><span class="hst ${st[0]}"><i></i>${st[1]}</span><button class="hv" data-v="${esc(p.id)}">${counts[p.id] || 0} phiên bản</button></div></div>`; }).join('') : `<div class="hempty"><b>Chưa có gì ở đây</b><span>Bấm "Dự án mới" để bắt đầu, hoặc "Mở…" để chọn một hay nhiều tệp.</span></div>`}</div>
    <div class="hcap" ${homeSel.size ? '' : 'hidden'}><span>Đã chọn ${homeSel.size}</span>${homePick ? '' : homeSel.size === 1 ? '<button data-c="one" class="primary">Mở</button><button data-c="side">Mở ở khung phải</button>' : '<button data-c="par" class="primary">Mở song song</button>' + (homeSel.size === 2 ? '<button data-c="cmp">So sánh</button>' : '')}${homePick && homeSel.size === 1 ? '<button data-c="pick" class="primary">Mở ở khung phải</button>' : ''}</div></section></div>`;
  wireHome(list); $('hSb').onclick = () => toggleUi('hs'); const hm = document.querySelector('.hm'); hm.insertAdjacentHTML('beforeend', '<div class="rz" id="rzHs" title="Kéo để đổi cỡ thanh bên, nhấp đúp để về mặc định"></div>'); makeResizer($('rzHs'), hm, 'hs', 'left', 160, 340);
}
function wireHome(list) {
  const root = $('startBody'), byId = (id) => list.find((p) => p.id === id), q = (s) => root.querySelector(s);
  root.querySelectorAll('.hnav[data-n]').forEach((n) => { n.onclick = () => { if (n.dataset.n === 'lib') { openLibrary(); return; } homeNav = n.dataset.n; buildHome(); }; });
  if (q('#hOpen')) q('#hOpen').onclick = hideStart; if (q('#hBack')) q('#hBack').onclick = hideStart; if (q('#hCancel')) q('#hCancel').onclick = () => { homePick = null; hideStart(); };
  q('#hQ').oninput = (e) => { homeQuery = e.target.value; clearTimeout(buildHome.t); buildHome.t = setTimeout(() => buildHome().then(() => { const i = $('hQ'); i.focus(); i.setSelectionRange(i.value.length, i.value.length); }), 180); };
  if (q('#hOpenF')) q('#hOpenF').onclick = () => spcOpenFiles();
  if (q('#hNew')) q('#hNew').onclick = (ev) => { ev.stopPropagation(); popMenu(q('#hNew'), [['Trang vẽ tự do', () => { hideStart(); newProject('free'); }], ['Lưu đồ làn dọc', () => { hideStart(); newProject('flow'); }], ['Sơ đồ bảng CSDL', () => { hideStart(); newProject('erd'); }], ['Từ kho mẫu…', () => openLibrary()], ['Xem ví dụ', () => { hideStart(); openDemo(); }]]); };
  root.querySelectorAll('.hc').forEach((c) => {
    const id = c.dataset.id, p = byId(id);
    c.onclick = (ev) => { if (ev.target.closest('.hmore,.hv')) return; if (ev.target.closest('.hck') || ev.metaKey || ev.shiftKey || ev.ctrlKey) { homeSel.has(id) ? homeSel.delete(id) : homeSel.add(id); } else { const had = homeSel.size === 1 && homeSel.has(id); homeSel = had ? new Set() : new Set([id]); } buildHome(); };
    c.ondblclick = async (ev) => { if (ev.target.closest('.hmore,.hv,.hck')) return; if (homePick) { await pickSide(id); return; } hideStart(); await openProject(id); fileWatchTick(true); };
    c.querySelector('.hv').onclick = () => { hideStart(); openVersionBrowser(id); };
    c.querySelector('.hmore').onclick = (ev) => { ev.stopPropagation(); popMenu(ev.currentTarget, [['Mở', async () => { hideStart(); await openProject(id); fileWatchTick(true); }], ['Mở ở khung phải', () => pickSide(id)], [p.pinned ? 'Bỏ ghim' : 'Ghim', async () => { const b = await kv.get('p:' + id); b.pinned = !p.pinned; await kv.set('p:' + id, b); await kv.set('i:' + id, indexOf(b)); buildHome(); }], ['Phiên bản…', () => { hideStart(); openVersionBrowser(id); }], ['Đổi tên', async () => { const n = prompt('Tên dự án:', p.name); if (n && n.trim()) { const b = await kv.get('p:' + id); b.name = n.trim(); await kv.set('p:' + id, b); await kv.set('i:' + id, indexOf(b)); if (P && P.id === id) { P.name = b.name; drawDocTabs(); } buildHome(); } }], ...(p.file && nativeFiles() ? [['Hiện trong Finder', () => fileBridge().postMessage({ op: 'reveal', path: p.file })]] : []), ['Xóa khỏi danh sách', async () => { if (confirm('Xóa "' + p.name + '" cùng mọi phiên bản trong app? Tệp trên đĩa (nếu có) không bị xóa.')) { await deleteProject(id); if (P && P.id === id) P.persisted = false; buildHome(); } }]]); };
  });
  root.querySelectorAll('.hcap [data-c]').forEach((b) => { b.onclick = async () => {
    const ids = [...homeSel], c = b.dataset.c;
    if (c === 'one') { hideStart(); await openProject(ids[0]); fileWatchTick(true); }
    else if (c === 'side') await pickSide(ids[0]);
    else if (c === 'pick') await pickSide(ids[0]);
    else if (c === 'par') { const bodies = await Promise.all(ids.slice(0, 2).map((i) => kv.get('p:' + i))); hideStart(); await openProject(ids[0]); homeSel = new Set(); await openSplitWith({ ...bodies[1], persisted: true }); }
    else if (c === 'cmp') { const [a, d] = await Promise.all(ids.map((i) => kv.get('p:' + i))); hideStart(); openCompareDialog(a.name, a.sheets, d.name, d.sheets); }
  }; });
}
async function pickSide(id) { const b = await kv.get('p:' + id); homePick = null; if (!b) return; b.persisted = true; await openSplitWith(b); }
function popMenu(anchor, items) {
  document.querySelector('.addmenu')?.remove();
  const m = document.createElement('div'); m.className = 'addmenu'; m.style.zIndex = 400;
  m.innerHTML = items.map((it, i) => `<button data-i="${i}">${esc(it[0])}</button>`).join(''); document.body.appendChild(m);
  const r = anchor.getBoundingClientRect(); m.style.left = Math.min(r.left, innerWidth - 200) + 'px'; m.style.top = r.bottom + 4 + 'px';
  m.querySelectorAll('button').forEach((b) => { b.onclick = () => { m.remove(); items[+b.dataset.i][1](); }; });
  setTimeout(() => document.addEventListener('click', function off() { m.remove(); document.removeEventListener('click', off); }, { once: true }), 0);
}
function showHome(mode) { homePick = mode === 'split' ? true : null; homeSel = new Set(); $('start').hidden = false; buildHome(); }
buildStart = function () { buildHome(); };
showStart = function () { showHome(); };
window.spcHome = () => showHome();
$('bStart').onclick = () => showHome(); $('pHome').onclick = () => showHome();
$('pSave').onclick = spcSave; $('bLoad').onclick = spcOpenFiles;
if (window.__embed) { document.body.classList.add('embed'); }
window.__ready = true;

// ----- show, hide and resize the side panels -----
const UIK = 'spcflowchart.ui', UIDEF = { side: 310, pal: 206, hs: 216 };
let ui = { ...UIDEF, sideOff: false, palOff: false, hsOff: false };
try { ui = { ...ui, ...JSON.parse(localStorage.getItem(UIK) || '{}') }; } catch (e) { /* ignore */ }
function applyUi() {
  const r = document.documentElement.style; r.setProperty('--side-w', ui.side + 'px'); r.setProperty('--pal-w', ui.pal + 'px'); r.setProperty('--hs-w', ui.hs + 'px');
  document.body.classList.toggle('side-off', !!ui.sideOff); document.body.classList.toggle('pal-off', !!ui.palOff); document.body.classList.toggle('hs-off', !!ui.hsOff);
  for (const [id, host, k] of [['rzSide', '.main', 'side'], ['rzPal', '#freeStage', 'pal']]) { const h = $(id); if (h) h.hidden = !!ui[k + 'Off'] || (k === 'pal' && tab !== 'free'); }
  $('pPal').hidden = tab !== 'free';
}
function saveUi() { try { localStorage.setItem(UIK, JSON.stringify(ui)); } catch (e) { /* ignore */ } applyUi(); setTimeout(() => window.dispatchEvent(new Event('resize')), 30); }
function toggleUi(k) { ui[k + 'Off'] = !ui[k + 'Off']; saveUi(); }
function makeResizer(h, host, key, edge, min, max) {
  if (!h) return;
  const place = () => { h.style.left = edge === 'left' ? 'calc(var(--' + (key === 'hs' ? 'hs' : key === 'pal' ? 'pal' : 'side') + '-w) - 4px)' : ''; h.style.right = edge === 'right' ? 'calc(var(--side-w) - 4px)' : ''; };
  place();
  h.addEventListener('pointerdown', (ev) => {
    ev.preventDefault(); h.setPointerCapture(ev.pointerId); h.classList.add('drag'); const box = host.getBoundingClientRect();
    const move = (e) => { const w = edge === 'left' ? e.clientX - box.left : box.right - e.clientX; ui[key] = Math.max(min, Math.min(max, Math.round(w))); applyUi(); window.dispatchEvent(new Event('resize')); };
    const up = () => { h.classList.remove('drag'); h.removeEventListener('pointermove', move); h.removeEventListener('pointerup', up); saveUi(); };
    h.addEventListener('pointermove', move); h.addEventListener('pointerup', up);
  });
  h.addEventListener('dblclick', () => { ui[key] = UIDEF[key]; saveUi(); });
}
document.querySelector('.main').insertAdjacentHTML('beforeend', '<div class="rz" id="rzSide" title="Kéo để đổi cỡ bảng bên phải, nhấp đúp để về mặc định"></div>');
$('freeStage').insertAdjacentHTML('beforeend', '<div class="rz" id="rzPal" title="Kéo để đổi cỡ bảng hình, nhấp đúp để về mặc định"></div>');
makeResizer($('rzSide'), document.querySelector('.main'), 'side', 'right', 220, 600); makeResizer($('rzPal'), $('freeStage'), 'pal', 'left', 120, 420);
$('pSideT').innerHTML = ic('sbr'); $('pPal').innerHTML = ic('sbl');
$('pSideT').onclick = () => toggleUi('side'); $('pPal').onclick = () => toggleUi('pal');
window.spcToggleSide = () => toggleUi('side'); window.spcTogglePal = () => toggleUi('pal'); window.spcToggleHome = () => toggleUi('hs');
const _setTab3 = setTab; setTab = function (t) { _setTab3(t); applyUi(); };
applyUi();

// ----- draw more on top of a diagram: a drawing tab that uses the diagram as its (locked) background -----
const BD_PROPS = ['fill', 'fill-opacity', 'stroke', 'stroke-width', 'stroke-opacity', 'stroke-dasharray', 'stroke-linecap', 'stroke-linejoin', 'opacity', 'font-family', 'font-size', 'font-weight', 'font-style', 'letter-spacing', 'text-anchor', 'dominant-baseline', 'color', 'visibility'];
function captureDiagram() {
  const frame = tab === 'flow' ? $('pv') : tab === 'erd' ? $('erdPv') : null, doc = frame && frame.contentDocument; if (!doc) return null;
  const svg = doc.querySelector('.diagram-container svg') || doc.querySelector('svg'); if (!svg) return null;
  const vb = (svg.getAttribute('viewBox') || '').split(/\s+/).map(Number); let w = vb[2], h = vb[3];
  if (!(w > 0 && h > 0)) { const b = svg.getBBox(); w = Math.ceil(b.x + b.width); h = Math.ceil(b.y + b.height); }
  const clone = svg.cloneNode(true), src = [svg, ...svg.querySelectorAll('*')], dst = [clone, ...clone.querySelectorAll('*')], view = doc.defaultView;
  for (let i = 0; i < src.length; i++) {
    const cs = view.getComputedStyle(src[i]); let st = '';
    for (const pr of BD_PROPS) { const v = cs.getPropertyValue(pr); if (v) st += pr + ':' + v + ';'; }
    if (cs.getPropertyValue('display') === 'none') st += 'display:none;';
    dst[i].setAttribute('style', st); dst[i].removeAttribute('class');
    for (const a of [...dst[i].attributes]) if (/^(on|data-)/.test(a.name)) dst[i].removeAttribute(a.name);
  }
  clone.querySelectorAll('style,script,title,desc,foreignObject,[display=none]').forEach((n) => n.remove());
  clone.querySelectorAll('[style*="display:none"]').forEach((n) => n.remove());
  const inner = clone.innerHTML; if (inner.length > 1400000) return { w: 900, h: 560, inner: '', big: true };
  return { w: Math.round(w), h: Math.round(h), inner };
}
function drawOver() {
  if (tab !== 'flow' && tab !== 'erd') return; const src = P.sheets[P.active], cap = captureDiagram();
  if (!cap || !cap.inner) { say(cap && cap.big ? 'Sơ đồ quá lớn để làm nền' : 'Chưa có sơ đồ để làm nền (bản nháp chưa vẽ được bằng archify)', true); return; }
  const d = blankData('free'); d.meta.title = src.title + ' · vẽ thêm'; d.backdrop = { w: cap.w, h: cap.h, inner: cap.inner, from: src.title, srcId: src.id, srcHash: hashText(JSON.stringify(src.data)), at: Date.now() };
  addSheet('free', d, src.title + ' · vẽ thêm'); say('Đã mở tab vẽ thêm trên nền sơ đồ "' + src.title + '". Vẽ bằng bảng hình bên trái (⚙ chọn bộ hình). Muốn sửa nội dung sơ đồ, nhấp đúp vào sơ đồ.');
}
function refreshBackdrop(silent) {
  const bd = F.backdrop; if (!bd) return; const si = P.sheets.findIndex((s) => s.id === bd.srcId);
  if (si < 0) { say('Không còn tab gốc của nền này', true); return; }
  storeSheet(); const keep = P.active; P.active = si; loadSheet(P.sheets[si]); const cap = captureDiagram(); P.active = keep; loadSheet(P.sheets[keep]); drawDocTabs();
  if (!cap || !cap.inner) { say('Không lấy lại được sơ đồ gốc', true); return; }
  const srcHash = hashText(JSON.stringify(P.sheets[si].data)); fmut(() => { F.backdrop = { ...bd, w: cap.w, h: cap.h, inner: cap.inner, srcHash, at: Date.now() }; }); if (!silent) { freeFit(); say('Đã cập nhật nền từ tab "' + P.sheets[si].title + '"'); }
}
window.refreshBackdrop = refreshBackdrop;
for (const id of ['barFlow', 'barErd']) { const b = document.createElement('button'); b.className = 'bover'; b.textContent = 'Vẽ thêm lên sơ đồ'; b.title = 'Mở tab Vẽ tự do dùng sơ đồ này làm nền, để thêm hình quy trình, bảng, ghi chú bằng bộ hình đầy đủ'; b.onclick = drawOver; $(id).appendChild(b); }

function editBackdropSource() {
  const bd = F && F.backdrop; if (!bd) return; const si = P.sheets.findIndex((s) => s.id === bd.srcId);
  if (si < 0) { say('Không còn tab gốc của nền này', true); return; }
  activateSheet(si); say('Đang sửa sơ đồ gốc "' + P.sheets[si].title + '". Quay lại tab vẽ thêm thì nền tự cập nhật.');
}
window.editBackdropSource = editBackdropSource;
const _activateSheet = activateSheet;
activateSheet = function (i) {   // coming back to a drawing tab: refresh its background when the source diagram changed
  _activateSheet(i); const sh = P.sheets[P.active];
  if (sh && sh.kind === 'free' && F.backdrop && F.backdrop.srcId) {
    const src = P.sheets.find((s) => s.id === F.backdrop.srcId);
    if (src && F.backdrop.srcHash && hashText(JSON.stringify(src.data)) !== F.backdrop.srcHash) setTimeout(() => { if (P.sheets[P.active] === sh) refreshBackdrop(true); }, 30);
  }
};

// ----- turn a flow or table diagram into editable shapes (full control: fields, connectors, free shapes mixed in) -----
function erdToShapes() {
  const ents = E.entities || [], shapes = [], edges = [], map = {}; let n = 1;
  for (const t of ents) {
    const id = 'n' + n++; map[t.id] = id;
    shapes.push({ id, type: 'erd', x: Math.round((t.pos ? t.pos[0] : (t.col || 0) * 340 + 40) / 10) * 10, y: Math.round((t.pos ? t.pos[1] : (t.row || 0) * 300 + 40) / 10) * 10, w: Math.max(200, Math.min(420, t.width || 250)), h: 100, text: t.label || t.id, sub: (t.sublabel || '').replace(/\*\*/g, ''), attrs: (t.attributes || []).map((a) => ({ name: a.name, type: a.type || '', key: a.key || '' })), fill: '#ffffff', stroke: '#6d5bd0', sw: 1.4, fs: 13, color: '#1d1d1f' });
  }
  const sh = (id) => shapes.find((q) => q.id === id), done = new Set(); let e = 1;
  const card = (c) => (c === 'many' ? 'N' : c === 'one' ? '1' : '');
  const link = (fromT, toT, row1, row2, rel) => {
    const A = sh(map[fromT]), B = sh(map[toT]); if (!A || !B) return; const left = A.x + A.w / 2 < B.x + B.w / 2;
    const ea = { shape: A.id, port: left ? 'r' : 'l' }, eb = { shape: B.id, port: left ? 'l' : 'r' }; if (row1 >= 0) ea.row = row1; if (row2 >= 0) eb.row = row2;
    edges.push({ id: 'e' + e++, a: ea, b: eb, kind: 'elbow', arrow: 'none', dash: false, color: '#4b5563', sw: 1.6, ca: rel ? card(rel.fromCardinality) : 'N', cb: rel ? card(rel.toCardinality) : '1' });
  };
  for (const t of ents) (t.attributes || []).forEach((a, i) => {
    if (!a.references) return; const [tt, col] = String(a.references).split('.'), tgt = ents.find((x) => x.id === tt); if (!tgt) return;
    const j = (tgt.attributes || []).findIndex((x) => x.name === col), rel = (E.relationships || []).find((r) => r.from === t.id && r.to === tt); done.add(t.id + '>' + tt); link(t.id, tt, i, j, rel);
  });
  for (const r of E.relationships || []) if (!done.has(r.from + '>' + r.to)) link(r.from, r.to, -1, -1, r);
  return { shapes, edges };
}
function flowToShapes() {
  const lanes = S.lanes || [], steps = S.steps || [], LW = 210, rows = Math.max(1, ...steps.map((s) => s.row || 1)), shapes = [], edges = [], map = {}; let n = 1;
  lanes.forEach((l, i) => shapes.push({ id: 'n' + n++, type: 'lanev', x: i * LW, y: 0, w: LW, h: 60 + rows * 100, text: l.label, fill: '#ffffff', stroke: '#9ca3af', sw: 1.2, fs: 13, color: '#1d1d1f', align: '' }));
  const dims = { decision: ['diamond', 150, 80], terminator: ['terminator', 150, 50], subprocess: ['subproc', 150, 60] };
  for (const s of steps) {
    const [type, w, hh] = dims[s.shape] || ['rounded', 160, 60], li = Math.max(0, lanes.findIndex((l) => l.id === s.lane)), id = 'n' + n++; map[s.id] = id;
    shapes.push({ id, type, x: li * LW + (LW - w) / 2, y: 50 + ((s.row || 1) - 1) * 100 + (60 - hh) / 2, w, h: hh, text: s.label || '', fill: '#ffffff', stroke: '#1d1d1f', sw: 1.5, fs: 13, color: '#1d1d1f' });
  }
  let e = 1; for (const ed of S.edges || []) { const a = shapes.find((q) => q.id === map[ed.from]), b = shapes.find((q) => q.id === map[ed.to]); if (!a || !b) continue; const down = b.y > a.y + a.h / 2; edges.push({ id: 'e' + e++, a: { shape: a.id, port: down ? 'b' : a.x < b.x ? 'r' : 'l' }, b: { shape: b.id, port: down ? 't' : a.x < b.x ? 'l' : 'r' }, kind: 'elbow', arrow: 'end', dash: false, color: '#1d1d1f', sw: 1.6, ...(ed.label ? { label: ed.label } : {}) }); }
  return { shapes, edges };
}
function toEditable() {
  if (tab !== 'flow' && tab !== 'erd') return; const src = P.sheets[P.active], g = tab === 'erd' ? erdToShapes() : flowToShapes();
  if (!g.shapes.length) { say('Sơ đồ còn trống, chưa có gì để chuyển', true); return; }
  const d = blankData('free'); d.meta.title = src.title + ' · sửa tự do'; d.shapes = g.shapes; d.edges = g.edges; d.pages[0].shapes = g.shapes; d.pages[0].edges = g.edges;
  addSheet('free', d, src.title + ' · sửa tự do'); freeFit(); say('Đã chuyển thành hình sửa được: thêm, sửa trường, nối trường, trộn thêm hình quy trình. Tab gốc vẫn còn nguyên.');
}
for (const id of ['barFlow', 'barErd']) { const b = document.createElement('button'); b.className = 'bover primary'; b.textContent = 'Sửa tự do trên canvas'; b.title = 'Chuyển sơ đồ này thành hình sửa được trong một tab Vẽ tự do mới: thêm trường, nối từng trường, trộn thêm hình quy trình. Tab gốc giữ nguyên'; b.onclick = toEditable; $(id).appendChild(b); }
