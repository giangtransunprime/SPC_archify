/* Shared parts of the editor, inlined before the other panes.
   KIND        registry of the kinds of tab; every pane adds its own entry and no other code lists the kinds by hand
   setTab      shows one kind: its toolbar, its stage, then its own show()
   archFrame   the iframe that shows an archify drawing, as a sheet to edit or as the complete archify page
   paintSide   redraws the side panel without losing the caret, the scroll position or a click in progress
   typing      true while the keyboard belongs to a text box, a dialog or Home
   inlineEdit  a text box laid over the drawing
   popAt       a menu at a point; openDialog, askText and askYes are the only dialogs
   explain     an archify error in Vietnamese */
const Core = ArchifyBrowser.core, FONT = Core.FONT;   // the modules in core/, also used by the MCP server
const clone = (o) => JSON.parse(JSON.stringify(o));
const puid = (p) => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const plainText = (t) => String(t ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd');   // for searching without accents

// ---------- kinds of tab ----------
/* An entry holds:
   label, color                how the kind is named (info(data) may refine them per document)
   nouns, items, nameOf        names of its parts, [[group, id, text]] and a readable name, for comparing versions
   bar, stage                  ids of its toolbar group and of the element that shows it
   blank(variant)              a new document
   data(), load(data, hist)    copy the live state out, or put a document in (hist = {h, f, v}: undo, redo, view)
   hist(), show()              the undo state to keep per tab, {h: past, f: future, v: view}, past and future as JSON texts of the document; draw stage, panel and buttons
   frame()                     the archFrame that shows it, for kinds drawn by archify
   undo(), redo()
   accepts(json), read(json)   recognise and normalise a JSON file of this kind
   html(data), pages(data, opt)     promises for exports: {html, links} and [{name, w, h, vb, font, inner}]
                               opt: {bare, pad, links: objects carry their id and links, pool: sheets that blocks of other tabs are looked up in, trail: titles being drawn}
   links(data)                 {object id: [links]}, see core/links.mjs; relink(data, fn) rewrites the tab titles they point to
   reveal(ids)                 select these objects and bring them into sight
   copy(), paste(clip)         used by the split view
   shapes(data)                promise of {shapes, edges} for a drawing page (kinds that can be taken apart)
   zoom                        {get(), set(k), fit()}
   picked()                    ids of the chosen objects, for comments
   change(fn)                  fn(data) changes the live document, as one step to undo; false from fn cancels
   check(data, ctx)            what is wrong or missing: [{level: 1 wrong | 2 look at it | 3 hint, text, ids}], see core/checks.mjs
   showFinding(finding)        optional: go to a finding that is not about objects; true when done, else reveal(finding.ids)
   tables(data, title)         the sheets of an Excel file: [{name, title, notes, cols, rows}]
   drawer                      optional: the parts of the table drawer under the drawing, see ddShow in grid-pane.js:
                               {tabs(): [{k, label, n}], open(host, k): {draw(), commit(), follow()}} */
const KIND = {};
const kindOf = (k) => (Object.prototype.hasOwnProperty.call(KIND, k) ? KIND[k] : KIND.unknown);
const kindInfo = (sh) => { const k = kindOf(sh.kind); return { label: k.label, color: k.color, nouns: k.nouns, ...(k.info ? k.info(sh.data || {}) : {}) }; };
const kindIcon = (sh) => `<svg class="kic" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.500" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${Core.kindIconOf(sh.kind, sh.data?.diagram_type)}</svg>`;
const kindMark = (sh) => { const i = kindInfo(sh); return `<span class="kmark" style="color:${i.color}" title="${esc(i.label)}">${kindIcon(sh)}</span>`; };
const tabHooks = [];   // functions run after another kind of tab is shown

let U = null;   // the data of a tab this version cannot edit: kept as it is and written back untouched
KIND.unknown = {
  label: 'Loại chưa hỗ trợ', color: '#8e8e93', nouns: ['mục'], stage: 'unkStage',
  blank: () => ({}), data: () => clone(U), hist: () => ({ h: [], f: [] }), load(d) { U = d; },
  show() {
    $('unkStage').innerHTML = '<div class="unk"><b>Bản này chưa mở được loại sơ đồ của tab này</b><span>Nội dung vẫn được giữ nguyên khi lưu. Hãy cập nhật SPC Flowchart để xem và sửa.</span></div>';
    paintSide(() => { $('side').innerHTML = '<h3>Tab chưa hỗ trợ</h3><div class="hint">Loại sơ đồ này do một phiên bản mới hơn tạo ra. Bản đang dùng không sửa được, nhưng vẫn giữ nguyên nội dung khi lưu dự án.</div>'; });
  },
  undo() {}, redo() {}, items: (d) => [[0, 'data', JSON.stringify(d)]], nameOf: () => 'nội dung',
  html: () => Promise.reject(new Error('loại sơ đồ này chưa hỗ trợ xuất')), pages: () => Promise.reject(new Error('loại sơ đồ này chưa hỗ trợ xuất')),
};
Object.defineProperty(KIND, 'bad', { value: { ...KIND.unknown, label: 'Tab hỏng', data: () => clone(badTab?.data ?? {}),   // not listed with the kinds: only loadSheet shows it
  show() {
    const name = badTab?.title || '', old = P?.persisted;
    $('unkStage').innerHTML = `<div class="unk"><b>Dữ liệu của tab "${esc(name)}" bị hỏng nên không vẽ được</b><span>Các tab khác không bị ảnh hưởng. Nội dung của tab này vẫn được giữ nguyên khi lưu.</span><div class="row">${old ? '<button type="button" data-a="ver">Xem các phiên bản cũ</button>' : ''}<button type="button" data-a="json">Lưu nội dung ra tệp</button></div><small>Chi tiết kỹ thuật: ${esc(badWhy)}</small></div>`;
    const on = (a, fn) => { const b = $('unkStage').querySelector(`[data-a=${a}]`); if (b) b.onclick = fn; }; on('ver', () => openVersionBrowser()); on('json', () => { if (badTab) save(slugT(badTab.title) + '.json', JSON.stringify(badTab.data, null, 2), 'application/json'); });
    paintSide(() => { $('side').innerHTML = '<h3>Tab hỏng</h3><div class="hint">Có thể khôi phục một phiên bản cũ của dự án, hoặc đóng tab này.</div>'; });
  } } });

function setTab(k) {
  commitField(); closeInline(true); closeMenus();
  tab = k; const on = kindOf(k);
  for (const q of Object.values(KIND)) if (q.stage) $(q.stage).hidden = q.stage !== on.stage;
  say(''); syncMode(); on.show(); syncUndo(); syncZoom(); tabHooks.forEach((f) => f(k)); ddSync();
}
function syncMode() {   // the Sửa / Xem switch and the toolbar group of the open tab; editing tools are out of the way while viewing
  const on = kindOf(tab), view = !!on.modes && mode === 'view';
  $('bMode').hidden = !on.modes; $('bMode').querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.mode === mode));
  for (const q of Object.values(KIND)) if (q.bar) $(q.bar).style.display = q === on && !view ? 'contents' : 'none';
  document.body.classList.toggle('viewing', view);
}
function setMode(m) { if (mode === m) return; commitField(); closeInline(true); mode = m; syncMode(); if (kindOf(tab).modes) kindOf(tab).show(); syncUndo(); syncZoom(); ddSync(); }
$('bMode').querySelectorAll('button').forEach((b) => { b.onclick = () => setMode(b.dataset.mode); });
function syncUndo() { const { h, f } = kindOf(tab).hist(); $('bUndo').disabled = !h.length; $('bRedo').disabled = !f.length; }
const doUndo = () => { say(''); commitField(); closeInline(true); kindOf(tab).undo(); syncUndo(); };
const doRedo = () => { say(''); commitField(); closeInline(true); kindOf(tab).redo(); syncUndo(); };
$('bUndo').onclick = doUndo; $('bRedo').onclick = doRedo;

