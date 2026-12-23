import test from 'node:test';
import assert from 'node:assert/strict';
import { FlickInput, LATE, coachFlick, flightAt, flipsIn, grabKeys, grabPoints, heightAt, howToFlick, howToKey, isMark, judge, keysFor, levels, makeFlight, markName, pathOf, reachOf, readSwipe, strokeFor, swipeFault, timing, tolerance, windowsAt } from '../src/input/flick.js';
import { ThrowInput } from '../src/input/throw.js';
import { classify, gradeLanding, grabFrom, grabSpots, inBook, parseId, trickName, ALL_IDS } from '../src/core/tricks.js';
import { Store } from '../src/platform/store.js';
import { Pace } from '../src/platform/pace.js';
import { simulateThrow } from '../src/core/sim.js';

// A board 400 px long, seen from straight above in the middle of a 390 x 844
// screen. Spots on it are measured in half lengths from its middle.
const board = { size: 390, at: (x, y) => ({ x: 195 + x * 200, y: 422 - y * 200 }), under: (px, py) => ({ x: (px - 195) / 200, y: (422 - py) / 200 }) };
const stroke = (x0, y0, x1, y1, ms = 120) => Array.from({ length: 9 }, (_, i) => { const p = board.at(x0 + ((x1 - x0) * i) / 8, y0 + ((y1 - y0) * i) / 8); return { px: p.x, py: p.y, t: (ms / 1000) * (i / 8) }; });
const swipe = (...a) => readSwipe(stroke(...a), board);
const land = (f, i = 0, opts) => classify(pathOf(f, levels(f)[i].t), opts);
const SIDES = [[1, 0], [-1, 0], [0, 1], [0, -1]];

test('swiping through the middle flips it the way you pushed', () => {
  assert.equal(land(swipe(0, -0.45, 0, 0.45)).id, 'tame1', 'push up: over the nose');
  assert.equal(land(swipe(0, 0.45, 0, -0.45)).id, 'wild1', 'pull down: over the tail');
  assert.equal(land(swipe(-0.45, 0, 0.45, 0)).id, 'front1', 'push right: over the toe edge');
  assert.equal(land(swipe(0.45, 0, -0.45, 0)).id, 'back1', 'push left: over the heel edge');
});

test('swiping across the nose or tail spins it', () => {
  const f = swipe(0.35, 1, -0.35, 1);
  assert.equal(f.flip, 0); assert.ok(f.spin > 0);
  assert.equal(land(f).id, 'spin-fs-180'); assert.equal(land(f, 1).id, 'spin-fs-360');
  assert.equal(land(swipe(0.35, -1, -0.35, -1)).dir, 'bs');
});

test('over a foot a harder swipe makes more flips and a later tap more turn, and near a foot it tips as it spins', () => {
  // 160 px in this many ms: a gentle swipe, a hard one, and all there is.
  const [GENTLE, HARD, ALL] = [240, 125, 70]; const marks = (x, y, ms, up) => { const f = up ? swipe(y, -x, y, x, ms) : swipe(x, y, -x, y, ms); return levels(f).map((l) => classify(pathOf(f, l.t)).id); };
  assert.deepEqual(marks(0.4, 0.39, GENTLE), ['back1-fs-180', 'back1-fs-360', 'back1-fs-540']);
  assert.deepEqual(marks(0.4, 0.39, HARD), ['back1-fs-180', 'back2-fs-180', 'back2-fs-360', 'back2-fs-540']);
  assert.deepEqual(marks(0.4, 0.39, ALL), ['back1-fs-180', 'back2-fs-360', 'back3-fs-360', 'back3-fs-540']);
  assert.deepEqual(marks(0.4, -0.39, HARD), ['back1-bs-180', 'back2-bs-180', 'back2-bs-360', 'back2-bs-540'], 'over the other foot it turns the other way');
  assert.deepEqual(marks(-0.4, 0.39, ALL), ['front1-bs-180', 'front2-bs-180', 'front2-bs-360', 'front2-bs-540'], 'no triple turns in the book over the toes');
  for (const ms of [GENTLE, HARD, ALL]) assert.deepEqual(marks(0.4, 0.39, ms, true), ['tame1-fs-180', 'tame1-fs-360'], 'end over end it turns with one flip');
  assert.equal(land(swipe(0.4, 0.65, -0.4, 0.65), 1).id, 'cork-fs-360');
  // The easy one is there however hard you swipe, and there is time for it.
  for (const ms of [GENTLE, HARD, ALL]) { const f = swipe(0.4, 0.39, -0.4, 0.39, ms); const [first, ...more] = levels(f); const w = windowsAt(f, first); assert.ok(first.t > 0.45 && w.fine > 0.045); for (const l of more) assert.ok(windowsAt(f, l).fine < w.fine && l.t < f.T); }
});

