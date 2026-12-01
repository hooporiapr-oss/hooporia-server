// Naipes Boricuas Mayor o Menor rules. Pure logic, no browser. Env: RITNOME_BPM_DIR (the ritnome-bpm site checkout).
'use strict';
const fs = require('node:fs'), path = require('node:path');
const BPM = process.env.RITNOME_BPM_DIR; if (!BPM) { console.log('skip: RITNOME_BPM_DIR not set'); process.exit(0); }
const E = require(path.join(BPM, 'naipes/card-engine.js')), M = require(path.join(BPM, 'naipes/mayormenor.js'));
const deck = E.loadDeck(JSON.parse(fs.readFileSync(path.join(BPM, 'naipes/deck.json'), 'utf8')));
const { activityCatalog } = (() => { try { return { activityCatalog: require('./ritnome-activity-catalog.js') }; } catch (e) { return {}; } })();
let pass = 0, fail = 0; const ok = (c, n) => { if (c) pass++; else { fail++; console.log('✘ FAIL ' + n); } };

// rounds
ok(M.ROUNDS.join() === '10,20,30,0' && M.MIN_FINISH === 10, 'rounds of 10, 20, 30 and unlimited; unlimited may finish from ten predictions');

// card values: Ace low, King high
ok(M.rank('AS') === 1 && M.rank('KH') === 13 && M.rank('10D') === 10 && M.rank('QC') === 12, 'Ace is 1 (lowest), King is 13 (highest)');
ok(M.compare('AS', 'KC') === 'higher' && M.compare('KS', 'AC') === 'lower', 'Ace is lower than King, King higher than Ace');
ok(M.compare('7H', '7S') === 'same' && M.compare('AH', 'AD') === 'same' && M.compare('KH', 'KC') === 'same', 'equal ranks in different suits are the same value');
{ let wrong = 0; const ids = M.deckIds(); for (const a of ids) for (const b of ids) { const x = M.rank(a), y = M.rank(b); if (M.compare(a, b) !== (y > x ? 'higher' : y < x ? 'lower' : 'same')) wrong++; } ok(wrong === 0 && ids.length === 52, 'compare is correct for all 2,704 card pairs'); }

// deals: 52 cards, no Jokers, approved artwork, random and reproducible
{ let bad = 0, joker = 0, art = 0; for (let s = 1; s <= 300; s++) for (const t of M.ROUNDS) { const st = M.deal(s * 7919, t); if (!M.valid(st)) bad++; [st.current].concat(st.stock).forEach((id) => { if (/JK|JOKER/i.test(id) || !deck.standard.includes(id)) joker++; if (!deck.cards[id] || !deck.cards[id].image) art++; }); }
  ok(bad === 0, '1,200 deals: every deal is 52 unique cards and valid'); ok(joker === 0 && art === 0, 'no Jokers; every card has Naipes Boricuas artwork'); }
ok(JSON.stringify(M.deal(42, 10)) === JSON.stringify(M.deal(42, 10)), 'the same seed deals the same deck');
ok(M.deal(1, 10).current !== M.deal(2, 10).current || M.deal(1, 10).stock[0] !== M.deal(2, 10).stock[0], 'different seeds deal different decks');
ok(M.deal(3, 99).target === 10, 'an unknown round length falls back to 10');

// guessing
{ let st = M.deal(5, 10); const first = st.current, nextId = st.stock[0], rel = M.compare(first, nextId);
  const right = rel === 'same' ? 'same' : 'right', hi = M.guess(st, 'higher'), lo = M.guess(st, 'lower');
  ok(hi.card === nextId && lo.card === nextId && hi.from === first, 'the revealed card is the next card of the deck and becomes the current card');
  ok(hi.state.current === nextId && hi.state.predictions === 1, 'the revealed card becomes the current card; one prediction counted');
  ok(st.predictions === 0 && st.current === first, 'guessing never changes the previous state (pure)');
  ok(rel === 'same' ? (hi.result === 'same' && lo.result === 'same') : ((hi.result === 'right') === (rel === 'higher') && (lo.result === 'right') === (rel === 'lower')), 'right and wrong follow the relation of the two cards');
  ok(M.guess(st, 'maybe') === null, 'an invalid choice is ignored'); }

// equal ranks: neutral, never wrong, game goes on, nothing penalised
{ let found = 0, neutral = 0, wrongSame = 0;
  for (let s = 1; s <= 400 && found < 40; s++) { let st = M.deal(s, 0); for (let k = 0; k < 40; k++) { const dir = k % 2 ? 'lower' : 'higher', r = M.guess(st, dir); if (r.relation === 'same') { found++; if (r.result === 'same') neutral++; if (r.result === 'wrong') wrongSame++; ok(!r.state.done, 'a tie never ends the game'); } st = r.state; } }
  ok(found >= 40 && neutral === found && wrongSame === 0, `equal values are neutral in both directions (${found} ties checked)`); }

