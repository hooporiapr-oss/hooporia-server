// La Marquesina (recreation-domino.html) tests: rules audit, full games, both-end placement, draw/pass/tranque,
// scoring, Capicú/Chuchazo, Bori fairness, stale callbacks, protection, language, institutional hook, layouts.
const express=require('express'),http=require('http'),{chromium}=require('playwright');
const BPM=process.env.RITNOME_BPM_DIR,OUT=process.env.RITNOME_OUT||require('os').tmpdir();if(!BPM){console.log('skip: RITNOME_BPM_DIR not set');process.exit(0)}
const app=express();app.use(express.static(BPM));const srv=http.createServer(app);
let pass=0,fail=0;const ok=(c,m)=>{if(c)pass++;else{fail++;console.log('FAIL',m)}};
srv.listen(0,'127.0.0.1',async()=>{const base='http://127.0.0.1:'+srv.address().port;const b=await chromium.launch();
async function mk(w,h,d,ls){const c=await b.newContext({viewport:{width:w,height:h},deviceScaleFactor:d||1});await c.route(/fonts\./,r=>r.abort());if(ls)await c.addInitScript(l=>{try{localStorage.setItem('ritnome-bpm-lang',l)}catch(e){}},ls);return c}
const ctx=await mk(390,844);const p=await ctx.newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));p.on('dialog',d=>{errs.push('native dialog');d.dismiss()});
await p.goto(base+'/recreation-domino.html');await p.waitForTimeout(150);
ok(await p.evaluate(()=>getComputedStyle(document.getElementById('welcomeScreen')).display!=='none'),'welcome shown on load');
// ---- rules audit
const r=await p.evaluate(()=>{const t=createAllTiles();const keys=new Set(t.map(keyOf));return{n:t.length,uniq:keys.size,pips:t.reduce((s,x)=>s+x.a+x.b,0),doubles:t.filter(isDouble).length}});
ok(r.n===28&&r.uniq===28&&r.pips===168&&r.doubles===7,'28 unique tiles, 168 pips, 7 doubles');
await p.click('#startBtn');
const deal=await p.evaluate(()=>({p:playerHand.length,a:aiHand.length,b:boneyard.length,c:chain.length,all:new Set([...playerHand,...aiHand,...boneyard].map(keyOf)).size}));
ok(deal.p===7&&deal.a===7&&deal.b===14&&deal.c===0&&deal.all===28,'deal 7/7/14, all 28 distinct');
const fp=await p.evaluate(()=>{const res=[];const save=[playerHand,aiHand];
 playerHand=[{a:5,b:5},{a:1,b:2}];aiHand=[{a:6,b:6}];res.push(determineFirstPlayer());
 playerHand=[{a:6,b:6}];aiHand=[{a:5,b:5}];res.push(determineFirstPlayer());
 playerHand=[{a:1,b:2}];aiHand=[{a:3,b:4}];res.push(determineFirstPlayer());
 [playerHand,aiHand]=save;return res.join()});
