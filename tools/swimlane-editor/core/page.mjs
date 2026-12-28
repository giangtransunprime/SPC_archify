// One HTML file with several diagrams: a bar with their names, windows for linked diagrams and the way back after a jump.
// "Trang HTML" of the editor and the MCP server write the same page.
import { xesc } from './text.mjs';
import { scopeIds } from './links.mjs';
import { PEEK_CSS, peekKit, svgSnapshot } from './peek.mjs';

export const drawingHtml = (title, pages) => `<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${xesc(title)}</title><style>html,body{margin:0;background:#fff}svg.pg{width:100%;max-width:max-content;height:auto;display:block;margin:0 auto}</style></head><body>${pages.map((p) => `<svg class="pg" data-page="${xesc(p.name || '')}" viewBox="${p.vb}" width="${Math.round(p.w)}" xmlns="http://www.w3.org/2000/svg" font-family="${xesc(p.font || 'sans-serif')}">${p.inner}</svg>`).join('')}</body></html>`;

function run(kit, snap, scope) {   // works in the exported page; carried as text, so nothing from outside may be used here
  const all = JSON.parse(document.getElementById('spcTabs').textContent), view = document.querySelector('.view'), tabs = [...document.querySelectorAll('.top [data-i]')], back = document.querySelector('.back'), low = (t) => String(t || '').trim().toLowerCase(), find = (t) => all.findIndex((d) => low(d.title) === low(t)), frames = [], shots = new Map(); let now = 0, trail = [], n = 0;
  const loaded = (f) => new Promise((ok) => { f.addEventListener('load', ok, { once: true }); });
  async function draw(d) {   // the pages of one diagram as plain svg
    const doc = new DOMParser().parseFromString(d.html, 'text/html');
    if (d.drawn) { const list = [...doc.querySelectorAll('svg.pg')]; for (const s of list) await fill(s); return list.map((s) => ({ name: s.getAttribute('data-page'), vb: s.getAttribute('viewBox'), font: s.getAttribute('font-family'), inner: s.innerHTML })); }
    const f = document.createElement('iframe'); f.style.cssText = 'position:fixed;left:-20000px;top:0;width:1400px;height:900px;border:0'; f.setAttribute('aria-hidden', 'true');
    f.srcdoc = `<!doctype html><html data-theme="light" data-preset="${doc.documentElement.getAttribute('data-preset') || 'classic'}"><head><meta charset="utf-8">${[...doc.querySelectorAll('style')].map((s) => s.outerHTML).join('')}</head><body><div class="diagram-container">${doc.querySelector('.diagram-container svg').outerHTML}</div></body></html>`; document.body.appendChild(f);
    try { await loaded(f); return [{ name: '', font: 'sans-serif', ...snap(f.contentDocument.querySelector('svg'), d.links || {}) }]; } finally { f.remove(); }
  }
  function pages(title) { const i = find(title); if (!shots.has(i)) shots.set(i, draw(all[i])); return shots.get(i).then((list) => list.map((q) => ({ ...q, inner: scope(q.inner, 'pk' + ++n + '-') }))); }
  async function fill(root) {   // blocks whose picture was left to this page
    for (const g of root.querySelectorAll('[data-live]')) {
      const t = g.getAttribute('data-live'); if (find(t) < 0 || g.childNodes.length) continue; let q; try { const l = await pages(t); q = l[+g.getAttribute('data-live-page')] || l[0]; } catch (e) { q = null; } if (!q || !q.inner) continue;
      const [x, y, w, h] = q.vb.trim().split(/[\s,]+/).map(Number), fit = g.getAttribute('data-live-fit'), seen = fit === '' ? h : Math.min(h, w * g.getAttribute('height') / g.getAttribute('width')); g.setAttribute('viewBox', [x, y + (h - seen) * (+fit || 0), w, seen].join(' ')); g.setAttribute('preserveAspectRatio', 'xMidY' + (fit === '' ? 'Mid' : 'Min') + ' meet'); g.innerHTML = q.inner;
    }
  }
  const peek = kit({ quiet: true, pages, find: (t) => all[find(t)] || null, say() {}, area: () => view.getBoundingClientRect(), go(t, at) { const i = find(t); if (i < 0) return; if (i !== now) trail.push(now); show(i, at); } });
  function frame(i) {
    if (frames[i]) return frames[i]; const f = frames[i] = document.createElement('iframe'), d = all[i]; f.title = d.title;
    f.ready = loaded(f).then(async () => { peek.dress(f.contentDocument, d.drawn ? null : d.links || {}, () => f.getBoundingClientRect()); if (d.drawn) await fill(f.contentDocument); }); f.srcdoc = d.html; view.appendChild(f); return f;
  }
  function show(i, at) {
    const f = frame(i); now = i; for (const q of view.children) q.classList.toggle('on', q === f); for (const b of tabs) b.classList.toggle('on', +b.dataset.i === i); tabs[i].scrollIntoView({ block: 'nearest', inline: 'nearest' });
    back.hidden = !trail.length; if (trail.length) back.textContent = '‹ Quay lại: ' + all[trail[trail.length - 1]].title; if (at && at.length) f.ready.then(() => peek.flash(f.contentDocument, at));
  }
  for (const b of tabs) b.onclick = () => { trail = []; show(+b.dataset.i); }; back.onclick = () => show(trail.pop());
  document.addEventListener('keydown', (ev) => { if (ev.key === 'Escape' && !peek.closeMenu()) peek.closeTop(); }); show(0);
}

