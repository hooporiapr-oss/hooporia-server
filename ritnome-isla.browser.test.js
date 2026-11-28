// La Isla (recreation-isla.html) tests: scenes and deterministic art, every scene at every difficulty (piece conservation and exact image
// reconstruction), image-asset support, selection, hints, undo, continuity, gallery progress, completion reporting once, language, audio, layouts.
const express=require('express'),http=require('http'),{chromium}=require('playwright');
const BPM=process.env.RITNOME_BPM_DIR,OUT=process.env.RITNOME_OUT||require('os').tmpdir();if(!BPM){console.log('skip: RITNOME_BPM_DIR not set');process.exit(0)}
const app=express();app.use(express.static(BPM));const srv=http.createServer(app);
let pass=0,fail=0;const ok=(c,m)=>{if(c)pass++;else{fail++;console.log('FAIL',m)}};
srv.listen(0,'127.0.0.1',async()=>{const base='http://127.0.0.1:'+srv.address().port;const b=await chromium.launch();
async function mk(w,h,ls,touch){const c=await b.newContext({viewport:{width:w,height:h},hasTouch:!!touch});await c.route(/fonts\./,r=>r.abort());if(ls)await c.addInitScript(l=>{try{if(!localStorage.getItem('__seeded')){localStorage.setItem('ritnome-bpm-lang',l);localStorage.setItem('__seeded','1')}}catch(e){}},ls);return c}
async function go(p,id){await p.locator('.scene-card[data-id="'+id+'"]').click();await p.locator('#gvPlay').click();await p.waitForTimeout(350)}
async function watch(p){await p.evaluate(()=>{window.__rep=0;let was=false;const m=document.getElementById('completionModal');new MutationObserver(()=>{const on=m.classList.contains('active');if(on&&!was)window.__rep++;was=on}).observe(m,{attributes:true,attributeFilter:['class']})})}
async function open(c){const p=await c.newPage();p.errs=[];p.on('pageerror',e=>p.errs.push(e.message));p.on('dialog',d=>{p.errs.push('native dialog');d.dismiss()});await p.goto(base+'/recreation-isla.html');await p.waitForTimeout(250);await watch(p);return p}
const ctx=await mk(390,844,'es',true);let p=await open(ctx);
// ---- scenes & art
const sc=await p.evaluate(()=>({n:SCENES.length,uniq:new Set(SCENES.map(s=>s.id)).size,meta:SCENES.every(s=>{const a=artworkOf(s.id);return a&&a.prompt.es.length>20&&a.prompt.en.length>20}),cats:SCENES.every(s=>CATEGORIES.some(c=>c.id===s.category)),hdr:document.getElementById('galleryCount').textContent}));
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
  if(S.src.kind!=='image')bad.push(tag+' not the real artwork');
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
 window.__o={a:ART['el-morro'],b:ART['san-cristobal']};ART['el-morro']=c.toDataURL('image/png');ART['san-cristobal']='data:image/png;base64,AAAA';clearArtCache();
 await startPuzzle(SCENES[0],{diff:9});const k1=S.src.kind,w=S.src.width;const mid=S.src.getContext('2d').getImageData(450,450,1,1).data;
 await startPuzzle(SCENES[1],{diff:4});const k2=S.src.kind;ART['el-morro']=window.__o.a;ART['san-cristobal']=window.__o.b;clearArtCache();return{k1,k2,w,yellow:mid[0]>200&&mid[1]>200&&mid[2]<80}});
