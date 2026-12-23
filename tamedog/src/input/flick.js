// Flick mode: the same tricks without throwing anything. Swipe the board to
// send it, then tap when it comes round level. What it does in the air is a
// real rotation path, read by the same trick namer as a thrown phone.

import { RAD, clamp, qFromAxisAngle, qMul, qNormalize, yawQuat } from '../core/quat.js';
import { withRates } from '../core/sim.js';
import { classify, grabSpots, parseId, turnWord } from '../core/tricks.js';

const LAG = 0.03; // s between what is on the glass and what the finger does about it
export const LATE = 0.12; // s after touchdown before it counts as a crash
const SPARE = 0.03; // s of air a mark needs behind it to be worth going for

/** Board attitude t seconds into a flight. */
export function flightAt(f, t) {
  if (f.steps) { const { flipped, turned } = along(f, t); return qNormalize(qMul(yawQuat(f.turn * turned * RAD), qFromAxisAngle(f.axis, flipped * RAD))); }
  let q = yawQuat(f.spin * RAD * t);
  if (f.flip) q = qMul(q, qFromAxisAngle(f.axis, f.flip * RAD * t));
  else if (f.lean) { const s = Math.sin(f.spin * RAD * t); q = qMul(qFromAxisAngle([1, 0, 0], f.lean * RAD * s * s), q); }
  return qNormalize(q);
}

export const heightAt = (f, t) => 4 * f.h * (t / f.T) * (1 - t / f.T);

/** Moments the board comes round level, with the degrees a landing there is worth. */
export function levels(f, until = f.T + 0.02) {
  if (f.steps) return f.steps.filter((s) => s.t < until);
  const out = [];
  const step = f.flip ? 360 / Math.abs(f.flip) : Math.abs(f.spin) > 1 ? 180 / Math.abs(f.spin) : null;
  if (!step) return [{ t: f.T * 0.8, deg: 0, flips: 0 }];
  for (let i = 1; i * step < until; i++) {
    const spun = Math.abs(f.spin) * i * step; const off = Math.abs(spun / 180 - Math.round(spun / 180));
    if (off < 0.02) out.push({ t: i * step, deg: Math.round((f.flip ? 360 * i : 0) + spun), flips: f.flip ? i : 0 });
  }
  return out;
}

// ---- landing -------------------------------------------------------------

// Degrees of rotation a tap may be out by, for each grade of landing.
const HOT = 20; const FINE = 38; const EDGE = 64;
const PER_TURN = [1, 1, 1, 0.9, 0.8, 0.7, 0.6, 0.5]; // by half turns, and below by flips and then half turns
const PER_FLIP = [PER_TURN, [1, 0.85, 0.7, 0.58], [0.7, 0.62, 0.52, 0.48], [0.5, 0.46, 0.42, 0.36]];
const rateOf = (f, level) => level?.rate || Math.max(Math.abs(f.flip), Math.abs(f.spin));

/**
 * How forgiving a mark is: 1 is easy. Each flip after the first and each half
 * turn after a 360 asks for more, and so do a grab and a storm.
 */
export function tolerance(level, { grab = false, storm = 1 } = {}) {
  const row = PER_FLIP[Math.min(3, level.flips)]; const half = Math.round((level.deg - 360 * level.flips) / 180);
  return row[Math.min(row.length - 1, half)] * (grab ? 0.8 : 1) * storm;
}

/** Half widths of a mark in seconds: { hot, fine }. */
export function windowsAt(f, level, o) { const k = tolerance(level, o); const r = rateOf(f, level) || 200; return { hot: (HOT * k) / r, fine: (FINE * k) / r }; }

/** Judge a tap at time t: { level, miss (s, + is late), landing | bail }. */
export function judge(f, t, o) {
  if (rateOf(f) < 1) return { level: levels(f)[0], miss: 0, landing: 'stomped' };
  const level = levels(f, f.T + 0.3).reduce((a, b) => (Math.abs(b.t - t) < Math.abs(a.t - t) ? b : a)); const miss = t - level.t;
  const out = (Math.abs(miss) * rateOf(f, level)) / tolerance(level, o);
  return { level, miss, ...(out <= HOT ? { landing: 'stomped' } : out <= FINE ? { landing: 'clean' } : out <= EDGE ? { landing: 'sketchy' } : { bail: 'edge' }) };
}

