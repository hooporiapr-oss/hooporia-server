// Free-trial journey: the primary "Comenzar prueba gratis" / "Start free trial" button on every conversion page goes to the existing
// institutional enrollment page; email is a secondary contact. Enrollment page shows price, trial terms, sign-in and an invitation request.
// Desktop and phone. Pricing, Stripe, authentication and isolation are not touched. Env: RITNOME_BPM_DIR.
'use strict';
const {chromium}=require('playwright');const express=require('express');const fs=require('node:fs'),path=require('node:path');
let pass=0,fail=0;const ok=(c,n)=>{c?pass++:fail++;console.log((c?'✔ ':'✘ FAIL ')+n)};
const BPM=process.env.RITNOME_BPM_DIR,H=__dirname,ENROLL='https://institutional.ritnome.com/enroll';
(async()=>{
const app=express();app.get('/__enroll',(_q,r)=>r.sendFile(path.join(H,'ritnome-live-enroll.html')));app.get('/enroll.js',(_q,r)=>r.sendFile(path.join(H,'ritnome-live-enroll.js')));
app.get('/logo.png',(_q,r)=>r.sendFile(path.join(H,'ritnome-logo.png')));app.get('/enroll-config',(_q,r)=>r.json({url:'http://localhost:1',publicKey:'x'}));app.use(express.static(BPM));
const sv=app.listen(5835);const b=await chromium.launch();
for(const page of ['index','institutional','library','samples']){const h=fs.readFileSync(path.join(BPM,page+'.html'),'utf8');
 ok((h.match(/class="btn (gold|primary)" href="https:\/\/institutional\.ritnome\.com\/enroll" data-en="Start free trial">Comenzar prueba gratis</g)||[]).length>=1,page+': primary button "Comenzar prueba gratis" goes to the enrollment page');
 ok(!/class="btn (gold|primary)" href="mailto:/.test(h)&&/class="btn" href="mailto:gostardigital@gmail\.com[^"]*" data-en="Questions\? Email us"/.test(h),page+': email is only a secondary option');
 ok(!/Solicitar mi prueba gratis|Request my free trial|mail\.google\.com|Copiar|Copy address/.test(h),page+': no email-first trial wording, no Gmail or copy buttons');}
for(const [w,h,label] of [[390,844,'phone'],[1280,800,'desktop']]){
 const c=await b.newContext({viewport:{width:w,height:h}});const p=await c.newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));
 await p.route(ENROLL+'*',r=>r.fulfill({status:200,contentType:'text/html',body:fs.readFileSync(path.join(H,'ritnome-live-enroll.html'),'utf8')}));
 await p.route('https://institutional.ritnome.com/enroll.js',r=>r.fulfill({status:200,contentType:'text/javascript',body:fs.readFileSync(path.join(H,'ritnome-live-enroll.js'),'utf8')}));
 await p.route('https://institutional.ritnome.com/**',r=>{const u=r.request().url();if(/\/enroll(\?|$)/.test(u))return r.fulfill({status:200,contentType:'text/html',body:fs.readFileSync(path.join(H,'ritnome-live-enroll.html'),'utf8')});if(/\/enroll\.js/.test(u))return r.fulfill({status:200,contentType:'text/javascript',body:fs.readFileSync(path.join(H,'ritnome-live-enroll.js'),'utf8')});if(/\/logo\.png/.test(u))return r.fulfill({status:200,contentType:'image/png',body:fs.readFileSync(path.join(H,'ritnome-logo.png'))});if(/enroll-config/.test(u))return r.fulfill({json:{url:'http://localhost:1',publicKey:'x'}});return r.fulfill({status:204,body:''})});
 await p.goto('http://localhost:5835/index.html');await p.waitForTimeout(300);
 const btn=p.locator('a.btn.gold:visible',{hasText:'Comenzar prueba gratis'}).first();const bb=await btn.boundingBox();
 ok(!!bb&&bb.height>=44&&bb.x>=0&&bb.x+bb.width<=w,`${label}: homepage primary button visible, thumb-sized, inside the screen`);
 const sec=await p.locator('a.btn:not(.gold)',{hasText:'Escríbenos'}).first().evaluate(e=>e.getAttribute('href'));ok(/^mailto:/.test(sec),`${label}: homepage email link is secondary`);
 await Promise.all([p.waitForURL(ENROLL+'*'),btn.click()]);await p.waitForSelector('#form');await p.waitForTimeout(300);
 const t=await p.evaluate(()=>({price:document.querySelector('.price').textContent,body:document.body.innerText,form:!!document.querySelector('#email')&&!!document.querySelector('#password'),inv:getComputedStyle(document.querySelector('#noInvite')).display,href:document.querySelector('#noInvite a').getAttribute('href'),ovf:document.documentElement.scrollWidth>innerWidth+1,logo:document.querySelector('img[alt=RITNOME]').naturalWidth>0}));
 ok(t.price==='$149'&&/14 días de prueba gratis/.test(t.body),`${label}: enrollment shows $149 and the 14-day free trial`);
 ok(t.form&&/Entra con tu invitación/.test(t.body),`${label}: enrollment sign-in is present`);
 ok(/¿Aún no tienes invitación\?/.test(t.body)&&/^mailto:/.test(t.href)&&t.inv!=='none',`${label}: visitors without an invitation see how to request one`);
 ok(!t.ovf&&t.logo,`${label}: enrollment page fits the screen and shows the logo`);
 await p.click('#language');await p.waitForTimeout(150);const en=await p.evaluate(()=>document.body.innerText);
 ok(/No invitation yet\?/.test(en)&&/Request it by email/.test(en)&&/14-day free trial/.test(en),`${label}: English toggle covers the invitation request`);
 ok(!errs.length,`${label}: no page errors `+errs.join());await c.close();}
await b.close();sv.close();console.log('Trial journey: PASS '+pass+' / FAIL '+fail);process.exit(fail?1:0)})();
