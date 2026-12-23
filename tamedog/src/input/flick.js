// Flick mode: the same tricks without throwing anything. Swipe the board to
// send it, then tap when it comes round level. What it does in the air is a
// real rotation path, read by the same trick namer as a thrown phone.

import { RAD, clamp, qFromAxisAngle, qMul, qNormalize, yawQuat } from '../core/quat.js';
import { withRates } from '../core/sim.js';
import { classify, gradeLanding, grabFrom, parseId, turnWord } from '../core/tricks.js';

const LAG = 0.03; // s between what is on the glass and what the finger does about it
export const LATE = 0.12; // s after touchdown before it counts as a crash

/** Board attitude t seconds into a flight. */
export function flightAt(f, t) {
  let q = yawQuat(f.spin * RAD * t);
  if (f.flip) q = qMul(q, qFromAxisAngle(f.axis, f.flip * RAD * t));
  else if (f.lean) { const s = Math.sin(f.spin * RAD * t); q = qMul(qFromAxisAngle([1, 0, 0], f.lean * RAD * s * s), q); }
  return qNormalize(q);
}

export const heightAt = (f, t) => 4 * f.h * (t / f.T) * (1 - t / f.T);

/** Moments the board comes round level, with the degrees a landing there is worth. */
export function levels(f) {
  const out = [];
  const step = f.flip ? 360 / Math.abs(f.flip) : Math.abs(f.spin) > 1 ? 180 / Math.abs(f.spin) : null;
  if (!step) return [{ t: f.T * 0.8, deg: 0, flips: 0 }];
  for (let i = 1; i * step < f.T + 0.02; i++) {
    const spun = Math.abs(f.spin) * i * step; const off = Math.abs(spun / 180 - Math.round(spun / 180));
    if (off < 0.02) out.push({ t: i * step, deg: Math.round((f.flip ? 360 * i : 0) + spun), flips: f.flip ? i : 0 });
  }
  return out;
}

const straightAir = () => ({ T: 1.1, h: 1.1, spin: 0, flip: 0, axis: null, lean: 0, power: 0.2 });

/**
 * Read a swipe. points: [{x, y, t}] in px and s, relative to the board's centre,
 * y up; size: the shorter side of the screen in px.
 * aim: the trick the game has asked for, if any. A swipe that goes the right way
 * is read as an attempt at it; direction, power and timing stay up to the player.
 * Returns a flight, or null if it was too small to mean anything.
 */
export function readSwipe(points, size, aim = null) {
  if (aim && !aim.flips && !aim.spin && points.length) return straightAir();
  if (points.length < 2) return null;
  const end = points[points.length - 1];
  // The part that matters is the flick at the end.
  let i = points.length - 2; while (i > 0 && end.t - points[i].t < 0.11) i--;
  const a = points[i]; const dt = Math.max(0.016, end.t - a.t);
  const v = [(end.x - a.x) / dt / size, (end.y - a.y) / dt / size]; const speed = Math.hypot(...v);
  const travel = Math.max(...points.map((p) => Math.hypot(p.x - points[0].x, p.y - points[0].y)));
  if (speed < 0.35 || travel < 24) return null;
  const mx = (a.x + end.x) / 2; const my = (a.y + end.y) / 2; const r = Math.hypot(mx, my) || 1;
  const d = Math.abs(mx * v[1] - my * v[0]) / speed; // how far from the centre the stroke passes
  const over = Math.exp(-((d / (size * 0.26)) ** 2)); // 1 through the middle, 0 round the outside
  const turn = (mx * v[1] - my * v[0]) / r; // + is anticlockwise
  const power = clamp((speed - 0.35) / 4.2, 0, 1);
  const rate = 150 + 610 * power ** 0.85;
  return aimed(makeFlight({ over, dir: v, turn: Math.sign(turn) || 1, power, rate }), aim);
}

function aimed(f, aim) {
  if (!aim) return f;
  // Straight flips stay straight; anything meant to spin gets the right amount of it.
  if (f.flip && aim.flips) share(f, aim.spin / 360 / aim.flips);
  else if (!f.flip && aim.spin && !aim.flips) f.lean = aim.cork ? 58 : 0;
  return f;
}

/** over: 0..1 flip share; dir: swipe direction; turn: spin direction. */
export function makeFlight({ over, dir, turn, power, rate }) {
  const f = { T: 1.32 + 0.38 * power, h: 1.25 + 0.75 * power, spin: 0, flip: 0, axis: null, lean: 0, power, turn, rate };
  if (over < 0.32) {
    f.spin = turn * rate;
    if (over > 0.10 && rate > 270) f.lean = 58; // a touch off axis: cork
    return f;
  }
  // Rolls the way you pushed it: sideways over an edge, lengthwise end over end.
  f.axis = Math.abs(dir[0]) >= Math.abs(dir[1]) ? [0, Math.sign(dir[0]), 0] : [-Math.sign(dir[1]), 0, 0];
  return share(f, over > 0.80 ? 0 : over > 0.62 ? 0.5 : over > 0.46 ? 1 : 1.5);
}