ok(fp==='ai,player,player','opening: highest double starts; no doubles -> player');
// ---- full simulated games (Bori driven synchronously), checking every invariant after every action
const sim=await p.evaluate(()=>{
 scheduleAI=()=>{};later=()=>{};const stats={games:0,wins:0,ai:0,tranque:0,ties:0,bad:[],draws:0,passes:0,capicu:0,chuchazo:0,bothSides:0};
 const check=(tag)=>{const n=playerHand.length+aiHand.length+boneyard.length+chain.length;const ks=new Set([...playerHand,...aiHand,...boneyard,...chain].map(keyOf));if(n!==28||ks.size!==28)stats.bad.push(tag+' conservation '+n+'/'+ks.size);
  for(let i=0;i+1<chain.length;i++)if(chain[i].b!==chain[i+1].a)stats.bad.push(tag+' link');if(chain.length&&(chain[0].a!==leftEnd||chain[chain.length-1].b!==rightEnd))stats.bad.push(tag+' ends')};
 for(let g=0;g<300;g++){const ps=playerScore,as=aiScore;startGame();stats.games++;let guard=0;const hd=(()=>{for(let d=6;d>=0;d--)if([...playerHand,...aiHand].some(t=>t.a===d&&t.b===d))return d+'-'+d;return null})();let opened=false;stats.noDouble=(stats.noDouble||0)+(hd?0:1);
  while(gameActive&&guard++<300){
   if(isPlayerTurn){const pl=playerHand.filter(canPlay);
    if(!pl.length){if(boneyard.length){const n0=playerHand.length;document.getElementById('drawBtn').click();stats.draws++;if(playerHand.length!==n0+1)stats.bad.push('draw');}
      else{if(document.getElementById('passBtn').disabled)stats.bad.push('pass disabled');document.getElementById('passBtn').click();stats.passes++;}}
    else{// illegal draw/pass must be refused while a play exists
      const n0=playerHand.length;playerDraw();playerPass();if(playerHand.length!==n0||!isPlayerTurn)stats.bad.push('illegal draw/pass accepted');
      const t=pl[Math.floor(Math.random()*pl.length)],k=keyOf(t);const sides=canPlayAnySide(t);
      handTap(k);if(selectedKey){stats.bothSides++;playSide(Math.random()<.5?'left':'right')}}
   }else aiTurn();
   check('g'+g);if(!opened&&chain.length){opened=true;if(hd&&keyOf(chain[0])!==hd)stats.bad.push('opening not highest double '+keyOf(chain[0])+' vs '+hd)}
  }
  if(gameActive)stats.bad.push('game did not finish');
  const o=overInfo;if(!o){stats.bad.push('no overInfo');continue}
  if(o.kind==='win'){o.winner==='player'?stats.wins++:stats.ai++;const loser=o.winner==='player'?aiHand:playerHand;if(o.points!==handSum(loser))stats.bad.push('win points');if((o.winner==='player'?playerScore-ps:aiScore-as)!==o.points)stats.bad.push('score add');if((o.winner==='player'?playerHand:aiHand).length)stats.bad.push('winner has tiles');}
  else{stats.tranque++;const pS=handSum(playerHand),aS=handSum(aiHand);if(o.winner==='tie'){stats.ties++;if(pS!==aS||playerScore!==ps||aiScore!==as)stats.bad.push('tie scoring')}else if(o.winner==='player'){if(!(pS<aS)||playerScore-ps!==aS)stats.bad.push('tranque p')}else{if(!(aS<pS)||aiScore-as!==pS)stats.bad.push('tranque a')}
   if(boneyard.length)stats.bad.push('tranque with boneyard');if(playerHand.some(canPlay)||aiHand.some(canPlay))stats.bad.push('tranque with a move')}
  if(o.special==='capicu')stats.capicu++;if(o.special==='chuchazo')stats.chuchazo++;if(o.special&&!['capicu','chuchazo'].includes(o.special))stats.bad.push('special '+o.special);
 }
 return stats});
ok(sim.bad.length===0,'300 full games: conservation, chain links, ends, scoring, tranque all valid '+JSON.stringify(sim.bad.slice(0,4)));
ok(sim.wins>0&&sim.ai>0&&sim.draws>0&&sim.bothSides>0,'games covered wins, Bori wins, draws and both-end plays '+JSON.stringify({w:sim.wins,a:sim.ai,t:sim.tranque,ties:sim.ties,d:sim.draws,p:sim.passes,both:sim.bothSides,noDouble:sim.noDouble,cap:sim.capicu,ch:sim.chuchazo}));
console.log('sim',JSON.stringify({wins:sim.wins,ai:sim.ai,tranque:sim.tranque,ties:sim.ties,draws:sim.draws,passes:sim.passes,both:sim.bothSides,capicu:sim.capicu,chuchazo:sim.chuchazo}));
await p.reload();await p.waitForTimeout(150);
// ---- forced scenarios
const setup=async(state)=>p.evaluate(s=>{roundId++;aiToken++;document.getElementById('welcomeScreen').style.display='none';document.getElementById('gameOverOverlay').classList.remove('show');
 openingKey=null;playerHand=s.p;aiHand=s.a;chain=s.c;boneyard=s.b;leftEnd=s.c.length?s.c[0].a:-1;rightEnd=s.c.length?s.c[s.c.length-1].b:-1;isPlayerTurn=s.turn!=='ai';gameActive=true;consecutivePasses=s.passes||0;selectedKey=null;lastMove=null;overInfo=null;overPending=false;noteText='';boriText='';render()},state);
