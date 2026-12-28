// Excel workbooks: written as plain tables that can be edited and printed, read as rows of text.
import { fmtNum, xesc } from './text.mjs';
import { openZip, zipBytes } from './zip.mjs';

const safe = (t) => String(t ?? '').replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff]/g, '').replace(/\r\n?/g, '\n').slice(0, 32000);   // what a cell can hold
export const colLetter = (i) => (i > 25 ? colLetter(Math.floor(i / 26) - 1) : '') + String.fromCharCode(65 + (i % 26));
export function sheetName(name, used = new Set()) {   // Excel: 31 characters, none of []:*?/\, no two alike
  const base = safe(name).replace(/[[\]:*?/\\]/g, ' ').replace(/^'+|'+$/g, '').replace(/\s+/g, ' ').trim() || 'Bảng'; let out = base.slice(0, 31).trim(), n = 2;
  while (used.has(out.toLowerCase())) { const tail = ' (' + n++ + ')'; out = base.slice(0, 31 - tail.length).trim() + tail; } used.add(out.toLowerCase()); return out;
}
/* The looks a cell can have. Numbers stay numbers, everything else is text: nothing from a diagram can become a formula. */
const LOOKS = ['', 'title', 'sub', 'head', 'cell', 'center', 'num', 'group', 'bold'];
const STYLES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="1"><numFmt numFmtId="164" formatCode="#,##0.##"/></numFmts><fonts count="5"><font><sz val="11"/><name val="Arial"/><family val="2"/></font><font><b/><sz val="15"/><name val="Arial"/><family val="2"/></font><font><i/><sz val="10"/><color rgb="FF5F6368"/><name val="Arial"/><family val="2"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Arial"/><family val="2"/></font><font><b/><sz val="11"/><name val="Arial"/><family val="2"/></font></fonts><fills count="4"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF1F4E79"/><bgColor indexed="64"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFE8EEF5"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border>${['left', 'right', 'top', 'bottom'].map((s) => `<${s} style="thin"><color rgb="FFBFC5CC"/></${s}>`).join('')}<diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="${LOOKS.length}">${[
  '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>', '<xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/>', '<xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1"/>',
  '<xf numFmtId="0" fontId="3" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>',
  '<xf numFmtId="49" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf>', '<xf numFmtId="49" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="top" wrapText="1"/></xf>',
  '<xf numFmtId="164" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment vertical="top"/></xf>', '<xf numFmtId="0" fontId="4" fillId="3" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center"/></xf>', '<xf numFmtId="0" fontId="4" fillId="0" borderId="0" xfId="0" applyFont="1"/>'].join('')}</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;