// ---------- zoom control, the same for every kind ----------
function syncZoom() {
  const z = kindOf(tab).zoom, k = z && z.get(); $('zoomPill').hidden = !k; if (k) $('zPct').textContent = Math.round(k * 100) + '%';
}
const zoomBy = (f) => { const z = kindOf(tab).zoom, k = z && z.get(); if (k) { z.set(clamp(k * f, 0.1, 5)); syncZoom(); } };
const zoomFit = () => { const z = kindOf(tab).zoom; if (z) { z.fit(); syncZoom(); } };
const zoomTo = (k) => { const z = kindOf(tab).zoom; if (z && z.get()) { z.set(k); syncZoom(); } };
$('zOut').onclick = () => zoomBy(1 / 1.2); $('zIn').onclick = () => zoomBy(1.2); $('zFit').onclick = zoomFit; $('zPct').onclick = () => zoomTo(1);

// ---------- keyboard ----------
function typing() {
  let a = document.activeElement;
  while (a && a.tagName === 'IFRAME' && a.id !== 'splitFrame') { let inner = null; try { inner = a.contentDocument && a.contentDocument.activeElement; } catch (e) { inner = null; } if (!inner || inner === a) break; a = inner; }
  if (a && (a.isContentEditable || a.tagName === 'TEXTAREA' || a.tagName === 'SELECT' || (a.tagName === 'INPUT' && !/^(checkbox|radio|button|color|range|file|submit)$/.test(a.type)))) return true;
  return !$('start').hidden || !!document.querySelector('.dlg');
}
const isKey = (ev, k) => (ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === k;
function commonKeys(ev) {   // shortcuts that mean the same in every kind of tab; true when one was handled
  const mod = ev.ctrlKey || ev.metaKey, key = ev.key.toLowerCase();
  if (mod && key === 'z') { ev.preventDefault(); ev.shiftKey ? doRedo() : doUndo(); return true; }
  if (mod && key === 'y') { ev.preventDefault(); doRedo(); return true; }
  if (mod && key === '0') { ev.preventDefault(); zoomTo(1); return true; }
  if (mod && key === '9') { ev.preventDefault(); zoomFit(); return true; }
  if (mod && (key === '=' || key === '+')) { ev.preventDefault(); zoomBy(1.2); return true; }
  if (mod && key === '-') { ev.preventDefault(); zoomBy(1 / 1.2); return true; }
  if (mod && key === '[' && (tab !== 'free' || !fSel.size)) { ev.preventDefault(); goBack(); return true; }   // back to the diagram a link was followed from
  return false;
}

// ---------- side panel ----------
let sideDownAt = 0, sideJob = null, sideTimer = 0;
const fieldKey = (el) => {   // a selector that finds the same field again after the panel is redrawn
  if (el.id) return '#' + CSS.escape(el.id);
  const d = Object.entries(el.dataset).map(([k, v]) => `[data-${k.replace(/[A-Z]/g, (c) => '-' + c.toLowerCase())}="${CSS.escape(v)}"]`).join('');
  return d ? el.tagName.toLowerCase() + d : '';
};
function paintSide(draw) {
  const box = $('side');
  if (sideDownAt && Date.now() - sideDownAt < 1200 && document.activeElement?.tagName !== 'SELECT') {   // a press is under way in the panel: redraw once the click has reached its button
    sideJob = draw; clearTimeout(sideTimer); sideTimer = setTimeout(flushSide, 400); return;
  }
  sideJob = null;
  const a = document.activeElement, mine = a && a !== box && box.contains(a) ? a : null, key = mine ? fieldKey(mine) : '', top = box.scrollTop;
  const caret = mine && /^(INPUT|TEXTAREA)$/.test(mine.tagName) && mine.selectionStart !== null ? [mine.selectionStart, mine.selectionEnd] : null;
  draw(); box.scrollTop = top;
  if (key && !box.contains(document.activeElement)) {
    const el = box.querySelector(key);
    if (el) { el.focus({ preventScroll: true }); if (caret) try { el.setSelectionRange(caret[0], caret[1]); } catch (e) { /* number and color boxes have no caret */ } }
  }
}
function flushSide() { clearTimeout(sideTimer); sideDownAt = 0; const j = sideJob; sideJob = null; if (j) paintSide(j); }
$('side').addEventListener('pointerdown', () => { sideDownAt = Date.now(); }, true);
window.addEventListener('pointerup', () => { if (sideDownAt) setTimeout(flushSide, 0); }, true);
$('side').addEventListener('keydown', (ev) => {   // Tab saves the field, the panel is redrawn, then the next field gets the caret
  if (ev.key !== 'Tab' || ev.defaultPrevented) return;
  const all = [...$('side').querySelectorAll('input,select,textarea,button,a[href],summary')].filter((x) => !x.disabled && x.offsetParent && x.tabIndex >= 0), i = all.indexOf(ev.target), next = all[i + (ev.shiftKey ? -1 : 1)];
  if (i < 0 || !next) return;
  const key = fieldKey(next); if (!key) return;
  ev.preventDefault(); ev.target.blur(); const el = $('side').querySelector(key) || next; el.focus(); if (el.select && el.type !== 'number') el.select();
});
function commitField() { const a = document.activeElement; if (a && $('side').contains(a) && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)) a.blur(); }   // a half-typed field is saved into the object it was opened for