const all=[];for(let a=0;a<=6;a++)for(let c=a;c<=6;c++)all.push({a,b:c});
const rest=(used)=>all.filter(t=>!used.some(u=>Math.min(u.a,u.b)===t.a&&Math.max(u.a,u.b)===t.b));
// both-end tile: ends 2 and 5, player holds 2-5
let P=[{a:2,b:5},{a:0,b:0}],A=[{a:6,b:6},{a:1,b:1}],C=[{a:2,b:3},{a:3,b:5}];
await setup({p:P,a:A,c:C,b:rest([...P,...A,...C])});
await p.click('.domino[data-key="2-5"]');
let st=await p.evaluate(()=>({sel:selectedKey,ghosts:document.querySelectorAll('.ghost').length,bar:document.getElementById('choiceBar').classList.contains('show'),prev:document.querySelectorAll('#choiceA svg').length+document.querySelectorAll('#choiceB svg').length,guide:document.getElementById('guide').textContent}));
ok(st.sel==='2-5'&&st.ghosts===2&&st.bar&&st.prev>=4,'both-end tile: two board destinations + two visual previews');
await p.click('#cancelChoice');st=await p.evaluate(()=>({sel:selectedKey,turn:isPlayerTurn,hand:playerHand.length,ghosts:document.querySelectorAll('.ghost').length}));
ok(st.sel===null&&st.turn&&st.hand===2&&st.ghosts===0,'cancel keeps the turn and the tile');
await p.click('.domino[data-key="2-5"]');await p.click('.ghost[data-side="right"]');
st=await p.evaluate(()=>({right:rightEnd,last:chain[chain.length-1],turn:isPlayerTurn,lastEl:!!document.querySelector('.btile.last .lasttag')}));
ok(st.right===2&&st.last.a===5&&st.last.b===2&&!st.turn&&st.lastEl,'ghost on end B places the tile there; last tile marked');
// duplicate taps: double click a single-end tile
P=[{a:3,b:4},{a:0,b:1}];A=[{a:6,b:6}];C=[{a:2,b:3}];await setup({p:P,a:A,c:C,b:rest([...P,...A,...C])});
await p.evaluate(()=>{const b=document.querySelector('.domino[data-key="3-4"]');b.click();b.click();handTap('0-1');});
st=await p.evaluate(()=>({hand:playerHand.length,chain:chain.length}));ok(st.hand===1&&st.chain===2,'double tap plays only once; taps during Bori turn ignored');
// unplayable tap explains, no dimming
P=[{a:0,b:1},{a:3,b:6}];A=[{a:6,b:6}];C=[{a:2,b:4}];await setup({p:P,a:A,c:C,b:rest([...P,...A,...C])});
await p.click('.domino[data-key="0-1"]');st=await p.evaluate(()=>({note:document.getElementById('note').textContent,op:getComputedStyle(document.querySelector('.domino[data-key="0-1"]')).opacity,draw:!document.getElementById('drawBtn').disabled,guide:document.getElementById('guide').textContent}));
ok(/no pega|does not fit/.test(st.note)&&st.op==='1','unplayable tap explains; tiles not dimmed');
ok(st.draw&&/Jalar|Draw/.test(st.guide),'no move: Draw enabled and explained');
// pass + tranque
P=[{a:0,b:1}];A=[{a:5,b:6}];C=[{a:2,b:2},{a:2,b:3}];await setup({p:P,a:A,c:C,b:[]});
st=await p.evaluate(()=>({pass:!document.getElementById('passBtn').disabled,guide:document.getElementById('guide').textContent}));
ok(st.pass&&/Paso|Pass/.test(st.guide),'empty boneyard, no move: Pass enabled and explained');
await p.evaluate(()=>{scheduleAI=ms=>{};});await p.click('#passBtn');await p.evaluate(()=>aiTurn());
st=await p.evaluate(()=>({active:gameActive,o:overInfo,ps:playerScore,as:aiScore}));
ok(!st.active&&st.o.kind==='tranque'&&st.o.winner==='player'&&st.o.points===11,'tranque: lower total wins the other total (1 vs 11)');
await p.waitForTimeout(1700);ok(await p.evaluate(()=>document.getElementById('gameOverOverlay').classList.contains('show')&&/Tranque|Blocked/.test(document.getElementById('goTitle').textContent)),'tranque conclusion shown');
await p.reload();await p.waitForTimeout(150);
// opening with the highest double
P=[{a:6,b:6},{a:1,b:2},{a:3,b:4}];A=[{a:5,b:5},{a:0,b:1}];await setup({p:P,a:A,c:[],b:rest([...P,...A])});
await p.evaluate(()=>{openingKey='6-6';render()});
st=await p.evaluate(()=>({pl:[...document.querySelectorAll('.domino.playable')].map(e=>e.dataset.key),guide:document.getElementById('guide').textContent}));
ok(st.pl.join()==='6-6'&&/6-6/.test(st.guide),'opening: only the highest double is playable, and the guide says so');
await p.click('.domino[data-key="1-2"]');ok(await p.evaluate(()=>chain.length===0&&/doble|double/.test(document.getElementById('note').textContent)),'other tiles cannot open (explained)');
await p.click('.domino[data-key="6-6"]');ok(await p.evaluate(()=>chain.length===1&&keyOf(chain[0])==='6-6'),'opens with 6-6');
const bo=await p.evaluate(()=>{scheduleAI=()=>{};roundId++;playerHand=[{a:1,b:2}];aiHand=[{a:3,b:3},{a:5,b:6},{a:4,b:4}];chain=[];leftEnd=-1;rightEnd=-1;openingKey='4-4';isPlayerTurn=false;gameActive=true;aiTurn();return keyOf(chain[0])});
ok(bo==='4-4','Bori opens with its highest double too');
// Capicú / Chuchazo definitions
const sp=await p.evaluate(()=>{const res={};const run=(name,hand,c)=>{scheduleAI=()=>{};later=()=>{};roundId++;playerHand=hand;aiHand=[{a:6,b:6}];chain=c;leftEnd=c[0].a;rightEnd=c[c.length-1].b;boneyard=[];openingKey=null;gameActive=true;isPlayerTurn=true;render();const k=keyOf(hand[0]);handTap(k);if(selectedKey)playSide('right');res[name]=overInfo&&overInfo.special};
 run('capicu',[{a:3,b:5}],[{a:3,b:1},{a:1,b:5}]);run('chuchazo',[{a:0,b:0}],[{a:0,b:4},{a:4,b:2}]);run('doubleBothEnds',[{a:4,b:4}],[{a:4,b:3},{a:3,b:4}]);run('sameEnds',[{a:5,b:2}],[{a:5,b:1},{a:1,b:5}]);run('plain',[{a:2,b:6}],[{a:2,b:3},{a:3,b:4}]);return res});