/** How a tap was timed, in words. */
export function timing({ miss = 0, dropped = false }) {
  if (dropped) return 'Never tapped'; const s = Math.abs(miss);
  return s < 0.0125 ? 'Dead on' : `${s.toFixed(2)} s ${miss > 0 ? 'late' : 'early'}`;
}

// ---- swiping -------------------------------------------------------------

/**
 * Where a stroke crosses the board decides what the board does: between the
 * feet it flips, over a foot it flips and turns, past the feet it spins, and it
 * tips over as it spins if that was not right at the end. Distances from the
 * middle, in half lengths of the board. The bindings sit at 0.26 to 0.41.
 */
export const ZONES = [['flip', 0.27], ['both', 0.51], ['cork', 0.80], ['spin', Infinity]];
const zoneFor = (aim) => (!aim ? null : aim.flips ? (aim.spin ? 'both' : 'flip') : aim.cork ? 'cork' : aim.spin ? 'spin' : null);

export function zoneOf(d, aim = null) {
  // The zone the game has asked for reaches a little further, so a near miss counts.
  const i = ZONES.findIndex(([name]) => name === zoneFor(aim)); if (i >= 0 && d < ZONES[i][1] + 0.08 && d > (i ? ZONES[i - 1][1] - 0.08 : -1)) return ZONES[i][0];
  return ZONES.find(([, to]) => d < to)[0];
}

// Over a foot a swipe has three strengths, one for each number of flips, and
// each is a flight of its own: after the flips it goes on turning until the tap.
// The marks on the way, as [flips, degrees of turn], are all tricks in the book,
// and the first is the easy one. The rest is how fast it goes, in degrees a second.
const TURNING = 620;
const timed = (rate, marks) => {
  let t = 0; let was = [0, 0];
  return marks.map(([flips, turn]) => { const [n, by] = [360 * (flips - was[0]), turn - was[1]]; const time = Math.hypot(n, by) / (n ? rate : Math.min(rate, TURNING)); t += time; was = [flips, turn]; return { t, flips, turn, deg: 360 * flips + turn, rate: Math.max(n, by) / time }; });
};
const STEPS = [[],
  timed(520, [[1, 180], [1, 360], [1, 540]]),
  timed(720, [[1, 180], [2, 180], [2, 360], [2, 540]]),
  timed(800, [[1, 180], [2, 360], [3, 360], [3, 540]]),
];
const POWER = [0, 0, 0.55, 1]; // what it takes for one flip, for two, and for three

/** How many flips there are in a swipe over a foot. The number the game has asked for reaches a little further, so a near miss counts. */
export function flipsIn(power, want = 0) {
  if (want && power > POWER[want] - 0.08 && power < (POWER[want + 1] ?? Infinity) + 0.08) return want;
  return power >= POWER[3] ? 3 : power >= POWER[2] ? 2 : 1;
}

// How far round a flight over a foot has got. Once it only turns it still
// tumbles like a cork, over one side and then the other, level at each mark.
function along(f, t) {
  const from = f.steps.findLast((s) => s.t <= t) || { t: 0, flips: 0, turn: 0 };
  const to = f.steps.find((s) => s.t > t) || { t: from.t + 180 / from.rate, flips: from.flips, turn: from.turn + 180 };
  const u = (t - from.t) / (to.t - from.t); const n = to.flips - from.flips;
  const tip = n ? 0 : 58 * Math.sin(Math.PI * u) * (f.steps.filter((s) => s.flips === from.flips && s.t <= from.t).length % 2 ? 1 : -1);
  return { flipped: 360 * (from.flips + n * u) + tip, turned: from.turn + (to.turn - from.turn) * u };
}

const straightAir = () => ({ T: 1.1, h: 1.1, spin: 0, flip: 0, axis: null, lean: 0, power: 0.2 });
const rateFor = (power) => 150 + 610 * power ** 0.85;

