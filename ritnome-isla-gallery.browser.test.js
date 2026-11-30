// La Isla public gallery (isla.html): 22 artworks, 4 collections, full-screen viewer, bilingual, deep links, the four experiences launched from every artwork, no prices, merchandise slot invisible. Env: RITNOME_BPM_DIR.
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
ok(await p.evaluate(()=>[...document.querySelectorAll('#vExp a')].map(a=>a.getAttribute('href')).join())==='/isla-juegos.html?modo=recuerda&art=ISLA-001,/isla-juegos.html?modo=repite&art=ISLA-001,/isla-juegos.html?modo=reconoce&art=ISLA-001,/isla-juegos.html?modo=encadena&art=ISLA-001','viewer offers Recuerda, Repite, Reconoce and Encadena with this artwork');
ok(!(await p.$('#vPlay'))&&!(await p.$('#vPcs')),'puzzle launch controls replaced');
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
// experiences from the gallery
await p.setViewportSize({width:1280,height:800});await p.goto('http://localhost:5814/isla.html');await p.click('#art-ISLA-004');
ok((await p.getAttribute('#vExp a[data-mode=reconoce]','href'))==='/isla-juegos.html?modo=reconoce&art=ISLA-004','experience links carry the artwork id');
await p.keyboard.press('ArrowRight');ok((await p.getAttribute('#vExp a[data-mode=encadena]','href'))==='/isla-juegos.html?modo=encadena&art=ISLA-005','links follow the artwork shown');
await Promise.all([p.waitForURL(/isla-juegos/),p.click('#vExp a[data-mode=reconoce]')]);await p.click('#btnBegin');await p.waitForSelector('#detailWrap:not([hidden])');
ok(await p.evaluate(()=>IslaExperiencias.Run.mode==='reconoce'&&IslaExperiencias.Run.seq[0].collectionId==='ISLA-005'),'Reconoce starts with a detail of the chosen artwork');
await p.goto('http://localhost:5814/isla.html#rl=abc');await p.reload();await p.waitForSelector('.piece');await p.click('#art-ISLA-001');
ok((await p.getAttribute('#vExp a[data-mode=recuerda]','href')).endsWith('#rl=abc'),'institutional launch code carried to the experiences');
// signature phrase, navigation, intro spacing, pinned controls never cover text
const mo=await p.evaluate(()=>{const m=document.querySelector('.motto');return [m.dataset.es,m.dataset.en]});ok(mo[0]==='Un pedacito de Puerto Rico, pieza por pieza.'&&mo[1]==='A little piece of Puerto Rico, piece by piece.','signature phrase (ES+EN)');
{const m=await b.newContext({viewport:{width:390,height:844}});const q=await m.newPage();
await q.goto('http://localhost:5814/isla.html');await q.waitForSelector('.piece');
ok(await q.evaluate(()=>!document.querySelector('header a[href*="identidad"],footer a[href*="identidad"]')),'gallery navigation has no Identidad musical link');
ok(await q.evaluate(()=>document.querySelector('.piece').getBoundingClientRect().top<600),'phone: first artwork starts above 600px');
for(const [w,h] of [[390,844],[360,640],[320,568]]){await q.setViewportSize({width:w,height:h});await q.goto('http://localhost:5814/isla.html');await q.waitForSelector('.piece');await q.click('#art-ISLA-004');await q.waitForTimeout(300);
ok(await q.evaluate(()=>{const v=document.getElementById('viewer');const chk=()=>{const bar=document.querySelector('.vbar').getBoundingClientRect(),a=document.getElementById('vAsk').getBoundingClientRect(),d=document.getElementById('vDesc').getBoundingClientRect();return a.bottom<=bar.top+1&&d.bottom<=bar.top+1};const top=chk();v.scrollTop=v.scrollHeight/2;const mid=chk();v.scrollTop=v.scrollHeight;return top&&mid&&chk()&&getComputedStyle(document.querySelector('.vbar')).position!=='sticky'}),'bottom controls never cover the description or the conversation question at '+w+'x'+h+' (any scroll position)');
ok(await q.evaluate(()=>document.getElementById('vPrev').getAttribute('aria-label')&&document.getElementById('vNext').getAttribute('aria-label')),'previous/next keep accessible names at '+w)}
await m.close()}
await b.close();sv.close();console.log('Isla gallery: PASS '+pass+' / FAIL '+fail);process.exit(fail?1:0)})()
