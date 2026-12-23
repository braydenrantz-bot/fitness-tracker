/* The camera, the light and everything that flies about. Reads the game, never changes it. */
(function (root) {
  'use strict';
  const DH = root.DH, P = DH.Paint, S = DH.Scene;
  const { W, H, CX, LAYER, C, BIOMES, ORES } = DH, hash = DH.hash, TAU = Math.PI * 2;
  const { dot, oval, box, line, poly, rgba, mix, glint } = P;
  const N = 8, PAL = BIOMES.map((b) => b.pal); // chunk size in cells
  const clamp = DH.clamp, ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2), smooth = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
  const rnd = (a, b) => a + Math.random() * (b - a);
  const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, w); c.height = Math.max(1, h); return c; };

  /* Soft round sprites, one per colour */
  const sprites = {};
  const glow = (col) => {
    if (sprites[col]) return sprites[col];
    const cv = canvas(96, 96), c = cv.getContext('2d'), g = c.createRadialGradient(48, 48, 0, 48, 48, 48);
    g.addColorStop(0, rgba(col, 1)); g.addColorStop(0.25, rgba(col, 0.55)); g.addColorStop(0.6, rgba(col, 0.14)); g.addColorStop(1, rgba(col, 0));
    c.fillStyle = g; c.fillRect(0, 0, 96, 96); return (sprites[col] = cv);
  };
  let hole; // the shape cut out of the dark
  const lightHole = () => {
    if (hole) return hole;
    hole = canvas(128, 128); const c = hole.getContext('2d'), g = c.createRadialGradient(64, 64, 0, 64, 64, 64);
    for (let i = 0; i <= 10; i++) { const d = i / 10; g.addColorStop(d, 'rgba(0,0,0,' + (d < 0.45 ? 1 : 1 - smooth((d - 0.45) / 0.55)).toFixed(3) + ')'); }
    c.fillStyle = g; c.fillRect(0, 0, 128, 128); return hole;
  };
  const gems = [];
  const gem = (DH.gemSprite = (i) => { if (!gems[i]) { const cv = canvas(64, 64); P.gem(cv.getContext('2d'), i, 32, 32, 27, 0); gems[i] = cv; } return gems[i]; });

  class View {
    constructor(cv) {
      this.cv = cv; this.c = cv.getContext('2d', { alpha: false });
      this.mask = canvas(8, 8); this.mc = this.mask.getContext('2d');
      this.ground = new P.Ground(); this.chunks = new Map(); this.spare = [];
      this.parts = []; this.floats = []; this.fly = []; this.rings = []; this.flashes = []; this.ghosts = [];
      this.cam = { x: CX + 0.5, y: -2.6, v: 0 }; this.inset = { t: 0, r: 0, b: 0, l: 0 };
      this.t = 0; this.n = 0; this.shake = 0; this.stop = 0; this.hurtT = 0; this.ang = Math.PI / 2; this.amb = 0; this.dark = 1; this.fogMix = 0; this.reel = 0;
      this.scarf = null; this.rooms = new Map(); this.yardCv = null; this.haul = []; this.opt = { shake: true, calm: false }; this.rot = 0; this.end = null; this.title = 0; this.w = 0; this.h = 0;
    }
    resize(w, h, dpr) {
      this.dpr = dpr = Math.min(2, dpr || 1);
      const T = Math.round(clamp(Math.min(w / 8.5, h / 12.5), 34, 66) * dpr);
      this.w = Math.round(w * dpr); this.h = Math.round(h * dpr); this.cv.width = this.w; this.cv.height = this.h;
      if (T !== this.T) { this.T = T; this.wipe(); this.rooms.clear(); this.yardCv = null; }
    }
    wipe() { this.chunks.forEach((k) => this.spare.push(k.cv)); this.chunks.clear(); this.spare.length = Math.min(this.spare.length, 12); }
    reset() { this.wipe(); this.parts = []; this.floats = []; this.fly = []; this.rings = []; this.flashes = []; this.ghosts = []; this.scarf = null; this.rot = 0; this.end = null; this.dark = 1; this.snap = true; }

    /* ---------- Cached ground ---------- */
    touch(x, y) { // a cell changed: repaint it and its neighbours next frame
      for (let cy = Math.floor((y - 1) / N); cy <= Math.floor((y + 1) / N); cy++) for (let cx = Math.floor((x - 1) / N); cx <= Math.floor((x + 1) / N); cx++) {
        const k = this.chunks.get(cy * 100 + cx); if (!k) continue;
        const a = Math.max(x - 1, cx * N), b = Math.max(y - 1, cy * N), d = Math.min(x + 2, cx * N + N), e = Math.min(y + 2, cy * N + N);
        if (!k.dirty) k.dirty = [a, b, d, e]; else { const q = k.dirty; q[0] = Math.min(q[0], a); q[1] = Math.min(q[1], b); q[2] = Math.max(q[2], d); q[3] = Math.max(q[3], e); }
      }
    }
    chunk(w, cx, cy) {
      const key = cy * 100 + cx, T = this.T; let k = this.chunks.get(key);
      if (!k) {
        const cv = this.spare.pop() || canvas(N * T, N * T); if (cv.width !== N * T) { cv.width = cv.height = N * T; }
        k = { cv, c: cv.getContext('2d'), used: this.n, dirty: null }; this.chunks.set(key, k);
        this.ground.paint(w, k.c, cx * N, cy * N, cx * N, cy * N, cx * N + N, cy * N + N, T); this.made++;
      } else if (k.dirty) { const d = k.dirty; k.dirty = null; this.ground.paint(w, k.c, cx * N, cy * N, d[0], d[1], d[2], d[3], T); }
      k.used = this.n; return k;
    }
    trim(max) {
      if (this.chunks.size <= max) return;
      const old = [...this.chunks.entries()].sort((a, b) => a[1].used - b[1].used);
      for (let i = 0; i < old.length && this.chunks.size > max; i++) if (old[i][1].used < this.n) { this.chunks.delete(old[i][0]); if (this.spare.length < 12) this.spare.push(old[i][1].cv); }
    }

    /* ---------- Little things that fly ---------- */
    part(o) { if (this.parts.length < 280) this.parts.push(Object.assign({ vx: 0, vy: 0, g: 0, life: 0.6, t: 0, r: 0.06, col: '#fff', k: 'dot', a: 1, spin: rnd(-9, 9), rot: rnd(0, 6), drag: 0 }, o)); }
    burst(n, x, y, f) { if (this.opt.calm) n = Math.ceil(n * 0.4); for (let i = 0; i < n; i++) this.part(Object.assign({ x, y }, f(i))); }
    float(s, x, y, col, size) { this.floats = this.floats.filter((f) => f.t < 0.5 || Math.abs(f.y - y) > 0.2 || Math.abs(f.x - x) > 1); this.floats.push({ s, x, y, col: col || '#fff', size: size || 0.4, t: 0 }); if (this.floats.length > 9) this.floats.shift(); }
    ring(x, y, r, col, dur) { this.rings.push({ x, y, r, col, t: 0, dur: dur || 0.5 }); }
    flash(x, y, r, col, dur) { this.flashes.push({ x, y, r, col, t: 0, dur }); }
    kick(a) { if (this.opt.shake && !this.opt.calm) this.shake = Math.min(1.3, Math.max(this.shake, a)); }

    /* The game says what happened; this shows it */
    on(e, g) {
      const x = e.x + 0.5, y = e.y + 0.5, grav = e.y !== undefined ? DH.gravityAt(e.y) : 1;
      switch (e.type) {
        case 'break': {
          this.touch(e.x, e.y);
          const L = g.world.skin(clamp(e.x, 0, W - 1), clamp(e.y, 0, H - 1)), p = PAL[L], cols = e.t === C.ICE ? ['#d9f5ff', '#8fd0ee', '#fff'] : e.t === C.HARD || e.t === C.BOULDER || e.t === C.RIB ? [p.hard, p.hard2, p.rim] : e.t === C.OBSIDIAN ? ['#6b5a80', '#3a2c4a', '#c9b8e6'] : e.t === C.POT ? ['#e98458', '#ffe0bd', '#a84831'] : e.t === C.CHEST ? ['#a5642f', '#ffd23f', '#7c4620'] : [p.base, p.light, p.dark];
          this.burst(e.by === 'drill' ? 7 : 5, x, y, () => { const a = rnd(0, TAU), v = rnd(1, 4.2); return { x: x + rnd(-0.3, 0.3), y: y + rnd(-0.3, 0.3), vx: Math.cos(a) * v, vy: Math.sin(a) * v - 1.5 * grav, g: 15 * grav, life: rnd(0.35, 0.7), r: rnd(0.05, 0.12), col: cols[(Math.random() * cols.length) | 0], k: 'chip' }; });
          break;
        }
        case 'ore': { const o = ORES[e.i]; for (let k = 0; k < e.n; k++) this.fly.push({ i: e.i, x, y, vx: rnd(-1.4, 1.4), vy: -2.6 * grav, t: -k * 0.08, dust: e.dusted > k }); this.burst(4 + (e.i % 3) * 5, x, y, () => ({ vx: rnd(-3, 3), vy: rnd(-3, 3), life: rnd(0.25, 0.55), r: rnd(0.07, 0.16), col: Math.random() < 0.5 ? o.c3 : o.c1, k: 'glint', drag: 3 })); if (e.i % 3 === 2) { this.ring(x, y, 1.5, o.c1, 0.5); this.flash(x, y, 3, o.c1, 0.4); } if (e.n > 1) this.float('Double', x, y - 0.9 * grav, o.c3, 0.34); else if (e.dusted && !(this.t - this.fullT < 5)) { this.fullT = this.t; this.float('Bag full', x, y - 0.5 * grav, '#ffb27c', 0.32); } if (e.bonus && e.streak % 3 === 0) this.float('+' + DH.short(e.bonus), x, y - 0.55 * grav, '#ffe27a', 0.38); break; }
        case 'relic': this.ring(x, y, 2.4, '#ffd23f', 0.8); this.flash(x, y, 5, '#ffe08a', 0.9); this.burst(26, x, y, () => { const a = rnd(0, TAU), v = rnd(1, 6); return { vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: rnd(0.5, 1.1), r: rnd(0.08, 0.2), col: ['#ffd23f', '#ff5a4e', '#fff', '#8fe9ff'][(Math.random() * 4) | 0], k: Math.random() < 0.5 ? 'glint' : 'chip', drag: 2.4 }; }); break;
        case 'page': this.ring(x, y, 3, '#fffaf0', 0.9); this.flash(x, y, 5, '#fffaf0', 0.9); this.burst(16, x, y, () => ({ vx: rnd(-3, 3), vy: rnd(-4, 1), g: 2, life: rnd(0.7, 1.4), r: rnd(0.07, 0.13), col: '#fffaf0', k: 'chip', drag: 1.5 })); break;
        case 'glow': case 'moth': { const X = e.type === 'moth' ? e.x + 0.5 : x, Y = e.type === 'moth' ? e.y + 0.5 : y, col = PAL[DH.layerOf(Math.round(e.y))].glow; this.flash(X, Y, e.type === 'moth' ? 3 : 5.5, col, 0.7); this.ring(X, Y, 1.7, col, 0.45); this.float('+' + Math.round(e.s) + ' light', X, Y - 0.5 * grav, '#fff0a8', 0.38); this.burst(e.type === 'moth' ? 5 : 12, X, Y, () => ({ vx: rnd(-3, 3), vy: rnd(-3, 3), life: rnd(0.4, 0.8), r: rnd(0.05, 0.12), col, k: 'glint', drag: 3 })); break; }
        case 'coins': this.coins(x, y, 6); this.float('+' + DH.short(e.v), x, y - 0.4 * grav, '#ffe27a', 0.4); break;
        case 'chest': this.coins(x, y, 16); this.ring(x, y, 1.8, '#ffd23f', 0.5); this.flash(x, y, 3.4, '#ffd23f', 0.5); this.float('+' + DH.short(e.v), x, y - 0.4 * grav, '#ffe27a', 0.52); break;
        case 'gift': this.float(e.kind === 'bomb' ? '+1 bomb' : '+1 jar', x, y - 0.95 * grav, '#fff', 0.38); break;
        case 'sack': this.coins(x, y, 14); this.float('Sack back: +' + DH.short(e.v), x, y - 0.9 * grav, '#ffe27a', 0.42); break;
        case 'sold': this.float('Sold: +' + DH.short(e.sum.total), g.p.px + 0.5, g.p.py - 0.5, '#ffe27a', 0.46); break;
        case 'puff': this.burst(12, x, y, () => ({ vx: rnd(-2, 2), vy: rnd(-2, 2), life: rnd(0.5, 1), r: rnd(0.12, 0.28), col: '#d9b8e8', a: 0.6, drag: 3 })); break;
        case 'boom': this.boom(x, y, e.r, e.gas); break;
        case 'cool': this.touch(e.x, e.y); this.steam(x, y, 5); break;
        case 'shatter': this.kick(0.35); this.ring(x, y, 2.2, '#d9f5ff', 0.4); this.float(e.n + ' ice', x, y - 0.4 * grav, '#fff', 0.42); break;
        case 'jar': this.flash(g.p.px + 0.5, g.p.py + 0.5, 6, '#ffe08a', 0.9); this.burst(18, g.p.px + 0.5, g.p.py + 0.5, () => ({ vx: rnd(-4, 4), vy: rnd(-4, 4), life: rnd(0.6, 1.2), r: rnd(0.05, 0.1), col: '#fff0a8', k: 'glint', drag: 2.2 })); break;
        case 'hurt': if (e.d > 0) { this.hurtT = 0.5; this.kick(0.8); this.stop = 0.06; this.float('-' + Math.max(1, Math.round(e.d)) + ' light', g.p.px + 0.5, g.p.py - 0.4, '#ff9a8a', 0.44); } else this.float('Bonk', g.p.px + 0.5, g.p.py - 0.4, '#fff', 0.44); break;
        case 'land': this.dust(g.p.px + 0.5, g.p.py + 0.5 + 0.45 * grav, e.hard ? 9 : 5); if (e.hard) this.kick(0.25); break;
        case 'thud': this.dust(x, y + 0.45, 9); this.kick(clamp(0.5 - Math.hypot(x - g.p.px, y - g.p.py) * 0.04, 0, 0.5)); break;
        case 'crumble': this.burst(10, x, y, () => ({ vx: rnd(-3, 3), vy: rnd(-4, 0), g: 14, life: rnd(0.4, 0.7), r: rnd(0.08, 0.16), col: '#9a929c', k: 'chip' })); break;
        case 'dartHit': this.burst(4, x, y, () => ({ vx: rnd(-2, 2), vy: rnd(-2, 2), life: 0.3, r: 0.06, col: '#7fe0c8', k: 'chip' })); break;
        case 'slam': if (e.near < 7) { this.kick(clamp(0.4 - e.near * 0.05, 0, 0.4)); this.dust(x, y + e.len + 0.35, 5); } break;
        case 'critter': { const k = DH.CRITTERS[e.layer]; this.burst(12, x, y, () => ({ vx: rnd(-4, 4), vy: rnd(-4, 2), g: 9 * grav, life: rnd(0.35, 0.7), r: rnd(0.06, 0.13), col: Math.random() < 0.5 ? k.c1 : k.c2, k: 'chip' })); this.coins(x, y, 4); this.float((e.by === 'bonk' ? 'Bonk +' : '+') + DH.short(e.v), x, y - 0.5 * grav, '#ffe27a', 0.4); break; }
        case 'poof': this.burst(12, x, y, () => ({ vx: rnd(-3, 3), vy: rnd(-3, 3), life: 0.6, r: rnd(0.1, 0.2), col: '#6a5ad0', a: 0.6, drag: 3 })); break;
        case 'knock': this.kick(0.5 + e.n * 0.12); for (let k = 0; k < 3; k++) this.ring(x, y, 2 + k * 1.6, '#fffaf0', 0.5 + k * 0.18); break;
        case 'bump': this.burst(3, x, y, () => ({ vx: rnd(-2, 2), vy: rnd(-2, 2), life: 0.25, r: 0.08, col: '#fff', k: 'glint' })); break;
        case 'locked': this.kick(0.2); this.ring(x, y, 1.1, '#c9bfd6', 0.4); break;
        case 'hatch': this.touch(CX, e.k * LAYER); this.kick(0.4); this.dust(CX + 0.5, e.k * LAYER, 12); break;
        case 'depot': for (let j = (e.k - 1) * LAYER; j < e.k * LAYER; j += 2) this.touch(CX, j); this.ring(CX + 0.5, e.k * LAYER - 2, 6, '#ffe08a', 1); this.flash(CX + 0.5, e.k * LAYER - 2, 8, '#ffe08a', 1.2); break;
        case 'refill': this.ring(g.p.px + 0.5, g.p.py + 0.5, 1.8, '#ffe08a', 0.6); this.float('Lantern full', g.p.px + 0.5, g.p.py - 0.45, '#fff0a8', 0.42); break;
        case 'rush': this.kick(0.4); this.ring(g.p.px + 0.5, g.p.py + 0.5, 3, '#ffe14d', 0.5); this.flash(g.p.px + 0.5, g.p.py + 0.5, 6, '#ffb52e', 0.5); break;
        case 'home': this.wipeDeep(); this.haul = []; e.sum.items.slice(-4).forEach((i) => { for (let k = 0; k < Math.min(4, i.n) && this.haul.length < 10; k++) this.haul.push(i.ore); }); this.dust(CX + 0.5, 0, 6); break;
        case 'bottom': this.touch(e.x, e.y); this.flash(x, y, 14, '#fffaf0', 1.6); this.kick(1); this.end = { x: e.x, t: 0, kind: null, beat: 0, sky: 4 }; break;
        default:
      }
    }
    wipeDeep() { for (const [key, k] of this.chunks) if (key >= 200) { this.chunks.delete(key); if (this.spare.length < 12) this.spare.push(k.cv); } }
    coins(x, y, n) { this.burst(n, x, y, () => ({ vx: rnd(-3.4, 3.4), vy: rnd(-6.5, -2), g: 16, life: rnd(0.45, 0.8), r: rnd(0.08, 0.13), col: '#ffd23f', k: 'coin' })); }
    dust(x, y, n) { this.burst(n, x, y, () => ({ x: x + rnd(-0.4, 0.4), vx: rnd(-2, 2), vy: rnd(-1.2, 0.2), life: rnd(0.35, 0.7), r: rnd(0.09, 0.2), col: '#e8d6c0', a: 0.4, drag: 3 })); }
    steam(x, y, n) { this.burst(n, x, y, () => ({ vx: rnd(-1, 1), vy: rnd(-2.6, -0.8), life: rnd(0.6, 1.1), r: rnd(0.14, 0.3), col: '#ffffff', a: 0.4, drag: 1.5 })); }
    boom(x, y, r, gas) {
      this.kick(0.95); this.stop = 0.05; this.flash(x, y, r * 2.8, gas ? '#e7ff8a' : '#ffd27a', 0.45); this.ring(x, y, r * 1.25, '#fff3c4', 0.35); this.ring(x, y, r * 0.9, gas ? '#e7ff5a' : '#ff8a3c', 0.5);
      this.burst(26, x, y, () => { const a = rnd(0, TAU), v = rnd(2, 9); return { vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: rnd(0.3, 0.75), r: rnd(0.12, 0.34), col: [gas ? '#e7ff8a' : '#ffd76a', '#ff8a3c', '#5c4666', '#fff3c4'][(Math.random() * 4) | 0], a: 0.9, drag: 4 }; });
    }

    /* ---------- One frame ---------- */
    where(g) { // Pip's centre, wherever the winch has got to
      const p = g.p, tr = g.travel;
      if (g.mode === 'travel' && tr) { const f = clamp(tr.t / tr.dur, 0, 1), y = tr.y0 + (tr.y1 - tr.y0) * ease(f), x = tr.kind === 'winch' ? p.x + (CX - p.x) * ease(clamp(f * 2.4, 0, 1)) : CX; return { x: x + 0.5, y: y + 0.5 }; }
      return { x: p.px + 0.5, y: p.py + 0.5 };
    }
    draw(g, dt) {
      const c = this.c, T = this.T, w = this.w, h = this.h, p = g.p;
      this.t += dt; this.n++; this.made = 0; this.hot = [];
      if (this.stop > 0) this.stop -= dt;
      const pos = this.where(g), home = g.mode === 'home', cam = this.cam, d = this.dpr;
      const fx = (w + (this.inset.l - this.inset.r) * d) / 2, fy = (h + (this.inset.t - this.inset.b) * d) / 2;
      this.fx = fx; this.fy = fy;

      // camera
      const grav = DH.gravityAt(p.y), vw = w / T;
      let tx = pos.x, ty = pos.y + (g.mode === 'dive' ? 0.9 * grav + (p.dir === 3 ? 0.7 : p.dir === 1 ? -0.7 : 0) : 0);
      if (home) { tx = CX - 0.1; ty = -1.55; }
      if (this.end) { tx = pos.x + (vw < 14 ? 1.9 : 0); ty = H + 1.35; }
      if (w - (this.inset.l + this.inset.r) * d < (W + 1) * T && !home) tx = clamp(tx, fx / T - 0.6, W + 0.6 - (w - fx) / T);
      const k = this.snap ? 1 : 1 - Math.exp(-dt * (g.mode === 'travel' ? 14 : this.end ? 2.2 : home ? 5 : 7 + (p.falling ? 6 : 0)));
      const oldY = cam.y;
      if (g.mode === 'travel' && g.travel) { // the lift outruns any smoothing, so lock on after a quarter of a second
        if (this.ride !== g.travel) { this.ride = g.travel; this.rideX = cam.x - tx; this.rideY = cam.y - ty; }
        const b = 1 - smooth(g.travel.t / 0.28); cam.x = tx + this.rideX * b; cam.y = ty + this.rideY * b;
      } else { this.ride = null; cam.x += (tx - cam.x) * k; cam.y += (ty - cam.y) * k; }
      cam.v = this.snap ? 0 : cam.v * 0.7 + 0.3 * Math.abs(cam.y - oldY) / Math.max(dt, 0.004);
      if (this.snap) { this.snap = false; this.scarf = null; }
      let sx = 0, sy = 0;
      if (this.shake > 0.01) { sx = Math.sin(this.t * 83) * this.shake * T * 0.1; sy = Math.sin(this.t * 71 + 1) * this.shake * T * 0.1; this.shake *= Math.exp(-dt * 8); } else this.shake = 0;
      const ox = Math.round(fx - cam.x * T + sx), oy = Math.round(fy - cam.y * T + sy);
      this.ox = ox; this.oy = oy;

      // the ending turns the world over
      if (this.end) { this.end.t += dt; this.rot = this.opt.calm ? (this.end.t > 1.1 ? Math.PI : 0) : Math.PI * smooth((this.end.t - 1.1) / 3); }
      const spin = this.rot > 0.0005, R = spin ? Math.hypot(w, h) / 2 / T + 1 : 0;
      const x0 = spin ? Math.floor(cam.x - R) : Math.floor(-ox / T), x1 = spin ? Math.ceil(cam.x + R) : Math.ceil((w - ox) / T), y0 = spin ? Math.floor(cam.y - R) : Math.floor(-oy / T), y1 = spin ? Math.ceil(cam.y + R) : Math.ceil((h - oy) / T);
      this.box = { x0, x1, y0, y1 };

      c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
      const L = DH.layerOf(clamp(Math.floor(cam.y), 0, H - 1));
      c.fillStyle = PAL[L].back2; c.fillRect(0, 0, w, h);
      if (spin) { c.translate(fx, fy); c.rotate(this.rot); c.translate(-fx, -fy); }

      if (y0 < 0) this.garden(c, g, home);
      if (y1 > 798) this.deepSky(c, y0, y1, x0, x1);
      if (y1 > H - 1) this.otherSide(c, g);

      // ground
      const fast = g.mode === 'travel' && cam.v > 30;
      if (fast) this.streaks(c, g, x0, y0, x1, y1);
      else {
        const e = spin ? 1 : 0;
        for (let cy = Math.max(-1, Math.floor(y0 / N)); cy <= Math.min(125, Math.floor((y1 - 1) / N)); cy++) for (let cx = Math.floor(x0 / N); cx <= Math.floor((x1 - 1) / N); cx++) c.drawImage(this.chunk(g.world, cx, cy).cv, cx * N * T + ox, cy * N * T + oy, N * T + e, N * T + e);
        this.ahead(g, x0, x1, y0, y1);
      }
      this.trim(Math.max(18, Math.ceil(w / T / N + 1) * Math.ceil(h / T / N + 1) + 8));

      // things in the ground, in metres
      c.save(); c.translate(ox, oy); c.scale(T, T);
      if (!fast) { this.fittings(c, g, x0, y0, x1, y1); this.movers(c, g, x0, y0, x1, y1); }
      this.cracks(c, g);
      this.creatures(c, g, x0, y0, x1, y1);
      this.hero(c, g, pos, dt, home);
      this.weather(g, dt, pos);
      this.bits(c, g, dt, pos);
      c.restore();

      if (!home) this.light(c, g, pos, dt, y0, y1);
      this.over(c, g, dt, pos, spin);
      c.setTransform(1, 0, 0, 1, 0, 0);
    }
    /* Paint one chunk early, in the direction Pip is heading */
    ahead(g, x0, x1, y0, y1) {
      if (this.made || g.mode !== 'dive') return;
      const w = g.world, d = g.p.dir, L = Math.floor(x0 / N), R = Math.floor((x1 - 1) / N), U = Math.floor(y0 / N), D = Math.floor((y1 - 1) / N), has = (x, y) => this.chunks.has(y * 100 + x);
      if (d === 3 && y1 % N > 2 && D < 124) { for (let x = L; x <= R; x++) if (!has(x, D + 1)) { this.chunk(w, x, D + 1); return; } }
      if (d === 1 && U > 0) { for (let x = L; x <= R; x++) if (!has(x, U - 1)) { this.chunk(w, x, U - 1); return; } }
      if (d === 2 || d === 4) for (let y = Math.max(0, U); y <= Math.min(124, D); y++) { const x = d === 2 ? R + 1 : L - 1; if (!has(x, y)) { this.chunk(w, x, y); return; } }
    }
    streaks(c, g, x0, y0, x1, y1) { // too fast to see detail: your whole hole goes by
      const T = this.T, ox = this.ox, oy = this.oy, w = g.world;
      for (let y = Math.max(0, y0); y < Math.min(H, y1); y++) {
        const p = PAL[DH.layerOf(y)], Y = y * T + oy; c.fillStyle = hash(y, 1, 77) < 0.3 ? p.dark : hash(y, 1, 77) > 0.8 ? p.light : p.base; c.fillRect(0, Y, this.w, T + 1);
        for (let x = Math.max(0, x0); x < Math.min(W, x1); x++) { const t = w.get(x, y); if (t === C.EMPTY) { c.fillStyle = p.back; c.fillRect(x * T + ox, Y, T + 1, T + 1); } else if (DH.isOre(t)) { c.fillStyle = ORES[t - C.ORE].c1; c.fillRect((x + 0.3) * T + ox, Y - T * 0.2, T * 0.4, T * 1.4); } }
      }
      c.fillStyle = 'rgba(255,255,255,.13)'; for (let k = 0; k < 14; k++) { const x = hash(k, this.n >> 1, 5) * this.w; c.fillRect(x, hash(k, this.n >> 1, 6) * this.h - T * 2, 0.05 * T, T * 5); }
    }

    /* ---------- Sky, both of them ---------- */
    sky() { return this.end ? this.end.sky : this.skyI || 0; }
    garden(c, g, home) {
      const T = this.T, hz = this.oy, i = this.sky();
      if (hz <= 0) return;
      c.save(); c.beginPath(); c.rect(0, 0, this.w, hz + 2); c.clip(); S.sky(c, this.w, this.h, hz, T, i, this.t, this.cam.x * T); c.restore();
      this.streetAt(c, i, this.ox, hz);
      c.save(); c.translate(this.ox, hz); c.scale(T, T); S.yard(c, this.t, i, { haul: this.haul, crate: this.crate, bare: this.bare, reel: this.reel, rope: g.mode === 'travel' && g.travel && g.travel.kind === 'winch' }); c.restore();
      if (home) this.reel *= 0.98;
    }
    streetAt(c, i, ox, hz) {
      const T = this.T, st = S.STREET;
      if (!this.yardCv || this.yardI !== i) { this.yardCv = this.yardCv || canvas(st.w * T, st.h * T); const q = this.yardCv.getContext('2d'); q.setTransform(1, 0, 0, 1, 0, 0); q.clearRect(0, 0, st.w * T, st.h * T); q.scale(T, T); S.street(q, i); this.yardI = i; }
      c.drawImage(this.yardCv, st.x0 * T + ox, hz - st.h * T);
    }
    deepSky(c, y0, y1, x0, x1) { // the Night Below and the Underside have no back wall
      const T = this.T, ox = this.ox, oy = this.oy, w = this.w, a = Math.max(y0, 800), b = Math.min(y1, H);
      if (b <= a) return;
      const Y = (y) => y * T + oy, X0 = Math.min(0, x0 * T + ox), X1 = Math.max(w, x1 * T + ox);
      const band = (ya, yb, top, bot) => { ya = Math.max(ya, a); yb = Math.min(yb, b); if (yb <= ya) return; const gr = c.createLinearGradient(0, Y(ya), 0, Y(yb)); gr.addColorStop(0, top); gr.addColorStop(1, bot); c.fillStyle = gr; c.fillRect(X0, Y(ya), X1 - X0, (yb - ya) * T + 1); };
      band(800, 901, '#0a0b2c', '#191a52'); band(901, 960, '#a9dcec', '#c3e8ec'); band(960, H, '#c3e8ec', '#ffe2cf');
      for (let k = 0; k < 46; k++) { const f = 0.55 + hash(k, 1, 31) * 0.3, sp = (h2) => ((h2 % 1) + 1) % 1, x = sp(hash(k, 2, 31) - this.cam.x * T * f / w * 0.4) * w, y = sp(hash(k, 3, 31) - this.cam.y * T * f / this.h * 0.4) * this.h, yy = (y - oy) / T; if (yy < a || yy > b) continue; if (yy < 900) { c.globalAlpha = 0.35 + 0.5 * Math.abs(Math.sin(this.t * (0.6 + f) + k)); if (k % 9 === 0) glint(c, x, y, 0.15 * T, '#fff6c2'); else dot(c, x, y, (0.016 + (k % 4) * 0.008) * T, '#dfe4ff'); } else if (k % 5 === 0) { c.globalAlpha = 0.75; c.fillStyle = '#fff'; const q = (0.7 + f) * T; c.beginPath(); c.roundRect(x, y, q, q * 0.2, q * 0.1); c.roundRect(x + q * 0.2, y + q * 0.08, q * 0.5, q * 0.22, q * 0.1); c.fill(); } } c.globalAlpha = 1;
    }
    otherSide(c, g) { // past the last block there is sky, the right way up for somebody else
      const T = this.T, hz = H * T + this.oy, e = this.end, reach = Math.hypot(this.w, this.h);
      c.save(); c.translate(this.fx, hz); c.rotate(Math.PI); c.beginPath(); c.rect(-reach, -reach, reach * 2, reach); c.clip(); c.translate(-reach, -reach);
      S.sky(c, reach * 2, reach, reach, T, e ? e.sky : 3, this.t, this.cam.x * T); c.restore(); // it is last night down there
      if (!e) return;
      const f = smooth((e.t - 0.6) / 1.4); c.save(); c.globalAlpha = f; c.translate((e.x + 0.5) * T + this.ox, hz); c.rotate(Math.PI); c.translate(-(CX + 0.5) * T, 0);
      this.streetAt(c, e.sky, 0, 0); c.scale(T, T); S.yard(c, this.t, e.sky, { crate: e.crate, haul: [], rope: true }); c.restore();
    }

    /* ---------- Fixed things: shaft, depots, landmarks ---------- */
    fittings(c, g, x0, y0, x1, y1) {
      const deep = g.depots * LAYER, w = g.world;
      if (deep && y0 < deep && x0 <= CX && x1 >= CX) {
        const a = Math.max(0, y0), b = Math.min(deep, y1); c.fillStyle = 'rgba(214,190,150,.42)'; c.fillRect(CX + 0.16, a, 0.05, b - a); c.fillRect(CX + 0.79, a, 0.05, b - a);
        for (let y = Math.ceil(a * 2) / 2; y < b; y += 0.5) c.fillRect(CX + 0.16, y, 0.68, 0.05);
        for (let y = Math.max(5, Math.floor((a - 5) / 10) * 10 + 5); y < b; y += 10) if (!g.depotAt(CX, y) && y % LAYER) { box(c, CX + 0.4, y + 0.02, 0.2, 0.09, 0.02, '#4a2c52'); box(c, CX + 0.42, y + 0.1, 0.16, 0.17, 0.05, '#fff0a8'); }
      }
      for (let k = Math.max(1, Math.floor(y0 / LAYER)); k <= 9 && k * LAYER - 5 < y1; k++) if (k * LAYER > y0 && x1 > CX - 4 && x0 < CX + 5) { c.save(); c.translate(CX - 3, k * LAYER - 4); S.depot(c, k, this.t, k <= g.depots, g.crew[k] || 0, g.up.tube); c.restore(); }
      for (const m of w.landmarks) if (m && m.y0 < y1 && m.y0 + m.h > y0 && m.x0 < x1 && m.x0 + m.w > x0) {
        let r = this.rooms.get(m.layer);
        if (!r) { r = canvas(m.w * this.T, m.h * this.T); const q = r.getContext('2d'); q.beginPath(); q.rect(0, 0, r.width, r.height); q.clip(); q.scale(this.T, this.T); S.landmark(q, m.layer); this.rooms.set(m.layer, r); if (this.rooms.size > 2) this.rooms.delete(this.rooms.keys().next().value); }
        c.drawImage(r, m.x0, m.y0, m.w, m.h); c.save(); c.translate(m.x0, m.y0); S.landmarkLive(c, m.layer, this.t); c.restore();
        const p = w.pagePos[m.layer]; if (w.get(p.x, p.y) === C.PAGE + m.layer) { const y = p.y + 0.5 + (m.layer === 6 ? -0.75 : 0) + Math.sin(this.t * 2) * 0.05; c.globalAlpha = 0.5; c.drawImage(glow('#fffaf0'), p.x - 0.7, y - 1.2, 2.4, 2.4); c.globalAlpha = 1; P.page(c, p.x + 0.5, y, 0.82, this.t); }
      }
      if (g.sack && g.sack.y >= y0 && g.sack.y < y1) { c.save(); c.translate(g.sack.x + 0.5, g.sack.y + 0.5); S.sack(c, this.t); c.restore(); }
    }
    /* Boulders, lava, presses, statues: anything the painter leaves out because it moves */
    movers(c, g, x0, y0, x1, y1) {
      const w = g.world, t = this.t;
      for (let y = Math.max(0, y0); y < Math.min(H, y1); y++) for (let x = Math.max(0, x0); x < Math.min(W, x1); x++) {
        const k = w.cells[y * W + x]; if ((k < C.BOULDER || k > C.STATUE_L) && k !== C.RIB) continue;
        if (k === C.BOULDER) { const wob = g.wobble.has(y * W + x) ? Math.sin(t * 55) * 0.05 : 0; P.boulder(c, x + 0.5 + wob, y + 0.5, 1, DH.layerOf(y), x, y); }
        else if (k === C.RIB) P.rib(c, x + 0.5 + (g.wobble.has(y * W + x) ? Math.sin(t * 60) * 0.07 : 0), y, x);
        else if (k === C.LAVA) {
          this.hot.push([x + 0.5, y + 0.5, '#ff8a3c', 1.7]); const top = w.get(x, y - 1) !== C.LAVA; c.fillStyle = '#ff5a24'; c.fillRect(x - 0.005, y + (top ? 0.14 : 0), 1.01, top ? 0.87 : 1.01);
          c.fillStyle = '#ff8a2e'; for (let j = 0; j < 2; j++) { const q = (t * 0.3 + hash(x, y, j)) % 1; c.globalAlpha = 1 - q; dot(c, x + 0.2 + hash(x, y, j + 4) * 0.6, y + 0.8 - q * 0.5, 0.08 + q * 0.09, '#ffb04a'); } c.globalAlpha = 1;
          if (top) { c.beginPath(); c.moveTo(x, y + 0.34); for (let j = 0; j <= 4; j++) c.lineTo(x + j / 4, y + 0.14 + Math.sin(t * 2.4 + (x + j / 4) * 3) * 0.045); c.lineTo(x + 1, y + 0.34); c.closePath(); c.fillStyle = '#ffd76a'; c.fill(); }
        } else if (k === C.CRUSHER) { const s = g.press(x, y); c.save(); c.translate(x + 0.5, y + 1); S.pressHead(c, s.ext, s.shake, t); c.restore(); }
        else if (k === C.GLOW) this.hot.push([x + 0.5, y + 0.5, PAL[DH.layerOf(y)].glow, 1.55 + Math.sin(t * 2 + x) * 0.12]);
        else if (k === C.STATUE_R || k === C.STATUE_L) {
          const s = g.statues.get(y * W + x), f = k === C.STATUE_R ? 1 : -1; dot(c, x + 0.5 + f * 0.17, y + 0.385, 0.05, s && s.aim ? '#ff5a4e' : '#7fe0c8');
          if (s && s.aim) { let n = x + f; while (n > x0 && n < x1 && w.get(n, y) === C.EMPTY) n += f; c.globalAlpha = 0.3 + s.aim * 0.7; c.fillStyle = '#ff5a4e'; const a = Math.min(x + 0.5 + f * 0.5, n + (f < 0 ? 1 : 0)), b = Math.max(x + 0.5 + f * 0.5, n + (f < 0 ? 1 : 0)); c.fillRect(a, y + 0.47, b - a, 0.03 + s.aim * 0.05); c.globalAlpha = 1; this.hot.push([x + 0.5, y + 0.5, '#ff5a4e', 1.2]); }
        }
      }
      g.fallers.forEach((f) => { if (f.rib) P.rib(c, f.x + 0.5, f.y, f.x); else P.boulder(c, f.x + 0.5, f.y + 0.5, 1, DH.layerOf(clamp(Math.round(f.y), 0, H - 1)), f.x, 7); });
    }
    cracks(c, g) {
      const draw = (x, y, k) => { c.lineCap = 'round'; c.lineJoin = 'round'; for (let i = 0; i < 5; i++) { const a = i * 1.256 + hash(x, y, i) * 0.9, n = (0.12 + 0.42 * k) * (0.7 + hash(x, y, i + 9) * 0.5), m = a + (hash(x, y, i + 20) - 0.5) * 1.1; line(c, [x + 0.5, y + 0.5, x + 0.5 + Math.cos(a) * n * 0.55, y + 0.5 + Math.sin(a) * n * 0.55, x + 0.5 + Math.cos(m) * n, y + 0.5 + Math.sin(m) * n], 0.02 + 0.035 * k, 'rgba(24,10,28,.72)'); } };
      let n = 0; for (const [i, k] of g.dmg) { const x = i % W, y = (i / W) | 0; if (k > 0.06 && y >= this.box.y0 && y <= this.box.y1 && g.world.get(x, y) !== C.EMPTY && n++ < 24) draw(x, y, k); }
      const d = g.p.dig; if (d && g.world.get(d.x, d.y) === C.LAST) draw(d.x, d.y, d.k);
      if (d && Math.random() < 0.55) { const p = PAL[g.world.skin(d.x, d.y)], hard = g.world.get(d.x, d.y), sp = hard === C.HARD || hard === C.OBSIDIAN || hard === C.BRICK || hard === C.CRUSHER; const ex = (d.x + g.p.x) / 2 + 0.5, ey = (d.y + g.p.y) / 2 + 0.5, bx = g.p.x - d.x, by = g.p.y - d.y; this.part({ x: ex, y: ey, vx: bx * rnd(0.5, 3) + rnd(-2, 2), vy: by * rnd(0.5, 3) + rnd(-2.6, 0.6), g: 12 * DH.gravityAt(d.y), life: rnd(0.2, 0.45), r: rnd(0.03, 0.08), col: sp ? '#ffe9a0' : Math.random() < 0.5 ? p.light : p.dark, k: sp ? 'glint' : 'chip' }); }
    }

    creatures(c, g, x0, y0, x1, y1) {
      const seen = (e, m) => e.x > x0 - m && e.x < x1 + m && e.y > y0 - m && e.y < y1 + m;
      g.critters.forEach((q) => {
        if (q.dead || !seen(q, 1)) return;
        const gr = DH.gravityAt(q.y); c.save(); c.translate(q.x + 0.5, q.y + 0.5);
        if (q.kind === 'moth') { S.moth(c, q.t, PAL[q.layer].glow); this.hot.push([q.x + 0.5, q.y + 0.5, PAL[q.layer].glow, 1.15]); }
        else if (q.kind === 'gloam') { S.gloam(c, q.t, q.flash > 0); this.hot.push([q.x + 0.5, q.y + 0.5, '#7a5af0', 0.9]); }
        else { if (gr < 0) c.scale(1, -1); if (q.stun > 0) c.translate(Math.sin(this.t * 60) * 0.03, 0); S.critter(c, q.layer, q.t, q.dir, q.flash > 0); if (q.layer === 6) this.hot.push([q.x + 0.5, q.y + 0.5, '#ff8a3c', 1.2]); if (q.hp < q.full) { box(c, -0.32, -0.6, 0.64, 0.09, 0.045, 'rgba(20,8,24,.7)'); box(c, -0.3, -0.58, 0.6 * clamp(q.hp / q.full, 0, 1), 0.05, 0.025, '#ff5a4e'); } }
        c.restore();
      });
      g.clouds.forEach((q) => { const f = Math.min(1, q.t) * Math.min(1, (q.full - q.t) * 4); for (let i = 0; i < 9; i++) { const a = i * 0.7 + this.t * (0.2 + (i % 3) * 0.1), d = q.r * (0.25 + 0.55 * hash(i, 1, 3)); c.globalAlpha = 0.27 * f; dot(c, q.x + 0.5 + Math.cos(a) * d, q.y + 0.5 + Math.sin(a) * d, q.r * (0.32 + hash(i, 2, 3) * 0.25), i & 1 ? '#d9b8e8' : '#b98ad0'); } c.globalAlpha = 1; });
      g.fuses.forEach((q) => { const f = 0.5 + 0.5 * Math.sin(this.t * 45); c.globalAlpha = 0.35 + 0.4 * f; dot(c, q.x + 0.5, q.y + 0.5, 0.4 + 0.12 * f, '#e7ff5a'); c.globalAlpha = 0.25; dot(c, q.x + 0.5, q.y + 0.5, q.r, '#e7ff5a'); c.globalAlpha = 1; this.hot.push([q.x + 0.5, q.y + 0.5, '#e7ff5a', 2.4]); });
      g.live.forEach((q) => { c.globalAlpha = 0.16; dot(c, q.x + 0.5, q.y + 0.5, q.r, '#ff8a3c'); c.globalAlpha = 1; c.save(); c.translate(q.x + 0.5, q.y + 0.5); S.bomb(c, this.t, q.t); c.restore(); this.hot.push([q.x + 0.5, q.y + 0.5, '#ffb52e', 1.7]); if (Math.random() < 0.6) this.part({ x: q.x + 0.63, y: q.y + 0.1, vx: rnd(-2, 2), vy: rnd(-3, 0), g: 8, life: 0.3, r: 0.06, col: '#ffd76a', k: 'glint' }); });
      g.darts.forEach((q) => { c.save(); c.translate(q.x + 0.5, q.y + 0.5); S.dart(c, q.d); c.restore(); });
    }

    /* ---------- Pip ---------- */
    hero(c, g, pos, dt, home) {
      const p = g.p, e = this.end, dive = g.mode === 'dive', grav = e ? -1 : dive || g.mode === 'out' ? DH.gravityAt(p.y) : 1;
      let { x, y } = pos;
      if (e) { const f = smooth((e.t - 0.2) / 1.2); y = pos.y + (H + 0.5 - pos.y) * f; const go = smooth((e.t - 3.6) / 1.2); x = pos.x + 2.05 * go; if (e.kind) x = pos.x + 2.05; }
      const face = e ? (e.t > 3.6 && e.t < 4.8 ? 1 : -1) : p.face;
      const want = [Math.PI / 2, -Math.PI / 2, 0, Math.PI / 2, Math.PI][home || e ? (face > 0 ? 2 : 4) : p.dir] ; let da = want - this.ang; while (da > Math.PI) da -= TAU; while (da < -Math.PI) da += TAU; this.ang += da * Math.min(1, dt * 18);
      const solid = (a, b) => g.solid(a, b) && b >= 0, floor = dive && solid(p.x, p.y + grav);
      const cling = dive && !floor && !p.falling && !p.moving && p.y >= 0 && !g.isShaft(p.x, p.y) ? (solid(p.x + 1, p.y) ? 1 : solid(p.x - 1, p.y) ? -1 : 0) : 0;
      const o = { t: this.t, face, ang: this.ang, dig: dive && !!(p.dig || p.hit), walk: (dive && p.moving && !p.falling) || (e && e.t > 3.6 && e.t < 4.8), fall: dive && p.falling, cling, hurt: g.iT > 0.6, level: g.up.drill, scarf: DH.SCARVES.find((s) => s.id === g.scarf) || DH.SCARVES[0], g: grav, noDrill: this.noDrill || (e && e.crate), dim: dive && g.light < g.maxLight() * 0.18, wave: home && (this.t % 9) > 7.8, look: Math.sin(this.t * 0.6) };
      if (this.hidePip) return;
      this.trail(c, x, y, face, grav, o.scarf, dt);
      if (g.rushT > 0 && dive) { this.ghosts.push({ x, y, face, a: 0.4 }); if (this.ghosts.length > 5) this.ghosts.shift(); this.ghosts.forEach((q, i) => { c.globalAlpha = 0.08 + i * 0.05; c.drawImage(glow('#ffb52e'), q.x - 0.8, q.y - 0.8, 1.6, 1.6); }); c.globalAlpha = 1; } else this.ghosts.length = 0;
      if (g.mode === 'travel' && g.travel) { c.save(); c.translate(x, y); if (g.travel.kind === 'lift') S.cage(c, this.t); else line(c, [0, -this.h / this.T - 2, 0, -0.45], 0.045, '#d9b98c'); c.restore(); this.reel += dt * 14; }
      const q = g.iT > 0 && g.iT < 1 && ((this.t * 14) | 0) % 2; if (q) c.globalAlpha = 0.45;
      c.save(); c.translate(x, y); if (g.mode === 'travel' && g.travel.kind === 'winch') c.rotate(Math.sin(this.t * 9) * 0.1); S.pip(c, o); c.restore(); c.globalAlpha = 1;
    }
    trail(c, x, y, face, grav, col, dt) {
      const ax = x - face * 0.3, ay = y + 0.08 * grav, n = 6, len = 0.125; let q = this.scarf;
      if (!q || Math.hypot(q[0].x - ax, q[0].y - ay) > 2.5) q = this.scarf = Array.from({ length: n }, (_, i) => ({ x: ax - face * i * len, y: ay, ox: ax - face * i * len, oy: ay }));
      const f = clamp(dt * 60, 0.2, 2); q[0].x = ax; q[0].y = ay;
      for (let i = 1; i < n; i++) { const s = q[i], vx = (s.x - s.ox) * 0.86, vy = (s.y - s.oy) * 0.86; s.ox = s.x; s.oy = s.y; s.x += vx + (-face * 0.0035 + Math.sin(this.t * 3 + i) * 0.0016) * f; s.y += vy + (0.0065 * grav + Math.cos(this.t * 4 + i) * 0.0013) * f; }
      for (let k = 0; k < 3; k++) for (let i = 1; i < n; i++) { const a = q[i - 1], b = q[i], dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1e-4, m = (d - len) / d; b.x -= dx * m; b.y -= dy * m; }
      S.scarf(c, q, col);
    }

    /* ---------- Air ---------- */
    weather(g, dt, pos) {
      if (g.mode !== 'dive' || pos.y < 2 || this.opt.calm) return;
      this.amb -= dt; if (this.amb > 0) return; this.amb = 0.11;
      const L = DH.layerOf(pos.y), x = pos.x + rnd(-6, 6), y = pos.y + rnd(-7, 7); if (g.world.get(Math.floor(x), Math.floor(y)) !== C.EMPTY) return;
      const o = [{ col: '#ffe9c0', vy: 0.12, r: 0.025 }, { col: '#ffd0ab', vy: 0.25, r: 0.03 }, { col: '#5ff2d6', vy: -0.35, r: 0.035, k: 'glint' }, { col: '#efe6cd', vy: 0.15, r: 0.025 }, { col: '#ffffff', vy: 0.8, r: 0.04 }, { col: '#7fe0c8', vy: -0.2, r: 0.03 }, { col: '#ff9a4a', vy: -1.1, r: 0.035 }, { col: '#ffd98a', vy: 0.2, r: 0.025 }, { col: '#fff6c2', vy: 0, r: 0.08, k: 'glint' }, { col: '#ffb8c8', vy: -0.5, r: 0.05, k: 'chip' }][L];
      this.part(Object.assign({ x, y, vx: rnd(-0.2, 0.2), life: rnd(1.4, 2.6), a: 0.75, spin: 1 }, o));
    }
    bits(c, g, dt, pos) {
      const move = this.stop > 0 ? 0 : dt; let n = 0;
      for (let i = 0; i < this.parts.length; i++) {
        const q = this.parts[i]; q.t += move; if (q.t >= q.life) continue; this.parts[n++] = q;
        q.vy += q.g * move; if (q.drag) { const f = Math.exp(-q.drag * move); q.vx *= f; q.vy *= f; } q.x += q.vx * move; q.y += q.vy * move; q.rot += q.spin * move;
        const f = 1 - q.t / q.life, r = q.r * (q.k === 'dot' ? 0.6 + 0.8 * (1 - f) : 0.4 + 0.6 * f); c.globalAlpha = q.a * Math.min(1, f * 2.5) * Math.min(1, q.t * 12 + 0.3);
        if (q.k === 'chip') { c.save(); c.translate(q.x, q.y); c.rotate(q.rot); c.fillStyle = q.col; c.fillRect(-r, -r * 0.7, r * 2, r * 1.4); c.restore(); }
        else if (q.k === 'glint') glint(c, q.x, q.y, r * 1.6, q.col);
        else if (q.k === 'coin') { oval(c, q.x, q.y, r * Math.abs(Math.cos(q.rot)) + 0.012, r, 0, '#ffd23f'); }
        else dot(c, q.x, q.y, r, q.col);
      }
      this.parts.length = n; c.globalAlpha = 1;
      this.rings = this.rings.filter((q) => (q.t += dt) < q.dur); this.rings.forEach((q) => { const f = q.t / q.dur; c.globalAlpha = (1 - f) * 0.9; c.beginPath(); c.arc(q.x, q.y, q.r * (1 - Math.pow(1 - f, 3)), 0, TAU); c.lineWidth = 0.16 * (1 - f) + 0.01; c.strokeStyle = q.col; c.stroke(); }); c.globalAlpha = 1;
      this.fly = this.fly.filter((q) => { q.t += dt; if (q.t < 0) return true; const f = clamp((q.t - 0.16) / 0.26, 0, 1); q.x += q.vx * dt; q.y += q.vy * dt; q.vx *= 0.92; q.vy *= 0.88; const x = q.x + (pos.x - q.x) * f * f, y = q.y + (pos.y - q.y) * f * f, s = (0.62 + 0.25 * Math.sin(Math.min(1, q.t / 0.16) * Math.PI)) * (1 - f * 0.55); if (q.dust) c.globalAlpha = 1 - f; c.drawImage(gem(q.i), x - s / 2, y - s / 2, s, s); c.globalAlpha = 1; if (f >= 1) { this.got = (this.got || 0) + 1; return false; } return true; });
    }

    /* ---------- Light ---------- */
    light(c, g, pos, dt, y0, y1) {
      const T = this.T, K = 10, mw = Math.ceil((this.w / T) * K) + 2, mh = Math.ceil((this.h / T) * K) + 2, m = this.mc, e = this.end;
      if (this.mask.width < mw || this.mask.height < mh) { this.mask.width = Math.max(mw, this.mask.width); this.mask.height = Math.max(mh, this.mask.height); }
      const vx = -this.ox / T, vy = -this.oy / T, y = clamp(pos.y, 0, H - 1), L = DH.layerOf(y), into = y - L * LAYER;
      let fog = PAL[L].fog; if (L > 0 && into < 3) fog = mix(PAL[L - 1].fog, fog, smooth(into / 3)); else if (L < 9 && into > 97) fog = mix(fog, PAL[L + 1].fog, smooth((into - 97) / 3) * 0.5); if (L > 0 && into < 3) fog = mix(PAL[L - 1].fog, PAL[L].fog, 0.5 + 0.5 * smooth(into / 3));
      this.dark = e ? Math.max(0, 1 - e.t / 2.4) : 1; if (this.dark <= 0) return;
      const deep = L === 9 ? 0.92 : 0.94;
      m.setTransform(1, 0, 0, 1, 0, 0); m.globalCompositeOperation = 'copy'; m.globalAlpha = 1;
      if (vy < 14 || vy + mh / K > 984) { // daylight reaches a little way in from both ends
        const gr = m.createLinearGradient(0, 0, 0, mh); for (let i = 0; i <= 12; i++) { const yy = vy + (i / 12) * (mh / K), a = Math.min(smooth((yy + 0.5) / 13), smooth((H + 0.5 - yy) / 13)); gr.addColorStop(i / 12, rgba(fog, (deep * a).toFixed(3))); } m.fillStyle = gr;
      } else m.fillStyle = rgba(fog, deep);
      m.fillRect(0, 0, mw, mh); m.globalCompositeOperation = 'destination-out'; m.setTransform(K, 0, 0, K, -vx * K, -vy * K);
      const spr = lightHole(), cut = (x, yy, r, a) => { m.globalAlpha = a; m.drawImage(spr, x - r, yy - r, r * 2, r * 2); };
      const low = g.light / g.maxLight(), jig = low < 0.22 && !this.opt.calm ? 1 - 0.05 * Math.abs(Math.sin(this.t * 13) * Math.sin(this.t * 7.3)) : 1;
      let r = g.radius() * 1.16 * jig; if (g.mode === 'travel') r = 6; if (g.mode === 'out') r = Math.max(0.01, g.radius() * smooth((g.outT - 1.2) / 0.7)); if (g.rushT > 0) r *= 1.12;
      this.rNow = this.rNow === undefined ? r : this.rNow + (r - this.rNow) * Math.min(1, dt * 9); r = this.rNow; cut(pos.x, pos.y, r, 1);
      const lamps = [], near = (yy, q) => yy + q > y0 && yy - q < y1;
      for (let k = 1; k <= g.depots; k++) if (near(k * LAYER - 2, 7)) { cut(CX + 0.5, k * LAYER - 2, 6.2, 1); lamps.push([CX + 2.2, k * LAYER - 3.2, '#ffe08a', 2.6, 0.5]); }
      if (g.depots) for (let q = Math.max(5, Math.floor((y0 - 5) / 10) * 10 + 5); q < Math.min(g.depots * LAYER, y1 + 3); q += 10) { cut(CX + 0.5, q + 0.2, 2.3, 0.85); lamps.push([CX + 0.5, q + 0.2, '#ffe08a', 1.3, 0.4]); }
      g.world.landmarks.forEach((q) => { if (q && near(q.y0 + 2, 9)) S.LANDLIGHT[q.layer].forEach(([a, b, rr, col]) => { cut(q.x0 + a, q.y0 + b, rr, 0.95); lamps.push([q.x0 + a, q.y0 + b, col, rr * 0.7, 0.22]); }); });
      this.hot.forEach(([a, b, col, rr]) => { cut(a, b, rr * 1.35, 0.9); lamps.push([a, b, col, rr, 0.42]); });
      if (g.sack) cut(g.sack.x + 0.5, g.sack.y + 0.5, 1.8, 0.9);
      this.flashes = this.flashes.filter((q) => (q.t += dt) < q.dur); this.flashes.forEach((q) => { const f = 1 - q.t / q.dur; cut(q.x, q.y, q.r * (0.6 + 0.4 * f), f); lamps.push([q.x, q.y, q.col, q.r * 0.8, 0.6 * f]); });
      m.globalAlpha = 1; c.globalAlpha = this.dark; c.drawImage(this.mask, 0, 0, mw, mh, 0, 0, mw / K * T, mh / K * T); c.globalAlpha = 1;

      // warm light on top: lamps, then the headlamp's beam
      c.save(); c.globalCompositeOperation = L === 9 ? 'soft-light' : 'lighter'; c.translate(this.ox, this.oy); c.scale(T, T);
      lamps.forEach(([a, b, col, rr, al]) => { c.globalAlpha = al * this.dark; c.drawImage(glow(col), a - rr, b - rr, rr * 2, rr * 2); });
      if (g.mode === 'dive' && pos.y > 1 && !e) {
        const reach = r * 1.05, rush = g.rushT > 0; c.globalAlpha = rush ? 0.34 : 0.2 * clamp(low * 4, 0.3, 1); c.drawImage(glow(rush ? '#ff9a2e' : '#ffe2a0'), pos.x - r * 0.8, pos.y - r * 0.8, r * 1.6, r * 1.6);
        c.save(); c.translate(pos.x, pos.y); c.rotate(this.ang); const gr = c.createLinearGradient(0.3, 0, reach, 0); gr.addColorStop(0, 'rgba(255,236,170,.13)'); gr.addColorStop(0.6, 'rgba(255,236,170,.05)'); gr.addColorStop(1, 'rgba(255,236,170,0)'); c.globalAlpha = clamp(low * 4, 0.35, 1) * smooth((pos.y - 1) / 6); c.fillStyle = gr; for (const q of [0.46, 0.34, 0.22]) { c.beginPath(); c.moveTo(0.25, -0.12); c.lineTo(reach, -reach * q); c.lineTo(reach, reach * q); c.lineTo(0.25, 0.12); c.fill(); } c.restore();
      }
      c.restore();
      if (g.mode === 'dive') this.scent(c, g, pos, r);
      if (g.mode === 'out') this.eyes(c, g, pos);
    }
    scent(c, g, pos, r) { // the Nose upgrade: ore you can smell but not see
      const n = g.val('nose'); if (n <= 0 || pos.y < 1) return;
      const T = this.T, w = g.world, b = this.box, t = this.t;
      for (let y = Math.max(0, b.y0, Math.floor(pos.y - n)); y < Math.min(H, b.y1, pos.y + n); y++) for (let x = Math.max(0, b.x0, Math.floor(pos.x - n)); x < Math.min(W, b.x1, pos.x + n); x++) {
        const k = w.cells[y * W + x]; if (k < C.ORE) continue; const d = Math.hypot(x + 0.5 - pos.x, y + 0.5 - pos.y); if (d > n || d < r * 0.62) continue;
        c.globalAlpha = 0.8 * smooth((d - r * 0.62) / (r * 0.3)) * (1 - 0.55 * smooth((d - n * 0.6) / (n * 0.4))) * (0.72 + 0.28 * Math.sin(t * 2.6 + x + y)); const s = (0.36 + (k - C.ORE) % 3 * 0.1) * T; c.drawImage(gem(k - C.ORE), (x + 0.5) * T + this.ox - s / 2, (y + 0.5) * T + this.oy - s / 2 + Math.sin(t * 2 + x * 2) * 0.03 * T, s, s);
      }
      c.globalAlpha = 1;
    }
    eyes(c, g, pos) { const T = this.T, f = smooth((1.3 - g.outT) / 0.3); if (f <= 0) return; const b = (g.outT > 0.62 && g.outT < 0.72) ? 0.1 : 1; c.globalAlpha = f; for (const s of [-0.13, 0.13]) { oval(c, (pos.x + s) * T + this.ox, (pos.y - 0.08) * T + this.oy, 0.075 * T, 0.1 * T * b, 0, '#fff'); if (b === 1) dot(c, (pos.x + s) * T + this.ox, (pos.y - 0.07) * T + this.oy, 0.04 * T, '#1f0f26'); } c.globalAlpha = 1; }

    /* ---------- On top of everything ---------- */
    over(c, g, dt, pos, spin) {
      const T = this.T, w = this.w, h = this.h;
      this.floats = this.floats.filter((f) => (f.t += dt) < 1.15);
      if (!spin) this.floats.forEach((f) => { const u = f.t / 1.15, pop = f.t < 0.12 ? 0.6 + f.t / 0.12 * 0.5 : 1.1 - Math.min(0.1, f.t - 0.12); c.globalAlpha = Math.min(1, (1 - u) * 3); c.font = '800 ' + Math.round(f.size * T * pop) + 'px "Rubik", system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; const x = clamp(f.x * T + this.ox, 1.4 * T, w - 1.4 * T), y = (f.y - 0.3 - u * 0.75) * T + this.oy; c.lineJoin = 'round'; c.lineWidth = 0.11 * T; c.strokeStyle = 'rgba(34,14,40,.88)'; c.strokeText(f.s, x, y); c.fillStyle = f.col; c.fillText(f.s, x, y); }); c.globalAlpha = 1;
      if (g.rushT > 0 && g.mode === 'dive' && !this.opt.calm) { c.save(); c.globalAlpha = 0.2; c.strokeStyle = '#ffe9a0'; const x = pos.x * T + this.ox, y = pos.y * T + this.oy, R = Math.hypot(w, h) / 2; for (let k = 0; k < 16; k++) { const a = hash(k, (this.t * 12) | 0, 3) * TAU, q = R * (0.62 + hash(k, (this.t * 12) | 0, 4) * 0.2); c.lineWidth = 0.05 * T; c.beginPath(); c.moveTo(x + Math.cos(a) * q, y + Math.sin(a) * q); c.lineTo(x + Math.cos(a) * R * 1.3, y + Math.sin(a) * R * 1.3); c.stroke(); } c.restore(); }
      if (this.hurtT > 0) { this.hurtT -= dt; const gr = c.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.3, w / 2, h / 2, Math.hypot(w, h) * 0.55); gr.addColorStop(0, 'rgba(255,60,60,0)'); gr.addColorStop(1, 'rgba(230,40,60,' + (0.55 * clamp(this.hurtT / 0.5, 0, 1)).toFixed(3) + ')'); c.fillStyle = gr; c.fillRect(0, 0, w, h); }
    }
  }
  DH.View = View;
})(typeof globalThis !== 'undefined' ? globalThis : this);