test('the number of flips the game has asked for reaches a little further', () => {
  assert.deepEqual([0, 0.5, 0.6, 0.95, 1.05, 2].map((p) => flipsIn(p)), [1, 1, 2, 2, 3, 3]);
  assert.deepEqual([flipsIn(0.6, 1), flipsIn(0.5, 2), flipsIn(1.05, 2), flipsIn(0.95, 3)], [1, 2, 2, 3], 'a near miss counts');
  assert.deepEqual([flipsIn(0.7, 1), flipsIn(0.4, 2), flipsIn(1.2, 2), flipsIn(0.8, 3)], [2, 1, 3, 2], 'but only a near one');
});

test('goofy riders get mirrored names for the same swipe', () => {
  assert.equal(land(swipe(-0.45, 0, 0.45, 0), 0, { stance: 'goofy' }).id, 'back1');
});

test('harder swipes turn faster, and tiny ones do nothing', () => {
  const slow = swipe(0.3, 1, -0.3, 1, 260); const fast = swipe(0.6, 1, -0.6, 1, 90);
  assert.ok(Math.abs(fast.spin) > Math.abs(slow.spin) * 1.5);
  assert.equal(swipe(0, 0, 0.03, 0.02), null); assert.equal(swipe(0, 0, 0.3, 0, 900), null);
});

test('every level moment is a stomped landing with the promised degrees', () => {
  for (const zone of ['flip', 'both', 'cork', 'spin']) for (const dir of SIDES) for (const turn of [1, -1]) for (const rate of [160, 300, 480, 700, 760]) {
    const f = makeFlight({ zone, dir, turn, power: (rate - 150) / 560, rate });
    for (const l of levels(f)) {
      const r = classify(pathOf(f, l.t)); const what = `${JSON.stringify({ zone, dir, turn, rate })} at ${l.t.toFixed(2)} -> ${r.id}`;
      assert.equal(gradeLanding(r).landing, 'stomped', what); assert.equal(r.spin + 360 * r.flips, l.deg, what); assert.equal(judge(f, l.t).landing, 'stomped', what);
    }
  }
});

test('every trick in the book can be flicked, whether or not the game asks for it', () => {
  // Real strokes only: straight lines across the screen, at human speeds.
  const strokes = []; for (const at of [0, 0.2, 0.34, 0.42, 0.5, 0.65, 1]) for (const L of [0.3, 0.45, 0.65, 0.9]) for (const ms of [70, 100, 160, 240]) for (const s of [1, -1]) for (const o of [1, -1]) { strokes.push(stroke(-s * L, o * at, s * L, o * at, ms), stroke(o * at, -s * L, o * at, s * L, ms)); }
  const missing = [];
  for (const id of ALL_IDS) for (const stance of ['regular', 'goofy']) for (const aim of [parseId(id), null]) {
    if (id === 'air' && !aim) continue; // a swipe always turns it over or round
    const hit = strokes.some((p) => { const f = readSwipe(p, board, { aim, stance }); return f && levels(f).some((l) => l.t < f.T && classify(pathOf(f, l.t), { stance }).id === id); });
    if (!hit) missing.push(`${trickName(id)} (${stance}${aim ? '' : ', not asked for'})`);
  }
  assert.deepEqual(missing, []);
});

test('whatever you swipe, there is something to tap on, and only the biggest spins are not in the book', () => {
  const got = new Set();
  for (const stance of ['regular', 'goofy']) for (const switched of [false, true]) for (const zone of ['flip', 'both', 'cork', 'spin']) for (const dir of SIDES) for (const turn of [1, -1]) for (let power = 0; power <= 1.2; power += 0.04) {
    const f = makeFlight({ zone, dir, turn, power, stance, switched }); const on = levels(f).filter((l) => l.t < f.T); assert.ok(on.length, JSON.stringify({ zone, dir, power })); for (const l of on) got.add(classify(pathOf(f, l.t), { stance, switched }).id);
  }
  assert.deepEqual(ALL_IDS.filter((id) => !got.has(id)), ['air']);
  assert.deepEqual([...got].filter((id) => !inBook(id)).sort(), ['cork-bs-1260', 'cork-fs-1260', 'spin-bs-1260', 'spin-fs-1260']);
});

