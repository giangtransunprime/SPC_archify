// Pictures that carry the diagram they show, so that a PNG or SVG file opens again as a diagram. Also reads the ones draw.io writes.
import { crc32, utf8 } from './zip.mjs';
import { xesc } from './text.mjs';

const KEY = 'spc-project', SIG = [137, 80, 78, 71, 13, 10, 26, 10], latin = (u8) => { let s = ''; for (let i = 0; i < u8.length; i += 8192) s += String.fromCharCode(...u8.subarray(i, i + 8192)); return s; };
const isPng = (u8) => SIG.every((b, i) => u8[i] === b);
function* chunks(u8) { const v = new DataView(u8.buffer, u8.byteOffset, u8.byteLength); let at = 8; while (at + 12 <= u8.length) { const n = v.getUint32(at); if (at + 12 + n > u8.length) return; yield { at, type: latin(u8.subarray(at + 4, at + 8)), data: u8.subarray(at + 8, at + 8 + n) }; at += 12 + n; } }
export function packPng(u8, text) {   // the picture with an iTXt entry before its end
  if (!isPng(u8)) return u8; let end = -1; for (const c of chunks(u8)) if (c.type === 'IEND') end = c.at; if (end < 0) return u8;
  const body = utf8('iTXt' + KEY + '\0\0\0\0\0' + text), out = new Uint8Array(u8.length + body.length + 8), v = new DataView(out.buffer);
  out.set(u8.subarray(0, end)); v.setUint32(end, body.length - 4); out.set(body, end + 4); v.setUint32(end + 4 + body.length, crc32(body)); out.set(u8.subarray(end), end + 8 + body.length); return out;
}
export const packSvg = (svg, text) => svg.replace(/^(<svg\b[^>]*>)/, (m) => m + `<metadata id="${KEY}">${xesc(text)}</metadata>`);
const unesc = (t) => t.replace(/&(?:lt|gt|quot|apos|amp|#(\d+)|#x([\da-f]+));/gi, (m, d, h) => (d || h ? String.fromCodePoint(Math.min(0x10ffff, parseInt(d || h, d ? 10 : 16))) : { '&lt;': '<', '&gt;': '>', '&quot;': '"', '&apos;': "'", '&amp;': '&' }[m.toLowerCase()]));
const uri = (t) => { if (!/^\s*%3C/i.test(t)) return t; try { return decodeURIComponent(t); } catch (e) { return t; } };
export function unpackPng(u8) {   // the text of the diagram inside, '' when the picture carries none
  if (!isPng(u8)) return ''; for (const { type, data } of chunks(u8)) {
    if (type !== 'iTXt' && type !== 'tEXt') continue; const z = data.indexOf(0), key = latin(data.subarray(0, Math.max(0, z)));
    if (type === 'tEXt') { if (key === 'mxfile') return uri(latin(data.subarray(z + 1))); continue; } if ((key !== KEY && key !== 'mxfile') || data[z + 1]) continue;
    let at = z + 3; for (let n = 0; n < 2; n++) at = data.indexOf(0, at) + 1; return uri(new TextDecoder().decode(data.subarray(at)));
  } return '';
}
export function unpackSvg(text) {
  const m = text.match(new RegExp(`<metadata id="${KEY}">([\\s\\S]*?)</metadata>`)); if (m) return unesc(m[1]);
  const c = text.slice(0, 5e6).match(/^[\s\S]*?<svg\b[^>]*?\scontent="([^"]*)"/i); return c ? uri(unesc(c[1])) : '';
}