ok(sp.capicu==='capicu','Capicú: last non-double tile matching both different ends');
ok(sp.chuchazo==='chuchazo','Chuchazo: going out with the double blank');
ok(sp.doubleBothEnds===''&&sp.sameEnds===''&&sp.plain==='','no Capicú for a double, for equal ends, or for an ordinary finish; no "both" case');
await p.reload();await p.waitForTimeout(150);
P=[{a:3,b:5}];A=[{a:6,b:6},{a:0,b:1}];C=[{a:3,b:1},{a:1,b:5}];await setup({p:P,a:A,c:C,b:[]});
await p.evaluate(()=>{scheduleAI=()=>{};openingKey=null});await p.click('.domino[data-key="3-5"]');if(await p.evaluate(()=>!!selectedKey))await p.click('#choiceB');await p.waitForTimeout(1700);
st=await p.evaluate(()=>({sp:document.getElementById('goSpecial').textContent,show:document.getElementById('goSpecial').classList.contains('show'),score:playerScore}));
ok(st.show&&/Capicú/.test(st.sp)&&!/Chuchazo/.test(st.sp),'Capicú shown in the conclusion ('+st.sp+')');
ok(st.score===13,'winner scores loser pips (13)');
// Bori's message is never shown as current after the player moves
P=[{a:3,b:4},{a:1,b:1}];A=[{a:4,b:6},{a:5,b:5}];C=[{a:2,b:3}];await setup({p:P,a:A,c:C,b:rest([...P,...A,...C])});
await p.evaluate(()=>{scheduleAI=()=>{};boriText=L().b_play('2-3','B',0);lastMove={by:'ai',tile:{a:2,b:3},side:'right'};render()});
await p.click('.domino[data-key="3-4"]');
st=await p.evaluate(()=>({bori:document.getElementById('boriMsg').textContent,last:document.getElementById('lastMove').textContent,tag:document.querySelector('.lasttag').textContent}));
ok(st.bori===''&&/Tú/.test(st.last)&&/Tú/.test(st.tag),'after your move: Bori line cleared, last move and tag show you');
await p.evaluate(()=>aiTurn());st=await p.evaluate(()=>({bori:document.getElementById('boriMsg').textContent,last:document.getElementById('lastMove').textContent,tag:document.querySelector('.lasttag').textContent}));
ok(/Bori/.test(st.bori)&&/Bori/.test(st.last)&&/Bori/.test(st.tag),'after Bori moves: all three indicators show Bori');
// Bori fairness: same decision regardless of the player's hidden tiles
const fair=await p.evaluate(()=>{scheduleAI=()=>{};const res=[];for(const ph of [[{a:0,b:0}],[{a:6,b:5},{a:1,b:3}],[{a:2,b:2},{a:4,b:5},{a:0,b:6}]]){roundId++;playerHand=ph.map(x=>({...x}));aiHand=[{a:1,b:4},{a:4,b:4},{a:3,b:6}];chain=[{a:4,b:3}];leftEnd=4;rightEnd=3;boneyard=[];isPlayerTurn=false;gameActive=true;aiTurn();res.push(JSON.stringify(chain))}return new Set(res).size});
ok(fair===1,'Bori makes the same move whatever the player holds (no hidden knowledge)');
await p.reload();await p.waitForTimeout(150);
// stale callbacks: Bori starts, menu opened at once -> no move until continue
await p.evaluate(()=>{roundId++;startGame();});
const aiStarts=await p.evaluate(()=>!isPlayerTurn);
if(aiStarts){await p.click('#menuBtn');await p.waitForTimeout(1600);ok(await p.evaluate(()=>chain.length===0),'menu pauses Bori (no stale move)');await p.click('#startBtn');await p.waitForTimeout(1500);ok(await p.evaluate(()=>chain.length===1&&isPlayerTurn),'continue resumes Bori once')}
else{ok(true,'(player opened)');ok(true,'(player opened)')}
// protection: scores survive menu; restart and leave ask first
await p.evaluate(()=>{playerScore=17;aiScore=9;render()});
await p.click('#menuBtn');st=await p.evaluate(()=>({ps:playerScore,as:aiScore,btn:document.getElementById('startBtn').textContent,saved:document.getElementById('savedInfo').textContent}));
ok(st.ps===17&&st.as===9&&/Seguir|Keep/.test(st.btn)&&/17/.test(st.saved),'menu keeps game and accumulated points');
await p.click('#restartBtn');ok(await p.evaluate(()=>document.getElementById('confirm').classList.contains('show')&&playerScore===17),'start over asks first');
await p.click('#cKeep');await p.click('#startBtn');
await p.click('#topBack');ok(await p.evaluate(()=>document.getElementById('confirm').classList.contains('show')&&location.pathname.endsWith('recreation-domino.html')),'leaving asks first');await p.click('#cKeep');
const before=await p.evaluate(()=>JSON.stringify([playerHand,chain,playerScore,aiScore]));await p.reload();await p.waitForTimeout(150);
ok(await p.evaluate(b=>{return JSON.stringify([playerHand,chain,playerScore,aiScore])===b&&/Seguir|Keep/.test(document.getElementById('startBtn').textContent)},before),'reload restores the game and points');
// institutional completion hook fires once per hand
const inst=await p.evaluate(async()=>{let c=0,was=false;const el=document.getElementById('gameOverOverlay');new MutationObserver(()=>{const n=el.classList.contains('show');if(n&&!was)c++;was=n}).observe(el,{attributes:true,attributeFilter:['class']});
 scheduleAI=()=>{};const finish=()=>{roundId++;document.getElementById('welcomeScreen').style.display='none';playerHand=[{a:1,b:2}];aiHand=[{a:6,b:6}];chain=[{a:3,b:2}];leftEnd=3;rightEnd=2;boneyard=[];gameActive=true;isPlayerTurn=true;render();handTap('1-2');};
 finish();await new Promise(r=>setTimeout(r,1700));showWelcome();primaryStart();await new Promise(r=>setTimeout(r,100));document.getElementById('againBtn').click();await new Promise(r=>setTimeout(r,50));finish();await new Promise(r=>setTimeout(r,1700));return c});
