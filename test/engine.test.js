const E = require('../src/engine.js'), assert = require('assert');
const C = s => s.split(' ').map(x => { const r = E.RN.indexOf(x.slice(0, -1)), u = 'dchs'.indexOf(x.slice(-1)); assert(r >= 0 && u >= 0, x); return r * 4 + u; });
const beat = (a, b, o) => E.beats(E.combo(C(a), o), E.combo(C(b), o));
// Taiti
assert(beat('2d', 'As')); assert(beat('3c', '3d')); assert(beat('4d 4s', '4c 4h')); assert(!E.combo(C('3d 4d'))); assert(!E.combo(C('Jd Qd Kc As 2s')));
assert(beat('Ad 2c 3c 4c 5c', '2d 3d 4d 5d 6c')); assert(beat('2d 3c 4c 5c 6c', '10d Jd Qd Kc As'));
assert(beat('3d 5d 7d 9d Jd', '10d Jc Qd Kc As')); assert(beat('3d 3c 3h 4d 4c', 'As Ks 9s 8s 2s')); assert(beat('3d 3c 3h 3s 4c', '2d 2c 2h Ad Ac')); assert(beat('3d 4d 5d 6d 7d', '2d 2c 2h 2s Ac'));
assert(beat('3s 4s 5s 6s 8s', 'Kh Ah 9h 5h 7h', { flushSuit: 1 })); assert(!beat('3s 4s 5s 6s 8s', 'Kh Ah 9h 5h 7h', {}));
// Contract scores (standard duplicate table)
[[4, 3, 1, 0, 10, 420], [4, 3, 1, 1, 10, 620], [3, 4, 1, 0, 9, 400], [3, 4, 1, 1, 10, 630], [2, 0, 1, 0, 8, 90], [6, 4, 1, 1, 12, 1440], [7, 4, 1, 1, 13, 2220], [6, 2, 1, 0, 12, 980], [2, 3, 2, 0, 8, 470], [2, 1, 2, 0, 8, 180], [1, 4, 2, 0, 8, 280], [1, 4, 4, 1, 7, 760], [4, 2, 1, 0, 8, -100], [4, 2, 2, 0, 7, -500], [4, 2, 2, 1, 7, -800], [4, 2, 2, 0, 6, -800], [4, 2, 4, 1, 9, -400], [3, 4, 2, 0, 11, 750]].forEach(([l, s, d, v, t, x]) => assert.equal(E.contractScore(l, s, d, v, t), x, [l, s, d, v, t].join()));
// Ban Luck
const w = s => E.worth(C(s)); assert.equal(w('Ad As').mult, 3); assert.equal(w('Ad Ks').name, 'Ban Luck'); assert.equal(w('Ad 5s').pts, 16); assert.equal(w('Ad 5s 9c').pts, 15); assert.equal(w('Ad 5s 3c').pts, 18); assert.equal(w('Ad As 9c').pts, 20); assert.equal(w('7d 7s 7c').mult, 7); assert.equal(w('Ad 2s 3c 4d 5d').mult, 2); assert(w('10d 5s 7c').bust); assert.equal(w('Ad As 2c 3d').pts, 7);
// Full bot games
const stat = {};
for (const [id, G] of Object.entries(E.GAMES)) for (let n = G.min; n <= G.max; n++) for (let r = 0, prev = null; r < 150; r++) {
  const o = { flushSuit: r % 2, comeback: r % 3 === 0, wash: r % 2, broken: r % 3 > 0, ntLead: r % 2, rotate: r % 2, near: r % 2, revolution: r % 4 > 0 };
  const g = G.start(n, o, prev); let steps = 0, size = 0; const st = stat[id + n] = stat[id + n] || { steps: 0, max: 0, bytes: 0, zero: 0, tags: {} };
  while (!g.over) {
    assert(++steps < 4000, id + ' stuck'); const p = G.pending(g); assert(p.length, id + ' nobody to act');
    const s = E.pick(p), v = E.mask(g, s); assert(v.sec === undefined);
    v.hands.forEach((h, i) => { if (h && i !== s) assert(g.up && i === g.dummy || g.shown && g.shown[i], id + ' leak'); });
    const a = G.bot(v, s), e = G.check(v, s, a); assert(!e, id + ' ' + e + JSON.stringify(a)); assert(!G.check(g, s, a));
    G.act(g, s, a); size = Math.max(size, JSON.stringify(E.mask(g, -1)).length);
    const all = [...g.hands.flat(), ...((g.sec && (g.sec.pile || g.sec.deck)) || [])]; assert.equal(new Set(all).size, all.length, id + ' dup');
    if (id === 'cheat') assert.equal(all.length, 52);
  }
  if (id === 'banluck') for (const chips of [Array(n).fill(200), Array.from({ length: n }, () => 1 + E.rnd(30))]) { const p = E.pay(g, chips); assert.equal(p.length, n); assert.equal(p.reduce((a, b) => a + b, 0), 0, 'chips'); p.forEach((x, i) => assert(Number.isInteger(x) && chips[i] + x >= 0, 'overpaid')); }
  assert.equal(g.over.delta.length, n); if (!['contract', 'floating', 'cheat'].includes(id)) assert.equal(g.over.delta.reduce((a, b) => a + b, 0), 0);
  prev = g.next || {}; st.steps += steps / 150; st.max = Math.max(st.max, steps); st.bytes = Math.max(st.bytes, size); if (id === 'floating' || id === 'contract') { const t = g.over.title.replace(/.*(made|broken|down|wash).*/, '$1'); st.tags[t] = (st.tags[t] || 0) + 1; }
}
console.table(Object.fromEntries(Object.entries(stat).map(([k, v]) => [k, { avg: Math.round(v.steps), max: v.max, bytes: v.bytes, tags: JSON.stringify(v.tags) }])));
// bad input from the network must be refused, never thrown on by accident or accepted
for (const G of Object.values(E.GAMES)) { const g = G.start(4, {}, null); for (let s = 0; s < 4; s++) for (const a of [{}, { t: 'play' }, { t: 'play', cards: [99] }, { t: 'play', cards: 'x' }, { t: 'bid', b: 99 }, { t: 'bet', v: -5 }, { t: 'bet', v: 1e9 }, { t: 'call', card: -1 }]) assert(G.check(g, s, a), JSON.stringify(a)); }
// Cheat: after a claim of threes, twos, threes and fours are fine; fives are not. King, ace and two join up.
{ const G = E.GAMES.cheat, g = G.start(3, { near: true }, null), t = i => g.turn, c = () => [g.hands[g.turn][0]]; assert.equal(G.allowed(g).length, 13); G.act(g, g.turn, { t: 'play', rank: 1, cards: c() });
  const b = g.claim.seat; [0, 1, 2].filter(i => i !== b).forEach(i => G.act(g, i, { t: 'ok' })); assert.equal(g.turn, (b + 1) % 3);
  for (let r = 0; r < 13; r++) assert.equal(!G.check(g, g.turn, { t: 'play', rank: r, cards: c() }), r <= 2, 'rank ' + r); assert(G.check(g, g.turn, { t: 'play', cards: c() })); g.rank = 12; assert.deepEqual(G.allowed(g), [11, 12, 0]); }
