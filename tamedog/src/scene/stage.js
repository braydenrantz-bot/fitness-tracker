// The camera director. One world, one board, a few shots:
//   home    board planted in the snow, mountain and wordmark behind
//   deck    straight down on the board: what you see while holding the phone
//   air     the board in front of you, spinning (flick mode)
//   poster  the finished trick as a multi-exposure over the jump
//   table   a trick on a loop, for the trickbook
// Every shot is composed inside `frame`, the part of the screen the interface
// leaves free, so the same picture works on a phone and on a desktop.

import {
  BufferGeometry, CanvasTexture, DoubleSide, DynamicDrawUsage, Float32BufferAttribute, LinearFilter, Mesh, MeshBasicMaterial,
  NoToneMapping, PerspectiveCamera, PlaneGeometry, Quaternion, SRGBColorSpace, Vector3, WebGLRenderer,
} from '../../vendor/three.js';
import { World, loadInkMap, groundY, KICKER } from './world.js';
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
const tQ = new Quaternion(); const tQ2 = new Quaternion(); const tQ3 = new Quaternion(); const tV = new Vector3(); const tV2 = new Vector3();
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
    this.trail.material.color.set(this.palette.paper);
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
    fitType(c, 'TAMEDOG', 768, 256, 1500, 470, { fill: this.palette.paper });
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
    if (this.replay) this.#compose();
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
    this.board.visible = true;
    if (shot !== 'poster') { this.#clearGhosts(); this.replay = null; }
    if (shot === 'rack') this.word.visible = false;
    this.world.fill.intensity = { rack: 1.5, table: 0.9, home: 0.45, deck: 0.25 }[shot] || 0;
    const k = this.world.kicker;
    k.visible = shot === 'air' || shot === 'poster';
    k.position.set(0, 0, 0); k.rotation.y = 0;
    // At home the summit stands under the M, clear of the board.
    this.world.peak.rotation.y = this.world.wood.rotation.y = shot === 'home' ? 4.6 * DEG : 0;
    this.world.snowMat.uniforms.groom.value = shot === 'poster' || shot === 'home' ? 0.55 : 1;
  }

  home(blend = 0) { this.#cut('home', blend); }

  deck(blend = 0) { this.#cut('deck', blend); this.pop = 0; this.show = null; }

  /** Act out a trick on the deck, over and over, as your phone should do it. */
  demo(path, { loop = 1.2, rest = 2.6 } = {}) { this.show = path && { path, loop, rest, t: -0.7 }; }

  /** The middle of the deck board and half its length, in CSS pixels. */
  deckSpot() {
    const f = this.frame; const slim = f.w / f.h; const d = Math.max(3.55, 1.05 / Math.max(0.2, slim));
    return { x: f.x + f.w / 2, y: f.y + f.h / 2, half: ((LEN / 2) * (f.h / 2)) / (Math.tan(15 * DEG) * (d + 0.04)) };
  }

  /** A nudge to the board on the deck, e.g. when a finger lands on it. */
  nudge(v) { this.pop = v; }

  air(blend = 0) { this.#cut('air', blend); this.airQ = this.airQ || new Quaternion(); this.airQ.identity(); this.airY = 0; }

  setAir(q, height) { toThree(q, this.airQ); this.airY = height; }

  /** One board turning slowly, for the shop. */
  rack() { this.#cut('rack', 0); this.shadow.visible = false; }

  table(path, { loop = 2.1, rest = 0.5 } = {}) { if (this.shot !== 'table') this.#cut('table', 0); this.shadow.visible = false; this.t = 0; this.loop = { path, loop, rest }; }

  /**
   * Play a throw back as a sequence shot.
   * path: recorded attitude; switched: took off tail first; bail: crashed.
   */
  poster(path, { bail = false, switched = false, duration = 1.05, instant = false } = {}) {
    this.#cut('poster', 0);
    const n = Math.round(Math.min(8, Math.max(5, 4.4 + turning(path) / 240)));
    this.replay = { path, bail, switched, duration, n, landed: false };
    this.#compose();
    this.#clearGhosts();
    for (let i = 0; i < n - 1; i++) { const g = this.board.ghost(); g.visible = false; this.scene.add(g); this.ghosts.push(g); }
    this.world.puff.visible = false;
    if (instant) { this.t = duration + 3; this.replay.quiet = true; }
  }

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
    this.ghosts.forEach((g, i) => { if (g.visible) this.#pose(i / this.ghosts.length, g); });
    c.position.copy(keep[0]); c.quaternion.copy(keep[1]);
  }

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
      this.#lens(c, 30);
      // Straight down at your own board.
      const slim = this.frame.w / this.frame.h;
      const d = Math.max(3.55, 1.05 / Math.max(0.2, slim)); const z0 = 4;
      const g = groundY(0, z0);
      pos.set(tx * 0.12, g + 0.30 + d, z0 + ty * 0.12); look.set(0, g + 0.30, z0); c.up.set(0, 0, -1);
      this.pop *= Math.exp(-dt * 9);
      b.position.set(0, g + 0.26 + Math.sin(t * 1.7) * 0.012 + this.pop * 0.12, z0);
      b.quaternion.setFromAxisAngle(Z, -tx * 0.10).multiply(tQ.setFromAxisAngle(X, ty * 0.07));
      if (this.switched) b.quaternion.multiply(tQ.setFromAxisAngle(Y, Math.PI));
      if (this.show) {
        const s = this.show; s.t += dt; if (s.t > s.loop + s.rest) s.t = 0;
        const k = s.t / s.loop;
        if (k > 0 && k < 1) { b.quaternion.premultiply(sampleQ(s.path, inOutSine(k), tQ3)); b.position.y += 1.5 * k * (1 - k); }
      }
    } else if (this.shot === 'air') {
      this.#lens(c, 42);
      pos.set(0.1 + tx * 0.1, 2.7, 4.7); look.set(0, 2.62 + this.airY * 0.18, -4);
      b.position.set(0, 1.75 + this.airY, 0.6);
      b.quaternion.copy(this.airQ);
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
    this.ghosts.forEach((g, i) => { const gu = i / this.ghosts.length; if (u >= gu && !g.visible) { this.#pose(gu, g); g.visible = true; } });
    if (u >= 1 && !r.landed) {
      r.landed = true;
      if (!r.quiet) this.world.splash(this.board.position, r.bail ? 1.5 : 1);
      r.onLand?.();
    }
  }

  render() { this.renderer.render(this.scene, this.camera); }
}

const POSTER_FOV = 34;
const HOME_FOV = 24.5;
const HOME_Z = -1.2;
