// The camera director. One world, one board, a few shots:
//   home    board planted in the snow, mountain and wordmark behind
//   deck    stood over the board at the top of the run-in, waiting to go
//   air     beside the board as it turns, looking down on it (flick mode)
//   poster  the finished trick as a multi-exposure over the jump
//   table   a trick on a loop, for the trickbook
// Every shot is composed inside `frame`, the part of the screen the interface
// leaves free, so the same picture works on a phone and on a desktop.

import {
  BufferGeometry, CanvasTexture, DoubleSide, DynamicDrawUsage, Float32BufferAttribute, LinearFilter, Matrix4, Mesh, MeshBasicMaterial,
  NoToneMapping, PerspectiveCamera, PlaneGeometry, Quaternion, SRGBColorSpace, Vector3, WebGLRenderer,
} from '../../vendor/three.js';
import { World, loadInkMap, groundY, BOOTER, KICKER } from './world.js';
import { Board, LEN } from './board.js';
import { bake, designById, fitType } from './designs.js';

const X = new Vector3(1, 0, 0); const Y = new Vector3(0, 1, 0); const Z = new Vector3(0, 0, 1);
const DEG = Math.PI / 180;
const clamp01 = (x) => Math.min(1, Math.max(0, x));
const mix = (a, b, t) => a + (b - a) * t;
const inOutSine = (t) => t + (0.5 - Math.cos(Math.PI * t) / 2 - t) * 0.35;
const inOut = (t) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);

// Phone frame (x right, y away, z up) to three.js (x right, y up, -z away).
const toThree = (q, out = new Quaternion()) => out.set(q[1], q[3], -q[2], q[0]);
const tQ = new Quaternion(); const tQ2 = new Quaternion(); const tV = new Vector3(); const tV2 = new Vector3();
const pos = new Vector3(); const look = new Vector3();

/** Attitude along a recorded path at fraction u. */
export function sampleQ(path, u, out = new Quaternion()) {
  const t0 = path[0].t; const t = t0 + clamp01(u) * (path[path.length - 1].t - t0);
  let i = 1; while (i < path.length - 1 && path[i].t < t) i++;
  const a = path[i - 1]; const b = path[i]; const k = clamp01((t - a.t) / (b.t - a.t || 1));
  return toThree(a.q, out).slerp(toThree(b.q, tQ), k);
}

export function turning(path) {
  let a = 0;
  for (let i = 1; i < path.length; i++) {
    const p = path[i - 1].q; const q = path[i].q;
    a += 2 * Math.acos(Math.min(1, Math.abs(p[0] * q[0] + p[1] * q[1] + p[2] * q[2] + p[3] * q[3])));
  }
  return a / DEG;
}

export class Stage {
  /** ready: wait for this too before painting (fonts, for the graphics that have lettering). */
  static async create(canvas, { base = '', ready = null, ...look } = {}) {
    const [peak, wood] = await Promise.all([loadInkMap(`${base}assets/art/massif.webp`), loadInkMap(`${base}assets/art/forest.webp`), ready]);
    const s = new Stage(canvas, { peak, wood }, look);
    // Build every shader now, not in the middle of the first jump.
    await Promise.race([s.renderer.compileAsync(s.scene, s.camera), new Promise((r) => setTimeout(r, 5000))]).catch(() => {});
    return s;
  }

