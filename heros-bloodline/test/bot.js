/* Plays whole bloodlines on its own, to check balance. node test/bot.js 1,2,3 [-v]
   It thinks one reroll ahead by trying things out, and makes some mistakes on purpose. */
require('../js/data.js'); require('../js/game.js');
const HB = globalThis.HB, { Game, TR } = HB;
class Bot {
  constructor(seed, o = {}) { this.o = Object.assign({ slip: 0.12, tries: 7 }, o); this.g = new Game({ now: () => 1.7e12 }); this.g.begin(Object.assign({ seed }, o.begin)); this.x = seed * 7919 + 13; this.turns = 0; this.secs = 0; this.log = []; }
  r() { this.x = (this.x * 1103515245 + 12345) & 0x7fffffff; return this.x / 0x7fffffff; }
  worth(t, m) { // how good is a roll right now
    const g = this.g, s = g.s, f = s.fight, h = s.hero, max = this.max, foes = f.foes.filter((q) => q.hp > 0), hp = foes.reduce((a, q) => a + q.hp + (q.blk || 0) * 0.5, 0), tar = f.foes[f.target] && f.foes[f.target].hp > 0 ? f.foes[f.target] : foes[0];
    const hit = t.b + Math.max(0, t.s - tar.blk) + t.cash, burn = t.f * foes.length * 1.7, all = hit + burn; let inc = this.inc; if (hit + t.f + tar.burn >= tar.hp) inc -= (tar.does.n || 0) * (tar.does.x || 1);
    const stop = Math.min(t.d + f.blk, inc), lose = Math.max(0, inc - stop), left = h.hp + Math.min(max - h.hp, t.h) - lose - f.rot; let v = Math.min(all, hp * 1.05) / hp * 1.0;
    v -= (lose / max) * (1.0 + (1 - h.hp / max)); v += (Math.min(max - h.hp, t.h) / max) * 1.0; if (left <= 0) v -= 3; if (hit >= hp) v += 2; return v + t.c * 0.0005;
  }
  fight() {
    const g = this.g, s = g.s; let n = 0;
    while (s.phase === 'fight' && n++ < 80) {
      if (g.canAsk() && !this.o.fightOn) { g.ask(); return; }
      const f = s.fight, m = g.stats(); this.max = g.maxHp(); this.inc = g.incoming(); let bi = -1, b = 1e18; f.foes.forEach((q, i) => { if (q.hp > 0 && q.hp + q.blk < b) { b = q.hp + q.blk; bi = i; } }); g.aim(bi);
      while (f.rr > 0) {
        const D = f.dice, free = D.map((d, i) => i).filter((i) => !D[i].gone && !D[i].ice), base = D.map((d, i) => g.face(i)).filter(Boolean), now = this.worth(g.tally(base, f.rr, m), m); let best = now, mask = -1;
        for (let k = 0; k < (1 << free.length) - 1; k++) { let v = 0; for (let q = 0; q < this.o.tries; q++) { const fs = []; for (let i = 0; i < D.length; i++) { if (D[i].gone) continue; const at = free.indexOf(i); fs.push(at < 0 || (k >> at) & 1 ? s.hero.dice[i][D[i].i] : s.hero.dice[i][(this.r() * 6) | 0]); } v += this.worth(g.tally(fs, f.rr - 1, m), m); } v = v / this.o.tries + 0.02; if (v > best) { best = v; mask = k; } }
        if (this.r() < this.o.slip) mask = (this.r() * ((1 << free.length) - 1)) | 0; if (mask < 0) break; free.forEach((i, at) => { D[i].lock = (mask >> at) & 1; }); if (!g.reroll()) break; this.secs += 3.2;
      }
      if (g.calls() && s.fight.type !== 'fight') { const t = g.tally(); let c = -1, n = 0; f.dice.forEach((d, i) => { const q = g.face(i); if (q && q.by && (q.t === t.topOf || q.t === 'w') && q.n > n) { n = q.n; c = i; } }); if (c >= 0) g.call(c); }
      this.turns++; this.secs += 6; g.strike();
    }
    if (n >= 80) throw new Error('endless fight ' + JSON.stringify(s.fight && s.fight.foes));
  }
  score(face, r) { const z = HB.K && this.g.faceSize(face.t, r) || 1, w = { s: 1, b: 0.98, f: 0.9, d: 0.95, h: 0.75, w: this.g.s.dice.flat().filter((f) => f.t === 'w').length < 8 ? 1.15 : 0.5, c: 0.35, x: 0 }[face.t]; return (face.n / z) * w; }
  picks() {
    const g = this.g, s = g.s; let n = 0;
    while (s.queue.length && n++ < 60) {
      const q = s.queue[0], h = s.hero; this.secs += 7;
      if (q.kind === 'forge' || q.kind === 'mark') { const r = Math.max(0, Math.min(9, h.region)), dice = q.kind === 'mark' ? s.dice : h.dice; let o = 0; q.opts.forEach((c, i) => { if (this.score(c, r) > this.score(q.opts[o], r)) o = i; }); let di = 0, si = 0, low = 1e9; dice.forEach((d, i) => d.forEach((f, j) => { const same = d.filter((z) => z.t === q.opts[o].t).length, v = this.score(f, r) + same * 0.05; if (v < low) { low = v; di = i; si = j; } })); if (low > this.score(q.opts[o], r)) g.choose(-1); else g.choose(o, di, si); }
      else if (q.kind === 'gear') { let o = -1, b = 0; q.opts.forEach((it, i) => { const sl = HB.GR[it.id].slot, was = h.gear[sl], d = it.lv - (was ? was.lv : -4) + this.r(); if (d > b) { b = d; o = i; } }); g.choose(o); }
      else g.choose((this.r() * q.opts.length) | 0);
    }
  }
  life() {
    const g = this.g, s = g.s; if (s.phase === 'heirs') { let b = 0, bs = -99; s.heirs.forEach((k, i) => { let v = k.kin === 'child' ? 0.2 : 0; for (const t in k.traits) v += TR[t].bad ? -1 : k.traits[t] * (TR[t].rare ? 1.5 : 1); if (v > bs) { bs = v; b = i; } }); g.inherit(b); this.secs += 12; }
    this.picks(); for (let n = 0; n < 30; n++) { const o = HB.HALL.filter((h) => (s.hall[h.id] || 0) < h.max).map((h) => [HB.hallCost(h.id, s.hall[h.id] || 0) * (h.id === 'box' ? 0.35 : h.id === 'herbs' || h.id === 'desk' ? 1.5 : 1), h.id]).sort((a, b) => a[0] - b[0]); if (!o.length || !g.buy(o[0][1])) break; this.secs += 3; }
    g.carve(); this.picks(); const door = !g.canRoad() || (s.gen > HB.LAST && s.freed >= 10 && g.canDoor()); const row = { gen: s.gen, region: door ? 10 : Math.min(9, s.freed), t0: this.secs, turns: this.turns }; if (!g.setOut(row.region)) throw new Error('cannot set out ' + row.region);
    let n = 0; while ((s.phase === 'road' || s.phase === 'fight') && n++ < 80) {
      if (s.phase === 'fight') { this.fight(); continue; } this.picks(); if (s.phase !== 'road') break; const h = s.hero, c = s.road.cards, hp = h.hp / g.maxHp(); this.secs += 5; const find = (t) => c.findIndex((q) => q.type === t);
      if (find('feast') >= 0) { let b = 0, bs = -9; c[0].suitors.forEach((q, i) => { let v = 0; for (const t in q.traits) v += (TR[t].bad ? -1 : 1) * q.traits[t] + (h.traits[t] && !TR[t].bad ? 1 : 0); if (v > bs) { bs = v; b = i; } }); g.pick(0, { who: b }); this.secs += 10; continue; }
      if (hp < 0.32 && find('camp') < 0 && h.step >= 7 && g.retire()) break;
      if (find('camp') >= 0 && (hp < 0.6 || h.step === 9)) { g.pick(find('camp'), { do: hp < 0.75 ? 'rest' : 'forge' }); continue; }
      if (find('event') >= 0 && hp < 0.5) { if (!g.pick(find('event'), { choose: 1 })) g.pick(find('event'), { choose: 0 }); continue; }
      if (find('market') >= 0 && hp < 0.4) { const i = find('market'); g.pick(i, { buy: 3 }); g.pick(i, { leave: 1 }); continue; }
      let i = find('grudge') >= 0 && hp > 0.65 ? find('grudge') : find('elite') >= 0 && hp > 0.75 && this.r() < 0.6 ? find('elite') : -1; if (i < 0) i = (this.r() * c.length) | 0; const t = c[i].type; if ((t === 'elite' || t === 'grudge') && hp < 0.6) i = 0;
      const o = { do: 'forge', choose: (this.r() * 2) | 0 }; if (c[i].type === 'market') o.leave = 1; if (!g.pick(i, o) && c[i].type === 'event') g.pick(i, { choose: 1 - o.choose }); if (s.phase === 'fight') this.fight();
    }
    if (n >= 80) throw new Error('stuck on the road'); const me = s.line[s.line.length - 1]; this.picks(); Object.assign(row, { step: me.step, fate: me.fate.how, by: me.fate.foe, turns: this.turns - row.turns, sec: Math.round(this.secs - row.t0) }); this.log.push(row); return row;
  }
  run(max = 80) { const s = this.g.s; while (!s.won && s.line.length < max) this.life(); return this; }
}
module.exports = { Bot, HB };
if (require.main === module) {
  const seeds = (process.argv[2] || '1').split(',').map(Number);
  for (const k of seeds) {
    const t0 = Date.now(), b = new Bot(k).run(), s = b.g.s, by = {}; b.log.forEach((r) => { const q = (by[r.region] = by[r.region] || { n: 0, fell: 0, boss: 0, steps: 0 }); q.n++; q.steps += r.step; if (r.fate === 'fell') { q.fell++; if (r.step === 10) q.boss++; } });
    console.log('seed', k, 'gens', s.line.length, 'end', s.end, 'freed', s.freed, 'hours', (b.secs / 3600).toFixed(1), 'turns', b.turns, 'rank', s.rank, 'gold', s.gold, 'hall', JSON.stringify(s.hall), 'nem', s.nem.length, 'grudges', s.n.grudge, 'songs', s.songs.length, 'hit', s.n.hit, 'ms', Date.now() - t0);
    console.log('  place: tries fell(boss) avg step  ', Object.entries(by).map(([r, q]) => r + ': ' + q.n + ' ' + q.fell + '(' + q.boss + ') ' + (q.steps / q.n).toFixed(1)).join(' | '));
    if (process.argv.includes('-v')) { b.log.forEach((r) => console.log('   ', r.gen, 'at', r.region, 'step', r.step, r.fate, r.by || '', 'turns', r.turns, r.sec + 's')); console.log(JSON.stringify(s.dice.map((d) => d.map((f) => f.t + f.n + (f.by ? '/' + f.g : '')).join(' ')))); }
  }
}
