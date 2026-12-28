/* Void Deck: rules engine. No DOM, no network.
   A card is 0..51: rank = c>>2 (0 is "2" ... 12 is "A"), suit = c&3 (diamonds, clubs, hearts, spades).
   Every game has: start(n, opts, prev), pending(g), check(g, seat, action), act(g, seat, action), bot(view, seat).
   check() and bot() only use what that seat may see, so they also run on a masked view from mask().
   Anything secret lives in g.sec, g.hands and g.priv. Log lines name seats as {0}, {1}... */
(function (root) {
'use strict';
const RN = ['2','3','4','5','6','7','8','9','10','J','Q','K','A'];
const RW = ['Twos','Threes','Fours','Fives','Sixes','Sevens','Eights','Nines','Tens','Jacks','Queens','Kings','Aces'];
const SN = ['\u2666\uFE0E','\u2663\uFE0E','\u2665\uFE0E','\u2660\uFE0E'];
const rk = c => c >> 2, su = c => c & 3, cn = c => RN[rk(c)] + SN[su(c)];
const tv = c => ((rk(c) + 12) % 13) * 4 + su(c);           // Taiti value: 3 of diamonds low, 2 of spades high
const byTv = (a, b) => tv(a) - tv(b);
const val = (c, rev) => rev ? (12 - (tv(c) >> 2)) * 4 + su(c) : tv(c);   // in a revolution 2 is low and 3 is high, suits stay as they are
const ord = g => g.rev ? { ...g.o, rev: true } : g.o;       // the options combo() and plays() need to rank cards right now
const rnd = n => { const a = new Uint32Array(1), lim = 4294967296 - 4294967296 % n; do root.crypto.getRandomValues(a); while (a[0] >= lim); return a[0] % n; };
const pick = a => a[rnd(a.length)], chance = p => rnd(10000) < p * 10000;
const deck = () => { const d = [...Array(52).keys()]; for (let i = 51; i > 0; i--) { const j = rnd(i + 1); [d[i], d[j]] = [d[j], d[i]]; } return d; };
const seats = n => [...Array(n).keys()], fill = (n, v) => Array(n).fill(v);
const cmp = (a, b) => { for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] - b[i]; return 0; };
const say = (g, t) => { g.log = [...(g.log || []), t].slice(-3); };
const own = (hand, cards) => Array.isArray(cards) && cards.length > 0 && cards.length <= 13 && new Set(cards).size === cards.length && Array.isArray(hand) && cards.every(c => hand.includes(c));
const drop = (g, s, cards) => { g.hands[s] = g.hands[s].filter(c => !cards.includes(c)); };

/* ---------- Taiti combinations ---------- */
const KN = ['', 'Straight', 'Flush', 'Full house', 'Four of a kind', 'Straight flush'];
function combo(cards, o = {}) {
  const V = c => val(c, o.rev), n = cards.length, s = cards.slice().sort((a, b) => V(b) - V(a)), R = s.map(c => V(c) >> 2);
  if (n >= 1 && n <= 3) return R.every(r => r === R[0]) ? { n, k: 0, v: [V(s[0])], name: ['', 'Single', 'Pair', 'Triple'][n] } : null;
  if (n !== 5) return null;
  const flush = s.every(c => su(c) === su(s[0]));
  const p = cards.map(rk).sort((a, b) => a - b);
  const straight = p.every((r, i) => !i || r === p[i - 1] + 1) || p.join() === '0,1,2,3,12';
  const m = {}; R.forEach(r => m[r] = (m[r] || 0) + 1);
  const big = +Object.keys(m).find(r => m[r] >= 3), sz = Object.values(m).sort().join();
  const mk = (k, v) => ({ n, k, v, name: KN[k] });
  if (straight && flush) return mk(5, [...R, su(s[0])]);
  if (sz === '1,4') return mk(4, [big]);
  if (sz === '2,3') return mk(3, [big]);
  if (flush) return mk(2, o.flushSuit ? [su(s[0]), ...R] : [...R, su(s[0])]);
  if (straight) return mk(1, [...R, su(s[0])]);
  return null;
}
const beats = (a, b) => a.n === b.n && (a.k !== b.k ? a.k > b.k : cmp(a.v, b.v) > 0);

function plays(hand, o = {}) {                              // a useful set of playable combinations, weakest first
  const V = c => val(c, o.rev), h = hand.slice().sort((a, b) => V(a) - V(b)), by = {}, out = h.map(c => [c]);
  h.forEach(c => (by[rk(c)] = by[rk(c)] || []).push(c));
  const G = Object.values(by), pairs = [], trips = [];
  G.forEach(x => { for (let i = 0; i < x.length; i++) for (let j = i + 1; j < x.length; j++) { pairs.push([x[i], x[j]]); for (let k = j + 1; k < x.length; k++) trips.push([x[i], x[j], x[k]]); } });
  const five = [];
  for (let st = -1; st <= 8; st++) {
    const rs = st < 0 ? [12, 0, 1, 2, 3] : [0, 1, 2, 3, 4].map(i => st + i);
    if (!rs.every(r => by[r])) continue;
    const topR = rs.slice().sort((a, b) => V(b * 4) - V(a * 4))[0];
    by[topR].forEach(t => five.push(rs.map(r => r === topR ? t : by[r][0])));
    for (let s = 0; s < 4; s++) { const f = rs.map(r => by[r].find(c => su(c) === s)); if (f.every(c => c !== undefined)) five.push(f); }
  }
  for (let s = 0; s < 4; s++) { const f = h.filter(c => su(c) === s); if (f.length >= 5) for (let i = 4; i < f.length; i++) { five.push([...f.slice(0, 4), f[i]]); if (i > 4) five.push(f.slice(i - 4, i + 1)); } }
  trips.forEach(t => pairs.forEach(p => { if (rk(t[0]) !== rk(p[0])) five.push([...t, ...p]); }));
  G.filter(x => x.length === 4).forEach(x => { const k = h.find(c => !x.includes(c)); if (k !== undefined) five.push([...x, k]); });
  return [...out, ...pairs, ...trips, ...five].map(c => ({ c, m: combo(c, o) })).filter(x => x.m).sort((a, b) => a.m.n - b.m.n || a.m.k - b.m.k || cmp(a.m.v, b.m.v));
}

const PILE = 4;
function climb(asshole) {
  const live = (g, s) => !g.out.includes(s);
  const after = (g, s, ok) => { for (let i = 1; i <= g.n; i++) { const t = (s + i) % g.n; if (ok(t)) return t; } return -1; };
  function start(n, o, prev) {
    const d = deck(), hands = seats(n).map(() => []);
    if (!asshole && n < 3) hands.forEach(h => h.push(...d.splice(0, 13)));
    else {
      const f = rnd(n); d.forEach((c, i) => { if (asshole || i < 13 * Math.min(n, 4) && n === 4 || i < 51 && n === 3) hands[(f + i) % n].push(c); });
      if (!asshole && n === 3) hands[Math.max(0, hands.findIndex(h => h.includes(4)))].push(d[51]);
    }
    const g = { n, o, hands, phase: 'play', cur: null, last: null, passed: fill(n, false), out: [], played: fill(n, false), log: [], priv: fill(n, null), titles: null, pile: [], rev: false };
    const low = hands.flat().sort(byTv)[0];
    g.need = low; g.turn = hands.findIndex(h => h.includes(low));
    if (asshole && prev && prev.order && prev.order.length === n) {
      const q = prev.order, sw = [[q[0], q[n - 1], 2]]; if (n >= 4) sw.push([q[1], q[n - 2], 1]);
      g.titles = titles(q, n); g.need = null; g.turn = q[0];
      sw.forEach(([hi, lo, k]) => {                         // both sides choose from the hand they were dealt, so a card never comes straight back
        const h = hands[lo].slice().sort(byTv), best = h.slice(-k), low = hands[hi].slice().sort(byTv).slice(0, k);
        drop(g, lo, best); drop(g, hi, low); g.hands[hi].push(...best); g.hands[lo].push(...low);
        g.priv[hi] = { got: best, lost: low }; g.priv[lo] = { got: low, lost: best };
      });
      say(g, `Cards are swapped. {${g.turn}} is King and leads.`);
    } else say(g, `{${g.turn}} has the ${cn(low)} and starts.`);
    return g;
  }
  function titles(q, n) { const t = fill(n, 'Neutral'); t[q[0]] = 'King'; t[q[n - 1]] = 'Asshole'; if (n >= 4) { t[q[1]] = 'Queen'; t[q[n - 2]] = 'Jack'; } return t; }
  const pending = g => g.over ? [] : [g.turn];
  function check(g, s, a) {
    if (g.over) return 'This round is over.';
    if (!pending(g).includes(s)) return 'Not your turn yet.';
    if (a.t === 'pass') return g.cur ? null : 'You lead, so you must play something.';
    if (a.t !== 'play' || !own(g.hands[s], a.cards)) return 'Choose cards from your hand.';
    const m = combo(a.cards, ord(g));
    if (!m) return 'That is not a valid combination.';
    if (g.need !== null && !a.cards.includes(g.need)) return `The first play must include the ${cn(g.need)}.`;
    if (g.cur) { const b = combo(g.cur.cards, ord(g)); if (m.n !== b.n) return `You need ${b.n} card${b.n > 1 ? 's' : ''} to follow.`; if (!beats(m, b)) return 'That does not beat the table.'; }
    return null;
  }
  function advance(g, s) {
    const can = t => live(g, t) && !g.passed[t] && t !== g.cur.seat;
    const t = after(g, s, can);
    if (t >= 0) { g.turn = t; return; }
    const w = g.cur.seat; g.last = g.cur; g.cur = null; g.passed = fill(g.n, false);
    g.turn = live(g, w) ? w : after(g, w, x => live(g, x));
    if (asshole && g.o.revolution && !g.rev && g.titles && g.titles[w] === 'Asshole') { g.rev = true; return say(g, `Revolution by {${w}}! 3 is now highest and 2 lowest. {${g.turn}} leads.`); }
    say(g, `Everyone passed. {${g.turn}} leads.`);
  }
  function act(g, s, a) {
    g.priv[s] = null;
    if (a.t === 'pass') { g.passed[s] = true; say(g, `{${s}} passed.`); return advance(g, s); }
    const cards = a.cards.slice().sort(byTv), m = combo(cards, ord(g));
    g.pile = g.cur ? [...(g.pile || []), { seat: g.cur.seat, cards: g.cur.cards }].slice(-PILE) : [];   // earlier plays that show under the latest one
    drop(g, s, cards); g.cur = { seat: s, cards, name: m.name }; g.last = null; g.need = null; g.played[s] = true;
    if (g.o.comeback) g.passed = fill(g.n, false);
    say(g, `{${s}} played ${m.n === 1 ? 'the ' + cn(cards[0]) : m.n < 4 ? `a ${m.name.toLowerCase()} of ${RW[rk(cards[0])]}` : `a ${m.name.toLowerCase()}`}.`);
    if (!g.hands[s].length) {
      g.out.push(s);
      if (!asshole) return endTaiti(g, s);
      const left = seats(g.n).filter(t => live(g, t));
      if (left.length === 1) { g.out.push(left[0]); return endAss(g); }
      say(g, `{${s}} is out!`);
    }
    advance(g, s);
  }
  function endTaiti(g, w) {
    const d = g.hands.map((h, i) => i === w ? 0 : -h.length * (!g.played[i] ? 3 : h.length >= 10 ? 2 : 1)); d[w] = -d.reduce((x, y) => x + y, 0);
    g.over = { title: `{${w}} wins`, delta: d, tag: g.hands.map((h, i) => i === w ? 'Cleared the hand' : `${h.length} left${!g.played[i] ? ', tripled' : h.length >= 10 ? ', doubled' : ''}`), win: [w] };
  }
  function endAss(g) {
    const t = titles(g.out, g.n), P = { King: 2, Queen: 1, Neutral: 0, Jack: -1, Asshole: -2 };
    g.over = { title: `{${g.out[0]}} is King`, delta: t.map(x => P[x]), tag: t, win: [g.out[0]] }; g.next = { order: g.out.slice() }; g.titles = t;
  }
  function bot(g, s) {
    const h = g.hands[s];
    const P = plays(h, ord(g)).filter(x => !check(g, s, { t: 'play', cards: x.c }));
    const danger = Math.min(...g.counts.filter((c, i) => i !== s && c > 0)) <= 3;
    const cost = x => {                                      // breaking up groups and burning twos and aces both cost
      let c = 0; const used = new Set(x.c);
      x.c.forEach(k => { const same = h.filter(q => rk(q) === rk(k)); if (same.some(q => !used.has(q))) c += 6; const v = val(k, g.rev) >> 2; c += v === 12 ? 22 : v === 11 ? 9 : v; });
      return c / x.c.length;
    };
    if (!P.length) return { t: 'pass' };
    if (P.some(x => x.c.length === h.length)) return { t: 'play', cards: P.find(x => x.c.length === h.length).c };
    if (g.cur) {
      P.sort((a, b) => cost(a) - cost(b)); const b = P[0];
      if (!danger && h.length > 5 && cost(b) > 17 && chance(.75)) return { t: 'pass' };
      return { t: 'play', cards: b.c };
    }
    P.sort((a, b) => (cost(a) - a.c.length * 2.2) - (cost(b) - b.c.length * 2.2));
    if (Math.min(...g.counts.filter((c, i) => i !== s && c > 0)) === 1) { const m = P.filter(x => x.c.length > 1); if (m.length) return { t: 'play', cards: m[0].c }; return { t: 'play', cards: P.sort((a, b) => cmp(b.m.v, a.m.v))[0].c }; }
    return { t: 'play', cards: P[0].c };
  }
  return { start, pending, check, act, bot };
}

/* ---------- Bridge, floating and contract ---------- */
const STR = ['\u2663\uFE0E', '\u2666\uFE0E', '\u2665\uFE0E', '\u2660\uFE0E', 'NT'], S2C = [1, 0, 2, 3];   // strain <-> card suit
const bidName = b => b === -1 ? 'Pass' : b === -2 ? 'Double' : b === -3 ? 'Redouble' : (b / 5 | 0) + 1 + STR[b % 5];
const hcp = h => h.reduce((t, c) => t + Math.max(0, rk(c) - 8), 0);
const suitLen = h => [0, 1, 2, 3].map(s => h.filter(c => su(c) === s).length);
const points = h => hcp(h) + suitLen(h).reduce((t, l) => t + Math.max(0, l - 4), 0);
const VUL = [0, 1, 2, 3, 1, 2, 3, 0, 2, 3, 0, 1, 3, 0, 1, 2];
function contractScore(lv, st, dbl, vul, tricks) {
  const need = lv + 6, over = tricks - need;
  if (over < 0) {
    const d = -over; if (dbl === 1) return -d * (vul ? 100 : 50);
    let t = 0; for (let i = 1; i <= d; i++) t += vul ? (i === 1 ? 200 : 300) : (i === 1 ? 100 : i < 4 ? 200 : 300);
    return -t * dbl / 2;
  }
  const per = st < 2 ? 20 : 30, base = (per * lv + (st === 4 ? 10 : 0)) * dbl;
  return base + (base >= 100 ? (vul ? 500 : 300) : 50) + (lv === 6 ? (vul ? 750 : 500) : lv === 7 ? (vul ? 1500 : 1000) : 0)
    + (dbl > 1 ? 25 * dbl : 0) + over * (dbl === 1 ? per : (vul ? 100 : 50) * dbl);
}
function winner(trick, tr) {
  const led = su(trick[0][1]), T = tr < 4 ? S2C[tr] : -1, val = c => su(c) === T ? 100 + rk(c) : su(c) === led ? rk(c) : -1;
  return trick.reduce((b, x) => val(x[1]) > val(b[1]) ? x : b)[0];
}
function bridge(contract) {
  const mate = s => (s + 2) % 4;
  function start(n, o, prev) {
    let hands, d, tries = 0;
    do { d = deck(); hands = seats(4).map(i => d.slice(i * 13, i * 13 + 13)); } while (!contract && o.wash && hands.some(h => points(h) < 4) && ++tries < 500);
    const deal = prev && prev.deal !== undefined ? prev.deal + 1 : 0, dealer = deal % 4;
    const g = { n: 4, o, contract, hands, phase: 'bid', deal, dealer, turn: dealer, bids: [], high: null, dbl: 1, decl: -1, tr: -1, target: 0, call: null, partner: -1, dummy: -1, up: false, trick: [], lastTrick: null, won: [0, 0, 0, 0], broken: false, log: [], sec: { partner: -1 }, vul: contract ? VUL[deal % 16] : 0 };
    say(g, `{${dealer}} bids first.`); return g;
  }
  const actor = g => g.phase === 'play' && g.up && g.turn === g.dummy ? g.decl : g.turn;
  const pending = g => g.over ? [] : [actor(g)];
  function legal(g) {
    const h = g.hands[g.turn] || [];
    if (g.trick.length) { const f = h.filter(c => su(c) === su(g.trick[0][1])); return f.length ? f : h; }
    if (!contract && g.o.broken && g.tr < 4 && !g.broken) { const f = h.filter(c => su(c) !== S2C[g.tr]); if (f.length) return f; }
    return h;
  }
  function check(g, s, a) {
    if (g.over) return 'This round is over.';
    if (actor(g) !== s) return 'Not your turn yet.';
    if (g.phase === 'bid') {
      if (a.t !== 'bid' || !Number.isInteger(a.b) || a.b < -3 || a.b > 34) return 'Make a bid or pass.';
      if (a.b === -1) return null;
      if (a.b === -2) return contract && g.high && g.dbl === 1 && g.high.seat % 2 !== s % 2 ? null : 'You cannot double now.';
      if (a.b === -3) return contract && g.high && g.dbl === 2 && g.high.seat % 2 === s % 2 ? null : 'You cannot redouble now.';
      return g.high && a.b <= g.high.b ? 'Bid higher than ' + bidName(g.high.b) + '.' : null;
    }
    if (g.phase === 'call') return a.t === 'call' && Number.isInteger(a.card) && a.card >= 0 && a.card < 52 ? null : 'Call a card.';
    const h = g.hands[g.turn];
    if (a.t !== 'play' || !h || !h.includes(a.card)) return 'Choose a card from the hand on turn.';
    if (legal(g).includes(a.card)) return null;
    return g.trick.length ? `You must follow ${SN[su(g.trick[0][1])]}.` : 'Trumps are not broken yet.';
  }
  function act(g, s, a) {
    if (g.phase === 'bid') {
      g.bids.push([s, a.b]); say(g, `{${s}}: ${bidName(a.b)}.`);
      if (a.b >= 0) { g.high = { seat: s, b: a.b }; g.dbl = 1; } else if (a.b === -2) g.dbl = 2; else if (a.b === -3) g.dbl = 4;
      let p = 0; for (let i = g.bids.length - 1; i >= 0 && g.bids[i][1] === -1; i--) p++;
      g.turn = (s + 1) % 4;
      if (g.high && p >= 3) {
        const st = g.high.b % 5; g.tr = st; g.target = (g.high.b / 5 | 0) + 7;
        g.decl = contract ? g.bids.find(([x, b]) => b >= 0 && b % 5 === st && x % 2 === g.high.seat % 2)[0] : g.high.seat;
        if (contract) { g.dummy = mate(g.decl); g.partner = g.dummy; begin(g); } else { g.phase = 'call'; g.turn = g.decl; say(g, `{${g.decl}} won the bid and calls a partner.`); }
      } else if (!g.high && p >= 4) { g.over = { title: 'All pass, so wash the cards', delta: [0, 0, 0, 0], tag: g.hands.map(h => points(h) + ' points'), win: [] }; g.next = { deal: g.deal }; }
      return;
    }
    if (g.phase === 'call') { g.call = a.card; g.sec.partner = g.hands.findIndex(h => h.includes(a.card)); say(g, `{${s}} called the ${cn(a.card)}. Whoever has it is the secret partner.`); return begin(g); }
    const t = g.turn; drop(g, t, [a.card]);
    if (!g.trick.length) g.lastTrick = null;
    g.trick.push([t, a.card]);
    if (contract) g.up = true;
    if (g.tr < 4 && su(a.card) === S2C[g.tr]) g.broken = true;
    if (a.card === g.call) { g.partner = t; say(g, t === g.decl ? `{${t}} was playing alone!` : `{${t}} is the partner!`); } else say(g, `{${t}} played the ${cn(a.card)}.`);
    if (g.trick.length < 4) { g.turn = (t + 1) % 4; return; }
    const w = winner(g.trick, g.tr); g.won[w]++; g.lastTrick = { by: w, cards: g.trick }; g.trick = []; g.turn = w; say(g, `{${w}} took the trick.`);
    finish(g);
  }
  function begin(g) { g.phase = 'play'; g.turn = !contract && g.tr === 4 && g.o.ntLead ? g.decl : (g.decl + 1) % 4; }
  function finish(g) {
    const total = g.won.reduce((a, b) => a + b, 0), pa = contract ? g.dummy : g.sec.partner, side = s => s === g.decl || s === pa;
    const got = seats(4).filter(side).reduce((t, s) => t + g.won[s], 0), made = got >= g.target, dead = total - got > 13 - g.target;
    if (total < 13 && (contract || !(made || dead))) return;
    g.partner = pa; const lv = g.target - 6, res = bidName(g.high.b) + (g.dbl === 2 ? ' doubled' : g.dbl === 4 ? ' redoubled' : '');
    let delta;
    if (contract) { const sc = contractScore(lv, g.tr, g.dbl, g.vul >> (g.decl % 2) & 1, got); delta = seats(4).map(s => side(s) ? Math.max(0, sc) : Math.max(0, -sc)); }
    else { const v = made ? 1 << (lv - 1) : 1 << Math.max(0, total - got - (13 - g.target) - 1); delta = seats(4).map(s => side(s) === made ? v : 0); }
    const diff = got - g.target;
    g.over = { title: made ? `${res} made${contract && diff ? ' with ' + diff + ' over' : ''}` : contract ? `${res} down ${-diff}` : `${res} is broken`, delta, win: seats(4).filter(s => side(s) === made), tag: seats(4).map(s => (s === g.decl ? 'Declarer' : side(s) ? (contract ? 'Dummy' : 'Partner') : 'Defender') + ', ' + g.won[s] + ' trick' + (g.won[s] === 1 ? '' : 's')) };
    g.next = { deal: g.deal };
  }
  function friend(g, s, x) {
    if (contract) return x % 2 === s % 2;
    if (s === g.decl) return x === g.partner;
    if (s === g.partner || (g.hands[s] || []).includes(g.call)) return x === g.decl;
    return x !== g.decl && g.partner >= 0 && x !== g.partner;
  }
  function botBid(g, s) {
    const h = g.hands[s], p = points(h), L = suitLen(h).map((l, i) => [l, hcp(h.filter(c => su(c) === i)), i]).sort((a, b) => b[0] - a[0] || b[1] - a[1]);
    const long = S2C[L[0][2]], bal = L[0][0] <= 5 && L[3][0] >= 2, nxt = g.high ? g.high.b + 1 : 0;
    const low = st => { const lv = Math.ceil((nxt - st) / 5); return Math.max(0, lv) * 5 + st; }, lvl = b => (b / 5 | 0) + 1;
    const go = (st, max) => { const b = low(st); return b <= 34 && lvl(b) <= max ? { t: 'bid', b } : { t: 'bid', b: -1 }; };
    if (!contract) {
      if (g.high && g.high.seat === s) return { t: 'bid', b: -1 };
      const st = bal && p >= 16 ? 4 : L[0][0] >= 5 || p >= 13 ? long : -1;
      return st < 0 ? { t: 'bid', b: -1 } : go(st, Math.min(5, Math.floor((p - 7) / 3) + (L[0][0] > 5 ? 1 : 0)));
    }
    const mine = g.bids.filter(([x, b]) => x === s && b >= 0), pb = g.bids.filter(([x, b]) => x === mate(s) && b >= 0), opp = g.high && g.high.seat % 2 !== s % 2;
    if (!pb.length) {
      if (mine.length) return { t: 'bid', b: -1 };
      if (!g.high) return p < 12 ? { t: 'bid', b: -1 } : bal && p >= 15 && p <= 17 ? go(4, 1) : go(L[0][0] >= 5 ? long : (h.filter(c => su(c) === 0).length >= h.filter(c => su(c) === 1).length ? 1 : 0), 1);
      return p >= 10 && L[0][0] >= 5 ? go(long, p >= 13 ? 2 : 1) : { t: 'bid', b: -1 };
    }
    const last = pb[pb.length - 1][1], ps = last % 5, tot = p + (last === 4 ? 15 : last >= 5 && g.bids.find(x => x[1] >= 0)[0] === s ? 8 : 12) - (mine.length ? 2 : 0);
    if (p < 6 && !mine.length) return { t: 'bid', b: -1 };
    const fit = ps < 4 && h.filter(c => su(c) === S2C[ps]).length >= (mine.length ? 2 : 3), st = fit && !(ps < 2 && bal && tot >= 25) ? ps : L[0][0] >= 5 && !mine.some(([, b]) => b % 5 === long) ? long : fit ? ps : 4;
    const max = tot >= 33 ? 6 : tot >= 25 ? (st === 4 ? 3 : st < 2 ? 5 : 4) : tot >= 22 ? 3 : tot >= 18 ? 2 : 1;
    if (!opp && g.high.b % 5 === st && lvl(g.high.b) >= (st === 4 ? 3 : 4) && max < 6) return { t: 'bid', b: -1 };
    if (tot >= 25 && fit && st > 1 && st < 4 && low(st) <= 15 + st) return { t: 'bid', b: 15 + st };
    return go(st, max);
  }
  function bot(g, s) {
    if (g.phase === 'bid') return botBid(g, s);
    const mineH = g.hands[s];
    if (g.phase === 'call') {
      const order = []; if (g.tr < 4) for (const r of [12, 11, 10]) order.push(r * 4 + S2C[g.tr]);
      suitLen(mineH).map((l, i) => [l, i]).sort((a, b) => b[0] - a[0]).forEach(([, i]) => order.push(48 + i)); for (let r = 11; r > 5; r--) for (let i = 3; i >= 0; i--) order.push(r * 4 + i);
      return { t: 'call', card: order.find(c => !mineH.includes(c)) };
    }
    const t = g.turn, L = legal(g).slice().sort((a, b) => rk(a) - rk(b)), T = g.tr < 4 ? S2C[g.tr] : -1, h = g.hands[t], len = suitLen(h);
    const play = c => ({ t: 'play', card: c });
    const junk = () => L.slice().sort((a, b) => (su(a) === T) * 20 + rk(a) - (su(b) === T) * 20 - rk(b))[0];
    if (!g.trick.length) {
      const att = friend(g, s, g.decl) || s === g.decl;
      if (att && T >= 0) { const tr = L.filter(c => su(c) === T); if (tr.length >= 3) return play(tr[tr.length - 1]); }
      const ace = L.filter(c => rk(c) === 12 && su(c) !== T); if (ace.length && chance(.7)) return play(pick(ace));
      const seq = L.filter(c => rk(c) >= 9 && su(c) !== T && h.includes(c - 4)); if (seq.length) return play(seq[seq.length - 1]);
      return play(L.slice().sort((a, b) => (su(a) === T) - (su(b) === T) || len[su(b)] - len[su(a)] || rk(a) - rk(b))[0]);
    }
    const w = winner(g.trick, g.tr), wc = g.trick.find(x => x[0] === w)[1], lastSeat = g.trick.length === 3;
    const wins = L.filter(c => winner([...g.trick, [t, c]], g.tr) === t);
    if (friend(g, t, w) && (lastSeat || rk(wc) >= 11 || su(wc) === T)) return play(junk());
    if (!wins.length) return play(junk());
    if (lastSeat || su(wins[0]) === T) return play(wins[0]);
    const top = wins[wins.length - 1]; if (rk(top) >= 11 || g.trick.length === 2) return play(top);
    return play(junk());
  }
  return { start, pending, check, act, bot, legal, actor };
}

/* ---------- Cheat ----------
   With o.near, a claim is the same rank as the last one, one up or one down, and a fresh pile starts anywhere.
   Without it, claims count up from aces. g.rank is the last claimed rank (near) or the rank due (count up). */
const cheat = {
  allowed: g => !g.o.near ? [g.rank] : g.rank === null ? seats(13) : [(g.rank + 12) % 13, g.rank, (g.rank + 1) % 13],
  start(n, o, prev) {
    const d = deck(), hands = seats(n).map(() => []), f = rnd(n); d.forEach((c, i) => hands[(f + i) % n].push(c));
    const g = { n, o, hands, phase: 'play', turn: prev && prev.first !== undefined ? prev.first % n : rnd(n), rank: 12, pile: 0, claim: null, ok: fill(n, false), reveal: null, log: [], priv: fill(n, null), sec: { pile: [], last: [] } };
    if (o.near) g.rank = null;
    say(g, `{${g.turn}} starts with ${o.near ? 'any rank' : 'Aces'}.`); return g;
  },
  pending: g => g.over ? [] : g.phase === 'call' ? seats(g.n).filter(s => s !== g.claim.seat && !g.ok[s]) : [g.turn],
  check(g, s, a) {
    if (g.over) return 'This round is over.';
    if (!cheat.pending(g).includes(s)) return 'Not your turn yet.';
    if (g.phase === 'call') return a.t === 'cheat' || a.t === 'ok' ? null : 'Call cheat or let it go.';
    if (a.t !== 'play' || !own(g.hands[s], a.cards) || a.cards.length > 4) return 'Choose 1 to 4 cards.';
    return !g.o.near || cheat.allowed(g).includes(a.rank) ? null : 'Claim the same rank, one up or one down.';
  },
  act(g, s, a) {
    if (g.phase === 'play') {
      if (g.o.near) g.rank = a.rank;
      drop(g, s, a.cards); g.sec.pile.push(...a.cards); g.sec.last = a.cards; g.pile = g.sec.pile.length; g.reveal = null; g.priv = fill(g.n, null);
      g.claim = { seat: s, k: a.cards.length, rank: g.rank }; g.ok = fill(g.n, false); g.phase = 'call';
      return say(g, `{${s}} says: ${a.cards.length} ${a.cards.length > 1 ? RW[g.rank] : RW[g.rank].replace(/e?s$/, m => g.rank === 4 ? '' : m === 'es' && g.rank !== 4 ? 'e' : '')}.`);
    }
    const c = g.claim;
    if (a.t === 'ok') { g.ok[s] = true; if (!cheat.pending(g).length) cheat.next(g); return; }
    const lied = g.sec.last.some(x => rk(x) !== c.rank), loser = lied ? c.seat : s;
    g.reveal = { by: s, seat: c.seat, cards: g.sec.last, lied, loser, took: g.pile }; g.priv[loser] = { got: g.sec.pile.slice() };
    g.hands[loser].push(...g.sec.pile); g.sec.pile = []; g.pile = 0;
    say(g, lied ? `{${s}} caught {${c.seat}} cheating!` : `{${c.seat}} was honest. {${s}} takes the pile.`);
    cheat.next(g);
  },
  next(g) {
    const s = g.claim.seat;
    if (!g.hands[s].length) { g.over = { title: `{${s}} wins`, delta: seats(g.n).map(i => i === s ? 1 : 0), tag: g.hands.map(h => h.length ? h.length + ' left' : 'Cleared the hand'), win: [s] }; g.next = { first: s }; return; }
    g.phase = 'play'; g.turn = (s + 1) % g.n; g.rank = !g.o.near ? (g.rank + 1) % 13 : g.reveal ? null : g.rank; g.sec.last = [];
  },
  bot(g, s) {
    const h = g.hands[s];
    if (g.phase === 'call') {
      const c = g.claim, mine = h.filter(x => rk(x) === c.rank).length; if (mine + c.k > 4) return { t: 'cheat' };
      let p = .03 + (c.k - 1) * .06 + mine * .06; if (!g.counts[c.seat]) p = .4; else if (g.counts[c.seat] < 4) p += .06;
      return { t: chance(p * 2 / (g.n - 1)) ? 'cheat' : 'ok' };
    }
    if (g.o.near) {
      const A = cheat.allowed(g), of = r => h.filter(c => rk(c) === r), best = A.slice().sort((a, b) => of(b).length - of(a).length)[0], mine = of(best);
      const lonely = h.filter(c => !A.includes(rk(c))).sort((a, b) => of(rk(a)).length - of(rk(b)).length);
      if (mine.length) return { t: 'play', rank: best, cards: mine.length < 3 && lonely.length && chance(.2) ? [...mine, lonely[0]] : mine };
      return { t: 'play', rank: pick(A), cards: lonely.slice(0, chance(h.length > 8 ? .35 : .1) ? 2 : 1) };
    }
    const real = h.filter(c => rk(c) === g.rank), far = c => { for (let i = 1; i <= 13; i++) if ((g.rank + i * g.n) % 13 === rk(c)) return i; return 14; };
    const lies = h.filter(c => rk(c) !== g.rank).sort((a, b) => far(b) - far(a));
    if (real.length) return { t: 'play', cards: real.length < 3 && lies.length && chance(.25) ? [...real, lies[0]] : real };
    return { t: 'play', cards: lies.slice(0, chance(h.length > 8 ? .35 : .1) ? 2 : 1) };
  }
};

/* ---------- Ban Luck ---------- */
function worth(cards) {
  const n = cards.length, A = cards.filter(c => rk(c) === 12).length, opt = n === 2 ? [11, 10, 1] : n === 3 ? [10, 1] : [1];
  let sums = [cards.filter(c => rk(c) < 12).reduce((t, c) => t + Math.min(10, rk(c) + 2), 0)];
  for (let i = 0; i < A; i++) sums = sums.flatMap(x => opt.map(o => x + o));
  const ok = sums.filter(x => x <= 21), pts = ok.length ? Math.max(...ok) : Math.min(...sums), bust = pts > 21;
  let k = 0, mult = 1, name = bust ? 'Burst, ' + pts : pts + ' points';
  if (n === 2 && A === 2) { k = 5; mult = 3; name = 'Ban Ban'; }
  else if (n === 2 && A === 1 && cards.some(c => rk(c) >= 8 && rk(c) < 12)) { k = 4; mult = 2; name = 'Ban Luck'; }
  else if (n === 3 && cards.every(c => rk(c) === 5)) { k = 3; mult = 7; name = 'Triple sevens'; }
  else if (n === 5 && !bust) { k = 2; mult = pts === 21 ? 3 : 2; name = 'Five dragon'; }
  return { pts, bust, k, mult, name };
}
/* ---------- Chips ----------
   Everyone starts a table with CHIPS. Each game keeps its own scoring, and RATE turns one of its points into chips. */
const CHIPS = 200, MAXBET = 50, RATE = { taiti: 1, asshole: 5, floating: 2, contract: .1, cheat: 10, banluck: 1 };
function share(owed, pool) {                                // pay what is owed, or split the pool in proportion when it is too small
  const sum = owed.reduce((a, b) => a + b, 0); if (sum <= pool) return owed.slice();
  const out = owed.map(x => Math.floor(x * pool / sum)); let left = pool - out.reduce((a, b) => a + b, 0);
  seats(owed.length).filter(i => owed[i]).sort((a, b) => owed[b] - owed[a]).forEach(i => { if (left > 0) { out[i]++; left--; } });
  return out;
}
function pay(id, g, chips) {                                // chips won and lost in a finished round: adds up to zero, and nobody pays more than they have
  const banker = id === 'banluck' ? g.bank : -1, d = (banker < 0 ? g.over.delta : g.res).map((x, i) => i === banker ? 0 : Math.round((x || 0) * RATE[id]));
  let due = d.map(x => Math.max(0, -x)), win = d.map(x => Math.max(0, x));
  if (banker < 0) {                                         // bridge and cheat only score one side, so the other side pays it
    const W = win.filter(Boolean).length, L = g.n - W, top = Math.max(...win);
    if (W && !due.some(Boolean)) { const pot = top * Math.max(W, L); due = win.map(x => x ? 0 : pot / L); win = win.map(x => x ? pot / W : 0); }
  }
  const paid = due.map((x, i) => Math.min(x, chips[i])), pot = paid.reduce((a, b) => a + b, 0);
  const got = share(win, pot + (banker < 0 ? 0 : chips[banker])), r = got.map((x, i) => x - paid[i]);
  if (banker >= 0) r[banker] = pot - got.reduce((a, b) => a + b, 0);
  return r;
}
const banluck = {
  top: (g, s) => g.max ? g.max[s] : MAXBET,
  start(n, o, prev, chips) {
    const bank = prev && prev.bank !== undefined ? prev.bank % n : 0;
    const g = { n, o, hands: seats(n).map(() => []), phase: 'bet', bank, turn: bank, bets: fill(n, 0), max: seats(n).map(i => Math.min(MAXBET, chips ? chips[i] : MAXBET)), shown: fill(n, false), done: fill(n, false), res: fill(n, null), log: [], sec: { deck: deck() } };
    say(g, `{${bank}} is the banker. Place your bets.`); return g;
  },
  pending: g => g.over ? [] : g.phase === 'bet' ? seats(g.n).filter(s => s !== g.bank && !g.bets[s]) : [g.turn],
  check(g, s, a) {
    if (g.over) return 'This round is over.';
    if (!banluck.pending(g).includes(s)) return 'Not your turn yet.';
    if (g.phase === 'bet') return a.t === 'bet' && Number.isInteger(a.v) && a.v >= 1 && a.v <= banluck.top(g, s) ? null : `Bet from 1 to ${banluck.top(g, s)} chips.`;
    const w = worth(g.hands[s]), k = g.hands[s].length;
    if (a.t === 'hit') return k < 5 && !w.bust ? null : 'No more cards.';
    if (g.phase === 'play') { if (a.t === 'run') return k === 2 && w.pts === 15 ? null : 'You can only run with 15 from two cards.'; return a.t === 'stand' ? (w.pts >= 16 ? null : 'You need at least 16 to stand.') : 'Draw or stand.'; }
    if (w.pts < 16) return 'The banker needs at least 16 to open.';
    if (a.t === 'all') return null;
    return a.t === 'open' && Number.isInteger(a.seat) && a.seat !== s && g.res[a.seat] === null && a.seat >= 0 && a.seat < g.n ? null : 'Choose a hand to open.';
  },
  act(g, s, a) {
    const D = g.sec.deck, B = g.bank;
    if (g.phase === 'bet') {
      g.bets[s] = a.v; if (banluck.pending(g).length) return;
      for (let r = 0; r < 2; r++) for (let i = 1; i <= g.n; i++) g.hands[(B + i) % g.n].push(D.pop());
      const W = g.hands.map(worth), bw = W[B];
      say(g, 'Cards are out.');
      if (bw.k) { say(g, `The banker has ${bw.name}!`); seats(g.n).forEach(i => { if (i !== B) banluck.settle(g, i); }); return banluck.end(g); }
      seats(g.n).forEach(i => { if (i !== B && W[i].k) { banluck.settle(g, i); say(g, `{${i}} has ${W[i].name}!`); } });
      g.phase = 'play'; g.turn = B; return banluck.step(g);
    }
    if (a.t === 'hit') {
      g.hands[s].push(D.pop()); const w = worth(g.hands[s]); say(g, `{${s}} drew a card.`);
      if (!w.bust && g.hands[s].length < 5) return;
      if (g.phase === 'play') { g.done[s] = true; return banluck.step(g); }
      say(g, w.bust ? 'The banker burst!' : 'The banker has a five dragon!'); return banluck.all(g);
    }
    if (a.t === 'run') { g.res[s] = 0; g.shown[s] = true; say(g, `{${s}} ran with 15.`); return banluck.step(g); }
    if (a.t === 'stand') { g.done[s] = true; say(g, `{${s}} stands.`); return banluck.step(g); }
    if (a.t === 'all') return banluck.all(g);
    banluck.settle(g, a.seat); say(g, `The banker opened {${a.seat}}: ${worth(g.hands[a.seat]).name}.`);
    if (seats(g.n).every(i => i === B || g.res[i] !== null)) banluck.end(g);
  },
  step(g) {
    do g.turn = (g.turn + 1) % g.n; while (g.turn !== g.bank && (g.res[g.turn] !== null || g.done[g.turn]));
    if (g.turn === g.bank) { if (seats(g.n).every(i => i === g.bank || g.res[i] !== null)) return banluck.end(g); g.phase = 'bank'; say(g, `Banker {${g.bank}} to play.`); }
  },
  settle(g, i) {
    const p = worth(g.hands[i]), b = worth(g.hands[g.bank]); let r;
    if (p.bust && b.bust) r = 0; else if (p.bust) r = -1; else if (b.bust) r = p.mult;
    else if (p.k !== b.k) r = p.k > b.k ? p.mult : -b.mult;
    else if (p.k > 2) r = 0; else r = p.pts === b.pts ? 0 : p.pts > b.pts ? p.mult : -b.mult;
    g.res[i] = r * g.bets[i]; g.shown[i] = true;
  },
  all(g) { seats(g.n).forEach(i => { if (i !== g.bank && g.res[i] === null) banluck.settle(g, i); }); banluck.end(g); },
  end(g) {
    g.shown = fill(g.n, true); const d = g.res.map(x => x || 0); d[g.bank] = -d.reduce((x, y) => x + y, 0);
    g.over = { title: d[g.bank] > 0 ? 'The banker comes out ahead' : d[g.bank] < 0 ? 'The players beat the banker' : 'All square', delta: d, tag: g.hands.map((h, i) => worth(h).name + (i === g.bank ? ', banker' : g.done[i] || g.res[i] !== 0 || worth(h).pts !== 15 || h.length !== 2 ? '' : ', ran')), win: seats(g.n).filter(i => d[i] > 0) };
    g.next = { bank: g.o.rotate ? (g.bank + 1) % g.n : g.bank };
  },
  bot(g, s) {
    if (g.phase === 'bet') return { t: 'bet', v: Math.min(banluck.top(g, s), pick([5, 10, 10, 15, 20, 25])) };
    const w = worth(g.hands[s]), k = g.hands[s].length;
    if (g.phase === 'play' && k === 2 && w.pts === 15) return { t: 'run' };
    if (w.pts < 16 || (k === 4 && w.pts <= 16 && chance(.5))) return { t: 'hit' };
    if (g.phase === 'play') return { t: w.pts === 16 && k === 2 && chance(.3) ? 'hit' : 'stand' };
    const left = seats(g.n).filter(i => i !== s && g.res[i] === null), big = left.filter(i => g.counts[i] >= 4);
    if (w.pts <= 17 && big.length && big.length < left.length) return { t: 'open', seat: big[0] };
    if (w.pts === 16 && chance(.4)) return { t: 'hit' };
    return { t: 'all' };
  }
};

const GAMES = {
  taiti: { ...climb(false), name: 'Taiti', min: 2, max: 4, best: 4, blurb: 'Big Two. First to clear the hand wins.' },
  asshole: { ...climb(true), name: 'Asshole Taiti', min: 3, max: 8, best: 5, blurb: 'Taiti with ranks. Last place hands over the good cards.' },
  floating: { ...bridge(false), name: 'Floating Bridge', min: 4, max: 4, best: 4, blurb: 'Singapore bridge. Bid, then call a secret partner.' },
  contract: { ...bridge(true), name: 'Contract Bridge', min: 4, max: 4, best: 4, blurb: 'Fixed partners, a dummy hand and full scoring.' },
  cheat: { ...cheat, name: 'Cheat', min: 3, max: 8, best: 4, blurb: 'Bluff. Lie about your cards and don\u2019t get caught.' },
  banluck: { ...banluck, name: 'Ban Luck', min: 2, max: 8, best: 5, blurb: 'New Year blackjack against a banker. Bet your chips.' }
};
/* what seat s may see; s = -1 gives the public part only */
function mask(g, s) {
  const v = { ...g }; delete v.sec; delete v.priv; delete v.next;
  v.counts = g.hands.map(h => h.length);
  v.hands = g.hands.map((h, i) => i === s || g.over || (g.shown && g.shown[i]) || (g.up && i === g.dummy) ? h : null);
  v.priv = g.priv && s >= 0 ? g.priv[s] || null : null;
  return v;
}
const E = { GAMES, mask, ord, val, combo, beats, plays, worth, points, hcp, contractScore, winner, bidName, cn, rk, su, tv, RN, RW, SN, STR, S2C, CHIPS, MAXBET, pay, rnd, pick, chance };
if (typeof module !== 'undefined') module.exports = E; else root.Engine = E;
})(typeof window !== 'undefined' ? window : globalThis);
