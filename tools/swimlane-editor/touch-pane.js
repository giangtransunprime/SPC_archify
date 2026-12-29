// ---------- fingers: phones and tablets ----------
/* The drawing panes only know a mouse. touchOn() listens in front of them, decides what the fingers mean and then plays the
   matching mouse events:
     one finger on something selected or on a handle  drags it        one finger anywhere else  moves the view
     two fingers                                      zoom and move   tap, double tap           click, double click
     long press                                       the menu
   touchMany ("Chọn nhiều") adds Shift: taps collect objects, a finger on empty paper draws a frame.
   Until "Sửa" is on, a phone only looks: every drag moves the view and a tap follows links. */
const coarse = window.matchMedia('(pointer:coarse)'), TAP = 9, HOLD_MS = 480, TWICE_MS = 380;
let touchMany = false, phoneEdit = false;
const isPhone = () => document.body.classList.contains('phone'), looking = () => isPhone() && !phoneEdit;
/* host: element or document that gets the listeners; o: {root(), probe(cx, cy), pan(dx, dy), zoom(), zoomTo(k, cx, cy), cancel(), look(cx, cy, target)}
   probe: 'grip' a handle to drag, 'mine' the body of something selected, 'tap' a handle that is only pressed, '' anything else */
function touchOn(host, o) {
  const on = new Map(), win = () => (host.defaultView || host.ownerDocument.defaultView); let st = null, last = { t: 0, x: 0, y: 0 }, glide = 0, mute = 0;
  const play = (type, x, y, target, more) => (target && target.isConnected ? target : o.root()).dispatchEvent(new (win().PointerEvent)(type, { bubbles: true, cancelable: true, composed: true, pointerId: 1, pointerType: 'mouse', isPrimary: true, button: type === 'pointermove' ? -1 : 0, buttons: type === 'pointerup' ? 0 : 1, clientX: x, clientY: y, shiftKey: touchMany, ...more }));
  const under = (x, y) => (host.elementFromPoint ? host : host.ownerDocument).elementFromPoint(x, y);
  const snap = (x, y, want) => {   // a finger is wider than a handle: look around the point as well
    const at = o.probe(x, y); if (want.includes(at)) return [0, 0, at]; if (at === 'mine') return null;
    for (const r of [7, 13, 19]) for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6, dx = Math.cos(a) * r, dy = Math.sin(a) * r, k = o.probe(x + dx, y + dy); if (want.includes(k) && k !== 'mine') return [dx, dy, k]; } return null;
  };
  const stopHold = () => { if (st) clearTimeout(st.hold); }, drop = () => { stopHold(); if (st?.kind === 'drag') { play('pointercancel', st.x, st.y, st.target); o.cancel(); } st = null; };
  const two = () => { const [a, b] = [...on.values()]; return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: Math.max(12, Math.hypot(a.x - b.x, a.y - b.y)) }; };
  const down = (ev) => {
    cancelAnimationFrame(glide); on.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
    if (on.size === 2) { drop(); closeInline(true); st = { kind: 'pinch', k0: o.zoom(), from: two(), was: two() }; return; } if (on.size > 2) return;
    const x = ev.clientX, y = ev.clientY, grab = looking() ? null : snap(x, y, touchMany ? ['grip'] : ['grip', 'mine']);
    st = { kind: 'wait', x, y, x0: x, y0: y, t: ev.timeStamp, vx: 0, vy: 0, target: ev.target, grab }; const me = st;
    if (!looking()) st.hold = setTimeout(() => { if (st !== me || me.kind !== 'wait') return; me.kind = 'held'; last.t = 0; mute = Date.now() + 1500; play('contextmenu', x, y, under(x, y), { button: 2, buttons: 0, shiftKey: false }); phoneSync(); }, HOLD_MS);
  };
  const move = (ev) => {
    const p = on.get(ev.pointerId); if (!p) return; const dx = ev.clientX - p.x, dy = ev.clientY - p.y; p.x = ev.clientX; p.y = ev.clientY; if (!st) return;
    if (st.kind === 'pinch') { if (on.size < 2) return; const n = two(); o.pan(n.x - st.was.x, n.y - st.was.y); o.zoomTo(st.k0 * n.d / st.from.d, n.x, n.y); st.was = n; return; }
    if (st.kind === 'wait') {
      if (Math.hypot(p.x - st.x0, p.y - st.y0) < TAP) return; stopHold(); const g = st.grab;
      lastDown.t = eDown.t = dLast.t = fLast.t = 0;   // a tap and then a drag is not a double click
      if (g) { st.kind = 'drag'; [st.ox, st.oy] = g; play('pointerdown', st.x0 + st.ox, st.y0 + st.oy, under(st.x0 + st.ox, st.y0 + st.oy)); }
      else if (touchMany && !looking() && !o.taken(st.x0, st.y0)) { st.kind = 'drag'; st.ox = st.oy = 0; play('pointerdown', st.x0, st.y0, st.target); }
      else { st.kind = 'pan'; closeInline(true); o.pan(p.x - st.x0, p.y - st.y0); st.t = ev.timeStamp; return; }
    }
    if (st.kind === 'drag') { st.x = p.x + st.ox; st.y = p.y + st.oy; play('pointermove', st.x, st.y, st.target); return; }
    if (st.kind === 'pan') { o.pan(dx, dy); const dt = Math.max(1, ev.timeStamp - st.t); st.t = ev.timeStamp; st.vx = st.vx * .6 + (dx / dt) * .4; st.vy = st.vy * .6 + (dy / dt) * .4; }
  };
  const up = (ev, lost) => {
    if (!on.delete(ev.pointerId)) return; const me = st; if (!me) return; stopHold();
    if (me.kind === 'pinch') { if (!on.size) st = null; mute = Date.now() + 400; return; } st = null; if (lost) { if (me.kind === 'drag') { play('pointercancel', me.x, me.y, me.target); o.cancel(); } return; }
    if (me.kind === 'drag') { mute = Date.now() + 400; play('pointerup', me.x, me.y, me.target); phoneSync(); return; }
    if (me.kind === 'pan') { let { vx, vy } = me, t = performance.now(); mute = Date.now() + 400; if (ev.timeStamp - me.t > 70) return; const run = (n) => { const dt = Math.min(40, n - t); t = n; o.pan(vx * dt, vy * dt); const f = Math.pow(.996, dt); vx *= f; vy *= f; if (Math.hypot(vx, vy) > .03) glide = requestAnimationFrame(run); }; glide = requestAnimationFrame(run); return; }
    if (me.kind !== 'wait') return;
    let { x0: x, y0: y } = me; if (looking()) { o.look(x, y, me.target); play('click', x, y, me.target, { buttons: 0, shiftKey: false }); return; }
    const now = Date.now(); if (now - last.t < TWICE_MS && Math.hypot(x - last.x, y - last.y) < 24) { x = last.x; y = last.y; last.t = 0; } else { const g = snap(x, y, ['grip', 'tap']); if (g && !o.taken(x, y)) { x += g[0]; y += g[1]; } last = { t: now, x, y }; }
    play('pointerdown', x, y, under(x, y)); const to = under(x, y); play('pointerup', x, y, to); if (to?.closest?.('[data-bd],[data-nt]')) play('click', x, y, to, { buttons: 0, shiftKey: false }); phoneSync();
  };
  const wrap = (fn) => (ev) => {
    if (ev.pointerType !== 'touch' || (!on.has(ev.pointerId) && !(ev.type === 'pointerdown' && o.inside(ev.target)))) return;
    if (ev.type === 'pointerdown') { document.querySelectorAll('.ctx').forEach(() => closeMenus()); if (host.documentElement) closeMenus(); try { o.root().setPointerCapture(ev.pointerId); } catch (e) { /* lifted already */ } }
    ev.stopImmediatePropagation(); fn(ev);
  };
  host.addEventListener('pointerdown', wrap(down), true); host.addEventListener('pointermove', wrap(move), true); host.addEventListener('pointerup', wrap((ev) => up(ev)), true); host.addEventListener('pointercancel', wrap((ev) => up(ev, true)), true);
  for (const g of ['gesturestart', 'gesturechange', 'gestureend']) host.addEventListener(g, (ev) => { if (on.size || st) { ev.preventDefault(); ev.stopImmediatePropagation(); } }, { capture: true, passive: false });   // Safari reports a pinch a second time
  host.addEventListener('contextmenu', (ev) => { if (ev.isTrusted && (on.size || Date.now() < mute)) { ev.preventDefault(); ev.stopImmediatePropagation(); } }, true);
  host.addEventListener('touchend', (ev) => { if (o.inside(ev.target) && ev.cancelable) ev.preventDefault(); }, { capture: true, passive: false });   // no second round of mouse events and clicks from the browser: they would close a menu or a text box that just opened
}

