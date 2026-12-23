// Browser motion events -> clean samples for the flight detector.

import { RAD, len, qIntegrate, qRotateInv, sub, unit } from './quat.js';
import { G } from './flight.js';

export function isIOS(nav = globalThis.navigator) {
  if (!nav) return false;
  return /iP(hone|ad|od)/.test(nav.userAgent || '') || (nav.platform === 'MacIntel' && nav.maxTouchPoints > 1);
}

// Today's spec has rotationRate alpha, beta, gamma about x, y, z. Older text
// said z, x, y, and some engines have followed that or used radians.
const LAYOUTS = [
  { name: 'xyz deg', pick: (r) => [r.alpha, r.beta, r.gamma], k: RAD },
  { name: 'zxy deg', pick: (r) => [r.beta, r.gamma, r.alpha], k: RAD },
  { name: 'xyz rad', pick: (r) => [r.alpha, r.beta, r.gamma], k: 1 },
];

/**
 * Normalises one device's events. Gravity seen by the accelerometer must turn
 * exactly opposite to what the gyro says, so while the phone is handled gently
 * we can tell which layout is true and switch if the first guess was wrong.
 */
export class SensorFrame {
  constructor({ ios = isIOS() } = {}) {
    this.sign = ios ? -1 : 1; // iOS reports gravity the other way round
    this.layout = 0;
    this.err = LAYOUTS.map(() => 0);
    this.energy = 0;
    this.anchor = null; // where the current comparison started
    this.prevT = 0;
  }

  sample(e) {
    const g = e.accelerationIncludingGravity;
    const r = e.rotationRate;
    if (!g || !r || g.x == null || r.alpha == null || r.beta == null || r.gamma == null) return null;
    const a = [g.x * this.sign, g.y * this.sign, g.z * this.sign];
    const t = (e.timeStamp || 0) / 1000;
    this.#learn(a, r, t);
    const L = LAYOUTS[this.layout];
    return { t, a, w: L.pick(r).map((v) => v * L.k) };
  }

  // Compare over a tenth of a second at a time, long enough for real turning to
  // stand out from accelerometer noise.
  #learn(a, r, t) {
    const dt = t - this.prevT;
    this.prevT = t;
    const calm = Math.abs(len(a) - G) < 1.3;
    if (!calm || !(dt > 0.004 && dt < 0.06)) { this.anchor = null; return; }
    const u = unit(a);
    const at = this.anchor;
    if (!at) { this.anchor = { u, t, turn: LAYOUTS.map(() => [1, 0, 0, 0]) }; return; }
    at.turn = at.turn.map((q, i) => qIntegrate(q, LAYOUTS[i].pick(r).map((v) => v * LAYOUTS[i].k), dt));
    if (t - at.t < 0.12) return;
    this.anchor = null;
    const moved = len(sub(u, at.u)) ** 2;
    if (moved < 0.003) return; // barely turned: nothing to learn
    const keep = 0.97;
    this.energy = this.energy * keep + moved;
    this.err = this.err.map((old, i) => old * keep + len(sub(qRotateInv(at.turn[i], at.u), u)) ** 2);
    if (this.energy < 0.12) return;
    let best = 0;
    this.err.forEach((v, i) => { if (v < this.err[best]) best = i; });
    if (best !== this.layout && this.err[best] < 0.35 * this.err[this.layout]) this.layout = best;
  }

  /** Call when the player says the phone is lying flat, screen up. */
  confirmFaceUp(a) {
    if (a && a[2] < -7.5) this.sign = -this.sign;
  }

  get layoutName() {
    return LAYOUTS[this.layout].name;
  }
}

/**
 * Access to the real sensors.
 * status: 'idle' | 'asking' | 'live' | 'denied' | 'none'
 */
export class MotionSource {
  constructor({ onSample, onStatus, win = globalThis } = {}) {
    this.win = win;
    this.onSample = onSample || (() => {});
    this.onStatus = onStatus || (() => {});
    this.status = 'idle';
    this.frame = new SensorFrame({ ios: isIOS(win.navigator) });
    this.lastRaw = null;
    this.count = 0;
    this.host = null; // optional async step before the browser's own question
    this.handler = (e) => this.#event(e);
  }

  get mayExist() {
    return typeof this.win.DeviceMotionEvent !== 'undefined';
  }

  /**
   * Turn the sensors on. Must run inside a tap, because browsers only show their
   * question then. With `quiet` nothing is asked: we just listen for a moment,
   * which is enough where the sensors are already allowed.
   */
  async start({ quiet = false } = {}) {
    if (this.status === 'live') return true;
    if (!this.mayExist) return this.#set('none');
    this.#set('asking');
    this.win.removeEventListener('devicemotion', this.handler);
    this.count = 0;
    this.win.addEventListener('devicemotion', this.handler);
    if (!quiet) {
      // Some hosts keep sensors behind a permission of their own; this may reload the page.
      if (this.host) { try { await this.host(); } catch { /* fall through and try anyway */ } }
      const D = this.win.DeviceMotionEvent;
      if (typeof D.requestPermission === 'function') {
        let answer = 'denied';
        try { answer = await D.requestPermission(); } catch { answer = 'denied'; }
        if (answer !== 'granted' && this.count < 3) return this.#set('denied');
      }
    }
    // Laptops have the API and no sensor: silence means there is none.
    for (let i = 0; i < 15 && this.count < 3; i++) await new Promise((r) => this.win.setTimeout(r, 100));
    // Keep listening either way: a phone that was too busy to answer may still turn up.
    return this.#set(this.count >= 3 ? 'live' : quiet ? 'idle' : 'none');
  }

  stop() {
    this.win.removeEventListener('devicemotion', this.handler);
    this.#set('idle');
  }

  #event(e) {
    const s = this.frame.sample(e);
    if (!s) return;
    this.count++;
    this.lastRaw = s;
    if (this.count >= 3 && (this.status === 'none' || this.status === 'idle')) this.#set('live');
    this.onSample(s);
  }

  #set(status) {
    this.status = status;
    this.onStatus(status);
    return status === 'live';
  }
}
