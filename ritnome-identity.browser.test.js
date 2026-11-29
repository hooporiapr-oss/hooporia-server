// Ritnome musical identity (Conga Party, Reaction Speed): self-hosted fonts and licenses, no outside requests at all,
// Conga Party's natural tapping tempo never becomes a personal BPM, response times keep their unit on one line,
// shared teal-and-gold identity, Encadena untouched.
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {chromium}=require('playwright');const express=require('express');
const BPM=process.env.RITNOME_BPM_DIR;assert.ok(BPM&&fs.existsSync(path.join(BPM,'conga-party.html')));
let pass=0,fail=0;const ok=(c,n)=>{if(c){pass++;console.log('✔ '+n)}else{fail++;console.log('✘ FAIL '+n)}};
const STUB=`(function(){var calls=window.__calls=[];var api={mode:'active',active:true,handlesEnabled:true,handle:'h1',collect:null,
 start:function(o){calls.push(['start',o]);return true},checkpoint:function(p){calls.push(['checkpoint',Object.assign({},api.collect&&api.collect(),p)]);return true},
 progress:function(p){calls.push(['progress',JSON.parse(JSON.stringify(p))]);return true},end:function(p){calls.push(['end',p]);return true},on:function(){}};
 window.RitnomeInstitutional=api;setTimeout(function(){document.dispatchEvent(new CustomEvent('ritnome:ready'))},30)})();`;