// ---------- text box over the drawing ----------
let inlineBox = null;
const closeInline = (keep) => { if (inlineBox) inlineBox(keep); };
/* box: {left, top, width, height} in client pixels. Enter or a click elsewhere keeps the text, Esc drops it,
   Shift + Enter (or Enter with opt.lines) starts a new line. done(text or null, 'enter' | 'tab' | 'back' | opt.keys[key]). */
function inlineEdit(box, value, opt, done) {
  closeInline(true);
  const host = $('stage'), r = host.getBoundingClientRect(), ta = document.createElement('textarea'); ta.className = 'descbox'; ta.value = value || ''; ta.spellcheck = false;
  const w = Math.max(box.width, opt.minWidth || 90), h = Math.max(box.height, opt.minHeight || 30), left = clamp(box.left - r.left - (w - box.width) / 2, 4, Math.max(4, r.width - w - 4)), top = clamp(box.top - r.top - (h - box.height) / 2, 4, Math.max(4, r.height - h - 4));
  Object.assign(ta.style, { left: left + 'px', top: top + 'px', width: w + 'px', height: h + 'px', fontSize: clamp(opt.fs || 13, 11, 40) + 'px', textAlign: opt.align || 'center', zIndex: 40 });
  if (opt.placeholder) ta.placeholder = opt.placeholder; if (opt.mono) Object.assign(ta.style, { fontFamily: 'ui-monospace,SFMono-Regular,Menlo,monospace', padding: '1px 5px' });
  host.appendChild(ta); ta.focus(); if (opt.caret === 'end') ta.setSelectionRange(ta.value.length, ta.value.length); else ta.select();
  const grow = () => { ta.style.height = 'auto'; ta.style.height = Math.min(r.height - top - 8, Math.max(h, ta.scrollHeight + 4)) + 'px'; }; ta.addEventListener('input', grow); grow();
  const born = Date.now(); let open = true;
  const fin = (keep, after) => { if (!open) return; open = false; if (inlineBox === fin) inlineBox = null; const v = ta.value; ta.remove(); done(keep ? v : null, after); };
  inlineBox = fin;
  ta.addEventListener('blur', () => { if (open && Date.now() - born < 250) { setTimeout(() => { if (open) ta.focus(); }, 0); return; } fin(true); });   // the click that opened the box may still be moving the focus away
  ta.addEventListener('keydown', (ev) => {
    ev.stopPropagation(); if (ev.isComposing) return;
    if (ev.key === 'Escape') { ev.preventDefault(); fin(false); }
    else if (ev.key === 'Enter' && (opt.lines ? ev.metaKey || ev.ctrlKey : !ev.shiftKey)) { ev.preventDefault(); fin(true, 'enter'); }
    else if (ev.key === 'Tab') { ev.preventDefault(); fin(true, ev.shiftKey ? 'back' : 'tab'); }
    else if (opt.keys?.[ev.key]) { ev.preventDefault(); fin(true, opt.keys[ev.key]); }
  });
  return ta;
}

