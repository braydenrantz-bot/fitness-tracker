import test from 'node:test';
import assert from 'node:assert/strict';
import { FlickInput, flightAt, heightAt, howToFlick, levels, makeFlight, pathOf, readSwipe, strokeFor } from '../src/input/flick.js';
import { ThrowInput } from '../src/input/throw.js';
import { classify, gradeLanding, grabFrom, grabSpots, parseId, trickName, ALL_IDS } from '../src/core/tricks.js';
import { Store } from '../src/platform/store.js';
import { Pace } from '../src/platform/pace.js';
import { simulateThrow } from '../src/core/sim.js';

const stroke = (x0, y0, x1, y1, ms = 120) => Array.from({ length: 9 }, (_, i) => ({ x: x0 + ((x1 - x0) * i) / 8, y: y0 + ((y1 - y0) * i) / 8, t: (ms / 1000) * (i / 8) }));
const land = (f, i = 0, opts) => classify(pathOf(f, levels(f)[i].t), opts);
const S = 390;

test('swiping through the middle flips it the way you pushed', () => {
  assert.equal(land(readSwipe(stroke(0, -90, 0, 90), S)).id, 'tame1', 'push up: over the nose');
  assert.equal(land(readSwipe(stroke(0, 90, 0, -90), S)).id, 'wild1', 'pull down: over the tail');
  assert.equal(land(readSwipe(stroke(-90, 0, 90, 0), S)).id, 'front1', 'push right: over the toe edge');
  assert.equal(land(readSwipe(stroke(90, 0, -90, 0), S)).id, 'back1', 'push left: over the heel edge');
});

test('swiping across the nose or tail spins it', () => {
  const f = readSwipe(stroke(70, 260, -70, 260), S);
  assert.equal(f.flip, 0); assert.ok(f.spin > 0);
  assert.equal(land(f).id, 'spin-fs-180'); assert.equal(land(f, 1).id, 'spin-fs-360');
  assert.equal(land(readSwipe(stroke(70, -260, -70, -260), S)).dir, 'bs');
});

test('goofy riders get mirrored names for the same swipe', () => {
  assert.equal(land(readSwipe(stroke(-90, 0, 90, 0), S), 0, { stance: 'goofy' }).id, 'back1');
});

test('harder swipes turn faster, and tiny ones do nothing', () => {
  const slow = readSwipe(stroke(60, 260, -60, 260, 260), S); const fast = readSwipe(stroke(120, 260, -120, 260, 90), S);
  assert.ok(Math.abs(fast.spin) > Math.abs(slow.spin) * 1.5);
  assert.equal(readSwipe(stroke(0, 0, 6, 4), S), null); assert.equal(readSwipe(stroke(0, 0, 60, 0, 900), S), null);
});

test('every level moment is a stomped landing with the promised degrees', () => {
  for (const over of [0, 0.2, 0.4, 0.55, 0.7, 0.9]) for (const dir of [[1, 0], [-1, 0], [0, 1], [0, -1]]) for (const turn of [1, -1]) for (const rate of [160, 300, 480, 700]) {
    const f = makeFlight({ over, dir, turn, power: (rate - 150) / 560, rate });
    for (const l of levels(f)) {
      const r = classify(pathOf(f, l.t)); const what = `${JSON.stringify({ over, dir, turn, rate })} at ${l.t.toFixed(2)} -> ${r.id}`;
      assert.equal(gradeLanding(r).landing, 'stomped', what); assert.equal(r.spin + 360 * r.flips, l.deg, what);
    }
  }
});

test('every trick in the book can be flicked when the game asks for it', () => {
  // Real strokes only: straight lines across the screen, at human speeds.
  const strokes = []; for (const at of [0, 40, 60, 80, 100, 130, 260]) for (const L of [60, 90, 130, 180]) for (const ms of [70, 100, 160, 240]) for (const s of [1, -1]) for (const o of [1, -1]) { strokes.push(stroke(-s * L, o * at, s * L, o * at, ms), stroke(o * at, -s * L, o * at, s * L, ms)); }
  const missing = [];
  for (const id of ALL_IDS) for (const stance of ['regular', 'goofy']) {
    const aim = parseId(id);
    const hit = strokes.some((p) => { const f = readSwipe(p, S, aim); return f && levels(f).some((l) => l.t < f.T && classify(pathOf(f, l.t), { stance }).id === id); });
    if (!hit) missing.push(`${trickName(id)} (${stance})`);
  }
  assert.deepEqual(missing, []);
});