// ---------- what the finger finds in each kind of drawing ----------
const goLinks = (links, x, y, near) => { if (!links?.length) return false; peek.follow(links, { x, y, near }); return true; };
const FRAME_TOUCH = {
  pv: { probe: (x, y, me) => { const h = hit(...me.point({ clientX: x, clientY: y }), flowScale()); return !h ? '' : ['handle', 'rz', 'ehandle'].includes(h.t) ? 'grip' : h.t.startsWith('lane') ? 'tap' : (h.t === 'step' && selSteps().includes(h.id)) || (h.t === 'lhead' && sel?.kind === 'lane' && sel.id === h.id) ? 'mine' : ''; }, id: (x, y, me) => { const h = hit(...me.point({ clientX: x, clientY: y }), flowScale()); return h && ['step', 'handle', 'rz'].includes(h.t) ? h.id : ''; }, any: (x, y, me) => !!hit(...me.point({ clientX: x, clientY: y }), flowScale()), cancel: () => cancelDrag(), links: () => flowAd.map() },
  erdPv: { probe: (x, y, me) => { const h = rhit(...me.point({ clientX: x, clientY: y }), 1 / erdScale()); return !h ? '' : ['dot', 'rend', 'rseg'].includes(h.t) ? 'grip' : h.t !== 'rel' && selIds().includes(h.id) ? 'mine' : ''; }, id: (x, y, me) => rhit(...me.point({ clientX: x, clientY: y }), 1 / erdScale())?.id || '', any: (x, y, me) => !!rhit(...me.point({ clientX: x, clientY: y }), 1 / erdScale()), cancel: () => { eDrag = null; erdGhost(''); }, links: () => erdAd.map() },
  diaPv: { hit: (x, y, me) => { const target = me.doc.elementFromPoint(x, y); return target ? dHit({ target, clientX: x, clientY: y }) : null; }, probe: (x, y, me) => { const h = FRAME_TOUCH.diaPv.hit(x, y, me); return !h ? '' : ['conn', 'tip', 'end'].includes(h.t) ? 'grip' : h.t === 'fold' ? 'tap' : (h.t === 'node' && dIds().includes(h.id)) || (h.t === 'edge' && dSel?.kind === 'edge' && dSel.id === h.id && D.diagram_type === 'sequence') ? 'mine' : ''; }, id: (x, y, me) => { const h = FRAME_TOUCH.diaPv.hit(x, y, me); return h?.t === 'node' ? h.id : ''; }, any: (x, y, me) => !!FRAME_TOUCH.diaPv.hit(x, y, me), cancel: () => { dDrag = null; dGhost(''); }, links: () => diaAd.map() },
};
function touchFrame(me) {   // called for every sheet that archFrame loads, before the pane puts its own listeners on it
  const k = FRAME_TOUCH[me.el.id]; if (!k) return; const v = me.doc.defaultView;
  touchOn(me.doc, {
    root: () => me.doc.documentElement, inside: () => true, probe: (x, y) => (me.svg ? k.probe(x, y, me) : ''), taken: (x, y) => !!me.svg && k.any(x, y, me), cancel: k.cancel,
    pan: (dx, dy) => v.scrollBy(-dx, -dy), zoom: () => me.k, zoomTo: (z, x, y) => me.zoom(z, x, y),
    look: (x, y, target) => { if (!me.svg || target.closest?.('[data-bd],[data-nt]')) return; const id = k.id(x, y, me), f = me.el.getBoundingClientRect(), n = [...me.doc.querySelectorAll('[data-node-id]')].find((q) => q.getAttribute('data-node-id') === id), r = n?.getBoundingClientRect(); goLinks(k.links()[id], f.left + x, f.top + y, r && { left: f.left + r.left, top: f.top + r.top, width: r.width, height: r.height }); },
  });
}
const freeAt = (x, y) => fworld({ clientX: x, clientY: y });
touchOn($('freeCanvas'), {
  root: () => $('freeSvg'), inside: (el) => $('freeSvg').contains(el), cancel: () => { if (fDrag) fRestore(fNow); },
  probe: (x, y) => { const p = freeAt(x, y), g = gripAt(...p); if (g) return g.g === 'field' ? 'tap' : 'grip'; const h = fhit(...p); if (!h) return ''; if (fLinkMode && h.row >= 0) return 'grip'; return fSel.has(h.id) && h.at !== 'inside' ? 'mine' : ''; },
  taken: (x, y) => { const h = fhit(...freeAt(x, y)); return !!h && h.at !== 'inside'; },
  pan: (dx, dy) => { fvp.x += dx; fvp.y += dy; freeView(); }, zoom: () => fvp.k, zoomTo: (k, x, y) => freeZoomAt(k, x, y),
  look: (x, y, target) => { const said = target.closest?.('[data-nt]')?.getAttribute('data-nt'); if (said) { openNoted(said); return; } const h = fhit(...freeAt(x, y), 'shape'), s = h && fShape(h.id); if (s) goLinks(Core.linksOf(s.type === 'embed' ? s.src : s.link), x, y, freeBox(boxOf(s))); },
});

