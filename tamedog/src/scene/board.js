// The snowboard: a real outline (nose, tail, sidecut), camber, bevelled top,
// steel edges, and a pair of bindings.
// Axes: x across (right edge +), y up through the top sheet, z along, nose at -z.

import {
  BackSide, BufferGeometry, CanvasTexture, Color, Euler, Float32BufferAttribute, Group, Matrix4, Mesh, MeshBasicMaterial, MeshPhysicalMaterial, MeshStandardMaterial,
  Quaternion, SRGBColorSpace, LinearMipmapLinearFilter, DoubleSide, Vector3,
} from '../../vendor/three.js';

export const LEN = 1.56;
const TIP = 0.176; // half width where nose and tail are widest
const WAIST = 0.148;
const CONTACT = 0.8;
const THICK = 0.0135;
const GLOSS = 0.16; // the most that reflections may add to the graphics
export const ASPECT = LEN / (TIP * 2); // of the graphics canvas

function halfWidth(s) {
  const a = Math.abs(s);
  if (a <= CONTACT) return WAIST + (TIP - WAIST) * (1 - Math.cos((Math.PI * a) / CONTACT)) / 2;
  const k = (a - CONTACT) / (1 - CONTACT);
  return TIP * Math.pow(Math.max(0, 1 - Math.pow(k, 2.25)), 1 / 2.05);
}

function rise(s) {
  const a = Math.abs(s);
  const camber = 0.007 * Math.cos((Math.min(a, 0.78) / 0.78) * (Math.PI / 2));
  return a > 0.76 ? 0.088 * Math.pow((a - 0.76) / 0.24, 1.75) : camber;
}

// Rows are packed toward the tips, where the outline turns quickly.
const ROWS = 84;
const rowAt = (i) => {
  const t = (i / ROWS) * 2 - 1;
  return Math.sign(t) * (1 - Math.pow(1 - Math.abs(t), 1.45));
};

// Cross-section from the centre line outward: [part of half width, height]
const TOP = [[0, 0], [0.4, 0], [0.78, 0], [0.93, -0.0003], [0.968, -0.0014], [0.99, -0.0034], [1, -0.0058]].map(([u, h]) => [u, THICK + h]);

class Builder {
  constructor() { this.p = []; this.uv = []; this.i = []; }
  strip(rows, { flip = false, uv }) {
    const base = this.p.length / 3;
    const n = rows[0].length;
    rows.forEach((r, ri) => r.forEach((v, ci) => { this.p.push(...v); this.uv.push(...uv(v, ri, ci)); }));
    for (let r = 0; r < rows.length - 1; r++) {
      for (let c = 0; c < n - 1; c++) {
        const a = base + r * n + c; const b = a + 1; const d = a + n; const e = d + 1;
        if (flip) this.i.push(a, b, d, b, e, d); else this.i.push(a, d, b, b, d, e);
      }
    }
    return this;
  }
  build() {
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute(this.p, 3));
    g.setAttribute('uv', new Float32BufferAttribute(this.uv, 2));
    g.setIndex(this.i);
    g.computeVertexNormals();
    return g;
  }
}

function deckGeometry() {
  const uvTop = (v) => [v[0] / (TIP * 2) + 0.5, 0.5 - v[2] / LEN];
  const uvBase = (v) => [0.5 - v[0] / (TIP * 2), 0.5 - v[2] / LEN];
  const section = TOP.slice(1).reverse().map(([u, h]) => [-u, h]).concat(TOP);
  const top = []; const base = []; const wallR = []; const wallL = []; const edgeR = []; const edgeL = [];
  for (let i = 0; i <= ROWS; i++) {
    const s = rowAt(i);
    const w = Math.max(halfWidth(s), 0.0006);
    const y = rise(s);
    const z = (s * LEN) / 2;
    top.push(section.map(([u, h]) => [u * w, y + h, z]));
    const lip = TOP[TOP.length - 1][1];
    wallR.push([[w, y + lip, z], [w * 1.002, y + 0.0032, z]]);
    wallL.push([[-w, y + lip, z], [-w * 1.002, y + 0.0032, z]]);
    edgeR.push([[w * 1.002, y + 0.0032, z], [w * 1.004, y, z], [w * 0.972, y - 0.0002, z]]);
    edgeL.push([[-w * 1.002, y + 0.0032, z], [-w * 1.004, y, z], [-w * 0.972, y - 0.0002, z]]);
    base.push([-0.972, -0.5, 0, 0.5, 0.972].map((u) => [u * w, y - 0.0002, z]));
  }
  const flat = () => [0, 0];
  return {
    top: new Builder().strip(top, { flip: false, uv: uvTop }).build(),
    base: new Builder().strip(base, { flip: true, uv: uvBase }).build(),
    wall: new Builder().strip(wallR, { flip: false, uv: flat }).strip(wallL, { flip: true, uv: flat }).build(),
    edge: new Builder().strip(edgeR, { flip: false, uv: flat }).strip(edgeL, { flip: true, uv: flat }).build(),
  };
}

