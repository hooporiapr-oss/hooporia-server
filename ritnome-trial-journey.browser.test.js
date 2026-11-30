// Customer journey: ritnome.com "Solicitar prueba gratis" → institutional.ritnome.com/request-trial → stored request + confirmation;
// "Ya tengo una invitación" → enrollment page; "Acceso institucional" → staff desk. Phone and desktop. Env: RITNOME_BPM_DIR, RITNOME_TEST_DATABASE_URL.
'use strict';
const http=require('node:http'),path=require('node:path'),fs=require('node:fs');
const express=require('express');const {Client}=require('pg');const {chromium,devices}=require('playwright');
const {createTrialRequests}=require('./ritnome-trial-request');
const BPM=process.env.RITNOME_BPM_DIR,url=process.env.RITNOME_TEST_DATABASE_URL;if(!url||!BPM){console.log('skip: env not set');process.exit(0);}
let pass=0,fail=0;const ok=(n,c)=>{c?pass++:fail++;console.log((c?'✔ ':'✘ FAIL ')+n)};
(async()=>{
const db=new Client({connectionString:url});await db.connect();await db.query('DELETE FROM public.ritnome_trial_request');
const base={async rpc(name,params){const keys=Object.keys(params||{});try{await db.query('BEGIN');await db.query('SET LOCAL ROLE service_role');const r=await db.query(`SELECT * FROM public.${name}(${keys.map((k,i)=>k+' => $'+(i+1)+(k==='p_payload'?'::jsonb':'')).join(',')})`,keys.map(k=>typeof params[k]==='object'&&params[k]!==null?JSON.stringify(params[k]):params[k]));await db.query('COMMIT');return {data:r.rows[0][r.fields[0].name]};}catch(e){await db.query('ROLLBACK').catch(()=>{});return {error:{message:e.message}};}}};
const T=createTrialRequests({base,auth:{async getUser(){return {error:{status:401}}}},log:{error(){}}});// production origin
const srv=express();const H=f=>(_q,res)=>res.sendFile(path.join(__dirname,f));
srv.get('/request-trial',H('ritnome-request-trial.html'));srv.get('/request-trial.js',(_q,r)=>r.type('application/javascript').sendFile(path.join(__dirname,'ritnome-request-trial.js')));srv.get('/logo.png',H('ritnome-logo.png'));srv.post('/trial-request',express.json({limit:'4kb'}),T.submit);
srv.get('/enroll',(_q,r)=>r.send('<title>enroll</title>'));srv.get('/desk',(_q,r)=>r.send('<title>desk</title>'));
const S=http.createServer(srv);await new Promise(r=>S.listen(0,'127.0.0.1',r));const SP=S.address().port;
const site=express();site.use(express.static(BPM));const W=http.createServer(site);await new Promise(r=>W.listen(0,'127.0.0.1',r));const WP=W.address().port;
const browser=await chromium.launch();let n=0;
for(const page of ['index','institutional','library','samples']){const h=fs.readFileSync(path.join(BPM,page+'.html'),'utf8');
 ok(page+': primary button "Solicitar prueba gratis" → /request-trial',/class="btn (gold|primary)" href="https:\/\/institutional\.ritnome\.com\/request-trial" data-en="Request free trial">Solicitar prueba gratis</.test(h));
 ok(page+': "Ya tengo una invitación" → enrollment, "Acceso institucional" → desk',/href="https:\/\/institutional\.ritnome\.com\/enroll" data-en="I already have an invitation">Ya tengo una invitación</.test(h)&&/href="https:\/\/institutional\.ritnome\.com\/desk" data-en="Institutional access">Acceso institucional</.test(h));
 ok(page+': no email-first or Gmail trial buttons',!/class="btn (gold|primary)" href="mailto:/.test(h)&&!/mail\.google\.com|Copiar correo|Solicitar mi prueba/.test(h));}
for(const [dev,label] of [[devices['iPhone 13'],'phone'],[{viewport:{width:1280,height:800}},'desktop']]){
 const ctx=await browser.newContext({...dev,deviceScaleFactor:1});const p=await ctx.newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));
 await ctx.route('https://institutional.ritnome.com/**',async r=>{const u=new URL(r.request().url());const res=await r.fetch({url:'http://127.0.0.1:'+SP+u.pathname,headers:{...r.request().headers(),'cf-connecting-ip':'10.3.0.'+(++n)}});await r.fulfill({response:res});});
 await p.goto(`http://127.0.0.1:${WP}/index.html`);await p.waitForTimeout(300);
 const btn=p.locator('a.btn.gold',{hasText:'Solicitar prueba gratis'}).first();await btn.scrollIntoViewIfNeeded();const bb=await btn.boundingBox();
 ok(label+': homepage primary button visible, thumb-sized, inside the screen',!!bb&&bb.height>=44&&bb.x>=0&&bb.x+bb.width<=(dev.viewport?.width||390)+1);
 await Promise.all([p.waitForURL('https://institutional.ritnome.com/request-trial'),btn.click()]);await p.waitForSelector('#form');
 ok(label+': the button opens the request form on institutional.ritnome.com',await p.evaluate(()=>/Solicita tu/.test(document.querySelector('h1').textContent)&&document.querySelector('.logo img').naturalWidth>0));
 await p.fill('#institution','Residencia Jornada '+label);await p.fill('#municipality','Cabo Rojo');await p.fill('#contact_name','Persona Jornada');await p.fill('#email',`jornada-${label}@ejemplo.org`);await p.fill('#phone','787-555-0188');await p.waitForTimeout(2600);await p.click('#send');await p.waitForSelector('#thanks:not([hidden])');
 ok(label+': confirmation shown after sending',/¡Gracias por su interés en Ritnome!/.test(await p.evaluate(()=>document.getElementById('thanks').innerText)));
 ok(label+': the request is stored, status new',(await db.query(`SELECT 1 FROM public.ritnome_trial_request WHERE email_norm=$1 AND status='new' AND municipality='Cabo Rojo'`,[`jornada-${label}@ejemplo.org`])).rowCount===1);
 for(const [sel,title] of [['nav a[href="/enroll"]','enroll'],['nav a[href="/desk"]','desk']]){await p.goto('https://institutional.ritnome.com/request-trial');await Promise.all([p.waitForURL('https://institutional.ritnome.com/'+title),p.click(sel)]);ok(`${label}: "${title==='enroll'?'Ya tengo una invitación':'Acceso institucional'}" → ${title}`,(await p.title())===title);}
 ok(label+': no page errors',errs.length===0);await ctx.close();}
await browser.close();S.close();W.close();await db.end();console.log('Trial journey: PASS '+pass+' / FAIL '+fail);process.exit(fail?1:0)})();
