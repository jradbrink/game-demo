// Rules and physics of the rod hockey board. No drawing in here.
// Units are centimetres and seconds. x runs across the board, z along it.
// Team 0 sits at +z and attacks towards -z. Team 1 is the same, turned half a turn.
// Angles turn around the vertical: 0 faces -z, positive is anticlockwise from above.

export const W = 48, L = 90, CORNER = 14;
export const GOAL_Z = 33, GOAL_HALF = 5.6, GOAL_DEPTH = 3.6;
export const PUCK_R = 1.15;
export const SIZE = 1.18; // players are drawn, and hit, this much larger than their model
const BODY_R = 1.15 * SIZE, STICK_R = 0.35 * SIZE, POST_R = 0.28;
const STEP = 1 / 480;
const MAX_PUCK = 230;
const POCKET = 3.15 * SIZE; // where a carried puck sits, straight ahead of the peg

const arc = (cx, cz, r, a0, a1, n = 14) =>
  Array.from({ length: n + 1 }, (_, i) => {
    const a = a0 + (a1 - a0) * i / n;
    return [cx + r * Math.cos(a), cz + r * Math.sin(a)];
  });

// a smooth line through a few points
const bend = (p, n = 6) => p.slice(0, -1).flatMap((b, i) => {
  const a = p[i - 1] || b, c = p[i + 1], d = p[i + 2] || c;
  return Array.from({ length: n }, (_, k) => { const t = k / n, f = j => 0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t ** 3); return [f(0), f(1)]; });
}).concat([p[p.length - 1]]);

// Each slot runs from the player's own end to the far end.
const SLOTS = [
  { name: 'Goalie', goalie: true, pts: Array.from({ length: 13 }, (_, i) => { const x = -4.4 + i * 8.8 / 12; return [x, 31.4 - 1.3 * (1 - (x / 4.4) ** 2)]; }), home: 0.5 },
  { name: 'Left defence', pts: [[-12.2, 31], [-12.2, -6]], home: 0.3 },
  { name: 'Right defence', pts: [[7.6, 28], [7.6, -8]], home: 0.3 },
  { name: 'Centre', pts: [[3, 15], [3, -25]], home: 0.27 },
  { name: 'Left wing', pts: [[-20, 12], [-20, -30.5], ...arc(-10, -30.5, 10, Math.PI, Math.PI * 1.5), [-1, -40.5]], home: 0.2 },
  { name: 'Right wing', pts: [[16.2, 10], ...bend([[16.2, -8], [16.9, -16], [18.2, -23], [18.3, -29], [16.4, -34.4], [12.8, -38.2], [9, -39.8]])], home: 0.2 },
];

