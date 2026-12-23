/* A bot that plays by sight: it only knows about cells inside the lamp's radius (plus the nose and the compass).
   Used to balance the game and to soak-test the rules. */
require('../js/data.js'); require('../js/world.js'); require('../js/game.js');
const DH = globalThis.DH, { W, H, CX, LAYER, C } = DH, DX = DH.DX, DY = DH.DY;

class Bot {
  constructor(seed = 1, o = {}) {
    this.r = DH.rng(seed * 77 + 5);
    this.clock = 1.7e12;
    this.g = new DH.Game({ seed, rand: DH.rng(seed + 100), now: () => this.clock });
    this.o = Object.assign({ shop: 16, slack: 1.2, log: false, dt: 1 / 20 }, o);
    this.time = 0; this.marks = []; this.counts = {}; this.tripLog = [];
    this.dist = new Float64Array(W * H); this.from = new Int32Array(W * H); this.mark = new Uint32Array(W * H); this.done = new Uint32Array(W * H); this.heapK = new Float64Array(W * H); this.heapV = new Int32Array(W * H); this.stamp = 0;
    this.side = 1;
  }
  mk(s) { const m = { s, t: this.time, trips: this.g.stats.trips }; this.marks.push(m); if (this.o.log) console.log(fmt(this.time), s, 'trip', m.trips, 'coins', DH.short(this.g.coins), JSON.stringify(this.g.up)); }

  /* where the money comes from */
  tally() { const g = this.g, b = this; this.src = {}; const earn = g.earn.bind(g); g.earn = (v) => { const at = (new Error().stack.split('\n')[2].match(/Game\.(\w+)/) || [0, '?'])[1]; b.src[at] = (b.src[at] || 0) + v / DH.VALUE[g.bestLayer()]; earn(v); }; return this; }
  drain() { for (const e of this.g.events) { this.counts[e.type] = (this.counts[e.type] || 0) + 1; if (e.type === 'depot') this.mk('depot ' + e.k); if (e.type === 'page') this.mk('page ' + (e.id + 1)); if (e.type === 'bottom') this.mk('BOTTOM'); if (e.type === 'hurt') { const k = 'hurt:' + e.why; this.counts[k] = (this.counts[k] || 0) + 1; } } this.g.events.length = 0; }

  /* Cheapest way (in seconds) to every cell in a box around Pip */
  search(box = 9) {
    const g = this.g, w = g.world, st = ++this.stamp, dist = this.dist, from = this.from, mark = this.mark, done = this.done, H1 = this.heapK, H2 = this.heapV;
    const s = this.at.y * W + this.at.x, step = 1 / g.val('claws'), x0 = Math.max(0, this.at.x - box), x1 = Math.min(W - 1, this.at.x + box), y0 = Math.max(0, this.at.y - box), y1 = Math.min(H - 1, this.at.y + box);
    let n = 0;
    const push = (k, v) => { let i = n++; while (i) { const p = (i - 1) >> 1; if (H1[p] <= k) break; H1[i] = H1[p]; H2[i] = H2[p]; i = p; } H1[i] = k; H2[i] = v; };
    const pop = () => { const v = H2[0], k = H1[--n], e = H2[n]; let i = 0; for (;;) { let l = 2 * i + 1; if (l >= n) break; if (l + 1 < n && H1[l + 1] < H1[l]) l++; if (H1[l] >= k) break; H1[i] = H1[l]; H2[i] = H2[l]; i = l; } H1[i] = k; H2[i] = e; return v; };
    dist[s] = 0; mark[s] = st; from[s] = -1; push(0, s);
    const out = [];
    while (n) {
      const i = pop();
      if (done[i] === st) continue;
      done[i] = st; out.push(i);
      const x = i % W, y = (i / W) | 0, d = dist[i], upK = DH.gravityAt(y) > 0 ? 1 : 3;
      const air = w.cells[i] === C.EMPTY && !g.held(x, y); // in open air the only way is down
      for (let k = 1; k < 5; k++) {
        if (air && k !== 4 - upK) continue;
        const nx = x + DX[k], ny = y + DY[k];
        if (nx < x0 || nx > x1 || ny < y0 || ny > y1) continue;
        const j = ny * W + nx, t = w.cells[j];
        if (done[j] === st) continue;
        let c = step;
        if (t !== C.EMPTY) {
          if (t === C.LAVA || t === C.BEDROCK || t === C.LAST || (t === C.HATCH && !g.pages.has(ny / LAYER - 1))) continue;
          if (t !== C.HATCH) c += g.digTime(nx, ny);
          if (t === C.BOULDER || t === C.STATUE_L || t === C.STATUE_R || t === C.CRUSHER) c += 1.5;
          if (t === C.SPORE || t === C.FIREDAMP) c += 1.2;
        } else if (k === upK && !g.held(nx, ny)) continue;
        if (ny > 0 && ny <= 900 && w.cells[j - W] === C.BOULDER) c += 0.8;
        const nd = d + c;
        if (mark[j] !== st || nd < dist[j]) { mark[j] = st; dist[j] = nd; from[j] = i; push(nd, j); }
      }
    }
    return out;
  }
  dirTo(j) { const s = this.at.y * W + this.at.x; if (j === s) return 0; let i = j; while (this.from[i] !== s) { i = this.from[i]; if (i < 0) return 0; } const dx = (i % W) - (s % W), dy = ((i / W) | 0) - ((s / W) | 0); return dx > 0 ? 2 : dx < 0 ? 4 : dy > 0 ? 3 : 1; }

