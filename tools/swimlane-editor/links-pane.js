/* Diagrams inside diagrams. A step, table, node or shape may lead to other tabs of the project (stored as core/links.mjs says).
   peek           the windows that show a linked diagram on top of the page
   jumpTo         goes to the tab itself and leaves a way back
   linkField      the part of the side panel with the links of one object; bindLinkField wires it, linkMenu offers the same in a context menu
   frameLinks     clicks on the round marks of an archify picture, and tabs dropped on its objects
   embedInfo      what a block of another tab shows on the drawing page; embedLook the same for exports and pictures
   overviewPage   one page with every diagram of the project and the links between them
   Every kind of tab hands over the same small object: {own(id) the stored link, map() {id: [links]} with the derived ones, set(id, value), name(id)} */
const findTab = (t) => (P ? P.sheets.find((s) => sameTitle(s.title, t)) : null) || null;
const tabFace = (sh) => { const i = kindInfo(sh); return { title: sh.title, label: i.label, color: i.color, icon: Core.kindIconOf(sh.kind, sh.data?.diagram_type) }; };
const MAC = /Mac|iP/.test(navigator.platform), goKey = (ev) => (MAC ? ev.metaKey : ev.ctrlKey);   // on a Mac, Ctrl + click is the right button
let peekN = 0;
const peek = Core.peekKit({
  find: (t) => { const sh = findTab(t); return sh ? tabFace(sh) : null; },
  async pages(t) { const sh = findTab(t), list = await kindOf(sh.kind).pages(clone(liveData(sh)), { links: true, pool: P.sheets, trail: [sh.title] }); return list.map((q) => ({ ...q, inner: Core.scopeIds(q.inner, 'pk' + ++peekN + '-') })); },
  go: (t, at) => jumpTo(t, at), say: (t) => say(t, true), area: () => $('stage').getBoundingClientRect(), url: (u) => openAddress(u), key: (t) => { const sh = findTab(t); return sh ? sheetKey(sh, P.sheets) : ''; },
});
document.head.insertAdjacentHTML('beforeend', '<style>' + Core.PEEK_CSS + '</style>');
function escPeek(ev) { if (ev.key === 'Escape' && !ev.defaultPrevented && !typing()) peek.closeTop(); }   // after the pane had its say: Esc first ends what is going on there
document.addEventListener('keydown', escPeek);

// ---------- web pages and files ----------
const nativeFile = () => window.webkit?.messageHandlers?.spcFile;
function openAddress(u) {   // the app hands it to macOS: pages to the browser, documents to their program, anything else is shown in Finder
  const url = Core.safeUrl(u); if (!url) { say('Địa chỉ này không mở được', true); return; } const app = nativeFile(); if (!app) { window.open(url, '_blank', 'noopener'); return; }
  app.postMessage({ op: 'url', url }).then((r) => { if (r === 'missing') say('Không thấy tệp này trên máy: ' + peek.face({ url }).title, true); else if (r !== 'ok') say('Địa chỉ này không mở được', true); }, (e) => say('Chưa mở được: ' + (e.message || e), true));
}
function askAddress(yes, run, was = {}) {   // run({url, text}) once the address can be opened
  const app = nativeFile(), shown = was.url ? decodeSafe(was.url) : '', box = openDialog('Trang web hoặc tệp', `<div class="xgrid"><label>Địa chỉ<input id="adU" value="${esc(shown)}" placeholder="https://…, thư điện tử hoặc /Users/…/Phiếu chi.xlsx" spellcheck="false"></label>${app ? '<div><button type="button" id="adPick" class="mini">Chọn tệp trên máy…</button></div>' : ''}<label>Tên hiện (không bắt buộc)<input id="adT" value="${esc(was.text || '')}" placeholder="Mẫu giấy đề nghị thanh toán"></label></div><div id="adMsg" class="hint"></div><div class="xfoot"><button type="button" id="adGo" class="primary">${esc(yes)}</button></div>`, 480), q = (k) => box.querySelector(k);
  const go = () => { const url = Core.safeUrl(q('#adU').value); if (!url) { q('#adMsg').className = 'hint err'; q('#adMsg').textContent = q('#adU').value.trim() ? 'Địa chỉ chưa đúng. Trang web ghi đủ tên miền, tệp ghi đủ đường dẫn từ đầu ổ đĩa.' : 'Nhập địa chỉ trước.'; q('#adU').focus(); return; } box.close(); run({ url, text: q('#adT').value.trim() }); };
  q('#adGo').onclick = go; box.querySelectorAll('input').forEach((i) => { i.onkeydown = (ev) => { if (ev.key === 'Enter' && !ev.isComposing) { ev.preventDefault(); go(); } }; }); q('#adU').focus();
  if (app) q('#adPick').onclick = async () => { try { const p = await app.postMessage({ op: 'pick' }); if (p) { q('#adU').value = p; if (!q('#adT').value) q('#adT').value = p.split('/').pop().replace(/\.[^.]+$/, ''); } } catch (e) { q('#adMsg').textContent = 'Chưa chọn được: ' + (e.message || e); } };
}
const decodeSafe = (u) => { try { return /^file:/i.test(u) ? decodeURIComponent(u.replace(/^file:\/\/(?=\/)/i, '')) : decodeURI(u); } catch (e) { return u; } };

