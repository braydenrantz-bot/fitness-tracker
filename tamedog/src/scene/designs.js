// Board graphics, drawn in code. Each design paints a top sheet and a base on a
// 512 x 2268 canvas with the nose at the top. The bindings cover 0.28 to 0.39 and
// 0.61 to 0.72 of the length, so words keep to the nose, the tail and the middle.
// `wear` lets a design react to the player's record (the cracked screen gets
// worse with every bail).

import { ASPECT } from './board.js';
import { drawDogHead } from '../ui/dog.js';

export const W = 512;
export const H = Math.round(W * ASPECT);
const PI = Math.PI;

// ---- helpers -------------------------------------------------------------

const rng = (seed) => { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };

function noise2(seed) {
  const r = rng(seed); const g = Float32Array.from({ length: 4096 }, () => r());
  const at = (i, j) => g[(((j * 57 + i * 131) % 4096) + 4096) % 4096];
  return (x, y) => {
    const i = Math.floor(x); const j = Math.floor(y); let u = x - i; let v = y - j;
    u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v);
    return (at(i, j) * (1 - u) + at(i + 1, j) * u) * (1 - v) + (at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u) * v;
  };
}

const FACES = [['wide', 1], ['mid', 1], ['snug', 1], ['tight', 1]];

/** Set a line of display type so it exactly fills w x h (cap height), centred on x, y. */
export function fitType(c, str, x, y, w, h, { fill, stroke, lw = 0, dry = false } = {}) {
  let best = null;
  for (const [f] of FACES) {
    c.font = `900 100px "TD ${f}"`;
    const m = c.measureText(str);
    const cap = 71.5; // cap height of Anybody Black at 100px
    const kx = w / m.width; const ky = h / cap; const squash = kx / ky;
    const cost = Math.abs(Math.log(squash));
    if (!best || cost < best.cost) best = { f, kx, ky, cost, adv: m.width };
  }
  if (dry) return best;
  c.save();
  c.translate(x, y); c.scale(best.kx, best.ky);
  c.font = `900 100px "TD ${best.f}"`; c.textAlign = 'center'; c.textBaseline = 'alphabetic';
  if (stroke) { c.strokeStyle = stroke; c.lineWidth = lw / best.kx; c.lineJoin = 'round'; c.strokeText(str, 0, 35.75); }
  if (fill) { c.fillStyle = fill; c.fillText(str, 0, 35.75); }
  c.restore();
  return best;
}

/** Type running the length of the board, reading from tail to nose. */
const lengthwise = (c, str, cx, cy, along, across, o) => { c.save(); c.translate(cx, cy); c.rotate(-PI / 2); fitType(c, str, 0, 0, along, across, o); c.restore(); };

const small = (c, str, x, y, px, fill, { rot = 0, align = 'center', weight = 700, track = 0 } = {}) => {
  c.save(); c.translate(x, y); c.rotate(rot); c.font = `${weight} ${px}px Barlow, sans-serif`; c.fillStyle = fill; c.textBaseline = 'middle';
  if (!track) { c.textAlign = align; c.fillText(str, 0, 0); } else {
    const w = [...str].reduce((s, ch) => s + c.measureText(ch).width + track, -track);
    let px0 = align === 'center' ? -w / 2 : align === 'right' ? -w : 0; c.textAlign = 'left';
    for (const ch of str) { c.fillText(ch, px0, 0); px0 += c.measureText(ch).width + track; }
  }
  c.restore();
};

const rect = (c, x, y, w, h, f) => { c.fillStyle = f; c.fillRect(x, y, w, h); };
const disc = (c, x, y, r, f) => { c.fillStyle = f; c.beginPath(); c.arc(x, y, r, 0, PI * 2); c.fill(); };
const poly = (c, pts, f) => { c.fillStyle = f; c.beginPath(); pts.forEach((p, i) => (i ? c.lineTo(...p) : c.moveTo(...p))); c.closePath(); c.fill(); };

function pine(c, x, y, h, f, tiers = 4) {
  c.fillStyle = f; c.beginPath(); c.moveTo(x, y - h);
  const w = h * 0.24;
  for (let i = 1; i <= tiers; i++) { const k = i / tiers; c.lineTo(x + w * (0.25 + 0.75 * k), y - h * (1 - k * 0.92)); c.lineTo(x + w * 0.42 * k, y - h * (1 - k * 0.92) - h * 0.02); }
  c.lineTo(x + w * 0.14, y - h * 0.08); c.lineTo(x + w * 0.14, y); c.lineTo(x - w * 0.14, y); c.lineTo(x - w * 0.14, y - h * 0.08);
  for (let i = tiers; i >= 1; i--) { const k = i / tiers; c.lineTo(x - w * 0.42 * k, y - h * (1 - k * 0.92) - h * 0.02); c.lineTo(x - w * (0.25 + 0.75 * k), y - h * (1 - k * 0.92)); }
  c.closePath(); c.fill();
}

export function trailSign(c, kind, x, y, r, { fill, ring } = {}) {
  const col = fill || { green: '#1f8a4c', blue: '#1e5fbf', black: '#10131c', double: '#10131c' }[kind];
  c.save(); c.translate(x, y); c.fillStyle = col; if (ring) { c.strokeStyle = ring; c.lineWidth = r * 0.24; c.lineJoin = 'round'; }
  const go = () => { if (ring) c.stroke(); c.fill(); };
  if (kind === 'green') { c.beginPath(); c.arc(0, 0, r, 0, PI * 2); go(); }
  else if (kind === 'blue') { c.beginPath(); c.rect(-r * 0.88, -r * 0.88, r * 1.76, r * 1.76); go(); }
  else for (const dx of kind === 'double' ? [-r * 0.62, r * 0.62] : [0]) { const w = kind === 'double' ? 0.72 : 0.86; c.beginPath(); c.moveTo(dx, -r * 1.12); c.lineTo(dx + r * w, 0); c.lineTo(dx, r * 1.12); c.lineTo(dx - r * w, 0); c.closePath(); go(); }
  c.restore();
}