const lerp = (a, b, t) => a + (b - a) * t;
const ease = (t) => { const k = Math.min(1, Math.max(0, t)); return k * k * (3 - 2 * k); };
const none = () => [0, 0];

/**
 * A curved sheet of thickness t from a function of (u, v). `off` lifts it off
 * that surface, and `keep(i, j)` can leave cells out, for windows.
 */
function shell(f, nu, nv, t, { off = 0, keep = () => true } = {}) {
  const b = new Builder(); const sides = [[], []];
  for (let j = 0; j <= nv; j++) {
    for (let i = 0; i <= nu; i++) {
      const p = f(i / nu, j / nv); const e = 1e-3;
      const a = f(Math.min(1, i / nu + e), j / nv); const a0 = f(Math.max(0, i / nu - e), j / nv);
      const c = f(i / nu, Math.min(1, j / nv + e)); const c0 = f(i / nu, Math.max(0, j / nv - e));
      const du = a.map((v, k) => v - a0[k]); const dv = c.map((v, k) => v - c0[k]);
      const m = [du[1] * dv[2] - du[2] * dv[1], du[2] * dv[0] - du[0] * dv[2], du[0] * dv[1] - du[1] * dv[0]]; const l = Math.hypot(...m) || 1;
      sides.forEach((s, k) => s.push(p.map((v, q) => v + (m[q] / l) * (off + (k ? -t : t) / 2))));
    }
  }
  const at = (i, j) => j * (nu + 1) + i; const on = (i, j) => i >= 0 && j >= 0 && i < nu && j < nv && keep(i, j);
  sides.forEach((s) => { const base = b.p.length / 3; s.forEach((v) => { b.p.push(...v); b.uv.push(0, 0); }); for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) if (on(i, j)) b.i.push(...[at(i, j), at(i + 1, j), at(i, j + 1), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)].map((k) => base + k)); });
  // Close every open edge: the rim, and round the windows.
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
    if (!on(i, j)) continue;
    for (const [di, dj, p, q] of [[-1, 0, at(i, j), at(i, j + 1)], [1, 0, at(i + 1, j), at(i + 1, j + 1)], [0, -1, at(i, j), at(i + 1, j)], [0, 1, at(i, j + 1), at(i + 1, j + 1)]]) if (!on(i + di, j + dj)) b.strip([[sides[0][p], sides[1][p]], [sides[0][q], sides[1][q]]], { uv: none });
  }
  return b.build();
}

/** Outline of a rounded plate from x0 to x1, w either side. The heel end can be a full half circle. */
function pebble(x0, x1, w, r, heel = r) {
  const out = []; const arc = (cx, cz, q, a0, a1, n) => { for (let i = 0; i <= n; i++) { const a = lerp(a0, a1, i / n) * Math.PI; out.push([cx + q * Math.cos(a), cz + q * Math.sin(a)]); } };
  arc(x1 - r, w - r, r, 0, 0.5, 5); arc(x0 + heel, w - heel, heel, 0.5, 1, 9); arc(x0 + heel, heel - w, heel, 1, 1.5, 9); arc(x1 - r, r - w, r, 1.5, 2, 5);
  return out.filter((p, i) => Math.hypot(p[0] - out[(i + 1) % out.length][0], p[1] - out[(i + 1) % out.length][1]) > 1e-5);
}

/** A solid plate with that outline, its top edge taken off. */
function plate(out, y0, y1, cut = 0.002) {
  const n = out.length; const cx = out.reduce((a, p) => a + p[0], 0) / n; const cz = out.reduce((a, p) => a + p[1], 0) / n; const size = Math.min(...out.map((p) => Math.hypot(p[0] - cx, p[1] - cz)));
  const loop = (k, y) => [...out, out[0]].map(([x, z]) => [cx + (x - cx) * k, y, cz + (z - cz) * k]); const k = 1 - cut / size;
  return new Builder().strip([loop(1, y0), loop(1, y1 - cut)], { uv: none }).strip([loop(1, y1 - cut), loop(k, y1)], { uv: none }).strip([loop(k, y1), loop(0, y1)], { uv: none }).build();
}

