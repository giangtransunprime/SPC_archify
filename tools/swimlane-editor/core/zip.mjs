// Zip files: what Excel and Word files, and several pictures in one download, are made of.
// Written without compression; read with or without it.
let table;
export function crc32(u8) {
  if (!table) { table = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; table[n] = c >>> 0; } }
  let crc = -1; for (let i = 0; i < u8.length; i++) crc = table[(crc ^ u8[i]) & 255] ^ (crc >>> 8); return (crc ^ -1) >>> 0;
}
export const utf8 = (v) => (typeof v === 'string' ? new TextEncoder().encode(v) : v);

export function zipBytes(files, when = new Date()) {   // files: [{name, data: text or Uint8Array}]
  const parts = [], list = []; let at = 0;
  const time = (when.getHours() << 11) | (when.getMinutes() << 5) | (when.getSeconds() >> 1), date = ((Math.max(1980, when.getFullYear()) - 1980) << 9) | ((when.getMonth() + 1) << 5) | when.getDate();
  for (const f of files) {
    const name = utf8(f.name), data = utf8(f.data), crc = crc32(data), h = new DataView(new ArrayBuffer(30)), c = new DataView(new ArrayBuffer(46));
    h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(10, time, true); h.setUint16(12, date, true); h.setUint32(14, crc, true); h.setUint32(18, data.length, true); h.setUint32(22, data.length, true); h.setUint16(26, name.length, true);
    c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true); c.setUint16(12, time, true); c.setUint16(14, date, true); c.setUint32(16, crc, true); c.setUint32(20, data.length, true); c.setUint32(24, data.length, true); c.setUint16(28, name.length, true); c.setUint32(42, at, true);
    parts.push(new Uint8Array(h.buffer), name, data); list.push(new Uint8Array(c.buffer), name); at += 30 + name.length + data.length;
  }
  const size = list.reduce((n, a) => n + a.length, 0), end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true); end.setUint32(12, size, true); end.setUint32(16, at, true);
  const all = [...parts, ...list, new Uint8Array(end.buffer)], out = new Uint8Array(all.reduce((n, a) => n + a.length, 0)); let p = 0; for (const a of all) { out.set(a, p); p += a.length; } return out;
}

async function inflate(part, limit) {
  const reader = new Blob([part]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader(), out = []; let n = 0;
  for (;;) { const { done, value } = await reader.read(); if (done) break; n += value.length; if (n > limit) { await reader.cancel().catch(() => {}); throw new Error('tệp nén bung ra quá lớn'); } out.push(value); }
  const all = new Uint8Array(n); let p = 0; for (const a of out) { all.set(a, p); p += a.length; } return all;
}
/* {names, text(name), bytes(name)}: entries are unpacked when asked for, never more than `limit` bytes in all. */
export function openZip(bytes, limit = 120e6) {
  const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes), v = new DataView(u8.buffer, u8.byteOffset, u8.byteLength), dir = new Map(), bad = () => new Error('tệp hỏng hoặc không phải tệp nén'); let e = u8.length - 22;
  while (e >= 0 && e > u8.length - 22 - 65536 && v.getUint32(e, true) !== 0x06054b50) e--; if (e < 0 || v.getUint32(e, true) !== 0x06054b50) throw bad();
  let p = v.getUint32(e + 16, true); const count = v.getUint16(e + 10, true), name = new TextDecoder();
  for (let i = 0; i < count; i++) {
    if (p + 46 > u8.length || v.getUint32(p, true) !== 0x02014b50) throw bad(); const nl = v.getUint16(p + 28, true), xl = v.getUint16(p + 30, true), cl = v.getUint16(p + 32, true);
    dir.set(name.decode(u8.subarray(p + 46, p + 46 + nl)), { how: v.getUint16(p + 10, true), size: v.getUint32(p + 20, true), at: v.getUint32(p + 42, true), locked: !!(v.getUint16(p + 8, true) & 1) }); p += 46 + nl + xl + cl;
  }
  const read = async (n) => {
    const f = dir.get(n); if (!f) return null; if (f.locked) throw new Error('tệp có mật khẩu'); if (f.at + 30 > u8.length) throw bad();
    const s = f.at + 30 + v.getUint16(f.at + 26, true) + v.getUint16(f.at + 28, true), part = u8.subarray(s, s + f.size); if (f.how !== 0 && f.how !== 8) throw new Error('kiểu nén của tệp chưa được hỗ trợ');
    const out = f.how ? await inflate(part, limit) : part; limit -= out.length; if (limit < 0) throw new Error('tệp nén bung ra quá lớn'); return out;
  };
  return { names: [...dir.keys()], bytes: read, text: async (n) => { const b = await read(n); return b ? new TextDecoder().decode(b) : ''; } };
}