ok(inst===2,'institutional completion signal once per hand, menu/continue does not double count ('+inst+')');
// language
await p.evaluate(()=>{document.getElementById('gameOverOverlay').classList.remove('show');setLang('en');startGame()});
st=await p.evaluate(()=>({draw:document.getElementById('drawBtn').textContent,turn:document.getElementById('turnBar').textContent,hand:document.getElementById('handLabel').textContent,menu:document.getElementById('lblMenu').textContent,lang:document.documentElement.lang,stored:localStorage.getItem('ritnome-bpm-lang')}));
ok(st.draw==='Draw'&&/turn/i.test(st.turn)&&/Your hand/.test(st.hand)&&st.menu==='Menu'&&st.lang==='en'&&st.stored==='en','English throughout and stored as the Ritnome preference');
await p.evaluate(()=>setLang('es'));
ok(!errs.length,'no page errors / native dialogs '+errs.join('|'));
await ctx.close();
// ---- layouts
for(const [n,w,h,d] of [['phone',390,844,2],['phone-small',360,740,2],['tablet',820,1100,1],['desktop',1280,900,1]]){
 const c=await mk(w,h,d,'es');const q=await c.newPage();const e2=[];q.on('pageerror',e=>e2.push(e.message));await q.goto(base+'/recreation-domino.html');await q.waitForTimeout(150);
 await q.click('#startBtn');
 await q.evaluate(()=>{let s=11;Math.random=()=>{s=(s*16807)%2147483647;return s/2147483647};scheduleAI=()=>{};later=()=>{};roundId++;startGame();let g=0;while(gameActive&&chain.length<16&&g++<300){if(isPlayerTurn){const pl=playerHand.filter(canPlay);if(!pl.length){boneyard.length?playerDraw():playerPass();continue}const t=pl[0];handTap(keyOf(t));if(selectedKey)playSide('right')}else aiTurn()}
  if(!gameActive){startGame();}
  // make sure it is the player's turn with a both-end choice open when possible
  isPlayerTurn=true;render();const both=playerHand.find(t=>canPlayAnySide(t).length===2&&leftEnd!==rightEnd);if(both)handTap(keyOf(both));});
 const m=await q.evaluate(()=>{const rows=[...document.querySelectorAll('.srow')];const dirOk=rows.every(r=>{const xs=[...r.children].map(e=>e.getBoundingClientRect().left);const rtl=r.classList.contains('rtl');for(let i=1;i<xs.length;i++){if(rtl?xs[i]>xs[i-1]:xs[i]<xs[i-1])return false}return true});
  const hand=document.querySelector('.domino');const bt=document.querySelector('.btile svg');const inView=e=>{const r=e.getBoundingClientRect();return r.width>0};
  return{ov:document.documentElement.scrollWidth-document.documentElement.clientWidth,rows:rows.length,dirOk,handW:hand?Math.round(hand.getBoundingClientRect().width):0,boardL:bt?Math.round(Math.max(bt.getBoundingClientRect().width,bt.getBoundingClientRect().height)):0,
   minBtn:Math.min(...[...document.querySelectorAll('.action-btn,.tbtn,.cbtn')].filter(e=>e.offsetParent).map(e=>e.getBoundingClientRect().height)),panelBottom:Math.round(document.getElementById('panel').getBoundingClientRect().bottom),vh:innerHeight,markers:document.querySelectorAll('.marker').length}});
 console.log(n,JSON.stringify(m));
 ok(m.ov<=0,n+' no horizontal overflow');ok(m.dirOk,n+' snake rows read in alternating directions');ok(m.markers===2,n+' both ends marked');
 ok(m.handW>=44,n+' hand tiles >=44px wide ('+m.handW+')');ok(m.boardL>=58,n+' board tiles >=58px long ('+m.boardL+')');ok(m.minBtn>=46,n+' buttons >=46px');ok(m.panelBottom<=m.vh,n+' hand panel stays in view');
 await q.screenshot({path:`${OUT}/after-${n}.png`});if(n==='phone')await q.screenshot({path:`${OUT}/after-${n}-full.png`,fullPage:true});
 ok(!e2.length,n+' no page errors');await c.close()}
