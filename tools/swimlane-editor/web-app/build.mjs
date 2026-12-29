// Builds web-app/dist: the editor as a web page that can be added to the home screen of an iPhone or iPad and
// then works without a network. Run tools/swimlane-editor/build.mjs first.
//   node tools/swimlane-editor/web-app/build.mjs [output folder]
// Serve the folder over https (GitHub Pages, Cloudflare Pages, any static host). There is no server part:
// projects stay in the storage of the phone.
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url)), out = path.resolve(process.argv[2] || path.join(here, 'dist'));
const page = fs.readFileSync(path.join(here, '../swimlane-editor.html'), 'utf8'), head = `<link rel="manifest" href="manifest.webmanifest"><link rel="apple-touch-icon" href="icon-180.png"><link rel="icon" href="icon-192.png">
<meta name="apple-mobile-web-app-capable" content="yes"><meta name="mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-title" content="SPC Flowchart"><meta name="apple-mobile-web-app-status-bar-style" content="default"><meta name="theme-color" content="#ececf0" media="(prefers-color-scheme:light)"><meta name="theme-color" content="#1c1c1e" media="(prefers-color-scheme:dark)"><meta name="robots" content="noindex">
<script>if ('serviceWorker' in navigator && /^http/.test(location.protocol)) addEventListener('load', () => { const old = !!navigator.serviceWorker.controller; navigator.serviceWorker.register('sw.js').then((r) => document.addEventListener('visibilitychange', () => { if (!document.hidden) r.update().catch(() => {}); })).catch(() => {}); navigator.serviceWorker.addEventListener('controllerchange', () => { if (old) say('Đã tải bản mới. Đóng hẳn ứng dụng rồi mở lại để dùng.'); }); });</script>
`;
// web-app/google.json {clientId, apiKey, appId}: names of the Google app, public by nature (they work only from the addresses allowed there)
const gfile = path.join(here, 'google.json'), gconf = fs.existsSync(gfile) ? JSON.parse(fs.readFileSync(gfile, 'utf8')) : null;
if (gconf) for (const k of ['clientId', 'apiKey', 'appId']) if (typeof gconf[k] !== 'string' || !gconf[k]) throw new Error('google.json: missing ' + k);
const drive = gconf ? `<script>window.SPC_GOOGLE = ${JSON.stringify({ clientId: gconf.clientId, apiKey: gconf.apiKey, appId: gconf.appId }).replace(/</g, '\\u003c')};</script>\n` : '';
const at = page.indexOf('<title>'); if (at < 0) throw new Error('swimlane-editor.html has no <title>');
const html = page.slice(0, at) + head + drive + page.slice(at), icons = [180, 192, 512].map((s) => `icon-${s}.png`);
const manifest = JSON.stringify({ name: 'SPC Flowchart', short_name: 'SPC Flowchart', lang: 'vi', start_url: './', scope: './', display: 'standalone', background_color: '#ececf0', theme_color: '#ececf0', icons: [192, 512].map((s) => ({ src: `icon-${s}.png`, sizes: `${s}x${s}`, type: 'image/png' })) }, null, 2);
const stamp = createHash('sha256').update(html).update(manifest).digest('hex').slice(0, 12);
const worker = `// Keeps the whole application on the device. A new version is fetched in the background and used at the next start.
const NAME = 'spc-flowchart-${stamp}', FILES = ${JSON.stringify(['./', 'manifest.webmanifest', ...icons])};
self.addEventListener('install', (ev) => ev.waitUntil(caches.open(NAME).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', (ev) => ev.waitUntil(caches.keys().then((all) => Promise.all(all.filter((k) => k.startsWith('spc-flowchart-') && k !== NAME).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (ev) => { if (ev.request.method !== 'GET' || new URL(ev.request.url).origin !== location.origin) return; ev.respondWith(caches.open(NAME).then((c) => c.match(ev.request.mode === 'navigate' ? './' : ev.request, { ignoreSearch: true })).then((r) => r || fetch(ev.request))); });
`;
fs.mkdirSync(out, { recursive: true });
fs.writeFileSync(path.join(out, 'index.html'), html); fs.writeFileSync(path.join(out, 'manifest.webmanifest'), manifest); fs.writeFileSync(path.join(out, 'sw.js'), worker); fs.writeFileSync(path.join(out, '.nojekyll'), '');
for (const f of icons) fs.copyFileSync(path.join(here, 'icons', f), path.join(out, f));
console.log(`${out}: ${(html.length / 1024).toFixed(0)} KB, ${stamp}${gconf ? ', Google Drive' : ''}`);
