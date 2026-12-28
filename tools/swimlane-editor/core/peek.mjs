// The windows that show a linked diagram on top of the page, and the round marks on the objects that lead to one.
// The editor calls peekKit() directly; exported pages carry the same function as text (peekKit.toString()), so it must
// not use anything declared outside itself.

/* host: find(title) -> {title, label, color, icon} or null    icon: inner svg of a 16 x 16 drawing
         pages(title) -> Promise of [{name, w, h, vb, font, inner}]    objects carry data-n (their id), data-tab-link (JSON list of {to, how, at} or {url, text}) and data-lkb where a mark belongs
         go(title, at), say(text), area() -> {left, top, width, height}, url(address) to open something outside the project (optional)
         key(title) -> text that changes with the content (optional), closed() after the last window went (optional)
         quiet: true where a link to a diagram that is not there is left out (exported pages) */
export function peekKit(host) {
  const NS = 'http://www.w3.org/2000/svg', wins = [], esc = (t) => String(t ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])), lim = (v, a, b) => Math.max(a, Math.min(b, v)), same = (a, b) => String(a ?? '').trim().toLowerCase() === String(b ?? '').trim().toLowerCase();
  const pic = (inner, color, size) => `<svg viewBox="0 0 16 16" width="${size}" height="${size}" fill="none" stroke="${color}" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" color="${color}" aria-hidden="true">${inner}</svg>`;
  const ICON = { back: '<path d="M10 3L5 8l5 5"/>', fit: '<path d="M2.500 6V2.500H6M10 2.500h3.500V6M13.500 10v3.500H10M6 13.500H2.500V10"/>', max: '<rect x="2.500" y="3.500" width="11" height="9" rx="1.500"/>', pin: '<path d="M5.500 2h5M6.500 2v4.200L4.300 9h7.400L9.500 6.200V2M8 9v5"/>', x: '<path d="M4 4l8 8M12 4l-8 8"/>', web: '<path d="M6.700 9.300a2.700 2.700 0 0 0 3.800 0l2.300-2.300a2.700 2.700 0 0 0-3.800-3.800l-.9.9M9.300 6.700a2.700 2.700 0 0 0-3.800 0L3.200 9A2.700 2.700 0 0 0 7 12.800l.9-.9"/>', file: '<path d="M4 1.800h5l3.200 3.200v9.200H4zM9 1.800V5h3.200"/>', mail: '<rect x="2" y="3.500" width="12" height="9" rx="1.200"/><path d="M2.500 4.500L8 9l5.500-4.500"/>' };
  function urlName(u) {   // a short name for an address
    let t = String(u || ''); try { const a = new URL(t), last = decodeURIComponent(a.pathname.split('/').filter(Boolean).pop() || ''); t = a.protocol === 'file:' ? last || a.pathname : /^https?:$/.test(a.protocol) ? a.host.replace(/^www\./, '') + (last ? '/' + (last.length > 28 ? last.slice(0, 27) + '…' : last) : '') : decodeURIComponent(a.pathname); } catch (e) { /* shown as it is */ } return t;
  }
  const face = (q) => (q.url ? { title: q.text || urlName(q.url), label: /^file:/i.test(q.url) ? 'Tệp' : /^mailto:/i.test(q.url) ? 'Thư điện tử' : 'Trang web', color: '#475569', icon: /^file:/i.test(q.url) ? ICON.file : /^mailto:/i.test(q.url) ? ICON.mail : ICON.web } : host.find(q.to));
  const leave = (u) => { if (!/^(https?|mailto|tel|file):/i.test(u)) return; if (host.url) host.url(u); else window.open(u, '_blank', 'noopener'); };
  let wrap = null, top = 1, size = null, menuEl = null;

  // ---------- the round marks ----------
  function badge(x, y, q, attrs) {   // svg text; q: {color, icon, n, lost, tip}
    const c = q.lost || !q.color ? '#98a2b3' : q.color, word = (t, fs) => `<text y="${fs / 3}" text-anchor="middle" font-family="-apple-system,'Segoe UI',Arial,sans-serif" font-size="${fs}" font-weight="700" fill="#fff" stroke="none">${t}</text>`;
    return `<g class="pkbadge" transform="translate(${+x.toFixed(1)} ${+y.toFixed(1)})"${attrs || ''}>${q.tip ? `<title>${esc(q.tip)}</title>` : ''}<circle r="10" fill="${c}" stroke="#fff" stroke-width="2"/>${q.n > 1 ? word(q.n, 12) : q.lost || !q.icon ? word('?', 13) : `<g transform="translate(-6.500 -6.500) scale(.8125)" fill="none" stroke="#fff" stroke-width="1.900" stroke-linecap="round" stroke-linejoin="round" color="#fff">${q.icon}</g>`}</g>`;
  }
  const spot = (b, slim) => (slim ? [b.x + b.width * .75 + 6, b.y + b.height * .25 - 6] : [b.x + b.width - Math.min(16, b.width / 4), b.y]);   // on the top border, clear of the corner; on the upper right side of a lozenge
  function lead(list) {   // what the mark of these links shows
    const i = list[0] && face(list[0]), lost = list.every((q) => !face(q));
    return { n: list.length, lost, color: i?.color, icon: i?.icon, tip: list.map((q) => { const f = face(q); return q.url ? 'Mở ' + f.title : f ? (q.how === 'tab' ? 'Sang tab "' : 'Mở "') + f.title + '"' : 'Không còn sơ đồ "' + q.to + '"'; }).join('\n') };
  }
  const read = (g) => { try { const l = JSON.parse(g.getAttribute('data-tab-link')); return Array.isArray(l) ? l.filter((q) => q && (q.url || (q.to && (!host.quiet || host.find(q.to))))) : []; } catch (e) { return []; } };
  function badges(root) {   // marks on every [data-lkb] below root; may be called again when more of the page has become visible
    for (const g of root.querySelectorAll('[data-lkb]')) {
      if (g.querySelector(':scope > .pkbadge')) continue; const list = read(g); if (!list.length) continue; let b = null; try { b = g.getBBox(); } catch (e) { b = null; } if (!b || !b.width) continue;
      const [x, y] = spot(b, g.getAttribute('data-lkb') === 'd'), m = g.ownerDocument.createElementNS(NS, 'g'); m.innerHTML = badge(x, y, lead(list)); g.appendChild(m.firstChild);
    }
  }

  // ---------- following a link ----------
  /* o: {tab: go straight to the tab, x, y: where a list may open, near: box of the object, win: the window the click came from} */
  function follow(list, o) {
    o = o || {}; const go = (q) => { if (q.url) leave(q.url); else if (o.tab || q.how === 'tab') host.go(q.to, q.at || []); else if (o.win) into(o.win, q.to, q.at || []); else open(q.to, q.at || [], o.near); };
    if (list.length > 1) menu(o.x, o.y, list, go); else if (list.length) go(list[0]);
  }
  function closeMenu() { if (!menuEl) return false; menuEl.remove(); menuEl = null; return true; }
  function menu(x, y, list, run) {
    closeMenu(); const m = menuEl = document.createElement('div'); m.className = 'pkm'; m.setAttribute('role', 'menu');
    m.innerHTML = list.map((q, i) => { const f = face(q); return `<button type="button" role="menuitem" data-i="${i}"${f ? '' : ' disabled'}>${pic(f ? f.icon : '', f ? f.color : '#98a2b3', 15)}<span>${esc(f ? f.title : q.to + ' (không còn)')}</span></button>`; }).join('');
    document.body.appendChild(m); m.style.left = lim(x, 6, Math.max(6, innerWidth - m.offsetWidth - 6)) + 'px'; m.style.top = lim(y, 6, Math.max(6, innerHeight - m.offsetHeight - 6)) + 'px';
    m.addEventListener('click', (ev) => { const b = ev.target.closest('button'); if (!b) return; closeMenu(); run(list[+b.dataset.i]); });
    m.addEventListener('keydown', (ev) => { ev.stopPropagation(); const s = ev.key === 'ArrowDown' ? 1 : ev.key === 'ArrowUp' ? -1 : 0, all = [...m.querySelectorAll('button:not(:disabled)')]; if (ev.key === 'Escape') closeMenu(); else if (s && all.length) { ev.preventDefault(); all[(all.indexOf(document.activeElement) + s + all.length) % all.length].focus(); } });
    m.querySelector('button:not(:disabled)')?.focus({ preventScroll: true });
  }
  document.addEventListener('pointerdown', (ev) => { if (menuEl && !menuEl.contains(ev.target)) closeMenu(); }, true); window.addEventListener('blur', closeMenu);

  // ---------- windows ----------
  /* w: {el, view, trail: [{title, at, page, look}], i, k, x, y, vb, pages, pin, moved, turn, key}; trail[0] was opened from the page, the rest from inside the window */
  const cur = (w) => w.trail[w.i];
  function build() {
    if (!wrap || !wrap.isConnected) { wrap = document.createElement('div'); wrap.className = 'pkw'; document.body.appendChild(wrap); }
    const el = document.createElement('section'), w = { el, trail: [], i: 0, k: 1, x: 0, y: 0, vb: null, pages: [], pin: false, moved: false, turn: 0, key: '' }, btn = (a, t, inner) => `<button type="button" data-a="${a}" title="${t}" aria-label="${t}">${inner}</button>`;
    el.className = 'pk'; el.tabIndex = -1; el.setAttribute('role', 'dialog');
    el.innerHTML = `<header class="pkh">${btn('back', 'Quay lại sơ đồ trước (Option hoặc Alt + ←)', pic(ICON.back, 'currentColor', 15))}<nav class="pkt" aria-label="Các sơ đồ đã đi qua"></nav><select class="pkn" title="Trang" aria-label="Trang" hidden></select>${btn('fit', 'Vừa cửa sổ', pic(ICON.fit, 'currentColor', 15))}${btn('max', 'Phóng to hoặc thu lại cửa sổ', pic(ICON.max, 'currentColor', 15))}${btn('pin', 'Ghim: giữ cửa sổ này, lần bấm sau mở thêm cửa sổ khác', pic(ICON.pin, 'currentColor', 15))}${btn('tab', 'Chuyển hẳn sang tab của sơ đồ này', 'Mở tab')}${btn('x', 'Đóng (Esc)', pic(ICON.x, 'currentColor', 15))}</header><div class="pkv"><div class="pkno"></div></div><i class="pkr" data-r="e"></i><i class="pkr" data-r="s"></i><i class="pkr" data-r="w"></i><i class="pkr" data-r="se"></i>`;
    w.view = el.querySelector('.pkv'); wrap.appendChild(el); wins.push(w);
    el.addEventListener('pointerdown', () => front(w), true);
    el.querySelector('.pkh').addEventListener('click', (ev) => {
      const b = ev.target.closest('button'); if (!b) return; const a = b.dataset.a;
      if (b.dataset.t !== undefined) step(w, +b.dataset.t); else if (a === 'back') step(w, w.i - 1); else if (a === 'fit') { fit(w); keepLook(w); } else if (a === 'max') maximise(w); else if (a === 'pin') { w.pin = !w.pin; head(w); } else if (a === 'x') close(w); else if (a === 'tab') { const q = cur(w); if (!w.pin) close(w); host.go(q.title, q.at || []); }
    });
    el.querySelector('.pkn').addEventListener('change', (ev) => { cur(w).page = +ev.target.value; cur(w).look = null; paint(w); });
    el.querySelector('.pkh').addEventListener('pointerdown', (ev) => { if (ev.button || ev.target.closest('button,select')) return; const x = el.offsetLeft, y = el.offsetTop; hold(ev, (dx, dy) => { w.moved = true; w.max = null; el.classList.remove('max'); put(w, x + dx, y + dy); }); });
    el.querySelector('.pkh').addEventListener('dblclick', (ev) => { if (!ev.target.closest('button,select')) maximise(w); });
    for (const r of el.querySelectorAll('.pkr')) r.addEventListener('pointerdown', (ev) => {
      if (ev.button) return; const W = el.offsetWidth, H = el.offsetHeight, x = el.offsetLeft, how = r.dataset.r; hold(ev, (dx, dy) => { w.max = null; el.classList.remove('max'); const nw = Math.max(280, how.includes('e') ? W + dx : how === 'w' ? W - dx : W); el.style.width = nw + 'px'; if (how.includes('s')) el.style.height = Math.max(190, H + dy) + 'px'; if (how === 'w') el.style.left = x + W - nw + 'px'; size = { w: el.offsetWidth, h: el.offsetHeight }; });
    });
    wireView(w); el.addEventListener('keydown', (ev) => keys(w, ev)); return w;
  }
  function hold(ev, fn) {   // follow the pointer until it is let go
    ev.preventDefault(); const t = ev.currentTarget, x = ev.clientX, y = ev.clientY; try { t.setPointerCapture(ev.pointerId); } catch (e) { /* synthetic events have no capture */ }
    const mv = (e) => fn(e.clientX - x, e.clientY - y), up = () => { for (const [n, f] of [['pointermove', mv], ['pointerup', up], ['pointercancel', up]]) t.removeEventListener(n, f); }; for (const [n, f] of [['pointermove', mv], ['pointerup', up], ['pointercancel', up]]) t.addEventListener(n, f);
  }
  function put(w, x, y) { w.el.style.left = lim(x, 90 - w.el.offsetWidth, innerWidth - 90) + 'px'; w.el.style.top = lim(y, 0, innerHeight - 40) + 'px'; }   // the title bar can always be reached
  function place(w, near) {   // beside the object that was clicked, not on top of it
    const a = host.area(), W = Math.min(size ? size.w : lim(a.width * .56, 460, 860), a.width - 24), H = Math.min(size ? size.h : lim(a.height * .82, 320, 680), a.height - 24), n = wins.indexOf(w) % 6; w.el.style.width = W + 'px'; w.el.style.height = H + 'px'; w.H = H;
    const mid = near ? near.left + near.width / 2 : a.left, right = a.left + a.width - W - 12 - n * 26, left = a.left + 12 + n * 26, below = near ? near.top + near.height + 14 : 0;
    put(w, mid > a.left + a.width / 2 ? left : right, near && W > a.width * .7 && below + 200 < a.top + a.height ? Math.min(below, a.top + a.height - H - 12) : a.top + 12 + n * 26);
  }
  const covers = (w, b) => { const r = w.el.getBoundingClientRect(); return !!b && r.left < b.left + b.width && r.right > b.left && r.top < b.top + b.height && r.bottom > b.top; };
  function maximise(w) {
    const s = w.el.style; if (w.max) { Object.assign(s, w.max); w.max = null; } else { w.max = { left: s.left, top: s.top, width: s.width, height: s.height }; const a = host.area(); Object.assign(s, { left: a.left + 8 + 'px', top: a.top + 8 + 'px', width: a.width - 16 + 'px', height: a.height - 16 + 'px' }); }
    w.el.classList.toggle('max', !!w.max); first(w);
  }
  function front(w) { if (+w.el.style.zIndex !== top) w.el.style.zIndex = ++top; for (const q of wins) q.el.classList.toggle('on', q === w); }
  function close(w) { const i = wins.indexOf(w); if (i < 0) return; wins.splice(i, 1); w.turn++; w.el.remove(); closeMenu(); const next = [...wins].sort((a, b) => b.el.style.zIndex - a.el.style.zIndex)[0]; if (next) front(next); else if (host.closed) host.closed(); }
  function closeAll() { for (const w of [...wins]) close(w); }
  function closeTop() { const w = [...wins].sort((a, b) => b.el.style.zIndex - a.el.style.zIndex)[0]; if (w) close(w); return !!w; }

  function open(title, at, near) {
    if (!host.find(title)) { host.say(`Không thấy sơ đồ "${title}".`); return null; }
    let w = wins.find((q) => same(cur(q).title, title)); if (w) { front(w); if (at && at.length) { cur(w).at = at; show(w, at); } w.el.focus({ preventScroll: true }); return w; }
    w = wins.find((q) => !q.pin); if (w) { if (!w.moved && !w.max && covers(w, near)) place(w, near); } else { w = build(); place(w, near); }
    w.trail = [{ title, at: at || [] }]; w.i = 0; draw(w); front(w); w.el.focus({ preventScroll: true }); return w;
  }
  function into(w, title, at) {   // the next diagram in the same window
    if (!host.find(title)) { host.say(`Không thấy sơ đồ "${title}".`); return; } keepLook(w);
    if (same(cur(w).title, title)) { if (at.length) show(w, at); return; } w.trail = [...w.trail.slice(0, w.i + 1), { title, at }].slice(-30); w.i = w.trail.length - 1; draw(w);
  }
  function step(w, i) { if (i < 0 || i >= w.trail.length || i === w.i) return; keepLook(w); w.i = i; w.trail = w.trail.slice(0, i + 1); draw(w); }
  const keepLook = (w) => { if (w.vb) cur(w).look = { k: w.k, x: w.x, y: w.y }; };

  function head(w) {
    const t = w.el.querySelector('.pkt'), from = Math.max(0, w.i - 2), q = cur(w), i = host.find(q.title), pages = w.pages.length > 1, sel = w.el.querySelector('.pkn');
    t.innerHTML = pic(i ? i.icon : '', i ? i.color : '#98a2b3', 16) + (from ? '<span>…</span><span class="s">›</span>' : '') + w.trail.slice(from, w.i + 1).map((s, n) => { const name = esc(host.find(s.title)?.title || s.title); return from + n === w.i ? `<b title="${name}${i ? ' · ' + esc(i.label) : ''}">${name}</b>` : `<button type="button" data-t="${from + n}" title="Quay lại ${name}">${name}</button><span class="s">›</span>`; }).join('');
    w.el.setAttribute('aria-label', 'Xem nhanh: ' + q.title); w.el.querySelector('[data-a=back]').hidden = !w.i; const p = w.el.querySelector('[data-a=pin]'); p.classList.toggle('on', w.pin); p.setAttribute('aria-pressed', w.pin);
    sel.hidden = !pages; if (pages) sel.innerHTML = w.pages.map((s, n) => `<option value="${n}"${n === (q.page || 0) ? ' selected' : ''}>${esc(s.name || 'Trang ' + (n + 1))}</option>`).join('');
  }
  function note(w, text) { w.vb = null; w.view.innerHTML = `<div class="pkno">${esc(text)}</div>`; }
  async function draw(w, again) {   // again: the same diagram after a change, the reader's position stays
    const q = cur(w), my = ++w.turn, slow = setTimeout(() => { if (my === w.turn && !again) note(w, 'Đang vẽ…'); }, 120); if (!again) w.pages = []; head(w); w.key = host.key ? host.key(q.title) : '';
    if (!host.find(q.title)) { clearTimeout(slow); note(w, `Không còn sơ đồ "${q.title}".`); return; } let list = null, bad = '';
    try { list = await host.pages(q.title); } catch (e) { bad = e.message || String(e); } clearTimeout(slow); if (my !== w.turn) return;
    if (!list) { note(w, 'Chưa vẽ được sơ đồ này: ' + bad); return; } if (again) keepLook(w); w.pages = list; head(w); paint(w);
  }
  function paint(w) {
    const q = cur(w); if (q.page === undefined && q.at && q.at.length) q.page = Math.max(0, w.pages.findIndex((s) => q.at.some((id) => s.inner.includes('data-n="' + esc(id) + '"')))); const p = w.pages[Math.min(q.page || 0, w.pages.length - 1)]; if (w.pages.length > 1) head(w); if (!p || !p.inner) { note(w, 'Sơ đồ này còn trống.'); return; }
    const v = String(p.vb).trim().split(/[\s,]+/).map(Number); w.view.innerHTML = `<svg xmlns="${NS}" class="pki" viewBox="${esc(p.vb)}" font-family="${esc(p.font || 'sans-serif')}">${p.inner}</svg>`; w.vb = v; w.svg = w.view.firstChild; badges(w.svg);
    if (q.look) { Object.assign(w, q.look); lay(w); } else first(w); if (q.at && q.at.length) mark(w, q.at);
  }
  function lay(w) { if (!w.vb) return; Object.assign(w.svg.style, { width: w.vb[2] * w.k + 'px', height: w.vb[3] * w.k + 'px', transform: `translate(${w.x}px,${w.y}px)` }); }
  const mid = (room, len) => (len < room ? (room - len) / 2 : 12);
  function first(w) {   // the full width if that can still be read, from the top; an object to look at comes to the middle
    if (!w.vb) return; const { clientWidth: vw } = w.view, [, , W, H] = w.vb; w.k = (vw - 24) / W < .36 ? .5 : Math.min(1, (vw - 24) / W); snug(w); w.x = mid(vw, W * w.k); w.y = mid(w.view.clientHeight, H * w.k); lay(w); const at = cur(w).at; if (at && at.length) show(w, at);
  }
  function snug(w) {   // a window nobody has moved or sized is no taller than its picture needs
    if (size || w.moved || w.max || !w.H) return; const frame = w.el.offsetHeight - w.view.clientHeight; w.el.style.height = lim(frame + w.vb[3] * w.k + 24, Math.min(240, w.H), w.H) + 'px';
  }
  function fit(w) { if (!w.vb) return; const { clientWidth: vw, clientHeight: vh } = w.view, [, , W, H] = w.vb; w.k = lim(Math.min((vw - 24) / W, (vh - 24) / H), .05, 1.5); w.x = (vw - W * w.k) / 2; w.y = (vh - H * w.k) / 2; lay(w); }
  function zoom(w, k, cx, cy) { if (!w.vb) return; const r = w.view.getBoundingClientRect(), x = cx === undefined ? r.width / 2 : cx - r.left, y = cy === undefined ? r.height / 2 : cy - r.top, k0 = w.k; w.k = lim(k, .05, 6); w.x = x - (x - w.x) * w.k / k0; w.y = y - (y - w.y) * w.k / k0; lay(w); }
  function boxes(w, ids) { const s = w.svg.getBoundingClientRect(), out = []; for (const g of w.svg.querySelectorAll('[data-n]')) if (ids.includes(g.getAttribute('data-n'))) { const b = g.getBoundingClientRect(); if (b.width) out.push({ x: w.vb[0] + (b.left - s.left) / w.k, y: w.vb[1] + (b.top - s.top) / w.k, w: b.width / w.k, h: b.height / w.k }); } return out; }
  function mark(w, ids) { w.svg.querySelector('.pkhl')?.remove(); const g = document.createElementNS(NS, 'g'); g.setAttribute('class', 'pkhl'); g.innerHTML = boxes(w, ids).map((b) => `<rect x="${b.x - 5}" y="${b.y - 5}" width="${b.w + 10}" height="${b.h + 10}" rx="9" fill="none" stroke="#ff9500" stroke-width="3.500"/>`).join(''); w.svg.appendChild(g); }
  function show(w, ids) {
    if (!w.vb) return; const all = boxes(w, ids); if (!all.length) return; const x0 = Math.min(...all.map((b) => b.x)), y0 = Math.min(...all.map((b) => b.y)), x1 = Math.max(...all.map((b) => b.x + b.w)), y1 = Math.max(...all.map((b) => b.y + b.h)), { clientWidth: vw, clientHeight: vh } = w.view, [vx, vy, W, H] = w.vb;
    w.k = lim(Math.min((vw - 60) / (x1 - x0), (vh - 60) / (y1 - y0), Math.max(w.k, .75)), .1, 1.2); const to = (room, c, len) => (len < room ? (room - len) / 2 : lim(room / 2 - c, room - len - 12, 12)); w.x = to(vw, ((x0 + x1) / 2 - vx) * w.k, W * w.k); w.y = to(vh, ((y0 + y1) / 2 - vy) * w.k, H * w.k); lay(w); mark(w, ids);
  }

  function wireView(w) {   // drag to move, wheel to scroll, Cmd or Ctrl + wheel or two fingers to zoom, a click follows a link
    const v = w.view, down = new Map(); let g0 = 1, press = null, pinch = null; const two = () => { const [a, b] = [...down.values()]; return { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; };
    v.addEventListener('pointerdown', (ev) => { if (ev.button > 1 || !w.vb) return; ev.preventDefault(); w.el.focus({ preventScroll: true }); down.set(ev.pointerId, { x: ev.clientX, y: ev.clientY }); if (down.size === 2) { pinch = { ...two(), k: w.k }; press = null; return; } press = { x: ev.clientX, y: ev.clientY, x0: w.x, y0: w.y, moved: false, link: ev.button ? null : ev.target.closest('[data-tab-link]'), tab: ev.metaKey || ev.ctrlKey }; try { v.setPointerCapture(ev.pointerId); } catch (e) { /* synthetic events have no capture */ } });
    v.addEventListener('pointermove', (ev) => { if (!down.has(ev.pointerId)) return; down.set(ev.pointerId, { x: ev.clientX, y: ev.clientY }); if (pinch && down.size === 2) { const t = two(); zoom(w, pinch.k * t.d / pinch.d, t.x, t.y); return; } if (!press) return; const dx = ev.clientX - press.x, dy = ev.clientY - press.y; if (!press.moved && Math.hypot(dx, dy) < 4) return; press.moved = true; v.classList.add('pan'); w.x = press.x0 + dx; w.y = press.y0 + dy; lay(w); });
    const up = (ev) => { down.delete(ev.pointerId); if (down.size < 2) pinch = null; const p = press; press = null; v.classList.remove('pan'); if (ev.type !== 'pointerup' || !p || p.moved || !p.link) return; const b = p.link.getBoundingClientRect(); follow(read(p.link), { win: w, tab: p.tab, x: ev.clientX, y: ev.clientY, near: b }); }; v.addEventListener('pointerup', up); v.addEventListener('pointercancel', up);
    v.addEventListener('wheel', (ev) => { ev.preventDefault(); ev.stopPropagation(); if (!w.vb) return; const m = ev.deltaMode === 1 ? 16 : ev.deltaMode === 2 ? 300 : 1; if (ev.ctrlKey || ev.metaKey) { zoom(w, w.k * Math.exp(-lim(ev.deltaY * m, -60, 60) * .01), ev.clientX, ev.clientY); return; } const side = ev.shiftKey && !ev.deltaX; w.x -= (side ? ev.deltaY : ev.deltaX) * m; w.y -= (side ? 0 : ev.deltaY) * m; lay(w); }, { passive: false });
    v.addEventListener('gesturestart', (ev) => { ev.preventDefault(); g0 = w.k; }); v.addEventListener('gesturechange', (ev) => { ev.preventDefault(); zoom(w, g0 * ev.scale, ev.clientX, ev.clientY); }); v.addEventListener('contextmenu', (ev) => ev.preventDefault());
  }
  function keys(w, ev) {   // plain keys pressed in a window stay in it: Delete here must not delete anything on the page behind
    if (ev.metaKey || ev.ctrlKey) return; ev.stopPropagation(); const k = ev.key;
    if (k === 'Escape') { ev.preventDefault(); if (!closeMenu()) close(w); } else if ((k === 'ArrowLeft' && ev.altKey) || k === 'Backspace') { ev.preventDefault(); step(w, w.i - 1); } else if (k === '+' || k === '=') zoom(w, w.k * 1.2); else if (k === '-') zoom(w, w.k / 1.2); else if (k === '0') fit(w);
    else if (k.startsWith('Arrow') && ev.target === w.el) { ev.preventDefault(); w.x += k === 'ArrowLeft' ? 50 : k === 'ArrowRight' ? -50 : 0; w.y += k === 'ArrowUp' ? 50 : k === 'ArrowDown' ? -50 : 0; lay(w); }
  }
  function refresh(force) { for (const w of wins) { const k = host.key ? host.key(cur(w).title) : ''; if (force || k !== w.key) draw(w, true); } }   // after an edit
  function renamed(old, title) { for (const w of wins) for (const q of w.trail) if (same(q.title, old)) q.title = title; }
  window.addEventListener('resize', () => { for (const w of wins) { const a = host.area(); if (w.max) Object.assign(w.el.style, { width: a.width - 16 + 'px', height: a.height - 16 + 'px' }); else put(w, w.el.offsetLeft, w.el.offsetTop); } });

  // ---------- an exported page ----------
  function dress(doc, links, box) {   // links: {object id: [links]} for a page of archify, nothing for a page whose objects carry their links; box(): where the frame of the page stands
    const st = doc.createElement('style'); st.textContent = '[data-tab-link],.pkbadge{cursor:pointer}.pkhot{filter:drop-shadow(0 0 5px #ff9500) drop-shadow(0 0 2px #ff9500)}'; (doc.head || doc.documentElement).appendChild(st);
    for (const g of links ? doc.querySelectorAll('[data-node-id]') : []) { const l = links[g.getAttribute('data-node-id')]; if (l) { g.setAttribute('data-tab-link', JSON.stringify(l)); g.setAttribute('data-lkb', g.querySelector(':scope > polygon') ? 'd' : '1'); } }
    badges(doc); doc.addEventListener('keydown', (ev) => { if (ev.key === 'Escape') { if (!closeMenu()) closeTop(); } });
    doc.addEventListener('click', (ev) => { const g = ev.target.closest && ev.target.closest('[data-tab-link]'), l = g ? read(g) : []; if (!l.length) return; ev.preventDefault(); ev.stopPropagation(); const f = box(), r = g.getBoundingClientRect(); follow(l, { tab: ev.metaKey || ev.ctrlKey, x: f.left + ev.clientX, y: f.top + ev.clientY, near: { left: f.left + r.left, top: f.top + r.top, width: r.width, height: r.height } }); }, true);
  }
  function flash(doc, ids) {   // point at objects of an exported page
    const all = [...doc.querySelectorAll('[data-node-id],[data-n]')].filter((g) => ids.includes(g.getAttribute('data-node-id') || g.getAttribute('data-n'))); if (!all.length) return; all[0].scrollIntoView({ block: 'center', inline: 'center' }); for (const g of all) g.classList.add('pkhot'); setTimeout(() => { for (const g of all) g.classList.remove('pkhot'); }, 2600);
  }
  return { open, follow, close, closeAll, closeTop, closeMenu, refresh, renamed, badge, badges, spot, lead, face, dress, flash, wins };
}

