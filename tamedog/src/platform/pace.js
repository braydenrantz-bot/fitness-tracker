// Keeps the picture smooth on slower phones by drawing fewer pixels, but only
// where that helps: a phone saving power runs at 30 frames a second whatever we
// do, and should not be made blurry for nothing.

const LATE = 1 / 48; // slower than this is worth doing something about
const BATCH = 45;

export class Pace {
  /** steps: shares of the full resolution, best first. apply(share) puts one into effect. */
  constructor(apply, steps = [1, 0.78, 0.6]) { this.apply = apply; this.steps = steps; this.at = 0; this.first = 0; this.settled = false; this.rest(40); }

  /** Ignore the next frames: something slow has just happened on purpose. */
  rest(n = 12) { this.skip = n; this.times = []; }

  frame(dt) {
    if (this.settled || this.skip-- > 0) return;
    if (dt > 0.25) { this.rest(); return; } // the page was asleep
    this.times.push(dt); if (this.times.length < BATCH) return;
    const usual = this.times.sort((a, b) => a - b)[BATCH >> 1]; this.times = [];
    if (usual <= LATE) return;
    if (this.at === 0) this.first = usual;
    // Screens show frames at fixed moments, so one step down may change nothing and the next a lot: try them all.
    if (this.at < this.steps.length - 1) { this.#go(this.at + 1); return; }
    if (usual > this.first * 0.88) this.#go(0); // pixels were never the problem
    this.settled = true;
  }

  #go(i) { this.at = i; this.apply(this.steps[i]); this.rest(); }
}
