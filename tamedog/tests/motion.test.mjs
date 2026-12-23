import test from 'node:test';
import assert from 'node:assert/strict';
import { simulateThrow, simulateHand, idealPath, withRates, mulberry } from '../src/core/sim.js';
import { FlightDetector } from '../src/core/flight.js';
import { MotionSource, SensorFrame } from '../src/core/sensors.js';
import { Host } from '../src/platform/host.js';
import { ALL_IDS, classify, parseId, trickName, gradeLanding, inBook } from '../src/core/tricks.js';
import { RAD, DEG, qMul, qFromAxisAngle, heading, attitudeFromUp, upInBody, yawQuat, qRotate } from '../src/core/quat.js';
import { detect, truthOf, randomThrow } from '../tools/montecarlo.mjs';

const rate = (deg, air, push = 0.11, grip = 0.05) => (deg * RAD) / (air + push / 2 + grip * 0.93);
const toss = (axis, deg, o = {}) => simulateThrow({ w0: axis.map((v) => v * rate(deg, o.air ?? 0.45)), air: 0.45, seed: 3, ...o });
const nameOf = (sim, opts) => {
  const r = detect(sim.samples);
  assert.equal(r.catches.length, 1, 'exactly one throw');
  return classify(r.catches[0].path, opts);
};

test('attitude from gravity keeps the asked heading', () => {
  for (const u of [[0, 0, 1], [0.3, -0.2, 0.9], [-0.5, 0.6, 0.4]]) {
    const q = attitudeFromUp(u, 0.7);
    assert.ok(Math.abs(heading(q) - 0.7) < 1e-6);
    const l = Math.hypot(...u);
    upInBody(q).forEach((v, i) => assert.ok(Math.abs(v - u[i] / l) < 1e-6));
  }
});

test('turning left moves the nose counter-clockwise', () => {
  const n = qRotate(yawQuat(Math.PI / 2), [0, 1, 0]);
  assert.ok(n[0] < -0.99);
  assert.ok(Math.abs(heading(yawQuat(1)) - 1) < 1e-9);
});

test('every trick in the book is recognised from its own preview, in all four stances', () => {
  for (const id of ALL_IDS) {
    for (const stance of ['regular', 'goofy']) {
      for (const switched of [false, true]) {
        const opts = { stance, switched };
        const got = classify(withRates(idealPath(parseId(id), opts), 0.6), opts);
        assert.equal(got.id, id, `${id} ${stance} ${switched ? 'switch' : ''} read as ${got.id}`);
        assert.equal(gradeLanding(got).landing, 'stomped');
      }
    }
  }
});

test('basic throws, regular rider', () => {
  const want = [
    [[0, 0, 1], 180, 'spin-fs-180'], [[0, 0, -1], 180, 'spin-bs-180'], [[0, 0, 1], 360, 'spin-fs-360'],
    [[0, 0, -1], 540, 'spin-bs-540'], [[0, 0, 1], 720, 'spin-fs-720'], [[0, 0, -1], 900, 'spin-bs-900'],
    [[0, -1, 0], 360, 'back1'], [[0, 1, 0], 360, 'front1'], [[1, 0, 0], 360, 'wild1'], [[-1, 0, 0], 360, 'tame1'],
    [[0, -1, 0], 720, 'back2'], [[0, 0, 1], 0, 'air'],
  ];
  for (const [axis, deg, id] of want) assert.equal(nameOf(toss(axis, deg)).id, id);
});

test('stance and switch mirror the names', () => {
  const left360 = toss([0, 0, 1], 360);
  assert.equal(nameOf(left360, { stance: 'goofy' }).dir, 'bs');
  assert.equal(nameOf(left360, { switched: true }).dir, 'bs');
  assert.equal(nameOf(left360, { stance: 'goofy', switched: true }).dir, 'fs');
  const roll = toss([0, -1, 0], 360);
  assert.equal(nameOf(roll, { stance: 'goofy' }).over, 'front');
  assert.equal(nameOf(roll, { switched: true }).over, 'back', 'the toe edge stays the toe edge in switch');
  const pitch = toss([1, 0, 0], 360);
  assert.equal(nameOf(pitch, { switched: true }).over, 'tame');
});

test('half turns leave you riding switch, full turns do not', () => {
  assert.equal(nameOf(toss([0, 0, 1], 180)).endsSwitched, true);
  assert.equal(nameOf(toss([0, 0, 1], 360)).endsSwitched, false);
  assert.equal(nameOf(toss([0, 0, 1], 180), { switched: true }).endsSwitched, false);
});