/**
 * Read a swipe. points: [{px, py, t}] in screen pixels and seconds.
 * board: { size: what counts as a wide swipe, in px; under(px, py): the spot on
 * the board below a pixel, see Stage.deckMap }.
 * rider: { stance, switched, aim }. aim is the trick the game has asked for, if
 * any: a near miss counts, but the same swipe does the same thing without it.
 * Returns a flight, or null if it was too small to mean anything.
 */
export function readSwipe(points, board, rider = {}) {
  const { aim } = rider;
  if (aim && !aim.flips && !aim.spin && points.length) return straightAir();
  if (points.length < 2) return null;
  const end = points[points.length - 1];
  // The part that matters is the flick at the end.
  let i = points.length - 2; while (i > 0 && end.t - points[i].t < 0.11) i--;
  const a = points[i]; const dt = Math.max(0.016, end.t - a.t);
  const v = [(end.px - a.px) / dt / board.size, (a.py - end.py) / dt / board.size]; const speed = Math.hypot(...v);
  const travel = Math.max(...points.map((p) => Math.hypot(p.px - points[0].px, p.py - points[0].py)));
  if (speed < 0.35 || travel < 24) return null;
  // How far from the middle of the board the stroke passes, and on which side.
  const p = board.under(a.px, a.py); const q = board.under(end.px, end.py); const d = [q.x - p.x, q.y - p.y]; const side = (p.x * d[1] - p.y * d[0]) / (Math.hypot(...d) || 1); // + turns it anticlockwise
  return makeFlight({ ...rider, zone: zoneOf(Math.abs(side), aim), dir: v, turn: Math.sign(side) || 1, power: (speed - 0.35) / 4.2 });
}

/** zone: see ZONES; dir: swipe direction on the screen; turn: spin direction; power: 1 is all there is; the rest: see readSwipe. */
export function makeFlight({ zone, dir, turn = 1, power: push, rate, stance = 'regular', switched = false, aim = null }) {
  const power = clamp(push, 0, 1); const speed = rate || rateFor(power); const f = { T: 1.32 + 0.38 * power, h: 1.25 + 0.75 * power, spin: 0, flip: 0, axis: null, lean: 0, power, turn };
  if (zone === 'spin' || zone === 'cork') { f.spin = turn * speed; f.lean = zone === 'cork' ? 58 : 0; return f; }
  // Rolls the way you pushed it: sideways over an edge, lengthwise end over end. Riding switch, the board lies the other way round.
  const across = Math.abs(dir[0]) >= Math.abs(dir[1]); const face = switched ? -1 : 1; f.axis = across ? [0, face * Math.sign(dir[0]), 0] : [-face * Math.sign(dir[1]), 0, 0];
  if (zone === 'flip') { f.flip = Math.max(285, speed); return f; }
  // The book has no turning triple over the toes, and end over end it turns only with one flip, by a full turn at the most.
  const back = (dir[0] < 0) !== ((stance === 'goofy') !== switched); f.flips = across ? Math.min(back ? 3 : 2, flipsIn(push, aim?.spin && aim.flips)) : 1;
  f.steps = across ? STEPS[f.flips] : STEPS[1].slice(0, 2); f.flip = f.steps.at(-1).rate; f.spin = turn * f.flip; f.T = f.steps.at(-1).t + 100 / f.flip;
  return f;
}

export function pathOf(f, t) {
  const n = Math.max(12, Math.ceil(t * 120)); const p = [];
  for (let i = 0; i <= n; i++) p.push({ t: (i / n) * t, q: flightAt(f, (i / n) * t) });
  return withRates(p, 1);
}

/** The trick a flight is on its way to: its name at the first mark with all its flips in. */
export function promise(f, opts) { const l = f.steps ? f.steps.find((s) => s.flips === f.flips) : levels(f, 9)[f.lean ? 1 : 0]; return classify(pathOf(f, l.t), opts).id; }

/** The most a flight has room for: its name at the last mark with time to spare. */
export function reachOf(f, opts) { const l = !f.steps && levels(f).filter((m) => m.t < f.T - SPARE).at(-1); return l ? classify(pathOf(f, l.t), opts).id : promise(f, opts); }

