// The snowboard: a real outline (nose, tail, sidecut), camber, bevelled top,
// steel edges, and a pair of bindings.
// Axes: x across (right edge +), y up through the top sheet, z along, nose at -z.

import {
  BufferGeometry, CanvasTexture, Color, Euler, Float32BufferAttribute, Group, Matrix4, Mesh, MeshPhysicalMaterial, MeshStandardMaterial,
  Quaternion, SRGBColorSpace, LinearMipmapLinearFilter, DoubleSide, Vector3,
} from '../../vendor/three.js';

export const LEN = 1.56;
const TIP = 0.176; // half width where nose and tail are widest
const WAIST = 0.148;
const CONTACT = 0.8;
const THICK = 0.0135;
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

// A thick curved sheet from a function of (u, v), for bindings.
function shell(f, nu, nv, t) {
  const b = new Builder();
  const uv = () => [0, 0];
  const outer = []; const inner = [];
  for (let j = 0; j <= nv; j++) {
    const o = []; const n = [];
    for (let i = 0; i <= nu; i++) {
      const p = f(i / nu, j / nv);
      const e = 1e-3;
      const a = f(Math.min(1, i / nu + e), j / nv); const a0 = f(Math.max(0, i / nu - e), j / nv);
      const c = f(i / nu, Math.min(1, j / nv + e)); const c0 = f(i / nu, Math.max(0, j / nv - e));
      const du = a.map((v, k) => v - a0[k]); const dv = c.map((v, k) => v - c0[k]);
      const m = [du[1] * dv[2] - du[2] * dv[1], du[2] * dv[0] - du[0] * dv[2], du[0] * dv[1] - du[1] * dv[0]];
      const l = Math.hypot(...m) || 1;
      o.push(p.map((v, k) => v + (m[k] / l) * t * 0.5));
      n.push(p.map((v, k) => v - (m[k] / l) * t * 0.5));
    }
    outer.push(o); inner.push(n);
  }
  b.strip(outer, { flip: true, uv }).strip(inner, { flip: false, uv });
  // close the rim
  b.strip([outer[0], inner[0]], { flip: true, uv });
  b.strip([outer[nv], inner[nv]], { flip: false, uv });
  b.strip(outer.map((r, j) => [r[0], inner[j][0]]), { flip: false, uv });
  b.strip(outer.map((r, j) => [r[nu], inner[j][nu]]), { flip: true, uv });
  return b.build();
}

const lerp = (a, b, t) => a + (b - a) * t;

/** Join geometries, each moved by its matrix. */
export function merge(list) {
  const p = []; const n = []; const uv = []; const idx = []; const v = new Vector3();
  for (const [g, m] of list) {
    const base = p.length / 3; const P = g.attributes.position; const N = g.attributes.normal;
    for (let i = 0; i < P.count; i++) {
      v.fromBufferAttribute(P, i); if (m) v.applyMatrix4(m); p.push(v.x, v.y, v.z);
      v.fromBufferAttribute(N, i); if (m) v.transformDirection(m); n.push(v.x, v.y, v.z);
      uv.push(0, 0);
    }
    for (let i = 0; i < g.index.count; i++) idx.push(base + g.index.getX(i));
  }
  const o = new BufferGeometry();
  o.setAttribute('position', new Float32BufferAttribute(p, 3)); o.setAttribute('normal', new Float32BufferAttribute(n, 3)); o.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  o.setIndex(idx);
  return o;
}

