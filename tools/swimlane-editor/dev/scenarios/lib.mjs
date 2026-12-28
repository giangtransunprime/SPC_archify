// Shared by the scenarios: opens the built editor in a headless Chrome and reports "ok" / "SAI" lines.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch } from '../chrome-harness.mjs';
const here = path.dirname(fileURLToPath(import.meta.url));
export const SAMPLES = path.join(here, 'samples'), F = process.env.EDITOR_HTML || path.join(here, '../../swimlane-editor.html');
export const OUT = process.env.SPC_SCENARIO_OUT || path.join(os.tmpdir(), 'spc-scenarios');   // pictures and exported files
fs.mkdirSync(OUT, { recursive: true });
export async function start(o = {}) {
  const t = await launch({ width: 1440, height: 900, ...o }); await t.open(F, o); await t.sleep(700); t.bad = 0;
  t.check = (name, ok, more = '') => { if (!ok) t.bad++; console.log((ok ? 'ok   ' : 'SAI  ') + name + (ok || more === '' ? '' : ' → ' + (typeof more === 'string' ? more : JSON.stringify(more)).slice(0, 600))); return ok; };
  t.newErrors = () => { const e = t.errors.slice(t.seen || 0); t.seen = t.errors.length; return e; };
  t.done = async () => { const e = t.newErrors(); if (e.length) { t.bad++; console.log('LỖI console', JSON.stringify(e).slice(0, 1500)); } console.log(t.bad ? `HỎNG ${t.bad}` : 'SẠCH'); await t.close(); };
  t.pic = (n) => t.shot(path.join(OUT, n.replaceAll('/', '-') + '.png'));
  return t;
}
