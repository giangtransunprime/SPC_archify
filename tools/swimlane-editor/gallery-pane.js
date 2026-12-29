/* "Tạo sơ đồ mới": the catalogue of diagrams (core/gallery.mjs) as a dialog.
   openGallery('tab' | 'project')  a new tab of the open project, or a new project
   galleryFor(title, button, run)  a diagram for a place in the open project: run({kind, data, title})
   pickObject('smart' | 'chart')   a diagram built from data, put on the open drawing page
   quickHtml(), wireQuick(root)    the first row of Trang chủ */
const Gal = ArchifyBrowser.gallery, GALR = 'spcflowchart.galrecent';
const BLANKS = [['flow', 'Lưu đồ làn dọc', 'Các bộ phận xếp thành cột, công việc đi từ trên xuống, có cột mô tả, thời gian, biểu mẫu.', 'swimlane quy trinh'], ['free', 'Trang vẽ tự do', 'Kéo thả hình, đường nối, biểu đồ, ảnh. Dùng cho mọi loại sơ đồ khác.', 'canvas ve tu do draw'], ['erd', 'Bảng CSDL', 'Các bảng dữ liệu, cột, khóa và quan hệ.', 'erd database'],
  ...ArchifyBrowser.diagramTypes.map((t) => { const m = kindInfo({ kind: 'dia', data: { diagram_type: t } }); return ['dia/' + t, m.label, m.about || '', t]; })];
const blankEntry = ([k, name, about, keys]) => ({ id: 'blank:' + k, name, about, find: ' ' + plainText([name, about, keys, 'trang trong moi'].join(' ')) });
const BLANK_LIST = BLANKS.map(blankEntry), galEntry = (id) => BLANK_LIST.find((g) => g.id === id) || Gal.galleryEntry(id);
function galDoc(id) {   // {kind, data, title} of an entry, blank ones too
  if (!id.startsWith('blank:')) return Gal.galleryDoc(id); const [kind, variant] = id.slice(6).split('/'), data = kindOf(kind).blank(variant); return { kind, data, title: titleFromData(kind, data) };
}
const galIcon = (id) => { const [kind, v] = id.slice(6).split('/'); return kindMark({ kind, data: { diagram_type: v } }); };
function galFill(el, id) { try { fillPic(el, galDoc(id), id.startsWith('blank:') ? galIcon(id) : undefined); } catch (e) { el.textContent = '?'; } }   // the picture of an entry; an empty page shows its icon
const galCard = (g, on, pic) => `<button type="button" class="gcard${on ? ' on' : ''}" data-id="${esc(g.id)}"><span class="gth" data-pic="${esc(pic || g.id)}"></span><b>${esc(g.name)}</b></button>`;
const galUsed = () => stored(GALR, []).filter((id) => typeof id === 'string' && galEntry(id)), galRemember = (id) => keepIt(GALR, [id, ...galUsed().filter((x) => x !== id)].slice(0, 6));

