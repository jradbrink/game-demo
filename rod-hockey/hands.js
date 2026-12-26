// What a thumb means: slides, flicks, aims and taps. No page and no game in here, so it can be tested on its own.
// Pixels and milliseconds, seen from the player's own side (up is away from them). Nothing here needs the thumb to lift.

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const ramp = (v, a, b) => { const k = clamp((v - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));

const QUICK = 0.6; // faster than this (pixels a millisecond) might be the start of a flick
const HOLD = 60, WAIT = 110; // so the man waits this long to find out instead of jerking first, longer if the stroke is already dying
const LINE = 0.6; // radians off upright where sliding ends and aiming begins
// A brisk slide is always upright, so an upright stroke has to be clearly quicker to count as a flick.
const flickSpeed = tilt => 1.3 - 0.45 * ramp(tilt, 0.45, 1.0);

// Thumbs swing on an arc, so "straight up" leans towards the thumb's own side. Start with a guess, then learn it from slides.
export const newThumb = side => ({ lean: 0.14 * side });
export function straighten(thumb, dx, dy) { // full correction near upright, none sideways
  const a = Math.atan2(dx, -dy), l = Math.hypot(dx, dy), b = a - thumb.lean * Math.cos(a) ** 2;
  return [Math.sin(b) * l, -Math.cos(b) * l];
}
const tiltOf = (dx, dy) => Math.atan2(Math.abs(dx), Math.abs(dy));

// Centimetres along the slot for each pixel. Slow is exact, brisk reaches further, long slots get a bit more.
export const gain = (speed, slot = 40) => (0.22 + 0.16 * ramp(speed, 0.25, 0.9)) * clamp(slot / 40, 1, 1.35);

// has: 'puck' (he has it), 'soon' (a pass is on its way to him) or '' (neither). fixed: he can't slide up and down (the goalie).
// Every call returns a list of [what, ...]: slide (cm, pixels), flick (dx, dy, power), swing, tap.
export function createHand(thumb, t0, x0, y0) {
  let x = x0, y = y0, t = t0, log = [[t0, x0, y0]], far = 0;
  let ax = x0, ay = y0, mode = '', had = null; // the anchor that drags are measured from
  let ry = y0, slack = 5; // the slide trails the finger by a hair, which swallows jitter
  let quick = 0, peak = 0, tired = false, ready = null, spent = null, mute = 0, hush = 0, seen = [], lx = x0, ly = y0;
  const h = { aim: null };

  const speed = () => { // over the last couple of frames
    const p = log.findLast(q => t - q[0] >= 22) || log[0]; return Math.hypot(x - p[1], y - p[2]) / Math.max(8, t - p[0]);
  };
  function stroke() { // back to where this stroke set off: a pause or a turn ends it
    const p = log.findLast(q => t - q[0] >= 22) || log[0], a = Math.atan2(x - p[1], y - p[2]), v = speed(); let i = log.length - 1;
    while (i > 0) {
      const [s, u, w] = log[i - 1], dx = log[i][1] - u, dy = log[i][2] - w, d = Math.hypot(dx, dy);
      if (d / Math.max(1, log[i][0] - s) < v * 0.15 || (d > 2 && Math.abs(wrap(Math.atan2(dx, dy) - a)) > 1)) break; i--;
    }
    return { dx: x - log[i][1], dy: y - log[i][2], d: Math.hypot(x - log[i][1], y - log[i][2]), ms: t - log[i][0], v };
  }
  const short = s => { const k = ramp(tiltOf(...straighten(thumb, s.dx, s.dy)), 0.45, 1); return t > mute && peak > 1 - 0.3 * k && s.d > 26 && s.ms < 120 + 25 * k; }; // over almost at once: a gentle flick, since slides last longer
  function anchor() { ax = x; ay = ry = y; slack = 3; mode = ''; h.aim = null; seen = []; quick = 0; tired = false; }
  function slide(out, slot) {
    if (hush) { if (t < hush && (t < hush - 180 || speed() > 0.2)) { ry = y; return; } hush = 0; }
    const d = y - ry; if (Math.abs(d) <= slack) return;
    const px = d - Math.sign(d) * slack; ry += px; slack = 1.2; out.push(['slide', -px * gain(speed(), slot), Math.abs(px)]);
  }
  function fire(out, s) { // once per stroke. The rest of it, and the trip back, mean nothing
    const [dx, dy] = straighten(thumb, s.dx, s.dy);
    out.push(had ? ['flick', dx, dy, clamp((Math.max(s.v, peak, ready?.v || 0) - 0.8) / 2, 0, 1)] : ['swing']);
    anchor(); peak = 0; ready = null; spent = { t, a: Math.atan2(s.dx, s.dy), d: Math.max(60, s.d) };
  }
  // After a flick: true while the thumb finishes the stroke, waits to see where the puck goes, or swings back to where it was comfortable.
  function resting() { // (a really hard flick back is meant, though: that is a one-two. The straighter back, the harder it must be)
    const v = speed(), age = t - spent.t, p = log.findLast(q => t - q[0] >= 22) || log[0], turn = Math.abs(wrap(Math.atan2(x - p[1], y - p[2]) - spent.a)), from = spent.back, hard = v > 0.95 + 0.6 * ramp(turn, 1.6, 2.7);
    if (from) { if (!(spent.idle && had && hard) && v > 0.12 && t - from.t < 500 && Math.hypot(x - from.x, y - from.y) < spent.d + 60) return true; }
    else if (v < 0.12) { spent.idle ||= age > 60; if (age < 1200) return true; }
    else if (turn > 1.7 && age < 1200 && (had || !spent.idle)) { spent.back = { t, x, y }; return true; }
    else if (!spent.idle && age < 320 && !(v > 0.3 && turn > 0.9)) return true;
    if (!hard && (from || turn > 1.4)) mute = t + 300; // still on its way back: it may slide him, but not send the puck
    if (!spent.idle || (from && !hard)) log = [[t, x, y]];
    spent = null; anchor(); return false;
  }
  const settle = has => {
    if (had === null) had = has; // the puck came or went under a moving thumb: keep sliding, but this stroke can't fire
    if (!!has === !!had) { had = has; return; } had = has; ax = x; ay = y; h.aim = null; seen = []; ready = null; if (!spent) { tired = true; mode = speed() > 0.15 ? 'slide' : ''; }
  };

  h.move = (time, nx, ny, has, { slot = 40, fixed = false } = {}) => {
    const out = [];
    if (time - t > 45) { log = [[time - 40, x, y]]; if (tired || quick) { tired = false; quick = 0; } } // it had stopped: a new stroke
    far = Math.max(far, Math.hypot(nx - x0, ny - y0)); t = time; x = nx; y = ny; log.push([t, x, y]); while (log.length > 2 && t - log[0][0] > 220) log.shift();
    settle(has);
    if (spent && resting()) { ax = x; ay = ry = y; return out; }
    const s = stroke(), [cx, cy] = straighten(thumb, s.dx, s.dy), tilt = tiltOf(cx, cy);

    // Is it a flick? Without the puck only a sideways one counts, and swings.
    const fast = s.v >= flickSpeed(fixed ? 1.6 : tilt) && s.d >= 28 && (t > mute || s.v > 1.7) && (had || tilt > 0.9);
    const inward = h.aim && h.aim.dx * s.dx + h.aim.dy * s.dy < 0; // dragging an aim back to cancel it
    if (ready) { ready.v = Math.max(ready.v, s.v); if (s.v < ready.v * 0.93 || t - ready.t >= 24 || s.d > 75) fire(out, s); return out; }
    if (fast && !tired && !inward) { ready = { t, v: s.v }; if (s.d > 75) fire(out, s); return out; } // a frame or two more tells the power and direction better
    if (s.v > QUICK && !quick) { quick = t; peak = 0; }
    if (quick) {
      peak = Math.max(peak, s.v);
      if (!tired && s.v < peak * 0.6 && short(s) && (had || tilt > 0.9) && !inward) { fire(out, s); return out; }
      if (t - quick > (s.v < peak * 0.9 ? WAIT : HOLD)) tired = true;
      if (s.v < 0.35) { quick = 0; tired = false; }
    } else if (s.v < 0.35) tired = false;
    const wait = (quick && !tired) || (had && !tired && s.ms < 55 && s.v > 0.28); // speeding up this soon looks like a flick too

    if (!had) { h.aim = null; ax = x; ay = y; if (!wait || tilt < 0.9) slide(out, slot); return out; }
    // With the puck, the first bit of a drag decides: upright slides, sideways or diagonal aims.
    const [dx, dy] = straighten(thumb, x - ax, y - ay), l = Math.hypot(dx, dy), lie = tiltOf(dx, dy);
    if (h.aim) follow();
    else if (wait) return out;
    else if (mode !== 'slide') {
      if (fixed) { if (l > 14) follow(true); }
      else if (l > 7 && lie < 0.35 || l > 14 && lie < LINE) mode = 'slide';
      else if (l > (lie < 0.85 ? 20 : 14)) follow(true); // near the line, wait for a little more before choosing
    } else if (l > 24 && lie > 1) follow(true); // he was sliding, and turned sideways
    else if (l > 27) { // the anchor trails the finger like a rope, so a turn is noticed wherever it happens
      thumb.lean = clamp(thumb.lean + clamp(wrap(Math.atan2(y > ay ? ax - x : x - ax, Math.abs(y - ay)) - thumb.lean), -0.3, 0.3) * 0.03, -0.35, 0.35);
      ax = x - (x - ax) / l * 27; ay = y - (y - ay) / l * 27;
    }
    if (mode === 'slide' && !h.aim) slide(out, slot);
    return out;
  };
  function follow(first) { // a drag that aims. Smoothed, so the line doesn't tremble
    if (first) { lx = x; ly = y; seen = []; ry = y; mode = 'aim'; }
    const last = seen.at(-1), k = last ? 1 - Math.exp(-(t - last.t) / 30) : 1; lx += (x - lx) * k; ly += (y - ly) * k;
    const dx = lx - ax, dy = ly - ay, l = Math.hypot(dx, dy); h.aim = { t, dx, dy, l, power: clamp((l - 25) / 90, 0, 1) }; seen.push(h.aim); if (seen.length > 40) seen.shift();
  }
  // Call every frame too: a finger that stops dead sends no more events.
  h.tick = (time, has, { slot = 40, fixed = false } = {}) => {
    const out = []; if (ready && time - ready.t >= 30) { fire(out, stroke()); return out; }
    if (quick && !tired && !spent && time - t > 24) { const s = stroke(); if (short(s) && (had || tiltOf(s.dx, s.dy) > 0.9) && !(h.aim && h.aim.dx * s.dx + h.aim.dy * s.dy < 0)) { fire(out, s); return out; } }
    if (time - t > 45) { if (spent) spent.idle = true; if (spent && (spent.back || time - spent.t > 1200)) { spent = null; log = [[t, x, y]]; anchor(); } settle(has);
      if (quick && !h.aim && !spent && had && !fixed && tiltOf(...straighten(thumb, x - ax, y - ay)) < LINE) { mode = 'slide'; slide(out, slot); } // it was a short slide after all
      quick = 0; tired = false; if (h.aim && time - t > 90 && Math.hypot(x - lx, y - ly) > 0.5) { t = time; follow(); } }
    return out;
  };
  h.up = (time, has) => {
    const out = [], still = time - t; settle(has); if (spent) return out;
    if (ready) { fire(out, stroke()); return out; }
    const s = stroke(), [cx, cy] = straighten(thumb, s.dx, s.dy), tilt = tiltOf(cx, cy), inward = h.aim && h.aim.dx * s.dx + h.aim.dy * s.dy < 0;
    // Letting go at speed says flick as well, so a gentler one will do.
    if (still < 50 && s.d > 18 && s.ms < 170 && s.v > 0.75 && !inward && (had || tilt > 0.9)) fire(out, s);
    else if (h.aim) { // fingers roll as they lift: use the line as it was a moment before
      const a = seen.findLast(q => time - q.t >= 45) || seen[0]; if (h.aim.l > 20 && Math.hypot(x - ax, y - ay) > 18) out.push(['flick', a.dx, a.dy, a.power, true]);
    } else if (far < 10 && time - t0 < (has ? 230 : 280)) out.push(['tap']);
    return out;
  };
  // Another man under the same thumb: carry on from here.
  // Nobody reacts within a fifth of a second, so a slide under way, or begun at once, was meant for the man before. It would
  // send this one the wrong way as often as not, so it is dropped: he goes after the puck by himself meanwhile.
  h.swap = () => { if (!had) hush = t + 380; ax = x; ay = y; h.aim = null; seen = []; if (!spent) mode = ''; };
  return h;
}