// ---- grabs ---------------------------------------------------------------

/** Where the grab names stand on a screen of w x h, in px: { nose: [x, y], ... }. A tap has to land on one. */
export function grabPoints({ w, h }, opts) {
  const reach = Math.min(w / 2 - 50, h * 0.40); const at = { 1: h * 0.150, 0.4: h * 0.345, '-0.4': h * 0.605, '-1': h - Math.max(h * 0.2, 180) }; // the last one clear of the timing bar and its word
  return Object.fromEntries(Object.entries(grabSpots(opts)).map(([id, [x, y]]) => [id, [w / 2 + x * reach, at[y]]]));
}

// Power by how long a key is held: a short press is worth a little, and 0.8 s all there is.
const pushOf = (held) => clamp(0.25 + (0.75 * held) / 0.8, 0.25, 1);
const HOLDS = [[0.03, 0.2], [0.4, 0.65], [0.85]]; // what people make of a press, of half a second and of a full one, in s

/** The key that lands with each grab: they lie round the board as the names do on the screen. */
export const grabKeys = (opts) => Object.fromEntries(Object.entries(grabSpots(opts)).map(([id, [x, y]]) => [id, !x ? (y > 0 ? '↑' : '↓') : y > 0 ? (x < 0 ? '←' : '→') : x < 0 ? 'A' : 'D']));
const CAPS = { ArrowLeft: '←', ArrowRight: '→', ArrowUp: '↑', ArrowDown: '↓', a: 'A', d: 'D' };