test('without a request, a swipe still finds most of the book', () => {
  const got = new Set();
  for (let over = 0; over <= 1; over += 0.05) for (const dir of [[1, 0], [-1, 0], [0, 1], [0, -1]]) for (const turn of [1, -1]) for (let power = 0; power <= 1; power += 0.05) {
    const f = makeFlight({ over, dir, turn, power, rate: 150 + 610 * power ** 0.85 }); for (const l of levels(f)) if (l.t < f.T) got.add(classify(pathOf(f, l.t)).id);
  }
  const n = ALL_IDS.filter((id) => got.has(id)).length; assert.ok(n >= 55, `${n} of ${ALL_IDS.length}`);
  // Nothing absurd: one flick cannot do more than riders have really done.
  for (const id of got) { const t = parseId(id); assert.ok(t.spin + 360 * t.flips <= 1980 && t.flips <= 3, trickName(id)); }
});

test('timing decides the landing', () => {
  const f = makeFlight({ over: 1, dir: [1, 0], turn: 1, power: 0.3, rate: 350 }); const { t } = levels(f)[0];
  const grade = (d) => { const g = gradeLanding(classify(pathOf(f, t + d))); return g.landing || g.bail; };
  assert.equal(grade(0), 'stomped'); assert.equal(grade(0.05), 'stomped'); assert.equal(grade(0.1), 'clean'); assert.equal(grade(0.15), 'sketchy'); assert.equal(grade(0.25), 'edge'); assert.equal(grade(0.5), 'scorpion');
  assert.ok(heightAt(f, f.T / 2) > 1 && Math.abs(heightAt(f, f.T)) < 1e-9); assert.equal(flightAt(f, 0)[0], 1);
});

test('where the finger lands picks the grab, the middle is none', () => {
  const g = (x, y, o) => grabFrom([{ x, y }], o);
  assert.equal(g(0, 0), null); assert.equal(g(0, 0.8), 'nose'); assert.equal(g(0, -0.8), 'tail'); assert.equal(g(0.8, -0.3), 'indy'); assert.equal(g(0.8, 0.3), 'mute'); assert.equal(g(-0.8, 0.3), 'melon'); assert.equal(g(-0.8, -0.3), 'stale');
  assert.equal(g(-0.8, -0.3, { stance: 'goofy' }), 'indy'); assert.equal(g(0, 0.8, { switched: true }), 'tail'); assert.equal(grabFrom([{ x: -0.8, y: 0 }, { x: 0.8, y: 0.1 }]), 'truck');
});

const mem = (init = {}) => { const m = new Map(Object.entries(init)); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), m }; };

test('saves survive a reload, and damage or tampering cannot break them', () => {
  const s = mem(); const a = new Store(s); a.earn(50); a.set({ stance: 'goofy', board: 'house' });
  assert.deepEqual(a.log({ id: 'back1', landing: 'stomped', grab: 'indy' }, { rotation: 360, flips: 1 }), { fresh: true, newGrab: true });
  assert.deepEqual(a.log({ id: 'back1', landing: 'clean', grab: 'indy' }), { fresh: false, newGrab: false }); a.log({ id: 'wild1', bail: 'edge' });
  const b = new Store(s); assert.equal(b.data.stance, 'goofy'); assert.equal(b.data.tricks.back1.n, 2); assert.equal(b.data.stats.bails, 1); assert.equal(b.data.flakes, 50); assert.equal(b.data.tricks.wild1, undefined);
  for (const bad of ['{', 'null', '[]', '"x"', '{"boards":5,"flakes":"lots","stats":null,"best":{"throw":3},"board":"nope","stance":7,"tricks":[],"control":"mind"}']) { const c = new Store(mem({ 'tamedog.v1': bad })).data; assert.equal(c.flakes, 0); assert.deepEqual(c.boards, ['house']); assert.equal(c.board, 'house'); assert.equal(c.best.throw.lap, 0); assert.equal(c.stats.bails, 0); assert.equal(c.stance, 'regular'); assert.equal(c.control, null); }
  assert.equal(new Store(null).data.flakes, 0);
});