  constructor(canvas, maps, { low = false, sky = 'bluebird', board = 'house', stance = 'regular', wear } = {}) {
    const r = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    r.outputColorSpace = SRGBColorSpace;
    r.toneMapping = NoToneMapping;
    this.renderer = r;
    this.low = low;
    this.sharp = 1; // share of the full resolution, lowered on slow phones
    this.camera = new PerspectiveCamera(40, 1, 0.05, 900);
    this.still = new PerspectiveCamera(40, 1, 0.05, 900); // the waiting view without the sway, to measure swipes by
    this.world = new World(r, maps, sky);
    this.scene = this.world.scene;
    this.board = new Board(null);
    this.scene.add(this.board);
    this.shadow = this.world.addShadow(this.board, this.board.silhouette);
    this.ghosts = [];
    this.baked = new Map();
    this.mound = this.world.mound();
    this.trail = this.#trailMesh();
    this.scene.add(this.trail);
    this.word = this.#wordmark();
    this.world.backdrop.add(this.word);
    this.tilt = [0, 0]; // parallax from the phone or pointer, -1..1
    this.sway = [0, 0];
    this.blend = null;
    this.frame = { x: 0, y: 0, w: 1, h: 1 };
    this.shot = 'home'; this.t = 0;
    this.switched = false;
    this.setDesign(board, wear ? { wear } : {});
    if (stance !== 'regular') this.setStance(stance);
    this.setSky(sky);
    this.resize(window.innerWidth, window.innerHeight);
  }

  // ---- looks -------------------------------------------------------------

  setDesign(id, opts = {}) {
    const key = id + (opts.wear || '');
    if (this.designKey === key) return;
    this.designKey = key;
    // Two boards take turns in a game against the dog; do not repaint each time.
    let b = this.baked.get(key);
    if (!b) { b = bake(designById(id), this.low ? 256 : 512, opts); this.baked.set(key, b); if (this.baked.size > 3) this.baked.delete(this.baked.keys().next().value); }
    this.board.setDesign(b);
    this.#clearGhosts();
  }

  setStance(s) { this.board.setStance(s); this.shadow.geometry = this.board.silhouette; this.#clearGhosts(); }

  setSky(id) {
    if (this.skyId === id) return;
    this.world.setSky(id); this.skyId = id = this.world.skyId;
    this.#paintWord();
    this.trail.material.color.set(this.palette.word || this.palette.paper);
  }

  get palette() { return this.world.palette; }

  // The name stands in the sky, behind the summit.
  #wordmark() {
    this.wordCanvas = document.createElement('canvas');
    this.wordCanvas.width = 1536; this.wordCanvas.height = 512;
    this.wordTex = new CanvasTexture(this.wordCanvas);
    this.wordTex.colorSpace = SRGBColorSpace;
    this.wordTex.minFilter = LinearFilter; this.wordTex.generateMipmaps = false;
    const m = new Mesh(new PlaneGeometry(1, 1 / 3), new MeshBasicMaterial({ map: this.wordTex, transparent: true, depthTest: false, depthWrite: false }));
    m.renderOrder = -9.5; m.frustumCulled = false;
    return m;
  }