// The drawing archify made, as it looks now: styles are written into the elements, so the picture stands on its own.
// marks {object id: [links]}: objects keep their id (data-n) and their links. Also carried as text by exported pages.
export function svgSnapshot(svg, marks) {
  const PROPS = ['fill', 'fill-opacity', 'stroke', 'stroke-width', 'stroke-opacity', 'stroke-dasharray', 'stroke-linecap', 'stroke-linejoin', 'opacity', 'font-family', 'font-size', 'font-weight', 'font-style', 'letter-spacing', 'text-anchor', 'dominant-baseline', 'color', 'visibility'], OWN = ['opacity', 'dominant-baseline'];   // OWN: not handed down to the children in every browser
  const view = svg.ownerDocument.defaultView, vb = (svg.getAttribute('viewBox') || '').split(/[\s,]+/).map(Number); let [x, y, w, h] = vb;
  if (!(w > 0 && h > 0)) { const b = svg.getBBox(); x = 0; y = 0; w = Math.ceil(b.x + b.width); h = Math.ceil(b.y + b.height); }
  const copy = svg.cloneNode(true), src = [svg, ...svg.querySelectorAll('*')], dst = [copy, ...copy.querySelectorAll('*')], known = new Map();
  for (let i = 0; i < src.length; i++) {
    const cs = view.getComputedStyle(src[i]), mine = {}, up = src[i].parentNode === svg ? null : known.get(src[i].parentNode), id = marks ? src[i].getAttribute('data-node-id') : null; let st = '';
    for (const pr of PROPS) { const v = mine[pr] = cs.getPropertyValue(pr); if (v && (OWN.includes(pr) ? v !== '1' && v !== 'auto' : !up || up[pr] !== v || src[i].hasAttribute(pr))) st += pr + ':' + v + ';'; }   // what the parent already says is left out
    known.set(src[i], mine); if (cs.getPropertyValue('display') === 'none') st += 'display:none;';
    if (st) dst[i].setAttribute('style', st); else dst[i].removeAttribute('style'); dst[i].removeAttribute('class');
    for (const a of [...dst[i].attributes]) if (/^(on|data-|aria-|tabindex)/.test(a.name)) dst[i].removeAttribute(a.name);
    if (id) { dst[i].setAttribute('data-n', id); if (marks[id]) { dst[i].setAttribute('data-tab-link', JSON.stringify(marks[id])); dst[i].setAttribute('data-lkb', src[i].querySelector(':scope > polygon') ? 'd' : '1'); } }
  }
  const box = (n) => { try { const b = n.getBBox(), m = n.getCTM && n.parentNode.getCTM ? svg.getCTM().inverse().multiply(n.getCTM()) : { e: 0, f: 0 }; return [b.x + m.e, b.y + m.f, b.width, b.height]; } catch (e) { return null; } }, at = (q) => [...svg.querySelectorAll(q)], y1 = (n) => Number(n.getAttribute('y1')), lane = at('rect.sl-lane')[0], rule = at('line.sl-rule').find((n) => n.getAttribute('y1') === n.getAttribute('y2'));   // for printing: what may be cut and what is repeated
  const loose = at('[data-swimlane-description],text').filter((n) => !n.closest('[data-node-id]') && !n.parentNode.closest('[data-swimlane-description]'));   // words beside the shapes: descriptions, cells, labels
  const geo = { boxes: [...at('[data-node-id]'), ...loose].map(box).filter((b) => b && b[2] > 0 && b[3] > 0), rows: at('line.sl-row-rule').map(y1), ...(lane && rule ? { head: [Number(lane.getAttribute('y')) - 1, y1(rule)] } : {}) };
  copy.querySelectorAll('#ed-ov,#ed-ln,style,script,title,desc,foreignObject,[display=none],[style*="display:none"]').forEach((n) => n.remove());
  return { w: Math.round(w), h: Math.round(h), vb: `${x || 0} ${y || 0} ${Math.round(w)} ${Math.round(h)}`, inner: copy.innerHTML, geo };
}