ok(im.k1==='image'&&im.w===900&&im.yellow,'image asset used, centre-cropped to a square');ok(im.k2==='built-in','broken image falls back to the built-in art');
// ---- default difficulty and four levels
await p.reload();await p.waitForTimeout(250);p=p;
const dd=await p.evaluate(()=>({d:diff,btns:[...document.querySelectorAll('#diffSel .diff-btn')].map(b=>b.dataset.d).join(),act:document.querySelector('#diffSel .diff-btn.active').dataset.d}));
ok(dd.d===9&&dd.act==='9'&&dd.btns==='4,9,16,25','4, 9, 16, 25 offered; 9 is the default');
// ---- selection, wrong placement, cancel, hint, undo (real taps)
await go(p,'el-morro');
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
await go(p,'el-morro');await p.locator('#backBtn').click();ok(await p.evaluate(()=>document.getElementById('selectScreen').classList.contains('active')&&!document.getElementById('confirm').classList.contains('show')),'back with nothing placed returns without asking');
ok(p.errs.filter(e=>e!=='native dialog').length===0&&!p.errs.includes('native dialog'),'no native dialogs or page errors '+p.errs.join());
// corrupt storage ignored
await p.evaluate(()=>sessionStorage.setItem('ritnome-isla','{"id":"el-morro","diff":9,"order":[0,0,1],"hist":[1]}'));await p.reload();await p.waitForTimeout(250);
ok(await p.evaluate(()=>document.getElementById('selectScreen').classList.contains('active')&&sessionStorage.getItem('ritnome-isla')===null),'corrupt saved puzzle is ignored and cleared');
// ---- completion through the UI: reporting once, celebration actions, achievements
const p2=await open(await mk(390,844,'es',true));
await p2.locator('.diff-btn[data-d="4"]').click();await go(p2,'chinchorro');
for(let k=0;k<4;k++){const i=await p2.evaluate(()=>S.order.find(x=>!S.P[x].placed));await p2.locator(`.tray-piece[data-i="${i}"]`).click();await p2.locator(`.puzzle-slot[data-i="${i}"]`).click()}
const c1=await p2.evaluate(()=>({rep:window.__rep,on:document.getElementById('completionModal').classList.contains('active'),saved:sessionStorage.getItem('ritnome-isla'),undo:document.getElementById('undoBtn').disabled,talkHidden:document.getElementById('talkText').hidden,btns:[...document.querySelectorAll('#completionModal .modal-actions button')].map(b=>b.textContent).join('|'),flag:!!document.querySelector('#completionModal .flagbar'),emoji:document.querySelector('#completionModal .celeb').textContent,done:JSON.parse(localStorage.getItem('ritnome-isla-done'))}));
ok(c1.rep===1&&c1.on&&c1.saved===null&&c1.undo,'completion: reported once, nothing left to restore, Undo off');
ok(/Próximo/.test(c1.btns)&&/Jugar otra vez/.test(c1.btns)&&/Ver la obra completa/.test(c1.btns)&&/galería/.test(c1.btns),'celebration offers next, play again, view artwork, gallery');
ok(c1.flag&&/🌴🐸🇵🇷/.test(c1.emoji),'Puerto Rican celebration identity kept');
ok(c1.talkHidden&&c1.done['chinchorro-4']===true,'conversation prompt starts hidden; achievement saved');
await p2.locator('#talkBtn').click();ok(await p2.evaluate(()=>!document.getElementById('talkText').hidden&&/chinchorro/i.test(document.getElementById('talkText').textContent)),'optional conversation prompt for the scene appears on request');
await p2.evaluate(()=>{window.__a=1});
await p2.locator('#mView').click();
const v1=await p2.evaluate(()=>({modal:document.getElementById('completionModal').classList.contains('active'),viewer:document.getElementById('gview').classList.contains('show'),rep:window.__rep,eq:(()=>{const a=document.getElementById('gvCanvas').getContext('2d').getImageData(0,0,900,900).data,b=S.src.getContext('2d').getImageData(0,0,900,900).data;for(let i=0;i<a.length;i++)if(a[i]!==b[i])return false;return true})()}));
ok(!v1.modal&&v1.viewer&&v1.rep===1&&v1.eq,'view completed artwork shows the same image without a second report');
await p2.locator('#gvClose').click();
await p2.reload();await p2.waitForTimeout(250);await watch(p2);
ok(await p2.evaluate(()=>window.__rep===0&&document.getElementById('selectScreen').classList.contains('active')&&!document.getElementById('completionModal').classList.contains('active')),'reload after completion: no celebration, no duplicate report');
// gallery progress by difficulty
const g=await p2.evaluate(()=>({cnt:document.getElementById('galleryCount').textContent,badge:!!document.querySelector('.scene-card[data-id="chinchorro"] .completed-badge'),dots:document.querySelector('.scene-card[data-id="chinchorro"] .dots').textContent,view:!!document.querySelector('.scene-wrap .view-art')}));
ok(g.cnt==='0/22','progress counts the selected level only (level 9 shows 0/22)');
await p2.locator('.diff-btn[data-d="4"]').click();
const g4=await p2.evaluate(()=>({cnt:document.getElementById('galleryCount').textContent,badge:!!document.querySelector('.scene-card[data-id="chinchorro"] .completed-badge'),dots:document.querySelector('.scene-card[data-id="chinchorro"] .dots').textContent,text:document.getElementById('progressText').textContent}));
ok(g4.cnt==='1/22'&&g4.badge&&g4.dots==='●○○○'&&/1 de 22/.test(g4.text),'achievement persisted per difficulty after reload: '+g4.cnt+' '+g4.dots);
// view from gallery & play again from viewer
await p2.locator('.scene-card[data-id="chinchorro"]').click();
ok(await p2.evaluate(()=>document.getElementById('gview').classList.contains('show')&&!document.getElementById('gvDone').hidden&&window.__rep===0),'completed artwork can be reopened from the gallery without reporting');
await p2.locator('#gvPlay').click();await p2.waitForTimeout(300);
ok(await p2.evaluate(()=>S&&!S.done&&S.scene.id==='chinchorro'&&S.diff===4&&S.hist.length===0&&!document.getElementById('viewer').classList.contains('show')),'a completed scene can be played again (new shuffled puzzle)');
await p2.evaluate(()=>{for(const i of S.order){tapPiece(i);tapSlot(i)}});
ok(await p2.evaluate(()=>window.__rep===1),'second play reports its own completion once');
await p2.locator('#mNext').click();await p2.waitForTimeout(300);
ok(await p2.evaluate(()=>S.scene.id==='piragua'&&S.diff===4&&!S.done&&!document.getElementById('completionModal').classList.contains('active')),'next puzzle starts the following scene at the same level');
await p2.evaluate(()=>{for(const i of S.order){tapPiece(i);tapSlot(i)}});
await p2.locator('#mGallery').click();ok(await p2.evaluate(()=>document.getElementById('selectScreen').classList.contains('active')&&!document.getElementById('completionModal').classList.contains('active')&&window.__rep===2),'return to gallery from celebration');
await p2.evaluate(()=>{const s=S;});
// reference viewer
await go(p2,'el-morro');await p2.locator('#refBtn').click();
ok(await p2.evaluate(()=>document.getElementById('viewer').classList.contains('show')&&document.getElementById('vActs').children.length===1),'reference image opens large with a close button');
await p2.locator('#vActs button').click();ok(await p2.evaluate(()=>!document.getElementById('viewer').classList.contains('show')&&S.hist.length===0),'closing the reference changes nothing');
// ---- audio
const au=await p2.evaluate(()=>{const s0=sound;const had=AC;tapPiece(S.order[0]);tapSlot(S.order[0]);return{off:s0===false,none:had===null&&AC===null}});
ok(au.off&&au.none,'audio is off by default and no audio context is created while off');
await p2.locator('#sndBtn').click();ok(await p2.evaluate(()=>sound===true&&document.getElementById('sndBtn').getAttribute('aria-pressed')==='true'),'sound toggle turns audio on');
await p2.locator('#sndBtn').click();ok(await p2.evaluate(()=>sound===false),'sound toggle turns audio off');
// ---- language
const pe=await open(await mk(390,844,'en',true));
ok(await pe.evaluate(()=>document.documentElement.lang==='en'&&/Boricua Art Gallery/.test(document.querySelector('.gallery-header h2').textContent)&&/Very easy/.test(document.querySelector('#diffSel .diff-btn').getAttribute('aria-label'))),'site-wide English preference followed');
await go(pe,'balcon-cafe');
ok(await pe.evaluate(()=>/Balcony with Coffee/.test(document.getElementById('puzzleSceneName').textContent)&&/Hint/.test(document.getElementById('hintBtn').textContent)&&/Tap a piece/.test(document.getElementById('puzzleInstructions').textContent)),'puzzle screen in English');
await pe.locator('#langToggle').click();
ok(await pe.evaluate(()=>localStorage.getItem('ritnome-bpm-lang')==='es'&&/Pista/.test(document.getElementById('hintBtn').textContent)&&S&&S.P.length===9&&/Balcón/.test(document.getElementById('puzzleSceneName').textContent)),'toggle switches language and saves it without disturbing the puzzle');