// ---- one complete game with real timers, clicking only on-screen controls
{const c=await mk(390,844,1,'es');const q=await c.newPage();const e3=[];q.on('pageerror',e=>e3.push(e.message));await q.goto(base+'/recreation-domino.html');await q.waitForTimeout(150);await q.click('#startBtn');
 let steps=0,done=false;const t0=Date.now();
 while(!done&&Date.now()-t0<150000){await q.waitForTimeout(250);
  const s=await q.evaluate(()=>({over:document.getElementById('gameOverOverlay').classList.contains('show'),mine:gameActive&&isPlayerTurn,choice:document.getElementById('choiceBar').classList.contains('show'),draw:!document.getElementById('drawBtn').disabled,pass:!document.getElementById('passBtn').disabled,n:28-(playerHand.length+aiHand.length+boneyard.length+chain.length)}));
  if(s.n!==0){ok(false,'conservation during real-time game');break}
  if(s.over){done=true;break}
  if(!s.mine)continue;steps++;
  if(s.choice){await q.click(Math.random()<.5?'#choiceA':'#choiceB');continue}
  const pl=await q.$('.domino.playable');if(pl){await pl.click();continue}
  if(s.draw){await q.click('#drawBtn');continue}if(s.pass){await q.click('#passBtn');continue}}
 ok(done&&steps>0,'complete game played through the on-screen controls with real Bori timing ('+steps+' player actions)');
 ok(await q.evaluate(()=>/\d/.test(document.getElementById('goPlayerScore').textContent)&&document.getElementById('goLeft').children.length===2),'conclusion shows scores and the tiles left');
 await q.click('#againBtn');ok(await q.evaluate(()=>gameActive&&playerHand.length+aiHand.length===14&&!document.getElementById('gameOverOverlay').classList.contains('show')),'another hand deals 7/7, points kept');
 ok(!e3.length,'real-time game: no page errors');await c.close()}
