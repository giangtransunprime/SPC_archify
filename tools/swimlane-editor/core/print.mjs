// Pictures on sheets of paper: where a large one is cut, what is printed above and below it, and the page that prints them.
import { num, r2, xesc } from './text.mjs';
import { scopeIds } from './links.mjs';

const MM = 25.4 / 96;   // one pixel of a drawing at its own size, in millimetres
/* Pieces of [a, z] no longer than first, then next. lines: good places to cut; spans: [from, to] of things that should stay whole. */
export function cutAxis(a, z, first, next, { lines = [], spans = [] } = {}) {
  const out = []; let at = a, len = first;
  while (z - at > len + .5 && out.length < 400) {
    const least = at + len * .35, end = at + len, good = lines.filter((v) => v > least && v <= end + .01); let c = good.length ? Math.max(...good) : end;
    const line = good.length > 0; for (let n = 0; n < 40; n++) { const hit = spans.filter(([s, e]) => s < c - .01 && e > c + .01 && e - s < (line ? 24 : len * .6));   // at a line only a small label can be in the way: it goes to the next sheet
      if (!hit.length) break; c = Math.min(...hit.map((q) => q[0])) - 2; if (c <= least) { c = line ? Math.max(...good) : end; break; } }
    out.push([at, c]); at = c; len = next;
  }
  out.push([at, z]); return out;
}
/* The windows of one picture on sheets with room W × H mm. o.fit: 'page' whole on one sheet | 'width' as wide as the sheet, going on below | 'scale' at o.zoom (1 = its own size)
   geo of the picture: {head: [top, bottom] repeated on every further sheet, rows: [y] lines to cut at, boxes: [[x, y, w, h]]} */
export function sheetsOf(pg, W, H, o = {}) {
  const [x, y, w, h] = String(pg.vb).split(/[\s,]+/).map(Number), geo = pg.geo || {}, fit = o.fit || 'page'; if (fit === 'page') { const k = Math.min(W / w, H / h, MM * 1.6); return [{ x, y, w, h, k, row: 0, col: 0 }]; }
  const k = fit === 'width' ? Math.min(W / w, MM * 1.25) : MM * num(o.zoom, 1, .1, 4), head = geo.head && geo.head[1] > geo.head[0] ? geo.head : null, boxes = geo.boxes || [];
  const cols = fit === 'width' ? [[x, x + w]] : cutAxis(x, x + w, W / k, W / k, { spans: boxes.map((b) => [b[0], b[0] + b[2]]) }), rows = cutAxis(y, y + h, H / k, H / k - (head ? head[1] - head[0] : 0), { lines: geo.rows || [], spans: boxes.map((b) => [b[1], b[1] + b[3]]) });
  return rows.flatMap(([a, b], r) => cols.map(([c, d], q) => ({ x: c, y: a, w: d - c, h: b - a, k, row: r, col: q, ...(r && head ? { head } : {}) })));
}
/* The page to print. items: [{title, info, mark, pages}]; o: {pw, ph, margin (mm), fit, zoom, head: heading and foot, mark: text across every sheet (null: that of each item), name: of the project} → {html, count} */
export function printHtml(items, o) {
  const cw = r2(o.pw - 2 * o.margin - 1), ch = r2(o.ph - 2 * o.margin - 3), top = o.head ? 12 : 0, foot = o.head ? 8 : 0, H = ch - top - foot, sheets = []; let n = 0;   // a little slack: a block that exactly fills the sheet makes WebKit add a blank one
  for (const it of items) for (const pg of it.pages) {
    const id = 'p' + ++n, wins = sheetsOf(pg, cw, H, o), title = it.title + (it.pages.length > 1 && pg.name ? ' - ' + pg.name : '');
    wins.forEach((q, i) => {
      let first = i === 0; const view = (y, h) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${r2(q.x)} ${r2(y)} ${r2(q.w)} ${r2(h)}" style="width:${r2(q.w * q.k)}mm;height:${r2(h * q.k)}mm" font-family="${xesc(pg.font || '')}">${first ? `<g id="${id}">${scopeIds(pg.inner, id + '-')}</g>` : `<use href="#${id}"/>`}</svg>`;
      sheets.push({ it, title, part: wins.length > 1 ? 'phần ' + (i + 1) + '/' + wins.length : '', body: (q.head ? view(q.head[0], q.head[1] - q.head[0]) : '') + view(q.y, q.h), mid: wins.length === 1 });
    });
  }
  const line = (s, i) => { const f = s.it.info || {}, issued = [f.version && 'Lần ban hành ' + f.version, f.effective && 'hiệu lực từ ' + f.effective].filter(Boolean).join(', '); return [`<header><span>${xesc(f.company || '')}</span><b>${xesc(s.title)}${s.part ? ` <i>(${s.part})</i>` : ''}</b><span>${xesc(f.code || '')}</span></header>`, `<footer><span>${xesc(issued || (o.name && o.name !== s.title ? o.name : ''))}</span><span>Trang ${i + 1} / ${sheets.length}</span></footer>`]; };
  const across = (it) => { const t = String(o.mark ?? it.mark ?? '').trim(); return t ? `<div class="wm"><span style="font-size:${r2(Math.min(34, (Math.hypot(cw, ch) * .72) / Math.max(4, t.length * .62)))}mm">${xesc(t)}</span></div>` : ''; };
  const body = sheets.map((s, i) => { const [a, b] = o.head ? line(s, i) : ['', '']; return `<section class="pg">${a}<div class="pic${s.mid ? ' mid' : ''}">${s.body}</div>${b}${across(s.it)}</section>`; }).join('');
  const html = `<!doctype html><html><head><meta charset="utf-8"><title>${xesc(o.name || '')}</title><style>@page{size:${o.pw}mm ${o.ph}mm;margin:${o.margin}mm}html,body{margin:0;background:#fff;-webkit-print-color-adjust:exact;print-color-adjust:exact}.pg{position:relative;box-sizing:border-box;width:${cw}mm;height:${ch}mm;break-after:page;page-break-after:always;overflow:hidden;font-family:"Helvetica Neue",Arial,sans-serif;color:#1d1d1f}.pg:last-child{break-after:auto;page-break-after:auto}.pic{height:${r2(H)}mm;overflow:hidden}.pic svg{display:block;margin:0 auto}.mid{display:flex;align-items:center;justify-content:center}header,footer{display:flex;justify-content:space-between;align-items:baseline;gap:6mm;box-sizing:border-box}header{height:12mm;padding-top:1mm;font-size:9pt}header b{flex:1;text-align:center;font-size:12pt}header i{font-weight:400;font-size:9pt}header span{min-width:24%}header span:last-child{text-align:right}footer{height:8mm;padding-top:2.5mm;font-size:8.5pt;color:#48484a}.wm{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;pointer-events:none}.wm span{transform:rotate(-32deg);white-space:nowrap;font-weight:700;color:rgba(0,0,0,.09)}
@media screen{html{background:#d8d8dd}body{background:none;padding:6mm}.pg{width:${o.pw}mm;height:${o.ph}mm;padding:${o.margin}mm;margin:0 0 6mm;background:#fff;box-shadow:0 1mm 4mm rgba(0,0,0,.25)}}</style></head><body>${body}</body></html>`;
  return { html, count: sheets.length };
}