test('best scores are kept apart for throwing and flicking', () => {
  const a = new Store(mem()); assert.equal(a.best('throw', 'lap', 900).record, true); assert.equal(a.best('flick', 'lap', 500).record, true); assert.equal(a.best('throw', 'lap', 800).record, false); assert.equal(a.data.best.flick.lap, 500);
});

test('the swipe drawn for every trick really does that trick, in every stance', () => {
  const size = 390; const missed = [];
  for (const id of ALL_IDS) for (const stance of ['regular', 'goofy']) for (const switched of [false, true]) {
    if (id === 'air') continue;
    const s = strokeFor(id, { stance, switched }); const aim = parseId(id); let ok = false;
    for (const time of [0.30, 0.22, 0.16, 0.12, 0.09, 0.07]) {
      const pts = Array.from({ length: 9 }, (_, i) => ({ x: (s.from[0] + (s.to[0] - s.from[0]) * (i / 8)) * size, y: (s.from[1] + (s.to[1] - s.from[1]) * (i / 8)) * size, t: (i / 8) * time }));
      const f = readSwipe(pts, size, aim); if (!f) continue;
      if (switched && f.axis) f.axis = f.axis.map((v) => -v);
      ok ||= levels(f).some((l) => l.t <= f.T && classify(pathOf(f, l.t), { stance, switched }).id === id);
    }
    if (!ok) missed.push(`${id} ${stance}${switched ? ' switch' : ''}`);
  }
  assert.deepEqual(missed, []);
});

test('the words for a swipe match the drawing', () => {
  assert.match(howToFlick('back1'), /^Swipe left, straight through the middle\. Land after one flip\.$/);
  assert.match(howToFlick('tame2'), /^Swipe up, .*two flips/);
  assert.match(howToFlick('spin-fs-360'), /^Swipe left across the top.*360/);
  assert.match(howToFlick('spin-fs-360', { stance: 'goofy' }), /^Swipe right/);
  for (const id of ALL_IDS) assert.ok(howToFlick(id).length < 110, id);
});

const win = { handlers: {}, addEventListener(n, f) { (this.handlers[n] ||= new Set()).add(f); }, removeEventListener(n, f) { this.handlers[n]?.delete(f); }, fire(n, e) { this.handlers[n]?.forEach((f) => f(e)); } };
globalThis.window ||= win; const rig = { el: win, w: 390, h: 844, glass: (e) => e, local: (e) => e };
const key = (k, type = 'keydown') => win.fire(type, { type, key: k, preventDefault() {}, repeat: false });

test('the grab written on a spot is the grab you get there, riding either way', () => {
  for (const stance of ['regular', 'goofy']) for (const switched of [false, true]) for (const [id, [x, y]] of Object.entries(grabSpots({ stance, switched }))) {
    const opts = { stance, switched }; const flick = new FlickInput({ rig, surface: win, on: {}, now: () => 0 }); flick.arm({ ...opts, grabs: true });
    assert.equal(flick.settle({ opts, hits: [{ x: x * 0.85, y: y * 0.9, t0: 0, t1: 0.1 }] }).grab, id, `flicking ${stance} ${switched ? 'switch' : ''} ${id}`);
    flick.close();
    // A thrown phone really has been turned round, so its own left and right swap.
    const d = switched ? -1 : 1; assert.equal(grabFrom([{ x: d * x * 0.85, y: d * y * 0.9 }], opts), id, `throwing ${stance} ${switched ? 'switch' : ''} ${id}`);
  }
});