/** Join geometries, each moved by its matrix. A third entry marks which part each point belongs to. */
export function merge(list) {
  const p = []; const n = []; const uv = []; const idx = []; const part = []; const v = new Vector3();
  for (const [g, m, k = 0] of list) {
    const base = p.length / 3; const P = g.attributes.position; const N = g.attributes.normal;
    for (let i = 0; i < P.count; i++) {
      v.fromBufferAttribute(P, i); if (m) v.applyMatrix4(m); p.push(v.x, v.y, v.z);
      v.fromBufferAttribute(N, i); if (m) v.transformDirection(m); n.push(v.x, v.y, v.z);
      uv.push(0, 0); part.push(g.userData.part?.[i] ?? k);
    }
    for (let i = 0; i < g.index.count; i++) idx.push(base + g.index.getX(i));
  }
  const o = new BufferGeometry();
  o.setAttribute('position', new Float32BufferAttribute(p, 3)); o.setAttribute('normal', new Float32BufferAttribute(n, 3)); o.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  o.setIndex(idx); o.userData.part = part;
  return o;
}

// The parts of a binding, by colour.
const FRAME = 0; const ACCENT = 1; const PAD = 2; const METAL = 3;

/** One binding, heel toward -x, standing on y = 0. */
function binding() {
  const HL = 0.132; const W = 0.053; const wall = 0.0075; const parts = []; const add = (k, g) => parts.push([g, null, k]);
  // The chassis: a band round the foot, low at the toe, up at the side rails, highest behind the heel.
  const out = pebble(-HL, HL, W, 0.034, W); const ring = [];
  out.forEach((p, i) => { const q = out[(i + 1) % out.length]; const n = Math.max(1, Math.round(Math.hypot(q[0] - p[0], q[1] - p[1]) / 0.012)); for (let k = 0; k < n; k++) ring.push([lerp(p[0], q[0], k / n), lerp(p[1], q[1], k / n)]); });
  const N = ring.length; const lines = [[], [], [], [], []];
  for (let i = 0; i <= N; i++) {
    const [x, z] = ring[i % N]; const a = ring[(i + N - 1) % N]; const c = ring[(i + 1) % N]; const l = Math.hypot(c[0] - a[0], c[1] - a[1]); const nx = (c[1] - a[1]) / l; const nz = -(c[0] - a[0]) / l; const side = Math.sign(nx * x + nz * z) || 1;
    const hi = 0.013 + 0.031 * ease((0.088 - x) / 0.07) + 0.028 * ease((-0.056 - x) / 0.066); const lo = 0.02 * ease((-0.094 - x) / 0.03);
    [[0, lo], [0, hi - 0.002], [0.002, hi], [wall - 0.001, hi], [wall, lo + 0.002]].forEach(([d, y], k) => lines[k].push([x - nx * side * d, y, z - nz * side * d]));
  }
  const band = new Builder(); for (let k = 0; k < 4; k++) band.strip([lines[k], lines[k + 1]], { uv: none }); add(FRAME, band.build());
  add(FRAME, plate(pebble(-HL + 0.012, HL - 0.006, W - 0.006, 0.028, W - 0.006), 0, 0.007));
  // Under the boot: a cushion at either end, and the round plate that holds it all down.
  add(PAD, plate(pebble(-0.104, -0.052, 0.035, 0.012, 0.030), 0.006, 0.015, 0.003)); add(PAD, plate(pebble(0.052, 0.118, 0.038, 0.022, 0.008), 0.006, 0.015, 0.003));
  const disc = (r, n, x = 0, z = 0) => Array.from({ length: n }, (_, i) => [x + r * Math.cos((i / n) * 2 * Math.PI), z + r * Math.sin((i / n) * 2 * Math.PI)]);
  add(PAD, plate(disc(0.043, 24), 0.006, 0.012)); add(FRAME, plate(disc(0.030, 20), 0.011, 0.0135));
  for (const [x, z] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) add(METAL, plate(disc(0.0058, 8, x * 0.0165, z * 0.0165), 0.013, 0.0165, 0.001));
  // The highback, leaning at the calf, with two windows in it.
  const NU = 14; const NV = 14;
  add(ACCENT, shell((u, v) => {
    const k = u * 2 - 1; const a = k * lerp(1.30, 1.02, ease(v * 1.3)) * (1 - 0.10 * Math.sin(Math.PI * v)); const r = lerp(W - 0.010, W - 0.002, v); const h = v * 0.186 * (1 - 0.17 * Math.abs(k) ** 2.8);
    return [-HL + W - Math.cos(a) * r + h * 0.24, 0.028 + h, Math.sin(a) * r];
  }, NU, NV, 0.0058, { keep: (i, j) => i < 4 || i > 9 || ![5, 6, 8, 9].includes(j) }));
  // Straps over the boot: webbing from rail to rail with a pad on top, and a buckle on the outside.
  const strap = ({ x, y, h, lean, w, pad, from, buckle }) => {
    const line = (a) => [x + lean * Math.sin(a), y + Math.sin(a) ** 0.72 * h, -Math.cos(a) * (W + 0.0035)];
    const piece = (a0, a1, wide) => (u, v) => { const a = Math.PI * lerp(a0, a1, u); const [px, py, pz] = line(a); return [px + (v - 0.5) * wide(u), py, pz]; };
    add(FRAME, shell(piece(0, 1, () => w), 20, 1, 0.005));
    add(ACCENT, shell(piece(from, 1 - from, (u) => lerp(w, pad, Math.sin(Math.PI * lerp(0.13, 0.87, u)) ** 0.6)), 14, 1, 0.0085, { off: 0.0035 }));
    add(METAL, shell(piece(buckle, buckle + 0.10, () => w * 0.92), 3, 1, 0.009, { off: 0.0055 }));
  };
  strap({ x: -0.040, y: 0.032, h: 0.066, lean: 0.030, w: 0.026, pad: 0.047, from: 0.21, buckle: 0.835 });
  strap({ x: 0.064, y: 0.018, h: 0.040, lean: 0.020, w: 0.021, pad: 0.036, from: 0.20, buckle: 0.845 });
  return merge(parts);
}

