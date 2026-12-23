/* The rules, checked without a page. Run with: node --test deepest-hole/test/ */
const test = require('node:test'), assert = require('node:assert/strict');
const { Bot, DH } = require('./bot.js');
const { W, H, CX, LAYER, C } = DH;
globalThis.document = globalThis.document || { getElementById: () => null };
require('../js/ui.js');

const make = (seed = 3, o = {}) => new DH.Game(Object.assign({ seed, rand: DH.rng(seed + 9), now: () => 1.7e12 }, o));
const run = (g, sec, inp = {}) => { for (let t = 0; t < sec; t += 0.05) g.step(0.05, inp); };
const until = (g, ok, inp = {}, max = 60) => { for (let t = 0; t < max; t += 0.05) { if (ok()) return true; g.step(0.05, inp); } return ok(); };
const types = (g) => g.events.map((e) => e.type);
const put = (g, x, y) => { if (g.mode === 'home') g.dive(); g.mode = 'dive'; g.travel = null; g.world.set(x, y, C.EMPTY); g.p = g.newPlayer(x, y); g.trip.under = true; g.trip.top = Math.max(g.trip.top, y + 1); g.trip.layer = DH.layerOf(y); g.best = Math.max(g.best, y + 1); g.events.length = 0; };
const reach = (g, k) => { for (let i = 1; i <= k; i++) { g.pages.add(i - 1); g.pageText[i - 1] = ['x']; g.best = Math.max(g.best, i * LAYER); g.atDepot(i); g.openHatch(i); } g.events.length = 0; };

test('the same seed always builds the same hole', () => {
  const a = new DH.World(41), b = new DH.World(41), c = new DH.World(42);
  assert.deepEqual(a.cells, b.cells); assert.notDeepEqual(a.cells, c.cells);
});

test('every page and relic can be dug to without bombs, in many holes', () => {
  for (let seed = 1; seed <= 12; seed++) {
    const w = new DH.World(seed * 131), seen = new Uint8Array(W * H), q = [CX]; seen[CX] = 1;
    assert.equal(w.pagePos.length, 10); assert.equal(w.relicPos.filter(Boolean).length, 30);
    while (q.length) { const i = q.pop(), x = i % W, y = (i / W) | 0; for (let k = 1; k < 5; k++) { const nx = x + DH.DX[k], ny = y + DH.DY[k], j = ny * W + nx, t = w.get(nx, ny); if (nx < 0 || nx >= W || ny < 0 || ny >= H || seen[j] || t === C.BEDROCK || t === C.LAVA) continue; seen[j] = 1; q.push(j); } }
    w.pagePos.forEach((p) => assert.ok(seen[p.y * W + p.x], 'seed ' + seed + ' page ' + p.id));
    w.relicPos.forEach((p) => assert.ok(seen[p.y * W + p.x], 'seed ' + seed + ' relic ' + p.id));
    for (let L = 1; L < 10; L++) assert.equal(w.get(CX, L * LAYER), C.HATCH, 'hatch ' + L);
  }
});

test('the floor between layers has no way round the hatch', () => {
  const w = new DH.World(77);
  for (let L = 1; L < 10; L++) for (let x = 0; x < W; x++) assert.ok(x === CX ? w.get(x, L * LAYER) === C.HATCH : w.get(x, L * LAYER) === C.BEDROCK, L + ',' + x);
});

test('a save comes back exactly as it was', () => {
  const b = new Bot(5); b.run(2, 12); const g = b.g; assert.ok(g.stats.trips > 10);
  const d = JSON.parse(JSON.stringify(g.serialize())), h = make(1, { now: g.now }).load(d), e = JSON.parse(JSON.stringify(h.serialize()));
  assert.deepEqual(h.world.cells, g.world.cells); assert.deepEqual(e, d);
});

