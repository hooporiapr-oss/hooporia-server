// Ritnome Zona (ritnome.com/zona.html): layouts, modes, tempo selection and disclosure, explicit measured-rhythm use,
// audio sync, pause/rest/finish, partial sessions, exactly-once participation reporting (never a personal BPM),
// Ritnome-only storage/network, language and responsive layouts. Env: RITNOME_BPM_DIR. Optional RITNOME_OUT (screenshots).
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {chromium}=require('playwright');const express=require('express');
const BPM=process.env.RITNOME_BPM_DIR;assert.ok(BPM&&fs.existsSync(path.join(BPM,'zona.html')),'RITNOME_BPM_DIR with zona.html');
const OUT=process.env.RITNOME_OUT||'';
let pass=0,fail=0;const ok=(c,n)=>{if(c){pass++;console.log('✔ '+n)}else{fail++;console.log('✘ FAIL '+n)}};
const STUB=`(function(){var calls=window.__calls=[];window.__pb=[];var api={mode:'active',active:true,handlesEnabled:true,handle:'h1',collect:null,
 start:function(o){calls.push(['start',o]);return true},checkpoint:function(p){calls.push(['checkpoint',Object.assign({},api.collect&&api.collect(),p)]);return true},
 progress:function(p){calls.push(['progress',JSON.parse(JSON.stringify(p))]);return true},end:function(p){calls.push(['end',p]);return true},on:function(){},
 personalBpm:function(){window.__pb.push(api.handle);var v=(window.__measured||{})[api.handle];return Promise.resolve(v==null?null:{bpm:v,at:'2026-11-28',handle:api.handle})}};
 window.RitnomeInstitutional=api;setTimeout(function(){document.dispatchEvent(new CustomEvent('ritnome:ready'))},30)})();`;
