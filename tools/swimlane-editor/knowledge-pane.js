/* The knowledge store (core/knowledge.mjs) in the app: rules learnt from books, used to choose a chart and to comment on it.
   The three books are built in; the owner's own books are in knowledge.json beside the template library, which the MCP server writes too
   (Claude reads a new book and hands over rules in its own words: the app itself cannot read a book). In a plain browser the file lives in IndexedDB.
     openKnowledge()   the store          openChartAsk()   a question and a table → the chart
     kbAdvice(el, shape, types, change)   comments under the data editor     kbSaid(text), kbAbout(type)   for the chart gallery */
let kbOwn = Core.kbEmpty(), kbBroken = false;
async function kbPull() {
  let text = ''; try { const n = libNative(); text = (n ? await n.postMessage({ op: 'read', file: 'knowledge' }) : await kv.get('knowledge')) || ''; } catch (e) { kbBroken = true; return kbOwn; }
  kbBroken = false; if (text) try { JSON.parse(text); } catch (e) { kbBroken = true; } kbOwn = Core.kbRead(text || '{}'); return kbOwn;
}
async function kbChange(fn) {   // always on the file as it is now: Claude may have added a book meanwhile
  await kbPull(); if (kbBroken) throw new Error('tệp kho tri thức bị hỏng, chưa ghi gì để giữ nguyên nội dung cũ'); const r = fn(kbOwn), text = JSON.stringify(kbOwn, null, 1), n = libNative();
  if (n) await n.postMessage({ op: 'write', file: 'knowledge', text }); else await kv.set('knowledge', text); return r;
}
const kbTry = async (fn) => { try { return { r: await kbChange(fn) }; } catch (e) { await kbPull(); say('Chưa lưu được: ' + (e?.message || e), true); return null; } };

