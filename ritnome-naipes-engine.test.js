// Naipes Boricuas shared card engine + Klondike rules (Solitario Boricua). Pure logic, no browser.
// Env: RITNOME_BPM_DIR (the ritnome-bpm site checkout).
'use strict';
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const BPM = process.env.RITNOME_BPM_DIR; if (!BPM) { console.log('skip: RITNOME_BPM_DIR not set'); process.exit(0); }
const E = require(path.join(BPM, 'naipes/card-engine.js')), K = require(path.join(BPM, 'naipes/klondike.js'));
const manifest = JSON.parse(fs.readFileSync(path.join(BPM, 'naipes/deck.json'), 'utf8'));
let pass = 0, fail = 0; const ok = (c, n) => { if (c) pass++; else { fail++; console.log('✘ FAIL ' + n); } };
const C = (id, up = true) => ({ id, up });
const empty = () => ({ v: 1, seed: 1, draw: 1, stock: [], waste: [], found: { S: [], H: [], D: [], C: [] }, tab: [[], [], [], [], [], [], []], moves: 0, recycles: 0, idle: 0, won: false });
const run = (ids, s) => ids.map((r) => C(r + s));

// --- deck library
const deck = E.loadDeck(manifest);
ok(deck.standard.length === 52 && new Set(deck.standard).size === 52, '52 unique standard cards');
ok(deck.jokers.join() === 'JK1,JK2' && deck.cards.JK1.kind === 'joker', 'both Jokers kept in the shared library (not dealt in Klondike)');
ok(deck.backs.map((b) => b.id).join() === 'la-isla,coqui,bandera-boricua,taino,musica-y-tradicion,naturaleza-boricua', 'six edition backs');
ok(deck.standard.every((id) => (deck.cards[id].color === 'red') === ['H', 'D'].includes(deck.cards[id].suit)), 'colors follow suits');
const files = [...Object.values(deck.cards).flatMap((c) => [c.image, c.large]), ...deck.backs.flatMap((b) => [b.image, b.large])];
ok(files.length === 120 && files.every((f) => /^\/naipes\/(cards|large)\/laisla-(front|back)-[a-z0-9-]+\.webp$/.test(f) && fs.existsSync(path.join(BPM, f))), 'every card and back image exists (120 files, approved artwork only)');
ok(manifest.source.repository === 'hooporiapr-oss/naipes-boricuas' && /^[a-f0-9]{64}$/.test(manifest.source.sha256), 'manifest records its approved source');
ok(E.cardName(deck.cards['10H'], 'es') === 'Diez de corazones' && E.cardName(deck.cards.QS, 'en') === 'Queen of spades', 'card names in Spanish and English');

// --- RNG, shuffle, deal
const a1 = E.shuffle(K.deckIds(), E.rng(7)), a2 = E.shuffle(K.deckIds(), E.rng(7)), a3 = E.shuffle(K.deckIds(), E.rng(8));
ok(a1.join() === a2.join() && a1.join() !== a3.join() && [...a1].sort().join() === K.deckIds().sort().join(), 'seeded shuffle: same seed same order, a permutation of the deck');
const g = K.deal(123, 1);
ok(g.tab.map((c) => c.length).join() === '1,2,3,4,5,6,7' && g.stock.length === 24 && !g.waste.length, 'deal: columns of 1..7 and 24 in the deck');
ok(g.tab.every((col) => col.every((c, i) => c.up === (i === col.length - 1))) && g.stock.every((c) => !c.up), 'only the top card of each column is face up');
ok(K.valid(g) && JSON.stringify(K.deal(123, 1)) === JSON.stringify(g), 'deal is valid and reproducible');

// --- foundation rules
let s = empty(); s.tab[0] = [C('AH')]; s.tab[1] = [C('2H')]; s.tab[2] = [C('2S')]; s.tab[3] = [C('3H')];
ok(!K.move(s, { t: 'tab', c: 1 }, { t: 'found', s: 'H' }), 'a Two cannot start a foundation');
ok(!K.move(s, { t: 'tab', c: 0 }, { t: 'found', s: 'S' }), 'cards only go to their own suit pile');
let s1 = K.move(s, { t: 'tab', c: 0 }, { t: 'found', s: 'H' });
ok(s1 && s1.found.H.length === 1 && !s1.tab[0].length && s1.moves === 1, 'an Ace starts its foundation');
ok(!K.move(s1, { t: 'tab', c: 3 }, { t: 'found', s: 'H' }), 'foundations go up one rank at a time');
ok(!K.move(s1, { t: 'tab', c: 2 }, { t: 'found', s: 'H' }), 'a Two of another suit is refused');
s1 = K.move(s1, { t: 'tab', c: 1 }, { t: 'found', s: 'H' });
ok(s1 && s1.found.H.map((c) => c.id).join() === 'AH,2H', 'same suit, ascending');
let s2 = empty(); s2.tab[0] = [C('2H'), C('AS')]; s2.found.H = [C('AH')];
ok(!K.accepts(s2, K.pick(s2, { t: 'tab', c: 0, i: 0 }) || [C('2H'), C('AS')], { t: 'found', s: 'H' }), 'only one card at a time goes to a foundation');

