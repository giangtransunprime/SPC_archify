import { start, OUT } from './lib.mjs'; import fs from 'node:fs';
const t = await start({ width: 1440, height: 900 }), J = (x) => t.eval(x), wait = (ms = 250) => t.sleep(ms), say = () => J(`$('msg').textContent`);
await J(`galCreate('free:luu-do','project')`); await wait(700); await J(`freeSelect(F.shapes.slice(1,4).map(s=>s.id))`); await J(`saveMine();0`); await wait(300); await t.pic('mine0'); await t.key('Enter'); await wait(500);
t.check('lưu hình', await J('myShapes.length') === 1, await say()); t.check('nhóm hiện đầu khay', /Hình của tôi/.test(await J(`$('freePal').querySelector('.pgrp summary')?.textContent||''`)));
const n0 = await J('F.shapes.length'); await t.clickSel('.pali[data-kind=mine]'); await wait(400); t.check('bấm là chèn', await J('F.shapes.length') === n0 + 3, [n0, await J('F.shapes.length')]); await t.pic('mine1');
await t.open((await import('./lib.mjs')).F); await wait(1200); t.check('còn sau khi mở lại', await J('myShapes.length') === 1);
await J(`galCreate('flow:mua-hang','project')`); await wait(700); await J(`S.notes=[{id:'g1',text:'BÍ MẬT'}];mutate(()=>{})`); await wait(300);
for (const f of ['png', 'svg']) {
  await J(`openExport('${f}')`); await wait(300); await J(`$('xCur').click()`); if (!(await J(`$('xCarry').checked`))) await t.clickSel('#xCarry'); if (f === 'png') await t.pic('mine2'); await t.clickSel('#xGo'); await wait(1800);
  const file = (await t.downloads()).find((x) => x.endsWith('.' + f)); t.check('có tệp ' + f, !!file); const b64 = fs.readFileSync(t.downloadDir + '/' + file).toString('base64'); fs.copyFileSync(t.downloadDir + '/' + file, OUT + '/carry.' + f); t.check('không kèm nhận xét', !Buffer.from(b64, 'base64').includes('BÍ MẬT'));
  const k = await J('P.sheets.length'); await J(`(async()=>{const u=bytesOf(${JSON.stringify(b64)});await openEntries([await entryOf(new File([u],'${file}'))],true)})()`); await wait(700); t.check('mở lại ' + f, await J(`P.sheets.length===${k}+1 && tab==='flow' && S.steps.length===9`), await say());
}
const b1 = fs.readFileSync(OUT + '/mine0.png').toString('base64'); await J(`openEntries([{name:'x.png',b64:${JSON.stringify(b1)}}],true)`); await wait(300); t.check('ảnh thường thì báo', /không kèm dữ liệu/.test(await say()), await say());
await J(`galCreate('erd:ban-hang','tab')`); await wait(800); for (const k of ['keys', 'names']) { await J(`(()=>{const i=P.sheets.findIndex(s=>s.kind==='erd');activateSheet(i)})()`); await wait(700); await J(`$('bErdMin').click()`); await wait(200); await J(`$('mnK').value='${k}'`); await t.clickSel('#mnGo'); await wait(1300); t.check('rút gọn ' + k, await J(`tab==='erd' && /rút gọn/.test(P.sheets[P.active].title) && E.entities.length===6 && E.relationships.length>0`), await J('P.sheets[P.active].title')); t.check('hình không lỗi', !(await J(`erdFrame.svg?0:1`))); await t.pic('mine-' + k); }
await t.newErrors(); await t.done();