export const PEEK_CSS = `.pkw{position:fixed;left:0;top:0;width:0;height:0;z-index:70}
.pk{position:fixed;display:flex;flex-direction:column;background:var(--panel,#fff);color:var(--text,#1d1d1f);border:1px solid var(--line,rgba(60,60,67,.2));border-radius:12px;box-shadow:0 14px 44px rgba(0,0,0,.24);overflow:hidden;outline:none;font:13px/1.4 -apple-system,BlinkMacSystemFont,"Segoe UI",Arial,sans-serif}
.pk.on{border-color:var(--accent,#007aff);box-shadow:0 18px 56px rgba(0,0,0,.32)}
.pkh{flex:none;display:flex;align-items:center;gap:2px;height:38px;padding:0 6px 0 8px;background:var(--sheet,#f5f5f7);border-bottom:1px solid var(--line,rgba(60,60,67,.16));cursor:grab;touch-action:none;user-select:none;-webkit-user-select:none}.pkh:active{cursor:grabbing}
.pkh button,.pkh select{flex:none;font:inherit;font-size:12.5px;height:26px;margin:0;padding:0 7px;border:0;border-radius:7px;background:transparent;box-shadow:none;color:inherit;cursor:pointer;display:inline-flex;align-items:center}.pkh button:hover{background:var(--fill,rgba(118,118,128,.16))}.pkh button.on{background:var(--accent-soft,rgba(0,122,255,.14));color:var(--accent,#007aff)}.pkh [hidden]{display:none}
.pkh [data-a=tab]{color:var(--accent,#007aff);font-weight:600}.pkh .pkn{background:var(--fill,rgba(118,118,128,.12));max-width:130px}
.pkt{flex:1;min-width:0;display:flex;align-items:center;gap:3px;white-space:nowrap;overflow:hidden}.pkt>svg{flex:none;margin-right:4px}.pkt b{overflow:hidden;text-overflow:ellipsis;font-weight:600}.pkt button{flex:0 1 auto;min-width:26px;display:block;overflow:hidden;text-overflow:ellipsis;color:var(--muted,#6e6e73)}.pkt .s{color:var(--muted,#8e8e93)}
.pkv{flex:1;min-height:0;position:relative;overflow:hidden;background:#fff;cursor:grab;touch-action:none;user-select:none;-webkit-user-select:none}.pkv.pan{cursor:grabbing}.pkv.pan *{cursor:grabbing!important}
.pki{position:absolute;left:0;top:0;transform-origin:0 0;display:block;max-width:none;overflow:visible}.pki [data-tab-link]{cursor:pointer}
.pkno{position:absolute;inset:0;display:grid;place-items:center;text-align:center;padding:20px;color:#8e8e93}
.pkhl rect{animation:pkhl .5s ease-in-out 5 alternate}@keyframes pkhl{from{stroke-opacity:1}to{stroke-opacity:.35}}@media (prefers-reduced-motion:reduce){.pkhl rect{animation:none}}
.pkr{position:absolute;touch-action:none}.pkr[data-r=e]{right:0;top:38px;bottom:16px;width:7px;cursor:ew-resize}.pkr[data-r=w]{left:0;top:38px;bottom:0;width:7px;cursor:ew-resize}.pkr[data-r=s]{left:0;right:16px;bottom:0;height:7px;cursor:ns-resize}.pkr[data-r=se]{right:0;bottom:0;width:18px;height:18px;cursor:nwse-resize;background:linear-gradient(135deg,transparent 52%,var(--muted,#8e8e93) 52%,var(--muted,#8e8e93) 58%,transparent 58%,transparent 70%,var(--muted,#8e8e93) 70%,var(--muted,#8e8e93) 76%,transparent 76%);opacity:.6}
.pkm{position:fixed;z-index:620;min-width:210px;max-width:360px;padding:5px;display:flex;flex-direction:column;background:var(--panel,#fff);color:var(--text,#1d1d1f);border:1px solid var(--line,rgba(60,60,67,.2));border-radius:10px;box-shadow:0 12px 32px rgba(0,0,0,.22);font:13px/1.4 -apple-system,BlinkMacSystemFont,"Segoe UI",Arial,sans-serif}.pkm button{display:flex;align-items:center;gap:8px;font:inherit;text-align:left;border:0;background:transparent;box-shadow:none;border-radius:7px;padding:6px 9px;color:inherit;cursor:pointer}.pkm button span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.pkm button:hover,.pkm button:focus{background:var(--accent-soft,rgba(0,122,255,.14));outline:none}.pkm button:disabled{opacity:.5;cursor:default}
.pkbadge{cursor:pointer}`;