/* sheets: [{name, title, notes: [text], cols: [{label, width, look}], rows: [[text or number]] or {group: text}, portrait}] */
export function xlsxBytes(sheets, when) {
  const used = new Set(), list = sheets.map((s) => ({ ...s, name: sheetName(s.name, used) })), X = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n', names = [], files = [];
  list.forEach((s, i) => {
    const W = s.cols.length, last = colLetter(Math.max(0, W - 1)), out = [], merges = []; let r = 0;
    const cell = (v, c, look) => { const ref = colLetter(c) + r, st = LOOKS.indexOf(look); return typeof v === 'number' && Number.isFinite(v) ? `<c r="${ref}" s="${LOOKS.indexOf(look === 'cell' ? 'num' : look)}"><v>${v}</v></c>` : v === '' || v === null || v === undefined ? `<c r="${ref}" s="${st}"/>` : `<c r="${ref}" s="${st}" t="inlineStr"><is><t xml:space="preserve">${xesc(safe(v))}</t></is></c>`; };
    const line = (cells, look, h) => { r++; out.push(`<row r="${r}"${h ? ` ht="${h}" customHeight="1"` : ''}>${cells.map((v, c) => cell(v, c, typeof look === 'function' ? look(c) : look)).join('')}</row>`); };
    if (s.title) line([s.title], 'title', 24); for (const n of s.notes || []) line([n], 'sub'); if (r) { r++; out.push(`<row r="${r}"/>`); }
    const top = r + 1; line(s.cols.map((c) => c.label), 'head'); let data = 0;
    for (const q of s.rows) { if (Array.isArray(q)) { line(s.cols.map((_, c) => q[c]), (c) => s.cols[c].look || 'cell'); data++; } else { line(s.cols.map((_, c) => (c ? '' : q.group)), 'group'); if (W > 1) merges.push(`A${r}:${last}${r}`); } }
    names.push(`<definedName name="_xlnm.Print_Titles" localSheetId="${i}">'${xesc(s.name.replace(/'/g, "''"))}'!$${top}:$${top}</definedName>`);
    files.push({ name: `xl/worksheets/sheet${i + 1}.xml`, data: `${X}<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><dimension ref="A1:${last}${r}"/><sheetViews><sheetView${i ? '' : ' tabSelected="1"'} workbookViewId="0" showGridLines="0"><pane ySplit="${top}" topLeftCell="A${top + 1}" activePane="bottomLeft" state="frozen"/><selection pane="bottomLeft" activeCell="A${top + 1}" sqref="A${top + 1}"/></sheetView></sheetViews><sheetFormatPr defaultRowHeight="15"/><cols>${s.cols.map((c, k) => `<col min="${k + 1}" max="${k + 1}" width="${Math.max(4, Math.min(90, c.width || 18))}" customWidth="1"/>`).join('')}</cols><sheetData>${out.join('')}</sheetData>${data > 1 && !merges.length ? `<autoFilter ref="A${top}:${last}${r}"/>` : ''}${merges.length ? `<mergeCells count="${merges.length}">${merges.map((m) => `<mergeCell ref="${m}"/>`).join('')}</mergeCells>` : ''}<pageMargins left="0.4" right="0.4" top="0.5" bottom="0.6" header="0.3" footer="0.3"/><pageSetup paperSize="9" orientation="${s.portrait ? 'portrait' : 'landscape'}" fitToWidth="1" fitToHeight="0"/><headerFooter><oddFooter>&amp;CTrang &amp;P / &amp;N</oddFooter></headerFooter></worksheet>` });
    if (data > 1 && !merges.length) names.push(`<definedName name="_xlnm._FilterDatabase" localSheetId="${i}" hidden="1">'${xesc(s.name.replace(/'/g, "''"))}'!$A$${top}:$${last}$${r}</definedName>`);
  });
  const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships', n = list.length;
  return zipBytes([
    { name: '[Content_Types].xml', data: `${X}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${list.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>` },
    { name: '_rels/.rels', data: `${X}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${REL}/officeDocument" Target="xl/workbook.xml"/></Relationships>` },
    { name: 'xl/workbook.xml', data: `${X}<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="${REL}"><bookViews><workbookView xWindow="0" yWindow="0" windowWidth="24000" windowHeight="12000"/></bookViews><sheets>${list.map((s, i) => `<sheet name="${xesc(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets><definedNames>${names.sort((a, b) => (a.includes('_Filter') ? 0 : 1) - (b.includes('_Filter') ? 0 : 1)).join('')}</definedNames></workbook>` },
    { name: 'xl/_rels/workbook.xml.rels', data: `${X}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${list.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${REL}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${n + 1}" Type="${REL}/styles" Target="styles.xml"/></Relationships>` },
    { name: 'xl/styles.xml', data: STYLES }, ...files,
  ], when);
}

// ---------- reading ----------
const bareTags = (x) => x.replace(/<(\/?)[A-Za-z_][\w.-]*:(?=[A-Za-z])/g, '<$1');   // some programs write <x:row> for <row>
const unx = (t) => String(t).replace(/&(?:#x([0-9a-f]+)|#(\d+)|(lt|gt|amp|quot|apos));/gi, (_, h, d, n) => (n ? { lt: '<', gt: '>', amp: '&', quot: '"', apos: "'" }[n.toLowerCase()] : (() => { try { return String.fromCodePoint(h ? parseInt(h, 16) : +d); } catch { return ''; } })())).replace(/_x([0-9A-F]{4})_/g, (_, h) => String.fromCharCode(parseInt(h, 16)));
const ATTR = {}, attr = (s, k) => { const m = (ATTR[k] ||= new RegExp(`(?:^|\\s)(?:\\w+:)?${k}="([^"]*)"`)).exec(s); return m ? unx(m[1]) : ''; };
const words = (x) => [...x.replace(/<rPh\b[\s\S]*?<\/rPh>/g, '').matchAll(/<t\b[^>]*?(?:\/>|>([\s\S]*?)<\/t>)/g)].map((m) => unx(m[1] || '')).join('');
const colIndex = (ref) => { let n = 0; for (const c of /^[A-Z]+/i.exec(ref)?.[0].toUpperCase() || '') n = n * 26 + c.charCodeAt(0) - 64; return n - 1; };
const two = (n) => String(n).padStart(2, '0');
function dateText(serial, base) {   // Excel counts days; the part after the point is the time of day
  const ms = Math.round((serial - (base ? 0 : 25569) + (base ? 1462 - 25569 : 0)) * 864e5), d = new Date(ms); if (Number.isNaN(+d)) return String(serial); const day = `${two(d.getUTCDate())}/${two(d.getUTCMonth() + 1)}/${d.getUTCFullYear()}`, time = `${two(d.getUTCHours())}:${two(d.getUTCMinutes())}`; return serial < 1 && serial >= 0 ? time : serial % 1 ? day + ' ' + time : day;
}
const plainNum = (t) => { const n = +t; return t === '' || !Number.isFinite(n) ? t : String(+n.toPrecision(15)).replace('.', ','); };
/* A workbook as [{name, hidden, rows: [[text]]}]. Dates come as dd/mm/yyyy, merged cells repeat their text. */
export async function readXlsx(bytes) {
  const z = openZip(bytes); if (!z.names.some((n) => n.toLowerCase() === 'xl/workbook.xml')) throw new Error(z.names.includes('word/document.xml') ? 'đây là tệp Word, cần tệp Excel' : 'không phải tệp Excel .xlsx');
  const book = bareTags(await z.text('xl/workbook.xml')), rels = new Map([...bareTags(await z.text('xl/_rels/workbook.xml.rels')).matchAll(/<Relationship\b([^>]*)>/g)].map((m) => [attr(m[1], 'Id'), attr(m[1], 'Target')])), old = /date1904="(?:1|true)"/.test(book);
  const shared = [...bareTags(await z.text('xl/sharedStrings.xml')).matchAll(/<si\b[^>]*?(?:\/>|>([\s\S]*?)<\/si>)/g)].map((m) => words(m[1] || '')), css = bareTags(await z.text('xl/styles.xml')), codes = new Map([...css.matchAll(/<numFmt\b([^>]*)>/g)].map((m) => [+attr(m[1], 'numFmtId'), attr(m[1], 'formatCode')]));
  const look = [...(/<cellXfs\b[^>]*>([\s\S]*?)<\/cellXfs>/.exec(css)?.[1] || '').matchAll(/<xf\b([^>]*)>/g)].map((m) => { const id = +attr(m[1], 'numFmtId'), code = (codes.get(id) || '').replace(/"[^"]*"|\\.|\[(?!h|m|s)[^\]]*\]/gi, ''); return (id >= 14 && id <= 22) || (id >= 27 && id <= 36) || (id >= 45 && id <= 47) || (id >= 50 && id <= 58) || (codes.has(id) && /[dmyhs]/i.test(code) && !/general/i.test(code)) ? 'date' : id === 9 || id === 10 || /%/.test(code) ? 'pct' : ''; });
  const out = [];
  for (const m of book.matchAll(/<sheet\b([^>]*)>/g)) {
    const target = rels.get(attr(m[1], 'id')) || '', path = target.startsWith('/') ? target.slice(1) : 'xl/' + target.replace(/^\.\//, ''); if (!/worksheets\//.test(path)) continue; const xml = bareTags(await z.text(path)), rows = []; let r = -1;
    for (const q of xml.matchAll(/<row\b([^>]*?)(?:\/>|>([\s\S]*?)<\/row>)/g)) {
      r = attr(q[1], 'r') ? +attr(q[1], 'r') - 1 : r + 1; if (r > 20000) break; const row = []; let c = -1;
      for (const p of (q[2] || '').matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
        const ref = attr(p[1], 'r'); c = ref ? colIndex(ref) : c + 1; if (c < 0 || c > 300) continue; const body = p[2] || '', type = attr(p[1], 't'), v = unx(/<v\b[^>]*>([\s\S]*?)<\/v>/.exec(body)?.[1] || ''), kind = look[+attr(p[1], 's') || 0];
        row[c] = type === 's' ? shared[+v] || '' : type === 'inlineStr' ? words(body) : type === 'b' ? (v === '1' ? 'Có' : 'Không') : type === 'str' || type === 'e' ? v : v === '' ? '' : kind === 'date' && Number.isFinite(+v) ? dateText(+v, old) : kind === 'pct' ? fmtNum(+v * 100, 2) + '%' : plainNum(v);
      }
      rows[r] = row;
    }
    const all = Array.from({ length: rows.length }, (_, i) => rows[i] || []);
    for (const q of xml.matchAll(/<mergeCell\b[^>]*ref="([A-Z]+)(\d+):([A-Z]+)(\d+)"/g)) { const [c0, r0, c1, r1] = [colIndex(q[1]), +q[2] - 1, colIndex(q[3]), +q[4] - 1], v = all[r0]?.[c0]; if (v) for (let i = r0; i <= Math.min(r1, all.length - 1); i++) for (let k = c0; k <= Math.min(c1, 300); k++) all[i][k] = v; }
    const wide = Math.max(0, ...all.map((a) => a.length)); out.push({ name: attr(m[1], 'name'), hidden: /state="(hidden|veryHidden)"/.test(m[1]), rows: all.map((a) => Array.from({ length: wide }, (_, i) => String(a[i] ?? '').trim())) });
  }
  if (!out.length) throw new Error('tệp Excel không có trang tính nào'); return out;
}
