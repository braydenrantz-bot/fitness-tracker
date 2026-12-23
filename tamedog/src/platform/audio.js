// Every sound is synthesised here: snow, wood, a camera's motor drive, and a
// cowbell. Nothing plays until the first tap.

export class Sound {
  constructor(win = window) { this.win = win; this.on = true; this.ctx = null; this.level = 0.8; }

  /** Call from a tap. */
  wake() {
    const AC = this.win.AudioContext || this.win.webkitAudioContext;
    if (!AC) return;
    if (!this.ctx) { try { this.#build(new AC({ latencyHint: 'interactive' })); } catch { return; } }
    if (this.ctx.state !== 'running') this.ctx.resume?.().catch?.(() => {});
  }

  use(ctx) { this.#build(ctx); return this; }

  #build(ctx) {
    this.ctx = ctx;
    this.out = ctx.createGain(); this.out.gain.value = this.level;
    // Rounds off peaks when sounds pile up. A compressor flattened every thump.
    const c = ctx.createWaveShaper(); c.curve = Float32Array.from({ length: 1025 }, (_, i) => { const x = i / 512 - 1; return Math.abs(x) < 0.55 ? x : Math.sign(x) * (0.55 + 0.40 * Math.tanh((Math.abs(x) - 0.55) / 0.40)); });
    this.out.connect(c); c.connect(ctx.destination);
    const n = ctx.sampleRate * 2; this.noiseBuf = ctx.createBuffer(1, n, ctx.sampleRate); const d = this.noiseBuf.getChannelData(0);
    let s = 22222; for (let i = 0; i < n; i++) { s = (s * 16807) % 2147483647; d[i] = (s / 2147483647) * 2 - 1; }
    // Outdoors: a short, dull slap off the trees.
    this.echo = ctx.createGain(); this.echo.gain.value = 0.16; const dl = ctx.createDelay(0.5); dl.delayTime.value = 0.19; const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1500; const fb = ctx.createGain(); fb.gain.value = 0.26;
    this.echo.connect(dl); dl.connect(lp); lp.connect(this.out); lp.connect(fb); fb.connect(dl);
  }

  mute(off) { this.on = !off; if (off) this.wind(false); }
  get live() { return this.on && this.ctx && this.ctx.state !== 'closed'; }

  #noise(t, { dur, type = 'bandpass', f = 1000, f1, q = 0.8, gain = 0.3, a = 0.002, echo = 0, rate = 1 }) {
    const c = this.ctx; const s = c.createBufferSource(); s.buffer = this.noiseBuf; s.loop = true; s.playbackRate.value = rate;
    const b = c.createBiquadFilter(); b.type = type; b.frequency.setValueAtTime(f, t); if (f1) b.frequency.exponentialRampToValueAtTime(f1, t + dur); b.Q.value = q;
    const g = c.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + a); g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    s.connect(b); b.connect(g); g.connect(this.out); if (echo) { const e = c.createGain(); e.gain.value = echo; g.connect(e); e.connect(this.echo); }
    s.start(t, (t * 7.3) % 1.7); s.stop(t + dur + 0.03);
  }

