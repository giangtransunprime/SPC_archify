// Connectors of the free drawing page: where they attach, the way they take, their line ends and labels.
// get(id) returns the shape an end is glued to. An end is {shape, port, at, row} or {x, y}; without port the side is chosen by position.
import { FONT, color, num, r2, textWidth, wrapText, xesc } from './text.mjs';
import { ERD_ROW, LABEL_ROOM, SHAPE, below, erdRowY } from './shapes.mjs';

export const SIDES = { t: [0, -1], r: [1, 0], b: [0, 1], l: [-1, 0] };
export const OPP = { t: 'b', b: 't', l: 'r', r: 'l' };
export const rotAbout = (s, x, y, sign) => {   // a point turned about the centre of s by its angle (sign -1 turns it back)
  if (!s.rot) return { x, y }; const cx = s.x + s.w / 2, cy = s.y + s.h / 2, a = sign * s.rot * Math.PI / 180, dx = x - cx, dy = y - cy;
  return { x: cx + dx * Math.cos(a) - dy * Math.sin(a), y: cy + dx * Math.sin(a) + dy * Math.cos(a) };
};
const outline = (s) => { const k = SHAPE[s.type]; return (k?.pgx || k?.pg)?.(s.w, s.h) || null; };
function scan(pts, v, axis, far) {   // where a line across the outline first meets it from outside; axis 0: vertical line x = v
  let best = null; for (let i = 0; i < pts.length; i++) { const p = pts[i], q = pts[(i + 1) % pts.length], a = p[axis], b = q[axis]; if ((a - v) * (b - v) > 0) continue; const o = 1 - axis, t = a === b ? 0 : (v - a) / (b - a); for (const c of a === b ? [p[o], q[o]] : [p[o] + (q[o] - p[o]) * t]) if (best === null || (far ? c > best : c < best)) best = c; }
  return best;
}
export function portPoint(s, port, at) {   // a point on side `port`, a fraction `at` along it, on the real outline, turned with the shape
  const f = num(at, .5, 0, 1), { x, y, w, h } = s, across = port === 't' || port === 'b', far = port === 'b' || port === 'r', k = SHAPE[s.type]; let px = across ? x + w * f : far ? x + w : x, py = across ? (far ? y + h : y) : y + h * f;
  if (k?.round) { const z = Math.sqrt(Math.max(0, 1 - ((f - .5) * 2) ** 2)); if (across) py = y + h / 2 + (far ? 1 : -1) * h / 2 * z; else px = x + w / 2 + (far ? 1 : -1) * w / 2 * z; } else {
    const g = outline(s), c = g && scan(g, across ? w * f : h * f, across ? 0 : 1, far); if (c !== null && c !== undefined && c !== false) { if (across) py = y + c; else px = x + c; }
  }
  return rotAbout(s, px, py, 1);
}
export function outlineHit(s, tx, ty) {   // where the line from the centre of s towards a point leaves the shape
  const T = rotAbout(s, tx, ty, -1), cx = s.x + s.w / 2, cy = s.y + s.h / 2, dx = T.x - cx, dy = T.y - cy; if (!dx && !dy) return rotAbout(s, cx, s.y, 1); let k;
  if (SHAPE[s.type]?.round) k = 1 / Math.hypot(dx / (s.w / 2), dy / (s.h / 2)); else {
    const g = outline(s) || [[0, 0], [s.w, 0], [s.w, s.h], [0, s.h]]; k = 0;
    for (let i = 0; i < g.length; i++) { const ax = g[i][0] - s.w / 2, ay = g[i][1] - s.h / 2, q = g[(i + 1) % g.length], ex = q[0] - s.w / 2 - ax, ey = q[1] - s.h / 2 - ay, z = dx * ey - dy * ex; if (Math.abs(z) < 1e-9) continue; const t = (ax * ey - ay * ex) / z, u = (ax * dy - ay * dx) / z; if (t > 0 && u >= -1e-6 && u <= 1 + 1e-6) k = Math.max(k, t); }
    if (!k) k = Math.min(s.w / 2 / Math.abs(dx || 1e-9), s.h / 2 / Math.abs(dy || 1e-9));
  }
  return rotAbout(s, cx + dx * k, cy + dy * k, 1);
}
export function facingSide(s, o) {   // side of s that looks at o, a shape or a point
  const ow = o.w || 0, oh = o.h || 0, gx = Math.max(o.x - (s.x + s.w), s.x - (o.x + ow)), gy = Math.max(o.y - (s.y + s.h), s.y - (o.y + oh)), dx = o.x + ow / 2 - (s.x + s.w / 2), dy = o.y + oh / 2 - (s.y + s.h / 2);
  const side = gx < 0 && gy < 0 ? Math.abs(dx) * s.h > Math.abs(dy) * s.w : gx > gy; return side ? (dx >= 0 ? 'r' : 'l') : dy >= 0 ? 'b' : 't';
}
const hasRow = (s, q) => s.type === 'erd' && q.row >= 0 && (s.attrs || [])[q.row];
export function endPoint(e, k, get) {   // {x, y, side} of one end
  const q = e[k] || {}, s = q.shape && get(q.shape); if (!s) return { x: num(q.x, 0), y: num(q.y, 0), side: null };
  const oq = e[k === 'a' ? 'b' : 'a'] || {}, os = oq.shape && get(oq.shape), wp = e.wp?.length ? (k === 'a' ? e.wp[0] : e.wp[e.wp.length - 1]) : null, other = wp || os || { x: num(oq.x, 0), y: num(oq.y, 0) };
  if (s.type === 'erd' && (hasRow(s, q) || !q.port)) { const side = q.port === 'l' || q.port === 'r' ? q.port : other.x + (other.w || 0) / 2 < s.x + s.w / 2 ? 'l' : 'r'; if (hasRow(s, q)) return { x: side === 'r' ? s.x + s.w : s.x, y: erdRowY(s, q.row), side }; }
  if (SIDES[q.port]) { const p = portPoint(s, q.port, q.at); return { x: p.x, y: p.y, side: turned(q.port, s.rot) }; }
  if (e.kind === 'elbow' || e.kind === 'curved') { const side = facingSide(s, other), p = portPoint(s, side, .5); return { x: p.x, y: p.y, side: turned(side, s.rot) }; }
  const to = wp || (os ? (SIDES[oq.port] ? portPoint(os, oq.port, oq.at) : { x: os.x + os.w / 2, y: os.y + os.h / 2 }) : other), p = outlineHit(s, to.x, to.y); return { x: p.x, y: p.y, side: null };
}
const turned = (side, rot) => { const n = Math.round(((num(rot, 0) % 360) + 360) % 360 / 90) % 4, o = ['t', 'r', 'b', 'l']; return n ? o[(o.indexOf(side) + n) % 4] : side; };