test('winding up before the throw does not change the trick', () => {
  for (const windup of [0.3, 0.6, 0.8]) assert.equal(nameOf(toss([0, 0, 1], 360 + windup * DEG, { windup })).id, 'spin-fs-360');
});

test('sideways and face-down catches are bails', () => {
  assert.equal(gradeLanding(nameOf(toss([0, 0, 1], 270))).bail, 'edge');
  assert.equal(gradeLanding(nameOf(toss([0, 1, 0], 180))).bail, 'scorpion');
  assert.equal(gradeLanding(nameOf(toss([0, 0, 1], 330))).landing, 'clean');
});

test('a bounce after the catch is a drop', () => {
  const r = detect(toss([0, 0, 1], 360, { drop: true }).samples);
  assert.equal(r.drops, 1);
});

test('waving the phone around is never a throw', () => {
  const rnd = mulberry(9);
  let fooled = 0;
  for (let i = 0; i < 300; i++) {
    const s = simulateHand({ seed: i, axis: [rnd() - 0.5, rnd() - 0.5, rnd() - 0.5], turn: 1 + rnd() * 6, time: 0.25 + rnd() * 0.6, shake: rnd() * 20 });
    fooled += detect(s.samples).catches.length;
  }
  assert.ok(fooled <= 1, `${fooled} of 300`);
});

for (const [kind, floor] of [['spin', 0.985], ['roll', 0.97], ['pitch', 0.985], ['tumble', 0.93]]) {
  test(`random ${kind} throws match the true motion`, () => {
    const rnd = mulberry(77);
    let ok = 0;
    let n = 0;
    for (let i = 0; i < 160; i++) {
      const sim = randomThrow(rnd, kind);
      const truth = truthOf(sim);
      if (gradeLanding(truth).bail) continue;
      n++;
      const r = detect(sim.samples);
      if (r.catches.length === 1 && classify(r.catches[0].path).id === truth.id) ok++;
    }
    assert.ok(ok / n >= floor, `${ok}/${n}`);
  });
}

test('back-to-back throws are all counted', () => {
  let t0 = 0;
  const all = [];
  for (let k = 0; k < 5; k++) {
    const s = toss([0, 0, 1], 360, { hold: 0.35, after: 0.45, seed: k + 1 });
    s.samples.forEach((x) => all.push({ ...x, t: x.t + t0 }));
    t0 = all[all.length - 1].t + 0.016;
  }
  assert.equal(detect(all).catches.length, 5);
});

test('turning the phone around in the hand is noticed', () => {
  let regrips = 0;
  const d = new FlightDetector({ regrip: () => regrips++ });
  simulateHand({ axis: [0, 0, 1], turn: Math.PI, time: 0.9, shake: 0 }).samples.forEach((s) => d.push(s));
  assert.equal(regrips, 1);
});

// ------------------------------------------------- browser conventions --

const toEvent = (s, { ios = false, order = 'xyz', rad = false } = {}) => {
  const k = ios ? -1 : 1;
  const r = s.w.map((v) => (rad ? v : v * DEG));
  const [alpha, beta, gamma] = order === 'xyz' ? r : [r[2], r[0], r[1]];
  return { timeStamp: s.t * 1000 + 5, accelerationIncludingGravity: { x: s.a[0] * k, y: s.a[1] * k, z: s.a[2] * k }, rotationRate: { alpha, beta, gamma }, interval: 16 };
};

test('iOS and Android events give the same samples', () => {
  const s = toss([0, 0, 1], 360).samples;
  for (const ios of [true, false]) {
    const f = new SensorFrame({ ios });
    assert.equal(nameOf({ samples: s.map((x) => f.sample(toEvent(x, { ios }))) }).id, 'spin-fs-360');
    assert.equal(f.layoutName, 'xyz deg');
  }
});

test('a phone with the old axis order, or radians, is found out while it is handled', () => {
  const handled = [];
  let t0 = 0;
  for (const axis of [[1, 0, 0], [0, 1, 0], [1, 0.4, 0]]) {
    for (const turn of [0.9, -0.9]) {
      const s = simulateHand({ axis, turn, time: 0.8, shake: 0 }).samples;
      s.forEach((x) => handled.push({ ...x, t: x.t + t0 }));
      t0 += s[s.length - 1].t + 0.016;
    }
  }
  for (const [o, name] of [[{}, 'xyz deg'], [{ order: 'zxy' }, 'zxy deg'], [{ rad: true }, 'xyz rad']]) {
    const f = new SensorFrame({ ios: false });
    handled.forEach((x) => f.sample(toEvent(x, o)));
    assert.equal(f.layoutName, name);
  }
});

