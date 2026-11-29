// Ritnome Reaction Speed (ritnome.com/reaction-speed.html): timing, median, exclusions, pause/rest, partial sessions,
// exactly-once reporting, protocol isolation, audio, language, Ritnome-only storage/network, responsive layouts.
// Env: RITNOME_BPM_DIR (ritnome-bpm checkout). Optional RITNOME_OUT for screenshots.
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {chromium}=require('playwright');const express=require('express');
const BPM=process.env.RITNOME_BPM_DIR;assert.ok(BPM&&fs.existsSync(path.join(BPM,'reaction-speed.html')),'RITNOME_BPM_DIR with reaction-speed.html');
const OUT=process.env.RITNOME_OUT||'';
let pass=0,fail=0;const ok=(c,n)=>{if(c){pass++;console.log('✔ '+n)}else{fail++;console.log('✘ FAIL '+n)}};
// stand-in for the institutional script: records every call the page makes (handles on, so progress is accepted)
const STUB=`(function(){var calls=window.__calls=[];var api={mode:'active',active:true,handlesEnabled:true,handle:'h1',collect:null,
 start:function(o){calls.push(['start',o]);return true},checkpoint:function(p){calls.push(['checkpoint',Object.assign({},api.collect&&api.collect(),p)]);return true},
 progress:function(p){calls.push(['progress',JSON.parse(JSON.stringify(p))]);return true},end:function(p){calls.push(['end',p]);return true},on:function(){}};
 window.RitnomeInstitutional=api;setTimeout(function(){document.dispatchEvent(new CustomEvent('ritnome:ready'))},30)})();`;
