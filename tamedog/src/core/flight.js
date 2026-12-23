// Finds throws in a stream of motion samples.
//
// Input: { t (s), a: [m/s²] what an accelerometer feels, +z at rest screen-up;
//          w: [rad/s] body rates }
//
// A phone in the air feels no gravity. What its accelerometer still reads is
// the swing around the centre of mass, because the sensor sits a few
// centimetres off it: a = (α× + ω×ω×) r, with one unknown vector r. So a throw
// is real if a single small r explains every sample of it. A phone that is
// only being waved around in a hand still feels gravity turning past it, and
// no r can explain that.

import {
  RAD, DEG, clamp, cross, dot, len, scale, sub, add, unit,
  attitudeFromUp, heading, qIntegrate, qMul, qNormalize, qRotate, upInBody, wrapPi, yawQuat, qFromAxisAngle,
} from './quat.js';

export const G = 9.81;

const CFG = {
  keep: 3.0, // seconds of history
  minAir: 0.15, // shortest real throw
  maxAir: 1.7, // longer than this is not a hand toss
  fastSpin: 6, // rad/s that can only be a throw starting
  calm: 1.3, // rad/s: the phone is resting in the hand
  startLook: 0.5, // how far back the resting pose may be
  settle: 0.13, // seconds after the catch that still count
  maxResidual: 4, // m/s², misfit allowed for real air
  maxLever: 0.16, // m, how far the sensor can be from the centre
};

export class FlightDetector {
  /**
   * on: { launch(info), catch(result), drop(), noair(info), regrip() }
   */
  constructor(on = {}, cfg = {}) {
    this.on = on;
    this.cfg = { ...CFG, ...cfg };
    this.reset();
  }

  reset() {
    this.buf = [];
    this.q = null;
    this.state = 'held';
    this.ref = 0; // heading the player holds the board at
    this.last = null;
    this.calmFor = 0;
    this.lastCatch = -10;
    this.ballisticRun = 0;
    this.lastResult = null;
    this.enabled = true;
  }

  /** Live attitude with the player's heading taken out. */
  get attitude() {
    return this.q ? qMul(yawQuat(-this.ref), this.q) : [1, 0, 0, 0];
  }

  get flat() {
    return this.q ? upInBody(this.q)[2] : 0;
  }

  push(s) {
    if (!isFinite(s.t) || !s.a.every(Number.isFinite) || !s.w.every(Number.isFinite)) return;
    const prev = this.last;
    if (prev && s.t <= prev.t) return;
    if (prev && s.t - prev.t > 0.25) { // tab was asleep: start over
      const { ref } = this;
      this.buf = [];
      this.q = null;
      this.state = 'held';
      this.ref = ref;
    }
    const am = len(s.a);
    const wm = len(s.w);

    if (!this.q) {
      this.q = attitudeFromUp(am > 1 ? s.a : [0, 0, 1], 0);
      this.ref = 0;
    } else {
      const dt = s.t - prev.t;
      const mid = scale(add(prev.w, s.w), 0.5);
      this.q = qIntegrate(this.q, mid, dt);
      if (this.state === 'held') this.#level(s.a, am, wm, dt);
    }

    const rec = { t: s.t, a: s.a, w: s.w, am, wm, q: this.q };
    this.buf.push(rec);
    while (this.buf.length > 2 && this.buf[0].t < s.t - this.cfg.keep) this.buf.shift();
    const dt = prev ? Math.min(0.05, s.t - prev.t) : 0;
    this.last = s;

    if (this.state === 'held') this.#held(rec, dt);
    else if (this.state === 'air') this.#air(rec);
    else this.#caught(rec, dt);
  }