// --- tableau rules
s = empty(); s.tab[0] = [C('9S', false), C('8H')]; s.tab[1] = [C('9C')]; s.tab[2] = [C('9H')]; s.tab[3] = [C('KD')]; s.tab[4] = [];
ok(!!K.move(s, { t: 'tab', c: 0 }, { t: 'tab', c: 1 }), 'red Eight on black Nine');
ok(!K.move(s, { t: 'tab', c: 0 }, { t: 'tab', c: 2 }), 'red on red is refused');
ok(!K.move(s, { t: 'tab', c: 1 }, { t: 'tab', c: 4 }), 'only a King may go to an empty column');
ok(!!K.move(s, { t: 'tab', c: 3 }, { t: 'tab', c: 4 }), 'a King may go to an empty column');
const rev = K.move(s, { t: 'tab', c: 0 }, { t: 'tab', c: 1 });
ok(rev.tab[0].length === 1 && rev.tab[0][0].up && rev.tab[0][0].id === '9S', 'the card left on top of a column is turned face up');
ok(!K.pick(s, { t: 'tab', c: 0, i: 0 }), 'a face-down card cannot be picked up');
s = empty(); s.tab[0] = [C('KS'), C('QH'), C('JC'), C('10D')]; s.tab[1] = [];
ok(K.pick(s, { t: 'tab', c: 0, i: 1 }).length === 3 && K.pick(s, { t: 'tab', c: 0, i: 0 }).length === 4, 'a built run can be picked up as a unit');
ok(!K.targets(s, { t: 'tab', c: 0, i: 0 }).some((x) => x.t === 'tab' && x.c === 1), 'tap-to-move never shuffles a King run that already sits at the bottom of a column into another empty column');
s.tab[2] = [C('KC')];
const runMove = K.move(s, { t: 'tab', c: 0, i: 1 }, { t: 'tab', c: 2 });
ok(runMove && runMove.tab[2].map((c) => c.id).join() === 'KC,QH,JC,10D' && runMove.tab[0].map((c) => c.id).join() === 'KS', 'moving a run keeps its order');
s.tab[3] = [C('KH'), C('QS'), C('JS')];
ok(!K.pick(s, { t: 'tab', c: 3, i: 1 }), 'a run that is not built (same color) cannot be moved as a unit');

// --- stock / waste
s = K.deal(5, 1); let d1 = K.drawStock(s);
ok(d1.waste.length === 1 && d1.stock.length === 23 && d1.waste[0].up, 'draw one turns one card');
s = K.deal(5, 3); let d3 = K.drawStock(s);
ok(d3.waste.length === 3 && d3.stock.length === 21 && d3.waste.every((c) => c.up), 'draw three turns three cards');
let cyc = K.deal(5, 3); for (let i = 0; i < 8; i++) cyc = K.drawStock(cyc);
ok(!cyc.stock.length && cyc.waste.length === 24, 'the deck runs out after 8 turns of three');
cyc = K.drawStock(cyc);
ok(cyc.stock.length === 24 && !cyc.waste.length && cyc.recycles === 1 && cyc.stock.every((c) => !c.up), 'an empty deck turns the waste back over, face down, in order');
s = empty(); s.tab[0] = [C('AS')];
ok(K.drawStock(s) === null, 'nothing to draw when the deck and waste are empty');
s = K.deal(9, 1); const w = K.drawStock(s); const wtop = w.waste[0].id;
ok(K.pick(w, { t: 'waste' })[0].id === wtop, 'the top waste card can be played');

// --- undo history (exact)
const H = new E.History(3); const st0 = K.deal(77, 1); H.push(st0); const st1 = K.drawStock(st0); H.push(st1); H.push(st1); H.push(st1);
ok(H.size() === 3, 'history is bounded');
const back = H.pop(); ok(JSON.stringify(back) === JSON.stringify(st1), 'undo restores the exact previous state');
const H2 = new E.History(5); H2.push(st0); const restored = new E.History(5); restored.load(JSON.parse(JSON.stringify(H2.toJSON())));
ok(JSON.stringify(restored.pop()) === JSON.stringify(st0), 'history survives saving and loading');

// --- safe automatic foundation moves
s = empty(); s.found.S = run(['A', '2', '3'], 'S'); s.found.C = run(['A', '2', '3'], 'C'); s.found.H = run(['A', '2', '3'], 'H'); s.tab[0] = [C('4H')]; s.tab[1] = [C('5H')];
let af = K.autoFoundation(s);
ok(af.state.found.H.length === 4 && af.state.tab[1].length === 1, 'a card goes up automatically only when no lower card of the other color needs it (4♥ yes, 5♥ not yet)');
s = empty(); s.tab[0] = [C('2D'), C('AD')]; s.waste = [C('AC')];
af = K.autoFoundation(s);
ok(af.state.found.D.length === 2 && af.state.found.C.length === 1 && af.moved.length === 3, 'Aces and Twos always go up');

