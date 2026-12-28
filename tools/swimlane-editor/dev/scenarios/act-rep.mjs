import { start } from './lib.mjs';
const T = `(()=>{storeSheet();return [S.steps[3].label, P.sheets.map(s=>s.kind+':'+JSON.stringify(s.data).split(/đặt hàng/i).length), P.sheets.map(s=>s.id), P.active, P.id, P.persisted]})()`;
for (const mode of ['noStart', 'example', 'gallery']) {
  const t = await start({ noStart: mode === 'noStart' }), J = (x) => t.eval(x);
  if (mode === 'example') { const b = await J(`(()=>{const e=[...document.querySelectorAll('button,a,[role=button]')].find(e=>/ví dụ/i.test(e.textContent)&&e.offsetWidth);if(!e)return null;const q=e.getBoundingClientRect();return {x:q.left+q.width/2,y:q.top+q.height/2,t:e.textContent.trim().slice(0,40)}})()`); console.log('nút', b?.t); if (b) await t.mouse.click(b.x, b.y); await t.sleep(900); }
  if (mode === 'gallery') { await J(`galCreate('flow:mua-hang','project')`); await t.sleep(800); }
  console.log(mode, 'trước', JSON.stringify(await J(T)));
  await t.key('f', { meta: true }); await t.sleep(300); await t.clickSel('#fnQ'); await t.type('đặt hàng'); await t.sleep(400); await t.clickSel('#fnTo'); await t.type('ĐH_QA'); await t.sleep(100); await t.clickSel('#fnEach'); await t.sleep(600);
  console.log(mode, 'sau  ', JSON.stringify(await J(T)), await J(`$('fnCount').textContent`)); const z = await J(T); t.check(mode + ': thay hết mọi tab', z[1].every((x) => x.endsWith(':1')), z[1]); await t.done();
}
