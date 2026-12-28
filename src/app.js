/* Void Deck: screens and live play.
   One player's page is the host. It holds the whole game (T), runs the rules and the computer players, and shares
   the public part through its room presence. Each friend's hand is encrypted to that friend's key, since presence
   is readable by everyone in the room. Friends send their moves the same way: presence.a = [number, action]. */
{
const { avatar, bust, defs, WHO, fix, clown, hat } = window.Art;
const { GAMES, mask, ord, val, combo, plays, worth, bidName, cn, rk, su, RN, RW, SN, STR, S2C, CHIPS, MAXBET, pay, pick } = window.Engine;
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, m => '&#' + m.charCodeAt(0) + ';');
const mem = {};                                               // stands in when the browser gives no storage
const store = {
  get(k, a) { try { return JSON.parse((a || localStorage).getItem('vd.' + k)); } catch { return mem[k] ?? null; } },
  set(k, v, a) { mem[k] = v; try { (a || localStorage).setItem('vd.' + k, JSON.stringify(v)); } catch {} },
  del(k, a) { delete mem[k]; try { (a || localStorage).removeItem('vd.' + k); } catch {} }
};
const tab = (() => { try { return sessionStorage; } catch { return null; } })();
const sget = k => tab && store.get(k, tab), sset = (k, v) => tab && store.set(k, v, tab), sdel = k => tab && store.del(k, tab);

const OPTS = {
  taiti: [['flushSuit', 'Compare flushes by suit first', false], ['comeback', 'Can play again after passing', false]],
  asshole: [['revolution', 'Revolution when the Asshole wins a hand', true], ['flushSuit', 'Compare flushes by suit first', false], ['comeback', 'Can play again after passing', false]],
  floating: [['wash', 'Wash the deal if any hand is under 4 points', true], ['broken', 'Trumps must be broken before leading them', true], ['ntLead', 'Declarer leads first in no-trump', false]],
  contract: [], cheat: [['near', 'Claim the same rank, one up or one down', true]], banluck: [['rotate', 'Banker changes every round', true]]
};
const TAITI = '<h3>Card order</h3><p>3 is lowest, then up to ace, and 2 is highest. Suits go diamonds, clubs, hearts, spades.</p><h3>What you can play</h3><ul><li>A single, pair or triple.</li><li>Five cards: straight, flush, full house, four of a kind with one extra card, or straight flush, in that order.</li><li>You must beat the table with the same number of cards.</li><li>A-2-3-4-5 is the top straight and 2-3-4-5-6 is next. J-Q-K-A-2 is not allowed.</li><li>If everyone else passes, the last player leads anything.</li></ul>';
const RULES = {
  taiti: TAITI + '<h3>Dealing</h3><p>With three players, the one spare card goes to the holder of the 3 of diamonds.</p><h3>Scoring</h3><p>The holder of the 3 of diamonds starts every round and must include it. With two players, half the cards stay out, so the lowest card dealt starts. The first to clear the hand wins a point for each card the others hold. Ten or more cards count double, and a hand that never played counts triple.</p>',
  asshole: TAITI + '<h3>Dealing</h3><p>If the cards do not divide evenly, the spare cards go one each to the holders of the 3 of diamonds, 3 of clubs, 3 of hearts and 3 of spades, in that order. Someone with two of those 3s can get two cards. This happens before the swap.</p><h3>Ranks</h3><ul><li>Nobody has a rank in the first round. Play goes on until one player is left. First out is King and last is Asshole.</li><li>With four or more players, second is Queen and second-last is Jack.</li><li>Next round, the Asshole gives the two best cards to the King, who gives back the two lowest. The Jack gives the best card to the Queen, who gives back the lowest. This happens by itself.</li><li>Whoever then holds the 3 of diamonds starts the round and must include it. When a player goes out, the table clears and the next player can play anything. The ranks score +2, +1, 0, −1 and −2.</li><li>The clown leaderboard counts how often each player finishes as the Asshole at this table. It stays at the top of the table, with one clown for each time.</li></ul><h3>Revolution</h3><p>From the second round, if the Asshole plays cards that everyone else passes on, or goes out, there is a revolution. For the rest of that round the card order turns upside down: 3 is highest and 2 is lowest. Suits stay the same, and 3-4-5-6-7 becomes the top straight. You can turn this off in the house rules.</p>',
  floating: '<h3>Bidding</h3><p>A bid of 1 means 7 tricks, and 7 means all 13. Suits rank clubs, diamonds, hearts, spades, no-trump. Three passes end the bidding.</p><h3>The secret partner</h3><p>The winning bidder calls any card. Whoever holds it is the partner, and nobody else knows until that card is played. You can call a card you hold and play alone.</p><h3>Play</h3><ul><li>The player after the declarer leads.</li><li>Follow suit if you can. The highest trump wins, or else the highest card of the suit led.</li><li>The round stops once the contract is made or broken.</li></ul><h3>Scoring</h3><p>A made contract gives the declarer and partner 1, 2, 4, 8, 16, 32 or 64 points for levels 1 to 7. If it breaks, each defender gets 1 point for one trick short, doubling for each further trick.</p>',
  contract: '<h3>Partners</h3><p>You partner the player opposite you.</p><h3>Bidding</h3><p>A bid of 1 means 7 tricks. You can double the other side’s bid, and they can redouble. Three passes end the auction. The first of the winning side to name that suit is the declarer.</p><h3>Play</h3><ul><li>The player after the declarer leads, then the dummy hand goes face up.</li><li>The declarer plays both hands.</li><li>Follow suit if you can.</li></ul><h3>Scoring</h3><p>Duplicate bridge scoring, with bonuses for game, slam and doubles. Vulnerability changes with each deal.</p>',
  cheat: '<h3>Play</h3><ul><li>Play 1 to 4 cards face down and say what rank they are. You can lie.</li><li>Your claim must be the same rank as the last one, one up or one down. After threes, you can say twos, threes or fours. Aces sit between kings and twos.</li><li>When someone picks up the pile, the next player starts with any rank.</li><li>If the house rule is switched off, claims count up instead: aces, twos, threes and so on.</li><li>Anyone can call cheat. If the claim was a lie, the liar takes the pile. If it was true, the caller takes it.</li><li>In an online game, you have 10 seconds to call.</li></ul><h3>Winning</h3><p>Clear your hand and survive the last call. Each win is 1 point.</p>',
  banluck: '<h3>Aim</h3><p>Beat the banker without going over 21. Everyone needs at least 16 to stand. </p><h3>Chips</h3><p>Everyone starts with ' + CHIPS + ' play chips. Before the cards are dealt, everyone but the banker bets from 1 to ' + MAXBET + ' chips, or up to what they have left. The banker pays the winners and collects from the losers. Nobody pays more than they have, so a win can be cut short. If you run out, you get another ' + CHIPS + ' for the next round.</p><h3>Aces</h3><p>With two cards an ace is 11, 10 or 1. With three it is 10 or 1. With four or five it is 1.</p><h3>Special hands</h3><ul><li>Ban Ban, two aces: 3 times the bet.</li><li>Ban Luck, an ace with a 10 or picture: 2 times.</li><li>Triple sevens: 7 times.</li><li>Five dragon, five cards without bursting: 2 times, or 3 times on exactly 21.</li></ul><h3>Good to know</h3><ul><li>With 15 from two cards you can run and lose nothing.</li><li>At 16 or more, the banker can open one hand at a time, then draw again.</li><li>If you and the banker both burst, nobody pays.</li></ul>'
};
const PHR = ['Wah lau!', 'Steady lah', 'Faster leh', 'Huat ah!', 'Paiseh', 'Shiok!', 'Confirm cheat', 'Walao eh', 'Relak lah', 'Good game', 'Aiyoh', 'Sian'];
const MOOD = ['shock', 'happy', 'think', 'happy', 'sad', 'happy', 'think', 'shock', 'calm', 'happy', 'shock', 'sad'];   // the face that goes with each phrase
const BOTS = [['Uncle Lim', 0], ['Auntie Rose', 1], ['Mak Siti', 2], ['Pak Hassan', 3], ['Wei Jie', 4], ['Haziq', 5], ['Mei Ling', 6], ['Kumar', 7], ['Mr Singh', 8], ['Priya', 9], ['Jun Kai', 10], ['Oyen', 11], ['Mynah', 12], ['Otter', 13], ['Kukubird', 14]];
const FAN = { taiti: [51, 48, 3], asshole: [38, 45, 4], floating: [49, 51, 50], contract: [47, 46, 44], cheat: [-1, 50, -1], banluck: [51, 35, 48] };