  #tone(t, { f, f1, dur, type = 'sine', gain = 0.3, a = 0.002, echo = 0, lp }) {
    const c = this.ctx; const o = c.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t); if (f1) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    const g = c.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + a); g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    let n = o; if (lp) { const b = c.createBiquadFilter(); b.type = 'lowpass'; b.frequency.value = lp; o.connect(b); n = b; }
    n.connect(g); g.connect(this.out); if (echo) { const e = c.createGain(); e.gain.value = echo; g.connect(e); e.connect(this.echo); }
    o.start(t); o.stop(t + dur + 0.03);
  }

  #crunch(t, n, gain) { for (let i = 0; i < n; i++) { const k = i / n; this.#noise(t + k * 0.12 + ((i * 37) % 11) * 0.0011, { dur: 0.028 + ((i * 13) % 7) * 0.004, f: 1500 + ((i * 53) % 9) * 420, q: 1.4, gain: 2.1 * gain * (1 - k * 0.7) }); } }

  #bell(t, f, gain, dur = 0.5) { this.#tone(t, { f, dur, type: 'square', gain: gain * 0.5, lp: 3200, echo: 0.5 }); this.#tone(t, { f: f * 1.482, dur: dur * 0.8, type: 'square', gain: gain * 0.42, lp: 4200, echo: 0.5 }); this.#noise(t, { dur: 0.02, f: 5200, q: 0.6, gain: gain * 0.5 }); }

  play(name, v = 0) {
    if (!this.live) return;
    const t = this.ctx.currentTime + 0.004;
    switch (name) {
      case 'tap': this.#tone(t, { f: 420, f1: 250, dur: 0.05, type: 'triangle', gain: 0.22 }); this.#noise(t, { dur: 0.018, f: 3000, gain: 0.12 }); break;
      case 'back': this.#tone(t, { f: 300, f1: 190, dur: 0.06, type: 'triangle', gain: 0.2 }); break;
      case 'grip': this.#noise(t, { dur: 0.07, f: 900, gain: 0.42 }); break;
      case 'launch': this.#noise(t, { dur: 0.42, type: 'bandpass', f: 380, f1: 2100 + 900 * v, q: 0.9, gain: 0.55, a: 0.05, echo: 0.3 }); this.#tone(t, { f: 150, f1: 80, dur: 0.10, gain: 0.35 }); this.#crunch(t, 5, 0.10); break;
      case 'spin': this.#noise(t, { dur: 0.09, f: 700 + 500 * v, f1: 1500 + 700 * v, q: 1.6, gain: 0.30, a: 0.03 }); break;
      // One frame of a camera on motor drive.
      case 'shutter': this.#noise(t, { dur: 0.016, type: 'highpass', f: 3600, gain: 0.42 }); this.#tone(t, { f: 1900, f1: 900, dur: 0.012, type: 'square', gain: 0.05 }); this.#noise(t + 0.034, { dur: 0.022, type: 'highpass', f: 2300, gain: 0.28 }); break;
      case 'stomped': this.#tone(t, { f: 145, f1: 42, dur: 0.24, gain: 0.85 }); this.#noise(t, { dur: 0.05, type: 'lowpass', f: 900, gain: 0.5 }); this.#crunch(t + 0.012, 13, 0.20); break;
      case 'clean': this.#tone(t, { f: 130, f1: 48, dur: 0.17, gain: 0.6 }); this.#crunch(t + 0.01, 10, 0.17); break;
      case 'sketchy': this.#tone(t, { f: 120, f1: 60, dur: 0.12, gain: 0.45 }); for (let i = 0; i < 4; i++) this.#noise(t + 0.05 + i * 0.075, { dur: 0.075, f: 1300 - i * 170, q: 2.2, gain: 0.5 - i * 0.09 }); break;
      case 'bail': for (const [d, f, g] of [[0, 130, 0.8], [0.17, 105, 0.6], [0.31, 118, 0.42], [0.42, 92, 0.3]]) { this.#tone(t + d, { f, f1: f * 0.4, dur: 0.16, gain: g }); this.#crunch(t + d, 7, 0.17 * (0.4 + g)); } this.#noise(t + 0.5, { dur: 0.7, f: 1700, f1: 500, q: 0.7, gain: 0.42, a: 0.05 }); break;
      case 'cowbell': this.#bell(t, 562, 0.34); break;
      case 'cowbells': [0, 0.13, 0.26, 0.36, 0.46].forEach((d, i) => this.#bell(t + d, i % 2 ? 562 : 610, 0.30 - i * 0.02, 0.32)); break;
      case 'new': [784, 988, 1319].forEach((f, i) => { this.#tone(t + i * 0.07, { f, dur: 0.5, gain: 0.16, echo: 0.6 }); this.#tone(t + i * 0.07, { f: f * 2.76, dur: 0.16, gain: 0.05 }); }); break;
      case 'slam': this.#tone(t, { f: 95, f1: 46, dur: 0.13, gain: 0.6 }); this.#noise(t, { dur: 0.03, type: 'lowpass', f: 2600, gain: 0.32 }); break;
      case 'stamp': this.#noise(t, { dur: 0.04, type: 'lowpass', f: 1700, gain: 0.6 }); this.#tone(t, { f: 210, f1: 90, dur: 0.06, gain: 0.5 }); break;
      case 'count': this.#tone(t, { f: 900 + 500 * v, dur: 0.035, type: 'triangle', gain: 0.17 }); break;
      case 'flakes': [1568, 1976, 2349, 3136].forEach((f, i) => this.#tone(t + i * 0.05, { f, dur: 0.35, gain: 0.09, echo: 0.6 })); break;
      case 'punch': this.#noise(t, { dur: 0.018, type: 'highpass', f: 1800, gain: 0.5 }); this.#tone(t, { f: 320, f1: 140, dur: 0.05, type: 'triangle', gain: 0.5 }); this.#noise(t + 0.07, { dur: 0.03, type: 'highpass', f: 2600, gain: 0.2 }); break;
      case 'buy': this.play('stamp'); this.#bell(t + 0.1, 660, 0.22, 0.4); break;
      case 'nope': this.#tone(t, { f: 170, dur: 0.09, type: 'square', gain: 0.13, lp: 700 }); this.#tone(t + 0.11, { f: 130, dur: 0.14, type: 'square', gain: 0.13, lp: 600 }); break;
      case 'letter': this.#tone(t, { f: 392, dur: 0.18, type: 'triangle', gain: 0.24, echo: 0.4 }); this.#tone(t + 0.15, { f: 294, dur: 0.36, type: 'triangle', gain: 0.24, echo: 0.4 }); break;
      case 'close': this.#tone(t, { f: 440, dur: 0.6, type: 'triangle', gain: 0.16, echo: 0.8 }); this.#tone(t + 0.32, { f: 349, dur: 0.8, type: 'triangle', gain: 0.16, echo: 0.8 }); break;
      case 'win': this.play('cowbells'); [523, 659, 784, 1047].forEach((f, i) => this.#tone(t + 0.1 + i * 0.09, { f, dur: 0.6, type: 'triangle', gain: 0.15, echo: 0.6 })); break;
      case 'lose': [392, 349, 311, 262].forEach((f, i) => this.#tone(t + i * 0.17, { f, dur: 0.4, type: 'triangle', gain: 0.18, echo: 0.4 })); break;
      default:
    }
  }

  /** Quiet mountain air behind the menus, and a good deal more of it in a storm: bad is 0 to 1. */
  gale(bad) { this.bad = bad; if (this.air) this.air.g.gain.setTargetAtTime(this.#blow, this.ctx.currentTime, 1.2); }
  get #blow() { return 0.11 + 0.17 * (this.bad || 0); }

  wind(on) {
    if (!on || !this.live) { if (this.air) { const { g, s } = this.air; const t = this.ctx.currentTime; g.gain.cancelScheduledValues(t); g.gain.setTargetAtTime(0, t, 0.3); s.forEach((x) => x.stop(t + 1.5)); this.air = null; } return; }
    if (this.air) return;
    const c = this.ctx; const g = c.createGain(); g.gain.value = 0; g.connect(this.out); const srcs = [];
    for (const [f, q, v, r] of [[330, 0.7, 0.5, 0.07], [760, 1.6, 0.16, 0.113]]) {
      const s = c.createBufferSource(); s.buffer = this.noiseBuf; s.loop = true; s.playbackRate.value = 0.6; const b = c.createBiquadFilter(); b.type = 'bandpass'; b.frequency.value = f; b.Q.value = q; const a = c.createGain(); a.gain.value = v;
      const o = c.createOscillator(); o.frequency.value = r; const m = c.createGain(); m.gain.value = f * 0.4; o.connect(m); m.connect(b.frequency); s.connect(b); b.connect(a); a.connect(g); s.start(); o.start(); srcs.push(s, o);
    }
    g.gain.setTargetAtTime(this.#blow, c.currentTime, 1.2);
    this.air = { g, s: srcs };
  }
}