test('timing decides the landing, and the game can say by how much you missed', () => {
  const f = makeFlight({ zone: 'spin', turn: 1, power: 0.3, rate: 350 }); const { t } = levels(f)[0];
  const grade = (d) => { const g = judge(f, t + d); return g.landing || g.bail; };
  assert.deepEqual([0, 0.05, -0.05, 0.08, 0.15, -0.15, 0.2].map(grade), ['stomped', 'stomped', 'stomped', 'clean', 'sketchy', 'sketchy', 'edge']);
  assert.equal(timing(judge(f, t + 0.004)), 'Dead on'); assert.equal(timing(judge(f, t + 0.05)), '0.05 s late'); assert.equal(timing(judge(f, t - 0.08)), '0.08 s early'); assert.equal(timing({ dropped: true }), 'Never tapped');
  assert.ok(heightAt(f, f.T / 2) > 1 && Math.abs(heightAt(f, f.T)) < 1e-9); assert.equal(flightAt(f, 0)[0], 1);
});

test('bigger tricks, grabs and storms leave less room for error', () => {
  const at = (deg, flips = 0, o) => tolerance({ deg, flips }, o);
  assert.ok(at(360) > at(720) && at(720) > at(1080)); assert.ok(at(360, 1) > at(720, 2) && at(720, 2) > at(1080, 3)); assert.ok(at(360, 1) > at(720, 1));
  assert.ok(at(360, 1, { grab: true }) < at(360, 1)); assert.equal(at(360, 1, { storm: 0.5 }), at(360, 1) / 2);
  const f = makeFlight({ zone: 'flip', dir: [-1, 0], power: 0.7 }); const [one, two] = levels(f).map((l) => windowsAt(f, l)); assert.ok(one.hot > two.hot && one.fine > one.hot && two.hot > 0.02, 'a double still leaves a human a chance');
  // What the bar shows is what the judge goes by.
  const l = levels(f)[1]; for (const s of [1, -1]) { assert.equal(judge(f, l.t + s * windowsAt(f, l).hot * 0.98).landing, 'stomped'); assert.equal(judge(f, l.t + s * windowsAt(f, l).fine * 0.98).landing, 'clean'); }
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
  // Alpenglow used to be called something else, and whoever bought it keeps it.
  const old = new Store(mem({ 'tamedog.v1': '{"skies":["bluebird","lastchair"],"sky":"lastchair"}' })).data; assert.deepEqual([old.skies, old.sky], [['bluebird', 'alpenglow'], 'alpenglow']);
});

test('best scores are kept apart for throwing and flicking', () => {
  const a = new Store(mem()); assert.equal(a.best('throw', 'lap', 900).record, true); assert.equal(a.best('flick', 'lap', 500).record, true); assert.equal(a.best('throw', 'lap', 800).record, false); assert.equal(a.data.best.flick.lap, 500);
});

test('the swipe drawn for every trick does that trick in every mode, for every rider', () => {
  const missed = []; const SPEEDS = [300, 260, 220, 190, 160, 140, 120, 105, 90, 80, 70, 60];
  for (const id of ALL_IDS) for (const stance of ['regular', 'goofy']) for (const switched of [false, true]) {
    if (id === 'air') continue;
    const opts = { stance, switched }; const s = strokeFor(id, opts); const works = (aim) => SPEEDS.filter((ms) => {
      const f = readSwipe(stroke(...s.from, ...s.to, ms), board, { ...opts, aim }); const ok = !!f && levels(f).some((l) => l.t < f.T && classify(pathOf(f, l.t), opts).id === id);
      if (f) assert.equal(!swipeFault(f, id, opts), ok, `${id} in ${ms} ms: the coach and the namer agree`); return ok;
    });
    const [asked, alone] = [works(parseId(id)), works(null)]; if (!alone.length) missed.push(`${id} ${stance}${switched ? ' switch' : ''}`);
    // Asking for a trick only makes room for near misses. It never changes what a swipe that works does.
    assert.ok(alone.every((ms) => asked.includes(ms)) && asked.length - alone.length <= 3, `${id}: ${alone} / ${asked}`);
  }
  assert.deepEqual(missed, []);
});