test('a Straight Air can be done from the keyboard when it is asked for, and only then', () => {
  for (const k of [' ', 'ArrowUp', 'a']) {
    let t = 10; let landed = null; const flick = new FlickInput({ rig, surface: win, on: { land: (j) => { landed = j; } }, now: () => t }); flick.arm({ stance: 'regular', switched: false, grabs: true, aim: parseId('air') });
    key(k); assert.equal(flick.state, 'air', `${JSON.stringify(k)} pops`); t += 0.9; key(' '); assert.equal(landed.res.id, 'air'); flick.close();
  }
  const flick = new FlickInput({ rig, surface: win, on: {}, now: () => 0 }); flick.arm({ stance: 'regular', switched: false, grabs: true, aim: null }); key(' '); assert.equal(flick.state, 'ready', 'space alone does not waste a jump'); flick.close();
});

test('a second bounce while the throw is being scored is not a new throw', () => {
  const listening = () => win.handlers.pointerdown?.size || 0; const before = listening(); const seen = []; const thrown = new ThrowInput({ rig, on: { launch: () => seen.push('launch'), land: () => { seen.push('land'); thrown.disarm(); }, hand: () => seen.push('hand') } }); thrown.arm({ stance: 'regular', switched: false });
  const sim = simulateThrow({ w0: [0, 0, 12], air: 0.45, seed: 3, drop: true, after: 0.45 }); sim.samples.forEach((s) => thrown.feed(s)); let t = sim.samples.at(-1).t;
  for (let i = 0; i < 14; i++) thrown.feed({ t: t += 1 / 60, a: [0.1, 0.1, 0.2], w: [3, 1, 2] }); // off the floor again
  for (let i = 0; i < 40; i++) thrown.feed({ t: t += 1 / 60, a: [0.1, 0.2, i < 3 ? 40 : 9.8], w: [0.1, 0.1, 0] });
  assert.deepEqual(seen, ['launch', 'land']); assert.equal(thrown.settle(thrown.cur).bail, 'yardsale'); thrown.close(); assert.equal(listening(), before, 'lets go of the page');
});

test('two open tabs do not wipe each other', () => {
  const disk = new Map(); const tabs = [0, 1].map(() => { const w = { on: null, addEventListener(n, f) { this.on = f; } }; return { w, storage: null }; });
  tabs.forEach((me, i) => { me.storage = { getItem: (k) => disk.get(k) ?? null, setItem: (k, v) => { disk.set(k, v); tabs[1 - i].w.on?.({ key: k, newValue: v }); } }; });
  const [a, b] = tabs.map((x) => { const s = new Store(x.storage); s.watch(x.w); return s; });
  b.earn(500); b.log({ id: 'back1', landing: 'stomped' }); b.best('flick', 'lap', 4000); a.set({ sound: false });
  for (const s of [a, b, new Store(tabs[0].storage)]) assert.deepEqual([s.data.flakes, s.data.tricks.back1.n, s.data.best.flick.lap, s.data.sound], [500, 1, 4000, false]);
});

test('slow phones get a lighter picture, but only when that makes it smoother', () => {
  // cost(share) is what one frame takes to draw; a 60 Hz screen shows it at the next tick.
  const run = (cost, { floor = 0, hiccup = 0 } = {}) => { let share = 1; const seen = [1]; const p = new Pace((s) => { share = s; seen.push(s); }); for (let i = 0; i < 1500; i++) { const ticks = Math.ceil(Math.max(cost(share), floor) * 60 - 1e-6); p.frame(hiccup && i % 9 === 0 ? hiccup : ticks / 60); } return [share, seen]; };
  assert.deepEqual(run(() => 0.006), [1, [1]], 'a fast phone is left alone');
  assert.deepEqual(run(() => 0.006, { hiccup: 0.09 }), [1, [1]], 'the odd hiccup is not a slow phone');
  assert.deepEqual(run(() => 0.006, { floor: 1 / 30 }), [1, [1, 0.78, 0.6, 1]], 'power saving: full sharpness comes back');
  assert.deepEqual(run((s) => 0.026 * s * s), [0.78, [1, 0.78]], 'one step is enough');
  assert.deepEqual(run((s) => 0.032 * s * s), [0.6, [1, 0.78, 0.6]], 'the first step hides behind the screen rate');
  assert.deepEqual(run((s) => 0.12 * s * s), [0.6, [1, 0.78, 0.6]], 'very slow: the lightest there is');
});