// ---------- an archify drawing in an iframe ----------
/* edit(part)  a plain sheet: after a change only the <svg> is replaced, so zoom and scroll position stay
   view(html)  the complete archify page with its own tools
   opt.attach(doc, editing) runs once per loaded page, opt.placed(frame) after every new picture */
const SHEET_CSS = 'html,body{height:auto!important;min-height:0!important;margin:0;padding:0!important;background:#fff!important;overflow:auto!important}body{overflow:visible!important}'
  + '#sheet{display:block!important;width:max-content!important;max-width:none!important;height:auto!important;margin:0 auto!important;padding:36px 44px 90px!important;border:0!important;border-radius:0!important;box-shadow:none!important;background:#fff!important;overflow:visible!important;transform:none!important}'
  + '#sheet>svg{display:block!important;max-width:none!important;max-height:none!important;min-width:0!important;min-height:0!important;margin:0!important;touch-action:none;user-select:none;-webkit-user-select:none}'
  + '.panning,.panning *{cursor:grabbing!important}'
  + '@media (pointer:coarse){html{touch-action:none;-webkit-touch-callout:none;-webkit-user-select:none;user-select:none}}@media (pointer:coarse) and (max-width:600px),(pointer:coarse) and (max-height:600px){#sheet{padding:14px 12px 80px!important}}';
