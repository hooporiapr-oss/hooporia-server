// La Isla experiences (isla-juegos.html + isla/experiencias.js) and LeLoLai Letras celebrations. Env: RITNOME_BPM_DIR.
// Recuerda (any order), Repite (exact order), Reconoce (real artwork crop, reveal), Encadena (same sequence + 1, no repeats),
// presentation speed, replay, gentle feedback, bilingual, responsive, institutional lock and one reported game per completed round.
const {chromium}=require('playwright');const express=require('express');let pass=0,fail=0;const ok=(c,n)=>{c?pass++:fail++;console.log((c?'✔ ':'✘ FAIL ')+n)};
const FAKE=`window.RitnomeInstitutional={mode:'active',calls:[],start(o){this.calls.push(['start',o])},checkpoint(p){this.calls.push(['checkpoint'])},progress(p){this.calls.push(['progress',p])}};document.dispatchEvent(new Event('ritnome:ready'));`;
(async()=>{const app=express();app.use(express.static(process.env.RITNOME_BPM_DIR));const sv=app.listen(5815);const b=await chromium.launch();
const c=await b.newContext({viewport:{width:1280,height:800}});await c.addInitScript(()=>{try{localStorage.setItem('ritnome-isla-x-speed','2')}catch(e){}});
await c.route('https://institutional.ritnome.com/**',r=>r.fulfill({status:200,contentType:'application/javascript',body:FAKE}));
const p=await c.newPage();const errs=[],bad=[];p.on('pageerror',e=>errs.push(e.message));p.on('request',r=>{const u=r.url();if(!/^(http:\/\/localhost|data:|blob:|https:\/\/institutional\.ritnome\.com\/ritnome-institutional\.js)/.test(u))bad.push(u)});
const U='http://localhost:5815/isla-juegos.html';const seqIds=()=>p.evaluate(()=>IslaExperiencias.Run.seq.map(a=>a.collectionId));const tap=async ids=>{for(const id of ids)await p.click(`#pick [data-id="${id}"]`)};const toPick=()=>p.waitForSelector('#pickWrap:not([hidden])',{timeout:25000});
// hub
await p.goto(U);ok(await p.isVisible('#hub')&&await p.locator('.mode').count()===4,'hub: four experiences plus the gallery');
ok(/22 obras\. Cinco experiencias\./.test(await p.textContent('#hub')),'hub headline "22 obras. Cinco experiencias."');
// Recuerda
await p.goto(U+'?modo=recuerda');ok(await p.locator('#introCfg .cfg').count()===2,'Recuerda: speed and starting-size settings');
await p.click('#btnBegin');await p.waitForTimeout(500);ok(await p.isVisible('#stage')&&await p.evaluate(()=>document.getElementById('stageImg').classList.contains('in')),'artworks presented one at a time, large');
await toPick();ok(await p.locator('#pick .tile').count()===22,'the complete gallery of 22 artworks for selection');
ok(!(await p.isVisible('#stage')),'presented artworks are hidden during selection');
let s=await seqIds();ok(s.length===2&&new Set(s).size===2,'Recuerda starts with 2 distinct artworks');
await tap(s.slice().reverse());await p.waitForTimeout(700);ok(await p.isVisible('#result')&&/2/.test(await p.textContent('#resP')),'Recuerda accepts any order');
await p.click('#resBtns button');await toPick();s=await seqIds();ok(s.length===3,'Recuerda grows progressively');
const firstRound=s.slice();await p.click('#btnAgain');await p.waitForTimeout(300);ok(await p.isVisible('#stage'),'presentation can be replayed');await toPick();ok((await seqIds()).join()===firstRound.join(),'replay shows the same round');
const wrong=await p.evaluate(x=>IslaExperiencias.ART.map(a=>a.collectionId).filter(i=>!x.includes(i)).slice(0,3),s);await tap(wrong);await p.waitForTimeout(700);
ok(await p.locator('#pick .tile.ans').count()===3&&!(await p.evaluate(()=>/incorrect|wrong|error|fall/i.test(document.getElementById('resP').textContent))),'gentle feedback shows the round’s artworks');
ok(await p.evaluate(()=>IslaExperiencias.Run.level===3),'a miss never lowers the level');
// Repite
await p.goto(U+'?modo=repite');await p.click('#btnBegin');await toPick();s=await seqIds();
await p.click(`#pick [data-id="${s[1]}"]`);ok((await p.textContent(`#pick [data-id="${s[1]}"] .mk`))==='1','numbered selection where order matters');
await p.click(`#pick [data-id="${s[1]}"]`);ok(await p.evaluate(()=>IslaExperiencias.Run.picks.length===0),'tapping the last choice again undoes it');
await tap(s.slice().reverse());await p.waitForTimeout(700);ok(/Casi|Almost/.test(await p.textContent('#resP')),'Repite: wrong order gets gentle feedback');
await p.click('#resBtns button');await toPick();s=await seqIds();ok(s.length===2,'Repite: new randomized round at the same length after a miss');
await tap(s);await p.waitForTimeout(700);ok(/2/.test(await p.textContent('#resP'))&&await p.evaluate(()=>IslaExperiencias.Run.level===3),'Repite: exact order succeeds and the sequence grows');
// Reconoce
await p.goto(U+'?modo=reconoce&art=ISLA-014');await p.click('#btnBegin');await p.waitForSelector('#detailWrap:not([hidden])');await p.waitForTimeout(300);
ok(await p.evaluate(()=>{const D=IslaExperiencias.Detail;return D.a.collectionId==='ISLA-014'&&D.img.naturalWidth===1024&&D.rect.s<1024&&D.rect.s>=1024/5.3}),'Reconoce: an actual crop of the artwork image');
ok(await p.evaluate(()=>{const x=document.getElementById('detail').getContext('2d').getImageData(440,440,1,1).data;return x[3]===255}),'the detail is drawn');
const w2=await p.evaluate(()=>IslaExperiencias.ART.map(a=>a.collectionId).filter(i=>i!=='ISLA-014').slice(0,3));await tap(w2);
ok(/Pista|Hint/.test(await p.textContent('#pickTxt'))&&await p.isVisible('#btnReveal'),'misses bring a category hint, then an offer to show the artwork');
await p.click('#pick [data-id="ISLA-014"]');await p.waitForTimeout(1500);ok(await p.evaluate(()=>document.getElementById('detailWrap').classList.contains('full'))&&/El Yunque/.test(await p.textContent('#resP')),'recognition reveals the complete artwork');
ok(await p.evaluate(()=>IslaExperiencias.Run.level===1),'details get smaller after success');
// Encadena
await p.goto(U+'?modo=encadena');await p.click('#btnBegin');let prev=[];
for(let L=2;L<=5;L++){await toPick();s=await seqIds();ok(s.length===L&&new Set(s).size===L&&prev.every((id,k)=>s[k]===id),'Encadena: '+L+' artworks, same sequence plus one, no repeats');prev=s;await tap(s);await p.waitForTimeout(700);await p.click('#resBtns button')}
await toPick();s=await seqIds();await tap(s.slice().reverse());await p.waitForTimeout(700);ok(/6/.test(await p.textContent('#resP'))||/5/.test(await p.textContent('#resP')),'a broken chain is celebrated with its length');
await p.click('#resBtns button');await toPick();ok((await seqIds()).length===2,'a new chain starts randomized at 2');
// settings, language, no countdown
await p.goto(U+'?modo=repite');await p.click('#introCfg .cfg:first-child button:nth-of-type(1)');ok(await p.evaluate(()=>localStorage.getItem('ritnome-isla-x-speed')==='0'),'presentation speed is adjustable and remembered');
await p.click('#lang');ok(await p.evaluate(()=>document.documentElement.lang==='en')&&/Replay/.test(await p.textContent('#modeName')),'English toggle');await p.click('#lang');
ok(!(await p.evaluate(()=>/\b\d+\s?(s|seg|segundos|seconds)\b|countdown|cuenta regresiva/i.test(document.body.innerText))),'no countdown');
// responsive: phone, tablet, desktop, television
for(const [w,h,cols] of [[390,844,4],[820,1180,6],[1280,800,8],[1920,1080,11]]){await p.setViewportSize({width:w,height:h});await p.goto(U+'?modo=recuerda');await p.click('#btnBegin');await toPick();
 ok(await p.evaluate(async()=>{const im=[...document.querySelectorAll('#pick img')];for(let i=0;i<40&&!im.every(x=>x.complete&&x.naturalWidth>0);i++)await new Promise(r=>setTimeout(r,100));return im.length===22&&im.every(x=>x.complete&&x.naturalWidth>0&&!x.hasAttribute('loading'))}),`${w}×${h}: all 22 artworks loaded`);
 ok(await p.evaluate(c=>{const g=document.getElementById('pick');return getComputedStyle(g).gridTemplateColumns.split(' ').length===c&&document.documentElement.scrollWidth<=innerWidth+1},cols),`${w}×${h}: ${cols} columns, no overflow`)}
await p.setViewportSize({width:1920,height:1080});ok(await p.evaluate(()=>document.querySelector('#pick .tile:last-child').getBoundingClientRect().bottom<=innerHeight),'television: all 22 artworks visible at once');
await p.setViewportSize({width:1280,height:800});
ok(!bad.length,'no outside requests '+bad.join());
// institutional launch: mode locked, one reported game per completed round
await p.goto(U+'?modo=repite#rl=TESTCODE');await p.waitForTimeout(400);
ok(await p.evaluate(()=>document.getElementById('btnBack').hidden&&document.getElementById('galleryLink').hidden&&!document.getElementById('instTag').hidden),'institutional launch: locked to the launched experience');
ok(await p.evaluate(()=>RitnomeInstitutional.calls[0][0]==='start'&&RitnomeInstitutional.calls[0][1].mode==='group'),'institutional session starts (group mode)');
await p.click('#btnBegin');await toPick();s=await seqIds();await tap(s);await p.waitForTimeout(700);await p.click('#resBtns button');await toPick();s=await seqIds();await tap(s);await p.waitForTimeout(700);
ok(await p.evaluate(()=>{const pr=RitnomeInstitutional.calls.filter(x=>x[0]==='progress').map(x=>x[1].result.completed);return pr.join()==='1,2'}),'each completed round is reported once (completed rounds 1, 2)');
await p.click('#resBtns button');await toPick();s=await seqIds();await tap(s.slice().reverse());await p.waitForTimeout(700);
ok(await p.evaluate(()=>RitnomeInstitutional.calls.filter(x=>x[0]==='progress').length===2),'a missed round is not reported as completed');
ok(await p.evaluate(()=>{const R=RitnomeInstitutional;return typeof R.collect==='function'&&R.collect().games_completed===2}),'session collects completed rounds for minutes and participation');
// homepage report previews on a phone
{const m=await b.newContext({viewport:{width:390,height:844},deviceScaleFactor:2});const q=await m.newPage();await q.goto('http://localhost:5815/');await q.evaluate(()=>document.getElementById('progress').scrollIntoView());
 ok(await q.evaluate(async()=>{const im=[...document.querySelectorAll('#progress .rep img')].filter(i=>i.offsetParent);for(let i=0;i<40&&!im.every(x=>x.complete&&x.naturalWidth>0);i++)await new Promise(r=>setTimeout(r,100));return im.length===5&&im.every(x=>x.complete&&x.naturalWidth===510&&x.getBoundingClientRect().width>100)}),'phone: all five report previews load on the homepage');
 ok(await q.evaluate(async()=>{const im=[...document.querySelectorAll('.shot img')].filter(i=>i.offsetParent);for(let i=0;i<40&&!im.every(x=>x.complete&&x.naturalWidth>0);i++)await new Promise(r=>setTimeout(r,100));return im.length===6&&im.every(x=>x.naturalWidth>0)}),'phone: game previews load on the homepage (La Isla ×2, LeLoLai, Solitario Boricua, Parejas Boricuas, Mayor o Menor)');await m.close()}
// LeLoLai Letras celebrations
await p.goto('http://localhost:5815/recreation-sopa.html');await p.waitForTimeout(300);
ok(await p.evaluate(()=>{const on=[...document.querySelectorAll('.cat.on')];return on.length===1&&on[0].dataset.cat===cat&&on[0].getAttribute('aria-pressed')==='true'}),'LeLoLai: the active category is highlighted on load');
for(const k of ['musica','naturaleza','familia']){await p.click(`.cat[data-cat="${k}"]`);if(await p.isVisible('#cYes').catch(()=>false))await p.click('#cYes');await p.waitForTimeout(150);ok(await p.evaluate(k=>{const on=[...document.querySelectorAll('.cat.on')];return cat===k&&on.length===1&&on[0].dataset.cat===k&&document.querySelectorAll('.cat[aria-pressed=true]').length===1},k),'LeLoLai: choosing '+k+' highlights only '+k)}
{const w0=await p.evaluate(()=>placed[0]);for(const [r,cc] of w0.cells)await p.evaluate(([r,c])=>tap(r,c),[r,cc]);await p.waitForTimeout(200);await p.reload();await p.waitForTimeout(400);ok(await p.evaluate(()=>cat==='familia'&&document.querySelector('.cat.on').dataset.cat==='familia'&&found.length===1),'LeLoLai: a restored game keeps its category highlighted')}
ok(await p.evaluate(()=>['comida','musica','pueblos','cultura','naturaleza','familia'].every(k=>WORDS[k].length>=15)&&WORDS.comida.includes('CAFE')&&WORDS.naturaleza.includes('FLOR')),'LeLoLai: every word collection kept (CAFÉ and FLOR added)');
for(const [cat,word,kind] of [['cultura','COQUI','svg'],['naturaleza','PALMA','svg'],['naturaleza','FLOR','svg'],['comida','CAFE','svg'],['cultura','BORICUA','svg'],['familia','ABUELA','bits'],['pueblos','PONCE','bits']]){
 await p.evaluate(([c,w])=>{window.cat=c;WORDS[c]=[w].concat(WORDS[c].filter(x=>x!==w).slice(0,4));sessionStorage.clear();startFresh()},[cat,word]);await p.waitForTimeout(150);
 const cl=await p.evaluate(w=>(placed.find(x=>x.word===w)||{}).cells,word);for(const [r,cc] of cl)await p.evaluate(([r,c])=>tap(r,c),[r,cc]);await p.waitForTimeout(250);
 ok(await p.evaluate(k=>{const e=document.querySelector('.celeb');return !!e&&getComputedStyle(e).pointerEvents==='none'&&!!e.querySelector('.cb-say')&&(k==='svg'?!!e.querySelector('svg'):!!e.querySelector('.cb-bit'))},kind),'LeLoLai: '+word+' celebration, no clicks needed');
 ok(await p.evaluate(w=>found.includes(w)&&!document.getElementById('doneMsg').style.display.includes('block')||found.length===wordList.length,word),'LeLoLai: '+word+' does not interrupt the game');
 await p.waitForTimeout(2200);ok(!(await p.$('.celeb')),'LeLoLai: '+word+' celebration clears itself')}
ok(!errs.length,'no page errors '+errs.join(' | '));
await b.close();sv.close();console.log('Isla experiences: PASS '+pass+' / FAIL '+fail);process.exit(fail?1:0)})()
