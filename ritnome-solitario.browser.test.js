// Solitario Boricua (recreation-solitario.html) tests: engine audit, simulated games, selection, legal destinations,
// sequence moves, undo exactness, hints, stuck detection, continuity, completion once, language, layouts.
const express=require('express'),http=require('http'),{chromium}=require('playwright');
const BPM=process.env.RITNOME_BPM_DIR,OUT=process.env.RITNOME_OUT||require('os').tmpdir();if(!BPM){console.log('skip: RITNOME_BPM_DIR not set');process.exit(0)}
const app=express();app.use(express.static(BPM));const srv=http.createServer(app);
let pass=0,fail=0;const ok=(c,m)=>{if(c)pass++;else{fail++;console.log('FAIL',m)}};
srv.listen(0,'127.0.0.1',async()=>{const base='http://127.0.0.1:'+srv.address().port;const b=await chromium.launch();
async function mk(w,h,d,ls){const c=await b.newContext({viewport:{width:w,height:h},deviceScaleFactor:d||1});await c.route(/fonts\./,r=>r.abort());if(ls)await c.addInitScript(l=>{try{localStorage.setItem('ritnome-bpm-lang',l)}catch(e){}},ls);return c}
const ctx=await mk(390,844,1,'es');const p=await ctx.newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));p.on('dialog',d=>{errs.push('native dialog');d.dismiss()});
await p.goto(base+'/recreation-solitario.html');await p.waitForTimeout(150);
ok(await p.evaluate(()=>typeof history.replaceState==='function'&&typeof history.pushState==='function'),'page globals do not shadow window.history (institutional script needs it)');
// ---- engine audit
const a=await p.evaluate(()=>{const d=createDeck();const ids=new Set(d.map(id));const g=deal();const tab=g.cols.map(c=>c.length).join();const ups=g.cols.every(c=>c.every((x,i)=>x.up===(i===c.length-1)));const all=new Set([...g.stock,...g.cols.flat()].map(id));return{n:d.length,u:ids.size,tab,stock:g.stock.length,ups,all:all.size,stockDown:g.stock.every(c=>!c.up)}});
ok(a.n===52&&a.u===52,'52 unique cards');ok(a.tab==='1,2,3,4,5,6,7'&&a.stock===24&&a.ups&&a.all===52&&a.stockDown,'deal: 1..7 columns, top card face up, 24 face-down in the deck');
ok(await p.evaluate(()=>GROUP.palma==='A'&&GROUP.costa==='A'&&GROUP.ritmo==='B'&&GROUP.cocina==='B'&&SUITS.map(s=>s.name).join()==='Palma,Ritmo,Cocina,Costa'),'four Puerto Rican suits and A/B groups kept');
// ---- simulated games with invariant checks + exact undo
const sim=await p.evaluate(()=>{let seed=20261128;Math.random=()=>{seed=(seed*16807)%2147483647;return seed/2147483647};const trail=[];const st={games:0,wins:0,actions:0,bad:[],undoChecks:0,recycles:0,reveals:0,seqMoves:0,ftMoves:0,ftHints:0,stuck:0,falseStuck:0,loops:0};
 const inv=tag=>{const cards=[...S.stock,...S.waste,...S.found.flat(),...S.cols.flat()];if(cards.length!==52||new Set(cards.map(id)).size!==52)st.bad.push(tag+' conservation');
  S.found.forEach((f,i)=>f.forEach((c,k)=>{if(c.s!==SUITS[i].id||c.r!==k+1)st.bad.push(tag+' foundation order')}));
  S.cols.forEach(col=>{const fu=col.findIndex(x=>x.up);if(col.length&&!col[col.length-1].up)st.bad.push(tag+' top face-down');if(fu>=0)for(let k=fu+1;k<col.length;k++)if(!col[k].up||GROUP[col[k].s]===GROUP[col[k-1].s]||col[k].r!==col[k-1].r-1)st.bad.push(tag+' sequence')});
  if(S.stock.some(c=>c.up)||S.waste.some(c=>!c.up))st.bad.push(tag+' stock/waste faces')};
 const progress=()=>S.found.reduce((n,f)=>n+f.length,0)*100-S.cols.flat().filter(c=>!c.up).length;
 // bounded search used only to audit a "no useful moves" notice: any reachable progress within 3 actions (deck cards count as reachable)
 const canProgress=(depth)=>{const keep=snap(),base=progress();
  const acts=()=>{const out=[],srcs=[];if(S.waste.length)srcs.push({t:'waste'});for(let f=0;f<4;f++)if(S.found[f].length)srcs.push({t:'found',f});for(let c=0;c<7;c++)for(let i=firstUp(c);i<S.cols[c].length;i++)if(validRun(c,i))srcs.push({t:'col',c,i});
   for(const s of srcs)for(const tg of targetsOf(s))out.push({s,tg});S.stock.forEach((c,k)=>out.push({deck:k}));return out};
  const apply=a=>{if(a.deck!==undefined){const c=S.stock.splice(a.deck,1)[0];c.up=true;S.waste.push(c);return}const cs=cardsOf(a.s);if(a.s.t==='waste')S.waste.pop();else if(a.s.t==='found')S.found[a.s.f].pop();else S.cols[a.s.c].splice(a.s.i);if(a.tg.t==='found')S.found[a.tg.f].push(cs[0]);else S.cols[a.tg.c].push(...cs);if(a.s.t==='col'){const col=S.cols[a.s.c];if(col.length&&!col[col.length-1].up)col[col.length-1].up=true}};
  const dfs=d=>{if(progress()>base)return true;if(!d)return false;const save=snap();for(const a of acts()){apply(a);const r=dfs(d-1);S=JSON.parse(save);if(r)return true}return false};
  const r=dfs(depth);S=JSON.parse(keep);return r};
 for(let g=0;g<120;g++){S=deal();undoStack=[];winShown=false;st.games++;let guard=0,seen=new Set(),lastProg=progress();
  while(!S.won&&guard++<2500){const before=snap();
   // occasionally take a legal foundation card back down (then sometimes undo it)
   if(Math.random()<.04){for(let f=0;f<4;f++){const tg=targetsOf({t:'found',f})[0];if(tg){move({t:'found',f},tg);st.ftMoves++;inv('ft');if(Math.random()<.5){undo();if(snap()!==before)st.bad.push('undo F->T not exact');st.undoChecks++}break}}}
   const b2=snap();const h=findHint();
   if(!h){if(!hasUsefulMove()){st.stuck++;if(canProgress(3)){st.falseStuck++;st.falseCase=snap()}}break}
   if(h.src&&h.src.t==='found')st.ftHints++;trail.push(h.src?h.src.t+':'+id(cardsOf(h.src)[0])+'>'+h.dst.t+(h.dst.c??h.dst.f):(h.draw?'draw':'recycle'));if(trail.length>14)trail.shift();
   if(h.src){const cs=cardsOf(h.src);if(cs.length>1)st.seqMoves++;const rev=h.src.t==='col'&&h.src.i>0&&!S.cols[h.src.c][h.src.i-1].up;if(!move(h.src,h.dst))st.bad.push('hint move illegal');if(rev)st.reveals++}
   else{if(!S.stock.length)st.recycles++;drawCard()}
   st.actions++;inv('g'+g);
   const pr=progress();if(pr!==lastProg){lastProg=pr;seen=new Set()}const key=snap().replace(/"moves":\d+,/,'').replace(/"last":[^}]*}|"last":null/,'');if(seen.has(key)){st.loops++;st.loopTrail=trail.join(' | ');break}seen.add(key);
   if(Math.random()<.06&&!S.won){const after=snap();undo();if(snap()!==b2)st.bad.push('undo not exact');st.undoChecks++;S=JSON.parse(after);undoStack.push(b2)}}
  if(S.won){st.wins++;if(!document.getElementById('winOverlay').classList.contains('show'))st.bad.push('win overlay');document.getElementById('winOverlay').classList.remove('show')}}
 return st});