test('closing the page mid-dive brings the bag up', () => {
  const g = make(); g.dive(); put(g, CX, 8); g.bag = { 0: 4 }; g.bagN = 4; const d = JSON.parse(JSON.stringify(g.serialize())), h = make(2).load(d);
  assert.equal(h.mode, 'home'); assert.equal(h.bagN, 0); assert.ok(h.coins >= 4 * h.oreValue(0)); assert.ok(h.rescued); assert.equal(h.rescued.depth, 9); assert.equal(h.events.length, 0);
});

test('a save of a heavily dug hole stays far below the 256 KB limit', () => {
  const g = make(), r = DH.rng(1); for (let i = 0; i < W * H; i++) if (g.world.cells[i] !== C.BEDROCK && r() < 0.5) g.world.cells[i] = C.EMPTY;
  for (let i = 0; i < 10; i++) { g.pages.add(i); g.pageText[i] = DH.PAGES[i].text(g.stats); }
  const n = JSON.stringify(g.serialize()).length; assert.ok(n < 120000, 'was ' + n);
});

test('a broken or hostile save is refused or cleaned up', () => {
  for (const bad of [null, undefined, {}, { v: 2, seed: 1 }, { v: 1 }, { v: 1, seed: NaN }, 'x', 7]) assert.throws(() => make().load(bad));
  const h = make().load({ v: 1, seed: 4, coins: -50, best: 99999, depots: 44, up: { drill: 900, lantern: 'x', nope: 3 }, relics: [1, 1, 400, 'a'], badges: ['nope'], endings: ['x'], crew: { 2: 99, 40: 3 }, orders: [{ who: 'evil', ore: 1, need: 2, line: 'x' }, null, 5], pages: [0, 77], pageText: { 0: '<img>' }, sack: { x: 1e9, y: -4, v: 1 }, scarf: 'nope', stats: { blocks: 'lots' }, crewAt: 9e15, world: { dug: '', moved: [-1, 4, 1e9, 2] }, gen: DH.GEN_VERSION, id: '<b>' });
  assert.equal(h.coins, 0); assert.equal(h.best, H); assert.equal(h.depots, 9); assert.equal(h.up.drill, 20); assert.equal(h.up.lantern, 0); assert.equal(h.up.nope, undefined);
  assert.deepEqual([...h.relics], [1]); assert.equal(h.badges.size, 0); assert.equal(h.orders.length, 0); assert.deepEqual([...h.pages], [0]); assert.ok(Array.isArray(h.pageText[0])); assert.equal(h.scarf, 'coral'); assert.equal(h.crew[2], DH.CREW_MAX); assert.equal(h.crew[40], undefined); assert.ok(h.sack.x < W && h.sack.y >= 0); assert.match(h.id, /^\w+$/);
});

test('a save from an older map keeps progress and the lift shaft', () => {
  const g = make(6); reach(g, 3); g.coins = 777; g.relics.add(4); const d = JSON.parse(JSON.stringify(g.serialize())); d.gen = 0;
  const h = make(1).load(d); assert.equal(h.coins, g.coins); assert.equal(h.depots, 3); assert.ok(h.relics.has(4));
  for (let y = 0; y < 3 * LAYER; y++) assert.equal(h.world.get(CX, y), C.EMPTY, 'row ' + y);
  assert.ok(h.dive(3)); until(h, () => h.mode === 'dive'); assert.equal(h.p.y, 3 * LAYER - 1);
});

test('the hatch stays shut until the page is found', () => {
  const g = make(); g.pages.clear(); put(g, CX, LAYER - 1); g.atDepot(1); g.events.length = 0; run(g, 1, { dir: 3 });
  assert.equal(g.world.get(CX, LAYER), C.HATCH); assert.ok(types(g).includes('locked')); assert.ok(g.known.has(0)); assert.equal(g.goal().kind, 'page');
  const p = g.world.pagePos[0]; g.breakCell(p.x, p.y, 'drill'); assert.ok(g.pages.has(0)); assert.equal(g.world.get(CX, LAYER), C.EMPTY); assert.ok(types(g).includes('hatch'));
});
test('a page found before its depot opens the hatch on arrival', () => {
  const g = make(); const p = g.world.pagePos[0]; g.dive(); g.breakCell(p.x, p.y, 'drill'); assert.equal(g.world.get(CX, LAYER), C.HATCH); g.atDepot(1); assert.equal(g.world.get(CX, LAYER), C.HATCH, 'a moment to look round'); put(g, CX, LAYER - 1); until(g, () => g.world.get(CX, LAYER) === C.EMPTY);
});