// no elimination: wrong predictions never end or block the game
{ let st = M.deal(11, 30), wrongs = 0, stopped = false;
  for (let k = 0; k < 30; k++) { const nxt = st.stock[0], rel = M.compare(st.current, nxt), dir = rel === 'higher' ? 'lower' : 'higher'; const r = M.guess(st, dir); if (!r) { stopped = true; break; } if (r.result === 'wrong') wrongs++; st = r.state; }
  ok(wrongs >= 10 && !stopped && st.predictions === 30 && st.done, `${wrongs} wrong predictions in a row did not stop the round: it ran all 30`);
  ok(Object.keys(st).every((k) => !/score|lives|life|points|penal/i.test(k)), 'the state has no scores, lives or penalties'); }

// finite rounds end exactly at their length, then refuse further guesses
for (const n of [10, 20, 30]) { let st = M.deal(n * 13, n), steps = 0; while (!st.done && steps < 100) { st = M.guess(st, 'higher').state; steps++; }
  ok(steps === n && st.predictions === n && st.done && !st.finished && M.guess(st, 'higher') === null && !M.canFinish(st), `${n}-prediction round ends after exactly ${n} predictions`); }

// unlimited play: never ends by itself; finish only from ten predictions; reshuffles
{ let st = M.deal(77, 0), early = 0;
  for (let k = 1; k <= 200; k++) { st = M.guess(st, k % 2 ? 'higher' : 'lower').state; if (k < 10 && M.canFinish(st)) early++; if (k < 10 && M.finish(st) !== null) early++; if (!M.valid(st)) { ok(false, 'unlimited state stays valid at ' + k); break; } }
  ok(early === 0, 'unlimited play cannot be finished before ten predictions');
  ok(!st.done && st.predictions === 200 && M.canFinish(st), '200 predictions of free play: still going, can be finished');
  const fin = M.finish(st); ok(fin && fin.done && fin.finished && !M.canFinish(fin) && M.guess(fin, 'higher') === null, 'finishing free play ends it and counts once'); }
{ let st = M.deal(8, 0); for (let k = 0; k < 9; k++) st = M.guess(st, 'higher').state; ok(!M.canFinish(st), 'nine predictions: not yet'); st = M.guess(st, 'higher').state; ok(M.canFinish(st) && st.predictions === 10, 'ten predictions: can finish'); }
{ let st = M.deal(9, 10); for (let k = 0; k < 10; k++) st = M.guess(st, 'higher').state; ok(M.finish(st) === null, 'a finite round has no voluntary finish'); }

// the deck running out reshuffles the used cards back in; 52 cards always accounted for
{ let st = M.deal(15, 0), dup = 0; for (let k = 0; k < 160; k++) { const r = M.guess(st, 'higher'); st = r.state; if (r.card === r.from) dup++; if (st.stock.length + st.used.length + 1 !== 52) dup++; }
  ok(dup === 0, '160 predictions across three decks: the deck never runs dry, always 52 cards, the card on the table is never repeated at once'); }

// restart and validation
ok(JSON.stringify(M.restart(M.guess(M.deal(21, 20), 'lower').state)) === JSON.stringify(M.deal(21, 20)), 'restart gives the same deck from the beginning');
{ const g = M.deal(4, 10); const bad = JSON.parse(JSON.stringify(g)); bad.stock[0] = bad.current;
  ok(M.valid(g) && !M.valid(bad) && !M.valid(null) && !M.valid({}) && !M.valid(Object.assign({}, g, { target: 7 })) && !M.valid(Object.assign({}, g, { predictions: 11 })), 'damaged or foreign saves are rejected'); }

// source has no gambling words or scoring
{ const src = fs.readFileSync(path.join(BPM, 'naipes/mayormenor.js'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  ok(!/wager|\bbet\b|gambl|casino|apuest|jackpot|leaderboard|ranking|timer|countdown/i.test(src), 'the rules contain no wagering, ranking or timer'); }

// institutional catalog
try { const cat = require('./ritnome-activity-catalog.js'); const list = cat.ACTIVITIES || cat.activities || cat.catalog || cat;
  const arr = Array.isArray(list) ? list : (list.activities || []); const mm = arr.find((a) => a.key === 'mayor-o-menor');
  ok(mm && mm.category === 'naipes' && mm.minutes === 10 && mm.available === true && mm.mode === 'individual' && mm.path === '/naipes-mayor-menor.html' && mm.es === 'Mayor o Menor' && mm.en === 'Higher or Lower', 'catalog: Mayor o Menor under Naipes, 10 minutes, individual, available');
  ok(arr.filter((a) => a.available).length === 8, 'catalog: eight active institutional activities');
  ok(arr.filter((a) => a.available && a.category === 'naipes').map((a) => a.key).join() === 'solitario-naipes,parejas-boricuas,mayor-o-menor', 'catalog: three card games under Naipes Boricuas'); } catch (e) { ok(false, 'catalog loads ' + e.message); }
console.log(`Naipes Mayor o Menor rules: PASS ${pass} / FAIL ${fail}`); process.exit(fail ? 1 : 0);
