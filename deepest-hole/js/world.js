/* The ground. Built from a seed, so a save only needs the differences. No page access here. */
(function (root) {
  'use strict';
  const DH = root.DH;
  const { W, H, CX, LAYER, C, BIOMES } = DH;

  /* ---------- Random numbers ---------- */
  DH.rng = function (a) {
    return function () {
      a |= 0; a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };
  const hash = (DH.hash = function (x, y, s) {
    let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(s | 0, 1442695041)) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    h = Math.imul(h ^ (h >>> 15), 1911520717);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  });
  const fade = (t) => t * t * (3 - 2 * t);
  const vnoise = function (x, y, s) {
    const x0 = Math.floor(x), y0 = Math.floor(y), fx = fade(x - x0), fy = fade(y - y0);
    const a = hash(x0, y0, s), b = hash(x0 + 1, y0, s), c = hash(x0, y0 + 1, s), d = hash(x0 + 1, y0 + 1, s);
    return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
  };
  DH.noise = (x, y, s) => vnoise(x, y, s) * 0.68 + vnoise(x * 2.1 + 9.7, y * 2.1 - 3.1, s + 17) * 0.32;

  DH.layerOf = (y) => (y < 0 ? 0 : y >= H ? 9 : (y / LAYER) | 0);
  DH.gravityAt = (y) => (y > 900 ? -1 : 1);

  class World {
    constructor(seed) {
      this.seed = seed | 0;
      this.cells = new Uint8Array(W * H);
      this.relicPos = [];   // [{id, x, y}]
      this.pagePos = [];    // [{id, x, y}]
      this.landmarks = [];  // [{layer, x0, y0, w, h}]
      this.spawns = [];     // [{kind, layer, x, y}]
      this.build();
      this.gen = this.cells.slice();
    }

    get(x, y) {
      if (x < 0 || x >= W) return C.BEDROCK;
      if (y < 0 || y >= H) return C.EMPTY;
      return this.cells[y * W + x];
    }
    set(x, y, t) { if (x >= 0 && x < W && y >= 0 && y < H) this.cells[y * W + x] = t; }

    /* Which layer a cell is painted as. Layers bleed into each other a little,
       and the Underside is patched together from memories of every other layer. */
    skin(x, y) {
      if (y >= 984) return 0;
      if (y > 906) {
        const m = DH.noise(x * 0.11 + 50, y * 0.11, this.seed + 900);
        if (m > 0.6) return Math.min(8, (hash((x / 9) | 0, (y / 9) | 0, this.seed + 901) * 9) | 0);
        return 9;
      }
      const L = DH.layerOf(y), into = y - L * LAYER;
      if (L > 0 && into > 0 && into < 5) {
        const edge = 1 + DH.noise(x * 0.3, L * 7, this.seed + 33) * 4;
        if (into < edge) return L - 1;
      }
      return L;
    }

    /* ---------- Building ---------- */
    build() {
      for (let L = 0; L < 10; L++) this.buildLayer(L);
      this.firstMetres();
      // the way out at the very bottom
      for (let x = 0; x < W; x++) { this.set(x, H - 1, C.LAST); this.set(x, H - 2, C.DIRT); this.set(x, H - 3, C.DIRT); }
    }

    buildLayer(L) {
      const b = BIOMES[L], y0 = L * LAYER, y1 = y0 + LAYER, S = this.seed + L * 1009;
      const r = DH.rng(S ^ 0x5bd1e995);
      const ri = (a, z) => a + Math.floor(r() * (z - a + 1));
      const cells = this.cells, at = (x, y) => this.get(x, y);
      const top = y0 + (L ? 1 : 0), bot = y1 - 1;

      // soil, tough rock, caves
      for (let y = y0; y < y1; y++) {
        for (let x = 0; x < W; x++) {
          let t = C.DIRT;
          const into = y - y0;
          if (DH.noise(x * 0.19, y * 0.19, S + 1) > b.hardT && !(L === 0 && y < 14)) t = C.HARD;
          const ease = L === 0 ? Math.min(1, Math.max(0, (y - 16) / 30)) : 1;
          const cv = DH.noise(x * 0.12, y * 0.16, S + 2);
          if (ease > 0 && cv > b.caveT + (1 - ease) * 0.12 && into > 3 && into < 93) t = C.EMPTY;
          cells[y * W + x] = t;
        }
      }
      if (L === 4) this.field(L, C.ICE, 0.15, 0.62, S + 3);        // brittle ice in big sheets
      if (L === 6) this.field(L, C.OBSIDIAN, 0.2, 0.74, S + 3);
      if (L === 9) this.field(L, C.ICE, 0.13, 0.78, S + 3);

      // ore veins; the rich ones sit lower and further from the shaft
      const vein = (ore, size, ya, yb, away) => {
        for (let tries = 0; tries < 30; tries++) {
          let x = ri(1, W - 2), y = ri(ya, yb);
          if (Math.abs(x - CX) < away) continue;
          const t = at(x, y);
          if (t !== C.DIRT && t !== C.HARD) continue;
          for (let k = 0, guard = 0; k < size && guard < size * 8; guard++) {
            const c = at(x, y);
            if ((c === C.DIRT || c === C.HARD) && x !== CX && y >= ya && y <= yb) { this.set(x, y, C.ORE + ore); k++; }
            const d = r();
            if (d < 0.3) x++; else if (d < 0.6) x--; else if (d < 0.85) y++; else y--;
            x = Math.max(0, Math.min(W - 1, x)); y = Math.max(ya, Math.min(yb, y));
          }
          return;
        }
      };
      const o = L * 3;
      for (let i = 0; i < 74; i++) vein(o, ri(3, 7), top, bot - 3, 1);
      for (let i = 0; i < 36; i++) vein(o + 1, ri(2, 5), top + (L ? 8 : 9) + (i % 3) * 14, bot - 3, 2);
      for (let i = 0; i < 17; i++) vein(o + 2, ri(1, 3), top + 28 + (i % 3) * 16, bot - 3, 6);
      if (L < 9) for (let i = 0; i < 7; i++) vein(o + 3, ri(2, 3), bot - 24, bot - 6, 3); // a taste of the next layer

      const scatter = (t, count, ok) => {
        let placed = 0;
        for (let tries = 0; tries < count * 40 && placed < count; tries++) {
          const x = ri(1, W - 2), y = ri(top + 4, bot - 6);
          if (Math.abs(x - CX) < 2 || !ok(x, y)) continue;
          this.set(x, y, t); placed++;
        }
      };
      const soil = (x, y) => at(x, y) === C.DIRT;
      const floor = (x, y) => at(x, y) === C.EMPTY && at(x, y + 1) !== C.EMPTY && at(x, y + 1) < C.ORE;

      // light, spread out evenly so a careful digger can always stretch a trip
      for (let row = 0; row < 9; row++) for (let k = 0; k < 3; k++) {
        for (let tries = 0; tries < 25; tries++) {
          const x = 1 + k * 20 + ri(0, 18), y = top + 5 + row * 10 + ri(0, 9);
          if (Math.abs(x - CX) < 2) continue;
          if (y < bot - 4 && at(x, y) === C.DIRT) { this.set(x, y, C.GLOW); break; }
        }
      }

      const boulders = [7, 44, 12, 12, 15, 9, 20, 12, 9, 38][L];
      scatter(C.BOULDER, boulders, (x, y) => soil(x, y) && y > y0 + (L ? 6 : 38) && at(x, y + 1) !== C.EMPTY && at(x, y - 1) !== C.EMPTY);
      if (L === 2) scatter(C.SPORE, 50, soil);
      if (L === 5) scatter(C.SPORE, 12, soil);
      if (L === 6) { scatter(C.FIREDAMP, 44, soil); this.lavaPools(L, r, ri, 22); }
      if (L === 9) scatter(C.FIREDAMP, 12, soil);
      if (L === 1) scatter(C.POT, 48, (x, y) => soil(x, y) || floor(x, y));
      if (L === 5) scatter(C.POT, 26, (x, y) => soil(x, y) || floor(x, y));
      if (L === 5) for (let i = 0; i < 13; i++) this.ruin(L, r, ri);
      if (L === 7) for (let i = 0; i < 17; i++) this.pressHall(L, r, ri);
      if (L === 3) for (let i = 0; i < 18; i++) this.ribHall(L, r, ri);
      for (let i = 0; i < (L === 5 ? 3 : 7); i++) this.cache(L, r, ri);
      if (L > 0 && L < 5) { // halfway to the next depot there is always something, right beside the straight way down
        const x = r() < 0.5 ? CX - 5 : CX + 3, y = y0 + 46 + ri(0, 5); for (let i = 0; i < 3; i++) { this.set(x + i, y, C.EMPTY); this.set(x + i, y + 1, C.EMPTY); if (at(x + i, y + 2) === C.EMPTY) this.set(x + i, y + 2, C.DIRT); }
        this.set(x + 1, y + 1, C.CHEST);
      }

      this.landmark(L, r, ri);
      this.hideRelics(L, r, ri);

      // the seam: a floor you cannot dig, with a hatch in the depot above it
      if (L > 0) {
        for (let x = 0; x < W; x++) this.set(x, y0, C.BEDROCK);
        this.set(CX, y0, C.HATCH);
      }
      if (L < 9) this.depotRoom(L + 1);
      // keep the shaft's column plain: no ore, no traps
      for (let y = y0; y < y1; y++) { const t = at(CX, y); if (t !== C.HATCH && t !== C.EMPTY && t !== C.DIRT && t !== C.HARD) this.set(CX, y, C.DIRT); }

      this.populate(L, r, ri);
    }

    field(L, t, scale, cut, s) {
      const y0 = L * LAYER;
      for (let y = y0 + 4; y < y0 + 94; y++) for (let x = 0; x < W; x++) {
        if (y < 980 && this.get(x, y) !== C.EMPTY && DH.noise(x * scale, y * scale, s) > cut) this.set(x, y, t);
      }
    }

    lavaPools(L, r, ri, count) {
      const y0 = L * LAYER;
      for (let i = 0; i < count; i++) {
        const cx = ri(3, W - 4), cy = y0 + 10 + Math.floor((i * 80) / count) + ri(0, 5), w = ri(1, 3), h = ri(1, 2);
        if (Math.abs(cx - CX) < w + 4) continue;
        for (let y = cy; y < cy + h; y++) for (let x = cx - w; x <= cx + w; x++) {
          if (Math.abs(x - cx) === w && y > cy) continue;
          this.set(x, y, C.LAVA);
        }
        // a crust all round, so a pool only pours when somebody lets it
        for (let y = cy - 1; y <= cy + h; y++) for (let x = cx - w - 1; x <= cx + w + 1; x++) {
          if (this.get(x, y) === C.EMPTY) this.set(x, y, C.OBSIDIAN);
        }
      }
    }

    clearOf(x0, y0, w, h) { // nothing special already here, and well away from the shaft
      if (x0 < 1 || x0 + w > W - 1 || (x0 <= CX + 3 && x0 + w >= CX - 3)) return false;
      for (const m of this.landmarks) if (x0 < m.x0 + m.w + 2 && x0 + w > m.x0 - 2 && y0 < m.y0 + m.h + 2 && y0 + h > m.y0 - 2) return false;
      for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) {
        const t = this.get(x, y);
        if (t === C.BRICK || t === C.LAVA || t === C.CRUSHER || t === C.RIB || t === C.CHEST) return false;
      }
      return true;
    }

    /* A walled room in the city: a chest at one end, a statue watching the floor from the other */
    ruin(L, r, ri) {
      const y0 = L * LAYER;
      for (let tries = 0; tries < 40; tries++) {
        const w = ri(7, 9), h = 5, x = ri(1, W - w - 2), y = y0 + ri(8, 84);
        if (!this.clearOf(x, y, w, h)) continue;
        const flip = r() < 0.5;
        for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.set(x + i, y + j, i === 0 || j === 0 || i === w - 1 || j === h - 1 ? C.BRICK : C.EMPTY);
        const fy = y + h - 2;
        this.set(flip ? x : x + w - 1, fy, flip ? C.STATUE_R : C.STATUE_L);
        this.set(flip ? x + w - 2 : x + 1, fy, C.CHEST);
        if (r() < 0.6) this.set(x + (w >> 1), fy, C.POT);
        return;
      }
    }

    /* A corridor of presses in the clockwork, with something worth having at the end */
    pressHall(L, r, ri) {
      const y0 = L * LAYER;
      for (let tries = 0; tries < 40; tries++) {
        const w = ri(7, 10), h = ri(2, 3), x = ri(1, W - w - 2), y = y0 + ri(6, 86);
        if (!this.clearOf(x - 1, y - 1, w + 2, h + 2)) continue;
        for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.set(x + i, y + j, C.EMPTY);
        for (let i = -1; i <= w; i++) { if (this.get(x + i, y + h) === C.EMPTY) this.set(x + i, y + h, C.HARD); if (this.get(x + i, y - 1) === C.EMPTY) this.set(x + i, y - 1, C.HARD); }
        for (let i = 2; i < w - 1; i += 3) this.set(x + i, y - 1, C.CRUSHER);
        const prize = r();
        this.set(r() < 0.5 ? x : x + w - 1, y + h - 1, prize < 0.45 ? C.CHEST : prize < 0.75 ? C.GLOW : C.ORE + L * 3 + 2);
        return;
      }
    }

    /* A rib cage in the boneyard: long, low, and hung with loose bones. The prize is under the last one */
    ribHall(L, r, ri) {
      const y0 = L * LAYER;
      for (let tries = 0; tries < 40; tries++) {
        const w = ri(7, 11), h = 4, x = ri(1, W - w - 2), y = y0 + ri(6, 86);
        if (!this.clearOf(x - 1, y - 1, w + 2, h + 2)) continue;
        for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.set(x + i, y + j, C.EMPTY);
        for (let i = -1; i <= w; i++) { this.set(x + i, y - 1, C.HARD); if (this.get(x + i, y + h) === C.EMPTY || this.get(x + i, y + h) === C.BOULDER) this.set(x + i, y + h, C.HARD); }
        const right = r() < 0.5; for (let i = 0; i < w; i++) if (i % 2 === (right ? (w - 1) % 2 : 0)) this.set(x + i, y, C.RIB);
        const prize = r(); this.set(right ? x + w - 1 : x, y + h - 1, prize < 0.4 ? C.CHEST : prize < 0.65 ? C.GLOW : C.ORE + L * 3 + 2);
        return;
      }
    }

    /* A small sealed pocket with a chest in it */
    cache(L, r, ri) {
      const y0 = L * LAYER;
      for (let tries = 0; tries < 40; tries++) {
        const x = ri(2, W - 6), y = y0 + ri(L ? 10 : 24, 88);
        if (!this.clearOf(x - 1, y - 1, 5, 4)) continue;
        for (let i = 0; i < 3; i++) { this.set(x + i, y, C.EMPTY); this.set(x + i, y + 1, C.EMPTY); if (this.get(x + i, y + 2) === C.EMPTY) this.set(x + i, y + 2, C.DIRT); }
        this.set(x + ri(0, 2), y + 1, C.CHEST);
        return;
      }
    }

    /* The one place on each layer worth telling people about. The page is here. */
    landmark(L, r, ri) {
      const w = 9, h = 5, y0 = L * LAYER + ri(44, 60);
      const x0 = r() < 0.5 ? ri(5, 12) : ri(W - 21, W - 14);
      for (let y = y0 - 1; y <= y0 + h; y++) for (let x = x0 - 1; x <= x0 + w; x++) {
        const edge = y === y0 - 1 || y === y0 + h || x === x0 - 1 || x === x0 + w;
        if (edge) { const t = this.get(x, y); if (t === C.EMPTY || t === C.LAVA || t === C.BOULDER || t === C.CRUSHER || t === C.RIB || t === C.SPORE || t === C.FIREDAMP) this.set(x, y, C.DIRT); }
        else this.set(x, y, C.EMPTY);
      }
      const page = { id: L, x: x0 + 4, y: L === 9 ? y0 : y0 + h - 1 };
      this.set(page.x, page.y, C.PAGE + L);
      this.pagePos[L] = page;
      this.landmarks[L] = { layer: L, x0, y0, w, h };
    }

    hideRelics(L, r, ri) {
      const bands = [[14, 36], [38, 66], [68, 92]];
      bands.forEach((band, k) => {
        for (let tries = 0; tries < 200; tries++) {
          const x = ri(1, W - 2), y = L * LAYER + ri(band[0], band[1]), t = this.get(x, y);
          if (Math.abs(x - CX) < 9 || (t !== C.DIRT && t !== C.HARD)) continue;
          const m = this.landmarks[L];
          if (x >= m.x0 - 1 && x <= m.x0 + m.w && y >= m.y0 - 1 && y <= m.y0 + m.h) continue;
          if (this.get(x - 1, y) === C.LAVA || this.get(x + 1, y) === C.LAVA || this.get(x, y - 1) === C.LAVA) continue;
          const id = L * 3 + k;
          this.set(x, y, C.RELIC + id);
          this.relicPos[id] = { id, x, y };
          return;
        }
      });
    }

    depotRoom(k) {
      const y = k * LAYER;
      for (let j = y - 4; j < y; j++) for (let x = CX - 3; x <= CX + 3; x++) this.set(x, j, C.EMPTY);
      for (let x = CX - 4; x <= CX + 4; x++) if (this.get(x, y - 5) === C.EMPTY || this.get(x, y - 5) === C.BOULDER) this.set(x, y - 5, C.DIRT);
      for (let j = y - 4; j < y; j++) for (const x of [CX - 4, CX + 4]) { const t = this.get(x, j); if (t === C.EMPTY || t === C.BOULDER || t === C.LAVA) this.set(x, j, C.DIRT); }
    }

    populate(L, r, ri) {
      const y0 = L * LAYER, g = L === 9 ? -1 : 1;
      const open = (x, y) => this.get(x, y) === C.EMPTY;
      const inRoom = (x, y) => (Math.abs(x - CX) <= 4 && (y % LAYER) >= LAYER - 6) || (() => { const m = this.landmarks[L]; return x >= m.x0 && x < m.x0 + m.w && y >= m.y0 && y < m.y0 + m.h; })();
      const want = [9, 13, 13, 15, 15, 15, 15, 13, 20, 16][L];
      for (let i = 0, tries = 0; i < want && tries < 900; tries++) {
        const x = ri(1, W - 2), y = y0 + ri(L ? 6 : 34, 92);
        if (!open(x, y) || inRoom(x, y)) continue;
        if (L === 8) { this.spawns.push({ kind: 'gloam', layer: L, x, y }); i++; continue; }
        if (open(x, y + g) || (!open(x - 1, y) && !open(x + 1, y))) continue;
        this.spawns.push({ kind: 'crawler', layer: L, x, y }); i++;
      }
      const moths = [4, 3, 11, 5, 7, 5, 5, 5, 10, 9][L];
      for (let i = 0, tries = 0; i < moths && tries < 500; tries++) {
        const x = ri(1, W - 2), y = y0 + ri(8, 92);
        if (!open(x, y) || inRoom(x, y)) continue;
        this.spawns.push({ kind: 'moth', layer: L, x, y }); i++;
      }
    }

    /* Hand-placed start, so the first minute always goes well */
    firstMetres() {
      const put = (o, list) => list.forEach(([x, y]) => this.set(CX + x, y, C.ORE + o));
      for (let y = 0; y < 13; y++) for (let x = CX - 6; x <= CX + 6; x++) this.set(x, y, C.DIRT);
      put(0, [[1, 3], [1, 4], [2, 4], [-1, 6], [-2, 6], [-2, 7], [1, 9], [2, 9], [2, 10], [3, 10], [-1, 11], [-2, 11]]);
      put(1, [[4, 7], [-4, 10]]);
      this.set(CX + 2, 7, C.GLOW); this.set(CX - 3, 12, C.GLOW);
      this.set(CX - 4, 5, C.HARD); this.set(CX - 5, 5, C.HARD); this.set(CX + 5, 9, C.HARD); this.set(CX + 5, 10, C.HARD);
    }

    /* New veins form in ground nobody has been near, so a layer never quite runs dry */
    regrow(L, rand, veins) {
      const y0 = L * LAYER + 6, near = (x, y) => { for (let j = -5; j <= 5; j++) for (let i = -5; i <= 5; i++) { const a = x + i, b = y + j; if (a < 0 || a >= W || b < 0 || b >= H) continue; const k = b * W + a; if (this.cells[k] === C.EMPTY && this.gen[k] !== C.EMPTY) return true; } return false; };
      let made = 0;
      for (let tries = 0; tries < veins * 12 && made < veins; tries++) {
        let x = 1 + ((rand() * (W - 2)) | 0), y = y0 + ((rand() * (LAYER - 14)) | 0);
        if (Math.abs(x - CX) < 3 || this.get(x, y) !== C.DIRT || near(x, y)) continue;
        const into = y - y0, q = rand(), tier = q < 0.68 || into < 15 ? 0 : q < 0.94 || into < 35 ? 1 : 2;
        const size = tier === 0 ? 3 + ((rand() * 4) | 0) : tier === 1 ? 2 + ((rand() * 3) | 0) : 1 + ((rand() * 2) | 0);
        for (let k = 0, g = 0; k < size && g < 30; g++) {
          if (this.get(x, y) === C.DIRT && x !== CX) { this.set(x, y, C.ORE + L * 3 + tier); k++; }
          const d = rand(); if (d < 0.3) x++; else if (d < 0.6) x--; else if (d < 0.85) y++; else y--;
          x = Math.max(0, Math.min(W - 1, x)); y = Math.max(y0, Math.min(y0 + LAYER - 12, y));
        }
        made++;
      }
      return made;
    }

    /* ---------- Saving: one bit per dug cell, plus a list of anything that moved ---------- */
    diff() {
      const n = W * H, bits = new Uint8Array(Math.ceil(n / 8)), moved = [];
      for (let i = 0; i < n; i++) {
        if (this.cells[i] === this.gen[i]) continue;
        if (this.cells[i] === C.EMPTY) bits[i >> 3] |= 1 << (i & 7);
        else moved.push(i, this.cells[i]);
      }
      return { dug: DH.pack(bits), moved };
    }
    patch(d) {
      const n = W * H;
      if (d && d.dug) {
        const bits = DH.unpack(d.dug, Math.ceil(n / 8));
        for (let i = 0; i < n; i++) if (bits[i >> 3] & (1 << (i & 7))) this.cells[i] = C.EMPTY;
      }
      const m = (d && d.moved) || [];
      for (let i = 0; i + 1 < m.length; i += 2) if (m[i] >= 0 && m[i] < n && Number.isInteger(m[i])) this.cells[m[i]] = m[i + 1];
    }
  }

  /* Runs of zero bytes are squeezed, then base64. A deep save is a few KB. */
  DH.pack = function (bytes) {
    const out = [];
    for (let i = 0; i < bytes.length; i++) {
      if (bytes[i]) { out.push(bytes[i]); continue; }
      let run = 1;
      while (run < 255 && i + run < bytes.length && !bytes[i + run]) run++;
      out.push(0, run); i += run - 1;
    }
    let s = '';
    for (let i = 0; i < out.length; i += 4096) s += String.fromCharCode.apply(null, out.slice(i, i + 4096));
    return btoa(s);
  };
  DH.unpack = function (str, size) {
    const s = atob(str), bytes = new Uint8Array(size);
    let o = 0;
    for (let i = 0; i < s.length && o < size; i++) {
      const v = s.charCodeAt(i);
      if (v) bytes[o++] = v; else o += s.charCodeAt(++i) || 0;
    }
    return bytes;
  };

  DH.World = World;
})(typeof globalThis !== 'undefined' ? globalThis : this);