export class FlickInput {
  /**
   * on: { touch(), drag(points), allow(flight), launch(flight), land(jump), skip(), hurry() },
   * and for strokes that do not take off: weak(flight or null, whether it moved
   * at all), sweep(): a mouse went over the board without its button down, and
   * lost(): the system took the finger away.
   */
  constructor({ rig, surface, on, now = () => performance.now() / 1000 }) {
    this.kind = 'flick'; this.rig = rig; this.on = on; this.now = now; this.state = 'off'; this.storm = 1;
    surface.addEventListener('pointerdown', (e) => this.#down(e));
    surface.addEventListener('pointermove', (e) => this.#move(e));
    surface.addEventListener('pointerup', (e) => this.#up(e));
    surface.addEventListener('pointercancel', (e) => this.#lost(e));
    this.surface = surface;
    this.keys = (e) => this.#key(e);
    window.addEventListener('keydown', this.keys); window.addEventListener('keyup', this.keys);
    this.fingers = new Map();
  }

  /** storm: 1 on a clear day; below that every landing has to be tidier. */
  arm({ stance, switched, grabs = true, aim = null, storm = 1 }) {
    Object.assign(this, { stance, switched, grabs, aim, storm }); this.points = this.state === 'shown' && this.points?.length > 1 ? this.points : null; // a swipe that began on the last poster
    this.state = 'ready'; this.flight = null; this.hold = null;
  }
  disarm() { this.state = 'off'; this.points = null; this.flight = null; }
  /** The last jump is on show: a swipe from here goes straight into the next one. */
  rest() { this.state = 'shown'; this.points = null; }
  /** Somebody else is riding. A touch only hurries things along. */
  watch() { this.disarm(); this.state = 'watch'; }
  /** Let go of the page for good. */
  close() { this.disarm(); window.removeEventListener('keydown', this.keys); window.removeEventListener('keyup', this.keys); }

  /** What counts as a wide swipe on this screen, in px. */
  get size() { return Math.min(this.rig.w, this.rig.h * 0.62); }
  /** What swipes are measured against. `map` is the board as the waiting screen draws it: { at, under }, see Stage.deckMap. */
  get board() { return { size: this.size, ...this.map }; }

  #at(e) { const p = this.rig.local(e); return { px: p.x, py: p.y, t: this.now() }; }

  #down(e) {
    const p = this.#at(e); this.fingers.set(e.pointerId, { px: p.px, py: p.py, t0: p.t, t1: Infinity });
    if (this.points && e.pointerId !== this.id && p.t - this.points.at(-1).t < 0.25) return; // another finger brushes the glass in mid-swipe
    if (this.state === 'watch' || (this.state === 'landed' && p.t - this.cur.at >= 0.25)) this.on.hurry?.(); // it may put the poster up, and then this touch can be the next swipe
    if (this.state === 'ready' || this.state === 'shown') { this.points = [p]; this.id = e.pointerId; try { this.surface.setPointerCapture(e.pointerId); } catch { /* synthetic */ } if (this.state === 'ready') this.on.touch?.(); }
    else if (this.state === 'air') this.#tap([...this.fingers.values()].filter((f) => f.t1 === Infinity));
    else if (this.state === 'landed' && p.t - this.cur.at < 0.25) this.cur.hits.push(this.fingers.get(e.pointerId));
  }

  #move(e) {
    if (e.pointerType === 'mouse' && !e.buttons) { this.#sweep(e); return; }
    if (!this.points || e.pointerId !== this.id) return; const p = this.#at(e); this.points.push(p);
    if (this.state === 'shown' && Math.hypot(p.px - this.points[0].px, p.py - this.points[0].py) > 18) this.on.skip?.();
    if (this.state === 'ready') this.on.drag?.(this.points);
  }

  #up(e) {
    const f = this.fingers.get(e.pointerId); if (f) { f.t1 = this.now(); this.fingers.delete(e.pointerId); }
    if (!this.points || e.pointerId !== this.id) return;
    if (this.state !== 'ready') { this.points = null; return; }
    this.points.push(this.#at(e)); const [a] = this.points; const moved = this.points.some((p) => Math.hypot(p.px - a.px, p.py - a.py) > 12);
    const flight = this.read(this.points); this.points = null; this.#send(flight, moved);
  }

  // Quickly from one side of the board to the other.
  #sweep(e) {
    if (this.state !== 'ready') { this.trail = null; return; } const p = this.#at(e); this.trail = [...(this.trail || []).filter((q) => p.t - q.t < 0.3), p];
    const { under } = this.board; if (!under) return; const [a, b] = [this.trail[0], p].map((q) => under(q.px, q.py));
    if ((a.x * b.x < 0 && Math.abs(a.x - b.x) > 0.7 && Math.abs(a.y + b.y) < 2.6) || (a.y * b.y < 0 && Math.abs(a.y - b.y) > 1.1 && Math.abs(a.x + b.x) < 1)) { this.trail = null; this.on.sweep?.(); }
  }

  // An edge swipe of the system, or a call coming in. Nobody meant that as a jump.
  #lost(e) {
    this.fingers.delete(e.pointerId); if (!this.points || e.pointerId !== this.id) return;
    this.points = null; if (this.state === 'ready') this.on.lost?.();
  }

  #send(flight, moved = true) { if (!flight || this.on.allow?.(flight) === false) this.on.weak?.(flight, moved); else this.launch(flight); }

  get #rider() { return { stance: this.stance, switched: this.switched, aim: this.aim }; }
  /** What a stroke would do. */
  read(points) { return readSwipe(points, this.board, this.#rider); }

  // Arrows flip, A and D spin, an arrow with A or D does both, Shift tips a
  // spin into a cork: hold for power, let go to send it. In the air the same
  // keys land it with a grab, see grabKeys, and space lands it without one.
  // When the trick asked for is a Straight Air, any of them just pops.
  #key(e) {
    const dir = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key]; const turn = { a: 1, d: -1 }[e.key.toLowerCase?.()]; const down = e.type === 'keydown'; const k = dir || turn; const cap = CAPS[dir ? e.key : e.key.toLowerCase?.()];
    if (!down && this.fingers.has(cap)) { this.fingers.get(cap).t1 = this.now(); this.fingers.delete(cap); }
    if (e.metaKey || e.ctrlKey || e.altKey || this.state === 'off') return;
    const late = this.state === 'landed' && this.now() - this.cur.at < 0.25; // a second key, for the grab with both hands
    if ((this.state === 'air' || late) && down && !e.repeat && (k || e.key === ' ')) {
      e.preventDefault(); const hit = k && { spot: Object.entries(grabKeys(this)).find(([, key]) => key === cap)[0], t0: this.now(), t1: Infinity }; if (hit) this.fingers.set(cap, hit);
      if (!late) this.#tap(hit ? [hit] : []); else if (hit) this.cur.hits.push(hit); return;
    }
    if (this.state !== 'ready') return;
    if (this.aim && !this.aim.flips && !this.aim.spin && (k || e.key === ' ')) { if (down && !e.repeat) { e.preventDefault(); this.launch(straightAir()); } return; }
    if (!k) return;
    e.preventDefault();
    if (down && !e.repeat) { if (!this.hold) { this.hold = { at: this.now() }; this.on.touch?.(); } if (dir) this.hold.dir = dir; else this.hold.turn = turn; this.hold.cork = e.shiftKey; } else if (!down && this.hold) { const flight = this.charge; this.hold = null; this.#send(flight); }
  }

  /** What letting go of the keys right now would do, or null while none is held. */
  get charge() {
    if (this.state !== 'ready' || !this.hold) return null; const { dir, turn, cork, at } = this.hold;
    return makeFlight({ ...this.#rider, zone: dir ? (turn ? 'both' : 'flip') : cork ? 'cork' : 'spin', dir, turn, power: pushOf(this.now() - at) });
  }

  launch(flight) {
    this.flight = flight; this.t0 = this.now(); this.clock = { real: this.t0, t: 0, rate: 1 }; this.state = 'air'; this.fingers.clear(); this.on.launch?.(flight);
  }

  /** Seconds into the flight. */
  get aloft() { const c = this.clock; return c.t + (this.now() - c.real) * c.rate; }
  /** Slow the flight down: 1 is real time. */
  slow(rate) { if (this.clock.rate !== rate) this.clock = { t: this.aloft, real: this.now(), rate }; }

  /** Call every frame while in the air. */
  tick() { if (this.state === 'air' && this.aloft > this.flight.T + LATE) this.#finish(this.flight.T, [], true); }

  #tap(hits) { const t = this.aloft - LAG * this.clock.rate; if (t < 0.18) return; this.#finish(Math.min(t, this.flight.T), hits, false); }

  /** The grab named where a finger landed, if any. */
  #spot(f) {
    if (!this.grabs) return null; if (f.spot) return f.spot; const near = Math.max(50, Math.min(this.rig.w, this.rig.h) * 0.125);
    const [id, d] = Object.entries(grabPoints(this.rig, this)).map(([k, [x, y]]) => [k, Math.hypot(x - f.px, y - f.py)]).sort((a, b) => a[1] - b[1])[0]; return d <= near ? id : null;
  }

  #finish(t, hits, dropped) {
    const f = this.flight; const opts = { stance: this.stance, switched: this.switched };
    const path = pathOf(f, t); const res = classify(path, opts); const grab = hits.map((h) => this.#spot(h)).find(Boolean) || null;
    const verdict = dropped ? { bail: 'late', miss: LATE } : judge(f, t, { grab: !!grab, storm: this.storm }); if (verdict.bail === 'edge' && res.endTilt > 100) verdict.bail = 'scorpion';
    this.state = 'landed';
    this.cur = { path, res, opts, at: this.now(), t, hits, dropped, flight: f, tapped: grab, ...verdict };
    this.on.land?.(this.cur);
  }

  /** The last word on a jump, asked for once its replay has played. */
  settle(jump) {
    let grab = null;
    if (!jump.bail && jump.tapped) {
      const at = jump.hits.map((h) => this.#spot(h)).filter(Boolean); const side = (id) => grabSpots(jump.opts)[id][0]; const held = jump.hits.some((h) => (h.t1 === Infinity ? this.now() : h.t1) - h.t0 > 0.7);
      grab = at.some((id) => side(id) > 0) && at.some((id) => side(id) < 0) ? 'truck' : jump.tapped === 'melon' && held ? 'method' : jump.tapped;
    }
    return { ...jump, grab };
  }
}

// ---- teaching ------------------------------------------------------------

/** How hard to swipe for a trick, in words: '' when it hardly matters. */
function forceFor(t) {
  if (!t.flips) return t.spin > 720 ? 'hard' : '';
  if (!t.spin || lengthwise(t)) return t.flips > 1 ? 'hard' : '';
  // One flip and half a turn is on the way of every swipe over a foot.
  return ['', t.spin > 180 ? 'gently' : '', 'hard', 'as hard as you can'][t.flips];
}

/**
 * The swipe for a trick: { way, side, off, from, to, force }. way is the
 * direction of the stroke, off how far from the middle of the board it passes,
 * and from/to are its ends, as spots on the board: half lengths from the
 * middle, y toward the top of the screen.
 */
export function strokeFor(id, { stance = 'regular', switched = false } = {}) {
  const t = parseId(id); if (!t || id === 'air') return null; const force = forceFor(t);
  const mirrored = (stance === 'goofy') !== switched;
  const left = t.dir ? turnWord(t.dir, { stance, switched }) === 'left' : false;
  if (!t.flips) {
    const off = t.cork ? 0.655 : 1.02; const x = left ? -0.42 : 0.42;
    return { way: left ? 'left' : 'right', side: '', off, from: [-x, off], to: [x, off], force };
  }
  const way = { back: mirrored ? 'right' : 'left', front: mirrored ? 'left' : 'right', wild: 'down', tame: 'up' }[t.over];
  const v = { left: [-1, 0], right: [1, 0], up: [0, 1], down: [0, -1] }[way];
  // Passing the middle on one side or the other decides which way it turns: x*vy - y*vx > 0 is left.
  const off = t.spin ? 0.39 : 0; const n = left ? [v[1], -v[0]] : [-v[1], v[0]];
  const half = v[0] ? 0.42 : 0.62; const at = (k) => [v[0] * half * k + n[0] * off, v[1] * half * k + n[1] * off];
  const side = !t.spin ? '' : n[1] > 0 ? 'top' : n[1] < 0 ? 'bottom' : n[0] > 0 ? 'right' : 'left';
  return { way, side, off, from: at(-1), to: at(1), force };
}

export const FLIPS = ['', 'one flip', 'two flips', 'three flips'];
const degreesOf = (t) => t.spin + 360 * t.flips;
const lengthwise = (t) => t.over === 'wild' || t.over === 'tame';
const OVER_A_FOOT = { top: 'over the top foot', bottom: 'over the bottom foot', left: 'along the left edge', right: 'along the right edge' };

/** What a mark on the timing bar is called. */
export const markName = ({ deg, flips }) => (flips && deg === 360 * flips ? ['', 'Flip', 'Double', 'Triple'][flips] || `${flips} flips` : deg ? String(deg) : 'Land');

/** The same swipe in plain words, for this rider right now. */
export function howToFlick(id, opts = {}) {
  const t = parseId(id); if (!t) return '';
  if (id === 'air') return 'Tap the board to pop it, then tap again to land. No spin.';
  const s = strokeFor(id, opts); const force = s.force && `, ${s.force}`;
  if (!t.flips) return `Swipe ${s.way} ${t.cork ? 'between the top foot and the nose' : 'across the top end'}${force}. Tap to land on ${t.spin}.`;
  if (t.spin) return `Swipe ${s.way} ${OVER_A_FOOT[s.side]}${force}. Tap to land on ${degreesOf(t)}.`;
  return `Swipe ${s.way} between the feet${force}. Tap after ${FLIPS[t.flips] || `${t.flips} flips`}.`;
}

/** The keys for a trick, and how long to hold them: { keys, hold } with hold 0 for a press, 1 for half a second, 2 for a full one. */
export function keysFor(id, opts = {}) {
  const t = parseId(id); const s = strokeFor(id, opts); if (!s) return { keys: ['Space'], hold: 0 };
  const dir = t.flips ? { left: [-1, 0], right: [1, 0], up: [0, 1], down: [0, -1] }[s.way] : null; const left = !!t.dir && turnWord(t.dir, opts) === 'left';
  const gets = (held) => { const f = makeFlight({ ...opts, aim: t, zone: zoneFor(t), dir, turn: left ? 1 : -1, power: pushOf(held) }); return levels(f).some((l) => isMark(l, t) && l.t < f.T); };
  return { keys: [dir && { left: '←', right: '→', up: '↑', down: '↓' }[s.way], t.cork && !t.flips && 'Shift', t.spin && (left ? 'A' : 'D')].filter(Boolean), hold: HOLDS.findIndex((times) => times.every(gets)) };
}

/** The same trick on a keyboard, in plain words. */
export function howToKey(id, opts = {}) {
  const t = parseId(id); if (!t) return ''; if (id === 'air') return 'Press space to pop it, and again to land. No spin.';
  const { keys, hold } = keysFor(id, opts); const them = keys.join(' and ');
  return `${hold ? `Hold ${them} for ${hold > 1 ? 'a full second' : 'half a second'}, then let go.` : `Press ${them}${keys.length > 1 ? ' together' : ''}.`} Press space ${t.flips && !t.spin ? `after ${FLIPS[t.flips]}` : `to land on ${degreesOf(t)}`}.`;
}

/** What was wrong with a swipe for this trick, or '' when nothing was. keys: it was done on a keyboard. */
export function swipeFault(f, id, { keys, ...opts } = {}) {
  if (keys) return swipeFault(f, id, opts) && `Not that one. ${howToKey(id, opts)}`;
  const want = parseId(id); if (!want || id === 'air') return ''; const s = strokeFor(id, opts); const got = parseId(promise(f, opts));
  if (want.flips && !f.flip) return `That was a spin. Swipe ${want.spin ? 'over a foot' : 'between the feet'} to flip it.`;
  if (!want.flips && f.flip) return 'That flipped. Swipe across the top end to spin it.';
  if (want.flips && want.over !== got.over) return `Wrong way over. Swipe ${s.way}.`;
  if (want.flips && want.spin && !got.spin) return 'No turn in that. Swipe over a foot, not between them.';
  if (want.flips && !want.spin && got.spin) return 'It turned as well as flipped. Swipe between the feet.';
  if (want.dir && got.dir && want.dir !== got.dir) return want.flips ? `It turned the wrong way. Swipe ${OVER_A_FOOT[s.side]}.` : `Wrong way round. Swipe ${s.way}.`;
  if (!want.flips && want.spin >= 360 && want.cork !== !!f.lean) return want.cork ? 'Too flat. Swipe between the foot and the nose.' : 'It tipped into a cork. Swipe across the very end.';
  if (levels(f).some((l) => isMark(l, want) && l.t < f.T)) return '';
  if (f.steps) return f.flips > want.flips ? `Too hard: that makes ${FLIPS[f.flips]}. Swipe more gently.` : `Swipe ${want.flips > 2 ? 'as hard as you can' : 'harder'}, for ${FLIPS[want.flips]}.`;
  return `Swipe faster, to get it round to ${markName({ deg: degreesOf(want), flips: want.spin ? 0 : want.flips })}.`;
}

/** Whether a mark on the timing bar is the place to land this trick. want: see parseId. */
export const isMark = (level, want) => level.flips === want.flips && level.deg === degreesOf(want);

/** What to change next time. jump: what came of the last swipe. */
export function coachFlick(jump, id, opts = {}) {
  const want = parseId(id); if (!want) return '';
  if (id === 'air') return jump.dropped ? 'Tap a second time to land it.' : jump.res.id === 'air' ? 'That is the one.' : 'Tap the board, do not swipe it.';
  const fault = swipeFault(jump.flight, id, opts); if (fault) return fault;
  const deg = degreesOf(want); const mark = markName({ deg, flips: want.spin ? 0 : want.flips });
  if (jump.dropped) return `Tap when the needle is on ${mark}.`;
  const gap = jump.level.deg - deg; if (gap) return gap > 0 ? `You let it go round too far. Tap on ${mark}.` : `You tapped too soon. Wait for ${mark}.`;
  return { stomped: 'That is the one.', clean: 'That is the one. Closer to the middle of the mark is a stomp.', sketchy: 'That is the one, only just.' }[jump.landing] || `Right trick. Tap closer to ${mark}.`;
}