const stylesOf = (html) => [...html.matchAll(/<style[^>]*>[\s\S]*?<\/style>/g)].map((m) => m[0]).join('');
const sheetPage = (css, preset, svg) => `<!doctype html><html lang="vi" data-theme="light" data-preset="${esc(preset || 'classic')}"><head><meta charset="utf-8"><title>Bản vẽ</title>${css}<style>${SHEET_CSS}</style></head><body><div id="sheet" class="diagram-container">${svg || ''}</div></body></html>`;
function archFrame(el, opt) {
  const me = { el, doc: null, svg: null, w: 1, h: 1, k: 0, auto: true, editing: false };
  let part = null, loading = '', want = null; const soon = [];
  const size = () => { me.svg.style.setProperty('width', me.w * me.k + 'px', 'important'); me.svg.style.setProperty('height', me.h * me.k + 'px', 'important'); };
  const room = () => [me.doc.documentElement.clientWidth - (isPhone() ? 24 : 88), me.doc.documentElement.clientHeight - 80];
  const autoFit = () => { const [rw] = room(); if (rw < 60) return false; me.k = clamp(rw / me.w, 0.45, 1); size(); return true; };   // first look: the full width, never blown up
  function place() {
    const box = me.doc.getElementById('sheet'); box.innerHTML = part.svg; me.svg = box.querySelector('svg'); if (!me.svg) return;
    me.doc.documentElement.dataset.preset = part.preset || 'classic';
    const vb = (me.svg.getAttribute('viewBox') || '').split(/[\s,]+/).map(Number); me.w = vb[2] > 0 ? vb[2] : 900; me.h = vb[3] > 0 ? vb[3] : 600;
    if (want) { me.k = want.k; me.auto = want.auto; size(); if (me.auto) autoFit(); me.doc.defaultView.scrollTo(want.x, want.y); want = null; } else if (!me.k || me.auto) { if (!autoFit()) { me.k = me.k || 1; size(); } } else size();
    opt.placed(me); if (opt.zoomed) opt.zoomed(); for (const f of soon.splice(0)) f();
  }
  el.addEventListener('load', () => {
    const doc = el.contentDocument, sheet = doc && doc.getElementById('sheet');
    if (!doc || !loading || (loading === 'edit') !== !!sheet) return;   // a page that was replaced while it loaded
    me.doc = doc; me.editing = loading === 'edit'; loading = ''; doc.addEventListener('keydown', globalKeys, true);
    if (me.editing) touchFrame(me); opt.attach(doc, me.editing);
    if (!me.editing) { me.svg = doc.querySelector('.diagram-container svg'); if (me.svg) { opt.placed(me); for (const f of soon.splice(0)) f(); } return; }
    doc.addEventListener('wheel', (ev) => { if (!ev.ctrlKey && !ev.metaKey) return; ev.preventDefault(); me.zoom(me.k * Math.exp(-wheelStep(ev) * 0.01), ev.clientX, ev.clientY); }, { passive: false });
    let g0 = 1; doc.addEventListener('gesturestart', (ev) => { ev.preventDefault(); g0 = me.k; }); doc.addEventListener('gesturechange', (ev) => { ev.preventDefault(); me.zoom(g0 * ev.scale, ev.clientX, ev.clientY); });
    doc.defaultView.addEventListener('resize', () => { if (me.svg && me.auto) { autoFit(); if (opt.zoomed) opt.zoomed(); } });
    place();
  });
  me.edit = (p) => { part = p; if (me.editing && me.doc && !loading) { place(); return; } if (loading === 'edit') return; loading = 'edit'; me.svg = null; el.srcdoc = sheetPage(stylesOf(p.html), p.preset, ''); };
  me.view = (html) => { if (me.editing && me.svg) want = me.state(); loading = 'view'; me.editing = false; me.svg = null; el.srcdoc = html; };
  me.clear = () => { part = { html: '', svg: '' }; me.svg = null; if (me.doc && me.editing) me.doc.getElementById('sheet').innerHTML = ''; };
  me.zoom = (k, cx, cy) => {
    if (!me.svg || !me.editing) return; const v = me.doc.defaultView, r0 = me.svg.getBoundingClientRect(); k = clamp(k, 0.1, 5);
    if (cx === undefined) { cx = v.innerWidth / 2; cy = v.innerHeight / 2; }
    const fx = (cx - r0.left) / me.k, fy = (cy - r0.top) / me.k; me.k = k; me.auto = false; size();
    const r1 = me.svg.getBoundingClientRect(); v.scrollBy(r1.left + fx * k - cx, r1.top + fy * k - cy); if (opt.zoomed) opt.zoomed();
  };
  me.fit = () => { if (!me.svg || !me.editing) return; const [rw, rh] = room(); me.k = clamp(Math.min(rw / me.w, rh / me.h), 0.1, 1.5); me.auto = false; size(); me.doc.defaultView.scrollTo(0, 0); if (opt.zoomed) opt.zoomed(); };
  me.state = () => (me.editing && me.doc && me.k ? { k: me.k, auto: me.auto, x: me.doc.defaultView.scrollX, y: me.doc.defaultView.scrollY } : want);
  me.restore = (s) => { want = s || null; if (!s) { me.k = 0; me.auto = true; } };
  me.toClient = (r) => {   // a box of the drawing in client pixels of the editor window
    const m = me.svg.getScreenCTM(), f = el.getBoundingClientRect(); return { left: f.left + m.e + r.x * m.a, top: f.top + m.f + r.y * m.d, width: r.width * m.a, height: r.height * m.d };
  };
  me.soon = (fn) => { soon.length = 0; soon.push(fn); };   // after the next picture
  me.show = (r) => {   // scroll a box of the drawing to the middle unless it can be seen already
    const b = me.toClient(r), f = el.getBoundingClientRect(), v = me.doc.defaultView; if (b.left > f.left + 8 && b.top > f.top + 8 && b.left + b.width < f.right - 8 && b.top + b.height < f.bottom - 50) return;
    v.scrollBy(b.left + b.width / 2 - f.left - v.innerWidth / 2, b.top + b.height / 2 - f.top - v.innerHeight / 2);
  };
  me.point = (ev) => { const p = new me.doc.defaultView.DOMPoint(ev.clientX, ev.clientY).matrixTransform(me.svg.getScreenCTM().inverse()); return [p.x, p.y]; };
  me.pan = (ev) => {   // drag the empty sheet to scroll it
    const v = me.doc.defaultView, x0 = ev.clientX, y0 = ev.clientY, sx = v.scrollX, sy = v.scrollY, root = me.doc.documentElement; root.classList.add('panning');
    try { root.setPointerCapture(ev.pointerId); } catch (e) { /* synthetic events have no capture */ }
    const move = (e) => v.scrollTo(sx - (e.clientX - x0), sy - (e.clientY - y0)), up = () => { root.classList.remove('panning'); me.doc.removeEventListener('pointermove', move); me.doc.removeEventListener('pointerup', up); me.doc.removeEventListener('pointercancel', up); };
    me.doc.addEventListener('pointermove', move); me.doc.addEventListener('pointerup', up); me.doc.addEventListener('pointercancel', up);
  };
  return me;
}
const wheelStep = (ev) => clamp(ev.deltaMode === 1 ? ev.deltaY * 16 : ev.deltaMode === 2 ? ev.deltaY * 120 : ev.deltaY, -60, 60);   // a mouse wheel notch and a trackpad pinch zoom by comparable amounts

