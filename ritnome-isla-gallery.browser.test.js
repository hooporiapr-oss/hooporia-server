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
ok((await p.getAttribute('#vPlay','href'))==='/recreation-isla.html','puzzle link to the existing game');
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
await b.close();sv.close();console.log('Isla gallery: PASS '+pass+' / FAIL '+fail);process.exit(fail?1:0)})()