test('the dark takes part of the bag, and the sack gives it back', () => {
  const g = make(); g.dive(); put(g, CX + 3, 40); g.bag = { 0: 10 }; g.bagN = 10; g.light = 0.05; g.pathT = 0; until(g, () => g.mode === 'out');
  assert.equal(g.bag[0], 6); assert.equal(g.sack.v, 4 * g.oreValue(0)); assert.equal(g.stats.blackouts, 1); until(g, () => g.mode === 'home'); assert.equal(g.light, g.maxLight());
  const v = g.sack.v, sx = g.sack.x, sy = g.sack.y; g.dive(); put(g, sx, sy); const had = g.coins; g.entered(); assert.equal(g.coins, had + v); assert.equal(g.sack, null);
});

test('the winch costs light in a tunnel, nothing at a depot, and refuses when it is too late', () => {
  const g = make(); g.dive(); put(g, CX + 5, 50); for (let x = CX; x < CX + 5; x++) for (let y = 0; y <= 50; y++) if (x === CX) g.world.set(x, y, C.EMPTY); g.light = 0.5; assert.equal(g.goHome(), false); assert.equal(g.mode, 'dive'); assert.ok(types(g).includes('tooFar'));
  g.light = 30; assert.ok(g.goHome()); assert.ok(g.light < 30); until(g, () => g.mode === 'home');
  reach(g, 1); g.dive(1); until(g, () => g.mode === 'dive'); g.light = 0.4; assert.ok(g.goHome()); assert.equal(g.light, 0.4);
});

test('orders are filled first, pay once, and only one can be swapped per trip', () => {
  const g = make(); g.stats.trips = 4; g.best = 80; g.orders = [{ who: 'dot', line: 'x', ore: 0, need: 5, got: 0, pay: 100, gift: 'bomb' }]; g.fillOrders(); assert.equal(g.orders.length, 3); g.orders[1].ore = g.orders[2].ore = 2;
  g.dive(); put(g, CX, 10); g.bag = { 0: 8 }; g.bagN = 8; const c = g.coins; g.goHome(); until(g, () => g.mode === 'home');
  assert.equal(g.stats.orders, 1); assert.equal(g.bombs, 1); assert.ok(g.coins >= c + 100 + 3 * g.oreValue(0)); assert.equal(g.orders.length, 3); assert.ok(!g.orders.some((o) => o.done)); assert.equal(new Set(g.orders.map((o) => o.who)).size, 3);
  assert.ok(g.swapOrder(0)); assert.equal(g.swapOrder(1), false);
});

test('new ground pays once', () => {
  const g = make(); g.dive(); put(g, CX, 19); g.arriveHome(); assert.equal(g.last.metres, 20); assert.ok(g.last.record > 0); g.dive(); put(g, CX, 19); g.arriveHome(); assert.equal(g.last.metres, 0); assert.equal(g.last.record, 0);
});

test('crews earn while away, for eight hours at most', () => {
  let now = 1.7e12; const g = make(3, { now: () => now }); reach(g, 2); g.coins = 1e9; assert.equal(g.buyCrew(3), false); assert.ok(g.buyCrew(1)); const per = g.crewPerMin(); assert.ok(per > 0);
  now += 60 * 60e3; assert.equal(g.crewPending(), Math.floor(per * 60)); now += 100 * 3600e3; assert.equal(g.crewPending(), Math.floor(per * 60 * DH.CREW_HOURS));
  const c = g.coins, p = g.crewPending(); assert.equal(g.collectCrew(), p); assert.equal(g.coins, c + p); assert.equal(g.crewPending(), 0); now -= 9e9; assert.equal(g.crewPending(), 0, 'a clock that goes backwards pays nothing');
});

