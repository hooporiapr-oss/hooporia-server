'use strict';
// Phase 5: participant handles at the station → Individual Progress on the desk.
// Env: RITNOME_TEST_DATABASE_URL, RITNOME_BPM_DIR (ritnome-bpm checkout: Reaction Speed lives on ritnome.com). Playwright required.
const assert=require('node:assert/strict');
const fs=require('node:fs'),http=require('node:http'),path=require('node:path');
const express=require('express');const {Client}=require('pg');const {chromium,devices}=require('playwright');
const {createReporting,mountReporting}=require('./ritnome-reporting');const catalog=require('./ritnome-activity-catalog');
const url=process.env.RITNOME_TEST_DATABASE_URL,site=process.env.RITNOME_BPM_DIR;
if(!url||!site){console.log('skip: RITNOME_TEST_DATABASE_URL / RITNOME_BPM_DIR not set');process.exit(0);}
const PRICE='price_1UgP8ZCuedlcmwMmeEZr9ev2';
const b64=o=>Buffer.from(JSON.stringify(o)).toString('base64url');
const jwt=(sub,session)=>b64({alg:'HS256'})+'.'+b64({sub,role:'authenticated',session_id:session,exp:Math.floor(Date.now()/1000)+3600})+'.'+b64({s:1});
let pass=0;const ok=(n,c)=>{assert.ok(c,n);pass++;console.log('✔ '+n);};
(async()=>{
 const db=new Client({connectionString:url});await db.connect();
 const O='11111111-1111-1111-1111-111111111111',SO='aaaa1111-0000-0000-0000-000000000001';
 for(const [q,p] of [
  [`INSERT INTO auth.users(id,email) VALUES ($1,'owner@a') ON CONFLICT DO NOTHING`,[O]],
  [`INSERT INTO auth.sessions(id,user_id) VALUES ($1,$2) ON CONFLICT DO NOTHING`,[SO,O]],
  [`INSERT INTO public.licenses(id,code,school_name,product) VALUES ('aaaaaaaa-0000-0000-0000-0000000000aa','LIC-A','A','ritnome_institutional') ON CONFLICT DO NOTHING`,[]],
  [`INSERT INTO public.ritnome_enrollment(livemode,owner_id,facility_id,facility_name,facility_type,approved_license_id,checkout_session_id,stripe_customer_id) VALUES (true,$1,'facaaaaa-0000-0000-0000-00000000000a','A','residence','aaaaaaaa-0000-0000-0000-0000000000aa','cs_live_A1','cus_A1') ON CONFLICT DO NOTHING`,[O]],
  [`INSERT INTO public.ritnome_subscription_registry(livemode,facility_id,stripe_customer_id,stripe_subscription_id,stripe_price_id,license_id,billing_status,paid_through) VALUES (true,'facaaaaa-0000-0000-0000-00000000000a','cus_A1','sub_A1',$1,'aaaaaaaa-0000-0000-0000-0000000000aa','active',now()+interval '20 days') ON CONFLICT DO NOTHING`,[PRICE]],
  [`INSERT INTO public.ritnome_institution_memberships(livemode,user_id,facility_id,active,role) VALUES (true,$1,'facaaaaa-0000-0000-0000-00000000000a',true,'owner') ON CONFLICT DO NOTHING`,[O]]])await db.query(q,p);
 const base={async rpc(name,params){const keys=Object.keys(params||{});const sql=`SELECT * FROM public.${name}(${keys.map((k,i)=>k+' => $'+(i+1)+(k==='p_payload'?'::jsonb':k==='p_month'?'::date':'')).join(',')})`;
  try{await db.query('BEGIN');await db.query('SET LOCAL ROLE service_role');const r=await db.query(sql,keys.map(k=>typeof params[k]==='object'&&params[k]!==null?JSON.stringify(params[k]):params[k]));await db.query('COMMIT');
   const rows=r.rows;if(rows.length===1&&r.fields.length===1&&!/_(check|open|exchange|report|handles|purge|list)$/.test(name))return {data:rows[0][r.fields[0].name]};return {data:rows};}catch(e){await db.query('ROLLBACK').catch(()=>{});return {error:e};}}};
 const tok=jwt(O,SO);const tokens=new Map([[tok,{id:O}]]);
 const auth={async getUser(t){const u=tokens.get(t);return u?{data:{user:{id:u.id,role:'authenticated',is_anonymous:false}}}:{error:{status:401}};},admin:{}};
 const app=express();app.disable('x-powered-by');
 app.get('/desk',(_q,res)=>res.sendFile(path.join(__dirname,'ritnome-desk.html')));app.get('/desk.js',(_q,res)=>res.type('application/javascript').sendFile(path.join(__dirname,'ritnome-desk.js')));
 let SERVICE='';app.get('/enroll-config',(_q,res)=>res.json({url:SERVICE+'/fakeauth',publicKey:'sb_publishable_test'}));
 app.post('/fakeauth/auth/v1/token',express.json(),(req,res)=>req.body?.email==='owner@a'&&req.body?.password==='pw'?res.json({access_token:tok}):res.status(400).json({error:'invalid_grant'}));
 mountReporting(app,express,createReporting({base,auth,priceId:PRICE,livemode:true,secureCookies:false,log:{error(){}}}));
 const server=http.createServer(app);await new Promise(r=>server.listen(0,'127.0.0.1',r));SERVICE='http://127.0.0.1:'+server.address().port;
 // owner: session, handles on, two handles
 let r=await fetch(SERVICE+'/reporting/session',{method:'POST',headers:{Authorization:'Bearer '+tok}});const cookie=(r.headers.get('set-cookie')||'').split(';')[0];assert.equal(r.status,200);
 const call=(p,body)=>fetch(SERVICE+p,{method:body?'POST':'GET',headers:{Cookie:cookie,'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined}).then(x=>x.json());
 await call('/reporting/plan',{sessions_per_week:5,handles_enabled:true});
 await call('/reporting/handles',{});await call('/reporting/handles',{});
 const hs=(await call('/reporting/handles')).handles;ok('two handles with six-character labels',hs.length===2&&hs.every(h=>/^[0-9A-F]{6}$/.test(h.label)));
 const launch=async a=>(await call('/reporting/launch',{activity:a})).url;
 const browser=await chromium.launch();const errs=[];
 const ctx=await browser.newContext({...devices['iPad (gen 7)'],deviceScaleFactor:1});const other=[];
 await ctx.addInitScript(()=>{window.RS_TEST_TIMING={foreMin:300,foreMax:500,feedback:200};window.ENC_TEST_TIMING={gap:200,lead:150}});
 // one full measurement: practice + 5 rounds, each touch `ms` after the circle's onset
 const measure=async(p,ms)=>{if(await p.evaluate(()=>!document.getElementById('result').hidden))await p.click('#againBtn');if(await p.evaluate(()=>!document.getElementById('intro').hidden))await p.click('#startBtn');
  for(let i=0;i<8&&await p.evaluate(()=>RS.state().state!=='done');i++){await p.waitForFunction(()=>{const a=RS.state();return a.state==='done'||a.state==='rest'||(a.state==='live'&&a.onset!==null)});
   if(await p.evaluate(()=>RS.state().state==='rest')){await p.click('#restGo');i--;continue;}if(await p.evaluate(()=>RS.state().state==='done'))break;
   await p.evaluate(async ms=>{const a=RS.state();while(performance.now()-a.onset<ms)await new Promise(r=>setTimeout(r,2));const s=document.getElementById('stim').getBoundingClientRect();document.getElementById('field').dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,cancelable:true,pointerId:1,clientX:s.left+s.width/2,clientY:s.top+s.height/2,pointerType:'touch'}));},ms);
   await p.waitForFunction(()=>RS.state().state!=='live');}
  await p.waitForFunction(()=>RS.state().state==='done');await p.waitForTimeout(600);};
 await ctx.route(/^https?:\/\//,async rt=>{const u=new URL(rt.request().url());
  if(u.origin==='https://ritnome.com'){const f=path.join(site,u.pathname.slice(1));return fs.existsSync(f)?rt.fulfill({path:f}):rt.fulfill({status:404,body:''});}
  if(u.origin==='https://institutional.ritnome.com'){if(u.pathname==='/ritnome-institutional.js')return rt.fulfill({path:path.join(__dirname,'ritnome-institutional.js'),contentType:'application/javascript'});const resp=await rt.fetch({url:SERVICE+u.pathname+u.search});return rt.fulfill({response:resp});}
  if(u.origin===SERVICE)return rt.continue();if(/^fonts\./.test(u.host))return rt.abort();other.push(u.href);return rt.abort();});
 catalog.byKey.get('reaction-speed').available=true;
 const code=(await launch('reaction-speed')).split('#rl=')[1];
 const p=await ctx.newPage();p.on('pageerror',e=>errs.push(e.message));await p.goto('https://ritnome.com/reaction-speed.html#rl='+code);await p.waitForTimeout(1500);
 await p.click('.ri-overlay .ri-go');await p.waitForTimeout(400);
 ok('after headcount, the station asks who is playing (two handles + "no handle")',await p.evaluate(()=>document.querySelectorAll('.ri-overlay button[data-h]').length===2&&!!document.querySelector('.ri-overlay .ri-none')));
 ok('no name, no personal data on screen: labels only',await p.evaluate(()=>[...document.querySelectorAll('.ri-overlay button[data-h]')].every(b=>/^[0-9A-F]{6}$/.test(b.textContent))));
 await p.click('.ri-overlay button[data-h] >> nth=0');await p.waitForTimeout(900);
 ok('game starts with the participant shown in the banner',await p.evaluate(()=>window.RitnomeInstitutional.mode==='active'&&!!window.RitnomeInstitutional.handle&&/Participante: [0-9A-F]{6}/.test(document.querySelector('.ri-banner').textContent)));
 // two finished games for participant 1
 await measure(p,800);await measure(p,750);   // 60000/800 = 75 BPM, 60000/750 = 80 BPM
 await p.waitForTimeout(800);
 let rows=(await db.query(`SELECT handle_id,setting,personal_bpm,result FROM public.ritnome_participant_progress ORDER BY recorded_at`)).rows;
 // a partial session (finished after practice + 1 round) for the same participant: recorded as partial, no BPM
 await p.click('#againBtn');for(let i=0;i<2;i++){await p.waitForFunction(()=>{const a=RS.state();return a.state==='live'&&a.onset!==null});
  await p.evaluate(async()=>{const a=RS.state();while(performance.now()-a.onset<600)await new Promise(r=>setTimeout(r,2));const s=document.getElementById('stim').getBoundingClientRect();document.getElementById('field').dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,cancelable:true,pointerId:1,clientX:s.left+s.width/2,clientY:s.top+s.height/2,pointerType:'touch'}));});
  await p.waitForFunction(()=>RS.state().state!=='live');}
 await p.click('#finishBtn');await p.waitForTimeout(900);
 const part=(await db.query(`SELECT personal_bpm,result FROM public.ritnome_participant_progress ORDER BY recorded_at DESC LIMIT 1`)).rows[0];
 ok('partial session recorded as partial with no personal BPM',part.result.status==='partial'&&part.personal_bpm===null&&part.result.bpm===undefined);
 ok('partial session is not a completed game (games_completed stays 2)',(await db.query(`SELECT max((payload->>'games_completed')::int) g FROM public.ritnome_activity_event`)).rows[0].g===2);
 ok('two progress rows for participant 1: tap protocol 2, median-derived BPM 75 and 80, status complete',rows.length===2&&rows.every(x=>x.handle_id===hs[0].handle_id&&x.setting==='tap-v2'&&x.result.protocol==='rs-tap-median-v2'&&x.result.status==='complete')&&Number(rows[0].personal_bpm)===75&&Number(rows[1].personal_bpm)===80);
 // switch participant from the banner, one more game
 await p.click('.ri-banner .ri-who');await p.waitForTimeout(300);await p.click('.ri-overlay button[data-h] >> nth=1');await p.waitForTimeout(400);
 await measure(p,980);
 rows=(await db.query(`SELECT handle_id FROM public.ritnome_participant_progress ORDER BY recorded_at`)).rows;
 ok('participant switched at the station: the newest row belongs to participant 2',rows.length===4&&rows[3].handle_id===hs[1].handle_id);
 ok('facility run still counts 3 games',(await db.query(`SELECT max((payload->>'games_completed')::int) g FROM public.ritnome_activity_event`)).rows[0].g===3);
 ok('no request to any other host',other.length===0);
 await p.close();
 // Encadena at the same station: the measured rhythm sets the playback tempo only on explicit request, only for the selected participant
 catalog.byKey.get('encadena').available=true;   // retired 2026-11-29; its integration stays verified for historical records
 {const ec=(await launch('encadena')).split('#rl=')[1];const z=await ctx.newPage();z.on('pageerror',e=>errs.push(e.message));await z.goto('https://ritnome.com/encadena.html#rl='+ec);await z.waitForTimeout(1500);
  await z.click('.ri-overlay .ri-go');await z.waitForTimeout(400);await z.click('.ri-overlay button[data-h] >> nth=0');await z.waitForTimeout(700);
  ok('Encadena opens at 60 BPM chosen by the facilitator, nothing fetched yet',await z.evaluate(()=>ENC.tempo().value===60&&ENC.tempo().source==='facilitator'&&!document.querySelector('.rm-use').hidden));
  await z.click('.rm-use');await z.waitForFunction(()=>ENC.tempo().source==='measured'||/aún no/.test(document.querySelector('.rm-disc').textContent));
  ok('participant 1: explicit request returns the latest VALID measured rhythm (80, not the partial session)',await z.evaluate(()=>ENC.tempo().value===80&&ENC.tempo().measured===80));
  await z.click('.ri-banner .ri-who');await z.waitForTimeout(300);await z.click('.ri-overlay button[data-h] >> nth=1');await z.waitForTimeout(400);
  ok('participant changed: participant 1\'s rhythm is dropped (60, facilitator)',await z.evaluate(()=>ENC.tempo().value===60&&ENC.tempo().measured===null&&/Cambió el participante/.test(document.querySelector('.rm-disc').textContent)));
  await z.click('.rm-use');await z.waitForFunction(()=>ENC.tempo().source==='measured');
  ok('participant 2: their own measured rhythm (61)',await z.evaluate(()=>ENC.tempo().value===61));
  await z.click('#startBtn');
  for(let i=0;i<12;i++){await z.waitForFunction(()=>{const a=ENC.state();return ['turn','rest'].includes(a.state)||!document.getElementById('result').hidden},null,{timeout:30000});
   if(!await z.evaluate(()=>document.getElementById('result').hidden))break;
   if(await z.evaluate(()=>ENC.state().state==='rest')){await z.click('.rm-ov .rm-go');continue;}
   await z.evaluate(()=>ENC.state().seq.slice().forEach(k=>document.querySelectorAll('.drum')[k].dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,cancelable:true,pointerType:'touch'}))));}
  await z.waitForTimeout(900);
  const zr=(await db.query(`SELECT handle_id,setting,personal_bpm,result FROM public.ritnome_participant_progress WHERE activity_key='encadena'`)).rows;
  ok('Encadena progress: one row for participant 2, setting encadena-libre-v1, tempo 61 from the measured rhythm, 5 rounds, NO personal BPM',zr.length===1&&zr[0].handle_id===hs[1].handle_id&&zr[0].setting==='encadena-libre-v1'&&zr[0].personal_bpm===null&&zr[0].result.tempo===61&&zr[0].result.tempo_source==='measured'&&zr[0].result.status==='complete'&&zr[0].result.rounds_completed===5);
  const ev=(await db.query(`SELECT max((e.payload->>'games_completed')::int) g,max((e.payload->>'group_bpm')::int) b FROM public.ritnome_activity_event e JOIN public.ritnome_activity_run r ON r.run_id=e.run_id WHERE r.activity_key='encadena'`)).rows[0];
  ok('Encadena run: one completed game, playback tempo 61 recorded as the activity tempo (not personal)',ev.g===1&&ev.b===61);
  const rs=(await db.query(`SELECT count(*)::int n FROM public.ritnome_participant_progress WHERE activity_key='reaction-speed' AND personal_bpm IS NOT NULL`)).rows[0].n;
  ok('Reaction Speed measurements untouched by Encadena (3 valid rows)',rs===3);
  ok('no request to any other host during Encadena',other.length===0);
  await z.close();}
 // earlier protocol (vreaction swipe/average, setting "comfort") for the same participant: must stay a separate series
 {const run=(await db.query(`SELECT run_id FROM public.ritnome_participant_progress LIMIT 1`)).rows[0].run_id;
  await db.query(`INSERT INTO public.ritnome_participant_progress(handle_id,run_id,seq,activity_key,setting,personal_bpm,minutes,result,recorded_at) VALUES ($1,$2,9001,'reaction-speed','comfort',62,5,'{"bpm":62}',now()-interval '3 days'),($1,$2,9002,'reaction-speed','comfort',66,5,'{"bpm":66}',now()-interval '2 days')`,[hs[0].handle_id,run]);}
 // desk: Individual Progress shows the participant's runs, baseline and latest
 const d=await ctx.newPage();d.on('pageerror',e=>errs.push(e.message));await d.goto(SERVICE+'/desk');await d.fill('#email','owner@a');await d.fill('#password','pw');await d.click('#form button[type=submit]');await d.waitForTimeout(900);
 await d.click('[data-tab=progress]');await d.waitForTimeout(600);await d.click('[data-card=journey]');await d.waitForTimeout(300);
 ok('handles table shows labels: participant 1 one activity, participant 2 two (Reaction Speed and Encadena)',await d.evaluate(()=>{const tds=[...document.querySelectorAll('#handlesTable tr')].slice(1).map(r=>[...r.children].map(c=>c.textContent.trim()));return tds.length===2&&/^[0-9A-F]{6}$/.test(tds[0][0])&&tds[0][2]==='1'&&tds[1][2]==='2';}));
 await d.click('#handlesTable button[data-view] >> nth=0');await d.waitForTimeout(700);
 const iv=await d.evaluate(()=>[...document.querySelectorAll('#individual p')].map(x=>x.textContent));
 ok('Individual Progress: one BPM series per protocol: tap-v2 75 → 80 (the partial session does not replace 80), comfort 62 → 66, never mixed ('+iv.join(' | ')+')',iv.some(x=>/Reaction Speed · tap-v2: 75 → 80$/.test(x))&&iv.some(x=>/Reaction Speed · comfort: 62 → 66$/.test(x))&&!iv.some(x=>/66 → 75|62 → 66 → 75/.test(x)));
 ok('Individual Progress table keeps tap-v2 and comfort as separate rows',await d.evaluate(()=>{const rs=[...document.querySelectorAll('#individual table tr')].map(r=>r.textContent);return rs.some(x=>/tap-v2/.test(x))&&rs.some(x=>/comfort/.test(x))}));
 ok('no page errors',errs.length===0);
 await browser.close();server.close();await db.end();console.log('PASS '+pass);
})().catch(e=>{console.error('✘ '+e.message);process.exit(1);});