test('at any speed, a swipe for any trick takes off with a mark to tap on, or was too weak to be one', () => {
  let flown = 0; let back = 0;
  for (const id of ALL_IDS.filter((x) => x !== 'air')) for (const stance of ['regular', 'goofy']) for (const switched of [false, true]) for (const ms of [40, 60, 90, 130, 180, 240, 320, 420, 560, 1500]) for (const long of [0.5, 0.75, 1, 1.4]) {
    const g = table(); const o = { stance, switched, grabs: true, aim: parseId(id) }; g.input.arm(o); const { from: [x0, y0], to: [x1, y1] } = strokeFor(id, { stance, switched }); const [mx, my] = [(x0 + x1) / 2, (y0 + y1) / 2];
    g.swipe(stroke(mx + (x0 - mx) * long, my + (y0 - my) * long, mx + (x1 - mx) * long, my + (y1 - my) * long, ms)); const what = `${trickName(id)}, ${stance}${switched ? ' switch' : ''}, ${ms} ms, length ${long}`; const f = g.input.flight;
    if (g.input.state === 'ready') { back++; assert.equal(g.log.at(-1), 'weak', what); continue; }
    flown++; assert.equal(g.input.state, 'air', what); assert.ok(levels(f).length, `${what}: nothing to tap on`);
    for (let t = 0; t <= f.T + 0.3; t += 0.05) { const j = judge(f, t); assert.ok((j.landing || j.bail) && Number.isFinite(j.miss), `${what} at ${t.toFixed(2)}`); }
  }
  assert.ok(flown > 4000 && back > 100, `${flown} took off, ${back} did not`);
});

test('holding a key longer is a harder swipe', () => {
  for (const [held, n, words] of [[0.2, 1, /^Swipe harder, for two flips\.$/], [0.6, 2, /^$/], [0.9, 3, /^Too hard: that makes three flips\. Swipe more gently\.$/]]) {
    let t = 10; const keys = new FlickInput({ rig, surface: win, on: {}, now: () => t }); keys.arm(READY); key('ArrowLeft'); key('a'); t += held; key('a', 'keyup');
    assert.equal(keys.state, 'air'); assert.equal(keys.flight.flips, n); assert.match(swipeFault(keys.flight, 'back2-fs-180', READY), words); keys.close(); win.handlers = {};
  }
});

test('a swipe the system takes away is not a jump, and a second finger does not spoil one', () => {
  const g = table(); const pts = stroke(0.45, 0, -0.45, 0); const begin = (n) => { const t0 = g.t; pts.slice(0, n).forEach((p, i) => { g.t = t0 + p.t; g.touch(i ? 'move' : 'down', p.px, p.py); }); return t0; };
  g.input.arm(READY); begin(6); g.touch('cancel', pts[5].px, pts[5].py); assert.equal(g.input.state, 'ready'); assert.equal(g.log.at(-1), 'lost'); g.t += 0.5;
  // The palm touches down half way along; the swipe goes on.
  const t0 = begin(5); g.touch('down', 30, 800, 2); pts.slice(5).forEach((p) => { g.t = t0 + p.t; g.touch('move', p.px, p.py); }); g.touch('up', pts.at(-1).px, pts.at(-1).py); assert.equal(g.input.state, 'air'); assert.equal(classify(pathOf(g.input.flight, levels(g.input.flight)[0].t), READY).id, 'back1');
  // But a finger whose lifting never arrived must not block the next one for ever.
  const h = table(); h.input.arm(READY); h.touch('down', 195, 400, 1); h.t += 1; const again = h.t; pts.forEach((p, i) => { h.t = again + p.t; h.touch(i ? 'move' : 'down', p.px, p.py, 2); }); h.touch('up', pts.at(-1).px, pts.at(-1).py, 2); assert.equal(h.input.state, 'air');
});