function feetGeometry() {
  const b = binding();
  return merge([[-0.262, 0.30], [0.262, -0.18]].map(([z, a]) => [b, new Matrix4().compose(new Vector3(0.004, THICK + 0.004, z), new Quaternion().setFromEuler(new Euler(0, a, 0)), new Vector3(1, 1, 1))]));
}

// The outline of the deck, blown up a little all round. Drawn from the inside
// only, it shows as an even rim whichever way the board is turned.
function rimGeometry() {
  const g = new BufferGeometry(); const p = []; const idx = []; const ring = []; const grow = 0.021;
  for (let i = 0; i <= ROWS; i++) { const s = rowAt(i); ring.push([Math.max(halfWidth(s), 0.0006), (s * LEN) / 2, rise(s)]); }
  const out = [...ring.map(([w, z, y]) => [w, z, y]), ...ring.slice().reverse().map(([w, z, y]) => [-w, z, y])]; const n = out.length;
  out.forEach(([x, z, y], i) => { const a = out[(i + n - 1) % n]; const b = out[(i + 1) % n]; const d = [b[0] - a[0], b[1] - a[1]]; const l = Math.hypot(...d) || 1; const nx = -d[1] / l; const nz = d[0] / l; const k = Math.sign(nx * x + nz * z) || 1; for (const h of [THICK + grow * 0.8, -grow * 0.8]) p.push(x + nx * k * grow, y + h, z + nz * k * grow); });
  for (let i = 0; i < n; i++) { const a = i * 2; const b = ((i + 1) % n) * 2; idx.push(a, b, a + 1, b, b + 1, a + 1); }
  for (let i = 0; i < ROWS; i++) { const a = i * 2; const b = (i + 1) * 2; const c = (n - 1 - i) * 2; const d = (n - 2 - i) * 2; idx.push(a, c, b, b, c, d, a + 1, b + 1, c + 1, b + 1, d + 1, c + 1); }
  g.setAttribute('position', new Float32BufferAttribute(p, 3)); g.setIndex(idx); return g;
}

/**
 * design: { top: canvas, base: canvas, wall, frame, accent: css, metal, rough, clearcoat }
 */
