/* The rules, without a page. node --test "heros-bloodline/test/*.test.js" */
const { test } = require('node:test'), assert = require('node:assert/strict'), { Bot, HB } = require('./bot.js'); require('../js/faces.js'); require('../js/beasts.js'); require('../js/scenes.js');
const { Game } = HB, fresh = (o) => { const g = new Game({ now: () => 1 }); g.begin(Object.assign({ seed: 5 }, o)); return g; }, copy = (g) => Game.load(JSON.parse(JSON.stringify(g.s)));
const toFight = (g) => { g.setOut(0); for (let i = 0; i < 40 && g.s.phase !== 'fight'; i++) { while (g.s.queue.length) g.choose(0, 0, 0); if (g.s.phase !== 'fight') g.pick(0, { who: 0, do: 'rest', choose: 1, leave: 1 }); } assert.equal(g.s.phase, 'fight'); return g; };

test('every name used in the data exists', () => {
  assert.equal(HB.REGIONS.length, 10); assert.equal(HB.TRUTHS.length, 10); for (const r of HB.REGIONS) { assert.ok(HB.scene(r.id).includes('<svg')); for (const f of [...r.foes, r.boss]) assert.ok(HB.FOE[f.id] && HB.beast(f.look, {}).includes('<svg'), f.id); }
  for (const list of [HB.TRAITS, HB.LESSONS, HB.VIRTUES]) for (const t of list) { const said = HB.say(t.fx); assert.ok(said.length, t.id); assert.ok(!said.join().match(/undefined|NaN/), t.id + said); } for (const g of HB.GEAR) assert.ok(!HB.say(HB.gearFx({ id: g.id, lv: 3 })).join().match(/undefined|NaN/), g.id);
  const all = JSON.stringify(HB.REGIONS) + JSON.stringify(HB.EVENTS) + JSON.stringify(HB.TRUTHS) + JSON.stringify(HB.ENDS); assert.ok(!/—|–/.test(all), 'dash in the text');
});
test('matching dice count for more, and crowns join the biggest group', () => {
  const g = toFight(fresh()), T = (...a) => g.tally(a.map(([t, n]) => ({ t, n })), 0, {}); assert.equal(T(['s', 2], ['s', 2], ['x', 0], ['d', 1], ['d', 1]).mul.s, 1); const three = T(['s', 2], ['s', 2], ['s', 2], ['d', 1], ['d', 1]); assert.equal(three.mul.s, 1.5); assert.equal(T(['s', 2], ['s', 2], ['w', 3], ['d', 1], ['x', 0]).num.s, 3); assert.equal(T(['s', 2], ['s', 2], ['s', 2], ['s', 2], ['w', 2]).mul.s, 3); const many = T(['s', 2], ['w', 1], ['w', 9], ['w', 5], ['w', 2]); assert.equal(many.num.s, 3, 'only two crowns count'); assert.equal(many.s, Math.round(16 * 1.5));
});
test('kept dice do not move, and rerolls run out', () => {
  const g = toFight(fresh()), f = g.s.fight; g.lock(0); g.lock(3); const at = [f.dice[0].i, f.dice[3].i]; let n = 0; while (g.reroll()) { n++; assert.deepEqual([f.dice[0].i, f.dice[3].i], at); } assert.ok(n >= 1 && n <= 4); assert.equal(f.rr, 0);
});
test('closing the game never changes what happens next', () => {
  const g = toFight(fresh()), a = copy(g), b = copy(g); for (const q of [a, b]) { q.reroll(); q.strike(); } assert.deepEqual(a.s, b.s); a.reroll(); a.strike(); const c = copy(b); c.reroll(); c.strike(); assert.deepEqual(a.s, c.s);
});
test('going home alive leaves two marks, dying one, and the family dice carry on', () => {
  const g = fresh(); g.setOut(0); g.s.road.step = g.s.hero.step = 5; g.s.queue = []; assert.ok(g.retire()); const marks = g.s.queue[0]; assert.equal(marks.kind, 'mark'); assert.equal(marks.left, 2); g.choose(0, 1, 2); assert.equal(g.s.dice[1][2].by, g.s.line[0].name); const dice = JSON.stringify(g.s.dice[1][2]); while (g.s.queue.length) g.choose(-1); assert.equal(g.s.phase, 'heirs'); g.inherit(0); assert.equal(g.s.gen, 2); assert.equal(JSON.stringify(g.s.dice[1][2]), dice);
});
test('a killer keeps a grudge and a thing, and it can be won back', () => { let seen = 0, back = 0; for (const k of [3, 4]) { const b = new Bot(k); for (let i = 0; i < 30; i++) { b.life(); if (b.g.s.nem.some((n) => n.gear)) seen++; } back += b.g.s.n.grudge; } assert.ok(seen > 0 && back > 0, seen + ' ' + back); });
test('killing the boss that took an heirloom gives it back', () => {
  const g = fresh(); toFight(g); const f = g.s.fight; f.type = 'boss'; f.foes = [Object.assign(f.foes[0], { id: HB.REGIONS[0].boss.id, hp: 1, max: 9, up: 0 })]; f.target = 0; g.s.nem.push({ foe: f.foes[0].id, name: 'Old', by: 'Gran', gen: 1, region: 0, wins: 0, boss: 1, gear: { id: 'pin', lv: 20, gens: 1 } }); g.s.hero.hp = 1e6; for (let i = 0; i < 20 && g.s.phase === 'fight'; i++) g.strike(); assert.equal(g.s.phase, 'legacy'); const q = g.s.queue.find((z) => z.back); assert.equal(q.back, 'Gran'); while (g.s.queue.length) g.choose(g.s.queue[0].back ? 0 : g.s.queue[0].kind === 'virtue' ? 0 : -1); g.inherit(0); assert.ok(g.s.hero.gear.hand.lv >= 23);
});
test('ancestors, house rules, events about the family, harder winters', () => {
  const g = fresh(); g.s.dice[0].forEach((f) => { f.g = 1; f.by = 'Gran'; }); toFight(g); const before = g.tally(); assert.equal(g.calls(), 1); assert.equal(g.call(1), false, 'only carved faces can be called on'); const f = g.face(0); assert.ok(g.call(0)); const after = g.tally(); if (f.t !== 'x' && f.t !== 'w') assert.equal(after.num[f.t], before.num[f.t] + 1); assert.equal(g.calls(), 0); assert.equal(g.call(0), false); assert.equal(g.lock(0), false); g.strike(); assert.equal(g.calls(), 0);
  const b = new Bot(5); while (b.g.s.gen < 10) { b.life(); if (b.g.s.phase === 'heirs' && b.g.s.gen === 9) b.g.inherit(0); } const s = b.g.s; assert.equal(s.queue.find((q) => q.kind === 'rule').opts.length, 3); while (s.queue.length) b.g.choose(0); assert.equal(Object.keys(s.rules).length, 1); assert.ok(Game.load(JSON.parse(JSON.stringify(s)))); s.rules.nonsense = 1; assert.throws(() => Game.load(JSON.parse(JSON.stringify(s)))); delete s.rules.nonsense;
  const met = new Set(); s.hero.region = 9; for (let i = 0; i < 900; i++) { const c = b.g.event(), e = HB.EVENTS.find((q) => q.id === c.id); met.add(c.id); if (e.kin) assert.ok(c.kin && c.rel); else assert.ok(!/\{(kin|rel)\}/.test(JSON.stringify(e)), e.id + ' names somebody it does not have'); } assert.equal(met.size, HB.EVENTS.length); const first = fresh(); first.s.hero.region = 0; for (let i = 0; i < 80; i++) { const c = first.event(), e = HB.EVENTS.find((q) => q.id === c.id); assert.ok(!e.kin && !e.min); }
  for (const r of HB.RULES) assert.ok(HB.say(r.fx).every((x) => x && !/NaN|undefined/.test(x)));
  for (let w = 1; w <= 6; w++) { const q = new Bot(w, { tries: 2, begin: { winter: w } }); for (let i = 0; i < 6; i++) q.life(); assert.ok(q.g.s.line.length === 6); }
});
test('the forecast is what then happens, and looking never changes anything', () => {
  let n = 0, dead = 0, won = 0, rot = 0; for (const seed of [1, 2, 3, 4]) { const b = new Bot(seed, { tries: 2 }), g = b.g, st = g.stats; g.stats = function (h) { const m = st.call(g, h); m.dodge = 0; return m; }; const old = g.strike.bind(g); g.strike = () => { const was = JSON.stringify(g.s), f = g.forecast(); assert.equal(JSON.stringify(g.s), was); const hp = g.s.hero.hp, ev = old(), sum = (e) => ev.filter((q) => q.e === e).reduce((x, q) => x + q.n, 0); assert.equal(f.lost, sum('hurt') + sum('rotted')); assert.equal(f.won, ev.some((q) => q.e === 'won')); assert.equal(f.dead, ev.some((q) => q.e === 'dead')); assert.deepEqual(f.falls, ev.filter((q) => q.e === 'fall').map((q) => q.foe)); n++; dead += f.dead; won += f.won; rot += f.rot > 0; return ev; }; for (let i = 0; i < 9; i++) b.life(); }
  assert.ok(n > 300 && dead && won && rot);
});
test('there is always a way on that costs no gold', () => { const g = fresh(); g.s.hero.region = 5; for (const e of HB.EVENTS) assert.ok(e.a.some((a) => !g.price(a.fx)), e.id); });
test('a market is a stop like any other, and rare carvings count as two', () => {
  const g = fresh(); g.setOut(0); const s = g.s; s.gold = 9999; s.hero.step = 5; s.road.cards = [{ type: 'fight', foes: ['wolf'], prize: 'gold' }, { type: 'market', wares: g.wares() }]; assert.ok(g.pick(1, { buy: 3 })); assert.equal(g.pick(0), null, 'shopped and fought at one stop'); assert.ok(g.pick(1, { leave: 1 })); assert.equal(s.hero.step, 6);
  s.queue = [{ kind: 'forge', opts: [{ t: 's', n: 5, x: 2 }] }]; g.choose(0, 0, 0); assert.equal(s.hero.dice[0][0].x, 2); assert.equal(copy(g).s.hero.dice[0][0].x, 2); g.startFight({ type: 'fight', foes: ['wolf'] }); assert.equal(g.tally([{ t: 's', n: 5, x: 2 }, { t: 's', n: 2 }], 0, {}).num.s, 3);
});
test('a family can be finished by going on, whichever way it ends', () => {
  for (const [seed, end] of [[2, 'chair'], [3, 'door']]) { const b = new Bot(seed, { fightOn: end === 'door', tries: 4 }).run(90), s = b.g.s; assert.ok(s.won, 'no ending for ' + seed); assert.equal(s.phase, 'end'); assert.ok(s.gen >= 40 && s.gen <= 80, String(s.gen)); if (end === 'door') assert.equal(s.end, 'door'); const g = copy(b.g); g.carryOn(); assert.notEqual(g.s.phase, 'end'); }
});
test('broken or foreign saves are refused, not half read', () => { for (const d of [null, {}, { v: 1 }, { v: 99 }, [], 'x', Object.assign(JSON.parse(JSON.stringify(fresh().s)), { dice: 3 }), Object.assign(JSON.parse(JSON.stringify(fresh().s)), { colour: 99 }), Object.assign(JSON.parse(JSON.stringify(fresh().s)), { virtues: { constructor: 1 } })]) assert.throws(() => Game.load(d)); });
test('pressing the wrong thing at the wrong time does nothing', () => {
  const g = fresh(), same = (f) => { const a = JSON.stringify(g.s); f(); assert.equal(JSON.stringify(g.s), a, String(f)); }; same(() => g.lock(0)); same(() => g.reroll()); same(() => g.strike()); same(() => g.setOut(4)); same(() => g.setOut(10)); same(() => g.inherit(0)); same(() => g.retire()); same(() => g.buy('hearth')); same(() => g.ask()); same(() => g.pick(0)); toFight(g); same(() => g.setOut(0)); same(() => g.lock(99)); same(() => g.aim(9)); same(() => g.retire());
});
