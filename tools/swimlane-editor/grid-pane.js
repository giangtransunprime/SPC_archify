/* A small spreadsheet for the data behind charts, self-building diagrams and the archify drawings.
   dataGrid(host, o) -> {el, draw(), focus(), at()}
     o.rows()   the rows now: arrays of text, or {k, v} where k is whatever the caller wants back with that row
     o.set(rows)   the rows after a change, as [{k, v}]; k is undefined on a new row
     o.cols     fixed columns [{label, kind: 'text' | 'list' | 'bool' | 'fixed', list: [[value, label]], width}]; without it the first
                row holds the headings and columns can be added; a fixed column can only be read
     o.same     rows are neither added, removed nor moved
     o.pick(r)  a row was selected
   A text box that nobody sees always has the focus, so the first letter typed (also with a Vietnamese input method)
   and a paste land in it. */
const parseTsv = (text, sep) => Core.parseCells(text, sep), toTsv = (rows) => Core.cellsText(rows);
const colName = (i) => (i > 25 ? String.fromCharCode(64 + Math.floor(i / 26)) : '') + String.fromCharCode(65 + (i % 26));
function dataGrid(host, o) {
  const fixed = !!o.cols, box = document.createElement('div'); box.className = 'dgrid';
  box.innerHTML = `<div class="dgw"><table></table><textarea class="dged" spellcheck="false" autocomplete="off" aria-label="Ô đang chọn"></textarea></div><div class="dgf">${o.same ? '' : '<button type="button" data-a="row">＋ Dòng</button>'}${fixed ? '' : '<button type="button" data-a="col">＋ Cột</button>'}<small>${esc(o.hint || (o.same ? 'Nhấp đúp ô để chọn, hoặc dán từ Excel.' : 'Dán được từ Excel. Bấm chuột phải để chèn, xóa.'))}</small></div>`; host.appendChild(box);
  const wrap = box.querySelector('.dgw'), table = box.querySelector('table'), ed = box.querySelector('textarea'); let rows = [], A = [0, 0], B = [0, 0], editing = false, past = [], ahead = [], drag = false;
  const width = () => (fixed ? o.cols.length : Math.max(1, ...rows.map((r) => r.v.length))), kind = (c) => (fixed ? o.cols[c]?.kind : '') || 'text';
  const load = () => { rows = o.rows().map((r) => (Array.isArray(r) ? { v: r } : r)).map((r) => ({ k: r.k, v: r.v.map((v) => String(v ?? '')) })); if (!rows.length) rows = [{ v: [] }]; const w = width(); for (const r of rows) while (r.v.length < w) r.v.push(''); A = [clamp(A[0], 0, rows.length - 1), clamp(A[1], 0, w - 1)]; B = [clamp(B[0], 0, rows.length - 1), clamp(B[1], 0, w - 1)]; };
  const span = () => [Math.min(A[0], B[0]), Math.min(A[1], B[1]), Math.max(A[0], B[0]), Math.max(A[1], B[1])], cellAt2 = (r, c) => table.rows[r + 1]?.cells[c + 1];
  const shown = (v, c) => (kind(c) === 'list' ? (o.cols[c].list.find((q) => q[0] === v) || [v, v])[1] : kind(c) === 'bool' ? (v ? '✓' : '') : v);
  function draw() {
    const w = width(); table.innerHTML = `<thead><tr><th></th>${Array.from({ length: w }, (_, c) => `<th data-c="${c}"${fixed && o.cols[c].width ? ` style="min-width:${o.cols[c].width}px"` : ''}>${fixed ? esc(o.cols[c].label) : colName(c)}</th>`).join('')}</tr></thead><tbody>${rows.map((q, r) => `<tr${!fixed && !r && o.head !== false ? ' class="hd"' : ''}><th data-r="${r}">${r + 1}</th>${q.v.slice(0, w).map((v, c) => `<td${kind(c) === 'bool' ? ' class="ck"' : kind(c) === 'fixed' ? ' class="ro"' : ''}>${esc(shown(v, c))}</td>`).join('')}</tr>`).join('')}</tbody>`; mark();
  }
  function mark(scroll) {
    table.querySelectorAll('.on,.in').forEach((q) => q.classList.remove('on', 'in')); const [r0, c0, r1, c1] = span(); for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) cellAt2(r, c)?.classList.add('in'); const td = cellAt2(...A); if (!td) return; td.classList.add('on');
    if (!editing) Object.assign(ed.style, { left: td.offsetLeft + 'px', top: td.offsetTop + 'px', width: td.offsetWidth + 'px', height: td.offsetHeight + 'px' }); if (scroll) { const t = cellAt2(...B); t?.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }
  }
  const change = (next, keep) => { past.push(rows); if (past.length > 100) past.shift(); ahead = []; if (keep) keep(); o.set(next); load(); draw(); };
  const go = (r, c, more) => { const w = width(); B = [clamp(r, 0, rows.length - 1), clamp(c, 0, w - 1)]; if (!more) A = B; mark(true); if (o.pick) o.pick(rows[A[0]], A[0]); };
  const copyRows = () => rows.map((r) => ({ k: r.k, v: [...r.v] })), blank = () => ({ k: undefined, v: Array(width()).fill('') });
  function start(keep) {   // edit the active cell; keep = its text stays
    const [r, c] = A, k = kind(c); if (k === 'fixed') return; if (k === 'bool') { const n = copyRows(); n[r].v[c] = n[r].v[c] ? '' : '1'; change(n); return; }
    if (k === 'list') { const td = cellAt2(r, c), s = document.createElement('select'); s.className = 'dgsel editing'; s.innerHTML = o.cols[c].list.map(([v, t]) => `<option value="${esc(v)}"${v === rows[r].v[c] ? ' selected' : ''}>${esc(t)}</option>`).join(''); Object.assign(s.style, { left: td.offsetLeft + 'px', top: td.offsetTop + 'px', width: Math.max(120, td.offsetWidth) + 'px', height: td.offsetHeight + 'px' }); wrap.appendChild(s); s.focus(); let open = true; const fin = (ok) => { if (!open) return; open = false; const v = s.value; s.remove(); ed.focus({ preventScroll: true }); if (ok && v !== rows[r].v[c]) { const n = copyRows(); n[r].v[c] = v; change(n); } }; s.onchange = () => fin(true); s.onblur = () => fin(true); s.onkeydown = (ev) => { ev.stopPropagation(); if (ev.key === 'Escape') fin(false); else if (ev.key === 'Enter' || ev.key === 'Tab') { ev.preventDefault(); fin(true); if (ev.key === 'Tab') go(r, c + 1); } }; try { s.showPicker(); } catch (e) { /* needs a click in some browsers */ } return; }
    if (keep) ed.value = rows[r].v[c]; show(); if (keep) ed.setSelectionRange(ed.value.length, ed.value.length);
  }
  let shownAt = 0; function show() { editing = true; shownAt = Date.now(); ed.classList.add('editing'); grow(); }
  const grow = () => { const td = cellAt2(...A); if (!td) return; ed.style.height = td.offsetHeight + 'px'; ed.style.width = Math.max(td.offsetWidth, Math.min(420, Core.textWidth(ed.value.split('\n').sort((a, b) => b.length - a.length)[0] || '', 13) + 24)) + 'px'; ed.style.height = Math.max(td.offsetHeight, ed.scrollHeight + 2) + 'px'; };
  function stop(ok, dr, dc) { if (!editing) return; editing = false; ed.classList.remove('editing'); const v = ed.value, [r, c] = A; ed.value = ''; if (ok && v !== rows[r].v[c]) { const n = copyRows(); n[r].v[c] = v; change(n); } if (dr || dc) { if (dr > 0 && r === rows.length - 1 && ok && !o.same && rows[r].v.some(Boolean)) { const n = copyRows(); n.push(blank()); change(n); } go(r + (dr || 0), c + (dc || 0)); } else mark(); }
  const quick = (t) => {   // a letter typed on a cell with a list takes the entry that starts with it, otherwise the list opens
    const [r, c] = A, p = plainText(t).trim(), list = kind(c) === 'list' && p ? o.cols[c].list : [], same = list.filter((q) => plainText(q[1]) === p), hits = same.length ? same : list.filter((q) => plainText(q[1]).startsWith(p)); if (hits.length === 1 && t.length === 1 && o.cols[c].list.every((q) => q[1].length < 5)) { if (rows[r].v[c] !== hits[0][0]) { const n = copyRows(); n[r].v[c] = hits[0][0]; change(n); } return; } start();
  };
  const valueFor = (c, t) => { t = String(t).trim(); if (kind(c) === 'list') { const p = plainText(t), q = o.cols[c].list.find((z) => z[0] === t) || o.cols[c].list.find((z) => plainText(z[1]) === p); return q ? q[0] : o.cols[c].open ? t : ''; } if (kind(c) === 'bool') return /^(1|x|✓|có|co|yes|true|đúng|dung)$/i.test(t) ? '1' : ''; return t; };
  function putCells(cells) {   // a pasted block from the active cell on; one value fills the whole selection
    const [r0, c0, r1, c1] = span(), n = copyRows(); if (cells.length === 1 && cells[0].length === 1) { for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) if (kind(c) !== 'fixed') n[r].v[c] = valueFor(c, cells[0][0]); change(n); return; }
    const wide = Math.max(...cells.map((q) => q.length)); if (!fixed) for (const q of n) while (q.v.length < c0 + wide) q.v.push(''); const w = fixed ? o.cols.length : Math.max(width(), c0 + wide); if (o.same) cells = cells.slice(0, n.length - r0); while (n.length < r0 + cells.length) n.push({ k: undefined, v: Array(w).fill('') });
    cells.forEach((q, i) => q.forEach((t, j) => { if (c0 + j < w && kind(c0 + j) !== 'fixed') n[r0 + i].v[c0 + j] = valueFor(c0 + j, t); })); change(n); B = [r0 + cells.length - 1, Math.min(w, c0 + wide) - 1]; mark();
  }
  const pickText = () => { const [r0, c0, r1, c1] = span(); return toTsv(rows.slice(r0, r1 + 1).map((q) => q.v.slice(c0, c1 + 1).map((v, i) => shown(v, c0 + i)))); };
  const wipe = () => { const [r0, c0, r1, c1] = span(), n = copyRows(); for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) if (kind(c) !== 'fixed') n[r].v[c] = ''; change(n); };
  const addRow = (at) => { const n = copyRows(); n.splice(at, 0, blank()); change(n); go(at, 0); }, addCol = (at) => { const n = copyRows(); n.forEach((q) => q.v.splice(at, 0, '')); change(n); go(0, at); };
  const dropRows = () => { const [r0, , r1] = span(), n = copyRows(); n.splice(r0, r1 - r0 + 1); if (!n.length && !o.keepLast) n.push(blank()); change(n); go(r0, A[1]); }, dropCols = () => { const [, c0, , c1] = span(), n = copyRows(); if (c1 - c0 + 1 >= width()) return; n.forEach((q) => q.v.splice(c0, c1 - c0 + 1)); change(n); go(A[0], c0); };
  const shiftRows = (d) => { if (o.same) return; const [r0, , r1] = span(), n = copyRows(), part = n.splice(r0, r1 - r0 + 1); if (r0 + d < 0 || r0 + d > n.length) return; n.splice(r0 + d, 0, ...part); change(n); A = [A[0] + d, A[1]]; B = [B[0] + d, B[1]]; mark(true); };
  ed.addEventListener('input', () => { if (!editing) { if (kind(A[1]) !== 'text') { const t = ed.value; ed.value = ''; quick(t); return; } show(); } else grow(); }); ed.addEventListener('compositionstart', () => { if (!editing && kind(A[1]) === 'text') show(); }); ed.addEventListener('blur', () => { if (editing) stop(true); box.classList.remove('live'); }); ed.addEventListener('focus', () => box.classList.add('live'));
  ed.addEventListener('keydown', (ev) => {
    if (ev.isComposing) return; const mod = ev.metaKey || ev.ctrlKey, key = ev.key, [r, c] = B;
    if (editing) { if (key === 'Enter' && ev.altKey) { ev.preventDefault(); ed.setRangeText('\n', ed.selectionStart, ed.selectionEnd, 'end'); grow(); } else if (key === 'Enter') { ev.preventDefault(); stop(true, ev.shiftKey ? -1 : 1, 0); } else if (key === 'Tab') { ev.preventDefault(); stop(true, 0, ev.shiftKey ? -1 : 1); } else if (key === 'Escape') { ev.preventDefault(); stop(false); } ev.stopPropagation(); return; }
    const step = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }[key], stopKey = () => { ev.preventDefault(); ev.stopPropagation(); };
    if (step) { stopKey(); if (mod) go(step[0] ? (step[0] > 0 ? rows.length - 1 : 0) : r, step[1] ? (step[1] > 0 ? width() - 1 : 0) : c, ev.shiftKey); else if (ev.altKey && step[0]) shiftRows(step[0]); else go(r + step[0], c + step[1], ev.shiftKey); }
    else if (key === 'Tab') { stopKey(); const w = width(), i = A[0] * w + A[1] + (ev.shiftKey ? -1 : 1); if (i >= rows.length * w) { if (!o.same) addRow(rows.length); } else if (i >= 0) go(Math.floor(i / w), i % w); }
    else if (key === 'Enter' || key === 'F2') { stopKey(); start(true); } else if (key === 'Delete' || key === 'Backspace') { stopKey(); wipe(); } else if (key === ' ' && kind(A[1]) === 'bool') { stopKey(); start(); }
    else if (mod && key.toLowerCase() === 'a') { stopKey(); A = [0, 0]; B = [rows.length - 1, width() - 1]; mark(); } else if (mod && key.toLowerCase() === 'z') { stopKey(); const [from, to] = ev.shiftKey ? [ahead, past] : [past, ahead]; if (from.length) { to.push(rows); o.set(from.pop()); load(); draw(); } }
  });
  for (const t of ['copy', 'cut']) ed.addEventListener(t, (ev) => { if (editing) return; ev.preventDefault(); ev.stopPropagation(); ev.clipboardData.setData('text/plain', pickText()); if (t === 'cut') wipe(); });
  ed.addEventListener('beforecopy', (ev) => { if (!editing) ev.preventDefault(); }); ed.addEventListener('paste', (ev) => { if (editing) return; ev.preventDefault(); ev.stopPropagation(); const t = ev.clipboardData.getData('text/plain'); if (t) putCells(parseTsv(t)); });
  ed.addEventListener('mousedown', (ev) => { if (ev.detail > 1 && Date.now() - shownAt < 600) ev.preventDefault(); });   // the last click of the ones that opened the box must not select a word in it
  const spot = (ev) => { const td = ev.target.closest('td,th'); if (!td || !table.contains(td)) return null; const tr = td.parentElement; return { r: tr.rowIndex - 1, c: td.cellIndex - 1, head: td.tagName === 'TH' }; };
  table.addEventListener('pointerdown', (ev) => {
    const p = spot(ev); if (!p) return; ev.preventDefault(); if (editing) stop(true); ed.focus({ preventScroll: true }); if (ev.button === 2 && !p.head) { const [r0, c0, r1, c1] = span(); if (p.r >= r0 && p.r <= r1 && p.c >= c0 && p.c <= c1) return; }
    if (p.head) { if (p.r < 0 && p.c < 0) { A = [0, 0]; B = [rows.length - 1, width() - 1]; } else if (p.r < 0) { A = [0, p.c]; B = [rows.length - 1, p.c]; } else { A = [ev.shiftKey ? A[0] : p.r, 0]; B = [p.r, width() - 1]; } mark(); return; }
    const twice = !ev.shiftKey && A[0] === p.r && A[1] === p.c && B[0] === p.r && B[1] === p.c && Date.now() - lastDown < 450; lastDown = Date.now(); go(p.r, p.c, ev.shiftKey); if (ev.button === 0 && (twice || kind(p.c) === 'bool')) { start(true); return; } drag = ev.button === 0;
  }); let lastDown = 0;
  table.addEventListener('pointerover', (ev) => { if (!drag) return; const p = spot(ev); if (p && !p.head) { B = [p.r, p.c]; mark(); } }); window.addEventListener('pointerup', () => { drag = false; });
  table.addEventListener('contextmenu', (ev) => { ev.preventDefault(); const p = spot(ev); if (!p || o.same) return; const [r0, c0, r1, c1] = span(), many = r1 > r0; popAt(ev.clientX, ev.clientY, [['Chèn dòng phía trên', () => addRow(r0)], ['Chèn dòng phía dưới', () => addRow(r1 + 1)], ['Đưa dòng lên (Option + ↑)', () => shiftRows(-1), { off: r0 === 0 }], ['Đưa dòng xuống (Option + ↓)', () => shiftRows(1), { off: r1 === rows.length - 1 }], [many ? 'Xóa ' + (r1 - r0 + 1) + ' dòng' : 'Xóa dòng', dropRows, { danger: true }], ...(fixed ? [] : ['-', ['Chèn cột bên trái', () => addCol(c0)], ['Chèn cột bên phải', () => addCol(c1 + 1)], ['Xóa cột', dropCols, { danger: true, off: width() < 2 }]])].map((it) => (Array.isArray(it) ? [it[0], () => { it[1](); ed.focus({ preventScroll: true }); }, it[2]] : it))); });
  if (!o.same) box.querySelector('[data-a=row]').onclick = () => { addRow(rows.length); ed.focus(); }; if (!fixed) box.querySelector('[data-a=col]').onclick = () => { addCol(width()); ed.focus(); };
  load(); draw(); return { el: box, draw() { if (editing) return; load(); draw(); }, focus: () => ed.focus({ preventScroll: true }), at: () => A[0], select: (r) => { A = [r, 0]; B = [r, width() - 1]; mark(true); }, commit: () => stop(true) };
}

