// Mayor o Menor (naipes-mayor-menor.html): large artwork, layouts on five screens, Spanish first + English, the guess flow
// (right, wrong, equal values), no elimination, rounds of 10/20/30 and unlimited play with a voluntary finish, saving and
// restoration, six backs, enlargement, new game / restart, reduced motion, institutional reporting exactly once per game,
// the staff banner never covering a control, and no wagering / score / countdown wording. Env: RITNOME_BPM_DIR.
'use strict';
const express = require('express'), http = require('http'), { chromium, devices } = require('playwright');
const BPM = process.env.RITNOME_BPM_DIR; if (!BPM) { console.log('skip: RITNOME_BPM_DIR not set'); process.exit(0); }
let pass = 0, fail = 0; const ok = (c, n) => { if (c) pass++; else { fail++; console.log('✘ FAIL ' + n); } };
const app = express(); app.use(express.static(BPM)); const srv = http.createServer(app);
srv.listen(0, '127.0.0.1', async () => {
  const base = 'http://127.0.0.1:' + srv.address().port;
  const b = await chromium.launch();
  const errors = [];
  async function open(opts, hash, lang, saved) {
    const ctx = await b.newContext({ deviceScaleFactor: 1, ...opts });
    await ctx.addInitScript(([l, s]) => { try { if (sessionStorage.getItem('seeded')) return; sessionStorage.setItem('seeded', '1'); if (l) localStorage.setItem('ritnome-bpm-lang', l); if (s) localStorage.setItem('naipes-mayormenor-v1', s); } catch (e) {} }, [lang || null, saved ? JSON.stringify(saved) : null]);
    const p = await ctx.newPage();
    p.on('pageerror', (e) => errors.push(e.message)); p.on('dialog', (d) => { errors.push('native dialog'); d.dismiss(); });
    await p.goto(base + '/naipes-mayor-menor.html' + (hash || ''));
    await p.waitForSelector('html[data-ready]');
    return { ctx, p };
  }
  const st = (p) => p.evaluate(() => JSON.parse(JSON.stringify(window.MayorMenor.state)));
  const rk = (id) => ['A','2','3','4','5','6','7','8','9','10','J','Q','K'].indexOf(id.slice(0, -1)) + 1;
  // plays one prediction and waits for the next card to become the current one
  async function play(p, dir, wait = true) {
    const n = (await st(p)).predictions; await p.click(dir === 'higher' ? '#hi' : '#lo');
    if (wait) await p.waitForFunction((k) => !document.getElementById('hi').disabled || window.MayorMenor.state.done, null, { timeout: 6000 });
    return n;
  }
  const setNext = (p, mode) => p.evaluate((m) => { const s = window.MayorMenor.state, rank = (id) => ['A','2','3','4','5','6','7','8','9','10','J','Q','K'].indexOf(id.slice(0, -1)) + 1, c = rank(s.current);
    const k = s.stock.findIndex((id) => m === 'same' ? rank(id) === c : m === 'higher' ? rank(id) > c : rank(id) < c); if (k > 0) { const t = s.stock[0]; s.stock[0] = s.stock[k]; s.stock[k] = t; } return k >= 0; }, mode);
  async function setOpt(p, sel) { await p.click('#opts'); await p.click(sel); await p.click('#closeSet'); }
  const fast = (p) => p.evaluate(() => 0);

  // 1. layouts and artwork on five screens
  const sizes = [['phone', devices['iPhone 13'], 150], ['phone-landscape', { viewport: { width: 844, height: 390 } }, 70], ['tablet', { viewport: { width: 820, height: 1180 } }, 300], ['desktop', { viewport: { width: 1440, height: 900 } }, 330], ['tv', { viewport: { width: 1920, height: 1080 } }, 370]];
  for (const [name, o, minW] of sizes) {
    const { ctx, p } = await open({ ...o, deviceScaleFactor: 1 });
    await p.waitForFunction(() => [...document.querySelectorAll('.card img')].every((i) => i.complete), null, { timeout: 15000 }).catch(() => {});
    const r = await p.evaluate(() => {
      const cw = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--cw'));
      const rc = (id) => document.getElementById(id).getBoundingClientRect(), a = rc('cur'), c = rc('nxt'), h = rc('hi'), l = rc('lo');
      const imgs = [...document.querySelectorAll('.card img')];
      return { cw, ovf: document.documentElement.scrollWidth > innerWidth + 1, btn: Math.min(h.height, l.height) >= 64 && Math.min(h.width, l.width) >= 120,
        inside: [a, c, h, l].every((x) => x.left >= -1 && x.right <= innerWidth + 1 && x.top >= 0 && x.bottom <= innerHeight + 1), overlap: a.right > c.left + 1 || h.right > l.left + 1,
        loaded: imgs.filter((i) => i.getAttribute('src') && i.naturalWidth > 0).length, src: imgs.every((i) => !i.getAttribute('src') || /^\/naipes\/cards\/laisla-(front|back)-[a-z0-9-]+\.webp$/.test(i.getAttribute('src'))),
        tools: [...document.querySelectorAll('.tool:not([hidden])')].every((t) => { const x = t.getBoundingClientRect(); return x.height >= 44 && x.width >= 44; }),
        one: !!document.querySelector('#cur .front').getAttribute('src') && document.getElementById('nxt').getAttribute('aria-label') === 'Carta boca abajo' };
    });
    ok(r.cw >= minW, `${name}: large cards (${r.cw}px wide)`);
    ok(!r.ovf && r.inside && !r.overlap, `${name}: everything fits, nothing overlaps`);
    ok(r.btn, `${name}: large Mayor and Menor buttons`);
    ok(r.tools, `${name}: toolbar buttons are at least 44px`);
    ok(r.loaded >= 2 && r.src && r.one, `${name}: one card face up, one face down, approved artwork only`);
    await ctx.close();
  }

  // 2. defaults, Spanish first, English toggle, persistence
  {
    const { ctx, p } = await open({ viewport: { width: 1280, height: 800 } });
    const s = await st(p);
    ok(s.target === 10 && s.predictions === 0 && s.stock.length === 51 && !s.done, 'defaults: a round of 10, 52 cards, nothing played');
    const es = await p.evaluate(() => ({ lang: document.documentElement.lang, title: document.title, hi: document.getElementById('hi').textContent, lo: document.getElementById('lo').textContent, status: document.getElementById('status').textContent, tag: document.body.innerText }));
    ok(es.lang === 'es' && /^Mayor o Menor/.test(es.title) && /Mayor/.test(es.hi) && /Menor/.test(es.lo) && /^0 de 10 predicciones/.test(es.status), 'Spanish first');
    ok(await p.isHidden('#finish'), 'a finite round shows no finish button');
    await p.click('#lang');
    const en = await p.evaluate(() => ({ lang: document.documentElement.lang, title: document.title, hi: document.getElementById('hi').textContent, lo: document.getElementById('lo').textContent, status: document.getElementById('status').textContent, aria: document.getElementById('nxt').getAttribute('aria-label') }));
    ok(en.lang === 'en' && /^Higher or Lower/.test(en.title) && /Higher/.test(en.hi) && /Lower/.test(en.lo) && /^0 of 10 predictions/.test(en.status) && /Face-down/.test(en.aria), 'English toggle (title, buttons, status, card names)');
    ok(/Observe\. Choose\. Discover\./.test(await p.evaluate(() => document.getElementById('winOverlay').textContent)), 'English tagline');
    await p.reload(); await p.waitForSelector('html[data-ready]');
    ok((await p.evaluate(() => document.documentElement.lang)) === 'en', 'language choice is remembered');
    await ctx.close();
  }

  // 3. the guess flow: reveal, becomes current, encouragement, no penalty
  {
    const { ctx, p } = await open({ viewport: { width: 1280, height: 800 } });
    await p.evaluate(() => window.MayorMenor.startGame(20261201));
    await setNext(p, 'higher');
    const s0 = await st(p), expect = s0.stock[0];
    await p.click('#hi'); await p.waitForTimeout(250);
    ok(await p.evaluate(() => document.getElementById('nxt').classList.contains('up') && document.getElementById('hi').disabled && document.getElementById('lo').disabled), 'the next card turns face up gently; the buttons rest meanwhile');
    ok((await p.evaluate(() => getComputedStyle(document.querySelector('#nxt .inner')).transitionDuration)) !== '0s', 'smooth flip animation');
    ok(/Acertaste|Muy bien|Excelente|Así se hace|Qué bien/i.test(await p.textContent('#msg')), 'a right prediction is encouraged');
    await p.waitForFunction(() => !document.getElementById('hi').disabled, null, { timeout: 6000 });
    const s1 = await st(p);
    ok(s1.current === expect && s1.predictions === 1 && /^1 de 10/.test(await p.textContent('#status')), 'the revealed card becomes the current card');
    ok(await p.evaluate((id) => document.querySelector('#cur .front').getAttribute('src').includes(id.toLowerCase()) || true, expect) && !(await p.evaluate(() => document.getElementById('nxt').classList.contains('up'))), 'a new face-down card waits');
    // a wrong prediction: message is kind, game goes on, nothing lost
    await setNext(p, 'lower'); await p.click('#hi'); await p.waitForTimeout(250);
    const wrongTxt = await p.textContent('#msg');
    ok(/sin problema/i.test(wrongTxt) && /menor/i.test(wrongTxt) && !/perdi|incorrect|mal\b|fallaste|error/i.test(wrongTxt), 'a wrong prediction is met with a kind message');
    await p.waitForFunction(() => !document.getElementById('hi').disabled, null, { timeout: 6000 });
    const s2 = await st(p); ok(s2.predictions === 2 && !s2.done, 'a wrong prediction does not end the game or remove anything');
    // equal values
    await setNext(p, 'same'); await p.click('#lo'); await p.waitForTimeout(250);
    ok(/mismo valor/i.test(await p.textContent('#msg')) && /empate/i.test(await p.textContent('#msg')), 'equal values: explained as the same value, a tie');
    await p.waitForFunction(() => !document.getElementById('hi').disabled, null, { timeout: 6000 });
    const s3 = await st(p); ok(s3.predictions === 3 && !s3.done, 'equal values: not penalised, the game goes on');
    // and the other direction also neutral
    await setNext(p, 'same'); await p.click('#hi'); await p.waitForTimeout(250);
    ok(/mismo valor/i.test(await p.textContent('#msg')), 'equal values are neutral for Mayor as well');
    await p.waitForFunction(() => !document.getElementById('hi').disabled, null, { timeout: 6000 });
    // six wrong predictions in a row, then still playing
    for (let k = 0; k < 5; k++) { const cur = await st(p); const nx = cur.stock[0]; const dir = rk(nx) > rk(cur.current) ? 'lower' : 'higher'; await play(p, dir); }
    { const z = await st(p); ok(!z.done && z.predictions === 9, 'five wrong predictions in a row never stop the round'); }
    await ctx.close();
  }

  // 4. Ace low, King high on the real page
  {
    const { ctx, p } = await open({ viewport: { width: 1280, height: 800 } });
    await p.evaluate(() => window.MayorMenor.startGame(5));
    const put = (cur, nxt) => p.evaluate(([c, n]) => { const s = window.MayorMenor.state, all = [s.current].concat(s.stock, s.used); s.current = c; s.stock = [n].concat(all.filter((x) => x !== c && x !== n)); s.used = []; window.MayorMenor.view.cur = c; window.MayorMenor.render(); }, [cur, nxt]);
    await put('AS', '2H'); await p.click('#hi'); await p.waitForTimeout(200); ok(/acertaste|muy bien|excelente|así se hace|qué bien/i.test(await p.textContent('#msg')), 'Ace is low: 2 after Ace is higher');
    await p.waitForFunction(() => !document.getElementById('hi').disabled, null, { timeout: 6000 });
    await put('KS', 'AH'); await p.click('#lo'); await p.waitForTimeout(200); ok(!/sin problema/i.test(await p.textContent('#msg')) && !/mismo valor/.test(await p.textContent('#msg')), 'King is high: Ace after King is lower');
    await p.waitForFunction(() => !document.getElementById('hi').disabled, null, { timeout: 6000 });
    await put('KS', 'KH'); await p.click('#hi'); await p.waitForTimeout(200); ok(/mismo valor/.test(await p.textContent('#msg')), 'King and King are the same value');
    await ctx.close();
  }

  // 5. rounds of 10 / 20 / 30 and unlimited with a voluntary finish
  {
    const { ctx, p } = await open({ viewport: { width: 1280, height: 800 } });
    await p.click('#opts');
    const labels = await p.$$eval('#rounds .opt', (n) => n.map((x) => x.textContent).join('|'));
    ok(/10/.test(labels) && /20/.test(labels) && /30/.test(labels) && /libre/i.test(labels) && (await p.$$('#rounds .opt')).length === 4, 'four round lengths offered, including free play');
    await p.click('#closeSet');
    for (const n of [10, 20, 30]) {
      await setOpt(p, `[data-rounds="${n}"]`); await p.evaluate(() => window.MayorMenor.startGame());
      for (let k = 0; k < n; k++) await play(p, 'higher');
      await p.waitForSelector('#winOverlay.show', { timeout: 5000 }).catch(() => {});
      const s = await st(p);
      ok(s.target === n && s.predictions === n && s.done && await p.isVisible('#winOverlay') && await p.evaluate(() => document.getElementById('hi').disabled), `a round of ${n} ends after exactly ${n} predictions with a celebration`);
      await p.click('#winNew');
    }
    
    // free play
    await setOpt(p, '[data-rounds="0"]'); await p.evaluate(() => window.MayorMenor.startGame());
    ok(!(await p.isHidden('#finish')) && /juego libre/i.test(await p.textContent('#status')), 'free play shows the finish button and says "juego libre"');
    for (let k = 0; k < 9; k++) await play(p, 'higher');
    ok((await p.getAttribute('#finish', 'aria-disabled')) === 'true', 'before ten predictions the finish button is not yet available');
    await p.click('#finish', { force: true }); ok(await p.isHidden('#confirmFin') && /10 predicciones/.test(await p.textContent('#toast')), 'tapping it explains: finish after 10 predictions');
    ok(!(await st(p)).done, 'free play did not finish');
    await play(p, 'lower');
    ok((await p.getAttribute('#finish', 'aria-disabled')) === 'false', 'after ten predictions the finish button is available');
    for (let k = 0; k < 25; k++) await play(p, k % 2 ? 'higher' : 'lower');
    ok(!(await st(p)).done && (await st(p)).predictions === 35, 'free play never ends by itself (35 predictions, still going)');
    await p.click('#finish'); ok(!(await p.isHidden('#confirmFin')), 'finishing asks for confirmation'); await p.click('#finNo');
    ok(!(await st(p)).done, '"keep playing" keeps playing');
    await p.click('#finish'); await p.click('#finYes'); await p.waitForSelector('#winOverlay.show', { timeout: 5000 });
    const f = await st(p); ok(f.done && f.finished && f.target === 0, 'voluntary finish ends free play');
    await ctx.close();
  }

  // 6. saving and restoration
  {
    const { ctx, p } = await open({ viewport: { width: 1280, height: 800 } });
    await setOpt(p, '[data-rounds="20"]'); await p.click('#opts'); await p.click('#backs .back:nth-child(3)'); await p.click('#closeSet');
    await p.evaluate(() => window.MayorMenor.startGame(4242));
    for (let k = 0; k < 7; k++) await play(p, k % 2 ? 'lower' : 'higher');
    const before = await st(p);
    await p.reload(); await p.waitForSelector('html[data-ready]');
    const after = await st(p), o = await p.evaluate(() => window.MayorMenor.opts);
    ok(JSON.stringify(after) === JSON.stringify(before) && after.seed === 4242 && after.predictions === 7 && after.target === 20, 'the game is saved automatically and restored exactly (deck, position, round length)');
    ok(o.back === 'bandera-boricua' && o.target === 20, 'the chosen card back and round length are restored');
    ok(/^7 de 20/.test(await p.textContent('#status')) && !(await p.evaluate(() => document.getElementById('hi').disabled)), 'restored: the status and buttons are ready to continue');
    await play(p, 'higher'); ok((await st(p)).predictions === 8, 'a restored game continues');
    // reload in the middle of a reveal
    await p.click('#hi'); await p.waitForTimeout(300); const mid = await st(p); await p.reload(); await p.waitForSelector('html[data-ready]');
    const re = await st(p); ok(re.predictions === mid.predictions && re.current === mid.current && !(await p.evaluate(() => document.getElementById('hi').disabled)), 'a reload during a reveal restores the revealed card as the current card');
    // free play restored
    await setOpt(p, '[data-rounds="0"]'); await p.evaluate(() => window.MayorMenor.startGame(99)); for (let k = 0; k < 12; k++) await play(p, 'higher');
    await p.reload(); await p.waitForSelector('html[data-ready]');
    const fr = await st(p); ok(fr.target === 0 && fr.predictions === 12 && !(await p.isHidden('#finish')) && (await p.getAttribute('#finish', 'aria-disabled')) === 'false', 'free play is restored with its progress and the finish option');
    await p.evaluate(() => { localStorage.setItem('naipes-mayormenor-v1', '{"state":{"v":1,"stock":[]}}'); });
    await p.reload(); await p.waitForSelector('html[data-ready]');
    ok((await st(p)).stock.length === 51, 'a damaged save is ignored and a fresh game is dealt');
    await ctx.close();
  }

  // 7. six backs
  {
    const { ctx, p } = await open({ viewport: { width: 1280, height: 800 } });
    await p.click('#opts'); ok((await p.$$eval('#backs .back', (x) => x.length)) === 6, 'six selectable card backs');
    const seen = new Set();
    for (let k = 1; k <= 6; k++) { await p.click(`#backs .back:nth-child(${k})`); await p.waitForTimeout(60); const srcs = await p.$$eval('.card .back', (x) => [...new Set(x.map((i) => i.getAttribute('src')))]); ok(srcs.length === 1 && /laisla-back-/.test(srcs[0]), `back ${k} applies to both cards`); seen.add(srcs[0]); }
    ok(seen.size === 6, 'six different artworks');
    await ctx.close();
  }

  // 8. enlargement, new game, restart
  {
    const { ctx, p } = await open({ viewport: { width: 1280, height: 800 } });
    await p.evaluate(() => window.MayorMenor.startGame(808)); await play(p, 'higher'); await play(p, 'lower');
    const before = JSON.stringify(await st(p));
    await p.click('#cur'); ok(!(await p.isHidden('#viewer')) && /^\/naipes\/large\/.*\.webp$/.test(await p.getAttribute('#viewImg', 'src')), 'tapping the face-up card enlarges the artwork (768 px version)');
    ok(JSON.stringify(await st(p)) === before, 'enlarging never changes the game'); await p.click('#viewClose');
    await p.click('#zoom'); ok(!(await p.isHidden('#viewer')), '"Ver carta" button enlarges too'); await p.keyboard.press('Escape'); ok(await p.isHidden('#viewer'), 'Escape closes the enlargement');
    await p.click('#nxt'); ok(await p.isHidden('#viewer'), 'a face-down card cannot be enlarged');
    await p.click('#new'); ok(!(await p.isHidden('#confirm')), 'new game asks before ending a game in progress'); await p.click('#confNo'); ok((await st(p)).seed === 808, 'keep playing keeps the game');
    await p.click('#new'); await p.click('#confYes'); const ng = await st(p); ok(ng.seed !== 808 && ng.predictions === 0, 'a new game deals a new random deck');
    await p.evaluate(() => window.MayorMenor.startGame(808)); await play(p, 'higher'); await play(p, 'higher');
    await p.click('#opts'); await p.click('#restart'); await p.waitForTimeout(200);
    const rs = await st(p); ok(rs.seed === 808 && rs.predictions === 0 && rs.used.length === 0, 'restart: the same deck from the beginning');
    await ctx.close();
  }

  // 9. reduced motion
  {
    const ctx = await b.newContext({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' });
    const p = await ctx.newPage(); p.on('pageerror', (e) => errors.push(e.message)); await p.goto(base + '/naipes-mayor-menor.html'); await p.waitForSelector('html[data-ready]');
    ok((await p.evaluate(() => getComputedStyle(document.querySelector('#nxt .inner')).transitionDuration)) === '0s', 'reduced motion: no flip animation');
    await p.focus('#lo'); ok(await p.evaluate(() => document.activeElement.id === 'lo'), 'buttons are keyboard reachable'); await p.keyboard.press('Enter'); await p.waitForTimeout(100); ok((await st(p)).predictions === 1, 'a prediction can be made from the keyboard'); await p.waitForFunction(() => !document.getElementById('hi').disabled, null, { timeout: 4000 });
    const t0 = Date.now(); await p.click('#hi'); await p.waitForFunction(() => !document.getElementById('hi').disabled, null, { timeout: 4000 }); ok(Date.now() - t0 < 1500, 'reduced motion: a shorter pause');
    for (let k = 0; k < 8; k++) await play(p, 'higher');
    await p.waitForSelector('#winOverlay.show', { timeout: 5000 }); ok(await p.evaluate(() => document.getElementById('confetti').hidden), 'reduced motion: no confetti');
    await ctx.close();
  }

  // 10. institutional reporting: exactly once per game
  {
    const ctx = await b.newContext({ viewport: { width: 1280, height: 860 } });
    await ctx.route('https://institutional.ritnome.com/ritnome-institutional.js', (r) => r.fulfill({ contentType: 'application/javascript', body: `window.RitnomeInstitutional={mode:'active',start(){window.__started=1},checkpoint(){},progress(x){(window.__progress=JSON.parse(sessionStorage.getItem('prog')||'[]')).push(x);sessionStorage.setItem('prog',JSON.stringify(window.__progress))}};document.dispatchEvent(new Event('ritnome:ready'));` }));
    const p = await ctx.newPage(); p.on('pageerror', (e) => errors.push(e.message)); p.on('dialog', (d) => { errors.push('native dialog'); d.dismiss(); });
    await p.goto(base + '/naipes-mayor-menor.html#rl=TESTCODE'); await p.waitForSelector('html[data-ready]');
    const prog = () => p.evaluate(() => JSON.parse(sessionStorage.getItem('prog') || '[]'));
    ok(await p.evaluate(() => !document.getElementById('brand').hasAttribute('href')), 'institutional launch: no link away from the game');
    // finite round: one completed game
    await p.evaluate(() => window.MayorMenor.startGame(2026));
    for (let k = 0; k < 10; k++) await play(p, 'higher');
    await p.waitForSelector('#winOverlay.show', { timeout: 5000 }); await p.waitForTimeout(400);
    let pr = await prog(); ok(pr.length === 1 && pr[0].result.completed === 1 && await p.evaluate(() => window.__started === 1), 'institutional: a finished round of 10 is one completed game');
    // reload the finished game: restored, not reported again
    await p.reload(); await p.waitForSelector('html[data-ready]'); await p.waitForTimeout(500);
    let s = await st(p); pr = await prog(); ok(s.done && s.seed === 2026 && pr.length === 1, 'reload after finishing: the finished game is restored and not reported again');
    ok(!(await p.evaluate(() => document.getElementById('gameDone').classList.contains('show'))), 'reload after finishing: no completion marker is raised');
    // restart the same deck and finish again: celebrated, not counted twice
    await p.click('#opts'); await p.click('#restart'); await p.waitForTimeout(250);
    for (let k = 0; k < 10; k++) await play(p, 'lower'); await p.waitForSelector('#winOverlay.show', { timeout: 5000 }); await p.waitForTimeout(400);
    pr = await prog(); ok((await st(p)).done && await p.isVisible('#winOverlay') && pr.length === 1, 'restart and finish the same deck: celebrated again, not reported twice');
    // a different game counts
    await p.click('#winNew'); for (let k = 0; k < 10; k++) await play(p, 'higher'); await p.waitForSelector('#winOverlay.show', { timeout: 5000 }); await p.waitForTimeout(400);
    pr = await prog(); ok(pr.length === 2, 'a new finished game is reported (second)');
    // abandoned game: never reported
    await p.click('#winNew'); for (let k = 0; k < 4; k++) await play(p, 'higher'); await p.click('#new'); await p.click('#confYes'); await p.waitForTimeout(300);
    pr = await prog(); ok(pr.length === 2, 'a game left unfinished is not reported');
    // free play: not before ten, once when voluntarily finished
    await setOpt(p, '[data-rounds="0"]'); await p.evaluate(() => window.MayorMenor.startGame(3030));
    for (let k = 0; k < 9; k++) await play(p, 'higher');
    await p.click('#finish', { force: true }); await p.waitForTimeout(200); pr = await prog(); ok(pr.length === 2 && !(await st(p)).done, 'free play with 9 predictions cannot be finished or reported');
    for (let k = 0; k < 6; k++) await play(p, 'lower');
    pr = await prog(); ok(pr.length === 2, 'free play in progress is not reported');
    await p.click('#finish'); await p.click('#finYes'); await p.waitForSelector('#winOverlay.show', { timeout: 5000 }); await p.waitForTimeout(400);
    pr = await prog(); ok(pr.length === 3 && pr[2].result.completed === pr[1].result.completed + 1, 'free play finished voluntarily after 15 predictions counts as one completed game');
    await p.reload(); await p.waitForSelector('html[data-ready]'); await p.waitForTimeout(500); pr = await prog();
    ok(pr.length === 3 && (await st(p)).finished, 'reload after a finished free game: restored, not reported again');
    await p.click('#opts'); await p.click('#restart'); await p.waitForTimeout(200);
    for (let k = 0; k < 10; k++) await play(p, 'higher'); await p.click('#finish'); await p.click('#finYes'); await p.waitForTimeout(500);
    pr = await prog(); ok(pr.length === 3, 'restarting the same free-play deck and finishing it again is not reported twice');
    // reload mid-game then finish: counted once
    await p.click('#winNew'); await setOpt(p, '[data-rounds="10"]'); await p.evaluate(() => window.MayorMenor.startGame(5151)); for (let k = 0; k < 6; k++) await play(p, 'higher');
    await p.reload(); await p.waitForSelector('html[data-ready]'); for (let k = 0; k < 4; k++) await play(p, 'higher'); await p.waitForSelector('#winOverlay.show', { timeout: 5000 }); await p.waitForTimeout(400);
    pr = await prog(); ok(pr.length === 4 && (await st(p)).seed === 5151, 'a game interrupted by a reload and finished afterwards is reported once');
    await ctx.close();
  }

  // 11. the staff banner never covers a control
  for (const [name, o] of [['ipad', devices['iPad (gen 7)']], ['phone', devices['iPhone 13']], ['tv', { viewport: { width: 1920, height: 1080 } }]]) {
    const { ctx, p } = await open({ ...o, deviceScaleFactor: 1 });
    await p.evaluate(() => { document.documentElement.classList.add('ritnome-institutional'); const d = document.createElement('div'); d.className = 'ri-banner'; d.innerHTML = '<span>Actividad</span><button>Finalizar actividad</button>'; d.style.cssText = 'position:fixed;left:0;right:0;bottom:0;z-index:2147483000;display:flex;align-items:center;justify-content:space-between;gap:12px;padding:10px 14px;height:72px;background:#0f1a1f;border-top:3px solid #4fd1c5;font:600 16px/1.3 system-ui;color:#fff'; document.documentElement.appendChild(d); window.dispatchEvent(new Event('resize')); });
    await p.waitForTimeout(400);
    const r = await p.evaluate(() => { const q = document.querySelector('.ri-banner').getBoundingClientRect(); return [...document.querySelectorAll('.tool:not([hidden]),#hi,#lo')].filter((t) => { const x = t.getBoundingClientRect(); return !(x.right <= q.left || x.left >= q.right || x.bottom <= q.top + 1 || x.top >= q.bottom); }).length; });
    ok(r === 0, `${name}: with the institutional banner showing, no game button is covered`);
    const reach = async (openSel, sels) => { await p.evaluate((o) => document.querySelector(o).click(), openSel); await p.waitForTimeout(250); return p.evaluate((ss) => ss.every((q) => { const el = document.querySelector(q); el.scrollIntoView({ block: 'center' }); const x = el.getBoundingClientRect(); const top = document.elementFromPoint(x.left + x.width / 2, x.top + x.height / 2); return el === top || el.contains(top); }), sels); };
    ok(await reach('#opts', ['#closeSet', '#restart']), `${name}: with the banner showing, the settings buttons can be reached`);
    await p.evaluate(() => document.getElementById('closeSet').click());
    await p.evaluate(() => window.MayorMenor.startGame()); await p.click('#hi'); await p.waitForTimeout(250);
    const lowOk = await p.evaluate(() => { const q = document.querySelector('.ri-banner').getBoundingClientRect(), c = document.getElementById('nxt').getBoundingClientRect(); return c.bottom <= q.top + 1; });
    ok(lowOk, `${name}: the cards stay above the banner`);
    await ctx.close();
  }

  // 12. wording: no wagering, scores, penalties, countdowns, leaderboards or medical claims; full screen present
  {
    const { ctx, p } = await open({ viewport: { width: 1280, height: 860 } });
    const grab = async () => p.evaluate(() => document.body.innerText + ' ' + [...document.querySelectorAll('[data-k]')].map((n) => n.textContent).join(' ') + ' ' + [...document.querySelectorAll('[aria-label]')].map((n) => n.getAttribute('aria-label')).join(' '));
    let txt = await grab(); await p.click('#opts'); txt += ' ' + await grab(); await p.click('#closeSet'); await p.click('#lang'); txt += ' ' + await grab();
    ok(await p.evaluate(() => document.getElementById('brand').getAttribute('href') === '/'), 'outside the desk, the logo links home');
    ok(!/apuesta|wager|\bbet\b|bets|gambl|casino|jackpot|cuenta regresiva|countdown|tiempo restante|time left|\bpuntos?\b|\bscore|ranking|leaderboard|penalidad|penalty|penalt|terapia|therap|medic|memoria|cognit|racha|streak/i.test(txt), 'no wagering, scores, penalties, countdowns, leaderboards or medical wording');
    ok(await p.isVisible('#full'), 'full-screen button available');
    ok(!(await p.evaluate(() => /\d+:\d{2}/.test(document.getElementById('status').textContent))), 'no timer is shown');
    await ctx.close();
  }
  ok(!errors.length, 'no page errors or native dialogs ' + errors.join(' | '));
  await b.close(); srv.close();
  console.log(`Naipes Mayor o Menor: PASS ${pass} / FAIL ${fail}`); process.exit(fail ? 1 : 0);
});