// ---- gallery: real artwork, descriptions, full-screen viewer, merchandise-ready structure
const pg=await open(await mk(390,844,'es',true));
const art=await pg.evaluate(async()=>{const bad=[];for(const s of SCENES){const c=await loadSource(s);if(c.kind!=='image'||c.width!==900)bad.push(s.id);const a=artworkOf(s.id);if(!a||a.description.es.length<60||a.description.en.length<60||!a.location.es||!a.location.en)bad.push(s.id+' text')}return{bad,prov:ART_PROVISIONAL.slice().sort().join(),merch:MERCH.enabled,pm:ARTWORKS.filter(a=>a.merch.status!=='not-available').length}});
ok(art.bad.length===0,'all 22 scenes use their real WebP artwork and have bilingual descriptions '+art.bad.join());
ok(art.prov==='balcon-cafe,chinchorro,lechonera,piragua,plaza-mercado','five provisional artworks are tracked');
ok(art.merch===false&&art.pm===0,'merchandise is architected but disabled (no print masters, no purchases)');
await pg.locator('.scene-card[data-id="el-morro"]').click();
const gv=await pg.evaluate(()=>{const g=document.getElementById('gview');return{show:g.classList.contains('show'),title:document.getElementById('gvTitle').textContent,loc:document.getElementById('gvLoc').textContent,cat:document.getElementById('gvCat').textContent,desc:document.getElementById('gvDesc').textContent.length,done:document.getElementById('gvDone').hidden,chips:[...document.querySelectorAll('#gvDiff .diff-btn')].map(b=>b.dataset.d).join(),act:document.querySelector('#gvDiff .diff-btn.active').dataset.d,merchHidden:document.getElementById('gvMerch').hidden&&document.getElementById('gvMerch').textContent==='',txt:/comprar|buy|precio|price|cart|carrito|checkout|\$\s?\d/i.test(g.innerText),puz:document.getElementById('puzzleScreen').classList.contains('active')}});
ok(gv.show&&gv.title==='El Morro'&&gv.loc==='San Juan'&&gv.cat==='Monumentos'&&gv.desc>60&&gv.done&&gv.chips==='4,9,16,25'&&gv.act==='9'&&!gv.puz,'tapping a gallery card opens the full-screen artwork with description, level chips and no puzzle yet');
ok(gv.merchHidden&&!gv.txt,'merchandise slot is empty and the gallery shows no price, cart or buy wording');
await pg.locator('#gvNext').click();ok(await pg.evaluate(()=>gvScene.id==='san-cristobal'&&document.getElementById('gvTitle').textContent==='San Cristóbal'),'next artwork');
await pg.locator('#gvPrev').click();await pg.locator('#gvPrev').click();ok(await pg.evaluate(()=>gvScene.id==='lechonera'),'previous artwork wraps around the gallery');
await pg.keyboard.press('ArrowRight');ok(await pg.evaluate(()=>gvScene.id==='el-morro'),'arrow keys browse the gallery');
await pg.locator('#gvImm').click();ok(await pg.evaluate(()=>{const g=document.getElementById('gview'),c=document.getElementById('gvCanvas').getBoundingClientRect();return g.classList.contains('imm')&&getComputedStyle(document.querySelector('.gv-info')).display==='none'&&c.width>=380&&Math.abs(c.width-c.height)<=1}),'"artwork only" mode fills the screen with just the picture');
await pg.locator('#gvImmOff').click();ok(await pg.evaluate(()=>!document.getElementById('gview').classList.contains('imm')),'artwork-only mode can be left');
await pg.locator('#gvDiff .diff-btn[data-d="16"]').click();ok(await pg.evaluate(()=>diff===16&&document.querySelector('#diffSel .diff-btn.active').dataset.d==='16'),'level chosen in the viewer carries to the gallery');
await pg.keyboard.press('Escape');ok(await pg.evaluate(()=>!document.getElementById('gview').classList.contains('show')&&document.getElementById('selectScreen').classList.contains('active')),'Escape closes the viewer back to the gallery');
await pg.locator('.cat-tab').nth(3).click();ok(await pg.evaluate(()=>document.querySelectorAll('.scene-card').length===5&&/Playas/.test(document.getElementById('catDesc').textContent)),'cultural category filter (Naturaleza) shows its 5 artworks and a caption');
await pg.locator('.scene-card').first().click();await pg.locator('#gvNext').click();await pg.locator('#gvNext').click();await pg.locator('#gvNext').click();await pg.locator('#gvNext').click();await pg.locator('#gvNext').click();ok(await pg.evaluate(()=>gvScene.category==='nature'),'browsing stays inside the chosen category');
await pg.locator('#gvPlay').click();await pg.waitForTimeout(350);ok(await pg.evaluate(()=>S&&S.diff===16&&S.P.length===16&&S.src.kind==='image'&&!document.getElementById('gview').classList.contains('show')),'Armar este rompecabezas starts the chosen level with the real artwork');
await pg.evaluate(()=>{for(const i of S.order){tapPiece(i);tapSlot(i)}});await pg.waitForTimeout(100);
await pg.locator('#mView').click();ok(await pg.evaluate(()=>document.getElementById('gview').classList.contains('show')&&!document.getElementById('gvGal').hidden&&document.getElementById('gvPrev').hidden&&window.__rep===1),'completed artwork opens in the full-screen viewer after the puzzle, without a second report');
await pg.locator('#gvGal').click();ok(await pg.evaluate(()=>document.getElementById('selectScreen').classList.contains('active')&&!document.getElementById('gview').classList.contains('show')),'viewer returns to the gallery');
await pg.locator('#langToggle').click();await pg.locator('.scene-card').first().click();ok(await pg.evaluate(()=>/Beaches|beach/i.test(document.getElementById('gvDesc').textContent)||/the/.test(document.getElementById('gvDesc').textContent)),'English description in the viewer');