export class Board extends Group {
  constructor(design, { stance = 'regular', bindings = true } = {}) {
    super();
    if (!Board.geometry) {
      Board.geometry = { ...deckGeometry(), feet: feetGeometry() };
      // What the board blocks out of the light, as one mesh.
      const { top, feet } = Board.geometry; Board.silhouette = { regular: merge([[top], [feet]]), goofy: merge([[top], [feet, new Matrix4().makeRotationY(Math.PI)]]) };
    }
    const geo = Board.geometry;
    this.mat = {
      top: new MeshPhysicalMaterial({ roughness: 0.34, clearcoat: 1, clearcoatRoughness: 0.07 }),
      base: new MeshPhysicalMaterial({ roughness: 0.3, clearcoat: 0.6, clearcoatRoughness: 0.2 }),
      wall: new MeshStandardMaterial({ roughness: 0.5 }),
      edge: new MeshStandardMaterial({ color: 0xdfe6ec, metalness: 1, roughness: 0.22 }),
      feet: new MeshStandardMaterial({ roughness: 0.46, side: DoubleSide, vertexColors: true }),
    };
    // Light may gloss the graphics but never bleach them. (A metal board is all gloss, and is let off.)
    for (const k of ['top', 'base']) this.mat[k].onBeforeCompile = (sh) => { sh.uniforms.gloss = this.gloss; sh.fragmentShader = `uniform float gloss;\n${sh.fragmentShader.replace('#include <opaque_fragment>', 'outgoingLight = min(outgoingLight, totalDiffuse + vec3(gloss));\n#include <opaque_fragment>')}`; };
    this.gloss = { value: GLOSS };
    for (const k of ['top', 'base', 'wall', 'edge']) this.add(new Mesh(geo[k], this.mat[k]));
    const feet = geo.feet.clone(); feet.setAttribute('color', new Float32BufferAttribute(new Float32Array(feet.attributes.position.count * 3), 3));
    this.feet = new Mesh(feet, this.mat.feet);
    this.feet.visible = bindings;
    this.add(this.feet);
    this.rim = null;
    this.setStance(stance);
    if (design) this.setDesign(design);
  }

  setStance(stance) {
    // The heel side has the highbacks: left for regular, right for goofy.
    this.stance = stance === 'goofy' ? 'goofy' : 'regular';
    this.feet.rotation.y = this.stance === 'goofy' ? Math.PI : 0;
  }

  get silhouette() { return Board.silhouette[this.stance]; }

  /** Light the outline up: 0 is off, 1 is full. */
  glow(v, color = '#ffc22e') {
    if (!this.rim) { if (!v) return; this.rim = new Mesh(rimGeometry(), new MeshBasicMaterial({ side: BackSide })); this.children[0].add(this.rim); } // on the top sheet, so a ghost's list of parts stays as it was
    this.rim.visible = v > 0; this.rim.material.color.set(color); this.rim.scale.set(v < 1 ? 0.96 : 1, 1, v < 1 ? 0.995 : 1);
  }

  setDesign(d) {
    const tex = (c) => {
      const t = new CanvasTexture(c);
      t.colorSpace = SRGBColorSpace;
      t.anisotropy = 8;
      t.generateMipmaps = true;
      t.minFilter = LinearMipmapLinearFilter;
      return t;
    };
    this.mat.top.map?.dispose();
    this.mat.base.map?.dispose();
    this.mat.top.map = tex(d.top);
    this.mat.base.map = tex(d.base);
    this.mat.top.metalness = d.metal || 0;
    this.mat.top.roughness = d.rough ?? 0.34;
    this.mat.top.clearcoat = d.clearcoat ?? 1;
    this.mat.wall.color = new Color(d.wall || '#15181f');
    this.gloss.value = d.metal ? 9 : GLOSS;
    // Bindings: chassis, colour, cushions a shade off the chassis, and bare metal.
    const frame = new Color(d.frame || '#15181f'); const inks = [frame, new Color(d.accent || '#2a2f3a'), frame.clone().lerp(new Color('#ffffff'), 0.13), new Color('#c9d2dc')];
    const paint = this.feet.geometry.attributes.color; Board.geometry.feet.userData.part.forEach((k, i) => paint.setXYZ(i, inks[k].r, inks[k].g, inks[k].b)); paint.needsUpdate = true;
    this.mat.top.needsUpdate = true;
    this.mat.base.needsUpdate = true;
    this.design = d;
  }

  /** Cheap copy for the frozen frames of a sequence shot. */
  ghost() {
    const g = new Group();
    this.children.forEach((c) => g.add(c.clone()));
    return g;
  }

  dispose() {
    Object.values(this.mat).forEach((m) => { m.map?.dispose(); m.dispose(); });
  }
}