// ---------- an archify drawing as plain svg (for PNG, SVG, and as the background of a drawing) ----------
async function snapshotOf(part, marks) {   // draw {html, svg, preset} off screen and take its picture
  const f = document.createElement('iframe'); f.style.cssText = 'position:fixed;left:-20000px;top:0;width:1400px;height:900px;border:0'; f.setAttribute('aria-hidden', 'true'); document.body.appendChild(f);
  try { await new Promise((res, rej) => { f.onload = res; f.onerror = rej; f.srcdoc = sheetPage(stylesOf(part.html), part.preset, part.svg); }); return Core.svgSnapshot(f.contentDocument.querySelector('#sheet svg'), marks); } finally { f.remove(); }
}

/* fillPic(el, sheet) puts the first page of a tab into el as it really looks. Pictures come from the code that writes the exports and are kept for the next time. */
const picKept = new Map();
const inPool = (pool, title) => (pool || []).find((s) => String(s.title).trim().toLowerCase() === String(title || '').trim().toLowerCase());
function sheetKey(sh, pool, seen = []) {   // short text that changes with the content of a tab and of the tabs shown inside it
  const d = P && pool === P.sheets ? liveData(sh) : sh.data || {}, text = JSON.stringify(d); let k = sh.kind + text.length + ':' + hashText(text); if (sh.kind !== 'free' || seen.length > 3) return k;
  for (const src of new Set(Core.embedsOf(d).map((s) => s.src))) { const q = inPool(pool, src); k += q && !seen.includes(q) ? '/' + sheetKey(q, pool, [...seen, sh]) : '/?'; } return k;
}
function pictureOf(sh, pool) {   // → Promise of an image address, '' for an empty page or a kind this version cannot draw
  const key = sheetKey(sh, pool), d = P && pool === P.sheets ? liveData(sh) : sh.data || {};
  if (!picKept.has(key)) {
    const data = clone(d); picKept.set(key, (async () => { const q = (await kindOf(sh.kind).pages(data, { bare: true, pad: 6, pool, trail: [sh.title] }))[0]; return q && q.inner ? 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(Core.svgFile(q)) : ''; })().catch(() => ''));
    if (picKept.size > 260) picKept.delete(picKept.keys().next().value);
  }
  return picKept.get(key);
}
async function fillPic(el, sh, none, pool) { const my = el._pic = {}, src = await pictureOf(sh, pool); if (el._pic === my) el.innerHTML = src ? `<img src="${src}" alt="" draggable="false">` : none ?? '<span class="nopic">Trang trống</span>'; }   // pool: the other tabs of the same project
function lazyPics(root, scroller, fill) {   // every [data-pic] below root is filled when it scrolls into sight; returns the observer
  const io = new IntersectionObserver((all) => { for (const e of all) if (e.isIntersecting) { io.unobserve(e.target); fill(e.target, e.target.dataset.pic); } }, { root: scroller || null, rootMargin: '160px' });
  root.querySelectorAll('[data-pic]').forEach((el) => io.observe(el)); return io;
}