// ---------- the phone screen ----------
/* Tools go to the bottom under the thumb, lists open as sheets from the lower edge. The same buttons as on the desktop are used. */
document.querySelector('.projbar').insertAdjacentHTML('beforeend', '<span id="phMode" class="seg3 ph"><button type="button" data-e="0">Xem</button><button type="button" data-e="1">Sửa</button></span>');
document.querySelector('.bar .grp').insertAdjacentHTML('beforebegin', '<span class="ph phlook"><button type="button" id="phShow">Trình chiếu</button><button type="button" id="phFind">Tìm</button><button type="button" id="phNotes">Nhận xét</button></span>');
document.querySelector('.bar .grp').insertAdjacentHTML('afterend', '<span class="ph phtool"><button type="button" id="phPal">Hình</button><button type="button" id="phText">Sửa chữ</button><button type="button" id="phProps">Thuộc tính</button><button type="button" id="phMany">Chọn nhiều</button></span>');
document.querySelector('.main').insertAdjacentHTML('beforeend', '<button type="button" id="phClose" class="ph" aria-label="Đóng bảng">Xong</button>');
const phoneOne = () => (tab === 'flow' ? (sel?.kind === 'step' ? sel.id : '') : tab === 'erd' ? (selIds().length === 1 ? selIds()[0] : '') : tab === 'dia' ? dOne() : tab === 'free' ? (fSel.size === 1 ? [...fSel][0] : '') : '');
function phoneText() {
  const id = phoneOne(); if (!id) return;
  if (tab === 'flow') onDouble({ t: 'step', id }); else if (tab === 'erd') erdDouble({ t: 'head', id }); else if (tab === 'dia') dRename({ t: 'node', id }); else { const s = fObj(id); if (s.type === 'erd') erdEdit(id, -1, 'title'); else if (s.data) openDataEditor(id); else if (s.type !== 'embed') freeEditText(id); }
}
function phoneSync() { if (!isPhone()) return; $('phText').disabled = !phoneOne(); $('phPal').hidden = tab !== 'free'; $('phMany').classList.toggle('on', touchMany); }
function setPhoneEdit(v) {
  phoneEdit = v; if (!v) { touchMany = false; commitField(); closeInline(true); document.body.classList.remove('over-side', 'over-pal'); } document.body.classList.toggle('looking', looking()); $('pName').readOnly = looking();
  $('phMode').querySelectorAll('button').forEach((b) => b.classList.toggle('on', (b.dataset.e === '1') === v)); phoneSync();
}
function phoneFit() {   // a phone in either direction, or a tablet window as narrow as one
  const v = coarse.matches && Math.min(innerWidth, innerHeight) <= 600 && !window.__embed, was = isPhone(); document.body.classList.toggle('touch', coarse.matches); if (coarse.matches) $('fLoad')?.removeAttribute('accept');   /* the file list of a phone greys out endings it does not know */ document.body.classList.toggle('phone', v); if (v && mode === 'view') setMode('edit'); if (v !== was || !phoneFit.ran) setPhoneEdit(phoneEdit); phoneFit.ran = true;
}
$('phMode').onclick = (ev) => { const b = ev.target.closest('button'); if (b) setPhoneEdit(b.dataset.e === '1'); };
$('phText').onclick = phoneText; $('phProps').onclick = () => toggleUi('side'); $('phPal').onclick = () => toggleUi('pal'); $('phClose').onclick = () => { commitField(); document.body.classList.remove('over-side', 'over-pal'); };
$('phMany').onclick = () => { touchMany = !touchMany; phoneSync(); say(touchMany ? 'Chạm từng đối tượng để chọn thêm, hoặc kéo trên nền để khoanh vùng' : ''); };
$('phShow').onclick = () => startShow(); $('phFind').onclick = () => openFind(); $('phNotes').onclick = () => ddShow('#notes');
$('freePal').addEventListener('click', (ev) => { if (isPhone() && ev.target.closest('button,[data-p]')) setTimeout(() => { document.body.classList.remove('over-pal'); phoneSync(); }, 0); });
tabHooks.push(() => { touchMany = false; document.body.classList.remove('over-side'); setTimeout(phoneSync, 0); });
setInterval(phoneSync, 600); window.addEventListener('resize', phoneFit); coarse.addEventListener('change', phoneFit); phoneFit();
/* Files leave a phone through the share sheet (Tệp, AirDrop, Zalo...). → a promise, or false when this device has none, and the browser downloads as usual. */
function shareOut(name, blob) {
  if (!coarse.matches || !navigator.canShare) return false; const f = new File([blob], name, { type: blob.type || 'application/octet-stream' }); if (!navigator.canShare({ files: [f] })) return false;
  const go = () => navigator.share({ files: [f] }).then(() => true, (e) => { if (e.name === 'AbortError') return false; if (e.name !== 'NotAllowedError' || go.asked) { say('Chưa chia sẻ được tệp: ' + e.message, true); return false; } go.asked = true; return new Promise((done) => { const box = openDialog('Tệp đã sẵn sàng', `<p>${esc(name)}</p><div class="row"><button type="button" class="primary" data-a="go">Lưu hoặc chia sẻ</button></div>`, 420); box.onclosed = () => done(false); box.querySelector('[data-a=go]').onclick = () => { box.onclosed = null; box.close(); done(go()); }; }); });   // the share sheet must follow a tap closely; a slow export needs a second one
  return go();   // → true once the file was handed over, false when the sheet was closed
}
function printHere(html) {   // Safari on a phone prints the page itself, never a frame inside it
  document.querySelectorAll('.prt').forEach((q) => q.remove()); const d = new DOMParser().parseFromString(html, 'text/html'), root = document.createElement('div'); root.className = 'prt'; root.id = 'printRoot'; root.innerHTML = d.body.innerHTML;
  for (const text of [...[...d.querySelectorAll('style')].map((q) => q.textContent), 'body>*:not(#printRoot){display:none!important}html,body{height:auto!important;overflow:visible!important;background:#fff!important}']) { const q = document.createElement('style'); q.className = 'prt'; q.media = 'print'; q.textContent = text; document.head.appendChild(q); }
  document.body.appendChild(root); setTimeout(() => { window.print(); setTimeout(() => window.addEventListener('pointerdown', () => document.querySelectorAll('.prt').forEach((q) => q.remove()), { once: true, capture: true }), 1000); }, 60);
}
