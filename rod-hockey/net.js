// Playing a friend online. Both phones have the game open, and a "room" carries small messages between them.
// One phone (the host) runs the match and sends what it looks like about 30 times a second. The other (the guest) shows
// that a moment later and sends back what the thumb did. The guest sees the board turned round, so both play upwards
// as team 0. Messages can get lost, so each one holds the whole picture, and the thumb's last strokes are sent several times.
// Everything that arrives comes from someone else's phone: numbers are checked before use, and nothing is ever run.
const RATE = 1 / 30, DELAY = 0.045, KEEP = 24, V = 1;
const num = (v, lo, hi, d = 0) => Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : d, r2 = v => Math.round(v * 100) / 100;
const PHASES = ['ready', 'drop', 'play', 'goal', 'over'], EVENTS = new Set(['stick', 'wall', 'post', 'drop', 'catch', 'dead', 'goal', 'over', 'save', 'steal', 'lunge', 'jab', 'shot']);

// ---------- finding each other: everyone waiting is listed, one asks, the other says yes ----------
export function createLobby(room, team, { list, start }) {
  let me = null, ask = null, yes = null, gone = false;
  let n = 0, left = 0; const tell = () => room.presence({ rod: gone && left <= 0 ? null : { v: V, n: ++n, team, ask, yes } }).catch(() => {}); // n: so that saying it again counts as news
  const look = () => {
    if (gone) return; const all = room.peers(); me = all.find(p => p.sameTab)?.peer ?? me;
    const others = all.filter(p => !p.sameTab && p.kind === 'viewer' && p.presence?.rod?.v === V), of = p => p.presence.rod;
    for (const p of others) {
      const a = of(p).ask, wants = a && a.to === me && /^m-[a-z0-9]{6,20}$/.test(a.room);
      if (ask && ask.to === p.peer && of(p).yes === ask.room) return go(ask.room, p, true);
      if (wants && ask?.to === p.peer && p.peer < me) return accept(p); // both asked at once: one of the two gives way
    }
    if (ask && !others.some(p => p.peer === ask.to)) { ask = null; tell(); }
    list(others.map(p => ({ peer: p.peer, by: p.by, team: String(of(p).team), asks: of(p).ask?.to === me, asked: ask?.to === p.peer })));
  };
  const accept = p => { yes = p.presence.rod.ask.room; tell(); go(yes, p, false); };
  const go = (name, p, host) => { gone = true; left = 6; off(); start({ name, host, peer: p.peer, by: p.by, team: String(p.presence.rod.team) }); };
  const off = room.onPeers(look, () => list(null)); tell();
  return {
    press(peer) { const p = room.peers().find(q => q.peer === peer); if (!p || gone) return; if (p.presence?.rod?.ask?.to === me) accept(p); else { ask = ask?.to === peer ? null : { to: peer, room: 'm-' + Math.random().toString(36).slice(2, 12) }; tell(); look(); } },
    beat() { if (gone && left <= 0) return false; left--; tell(); return true; }, // about once a second: a lost message is made good
    leave() { if (gone && left <= 0) return; if (!gone) off(); gone = true; left = 0; tell(); },
  };
}

// ---------- the match ----------
const flip = i => i < 0 ? -1 : (i + 6) % 12; // the guest's numbers: his own men come first
function turned(e, v) { // what happened, as seen from the other end
  if (e === 'goal' || e === 'over' || e === 'save' || e === 'steal') return v ? 0 : 1;
  if (e === 'lunge' || e === 'jab') return flip(num(v, 0, 11) | 0);
  if (e === 'shot') return { team: v?.team ? 0 : 1, power: num(v?.power, 0, 1), quick: !!v?.quick };
  return num(v, 0, 400);
}

