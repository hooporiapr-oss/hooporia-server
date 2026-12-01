// Solitario Boricua (naipes-solitario.html): artwork loading, layouts, Spanish first + English, tap to move, drag and drop,
// invalid drops, undo, hints, automatic foundation moves, saving, draw one/three, six backs, enlargement, new game
// confirmation, restart, victory once, and institutional reporting (one completed game per win). Env: RITNOME_BPM_DIR.
'use strict';
const express = require('express'), http = require('http'), { chromium, devices } = require('playwright');
const BPM = process.env.RITNOME_BPM_DIR; if (!BPM) { console.log('skip: RITNOME_BPM_DIR not set'); process.exit(0); }
let pass = 0, fail = 0; const ok = (c, n) => { if (c) pass++; else { fail++; console.log('✘ FAIL ' + n); } };
const SAVE = 'naipes-solitario-v1';
const C = (id, up = true) => ({ id, up });
const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
const blank = () => ({ v: 1, seed: 1, draw: 1, stock: [], waste: [], found: { S: [], H: [], D: [], C: [] }, tab: [[], [], [], [], [], [], []], moves: 0, recycles: 0, idle: 0, won: false });
// A legal 52-card position for tests: the given placements, and every other card in the deck (face down).
function fill(st) {
  const used = new Set([...st.stock, ...st.waste, ...Object.values(st.found).flat(), ...st.tab.flat()].map((c) => c.id));
  for (const s of ['S', 'H', 'D', 'C']) for (const r of RANKS) if (!used.has(r + s)) st.stock.push(C(r + s, false));
  return st;
}
const app = express(); app.use(express.static(BPM)); const srv = http.createServer(app);
srv.listen(0, '127.0.0.1', async () => {
  const base = 'http://127.0.0.1:' + srv.address().port;
  const b = await chromium.launch();
  const errors = [];
  async function open(opts, saved, hash, lang) {
    const ctx = await b.newContext({ deviceScaleFactor: 1, ...opts });
    await ctx.addInitScript(([k, v, l]) => { try { if (sessionStorage.getItem('seeded')) return; sessionStorage.setItem('seeded', '1'); if (v) localStorage.setItem(k, v); if (l) localStorage.setItem('ritnome-bpm-lang', l); } catch (e) {} }, [SAVE, saved ? JSON.stringify(saved) : null, lang || null]);
    const p = await ctx.newPage();
    p.on('pageerror', (e) => errors.push(e.message)); p.on('dialog', (d) => { errors.push('native dialog'); d.dismiss(); });
    await p.goto(base + '/naipes-solitario.html' + (hash || ''));
    await p.waitForSelector('html[data-ready]');
    return { ctx, p };
  }
  const st = (p) => p.evaluate(() => JSON.parse(JSON.stringify(window.Solitario.state)));
  const center = (p, id) => p.evaluate((i) => { const r = document.querySelector(`.card[data-id="${i}"]`).getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + Math.min(r.height / 2, 24) }; }, id);
  const tap = async (p, id) => { const c = await center(p, id); await p.mouse.click(c.x, c.y); await p.waitForTimeout(350); };
  const save = (state, o = {}) => ({ state, hist: [], opts: { draw: state.draw, auto: true, easy: true, back: 'la-isla', ...o } });

  // 1. layouts and artwork
  const sizes = [['phone', devices['iPhone 13'], 44], ['phone-landscape', { viewport: { width: 844, height: 390 } }, 44], ['tablet', { viewport: { width: 820, height: 1180 } }, 95], ['desktop', { viewport: { width: 1440, height: 900 } }, 120], ['tv', { viewport: { width: 1920, height: 1080 } }, 150]];
  for (const [name, o, minW] of sizes) {
    const { ctx, p } = await open({ ...o, deviceScaleFactor: 1 });
    await p.waitForFunction(() => [...document.querySelectorAll('.card img')].every((i) => i.complete), null, { timeout: 15000 }).catch(() => {});
    const r = await p.evaluate(() => {
      const imgs = [...document.querySelectorAll('.card img')];
      const cw = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--cw'));
      const tools = [...document.querySelectorAll('.tool')].map((t) => t.getBoundingClientRect());
      const cards = [...document.querySelectorAll('.card')].map((c) => c.getBoundingClientRect());
      return { n: imgs.length, loaded: imgs.filter((i) => i.naturalWidth > 0).length, cw, ovf: document.documentElement.scrollWidth > innerWidth + 1,
        tools: tools.every((t) => t.height >= 44 && t.width >= 44), inside: cards.every((c) => c.left >= -1 && c.right <= innerWidth + 1 && c.bottom <= innerHeight + 1),
        src: imgs.every((i) => /^\/naipes\/cards\/laisla-(front|back)-[a-z0-9-]+\.webp$/.test(i.getAttribute('src'))) };
    });
    ok(r.n === 52 && r.loaded === 52, `${name}: 52 cards, all artwork loaded (${r.loaded})`);
    ok(r.src, `${name}: only approved Naipes Boricuas artwork is used`);
    ok(r.cw >= minW, `${name}: cards are large (${r.cw}px wide)`);
    ok(!r.ovf && r.inside, `${name}: everything fits the screen`);
    ok(r.tools, `${name}: toolbar buttons are at least 44px`);
    await ctx.close();
  }

  // 2. Spanish first, English toggle, persistence
  {
    const { ctx, p } = await open({ viewport: { width: 1280, height: 800 } });
    const es = await p.evaluate(() => ({ lang: document.documentElement.lang, title: document.title, tools: [...document.querySelectorAll('.tool b')].map((x) => x.textContent).join('|') }));
    ok(es.lang === 'es' && /^Solitario Boricua/.test(es.title) && es.tools === 'Deshacer|Pista|Ver carta|Nuevo juego|Ajustes', 'Spanish first');
    await p.click('#lang');
    const en = await p.evaluate(() => ({ lang: document.documentElement.lang, title: document.title, tools: [...document.querySelectorAll('.tool b')].map((x) => x.textContent).join('|'), aria: document.querySelector('.card[data-up="1"]').getAttribute('aria-label') }));
    ok(en.lang === 'en' && /^Boricua Solitaire/.test(en.title) && en.tools === 'Undo|Hint|View card|New game|Settings' && / of /.test(en.aria), 'English toggle (labels and card names)');
    await p.click('#opts'); ok(/Card back/.test(await p.textContent('#settings')) && /How to play/.test(await p.textContent('#settings')), 'settings in English');
    await p.click('#closeSet'); await p.reload(); await p.waitForSelector('html[data-ready]');
    ok((await p.evaluate(() => document.documentElement.lang)) === 'en', 'language choice is remembered');
    await ctx.close();
  }

  // 3. tap the deck, tap to move, drag and drop, invalid drop, undo, saving
  {
    const s0 = blank(); s0.tab[0] = [C('5S', false), C('9C')]; s0.tab[1] = [C('6D', false), C('8H')]; s0.tab[2] = [C('7H', false), C('8D')]; s0.tab[3] = [C('KD')]; s0.tab[5] = [C('3C', false), C('7S')]; fill(s0);
    const { ctx, p } = await open({ viewport: { width: 1280, height: 860 } }, save(s0, { auto: false }));
    let s = await st(p);
    ok(s.tab[1].map((c) => c.id).join() === '6D,8H', 'saved game restored exactly');
    const before = JSON.stringify(s);
    await tap(p, '8H'); s = await st(p);
    ok(s.tab[0].map((c) => c.id).join() === '5S,9C,8H' && s.tab[1][0].up, 'tap to move: 8♥ goes onto 9♣ and the hidden card turns over');
    await p.click('#undo'); await p.waitForTimeout(200);
    ok(JSON.stringify(await st(p)) === before, 'undo restores the exact previous position');
    // drag 8♦ onto 9♣
    const from = await center(p, '8D'), to = await center(p, '9C');
    await p.mouse.move(from.x, from.y); await p.mouse.down(); await p.mouse.move(from.x + 30, from.y + 10, { steps: 4 });
    const lifted = await p.evaluate(() => !!document.querySelector('.card.drag'));
    await p.mouse.move(to.x, to.y + 40, { steps: 8 }); await p.mouse.up(); await p.waitForTimeout(350);
    s = await st(p);
    ok(lifted && s.tab[0].map((c) => c.id).join() === '5S,9C,8D', 'drag and drop: 8♦ dragged onto 9♣ (card lifts while dragging)');
    // invalid drop: 7♠ onto K♦ is not legal
    const snap = JSON.stringify(s); const f2 = await center(p, '7S'), t2 = await center(p, 'KD');
    await p.mouse.move(f2.x, f2.y); await p.mouse.down(); await p.mouse.move(t2.x, t2.y + 40, { steps: 10 }); await p.mouse.up(); await p.waitForTimeout(400);
    const back = await p.evaluate(() => { const c = document.querySelector('.card[data-id="7S"]'); return !c.classList.contains('drag'); });
    ok(JSON.stringify(await st(p)) === snap && back, 'an illegal drop changes nothing and the card returns');
    // tapping a card with no move gives gentle feedback, no change
    await tap(p, 'KD');
    ok(JSON.stringify(await st(p)) === snap && !(await p.isHidden('#toast')), 'a card with no move: gentle message, nothing changes');
    // the deck
    const s3 = await st(p); await p.click('.card[data-id="' + s3.stock[s3.stock.length - 1].id + '"]', { force: true }); await p.waitForTimeout(300);
    const s4 = await st(p); ok(s4.waste.length === 1 && s4.stock.length === s3.stock.length - 1, 'tap the deck: one card is turned');
    // saving across reload
    await p.reload(); await p.waitForSelector('html[data-ready]');
    ok(JSON.stringify(await st(p)) === JSON.stringify(s4) && (await p.evaluate(() => window.Solitario.history.size())) >= 2, 'the game and its undo history are saved automatically');
    await ctx.close();
  }

  // 4. automatic foundation moves (on/off) and hints
  {
    const s0 = blank(); s0.tab[0] = [C('AS', false), C('2H')]; s0.tab[1] = [C('3S')]; fill(s0);
    let { ctx, p } = await open({ viewport: { width: 1280, height: 860 } }, save(s0, { auto: true }));
    await tap(p, '2H'); let s = await st(p);
    ok(s.found.S.length === 1 && s.tab[0].length === 0, 'automatic: the Ace uncovered by a move goes up to its pile by itself');
    await ctx.close();
    ({ ctx, p } = await open({ viewport: { width: 1280, height: 860 } }, save(s0, { auto: false })));
    await tap(p, '2H'); s = await st(p);
    ok(!s.found.S.length && s.tab[0][0].id === 'AS' && s.tab[0][0].up, 'automatic moves can be turned off in Settings');
    await p.click('#hint'); await p.waitForTimeout(200);
    ok(await p.evaluate(() => document.querySelector('.card[data-id="AS"]').classList.contains('hint')), 'hint highlights the card to play (A♠ to its pile)');
    await p.click('#opts'); await p.click('#autoF'); await p.click('#closeSet'); await p.waitForTimeout(400);
    s = await st(p); ok(s.found.S.length === 1, 'turning automatic moves on plays the waiting Ace');
    await ctx.close();
  }

  // 5. settings: draw three, six backs, new game confirmation, restart
  {
    const { ctx, p } = await open({ viewport: { width: 1280, height: 860 } });
    await p.click('#opts');
    ok((await p.$$('#backs .back')).length === 6, 'six card backs to choose from');
    await p.click('#backs .back:nth-child(2)');
    const coqui = await p.evaluate(() => [...document.querySelectorAll('.card[data-up="0"] img')].every((i) => /laisla-back-coqui/.test(i.getAttribute('src'))));
    ok(coqui, 'choosing the Coquí back changes every face-down card');
    await p.click('[data-draw="3"]');
    ok(await p.isVisible('#drawNote'), 'draw three applies to the next game (note shown)');
    await p.click('#closeSet');
    let s = await st(p); await p.click('.card[data-id="' + s.stock[s.stock.length - 1].id + '"]', { force: true }); await p.waitForTimeout(250);
    ok((await st(p)).waste.length === 1, 'current game keeps drawing one');
    await p.click('#new'); ok(await p.isVisible('#confirm'), 'a game in progress asks before starting a new one');
    await p.click('#confNo'); ok((await st(p)).waste.length === 1, '"Keep playing" keeps the game');
    await p.click('#new'); await p.click('#confYes'); await p.waitForTimeout(300);
    s = await st(p); ok(s.draw === 3 && s.moves === 0, 'new game uses draw three');
    await p.click('.card[data-id="' + s.stock[s.stock.length - 1].id + '"]', { force: true }); await p.waitForTimeout(300);
    s = await st(p); ok(s.waste.length === 3, 'draw three turns three cards');
    const fan = await p.evaluate((ids) => ids.map((i) => document.querySelector(`.card[data-id="${i}"]`).getBoundingClientRect().left), s.waste.map((c) => c.id));
    ok(fan[0] < fan[1] && fan[1] < fan[2], 'the three turned cards are fanned so each is visible');
    const seed = s.seed; await p.click('#opts'); await p.click('#restart'); await p.waitForTimeout(300);
    s = await st(p); ok(s.seed === seed && s.moves === 0 && !s.waste.length, 'restart deals the same game again');
    ok((await p.evaluate(() => window.Solitario.opts.back)) === 'coqui', 'the chosen back is remembered');
    await ctx.close();
  }

  // 6. enlargement: press and hold, and "View card" mode
  {
    const { ctx, p } = await open({ viewport: { width: 1280, height: 860 } });
    const s = await st(p); const id = s.tab[6][6].id; const c = await center(p, id);
    await p.mouse.move(c.x, c.y); await p.mouse.down(); await p.waitForTimeout(700); await p.mouse.up();
    await p.waitForFunction(() => { const i = document.getElementById('viewImg'); return !document.getElementById('viewer').hidden && i.complete && i.naturalWidth >= 700; }, null, { timeout: 8000 }).catch(() => {});
    const v = await p.evaluate(() => ({ open: !document.getElementById('viewer').hidden, src: document.getElementById('viewImg').getAttribute('src'), w: document.getElementById('viewImg').naturalWidth, name: document.getElementById('viewName').textContent }));
    ok(v.open && /^\/naipes\/large\//.test(v.src) && v.w === 768 && /de /.test(v.name), 'press and hold: the card opens large with its name');
    ok(JSON.stringify(await st(p)) === JSON.stringify(s), 'enlarging never moves a card');
    await p.click('#viewClose'); await p.click('#view');
    ok((await p.getAttribute('#view', 'aria-pressed')) === 'true', '"View card" mode is clearly marked');
    await tap(p, s.tab[3][3].id);
    ok(!(await p.isHidden('#viewer')) && JSON.stringify(await st(p)) === JSON.stringify(s), 'in "View card" mode a tap enlarges instead of moving');
    await ctx.close();
  }

  // 7. victory (gentle finish, once) and institutional reporting
  {
    const s0 = blank(); for (const su of ['S', 'H', 'D', 'C']) s0.found[su] = RANKS.slice(0, 11).map((r) => C(r + su));
    s0.tab[0] = [C('KS'), C('QH')]; s0.tab[1] = [C('KH'), C('QS')]; s0.tab[2] = [C('KD')]; s0.tab[3] = [C('KC'), C('QD')]; s0.tab[4] = [C('QC')];
    const ctx = await b.newContext({ viewport: { width: 1280, height: 860 } });
    const reported = [];
    await ctx.route('https://institutional.ritnome.com/ritnome-institutional.js', (r) => r.fulfill({ contentType: 'application/javascript', body: `window.RitnomeInstitutional={mode:'active',start(){window.__started=1},checkpoint(){},progress(x){window.__progress=(window.__progress||[]).concat([x])}};document.dispatchEvent(new Event('ritnome:ready'));` }));
    await ctx.addInitScript(([k, v]) => { if (sessionStorage.getItem('seeded')) return; sessionStorage.setItem('seeded', '1'); localStorage.setItem(k, v); }, [SAVE, JSON.stringify(save(s0, { auto: true }))]);
    const p = await ctx.newPage(); p.on('pageerror', (e) => errors.push(e.message));
    await p.goto(base + '/naipes-solitario.html#rl=TESTCODE'); await p.waitForSelector('html[data-ready]');
    ok(await p.evaluate(() => !document.getElementById('brand').hasAttribute('href')), 'institutional launch: no link away from the game');
    await tap(p, 'QC'); // Q♣ onto K♦ starts the play; everything is face up, so the game finishes itself
    await p.waitForSelector('#winOverlay.show', { timeout: 10000 }).catch(() => {});
    let s = await st(p);
    ok(s.won && await p.isVisible('#winOverlay') && /Lo lograste/.test(await p.textContent('#winOverlay')), 'victory: the game finishes itself and celebrates');
    ok(await p.evaluate(() => !document.getElementById('confetti').hidden), 'celebration animation runs');
    await p.waitForTimeout(300);
    let prog = await p.evaluate(() => window.__progress || []);
    ok(prog.length === 1 && prog[0].result.completed === 1 && await p.evaluate(() => window.__started === 1), 'institutional: one completed game reported');
    await p.click('#winLook'); await p.click('#undo'); await p.waitForTimeout(300);
    ok(!(await st(p)).won && await p.isHidden('#winOverlay'), 'undo after winning reopens the table');
    // win the same game again: the celebration shows again, but the game is not reported twice
    let s2 = await st(p);
    for (let k = 0; k < 6 && !s2.won; k++) { const h = await p.evaluate(() => window.Solitario.K.hint(window.Solitario.state)); if (!h || h.draw) break; const id = await p.evaluate((hh) => { const S = window.Solitario.state; const pile = hh.from.t === 'waste' ? S.waste : hh.from.t === 'found' ? S.found[hh.from.s] : S.tab[hh.from.c]; return pile[hh.from.i === undefined ? pile.length - 1 : hh.from.i].id; }, h); await tap(p, id); s2 = await st(p); }
    await p.waitForSelector('#winOverlay.show', { timeout: 8000 }).catch(() => {});
    prog = await p.evaluate(() => window.__progress || []);
    ok((await st(p)).won && await p.isVisible('#winOverlay') && prog.length === 1, 'winning the same game again celebrates again but is not counted twice');
    await p.click('#winNew'); await p.waitForTimeout(400);
    s = await st(p); ok(!s.won && s.moves === 0 && await p.isHidden('#winOverlay'), 'a new game starts from the celebration');
    // win this next game too (constructed position): reported as a second completed game
    const s1 = blank(); for (const su of ['S', 'H', 'D', 'C']) s1.found[su] = RANKS.slice(0, 12).map((r) => C(r + su)); s1.tab[0] = [C('KS')]; s1.tab[1] = [C('KH')]; s1.tab[2] = [C('KD')]; s1.tab[3] = [C('KC', true)];
    await p.evaluate((x) => { localStorage.setItem('naipes-solitario-v1', JSON.stringify({ state: x, hist: [], opts: { draw: 1, auto: false, easy: true, back: 'la-isla' }, winShown: false })); }, s1);
    await p.reload(); await p.waitForSelector('html[data-ready]'); await p.waitForTimeout(300);
    for (const id of ['KS', 'KH', 'KD', 'KC']) await tap(p, id);
    await p.waitForSelector('#winOverlay.show', { timeout: 8000 }).catch(() => {});
    prog = await p.evaluate(() => window.__progress || []);
    ok(prog.length === 1 && prog[0].result.completed === 1 && (await st(p)).won, 'after a reload the page reports its own completed games from zero (one more win → one more report)');
    await ctx.close();
  }


  // institutional desk: the staff banner is a fixed bar at the bottom; it must never cover the game's own buttons
  for (const [name, o] of [['ipad', devices['iPad (gen 7)']], ['phone', devices['iPhone 13']], ['tv', { viewport: { width: 1920, height: 1080 } }]]) {
    const { ctx, p } = await open({ ...o, deviceScaleFactor: 1 });
    await p.evaluate(() => { const css = document.createElement('style'); css.textContent = '.ri-banner{position:fixed;left:0;right:0;bottom:0;z-index:2147483000;display:flex;align-items:center;justify-content:space-between;gap:12px;padding:10px 14px;background:#0f1a1f;border-top:3px solid #4fd1c5;font:600 16px/1.3 system-ui}.ri-banner button{font-size:16px;padding:12px 18px;border:2px solid #4fd1c5}'; document.head.appendChild(css); document.documentElement.classList.add('ritnome-institutional'); const bn = document.createElement('div'); bn.className = 'ri-banner'; bn.innerHTML = '<span>Lista</span><span><button class="ri-fin">Finalizar actividad</button></span>'; document.documentElement.appendChild(bn); window.dispatchEvent(new Event('resize')); });
    await p.waitForTimeout(350);
    const r = await p.evaluate(() => { const q = document.querySelector('.ri-banner').getBoundingClientRect(); return [...document.querySelectorAll('.tool:not([hidden])')].filter((t) => { const x = t.getBoundingClientRect(); return !(x.right <= q.left || x.left >= q.right || x.bottom <= q.top + 1 || x.top >= q.bottom); }).length; });
    ok(r === 0, `${name}: with the institutional banner showing, no game button is covered`);
    const reach = async (open, sel) => { await p.evaluate((o) => document.querySelector(o).click(), open); await p.waitForTimeout(250); return p.evaluate((ss) => ss.every((q) => { const el = document.querySelector(q); el.scrollIntoView({ block: 'center' }); const x = el.getBoundingClientRect(); const top = document.elementFromPoint(x.left + x.width / 2, x.top + x.height / 2); return el === top || el.contains(top); }), sel); };
    ok(await reach('#opts', ['#closeSet', '#restart']), `${name}: with the banner showing, the settings buttons can be reached`);
    await p.evaluate(() => document.getElementById('closeSet').click());
    await ctx.close();
  }

  // 8. non-institutional page keeps its link home; no countdown, no wagering words; no native dialogs
  {
    const { ctx, p } = await open({ viewport: { width: 1280, height: 860 } });
    const txt = await p.evaluate(() => document.body.innerText + ' ' + [...document.querySelectorAll('[data-k]')].map((n) => n.textContent).join(' '));
    ok(await p.evaluate(() => document.getElementById('brand').getAttribute('href') === '/'), 'outside the desk, the logo links home');
    ok(!/apuesta|wager|bet\b|cuenta regresiva|countdown|tiempo restante|time left|\bpuntos\b|score/i.test(txt), 'no countdown, wagering or score pressure');
    ok(await p.isVisible('#full'), 'full-screen button available');
    await ctx.close();
  }
  ok(!errors.length, 'no page errors or native dialogs ' + errors.join(' | '));
  await b.close(); srv.close();
  console.log(`Naipes Solitario: PASS ${pass} / FAIL ${fail}`); process.exit(fail ? 1 : 0);
});
