/* The rules. Runs without a page: the renderer, sound and panels listen to game.events. */
(function (root) {
  'use strict';
  const DH = root.DH;
  const { W, H, CX, LAYER, C, BIOMES } = DH;
  const DX = [0, 0, 1, 0, -1], DY = [0, -1, 0, 1, 0]; // 1 up, 2 right, 3 down, 4 left
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  DH.DX = DX; DH.DY = DY; DH.clamp = clamp;

  const STATS = { blocks: 0, ores: 0, earned: 0, time: 0, trips: 0, blackouts: 0, relics: 0, bestStreak: 0, bestRush: 0, bestShatter: 0,
    bonks: 0, pots: 0, bombs: 0, critters: 0, sacks: 0, closeCalls: 0, orders: 0, rushes: 0, chests: 0 };

  class Game {
    constructor(o = {}) {
      this.rand = o.rand || Math.random;
      this.now = o.now || Date.now;
      this.events = [];
      this.fresh(o.seed);
    }

    /* ---------- New game, new loop ---------- */
    fresh(seed) {
      Object.assign(this, {
        id: Array.from({ length: 3 }, () => ((this.rand() * 1679616) | 0).toString(36)).join(''), // tells one playthrough from another
        loop: 0, relics: new Set(), badges: new Set(), endings: new Set(), tips: new Set(), stats: { ...STATS }, scarf: 'coral', oreLog: new Array(30).fill(0),
      });
      this.newHole(seed);
    }
    newHole(seed) {
      this.seed = Number.isFinite(seed) ? seed | 0 : (this.rand() * 2147483647) | 0;
      this.world = new DH.World(this.seed);
      Object.assign(this, {
        twist: 'plain', coins: 0, best: 0, paidDepth: 0, up: {}, pages: new Set(), depots: 0, bombs: 0, jars: 0,
        orders: [], swaps: 0, crew: {}, crewAt: this.now(), sack: null, known: new Set(), pageText: {}, holeTrips: 0, last: null, lastOut: null, rescued: null,
      });
      DH.UPGRADES.forEach((u) => { this.up[u.id] = 0; });
      // relics already in the museum are not buried twice
      this.world.relicPos.forEach((p) => { if (p && this.relics.has(p.id) && this.world.get(p.x, p.y) === C.RELIC + p.id) this.world.set(p.x, p.y, C.CHEST); });
      this.resetTrip();
      this.p = this.newPlayer(CX - 2, -1);
      this.mode = 'home';
      this.t = 0;
    }
    newLoop(seed, twist) { this.loop++; this.newHole(seed); this.twist = DH.TWISTS.some((t) => t.id === twist) ? twist : 'plain'; this.light = this.maxLight(); }
    newPlayer(x, y) { return { x, y, px: x, py: y, tx: x, ty: y, t: 0, moving: false, falling: false, dir: 3, face: 1, run: 0, dig: null, hit: null }; }

    resetTrip() {
      Object.assign(this, {
        bag: {}, bagN: 0, light: this.maxLight(), rushT: 0, rushN: 0, streak: 0, streakT: 0, iT: 0, dust: 0,
        trip: { refills: new Set(), top: 0, under: false, coins0: this.coins, ores: 0, layer: 0 },
        critters: [], clouds: [], fuses: [], live: [], chain: [], fallers: [], wobble: new Map(), darts: [], statues: new Map(), dmg: new Map(),
        scanT: 0, lavaT: 0, pathT: 0, homeDist: 0, bumpT: 0, badgeT: 0, warnT: 0, knocks: 0, travel: null, outT: 0, hatchT: 0, inDepot: 0,
      });
      if (this.rush === undefined) this.rush = 0;
      this.world.spawns.forEach((s, i) => {
        const k = DH.CRITTERS[s.layer];
        this.critters.push({ i, kind: s.kind, layer: s.layer, x: s.x, y: s.y, ox: s.x, oy: s.y, dir: i & 1 ? 1 : -1, hp: DH.hardness(s.y) * 0.8, full: DH.hardness(s.y) * 0.8, spd: k.spd * (this.twist === 'wild' ? 2 : 1), dmg: k.dmg, t: i * 0.7, dead: false });
      });
    }
    emit(type, d) { this.events.push(Object.assign({ type }, d)); }

    /* ---------- Derived numbers ---------- */
    val(id) { return DH.UP[id].val(this.up[id]); }
    has(set) { let a = 0; DH.SETS.forEach((s, L) => { if (s.id === set && this.setDone(L)) a += s.amt; }); return a; }
    setDone(L) { return this.relics.has(L * 3) && this.relics.has(L * 3 + 1) && this.relics.has(L * 3 + 2); }
    maxLight() { return Math.round(this.val('lantern') * (1 + this.has('light'))); }
    cap() { return this.twist === 'small' ? Math.ceil(this.val('bag') / 2) : this.val('bag'); }
    extra() { return DH.TWISTS.find((t) => t.id === this.twist).ore || 1; }
    power() { return this.val('drill') * (1 + this.has('pow')) * (1 + 0.2 * this.loop) * (this.rushT > 0 ? 4 : 1); }
    oreValue(i) { return Math.round(DH.oreValue(i) * (1 + this.has('val')) * (1 + 0.5 * this.loop) * this.extra()); }
    orderPay(o) { return Math.round(o.pay * (1 + this.has('orders')) * (1 + 0.5 * this.loop) * this.extra()); }
    bagValue() { let v = 0; for (const i in this.bag) v += this.bag[i] * this.oreValue(+i); return v; }
    radius() { const k = clamp(this.light / this.maxLight(), 0, 1); return DH.lightRadius(this.up.lantern) * (0.62 + 0.38 * Math.sqrt(k)); }
    bombCap() { return 3 + this.up.belt; }
    jarCap() { return 2 + (this.up.belt >> 1); }
    bestLayer() { return DH.layerOf(Math.max(0, this.best - 1)); }
    price(kind) { return (kind === 'bomb' ? 4 : 6) * DH.VALUE[this.bestLayer()]; }
    oreKinds() { return this.oreLog.filter((n) => n > 0).length; }
    depth() { return Math.max(0, this.p.y + 1); }
    rushNeed() { return (55 * (1 - 0.05 * this.up.rush)) / (1 + this.has('rush')); }
    rushOpen() { return this.stats.trips >= 2; }
    /* Hazards keep their bite as lanterns get bigger */
    sting(sec) { return sec * Math.pow(this.maxLight() / 60, 0.6); }

    /* ---------- The ground ---------- */
    isShaft(x, y) { return x === CX && y >= 0 && y <= this.depots * LAYER && this.world.get(x, y) === C.EMPTY; }
    depotAt(x, y) {
      if (y < 0 || Math.abs(x - CX) > 3) return 0;
      const k = Math.floor(y / LAYER) + 1;
      return k <= 9 && y >= k * LAYER - 4 && y < k * LAYER ? k : 0;
    }
    solid(x, y) { return this.world.get(x, y) !== C.EMPTY; }
    open(x, y) { return x >= 0 && x < W && y >= -1 && y < H && this.world.get(x, y) === C.EMPTY; }
    held(x, y) { // something to stand on or cling to
      if (this.isShaft(x, y)) return true;
      const g = DH.gravityAt(y), s = (a, b) => (b < 0 ? false : this.solid(a, b));
      return s(x, y + g) || s(x - 1, y) || s(x + 1, y) || s(x - 1, y + g) || s(x + 1, y + g);
    }
    digTime(x, y) {
      const t = this.world.get(x, y);
      let k = DH.TOUGH[t];
      if (DH.isOre(t)) k = 1.4; else if (DH.isRelic(t) || DH.isPage(t)) k = 0.6;
      if (!k) return Infinity;
      return Math.max(0.045, (DH.hardness(y) * k) / this.power());
    }

    /* ---------- Trips ---------- */
    dive(depot = 0) {
      if (this.mode !== 'home') return false;
      depot = clamp(depot | 0, 0, this.depots);
      this.resetTrip(); this.lastOut = null;
      this.stats.trips++; this.holeTrips++;
      if (depot > 0) {
        this.p = this.newPlayer(CX, -1);
        this.mode = 'travel';
        const y = depot * LAYER - 1;
        this.travel = { kind: 'lift', t: 0, dur: clamp(0.7 + y / 330, 0.9, 2.6), y0: -1, y1: y, depot };
        this.emit('lift', { depot });
      } else {
        this.p = this.newPlayer(CX, -1);
        this.mode = 'dive';
        this.emit('dive');
      }
      return true;
    }
    homeCost() { return clamp(1 + this.homeDist * 0.05, 1, 10); }
    goHome() {
      if (this.mode !== 'dive') return false;
      if (this.p.y < 0) { this.trip.under = true; this.arriveHome(); return true; }
      const safe = this.depotAt(this.p.x, this.p.y);
      if (!safe) {
        this.homeDist = this.pathHome();
        const left = this.light - this.homeCost();
        if (left <= 0) { this.emit('tooFar'); return false; }
        if (left < 2 && this.trip.top > 20) this.stats.closeCalls++;
        this.light = left;
      }
      this.reel();
      return true;
    }
    reel() {
      this.settle();
      this.mode = 'travel';
      this.travel = { kind: 'winch', t: 0, dur: clamp(0.8 + this.p.y / 300, 1, 2.8), y0: this.p.py, y1: -1 };
      this.emit('winch');
    }
    blackout() {
      this.settle();
      this.mode = 'out'; this.outT = 1.9; this.stats.blackouts++;
      this.rushT = 0;
      let lost = 0, count = 0;
      for (const i in this.bag) {
        const n = Math.round(this.bag[i] * 0.4);
        this.bag[i] -= n; this.bagN -= n; count += n; lost += n * this.oreValue(+i);
      }
      if (lost > 0) this.sack = { x: this.p.x, y: this.p.y, v: lost + (this.sack ? Math.round(this.sack.v * 0.5) : 0) };
      this.lastOut = { y: this.p.y, lost, count };
      this.emit('blackout', this.lastOut);
    }
    arriveHome() {
      this.settle();
      const trip = this.trip, sum = this.sell(true);
      sum.depth = trip.top; sum.streaks = 0; sum.record = 0; sum.metres = 0;
      if (trip.top > this.paidDepth) {
        for (let y = this.paidDepth; y < trip.top; y++) sum.record += DH.VALUE[DH.layerOf(y)] * 0.25;
        sum.record = Math.round(sum.record); sum.metres = trip.top - this.paidDepth; this.paidDepth = trip.top;
        this.earn(sum.record);
      }
      sum.crew = this.collectCrew();
      this.swaps = 1;
      this.fillOrders();
      this.p = this.newPlayer(CX - 2, -1);
      this.mode = 'home'; this.light = this.maxLight(); this.rushT = 0; this.travel = null;
      this.critters = []; this.clouds = []; this.darts = [];
      if (trip.ores > 0) this.world.regrow(trip.layer, this.rand, Math.min(9, 1 + Math.round(trip.ores / 7)));
      this.checkBadges();
      this.last = sum;
      this.emit('home', { sum });
    }
    /* Orders are filled out of the bag first, then the rest is sold */
    sell(home) {
      const sum = { items: [], total: 0, orders: [], given: [] };
      Object.keys(this.bag).map(Number).sort((a, b) => a - b).forEach((i) => {
        let n = this.bag[i];
        if (!n) return;
        this.orders.forEach((o) => {
          if (o.ore !== i || o.got >= o.need || !n) return;
          const g = Math.min(n, o.need - o.got);
          o.got += g; n -= g;
          sum.given.push({ ore: i, n: g, who: o.who });
        });
        if (n) { const v = n * this.oreValue(i); sum.items.push({ ore: i, n, v }); sum.total += v; }
      });
      this.bag = {}; this.bagN = 0;
      if (this.dust) { sum.dust = Math.round(this.dust); sum.total += sum.dust; this.dust = 0; }
      this.earn(sum.total);
      this.orders.forEach((o) => {
        if (o.got < o.need || o.done) return;
        o.done = true;
        const pay = this.orderPay(o);
        this.earn(pay); this.stats.orders++;
        if (o.gift === 'bomb') this.bombs = Math.min(this.bombCap(), this.bombs + 1);
        if (o.gift === 'jar') this.jars = Math.min(this.jarCap(), this.jars + 1);
        sum.orders.push({ who: o.who, pay, gift: o.gift });
        this.emit('order', { who: o.who, pay, gift: o.gift });
      });
      if (!home && (sum.total || sum.given.length)) this.emit('sold', { sum });
      return sum;
    }
    earn(v) { v = Math.round(v); this.coins += v; this.stats.earned += v; }

    /* ---------- Shop ---------- */
    shown(u) { return this.best >= u.at || this.up[u.id] > 0; }
    cost(id) { return DH.upCost(id, this.up[id]); }
    maxed(id) { return this.up[id] >= DH.UP[id].max; }
    buy(id) {
      const u = DH.UP[id];
      if (!u || this.maxed(id) || !this.shown(u)) return false;
      const c = this.cost(id);
      if (this.coins < c) return false;
      this.coins -= c; this.up[id]++;
      if (this.mode === 'home') this.light = this.maxLight();
      this.emit('buy', { id, level: this.up[id] });
      this.checkBadges();
      return true;
    }
    buySupply(kind) {
      const full = kind === 'bomb' ? this.bombs >= this.bombCap() : this.jars >= this.jarCap(), c = this.price(kind);
      if (full || this.coins < c) return false;
      this.coins -= c;
      if (kind === 'bomb') this.bombs++; else this.jars++;
      this.emit('buy', { id: kind });
      return true;
    }
    buyCrew(k) {
      const l = this.crew[k] || 0;
      if (k < 1 || k > this.depots || l >= DH.CREW_MAX) return false;
      const c = DH.crewCost(k, l);
      if (this.coins < c) return false;
      const waiting = this.crewPending();
      this.coins -= c;
      if (waiting > 0) { this.earn(waiting); }
      this.crewAt = this.now();
      this.crew[k] = l + 1;
      this.emit('buy', { id: 'crew', k });
      return true;
    }
    crewPerMin() { let r = 0; for (const k in this.crew) r += DH.crewRate(+k, this.crew[k]); return r * (1 + this.has('val')) * (1 + 0.5 * this.loop); }
    crewPending() { return Math.floor(this.crewPerMin() * (clamp(this.now() - this.crewAt, 0, DH.CREW_HOURS * 3600e3) / 60000)); }
    collectCrew() { const v = this.crewPending(); if (v > 0) { this.earn(v); this.crewAt = this.now(); } else if (!this.crewPerMin()) this.crewAt = this.now(); return v; }

    /* ---------- Orders ---------- */
    fillOrders() {
      if (this.stats.trips < 2 && !this.loop) return;
      const top = this.bestLayer(); // a deeper layer clears out stale requests nobody has started on
      this.orders = this.orders.filter((o) => !o.done && (o.got > 0 || !(o.top < top)));
      while (this.orders.length < 3) this.orders.push(this.newOrder());
    }
    newOrder() {
      const busy = new Set(this.orders.map((o) => o.who)), free = DH.FOLK.filter((f) => !busy.has(f.id));
      // the lines that matter to the story are each shown once, as soon as their depth is reached
      let tale = null; for (const q of free) for (const l of q.late) if (!tale && this.best >= l[0] && !this.tips.has('late-' + q.id + l[0])) tale = { f: q, l };
      const f = tale ? tale.f : free[(this.rand() * free.length) | 0], top = this.bestLayer(), r = this.rand();
      const L = top === 0 ? 0 : r < 0.6 ? top : r < 0.92 ? top - 1 : Math.max(0, top - 2);
      const q = this.rand(), deep = this.best - L * LAYER;
      const tier = q < 0.6 || deep < 25 ? 0 : q < 0.93 || deep < 45 ? 1 : 2;
      let ore = L * 3 + tier; const taken = new Set(this.orders.map((o) => o.ore)); for (let k = 0; k < 2 && taken.has(ore); k++) ore = L * 3 + ((ore + 1) % 3); // never the same stone twice
      const bag = this.cap();
      const need = ore % 3 === 0 ? Math.round(5 + this.rand() * 4 + bag * 0.12) : ore % 3 === 1 ? Math.round(3 + this.rand() * 2 + bag * 0.05) : 1 + ((this.rand() * 2) | 0);
      if (tale) this.tips.add('late-' + f.id + tale.l[0]);
      const line = tale ? tale.l[1] : f.lines[(this.rand() * f.lines.length) | 0];
      const g = this.rand();
      return { who: f.id, line, ore, need, top, got: 0, pay: Math.round(DH.oreValue(ore) * need * 2.4), gift: this.best < 60 ? null : g < 0.28 ? 'bomb' : g < 0.45 ? 'jar' : null, done: false };
    }
    swapOrder(i) {
      if (this.swaps < 1 || !this.orders[i]) return false;
      const old = this.orders[i];
      this.swaps--;
      this.orders[i] = this.newOrder();
      if (this.orders[i].ore === old.ore) this.orders[i] = this.newOrder();
      return true;
    }

    checkBadges() {
      this.stats.relics = this.relics.size;
      DH.BADGES.forEach((b) => { if (!this.badges.has(b.id) && b.test(this)) { this.badges.add(b.id); this.emit('badge', { id: b.id }); } });
    }
    scarves() { const got = new Set(['coral']); DH.BADGES.forEach((b) => { if (b.scarf && this.badges.has(b.id)) got.add(b.scarf); }); return got; }

    /* ---------- One tick ---------- */
    step(dt, inp = {}) {
      dt = Math.min(dt, 0.05);
      this.t += dt;
      if (this.mode === 'dive') { this.stats.time += dt; this.stepDive(dt, inp); }
      else if (this.mode === 'travel') {
        const tr = this.travel;
        tr.t += dt * (inp.skip ? 6 : 1);
        if (tr.t >= tr.dur) {
          if (tr.kind === 'lift') {
            this.p = this.newPlayer(CX, tr.y1); this.mode = 'dive'; this.travel = null; this.trip.under = true; this.trip.top = tr.y1 + 1; this.trip.layer = DH.layerOf(tr.y1);
            this.emit('arrive', { depot: tr.depot });
          } else this.arriveHome();
        }
      } else if (this.mode === 'out') { this.outT -= dt; if (this.outT <= 0) this.reel(); }
    }

    stepDive(dt, inp) {
      const p = this.p;
      if (inp.rush) this.startRush();
      if (inp.bomb) this.useBomb();
      if (inp.jar) this.useJar();
      if (inp.home) { this.goHome(); if (this.mode !== 'dive') return; }

      this.iT = Math.max(0, this.iT - dt);
      this.bumpT = Math.max(0, this.bumpT - dt);
      if (this.streakT > 0) { this.streakT -= dt; if (this.streakT <= 0) { this.streak = 0; this.emit('streakEnd'); } }
      if (this.rushT > 0) {
        this.rushT -= dt;
        if (this.rushT <= 0) { this.rushT = 0; this.stats.bestRush = Math.max(this.stats.bestRush, this.rushN); this.emit('rushEnd', { n: this.rushN }); }
      }

      this.stepPlayer(dt, inp.dir | 0);
      if (this.mode !== 'dive') return;
      this.stepHazards(dt);
      this.stepCritters(dt);
      if (this.mode !== 'dive') return;

      // the lamp
      const safe = p.y < 0 || this.depotAt(p.x, p.y);
      if (!safe && this.rushT <= 0) {
        const b = BIOMES[DH.layerOf(p.y)], drain = b.drain;
        this.light -= dt * drain * (p.dig || p.hit ? 1 : p.moving ? 0.6 : 0.25);
      }
      if (safe && this.light < 0) this.light = 0;
      if (this.hatchT > 0) { this.hatchT -= dt; if (this.hatchT <= 0) this.openHatch(this.hatchK); }
      this.pathT -= dt;
      if (this.pathT <= 0) { this.pathT = 0.5; this.homeDist = safe ? 0 : this.pathHome(); }
      if (this.light <= 0 && !safe) { this.light = 0; this.blackout(); return; }
      if (!safe && this.light < this.homeCost() + 5) { this.warnT -= dt; if (this.warnT <= 0) { this.warnT = 1; this.emit('lowLight', { late: this.light < this.homeCost() }); } } else this.warnT = 0;
      this.badgeT -= dt;
      if (this.badgeT <= 0) { this.badgeT = 2; this.checkBadges(); }
    }

    /* ---------- Pip ---------- */
    stepPlayer(dt, want) {
      const p = this.p;
      let left = dt;
      p.hit = null;
      for (let guard = 0; guard < 6 && left > 1e-6; guard++) {
        if (p.moving) {
          const need = (1 - p.t) / p.v;
          if (left < need) { p.t += left * p.v; left = 0; }
          else { left -= need; p.t = 0; p.moving = false; p.x = p.tx; p.y = p.ty; this.entered(); if (this.mode !== 'dive') return; }
          p.px = p.x + (p.tx - p.x) * p.t; p.py = p.y + (p.ty - p.y) * p.t;
          continue;
        }
        p.px = p.x; p.py = p.y; p.tx = p.x; p.ty = p.y;
        const g = DH.gravityAt(p.y);
        if (!this.held(p.x, p.y) && this.open(p.x, p.y + g) && p.y + g >= 0) {
          // in the air: keep a little sideways control, otherwise drop
          p.dig = null;
          p.run = p.falling ? p.run + 1 : 1; p.falling = true;
          this.go(p.x, p.y + g, 8 * (1 + Math.min(p.run, 10) * 0.12));
          if (want) this.face(want);
          continue;
        }
        if (p.falling) { p.falling = false; if (p.run > 2) this.emit('land', { hard: p.run > 5 }); p.run = 0; }
        if (!want) { p.dig = null; p.run = 0; break; }
        this.face(want);
        const nx = p.x + DX[want], ny = p.y + DY[want];
        if (nx < 0 || nx >= W || ny < -1) { p.dig = null; p.run = 0; break; }
        const foe = this.critterAt(nx, ny);
        if (foe) { p.dig = null; p.hit = foe; p.run = 0; this.drillCritter(foe, left); break; }
        if (this.open(nx, ny)) {
          p.dig = null;
          const up = DY[want] === -g;
          if (up && ny >= 0 && !this.held(nx, ny)) { p.run = 0; if (this.bumpT <= 0) { this.bumpT = 0.6; this.emit('slip', { x: nx, y: ny }); } break; }
          if (ny < 0 && up && p.y < 0) { p.run = 0; break; }
          p.run = p.lastDir === want ? p.run + 1 : 1; p.lastDir = want;
          const s = this.val('claws') * (this.rushT > 0 ? 1.5 : 1), r = Math.min(p.run - 1, 14);
          this.go(nx, ny, s * (DY[want] === g ? 1 + r * 0.11 : DY[want] ? 1 + r * 0.07 : 1 + r * 0.05));
          continue;
        }
        p.run = 0;
        left = this.drill(nx, ny, left);
        if (this.mode !== 'dive') return;
      }
    }
    face(d) { this.p.dir = d; if (d === 2) this.p.face = 1; if (d === 4) this.p.face = -1; }
    go(x, y, v) { const p = this.p; p.tx = x; p.ty = y; p.v = v; p.t = 0; p.moving = true; }

    /* Drills one cell for `left` seconds and returns the time left over */
    drill(x, y, left) {
      const p = this.p, t = this.world.get(x, y), i = y * W + x;
      if (t === C.LAVA) { p.dig = null; this.hurt(14, 'lava'); this.bump(x, y); return 0; }
      if (t === C.HATCH) {
        p.dig = null;
        const k = y / LAYER;
        if (this.pages.has(k - 1)) { if (this.hatchT <= 0) this.openHatch(k); return 0; }
        if (this.bumpT <= 0) { this.known.add(k - 1); this.emit('locked', { k, x, y }); }
        this.bumpT = 1.2; return 0;
      }
      if (t === C.LAST) {
        if (!this.pages.has(9)) { p.dig = null; if (this.bumpT <= 0) { this.known.add(9); this.emit('locked', { k: 10, x, y }); } this.bumpT = 1.2; return 0; }
        p.dig = { x, y, k: this.knocks / 3 };
        this.knockT = (this.knockT || 0) - left;
        if (this.knockT <= 0) {
          this.knocks++; this.knockT = 0.85;
          this.emit('knock', { n: this.knocks, x, y });
          if (this.knocks >= 4) { p.dig = null; this.world.set(x, y, C.EMPTY); this.best = Math.max(this.best, H); this.trip.top = H; this.mode = 'ending'; this.emit('bottom', { x, y }); }
        }
        return 0;
      }
      const need = this.digTime(x, y);
      if (!isFinite(need)) { p.dig = null; this.bump(x, y); return 0; }
      if (need > 6 && this.bumpT <= 0) { this.bumpT = 3; this.emit('tooHard', { x, y }); }
      const had = this.dmg.get(i) || 0, use = Math.min(left, (1 - had) * need), now = had + use / need;
      p.dig = { x, y, k: now, t };
      if (now >= 1 - 1e-9) { this.dmg.delete(i); p.dig = null; this.breakCell(x, y, 'drill'); return left - use; }
      this.dmg.set(i, now);
      return 0;
    }
    bump(x, y) { if (this.bumpT <= 0) { this.bumpT = 0.4; this.emit('bump', { x, y }); } }

    entered() { // Pip has just arrived in a new cell
      const p = this.p, x = p.x, y = p.y;
      if (y < 0) { if (this.trip.under) this.arriveHome(); return; }
      this.trip.under = true;
      const d = y + 1;
      if (d > this.trip.top) this.trip.top = d;
      if (d > this.best) { this.best = d; if (d % 25 === 0) this.emit('record', { d }); }
      const L = DH.layerOf(y);
      if (L !== this.trip.layer) { const was = this.trip.layer; this.trip.layer = L; this.emit('layer', { L, first: !this.tips.has('layer' + L), was }); this.tips.add('layer' + L); }
      if (this.lastG !== undefined && this.lastG !== DH.gravityAt(y)) this.emit('flip', { g: DH.gravityAt(y) });
      this.lastG = DH.gravityAt(y);
      const k = this.depotAt(x, y);
      if (k && k === this.inDepot) { if (this.up.tube && (this.bagN || this.dust)) this.sell(false); } else if (k) this.atDepot(k);
      this.inDepot = k;
      if (this.sack && Math.abs(this.sack.x - x) <= 1 && Math.abs(this.sack.y - y) <= 1) { const v = this.sack.v; this.sack = null; this.earn(v); this.stats.sacks++; this.emit('sack', { v, x, y }); }
    }
    atDepot(k) {
      if (k > this.depots) {
        // anything the crew digs through on the way down is sold for you
        let found = 0;
        for (let j = (k - 1) * LAYER + 1; j < k * LAYER - 4; j++) { const t = this.world.get(CX, j); if (DH.isOre(t)) found += this.oreValue(t - C.ORE); this.world.set(CX, j, C.EMPTY); }
        if (k === 1) this.world.set(CX, 0, C.EMPTY);
        this.earn(found);
        this.depots = k;
        this.emit('depot', { k, first: true });
        if (this.pages.has(k - 1)) { if (this.mode === 'dive') { this.hatchT = 1.7; this.hatchK = k; } else this.openHatch(k); } // a moment to look round before the floor goes
      }
      if (this.up.tube && (this.bagN || this.dust)) this.sell(false);
      if (!this.trip.refills.has(k)) {
        if (this.twist !== 'dim' && this.light < this.maxLight() - 0.5) { this.trip.refills.add(k); this.light = this.maxLight(); this.emit('refill', { k }); }
      } else if (this.light < this.maxLight() * 0.7) this.emit('noRefill', { k });
    }
    openHatch(k) { if (k <= 9 && this.world.get(CX, k * LAYER) === C.HATCH) { this.world.set(CX, k * LAYER, C.EMPTY); this.emit('hatch', { k }); } }

    /* ---------- Breaking things ---------- */
    breakCell(x, y, by) {
      const w = this.world, t = w.get(x, y);
      if (t === C.EMPTY || t === C.BEDROCK || t === C.HATCH || t === C.LAVA || t === C.LAST || x < 0 || x >= W || y < 0 || y >= H) return false;
      w.set(x, y, C.EMPTY);
      this.dmg.delete(y * W + x);
      this.stats.blocks++;
      if (this.rushT > 0) this.rushN++; else if (this.rushOpen()) this.charge(DH.isOre(t) ? 3 : 1);
      this.emit('break', { x, y, t, by });
      const v = DH.VALUE[DH.layerOf(y)] * (1 + 0.5 * this.loop), scale = this.maxLight();
      if (DH.isOre(t)) this.gotOre(t - C.ORE, x, y);
      else if (DH.isRelic(t)) { const id = t - C.RELIC; this.relics.add(id); this.stats.relics = this.relics.size; this.emit('relic', { id, x, y, set: this.setDone((id / 3) | 0) }); this.checkBadges(); }
      else if (DH.isPage(t)) { const id = t - C.PAGE; this.pages.add(id); this.pageText[id] = DH.pageText(id, this.stats, this.loop); this.emit('page', { id, x, y }); if (this.depots > id) this.openHatch(id + 1); }
      else if (t === C.GLOW) { const s = Math.max(7, scale * 0.14) * (1 + this.has('glow')); this.addLight(s); this.emit('glow', { x, y, s }); }
      else if (t === C.POT) {
        this.stats.pots++;
        const r = this.rand();
        if (r < 0.62) { const c = Math.round(v * (1 + this.rand() * 2)); this.earn(c); this.emit('coins', { x, y, v: c }); }
        else if (r < 0.88) this.gotOre(DH.layerOf(y) * 3 + (this.rand() < 0.75 ? 0 : 1), x, y);
        else if (r < 0.95) this.give('bomb', x, y); else this.give('jar', x, y);
      } else if (t === C.CHEST) {
        this.stats.chests++;
        const c = Math.round(v * (9 + this.rand() * 9)), r = this.rand();
        this.earn(c); this.emit('chest', { x, y, v: c });
        if (r < 0.5) this.give('bomb', x, y); else if (r < 0.85) this.give('jar', x, y); else this.charge(999);
      } else if (t === C.SPORE) { if (by === 'drill') { this.clouds.push({ x, y, r: 1.8, t: 5, full: 5 }); this.emit('puff', { x, y }); } }
      else if (t === C.FIREDAMP) { this.fuses.push({ x, y, t: by === 'drill' ? 0.55 : 0.14, r: 1.7 }); this.emit('hiss', { x, y }); }
      else if (t === C.ICE && by === 'drill') this.shatter(x, y);
      return true;
    }
    give(kind, x, y) {
      const full = kind === 'bomb' ? this.bombs >= this.bombCap() : this.jars >= this.jarCap();
      if (full) { const c = this.price(kind); this.earn(c); this.emit('coins', { x, y, v: c }); return; }
      if (kind === 'bomb') this.bombs++; else this.jars++;
      this.emit('gift', { kind, x, y });
    }
    addLight(s) { this.light = Math.min(this.maxLight(), this.light + s); }
    charge(n) { if (!this.rushOpen() || this.rush >= 1) return; this.rush = Math.min(1, this.rush + n / this.rushNeed()); if (this.rush >= 1) this.emit('rushReady'); }

    gotOre(i, x, y) {
      const n = this.rand() < this.val('charm') ? 2 : 1, v = this.oreValue(i);
      const first = !this.oreLog[i];
      this.oreLog[i] += n; this.stats.ores += n; this.trip.ores += n;
      this.streak = this.streakT > 0 ? this.streak + 1 : 1; this.streakT = 4;
      this.stats.bestStreak = Math.max(this.stats.bestStreak, this.streak);
      let bonus = 0;
      if (this.streak >= 3) { bonus = Math.max(1, Math.floor(v * 0.04 * Math.min(this.streak - 2, 15))); this.earn(bonus); }
      let dusted = 0;
      for (let k = 0; k < n; k++) {
        if (this.bagN < this.cap()) { this.bag[i] = (this.bag[i] || 0) + 1; this.bagN++; if (this.bagN === this.cap()) this.emit('bagFull'); continue; }
        // no room: keep the better stone, crush the worse one for a fifth of its price
        let low = -1;
        for (const j in this.bag) if (this.bag[j] > 0 && (low < 0 || this.oreValue(+j) < this.oreValue(low))) low = +j;
        if (low >= 0 && this.oreValue(low) < v) { this.bag[low]--; this.bag[i] = (this.bag[i] || 0) + 1; this.dust += this.oreValue(low) * 0.2; }
        else this.dust += v * 0.2;
        dusted++;
      }
      this.emit('ore', { i, n, x, y, streak: this.streak, bonus, dusted, first });
    }

    shatter(x, y) { // connected ice goes in one wave
      const seen = new Set([y * W + x]), q = [[x, y, 0]];
      let n = 1;
      while (q.length && n < 14) {
        const [a, b, d] = q.shift();
        for (let k = 1; k < 5 && n < 14; k++) {
          const nx = a + DX[k], ny = b + DY[k], i = ny * W + nx;
          if (seen.has(i) || this.world.get(nx, ny) !== C.ICE) continue;
          seen.add(i); n++; q.push([nx, ny, d + 1]);
          this.chain.push({ x: nx, y: ny, t: 0.05 * (d + 1) });
        }
      }
      this.stats.bestShatter = Math.max(this.stats.bestShatter, n);
      if (n > 2) this.emit('shatter', { x, y, n });
    }

    /* ---------- Tools ---------- */
    startRush() {
      if (this.mode !== 'dive' || this.rush < 1 || this.rushT > 0 || !this.rushOpen()) return false;
      this.rush = 0; this.rushT = this.val('rush'); this.rushN = 0; this.stats.rushes++;
      this.emit('rush', { s: this.rushT });
      return true;
    }
    useBomb() {
      if (this.mode !== 'dive' || this.bombs < 1 || this.p.y < 0 || this.depotAt(this.p.x, this.p.y)) return false;
      this.bombs--; this.stats.bombs++;
      this.live.push({ x: this.p.x, y: this.p.y, t: 1, r: this.up.belt >= 3 ? 3.2 : 2.3 });
      this.emit('bombSet', { x: this.p.x, y: this.p.y });
      return true;
    }
    useJar() {
      if (this.mode !== 'dive' || this.jars < 1 || this.light >= this.maxLight() - 1) return false;
      this.jars--; this.addLight(this.maxLight() * 0.45 * (1 + this.has('jar')));
      this.emit('jar');
      return true;
    }
    explode(x, y, r, gas) {
      this.emit('boom', { x, y, r, gas });
      const R = Math.ceil(r);
      for (let j = y - R; j <= y + R; j++) for (let i = x - R; i <= x + R; i++) {
        if ((i - x) ** 2 + (j - y) ** 2 > r * r + 0.3) continue;
        const t = this.world.get(i, j);
        if (t === C.LAVA) { this.world.set(i, j, C.OBSIDIAN); this.emit('cool', { x: i, y: j }); continue; }
        if (t === C.EMPTY || DH.isPage(t)) continue;
        this.breakCell(i, j, 'blast');
      }
      this.critters.forEach((c) => { if (!c.dead && c.kind !== 'moth' && Math.hypot(c.x - x, c.y - y) < r + 0.6) this.killCritter(c, 'blast'); });
      if (gas && Math.hypot(this.p.px - x, this.p.py - y) < r + 0.35) this.hurt(13, 'blast');
    }
    hurt(sec, why) {
      if (this.iT > 0 || this.rushT > 0 || this.mode !== 'dive') return false;
      let d = this.sting(sec) * this.val('hat');
      if ((why === 'lava' || why === 'blast') && this.has('fire')) d *= 0.5;
      if (why === 'boulder' && this.has('bonk')) d = 0;
      this.light -= d; this.iT = 1.1; this.streak = 0; this.streakT = 0;
      this.emit('hurt', { d, why });
      return true;
    }

    /* ---------- Hazards: only simulated near Pip ---------- */
    stepHazards(dt) {
      const p = this.p, w = this.world, y0 = Math.max(0, p.y - 15), y1 = Math.min(H - 1, p.y + 15);
      const free = (x, y) => y >= 0 && y < H && w.get(x, y) === C.EMPTY && !(x === CX && y <= this.depots * LAYER) && !this.depotAt(x, y);

      this.scanT -= dt;
      if (this.scanT <= 0) {
        this.scanT = 0.12;
        for (let y = y0; y <= y1; y++) for (let x = 0; x < W; x++) {
          if (w.cells[y * W + x] !== C.BOULDER) continue;
          const i = y * W + x;
          if (free(x, y + DH.gravityAt(y)) && !this.wobble.has(i)) { this.wobble.set(i, 0.62); this.emit('wobble', { x, y }); }
        }
      }
      for (const [i, t] of this.wobble) {
        if (t - dt > 0) { this.wobble.set(i, t - dt); continue; }
        this.wobble.delete(i);
        const x = i % W, y = (i / W) | 0, g = DH.gravityAt(y);
        const rib = w.get(x, y) === C.RIB;
        if ((rib || w.get(x, y) === C.BOULDER) && free(x, y + g)) { w.set(x, y, C.EMPTY); this.fallers.push({ x, y, cy: y, g, rib }); this.emit('drop', { x, y }); }
      }
      for (let n = this.fallers.length - 1; n >= 0; n--) {
        const f = this.fallers[n];
        f.y += f.g * 10 * dt;
        let gone = false;
        while (!gone && (f.y - f.cy) * f.g >= 1) {
          f.cy += f.g;
          if (!free(f.x, f.cy + f.g)) { f.y = f.cy; if (f.rib) { this.emit('crumble', { x: f.x, y: f.cy }); gone = true; continue; } w.set(f.x, f.cy, C.BOULDER); this.emit('thud', { x: f.x, y: f.cy }); gone = true; }
        }
        if (Math.abs(p.px - f.x) < 0.62 && Math.abs(p.py - f.y) < 0.75 && this.mode === 'dive') {
          if (gone && !f.rib) w.set(f.x, f.cy, C.EMPTY);
          this.hurt(15, 'boulder'); this.emit('crumble', { x: f.x, y: f.y }); gone = true;
        } else if (!gone || w.get(f.x, f.cy) === C.BOULDER) {
          for (const c of this.critters) if (!c.dead && c.kind === 'crawler' && Math.abs(c.x - f.x) < 0.8 && Math.abs(c.y - f.y) < 0.8) { this.stats.bonks++; this.killCritter(c, 'bonk'); }
        }
        if (gone) this.fallers.splice(n, 1);
      }

      this.lavaT -= dt;
      if (this.lavaT <= 0) {
        this.lavaT = 0.26;
        const flip = ((this.t * 4) | 0) & 1;
        for (let y = y1; y >= y0; y--) for (let k = 0; k < W; k++) {
          const x = flip ? k : W - 1 - k;
          if (w.cells[y * W + x] !== C.LAVA) continue;
          const here = (a, b) => a === p.x && b === p.y, can = (a, b) => a >= 0 && a < W && free(a, b);
          if (can(x, y + 1)) { if (here(x, y + 1)) this.hurt(14, 'lava'); else this.flow(x, y, x, y + 1); continue; }
          const s = flip ? 1 : -1;
          for (const d of [s, -s]) {
            if (!can(x + d, y) || !(can(x + d, y + 1) || w.get(x, y - 1) === C.LAVA)) continue;
            if (here(x + d, y)) this.hurt(14, 'lava'); else this.flow(x, y, x + d, y);
            break;
          }
        }
      }

      for (let n = this.clouds.length - 1; n >= 0; n--) {
        const c = this.clouds[n];
        c.t -= dt;
        if (c.t <= 0) { this.clouds.splice(n, 1); continue; }
        if (this.rushT <= 0 && Math.hypot(p.px - c.x, p.py - c.y) < c.r * 0.9) { this.light -= this.sting(3.4) * dt * this.val('hat'); this.coughT = (this.coughT || 0) - dt; if (this.coughT <= 0) { this.coughT = 0.7; this.emit('cough'); } }
      }
      for (let n = this.fuses.length - 1; n >= 0; n--) { const f = this.fuses[n]; f.t -= dt; if (f.t <= 0) { this.fuses.splice(n, 1); this.explode(f.x, f.y, f.r, true); } }
      for (let n = this.live.length - 1; n >= 0; n--) { const b = this.live[n]; b.t -= dt; if (b.t <= 0) { this.live.splice(n, 1); this.explode(b.x, b.y, b.r, false); } }
      for (let n = this.chain.length - 1; n >= 0; n--) { const c = this.chain[n]; c.t -= dt; if (c.t <= 0) { this.chain.splice(n, 1); if (w.get(c.x, c.y) === C.ICE) this.breakCell(c.x, c.y, 'chain'); } }

      const L = DH.layerOf(p.y);
      if (L === 7) this.stepPresses(dt);
      if (L === 5) this.stepStatues(dt);
      if (L === 3) this.stepRibs();
      for (let n = this.darts.length - 1; n >= 0; n--) {
        const d = this.darts[n];
        d.x += d.d * 9 * dt; d.t += dt;
        if (Math.abs(d.x - p.px) < 0.5 && Math.abs(d.y - p.py) < 0.5) { this.hurt(11, 'dart'); this.darts.splice(n, 1); continue; }
        if (d.t > 3 || w.get(Math.round(d.x), d.y) !== C.EMPTY) { this.emit('dartHit', { x: d.x, y: d.y }); this.darts.splice(n, 1); }
      }
    }
    flow(x, y, a, b) { this.world.set(x, y, C.EMPTY); this.world.set(a, b, C.LAVA); this.emit('flow', { x, y, a, b }); }
    settle() { // nothing is left hanging in the air when Pip leaves
      this.fallers.forEach((f) => { if (f.rib) return; const y = clamp(Math.round(f.y), 0, H - 1); if (this.world.get(f.x, y) === C.EMPTY && !this.isShaft(f.x, y)) this.world.set(f.x, y, C.BOULDER); });
      this.fallers = []; this.wobble = new Map(); this.live = []; this.fuses = []; this.chain = [];
      if (this.hatchT > 0) { this.hatchT = 0; this.openHatch(this.hatchK); }
    }
    /* Loose ribs let go when somebody walks underneath */
    stepRibs() {
      const p = this.p, w = this.world, x = Math.round(p.px);
      for (let y = p.y - 1; y >= p.y - 5 && y >= 0; y--) {
        const t = w.get(x, y); if (t === C.EMPTY) continue;
        if (t === C.RIB && !this.wobble.has(y * W + x)) { this.wobble.set(y * W + x, 0.45); this.emit('wobble', { x, y }); }
        return;
      }
    }

    /* Presses run on a fixed beat, so they can be learned */
    press(x, y) {
      let len = 0;
      while (len < 3 && this.world.get(x, y + 1 + len) === C.EMPTY) len++;
      const f = (this.t / 2.6 + (x % 9) / 9) % 1;
      const e = f < 0.6 ? 0 : f < 0.64 ? (f - 0.6) / 0.04 : f < 0.8 ? 1 : 1 - (f - 0.8) / 0.2;
      return { len, ext: len * e, f, hot: f >= 0.6 && f < 0.8, shake: f > 0.44 && f < 0.6 };
    }
    stepPresses() {
      const p = this.p;
      for (let y = p.y - 7; y <= p.y + 7; y++) for (let x = p.x - 8; x <= p.x + 8; x++) {
        if (this.world.get(x, y) !== C.CRUSHER) continue;
        const s = this.press(x, y), i = y * W + x, was = this.statues.get(i) || 0;
        if (s.hot && !was && s.len) this.emit('slam', { x, y, len: s.len, near: Math.hypot(x - p.x, y - p.y) });
        this.statues.set(i, s.hot ? 1 : 0);
        if (s.hot && s.len && Math.abs(p.px - x) < 0.6 && p.py > y && p.py < y + s.ext + 0.5) this.hurt(14, 'press');
      }
    }
    stepStatues(dt) {
      const p = this.p;
      for (let x = Math.max(0, p.x - 9); x <= Math.min(W - 1, p.x + 9); x++) {
        const t = this.world.get(x, p.y);
        if (t !== C.STATUE_R && t !== C.STATUE_L) continue;
        const d = t === C.STATUE_R ? 1 : -1, i = p.y * W + x;
        let s = this.statues.get(i);
        if (!s) this.statues.set(i, (s = { cd: 0.3, aim: 0 }));
        s.cd -= dt;
        if ((p.x - x) * d <= 0) { s.aim = 0; continue; }
        let see = true;
        for (let a = x + d; a !== p.x; a += d) if (this.world.get(a, p.y) !== C.EMPTY) { see = false; break; }
        if (!see || s.cd > 0) { s.aim = 0; continue; }
        if (!s.aim) this.emit('aim', { x, y: p.y });
        s.aim += dt;
        if (s.aim > 0.7) { s.aim = 0; s.cd = 1.7; this.darts.push({ x: x + d * 0.6, y: p.y, d, t: 0 }); this.emit('dart', { x, y: p.y, d }); }
      }
    }

    /* ---------- Critters ---------- */
    critterAt(x, y) { for (const c of this.critters) if (!c.dead && c.kind !== 'moth' && Math.abs(c.x - x) < 0.72 && Math.abs(c.y - y) < 0.6) return c; return null; }
    drillCritter(c, dt) { c.hp -= dt * this.power(); c.flash = 0.1; c.stun = 0.25; if (c.hp <= 0) this.killCritter(c, 'drill'); }
    killCritter(c, by) {
      if (c.dead) return;
      c.dead = true; this.stats.critters++;
      const v = Math.round(DH.VALUE[c.layer] * 2.2 * (this.twist === 'wild' ? 10 : 1) * (by === 'bonk' ? 3 : 1) * (1 + 0.5 * this.loop));
      this.earn(v); this.charge(5);
      this.emit('critter', { x: c.x, y: c.y, layer: c.layer, v, by });
    }
    stepCritters(dt) {
      const p = this.p, w = this.world;
      for (const c of this.critters) {
        if (c.dead || Math.abs(c.y - p.py) > 13) continue;
        c.t += dt; if (c.flash) c.flash = Math.max(0, c.flash - dt);
        const dist = Math.hypot(c.x - p.px, c.y - p.py);
        if (c.kind === 'moth') {
          const tx = c.ox + Math.sin(c.t * 0.9) * 0.9, ty = c.oy + Math.sin(c.t * 1.7) * 0.4;
          const near = dist < 2.6 && this.light < this.maxLight();
          c.x += ((near ? p.px : tx) - c.x) * dt * (near ? 3.2 : 2); c.y += ((near ? p.py : ty) - c.y) * dt * (near ? 3.2 : 2);
          if (dist < 0.6) { c.dead = true; const s = Math.max(4, this.maxLight() * 0.08) * (1 + this.has('glow')); this.addLight(s); this.emit('moth', { x: c.x, y: c.y, s }); }
          continue;
        }
        if (c.stun > 0) { c.stun -= dt; continue; }
        if (c.kind === 'gloam') {
          if (dist < 7.5) { const s = (this.rushT > 0 ? -2.4 : c.spd) * dt; c.x += ((p.px - c.x) / (dist || 1)) * s; c.y += ((p.py - c.y) / (dist || 1)) * s; }
          else { c.x += (c.ox + Math.sin(c.t * 0.5) * 1.4 - c.x) * dt; c.y += (c.oy + Math.cos(c.t * 0.4) - c.y) * dt; }
          c.x = clamp(c.x, 0, W - 1);
          if (dist < 0.55 && this.hurt(c.dmg, 'gloam')) { c.dead = true; this.emit('poof', { x: c.x, y: c.y }); }
          continue;
        }
        const g = DH.gravityAt(c.y), cy = Math.round(c.y), cx = Math.round(c.x);
        if (!this.solid(cx, cy + g) && this.open(cx, cy + g)) { c.y += g * 7 * dt; if (Math.abs(c.y - cy) > 0.5 && this.solid(cx, Math.round(c.y) + g)) c.y = Math.round(c.y); continue; }
        c.y = cy;
        const nx = c.x + c.dir * c.spd * dt, ahead = Math.round(nx + c.dir * 0.45);
        if (!this.open(ahead, cy) || !this.solid(ahead, cy + g) || w.get(ahead, cy + g) === C.LAVA) c.dir = -c.dir; else c.x = nx;
        if (dist < 0.62 && this.hurt(c.dmg, 'critter')) { c.dir = c.x < p.px ? -1 : 1; c.stun = 0.4; }
      }
    }

    /* ---------- Finding the way ---------- */
    pathHome() { // steps through open tunnel to the nearest depot, shaft or the surface
      const p = this.p, w = this.world;
      if (p.y < 0) return 0;
      if (!this.seen) { this.seen = new Uint32Array(W * H); this.q = new Int32Array(W * H); this.stamp = 0; }
      const seen = this.seen, q = this.q, st = ++this.stamp;
      let a = 0, b = 0, d = 0;
      q[b++] = p.y * W + p.x; seen[p.y * W + p.x] = st;
      while (a < b) {
        const end = b;
        while (a < end) {
          const i = q[a++], x = i % W, y = (i / W) | 0;
          if (y === 0 || this.depotOpen(x, y) || this.isShaft(x, y)) return d;
          for (let k = 1; k < 5; k++) {
            const nx = x + DX[k], ny = y + DY[k], j = ny * W + nx;
            if (nx < 0 || nx >= W || ny < 0 || ny >= H || seen[j] === st || w.cells[j] !== C.EMPTY) continue;
            seen[j] = st; q[b++] = j;
          }
        }
        d++;
      }
      return Math.round((Math.abs(p.x - CX) + (p.y % LAYER)) * 1.4);
    }
    depotOpen(x, y) { const k = this.depotAt(x, y); return k > 0 && k <= this.depots; }

    /* What to look for next. The page on each layer opens the hatch below it. */
    goal() {
      const p = this.p, y = Math.max(0, p.y), L = DH.layerOf(y), at = (kind, x, ty) => ({ kind, L, x, y: ty, dx: x - p.px, dy: ty - p.py, d: Math.round(Math.hypot(x - p.px, ty - p.py)) });
      if (!this.pages.has(L)) { const g = this.world.pagePos[L], a = at('page', g.x, g.y); a.near = a.d <= 24 || this.known.has(L); return a; }
      if (L < 9) { const a = at(this.depots > L ? 'hatch' : 'depot', CX, (L + 1) * LAYER - (this.depots > L ? 0 : 1)); a.near = true; return a; }
      const a = at('last', p.x, H - 1); a.near = true; return a;
    }
    relicNear() {
      const p = this.p, R = 6 + this.val('nose') * 0.9, L = DH.layerOf(p.y);
      let best = null;
      for (let k = L * 3; k < L * 3 + 3; k++) {
        const r = this.world.relicPos[k];
        if (!r || this.relics.has(k) || this.world.get(r.x, r.y) !== C.RELIC + k) continue;
        const d = Math.hypot(r.x - p.px, r.y - p.py);
        if (d <= R && (!best || d < best.d)) best = { id: k, x: r.x, y: r.y, d, dx: r.x - p.px, dy: r.y - p.py };
      }
      return best;
    }

    /* ---------- Ending ---------- */
    finish(kind) { this.endings.add(kind); this.checkBadges(); this.emit('ended', { kind }); }
    stay() { // back to the garden with this hole intact
      for (let x = 0; x < W; x++) this.world.set(x, H - 1, C.LAST);
      this.knocks = 0; this.arriveHome();
    }

    /* ---------- Saving ---------- */
    serialize() {
      const s = (v) => [...v];
      return {
        v: 1, id: this.id, gen: DH.GEN_VERSION, at: this.now(), seed: this.seed, loop: this.loop, twist: this.twist, coins: this.coins, best: this.best, paid: this.paidDepth, up: { ...this.up },
        relics: s(this.relics), pages: s(this.pages), pageText: this.pageText, badges: s(this.badges), endings: s(this.endings), tips: s(this.tips), known: s(this.known), depots: this.depots,
        bombs: this.bombs, jars: this.jars, orders: this.orders, swaps: this.swaps, crew: { ...this.crew }, crewAt: this.crewAt, sack: this.sack,
        stats: { ...this.stats }, scarf: this.scarf, oreLog: this.oreLog.slice(), rush: this.rush, holeTrips: this.holeTrips,
        bag: this.mode === 'home' ? {} : { ...this.bag }, dust: this.mode === 'home' ? 0 : this.dust, top: this.mode === 'home' ? 0 : this.trip.top, world: this.world.diff(),
      };
    }
    load(d) {
      if (!d || d.v !== 1 || !Number.isFinite(d.seed)) throw new Error('Not a Deepest Hole save');
      const num = (v, a, b, z = 0) => (Number.isFinite(v) ? clamp(v, a, b) : z);
      const ints = (v, m) => new Set((Array.isArray(v) ? v : []).filter((i) => Number.isInteger(i) && i >= 0 && i < m));
      const words = (v, ok) => new Set((Array.isArray(v) ? v : []).filter((i) => typeof i === 'string' && (!ok || ok.has(i))));
      this.fresh(d.seed);
      if (typeof d.id === 'string' && /^\w{1,24}$/.test(d.id)) this.id = d.id;
      this.loop = num(d.loop, 0, 999) | 0; this.twist = DH.TWISTS.some((t) => t.id === d.twist) ? d.twist : 'plain';
      this.relics = ints(d.relics, 30); this.pages = ints(d.pages, 10); this.known = ints(d.known, 10);
      this.badges = words(d.badges, new Set(DH.BADGES.map((b) => b.id))); this.endings = words(d.endings, new Set(['leave', 'keep'])); this.tips = words(d.tips);
      this.coins = Math.floor(num(d.coins, 0, 1e18)); this.best = num(d.best, 0, H) | 0; this.paidDepth = num(d.paid, 0, H) | 0; this.depots = num(d.depots, 0, 9) | 0;
      DH.UPGRADES.forEach((u) => { this.up[u.id] = num(d.up && d.up[u.id], 0, u.max) | 0; });
      this.bombs = num(d.bombs, 0, this.bombCap()) | 0; this.jars = num(d.jars, 0, this.jarCap()) | 0;
      Object.keys(STATS).forEach((k) => { this.stats[k] = num(d.stats && d.stats[k], 0, 1e18); });
      const folk = new Set(DH.FOLK.map((f) => f.id));
      this.orders = (Array.isArray(d.orders) ? d.orders : []).filter((o) => o && folk.has(o.who) && Number.isInteger(o.ore) && o.ore >= 0 && o.ore < 30 && o.need > 0 && typeof o.line === 'string').slice(0, 3)
        .map((o) => ({ who: o.who, line: o.line, ore: o.ore, need: o.need | 0, top: num(o.top, 0, 9, DH.oreLayer(o.ore)) | 0, got: num(o.got, 0, o.need) | 0, pay: num(o.pay, 0, 1e15), gift: o.gift === 'bomb' || o.gift === 'jar' ? o.gift : null, done: !!o.done }));
      this.swaps = num(d.swaps, 0, 1) | 0; this.holeTrips = num(d.holeTrips, 0, 1e9) | 0;
      for (let k = 1; k <= this.depots; k++) { const l = num(d.crew && d.crew[k], 0, DH.CREW_MAX) | 0; if (l) this.crew[k] = l; }
      this.crewAt = num(d.crewAt, 0, this.now(), this.now());
      this.sack = d.sack && Number.isInteger(d.sack.x) && Number.isInteger(d.sack.y) ? { x: clamp(d.sack.x, 0, W - 1), y: clamp(d.sack.y, 0, H - 1), v: num(d.sack.v, 0, 1e15) } : null;
      this.scarf = DH.SCARVES.some((s) => s.id === d.scarf) ? d.scarf : 'coral';
      this.oreLog = this.oreLog.map((_, i) => num(d.oreLog && d.oreLog[i], 0, 1e12) | 0);
      this.rush = num(d.rush, 0, 1);
      this.pages.forEach((i) => { const t = d.pageText && d.pageText[i]; this.pageText[i] = Array.isArray(t) && t.every((l) => typeof l === 'string') ? t.slice(0, 4) : DH.pageText(i, this.stats, this.loop); });
      if (d.gen === DH.GEN_VERSION && d.world) this.world.patch(d.world);
      else { // the ground was redesigned since this save: keep the shafts, bury the rest
        for (let y = 0; y < this.depots * LAYER; y++) if (this.world.get(CX, y) !== C.HATCH) this.world.set(CX, y, C.EMPTY);
        if (this.sack) this.coins += Math.round(this.sack.v); this.sack = null;
      }
      this.world.relicPos.forEach((p) => { if (p && this.relics.has(p.id) && this.world.get(p.x, p.y) === C.RELIC + p.id) this.world.set(p.x, p.y, C.EMPTY); });
      this.pages.forEach((i) => { const g = this.world.pagePos[i]; this.world.set(g.x, g.y, C.EMPTY); if (this.depots > i) this.openHatch(i + 1); });
      for (let x = 0; x < W; x++) this.world.set(x, H - 1, C.LAST); // closed at the very bottom: the last block is whole again
      this.events.length = 0;
      this.resetTrip();
      // closed mid-trip? The winch brought everything up.
      if (d.bag && typeof d.bag === 'object') for (const i in d.bag) { const n = num(d.bag[i], 0, 500) | 0; if (+i >= 0 && +i < 30 && n) { this.bag[+i] = n; this.bagN += n; } }
      this.dust = num(d.dust, 0, 1e15);
      if (this.bagN || this.dust || d.top > this.paidDepth) { this.trip.top = num(d.top, 0, H) | 0; this.arriveHome(); this.rescued = this.last; this.events.length = 0; }
      return this;
    }
  }

  DH.Game = Game;
})(typeof globalThis !== 'undefined' ? globalThis : this);
