// Parejas Boricuas (naipes-parejas.html): artwork loading, layouts for four sizes on five screens, Spanish first + English,
// flipping, matches that stay up, misses that turn back, adjustable reveal time, identical and by-value modes, hints, saving,
// six backs, enlargement, new game confirmation, restart, reduced motion, victory once, and institutional reporting
// (one completed game per board; never again after a reload or a restart). Env: RITNOME_BPM_DIR.
'use strict';
const express = require('express'), http = require('http'), { chromium, devices } = require('playwright');
const BPM = process.env.RITNOME_BPM_DIR; if (!BPM) { console.log('skip: RITNOME_BPM_DIR not set'); process.exit(0); }
const P = require(require('path').join(BPM, 'naipes/parejas.js'));
let pass = 0, fail = 0; const ok = (c, n) => { if (c) pass++; else { fail++; console.log('✘ FAIL ' + n); } };
const app = express(); app.use(express.static(BPM)); const srv = http.createServer(app);
srv.listen(0, '127.0.0.1', async () => {
  const base = 'http://127.0.0.1:' + srv.address().port;
  const b = await chromium.launch();
  const errors = [];
  async function open(opts, hash, lang, saved) {
    const ctx = await b.newContext({ deviceScaleFactor: 1, ...opts });
    await ctx.addInitScript(([l, s]) => { try { if (sessionStorage.getItem('seeded')) return; sessionStorage.setItem('seeded', '1'); if (l) localStorage.setItem('ritnome-bpm-lang', l); if (s) localStorage.setItem('naipes-parejas-v1', s); } catch (e) {} }, [lang || null, saved ? JSON.stringify(saved) : null]);
    const p = await ctx.newPage();
    p.on('pageerror', (e) => errors.push(e.message)); p.on('dialog', (d) => { errors.push('native dialog'); d.dismiss(); });
    await p.goto(base + '/naipes-parejas.html' + (hash || ''));
    await p.waitForSelector('html[data-ready]');
    return { ctx, p };
  }
  const st = (p) => p.evaluate(() => JSON.parse(JSON.stringify(window.Parejas.state)));
  const flip = async (p, i, wait = 120) => { await p.click(`.card[data-i="${i}"]`); await p.waitForTimeout(wait); };
  const pairOf = (s, skip = []) => { for (let i = 0; i < s.cards.length; i++) { if (s.matched[i] || skip.includes(i)) continue; for (let j = i + 1; j < s.cards.length; j++) if (!s.matched[j] && s.cards[i].key === s.cards[j].key) return [i, j]; } return null; };
  const missOf = (s) => { for (let i = 0; i < s.cards.length; i++) for (let j = i + 1; j < s.cards.length; j++) if (!s.matched[i] && !s.matched[j] && s.cards[i].key !== s.cards[j].key) return [i, j]; };
  async function match(p, skip) { const s = await st(p), pr = pairOf(s, skip); await flip(p, pr[0], 100); await flip(p, pr[1], 100); await p.waitForFunction((n) => window.Parejas.state.found >= n, s.found + 1, { timeout: 4000 }); return pr; }
  async function solve(p) { for (let k = 0; k < 14; k++) { const s = await st(p); if (s.won) return; await match(p).catch(() => {}); await p.waitForTimeout(150); } }
  async function setOpt(p, sel) { await p.click('#opts'); await p.click(sel); await p.click('#closeSet'); }

  // 1. layouts and artwork, every level
  const sizes = [['phone', devices['iPhone 13'], 70], ['phone-landscape', { viewport: { width: 844, height: 390 } }, 52], ['tablet', { viewport: { width: 820, height: 1180 } }, 120], ['desktop', { viewport: { width: 1440, height: 900 } }, 130], ['tv', { viewport: { width: 1920, height: 1080 } }, 160]];
  const minByLevel = { principiante: 1, facil: 0.85, intermedio: 0.75, avanzado: 0.55 };
  for (const [name, o, minW] of sizes) {
    for (const level of P.LEVEL_ORDER) {
      const { ctx, p } = await open({ ...o, deviceScaleFactor: 1 });
      if (level !== 'principiante') { await setOpt(p, `[data-level="${level}"]`); await p.evaluate(() => window.Parejas.startGame()); }
      await p.waitForFunction(() => [...document.querySelectorAll('.card .face')].every((i) => i.complete), null, { timeout: 15000 }).catch(() => {});
      const r = await p.evaluate(() => {
        const imgs = [...document.querySelectorAll('.card img')];
        const cw = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--cw'));
        const tools = [...document.querySelectorAll('.tool:not([hidden])')].map((t) => t.getBoundingClientRect());
        const cards = [...document.querySelectorAll('.card')].map((c) => c.getBoundingClientRect());
        const overlap = cards.some((a, i) => cards.some((c, j) => j > i && a.left < c.right - 2 && c.left < a.right - 2 && a.top < c.bottom - 2 && c.top < a.bottom - 2));
        return { cards: cards.length, imgs: imgs.length, loaded: imgs.filter((i) => i.naturalWidth > 0).length, cw, ovf: document.documentElement.scrollWidth > innerWidth + 1,
          tools: tools.every((t) => t.height >= 44 && t.width >= 44), inside: cards.every((c) => c.left >= -1 && c.right <= innerWidth + 1 && c.top >= 40 && c.bottom <= innerHeight - 50), overlap,
          src: imgs.every((i) => /^\/naipes\/cards\/laisla-(front|back)-[a-z0-9-]+\.webp$/.test(i.getAttribute('src'))), n: window.Parejas.state.cards.length };
      });
      ok(r.cards === 2 * P.LEVELS[level] && r.n === r.cards && r.imgs === 2 * r.cards && r.loaded === r.imgs, `${name}/${level}: ${r.cards} cards, all artwork loaded`);
      ok(r.src, `${name}/${level}: only approved Naipes Boricuas artwork`);
      ok(r.cw >= minW * minByLevel[level], `${name}/${level}: large cards (${r.cw}px wide)`);
      ok(!r.ovf && r.inside && !r.overlap, `${name}/${level}: everything fits, nothing overlaps`);
      ok(r.tools, `${name}/${level}: buttons are at least 44px`);
      await ctx.close();
    }
  }

  // 2. defaults, Spanish first, English toggle, persistence
  {
    const { ctx, p } = await open({ viewport: { width: 1280, height: 800 } });
    const s = await st(p);
    ok(s.mode === 'identical' && s.level === 'principiante' && s.cards.length === 8, 'defaults: Principiante, identical pairs, 8 cards');
    const es = await p.evaluate(() => ({ lang: document.documentElement.lang, title: document.title, tools: [...document.querySelectorAll('.tool b')].map((x) => x.textContent).join('|'), status: document.getElementById('status').textContent }));
    ok(es.lang === 'es' && /^Parejas Boricuas/.test(es.title) && es.tools === 'Pista|Ver carta|Nuevo juego|Ajustes' && /^0 de 4 parejas/.test(es.status), 'Spanish first');
    await p.click('#lang');
    const en = await p.evaluate(() => ({ lang: document.documentElement.lang, title: document.title, tools: [...document.querySelectorAll('.tool b')].map((x) => x.textContent).join('|'), status: document.getElementById('status').textContent, aria: document.querySelector('.card').getAttribute('aria-label') }));
    ok(en.lang === 'en' && /^Boricua Pairs/.test(en.title) && en.tools === 'Hint|View card|New game|Settings' && /^0 of 4 pairs/.test(en.status) && /Face-down card/.test(en.aria), 'English toggle (labels, status, card names)');
    await p.click('#opts');
    const set = await p.textContent('#settings');
    ok(/Identical pairs/.test(set) && /Pairs by value/.test(set) && /Beginner/.test(set) && /Advanced/.test(set) && /Time to see the cards/.test(set) && /Card back/.test(set), 'settings in English');
    await p.click('#closeSet'); await p.reload(); await p.waitForSelector('html[data-ready]');
    ok((await p.evaluate(() => document.documentElement.lang)) === 'en', 'language choice is remembered');
    await ctx.close();
  }

  // 3. flipping: a miss turns back after the reveal time; a match stays up; no penalty
  {
    const { ctx, p } = await open({ viewport: { width: 1280, height: 800 } });
    await p.evaluate(() => window.Parejas.startGame(1234));
    let s = await st(p); const [a, c] = missOf(s);
    await flip(p, a); await flip(p, c, 700);
    ok(await p.evaluate(([i, j]) => [i, j].every((k) => document.querySelector(`.card[data-i="${k}"]`).classList.contains('up')), [a, c]), 'two cards turn face up');
    ok((await p.evaluate(() => getComputedStyle(document.querySelector('.card .inner')).transitionDuration)) !== '0s', 'smooth flip animation');
    s = await st(p); ok(s.attempts === 1 && s.found === 0, 'a miss counts an attempt and nothing else');
    await p.waitForFunction(([i, j]) => [i, j].every((k) => !document.querySelector(`.card[data-i="${k}"]`).classList.contains('up')), [a, c], { timeout: 5000 });
    ok(true, 'a missed pair turns back over by itself (default 3 s)');
    const pr = await match(p); await p.waitForTimeout(600);
    ok(await p.evaluate((x) => x.every((k) => { const el = document.querySelector(`.card[data-i="${k}"]`); return el.classList.contains('up') && el.classList.contains('matched'); }), pr), 'matched cards stay face up and are marked');
    ok(/^1 de 4 parejas/.test(await p.textContent('#status')) && !(await p.isHidden('#toast')), 'positive feedback for every match (message and status)');
    ok(/Pareja|Muy bien|Excelente|Así se hace|Qué bien/.test(await p.textContent('#toast')), 'the feedback is encouraging');
    // tapping a third card while a miss is showing resolves the miss at once
    s = await st(p); const [m, n] = missOf(s), extra = s.cards.findIndex((x, i) => !s.matched[i] && i !== m && i !== n);
    await flip(p, m); await flip(p, n, 200); await flip(p, extra, 200);
    const upNow = await p.evaluate(() => [...document.querySelectorAll('.card.up:not(.matched)')].length);
    ok(upNow === 1, 'tapping on while a miss is showing turns the miss back and opens the new card');
    await ctx.close();
  }

  // 4. adjustable reveal duration
  {
    const { ctx, p } = await open({ viewport: { width: 1280, height: 800 } });
    await p.click('#opts');
    const labels = await p.$$eval('#reveals .opt', (n) => n.map((x) => x.textContent).join('|'));
    ok(/Corto · 1.5 s\|Normal · 3 s\|Largo · 5 s\|Muy largo · 8 s/.test(labels), 'four reveal durations offered');
    await p.click('[data-reveal="1500"]'); await p.click('#closeSet');
    await p.evaluate(() => window.Parejas.startGame(99));
    const s = await st(p); const [a, c] = missOf(s);
    await flip(p, a, 50); await flip(p, c, 50);
    const t0 = Date.now(); await p.waitForFunction(([i]) => !document.querySelector(`.card[data-i="${i}"]`).classList.contains('up'), [a], { timeout: 6000 });
    const dt = Date.now() - t0; ok(dt >= 1100 && dt < 2400, `a short reveal turns back in about 1.5 s (${dt} ms)`);
    await p.click('#opts'); await p.click('[data-reveal="8000"]'); await p.click('#closeSet');
    await p.evaluate(() => window.Parejas.startGame(99));
    await flip(p, a, 50); await flip(p, c, 3600);
    ok(await p.evaluate((i) => document.querySelector(`.card[data-i="${i}"]`).classList.contains('up'), a), 'a very long reveal is still showing after 3.6 s');
    ok((await p.evaluate(() => JSON.parse(localStorage.getItem('naipes-parejas-v1')).opts.reveal)) === 8000, 'the reveal time is saved');
    await ctx.close();
  }

  // 5. by-value mode: two different suits of one rank are a pair
  {
    const { ctx, p } = await open({ viewport: { width: 1280, height: 800 } });
    await setOpt(p, '[data-mode="value"]'); await p.evaluate(() => window.Parejas.startGame(555));
    const s = await st(p);
    ok(s.mode === 'value' && s.cards.length === 8, 'by-value board');
    const [i, j] = pairOf(s); ok(s.cards[i].id !== s.cards[j].id && s.cards[i].id.slice(0, -1) === s.cards[j].id.slice(0, -1), 'the pair is the same rank in two suits');
    await flip(p, i, 100); await flip(p, j, 100); await p.waitForFunction(() => window.Parejas.state.found === 1, null, { timeout: 4000 });
    ok(true, 'different suits of one rank match in by-value mode');
    await ctx.close();
  }

  // 6. optional hints
  {
    const { ctx, p } = await open({ viewport: { width: 1280, height: 800 } });
    await p.evaluate(() => window.Parejas.startGame(321));
    await p.click('#hint'); const h = await p.$$eval('.card.hint', (n) => n.map((x) => +x.dataset.i)); const s = await st(p);
    ok(h.length === 2 && s.cards[h[0]].key === s.cards[h[1]].key, 'hint glows a real pair');
    await p.waitForTimeout(3900); ok((await p.$$('.card.hint')).length === 0, 'the hint fades by itself');
    await p.evaluate(() => window.Parejas.startGame(321)); const m = await (async () => { const s2 = await st(p); return pairOf(s2); })();
    await flip(p, m[0]); await p.click('#hint'); const h2 = await p.$$eval('.card.hint', (n) => n.map((x) => +x.dataset.i).sort().join());
    ok(h2 === [...m].sort().join(), 'with one card turned over the hint points to its partner');
    await p.click('#opts'); await p.click('#hintsOpt'); await p.click('#closeSet');
    ok(await p.isHidden('#hint'), 'hints can be hidden in the settings');
    await ctx.close();
  }

  // 7. saving: matched cards, mode, level and back survive a reload; open cards go back down
  {
    const { ctx, p } = await open({ viewport: { width: 1280, height: 800 } });
    await setOpt(p, '[data-mode="value"]'); await p.click('#opts'); await p.click('[data-level="facil"]'); await p.click('.back:nth-child(3)'); await p.click('#closeSet');
    await p.evaluate(() => window.Parejas.startGame(4242));
    const pr = await match(p); await p.waitForTimeout(500);
    const s = await st(p); const [a] = missOf(s); await flip(p, a, 100);
    await p.reload(); await p.waitForSelector('html[data-ready]');
    const r = await st(p), o = await p.evaluate(() => ({ ...window.Parejas.opts, open: window.Parejas.open }));
    ok(r.seed === 4242 && r.mode === 'value' && r.level === 'facil' && r.found === 1 && pr.every((k) => r.matched[k]), 'the game is saved automatically and restored (board, matches, mode, level)');
    ok(o.back === 'bandera-boricua' && o.open.length === 0, 'the chosen back is restored; a card that was open goes back down');
    ok(await p.evaluate((x) => x.every((k) => document.querySelector(`.card[data-i="${k}"]`).classList.contains('up')), pr), 'matched cards are face up after the reload');
    await p.evaluate(() => { localStorage.setItem('naipes-parejas-v1', '{"state":{"v":1,"cards":[]}}'); });
    await p.reload(); await p.waitForSelector('html[data-ready]');
    ok((await st(p)).cards.length === 8, 'a damaged save is ignored and a fresh board is dealt');
    await ctx.close();
  }

  // 8. six backs, applied to every card
  {
    const { ctx, p } = await open({ viewport: { width: 1280, height: 800 } });
    await p.click('#opts'); const n = await p.$$eval('#backs .back', (x) => x.length); ok(n === 6, 'six selectable card backs');
    const seen = new Set();
    for (let k = 1; k <= 6; k++) { await p.click(`#backs .back:nth-child(${k})`); await p.waitForTimeout(80); const srcs = await p.$$eval('.card .back', (x) => [...new Set(x.map((i) => i.getAttribute('src')))]); ok(srcs.length === 1 && /laisla-back-/.test(srcs[0]), `back ${k} applies to all cards`); seen.add(srcs[0]); }
    ok(seen.size === 6, 'the six backs are six different artworks');
    await p.waitForFunction(() => [...document.querySelectorAll('.card .back')].every((i) => i.complete && i.naturalWidth > 0));
    ok(true, 'every back loads');
    await ctx.close();
  }

  // 9. enlargement, new game, restart
  {
    const { ctx, p } = await open({ viewport: { width: 1280, height: 800 } });
    await p.evaluate(() => window.Parejas.startGame(808));
    const pr = await match(p); await p.waitForTimeout(500);
    const before = JSON.stringify(await st(p));
    await flip(p, pr[0], 200);
    ok(!(await p.isHidden('#viewer')) && /laisla-front-.*\.webp/.test(await p.getAttribute('#viewImg', 'src')) && /^\/naipes\/large\//.test(await p.getAttribute('#viewImg', 'src')), 'tapping a matched card enlarges its artwork (768 px version)');
    ok(JSON.stringify(await st(p)) === before, 'enlarging never changes the game');
    await p.click('#viewClose');
    const s = await st(p); const [m] = missOf(s); await flip(p, m, 100);
    const box = await p.locator(`.card[data-i="${m}"]`).boundingBox(); await p.mouse.move(box.x + box.width / 2, box.y + box.height / 2); await p.mouse.down(); await p.waitForTimeout(800); await p.mouse.up();
    ok(!(await p.isHidden('#viewer')), 'press and hold on a face-up card enlarges it'); await p.click('#viewClose');
    await p.click('#view'); ok((await p.getAttribute('#view', 'aria-pressed')) === 'true', '"View card" mode is clearly marked');
    const down = s.cards.findIndex((x, i) => !s.matched[i] && i !== m); await flip(p, down, 150);
    ok(await p.isHidden('#viewer') && (await st(p)).attempts === s.attempts, 'in "View card" mode a face-down card is not flipped'); await p.click('#view');
    // new game asks first when there is progress
    await p.click('#new'); ok(!(await p.isHidden('#confirm')), 'new game asks before ending a game in progress'); await p.click('#confNo');
    ok((await st(p)).seed === 808, '"Seguir jugando" keeps the game');
    await p.click('#new'); await p.click('#confYes'); const ng = await st(p);
    ok(ng.seed !== 808 && ng.found === 0 && ng.attempts === 0, 'a new game deals a new random board');
    // restart: same board, face down
    await p.evaluate(() => window.Parejas.startGame(808)); await match(p); await p.waitForTimeout(400);
    await p.click('#opts'); await p.click('#restart'); await p.waitForTimeout(200);
    const rs = await st(p); ok(rs.seed === 808 && rs.found === 0 && rs.attempts === 0 && rs.matched.every((x) => !x), 'restart: the same board, nothing found');
    ok(await p.evaluate(() => [...document.querySelectorAll('.card.up')].length === 0), 'restart: every card is face down');
    await ctx.close();
  }

  // 10. reduced motion and keyboard
  {
    const ctx = await b.newContext({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' });
    const p = await ctx.newPage(); p.on('pageerror', (e) => errors.push(e.message)); await p.goto(base + '/naipes-parejas.html'); await p.waitForSelector('html[data-ready]');
    ok((await p.evaluate(() => getComputedStyle(document.querySelector('.card .inner')).transitionDuration)) === '0s', 'reduced motion: no flip animation');
    await p.evaluate(() => window.Parejas.startGame(31)); const s = await st(p), pr = pairOf(s);
    await p.focus(`.card[data-i="${pr[0]}"]`); await p.keyboard.press('Enter'); await p.focus(`.card[data-i="${pr[1]}"]`); await p.keyboard.press('Space'); await p.waitForTimeout(200);
    ok((await st(p)).found === 1, 'cards can be played from the keyboard');
    await solve(p); await p.waitForSelector('#winOverlay.show', { timeout: 5000 }).catch(() => {});
    ok(await p.evaluate(() => document.getElementById('confetti').hidden), 'reduced motion: no confetti');
    await ctx.close();
  }

  // 11. victory, and institutional reporting: one completed game per board
  {
    const ctx = await b.newContext({ viewport: { width: 1280, height: 860 } });
    await ctx.route('https://institutional.ritnome.com/ritnome-institutional.js', (r) => r.fulfill({ contentType: 'application/javascript', body: `window.RitnomeInstitutional={mode:'active',start(){window.__started=1},checkpoint(){},progress(x){(window.__progress=JSON.parse(sessionStorage.getItem('prog')||'[]')).push(x);sessionStorage.setItem('prog',JSON.stringify(window.__progress))}};document.dispatchEvent(new Event('ritnome:ready'));` }));
    const p = await ctx.newPage(); p.on('pageerror', (e) => errors.push(e.message)); p.on('dialog', (d) => { errors.push('native dialog'); d.dismiss(); });
    await p.goto(base + '/naipes-parejas.html#rl=TESTCODE'); await p.waitForSelector('html[data-ready]');
    const prog = () => p.evaluate(() => JSON.parse(sessionStorage.getItem('prog') || '[]'));
    ok(await p.evaluate(() => !document.getElementById('brand').hasAttribute('href')), 'institutional launch: no link away from the game');
    await p.evaluate(() => window.Parejas.startGame(2026));
    const s0 = await st(p); const [m1, m2] = missOf(s0); await flip(p, m1, 100); await flip(p, m2, 100); // an attempt that misses first
    await solve(p); await p.waitForSelector('#winOverlay.show', { timeout: 8000 }).catch(() => {}); await p.waitForTimeout(300);
    let s = await st(p);
    ok(s.won && s.found === 4 && /Lo lograste/.test(await p.textContent('#winOverlay')) && /Descubre\. Recuerda\. Encuentra\./.test(await p.textContent('#winOverlay')), 'victory: gentle celebration with the tagline');
    ok(await p.evaluate(() => !document.getElementById('confetti').hidden), 'celebration animation runs');
    ok(/intentos/.test(await p.textContent('#winMoves')) && !/penal|perdi|puntos/i.test(await p.textContent('#winOverlay')), 'only a gentle count of tries; no penalties or scores');
    let pr = await prog(); ok(pr.length === 1 && pr[0].result.completed === 1 && await p.evaluate(() => window.__started === 1), 'institutional: one completed game reported');
    // reload the finished board: the board is shown, nothing is reported again
    await p.reload(); await p.waitForSelector('html[data-ready]'); await p.waitForTimeout(500);
    s = await st(p); pr = await prog();
    ok(s.won && s.seed === 2026 && pr.length === 1, 'reload after finishing: the finished board is restored and not reported again');
    ok(await p.isHidden('#gameDone') || !(await p.evaluate(() => document.getElementById('gameDone').classList.contains('show'))), 'reload after finishing: no completion marker is raised');
    // restart the finished board and finish it again: celebrated, not counted twice
    await p.click('#opts'); await p.click('#restart'); await p.waitForTimeout(250);
    await solve(p); await p.waitForSelector('#winOverlay.show', { timeout: 8000 }).catch(() => {}); await p.waitForTimeout(300);
    pr = await prog(); ok((await st(p)).won && await p.isVisible('#winOverlay') && pr.length === 1, 'restart and finish the same board: celebrated again, not reported twice');
    // restart in the middle of a game, then finish: counts once
    await p.click('#winNew'); await p.waitForTimeout(300);
    await p.evaluate(() => window.Parejas.startGame(7070)); await match(p); await p.click('#opts'); await p.click('#restart'); await p.waitForTimeout(250);
    await solve(p); await p.waitForSelector('#winOverlay.show', { timeout: 8000 }).catch(() => {}); await p.waitForTimeout(300);
    pr = await prog();
    ok(pr.length === 2 && pr[1].result.completed === 1, 'a new board finished after a mid-game restart is reported once (the page counts its own games from zero after the reload, like every Ritnome game)');
    // a different level counts as its own board
    await p.click('#winNew'); await p.click('#opts'); await p.click('[data-level="facil"]'); await p.click('#closeSet'); await p.click('#new');
    if (!(await p.isHidden('#confirm'))) await p.click('#confYes');
    await solve(p); await p.waitForSelector('#winOverlay.show', { timeout: 8000 }).catch(() => {}); await p.waitForTimeout(300);
    pr = await prog(); ok(pr.length === 3 && (await st(p)).level === 'facil', 'a six-pair board finished: third completed game');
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

  // 12. outside the desk the logo links home; no countdown, wagering or leaderboard words; full screen present
  {
    const { ctx, p } = await open({ viewport: { width: 1280, height: 860 } });
    const txt = await p.evaluate(() => document.body.innerText + ' ' + [...document.querySelectorAll('[data-k]')].map((n) => n.textContent).join(' '));
    ok(await p.evaluate(() => document.getElementById('brand').getAttribute('href') === '/'), 'outside the desk, the logo links home');
    ok(!/apuesta|wager|bet\b|cuenta regresiva|countdown|tiempo restante|time left|\bpuntos\b|score|ranking|leaderboard|penalidad:|terapia|therap|medic|memoria|cognit/i.test(txt.replace(/sin prisa ni penalidad/gi, '')), 'no countdown, wagering, leaderboard or medical/therapeutic wording');
    ok(await p.isVisible('#full'), 'full-screen button available');
    ok(!(await p.evaluate(() => /\d+:\d{2}/.test(document.getElementById('status').textContent))), 'no timer is shown');
    await ctx.close();
  }
  ok(!errors.length, 'no page errors or native dialogs ' + errors.join(' | '));
  await b.close(); srv.close();
  console.log(`Naipes Parejas: PASS ${pass} / FAIL ${fail}`); process.exit(fail ? 1 : 0);
});