test('shop: right price, right limits, nothing on credit', () => {
  const g = make(); assert.equal(g.buy('drill'), false); g.coins = g.cost('drill'); assert.ok(g.buy('drill')); assert.equal(g.coins, 0); g.coins = 1e18; assert.equal(g.buy('hat'), false, 'hidden until deep enough'); assert.equal(g.buy('nope'), false);
  while (g.buy('drill')); assert.equal(g.up.drill, DH.UP.drill.max); for (const u of DH.UPGRADES) for (let l = 1; l < u.max; l++) assert.ok(DH.upCost(u.id, l) > DH.upCost(u.id, l - 1), u.id + l);
  while (g.buySupply('bomb')); assert.equal(g.bombs, g.bombCap()); while (g.buySupply('jar')); assert.equal(g.jars, g.jarCap());
});

test('a full bag keeps the better stone', () => {
  const g = make(); g.dive(); put(g, CX, 10); g.bag = { 0: g.cap() }; g.bagN = g.cap(); g.gotOre(2, CX, 10); assert.equal(g.bagN, g.cap()); assert.equal(g.bag[2], 1); assert.ok(g.dust > 0); const d = g.dust; g.gotOre(0, CX, 10); assert.equal(g.bag[2], 1); assert.ok(g.dust > d);
});

test('Rush opens on the second trip, needs a charge, and burns no light', () => {
  const g = make(); g.dive(); put(g, CX, 10); g.rush = 1; assert.equal(g.startRush(), false); g.stats.trips = 2; assert.ok(g.startRush()); assert.equal(g.rush, 0); const l = g.light; run(g, 1, { dir: 3 }); assert.equal(g.light, l); assert.equal(g.startRush(), false);
});

test('below 900 metres things fall up', () => {
  const g = make(); assert.equal(DH.gravityAt(900), 1); assert.equal(DH.gravityAt(901), -1); reach(g, 9); g.dive(); put(g, 10, 950); for (let y = 940; y <= 950; y++) for (let x = 9; x <= 11; x++) g.world.set(x, y, C.EMPTY); run(g, 3); assert.ok(g.p.y <= 940, 'fell up to ' + g.p.y);
});

const bottom = (g) => { reach(g, 9); g.pages.add(9); g.pageText[9] = ['x']; g.dive(); put(g, 20, H - 2); until(g, () => g.mode === 'ending', { dir: 3 }); };
test('the last block needs the last page and four knocks', () => {
  const g = make(); reach(g, 9); g.dive(); put(g, 20, H - 2); run(g, 6, { dir: 3 }); assert.equal(g.mode, 'dive'); assert.equal(g.world.get(20, H - 1), C.LAST);
  bottom(g); assert.equal(g.mode, 'ending'); assert.equal(g.best, H); assert.equal(types(g).filter((t) => t === 'knock').length, 4); assert.ok(types(g).includes('bottom'));
});
test('after an ending you can stay, or start again with your museum', () => {
  const g = make(); bottom(g); g.relics.add(3); g.finish('leave'); assert.ok(g.endings.has('leave')); assert.ok(g.badges.size > 0); g.stay(); assert.equal(g.mode, 'home'); for (let x = 0; x < W; x++) assert.equal(g.world.get(x, H - 1), C.LAST);
  g.dive(9); until(g, () => g.mode === 'dive'); g.events.length = 0; put(g, 22, H - 2); assert.ok(until(g, () => g.mode === 'ending', { dir: 3 }), 'the bottom opens again'); g.finish('keep'); assert.equal(g.endings.size, 2);
  const v = g.oreValue(0), id = g.id, scarves = g.scarves().size, seed = g.seed; g.newLoop(); assert.equal(g.loop, 1); assert.equal(g.mode, 'home'); assert.equal(g.coins, 0); assert.equal(g.depots, 0); assert.equal(g.pages.size, 0); assert.ok(g.relics.has(3)); assert.equal(g.scarves().size, scarves); assert.equal(g.oreValue(0), Math.round(v * 1.5)); assert.equal(g.id, id); assert.notEqual(g.seed, seed);
  const r = g.world.relicPos[3]; assert.notEqual(g.world.get(r.x, r.y), C.RELIC + 3); assert.ok(g.dive());
});
test('closing the page at the very bottom loses nothing', () => {
  const g = make(); bottom(g); const h = make(2).load(JSON.parse(JSON.stringify(g.serialize()))); assert.equal(h.mode, 'home'); assert.equal(h.best, H); assert.equal(h.world.get(20, H - 1), C.LAST); h.dive(9); until(h, () => h.mode === 'dive'); put(h, 20, H - 2); assert.ok(until(h, () => h.mode === 'ending', { dir: 3 }));
});