const WEB = !!window.VOID_WEB, invite = () => (location.hash.match(/^#join-([a-z0-9]{6})$/) || [])[1], linkFor = id => location.href.split('#')[0] + '#join-' + id;   // WEB: running outside claude.ai
let T = null, V = null;                                       // T: full table when this page runs it. V: what this player sees.
let room = null, user = null, net = 'wait', me = null, peers = [];
const S = { sel: new Set(), sort: 'rank', lv: 0, cs: 3, cr: 12, holder: 0, open: true, want: null, bub: {}, heard: {}, says: 0, sent: 0, bet: 10, sig: '', keys: {}, qi: {}, cl: null, doing: {}, hk: '', tray: false, snd: store.get('snd') !== false };
const rid = () => Array.from(crypto.getRandomValues(new Uint8Array(6)), b => (b % 36).toString(36)).join('');
const myAv = () => fix(store.get('av') ?? 0);
const myName = () => ($('nm').value.trim() || 'Player').slice(0, 14);

const parts = {};
let au; function sound(k) {                                   // short synthesised taps and chimes, no files
  if (!S.snd) return; try { au = au || new AudioContext(); if (au.state !== 'running') return;
    const t = au.currentTime, note = (f, at, len, type = 'sine', vol = .07) => { const o = au.createOscillator(), g = au.createGain(); o.type = type; o.frequency.setValueAtTime(f, t + at); if (type === 'triangle') o.frequency.exponentialRampToValueAtTime(f / 3, t + at + len); g.gain.setValueAtTime(vol, t + at); g.gain.exponentialRampToValueAtTime(.0001, t + at + len); o.connect(g).connect(au.destination); o.start(t + at); o.stop(t + at + len); };
    if (k === 'card') note(320, 0, .07, 'triangle', .16); if (k === 'turn') { note(660, 0, .18); note(880, .1, .25); } if (k === 'win') [523, 659, 784, 1047].forEach((f, i) => note(f, i * .11, .35)); if (k === 'end') { note(440, 0, .25); note(330, .16, .4); }
  } catch {}
}
addEventListener('pointerdown', () => { try { au = au || new AudioContext(); if (au.state === 'suspended') au.resume(); } catch {} });

/* ---------- small pieces of markup ---------- */
const card = (c, cls = '') => c < 0 || !RN[rk(c)] ? `<span class="c bk ${cls}"></span>` : `<span class="c ${su(c) === 0 || su(c) === 2 ? 'r' : ''} ${cls}" role="img" aria-label="${cn(c)}"><s>${RN[rk(c)]}<span>${SN[su(c)]}</span></s>${rk(c) > 8 && rk(c) < 12 && !cls.includes('sm') ? `<svg><use href="#court${RN[rk(c)]}"/></svg>` : `<u>${SN[su(c)]}</u>`}</span>`;
const nameOf = i => esc(V.seats[i] ? V.seats[i].name : '?');
const line = t => esc(t).replace(/\{(\d+)\}/g, (m, i) => nameOf(+i));
const chip = s => chipGame(V.game) ? `<span class="chp" aria-label="${esc(s.chips)} chips">${esc(s.chips)}</span>` : '';
const btn = (id, label, cls = '', dis = false) => `<button id="${id}" data-do="${id}" class="btn ${cls}" ${dis ? 'disabled' : ''}>${label}</button>`;
let toastT; function toast(t) { const e = $('toast'); e.textContent = t; e.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => e.hidden = true, 2600); }
function dialog(html) { const d = $('dlg'); d.innerHTML = `<button class="close" data-do="close">Close</button>` + html; if (!d.open) d.showModal(); }

/* ---------- running a table ---------- */
const G = () => GAMES[T.game], chipGame = g => g === 'banluck';   // only Ban Luck plays for chips, the others keep a score
const optsFor = (g, old = {}) => Object.fromEntries(OPTS[g].map(([k, , d]) => [k, old[k] ?? d]));
const mkSeat = (name, x = {}) => ({ name, id: null, bot: false, on: true, score: 0, clown: 0, chips: CHIPS, buys: 0, n: 0, av: 0, ...x });
const freeAv = () => { const u = T.seats.map(s => s.av), f = WHO.map((_, i) => i).filter(i => !u.includes(i)); return pick(f); };
function botSeat() { const u = T.seats.map(s => s.av), n = T.seats.map(s => s.name), b = pick(BOTS.filter(b => !u.includes(b[1]) && !n.includes(b[0]))); return mkSeat(b[0], { bot: true, av: b[1] }); }
const chipped = t => { t.seats.forEach(s => { s.chips = s.chips ?? CHIPS; s.buys = s.buys || 0; }); return t; };   // tables saved before chips existed
function newTable(game, mode) {
  T = { id: rid(), game, mode, opts: optsFor(game), seats: [mkSeat(myName(), { id: mode === 'online' ? me.kid : null, av: myAv() })], phase: 'lobby', g: null, prev: null, prevKey: '', kick: [], round: 0, err: {} };
  S.holder = 0; S.open = true;
  if (mode === 'bots') while (T.seats.length < G().best) T.seats.push(botSeat());
  if (mode === 'pass') while (T.seats.length < Math.max(2, G().min)) T.seats.push(mkSeat('Player ' + (T.seats.length + 1), { av: freeAv() }));
  changed();
}
function deal() {
  const n = T.seats.length, key = T.game + '|' + T.seats.map(s => s.name).join('|');
  if (T.prevKey !== key) T.prev = null; T.prevKey = key;
  if (chipGame(T.game)) T.seats.forEach(s => { if (s.chips < 1) { s.chips += CHIPS; s.buys++; } });   // out of chips: a fresh stack
  T.g = G().start(n, T.opts, T.prev, T.seats.map(s => s.chips)); T.phase = 'play'; T.round++; T.err = {}; S.sel.clear(); S.qi = {}; S.open = true; changed();
}
function apply(s, a) {                                        // returns an error text or null
  if (!T || !T.g || !a || typeof a !== 'object') return 'No game is running.';
  let e; try { e = G().check(T.g, s, a); } catch { e = 'That move did not work.'; }
  if (e) return e;
  G().act(T.g, s, a);
  if (T.g.over) { if (chipGame(T.game)) { T.g.over.delta = pay(T.g, T.seats.map(s => s.chips)); T.g.over.delta.forEach((d, i) => T.seats[i].chips += d); } else T.g.over.delta.forEach((d, i) => T.seats[i].score += d); if (T.game === 'asshole') { const s = T.seats[T.g.out[T.g.n - 1]]; s.clown = (s.clown || 0) + 1; } T.prev = T.g.next || null; }
  return null;
}
function changed() { save(); view(); render(); publish(); schedule(); }
function save() { if (T) { const d = { T, holder: S.holder, at: Date.now() }; store.set('host', d); sset('host', d); } }
let botT, callT, callFor = null;
function schedule() {
  clearTimeout(botT); if (!T || !T.g || T.g.over) { clearTimeout(callT); callFor = null; return; }
  const g = T.g, p = G().pending(g), b = p.filter(s => T.seats[s].bot);
  if (g.phase === 'call' && T.game === 'cheat' && T.mode === 'online') {
    if (callFor !== g.claim) { callFor = g.claim; clearTimeout(callT); callT = setTimeout(() => { if (T && T.g === g && g.claim === callFor && g.phase === 'call') { G().pending(g).forEach(s => { if (g.phase === 'call') apply(s, { t: 'ok' }); }); changed(); } }, 10000); }
  } else { clearTimeout(callT); callFor = null; }
  if (!b.length) return;
  const human = T.seats.some((s, i) => !s.bot && !(g.out || []).includes(i));
  const ms = g.phase === 'call' && T.game === 'cheat' ? (g.ok.some(Boolean) ? 450 : 1300) : g.lastTrick && !g.trick.length ? 1700 : g.reveal ? 2600 : human ? 950 : 350;
  botT = setTimeout(() => {
    if (!T || T.g !== g) return; const s = pick(b); let a; try { a = G().bot(mask(g, s), s); } catch (e) { console.error(e); }
    if (apply(s, a)) return; if (Math.random() < .03) bubble(s, pick([0, 1, 2, 3, 4, 5, 7, 8, 10, 11])); changed();
  }, ms);
}
function view() {
  if (!T) return;
  if (T.mode === 'pass' && T.g && !T.g.over) {
    const p = G().pending(T.g).filter(s => !T.seats[s].bot);
    const all = T.game === 'cheat' && T.g.phase === 'call';
    if (p.length && !p.includes(S.holder) && !all) { S.holder = p[0]; S.open = T.seats.filter(s => !s.bot).length < 2; S.sel.clear(); }
  }
  const my = T.mode === 'pass' ? S.holder : 0;
  V = { id: T.id, game: T.game, mode: T.mode, opts: T.opts, phase: T.phase, round: T.round, seats: T.seats, host: true, me: my, v: T.g ? mask(T.g, my) : null };
}

/* ---------- live connection ---------- */
const b64 = u => btoa(String.fromCharCode(...new Uint8Array(u))), unb = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
const EC = { name: 'ECDH', namedCurve: 'P-256' };
async function identity(fresh) {
  let j = fresh ? null : sget('key'), local = false; if (!j && !fresh) { j = store.get('key'); local = !!j; }
  let priv, k;
  try { if (j) { priv = await crypto.subtle.importKey('jwk', j.jwk, EC, true, ['deriveKey']); k = j.k; } } catch { j = null; }
  if (!j) { const p = await crypto.subtle.generateKey(EC, true, ['deriveKey']); priv = p.privateKey; k = b64(await crypto.subtle.exportKey('raw', p.publicKey)); j = { k, jwk: await crypto.subtle.exportKey('jwk', priv) }; }
  sset('key', j); store.set('key', j); S.keys = {}; me = { k, priv, kid: k.slice(4, 16), local };
}
const keyFor = k => S.keys[k] = S.keys[k] || crypto.subtle.importKey('raw', unb(k), EC, false, []).then(p => crypto.subtle.deriveKey({ name: 'ECDH', public: p }, me.priv, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']));
async function seal(k, o) { const iv = crypto.getRandomValues(new Uint8Array(12)), ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await keyFor(k), new TextEncoder().encode(JSON.stringify(o))); return b64(iv) + b64(ct); }
async function unseal(k, s) { return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb(s.slice(0, 16)) }, await keyFor(k), unb(s.slice(16))))); }
const pubKeys = {};
async function pack() {
  const t = { id: T.id, game: T.game, o: T.opts, ph: T.phase, r: T.round, x: T.kick.slice(-6), s: T.seats.map(s => [s.name, s.id, s.bot ? 1 : 0, s.on ? 1 : 0, s.score, s.n, s.av, s.clown || 0, s.buys, s.chips]), e: T.err, g: null, h: {} };
  if (T.g) {
    t.g = mask(T.g, -1); const g = T.g;
    await Promise.all(T.seats.map(async (s, i) => { if (i && s.id && !s.bot && pubKeys[s.id]) { const m = mask(g, i); try { t.h[i] = await seal(pubKeys[s.id], { h: m.hands[i], p: m.priv }); } catch {} } }));
    if (JSON.stringify(t).length > 3700) t.g = { ...t.g, log: t.g.log.slice(-1), lastTrick: null };
  }
  return t;
}
let busy = false, again = false;
async function publish() {
  if (!room || !T || T.mode !== 'online') return;
  if (busy) { again = true; return; } busy = true;
  try { do { again = false; const t = await pack(); if (T && t.id === T.id) await room.presence({ n: T.seats[0].name, k: me.k, w: null, a: null, t }); } while (again && T); } catch (e) { console.error(e); }
  busy = false;
}
async function connect() {
  try { user = await claude.use('user'); const m = user && await user.me(); if (m && m.name && !$('nm').value) { $('nm').value = m.name.split(' ')[0].slice(0, 14); } } catch {}
  try { room = await claude.use('room'); } catch {}
  if (!room || !(self.crypto && crypto.subtle)) { room = null; net = 'off'; return render(); }
  await identity(); net = 'on';
  const dead = () => { net = 'off'; room = null; render(); };
  room.onPeers(ch => { peers = ch.peers; try { onPeers(); } catch (e) { console.error(e); } }, dead);
  let ct; room.onConnection(c => { clearTimeout(ct); ct = setTimeout(() => { if (net !== 'off') { net = c ? 'on' : 'lost'; render(); } }, c ? 0 : 2500); }, dead);
  if (T && T.mode === 'online') { T.seats[0].id = me.kid; publish(); }
  else if (S.want) join(S.want);
  render();
}
const live = () => peers.filter(p => p.kind !== 'agent' && p.presence);
function onPeers() {
  for (const p of live()) {                                   // reactions
    const q = p.presence.say; if (!Array.isArray(q)) continue;
    if (S.heard[p.peer] === undefined && Date.now() - q[0] > 6000 || S.heard[p.peer] === q[0]) { S.heard[p.peer] = q[0]; continue; }
    S.heard[p.peer] = q[0]; const kid = String(p.presence.k || '').slice(4, 16), i = V ? V.seats.findIndex(s => s.id && s.id === kid) : -1;
    if (i >= 0 && PHR[q[1]]) bubble(i, q[1]);
  }
  if (T && T.mode === 'online') hostSync(); else if (S.want) guestSync();
  if (!V && !S.want) homeTables();
}
function hostSync() {
  let ch = false; const here = new Set(), max = G().max;
  for (const p of live()) {
    const q = p.presence, k = q.k; if (p.sameTab || typeof k !== 'string' || k.length !== 88) continue;
    const kid = k.slice(4, 16); if (kid === me.kid) continue;
    let i = T.seats.findIndex(s => s.id === kid);
    if (q.w !== T.id) { if (i > 0) { ch = true; if (T.phase === 'lobby') T.seats.splice(i, 1); else Object.assign(T.seats[i], { id: null, bot: true, on: true }); } continue; }
    if (T.kick.includes(kid)) continue;
    const name = String(q.n || 'Friend').slice(0, 14), av = fix(q.v);
    if (i < 0) {
      const fresh = { name, av, id: kid, bot: false, on: true, n: 0 };
      if (T.phase === 'lobby' && T.seats.length < max) { T.seats.push(mkSeat(name, fresh)); i = T.seats.length - 1; }
      else { i = T.seats.findIndex((s, j) => j && s.bot && !s.id); if (i < 0) continue; Object.assign(T.seats[i], fresh); if (T.phase === 'lobby') Object.assign(T.seats[i], { score: 0, clown: 0, chips: CHIPS, buys: 0 }); }
      ch = true;
    }
    pubKeys[kid] = k; here.add(kid); const s = T.seats[i];
    if (s.name !== name || s.av !== av) { s.name = name; s.av = av; ch = true; }
    if (!s.on || s.bot) { s.on = true; s.bot = false; ch = true; }
    const a = q.a; if (Array.isArray(a) && Number.isFinite(a[0]) && a[0] > s.n && typeof a[1] === 'string' && a[1].length < 2000 && S.doing[kid] !== a[0]) {
      S.doing[kid] = a[0]; const g = T.g;
      unseal(k, a[1]).catch(() => null).then(x => {
        const j = T ? T.seats.indexOf(s) : -1; if (j < 0 || s.id !== kid || a[0] <= s.n) return;
        s.n = a[0]; const e = T.g === g ? apply(j, x) : 'That round has ended.'; if (e) T.err[j] = [a[0], e]; else delete T.err[j]; changed();
      });
    }
  }
  T.seats.forEach((s, i) => { if (i && s.id && !here.has(s.id) && s.on) { s.on = false; ch = true; } });
  if (ch) changed();
}
let gseq = 0;
async function guestSync() {
  const p = live().find(p => !p.sameTab && p.presence.t && p.presence.t.id === S.want);
  if (!p) {
    if (V && live().some(q => q.peer === S.hostPeer && q.presence.k && !q.presence.t)) { leave(); return toast('The host closed the table.'); }
    if (V) { V.gone = true; render(); } return;
  }
  if (S.loc && live().some(q => !q.sameTab && q.presence.k === me.k)) { S.loc = false; await identity(true); return join(S.want); }   // two tabs of one browser: this one needs a key of its own
  S.hostPeer = p.peer; S.hk = p.presence.k; const t = p.presence.t; if (S.last === t) { if (V && V.gone) { V.gone = false; render(); } return; } S.last = t;
  if (!Object.hasOwn(GAMES, t.game) || !Array.isArray(t.s)) return;
  const i = t.s.findIndex(s => s[1] === me.kid), q = ++gseq;
  if (i < 0 && Array.isArray(t.x) && t.x.includes(me.kid)) { leave(); return toast('The host took you off that table.'); }
  let priv = null; if (i >= 0 && t.h && t.h[i]) try { priv = await unseal(p.presence.k, t.h[i]); } catch (e) { console.error(e); }
  if (q !== gseq || S.want !== t.id) return;
  const seats = t.s.slice(0, 8).map(s => ({ name: String(s[0]).slice(0, 14), id: s[1], bot: !!s[2], on: !!s[3], score: +s[4] || 0, n: +s[5] || 0, av: fix(s[6]), clown: Math.max(0, Math.floor(+s[7]) || 0), buys: +s[8] || 0, chips: +s[9] || 0 }));
  let v = null; if (t.g) { v = { ...t.g, hands: (t.g.hands || []).slice() }; if (priv && !t.g.over) { v.hands[i] = priv.h; v.priv = priv.p; } }
  V = { id: t.id, game: t.game, mode: 'online', opts: t.o || {}, phase: t.ph, round: t.r, seats, host: false, hostName: String(p.presence.n || 'the host').slice(0, 14), me: i, v };
  if (i >= 0 && t.e && t.e[i] && t.e[i][0] === S.sent) toast(String(t.e[i][1]).slice(0, 120));
  render();
}
async function join(id) {
  if (me.local && live().some(p => !p.sameTab && p.presence.k === me.k)) await identity(true);
  S.loc = me.local; me.local = false; S.want = id; S.last = null; V = null; sset('want', id); S.says = 0;
  await room.presence({ n: myName(), v: myAv(), k: me.k, w: id, a: null, t: null }); render(); guestSync();
}
function leave() {
  if (room) room.presence({ w: null, a: null, t: null }).catch(() => {});
  clearTimeout(botT); clearTimeout(callT); if (T) { store.del('host'); sdel('host'); }
  if (WEB && location.hash) history.replaceState(null, '', location.pathname + location.search);
  T = V = S.want = S.last = null; S.sel.clear(); sdel('want'); if ($('dlg').open) $('dlg').close(); render();
}
function send(a) {                                            // this player's move
  const err = GAMES[V.game].check(V.v, V.me, a); if (err) return toast(err);
  S.sel.clear(); S.lv = 0; S.qi = {}; S.cl = null;
  if (V.host) { const e = apply(V.me, a); if (e) toast(e); return changed(); }
  S.sent = Math.max(Date.now(), S.sent + 1, V.seats[V.me].n + 1); { const n = S.sent; seal(S.hk, a).then(x => S.sent === n && room.presence({ a: [n, x] })).catch(() => toast('Not sent. Try again.')); } render();
}
const waiting = () => V && !V.host && V.me >= 0 && S.sent > V.seats[V.me].n;
function bubble(i, t) { S.bub[i] = t; clearTimeout(S.bub['t' + i]); S.bub['t' + i] = setTimeout(() => { delete S.bub[i]; render(); }, 3200); render(); }

