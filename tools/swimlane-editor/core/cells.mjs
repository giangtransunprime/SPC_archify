// Cells copied from a spreadsheet or read from a CSV file.
export function parseCells(text, sep = '\t') {   // rows of text; a quoted cell may hold separators, line breaks and doubled quotes
  const rows = [[]]; let cell = '', quoted = false; text = String(text).replace(/\r\n?/g, '\n').replace(/\n$/, ''); const last = () => rows[rows.length - 1];
  for (let i = 0; i < text.length; i++) { const c = text[i]; if (quoted) { if (c !== '"') cell += c; else if (text[i + 1] === '"') { cell += '"'; i++; } else quoted = false; } else if (c === '"' && !cell) quoted = true; else if (c === sep || c === '\n') { last().push(cell); cell = ''; if (c === '\n') rows.push([]); } else cell += c; }
  last().push(cell); return rows;
}
export const cellsText = (rows) => rows.map((r) => r.map((v) => (/[\t\n"]/.test(v) ? '"' + String(v).replace(/"/g, '""') + '"' : v)).join('\t')).join('\n');
export function guessSep(text) {   // the separator of the first lines, quoted cells left out
  const head = String(text).split(/\r?\n/).slice(0, 8).join('\n').replace(/"[^"]*"/g, ''), n = (c) => head.split(c).length - 1; return n('\t') ? '\t' : n(';') && n(';') >= n(',') ? ';' : n(',') ? ',' : '\t';
}
export const readCells = (text) => { text = String(text).replace(/^\ufeff/, ''); return parseCells(text, guessSep(text)); };
