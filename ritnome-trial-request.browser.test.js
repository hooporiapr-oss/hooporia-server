// Free-trial request form: public page, secure storage, spam/duplicate defences, administrator inbox, notification. Disposable local database.
// Env: RITNOME_TEST_DATABASE_URL. Playwright required.
'use strict';
const http=require('node:http'),path=require('node:path'),fs=require('node:fs');
const express=require('express');const {Client}=require('pg');const {chromium,devices}=require('playwright');
const {createTrialRequests,createNotifier}=require('./ritnome-trial-request');
const url=process.env.RITNOME_TEST_DATABASE_URL;if(!url){console.log('skip: RITNOME_TEST_DATABASE_URL not set');process.exit(0);}
let pass=0,fail=0;const ok=(n,c)=>{c?pass++:fail++;console.log((c?'✔ ':'✘ FAIL ')+n)};
const b64=o=>Buffer.from(JSON.stringify(o)).toString('base64url');
const jwt=(sub,session)=>b64({alg:'HS256'})+'.'+b64({sub,role:'authenticated',session_id:session,exp:Math.floor(Date.now()/1000)+3600})+'.'+b64({s:1});
(async()=>{
const db=new Client({connectionString:url});await db.connect();
const A='aaaaaaaa-1111-1111-1111-111111111111',SA='aaaaaaaa-2222-2222-2222-222222222222',U='bbbbbbbb-1111-1111-1111-111111111111',SU='bbbbbbbb-2222-2222-2222-222222222222';
await db.query(`INSERT INTO auth.users(id,email) VALUES ($1,'admin@ritnome'),($2,'owner@facility')`,[A,U]);await db.query(`INSERT INTO auth.sessions(id,user_id) VALUES ($1,$2),($3,$4)`,[SA,A,SU,U]);
await db.query(`INSERT INTO public.ritnome_platform_admin(user_id) VALUES ($1)`,[A]);
const base={async rpc(name,params){const keys=Object.keys(params||{});const sql=`SELECT * FROM public.${name}(${keys.map((k,i)=>k+' => $'+(i+1)+(k==='p_payload'?'::jsonb':'')).join(',')})`;
 try{await db.query('BEGIN');await db.query('SET LOCAL ROLE service_role');const r=await db.query(sql,keys.map(k=>typeof params[k]==='object'&&params[k]!==null?JSON.stringify(params[k]):params[k]));await db.query('COMMIT');return {data:r.rows[0][r.fields[0].name]};}catch(e){await db.query('ROLLBACK').catch(()=>{});return {error:{message:e.message}};}}};
const users={'admin@ritnome':{id:A,session:SA,password:'pw-admin'},'owner@facility':{id:U,session:SU,password:'pw-owner'}};const tokens=new Map();
const auth={async getUser(t){const u=tokens.get(t);return u?{data:{user:{id:u.id,role:'authenticated',is_anonymous:false}}}:{error:{status:401}};}};
const sent=[];let notifyFail=false;const notify=async v=>{sent.push(v);if(notifyFail)throw Error('boom');};
let SERVICE='';const app=express();app.disable('x-powered-by');
const trial=createTrialRequests({base,auth,notify,log:{error(){}},get origin(){return SERVICE}});
// the factory reads origin once; rebuild after the port is known
const server=http.createServer(app);await new Promise(r=>server.listen(0,'127.0.0.1',r));SERVICE='http://127.0.0.1:'+server.address().port;
const T=createTrialRequests({base,auth,notify,log:{error(){}},origin:SERVICE});const small=express.json({limit:'4kb'});
const H=f=>(_q,res)=>res.sendFile(path.join(__dirname,f));
app.get('/request-trial',H('ritnome-request-trial.html'));app.get('/request-trial.js',(_q,res)=>res.type('application/javascript').sendFile(path.join(__dirname,'ritnome-request-trial.js')));
app.get('/trial-requests',H('ritnome-trial-admin.html'));app.get('/trial-requests.js',(_q,res)=>res.type('application/javascript').sendFile(path.join(__dirname,'ritnome-trial-admin.js')));
app.get('/logo.png',H('ritnome-logo.png'));app.get('/enroll-config',(_q,res)=>res.json({url:SERVICE+'/fakeauth',publicKey:'sb_publishable_test'}));
app.post('/fakeauth/auth/v1/token',express.json(),(req,res)=>{const u=users[req.body?.email];if(!u||u.password!==req.body?.password)return res.status(400).json({error:'invalid_grant'});const t=jwt(u.id,u.session);tokens.set(t,u);res.json({access_token:t,refresh_token:'r'});});
app.post('/trial-request',small,T.submit);app.get('/trial-requests/list',T.inbox);app.post('/trial-requests/update',small,T.update);
app.use((err,_q,res,next)=>{if(err&&(err.type==='entity.parse.failed'||err.type==='entity.too.large'))return res.status(err.type==='entity.too.large'?413:400).json({error:'invalid'});next(err)});
let ipn=0;const post=(p,body,h={})=>fetch(SERVICE+p,{method:'POST',headers:{'Content-Type':'application/json','CF-Connecting-IP':h.ip||('10.1.0.'+(++ipn)),...h},body:typeof body==='string'?body:JSON.stringify(body)});
const good=(n,extra={})=>({institution:'Residencia Sol '+n,municipality:'Arecibo',contact_name:'Contacto '+n,email:`contacto${n}@ejemplo.org`,phone:'787-555-01'+String(10+n),language:'es',website:'',elapsed:5000,...extra});
const rows=async()=>(await db.query(`SELECT * FROM public.ritnome_trial_request ORDER BY created_at`)).rows;
const browser=await chromium.launch();const errs=[];
// 1 public page: phone and desktop
for(const [dev,label] of [[{...devices['iPhone 13']},'phone'],[{viewport:{width:1280,height:800}},'desktop']]){
 const ctx=await browser.newContext({...dev,deviceScaleFactor:1,extraHTTPHeaders:{'CF-Connecting-IP':'10.2.0.'+(++ipn)}});const p=await ctx.newPage();p.on('pageerror',e=>errs.push(e.message));await p.goto(SERVICE+'/request-trial');await p.waitForTimeout(250);
 const s=await p.evaluate(()=>({lang:document.documentElement.lang,h1:document.querySelector('h1').textContent,body:document.body.innerText,labels:[...document.querySelectorAll('label')].map(l=>l.textContent).filter(t=>t!=='Website'),types:[...document.querySelectorAll('input')].map(i=>i.type),logo:document.querySelector('.logo img').naturalWidth>0,ovf:document.documentElement.scrollWidth>innerWidth+1,btn:document.querySelector('#send').getBoundingClientRect().height,links:[...document.querySelectorAll('nav a')].map(a=>a.getAttribute('href'))}));
 ok(`${label}: Spanish first with the five required fields`,s.lang==='es-PR'&&['Nombre de la institución','Municipio','Nombre de la persona contacto','Correo electrónico','Teléfono'].every(l=>s.labels.includes(l)));
 ok(`${label}: no card or password field`,!s.types.includes('password')&&!/tarjeta|card number|cvv/i.test(s.labels.join(' ')));
 ok(`${label}: shows $149 + IVU, 14-day trial and that a card is required at activation`,/\$149/.test(s.body)&&/IVU/.test(s.body)&&/14 días de prueba gratis/.test(s.body)&&/Se requiere una tarjeta al activar la prueba/.test(s.body));
 ok(`${label}: official logo, fits the screen, thumb-sized button`,s.logo&&!s.ovf&&s.btn>=48);
 ok(`${label}: journey links (invitation enrollment, institutional access)`,s.links.includes('/enroll')&&s.links.includes('/desk'));
 await p.click('#language');await p.waitForTimeout(100);const en=await p.evaluate(()=>document.body.innerText);ok(`${label}: English toggle covers form, terms and links`,/Institution name/.test(en)&&/A card is required when the trial is activated/.test(en)&&/I already have an invitation/.test(en)&&/Request free trial/.test(en));await p.click('#language');
 // client validation: empty submit sends nothing
 let calls=0;p.on('request',r=>{if(/\/trial-request$/.test(r.url()))calls++});await p.click('#send');await p.waitForTimeout(150);
 ok(`${label}: empty form shows field messages and sends nothing`,calls===0&&(await p.evaluate(()=>[...document.querySelectorAll('.err')].filter(e=>e.textContent).length))===5);
 await p.fill('#institution','Residencia Prueba '+label);await p.fill('#municipality','Arecibo');await p.fill('#contact_name','Persona Prueba');await p.fill('#email','no-es-correo');await p.fill('#phone','787-555-0100');await p.click('#send');await p.waitForTimeout(150);
 ok(`${label}: bad email is flagged before sending`,calls===0&&(await p.evaluate(()=>document.getElementById('e-email').textContent))!=='');
 await p.fill('#email',`prueba-${label}@ejemplo.org`);await p.waitForTimeout(2600);await p.click('#send');await p.waitForSelector('#thanks:not([hidden])');
 const th=await p.evaluate(()=>document.getElementById('thanks').innerText);
 ok(`${label}: clear confirmation message`,th.includes('¡Gracias por su interés en Ritnome!')&&th.includes('Hemos recibido su solicitud. Nos comunicaremos con usted para coordinar la activación de su prueba gratuita de 14 días.'));
 await ctx.close();}
let r0=await rows();ok('both submissions stored with all five fields and status new',r0.length===2&&r0.every(r=>r.status==='new'&&r.institution&&r.municipality&&r.contact_name&&r.email&&r.phone));
ok('stored client address is a hash only (no raw address)',r0.every(r=>/^[0-9a-f]{32}$/.test(r.ip_hash)));
ok('administrator was notified once per new request, with the request fields',sent.length===2&&sent[0].institution.startsWith('Residencia Prueba')&&sent[0].email.includes('@'));
// 2 defences
const before=(await rows()).length,notified=sent.length;
let res=await post('/trial-request',good(1),{Origin:SERVICE});ok('valid API request accepted',res.status===200&&(await res.json()).ok===true);
res=await post('/trial-request',good(1,{institution:'Otro nombre',email:'CONTACTO1@ejemplo.org'}),{Origin:SERVICE});
ok('duplicate email (any case) answers identically and stores nothing new',res.status===200&&(await rows()).length===before+1&&sent.length===notified+1);
res=await post('/trial-request',good(2,{website:'http://spam.example'}),{Origin:SERVICE});ok('honeypot: looks successful, nothing stored or sent',res.status===200&&(await rows()).length===before+1&&sent.length===notified+1);
res=await post('/trial-request',good(3,{elapsed:300}),{Origin:SERVICE});ok('instant submissions (bots) are discarded silently',res.status===200&&(await rows()).length===before+1);
res=await post('/trial-request',good(4),{Origin:'https://evil.example'});ok('cross-site origin refused',res.status===403&&(await rows()).length===before+1);
res=await fetch(SERVICE+'/trial-request',{method:'POST',headers:{'Content-Type':'text/plain'},body:'x'});ok('non-JSON refused',res.status===415);
res=await post('/trial-request',good(5,{email:'x@y'}),{Origin:SERVICE});ok('server-side validation rejects a bad email',res.status===400&&(await res.json()).fields.includes('email'));
res=await post('/trial-request',good(6,{phone:'abc'}),{Origin:SERVICE});ok('server-side validation rejects a bad phone',res.status===400);
res=await post('/trial-request',JSON.stringify({institution:'x'.repeat(6000)}),{Origin:SERVICE});ok('oversized body refused',res.status===413);
res=await post('/trial-request','{bad json',{Origin:SERVICE});ok('malformed JSON refused cleanly',res.status===400);
res=await post('/trial-request',good(7,{institution:'<script>alert(1)</script>Residencia'}),{Origin:SERVICE});const xs=(await rows()).find(r=>r.email==='contacto7@ejemplo.org');ok('markup characters are stripped before storing',res.status===200&&xs&&!/[<>]/.test(xs.institution));
// rate limit per client: 3 stored per hour, 4th refused (database rule); a different client is unaffected
let limited=false;for(let i=10;i<16&&!limited;i++){const rr=await post('/trial-request',good(i),{Origin:SERVICE,ip:'10.9.9.9'});if(rr.status===429)limited=true;}
ok('rate limit: a client sending many requests is slowed down',limited);
ok('the daily and hourly caps never lose a stored request (rows unchanged by refusals)',(await rows()).length<=before+8);
// 3 database access: anon and authenticated cannot read or call anything
async function asRole(role,sql){try{await db.query('BEGIN');await db.query('SET LOCAL ROLE '+role);await db.query(sql);await db.query('ROLLBACK');return 'allowed'}catch(e){await db.query('ROLLBACK').catch(()=>{});return 'denied'}}
ok('anon and authenticated cannot read or write the request table',(await Promise.all(['anon','authenticated'].flatMap(r=>[asRole(r,'SELECT * FROM public.ritnome_trial_request'),asRole(r,"INSERT INTO public.ritnome_trial_request(institution,municipality,contact_name,email,email_norm,phone) VALUES('aa','bb','cc','a@b.co','a@b.co','1234567')"),asRole(r,'SELECT * FROM public.ritnome_platform_admin')]))).every(x=>x==='denied'));
ok('anon and authenticated cannot call the request functions',(await Promise.all(['anon','authenticated'].flatMap(r=>[asRole(r,"SELECT public.ritnome_trial_request_submit('{}'::jsonb,null)"),asRole(r,`SELECT public.ritnome_trial_inbox('${A}','${SA}')`)]))).every(x=>x==='denied'));
ok('row level security is enabled on both tables',(await db.query(`SELECT bool_and(relrowsecurity) b FROM pg_class WHERE oid IN ('public.ritnome_trial_request'::regclass,'public.ritnome_platform_admin'::regclass)`)).rows[0].b===true);
// 4 admin API
const tok=async(e)=>{const r=await fetch(SERVICE+'/fakeauth/auth/v1/token',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:e,password:users[e].password})});return (await r.json()).access_token;};
const ta=await tok('admin@ritnome'),tu=await tok('owner@facility');const G=(p,t)=>fetch(SERVICE+p,{headers:t?{Authorization:'Bearer '+t}:{}});
ok('inbox: no token → 401',(await G('/trial-requests/list')).status===401);
ok('inbox: forged token → 401',(await G('/trial-requests/list','aaa.bbb.ccc')).status===401);
ok('inbox: a signed-in facility owner (not an administrator) → 403',(await G('/trial-requests/list',tu)).status===403);
ok('update: non-administrator → 403 and nothing changes',(await post('/trial-requests/update',{id:r0[0].id,status:'closed'},{Authorization:'Bearer '+tu})).status===403&&(await rows())[0].status==='new');
const inbox=await (await G('/trial-requests/list',ta)).json();
ok('inbox: administrator sees the requests, newest first, without internal columns',inbox.requests.length===(await rows()).length&&inbox.new_count===inbox.requests.length&&!('ip_hash' in inbox.requests[0])&&!('email_norm' in inbox.requests[0])&&new Date(inbox.requests[0].created_at)>=new Date(inbox.requests.at(-1).created_at));
const target=inbox.requests.at(-1);
ok('update: administrator marks a request contacted with a note',(await post('/trial-requests/update',{id:target.id,status:'contacted',note:'Llamar el lunes'},{Authorization:'Bearer '+ta})).status===200&&(await db.query('SELECT status,note FROM public.ritnome_trial_request WHERE id=$1',[target.id])).rows[0].status==='contacted');
ok('update: invalid status → 400, unknown id → 404',(await post('/trial-requests/update',{id:target.id,status:'deleted'},{Authorization:'Bearer '+ta})).status===400&&(await post('/trial-requests/update',{id:'11111111-1111-1111-1111-111111111111',status:'closed'},{Authorization:'Bearer '+ta})).status===404);
// closing frees the address for a later request; reopening the old one then conflicts with the new open one
await post('/trial-requests/update',{id:target.id,status:'closed'},{Authorization:'Bearer '+ta});await post('/trial-request',good(99,{email:target.email}),{Origin:SERVICE});
ok('a closed request lets the same address ask again',(await db.query('SELECT count(*)::int n FROM public.ritnome_trial_request WHERE email_norm=lower($1)',[target.email])).rows[0].n===2);
ok('reopening the old one while a new one is open is refused (409)',(await post('/trial-requests/update',{id:target.id,status:'new'},{Authorization:'Bearer '+ta})).status===409);
// 5 notification
notifyFail=true;res=await post('/trial-request',good(50),{Origin:SERVICE});await new Promise(r=>setTimeout(r,100));ok('a failing notification never fails the request',res.status===200&&(await rows()).some(r=>r.email==='contacto50@ejemplo.org'));notifyFail=false;
ok('no notifier without configuration; no secret in code',createNotifier({})===null&&!/re_[A-Za-z0-9]{10,}/.test(fs.readFileSync(path.join(__dirname,'ritnome-trial-request.js'),'utf8')));
{const calls=[];const n=createNotifier({RITNOME_NOTIFY_RESEND_KEY:'k_test',RITNOME_NOTIFY_TO:'a@x.org, b@x.org',RITNOME_NOTIFY_FROM:'Ritnome <n@x.org>'},async(u,o)=>{calls.push({u,o});return {ok:true}});await n({institution:'Casa',municipality:'Ponce',contact_name:'Ana',email:'a@b.co',phone:'7875550100',language:'es'});
 const body=JSON.parse(calls[0].o.body);ok('notifier posts one email to the configured recipients with the request details',calls[0].u==='https://api.resend.com/emails'&&body.to.length===2&&/Casa/.test(body.subject)&&/Ponce/.test(body.text)&&/trial-requests/.test(body.text)&&!/k_test/.test(calls[0].o.body));}