/** Contour lines of a height field, by marching squares. */
function contours(c, f, levels, step, style) {
  const nx = Math.ceil(W / step); const ny = Math.ceil(H / step);
  const g = []; for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) g.push(f(i * step, j * step));
  levels.forEach((l, li) => {
    c.beginPath();
    for (let j = 0; j < ny; j++) {
      for (let i = 0; i < nx; i++) {
        const a = g[j * (nx + 1) + i]; const b = g[j * (nx + 1) + i + 1]; const d = g[(j + 1) * (nx + 1) + i]; const e = g[(j + 1) * (nx + 1) + i + 1];
        const pts = []; const X = i * step; const Y = j * step;
        if ((a > l) !== (b > l)) pts.push([X + step * ((l - a) / (b - a)), Y]);
        if ((b > l) !== (e > l)) pts.push([X + step, Y + step * ((l - b) / (e - b))]);
        if ((d > l) !== (e > l)) pts.push([X + step * ((l - d) / (e - d)), Y + step]);
        if ((a > l) !== (d > l)) pts.push([X, Y + step * ((l - a) / (d - a))]);
        for (let k = 0; k + 1 < pts.length; k += 2) { c.moveTo(...pts[k]); c.lineTo(...pts[k + 1]); }
      }
    }
    style(c, li, l); c.stroke();
  });
}

const stripeBase = (c, bg, word, ink, band) => {
  rect(c, 0, 0, W, H, bg);
  if (band) { rect(c, 0, H * 0.055, W, 26, band); rect(c, 0, H * 0.055 + 44, W, 12, band); rect(c, 0, H * 0.945 - 26, W, 26, band); rect(c, 0, H * 0.945 - 56, W, 12, band); }
  lengthwise(c, word, W / 2, H / 2, H * 0.80, W * 0.58, { fill: ink });
};

// ---- the quiver ----------------------------------------------------------

const RED = '#e8432c'; const NAVY = '#0f1e46'; const CREAM = '#fff6e2'; const SUN = '#ffc22e';