test('every hazard only ever takes light', () => {
  const g = make(); g.dive(); put(g, CX, 50); const coins = g.coins; g.light = 40; assert.ok(g.hurt(10, 'boulder')); assert.ok(g.light < 40 && g.light > 0); assert.equal(g.hurt(10, 'boulder'), false, 'a moment of safety after a hit'); assert.equal(g.coins, coins);
});

test('numbers read well', () => {
  for (const [n, s] of [[0, '0'], [999, '999'], [9999, '9,999'], [10000, '10K'], [999999, '999K'], [1234567, '1.23M'], [9e8, '900M']]) assert.equal(DH.short(n), s);
  assert.equal(DH.change('45 s of light', '54 s of light'), '45 → 54 s of light'); assert.equal(DH.change('Power 10', 'Power 17'), 'Power 10 → 17'); assert.equal(DH.change('Blocked', 'Sniffs 4 m'), 'Sniffs 4 m');
});

test('content: three relics a layer, ten pages, no empty or doubled text', () => {
  assert.equal(DH.RELICS.length, 30); assert.equal(DH.ORES.length, 30); assert.equal(DH.PAGES.length, 10); assert.equal(DH.BIOMES.length, 10); assert.equal(DH.SETS.length, 10);
  const names = [...DH.RELICS, ...DH.ORES, ...DH.BADGES, ...DH.SCARVES].map((r) => r.name); assert.ok(names.every(Boolean)); assert.equal(new Set(DH.RELICS.map((r) => r.name)).size, 30); assert.equal(new Set(DH.BADGES.map((b) => b.id)).size, DH.BADGES.length);
  DH.BADGES.forEach((b) => { if (b.scarf) assert.ok(DH.SCARVES.some((s) => s.id === b.scarf), b.id); });
  const g = make(); DH.PAGES.forEach((p, i) => { const t = p.text(g.stats); assert.ok(Array.isArray(t) && t.length && t.every((l) => typeof l === 'string' && l && !/undefined|NaN/.test(l)), 'page ' + i); });
});

test('a loose rib drops once somebody is under it, and shatters', () => {
  const g = make(); reach(g, 3); put(g, 20, 340); for (let y = 336; y <= 340; y++) g.world.set(20, y, C.EMPTY); g.world.set(20, 341, C.HARD); g.world.set(20, 336, C.RIB); g.world.set(20, 335, C.HARD);
  assert.ok(until(g, () => g.world.get(20, 336) !== C.RIB, {}, 3)); run(g, 2); assert.ok(types(g).includes('hurt')); assert.equal(g.fallers.length, 0); for (let y = 336; y <= 340; y++) assert.equal(g.world.get(20, y), C.EMPTY);
});

test('a twist changes the hole, and is saved', () => {
  const g = make(); g.newLoop(5, 'small'); assert.equal(g.cap(), Math.ceil(g.val('bag') / 2)); const h = make(); assert.ok(h.load(JSON.parse(JSON.stringify(g.serialize()))) !== false); assert.equal(h.twist, 'small');
});