  #paintWord() {
    const c = this.wordCanvas.getContext('2d');
    c.clearRect(0, 0, 1536, 512);
    fitType(c, 'TAMEDOG', 768, 256, 1500, 470, { fill: this.palette.word || this.palette.paper });
    this.wordTex.needsUpdate = true;
  }

  #trailMesh() {
    const g = new BufferGeometry();
    const p = new Float32BufferAttribute(new Float32Array(60 * 4 * 3), 3); p.setUsage(DynamicDrawUsage);
    g.setAttribute('position', p);
    const idx = []; for (let i = 0; i < 60; i++) idx.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 1, i * 4 + 3, i * 4 + 2);
    g.setIndex(idx);
    const m = new Mesh(g, new MeshBasicMaterial({ transparent: true, opacity: 0.8, side: DoubleSide, depthWrite: false }));
    m.frustumCulled = false; m.visible = false;
    return m;
  }

  // ---- size --------------------------------------------------------------

  resize(w, h, dpr = Math.max(0.75, this.sharp * Math.min(window.devicePixelRatio || 1, this.low ? 1.5 : 2))) {
    this.w = Math.max(1, w); this.h = Math.max(1, h); this.dpr = dpr;
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(this.w, this.h, false);
    if (this.replay) this.#compose();
  }

  /** The free part of the screen, in CSS pixels. */
  setFrame(f, glide = 0) {
    const to = f ? { ...f } : { x: 0, y: 0, w: this.w, h: this.h };
    if (glide) this.frameMove = { from: { ...this.frame }, to, k: 0, time: glide }; else { this.frame = to; this.frameMove = null; }
    if (this.replay) this.#compose(); if (this.shot === 'deck') this.#setDeck(); else if (this.shot === 'air') this.#setAir();
  }

  // Put the optical centre on the frame's centre and let `fov` span its height.
  #lens(c, fov, f = this.frame) {
    const cx = f.x + f.w / 2; const cy = f.y + f.h / 2;
    const fw = 2 * Math.max(cx, this.w - cx); const fh = 2 * Math.max(cy, this.h - cy);
    c.fov = (2 * Math.atan(Math.tan((fov * DEG) / 2) * (fh / f.h))) / DEG;
    c.setViewOffset(fw, fh, fw / 2 - cx, fh / 2 - cy, this.w, this.h);
    c.aspect = fw / fh;
    c.updateProjectionMatrix();
  }

  /** World point under frame coordinates (-1..1 across, -1 bottom .. 1 top) at a depth. */
  #at(x, y, depth) {
    const c = this.camera; const f = this.frame;
    const px = f.x + ((x + 1) / 2) * f.w; const py = f.y + ((1 - y) / 2) * f.h;
    const v = tV2.set((px / this.w) * 2 - 1, 1 - (py / this.h) * 2, 0.5).unproject(c).sub(c.position).normalize();
    return c.position.clone().addScaledVector(v, depth / v.dot(tV.set(0, 0, -1).applyQuaternion(c.quaternion)));
  }

  /** Where a spot on the snow beside the home board lands on screen, in CSS pixels. */
  homeSpot(x, z = HOME_Z) {
    const at = (y) => { tV.set(x, groundY(x, z) + y, z).project(this.camera); return [((tV.x + 1) / 2) * this.w, ((1 - tV.y) / 2) * this.h]; };
    const [px, y0] = at(0); const [, y1] = at(1);
    return { x: px, y: y0, metre: y0 - y1 };
  }

  // ---- shots -------------------------------------------------------------

  #cut(shot, blend) {
    this.blend = blend ? { pos: this.camera.position.clone(), q: this.camera.quaternion.clone(), k: 0, time: blend } : null;
    this.shot = shot; this.t = 0;
    this.word.visible = this.mound.visible = shot === 'home';
    this.trail.visible = false;
    this.shadow.visible = shot !== 'poster';
    this.board.visible = true; this.board.glow(0);
    if (shot !== 'poster') { this.#clearGhosts(); this.replay = null; }
    if (shot === 'rack') this.word.visible = false;
    this.world.fill.intensity = { rack: 1.5, table: 0.9, home: 0.45, deck: 0.25 }[shot] || 0;
    const k = this.world.kicker; k.visible = shot === 'poster'; this.world.booter.visible = false; k.userData.marks.position.y = 0;
    k.position.set(0, 0, 0); k.rotation.y = 0; k.scale.setScalar(1);
    this.world.snowMat.uniforms.groom.value = shot === 'poster' || shot === 'home' ? 0.55 : 0.8;
    // At home the summit stands under the M, clear of the board.
    this.deckIs = this.airIs = null; if (shot === 'deck') this.#setDeck(); else if (shot === 'air') this.#setAir(); else this.#land({ summit: shot === 'home' ? 4.6 : 0 });
  }

  #land({ bend, from, far, summit }) { this.world.roll(bend, from, far); this.world.peak.rotation.y = this.world.wood.rotation.y = summit * DEG; }

  get #wide() { return this.frame.w / this.frame.h > 1.05; }
  #setAir() { const A = this.#wide ? AIR.wide : AIR.tall; if (this.airIs !== A) { this.airIs = A; this.#land(A); } }

  // The jump the board is looking at, for the shape of the screen: far off on a phone, right in front on a wide one.
  #setDeck() {
    const D = this.#wide ? DECK.wide : DECK.tall; if (this.deckIs === D) return; this.deckIs = D; this.#land(D); const { kicker, booter } = this.world; const { jump } = D;
    kicker.visible = !D.booter; booter.visible = !!D.booter; const sink = (z) => this.world.land(0, z) - groundY(0, z); // the flags do not roll away with the land by themselves
    if (D.booter) { booter.userData.marks.position.y = sink(BOOTER.z1); return; }
    // A small jump close by reads as a big one far off.
    const s = jump.size; const lip = jump.z + KICKER.z1 * s; kicker.scale.setScalar(s); kicker.position.set(0, groundY(0, lip) - s * groundY(0, KICKER.z1) - 0.02, jump.z); kicker.userData.marks.position.y = sink(lip) / s;
  }

  home(blend = 0) { this.#cut('home', blend); }

  deck(blend = 0) { this.#cut('deck', blend); this.pop = 0; this.show = null; }

  /** Act a trick out over the jump, again and again. */
  demo(path, { loop = 1.2, rest = 1.5 } = {}) {
    this.#clearGhosts(); this.show = path && { path, loop, rest, t: -0.7 }; if (!path) return;
    const g = this.board.ghost(); g.visible = false; this.scene.add(g); this.ghosts.push(g);
  }

  #act(dt) {
    const s = this.show; const [g] = this.ghosts; if (!g) return; s.t += dt; if (s.t > s.loop + s.rest) s.t = 0;
    const k = s.t / s.loop; const lead = 0.16 / s.loop; g.visible = k > -lead && k < 1 + lead; if (!g.visible) return;
    const u = clamp01(k); const size = Math.min(1, (k + lead) / lead, (1 + lead - k) / lead);
    const { show, high, at, lean, rise = 1.6 } = this.deckIs.jump; g.scale.setScalar(Math.max(0.01, show * size)); g.position.set(0, groundY(0, DECK.z) + high + rise * u * (1 - u), at);
    sampleQ(s.path, inOutSine(u), g.quaternion); if (this.switched) g.quaternion.premultiply(tQ.setFromAxisAngle(Y, Math.PI)); if (lean) g.quaternion.premultiply(tQ.setFromAxisAngle(X, lean * DEG));
  }

  /**
   * The waiting board on the screen, both ways: at(x, y) is the pixel of a spot
   * on it, under(px, py) the spot below a pixel. Spots are measured from the
   * middle of the board in half lengths: x to the right, y toward the nose end.
   */
  deckMap() {
    const c = this.still; this.#deckView(c, 0, 0); c.position.copy(pos); c.up.copy(Y); c.lookAt(look); c.updateMatrixWorld();
    const there = new Matrix4().multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse); const back = there.clone().invert(); const eye = c.position.clone();
    const { w, h } = this; const L = LEN / 2; const top = groundY(0, DECK.z) + DECK.lift + 0.016;
    return {
      at(x, y) { const v = new Vector3(x * L, top, DECK.z - y * L).applyMatrix4(there); return { x: ((v.x + 1) / 2) * w, y: ((1 - v.y) / 2) * h }; },
      under(px, py) { const v = new Vector3((px / w) * 2 - 1, 1 - (py / h) * 2, 0.5).applyMatrix4(back).sub(eye).normalize(); const k = (top - eye.y) / Math.min(v.y, -0.16); return { x: (eye.x + v.x * k) / L, y: (DECK.z - eye.z - v.z * k) / L }; }, // the sky counts as a long way off
    };
  }

  // Stood over the tail, looking past the nose at the jump.
  #deckView(c, tx, ty) {
    const { fov, up, back, pitch } = this.deckIs || DECK.tall; this.#lens(c, fov); const y = groundY(0, DECK.z) + DECK.lift + up;
    pos.set(tx * 0.10, y + ty * 0.03, DECK.z + back); look.set(tx * 0.03, y - Math.tan(pitch * DEG) * 2, pos.z - 2);
  }

  /** A nudge to the board on the deck, e.g. when a finger lands on it. */
  nudge(v) { this.pop = v; }

  air(blend = 0) { this.#cut('air', blend); this.airQ = this.airQ || new Quaternion(); this.airQ.identity(); this.airY = 0; this.down = null; }

  /** near: how good a moment this is to land, 0 to 1. The board's edge lights up. */
  setAir(q, height, near = 0) { toThree(q, this.airQ); this.airY = height; this.board.glow(near); }

  /** The tap: from wherever it is, the board comes down. what: stomped | clean | sketchy | bail */
  touchdown(what) {
    const bail = what === 'bail'; const face = tV.set(0, 0, -1).applyQuaternion(this.airQ); const flat = new Quaternion().setFromAxisAngle(Y, face.z > 0 ? Math.PI : 0);
    this.down = { t: 0, from: this.airY, q: this.airQ.clone(), flat, bail, hit: false }; this.board.glow(what === 'stomped' ? 1 : what === 'clean' ? 0.5 : 0, what === 'clean' ? '#ffffff' : undefined);
  }

  // Down in a tenth of a second and flat, or not flat and over it goes.
  #settle(dt) {
    const d = this.down; d.t += dt; const k = clamp01(d.t / 0.11); const snow = 0.03 - AIR.lift; this.airY = snow + (d.from - snow) * (1 - k * k);
    if (d.bail) { const past = Math.max(0, d.t - 0.11); this.airQ.copy(d.q).premultiply(tQ.setFromAxisAngle(X, -past * 9)).premultiply(tQ.setFromAxisAngle(Z, past * 5)); this.airY += 0.9 * past * Math.max(0, 1 - past * 1.6); } else this.airQ.copy(d.q).slerp(d.flat, k);
    if (k >= 1 && !d.hit) { d.hit = true; this.world.splash(tV.set(0, groundY(0, AIR.z) + 0.05, AIR.z), d.bail ? 1.5 : 1); }
  }

  /** One board turning slowly, for the shop. */
  rack() { this.#cut('rack', 0); this.shadow.visible = false; }

  table(path, { loop = 2.1, rest = 0.5 } = {}) { if (this.shot !== 'table') this.#cut('table', 0); this.shadow.visible = false; this.t = 0; this.loop = { path, loop, rest }; }

  /**
   * Play a throw back as a sequence shot.
   * path: recorded attitude; switched: took off tail first; bail: crashed.
   */
  poster(path, { bail = false, switched = false, duration = 1.05, instant = false } = {}) {
    this.#cut('poster', 0);
    const slim = this.frame.w / this.frame.h < 0.95; const most = slim ? 5 : Math.round(Math.min(8, Math.max(5, 4.4 + turning(path) / 240)));
    this.replay = { path, bail, switched, duration, n: most, landed: false };
    this.#compose(); if (!slim) { this.replay.n = Math.max(5, Math.min(most, 1 + Math.floor(this.replay.room + 0.3))); this.#compose(); } const { n } = this.replay;
    this.#clearGhosts();
    for (let i = 0; i < n - 1; i++) { const g = this.board.ghost(); g.visible = false; this.scene.add(g); this.ghosts.push(g); }
    this.world.puff.visible = false;
    if (instant) { this.t = duration + 3; this.replay.quiet = true; }
  }

  /** Fill the rest of the poster at once. */
  hurry() { if (this.replay) this.t = Math.max(this.t, this.replay.duration); }

  #clearGhosts() { this.ghosts.forEach((g) => this.scene.remove(g)); this.ghosts = []; }

  // The flight is laid out on the screen, so it fills any shape of frame, and
  // comes down on the frame's bottom edge: on top of the trick's own name.
  #compose() {
    const c = this.camera; const keep = [c.position.clone(), c.quaternion.clone()];
    this.#posterView(); c.position.copy(pos); c.up.copy(Y); c.lookAt(look); c.updateMatrixWorld();
    const f = this.frame; const slim = clamp01((1.25 - f.w / f.h) / 0.5); // 1 on phones
    const span = mix(5.6, 3.05, slim); // metres of world across the frame
    const depth = (f.w / f.h) > 0 ? span / (2 * Math.tan((POSTER_FOV * DEG) / 2) * (f.w / f.h)) : 9;
    const d = Math.min(12, Math.max(5.2, depth));
    const foot = -1 + (0.115 * 2 * f.w) / f.h / 1.4;
    this.replay.arc = { a: this.#at(mix(-0.66, -0.60, slim), foot + 0.20, d * 1.10), m: this.#at(mix(-0.04, 0, slim), mix(1.95, 2.12, slim), d * 1.04), b: this.#at(mix(0.60, 0.56, slim), foot, d) };
    // Kicker in profile at the left, its lip under the first exposure.
    const k = this.world.kicker; const lip = this.#at(mix(-0.70, -0.74, slim), -1, 14.5);
    k.rotation.y = -Math.PI / 2 + 0.20;
    const arm = new Vector3(0, 0, KICKER.z1).applyAxisAngle(Y, k.rotation.y);
    k.position.set(lip.x - arm.x, groundY(lip.x, lip.z) - groundY(0, KICKER.z1) - 0.03, lip.z - arm.z);
    // Dashes along the flight.
    const P = this.trail.geometry.attributes.position; const N = 60; const side = new Vector3(); const a = new Vector3(); const b = new Vector3();
    for (let i = 0; i < N; i++) {
      const u = i / N; this.#arcAt(u, a); this.#arcAt(u + 0.55 / N, b);
      side.copy(b).sub(a).cross(tV.copy(a).sub(c.position)).normalize().multiplyScalar(0.016 * (d / 8));
      P.setXYZ(i * 4, a.x + side.x, a.y + side.y, a.z + side.z); P.setXYZ(i * 4 + 1, a.x - side.x, a.y - side.y, a.z - side.z);
      P.setXYZ(i * 4 + 2, b.x + side.x, b.y + side.y, b.z + side.z); P.setXYZ(i * 4 + 3, b.x - side.x, b.y - side.y, b.z - side.z);
    }
    P.needsUpdate = true;
    this.#space(); this.ghosts.forEach((g, i) => { if (g.visible) this.#pose(this.#when(i), g); });
    c.position.copy(keep[0]); c.quaternion.copy(keep[1]);
  }

  // When along the flight each frozen board is caught: equal steps along the arc
  // as it looks on the screen, or the ones near the top would sit on each other.
  // room: how many of them fit end to end.
  #space() {
    const N = 48; const at = [0]; const a = new Vector3(); let px = 0; let py = 0; const k = this.camera.aspect;
    for (let i = 0; i <= N; i++) { this.#arcAt(i / N, a); if (i === N / 2) this.replay.room = Math.tan((this.camera.fov / 2) * DEG) * a.distanceTo(this.camera.position) / LEN; a.project(this.camera); if (i) at.push(at[i - 1] + Math.hypot((a.x - px) * k, a.y - py)); px = a.x; py = a.y; }
    this.replay.room *= at[N];
    this.replay.at = Array.from({ length: this.replay.n - 1 }, (_, g) => { const d = (at[N] * g) / (this.replay.n - 1); let i = 1; while (i < N && at[i] < d) i++; return (i - 1 + (d - at[i - 1]) / (at[i] - at[i - 1] || 1)) / N; });
  }
  #when(i) { return this.replay.at[i] ?? i / this.ghosts.length; }

  #arcAt(u, out) {
    const { a, m, b } = this.replay.arc; const v = 1 - u;
    return out.set(0, 0, 0).addScaledVector(a, v * v).addScaledVector(m, 2 * u * v).addScaledVector(b, u * u);
  }

  // Travelling to the right and a little away, nose up off the lip and down into the landing.
  #pose(u, o) {
    const r = this.replay;
    this.#arcAt(u, o.position);
    sampleQ(r.path, u, o.quaternion);
    o.quaternion.premultiply(tQ.setFromAxisAngle(Y, -66 * DEG + (r.switched ? Math.PI : 0)));
    o.quaternion.premultiply(tQ.setFromAxisAngle(Z, mix(20, -8, u) * DEG));
    // Leant toward the camera so the graphics show, levelling out to land.
    o.quaternion.premultiply(tQ.setFromAxisAngle(X, (6 + 46 * Math.sin(Math.PI * Math.min(1, u * 1.02))) * DEG));
  }

  #posterView() {
    this.#lens(this.camera, POSTER_FOV);
    pos.set(this.sway[0] * 0.10, 1.05 + this.sway[1] * 0.05, 3.4);
    // Horizon just above the bottom edge of the frame.
    look.set(pos.x, pos.y + Math.tan(12.6 * DEG) * 10, pos.z - 10);
  }

  // ---- every frame -------------------------------------------------------

  update(dt) {
    this.t += dt;
    const c = this.camera; const b = this.board; const t = this.t;
    if (this.frameMove) {
      const m = this.frameMove; m.k = clamp01(m.k + dt / m.time); const e = inOut(m.k);
      for (const k of ['x', 'y', 'w', 'h']) this.frame[k] = mix(m.from[k], m.to[k], e);
      if (m.k >= 1) this.frameMove = null;
    }
    for (let i = 0; i < 2; i++) this.sway[i] += (this.tilt[i] - this.sway[i]) * Math.min(1, dt * 5);
    const [tx, ty] = this.sway;
    c.up.copy(Y);

    if (this.shot === 'home') this.#homeView(t, tx, ty);
    else if (this.shot === 'deck') {
      this.#deckView(c, tx, ty); const z = DECK.z; this.pop *= Math.exp(-dt * 9);
      b.position.set(0, groundY(0, z) + DECK.lift + this.pop * 0.08, z);
      b.quaternion.setFromAxisAngle(Z, -tx * 0.10).multiply(tQ.setFromAxisAngle(X, ty * 0.05 + Math.atan((groundY(0, z - 0.6) - groundY(0, z + 0.6)) / 1.2)));
      if (this.switched) b.quaternion.multiply(tQ.setFromAxisAngle(Y, Math.PI));
      if (this.show) this.#act(dt);
    } else if (this.shot === 'air') {
      if (this.down) this.#settle(dt);
      this.#lens(c, AIR.fov); const f = this.frame; const k = 1.62 * (f.h / 2 / Math.tan((AIR.fov / 2) * DEG)); const d = Math.max(k / (0.92 * f.w), k / (0.70 * f.h)); // as near as a board stood on end or turned across allows
      const y = groundY(0, AIR.z) + AIR.lift + this.airY; b.position.set(0, y, AIR.z); b.quaternion.copy(this.airQ);
      const el = this.airIs.el * DEG; const az = this.airIs.az * DEG; const follow = groundY(0, AIR.z) + AIR.lift + Math.max(0, this.airY) * 0.86; // it lets a landing board drop out of the middle
      pos.set(Math.sin(az) * Math.cos(el) * d + tx * 0.1, follow + Math.sin(el) * d, AIR.z + Math.cos(az) * Math.cos(el) * d); look.set(0, follow, AIR.z);
      if (this.switched) b.quaternion.premultiply(tQ.setFromAxisAngle(Y, Math.PI));
    } else if (this.shot === 'table') {
      this.#lens(c, 30);
      pos.set(tx * 0.1, 3.1, 3.6); look.set(0, 3.42, -6);
      const { path, loop, rest } = this.loop; const k = clamp01(((t % loop) - rest * 0.4) / (loop - rest));
      b.position.set(0, 2.98 + 1.5 * k * (1 - k), -1.2);
      sampleQ(path, k, b.quaternion);
      if (this.switched) b.quaternion.premultiply(tQ.setFromAxisAngle(Y, Math.PI));
      b.quaternion.premultiply(tQ.setFromAxisAngle(X, 34 * DEG));
    } else if (this.shot === 'rack') {
      this.#lens(c, 30);
      pos.set(tx * 0.12, 3.1, 3.5); look.set(0, 3.42, -6);
      b.position.set(0, 3.16, -1.0);
      b.quaternion.setFromAxisAngle(X, Math.PI / 2 - 0.06).premultiply(tQ.setFromAxisAngle(Y, -0.5 + t * 0.8)).premultiply(tQ.setFromAxisAngle(Z, -0.16));
    } else if (this.shot === 'poster') {
      this.#posterView();
      this.#play(t);
    }

    c.position.copy(pos); c.lookAt(look);
    if (this.blend) {
      const f = this.blend; f.k = clamp01(f.k + dt / f.time); const e = inOut(f.k);
      c.position.lerpVectors(f.pos, pos, e); tQ2.copy(c.quaternion); c.quaternion.slerpQuaternions(f.q, tQ2, e);
      if (f.k >= 1) this.blend = null;
    }
    c.updateMatrixWorld();
    if (this.word.visible) this.#placeWord();
    this.world.focus.copy(this.shot === 'poster' ? tV.set(0, 2, -5) : b.position);
    this.world.update(dt, c, this.h * this.dpr);
  }

  #homeView(t, tx, ty) {
    const c = this.camera; const b = this.board;
    this.#lens(c, HOME_FOV);
    const z = HOME_Z; const x = 0.42; const g = groundY(x, z);
    pos.set(tx * 0.16, 0.62 + ty * 0.06, 5.4);
    const pitch = 5.7 * DEG;
    look.set(tx * 0.04, pos.y + Math.tan(pitch) * 10, pos.z - 10);
    b.position.set(x, g + 0.60, z);
    this.mound.position.set(x - 0.075, g - 0.03, z + 0.05);
    // Stood on its tail with the top sheet to camera, leaning like someone left it there.
    b.quaternion.setFromAxisAngle(X, Math.PI / 2 - 0.12).premultiply(tQ.setFromAxisAngle(Y, -0.40 + tx * 0.05)).premultiply(tQ.setFromAxisAngle(Z, -0.11));
  }

  #placeWord() {
    const D = 430; const k = Math.tan((HOME_FOV * DEG) / 2) * D; const f = this.frame;
    const wide = Math.min((2 * k * f.w) / f.h * 0.915, 2 * k * 0.98);
    const tall = Math.min(2 * k * 0.215, wide * 0.40);
    this.word.scale.set(wide * (1536 / 1500), tall * (512 / 470) * 3, 1);
    // Its centre sits this far down the frame.
    const y = k * (1 - 2 * (this.wordAt || 0.20));
    const q = this.camera.quaternion;
    this.word.position.set(0, y, -D).applyQuaternion(q);
    this.word.quaternion.copy(q);
  }

  #play(t) {
    const r = this.replay; const u = clamp01(t / r.duration);
    this.#pose(u, this.board);
    this.trail.visible = true;
    this.trail.geometry.setDrawRange(0, Math.floor(u * 60) * 6);
    this.ghosts.forEach((g, i) => { const gu = this.#when(i); if (u >= gu && !g.visible) { this.#pose(gu, g); g.visible = true; } });
    if (u >= 1 && !r.landed) {
      r.landed = true;
      if (!r.quiet) this.world.splash(this.board.position, r.bail ? 1.5 : 1);
      r.onLand?.();
    }
  }

  render() { this.renderer.render(this.scene, this.camera); }
}

const POSTER_FOV = 34;
// The land rolls away in front of these two cameras, so that a view down at the board still has the mountains in it.
export const DECK = {
  z: 4, lift: 0.045,
  tall: { fov: 72, up: 1.76, back: 1.34, pitch: 35, bend: 0.042, from: 3.1, far: 0.7, summit: 12, jump: { z: 0.7, size: 0.5, show: 1.05, high: 0.12, at: 0.4 } }, // before a jump the summit stands beside the kicker
  wide: { fov: 50, up: 1.8, back: 2.5, pitch: 22, bend: 0.03, from: 2.4, far: 0.9, summit: 12, booter: true, jump: { show: 2, high: 1.0, at: -0.4, lean: 26, rise: 1.2 } },
};
export const AIR = {
  z: 0.6, lift: 0.75, fov: 40,
  tall: { el: 34, az: 32, bend: 0.012, from: 4, far: 0.5, summit: 0 },
  wide: { el: 25, az: 20, bend: 0.012, from: 4, far: 0.9, summit: 0 }, // lower down, so that the score stands on the sky and the lift out of its way
};
const HOME_FOV = 24.5;
const HOME_Z = -1.2;