// ---------- menus ----------
let ctxEl = null;
function closeMenus() {   // true when something was open
  let any = false; if (ctxEl) { ctxEl.remove(); ctxEl = null; any = true; }
  document.querySelectorAll('.mnu.open').forEach((m) => { any = true; m.classList.remove('open'); if (m._pop) { m._pop.classList.remove('show'); m.appendChild(m._pop); } });
  return any;
}
document.addEventListener('click', (ev) => {   // a toolbar button marked .mbtn opens its list, moved to the page body so no bar can clip it
  const b = ev.target.closest('.mnu > .mbtn');
  if (b) {
    const m = b.parentElement, was = m.classList.contains('open'); closeMenus(); if (was) return;
    const p = m._pop = m._pop || m.querySelector('.pop'), r = b.getBoundingClientRect();
    document.body.appendChild(p); m.classList.add('open'); p.classList.add('show');
    p.style.top = r.bottom + 4 + 'px'; p.style.left = clamp(r.left, 8, Math.max(8, innerWidth - p.offsetWidth - 8)) + 'px'; p.style.maxHeight = innerHeight - r.bottom - 16 + 'px'; p.style.overflow = 'auto';
    return;
  }
  const inPop = ev.target.closest('.pop'); if (inPop && ev.target.closest('button')) setTimeout(closeMenus, 0); else if (!inPop && !ev.target.closest('.ctx')) closeMenus();
}, true);
document.addEventListener('pointerdown', (ev) => { if (ctxEl && !ctxEl.contains(ev.target)) closeMenus(); }, true);
window.addEventListener('resize', closeMenus);
/* items: [text, run, {on, off, danger, icon, color}] or '-' for a divider */
function popAt(x, y, items) {
  closeMenus(); items = items.filter(Boolean); const m = document.createElement('div'); m.className = 'ctx'; m.setAttribute('role', 'menu');
  m.innerHTML = items.map((it, i) => { if (it === '-') return '<hr>'; const o = it[2] || {}; return `<button type="button" role="menuitem" data-i="${i}" class="${(o.on ? 'on ' : '') + (o.danger ? 'danger' : '')}"${o.off ? ' disabled' : ''}>${o.icon ? `<i style="color:${o.color || 'inherit'}">${o.icon}</i>` : ''}${esc(it[0])}</button>`; }).join('');
  document.body.appendChild(m); ctxEl = m;
  m.style.left = clamp(x, 6, Math.max(6, innerWidth - m.offsetWidth - 6)) + 'px'; m.style.top = clamp(y, 6, Math.max(6, innerHeight - m.offsetHeight - 6)) + 'px';
  m.addEventListener('click', (ev) => { const b = ev.target.closest('button'); if (!b) return; closeMenus(); items[+b.dataset.i][1](); });
  m.addEventListener('keydown', (ev) => {
    const step = ev.key === 'ArrowDown' ? 1 : ev.key === 'ArrowUp' ? -1 : 0; if (!step) return; ev.preventDefault();
    const all = [...m.querySelectorAll('button:not(:disabled)')], i = all.indexOf(document.activeElement); all[(i + step + all.length) % all.length].focus();
  });
  m.querySelector('button:not(:disabled)')?.focus({ preventScroll: true });
}
const popMenu = (anchor, items) => { const r = anchor.getBoundingClientRect(); popAt(r.left, r.bottom + 4, items); };

