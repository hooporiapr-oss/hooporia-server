// Ritnome Encadena: Memoria y Ritmo (ritnome.com/encadena.html) and the shared Ritnome musical component (ritnome-musical.js):
// the three Conga Party drums, phrase growth, unlimited replay, gentle retries, both modes, audio-visual sync, groove under
// the notes with its own volume, explicit measured-rhythm use, pause/rest/finish, continued play, exactly-once participation
// reporting (never a personal BPM), Ritnome-only storage/network, language and layouts. Env: RITNOME_BPM_DIR. Optional RITNOME_OUT.
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {chromium}=require('playwright');const express=require('express');
const BPM=process.env.RITNOME_BPM_DIR;assert.ok(BPM&&fs.existsSync(path.join(BPM,'encadena.html')),'RITNOME_BPM_DIR with encadena.html');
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
  await ctx.addInitScript(()=>{window.ENC_TEST_TIMING={gap:200,lead:150};window.__noteVis=[];window.__enc=[];
   const AC=window.AudioContext;window.__acCreated=0;window.AudioContext=function(){window.__acCreated++;return new AC()};});
  if(o.lang)await ctx.addInitScript(l=>{try{localStorage.setItem('ritnome-bpm-lang',l)}catch(e){}},o.lang);
  if(o.measured)await ctx.addInitScript(m=>{window.__measured=m},o.measured);
  const p=await ctx.newPage();p.on('pageerror',e=>errs.push(e.message));
  await p.goto(base+'/encadena.html'+(o.inst?'#rl='+'A'.repeat(43):''));await p.waitForTimeout(300);return {ctx,p,net};
 }
 const st=p=>p.evaluate(()=>ENC.state()&&ENC.state().state);
 const fast=async p=>{for(let i=0;i<12;i++)await p.click('.rm-up')};                 // 120 BPM keeps the suite quick
 const waitTurn=p=>p.waitForFunction(()=>{const a=ENC.state();return a&&(['turn','rest','done'].includes(a.state)||!document.getElementById('result').hidden)},null,{timeout:20000});
 const tapDrum=(p,k)=>p.evaluate(k=>document.querySelectorAll('.drum')[k].dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,cancelable:true,pointerType:'touch'})),k);
 async function playPhrase(p,gap){const seq=await p.evaluate(()=>ENC.state().seq.slice());for(const k of seq){await tapDrum(p,k);if(gap)await p.waitForTimeout(gap)}return seq}
 async function rounds(p,n){for(let r=0;r<n;r++){await waitTurn(p);const s=await st(p);if(s==='rest'){await p.click('.rm-ov .rm-go');await waitTurn(p)}if(!await p.evaluate(()=>document.getElementById('result').hidden))break;await playPhrase(p)}}
 const calls=p=>p.evaluate(()=>window.__calls||[]);
 const noPersonal=c=>c.every(x=>!JSON.stringify(x[1]||{}).includes('personal_bpm'));
 const cp=fs.readFileSync(path.join(BPM,'conga-party.html'),'utf8'),src=fs.readFileSync(path.join(BPM,'encadena.html'),'utf8'),comp=fs.readFileSync(path.join(BPM,'ritnome-musical.js'),'utf8');

 // ── 1. identity, defaults, the three Conga Party drums
 {const {p,ctx}=await open({inst:true});
  const d=await p.evaluate(()=>({r:document.querySelector('[data-r="5"]').getAttribute('aria-pressed'),m:document.querySelector('[data-m="free"]').getAttribute('aria-pressed'),g:document.querySelector('[data-g="off"]').getAttribute('aria-pressed'),
   t:{v:ENC.tempo().value,s:ENC.tempo().source},src:document.querySelector('.rm-src').textContent,h:document.querySelector('.rm-h').textContent,motto:document.querySelector('.motto').textContent,bg:getComputedStyle(document.body).backgroundColor,
   drums:[...document.querySelectorAll('.drum')].map(x=>({n:x.querySelector('b').textContent,s:x.querySelector('.sym').textContent,t:x.querySelector('small').textContent,c:x.style.getPropertyValue('--c')}))}));
  ok(d.r==='true'&&d.m==='true'&&d.g==='true','defaults: 5 rounds, Memoria libre, groove off');
  ok(d.t.v===60&&d.t.s==='facilitator'&&/elegido por el facilitador/.test(d.src)&&/Tempo de juego \(seleccionado\)/.test(d.h),'tempo 60 BPM from the shared component, labelled as the selected playback tempo');
  ok(d.motto==='Cada persona tiene su propio ritmo.'&&d.bg==='rgb(18, 42, 42)','musical identity: deep teal, gold, "Cada persona tiene su propio ritmo."');
  ok(d.drums.map(x=>x.n).join()==='Tumbadora,Conga,Quinto'&&d.drums.map(x=>x.s).join('')==='●◆▲'&&d.drums.map(x=>x.t).join()==='Grave,Medio,Agudo','three drums with name, symbol and pitch label (not colour alone)');
  const cpSvg=(cp.match(/const svg='(<svg[^']+)'/)||[])[1],cpCol=(cp.match(/colors=\[([^\]]+)\]/)||[])[1];
  ok(!!cpSvg&&src.includes(cpSvg.replace('<svg ','<svg '))&&cpCol.replace(/'/g,'').split(',').join()===d.drums.map(x=>x.c).join(),'same drum drawing and colours as Conga Party');
  ok(/<script src="conga-audio\.js"><\/script>/.test(src)&&/<script src="ritnome-musical\.js"><\/script>/.test(src),'uses the approved Ritnome conga engine and the shared musical component');
  ok(await p.evaluate(()=>window.__acCreated===0),'no audio before the participant starts');
  if(OUT)await p.screenshot({path:path.join(OUT,'enc-intro-tablet.png')});
  await ctx.close();}

 // ── 2. free memory: practice, sync, growth, gentle retry, unlimited replay, completion, continued play, exactly-once report
 {const {p,ctx,net}=await open({inst:true});await fast(p);
  await p.click('#startBtn');
  ok(await p.evaluate(()=>ENC.state().seq.length===1&&document.getElementById('tag').textContent==='Práctica'),'practice: a one-note phrase');
  await p.waitForFunction(()=>ENC.state().state==='listen');await tapDrum(p,0);
  ok(await p.evaluate(()=>ENC.state().input===0&&ENC.state().practiceDone===false),'touches while the phrase plays only sound (no progress, no penalty)');
  await waitTurn(p);await playPhrase(p);
  await p.waitForFunction(()=>ENC.state().practiceDone&&ENC.state().seq.length===2);
  ok(await p.evaluate(()=>ENC.state().rounds===0&&/Muy bien/.test(document.getElementById('pmsg').textContent)),'practice done: positive message, not counted as a round');
  await waitTurn(p);
  const sync=await p.evaluate(()=>{const v=window.__noteVis,n=window.__enc.filter(x=>x.kind==='note');return {n:n.length,vis:v.length,max:Math.max(...v.map(x=>Math.abs(x.vis-x.due)))}});
  ok(sync.n>=3&&sync.vis===sync.n&&sync.max<30,'each note sounds at its scheduled time and its drum lights within 30 ms (max '+sync.max.toFixed(1)+' ms)');
  const gaps=await p.evaluate(()=>{const n=window.__enc.filter(x=>x.kind==='note').slice(-2);return n[1].perf-n[0].perf});
  ok(Math.abs(gaps-500)<1,'phrase notes are spaced by the playback tempo (500 ms at 120 BPM)');
  await p.click('#replayBtn');await p.waitForFunction(()=>!!document.querySelector('.drum.hit'));
  const hd=await p.evaluate(()=>{const d=document.querySelector('.drum.hit'),h=d.querySelector('.head'),last=window.__noteVis[window.__noteVis.length-1];return {fill:getComputedStyle(h).fill,filter:getComputedStyle(d.querySelector('svg')).filter,same:+d.dataset.i===last.i,lag:performance.now()-last.vis}});
  ok(hd.fill==='rgb(255, 228, 107)'&&/drop-shadow/.test(hd.filter)&&hd.same,'the active drumhead lights up bright gold with a glow, on the drum that is sounding');
  await waitTurn(p);
  // gentle retry: wrong drum
  const before=await p.evaluate(()=>ENC.state().seq.slice());const wrong=(before[0]+1)%3;await tapDrum(p,wrong);
  ok(await p.evaluate(b=>/Escuchemos otra vez/.test(document.getElementById('pmsg').textContent)&&JSON.stringify(ENC.state().seq)===JSON.stringify(b)&&ENC.state().rounds===0,before),'wrong drum: "Escuchemos otra vez", same phrase, nothing lost');
  await waitTurn(p);
  // unlimited replay
  for(let i=0;i<4;i++){await p.click('#replayBtn');await waitTurn(p)}
  ok(await p.evaluate(b=>ENC.state().replays===5&&JSON.stringify(ENC.state().seq)===JSON.stringify(b),before),'"Escuchar otra vez": unlimited, the phrase stays the same');
  // free memory: any pace
  await playPhrase(p,1500);await p.waitForFunction(()=>ENC.state().rounds===1);
  ok(true,'free memory: slow playing (1.5 s between notes) is accepted — order only');
  const s3=await p.evaluate(()=>ENC.state().seq.slice());ok(s3.length===3&&s3[0]===before[0]&&s3[1]===before[1],'each round adds one note and keeps the phrase');
  await rounds(p,6);await p.waitForFunction(()=>!document.getElementById('result').hidden,null,{timeout:15000});
  const r=await p.evaluate(()=>({a:ENC.state(),t:document.getElementById('rTitle').textContent,big:document.getElementById('rBig').textContent,cont:!document.getElementById('contBtn').hidden,expl:document.getElementById('rExpl').textContent,fl:window.__enc.filter(x=>x.kind==='flourish').length}));
  ok(r.a.rounds===5&&r.t==='¡Lo lograste!'&&r.big==='5'&&r.cont,'five rounds: "¡Lo lograste!", option to keep playing');
  ok(r.fl>=11,'musical celebration: a conga flourish ending on all three drums');
  ok(/no mide tu ritmo personal/.test(r.expl),'result says Encadena does not measure a personal rhythm');
  let c=await calls(p);const cps=c.filter(x=>x[0]==='checkpoint'),prs=c.filter(x=>x[0]==='progress');
  ok(c[0][0]==='start'&&c[0][1].mode==='individual'&&cps.length===1&&cps[0][1].games_completed===1&&cps[0][1].group_bpm===120&&prs.length===1,'completed game reported once: individual station, games_completed 1, playback tempo as the activity tempo');
  const pg=prs[0][1];
  ok(pg.setting==='encadena-libre-v1'&&pg.result.protocol==='encadena-v1'&&pg.result.status==='complete'&&pg.result.mode==='free'&&pg.result.rounds_goal===5&&pg.result.rounds_completed===5&&pg.result.longest_sequence===6&&pg.result.replays===5&&pg.result.tempo===120&&pg.result.tempo_source==='adjusted'&&pg.result.groove===false&&typeof pg.result.duration_s==='number','progress: rounds, longest phrase, replays, duration, tempo and its source, groove');
  ok(noPersonal(c),'no personal_bpm anywhere');
  const best=await p.evaluate(()=>ENC.state().best.slice());
  ok(best.length===6&&await p.evaluate(()=>!document.getElementById('creation').hidden),'"Escucha tu creación" offered: the longest phrase played back (6 notes)');
  const callsBefore=(await calls(p)).length;
  await p.click('#listenBtn');await p.waitForTimeout(3600);
  const cr=await p.evaluate(()=>window.__enc.filter(x=>x.kind==='creation'));
  ok(cr.length===6&&cr.map(x=>x.i).join()===best.join()&&cr.slice(1).every((x,i)=>Math.abs(x.perf-cr[i].perf-500)<1),'creation replays exactly that phrase at the selected tempo (120 BPM)');
  await p.click('#listenBtn');await p.waitForTimeout(600);
  ok((await calls(p)).length===callsBefore,'listening to the creation (twice) sends no report');
  if(OUT)await p.screenshot({path:path.join(OUT,'enc-result-tablet.png')});
  const ixAtComplete=(await calls(p)).filter(x=>x[0]==='checkpoint')[0][1].interactions;
  // continued play: no second completion report
  await p.click('#contBtn');await rounds(p,2);await p.waitForFunction(()=>ENC.state().rounds>=6);
  ok(await p.evaluate(()=>/^Ronda \d+$/.test(document.getElementById('tag').textContent)),'continued play shows open rounds beyond the goal');
  await p.click('#finishBtn');await p.evaluate(()=>dispatchEvent(new PageTransitionEvent('pagehide')));
  c=await calls(p);const cks=c.filter(x=>x[0]==='checkpoint');
  ok(c.filter(x=>x[0]==='progress').length===1&&cks.every(x=>x[1].games_completed===1),'continued play, Finish and leaving: no second completion (games_completed stays 1, one progress record)');
  ok(cks.length===2&&cks[1][1].interactions>ixAtComplete,'continued play keeps recreational participation: Finish sends the extra touches ('+ixAtComplete+' → '+cks[1][1].interactions+')');
  ok(await p.evaluate(()=>ENC.state().best.length>6&&!document.getElementById('creation').hidden),'the creation grows with continued play');
  const ix=await p.evaluate(()=>ENC.counts().interactions);ok(ix>=30,'interactions count drum touches ('+ix+')');
  const keys=await p.evaluate(()=>Object.keys(localStorage));ok(keys.every(k=>['ritnome-bpm-lang','ritnome-encadena'].includes(k)),'only Ritnome storage keys ('+keys.join(', ')+')');
  ok(net.length===0,'no request to any other host: no athlete database, no vreaction.com');
  await ctx.close();}

 // ── 3. musical phrases
 {const {p,ctx}=await open();const r=await p.evaluate(()=>{let bad=0,moves=0,total=0;for(let n=0;n<300;n++){const s=[];for(let i=0;i<12;i++)s.push(ENC.nextNote(s));for(let i=2;i<s.length;i++)if(s[i]===s[i-1]&&s[i]===s[i-2])bad++;for(let i=1;i<s.length;i++){total++;if(s[i]!==s[i-1])moves++}}return {bad,share:moves/total}});
  ok(r.bad===0&&r.share>0.75,'phrases never repeat one drum three times in a row and mostly move between drums ('+Math.round(r.share*100)+'% moves)');await ctx.close();}

 // ── 4. memory on the beat: gentle guide, count-in, on-beat praise, late taps still accepted
 {const {p,ctx}=await open({inst:true});await fast(p);await p.click('[data-m="beat"]');
  ok(await p.evaluate(()=>/no pasa nada/.test(document.getElementById('modeNote').textContent)),'"Memoria al compás" explained as gentle guidance');
  await p.click('#startBtn');await waitTurn(p);await playPhrase(p);await p.waitForFunction(()=>ENC.state().practiceDone&&ENC.state().state==='turn');
  const g=await p.evaluate(()=>({dots:document.querySelectorAll('#guide i').length,count:window.__enc.filter(x=>x.kind==='count').length,start:ENC.state().guideStart}));
  ok(g.dots===2&&g.count>=1,'guide: one dot per note, soft count-in on the quinto');
  // first note on its beat, second note very late: both accepted
  await p.evaluate(async()=>{const a=ENC.state();while(performance.now()<a.guideStart)await new Promise(r=>setTimeout(r,2));document.querySelectorAll('.drum')[a.seq[0]].dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,cancelable:true,pointerType:'touch'}))});
  ok(await p.evaluate(()=>/En el compás/.test(document.getElementById('pmsg').textContent)&&document.querySelector('#guide i').classList.contains('done')),'a note on its beat: "¡En el compás!"');
  await p.waitForTimeout(1500);await p.evaluate(()=>{const a=ENC.state();document.querySelectorAll('.drum')[a.seq[1]].dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,cancelable:true,pointerType:'touch'}))});
  await p.waitForFunction(()=>ENC.state().rounds===1);ok(true,'a late note is still accepted: no timing penalty, no loss of progress');
  await rounds(p,6);await p.waitForFunction(()=>!document.getElementById('result').hidden,null,{timeout:20000});
  const pg=(await calls(p)).filter(x=>x[0]==='progress')[0][1];ok(pg.setting==='encadena-compas-v1'&&pg.result.mode==='on-beat'&&pg.result.status==='complete','on-beat game reported under its own setting');
  await ctx.close();}

 // ── 5. groove: off-beats only, ducked under the phrase, independent volume
 {const {p,ctx}=await open();await fast(p);await p.click('[data-g="on"]');
  ok(await p.evaluate(()=>!document.getElementById('ivolRow').hidden),'groove volume control shown when the groove is on');
  await p.fill('#ivol','80');await p.dispatchEvent('#ivol','input');
  await p.click('#startBtn');await p.waitForFunction(()=>ENC.state().state==='listen');
  const lvListen=await p.evaluate(()=>ENC.grooveLevel());await waitTurn(p);const lvTurn=await p.evaluate(()=>ENC.grooveLevel());
  ok(Math.abs(lvTurn-0.36)<1e-9&&Math.abs(lvListen-0.18)<1e-9,'groove level follows its own volume (80% → 0.36) and halves while the phrase plays (0.18)');
  await playPhrase(p);await waitTurn(p);await p.click('#replayBtn');await waitTurn(p);
  const o=await p.evaluate(()=>{const e=window.__enc,n=e.filter(x=>x.kind==='note'),g=e.filter(x=>x.kind==='groove');return {g:g.length,min:Math.min(...n.map(a=>Math.min(...g.map(b=>Math.abs(a.perf-b.perf)))))}});
  ok(o.g>4&&o.min>=240,'groove strokes fall between phrase notes, never on them (closest '+o.min.toFixed(0)+' ms at a 500 ms beat)');
  await p.fill('#vol','0');await p.dispatchEvent('#vol','input');ok(await p.evaluate(()=>ENC.grooveLevel()===0),'groove volume can be turned down to silence from the play screen');
  ok(/bus:'backing'/.test(src)&&!/conga\.hit\(k,at\(due\),Math\.min\(1,v\),\{art:'open',bus/.test(src),'phrase notes on the main channel, groove on the backing channel');
  await ctx.close();}

 // ── 6. tempo component: limits, explicit measured rhythm, disclosure, participant change
 {const {p,ctx}=await open({inst:true,measured:{h1:75,h2:140}});
  for(let i=0;i<6;i++)await p.click('.rm-down');ok(await p.evaluate(()=>ENC.tempo().value===30&&document.querySelector('.rm-down').disabled),'tempo stops at 30 BPM');
  ok(await p.evaluate(()=>window.__pb.length===0&&!document.querySelector('.rm-use').hidden),'measured rhythm never fetched automatically; offered for the selected participant');
  await p.click('.rm-use');await p.waitForTimeout(100);
  let t=await p.evaluate(()=>({v:ENC.tempo().value,s:ENC.tempo().source,d:document.querySelector('.rm-disc').textContent}));
  ok(t.v===75&&t.s==='measured'&&/Ritmo personal medido: 75 BPM\. Tempo de juego: 75 BPM/.test(t.d),'explicit use: plays at the measured 75 BPM, both values shown');
  await p.evaluate(()=>{window.RitnomeInstitutional.handle='h2';document.dispatchEvent(new CustomEvent('ritnome:handle'))});
  t=await p.evaluate(()=>({v:ENC.tempo().value,s:ENC.tempo().source,m:ENC.tempo().measured,d:document.querySelector('.rm-disc').textContent}));
  ok(t.v===60&&t.s==='facilitator'&&t.m===null&&/Cambió el participante/.test(t.d),'participant changed: the previous rhythm is dropped, back to 60 (facilitator), disclosed');
  await p.click('.rm-use');await p.waitForTimeout(100);t=await p.evaluate(()=>({v:ENC.tempo().value,d:document.querySelector('.rm-disc').textContent}));
  ok(t.v===120&&/medido: 140 BPM\. Tempo de juego: 120 BPM\. El tempo de juego es distinto/.test(t.d)&&/30 a 120/.test(t.d),'measured 140 plays at 120 (limit), difference and range disclosed; measured value unchanged');
  await p.click('#startBtn');await rounds(p,7);await p.waitForFunction(()=>!document.getElementById('result').hidden,null,{timeout:20000});
  const pg=(await calls(p)).filter(x=>x[0]==='progress')[0][1];ok(pg.result.tempo===120&&pg.result.tempo_source==='measured'&&pg.personal_bpm===undefined,'report: tempo 120, source measured, no personal_bpm');
  await ctx.close();}
 {const {p,ctx}=await open({inst:true,measured:{}});await p.click('.rm-use');await p.waitForTimeout(100);
  ok(await p.evaluate(()=>ENC.tempo().value===60&&/aún no tiene un ritmo personal medido/.test(document.querySelector('.rm-disc').textContent)),'no measured rhythm yet: says so, stays at 60');await ctx.close();}
 {const {p,ctx}=await open();ok(await p.evaluate(()=>document.querySelector('.rm-use').hidden),'public page: no measured-rhythm option');await ctx.close();}

 // ── 7. pause, rest, finish, partial, participation
 {const {p,ctx}=await open({inst:true});await fast(p);await p.click('#startBtn');await waitTurn(p);await playPhrase(p);
  await p.waitForFunction(()=>ENC.state().state==='listen');const s0=await p.evaluate(()=>ENC.state().seq.slice());
  await p.click('#pauseBtn');ok(await p.evaluate(()=>ENC.state().paused&&!document.querySelector('.rm-ov').hidden&&/En pausa/.test(document.querySelector('.rm-ov h2').textContent)),'pause during a phrase: pause screen');
  await p.waitForTimeout(800);await p.click('.rm-ov .rm-go');await p.waitForFunction(()=>ENC.state().state==='listen');
  ok(await p.evaluate(s=>JSON.stringify(ENC.state().seq)===JSON.stringify(s),s0),'resume: the same phrase plays again (no loss)');
  await rounds(p,3);await p.waitForFunction(()=>ENC.state().state==='rest');
  ok(await p.evaluate(()=>/Descanso/.test(document.querySelector('.rm-ov h2').textContent)&&ENC.state().rounds===3),'optional rest after round 3 of 5 (no timer)');
  await p.waitForTimeout(1000);ok(await st(p)==='rest','rest waits for the participant');
  await p.click('.rm-ov .rm-fin');
  const r=await p.evaluate(()=>({t:document.getElementById('rTitle').textContent,b:document.getElementById('rBadge').textContent,cont:document.getElementById('contBtn').hidden}));
  ok(r.t==='Sesión parcial'&&r.b==='3 de 5 rondas'&&r.cont,'finish at rest: partial session (3 of 5), no "keep playing"');
  let c=await calls(p);const pg=c.filter(x=>x[0]==='progress');
  ok(pg.length===1&&pg[0][1].result.status==='partial'&&pg[0][1].result.rounds_completed===3&&c.filter(x=>x[0]==='checkpoint').every(x=>x[1].games_completed===0),'partial reported once, not a completed game');
  ok(await p.evaluate(()=>document.getElementById('creation').hidden===false),'partial session with rounds: creation offered');
  await p.click('#againBtn');await p.evaluate(()=>{dispatchEvent(new PageTransitionEvent('pagehide'));dispatchEvent(new PageTransitionEvent('pagehide'))});
  c=await calls(p);const l=c.filter(x=>x[0]==='progress');ok(l.length===2&&l[1][1].result.status==='participation'&&noPersonal(c),'leaving during the practice: reported once as participation; never personal_bpm');
  await ctx.close();}

 // ── 8. language and source rules
 {const {p,ctx}=await open({lang:'en'});
  const tx=await p.evaluate(()=>document.body.innerText.replace('Cada persona tiene su propio ritmo.',''));
  ok(/Listen, remember and play/.test(tx)&&/Free memory/.test(tx)&&/Memory on the beat/.test(tx)&&/Playback tempo \(selected\)/.test(tx)&&/Conga accompaniment/.test(tx),'complete English');
  ok(!/Escucha|rondas|Empezar|Apagado|Tempo de juego|Grave|Agudo/.test(tx),'no Spanish left in English (the motto stays in Spanish by design)');
  await ctx.close();
  ok(!/vreaction|Reaction Velocity|mobile-hub|supabase|sdaphocu|jugador\.js|movil\.js|rv-|rs-lang|personal_bpm/.test(src+comp),'no athlete branding, files, storage keys, database or personal_bpm field');
  ok(!/@keyframes|countdown|cuenta regresiva|blink/i.test(src+comp),'no flashing animation and no countdown');
  ok(!/localStorage|sessionStorage/.test(comp),'the shared component stores nothing (no rhythm kept on the device)');}

 // ── 9. layouts
 for(const [name,vp] of [['phone',{width:390,height:844}],['small-phone',{width:360,height:640}],['phone-landscape',{width:844,height:390}],['tablet',{width:820,height:1180}],['desktop',{width:1280,height:800}]]){
  const {p,ctx}=await open({vp});
  const a=await p.evaluate(()=>({hs:document.documentElement.scrollWidth<=innerWidth,btn:[...document.querySelectorAll('#intro button,header button')].filter(b=>!b.hidden).every(b=>b.getBoundingClientRect().height>=48),
   font:Math.min(...[...document.querySelectorAll('#intro *')].filter(e=>e.children.length===0&&e.textContent.trim()&&e.offsetParent).map(e=>parseFloat(getComputedStyle(e).fontSize)))}));
  if(OUT)await p.screenshot({path:path.join(OUT,'enc-intro-'+name+'.png')});
  await p.click('#startBtn');await waitTurn(p);
  const b=await p.evaluate(()=>{const ds=[...document.querySelectorAll('.drum')].map(d=>d.getBoundingClientRect()),c=[...document.querySelectorAll('.pctl button')].map(x=>x.getBoundingClientRect());
   return {w:Math.min(...ds.map(r=>r.width)),h:Math.min(...ds.map(r=>r.height)),inView:ds.every(r=>r.top>=0&&r.bottom<=innerHeight+1),ctl:c.every(r=>r.bottom<=innerHeight+1&&r.height>=56),hs:document.documentElement.scrollWidth<=innerWidth}});
  if(OUT)await p.screenshot({path:path.join(OUT,'enc-play-'+name+'.png')});
  ok(a.hs&&a.btn&&a.font>=17,name+': start screen: no sideways scroll, buttons ≥48 px, text ≥17 px (min '+a.font+')');
  const fit=await p.evaluate(()=>[...document.querySelectorAll('.drum b')].every(x=>{const r=x.getBoundingClientRect(),d=x.parentElement.getBoundingClientRect();return x.scrollWidth<=x.clientWidth+1&&r.left>=d.left+2&&r.right<=d.right-2&&r.height<parseFloat(getComputedStyle(x).fontSize)*1.6&&parseFloat(getComputedStyle(x).fontSize)>=14}));
  ok(fit,name+': all three drum names fit on one line inside their drums (≥14 px)');
  ok(b.w>=100&&b.h>=(name==='phone-landscape'?120:180)&&b.inView&&b.ctl&&b.hs,name+': drums '+Math.round(b.w)+'×'+Math.round(b.h)+' px on screen; Listen again / Pause / Finish ≥56 px visible');
  await ctx.close();}

 // ── 10. public mode
 {const {p,ctx,net}=await open();await fast(p);await p.click('#startBtn');await rounds(p,7);await p.waitForFunction(()=>!document.getElementById('result').hidden,null,{timeout:20000});
  ok(await p.evaluate(()=>!window.__calls&&!window.RitnomeInstitutional)&&net.length===0,'public mode: no institutional script, no network, celebration and result shown');await ctx.close();}

 ok(errs.length===0,'no page errors '+errs.join(' | '));
 await browser.close();srv.close();
 console.log('Encadena suite: PASS '+pass+' / FAIL '+fail);process.exit(fail?1:0);
})().catch(e=>{console.error('✘ '+(e.stack||e.message));process.exit(1)});
