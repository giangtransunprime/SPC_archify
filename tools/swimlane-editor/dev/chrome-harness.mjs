// Headless Chrome driver for the editor. No dependencies; needs Node 22+ (global WebSocket) and Google Chrome.
// It sends real mouse and keyboard input through the DevTools protocol, so pointer capture, double clicks,
// focus and keyboard shortcuts behave as they do for a person.
//
//   import { launch } from './chrome-harness.mjs';
//   const t = await launch();                              // { width, height, scale }
//   await t.open('tools/swimlane-editor/swimlane-editor.html', { noStart: true });
//   await t.eval('S.steps.length');                        // runs in the page: top-level await, last value (or the
//                                                          // value a returned promise resolves to) comes back as JSON
//   const p = await t.point('svg[data-swimlane-ui]', 120, 80, '#pv');   // diagram point -> page point
//   await t.mouse.click(p.x, p.y);  await t.mouse.dblclick(p.x, p.y);
//   await t.mouse.drag(x1, y1, x2, y2, { steps: 10, shift: true });
//   await t.key('z', { meta: true });  await t.type('chữ');  await t.clickSel('#bUndo');
//   t.nextDialog({ accept: true, text: 'Tên mới' });       // answer for the next confirm() / prompt()
//   await t.shot('/path/shot.png');                        // PNG of the viewport
//   t.errors                                               // console errors and uncaught exceptions so far
//   await t.close();
//
// As a command: node chrome-harness.mjs <html path or url> <script.mjs> [--start]
//   The script default-exports async (t) => result. Prints { result, errors, dialogs } as JSON and exits 1 on
//   an exception. The start screen is skipped unless --start is given.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const CHROME = process.env.ARCHIFY_CHROME || process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const KEYS = { Enter: 13, Escape: 27, Backspace: 8, Tab: 9, Delete: 46, ArrowLeft: 37, ArrowUp: 38, ArrowRight: 39, ArrowDown: 40, Space: 32, Home: 36, End: 35, PageUp: 33, PageDown: 34, F2: 113 };
const mods = (o = {}) => (o.alt ? 1 : 0) | (o.ctrl ? 2 : 0) | (o.meta ? 4 : 0) | (o.shift ? 8 : 0);

