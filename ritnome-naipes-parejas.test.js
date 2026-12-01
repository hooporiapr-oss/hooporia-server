// Naipes Boricuas matching rules (Parejas Boricuas). Pure logic, no browser. Env: RITNOME_BPM_DIR (the ritnome-bpm site checkout).
'use strict';
const fs = require('node:fs'), path = require('node:path');
const BPM = process.env.RITNOME_BPM_DIR; if (!BPM) { console.log('skip: RITNOME_BPM_DIR not set'); process.exit(0); }
const E = require(path.join(BPM, 'naipes/card-engine.js')), P = require(path.join(BPM, 'naipes/parejas.js'));
const deck = E.loadDeck(JSON.parse(fs.readFileSync(path.join(BPM, 'naipes/deck.json'), 'utf8')));
let pass = 0, fail = 0; const ok = (c, n) => { if (c) pass++; else { fail++; console.log('✘ FAIL ' + n); } };
const rank = (id) => id.slice(0, -1);

// sizes
ok(P.LEVEL_ORDER.join() === 'principiante,facil,intermedio,avanzado' && [4, 6, 8, 12].every((n, i) => P.LEVELS[P.LEVEL_ORDER[i]] === n), 'levels: 4, 6, 8 and 12 pairs');
{ const sizes = P.LEVEL_ORDER.map((l) => P.deal(1, 'identical', l).cards.length); ok(sizes.join() === '8,12,16,24', 'boards have 8, 12, 16 and 24 cards'); }

// every board, many seeds: exactly two cards per pair key, unambiguous, approved cards only, never a Joker
let bad = { count: 0, keys: 0, dup: 0, art: 0, valid: 0, distinct: 0 };
for (const mode of P.MODES) for (const level of P.LEVEL_ORDER) for (let seed = 1; seed <= 300; seed++) {
  const st = P.deal(seed * 7919, mode, level), n = P.LEVELS[level], cnt = {};
  if (st.cards.length !== 2 * n || st.pairs !== n) bad.count++;
  st.cards.forEach((c) => { cnt[c.key] = (cnt[c.key] || 0) + 1; if (!deck.standard.includes(c.id) || !deck.cards[c.id].image) bad.art++; });
  if (Object.keys(cnt).length !== n || Object.values(cnt).some((x) => x !== 2)) bad.keys++;
  if (mode === 'value') { if (new Set(st.cards.map((c) => c.id)).size !== 2 * n) bad.dup++; if (new Set(st.cards.map((c) => rank(c.id))).size !== n) bad.distinct++; if (st.cards.some((c) => c.key !== rank(c.id))) bad.keys++; }
  else if (st.cards.some((c) => c.key !== c.id)) bad.keys++;
  if (!P.valid(st)) bad.valid++;
}
ok(bad.count === 0, '2,400 boards: every board has the right size');
ok(bad.keys === 0, '2,400 boards: every pair key appears exactly twice (no ambiguous or lone cards)');
ok(bad.dup === 0 && bad.distinct === 0, 'by-value boards: two different cards of one rank per pair, and no rank on two pairs');
ok(bad.art === 0 && bad.valid === 0, 'only approved standard Naipes Boricuas cards (no Jokers); every dealt board validates');

// identical mode: the two cards of a pair are the same artwork; value mode: same rank, different suit
{ const a = P.deal(5, 'identical', 'avanzado'); const g = {}; a.cards.forEach((c, i) => (g[c.key] = g[c.key] || []).push(i));
  ok(Object.values(g).every(([i, j]) => a.cards[i].id === a.cards[j].id && P.isPair(a, i, j)), 'identical mode: a pair is two copies of one illustrated card');
  const v = P.deal(5, 'value', 'avanzado'); const h = {}; v.cards.forEach((c, i) => (h[c.key] = h[c.key] || []).push(i));
  ok(Object.values(h).every(([i, j]) => rank(v.cards[i].id) === rank(v.cards[j].id) && v.cards[i].id !== v.cards[j].id && P.isPair(v, i, j)), 'value mode: a pair is the same rank in two different suits'); }
{ const v = P.deal(9, 'value', 'facil'); let wrong = 0, n = 0;
  for (let i = 0; i < v.cards.length; i++) for (let j = i + 1; j < v.cards.length; j++) { n++; if (P.isPair(v, i, j) !== (rank(v.cards[i].id) === rank(v.cards[j].id))) wrong++; }
  ok(wrong === 0 && n === 66, 'value mode: isPair is true exactly for equal ranks, over all 66 pairs of positions'); }

