// Official RITNOME emblem logo: transparent PNG with master proportions, favicons, header plate for dark backgrounds, on the website, the
// experiences, the desk, enrollment and the Progress View reports. No gameplay or infrastructure change. Env: RITNOME_BPM_DIR.
'use strict';
const {chromium}=require('playwright');const express=require('express');const fs=require('node:fs'),path=require('node:path');
let pass=0,fail=0;const ok=(c,n)=>{c?pass++:fail++;console.log((c?'✔ ':'✘ FAIL ')+n)};
const BPM=process.env.RITNOME_BPM_DIR,H=__dirname;
const png=f=>{const b=fs.readFileSync(f);return{w:b.readUInt32BE(16),h:b.readUInt32BE(20),ct:b[25],sig:b.slice(1,4).toString()}};
(async()=>{
const M=png(path.join(BPM,'boricua_garita_emblem_logo.png')),L=png(path.join(BPM,'ritnome-logo.png')),S=png(path.join(BPM,'ritnome-logo-sm.png'));
ok(M.sig==='PNG'&&M.ct===6&&L.ct===6&&S.ct===6,'logo files are PNG with an alpha channel (transparency kept)');
ok(Math.abs(L.w/L.h-1246/1229)<0.005&&Math.abs(S.w/S.h-1246/1229)<0.01,'proportions match the official logo');
ok(fs.readFileSync(path.join(BPM,'ritnome-logo.png')).equals(fs.readFileSync(path.join(H,'ritnome-logo.png'))),'desk and reports serve the same logo file as the website');
ok(['favicon.ico','favicon-32.png','apple-touch-icon.png'].every(f=>fs.existsSync(path.join(BPM,f))&&fs.existsSync(path.join(H,f))),'favicon files present on the website and the desk server');
const rt=fs.readFileSync(path.join(H,'ritnome-live-runtime.js'),'utf8');
ok(/'\/favicon\.ico'/.test(rt)&&/'\/favicon-32\.png'/.test(rt)&&/'\/apple-touch-icon\.png'/.test(rt)&&/'\/logo\.png'/.test(rt),'server routes: logo and favicons');
const PAGES=['index','institutional','library','samples','recreation','recreation-sopa','isla','isla-juegos','naipes-solitario','naipes-parejas','naipes-mayor-menor'];
ok(PAGES.every(p=>/rel="icon" href="\/favicon\.ico"/.test(fs.readFileSync(path.join(BPM,p+'.html'),'utf8'))&&/apple-touch-icon/.test(fs.readFileSync(path.join(BPM,p+'.html'),'utf8'))),'favicon declared on every active page');
ok(['ritnome-desk','ritnome-live-enroll','ritnome-enroll','ritnome-report','ritnome-record','ritnome-journey'].every(f=>/rel="icon"/.test(fs.readFileSync(path.join(H,f+'.html'),'utf8'))),'favicon declared on desk, enrollment and report pages');
ok(['ritnome-report','ritnome-record','ritnome-journey'].every(f=>/\/logo\.png/.test(fs.readFileSync(path.join(H,f+(f==='ritnome-report'?'.html':'.js')),'utf8'))),'Progress View report headers use the official logo');
const app=express();app.get('/logo.png',(_q,r)=>r.sendFile(path.join(H,'ritnome-logo.png')));app.get('/favicon.ico',(_q,r)=>r.sendFile(path.join(H,'favicon.ico')));
app.get('/desk',(_q,r)=>r.sendFile(path.join(H,'ritnome-desk.html')));app.get('/enroll',(_q,r)=>r.sendFile(path.join(H,'ritnome-live-enroll.html')));app.get('/report',(_q,r)=>r.sendFile(path.join(H,'ritnome-report.html')));
app.use(express.static(BPM));const sv=app.listen(5833);const b=await chromium.launch();
const SHOT=process.env.RITNOME_SHOTS;
for(const [w,h] of [[390,844],[820,1180],[1280,800],[1920,1080]]){const c=await b.newContext({viewport:{width:w,height:h}});const p=await c.newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));
 for(const pg of PAGES.map(x=>'/'+x+'.html').concat(['/desk','/enroll','/report'])){await p.goto('http://localhost:5833'+pg);await p.waitForTimeout(250);
  const rep=pg==='/report';const r=await p.evaluate(()=>{const i=[...document.querySelectorAll('img')].find(x=>/\/(ritnome-)?logo\.png$/.test(x.src));if(!i)return null;const bx=i.getBoundingClientRect();const pl=i.parentElement;return{loaded:i.complete&&i.naturalWidth>0,h:bx.height,w:bx.width,vis:bx.width>0&&bx.right<=innerWidth+1&&bx.left>=-1,ratio:i.naturalWidth/i.naturalHeight,bg:getComputedStyle(pl).backgroundColor,ovf:document.documentElement.scrollWidth>innerWidth+1}});
  
  ok(r&&r.loaded&&r.vis&&r.h>=(rep||w>480?40:34)&&Math.abs(r.ratio-1246/1229)<0.01&&(rep||!r.ovf),`${pg} @${w}: logo loads, visible, proportional, no overflow`+(r?'':' (missing)'));
  if(!rep&&r)ok(r.bg==='rgb(255, 250, 240)'&&!/rgba\(0, 0, 0, 0\)/.test(r.bg),`${pg} @${w}: ivory plate keeps the logo legible on dark headers`);
  if(SHOT&&w===(process.env.RITNOME_SHOTW||390)&&!rep)await p.screenshot({path:`${SHOT}/logo-${pg.replace(/\W/g,'')}-${w}.png`,clip:{x:0,y:0,width:w,height:Math.min(h,260)}});}
 ok(!errs.length,`no page errors @${w} `+errs.join());await c.close();}
await b.close();sv.close();console.log('Logo: PASS '+pass+' / FAIL '+fail);process.exit(fail?1:0)})();
