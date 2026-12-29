// Builds tools/swimlane-editor/swimlane-editor.html: the editor UI plus the real swimlane
// renderer and viewer template in one offline file. esbuild is a build-time tool only:
//   npm i --no-save esbuild && node tools/swimlane-editor/build.mjs
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { galleryDoc } from './core/gallery.mjs';

const editorDir = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(editorDir, '../../archify');
let esbuild;
try { esbuild = await import('esbuild'); } catch {
  console.error('esbuild is required to build the editor: npm i --no-save esbuild');
  process.exit(1);
}

const locales = {}; // read-only files the renderer reads at import time, served by the browser fs shim
for (const file of fs.readdirSync(path.join(root, 'locales'))) {
  if (file.endsWith('.json')) locales[file] = fs.readFileSync(path.join(root, 'locales', file), 'utf8');
}
for (const file of ['NOTICE', 'LICENSE', 'LICENSE-MIT', 'THIRD_PARTY_NOTICES.md']) locales[file] = fs.readFileSync(path.join(root, file), 'utf8');
const unavailable = `const no = () => { throw new Error('Not available in the browser editor'); };
export default new Proxy({}, { get: (_, key) => (key === 'constants' ? {} : no) });
export const createHash = no, randomBytes = no, spawnSync = no, lookup = no, setTimeout = no;
export const fileURLToPath = (url) => String(url?.href ?? url);`;
const shims = {
  'node:fs': `${unavailable}\nconst LOCALES = ${JSON.stringify(locales)};
export const readFileSync = (target) => {
  const name = String(target).split('/').pop();
  if (!(name in LOCALES)) throw new Error('Not available in the browser editor: ' + target);
  return LOCALES[name];
};`.replace('export default new Proxy({}, { get: (_, key) => (key === \'constants\' ? {} : no) });', "export default { readFileSync: (...a) => readFileSync(...a), constants: {} };"),
};
shims['node:path'] = `const norm = (p) => { const abs = p.startsWith('/'), out = []; for (const s of p.split('/')) { if (!s || s === '.') continue; if (s === '..') out.pop(); else out.push(s); } return (abs ? '/' : '') + out.join('/'); };
export const sep = '/';
export const normalize = (p) => norm(String(p));
export const join = (...a) => norm(a.filter(Boolean).join('/'));
export const resolve = (...a) => { let p = ''; for (const s of a) p = String(s).startsWith('/') ? String(s) : (p ? p + '/' + s : String(s)); return norm(p.startsWith('/') ? p : '/' + p); };
export const dirname = (p) => { const s = String(p).replace(/\\/+$/, ''), i = s.lastIndexOf('/'); return i < 0 ? '.' : i === 0 ? '/' : s.slice(0, i); };
export const basename = (p, ext) => { let b = String(p).replace(/\\/+$/, '').split('/').pop(); if (ext && b.endsWith(ext)) b = b.slice(0, -ext.length); return b; };
export const extname = (p) => { const b = basename(p), i = b.lastIndexOf('.'); return i > 0 ? b.slice(i) : ''; };
export const isAbsolute = (p) => String(p).startsWith('/');
export const relative = (from, to) => String(to);
export default { sep, normalize, join, resolve, dirname, basename, extname, isAbsolute, relative };`;