test('the words for a swipe match the drawing', () => {
  assert.equal(howToFlick('back1'), 'Swipe left between the feet. Tap after one flip.');
  assert.equal(howToFlick('tame2'), 'Swipe up between the feet, hard. Tap after two flips.');
  assert.equal(howToFlick('spin-fs-360'), 'Swipe left across the top end. Tap to land on 360.');
  assert.equal(howToFlick('back1-bs-180'), 'Swipe left over the bottom foot. Tap to land on 540.');
  assert.deepEqual(['back1-fs-540', 'back2-fs-180', 'back3-fs-360'].map((id) => howToFlick(id)), ['Swipe left over the top foot, gently. Tap to land on 900.', 'Swipe left over the top foot, hard. Tap to land on 900.', 'Swipe left over the top foot, as hard as you can. Tap to land on 1440.']);
  assert.match(howToFlick('spin-fs-360', { stance: 'goofy' }), /^Swipe right/);
  for (const id of ALL_IDS) assert.ok(howToFlick(id).length < 90, id);
  assert.deepEqual([{ deg: 360, flips: 1 }, { deg: 720, flips: 2 }, { deg: 540, flips: 1 }, { deg: 180, flips: 0 }, { deg: 0, flips: 0 }].map(markName), ['Flip', 'Double', '540', '180', 'Land']);
});

test('the coach says what was wrong: the swipe first, then the tap', () => {
  const o = { stance: 'regular' }; const go = (zone, dir, turn, power) => makeFlight({ zone, dir, turn, power });
  assert.match(swipeFault(go('spin', [1, 0], 1, 0.4), 'back1', o), /That was a spin\. Swipe between the feet/);
  assert.match(swipeFault(go('flip', [1, 0], 1, 0.4), 'back1', o), /Wrong way over\. Swipe left/);
  assert.match(swipeFault(go('flip', [0, 1], 1, 0.4), 'spin-bs-180', o), /That flipped/);
  assert.match(swipeFault(go('both', [-1, 0], 1, 0.4), 'back1', o), /turned as well as flipped/);
  assert.match(swipeFault(go('flip', [-1, 0], 1, 0.1), 'back2', o), /Swipe faster, to get it round to Double/);
  assert.match(swipeFault(go('both', [-1, 0], 1, 0.3), 'back3-fs-360', o), /^Swipe as hard as you can, for three flips\.$/); assert.match(swipeFault(go('both', [-1, 0], 1, 0.7), 'back1-fs-540', o), /^Too hard: that makes two flips/);
  assert.equal(swipeFault(go('both', [-1, 0], 1, 0.7), 'back1-fs-180', o), '', 'half a turn and one flip is on the way of them all');
  const f = go('flip', [-1, 0], 1, 0.7); const jump = (t, more) => ({ flight: f, res: classify(pathOf(f, t), o), ...judge(f, t), ...more }); const [one, two] = levels(f);
  assert.equal(coachFlick(jump(one.t), 'back1', o), 'That is the one.');
  assert.match(coachFlick(jump(two.t), 'back1', o), /go round too far\. Tap on Flip/); assert.match(coachFlick(jump(one.t), 'back2', o), /too soon\. Wait for Double/);
  assert.match(coachFlick(jump(f.T, { dropped: true, bail: 'late' }), 'back1', o), /Tap when the needle is on Flip/);
  assert.match(coachFlick({ dropped: true, bail: 'late', res: { id: 'air' } }, 'air', o), /Tap a second time/); assert.equal(coachFlick({ landing: 'clean', res: { id: 'air' } }, 'air', o), 'That is the one.');
});

const win = { handlers: {}, addEventListener(n, f) { (this.handlers[n] ||= new Set()).add(f); }, removeEventListener(n, f) { this.handlers[n]?.delete(f); }, fire(n, e) { this.handlers[n]?.forEach((f) => f(e)); } };
globalThis.window ||= win; const rig = { el: win, w: 390, h: 844, glass: (e) => e, local: (e) => e };
const key = (k, type = 'keydown', shiftKey = false) => win.fire(type, { type, key: k, shiftKey, preventDefault() {}, repeat: false });
const KEY = { '←': 'ArrowLeft', '→': 'ArrowRight', '↑': 'ArrowUp', '↓': 'ArrowDown', A: 'a', D: 'd' };