  choose() {
    const g = this.g, p = this.at, w = g.world, R = g.radius(), nose = g.val('nose');
    const cells = this.search(Math.ceil(Math.max(R, nose)) + 2);
    const L = DH.layerOf(p.y), goal = g.goal(), rel = g.relicNear();
    let best = null, bs = 0;
    // commit to a target until it is reached, gone or stale, as a person would
    const c = this.commit;
    if (c && --c.life > 0 && c.i !== p.y * W + p.x && w.cells[c.i] === c.t && cells.includes(c.i)) return this.dirTo(c.i);
    this.commit = null;
    const aim = (i) => { this.commit = { i, t: w.cells[i], life: 14 }; return this.dirTo(i); };
    if (goal.kind === 'last' && p.y === H - 2) return 3;
    const lowLight = g.light / g.maxLight();
    const full = g.bagN >= g.cap();
    for (const i of cells) {
      const x = i % W, y = (i / W) | 0, t = w.cells[i], d = this.dist[i];
      if (t === C.EMPTY || !d) continue;
      const far = Math.hypot(x - p.x, y - p.y);
      if (far > R && !(far <= nose && (DH.isOre(t) || DH.isRelic(t)))) continue;
      let v = 0;
      if (DH.isOre(t)) { const val = g.oreValue(t - C.ORE) / DH.VALUE[L]; v = full ? val * 0.25 : val; }
      else if (DH.isRelic(t)) v = 12; else if (DH.isPage(t)) v = 40; else if (t === C.CHEST) v = 14; else if (t === C.POT) v = 1.4;
      else if (t === C.GLOW) v = lowLight < 0.8 ? 5 : 0.8;
      if (!v) continue;
      const s = v / (d + 0.35);
      if (s > bs) { bs = s; best = i; }
    }
    // pull towards the page, the hatch and relics once the compass gives them away
    const pull = (x, y, k) => { const near = cells.reduce((a, i) => { const q = Math.hypot((i % W) - x, ((i / W) | 0) - y); return q < a[0] ? [q, i] : a; }, [1e9, -1]); if (near[1] >= 0 && near[1] !== p.y * W + p.x) { if (k > bs) { bs = k; best = near[1]; } } };
    if (rel) pull(rel.x, rel.y, 0.9);
    if (goal.near && goal.kind === 'page') pull(goal.x, goal.y, 0.8);
    if (goal.kind === 'depot' && (this.g.p.y % LAYER) > 72) pull(goal.x, goal.y, 1.2);
    if (goal.kind === 'hatch') pull(CX, goal.y + 1, 0.35);
    if (goal.kind === 'last') pull(p.x, H - 1, 0.35);
    if (best !== null && bs > 0.3) return aim(best);
    // nothing in sight: head for the nearest part of this layer nobody has lit up yet
    const Q = 6, seen = this.seenMap || (this.seenMap = new Uint8Array(Math.ceil(W / Q) * Math.ceil(H / Q))), cw = Math.ceil(W / Q);
    if (!this.way || seen[this.way.i] || this.way.L !== L || --this.way.life < 0) {
      let bd = 1e9; this.way = null;
      for (let cy = Math.floor((L * LAYER + 3) / Q); cy <= Math.floor((L * LAYER + 95) / Q); cy++) for (let cx = 0; cx < cw; cx++) {
        const i = cy * cw + cx; if (seen[i]) continue;
        const x = Math.min(W - 2, cx * Q + 3), y = cy * Q + 3, d = Math.abs(x - p.x) + Math.abs(y - p.y) * (y > p.y ? 0.8 : 1.3) + this.r() * 8;
        if (d < bd) { bd = d; this.way = { i, x, y, L, life: 90 }; }
      }
      if (!this.way) { seen.fill(0); this.way = { i: 0, x: (this.r() * W) | 0, y: L * LAYER + 50, L, life: 60 }; }
    }
    bs = 0; pull(this.way.x, this.way.y, 0.1);
    const d = best !== null ? aim(best) : 0;
    if (!d) { seen[this.way.i] = 1; return [2, 4, 3][(this.r() * 3) | 0]; }
    return d;
  }
  see() { const Q = 6, cw = Math.ceil(W / Q), m = this.seenMap; if (!m) return; const { x, y } = this.at; for (const [a, b] of [[0, 0], [2, 0], [-2, 0], [0, 2], [0, -2]]) { const cx = Math.floor((x + a) / Q), cy = Math.floor((y + b) / Q); if (cx >= 0 && cx < cw && cy >= 0) m[cy * cw + cx] = 1; } }