// One flick has one lot of energy: the more it spins, the slower it flips.
function share(f, turns) { f.flip = Math.max(285, f.rate / Math.hypot(1, turns)); f.spin = f.turn * f.flip * turns; return f; }

export function pathOf(f, t) {
  const n = Math.max(12, Math.ceil(t * 120)); const p = [];
  for (let i = 0; i <= n; i++) p.push({ t: (i / n) * t, q: flightAt(f, (i / n) * t) });
  return withRates(p, 1);
}

export class FlickInput {
  /** on: { touch(), launch(flight), land(jump), weak() } */
  constructor({ rig, surface, on, now = () => performance.now() / 1000 }) {
    this.kind = 'flick'; this.rig = rig; this.on = on; this.now = now; this.state = 'off';
    surface.addEventListener('pointerdown', (e) => this.#down(e));
    surface.addEventListener('pointermove', (e) => this.#move(e));
    for (const n of ['pointerup', 'pointercancel']) surface.addEventListener(n, (e) => this.#up(e));
    this.surface = surface;
    this.keys = (e) => this.#key(e);
    window.addEventListener('keydown', this.keys); window.addEventListener('keyup', this.keys);
    this.fingers = new Map();
  }

  arm({ stance, switched, grabs = true, aim = null }) { this.stance = stance; this.switched = switched; this.grabs = grabs; this.aim = aim; this.state = 'ready'; this.points = null; this.flight = null; this.hold = null; }
  disarm() { this.state = 'off'; this.points = null; this.flight = null; }
  /** Let go of the page for good. */
  close() { this.disarm(); window.removeEventListener('keydown', this.keys); window.removeEventListener('keyup', this.keys); }

  /** Shorter side of the playing area: swipes are measured against it. */
  get size() { return Math.min(this.rig.w, this.rig.h * 0.62); }
  get middle() { return this.centre || { x: this.rig.w / 2, y: this.rig.h / 2 }; }

  #at(e) { const p = this.rig.local(e); const m = this.middle; return { x: p.x - m.x, y: m.y - p.y, t: this.now() }; }

  #down(e) {
    const p = this.#at(e); const g = this.rig.local(e); this.fingers.set(e.pointerId, { x: (2 * g.x) / this.rig.w - 1, y: 1 - (2 * g.y) / this.rig.h, t0: p.t, t1: Infinity });
    if (this.state === 'ready') { this.points = [p]; this.id = e.pointerId; try { this.surface.setPointerCapture(e.pointerId); } catch { /* synthetic */ } this.on.touch?.(p); } else if (this.state === 'air') this.#tap([...this.fingers.values()].filter((f) => f.t1 === Infinity));
    else if (this.state === 'landed' && this.cur && p.t - this.cur.at < 0.25) this.cur.hits.push(this.fingers.get(e.pointerId));
  }

  #move(e) { if (this.state !== 'ready' || !this.points || e.pointerId !== this.id) return; this.points.push(this.#at(e)); this.on.drag?.(this.points); }

  #up(e) {
    const f = this.fingers.get(e.pointerId); if (f) { f.t1 = this.now(); this.fingers.delete(e.pointerId); }
    if (this.state !== 'ready' || !this.points || e.pointerId !== this.id) return;
    this.points.push(this.#at(e));
    const flight = readSwipe(this.points, this.size, this.aim); this.points = null;
    if (flight) this.launch(flight); else this.on.weak?.();
  }

  // Arrows flip, A and D spin: hold for power, let go to send it. In the air an
  // arrow catches with that grab and space catches without one. When the trick
  // asked for is a Straight Air, any of them just pops.
  #key(e) {
    const k = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1], a: 1, d: -1, A: 1, D: -1 }[e.key]; const down = e.type === 'keydown';
    if (e.metaKey || e.ctrlKey || e.altKey || this.state === 'off') return;
    if (this.state === 'air' && down && !e.repeat && (k || e.key === ' ')) { e.preventDefault(); const p = Array.isArray(k) ? { x: k[0] * 0.9 + (k[0] ? 0 : 0), y: k[1] * 0.9 + (k[0] ? 0.3 : 0) } : { x: 0, y: 0 }; this.#tap([{ ...p, t0: this.now(), t1: Infinity }]); return; }
    if (this.state !== 'ready') return;
    if (this.aim && !this.aim.flips && !this.aim.spin && (k || e.key === ' ')) { if (down && !e.repeat) { e.preventDefault(); this.launch(straightAir()); } return; }
    if (!k) return;
    e.preventDefault();
    if (down && !e.repeat) { this.hold = { key: e.key, at: this.now() }; this.on.touch?.({ x: 0, y: 0 }); } else if (!down && this.hold?.key === e.key) {
      const power = clamp((this.now() - this.hold.at) / 0.8, 0.08, 1); this.hold = null; const rate = 150 + 610 * power ** 0.85;
      this.launch(aimed(makeFlight(Array.isArray(k) ? { over: 1, dir: k, turn: e.shiftKey ? -1 : 1, power, rate } : { over: 0, dir: [1, 0], turn: k, power, rate }), this.aim));
    }
  }