// Revolution: ranks turn over, suits do not
{ const R = { rev: true }; assert(beat('3d', '2s', R)); assert(beat('3s', '3d', R)); assert(beat('4d 4s', '5c 5h', R)); assert(!beat('2s', 'Ad', R)); assert(beat('3d 4c 5c 6c 7c', 'Ad 2c 3c 4c 5s', R)); assert(beat('3d 3c 3h 9d 9c', '2d 2c 2h 4d 4c', R)); assert(beat('Ad Ac Ah As 9d', '3d 3c 3h 4d 4c', R)); }
// It starts when the Asshole wins a hand, from the second round, once a round, and only if the house rule is on
{ const G = E.GAMES.asshole, play = (prev, on, w) => { const g = G.start(4, { revolution: on }, prev); if (prev) { g.need = null; } g.turn = w;
    const win = c => { G.act(g, w, { t: 'play', cards: [c] }); assert.equal(g.rev, was); for (let i = 0; i < 3; i++) G.act(g, g.turn, { t: 'pass' }); }; let was = false; if (!prev) g.need = null; win(g.hands[w][0]); was = g.rev; const first = g.rev; assert.equal(g.turn, w); win(g.hands[w][0]); assert.equal(g.rev, first); return g; };
  const prev = { order: [2, 0, 3, 1] }; assert(play(prev, true, 1).rev); assert(!play(prev, true, 2).rev); assert(!play(prev, true, 3).rev); assert(!play(prev, false, 1).rev); assert(!play(null, true, 1).rev);
  const g = play(prev, true, 1); g.hands[1] = C('3d 2s'); g.hands[2] = C('Kd 5c'); G.act(g, 1, { t: 'play', cards: C('2s') }); assert(!G.check(g, 2, { t: 'play', cards: C('Kd') })); G.act(g, 2, { t: 'play', cards: C('Kd') }); assert.deepEqual(g.pile, [{ seat: 1, cards: C('2s') }]); assert(!G.start(4, { revolution: true }, prev).rev); }
// Ranks: none in the first round, then King, Queen, Neutral, Jack, Asshole in the order players went out
{ const G = E.GAMES.asshole, run = g => { while (!g.over) { const s = G.pending(g)[0]; G.act(g, s, G.bot(E.mask(g, s), s)); } return g; }, g = G.start(5, {}, null); assert.equal(g.titles, null); run(g);
  const T = ['King', 'Queen', 'Neutral', 'Jack', 'Asshole']; assert.deepEqual(g.out.map(s => g.over.tag[s]), T); assert.deepEqual(g.out.map(s => g.over.delta[s]), [2, 1, 0, -1, -2]); assert.deepEqual(g.out.map(s => G.start(5, {}, g.next).titles[s]), T); }