// ---------- the drawer under the picture, the same for every kind of diagram ----------
/* KIND[kind].drawer = { tabs(), open(host, k) }: tabs() -> [{k, label, n}]; open fills the host and returns { draw(), commit?(),
   follow?() }: draw() after a change of the document, follow() after a pick in the picture. The list of findings and
   the comments are added for every kind that has check(data, ctx). */
let ddOpen = false, ddPart = null, ddSign = '', ddBusy = false, ddTimer = 0; const ddTab = {};
const ddTabs = () => { const k = kindOf(tab), own = k.drawer ? k.drawer.tabs() : []; return k.check ? [...own, { k: '#check', label: 'Kiểm tra', n: findingsOf(P.sheets[P.active]).filter((q) => q.level < 3).length || '' }, { k: '#notes', label: 'Nhận xét', n: notesNow().filter((q) => !q.done).length || '' }] : own; };
function ddShow(k) { if (k) { ddTab[tab] = k; ddOpen = true; } else ddOpen = !ddOpen; if (ddOpen && mode === 'view' && kindOf(tab).modes) setMode('edit'); else ddSync(); }
function ddSync() {   // the drawer for the tab on screen: opened, redrawn or put away
  const box = $('dataBox'); if (!box || !P) return; const list = ddOpen && !(kindOf(tab).modes && mode === 'view') ? ddTabs() : [], on = list.length > 0, was = $('stage').classList.contains('dd');
  $('stage').classList.toggle('dd', on); box.hidden = !on; document.querySelectorAll('[data-dd]').forEach((b) => b.classList.toggle('on', ddOpen)); if (was !== on) window.dispatchEvent(new Event('resize'));
  if (!on) { box.innerHTML = ''; ddPart = null; ddSign = ''; return; }
  const k = (list.find((q) => q.k === ddTab[tab]) || list[0]).k, sign = [P.id, P.sheets[P.active].id, list.map((q) => q.k).join(), k].join('|'); if (sign === ddSign && ddPart) { ddDraw(); return; } ddSign = sign; ddPart = null;
  box.innerHTML = `<div class="ddr" title="Kéo để đổi chiều cao, nhấp đúp để về mặc định"></div><div class="ddh">${list.map((q) => `<button type="button" data-k="${esc(q.k)}"${q.k === k ? ' class="on"' : ''}>${esc(q.label)}<small>${esc(String(q.n ?? ''))}</small></button>`).join('')}<span></span>${kindOf(tab).tables ? '<button type="button" id="ddXls" title="Lưu các bảng của tab này thành một tệp Excel">Xuất Excel</button>' : ''}<button type="button" id="ddX" title="Đóng ngăn này" aria-label="Đóng">✕</button></div><div class="ddb"></div>`;
  box.querySelectorAll('[data-k]').forEach((b) => { b.onclick = () => { ddPart?.commit?.(); ddTab[tab] = b.dataset.k; ddSync(); }; }); $('ddX').onclick = () => { ddPart?.commit?.(); ddOpen = false; ddSync(); }; if ($('ddXls')) $('ddXls').onclick = () => { ddPart?.commit?.(); exportTables([P.active]); }; ddGrip(box.querySelector('.ddr'));
  ddPart = k === '#check' ? checkPart(box.querySelector('.ddb')) : k === '#notes' ? notesPart(box.querySelector('.ddb')) : kindOf(tab).drawer.open(box.querySelector('.ddb'), k); ddFollow();
}
function ddDraw() { if (!ddPart) return; ddPart.draw(); for (const q of ddTabs()) { const s = $('dataBox').querySelector(`[data-k="${q.k}"] small`); if (s) s.textContent = String(q.n ?? ''); } }
const ddSoon = () => { if (!ddOpen) return; clearTimeout(ddTimer); ddTimer = setTimeout(ddSync, 40); };   // after every change of the document
const ddPick = (fn) => { ddBusy = true; try { fn(); } finally { ddBusy = false; } }, ddFollow = () => { if (ddOpen && !ddBusy) ddPart?.follow?.(); };   // a row chosen in the drawer shows its object in the picture, and the other way round
function ddGrip(el) {
  el.onpointerdown = (ev) => { ev.preventDefault(); el.setPointerCapture(ev.pointerId); el.classList.add('drag'); const bottom = $('dataBox').getBoundingClientRect().bottom; el.onpointermove = (e) => { ui.dd = clamp(Math.round(bottom - e.clientY), 130, Math.max(160, $('stage').clientHeight - 120)); applyUi(); window.dispatchEvent(new Event('resize')); }; el.onpointerup = el.onpointercancel = () => { el.classList.remove('drag'); el.onpointermove = null; saveUi(); }; };
  el.ondblclick = () => { ui.dd = UIDEF.dd; saveUi(); };
}
/* A grid over one part of the document. o: {cols(), rows(), put(rows), change(fn), pick(k), at(): row of the picked object, same, hint} */
function docGrid(host, o) {
  const cols = [], rows = () => { cols.splice(0, cols.length, ...o.cols()); return o.rows(); }; rows();
  const g = dataGrid(host, { cols, rows, same: o.same, hint: o.hint, set: (list) => { let bad = ''; o.change((d) => { try { o.put(d, list); } catch (e) { bad = e.message; return false; } return undefined; }); if (bad) say(bad, true); }, pick: (r) => { if (r && r.k !== undefined && o.pick) ddPick(() => o.pick(r.k)); } });
  return { draw: g.draw, commit: g.commit, focus: g.focus, follow() { const i = o.at ? o.at() : -1; if (i >= 0 && i !== g.at()) g.select(i); } };
}