// ---------- the way ----------
const toward = (P, Q) => (Math.abs(Q.x - P.x) >= Math.abs(Q.y - P.y) ? (Q.x >= P.x ? 'r' : 'l') : Q.y >= P.y ? 'b' : 't');
const straightOut = (pts) => {   // without repeated points and points on a straight stretch
  const o = []; for (const p of pts) { const a = o[o.length - 1], b = o[o.length - 2]; if (a && Math.abs(a.x - p.x) < .01 && Math.abs(a.y - p.y) < .01) continue; if (b && ((Math.abs(a.x - b.x) < .01 && Math.abs(a.x - p.x) < .01 && (a.y - b.y) * (p.y - a.y) >= 0) || (Math.abs(a.y - b.y) < .01 && Math.abs(a.y - p.y) < .01 && (a.x - b.x) * (p.x - a.x) >= 0))) o.pop(); o.push(p); } return o.length > 1 ? o : [pts[0], pts[pts.length - 1]];
};
const STUB = 24;
function elbow(A, B, e, boxA, boxB) {
  const sa = A.side || toward(A, B), sb = B.side || toward(B, A), ha = sa === 'l' || sa === 'r', hb = sb === 'l' || sb === 'r', P = (x, y) => ({ x, y });
  if (e.wp?.length) {   // bends placed by hand: the first and last follow their end
    const w = e.wp.map((q) => P(q.x, q.y)), z = w.length - 1; if (ha) w[0].y = A.y; else w[0].x = A.x; if (z || (hb ? ha !== hb : ha !== hb)) { if (hb) w[z].y = B.y; else w[z].x = B.x; }
    const out = [A]; let flat = ha; for (const q of [...w, B]) { const p = out[out.length - 1]; if (Math.abs(p.x - q.x) > .01 && Math.abs(p.y - q.y) > .01) { out.push(flat ? P(q.x, p.y) : P(p.x, q.y)); flat = !flat; } const l = out[out.length - 1]; if (Math.abs(l.x - q.x) > .01 || Math.abs(l.y - q.y) > .01) flat = Math.abs(l.x - q.x) > .01 ? false : true; out.push(q); }
    return straightOut(out);
  }
  if (Number.isFinite(e.bend)) { if (ha && hb) return [A, P(e.bend, A.y), P(e.bend, B.y), B]; if (!ha && !hb) return [A, P(A.x, e.bend), P(B.x, e.bend), B]; }
  const na = SIDES[sa], nb = SIDES[sb], face = sa === OPP[sb] && (ha ? (B.x - A.x) * na[0] : (B.y - A.y) * na[1]), off = face > 0 ? (ha ? B.y - A.y : B.x - A.x) : 0, st = face > 0 ? Math.min(STUB, face / 2) : STUB, a = P(A.x + na[0] * st, A.y + na[1] * st), b = P(B.x + nb[0] * st, B.y + nb[1] * st), list = [], add = (...m) => list.push([A, a, ...m, b, B]);
  if (off && Math.abs(off) < 6) { const k = ha ? 'y' : 'x', set = (q) => SIDES[q?.port] || q?.row >= 0; if (boxB && !set(e.b)) return [A, { ...B, [k]: A[k] }]; if (boxA && !set(e.a)) return [{ ...A, [k]: B[k] }, B]; if (Math.abs(off) < 2) return [A, B]; }   // almost in line: one end slides along its side instead of a tiny step
  const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2; if (ha) add(P(mx, a.y), P(mx, b.y)); add(P(a.x, my), P(b.x, my)); if (!ha) add(P(mx, a.y), P(mx, b.y)); add(P(b.x, a.y)); add(P(a.x, b.y));
  const box = [boxA, boxB].filter(Boolean);
  if (box.length) {
    const L = Math.min(...box.map((q) => q.x), a.x, b.x) - (ha ? 0 : STUB), R = Math.max(...box.map((q) => q.x + q.w), a.x, b.x) + (ha ? 0 : STUB), T = Math.min(...box.map((q) => q.y), a.y, b.y) - (ha ? STUB : 0), D = Math.max(...box.map((q) => q.y + q.h), a.y, b.y) + (ha ? STUB : 0);
    for (const x of [L, R]) add(P(x, a.y), P(x, b.y)); for (const y of [T, D]) add(P(a.x, y), P(b.x, y));
    if (boxA && boxB) { const gx = boxA.x + boxA.w < boxB.x ? (boxA.x + boxA.w + boxB.x) / 2 : boxB.x + boxB.w < boxA.x ? (boxB.x + boxB.w + boxA.x) / 2 : null, gy = boxA.y + boxA.h < boxB.y ? (boxA.y + boxA.h + boxB.y) / 2 : boxB.y + boxB.h < boxA.y ? (boxB.y + boxB.h + boxA.y) / 2 : null; if (gx !== null) add(P(gx, a.y), P(gx, b.y)); if (gy !== null) add(P(a.x, gy), P(b.x, gy)); }
  }
  const cuts = (p, q, r) => r && Math.min(p.x, q.x) < r.x + r.w - 1 && Math.max(p.x, q.x) > r.x + 1 && Math.min(p.y, q.y) < r.y + r.h - 1 && Math.max(p.y, q.y) > r.y + 1; let best = null, low = Infinity;
  for (const raw of list) { const pts = straightOut(raw); let c = pts.length * 14; for (let i = 0; i < pts.length - 1; i++) { const p = pts[i], q = pts[i + 1], n = pts[i + 2]; c += Math.abs(q.x - p.x) + Math.abs(q.y - p.y); if (cuts(p, q, boxA) || cuts(p, q, boxB)) c += 3000; if (n && (q.x - p.x) * (n.x - q.x) + (q.y - p.y) * (n.y - q.y) < 0) c += 4000; } if (c < low - .5) { low = c; best = pts; } }
  return best;
}
function curve(A, B, e) {
  const wp = e.wp || [], out = [];
  if (wp.length) {   // a smooth curve through every waypoint (Catmull-Rom, sampled)
    const c = [A, ...wp, B]; for (let i = 0; i < c.length - 1; i++) { const p0 = c[i - 1] || c[i], p1 = c[i], p2 = c[i + 1], p3 = c[i + 2] || c[i + 1]; for (let k = 0; k < 14; k++) { const t = k / 14, u = t * t, v = u * t, f = (q) => .5 * (2 * p1[q] + (-p0[q] + p2[q]) * t + (2 * p0[q] - 5 * p1[q] + 4 * p2[q] - p3[q]) * u + (-p0[q] + 3 * p1[q] - 3 * p2[q] + p3[q]) * v); out.push({ x: f('x'), y: f('y') }); } } out.push({ x: B.x, y: B.y }); return out;
  }
  const dist = Math.hypot(B.x - A.x, B.y - A.y), z = Math.min(120, 30 + dist * .35), dir = (P, Q) => (P.side ? SIDES[P.side] : [(Q.x - P.x) / (dist || 1), (Q.y - P.y) / (dist || 1)]), na = dir(A, B), nb = dir(B, A);
  let c1 = { x: A.x + na[0] * z, y: A.y + na[1] * z }, c2 = { x: B.x + nb[0] * z, y: B.y + nb[1] * z }; if (e.cp) { c1 = { x: (8 * e.cp.x - A.x - B.x) / 6, y: (8 * e.cp.y - A.y - B.y) / 6 }; c2 = c1; }   // old files: the curve passes through one dragged point
  for (let i = 0; i <= 24; i++) { const t = i / 24, u = 1 - t, f = (q) => u * u * u * A[q] + 3 * u * u * t * c1[q] + 3 * u * t * t * c2[q] + t * t * t * B[q]; out.push({ x: f('x'), y: f('y') }); } return out;
}
export function edgePoints(e, get) {   // the line as a list of points, from end a to end b
  const A = endPoint(e, 'a', get), B = endPoint(e, 'b', get); if (e.kind === 'curved') return curve(A, B, e); if (e.kind !== 'elbow') return e.wp?.length ? [A, ...e.wp, B] : [A, B];
  const box = (k) => { const s = e[k]?.shape && get(e[k].shape); return s && !s.rot ? s : null; }; return elbow(A, B, e, box('a'), box('b'));
}
export function alongPath(pts, f) {   // the point a fraction f along the line, with the direction there
  let total = 0; for (let i = 0; i < pts.length - 1; i++) total += Math.hypot(pts[i + 1].x - pts[i].x, pts[i + 1].y - pts[i].y); let left = total * f;
  for (let i = 0; i < pts.length - 1; i++) { const p = pts[i], q = pts[i + 1], L = Math.hypot(q.x - p.x, q.y - p.y); if (L > 0 && left <= L + 1e-6) return { x: p.x + (q.x - p.x) * left / L, y: p.y + (q.y - p.y) * left / L, dx: (q.x - p.x) / L, dy: (q.y - p.y) / L }; left -= L; }
  const z = pts[pts.length - 1]; return { x: z.x, y: z.y, dx: 1, dy: 0 };
}
export const segDist = (x, y, a, b) => { const dx = b.x - a.x, dy = b.y - a.y, l = dx * dx + dy * dy || 1, t = Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / l)); return Math.hypot(x - (a.x + t * dx), y - (a.y + t * dy)); };
function drawPath(pts, round, jumps) {   // corners rounded, small arcs where the line crosses others
  const n = pts.length; let o = `M${r2(pts[0].x)} ${r2(pts[0].y)}`; const J = 5;
  for (let i = 1; i < n; i++) {
    const p = pts[i - 1], q = pts[i], L = Math.hypot(q.x - p.x, q.y - p.y) || 1, ux = (q.x - p.x) / L, uy = (q.y - p.y) / L, cut = i < n - 1 && round ? Math.min(round, L / 2, Math.hypot(pts[i + 1].x - q.x, pts[i + 1].y - q.y) / 2) : 0, from = i > 1 && round ? Math.min(round, L / 2) : 0;
    let last = -J; for (const t of (jumps?.[i - 1] || []).sort((a, b) => a - b)) if (t > from + J + 1 && t < L - cut - J - 1 && t - last > 2 * J) { o += `L${r2(p.x + ux * (t - J))} ${r2(p.y + uy * (t - J))}A${J} ${J} 0 0 1 ${r2(p.x + ux * (t + J))} ${r2(p.y + uy * (t + J))}`; last = t; }
    o += `L${r2(q.x - ux * cut)} ${r2(q.y - uy * cut)}`; if (cut) { const z = pts[i + 1], M = Math.hypot(z.x - q.x, z.y - q.y) || 1; o += `Q${r2(q.x)} ${r2(q.y)} ${r2(q.x + (z.x - q.x) / M * cut)} ${r2(q.y + (z.y - q.y) / M * cut)}`; }
  }
  return o;
}
export function crossings(pts, others) {   // for each stretch, how far along it other lines cross
  return pts.slice(0, -1).map((p, i) => { const q = pts[i + 1], rx = q.x - p.x, ry = q.y - p.y, L = Math.hypot(rx, ry), out = []; for (const o of others) for (let j = 0; j < o.length - 1; j++) { const a = o[j], sx = o[j + 1].x - a.x, sy = o[j + 1].y - a.y, z = rx * sy - ry * sx; if (Math.abs(z) < 1e-6) continue; const t = ((a.x - p.x) * sy - (a.y - p.y) * sx) / z, u = ((a.x - p.x) * ry - (a.y - p.y) * rx) / z; if (t > 0 && t < 1 && u > .001 && u < .999) out.push(t * L); } return out; });
}