const BAR_CSS = 'html,body{margin:0;height:100%;font:13px/1.4 -apple-system,BlinkMacSystemFont,"Segoe UI",Arial,sans-serif;background:#ececf0;color:#1d1d1f}body{display:flex;flex-direction:column}.top{flex:none;display:flex;gap:6px;align-items:center;padding:7px 12px;background:#fff;border-bottom:1px solid #ddd}.top>b{margin-right:8px;white-space:nowrap}.top nav{display:flex;gap:4px;overflow-x:auto;min-width:0}.top button{flex:none;display:inline-flex;align-items:center;gap:6px;font:inherit;border:0;background:#f0f0f3;color:inherit;padding:6px 12px;border-radius:8px;cursor:pointer;white-space:nowrap}.top button svg{flex:none}.top button.on{background:#dcebff;color:#0058c7;font-weight:600}.top [hidden]{display:none}.top .back{background:#007aff;color:#fff}.view{flex:1;min-height:0;position:relative;background:#fff}.view iframe{position:absolute;inset:0;width:100%;height:100%;border:0;visibility:hidden}.view iframe.on{visibility:visible}.one>.top{display:none}';
/* An address outside the page works in a file with a single diagram too; without one the plain page is enough. */
export const hasUrl = (it) => (it.links ? Object.values(it.links).some((l) => l.some((q) => q.url)) : (it.pages || []).some((p) => /data-tab-link="[^"]*&quot;url&quot;/.test(p.inner)));
/* items: {title, label, color, icon} with {html, links: {object id: [links]}} for a page of archify, or {pages} for a drawing */
export function bundleHtml(name, items) {
  const all = items.map(({ title, label, color, icon, links, html, pages }) => ({ title, label, color, icon, links: links || null, drawn: !!pages, html: pages ? drawingHtml(title, pages) : html }));
  const tabs = all.map((d, i) => `<button type="button" data-i="${i}" title="${xesc(d.label || '')}"><svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="${xesc(d.color || '#6e6e73')}" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" color="${xesc(d.color || '#6e6e73')}" aria-hidden="true">${d.icon || ''}</svg>${xesc(d.title)}</button>`).join('');
  return `<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${xesc(name)}</title><style>${BAR_CSS}${PEEK_CSS}</style></head><body${all.length > 1 ? '' : ' class="one"'}><div class="top"><button type="button" class="back" hidden></button><b>${xesc(name)}</b><nav aria-label="Các sơ đồ">${tabs}</nav></div><div class="view"></div><script type="application/json" id="spcTabs">${JSON.stringify(all).replace(/</g, '\\u003c')}</script><script>(${run})(${peekKit}, ${svgSnapshot}, ${scopeIds});</script></body></html>`;
}