test('missing sensor values are ignored', () => {
  const f = new SensorFrame({ ios: false });
  assert.equal(f.sample({ timeStamp: 1, accelerationIncludingGravity: { x: null, y: null, z: null }, rotationRate: null }), null);
});

test('book ids are unique, parse, and have names', () => {
  assert.equal(new Set(ALL_IDS).size, ALL_IDS.length);
  const names = ALL_IDS.map((id) => trickName(id));
  assert.equal(new Set(names).size, names.length, names.filter((n, i) => names.indexOf(n) !== i).join());
  assert.ok(ALL_IDS.every((id) => parseId(id) && inBook(id)));
});

// A phone that, like an iPhone, only shows its question straight from a tap.
function strictPhone({ claude, says = 'granted' } = {}) {
  let tapping = false; const heard = new Set();
  const win = {
    navigator: { userAgent: 'iPhone' }, setTimeout: globalThis.setTimeout, claude, asked: 0,
    addEventListener: (n, f) => heard.add(f), removeEventListener: (n, f) => heard.delete(f),
    DeviceMotionEvent: { requestPermission: async () => { win.asked++; if (!tapping) throw Object.assign(new Error('needs a tap'), { name: 'NotAllowedError' }); if (says === 'granted') setTimeout(() => { for (let i = 0; i < 5; i++) heard.forEach((f) => f({ timeStamp: 1000 + i * 16, accelerationIncludingGravity: { x: 0, y: 0, z: -9.8 }, rotationRate: { alpha: 0, beta: 0, gamma: 0 } })); }, 5); return says; } },
  };
  const host = new Host(win); const motion = new MotionSource({ win }); motion.host = host;
  return { win, host, motion, heard, tap: () => { tapping = true; const p = motion.start(); tapping = false; return p; } };
}
const claudeWith = (o) => ({ use: async (name) => (name === 'permissions' ? o : null) });

test('on an iPhone the question comes straight from the tap', async () => {
  const p = strictPhone(); assert.equal(await p.tap(), true); assert.equal(p.motion.status, 'live');
  const no = strictPhone({ says: 'denied' }); assert.equal(await no.tap(), false); assert.equal(no.motion.status, 'denied');
});

test('inside a Claude page: allowed before, the browser is asked inside the tap', async () => {
  const p = strictPhone({ claude: claudeWith({ state: async () => 'granted', request: async () => assert.fail('no need to ask again') }) }); await p.host.ready;
  assert.equal(await p.tap(), true); assert.equal(p.win.asked, 1);
});

test('inside a Claude page: the first yes uses up the tap, so one more is needed and only one', async () => {
  let state = 'prompt'; const p = strictPhone({ claude: claudeWith({ state: async () => state, request: async () => { await new Promise((r) => setTimeout(r, 5)); state = 'granted'; } }) }); await p.host.ready;
  assert.equal(await p.motion.start({ quiet: true }), false); assert.equal(p.heard.size, 0, 'a quiet start must not bring up the host question');
  assert.equal(await p.tap(), false); assert.equal(p.motion.status, 'tap'); assert.equal(await p.tap(), true); assert.equal(p.motion.status, 'live');
  // A host that will not make up its mind cannot keep the player tapping.
  const stuck = strictPhone({ says: 'denied', claude: claudeWith({ state: async () => 'prompt', request: async () => { await new Promise((r) => setTimeout(r, 5)); } }) }); await stuck.tap(); assert.equal(stuck.motion.status, 'tap'); await stuck.tap(); assert.equal(stuck.motion.status, 'denied');
});

test('inside a Claude page: refused or impossible is said at once', async () => {
  const app = strictPhone({ claude: claudeWith({ state: async () => 'unavailable' }) }); await app.host.ready; assert.equal(app.motion.reachable, false); assert.equal(await app.tap(), false); assert.deepEqual([app.motion.status, app.heard.size, app.win.asked], ['none', 0, 0]);
  const no = strictPhone({ claude: claudeWith({ state: async () => 'denied', request: async () => {} }) }); await no.host.ready; assert.equal(await no.tap(), false); assert.equal(no.motion.status, 'denied');
});

test('a host that never answers holds nothing up', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] }); const p = strictPhone({ claude: { use: () => new Promise(() => {}) } }); assert.equal(p.host.embedded, true); assert.equal(p.host.save, null);
  const answer = p.tap(); for (let i = 0; i < 12; i++) { t.mock.timers.tick(500); await new Promise((r) => setImmediate(r)); } await answer; assert.equal(p.motion.status, 'tap');
  const next = p.tap(); for (let i = 0; i < 6; i++) { t.mock.timers.tick(100); await new Promise((r) => setImmediate(r)); } assert.equal(await next, true);
});