test('every trick has its keys, and doing what the game says about them lands it, for every rider', () => {
  const TIMES = [[0.04, 0.1, 0.2], [0.4, 0.5, 0.65], [0.85, 1, 1.4]]; const SAYS = [/^Press /, /^Hold .+ for half a second, then let go\./, /^Hold .+ for a full second, then let go\./];
  for (const id of ALL_IDS.filter((x) => x !== 'air')) for (const stance of ['regular', 'goofy']) for (const switched of [false, true]) {
    const o = { stance, switched }; const { keys, hold } = keysFor(id, o); const words = howToKey(id, o); const want = parseId(id); const what = `${id}, ${stance}${switched ? ' switch' : ''}: ${words}`;
    assert.match(words, SAYS[hold], what); assert.doesNotMatch(words, /\b(tap|click|swipe|finger)/i, what); for (const k of keys) assert.ok(words.includes(k), what);
    assert.ok(words.endsWith(want.flips && !want.spin ? `Press space after ${['one flip', 'two flips', 'three flips'][want.flips - 1]}.` : `Press space to land on ${want.spin + 360 * want.flips}.`), what);
    for (const held of TIMES[hold]) for (const aim of [null, want]) { // with the game asking for it or not
      let t = 10; let out = null; const flick = new FlickInput({ rig, surface: win, on: { land: (j) => { out = j; } }, now: () => t }); flick.arm({ ...o, grabs: true, aim });
      const press = keys.filter((k) => k !== 'Shift').map((k) => KEY[k]); const shift = keys.includes('Shift'); for (const k of press) key(k, 'keydown', shift); t += held; for (const k of press) { key(k, 'keyup', shift); t += 0.02; }
      const mark = levels(flick.flight).find((l) => isMark(l, want)); assert.ok(mark, `${what} held ${held} s`); t = flick.t0 + mark.t + 0.03; key(' ');
      assert.deepEqual([out.res.id, out.landing, flick.settle(out).grab], [id, 'stomped', null], `${what} held ${held} s`); flick.close(); win.handlers = {};
    }
  }
  assert.match(howToKey('air'), /^Press space to pop it/); assert.deepEqual(keysFor('air').keys, ['Space']);
});

test('a key held down says what it has got to so far', () => {
  let t = 10; const flick = new FlickInput({ rig, surface: win, on: {}, now: () => t }); const so = (...keys) => { flick.arm({ stance: 'regular', switched: false, grabs: true, aim: null }); keys.forEach((k) => key(k)); const t0 = t; const seen = [0.05, 0.5, 0.9].map((s) => { t = t0 + s; return reachOf(flick.charge, {}); }); keys.forEach((k) => key(k, 'keyup')); return seen; };
  assert.equal(flick.charge, null); assert.deepEqual(so('ArrowLeft'), ['back1', 'back2', 'back3']); assert.deepEqual(so('ArrowLeft', 'a'), ['back1-fs-180', 'back2-fs-180', 'back3-fs-360']);
  const spins = so('d').map((id) => parseId(id).spin); assert.ok(spins[0] >= 360 && spins[0] < spins[1] && spins[1] < spins[2] && spins[2] >= 1080, spins.join()); assert.equal(flick.charge, null, 'nothing is held in the air'); flick.close(); win.handlers = {};
});

test('every grab has the key that lies where its name does, and a key counts like a finger', () => {
  for (const stance of ['regular', 'goofy']) for (const switched of [false, true]) {
    const o = { stance, switched }; const keys = grabKeys(o); const [mx, my] = [rig.w / 2, rig.h * 0.475];
    // [key, pressed at, let go at], in seconds from the mark
    const grab = (...presses) => {
      let t = 10; const flick = new FlickInput({ rig, surface: win, on: {}, now: () => t }); flick.arm({ ...o, grabs: true }); flick.launch(makeFlight({ zone: 'flip', dir: [-1, 0], power: 0.4 })); const at = 10 + levels(flick.flight)[0].t + 0.03;
      for (const [when, k, type] of presses.flatMap(([k, a, b]) => [[a, k, 'keydown'], [b, k, 'keyup']]).sort((a, b) => a[0] - b[0])) { t = at + when; key(KEY[k], type); } t = at + 1.2; const got = flick.settle(flick.cur).grab; flick.close(); win.handlers = {}; return got;
    };
    for (const [id, [x, y]] of Object.entries(grabPoints(rig, o))) { assert.equal(keys[id], Math.abs(x - mx) < 1 ? (y < my ? '↑' : '↓') : y < my ? (x < mx ? '←' : '→') : x < mx ? 'A' : 'D', `${id} ${stance} ${switched}`); assert.equal(grab([keys[id], 0, 0.1]), id); }
    assert.equal(grab([keys.melon, 0, 0.9]), 'method', 'held for a second'); assert.equal(grab(['←', 0, 0.1], ['→', 0.1, 0.2]), 'truck', 'one for each edge'); assert.equal(grab([keys.mute, 0, 0.1], [keys.melon, 0.4, 0.5]), 'mute', 'too late for the second');
  }
});

