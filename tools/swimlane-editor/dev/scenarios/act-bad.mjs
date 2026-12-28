import { start } from './lib.mjs'; const t=await start(),J=(x)=>t.eval(x);
const good={title:'Tốt',kind:'flow',data:{schema_version:1,diagram_type:'swimlane',meta:{title:'Tốt'},lanes:[{id:'a',label:'A'}],steps:[{id:'s1',lane:'a',row:1,label:'Việc thật'}],edges:[]}};
for(const [n,bad] of [['flow',{title:'Hỏng',kind:'flow',data:{lanes:'x',steps:5}}],['erd',{title:'Hỏng',kind:'erd',data:{entities:[null,{id:3}]}}],['free',{title:'Hỏng',kind:'free',data:{pages:7}}],['dia',{title:'Hỏng',kind:'dia',data:{diagram_type:'zzz',nodes:4}}]])for(const act of [0,1]){
 await J('showHome()');await t.sleep(200);await J(`openEntries([{name:'t.spcproj.json',text:${JSON.stringify(JSON.stringify({diagram_type:'spc-project',version:1,name:'T',active:act,sheets:[good,bad]}))},path:null}],false)`);await t.sleep(500);
 const orig=await J('JSON.stringify(P.sheets[1].data)');if(act===0){await J('activateSheet(1)');await t.sleep(500)}
 const s=await J(`({tab,vis:!document.getElementById('unkStage').hidden,txt:document.getElementById('unkStage').textContent.slice(0,60),n:[...document.querySelectorAll('#unkStage button')].length,others:['flowStage','erdStage','freeStage','diaStage'].filter(i=>document.getElementById(i)&&!document.getElementById(i).hidden)})`);
 if(['flow','erd'].includes(n))t.check(n+act+' báo tab hỏng',s.tab==='bad'&&s.vis&&/bị hỏng/.test(s.txt)&&!s.others.length,s);else console.log('    ',n,act,JSON.stringify(s));
 if(n==='flow'&&act)await t.pic('bad-tab');
 await J('activateSheet(0)');await t.sleep(400);t.check(n+act+' tab tốt vẽ được',await J(`tab==='flow'&&S.steps[0].label==='Việc thật'`));
 await J(`mutate(()=>{S.steps[0].label='Đã sửa'});projectSave()`);await J('setTitle(0,"Tên mới")');await J('activateSheet(1)');await t.sleep(300);await J('projectSave()');
 if(s.tab==='bad')t.check(n+act+' dữ liệu tab hỏng nguyên vẹn',await J(`JSON.stringify(P.sheets[1].data)`)===orig,[orig,await J(`JSON.stringify(P.sheets[1].data)`)]);t.check(n+act+' tab tốt còn nguyên',await J(`P.sheets[0].data.steps[0].label==='Đã sửa'&&P.sheets[0].title==='Tên mới'`));
}
// copies, with a stand-in for the app
await J(`window.__bk={};window.webkit={messageHandlers:{spcFile:{postMessage:async m=>{if(m.op==='backup'){(__bk[m.id]||={})['2026-12-28_1'+Object.keys(__bk[m.id]||{}).length+'.spcproj.json']=m.text;return 'ok'}if(m.op==='backups')return Object.entries(__bk).map(([id,f])=>({id,name:JSON.parse(Object.values(f).at(-1)).name,files:Object.keys(f).reverse().map(name=>({name,mtime:Date.now()/1000}))}));if(m.op==='backupRead')return __bk[m.id][m.file];return -1}}}}`);
await J('backupSweep()');const c=await J(`[Object.keys(__bk).length,(async()=>0)()&&0]`),cnt=await J('Object.keys(__bk).length'),all=await J('recentProjects().then(l=>l.length)');t.check('mở app: chép đủ mọi dự án',cnt===all&&cnt>0,[cnt,all]);
await J(`__bk.__n=undefined;delete __bk.__n;window.__w=0;const o=webkit.messageHandlers.spcFile.postMessage;webkit.messageHandlers.spcFile.postMessage=m=>{if(m.op==='backup')__w++;return o(m)};0`);await J('backupSweep()');t.check('không chép lại khi chưa đổi',await J('__w')===0,await J('__w'));
await J(`activateSheet(0);mutate(()=>{S.steps[0].label='Lần cuối'});projectSave()`);await J('backupFlush()');t.check('sửa thì chép lại',await J('__w')===1&&await J(`Object.values(__bk[P.id]).at(-1).includes('Lần cuối')`));
await J('showHome()');await t.sleep(500);await t.click?.('#hBk');await J(`document.getElementById('hBk').click()`);await t.sleep(500);await t.pic('bk');const n0=await J('recentProjects().then(l=>l.length)');await J(`document.querySelector('.bkl [data-r]').click()`);await t.sleep(900);
t.check('khôi phục thành dự án mới',await J(`P.name.endsWith('(khôi phục)')&&document.getElementById('start').hidden`)&&await J('recentProjects().then(l=>l.length)')===n0+1);
await J(`window.__del=(async()=>{for(const p of await recentProjects())await deleteProject(p.id)})()`);await J('__del');await J('backupSweep()');await t.sleep(200);t.check('mất hết dự án thì mời khôi phục',/có bản sao lưu/.test(await J('document.body.textContent')));
await t.done();