/** One binding, heel toward -x, standing on y = 0: { frame: [...], accent: [...] } */
function binding() {
  const frame = []; const accent = [];
  const HL = 0.132; const W = 0.052;
  // Footbed: a rounded slab, higher at the sides.
  frame.push(shell((u, v) => {
    const x = lerp(-HL, HL * 0.98, v);
    const k = u * 2 - 1;
    const w = W * (1 - 0.10 * Math.pow(Math.abs(v * 2 - 1), 3)) * (v < 0.08 ? 0.8 + v * 2.5 : v > 0.92 ? 0.8 + (1 - v) * 2.5 : 1);
    return [x, 0.012 + 0.010 * Math.pow(Math.abs(k), 4), k * w];
  }, 8, 10, 0.014));
  // Heel hoop.
  frame.push(shell((u, v) => {
    const a = lerp(-1.75, 1.75, u);
    const r = W + 0.003;
    return [-HL + 0.052 - Math.cos(a) * r * 1.02, lerp(0.014, 0.062, v) + 0.012 * Math.cos(a) * v, Math.sin(a) * r];
  }, 16, 3, 0.007));
  // Highback: curved, leaning forward, narrowing toward the top.
  accent.push(shell((u, v) => {
    const a = lerp(-1.18, 1.18, u) * lerp(1, 0.86, v);
    const r = lerp(W - 0.002, W * 1.02, v);
    const topCut = 1 - 0.20 * Math.pow(Math.abs(u * 2 - 1), 2.6);
    const h = v * 0.176 * topCut;
    return [-HL + 0.050 - Math.cos(a) * r + h * 0.20, 0.040 + h, Math.sin(a) * r];
  }, 16, 8, 0.0055));
  // Straps: arches over the boot.
  const strap = (x0, h, w, lean) => shell((u, v) => {
    const a = Math.PI * u;
    const x = x0 + (v - 0.5) * w * (0.72 + 0.28 * Math.sin(a)) + lean * Math.sin(a);
    return [x, 0.020 + Math.pow(Math.sin(a), 0.62) * h, -Math.cos(a) * (W + 0.006)];
  }, 18, 3, 0.007);
  accent.push(strap(-0.030, 0.086, 0.052, 0.018));
  frame.push(strap(0.078, 0.050, 0.040, 0.012));
  return { frame, accent };
}

function feetGeometry() {
  const b = binding(); const out = { frame: [], accent: [] };
  for (const [z, a] of [[-0.262, 0.30], [0.262, -0.18]]) {
    const m = new Matrix4().compose(new Vector3(0.004, THICK + 0.005, z), new Quaternion().setFromEuler(new Euler(0, a, 0)), new Vector3(1, 1, 1));
    for (const k of ['frame', 'accent']) out[k].push(...b[k].map((g) => [g, m]));
  }
  return { frame: merge(out.frame), accent: merge(out.accent) };
}

/**
 * design: { top: canvas, base: canvas, wall: css, frame: css, accent: css, gloss }
 */
export class Board extends Group {
  constructor(design, { stance = 'regular', bindings = true } = {}) {
    super();
    if (!Board.geometry) {
      Board.geometry = { ...deckGeometry(), ...feetGeometry() };
      // What the board blocks out of the light, as one mesh.
      Board.silhouette = { regular: merge([[Board.geometry.top], [Board.geometry.frame], [Board.geometry.accent]]) };
      const turn = new Matrix4().makeRotationY(Math.PI);
      Board.silhouette.goofy = merge([[Board.geometry.top], [Board.geometry.frame, turn], [Board.geometry.accent, turn]]);
    }
    const geo = Board.geometry;
    this.mat = {
      top: new MeshPhysicalMaterial({ roughness: 0.34, clearcoat: 1, clearcoatRoughness: 0.07 }),
      base: new MeshPhysicalMaterial({ roughness: 0.3, clearcoat: 0.6, clearcoatRoughness: 0.2 }),
      wall: new MeshStandardMaterial({ roughness: 0.5 }),
      edge: new MeshStandardMaterial({ color: 0xdfe6ec, metalness: 1, roughness: 0.22 }),
      frame: new MeshStandardMaterial({ color: 0x15181f, roughness: 0.48, side: DoubleSide }),
      accent: new MeshStandardMaterial({ roughness: 0.42, side: DoubleSide }),
    };
    for (const k of ['top', 'base', 'wall', 'edge']) this.add(new Mesh(geo[k], this.mat[k]));
    this.feet = new Group();
    for (const k of ['frame', 'accent']) this.feet.add(new Mesh(geo[k], this.mat[k]));
    this.feet.visible = bindings;
    this.add(this.feet);
    this.setStance(stance);
    if (design) this.setDesign(design);
  }

  setStance(stance) {
    // The heel side has the highbacks: left for regular, right for goofy.
    this.stance = stance === 'goofy' ? 'goofy' : 'regular';
    this.feet.rotation.y = this.stance === 'goofy' ? Math.PI : 0;
  }

  get silhouette() { return Board.silhouette[this.stance]; }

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
    this.mat.frame.color = new Color(d.frame || '#15181f');
    this.mat.accent.color = new Color(d.accent || '#2a2f3a');
    this.mat.top.needsUpdate = true;
    this.mat.base.needsUpdate = true;
    this.design = d;
  }

  /** Cheap copy for the frozen frames of a sequence shot. */
  ghost() {
    const g = new Group();
    this.children.forEach((c) => g.add(c.clone()));
    g.children[g.children.length - 1].rotation.copy(this.feet.rotation);
    return g;
  }

  dispose() {
    Object.values(this.mat).forEach((m) => { m.map?.dispose(); m.dispose(); });
  }
}
