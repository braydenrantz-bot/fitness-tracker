/* Every sound is made here, from oscillators and noise. No files to load.
   Nothing plays until the player has touched something, which browsers insist on. */
(function (root) {
  'use strict';
  const DH = root.DH, clamp = DH.clamp;
  const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);
  const PENTA = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24, 26, 28, 31, 33];

  /* Music for each layer: root note, chords (in semitones), tempo, voice, and how it feels */
  const TUNES = [
    { root: 48, bpm: 84, ch: [[0, 4, 7, 11], [9, 12, 16, 19], [5, 9, 12, 16], [7, 11, 14, 17]], lead: 'triangle', pad: 'sine', busy: 0.42, cut: 1500 },
    { root: 45, bpm: 88, ch: [[0, 3, 7, 10], [5, 8, 12, 15], [3, 7, 10, 14], [7, 10, 14, 17]], lead: 'triangle', pad: 'triangle', busy: 0.46, cut: 1300 },
    { root: 50, bpm: 72, ch: [[0, 4, 7, 11], [2, 6, 9, 13], [0, 4, 7, 14], [-3, 1, 4, 7]], lead: 'sine', pad: 'sine', busy: 0.4, cut: 1900 },
    { root: 43, bpm: 66, ch: [[0, 3, 7, 12], [-2, 2, 5, 10], [-4, 0, 3, 8], [-5, -1, 2, 7]], lead: 'triangle', pad: 'triangle', busy: 0.26, cut: 900 },
    { root: 52, bpm: 62, ch: [[0, 3, 7, 14], [-4, 0, 3, 10], [-2, 2, 5, 12], [3, 7, 10, 14]], lead: 'sine', pad: 'sine', busy: 0.34, cut: 2400 },
    { root: 46, bpm: 78, ch: [[0, 5, 7, 12], [3, 7, 10, 15], [-2, 3, 5, 10], [0, 5, 7, 10]], lead: 'triangle', pad: 'sine', busy: 0.4, cut: 1500 },
    { root: 41, bpm: 96, ch: [[0, 3, 7, 10], [0, 3, 6, 10], [1, 5, 8, 12], [-2, 1, 5, 8]], lead: 'sawtooth', pad: 'triangle', busy: 0.5, cut: 800 },
    { root: 47, bpm: 104, ch: [[0, 3, 7, 10], [5, 8, 12, 15], [-2, 2, 5, 8], [3, 7, 10, 14]], lead: 'square', pad: 'triangle', busy: 0.62, cut: 1000, tick: true },
    { root: 49, bpm: 58, ch: [[0, 7, 11, 14], [-3, 4, 7, 11], [-5, 2, 7, 11], [-1, 2, 6, 9]], lead: 'sine', pad: 'sine', busy: 0.3, cut: 2200 },
    { root: 53, bpm: 80, ch: [[0, 4, 7, 14], [-3, 0, 4, 9], [5, 9, 12, 16], [7, 11, 14, 19]], lead: 'triangle', pad: 'sine', busy: 0.44, cut: 2600 },
  ];
  const HOME = { root: 55, bpm: 92, ch: [[0, 4, 7, 9], [5, 9, 12, 14], [2, 5, 9, 12], [7, 11, 14, 17]], lead: 'triangle', pad: 'sine', busy: 0.4, cut: 2000 };

  class Sound {
    constructor() { this.vol = { music: 0.6, sfx: 0.8 }; this.ready = false; this.tune = HOME; this.step = 0; this.last = {}; }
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
    on(e, g) {
      if (!this.ready) return;
      const near = e.x !== undefined ? clamp(1.1 - Math.hypot(e.x - g.p.px, e.y - g.p.py) / 11, 0, 1) : 1;
      switch (e.type) {
        case 'break': { if (near < 0.05 || !this.once('break', 0.028)) break; const soft = DH.layerOf(e.y), ice = e.t === DH.C.ICE, hard = e.t === DH.C.HARD || e.t === DH.C.BRICK || e.t === DH.C.OBSIDIAN || e.t === DH.C.BOULDER;
          if (ice) { this.tone(1900 + Math.random() * 1400, 0.14, { v: 0.07 * near, type: 'triangle', slide: 0.7 }); this.noise(0.08, { f: 5200, v: 0.1 * near }); }
          else if (e.t === DH.C.POT) { this.noise(0.13, { f: 2600, v: 0.2 * near, q: 1.6 }); this.tone(880, 0.09, { v: 0.07, type: 'square', slide: 0.5 }); }
          else { this.noise(hard ? 0.12 : 0.09, { f: (hard ? 1500 : 640) - soft * 12 + Math.random() * 180, v: (hard ? 0.2 : 0.17) * near }); this.tone(hard ? 170 : 125, 0.09, { v: 0.17 * near, slide: 0.55 }); } break; }
        case 'ore': { const k = PENTA[Math.min(PENTA.length - 1, e.streak - 1)], b = 72 + (e.i % 3 === 2 ? 5 : 0); this.tone(mtof(this.fit(b + k)), 0.22, { v: 0.13, type: 'triangle', echo: true }); this.tone(mtof(this.fit(b + 12 + k)), 0.14, { v: 0.05 }); if (e.i % 3 === 2) this.notes([b + k + 7, b + k + 12, b + k + 16], 0.055, 0.28, { v: 0.08, type: 'triangle', at: 0.05, echo: true }); if (e.dusted) this.noise(0.1, { f: 2400, v: 0.08 }); break; }
        case 'coins': case 'sack': this.coin(e.type === 'sack' ? 7 : 3); break;
        case 'chest': this.noise(0.12, { f: 700, v: 0.16 }); this.notes([67, 72, 76, 79], 0.06, 0.24, { v: 0.12, type: 'triangle', echo: true }); this.coin(6, 0.18); break;
        case 'gift': this.notes([79, 84], 0.07, 0.18, { v: 0.1, type: 'triangle' }); break;
        case 'relic': this.notes([60, 67, 72, 76, 79, 84], 0.09, 0.7, { v: 0.12, type: 'triangle', echo: true }); break;
        case 'page': this.noise(0.25, { f: 3800, v: 0.06, a: 0.05 }); this.notes([64, 71, 76, 80], 0.16, 1.1, { v: 0.1, echo: true }); break;
        case 'glow': case 'jar': this.notes([74, 81, 86], 0.05, 0.5, { v: 0.1, echo: true }); break;
        case 'moth': this.notes([86, 91], 0.05, 0.24, { v: 0.06 }); break;
        case 'boom': if (near > 0.02) { this.noise(0.7, { type: 'lowpass', f: 900, slide: 0.12, v: 0.55 * near }); this.tone(95, 0.55, { v: 0.5 * near, slide: 0.3 }); } break;
        case 'hiss': this.noise(0.5, { f: 4200, v: 0.14, a: 0.08, slide: 1.5 }); break;
        case 'puff': this.noise(0.3, { type: 'lowpass', f: 900, v: 0.2, a: 0.02 }); break;
        case 'cough': this.noise(0.14, { f: 520, v: 0.4 }); this.noise(0.12, { f: 430, v: 0.36, at: 0.15 }); break;
        case 'cool': if (this.once('cool', 0.08)) this.noise(0.4, { f: 5200, v: 0.09 * near, slide: 0.5 }); break;
        case 'shatter': for (let i = 0; i < 7; i++) this.tone(1500 + Math.random() * 2600, 0.24, { v: 0.05, type: 'triangle', at: i * 0.035, echo: true }); break;
        case 'hurt': this.tone(210, 0.28, { v: 0.24, type: 'square', slide: 0.42, cut: 1100 }); this.noise(0.14, { f: 700, v: 0.2 }); break;
        case 'wobble': if (near > 0.1 && this.once('wob', 0.2)) for (let i = 0; i < 4; i++) { this.noise(0.07, { f: 420, v: 0.42 * near, at: i * 0.11, q: 1.4 }); this.tone(130 - i * 9, 0.07, { v: 0.12 * near, type: 'triangle', at: i * 0.11 }); } break;
        case 'thud': case 'crumble': if (near > 0.05) { this.tone(82, 0.24, { v: 0.36 * near, slide: 0.45 }); this.noise(0.18, { type: 'lowpass', f: 500, v: 0.28 * near }); } break;
        case 'slam': if (e.near < 8 && this.once('slam', 0.05)) { const v = clamp(1 - e.near / 8, 0, 1); this.tone(70, 0.2, { v: 0.3 * v, slide: 0.5 }); this.noise(0.09, { f: 1900, v: 0.14 * v, q: 3 }); } break;
        case 'aim': this.notes([76, 76], 0.16, 0.08, { v: 0.09, type: 'square', cut: 1600 }); break;
        case 'dart': this.noise(0.18, { f: 2400, v: 0.36, slide: 0.4, q: 2 }); break;
        case 'dartHit': if (near > 0.1) this.noise(0.05, { f: 3000, v: 0.2 * near, q: 2 }); break;
        case 'land': this.tone(110, 0.11, { v: e.hard ? 0.3 : 0.15, slide: 0.5 }); break;
        case 'bump': this.tone(190, 0.07, { v: 0.14, type: 'square', cut: 700, slide: 0.7 }); this.tone(2300, 0.05, { v: 0.04, type: 'triangle' }); break;
        case 'tooHard': this.notes([48, 45], 0.11, 0.14, { v: 0.14, type: 'square', cut: 800 }); break;
        case 'locked': this.notes([52, 47], 0.13, 0.26, { v: 0.16, type: 'triangle' }); this.noise(0.06, { f: 1900, v: 0.12, q: 4 }); break;
        case 'hatch': this.tone(98, 0.9, { v: 0.2, type: 'sawtooth', cut: 500, slide: 0.6 }); this.noise(0.8, { type: 'lowpass', f: 500, v: 0.2, a: 0.1 }); this.notes([60, 67, 72], 0.12, 0.5, { v: 0.1, type: 'triangle', at: 0.35, echo: true }); break;
        case 'depot': this.notes([60, 64, 67, 72, 76, 79], 0.1, 0.6, { v: 0.13, type: 'triangle', echo: true }); this.notes([48, 55], 0.3, 0.8, { v: 0.12 }); break;
        case 'refill': this.notes([67, 74, 79], 0.07, 0.5, { v: 0.1, echo: true }); break;
        case 'critter': if (near > 0.02) { this.tone(520, 0.13, { v: 0.14, type: 'square', slide: 0.3, cut: 2000 }); this.coin(2, 0.06); } break;
        case 'poof': this.tone(700, 0.4, { v: 0.1, slide: 0.25 }); break;
        case 'bombSet': this.noise(0.9, { f: 5200, v: 0.07, a: 0.05 }); [0, 0.3, 0.55, 0.75, 0.88].forEach((at, i) => this.tone(700 + i * 90, 0.05, { v: 0.09, type: 'square', cut: 2600, at })); break;
        case 'bagFull': this.notes([67, 62], 0.1, 0.2, { v: 0.14, type: 'triangle' }); this.tone(120, 0.12, { v: 0.2, slide: 0.6 }); break;
        case 'tooFar': this.no(); break;
        case 'ended': this.notes([48, 60, 64, 67, 72, 76], 0.14, 3, { v: 0.1, echo: true }); break;
        case 'lift': this.noise(1.1, { type: 'lowpass', f: 260, slide: 3.2, v: 0.22, a: 0.2 }); this.tone(70, 1.2, { v: 0.16, type: 'sawtooth', cut: 420, slide: 2.4, a: 0.1 }); break;
        case 'winch': for (let i = 0; i < 9; i++) this.noise(0.035, { f: 1500 + i * 60, v: 0.13, at: i * 0.075, q: 4 }); this.tone(180, 0.9, { v: 0.1, type: 'triangle', slide: 2.6, a: 0.05 }); break;
        case 'arrive': this.notes([72, 79], 0.1, 0.5, { v: 0.12, type: 'triangle', echo: true }); break;
        case 'blackout': this.notes([64, 60, 57, 52], 0.17, 0.5, { v: 0.15, type: 'triangle', echo: true }); break;
                case 'buy': if (e.id === 'drill') { this.notes([60, 67, 72, 79], 0.06, 0.32, { v: 0.14, type: 'triangle', echo: true }); this.noise(0.3, { f: 2200, v: 0.09, slide: 1.8, q: 3 }); } else this.notes([67, 72, 79], 0.06, 0.26, { v: 0.13, type: 'triangle', echo: true }); break;
        case 'order': this.notes([72, 76, 79, 84], 0.08, 0.34, { v: 0.11, type: 'triangle', at: 0.3, echo: true }); break;
        case 'badge': this.notes([79, 84, 88], 0.08, 0.4, { v: 0.1, type: 'triangle', echo: true, at: 0.1 }); break;
        case 'sold': this.coin(6); break;
        case 'rush': this.tone(110, 0.5, { v: 0.2, type: 'sawtooth', cut: 1400, slide: 4 }); this.notes([60, 67, 72, 79, 84], 0.045, 0.24, { v: 0.12, type: 'square', cut: 2400 }); break;
        case 'rushReady': this.notes([76, 83], 0.08, 0.3, { v: 0.09, type: 'triangle', echo: true }); break;
        case 'rushEnd': this.tone(440, 0.4, { v: 0.12, type: 'sawtooth', cut: 1000, slide: 0.3 }); break;
        case 'lowLight': this.tone(e.late ? 880 : 660, 0.09, { v: 0.09, type: 'triangle' }); if (e.late) this.tone(880, 0.09, { v: 0.09, type: 'triangle', at: 0.13 }); break;
        case 'layer': TUNES[e.L].ch[0].forEach((n, i) => this.tone(mtof(TUNES[e.L].root + 12 + n), 1.4, { at: i * 0.13, v: 0.09, type: 'triangle', echo: true })); break;
        case 'flip': this.tone(220, 1.1, { v: 0.14, slide: 4 }); this.tone(880, 1.1, { v: 0.1, slide: 0.25 }); break;
        case 'knock': this.knock(1); break;
        case 'bottom': this.noise(2.4, { type: 'lowpass', f: 300, slide: 9, v: 0.2, a: 0.8 }); this.notes([60, 64, 67, 71, 74, 79, 83, 86], 0.16, 2.6, { v: 0.1, echo: true }); break;
        default:
      }
    }
    coin(n, at) { for (let i = 0; i < Math.min(n, 8); i++) { this.tone(1320 + (i % 3) * 180, 0.07, { v: 0.055, type: 'square', at: (at || 0) + i * 0.05, cut: 5000 }); this.tone(1980 + (i % 3) * 240, 0.12, { v: 0.05, type: 'triangle', at: (at || 0) + i * 0.05 + 0.025 }); } }
    knock(v) { this.tone(74, 0.3, { v: 0.6 * v, slide: 0.5 }); this.noise(0.07, { f: 320, v: 0.4 * v }); this.tone(148, 0.12, { v: 0.2 * v, type: 'triangle', slide: 0.6 }); }
    click() { this.tone(620, 0.05, { v: 0.06, type: 'triangle' }); }
    no() { this.notes([55, 52], 0.08, 0.1, { v: 0.1, type: 'square', cut: 900 }); }
    count(i) { this.tone(900 + i * 26, 0.05, { v: 0.05, type: 'square', cut: 4000 }); }

    /* ---------- The drill, and the music ---------- */
    frame(g) {
      if (!this.ready || this.asleep) return;
      const ac = this.ac, now = ac.currentTime, p = g.p, busy = g.mode === 'dive' && (p.dig || p.hit);
      if (busy && this.once('drill', 0.052)) { const w = DH.TOUGH[p.dig && p.dig.t] || 1.4; this.noise(0.05, { f: 380 + (p.dig ? p.dig.k : 0.5) * 520 + (w > 2 ? 700 : 0), v: 0.085 + (w > 2 ? 0.035 : 0), q: 1.6 }); this.tone(64 + g.up.drill * 3 + (p.dig ? p.dig.k * 26 : 0), 0.05, { v: 0.085, type: 'sawtooth', cut: 420 }); }
      const T = g.mode === 'home' ? HOME : TUNES[DH.layerOf(Math.max(0, p.y))]; if (T !== this.tune) { this.tune = T; this.step = 0; this.next = Math.max(this.next, now + 0.35); }
      if (this.quiet) return;
      if (this.next < now - 0.5) this.next = now + 0.05;
      while (this.next < now + 0.18) { this.beat(this.next - now, g); this.next += 60 / (T.bpm * (g.rushT > 0 ? 1.5 : 1)) / 2; this.step++; }
    }
    beat(at, g) { // one eighth note
      if (this.vol.music <= 0) return;
      const T = this.tune, s = this.step, bar = (s >> 3) % T.ch.length, ch = T.ch[bar], i = s & 7, to = this.duck, rush = g.rushT > 0, spb = 60 / T.bpm;
      if (i === 0) { ch.forEach((n, k) => this.tone(mtof(T.root + n + (k === 0 ? 0 : 12)), spb * 4.4, { v: k ? 0.045 : 0.06, type: T.pad, a: spb * 0.7, at, to, cut: T.cut })); this.tone(mtof(T.root - 12 + ch[0]), spb * 2.6, { v: 0.12, type: 'sine', at, to, a: 0.02 }); }
      if (i === 4 && T.busy > 0.35) this.tone(mtof(T.root - 12 + ch[0] + (bar & 1 ? 7 : 0)), spb * 1.6, { v: 0.09, at, to, a: 0.02 });
      const r = DH.hash(s, bar, T.root); if (r < T.busy && !(i === 0 && s < 8)) { const n = ch[(r * 97 | 0) % ch.length] + (DH.hash(s, 3, T.root) < 0.4 ? 24 : 12); this.tone(mtof(T.root + 12 + n - 12), spb * 0.95, { v: T.lead === 'sawtooth' || T.lead === 'square' ? 0.028 : 0.058, type: T.lead, at, to, a: 0.008, cut: T.cut * 1.5, echo: true }); }
      if (T.tick) { this.noise(0.025, { f: i & 1 ? 5200 : 3600, v: 0.05, at, to, q: 6 }); if (i === 0 || i === 5) this.noise(0.06, { type: 'lowpass', f: 260, v: 0.16, at, to }); }
      else if (T.bpm > 82 && i % 4 === 2) this.noise(0.04, { f: 6000, v: 0.022, at, to, q: 2 });
      if (rush) { this.noise(0.09, { type: 'lowpass', f: i & 1 ? 900 : 220, v: i & 1 ? 0.1 : 0.34, at, to }); if (i % 2 === 0) this.tone(mtof(T.root + 24 + ch[(i >> 1) % 4]), 0.12, { v: 0.05, type: 'square', at, to, cut: 2600 }); }
    }
  }
  DH.Sound = Sound;
})(typeof globalThis !== 'undefined' ? globalThis : this);