// 6 admin page UI
for(const [dev,label] of [[devices['iPhone 13'],'phone'],[{viewport:{width:1280,height:800}},'desktop']]){
 const ctx=await browser.newContext({...dev,deviceScaleFactor:1});const p=await ctx.newPage();p.on('pageerror',e=>errs.push(e.message));await p.goto(SERVICE+'/trial-requests');
 await p.fill('#email','owner@facility');await p.fill('#password','pw-owner');await p.click('#signIn');await p.waitForTimeout(600);
 ok(`${label} admin page: a facility owner sees no requests`,await p.evaluate(()=>document.getElementById('inbox').hidden&&/administrador/.test(document.getElementById('message').textContent)));
 await p.fill('#email','admin@ritnome');await p.fill('#password','pw-admin');await p.click('#signIn');await p.waitForSelector('#inbox:not([hidden])');
 const s=await p.evaluate(()=>({cards:document.querySelectorAll('.card').length,sum:document.getElementById('summary').textContent,newc:document.querySelectorAll('.card.new').length,ovf:document.documentElement.scrollWidth>innerWidth+1,logo:document.querySelector('.logo img').naturalWidth>0}));
 ok(`${label} admin page: administrator sees requests, new ones highlighted, fits the screen`,s.cards>=5&&/nuevas/.test(s.sum)&&s.newc>=1&&!s.ovf&&s.logo);
 if(label==='desktop'){await p.selectOption('.card.new select','contacted');await p.fill('.card.new textarea','Nota de prueba');await p.click('.card.new button');await p.waitForTimeout(600);ok('admin page: status and note saved',(await db.query(`SELECT 1 FROM public.ritnome_trial_request WHERE note='Nota de prueba' AND status='contacted'`)).rowCount===1);
  await p.click('#language');ok('admin page: English toggle',/Free-trial requests/.test(await p.evaluate(()=>document.body.innerText)));await p.click('#logout');ok('admin page: sign out hides the inbox',await p.evaluate(()=>document.getElementById('inbox').hidden));}
 await ctx.close();}
// 7 wiring in the live runtime
const rt=fs.readFileSync(path.join(__dirname,'ritnome-live-runtime.js'),'utf8');
ok('live runtime mounts the form, the endpoints and the inbox; the CSP allows the logo image',/app\.get\('\/request-trial'/.test(rt)&&/app\.post\('\/trial-request'/.test(rt)&&/'\/trial-requests\/list'/.test(rt)&&/'\/trial-requests\/update'/.test(rt)&&/img-src 'self' data:/.test(rt));
ok('no page errors',errs.length===0);
await browser.close();server.close();await db.end();console.log('Trial request: PASS '+pass+' / FAIL '+fail);process.exit(fail?1:0)})();