// ---------- to another tab and back ----------
let wayBack = { ids: [], at: '' };   // ids of the tabs to return to, and the tab this holds for
function jumpTo(title, at) {
  if (play) { if (!play.toTab(title)) say(`Không còn tab "${title}" trong dự án`, true); return true; }   // a presentation has its own way of going there
  const i = P ? P.sheets.findIndex((s) => sameTitle(s.title, title)) : -1; if (i < 0) { say(`Không còn tab "${title}" trong dự án`, true); return false; }
  const from = P.sheets[P.active], to = P.sheets[i]; if (to !== from) { wayBack = { ids: [...(wayBack.at === from.id ? wayBack.ids : []), from.id].slice(-20), at: to.id }; activateSheet(i); }
  if (at?.length && kindOf(tab).reveal) kindOf(tab).reveal(at); return true;
}
function goBack() { while (wayBack.ids.length) { const id = wayBack.ids.pop(), i = P.sheets.findIndex((s) => s.id === id); if (i >= 0 && i !== P.active) { wayBack.at = id; activateSheet(i); return true; } } drawBack(); return false; }
function drawBack() {   // the way back is on screen only right after a jump; choosing a tab by hand ends it
  const b = $('backPill'), cur = P?.sheets[P.active]; if (!cur || wayBack.at !== cur.id) wayBack = { ids: [], at: '' }; const to = P?.sheets.find((s) => s.id === wayBack.ids[wayBack.ids.length - 1]); b.hidden = !to; if (!to) return;
  $(tab === 'free' ? 'freeCanvas' : 'stage').appendChild(b); b.innerHTML = `<span aria-hidden="true">‹</span> Quay lại <b>${esc(to.title)}</b>`; b.onclick = goBack;
}
tabHooks.push(drawBack);
function revealIn(frame, ids, pick) { const go = () => { if (frame.editing) pick(); else peek.flash(frame.doc, ids); }; if (frame.svg) go(); else frame.soon(go); }   // an archify picture may still be loading