// ---------- line ends ----------
export const ENDS = [['none', 'Không'], ['arrow', 'Mũi tên đặc'], ['open', 'Mũi tên hở'], ['tri', 'Tam giác rỗng (kế thừa)'], ['dia', 'Thoi rỗng (tập hợp)'], ['diaf', 'Thoi đặc (hợp thành)'], ['dot', 'Chấm đặc'], ['circ', 'Vòng tròn rỗng'], ['bar', 'Vạch ngang'], ['cross', 'Dấu chéo'], ['one', 'Chân chim: đúng một'], ['zone', 'Chân chim: không hoặc một'], ['many', 'Chân chim: nhiều'], ['omany', 'Chân chim: một hoặc nhiều'], ['zmany', 'Chân chim: không hoặc nhiều']];
const KNOWN = new Set(ENDS.map((q) => q[0]));
export const headsOf = (e) => ({ a: KNOWN.has(e.ha) ? e.ha : e.arrow === 'both' ? 'arrow' : 'none', b: KNOWN.has(e.hb) ? e.hb : e.arrow === 'end' || e.arrow === 'both' ? 'arrow' : 'none' });
export function lineEnd(kind, tip, from, c, sw) {
  const L = Math.hypot(tip.x - from.x, tip.y - from.y) || 1, ux = (tip.x - from.x) / L, uy = (tip.y - from.y) / L, k = .8 + sw * .16, at = (back, side) => `${r2(tip.x - ux * back * k - uy * side * k)} ${r2(tip.y - uy * back * k + ux * side * k)}`, ln = (p) => `<path d="${p}" fill="none" stroke="${c}" stroke-width="${r2(sw)}" stroke-linecap="round" stroke-linejoin="round"/>`, fig = (p, f) => `<path d="${p}Z" fill="${f}" stroke="${c}" stroke-width="${r2(Math.min(sw, 2))}" stroke-linejoin="round"/>`, dot = (back, r, f) => { const [x, y] = at(back, 0).split(' '); return `<circle cx="${x}" cy="${y}" r="${r2(r * k)}" fill="${f}" stroke="${c}" stroke-width="${r2(Math.min(sw, 2))}"/>`; };
  switch (kind) {
    case 'arrow': return `<path d="M${at(0, 0)}L${at(11, 5)}L${at(11, -5)}Z" fill="${c}"/>`;
    case 'open': return ln(`M${at(10, 5.5)}L${at(.5, 0)}L${at(10, -5.5)}`);
    case 'tri': return fig(`M${at(0, 0)}L${at(13, 7)}L${at(13, -7)}`, '#ffffff');
    case 'dia': case 'diaf': return fig(`M${at(0, 0)}L${at(9, 5)}L${at(18, 0)}L${at(9, -5)}`, kind === 'dia' ? '#ffffff' : c);
    case 'dot': return dot(4, 4, c); case 'circ': return dot(5, 5, '#ffffff'); case 'bar': return ln(`M${at(5, 6)}L${at(5, -6)}`); case 'cross': return ln(`M${at(4, 5)}L${at(14, -5)}M${at(4, -5)}L${at(14, 5)}`);
    case 'one': return ln(`M${at(9, 6)}L${at(9, -6)}M${at(13, 6)}L${at(13, -6)}`); case 'zone': return ln(`M${at(8, 6)}L${at(8, -6)}`) + dot(16, 4, '#ffffff');
    case 'many': return ln(`M${at(0, 6.5)}L${at(12, 0)}L${at(0, -6.5)}`); case 'omany': return ln(`M${at(0, 6.5)}L${at(12, 0)}L${at(0, -6.5)}M${at(15, 6)}L${at(15, -6)}`); case 'zmany': return ln(`M${at(0, 6.5)}L${at(12, 0)}L${at(0, -6.5)}`) + dot(17, 4, '#ffffff');
  }
  return '';
}

