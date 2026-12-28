// Database structures in and out: CREATE TABLE statements, DBML, a list of columns, the queries that produce that list,
// statements for SQL Server, MySQL and PostgreSQL, and what differs between a diagram and a real database.
// A table read from text: {name, note, cols: [{name, type, keys: ['pk' | 'uk'], ref: [table, column] | null, note, need, def}]}
import { plain } from './text.mjs';
import { readCells } from './cells.mjs';
import { keysIn, newTableId, putKeys } from './erd-table.mjs';

const unq = (s) => String(s || '').trim().replace(/^[`"[]|[`"\]]$/g, ''), lastName = (s) => unq(String(s).trim().split(/\.(?=[^\]"`]*$)/).pop()), unstr = (s) => String(s || '').replace(/''/g, "'").replace(/\\'/g, "'");
const STR = "N?'((?:[^'\\\\]|''|\\\\.)*)'", same = (a, b) => plain(a) === plain(b), colOf = (t, n) => t?.cols.find((q) => q.name === n) || t?.cols.find((q) => same(q.name, n));
function splitTop(s) {   // at commas that are not inside brackets or quotes
  const out = []; let depth = 0, cur = '', q = '';
  for (const c of s) { if (q) { cur += c; if (c === q) q = ''; continue; } if (c === "'" || c === '"' || c === '`') { q = c; cur += c; continue; } if (c === '(') depth++; if (c === ')') depth--; if (c === ',' && !depth) { out.push(cur); cur = ''; } else cur += c; }
  if (cur.trim()) out.push(cur); return out.map((x) => x.trim()).filter(Boolean);
}
const bareDefault = (v) => { let t = String(v || '').trim(); while (/^\((.*)\)$/s.test(t)) { let d = 0, ok = true; for (let i = 0; i < t.length; i++) { if (t[i] === '(') d++; else if (t[i] === ')') d--; if (!d && i < t.length - 1) { ok = false; break; } } if (!ok) break; t = t.slice(1, -1).trim(); } return /^null$/i.test(t) ? '' : t; };
export function readSql(text) {
  const notes = [], word = (i) => notes[+i] || '', NAME = '((?:[`"\\[]?[^\\s`"\\]().,]+[`"\\]]?\\s*\\.\\s*)*(?:"[^"]+"|`[^`]+`|\\[[^\\]]+\\]|[^\\s(]+))', NOTE = /\u0001(\d+)\u0002/g;
  // a remark at the end of a line belongs to the column written on it, so it is moved in front of the comma as a mark
  const src = String(text).replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/([^\n]*?)(,?)[ \t]*--[ \t]*([^\n]*)/g, (all, code, comma, note) => (code.trim() && note.trim() ? `${code} \u0001${notes.push(note.trim()) - 1}\u0002${comma}` : code + comma)), tables = [];
  const names = (s) => s.split(',').map((x) => unq(x.trim().split(/\s+/)[0])), re = new RegExp('create\\s+(?:global\\s+|local\\s+|temporary\\s+|temp\\s+|external\\s+)*table\\s+(?:if\\s+not\\s+exists\\s+)?' + NAME + '\\s*\\(', 'gi'); let m;
  while ((m = re.exec(src))) {
    let i = re.lastIndex, depth = 1, q = ''; while (i < src.length && depth) { const c = src[i]; if (q) { if (c === q) q = ''; } else if (c === "'") q = c; else if (c === '(') depth++; else if (c === ')') depth--; i++; }
    const t = { name: lastName(m[1]), note: '', cols: [] }, fks = [], key = (list, k) => list.forEach((n) => { const c = colOf(t, n); if (c && !c.keys.includes(k)) c.keys.push(k); });
    for (const raw of splitTop(src.slice(re.lastIndex, i - 1))) {
      const lead = /^(?:\u0001(\d+)\u0002\s*)+/.exec(raw); if (lead && !t.cols.length) t.note = word(lead[1]); const said = [...raw.slice(lead ? lead[0].length : 0).matchAll(NOTE)].map((x) => word(x[1])).join(' '), body = raw.replace(NOTE, ' ').trim().replace(/^constraint\s+\S+\s+/i, ''); let x; if (!body) continue;
      if ((x = /^primary\s+key[^(]*\(([^)]*)\)/i.exec(body))) { key(names(x[1]), 'pk'); continue; }
      if ((x = /^unique[^(]*\(([^)]*)\)/i.exec(body))) { if (names(x[1]).length === 1) key(names(x[1]), 'uk'); continue; }
      if ((x = /^foreign\s+key[^(]*\(([^)]*)\)\s*references\s+([^\s(]+)\s*(?:\(([^)]*)\))?/i.exec(body))) { fks.push([names(x[1]), lastName(x[2]), x[3] ? names(x[3]) : []]); continue; }
      if (/^(check|index|key|exclude|period|fulltext|spatial)\b/i.test(body)) continue;
      const c = /^("[^"]+"|`[^`]+`|\[[^\]]+\]|\S+)\s*([\s\S]*)$/.exec(body); if (!c) continue; const rest = c[2], ty = /^(\[?[a-z_][\w]*\]?(?:\s+(?:varying|precision|unsigned|without time zone|with time zone))?(?:\s*\([^)]*\))?)/i.exec(rest), ref = /\breferences\s+([^\s(]+)\s*(?:\(([^)]*)\))?/i.exec(rest), note = new RegExp('\\bcomment\\s+' + STR, 'i').exec(rest), def = new RegExp("\\bdefault\\s+(N?'(?:[^']|'')*'(?:::[\\w ]+)?|\\((?:[^()]|\\((?:[^()]|\\([^()]*\\))*\\))*\\)|[^\\s,()]+(?:\\([^)]*\\))?)", 'i').exec(rest);
      t.cols.push({ name: unq(c[1]), type: ty ? ty[1].replace(/[[\]]/g, '').replace(/\s+/g, ' ').replace(/ ?\( ?/g, '(').toLowerCase() : '', keys: [...(/\bprimary\s+key\b/i.test(rest) ? ['pk'] : []), ...(/\bunique\b/i.test(rest) ? ['uk'] : [])], ref: ref ? [lastName(ref[1]), ref[2] ? names(ref[2])[0] : ''] : null, note: note ? unstr(note[1]) : said, need: /\bnot\s+null\b/i.test(rest), def: def ? bareDefault(def[1]) : '' });
    }
    const tail = new RegExp('^[^;]*?\\bcomment\\s*=?\\s*' + STR, 'i').exec(src.slice(i, i + 600)); if (tail && !/create\s+table/i.test(tail[0])) t.note = unstr(tail[1]);
    fks.forEach(([cols, to, tc]) => cols.forEach((n, k) => { const c = colOf(t, n); if (c) c.ref = [to, tc[k] || '']; })); tables.push(t); re.lastIndex = i;
  }
  const find = (n) => tables.find((q) => q.name.toLowerCase() === lastName(n).toLowerCase()), alt = new RegExp('alter\\s+table\\s+(?:only\\s+)?' + NAME + '\\s+(?:with\\s+\\w+\\s+)?add\\s+(?:constraint\\s+\\S+\\s+)?(foreign|primary)\\s+key[^(]*\\(([^)]*)\\)(?:\\s*references\\s+([^\\s(;]+)\\s*(?:\\(([^)]*)\\))?)?', 'gi');
  while ((m = alt.exec(src))) { const t = find(m[1]); if (!t) continue; names(m[3]).forEach((n, k) => { const c = colOf(t, n); if (!c) return; if (m[2].toLowerCase() === 'primary') { if (!c.keys.includes('pk')) c.keys.push('pk'); } else if (m[4]) c.ref = [lastName(m[4]), m[5] ? names(m[5])[k] || '' : '']; }); }
  for (const x of src.matchAll(new RegExp('comment\\s+on\\s+(table|column)\\s+(\\S+)\\s+is\\s+' + STR, 'gi'))) { if (x[1].toLowerCase() === 'table') { const t = find(x[2]); if (t) t.note = unstr(x[3]); } else { const p = x[2].split('.'), c = colOf(find(p.slice(0, -1).join('.')), unq(p[p.length - 1])); if (c) c.note = unstr(x[3]); } }
  for (const x of src.matchAll(/sp_addextendedproperty\b([^;]*?)(?=;|\bGO\b|\bexec\b|$)/gi)) {   // descriptions as SQL Server writes them
    const named = (k) => new RegExp('@' + k + '\\s*=\\s*' + STR, 'i').exec(x[1])?.[1], all = [...x[1].matchAll(new RegExp(STR, 'g'))].map((q) => q[1]), i = all.findIndex((v) => /^table$/i.test(v)), j = all.findIndex((v) => /^column$/i.test(v)), t = find(named('level1name') || all[i + 1] || ''), v = named('value') ?? all[1]; if (!t || !v || i < 0) continue; const cn = named('level2name') || (j > 0 ? all[j + 1] : ''); if (cn) { const c = colOf(t, cn); if (c) c.note = unstr(v); } else t.note = unstr(v);
  }
  return tables;
}
export function readDbml(text) {   // the notation of dbdiagram.io
  const src = String(text).replace(/\/\/[^\n]*/g, ''), tables = [], alias = {}, find = (n) => { const k = unq(n.split('.').pop()); return tables.find((t) => t.name === k) || alias[k]; };
  const opts = (s) => splitTop(s || '').map((x) => x.trim()), link = (a, op, b) => { const [pa, pb] = [a, b].map((q) => q.trim().split('.')), ta = find(pa.slice(0, -1).join('.')), tb = find(pb.slice(0, -1).join('.')); if (!ta || !tb) return; const [from, to, fc, tc] = op === '<' ? [tb, ta, pb, pa] : [ta, tb, pa, pb], c = colOf(from, unq(fc[fc.length - 1])); if (c) c.ref = [to.name, unq(tc[tc.length - 1])]; }, late = [];
  for (const m of src.matchAll(/\btable\s+("[^"]+"|[\w.]+)(?:\s+as\s+("[^"]+"|\w+))?\s*(?:\[[^\]]*\])?\s*\{([^{}]*(?:\{[^{}]*\}[^{}]*)*)\}/gi)) {
    const t = { name: lastName(m[1]), note: '', cols: [] }; if (m[2]) alias[unq(m[2])] = t; const body = m[3].replace(/\bindexes\s*\{[^{}]*\}/gi, ''); t.note = /^\s*note\s*:\s*'([^']*)'/im.exec(body)?.[1] || '';
    for (const line of body.split('\n')) { const c = /^\s*("[^"]+"|\w+)\s+("[^"]+"|[\w]+(?:\([^)]*\))?(?:\[\])?)\s*(?:\[(.*)\])?\s*$/.exec(line); if (!c || /^note$/i.test(c[1])) continue; const o = opts(c[3]), has = (r) => o.some((x) => r.test(x)), val = (r) => o.map((x) => r.exec(x)).find(Boolean)?.[1] || '', col = { name: unq(c[1]), type: unq(c[2]), keys: [...(has(/^(pk|primary key)$/i) ? ['pk'] : []), ...(has(/^unique$/i) ? ['uk'] : [])], ref: null, note: val(/^note\s*:\s*'(.*)'$/i), need: has(/^not null$/i), def: val(/^default\s*:\s*(.*)$/i).replace(/^`|`$/g, '') }; t.cols.push(col); const r = o.map((x) => /^ref\s*:\s*([<>-])\s*(.+)$/i.exec(x)).find(Boolean); if (r) late.push([t.name + '.' + col.name, r[1], r[2]]); }
    tables.push(t);
  }
  for (const m of src.matchAll(/\bref\b[^:{\n]*:\s*("?[\w".]+"?)\s*(<>|[<>-])\s*("?[\w".]+"?)/gi)) if (m[2] !== '<>') late.push([m[1], m[2], m[3]]); for (const l of late) link(...l); return tables;
}
const HEADS = { table: /^(ten )?(bang|table)/, name: /^(ten )?(cot|truong|column|field)/, type: /kieu|type|dinh dang/, ref: /tham chieu|reference|lien ket/, key: /khoa|key/, need: /bat buoc|not null|required|is.?nullable|cho phep trong/, def: /mac dinh|default/, note: /ghi chu|mo ta|dien giai|note|description|comment/ };
const YES = /^(1|x|✓|co|yes|y|true|bat buoc|not null)$/;
export function readColumnList(rows) {   // columns: Bảng, Cột, Kiểu, Khóa, Tham chiếu, Bắt buộc, Mặc định, Ghi chú; an empty table cell repeats the one above
  const cells = rows.map((r) => r.map((c) => String(c ?? '').trim())).filter((r) => r.some(Boolean)); if (!cells.length) return []; let top = -1, idx = {};
  for (let n = 0; n < Math.min(8, cells.length) && top < 0; n++) { const head = cells[n].map(plain), at = {}; for (const [k, re] of Object.entries(HEADS)) { const i = head.findIndex((h, j) => re.test(h) && !Object.values(at).includes(j)); if (i >= 0) at[k] = i; } if (at.table !== undefined && at.name !== undefined) { top = n; idx = at; } }
  if (top < 0) idx = { table: 0, name: 1, type: 2, key: 3, ref: 4, note: 5 }; const free = top >= 0 && idx.need !== undefined && /nullable|cho phep/.test(plain(cells[top][idx.need])), tables = []; let cur = null;
  for (const r of cells.slice(top + 1)) {
    const at = (k) => (idx[k] === undefined ? '' : r[idx[k]] || ''), name = lastName(at('table')); if (name) cur = tables.find((t) => t.name === name) || (tables.push({ name, note: '', cols: [] }), tables[tables.length - 1]); if (!cur || !at('name')) continue;
    const k = plain(at('key')), ref = at('ref').replace(/[()]/g, '.').replace(/\.$/, '').split('.').filter(Boolean), need = plain(at('need')).trim(); cur.cols.push({ name: at('name'), type: at('type'), keys: [...(/pk|chinh|primary|pri\b/.test(k) ? ['pk'] : []), ...(/uk|duy nhat|unique|uni\b/.test(k) ? ['uk'] : [])], ref: ref[0] ? (ref.length > 1 ? [unq(ref[ref.length - 2]), unq(ref[ref.length - 1])] : [unq(ref[0]), '']) : null, note: at('note'), need: free ? /^(no|khong|0|false)$/.test(need) : YES.test(need), def: bareDefault(at('def')) });
  }
  return tables;
}
export function readStructure(text) {   // whatever was pasted
  const t = String(text || ''), list = /\bcreate\s+[\w\s]*table\b/i.test(t) ? readSql(t) : /\btable\s+[\w".]+[^\n{]*\{/i.test(t) ? readDbml(t) : t.trim() ? readColumnList(readCells(t)) : []; return list.filter((q) => q.name && q.cols.length);
}

// ---------- into a diagram ----------
const byName = (d, n) => [...d.entities].reverse().find((t) => same(t.label, n) || same(t.id, n));
function fill(a, c) { const put = (k, v) => { if (v) a[k] = v; else delete a[k]; }; put('type', c.type); put('description', c.note); put('default', c.def); if (c.need && !c.keys.includes('pk')) a.nullable = false; else delete a.nullable; }
function joinUp(d, pairs) {   // references are matched by table name, in what was read first and then in the diagram
  const missing = new Set(); for (const [T, t] of pairs) for (const c of t.cols) {
    if (!c.ref) continue; const to = byName(d, c.ref[0]), a = T.attributes.find((q) => q.name === c.name); if (!a) continue; if (!to) { missing.add(c.ref[0]); continue; }
    const col = to.attributes.find((q) => same(q.name, c.ref[1])) || to.attributes.find((q) => keysIn(q).includes('pk')) || to.attributes[0]; if (!col || (to === T && col === a)) continue; putKeys(a, [...keysIn(a), 'fk']); a.references = to.id + '.' + col.name;
    if (to !== T && !d.relationships.some((r) => (r.from === T.id && r.to === to.id) || (r.from === to.id && r.to === T.id))) d.relationships.push({ from: T.id, to: to.id, fromCardinality: 'many', toCardinality: 'one' });
  } return [...missing];
}
export function addTables(d, list, replace) {   // returns {made: [ids], missing: names nobody knows}
  d.relationships ||= []; if (replace) { d.entities = []; d.relationships = []; } const made = [];
  for (const t of list) { const free = /^[A-Za-z][A-Za-z0-9_]*$/.test(t.name) && !d.entities.some((q) => q.id === t.name), T = { id: free ? t.name : newTableId(d, t.name),   // a plain name is kept letter for letter: it comes back out in the SQL
       label: t.name, pos: [40, 40], attributes: [] }; if (t.note) T.sublabel = t.note; for (const c of t.cols) { if (T.attributes.some((q) => q.name === c.name)) continue; const a = { name: c.name }; fill(a, c); if (c.keys.length) putKeys(a, c.keys); T.attributes.push(a); } d.entities.push(T); made.push([T, t]); }
  const missing = joinUp(d, made); return { made: made.map(([T]) => T.id), missing };
}

// ---------- a diagram against the real database ----------
const ALIAS = { integer: 'int', int4: 'int', int8: 'bigint', int2: 'smallint', serial: 'int', bigserial: 'bigint', numeric: 'decimal', number: 'decimal', bool: 'boolean', 'character varying': 'varchar', character: 'char', 'timestamp without time zone': 'timestamp', 'timestamp with time zone': 'timestamptz', 'double precision': 'double', float8: 'double', float4: 'real' };
const typeKey = (t) => { const m = /^([^(]*)(\(.*\))?$/.exec(plain(t).replace(/\s+/g, ' ').trim()), base = (m?.[1] || '').trim(); return (ALIAS[base] || base) + (m?.[2] || '').replace(/\s/g, ''); };
/* What differs: [{kind: 'table+' in the database only | 'table-' in the diagram only | 'col+' | 'col-' | 'type' | 'key' | 'ref' | 'need', id, table, col, text}] */
export function compareStructure(d, list) {
  const strict = list.some((t) => t.cols.some((c) => /^(n(var)?char|datetime2|bit|uniqueidentifier|n?text|(small)?money)\b/i.test(c.type))), alike = (a, b) => typeKey(a) === typeKey(b) || (!strict && (!a || ['mysql', 'postgres'].some((l) => typeKey(typeFor(a, l)) === typeKey(typeFor(b, l)))));   // nvarchar drawn for SQL Server is varchar in MySQL
  const out = [], pair = new Map(), add = (kind, t, id, col, text) => out.push({ kind, table: t?.name || '', id: id || '', col, text }), keys = (l) => ['pk', 'uk', 'fk'].filter((k) => l.includes(k)).join(', ').toUpperCase() || 'không có khóa', T = (n) => 'Bảng "' + n + '"';
  for (const t of list) { const T0 = byName(d, t.name); if (T0 && ![...pair.values()].includes(T0)) pair.set(t, T0); else add('table+', t, '', '', T(t.name) + ' (' + t.cols.length + ' cột) có trong CSDL, chưa có trong sơ đồ'); } const used = new Set([...pair.values()]);
  for (const e of d.entities) if (!used.has(e)) out.push({ kind: 'table-', table: '', id: e.id, col: '', text: T(e.label || e.id) + ' có trong sơ đồ, không có trong CSDL' });
  for (const [t, e] of pair) {
    const at = (n) => e.attributes.find((a) => a.name === n) || e.attributes.find((a) => same(a.name, n)), seen = new Set(), N = (c) => e.label + '.' + c;
    for (const c of t.cols) { const a = at(c.name); if (!a) { add('col+', t, e.id, c.name, 'Cột ' + N(c.name) + (c.type ? ' (' + c.type + ')' : '') + ' có trong CSDL, chưa có trong sơ đồ'); continue; } seen.add(a); if (c.type && !alike(a.type || '', c.type)) add('type', t, e.id, c.name, 'Cột ' + N(a.name) + ': sơ đồ ghi kiểu ' + (a.type || '(trống)') + ', CSDL là ' + c.type);
      const ka = keysIn(a), kb = [...c.keys, ...(c.ref ? ['fk'] : [])]; if (['pk', 'fk'].some((k) => ka.includes(k) !== kb.includes(k))) add('key', t, e.id, c.name, 'Cột ' + N(a.name) + ': sơ đồ ghi ' + keys(ka) + ', CSDL là ' + keys(kb)); else if (c.ref && a.references) { const i = a.references.indexOf('.'), to = d.entities.find((q) => q.id === a.references.slice(0, i)); if (to && (!(same(to.label, c.ref[0]) || same(to.id, c.ref[0])) || (c.ref[1] && !same(a.references.slice(i + 1), c.ref[1])))) add('ref', t, e.id, c.name, 'Cột ' + N(a.name) + ': sơ đồ tham chiếu tới ' + to.label + a.references.slice(i) + ', CSDL tới ' + c.ref.filter(Boolean).join('.')); } }
    for (const a of e.attributes) if (!seen.has(a)) add('col-', t, e.id, a.name, 'Cột ' + N(a.name) + ' có trong sơ đồ, không có trong CSDL');
  } return out;
}
export function takeStructure(d, list, picked) {   // brings the chosen differences into the diagram; picked: entries of compareStructure
  const gone = new Set(picked.filter((q) => q.kind === 'table-').map((q) => q.id)), make = list.filter((t) => picked.some((q) => q.kind === 'table+' && q.table === t.name)), touched = [];
  for (const q of picked) {
    if (q.kind === 'table+' || q.kind === 'table-') continue; const t = list.find((x) => x.name === q.table), e = d.entities.find((x) => x.id === q.id), c = t && colOf(t, q.col); if (!e) continue; if (q.kind === 'col-') { e.attributes = e.attributes.filter((a) => a.name !== q.col); for (const x of d.entities) for (const a of x.attributes) if (a.references === e.id + '.' + q.col) putKeys(a, keysIn(a).filter((k) => k !== 'fk')); continue; }
    if (!c) continue; let a = e.attributes.find((x) => x.name === c.name) || e.attributes.find((x) => same(x.name, c.name)); if (!a) { a = { name: c.name }; fill(a, c); if (c.keys.length) putKeys(a, c.keys); e.attributes.splice(Math.min(t.cols.indexOf(c), e.attributes.length), 0, a); } else if (q.kind === 'type') a.type = c.type; else if (q.kind === 'key' || q.kind === 'ref') putKeys(a, c.keys); if (c.ref && q.kind !== 'type') touched.push([e, { cols: [{ ...c, name: a.name }] }]);
  }
  if (gone.size) { d.entities = d.entities.filter((e) => !gone.has(e.id)); d.relationships = (d.relationships || []).filter((r) => !gone.has(r.from) && !gone.has(r.to)); for (const e of d.entities) for (const a of e.attributes) if (a.references && gone.has(a.references.slice(0, a.references.indexOf('.')))) putKeys(a, keysIn(a).filter((k) => k !== 'fk')); }
  const r = make.length ? addTables(d, make) : { made: [], missing: [] }, missing = joinUp(d, touched); return { made: r.made, missing: [...new Set([...r.missing, ...missing])] };
}

// ---------- statements ----------
export const DIALECTS = [['mssql', 'SQL Server'], ['mysql', 'MySQL, MariaDB'], ['postgres', 'PostgreSQL']];
const TO = {   // names a type has elsewhere; the length in brackets is kept unless the new name brings its own
  mssql: { boolean: 'bit', bool: 'bit', timestamp: 'datetime2', timestamptz: 'datetimeoffset', 'timestamp without time zone': 'datetime2', 'timestamp with time zone': 'datetimeoffset', uuid: 'uniqueidentifier', json: 'nvarchar(max)', jsonb: 'nvarchar(max)', text: 'nvarchar(max)', longtext: 'nvarchar(max)', mediumtext: 'nvarchar(max)', double: 'float', 'double precision': 'float', integer: 'int', mediumint: 'int', 'character varying': 'nvarchar', string: 'nvarchar(255)', blob: 'varbinary(max)', bytea: 'varbinary(max)', number: 'decimal', serial: 'int identity(1,1)', bigserial: 'bigint identity(1,1)', 'tinyint(1)': 'bit' },
  mysql: { nvarchar: 'varchar', nchar: 'char', 'nvarchar(max)': 'longtext', 'varchar(max)': 'longtext', 'varbinary(max)': 'longblob', bit: 'tinyint(1)', boolean: 'tinyint(1)', datetime2: 'datetime', smalldatetime: 'datetime', datetimeoffset: 'timestamp', timestamptz: 'timestamp', 'timestamp without time zone': 'datetime', 'timestamp with time zone': 'timestamp', uniqueidentifier: 'char(36)', uuid: 'char(36)', money: 'decimal(19,4)', smallmoney: 'decimal(10,4)', jsonb: 'json', ntext: 'longtext', image: 'longblob', bytea: 'longblob', 'character varying': 'varchar', string: 'varchar(255)', number: 'decimal', serial: 'int auto_increment', bigserial: 'bigint auto_increment' },
  postgres: { nvarchar: 'varchar', nchar: 'char', 'nvarchar(max)': 'text', 'varchar(max)': 'text', 'varbinary(max)': 'bytea', varbinary: 'bytea', longtext: 'text', mediumtext: 'text', ntext: 'text', bit: 'boolean', 'tinyint(1)': 'boolean', tinyint: 'smallint', mediumint: 'integer', datetime: 'timestamp', datetime2: 'timestamp', smalldatetime: 'timestamp', datetimeoffset: 'timestamptz', uniqueidentifier: 'uuid', money: 'numeric(19,4)', smallmoney: 'numeric(10,4)', double: 'double precision', float: 'double precision', image: 'bytea', longblob: 'bytea', blob: 'bytea', string: 'varchar(255)', number: 'numeric' },
};
const NOLEN = /^(boolean|bytea|text|uuid|timestamp|smallint|integer)$/;
export function typeFor(type, dialect) { const t = String(type || '').trim(), low = t.toLowerCase().replace(/\s*\(\s*/g, '(').replace(/\s*\)/g, ')').replace(/ unsigned\b/, dialect === 'mysql' ? ' unsigned' : ''), map = TO[dialect] || {}; if (!t) return dialect === 'mssql' ? 'nvarchar(255)' : 'varchar(255)'; if (map[low]) return map[low]; if (dialect !== 'mysql' && /^(tiny|small|medium|big)?int(eger)?\(\d+\)/.test(low)) return typeFor(low.replace(/\(\d+\)/, ''), dialect); const m = /^([^(]+)(\(.*\))?(.*)$/.exec(low), to = map[m[1].trim()]; return to ? (to.includes('(') || NOLEN.test(to) ? to : to + (m[2] || '')) + (m[3] || '') : low; }
const WORDS = new Set('all and any as asc authorization between by case check collate column constraint create cross current default delete desc distinct drop else end exec exists file for foreign from full function grant group having identity in index inner insert interval into is join key kill left like limit natural not null of off offset on open option or order outer over percent plan primary procedure public range rank read references right rows rule save schema select session set some system table then to top tran transaction trigger union unique update use user using values view when where while with work year_month'.split(' '));   // names that need quotes in one database or another
const IDENT = { test: (s) => /^[A-Za-z_][A-Za-z0-9_]*$/.test(s) && !WORDS.has(String(s).toLowerCase()) };
const NOW = /^(getdate|sysdatetime|getutcdate|now)\(\)$|^current_timestamp(\(\))?$/i, UUID = /^(newid|newsequentialid|uuid|gen_random_uuid|uuid_generate_v4)\(\)$/i;
function defaultFor(a, dialect) {   // the default value in the words of that database
  const v = String(a.default).trim().replace(/^('(?:[^']|'')*')::[\w ]+(\(.*\))?$/, '$1'), type = typeFor(a.type, dialect), lit = /^N?'([\s\S]*)'$/.exec(v); if (NOW.test(v)) return dialect === 'mssql' ? 'GETDATE()' : dialect === 'mysql' ? (/^date$/.test(type) ? '(CURRENT_DATE)' : 'CURRENT_TIMESTAMP') : 'now()'; if (UUID.test(v)) return dialect === 'mssql' ? 'NEWID()' : dialect === 'mysql' ? '(UUID())' : 'gen_random_uuid()';
  if (type === 'boolean' || type === 'bit' || type === 'tinyint(1)') { const on = /^(1|true|b?'1'|'true')$/i.test(v), off = /^(0|false|b?'0'|'false')$/i.test(v); if (on || off) return type === 'boolean' ? String(on) : on ? '1' : '0'; }
  if (lit) return (dialect === 'mssql' && /[^\x00-\x7f]/.test(lit[1]) ? 'N' : '') + "'" + lit[1] + "'"; return /^(-?[\d.]+|null|current_\w+|\w+\(.*\))$/is.test(v) ? v : (dialect === 'mssql' ? 'N' : '') + "'" + v.replace(/'/g, "''") + "'";
}
export const sqlName = (t) => (IDENT.test(t.label || '') || !IDENT.test(t.id) ? t.label || t.id : t.id);   // "Khách hàng" is written with the id of its table
export function sqlText(d, dialect = 'mssql') {
  const q = (s) => (dialect === 'mysql' ? '`' + s.replace(/`/g, '``') + '`' : IDENT.test(s) ? s : dialect === 'mssql' ? '[' + s.replace(/]/g, ']]') + ']' : '"' + s.replace(/"/g, '""') + '"'), str = (s) => (dialect === 'mssql' ? 'N' : '') + "'" + String(s).replace(/'/g, "''").replace(/\s*\n\s*/g, ' ') + "'", tables = [], keys = [], says = [], used = new Set();
  const own = new Map(d.entities.map((t) => { let n = sqlName(t), k = 2; const b = n; while (used.has(n.toLowerCase())) n = b + '_' + k++; used.add(n.toLowerCase()); return [t.id, n]; }));
  for (const t of d.entities) {
    const name = own.get(t.id), at = t.attributes || [], pk = at.filter((a) => keysIn(a).includes('pk')); if (!at.length) continue;
    const lines = at.map((a) => { const ks = keysIn(a); return '  ' + [q(a.name), typeFor(a.type, dialect), ks.includes('pk') || a.nullable === false ? 'NOT NULL' : '', a.default ? 'DEFAULT ' + defaultFor(a, dialect) : '', ks.includes('uk') ? 'UNIQUE' : '', dialect === 'mysql' && a.description ? 'COMMENT ' + str(a.description) : ''].filter(Boolean).join(' '); }); if (pk.length) lines.push('  PRIMARY KEY (' + pk.map((a) => q(a.name)).join(', ') + ')');
    const about = String(t.sublabel || '').replace(/\*\*/g, '').replace(/\s+/g, ' ').trim() || (name !== t.label ? t.label : ''); tables.push((about ? '-- ' + about + '\n' : '') + 'CREATE TABLE ' + q(name) + ' (\n' + lines.join(',\n') + '\n)' + (dialect === 'mysql' ? ' ENGINE=InnoDB DEFAULT CHARSET=utf8mb4' + (about ? ' COMMENT=' + str(about) : '') : '') + ';');
    if (dialect === 'postgres') { if (about) says.push('COMMENT ON TABLE ' + q(name) + ' IS ' + str(about) + ';'); for (const a of at) if (a.description) says.push('COMMENT ON COLUMN ' + q(name) + '.' + q(a.name) + ' IS ' + str(a.description) + ';'); }
    if (dialect === 'mssql') for (const a of at) if (a.description) says.push("EXEC sp_addextendedproperty N'MS_Description', " + str(a.description) + ", N'SCHEMA', N'dbo', N'TABLE', " + str(name) + ", N'COLUMN', " + str(a.name) + ';');
    const sets = new Map(); for (const a of at) if (a.references) { const i = a.references.indexOf('.'), to = a.references.slice(0, i); if (!own.has(to)) continue; const whole = d.entities.find((x) => x.id === to).attributes.filter((x) => keysIn(x).includes('pk')).map((x) => x.name), part = whole.length > 1 && whole.includes(a.references.slice(i + 1)); const k = part ? to : to + '|' + a.name; if (!sets.has(k)) sets.set(k, [to, [], []]); sets.get(k)[1].push(a.name); sets.get(k)[2].push(a.references.slice(i + 1)); }
    for (const [to, from, into] of sets.values()) keys.push('ALTER TABLE ' + q(name) + ' ADD FOREIGN KEY (' + from.map(q).join(', ') + ') REFERENCES ' + q(own.get(to)) + ' (' + into.map(q).join(', ') + ');');
  }
  return [tables.join('\n\n'), keys.join('\n'), says.join('\n')].filter(Boolean).join('\n\n') + '\n';
}

// ---------- queries that list the columns of a real database, with the headings readColumnList knows ----------
export const CATALOG = {
  mssql: `SELECT t.name AS [Bảng], c.name AS [Cột],
  ty.name + CASE
    WHEN ty.name IN ('varchar', 'char', 'varbinary', 'binary') THEN '(' + CASE WHEN c.max_length = -1 THEN 'max' ELSE CAST(c.max_length AS varchar(10)) END + ')'
    WHEN ty.name IN ('nvarchar', 'nchar') THEN '(' + CASE WHEN c.max_length = -1 THEN 'max' ELSE CAST(c.max_length / 2 AS varchar(10)) END + ')'
    WHEN ty.name IN ('decimal', 'numeric') THEN '(' + CAST(c.precision AS varchar(10)) + ',' + CAST(c.scale AS varchar(10)) + ')'
    ELSE '' END AS [Kiểu],
  CASE WHEN pk.column_id IS NOT NULL AND fk.parent_column_id IS NOT NULL THEN 'PK, FK' WHEN pk.column_id IS NOT NULL THEN 'PK' WHEN fk.parent_column_id IS NOT NULL THEN 'FK' ELSE '' END AS [Khóa],
  ISNULL(rt.name + '.' + rc.name, '') AS [Tham chiếu],
  CASE WHEN c.is_nullable = 0 THEN N'Có' ELSE '' END AS [Bắt buộc],
  ISNULL(dc.definition, '') AS [Mặc định],
  REPLACE(REPLACE(REPLACE(ISNULL(CAST(ep.value AS nvarchar(2000)), ''), CHAR(13), ' '), CHAR(10), ' '), CHAR(9), ' ') AS [Ghi chú]
FROM sys.tables t
JOIN sys.columns c ON c.object_id = t.object_id
JOIN sys.types ty ON ty.user_type_id = c.user_type_id
LEFT JOIN (
  SELECT ic.object_id, ic.column_id FROM sys.index_columns ic
  JOIN sys.indexes i ON i.object_id = ic.object_id AND i.index_id = ic.index_id
  WHERE i.is_primary_key = 1
) pk ON pk.object_id = c.object_id AND pk.column_id = c.column_id
LEFT JOIN sys.foreign_key_columns fk ON fk.parent_object_id = c.object_id AND fk.parent_column_id = c.column_id
LEFT JOIN sys.tables rt ON rt.object_id = fk.referenced_object_id
LEFT JOIN sys.columns rc ON rc.object_id = fk.referenced_object_id AND rc.column_id = fk.referenced_column_id
LEFT JOIN sys.default_constraints dc ON dc.object_id = c.default_object_id
LEFT JOIN sys.extended_properties ep ON ep.class = 1 AND ep.major_id = c.object_id AND ep.minor_id = c.column_id AND ep.name = 'MS_Description'
WHERE t.is_ms_shipped = 0
ORDER BY t.name, c.column_id;`,
  mysql: `SELECT c.TABLE_NAME AS \`Bảng\`, c.COLUMN_NAME AS \`Cột\`, c.COLUMN_TYPE AS \`Kiểu\`,
  CONCAT_WS(', ', IF(c.COLUMN_KEY = 'PRI', 'PK', NULL), IF(k.REFERENCED_TABLE_NAME IS NULL, NULL, 'FK'), IF(c.COLUMN_KEY = 'UNI', 'UK', NULL)) AS \`Khóa\`,
  IFNULL(CONCAT(k.REFERENCED_TABLE_NAME, '.', k.REFERENCED_COLUMN_NAME), '') AS \`Tham chiếu\`,
  IF(c.IS_NULLABLE = 'NO', 'Có', '') AS \`Bắt buộc\`,
  IFNULL(c.COLUMN_DEFAULT, '') AS \`Mặc định\`,
  REPLACE(REPLACE(REPLACE(c.COLUMN_COMMENT, CHAR(13), ' '), CHAR(10), ' '), CHAR(9), ' ') AS \`Ghi chú\`
FROM information_schema.COLUMNS c
JOIN information_schema.TABLES t ON t.TABLE_SCHEMA = c.TABLE_SCHEMA AND t.TABLE_NAME = c.TABLE_NAME AND t.TABLE_TYPE = 'BASE TABLE'
LEFT JOIN information_schema.KEY_COLUMN_USAGE k ON k.TABLE_SCHEMA = c.TABLE_SCHEMA AND k.TABLE_NAME = c.TABLE_NAME AND k.COLUMN_NAME = c.COLUMN_NAME AND k.REFERENCED_TABLE_NAME IS NOT NULL
WHERE c.TABLE_SCHEMA = DATABASE()
ORDER BY c.TABLE_NAME, c.ORDINAL_POSITION;`,
  postgres: `SELECT c.relname AS "Bảng", a.attname AS "Cột", format_type(a.atttypid, a.atttypmod) AS "Kiểu",
  concat_ws(', ',
    CASE WHEN EXISTS (SELECT 1 FROM pg_constraint p WHERE p.conrelid = c.oid AND p.contype = 'p' AND a.attnum = ANY (p.conkey)) THEN 'PK' END,
    CASE WHEN f.ref IS NOT NULL THEN 'FK' END) AS "Khóa",
  coalesce(f.ref, '') AS "Tham chiếu",
  CASE WHEN a.attnotnull THEN 'Có' ELSE '' END AS "Bắt buộc",
  coalesce(pg_get_expr(d.adbin, d.adrelid), '') AS "Mặc định",
  coalesce(translate(col_description(c.oid, a.attnum), chr(9) || chr(10) || chr(13), '   '), '') AS "Ghi chú"
FROM pg_class c
JOIN pg_namespace n ON n.oid = c.relnamespace
JOIN pg_attribute a ON a.attrelid = c.oid AND a.attnum > 0 AND NOT a.attisdropped
LEFT JOIN pg_attrdef d ON d.adrelid = c.oid AND d.adnum = a.attnum
LEFT JOIN LATERAL (
  SELECT r.relname || '.' || ra.attname AS ref
  FROM pg_constraint k
  CROSS JOIN LATERAL unnest(k.conkey, k.confkey) AS u(src, dst)
  JOIN pg_class r ON r.oid = k.confrelid
  JOIN pg_attribute ra ON ra.attrelid = k.confrelid AND ra.attnum = u.dst
  WHERE k.conrelid = c.oid AND k.contype = 'f' AND u.src = a.attnum
  LIMIT 1
) f ON true
WHERE c.relkind IN ('r', 'p') AND n.nspname = current_schema()
ORDER BY c.relname, a.attnum;`,
};