/* ---------- screens ---------- */
function render() {
  const f = document.activeElement && document.activeElement.id, table = V && V.phase === 'play' && V.v && V.me >= 0;
  $('home').hidden = !!(V || S.want); $('lobby').hidden = !(V || S.want) || !!table; $('table').hidden = !table;
  if (table) $('lobby').innerHTML = ''; else { $('table').innerHTML = ''; $('table').dataset.n = ''; }
  try { if (table) drawTable(); else if (V || S.want) drawLobby(); else homeTables(); } catch (e) { console.error(e); }
  if (f && f !== 'nm' && $(f) && document.activeElement !== $(f)) $(f).focus({ preventScroll: true });
  window.claude?.hot?.snapshot?.(() => ({ T, holder: S.holder, want: S.want }));
}
function homeTables() {
  const saved = store.get('host'), L = live().filter(p => !p.sameTab && p.presence.t && typeof p.presence.t.id === 'string' && Object.hasOwn(GAMES, p.presence.t.game) && Array.isArray(p.presence.t.s));
  let h = L.map((p, i) => { const t = p.presence.t, n = t.s.length, max = GAMES[t.game].max; return `<div class="note"><i class="a">${avatar(fix(t.s[0] && t.s[0][6]), 'happy')}</i><span><b>${GAMES[t.game].name}</b><small>${esc(String(p.presence.n).slice(0, 14))}’s table, ${n} seated, ${t.ph === 'lobby' ? 'waiting to start' : 'game on'}</small></span><button class="btn" id="join${i}" data-do="join" data-id="${esc(t.id)}">${t.ph === 'lobby' && n < max ? 'Join' : 'Take a seat'}</button></div>`; }).join('');
  if (saved && saved.T && Date.now() - saved.at < 432e5 && !L.some(p => p.presence.t.id === saved.T.id)) h += `<div class="note"><span><b>${esc(GAMES[saved.T.game]?.name)}</b><small>Your last table is still here</small></span>${btn('resume', 'Resume', 'alt')}</div>`;
  if (WEB && net !== 'off') h = (invite() ? `<div class="note"><span><b>You’re invited</b><small>Table ${esc(invite())}</small></span><button class="btn" id="joininv" data-do="join" data-id="${esc(invite())}">Join</button></div>` : `<div class="note"><span><label for="code"><b>Got a table code?</b></label><input id="code" class="code" maxlength="6" autocomplete="off" autocapitalize="none" spellcheck="false" placeholder="6 characters"></span>${btn('joincode', 'Join')}</div>`) + h;
  const say = WEB ? (net === 'off' ? 'Online play couldn’t load. Check your connection and reload. You can still play the computer or pass one phone around.' : '') : net === 'off' ? 'Online tables aren’t available in this view. You can still play the computer or pass one phone around.' : net === 'wait' ? 'Looking for tables…' : net === 'lost' ? 'Connection lost. Trying again…' : !L.length ? 'No table open yet. Start an online table and it gets pinned here for your friends.' : '';
  if (say) h += `<p class="note"><span>${say}</span></p>`;
  if (parts.home !== h) $('tables').innerHTML = parts.home = h;
}
const faces = (cur, act, cls = '') => WHO.map((w, i) => `<button data-do="${act}" data-i="${i}" id="${act}${i}" aria-pressed="${i === cur}" aria-label="${w.n}" title="${w.n}">${avatar(i, i === cur ? 'happy' : 'calm')}</button>`).join('');
function profile() { $('myav').innerHTML = avatar(myAv(), 'happy'); $('avs').innerHTML = faces(myAv(), 'av'); crowd(); }
function crowd() {                                            // the people round the table in the big picture, with the player among them
  const m = myAv(), o = [0, 2, 9, 4, 1].filter(i => i !== m).slice(0, 3), W = [[o[0], 352, 336, 1.56, 'think'], [m, 468, 304, 1.4, 'happy'], [o[1], 594, 304, 1.4, 'calm'], [o[2], 694, 336, 1.56, 'happy']];
  $('folk').innerHTML = W.map(w => bust(...w)).join(''); $('puss').innerHTML = `<g transform="translate(-86 -62)"><svg width="86" height="86" viewBox="8 12 84 66">${WHO[11].f('calm')}</svg></g>`;
}
const ICON = { back: '<path d="M15 5l-7 7 7 7"/>', cup: '<path d="M7 4h10v6a5 5 0 0 1-10 0zM7 6H4c0 3 1 5 3.500 5M17 6h3c0 3-1 5-3.500 5M12 15v4M8 20h8"/>', help: '<path d="M8.500 9a3.500 3.500 0 1 1 5 3.200c-1 .5-1.500 1.100-1.500 2.300M12 18.500v.1"/>', on: '<path d="M4 10v4h3l5 4V6L7 10zM16 9q2 3 0 6M18.500 6.500q4 5.500 0 11"/>', off: '<path d="M4 10v4h3l5 4V6L7 10zM16 10l4 4M20 10l-4 4"/>' };
const ico = (act, id, k, label) => `<button data-do="${act}" id="${id}" aria-label="${label}" title="${label}"><svg viewBox="0 0 24 24" aria-hidden="true">${ICON[k]}</svg></button>`;
const EMPTY = '<svg class="em" viewBox="-4 -4 108 112" aria-hidden="true"><circle cx="50" cy="59" r="48" fill="#0002"/><circle cx="50" cy="54" r="47" fill="#f0624d"/><circle cx="50" cy="54" r="44" fill="none" stroke="#2f8f8b" stroke-width="8" stroke-dasharray="8 1.6"/><path d="M26 46l40-9 12 22-40 10z" fill="#ffcf4a"/><path d="M40 46l19-4 6 12-19 4z" fill="#fff"/><path d="M38 69l40-10v6L38 75zM26 46l12 23v6L26 52z" fill="#dfa21f"/></svg>';
function drawLobby() {
  const L = $('lobby');
  if (!V || V.me < 0) { L.innerHTML = `<div class="bar">${ico('leave', 'lv', 'back', 'Leave')}<b></b></div><div class="lob"><h2>Finding you a seat</h2><p>${WEB ? 'This can take up to 20 seconds. If nothing happens, check that the host’s page is open and the table isn’t full, or try another Wi-Fi or mobile network.' : 'If this takes more than a few seconds, the table is full or the host has closed it.'}</p></div>`; return; }
  const g = GAMES[V.game], n = V.seats.length, online = V.mode === 'online', h = V.host, can = i => i === V.me && V.mode !== 'pass' || h;
  const seat = (s, i) => `<button class="sit ${s.on ? '' : 'off'}" data-do="seat" data-i="${i}" id="sit${i}" ${can(i) ? '' : 'disabled'}>${avatar(s.av, S.bub[i] !== undefined ? MOOD[S.bub[i]] : s.on ? 'calm' : 'sad')}<span>${esc(s.name)}</span><small>${s.bot ? 'Computer' : !s.on ? 'Not connected' : i === V.me && V.mode !== 'pass' ? 'You' : i === 0 && online ? 'Host' : ''}${s.score && !chipGame(V.game) ? ' ' + s.score + ' pts' : ''}</small>${chip(s)}</button>`;
  L.innerHTML = `<div class="bar">${ico('leave', 'lv', 'back', h && online ? 'Close table' : 'Leave')}<b>${h ? 'Your table' : esc(V.hostName) + '’s table'}</b>${online ? '<claude-share></claude-share>' : ''}${ico('rules', 'ru', 'help', 'Rules')}</div>${V.gone ? `<p class="warn">${esc(V.hostName)} is not connected. The table opens again when they return.</p>` : ''}
<div class="lob">${h ? `<label><h3>Game</h3><select id="gm">${Object.entries(GAMES).map(([k, x]) => `<option value="${k}" ${k === V.game ? 'selected' : ''}>${x.name}, ${x.min === x.max ? x.min : x.min + ' to ' + x.max} players</option>`).join('')}</select></label>` : `<div><h2>${g.name}</h2><p>${g.blurb}</p></div>`}
<section><h3>Who’s sitting, ${n} of ${g.max}</h3><div class="slab"><div>${V.seats.map(seat).join('')}${n < g.max ? h ? `<button class="sit" id="addbot" data-do="addbot">${EMPTY}<span>Add computer</span></button>${V.mode === 'pass' ? `<button class="sit" id="addp" data-do="addp">${EMPTY}<span>Add player</span></button>` : ''}` : '' : ''}${online && n < g.max ? `<div class="sit">${EMPTY}<span>Choped</span><small>for a friend</small></div>` : ''}</div></div></section>
<p>${h ? V.mode === 'pass' ? 'Tap a seat to change the name or character, or to remove it.' : 'Tap a seat to change or remove it.' : 'Tap your seat to change your name or character.'}</p>
${online && h && WEB ? `<div class="panel"><h3>Get your friends in</h3><p>Send them this link, or the table code <b>${esc(V.id)}</b>.</p><p class="link">${esc(linkFor(V.id))}</p><div class="acts">${navigator.share ? btn('sharelink', 'Share link') : ''}${btn('copy', 'Copy link', navigator.share ? 'dim' : '')}</div><p>Keep this page open, because your device deals for everyone.</p></div>` : online && h ? '<div class="panel"><h3>Get your friends in</h3><p>Invite each friend by email from Share. They open this same page and tap Join. Keep this page open, because your device deals for everyone.</p></div>' : ''}
${OPTS[V.game].length ? `<section><h3>House rules</h3><div class="panel">${OPTS[V.game].map(([k, t]) => `<label class="opt"><input type="checkbox" role="switch" id="o_${k}" data-opt="${k}" ${V.opts[k] ? 'checked' : ''} ${h ? '' : 'disabled'}>${t}</label>`).join('')}</div></section>` : ''}
${h ? btn('deal', n < g.min ? `Needs ${g.min - n} more player${g.min - n > 1 ? 's' : ''}` : n > g.max ? `${g.name} seats ${g.max} at most` : 'Deal the cards', '', n < g.min || n > g.max) : `<p>Waiting for ${esc(V.hostName)} to deal.</p>`}</div>`;
}
function seatDialog(i) {
  const s = V.seats[i], edit = i === V.me && V.mode !== 'pass' || V.mode === 'pass' && !s.bot; S.edit = i;
  dialog(edit ? `<h2>${V.mode === 'pass' ? 'Player ' + (i + 1) : 'You'}</h2><div class="panel" style="padding:0;box-shadow:none"><label for="en"><b>Name</b><input type="text" id="en" maxlength="14" autocomplete="off" value="${esc(s.name)}"></label></div><div class="pickav grid">${faces(s.av, 'eav')}</div><div class="acts">${btn('close', 'Done')}${V.host && i ? btn('kick', 'Remove', 'hot') : ''}</div>` : `<h2>${esc(s.name)}</h2><div style="width:120px;margin:6px auto 14px">${avatar(s.av)}</div><div class="acts">${btn('kick', 'Remove from table', 'hot')}</div>`);
}
function setMe(name, av) {                                    // a change to a seat on this device
  const i = S.edit;
  if (V.host) { if (name !== null) T.seats[i].name = name || 'Player ' + (i + 1); if (av !== null) T.seats[i].av = av; }
  if (i === V.me && V.mode !== 'pass') { if (name) { store.set('name', name); $('nm').value = name; } if (av !== null) store.set('av', av); profile(); if (!V.host) V.seats[i] = { ...V.seats[i], name: name || V.seats[i].name, av: av ?? V.seats[i].av }; if (!V.host && room) room.presence({ n: myName(), v: myAv() }).catch(() => {}); }
  if (V.host) changed();
}
const COLS = ['#f0624d', '#ffcf4a', '#2f8f8b', '#e0527a', '#3a7ca5', '#fff'];
const POS = (i, rx, ry) => { const n = V.seats.length, a = (90 + 360 * ((i - V.me + n) % n) / n) * Math.PI / 180; return [50 + rx * Math.cos(a), 50 + ry * Math.sin(a)]; };
const order = (h, sort) => h.slice().sort(V.game === 'cheat' ? (a, b) => (rk(a) + 1) % 13 - (rk(b) + 1) % 13 || a - b : V.game === 'floating' || V.game === 'contract' ? (a, b) => su(b) - su(a) || rk(b) - rk(a) : V.game === 'banluck' ? () => 0 : sort === 'suit' ? (a, b) => su(a) - su(b) || val(a, V.v.rev) - val(b, V.v.rev) : (a, b) => val(a, V.v.rev) - val(b, V.v.rev));
function handRow(h, tag, bad) {
  const got = V.v.priv && V.v.priv.got || [], b = c => `<button id="${tag}${c}" data-do="card" data-c="${c}" aria-pressed="${S.sel.has(c)}" aria-label="${cn(c)}" class="${S.sel.has(c) ? 'on' : ''} ${bad && bad(c) ? 'no' : ''} ${got.includes(c) && V.v.phase !== 'bet' ? 'new' : ''}">${card(c)}</button>`;
  const rows = tag === 'h' && h.length > 13 ? Array.from({ length: Math.ceil(h.length / 13) }, (_, i, k = Math.ceil(h.length / Math.ceil(h.length / 13))) => h.slice(i * k, i * k + k)) : [h];
  return rows.map(r => `<div class="hand${tag === 'h' ? ' DEAL' : ''}">${r.map(b).join('')}</div>`).join('');
}
function badge(i) {                                           // small label under each seat
  const v = V.v, g = V.game, o = v.out || [];
  if (g === 'taiti' || g === 'asshole') return v.over ? '' : o.includes(i) ? 'Out, no. ' + (o.indexOf(i) + 1) : v.passed[i] ? 'Pass' : v.titles && v.titles[i] !== 'Neutral' ? v.titles[i] : '';
  if (g === 'floating' || g === 'contract') { if (v.phase === 'bid') { const b = v.bids.filter(x => x[0] === i).pop(); return b ? bidName(b[1]) : i === v.dealer ? 'Dealer' : ''; } const r = i === v.decl ? 'Declarer' : i === v.partner ? (g === 'contract' ? 'Dummy' : 'Partner') : ''; return v.phase === 'call' ? r : r ? r + ', ' + v.won[i] : v.won[i] + (v.won[i] === 1 ? ' trick' : ' tricks'); }
  if (g === 'cheat') return v.phase === 'call' && v.ok[i] ? 'Lets it go' : '';
  return v.res[i] !== null && i !== v.bank ? (v.res[i] > 0 ? '+' : '') + v.res[i] : i === v.bank ? 'Banker' : v.bets[i] ? 'Bet ' + v.bets[i] : '';
}
function status(turn) {
  const v = V.v, g = V.game, mine = turn.includes(V.me), who = turn.length === 1 ? nameOf(turn[0]) + '’s turn' : '';
  if (v.over) return 'Round over';
  if (g === 'floating' || g === 'contract') {
    if (v.phase === 'bid') return (mine ? 'Your bid' : who) + (v.high ? `, highest is ${bidName(v.high.b)}${v.dbl > 1 ? ' ' + (v.dbl === 2 ? 'doubled' : 'redoubled') : ''} by ${nameOf(v.high.seat)}` : '') + (g === 'contract' ? `. ${['Nobody', V.me % 2 ? 'They are' : 'You are', V.me % 2 ? 'You are' : 'They are', 'Both sides are'][v.vul]} vulnerable` : '');
    if (v.phase === 'call') return mine ? 'Call your partner’s card' : `${nameOf(v.decl)} is calling a partner`;
    const side = [0, 1, 2, 3].filter(i => i === v.decl || i === v.partner).reduce((t, i) => t + v.won[i], 0);
    return `${bidName(v.high.b)}${v.dbl > 1 ? (v.dbl === 2 ? ' doubled' : ' redoubled') : ''} by ${nameOf(v.decl)}, ${side} of ${v.target} tricks` + (g === 'floating' ? v.partner < 0 ? `. Partner has ${cn(v.call)}${v.hands[V.me] && v.hands[V.me].includes(v.call) ? (V.me === v.decl ? ' (you, playing alone)' : ' (that’s you)') : ''}` : v.partner === v.decl ? ', playing alone' : ' with ' + nameOf(v.partner) : '');
  }
  if (g === 'cheat') return v.phase === 'call' ? 'Anyone calling cheat?' : v.o && v.o.near ? (mine ? 'Your turn, claim ' + (v.rank === null ? 'any rank' : GAMES.cheat.allowed(v).map(r => RW[r]).join(', ').replace(/, ([^,]*)$/, ' or $1')) : who) : mine ? `Your turn to play ${RW[v.rank]}` : `${nameOf(v.turn)} must play ${RW[v.rank]}`;
  if (g === 'banluck' && v.phase === 'bet') return mine ? 'Place your bet' : 'Waiting for bets';
  return (mine ? 'Your turn' + (v.need >= 0 && v.need !== null ? `, include the ${cn(v.need)}` : '') : who) + (v.rev ? '. Revolution, 3 is high' : '');
}
const from = i => { const [x, y] = POS(i, 1, 1); return `style="--fx:${Math.round((x - 50) * 130)}px;--fy:${Math.round((y - 50) * 150)}px"`; };
function centre(turn) {
  const v = V.v, g = V.game, last = (v.log || [])[v.log.length - 1];
  if (g === 'taiti' || g === 'asshole') {
    const x = v.cur || v.last; let h = '';
    if (x) h = `<div class="pile ${v.cur ? '' : 'old'} ${x.cards.length > 3 ? 'wide' : ''}">${(v.pile || []).map(p => `<div class="set under" role="group" aria-label="Earlier, by ${nameOf(p.seat)}">${p.cards.map(c => card(c)).join('')}</div>`).join('')}<div class="set ${v.cur ? 'POP' : ''}" ${from(x.seat)}>${x.cards.map(c => card(c)).join('')}</div></div>${v.cur ? `<span>${esc(x.name)} by ${nameOf(x.seat)}</span>` : ''}`;
    const p = v.priv, L = c => c.map(cn).join(' ');           // what this player swapped, until their first move
    return h + `<span>${!v.over && p && p.lost ? `You gave ${L(p.lost)} and got ${L(p.got)}` : line(last)}</span>`;
  }
  if (g === 'floating' || g === 'contract') return v.phase === 'play' ? '' : (v.high ? `<h2>${bidName(v.high.b)}</h2>` : '') + `<span>${line(last)}</span>`;
  if (g === 'cheat') {
    const r = v.reveal; if (r) return `<div class="set POP">${r.cards.map(c => card(c)).join('')}</div><span>${line(last)}</span>`;
    return (v.pile ? `<div class="set ${v.phase === 'call' ? 'POP' : ''}" ${v.claim ? from(v.claim.seat) : ''}>${'<span class="c bk"></span>'.repeat(Math.min(v.phase === 'call' ? v.claim.k : 1, 4))}</div><span>${v.pile} in the pile</span>` : '') + (v.claim ? `<h2>${v.claim.k} ${v.claim.k > 1 ? RW[v.claim.rank] : esc(String(last).replace(/^.*says: 1 |\.$/g, ''))}</h2>` : '') + `<span>${v.claim ? 'says ' + nameOf(v.claim.seat) : line(last)}</span>`;
  }
  return `<span>${line(last)}</span>`;
}
function quick() {                                            // shortcuts to every kind of hand that can be played now
  const v = V.v, m = {}; plays(v.hands[V.me], ord(v)).forEach(x => { if (!GAMES[V.game].check(v, V.me, { t: 'play', cards: x.c })) (m[x.m.name] = m[x.m.name] || []).push(x.c); }); return m;
}
function claimed(v) {                                          // the rank to claim: the player's pick, else the one their cards really are
  const A = GAMES.cheat.allowed(v); if (A.includes(S.cl)) return S.cl; const c = [...S.sel].map(rk).filter(r => A.includes(r)); return c.length ? c[0] : A.length === 3 ? A[1] : A[A.length - 1];
}
function claims(v) {
  const A = GAMES.cheat.allowed(v), on = claimed(v); if (A.length < 2) return '';
  return (A.length > 3 ? [[12, 0, 1, 2, 3, 4, 5], [6, 7, 8, 9, 10, 11]] : [A]).map(q => `<div class="pickr" role="group" aria-label="Rank to claim">${q.map(r => `<button id="cl${r}" data-do="cl" data-i="${r}" aria-pressed="${r === on}" aria-label="${RW[r]}" class="${r === on ? 'on' : ''}">${RN[r]}</button>`).join('')}</div>`).join('');
}
function controls(turn) {
  const v = V.v, g = V.game, my = turn.includes(V.me), n = S.sel.size, sel = [...S.sel];
  if (v.over) return '';
  if (waiting()) return '<span>Sending…</span>';
  if (g === 'cheat' && v.phase === 'call' && V.mode === 'pass') return turn.filter(i => !V.seats[i].bot).map(i => `<button class="btn hot" id="ch${i}" data-do="cheatAs" data-i="${i}">${nameOf(i)} calls cheat</button>`).join('') + btn('okall', 'Nobody, carry on', 'alt');
  if (!my) return '';
  if (g === 'taiti' || g === 'asshole') {
    const m = n && combo(sel, ord(v)), e = n ? GAMES[g].check(v, V.me, { t: 'play', cards: sel }) : 1;
    const Q = quick(), K = Object.keys(Q); S.q = Q;
    return `<div class="quick">${K.length ? K.map(k => `<button id="q${k.replace(/ /g, '')}" data-do="quick" data-id="${k}" class="${m && !e && m.name === k ? 'on' : ''}">${k}</button>`).join('') : '<span>Nothing in your hand beats this</span>'}</div>` + btn('pass', 'Pass', K.length ? 'alt' : 'grow', !v.cur) + (K.length ? btn('hint', 'Hint', 'dim') : '') + (!K.length ? '' : btn('play', n ? m ? 'Play ' + m.name.toLowerCase() : 'Not a combination' : 'Choose cards', 'grow', !!e));
  }
  if (g === 'floating' || g === 'contract') {
    if (v.phase === 'bid') {
      const hi = v.high ? v.high.b : -1, min = (hi + 1) / 5 | 0, lv = S.lv > min ? S.lv - 1 : min, can = b => !GAMES[g].check(v, V.me, { t: 'bid', b });
      return `<div class="pickr" role="group" aria-label="Level">${[0, 1, 2, 3, 4, 5, 6].map(l => `<button id="lv${l}" data-do="lv" data-i="${l + 1}" class="${l === lv ? 'on' : ''}" ${l < min ? 'disabled' : ''}>${l + 1}</button>`).join('')}</div><div class="pickr" role="group" aria-label="Bid">${[0, 1, 2, 3, 4].map(s => `<button id="bs${s}" data-do="bid" data-i="${lv * 5 + s}" class="${s === 1 || s === 2 ? 'rd' : ''}" ${can(lv * 5 + s) ? '' : 'disabled'}>${lv + 1}${STR[s]}</button>`).join('')}</div>` + `<button class="btn alt" id="bp" data-do="bid" data-i="-1">Pass</button>` + (g === 'contract' && can(-2) ? '<button class="btn hot" id="bd" data-do="bid" data-i="-2">Double</button>' : '') + (g === 'contract' && can(-3) ? '<button class="btn hot" id="br" data-do="bid" data-i="-3">Redouble</button>' : '');
    }
    if (v.phase === 'call') { const c = S.cr * 4 + S.cs; return `<div class="pickr">${[3, 2, 1, 0].map(s => `<button id="cs${s}" data-do="cs" data-i="${s}" class="${s === S.cs ? 'on' : ''} ${s === 0 || s === 2 ? 'rd' : ''}" aria-label="${['Diamonds', 'Clubs', 'Hearts', 'Spades'][s]}">${SN[s]}</button>`).join('')}</div>${[[12, 11, 10, 9, 8, 7, 6], [5, 4, 3, 2, 1, 0]].map(q => `<div class="pickr">${q.map(r => `<button id="cr${r}" data-do="cr" data-i="${r}" class="${r === S.cr ? 'on' : ''}">${RN[r]}</button>`).join('')}</div>`).join('')}` + btn('call', `Call the ${cn(c)}${v.hands[V.me].includes(c) ? ', play alone' : ''}`, 'grow'); }
    return btn('playc', n ? 'Play ' + cn(sel[0]) : v.turn !== V.me ? 'Choose from dummy' : 'Choose a card', 'grow', !n);
  }
  if (g === 'cheat') return v.phase === 'call' ? (V.mode === 'online' ? `<div class="timer" id="t${v.claim.seat}_${v.pile}"></div>` : '') + btn('cheat', 'Cheat!', 'hot grow') + btn('ok', 'Let it go', 'alt grow') : claims(v) + btn('playx', n > 4 ? '4 cards at most' : n ? `Play ${n} as ${RW[claimed(v)]}` : 'Choose 1 to 4 cards', 'grow', !n || n > 4);
  if (v.phase === 'bet') {
    const top = GAMES.banluck.top(v, V.me), b = S.bet = Math.min(S.bet, top);
    return `<div class="stake" role="group" aria-label="Add chips to your bet">${[1, 5, 10, 25].map(x => `<button id="ad${x}" class="chip c${x}" data-do="addbet" data-i="${x}" aria-label="Add ${x}" ${b + x > top ? 'disabled' : ''}>${x}</button>`).join('')}</div>` + btn('clearbet', 'Clear', 'alt', !b) + btn('maxbet', 'Max ' + top, 'dim', b === top) + btn('bet', b ? `Bet ${b} chip${b === 1 ? '' : 's'}` : 'Add chips to bet', 'grow', !b);
  }
  const w = worth(v.hands[V.me]), left = V.seats.map((_, i) => i).filter(i => i !== V.me && v.res[i] === null);
  if (v.phase === 'play') return (w.pts === 15 && v.hands[V.me].length === 2 ? btn('run', 'Run with 15', 'alt') : '') + btn('hit', 'Draw', 'dim') + btn('stand', w.pts < 16 ? 'Need 16 to stand' : 'Stand on ' + w.pts, 'grow', w.pts < 16);
  return btn('hit', 'Draw', 'dim') + (left.length > 1 ? left.map(i => `<button class="btn alt" id="op${i}" data-do="open" data-i="${i}" ${w.pts < 16 ? 'disabled' : ''}>Open ${nameOf(i)}</button>`).join('') : '') + btn('all', w.pts < 16 ? 'Need 16 to open' : 'Open all', 'grow', w.pts < 16);
}
function patch(el, list) {                                    // only touch the parts that changed, so a redraw never swallows a tap
  if (el.dataset.n !== String(list.length)) { el.innerHTML = '<div class="sec"></div>'.repeat(list.length); el.dataset.n = list.length; list.forEach((_, i) => delete parts[i]); }
  list.forEach((h, i) => { if (parts[i] !== h) { parts[i] = h; el.children[i].innerHTML = h; } });
}
function drawTable() {
  const v = V.v, g = V.game, Z = GAMES[g], n = V.seats.length, turn = Z.pending(v), my = V.me, br = g === 'floating' || g === 'contract';
  const el = $('table');
  if (V.mode === 'pass' && !S.open && !v.over) { patch(el, [`<div class="bar">${ico('leave1', 'lv', 'back', 'Leave')}<b></b></div>`, `<div class="cover">${avatar(V.seats[my].av, 'happy')}<h2>Pass the phone to ${nameOf(my)}</h2><p>${line((v.log || []).slice(-1)[0])}</p>${btn('show', 'Show my cards')}</div>`]); return; }
  const mineH = v.hands[my] || [], dumH = v.up && v.dummy !== my ? v.hands[v.dummy] || [] : [], playing = br && v.phase === 'play' && turn.includes(my), src = playing ? v.hands[v.turn] || [] : mineH;
  S.sel.forEach(c => { if (!src.includes(c)) S.sel.delete(c); });
  const leg = playing ? Z.legal(v) : null, bad = seat => leg && v.turn === seat ? c => !leg.includes(c) : playing && br ? () => true : null;
  const mood = i => S.bub[i] !== undefined ? MOOD[S.bub[i]] : v.over ? (v.over.delta[i] > 0 || (v.over.win || []).includes(i) ? 'happy' : v.over.delta[i] < 0 ? 'sad' : 'calm') : v.reveal ? (i === v.reveal.loser ? 'shock' : i === v.reveal.by || i === v.reveal.seat ? 'happy' : 'calm') : (v.out || []).includes(i) ? 'happy' : turn.includes(i) ? 'think' : 'calm';
  const seat = (_, i) => { if (i === my) return ''; const [x, y] = POS(i, 39, 40), s = V.seats[i], b = badge(i), on = turn.includes(i) && !v.over, sh = g === 'banluck' && v.counts[i] ? `<div class="mini">${(v.hands[i] || Array(v.counts[i]).fill(-1)).map(c => card(c, 'sm')).join('')}</div>` : ''; return `<div class="seat ${on ? 'turn' : ''} ${s.on ? '' : 'off'} ${x < 20 ? 'edgeL' : x > 80 ? 'edgeR' : y < 25 ? 'edgeT' : ''}" style="left:clamp(49px,${x}%,calc(100% - 49px));top:max(44px,${y}%)">${S.bub[i] !== undefined ? `<div class="bub">${PHR[S.bub[i]]}</div>` : ''}<div class="st">${avatar(s.av, mood(i))}${v.counts[i] && g !== 'banluck' ? `<i class="${v.counts[i] < 4 && !br ? 'lo' : ''}" aria-label="${v.counts[i]} cards">${esc(v.counts[i])}</i>` : ''}${on && S.bub[i] === undefined ? '<div class="dots" aria-hidden="true"><u></u><u></u><u></u></div>' : ''}</div><b>${esc(s.name)}</b>${chip(s)}${b !== '' ? `<em class="${b === 'Pass' || b === 'Lets it go' ? 'q' : String(b).length > 12 ? 'lg' : ''}">${esc(b)}</em>` : ''}${sh}</div>`; };
  let tricks = ''; if (br && v.phase === 'play') { const t = v.trick.length ? v.trick : v.lastTrick ? v.lastTrick.cards : []; tricks = t.map(([s, c], k) => { const [x, y] = POS(s, 14, 19); return `<div class="tk ${v.trick.length ? '' : 'old'} ${!v.trick.length && s === v.lastTrick.by ? 'won' : ''}" style="left:${x}%;top:${y}%"><span ${from(s)}>${card(c, v.trick.length && k === t.length - 1 ? 'POP' : '')}</span></div>`; }).join(''); }
  const mid = centre(turn), sig = JSON.stringify([v.cur, v.trick, v.claim, v.pile, v.reveal]), fresh = sig !== S.sig; S.sig = sig;
  const off = V.host && V.mode === 'online' ? V.seats.map((s, i) => [s, i]).filter(([s]) => !s.on && !s.bot) : [], b = badge(my);
  const w = g === 'banluck' && mineH.length ? worth(mineH).name : mineH.length ? mineH.length + (mineH.length === 1 ? ' card' : ' cards') : (v.out || []).includes(my) ? 'You’re out' : '';
  const act = turn.includes(my) && !v.over, round = V.id + '.' + V.round;
  if (fresh && S.last0 === round) sound('card'); if (act && !S.act) sound('turn'); if (v.over && !S.over) sound((v.over.win || []).includes(my) ? 'win' : 'end'); S.act = act; S.over = !!v.over;
  patch(el, [`<div class="bar">${ico('leave1', 'lv', 'back', 'Leave')}<b>${Z.name}<small>Round ${esc(V.round)}</small></b>${ico('snd', 'sn', S.snd ? 'on' : 'off', S.snd ? 'Turn sound off' : 'Turn sound on')}${ico('scores', 'sc', 'cup', 'Scores')}${ico('rules', 'ru', 'help', 'Rules')}</div>`,
`${V.gone ? `<div class="warn">${esc(V.hostName)} dropped out. The game carries on when they’re back.</div>` : net === 'lost' && V.mode === 'online' ? '<div class="warn">Connection lost. Trying again…</div>' : ''}${off.map(([s, i]) => `<div class="warn">${esc(s.name)} dropped out. <button class="btn alt" id="bo${i}" data-do="botfor" data-i="${i}">Let the computer play</button></div>`).join('')}`,
`<div id="info" role="status" class="${act ? 'me' : ''}">${status(turn)}</div>`,
clownRow(),
`<div class="area"><div class="top"></div><div class="chess"></div>${V.seats.map(seat).join('')}${tricks}<div class="mid">${mid}</div>${v.over ? result() : ''}</div>`,
`${dumH.length ? `<div class="dum">${v.turn === v.dummy && my === v.decl ? 'Play from dummy' : 'Dummy'}${handRow(order(dumH), 'd', my === v.decl ? bad(v.dummy) : null)}</div>` : ''}`,
mineH.length ? handRow(order(mineH, S.sort), 'h', bad(my)) : '',
`<div class="foot"><div class="mine">${S.bub[my] !== undefined ? `<div class="bub">${PHR[S.bub[my]]}</div>` : ''}<div class="me ${act ? 'turn' : ''}">${avatar(V.seats[my].av, act ? 'calm' : mood(my))}</div><span>${nameOf(my)}<br><small>${[w, b].filter(x => x !== '').map(esc).join(', ')}</small> ${chip(V.seats[my])}</span>${g === 'taiti' || g === 'asshole' ? `<button data-do="sort" id="so">By ${S.sort === 'rank' ? 'suit' : 'rank'}</button>` : ''}${V.mode !== 'pass' ? `<button data-do="talk" id="ta" aria-expanded="${S.tray}">Say</button>` : ''}</div>${S.tray ? `<div class="tray">${PHR.map((p, i) => `<button id="ph${i}" data-do="phr" data-i="${i}">${p}</button>`).join('')}</div>` : ''}</div>`,
`<div class="do">${controls(turn)}</div>`]);
  el.querySelectorAll('.POP').forEach(x => { x.classList.remove('POP'); if (fresh) x.classList.add('pop'); });
  const dealt = S.last0 !== round; S.last0 = round;
  if (dealt) el.querySelectorAll('.DEAL').forEach(x => { x.classList.add('deal'); [...x.children].forEach((c, i) => c.style.animationDelay = i * 28 + 'ms'); });
}
const sgn = d => (d > 0 ? '+' : '') + d;
const clowns = () => V.seats.filter(s => s.clown > 0).sort((a, b) => b.clown - a.clown);   // who finished as the Asshole at this table, most often first
const times = k => k === 1 ? 'once' : k === 2 ? 'twice' : k + ' times';
const clownAv = (s, top) => `<span class="cav">${avatar(s.av, s.clown === top ? 'sad' : 'calm')}${s.clown === top ? hat() : ''}</span>`;
function clownBoard() {
  const L = clowns(); if (V.game !== 'asshole' && !L.length) return '';
  return `<h2 class="clh">${clown()}Clown leaderboard</h2>` + (L.length ? `<p>Times finished as the Asshole</p><table><tbody>${L.map(s => `<tr><td class="a">${clownAv(s, L[0].clown)}</td><td>${esc(s.name)}<div class="cls">${clown().repeat(Math.min(s.clown, 10))}</div></td><td class="n">${s.clown}</td></tr>`).join('')}</tbody></table>` : '<p>Nobody has been the Asshole yet.</p>');
}
function clownRow() {                                         // stays on the table during play: one clown for each round a player finished as the Asshole
  if (V.game !== 'asshole') return ''; const L = clowns();
  return `<div class="crow ${L.length > 5 ? 'many' : ''}" role="group" aria-label="Clown scoreboard">${L.map(s => `<div role="img" aria-label="${esc(s.name)}: Asshole ${times(s.clown)}" title="${esc(s.name)}">${clownAv(s, L[0].clown)}<span>${s.clown > (L.length > 5 ? 2 : 5) ? clown() + `<b>×${s.clown}</b>` : clown().repeat(s.clown)}</span></div>`).join('') || `${clown()}<em>No clowns yet</em>`}</div>`;
}
function result() {
  const o = V.v.over, C = chipGame(V.game), L = V.seats.map((s, i) => i).sort((a, b) => o.delta[b] - o.delta[a]);
  const win = (o.win || []).slice(0, 4);
  return `${win.length ? `<div class="conf" aria-hidden="true">${Array.from({ length: 26 }, (_, i) => `<u style="left:${(i * 37) % 100}%;background:${COLS[i % 6]};animation-delay:${(i * 7 % 26) * 45}ms"></u>`).join('')}</div>` : ''}<div class="res"><div>${win.length ? `<div class="champ">${win.map(i => avatar(V.seats[i].av, 'happy')).join('')}</div>` : '<span></span>'}<h2>${line(o.title)}</h2><table><thead><tr><th colspan="2">Player</th><th class="n">${C ? 'Won' : 'Round'}</th><th class="n">${C ? 'Chips' : 'Total'}</th></tr></thead><tbody>${L.map(i => `<tr class="${(o.win || []).includes(i) ? 'w' : ''}"><td class="a">${avatar(V.seats[i].av, o.delta[i] > 0 ? 'happy' : o.delta[i] < 0 ? 'sad' : 'calm')}</td><td>${nameOf(i)}<small>${esc(o.tag[i])}${C && V.seats[i].chips < 1 ? `, out of chips, gets ${CHIPS} more` : ''}</small></td><td class="n">${esc(sgn(o.delta[i]))}</td><td class="n">${esc(C ? V.seats[i].chips : V.seats[i].score)}</td></tr>`).join('')}</tbody></table>${V.host ? `<div class="acts">${btn('deal', 'Deal next round')}${btn('tolobby', 'Change game or seats', 'dim')}</div>` : `<p>Waiting for ${esc(V.hostName)} to deal.</p>`}</div></div>`;
}