// ---------- where charts are chosen ----------
const kbSaid = (t) => (Core.kbActive(kbOwn).some((r) => r.prefer && Core.kbHit(r, t)) ? Core.suggestCharts(t, null, kbOwn).map((x) => x.id) : []);
const kbAbout = (id) => { const u = Core.CHART_USE[id]; return (u ? `<p class="kbw"><b>Dùng khi:</b> ${esc(u.use)}</p><p class="kbw"><b>Không nên:</b> ${esc(u.not)}</p>` : '') + Core.chartWisdom(id, kbOwn, 3).map((w) => `<p class="kbw">${esc(w.text)} <small>${esc(w.from)}</small></p>`).join(''); };
function kbAdvice(el, s, types, change) {
  const list = Core.checkChart(s, kbOwn), u = Core.CHART_USE[s.chart], rules = Core.kbAll(kbOwn), open = el.querySelector('details')?.open;
  const to = (w) => (rules.find((r) => r.id === w.rule)?.avoid?.instead || []).filter((t) => types.includes(t) && t !== s.chart).map((t) => `<button type="button" data-to="${t}">Đổi sang ${esc(Core.CHART[t].name.toLowerCase())}</button>`).join('');
  el.innerHTML = `<b class="dh">Nhận xét theo kho tri thức</b>${list.length ? list.map((w) => `<p class="l${w.level}">${esc(w.text)}${w.from ? ` <small>${esc(w.from)}</small>` : ''}${to(w)}</p>`).join('') : '<p>Không có điểm nào cần sửa.</p>'}<details${open ? ' open' : ''}><summary>Cách dùng và cách đọc loại này</summary>${u ? `<p>${esc(u.use)}</p><p>Không nên: ${esc(u.not)}</p><p>Cách đọc: ${esc(u.read)}</p>` : ''}${Core.chartWisdom(s.chart, kbOwn).map((w) => `<p>${esc(w.text)} <small>${esc(w.from)}</small></p>`).join('')}</details>`;
  el.querySelectorAll('[data-to]').forEach((b) => { b.onclick = () => change(b.dataset.to); });
}
async function openChartAsk() {
  await kbPull(); let rows = [['', ''], ['', ''], ['', ''], ['', ''], ['', '']], wait = 0;
  const box = openDialog('Biểu đồ theo câu hỏi', `<div class="kba"><div class="kbq"><label for="kbGoal">Bạn muốn trả lời câu hỏi gì?</label><textarea class="kbg" id="kbGoal" placeholder="Ví dụ: Khách hàng nào nợ quá hạn nhiều nhất?"></textarea><label>Bảng số, dòng đầu là tiêu đề. Dán được từ Excel, có thể bỏ trống để nhập sau.</label><div class="kbd"></div></div><div class="kbc" aria-live="polite"></div></div>`, 1080), q = (c) => box.querySelector(c);
  const full = () => rows.filter((r) => r.some((v) => String(v).trim())), draw = () => {
    const goal = q('#kbGoal').value.trim(), data = full(), out = q('.kbc'); if (!goal && data.length < 2) { out.innerHTML = '<p class="svnote">Nhập câu hỏi hoặc dán bảng số, ứng dụng sẽ đề xuất loại biểu đồ và nói rõ dựa trên nguyên tắc nào.</p>'; return; }
    const list = Core.suggestCharts(goal, data.length > 1 ? data : null, kbOwn);
    out.innerHTML = list.map((x, i) => { const s = kbShape(x.id, data, goal); let pic = ''; try { pic = `<svg viewBox="-6 -6 ${s.w + 12} ${s.h + 12}" preserveAspectRatio="xMidYMid meet">${Core.innerOf(s)}</svg>`; } catch (e) { /* the table does not fit this chart yet */ } return `<div class="kbo"><div class="pic">${pic}</div><div><h3>${i ? '' : 'Nên dùng: '}${esc(Core.CHART[x.id].name)}</h3><p>${esc(x.why.replace(/^./, (c) => c.toUpperCase()))}${x.from ? ` <small>${esc(x.from)}</small>` : ''}</p><button type="button" data-id="${x.id}"${i ? '' : ' class="primary"'}>Vẽ loại này</button></div></div>`; }).join('');
    out.querySelectorAll('[data-id]').forEach((b) => { b.onclick = async () => { grid.commit(); const s = kbShape(b.dataset.id, full(), goal); box.close(); if (tab !== 'free' || mode !== 'edit' || !P) await galCreate('blank:free', P ? 'tab' : 'project'); if (tab !== 'free') return; const [x, y] = freeSpotAt(s.w, s.h); openDataEditor(addObject(s, x, y)); }; });
  }, soon = () => { clearTimeout(wait); wait = setTimeout(draw, 150); };
  const grid = dataGrid(q('.kbd'), { cols: null, rows: () => rows, set: (l) => { rows = l.map((r) => r.v); soon(); } }); q('#kbGoal').oninput = soon; box.onclosed = () => clearTimeout(wait); draw(); setTimeout(() => q('#kbGoal').focus(), 0);
}
function kbShape(id, data, goal) {   // the chart with the person's table where there is one, otherwise with the sample
  const s = clone(Gal.galleryShape('chart:' + id)); if (goal) s.text = goal.replace(/\s+/g, ' ').replace(/[?.\s]+$/, ''); if (data.length > 1) s.data = { rows: clone(Core.CHART[id].cols ? data.slice(1) : data) }; return s;
}

