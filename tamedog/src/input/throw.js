// Real throws: motion sensors in, finished jumps out.

import { FlightDetector } from '../core/flight.js';
import { classify, gradeLanding, grabFrom } from '../core/tricks.js';

export class ThrowInput {
  /** on: { launch(), land(jump), regrip(), hand() } */
  constructor({ rig, on }) {
    this.kind = 'throw'; this.rig = rig; this.on = on;
    this.armed = false; this.touches = new Map(); this.cur = null;
    this.detector = new FlightDetector({
      launch: () => { this.flying = this.armed; if (!this.armed) return; this.launchedAt = performance.now(); this.touches.clear(); this.cur = null; this.on.launch?.(); },
      catch: (r) => this.#caught(r),
      drop: () => { if (this.cur) this.cur.dropped = true; },
      noair: (i) => { if (this.armed && i.state === 'caught') this.on.hand?.(i); },
      regrip: () => this.on.regrip?.(), // even between throws, or we lose track of which end is the nose
    });
    const track = (e) => {
      const g = rig.glass(e); const now = performance.now();
      if (e.type === 'pointerdown') this.touches.set(e.pointerId, { ...g, t0: now, t1: Infinity });
      else { const t = this.touches.get(e.pointerId); if (t) { if (e.type !== 'pointermove') t.t1 = now; else Object.assign(t, g); } }
    };
    this.untrack = ['pointerdown', 'pointermove', 'pointerup', 'pointercancel'].map((n) => { rig.el.addEventListener(n, track, { passive: true }); return () => rig.el.removeEventListener(n, track); });
  }

  feed(s) { this.detector.push(s); }

  /** storm: 1 on a clear day; below that every landing has to be tidier. */
  arm({ stance, switched, grabs = true, storm = 1 }) { Object.assign(this, { stance, switched, grabs, storm }); this.armed = true; this.detector.enabled = true; }
  disarm() { this.armed = false; this.detector.enabled = false; }
  /** Let go of the page for good. */
  close() { this.disarm(); this.untrack.forEach((f) => f()); }

  #caught(r) {
    if (!this.armed || !this.flying) return;
    this.flying = false;
    const opts = { stance: this.stance, switched: this.switched };
    const res = classify(r.path, opts);
    this.cur = { path: r.path, res, opts, at: performance.now(), dropped: false, ...gradeLanding(res, this.storm) };
    this.on.land?.(this.cur);
  }

  /** The last word on a jump, asked for once its replay has played. */
  settle(jump) {
    if (jump.dropped) return { ...jump, bail: 'yardsale', landing: null, grab: null };
    return { ...jump, grab: jump.bail || !this.grabs ? null : this.#grab(jump) };
  }

  // Fingers that arrived in the air or with the catch.
  #grab(jump) {
    const now = performance.now(); const from = (this.launchedAt || 0) + 60; const to = jump.at + 180;
    const hits = [...this.touches.values()].filter((t) => t.t0 >= from && t.t0 <= to);
    if (!hits.length) return null;
    const g = grabFrom(hits.sort((a, b) => a.t0 - b.t0), jump.opts);
    if (g === 'melon' && hits.some((t) => t.t1 - t.t0 > 800 || (t.t1 === Infinity && now - t.t0 > 800))) return 'method';
    return g;
  }
}