// ---------- relationships between tables ----------
export const RCARD = [['1:1', '1', '1'], ['1:N', '1', 'N'], ['N:1', 'N', '1'], ['N:N', 'N', 'N']];
export const cardOf = (e) => (RCARD.find((c) => c[1] === (e.ca || '') && c[2] === (e.cb || '')) || [''])[0];
export const isRelation = (e, get) => !!(e.a?.shape && e.b?.shape && get(e.a.shape)?.type === 'erd' && get(e.b.shape)?.type === 'erd');
const REL_COLORS = ['#1f6feb', '#0f9d58', '#c2185b', '#e08600', '#d1361b', '#8e44ad', '#00838f', '#5b6b7a'];
export function lineColor(e, rel) {   // a relationship gets a colour of its own unless one was picked; the two old default greys count as not picked
  const c = color(e.color, ''); if (!rel) return c || '#1d1d1f'; if (c && c !== '#1d1d1f' && c !== '#4b5563') return c; let h = 7; for (const q of String(e.id)) h = (h * 31 + q.charCodeAt(0)) >>> 0; return REL_COLORS[h % REL_COLORS.length];
}

// ---------- drawing ----------
export const dashOf = (e) => (e.dstyle === 'dot' ? '2 4' : e.dstyle === 'dashdot' ? '10 4 2 4' : e.dstyle === 'dash' || e.dash ? '7 5' : '');
export function labelBox(e, pts) {   // where the label sits: the middle of the line plus the distance it was dragged
  const fs = num(e.fs, 12, 6, 60), lines = wrapText(e.label || '', 190, fs, e.bold), w = Math.max(...lines.map((l) => textWidth(l, fs, e.bold))) + 10, h = lines.length * fs * 1.25 + 5, m = alongPath(pts, .5), o = Array.isArray(e.lo) ? e.lo : [0, 0], x = m.x + num(o[0], 0), y = m.y + num(o[1], 0);
  return { x: x - w / 2, y: y - h / 2, w, h, fs, lines };
}
const midArrows = (pts, dir, c) => {   // filter direction, as in Power BI: small arrows in the middle of the line
  if (!dir) return ''; const m = alongPath(pts, .5), tri = (x, y, s) => { const ux = m.dx * s, uy = m.dy * s; return `<polygon points="${r2(x + ux * 7)},${r2(y + uy * 7)} ${r2(x - ux * 5 - uy * 5.5)},${r2(y - uy * 5 + ux * 5.5)} ${r2(x - ux * 5 + uy * 5.5)},${r2(y - uy * 5 - ux * 5.5)}" fill="${c}"/>`; };
  return dir === 'ab' ? tri(m.x, m.y, 1) : dir === 'ba' ? tri(m.x, m.y, -1) : dir === 'both' ? tri(m.x - m.dx * 8, m.y - m.dy * 8, -1) + tri(m.x + m.dx * 8, m.y + m.dy * 8, 1) : '';
};
export function edgeMarkup(e, get, o = {}) {   // o: lit true (glows) | false (dimmed), jumps (lines drawn before), attrs, pts
  const pts = o.pts || edgePoints(e, get), c = lineColor(e, o.rel ?? isRelation(e, get)), sw = num(e.sw, 1.6, .2, 30), n = pts.length, dash = dashOf(e), heads = headsOf(e), p = drawPath(pts, e.kind === 'elbow' ? num(e.r, 6, 0, 60) : 0, o.jumps?.length && e.kind !== 'curved' ? crossings(pts, o.jumps) : null);
  let m = o.lit ? `<path d="${p}" fill="none" stroke="${c}" stroke-width="${r2(sw + 7)}" stroke-opacity=".22" stroke-linejoin="round"/><path d="${p}" fill="none" stroke="#007aff" stroke-width="${r2(sw + 2.5)}" stroke-opacity=".55" stroke-linejoin="round"/>` : '';
  m += `<path d="${p}" fill="none" stroke="${c}" stroke-width="${r2(sw)}" stroke-linejoin="round"${dash ? ` stroke-dasharray="${dash}"` : ''}/>` + midArrows(pts, e.fdir, c) + lineEnd(heads.b, pts[n - 1], pts[n - 2], c, sw) + lineEnd(heads.a, pts[0], pts[1], c, sw);
  for (const [t, a, b, head] of [[e.ca, pts[0], pts[1], heads.a], [e.cb, pts[n - 1], pts[n - 2], heads.b]]) if (t !== undefined && t !== '' && t !== null) { const L = Math.hypot(b.x - a.x, b.y - a.y) || 1, ux = (b.x - a.x) / L, uy = (b.y - a.y) / L, tw = textWidth(t, 12, true) / 2, out = (head === 'none' ? 6 : 18) + Math.abs(ux) * tw + 2, side = 9 + Math.abs(uy) * tw * .8; m += `<text x="${r2(a.x + ux * out + Math.abs(uy) * side)}" y="${r2(a.y + uy * out - Math.abs(ux) * side + 4 + (uy ? uy * 4 : 0))}" font-family='${FONT}' font-size="12" font-weight="700" fill="${c}" text-anchor="middle">${xesc(t)}</text>`; }
  if (e.label) { const b = labelBox(e, pts); m += `<rect x="${r2(b.x)}" y="${r2(b.y)}" width="${r2(b.w)}" height="${r2(b.h)}" rx="4" fill="${color(e.lbg, '#ffffff')}"/>` + b.lines.map((l, i) => `<text x="${r2(b.x + b.w / 2)}" y="${r2(b.y + 2.5 + b.fs * (.97 + i * 1.25))}" font-family='${FONT}' font-size="${b.fs}" fill="${c}"${e.bold ? ' font-weight="700"' : ''} text-anchor="middle">${xesc(l)}</text>`).join(''); }
  return `<g${o.attrs || ''}${o.lit === false ? ' opacity=".18"' : ''}>${m}</g>`;
}
export { ERD_ROW, LABEL_ROOM, below };