// randomised and reproducible
ok(JSON.stringify(P.deal(42, 'identical', 'intermedio')) === JSON.stringify(P.deal(42, 'identical', 'intermedio')), 'the same seed deals the same board');
{ const seen = new Set(); for (let s = 1; s <= 50; s++) seen.add(P.deal(s, 'identical', 'principiante').cards.map((c) => c.id).join()); ok(seen.size > 45, 'different seeds deal different boards (unlimited games)'); }
{ const a = P.deal(77, 'identical', 'facil'); const r = P.restart(a); ok(JSON.stringify(r) === JSON.stringify(a), 'restart returns the same board, nothing matched'); }

// playing
{ let st = P.deal(3, 'identical', 'principiante'); const idx = []; st.cards.forEach((c, i) => idx.push(i));
  const first = 0, mate = st.cards.findIndex((c, i) => i !== 0 && c.key === st.cards[0].key), other = st.cards.findIndex((c, i) => i !== 0 && c.key !== st.cards[0].key);
  let r = P.play(st, first, other);
  ok(r && !r.match && r.state.attempts === 1 && r.state.found === 0 && !r.state.matched[first] && !r.state.matched[other], 'a miss counts one attempt and changes nothing else (no penalty)');
  ok(JSON.stringify(st) === JSON.stringify(P.deal(3, 'identical', 'principiante')), 'play never mutates the previous state');
  r = P.play(st, first, mate);
  ok(r.match && r.state.matched[first] && r.state.matched[mate] && r.state.found === 1 && !r.state.won, 'a match stays matched');
  ok(P.play(r.state, first, other) === null && P.play(r.state, other, other) === null, 'matched cards and the same card twice cannot be played');
  // finish the board
  let cur = st; for (let i = 0; i < cur.cards.length; i++) { if (cur.matched[i]) continue; const j = P.partner(cur, i); cur = P.play(cur, i, j).state; }
  ok(cur.won && cur.found === 4 && cur.matched.every(Boolean) && P.isWon(cur) && P.hint(cur) === null, 'finding every pair wins the board; no hint remains'); }

// hints
{ const st = P.deal(8, 'value', 'intermedio'); const h = P.hint(st, null);
  ok(h && P.isPair(st, h[0], h[1]), 'hint: a real pair');
  const other = 3, h2 = P.hint(st, other); ok(h2[0] === other && P.isPair(st, h2[0], h2[1]), 'hint: with one card turned over it points to that card\'s partner');
  let cur = st; const mate = P.partner(cur, 0); cur = P.play(cur, 0, mate).state; const h3 = P.hint(cur, null); ok(h3 && !cur.matched[h3[0]] && !cur.matched[h3[1]], 'hint never points at matched cards'); }

// saved-game validation rejects tampering
{ const st = P.deal(11, 'identical', 'facil'); const t = JSON.parse(JSON.stringify(st)); t.cards[0].key = 'X'; ok(!P.valid(t), 'valid: a changed pair key is rejected');
  const u = JSON.parse(JSON.stringify(st)); u.matched[0] = true; ok(!P.valid(u), 'valid: matched flags must agree with the pairs found');
  ok(!P.valid(null) && !P.valid({}) && !P.valid({ v: 2 }), 'valid: junk is rejected');
  const w = P.deal(11, 'value', 'facil'); w.cards[1] = JSON.parse(JSON.stringify(w.cards[0])); ok(!P.valid(w), 'valid: a duplicated card is rejected'); }

// the shared engine is reused (same module, same artwork)
ok(deck.standard.length === 52 && deck.jokers.length === 2 && deck.backs.length === 6, 'the shared engine and manifest still provide 52 cards, 2 Jokers and 6 backs');

// catalog and page
{ const cat = require('./ritnome-activity-catalog'); const a = cat.byKey.get('parejas-boricuas');
  ok(a && a.available && a.category === 'naipes' && a.mode === 'individual' && a.origin === 'https://ritnome.com' && fs.existsSync(path.join(BPM, a.path.slice(1))), 'catalog: Parejas Boricuas is offered under Naipes Boricuas and its page exists');
  ok(cat.activities.filter((x) => x.available).length === 8, 'catalog: eight active activities (Mayor o Menor added)');
  const page = fs.readFileSync(path.join(BPM, a.path.slice(1)), 'utf8');
  ok(/window\.INSTITUCIONAL=\{mode:'individual',done:\{id:'gameDone'/.test(page) && /institucional\.js/.test(page), 'the page reports each completed board through the institutional session');
  ok(!/<img[^>]+src="(?!\/ritnome-logo\.png)[^"]*"/.test(page), 'the page itself carries no artwork other than the Ritnome logo (cards come from the approved manifest)'); }
console.log(`Naipes Parejas engine: PASS ${pass} / FAIL ${fail}`); process.exit(fail ? 1 : 0);
