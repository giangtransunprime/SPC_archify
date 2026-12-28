/* Copies of every project on the disk, made by the app itself (macOS only): ~/Library/Application Support/SPC Flowchart/Sao lưu/<id>/<day>_<hour>.spcproj.json.
   The projects live in the store of the web view; when that is lost, these files are what is left. The app chooses the place and
   thins out old copies (mac-app/main.swift, BackupStore); the page only hands over text. A key "bk:<id>" holds the "updated" of the last copy. */
const BK_EVERY_MS = 60 * 1000, bkWait = new Map(); let bkTimer = 0, bkLast = 0, bkTold = false, bkRun = null;
function backupSoon(body) {   // body: a project as kept in the store; at most one round a minute
  if (!nativeFiles()) return; bkWait.set(body.id, body); if (!bkTimer) bkTimer = setTimeout(backupFlush, Math.max(0, bkLast + BK_EVERY_MS - Date.now()));
}
async function backupFlush() {
  clearTimeout(bkTimer); bkTimer = 0; while (bkRun) await bkRun; if (!bkWait.size) return; bkLast = Date.now(); const list = [...bkWait.values()]; bkWait.clear();
  bkRun = (async () => { for (const b of list) try { await fileCall({ op: 'backup', id: b.id, text: projectFileText(b) }); await kv.set('bk:' + b.id, b.updated); } catch (e) { if (!bkTold) { bkTold = true; say('Chưa ghi được bản sao lưu: ' + (e?.message || e) + '. Hãy lưu dự án ra tệp.', true); } } })();
  try { await bkRun; } finally { bkRun = null; }
}
async function backupSweep() {   // when the app starts: whatever has no copy yet, or a copy older than the project
  if (!nativeFiles() || window.__embed) return;
  try {
    const kept = await fileCall({ op: 'backups' }), have = new Set(kept.map((b) => b.id)), mine = await recentProjects();
    for (const p of mine) if (!have.has(p.id) || (await kv.get('bk:' + p.id)) !== p.updated) { const b = await kv.get('p:' + p.id); if (b) bkWait.set(b.id, b); }
    await backupFlush(); if (!mine.length && kept.length) say('Ứng dụng chưa có dự án nào nhưng có bản sao lưu của ' + kept.length + ' dự án', false, ['Xem bản sao lưu', openBackups]);
  } catch (e) { say('Không đọc được thư mục sao lưu: ' + (e?.message || e), true); }
}
async function openBackups() {
  await backupFlush(); let list; try { list = await fileCall({ op: 'backups', names: true }); } catch (e) { say('Không đọc được thư mục sao lưu: ' + (e?.message || e), true); return; }
  const here = new Set((await recentProjects()).map((p) => p.id)), box = openDialog('Bản sao lưu', `<p class="svnote" style="margin:0 0 12px">Ứng dụng tự chép mọi dự án ra đĩa sau mỗi lần thay đổi. Mỗi dự án giữ 24 bản gần nhất và một bản mỗi ngày trong 30 ngày. Khôi phục tạo một dự án mới, không ghi đè dự án đang có.</p>
    <div class="bkl">${list.length ? list.map((b, i) => `<div class="bkr"><div><b>${esc(b.name || 'Dự án không đọc được tên')}</b><small>${here.has(b.id) ? b.files.length + ' bản' : b.files.length + ' bản · không còn trong ứng dụng'}</small></div><select data-i="${i}" aria-label="Thời điểm">${b.files.map((f) => `<option value="${esc(f.name)}">${esc(fmtWhen(f.mtime * 1000))}</option>`).join('')}</select><button type="button" data-r="${i}">Khôi phục</button></div>`).join('') : '<p class="svnote">Chưa có bản sao lưu nào.</p>'}</div>
    <div class="xfoot"><button type="button" data-a="show">Mở thư mục sao lưu</button></div>`, 640);
  box.querySelector('[data-a=show]').onclick = () => fileCall({ op: 'backupReveal' }).catch(() => {});
  box.querySelectorAll('[data-r]').forEach((b) => { b.onclick = async () => {
    const q = list[+b.dataset.r], file = box.querySelector(`select[data-i="${b.dataset.r}"]`).value;
    try { const p = importProject(JSON.parse(await fileCall({ op: 'backupRead', id: q.id, file })), ''); p.name += ' (khôi phục)'; box.close(); hideStart(); await beginProject(p, true); say('Đã khôi phục "' + p.name + '" thành dự án mới.'); } catch (e) { say('Không khôi phục được bản này: ' + (e?.message || e), true); }
  }; });
}
window.addEventListener('blur', () => { backupFlush(); }); window.addEventListener('pagehide', () => { backupFlush(); });
