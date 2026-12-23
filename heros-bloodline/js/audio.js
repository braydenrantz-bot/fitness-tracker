/* Every sound is made here, from oscillators and noise. No files to load.
   Nothing plays until the player has touched something, which browsers insist on. */
(function (root) {
  'use strict';
  const HB = root.HB, clamp = HB.clamp, mtof = (m) => 440 * Math.pow(2, (m - 69) / 12), hash = (a, b, c) => { let h = (a * 374761393 + b * 668265263 + c * 2147483647) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  /* Music for each place: root note, chords (in semitones), tempo and voice. Old modes, plucked strings */
  const TUNES = {
    hall: { root: 50, bpm: 76, ch: [[0, 3, 7, 10], [5, 9, 12, 15], [-2, 2, 5, 10], [0, 3, 7, 14]], lead: 'triangle', pad: 'sine', busy: 0.42, cut: 1700 },
    green: { root: 50, bpm: 104, ch: [[0, 4, 7, 12], [-2, 2, 5, 10], [5, 9, 12, 17], [0, 4, 7, 14]], lead: 'triangle', pad: 'sine', busy: 0.55, cut: 1900, beat: 1 }, marsh: { root: 45, bpm: 84, ch: [[0, 3, 7, 12], [1, 5, 8, 13], [-2, 1, 5, 10], [0, 3, 7, 10]], lead: 'triangle', pad: 'triangle', busy: 0.38, cut: 1000, beat: 1 },
    crow: { root: 52, bpm: 118, ch: [[0, 3, 7, 12], [-2, 2, 5, 10], [-4, 0, 3, 8], [-5, -1, 2, 7]], lead: 'triangle', pad: 'triangle', busy: 0.6, cut: 1500, beat: 1 }, iron: { root: 43, bpm: 92, ch: [[0, 3, 7, 10], [0, 3, 8, 12], [-2, 2, 5, 10], [-5, 2, 5, 7]], lead: 'square', pad: 'triangle', busy: 0.42, cut: 900, tick: 1, beat: 1 },
    candle: { root: 49, bpm: 72, ch: [[0, 3, 7, 14], [-4, 0, 3, 11], [1, 5, 8, 12], [-1, 2, 5, 8]], lead: 'sine', pad: 'sine', busy: 0.4, cut: 2100 }, ember: { root: 41, bpm: 126, ch: [[0, 3, 7, 10], [1, 5, 8, 13], [0, 3, 6, 10], [-2, 1, 5, 8]], lead: 'sawtooth', pad: 'triangle', busy: 0.55, cut: 850, beat: 1 },
    white: { root: 54, bpm: 88, ch: [[0, 7, 11, 14], [-3, 4, 7, 12], [-5, 2, 7, 11], [2, 5, 9, 14]], lead: 'sine', pad: 'sine', busy: 0.45, cut: 2600, beat: 1 }, glass: { root: 53, bpm: 96, ch: [[0, 4, 6, 11], [2, 6, 9, 13], [0, 4, 7, 11], [-1, 3, 6, 10]], lead: 'triangle', pad: 'sine', busy: 0.55, cut: 2600, beat: 1 },
    barrow: { root: 43, bpm: 80, ch: [[0, 3, 7, 12], [-4, 0, 3, 8], [-2, 2, 5, 10], [-5, -1, 2, 7]], lead: 'triangle', pad: 'triangle', busy: 0.36, cut: 1000, beat: 1 }, last: { root: 47, bpm: 110, ch: [[0, 3, 7, 10], [5, 8, 12, 15], [-4, 0, 3, 8], [-5, -1, 2, 7]], lead: 'triangle', pad: 'triangle', busy: 0.6, cut: 1400, beat: 1 },
    boss: { root: 45, bpm: 132, ch: [[0, 3, 7, 12], [0, 3, 8, 12], [-2, 2, 5, 10], [-1, 2, 5, 11]], lead: 'square', pad: 'triangle', busy: 0.62, cut: 1300, beat: 2 }, guest: { root: 38, bpm: 100, ch: [[0, 7, 12, 15], [-4, 3, 8, 12], [-2, 5, 10, 14], [-5, 2, 7, 11]], lead: 'triangle', pad: 'sawtooth', busy: 0.4, cut: 700, beat: 2 },
  };
  HB.TUNES = TUNES;

  class Sound {
    constructor() { this.vol = { music: 0.6, sfx: 0.8 }; this.ready = false; this.tune = TUNES.hall; this.step = 0; this.last = {}; }
    wake() { // call from a real tap or key press
      if (this.ready) { if (this.ac.state === 'suspended' && !this.asleep) this.ac.resume().catch(() => {}); return; }
      const A = root.AudioContext || root.webkitAudioContext; if (!A) return;
      try {
        const ac = (this.ac = new A()), out = ac.createGain(), lim = ac.createDynamicsCompressor(), end = ac.createGain(); out.gain.value = 3.4; lim.threshold.value = -9; lim.knee.value = 6; lim.ratio.value = 14; lim.attack.value = 0.002; lim.release.value = 0.14; end.gain.value = 0.72; out.connect(lim); lim.connect(end); end.connect(ac.destination);
        this.sfx = ac.createGain(); this.sfx.connect(out); this.music = ac.createGain(); this.music.connect(out); this.duck = ac.createGain(); this.duck.connect(this.music);
        this.echo = ac.createDelay(1); this.echo.delayTime.value = 0.31; const fb = ac.createGain(), wet = ac.createGain(), lp = ac.createBiquadFilter(); fb.gain.value = 0.36; wet.gain.value = 0.42; lp.type = 'lowpass'; lp.frequency.value = 1800;
        this.echo.connect(lp); lp.connect(fb); fb.connect(this.echo); lp.connect(wet); wet.connect(this.duck);
        const n = ac.sampleRate, buf = ac.createBuffer(1, n, n), d = buf.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1; this.noiseBuf = buf;
        this.ready = true; this.volume(); this.next = ac.currentTime + 0.1; if (ac.state === 'suspended') ac.resume().catch(() => {});
      } catch (e) { this.ready = false; }
    }
    volume() { if (!this.ready) return; const t = this.ac.currentTime; this.sfx.gain.setTargetAtTime(this.vol.sfx * 0.9, t, 0.02); this.music.gain.setTargetAtTime(this.vol.music * 0.55, t, 0.05); }
    sleep(on) { this.asleep = on; if (!this.ready) return; if (on) this.ac.suspend().catch(() => {}); else { this.ac.resume().catch(() => {}); this.next = this.ac.currentTime + 0.1; } }

    /* ---------- Building blocks ---------- */
    tone(f, dur, o = {}) {
      if (!this.ready || (this.vol.sfx <= 0 && !o.to)) return;
      const ac = this.ac, t = ac.currentTime + (o.at || 0), os = ac.createOscillator(), g = ac.createGain(), v = o.v === undefined ? 0.2 : o.v;
      os.type = o.type || 'sine'; os.frequency.setValueAtTime(Math.max(20, f), t); if (o.slide) os.frequency.exponentialRampToValueAtTime(Math.max(20, f * o.slide), t + dur);
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + (o.a || 0.005)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      let n = os; if (o.cut) { const q = ac.createBiquadFilter(); q.type = 'lowpass'; q.frequency.value = o.cut; os.connect(q); n = q; }
      n.connect(g); g.connect(o.to || this.sfx); if (o.echo) g.connect(this.echo); os.start(t); os.stop(t + dur + 0.05);
    }
    noise(dur, o = {}) {
      if (!this.ready || (this.vol.sfx <= 0 && !o.to)) return;
      const ac = this.ac, t = ac.currentTime + (o.at || 0), s = ac.createBufferSource(), q = ac.createBiquadFilter(), g = ac.createGain();
      s.buffer = this.noiseBuf; s.loop = true; q.type = o.type || 'bandpass'; q.frequency.setValueAtTime(o.f || 900, t); if (o.slide) q.frequency.exponentialRampToValueAtTime(Math.max(30, (o.f || 900) * o.slide), t + dur); q.Q.value = o.q || 0.9;
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(o.v || 0.2, t + (o.a || 0.003)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      s.connect(q); q.connect(g); g.connect(o.to || this.sfx); s.start(t, Math.random() * 0.8); s.stop(t + dur + 0.05);
    }
    once(key, gap) { const t = this.ready ? this.ac.currentTime : 0; if (t - (this.last[key] || -9) < gap) return false; this.last[key] = t; return true; }
    /* Jingles are written in C major, then moved into the key of the music that is playing */
    fit(m) { const T = this.tune, third = T.ch[0][1], pc = m % 12, minor = third === 3 || third === 5; if (minor) m += pc === 4 ? -1 : pc === 9 ? 1 : pc === 11 ? -1 : 0; return m + ((T.root + 6) % 12) - 6; }
    notes(list, gap, dur, o = {}) { list.forEach((m, i) => this.tone(mtof(this.fit(m)), dur, Object.assign({}, o, { at: (o.at || 0) + i * gap }))); }

    /* ---------- What each thing sounds like ---------- */
    on(e) {
      if (!this.ready) return;
      switch (e.e) {
        case 'hit': { const h = clamp(e.n / 60, 0, 1); if (e.n) { this.noise(0.1 + h * 0.08, { f: e.how === 'b' ? 2600 : 1300 - h * 500, v: 0.2 + h * 0.16, q: 1.2 }); this.tone(170 - h * 60, 0.13 + h * 0.1, { v: 0.24 + h * 0.14, slide: 0.45, type: 'triangle' }); } if (e.stop) this.clang(0.1); break; }
        case 'hurt': if (e.stop) this.clang(0.13); if (e.n) { this.noise(0.18, { type: 'lowpass', f: 700, v: 0.36, slide: 0.4 }); this.tone(110, 0.22, { v: 0.32, slide: 0.45 }); } break;
        case 'light': case 'burn': this.noise(0.32, { f: 1900, v: 0.13, a: 0.04, slide: 1.6, q: 0.6 }); break;
        case 'heal': case 'mend': if (e.n) this.notes([72, 79, 84], 0.05, 0.4, { v: 0.09, echo: true }); break;
        case 'guard': if (e.n) this.clang(0.07); break; case 'coin': case 'purse': this.coin(Math.min(8, 2 + Math.log2(1 + e.n))); break;
        case 'miss': this.noise(0.16, { f: 2400, v: 0.1, a: 0.05, slide: 1.8 }); break; case 'rot': case 'rotted': this.tone(190, 0.3, { v: 0.14, type: 'sawtooth', cut: 600, slide: 0.6 }); break;
        case 'freeze': this.notes([91, 86, 93], 0.05, 0.3, { v: 0.07, type: 'triangle', echo: true }); break; case 'hide': this.tone(500, 0.16, { v: 0.1, slide: 2.2 }); break; case 'scare': this.tone(300, 0.6, { v: 0.12, slide: 0.5, echo: true }); break;
        case 'fall': this.noise(0.35, { type: 'lowpass', f: 900, v: 0.3, slide: 0.2 }); this.tone(130, 0.4, { v: 0.24, slide: 0.35 }); break; case 'again': this.tone(90, 0.5, { v: 0.2, type: 'sawtooth', cut: 500, slide: 1.8 }); break;
        case 'rise': this.notes([60, 67, 72, 79], 0.07, 0.5, { v: 0.13, type: 'triangle', echo: true }); break; case 'dead': this.notes([62, 58, 55, 50], 0.24, 1.2, { v: 0.14, type: 'triangle', echo: true }); break;
        case 'won': this.notes([67, 71, 74, 79], 0.07, 0.4, { v: 0.12, type: 'triangle', echo: true }); break; case 'freed': this.notes([60, 64, 67, 72, 76, 79, 84], 0.11, 1.1, { v: 0.12, type: 'triangle', echo: true }); break;
        case 'avenged': this.notes([55, 62, 67, 70, 74], 0.1, 0.7, { v: 0.13, type: 'square', echo: true }); break; case 'stage': this.knock(1); this.noise(1.4, { type: 'lowpass', f: 240, v: 0.3, slide: 3, a: 0.4 }); break;
        default:
      }
    }
    clang(v) { this.tone(1240 + Math.random() * 200, 0.16, { v, type: 'square', cut: 5200, slide: 0.94 }); this.tone(1870, 0.1, { v: v * 0.6, type: 'triangle' }); }
    coin(n, at) { for (let i = 0; i < Math.min(n, 8); i++) { this.tone(1320 + (i % 3) * 180, 0.07, { v: 0.05, type: 'square', at: (at || 0) + i * 0.05, cut: 5000 }); this.tone(1980 + (i % 3) * 240, 0.12, { v: 0.05, type: 'triangle', at: (at || 0) + i * 0.05 + 0.025 }); } }
    knock(v = 1, at = 0) { this.tone(74, 0.3, { v: 0.6 * v, slide: 0.5, at }); this.noise(0.07, { f: 320, v: 0.4 * v, at }); this.tone(148, 0.12, { v: 0.2 * v, type: 'triangle', slide: 0.6, at }); }
    dice(n = 5) { for (let i = 0; i < n * 2 + 2; i++) this.noise(0.03, { f: 1500 + Math.random() * 1700, v: 0.16 - i * 0.006, at: i * 0.034 + Math.random() * 0.02, q: 5 }); }
    match(n) { this.notes([72, 76, 79, 84, 88, 91].slice(0, Math.max(2, n - 1)), 0.055, 0.34, { v: 0.11, type: 'triangle', echo: true }); }
    keep(on) { this.tone(on ? 700 : 480, 0.06, { v: 0.1, type: 'triangle' }); this.noise(0.025, { f: 2300, v: 0.09, q: 4 }); }
    click() { this.tone(620, 0.05, { v: 0.06, type: 'triangle' }); } page() { this.noise(0.18, { f: 3600, v: 0.05, a: 0.04 }); } no() { this.notes([55, 52], 0.08, 0.1, { v: 0.1, type: 'square', cut: 900 }); }
    carve() { [0, 0.09, 0.2].forEach((at) => { this.noise(0.07, { f: 2900, v: 0.2, at, q: 3 }); this.tone(520, 0.05, { v: 0.1, at, type: 'triangle', slide: 0.7 }); }); this.notes([67, 74, 79], 0.08, 0.5, { v: 0.1, at: 0.3, type: 'triangle', echo: true }); }
    good() { this.notes([67, 72, 76, 79], 0.06, 0.35, { v: 0.12, type: 'triangle', echo: true }); } born() { this.notes([79, 76, 79, 84], 0.13, 0.6, { v: 0.1, echo: true }); } bells() { this.notes([72, 67, 76, 72, 79], 0.15, 1, { v: 0.1, type: 'triangle', echo: true }); }

    /* ---------- Music ---------- */
    frame(want) {
      if (!this.ready || this.asleep) return; const now = this.ac.currentTime, T = TUNES[want] || TUNES.hall; if (T !== this.tune) { this.tune = T; this.step = 0; this.next = Math.max(this.next, now + 0.35); }
      if (this.quiet || this.vol.music <= 0) { this.next = now + 0.1; return; } if (this.next < now - 0.5) this.next = now + 0.05;
      while (this.next < now + 0.25) { this.beat(this.next - now); this.next += 60 / T.bpm / 2; this.step++; }
    }
    beat(at) { // one eighth note
      const T = this.tune, s = this.step, bar = (s >> 3) % T.ch.length, ch = T.ch[bar], i = s & 7, to = this.duck, spb = 60 / T.bpm;
      if (i === 0) { ch.forEach((n, k) => this.tone(mtof(T.root + n + (k === 0 ? 0 : 12)), spb * 4.4, { v: T.pad === 'sawtooth' ? 0.026 : k ? 0.04 : 0.055, type: T.pad, a: spb * 0.6, at, to, cut: T.cut })); this.tone(mtof(T.root - 12 + ch[0]), spb * 2.6, { v: 0.12, at, to, a: 0.02 }); }
      if (i === 4) this.tone(mtof(T.root - 12 + ch[0] + (bar & 1 ? 7 : 0)), spb * 1.6, { v: 0.09, at, to, a: 0.02 });
      const phrase = (s >> 5) % 4, r = hash(s % 32, phrase, T.root); if (r < T.busy) { const n = ch[((r * 97) | 0) % ch.length] + (hash(s % 32, 3, T.root) < 0.35 ? 24 : 12), soft = T.lead === 'sawtooth' || T.lead === 'square'; this.tone(mtof(T.root + n), spb * 0.85, { v: soft ? 0.026 : 0.062, type: T.lead, at, to, a: 0.004, cut: T.cut * 1.6, echo: true }); }
      if (T.tick) this.noise(0.025, { f: i & 1 ? 5200 : 3400, v: 0.04, at, to, q: 6 });
      if (T.beat) { if (i === 0 || i === 3 || (T.beat > 1 && i === 6)) this.tone(82, 0.16, { v: 0.18 * T.beat ** 0.4, slide: 0.55, at, to }); if (i === 4 || (T.beat > 1 && i === 2)) this.noise(0.09, { f: 900, v: 0.075, at, to, q: 0.7 }); }
    }
  }
  HB.Sound = Sound;
})(typeof globalThis !== 'undefined' ? globalThis : this);