  trip() {
    const g = this.g;
    // deepest place where plain soil still digs at a sensible pace
    let k = g.depots;
    while (k > 0 && DH.hardness(k * LAYER + 20) / (g.val('drill') * (1 + g.has('pow'))) > 0.75) k--;
    // go back up for a page that was missed
    g.dive(k);
    const start = this.time, c0 = g.stats.earned;
    let t = 0, dir = 0, think = 0, stuck = 0, last = '', out = false;
    while (g.mode !== 'home' && g.mode !== 'ending') {
      const inp = { dir };
      if (g.mode === 'dive') {
        // plan from the cell Pip is heading into, because moves chain together
        this.at = g.p.moving ? { x: g.p.tx, y: Math.max(0, g.p.ty) } : { x: g.p.x, y: Math.max(0, g.p.y) };
        const pos = this.at.x + ',' + this.at.y;
        think -= this.o.dt;
        if (pos !== last || think <= 0) { this.see(); dir = this.choose(); think = 0.5; }
        if (pos === last) stuck += this.o.dt; else stuck = 0;
        last = pos;
        if (stuck > 9) { dir = 1 + ((this.r() * 4) | 0); stuck = 5; this.planT = 0; }
        inp.dir = dir;
        if (g.rush >= 1 && g.bagN < g.cap()) inp.rush = true;
        if (g.jars && g.light < g.maxLight() * 0.3) inp.jar = true;
        if (g.bombs > 1 && this.r() < 0.002) inp.bomb = true;
        const cost = g.homeCost();
        if (g.bagN >= g.cap() && g.goal().kind !== 'depot' && !(g.goal().kind === 'page' && g.goal().near) || g.light < cost + 3) inp.home = true;
        if (g.p.y < 0 && !g.trip.under) inp.dir = 3;
      }
      g.step(this.o.dt, inp);
      t += this.o.dt;
      this.drain();
      if (t > 1200) { this.counts.timeout = (this.counts.timeout || 0) + 1; g.goHome(); if (t > 1300) throw new Error('trip never ended, mode ' + g.mode + ' at ' + g.p.x + ',' + g.p.y); }
    }
    const spent = t * this.o.slack + this.o.shop;
    this.time += spent; this.clock += spent * 1000;
    this.tripLog.push({ n: g.stats.trips, k, t, earned: g.stats.earned - c0, top: g.trip.top });
    this.drain();
  }
  shop() {
    const g = this.g, wt = { drill: 1.5, lantern: 1.15, bag: 1.25, claws: 0.8, nose: 0.75, hat: 0.55, rush: 0.7, charm: 0.75, belt: 0.45, tube: 1 };
    for (let guard = 0; guard < 80; guard++) {
      let best = null, bs = 0;
      for (const u of DH.UPGRADES) { if (!g.shown(u) || g.maxed(u.id)) continue; const slow = u.id === 'drill' ? Math.min(6, Math.max(1, DH.hardness(Math.min(H - 5, g.best + 10)) / g.power() / 0.6)) : 1, s = (wt[u.id] * slow) / g.cost(u.id); if (s > bs) { bs = s; best = u.id; } }
      if (!best || g.cost(best) > g.coins) break;
      g.buy(best);
    }
    for (let k = 1; k <= g.depots; k++) { const l = g.crew[k] || 0; if (l < DH.CREW_MAX && DH.crewCost(k, l) < g.coins * 0.25) g.buyCrew(k); }
    this.drain();
  }
  run(maxHours = 40, wall = 50) {
    const t0 = Date.now();
    while (this.g.mode !== 'ending' && this.time < maxHours * 3600 && Date.now() - t0 < wall * 1000) { this.trip(); if (this.g.mode === 'home') this.shop(); }
    return this;
  }
}
const fmt = (s) => { const h = (s / 3600) | 0, m = ((s % 3600) / 60) | 0; return h + 'h' + String(m).padStart(2, '0'); };
module.exports = { Bot, fmt, DH };