// ---- artwork records and merchandise architecture
const rec=await pg.evaluate(()=>{const ids=ARTWORKS.map(a=>a.collectionId),prods=ARTWORKS.map(a=>a.productId);const bad=[];
 ARTWORKS.forEach((a,i)=>{if(!/^ISLA-\d{3}$/.test(a.collectionId))bad.push(a.sceneId+' collectionId');if(!/^PRD-ISLA-\d{3}$/.test(a.productId)||a.productId.slice(4)!==a.collectionId)bad.push(a.sceneId+' productId');
  if(!a.title.es||!a.title.en||a.description.es.length<60||a.description.en.length<60||!a.location.es||!a.location.en)bad.push(a.sceneId+' text');
  if(!CATEGORIES.some(c=>c.id===a.category))bad.push(a.sceneId+' category');if(a.image!=='isla/'+a.sceneId+'.webp')bad.push(a.sceneId+' image');
  if(a.merch.status!=='not-available'||Object.keys(a.merch).join()!=='status')bad.push(a.sceneId+' merch');if(!['final','provisional'].includes(a.imageStatus))bad.push(a.sceneId+' imageStatus');
  if(ART[a.sceneId]!==a.image)bad.push(a.sceneId+' ART');});
 return{n:ARTWORKS.length,uid:new Set(ids).size,uprod:new Set(prods).size,first:ids[0],last:ids[21],prov:ARTWORKS.filter(a=>a.imageStatus==='provisional').map(a=>a.sceneId).sort().join(),bad,exp:[...document.querySelectorAll('#gview button')].map(b=>b.id)}});
