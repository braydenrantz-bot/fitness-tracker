// A thrown phone, simulated: rigid body in free fall, plus the hand that
// launches and catches it and the sensors that watch. Used by the tests, by
// flick mode, and by the trick previews.

import { G } from './flight.js';
import {
  RAD, add, cross, dot, len, scale, sub, qFromAxisAngle, qIntegrate, qMul, qNormalize, qRotateInv, upInBody, yawQuat, qRotate,
} from './quat.js';

// Moments of inertia of a 150 x 72 x 8 mm slab, up to a common factor.
export const PHONE_INERTIA = [
  (150 ** 2 + 8 ** 2) / 12, // about x: end over end, the unstable middle one
  (72 ** 2 + 8 ** 2) / 12, // about y: rolling over an edge
  (150 ** 2 + 72 ** 2) / 12, // about z: flat spin
];

export function mulberry(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const smooth = (x) => { const c = Math.min(1, Math.max(0, x)); return c * c * (3 - 2 * c); };

/** Torque-free rotation. Returns body rates after dt (RK2 on Euler's equations). */
export function freeSpin(w, I, dt) {
  const f = (v) => [
    ((I[1] - I[2]) * v[1] * v[2]) / I[0],
    ((I[2] - I[0]) * v[2] * v[0]) / I[1],
    ((I[0] - I[1]) * v[0] * v[1]) / I[2],
  ];
  const k1 = f(w);
  const mid = add(w, scale(k1, dt / 2));
  return add(w, scale(f(mid), dt));
}

/**
 * Simulate one throw and what the sensors report.
 * Returns { samples, truth, release, caught }.
 */
export function simulateThrow(o) {
  const {
    w0, // body rates at release, rad/s
    air = 0.5,
    seed = 1,
    tilt = [0.12, 0.02], // resting tilt about x and y, rad
    inertia = PHONE_INERTIA,
    lever = [0.008, 0.045, 0], // sensor position from the centre, m
    push = 0.11, // s the hand takes to spin it up
    grip = 0.05, // s the hand takes to stop it
    impact = 55, // m/s²
    noise = 1,
    rate = 60,
    jitter = 0.0025,
    hold = 0.7,
    after = 0.7,
    windup = 0, // rad of turning back before the throw
    gyroLimit = 2000 * RAD,
    accLimit = 78,
    heading0 = 0,
    drop = false,
  } = o;
  const rnd = mulberry(seed);
  const gauss = () => Math.sqrt(-2 * Math.log(rnd() + 1e-12)) * Math.cos(2 * Math.PI * rnd());
  const h = 0.0005;
  let q = qNormalize(qMul(yawQuat(heading0), qMul(qFromAxisAngle([1, 0, 0], tilt[0]), qFromAxisAngle([0, 1, 0], tilt[1]))));
  let w = [0, 0, 0];
  const samples = [];
  const truth = [];
  let t = 0;
  let next = 0;
  const tWind = windup ? 0.28 : 0;
  const tPush = hold + tWind;
  const tRel = tPush + push;
  const tCatch = tRel + air;
  const tEnd = tCatch + after;
  const tremPh = [rnd() * 6, rnd() * 6, rnd() * 6];
  let wCatch = null;
  let prevW = w;
  const n0 = len(w0) || 1;
  const windAxis = scale(w0, 1 / n0);
  const bounceAt = tCatch + 0.05;

  while (t < tEnd) {
    let acc = [0, 0, 0]; // world, without gravity
    const trem = [0, 1, 2].map((i) => 0.03 * Math.sin(2 * Math.PI * (3 + i) * t + tremPh[i]) + 0.012 * Math.sin(2 * Math.PI * 9.3 * t + tremPh[i] * 2));
    if (t < hold) w = trem;
    else if (t < tPush) {
      const s = (t - hold) / tWind;
      w = add(trem, scale(windAxis, (-windup / tWind) * (1 - Math.cos(2 * Math.PI * s))));
    } else if (t < tRel) {
      const s = (t - tPush) / push;
      w = scale(w0, smooth(s));
      acc = [0, 0, (air / 2) * G * (1 / push) * 1.5 * Math.sin(Math.PI * Math.min(1, s * 1.02)) ** 0.7];
    } else if (t < tCatch) {
      w = freeSpin(w, inertia, h);
      acc = [0, 0, -G];
    } else if (drop && t > bounceAt && t < bounceAt + 0.22) {
      acc = [0, 0, -G];
      if (!wCatch) wCatch = w;
    } else {
      if (!wCatch) wCatch = w;
      const s = t - tCatch;
      w = add(scale(wCatch, Math.exp(-s / grip)), trem);
      const bump = s < 0.07 ? Math.sin((Math.PI * s) / 0.07) : 0;
      acc = [impact * 0.25 * bump, impact * 0.15 * bump, impact * bump];
    }
    const alpha = scale(sub(w, prevW), 1 / h);
    prevW = w;
    q = qIntegrate(q, w, h);
    t += h;
    truth.push({ t, q, w });

    if (t >= next) {
      const felt = qRotateInv(q, add(acc, [0, 0, G]));
      const swing = add(cross(alpha, lever), cross(w, cross(w, lever)));
      const lim = (v, m) => Math.max(-m, Math.min(m, v));
      const a = add(felt, swing).map((v) => lim(v + gauss() * 0.12 * noise, accLimit));
      const g = w.map((v) => lim(v + gauss() * 0.012 * noise, gyroLimit));
      samples.push({ t: t + (rnd() - 0.5) * 2 * jitter * noise, a, w: g });
      next += 1 / rate;
    }
  }
  for (let i = 1; i < samples.length; i++) if (samples[i].t <= samples[i - 1].t) samples[i].t = samples[i - 1].t + 1e-4;
  return { samples, truth, release: tRel, caught: tCatch, start: hold };
}

/** Phone in a hand being turned or shaken, never let go. */
export function simulateHand({ seed = 1, axis = [0, 0, 1], turn = Math.PI * 2, time = 0.5, shake = 3, rate = 60 }) {
  const rnd = mulberry(seed);
  const h = 0.001;
  let q = qFromAxisAngle([1, 0, 0], 0.15);
  const samples = [];
  let next = 0;
  const lever = [0.008, 0.045, 0];
  let prev = [0, 0, 0];
  const pivot = [0, -0.12, 0.02]; // wrist to phone centre
  for (let t = 0; t < 1.6 + time; t += h) {
    const s = (t - 0.6) / time;
    const r = s > 0 && s < 1 ? (turn / time) * (1 - Math.cos(2 * Math.PI * s)) : 0;
    const w = add(scale(axis, r / (len(axis) || 1)), [0.03 * Math.sin(20 * t), 0.03 * Math.cos(17 * t), 0.02 * Math.sin(13 * t)]);
    const al = scale(sub(w, prev), 1 / h);
    prev = w;
    q = qIntegrate(q, w, h);
    if (t >= next) {
      const arm = sub(lever, pivot);
      const swing = add(cross(al, arm), cross(w, cross(w, arm)));
      const jig = s > 0 && s < 1 ? [shake * Math.sin(31 * t), shake * Math.cos(27 * t), shake * Math.sin(23 * t)] : [0, 0, 0];
      const a = add(add(qRotateInv(q, add(jig, [0, 0, G])), swing), [0, 0, 0]).map((v) => Math.max(-78, Math.min(78, v + (rnd() - 0.5) * 0.3)));
      samples.push({ t, a, w });
      next += 1 / rate;
    }
  }
  return { samples };
}

/**
 * An idealised rotation for a trick, for previews and the dog's throws:
 * the board turns about the vertical while rolling or pitching over.
 * Returns [{ t: 0..1, q }].
 */
export function idealPath({ flips, spin, dir, over, cork }, { stance = 'regular', switched = false, steps = 96 } = {}) {
  const side = stance === 'goofy' ? -1 : 1;
  const lead = switched ? -1 : 1;
  const s = spin * RAD * (dir === 'bs' ? -1 : 1) * side * lead;
  const path = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const e = t; // constant rate, as in the air
    let q = yawQuat(s * e);
    if (flips) {
      const a = 2 * Math.PI * flips * e;
      const f = {
        back: [[0, 1, 0], -a * side],
        front: [[0, 1, 0], a * side],
        wild: [[1, 0, 0], a * lead],
        tame: [[1, 0, 0], -a * lead],
      }[over];
      q = qMul(q, qFromAxisAngle(f[0], f[1]));
    } else if (cork) {
      // Lean away and back once per turn while spinning.
      const lean = 58 * RAD * Math.sin(Math.PI * e) ** 1;
      const dirn = [Math.cos(s * e * 0.5), Math.sin(s * e * 0.5), 0];
      q = qMul(qFromAxisAngle(dirn, lean), q);
    }
    path.push({ t, q: qNormalize(q) });
  }
  return path;
}

/** Add body rates to a bare attitude path so it can be classified. */
export function withRates(path, duration = 1) {
  const out = path.map((p) => ({ t: p.t * duration, q: p.q, w: [0, 0, 0] }));
  for (let i = 0; i < out.length; i++) {
    const a = out[Math.max(0, i - 1)];
    const b = out[Math.min(out.length - 1, i + 1)];
    const dt = b.t - a.t || 1;
    const c = [a.q[0], -a.q[1], -a.q[2], -a.q[3]];
    let d = qMul(c, b.q);
    if (d[0] < 0) d = d.map((v) => -v);
    const m = Math.hypot(d[1], d[2], d[3]);
    const ang = 2 * Math.atan2(m, d[0]);
    out[i].w = m < 1e-9 ? [0, 0, 0] : [d[1], d[2], d[3]].map((v) => (v / m) * (ang / dt));
  }
  return out;
}