// choice preview picture
{const c=await mk(390,844,2,'es');const q=await c.newPage();await q.goto(base+'/recreation-domino.html');await q.waitForTimeout(150);await q.click('#startBtn');
 await q.evaluate(()=>{scheduleAI=()=>{};roundId++;chain=[{a:2,b:6},{a:6,b:6},{a:6,b:1},{a:1,b:4},{a:4,b:4},{a:4,b:0},{a:0,b:3},{a:3,b:5}];leftEnd=2;rightEnd=5;playerHand=[{a:2,b:5},{a:0,b:0},{a:1,b:3},{a:5,b:6},{a:2,b:2}];
  const used=[...chain,...playerHand].map(keyOf);const rest=createAllTiles().filter(t=>!used.includes(keyOf(t)));aiHand=rest.splice(0,5);boneyard=rest;gameActive=true;isPlayerTurn=true;lastMove={by:'ai',tile:{a:3,b:5},side:'right'};boriText=L().b_play('3-5','B',0);render();handTap('2-5')});
 await q.screenshot({path:OUT+'/after-choice-phone.png'});await c.close()}
// welcome + game over pictures
{const c=await mk(390,844,2,'es');const q=await c.newPage();await q.goto(base+'/recreation-domino.html');await q.waitForTimeout(150);await q.screenshot({path:OUT+'/after-welcome-phone.png'});
 await q.click('#startBtn');await q.evaluate(()=>{scheduleAI=()=>{};roundId++;openingKey=null;playerHand=[{a:3,b:5}];aiHand=[{a:6,b:5},{a:0,b:2}];chain=[{a:3,b:1},{a:1,b:5}];leftEnd=3;rightEnd=5;boneyard=[];gameActive=true;isPlayerTurn=true;render();handTap('3-5');if(selectedKey)playSide('right')});await q.waitForTimeout(1800);await q.screenshot({path:OUT+'/after-gameover-phone.png'});await c.close()}
console.log(`PASS ${pass} FAIL ${fail}`);process.exitCode=fail?1:0;await b.close();srv.close()});