/* The dialog itself. o: {title, blanks, groups: [[key, label]], items: [{id, name, about, fam}], search(text), actions: [[label, run(id)]]}; the first action is the main one */
function galDialog(o) {
  const box = openDialog(o.title, `<div class="gal"><nav class="galn" aria-label="Nhóm biểu đồ"></nav><div class="galm"><div class="gals"><input placeholder="${esc(o.hint)}" aria-label="Tìm loại biểu đồ" autocomplete="off" spellcheck="false"></div><div class="galc" tabindex="-1"></div></div><div class="galp" aria-live="polite"></div></div>`, 1180), q = (s) => box.querySelector(s), input = q('input'), cards = q('.galc'); let fam = '', cur = '', io = null;
  const run = (i, id) => { const g = galEntry(id); if (!g) return; galRemember(id); box.close(); o.actions[i][1](id); };
  function pick(id, focus) {
    cur = id; cards.querySelectorAll('.gcard').forEach((c) => c.classList.toggle('on', c.dataset.id === id)); const g = galEntry(id), pane = q('.galp'); if (!g) { pane.innerHTML = '<p class="gk">Chọn một loại ở giữa để xem trước. Nhấp đúp để tạo ngay.</p>'; return; }
    const by = id.split(':')[0], kind = by === 'blank' ? '' : by === 'smart' ? 'Dựng từ dữ liệu: sửa bảng hoặc danh sách, hình tự vẽ lại' : by === 'chart' ? 'Biểu đồ từ bảng số liệu, dán được từ Excel' : 'Mở ở tab ' + kindInfo(galDoc(id)).label;
    pane.innerHTML = `<div class="gth"></div><h3>${esc(g.name)}</h3><p>${esc(g.about || '')}</p>${kind ? `<p class="gk">${esc(kind)}</p>` : ''}${by === 'chart' ? kbAbout(id.slice(6).split('/')[0]) : ''}<div class="row">${o.actions.map((a, i) => `<button type="button" data-a="${i}"${i ? '' : ' class="primary"'}>${esc(a[0])}</button>`).join('')}</div>`; galFill(pane.firstElementChild, id); pane.querySelectorAll('[data-a]').forEach((b) => { b.onclick = () => run(+b.dataset.a, cur); });
    if (focus) cards.querySelector(`.gcard[data-id="${CSS.escape(id)}"]`)?.focus();
  }
  function list() {
    const text = input.value.trim(), sect = (t, all) => (all.length ? `<div class="galh">${esc(t)}</div>` + all.map((g) => galCard(g, g.id === cur)).join('') : ''); let html = '', first = '';
    if (text) { const all = o.search(text, o.blanks ? BLANK_LIST : []); html = all.map((g) => galCard(g, g.id === cur)).join('') || '<div class="galnone">Không có loại nào khớp. Thử từ ngắn hơn, hoặc dùng Trang vẽ tự do.</div>'; first = all[0]?.id || ''; if (!all.some((g) => g.id === cur)) cur = first; }
    else if (fam) html = o.items.filter((g) => g.fam === fam).map((g) => galCard(g, g.id === cur)).join('');
    else { const used = galUsed().map(galEntry).filter((g) => o.blanks || o.items.includes(g)); html = sect('Vừa dùng', used) + (o.blanks ? sect('Trang trống', BLANK_LIST) : '') + o.groups.map(([k, t]) => sect(t, o.items.filter((g) => g.fam === k))).join(''); }
    if (io) io.disconnect(); cards.innerHTML = html; cards.scrollTop = 0; io = lazyPics(cards, cards, galFill); pick(cur);
    q('.galn').innerHTML = `<button type="button" data-k=""${!fam && !text ? ' class="on"' : ''}>Tất cả<small>${o.items.length}</small></button><hr>` + o.groups.map(([k, t]) => `<button type="button" data-k="${k}"${fam === k && !text ? ' class="on"' : ''}>${esc(t)}<small>${o.items.filter((g) => g.fam === k).length}</small></button>`).join('') + (o.more ? '<hr>' + o.more.map((m, i) => `<button type="button" data-m="${i}">${esc(m[0])}</button>`).join('') : '');
    q('.galn').querySelectorAll('[data-k]').forEach((b) => { b.onclick = () => { fam = b.dataset.k; input.value = ''; list(); }; }); q('.galn').querySelectorAll('[data-m]').forEach((b) => { b.onclick = () => { box.close(); o.more[+b.dataset.m][1](); }; });
  }
  cards.addEventListener('click', (ev) => { const c = ev.target.closest('.gcard'); if (c) pick(c.dataset.id); }); cards.addEventListener('dblclick', (ev) => { const c = ev.target.closest('.gcard'); if (c) run(0, c.dataset.id); });
  cards.addEventListener('keydown', (ev) => {
    const all = [...cards.querySelectorAll('.gcard')], i = all.indexOf(document.activeElement); if (i < 0) return; if (ev.key === 'Enter') { ev.preventDefault(); run(0, all[i].dataset.id); return; }
    const at = all[i].getBoundingClientRect(), row = (d) => { const next = (d > 0 ? all.slice(i + 1) : all.slice(0, i).reverse()).filter((c) => Math.abs(c.getBoundingClientRect().left - at.left) < 8)[0]; return next || (d < 0 ? null : all[all.length - 1]); }, to = ev.key === 'ArrowRight' ? all[i + 1] : ev.key === 'ArrowLeft' ? all[i - 1] : ev.key === 'ArrowDown' ? row(1) : ev.key === 'ArrowUp' ? row(-1) : undefined;
    if (to === undefined) return; ev.preventDefault(); if (to) pick(to.dataset.id, true); else if (ev.key === 'ArrowUp') input.focus();
  });
  input.oninput = list; input.addEventListener('keydown', (ev) => { if (ev.isComposing) return; if (ev.key === 'ArrowDown') { ev.preventDefault(); const c = cards.querySelector('.gcard.on') || cards.querySelector('.gcard'); if (c) pick(c.dataset.id, true); } else if (ev.key === 'Enter' && cur) { ev.preventDefault(); run(0, cur); } });
  box.onclosed = () => { if (io) io.disconnect(); }; list(); if (!coarse.matches) input.focus(); return box;
}

