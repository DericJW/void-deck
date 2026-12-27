/* Void Deck: connection for the self-hosted page.
   On claude.ai the page is given a shared room. Anywhere else this file provides the same few calls over PeerJS (WebRTC):
   the host's browser is the hub, friends connect to it by table code, and the hub passes everyone's presence along. */
(() => {
  if (window.claude && window.claude.use) return;
  window.VOID_WEB = true;
  const PRE = 'void-deck-sg-', BEAT = 4000, DEAD = 14000;
  let mine = {}, onP = null, onC = null, role = '', code = '', peer = null, up = null, run = 0, timer = 0, q = false;
  const all = new Map(), conns = new Map();                   // other people's presence, and (host only) their connections
  const snap = () => [{ peer: 'me', sameTab: true, kind: 'viewer', presence: mine }, ...[...all].map(([peer, presence]) => ({ peer, sameTab: false, kind: 'viewer', presence }))];
  const fire = () => { if (q) return; q = true; setTimeout(() => { q = false; if (onP) onP({ peers: snap() }); }, 15); };
  const put = (c, o) => { try { if (c && c.open) c.send(JSON.stringify(o)); } catch {} };
  const read = d => { try { if (typeof d !== 'string' || d.length > 60000) return null; const o = JSON.parse(d); return o && typeof o === 'object' ? o : null; } catch { return null; } };
  let sending = 0;
  function tell() {                                           // host: everyone gets the full list; friend: the host gets mine
    if (role === 'g') return put(up, { v: mine });
    if (role === 'h' && !sending) sending = setTimeout(() => { sending = 0; for (const [id, x] of conns) put(x.c, { all: [['host', mine], ...[...all].filter(([k]) => k !== id)] }); }, 30);
  }
  function stop(wait) {
    const p = peer, id = ++run; clearTimeout(timer); up = null; peer = null; all.clear();
    setTimeout(() => { try { p && p.destroy(); } catch {} }, wait ? 600 : 0); if (wait) setTimeout(() => { if (run === id) conns.clear(); }, 50); else conns.clear(); fire();
  }
  const later = (f, ms, id) => { clearTimeout(timer); timer = setTimeout(() => { if (run === id) f(); }, ms); };
  function host() {
    const id = ++run, p = peer = new window.Peer(PRE + code);
    p.on('open', () => { if (run === id && onC) onC(true); });
    p.on('connection', c => {
      if (run !== id || conns.size > 14) return c.close();
      const k = c.peer, x = { c, t: Date.now() }, end = () => { if (conns.get(k) === x) { conns.delete(k); all.delete(k); tell(); fire(); } };
      x.end = end; c.on('open', () => { conns.set(k, x); tell(); });
      c.on('data', d => { const o = read(d); x.t = Date.now(); if (!o || !o.v || typeof o.v !== 'object' || d.length > 6000) return; const { t, ...v } = o.v; if (!conns.has(k)) conns.set(k, x); all.set(k, v); tell(); fire(); });
      c.on('close', end); c.on('error', end);
    });
    p.on('disconnected', () => { if (run === id) later(() => { try { p.destroyed ? host() : p.reconnect(); } catch { host(); } }, 2000, id); });
    p.on('error', e => { if (run !== id || e.type === 'peer-unavailable' || e.type === 'webrtc') return; if (!['network', 'disconnected', 'server-error', 'socket-error', 'socket-closed'].includes(e.type) || p.destroyed) { try { p.destroy(); } catch {} later(host, 3000, id); } });
  }
  function guest() {
    const id = ++run, p = peer = new window.Peer();
    const lost = c => { if (run !== id || (c && up && up !== c)) return; up = null; if (all.size) { all.clear(); fire(); } later(() => { p.destroyed || p.disconnected ? again() : dial(); }, 2500, id); };
    const again = () => { try { p.destroy(); } catch {} guest(); };
    function dial() {
      const c = p.connect(PRE + code, { reliable: true }), giveUp = setTimeout(() => { if (!c.open) { try { c.close(); } catch {} lost(c); } }, 12000);
      up = c; c.on('open', () => { clearTimeout(giveUp); if (run !== id) return c.close(); c.t = Date.now(); put(c, { v: mine }); if (onC) onC(true); });
      c.on('data', d => { const o = read(d); c.t = Date.now(); if (run !== id || !o || !Array.isArray(o.all)) return; all.clear(); o.all.slice(0, 20).forEach(([k, v]) => { if (typeof k === 'string' && v && typeof v === 'object') all.set(k, v); }); fire(); });
      c.on('close', () => lost(c)); c.on('error', () => lost(c));
    }
    p.on('open', () => { if (run === id && !up) dial(); });
    p.on('error', () => lost(null));
  }
  function beat() {
    const now = Date.now();
    if (role === 'h') for (const x of [...conns.values()]) { put(x.c, { b: 1 }); if (now - x.t > DEAD) { try { x.c.close(); } catch {} x.end(); } }
    if (role === 'g' && up && up.open) { put(up, { b: 1 }); if (now - up.t > DEAD) { const c = up; try { c.close(); } catch {} if (up === c) { stop(); guest(); } } }
  }
  setInterval(beat, BEAT);
  let lock = null; const awake = async () => { try { if (role && document.visibilityState === 'visible' && navigator.wakeLock) lock = await navigator.wakeLock.request('screen'); } catch {} };
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { awake(); beat(); } });
  const room = {
    async presence(patch) {
      const n = { ...mine }; for (const k in patch) if (patch[k] === null) delete n[k]; else n[k] = patch[k]; mine = JSON.parse(JSON.stringify(n));
      const r = mine.t ? 'h' : mine.w ? 'g' : '', c = mine.t ? mine.t.id : mine.w || '';
      if (r === role && c === code) { tell(); return fire(); }
      if (role) { if (role === 'h') for (const x of conns.values()) put(x.c, { all: [['host', mine]] }); else put(up, { v: mine }); stop(true); }
      role = r; code = c; if (r === 'h') host(); if (r === 'g') guest(); if (r) awake(); else if (lock) { try { lock.release(); } catch {} } fire();
    },
    onPeers(f) { onP = f; fire(); }, onConnection(f) { onC = f; setTimeout(() => f(true), 0); }
  };
  window.claude = { use: async n => n === 'room' && window.Peer && window.RTCPeerConnection ? room : null };
})();
