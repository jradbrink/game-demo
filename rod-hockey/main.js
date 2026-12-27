// Menus, matches, touch, keyboard and sound.
import { createGame, LEVELS, mix, styled } from './sim.js';
const VERSION = '0.26.1'; // shown when paused; the same as in package.json
import { createHand, newThumb } from './hands.js';
import { createLobby, createMatch } from './net.js';
import { meet, newCode, isCode } from './web.js';
import { TEAMS, SAYS, team, kits, dark } from './teams.js';
import { METAL, RANK, beaten, clean, left, merge, pack, rack, rivals, unpack, win } from './pucks.js';
const $ = id => document.getElementById(id);
let view;
const store = { get(k, d) { try { return localStorage.getItem(k) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem(k, v); } catch {} } };

// ---------- sound, made on the spot ----------
let ac, noise, hiss, sound = store.get('rod-sound', '1') === '1';
function wake() {
  try {
    if (!ac) { ac = new (window.AudioContext || window.webkitAudioContext)(); noise = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
    if (ac.state !== 'running') ac.resume();
    if (!hiss) { const src = ac.createBufferSource(), f = ac.createBiquadFilter(); hiss = ac.createGain(); src.buffer = noise; src.loop = true; f.type = 'bandpass'; f.frequency.value = 1500; f.Q.value = 0.7; hiss.gain.value = 0; src.connect(f).connect(hiss).connect(ac.destination); src.start(); }
  } catch {}
}
function knock(freq, len, vol, wood = 0.5) {
  if (!ac || !sound || attract) return; const t = ac.currentTime, o = ac.createOscillator(), a = ac.createGain(), n = ac.createBufferSource(), f = ac.createBiquadFilter(), b = ac.createGain();
  o.type = 'triangle'; o.frequency.setValueAtTime(freq, t); o.frequency.exponentialRampToValueAtTime(freq * 0.6, t + len);
  a.gain.setValueAtTime(vol, t); a.gain.exponentialRampToValueAtTime(0.001, t + len); o.connect(a).connect(ac.destination); o.start(t); o.stop(t + len);
  n.buffer = noise; f.type = 'bandpass'; f.frequency.value = freq * 4; f.Q.value = 1; b.gain.setValueAtTime(vol * wood, t); b.gain.exponentialRampToValueAtTime(0.001, t + len * 0.7); n.connect(f).connect(b).connect(ac.destination); n.start(t, Math.random()); n.stop(t + len);
}
function swish(from, to, len, vol) { // air past the stick
  if (!ac || !sound || attract) return; const t = ac.currentTime, n = ac.createBufferSource(), f = ac.createBiquadFilter(), a = ac.createGain();
  n.buffer = noise; f.type = 'bandpass'; f.Q.value = 1.4; f.frequency.setValueAtTime(from, t); f.frequency.exponentialRampToValueAtTime(to, t + len);
  a.gain.setValueAtTime(vol, t); a.gain.exponentialRampToValueAtTime(0.001, t + len); n.connect(f).connect(a).connect(ac.destination); n.start(t, Math.random()); n.stop(t + len);
}
function tone(freq, len, vol, wait = 0, type = 'sine') {
  if (!ac || !sound || attract) return; const t = ac.currentTime + wait, o = ac.createOscillator(), a = ac.createGain(); o.type = type; o.frequency.value = freq;
  a.gain.setValueAtTime(0.0001, t); a.gain.exponentialRampToValueAtTime(vol, t + 0.004); a.gain.exponentialRampToValueAtTime(0.0005, t + len); o.connect(a).connect(ac.destination); o.start(t); o.stop(t + len);
}
function horn(up) { if (!ac || !sound || attract) return; const t = ac.currentTime; for (const f of up ? [233, 294, 349] : [156, 185]) { const o = ac.createOscillator(), a = ac.createGain(); o.type = 'sawtooth'; o.frequency.value = f; a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(0.05, t + 0.04); a.gain.setValueAtTime(0.05, t + 0.75); a.gain.linearRampToValueAtTime(0, t + 1); o.connect(a).connect(ac.destination); o.start(t); o.stop(t + 1.05); } }
function crowd(vol, len, pitch = 900) { // a room full of people, more or less
  if (!ac || !sound || attract) return; const t = ac.currentTime;
  for (const k of [0.7, 1, 1.5]) { const n = ac.createBufferSource(), f = ac.createBiquadFilter(), a = ac.createGain(); n.buffer = noise; n.loop = true; f.type = 'bandpass'; f.Q.value = 2.2; f.frequency.setValueAtTime(pitch * k * 0.8, t); f.frequency.linearRampToValueAtTime(pitch * k * 1.15, t + len * 0.3); f.frequency.linearRampToValueAtTime(pitch * k * 0.85, t + len); a.gain.setValueAtTime(0.0001, t); a.gain.linearRampToValueAtTime(vol, t + len * 0.18); a.gain.linearRampToValueAtTime(0.0001, t + len); n.connect(f).connect(a).connect(ac.destination); n.start(t, Math.random()); n.stop(t + len); }
}

// ---------- the match ----------
let net = null, friend = null, lobby = null, link = null; // online: the match, who it is against, and the waiting room
let attract = true, paused = false, level = store.get('rod-level', 'easy'), mine = team(store.get('rod-team', 'swe')), foe = team('fin'), intro = 1;
if (!LEVELS[level]) level = 'easy';
// A blink of slower time on the big moments. Only the board slows down, never the reading of the finger.
let slowT = 0, slowK = 1; const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
const slow = (t, k) => { if (!calm && !attract) { slowT = t; slowK = k; } };
const by = t => { if (g.owner?.team === t) return g.owner; let b = null, bd = 1e9; for (const f of g.figs) if (f.team === t) { const d = Math.hypot(f.x - g.puck.x, f.z - g.puck.z); if (d < bd) { bd = d; b = f; } } return b; };
const SNOW = ['#ffffff', '#cfe6f5'], SPARK = ['#ffd34a', '#ffffff'];
function happened(e, v) { // the rules say what happened, this is how it looks and sounds
  const P = g.puck, spray = (n, s) => view?.burst(P.x, 0.4, P.z, n, s, 18, 0.45, 0.5, SNOW, 90, P.vx * 0.22, P.vz * 0.22);
  if (e === 'stick') { knock(420 + Math.random() * 90, 0.06, Math.min(0.55, v / 230)); if (g.pass) swish(900, 2200, 0.13, 0.12); if (v > 110) { spray(9, 20); view?.shake(v > 170 ? 0.5 : 0.25); } }
  else if (e === 'shot') { const p = v?.power ?? 0.5; knock(150, 0.12, 0.25 + 0.3 * p, 0.9); swish(3200, 700, 0.2, 0.12 + 0.16 * p); spray(4 + 10 * p | 0, 26); if (v?.quick) { tone(880, 0.12, 0.08); view?.wave(P.x, P.z, v.team, 1.2); } }
  else if (e === 'tip') { knock(760, 0.05, 0.4, 0.3); tone(990, 0.1, 0.07); const f = g.figs[v]; view?.jolt(f, 6); view?.wave(P.x, P.z, f.team, 1); tipped = clock; }
  else if (e === 'wall') { knock(170, 0.09, Math.min(0.55, v / 240)); if (v > 90) view?.shake(0.3); }
  else if (e === 'post') { knock(900, 0.05, Math.min(0.3, v / 300), 0.15); if (v > 45) { for (const [f, k] of [[1240, 1], [1987, 0.6], [3310, 0.35]]) tone(f, 0.7 * k + 0.2, Math.min(0.22, v / 600) * k); view?.burst(P.x, 1, P.z, 14, 30, 24, 0.4, 0.4, SPARK); view?.wave(P.x, P.z, -1, 0.8); view?.shake(0.35); crowd(0.12, 0.9, 520); slow(0.09, 0.3); } }
  else if (e === 'save') { const f = g.figs[v ? 6 : 0]; knock(95, 0.16, 0.5, 0.35); knock(230, 0.06, 0.2, 1); crowd(0.16, 1, v ? 520 : 760); view?.jolt(f, 5); view?.wave(f.x, f.z, v, 1.1); view?.burst(P.x, 1, P.z, 12, 24, 26, 0.5, 0.5, SNOW); view?.shake(0.4); slow(0.12, 0.25); }
  else if (e === 'steal') { const f = by(v), won = v === 0; knock(won ? 380 : 260, 0.05, 0.4, 0.9); tone(won ? 523 : 247, 0.09, 0.1, 0.02, 'triangle'); tone(won ? 784 : 185, 0.14, 0.1, 0.09, 'triangle'); view?.wave(P.x, P.z, v, 0.9); spray(7, 22); if (f) view?.jolt(f, -4); slow(0.07, 0.35); }
  else if (e === 'lunge') { const f = g.figs[v]; swish(500, 1500, 0.14, 0.16); view?.lunge(f); view?.burst(f.x, 0.4, f.z, 6, 22, 16, 0.45, 0.45, SNOW); if (v < 6 && !tapped && !attract) { tapped = true; store.set('rod-tapped', '1'); } }
  else if (e === 'jab') { knock(620, 0.04, 0.35, 1); view?.jolt(g.owner, 4); view?.shake(0.25); spray(6, 20); }
  else if (e === 'drop') knock(260, 0.07, 0.3);
  else if (e === 'catch') { const k = Math.min(1, (v || 45) / 110); knock(330 + 90 * k, 0.045, 0.14 + 0.14 * k, 0.8); if (g.owner) view?.jolt(g.owner, 1.5 + 2.5 * k); }
  else if (e === 'dead') call('Face-off');
  else if (e === 'goal') goal(v);
  else if (e === 'over') { if (attract) startAttract(); else finish(v); }
}
const g = createGame({ onEvent: (e, v) => { if (net?.host) net.note(e, v); happened(e, v); } });
const score = () => { $('s0').textContent = g.score[0]; $('s1').textContent = g.score[1]; };
function call(s) { if (attract) return; const c = $('call'); c.textContent = s; c.style.fontSize = s.length > 6 ? 'clamp(40px,15vw,90px)' : ''; c.classList.remove('on'); void c.offsetWidth; c.classList.add('on'); }

// ---------- goals and replays ----------
let tipped = -9, clock = 0, tape = [], scored = 0, film = null;
// One frame of the tape. Old frames are written over, so a match makes no rubbish to clear away.
const blank = () => ({ t: 0, figs: g.figs.map(() => [0, 0, 0, 0]), puck: [0, 0, 0] }), current = blank(), spare = [];
function snap(q, sway) { q.t = clock; g.figs.forEach((f, i) => { const a = q.figs[i]; a[0] = f.x; a[1] = f.z; a[2] = f.a + f.look + (sway ? view.swayOf(f) : 0); a[3] = f.s; }); q.puck[0] = g.puck.x; q.puck[1] = g.puck.y; q.puck[2] = g.puck.z; return q; }
function goal(t) {
  view?.lamp(t); if (attract) return;
  score(); call(g.long === t ? 'Goalie goal!' : clock - tipped < 0.6 ? 'Tipped in!' : 'Goal!'); horn(t === 0); crowd(t === 0 ? 0.4 : 0.14, t === 0 ? 3.4 : 1.4); view.party(t); view.shake(1); release(); g.timer = 99; scored = clock; slowT = 0;
}
// When the goal was struck: the last time the puck was at the stick of a man of the scoring team, or a while before it went in.
function struck() {
  for (let i = tape.length - 1; i >= 0; i--) { const q = tape[i]; if (q.t > scored - 0.04) continue; if (g.figs.some((f, n) => f.team === g.scorer && Math.hypot(q.figs[n][0] - q.puck[0], q.figs[n][1] - q.puck[2]) < 5.2)) return Math.min(q.t, scored - 0.25); }
  return scored - 0.8;
}
function endFilm() { film = null; $('film').hidden = true; $('bar').hidden = false; tape = []; view.cutTrail(); g.timer = 0; }
function frames(t) { // the tape at time t, blended between two frames
  let i = tape.findIndex(q => q.t >= t); if (i < 1) return tape[i < 0 ? tape.length - 1 : 0]; const a = tape[i - 1], b = tape[i], k = (t - a.t) / (b.t - a.t || 1), l = (p, q) => p.map((v, n) => v + (q[n] - v) * k);
  return { figs: a.figs.map((f, n) => l(f, b.figs[n])), puck: l(a.puck, b.puck) };
}

// ---------- the cup: three matches, each harder ----------
const ROUNDS = ['Quarter-final', 'Semi-final', 'Final'];
let cup = null; try { cup = JSON.parse(store.get('rod-cup', 'null')); if (!(cup?.foes?.length === 3 && cup.round >= 0 && cup.round < 3)) cup = null; } catch { cup = null; }
const saveCup = () => store.set('rod-cup', JSON.stringify(cup));
// The cup gets harder towards the final, and starts from the strength you chose. l: 0 easy, 1 medium, 2 hard, or in between.
const ROAD = { easy: [0, 0.6, 1.15], medium: [1, 1.25, 1.5], hard: [1.6, 1.8, 2] }, between = l => l < 1 ? mix(LEVELS.easy, LEVELS.medium, l) : mix(LEVELS.medium, LEVELS.hard, l - 1);
const strength = n => between(ROAD[level][n]);
// Teams you haven't beaten at this strength come first.
const drawFoes = n => rivals(mine.id).map(t => [Math.random() + (pucks[t.id] >= RANK[level] ? 1 : 0), t.id]).sort((a, b) => a[0] - b[0]).slice(0, n).map(q => q[1]);

// ---------- seven teams to beat ----------
let pucks = {}; try { pucks = clean(JSON.parse(store.get('rod-pucks', '{}'))); } catch {}
{ const brought = unpack(location.hash.slice(1)); if (brought) { pucks = merge(pucks, brought); store.set('rod-pucks', JSON.stringify(pucks)); try { history.replaceState(null, '', location.pathname + location.search); } catch {} } }
const LEVEL = { easy: 'Easy', medium: 'Medium', hard: 'Hard' }, tally = () => `${LEVEL[level]}: ${beaten(pucks, level)} of 7 beaten`, says = t => SAYS[t.style];
let pick = null, picking = false, redraw = null, fought = 'easy'; // fought: the easiest strength used in this match, so that a puck is never worth more than it was
function award() { const had = beaten(pucks, fought), w = win(pucks, foe.id, fought); if (w.fresh) { pucks = w.pucks; store.set('rod-pucks', JSON.stringify(pucks)); showTeam(); setTimeout(() => { knock(300, 0.07, 0.4); tone(784, 0.16, 0.1, 0.05, 'triangle'); tone(1175, 0.3, 0.1, 0.16, 'triangle'); }, 420); } const n = beaten(pucks, fought); return { fresh: w.fresh, n, all: had < 7 && n === 7, text: `You beat ${foe.name} on ${LEVEL[fought]}! ${n} of 7` }; }
function opponent() { // which of the seven?
  if (!pick || pick === mine) pick = left(pucks, mine.id, level)[0] || rivals(mine.id)[0]; picking = true;
  screen({ head: 'Pick an opponent', sub: `${pick.name}: ${says(pick)[0].toLowerCase()}${says(pick).slice(1)}`, teams: true, level: true, next: [`Play ${pick.name}`, () => play('single')], cancel: ['Main menu', home] }); showTeam(); redraw = () => { $('sub').textContent = `${pick.name}: ${says(pick)[0].toLowerCase()}${says(pick).slice(1)}`; };
}
const apart = () => navigator.standalone || matchMedia('(display-mode:standalone)').matches;
function keepScreen() {
  try { history.replaceState(null, '', '#' + pack(pucks)); } catch {}
  const back = () => { try { history.replaceState(null, '', location.pathname + location.search); } catch {} home(); };
  screen({ head: 'Keep your pucks', sub: 'They are saved on this phone only, and a phone can clear them if you stay away for a week or so. Open the share menu now and choose Add to Home Screen. Your pucks should come along, and the game gets the whole screen', next: ['Done', back] });
}

function startAttract() { attract = true; g.brains = [LEVELS.medium, LEVELS.medium]; g.start(); }
function insets() {
  const cs = getComputedStyle($('bar')), top = attract ? 24 : parseFloat(cs.top) + 52;
  return { top, bottom: 8 + Math.max(0, (parseFloat(getComputedStyle($('menu')).paddingBottom) || 18) - 18), side: 5 };
}
const refit = () => view?.fit(insets());
function dress() { const k = net && !net.host ? kits(foe, mine).reverse() : kits(mine, foe); /* online, both phones must agree on who changes shirts */ view?.dress(k); k.forEach((q, i) => { const n = $('n' + i); n.textContent = q.id.toUpperCase(); n.title = q.name; n.style.background = q.shirt; n.style.color = dark(q.shirt) ? '#fff' : dark(q.trim) ? q.trim : '#10161c'; }); }
let mode = 'single', ended = false;
function play(m) {
  wake(); mode = m; attract = paused = false; ended = false; film = null; scored = 0; tape = []; $('film').hidden = true; release();
  if (m === 'cup') { mine = team(cup.team); foe = team(cup.foes[cup.round]); } else foe = m === 'online' ? team(friend.team) : pick && pick !== mine ? pick : team(drawFoes(1)[0]); fought = level;
  dress(); g.brains = [null, m === 'online' ? null : styled(m === 'cup' ? strength(cup.round) : LEVELS[level], foe.style)]; g.pick = [null, null]; g.start(); g.timer = 1.9; g.puck.y = 60; score(); intro = 0;
  $('menu').hidden = true; $('bar').hidden = false; refit(); if (m === 'cup') call(ROUNDS[cup.round]); if (m === 'online') { netGame = net.latest; tip(`You play ${friend.name}. First to five`, 3500); }
  const known = m === 'online' || store.get('rod-taught-4', ''); if (known && m !== 'online') tip(says(foe), 4600);
  partyT = 0; coach = m === 'online' || store.get('rod-taught-4', '') ? 3 : 0; slid = lost = 0; done.clear(); thumbs = {};
}

// ---------- screens ----------
let onNext = null, onCancel = null;
function screen({ head, sub = '', teams, road, stats, how, level: lv, next, cancel, more, trophy, people, prize, keep, shelf }) {
  redraw = null; $('prize').hidden = !prize; if (prize) $('prize').innerHTML = shirt(prize) + `<i class="${METAL[pucks[prize.id] || 0]}"></i>`; $('keep').hidden = !keep; $('shelf').hidden = !shelf; if (shelf) $('shelf').innerHTML = rack(pucks).map(n => `<i class="${METAL[n]}"></i>`).join(''); $('cup').setAttribute('class', trophy === 'small' ? 'small' : '');
  $('head').textContent = head; $('sub').textContent = sub; $('sub').hidden = !sub; $('teams').hidden = !teams; $('road').hidden = !road; $('stats').hidden = !stats; $('how').hidden = !how; $('level').hidden = !lv; $('cup').toggleAttribute('hidden', !trophy); $('more').hidden = !more; $('people').hidden = !people;
  $('next').hidden = !next; if (next) [$('next').textContent, onNext] = next; $('cancel').hidden = !cancel; if (cancel) [$('cancel').textContent, onCancel] = cancel;
  if (road) $('road').replaceChildren(...ROUNDS.map((r, i) => { const li = document.createElement('li'), a = document.createElement('span'), b = document.createElement('span'); a.textContent = r; b.textContent = i < cup.round ? `Beat ${team(cup.foes[i]).name}` : i === cup.round ? team(cup.foes[i]).name : 'To be decided'; li.className = i === cup.round ? 'now' : i > cup.round ? 'later' : ''; li.append(a, b); return li; }));
  if (stats) { const s = g.stats, pc = i => s.pass[i] ? Math.round(s.caught[i] / s.pass[i] * 100) : 0, tm = s.time[0] + s.time[1] || 1, ps = Math.round(s.time[0] / tm * 100);
    $('stats').replaceChildren(...[['Shots', ...s.shot], ['Time with the puck', ps, 100 - ps, '%'], ['Passes that got there', pc(0), pc(1), '%'], ['Pucks won', ...s.steal]].map(([n, a, b, u = '']) => { const d = document.createElement('div'), x = document.createElement('b'), c = document.createElement('span'), y = document.createElement('b'), i = document.createElement('i'); x.textContent = a + u; y.textContent = b + u; c.textContent = n; i.style.setProperty('--k', (a + b ? a / (a + b) * 100 : 50) + '%'); c.append(i); d.append(x, c, y); return d; })); }
  $('menu').hidden = false; $('menu').scrollTop = 0; $('tip').hidden = true; release(); refit();
}
const won = () => +store.get('rod-cups', '0') || 0;
function home() {
  goOffline(); if (!attract) { foe = team('fin'); if (foe === mine) foe = team('swe'); startAttract(); } paused = false; film = null; picking = false; $('film').hidden = true; $('bar').hidden = true; dress();
  const go = cup && cup.team === mine.id, sub = () => go ? `${ROUNDS[cup.round]} next, against ${team(cup.foes[cup.round]).name}` : `${tally()}. Choose your team`;
  screen({ head: 'Rod hockey', sub: sub(), shelf: Object.keys(pucks).length > 0, teams: true, level: true, more: true, trophy: beaten(pucks, 'hard') === 7 && 'small', keep: Object.keys(pucks).length > 0 && web && !apart(), next: [go ? 'Continue the cup' : 'Play the cup', () => go ? bracket() : newCup()] }); showTeam(); redraw = () => { $('sub').textContent = sub(); };
}
function newCup() { cup = { team: mine.id, round: 0, foes: drawFoes(3) }; saveCup(); bracket(); }
const bracket = () => screen({ head: `${team(cup.team).name} in the cup`, sub: `${team(cup.foes[cup.round]).name}: ${says(team(cup.foes[cup.round]))[0].toLowerCase()}${says(team(cup.foes[cup.round])).slice(1)}`, road: true, next: [`Play ${team(cup.foes[cup.round]).name}`, () => play('cup')], cancel: ['Main menu', home] });
function finish(w) {
  ended = true;
  const a = `${g.score[0]}\u2013${g.score[1]}`, names = [mine.name, foe.name], got = !w && mode !== 'online' ? award() : null, prize = got?.fresh && foe;
  const higher = { easy: 'medium', medium: 'hard' }[fought];
  if (got?.all && !(mode === 'cup' && cup.round < 2)) { if (mode === 'cup') { store.set('rod-cups', won() + 1); cup = null; saveCup(); } crowd(0.5, 6); partyT = 6; screen({ head: 'All seven beaten!', sub: higher ? `Every team, on ${LEVEL[fought]}. Dare you try ${LEVEL[higher]}?` : 'Every team, on Hard. The gold cup is yours', trophy: true, next: higher ? [`Try ${LEVEL[higher]}`, () => { setLevel(higher); pick = null; opponent(); }] : ['Main menu', home], cancel: higher ? ['Main menu', home] : null }); return; }
  if (mode === 'cup') {
    if (w) { screen({ head: 'Knocked out', sub: `${foe.name} won the ${ROUNDS[cup.round].toLowerCase()} ${g.score[1]}\u2013${g.score[0]}. ${says(foe)}`, stats: true, next: ['Play it again', () => play('cup')], cancel: ['Main menu', home] }); return; }
    if (cup.round === 2) { const n = won() + 1; store.set('rod-cups', n); cup = null; saveCup(); crowd(0.5, 6); partyT = 6; screen({ head: `${mine.name} win the cup!`, sub: `${a} against ${foe.name}. ${got.fresh ? got.text : n > 1 ? `Cup number ${n}` : 'Your first cup'}`, trophy: true, stats: true, next: ['Next cup', newCup], cancel: ['Main menu', home] }); return; }
    cup.round++; saveCup(); screen({ head: 'You\u2019re through!', sub: got.fresh ? `${a}. ${got.text}` : `${a} against ${foe.name}`, prize, stats: true, next: ['See the next match', bracket], cancel: ['Main menu', home] }); return;
  }
  if (mode === 'online') { screen({ head: w ? `${friend.name} wins` : 'You win!', sub: `${names[0]} ${a} ${names[1]}`, stats: true, next: ['Play again', () => { net?.again(); $('next').hidden = true; $('sub').textContent = `Waiting for ${friend.name} to say yes`; }], cancel: ['Leave', home] }); if (!w) crowd(0.4, 3); return; }
  if (w) { screen({ head: `${foe.name} win`, sub: `${names[0]} ${a} ${names[1]}. ${says(foe)}`, stats: true, next: [`Play ${foe.name} again`, () => play(mode)], cancel: ['Pick an opponent', opponent] }); return; }
  const next = left(pucks, mine.id, level).find(t => t !== foe);
  screen({ head: 'You win!', sub: got.fresh ? `${a}. ${got.text}` : `${names[0]} ${a} ${names[1]}`, prize, stats: true, next: next ? [`Next: ${next.name}`, () => { pick = next; play('single'); }] : ['Pick an opponent', opponent], cancel: ['Main menu', home] });
}
$('next').onclick = () => onNext?.(); $('cancel').onclick = () => onCancel?.(); $('solo').onclick = opponent; $('keep').onclick = keepScreen; $('online').onclick = openOnline;
const resume = () => { wake(); paused = false; if (net) net.paused = false; $('menu').hidden = true; refit(); };
const pause = () => { if (!attract && !paused && g.phase !== 'over') { paused = true; if (net) { net.paused = true; net.tick(1); } if (hiss) hiss.gain.value = 0; screen({ head: 'Paused', sub: [`Version ${VERSION}`, howsLine()].filter(Boolean).join('. '), how: true, level: mode === 'single', next: ['Keep playing', resume], cancel: ['Leave the match', home] }); } };
$('pause').onclick = pause; document.addEventListener('visibilitychange', () => document.hidden && pause());
const setLevel = l => { level = l; store.set('rod-level', l); for (const b of $('level').children) b.setAttribute('aria-pressed', b.dataset.l === l); if (!attract && mode === 'single' && g.phase !== 'over') { g.brains[1] = styled(LEVELS[l], foe.style); if (RANK[l] < RANK[fought]) fought = l; } redraw?.(); };
$('level').onclick = e => { const l = e.target.dataset.l; if (l) setLevel(l); };
function shirt(t) { return `<svg viewBox="0 0 42 36" aria-hidden="true"><path d="M13 2 2 9l4 10 5-3v18h20V16l5 3 4-10-11-7q-8 5-16 0z" fill="${t.shirt}" stroke="#0004"/><path d="M11 24h20v5H11z" fill="${t.trim}"/><path d="m3.4 12.5 1.7 4.3 4.7-2.7-1.7-4.2zM38.6 12.5l-1.7 4.3-4.7-2.7 1.7-4.2z" fill="${t.trim}"/></svg>`; }
$('teams').innerHTML = TEAMS.map(t => `<button data-t="${t.id}">${shirt(t)}<i></i>${t.name}</button>`).join('');
// The same shirts choose your team and your opponent. Your own can't be your opponent.
function showTeam() { for (const b of $('teams').children) { const id = b.dataset.t, n = picking && pucks[id] || 0; b.setAttribute('aria-pressed', id === (picking ? pick : mine)?.id); b.hidden = picking && id === mine.id; b.querySelector('i').className = METAL[n]; b.setAttribute('aria-label', team(id).name + (n ? `, ${METAL[n]} puck` : '')); } }
$('teams').onclick = e => { const b = e.target.closest('button'); if (!b) return; if (picking) { pick = team(b.dataset.t); if (pick === mine) pick = null; opponent(); return; } mine = team(b.dataset.t); pick = null; store.set('rod-team', mine.id); if (foe === mine) foe = team(mine.id === 'fin' ? 'swe' : 'fin'); showTeam(); if (invited) { dress(); return; } home(); };
const showSound = () => { $('sound').setAttribute('aria-pressed', sound); $('wave').setAttribute('d', sound ? 'M15 6q3 4 0 8M18 3q5 7 0 14' : 'M15 7l5 6M20 7l-5 6'); };
$('sound').onclick = () => { sound = !sound; store.set('rod-sound', sound ? '1' : '0'); wake(); showSound(); };

// ---------- playing a friend online ----------
const use = n => Promise.resolve(self.claude?.use?.(n)).catch(() => null), roomP = use('room'), userP = use('user'), names = new Map(); let netGame = 1;
async function learnNames(ids) { // names belong to people: ask for them each time, never store them
  const u = await userP; if (!u) return; const fresh = await u.profiles(ids.filter(Boolean)); for (const id in fresh) if (fresh[id].name) names.set(id, fresh[id].name.split(' ')[0].slice(0, 14));
}
const nameOf = p => names.get(p.by) || 'Your friend';
function goOffline() { openOnline.now = null; if (lobby) { lobby.leave(); lobby = null; } if (link) { link.leave(); link = null; } if (net) { net.end(); net = null; } $('people').replaceChildren(); }
// Inside Claude, friends find each other in the page's room. On the open web you send a link instead.
const web = !self.claude?.use; let invited = web && isCode(location.hash.slice(1)) ? location.hash.slice(1) : '';
async function openLink(code) { // no code: you invite. A code: you were invited
  wake(); goOffline(); if (!attract) startAttract(); $('bar').hidden = true; film = null; $('film').hidden = true; paused = false;
  const host = !code, token = openOnline.now = {}, here = () => openOnline.now === token; code ||= newCode(); const url = location.href.split('#')[0] + '#' + code;
  const say = t => { $('sub').textContent = t; }, wait = 'Waiting for your friend. Keep the game open';
  const send = async () => { try { if (navigator.share) await navigator.share({ title: 'Rod hockey', text: 'Play me at rod hockey!', url }); else { await navigator.clipboard.writeText(url); say('Link copied. Send it to your friend'); return; } } catch (e) { if (e?.name === 'AbortError') return; $('people').replaceChildren(Object.assign(document.createElement('p'), { textContent: url })); say('Copy this link and send it to your friend'); return; } if (here()) say(wait); };
  screen({ head: host ? 'Play a friend' : 'Joining\u2026', sub: host ? 'Send the link. Your friend just taps it to play, no app or account needed' : 'Looking for your friend', people: true, next: host ? ['Send the link', send] : null, cancel: ['Main menu', home] });
  const slow = setTimeout(() => { if (here() && !host) say('Your friend isn\u2019t there yet. Ask them to keep the game open on the invite screen'); }, 9000);
  const l = await meet({ code, host, hello: { v: 1, team: mine.id }, onState(what, said) {
    if (!here()) return; if (what === 'full') { clearTimeout(slow); say('Someone else is already playing with this link. Ask for a new one'); goAway(); }
    if (what === 'met') { clearTimeout(slow); friend = { name: 'Your friend', team: team(String(said?.team)).id }; link = null; openOnline.now = null; invited = ''; if (location.hash) history.replaceState(null, '', location.pathname + location.search); queueMicrotask(() => { net = createMatch(l, g, { host, peer: host ? 'guest' : 'host', happened }); play('online'); }); }
  } }); const goAway = () => { l.leave(); if (link === l) link = null; }; if (!here()) { if (!net) l.leave(); return; } link = l;
}
function beInvited() { screen({ head: 'You\u2019re invited!', sub: 'Choose your team and play your friend', teams: true, next: ['Join the match', () => openLink(invited)], cancel: ['Not now', () => { invited = ''; history.replaceState(null, '', location.pathname + location.search); home(); }] }); }
async function openOnline() {
  if (web) return openLink();
  wake(); goOffline(); if (!attract) startAttract(); $('bar').hidden = true; film = null; $('film').hidden = true; paused = false;
  const say = t => { $('sub').textContent = t; }; screen({ head: 'Play a friend', sub: 'Connecting\u2026', people: true, cancel: ['Main menu', home] });
  const token = openOnline.now = {}, here = () => openOnline.now === token && !$('people').hidden, room = await roomP; if (!here()) return;
  if (!room) { say('Online play needs you both to be signed in to Claude and to open the game there.'); return; }
  let drawn = null; const l = createLobby(room, mine.id, {
    async list(all) {
      if (!here()) return; if (!all) { say('Lost the connection. Go back and try again.'); return; }
      const draw = () => { const key = JSON.stringify(all.map(p => [p.peer, nameOf(p), p.team, p.asks, p.asked])); if (!here() || key === drawn) return; drawn = key; /* a list redrawn under a finger loses the tap */ say(!all.length ? 'No one else is here yet. Ask your friend to open the game and press Play a friend.' : all.some(p => p.asks) ? 'Tap to say yes' : 'Tap a friend to ask for a match');
        $('people').replaceChildren(...all.map(p => { const b = document.createElement('button'), n = document.createElement('b'), t = document.createElement('span'); n.textContent = nameOf(p); t.textContent = p.asks ? 'wants to play you' : p.asked ? 'asked, waiting for an answer' : `plays ${team(p.team).name}`; b.className = p.asks ? 'main' : ''; b.append(n, t); b.onclick = () => { wake(); l.press(p.peer); }; return b; })); };
      draw(); await learnNames(all.map(p => p.by)); draw();
    },
    async start({ name, host, peer, by, team: t }) {
      if (!here()) return; say('Starting\u2026'); $('people').replaceChildren(); await learnNames([by]);
      let link; try { link = await room.join(name); } catch { say('Could not start the match. Go back and try again.'); return; } if (!here()) { link.leave().catch(() => {}); return; }
      friend = { name: nameOf({ by }), team: team(t).id }; net = createMatch(link, g, { host, peer, happened }); play('online');
    },
  }); lobby = l; const beat = () => { if (lobby === l && l.beat()) setTimeout(beat, 1000); else if (lobby === l) lobby = null; }; setTimeout(beat, 1000);
}
function online(dt) { // once a frame while playing online
  const h = [...hands.values()][0]; net.tick(dt, live() && h ? h.f.id : -1);
  if (net.far.bye || (net.far.gone && net.quiet > 8) || net.quiet > 25) { const n = friend.name, left = net.far.bye; goOffline(); attract = false; startAttract(); film = null; $('film').hidden = $('bar').hidden = true; paused = false; screen({ head: left ? `${n} left` : 'Lost the connection', sub: left ? 'The match is over' : `${n} can\u2019t be reached`, next: ['Play a friend', openOnline], cancel: ['Main menu', home] }); return; }
  if (ended) { if (net.host && net.bothAgain) { net.next(); play('online'); } else if (!net.host && net.latest > netGame) play('online'); else if (net.far.again === net.game && !net.wantsAgain) $('sub').textContent = `${friend.name} wants to play again`; return; }
  if (!paused && !film) { if (net.far.paused) tip(`${friend.name} has paused`, 400); else if (net.quiet > 1 && net.quiet < 2.5) tip('Reconnecting\u2026', 400); else if (net.quiet > 2.5 || net.far.gone) tip(`Waiting for ${friend.name}\u2026`, 400); }
  if (film && !net.host && (net.phase === 'drop' || net.phase === 'play') && film.t > film.hit) endFilm(); // the host has moved on
}
roomP.then(room => room?.onPeers(({ peers }) => { const n = peers.filter(p => !p.sameTab && p.presence?.rod?.team).length; $('online').textContent = n ? `Play a friend (${n} here)` : 'Play a friend'; }, () => {}));

// ---------- a coach for the first match ----------
let tapped = store.get('rod-tapped', '') === '1', tapShot = store.get('rod-tapshot', '') === '1', coach = 3, slid = 0, lost = 0, tipT, said = '';
const LESSONS = ['slide', 'pass', 'shot'], STEPS = ['Slide up or down to skate', 'Flick at a team-mate to pass', 'Tap to shoot'], done = new Set();
function tip(s, ms) { const t = $('tip'); if (s !== said || t.hidden) { said = s; t.firstChild.textContent = s; t.hidden = false; t.style.opacity = 1; } clearTimeout(tipT); if (ms) tipT = setTimeout(() => { t.hidden = true; said = ''; }, ms); }
function learn(k, n = 0) { // in any order: whoever shoots first is not asked to shoot again
  if (coach > 2) return; if (k === 'slide' && (slid += n) < 60) return;
  if (!LESSONS.includes(k) || done.has(k)) return; done.add(k); lost = 0; coach = LESSONS.findIndex(q => !done.has(q));
  if (coach < 0) { coach = 3; store.set('rod-taught-4', '1'); tip('Your thumb can stay down. Have fun!', 3000); }
}
const teach = dt => { // someone who can't get a flick to work is shown the slow way
  if (g.phase !== 'play') return; if (!tapped && g.owner?.team === 1) { tip('Tap to lunge for the puck', 1200); return; }
  if (coach > 2 && !tapShot && g.owner?.team === 0 && !g.owner.goalie && g.owner.z < 0) { tip('Tap to shoot', 1200); return; }
  if (coach > 2) return; const mine = g.owner?.team === 0, step = g.owner?.goalie ? 1 : coach; /* a goalie can only pass */ if (mine) lost += dt;
  tip(!mine ? 'Slide to the puck to win it' : step && lost > 7 ? 'Or drag slowly to aim, then let go' : STEPS[step]);
};

// ---------- hands ----------
// What a stroke means is worked out in hands.js. Here it reaches the players.
const hands = new Map(), waiting = new Set(); let thumbs = {}; // waiting: fingers still down after a goal, a replay or a pause. They play on once play does
const halted = () => net && (net.paused || net.far.paused || net.far.gone || net.quiet > 2.5 || !net.ready); // online: one phone is away, so both wait
const live = () => !attract && !paused && !film && $('menu').hidden && !halted();
function release() { for (const id of hands.keys()) waiting.add(id); hands.clear(); g.held.clear(); }
const taken = (f, me) => [...hands.values()].some(h => h !== me && h.f === f);
const useful = f => !f.goalie && !g.owner?.goalie && f.path.near(g.puck.x, g.puck.z).dist < 9; // could he get at the puck from his slot?
function choose(team, x, y, me) {
  const own = g.owner || g.pass?.to; // whoever has the puck, or is about to, comes first
  if (own?.team === team && !taken(own, me)) return { f: own, auto: true };
  // A thumb resting on the board must not pick a man by accident, so only one who can reach the puck counts. A second finger may take anyone but the goalie, who would stand still under it.
  const second = [...hands.values()].some(h => h !== me && h.team === team); let best = null, bd = second ? 34 : 26;
  for (const f of g.figs) if (f.team === team && !f.goalie && !taken(f, me) && (second || useful(f))) { const [a, b] = view.screen(f), d = Math.hypot(a - x, b - y); if (d < bd) { bd = d; best = f; } }
  if (best) return { f: best, auto: false, second };
  const f = g.active(team); return taken(f, me) ? null : { f, auto: true };
}
function take(h, p) { if (h.f && h.f !== p.f) g.held.delete(h.f.id); h.f = p.f; h.auto = p.auto; h.second = p.second; h.aimed = null; g.held.add(p.f.id); }
function follow(h) { // one thumb can stay down: it goes with the puck from man to man
  if (g.phase !== 'play') return; if (!h.auto && !h.second && !useful(h.f)) h.auto = true;
  const own = g.owner || g.pass?.to, mate = own?.team === h.team ? own : null, f = mate || (h.auto ? g.active(h.team) : h.f);
  if (f && f !== h.f && !taken(f, h)) { take(h, { f, auto: true }); h.hand.swap(); }
}
const has = h => g.owner === h.f ? 'puck' : g.pass?.to === h.f ? 'soon' : '';
const kind = h => ({ slot: h.f.path.len, fixed: h.f.goalie });
// An aim keeps its target until the thumb clearly points at another one. What is shown is what is sent.
function steady(h, dx, dy, power) {
  const s = h.team ? -1 : 1, [x, z] = view.toIce(h.f, dx * s, dy * s), same = r => h.aimed && r.kind === h.aimed.kind && r.to === h.aimed.to;
  let dir = [x, z], r = g.read(h.f, x, z, power);
  if (!same(r)) for (const a of [-0.09, 0.09]) { const c = Math.cos(a), n = Math.sin(a), q = [x * c - z * n, x * n + z * c], w = g.read(h.f, ...q, power); if (same(w)) { dir = q; r = w; break; } }
  h.aimed = r; return { dir, r };
}
function obey(h, list) {
  const s = h.team ? -1 : 1;
  for (const [what, a, b, power, aimed] of list) {
    if (what === 'slide') { if (!h.f.goalie) g.push(h.f, a); if (h.team === 0 && g.owner === h.f) learn('slide', b); }
    else if (what === 'flick') { if (has(h)) { const [x, z] = aimed ? steady(h, a, b, power).dir : view.toIce(h.f, a * s, b * s), k = g.flick(h.f, x, z, power); if (h.team === 0) learn(k === 'rim' ? 'pass' : k); } h.aimed = null; }
    else if (what === 'tap') { // go for it: a shot with the puck, a lunge without. A tap begun before he had the puck was meant as a lunge
      if (has(h) && !h.began) continue; const k = g.tap(h.f); if (h.team === 0 && (k === 'shot' || k === 'queued')) { learn('shot'); if (!tapShot) { tapShot = true; store.set('rod-tapshot', '1'); } }
    } else g.poke(h.f); // a sideways flick lunges too
  }
}
function aiming() {
  for (const h of hands.values()) { const a = h.hand.aim; if (a && a.l > 20 && g.owner === h.f && !h.f.rel) return { ...steady(h, a.dx, a.dy, a.power).r, power: a.power }; h.aimed = null; }
  return null;
}
const c = $('c'), own = (h, e) => h.team ? [innerWidth - e.clientX, innerHeight - e.clientY] : [e.clientX, e.clientY]; // as seen from that player's end
c.addEventListener('pointerdown', e => {
  e.preventDefault(); wake(); try { c.setPointerCapture(e.pointerId); } catch {}
  if (film && !paused && !net) { if (performance.now() - film.from > 450) endFilm(); } /* a tap from the last scramble must not skip it */ else if (live()) { touch(e); return; } waiting.add(e.pointerId);
});
function touch(e) { // a finger starts to steer
  const h = { team: 0 }, p = choose(h.team, e.clientX, e.clientY, h); if (!p) return;
  const side = e.clientX > innerWidth / 2 ? 1 : -1, thumb = thumbs['side' + side] ??= newThumb(side); // left or right thumb, going by where it rests
  h.hand = createHand(thumb, e.timeStamp, ...own(h, e)); take(h, p); h.began = has(h); hands.set(e.pointerId, h);
}
c.addEventListener('pointermove', e => { if (live() && waiting.delete(e.pointerId)) touch(e); const h = hands.get(e.pointerId); if (!h || !live()) return; follow(h); obey(h, h.hand.move(e.timeStamp, ...own(h, e), has(h), kind(h))); });
function lift(e, done) {
  waiting.delete(e.pointerId); const h = hands.get(e.pointerId); if (!h) return; if (done && live()) { follow(h); obey(h, h.hand.up(e.timeStamp, has(h))); }
  hands.delete(e.pointerId); g.held.delete(h.f.id);
  const left = [...hands.values()].filter(q => q.team === h.team); if (left.length === 1) left[0].second = false; // the only finger left follows the play again
}
c.addEventListener('pointerup', e => lift(e, true)); c.addEventListener('pointercancel', e => lift(e, false));
for (const n of ['touchstart', 'touchmove']) c.addEventListener(n, e => e.preventDefault(), { passive: false });
for (const n of ['gesturestart', 'contextmenu', 'dblclick']) document.addEventListener(n, e => e.preventDefault());
const keys = new Set(), aim = (t, x, z) => { const f = g.active(t); if (!f) return; const k = g.flick(f, x, z, 0.5); if (t === 0) learn(k); };
const shot = t => { const f = g.active(t); if (!f) return; if (g.owner === f) { const k = g.figs[t ? 0 : 6], r = g.flick(f, (k.x > 0 ? -3.6 : 3.6) - f.x, f.up * 33 - f.z, 0.6); if (t === 0) learn(r); } else g.poke(f); };
addEventListener('keydown', e => {
  if (e.code === 'Escape') { paused ? resume() : pause(); return; } if (!live()) return;
  if (/^(Arrow|Space)/.test(e.code)) e.preventDefault(); if (e.repeat) return; keys.add(e.code);
  if (e.code === 'ArrowLeft') aim(0, -1, -0.5); if (e.code === 'ArrowRight') aim(0, 1, -0.5); if (e.code === 'Space') shot(0);
  if (e.code === 'KeyA') aim(0, -1, -0.5); if (e.code === 'KeyD') aim(0, 1, -0.5);
});
addEventListener('keyup', e => keys.delete(e.code)); addEventListener('blur', () => keys.clear());
function keyboard(dt) {
  const on = (...k) => k.some(q => keys.has(q)) ? 1 : 0, u = on('ArrowUp', 'KeyW') - on('ArrowDown', 'KeyS'), f = u && g.active(0);
  if (f) { g.push(f, u * 55 * dt); if (g.owner === f) learn('slide', 200 * dt); }
}

// ---------- go ----------
let last = 0, act = [null, null], partyT = 0;
// Is the phone keeping up? If not, draw less. If that didn't help, it wasn't the drawing (a phone saving battery stops at 30 pictures a second), so put it back.
const pace = { sum: 0, n: 0, ms: 16, before: 0, done: false };
function keepUp(ms) {
  if (ms > 3000 || document.hidden) { pace.sum = pace.n = 0; return; } pace.sum += Math.min(ms, 100); if (++pace.n < 8 || pace.sum < 700) return; /* one hiccup counts for little */ pace.ms = pace.sum / pace.n; pace.sum = pace.n = 0; if (pace.done || clock < 1) return;
  if (pace.before && pace.ms > pace.before * 0.9 && pace.ms < 36) { view.lighten(view.easy - 1); pace.done = true; return; }
  if (pace.ms > 23) { pace.before = pace.ms; if (view.lighten(view.easy + 1)) pace.sum = pace.n = 0; else pace.done = true; } else pace.before = 0;
}
// A phone left alone while waiting for a friend would go dark and drop the line.
let lit = null; const stayLit = async () => { try { if (!document.hidden && (link || net) && !lit) { lit = await navigator.wakeLock.request('screen'); lit.addEventListener('release', () => { lit = null; }); } else if (lit && !link && !net) lit.release(); } catch {} }; setInterval(stayLit, 3000);
const howsLine = () => { const l = net?.link; if (!l?.ping) return ''; return `${l.direct ? 'Direct connection' : 'Through the relay'}, ${l.ping} ms. ${Math.round(1000 / pace.ms)} pictures a second`; };
function tick(now) {
  requestAnimationFrame(tick); const wall = Math.min(0.05, (now - last) / 1000 || 0.016), dt = slowT > 0 && !film ? wall * slowK : wall; keepUp(now - last); last = now;
  if (live()) {
    keyboard(wall); teach(wall);
    for (const h of hands.values()) { follow(h); obey(h, h.hand.tick(performance.now(), has(h), kind(h))); }
    for (let t = 0; t < 2; t++) { const h = [...hands.values()].find(q => q.team === t); act[t] = h ? h.f : g.brains[t] || (net && t) ? null : g.active(t); }
  } else act = [null, null];
  if (net) online(wall);
  let shot = null, seen = null;
  if (!paused) {
    if (film) {
      film.t += dt * (film.t > film.hit - 0.32 && film.t < film.hit + 0.1 ? 0.24 : 0.5);
      if (film.t > film.end) endFilm(); else { seen = frames(film.t); shot = film.shot; }
    } else {
      slowT -= wall; if (net && !net.host) net.look(dt); else if (!halted()) g.step(dt); clock += dt;
      if (net && !net.host && g.phase === 'over' && !ended && !attract) finish(g.winner);
      if (!attract && (g.phase === 'play' || g.phase === 'goal')) { tape.push(snap(spare.pop() || blank(), true)); while (tape[0].t < clock - 3.4) spare.push(tape.shift()); }
      else while (tape.length) spare.push(tape.pop()); // a replay must not reach back past a face-off
      if (g.phase === 'goal' && !attract && scored && clock - scored > 1.15) {
        film = { t: Math.max(struck() - 0.4, scored - 1.25, tape[0].t), from: performance.now(), hit: scored, end: scored + 0.3, shot: { replay: g.scorer ? 1 : -1 } }; film.shot.side = view.bestSide(tape.filter(q => q.t >= film.t && q.t <= film.hit + 0.05), film.shot.replay); scored = 0; $('film').hidden = false; $('skip').hidden = !!net; $('bar').hidden = true; $('tip').hidden = true; view.cutTrail(); release();
      }
    }
    if (intro < 1) intro = Math.min(1, intro + dt / 1.7);
    if (partyT > 0) { if (Math.floor(partyT * 2) !== Math.floor((partyT - dt) * 2)) view.party(0, 60); partyT -= dt; }
  } else if (film) { seen = frames(film.t); shot = film.shot; }
  if (!shot && intro < 1) shot = { intro };
  if (hiss) hiss.gain.value = sound && !attract && !paused && !film && !g.owner && g.phase === 'play' ? Math.min(0.09, Math.hypot(g.puck.vx, g.puck.vz) / 1500) : 0;
  view.draw(paused ? 0 : dt, act, seen || snap(current), live() ? aiming() : null, shot);
}
setLevel(level); showTeam(); showSound(); $('bar').hidden = true;
try {
  const [{ createView }] = await Promise.all([import('./view.js'), document.fonts?.load('800 40px "Barlow Condensed"').catch(() => {})]);
  view = createView(c, g); for (const b of document.querySelectorAll('.go button')) b.disabled = false; startAttract(); home(); if (invited) beInvited(); addEventListener('hashchange', () => { const c = location.hash.slice(1); if (web && isCode(c)) { invited = c; home(); beInvited(); } }); new ResizeObserver(refit).observe(document.body); requestAnimationFrame(tick);
} catch (e) { console.error(e); $('head').textContent = 'The board could not load'; $('sub').textContent = 'This needs 3D graphics (WebGL) and a connection. Try reloading the page.'; for (const b of document.querySelectorAll('.go button')) b.disabled = true; }
self.__rod = { g, view, happened, get act() { return act; }, get film() { return film; }, get coach() { return coach; }, get net() { return net; } };