export const DESIGNS = [
  {
    id: 'house', name: 'House Board', price: 0, blurb: 'The one that comes with the season pass.',
    wall: NAVY, frame: NAVY, accent: CREAM,
    top(c) {
      rect(c, 0, 0, W, H, RED);
      // Speed stripes wrapping off the nose, and off the tail the other way.
      const band = (o, w, f) => { c.strokeStyle = f; c.lineWidth = w; c.beginPath(); c.moveTo(-40, H * 0.245 + o); c.bezierCurveTo(W * 0.35, H * 0.235 + o, W * 0.62, H * 0.20 + o, W + 40, H * 0.135 + o); c.stroke(); };
      const end = () => { c.fillStyle = NAVY; c.beginPath(); c.moveTo(0, 0); c.lineTo(W, 0); c.lineTo(W, H * 0.128); c.bezierCurveTo(W * 0.62, H * 0.195, W * 0.35, H * 0.228, 0, H * 0.238); c.closePath(); c.fill(); band(26, 26, CREAM); band(66, 26, SUN); band(106, 26, '#ff8a2a'); };
      end(); c.save(); c.translate(W, H); c.rotate(PI); end(); c.restore();
      drawDogHead(c, W / 2, H * 0.098, 300, CREAM, NAVY);
      lengthwise(c, 'TAME', W / 2 - 101, H / 2, H * 0.208, 176, { fill: CREAM }); lengthwise(c, 'DOG', W / 2 + 101, H / 2, H * 0.208, 176, { fill: CREAM });
      fitType(c, '156', W / 2, H * 0.914, 216, 104, { fill: CREAM });
    },
    base(c) {
      rect(c, 0, 0, W, H, SUN);
      for (let i = -3; i < 22; i++) poly(c, [[0, i * 150], [W, i * 150 - 300], [W, i * 150 - 225], [0, i * 150 + 75]], i % 2 ? '#ffb01f' : '#ffd04f');
      lengthwise(c, 'TAMEDOG', W / 2, H * 0.5, H * 0.74, W * 0.62, { fill: NAVY });
      drawDogHead(c, W / 2, H * 0.068, 200, NAVY, SUN);
    },
  },
  {
    id: 'trailmap', name: 'Trail Map', price: 250, blurb: 'You will still get lost.',
    wall: '#1e5fbf', frame: '#24304d', accent: '#fffdf6',
    top(c) {
      const n = noise2(4);
      rect(c, 0, 0, W, H, '#d9ebf7');
      rect(c, 0, 0, W, H * 0.10, '#5fa6de');
      // Mountain flanks: summit near the nose, base area at the tail.
      poly(c, [[0, H * 0.13], [70, H * 0.098], [150, H * 0.075], [250, H * 0.036], [330, H * 0.062], [420, H * 0.088], [W, H * 0.082], [W, H], [0, H]], '#f6fbff');
      const r = rng(9);
      const ridge = (x0, y0, x1, y1, w, f) => { c.fillStyle = f; c.beginPath(); c.moveTo(x0, y0); const s = 9; for (let i = 1; i <= s; i++) c.lineTo(x0 + (x1 - x0) * (i / s) + (r() - 0.5) * 34, y0 + (y1 - y0) * (i / s)); for (let i = s; i >= 0; i--) c.lineTo(x0 + (x1 - x0) * (i / s) + w * Math.sin((PI * i) / s) + (r() - 0.5) * 30, y0 + (y1 - y0) * (i / s) + 14); c.closePath(); c.fill(); };
      ridge(252, H * 0.038, 300, H * 0.30, 120, '#c3dbef'); ridge(150, H * 0.077, 90, H * 0.34, 90, '#cfe3f3'); ridge(420, H * 0.09, 460, H * 0.42, 80, '#c3dbef');
      ridge(300, H * 0.34, 330, H * 0.62, 90, '#d6e7f4'); ridge(110, H * 0.42, 150, H * 0.74, 80, '#d6e7f4'); ridge(420, H * 0.55, 390, H * 0.84, 84, '#d6e7f4');
      // Runs.
      const run = (col, pts, w = 13) => { c.strokeStyle = col; c.lineWidth = w; c.lineCap = 'round'; c.lineJoin = 'round'; c.beginPath(); c.moveTo(pts[0][0], H * pts[0][1]); for (let i = 1; i < pts.length - 1; i++) { const mx = (pts[i][0] + pts[i + 1][0]) / 2; const my = (pts[i][1] + pts[i + 1][1]) / 2; c.quadraticCurveTo(pts[i][0], H * pts[i][1], mx, H * my); } const e = pts[pts.length - 1]; c.lineTo(e[0], H * e[1]); c.stroke(); };
      const runs = [
        ['#1f8a4c', [[250, 0.05], [350, 0.11], [440, 0.17], [300, 0.23], [90, 0.27], [60, 0.35], [250, 0.40], [440, 0.46], [420, 0.55], [220, 0.60], [80, 0.67], [160, 0.76], [330, 0.82], [260, 0.92]]],
        ['#1e5fbf', [[246, 0.05], [190, 0.12], [210, 0.20], [330, 0.28], [360, 0.38], [270, 0.47], [150, 0.53], [130, 0.62], [250, 0.70], [380, 0.77], [300, 0.86], [262, 0.92]]],
        ['#1e5fbf', [[430, 0.10], [470, 0.22], [430, 0.32], [460, 0.42], [400, 0.52], [440, 0.64], [410, 0.74], [330, 0.84], [270, 0.92]]],
        ['#10131c', [[150, 0.085], [110, 0.16], [150, 0.24], [100, 0.33], [140, 0.43], [70, 0.52], [110, 0.60], [60, 0.72], [120, 0.82], [235, 0.92]]],
        ['#10131c', [[256, 0.05], [270, 0.14], [230, 0.24], [250, 0.34], [200, 0.45], [235, 0.56], [300, 0.64], [270, 0.75], [250, 0.92]]],
      ];
      runs.forEach(([col, p]) => run('#ffffff', p, 25)); runs.forEach(([col, p]) => run(col, p));
      // Trees where the runs are not.
      for (let y = H * 0.22, k = 0; y < H * 0.93; y += 15) for (let x = 14; x < W; x += 24) { k++; const X = x + (r() - 0.5) * 22; const Y = y + (r() - 0.5) * 12; if (n(X / 90, Y / 120) < 0.50) continue; const px = c.getImageData ? null : 0; void px; if (runs.some(([, p]) => p.some((q, i) => i && segDist(X, Y - 10, p[i - 1][0], H * p[i - 1][1], q[0], H * q[1]) < 44))) continue; pine(c, X, Y, 30 + r() * 12, r() > 0.5 ? '#2f7d63' : '#23604f', 3); }
      // Lifts.
      const lift = (x0, y0, x1, y1, name) => { y0 *= H; y1 *= H; c.strokeStyle = RED; c.lineWidth = 7; c.setLineDash([]); c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke(); for (let i = 0; i <= 10; i++) disc(c, x0 + ((x1 - x0) * i) / 10, y0 + ((y1 - y0) * i) / 10, i % 10 ? 7.5 : 15, i % 10 ? '#fff' : RED); for (let i = 1; i < 10; i++) { c.strokeStyle = RED; c.lineWidth = 4; c.beginPath(); c.arc(x0 + ((x1 - x0) * i) / 10, y0 + ((y1 - y0) * i) / 10, 7.5, 0, 7); c.stroke(); } const a = Math.atan2(y1 - y0, x1 - x0); c.save(); c.translate((x0 + x1) / 2, (y0 + y1) / 2); c.rotate(a + (Math.abs(a) > PI / 2 ? PI : 0)); c.font = '700 27px Barlow'; const w = c.measureText(name).width + 26; c.fillStyle = RED; c.fillRect(-w / 2, -44, w, 34); c.fillStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(name, 0, -26); c.restore(); };
      lift(330, 0.90, 392, 0.505, 'LAST CHAIR'); lift(196, 0.88, 320, 0.105, 'SUMMIT EXPRESS');
      for (const [k, x, y] of [['green', 440, 0.17], ['blue', 350, 0.33], ['black', 112, 0.30], ['double', 70, 0.515], ['green', 80, 0.67], ['blue', 424, 0.70], ['black', 232, 0.555], ['green', 420, 0.475]]) trailSign(c, k, x, y * H, 24, { ring: '#fff' });
      // Base area and legend.
      rect(c, 0, H * 0.93, W, H, '#0f1e46'); rect(c, 0, H * 0.93, W, 10, SUN);
      small(c, 'YOU ARE HERE', W / 2, H * 0.952, 40, '#fff', { track: 4 });
      disc(c, W / 2, H * 0.916, 17, '#fff'); disc(c, W / 2, H * 0.916, 11, RED);
    },
    base(c) { rect(c, 0, 0, W, H, '#1f8a4c'); rect(c, 0, H * 0.36, W, H * 0.30, '#1e5fbf'); rect(c, 0, H * 0.66, W, H * 0.34, '#10131c'); trailSign(c, 'green', W / 2, H * 0.20, 150, { fill: '#fff' }); trailSign(c, 'blue', W / 2, H * 0.51, 150, { fill: '#fff' }); trailSign(c, 'black', W / 2, H * 0.80, 170, { fill: '#fff' }); },
  },
  {
    id: 'corduroy', name: 'Corduroy', price: 150, blurb: 'Fresh lines, 7 a.m., nobody on them.',
    wall: '#0e6f78', frame: '#123c46', accent: '#ff7a59',
    top(c) {
      rect(c, 0, 0, W, H, '#f3fbfa');
      const f = (x, y) => x + 60 * Math.sin(y / 330) + 34 * Math.sin(y / 150 + 1.4) * (y / H);
      c.lineWidth = 5.5;
      for (let i = -8; i < 44; i++) { c.strokeStyle = i % 6 === 0 ? '#1aa3a8' : '#8fd3d3'; c.beginPath(); for (let y = -10; y <= H + 10; y += 14) { const x = f(i * 13.5, y); if (y < 0) c.moveTo(x, y); else c.lineTo(x, y); } c.stroke(); }
      // A single track carved through it.
      c.lineCap = 'butt';
      for (const [w, col] of [[92, '#ff7a59'], [60, '#ffd9b0'], [26, '#ff7a59']]) { c.strokeStyle = col; c.lineWidth = w; c.beginPath(); for (let y = -20; y <= H + 20; y += 10) { const x = W / 2 + 165 * Math.sin(y / 205 + 0.4) * (0.35 + (0.65 * y) / H); if (y < -10) c.moveTo(x, y); else c.lineTo(x, y); } c.stroke(); }
      rect(c, 0, 0, W, H * 0.045, '#0e6f78'); rect(c, 0, H * 0.955, W, H, '#0e6f78');
    },
    base(c) { stripeBase(c, '#0e6f78', 'GROOMED', '#f3fbfa', '#ff7a59'); },
  },
  {
    id: 'woody', name: 'Old Growth', price: 350, blurb: 'Smells like the workshop.',
    wall: '#4a2a17', frame: '#2a1a12', accent: '#a8562a', clearcoat: 0.55, rough: 0.5,
    top(c) {
      const n = noise2(21); const n2 = noise2(5);
      rect(c, 0, 0, W, H, '#d29a5c');
      for (let i = -30; i < 240; i++) {
        const t = n2(i * 0.31, 3); c.strokeStyle = t > 0.62 ? 'rgba(96,48,20,.55)' : t > 0.4 ? 'rgba(140,78,36,.42)' : 'rgba(255,214,150,.35)'; c.lineWidth = 1.2 + 3.4 * n2(i * 0.7, 9);
        c.beginPath(); for (let y = -10; y <= H + 10; y += 12) { const x = i * 3.2 + 120 * (n(i * 0.012, y / 620) - 0.5) + 60 * (n(i * 0.02 + 7, y / 230) - 0.5) - 40; if (y < 0) c.moveTo(x, y); else c.lineTo(x, y); } c.stroke();
      }
      // Walnut inlays down both edges and across the middle.
      for (const x of [58, W - 58]) { c.strokeStyle = '#4a2413'; c.lineWidth = 16; c.beginPath(); c.moveTo(x, 0); c.lineTo(x, H); c.stroke(); c.strokeStyle = '#f0c88a'; c.lineWidth = 4; c.stroke(); }
      const plate = (y, h) => { rect(c, 0, y - h / 2, W, h, '#4a2413'); rect(c, 0, y - h / 2 + 14, W, 5, '#f0c88a'); rect(c, 0, y + h / 2 - 19, W, 5, '#f0c88a'); };
      plate(H * 0.5, 300);
      c.save(); c.translate(W / 2, H * 0.5); c.rotate(-PI / 2); for (const [x, h] of [[-92, 170], [-42, 214], [18, 188], [74, 226], [122, 160]]) pine(c, x, 104, h, '#f0c88a', 5); c.restore();
      c.globalAlpha = 0.85; drawDogHead(c, W / 2, H * 0.115, 230, '#4a2413', '#d8a266'); c.globalAlpha = 1;
      small(c, 'HAND PRESSED', W / 2, H * 0.905, 34, '#4a2413', { track: 6 }); small(c, 'NOT REALLY', W / 2, H * 0.925, 26, '#4a2413', { track: 6 });
    },
    base(c) { rect(c, 0, 0, W, H, '#20140e'); for (let i = 0; i < 7; i++) pine(c, W / 2 + (i % 2 ? 90 : -90), H * 0.16 + i * H * 0.13, 420, i % 2 ? '#8a4a26' : '#c9803f', 6); },
  },
  {
    id: 'moon', name: 'Full Moon', price: 300, blurb: 'For when the lifts run late.',
    wall: '#0a1230', frame: '#0a1230', accent: '#5e7fd8',
    top(c) {
      const g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#070d28'); g.addColorStop(0.45, '#17306e'); g.addColorStop(0.75, '#3f6ac0'); g.addColorStop(1, '#7fa8e6'); c.fillStyle = g; c.fillRect(0, 0, W, H);
      const r = rng(77);
      for (let i = 0; i < 150; i++) { const y = r() ** 1.3 * H * 0.62; const s = r(); disc(c, r() * W, y, s > 0.94 ? 5.5 : s > 0.7 ? 3 : 1.8, '#fff6d8'); }
      for (const [k, a] of [[250, '#1c3a80'], [212, '#2a509f'], [176, '#4570c0']]) disc(c, W * 0.52, H * 0.135, k, a);
      disc(c, W * 0.52, H * 0.135, 142, '#fff3cf');
      for (const [x, y, q] of [[-46, -30, 30], [34, 12, 40], [-20, 60, 22], [60, -58, 16], [-80, 20, 14]]) disc(c, W * 0.52 + x, H * 0.135 + y, q, '#f0dda6');
      const layer = (y0, amp, col, hh, step, s) => { const q = rng(s); const f = (x) => y0 + Math.sin(x / 90 + s) * amp + Math.sin(x / 37 + s * 2) * amp * 0.4; c.fillStyle = col; c.beginPath(); c.moveTo(0, H); for (let x = 0; x <= W; x += 8) c.lineTo(x, f(x)); c.lineTo(W, H); c.fill(); for (let x = -10; x < W + 20; x += step) { const h = hh * (0.7 + q() * 0.6); pine(c, x + q() * 10, f(x) + 12, h, col, 5); } };
      poly(c, [[0, H * 0.60], [90, H * 0.52], [150, H * 0.545], [260, H * 0.455], [340, H * 0.52], [400, H * 0.495], [W, H * 0.57], [W, H], [0, H]], '#5c86d2');
      poly(c, [[260, H * 0.455], [300, H * 0.49], [268, H * 0.53], [290, H * 0.60], [230, H * 0.56], [214, H * 0.50]], '#dfeafc'); poly(c, [[90, H * 0.52], [116, H * 0.55], [84, H * 0.60], [50, H * 0.56]], '#dfeafc');
      layer(H * 0.64, 20, '#2b4f9c', 130, 26, 3); layer(H * 0.73, 24, '#1a3674', 190, 34, 8); layer(H * 0.83, 22, '#0d1f4c', 260, 46, 5);
      rect(c, 0, H * 0.93, W, H, '#070d28'); small(c, 'OPEN LATE', W / 2, H * 0.953, 40, '#fff3cf', { track: 8 });
    },
    base(c) { rect(c, 0, 0, W, H, '#fff3cf'); disc(c, W / 2, H * 0.5, 215, '#0a1230'); disc(c, W / 2 + 84, H * 0.5 - 50, 180, '#fff3cf'); for (let i = 0; i < 8; i++) { const a = 1 - Math.abs(i - 3.5) / 5; const y = i < 4 ? H * (0.06 + i * 0.095) : H * (0.655 + (i - 4) * 0.095); disc(c, W / 2, y, 40 + a * 22, '#0a1230'); disc(c, W / 2 + (i - 3.5) * 14, y, 40 + a * 22, '#fff3cf'); } },
  },
  {
    id: 'topo', name: 'Topo', price: 250, blurb: 'Brown is up. Blue is wet.',
    wall: '#ff5a36', frame: '#0b2e33', accent: '#ff5a36',
    top(c) {
      rect(c, 0, 0, W, H, '#0b3a40');
      const n = noise2(33);
      const f = (x, y) => n(x / 210, y / 240) * 0.68 + n(x / 95 + 9, y / 110) * 0.24 + n(x / 44, y / 48 + 3) * 0.08;
      const lv = Array.from({ length: 27 }, (_, i) => 0.18 + i * 0.026);
      contours(c, f, lv, 6, (k, i) => { k.strokeStyle = i % 5 === 0 ? '#ff7a4d' : 'rgba(255,196,150,.62)'; k.lineWidth = i % 5 === 0 ? 7 : 3; });
      for (const [x, y, t] of [[150, 0.235, '2 840'], [350, 0.80, '3 107']]) { poly(c, [[x, H * y - 20], [x + 18, H * y + 12], [x - 18, H * y + 12]], SUN); rect(c, x + 24, H * y - 20, 104, 36, '#0b3a40'); small(c, t, x + 76, H * y, 34, SUN); }
    },
    base(c) { rect(c, 0, 0, W, H, '#ff5a36'); const n = noise2(12); contours(c, (x, y) => n(x / 230, y / 330), [0.25, 0.35, 0.45, 0.55, 0.65, 0.75], 8, (k, i) => { k.strokeStyle = '#0b3a40'; k.lineWidth = 12 + i * 3; }); },
  },
  {
    id: 'hotwax', name: 'Hot Wax', price: 350, blurb: 'Scrape, brush, repeat.',
    wall: '#5a1f12', frame: '#3a1610', accent: '#f59a23',
    top(c) {
      rect(c, 0, 0, W, H, '#fff0cf');
      const cols = ['#5a1f12', '#c23a1c', '#ee7a1d', '#fbb034', '#fff0cf'];
      const r = rng(8);
      const ends = Array.from({ length: 9 }, (_, i) => 0.56 + 0.20 * r() + (i % 2 ? 0.10 : 0));
      cols.forEach((col, k) => {
        if (k === 4) return;
        const y0 = H * (0.58 - k * 0.115);
        c.fillStyle = col; c.beginPath(); c.moveTo(0, k === 0 ? 0 : 0); c.lineTo(W, 0);
        const n = 7; const w = W / n;
        let x = W; c.lineTo(W, y0);
        for (let i = n - 1; i >= 0; i--) {
          const dy = H * (ends[(i * 2 + k * 3) % 9] - 0.56) * 0.95 + (i % 2 ? 40 : 150);
          const mid = x - w / 2;
          c.lineTo(x, y0 + dy - w / 2); c.arc(mid, y0 + dy - w / 2, w / 2 - 5, 0, PI);
          const gap = y0 + 24 - k * 6; c.lineTo(x - w, gap); x -= w;
        }
        c.lineTo(0, 0); c.closePath(); c.fill();
      });
      c.fillStyle = 'rgba(255,255,255,.28)'; for (const x of [60, 206, 352]) { c.beginPath(); c.roundRect(x, H * 0.02, 14, H * 0.16, 7); c.fill(); }
      lengthwise(c, 'HOT', W / 2 - 86, H * 0.170, H * 0.19, 148, { fill: '#fff0cf' }); lengthwise(c, 'WAX', W / 2 + 86, H * 0.170, H * 0.19, 148, { fill: '#fff0cf' });
      disc(c, W / 2, H * 0.90, 96, '#c23a1c'); disc(c, W / 2, H * 0.90, 74, '#fff0cf'); disc(c, W / 2, H * 0.90, 52, '#ee7a1d');
    },
    base(c) { const cols = ['#5a1f12', '#c23a1c', '#ee7a1d', '#fbb034', '#fff0cf']; for (let i = 0; i < 40; i++) rect(c, 0, (i * H) / 40, W, H / 40 + 1, cols[Math.abs((i % 8) - 4)]); },
  },
  {
    id: 'slow', name: 'Slow Zone', price: 200, blurb: 'Nobody has ever slowed down for this.',
    wall: '#14161c', frame: '#14161c', accent: '#ffcf0d',
    top(c) {
      rect(c, 0, 0, W, H, '#ffcf0d');
      const haz = (y0, h) => { c.save(); c.beginPath(); c.rect(0, y0, W, h); c.clip(); rect(c, 0, y0, W, h, '#14161c'); for (let i = -6; i < 14; i++) poly(c, [[i * 96, y0 + h], [i * 96 + 48, y0 + h], [i * 96 + 48 + h, y0], [i * 96 + h, y0]], '#ffcf0d'); c.restore(); rect(c, 0, y0 - 12, W, 12, '#14161c'); rect(c, 0, y0 + h, W, 12, '#14161c'); };
      haz(H * 0.13, 150); haz(H * 0.80, 150);
      // Painted long, the way it is on a road, to be read from upstream.
      fitType(c, 'SLOW', W / 2, H / 2, W * 0.76, H * 0.205, { fill: '#14161c' });
      for (const y of [0.222, 0.246, 0.752, 0.776]) poly(c, [[W / 2 - 120, H * y + 26], [W / 2, H * y - 18], [W / 2 + 120, H * y + 26], [W / 2 + 120, H * y + 2], [W / 2, H * y - 42], [W / 2 - 120, H * y + 2]], '#14161c');
      // Merging trails sign on the nose.
      c.save(); c.translate(W / 2, H * 0.068); c.rotate(PI / 4); c.fillStyle = '#14161c'; c.beginPath(); c.roundRect(-92, -92, 184, 184, 18); c.fill(); c.fillStyle = '#ffcf0d'; c.beginPath(); c.roundRect(-80, -80, 160, 160, 12); c.fill(); c.restore();
      fitType(c, '!', W / 2, H * 0.068, 34, 104, { fill: '#14161c' });
      small(c, 'MERGING TRAILS', W / 2, H * 0.905, 44, '#14161c', { track: 3 }); small(c, 'KEEP LEFT. OR RIGHT.', W / 2, H * 0.928, 32, '#14161c', { track: 2 });
    },
    base(c) { rect(c, 0, 0, W, H, '#ff6a13'); lengthwise(c, 'LOOK UP', W / 2, H / 2, H * 0.78, W * 0.62, { fill: '#14161c' }); },
  },
  {
    id: 'ticket', name: 'Lift Ticket', price: 300, blurb: 'Do not remove from jacket until May.',
    wall: '#e2467a', frame: '#22264a', accent: '#ffffff',
    top(c) {
      rect(c, 0, 0, W, H, '#fbfaf3');
      rect(c, 0, 0, W, H * 0.215, '#e2467a'); for (let i = 0; i < 14; i++) rect(c, 0, H * 0.215 + i * 9, W, 9 - i * 0.62, '#e2467a');
      disc(c, W / 2, H * 0.062, 34, '#fbfaf3'); c.strokeStyle = '#22264a'; c.lineWidth = 8; c.beginPath(); c.arc(W / 2, H * 0.062, 34, 0, 7); c.stroke();
      fitType(c, 'ALL', W / 2, H * 0.118, W * 0.62, 92, { fill: '#fbfaf3' }); fitType(c, 'DAY', W / 2, H * 0.172, W * 0.62, 92, { fill: '#fbfaf3' });
      small(c, 'ADULT', 58, H * 0.258, 46, '#22264a', { align: 'left', track: 3 }); small(c, 'No. 0720', W - 58, H * 0.258, 46, '#e2467a', { align: 'right' });
      fitType(c, 'DEC', W * 0.325, H * 0.414, 158, 82, { fill: '#22264a' }); fitType(c, '24', W * 0.690, H * 0.414, 158, 82, { fill: '#22264a' }); rect(c, 78, H * 0.440, W - 156, 6, '#22264a');
      lengthwise(c, 'GOOD ALL', W * 0.255, H * 0.527, H * 0.150, 92, { fill: '#22264a' }); lengthwise(c, 'SEASON', W * 0.475, H * 0.527, H * 0.150, 92, { fill: '#22264a' }); lengthwise(c, 'NOT GOOD', W * 0.655, H * 0.527, H * 0.150, 50, { fill: '#e2467a' }); lengthwise(c, 'AT LANDING', W * 0.785, H * 0.527, H * 0.150, 50, { fill: '#e2467a' });
      const r = rng(720); let y = H * 0.775; while (y < H * 0.905) { const h = 4 + Math.floor(r() * 4) * 5; rect(c, 62, y, W - 124, h, '#22264a'); y += h + 4 + Math.floor(r() * 3) * 5; }
      small(c, '0 720 1080 360 6', W / 2, H * 0.925, 36, '#22264a', { track: 4 });
      for (let i = 0; i < 9; i++) disc(c, 28 + i * 57, H * 0.752, 9, '#c9c8bd');
    },
    base(c) { rect(c, 0, 0, W, H, '#22264a'); const r = rng(11); let y = 30; while (y < H - 40) { const h = 8 + Math.floor(r() * 5) * 13; rect(c, 0, y, W, h, '#e2467a'); y += h + 12 + Math.floor(r() * 4) * 13; } },
  },
  {
    id: 'firstchair', name: 'First Chair', price: 450, blurb: 'Coffee is a wax temperature.',
    wall: '#3c2160', frame: '#3c2160', accent: '#ffb45e',
    top(c) {
      const cx = W / 2; const cy = H * 0.50; rect(c, 0, 0, W, H, '#ff8f6b');
      const cols = ['#ffb45e', '#ff7d63']; const N = 40;
      for (let i = 0; i < N; i++) { const a = (i / N) * PI * 2; const b = ((i + 1) / N) * PI * 2; poly(c, [[cx, cy], [cx + Math.cos(a) * 2600, cy + Math.sin(a) * 2600], [cx + Math.cos(b) * 2600, cy + Math.sin(b) * 2600]], cols[i % 2]); }
      const g = c.createLinearGradient(0, 0, 0, H * 0.44); g.addColorStop(0, 'rgba(90,40,130,.92)'); g.addColorStop(0.5, 'rgba(200,70,120,.55)'); g.addColorStop(1, 'rgba(255,120,90,0)'); c.fillStyle = g; c.fillRect(0, 0, W, H * 0.44);
      disc(c, cx, cy, 196, '#ffd07a'); disc(c, cx, cy, 150, '#fff1c4');
      poly(c, [[0, H * 0.590], [120, H * 0.545], [210, H * 0.572], [330, H * 0.515], [430, H * 0.560], [W, H * 0.540], [W, H], [0, H]], '#a93d74');
      poly(c, [[330, H * 0.515], [372, H * 0.537], [340, H * 0.560], [300, H * 0.548]], '#ffd7a8'); poly(c, [[120, H * 0.545], [146, H * 0.558], [120, H * 0.575], [92, H * 0.560]], '#ffd7a8');
      const r = rng(3); for (const [y, h, col, st] of [[0.665, 130, '#7a2c6a', 26], [0.770, 200, '#552258', 38], [0.885, 280, '#3c2160', 52]]) { rect(c, 0, H * y, W, H, col); for (let x = -10; x < W + 30; x += st) pine(c, x + r() * 12, H * y + 8, h * (0.7 + r() * 0.6), col, 5); }
      // The chair, on its cable.
      c.strokeStyle = '#3c2160'; c.lineWidth = 7; c.beginPath(); c.moveTo(-10, H * 0.172); c.lineTo(W + 10, H * 0.062); c.stroke();
      const x = W * 0.46; const y = H * 0.1215; c.lineWidth = 9; c.lineCap = 'round'; c.beginPath(); c.moveTo(x, y); c.lineTo(x, y + 90); c.moveTo(x - 74, y + 92); c.lineTo(x + 74, y + 92); c.moveTo(x - 72, y + 92); c.lineTo(x - 72, y + 180); c.moveTo(x + 72, y + 92); c.lineTo(x + 72, y + 180); c.stroke();
      c.fillStyle = '#3c2160'; c.beginPath(); c.roundRect(x - 78, y + 138, 156, 42, 8); c.fill(); c.beginPath(); c.roundRect(x - 78, y + 184, 156, 16, 8); c.fill();
      for (const dx of [-34, 34]) { disc(c, x + dx, y + 114, 21, '#3c2160'); c.beginPath(); c.roundRect(x + dx - 24, y + 132, 48, 64, 12); c.fill(); c.beginPath(); c.roundRect(x + dx - 14, y + 190, 24, 62, 8); c.fill(); }
      c.beginPath(); c.roundRect(x - 78, y + 248, 150, 12, 6); c.fill();
    },
    base(c) { rect(c, 0, 0, W, H, '#ffd07a'); for (let i = 7; i >= 0; i--) disc(c, W / 2, H / 2, 120 + i * 150, i % 2 ? '#ffd07a' : '#ff7d63'); disc(c, W / 2, H / 2, 150, '#3c2160'); },
  },
  {
    id: 'bernard', name: 'The Bernard', price: 600, blurb: 'Sheds. Good luck getting it off your gloves.',
    wall: '#7c2d18', frame: '#7c2d18', accent: '#fffdf6',
    top(c) {
      rect(c, 0, 0, W, H, '#fffaf0');
      const n = noise2(61); const step = 5;
      const f = (x, y) => n(x / 200 + 3, y / 300) * 0.8 + n(x / 60, y / 80) * 0.2;
      for (const [lo, col] of [[0.52, '#bd4f22'], [0.70, '#4a1c12']]) { c.fillStyle = col; for (let y = 0; y < H; y += step) for (let x = 0; x < W; x += step) if (f(x, y) > lo) c.fillRect(x, y, step + 0.6, step + 0.6); }
      // Fur: short strokes laid nose to tail.
      const r = rng(4);
      for (let i = 0; i < 5200; i++) { const x = r() * W; const y = r() * H; const v = f(x, y); c.strokeStyle = v > 0.70 ? (r() > 0.5 ? '#2f100b' : '#6a2b1a') : v > 0.52 ? (r() > 0.5 ? '#a13f18' : '#d9743c') : (r() > 0.6 ? '#dcd6c6' : '#ffffff'); c.lineWidth = 3.2; c.lineCap = 'round'; c.beginPath(); c.moveTo(x, y); const a = (n(x / 120, y / 120 + 50) - 0.5) * 1.6; c.lineTo(x + Math.sin(a) * 26, y + Math.cos(a) * 26); c.stroke(); }
      // Collar and tag.
      rect(c, 0, H * 0.470, W, H * 0.060, RED); rect(c, 0, H * 0.470 + 14, W, 4, '#ffd7c9'); rect(c, 0, H * 0.530 - 18, W, 4, '#ffd7c9');
      disc(c, W / 2, H * 0.505, 86, '#b9831f'); disc(c, W / 2, H * 0.505, 76, '#ffc83d'); fitType(c, 'GOOD', W / 2, H * 0.494, 96, 32, { fill: '#7c4a08' }); fitType(c, 'BOY', W / 2, H * 0.516, 78, 32, { fill: '#7c4a08' });
    },
    base(c) { rect(c, 0, 0, W, H, '#fbd9cf'); const pad = (x, y, s, rot) => { c.save(); c.translate(x, y); c.rotate(rot); c.scale(s, s); c.fillStyle = '#7c2d18'; c.beginPath(); c.ellipse(0, 26, 58, 46, 0, 0, 7); c.fill(); for (const [a, b, q] of [[-62, -26, -0.4], [-24, -62, -0.12], [24, -62, 0.12], [62, -26, 0.4]]) { c.beginPath(); c.ellipse(a, b, 21, 29, q, 0, 7); c.fill(); } c.restore(); }; [[0.32, 0.09, 0.2], [0.68, 0.23, -0.15], [0.32, 0.37, 0.2], [0.68, 0.51, -0.15], [0.32, 0.65, 0.2], [0.68, 0.79, -0.15], [0.36, 0.92, 0.2]].forEach(([x, y, a]) => pad(W * x, H * y, 1.35, a)); },
  },
  {
    id: 'podium', name: 'Podium', price: 1200, blurb: 'Tasteful, for a trophy.', metal: 0.42, rough: 0.26,
    wall: '#7a5210', frame: '#14120e', accent: '#d9a62e',
    top(c) {
      const g = c.createLinearGradient(0, 0, W, H); for (let i = 0; i <= 12; i++) g.addColorStop(i / 12, i % 2 ? '#f7d06a' : '#d79a24'); c.fillStyle = g; c.fillRect(0, 0, W, H);
      const ink = '#6d4508';
      c.strokeStyle = ink; c.lineWidth = 6; for (const x of [40, 54, W - 40, W - 54]) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, H); c.stroke(); }
      fitType(c, '1', W / 2, H * 0.50, 120, 210, { fill: ink });
      const leaf = (x, y, a) => { c.save(); c.translate(x, y); c.rotate(a); c.fillStyle = ink; c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(26, -22, 66, 0); c.quadraticCurveTo(26, 22, 0, 0); c.fill(); c.restore(); };
      for (const s of [-1, 1]) for (let i = 0; i < 9; i++) { const a = PI / 2 + s * (0.42 + i * 0.27); const x = W / 2 + Math.cos(a) * 172; const y = H * 0.5 + Math.sin(a) * 190; leaf(x, y, a + s * (PI / 2) - s * 0.55); leaf(x, y, a + s * (PI / 2) + s * 0.55); }
      drawDogHead(c, W / 2, H * 0.115, 240, ink, '#eebb48');
      for (let i = 0; i < 4; i++) { rect(c, 84, H * 0.202 + i * 34, W - 168, 12, ink); rect(c, 84, H * 0.734 + i * 34, W - 168, 12, ink); }
      fitType(c, 'TOP OF', W / 2, H * 0.835, W * 0.56, 84, { fill: ink }); fitType(c, 'THE BOX', W / 2, H * 0.883, W * 0.56, 84, { fill: ink });
    },
    base(c) { stripeBase(c, '#14120e', 'WINNER', '#f0bd4a', '#f0bd4a'); },
  },
  {
    id: 'cracked', name: 'Cracked Screen', price: 0, unlock: { bails: 25 }, blurb: 'Bail 25 times. You have earned this.',
    wall: '#2a2d36', frame: '#0c0d11', accent: '#c9d2de', rough: 0.16,
    top(c, { wear = 1 } = {}) {
      const g = c.createLinearGradient(0, 0, W, H); g.addColorStop(0, '#0d0f16'); g.addColorStop(0.5, '#181c28'); g.addColorStop(1, '#0a0b10'); c.fillStyle = g; c.fillRect(0, 0, W, H);
      // The display underneath has given up.
      for (const [x, w, col] of [[318, 5, '#3cff8f'], [342, 2.5, '#ff4fd8'], [351, 9, '#29c5ff'], [398, 3, '#fff'], [96, 3, '#ff5a36']]) rect(c, x, 0, w, H, col);
      const b = c.createRadialGradient(W * 0.2, H * 0.80, 10, W * 0.2, H * 0.80, 210); b.addColorStop(0, '#000'); b.addColorStop(0.72, '#120a2c'); b.addColorStop(0.86, '#7a3dff'); b.addColorStop(1, 'rgba(122,61,255,0)'); c.fillStyle = b; c.fillRect(0, H * 0.62, W, H * 0.38);
      c.fillStyle = 'rgba(255,255,255,.92)'; c.font = '700 120px Barlow'; c.textAlign = 'center'; c.fillText('9:41', W / 2, H * 0.135); small(c, 'Wednesday, December 23', W / 2, H * 0.152, 32, 'rgba(255,255,255,.8)', { weight: 600 });
      c.fillStyle = 'rgba(255,255,255,.14)'; c.beginPath(); c.roundRect(36, H * 0.44, W - 72, 150, 30); c.fill(); small(c, 'Mom', 66, H * 0.44 + 46, 36, '#fff', { align: 'left' }); small(c, 'why does it keep falling', 66, H * 0.44 + 96, 34, '#e8ebf5', { align: 'left', weight: 500 });
      const r = rng(25); const hits = [[W * 0.70, H * 0.30], [W * 0.26, H * 0.66], [W * 0.62, H * 0.90]].slice(0, wear > 2 ? 3 : wear > 1 ? 2 : 1);
      c.lineJoin = 'round';
      for (const [x, y] of hits) {
        const rays = 22; const ends = [];
        for (let i = 0; i < rays; i++) { const a = (i / rays) * PI * 2 + r() * 0.22; const L = 190 + r() * 760; let px = x; let py = y; const pts = [[px, py]]; let aa = a; for (let s = 0; s < 7; s++) { aa += (r() - 0.5) * 0.24; px += (Math.cos(aa) * L) / 7; py += (Math.sin(aa) * L) / 7; pts.push([px, py]); } ends.push(pts); for (const [w, col] of [[5, 'rgba(0,0,0,.55)'], [2.4, 'rgba(236,244,255,.95)']]) { c.strokeStyle = col; c.lineWidth = w; c.beginPath(); pts.forEach((p, k) => (k ? c.lineTo(...p) : c.moveTo(...p))); c.stroke(); } }
        for (let ring = 1; ring < 5; ring++) for (let i = 0; i < rays; i++) { if (r() < 0.2 + ring * 0.09) continue; const a = ends[i][ring]; const q = ends[(i + 1) % rays][ring]; if (!a || !q) continue; c.strokeStyle = 'rgba(236,244,255,.8)'; c.lineWidth = 2; c.beginPath(); c.moveTo(...a); c.lineTo(...q); c.stroke(); if (r() > 0.62) { const z = ends[(i + 1) % rays][ring - 1]; const v = ends[i][ring - 1]; poly(c, [a, q, z, v], `rgba(230,240,255,${0.05 + r() * 0.13})`); } }
        disc(c, x, y, 15, '#eef4ff'); disc(c, x + 3, y + 2, 8, '#9fb0c8');
      }
    },
    base(c) { rect(c, 0, 0, W, H, '#c9d2de'); c.fillStyle = '#dfe6ee'; c.fillRect(0, 0, W / 2, H); c.fillStyle = '#14161c'; c.beginPath(); c.roundRect(42, H * 0.045, 220, 230, 60); c.fill(); disc(c, 108, H * 0.045 + 74, 44, '#2f3544'); disc(c, 108, H * 0.045 + 156, 44, '#2f3544'); disc(c, 196, H * 0.045 + 115, 44, '#2f3544'); for (const [x, y] of [[108, 74], [108, 156], [196, 115]]) disc(c, x - 10, H * 0.045 + y - 12, 11, '#7d8bb0'); drawDogHead(c, W / 2, H * 0.5, 200, '#8d99aa', '#d4dce6'); },
  },
];