function makePath(pts) {
  const d = [0];
  for (let i = 1; i < pts.length; i++) d.push(d[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const len = d[d.length - 1];
  const seg = s => { let i = 1; while (i < d.length - 1 && d[i] < s) i++; return i; };
  return {
    pts, len,
    at(s) {
      const i = seg(s), t = (s - d[i - 1]) / (d[i] - d[i - 1]);
      return [pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * t, pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * t];
    },
    dir(s) {
      const i = seg(s), l = d[i] - d[i - 1];
      return [(pts[i][0] - pts[i - 1][0]) / l, (pts[i][1] - pts[i - 1][1]) / l];
    },
    near(x, z) {
      let best = 1e9, bs = 0;
      for (let i = 1; i < pts.length; i++) {
        const ax = pts[i - 1][0], az = pts[i - 1][1], bx = pts[i][0] - ax, bz = pts[i][1] - az;
        const t = Math.max(0, Math.min(1, ((x - ax) * bx + (z - az) * bz) / (bx * bx + bz * bz)));
        const q = Math.hypot(ax + bx * t - x, az + bz * t - z);
        if (q < best) { best = q; bs = d[i - 1] + t * Math.sqrt(bx * bx + bz * bz); }
      }
      return { s: bs, dist: best };
    },
  };
}

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const wrap = a => { a = (a + Math.PI) % (Math.PI * 2); return (a < 0 ? a + Math.PI * 2 : a) - Math.PI; };

// slide: how fast hands move. think: pause before acting. poke: rest between tries to win the puck.
// pass, shot: puck speed. miss: aiming error at the goal, in cm. eye: how often he sees the open corner.
// snap: how often he shoots a pass first time. wait: how good a chance he holds out for.
// The goalie: goalie: how fast he slides. lag: how late he follows the puck. react: time to see a shot. dive: speed of a save. sway: how far off his spot he drifts, in cm. reads: how often he sees a pass coming.
export const LEVELS = {
  easy: { slide: 26, think: 0.62, miss: 2.6, poke: 1.7, pass: 52, shot: 138, eye: 0.5, snap: 0.15, wait: 0.12, goalie: 7, lag: 0.38, react: 0.28, dive: 20, sway: 1.8, reads: 0.12 },
  medium: { slide: 33, think: 0.52, miss: 2.3, poke: 1.25, pass: 60, shot: 150, eye: 0.7, snap: 0.4, wait: 0.2, goalie: 9, lag: 0.24, react: 0.16, dive: 43, sway: 1.4, reads: 0.25 },
  hard: { slide: 44, think: 0.45, miss: 1.3, poke: 0.9, pass: 68, shot: 184, eye: 1, snap: 0.6, wait: 0.1, goalie: 16, lag: 0.12, react: 0.113, dive: 68, sway: 0.95, reads: 0.7 },
};
export const mix = (a, b, k) => Object.fromEntries(Object.keys(a).map(q => [q, a[q] + (b[q] - a[q]) * k]));
// How a team plays, on top of any strength. plans: the attacks they use. times: multiplies a number of the strength, set: replaces it.
// trigger: shoots at once from this far out. from: who may shoot. like: who gets the pass. sit: waits in his own end, this far up. swarm: everyone near the puck goes for it.
// attack, defend: where the men stand (see ATTACK below). Each has something to fear and something to use against them, and they are about as hard to beat.
export const STYLES = {
  passers: { plans: ['cross', 'cross', 'wide'], times: { think: 0.6, wait: 2, react: 1.2, dive: 0.8, lag: 1.2, miss: 1.2 }, set: { build: 4, snap: 0.9 } },
  shooters: { plans: ['direct'], times: { think: 0.6, shot: 1.05, miss: 1.7, react: 1.05, dive: 0.95 }, set: { build: 0, snap: 0.3, trigger: 44 } },
  wall: { plans: ['cross', 'drive', 'wide'], times: { goalie: 1.1, lag: 0.92, react: 0.95, dive: 1.04, sway: 0.8, reads: 1.1, think: 0.85, miss: 1.35, slide: 1.1 }, set: { sit: 2 }, attack: [0.5, 0.2, 0.18, 0.86, 0.4, 0.62], defend: [0.5, 0.05, 0.05, 0.04, 0.04, 0.04] },
  wings: { plans: ['wide'], times: { miss: 1.3, think: 0.9, slide: 1.05, react: 1.08, dive: 0.92 }, set: { rim: 1, snap: 0.9, from: [0, 0, 0, 0.1, 1, 1], like: [0, -0.1, -0.1, -0.5, 0.6, 0.6] }, attack: [0.5, 0.5, 0.45, 0.42, 0.62, 0.74], defend: [0.5, 0.22, 0.22, 0.2, 0.3, 0.32] },
  crashers: { plans: ['drive'], times: { poke: 0.35, slide: 1.2, miss: 1.5, react: 1.28, dive: 0.72, lag: 1.4 }, set: { win: 0.55, swarm: 1, from: [0, 0.1, 0.1, 1, 0.5, 0.5], like: [0, 0, 0, 0.5, 0, 0] }, attack: [0.5, 0.9, 0.85, 0.95, 0.62, 0.68], defend: [0.5, 0.42, 0.4, 0.55, 0.34, 0.34] },
  bombers: { plans: ['point'], times: { shot: 1.08, miss: 1.12, react: 1.05, dive: 0.95 }, set: { build: 1, bomb: 0.9, from: [0, 1, 1, 0.35, 0.15, 0.15], like: [0, 0.8, 0.8, 0, -0.1, -0.1] }, attack: [0.5, 0.98, 0.95, 0.9, 0.5, 0.56] },
};
export function styled(level, name) {
  const y = STYLES[name]; if (!y) return level;
  const b = { ...level, ...y.set, plans: y.plans, attack: y.attack, defend: y.defend, mate: level.goalie }; for (const k in y.times) b[k] = level[k] * y.times[k]; return b;
}
const MATE = { ...LEVELS.medium, goalie: 12.4, lag: 0.173, react: 0.131, dive: 53, sway: 1.06, reads: 0.41 }; // your own goalie against hard: a bit better than medium's, however good theirs gets
// Winning the puck, in seconds with the stick on it. win: the computer needs this long. grip: the computer keeps it this long against you.
// win is never under 0.55: a thumb needs about 0.35 to notice the warning and flick.
// quick: how much longer a shot first time takes him to see. cut: how far off a person's pass a man standing in its way can reach.
for (const l of Object.values(LEVELS)) Object.assign(l, { quick: 1.2, cut: 0.75, hold: 0, build: 0 });
Object.assign(LEVELS.easy, { rim: 0.25, win: 0.65, grip: 0.7, jab: 0.75 }); Object.assign(LEVELS.medium, { rim: 0.45, win: 0.62, grip: 0.5, jab: 0.7 }); // Hard is clever rather than hurried: he passes until there is a good chance, and the goalies keep the puck instead of spilling it.
Object.assign(LEVELS.hard, { hold: 1, build: 2, quick: 0.92, cut: 1.05, rim: 0.6, win: 0.55, grip: 0.5, jab: 0.64 });
// jab: how much of the fight you win at once when a lunge (a tap) reaches the computer's puck.
const REACH = 7.2; const LUNGE = REACH + 1.4; // from his peg to a puck he can get his stick on
// A tap with the puck: a quick shot at the middle, weaker than a flick. first: tapped just as a pass arrives.
const TAP = { speed: 150, first: 150, early: 112, side: 2.8, wide: 2.6, time: 0.3, calm: 0.4, pause: 0.42 }; // calm, pause: after winning the puck, taps count again only once the tapping has stopped
const DUEL = 0.5; // person against person
// Online, one player sees everything g.lag seconds late. These even that out: longer peace after a catch, a slower fight for
// his puck, a quicker one when he goes for yours. Tuned with test/net.mjs until neither side had the edge.
const LATE = { calm: 1, keep: 1.5, win: 2 };
const TURN = 0.8; // how far round a goalie turns, about 45 degrees
// His own shot, the length of the board: a hard flick straight up at their goal. blind: how often their goalie doesn't see it start.
const LONG = { power: 0.7, off: 0.24, speed: 175, wide: 1.6, blind: 0.3, late: 0.5 };
const CALM = 0.35; // after a catch nobody can touch the puck for this long
// How far along his slot each man likes to stand (goalie, two defenders, centre, two wings).
const WINGS = { speed: 40, early: 44, lane: 3.3 };
const ATTACK = [0.5, 0.6, 0.55, 0.78, 0.52, 0.58], DEFEND = [0.5, 0.22, 0.22, 0.27, 0.18, 0.18];

// Round the boards: a flick at them from his own end that nobody is there for. The puck hugs the boards, round the corner
// if need be, and up to the wing on that side.
const RIM = { from: 6, speed: 112, power: 30, off: PUCK_R + 0.15, lane: 3.2, stop: 0.5 }; // stop: how often a man right beside the boards gets his stick on it
// Behind their net: a wing in their end flicks at the boards ahead of him, and the puck goes round behind the net and out to the centre.
const BEHIND = { from: 9, clear: GOAL_HALF + 2.5, pass: 0.4, seen: 0.85, cut: 0.8 }; // seen: how often their goalie follows it round and is there. cut: how far off their men reach it. pass: this close to a team-mate's direction, and the flick was for him
// A tip-in: a shot that goes by a man in front of the net can be turned by his stick. hard: a flick this hard from a defender is a shot, not a pass.
const TIP = { reach: 5, from: 13, odds: 0.6, hard: 0.7, keep: 0.95, fool: 0.13 }; // fool: how much later the goalie sees where it went
export const RIMS = RIM, TIPS = TIP, LONGS = LONG, TAPS = TAP; // for tuning in test/tap.mjs
export function createGame({ rand = Math.random, onEvent = () => {} } = {}) {
  const figs = [];
  for (let team = 0; team < 2; team++) SLOTS.forEach((c, i) => {
    const pts = team ? c.pts.map(([x, z]) => [-x, -z]) : c.pts, path = makePath(pts);
    figs.push({
      id: figs.length, team, i, name: c.name, goalie: !!c.goalie, path, home: c.home * path.len, face: team ? Math.PI : 0, up: team ? 1 : -1,
      s: 0, a: 0, vs: 0, w: 0, x: 0, z: 0, svx: 0, svz: 0, sw: 0,
      look: 0, pendSlide: 0, spin: null, rel: null, cool: 0, grab: 0, v: 0, hand: 0, calm: 0, rest: 0, tired: 0, lunge: 0, press: false, ai: { t: 0, rest: 0, hold: 0, off: 0 },
    });
  });
  const g = {
    figs, puck: { x: 0, z: 0, vx: 0, vz: 0, y: 0, vy: 0 },
    owner: null, pass: null, shot: null, queued: null,
    score: [0, 0], target: 5, phase: 'ready', timer: 0, stuck: 0, spot: [0, 0], locked: 0, nook: [0, 0], winner: -1, threat: 0, winning: null, lag: [0, 0], clock: 0, since: [0, 0],
    brains: [null, LEVELS.medium], now: 0, snap: null, moves: 0, got: 0, plan: ['', ''], held: new Set(), pick: [null, null],
    stats: { pass: [0, 0], caught: [0, 0], shot: [0, 0], steal: [0, 0], time: [0, 0] }, scorer: -1, long: -1,
  };
  const P = g.puck;
  const mates = f => figs.filter(q => q.team === f.team && q !== f);
  const angleTo = (f, x, z) => Math.atan2(f.x - x, f.z - z);
  const gap = (px, pz, ax, az, bx, bz) => { // distance from a point to a line between two points
    const ex = bx - ax, ez = bz - az, t = clamp(((px - ax) * ex + (pz - az) * ez) / (ex * ex + ez * ez || 1), 0, 1);
    return Math.hypot(ax + ex * t - px, az + ez * t - pz);
  };

  const net = (ax, az, bx, bz) => { // would a puck sent along this line hit a net?
    for (let k = 0; k <= 40; k++) { const x = ax + (bx - ax) * k / 40, z = Math.abs(az + (bz - az) * k / 40); if (Math.abs(x) < GOAL_HALF + 1.6 && z > GOAL_Z - 0.5 && z < GOAL_Z + GOAL_DEPTH + 1.5) return true; }
    return false;
  };

  function place(f) { const [x, z] = f.path.at(f.s); f.x = x; f.z = z; }
  function reset(f) { f.s = f.home; f.a = f.face; f.vs = f.w = f.pendSlide = f.cool = f.grab = f.v = f.hand = f.calm = f.rest = f.tired = f.lunge = f.look = f.spread = f.hot = f.deaf = 0; f.jab = false; f.spin = f.rel = null; f.press = false; f.ai = { t: 0, rest: 0, hold: 0, off: 0 }; place(f); }
  figs.forEach(reset);
  const letGo = () => { g.threat = 0; g.winning = null; g.owner = g.pass = g.shot = null; for (const f of figs) f.rel = null; };

  g.faceoff = () => {
    g.phase = 'drop'; g.timer = 0.7; g.stuck = g.locked = 0; g.spot = [0, 0]; g.nook = [0, 0]; g.queued = g.snap = null; letGo();
    Object.assign(P, { x: 0, z: 0, vx: 0, vz: 0, y: 14, vy: 0 });
  };
  g.start = () => { g.score = [0, 0]; g.winner = -1; for (const k in g.stats) g.stats[k] = [0, 0]; figs.forEach(reset); g.faceoff(); };

  // ---------- what a hand can do ----------
  // Sliding. While a pass is on its way the receiver goes to meet it himself, so a stray thumb only nudges him.
  // With the puck he slows down beside the goal, or a brisk slide carries him past the place to shoot from and in behind the net.
  g.push = (f, cm) => { if (Math.abs(cm) > 0.02) f.hand = 0.45; if (g.owner === f && cm > 0) cm *= 1 - 0.65 * clamp((f.z * f.up - 16) / 8, 0, 1); f.pendSlide = clamp(f.pendSlide + cm * (g.pass?.to === f ? 0.3 : 1), -24, 24); };
  // A tap: he throws himself along his slot at the puck and jabs at it. A hit wins a good part of the fight at once, and
  // taps add up. A miss leaves him off balance for a moment. If his slot can't reach the puck, the man whose slot can goes.
  g.poke = f => {
    const own = g.owner || g.pass?.to; if (g.phase !== 'play' || own?.team === f.team) return false;
    const [x, z] = play(), far = q => { const n = q.path.near(x, z); return Math.max(0, n.dist - LUNGE + 0.6) * 9 + Math.abs(n.s - q.s); };
    if (f.goalie || f.path.near(x, z).dist > LUNGE - 0.6) f = figs.filter(q => q.team === f.team && !q.goalie).reduce((a, q) => far(q) < far(a) ? q : a);
    if (f.rest > 0 || f.tired > 0) return false;
    f.rest = 0.24; f.lunge = 0.36; f.jab = false; f.spin = null; if (g.pick[f.team] !== f) { g.pick[f.team] = f; g.since[f.team] = g.clock; }
    onEvent('lunge', f.id); return true;
  };
  // Where the play is: the puck, or the man a pass is going to.
  const play = () => g.pass ? [g.pass.to.x, g.pass.to.z] : g.owner ? [P.x, P.z] : [P.x + P.vx * 0.15, P.z + P.vz * 0.15];
  // The man this team is playing with: whoever has the puck, is about to get it, or is nearest to it.
  // He stays the man until another is clearly better placed, so control never flickers between two.
  g.active = team => {
    const own = g.owner?.team === team ? g.owner : g.pass?.to.team === team ? g.pass.to : null, now = g.pick[team];
    if (own) { if (own !== now) g.since[team] = g.clock; return g.pick[team] = own; }
    if (g.phase === 'goal' && now) return now; // nobody new once it is in
    const [x, z] = play(), reach = g.owner || g.pass ? REACH : 4.8, cost = f => { const n = f.path.near(x, z); return n.dist + Math.abs(n.s - f.s) * 0.3 + Math.max(0, n.dist - reach) * 2; };
    let best = null, bd = 1e9; for (const f of figs) if (f.team === team && !f.goalie) { const d = cost(f); if (d < bd) { bd = d; best = f; } }
    if (now && !now.goalie && now !== best) {
      // A loose puck close in front of your man is still his, even a little past the end of his slot: a rebound he has just struck
      // must not hand the thumb to a wing on the far side.
      const away = f => Math.hypot(P.x - f.x, P.z - f.z);
      if (!g.brains[team] && !g.owner && !g.pass && away(now) < 13 && away(best) > away(now) * 1.5 && Math.hypot(P.vx, P.vz) > 12) return now;
      const lost = now.path.near(x, z).dist > reach, held = g.clock - g.since[team];
      if (g.shot || held < (lost ? 0.5 : 0.7) || cost(now) - bd < (lost ? 2 : now.hand > 0 ? 9 : 5)) return now;
    }
    if (best !== now) g.since[team] = g.clock;
    return g.pick[team] = best;
  };
  function send(f, x, z, speed, to, shot) { f.spin = null; f.rel = { x, z, speed, to, shot, t: 0 }; }
  const passSpeed = (f, to, power) => (64 + Math.hypot(to.x - f.x, to.z - f.z) * 0.75) * (0.94 + 0.2 * power); // longer passes go harder, so they all arrive crisp
  // Where a pass meets a man on the move: a little further along his slot.
  function meet(f, to, speed) {
    const t = Math.hypot(to.x - f.x, to.z - f.z) / speed, s = clamp(to.s + clamp(to.vs * t * 0.7, -7, 7), 0, to.path.len), [x, z] = to.path.at(s);
    return net(f.x, f.z, x, z) ? { s: to.s, x: to.x, z: to.z } : { s, x, z };
  }
  g.passTo = (f, to, speed = passSpeed(f, to, 0.5)) => { const m = meet(f, to, speed); send(f, m.x, m.z, speed, to, false); };
  g.shootAt = (f, x, speed) => { send(f, clamp(x, -GOAL_HALF - 3, GOAL_HALF + 3), f.up * GOAL_Z, speed, null, true); f.rel.quick = !!(g.quick || g.now < f.hot); };

  // A flick: (dx, dz) is its direction on the ice, power runs from 0 to 1.
  g.flick = (f, dx, dz, power) => {
    if (g.phase !== 'play') return null;
    // The pass is on its way (or about to leave): this flick is for the man who gets it, first time.
    const next = g.owner === f ? f.rel?.to : g.pass?.to === f ? f : null;
    if (next) { g.queued = { f: next, dx, dz, power, t: 1.3 }; return 'queued'; }
    if (g.owner !== f) { g.poke(f); return 'poke'; }
    const r = g.read(f, dx, dz, power);
    if (r.kind === 'shot' && f.goalie) { g.shootAt(f, r.x + (rand() + rand() - 1) * LONG.wide, LONG.speed + 60 * power); f.rel.quick = false; }
    else if (r.kind === 'shot') g.shootAt(f, r.x, (130 + 85 * power) * (g.quick || g.now < f.hot ? 1.15 : 1)); // a one-timer goes harder
    else if (r.kind === 'pass') g.passTo(f, r.to, passSpeed(f, r.to, power));
    else if (r.kind === 'rim') g.rimTo(f, r, power);
    else send(f, r.x, r.z, 80 + 80 * power, null, false);
    return r.kind;
  };
  // A tap: go for it. Without the puck he lunges, with it he shoots, and if a pass is coming he shoots first time.
  g.tap = f => {
    if (g.phase !== 'play') return null;
    const next = g.owner === f ? f.rel?.to : g.pass?.to === f ? f : null; if (next) { g.queued = { f: next, tap: g.now, t: 1.3 }; return 'queued'; }
    if (g.owner !== f) { g.poke(f); return 'poke'; } if (f.rel) return null;
    if (g.now < f.deaf) { f.deaf = Math.max(f.deaf, g.now + TAP.pause); return null; } // still tapping from the fight for it
    return strikeTap(f, g.now < f.hot);
  };
  function strikeTap(f, first, early) { // early: he tapped long before the pass came, so it is a hurried one
    const m = !f.goalie && mouth(f); if (m) { const k = figs[f.team ? 0 : 6]; /* a little to the side he leaves open, not into the corner */ g.shootAt(f, clamp((early ? 0 : k.x > 0 ? -TAP.side : TAP.side) * (first ? 0.6 : 1) + (rand() + rand() - 1) * TAP.wide, ...m), first ? TAP.first * 1.15 : early ? TAP.early : TAP.speed); f.rel.quick = first; return 'shot'; }
    let to = null, bs = -1e9; for (const q of mates(f)) { // a goalie can't shoot, nor can a man beside the net: to whoever is free
      if (q.goalie || net(f.x, f.z, q.x, q.z)) continue; const near = Math.min(...figs.map(o => o.team === f.team ? 9 : gap(o.x, o.z, f.x, f.z, q.x, q.z))), s = Math.min(near, 5) + (q.z - f.z) * f.up * 0.03; if (s > bs) { bs = s; to = q; }
    }
    if (!to) return g.flick(f, -f.x, f.up * 20, 0.4); g.passTo(f, to); return 'pass';
  }
  // The part of the goal a man can hit from where he stands: from the side, the near post is in the way.
  function mouth(f) {
    const z = f.up * GOAL_Z, m = GOAL_HALF - 1.45, near = Math.sign(f.x) * GOAL_HALF; if ((z - f.z) * f.up < 2) return null;
    let e = Math.sign(f.x) * m; while (gap(near, z, f.x, f.z, e + (e - f.x) * 0.2, z + (z - f.z) * 0.2) < 1.4) if (Math.abs(e -= Math.sign(f.x) * 0.3) > m) return null;
    return f.x > 0 ? [-m, e] : f.x < 0 ? [e, m] : [-m, m];
  }
  // How open the goal is for f: the better corner, and roughly how often a hard shot there goes in.
  // The goalie covers a strip of ice, and reaches a bit further if the shot gives him time.
  function look(f, speed = 180, kx) {
    const m = mouth(f), k = figs[f.team ? 0 : 6], d = (f.up * GOAL_Z - f.z) * f.up; if (!m || d > 60) return { p: 0, x: 0 };
    const b = nerve(k), mid = kx ?? k.x, flat = (f.up * GOAL_Z - k.z) * f.up, t = Math.hypot(f.x, d) / speed;
    let p = 0, best = 0;
    for (const x of m) {
      const at = f.x + (x - f.x) * (1 - flat / d), open = Math.abs(at - mid) * d / Math.hypot(f.x - x, d) - cover(k, speed) - Math.max(0, t - b.react) * b.dive;
      const q = 1 / (1 + Math.exp(-(open + 0.2) / 0.6)) * 0.8 ** figs.filter(o => o.team !== f.team && !o.goalie && gap(o.x, o.z, f.x, f.z, x, f.up * GOAL_Z) < 2.4).length;
      if (q > p) { p = q; best = x; }
    }
    return { p, x: best };
  }
  // Is this wing free, and somewhere worth a pass from the man with the puck? Shown on the ice.
  g.free = f => {
    const own = g.owner; if (!own || own === f || own.team !== f.team || own.goalie || f.i < 4 || g.phase !== 'play' || own.rel) return false;
    const up = f.z * f.up; if (up < 7 || up > GOAL_Z - 3 || net(own.x, own.z, f.x, f.z)) return false;
    return figs.every(o => o.team === f.team || o.goalie || gap(o.x, o.z, own.x, own.z, f.x, f.z) > WINGS.lane);
  };
  g.chance = f => look(f).p; // 0..1, how good a shot from here is right now

  // The way round the boards from f to the wing on one side (-1 left, 1 right): out to the boards, along them, and off them to his stick.
  function rim(f, side, dx = side, dz = -f.up * 0.5) {
    const to = figs.find(q => q.team === f.team && q.i > 3 && Math.sign(q.path.pts[0][0]) === side); if (!to) return null;
    const s = clamp(to.s + clamp(to.vs * 0.5, -6, 6), 0, to.path.near(to.path.pts[0][0], f.up * 8).s), [tx, tz] = to.path.at(s), hx = W / 2 - RIM.off, hz = L / 2 - RIM.off, r = CORNER - RIM.off, cx = W / 2 - CORNER, cz = L / 2 - CORNER, own = -f.up;
    // The boards on that side as one line, from behind his own net to just before the wing. b: how far along a point is.
    const line = []; for (let x = 0; x < cx; x += 1.5) line.push([side * x, own * hz]); for (let k = 0; k <= 12; k++) { const a = Math.PI / 2 * k / 12; line.push([side * (cx + r * Math.sin(a)), own * (cz + r * Math.cos(a))]); }
    const off = own * tz + 9; for (let z = cz - 2; z > off; z -= 2) line.push([side * hx, own * z]); line.push([side * hx, own * off]);
    // Where his flick meets them, turned aside from his own net if it is in the way.
    const px = f.x + Math.sin(angleTo(f, f.x + dx, f.z + dz)) * -POCKET, pz = f.z - Math.cos(angleTo(f, f.x + dx, f.z + dz)) * POCKET, l = Math.hypot(dx, dz) || 1; let hit = -1, best = 1e9;
    for (let i = 0; i < line.length - 1; i++) { const [x, z] = line[i], ex = x - f.x, ez = z - f.z, a = Math.acos(clamp((ex * dx + ez * dz) / l / (Math.hypot(ex, ez) || 1), -1, 1)); if (a < best && !net(px, pz, x, z) && !net(f.x, f.z, x, z)) { best = a; hit = i; } }
    return hit < 0 ? null : { kind: 'rim', to, x: tx, z: tz, s, way: [...line.slice(hit), [tx, tz]] };
  }
  // The way from a wing up the boards, round behind their net and out on the far side, to the centre in front (or else the other wing).
  function behind(f, dx, dz) {
    const up = f.up, side = Math.sign(f.path.pts[0][0]), hx = W / 2 - RIM.off, hz = L / 2 - RIM.off, r = CORNER - RIM.off, cx = W / 2 - CORNER, cz = L / 2 - CORNER, past = f.z * up > GOAL_Z - 1;
    const arc = (q, k) => { const a = Math.PI / 2 * k / 12; return [q * (cx + r * Math.sin(a)), up * (cz + r * Math.cos(a))]; };
    const line = []; if (!past) for (let z = Math.max(0, f.z * up - 4); z < cz; z += 2) line.push([side * hx, up * z]);
    for (let k = 12; k >= 0; k--) line.push(arc(side, k)); for (let x = cx - 1.5; x > -cx; x -= 1.5) line.push([side * x, up * hz]); const back = line.length; for (let k = 0; k <= 9; k++) line.push(arc(-side, k));
    const l = Math.hypot(dx, dz) || 1; let hit = -1, best = 1e9;
    for (let i = 0; i < back; i++) { const [x, z] = line[i], ex = x - f.x, ez = z - f.z, a = Math.acos(clamp((ex * dx + ez * dz) / l / (Math.hypot(ex, ez) || 1), -1, 1)); if (a < best && x * side > (past ? -cx : 0) && !net(f.x, f.z, x, z)) { best = a; hit = i; } }
    if (hit < 0) return null;
    for (const to of [figs[f.team * 6 + 3], figs.find(q => q.team === f.team && q.i > 3 && q !== f)]) {
      const s = to.path.near(to.x, up * clamp(to.z * up + 3, 13, to.i === 3 ? 23 : 26)).s, [tx, tz] = to.path.at(clamp(s, to.s - 14, to.s + 14));
      if (tz * up < 6) continue;
      for (let i = Math.max(hit + 1, back - 14); i < line.length; i++) if (line[i][0] * -side > GOAL_HALF && gap(-side * GOAL_HALF, up * GOAL_Z, ...line[i], tx, tz) > 2.6 && gap(-side * GOAL_HALF, up * (GOAL_Z + GOAL_DEPTH), ...line[i], tx, tz) > 2.6 && !net(...line[i], tx, tz)) return { kind: 'rim', behind: true, to, x: tx, z: tz, s: to.path.near(tx, tz).s, way: [...line.slice(hit, i + 1), [tx, tz]] };
    }
    return null;
  }
  g.rimTo = (f, r, power = 0.5) => { send(f, ...r.way[0], RIM.speed + RIM.power * power, r.to, false); f.rel.way = r.way; f.rel.s = r.s; f.rel.behind = r.behind; };

  // What a flick in this direction would do. Every target has a cost: how far off the flick is, plus how poor a choice it would be.
  g.read = (f, dx, dz, power = 0.5) => {
    const want = Math.atan2(-dx, -dz), off = (x, z) => Math.abs(wrap(angleTo(f, x, z) - want));
    if (f.goalie && power >= LONG.power && off(0, f.up * GOAL_Z) < LONG.off) return { kind: 'shot', x: clamp((f.x + dx / dz * (f.up * GOAL_Z - f.z)) * 0.4, 1.45 - GOAL_HALF, GOAL_HALF - 1.45), z: f.up * GOAL_Z };
    let kind = 'clear', cost = 1.1, x = 0, z = 0, to = null, aside = 9;
    for (const q of mates(f)) {
      if (q.goalie || net(f.x, f.z, q.x, q.z)) continue; // never into a net
      const a = off(q.x, q.z), d = Math.hypot(q.x - f.x, q.z - f.z); if (a > 1.05) continue; aside = Math.min(aside, a); // wide, since a puck sent to nobody is no use to anyone
      const near = Math.min(...figs.map(o => o.team === f.team ? 9 : gap(o.x, o.z, f.x, f.z, q.x, q.z)));
      const c = a + clamp((3.4 - near) / 1.6, 0, 1) * 0.25 + d * 0.002 + (d < 7 ? 0.12 : 0);
      if (c < cost) { cost = c; kind = 'pass'; to = q; }
    }
    // At the boards beside or behind their net, from a wing: round behind it.
    if (f.i > 3 && f.z * f.up > BEHIND.from && aside > BEHIND.pass) {
      const past = f.z * f.up > GOAL_Z - 1, side = Math.sign(f.path.pts[0][0]), k = (f.up * (L / 2) - f.z) / (dz || 1e-6), ex = f.x + dx * k;
      if (past ? dx * side < 0 && dz * f.up > -0.35 * Math.abs(dx) : dz * f.up > 0 && Math.abs(dx) < Math.abs(dz) * 1.2 && ex * side > BEHIND.clear) { const r = behind(f, dx, dz); if (r) return r; }
    }
    // At the goal? A wide mouth: a flick just outside a post goes in by that post.
    const gz = f.up * GOAL_Z, m = !f.goalie && mouth(f);
    if (m) {
      const h = GOAL_HALF - 1.45; let gx = dz * f.up > 0.05 ? f.x + dx / dz * (gz - f.z) : Math.sign(dx) * 99;
      gx = clamp(gx, -h, h) / h; gx = clamp(Math.sign(gx) * Math.abs(gx) ** 0.7 * h, ...m); // nobody means the goalie's chest: lean towards the corners
      const far = Math.hypot(gx - f.x, gz - f.z), a = off(gx, gz), first = g.quick || g.pass?.to === f; // a flick at a pass on its way is usually a shot
      // From far out, or a poor angle, a man that way is probably the one you mean.
      const c = a + Math.max(0, far - 26) * 0.014 + Math.max(0, Math.abs(f.x) / Math.abs(gz - f.z) - 1.3) * 0.15 - (far < 30 ? 0.06 : 0) - (first ? 0.08 : 0) - (f.i < 3 && f.z * f.up > -2 && power >= TIP.hard ? 0.45 : 0); // a hard one from a defender is meant for the net, where somebody may tip it
      if (a < 0.55 && far < 62 && c < cost && (far < 44 || kind === 'clear')) return { kind: 'shot', x: gx, z: gz };
    }
    if (to) { const p = meet(f, to, passSpeed(f, to, 0.5)); return { kind, to, x: p.x, z: p.z }; }
    if (f.i < 3 && f.z * -f.up > RIM.from) { const r = rim(f, Math.sign(dx) || 1, dx, dz); if (r) return r; }
    // Nobody there: knock it that way, but turn it aside rather than at a net.
    for (let k = 0; k < 40; k++) { const a = want + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.08; x = f.x - Math.sin(a) * 40; z = f.z - Math.cos(a) * 40; if (!net(f.x, f.z, x, z)) break; }
    return { kind, x, z };
  };

  // ---------- turning and moving ----------
  const turn = (f, a, v) => { f.w = clamp(wrap(a - f.a) * 16, -v, v); };
  const go = (f, s, v) => { f.vs = clamp((clamp(s, 0, f.path.len) - f.s) * 12, -v, v); };
  function lean(f) { // under pressure he turns the puck away from the other man
    const o = g.winning?.f; if (!o) return 0; const [x, z] = f.path.dir(f.s);
    return -clamp(wrap(angleTo(f, o.x, o.z) - Math.atan2(-x, -z)) / 0.4, -1, 1) * 0.35 * Math.min(1, g.winning.k * 2.5) * clamp((7 - Math.hypot(P.x - o.x, P.z - o.z)) / 2, 0, 1);
  }
  // A goalie squares up to the puck he sees (a little late, like his feet), and shuts the post when it comes from the side.
  // f.look is for the eye only and comes on top of f.a: no rule reads it, so he stops exactly what he would without it.
  function watch(f) {
    if (f.ai.x === undefined || g.phase !== 'play' || g.owner === f) return 0;
    const a = wrap(angleTo(f, f.ai.x, f.ai.z) - f.face), d = Math.hypot(f.ai.x - f.x, f.ai.z - f.z);
    return clamp(Math.abs(a) > 2.4 ? 0 : a, -TURN, TURN) * clamp((62 - d) / 25, 0, 1);
  }
  function stance(f) { // which way he faces when nobody tells him otherwise
    if (f.rel) { turn(f, angleTo(f, f.rel.x, f.rel.z), 34); return; }
    if (g.owner === f) {
      if (f.grab > 0) { turn(f, angleTo(f, P.x, P.z), 34); return; }
      if (f.goalie) turn(f, f.face, 12); else { const [x, z] = f.path.dir(f.s); turn(f, Math.atan2(-x, -z) + lean(f), 20); }
      return;
    }
    const d = Math.hypot(P.x - f.x, P.z - f.z);
    if (g.pass?.to === f) turn(f, angleTo(f, P.x, P.z), 20);
    else if (f.lunge > 0) turn(f, angleTo(f, P.x, P.z) + Math.atan2(1.3 * SIZE, d), 34);
    else if (f.press && d < 9) turn(f, angleTo(f, P.x, P.z) + Math.atan2(1.3 * SIZE, d), 16); // stick to the puck
    else turn(f, f.face, 9);
  }
  function support(f, v) { // men without the puck drift to a useful spot
    const own = g.owner || g.pass?.to, k = !own ? 0.35 : own.team === f.team ? 1 : 0;
    const rush = !g.brains[f.team] && f.i > 3 && k === 1 && own.i > 0; if (rush) v = WINGS.speed; // your wings go with the attack at once, so there is somebody to pass to
    const depth = clamp((P.z * f.up + (rush ? WINGS.early : 30)) / 45, 0, 1) * k, len = f.path.len, at = g.brains[f.team]?.attack || ATTACK, df = g.brains[f.team]?.defend || DEFEND, base = (df[f.i] + (at[f.i] - df[f.i]) * depth) * len;
    if (k < 1) f.open = null;
    else if (!f.open || g.clock > f.open.next) { // look for a place nearby where a pass can reach him
      const [ox, oz] = [own.x, own.z]; let best = 1e9, s = base;
      for (let q = -18; q <= 18; q += 3) {
        const c = clamp(base + q, 1, len - 1), [x, z] = f.path.at(c); let cost = Math.abs(q) * 0.12 + Math.abs(c - f.s) * 0.08;
        for (const o of figs) if (o !== f && o !== own) {
          if (o.team !== f.team) cost += Math.max(0, 4 - gap(o.x, o.z, ox, oz, x, z)) * 2.5 + (o.goalie ? 0 : Math.max(0, 7 - Math.hypot(o.x - x, o.z - z)) * 0.25);
          else if (!o.goalie) cost += Math.max(0, 13 - Math.hypot(o.x - x, o.z - z)) * 0.3; // spread out
        }
        if (Math.hypot(ox - x, oz - z) < 12) cost += 2;
        if (net(ox, oz, x, z)) cost += 5;
        if (cost < best) { best = cost; s = c; }
      }
      f.open = { s, next: g.clock + 0.3 + f.i * 0.03 };
    }
    go(f, (f.open ? f.open.s : base) + Math.sin(g.clock * 1.9 + f.id * 2) * 0.8, v);
    // never through the puck
    if (!g.owner && Math.hypot(P.x - f.x, P.z - f.z) < 6 && f.path.near(P.x, P.z).dist < 2.6) f.vs = 0;
  }
  function goMeet(f) { // the receiver goes to the spot on his slot where the pass will cross it
    if (g.pass.way) { go(f, g.pass.s, 55); return; }
    let best = 1e9, s = f.s;
    for (let t = 0; t < 1.2; t += 0.04) {
      const q = (1 - Math.exp(-0.35 * t)) / 0.35, n = f.path.near(P.x + P.vx * q, P.z + P.vz * q), c = n.dist + Math.max(0, Math.abs(n.s - f.s) - 55 * t) + t * 3;
      if (c < best) { best = c; s = n.s; }
    }
    go(f, s, 55);
  }
  function track(f) { // your man follows the puck gently until your thumb says otherwise
    const [x, z] = play(), n = f.path.near(x, z);
    if (n.dist > 9) support(f, 20); else go(f, n.s, g.owner ? 17 : 30);
  }

  // ---------- computer hands ----------
  const inWay = (f, x, z, r) => figs.filter(o => o.team !== f.team && !o.goalie && gap(o.x, o.z, f.x, f.z, x, z) < r).length;
  const PLANS = ['cross', 'wide', 'drive', 'point', 'wide', 'direct']; // across the goal, out to a wing, skate in, back to a defender, shoot early
  // Where the goalie will have got to when a pass from f reaches q.
  const late = (f, q, speed) => { const k = figs[f.team ? 0 : 6], b = nerve(k), t = Math.hypot(q.x - f.x, q.z - f.z) / speed, to = spot(k, q.x, q.z), r = Math.max(0, t - b.lag) * b.goalie; return k.x + clamp(to - k.x, -r, r); };
  function pass(f, to, b, first) { g.passTo(f, to, b.pass + Math.hypot(to.x - f.x, to.z - f.z) * 0.6); g.snap = first ? { f: to, t: g.now + 1.5 } : null; }
  function strike(f, b) { // the computer aims at the corner it thinks is open, with a shaky hand
    const l = look(f, b.shot), m = mouth(f), x = !m || rand() < b.eye ? l.x : m[rand() < 0.5 ? 0 : 1];
    g.shootAt(f, x + (rand() + rand() - 1) * b.miss * 1.5, b.shot * (0.85 + rand() * 0.3) * (g.now < f.hot ? 1.15 : 1));
  }
  function withPuck(f, b, dt) {
    const ai = f.ai; ai.t -= dt; ai.hold += dt;
    if (f.rel) { f.vs = 0; return; }
    if (g.snap?.f === f) { const s = g.snap; g.snap = null; if (g.now < s.t && look(f, b.shot).p > (g.plan[f.team] === 'wide' ? 0.03 : 0.15)) { strike(f, b); return; } }
    if (!f.goalie) go(f, ai.s ?? f.s, b.slide * 0.8);
    if (ai.t > 0) return;
    if (!f.goalie && (f.z * f.up > GOAL_Z - 1)) { // behind their net: skate back out until there is a clear pass, then play it
      const open = mates(f).filter(q => !q.goalie && !net(f.x, f.z, q.x, q.z));
      if (open.length) { const w = q => inWay(f, q.x, q.z, 2.8) + Math.hypot(q.x, q.z - f.up * (GOAL_Z - 12)) / 60 + rand() * 0.3; pass(f, open.reduce((a, q) => w(q) < w(a) ? q : a), b, rand() < b.snap); }
      else { ai.s = Math.max(0, f.s - 5); ai.t = 0.12; }
      return;
    }
    // Every attack has a plan, so they don't all look the same.
    if (g.plan[f.team] === '') { const all = b.plans || PLANS; g.plan[f.team] = all[Math.floor(rand() * all.length)]; }
    const plan = g.plan[f.team], d = (f.up * GOAL_Z - f.z) * f.up, tired = ai.hold > 2.2;
    // The centre has the best spot, so he looks for the wings first; from the side a man shoots when he can.
    // build: how many passes he likes to see before a shot, unless the goal is wide open or the attack is getting old.
    const now = f.goalie || d > 48 ? 0 : look(f, b.shot).p * (g.moves < b.build && g.clock - g.got < 1.6 * b.build ? 0.3 : 1) * (b.from && ai.hold < 3 ? b.from[f.i] : 1), need = b.wait * (plan === 'direct' ? 0.6 : f.i === 3 ? 1.7 : 1) * (plan === 'wide' && f.i > 3 || plan === 'point' && f.i < 3 ? 0.15 : Math.abs(f.x) > 12 ? 0.5 : 1) * (tired ? 0.4 : 1) * (0.6 + rand() * 0.8);
    let mate = null, best = -9, there = 0;
    for (const q of mates(f)) if (!q.goalie) {
      const l = Math.hypot(q.x - f.x, q.z - f.z); if (l < 7 || net(f.x, f.z, q.x, q.z)) continue;
      const up = (q.z - f.z) * f.up, p = look(q, b.shot, late(f, q, b.pass + l * 0.6)).p; // a pass across moves the goalie
      const v = p * 0.8 + up / 70 - inWay(f, q.x, q.z, 2.8) * 0.45 - l / 160 + rand() * 0.3
        + (plan === 'cross' && f.x * q.x < 0 && Math.abs(up) < 20 ? 0.35 : 0) + (plan !== 'direct' && f.i === 3 && q.i > 3 && up > -14 ? 0.2 : 0) + (plan === 'wide' ? (q.i > 3 ? 0.35 : f.i > 3 && q.i === 3 ? -0.3 : 0) : 0) + (plan === 'point' && d < 26 && up < -8 ? 0.45 : 0) + (b.like ? b.like[q.i] * (f.z * f.up > -8 ? 1 : 0.4) : 0);
      if (v > best) { best = v; mate = q; there = p; }
    }
    if (f.i < 3 && f.z * -f.up > 10 && ((g.winning?.k || 0) > 0.25 || tired && best < 0.35) && rand() < b.rim) { // hurried in his own end: round the boards with it, on the side with fewer of them
      const ways = [-1, 1].map(q => rim(f, q)).filter(Boolean), risk = w => figs.filter(o => o.team !== f.team && !o.goalie && w.way.some(([x, z]) => Math.hypot(x - o.x, z - o.z) < 4)).length + rand() * 0.5;
      if (ways.length) { g.rimTo(f, ways.reduce((a, q) => risk(q) < risk(a) ? q : a)); return; }
    }
    if (b.trigger && !f.goalie && d < b.trigger && mouth(f) && rand() < 0.85) { strike(f, b); return; }
    if (b.bomb && !f.goalie && f.i < 3 && d < 46 && rand() < b.bomb) { strike(f, b); return; } // a long one from the defender, with a crowd in front
    if (now > need && (now > there * 0.8 || tired || rand() < 0.3)) { strike(f, b); return; }
    if (mate && (tired || f.goalie || best > (plan === 'drive' && d > 14 ? 0.6 : 0.35) + rand() * 0.25)) { pass(f, mate, b, (there > 0.2 || plan === 'wide' && mate.i > 3) && rand() < b.snap); return; }
    ai.s = clamp(f.s + (d < 11 || rand() < 0.2 ? -6 : (plan === 'drive' ? 10 : 6) + rand() * 10), 0, f.path.len); ai.t = 0.2 + rand() * 0.35;
  }
  function chase(f, b, dt) {
    const ai = f.ai, n = f.path.near(P.x, P.z); ai.rest -= dt;
    if (n.dist > 9 || g.pass) { support(f, b.slide * 0.5); return; }
    if (g.owner) { // come in, fight for it a while, back off and leave some room, come again
      if (ai.rest <= 0) { f.press = !f.press; ai.rest = f.press ? b.win * 1.3 + 0.3 : b.poke * (0.3 + rand() * 0.6); ai.off = rand() * 2; }
      go(f, n.s - (f.press ? 0 : 6 + ai.off), b.slide * (f.press ? 0.8 : 0.6));
    } else { f.press = n.dist > 3; go(f, n.s, b.slide); }
  }
  // The goalie. He follows the puck a little late, drifts off his spot, needs a moment to see a shot, then throws himself at it.
  // So a pass across, a shot first time or a rebound beats him, and a long shot does not.
  const nerve = f => { const foe = g.brains[1 - f.team]; return g.brains[f.team] || (foe && (foe.mate ?? foe.goalie) > LEVELS.medium.goalie ? mix(LEVELS.medium, MATE, clamp(((foe.mate ?? foe.goalie) - LEVELS.medium.goalie) / (LEVELS.hard.goalie - LEVELS.medium.goalie), 0, 1)) : LEVELS.medium); }; // a person's goalie looks after himself, a bit better against better teams
  const cover = (f, speed) => 3.07 + (f.spread || 0) * 0.85 - clamp((speed - 110) / 110, 0, 1) * 0.45; // half the width he covers: more when set, less against a hard shot
  const spot = (f, x, z) => { const d = (z + f.up * GOAL_Z) * f.up; return (d < 3 ? Math.sign(x) * 3.4 : clamp(x * 2.4 / d, -2.7, 2.7)); };
  function goalie(f, b, dt) {
    const ai = f.ai, gz = -f.up * GOAL_Z, near = Math.abs(P.z - gz) < 26, mid = -f.up * (GOAL_Z - 2.7);
    if (g.pass && g.pass !== ai.pass) ai.read = rand() < (g.pass.behind ? BEHIND.seen : b.reads) ? 0.3 : 0.8 + rand(); // some passes he reads, some he doesn't
    ai.pass = g.pass; const k = Math.min(1, dt / (b.lag * (ai.read || 1)));
    const eye = g.pass && ai.read < 0.5 ? g.pass.to : P; // reading a pass is looking at the man who gets it
    ai.x = (ai.x ?? P.x) + (eye.x - (ai.x ?? P.x)) * k; ai.z = (ai.z ?? P.z) + (eye.z - (ai.z ?? P.z)) * k;
    ai.down = Math.max(0, (ai.down || 0) - dt);
    if ((ai.drift = (ai.drift || 0) - dt) < 0) { ai.drift = 0.5 + rand() * 0.8; ai.sway = (rand() * 2 - 1) * b.sway; }
    let v = ai.down ? b.goalie * 0.3 : ai.read < 0.5 ? b.dive : b.goalie, x = spot(f, ai.x, ai.z) + (ai.sway || 0) * (near ? 1.2 : 0.4), gain = ai.read < 0.5 && !ai.down ? 25 : 7;
    const t = (mid - P.z) / P.vz, hot = !g.owner && !g.pass && P.vz * -f.up > 45 && t > -0.05 && Math.abs(P.x + P.vx * t) < 8;
    if (hot) {
      if (!ai.saw) ai.err = (rand() + rand() - 1) * b.sway * (near ? 0.8 : 0.35);
      ai.saw = (ai.saw || 0) + dt;
      if (ai.saw > b.react * (g.shot?.quick ? b.quick : 1) + (g.shot?.blind ? LONG.late : g.shot?.tipped ? TIP.fool : 0)) { x = P.x + P.vx * t + ai.err; v = b.dive * (ai.down ? 0.5 : 1); gain = 60; } else gain = 0; // caught flat for a moment
    } else ai.saw = 0;
    // Set and square he makes himself big. Sliding across, or getting up from a save, he can't.
    const big = !ai.down && Math.abs(f.vsWas || 0) < 5 && Math.hypot(P.x, P.z - gz) < 60 ? 1 : 0; f.spread = clamp((f.spread || 0) + clamp(big - (f.spread || 0), -dt * 9, dt * 1.8), 0, 1);
    const s = f.path.near(clamp(x, -4.3, 4.3), mid).s; f.vs = clamp((s - f.s) * gain, -v, v); f.vsWas = f.vs;
  }
  function save(f, sh, sp, away) { // smothered if it came straight at him, otherwise steered out in front, where somebody can get it
    f.ai.down = 0.95; f.spread = 0; onEvent('save', f.team);
    const h = g.long >= 0 ? 0 : (g.brains[1] || g.brains[0])?.hold || 0; // hold: both goalies keep more of what they stop, so play settles. Not a goalie's long shot: that one may still spill
    if (Math.abs(away) < 1.5 + 2 * h && rand() < (sp < 150 ? 0.7 : 0.35) + 0.5 * h) { take(f); return; }
    const a = (0.2 + rand() * 0.65) * (Math.sign(away) || 1), v = 16 + rand() * 14 + sp * 0.05; f.cool = 0.35;
    P.vx = Math.sin(a) * v; P.vz = Math.cos(a) * v * f.up; g.shot = null;
  }

  // ---------- puck against things ----------
  const hits = { stick: 0, wall: 0, post: 0 };
  function bounce(nx, nz, pen, vx, vz, e, mu, kind) {
    P.x += nx * pen; P.z += nz * pen;
    const rvx = P.vx - vx, rvz = P.vz - vz, vn = rvx * nx + rvz * nz;
    if (vn < 0) {
      const j = -(1 + (vn < -8 ? e : 0)) * vn; P.vx += j * nx; P.vz += j * nz;
      const tx = -nz, tz = nx, vt = rvx * tx + rvz * tz, k = clamp(vt, -mu * j, mu * j);
      P.vx -= k * tx; P.vz -= k * tz;
      hits[kind] = Math.max(hits[kind], -vn); g.shot = null; if (kind !== 'stick') g.pass = null;
    }
  }
  const over = (ax, az, bx, bz, r) => r + PUCK_R - gap(P.x, P.z, ax, az, bx, bz);
  function capsule(ax, az, bx, bz, r, vel, e, kind) {
    const ex = bx - ax, ez = bz - az, q = ex * ex + ez * ez;
    const t = q ? clamp(((P.x - ax) * ex + (P.z - az) * ez) / q, 0, 1) : 0;
    const cx = ax + ex * t, cz = az + ez * t; let nx = P.x - cx, nz = P.z - cz; const d = Math.hypot(nx, nz), pen = r + PUCK_R - d;
    if (pen <= 0) return 0;
    if (d < 1e-6) { nx = 1; nz = 0; } else { nx /= d; nz /= d; }
    const v = vel ? vel(cx, cz) : [0, 0];
    bounce(nx, nz, pen, v[0], v[1], e, kind === 'stick' ? 0.25 : 0.06, kind);
    return pen;
  }
  function limbs(f) { // body and stick, as two thick lines
    const fx = -Math.sin(f.a), fz = -Math.cos(f.a), rx = -fz, rz = fx, big = (f.spread || 0) * 0.85 - (f.goalie && g.shot ? 0.35 : 0) - (f.goalie && g.shot ? clamp((Math.hypot(P.vx, P.vz) - 110) / 110, 0, 1) * 0.45 : 0), w = f.goalie ? 1 + big : 0;
    const o = (f.goalie ? 1.9 : 1.3) * SIZE + (f.goalie ? big : 0), a = (f.goalie ? 0.8 : 1.1) * SIZE, b = (f.goalie ? 3.4 : 4.2) * SIZE;
    return [[f.x - rx * w, f.z - rz * w, f.x + rx * w, f.z + rz * w, f.goalie ? 0.9 : BODY_R],
      f.goalie ? [f.x + fx * 1.7 - rx * (2.0 + big), f.z + fz * 1.7 - rz * (2.0 + big), f.x + fx * 1.7 + rx * (2.0 + big), f.z + fz * 1.7 + rz * (2.0 + big), STICK_R] // a goalie lays his blade across, in front of the pads
        : [f.x + fx * a + rx * o, f.z + fz * a + rz * o, f.x + fx * b + rx * o, f.z + fz * b + rz * o, STICK_R]];
  }
  function figHit(f) {
    if (f.cool > 0 || g.pass || g.shot?.team === f.team) return 0; // passes and shots slip past team-mates
    const dx = P.x - f.x, dz = P.z - f.z; if (dx * dx + dz * dz > 52) return 0;
    const vel = (x, z) => [f.svx + f.sw * (z - f.z), f.svz - f.sw * (x - f.x)];
    const sh = g.shot, sp = Math.hypot(P.vx, P.vz), side = P.x - f.x;
    let m = 0; for (const l of limbs(f)) m = Math.max(m, capsule(...l, vel, 0.35, 'stick'));
    if (m > 0 && f.goalie && sh && sh.team !== f.team) { save(f, sh, sp, side); return 0; }
    return m;
  }
  function walls() {
    const hx = W / 2 - PUCK_R, hz = L / 2 - PUCK_R, cx = W / 2 - CORNER, cz = L / 2 - CORNER, r = CORNER - PUCK_R;
    const ax = Math.abs(P.x), az = Math.abs(P.z), sx = Math.sign(P.x) || 1, sz = Math.sign(P.z) || 1;
    if (ax > cx && az > cz) {
      const d = Math.hypot(ax - cx, az - cz);
      if (d > r) bounce(-(ax - cx) / d * sx, -(az - cz) / d * sz, d - r, 0, 0, 0.72, 0.04, 'wall');
    } else {
      if (ax > hx) bounce(-sx, 0, ax - hx, 0, 0, 0.72, 0.04, 'wall');
      if (az > hz) bounce(0, -sz, az - hz, 0, 0, 0.72, 0.04, 'wall');
    }
  }
  function nets() {
    const sz = P.z < 0 ? -1 : 1; if (Math.abs(P.z) < GOAL_Z - 3) return;
    const z0 = sz * GOAL_Z, z1 = sz * (GOAL_Z + GOAL_DEPTH), back = GOAL_HALF - 0.7;
    for (const s of [-1, 1]) capsule(s * GOAL_HALF, z0, s * back, z1, POST_R, null, 0.35, 'post');
    capsule(-back, z1, back, z1, POST_R, null, 0.2, 'post');
  }
  function resolve() { let p = 0; for (let k = 0; k < 3; k++) { p = 0; for (const f of figs) p = Math.max(p, figHit(f)); nets(); walls(); } return p; }

  // ---------- catching, carrying, losing ----------
  function take(f, speed = 45, won) {
    if (g.pass?.to === f) g.stats.caught[f.team]++;
    if (f.goalie && g.shot && g.shot.team !== f.team && !f.ai.down) onEvent('save', f.team);
    f.hot = g.pass?.to === f ? g.now + 0.35 : 0; // a shot this soon after a pass still counts as first time
    f.deaf = g.pass?.to.team === f.team ? 0 : g.now + TAP.calm + g.lag[f.team];
    if (g.last?.team !== f.team) { g.plan[f.team] = ''; g.moves = 0; g.got = g.clock; } else if (g.last !== f) g.moves++;
    g.owner = f; g.pass = g.shot = null; g.last = f; g.long = -1; f.grab = 0.12; f.calm = (won ? CALM * 2 : CALM) + g.lag[f.team] * LATE.calm; g.winning = null; g.threat = 0; f.spin = f.rel = null; f.press = false; f.lunge = 0; f.pendSlide *= 0.3;
    const b = g.brains[f.team]; f.ai.t = b ? b.think * (0.6 + rand() * 0.8) : 0; f.ai.hold = 0; f.ai.s = f.s + 4;
    if (!won) onEvent('catch', speed);
    const q = g.queued; g.queued = null; // meant for this pass only, not for the next time he has the puck
    if (q?.f === f && q.tap !== undefined) { const on = g.now - q.tap < TAP.time + g.lag[f.team]; strikeTap(f, on, !on); } else if (q?.f === f) { g.quick = true; g.flick(f, q.dx, q.dz, q.power); g.quick = false; }
  }
  function tryCatch() {
    const sp = Math.hypot(P.vx, P.vz); let best = null, bd = 1e9;
    for (const f of figs) {
      if (f.cool > 0) continue;
      const d = Math.hypot(P.x - f.x, P.z - f.z); let r = 0;
if (g.pass) r = f === g.pass.to ? 6 : f.team === g.pass.to.team ? 0 : f.tired > 0 || !(g.pass.lane.has(f) || f.hand > 0 || f.lunge > 0) ? 0 // only by a man who stood in the way when it left, or was slid there by hand
        : (f.goalie ? 3.2 : f.lunge > 0 ? 4.4 : 2.6) * (g.brains[g.pass.to.team] ? 1 : g.pass.behind ? BEHIND.cut : g.brains[f.team]?.cut ?? 0.75); // a person's passes get a little help
      else if (g.shot && f.team === g.shot.team) r = 0;
      else if (f.goalie) r = sp < 75 ? 4 : 0;
      else r = f.lunge > 0 ? (sp < 125 ? 6 : 0) : sp < 95 ? 4.9 : 0;
      if (d < r && d < bd) { bd = d; best = f; }
    }
    if (best) take(best, sp);
  }
  function carry(f, dt) {
    if (f.rel && (f.rel.t += dt) && Math.abs(wrap(angleTo(f, f.rel.x, f.rel.z) - f.a)) < (f.rel.quick ? 0.5 : 0.2) || f.rel?.t > 0.4) {
      const r = f.rel, led = r.to && !r.way && meet(f, r.to, r.speed); if (led) { r.x = led.x; r.z = led.z; }
      const dx = r.x - P.x, dz = r.z - P.z, l = Math.hypot(dx, dz) || 1;
      f.rel = null; f.cool = 0.4; g.owner = null; P.vx = dx / l * r.speed; P.vz = dz / l * r.speed;
      if (r.way) { const w = [[P.x, P.z], ...r.way], far = w.reduce((s, q, i) => i ? s + Math.hypot(q[0] - w[i - 1][0], q[1] - w[i - 1][1]) : 0, 0); g.pass = { to: r.to, t: far / r.speed * 1.35 + 0.8, s: r.s, way: r.way, at: 0, behind: r.behind, lane: new Set(figs.filter(o => o.team !== f.team && !o.goalie && rand() < RIM.stop && w.some((q, i) => i && gap(o.x, o.z, ...w[i - 1], ...q) < RIM.lane))) }; g.stats.pass[f.team]++; }
      else if (r.to) { g.pass = { to: r.to, t: l / r.speed + 0.7, s: led.s, lane: new Set(figs.filter(o => o.team !== f.team && gap(o.x, o.z, P.x, P.z, r.x, r.z) < 3.2)) }; g.stats.pass[f.team]++; }
      if (r.shot) { g.shot = { team: f.team, by: f.id, quick: r.quick, blind: f.goalie && rand() < LONG.blind }; g.long = f.goalie ? f.team : -1; g.stats.shot[f.team]++; onEvent('shot', { team: f.team, power: clamp((r.speed - 110) / 130, 0, 1), quick: r.quick }); }
      onEvent('stick', r.speed); return;
    }
    const px = f.x - Math.sin(f.a) * POCKET, pz = f.z - Math.cos(f.a) * POCKET, dx = px - P.x, dz = pz - P.z, l = Math.hypot(dx, dz), m = Math.min(l, 190 * dt);
    if (l > 1e-6) { P.x += dx / l * m; P.z += dz / l * m; }
    P.vx = P.vz = 0; if (l < 2.5) nets(); walls(); P.vx = f.svx; P.vz = f.svz;
  }
  // The fight for the puck. A stick that reaches it wins it bit by bit (g.winning.k from 0 to 1), slower while the carrier
  // is moving. Out of reach, or with the carrier's body in between, the lead melts. A shot or pass on its way out is safe.
  function contest(dt) {
    const f = g.owner; if (!f || g.phase !== 'play') { g.winning = null; g.threat = 0; return; }
    f.calm = Math.max(0, f.calm - dt); if (f.rel) return;
    let w = g.winning, best = null, bd = 1e9, near = 0;
    for (const o of figs) {
      if (o.team === f.team || o.cool > 0 || o.tired > 0 || o.goalie || !(o.press || o.lunge > 0)) continue;
      const d = Math.hypot(P.x - o.x, P.z - o.z); near = Math.max(near, clamp((11 - d) / 5, 0, 1));
      if (d > (o.lunge > 0 ? LUNGE : REACH) || Math.abs(wrap(angleTo(o, P.x, P.z) - o.a)) > 1 && d > 3 || gap(f.x, f.z, o.x, o.z, P.x, P.z) < BODY_R * (o.lunge > 0 ? 0.5 : 0.8)) continue;
      const c = d - (o === w?.f ? 2 : 0); if (c < bd) { bd = c; best = o; }
    }
    if (best && f.calm > 0 && best.lunge > 0) best.lunge = Math.max(best.lunge, 0.12); // there a moment too soon: he stays on him
    if (best && f.calm <= 0) {
      if (w?.f !== best) w = { f: best, k: w ? w.k * 0.5 : 0 };
      const mine = g.brains[best.team], theirs = g.brains[f.team];
      const late = 1 / (1 + g.lag[f.team] * LATE.keep) * (1 + g.lag[best.team] * LATE.win);
      w.k += dt / (mine ? mine.win : theirs ? theirs.grip : DUEL) * clamp(1.1 - Math.abs(f.v) / 45, best.lunge > 0 ? 0.6 : 0.15, 1) * (best.lunge > 0 ? 1.8 : 1) * late;
      if (best.lunge > 0 && !best.jab) { best.jab = true; w.k += theirs ? theirs.jab : 0.45 * late; onEvent('jab', best.id); }
      if (mine && w.k < 0.9 && Math.abs(f.v) > mine.slide * 1.1) { best.press = false; best.ai.rest = mine.poke * 0.5; } // out-skated: a quick slide shakes the computer off
    } else if (w && (w = { f: w.f, k: w.k - dt * 1.2 }).k <= 0) w = null;
    g.winning = w; g.threat = Math.max(w ? w.k : 0, near * 0.3);
    if (w?.k >= 1) { // he takes it cleanly
      f.cool = 0.75; f.rel = null; g.stats.steal[best.team]++; take(best, 45, true); onEvent('stick', 70); onEvent('steal', best.team);
    }
  }

  function tip() { // a shot by a person's team on its way past one of his own men in front of the net
    const s = g.shot; if (!s || s.tip !== undefined || g.brains[s.team]) return;
    for (const f of figs) {
      if (f.team !== s.team || f.goalie || f.id === s.by || f.z * f.up < TIP.from || (P.z - f.z) * f.up < -1 || Math.hypot(P.x - f.x, P.z - f.z) > TIP.reach || P.z * f.up > GOAL_Z - 4) continue;
      s.tip = f.id; if (rand() > TIP.odds) return;
      const k = figs[f.team ? 0 : 6], x = (k.x > 0 ? -1 : 1) * (1.8 + rand() * 2.3), dx = x - P.x, dz = f.up * GOAL_Z - P.z, l = Math.hypot(dx, dz), v = Math.hypot(P.vx, P.vz) * TIP.keep;
      P.vx = dx / l * v; P.vz = dz / l * v; s.quick = true; s.tipped = true; k.ai.saw = 0; f.cool = 0.25; onEvent('tip', f.id); return;
    }
  }
  function hug(p, dt) { // a puck on its way round the boards: from mark to mark, keeping its speed
    const v = Math.hypot(P.vx, P.vz); let q = p.way[p.at];
    while (q && Math.hypot(q[0] - P.x, q[1] - P.z) < Math.max(0.3, v * dt * 1.5)) { if (!p.at) onEvent('wall', v * 0.7); q = p.way[++p.at]; }
    if (!q) { p.way = null; return; } const dx = q[0] - P.x, dz = q[1] - P.z, l = Math.hypot(dx, dz) || 1; P.vx = dx / l * v; P.vz = dz / l * v;
  }
  function sub(dt) {
    for (const f of figs) {
      const ox = f.x, oz = f.z, old = [f.s, f.a, f.x, f.z]; let vs = f.vs, w = f.w;
      if (f.lunge > 0) { const n = f.path.near(P.x + P.vx * 0.05, P.z + P.vz * 0.05); f.pendSlide = 0; vs = clamp((n.s - f.s) * 22, -140, 140); }
      if (f.pendSlide) vs = clamp(f.pendSlide / 0.02, -180, 180);
      if (!f.goalie) vs = f.v += (vs - f.v) * Math.min(1, dt / (f.pendSlide || f.lunge > 0 ? 0.012 : 0.04)); // a little weight, too little to feel slow
      if (f.pendSlide) { f.pendSlide -= vs * dt; if (Math.abs(f.pendSlide) < 0.01) f.pendSlide = 0; }
      if (f.spin) { w = f.spin.w; f.spin.left -= Math.abs(w) * dt; if (f.spin.left <= 0) f.spin = null; }
      if (f.lunge > 0 && (f.lunge -= dt) <= 0) { f.lunge = 0; if (!f.jab && g.owner && g.owner !== f) f.tired = 0.35; } // missed: off balance
      f.s = clamp(f.s + vs * dt, 0, f.path.len); f.a += w * dt; place(f);
      f.svx = (f.x - ox) / dt; f.svz = (f.z - oz) / dt; f.sw = w; f.old = old; f.moved = vs || w;
      f.cool = Math.max(0, f.cool - dt); f.grab = Math.max(0, f.grab - dt); f.hand = Math.max(0, f.hand - dt); f.rest = Math.max(0, f.rest - dt); f.tired = Math.max(0, f.tired - dt);
    }
    if (g.phase !== 'play' && g.phase !== 'goal') return;
    if (g.owner) { carry(g.owner, dt); return; }
    if (g.pass?.way) hug(g.pass, dt); else if (g.shot) tip();
    P.x += P.vx * dt; P.z += P.vz * dt;
    let sp = Math.hypot(P.vx, P.vz);
    if (sp > 0) { const k = Math.max(0, sp - (7 + sp * 0.28) * dt) / sp; P.vx *= k; P.vz *= k; }
    if (g.phase === 'play') { tryCatch(); if (g.owner) return; }
    if (resolve() > 0.12) { // jammed: whatever is squeezing the puck gives way
      for (const f of figs) if (f.moved && Math.hypot(P.x - f.x, P.z - f.z) < 7.5) { [f.s, f.a, f.x, f.z] = f.old; f.sw = f.svx = f.svz = 0; }
      resolve();
    }
    sp = Math.hypot(P.vx, P.vz); if (sp > MAX_PUCK) { P.vx *= MAX_PUCK / sp; P.vz *= MAX_PUCK / sp; }
    if (g.shot && sp < 60) g.shot = null;
    if (g.pass && (g.pass.t -= dt) < 0) g.pass = null;
    if (g.phase === 'play' && Math.abs(P.x) < GOAL_HALF - 0.5 && Math.abs(P.z) > GOAL_Z + 0.9 && Math.abs(P.z) < GOAL_Z + GOAL_DEPTH) {
      const t = P.z < 0 ? 0 : 1; g.score[t]++; g.scorer = t; if (g.long !== t) g.long = -1; g.phase = 'goal'; g.timer = 2.2; P.vx *= 0.3; P.vz *= 0.3; letGo();
      if (g.score[t] >= g.target) g.winner = t;
      onEvent('goal', t);
    }
  }

  let acc = 0;
  g.step = dt => {
    if (g.phase === 'ready' || g.phase === 'over') return;
    dt = Math.min(dt, 0.05); g.now += dt;
    if (g.phase === 'drop') {
      g.timer -= dt; P.vy -= 160 * dt; P.y = Math.max(0, P.y + P.vy * dt);
      if (P.y === 0 && P.vy < -10) { onEvent('drop', 30); P.vy *= -0.25; }
      if (g.timer <= 0) { g.phase = 'play'; P.y = 0; P.vx = (rand() - 0.5) * 8; P.vz = (rand() < 0.5 ? -1 : 1) * (14 + rand() * 10); }
    } else if (g.phase === 'goal') {
      g.timer -= dt;
      if (g.timer <= 0) { if (g.winner >= 0) { g.phase = 'over'; onEvent('over', g.winner); return; } g.faceoff(); }
    }
    if (g.owner && g.phase === 'play') g.stats.time[g.owner.team] += dt;
    if (g.queued && (g.queued.t -= dt) < 0) g.queued = null;
    const live = g.phase === 'play'; g.clock += dt;
    for (let t = 0; t < 2; t++) {
      const b = g.brains[t], man = live ? g.active(t) : null;
      for (const f of figs) if (f.team === t) {
        f.vs = f.w = 0; const hand = g.held.has(f.id);
        if (!live) { if (g.phase === 'drop') go(f, f.home, 60); f.press = false; if (g.phase === 'goal' && f.team === g.scorer) f.w = f.goalie ? 5 : 8 + f.i; else stance(f); continue; } // the scorers spin for joy
        if (g.owner === f) { if (b) withPuck(f, b, dt); }
        else if (f.goalie) { if (!hand) goalie(f, nerve(f), dt); }
        else if (g.pass?.to === f) { f.press = false; goMeet(f); }
        else if (f === man || b?.swarm && g.owner && g.owner.team !== t && f.path.near(P.x, P.z).dist < 8.5) { if (b && b.sit !== undefined && P.z * f.up > b.sit && g.owner?.team !== t) { f.press = false; support(f, b.slide * 0.6); } else if (b) chase(f, b, dt); else { f.press = true; if (f.hand <= 0) track(f); } } // your man reaches for the puck, and follows it when your thumb rests
        else { f.press = hand; if (!hand) support(f, b ? b.slide * 0.45 : 26); }
        stance(f);
      }
    }
    for (const f of [figs[0], figs[6]]) f.look += clamp((watch(f) - f.look) * 12, -7, 7) * dt;
    contest(dt);
    hits.stick = hits.wall = hits.post = 0;
    acc += dt; while (acc >= STEP) { sub(STEP); acc -= STEP; }
    for (const k in hits) if (hits[k] > 9) onEvent(k, hits[k]);
    if (g.phase === 'play') {
      // Whatever happens, play never locks up: a puck the computer can't get anywhere with is dropped again.
      if (Math.hypot(P.x - g.nook[0], P.z - g.nook[1]) > 11 || (g.owner && !g.brains[g.owner.team])) { g.nook = [P.x, P.z]; g.locked = 0; } else if ((g.locked += dt) > 9) { onEvent('dead'); g.faceoff(); return; }
      if (g.owner || Math.hypot(P.x - g.spot[0], P.z - g.spot[1]) > 2) { g.spot = [P.x, P.z]; g.stuck = 0; } else g.stuck += dt;
      // A puck nobody can reach, or that has been left lying, is picked up and dropped again.
      const reach = Math.min(...figs.map(f => f.path.near(P.x, P.z).dist));
      if (g.stuck > (reach > 4.8 ? 1.2 : 5)) { onEvent('dead'); g.faceoff(); }
    }
  };
  return g;
}