const FAST={foreMin:400,foreMax:700,feedback:250};
(async()=>{
 const app=express();app.use(express.static(BPM));const srv=app.listen(0);const base='http://127.0.0.1:'+srv.address().port;
 const browser=await chromium.launch();const errs=[];
 async function open(opt={}){
  const ctx=await browser.newContext({viewport:opt.vp||{width:820,height:1180},hasTouch:true,deviceScaleFactor:1});
  const net=[];
  await ctx.route(/^https?:\/\//,async r=>{const u=new URL(r.request().url());
   if(u.origin===base)return r.continue();
   if(u.href==='https://institutional.ritnome.com/ritnome-institutional.js')return r.fulfill({contentType:'application/javascript',body:STUB});
   if(/^fonts\.(googleapis|gstatic)\.com$/.test(u.host))return r.abort();
   net.push(u.href);return r.abort();});
  if(opt.fast!==false)await ctx.addInitScript(f=>{window.RS_TEST_TIMING=f},FAST);
  if(opt.lang)await ctx.addInitScript(l=>{try{localStorage.setItem('ritnome-bpm-lang',l)}catch(e){}},opt.lang);
  const p=await ctx.newPage();p.on('pageerror',e=>errs.push(e.message));
  await p.goto(base+'/reaction-speed.html'+(opt.inst?'#rl='+'A'.repeat(43):''));await p.waitForTimeout(300);
  return {ctx,p,net};
 }
 // wait for the circle (state live with an onset), then act
 const live=p=>p.waitForFunction(()=>{const a=RS.state();return a&&(a.state==='rest'||a.state==='done'||(a.state==='live'&&a.onset!==null))},null,{timeout:10000});
 const st=p=>p.evaluate(()=>RS.state()&&RS.state().state);
 // touch the circle `delay` ms after onset (pointer-down at the circle's centre); returns {intended, measured}
 async function tapAt(p,delay,where){
  await live(p);if(await st(p)==='rest'){await p.click('#restGo');await live(p)}
  return p.evaluate(async([delay,where])=>{const a=RS.state();const s=document.getElementById('stim').getBoundingClientRect();
   const x=s.left+s.width/2+(where==='off'?s.width:0),y=s.top+s.height/2;
   await new Promise(r=>{const go=()=>{const el=performance.now()-a.onset;if(el>=delay)r();else setTimeout(go,Math.min(20,Math.max(1,delay-el-2)))};go()});
   const before=a.valid.length,intended=performance.now()-a.onset;
   document.getElementById('field').dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,cancelable:true,pointerId:7,clientX:x,clientY:y,pointerType:'touch',isPrimary:true}));
   document.getElementById('field').dispatchEvent(new PointerEvent('pointerup',{bubbles:true,pointerId:7,clientX:x,clientY:y,pointerType:'touch'}));
   return {intended,measured:a.valid.length>before?a.valid[a.valid.length-1]:null,excluded:a.excluded};},[delay,where]);
 }
 async function swipeAt(p,delay,dirOk,asTap){
  await live(p);if(await st(p)==='rest'){await p.click('#restGo');await live(p)}
  return p.evaluate(async([delay,dirOk,asTap])=>{const a=RS.state();const s=document.getElementById('stim').getBoundingClientRect();const x=s.left+s.width/2,y=s.top+s.height/2;
   await new Promise(r=>{const go=()=>{if(performance.now()-a.onset>=delay)r();else setTimeout(go,5)};go()});
   const opp={up:'down',down:'up',left:'right',right:'left'},d=dirOk?a.want:opp[a.want],v={up:[0,-60],down:[0,60],left:[-60,0],right:[60,0]}[d];
   const f=document.getElementById('field'),before=a.valid.length,intended=performance.now()-a.onset;
   f.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,cancelable:true,pointerId:8,clientX:x,clientY:y,pointerType:'touch'}));
   await new Promise(r=>setTimeout(r,120));   // the swipe movement takes time; the response is the pointer-down
   if(!asTap)f.dispatchEvent(new PointerEvent('pointermove',{bubbles:true,pointerId:8,clientX:x+v[0],clientY:y+v[1],pointerType:'touch'}));
   f.dispatchEvent(new PointerEvent('pointerup',{bubbles:true,pointerId:8,clientX:x+v[0],clientY:y+v[1],pointerType:'touch'}));
   return {intended,measured:a.valid.length>before?a.valid[a.valid.length-1]:null};},[delay,dirOk,asTap]);
 }
 const calls=p=>p.evaluate(()=>window.__calls||[]);

 // ── 1. pure calculation
 {const {p,ctx}=await open();
  const m=await p.evaluate(()=>({odd:RS.median([900,500,700,1300,600]),even:RS.median([400,800,600,1000]),one:RS.median([750]),b800:RS.bpmOf(800),b833:RS.bpmOf(833),b0:RS.bpmOf(0),
   lo:RS.playTempo(28),hi:RS.playTempo(210),mid:RS.playTempo(75),pt:RS.protocols.tap,pd:RS.protocols.dir,ant:RS.ANTICIPATION_MS}));
  ok(m.odd===700&&m.even===700&&m.one===750,'median: odd count, even count (mean of the two middle values), single value');
  ok(m.b800===75&&m.b833===72&&m.b0===0,'response-derived BPM = 60000 / median ms, rounded');
  ok(m.lo===40&&m.hi===160&&m.mid===75,'playback tempo kept within 40–160 BPM; in-range tempo unchanged');
  ok(m.pt.setting==='tap-v2'&&m.pd.setting==='swipe-v2'&&m.pt.id!==m.pd.id&&!['default','comfort'].includes(m.pt.setting),'tap and direction protocols carry distinct, versioned settings (never the legacy "default"/"comfort")');
  ok(m.ant===150,'anticipation threshold 150 ms');
  await ctx.close();}

 // ── 2. full tap measurement: practice excluded, timing accuracy, median result, exactly-once report
 {const {p,ctx,net}=await open({inst:true});
  ok(await p.evaluate(()=>document.getElementById('mTap').getAttribute('aria-pressed')==='true'&&document.getElementById('r5').getAttribute('aria-pressed')==='true'),'defaults: tap protocol, 5 rounds');
  ok(await p.evaluate(()=>!window.__groove&&!document.querySelector('audio')),'audio off by default');
  await p.click('#startBtn');
  ok(await p.evaluate(()=>document.getElementById('roundTag').textContent==='Práctica'),'first round is labelled as practice');
  const pr=await tapAt(p,500);
  ok(pr.measured===null&&await p.evaluate(()=>RS.state().practiceDone&&RS.state().valid.length===0),'practice round is not measured');
  const delays=[400,1200,700,2600,900],res=[];
  for(const d of delays)res.push(await tapAt(p,d));
  const errsMs=res.map(r=>Math.abs(r.measured-r.intended));
  ok(res.every(r=>r.measured!==null)&&Math.max(...errsMs)<=4,'each response = first valid pointer-down minus stimulus onset, within 4 ms of the intended delay (max '+Math.max(...errsMs).toFixed(1)+' ms)');
  await p.waitForFunction(()=>RS.state().state==='done');
  const r=await p.evaluate(()=>({res:RS.state().result,valid:RS.state().valid,big:document.getElementById('resBpm').textContent,rt:document.getElementById('resRt').textContent,
   expl:document.getElementById('resExpl').textContent,shown:!document.getElementById('result').hidden,partial:!document.getElementById('resPartial').hidden,rows:document.querySelectorAll('#resRounds div').length,body:document.body.innerText}));
  const med=[...r.valid].sort((a,b)=>a-b)[2];
  ok(r.res.status==='complete'&&r.res.median===med&&r.res.bpm===Math.round(60000/med),'result uses the median valid response ('+med+' ms → '+r.res.bpm+' BPM), not the average');
  ok(r.shown&&!r.partial&&r.big===String(r.res.bpm)&&r.rt==='Tiempo de respuesta típico: '+(med/1000).toFixed(2)+'\u00a0s'&&r.rows===5,'results show BPM with the typical response time in seconds and all 5 rounds');
  ok(/típico/.test(r.body)&&!/promedio/i.test(r.body)&&/mediana/.test(r.expl)&&/60 000/.test(r.expl),'wording: "típico" and median formula, never "promedio"');
  ok(!/salud mental|diagn|terap|clínic|médic|cerebr|cognitiv|deterioro/i.test(r.body)&&/no es una medida de salud/.test(r.expl),'no clinical, diagnostic or medical claims (explicitly not a health measure)');
  let c=await calls(p);
  const cps=c.filter(x=>x[0]==='checkpoint'),prs=c.filter(x=>x[0]==='progress');
  ok(c[0][0]==='start'&&c[0][1].mode==='individual','institutional run started in individual mode');
  ok(cps.length===1&&cps[0][1].games_completed===1&&prs.length===1,'completed measurement reported exactly once (one checkpoint with games_completed 1, one progress)');
  const pg=prs[0][1];
  ok(pg.setting==='tap-v2'&&pg.personal_bpm===r.res.bpm&&pg.result.protocol==='rs-tap-median-v2'&&pg.result.status==='complete'&&pg.result.median_ms===med&&pg.result.rounds_valid===5&&pg.result.rounds_planned===5,'progress carries protocol, status complete, median ms and personal BPM');
  ok(Object.keys(pg).every(k=>['setting','personal_bpm','result'].includes(k))&&Object.keys(pg.result).every(k=>['protocol','status','rounds_planned','rounds_valid','rounds_excluded','median_ms','bpm','outside_record_range'].includes(k)),'report uses only the existing report fields (compatible with the reporting service)');
  // re-render (language) and leaving after completion never report again
  await p.click('#langBtn');await p.click('#langBtn');
  await p.evaluate(()=>dispatchEvent(new PageTransitionEvent('pagehide')));
  c=await calls(p);ok(c.filter(x=>x[0]==='checkpoint').length===1&&c.filter(x=>x[0]==='progress').length===1,'language switch and leaving after completion do not report again');
  // audio: congas at the measured tempo, only when asked
  await p.click('#musicBtn');await p.waitForTimeout(300);
  const g=await p.evaluate(()=>({t:window.__groove&&window.__groove.tempo,m:window.__groove&&window.__groove.measured,note:document.getElementById('musicNote').hidden,btn:document.getElementById('musicBtn').textContent}));
  ok(g.t===r.res.bpm&&g.m===r.res.bpm&&g.note&&/Detener/.test(g.btn),'congas play at the measured tempo when it is in range (no note needed)');
  await p.click('#musicBtn');ok(await p.evaluate(()=>!window.__groove),'music stops on request');
  // second measurement in the same run: one more report, counted as the second completion
  await p.click('#againBtn');await tapAt(p,500);for(let i=0;i<5;i++)await tapAt(p,600);
  await p.waitForFunction(()=>RS.state().state==='done');c=await calls(p);
  ok(c.filter(x=>x[0]==='checkpoint').length===2&&c.filter(x=>x[0]==='checkpoint')[1][1].games_completed===2&&c.filter(x=>x[0]==='progress').length===2,'"Measure again": the second completion is reported once (games_completed 2)');
  const keys=await p.evaluate(()=>Object.keys(localStorage));
  ok(keys.every(k=>['ritnome-bpm-lang','ritnome-reaction-speed'].includes(k)),'only Ritnome storage keys ('+keys.join(', ')+')');
  ok(net.length===0,'no request to any other host: no athlete database, no vreaction.com ('+net.join(' ')+')');
  if(OUT)await p.screenshot({path:path.join(OUT,'after-result-tablet.png')});
  await ctx.close();}

 // ── 3. early, off-target, no 3-miss end, no maximum response time
 {const {p,ctx}=await open();
  await p.click('#startBtn');await tapAt(p,500);
  // touch while waiting (before the circle)
  await p.waitForFunction(()=>RS.state().state==='wait');
  await p.evaluate(()=>document.getElementById('field').dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,cancelable:true,pointerId:3,clientX:20,clientY:200,pointerType:'touch'})));
  let s=await p.evaluate(()=>({v:RS.state().valid.length,x:RS.state().excluded,m:document.getElementById('pmsg').textContent}));
  ok(s.v===0&&s.x===2&&/antes de tiempo/.test(s.m)&&/se repite/.test(s.m),'touch before the circle appears: excluded, friendly message, round repeats');
  const fast=await tapAt(p,60);ok(fast.measured===null,'response faster than 150 ms after onset: excluded as too early');
  const v0=await p.evaluate(()=>({v:RS.state().valid.length,planned:RS.state().planned}));
  const b1=await tapAt(p,140);
  ok(b1.measured===null&&await p.evaluate(v=>RS.state().valid.length===v.v&&RS.state().planned===v.planned,v0),'140 ms: excluded, nothing recorded, planned rounds unchanged (the round simply repeats)');
  const b2=await tapAt(p,160);
  ok(b2.measured!==null&&Math.abs(b2.measured-b2.intended)<=4&&b2.measured>=150,'160 ms: accepted and recorded as measured ('+(b2.measured)+' ms), never clamped or adjusted');
  const off=await tapAt(p,500,'off');ok(off.measured===null&&/dentro del círculo/.test(await p.evaluate(()=>document.getElementById('pmsg').textContent)),'touch outside the circle: excluded, round repeats');
  for(let i=0;i<4;i++)await tapAt(p,50);
  ok(await st(p)!=='done'&&await p.evaluate(()=>!document.getElementById('play').hidden),'no three-miss termination: still playing after 7 excluded rounds');
  const slow=await tapAt(p,6000);ok(slow.measured!==null&&slow.measured>=6000,'no maximum response time: a 6-second response is accepted');
  await ctx.close();}

 // ── 4. pause, interruption, optional rest, partial session
 {const {p,ctx}=await open({inst:true});
  await p.click('#startBtn');await tapAt(p,500);await tapAt(p,700);
  await live(p);await p.click('#pauseBtn');
  let s=await p.evaluate(()=>({paused:RS.state().paused,ov:!document.getElementById('pauseOv').hidden,stim:document.getElementById('stim').classList.contains('on'),x:RS.state().excluded,v:RS.state().valid.length}));
  ok(s.paused&&s.ov&&!s.stim&&s.v===1,'pause during a live round: overlay shown, circle removed, round not counted');
  await p.waitForTimeout(1500);ok(await p.evaluate(()=>RS.state().state==='paused'&&!RS.state().foreT),'paused: nothing runs, no countdown');
  await p.click('#resumeBtn');await tapAt(p,800);
  ok(await p.evaluate(()=>RS.state().valid.length===2),'resume: the interrupted round is repeated and measurement continues');
  // the page being hidden (another app) interrupts the round the same way
  await p.waitForFunction(()=>RS.state().state==='wait'||RS.state().state==='live'||RS.state().state==='rest');
  if(await st(p)==='rest')await p.click('#restGo');
  await p.waitForFunction(()=>['wait','live'].includes(RS.state().state));
  await p.evaluate(()=>{Object.defineProperty(document,'hidden',{configurable:true,get:()=>true});document.dispatchEvent(new Event('visibilitychange'));Object.defineProperty(document,'hidden',{configurable:true,get:()=>false})});
  ok(await p.evaluate(()=>RS.state().paused&&!document.getElementById('pauseOv').hidden),'page hidden during a round: paused, round excluded');
  await p.click('#resumeBtn');await tapAt(p,900);
  ok(await p.evaluate(()=>RS.state().valid.length===3),'third valid round after resuming');
  await p.waitForFunction(()=>RS.state().state==='rest');
  ok(await p.evaluate(()=>!document.getElementById('restOv').hidden&&/mitad/.test(document.getElementById('restP').textContent)),'optional rest offered at the halfway point (waits for the participant)');
  await p.waitForTimeout(1200);ok(await st(p)==='rest','rest has no timer');
  // finish whenever comfortable: partial session
  await p.click('#restFinish');
  const r=await p.evaluate(()=>({res:RS.state().result,part:!document.getElementById('resPartial').hidden,comp:!document.getElementById('resComplete').hidden,badge:document.getElementById('partialBadge').textContent,txt:document.getElementById('result').innerText}));
  ok(r.res.status==='partial'&&r.part&&!r.comp&&r.badge==='3 de 5 rondas'&&!/BPM/.test(r.txt),'finishing early: partial session shown, no personal rhythm or BPM');
  const c=await calls(p),pg=c.filter(x=>x[0]==='progress');
  ok(pg.length===1&&pg[0][1].result.status==='partial'&&pg[0][1].personal_bpm===undefined&&pg[0][1].result.median_ms===undefined&&pg[0][1].result.rounds_valid===3,'partial session reported once, as partial, with no measurement');
  ok(c.filter(x=>x[0]==='checkpoint').every(x=>x[1].games_completed===0),'partial session is never counted as a completed measurement (games_completed 0)');
  // leaving mid-attempt reports partial once; an attempt with no valid round reports participation
  await p.click('#againBtn');await p.waitForFunction(()=>RS.state().state==='wait'||RS.state().state==='live');
  await p.evaluate(()=>dispatchEvent(new PageTransitionEvent('pagehide')));await p.evaluate(()=>dispatchEvent(new PageTransitionEvent('pagehide')));
  const c2=await calls(p),last=c2.filter(x=>x[0]==='progress');
  ok(last.length===2&&last[1][1].result.status==='participation'&&last[1][1].personal_bpm===undefined,'leaving before any measured round: reported once as recreational participation, not a measurement');
  if(OUT){/* pause screenshot */}
  await ctx.close();}

 // ── 5. ten rounds and the directional challenge (separate protocol)
 {const {p,ctx}=await open({inst:true});
  await p.click('#r10');await p.click('#mDir');
  ok(await p.evaluate(()=>{const n=document.getElementById('modeNote').textContent;return /no se compara/.test(n)&&/cuándo empieza tu respuesta/.test(n)&&/no la rapidez del deslizamiento/.test(n)}),'direction challenge explains it measures response initiation, not swipe speed, and is not comparable with tap');
  await p.click('#startBtn');await swipeAt(p,500,true);
  const tapInDir=await swipeAt(p,500,true,true);ok(tapInDir.measured===null,'direction challenge: a tap without swiping is excluded');
  const wrong=await swipeAt(p,500,false);ok(wrong.measured===null,'direction challenge: wrong direction excluded');
  const res=[];for(let i=0;i<10;i++)res.push(await swipeAt(p,400+i*80,true));
  ok(res.every(r=>r.measured!==null&&Math.abs(r.measured-r.intended)<=4),'direction challenge: response is the pointer-down on the arrow (swipe movement time excluded)');
  await p.waitForFunction(()=>RS.state().state==='done');
  const c=await calls(p),pg=c.filter(x=>x[0]==='progress')[0][1],a=await p.evaluate(()=>RS.state());
  const sorted=[...a.valid].sort((x,y)=>x-y),med=Math.round((sorted[4]+sorted[5])/2);
  ok(a.valid.length===10&&a.result.median===med,'10 rounds: median of an even count');
  ok(pg.setting==='swipe-v2'&&pg.result.protocol==='rs-swipe-median-v2'&&pg.result.rounds_planned===10,'direction results reported under their own protocol and setting');
  await ctx.close();}

 // ── 6. audio range and record range: measured result never altered
 {const {p,ctx}=await open({inst:true});
  await p.click('#startBtn');await tapAt(p,500);for(let i=0;i<5;i++)await tapAt(p,3100);
  await p.waitForFunction(()=>RS.state().state==='done');
  const b=await p.evaluate(()=>RS.state().result.bpm);
  ok(b===19&&await p.evaluate(()=>!document.getElementById('musicNote').hidden&&/40 BPM/.test(document.getElementById('musicNote').textContent)&&/19 BPM/.test(document.getElementById('musicNote').textContent)),'slow result ('+b+' BPM): note says the music plays at 40 BPM and the measured rhythm stays '+b);
  await p.click('#musicBtn');await p.waitForTimeout(200);
  const g=await p.evaluate(()=>({t:window.__groove.tempo,m:window.__groove.measured,big:document.getElementById('resBpm').textContent}));
  ok(g.t===40&&g.m===b&&g.big===String(b),'playback tempo 40, displayed and measured result unchanged');
  const pg=(await calls(p)).filter(x=>x[0]==='progress')[0][1];
  ok(pg.result.status==='complete'&&pg.result.bpm===19&&pg.result.outside_record_range===true&&pg.personal_bpm===undefined,'result below the record range (20–300): reported complete with its true BPM, flagged, no stored personal BPM (never changed to fit)');
  await p.click('#againBtn');ok(await p.evaluate(()=>!window.__groove),'music stops when a new measurement starts');
  await ctx.close();}

 // ── 7. language, branding, no flashing
 {const {p,ctx}=await open({lang:'en'});
  const e=await p.evaluate(()=>({lang:document.documentElement.lang,txt:document.body.innerText,start:document.getElementById('startBtn').textContent}));
  ok(e.lang==='en'&&/Your personal rhythm/.test(e.txt)&&/Touch the circle/.test(e.txt)&&e.start==='▶ Start','English follows the site-wide language preference');
  ok(!/Espera|Toca|rondas|Práctica|Empezar|Ronda/.test(e.txt),'English start screen has no Spanish left');
  await p.click('#startBtn');await tapAt(p,500);
  ok(await p.evaluate(()=>/Round 1 of 5/.test(document.getElementById('roundTag').textContent)),'English round label');
  await p.click('#langBtn');
  ok(await p.evaluate(()=>document.documentElement.lang==='es'&&/Ronda 1 de 5/.test(document.getElementById('roundTag').textContent)&&localStorage.getItem('ritnome-bpm-lang')==='es'),'switching to Spanish mid-session updates the screen and the site-wide preference');
  const src=fs.readFileSync(path.join(BPM,'reaction-speed.html'),'utf8');
  ok(!/vreaction|Reaction Velocity|mobile-hub|supabase|sdaphocu|jugador\.js|movil\.js|rv-rs|rs-lang|HOME/.test(src),'no athlete branding, navigation, files, storage keys or database in the page');
  ok(await p.evaluate(()=>{const s=getComputedStyle(document.getElementById('stim'));return s.animationName==='none'&&!/strobe|blink|flash/.test(document.documentElement.innerHTML)}),'no flashing or animated stimulus');
  ok(!/countdown|cuenta regresiva/i.test(src)&&!/TOO_SLOW|MAX_MISS/.test(src),'no countdown, no response-time limit, no miss limit in the code');
  await ctx.close();}

 // ── 8. layouts
 for(const [name,vp] of [['phone',{width:390,height:844}],['small-phone',{width:360,height:640}],['phone-landscape',{width:844,height:390}],['tablet',{width:820,height:1180}],['desktop',{width:1280,height:800}]]){
  const {p,ctx}=await open({vp});
  const a=await p.evaluate(()=>({hs:document.documentElement.scrollWidth<=innerWidth,btn:[...document.querySelectorAll('#intro button,header button')].every(b=>b.getBoundingClientRect().height>=48),
   font:Math.min(...[...document.querySelectorAll('#intro *')].filter(e=>e.children.length===0&&e.textContent.trim()&&e.offsetParent).map(e=>parseFloat(getComputedStyle(e).fontSize)))}));
  if(OUT)await p.screenshot({path:path.join(OUT,'after-intro-'+name+'.png')});
  await p.click('#startBtn');await live(p);
  const b=await p.evaluate(()=>{const s=document.getElementById('stim').getBoundingClientRect(),pb=document.getElementById('pauseBtn').getBoundingClientRect(),fb=document.getElementById('finishBtn').getBoundingClientRect(),m=document.getElementById('pmsg').getBoundingClientRect();
   return {size:s.width,inView:s.top>=0&&s.bottom<=innerHeight,ctl:pb.bottom<=innerHeight&&fb.bottom<=innerHeight&&pb.height>=56,clear:m.bottom<=s.top+4||m.right<=s.left+4,hs:document.documentElement.scrollWidth<=innerWidth}});
  if(OUT)await p.screenshot({path:path.join(OUT,'after-play-'+name+'.png')});
  const minT=name==='phone-landscape'?120:150;
  ok(a.hs&&a.btn&&a.font>=17,name+': start screen has no sideways scroll, buttons ≥48 px, text ≥17 px (min '+a.font+')');
  ok(b.size>=minT&&b.inView&&b.ctl&&b.clear&&b.hs,name+': circle '+Math.round(b.size)+' px on screen, message clear of it, Pause/Finish ≥56 px visible');
  await ctx.close();}

 // ── 9. public page: works without the institutional connection
 {const {p,ctx,net}=await open();
  await p.click('#startBtn');await tapAt(p,500);for(let i=0;i<5;i++)await tapAt(p,600);await p.waitForFunction(()=>RS.state().state==='done');
  ok(await p.evaluate(()=>!window.__calls&&!window.RitnomeInstitutional)&&net.length===0,'public mode: no institutional script, no network, result still shown');
  await ctx.close();}

 ok(errs.length===0,'no page errors '+errs.join(' | '));
 await browser.close();srv.close();
 console.log('Reaction Speed suite: PASS '+pass+' / FAIL '+fail);process.exit(fail?1:0);
})().catch(e=>{console.error('✘ '+(e.stack||e.message));process.exit(1)});