export async function launch({ width = 1440, height = 900, scale = 1, touch = false, chrome = CHROME } = {}) {   // touch: a phone or tablet, with t.touch for fingers
  if (typeof WebSocket !== 'function') throw new Error('chrome-harness needs Node 22 or newer (global WebSocket)');
  const dir = fs.mkdtempSync(path.join(process.env.SPC_HARNESS_TMP || os.tmpdir(), 'spc-chrome-'));
  const downloadDir = path.join(dir, 'downloads'); fs.mkdirSync(downloadDir);
  const proc = spawn(chrome, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${dir}`, '--no-first-run', '--no-default-browser-check',
    '--disable-extensions', '--disable-component-update', '--hide-scrollbars', `--window-size=${width},${height}`, 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
  const port = await new Promise((res, rej) => {
    let buf = ''; const timer = setTimeout(() => rej(new Error('Chrome did not start: ' + buf.slice(-400))), 30000);
    proc.stderr.on('data', (d) => { buf += d; const m = /DevTools listening on ws:\/\/[^:]+:(\d+)\//.exec(buf); if (m) { clearTimeout(timer); res(+m[1]); } });
    proc.on('exit', (c) => { clearTimeout(timer); rej(new Error('Chrome exited early (' + c + '): ' + buf.slice(-400))); });
  });
  const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
  const ws = new WebSocket(list.find((x) => x.type === 'page').webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = () => rej(new Error('cannot connect to Chrome')); });
  let seq = 0; const waiting = new Map(), listeners = [];
  ws.onmessage = (ev) => {
    const m = JSON.parse(ev.data);
    if (m.id && waiting.has(m.id)) { const w = waiting.get(m.id); waiting.delete(m.id); if (m.error) w.rej(new Error(m.error.message)); else w.res(m.result); }
    else if (m.method) for (const fn of [...listeners]) fn(m);
  };
  const send = (method, params = {}) => new Promise((res, rej) => { const id = ++seq; waiting.set(id, { res, rej }); ws.send(JSON.stringify({ id, method, params })); });
  const once = (method, ms = 30000) => new Promise((res, rej) => {
    const off = () => { clearTimeout(timer); listeners.splice(listeners.indexOf(fn), 1); };
    const fn = (m) => { if (m.method === method) { off(); res(m.params); } };
    const timer = setTimeout(() => { off(); rej(new Error('timeout waiting for ' + method)); }, ms);
    listeners.push(fn);
  });

  const errors = [], logs = [], dialogs = [], answers = [];
  listeners.push((m) => {
    if (m.method === 'Runtime.exceptionThrown') { const d = m.params.exceptionDetails; errors.push((d.exception && d.exception.description) || d.text); }
    if (m.method === 'Runtime.consoleAPICalled') {
      const text = m.params.args.map((a) => (a.value !== undefined ? String(a.value) : a.description || a.type)).join(' ');
      (m.params.type === 'error' || m.params.type === 'assert' ? errors : logs).push(text);
    }
    if (m.method === 'Page.javascriptDialogOpening') {
      const a = answers.shift() || { accept: true };
      dialogs.push({ type: m.params.type, message: m.params.message, accept: a.accept !== false, text: a.text });
      send('Page.handleJavaScriptDialog', { accept: a.accept !== false, promptText: a.text ?? m.params.defaultPrompt ?? '' }).catch(() => {});
    }
  });
  await send('Page.enable'); await send('Runtime.enable');
  await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: scale, mobile: touch });
  if (touch) await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  await send('Page.setDownloadBehavior', { behavior: 'allow', downloadPath: downloadDir }).catch(() => {});
  let initId = null;

  const t = {
    errors, logs, dialogs, downloadDir, send, sleep,
    // Loads a page. noStart skips the editor's start screen; init is extra script run before the page's own.
    async open(target, { noStart = false, init = '' } = {}) {
      const url = /^[a-z][a-z0-9+.-]*:/i.test(target) ? target : pathToFileURL(path.resolve(target)).href;
      if (initId) { await send('Page.removeScriptToEvaluateOnNewDocument', { identifier: initId }); initId = null; }
      const source = (noStart ? 'window.__noStart = true;' : '') + init;
      if (source) initId = (await send('Page.addScriptToEvaluateOnNewDocument', { source })).identifier;
      const loaded = once('Page.loadEventFired');
      await send('Page.navigate', { url }); await loaded; await sleep(400);
    },
    // Runs script text in the page like a console: top-level await works and the last value comes back as JSON.
    async eval(expression) {
      const fail = (d) => new Error('page: ' + ((d.exception && d.exception.description) || d.text));
      let r = await send('Runtime.evaluate', { expression, replMode: true, awaitPromise: true, userGesture: true });
      if (r.exceptionDetails) throw fail(r.exceptionDetails);
      if (r.result.subtype === 'promise') {   // an async function call: wait for it as well
        r = await send('Runtime.awaitPromise', { promiseObjectId: r.result.objectId, returnByValue: true });
        if (r.exceptionDetails) throw fail(r.exceptionDetails);
        return r.result.value;
      }
      if (!r.result.objectId) return r.result.value;
      const v = await send('Runtime.callFunctionOn', { objectId: r.result.objectId, functionDeclaration: 'function () { return this; }', returnByValue: true });
      if (v.exceptionDetails) throw fail(v.exceptionDetails);
      return v.result.value;
    },
    async waitFor(expression, ms = 5000) {
      const end = Date.now() + ms;
      for (;;) { const v = await t.eval(expression); if (v) return v; if (Date.now() > end) throw new Error('waitFor timed out: ' + expression); await sleep(80); }
    },
    // A point in an svg's own coordinates -> viewport point. frameSel names the iframe that holds the svg, if any.
    async point(svgSel, x, y, frameSel) {
      return t.eval(`(() => { const f = ${frameSel ? `document.querySelector(${JSON.stringify(frameSel)})` : 'null'};
        const doc = f ? f.contentDocument : document, svg = doc.querySelector(${JSON.stringify(svgSel)});
        if (!svg) throw new Error('no svg ' + ${JSON.stringify(svgSel)});
        const m = svg.getScreenCTM(), ix = m.a * ${x} + m.c * ${y} + m.e, iy = m.b * ${x} + m.d * ${y} + m.f;
        if (!f) return { x: ix, y: iy };
        const r = f.getBoundingClientRect(); return { x: r.left + f.clientLeft + ix * (r.width / f.offsetWidth), y: r.top + f.clientTop + iy * (r.height / f.offsetHeight) }; })()`);
    },
    // Box of an element in viewport coordinates (cx, cy is its centre). frameSel as in point().
    async rect(sel, frameSel) {
      return t.eval(`(() => { const f = ${frameSel ? `document.querySelector(${JSON.stringify(frameSel)})` : 'null'};
        const el = (f ? f.contentDocument : document).querySelector(${JSON.stringify(sel)}); if (!el) return null;
        const b = el.getBoundingClientRect(), o = f ? f.getBoundingClientRect() : { left: 0, top: 0 };
        const x = b.left + o.left + (f ? f.clientLeft : 0), y = b.top + o.top + (f ? f.clientTop : 0);
        return { x, y, w: b.width, h: b.height, cx: x + b.width / 2, cy: y + b.height / 2 }; })()`);
    },
    async clickSel(sel, o = {}) {
      const r = await t.rect(sel, o.frame); if (!r) throw new Error('no element ' + sel);
      if (!r.w || !r.h) throw new Error('element is not visible: ' + sel);
      await t.mouse.click(r.cx, r.cy, o); return r;
    },
    mouse: {
      async move(x, y, o = {}) { await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, modifiers: mods(o), button: o.down ? 'left' : 'none', buttons: o.down ? 1 : 0 }); },
      async down(x, y, o = {}) { await send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: o.button || 'left', buttons: o.button === 'right' ? 2 : 1, clickCount: o.count || 1, modifiers: mods(o) }); },
      async up(x, y, o = {}) { await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: o.button || 'left', buttons: 0, clickCount: o.count || 1, modifiers: mods(o) }); },
      async click(x, y, o = {}) { await t.mouse.move(x, y, o); await t.mouse.down(x, y, o); await t.mouse.up(x, y, o); await sleep(o.wait ?? 150); },
      async dblclick(x, y, o = {}) {
        await t.mouse.move(x, y, o); await t.mouse.down(x, y, o); await t.mouse.up(x, y, o); await sleep(40);
        await t.mouse.down(x, y, { ...o, count: 2 }); await t.mouse.up(x, y, { ...o, count: 2 }); await sleep(o.wait ?? 250);
      },
      async drag(x1, y1, x2, y2, o = {}) {
        const n = o.steps || 10; await t.mouse.move(x1, y1, o); await t.mouse.down(x1, y1, o);
        for (let i = 1; i <= n; i++) { await t.mouse.move(x1 + ((x2 - x1) * i) / n, y1 + ((y2 - y1) * i) / n, { ...o, down: true }); await sleep(15); }
        await t.mouse.up(x2, y2, o); await sleep(o.wait ?? 250);
      },
      async wheel(x, y, dx, dy, o = {}) { await send('Input.dispatchMouseEvent', { type: 'mouseWheel', x, y, deltaX: dx, deltaY: dy, modifiers: mods(o) }); await sleep(100); },
    },
    // Fingers: real touch input, needs launch({ touch: true }). Paths are lists of points, one list per finger.
    touch: {
      async send(type, pts) { await send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], id) => ({ x, y, id })) }); },
      async tap(x, y, o = {}) { await t.touch.send('touchStart', [[x, y]]); await sleep(o.hold ?? 40); await t.touch.send('touchEnd', []); await sleep(o.wait ?? 200); },
      async double(x, y) { await t.touch.tap(x, y, { wait: 90 }); await t.touch.tap(x, y, { wait: 300 }); },
      async hold(x, y, ms = 700) { await t.touch.tap(x, y, { hold: ms, wait: 250 }); },
      async move(from, to, o = {}) {   // from and to: [[x, y], ...], as many fingers as points
        const n = o.steps || 10; await t.touch.send('touchStart', from); await sleep(o.rest ?? 30);
        for (let i = 1; i <= n; i++) { await t.touch.send('touchMove', from.map(([x, y], k) => [x + ((to[k][0] - x) * i) / n, y + ((to[k][1] - y) * i) / n])); await sleep(16); }
        await sleep(o.still ?? 0); await t.touch.send('touchEnd', []); await sleep(o.wait ?? 300);
      },
      drag: (x1, y1, x2, y2, o) => t.touch.move([[x1, y1]], [[x2, y2]], o),
    },
    // One key press. key is a character ('a', '1', '?') or a name (Enter, Escape, Backspace, Delete, Tab, Arrow*, Space).
    async key(key, o = {}) {
      const ch = key === 'Space' ? ' ' : key, single = ch.length === 1;
      const vk = KEYS[key] ?? (single ? ch.toUpperCase().charCodeAt(0) : 0);
      const code = !single ? key : /[a-z]/i.test(ch) ? 'Key' + ch.toUpperCase() : /\d/.test(ch) ? 'Digit' + ch : ch === ' ' ? 'Space' : '';
      const base = { key: ch, code, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk, modifiers: mods(o) };
      const text = single && !o.meta && !o.ctrl ? ch : key === 'Enter' ? '\r' : undefined;
      const edit = o.meta && !o.alt ? { a: 'selectAll', c: 'copy', x: 'cut', v: 'paste', z: o.shift ? 'redo' : 'undo' }[ch.toLowerCase()] : '';   // macOS turns these keys into editing commands inside a text field
      await send('Input.dispatchKeyEvent', { type: text ? 'keyDown' : 'rawKeyDown', ...base, ...(text ? { text } : {}), ...(edit ? { commands: [edit] } : {}) });
      await send('Input.dispatchKeyEvent', { type: 'keyUp', ...base });
      await sleep(o.wait ?? 80);
    },
    async type(text) { await send('Input.insertText', { text }); await sleep(80); },
    nextDialog(answer) { answers.push(answer); },
    async shot(file, { clip } = {}) {
      const r = await send('Page.captureScreenshot', { format: 'png', ...(clip ? { clip: { ...clip, scale: 1 } } : {}) });
      fs.mkdirSync(path.dirname(path.resolve(file)), { recursive: true }); fs.writeFileSync(file, Buffer.from(r.data, 'base64')); return file;
    },
    downloads() { return fs.readdirSync(downloadDir).filter((f) => !f.endsWith('.crdownload')); },
    async close() {
      const gone = new Promise((r) => (proc.exitCode === null && proc.signalCode === null ? proc.once('exit', r) : r()));
      try { ws.close(); } catch (e) { /* already closed */ }
      proc.kill(); await Promise.race([gone, sleep(3000)]); if (proc.exitCode === null && proc.signalCode === null) { proc.kill('SIGKILL'); await Promise.race([gone, sleep(2000)]); }   // on a busy machine Chrome can ignore the polite request
      proc.stderr.destroy(); proc.unref();
      try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e) { /* Chrome may still hold files */ }
    },
  };
  return t;
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname)) {
  const args = process.argv.slice(2), start = args.includes('--start'), [page, script] = args.filter((a) => a !== '--start');
  if (!page || !script) { console.error('usage: node chrome-harness.mjs <html path or url> <script.mjs> [--start]'); process.exit(2); }
  const t = await launch();
  let code = 0, result;
  try {
    await t.open(page, { noStart: !start });
    result = await (await import(pathToFileURL(path.resolve(script)).href)).default(t);
  } catch (e) { code = 1; result = { exception: String((e && e.stack) || e) }; }
  console.log(JSON.stringify({ result, errors: t.errors, dialogs: t.dialogs }, null, 1));
  await t.close(); process.exit(code);
}