  launch(flight) {
    if (this.switched && flight.axis) flight.axis = flight.axis.map((v) => -v); // the board is facing the other way
    this.flight = flight; this.t0 = this.now(); this.state = 'air'; this.fingers.clear(); this.on.launch?.(flight);
  }

  get aloft() { return this.now() - this.t0; }

  /** Call every frame while in the air. */
  tick() { if (this.state === 'air' && this.aloft > this.flight.T + LATE) this.#finish(this.flight.T, [], true); }

  #tap(hits) { const t = this.aloft - LAG; if (t < 0.18) return; this.#finish(Math.min(t, this.flight.T), hits, false); }

  #finish(t, hits, dropped) {
    const f = this.flight; const opts = { stance: this.stance, switched: this.switched };
    const path = pathOf(f, t); const res = classify(path, opts);
    this.state = 'landed';
    this.cur = { path, res, opts, at: this.now(), hits, dropped, flight: f, ...(dropped ? { bail: 'late', landing: undefined } : gradeLanding(res)) };
    this.on.land?.(this.cur);
  }

  settle(jump) {
    let grab = null;
    if (!jump.bail && this.grabs && jump.hits.length) {
      // On screen the board has been turned round for switch, so the taps are too.
      const h = jump.opts.switched ? jump.hits.map((f) => ({ ...f, x: -f.x, y: -f.y })) : jump.hits; const held = h.some((f) => (f.t1 === Infinity ? this.now() : f.t1) - f.t0 > 0.7);
      grab = grabFrom(h, jump.opts); if (grab === 'melon' && held) grab = 'method';
    }
    return { ...jump, grab };
  }
}

/**
 * The swipe for a trick: { way, side, off, from, to }. way is the direction of
 * the stroke, off how far to the side of the middle it passes, and from/to are
 * its ends relative to the board's middle, in units of FlickInput.size, y up.
 */
export function strokeFor(id, { stance = 'regular', switched = false } = {}) {
  const t = parseId(id); if (!t || id === 'air') return null;
  const mirrored = (stance === 'goofy') !== switched;
  const left = t.dir ? turnWord(t.dir, { stance, switched }) === 'left' : false;
  if (!t.flips) {
    // Across the nose end; closer in, it tips as it turns.
    const off = t.cork ? 0.33 : 0.52; const x = left ? -0.25 : 0.25;
    return { way: left ? 'left' : 'right', side: '', off, from: [-x, off], to: [x, off] };
  }
  const way = { back: mirrored ? 'right' : 'left', front: mirrored ? 'left' : 'right', wild: 'down', tame: 'up' }[t.over];
  const v = { left: [-1, 0], right: [1, 0], up: [0, 1], down: [0, -1] }[way];
  // Passing the middle on one side or the other decides which way it turns: x*vy - y*vx > 0 is left.
  const off = t.spin ? 0.18 : 0; const n = left ? [v[1], -v[0]] : [-v[1], v[0]];
  const half = v[0] ? 0.26 : 0.36; const at = (k) => [v[0] * half * k + n[0] * off, v[1] * half * k + n[1] * off];
  const side = !t.spin ? '' : n[1] > 0 ? 'above' : n[1] < 0 ? 'below' : n[0] > 0 ? 'right of' : 'left of';
  return { way, side, off, from: at(-1), to: at(1) };
}

/** The same swipe in plain words, for this rider right now. */
export function howToFlick(id, opts = {}) {
  const t = parseId(id); if (!t) return '';
  if (id === 'air') return 'Tap the board to pop it, then tap again to land. No spin.';
  const s = strokeFor(id, opts); const turn = t.dir ? turnWord(t.dir, opts) : '';
  if (!t.flips) return t.cork ? `Swipe ${s.way} between the nose and the middle, hard, so it tips as it turns. Land on ${t.spin}.` : `Swipe ${s.way} across the top of the board. Land on ${t.spin}.`;
  if (t.spin) return `Swipe ${s.way}, just ${s.side} the middle, so it flips and turns ${turn}. Land on ${t.spin + 360 * t.flips}.`;
  return `Swipe ${s.way}, straight through the middle. Land after ${['', 'one flip', 'two flips', 'three flips'][t.flips] || `${t.flips} flips`}.`;
}