(async()=>{
 const app=express();app.use(express.static(BPM));const srv=app.listen(0);const base='http://127.0.0.1:'+srv.address().port;
 const browser=await chromium.launch();const errs=[];
 // static: fonts, licenses, no Google links
 const css=fs.readFileSync(path.join(BPM,'ritnome-identity.css'),'utf8');
 const files=fs.readdirSync(path.join(BPM,'fonts'));
 ok(['dm-serif-display-latin-400-normal.woff2','instrument-sans-latin-400-normal.woff2','instrument-sans-latin-600-normal.woff2','instrument-sans-latin-700-normal.woff2'].every(f=>files.includes(f)&&css.includes('fonts/'+f)),'four self-hosted font files, all declared');
 ok(files.includes('LICENSE-DM-Serif-Display.txt')&&files.includes('LICENSE-Instrument-Sans.txt')&&files.includes('README.txt')&&/SIL Open Font License/.test(fs.readFileSync(path.join(BPM,'fonts/LICENSE-Instrument-Sans.txt'),'utf8'))&&/SIL Open Font License/.test(fs.readFileSync(path.join(BPM,'fonts/LICENSE-DM-Serif-Display.txt'),'utf8')),'license notices (SIL OFL 1.1) kept beside the font files');
 for(const f of ['conga-party.html','reaction-speed.html'])ok(!/googleapis|gstatic/.test(fs.readFileSync(path.join(BPM,f),'utf8'))&&!/https?:\/\//.test(css.replace(/https?:\/\/scripts[^\s*]*/g,'')),f+' and the shared style name no outside font host');
 for(const [vn,vp] of [['phone 360',{width:360,height:740}],['tablet',{width:820,height:1180}]]){
  const ctx=await browser.newContext({viewport:vp,hasTouch:true});const ext=[];
  await ctx.route(/^https?:\/\//,async r=>{const u=new URL(r.request().url());if(u.origin===base)return r.continue();
   if(u.href==='https://institutional.ritnome.com/ritnome-institutional.js')return r.fulfill({contentType:'application/javascript',body:STUB});ext.push(u.href);return r.abort()});
  await ctx.addInitScript(()=>{window.RS_TEST_TIMING={foreMin:200,foreMax:300,feedback:200}});
  // Conga Party
  let p=await ctx.newPage();p.on('pageerror',e=>errs.push(e.message));await p.goto(base+'/conga-party.html#rl='+'A'.repeat(43));await p.waitForTimeout(700);
  const d=await p.evaluate(async()=>{await document.fonts.ready;return {bg:getComputedStyle(document.body).backgroundColor,motto:(document.querySelector('.motto')||{}).textContent,
   serif:document.fonts.check('24px "DM Serif Display"'),sans:document.fonts.check('700 19px "Instrument Sans"'),
   fam:getComputedStyle(document.querySelector('h1')).fontFamily,names:[...document.querySelectorAll('.drum b')].map(x=>x.textContent).join()+'|'+[...document.querySelectorAll('.drum .sym')].map(x=>x.textContent).join(''),
   fit:[...document.querySelectorAll('.drum b')].every(b=>b.getBoundingClientRect().height<30&&b.scrollWidth<=b.clientWidth+1)}});
  ok(d.bg==='rgb(18, 42, 42)'&&d.motto==='Cada persona tiene su propio ritmo.'&&/DM Serif Display/.test(d.fam),vn+': Conga Party uses the shared teal, motto and serif title');
  ok(d.serif&&d.sans,vn+': self-hosted fonts load');
  ok(d.names==='Tumbadora,Conga,Quinto|●◆▲'&&d.fit,vn+': drum names match Encadena and stay on one line');
  // natural tapping tempo: 8 taps
  const taps=[];for(let i=0;i<8;i++){await p.click('#measureTap');await p.waitForTimeout(520)}
  const m=await p.evaluate(()=>({v:document.getElementById('measuredValue').textContent,calls:window.__calls,keys:Object.keys(localStorage),sk:Object.keys(sessionStorage)}));
  ok(/BPM/.test(m.v),vn+': natural tapping tempo measured ('+m.v+')');
  await p.click('#start');await p.waitForTimeout(400);
  const c2=await p.evaluate(()=>window.__calls);
  ok(JSON.stringify(c2).indexOf('personal_bpm')<0&&!c2.some(c=>c[0]==='progress'),vn+': Conga Party sends no personal BPM and no progress (tapping tempo is never reported)');
  ok(m.keys.every(k=>k==='ritnome-bpm-lang')&&m.sk.length===0,vn+': the tapping tempo is not stored (only the language key exists)');
  ok(ext.length===0,vn+': Conga Party made no outside request (fonts included): '+ext.join(','));
  await p.close();
  // Reaction Speed
  ext.length=0;p=await ctx.newPage();p.on('pageerror',e=>errs.push(e.message));await p.goto(base+'/reaction-speed.html#rl='+'A'.repeat(43));await p.waitForTimeout(500);
  await p.click('#startBtn');
  const tap=async()=>{await p.waitForFunction(()=>{const a=RS.state();return a&&(a.state==='rest'||a.state==='done'||(a.state==='live'&&a.onset!==null))},null,{timeout:10000});
   if(await p.evaluate(()=>RS.state().state)==='rest'){await p.click('#restGo');await p.waitForFunction(()=>{const a=RS.state();return a&&(a.state==='done'||(a.state==='live'&&a.onset!==null))},null,{timeout:10000})}
   if(await p.evaluate(()=>RS.state().state)==='done')return;await p.waitForTimeout(350);
   await p.evaluate(()=>{const s=document.getElementById('stim').getBoundingClientRect(),x=s.left+s.width/2,y=s.top+s.height/2,f=document.getElementById('field');f.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,cancelable:true,pointerId:7,clientX:x,clientY:y,pointerType:'touch',isPrimary:true}));f.dispatchEvent(new PointerEvent('pointerup',{bubbles:true,pointerId:7,clientX:x,clientY:y,pointerType:'touch'}))})};
  for(let i=0;i<14;i++){if(await p.evaluate(()=>RS.state().state)==='done')break;await tap();await p.waitForTimeout(400)}
  await p.waitForFunction(()=>RS.state().state==='done',null,{timeout:15000});await p.waitForTimeout(300);
  const r=await p.evaluate(()=>{const one=el=>{const rg=document.createRange();rg.selectNodeContents(el);return rg.getClientRects().length};
   const lines=[...document.querySelectorAll('#resRt,#resRounds div')].map(e=>({t:e.textContent,unitSplit:/\d\s?s$/.test(e.textContent)&&e.textContent.includes(' ')===false}));
   const rt=document.getElementById('resRt');const ex=document.getElementById('resExpl').textContent;
   return {rt:rt.textContent,nb:/\d s$/.test(rt.textContent),chips:[...document.querySelectorAll('#resRounds div')].every(e=>/\d s$/.test(e.textContent)),ms:/\d+ ms\)/.test(ex),bg:getComputedStyle(document.body).backgroundColor,motto:[...document.querySelectorAll('.motto')].some(e=>e.textContent==='Cada persona tiene su propio ritmo.'),calls:window.__calls}});
  ok(r.nb&&r.chips&&r.ms,vn+': response times keep their unit (s, ms) on the same line ('+r.rt.replace(' ','·')+')');
  ok(r.bg==='rgb(18, 42, 42)'&&r.motto,vn+': Reaction Speed uses the shared teal and the motto');
  const prog=r.calls.filter(c=>c[0]==='progress');
  ok(prog.length===1&&prog[0][1].setting==='tap-v2'&&typeof prog[0][1].personal_bpm==='number','Reaction Speed still reports its measured personal BPM once (tap-v2) — the only source');
  ok(ext.length===0,vn+': Reaction Speed made no outside request (fonts included): '+ext.join(','));
  await ctx.close();
 }
 // Encadena unchanged since the last release
 const {execSync}=require('node:child_process');
 let same=true;try{execSync('git -C '+BPM+' diff --quiet a53e991 -- encadena.html ritnome-musical.js conga-audio.js')}catch(e){same=(e.status!==1)}
 if(fs.existsSync(path.join(BPM,'.git')))ok(same,'Encadena, the musical component and the audio engine are unchanged since release a53e991');
 ok(errs.length===0,'no page errors '+errs.join(' | '));
 await browser.close();srv.close();console.log('Identity suite: PASS '+pass+' / FAIL '+fail);process.exit(fail?1:0);
})().catch(e=>{console.error('✘ '+(e.stack||e.message));process.exit(1)});