/* ---------- taps ---------- */
const gain = s => s.chips - CHIPS * (1 + s.buys);              // up or down since the start, counting fresh stacks
const sel = () => [...S.sel];
const DO = {
  close: () => $('dlg').close(),
  game: e => { const g = GAMES[e.id2]; S.pick = e.id2; dialog(`<h2>${g.name}</h2><p>${g.blurb} ${g.min === g.max ? g.min : g.min + ' to ' + g.max} players.</p><div class="modes"><button class="btn" id="mo" data-do="mode" data-id="online" ${net === 'on' ? '' : 'disabled'}>Play online with friends<small>${net === 'on' ? 'Everyone uses their own phone or laptop' : 'Not connected right now'}</small></button><button class="btn alt" id="mb" data-do="mode" data-id="bots">Play the computer<small>Good for learning the rules</small></button><button class="btn alt" id="mp" data-do="mode" data-id="pass">Pass one phone around<small>Everyone’s cards stay covered between turns</small></button></div>${RULES[e.id2]}`); },
  mode: async e => { $('dlg').close(); if (e.id2 === 'online') { if (net !== 'on') return toast('Not connected right now.'); if (me.local && live().some(p => !p.sameTab && p.presence.k === me.k)) await identity(true); me.local = false; } newTable(S.pick, e.id2); scrollTo(0, 0); },
  join: e => net === 'on' ? join(e.id2) : toast('Still connecting. Try again in a moment.'), joincode: () => { const c = $('code').value.trim().toLowerCase(); if (!/^[a-z0-9]{6}$/.test(c)) return toast('A table code has 6 letters or numbers.'); DO.join({ id2: c }); },
  copy: () => navigator.clipboard.writeText(linkFor(V.id)).then(() => toast('Link copied'), () => toast('Couldn’t copy. Press and hold the link instead.')), sharelink: () => navigator.share({ title: 'Void Deck', text: 'Join my card table', url: linkFor(V.id) }).catch(() => {}), leave: () => { if (V && V.host && T.round) return DO.leave1(); leave(); }, leave2: leave,
  leave1: () => dialog(`<h2>Leave the table?</h2><p>${V.host ? 'This ends the game' + (V.mode === 'online' ? ' for everyone' : '') + ' and clears the scores and chips.' : 'The computer takes over your seat. You can come back while the table is open.'}</p><div class="acts" style="margin-top:14px">${btn('leave2', V.host ? 'End the game' : 'Leave', 'hot')}${V.host && V.phase === 'play' ? btn('tolobby', 'Stop this round, keep scores', 'alt') : ''}</div>`),
  resume: () => { const s = store.get('host'); if (s) { T = chipped(s.T); S.holder = s.holder || 0; S.open = T.mode !== 'pass'; if (T.mode === 'online') { if (net !== 'on') { T = null; return toast('Not connected right now.'); } T.seats[0].id = me.kid; } changed(); } },
  rules: () => dialog(`<h2>${GAMES[V.game].name}</h2>${RULES[V.game]}`),
  scores: () => dialog(`<h2>${chipGame(V.game) ? 'Chips' : 'Scores'}</h2><p>${chipGame(V.game) ? `Everyone started with ${CHIPS}. ` : ''}After ${V.v && !V.v.over ? V.round - 1 : V.round} round${(V.v && !V.v.over ? V.round - 1 : V.round) === 1 ? '' : 's'}</p><table><tbody>${V.seats.slice().sort((a, b) => chipGame(V.game) ? gain(b) - gain(a) : b.score - a.score).map(s => `<tr><td class="a">${avatar(s.av)}</td><td>${esc(s.name)}${chipGame(V.game) && s.buys ? `<small>Ran out ${s.buys === 1 ? 'once' : s.buys + ' times'}</small>` : ''}</td>${chipGame(V.game) ? `<td class="n">${esc(sgn(gain(s)))}</td><td class="n">${esc(s.chips)}</td>` : `<td class="n">${s.score}</td>`}</tr>`).join('')}</tbody></table>${chipGame(V.game) ? '' : clownBoard()}`),
  talk: () => { S.tray = !S.tray; render(); },
  phr: e => { S.tray = false; if (V.mode === 'online' && room) { room.presence({ say: [Date.now(), e.i] }).catch(() => {}); render(); } else { bubble(V.me, e.i); if (Math.random() < .6) { const b = V.seats.map((s, i) => i).filter(i => V.seats[i].bot); if (b.length) setTimeout(() => V && bubble(pick(b), pick([0, 1, 3, 5, 7, 8, 10])), 1100); } } },
  av: e => { store.set('av', e.i); const x = $('avs').scrollLeft; profile(); $('avs').scrollLeft = x; $('av' + e.i).focus({ preventScroll: true }); },
  eav: e => { setMe($('en') ? $('en').value.trim().slice(0, 14) : null, e.i); seatDialog(S.edit); },
  seat: e => seatDialog(e.i), snd: () => { S.snd = !S.snd; store.set('snd', S.snd); render(); sound('turn'); },
  quick: e => { const L = S.q[e.id2] || [], i = S.qi[e.id2] = ((S.qi[e.id2] ?? -1) + 1) % L.length; S.sel = new Set(L[i]); render(); },
  addbot: () => { T.seats.push(botSeat()); changed(); }, addp: () => { T.seats.push(mkSeat('Player ' + (T.seats.length + 1), { av: freeAv() })); changed(); },
  kick: () => { $('dlg').close(); const [s] = T.seats.splice(S.edit, 1); if (s.id) T.kick.push(s.id); changed(); },
  botfor: e => { Object.assign(T.seats[e.i], { bot: true }); changed(); },
  deal, tolobby: () => { if ($('dlg').open) $('dlg').close(); T.phase = 'lobby'; T.g = null; changed(); },
  show: () => { S.open = true; render(); }, sort: () => { S.sort = S.sort === 'rank' ? 'suit' : 'rank'; render(); },
  card: e => {
    const v = V.v, br = V.game === 'floating' || V.game === 'contract', c = e.c;
    if (V.game === 'banluck' || v.over) return;
    if (br) { if (v.phase !== 'play' || !GAMES[V.game].pending(v).includes(V.me) || waiting()) return; const err = GAMES[V.game].check(v, V.me, { t: 'play', card: c }); if (err) return toast(err); if (S.sel.has(c)) return send({ t: 'play', card: c }); S.sel.clear(); S.sel.add(c); return render(); }
    if (S.sel.has(c)) S.sel.delete(c); else S.sel.add(c); render();
  },
  pass: () => send({ t: 'pass' }), play: () => send({ t: 'play', cards: sel() }), cl: e => { S.cl = e.i; render(); }, playx: () => send({ t: 'play', cards: sel(), rank: claimed(V.v) }), playc: () => send({ t: 'play', card: sel()[0] }),
  hint: () => { const a = GAMES[V.game].bot(V.v, V.me); S.sel.clear(); if (a.t === 'pass') toast('Better to pass this one.'); else a.cards.forEach(c => S.sel.add(c)); render(); },
  lv: e => { S.lv = e.i; render(); }, bid: e => send({ t: 'bid', b: e.i }), cs: e => { S.cs = e.i; render(); }, cr: e => { S.cr = e.i; render(); }, call: () => send({ t: 'call', card: S.cr * 4 + S.cs }),
  cheat: () => send({ t: 'cheat' }), ok: () => send({ t: 'ok' }),
  cheatAs: e => { apply(e.i, { t: 'cheat' }); changed(); },
  okall: () => { const g = T.g; for (const s of G().pending(g)) if (!T.seats[s].bot && g.phase === 'call') apply(s, { t: 'ok' }); changed(); },
  addbet: e => { S.bet += e.i; render(); }, clearbet: () => { S.bet = 0; render(); }, maxbet: () => { S.bet = GAMES.banluck.top(V.v, V.me); render(); }, bet: () => send({ t: 'bet', v: S.bet }), hit: () => send({ t: 'hit' }), stand: () => send({ t: 'stand' }), run: () => send({ t: 'run' }), all: () => send({ t: 'all' }), open: e => send({ t: 'open', seat: e.i })
};
document.addEventListener('click', ev => {
  const b = ev.target.closest('[data-do]'); if (!b || b.disabled) { if (ev.target === $('dlg')) $('dlg').close(); return; }
  const f = DO[b.dataset.do]; if (f) f({ id2: b.dataset.id, i: +b.dataset.i, c: +b.dataset.c });
});
document.addEventListener('change', ev => {
  const t = ev.target;
  if (t.id === 'en') { setMe(t.value.trim().slice(0, 14), null); return; }
  if (t.id === 'nm') { store.set('name', myName()); return; }
  if (!T) return;
  if (t.id === 'gm') { T.game = t.value; T.opts = optsFor(T.game, T.opts); T.prev = null; if (T.mode !== 'online') { while (T.seats.length < (T.mode === 'bots' ? G().best : G().min)) T.seats.push(T.mode === 'bots' ? botSeat()  : mkSeat('Player ' + (T.seats.length + 1), { av: freeAv() })); } while (T.seats.length > G().max && T.seats.some(s => s.bot)) T.seats.splice(T.seats.map(s => s.bot).lastIndexOf(true), 1); changed(); }
  else if (t.dataset.opt) { T.opts[t.dataset.opt] = t.checked; changed(); }
});