test('the grab written on a spot is the grab you get there, riding either way', () => {
  for (const [w, h] of [[390, 844], [320, 568], [1280, 720]]) for (const stance of ['regular', 'goofy']) for (const switched of [false, true]) {
    const opts = { stance, switched }; const spots = Object.entries(grabPoints({ w, h }, opts)); const seen = [];
    for (const [id, [x, y]] of spots) {
      let t = 5; const flick = new FlickInput({ rig: { ...rig, w, h }, surface: win, on: {}, now: () => t }); flick.arm({ ...opts, grabs: true }); flick.launch(makeFlight({ zone: 'flip', dir: [-1, 0], power: 0.4 }));
      t = 5 + levels(flick.flight)[0].t + 0.03; const off = 30 * Math.SQRT1_2; win.fire('pointerdown', { pointerId: 1, x: x + off, y: y - off }); // a thumb's width off
      assert.equal(flick.settle(flick.cur).grab, id, `flicking ${stance} ${switched ? 'switch' : ''} ${id} on ${w} x ${h}`); seen.push([x, y]); flick.close(); win.handlers = {};
    }
    // The names stand apart, on the screen, and the middle of it is free for a plain landing.
    for (const [x, y] of seen) { assert.ok(x > 40 && x < w - 40 && y > 40 && y < h - 40); assert.ok(Math.hypot(x - w / 2, y - h * 0.475) > 60); for (const q of seen) assert.ok(q[0] === x && q[1] === y || Math.hypot(q[0] - x, q[1] - y) > 96, `${w} x ${h}`); }
  }
  // A thrown phone really has been turned round, so its own left and right swap.
  for (const stance of ['regular', 'goofy']) for (const switched of [false, true]) for (const [id, [x, y]] of Object.entries(grabSpots({ stance, switched }))) { const d = switched ? -1 : 1; assert.equal(grabFrom([{ x: d * x * 0.85, y: d * y * 0.9 }], { stance, switched }), id, `throwing ${stance} ${switched ? 'switch' : ''} ${id}`); }
});

// One player's screen: a clock turned by hand, and fingers.
function table(over = {}) {
  const me = { t: 100, log: [], jump: null }; const surface = { on: {}, addEventListener(n, f) { this.on[n] = f; }, setPointerCapture() {} };
  const say = (n) => (...a) => { me.log.push(n); return over[n]?.(...a); };
  me.input = new FlickInput({ rig, surface, on: { ...Object.fromEntries(['touch', 'drag', 'allow', 'launch', 'weak', 'lost', 'skip', 'sweep'].map((n) => [n, say(n)])), land: (j) => { me.log.push('land'); me.jump = j; } }, now: () => me.t }); me.input.map = board;
  me.touch = (n, x, y, id = 1, more = {}) => surface.on[`pointer${n}`]({ pointerId: id, x, y, ...more });
  me.swipe = (pts = stroke(0.45, 0, -0.45, 0)) => { const t0 = me.t; pts.forEach((p, i) => { me.t = t0 + p.t; me.touch(i ? 'move' : 'down', p.px, p.py); }); const e = pts.at(-1); me.touch('up', e.px, e.py); };
  return me;
}
const READY = { stance: 'regular', switched: false, grabs: true, aim: null };

test('a jump from the first touch to the landing', () => {
  const g = table(); g.input.arm(READY); g.swipe();
  assert.equal(g.input.state, 'air'); assert.deepEqual([g.log[0], g.log.at(-2), g.log.at(-1)], ['touch', 'allow', 'launch']); const start = g.t;
  g.t = start + 0.1; g.touch('down', 195, 400); g.touch('up', 195, 400); assert.equal(g.input.state, 'air', 'a stray second tap straight after the swipe does not count');
  const mark = levels(g.input.flight)[0]; g.t = start + mark.t + 0.03; g.touch('down', 195, 400); // the eye is a little behind
  assert.equal(g.input.state, 'landed'); assert.equal(g.jump.landing, 'stomped'); assert.equal(g.jump.res.id, 'back1'); assert.equal(timing(g.jump), 'Dead on'); assert.equal(g.jump.dropped, false);
});

