/* The title screen: a poster of the whole hole, layer under layer, with Pip at the bottom of it */
(function (root) {
  'use strict';
  const DH = root.DH, P = DH.Paint, S = DH.Scene, { C } = DH, hash = DH.hash;
  const smooth = (t) => { t = Math.min(1, Math.max(0, t)); return t * t * (3 - 2 * t); };

  /* A small pretend world for the painter: every three metres is another layer */
  class Sample {
    constructor(cols, rows, mid, deep, step) { Object.assign(this, { cols, rows, mid, deep, step }); }
    layerAt(y) { return Math.min(8, Math.floor(Math.max(0, y) / this.step)); }
    skin() { return this.only; }
    get(x, y) {
      if (y < 0) return C.EMPTY;
      if (Math.abs(x - this.mid) <= 1 && y < this.deep) return C.EMPTY;
      const L = this.layerAt(y), h = hash(x, y, 77), far = Math.abs(x - this.mid);
      if (far < 3 || y < 1) return C.DIRT;
      const v = hash((x + (y & 1)) >> 1, y >> 1, 31);
      if (v < 0.16 && h < 0.8) return C.ORE + L * 3 + (v < 0.08 ? 0 : v < 0.13 ? 1 : 2);
      if (hash(x >> 1, y, 53) < 0.09) return L === 4 ? C.ICE : L === 6 ? C.OBSIDIAN : C.HARD;
      if (h > 0.985) return C.GLOW; if (h > 0.975) return C.RELIC; if (h > 0.968 && L === 1) return C.POT; if (h > 0.955) return C.EMPTY;
      return C.DIRT;
    }
  }

  class Title {
    constructor() { this.key = ''; }
    /* foot: css pixels at the bottom kept clear for the buttons */
    layout(w, h, dpr, foot) {
      const wide = w > h * 1.15, hz = Math.round(h * (wide ? 0.33 : 0.35)), T = Math.round(Math.min(w * (wide ? 0.05 : 0.112), h * 0.082));
      return { wide, hz, T, room: h - hz - foot * dpr };
    }
    draw(c, w, h, dpr, t, foot, o) {
      const { hz, T, room, wide } = this.layout(w, h, dpr, foot), cols = Math.ceil(w / T / 2) * 2 + 1, rows = Math.ceil((h - hz) / T) + 1, mid = (cols - 1) / 2, ox = Math.round(w / 2 - (mid + 0.5) * T);
      const word = Math.min(room - T * 1.5, T * 9.6), size = Math.min(word / 4 / 0.86, T * 3.1), gap = word / 4, deep = Math.ceil((word + T * 0.9) / T);
      const key = [w, h, T, deep].join();
      if (key !== this.key) { this.key = key; this.cv = document.createElement('canvas'); this.cv.width = cols * T; this.cv.height = (rows + 1) * T;
        // each layer is painted alone, then cut out along a wavy line
        const q = this.cv.getContext('2d'), tmp = document.createElement('canvas'), g = new P.Ground(), step = Math.max(1.5, (deep + 1.5) / 7), wav = (k, x) => (k * step + 0.34 * Math.sin(x * 0.7 + k * 2) + 0.2 * Math.sin(x * 1.7 + k)) * T;
        tmp.width = this.cv.width; tmp.height = this.cv.height;
        for (let k = 0; k < 9 && k * step - 1 < rows; k++) {
          const sm = new Sample(cols, rows, mid, deep, step); sm.only = k; const a = k ? Math.max(0, Math.floor(k * step - 1)) : -1, b = k === 8 ? rows : Math.min(rows, Math.ceil((k + 1) * step + 1.5)); if (b <= a) break;
          g.paint(sm, tmp.getContext('2d'), 0, -1, 0, a, cols, b, T);
          q.save(); q.beginPath(); q.moveTo(-9, k ? wav(k, 0) + T : -9); for (let i = 0; i <= cols * 4; i++) q.lineTo((i / 4) * T, k ? wav(k, i / 4) + T : -9); q.lineTo(cols * T + 9, this.cv.height + 9); q.lineTo(-9, this.cv.height + 9); q.closePath(); q.clip(); q.clearRect(0, (a + 1) * T, cols * T, (b - a) * T); q.drawImage(tmp, 0, (a + 1) * T, cols * T, (b - a) * T, 0, (a + 1) * T, cols * T, (b - a) * T); q.restore();
        } }
      c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1; S.sky(c, w, h, hz, T * 0.9, 0, t, 0);
      c.font = '100px ' + S.TITLE; const big = Math.min(w * 0.93 / (c.measureText('DEEPEST').width / 100), hz * 0.78), base = hz + big * 0.02;
      // DEEPEST stands on the ground like a row of buildings, and drops in letter by letter
      c.textBaseline = 'alphabetic'; c.textAlign = 'center'; c.lineJoin = 'round'; c.font = big + 'px ' + S.TITLE;
      const all = 'DEEPEST', full = c.measureText(all).width; let x = w / 2 - full / 2;
      for (let i = 0; i < 7; i++) {
        const cw = c.measureText(all[i]).width, f = o.calm ? 1 : smooth((t - 0.1 - i * 0.07) / 0.45), drop = (1 - f) * -big * 1.4, sq = o.calm ? 0 : Math.max(0, Math.sin(Math.min(1, Math.max(0, (t - 0.5 - i * 0.07) / 0.3)) * Math.PI)) * 0.12;
        c.save(); c.translate(x + cw / 2, base); c.scale(1 + sq * 0.6, 1 - sq); c.fillStyle = '#fff4dc'; c.globalAlpha = f * 0.9; c.fillText(all[i], big * 0.022, drop - big * 0.022); c.globalAlpha = f; c.fillStyle = i % 2 ? '#3a1c47' : '#2a1433'; c.fillText(all[i], 0, drop); c.restore(); x += cw;
      }
      c.drawImage(this.cv, ox, hz - T);
      // HOLE goes down the hole
      const cx = w / 2, col = ['#ffd23f', '#ffb52e', '#ff8a5a', '#ff5a7d'];
      c.font = size + 'px ' + S.TITLE; c.textBaseline = 'middle';
      'HOLE'.split('').forEach((ch, i) => { const f = o.calm ? 1 : smooth((t - 0.75 - i * 0.13) / 0.4), y = hz + gap * (i + 0.5) + T * 0.1 - (1 - f) * T * 1.5; c.globalAlpha = f * 0.35; c.save(); c.globalCompositeOperation = 'lighter'; const g = c.createRadialGradient(cx, y, 0, cx, y, size * 0.9); g.addColorStop(0, P.rgba(col[i], 0.55)); g.addColorStop(1, P.rgba(col[i], 0)); c.fillStyle = g; c.fillRect(cx - size, y - size, size * 2, size * 2); c.restore(); c.globalAlpha = f; c.fillStyle = 'rgba(20,6,26,.8)'; c.fillText(ch, cx + size * 0.03, y + size * 0.045); c.fillStyle = col[i]; c.fillText(ch, cx, y); });
      c.globalAlpha = 1;
      // Pip at the bottom, still going
      const py = hz + (deep - 0.52) * T, beam = c.createRadialGradient(cx, py, 0, cx, py, T * 3); beam.addColorStop(0, 'rgba(255,232,160,.5)'); beam.addColorStop(1, 'rgba(255,232,160,0)'); c.save(); c.globalCompositeOperation = 'lighter'; c.fillStyle = beam; c.fillRect(cx - T * 3, py - T * 3, T * 6, T * 6); c.restore();
      c.save(); c.translate(cx, py); c.scale(T * 1.12, T * 1.12); const sc = DH.SCARVES.find((s) => s.id === o.scarf) || DH.SCARVES[0]; S.scarf(c, [0, 1, 2, 3, 4].map((j) => ({ x: -0.3 - j * 0.1, y: 0.06 - j * 0.055 + Math.sin(t * 5 + j) * 0.03 * j })), sc); S.pip(c, { t, face: 1, ang: Math.PI / 2, dig: true, g: 1, level: o.drill || 0, scarf: sc }); c.restore();
      for (let k = 0; k < 9; k++) { const f = (t * 1.7 + k / 9) % 1, a = -Math.PI / 2 + (hash(k, Math.floor(t * 1.7 + k / 9), 3) - 0.5) * 2.4; c.globalAlpha = 1 - f; P.box(c, cx + Math.cos(a) * f * T * 1.5, py + T * 0.55 + (Math.sin(a) * f * 1.5 + f * f * 1.6) * T, T * 0.1, T * 0.1, 0, ['#c79bd0', '#74303a', '#ffd9a8'][k % 3]); } c.globalAlpha = 1;
    }
  }
  DH.Title = Title;

  /* A small slab of one layer, for the map and the relic cards */
  DH.swatch = (L, cols, rows, T, plain) => {
    const cv = document.createElement('canvas'), sm = new Sample(cols, rows, -99, 0, 1); cv.width = cols * T; cv.height = rows * T;
    sm.only = L; sm.layerAt = () => L; if (plain) sm.get = () => C.DIRT; new P.Ground().paint(sm, cv.getContext('2d'), 0, 3, 0, 3, cols, rows + 3, T); return cv;
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