// ---------- the links of one object ----------
const partsOf = (sh) => { const k = kindOf(sh.kind), d = liveData(sh); try { return k.parts ? k.parts(d) : k.items(d).filter((q) => q[0] === 0).map(([, id]) => [id, k.nameOf(d, 0, id)]); } catch (e) { return []; } };
const linkWord = (sh) => kindInfo(sh).nouns[0];
function linkField(ad, id) {
  const all = ad.map()[id] || [], n = Core.linksOf(ad.own(id)).length, others = P.sheets.filter((s, i) => i !== P.active && !all.slice(0, n).some((q) => sameTitle(q.to, s.title)));
  const row = (q, i) => {
    if (q.url) { const f = peek.face(q); return `<div class="lkr"><div class="row tight"><button type="button" class="lkn" data-lkgo="${i}" title="Mở ${esc(decodeSafe(q.url))}"><span class="kmark" style="color:${f.color}"><svg class="kic" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${f.icon}</svg></span><span>${esc(f.title)}</span></button><button type="button" data-lkedit="${i}" title="Sửa địa chỉ" aria-label="Sửa địa chỉ">✎</button><button type="button" data-lkdel="${i}" title="Bỏ liên kết này" aria-label="Bỏ liên kết tới ${esc(f.title)}">✕</button></div></div>`; }
    const sh = findTab(q.to), own = i < n, parts = sh && own ? partsOf(sh).slice(0, 300) : [], at = q.at.length > 1 || !own ? '' : q.at[0] || '';
    return `<div class="lkr"><div class="row tight"><button type="button" class="lkn" data-lkgo="${i}" title="${sh ? 'Xem thử trong cửa sổ' : 'Tab này không còn trong dự án'}"${sh ? '' : ' disabled'}>${sh ? kindMark(sh) : ''}<span>${esc(sh ? sh.title : q.to + ' (không còn)')}</span></button>${own ? `<button type="button" data-lkdel="${i}" title="Bỏ liên kết này" aria-label="Bỏ liên kết tới ${esc(q.to)}">✕</button>` : ''}</div>`
      + (sh && own ? `<div class="row2"><select data-lkhow="${i}" title="Khi bấm" aria-label="Khi bấm">${optList([['', 'Mở cửa sổ'], ['tab', 'Chuyển tab']], q.how)}</select><select data-lkat="${i}" title="Đối tượng được chỉ ra khi mở" aria-label="Chỉ vào đối tượng">${q.at.length > 1 ? `<option value="" selected>Chỉ vào ${q.at.length} ${esc(linkWord(sh))}</option>` : ''}<option value=""${q.at.length ? '' : ' selected'}>Cả sơ đồ</option>${parts.map(([v, t]) => `<option value="${esc(v)}"${v === at ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select></div>` : !own ? '<div class="hint">Tự nối theo các bảng CSDL đã chọn bên dưới.</div>' : '') + '</div>';
  };
  return `<label>Mở ra khi bấm</label>${all.map(row).join('')}<select id="lkAdd" aria-label="Nối với sơ đồ, trang web hoặc tệp"><option value="">＋ Nối với sơ đồ, trang web, tệp…</option>${others.map((s) => `<option value="${esc(s.id)}">${esc(s.title)} (${esc(kindInfo(s).label)})</option>`).join('')}<option value="+">Tạo sơ đồ con mới…</option><option value="@">Trang web hoặc tệp…</option></select>${all.length ? `<div class="hint">Bấm dấu tròn trên hình để mở.${all.some((q) => !q.url) ? ` Giữ ${MAC ? 'Cmd' : 'Ctrl'} khi bấm vào hình để chuyển hẳn sang tab đó.` : ''}</div>` : ''}`;
}
function bindLinkField(p, ad, id) {
  const change = (fn) => { const l = Core.linksOf(ad.own(id)); fn(l); return ad.set(id, Core.packLinks(l)); }, each = (q, ev, fn) => p.querySelectorAll(q).forEach((el) => { el[ev] = () => fn(el); });
  each('[data-lkgo]', 'onclick', (b) => { const q = ad.map()[id]?.[+b.dataset.lkgo]; if (q) peek.follow([{ ...q, how: '' }], { near: $('side').getBoundingClientRect() }); });
  each('[data-lkedit]', 'onclick', (b) => { const i = +b.dataset.lkedit; askAddress('Lưu', (v) => change((l) => { l[i] = v; }), Core.linksOf(ad.own(id))[i]); });
  each('[data-lkdel]', 'onclick', (b) => change((l) => l.splice(+b.dataset.lkdel, 1))); each('[data-lkhow]', 'onchange', (s) => change((l) => { l[+s.dataset.lkhow].how = s.value; })); each('[data-lkat]', 'onchange', (s) => change((l) => { l[+s.dataset.lkat].at = s.value ? [s.value] : []; }));
  p.querySelector('#lkAdd').onchange = (ev) => { const v = ev.target.value; ev.target.value = ''; if (v === '+') { newChild(ad, id); return; } if (v === '@') { askAddress('Gắn', (q) => addLink(ad, id, q)); return; } const sh = P.sheets.find((s) => s.id === v); if (sh) change((l) => l.push({ to: sh.title })); };
}
async function addLink(ad, id, link) { await ad.set(id, Core.packLinks([...Core.linksOf(ad.own(id)), link])); }   // a title, or {url, text}
const shortName = (t) => String(t || '').split('\n')[0].replace(/^\s*\d+[A-Za-z]?[.)]\s+/, '').trim().slice(0, 80);
function newChild(ad, id) {   // a new diagram for this object: made, linked and opened, with the way back on screen
  const name = shortName(ad.name(id)); galleryFor('Tạo sơ đồ con' + (name ? ' cho "' + name + '"' : ''), 'Tạo và nối', async (doc) => { const sh = addBehind(doc.kind, doc.data, name || doc.title); await addLink(ad, id, sh.title); jumpTo(sh.title); say('Đã tạo tab "' + sh.title + '" và nối với "' + (name || 'đối tượng đang chọn') + '"'); });
}
const linkMenu = (ad, id) => [...(ad.map()[id] || []).slice(0, 5).map((q) => { if (q.url) { const f = peek.face(q); return ['Mở ' + f.title, () => openAddress(q.url), { icon: f.icon, color: f.color }]; } const sh = findTab(q.to); return ['Mở "' + (sh ? sh.title : q.to) + '"', () => peek.follow([q], {}), { off: !sh, icon: sh ? kindIcon(sh) : '', color: sh ? kindInfo(sh).color : '' }]; }), ['Nối với sơ đồ khác…', () => pickTabs({ title: 'Nối với sơ đồ khác', yes: 'Nối', async run(list) { for (const t of list) await addLink(ad, id, t); }, fresh: () => newChild(ad, id) })], ['Tạo sơ đồ con…', () => newChild(ad, id)], ['Gắn trang web hoặc tệp…', () => askAddress('Gắn', (q) => addLink(ad, id, q))], ['Thêm nhận xét…', () => noteOn(id)]];

/* The other tabs as pictures. o: {title, yes, many, views, run(titles, view), fresh()} */
function pickTabs(o) {
  const list = P.sheets.filter((_, i) => i !== P.active), on = new Set(), box = openDialog(o.title, `<div class="tabpick">${list.map((s) => `<button type="button" class="gcard" data-id="${esc(s.id)}"><span class="gth" data-pic="${esc(s.id)}"></span><b>${kindMark(s)} ${esc(s.title)}</b></button>`).join('')}<button type="button" class="gcard more" data-new><span class="gth">＋</span><b>Tạo sơ đồ mới…</b></button></div><div class="xfoot">${o.views ? `<label class="tk" style="margin:0 auto 0 0">Hiện dưới dạng <select id="tpView">${optList(Core.EMBED_VIEWS, '')}</select></label>` : ''}<button type="button" id="tpGo" class="primary" disabled>${esc(o.yes)}</button></div>`, 820);
  const go = box.querySelector('#tpGo'), done = () => { const view = box.querySelector('#tpView')?.value || '', titles = list.filter((s) => on.has(s.id)).map((s) => s.title); box.close(); if (titles.length) o.run(titles, view); }, io = lazyPics(box, box.querySelector('.tabpick'), (el, id) => fillPic(el, list.find((s) => s.id === id), undefined, P.sheets)); box.onclosed = () => io.disconnect();
  box.querySelectorAll('[data-id]').forEach((b) => { b.onclick = () => { if (!o.many) on.clear(); if (on.has(b.dataset.id)) on.delete(b.dataset.id); else on.add(b.dataset.id); box.querySelectorAll('[data-id]').forEach((q) => { q.classList.toggle('on', on.has(q.dataset.id)); q.setAttribute('aria-pressed', on.has(q.dataset.id)); }); go.disabled = !on.size; go.textContent = o.yes + (on.size > 1 ? ' ' + on.size + ' sơ đồ' : ''); }; b.ondblclick = () => { on.add(b.dataset.id); done(); }; });
  box.querySelector('[data-new]').onclick = () => { box.close(); o.fresh(); }; go.onclick = done; box.querySelector('.gcard').focus();
}

// ---------- marks and drops on the pictures of archify ----------
function badgeLayer(svg, map, boxOf, notes) {   // boxOf(id) -> {x, y, width, height, slim}; notes: comments to mark, while editing
  svg.querySelector('#ed-ln')?.remove(); const g = svg.ownerDocument.createElementNS('http://www.w3.org/2000/svg', 'g'); g.id = 'ed-ln';
  g.innerHTML = Object.entries(map).map(([id, l]) => { const b = boxOf(id); return b && l.length ? peek.badge(...peek.spot(b, b.slim), peek.lead(l), ` data-bd="${esc(id)}"`) : ''; }).join('') + Core.noteMarks(notes, boxOf); svg.appendChild(g);
}
const isTab = (ev) => [...(ev.dataTransfer?.types || [])].includes('text/spc-tab'), tabOf = (ev) => P.sheets[+ev.dataTransfer.getData('text/spc-tab')];
let dropOn = '';
function dropHint(name) { if (name === dropOn) return; dropOn = name; say(name ? 'Thả để nối với "' + shortName(name) + '"' : ''); }
async function dropLink(ad, id, sh) { dropOn = ''; if (!sh || !id) return; if (sh === P.sheets[P.active]) { say('Đây là tab đang mở, không nối với chính nó', true); return; } if (Core.linksOf(ad.own(id)).some((q) => sameTitle(q.to, sh.title))) { say('Đã nối với "' + sh.title + '" rồi'); return; } await addLink(ad, id, sh.title); say('Đã nối "' + shortName(ad.name(id)) + '" với "' + sh.title + '"', false, ['Hoàn tác', doUndo]); }
/* el: the iframe, at(ev): id of the object under the pointer. Returns go(id, ev), which follows the links of an object straight to the tab. */
function frameLinks(el, doc, editing, ad, at) {
  const follow = (id, ev, tabToo) => { const l = ad.map()[id]; if (!l?.length) return false; const f = el.getBoundingClientRect(), n = [...doc.querySelectorAll('[data-node-id]')].find((q) => q.getAttribute('data-node-id') === id), r = n?.getBoundingClientRect(); peek.follow(l, { tab: tabToo, x: f.left + ev.clientX, y: f.top + ev.clientY, near: r && { left: f.left + r.left, top: f.top + r.top, width: r.width, height: r.height } }); return true; };
  const markOf = (ev) => ev.target.closest?.('[data-bd]')?.getAttribute('data-bd'), notedOf = (ev) => ev.target.closest?.('[data-nt]')?.getAttribute('data-nt');
  doc.addEventListener('pointerdown', (ev) => { peek.closeMenu(); if ((markOf(ev) || notedOf(ev)) && !ev.button) { ev.preventDefault(); ev.stopImmediatePropagation(); } }, true);   // a press on a mark neither selects nor drags the object
  doc.addEventListener('click', (ev) => { const said = notedOf(ev); if (said) { ev.preventDefault(); ev.stopPropagation(); openNoted(said); return; } const id = markOf(ev) || (editing ? '' : ev.target.closest?.('[data-node-id]')?.getAttribute('data-node-id')); if (id && follow(id, ev, goKey(ev))) { ev.preventDefault(); ev.stopPropagation(); } }, true);
  doc.addEventListener('keydown', escPeek); if (!editing) return follow;
  doc.addEventListener('dragover', (ev) => { if (!isTab(ev)) return; ev.preventDefault(); const id = at(ev); ev.dataTransfer.dropEffect = id ? 'link' : 'none'; dropHint(id ? ad.name(id) : ''); }); doc.addEventListener('dragleave', (ev) => { if (!ev.relatedTarget) dropHint(''); });
  doc.addEventListener('drop', (ev) => { if (!isTab(ev)) return; ev.preventDefault(); dropLink(ad, at(ev), tabOf(ev)); }); return follow;
}

// ---------- blocks of the drawing page that show another tab ----------
const countNote = (sh, d) => { try { const k = kindOf(sh.kind), n = k.items(d || liveData(sh)).filter((q) => q[0] === 0).length; return n + ' ' + k.nouns[0]; } catch (e) { return ''; } };
const embedShape = (title, view, size) => ({ type: 'embed', src: title, ...(view ? { view } : {}), ...size, text: '', fill: '#ffffff', stroke: '#c7c7cc', sw: 1.2, fs: 13, color: '#1d1d1f' });
const nested = (sh, more) => kindOf(sh.kind).pages(clone(liveData(sh)), { bare: true, pad: 6, pool: P.sheets, trail: [P.sheets[P.active].title, sh.title], ...more });
let emStamp = 0; const emFaces = new Map(), emPics = new Map();   // emFaces: what each source shows, looked up again when the tabs may have changed; emPics: finished pictures by content
const emStale = () => { emStamp++; }; tabHooks.push(emStale);
function embedInfo(s) {
  const id = Core.embedKey(s), was = emFaces.get(id); if (was && was.stamp === emStamp) return was.q; const sh = findTab(s.src); let q = null;
  if (!sh) q = s.src ? { lost: true } : null; else {
    q = { ...tabFace(sh), note: countNote(sh) }; if (sh === P.sheets[P.active]) q.loop = true; else {
      const n = +s.page || 0, key = sheetKey(sh, P.sheets) + '|' + n, k = emPics.get(key); q.key = key;
      if (k && !k.wait) { if (k.uri) q.pic = { w: k.w, h: k.h, vb: k.vb, node: key }; else if (k.bad) q.bad = k.bad; } else { q.wait = true; if (was?.q?.pic && emPics.get(was.q.pic.node)) q.pic = was.q.pic; if (!k) embedDraw(key, sh, n); }   // the older picture stays until the new one is there
    }
  }
  emFaces.set(id, { stamp: emStamp, q }); return q;
}
async function embedDraw(key, sh, n) {
  emPics.set(key, { wait: true }); let k; try { const list = await nested(sh), p = list[n] || list[0]; k = p?.inner ? { w: p.w, h: p.h, vb: p.vb, uri: 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(Core.svgFile(p)) } : {}; } catch (e) { k = { bad: e.message }; }
  emPics.set(key, k); if (emPics.size > 60) emPics.delete(emPics.keys().next().value); emStale(); if (tab === 'free' && !fDrag) freeDraw();
}
const emNodes = new Map();   // the <image> of each block goes from one redraw to the next, so it neither loads again nor flickers
function placeEmbeds() {
  const seen = new Set();
  for (const n of $('freeWorld').querySelectorAll('[data-em]')) { const id = n.closest('[data-s]').dataset.s, key = n.getAttribute('data-em'), old = emNodes.get(id); seen.add(id); if (old && old.key === key) { for (const a of ['x', 'y', 'width', 'height']) old.el.setAttribute(a, n.getAttribute(a)); n.replaceWith(old.el); } else { n.setAttribute('href', emPics.get(key)?.uri || ''); emNodes.set(id, { key, el: n }); } }
  for (const id of emNodes.keys()) if (!seen.has(id)) emNodes.delete(id);
}
async function embedLook(doc, opt = {}) {   // everything is drawn before the page is put together; resolves to s => what the block shows
  const list = Core.embedsOf(doc), trail = opt.trail || [], got = new Map(); if (!list.length) return undefined;
  for (const s of list) {
    const id = Core.embedKey(s), sh = inPool(opt.pool, s.src); if (got.has(id) && (got.get(id)?.pic || s.view)) continue; if (!sh) { got.set(id, s.src ? { lost: true } : null); continue; }
    const d = P && opt.pool === P.sheets ? liveData(sh) : sh.data || {}, q = { ...tabFace(sh), note: countNote(sh, d) }; got.set(id, q); if (trail.some((t) => sameTitle(t, sh.title)) || trail.length > 4) { q.loop = true; continue; } if (s.view) continue;
    try { const all = await kindOf(sh.kind).pages(clone(d), { bare: true, pad: 6, pool: opt.pool, trail: [...trail, sh.title] }), p = all[+s.page || 0] || all[0]; if (p?.inner) q.pic = p; } catch (e) { q.bad = e.message; }
  }
  let n = 0; return (s) => { const q = got.get(Core.embedKey(s)); return q?.pic ? { ...q, pic: { ...q.pic, inner: Core.scopeIds(q.pic.inner, 'm' + ++n + '-') } } : q; };
}
async function insertEmbeds(titles, view, at) {   // blocks on the open drawing page
  const page = P.sheets[P.active], list = []; for (const t of titles) { const sh = findTab(t); if (!sh || sh === page) continue; let pic = null; if (!view) try { pic = (await nested(sh))[0]; } catch (e) { /* the block says why */ } list.push(embedShape(sh.title, view, Core.embedSize(pic, view))); }
  if (!list.length || P.sheets[P.active] !== page || tab !== 'free') return []; const ids = [];
  fmut(() => { for (const s of list) { const [x, y] = at && !ids.length ? at : freeSpotAt(s.w, s.h); Object.assign(s, { id: fNewId('n'), ly: F.curLayer, x: fsnap(x - s.w / 2), y: fsnap(y - s.h / 2) }); F.shapes.push(s); fIndex(); ids.push(s.id); } }); freeSelect(ids); if (ids.length === 1) intoView(fShape(ids[0])); else freeFit(); return ids;
}
const embedMenu = (id) => { const s = fShape(id), sh = findTab(s.src); return [['Mở tab gốc để sửa', () => openEmbed(id), { off: !sh }], ['Xem nhanh', () => peek.follow(Core.linksOf(s.src), { near: freeBox(boxOf(s)) }), { off: !sh }], ['Đổi sơ đồ nguồn…', () => chooseSource(id)], ['Chuyển thành hình rời', () => embedToShapes(id), { off: !sh }]]; };
function chooseSource(id) { pickTabs({ title: 'Chọn sơ đồ cho khối này', yes: 'Chọn', run: ([t]) => fmut(() => { const s = fShape(id); if (s) { s.src = t; delete s.page; } }), fresh: () => galleryFor('Sơ đồ mới cho khối này', 'Tạo', (doc) => { const sh = addBehind(doc.kind, doc.data, doc.title); fmut(() => { const s = fShape(id); if (s) { s.src = sh.title; delete s.page; } }); }) }); }
async function embedToShapes(id) {   // the diagram as shapes of this page, no longer tied to its tab
  const s = fShape(id), sh = s && findTab(s.src), page = P.sheets[P.active]; if (!sh) return; const k = kindOf(sh.kind), d = clone(liveData(sh)); let c;
  try { c = sh.kind === 'free' ? Core.normFree(d).pages[+s.page || 0] : k.shapes ? await k.shapes(d) : null; } catch (e) { say('Chưa chuyển được: ' + e.message, true); return; } if (!c || !c.shapes.length) { say('Sơ đồ này không có hình nào để chuyển', true); return; } if (P.sheets[P.active] !== page || !fShape(id)) return;
  const m = new Map(c.shapes.map((q) => [q.id, q])), b = Core.boundsOf([...c.shapes, ...c.edges], (q) => m.get(q)), g = fNewId('g'), w = b[2] - b[0], h = b[3] - b[1], clear = !F.shapes.some((q) => q !== s && !isBox(q) && q.x < s.x + w && q.x + q.w > s.x && q.y < s.y + h && q.y + q.h > s.y), all = Core.pageBounds(F.pages[F.cur], F, bdOn()), [x, y] = clear ? [s.x, s.y] : [all[2] + 40, all[1]]; let ids;   // beside the rest when it would cover something
  fmut(() => { F.shapes = F.shapes.filter((q) => q.id !== id); fIndex(); ids = pasteClip(Core.normFree({ pages: [{ id: 'p', name: '', shapes: c.shapes, edges: c.edges }], layers: F.layers }).pages[0], fsnap(x - b[0]), fsnap(y - b[1])); for (const q of ids) if (fShape(q)) fShape(q).grp = fShape(q).grp ? g + '/' + fShape(q).grp : g; });
  freeSelect(ids); const r = $('freeSvg').getBoundingClientRect(), all1 = selBox(); if (all1.w * fvp.k > r.width || all1.h * fvp.k > r.height) freeFit(); else intoView({ ...s, ...all1 }); say('Đã chuyển thành ' + ids.filter(fShape).length + ' hình rời. Tab "' + sh.title + '" vẫn giữ nguyên.', false, ['Hoàn tác', doUndo]);
}
function insertTabs() {
  if (P.sheets.length < 2) { embedNew(); return; } pickTabs({ title: 'Chèn sơ đồ từ tab khác', yes: 'Chèn', many: true, views: true, run: (list, view) => insertEmbeds(list, view), fresh: embedNew });
}
function embedNew() { galleryFor('Chèn sơ đồ mới vào trang', 'Tạo và chèn', (doc) => embedDoc(doc)); }
async function embedDoc(doc) { const sh = addBehind(doc.kind, doc.data, doc.title); const ids = await insertEmbeds([sh.title], ''); if (ids.length) say('Đã thêm tab "' + sh.title + '" và chèn vào trang. Nhấp đúp vào khối để mở và sửa.'); }

// ---------- the whole project on one page ----------
async function overviewPage() {
  storeSheet(); const list = P.sheets.filter((s) => kindOf(s.kind) !== KIND.unknown && !/ · tổng hợp( \d+)?$/.test(s.title)); if (list.length < 2) { say('Dự án cần có từ hai sơ đồ để lập trang tổng hợp', true); return; } if (list.length > 24) say('Đang vẽ ' + list.length + ' sơ đồ…');
  const size = new Map(), join = new Map(); for (const s of list) { let p = null; try { p = (await kindOf(s.kind).pages(clone(s.data), { bare: true, pad: 6, pool: P.sheets, trail: [s.title] }))[0]; } catch (e) { /* shown by the block */ } const k = Math.min(1, 400 / (p?.w || 400), 300 / (p?.h || 260)); size.set(s.id, { w: Math.round(Math.max(240, (p?.w || 400) * k + 16) / 10) * 10, h: Math.round(Math.max(130, (p?.h || 260) * k + 42) / 10) * 10 }); }
  for (const s of list) { const k = kindOf(s.kind), map = k.links ? k.links(s.data) : {}; for (const [id, links] of Object.entries(map)) for (const q of links) { const to = list.find((z) => sameTitle(z.title, q.to)); if (!to || to === s) continue; const key = s.id + '>' + to.id; if (!join.has(key)) join.set(key, { a: s.id, b: to.id, names: [] }); if (k.drawn && s.data.pages?.some((p) => p.shapes.some((z) => z.type === 'embed' && p.id + ':' + z.id === id))) { join.get(key).shown = true; continue; } join.get(key).names.push(shortName(k.parts ? k.parts(s.data).find((z) => z[0] === id)?.[1] : k.nameOf(s.data, 0, id))); } }
  const lines = [...join.values()], pos = Core.layered(list.map((s) => ({ id: s.id, ...size.get(s.id) })), lines.map((l) => [l.a, l.b]), { dir: 'r', gapRank: lines.length ? 150 : 60, gapNode: 50 }), doc = kindOf('free').blank(), page = doc.pages[0], ids = new Map(); let n = 1;
  for (const s of list) { const p = pos.get(s.id), id = 'n' + n++; ids.set(s.id, id); page.shapes.push({ id, ly: doc.layers?.[0]?.id, ...embedShape(s.title, '', size.get(s.id)), x: Math.round(p.x / 10) * 10, y: Math.round(p.y / 10) * 10 }); }
  for (const l of lines) page.edges.push({ id: 'e' + n++, a: { shape: ids.get(l.a) }, b: { shape: ids.get(l.b) }, kind: 'elbow', arrow: 'end', color: '#8e8e93', sw: 1.6, label: l.names.length > 1 ? l.names.length + ' chỗ nối' : Core.cutText(l.names[0] || '', 150, 12), ...(l.shown && !l.names.length ? { dstyle: 'dash' } : {}) });   // dashed: the page shows that diagram in a block
  doc.meta.title = P.name + ' · tổng hợp'; addSheet('free', doc, doc.meta.title); say('Đã lập trang tổng hợp. Mỗi khối hiện đúng nội dung của tab gốc, nhấp đúp để mở.');
}

// ---------- who leads to a tab ----------
function refsTo(title) { let n = 0; for (const s of P.sheets) { const k = kindOf(s.kind); try { for (const l of Object.values(k.links ? k.links(liveData(s)) : {})) n += l.filter((q) => !q.auto && sameTitle(q.to, title)).length; } catch (e) { /* not readable */ } } return n; }
$('bFTab').onclick = insertTabs; $('pOver').onclick = overviewPage;