async function galCreate(id, where) {
  let g; try { g = galDoc(id); } catch (e) { say(e.message, true); return; } hideStart(); setPhoneEdit(true);
  if (where === 'tab' && P) { addSheet(g.kind, g.data, g.title); say('Đã thêm tab "' + P.sheets[P.active].title + '". Nội dung là ví dụ, sửa trực tiếp trên hình.'); } else { await beginProject(makeProject(g.title, [makeSheet(g.kind, g.data, g.title)]), true); say('Đã tạo dự án "' + P.name + '"' + (id.startsWith('blank:') ? '' : '. Nội dung là ví dụ, sửa trực tiếp trên hình.')); }
}
function galInsert(id) {   // onto the open drawing page: loose shapes where that is possible, otherwise a new tab shown in a block
  if (tab !== 'free') return; if (/^(smart|chart):/.test(id)) { const s = Gal.galleryShape(id), [x, y] = freeSpotAt(s.w, s.h), made = addObject(s, x, y); openDataEditor(made); return; }
  const g = galDoc(id); if (g.kind === 'free') { const p = g.data.pages[0]; fPasteN = 0; freePaste(viewCenter(), { shapes: p.shapes, edges: p.edges }); freeFit(); } else embedDoc(g);
}
const galAll = () => ({ hint: 'Tìm trong ' + Gal.GALLERY.length + ' loại: mua hàng, chữ T, gantt, bpmn, sơ đồ tổ chức…', blanks: true, groups: Object.entries(Gal.GALLERY_FAMS), items: Gal.GALLERY, search: Gal.gallerySearch });
const galleryFor = (title, yes, run) => galDialog({ ...galAll(), title, actions: [[yes, (id) => { let g; try { g = galDoc(id); } catch (e) { say(e.message, true); return; } run(g); }]] });
function openGallery(where) {
  const tabs = where === 'tab' && P, page = tabs && tab === 'free' && mode === 'edit';
  return galDialog({ ...galAll(), title: tabs ? 'Thêm tab vào dự án' : 'Tạo sơ đồ mới',
    actions: tabs ? [['Thêm thành tab mới', (id) => galCreate(id, 'tab')], ...(page ? [['Chèn vào trang đang mở', galInsert]] : []), ['Tạo dự án mới', (id) => galCreate(id, 'project')]] : [['Tạo', (id) => galCreate(id, 'project')]],
    more: [['Từ kho mẫu…', openLibrary], ['Từ mã Mermaid…', () => openMermaid()], ['Mở tệp…', spcOpenFiles]] });
}
function pickObject(kind) {
  const cats = kind === 'smart' ? Core.SMART_CATS : Core.CHART_CATS, cat = (id) => (kind === 'smart' ? Core.SMART : Core.CHART)[id.split(/[:/]/)[1]].cat, items = Gal.GALLERY.filter((g) => g.id.startsWith(kind + ':')).map((g) => ({ ...g, fam: cat(g.id) }));
  return galDialog({ title: kind === 'smart' ? 'Chèn sơ đồ dựng từ dữ liệu' : 'Chèn biểu đồ số liệu', hint: kind === 'smart' ? 'Tìm: sơ đồ tư duy, SWOT, RACI, Gantt, chữ T…' : 'Tìm: cột, đường, tròn, thác nước, Pareto…', groups: Object.entries(cats), items, more: kind === 'chart' ? [['Chọn theo câu hỏi…', () => openChartAsk()], ['Kho tri thức…', () => openKnowledge()]] : null, search: (t) => { const hit = new Set(Gal.gallerySearch(t).map((g) => g.id)), said = kind === 'chart' ? kbSaid(t) : [], first = said.map((c) => items.find((g) => g.id.split(/[:/]/)[1] === c)).filter(Boolean); return [...first, ...items.filter((g) => hit.has(g.id) && !first.includes(g))]; }, actions: [['Chèn và nhập dữ liệu', galInsert]] });
}

const QUICK = [['blank:flow', 'flow:duyet-chi'], ['blank:free', 'free:luu-do'], ['blank:erd', 'erd:ban-hang'], ['smart:orgtree'], ['smart:mindmap'], ['smart:gantt'], ['smart:taccounts']];   // [what it creates, whose picture it shows]
const quickHtml = () => `<div class="quick"><div class="galh">Bắt đầu nhanh</div>${QUICK.map(([id, pic]) => [galEntry(id), pic]).filter(([g]) => g).map(([g, pic]) => galCard(g, false, pic)).join('')}<button type="button" class="gcard more"><span class="gth">⋯</span><b>Tất cả ${Gal.GALLERY.length} loại biểu đồ</b></button><div class="galh">Dự án</div></div>`;
function wireQuick(root) {
  const box = root.querySelector('.quick'); if (box) box.querySelectorAll('.gcard').forEach((c) => { c.onclick = () => (c.dataset.id ? galCreate(c.dataset.id, 'project') : openGallery('project')); });
}