ok(sim.bad.length===0,'simulated games: conservation, foundation order, sequences, faces, exact undo '+JSON.stringify(sim.bad.slice(0,3)));
ok(sim.wins>0&&sim.recycles>0&&sim.reveals>0&&sim.seqMoves>0&&sim.undoChecks>20&&sim.ftMoves>0,'covered wins, deck recycling, reveals, sequence moves, foundation-to-column moves, undo '+JSON.stringify(sim));
ok(sim.loops===0,'following hints never repeats a position without progress (no endless guidance)');
ok(sim.falseStuck===0,'every "no useful moves" notice confirmed by a search ('+sim.stuck+' notices)');
console.log('sim',JSON.stringify(sim));
await p.reload();await p.waitForTimeout(120);
// ---- forced positions
const setPos=async pos=>p.evaluate(pos=>{const mk=(s,r,up=true)=>({s,r,up});S={stock:pos.stock.map(x=>mk(x[0],x[1],false)),waste:pos.waste.map(x=>mk(x[0],x[1])),found:pos.found.map(f=>f.map(x=>mk(x[0],x[1]))),cols:pos.cols.map(col=>col.map(x=>mk(x[0],x[1],x[2]!==0))),moves:pos.moves||0,won:false};undoStack=[];selected=null;pendingSwitch=null;clearHint();winShown=false;noteText='';document.getElementById('winOverlay').classList.remove('show');render()},pos);
// fill helpers: put every other card in the deck so totals stay 52
const filler=(used)=>{const out=[];for(const s of ['palma','ritmo','cocina','costa'])for(let r=1;r<=13;r++)if(!used.some(u=>u[0]===s&&u[1]===r))out.push([s,r]);return out};
let cols=[[['palma',9,0],['costa',7]],[['ritmo',8]],[['cocina',6]],[],[['palma',13]],[['costa',5]],[['ritmo',2]]];let used=cols.flat();
await setPos({stock:filler(used),waste:[],found:[[],[],[],[]],cols});
await p.click('.card[data-c="0"][data-i="1"]',{position:{x:12,y:8}});   // 7 Costa (A)
let st=await p.evaluate(()=>({sel:!!selected,dest:[...document.querySelectorAll('.dest')].map(e=>e.dataset.c||e.dataset.empty||e.dataset.found)}));
ok(st.sel&&st.dest.join()==='1','legal destinations marked (only the 8 Ritmo)');
await p.click('[data-empty="3"]');ok(await p.evaluate(()=>!!selected&&/rey|king/i.test(document.getElementById('note').textContent)),'invalid empty-column tap keeps selection and explains');
await p.click('[data-found="3"]');ok(await p.evaluate(()=>!!selected),'invalid foundation tap keeps selection');
await p.click('.card[data-c="2"][data-i="0"]',{position:{x:12,y:8}});st=await p.evaluate(()=>({sel:selected&&selected.c,note:document.getElementById('note').textContent}));
ok(st.sel===0&&/otra vez|again/.test(st.note),'tapping another top card once keeps the selection (protected)');
await p.click('.card[data-c="2"][data-i="0"]',{position:{x:12,y:8}});ok(await p.evaluate(()=>selected&&selected.c===2),'tapping it again switches the selection');
await p.click('.card[data-c="2"][data-i="0"]',{position:{x:12,y:8}});ok(await p.evaluate(()=>selected===null),'tapping the selected card cancels');
await p.click('.card[data-c="0"][data-i="1"]',{position:{x:12,y:8}});await p.click('.card[data-c="1"][data-i="0"]',{position:{x:12,y:8}});
st=await p.evaluate(()=>({c1:S.cols[1].map(id).join(),c0:S.cols[0].map(x=>id(x)+(x.up?'^':'')).join(),moves:S.moves}));
ok(st.c1==='ritmo8,costa7'&&st.c0==='palma9^'&&st.moves===1,'move to legal destination + automatic reveal');
// sequence move: 8 Ritmo + 7 Costa onto 9 Palma
await p.click('.card[data-c="1"][data-i="0"]',{position:{x:12,y:8}});ok(await p.evaluate(()=>document.querySelectorAll('.card.sel,.card.selrun').length===2),'whole sequence highlighted');
await p.click('.card[data-c="0"][data-i="0"]',{position:{x:12,y:8}});ok(await p.evaluate(()=>S.cols[0].map(id).join()==='palma9,ritmo8,costa7'&&S.cols[1].length===0),'sequence move');
// undo restores exact previous states including the reveal
await p.click('#undoBtn');ok(await p.evaluate(()=>S.cols[1].map(id).join()==='ritmo8,costa7'&&S.cols[0].length===1),'undo sequence move');
await p.click('#undoBtn');ok(await p.evaluate(()=>S.cols[0].map(x=>id(x)+(x.up?'^':'')).join()==='palma9,costa7^'&&S.moves===0),'undo restores the hidden card face down');
// king to empty column
await p.click('.card[data-c="4"][data-i="0"]',{position:{x:12,y:8}});ok(await p.evaluate(()=>[...document.querySelectorAll('.dest')].some(e=>e.dataset.empty==='3')),'king: empty column marked');
await p.click('[data-empty="3"]');ok(await p.evaluate(()=>S.cols[3].length===1&&S.cols[4].length===0),'king moved to empty column');
// foundation to column: select the top foundation card, legal columns marked, move, undo, hint back-down rule
await p.evaluate(()=>{const mk=(s,r,up=true)=>({s,r,up});const all=createDeck();const found=[[mk('palma',1),mk('palma',2),mk('palma',3),mk('palma',4)],[],[],[]];const cols=[[mk('ritmo',5)],[],[],[],[],[],[]];
 const used=['palma1','palma2','palma3','palma4','ritmo5','cocina3'];const rest=all.filter(c=>!used.includes(id(c)));rest.forEach(c=>c.up=false);
 S={stock:rest,waste:[mk('cocina',3)],found,cols,moves:3,won:false,last:null};
 undoStack=[];selected=null;render()});