/* ---------- start ---------- */
const hr = new Date().getHours(); document.documentElement.classList.add(hr >= 7 && hr < 17 ? 'day' : hr >= 17 && hr < 19 || hr === 6 ? 'dusk' : 'night');
$('defs').innerHTML = defs(); if (store.get('av') === null) store.set('av', Math.floor(Math.random() * WHO.length)); profile(); $('avs').scrollLeft = Math.max(0, myAv() * 68 - 130);
$('games').innerHTML = Object.entries(GAMES).map(([k, g]) => `<button data-do="game" data-id="${k}" id="g_${k}"><span class="peek">${FAN[k].map(c => card(c)).join('')}</span><span class="slit"></span><h3>${g.name}</h3><small>${g.blurb}</small><small class="pl">${g.min === g.max ? g.min : g.min + ' to ' + g.max} players</small><i class="k"></i></button>`).join('');
$('nm').value = store.get('name') || '';
if (WEB) { document.querySelector('#tables').previousElementSibling.textContent = 'Join a table'; addEventListener('hashchange', () => { if (!V && !S.want) homeTables(); }); }
function boot(d) {
  const s = sget('host') || (d && d.T ? d : null);
  if (s && s.T) { T = chipped(s.T); S.holder = s.holder || 0; S.open = T.mode !== 'pass'; view(); schedule(); } else S.want = sget('want') || (d && d.want) || null;
  render(); if (window.claude && claude.use) connect(); else { net = 'off'; render(); }
}
if (window.claude?.hot?.ready) claude.hot.ready(boot); else boot(window.claude?.hot?.data);
}