// --- hints
s = empty(); s.tab[0] = [C('AS')]; s.stock = [C('KH', false)];
ok(JSON.stringify(K.hint(s)) === JSON.stringify({ from: { t: 'tab', c: 0 }, to: { t: 'found', s: 'S' } }), 'hint: a card to its foundation first');
s = empty(); s.tab[0] = [C('5C', false), C('4H')]; s.tab[1] = [C('5S')];
const h2 = K.hint(s);
ok(h2 && h2.from.c === 0 && h2.to.c === 1, 'hint: uncover a face-down card');
s = empty(); s.stock = [C('3H', false)]; s.tab[0] = [C('KS')];
ok(K.hint(s).draw === true, 'hint: turn the deck when nothing else helps');
s = empty(); s.tab[0] = [C('KS')]; s.tab[1] = [C('KH')];
ok(K.hint(s) === null, 'hint: nothing useful is reported as such');

// --- finishing and victory
s = empty(); const SUITS = ['S', 'H', 'D', 'C'];
for (const su of SUITS) s.found[su] = run(E.RANKS.slice(0, 12), su);
s.tab[0] = [C('KS')]; s.tab[1] = [C('KH')]; s.tab[2] = [C('KD')]; s.tab[3] = [C('KC')];
ok(K.canFinish(s) && !s.won, 'everything face up: the game can finish itself');
let f = s; let steps = 0; while (!f.won && steps < 10) { const st = K.finishStep(f); f = K.move(f, st.from, st.to); steps++; }
ok(f.won && K.isWon(f) && steps === 4, 'automatic finish ends in victory');

// --- saved-state validation
const good = K.deal(31, 3); ok(K.valid(good), 'a dealt game is valid');
const dup = JSON.parse(JSON.stringify(good)); dup.stock[0].id = dup.tab[6][0].id; ok(!K.valid(dup), 'duplicate card rejected');
const lost = JSON.parse(JSON.stringify(good)); lost.stock.pop(); ok(!K.valid(lost), 'missing card rejected');
const badF = empty(); badF.found.S = [C('2S')]; ok(!K.valid(badF), 'bad foundation order rejected');
ok(!K.valid(null) && !K.valid({ v: 2 }), 'unknown saves rejected');

// --- simulated play: hints + random legal moves, invariants after every action
let rnd = 20261201; const R = () => { rnd = (rnd * 16807) % 2147483647; return rnd / 2147483647; };
let bad = 0, actions = 0, wins = 0;
for (let n = 1; n <= 250; n++) {
  let st = K.deal(n * 97, n % 2 ? 1 : 3);
  for (let k = 0; k < 600 && !st.won; k++) {
    let next = null;
    if (R() < 0.6) { const h = K.hint(st); if (h) next = h.draw ? K.drawStock(st) : K.move(st, h.from, h.to); }
    if (!next) {
      const locs = [{ t: 'waste' }, ...[0, 1, 2, 3, 4, 5, 6].flatMap((c) => st.tab[c].map((x, i) => ({ t: 'tab', c, i })))];
      const l = locs[Math.floor(R() * locs.length)]; const ts = K.targets(st, l);
      next = ts.length ? K.move(st, l, ts[Math.floor(R() * ts.length)]) : K.drawStock(st);
    }
    if (!next) break;
    if (R() < 0.5) next = K.autoFoundation(next).state;
    if (!K.valid(next)) { bad++; break; }
    st = next; actions++;
  }
  if (st.won) wins++;
}
ok(bad === 0 && actions > 50000, `invariants hold over ${actions} simulated actions in 250 games (52 cards, built foundations, face states)`);
// --- comfortable games
let miss = 0; for (let i = 1; i <= 15; i++) for (const dr of [1, 3]) { const sd = K.winnableSeed(i * 7919, dr); if (!K.playsOut(sd, dr)) miss++; }
ok(miss === 0, 'winnable deals: following the hints wins every chosen deal (30 deals, draw one and three)');
// --- Ritnome catalog: third signature attraction, launchable from the desk
{ const cat = require('./ritnome-activity-catalog'); const a = cat.byKey.get('solitario-naipes');
  ok(a && a.available && a.category === 'naipes' && a.origin === 'https://ritnome.com' && fs.existsSync(path.join(BPM, a.path.slice(1))) && cat.categories.naipes.es === 'Naipes Boricuas', 'catalog: Solitario Boricua is offered under Naipes Boricuas and its page exists (desk launch = origin + path + #rl=code)');
  const page = fs.readFileSync(path.join(BPM, a.path.slice(1)), 'utf8');
  ok(/window\.INSTITUCIONAL=\{mode:'individual',done:\{id:'gameDone'/.test(page) && /institucional\.js/.test(page), 'the page reports each completed game through the institutional session'); }
console.log(`Naipes engine: PASS ${pass} / FAIL ${fail}`); process.exit(fail ? 1 : 0);