// ---------- dialogs: Esc or the cross closes them, a click beside them does not (it would lose what was typed) ----------
const dialogs = [];
function openDialog(title, html, wide) {
  say(''); const back = document.activeElement, ov = document.createElement('div'); ov.className = 'start dlg'; ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-modal', 'true'); ov.setAttribute('aria-label', title);
  ov.innerHTML = `<div class="startbox" style="width:min(${wide || 620}px,94vw)"><button type="button" class="startx" title="Đóng (Esc)" aria-label="Đóng">✕</button><h2 class="dtitle">${esc(title)}</h2>${html}</div>`;
  document.body.appendChild(ov); dialogs.push(ov);
  ov.close = () => { const i = dialogs.indexOf(ov); if (i < 0) return; dialogs.splice(i, 1); ov.remove(); if (ov.onclosed) ov.onclosed(); if (back && back.isConnected && back.focus) back.focus({ preventScroll: true }); };
  ov.addEventListener('keydown', (ev) => { if (ev.key !== 'Tab') ev.stopPropagation(); });   // Enter closes many dialogs: the page behind must not take the same key
  ov.querySelector('.startx').onclick = ov.close; return ov;
}
document.addEventListener('keydown', (ev) => {
  if (ev.key !== 'Escape') return; const d = dialogs[dialogs.length - 1];
  if (closeMenus()) { ev.preventDefault(); ev.stopPropagation(); } else if (d && !ev.target.closest?.('.descbox,.editing')) { ev.preventDefault(); ev.stopPropagation(); d.close(); }
}, true);
const askText = (title, value, opt = {}) => new Promise((res) => {   // null when cancelled
  const box = openDialog(title, `${opt.note ? `<p class="hint" style="margin:0 0 10px">${esc(opt.note)}</p>` : ''}<div class="vbar"><input id="askV" value="${esc(value || '')}" placeholder="${esc(opt.placeholder || '')}" autocomplete="off" spellcheck="false"></div><div class="xfoot"><button type="button" id="askNo">Hủy</button><button type="button" id="askGo" class="primary">${esc(opt.yes || 'Lưu')}</button></div>`, 440);
  const i = box.querySelector('#askV'); let out = null; box.onclosed = () => res(out); i.focus(); i.select();
  const ok = () => { out = i.value; box.close(); }; box.querySelector('#askGo').onclick = ok; box.querySelector('#askNo').onclick = box.close;
  i.addEventListener('keydown', (ev) => { if (ev.key === 'Enter' && !ev.isComposing) { ev.preventDefault(); ok(); } });
});
const askYes = (title, text, yes, danger) => new Promise((res) => {
  const box = openDialog(title, `<p style="margin:0 0 6px;line-height:1.5">${esc(text)}</p><div class="xfoot"><button type="button" id="askNo">Hủy</button><button type="button" id="askGo" class="${danger ? 'dangerfill' : 'primary'}">${esc(yes || 'Đồng ý')}</button></div>`, 440);
  let out = false; box.onclosed = () => res(out); box.querySelector('#askNo').onclick = box.close; const go = box.querySelector('#askGo'); go.onclick = () => { out = true; box.close(); }; go.focus();
});

// ---------- archify's refusals in Vietnamese ----------
/* name(id) gives the label the user knows an object by */
function explain(e, name) {   // why archify refused a drawing, for people
  const list = e?.archifyDiagnostics; return Array.isArray(list) && list.length ? Core.explainDiagnostics(list, name) : ArchifyBrowser.diagnosticsOf(e).map((t) => Core.explainDiagnostics([{ message: t }], name)).filter(Boolean).slice(0, 3).join('; ');
}