function segDist(px, py, ax, ay, bx, by) { const dx = bx - ax; const dy = by - ay; const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy || 1))); return Math.hypot(px - ax - t * dx, py - ay - t * dy); }

export const designById = (id) => DESIGNS.find((d) => d.id === id) || DESIGNS[0];

/** Paint one side at a given pixel width. */
export function paint(design, side, px = 512, opts) {
  const c = document.createElement('canvas');
  c.width = px; c.height = Math.round(px * ASPECT);
  const x = c.getContext('2d');
  x.scale(px / W, px / W);
  design[side](x, opts);
  return c;
}

export const bake = (design, px = 512, opts) => ({ ...design, top: paint(design, 'top', px, opts), base: paint(design, 'base', px, opts) });

/** A flat picture of a board from above, nose up. */
export function boardPicture(design, width) {
  const c = document.createElement('canvas'); const img = paint(design, 'top', width); c.width = width; c.height = img.height;
  const x = c.getContext('2d'); outline(x, c.width, c.height); x.clip(); x.drawImage(img, 0, 0); return c;
}

/** Board outline as a canvas path, nose up, for flat pictures of a board. */
export function outline(c, w, h) {
  c.beginPath();
  const n = 120; const half = (s) => { const a = Math.abs(s); if (a <= 0.8) return 0.148 + 0.028 * (1 - Math.cos((PI * a) / 0.8)) / 2; const k = (a - 0.8) / 0.2; return 0.176 * Math.max(0, 1 - k ** 2.25) ** (1 / 2.05); };
  const at = (i) => -Math.cos((i / n) * PI);
  for (let i = 0; i <= n; i++) { const s = at(i); c[i ? 'lineTo' : 'moveTo'](w / 2 + (half(s) / 0.352) * w, h / 2 + (s * h) / 2); }
  for (let i = n; i >= 0; i--) { const s = at(i); c.lineTo(w / 2 - (half(s) / 0.352) * w, h / 2 + (s * h) / 2); }
  c.closePath();
}