// Swap: two best for the King's two lowest, one best for the Queen's lowest, done by the deal
for (let r = 0; r < 200; r++) { const G = E.GAMES.asshole, n = 3 + r % 6, q = [...Array(n).keys()].reverse(), g = G.start(n, {}, { order: q }), o = (a, b) => (E.rk(a) + 12) % 13 - (E.rk(b) + 12) % 13 || a - b, p = g.priv;
  assert.equal(g.phase, 'play'); const first = g.hands.findIndex(h => h.includes(4)); assert.deepEqual(G.pending(g), [first]); assert(G.check(g, first, { t: 'play', cards: [g.hands[first].find(c => c !== 4)] })); assert(!G.check(g, first, { t: 'play', cards: [4] })); assert.equal(new Set(g.hands.flat()).size, 52);
  [[q[0], q[n - 1], 2], ...(n > 3 ? [[q[1], q[n - 2], 1]] : [])].forEach(([hi, lo, k]) => { assert.equal(p[hi].got.length, k); assert.deepEqual(p[hi].got, p[lo].lost); assert.deepEqual(p[hi].lost, p[lo].got);
    const was = s => [...g.hands[s].filter(c => !p[s].got.includes(c)), ...p[s].lost].sort(o); assert.deepEqual(was(lo).slice(-k), p[lo].lost); assert.deepEqual(was(hi).slice(0, k), p[hi].lost); });
  if (n === 5) assert.equal(p[q[2]], null); }
// Chips: the banker pays winners and collects from losers, and nobody pays more than they have
{ const B = (res, chips) => E.pay({ n: res.length, bank: 0, res }, chips || res.map(() => 200));
  assert.deepEqual(B([null, 50, -20, 0]), [-30, 50, -20, 0]); assert.deepEqual(B([null, 100, 50, -20], [10, 9, 9, 20]), [-10, 20, 10, -20]); assert.deepEqual(B([null, -150], [200, 40]), [40, -40]); }
// Ban Luck bets: whole chips, up to the limit or what you have
{ const G = E.GAMES.banluck, g = G.start(3, {}, null, [200, 200, 12]), ok = (s, v) => !G.check(g, s, { t: 'bet', v }); assert(ok(1, 1) && ok(1, 37) && ok(1, 50) && !ok(1, 51) && !ok(1, 0) && !ok(1, 2.5) && !ok(1, '5')); assert(ok(2, 12) && !ok(2, 13)); assert(!ok(0, 5)); G.act(g, 1, { t: 'bet', v: 37 }); assert.equal(g.hands[1].length, 0); G.act(g, 2, { t: 'bet', v: 12 }); assert.equal(g.hands[1].length, 2); }
// When a player goes out, nobody has to beat that last play: the next player still in leads anything. The Asshole going out counts as winning the hand.
{ const G = E.GAMES.asshole, go = (w, on) => { const g = G.start(4, { revolution: on }, { order: [2, 0, 3, 1] }); g.turn = w; g.hands[w] = C('2s'); g.passed[(w + 1) % 4] = true; const low = [g.hands[(w + 1) % 4][0]]; G.act(g, w, { t: 'play', cards: C('2s') });
    assert.deepEqual(g.out, [w]); assert.equal(g.cur, null); assert.equal(g.turn, (w + 1) % 4); assert(!g.passed.some(Boolean)); assert(!G.check(g, g.turn, { t: 'play', cards: low })); assert(G.check(g, g.turn, { t: 'pass' })); return g.rev; };
  assert.equal(go(1, true), true); assert.equal(go(1, false), false); assert.equal(go(0, true), false); }
// Taiti: the 3 of diamonds starts every round when all the cards are dealt, whoever won the last one
for (const n of [3, 4]) for (let r = 0, prev = null; r < 20; r++) { const G = E.GAMES.taiti, g = G.start(n, {}, prev); assert.equal(g.need, 4); assert(g.hands[g.turn].includes(4)); while (!g.over) { const s = G.pending(g)[0]; G.act(g, s, G.bot(E.mask(g, s), s)); } prev = g.next || {}; }
// Deal: everyone gets the same number, then the spare cards go one each to the holders of the 3s, diamonds first
for (const [id, G] of Object.entries({ taiti: E.GAMES.taiti, asshole: E.GAMES.asshole })) for (let n = G.min; n <= G.max; n++) for (let r = 0; r < 200; r++) {
  const g = G.start(n, {}, null), all = id === 'asshole' || n > 2, each = all ? Math.floor(52 / n) : 13, spare = all ? 52 - each * n : 0, want = Array(n).fill(each);
  for (let k = 0; k < spare; k++) want[g.hands.findIndex(h => h.includes(4 + k))]++;
  assert.deepEqual(g.hands.map(h => h.length), want, id + n); assert.equal(new Set(g.hands.flat()).size, each * n + spare); }
console.log('ok');