// The other archify renderers are command-line scripts: each reads its input at module top level and writes the
// page at the end. To draw them in the browser without changing archify/, the script body is wrapped in a
// function that runs again for every preview; cli-browser.mjs hands it the diagram and receives the page parts.
const WRAPPED = ['architecture', 'workflow', 'sequence', 'dataflow', 'lifecycle', 'class', 'tree', 'timeline', 'waterfall'];
function wrapRenderer(file) {
  const lines = fs.readFileSync(file, 'utf8').split('\n');
  let i = 0, inImport = false;
  for (; i < lines.length; i++) {
    const line = lines[i], text = line.trimEnd();
    if (inImport) { if (text.endsWith(';')) inImport = false; continue; }
    if (line.startsWith('import ')) { inImport = !text.endsWith(';'); continue; }
    if (!text || line.startsWith('//')) continue;
    break;
  }
  const head = lines.slice(0, i).join('\n');
  // WebKit before Safari 16.4 cannot parse a lookbehind and would refuse the whole bundle: such a regular expression is built only when it runs.
  const body = lines.slice(i).join('\n').replace(/\/((?:[^\/\n\\]|\\.)*\(\?<[=!](?:[^\/\n\\]|\\.)*)\/(?=\))/g, (_, source) => `new RegExp(${JSON.stringify(source)})`);
  if (/\/[^/\n]*\(\?<[=!]/.test(body)) throw new Error(`${file}: a lookbehind was not rewritten`);
  if (!head.includes("'../shared/cli.mjs'")) throw new Error(`${file}: expected an import of ../shared/cli.mjs`);
  if (/^(import|export)\s/m.test(body)) throw new Error(`${file}: an import or export follows the first statement, which the browser wrapper cannot handle`);
  return `${head.replace("'../shared/cli.mjs'", JSON.stringify(path.join(editorDir, 'cli-browser.mjs')))}\nexport default async function run(process, console) {\n${body}\n}\n`;
}
const plugin = {
  name: 'node-shims',
  setup(build) {
    build.onResolve({ filter: /^node:/ }, (args) => ({ path: args.path, namespace: 'node-shim' }));
    build.onLoad({ filter: /.*/, namespace: 'node-shim' }, (args) => ({ contents: shims[args.path] || unavailable, loader: 'js' }));
    build.onLoad({ filter: /renderers[\\/][a-z]+[\\/]render-[a-z]+\.mjs$/ }, (args) => {
      const type = path.basename(args.path).slice('render-'.length, -'.mjs'.length);
      if (!WRAPPED.includes(type) || path.basename(path.dirname(args.path)) !== type) return undefined;
      return { contents: wrapRenderer(args.path), loader: 'js', resolveDir: path.dirname(args.path) };
    });
  },
};

const result = await esbuild.build({
  entryPoints: [path.join(editorDir, 'browser-entry.mjs')],
  bundle: true, write: false, format: 'iife', globalName: 'ArchifyBrowser', platform: 'browser',
  loader: { '.html': 'text' },
  define: { 'import.meta.url': '"file:///archify/renderers/shared/i18n.mjs"' },
  banner: { js: "globalThis.process = globalThis.process || { env: {}, argv: [], platform: 'browser' }; globalThis.SharedArrayBuffer = globalThis.SharedArrayBuffer || ArrayBuffer; globalThis.Buffer = globalThis.Buffer || { byteLength: (text) => new TextEncoder().encode(String(text)).length };" },
  plugins: [plugin], legalComments: 'none', logLevel: 'warning',
});
// The editor's own script is cut into files that share one scope; the page lists their places in order.
const PANES = {
  KINDS_PANE: 'kinds-pane.js', GRID_PANE: 'grid-pane.js', FLOW_PANE: 'flow-pane.js', ERD_PANE: 'erd-pane.js', CANVAS_PANE: 'canvas-pane.js', CANVAS_PANEL: 'canvas-panel.js',
  TOUCH_PANE: 'touch-pane.js', DRIVE_PANE: 'drive-pane.js', DIAGRAM_PANE: 'diagram-pane.js', PROJECT_PANE: 'project-pane.js', LINKS_PANE: 'links-pane.js', DOCS_PANE: 'docs-pane.js', FIND_PANE: 'find-pane.js', REVIEW_PANE: 'review-pane.js', EXPORT_PANE: 'export-pane.js', LIBRARY_PANE: 'library-pane.js', GALLERY_PANE: 'gallery-pane.js', HOME_PANE: 'home-pane.js', BACKUP_PANE: 'backup-pane.js', KNOWLEDGE_PANE: 'knowledge-pane.js',
};
const read = (name) => fs.readFileSync(path.join(editorDir, name), 'utf8');
const inScript = (text) => text.replace(/<\/script/gi, '<\\/script'), inJson = (value) => JSON.stringify(value).replace(/</g, '\\u003c');
let out = read('swimlane-editor.src.html');
const fill = (slot, text) => { if (out.split(slot).length !== 2) throw new Error(`swimlane-editor.src.html must hold ${slot} exactly once`); out = out.replace(slot, () => text); };
for (const [slot, file] of Object.entries(PANES)) fill(`/*__${slot}__*/`, inScript(read(file)));
const script = out.slice(out.indexOf('<script>', out.indexOf('/*__ARCHIFY_BUNDLE__*/')) + 8, out.lastIndexOf('</script>')), names = new Map();   // the editor's own script is the one after the bundle
new vm.Script(script, { filename: 'editor-script.js' });   // a syntax error, or a const or let declared twice, stops the build here
for (const m of script.matchAll(/^(?:async\s+)?function\s*\*?\s*([\w$]+)/gm)) { if (names.has(m[1])) throw new Error(`function ${m[1]} is declared twice in the editor script`); names.set(m[1], 1); }
fill('__VERSION__', read('mac-app/VERSION').trim());
fill('__SEED__', inJson(galleryDoc('flow:mua-hang').data));
fill('__SEED_ERD__', inJson({ schema_version: 1, diagram_type: 'erd', ...galleryDoc('erd:ban-hang').data }));
fill('__MODELS__', inJson(JSON.parse(read('diagram-models.json'))));
fill('/*__ARCHIFY_BUNDLE__*/', inScript(result.outputFiles[0].text));
fs.writeFileSync(path.join(editorDir, 'swimlane-editor.html'), out);
console.log(`swimlane-editor.html ${(out.length / 1024).toFixed(0)} KB`);