  // Pull the tilt toward gravity while the phone is being held still enough.
  #level(a, am, wm, dt) {
    if (Math.abs(am - G) > 1.6 || wm > 3) return;
    const want = unit(a);
    const have = upInBody(this.q);
    const ax = cross(want, have);
    const s = len(ax);
    if (s < 1e-6 && dot(want, have) > 0) return;
    const ang = Math.atan2(s, dot(want, have));
    const k = clamp(dt * 5, 0, 1);
    // Rotating the body by +angle about `ax` moves its up reading onto `want`.
    const fix = s < 1e-6 ? qFromAxisAngle([1, 0, 0], Math.PI * k) : qFromAxisAngle(ax, ang * k);
    this.q = qNormalize(qMul(this.q, fix));
  }

  #held(r, dt) {
    this.calmFor = r.wm < this.cfg.calm && Math.abs(r.am - G) < 2.5 ? this.calmFor + dt : 0;

    // The player's own heading: follows slow turns, ignores wind-ups.
    if (r.wm < 5) {
      const d = wrapPi(heading(this.q) - this.ref);
      const near = Math.abs(d) < 1.2 ? 0.9 : 2.2;
      this.ref = wrapPi(this.ref + d * clamp(dt / near, 0, 1));
      // Spinning the phone around in the hand to face the other way.
      if (Math.abs(d) > 2.1 && r.wm < 2.5 && r.t - this.lastCatch > 0.35 && Math.abs(upInBody(this.q)[2]) > 0.5) {
        this.ref = heading(this.q);
        this.on.regrip?.();
      }
    }

    const loose = r.am < 0.42 * G || (r.wm > this.cfg.fastSpin && r.am < 4.5 + 0.09 * r.wm * r.wm);
    this.ballisticRun = loose ? this.ballisticRun + 1 : 0;
    if (this.ballisticRun < 2 || !this.enabled) return;

    const i = this.buf.length - this.ballisticRun;
    this.from = this.buf[i].t;
    this.state = 'air';
    this.fast = 0;
    this.slow = 0;
    this.on.launch?.({ t: this.from, rate: r.wm });
  }

  #air(r) {
    const n = this.buf.length;
    const p = this.buf[n - 2];
    const pp = this.buf[n - 3];
    const aloft = r.t - this.from;
    this.fast = Math.max(this.fast * 0.995, Math.min(r.wm, p.wm));

    if (aloft > this.cfg.maxAir) return this.#giveUp('long');
    if (aloft < 0.1) return undefined;

    // In flight the reading changes smoothly. A hand arriving does not.
    const predicted = pp ? add(p.a, scale(sub(p.a, pp.a), 0.5)) : p.a;
    const jolt = len(sub(r.a, predicted));
    const joltLimit = 9 + 0.03 * this.fast * this.fast;
    const stopping = this.fast > 5 && r.wm < 0.55 * this.fast;
    const weight = this.fast <= 5 && r.am > 0.62 * G;
    this.slow = stopping || weight ? this.slow + 1 : 0;

    if (jolt > joltLimit || this.slow >= 2) {
      this.state = 'caught';
      this.caughtAt = jolt > joltLimit ? r.t : this.buf[n - 2].t;
      this.reported = false;
      this.bounce = 0;
    }
    return undefined;
  }

  #caught(r, dt) {
    const since = r.t - this.caughtAt;
    if (!this.reported && (since >= this.cfg.settle || (since > 0.03 && r.wm < 2.2))) {
      this.reported = true;
      const res = this.#analyse(r);
      if (!res) return this.#giveUp('hand');
      this.lastResult = res;
      this.lastCatch = r.t;
      this.lastLoad = 0;
      this.on.catch?.(res);
    }
    if (!this.reported) return undefined;

    // Weightless again right after the catch: it bounced off something.
    this.bounce = r.am < 0.3 * G + 0.05 * r.wm * r.wm && r.am < 0.8 * G ? this.bounce + dt : 0;
    if (this.bounce > 0.085 && since < 0.6 && !this.lastResult.dropped) {
      this.lastResult.dropped = true;
      this.on.drop?.(this.lastResult);
    }
    if (since > 0.32 && r.wm < 6) this.#hold();
    else if (since > 0.9) this.#hold();
    return undefined;
  }

  #hold() {
    this.state = 'held';
    this.ballisticRun = 0;
    this.calmFor = 0;
    if (this.lastResult) {
      // Next throw is measured from however the player holds it now.
      const h = heading(this.q);
      this.ref = wrapPi(this.ref + Math.round(wrapPi(h - this.ref) / Math.PI) * Math.PI);
    }
  }

  #giveUp(why) {
    const wasAir = this.state;
    this.state = 'held';
    this.ballisticRun = 0;
    this.on.noair?.({ why, state: wasAir });
    return undefined;
  }

  #analyse(end) {
    const { buf, cfg } = this;
    const i0 = buf.findIndex((b) => b.t >= this.from);
    let i1 = buf.findIndex((b) => b.t >= this.caughtAt);
    if (i1 < 0) i1 = buf.length - 1;
    const fit = realAir(buf, i0, i1, cfg.maxResidual);
    const air = fit ? fit.t1 - fit.t0 : 0;
    if (!fit || air < cfg.minAir) return null;

    // Resting pose before the throw: the last calm moment, or the calmest one.
    const t0 = this.from;
    let is = i0;
    let calmest = Infinity;
    for (let i = i0 - 1; i >= 0 && buf[i].t > t0 - cfg.startLook; i--) {
      if (buf[i].wm < calmest - 0.15) { calmest = buf[i].wm; is = i; }
      if (buf[i].wm < cfg.calm) { is = i; break; }
    }
    const start = buf[is];
    if (upInBody(start.q)[2] < 0.35) return null; // was not screen-up

    const undo = yawQuat(-this.ref);
    // Keep the lift continuous: start in the hemisphere nearest identity.
    const first = qMul(undo, start.q);
    const sign = first[0] < 0 ? -1 : 1;
    const ie = buf.indexOf(end);
    const path = [];
    for (let i = is; i <= ie; i++) {
      const q = qMul(undo, buf[i].q);
      path.push({ t: buf[i].t - start.t, q: sign < 0 ? q.map((v) => -v) : q, w: buf[i].w });
    }
    return {
      path,
      air,
      release: Math.max(0, fit.t0 - start.t),
      caught: fit.t1 - start.t,
      peakRate: Math.max(...buf.slice(i0, i1 + 1).map((b) => b.wm)) * DEG,
      residual: fit.rms,
    };
  }
}