// ---------- the store itself ----------
async function openKnowledge() {
  await kbPull(); let book = ''; const types = Object.values(Core.CHART).map((k) => [k.id, k.name]).sort((a, b) => a[1].localeCompare(b[1], 'vi'));
  const box = openDialog('Kho tri thức', `<p class="svnote" style="margin:0 0 12px">Nguyên tắc chọn và trình bày biểu đồ, rút từ sách và viết lại ngắn gọn. Ứng dụng và Claude dùng kho này để đề xuất loại biểu đồ và nhận xét biểu đồ đã vẽ. Bỏ dấu chọn để ngừng dùng một quyển hoặc một quy tắc.</p>
    <div class="kb"><div class="kbb"></div><div class="kbm"><div class="kbs"><input id="kbFind" placeholder="Tìm: xu hướng, màu, tiêu đề…" aria-label="Tìm quy tắc"><select id="kbTopic" aria-label="Chủ đề">${optList([['', 'Mọi chủ đề'], ...Object.entries(Core.KB_TOPICS)], '')}</select><select id="kbType" aria-label="Loại biểu đồ">${optList([['', 'Mọi loại biểu đồ'], ...types], '')}</select></div><div class="kbl"></div></div></div>
    <div class="xfoot"><button type="button" data-a="exp">Xuất kho riêng</button><button type="button" data-a="imp">Nhập từ tệp…</button><button type="button" data-a="ask">Biểu đồ theo câu hỏi…</button><button type="button" data-a="rule">Thêm quy tắc…</button><button type="button" data-a="book" class="primary">Thêm sách…</button></div>`, 1080), q = (c) => box.querySelector(c), on = (a, f) => { q(`[data-a=${a}]`).onclick = f; };
  const flip = async (id, yes) => { await kbTry((own) => Core.kbSwitch(own, id, yes)); draw(); }, drop = async (id, what) => { if (!await askYes('Xóa khỏi kho', 'Xóa ' + what + '?', 'Xóa', true)) return; if (await kbTry((own) => Core.kbForget(own, id))) { if (book === id) book = ''; draw(); } };
  function draw() {
    const all = Core.kbAll(kbOwn), books = Core.kbBooks(kbOwn), mine = (id) => kbOwn.books.some((b) => b.id === id), off = (id) => Core.kbOff(kbOwn, id);
    q('.kbb').innerHTML = `<div class="kbk${book ? '' : ' on'}" data-b=""><span></span><div><b>Tất cả</b><small>${Core.kbActive(kbOwn).length} quy tắc đang dùng</small></div></div>` + books.map((b) => `<div class="kbk${book === b.id ? ' on' : ''}" data-b="${esc(b.id)}"><input type="checkbox" data-s="${esc(b.id)}"${off(b.id) ? '' : ' checked'} aria-label="Dùng ${esc(b.title)}"><div><b>${esc(b.title)}</b><small>${[b.author, all.filter((r) => r.book === b.id).length + ' quy tắc', mine(b.id) ? 'đã thêm' + (b.added ? ' ' + b.added : '') : 'có sẵn'].filter(Boolean).map(esc).join(' · ')}</small></div>${mine(b.id) ? `<button type="button" class="ibtn" data-d="${esc(b.id)}" title="Xóa sách này khỏi kho" aria-label="Xóa">✕</button>` : ''}</div>`).join('');
    const list = Core.kbFind(kbOwn, { query: q('#kbFind').value, topic: q('#kbTopic').value, chart: q('#kbType').value, book });
    q('.kbl').innerHTML = (kbBroken ? '<p class="svnote">Tệp kho riêng bị hỏng nên chỉ hiện phần có sẵn. Ứng dụng không ghi đè tệp này.</p>' : '') + (list.map((r) => `<div class="kbr${off(r.id) || off(r.book) ? ' off' : ''}"><input type="checkbox" data-s="${esc(r.id)}"${off(r.id) ? '' : ' checked'}${off(r.book) ? ' disabled' : ''} aria-label="Dùng quy tắc này"><div>${esc(r.text)}<br><span class="kbt">${esc(Core.KB_TOPICS[r.topic])}</span>${Core.kbHow(r).map((h) => `<span class="kbt hot">Dùng để ${h}</span>`).join('')}<small>${esc(Core.kbFrom(kbOwn, r))}</small></div>${mine(r.book) ? `<button type="button" class="ibtn" data-d="${esc(r.id)}" title="Xóa quy tắc này" aria-label="Xóa">✕</button>` : '<span></span>'}</div>`).join('') || '<p class="svnote">Không có quy tắc nào khớp.</p>');
    box.querySelectorAll('[data-b]').forEach((el) => { el.onclick = (ev) => { if (ev.target.closest('input,button')) return; book = el.dataset.b; draw(); }; }); box.querySelectorAll('[data-s]').forEach((el) => { el.onchange = () => flip(el.dataset.s, el.checked); });
    box.querySelectorAll('[data-d]').forEach((el) => { el.onclick = () => { const b = kbOwn.books.find((x) => x.id === el.dataset.d); drop(el.dataset.d, b ? `sách "${b.title}" và mọi quy tắc của sách` : 'quy tắc này'); }; });
  }
  const back = async () => { await kbPull(); draw(); }; window.addEventListener('focus', back); box.onclosed = () => window.removeEventListener('focus', back);   // Claude may just have added a book
  q('#kbFind').oninput = q('#kbTopic').onchange = q('#kbType').onchange = draw; on('ask', () => { box.close(); openChartAsk(); }); on('book', kbBookHelp); on('rule', () => kbRuleForm(draw));
  on('exp', () => { if (!kbOwn.rules.length) { say('Kho riêng chưa có quy tắc nào. Phần có sẵn đi kèm ứng dụng nên không cần xuất.', true); return; } save('kho-tri-thuc.spckb.json', JSON.stringify(kbOwn, null, 1), 'application/json'); });
  on('imp', () => pickFile('.json', async (f) => { let inc; try { const j = JSON.parse(await f.text()); if (!Array.isArray(j?.rules)) throw new Error('không phải tệp kho tri thức'); inc = Core.kbRead(j); if (!inc.rules.length) throw new Error('tệp không có quy tắc nào dùng được'); } catch (e) { say('Không nhập được: ' + e.message, true); return; }
    const done = await kbTry((own) => inc.books.map((b) => [b, inc.rules.filter((r) => r.book === b.id)]).filter(([, l]) => l.length).reduce((n, [b, l]) => n + Core.kbLearn(own, b, l).added.length, 0)); if (done) { say('Đã nhập ' + done.r + ' quy tắc mới.'); draw(); } }));
  draw(); return box;
}
function kbBookHelp() {
  const text = 'Dùng MCP spc-flowchart, học quyển sách này vào kho tri thức của SPC Flowchart: [đường dẫn tệp PDF hoặc Word]. Đọc hết sách, rút quy tắc chọn và trình bày biểu đồ, viết bằng lời của mình, ghi chương. Chạy spc_knowledge_add với preview=true cho tôi xem danh sách, chỗ trùng và chỗ trái với sách cũ; tôi đồng ý mới ghi.';
  const box = openDialog('Thêm sách vào kho tri thức', `<p>Ứng dụng không tự đọc hiểu được sách. Claude đọc sách, rút thành quy tắc rồi ghi vào kho; ứng dụng dùng ngay sau đó.</p><ol style="line-height:1.6;padding-left:20px"><li>Mở Claude Code trên máy này, nơi đã gắn MCP <b>spc-flowchart</b>.</li><li>Dán yêu cầu dưới đây, thay đường dẫn bằng tệp sách của bạn. Tệp quét ảnh cần nhận dạng chữ trước.</li><li>Xem danh sách quy tắc Claude đưa ra, đồng ý thì Claude ghi vào kho.</li><li>Quay lại đây, sách mới hiện trong danh sách.</li></ol><textarea readonly style="width:100%;height:112px">${esc(text)}</textarea><p class="svnote">Kho chỉ lưu quy tắc viết lại, không lưu nội dung sách.</p><div class="xfoot"><button type="button" class="primary" data-a="copy">Chép yêu cầu</button></div>`, 620);
  box.querySelector('[data-a=copy]').onclick = async () => { say(await copyText(text) ? 'Đã chép. Dán vào Claude Code.' : 'Không chép được, hãy chọn chữ rồi chép.'); };
}
function kbRuleForm(done) {
  const types = Object.values(Core.CHART).map((k) => [k.id, k.name]).sort((a, b) => a[1].localeCompare(b[1], 'vi')), NEW = '+';
  const box = openDialog('Thêm quy tắc', `<div class="kbf"><label for="krBook">Sách</label><select id="krBook">${optList([...kbOwn.books.map((b) => [b.id, b.title]), [NEW, 'Sách hoặc nguồn mới…']], kbOwn.books[0]?.id || NEW)}</select><label for="krTitle" class="kn">Tên nguồn mới</label><input id="krTitle" class="kn" placeholder="Ví dụ: Quy định nội bộ về báo cáo"><label for="krRef">Chương, trang</label><input id="krRef"><label for="krTopic">Chủ đề</label><select id="krTopic">${optList(Object.entries(Core.KB_TOPICS), 'chon')}</select><label for="krText">Quy tắc</label><textarea id="krText" maxlength="400" placeholder="Viết ngắn gọn bằng lời của bạn"></textarea>
    <label for="krHow">Ứng dụng dùng để</label><select id="krHow">${optList([['', 'Chỉ tra cứu'], ['prefer', 'Đề xuất khi câu hỏi có từ khóa'], ['avoid', 'Nhắc tránh một loại biểu đồ'], ['limit', 'Nhắc khi quá nhiều chuỗi hoặc dòng']], '')}</select>
    <label for="krWhen" class="kh prefer">Từ khóa, cách nhau dấu phẩy</label><input id="krWhen" class="kh prefer" placeholder="cơ cấu, tỷ trọng"><label for="krType" class="kh prefer avoid limit">Loại biểu đồ</label><select id="krType" class="kh prefer avoid limit">${optList(types, 'bar')}</select><label for="krInst" class="kh avoid">Nên thay bằng</label><select id="krInst" class="kh avoid">${optList([['', 'Không nêu'], ...types], '')}</select><label for="krWhat" class="kh limit">Đếm</label><select id="krWhat" class="kh limit">${optList([['series', 'Số chuỗi'], ['rows', 'Số dòng']], 'series')}</select><label for="krMax" class="kh limit">Tối đa</label><input id="krMax" class="kh limit" type="number" min="1" value="4"></div><div class="xfoot"><button type="button" class="primary" data-a="ok">Thêm vào kho</button></div>`, 620), v = (id) => box.querySelector('#' + id).value.trim();
  const show = () => { box.querySelectorAll('.kn').forEach((e) => { e.style.display = v('krBook') === NEW ? '' : 'none'; }); box.querySelectorAll('.kh').forEach((e) => { e.style.display = v('krHow') && e.classList.contains(v('krHow')) ? '' : 'none'; }); }; box.querySelector('#krBook').onchange = box.querySelector('#krHow').onchange = show; show();
  box.querySelector('[data-a=ok]').onclick = async () => {
    const how = v('krHow'), t = v('krType'), r = { text: v('krText'), ref: v('krRef') || undefined, topic: v('krTopic'), ...(how === 'prefer' ? { prefer: { when: v('krWhen').split(',').map((x) => x.trim()).filter(Boolean), charts: [t] } } : how === 'avoid' ? { avoid: { charts: [t], instead: v('krInst') ? [v('krInst')] : [] } } : how === 'limit' ? { limit: { charts: [t], what: v('krWhat'), max: +v('krMax') } } : {}) };
    const b = v('krBook') === NEW ? { title: v('krTitle') } : kbOwn.books.find((x) => x.id === v('krBook')), got = await kbTry((own) => Core.kbLearn(own, b, [r])); if (!got) return; const { twice, clash } = got.r; box.close(); done();
    say(twice.length ? 'Quy tắc này đã có trong kho.' : clash.length ? 'Đã thêm. Quy tắc này trái với: ' + clash[0].old.text + ' Hãy bỏ chọn bên không dùng.' : 'Đã thêm quy tắc vào kho.', !!twice.length);
  };
}
$('pKb').onclick = () => openKnowledge(); kbPull();
