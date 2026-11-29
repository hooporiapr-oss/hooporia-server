// La Isla public gallery (isla.html): 22 artworks, 4 collections, full-screen viewer, bilingual, deep links, no prices, merchandise slot invisible. Env: RITNOME_BPM_DIR.
const {chromium}=require('playwright');const express=require('express');let pass=0,fail=0;const ok=(c,n)=>{c?pass++:fail++;console.log((c?'✔ ':'✘ FAIL ')+n)};
(async()=>{const app=express();app.use(express.static(process.env.RITNOME_BPM_DIR));const sv=app.listen(5814);const b=await chromium.launch();
const c=await b.newContext({viewport:{width:1280,height:800}});const p=await c.newPage();const bad=[],errs=[];p.on('request',r=>{if(!/^(http:\/\/localhost|data:)/.test(r.url()))bad.push(r.url())});p.on('pageerror',e=>errs.push(e.message));
await p.goto('http://localhost:5814/isla.html');await p.waitForSelector('.piece');
ok(await p.locator('.piece').count()===22,'22 artworks');
for(const [k,n] of [['Monumentos',7],['Cultura',5],['Naturaleza',5],['Vida Boricua',5]]){await p.click(`#filters button:has-text("${k}")`);ok(await p.locator('.piece').count()===n,k+' '+n)}
await p.click('#filters button:first-child');
ok(await p.evaluate(()=>[...document.querySelectorAll('.piece img')].every(i=>/isla\/thumb\//.test(i.getAttribute('src')))),'wall uses thumbnails');
await p.click('#art-ISLA-001');ok(await p.isVisible('#viewer'),'viewer opens');ok((await p.textContent('#vMeta')).includes('ISLA-001'),'artwork id shown');ok(/#ISLA-001/.test(p.url()),'deep link hash');
ok(await p.evaluate(()=>{const i=document.getElementById('vImg');return i.complete&&i.naturalWidth===1024}),'full-size image');
await p.keyboard.press('ArrowRight');ok((await p.textContent('#vMeta')).includes('ISLA-002'),'arrow next');await p.keyboard.press('ArrowLeft');ok((await p.textContent('#vMeta')).includes('ISLA-001'),'arrow prev');
ok((await p.getAttribute('#vPlay','href'))==='/recreation-isla.html?art=ISLA-001&pieces=9','puzzle link to the existing game, by artwork id');
const esT=await p.textContent('#vTitle');await p.click('#lang',{force:true}).catch(()=>{});await p.keyboard.press('Escape');ok(!(await p.isVisible('#viewer')),'Escape closes');
await p.click('#lang');ok(await p.evaluate(()=>document.documentElement.lang)==='en','English toggle');
await p.click('#art-ISLA-001');const en=await p.textContent('#vDesc');ok(/has guarded/.test(en),'English description');await p.keyboard.press('Escape');
await p.reload();ok(await p.evaluate(()=>document.documentElement.lang)==='en','language persists');
await p.goto('http://localhost:5814/isla.html#ISLA-022');await p.waitForSelector('#viewer.open');ok((await p.textContent('#vMeta')).includes('ISLA-022'),'hash opens the artwork');
const txt=await p.evaluate(()=>document.body.innerText);ok(!/\$\s?\d|cart|carrito|checkout|comprar|buy/i.test(txt),'no prices, cart or purchase wording');
ok(await p.evaluate(()=>document.getElementById('merchSlot').hidden&&document.getElementById('navStore').hidden),'merchandise slot and nav stay invisible');
ok(await p.evaluate(()=>window.ISLA_EDITIONS.enabled===false),'editions disabled');
ok(!bad.length,'no outside requests '+bad.join());ok(!errs.length,'no page errors '+errs.join());
await p.goto('http://localhost:5814/isla.html');
for(const [w,h] of [[390,844],[820,1180]]){await p.setViewportSize({width:w,height:h});ok(!(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1)),'no overflow '+w)}

// deep link: artwork id -> that puzzle
const G='http://localhost:5814/recreation-isla.html';
const st=()=>p.evaluate(()=>({puz:document.getElementById('puzzleScreen').classList.contains('active'),sel:document.getElementById('selectScreen').classList.contains('active'),name:document.getElementById('puzzleSceneName').textContent,n:document.getElementById('piecesTotal').textContent,url:location.search,conf:document.getElementById('confirm').classList.contains('show')}));
await p.goto(G+'?art=ISLA-004');await p.waitForTimeout(700);let g=await st();ok(g.puz&&g.name==='El Capitolio'&&g.n==='9'&&g.url==='','ISLA-004 opens the El Capitolio puzzle (9 pieces), query cleaned');
await p.goto(G+'?art=ISLA-004&pieces=16');await p.waitForTimeout(700);g=await st();ok(g.puz&&g.name==='El Capitolio'&&g.n==='16','pieces=16 is honoured');
await p.goto(G+'?art=ISLA-004&pieces=7');await p.waitForTimeout(700);g=await st();ok(g.puz&&g.n==='9','invalid piece count falls back to the default');
for(const bad of ['ISLA-999','foo','ISLA-4','%3Cscript%3E','ISLA-004%20x','']){await p.goto(G+'?art='+bad);await p.waitForTimeout(400);g=await st();ok(g.sel&&!g.puz,'invalid art "'+bad+'" falls back to the gallery')}
await p.goto(G);await p.waitForTimeout(400);g=await st();ok(g.sel&&!g.puz,'no link shows the normal gallery');
await p.goto(G+'?art=ISLA-001');await p.waitForTimeout(700);await p.evaluate(()=>{const i=S.order[0];tapPiece(i);tapSlot(i)});await p.waitForTimeout(200);
ok(await p.evaluate(()=>S.hist.length>0&&!!sessionStorage.getItem('ritnome-isla')),'progress is saved after a move');
await p.goto(G+'?art=ISLA-001');await p.waitForTimeout(700);ok(await p.evaluate(()=>S&&S.scene.id==='el-morro'&&S.hist.length>0),'same artwork link restores saved progress');
await p.goto(G+'?art=ISLA-004');await p.waitForTimeout(700);g=await st();ok(g.conf&&g.name==='El Morro','different artwork: saved puzzle restored and the existing confirmation appears');
await p.click('#cKeep');await p.waitForTimeout(150);ok(await p.evaluate(()=>S.scene.id==='el-morro'&&S.hist.length>0),'keep playing preserves the saved progress');
await p.goto(G+'?art=ISLA-004');await p.waitForTimeout(700);await p.click('#cYes');await p.waitForTimeout(700);g=await st();ok(g.puz&&g.name==='El Capitolio','confirming opens the requested puzzle');
// gallery viewer links
await p.goto('http://localhost:5814/isla.html');await p.click('#art-ISLA-004');ok((await p.getAttribute('#vPlay','href'))==='/recreation-isla.html?art=ISLA-004&pieces=9','viewer puzzle button carries the artwork id');
await p.keyboard.press('ArrowRight');ok((await p.getAttribute('#vPlay','href'))==='/recreation-isla.html?art=ISLA-005&pieces=9','link follows the artwork shown');await p.keyboard.press('Escape');
// signature phrase and mobile intro
const mo=await p.evaluate(()=>{const m=document.querySelector('.motto');return [m.dataset.es,m.dataset.en]});ok(mo[0]==='Un pedacito de Puerto Rico, pieza por pieza.'&&mo[1]==='A little piece of Puerto Rico, piece by piece.','signature phrase (ES+EN)');
await p.setViewportSize({width:390,height:844});await p.goto('http://localhost:5814/isla.html');await p.waitForSelector('.piece');
ok(await p.evaluate(()=>document.querySelector('.piece').getBoundingClientRect().top<700),'phone: first artwork starts above 700px');
// Tour flow: gallery -> piece choice -> exact artwork in the engine -> reveal -> replay / return to the gallery
{const m=await b.newContext({viewport:{width:390,height:844}});const q=await m.newPage();const pe=[];q.on('pageerror',e=>pe.push(e.message));
await q.goto('http://localhost:5814/isla.html');await q.waitForSelector('.piece');await q.click('#art-ISLA-004');
ok((await q.textContent('#vMeta')).includes('Parada 4 de 22'),'tour: stop N of 22 wording');
ok(await q.locator('#vPcs button').count()===4,'tour: 4, 9, 16 and 25 piece choices');
await q.click('#vPcs button:has-text("16")');ok((await q.getAttribute('#vPlay','href'))==='/recreation-isla.html?art=ISLA-004&pieces=16','tour: piece choice carried in the link');
ok(await q.evaluate(()=>{const r=document.getElementById('vPlay').getBoundingClientRect();return r.bottom<=innerHeight}),'tour: launch button visible on a phone without scrolling');
await Promise.all([q.waitForURL(/recreation-isla/),q.click('#vPlay')]);await q.waitForTimeout(900);
ok(await q.evaluate(()=>document.getElementById('puzzleSceneName').textContent==='El Capitolio'&&document.getElementById('piecesTotal').textContent==='16'),'tour: engine opens El Capitolio with 16 pieces');
await q.evaluate(()=>{for(const i of S.order.slice()){tapPiece(i);tapSlot(i)}});await q.waitForTimeout(1500);
ok(await q.evaluate(()=>document.getElementById('completionModal').classList.contains('active')),'tour: completion reveal');
await q.click('#mAgain');await q.waitForTimeout(700);ok(await q.evaluate(()=>S.scene.id==='capitolio'&&S.diff===16&&!S.done),'tour: replay restarts the same artwork');
await q.evaluate(()=>{for(const i of S.order.slice()){tapPiece(i);tapSlot(i)}});await q.waitForTimeout(1500);
await Promise.all([q.waitForURL(/isla\.html/),q.click('#mGallery')]);await q.waitForTimeout(900);
ok(/#art-ISLA-004$/.test(q.url()),'tour: return lands on the same artwork in the gallery');
ok(await q.evaluate(()=>{const r=document.getElementById('art-ISLA-004').getBoundingClientRect();return r.top>=0&&r.top<innerHeight}),'tour: artwork scrolled into view');
await q.goto('http://localhost:5814/isla.html#rl=abc');await q.reload();await q.waitForSelector('.piece');await q.click('#art-ISLA-001');
ok((await q.getAttribute('#vPlay','href')).endsWith('#rl=abc'),'tour: institutional launch code carried to the engine');
ok(!pe.length,'tour: no page errors');await m.close()}
// Refinements: no Identidad musical in gallery navigation, tighter intro, pinned controls never cover text
{const m=await b.newContext({viewport:{width:390,height:844}});const q=await m.newPage();
await q.goto('http://localhost:5814/isla.html');await q.waitForSelector('.piece');
ok(await q.evaluate(()=>!document.querySelector('header a[href*="identidad"],footer a[href*="identidad"]')),'gallery navigation has no Identidad musical link');
ok(await q.evaluate(()=>document.querySelector('.piece').getBoundingClientRect().top<600),'phone: first artwork starts above 600px');
ok(await q.evaluate(()=>document.querySelector('.motto').dataset.es==='Un pedacito de Puerto Rico, pieza por pieza.'),'signature phrase retained');
for(const [w,h] of [[390,844],[360,640],[320,568]]){await q.setViewportSize({width:w,height:h});await q.goto('http://localhost:5814/isla.html');await q.waitForSelector('.piece');await q.click('#art-ISLA-004');await q.waitForTimeout(300);
ok(await q.evaluate(()=>{const v=document.getElementById('viewer');v.scrollTop=v.scrollHeight;const bar=document.querySelector('.vbar').getBoundingClientRect(),a=document.getElementById('vAsk').getBoundingClientRect(),d=document.getElementById('vDesc').getBoundingClientRect();return a.bottom<=bar.top+1&&d.bottom<=bar.top+1&&bar.height<innerHeight*0.3}),'pinned controls never cover description or question at '+w+'x'+h);
ok(await q.evaluate(()=>document.getElementById('vPrev').getAttribute('aria-label')&&document.getElementById('vNext').getAttribute('aria-label')),'previous/next keep accessible names at '+w)}
await m.close()}
await p.setViewportSize({width:1280,height:800});
await b.close();sv.close();console.log('Isla gallery: PASS '+pass+' / FAIL '+fail);process.exit(fail?1:0)})()