ok(rec.n===22&&rec.uid===22&&rec.uprod===22&&rec.first==='ISLA-001'&&rec.last==='ISLA-022','22 artwork records with unique permanent collection and product IDs');
ok(rec.bad.length===0,'every record has bilingual title and description, category, location, image path, product ID, merchandise status '+rec.bad.join());
ok(rec.prov==='balcon-cafe,chinchorro,lechonera,piragua,plaza-mercado','provisional images flagged in the records (to be replaced by full-resolution originals)');
const src=require('fs').readFileSync(BPM+'/recreation-isla.html','utf8');
ok(!/stripe|checkout\.|price_|cart|carrito|add to bag|comprar ahora|buy now/i.test(src.replace(/\/\/[^\n]*/g,'')),'no purchasing code, prices or Stripe references anywhere in the page');
const ms=src.indexOf('function renderMerch'),me=src.indexOf('return false}',ms)+12;
ok(!/INSTITUCIONAL|completionModal|doneMap|sessionStorage|localStorage/.test(src.slice(ms,me+1)),'merchandise code is independent of institutional reporting, progress and storage');
ok(/window\.INSTITUCIONAL=\{done:\{id:'completionModal'/.test(src)&&!/MERCH|ARTWORKS|COLLECTION/.test(src.slice(src.indexOf('window.INSTITUCIONAL'))),'institutional hook untouched and unaware of merchandise');
await pg.evaluate(()=>{closeGallery();MERCH.showComingSoon=true});await pg.locator('.scene-card').first().click();
ok(await pg.evaluate(()=>{const m=document.getElementById('gvMerch');return !m.hidden&&/Collect|Coleccionar/.test(m.textContent)&&m.dataset.collection===artworkOf(gvScene.id).collectionId&&m.dataset.product===artworkOf(gvScene.id).productId&&m.dataset.editions==='physical-puzzle art-print postcard'&&!m.querySelector('button,a')}),'optional "coming soon" label can be switched on, with no button or link, and carries the record IDs');
await pg.evaluate(()=>{MERCH.showComingSoon=false;closeGallery()});

// ---- independence: the collection data stands alone; the gallery works with no institutional script at all
const vm=require('vm');const csrc=require('fs').readFileSync(BPM+'/isla/collection.js','utf8');const sandbox={window:{}};vm.createContext(sandbox);vm.runInContext(csrc,sandbox);const col=sandbox.window.ISLA_COLLECTION;
ok(col&&col.artworks.length===22&&col.categories.length===4,'collection.js loads on its own in plain JavaScript (no browser, no game) with 22 records and 4 categories');
ok(!/institucional|INSTITUCIONAL|completion|stripe|price|\$/i.test(csrc.replace(/\/\/[^\n]*/g,'')),'collection.js contains no institutional, reporting, price or Stripe content');
ok(col.artworks.every(a=>Object.keys(a).sort().join()==='category,collectionId,description,image,imageStatus,location,merch,productId,prompt,sceneId,title'),'every record has exactly the agreed fields');
ok(require('fs').existsSync(BPM+'/isla/'+'el-morro.webp')&&col.artworks.every(a=>require('fs').existsSync(BPM+'/'+a.image)),'every record points at an existing image file');
{const c=await mk(390,844,'es',true);await c.route(/institucional\.js/,r=>r.abort());const q=await open(c);
 await q.locator('.scene-card[data-id="faro-arecibo"]').click();await q.locator('#gvPlay').click();await q.waitForTimeout(400);
 await q.evaluate(()=>{for(const i of S.order){tapPiece(i);tapSlot(i)}});
 ok(await q.evaluate(()=>S.done&&document.getElementById('completionModal').classList.contains('active')&&typeof window.INSTITUCIONAL==='object'),'with no institutional script loaded, the gallery and puzzles still work completely (public use, no subscription)');
 ok(q.errs.length===0,'no errors without the institutional script '+q.errs.join());await c.close()}

// ---- merchandise editions: separate file, several per artwork, each with its own permanent IDs and status
const esrc=require('fs').readFileSync(BPM+'/isla/editions.js','utf8');const esb={window:{}};vm.createContext(esb);vm.runInContext(esrc,esb);const EDS=esb.window.ISLA_EDITIONS;
const byArt={};EDS.editions.forEach(e=>{(byArt[e.collectionId]=byArt[e.collectionId]||[]).push(e)});
ok(EDS.enabled===false&&EDS.editions.length===66&&col.artworks.every(a=>(byArt[a.collectionId]||[]).length===3),'editions.js: merchandise off, 3 editions (physical puzzle, art print, postcard) for each of the 22 artworks');
ok(new Set(EDS.editions.map(e=>e.editionId)).size===66&&new Set(EDS.editions.map(e=>e.productId)).size===66&&EDS.editions.every(e=>/^ISLA-\d{3}-(PUZ|PRT|PCD)$/.test(e.editionId)&&/^PRD-ISLA-\d{3}-(PUZ|PRT|PCD)$/.test(e.productId)&&e.productId==='PRD-'+e.editionId),'every edition has its own unique permanent edition ID and product ID');
ok(EDS.editions.every(e=>e.status==='not-available'&&e.printMaster===null&&EDS.editionTypes[e.type]&&EDS.editionTypes[e.type].es&&EDS.editionTypes[e.type].en),'every edition is not available, has no print master, and uses a bilingual edition type');
ok(!/institucional|INSTITUCIONAL|completion|stripe|price|\$|cart/i.test(esrc.replace(/\/\/[^\n]*/g,'')),'editions.js has no institutional, reporting, price, cart or Stripe content');
ok(!/ISLA_EDITIONS|editions/.test(csrc.replace(/\/\/[^\n]*/g,'')),'artwork records do not contain edition data, so editions can grow without touching them');
{const c=await mk(390,844,'es',true);
 // add a second print size, a new edition type and one brand-new artwork, changing only data files
 const extraCol=csrc.replace(/\n\]\};\s*$/,`,\n{"collectionId":"ISLA-023","sceneId":"prueba-nueva","title":{"es":"Obra de Prueba","en":"Test Artwork"},"description":{"es":"Una obra nueva añadida solo con su registro y su imagen, para comprobar que aparece en todas partes.","en":"A new artwork added with only its record and image, to check it appears everywhere."},"prompt":{"es":"¿Qué te gustaría ver en una obra nueva de la galería?","en":"What would you like to see in a new gallery artwork?"},"category":"nature","location":{"es":"Lugar de prueba","en":"Test place"},"image":"isla/prueba-nueva.webp","imageStatus":"final","productId":"PRD-ISLA-023","merch":{"status":"not-available"}}\n]};\n`);
 const extraEd=esrc.replace(/\n\]\};\s*$/,`,\n{"editionId":"ISLA-001-PRT-L","collectionId":"ISLA-001","type":"art-print","productId":"PRD-ISLA-001-PRT-L","status":"coming-soon","printMaster":null}\n]};\n`);
 await c.route(/isla\/collection\.js/,r=>r.fulfill({contentType:'application/javascript',body:extraCol}));await c.route(/isla\/editions\.js/,r=>r.fulfill({contentType:'application/javascript',body:extraEd}));
 const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAQAAAAECAIAAAAmkwkpAAAAEUlEQVR4nGP8z8Dwn4GBgQEAEAMBAcuGB/sAAAAASUVORK5CYII=','base64');
 await c.route(/isla\/prueba-nueva\.webp/,r=>r.fulfill({contentType:'image/png',body:png}));
 const q=await open(c);
 const n1=await q.evaluate(()=>({cards:document.querySelectorAll('.scene-card').length,cnt:document.getElementById('galleryCount').textContent,scenes:SCENES.length}));
 ok(n1.cards===23&&n1.scenes===23&&n1.cnt==='0/23','a new record + image appears in the gallery automatically (23 artworks, no code change)');
 await q.locator('.cat-tab').nth(3).click();ok(await q.evaluate(()=>document.querySelectorAll('.scene-card').length===6&&!!document.querySelector('.scene-card[data-id="prueba-nueva"]')),'it appears under its category');
 await q.locator('.scene-card[data-id="prueba-nueva"]').click();
 ok(await q.evaluate(()=>document.getElementById('gvTitle').textContent==='Obra de Prueba'&&document.getElementById('gvLoc').textContent==='Lugar de prueba'&&document.getElementById('gvMerch').dataset.collection==='ISLA-023'&&document.getElementById('gvMerch').dataset.editions===''),'the viewer shows its bilingual text and an empty merchandise slot (no editions yet)');
 const nv=await q.evaluate(async()=>{const bad=[];const sc=SCENES.find(s=>s.id==='prueba-nueva');for(const d of DIFFS){await startPuzzle(sc,{diff:d});if(S.P.length!==d||S.src.kind!=='image')bad.push(d+' build');for(const i of S.order){tapPiece(i);tapSlot(i)}await new Promise(r=>setTimeout(r,0));if(!S.done)bad.push(d+' not done')}return{bad,rep:window.__rep}});
 ok(nv.bad.length===0&&nv.rep===4,'the new artwork plays at all four levels and reports each completion once '+nv.bad.join());
 await q.evaluate(()=>{toGallery()});await q.locator('.cat-tab').first().click();await q.locator('.scene-card[data-id="el-morro"]').click();
 ok(await q.evaluate(()=>document.getElementById('gvMerch').dataset.editions==='physical-puzzle art-print postcard art-print'),'adding an edition record (a second print size) shows up with no change to the artwork record or the engine');
 ok(q.errs.length===0,'no errors with the added artwork and edition '+q.errs.join());await c.close()}
{const c=await mk(390,844,'es',true);await c.route(/isla\/editions\.js/,r=>r.abort());const q=await open(c);
 await q.locator('.scene-card[data-id="mundillo"]').click();await q.locator('#gvPlay').click();await q.waitForTimeout(400);await q.evaluate(()=>{for(const i of S.order){tapPiece(i);tapSlot(i)}});
 ok(await q.evaluate(()=>S.done&&document.getElementById('completionModal').classList.contains('active')),'gallery and puzzles do not depend on the editions file');await c.close()}