if (require.main === module) {
  const seeds = (process.argv[2] || '1,2,3').split(',').map(Number), log = process.argv.includes('-v');
  for (const s of seeds) {
    const t0 = Date.now(), b = new Bot(s, { log }).tally().run(+(process.env.HOURS || 30), +(process.env.WALL || 50)), g = b.g;
    console.log('seed', s, 'real', ((Date.now() - t0) / 1000).toFixed(1) + 's', 'game time', fmt(b.time), 'trips', g.stats.trips, 'mode', g.mode, 'best', g.best);
    const per = b.marks.filter((m) => /depot|BOTTOM/.test(m.s)), by = per.map((m, i) => { const a = i ? per[i - 1] : { t: 0, trips: 0 }; return Math.round((m.t - a.t) / 60) + 'min/' + (m.trips - a.trips) + 'tr'; });
    console.log('  per layer', by.join('  '), ' levels bought per trip', (Object.values(g.up).reduce((a, c) => a + c, 0) / g.stats.trips).toFixed(2), 'min per trip', (b.time / 60 / g.stats.trips).toFixed(1));
    console.log('  depots', b.marks.filter((m) => /depot|BOTTOM/.test(m.s)).map((m) => m.s.replace('depot ', '') + '@' + fmt(m.t) + '/' + m.trips).join('  '));
    console.log('  pages ', b.marks.filter((m) => /page/.test(m.s)).map((m) => m.s.replace('page ', '') + '@' + fmt(m.t)).join('  '));
    console.log('  up', JSON.stringify(g.up), 'relics', g.relics.size, 'coins', DH.short(g.coins), 'earned', DH.short(g.stats.earned), 'orders', g.stats.orders, 'blackouts', g.stats.blackouts);
    console.log('  income (in common-ore units)', JSON.stringify(Object.fromEntries(Object.entries(b.src).map(([k, v]) => [k, Math.round(v)]))), 'ores', g.stats.ores, 'timeouts', b.counts.timeout || 0);
    if (process.argv.includes('-e')) console.log('  events', JSON.stringify(b.counts));
  }
}