await p.click('[data-found="0"]');st=await p.evaluate(()=>({sel:selected&&selected.t,dest:[...document.querySelectorAll('.dest')].map(e=>e.dataset.c)}));
ok(st.sel==='found'&&st.dest.includes('0'),'foundation card selectable; legal column marked');
const ftBefore=await p.evaluate(()=>snap());
await p.click('.card[data-c="0"][data-i="0"]',{position:{x:12,y:8}});
ok(await p.evaluate(()=>S.found[0].length===3&&S.cols[0].map(id).join()==='ritmo5,palma4'),'foundation-to-column move (4 Palma onto 5 Ritmo)');
const hAfter=await p.evaluate(()=>{const h=findHint();return h&&h.src?{t:h.src.t,card:id(cardsOf(h.src)[0]),dst:h.dst.t}:h});
ok(!(hAfter&&hAfter.card==='palma4'&&hAfter.dst==='found'),'hint never suggests sending that card straight back ('+JSON.stringify(hAfter)+')');
ok(hAfter&&hAfter.card==='cocina3'&&hAfter.dst==='col','hint suggests the move it enabled (3 Cocina onto 4 Palma) '+JSON.stringify(hAfter));
await p.click('#undoBtn');ok(await p.evaluate(b=>snap()===b,ftBefore),'undo restores the foundation card exactly');
const ftHint=await p.evaluate(()=>{const h=findHint();return h&&h.src&&h.src.t});ok(ftHint==='found','hint offers taking a foundation card down when it lets another card in');
await p.reload();await p.waitForTimeout(120);ok(await p.evaluate(b=>snap()===b,ftBefore),'reload restores the position after foundation moves');
// draw, recycle, undo of both
await setPos({stock:[['palma',5],['palma',6]],waste:[],found:[[],[],[],[]],cols:[[['ritmo',13]],[],[],[],[],[],[]].map((c,i)=>i===0?c:[])});
await p.evaluate(()=>{const rest=createDeck().filter(c=>!['palma5','palma6','ritmo13'].includes(id(c)));rest.forEach((c,i)=>{c.up=true;S.cols[1+(i%6)].push(c)});render()});
await p.click('[data-stock]');await p.click('[data-stock]');st=await p.evaluate(()=>({w:S.waste.map(id).join(),s:S.stock.length}));ok(st.w==='palma6,palma5'&&st.s===0,'draw-one: one card per tap');
await p.click('[data-stock]');st=await p.evaluate(()=>({w:S.waste.length,s:S.stock.map(id).join(),down:S.stock.every(c=>!c.up)}));ok(st.w===0&&st.s==='palma5,palma6'&&st.down,'empty deck recycles the waste in the original order');
await p.click('#undoBtn');ok(await p.evaluate(()=>S.waste.map(id).join()==='palma6,palma5'&&S.stock.length===0),'undo recycle');
await p.click('#undoBtn');ok(await p.evaluate(()=>S.waste.map(id).join()==='palma6'&&S.stock.map(id).join()==='palma5'&&S.stock[0].up===false),'undo draw');
// hint shows, does not play, lasts ~6s
cols=[[['cocina',1]],[['palma',4]],[['ritmo',3]],[],[],[],[]];used=cols.flat();await setPos({stock:filler(used),waste:[],found:[[],[],[],[]],cols});
const before=await p.evaluate(()=>snap());await p.click('#hintBtn');
st=await p.evaluate(b=>({same:snap()===b,src:!!document.querySelector('.hint-src'),dst:!!document.querySelector('.hint-dst'),note:document.getElementById('note').textContent}),before);
ok(st.same&&st.src&&st.dst&&/Pista|Hint/.test(st.note),'hint highlights a move without playing it');
ok(/As de Cocina|A de Cocina/.test(st.note)||/Cocina/.test(st.note),'hint names the foundation move first ('+st.note+')');
await p.waitForTimeout(5000);ok(await p.evaluate(()=>!!document.querySelector('.hint-src')),'hint still visible at 5 s');
await p.waitForTimeout(1500);ok(await p.evaluate(()=>!document.querySelector('.hint-src')),'hint gone after ~6 s');
// stuck detection (no false alarm)
ok(await p.evaluate(()=>!document.getElementById('stuck').classList.contains('show')),'no stuck message while moves exist');
await p.evaluate(()=>{const tops=['palma5','palma9','costa3','costa8','palma11','costa12','palma7'];const all=createDeck();const rest=all.filter(c=>!tops.includes(id(c)));
 const cols=[[],[],[],[],[],[],[]];rest.forEach((c,k)=>{c.up=false;cols[k%7].push(c)});tops.forEach((t,k)=>{const c=all.find(x=>id(x)===t);c.up=true;cols[k].push(c)});
 S={stock:[],waste:[],found:[[],[],[],[]],cols,moves:5,won:false};undoStack=[];selected=null;render()});