ok(pg.errs.length===0,'no page errors in the gallery tests '+pg.errs.join());
for(const [w,h,label,touch] of [[390,844,'phone',1],[360,640,'small',1],[844,390,'land',1],[820,1180,'tablet',1],[1280,800,'desktop',0]]){
 const c=await mk(w,h,'es',touch);const q=await open(c);await q.locator('.scene-card[data-id="vejigantes"]').click();await q.waitForTimeout(500);
 const r=await q.evaluate(()=>{const R=s=>document.querySelector(s).getBoundingClientRect(),cv=R('#gvCanvas'),pl=R('#gvPlay');return{ov:document.documentElement.scrollWidth-innerWidth,gov:document.getElementById('gview').scrollWidth-innerWidth,cw:Math.round(cv.width),ch:Math.round(cv.height),playB:Math.round(pl.bottom),ih:innerHeight,x:R('#gvClose').width,nav:R('#gvNext').height}});
 await q.screenshot({path:OUT+'/isla-viewer-'+label+'.png'});
 ok(r.gov<=0&&r.ov<=0,'viewer '+label+': no sideways scrolling');ok(r.cw>=280&&Math.abs(r.cw-r.ch)<=1,'viewer '+label+': artwork large and square ('+r.cw+')');ok(r.x>=48&&r.nav>=48,'viewer '+label+': close and arrows are touch size');
 if(label==='phone'||label==='tablet'||label==='desktop')ok(r.playB<=r.ih,'viewer '+label+': the puzzle button is visible without scrolling');
 if(label==='land'||label==='desktop')ok(r.ch<=r.ih,'viewer '+label+': artwork fits the screen height');
 await c.close()}
// ---- layouts
async function lay(w,h,d,label,touch){const c=await mk(w,h,'es',touch);const q=await open(c);await q.locator('.diff-btn[data-d="'+d+'"]').click();await go(q,'cabo-rojo');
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