test('never tapping is a crash of its own, and the storm asks for tidier landings', () => {
  const g = table(); g.input.arm(READY); g.swipe(); g.t += g.input.flight.T + LATE - 0.01; g.input.tick(); assert.equal(g.input.state, 'air'); g.t += 0.02; g.input.tick(); assert.equal(g.jump.bail, 'late'); assert.equal(g.jump.dropped, true);
  const off = (storm) => { const s = table(); s.input.arm({ ...READY, storm }); s.swipe(); const l = levels(s.input.flight)[0]; s.t += l.t + 0.03 + windowsAt(s.input.flight, l).hot * 0.9; s.touch('down', 195, 400); return s.jump.landing || s.jump.bail; };
  assert.deepEqual([1, 0.7, 0.35].map(off), ['stomped', 'clean', 'sketchy']);
});

test('time can be slowed for a lesson without the flight jumping', () => {
  const g = table(); g.input.arm(READY); g.swipe(); const start = g.t; g.t = start + 0.4; assert.ok(Math.abs(g.input.aloft - 0.4) < 1e-9);
  g.input.slow(0.1); assert.ok(Math.abs(g.input.aloft - 0.4) < 1e-9); g.t += 1; assert.ok(Math.abs(g.input.aloft - 0.5) < 1e-9); g.input.slow(1); g.t += 0.1; assert.ok(Math.abs(g.input.aloft - 0.6) < 1e-9);
});

test('a swipe while the last trick is on show goes straight into the next one', () => {
  const g = table({ skip: () => g.input.arm(READY) }); g.input.arm(READY); g.input.rest(); g.swipe(); assert.equal(g.log.filter((x) => x === 'skip').length, 1); assert.equal(g.input.state, 'air'); assert.equal(g.input.flight.flip > 0, true);
  const h = table({ skip: () => h.input.arm(READY) }); h.input.arm(READY); h.input.rest(); h.touch('down', 195, 400); h.touch('up', 196, 401); assert.equal(h.log.includes('skip'), false, 'a tap is left to the page'); assert.equal(h.input.state, 'shown');
});

test('a mouse that sweeps over the board without its button is noticed, and nothing else is', () => {
  const over = (buttons, ...s) => { const g = table(); g.input.arm(READY); for (const p of stroke(...s)) { g.t = 100 + p.t; g.touch('move', p.px, p.py, 1, { pointerType: 'mouse', buttons }); } return g.log.filter((x) => x === 'sweep').length; };
  assert.equal(over(0, 0.6, 0, -0.6, 0), 1, 'across the middle'); assert.equal(over(0, -0.6, 1, 0.6, 1), 1, 'across the end'); assert.equal(over(0, 0, -0.9, 0, 0.9), 1, 'lengthwise');
  assert.equal(over(0, 0.6, 0, -0.6, 0, 1500), 0, 'strolling over it'); assert.equal(over(0, 0.6, 0, 2, 0), 0, 'beside it'); assert.equal(over(1, 0.6, 0, -0.6, 0), 0, 'a button that was pressed somewhere else');
  const g = table(); g.input.arm(READY); g.swipe(); for (const p of stroke(0.6, 0, -0.6, 0)) { g.t += 0.01; g.touch('move', p.px, p.py, 1, { pointerType: 'mouse', buttons: 0 }); } assert.equal(g.log.includes('sweep'), false, 'nor in the air');
});

test('a click on the board is told from a swipe that was too weak', () => {
  const how = []; const g = table({ weak: (f, moved) => how.push([f, moved]) }); g.input.arm(READY); g.touch('down', 195, 400); g.touch('up', 196, 402); g.t += 1; g.swipe(stroke(0.1, 0, -0.05, 0, 700)); assert.deepEqual(how, [[null, false], [null, true]]);
});

test('a swipe the lesson does not want is handed back', () => {
  const g = table({ allow: (f) => f.flip > 0 }); g.input.arm(READY); g.swipe(stroke(0.35, 1, -0.35, 1)); assert.equal(g.input.state, 'ready'); assert.equal(g.log.at(-1), 'weak'); g.swipe(); assert.equal(g.input.state, 'air');
});

test('riding switch, a swipe still sends the board the way it was pushed', () => {
  // On the screen the board turns the same way; to the rider it is the other trick.
  const f = (switched) => { const g = table(); g.input.arm({ ...READY, switched }); g.swipe(); return classify(pathOf(g.input.flight, levels(g.input.flight)[0].t), { stance: 'regular', switched }).id; };
  assert.equal(f(false), 'back1'); assert.equal(f(true), 'front1');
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
