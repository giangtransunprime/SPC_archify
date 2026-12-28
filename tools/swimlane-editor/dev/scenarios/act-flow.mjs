import { start } from './lib.mjs';
const t = await start(); const stop = async (e) => { console.log('DỪNG', String(e?.stack || e).slice(0, 700)); await t.done().catch(() => {}); process.exit(1); }; process.on('uncaughtException', stop); process.on('unhandledRejection', stop);
const nap = (n = 350) => t.sleep(n), J = (js) => t.eval(`JSON.stringify(${js})`).then((v) => (v === undefined ? undefined : JSON.parse(v)));
const pt = (js) => J(`(()=>{const q=${js};if(!q)return null;const r=view.toClient(q);return [r.left+r.width/2,r.top+r.height/2]})()`), at = (id) => pt(`stepRep('${id}')`), xy = (js) => J(`(()=>{const [x,y]=${js};const r=view.toClient({x,y,width:0,height:0});return [r.left,r.top]})()`);
const msg = () => t.eval('$("msg").textContent');
await t.eval(`galCreate('flow:duyet-chi','project')`); await t.waitFor('tab==="flow"&&!!view.svg&&!!R', 9000); await nap(300);
console.log(await J('({lanes:S.lanes.length,steps:S.steps.map(s=>[s.id,s.lane,s.row,s.label]),cols:S.layout?.columns?.map(c=>[c.id,c.title]),edges:S.edges.length})'));
const ids = await J('S.steps.map(s=>s.id)'), a = ids[1], n0 = ids.length, e0 = await t.eval('S.edges.length');
await t.mouse.click(...(await at(a))); await nap(150); t.check('bấm chọn bước', (await t.eval('sel?.id')) === a, await J('sel'));
await t.mouse.dblclick(...(await at(a))); await nap(200); t.check('nhấp đúp mở ô sửa', await t.eval('!!inlineBox')); await t.key('a', { meta: true }); await t.type('2. Lập đề nghị chi'); await t.key('Enter'); await nap(500);
t.check('Enter lưu nhãn', (await t.eval(`stepOf('${a}').label`)) === '2. Lập đề nghị chi', await J(`[stepOf('${a}').label,!!inlineBox]`)); if (await t.eval('!!inlineBox')) { await t.key('Escape'); await nap(200); }
await t.key('z', { meta: true }); await nap(500); t.check('hoàn tác nhãn', (await t.eval(`stepOf('${a}').label`)) !== '2. Lập đề nghị chi');
await t.mouse.click(...(await at(a))); await nap(150); await t.key('Tab'); await nap(700); t.check('Tab thêm bước', (await t.eval('S.steps.length')) === n0 + 1 && (await t.eval('S.edges.length')) === e0 + 1, await J('[S.steps.length,S.edges.length,$("msg").textContent]')); if (await t.eval('!!inlineBox')) { await t.type('Bước mới'); await t.key('Enter'); await nap(500); }
const nw = await t.eval('sel?.id'); t.check('bước mới được chọn', !!nw && nw !== a, nw); await t.pic('fl-tab');
{ // drag to another lane on the same row
  const c = await J(`(()=>{const s=stepOf('${nw}'),L=S.lanes.length,li=laneIdx(s.lane);const free=[...Array(L).keys()].find(i=>i!==li&&!S.steps.some(q=>q.row===s.row&&laneIdx(q.lane)===i));return [free,S.lanes[free].id]})()`);
  const to = await xy(`[R.lanes[${c[0]}].x+R.lanes[${c[0]}].width/2, stepRep('${nw}').y+stepRep('${nw}').height/2]`); await t.mouse.drag(...(await at(nw)), ...to); await nap(600); t.check('kéo sang làn khác', (await t.eval(`stepOf('${nw}').lane`)) === c[1], await J(`[stepOf('${nw}').lane,$("msg").textContent]`));
}
{ // widen by the right grip
  const s0 = await J(`({l:laneIdx(stepOf('${nw}').lane),n:S.lanes.length})`); const g = await xy(`[stepRep('${nw}').x+stepRep('${nw}').width, stepRep('${nw}').y+stepRep('${nw}').height]`), lw = await J(`(()=>{const r=view.toClient({x:0,y:0,width:R.lanes[0].width,height:0});return r.width})()`);
  const dir = s0.l < s0.n - 1; if (dir) { await t.mouse.drag(...g, g[0] + lw * 0.3, g[1]); await nap(600); const sp = await t.eval(`spanOf(stepOf('${nw}'))`); t.check('kéo giãn theo nấc nhỏ', sp > 1 && sp < 1.6 && Math.abs(sp * 8 - Math.round(sp * 8)) < 1e-6, [sp, await msg()]); await t.key('z', { meta: true }); await nap(400); t.check('hoàn tác giãn', (await t.eval(`spanOf(stepOf('${nw}'))`)) === 1); }
}
{ // connect by dragging a dot
  const last = ids[ids.length - 1]; await t.mouse.click(...(await at(nw))); await nap(200); const dot = await xy(`anchor(stepRep('${nw}'),'right')`), e1 = await t.eval('S.edges.length'); await t.mouse.drag(...dot, ...(await at(last))); await nap(700); t.check('kéo chấm nối', (await t.eval('S.edges.length')) === e1 + 1 || /đã có|hoàn tác/i.test(await msg()), [e1, await t.eval('S.edges.length'), await msg()]);
}
{ // edge
  const e = await J(`(()=>{const e=R.edges[0],p=e.points,i=Math.floor((p.length-1)/2);return [e.index,(p[i][0]+p[i+1][0])/2,(p[i][1]+p[i+1][1])/2]})()`), q = await xy(`[${e[1]},${e[2]}]`); await t.mouse.click(...q); await nap(200); t.check('bấm chọn mũi tên', (await t.eval('sel?.kind')) === 'edge', await J('sel')); await t.mouse.dblclick(...q); await nap(250); t.check('nhấp đúp mũi tên mở ô nhãn', await t.eval('!!inlineBox')); await t.type('Đủ'); await t.key('Enter'); await nap(500); t.check('nhãn mũi tên', (await t.eval(`S.edges[${e[0]}].label`)) === 'Đủ', await J(`[S.edges[${e[0]}],$("msg").textContent]`));
}
{ // description cell
  const p = await J(`(()=>{const d=R.descriptions[0];return d?[d.id]:null})()`); if (p) { await t.mouse.dblclick(...(await pt('R.descriptions[0]'))); await nap(250); t.check('nhấp đúp mô tả', await t.eval('!!inlineBox')); await t.key('a', { meta: true }); await t.type('Mô tả gõ lại'); await t.key('Enter', { meta: true }); await nap(500); t.check('lưu mô tả', (await t.eval(`stepOf('${p[0]}').description`)) === 'Mô tả gõ lại', await J(`stepOf('${p[0]}').description`)); }
}
{ // extra column: empty cell and filled cell
  let has = await t.eval('!!S.layout?.columns?.length'); if (!has) { await t.mouse.click(...(await xy('[4,R.viewBox[1]-4]'))); await nap(250); await t.clickSel('#colAdd'); await nap(600); has = await t.eval('!!S.layout?.columns?.length'); } t.check('có cột phụ', has);
  const c = await J(`(()=>{const col=R.columns[0],row=R.rows.find(r=>{const o=S.steps.filter(q=>q.row===r.row);return o.length&&!o.some(q=>q.cells?.[col.id])&&!(S.layout.columns[0].spans||[]).some(sp=>{const f=stepOf(sp.from).row,t=stepOf(sp.to).row;return r.row>=f&&r.row<=t})});return row?[col.id,row.row,col.x+col.width/2,row.top+row.height/2]:null})()`);
  if (c) { await t.mouse.dblclick(...(await xy(`[${c[2]},${c[3]}]`))); await nap(250); t.check('nhấp đúp ô trống cột phụ', await t.eval('!!inlineBox')); await t.type('BM-07'); await t.mouse.click(...(await xy('[4,R.viewBox[1]-4]'))); await nap(600); t.check('bấm ra ngoài lưu ô', await t.eval(`S.steps.some(q=>q.cells?.['${c[0]}']==='BM-07')`), await J('S.steps.map(s=>s.cells)')); }
}
{ // lane: hover shows buttons, double click renames, + adds
  const h = await xy('[R.lanes[1].x+R.lanes[1].width/2,R.top+16]'); await t.mouse.move(...h); await nap(250); t.check('rê tên làn hiện nút', (await t.eval('laneHot')) === 1, await t.eval('laneHot')); await t.pic('fl-lane'); await t.mouse.dblclick(...h); await nap(250); t.check('nhấp đúp tên làn', await t.eval('!!inlineBox')); await t.key('a', { meta: true }); await t.type('Kế toán trưởng'); await t.key('Enter'); await nap(500); t.check('đổi tên làn', (await t.eval('S.lanes[1].label')) === 'Kế toán trưởng', await J('S.lanes[1]'));
  const n = await t.eval('S.lanes.length'), plus = await xy('[R.lanes[1].x+R.lanes[1].width,R.top+26]'); await t.mouse.move(...h); await nap(150); await t.mouse.click(...plus); await nap(700); t.check('nút ＋ thêm làn', (await t.eval('S.lanes.length')) === n + 1, [n, await t.eval('S.lanes.length'), await msg()]);
  const h2 = await xy('[R.lanes[2].x+R.lanes[2].width/2,R.top+16]'); if (await t.eval('!!inlineBox')) { await t.key('Escape'); await nap(200); } await t.mouse.move(...h2); await nap(200); const x = await xy('[R.lanes[2].x+R.lanes[2].width-13,R.top+13]'); await t.mouse.move(...x); await nap(100); await t.mouse.click(...x); await nap(700); t.check('nút × xóa làn trống', (await t.eval('S.lanes.length')) === n, [await t.eval('S.lanes.length'), await msg()]);
}
{ // several steps
  await t.mouse.click(...(await at(ids[0]))); await nap(150); await t.mouse.click(...(await at(ids[1])), { shift: true }); await nap(200); t.check('Shift chọn thêm', (await t.eval('sel?.ids?.length')) === 2, await J('sel')); await t.pic('fl-many');
  const merge = await t.eval('!!document.querySelector("[data-merge]")'); t.check('nút gộp ô', merge); if (merge) { await t.clickSel('[data-merge]'); await nap(250); await t.key('a', { meta: true }); await t.type('Chung'); await t.key('Enter', { meta: true }); await nap(600); t.check('gộp ô', await t.eval('S.layout.columns.some(c=>c.spans?.some(s=>s.text==="Chung"))'), [await J('S.layout.columns'), await msg()]); }
  await t.key('c', { meta: true }); await nap(100); await t.key('v', { meta: true }); await nap(700); t.check('chép dán các bước', (await t.eval('S.steps.length')) === n0 + 3, [await t.eval('S.steps.length'), await msg()]); await t.key('Delete'); await nap(600); t.check('xóa nhiều bước', (await t.eval('S.steps.length')) === n0 + 1, await t.eval('S.steps.length')); await t.key('z', { meta: true }); await nap(500); t.check('hoàn tác xóa', (await t.eval('S.steps.length')) === n0 + 3);
}
{ // link to a new tab
  await t.eval(`addSheet('flow',KIND.flow.blank(),'Quy trình phụ')`); await nap(600); await t.eval('activateSheet(0)'); await nap(700); await t.mouse.click(...(await at(ids[0]))); await nap(250);
  const pick = await t.eval(`(()=>{const e=$('lkAdd');if(!e)return'không có ô';const o=[...e.options].find(o=>/Quy trình phụ/.test(o.textContent));e.value=o.value;e.onchange({target:e});return o.textContent})()`); await nap(600);
  t.check('đặt liên kết', String(JSON.stringify(await J(`S.links?.['${ids[0]}']`))).includes('Quy trình phụ'), [pick, await J('S.links')]); await t.key('Escape'); await nap(300); await t.mouse.click(...(await at(ids[0])), { meta: true }); await nap(800); t.check('Cmd bấm sang tab', (await t.eval('P.active')) === 1, [await t.eval('P.active'), await msg()]);
  await t.eval('activateSheet(0)'); await nap(600); await t.clickSel('[data-mode="view"]'); await nap(1200); await t.pic('fl-view'); const q = await at(ids[0]); if (q) { await t.mouse.click(...q); await nap(900); t.check('chế độ xem: bấm bước mở cửa sổ', (await t.eval("document.querySelectorAll('.pkw').length")) === 1 && (await t.eval('P.active')) === 0, [await t.eval("document.querySelectorAll('.pkw').length"), await t.eval('P.active')]); }
}
await t.done();
