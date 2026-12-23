/* Drawing the ground: soil, ore, objects and buildings. Everything is vector, painted once
   into cached canvases and reused, so a phone only pays for a cell when it changes. */
(function (root) {
  'use strict';
  const DH = root.DH;
  const { W, H, CX, LAYER, C, BIOMES, ORES } = DH, hash = DH.hash, TAU = Math.PI * 2;
  const P = (DH.Paint = {});
  const CP = root.CanvasRenderingContext2D && root.CanvasRenderingContext2D.prototype;
  if (CP && !CP.roundRect) CP.roundRect = function (x, y, w, h, r) { r = Math.min(r || 0, w / 2, h / 2); this.moveTo(x + r, y); this.arcTo(x + w, y, x + w, y + h, r); this.arcTo(x + w, y + h, x, y + h, r); this.arcTo(x, y + h, x, y, r); this.arcTo(x, y, x + w, y, r); this.closePath(); };

  /* ---------- Colour helpers ---------- */
  const rgbCache = {};
  const rgb = (P.rgb = (h) => rgbCache[h] || (rgbCache[h] = [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]));
  const rgba = (P.rgba = (h, a) => { const c = rgb(h); return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + a + ')'; });
  const mix = (P.mix = (a, b, t) => { const x = rgb(a), y = rgb(b), f = (i) => Math.round(x[i] + (y[i] - x[i]) * t); return '#' + ((1 << 24) | (f(0) << 16) | (f(1) << 8) | f(2)).toString(16).slice(1); });
  const PAL = BIOMES.map((b) => b.pal);

  /* Objects sit in a hollow; everything else that is not empty is part of the soil */
  const OBJ = new Set([C.BOULDER, C.RIB, C.POT, C.CHEST, C.LAVA]);
  const isMass = (P.isMass = (t) => t !== C.EMPTY && !OBJ.has(t) && !DH.isPage(t));

  /* ---------- Shapes ---------- */
  const poly = (c, pts, fill) => { c.beginPath(); for (let i = 0; i < pts.length; i += 2) i ? c.lineTo(pts[i], pts[i + 1]) : c.moveTo(pts[i], pts[i + 1]); c.closePath(); if (fill) { c.fillStyle = fill; c.fill(); } };
  const dot = (c, x, y, r, fill) => { c.beginPath(); c.arc(x, y, r, 0, TAU); c.fillStyle = fill; c.fill(); };
  const oval = (c, x, y, a, b, rot, fill) => { c.beginPath(); c.ellipse(x, y, a, b, rot, 0, TAU); c.fillStyle = fill; c.fill(); };
  const box = (c, x, y, w, h, r, fill) => { c.beginPath(); if (r) c.roundRect(x, y, w, h, r); else c.rect(x, y, w, h); c.fillStyle = fill; c.fill(); };
  const line = (c, pts, w, col) => { c.beginPath(); for (let i = 0; i < pts.length; i += 2) i ? c.lineTo(pts[i], pts[i + 1]) : c.moveTo(pts[i], pts[i + 1]); c.lineWidth = w; c.strokeStyle = col; c.stroke(); };
  Object.assign(P, { poly, dot, oval, box, line });

  /* One cell of a joined-up shape: corners round off only where two open sides meet */
  function blob(c, X, Y, S, u, r, d, l, R, bu, br, bd, bl) {
    const tl = u && l ? R : 0, tr = u && r ? R : 0, rb = d && r ? R : 0, lb = d && l ? R : 0, x2 = X + S, y2 = Y + S, hx = X + S / 2, hy = Y + S / 2;
    c.moveTo(X + tl, Y);
    if (u) c.quadraticCurveTo(hx, Y - (bu || 0), x2 - tr, Y); else c.lineTo(x2, Y);
    if (tr) c.quadraticCurveTo(x2, Y, x2, Y + tr);
    if (r) c.quadraticCurveTo(x2 + (br || 0), hy, x2, y2 - rb); else c.lineTo(x2, y2);
    if (rb) c.quadraticCurveTo(x2, y2, x2 - rb, y2);
    if (d) c.quadraticCurveTo(hx, y2 + (bd || 0), X + lb, y2); else c.lineTo(X, y2);
    if (lb) c.quadraticCurveTo(X, y2, X, y2 - lb);
    if (l) c.quadraticCurveTo(X - (bl || 0), hy, X, Y + tl); else c.lineTo(X, Y);
    if (tl) c.quadraticCurveTo(X, Y, X + tl, Y);
    c.closePath();
  }

  /* ---------- Ore pieces, drawn around 0,0 at size 1 ---------- */
  const GEM = {
    nugget(c, o) { poly(c, [-0.95, -0.05, -0.45, -0.8, 0.3, -0.9, 0.95, -0.25, 0.75, 0.55, 0.05, 0.9, -0.7, 0.65], o.c1); poly(c, [0.95, -0.25, 0.75, 0.55, 0.05, 0.9, -0.7, 0.65, 0.15, 0.25], o.c2); poly(c, [-0.6, -0.35, -0.3, -0.68, 0.1, -0.62, -0.25, -0.2], o.c3); },
    drop(c, o) { c.beginPath(); c.moveTo(0, -1); c.bezierCurveTo(0.35, -0.45, 0.8, -0.1, 0.8, 0.3); c.arc(0, 0.25, 0.8, 0.05, Math.PI - 0.05); c.bezierCurveTo(-0.8, -0.1, -0.35, -0.45, 0, -1); c.fillStyle = o.c1; c.fill(); c.beginPath(); c.arc(0, 0.25, 0.8, -0.3, 1.9); c.quadraticCurveTo(0.45, 0.6, 0.76, 0.05); c.fillStyle = o.c2; c.fill(); oval(c, -0.3, 0.1, 0.17, 0.32, 0.3, o.c3); },
    round(c, o) { dot(c, 0, 0, 0.9, o.c1); c.beginPath(); c.arc(0, 0, 0.9, -0.4, 2.3); c.quadraticCurveTo(0.35, 0.35, 0.83, -0.35); c.fillStyle = o.c2; c.fill(); oval(c, -0.32, -0.38, 0.3, 0.2, -0.6, o.c3); },
    cube(c, o) { poly(c, [0, -0.95, 0.85, -0.48, 0, 0, -0.85, -0.48], o.c3); poly(c, [-0.85, -0.48, 0, 0, 0, 0.95, -0.85, 0.48], o.c1); poly(c, [0.85, -0.48, 0, 0, 0, 0.95, 0.85, 0.48], o.c2); },
    hex(c, o) { poly(c, [-0.5, -0.9, 0.5, -0.9, 0.98, 0, 0.5, 0.9, -0.5, 0.9, -0.98, 0], o.c1); poly(c, [0.98, 0, 0.5, 0.9, -0.5, 0.9, -0.25, 0.42, 0.25, 0.42, 0.5, 0], o.c2); poly(c, [-0.5, -0.9, 0.5, -0.9, 0.25, -0.42, -0.25, -0.42], o.c3); poly(c, [-0.98, 0, -0.5, -0.9, -0.25, -0.42, -0.5, 0], mix(o.c1, o.c3, 0.4)); },
    swirl(c, o) { dot(c, 0, 0, 0.92, o.c1); c.lineCap = 'round'; c.beginPath(); for (let a = 0; a < 9; a += 0.3) { const r = 0.09 + a * 0.085; c.lineTo(Math.cos(a) * r, Math.sin(a) * r); } c.strokeStyle = o.c2; c.lineWidth = 0.24; c.stroke(); oval(c, -0.35, -0.45, 0.24, 0.14, -0.6, o.c3); },
    shard(c, o) { poly(c, [-0.95, 0.8, -0.85, -0.05, -0.55, -0.45, -0.25, 0, -0.2, 0.8], o.c2); poly(c, [0.2, 0.8, 0.3, 0.05, 0.65, -0.35, 0.95, 0.1, 0.9, 0.8], o.c2); poly(c, [-0.4, 0.85, -0.42, -0.5, 0, -1, 0.42, -0.5, 0.4, 0.85], o.c1); poly(c, [-0.4, 0.85, -0.42, -0.5, 0, -1, -0.08, 0.85], o.c3); },
    moon(c, o) { c.beginPath(); c.arc(0, 0, 0.95, 0.75, -1.7 + TAU * 0 - 0.1, false); c.quadraticCurveTo(-0.55, 0.05, 0.69, 0.65); c.fillStyle = o.c1; c.fill(); c.beginPath(); c.arc(0, 0, 0.95, 0.75, 2.5); c.quadraticCurveTo(-0.1, 0.55, 0.69, 0.65); c.fillStyle = o.c2; c.fill(); dot(c, -0.6, -0.2, 0.13, o.c3); },
    eye(c, o) { c.beginPath(); c.moveTo(-1, 0); c.quadraticCurveTo(0, -1.1, 1, 0); c.quadraticCurveTo(0, 1.1, -1, 0); c.fillStyle = o.c1; c.fill(); dot(c, 0, 0, 0.44, o.c2); dot(c, 0, 0, 0.22, '#2a1433'); dot(c, -0.14, -0.14, 0.11, o.c3); },
    flame(c, o) { c.beginPath(); c.moveTo(0.05, -1); c.bezierCurveTo(0.25, -0.4, 0.95, -0.1, 0.8, 0.45); c.bezierCurveTo(0.6, 1.1, -0.6, 1.1, -0.8, 0.45); c.bezierCurveTo(-0.95, -0.05, -0.4, -0.1, -0.45, -0.5); c.bezierCurveTo(-0.1, -0.3, 0.05, -0.6, 0.05, -1); c.fillStyle = o.c2; c.fill(); c.beginPath(); c.moveTo(0, -0.45); c.bezierCurveTo(0.2, 0, 0.6, 0.15, 0.45, 0.5); c.bezierCurveTo(0.3, 0.9, -0.4, 0.9, -0.48, 0.5); c.bezierCurveTo(-0.55, 0.15, -0.05, 0.1, 0, -0.45); c.fillStyle = o.c1; c.fill(); oval(c, 0, 0.52, 0.2, 0.25, 0, o.c3); },
    cog(c, o) { c.beginPath(); for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU + 0.1, r = i % 4 < 2 ? 0.98 : 0.72; c.lineTo(Math.cos(a) * r, Math.sin(a) * r); } c.closePath(); c.fillStyle = o.c2; c.fill(); dot(c, 0, 0, 0.66, o.c1); dot(c, 0, 0, 0.26, '#2c2413'); c.beginPath(); c.arc(0, 0, 0.5, 3.4, 4.7); c.strokeStyle = o.c3; c.lineWidth = 0.14; c.stroke(); },
    hourglass(c, o) { poly(c, [-0.65, -0.75, 0.65, -0.75, 0.1, 0, 0.65, 0.75, -0.65, 0.75, -0.1, 0], o.c1); poly(c, [-0.35, 0.75, 0, 0.3, 0.35, 0.75], o.c3); poly(c, [0.65, -0.75, 0.1, 0, 0.65, 0.75, 0.25, 0.75, 0, 0, 0.25, -0.75], o.c2); box(c, -0.8, -0.98, 1.6, 0.26, 0.08, o.c3); box(c, -0.8, 0.72, 1.6, 0.26, 0.08, o.c3); },
    gem(c, o) { poly(c, [-0.55, -0.75, 0.55, -0.75, 0.98, -0.2, 0, 0.95, -0.98, -0.2], o.c1); poly(c, [0.35, -0.2, 0.98, -0.2, 0, 0.95], o.c2); poly(c, [-0.35, -0.2, 0.35, -0.2, 0, 0.95], mix(o.c1, o.c2, 0.4)); poly(c, [-0.55, -0.75, 0, -0.75, -0.35, -0.2, -0.98, -0.2], o.c3); poly(c, [0, -0.75, 0.35, -0.2, -0.35, -0.2], mix(o.c1, o.c3, 0.6)); },
    star(c, o) { const pts = []; for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, r = i % 2 ? 0.46 : 1; pts.push(Math.cos(a) * r, Math.sin(a) * r); } poly(c, pts, o.c1); for (let i = 0; i < 5; i++) { const k = i * 4; poly(c, [0, 0, pts[k], pts[k + 1], pts[k + 2], pts[k + 3]], o.c2); } dot(c, 0, 0.02, 0.26, o.c3); },
    sun(c, o) { for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; poly(c, [Math.cos(a - 0.2) * 0.62, Math.sin(a - 0.2) * 0.62, Math.cos(a) * 1.02, Math.sin(a) * 1.02, Math.cos(a + 0.2) * 0.62, Math.sin(a + 0.2) * 0.62], o.c2); } dot(c, 0, 0, 0.62, o.c1); oval(c, -0.18, -0.22, 0.22, 0.15, -0.6, o.c3); },
    pane(c, o) { poly(c, [-0.75, -0.55, 0.45, -0.95, 0.8, 0.5, -0.45, 0.95], o.c1); poly(c, [0.45, -0.95, 0.8, 0.5, 0.1, 0.72, -0.1, -0.77], o.c2); poly(c, [-0.55, -0.3, -0.2, -0.42, 0, 0.45, -0.32, 0.56], o.c3); },
  };
  P.gem = (c, i, x, y, s, rot) => { const o = ORES[i]; c.save(); c.translate(x, y); if (rot) c.rotate(rot); c.scale(s, s); GEM[o.shape](c, o); c.restore(); };
  const drawOre = (P.ore = function (c, i, X, Y, T, x, y, socket) {
    const tier = i % 3, h = (k) => hash(x, y, 200 + k);
    const spots = tier === 0 ? [[0.3, 0.32, 0.185], [0.68, 0.42, 0.2], [0.42, 0.72, 0.17]] : tier === 1 ? [[0.35, 0.38, 0.23], [0.66, 0.66, 0.2]] : [[0.5, 0.5, 0.31]];
    const up = GEM_UP[ORES[i].shape];
    spots.forEach((s, k) => {
      const sx = X + (s[0] + (h(k) - 0.5) * 0.1) * T, sy = Y + (s[1] + (h(k + 4) - 0.5) * 0.1) * T;
      if (socket) dot(c, sx, sy + 0.02 * T, s[2] * T * 1.32, socket);
      P.gem(c, i, sx, sy, s[2] * T, up ? (h(k + 8) - 0.5) * 0.3 : h(k + 8) * TAU);
    });
    if (tier === 2) { glint(c, X + 0.75 * T, Y + 0.24 * T, 0.12 * T, '#fff'); glint(c, X + 0.22 * T, Y + 0.72 * T, 0.08 * T, '#fff'); }
  });
  const GEM_UP = { shard: 1, moon: 1, eye: 1, flame: 1, hourglass: 1, gem: 1, star: 1, drop: 1, pane: 1, cube: 1 };
  const glint = (P.glint = (c, x, y, r, col) => { c.beginPath(); c.moveTo(x, y - r); c.quadraticCurveTo(x, y, x + r, y); c.quadraticCurveTo(x, y, x, y + r); c.quadraticCurveTo(x, y, x - r, y); c.quadraticCurveTo(x, y, x, y - r); c.fillStyle = col; c.fill(); });

  /* ---------- Soil detail, one style per layer ---------- */
  const curl = (c, x, y, r, col, w) => { c.beginPath(); for (let a = 0; a < 8; a += 0.4) c.lineTo(x + Math.cos(a) * r * (a / 8), y + Math.sin(a) * r * (a / 8)); c.lineWidth = w; c.strokeStyle = col; c.stroke(); };
  const DETAIL = [
    (c, X, Y, T, h, p) => { // roots, pebbles, the odd lost thing
      if (h(1) < 0.5) oval(c, X + h(2) * T, Y + h(3) * T, (0.05 + h(4) * 0.06) * T, (0.04 + h(5) * 0.03) * T, h(6) * 3, h(7) < 0.5 ? p.light : p.dark);
      if (h(8) < 0.1) { c.beginPath(); c.moveTo(X + h(9) * T, Y); c.bezierCurveTo(X + 0.2 * T, Y + 0.4 * T, X + 0.8 * T, Y + 0.5 * T, X + h(10) * T, Y + T); c.lineWidth = 0.05 * T; c.strokeStyle = '#c48d5e'; c.stroke(); }
      if (h(11) < 0.012) { dot(c, X + 0.5 * T, Y + 0.5 * T, 0.13 * T, '#e8d9c0'); dot(c, X + 0.46 * T, Y + 0.5 * T, 0.022 * T, p.dark); dot(c, X + 0.54 * T, Y + 0.5 * T, 0.022 * T, p.dark); }
      else if (h(11) < 0.03) { c.beginPath(); c.moveTo(X + 0.25 * T, Y + 0.55 * T); c.quadraticCurveTo(X + 0.4 * T, Y + 0.3 * T, X + 0.55 * T, Y + 0.52 * T); c.quadraticCurveTo(X + 0.68 * T, Y + 0.7 * T, X + 0.8 * T, Y + 0.45 * T); c.lineCap = 'round'; c.lineWidth = 0.09 * T; c.strokeStyle = '#e8899a'; c.stroke(); }
    },
    (c, X, Y, T, h, p) => { // finger swirls and shards
      if (h(1) < 0.09) for (let k = 1; k < 4; k++) { c.beginPath(); c.ellipse(X + 0.5 * T, Y + 0.5 * T, k * 0.09 * T, k * 0.13 * T, h(2) * 3, 0.4, 5.4); c.lineWidth = 0.03 * T; c.strokeStyle = p.dark; c.stroke(); }
      else if (h(3) < 0.13) poly(c, [X + h(4) * T, Y + 0.3 * T, X + (h(4) + 0.2) * T, Y + 0.4 * T, X + (h(4) + 0.06) * T, Y + 0.52 * T], '#f3c7a4');
      if (h(5) < 0.35) oval(c, X + h(6) * T, Y + h(7) * T, 0.14 * T, 0.035 * T, 0.1, p.light);
    },
    (c, X, Y, T, h, p) => { // threads and spores
      if (h(1) < 0.32) { c.beginPath(); c.moveTo(X + h(2) * T, Y); c.quadraticCurveTo(X + h(3) * T, Y + 0.5 * T, X + h(4) * T, Y + T); c.moveTo(X + (h(2) + h(3)) * 0.5 * T, Y + 0.4 * T); c.quadraticCurveTo(X + 0.7 * T, Y + 0.5 * T, X + T, Y + h(5) * T); c.lineWidth = 0.025 * T; c.strokeStyle = p.light; c.stroke(); }
      if (h(6) < 0.3) dot(c, X + h(7) * T, Y + h(8) * T, (0.02 + h(9) * 0.025) * T, '#5ff2d6');
    },
    (c, X, Y, T, h, p) => { // little bones, shells
      const b = '#efe6cd';
      if (h(1) < 0.06) curl(c, X + 0.5 * T, Y + 0.5 * T, 0.27 * T, b, 0.055 * T);
      else if (h(1) < 0.16) { const a = h(2) * 3, x = X + 0.5 * T, y = Y + 0.5 * T, dx = Math.cos(a) * 0.2 * T, dy = Math.sin(a) * 0.2 * T; c.lineCap = 'round'; line(c, [x - dx, y - dy, x + dx, y + dy], 0.06 * T, b); dot(c, x - dx, y - dy, 0.055 * T, b); dot(c, x + dx, y + dy, 0.055 * T, b); }
      if (h(3) < 0.4) oval(c, X + h(4) * T, Y + h(5) * T, 0.06 * T, 0.045 * T, h(6), h(7) < 0.5 ? p.light : p.dark);
    },
    (c, X, Y, T, h, p) => { // facets
      if (h(1) < 0.4) poly(c, [X + h(2) * T, Y + h(3) * 0.5 * T, X + (h(2) + 0.35) * T, Y + (h(3) * 0.5 + 0.2) * T, X + (h(2) + 0.1) * T, Y + (h(3) * 0.5 + 0.45) * T], h(4) < 0.5 ? rgba(p.light, 0.5) : rgba(p.dark, 0.35));
      if (h(5) < 0.16) line(c, [X + h(6) * T, Y + 0.2 * T, X + (h(6) + 0.18) * T, Y + 0.02 * T], 0.045 * T, '#f2fcff');
    },
    (c, X, Y, T, h, p) => { // worked stone, half a mosaic
      if (h(1) < 0.13) { c.lineWidth = 0.035 * T; c.strokeStyle = p.dark; c.strokeRect(X + 0.14 * T, Y + 0.2 * T, 0.72 * T, 0.36 * T); line(c, [X + 0.5 * T, Y + 0.2 * T, X + 0.5 * T, Y + 0.56 * T], 0.035 * T, p.dark); }
      else if (h(1) < 0.2) for (let k = 0; k < 4; k++) box(c, X + (0.22 + (k % 2) * 0.3) * T, Y + (0.22 + (k >> 1) * 0.3) * T, 0.22 * T, 0.22 * T, 0, ['#d9a441', '#3aa598', '#7fe0c8', '#d9a441'][(k + ((h(2) * 4) | 0)) % 4]);
      if (h(3) < 0.35) oval(c, X + h(4) * T, Y + h(5) * T, 0.08 * T, 0.05 * T, h(6), h(7) < 0.5 ? p.light : p.dark);
    },
    (c, X, Y, T, h, p) => { // ember cracks
      if (h(1) < 0.2) { const x = X + h(2) * T, y = Y + h(3) * T; line(c, [x, y, x + 0.16 * T, y + 0.12 * T, x + 0.1 * T, y + 0.27 * T, x + 0.3 * T, y + 0.4 * T], 0.045 * T, '#ff7a2e'); }
      if (h(4) < 0.4) oval(c, X + h(5) * T, Y + h(6) * T, 0.07 * T, 0.05 * T, h(7), h(8) < 0.5 ? p.light : p.dark);
    },
    (c, X, Y, T, h, p) => { // rivets, seams, loose cogs
      if (h(1) < 0.24) { line(c, [X, Y + 0.5 * T, X + T, Y + 0.5 * T], 0.035 * T, p.dark); dot(c, X + 0.2 * T, Y + 0.36 * T, 0.04 * T, p.light); dot(c, X + 0.8 * T, Y + 0.36 * T, 0.04 * T, p.light); }
      else if (h(1) < 0.31) { c.save(); c.translate(X + 0.5 * T, Y + 0.5 * T); c.rotate(h(2) * 3); c.scale(0.28 * T, 0.28 * T); GEM.cog(c, { c1: p.dark, c2: mix(p.dark, '#000000', 0.25), c3: p.light }); c.restore(); }
    },
    (c, X, Y, T, h, p) => { // stars, joined up here and there
      if (h(1) < 0.45) dot(c, X + h(2) * T, Y + h(3) * T, (0.012 + h(4) * 0.025) * T, '#dfe4ff');
      if (h(5) < 0.08) { const a = [X + 0.15 * T, Y + 0.7 * T, X + 0.45 * T, Y + 0.3 * T, X + 0.85 * T, Y + 0.5 * T]; line(c, a, 0.018 * T, p.rim); for (let i = 0; i < 6; i += 2) glint(c, a[i], a[i + 1], 0.09 * T, '#fff6c2'); }
      else if (h(5) < 0.14) glint(c, X + h(6) * T, Y + h(7) * T, 0.11 * T, '#fff6c2');
    },
    (c, X, Y, T, h, p) => { // clouds and petals
      if (h(1) < 0.16) { const y = Y + 0.55 * T; dot(c, X + 0.32 * T, y, 0.13 * T, '#fff1ea'); dot(c, X + 0.5 * T, y - 0.07 * T, 0.17 * T, '#fff1ea'); dot(c, X + 0.68 * T, y, 0.12 * T, '#fff1ea'); }
      else if (h(1) < 0.24) { const x = X + 0.5 * T, y = Y + 0.5 * T; for (let k = 0; k < 5; k++) dot(c, x + Math.cos(k * 1.257) * 0.1 * T, y + Math.sin(k * 1.257) * 0.1 * T, 0.075 * T, '#fffaf0'); dot(c, x, y, 0.06 * T, '#ffc23d'); }
      if (h(2) < 0.3) oval(c, X + h(3) * T, Y + h(4) * T, 0.09 * T, 0.05 * T, h(5) * 3, h(6) < 0.5 ? p.light : p.dark);
    },
  ];

  /* What grows on floors and hangs from ceilings. f = +1 on a floor, -1 on a ceiling */
  const TRIM = [
    (c, x, y, T, h, f) => { if (f < 0 && h(20) < 0.55) for (let k = 0; k < 2; k++) { const a = x + (0.2 + 0.6 * h(21 + k)) * T, n = (0.15 + h(24 + k) * 0.4) * T; c.beginPath(); c.moveTo(a, y); c.quadraticCurveTo(a + (h(26 + k) - 0.5) * 0.4 * T, y + n * 0.6, a + (h(28 + k) - 0.5) * 0.25 * T, y + n); c.lineWidth = 0.04 * T; c.lineCap = 'round'; c.strokeStyle = '#c48d5e'; c.stroke(); } else if (f > 0 && h(20) < 0.16) { box(c, x + 0.45 * T, y - 0.16 * T, 0.07 * T, 0.18 * T, 0.03 * T, '#f0dcc0'); c.beginPath(); c.ellipse(x + 0.485 * T, y - 0.15 * T, 0.13 * T, 0.1 * T, 0, Math.PI, 0); c.fillStyle = '#e0567f'; c.fill(); } },
    (c, x, y, T, h, f) => { if (f > 0 && h(20) < 0.2) poly(c, [x + 0.3 * T, y + 0.02 * T, x + 0.36 * T, y - 0.16 * T, x + 0.58 * T, y - 0.1 * T, x + 0.66 * T, y + 0.02 * T], '#f3c7a4'); if (f < 0 && h(20) < 0.25) oval(c, x + (0.2 + h(21) * 0.6) * T, y, 0.1 * T, 0.13 * T, 0, '#a84831'); },
    (c, x, y, T, h, f) => { if (f > 0 && h(20) < 0.5) for (let k = 0; k < 1 + (h(22) * 3); k++) { const a = x + (0.18 + 0.27 * k) * T, s = (0.7 + h(23 + k) * 0.7) * T; box(c, a - 0.025 * s, y - 0.17 * s, 0.05 * s, 0.19 * s, 0.02 * s, '#d9fff6'); c.beginPath(); c.ellipse(a, y - 0.16 * s, 0.11 * s, 0.1 * s, 0, Math.PI, 0); c.fillStyle = '#5ff2d6'; c.fill(); } if (f < 0 && h(20) < 0.4) { const a = x + h(21) * T, n = (0.2 + h(22) * 0.5) * T; c.beginPath(); c.moveTo(a, y); c.quadraticCurveTo(a + 0.1 * T, y + n / 2, a, y + n); c.lineWidth = 0.03 * T; c.strokeStyle = '#ab86e0'; c.stroke(); dot(c, a, y + n, 0.045 * T, '#5ff2d6'); } },
    (c, x, y, T, h, f) => { if (h(20) < 0.22) { const a = x + (0.3 + h(21) * 0.4) * T, n = (0.16 + h(22) * 0.18) * T * f; c.beginPath(); c.moveTo(a - 0.07 * T, y); c.quadraticCurveTo(a - 0.02 * T, y - n * 0.8, a + 0.1 * T, y - n); c.quadraticCurveTo(a + 0.1 * T, y - n * 0.4, a + 0.07 * T, y); c.fillStyle = '#efe6cd'; c.fill(); } },
    (c, x, y, T, h, f) => { if (f < 0) { for (let k = 0; k < 3; k++) if (h(20 + k) < 0.6) { const a = x + (0.17 + 0.3 * k) * T, n = (0.12 + h(24 + k) * 0.34) * T; poly(c, [a - 0.07 * T, y - 1, a + 0.07 * T, y - 1, a, y + n], '#e2f7ff'); poly(c, [a + 0.01 * T, y - 1, a + 0.07 * T, y - 1, a, y + n], '#9ed3ec'); } } else { c.beginPath(); c.moveTo(x, y + 0.08 * T); c.lineTo(x, y); c.quadraticCurveTo(x + 0.25 * T, y - 0.09 * T, x + 0.5 * T, y - 0.02 * T); c.quadraticCurveTo(x + 0.75 * T, y - 0.08 * T, x + T, y); c.lineTo(x + T, y + 0.08 * T); c.quadraticCurveTo(x + 0.5 * T, y + 0.14 * T, x, y + 0.08 * T); c.fillStyle = '#fff'; c.fill(); } },
    (c, x, y, T, h, f) => { if (f < 0 && h(20) < 0.2) { const a = x + 0.5 * T; for (let k = 0; k < 2 + h(21) * 3; k++) { c.beginPath(); c.ellipse(a, y + (0.06 + k * 0.12) * T, 0.04 * T, 0.065 * T, 0, 0, TAU); c.lineWidth = 0.025 * T; c.strokeStyle = '#d9a441'; c.stroke(); } } else if (f > 0 && h(20) < 0.34) for (let k = 0; k < 4; k++) { const a = x + (0.3 + k * 0.1) * T; c.beginPath(); c.moveTo(a, y); c.quadraticCurveTo(a + (k - 1.5) * 0.05 * T, y - 0.14 * T, a + (k - 1.5) * 0.12 * T, y - 0.19 * T); c.lineWidth = 0.035 * T; c.strokeStyle = '#7fe0c8'; c.stroke(); } },
    (c, x, y, T, h, f) => { if (f > 0 && h(20) < 0.3) { dot(c, x + (0.2 + h(21) * 0.6) * T, y, 0.06 * T, '#ff7a2e'); dot(c, x + (0.2 + h(22) * 0.6) * T, y + 0.01 * T, 0.035 * T, '#ffd76a'); } if (f < 0 && h(20) < 0.3) { const a = x + (0.2 + h(21) * 0.6) * T; poly(c, [a - 0.08 * T, y - 1, a + 0.08 * T, y - 1, a, y + (0.1 + h(22) * 0.25) * T], '#54212e'); } },
    (c, x, y, T, h, f) => { if (f < 0 && h(20) < 0.22) { box(c, x + 0.4 * T, y - 1, 0.12 * T, (0.12 + h(21) * 0.3) * T, 0.02 * T, '#7f5723'); box(c, x + 0.36 * T, y, 0.2 * T, 0.07 * T, 0.02 * T, '#cf9d47'); } if (f > 0 && h(20) < 0.2) { box(c, x + 0.4 * T, y - 0.1 * T, 0.14 * T, 0.12 * T, 0.02 * T, '#7f5723'); box(c, x + 0.36 * T, y - 0.14 * T, 0.22 * T, 0.06 * T, 0.02 * T, '#ffd98a'); } },
    (c, x, y, T, h, f) => { if (f < 0 && h(20) < 0.3) { const a = x + (0.2 + h(21) * 0.6) * T, n = (0.2 + h(22) * 0.5) * T; line(c, [a, y, a, y + n], 0.015 * T, '#94a4ff'); glint(c, a, y + n, 0.1 * T, '#fff6c2'); } if (f > 0 && h(20) < 0.45) for (let k = 0; k < 3; k++) { const a = x + (0.25 + k * 0.22) * T; line(c, [a, y, a + (k - 1) * 0.05 * T, y - (0.1 + h(23 + k) * 0.1) * T], 0.03 * T, '#94a4ff'); } },
    (c, x, y, T, h, f) => { if (f < 0) grass(c, x, y, T, h, -1); else if (h(20) < 0.3) dot(c, x + 0.5 * T, y, 0.06 * T, '#fff1ea'); },
  ];
  /* Turf. f = 1 grows up, -1 grows down */
  function grass(c, x, y, T, h, f) {
    c.beginPath(); c.moveTo(x - 1, y - f); c.lineTo(x + T + 1, y - f); c.lineTo(x + T + 1, y + f * 0.16 * T);
    for (let k = 4; k >= 0; k--) { const a = x + (k + 0.5) * 0.2 * T; c.quadraticCurveTo(a + 0.1 * T, y + f * (0.2 + h(30 + k) * 0.13) * T, a, y + f * 0.2 * T); c.quadraticCurveTo(a - 0.04 * T, y + f * 0.12 * T, a - 0.1 * T, y + f * 0.16 * T); }
    c.closePath(); c.fillStyle = '#5fae52'; c.fill();
    box(c, x - 1, f > 0 ? y - 0.02 * T : y - 0.06 * T, T + 2, 0.08 * T, 0, '#8fd068');
    for (let k = 0; k < 4; k++) { const a = x + (0.1 + k * 0.25 + h(40 + k) * 0.1) * T, n = (0.1 + h(44 + k) * 0.14) * T; poly(c, [a - 0.035 * T, y, a + 0.035 * T, y, a + (h(48 + k) - 0.5) * 0.12 * T, y - f * n], k & 1 ? '#8fd068' : '#6fbf5a'); }
    if (h(52) < 0.16) { const a = x + 0.5 * T, yy = y - f * 0.2 * T, col = h(53) < 0.5 ? '#ffd23f' : '#ff9fc0'; line(c, [a, y, a, yy], 0.03 * T, '#5fae52'); for (let k = 0; k < 5; k++) dot(c, a + Math.cos(k * 1.257) * 0.055 * T, yy + Math.sin(k * 1.257) * 0.055 * T, 0.045 * T, col); dot(c, a, yy, 0.035 * T, '#fffaf0'); }
  }

  /* ---------- Special cells, drawn on top of the soil ---------- */
  const GLOWS = [
    (c, X, Y, T, p) => { for (const [a, b, r] of [[0.3, 0.35, 0.08], [0.55, 0.62, 0.1], [0.72, 0.34, 0.07], [0.34, 0.72, 0.06]]) { dot(c, X + a * T, Y + b * T, r * T * 1.9, 'rgba(255,224,138,.35)'); oval(c, X + a * T, Y + b * T, r * T, r * T * 1.35, a * 4, '#ffe08a'); oval(c, X + a * T, Y + (b - 0.02) * T, r * 0.5 * T, r * 0.6 * T, 0, '#fffbe0'); } },
    (c, X, Y, T) => { box(c, X + 0.2 * T, Y + 0.26 * T, 0.6 * T, 0.52 * T, 0.14 * T, '#5c2429'); poly(c, [X + 0.28 * T, Y + 0.68 * T, X + 0.36 * T, Y + 0.42 * T, X + 0.56 * T, Y + 0.36 * T, X + 0.72 * T, Y + 0.52 * T, X + 0.68 * T, Y + 0.7 * T], '#ff8a3c'); poly(c, [X + 0.36 * T, Y + 0.66 * T, X + 0.44 * T, Y + 0.48 * T, X + 0.58 * T, Y + 0.52 * T, X + 0.6 * T, Y + 0.66 * T], '#ffe08a'); },
    (c, X, Y, T) => { box(c, X + 0.42 * T, Y + 0.46 * T, 0.17 * T, 0.42 * T, 0.05 * T, '#d9fff6'); c.beginPath(); c.moveTo(X + 0.1 * T, Y + 0.54 * T); c.bezierCurveTo(X + 0.12 * T, Y + 0.02 * T, X + 0.88 * T, Y + 0.02 * T, X + 0.9 * T, Y + 0.54 * T); c.quadraticCurveTo(X + 0.5 * T, Y + 0.66 * T, X + 0.1 * T, Y + 0.54 * T); c.fillStyle = '#5ff2d6'; c.fill(); oval(c, X + 0.35 * T, Y + 0.33 * T, 0.08 * T, 0.06 * T, -0.4, '#eafffb'); oval(c, X + 0.6 * T, Y + 0.28 * T, 0.06 * T, 0.045 * T, 0.2, '#eafffb'); oval(c, X + 0.7 * T, Y + 0.44 * T, 0.05 * T, 0.04 * T, 0, '#eafffb'); },
    (c, X, Y, T) => { c.beginPath(); c.arc(X + 0.5 * T, Y + 0.42 * T, 0.3 * T, 0, TAU); c.fillStyle = '#efe6cd'; c.fill(); box(c, X + 0.35 * T, Y + 0.6 * T, 0.3 * T, 0.2 * T, 0.05 * T, '#efe6cd'); dot(c, X + 0.39 * T, Y + 0.44 * T, 0.095 * T, '#ffb52e'); dot(c, X + 0.61 * T, Y + 0.44 * T, 0.095 * T, '#ffb52e'); dot(c, X + 0.39 * T, Y + 0.44 * T, 0.05 * T, '#fff3a0'); dot(c, X + 0.61 * T, Y + 0.44 * T, 0.05 * T, '#fff3a0'); for (let k = 0; k < 3; k++) line(c, [X + (0.42 + k * 0.08) * T, Y + 0.66 * T, X + (0.42 + k * 0.08) * T, Y + 0.79 * T], 0.02 * T, '#827a58'); },
    (c, X, Y, T) => { dot(c, X + 0.5 * T, Y + 0.5 * T, 0.36 * T, '#4a6f9c'); dot(c, X + 0.5 * T, Y + 0.5 * T, 0.27 * T, '#ff7a4a'); poly(c, [X + 0.35 * T, Y + 0.62 * T, X + 0.42 * T, Y + 0.34 * T, X + 0.52 * T, Y + 0.6 * T], '#ffd0a0'); poly(c, [X + 0.5 * T, Y + 0.64 * T, X + 0.6 * T, Y + 0.36 * T, X + 0.68 * T, Y + 0.6 * T], '#ffe9c0'); },
    (c, X, Y, T) => { box(c, X + 0.46 * T, Y + 0.5 * T, 0.08 * T, 0.42 * T, 0, '#d9a441'); poly(c, [X + 0.28 * T, Y + 0.22 * T, X + 0.72 * T, Y + 0.22 * T, X + 0.63 * T, Y + 0.58 * T, X + 0.37 * T, Y + 0.58 * T], '#ffe69a'); poly(c, [X + 0.42 * T, Y + 0.27 * T, X + 0.58 * T, Y + 0.27 * T, X + 0.55 * T, Y + 0.53 * T, X + 0.45 * T, Y + 0.53 * T], '#fffbe6'); poly(c, [X + 0.24 * T, Y + 0.22 * T, X + 0.5 * T, Y + 0.08 * T, X + 0.76 * T, Y + 0.22 * T], '#d9a441'); },
    (c, X, Y, T) => { oval(c, X + 0.5 * T, Y + 0.56 * T, 0.36 * T, 0.27 * T, 0, '#2c4a63'); oval(c, X + 0.5 * T, Y + 0.56 * T, 0.3 * T, 0.21 * T, 0, '#5fd0f0'); oval(c, X + 0.42 * T, Y + 0.5 * T, 0.12 * T, 0.05 * T, -0.2, '#e4fbff'); dot(c, X + 0.6 * T, Y + 0.3 * T, 0.05 * T, '#8fe9ff'); dot(c, X + 0.46 * T, Y + 0.2 * T, 0.035 * T, '#8fe9ff'); },
    (c, X, Y, T) => { box(c, X + 0.3 * T, Y + 0.18 * T, 0.4 * T, 0.64 * T, 0.1 * T, '#3e5548'); box(c, X + 0.36 * T, Y + 0.28 * T, 0.28 * T, 0.44 * T, 0.06 * T, '#b8ffcf'); c.beginPath(); for (let k = 0; k <= 12; k++) c.lineTo(X + (0.5 + (k & 1 ? 0.1 : -0.1)) * T, Y + (0.31 + k * 0.032) * T); c.lineWidth = 0.035 * T; c.strokeStyle = '#2b9a72'; c.stroke(); box(c, X + 0.38 * T, Y + 0.1 * T, 0.24 * T, 0.1 * T, 0.03 * T, '#ffd98a'); },
    (c, X, Y, T) => { dot(c, X + 0.5 * T, Y + 0.5 * T, 0.3 * T, 'rgba(255,246,194,.3)'); glint(c, X + 0.5 * T, Y + 0.5 * T, 0.44 * T, '#ffe98f'); dot(c, X + 0.5 * T, Y + 0.5 * T, 0.13 * T, '#fffdf0'); },
    (c, X, Y, T) => { for (let k = 0; k < 5; k++) { const a = -0.9 + k * 0.45; poly(c, [X + 0.5 * T, Y + 0.86 * T, X + (0.5 + Math.sin(a) * 0.5 - 0.05) * T, Y + (0.86 - Math.cos(a) * 0.72) * T, X + (0.5 + Math.sin(a) * 0.5 + 0.09) * T, Y + (0.86 - Math.cos(a) * 0.72) * T], k & 1 ? '#ffe27a' : '#fff6d0'); } dot(c, X + 0.5 * T, Y + 0.8 * T, 0.16 * T, '#ffc23d'); },
  ];
  
  function special(c, t, X, Y, T, x, y, s, L) {
    const p = PAL[s];
    if (DH.isOre(t)) return drawOre(c, t - C.ORE, X, Y, T, x, y, rgba(p.dark, 0.75));
    if (DH.isRelic(t)) { // a parcel. Somebody wrapped these.
      box(c, X + 0.14 * T, Y + 0.17 * T, 0.72 * T, 0.7 * T, 0.12 * T, rgba(p.dark, 0.85));
      box(c, X + 0.2 * T, Y + 0.24 * T, 0.6 * T, 0.54 * T, 0.05 * T, '#d8a469'); poly(c, [X + 0.62 * T, Y + 0.24 * T, X + 0.8 * T, Y + 0.24 * T, X + 0.8 * T, Y + 0.78 * T, X + 0.5 * T, Y + 0.78 * T], '#b98250');
      box(c, X + 0.46 * T, Y + 0.24 * T, 0.08 * T, 0.54 * T, 0, '#ff5a4e'); box(c, X + 0.2 * T, Y + 0.47 * T, 0.6 * T, 0.08 * T, 0, '#ff5a4e');
      oval(c, X + 0.39 * T, Y + 0.2 * T, 0.11 * T, 0.06 * T, 0.5, '#ff5a4e'); oval(c, X + 0.61 * T, Y + 0.2 * T, 0.11 * T, 0.06 * T, -0.5, '#ff5a4e'); return;
    }
    switch (t) {
      case C.GLOW: GLOWS[L](c, X, Y, T, p); break;
      case C.SPORE: for (const [a, b, r] of [[0.32, 0.36, 0.19], [0.68, 0.42, 0.16], [0.46, 0.7, 0.2], [0.76, 0.74, 0.11]]) { dot(c, X + a * T, Y + b * T, r * T, '#d9b8e8'); c.beginPath(); c.arc(X + a * T, Y + b * T, r * T, 0.2, 2.6); c.fillStyle = '#a876c4'; c.fill(); dot(c, X + (a - 0.04) * T, Y + (b - r * 0.7) * T, 0.035 * T, '#5b2d73'); } break;
      case C.FIREDAMP: c.lineCap = 'round'; for (const pts of [[0.5, 0.5, 0.3, 0.36, 0.22, 0.14], [0.5, 0.5, 0.74, 0.36, 0.84, 0.16], [0.5, 0.5, 0.4, 0.72, 0.18, 0.84], [0.5, 0.5, 0.68, 0.7, 0.86, 0.86], [0.5, 0.5, 0.52, 0.24]]) { const q = pts.map((v, i) => (i & 1 ? Y : X) + v * T); line(c, q, 0.13 * T, rgba('#2a0f16', 0.85)); line(c, q, 0.055 * T, '#e7ff5a'); } dot(c, X + 0.5 * T, Y + 0.5 * T, 0.13 * T, '#e7ff5a'); dot(c, X + 0.5 * T, Y + 0.5 * T, 0.06 * T, '#fbffe0'); break;
      case C.CRUSHER: box(c, X, Y + 0.05 * T, T, 0.95 * T, 0.06 * T, '#3e5548'); box(c, X + 0.06 * T, Y + 0.1 * T, 0.88 * T, 0.4 * T, 0.04 * T, '#5f7d6b'); c.save(); c.beginPath(); c.rect(X + 0.04 * T, Y + 0.62 * T, 0.92 * T, 0.22 * T); c.clip(); box(c, X, Y + 0.62 * T, T, 0.22 * T, 0, '#ffd23f'); for (let k = -1; k < 5; k++) poly(c, [X + (k * 0.26) * T, Y + 0.86 * T, X + (k * 0.26 + 0.13) * T, Y + 0.86 * T, X + (k * 0.26 + 0.3) * T, Y + 0.6 * T, X + (k * 0.26 + 0.17) * T, Y + 0.6 * T], '#2a2416'); c.restore(); dot(c, X + 0.18 * T, Y + 0.3 * T, 0.05 * T, '#22302f'); dot(c, X + 0.82 * T, Y + 0.3 * T, 0.05 * T, '#22302f'); break;
      case C.STATUE_R: case C.STATUE_L: { const f = t === C.STATUE_R ? 1 : -1; c.save(); c.translate(X + T / 2, Y + T / 2); c.scale(f * T, T); box(c, -0.5, -0.5, 1, 1, 0, '#8d7a45'); poly(c, [-0.3, -0.46, 0.3, -0.46, 0.46, -0.1, 0.34, 0.1, 0.4, 0.42, -0.3, 0.42], '#d9a441'); poly(c, [0, 0.42, 0.4, 0.42, 0.34, 0.1, 0.46, -0.1, 0.2, 0], '#a87a2c'); box(c, 0.02, -0.18, 0.26, 0.13, 0.04, '#1b2a2c'); box(c, 0.12, 0.2, 0.26, 0.09, 0.03, '#1b2a2c'); box(c, -0.36, -0.5, 0.72, 0.12, 0.03, '#f0c56a'); c.restore(); break; }
      case C.HATCH: box(c, X, Y, T, T, 0, '#3a3448'); dot(c, X + T / 2, Y + T / 2, 0.43 * T, '#8a8298'); dot(c, X + T / 2, Y + T / 2, 0.36 * T, '#5c5470'); for (let k = 0; k < 8; k++) dot(c, X + (0.5 + Math.cos(k * 0.785) * 0.395) * T, Y + (0.5 + Math.sin(k * 0.785) * 0.395) * T, 0.026 * T, '#2a2438'); poly(c, [X + 0.38 * T, Y + 0.32 * T, X + 0.55 * T, Y + 0.32 * T, X + 0.62 * T, Y + 0.4 * T, X + 0.62 * T, Y + 0.68 * T, X + 0.38 * T, Y + 0.68 * T], '#1b1526'); break;
      default:
    }
  }
  P.object = function (c, t, X, Y, T, x, y) { // things that sit in a hollow
    const L = DH.layerOf(y), p = PAL[L];
    if (t === C.POT) {
      const a = L === 5 ? ['#3aa598', '#1f6f68', '#ffd98a'] : ['#e98458', '#a84831', '#ffe0bd'];
      c.beginPath(); c.moveTo(X + 0.36 * T, Y + 0.2 * T); c.bezierCurveTo(X + 0.36 * T, Y + 0.36 * T, X + 0.12 * T, Y + 0.4 * T, X + 0.14 * T, Y + 0.66 * T); c.quadraticCurveTo(X + 0.18 * T, Y + 0.96 * T, X + 0.36 * T, Y + 0.99 * T); c.lineTo(X + 0.64 * T, Y + 0.99 * T); c.quadraticCurveTo(X + 0.82 * T, Y + 0.96 * T, X + 0.86 * T, Y + 0.66 * T); c.bezierCurveTo(X + 0.88 * T, Y + 0.4 * T, X + 0.64 * T, Y + 0.36 * T, X + 0.64 * T, Y + 0.2 * T); c.closePath(); c.fillStyle = a[0]; c.fill(); c.save(); c.clip(); box(c, X + 0.6 * T, Y, 0.4 * T, T, 0, a[1]); box(c, X, Y + 0.56 * T, T, 0.11 * T, 0, a[2]); for (let k = 0; k < 6; k++) poly(c, [X + (0.1 + k * 0.15) * T, Y + 0.76 * T, X + (0.175 + k * 0.15) * T, Y + 0.7 * T, X + (0.25 + k * 0.15) * T, Y + 0.76 * T], a[2]); c.restore(); box(c, X + 0.29 * T, Y + 0.13 * T, 0.42 * T, 0.11 * T, 0.04 * T, a[2]);
    } else if (t === C.CHEST) {
      box(c, X + 0.08 * T, Y + 0.3 * T, 0.84 * T, 0.68 * T, 0.1 * T, '#a5642f'); box(c, X + 0.08 * T, Y + 0.56 * T, 0.84 * T, 0.42 * T, 0.05 * T, '#7c4620'); box(c, X + 0.08 * T, Y + 0.52 * T, 0.84 * T, 0.07 * T, 0, '#4a2612'); for (const k of [0.17, 0.74]) box(c, X + k * T, Y + 0.3 * T, 0.09 * T, 0.68 * T, 0.02 * T, '#ffd23f'); box(c, X + 0.41 * T, Y + 0.46 * T, 0.18 * T, 0.22 * T, 0.04 * T, '#ffd23f'); dot(c, X + 0.5 * T, Y + 0.56 * T, 0.035 * T, '#4a2612');
    } else if (t === C.BOULDER) P.boulder(c, X + T / 2, Y + T / 2, T, L, x, y);
  };
  P.rib = function (c, x, y, k) { // a loose rib, hanging point down. 1 unit is one block
    const b = k & 1 ? 0.08 : -0.08; for (const [w, col] of [[0.2, '#8d8266'], [0, '#f6eed8']]) { c.beginPath(); c.moveTo(x - 0.2 - w * 0.2, y); c.quadraticCurveTo(x - 0.22 + b - w * 0.2, y + 0.5, x + b, y + 0.95 + w * 0.2); c.quadraticCurveTo(x + 0.22 + b + w * 0.2, y + 0.45, x + 0.2 + w * 0.2, y); c.closePath(); c.fillStyle = col; c.fill(); } line(c, [x - 0.08, y + 0.1, x - 0.06 + b, y + 0.55], 0.05, '#ffffff'); line(c, [x - 0.2, y + 0.06, x + 0.2, y + 0.06], 0.09, '#c2b595');
  };
  P.boulder = function (c, x, y, T, L, a, b) {
    const p = PAL[L], base = L === 0 ? '#9a929c' : L === 9 ? '#c79bd0' : mix(p.hard, p.rim, 0.25), h = (k) => hash(a, b, 60 + k), pts = [];
    for (let k = 0; k < 9; k++) { const g = (k / 9) * TAU + 0.2, r = (0.43 + h(k) * 0.055) * T; pts.push(x + Math.cos(g) * r, y + Math.sin(g) * r); }
    c.lineJoin = 'round'; poly(c, pts, mix(base, '#000000', 0.32)); c.save(); c.clip(); dot(c, x - 0.07 * T, y - 0.09 * T, 0.43 * T, base); oval(c, x - 0.16 * T, y - 0.22 * T, 0.17 * T, 0.1 * T, -0.5, mix(base, '#ffffff', 0.4)); line(c, [x + 0.05 * T, y - 0.1 * T, x + 0.14 * T, y + 0.04 * T, x + 0.06 * T, y + 0.15 * T], 0.035 * T, mix(base, '#000000', 0.4)); line(c, [x - 0.22 * T, y + 0.08 * T, x - 0.1 * T, y + 0.14 * T], 0.03 * T, mix(base, '#000000', 0.4)); c.restore();
  };
  P.page = function (c, x, y, s, t) {
    c.save(); c.translate(x, y); c.rotate(Math.sin(t * 1.3) * 0.12); c.scale(s, s);
    poly(c, [-0.35, -0.47, 0.18, -0.47, 0.39, -0.26, 0.39, 0.47, -0.35, 0.47], 'rgba(42,20,51,.55)'); poly(c, [-0.3, -0.42, 0.16, -0.42, 0.34, -0.24, 0.34, 0.42, -0.3, 0.42], '#fffaf0'); poly(c, [0.16, -0.42, 0.34, -0.24, 0.16, -0.24], '#e2cfb0');
    for (let k = 0; k < 4; k++) line(c, [-0.2, -0.14 + k * 0.13, k === 3 ? 0.06 : 0.23, -0.14 + k * 0.13], 0.035, '#5b3a7a'); c.restore();
  };

  /* ---------- The painter ---------- */
  class Ground {
    constructor() { this.a = document.createElement('canvas'); this.b = document.createElement('canvas'); this.ca = this.a.getContext('2d'); this.cb = this.b.getContext('2d'); }

    /* Paints cells x0..x1, y0..y1 into `out`, whose top left is cell ox,oy */
    paint(world, out, ox, oy, x0, y0, x1, y1, T) {
      const M = 1, bw = (x1 - x0 + 2 * M) * T, bh = (y1 - y0 + 2 * M) * T, a = this.ca, b = this.cb;
      for (const cv of [this.a, this.b]) { if (cv.width < bw) cv.width = bw; if (cv.height < bh) cv.height = bh; }
      const LX = (x) => (x - x0 + M) * T, LY = (y) => (y - y0 + M) * T;
      const get = (x, y) => (y < 0 ? C.EMPTY : world.get(x, y)), solid = (x, y) => isMass(get(x, y)), skin = (x, y) => world.skin(Math.max(0, Math.min(W - 1, x)), Math.max(0, Math.min(H - 1, y)));
      const reset = (c) => { c.setTransform(1, 0, 0, 1, 0, 0); c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1; c.clearRect(0, 0, bw, bh); };
      const each = (f) => { for (let y = y0 - M; y < y1 + M; y++) for (let x = x0 - M; x < x1 + M; x++) f(x, y, LX(x), LY(y)); };
      const layerAt = world.layerAt ? (y) => world.layerAt(y) : (y) => (y >= 984 ? 0 : DH.layerOf(y)); // the last metres are topsoil again
      const strata = (c, pick, al, wall) => {
        for (let k = Math.floor((y0 - 3) / 1.7); k <= Math.ceil((y1 + 3) / 1.7); k++) {
          const yb = k * 1.7 + hash(k, 3, 91) * 0.8, L = layerAt(Math.max(0, yb)); if (yb < 0.5 || L === 5 || L === 7 || (wall && L >= 8)) continue;
          c.beginPath();
          for (let x = x0 - M; x <= x1 + M; x += 0.5) c.lineTo(LX(x), LY(yb + Math.sin(x * 0.45 + k * 2.1) * 0.24 + Math.sin(x * 0.17 + k) * 0.32));
          c.lineWidth = (0.05 + hash(k, 5, 92) * 0.17) * T; c.strokeStyle = rgba(pick(PAL[L], k), al); c.stroke();
        }
      };

      /* soil */
      reset(a);
      each((x, y, X, Y) => {
        const s = PAL[skin(x, y)];
        if (solid(x, y)) {
          const u = !solid(x, y - 1), r = !solid(x + 1, y), d = !solid(x, y + 1), l = !solid(x - 1, y), h = (k) => (hash(x, y, 70 + k) - 0.35) * 0.1 * T;
          const flat = get(x, y) === C.BRICK || get(x, y) === C.HATCH || (y > 0 && y % LAYER === 0);
          a.beginPath(); blob(a, X, Y, T, u, r, d, l, flat ? 0 : 0.3 * T, flat ? 0 : h(0), flat ? 0 : h(1), flat ? 0 : h(2), flat ? 0 : h(3)); a.fillStyle = s.base; a.fill();
        } else if (y >= 0 && y < H) { // soften inside corners
          const R = 0.24 * T, u = solid(x, y - 1), r = solid(x + 1, y), d = solid(x, y + 1), l = solid(x - 1, y);
          a.fillStyle = s.base;
          const fil = (cx, cy, sx, sy) => { a.beginPath(); a.moveTo(cx - sx, cy - sy); a.lineTo(cx + sx * R, cy - sy); a.lineTo(cx + sx * R, cy); a.quadraticCurveTo(cx, cy, cx, cy + sy * R); a.lineTo(cx - sx, cy + sy * R); a.closePath(); a.fill(); };
          if (u && l) fil(X, Y, 1, 1); if (u && r) fil(X + T, Y, -1, 1); if (d && l) fil(X, Y + T, 1, -1); if (d && r) fil(X + T, Y + T, -1, -1);
        }
      });
      a.globalCompositeOperation = 'source-atop';
      each((x, y, X, Y) => { // where two layers meet they crumble into each other
        if (y < 0 || y >= H - 1 || (y > 906 && y < 984)) return;
        const s = skin(x, y);
        for (const v of [0, 1]) {
          const t = v ? skin(x, y + 1) : skin(x + 1, y); if (t === s) continue;
          for (let k = 0; k < 4; k++) { const f = (k + 0.2 + hash(x * 4 + k, y, 95 + v) * 0.6) / 4, o = (hash(x * 4 + k, y, 97 + v) - 0.5) * 0.24, q = (0.1 + hash(x * 4 + k, y, 99 + v) * 0.15) * T, col = PAL[hash(x * 4 + k, y, 101 + v) < 0.5 ? s : t].base; dot(a, v ? X + f * T : X + (1 + o) * T, v ? Y + (1 + o) * T : Y + f * T, q, col); }
        }
      });
      each((x, y, X, Y) => { // broad patches of tone
        const h = hash(x, y, 11), p = PAL[skin(x, y)];
        if (h < 0.42) oval(a, X + hash(x, y, 12) * T, Y + hash(x, y, 13) * T, (0.45 + hash(x, y, 14) * 0.5) * T, (0.28 + hash(x, y, 15) * 0.32) * T, (hash(x, y, 16) - 0.5) * 0.7, h < 0.21 ? rgba(p.light, 0.3) : rgba(p.dark, 0.34));
      });
      strata(a, (p, k) => (k & 1 ? p.dark : p.light), 0.32);
      each((x, y, X, Y) => { const t = get(x, y); if (t === C.DIRT || t === C.LAST || DH.isOre(t)) DETAIL[skin(x, y)](a, X, Y, T, (k) => hash(x, y, 100 + k), PAL[skin(x, y)]); });

      /* Tough stuff is cut stone: facets run across cells, so a sheet of it reads as one piece */
      const sheet = (type, R, G, base, tint, edge) => {
        let any = false; const inside = (x, y) => get(Math.floor(x), Math.floor(y)) === type;
        each((x, y, X, Y) => {
          if (get(x, y) !== type) return;
          any = true; const same = (i, j) => get(i, j) === type;
          a.beginPath(); blob(a, X, Y, T, !same(x, y - 1), !same(x + 1, y), !same(x, y + 1), !same(x - 1, y), R * T); a.fillStyle = base(PAL[skin(x, y)]); a.fill();
        });
        if (!any) return;
        a.save(); a.beginPath(); each((x, y, X, Y) => { if (get(x, y) !== type) return; const same = (i, j) => get(i, j) === type; blob(a, X, Y, T, !same(x, y - 1), !same(x + 1, y), !same(x, y + 1), !same(x - 1, y), R * T); }); a.clip();
        const pt = (i, j) => [(i + (hash(i, j, 41) - 0.5) * 0.8) * G, (j + (hash(i, j, 42) - 0.5) * 0.8) * G];
        for (let j = Math.floor((y0 - 2) / G); j <= (y1 + 2) / G; j++) for (let i = Math.floor((x0 - 2) / G); i <= (x1 + 2) / G; i++) {
          const A = pt(i, j), B = pt(i + 1, j), D = pt(i, j + 1), E = pt(i + 1, j + 1), mx = (A[0] + E[0]) / 2, my = (A[1] + E[1]) / 2;
          if (!inside(mx, my) && !inside(A[0], A[1]) && !inside(B[0], B[1]) && !inside(D[0], D[1]) && !inside(E[0], E[1])) continue;
          const sk = skin(Math.floor(mx), Math.floor(my)); if (my > 906 && my < 984 && [A, B, D, E].some((v) => skin(Math.floor(v[0]), Math.floor(v[1])) !== sk)) continue; // facets stay inside their patch
          const p = PAL[sk], f = hash(i, j, 43) < 0.5, h1 = hash(i, j, 44), h2 = hash(i, j, 45);
          const q = f ? [[A, B, D], [B, E, D]] : [[A, B, E], [A, E, D]];
          for (const [t3, h] of [[q[0], h1], [q[1], h2]]) { const col = tint(p, h); if (col) poly(a, [LX(t3[0][0]), LY(t3[0][1]), LX(t3[1][0]), LY(t3[1][1]), LX(t3[2][0]), LY(t3[2][1])], col); }
        }
        a.restore();
        each((x, y, X, Y) => { if (get(x, y) !== type) return; const same = (i, j) => get(i, j) === type; edge(X, Y, x, y, PAL[skin(x, y)], { u: !same(x, y - 1), r: !same(x + 1, y), d: !same(x, y + 1), l: !same(x - 1, y) }, (k) => hash(x, y, 300 + k)); });
      };
      a.lineCap = 'round';
      sheet(C.HARD, 0.32, 0.72, (p) => p.hard, (p, h) => (h < 0.3 ? rgba(p.hard2, 0.75) : h < 0.55 ? rgba(p.hard2, 0.35) : h > 0.86 ? rgba(mix(p.hard, '#ffffff', 0.3), 0.55) : null), (X, Y, x, y, p, e) => {
        if (e.d) line(a, [X + (e.l ? 0.24 : 0) * T, Y + 0.95 * T, X + (e.r ? 0.76 : 1) * T, Y + 0.95 * T], 0.1 * T, p.hard2);
        if (e.u) line(a, [X + (e.l ? 0.26 : 0) * T, Y + 0.06 * T, X + (e.r ? 0.74 : 1) * T, Y + 0.06 * T], 0.075 * T, mix(p.hard, '#ffffff', 0.38));
      });
      sheet(C.ICE, 0.22, 1.05, () => '#a9def5', (p, h) => (h < 0.3 ? 'rgba(96,176,222,.5)' : h < 0.5 ? 'rgba(96,176,222,.22)' : h > 0.74 ? 'rgba(240,252,255,.62)' : null), (X, Y, x, y, p, e, h) => {
        if (e.u) line(a, [X + (e.l ? 0.2 : 0) * T, Y + 0.05 * T, X + (e.r ? 0.8 : 1) * T, Y + 0.05 * T], 0.07 * T, '#ffffff');
        if (h(1) < 0.2) { line(a, [X + 0.2 * T, Y + 0.6 * T, X + 0.55 * T, Y + 0.22 * T], 0.06 * T, '#ffffff'); line(a, [X + 0.45 * T, Y + 0.62 * T, X + 0.62 * T, Y + 0.44 * T], 0.045 * T, '#ffffff'); }
      });
      sheet(C.OBSIDIAN, 0.14, 0.95, () => '#3a2c4a', (p, h) => (h < 0.35 ? 'rgba(20,12,28,.75)' : h > 0.88 ? '#7d6a99' : h > 0.7 ? '#544367' : null), (X, Y, x, y, p, e, h) => { if (h(2) < 0.18) glint(a, X + 0.6 * T, Y + 0.35 * T, 0.16 * T, '#c9b8e6'); });
      each((x, y, X, Y) => {
        if (get(x, y) !== C.BRICK) return;
        box(a, X, Y, T, T, 0, '#8a7340');
        for (let j = 0; j < 2; j++) for (let i = -1; i < 2; i++) { const w = 0.5 * T, o = (((y * 2 + j) & 1) * 0.25 + i * 0.5) * T + (((x & 1) * 0) | 0); const bx = Math.max(X, X + o + 0.02 * T), ex = Math.min(X + T, X + o + w - 0.02 * T); if (ex > bx) { box(a, bx, Y + (j * 0.5 + 0.03) * T, ex - bx, 0.44 * T, 0.03 * T, hash(x * 3 + i, y * 2 + j, 8) < 0.3 ? '#d9b765' : '#c39c4c'); } }
      });
      each((x, y, X, Y) => { if (y > 0 && y % LAYER === 0 && get(x, y) === C.BEDROCK) { box(a, X, Y, T, T, 0, '#3a3448'); box(a, X, Y + 0.1 * T, T, 0.3 * T, 0, '#5c5470'); dot(a, X + 0.5 * T, Y + 0.72 * T, 0.08 * T, '#8a8298'); line(a, [X, Y, X, Y + T], 0.04 * T, '#251f33'); } else if (get(x, y) === C.BEDROCK) box(a, X, Y, T, T, 0, rgba('#0b0710', 0.45)); });
      each((x, y, X, Y) => { const t = get(x, y); if (t >= C.SPORE && !OBJ.has(t) && t !== C.ICE && t !== C.BRICK && t !== C.OBSIDIAN && !DH.isPage(t)) special(a, t, X, Y, T, x, y, skin(x, y), layerAt(y)); });

      /* lit upper edges, shaded lower ones */
      const band = (dx, dy, col, al) => {
        reset(b); b.drawImage(this.a, 0, 0, bw, bh, 0, 0, bw, bh); b.globalCompositeOperation = 'destination-out'; b.drawImage(this.a, 0, 0, bw, bh, dx, dy, bw, bh); b.globalCompositeOperation = 'source-atop';
        each((x, y, X, Y) => { b.fillStyle = col(PAL[skin(x, y)]); b.fillRect(X, Y, T, T); });
        a.globalAlpha = al; a.drawImage(this.b, 0, 0, bw, bh, 0, 0, bw, bh); a.globalAlpha = 1;
      };
      band(-0.05 * T, -0.11 * T, (p) => mix(p.dark, '#000000', 0.35), 0.6);
      band(0.035 * T, 0.085 * T, (p) => p.rim, 0.95);

      /* the wall behind, the soil's shadow on it, then the soil */
      out.save(); out.setTransform(1, 0, 0, 1, (x0 - ox - M) * T, (y0 - oy - M) * T); out.beginPath(); out.rect(M * T, M * T, bw - 2 * M * T, bh - 2 * M * T); out.clip(); out.clearRect(0, 0, bw, bh);
      out.save(); out.beginPath(); out.rect(0, LY(0), bw, H * T); out.clip();
      each((x, y, X, Y) => {
        if (y < 0 || y >= H) return;
        const s = skin(x, y), p = PAL[s], al = s === 8 ? 0.5 : s === 9 && y > 900 ? 0.3 : 1;
        out.globalAlpha = al; out.fillStyle = p.back; out.fillRect(X, Y, T, T);
      });
      out.globalAlpha = 1;
      each((x, y, X, Y) => {
        const s = skin(x, y); if (y < 0 || y >= H || s >= 8 || hash(x, y, 21) > 0.36) return;
        oval(out, X + hash(x, y, 22) * T, Y + hash(x, y, 23) * T, (0.4 + hash(x, y, 24) * 0.5) * T, (0.2 + hash(x, y, 25) * 0.22) * T, 0.1, PAL[s].back2);
      });
      strata(out, (p) => p.back2, 0.5, true);
      reset(b); b.drawImage(this.a, 0, 0, bw, bh, 0, 0, bw, bh); b.globalCompositeOperation = 'source-in'; b.fillStyle = y0 > 900 ? '#7a5a9a' : '#000'; b.fillRect(0, 0, bw, bh);
      out.restore();
      out.globalAlpha = 0.17; for (const [dx, dy] of [[0, 0.2], [0.09, 0.11], [-0.09, 0.11], [0, -0.05]]) out.drawImage(this.b, 0, 0, bw, bh, dx * T, dy * T, bw, bh);
      out.globalAlpha = 1; out.drawImage(this.a, 0, 0, bw, bh, 0, 0, bw, bh);

      /* the Underside is patched together, so it has stitches */
      if (y1 > 900) {
        out.lineCap = 'round'; const sew = (x, y, a) => { for (let k = 0; k < 3; k++) { const f = (k + 0.32) / 3, g = (k + 0.68) / 3; line(out, a ? [x, y + f * T, x, y + g * T] : [x + f * T, y, x + g * T, y], 0.045 * T, 'rgba(255,244,224,.8)'); } };
        each((x, y, X, Y) => { if (y <= 906 || y >= 984 || !solid(x, y)) return; const s = skin(x, y); if (solid(x + 1, y) && skin(x + 1, y) !== s) sew(X + T, Y, true); if (y < 983 && solid(x, y + 1) && skin(x, y + 1) !== s) sew(X, Y + T, false); });
      }

      /* plants, icicles, turf */
      each((x, y, X, Y) => {
        const t = get(x, y);
        if (!solid(x, y) || y < 0) return;
        const h = (k) => hash(x, y, 500 + k), s = skin(x, y), plain = t === C.DIRT || t === C.HARD || DH.isOre(t) || t === C.LAST;
        if (y === 0 && !solid(x, -1)) { grass(out, X, Y, T, h, 1); return; }
        if (t === C.LAST) { grass(out, X, Y + T, T, h, -1); return; }
        if (!plain) return;
        if (get(x, y - 1) === C.EMPTY) TRIM[s](out, X, Y, T, h, 1);
        if (get(x, y + 1) === C.EMPTY) TRIM[s](out, X, Y + T, T, h, -1);
      });
      each((x, y, X, Y) => { const t = get(x, y); if (t === C.POT || t === C.CHEST) P.object(out, t, X, Y, T, x, y); });
      out.restore();
    }
  }
  P.Ground = Ground;
})(typeof globalThis !== 'undefined' ? globalThis : this);
