/* Finding and replacing over every tab, and the shortcuts that work wherever the keyboard is.
   What counts as text and how it is changed is in core/find.mjs. Every tab that a replacement touches gets one step to undo. */
const finder = { box: null, hits: [], at: -1, q: '', to: '', all: true, exact: false, word: false, timer: 0 };
const findOpts = () => ({ exact: finder.exact, word: finder.word });
function findRun(keep) {   // look again; keep: stay at the place reached so far
  const was = finder.hits[finder.at], list = []; finder.hits = list; if (!finder.box) return;
  if (finder.q.trim()) P.sheets.forEach((sh, i) => {
    if (!finder.all && i !== P.active) return; const t = Core.matchText(sh.title, finder.q, findOpts()); if (t.length) list.push({ sheet: sh.id, i, title: true, what: 'Tên tab', text: sh.title, spans: t, ids: [], path: ['title'] });
    if (Object.prototype.hasOwnProperty.call(KIND, sh.kind) && sh.kind !== 'unknown') for (const p of Core.findText(sh.kind, liveData(sh), finder.q, findOpts())) list.push({ ...p, sheet: sh.id, i });
  });
  const same = (a, b) => a && b && a.sheet === b.sheet && a.path.join() === b.path.join(); finder.at = keep && was ? list.findIndex((h) => same(h, was)) : -1; findDraw();
}
function findDraw() {
  const b = finder.box; if (!b) return; const n = finder.hits.reduce((s, h) => s + h.spans.length, 0); b.querySelector('#fnCount').textContent = !finder.q.trim() ? '' : n ? (finder.at >= 0 ? finder.at + 1 + ' / ' : '') + finder.hits.length + ' chỗ' : 'Không thấy';
  b.querySelector('#fnOne').disabled = finder.at < 0; b.querySelector('#fnEach').disabled = !n; for (const id of ['#fnPrev', '#fnNext']) b.querySelector(id).disabled = !n;
  const snip = (h) => { let out = '', from = Math.max(0, h.spans[0][0] - 22); if (from) out = '…'; const end = Math.min(h.text.length, Math.max(h.spans[0][1] + 60, from + 90)); for (const [s, e] of h.spans) { if (s >= end) break; out += esc(h.text.slice(from, s)) + '<mark>' + esc(h.text.slice(s, e)) + '</mark>'; from = e; } return out + esc(h.text.slice(from, end)) + (end < h.text.length ? '…' : ''); };
  const ofWhat = (h) => { if (h.ids.length !== 1) return ''; const sh = P.sheets[h.i], d = liveData(sh); try { const t = shortName(kindOf(sh.kind).nameOf(d, 0, sh.kind === 'free' ? d.pages[h.page ?? d.cur].id + ':' + h.ids[0] : h.ids[0])); return t && t !== h.ids[0] && t !== '?' && t !== shortName(h.text) ? t : ''; } catch (e) { return ''; } };
  let last = ''; const top = 200, many = P.sheets.length > 1 && finder.all; b.querySelector('#fnList').innerHTML = finder.hits.slice(0, top).map((h, i) => { const head = many && h.sheet !== last ? `<div class="fnt">${kindMark(P.sheets[h.i])} ${esc(P.sheets[h.i].title)}</div>` : ''; last = h.sheet; return `${head}<button type="button" data-hit="${i}" class="${i === finder.at ? 'on' : ''}"><small>${esc([h.what, ofWhat(h)].filter(Boolean).join(', '))}</small><span>${snip(h)}</span></button>`; }).join('') + (finder.hits.length > top ? `<div class="hint">Còn ${finder.hits.length - top} chỗ nữa, gõ thêm chữ để thu hẹp.</div>` : '');
  b.querySelectorAll('[data-hit]').forEach((q) => { q.onclick = () => findGo(+q.dataset.hit); }); b.querySelector('#fnList .on')?.scrollIntoView({ block: 'nearest' });
}
function findGo(i) {   // show one place: its tab, then the object that holds the text
  const n = finder.hits.length; if (!n) return; finder.at = (i + n) % n; const h = finder.hits[finder.at], j = P.sheets.findIndex((s) => s.id === h.sheet); if (j < 0) { findRun(); return; }
  if (j !== P.active) activateSheet(j); const k = kindOf(tab), frame = k.frame?.(), show = () => { if (!h.ids.length && h.lane === undefined && h.edge === undefined) return; if (!(k.showFinding && k.showFinding(h)) && h.ids.length) k.reveal(h.ids); };
  if (k.modes && mode === 'view') setMode('edit'); if (frame && !frame.svg) frame.soon(show); else show(); findDraw();
}
async function findReplace(all) {
  const { q, to } = finder, o = findOpts(); if (!q.trim()) return; commitField(); closeInline(true); storeSheet(); const groups = new Map(), one = finder.hits[finder.at];
  for (const h of all ? finder.hits : one ? [one] : []) { if (!groups.has(h.sheet)) groups.set(h.sheet, []); groups.get(h.sheet).push(h); }
  const done = [], bad = []; let n = 0; finder.box.classList.add('busy');
  try {
    for (const [id, list] of groups) {
      const i = P.sheets.findIndex((s) => s.id === id), sh = P.sheets[i]; if (!sh) continue; if (list.some((h) => h.title)) { let t = '', from = 0; for (const [a, b] of list.find((h) => h.title).spans) { t += sh.title.slice(from, a) + to; from = b; } t += sh.title.slice(from); const old = sh.title; if (t.trim()) setTitle(i, t); if (sh.title !== old) n++; }
      const paths = list.filter((h) => !h.title).map((h) => h.path); if (!paths.length) continue; storeSheet(); const before = JSON.stringify(sh.data), next = JSON.parse(before), m = Core.replaceText(sh.kind, next, q, to, o, paths); if (!m) continue;
      if (sh.kind !== 'free') try { await kindOf(sh.kind).pages(clone(next), { bare: true }); } catch (e) { bad.push('Tab "' + sh.title + '" giữ nguyên: ' + e.message); continue; }   // a longer text may not fit an archify drawing
      sh.data = next; const past = (PH[id] ||= { h: [], f: [] }); past.h = [...(past.h || []), before]; past.f = []; done.push([id, before, JSON.stringify(next)]); n += m;
      if (P.sheets[P.active] === sh) loadSheet(sh);   // at once: the next storeSheet would put the old live state back over it
    }
  } finally { finder.box?.classList.remove('busy'); }
  autosave(true); const at = finder.at; findRun(true); if (!all && finder.hits.length) { finder.at = Math.min(at, finder.hits.length) - 1; findGo(finder.at + 1); }
  const back = () => { storeSheet(); for (const [id, before, after] of done) { const sh = P.sheets.find((s) => s.id === id); if (!sh || JSON.stringify(sh.data) !== after) continue; sh.data = JSON.parse(before); PH[id]?.h?.pop(); } loadSheet(P.sheets[P.active]); autosave(true); findRun(); };
  if (all || bad.length) say([n ? 'Đã thay ' + n + ' chỗ' + (done.length > 1 ? ' trong ' + done.length + ' tab' : '') + '.' : 'Chưa thay chỗ nào.', ...bad].join(' '), !!bad.length, done.length ? ['Hoàn tác', back] : undefined);
}
function openFind() {
  if (!P || !$('start').hidden || document.querySelector('.dlg')) return; let b = finder.box;
  if (!b) {
    b = finder.box = document.createElement('div'); b.className = 'fnd'; b.setAttribute('role', 'search'); b.innerHTML = `<div class="fnr"><input id="fnQ" placeholder="Tìm trong sơ đồ" aria-label="Tìm" spellcheck="false" autocomplete="off"><span id="fnCount"></span><button type="button" id="fnPrev" class="ibtn" title="Chỗ trước (Shift + Enter)" aria-label="Chỗ trước">‹</button><button type="button" id="fnNext" class="ibtn" title="Chỗ sau (Enter)" aria-label="Chỗ sau">›</button><button type="button" id="fnX" class="ibtn" title="Đóng (Esc)" aria-label="Đóng">✕</button></div>
      <div class="fnr"><input id="fnTo" placeholder="Thay bằng" aria-label="Thay bằng" spellcheck="false" autocomplete="off"><button type="button" id="fnOne" title="Thay chỗ đang xem rồi sang chỗ sau">Thay</button><button type="button" id="fnEach">Thay tất cả</button></div>
      <div class="fno"><label><input type="checkbox" id="fnAll" checked> Cả dự án</label><label title="Phân biệt dấu tiếng Việt, chữ hoa và chữ thường"><input type="checkbox" id="fnExact"> Đúng dấu, chữ hoa</label><label title="Không tính khi nằm trong một từ dài hơn"><input type="checkbox" id="fnWord"> Cả từ</label></div><div id="fnList" class="fnl"></div>`;
    $('stage').appendChild(b); const q = (s) => b.querySelector(s), later = () => { clearTimeout(finder.timer); finder.timer = setTimeout(() => findRun(), 140); };
    q('#fnQ').oninput = (ev) => { finder.q = ev.target.value; later(); }; q('#fnTo').oninput = (ev) => { finder.to = ev.target.value; }; q('#fnPrev').onclick = () => findGo(finder.at < 0 ? -1 : finder.at - 1); q('#fnNext').onclick = () => findGo(finder.at + 1); q('#fnX').onclick = closeFind; q('#fnOne').onclick = () => findReplace(false); q('#fnEach').onclick = () => findReplace(true);
    for (const [id, k] of [['#fnAll', 'all'], ['#fnExact', 'exact'], ['#fnWord', 'word']]) q(id).onchange = (ev) => { finder[k] = ev.target.checked; findRun(); };
    b.addEventListener('keydown', (ev) => { if (ev.isComposing) return; if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); closeFind(); } else if (ev.key === 'Enter' && ev.target.id === 'fnQ') { ev.preventDefault(); clearTimeout(finder.timer); if (ev.target.value !== finder.q || !finder.hits.length) { finder.q = ev.target.value; findRun(); } findGo(ev.shiftKey ? (finder.at < 0 ? -1 : finder.at - 1) : finder.at + 1); } else if (ev.key === 'Enter' && ev.target.id === 'fnTo') { ev.preventDefault(); if (finder.at < 0) findGo(0); else findReplace(false); } });
    b.addEventListener('pointerdown', (ev) => {   // an empty place of the box moves it off whatever it covers
      ev.stopPropagation(); if (ev.button || ev.target.closest('input,button,label,.fnl')) return; ev.preventDefault(); b.setPointerCapture(ev.pointerId); const x = ev.clientX - b.offsetLeft, y = ev.clientY - b.offsetTop, room = $('stage');
      b.onpointermove = (e) => Object.assign(b.style, { right: 'auto', left: clamp(e.clientX - x, 4, Math.max(4, room.clientWidth - b.offsetWidth - 4)) + 'px', top: clamp(e.clientY - y, 4, Math.max(4, room.clientHeight - 60)) + 'px' }); b.onpointerup = b.onpointercancel = () => { b.onpointermove = null; };
    });
  }
  b.hidden = false; const i = b.querySelector('#fnQ'); i.focus(); i.select(); findRun(true);
}
function closeFind() { if (!finder.box) return; clearTimeout(finder.timer); finder.box.remove(); finder.box = null; finder.hits = []; finder.at = -1; finder.q = finder.to = ''; finder.all = true; finder.exact = finder.word = false; }
tabHooks.push(() => { if (finder.box) { clearTimeout(finder.timer); finder.timer = setTimeout(() => findRun(true), 260); } });

// ---------- shortcuts that work in a text box and inside the drawings too ----------
function globalKeys(ev) {
  if (ev.defaultPrevented || !(ev.metaKey || ev.ctrlKey) || !P || !$('start').hidden) return; const key = ev.key.toLowerCase(), code = ev.code, dlg = !!document.querySelector('.dlg'), go = (fn) => { ev.preventDefault(); ev.stopPropagation(); fn(); };
  if (key === 's' && !ev.shiftKey && !ev.altKey) { go(() => { commitField(); spcSave(); }); return; } if (dlg) return;
  if (key === 'f' && !ev.shiftKey && !ev.altKey) go(openFind); else if (key === 'g' && finder.box && !ev.altKey) go(() => findGo(ev.shiftKey ? finder.at - 1 : finder.at + 1));
  else if (code === 'KeyC' && ev.shiftKey && !ev.altKey) go(() => copyPicture()); else if (code === 'KeyM' && ev.altKey) go(() => noteOn()); else if (ev.key === 'Enter' && !typing()) go(() => startShow());
}
window.addEventListener('keydown', globalKeys, true);