const stuckInfo=await p.evaluate(()=>({useful:hasUsefulMove(),shown:document.getElementById('stuck').classList.contains('show'),tops:S.cols.map(c=>id(c[c.length-1])).join()}));
ok(stuckInfo.useful===false&&stuckInfo.shown,'blocked position: friendly "no useful moves" panel '+stuckInfo.tops);
// continuity: protection + reload
await p.reload();await p.waitForTimeout(120);
await p.evaluate(()=>{newGame()});await p.click('[data-stock]');await p.click('[data-stock]');
const snapBefore=await p.evaluate(()=>snap());
await p.click('#newBtn');ok(await p.evaluate(b=>document.getElementById('confirm').classList.contains('show')&&snap()===b,snapBefore),'New asks first; game untouched');await p.click('#cKeep');
await p.click('#backLink');ok(await p.evaluate(()=>document.getElementById('confirm').classList.contains('show')&&location.pathname.endsWith('recreation-solitario.html')),'leaving asks first');await p.click('#cKeep');
await p.reload();await p.waitForTimeout(150);ok(await p.evaluate(b=>snap()===b&&undoStack.length===2,snapBefore),'reload restores cards, moves and undo undoStack');
await p.click('#undoBtn');ok(await p.evaluate(()=>S.moves===1),'undo works after reload');
// completion once, cannot be duplicated by undo / reload / view board
await p.evaluate(()=>{const mk=(s,r)=>({s,r,up:true});S={stock:[],waste:[],found:SUITS.map(s=>{const a=[];for(let r=1;r<=12;r++)a.push(mk(s.id,r));return a}),cols:[[mk('palma',13)],[mk('ritmo',13)],[mk('cocina',13)],[mk('costa',13)],[],[],[]],moves:90,won:false};undoStack=['x'];winShown=false;render()});
const comp=await p.evaluate(async()=>{let c=0,was=false;const el=document.getElementById('winOverlay');new MutationObserver(()=>{const n=el.classList.contains('show');if(n&&!was)c++;was=n}).observe(el,{attributes:true,attributeFilter:['class']});
 for(let k=0;k<4;k++){document.querySelector(`.card[data-c="${k}"][data-i="0"]`).click();document.querySelector(`[data-found="${k===0?0:k===1?1:k===2?2:3}"]`).click()}
 await new Promise(r=>setTimeout(r,60));const shownAfterWin=el.classList.contains('show');
 document.getElementById('viewBtn').click();await new Promise(r=>setTimeout(r,30));
 const undoDisabled=document.getElementById('undoBtn').disabled;undo();checkWin();showWin();render();await new Promise(r=>setTimeout(r,30));
 return{c,shownAfterWin,undoDisabled,won:S.won,saved:sessionStorage.getItem('ritnome-solitario')}});