(async()=>{
 const app=express();app.use(express.static(BPM));const srv=app.listen(0);const base='http://127.0.0.1:'+srv.address().port;
 const browser=await chromium.launch();const errs=[];
 async function open(o={}){
  const ctx=await browser.newContext({viewport:o.vp||{width:820,height:1180},hasTouch:true,deviceScaleFactor:1});const net=[];
  await ctx.route(/^https?:\/\//,async r=>{const u=new URL(r.request().url());
   if(u.origin===base)return r.continue();
   if(u.href==='https://institutional.ritnome.com/ritnome-institutional.js')return r.fulfill({contentType:'application/javascript',body:STUB});
   if(/^fonts\.(googleapis|gstatic)\.com$/.test(u.host))return r.abort();net.push(u.href);return r.abort();});
  await ctx.addInitScript(()=>{window.ZONA_TEST_TIMING={next:150,ok:150};window.__beats=[];window.__audio=[];
   const AC=window.AudioContext;window.__acCreated=0;window.AudioContext=function(){window.__acCreated++;return new AC()};});
  if(o.lang)await ctx.addInitScript(l=>{try{localStorage.setItem('ritnome-bpm-lang',l)}catch(e){}},o.lang);
  if(o.measured)await ctx.addInitScript(m=>{window.__measured=m},o.measured);
  const p=await ctx.newPage();p.on('pageerror',e=>errs.push(e.message));
  await p.goto(base+'/zona.html'+(o.inst?'#rl='+'A'.repeat(43):''));await p.waitForTimeout(300);return {ctx,p,net};
 }
 const st=p=>p.evaluate(()=>ZONA.state());
 const touchLit=p=>p.evaluate(()=>{const z=document.querySelector('#board .zone.on');if(!z)return false;const r=z.getBoundingClientRect();z.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,cancelable:true,clientX:r.left+r.width/2,clientY:r.top+r.height/2,pointerType:'touch'}));return true});
 const touchOther=p=>p.evaluate(()=>{const z=document.querySelector('#board .zone:not(.on)');const r=z.getBoundingClientRect();z.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,cancelable:true,clientX:r.left+5,clientY:r.top+5,pointerType:'touch'}))});
 const waitLit=p=>p.waitForFunction(()=>{const g=ZONA.state();return g&&(g.state==='done'||g.state==='rest'||!!document.querySelector('#board .zone.on'))},null,{timeout:8000});
 async function playOwn(p,k){for(let i=0;i<k;i++){await waitLit(p);const s=await st(p);if(s.state==='rest'){await p.click('#restGo');await waitLit(p)}if((await st(p)).state==='done')break;await touchLit(p);await p.waitForFunction(()=>!document.querySelector('#board .zone.on')||ZONA.state().state==='done')}}
 const calls=p=>p.evaluate(()=>window.__calls||[]);
 const noPersonal=c=>c.every(x=>!JSON.stringify(x[1]||{}).includes('personal_bpm'));

 // ── 1. defaults, layouts, visual cue, practice, own pace, completion report
 {const {p,ctx,net}=await open({inst:true});
  const d=await p.evaluate(()=>({z:document.querySelector('[data-z="4"]').getAttribute('aria-pressed'),n:document.querySelector('[data-n="10"]').getAttribute('aria-pressed'),m:document.querySelector('[data-m="own"]').getAttribute('aria-pressed'),
   a:document.querySelector('[data-a="off"]').getAttribute('aria-pressed'),t:ZONA.tempo(),src:document.getElementById('tSrc').textContent,title:document.getElementById('tTitle').textContent}));
  ok(d.z==='true'&&d.n==='true'&&d.m==='true'&&d.a==='true','defaults: 4 zones, 10 targets, "A tu ritmo", percussion off');
  ok(d.t.value===60&&d.t.source==='facilitator'&&/elegido por el facilitador/.test(d.src)&&/Tempo de juego \(seleccionado\)/.test(d.title),'tempo 60 BPM, labelled as the selected playback tempo chosen by the facilitator');
  if(OUT)await p.screenshot({path:path.join(OUT,'zona-intro-tablet.png')});
  await p.click('#startBtn');
  const z=await p.evaluate(()=>{const on=document.querySelector('#board .zone.on'),cs=getComputedStyle(on);return {n:document.querySelectorAll('#board .zone').length,sym:on.querySelector('.sym').textContent,symVis:getComputedStyle(on.querySelector('.sym')).visibility,lbl:on.querySelector('.lbl').textContent,bg:cs.backgroundColor,anim:cs.animationName,tag:document.getElementById('tag').textContent}});
  ok(z.n===4&&z.sym==='★'&&z.symVis==='visible'&&z.lbl==='Toca','active zone: golden with a visible star symbol and the word "Toca" (not colour alone)');
  ok(z.bg==='rgb(255, 215, 0)'&&z.anim==='none','active zone is gold (no red), no animation or flashing');
  ok(z.tag==='Práctica','first target is the practice');
  await p.waitForTimeout(2500);ok(await p.evaluate(()=>!!document.querySelector('#board .zone.on')),'"A tu ritmo": the zone waits (still lit after 2.5 s)');
  await touchOther(p);
  const h=await p.evaluate(()=>({m:document.getElementById('pmsg').textContent,t:ZONA.state().touched,lit:!!document.querySelector('#board .zone.on')}));
  ok(/otra zona/.test(h.m)&&h.t===0&&h.lit,'touching another zone: a gentle hint, no penalty, the golden zone keeps waiting');
  await touchLit(p);await p.waitForTimeout(80);
  ok(await p.evaluate(()=>ZONA.state().practiceDone&&ZONA.state().touched===0&&/Muy bien/.test(document.getElementById('pmsg').textContent)),'practice touch: positive message, not counted');
  await playOwn(p,10);await p.waitForFunction(()=>ZONA.state().state==='done');
  const r=await p.evaluate(()=>({big:document.getElementById('rBig').textContent,unit:document.getElementById('rUnit').textContent,expl:document.getElementById('rExpl').textContent,txt:document.body.innerText,g:ZONA.state()}));
  ok(r.big==='10'&&/de 10/.test(r.unit)&&/no mide tu ritmo personal/.test(r.expl),'result: 10 zones touched out of 10; says Zona does not measure a personal rhythm');
  ok(!/fallo|tarde|−1|puntos negativos|perdiste|eliminad/i.test(r.txt),'no punitive wording anywhere on the result');
  let c=await calls(p);const cps=c.filter(x=>x[0]==='checkpoint'),prs=c.filter(x=>x[0]==='progress');
  ok(c[0][0]==='start'&&cps.length===1&&cps[0][1].games_completed===1&&prs.length===1,'completed game reported exactly once (games_completed 1, one progress)');
  const pg=prs[0][1];
  ok(pg.setting==='zona-4z-ritmo-v1'&&pg.result.protocol==='zona-v1'&&pg.result.status==='complete'&&pg.result.mode==='own-pace'&&pg.result.zones===4&&pg.result.targets_planned===10&&pg.result.targets_touched===10&&pg.result.tempo===60&&pg.result.tempo_source==='facilitator'&&pg.result.audio===false&&typeof pg.result.duration_s==='number'&&typeof pg.minutes==='number','progress: protocol, mode, zones, targets, tempo, tempo source, audio, duration');
  ok(noPersonal(c)&&cps[0][1].group_bpm===undefined,'no personal_bpm in any report; no tempo sent when it was not used (own pace, no percussion)');
  ok(cps[0][1].interactions===12,'interactions = actual game touches only (1 hint + 1 practice + 10 targets = 12)');
  await p.click('#langBtn');await p.click('#langBtn');await p.evaluate(()=>dispatchEvent(new PageTransitionEvent('pagehide')));
  c=await calls(p);ok(c.filter(x=>x[0]==='progress').length===1,'re-render and leaving after completion do not report again');
  ok(await p.evaluate(()=>window.__acCreated===0),'percussion off: no audio engine started');
  const keys=await p.evaluate(()=>Object.keys(localStorage));ok(keys.every(k=>['ritnome-bpm-lang','ritnome-zona'].includes(k)),'only Ritnome storage keys ('+keys.join(', ')+')');
  ok(net.length===0,'no request to any other host: no athlete database, no vreaction.com');
  if(OUT)await p.screenshot({path:path.join(OUT,'zona-result-tablet.png')});
  await ctx.close();}

 // ── 2. layouts 2 and 5, 25 targets
 for(const zn of [2,5]){const {p,ctx}=await open({vp:{width:390,height:844}});
  await p.click('[data-z="'+zn+'"]');await p.click('#startBtn');
  const n=await p.evaluate(()=>document.querySelectorAll('#board .zone').length);ok(n===zn,zn+' zones laid out');
  if(OUT)await p.screenshot({path:path.join(OUT,'zona-play-'+zn+'z-phone.png')});
  await ctx.close();}
 {const {p,ctx}=await open({inst:true});await p.click('[data-n="25"]');await p.click('[data-z="5"]');await p.click('#startBtn');await waitLit(p);await touchLit(p);await playOwn(p,25);await p.waitForFunction(()=>ZONA.state().state==='done');
  const pg=(await calls(p)).filter(x=>x[0]==='progress')[0][1];ok(pg.setting==='zona-5z-ritmo-v1'&&pg.result.targets_planned===25&&pg.result.targets_touched===25,'5 zones, 25 targets: completed and reported');await ctx.close();}

 // ── 3. on the beat at 120 BPM with percussion: beat timing, audio-visual sync, untouched targets pass
 {const {p,ctx}=await open({inst:true});
  await p.click('[data-m="beat"]');await p.click('#tUp');for(let i=0;i<11;i++)await p.click('#tUp');
  ok(await p.evaluate(()=>ZONA.tempo().value===120&&ZONA.tempo().source==='adjusted'&&document.getElementById('tUp').disabled),'tempo adjustable up to 120 BPM (stops there), source "ajustado a mano"');
  await p.click('[data-a="on"]');await p.click('#startBtn');await waitLit(p);await touchLit(p);
  // touch every other target
  for(let i=0;i<20&&(await st(p)).state!=='done';i++){const s=await st(p);if(s.state==='rest'){await p.click('#restGo');continue}if(s.shown%2===1)await touchLit(p);await p.waitForTimeout(250)}
  await p.waitForFunction(()=>ZONA.state().state==='done',null,{timeout:15000});
  const b=await p.evaluate(()=>({beats:window.__beats,audio:window.__audio,g:ZONA.state()}));
  const gaps=[];for(let i=1;i<b.beats.length;i++){const d=b.beats[i].due-b.beats[i-1].due;if(d<600)gaps.push(d)}
  ok(gaps.length>=5&&gaps.every(d=>Math.abs(d-500)<1),'targets change every 500 ms at 120 BPM (beat clock exact; '+gaps.length+' intervals)');
  const late=b.beats.map(x=>x.visual-x.due);ok(Math.max(...late)<30,'each target appears within 30 ms of its beat (max '+Math.max(...late).toFixed(1)+' ms)');
  const off=b.beats.map(x=>Math.min(...b.audio.map(a=>Math.abs(a.perf-x.due))));
  ok(b.audio.length>0&&Math.max(...off)<2,'percussion hits are scheduled on the same beat times as the visual targets (max offset '+Math.max(...off).toFixed(2)+' ms)');
  ok(b.g.shown===10&&b.g.touched>=3&&b.g.touched<10,'untouched targets simply pass: game completes with '+b.g.touched+' of 10 touched');
  const c=await calls(p),cp=c.filter(x=>x[0]==='checkpoint')[0][1],pg=c.filter(x=>x[0]==='progress')[0][1];
  ok(pg.setting==='zona-4z-compas-v1'&&pg.result.mode==='on-beat'&&pg.result.tempo===120&&pg.result.tempo_source==='adjusted'&&pg.result.audio===true&&cp.group_bpm===120&&noPersonal(c),'on-beat report: selected tempo as the activity tempo (group_bpm 120), never a personal BPM');
  ok(await p.evaluate(()=>!window.__groove),'percussion stops at the end');
  await ctx.close();}

 // ── 4. tempo range and measured rhythm: explicit only, disclosed, never inherited
 {const {p,ctx}=await open({inst:true,measured:{h1:75,h2:140}});
  for(let i=0;i<6;i++)await p.click('#tDown');
  ok(await p.evaluate(()=>ZONA.tempo().value===30&&document.getElementById('tDown').disabled),'tempo adjustable down to 30 BPM (stops there)');
  ok(await p.evaluate(()=>window.__pb.length===0&&!document.getElementById('useMeasured').hidden),'measured rhythm is never fetched automatically; the button is offered when a participant is selected');
  await p.click('#useMeasured');await p.waitForTimeout(100);
  let t=await p.evaluate(()=>({t:ZONA.tempo(),d:document.getElementById('tDisclose').textContent,src:document.getElementById('tSrc').textContent}));
  ok(t.t.value===75&&t.t.source==='measured'&&t.t.measured===75&&/Ritmo personal medido: 75 BPM\. Tempo de juego: 75 BPM/.test(t.d)&&/ritmo personal medido/.test(t.src),'explicit use: tempo 75 from the measured rhythm, both values disclosed');
  await p.click('#tUp');t=await p.evaluate(()=>({t:ZONA.tempo(),d:document.getElementById('tDisclose').textContent}));
  ok(t.t.value===80&&t.t.source==='adjusted'&&/medido: 75 BPM\. Tempo de juego: 80 BPM\. El tempo de juego es distinto/.test(t.d),'adjusted after selecting: the page discloses that the playback tempo (80) differs from the measured rhythm (75)');
  // another participant at the station
  await p.evaluate(()=>{window.RitnomeInstitutional.handle='h2';document.dispatchEvent(new CustomEvent('ritnome:handle'))});
  t=await p.evaluate(()=>({t:ZONA.tempo(),d:document.getElementById('tDisclose').textContent}));
  ok(t.t.value===60&&t.t.source==='facilitator'&&t.t.measured===null&&/Cambió el participante/.test(t.d),'participant changed: the previous participant\'s rhythm is dropped, tempo back to 60 (facilitator), disclosed');
  await p.click('#useMeasured');await p.waitForTimeout(100);t=await p.evaluate(()=>({t:ZONA.tempo(),d:document.getElementById('tDisclose').textContent}));
  ok(t.t.value===120&&t.t.measured===140&&/Ritmo personal medido: 140 BPM\. Tempo de juego: 120 BPM\. El tempo de juego es distinto/.test(t.d)&&/30 a 120/.test(t.d),'measured 140 is played at 120 (the range limit) and the difference is disclosed; the measured value is not changed');
  await p.click('#startBtn');await waitLit(p);await touchLit(p);await playOwn(p,10);await p.waitForFunction(()=>ZONA.state().state==='done');
  const pg=(await calls(p)).filter(x=>x[0]==='progress')[0][1];
  ok(pg.result.tempo===120&&pg.result.tempo_source==='measured'&&pg.personal_bpm===undefined,'report: tempo 120 with source "measured", still no personal_bpm');
  await ctx.close();}
 {const {p,ctx}=await open({inst:true,measured:{}});await p.click('#useMeasured');await p.waitForTimeout(100);
  ok(await p.evaluate(()=>ZONA.tempo().value===60&&/aún no tiene un ritmo personal medido/.test(document.getElementById('tDisclose').textContent)),'no measured rhythm yet: says so, tempo stays 60');await ctx.close();}
 {const {p,ctx}=await open();ok(await p.evaluate(()=>document.getElementById('useMeasured').hidden),'public page (no station participant): no measured-rhythm option');await ctx.close();}

 // ── 5. pause, rest, finish, partial and participation
 {const {p,ctx}=await open({inst:true});
  await p.click('#startBtn');await waitLit(p);await touchLit(p);await playOwn(p,2);await waitLit(p);
  const before=await p.evaluate(()=>ZONA.state().lit);await p.click('#pauseBtn');
  ok(await p.evaluate(()=>ZONA.state().paused&&!document.getElementById('pauseOv').hidden),'pause shows the pause screen');
  await p.waitForTimeout(800);await p.click('#resumeBtn');
  ok(await p.evaluate(b=>ZONA.state().lit===b&&!!document.querySelector('#board .zone.on'),before),'resume: the same golden zone is still waiting');
  await playOwn(p,3);await p.waitForFunction(()=>ZONA.state().state==='rest');
  ok(await p.evaluate(()=>!document.getElementById('restOv').hidden&&/mitad/.test(document.getElementById('rsP').textContent)),'optional rest at halfway (no timer)');
  await p.click('#rsFinish');
  const r=await p.evaluate(()=>({g:ZONA.state(),t:document.getElementById('rTitle').textContent,b:document.getElementById('rBadge').textContent}));
  ok(r.g.result.status==='partial'&&r.t==='Sesión parcial'&&r.b==='5 de 10 objetivos','finish anytime: partial session shown (5 of 10)');
  let c=await calls(p);const pg=c.filter(x=>x[0]==='progress');
  ok(pg.length===1&&pg[0][1].result.status==='partial'&&pg[0][1].result.targets_touched===5&&c.filter(x=>x[0]==='checkpoint').every(x=>x[1].games_completed===0),'partial reported once as partial; not a completed game');
  await p.click('#againBtn');await p.evaluate(()=>{dispatchEvent(new PageTransitionEvent('pagehide'));dispatchEvent(new PageTransitionEvent('pagehide'))});
  c=await calls(p);const last=c.filter(x=>x[0]==='progress');
  ok(last.length===2&&last[1][1].result.status==='participation','leaving before touching any target: reported once as participation');
  ok(noPersonal(c),'no personal_bpm in any partial or participation report');
  await ctx.close();}

 // ── 6. language, branding, source
 {const {p,ctx}=await open({lang:'en'});
  const tx=await p.evaluate(()=>document.body.innerText);
  ok(/Touch the golden zone/.test(tx)&&/At your pace/.test(tx)&&/On the beat/.test(tx)&&/Playback tempo \(selected\)/.test(tx)&&/chosen by the facilitator/.test(tx),'complete English');
  ok(!/Toca|zonas|Tempo de juego|Empezar|Apagada/.test(tx),'no Spanish left on the English screen');
  await p.click('#startBtn');ok(await p.evaluate(()=>document.getElementById('tag').textContent==='Practice'&&document.querySelector('.zone.on .lbl').textContent==='Touch'),'English play screen');
  await ctx.close();
  const src=fs.readFileSync(path.join(BPM,'zona.html'),'utf8');
  ok(!/vreaction|Reaction Velocity|mobile-hub|supabase|sdaphocu|jugador\.js|movil\.js|rv-|rs-lang|personal_bpm/.test(src),'no athlete branding, navigation, files, storage keys, database or personal_bpm field in the page');
  ok(!/#ff1e3c|#ff6b6b|#f00\b|\bred\b|rgb\(255, ?(0|30|107)/i.test(src),'no red signals (reserved for Zona Roja)');
  ok(!/countdown|cuenta regresiva|@keyframes/i.test(src),'no countdown, no keyframe animation');}

 // ── 7. layouts
 for(const [name,vp] of [['phone',{width:390,height:844}],['small-phone',{width:360,height:640}],['phone-landscape',{width:844,height:390}],['tablet',{width:820,height:1180}],['desktop',{width:1280,height:800}]]){
  const {p,ctx}=await open({vp});
  const a=await p.evaluate(()=>({hs:document.documentElement.scrollWidth<=innerWidth,btn:[...document.querySelectorAll('#intro button,header button')].filter(b=>!b.hidden).every(b=>b.getBoundingClientRect().height>=48),
   font:Math.min(...[...document.querySelectorAll('#intro *')].filter(e=>e.children.length===0&&e.textContent.trim()&&e.offsetParent).map(e=>parseFloat(getComputedStyle(e).fontSize)))}));
  await p.click('#startBtn');await waitLit(p);
  const b=await p.evaluate(()=>{const zs=[...document.querySelectorAll('#board .zone')].map(z=>z.getBoundingClientRect()),pb=document.getElementById('pauseBtn').getBoundingClientRect(),fb=document.getElementById('finishBtn').getBoundingClientRect();
   return {min:Math.min(...zs.map(r=>Math.min(r.width,r.height))),inView:zs.every(r=>r.top>=0&&r.bottom<=innerHeight+1),ctl:pb.bottom<=innerHeight&&fb.bottom<=innerHeight&&pb.height>=56,hs:document.documentElement.scrollWidth<=innerWidth}});
  if(OUT)await p.screenshot({path:path.join(OUT,'zona-play-'+name+'.png')});
  const need=name==='phone-landscape'?70:120;
  ok(a.hs&&a.btn&&a.font>=17,name+': start screen: no sideways scroll, buttons ≥48 px, text ≥17 px (min '+a.font+')');
  ok(b.min>=need&&b.inView&&b.ctl&&b.hs,name+': 4 zones each ≥'+need+' px (min '+Math.round(b.min)+'), all on screen, Pause/Finish ≥56 px visible');
  await ctx.close();}

 // ── 8. public mode works without the institutional connection
 {const {p,ctx,net}=await open();await p.click('#startBtn');await waitLit(p);await touchLit(p);await playOwn(p,10);await p.waitForFunction(()=>ZONA.state().state==='done');
  ok(await p.evaluate(()=>!window.__calls&&!window.RitnomeInstitutional)&&net.length===0,'public mode: no institutional script, no network, result shown');await ctx.close();}

 ok(errs.length===0,'no page errors '+errs.join(' | '));
 await browser.close();srv.close();
 console.log('Zona suite: PASS '+pass+' / FAIL '+fail);process.exit(fail?1:0);
})().catch(e=>{console.error('✘ '+(e.stack||e.message));process.exit(1)});
