/* Pip, the neighbours' street, depots, critters and the ten landmark rooms.
   Everything here is drawn in metres: 1 = one block. The caller scales. */
(function (root) {
  'use strict';
  const DH = root.DH, P = DH.Paint;
  const { poly, dot, oval, box, line, mix, rgba, glint } = P;
  const { CX, LAYER } = DH, TAU = Math.PI * 2, sin = Math.sin, cos = Math.cos;
  const S = (DH.Scene = {});
  const path = (c, f, fill) => { c.beginPath(); f(c); c.closePath(); c.fillStyle = fill; c.fill(); };
  const say = (c, s, x, y, size, col, face, align) => { c.save(); c.translate(x, y); c.scale(size / 64, size / 64); c.font = '64px ' + (face || '"Rubik", sans-serif'); c.textAlign = align || 'center'; c.textBaseline = 'middle'; c.fillStyle = col; c.fillText(s, 0, 0); c.restore(); }; // tiny font sizes render badly, so letters are set at 64 and scaled
  S.TITLE = '"Dela Gothic One", "Rubik", system-ui, sans-serif';

  /* ---------- Pip ---------- */
  const BITS = [
    ['#c39a80', '#8a6150'], ['#d0ad92', '#97705c'], ['#f0a06a', '#b86a3c'], ['#c9bfca', '#857a8a'], ['#dfe7ee', '#8fa0ae'], ['#f4f7fb', '#a9b6cc'], ['#ffd94f', '#d09a18'],
    ['#f6efdc', '#c2b595'], ['#b9ecff', '#6db7e0'], ['#8fd8ff', '#3f8fd0'], ['#f2c14e', '#a8761f'], ['#6fe89c', '#1f9a58'], ['#ff9a5a', '#e03a2a'], ['#8d7aac', '#3a2c4a'],
    ['#e2bd6a', '#55705f'], ['#a8ffcb', '#2b9a72'], ['#bcadde', '#5c4a96'], ['#dbe1ff', '#6a78e8'], ['#ffd6ac', '#ff8a6a'], ['#ffe98a', '#ff9a3a'], ['#ffffff', '#ffb8d0'],
  ];
  S.BITS = BITS;
  S.drill = function (c, level, spin, buzz) { // points right, handle at 0,0
    const [lo, dk] = BITS[level] || BITS[0], ex = 0.4 + Math.min(level, 20) * 0.006, w = 0.17 + level * 0.0015;
    box(c, -0.1, -0.12, 0.29, 0.24, 0.07, '#ff5a4e'); box(c, -0.1, 0.01, 0.29, 0.11, 0.05, '#c93a3a');
    if (level >= 10) box(c, -0.06, -0.15, 0.17, 0.06, 0.02, '#ffd23f');
    box(c, 0.17, -0.14, 0.055, 0.28, 0.02, '#6f6480');
    const j = buzz ? sin(spin * 9) * 0.012 : 0, tip = 0.22 + ex;
    c.save(); c.beginPath(); c.moveTo(0.22, -w + j); c.lineTo(tip, j); c.lineTo(0.22, w + j); c.closePath(); c.fillStyle = lo; c.fill(); c.clip();
    c.fillStyle = dk; c.fillRect(0.22, 0.035 + j, ex, 0.3);
    const s = ((spin * 0.35) % 0.12 + 0.12) % 0.12; c.strokeStyle = rgba('#2a1433', 0.55); c.lineWidth = 0.032;
    for (let k = -1; k < 6; k++) { const x = 0.22 + s + k * 0.12; c.beginPath(); c.moveTo(x + 0.05, -0.2); c.lineTo(x - 0.03, 0.2); c.stroke(); }
    c.restore();
  };
  /* o: t, face, ang (drill angle), dig, walk, fall, cling (-1|0|1), hurt, level, scarf {c,d}, g, blink, look, sleepy, noDrill, wave */
  S.pip = function (c, o) {
    const t = o.t, breathe = sin(t * 2.6) * 0.012, step = o.walk ? sin(t * 17) : 0, bob = o.walk ? Math.abs(sin(t * 17)) * 0.045 : 0;
    c.save();
    if (o.g < 0) c.scale(1, -1);
    c.scale(o.face, 1);
    c.translate(0, -bob);
    if (o.cling) c.rotate(0.16 * o.cling * o.face);
    if (o.fall) { c.scale(0.94, 1.07); c.rotate(-0.06); }
    if (o.dig) c.translate(sin(t * 61) * 0.012, sin(t * 47) * 0.012);
    const ang = o.g < 0 ? -o.ang : o.ang, a = o.face < 0 ? Math.PI - ang : ang;
    // feet
    const fy = o.fall ? 0.45 : 0.42;
    oval(c, -0.14 + step * 0.07, fy - Math.max(0, step) * 0.05, 0.11, 0.065, 0, '#e2727f'); oval(c, 0.13 - step * 0.07, fy - Math.max(0, -step) * 0.05, 0.11, 0.065, 0, '#ff9da8');
    // back arm
    oval(c, -0.05 + cos(a) * 0.2, 0.13 + sin(a) * 0.17, 0.085, 0.075, 0, '#d8697a');
    // body
    path(c, (q) => { q.moveTo(0, -0.31 - breathe); q.bezierCurveTo(0.27, -0.31 - breathe, 0.36, -0.04, 0.35, 0.17); q.bezierCurveTo(0.34, 0.37, 0.2, 0.44, 0, 0.44); q.bezierCurveTo(-0.22, 0.44, -0.35, 0.36, -0.36, 0.15); q.bezierCurveTo(-0.36, -0.08, -0.27, -0.31 - breathe, 0, -0.31 - breathe); }, '#75527a');
    path(c, (q) => { q.moveTo(-0.27, -0.13); q.bezierCurveTo(-0.38, 0.1, -0.36, 0.32, -0.2, 0.405); q.bezierCurveTo(-0.08, 0.45, 0.1, 0.45, 0.2, 0.4); q.bezierCurveTo(-0.04, 0.37, -0.2, 0.2, -0.27, -0.13); }, '#573a5c');
    oval(c, 0.09, 0.23, 0.18, 0.175, 0, '#b796ab');
    // scarf wrap
    path(c, (q) => { q.moveTo(-0.33, 0.0); q.quadraticCurveTo(0.02, 0.13, 0.35, 0.03); q.lineTo(0.355, 0.135); q.quadraticCurveTo(0.02, 0.24, -0.35, 0.115); }, o.scarf.c);
    path(c, (q) => { q.moveTo(-0.35, 0.075); q.quadraticCurveTo(0.02, 0.195, 0.355, 0.095); q.lineTo(0.355, 0.135); q.quadraticCurveTo(0.02, 0.24, -0.35, 0.115); }, o.scarf.d);
    // snout, eye
    oval(c, 0.23, -0.055, 0.2, 0.125, 0.12, '#8f6b94'); oval(c, 0.25, -0.02, 0.15, 0.08, 0.12, '#ab88ab');
    dot(c, 0.42, -0.075, 0.078, '#ff8fa3'); oval(c, 0.4, -0.105, 0.03, 0.018, -0.4, '#ffe0e6');
    const ex = 0.12 + (o.look || 0) * 0.015, ey = -0.085;
    if (o.hurt) { line(c, [ex - 0.045, ey - 0.045, ex + 0.045, ey + 0.045], 0.03, '#1f0f26'); line(c, [ex + 0.045, ey - 0.045, ex - 0.045, ey + 0.045], 0.03, '#1f0f26'); }
    else if (o.sleepy || (t % 3.7) < 0.12) { c.beginPath(); c.arc(ex, ey - 0.02, 0.05, 0.4, 2.7); c.lineWidth = 0.028; c.strokeStyle = '#1f0f26'; c.stroke(); }
    else { oval(c, ex, ey, 0.056, 0.072, 0, '#1f0f26'); dot(c, ex + 0.018, ey - 0.026, 0.023, '#fff'); }
    // hard hat with its lamp
    const hy = o.fall ? -0.09 : -0.035;
    c.save(); c.translate(0, hy);
    path(c, (q) => { q.moveTo(-0.3, -0.17); q.bezierCurveTo(-0.3, -0.44, -0.12, -0.5, 0, -0.5); q.bezierCurveTo(0.14, -0.5, 0.3, -0.42, 0.3, -0.17); }, '#ffd23f');
    path(c, (q) => { q.moveTo(-0.3, -0.17); q.bezierCurveTo(-0.3, -0.38, -0.2, -0.46, -0.11, -0.485); q.bezierCurveTo(-0.17, -0.38, -0.16, -0.26, -0.12, -0.17); }, '#e0a21c');
    box(c, -0.05, -0.51, 0.1, 0.25, 0.04, '#fff0a6'); box(c, -0.33, -0.21, 0.73, 0.075, 0.037, '#ffe27a'); box(c, -0.33, -0.165, 0.73, 0.03, 0.015, '#d99a16');
    dot(c, 0.2, -0.3, 0.085, '#5c4666'); dot(c, 0.215, -0.3, 0.06, o.dim ? '#c9a26a' : '#fffbe0');
    c.restore();
    // drill and the paw on it
    if (!o.noDrill) { c.save(); c.translate(0.03, 0.15); c.rotate(a); S.drill(c, o.level, o.dig ? t * 14 : t * 0.6, o.dig); c.restore(); }
    if (o.wave) { c.save(); c.translate(0.22, 0.1); c.rotate(-1.1 + sin(t * 9) * 0.35); oval(c, 0.16, 0, 0.13, 0.07, 0, '#ff9da8'); c.restore(); } else oval(c, 0.02 + cos(a) * 0.07, 0.17 + sin(a) * 0.07, 0.09, 0.075, 0, '#ff9da8');
    c.restore();
  };
  S.scarf = function (c, pts, s) { // a trailing ribbon through world points
    for (let k = 0; k < 2; k++) {
      c.beginPath(); c.lineCap = 'round'; c.lineJoin = 'round';
      const o = k ? 0 : 0.028; c.moveTo(pts[0].x, pts[0].y + o);
      for (let i = 1; i < pts.length - 1; i++) c.quadraticCurveTo(pts[i].x, pts[i].y + o, (pts[i].x + pts[i + 1].x) / 2, (pts[i].y + pts[i + 1].y) / 2 + o);
      c.lineTo(pts[pts.length - 1].x, pts[pts.length - 1].y + o); c.lineWidth = k ? 0.105 : 0.12; c.strokeStyle = k ? s.c : s.d; c.stroke();
    }
  };

  /* ---------- Critters ---------- */
  S.critter = function (c, L, t, dir, flash) {
    const k = DH.CRITTERS[L], w = sin(t * 12) * 0.05, A = flash ? '#fff' : k.c1, B = flash ? '#fff' : k.c2;
    c.save(); c.scale(dir, 1);
    const legs = (n, y, len, col) => { c.lineCap = 'round'; for (let i = 0; i < n; i++) { const x = -0.24 + (i / (n - 1)) * 0.48; line(c, [x, y, x + (i & 1 ? w : -w), y + len], 0.055, col); } };
    const eyes = (x, y, r, col) => { dot(c, x, y, r, '#fff'); dot(c, x + 0.17, y, r, '#fff'); dot(c, x + 0.025, y, r * 0.55, col || '#1f0f26'); dot(c, x + 0.195, y, r * 0.55, col || '#1f0f26'); };
    const brow = (x, y) => { line(c, [x - 0.07, y - 0.05, x + 0.05, y], 0.03, '#1f0f26'); line(c, [x + 0.25, y - 0.05, x + 0.13, y], 0.03, '#1f0f26'); };
    switch (L) {
      case 0: legs(4, 0.3, 0.17, B); path(c, (q) => { q.arc(0, 0.32, 0.36, Math.PI, 0); }, A); line(c, [0, -0.04, 0, 0.32], 0.03, B); path(c, (q) => { q.moveTo(0.3, 0.2); q.quadraticCurveTo(0.55, 0.05, 0.42, -0.14); q.quadraticCurveTo(0.42, 0.08, 0.24, 0.1); }, B); eyes(0.12, 0.14, 0.06); brow(0.12, 0.09); break;
      case 1: legs(4, 0.34, 0.13, B); path(c, (q) => { q.moveTo(-0.26, -0.22); q.quadraticCurveTo(-0.45, 0.1, -0.28, 0.36); q.lineTo(0.28, 0.36); q.quadraticCurveTo(0.45, 0.1, 0.26, -0.22); }, '#e98458'); box(c, -0.31, -0.3, 0.62, 0.11, 0.04, '#ffe0bd'); box(c, -0.36, 0.05, 0.72, 0.08, 0, '#a84831'); box(c, -0.02, 0.17, 0.36, 0.19, 0.06, '#5c2429'); eyes(0.07, 0.26, 0.055); dot(c, 0.4, 0.3 + w, 0.1, A); dot(c, -0.38, 0.33 - w, 0.08, A); break;
      case 2: legs(2, 0.32, 0.15, A); box(c, -0.17, 0.0, 0.34, 0.36, 0.13, A); path(c, (q) => { q.moveTo(-0.42, 0.06); q.bezierCurveTo(-0.4, -0.4, 0.4, -0.4, 0.42, 0.06); q.quadraticCurveTo(0, 0.18, -0.42, 0.06); }, B); dot(c, -0.18, -0.09, 0.06, '#ffd9e3'); dot(c, 0.08, -0.18, 0.075, '#ffd9e3'); dot(c, 0.25, -0.04, 0.045, '#ffd9e3'); eyes(-0.03, 0.19, 0.05); brow(-0.03, 0.15); break;
      case 3: legs(4, 0.3, 0.18, B); path(c, (q) => { q.moveTo(-0.34, 0.12); q.bezierCurveTo(-0.38, -0.36, 0.38, -0.36, 0.36, 0.1); q.lineTo(0.27, 0.32); q.lineTo(-0.25, 0.32); }, A); dot(c, -0.03, 0.04, 0.1, B); dot(c, 0.21, 0.04, 0.1, B); dot(c, 0.0, 0.04, 0.04, '#ffb52e'); dot(c, 0.24, 0.04, 0.04, '#ffb52e'); for (let i = 0; i < 4; i++) line(c, [-0.1 + i * 0.1, 0.2, -0.1 + i * 0.1, 0.32], 0.025, B); break;
      case 4: legs(4, 0.26, 0.2, B); path(c, (q) => { q.moveTo(-0.36, 0.28); q.lineTo(-0.3, -0.05); q.lineTo(-0.16, 0.02); q.lineTo(-0.08, -0.25); q.lineTo(0.07, 0.0); q.lineTo(0.2, -0.16); q.lineTo(0.38, 0.28); }, A); path(c, (q) => { q.moveTo(0.07, 0.0); q.lineTo(0.2, -0.16); q.lineTo(0.38, 0.28); q.lineTo(0.05, 0.28); }, '#9ed3ec'); eyes(0.1, 0.13, 0.055, '#24507e'); brow(0.1, 0.09); break;
      case 5: legs(4, 0.3, 0.17, B); path(c, (q) => { q.arc(-0.03, 0.31, 0.36, Math.PI, 0); }, A); path(c, (q) => { q.moveTo(-0.03, -0.05); q.quadraticCurveTo(0.3, 0, 0.33, 0.31); q.lineTo(-0.03, 0.31); }, '#a87a2c'); dot(c, -0.16, 0.12, 0.05, '#3aa598'); dot(c, 0.1, 0.12, 0.05, '#7fe0c8'); dot(c, 0.33, 0.2, 0.12, B); dot(c, 0.37, 0.17, 0.045, '#7fe0c8'); break;
      case 6: path(c, (q) => { q.moveTo(-0.22, 0.1); q.quadraticCurveTo(-0.5, 0.02 + w, -0.62, -0.18 + w * 2); q.quadraticCurveTo(-0.52, 0.3, -0.2, 0.33); }, B); legs(3, 0.28, 0.17, '#d1301c'); box(c, -0.36, 0.02, 0.64, 0.32, 0.15, A); oval(c, 0.29, 0.06, 0.18, 0.14, 0, A); for (let i = 0; i < 4; i++) poly(c, [-0.28 + i * 0.14, 0.04, -0.21 + i * 0.14, -0.12 - (i & 1) * 0.05 + w, -0.14 + i * 0.14, 0.04], B); eyes(0.22, 0.02, 0.045); break;
      case 7: c.save(); c.translate(0, 0.12); c.rotate(t * 2.4); path(c, (q) => { for (let i = 0; i < 20; i++) { const a = (i / 20) * TAU, r = i % 4 < 2 ? 0.37 : 0.28; q.lineTo(cos(a) * r, sin(a) * r); } }, A); c.restore(); dot(c, 0, 0.12, 0.22, B); eyes(-0.07, 0.1, 0.06); brow(-0.07, 0.05); break;
      case 9: path(c, (q) => { q.moveTo(-0.42, 0.45); q.quadraticCurveTo(-0.3, 0.2, 0.1, 0.24); q.quadraticCurveTo(0.24, 0.22, 0.24, 0.02); q.quadraticCurveTo(0.44, 0, 0.44, 0.22); q.quadraticCurveTo(0.46, 0.42, 0.3, 0.45); }, A); dot(c, -0.1, 0.07, 0.29, B); c.beginPath(); for (let a = 0; a < 10; a += 0.4) c.lineTo(-0.1 + cos(a) * a * 0.026, 0.07 + sin(a) * a * 0.026); c.lineWidth = 0.05; c.strokeStyle = '#ffd9a8'; c.stroke(); line(c, [0.29, 0.04, 0.27, -0.14], 0.035, A); line(c, [0.38, 0.05, 0.42, -0.12], 0.035, A); dot(c, 0.27, -0.15, 0.05, '#1f0f26'); dot(c, 0.42, -0.13, 0.05, '#1f0f26'); break;
      default:
    }
    c.restore();
  };
  S.gloam = function (c, t, flash) {
    c.save(); c.translate(0, sin(t * 2) * 0.06);
    const g = c.createRadialGradient(0, 0, 0.05, 0, 0, 0.6); g.addColorStop(0, 'rgba(150,120,255,.5)'); g.addColorStop(1, 'rgba(150,120,255,0)'); c.fillStyle = g; c.fillRect(-0.7, -0.7, 1.4, 1.4);
    path(c, (q) => { q.moveTo(-0.32, 0.08); q.bezierCurveTo(-0.34, -0.44, 0.34, -0.44, 0.32, 0.08); for (let i = 0; i < 4; i++) { const x = 0.32 - i * 0.16; q.quadraticCurveTo(x - 0.03, 0.46 + sin(t * 5 + i) * 0.07, x - 0.08, 0.26); q.quadraticCurveTo(x - 0.12, 0.2, x - 0.16, 0.28); } }, flash ? '#fff' : '#120f36');
    const b = (t * 0.37) % 1 < 0.05 ? 0.15 : 1; for (const x of [-0.12, 0.12]) { oval(c, x, -0.07, 0.07, 0.085 * b, 0, '#efe6ff'); oval(c, x, -0.05, 0.03, 0.045 * b, 0, '#7a4fe0'); } c.restore();
  };
  S.moth = function (c, t, col) {
    const f = Math.abs(sin(t * 16)); c.save(); c.rotate(sin(t * 1.4) * 0.25);
    for (const s of [-1, 1]) { oval(c, s * (0.05 + 0.1 * f), -0.045, 0.045 + 0.1 * f, 0.13, s * 0.5, col); oval(c, s * (0.04 + 0.07 * f), 0.075, 0.03 + 0.065 * f, 0.075, s * -0.5, mix(col, '#ffffff', 0.5)); }
    oval(c, 0, 0, 0.032, 0.11, 0, '#fffbe8'); c.restore();
  };

  /* ---------- Things that move in the ground ---------- */
  S.pressHead = function (c, len, shake, t) { // hangs from the block above; 0,0 is that block's lower edge centre
    const x = shake ? sin(t * 70) * 0.03 : 0; if (shake) len += 0.2;
    if (len > 0.02) { box(c, x - 0.13, -0.05, 0.26, len, 0, '#8fa89a'); box(c, x + 0.03, -0.05, 0.1, len, 0, '#5f7d6b'); }
    box(c, x - 0.46, len - 0.12, 0.92, 0.3, 0.05, '#cf9d47'); box(c, x - 0.46, len + 0.06, 0.92, 0.12, 0.04, shake && sin(t * 26) > -0.2 ? '#ff5a4e' : '#7f5723');
    if (shake) for (let k = 0; k < 4; k++) { const f = (t * 2.4 + k / 4) % 1; c.globalAlpha = (1 - f) * 0.7; dot(c, (k & 1 ? 0.45 : -0.45) * (1 + f * 0.5), len - 0.05 - f * 0.15, 0.05 + f * 0.11, '#f4eef4'); c.globalAlpha = 1; }
    for (let k = 0; k < 5; k++) poly(c, [x - 0.44 + k * 0.176, len + 0.17, x - 0.264 + k * 0.176, len + 0.17, x - 0.352 + k * 0.176, len + 0.27], '#d5dee6');
  };
  S.bomb = function (c, t, left) {
    const s = 1 + (left < 0.45 ? sin(t * 40) * 0.12 : 0); c.save(); c.scale(s, s); c.translate(0, 0.14);
    dot(c, 0, 0, 0.24, left < 0.45 && sin(t * 40) > 0 ? '#ff5a4e' : '#3a2a48'); c.beginPath(); c.arc(0, 0, 0.15, 3.5, 4.5); c.lineWidth = 0.045; c.strokeStyle = '#b9a9cf'; c.lineCap = 'round'; c.stroke();
    box(c, -0.06, -0.31, 0.12, 0.1, 0.02, '#5c4666'); c.beginPath(); c.moveTo(0, -0.3); c.quadraticCurveTo(0.03, -0.44, 0.13, -0.44); c.lineWidth = 0.035; c.strokeStyle = '#c98a4a'; c.stroke(); glint(c, 0.14, -0.44, 0.13 + sin(t * 50) * 0.04, '#ffd76a'); c.restore();
  };
  S.sack = function (c, t) { c.save(); c.translate(0, 0.08 + sin(t * 2.4) * 0.03); path(c, (q) => { q.moveTo(-0.1, -0.2); q.bezierCurveTo(-0.4, 0, -0.42, 0.36, 0, 0.36); q.bezierCurveTo(0.42, 0.36, 0.4, 0, 0.1, -0.2); }, '#c47a3c'); path(c, (q) => { q.moveTo(0.1, -0.2); q.bezierCurveTo(0.4, 0, 0.42, 0.36, 0, 0.36); q.bezierCurveTo(0.26, 0.26, 0.22, 0, 0.1, -0.2); }, '#9c5a2a'); poly(c, [-0.17, -0.33, 0.17, -0.33, 0.08, -0.18, -0.08, -0.18], '#e29b58'); box(c, -0.12, -0.22, 0.24, 0.07, 0.03, '#ffd23f'); dot(c, 0, 0.12, 0.1, '#ffd23f'); dot(c, 0, 0.12, 0.055, '#e0a21c'); c.restore(); };
  S.dart = function (c, d) { c.save(); c.scale(d, 1); line(c, [-0.28, 0, 0.2, 0], 0.05, '#7fe0c8'); poly(c, [0.18, -0.1, 0.38, 0, 0.18, 0.1], '#ffd98a'); poly(c, [-0.36, -0.1, -0.2, 0, -0.36, 0.1], '#ff7a59'); c.restore(); };
  S.boot = function (c, col) { box(c, -0.1, -0.2, 0.16, 0.3, 0.04, col); box(c, -0.1, 0.0, 0.28, 0.12, 0.05, col); };

  /* A worker mole: crews and depot hands */
  S.worker = function (c, t, i, face) {
    const b = Math.abs(sin(t * 3 + i * 1.7)) * 0.03; c.save(); c.scale(face * 0.72, 0.72); c.translate(0, -b);
    oval(c, -0.12, 0.44, 0.1, 0.055, 0, '#e2727f'); oval(c, 0.12, 0.44, 0.1, 0.055, 0, '#ff9da8');
    path(c, (q) => { q.moveTo(0, -0.28); q.bezierCurveTo(0.3, -0.28, 0.35, 0.1, 0.32, 0.26); q.bezierCurveTo(0.28, 0.45, -0.28, 0.45, -0.32, 0.26); q.bezierCurveTo(-0.35, 0.1, -0.3, -0.28, 0, -0.28); }, ['#8a6a55', '#5f6a7c', '#7c5a66', '#6b7a5a', '#8b7a8f'][i % 5]);
    box(c, -0.3, 0.12, 0.6, 0.24, 0.09, ['#ff8a5e', '#3aa598', '#5b6cff', '#e0a21c', '#d45c8c'][i % 5]); oval(c, 0.22, -0.03, 0.16, 0.1, 0.1, '#c9a9a6'); dot(c, 0.37, -0.05, 0.06, '#ff8fa3'); oval(c, 0.1, -0.08, 0.035, 0.045, 0, '#1f0f26');
    path(c, (q) => { q.moveTo(-0.27, -0.14); q.bezierCurveTo(-0.26, -0.46, 0.26, -0.46, 0.27, -0.14); }, '#ffd23f'); box(c, -0.3, -0.18, 0.66, 0.07, 0.03, '#ffe27a'); c.restore();
  };

  /* ---------- Depots: a 7 by 4 room, top left corner at 0,0 ---------- */
  S.depot = function (c, k, t, on, crew, tube) {
    const p = DH.BIOMES[Math.min(9, k - 1)].pal, wood = '#9a6238', dark = '#6f4225', lit = '#c98a55';
    for (const x of [0.12, 6.72]) { box(c, x, 0, 0.17, 4, 0, wood); box(c, x + 0.11, 0, 0.06, 4, 0, dark); }
    box(c, 0, 0.04, 7, 0.17, 0, wood); box(c, 0, 0.16, 7, 0.05, 0, dark); poly(c, [0.29, 0.21, 0.29, 0.7, 0.8, 0.21], dark); poly(c, [6.72, 0.21, 6.72, 0.7, 6.2, 0.21], dark);
    // sign
    line(c, [1.15, 0.2, 1.15, 0.5], 0.035, dark); line(c, [2.25, 0.2, 2.25, 0.5], 0.035, dark);
    box(c, 0.72, 0.48, 1.96, 0.72, 0.09, dark); box(c, 0.77, 0.52, 1.86, 0.62, 0.07, on ? '#fff4dc' : '#c9b79a'); say(c, k * 100 + ' m', 1.7, 0.85, 0.44, '#2a1433', S.TITLE);
    // lift
    for (const x of [2.93, 4.02]) box(c, x, 0, 0.05, 4, 0, '#5c5470');
    // lamp
    line(c, [5.2, 0.2, 5.2, 0.52], 0.03, dark); poly(c, [4.95, 0.62, 5.45, 0.62, 5.36, 0.5, 5.04, 0.5], '#4a2c52'); box(c, 5.03, 0.62, 0.34, 0.34, 0.05, on ? '#fff0a8' : '#6d5f56'); box(c, 4.97, 0.95, 0.46, 0.07, 0.02, '#4a2c52');
    // crates and a bench
    box(c, 0.45, 3.3, 0.7, 0.7, 0.04, wood); line(c, [0.5, 3.35, 1.1, 3.95], 0.07, dark); box(c, 0.45, 3.3, 0.7, 0.08, 0.02, lit); box(c, 0.45, 3.92, 0.7, 0.08, 0.02, dark);
    box(c, 1.2, 3.5, 0.5, 0.5, 0.04, '#8a5630'); box(c, 1.2, 3.5, 0.5, 0.07, 0.02, lit); if (on) { P.gem(c, (k - 1) * 3, 1.34, 3.42, 0.11, 0.3); P.gem(c, (k - 1) * 3, 1.55, 3.4, 0.12, -0.4); }
    if (tube) { path(c, (q) => { q.moveTo(6.1, 0.2); q.lineTo(6.1, 2.6); q.quadraticCurveTo(6.1, 3, 5.8, 3); q.lineTo(5.6, 3); q.lineTo(5.6, 3.3); q.lineTo(5.9, 3.3); q.quadraticCurveTo(6.42, 3.3, 6.42, 2.6); q.lineTo(6.42, 0.2); }, 'rgba(170,224,238,.72)'); line(c, [6.18, 0.3, 6.18, 2.6], 0.05, 'rgba(255,255,255,.7)'); box(c, 5.48, 2.92, 0.16, 0.46, 0.04, '#4a2c52'); const f = (t * 0.5) % 1; box(c, 6.15, 2.5 - f * 2.4, 0.22, 0.3, 0.08, '#ff5a4e'); }
    for (let i = 0; i < crew; i++) { const x = 4.45 + (i % 3) * 0.72 + sin(t * 0.7 + i * 2) * 0.16, y = 3.68; c.save(); c.translate(x, y); S.worker(c, t, i + k, cos(t * 0.7 + i * 2) > 0 ? 1 : -1); c.restore(); }
    if (!on) { c.fillStyle = 'rgba(0,0,0,.18)'; c.fillRect(0, 0, 7, 4); }
    void p;
  };
  S.cage = function (c, t) { // the lift car, centred on Pip
    line(c, [0, -9, 0, -0.62], 0.05, '#c9bfd6'); poly(c, [-0.5, -0.5, 0, -0.68, 0.5, -0.5], '#5c5470'); box(c, -0.52, -0.54, 1.04, 0.1, 0.03, '#8a8298'); box(c, -0.52, 0.44, 1.04, 0.12, 0.03, '#8a8298');
    for (const x of [-0.49, 0.43]) box(c, x, -0.5, 0.06, 1, 0, '#8a8298'); for (const x of [-0.25, 0.22]) box(c, x, -0.5, 0.025, 1, 0, 'rgba(138,130,152,.55)');
  };

  /* ---------- Landmarks: 9 by 5 rooms, top left corner at 0,0 ---------- */
  const lantern = (c, x, y, len, col) => { line(c, [x, y, x, y + len], 0.025, '#5c4666'); poly(c, [x - 0.17, y + len + 0.08, x, y + len - 0.04, x + 0.17, y + len + 0.08], '#4a2c52'); box(c, x - 0.13, y + len + 0.08, 0.26, 0.27, 0.05, col || '#ffe08a'); box(c, x - 0.16, y + len + 0.33, 0.32, 0.06, 0.02, '#4a2c52'); };
  const LAND = [
    (c) => { // the old tea table
      for (let i = 0; i < 9; i++) { const x = 0.3 + i * 1.05, y = 0.3 + sin((i / 8) * Math.PI) * 0.45; poly(c, [x - 0.2, y, x + 0.2, y + 0.02, x, y + 0.38], ['#ff5a4e', '#ffd23f', '#5fd0ff', '#7be08a'][i % 4]); }
      c.beginPath(); c.moveTo(0, 0.2); c.quadraticCurveTo(4.5, 1.25, 9, 0.2); c.lineWidth = 0.03; c.strokeStyle = '#d9b98c'; c.stroke();
      for (const [x, f] of [[1.75, 1], [7.25, -1]]) { c.save(); c.translate(x, 5); c.scale(f, 1); box(c, -0.55, -2.35, 0.17, 2.35, 0.05, '#8a5630'); box(c, -0.55, -2.35, 0.17, 0.12, 0.04, '#c98a55'); box(c, -0.55, -1.15, 1.15, 0.2, 0.05, '#a86f3f'); box(c, 0.42, -1, 0.14, 1, 0.03, '#8a5630'); box(c, -0.5, -1.34, 1.02, 0.22, 0.1, '#e0567f'); c.restore(); }
      box(c, 4.36, 3.1, 0.28, 1.9, 0.05, '#8a5630'); for (const s of [-1, 1]) path(c, (q) => { q.moveTo(4.5, 4.55); q.quadraticCurveTo(4.5 + s * 0.9, 4.65, 4.5 + s * 1.15, 5); q.lineTo(4.5 + s * 0.8, 5); q.quadraticCurveTo(4.5 + s * 0.5, 4.8, 4.5, 4.85); }, '#6f4225');
      path(c, (q) => { q.moveTo(2.55, 3.0); q.lineTo(6.45, 3.0); q.lineTo(6.6, 3.7); for (let i = 0; i < 6; i++) q.quadraticCurveTo(6.6 - i * 0.7 - 0.35, 4.0, 6.6 - (i + 1) * 0.7, 3.7); }, '#fff4e4'); c.save(); c.clip(); for (let i = 0; i < 10; i++) for (let j = 0; j < 3; j++) if ((i + j) & 1) box(c, 2.3 + i * 0.45, 3 + j * 0.36, 0.45, 0.36, 0, '#ff8f9c'); c.restore(); box(c, 2.45, 2.88, 4.1, 0.16, 0.06, '#c98a55');
      path(c, (q) => { q.ellipse(4.45, 2.5, 0.5, 0.4, 0, 0, TAU); }, '#5fbfd0'); path(c, (q) => { q.moveTo(4.9, 2.4); q.quadraticCurveTo(5.2, 2.4, 5.35, 2.1); q.lineTo(5.45, 2.2); q.quadraticCurveTo(5.3, 2.6, 4.9, 2.65); }, '#5fbfd0'); c.beginPath(); c.arc(3.92, 2.48, 0.19, 1, 5.3); c.lineWidth = 0.08; c.strokeStyle = '#3d93a8'; c.stroke(); dot(c, 4.45, 2.06, 0.09, '#ffd23f'); oval(c, 4.3, 2.35, 0.12, 0.07, -0.5, '#c9f1f7');
      for (const x of [3.1, 5.95]) { path(c, (q) => { q.moveTo(x - 0.23, 2.58); q.lineTo(x + 0.23, 2.58); q.quadraticCurveTo(x + 0.18, 2.9, x, 2.9); q.quadraticCurveTo(x - 0.18, 2.9, x - 0.23, 2.58); }, '#fff'); c.beginPath(); c.arc(x + 0.25, 2.68, 0.08, -1.5, 1.6); c.lineWidth = 0.045; c.strokeStyle = '#fff'; c.stroke(); }
      lantern(c, 0.7, 0, 1.1); lantern(c, 8.3, 0, 1.1);
    },
    (c) => { // kiln
      const br = (x, y, w, h, n) => box(c, x, y, w, h, 0.04, n);
      path(c, (q) => { q.moveTo(2.1, 5); q.lineTo(2.1, 3); q.bezierCurveTo(2.1, 0.7, 6.9, 0.7, 6.9, 3); q.lineTo(6.9, 5); }, '#b5533c'); c.save(); c.clip();
      for (let j = 0; j < 12; j++) for (let i = 0; i < 12; i++) { const o = j & 1 ? 0.22 : 0; br(2 + i * 0.45 + o, 1 + j * 0.35, 0.41, 0.31, DH.hash(i, j, 5) < 0.35 ? '#e08a62' : DH.hash(i, j, 5) < 0.6 ? '#a84831' : '#cf6a48'); } c.restore();
      box(c, 5.5, 0, 0.8, 1.7, 0, '#a84831'); box(c, 5.4, 0.0, 1, 0.24, 0, '#7d2f22'); box(c, 5.95, 0.24, 0.35, 1.2, 0, '#8a3a2a');
      path(c, (q) => { q.moveTo(3.3, 5); q.lineTo(3.3, 3.8); q.bezierCurveTo(3.3, 2.5, 5.7, 2.5, 5.7, 3.8); q.lineTo(5.7, 5); }, '#7d2f22'); path(c, (q) => { q.moveTo(3.55, 5); q.lineTo(3.55, 3.85); q.bezierCurveTo(3.55, 2.8, 5.45, 2.8, 5.45, 3.85); q.lineTo(5.45, 5); }, '#ff8a3c'); path(c, (q) => { q.moveTo(3.8, 5); q.lineTo(3.8, 4.0); q.bezierCurveTo(3.8, 3.1, 5.2, 3.1, 5.2, 4.0); q.lineTo(5.2, 5); }, '#ffd27a');
      for (const X of [0.15, 7.25]) { box(c, X, 2.2, 1.6, 0.12, 0.02, '#8a5630'); box(c, X, 3.5, 1.6, 0.12, 0.02, '#8a5630'); box(c, X + 0.08, 2.2, 0.1, 2.8, 0, '#6f4225'); box(c, X + 1.42, 2.2, 0.1, 2.8, 0, '#6f4225'); [[0.42, 2.2, '#3aa598'], [1.08, 2.2, '#ffe0bd'], [0.42, 3.5, '#e98458'], [1.08, 3.5, '#5463c6'], [0.75, 5, '#ffe0bd']].forEach(([x, y, k], i) => { path(c, (q) => { q.moveTo(X + x - 0.12, y - 0.6); q.quadraticCurveTo(X + x - 0.36, y - 0.26, X + x - 0.15, y); q.lineTo(X + x + 0.15, y); q.quadraticCurveTo(X + x + 0.36, y - 0.26, X + x + 0.12, y - 0.6); }, k); box(c, X + x - 0.16, y - 0.68, 0.32, 0.1, 0.03, mix(k, '#ffffff', 0.4)); if (i & 1) box(c, X + x - 0.22, y - 0.33, 0.44, 0.07, 0, '#7d2f22'); }); }
    },
    (c) => { // the great glowcap
      path(c, (q) => { q.moveTo(3.95, 5); q.bezierCurveTo(4.25, 4, 4.1, 2.6, 4.0, 1.9); q.lineTo(5.0, 1.9); q.bezierCurveTo(4.9, 2.6, 4.75, 4, 5.1, 5); }, '#b79cf0'); path(c, (q) => { q.moveTo(4.6, 5); q.bezierCurveTo(4.75, 4, 4.7, 2.6, 4.65, 1.9); q.lineTo(5.0, 1.9); q.bezierCurveTo(4.9, 2.6, 4.75, 4, 5.1, 5); }, '#8d70cc');
      path(c, (q) => { q.moveTo(2.4, 2.1); q.quadraticCurveTo(4.5, 3.0, 6.6, 2.1); q.quadraticCurveTo(4.5, 1.6, 2.4, 2.1); }, '#b7fff0'); for (let i = 0; i < 11; i++) line(c, [4.5 + (i - 5) * 0.1, 1.9, 4.5 + (i - 5) * 0.38, 2.42 - Math.abs(i - 5) * 0.045], 0.03, '#5fcfbd');
      path(c, (q) => { q.moveTo(1.0, 2.05); q.bezierCurveTo(1.0, -0.4, 8.0, -0.4, 8.0, 2.05); q.quadraticCurveTo(6.5, 2.35, 4.5, 2.1); q.quadraticCurveTo(2.5, 2.35, 1.0, 2.05); }, '#3fe0c5'); path(c, (q) => { q.moveTo(8.0, 2.05); q.bezierCurveTo(8.0, 0.6, 6.6, 0.25, 5.4, 0.23); q.bezierCurveTo(7, 0.8, 6.9, 1.6, 6.2, 2.24); q.quadraticCurveTo(7.3, 2.2, 8.0, 2.05); }, '#1fb7a4');
      for (const [x, y, r] of [[2.6, 1.3, 0.34], [3.9, 0.7, 0.26], [4.7, 1.45, 0.4], [6.1, 0.95, 0.28], [6.9, 1.6, 0.2], [1.75, 1.7, 0.16], [3.45, 1.75, 0.18]]) oval(c, x, y, r, r * 0.72, 0, '#d5fff5');
      for (const [x, s] of [[0.6, 1], [1.6, 0.6], [2.6, 0.8], [6.7, 0.7], [7.6, 1.1], [8.4, 0.6]]) { box(c, x - 0.07 * s, 5 - 0.75 * s, 0.14 * s, 0.75 * s, 0.05 * s, '#d9fff6'); path(c, (q) => { q.moveTo(x - 0.4 * s, 5 - 0.68 * s); q.bezierCurveTo(x - 0.36 * s, 5 - 1.2 * s, x + 0.36 * s, 5 - 1.2 * s, x + 0.4 * s, 5 - 0.68 * s); }, x > 5 ? '#e0567f' : '#5ff2d6'); }
    },
    (c) => { // the skull
      const B = '#f3ead0', D = '#cdbf9c', K = '#241f1a';
      path(c, (q) => { q.moveTo(0.7, 3.2); q.bezierCurveTo(0.4, 1.4, 2.2, 0.35, 4.6, 0.35); q.bezierCurveTo(6.6, 0.35, 7.5, 1.3, 8.6, 2.5); q.bezierCurveTo(9, 3.1, 8.6, 3.55, 7.9, 3.55); q.lineTo(3.2, 3.45); q.quadraticCurveTo(2.7, 4.4, 1.7, 4.3); q.quadraticCurveTo(0.8, 4.2, 0.7, 3.2); }, B);
      path(c, (q) => { q.moveTo(0.7, 3.2); q.quadraticCurveTo(0.8, 4.2, 1.7, 4.3); q.quadraticCurveTo(2.7, 4.4, 3.2, 3.45); q.lineTo(7.9, 3.55); q.quadraticCurveTo(8.7, 3.55, 8.75, 3.0); q.quadraticCurveTo(6, 3.35, 3.4, 3.0); q.quadraticCurveTo(2, 3.8, 0.7, 3.2); }, D);
      path(c, (q) => { q.ellipse(3.9, 1.75, 0.85, 0.72, -0.15, 0, TAU); }, K); path(c, (q) => { q.ellipse(7.2, 2.2, 0.36, 0.17, 0.5, 0, TAU); }, K); path(c, (q) => { q.ellipse(1.85, 2.3, 0.45, 0.6, 0.25, 0, TAU); }, D); dot(c, 3.9, 1.8, 0.16, '#ffb52e'); dot(c, 3.94, 1.76, 0.07, '#fff3a0');
      for (let i = 0; i < 8; i++) { const x = 3.6 + i * 0.6, n = 0.42 + (i % 3) * 0.12; path(c, (q) => { q.moveTo(x - 0.17, 3.45); q.quadraticCurveTo(x - 0.1, 3.45 + n * 0.7, x + 0.04, 3.45 + n); q.quadraticCurveTo(x + 0.12, 3.45 + n * 0.5, x + 0.17, 3.45); }, '#fffaf0'); }
      path(c, (q) => { q.moveTo(1.5, 4.3); q.quadraticCurveTo(2.2, 4.72, 3, 4.75); q.lineTo(7.9, 4.62); q.quadraticCurveTo(8.5, 4.7, 8.2, 5); q.lineTo(1.6, 5); q.quadraticCurveTo(1.2, 4.7, 1.5, 4.3); }, D); for (let i = 0; i < 6; i++) if (i !== 1) poly(c, [3.35 + i * 0.75, 4.75, 3.65 + i * 0.75, 4.73, 3.5 + i * 0.75, 4.35], '#fffaf0');
      for (let i = 0; i < 3; i++) { const x = 0.62 - i * 0.3, y = 1.35 - i * 0.42; oval(c, x, y, 0.3, 0.22, 0.9, i & 1 ? B : D); poly(c, [x - 0.16, y - 0.06, x + 0.02, y - 0.62, x + 0.14, y - 0.1], i & 1 ? B : D); }
    },
    (c) => { // the frozen fall
      path(c, (q) => { q.moveTo(2.2, 0); q.bezierCurveTo(2.6, 1.5, 2.1, 3.2, 2.5, 5); q.lineTo(6.5, 5); q.bezierCurveTo(6.9, 3.2, 6.4, 1.6, 6.8, 0); }, 'rgba(160,222,246,.9)');
      for (let i = 0; i < 9; i++) { const x = 2.45 + i * 0.47; path(c, (q) => { q.moveTo(x, 0); q.bezierCurveTo(x + 0.18, 1.6, x - 0.12, 3, x + 0.06, 5); q.lineTo(x + 0.2, 5); q.bezierCurveTo(x + 0.06, 3, x + 0.36, 1.6, x + 0.2, 0); }, i % 3 === 0 ? '#ffffff' : i % 3 === 1 ? '#7cc4e8' : '#d5f3ff'); }
      for (let i = 0; i < 12; i++) { const x = 0.2 + i * 0.78; if (x > 2 && x < 6.8) continue; const n = 0.7 + DH.hash(i, 3, 9) * 1.4; poly(c, [x - 0.2, 0, x + 0.2, 0, x, n], '#e2f7ff'); poly(c, [x + 0.02, 0, x + 0.2, 0, x, n], '#9ed3ec'); }
      for (const [x, s] of [[1.0, 1], [1.75, 0.65], [7.4, 0.8], [8.2, 1.1]]) { poly(c, [x - 0.3 * s, 5, x - 0.24 * s, 5 - 1.1 * s, x, 5 - 1.6 * s, x + 0.26 * s, 5 - 1 * s, x + 0.3 * s, 5], '#8fd6f5'); poly(c, [x, 5 - 1.6 * s, x + 0.26 * s, 5 - 1 * s, x + 0.3 * s, 5, x + 0.03 * s, 5], '#4f9fd0'); poly(c, [x - 0.24 * s, 5 - 1.1 * s, x, 5 - 1.6 * s, x - 0.04 * s, 5 - 1 * s], '#fff'); }
      path(c, (q) => { q.moveTo(1.6, 5); q.quadraticCurveTo(2.4, 4.45, 3.4, 4.75); q.quadraticCurveTo(3.8, 4.9, 3.9, 5); }, '#fff'); path(c, (q) => { q.moveTo(7.4, 5); q.quadraticCurveTo(6.6, 4.45, 5.6, 4.75); q.quadraticCurveTo(5.2, 4.9, 5.1, 5); }, '#fff');
      path(c, (q) => { q.moveTo(3.95, 5); q.lineTo(3.95, 4.3); q.quadraticCurveTo(4.5, 3.7, 5.05, 4.3); q.lineTo(5.05, 5); }, '#16365c');
    },
    (c) => { // the smallest house
      for (const x of [0.9, 8.1]) { box(c, x - 0.06, 1.7, 0.12, 3.3, 0, '#d9a441'); box(c, x - 0.2, 4.82, 0.4, 0.18, 0.03, '#a87a2c'); poly(c, [x - 0.26, 1.1, x + 0.26, 1.1, x + 0.17, 1.75, x - 0.17, 1.75], '#ffe69a'); poly(c, [x - 0.34, 1.12, x, 0.8, x + 0.34, 1.12], '#d9a441'); }
      box(c, 2.6, 2.3, 3.8, 2.7, 0, '#c39c4c'); for (let j = 0; j < 7; j++) for (let i = 0; i < 8; i++) if (DH.hash(i, j, 12) < 0.4) box(c, 2.62 + i * 0.47 + (j & 1) * 0.12, 2.36 + j * 0.38, 0.42, 0.32, 0.03, DH.hash(i, j, 13) < 0.5 ? '#d9b765' : '#a8843c'); box(c, 6.0, 2.3, 0.4, 2.7, 0, 'rgba(80,50,20,.25)');
      poly(c, [2.1, 2.4, 4.5, 0.5, 6.9, 2.4], '#17635f'); poly(c, [4.5, 0.5, 6.9, 2.4, 5.3, 2.4], '#0f4a4a'); box(c, 5.6, 0.75, 0.42, 0.9, 0, '#8d7a45'); box(c, 5.52, 0.68, 0.58, 0.14, 0.03, '#d9b765');
      box(c, 3.93, 2.6, 1.14, 0.46, 0.05, '#fff0c9'); say(c, 'PIP', 4.5, 2.85, 0.38, '#5d4215', S.TITLE);
      path(c, (q) => { q.moveTo(4.02, 4.75); q.lineTo(4.02, 3.7); q.bezierCurveTo(4.02, 3.05, 4.98, 3.05, 4.98, 3.7); q.lineTo(4.98, 4.75); }, '#7c4620'); line(c, [4.5, 3.25, 4.5, 4.75], 0.03, '#4a2612'); dot(c, 4.84, 4.05, 0.05, '#ffd23f'); box(c, 3.8, 4.72, 1.4, 0.28, 0.04, '#8d7a45');
      for (const x of [2.95, 5.4]) { box(c, x, 3.35, 0.65, 0.75, 0.04, '#4a2612'); box(c, x + 0.06, 3.41, 0.53, 0.63, 0.02, '#ffe69a'); line(c, [x + 0.325, 3.41, x + 0.325, 4.04], 0.04, '#4a2612'); line(c, [x + 0.06, 3.72, x + 0.59, 3.72], 0.04, '#4a2612'); box(c, x - 0.06, 4.1, 0.77, 0.16, 0.03, '#7c4620'); for (let i = 0; i < 4; i++) dot(c, x + 0.08 + i * 0.17, 4.07, 0.08, ['#ff8f9c', '#ffd23f'][i & 1]); }
    },
    (c) => { // the forge
      path(c, (q) => { q.moveTo(0.3, 5); q.lineTo(0.3, 2.2); q.lineTo(1.0, 1.4); q.lineTo(1.0, 0); q.lineTo(2.3, 0); q.lineTo(2.3, 1.4); q.lineTo(3.0, 2.2); q.lineTo(3.0, 5); }, '#4a3f56'); path(c, (q) => { q.moveTo(2.3, 0); q.lineTo(2.3, 1.4); q.lineTo(3.0, 2.2); q.lineTo(3.0, 5); q.lineTo(2.5, 5); q.lineTo(2.5, 2.2); q.lineTo(1.9, 1.4); q.lineTo(1.9, 0); }, '#332a3d');
      path(c, (q) => { q.moveTo(0.75, 4.4); q.lineTo(0.75, 3.4); q.bezierCurveTo(0.75, 2.6, 2.55, 2.6, 2.55, 3.4); q.lineTo(2.55, 4.4); }, '#ff7a2e'); path(c, (q) => { q.moveTo(1.0, 4.4); q.quadraticCurveTo(1.0, 3.5, 1.35, 3.25); q.quadraticCurveTo(1.4, 3.6, 1.65, 3.0); q.quadraticCurveTo(1.85, 3.6, 2.0, 3.35); q.quadraticCurveTo(2.35, 3.7, 2.3, 4.4); }, '#ffd76a'); box(c, 0.2, 4.35, 2.9, 0.22, 0.04, '#6b5a80');
      // tool rack
      box(c, 6.0, 1.2, 2.6, 0.14, 0.03, '#8a5630'); [[6.3, '#b9c4d2'], [6.95, '#ff8a3c'], [7.6, '#b9c4d2'], [8.25, '#ffd76a']].forEach(([x, k], i) => { line(c, [x, 1.3, x, 2.4], 0.07, '#a86f3f'); if (i & 1) box(c, x - 0.2, 2.3, 0.4, 0.22, 0.04, k); else poly(c, [x - 0.16, 2.35, x + 0.16, 2.35, x + 0.05, 2.85, x - 0.05, 2.85], k); });
      // quench barrel, bellows
      path(c, (q) => { q.moveTo(7.2, 3.7); q.quadraticCurveTo(7.05, 4.4, 7.25, 5); q.lineTo(8.35, 5); q.quadraticCurveTo(8.55, 4.4, 8.4, 3.7); }, '#8a5630'); box(c, 7.12, 3.95, 1.36, 0.1, 0, '#4a3f56'); box(c, 7.14, 4.6, 1.32, 0.1, 0, '#4a3f56'); oval(c, 7.8, 3.7, 0.6, 0.13, 0, '#5fd0f0');
      // stump and anvil: the page lies on the anvil
      box(c, 3.95, 4.62, 1.1, 0.38, 0.05, '#7c4620'); path(c, (q) => { q.moveTo(3.35, 4.12); q.lineTo(5.3, 4.12); q.quadraticCurveTo(5.25, 4.36, 4.95, 4.4); q.quadraticCurveTo(4.75, 4.46, 4.95, 4.64); q.lineTo(4.05, 4.64); q.quadraticCurveTo(4.25, 4.46, 4.05, 4.38); q.quadraticCurveTo(3.6, 4.36, 3.35, 4.12); }, '#8492a6'); box(c, 3.6, 4.1, 1.7, 0.08, 0.03, '#c9d3df');
    },
    (c) => { // the great clock
      const cog = (x, y, r, n, k, h) => { path(c, (q) => { for (let i = 0; i < n * 4; i++) { const a = (i / (n * 4)) * TAU, R = i % 4 < 2 ? r : r * 0.84; q.lineTo(x + cos(a) * R, y + sin(a) * R); } }, k); dot(c, x, y, r * 0.62, h); dot(c, x, y, r * 0.2, k); };
      cog(1.3, 1.2, 0.95, 10, '#7f5723', '#22302f'); cog(7.75, 1.05, 0.85, 9, '#7f5723', '#22302f'); cog(0.95, 3.7, 1.15, 12, '#55705f', '#22302f'); cog(8.1, 3.75, 1.1, 12, '#55705f', '#22302f'); cog(2.35, 2.55, 0.55, 8, '#cf9d47', '#3e5548');
      box(c, 3.05, 2.2, 2.9, 2.8, 0.05, '#7f5723'); box(c, 3.3, 3.3, 2.4, 1.7, 0.04, '#1a2626'); dot(c, 4.5, 1.85, 1.75, '#7f5723'); dot(c, 4.5, 1.85, 1.6, '#ffd98a'); dot(c, 4.5, 1.85, 1.38, '#fffaf0');
      for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; line(c, [4.5 + sin(a) * 1.22, 1.85 - cos(a) * 1.22, 4.5 + sin(a) * (i % 3 ? 1.08 : 0.95), 1.85 - cos(a) * (i % 3 ? 1.08 : 0.95)], i % 3 ? 0.05 : 0.1, '#3e5548'); }
    },
    (c) => { // the sleeping moon
      for (const [x, y, r] of [[0.8, 0.8, 0.16], [2.0, 1.7, 0.1], [7.9, 0.7, 0.2], [8.4, 2.4, 0.11], [6.9, 1.4, 0.09], [0.6, 3.1, 0.12], [3.0, 0.5, 0.1]]) glint(c, x, y, r * 1.6, '#fff6c2');
      line(c, [0.8, 0.8, 2.0, 1.7, 3.0, 0.5], 0.02, '#94a4ff'); line(c, [6.9, 1.4, 7.9, 0.7, 8.4, 2.4], 0.02, '#94a4ff');
      // cloud bed
      for (const [x, y, r] of [[1.6, 4.7, 0.7], [2.6, 4.55, 0.85], [6.3, 4.55, 0.85], [7.3, 4.75, 0.65], [3.4, 4.85, 0.6], [5.6, 4.85, 0.6]]) dot(c, x, y, r, '#5463c6'); for (const [x, y, r] of [[1.5, 4.6, 0.55], [2.6, 4.4, 0.7], [6.35, 4.4, 0.7], [7.25, 4.62, 0.5]]) dot(c, x, y, r, '#7a89e8'); c.clearRect(1, 5, 7, 0.6);
      path(c, (q) => { q.arc(4.1, 2.3, 1.95, -1.05, 2.0); q.bezierCurveTo(4.9, 3.7, 5.2, 1.5, 5.07, 0.61); }, '#fff3c4'); path(c, (q) => { q.arc(4.1, 2.3, 1.95, 0.7, 2.0); q.bezierCurveTo(4.4, 3.9, 5.0, 3.6, 5.59, 3.556); }, '#e2c987');
      c.save(); c.translate(0.05, 0); c.beginPath(); c.arc(5.5, 2.05, 0.17, 0.35, 2.8); c.lineWidth = 0.06; c.strokeStyle = '#8a6a3a'; c.lineCap = 'round'; c.stroke(); c.beginPath(); c.arc(5.35, 2.85, 0.13, 0.2, 2.4); c.stroke(); oval(c, 5.72, 2.45, 0.13, 0.08, 0, '#ffb7a0'); c.restore();
      path(c, (q) => { q.moveTo(4.72, 0.72); q.quadraticCurveTo(5.6, 0.2, 6.6, 0.75); q.quadraticCurveTo(6.1, 0.85, 5.75, 1.35); }, '#ff5a4e'); dot(c, 6.62, 0.78, 0.14, '#fff'); path(c, (q) => { q.moveTo(4.62, 0.66); q.lineTo(4.8, 0.5); q.lineTo(5.9, 1.27); q.lineTo(5.72, 1.46); }, '#fff');
    },
    (c) => { // the upside-down garden: its floor is the ceiling
      c.save(); c.translate(9, 5); c.rotate(Math.PI); // drawn the usual way up, then turned over
      for (let i = 0; i < 9; i++) { const x = 0.15 + i; if (i === 4) continue; box(c, x, 3.95, 0.16, 1.05, 0.05, '#fffaf0'); poly(c, [x, 3.97, x + 0.08, 3.8, x + 0.16, 3.97], '#fffaf0'); box(c, x + 0.45, 3.95, 0.16, 1.05, 0.05, '#f0e2d2'); poly(c, [x + 0.45, 3.97, x + 0.53, 3.8, x + 0.61, 3.97], '#f0e2d2'); } box(c, 0, 4.2, 4, 0.12, 0, '#fffaf0'); box(c, 5, 4.2, 4, 0.12, 0, '#fffaf0'); box(c, 0, 4.62, 4, 0.12, 0, '#f0e2d2'); box(c, 5, 4.62, 4, 0.12, 0, '#f0e2d2');
      const flower = (x, h, k) => { line(c, [x, 5, x, 5 - h], 0.07, '#4f9f56'); oval(c, x + 0.14, 5 - h * 0.45, 0.16, 0.07, -0.5, '#6fbf5a'); oval(c, x - 0.14, 5 - h * 0.3, 0.16, 0.07, 0.5, '#6fbf5a'); for (let i = 0; i < 7; i++) dot(c, x + cos(i * 0.9) * 0.2, 5 - h + sin(i * 0.9) * 0.2, 0.13, k); dot(c, x, 5 - h, 0.13, '#ffd23f'); };
      flower(0.75, 2.1, '#ff8f9c'); flower(1.55, 1.5, '#fff'); flower(2.3, 2.5, '#ffb52e'); flower(6.8, 2.3, '#c77dff'); flower(7.6, 1.6, '#ff8f9c'); flower(8.35, 2.0, '#fff');
      box(c, 3.1, 3.6, 0.13, 1.4, 0, '#8a5630'); path(c, (q) => { q.moveTo(2.7, 3.7); q.lineTo(2.7, 3.2); q.quadraticCurveTo(2.7, 2.9, 3.0, 2.9); q.lineTo(3.7, 2.9); q.lineTo(3.7, 3.7); }, '#ff5a4e'); box(c, 3.62, 2.75, 0.06, 0.4, 0, '#ffd23f'); box(c, 3.5, 2.72, 0.2, 0.15, 0, '#ffd23f');
      say(c, 'PIP', 3.18, 3.35, 0.3, '#fff4e4', S.TITLE); c.restore();
    },
  ];
  S.landmark = (c, L) => LAND[L](c);
  /* The parts of a landmark that move */
  S.landmarkLive = function (c, L, t) {
    if (L === 1 || L === 6) { const x = L === 1 ? 4.5 : 1.65, y = L === 1 ? 4.2 : 3.9; for (let i = 0; i < 4; i++) { const f = (t * 0.6 + i * 0.25) % 1; dot(c, x + sin(t * 3 + i * 9) * 0.35, y - f * 1.1, 0.06 * (1 - f), '#fff3a0'); } }
    if (L === 7) {
      const h = t * 0.05, m = Math.floor(t * 1) * (TAU / 60) + Math.min(1, (t % 1) * 9) * 0; c.lineCap = 'round'; line(c, [4.5, 1.85, 4.5 + sin(h) * 0.62, 1.85 - cos(h) * 0.62], 0.11, '#3a2a48'); line(c, [4.5, 1.85, 4.5 + sin(m) * 1.05, 1.85 - cos(m) * 1.05], 0.07, '#ff5a4e'); dot(c, 4.5, 1.85, 0.12, '#3a2a48');
      const a = sin(t * 2.6) * 0.42; c.save(); c.translate(4.5, 3.35); c.rotate(a); line(c, [0, 0, 0, 0.72], 0.05, '#cf9d47'); dot(c, 0, 0.82, 0.22, '#ffd98a'); dot(c, 0.05, 0.86, 0.14, '#cf9d47'); c.restore();
    }
    if (L === 8) for (let i = 0; i < 3; i++) { const f = (t * 0.25 + i / 3) % 1; c.globalAlpha = 1 - f; say(c, 'z', 6.5 + f * 1.1, 2.0 - f * 1.4, 0.28 + f * 0.3, '#fff6c2', S.TITLE); c.globalAlpha = 1; }
  };
  /* Where each landmark throws light: x, y, radius, colour */
  S.LANDLIGHT = [[[0.7, 1.3, 2.4, '#ffe08a'], [8.3, 1.3, 2.4, '#ffe08a'], [4.5, 2.6, 3.4, '#ffe08a']], [[4.5, 4, 4.6, '#ffa04a']], [[4.5, 1.4, 5.4, '#5ff2d6']], [[3.9, 1.8, 3, '#ffb52e'], [4.5, 3, 3.6, '#ffeaa6']], [[4.5, 2.5, 4.6, '#c9f1ff']], [[0.9, 1.4, 3, '#ffd76a'], [8.1, 1.4, 3, '#ffd76a'], [4.5, 3.6, 3.4, '#ffe69a']], [[1.65, 3.8, 4.6, '#ff8a3c'], [6, 3, 3, '#ffb27c']], [[4.5, 1.9, 4.8, '#ffe9b0']], [[4.6, 2.3, 5.2, '#fff3c4']], [[4.5, 2.5, 5.4, '#ffd9a8']]];

  /* ---------- The garden and the lane. Ground level is y = 0 ---------- */
  const SKY = [
    { id: 'morning', a: '#ff9f8a', b: '#ffcaa8', c: '#fff0d2', h: ['#f0a9a0', '#d98d98', '#b3728c'], sun: '#fff6d8', sx: 0.72, sy: 0.6, cloud: '#fff3e6', tint: '#ffb59a', k: 0.08, star: 0, lit: 0 },
    { id: 'noon', a: '#5fb8ea', b: '#a3dcf5', c: '#e6f7ee', h: ['#a6d9c4', '#7fc3a0', '#5aa67f'], sun: '#fffbe0', sx: 0.3, sy: 0.22, cloud: '#ffffff', tint: '#ffffff', k: 0, star: 0, lit: 0 },
    { id: 'evening', a: '#51408f', b: '#d8667f', c: '#ffbe85', h: ['#a35c8a', '#76467d', '#4f3468'], sun: '#ffe2a0', sx: 0.2, sy: 0.72, cloud: '#ff9f94', tint: '#7a3f86', k: 0.3, star: 0.35, lit: 1 },
    { id: 'night', a: '#0f1236', b: '#272a68', c: '#53468f', h: ['#36366f', '#282858', '#1c1c42'], sun: '#fdf3cf', sx: 0.76, sy: 0.24, cloud: '#3a3b78', tint: '#1c1d55', k: 0.56, star: 1, lit: 1 },
  ];
  SKY.push({ ...SKY[3], id: 'last', one: 1 }); // last night: one window lit
  S.SKY = SKY;
  S.skyIndex = (trips) => (((trips | 0) % 4) + 4) % 4;
  S.sky = function (c, w, h, hz, T, i, t, px) { // screen pixels; hz = the horizon
    const s = SKY[i], g = c.createLinearGradient(0, Math.min(0, hz - 9 * T), 0, hz); g.addColorStop(0, s.a); g.addColorStop(0.6, s.b); g.addColorStop(1, s.c); c.fillStyle = g; c.fillRect(0, 0, w, Math.min(h, hz + 2));
    if (s.star) for (let k = 0; k < 90; k++) { const x = DH.hash(k, 1, 7) * w, y = hz - DH.hash(k, 2, 7) ** 0.7 * Math.max(hz, 9 * T); if (y < 0) continue; const tw = 0.55 + 0.45 * sin(t * (0.8 + DH.hash(k, 3, 7) * 2) + k); c.globalAlpha = s.star * tw * Math.min(1, (hz - y) / (3 * T)); dot(c, x, y, (0.012 + DH.hash(k, 4, 7) * 0.02) * T, '#fff'); } c.globalAlpha = 1;
    const sx = w * s.sx, sy = hz - (1 - s.sy) * Math.min(hz, 8 * T), r = 0.72 * T; c.globalAlpha = i === 3 ? 0.08 : 0.25; dot(c, sx, sy, r * 1.9, s.sun); c.globalAlpha = i === 3 ? 0.12 : 0.35; dot(c, sx, sy, r * 1.4, s.sun); c.globalAlpha = 1; dot(c, sx, sy, r, s.sun);
    if (i === 3) { c.globalAlpha = 0.35; dot(c, sx - r * 0.3, sy - r * 0.1, r * 0.2, '#c9b98a'); dot(c, sx + r * 0.3, sy + r * 0.3, r * 0.26, '#c9b98a'); dot(c, sx + r * 0.2, sy - r * 0.45, r * 0.13, '#c9b98a'); c.globalAlpha = 1; }
    for (let k = 0; k < 5; k++) { const cw = (1.6 + DH.hash(k, 5, 7) * 1.4) * T, span = w + cw * 3, x = ((DH.hash(k, 6, 7) * span + t * T * 0.05 * (1 + k * 0.3) - px * 0.1) % span + span) % span - cw * 1.5, y = hz - (2.9 + DH.hash(k, 7, 7) * 4.5) * T; c.globalAlpha = 0.9; c.fillStyle = s.cloud; c.beginPath(); c.roundRect(x, y, cw, cw * 0.17, cw * 0.085); c.roundRect(x + cw * 0.18, y - cw * 0.11, cw * 0.5, cw * 0.2, cw * 0.1); c.fill(); } c.globalAlpha = 1;
    s.h.forEach((col, j) => { c.beginPath(); c.moveTo(0, hz + 2); const f = 0.16 + j * 0.1, amp = (1.5 - j * 0.36) * T; for (let x = 0; x <= w + 12; x += 12) { const u = (x + px * f) / T; c.lineTo(x, hz - amp * (0.75 + 0.36 * sin(u * 0.33 + j * 2.1) + 0.22 * sin(u * 0.71 + j * 5))); } c.lineTo(w, hz + 2); c.closePath(); c.fillStyle = col; c.fill(); });
  };
  /* Static street from x = 14 to 48, painted once per time of day. Origin at column 14, ground at y = 9 */
  S.STREET = { x0: 14, w: 34, h: 9 };
  S.street = function (c, i) {
    const s = SKY[i], k = (h) => (s.k ? mix(h, s.tint, s.k) : h), dim = '#2b2c5e', win = s.one ? dim : s.lit ? '#ffe08a' : k('#bfe6f2');
    const X = (x) => x - 14, Y = 9;
    const house = (x, w, h, wall, roof, roofD, o = {}) => {
      const a = X(x); box(c, a, Y - h, w, h, 0.03, k(wall)); box(c, a + w * 0.8, Y - h, w * 0.2, h, 0, rgba('#2a1433', 0.13));
      if (o.chim) { box(c, a + w * 0.68, Y - h - 1.05, 0.34, 0.9, 0, k('#a85a48')); box(c, a + w * 0.68 - 0.05, Y - h - 1.12, 0.44, 0.13, 0.02, k('#d98a6a')); }
      const e = 0.3, rh = o.rh || w * 0.42; poly(c, [a - e, Y - h + 0.04, a + w / 2, Y - h - rh, a + w + e, Y - h + 0.04], k(roof)); poly(c, [a + w / 2, Y - h - rh, a + w + e, Y - h + 0.04, a + w * 0.62, Y - h + 0.04], k(roofD));
      c.lineCap = 'butt'; for (let j = 1; j < 4; j++) { const f = j / 4; line(c, [a + w / 2 - (w / 2 + e) * f, Y - h - rh * (1 - f) + 0.03, a + w / 2 + (w / 2 + e) * f, Y - h - rh * (1 - f) + 0.03], 0.03, rgba('#2a1433', 0.12)); }
      if (o.door !== undefined) { const d = a + o.door; path(c, (q) => { q.moveTo(d - 0.28, Y); q.lineTo(d - 0.28, Y - 0.72); q.bezierCurveTo(d - 0.28, Y - 1.08, d + 0.28, Y - 1.08, d + 0.28, Y - 0.72); q.lineTo(d + 0.28, Y); }, k(o.doorCol || '#7c4a5e')); dot(c, d + 0.17, Y - 0.45, 0.035, '#ffd23f'); }
      (o.win || []).forEach(([wx, wy]) => { box(c, a + wx - 0.24, Y - wy - 0.24, 0.48, 0.48, 0.05, k('#fff4e4')); box(c, a + wx - 0.19, Y - wy - 0.19, 0.38, 0.38, 0.02, o.awake && s.one ? '#ffe08a' : win); line(c, [a + wx, Y - wy - 0.19, a + wx, Y - wy + 0.19], 0.035, k('#fff4e4')); line(c, [a + wx - 0.19, Y - wy, a + wx + 0.19, Y - wy], 0.035, k('#fff4e4')); });
    };
    const tree = (x, r, h, col) => { const a = X(x); box(c, a - 0.08, Y - h, 0.16, h, 0, k('#8a5a48')); dot(c, a, Y - h - r * 0.4, r, k(col)); dot(c, a - r * 0.7, Y - h, r * 0.7, k(col)); dot(c, a + r * 0.7, Y - h + 0.05, r * 0.72, k(mix(col, '#2a1433', 0.16))); dot(c, a - r * 0.25, Y - h - r * 0.6, r * 0.4, k(mix(col, '#ffffff', 0.25))); };
    const sign = (x, y, w, txt, bg, fg, size) => { box(c, X(x), Y - y, w, 0.42, 0.06, k(bg)); say(c, txt, X(x) + w / 2, Y - y + 0.225, size || 0.26, k(fg), S.TITLE); };
    // the lane, left to right
    tree(15, 0.8, 1.5, '#7fbf6a'); house(16, 3.4, 1.9, '#ffe3b8', '#e98458', '#c25f45', { door: 0.75, win: [[2.4, 1.0]], chim: 1, rh: 1.4 }); sign(17.5, 1.98, 1.5, 'BREAD', '#fff4e4', '#a84831');
    tree(20.6, 0.62, 1.2, '#5fae6a'); tree(21.6, 0.85, 1.9, '#7fbf6a');
    // Pip's garden and cottage
    for (let j = 0; j < 6; j++) { const a = X(22.15 + j * 0.42); box(c, a, Y - 0.55, 0.1, 0.55, 0.03, k('#fffaf0')); poly(c, [a, Y - 0.54, a + 0.05, Y - 0.64, a + 0.1, Y - 0.54], k('#fffaf0')); } box(c, X(22.1), Y - 0.42, 2.4, 0.07, 0, k('#fffaf0')); box(c, X(22.1), Y - 0.2, 2.4, 0.07, 0, k('#fffaf0'));
    house(24.7, 3.0, 1.72, '#a9dfc6', '#5463c6', '#3f4ba3', { door: 2.3, win: [[0.8, 0.95]], chim: 1, rh: 1.35, doorCol: '#e0567f', awake: 1 }); dot(c, X(26.2), Y - 2.28, 0.2, k('#fff4e4')); dot(c, X(26.2), Y - 2.28, 0.14, win); box(c, X(26.68), Y - 0.09, 0.7, 0.09, 0.02, k('#c9b2a6'));
    for (let j = 0; j < 5; j++) { dot(c, X(24.86) + j * 0.24, Y - 0.12, 0.13, k('#6fbf5a')); dot(c, X(24.88) + j * 0.24, Y - 0.2, 0.06, k(['#ff8f9c', '#ffd23f', '#ffffff'][j % 3])); }
    // cart and lamp post to the right of the hole
    box(c, X(33.95), Y - 2.3, 0.09, 2.3, 0, k('#4a2c52')); poly(c, [X(33.78), Y - 2.3, X(34.21), Y - 2.3, X(34.14), Y - 2.72, X(33.85), Y - 2.72], s.lit ? '#ffe08a' : k('#fff0c9')); poly(c, [X(33.72), Y - 2.7, X(33.995), Y - 2.94, X(34.27), Y - 2.7], k('#4a2c52'));
    // Quill's museum, Otto's clocks, Dot's workshop
    house(35.3, 4.2, 2.3, '#cfc3e6', '#8a6fb8', '#6a5296', { door: 2.1, win: [[0.8, 1.15], [3.4, 1.15]], rh: 1.15, doorCol: '#4a2c52' }); for (const x of [35.5, 36.6, 38.0, 39.1]) box(c, X(x), Y - 2.25, 0.18, 2.25, 0, k('#f3eefb')); sign(36.2, 2.85, 2.4, 'MUSEUM', '#fff4e4', '#4a2c52'); tree(40.4, 0.7, 1.4, '#5fae6a');
    house(41.3, 2.7, 2.7, '#ffd0c0', '#3aa598', '#247f78', { door: 1.35, win: [], rh: 1.5 }); dot(c, X(42.65), Y - 2.05, 0.46, k('#4a2c52')); dot(c, X(42.65), Y - 2.05, 0.39, s.one ? dim : s.lit ? '#fff0c0' : k('#fffaf0')); line(c, [X(42.65), Y - 2.05, X(42.65), Y - 2.32], 0.05, '#3a2a48'); line(c, [X(42.65), Y - 2.05, X(42.85), Y - 1.95], 0.05, '#3a2a48');
    house(44.8, 3, 1.6, '#e6e2ea', '#ffb52e', '#d98a1a', { door: 0.7, win: [[2.1, 0.9]], rh: 0.9 }); line(c, [X(47.1), Y - 1.9, X(47.1), Y - 3.4], 0.05, k('#4a2c52')); poly(c, [X(47.1), Y - 3.4, X(47.7), Y - 3.22, X(47.1), Y - 3.04], k('#ff5a4e'));
  };
  /* The parts of the garden that move, in world columns with ground at y = 0 */
  S.yard = function (c, t, i, o) {
    const s = SKY[i], k = (h) => (s.k ? mix(h, s.tint, s.k) : h);
    for (let j = 0; j < 4; j++) { const f = (t * 0.22 + j / 4) % 1; c.globalAlpha = (1 - f) * 0.7; dot(c, 26.93 + sin(f * 5 + j) * 0.14 + f * 0.5, -3.1 - f * 1.7, 0.1 + f * 0.2, k('#f4eef4')); } c.globalAlpha = 1;
    // carrots
    for (let j = 0; j < 4; j++) { const x = 22.55 + j * 0.5; for (const a of [-0.35, 0, 0.35]) line(c, [x, 0, x + sin(a + sin(t * 1.5 + j) * 0.12) * 0.26, -0.27], 0.05, k('#6fbf5a')); }
    // cart: fills up as the bag did
    box(c, 32.05, -0.62, 1.35, 0.44, 0.06, k('#a5642f')); box(c, 32.05, -0.32, 1.35, 0.14, 0.04, k('#7c4620')); line(c, [33.35, -0.5, 33.85, -0.62], 0.07, k('#7c4620')); for (const x of [32.35, 33.1]) { dot(c, x, -0.15, 0.16, k('#4a2c52')); dot(c, x, -0.15, 0.06, k('#c9bfd6')); }
    (o.haul || []).forEach((g, j) => { P.gem(c, g, 32.27 + (j % 5) * 0.23, -0.68 - ((j / 5) | 0) * 0.17, 0.13, j); });
    // winch over the hole
    if (o.bare) return;
    if (o.crate) { box(c, 29.98, -0.72, 0.95, 0.72, 0.05, k('#c98a55')); line(c, [30.04, -0.66, 30.87, -0.06], 0.07, k('#8a5630')); box(c, 29.98, -0.72, 0.95, 0.1, 0.02, k('#e0a56e')); box(c, 29.98, -0.1, 0.95, 0.1, 0.02, k('#8a5630')); c.save(); c.translate(30.45, -0.42); c.rotate(-0.1); box(c, -0.25, -0.15, 0.5, 0.32, 0.02, '#fffaf0'); line(c, [-0.17, -0.05, 0.17, -0.05], 0.03, '#5b3a7a'); line(c, [-0.17, 0.05, 0.08, 0.05], 0.03, '#5b3a7a'); c.restore(); }
    else {
      box(c, 29.42, -1.75, 0.13, 1.75, 0.02, k('#8a5630')); box(c, 31.45, -1.75, 0.13, 1.75, 0.02, k('#8a5630')); box(c, 29.25, -1.87, 2.5, 0.17, 0.05, k('#a5642f')); poly(c, [29.55, -1.7, 29.55, -1.3, 29.95, -1.7], k('#6f4225')); poly(c, [31.45, -1.7, 31.45, -1.3, 31.05, -1.7], k('#6f4225'));
      dot(c, 30.5, -1.78, 0.27, k('#5c5470')); dot(c, 30.5, -1.78, 0.2, k('#8a8298')); for (let j = 0; j < 4; j++) { const a = (o.reel || 0) + (j * Math.PI) / 2; line(c, [30.5, -1.78, 30.5 + cos(a) * 0.2, -1.78 + sin(a) * 0.2], 0.04, k('#5c5470')); }
      if (!o.rope) line(c, [30.5, -1.58, 30.5, -0.95], 0.045, '#d9b98c'), c.beginPath(), c.arc(30.5, -0.87, 0.08, -1.6, 2.2), c.lineWidth = 0.045, c.strokeStyle = '#8a8298', c.stroke();
    }
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