ok(comp.shownAfterWin&&comp.c===1,'celebration shown once on completion');
ok(comp.undoDisabled&&comp.won&&comp.saved===null,'after completion: Undo disabled, nothing saved to restore');
await p.reload();await p.waitForTimeout(150);ok(await p.evaluate(()=>!document.getElementById('winOverlay').classList.contains('show')&&!S.won&&S.moves===0),'reload after completion starts fresh (no duplicate)');
// institutional hook still declared
ok(await p.evaluate(()=>window.INSTITUCIONAL&&window.INSTITUCIONAL.done.id==='winOverlay'),'institutional completion hook unchanged');
// English
await p.click('#langToggle');st=await p.evaluate(()=>({u:document.getElementById('undoBtn').textContent,h:document.getElementById('hintBtn').textContent,g:document.getElementById('guide').textContent,lang:document.documentElement.lang,stored:localStorage.getItem('ritnome-bpm-lang'),legend:document.getElementById('legend').textContent}));
ok(/Undo/.test(st.u)&&/Hint/.test(st.h)&&/Tap a card/.test(st.g)&&st.lang==='en'&&st.stored==='en'&&/Group A/.test(st.legend),'English throughout, stored as the Ritnome preference');
ok(!errs.length,'no page errors / native dialogs '+errs.join('|'));
await ctx.close();
// ---- layouts
for(const [n,w,h,d] of [['phone',390,844,2],['phone-small',360,740,2],['phone-landscape',844,390,2],['tablet',820,1100,1],['desktop',1280,900,1]]){
 const c=await mk(w,h,d,'es');const q=await c.newPage();const e2=[];q.on('pageerror',e=>e2.push(e.message));await q.goto(base+'/recreation-solitario.html');await q.waitForTimeout(150);
 await q.evaluate(()=>{let s=5;Math.random=()=>{s=(s*16807)%2147483647;return s/2147483647};S=deal();undoStack=[];for(let k=0;k<14;k++){const h=findHint();if(h&&h.src)move(h.src,h.dst);else drawCard()}const h=findHint();selected=null;render();const t=document.querySelector('.col .card.up');if(t)t.click()});
 const m=await q.evaluate(()=>{const card=document.querySelector('.card.up');const r=card.getBoundingClientRect();return{ov:document.documentElement.scrollWidth-document.documentElement.clientWidth,cw:Math.round(r.width),rank:parseFloat(getComputedStyle(card.querySelector('.c-rank')).fontSize),grp:!!card.querySelector('.c-grp'),minBtn:Math.min(...[...document.querySelectorAll('.tbtn,.hbtn')].filter(e=>e.offsetParent).map(e=>e.getBoundingClientRect().height))}});
 console.log(n,JSON.stringify(m));
 ok(m.ov<=0,n+' no horizontal scrolling');ok(m.cw>=(n.startsWith('phone')&&n!=='phone-landscape'?46:60),n+' card width '+m.cw);ok(m.rank>=19,n+' rank size '+m.rank);ok(m.grp,n+' group badge on every card');ok(m.minBtn>=44,n+' buttons >=44px');
 await q.screenshot({path:`${OUT}/after-${n}.png`,fullPage:n==='phone'});ok(!e2.length,n+' no page errors');await c.close()}
{const c=await mk(390,844,2,'es');const q=await c.newPage();await q.goto(base+'/recreation-solitario.html');await q.waitForTimeout(150);
 await q.evaluate(()=>{const mk=(s,r)=>({s,r,up:true});S={stock:[],waste:[],found:SUITS.map(s=>{const a=[];for(let r=1;r<=12;r++)a.push(mk(s.id,r));return a}),cols:[[mk('palma',13)],[mk('ritmo',13)],[mk('cocina',13)],[],[],[],[mk('costa',13)]],moves:97,won:false};undoStack=['x'];winShown=false;render();move({t:'col',c:0,i:0},{t:'found',f:0});move({t:'col',c:1,i:0},{t:'found',f:1});move({t:'col',c:2,i:0},{t:'found',f:2});move({t:'col',c:6,i:0},{t:'found',f:3})});
 await q.waitForTimeout(300);await q.screenshot({path:OUT+'/after-win-phone.png'});await c.close()}
console.log(`PASS ${pass} FAIL ${fail}`);process.exitCode=fail?1:0;await b.close();srv.close()});