export function createMatch(link, g, { host, peer, happened, now = () => performance.now() / 1000 }) {
  const P = g.puck, real = { push: g.push, flick: g.flick, poke: g.poke, tap: g.tap, active: g.active };
  let since = 0, heard = now(), said = {}, over = false, game = 1, again = 0;
  const net = { host, link, paused: false, far: { paused: false, again: 0, bye: false }, get quiet() { return now() - heard; }, get game() { return game; } };
  const say = o => { said = { ...said, ...o }; link.presence({ rod: said }).catch(() => {}); };
  const offPeers = link.onPeers(({ peers, left }) => {
    if (left.some(p => p.peer === peer)) net.far.gone = true;
    const p = peers.find(q => q.peer === peer), m = p?.presence?.rod; if (!m || m === net.last || net.last?.n > m.n) return; // the same news again, or old news that came late
    net.last = m; net.far.gone = false; heard = now(); net.far.paused = !!m.pz; net.far.again = num(m.ag, 0, 1e6); net.far.bye = !!m.bye; if (m.bye) return;
    if (host) hear(m); else see(m);
  }, () => { net.far.bye = true; });

  // ----- host -----
  let done = 0, held = -1, seq = 0; const log = [];
  net.note = (e, v) => { if (EVENTS.has(e)) { log.push([++seq, e, typeof v === 'number' ? r2(v) : v ?? 0, r2(now())]); if (log.length > 16) log.shift(); } };
  function hear(m) {
    for (const b of Array.isArray(m.b) ? m.b.slice(-KEEP) : []) {
      if (!Array.isArray(b) || !(b[0] > done) || b[0] > done + 1e5) continue; done = b[0];
      for (const c of b.slice(1, 9)) {
        if (!Array.isArray(c)) continue; const f = g.figs[6 + (num(c[1], 0, 5) | 0)];
        if (c[0] === 'p') real.push(f, num(c[2], -24, 24));
        else if (c[0] === 'f' && (g.owner === f || g.pass?.to === f)) real.flick(f, -num(c[2], -1e3, 1e3), -num(c[3], -1e3, 1e3), num(c[4], 0, 1));
        else if (c[0] === 's') real.tap(f);
        else if (c[0] === 'k') real.poke(f);
      }
    }
    if (Number.isFinite(m.v)) g.lag[1] += (num(now() - m.v, 0, 0.4) - g.lag[1]) * 0.04; // how old the picture was that his thumb answered
    const h = num(m.h, -1, 5, -1) | 0, id = h < 0 ? -1 : h + 6; if (id !== held) g.held.delete(held); held = id; if (id >= 0) g.held.add(id);
  }
  function show() {
    const o = g.owner, w = g.winning;
    say({ n: ++since, t: r2(now()), k: done, gm: game, pz: net.paused ? 1 : 0, ag: again, ph: PHASES.indexOf(g.phase), sc: g.score, w: g.winner, sr: g.scorer, lo: g.long,
      p: [P.x, P.z, P.y, P.vx, P.vz].map(r2), s: g.figs.map(f => r2(f.s)), a: g.figs.map(f => r2(f.a + f.look)), sp: [r2(g.figs[0].spread || 0), r2(g.figs[6].spread || 0)],
      o: o ? o.id : -1, rl: o?.rel ? o.rel.shot ? 2 : 1 : 0, to: g.pass ? g.pass.to.id : -1, sh: g.shot ? g.shot.team : -1, th: r2(g.threat), wi: w ? [w.f.id, r2(w.k)] : 0,
      ac: g.pick.map(f => f ? f.id : -1), hot: g.figs.reduce((v, f, i) => v | (f.hot > g.now ? 1 << i : 0), 0), ev: log.slice(), st: g.phase === 'goal' || g.phase === 'over' ? Object.values(g.stats).flat().map(r2) : 0 });
  }

  // ----- guest -----
  const buf = [], pend = []; let sent = 0, cur = [], shift = 0, off = null, late = DELAY, gap = RATE, shown = 0, shiftMan = null, evs = 0;
  const ok = m => Array.isArray(m.s) && m.s.length === 12 && Array.isArray(m.a) && m.a.length === 12 && Array.isArray(m.p) && m.p.length === 5 && [...m.s, ...m.a, ...m.p, m.t, m.n].every(Number.isFinite) && PHASES[m.ph];
  function see(m) {
    if (!ok(m) || (buf.length && m.n <= buf[buf.length - 1].n)) return;
    const d = m.t - now(), last = buf[buf.length - 1]; if (last) gap += (num(m.t - last.t, 0, 0.3) - gap) * 0.08; const least = Math.max(DELAY, gap * 1.25); if (off === null || d > off || Math.abs(d - off) > 1.5) off = d; else { off -= 0.0004; late += (Math.min(0.28, least + (off - d)) - late) * (off - d + least > late ? 0.2 : 0.01); } // how far apart the clocks are, and how uneven the line is
    buf.push(m); if (buf.length > 40) buf.shift(); while (pend.length && pend[0].n <= m.k - 60) pend.shift();
  }
  function command(c) { if (cur.length < 8) cur.push(c); }
  if (!host) {
    g.active = t => g.pick[t] || g.figs[t * 6 + 3];
    g.push = (f, cm) => { const l = cur[cur.length - 1]; if (l && l[0] === 'p' && l[1] === f.id) l[2] += cm; else command(['p', f.id, cm]); };
    g.poke = f => { if (g.owner?.team !== 0) command(['k', f.id]); };
    g.tap = f => { if (g.owner !== f && g.pass?.to !== f) { g.poke(f); return 'poke'; } command(['s', f.id]); return g.owner === f ? f.goalie ? 'pass' : 'shot' : 'queued'; };
    g.flick = (f, x, z, power) => { if (g.owner !== f && g.pass?.to !== f) { g.poke(f); return 'poke'; } const l = Math.hypot(x, z) || 1; command(['f', f.id, r2(x / l * 100), r2(z / l * 100), r2(power)]); return g.owner === f ? g.read(f, x, z, power).kind : 'queued'; };
  }
  function send(hold) {
    if (cur.length) { const n = ++sent, slid = new Map(); for (const c of cur) if (c[0] === 'p') { c[2] = r2(c[2]); slid.set(c[1], (slid.get(c[1]) || 0) + c[2]); } pend.push({ n, slid, b: [n, ...cur] }); cur = []; while (pend.length > 90) pend.shift(); }
    say({ n: ++since, v: r2(shown), h: hold, pz: net.paused ? 1 : 0, ag: again, b: pend.slice(-KEEP).map(q => q.b) });
  }
  function look(dt) { // put the board as it was a moment ago, except your own man, who is where your thumb has already sent him
    if (!buf.length) return false; const t = now() + off - late; shown = t; let i = buf.length - 1; while (i > 0 && buf[i - 1].t > t) i--;
    const b = buf[i], a = buf[i - 1] && buf[i].t > t ? buf[i - 1] : b, jump = a.gm !== b.gm || a.ph === 1 !== (b.ph === 1) && b.ph === 1, k = a === b || jump ? 1 : num((t - a.t) / (b.t - a.t), 0, 1, 1), at = (p, q) => p + (q - p) * k;
    for (let j = 0; j < 12; j++) { const f = g.figs[j], h = flip(j), len = f.path.len; f.s = num(at(a.s[h], b.s[h]), 0, len); f.a = at(a.a[h], b.a[h]) - Math.PI; [f.x, f.z] = f.path.at(f.s); f.rel = null; f.hot = b.hot >> h & 1 ? g.now + 1 : 0; }
    g.figs[0].spread = num(b.sp?.[1], 0, 1); g.figs[6].spread = num(b.sp?.[0], 0, 1);
    P.x = -at(a.p[0], b.p[0]); P.z = -at(a.p[1], b.p[1]); P.y = num(at(a.p[2], b.p[2]), 0, 80); P.vx = -b.p[3]; P.vz = -b.p[4];
    const man = q => { const n = flip(num(q, -1, 11, -1) | 0); return n < 0 ? null : g.figs[n]; };
    const before = g.phase; g.phase = PHASES[b.ph]; game = num(b.gm, 1, 1e6, 1); g.owner = man(b.o); if (g.owner && b.rl) g.owner.rel = { shot: b.rl === 2, t: 0 }; const to = man(b.to); g.pass = to ? { to } : null; g.shot = b.sh < 0 ? null : { team: b.sh ? 0 : 1 };
    g.threat = num(b.th, 0, 1); const w = b.wi && man(b.wi[0]); g.winning = w ? { f: w, k: num(b.wi[1], 0, 1) } : null; g.pick = [man(b.ac?.[1]), man(b.ac?.[0])];
    if (Array.isArray(b.sc)) g.score = [num(b.sc[1], 0, 99) | 0, num(b.sc[0], 0, 99) | 0]; g.scorer = b.sr < 0 ? -1 : b.sr ? 0 : 1; g.long = b.lo === 0 ? 1 : b.lo === 1 ? 0 : -1; g.winner = b.w < 0 ? -1 : b.w ? 0 : 1;
    if (Array.isArray(b.st)) Object.keys(g.stats).forEach((q, n) => { g.stats[q] = [num(b.st[n * 2 + 1], 0, 1e5), num(b.st[n * 2], 0, 1e5)]; });
    g.now += dt; g.clock += dt;
    // Your own man: add what your thumb has done that this picture doesn't show yet.
    const own = g.pick[0]; let want = 0; if (own && g.phase === 'play') { for (const q of pend) if (q.n > b.k) want += q.slid.get(own.id) || 0; for (const c of cur) if (c[0] === 'p' && c[1] === own.id) want += c[2]; }
    if (shiftMan !== own) { shiftMan = own; shift = 0; } shift += (num(want, -24, 24) - shift) * (1 - Math.exp(-26 * dt));
    if (own && Math.abs(shift) > 0.01) { const [ox, oz] = [own.x, own.z]; own.s = num(own.s + shift, 0, own.path.len); [own.x, own.z] = own.path.at(own.s); if (g.owner === own) { P.x += own.x - ox; P.z += own.z - oz; } }
    const list = Array.isArray(b.ev) ? b.ev : []; for (const q of list) if (Array.isArray(q) && q[0] > evs && q[3] <= t + 0.02) { evs = q[0]; if (EVENTS.has(q[1]) && t - q[3] < 0.6 && q[1] !== 'over') happened(q[1], turned(q[1], q[2])); }
    return before;
  }

  let wait = 0;
  Object.defineProperties(net, Object.getOwnPropertyDescriptors({ // not Object.assign: that would freeze the getters
    // Once a frame. Hold: the man under the thumb, or -1.
    tick(dt, hold = -1) { if (over) return; wait -= dt; if (wait <= 0) { wait = Math.max(wait + RATE, 0); if (host) show(); else send(hold); } },
    look, get ready() { return host || buf.length > 0; }, get phase() { return buf.length ? PHASES[buf[buf.length - 1].ph] : 'ready'; }, get latest() { return buf.length ? num(buf[buf.length - 1].gm, 1, 1e6, 1) : 1; },
    again() { again = game; }, get wantsAgain() { return again === game; }, get bothAgain() { return again === game && net.far.again === game; },
    next() { game++; }, // host: a new match with the same friend
    end() { if (over) return; over = true; for (let i = 0; i < 4; i++) setTimeout(() => say({ bye: 1, n: ++since }), i * 250); // said a few times, in case it gets lost
      offPeers(); g.held.delete(held); g.lag[0] = g.lag[1] = 0; Object.assign(g, real); for (const f of g.figs) f.rel = null; setTimeout(() => link.leave().catch(() => {}), 1500); },
  }));
  return net;
}
