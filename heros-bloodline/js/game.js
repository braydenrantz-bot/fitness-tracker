/* Hero's Bloodline: the rules. The whole game is one plain object, `s`, that can be saved at any moment.
   Every action changes `s` and returns a list of things that happened, for the page to show. No page code in here. */
(function (root) {
  'use strict';
  const HB = root.HB, { FOE, REGIONS, TR, LS, VT, GR, HL, GENE, LAST, STEPS } = HB;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), R = Math.round;
  /* All the balance numbers in one place */
  const K = (HB.K = { hp: 46, hpGen: 3.1, foeHp: 30, foeAtk: 7.5, hard: [1, 2.5, 4.6, 7.4, 11.4, 18, 28, 37, 44, 52, 56], soft: 0.66, step: 0.12, gold: 9, goldUp: 1.42, heal: 0.14, camp: 0.45, scout: 0.07 });
  HB.K0 = Object.assign({}, K);
  /* How big a freshly carved face is, by place */
  const SIZE = { s: [3.4, 1.55], b: [3.2, 1.45], d: [3.6, 1.55], h: [3, 1.2], f: [1.6, 0.68], w: [1.6, 1.25], c: [5, 5] };

  /* How much tougher each place is than the first. Half steps are allowed */
  const hard = (r) => { r = clamp(r, 0, 10); const i = Math.min(9, Math.floor(r)), a = K.hard; return a[i] * Math.pow(a[i + 1] / a[i], r - i); };

  /* A side of a die. x: counts as two alike */
  const cut = (v) => (v.x ? { t: v.t, n: v.n, x: 2 } : { t: v.t, n: v.n });
  HB.huge = (e) => 'Huge ' + (e.kind || e.name).toLowerCase();

  class Game {
    constructor(o = {}) { this.now = o.now || (() => Date.now()); this.s = o.s || null; }

    /* ---------- Chance: one number in the save, so reloading never changes what comes next ---------- */
    rnd() { const s = this.s; s.r = (s.r + 0x6d2b79f5) | 0; let t = Math.imul(s.r ^ (s.r >>> 15), 1 | s.r); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
    int(a, b) { return a + Math.floor(this.rnd() * (b - a + 1)); }
    one(list) { return list[Math.floor(this.rnd() * list.length)]; }
    some(list, n) { const a = list.slice(), out = []; while (out.length < n && a.length) out.push(a.splice(Math.floor(this.rnd() * a.length), 1)[0]); return out; }

    /* ---------- Starting a family ---------- */
    begin(o = {}) {
      const seed = (o.seed === undefined ? Math.floor(Math.random() * 2 ** 31) : o.seed) | 0, past = o.past || { wins: 0, ends: [], songs: [], lines: 0 }, origin = HB.ORIGINS.find((q) => q.id === o.origin) || HB.ORIGINS[0];
      const s = (this.s = { v: HB.VERSION, id: 'l' + Math.abs(seed).toString(36) + this.now().toString(36), r: seed, t: 0, at: this.now(), acts: 0, house: String(o.house || 'Thornwick').slice(0, 16), colour: clamp(o.colour | 0, 0, HB.COLOURS.length - 1), crest: clamp(o.crest | 0, 0, HB.CRESTS.length - 1), origin: origin.id, winter: clamp(o.winter | 0, 0, 9),
        gen: 1, gold: 0, renown: 0, rank: 0, virtues: {}, hall: {}, dice: origin.dice.map((d) => d.map((f) => ({ t: f.t, n: f.n }))), freed: 0, fell: new Array(11).fill(0), know: new Array(11).fill(0), carver: 0, nem: [], line: [], seen: {}, songs: past.songs.slice(), ends: past.ends.slice(), wins: past.wins, lines: past.lines,
        n: { wed: 0, retired: 0, died: 0, grudge: 0, best: 0, hit: 0, trait3: 0, good4: 0, carry: 0, whisker: 0, chair: 0, foes: 0, rolls: 0 }, tips: {}, phase: 'hall', queue: [], heirs: [], hero: null, fight: null, road: null, won: null });
      const good = this.some(HB.TRAITS.filter((t) => !t.bad && !t.rare), 2), traits = { [good[0].id]: 1 }; if (this.rnd() < 0.5) traits[good[1].id] = 1;
      s.hero = this.person(o.name || this.one(HB.NAMES), this.look(), traits, { hand: { id: 'pin', lv: 1, gens: 0 } });
      return s;
    }
    look() { const l = {}; for (const k in GENE) l[k] = this.int(0, GENE[k] - 1); return l; }
    mixLook(a, b) { const l = {}; for (const k in GENE) l[k] = this.rnd() < 0.05 ? this.int(0, GENE[k] - 1) : (this.rnd() < 0.5 ? a : b)[k]; return l; }
    newName() { const used = new Set(this.s.line.slice(-60).map((h) => h.name)); if (this.s.hero) used.add(this.s.hero.name); const free = HB.NAMES.filter((n) => !used.has(n)); return this.one(free.length ? free : HB.NAMES); }
    person(name, look, traits, gear) { return { name, look, traits, gear: gear || {}, gen: this.s.gen, lessons: {}, dice: null, hp: 0, more: 0, age: 18, step: 0, region: -1, mate: null, wedAt: 0, carved: [], revs: 0, won: 0, earned: 0, renown: 0, redraw: 0 }; }

    /* ---------- Adding up what a hero can do ---------- */
    stats(h = this.s.hero) {
      const s = this.s, m = {}, add = (fx, k = 1) => { for (const q in fx) m[q] = (m[q] || 0) + fx[q] * k; };
      for (const id in h.traits) add(TR[id].fx, h.traits[id]);
      const deep = 1 + Math.max(0, h.region) * 0.7; for (const id in h.lessons) add(LS[id].fx, h.lessons[id] * (LS[id].scale ? deep : 1));
      for (const id in s.virtues) add(VT[id].fx, s.virtues[id]);
      for (const id in s.hall) add(HL[id].per, s.hall[id]);
      for (const k in h.gear) if (h.gear[k]) add(HB.gearFx(h.gear[k]));
      for (const id in s.rules) add(HB.RU[id].fx);
      add({ all: 0.02, big: 0.03 }, Math.min(25, s.n.grudge)); if (s.winter >= 5) add({ camp: -0.33 });
      return m;
    }
    maxHp(h = this.s.hero, m = this.stats(h)) { return Math.max(10, R((K.hp + (Math.min(h.gen, 60) - 1) * K.hpGen + this.s.freed * 4) * Math.max(0.3, 1 + (m.hp || 0) + h.more))); }
    rerolls(m = this.stats()) { return Math.max(1, 2 + (m.rr || 0)); }
    faceSize(t, r) { const q = SIZE[t]; return q ? Math.max(1, R(q[0] + q[1] * r)) : 0; }

    /* ---------- The house ---------- */
    buy(id) { const s = this.s, h = HL[id], l = s.hall[id] || 0; if (!h || l >= h.max || s.phase !== 'hall') return false; const c = HB.hallCost(id, l); if (s.gold < c) return false; s.gold -= c; s.hall[id] = l + 1; if (id === 'box') s.dice.push(HB.EXTRA_DICE[l].map((f) => ({ t: f.t, n: f.n + (l ? 0 : Math.floor(s.freed * 0.8)) }))); this.songs(); return true; }
    canRoad() { const s = this.s; return s.gen !== LAST || !!s.won; }
    canDoor() { const s = this.s; return s.won !== 'chair' && s.won !== 'new' && (s.gen >= LAST || s.freed >= 10); }
    setOut(region) {
      const s = this.s, h = s.hero; if (s.phase !== 'hall') return false;
      const door = region === 10; if (door ? !this.canDoor() : !this.canRoad() || region > Math.min(9, s.freed)) return false;
      h.region = region; h.dice = s.dice.map((d) => d.map((f) => Object.assign({}, f))); h.step = 0; h.hp = this.maxHp(h); h.redraw = 1 + (s.hall.desk || 0); s.queue = []; s.road = { cards: [], met: false, door };
      const lv = Object.values(h.traits); if (lv.some((l) => l >= 3)) s.n.trait3++; if (Object.keys(h.traits).filter((t) => !TR[t].bad).length >= 4) s.n.good4++;
      const free = (s.hall.pack || 0) + (door ? 4 : 0), kinds = ['lesson', 'forge', 'gear']; for (let i = 0; i < free; i++) this.give(kinds[i % 3], { plus: door ? 2 : 0, from: door ? 'Before the knock' : 'From the pantry' }); for (let i = 0; i < (this.stats().les || 0); i++) this.give('lesson', { from: 'Nobody leaves without a lesson' });
      s.phase = 'road'; if (door) s.road.cards = [{ type: 'guest', foes: ['guest'] }]; else this.nextStep(); this.songs(); return true;
    }

    /* ---------- The road: ten stops, three ways on from most of them ---------- */
    nextStep() {
      const s = this.s, h = s.hero, r = h.region, road = s.road; h.step++; h.age = 18 + (h.step - 1) * 4;
      if (h.step > STEPS) return this.retire(true);
      if (h.step === STEPS) { road.cards = [{ type: 'boss', foes: [REGIONS[r].boss.id] }]; return; }
      if (h.step === 4 && !h.mate) { road.cards = [{ type: 'feast', suitors: this.suitors() }]; return; }
      const prizes = this.some(['lesson', 'lesson', 'forge', 'forge', 'gear', 'gold', 'max'], 4), fight = (k) => ({ type: 'fight', foes: this.pack(r, h.step), prize: prizes[k] });
      const cards = [fight(0)], other = () => { let c = fight(1); for (let k = 0; k < 6 && c.foes.slice().sort().join() === cards[0].foes.slice().sort().join(); k++) c = fight(1); return c; }, champ = () => ({ type: 'elite', foes: [this.rnd() < 0.5 ? REGIONS[r].elite.id : this.one(REGIONS[r].foes).id], prize: this.one(['lesson', 'forge', 'gear']) }); if (h.step === 1) cards.push(other()); else {
        const pool = [() => this.event(), () => this.event(), other, other]; if (h.step > 1) pool.push(champ, champ);
        if (h.step > 2) pool.push(() => ({ type: 'camp' }), () => ({ type: 'camp' }), () => ({ type: 'market', wares: this.wares() }));
        const got = new Set(); for (const make of this.some(pool, pool.length)) { const c = make(), key = c.type + (c.prize || ''); if (got.has(c.type === 'fight' ? key : c.type)) continue; got.add(c.type === 'fight' ? key : c.type); cards.push(c); if (cards.length === 3) break; }
        if (h.step === 9 && s.winter < 2 && !cards.some((c) => c.type === 'camp')) cards[2] = { type: 'camp' }; // always a fire before the last stop
      }
      const foe = s.nem.map((n, i) => i).filter((i) => !s.nem[i].boss && s.nem[i].region <= r);
      if (!road.met && foe.length && h.step >= 6 && h.step < 9) { road.met = true; const i = this.one(foe); cards[Math.min(2, cards.length)] = { type: 'grudge', nem: i, foes: [s.nem[i].foe] }; }
      road.cards = cards;
    }
    event() { // some need a place, some need somebody on the wall to be about
      const s = this.s, r = s.hero.region, was = s.told || (s.told = []), wall = s.line.slice(-24), who = { any: wall, fell: wall.filter((l) => l.fate.how === 'fell'), retired: wall.filter((l) => l.fate.how !== 'fell') }, ok = (q, fresh) => (q.min || 0) <= r && !(q.before && s.won) && (!q.kin || who[q.kin].length) && !(fresh && was.includes(q.id));
      let list = HB.EVENTS.filter((q) => ok(q, 1)); if (list.length < 3) { was.splice(0, was.length - 4); list = HB.EVENTS.filter((q) => ok(q, 1)); } const e = this.one(list), c = { type: 'event', id: e.id }; was.push(e.id); if (e.kin) { const l = this.one(who[e.kin]); const own = s.hero.kid && s.line.every((z) => z.gen <= l.gen || z.kid), ago = s.gen - l.gen; c.kin = l.name; c.rel = own ? HB.REL(ago) : ago === 1 ? 'cousin' : 'ancestor'; } return c;
    }
    pack(r, step) { const f = REGIONS[r].foes, q = this.rnd(), n = step < 2 ? 1 : step < 5 ? (q < 0.5 ? 1 : 2) : q < 0.35 ? 1 : q < 0.78 ? 2 : 3; return Array.from({ length: n }, () => this.one(f).id); }
    wares() { const r = this.s.hero.region, p = K.gold * Math.pow(K.goldUp, r); return [{ kind: 'gear', cost: R(p * 3.2) }, { kind: 'forge', cost: R(p * 2.6) }, { kind: 'lesson', cost: R(p * 2.6) }, { kind: 'heal', cost: R(p * 1.2) }]; }
    suitors() {
      const s = this.s, m = this.stats(), n = 3 + Math.min(2, m.suit || 0) - (s.winter >= 3 ? 1 : 0), out = []; let k = 0;
      while (out.length < n && k++ < 40) {
        const name = this.newName(); if (out.some((q) => q.name === name)) continue; const traits = {}, count = 1 + (this.rnd() < 0.55 + s.rank * 0.03 ? 1 : 0) + (this.rnd() < 0.12 + s.rank * 0.02 ? 1 : 0);
        for (let i = 0; i < count; i++) { const t = this.rollTrait(i === 0 ? 0 : 0.4); traits[t.id] = Math.min(t.max, 1 + (this.rnd() < 0.05 + s.gen * 0.006 ? 1 : 0)); }
        const g = this.rnd(); out.push({ name, look: this.look(), traits, gift: g < 0.45 ? { gold: R(K.gold * Math.pow(K.goldUp, s.hero.region) * (1.5 + this.rnd() * 2)) } : g < 0.75 ? { gear: this.newGear(s.hero.region) } : { renown: 10 + s.hero.region * 8 } });
      }
      return out;
    }
    rollTrait(bad) { const t = this.rnd() < bad ? HB.TRAITS.filter((q) => q.bad) : HB.TRAITS.filter((q) => !q.bad && (!q.rare || this.rnd() < 0.25)); return this.one(t); }
    newGear(r, plus = 0, slot) { const had = Object.values(this.s.hero ? this.s.hero.gear : {}).filter(Boolean), base = Math.max(r * 3, had.length ? Math.max(...had.map((g) => g.lv)) - 3 : 0); const g = this.one(HB.GEAR.filter((q) => (!slot || q.slot === slot) && (!q.rare || this.rnd() < 0.3 + plus * 0.15))); return { id: g.id, lv: base + this.int(1, 3) + plus, gens: 0 }; }

    /* Take one of the ways on */
    pick(i, o = {}) {
      const s = this.s, h = s.hero, c = s.road && s.road.cards[i]; if (!c || s.phase !== 'road' || s.queue.length || s.road.cards.some((q) => q.open && q !== c)) return null;
      switch (c.type) {
        case 'fight': case 'elite': case 'boss': case 'grudge': case 'guest': this.startFight(c); return [];
        case 'feast': { const q = c.suitors[o.who]; if (q) this.wed(q); this.nextStep(); return []; }
        case 'camp': if (o.do === 'rest') this.heal(K.camp * (1 + (this.stats().camp || 0))); else this.give(o.do === 'forge' ? 'forge' : 'lesson'); this.nextStep(); return [];
        case 'market': { if (o.leave) { this.nextStep(); return []; } const w = c.wares[o.buy]; if (!w || w.sold || s.gold < w.cost) return null; s.gold -= w.cost; w.sold = true; c.open = 1; if (w.kind === 'heal') this.heal(0.4); else this.give(w.kind, { plus: 1 }); return []; }
        case 'event': { const e = HB.EVENTS.find((q) => q.id === c.id), a = e && e.a[o.choose]; if (!a || this.price(a.fx) > s.gold) return null; const out = []; let brawl = null; for (const fx of a.fx) brawl = this.happen(fx, out) || brawl; if (brawl) { this.startFight(brawl); return out; } if (h.hp <= 0) h.hp = 1; this.nextStep(); return out; }
      }
      return null;
    }
    /* What a choice costs up front, in gold */
    price(fx) { return R(fx.reduce((n, f) => n + (f.gold < 0 ? -f.gold : 0), 0) * K.gold * Math.pow(K.goldUp, Math.max(0, this.s.hero.region)) * 2.2); }
    happen(fx, out) { // one result of a choice on the road
      const s = this.s, h = s.hero, unit = K.gold * Math.pow(K.goldUp, h.region) * 2.2;
      if (fx.luck) return this.happen(fx.luck[this.rnd() < 0.55 ? 0 : 1], out);
      if (fx.gold) { const v = fx.gold > 0 ? this.earn(unit * fx.gold) : -Math.min(s.gold, R(-unit * fx.gold)); if (v < 0) s.gold += v; if (v) out.push(['gold', v]); }
      if (fx.hp) { const v = -Math.min(h.hp - 1, R(this.maxHp() * -fx.hp)); h.hp += v; if (v) out.push(['hp', v]); }
      if (fx.max) { const a = this.maxHp(); h.more += fx.max; const v = this.maxHp() - a; h.hp += v; out.push(['max', v]); }
      if (fx.heal) out.push(['hp', this.heal(fx.heal)]);
      if (fx.renown) { this.fame(fx.renown * (1 + h.region * 0.5)); out.push(['renown', R(fx.renown * (1 + h.region * 0.5))]); }
      if (fx.lesson) this.give('lesson'); if (fx.forge) for (let i = 0; i < fx.forge; i++) this.give('forge', { plus: fx.forge - 1 });
      if (fx.gear) this.give('gear'); if (fx.gearSlot) this.give('gear', { slot: fx.gearSlot }); if (fx.gearOf) s.queue.push({ kind: 'gear', opts: [Object.assign(this.newGear(h.region, 1), { id: fx.gearOf })] });
      if (fx.trait) { const t = this.rollTrait(0); if (h.traits[t.id] || Object.keys(h.traits).length < 5) { h.traits[t.id] = Math.min(t.max, (h.traits[t.id] || 0) + 1); out.push(['trait', t.id]); } }
      if (fx.chair) { s.n.chair++; out.push(['chair', 1]); }
      if (fx.fight === 'elite') return { type: 'elite', foes: [REGIONS[h.region].elite.id], prize: 'gear' };
      return null;
    }
    heal(part) { const h = this.s.hero, m = this.maxHp(), v = Math.min(m - h.hp, R(m * part)); h.hp += Math.max(0, v); return Math.max(0, v); }
    earn(v) { const s = this.s, n = Math.max(1, R(v * (1 + (this.stats().gold || 0)))); s.gold += n; if (s.hero) s.hero.earned += n; return n; }
    fame(v) { const s = this.s; v = R(v); s.renown += v; if (s.hero) s.hero.renown += v; while (s.rank < HB.RANKS.length - 1 && s.renown >= HB.rankAt(s.rank + 1)) { s.rank++; s.owed = (s.owed || 0) + 1; } }
    wed(q) { const s = this.s, h = s.hero; h.mate = { name: q.name, look: q.look, traits: q.traits }; h.wedAt = h.step; s.n.wed++; const g = q.gift || {}; if (g.gold) { s.gold += g.gold; h.earned += g.gold; } if (g.renown) this.fame(g.renown); if (g.gear) s.queue.push({ kind: 'gear', opts: [g.gear] }); this.heal(0.2); this.songs(); }
    kids(h = this.s.hero) { return h.mate ? clamp(1 + Math.floor((h.step - h.wedAt) / 2), 1, 3) + (this.stats(h).kid || 0) : 0; }

    /* ---------- Picks: lessons, carvings, things to carry, virtues. They wait in a queue ---------- */
    give(kind, o = {}) { const n = kind === 'mark' ? 0 : 3 + Math.min(2, this.stats().opt || 0); this.s.queue.push(Object.assign({ kind }, o, { opts: this.draw(kind, n, o) })); }
    draw(kind, n, o = {}) {
      const s = this.s, h = s.hero, r = o.at !== undefined ? o.at : Math.max(0, Math.min(10, h.region));
      if (kind === 'lesson') { const pool = HB.LESSONS.filter((l) => (h.lessons[l.id] || 0) < l.max && (!l.rare || this.rnd() < 0.22 + (o.plus || 0) * 0.12) && (l.id !== 'spare' || (h.dice || s.dice).flat().filter((f) => f.t === 'x').length > 1)); return this.some(pool, n).map((l) => l.id); }
      if (kind === 'gear') { const out = []; while (out.length < n) { const g = this.newGear(Math.min(9, r), o.plus || 0, o.slot); if (!out.some((q) => q.id === g.id)) out.push(g); } return out; }
      if (kind === 'rule') return this.some(HB.RULES.filter((v) => !(s.rules || {})[v.id]), 3).map((v) => v.id);
      if (kind === 'virtue') return this.some(HB.VIRTUES.filter((v) => (s.virtues[v.id] || 0) < v.max && (!v.rare || this.rnd() < 0.3)), n).map((v) => v.id);
      const plus = (this.stats().mark || 0) + (o.plus || 0), out = [], bag = 'ssbbdddffhhwc', far = o.at === undefined ? h.step * 0.06 : 0; // forge: carvings grow a little along the road
      while (out.length < n) { const t = bag[this.int(0, bag.length - 1)]; if (out.some((q) => q.t === t)) continue; const q = { t, n: Math.max('sbdh'.includes(t) ? 3 : 1, this.faceSize(t, Math.min(9.5, r + far)) + Math.ceil(plus * (t === 'f' ? 0.4 : 1) - 0.001) + (t === 'f' ? 0 : this.int(-1, 1))) }; if ('sbdh'.includes(t) && this.rnd() < 0.08) { q.x = 2; q.n = Math.max(2, R(q.n * 0.8)); } out.push(q); }
      return out;
    }
    redraw() { const s = this.s, q = s.queue[0]; if (!q || !['lesson', 'forge', 'gear'].includes(q.kind) || q.opts.length < 2 || s.hero.redraw < 1) return false; s.hero.redraw--; q.opts = this.draw(q.kind, q.opts.length, q); return true; }
    /* i: which option (or -1 for none). For carving, also which die and which side */
    choose(i, die, side) {
      const s = this.s, h = s.hero, q = s.queue[0]; if (!q) return false;
      if (i < 0) { if (q.kind === 'virtue' || q.kind === 'rule') return false; s.queue.shift(); this.settle(); return true; }
      const v = q.opts[i]; if (v === undefined) return false;
      if (q.kind === 'lesson') h.lessons[v] = (h.lessons[v] || 0) + 1;
      else if (q.kind === 'rule') (s.rules = s.rules || {})[v] = 1;
      else if (q.kind === 'virtue') s.virtues[v] = (s.virtues[v] || 0) + 1;
      else if (q.kind === 'gear') { const a = this.maxHp(); h.gear[GR[v.id].slot] = v; const b = this.maxHp(); h.hp = clamp(h.hp + Math.max(0, b - a), 1, b); }
      else if (q.kind === 'forge') { if (!h.dice[die] || !h.dice[die][side]) return false; h.dice[die][side] = Object.assign(cut(v), { mine: 1 }); h.carved.push(cut(v)); }
      else if (q.kind === 'mark') { if (!s.dice[die] || !s.dice[die][side]) return false; s.dice[die][side] = Object.assign(cut(v), { g: h.gen, by: h.name }); q.opts.splice(i, 1); const me = s.phase === 'legacy' ? s.line[s.line.length - 1] : h; (me.marks = me.marks || []).push(cut(v)); if (--q.left > 0 && q.opts.length) { this.songs(); return true; } }
      if (q.kind === 'lesson' || q.kind === 'virtue') h.hp = Math.min(h.hp, this.maxHp());
      s.queue.shift(); this.settle(); return true;
    }
    settle() { const s = this.s; if (s.phase === 'legacy' && !s.queue.length) { s.phase = s.won === 'new' ? 'end' : 'heirs'; } this.songs(); }

    /* ---------- Fights ---------- */
    foe(id, r, k = 1, more = 1) { const e = FOE[id], up = 1 + (this.s.winter || 0) * 0.12; return { id, name: e.name, hp: 0, max: Math.max(4, R(K.foeHp * hard(r) * e.hp * k * more * up)), atk: Math.max(2, K.foeAtk * Math.pow(hard(r), K.soft) * e.atk * Math.sqrt(k) * Math.sqrt(more) * up), blk: 0, burn: 0, at: 0, ang: 0, mir: 0, solid: 1, up: e.rise ? 1 : 0, does: null }; }
    /* Every trip that did not free a place taught the family something about it */
    known(r, boss) { const n = this.s.freed > r ? 0 : this.s.know[r] || 0; return boss ? Math.min(0.63, n * K.scout + (this.s.freed > r ? 0 : this.stats().scout || 0)) : Math.min(0.35, n * K.scout * 0.5); }
    /* A killer gets bolder with each of you it beats, up to a point. After that it is just old */
    grown(q) { return q.wins <= 3 ? 1 + q.wins * 0.07 : Math.max(0.45, 1.21 - (q.wins - 3) * 0.09); }
    startFight(c) {
      const s = this.s, h = s.hero, r = h.region, m = this.stats(), n = c.foes.length, step = 1 + K.step * (h.step - 1); let foes;
      if (c.type === 'grudge') { const q = s.nem[c.nem], old = s.gen - q.gen, at = clamp(q.region + 0.12 * old, r - 0.6, r + 0.9); foes = [Object.assign(this.foe(q.foe, at, 2.1 * this.grown(q) * (1 - (m.kin || 0)), step), { name: q.name, nem: 1 })]; if (s.winter < 1) foes[0].atk *= 0.82; }
      else if (c.type === 'guest') { const less = 1 - Math.min(0.4, s.fell[10] * 0.08); foes = [this.foe('guest', 10, 5 * less, 1)]; foes[0].atk = K.foeAtk * Math.pow(hard(10), K.soft) * 1.3 * (1 + s.winter * 0.12); foes[0].stage = 0; foes[0].plan = 'amwa'; if (s.winter >= 6) foes[0].ang = 0.3; }
      else { const k = n === 1 ? 1 : n === 2 ? 0.62 : 0.46, less = 1 - this.known(r, c.type === 'boss'); foes = c.foes.map((id) => this.foe(id, r, k * less, step)); if (c.type === 'elite' && FOE[c.foes[0]] !== REGIONS[r].elite) { const e = FOE[c.foes[0]], up = REGIONS[r].elite; foes = [this.foe(e.id, r, less * up.hp / e.hp, step)]; foes[0].atk = this.foe(up.id, r, less, step).atk; foes[0].name = HB.huge(e); foes[0].nem = 1; } if (c.type === 'boss' && s.freed > r) foes[0].max = R(foes[0].max * 0.85); const held = s.nem.find((q) => q.boss && q.foe === c.foes[0]); if (held) foes[0].nem = 1; if (c.foes[0] === 'door') { const worst = s.fell.slice(0, 9).reduce((b, v, i) => (v > s.fell[b] ? i : b), 0); foes[0].like = worst; foes[0].plan = ['awamwa', 'rawrme', 'yawyme', 'awkwak', 'uawume', 'eamewa', 'cawcme', 'akmwak', 'awumwa'][worst]; } }
      foes.forEach((f) => { f.hp = f.max; f.at = c.type === 'fight' ? this.int(0, FOE[f.id].plan.length - 1) : 0; if (m.lit) f.burn = R(m.lit); if (FOE[f.id].plate) f.blk = R(f.atk * FOE[f.id].plate); if (c.type === 'boss' && s.winter >= 4) f.blk += R(f.atk * 1.5); this.plan(f); });
      s.fight = { type: c.type, prize: c.prize, nem: c.nem, foes, turn: 0, blk: R((m.sb || 0) * this.maxHp()), rot: 0, rr: 0, scare: 0, freeze: 0, hide: 0, target: 0, dice: [], spent: 0 };
      s.phase = 'fight'; this.newTurn();
    }
    plan(f) { // what an enemy will do next, decided before the player rolls
      const p = f.plan || FOE[f.id].plan; let k = f.wind ? 'H' : p[f.at++ % p.length]; if (k === 'l' && f.hp >= f.max) k = 'a';
      const a = f.atk * (1 + f.ang), q = { k };
      q.n = R(a * ({ a: 1, m: 0.42, H: 2.25, k: 0.65, l: 0.5, r: 0.55, c: 0.72, y: 0.72, u: 0.72, e: 0.45 }[k] || 0)); if (k === 'm') q.x = 3; if (k === 'r') q.rot = Math.max(1, R(a * 0.42)); f.does = q;
    }
    newTurn() {
      const s = this.s, f = s.fight, h = s.hero, m = this.stats(); f.turn++; f.max = Math.max(0, this.rerolls(m) + (f.turn === 1 ? m.rr1 || 0 : 0) - f.scare); f.rr = f.max = Math.max(f.turn === 1 ? 1 : 0, f.max); f.scare = 0; f.spent = 0;
      f.dice = h.dice.map(() => ({ i: 0, lock: 0 })); const order = this.some(h.dice.map((_, i) => i), h.dice.length); for (let k = 0; k < f.hide; k++) if (order.length > 3) f.dice[order.pop()].gone = 1; for (let k = 0; k < f.freeze; k++) if (order.length) f.dice[order.pop()].ice = 1; f.hide = f.freeze = 0;
      f.dice.forEach((d) => { d.i = this.int(0, 5); }); s.n.rolls++; this.count();
    }
    face(i) { const h = this.s.hero, d = this.s.fight.dice[i]; return d.gone ? null : h.dice[i][d.i]; }
    /* Once in a life, a face an ancestor carved can be asked to count twice */
    calls() { const s = this.s, h = s.hero; return s.phase === 'fight' ? Math.max(0, 1 + (this.stats().call || 0) - (h.called || 0)) : 0; }
    call(i) { const s = this.s, d = s.fight && s.fight.dice[i], q = d && this.face(i); if (!q || !q.by || d.twice || !this.calls()) return false; d.twice = 1; d.lock = 1; s.hero.called = (s.hero.called || 0) + 1; this.count(); return true; }
    lock(i) { const f = this.s.fight, d = f && f.dice[i]; if (!d || d.gone || d.ice || d.twice) return false; d.lock = d.lock ? 0 : 1; return true; }
    aim(i) { const f = this.s.fight; if (!f || !f.foes[i] || f.foes[i].hp <= 0) return false; f.target = i; return true; }
    reroll() { const f = this.s.fight; if (!f || f.rr < 1) return false; const go = f.dice.filter((d) => !d.gone && !d.ice && !d.lock); if (!go.length) return false; f.rr--; go.forEach((d) => { d.i = this.int(0, 5); }); this.s.n.rolls++; this.count(); return true; }
    count() { const t = this.tally(); this.s.n.best = Math.max(this.s.n.best, t.top); }

    /* What this roll is worth. The page shows it live; the bot uses it to think */
    tally(faces, rr, m = this.stats()) {
      const s = this.s, f = s.fight, h = s.hero; faces = faces || f.dice.flatMap((d, i) => (d.twice ? [this.face(i), this.face(i)] : [this.face(i)])).filter(Boolean); if (rr === undefined) rr = f.rr;
      const sum = { s: 0, b: 0, f: 0, d: 0, h: 0, c: 0 }, num = { s: 0, b: 0, f: 0, d: 0, h: 0, c: 0 }, flat = { s: m.S || 0, b: m.B || 0, f: m.F || 0, d: m.D || 0, h: m.H || 0, c: 0 }; const wild = []; let blanks = 0, kinds = new Set();
      for (const q of faces) { kinds.add(q.t); if (q.t === 'w') wild.push(q.n); else if (q.t === 'x') blanks++; else { num[q.t] += q.x ? 2 : 1; sum[q.t] += q.n + flat[q.t]; } }
      wild.sort((a, b) => b - a); const crowns = Math.min(2, wild.length), extra = wild.slice(0, 2).reduce((a, b) => a + b, 0); // two crowns at most, or a wall of crowns would be the only plan
      let top = null; for (const t in num) if (num[t] && (!top || num[t] > num[top] || (num[t] === num[top] && t !== 'c' && (top === 'c' || sum[t] > sum[top])))) top = t;
      if (crowns) { top = top || 's'; num[top] += crowns; sum[top] += (extra + crowns * flat[top]) * (top === 'f' ? 0.45 : 1); }
      const mul = {}, out = { num, mul, top: top ? num[top] : 0, topOf: top }; const max = this.maxHp(h, m);
      for (const t in num) { const b = HB.MATCH[Math.min(7, num[t])] || 1; mul[t] = b > 1 ? 1 + (b - 1) * (1 + (m.trip || 0)) : 1; }
      const hot = Math.max(0.2, 1 + (m.all || 0) + (h.hp < max * 0.5 ? m.low || 0 : 0) + (h.hp >= max * 0.8 ? m.full || 0 : 0) + (f.turn === 1 ? m.first || 0 : 0) + (m.spare || 0) * rr + (kinds.size - (kinds.has('x') ? 1 : 0) >= 5 ? m.mix || 0 : 0));
      const up = (t) => Math.max(0.15, 1 + (m[t] || 0));
      out.s = R(sum.s * mul.s * up('s') * hot); out.b = R(sum.b * mul.b * up('b') * hot); out.f = R(sum.f * mul.f * up('f') * hot); out.d = R((sum.d * mul.d + blanks * (m.blank || 0)) * up('d')); out.h = R(sum.h * mul.h * up('h')); out.c = R(sum.c * mul.c * (1 + (m.gold || 0))); out.cash = m.cash ? R(sum.c * mul.c * m.cash * hot) : 0;
      return out;
    }
    incoming() { const f = this.s.fight; let n = 0; for (const q of f.foes) if (q.hp > 0) n += (q.does.n || 0) * (q.does.x || 1) + (q.mir | 0); return n; }

    copy() { const s = this.s, g = new Game({ s: JSON.parse(JSON.stringify(Object.assign({}, s, { line: [] }))) }), st = g.stats; g.stats = function (h) { const m = st.call(g, h); m.dodge = 0; return m; }; return g; }
    forecast() {
      const s = this.s; if (s.phase !== 'fight') return null; const was = s.fight.foes, ev = this.copy().strike(), out = { won: false, dead: false, rise: false, lost: 0, rot: 0, stop: 0, falls: [], hp: was.map((q) => q.hp) }; let mine = true;
      for (const e of ev) { if (e.e === 'act') mine = false; if (e.e === 'won') out.won = true; if (e.e === 'dead') out.dead = true; if (e.e === 'rise') out.rise = true; if (e.e === 'hurt') { out.lost += e.n; out.stop += e.stop; } if (e.e === 'rotted') { out.lost += e.n; out.rot += e.n; } if (e.e === 'fall') out.falls.push(e.foe); if (e.e === 'again' || e.e === 'stage') { out.hp[e.foe] = 0; mine = false; } if ((e.e === 'hit' && mine) || e.e === 'burn') if (out.hp[e.foe] > 0) out.hp[e.foe] = e.hp; }
      return out;
    }
    /* How big a fight is, before anybody has agreed to it */
    size(c) { const g = this.copy(); g.startFight(c); const f = g.s.fight.foes; return { hp: f.reduce((n, q) => n + q.max, 0) * (c.type === 'guest' ? 3 : 1), hit: Math.max(...f.map((q) => R(q.atk * ((q.plan || FOE[q.id].plan).includes('w') ? 2.25 : 1)))) }; }

    /* End the turn: the hero acts, then everybody else. Returns what happened, in order */
    strike() {
      const s = this.s, f = s.fight, h = s.hero; if (!f || s.phase !== 'fight') return null;
      const m = this.stats(), t = this.tally(undefined, undefined, m), ev = [], max = this.maxHp(h, m), alive = () => f.foes.filter((q) => q.hp > 0); let dealt = 0; if (!f.foes[f.target] || f.foes[f.target].hp <= 0) f.target = f.foes.findIndex((q) => q.hp > 0);
      if (t.c) { s.gold += t.c; h.earned += t.c; ev.push({ e: 'coin', n: t.c }); }
      if (t.h) { const v = Math.min(max - h.hp, t.h), waste = t.h - v; h.hp += v; f.rot = Math.max(0, f.rot - t.h); if (m.over && waste > 0) f.blk += R(waste * m.over); ev.push({ e: 'heal', n: v, hp: h.hp }); }
      if (t.d) { f.blk += t.d; ev.push({ e: 'guard', n: t.d, blk: f.blk }); } else if (m.over && t.h) ev.push({ e: 'guard', n: 0, blk: f.blk });
      const hurt = (i, n, how) => { // returns what was left over
        const q = f.foes[i], e = FOE[q.id]; let v = n; if (f.type !== 'fight') v *= 1 + (m.big || 0); if (q.hp < q.max / 3) v *= 1 + (m.exec || 0); if (how === 's' && e.fade && !q.solid) v *= 0.5; v = R(v); const raw = v; let stop = 0;
        if (how === 's' || how === 'c') { const pin = R(v * Math.min(1, m.pin || 0)); stop = Math.min(q.blk, v - pin); q.blk -= stop; v -= stop; }
        const did = Math.min(q.hp, v); q.hp -= did; dealt += did; if (e.mir) q.mir += q.atk * e.mir * did / q.max; ev.push({ e: 'hit', foe: i, n: did, stop, how, hp: q.hp, blk: q.blk }); if (q.hp <= 0) this.fall(i, ev); return raw > 0 ? R((v - did) * (n / raw)) : 0;
      };
      const next = () => { if (!f.foes[f.target] || f.foes[f.target].hp <= 0) f.target = f.foes.findIndex((q) => q.hp > 0); return f.target; };
      if (t.f) { f.foes.forEach((q, i) => { if (q.hp > 0) { q.burn += t.f; ev.push({ e: 'light', foe: i, n: t.f, burn: q.burn }); } }); }
      for (const [how, n] of [['b', t.b], ['s', t.s], ['c', t.cash]]) { let left = n; while (left > 0 && next() >= 0) { const i = f.target; left = hurt(i, left, how); if (f.foes[i].hp > 0) break; } }
      if (m.leech && dealt && h.hp < max) { const v = Math.min(max - h.hp, R(dealt * m.leech)); if (v > 0) { h.hp += v; ev.push({ e: 'heal', n: v, hp: h.hp }); } }
      s.n.hit = Math.max(s.n.hit, dealt);

      let killer = null; const take = (i, n) => { // one blow against the hero
        if (m.dodge && this.rnd() < Math.min(0.5, m.dodge)) { ev.push({ e: 'miss', foe: i }); return; }
        const stop = Math.min(f.blk, n), v = Math.min(h.hp, n - stop); f.blk -= stop; h.hp -= v; killer = i; ev.push({ e: 'hurt', foe: i, n: v, stop, hp: h.hp, blk: f.blk });
        if (m.thorn && f.foes[i].hp > 0) { const q = f.foes[i], b = Math.min(q.hp, Math.max(1, R(n * m.thorn))); q.hp -= b; ev.push({ e: 'hit', foe: i, n: b, stop: 0, how: 't', hp: q.hp, blk: q.blk }); if (q.hp <= 0) this.fall(i, ev); }
        if (h.hp <= 0 && h.revs < (m.rev || 0)) { h.revs++; h.hp = R(max / 3); ev.push({ e: 'rise', hp: h.hp }); }
      };
      for (let i = 0; i < f.foes.length && h.hp > 0; i++) {
        const q = f.foes[i], e = FOE[q.id]; if (q.hp <= 0) continue;
        if (q.burn > 0) { const v = Math.min(q.hp, R(q.burn * (f.type !== 'fight' ? 1 + (m.big || 0) : 1))); q.hp -= v; q.burn = Math.floor(q.burn * Math.min(0.85, 0.5 + (m.ash || 0))); if (q.burn < 2) q.burn = 0; ev.push({ e: 'burn', foe: i, n: v, hp: q.hp, burn: q.burn }); if (q.hp <= 0) { this.fall(i, ev); if (q.hp <= 0) continue; } }
        if (f.turn > 12) q.ang += 0.15; // nobody can hide behind a shield for ever
        q.blk = f.turn > 20 ? 0 : e.plate ? R(q.atk * e.plate) : 0; if (e.fade) q.solid = q.solid ? 0 : 1; const d = q.does; ev.push({ e: 'act', foe: i, k: d.k }); const blow = d.n + (d.n ? R(q.mir) : 0); if (d.n) q.mir = 0;
        for (let k = 0; k < (d.x || 1) && d.n && h.hp > 0 && q.hp > 0; k++) take(i, k ? d.n : blow);
        if (q.hp <= 0) continue; q.wind = d.k === 'w' ? 1 : 0; const fat = R(q.atk * 1.1);
        if (d.k === 'w') q.blk += R(fat * 0.5); if (d.k === 'g') q.blk += R(fat * 1.3); if (d.k === 'k') q.blk += R(fat * 0.8); if (d.k === 'e') q.ang += 0.3; if (d.k === 'l') { const v = Math.min(q.max - q.hp, R(q.max * 0.12)); q.hp += v; ev.push({ e: 'mend', foe: i, n: v, hp: q.hp }); }
        if (h.hp > 0) { if (d.k === 'r') { f.rot += d.rot; ev.push({ e: 'rot', n: d.rot }); } if (d.k === 'c') { f.freeze++; ev.push({ e: 'freeze' }); } if (d.k === 'y') { f.hide++; ev.push({ e: 'hide' }); } if (d.k === 'u') { f.scare++; ev.push({ e: 'scare' }); } }
        ev.push({ e: 'set', foe: i, blk: q.blk });
      }
      if (h.hp > 0 && f.rot > 0 && alive().length) { const v = Math.min(h.hp, f.rot); h.hp -= v; f.rot = f.rot > 2 ? Math.floor(f.rot / 2) : 0; ev.push({ e: 'rotted', n: v, hp: h.hp }); if (h.hp <= 0 && h.revs < (m.rev || 0)) { h.revs++; h.hp = R(max / 3); ev.push({ e: 'rise', hp: h.hp }); } }
      if (h.hp <= 0) { ev.push({ e: 'dead' }); this.die(killer === null ? Math.max(0, f.foes.findIndex((q) => q.hp > 0)) : killer); return ev; }
      if (!alive().length) { ev.push({ e: 'won' }); this.win(ev); return ev; }
      f.foes.forEach((q) => { if (q.hp > 0) this.plan(q); }); f.blk = R(f.blk * Math.min(1, m.keep || 0)); this.newTurn(); if (!f.foes[f.target] || f.foes[f.target].hp <= 0) f.target = f.foes.findIndex((q) => q.hp > 0); return ev;
    }
    fall(i, ev) {
      const s = this.s, q = s.fight.foes[i], e = FOE[q.id];
      if (q.up) { q.up = 0; q.hp = Math.max(1, R(q.max * e.rise)); q.burn = 0; ev.push({ e: 'again', foe: i, hp: q.hp }); return; }
      if (q.id === 'guest' && q.stage < 2) { q.stage++; q.at = 0; q.plan = q.stage === 1 ? 'cayrma' : 'waeumw'; q.hp = q.max; q.burn = Math.floor(q.burn / 2); q.atk *= 1.12; ev.push({ e: 'stage', foe: i, n: q.stage, hp: q.hp }); return; }
      s.seen[q.id] = (s.seen[q.id] || 0) + 1; s.n.foes++; ev.push({ e: 'fall', foe: i });
    }
    /* The Guest has three lives. Before the last one it can be asked in, if the family knows why it came and has nothing left to settle */
    canAsk() { const s = this.s, f = s.fight; return !!(f && f.type === 'guest' && f.foes[0].stage === 2 && s.freed >= 10 && !s.nem.length); }
    ask() { if (!this.canAsk()) return false; this.finish('chair'); return true; }

    win(ev) {
      const s = this.s, h = s.hero, f = s.fight, r = h.region, m = this.stats(); h.won++; if (h.hp === 1) s.n.whisker++;
      const big = { fight: 1, elite: 2.4, boss: 5, grudge: 3, guest: 10 }[f.type], purse = this.earn(K.gold * Math.pow(K.goldUp, Math.min(9, r)) * big * (0.85 + this.rnd() * 0.3) * (f.prize === 'gold' ? 2.6 : 1) * (h.won === 1 ? 1 + (m.pay1 || 0) : 1)); this.fame((5 + 2.6 * r) * big); f.purse = purse; ev.push({ e: 'purse', n: purse });
      if (f.type === 'guest') { this.finish('door'); return; }
      ev.push({ e: 'heal', n: this.heal(K.heal + (m.aft || 0)), hp: h.hp });
      if (f.type === 'grudge' || f.type === 'boss') { const i = f.type === 'grudge' ? f.nem : s.nem.findIndex((q) => q.boss && q.foe === f.foes[0].id), q = s.nem[i]; if (q) { s.nem.splice(i, 1); s.n.grudge++; if (q.gear) { const l = s.line.slice().reverse().find((z) => z.fate.lost === q.gear.id && z.name === q.by); if (l) l.fate.home = h.name; } ev.push({ e: 'avenged', name: q.name, by: q.by }); (h.settled = h.settled || []).push({ foe: q.name, by: q.by }); if (q.gear) { q.gear.lv += 3; q.gear.back = 1; s.queue.push({ kind: 'gear', back: q.by, opts: [q.gear] }); } } }
      if (f.type === 'boss') { h.glory = 1; if (s.freed === r) { s.freed++; h.freed = r; ev.push({ e: 'freed', region: r }); } s.fight = null; this.retire(true); return; }
      if (f.prize === 'max') { const a = this.maxHp(); h.more += 0.1; const v = this.maxHp() - a; h.hp += v; ev.push({ e: 'max', n: v }); }
      else if (f.type === 'elite') { this.give(f.prize || 'lesson', { plus: 2 }); this.give(f.prize === 'forge' ? 'lesson' : 'forge', { plus: 1 }); } else if (f.type === 'grudge') this.give('lesson', { plus: 2 }); else if (f.prize && f.prize !== 'gold') this.give(f.prize);
      s.phase = 'road'; s.fight = null; this.nextStep(); this.songs();
    }

    /* ---------- The end of a life ---------- */
    die(i) {
      const s = this.s, h = s.hero, f = s.fight, q = f.foes[i], r = h.region; s.fell[r]++; s.n.died++;
      const best = Object.keys(h.gear).filter((k) => h.gear[k]).sort((a, b) => h.gear[b].lv - h.gear[a].lv)[0], taken = best ? h.gear[best] : null; let nem = null;
      if (f.type !== 'guest') {
        if (f.type === 'grudge') { nem = s.nem[f.nem]; nem.wins++; nem.by = h.name; nem.gen = s.gen; nem.region = Math.max(nem.region, Math.min(9, r)); if (!nem.gear && taken) nem.gear = taken; else if (taken && nem.gear.lv < taken.lv) nem.gear = taken; }
        else { const boss = f.type === 'boss'; nem = s.nem.find((n) => n.boss && boss && n.foe === q.id); if (nem) { nem.by = h.name; nem.wins++; if (taken) nem.gear = taken; } else { const used = s.nem.map((n) => n.name); nem = { foe: q.id, name: boss ? q.name : this.one(HB.NEM.filter((n) => !used.includes(n))), by: h.name, gen: s.gen, region: r, wins: 0, gear: taken, boss: boss ? 1 : 0 }; s.nem.push(nem); while (s.nem.length > 4) { const k = s.nem.findIndex((n) => !n.boss); s.nem.splice(k < 0 ? 0 : k, 1); } } }
        if (best && taken) h.gear[best] = null;
      }
      this.close({ how: 'fell', by: nem ? nem.name : 'The Guest', foe: q.id, lost: nem && taken ? taken.id : null }, f.type === 'boss' || f.type === 'guest' ? 2 : 1);
    }
    retire(glory) { const s = this.s, h = s.hero; if (s.phase === 'fight' && !glory) return false; if (!glory && (h.step < 5 || s.queue.length || s.road.door)) return false; s.n.retired++; this.fame((glory ? 30 : 12) * (1 + h.region * 0.5)); this.close({ how: h.glory ? 'glory' : 'retired' }, h.glory ? 3 : 2); return true; }
    finish(end) { const s = this.s, h = s.hero; if (!s.won) s.wins++; s.won = 'new'; s.end = end; if (!s.ends.includes(end)) s.ends.push(end); s.n.retired++; this.close({ how: end }, 3); }
    /* A hero leaves up to three carvings behind, chosen from what they learned to carve on the road */
    close(fate, marks) {
      const s = this.s, h = s.hero, r = Math.max(0, Math.min(9, h.region)); s.fight = null; s.road = null; const age = h.age + this.int(0, 3), old = fate.how === 'fell' ? age : Math.max(age, 58) + this.int(4, 28);
      s.line.push({ gen: s.gen, name: h.name, look: h.look, traits: h.traits, age: old, fate, region: h.region, step: h.step, mate: h.mate ? { name: h.mate.name, look: h.mate.look } : null, won: h.won, freed: h.freed, kid: h.kid, settled: h.settled || null, renown: h.renown });
      if (h.region >= 0 && h.region < 10 && h.freed === undefined && h.step >= 2) s.know[h.region] += h.step < 4 ? 0.5 : h.step === STEPS ? 1.6 : 1; s.short = fate.how === 'fell' && h.step < 5 ? (s.short || 0) + 1 : 0;
      const kids = this.kids(h), opts = []; for (const c of h.carved.slice().sort((a, b) => b.n / this.faceSize(b.t, r) - a.n / this.faceSize(a.t, r))) if (opts.length < 4) opts.push(c); while (opts.length < 3) { const c = this.draw('forge', 1)[0]; if (fate.how === 'fell' && h.step < 4 && c.t !== 'f') c.n = Math.max(1, c.n - 1); if (!opts.some((q) => q.t === c.t)) opts.push(c); }
      this.breed(kids); const back = s.queue.filter((q) => q.back); s.queue = []; for (let i = 0; i < (s.owed || 0); i++) this.give('virtue'); s.owed = 0; s.queue.push(...back); s.queue.unshift({ kind: 'mark', opts, left: Math.min(marks + (fate.how === 'fell' ? this.stats().last || 0 : 0), opts.length) }); s.phase = 'legacy'; this.songs();
    }
    breed(kids) {
      const s = this.s, h = s.hero, out = [], names = new Set([h.name]), n = Math.max(2, kids);
      for (let i = 0; i < n; i++) {
        let name; do name = this.newName(); while (names.has(name)); names.add(name); const own = i < kids, mate = own ? h.mate : { look: this.look(), traits: {} }, t = {};
        for (const id of new Set([...Object.keys(h.traits), ...Object.keys(mate.traits)])) { const a = h.traits[id] || 0, b = mate.traits[id] || 0, top = TR[id].max; if (a && b) t[id] = Math.min(top, Math.max(a, b) + (this.rnd() < 0.7 ? 1 : 0)); else if (this.rnd() < (TR[id].bad ? 0.4 : own ? 0.64 : 0.4)) t[id] = Math.max(1, (a || b) - (this.rnd() < 0.2 ? 1 : 0)); }
        if (this.rnd() < 0.16 || !Object.keys(t).length) { const q = this.rollTrait(0.2); if (!t[q.id]) t[q.id] = 1; }
        const ids = Object.keys(t); while (ids.length > 4) { ids.sort((a, b) => (TR[a].bad ? -1 : 0) - (TR[b].bad ? -1 : 0) || t[a] - t[b]); delete t[ids[TR[ids[0]].bad && this.rnd() < 0.5 ? 0 : this.int(0, 1)]]; ids.length = 0; ids.push(...Object.keys(t)); }
        out.push({ name, look: this.mixLook(h.look, mate.look), traits: t, kin: own ? 'child' : 'cousin' });
      }
      s.heirs = out;
    }
    inherit(i) {
      const s = this.s, k = s.heirs[i], old = s.hero; if (!k || s.phase !== 'heirs') return false; const up = this.stats().up || 0; s.gen++; const gear = {}; if (s.gen === LAST + 1 && !s.won && s.fell[10]) s.tell = { wait: 1 };
      for (const q in old.gear) { const g = old.gear[q]; if (!g) continue; g.gens = (g.gens || 0) + 1; g.first = g.first || old.name; if (g.gens <= 6 || g.gens % 2 === 0) g.lv++; g.lv += up; s.n.carry = Math.max(s.n.carry, g.gens); gear[q] = g; }
      if (!gear.hand) { const g = this.newGear(Math.min(9, s.freed), -1, 'hand'); g.lv = Math.max(1, s.freed * 3); gear.hand = g; }
      s.hero = this.person(k.name, k.look, k.traits, gear); if (k.kin === 'child') s.hero.kid = 1; s.heirs = []; s.phase = 'hall'; if (HB.TENS[s.gen]) this.give('rule'); this.songs(); return true;
    }
    /* After the ending the family can carry on. */
    carryOn() { const s = this.s; if (s.phase !== 'end') return false; s.won = s.end; s.phase = 'heirs'; return true; }

    songs() { const s = this.s, got = []; for (const a of HB.SONGS) if (!s.songs.includes(a.id) && a.ok(s)) { s.songs.push(a.id); got.push(a.id); this.fame(15 + s.freed * 10); } if (got.length) this.sung = (this.sung || []).concat(got); if (s.phase !== 'legacy' && s.owed && s.phase === 'hall') { for (; s.owed > 0; s.owed--) this.give('virtue'); } return got; }

    /* ---------- Loading: never trust a save to be whole ---------- */
    /* The old carver: once in a life, for gold, a side of the family dice without dying for it */
    carverCost() { return R(110 * Math.pow(K.goldUp, Math.min(9, this.s.freed)) * (this.s.freed >= 9 ? 1.5 : 1)); }
    canCarve() { const s = this.s; return s.phase === 'hall' && s.freed >= 1 && s.carver !== s.gen; }
    carve() { const s = this.s, c = this.carverCost(); if (!this.canCarve() || s.queue.length || s.gold < c) return false; s.gold -= c; s.carver = s.gen; s.queue.push({ kind: 'mark', paid: 1, left: 1, opts: this.draw('forge', 3, { at: Math.min(9, s.freed) }) }); return true; }
    static load(d) {
      const bad = (why) => { throw new Error(why); }, own = (o, k) => Object.prototype.hasOwnProperty.call(o, k), known = (o, by) => Object.keys(o || {}).every((k) => own(by, k) && Number.isFinite(o[k])), int = (v, a, b) => Number.isInteger(v) && v >= a && v <= b;
      if (!d || typeof d !== 'object' || d.v !== HB.VERSION) bad('not a save');
      const face = (f) => f && own(HB.FACE, f.t) && Number.isFinite(f.n), dice = (q) => Array.isArray(q) && q.length >= 5 && q.length <= 7 && q.every((z) => Array.isArray(z) && z.length === 6 && z.every(face)), look = (l) => l && Object.keys(GENE).every((k) => int(l[k], 0, GENE[k] - 1)), gear = (g) => !g || (own(GR, g.id) && Number.isFinite(g.lv)), text = (t) => typeof t === 'string' && t.length < 60;
      if (!dice(d.dice) || !d.hero || !text(d.hero.name) || !text(d.house) || !text(d.id) || !int(d.colour, 0, HB.COLOURS.length - 1) || !int(d.crest, 0, HB.CRESTS.length - 1) || !int(d.freed, 0, 10) || !int(d.rank, 0, HB.RANKS.length - 1) || !int(d.gen, 1, 9999) || !(d.gold >= 0) || !Number.isFinite(d.gold) || !Number.isFinite(d.r) || !Number.isFinite(d.acts) || !Array.isArray(d.line) || !Array.isArray(d.queue) || !['hall', 'road', 'fight', 'legacy', 'heirs', 'end'].includes(d.phase)) bad('not a save');
      for (const k of ['fell', 'know']) if (!Array.isArray(d[k])) d[k] = new Array(11).fill(0); for (const k of ['heirs', 'nem', 'songs', 'ends']) if (!Array.isArray(d[k])) d[k] = []; for (const k of ['n', 'tips', 'seen']) if (!d[k] || typeof d[k] !== 'object') d[k] = {};
      if (![d.hero, ...d.heirs].every((h) => h && text(h.name) && look(h.look) && known(h.traits, TR)) || !known(d.hero.lessons, LS) || !known(d.virtues, VT) || !known(d.rules, HB.RU) || !known(d.hall, HL) || !Object.values(d.hero.gear || {}).every(gear) || !d.nem.every((n) => n && own(FOE, n.foe) && int(n.region, 0, 9) && gear(n.gear)) || !Object.keys(d.seen).every((k) => own(FOE, k))) bad('from another version');
      if (!d.line.every((l) => l && text(l.name) && look(l.look) && known(l.traits, TR) && l.fate && int(l.region, -1, 10) && (!l.fate.foe || own(FOE, l.fate.foe)) && (!l.fate.lost || own(GR, l.fate.lost)) && (!l.mate || look(l.mate.look)))) bad('not a save');
      const opt = { lesson: (o) => own(LS, o), virtue: (o) => own(VT, o), rule: (o) => own(HB.RU, o), gear: (o) => o && gear(o), forge: face, mark: face }; if (!d.queue.every((q) => q && own(opt, q.kind) && Array.isArray(q.opts) && q.opts.length && q.opts.every(opt[q.kind]))) bad('not a save');
      const out = ['road', 'fight'].includes(d.phase); if (out && (!int(d.hero.region, 0, 10) || !dice(d.hero.dice) || !int(d.hero.step, 1, HB.STEPS))) bad('not a save'); if (d.phase === 'end' && !own(HB.ENDS, d.end)) bad('not a save'); if (d.phase === 'heirs' && !d.heirs.length) bad('not a save');
      if ((d.phase === 'fight' && !(d.fight && Array.isArray(d.fight.dice) && d.fight.foes.length && d.fight.foes.every((f) => own(FOE, f.id) && f.does))) || (d.phase === 'road' && !(d.road && d.road.cards && d.road.cards.length))) bad('not a save');
      return new Game({ s: d });
    }
  }
  HB.Game = Game; HB.clamp = clamp;
})(typeof globalThis !== 'undefined' ? globalThis : this);
