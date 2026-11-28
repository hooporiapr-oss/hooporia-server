// La Isla (recreation-isla.html) tests: scenes and deterministic art, every scene at every difficulty (piece conservation and exact image
// reconstruction), image-asset support, selection, hints, undo, continuity, gallery progress, completion reporting once, language, audio, layouts.
const express=require('express'),http=require('http'),{chromium}=require('playwright');
const BPM=process.env.RITNOME_BPM_DIR,OUT=process.env.RITNOME_OUT||require('os').tmpdir();if(!BPM){console.log('skip: RITNOME_BPM_DIR not set');process.exit(0)}
const app=express();app.use(express.static(BPM));const srv=http.createServer(app);
let pass=0,fail=0;const ok=(c,m)=>{if(c)pass++;else{fail++;console.log('FAIL',m)}};
srv.listen(0,'127.0.0.1',async()=>{const base='http://127.0.0.1:'+srv.address().port;const b=await chromium.launch();
async function mk(w,h,ls,touch){const c=await b.newContext({viewport:{width:w,height:h},hasTouch:!!touch});await c.route(/fonts\./,r=>r.abort());if(ls)await c.addInitScript(l=>{try{if(!localStorage.getItem('__seeded')){localStorage.setItem('ritnome-bpm-lang',l);localStorage.setItem('__seeded','1')}}catch(e){}},ls);return c}
async function watch(p){await p.evaluate(()=>{window.__rep=0;let was=false;const m=document.getElementById('completionModal');new MutationObserver(()=>{const on=m.classList.contains('active');if(on&&!was)window.__rep++;was=on}).observe(m,{attributes:true,attributeFilter:['class']})})}
async function open(c){const p=await c.newPage();p.errs=[];p.on('pageerror',e=>p.errs.push(e.message));p.on('dialog',d=>{p.errs.push('native dialog');d.dismiss()});await p.goto(base+'/recreation-isla.html');await p.waitForTimeout(250);await watch(p);return p}
const ctx=await mk(390,844,'es',true);let p=await open(ctx);
// ---- scenes & art
const sc=await p.evaluate(()=>({n:SCENES.length,uniq:new Set(SCENES.map(s=>s.id)).size,meta:SCENES.every(s=>META[s.id]&&META[s.id].es&&META[s.id].en&&META[s.id].es.length>20),cats:SCENES.every(s=>CATEGORIES.some(c=>c.id===s.category)),hdr:document.getElementById('galleryCount').textContent}));
ok(sc.n===22&&sc.uniq===22,'22 unique scenes kept');ok(sc.meta,'each scene has a Spanish and an English conversation prompt');ok(sc.cats,'categories valid');ok(sc.hdr==='0/22','gallery counter shows 0/22');
const det=await p.evaluate(()=>SCENES.filter(s=>drawBuiltIn(s).toDataURL()!==drawBuiltIn(s).toDataURL()).map(s=>s.id));
ok(det.length===0,'built-in art identical on every draw (no randomness) '+det.join());
// ---- every scene, every difficulty: conservation, exact reconstruction, same source everywhere, completion once
const all=await p.evaluate(async()=>{const bad=[];let puzzles=0;
 const px=c=>c.getContext('2d').getImageData(0,0,c.width,c.height).data;
 const same=(a,b)=>{if(a.length!==b.length)return false;for(let i=0;i<a.length;i++)if(a[i]!==b[i])return false;return true};
 const scaled=(src,n)=>{const c=document.createElement('canvas');c.width=c.height=n;c.getContext('2d').drawImage(src,0,0,n,n);return px(c)};
 for(const scene of SCENES)for(const d of DIFFS){
  await startPuzzle(scene,{diff:d});puzzles++;const tag=scene.id+'/'+d;
  if(!S||S.P.length!==d){bad.push(tag+' pieces');continue}
  if(document.querySelectorAll('#pieceTray .tray-piece').length!==d||document.querySelectorAll('#puzzleBoard .puzzle-slot').length!==d)bad.push(tag+' dom count');
  if(!same(px(document.getElementById('referenceCanvas')),scaled(S.src,360)))bad.push(tag+' reference differs from source');
  // pieces tile the source exactly
  const rb=document.createElement('canvas');rb.width=rb.height=SRC;const cols=S.cols,sz=SRC/cols;S.P.forEach((p,i)=>rb.getContext('2d').drawImage(p.cv,(i%cols)*sz,Math.floor(i/cols)*sz));
  if(!same(px(rb),px(S.src)))bad.push(tag+' pieces do not rebuild source');
  const gc=document.createElement('canvas');gc.width=gc.height=360;gc.getContext('2d').drawImage(await loadSource(scene),0,0,360,360);if(!same(px(gc),scaled(S.src,360)))bad.push(tag+' gallery source differs');
  const rep0=window.__rep;const order=[...S.order];
  for(const i of order){tapPiece(i);tapSlot(i)}
  if(!S.done||S.hist.length!==d)bad.push(tag+' not done');
  const sb=document.createElement('canvas');sb.width=sb.height=SRC;S.P.forEach((p,i)=>{if(p.slot.firstChild!==p.cv)bad.push(tag+' piece '+i+' not in slot');sb.getContext('2d').drawImage(p.cv,(i%cols)*sz,Math.floor(i/cols)*sz)});
  if(!same(px(sb),px(S.src)))bad.push(tag+' finished board differs from source');
  if(!same(px(document.getElementById('completionCanvas')),scaled(S.src,900)))bad.push(tag+' completion art differs');
  await new Promise(r=>setTimeout(r,0));if(window.__rep!==rep0+1)bad.push(tag+' completion reported '+(window.__rep-rep0));
  if(!isDone(scene.id,d))bad.push(tag+' not remembered');
 }return{bad:bad.slice(0,8),n:bad.length,puzzles,rep:window.__rep}});
ok(all.puzzles===88,'88 puzzles (22 scenes x 4 levels) played to completion');ok(all.n===0,'all puzzles: conservation, exact reconstruction, one image everywhere, completion once '+all.bad.join(' | '));ok(all.rep===88,'88 completions reported, one each');
ok(p.errs.length===0,'no page errors in full sweep '+p.errs.join());
// ---- image assets (non-square image is centre-cropped; broken image falls back)
const im=await p.evaluate(async()=>{const c=document.createElement('canvas');c.width=1200;c.height=800;const x=c.getContext('2d');const g=x.createLinearGradient(0,0,1200,800);g.addColorStop(0,'#f00');g.addColorStop(1,'#00f');x.fillStyle=g;x.fillRect(0,0,1200,800);x.fillStyle='#ff0';x.fillRect(500,300,200,200);
 ART['el-morro']=c.toDataURL('image/png');ART['san-cristobal']='data:image/png;base64,AAAA';clearArtCache();
 await startPuzzle(SCENES[0],{diff:9});const k1=S.src.kind,w=S.src.width;const mid=S.src.getContext('2d').getImageData(450,450,1,1).data;
 await startPuzzle(SCENES[1],{diff:4});const k2=S.src.kind;delete ART['el-morro'];delete ART['san-cristobal'];clearArtCache();return{k1,k2,w,yellow:mid[0]>200&&mid[1]>200&&mid[2]<80}});
ok(im.k1==='image'&&im.w===900&&im.yellow,'image asset used, centre-cropped to a square');ok(im.k2==='built-in','broken image falls back to the built-in art');
// ---- default difficulty and four levels
await p.reload();await p.waitForTimeout(250);p=p;
const dd=await p.evaluate(()=>({d:diff,btns:[...document.querySelectorAll('#diffSel .diff-btn')].map(b=>b.dataset.d).join(),act:document.querySelector('#diffSel .diff-btn.active').dataset.d}));
ok(dd.d===9&&dd.act==='9'&&dd.btns==='4,9,16,25','4, 9, 16, 25 offered; 9 is the default');
// ---- selection, wrong placement, cancel, hint, undo (real taps)
await p.locator('.scene-card[data-id="el-morro"]').click();await p.waitForTimeout(300);
ok(await p.evaluate(()=>document.getElementById('undoBtn').disabled&&document.getElementById('cancelBtn').disabled),'Undo and Cancel disabled at the start');
const idx=await p.evaluate(()=>S.order.slice(0,3));const [a,bb,cc]=idx;
await p.locator(`.tray-piece[data-i="${a}"]`).click();
ok(await p.evaluate(a=>S.sel===a&&document.querySelector(`.tray-piece[data-i="${a}"]`).classList.contains('chosen')&&document.getElementById('puzzleInstructions').textContent.includes('Toca su lugar'),a),'selected piece is highlighted and guided');
const wrong=[0,1,2,3,4,5,6,7,8].find(i=>i!==a);
await p.locator(`.puzzle-slot[data-i="${wrong}"]`).click();
const w1=await p.evaluate(a=>({sel:S.sel,hist:S.hist.length,st:document.getElementById('puzzleStatus').textContent,chosen:document.querySelector(`.tray-piece[data-i="${a}"]`).classList.contains('chosen')}),a);
ok(w1.sel===a&&w1.hist===0&&w1.chosen&&/otro/.test(w1.st)&&/sigue escogida/.test(w1.st),'wrong placement keeps the selection and is friendly: '+w1.st);
for(let k=0;k<3;k++){const j=[0,1,2,3,4,5,6,7,8].filter(i=>i!==a)[k+1];await p.locator(`.puzzle-slot[data-i="${j}"]`).click()}
ok(await p.evaluate(a=>S.sel===a,a),'repeated wrong placements never erase the selection');
await p.locator('#hintBtn').click();
const h1=await p.evaluate(a=>({hint:[...document.querySelectorAll('.puzzle-slot.hint')].map(s=>+s.dataset.i),sel:S.sel,a}),a);
ok(h1.hint.length===1&&h1.hint[0]===a&&h1.sel===a,'hint highlights only the correct slot and keeps the selection');
await p.locator(`.tray-piece[data-i="${bb}"]`).click();
ok(await p.evaluate(bb=>S.sel===bb&&!document.querySelector('.puzzle-slot.hint'),bb),'choosing another piece moves the selection and clears the old hint');
await p.locator('#cancelBtn').click();ok(await p.evaluate(()=>S.sel===null&&document.getElementById('cancelBtn').disabled),'Cancel selection works (deliberate)');
await p.locator('#hintBtn').click();ok(await p.evaluate(()=>/Escoge una pieza/.test(document.getElementById('puzzleStatus').textContent)&&!document.querySelector('.puzzle-slot.hint')),'hint without a selected piece explains what to do');
await p.locator(`.tray-piece[data-i="${a}"]`).click();await p.locator(`.tray-piece[data-i="${a}"]`).click();ok(await p.evaluate(()=>S.sel===null),'tapping the selected piece again cancels');
await p.locator(`.puzzle-slot[data-i="${a}"]`).click();ok(await p.evaluate(()=>/Primero escoge/.test(document.getElementById('puzzleStatus').textContent)&&S.hist.length===0),'tapping a slot with nothing selected only guides');
await p.locator(`.tray-piece[data-i="${a}"]`).click();await p.locator(`.puzzle-slot[data-i="${a}"]`).click();
const pl=await p.evaluate(a=>({hist:S.hist.join(),sel:S.sel,placed:document.querySelector(`.puzzle-slot[data-i="${a}"]`).classList.contains('placed'),just:document.querySelector(`.puzzle-slot[data-i="${a}"]`).classList.contains('just'),st:document.getElementById('puzzleStatus').textContent,cnt:document.getElementById('piecesPlaced').textContent,trayHidden:document.querySelector(`.tray-piece[data-i="${a}"]`).hidden}),a);
ok(pl.hist===String(a)&&pl.sel===null&&pl.placed&&pl.just&&/Muy bien/.test(pl.st)&&pl.cnt==='1'&&pl.trayHidden,'correct placement is clearly identified');
await p.locator(`.tray-piece[data-i="${bb}"]`).click();await p.locator(`.puzzle-slot[data-i="${a}"]`).click();
ok(await p.evaluate(bb=>S.sel===bb&&S.hist.length===1,bb),'tapping an occupied slot never erases the selection or the piece');
await p.locator(`.puzzle-slot[data-i="${bb}"]`).click();
await p.locator('#undoBtn').click();ok(await p.evaluate(({a,bb})=>S.hist.join()===String(a)&&!S.P[bb].placed&&!document.querySelector(`.tray-piece[data-i="${bb}"]`).hidden&&S.P[bb].btn.contains(S.P[bb].cv),{a,bb}),'Undo returns the last piece to the tray');
await p.locator('#undoBtn').click();ok(await p.evaluate(()=>S.hist.length===0&&document.getElementById('undoBtn').disabled&&S.P.every(x=>!x.placed)),'Undo can be repeated back to the start');
// ---- continuity
await p.locator(`.tray-piece[data-i="${a}"]`).click();await p.locator(`.puzzle-slot[data-i="${a}"]`).click();await p.locator(`.tray-piece[data-i="${bb}"]`).click();await p.locator(`.puzzle-slot[data-i="${bb}"]`).click();
const before=await p.evaluate(()=>({o:S.order.join(),h:S.hist.join()}));
await p.reload();await p.waitForTimeout(400);
const after=await p.evaluate(()=>({on:document.getElementById('puzzleScreen').classList.contains('active'),o:S&&S.order.join(),h:S&&S.hist.join(),id:S&&S.scene.id,d:S&&S.diff,n:document.getElementById('piecesPlaced').textContent}));
ok(after.on&&after.o===before.o&&after.h===before.h&&after.id==='el-morro'&&after.d===9&&after.n==='2','unfinished puzzle restored after reload (same tray order and placed pieces)');
// protection
await p.locator('#backBtn').click();ok(await p.evaluate(()=>document.getElementById('confirm').classList.contains('show')&&document.getElementById('puzzleScreen').classList.contains('active')),'leaving an unfinished puzzle asks first');
await p.locator('#cKeep').click();ok(await p.evaluate(()=>!document.getElementById('confirm').classList.contains('show')&&S.hist.length===2),'"keep playing" leaves everything as it was');
await p.keyboard.press('Escape');
await p.locator('#backBtn').click();await p.locator('#cYes').click();
ok(await p.evaluate(()=>document.getElementById('selectScreen').classList.contains('active')&&sessionStorage.getItem('ritnome-isla')===null&&S===null),'confirmed exit goes to the gallery and clears the saved puzzle');
await p.reload();await p.waitForTimeout(250);ok(await p.evaluate(()=>document.getElementById('selectScreen').classList.contains('active')),'after leaving, reload shows the gallery');
await p.locator('.scene-card[data-id="el-morro"]').click();await p.waitForTimeout(250);await p.locator('#backBtn').click();ok(await p.evaluate(()=>document.getElementById('selectScreen').classList.contains('active')&&!document.getElementById('confirm').classList.contains('show')),'back with nothing placed returns without asking');
ok(p.errs.filter(e=>e!=='native dialog').length===0&&!p.errs.includes('native dialog'),'no native dialogs or page errors '+p.errs.join());
// corrupt storage ignored
await p.evaluate(()=>sessionStorage.setItem('ritnome-isla','{"id":"el-morro","diff":9,"order":[0,0,1],"hist":[1]}'));await p.reload();await p.waitForTimeout(250);
ok(await p.evaluate(()=>document.getElementById('selectScreen').classList.contains('active')&&sessionStorage.getItem('ritnome-isla')===null),'corrupt saved puzzle is ignored and cleared');
// ---- completion through the UI: reporting once, celebration actions, achievements
const p2=await open(await mk(390,844,'es',true));
await p2.locator('.diff-btn[data-d="4"]').click();await p2.locator('.scene-card[data-id="chinchorro"]').click();await p2.waitForTimeout(250);
for(let k=0;k<4;k++){const i=await p2.evaluate(()=>S.order.find(x=>!S.P[x].placed));await p2.locator(`.tray-piece[data-i="${i}"]`).click();await p2.locator(`.puzzle-slot[data-i="${i}"]`).click()}
const c1=await p2.evaluate(()=>({rep:window.__rep,on:document.getElementById('completionModal').classList.contains('active'),saved:sessionStorage.getItem('ritnome-isla'),undo:document.getElementById('undoBtn').disabled,talkHidden:document.getElementById('talkText').hidden,btns:[...document.querySelectorAll('#completionModal .modal-actions button')].map(b=>b.textContent).join('|'),flag:!!document.querySelector('#completionModal .flagbar'),emoji:document.querySelector('#completionModal .celeb').textContent,done:JSON.parse(localStorage.getItem('ritnome-isla-done'))}));
ok(c1.rep===1&&c1.on&&c1.saved===null&&c1.undo,'completion: reported once, nothing left to restore, Undo off');
ok(/Próximo/.test(c1.btns)&&/Jugar otra vez/.test(c1.btns)&&/Ver la obra completa/.test(c1.btns)&&/galería/.test(c1.btns),'celebration offers next, play again, view artwork, gallery');
ok(c1.flag&&/🌴🐸🇵🇷/.test(c1.emoji),'Puerto Rican celebration identity kept');
ok(c1.talkHidden&&c1.done['chinchorro-4']===true,'conversation prompt starts hidden; achievement saved');
await p2.locator('#talkBtn').click();ok(await p2.evaluate(()=>!document.getElementById('talkText').hidden&&/chinchorro/i.test(document.getElementById('talkText').textContent)),'optional conversation prompt for the scene appears on request');
await p2.evaluate(()=>{window.__a=1});
await p2.locator('#mView').click();
const v1=await p2.evaluate(()=>({modal:document.getElementById('completionModal').classList.contains('active'),viewer:document.getElementById('viewer').classList.contains('show'),rep:window.__rep,eq:(()=>{const a=document.getElementById('viewCanvas').getContext('2d').getImageData(0,0,900,900).data,b=S.src.getContext('2d').getImageData(0,0,900,900).data;for(let i=0;i<a.length;i++)if(a[i]!==b[i])return false;return true})()}));
ok(!v1.modal&&v1.viewer&&v1.rep===1&&v1.eq,'view completed artwork shows the same image without a second report');
await p2.locator('#vActs button:has-text("Cerrar")').click();
await p2.reload();await p2.waitForTimeout(250);await watch(p2);
ok(await p2.evaluate(()=>window.__rep===0&&document.getElementById('selectScreen').classList.contains('active')&&!document.getElementById('completionModal').classList.contains('active')),'reload after completion: no celebration, no duplicate report');
// gallery progress by difficulty
const g=await p2.evaluate(()=>({cnt:document.getElementById('galleryCount').textContent,badge:!!document.querySelector('.scene-card[data-id="chinchorro"] .completed-badge'),dots:document.querySelector('.scene-card[data-id="chinchorro"] .dots').textContent,view:!!document.querySelector('.scene-wrap .view-art')}));
ok(g.cnt==='0/22','progress counts the selected level only (level 9 shows 0/22)');
await p2.locator('.diff-btn[data-d="4"]').click();
const g4=await p2.evaluate(()=>({cnt:document.getElementById('galleryCount').textContent,badge:!!document.querySelector('.scene-card[data-id="chinchorro"] .completed-badge'),dots:document.querySelector('.scene-card[data-id="chinchorro"] .dots').textContent,text:document.getElementById('progressText').textContent}));
ok(g4.cnt==='1/22'&&g4.badge&&g4.dots==='●○○○'&&/1 de 22/.test(g4.text),'achievement persisted per difficulty after reload: '+g4.cnt+' '+g4.dots);
// view from gallery & play again from viewer
await p2.locator('.scene-wrap:has(.scene-card[data-id="chinchorro"]) .view-art').click();
ok(await p2.evaluate(()=>document.getElementById('viewer').classList.contains('show')&&window.__rep===0),'completed artwork can be reopened from the gallery without reporting');
await p2.locator('#vActs button').first().click();await p2.waitForTimeout(300);
ok(await p2.evaluate(()=>S&&!S.done&&S.scene.id==='chinchorro'&&S.diff===4&&S.hist.length===0&&!document.getElementById('viewer').classList.contains('show')),'a completed scene can be played again (new shuffled puzzle)');
await p2.evaluate(()=>{for(const i of S.order){tapPiece(i);tapSlot(i)}});
ok(await p2.evaluate(()=>window.__rep===1),'second play reports its own completion once');
await p2.locator('#mNext').click();await p2.waitForTimeout(300);
ok(await p2.evaluate(()=>S.scene.id==='piragua'&&S.diff===4&&!S.done&&!document.getElementById('completionModal').classList.contains('active')),'next puzzle starts the following scene at the same level');
await p2.evaluate(()=>{for(const i of S.order){tapPiece(i);tapSlot(i)}});
await p2.locator('#mGallery').click();ok(await p2.evaluate(()=>document.getElementById('selectScreen').classList.contains('active')&&!document.getElementById('completionModal').classList.contains('active')&&window.__rep===2),'return to gallery from celebration');
await p2.evaluate(()=>{const s=S;});
// reference viewer
await p2.locator('.scene-card[data-id="el-morro"]').click();await p2.waitForTimeout(250);await p2.locator('#refBtn').click();
ok(await p2.evaluate(()=>document.getElementById('viewer').classList.contains('show')&&document.getElementById('vActs').children.length===1),'reference image opens large with a close button');
await p2.locator('#vActs button').click();ok(await p2.evaluate(()=>!document.getElementById('viewer').classList.contains('show')&&S.hist.length===0),'closing the reference changes nothing');
// ---- audio
const au=await p2.evaluate(()=>{const s0=sound;const had=AC;tapPiece(S.order[0]);tapSlot(S.order[0]);return{off:s0===false,none:had===null&&AC===null}});
ok(au.off&&au.none,'audio is off by default and no audio context is created while off');
await p2.locator('#sndBtn').click();ok(await p2.evaluate(()=>sound===true&&document.getElementById('sndBtn').getAttribute('aria-pressed')==='true'),'sound toggle turns audio on');
await p2.locator('#sndBtn').click();ok(await p2.evaluate(()=>sound===false),'sound toggle turns audio off');
// ---- language
const pe=await open(await mk(390,844,'en',true));
ok(await pe.evaluate(()=>document.documentElement.lang==='en'&&/Boricua Gallery/.test(document.querySelector('.gallery-header h2').textContent)&&/Very easy/.test(document.querySelector('#diffSel .diff-btn').textContent)),'site-wide English preference followed');
await pe.locator('.scene-card[data-id="balcon-cafe"]').click();await pe.waitForTimeout(250);
ok(await pe.evaluate(()=>/Balcony with Coffee/.test(document.getElementById('puzzleSceneName').textContent)&&/Hint/.test(document.getElementById('hintBtn').textContent)&&/Tap a piece/.test(document.getElementById('puzzleInstructions').textContent)),'puzzle screen in English');
await pe.locator('#langToggle').click();
ok(await pe.evaluate(()=>localStorage.getItem('ritnome-bpm-lang')==='es'&&/Pista/.test(document.getElementById('hintBtn').textContent)&&S&&S.P.length===9&&/Balcón/.test(document.getElementById('puzzleSceneName').textContent)),'toggle switches language and saves it without disturbing the puzzle');
// ---- layouts
async function lay(w,h,d,label,touch){const c=await mk(w,h,'es',touch);const q=await open(c);await q.locator('.diff-btn[data-d="'+d+'"]').click();await q.locator('.scene-card').nth(4).click();await q.waitForTimeout(350);
 const r=await q.evaluate(()=>{const R=s=>document.querySelector(s).getBoundingClientRect();const bd=R('#puzzleBoard'),tr=R('#pieceTray'),sl=R('.puzzle-slot'),tp=document.querySelector('.tray-piece').getBoundingClientRect();
  return{ov:document.documentElement.scrollWidth-innerWidth,bw:Math.round(bd.width),bh:Math.round(bd.height),bBottom:Math.round(bd.bottom),trTop:Math.round(tr.top),slot:Math.round(Math.min(sl.width,sl.height)),tp:Math.round(Math.min(tp.width,tp.height)),btn:Math.round(document.getElementById('hintBtn').getBoundingClientRect().height),ih:innerHeight,sh:document.documentElement.scrollHeight,ref:Math.round(R('#refBtn').width)}});
 await q.screenshot({path:OUT+'/isla-'+label+'-'+d+'.png'});await c.close();return r}
for(const [w,h,label,touch] of [[390,844,'phone',1],[360,640,'small',1],[844,390,'land',1],[820,1180,'tablet',1],[1280,800,'desktop',0]])for(const d of [4,9,25]){
 const r=await lay(w,h,d,label,touch);const t=label+' '+d;
 ok(r.ov<=0,t+': no sideways scrolling');ok(r.bw>=200&&Math.abs(r.bw-r.bh)<=1,t+': square board of usable size ('+r.bw+')');
 ok(r.slot>=44,t+': board squares are touch size ('+r.slot+')');ok(r.tp>=56,t+': tray pieces are touch size ('+r.tp+')');ok(r.btn>=48,t+': buttons at least 48 px');
 if(label==='phone'||label==='small'){ok(r.bBottom<=r.ih,t+': whole board visible without scrolling');if(d<=9)ok(r.trTop<r.ih-60,t+': remaining pieces visible without scrolling')}
 if(label==='desktop'||label==='tablet')ok(r.bw>=(label==='desktop'?560:600),t+': uses the available space ('+r.bw+')');
 if(label==='land'||label==='desktop')ok(r.bBottom<=r.ih,t+': board fits the screen height');
}
const pl2=await mk(390,844,'es',true);const q2=await open(pl2);
ok(q2.errs.length===0,'no page errors on load');
await b.close();srv.close();console.log(`La Isla suite: PASS ${pass} / FAIL ${fail}`);process.exit(fail?1:0)});