// Longest stretch of [i0, i1] that behaves like free flight.
function realAir(buf, i0, i1, limit = CFG.maxResidual) {
  // Browsers may hand over the accelerometer one tick behind the gyro or ahead.
  return [0, -1, 1].map((lag) => airWithLag(buf, i0, i1, limit, lag))
    .reduce((x, y) => (!x || (y && y.t1 - y.t0 > x.t1 - x.t0 + 0.02) ? y : x), null);
}

function airWithLag(buf, i0, i1, limit, lag) {
  let best = null;
  // The ends may still be in the hand; allow trimming a few samples off each.
  for (let a = i0; a <= Math.min(i0 + 4, i1); a++) {
    for (let b = i1; b >= Math.max(i1 - 4, a + 4); b--) {
      const f = fitLever(buf, a, b - 1, lag);
      if (!f || f.rms > limit || len(f.r) > CFG.maxLever) continue;
      const span = buf[b].t - buf[a].t;
      if (!best || span > best.t1 - best.t0 + 1e-6 || (Math.abs(span - best.t1 + best.t0) < 1e-6 && f.rms < best.rms)) {
        best = { t0: buf[a].t, t1: buf[b].t, rms: f.rms, r: f.r };
      }
    }
  }
  return best;
}

// Least squares for r in a = (α× + ω×ω×) r.
function fitLever(buf, a, b, lag = 0) {
  const n = b - a + 1;
  if (n < 5) return null;
  const A = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  const y = [0, 0, 0];
  const rows = [];
  for (let i = a; i <= b; i++) {
    const p = buf[Math.max(i - 1, a)];
    const q = buf[Math.min(i + 1, b)];
    const dt = q.t - p.t || 1;
    const al = scale(sub(q.w, p.w), 1 / dt);
    const [x, yy, z] = buf[i].w;
    const M = [
      [-(yy * yy + z * z), x * yy - al[2], x * z + al[1]],
      [x * yy + al[2], -(x * x + z * z), yy * z - al[0]],
      [x * z - al[1], yy * z + al[0], -(x * x + yy * yy)],
    ];
    const acc = (buf[i + lag] || buf[i]).a;
    rows.push([M, acc]);
    for (let j = 0; j < 3; j++) {
      for (let k = 0; k < 3; k++) A[j][k] += M[0][j] * M[0][k] + M[1][j] * M[1][k] + M[2][j] * M[2][k];
      y[j] += M[0][j] * acc[0] + M[1][j] * acc[1] + M[2][j] * acc[2];
    }
  }
  // Ridge: when the spin barely involves an axis, keep that part of r at zero.
  const ridge = 40 * n;
  for (let j = 0; j < 3; j++) A[j][j] += ridge;
  const r = solve3(A, y);
  let e = 0;
  for (const [M, acc] of rows) {
    for (let j = 0; j < 3; j++) {
      const d = M[j][0] * r[0] + M[j][1] * r[1] + M[j][2] * r[2] - acc[j];
      e += d * d;
    }
  }
  return { r, rms: Math.sqrt(e / n) };
}

function solve3(A, y) {
  const c0 = cross([A[1][0], A[1][1], A[1][2]], [A[2][0], A[2][1], A[2][2]]);
  const c1 = cross([A[2][0], A[2][1], A[2][2]], [A[0][0], A[0][1], A[0][2]]);
  const c2 = cross([A[0][0], A[0][1], A[0][2]], [A[1][0], A[1][1], A[1][2]]);
  const det = dot(A[0], c0) || 1e-9;
  return [
    (c0[0] * y[0] + c1[0] * y[1] + c2[0] * y[2]) / det,
    (c0[1] * y[0] + c1[1] * y[1] + c2[1] * y[2]) / det,
    (c0[2] * y[0] + c1[2] * y[1] + c2[2] * y[2]) / det,
  ];
}

export const _test = { fitLever, realAir };
