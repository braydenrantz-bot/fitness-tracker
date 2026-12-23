// Plays the flick game with pretend players to see whether the numbers hold up.
// A player is only a thumb: how far off its taps are, in seconds (one standard
// deviation). Run: node tools/balance.mjs [laps per row]

import { makeFlight, levels, judge, LATE } from '../src/input/flick.js';
import { trickId, basePoints, rating } from '../src/core/tricks.js';
import { Run, gradeRun, stormAt, lowestOpen } from '../src/game/rules.js';
import { mulberry } from '../src/core/sim.js';

const N = +process.argv[2] || 600; const rnd = mulberry(7);
const gauss = () => Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(2 * Math.PI * rnd());
const PLAYERS = { 'first evening': 0.065, capable: 0.045, good: 0.030, expert: 0.020 };
const OVER = [['back', [-1, 0]], ['front', [1, 0]], ['wild', [0, -1]], ['tame', [0, 1]]];

/** One trick a player can go for: which way, which kind of swipe, how hard, and which mark to wait for. */
const kinds = [];
for (const [over, dir] of OVER) for (const [flips, power] of [[1, 0.28], [2, 0.62], [3, 1]]) kinds.push({ over, dir, zone: 'flip', flips, power, turn: 1 });
for (const [over, dir] of OVER) for (const turn of [1, -1]) for (const [flips, power] of [[1, 0.30], [2, 0.64]]) kinds.push({ over, dir, zone: 'both', flips, power, turn });
for (const zone of ['spin', 'cork']) for (const turn of [1, -1]) for (const [half, power] of [[1, 0.12], [2, 0.26], [3, 0.42], [4, 0.60], [5, 0.80], [6, 1]]) if (zone === 'spin' || half > 1) kinds.push({ zone, half, power, turn, dir: [1, 0] });

function attempt(k, sigma, { grab = false, storm = 1 } = {}) {
  const f = makeFlight(k); const all = levels(f); const l = k.zone === 'flip' || k.zone === 'both' ? all.find((x) => x.flips === k.flips) : all[k.half - 1]; if (!l || l.t > f.T) return null;
  const t = l.t + gauss() * sigma; if (t > f.T + LATE) return { bail: 'late', id: 'air' };
  const v = judge(f, Math.min(t, f.T), { grab, storm }); const spin = v.level.deg - 360 * v.level.flips; const dir = k.turn > 0 ? 'fs' : 'bs';
  const id = trickId({ flips: v.level.flips, spin, dir, over: k.over, cork: k.zone === 'cork' && spin >= 360 }); return v.bail ? { id, bail: v.bail } : { id, landing: v.landing, grab: grab ? 'indy' : null, switched: false };
}
const idOf = (k) => { const l = k.zone === 'flip' || k.zone === 'both' ? levels(makeFlight(k)).find((x) => x.flips === k.flips) : levels(makeFlight(k))[k.half - 1]; const spin = l.deg - 360 * l.flips; return trickId({ flips: l.flips, spin, dir: k.turn > 0 ? 'fs' : 'bs', over: k.over, cork: k.zone === 'cork' && spin >= 360 }); };
const doable = kinds.filter((k) => attempt(k, 0)?.landing); const shuffled = (a) => a.map((x) => [rnd(), x]).sort((p, q) => p[0] - q[0]).map((x) => x[1]);
const flips = (n) => doable.filter((k) => k.zone === 'flip' && k.flips === n); const upTo = (p) => doable.filter((k) => basePoints(idOf(k)) <= p);

const PLANS = {
  'eight different easy ones': () => { const list = shuffled(upTo(300)); return (i) => [list[i % list.length]]; },
  'one trick, new grab each time': () => { const k = flips(1)[0]; return () => [k, { grab: true }]; },
  'triples in four directions': () => (i) => [flips(3)[i % 4]],
  'build up, then doubles': () => { const a = shuffled(upTo(300)); const b = shuffled(flips(2)); return (i) => [i < 4 ? a[i] : b[i % 4]]; },
  'build up, big finish': () => { const a = shuffled(upTo(420)); const b = shuffled(flips(2)); return (i) => [i < 5 ? a[i] : i < 7 ? b[i - 5] : flips(3)[0]]; },
  'whatever, no plan': () => () => [doable[Math.floor(rnd() * doable.length)]],
};
const median = (a) => a.sort((x, y) => x - y)[a.length >> 1]; const pad = (s, n) => String(s).padStart(n);

console.log('Park Lap, median score'); console.log(' '.repeat(33) + Object.keys(PLAYERS).map((p) => pad(p, 15)).join(''));
for (const [name, plan] of Object.entries(PLANS)) console.log(name.padEnd(33) + Object.values(PLAYERS).map((s) => { const out = []; for (let n = 0; n < N; n++) { const r = new Run('lap'); const next = plan(); while (!r.over) { const [k, o] = next(r.n); r.add(attempt(k, s, o)); } out.push(r.total); } const m = median(out); return pad(`${m} ${gradeRun('lap', m, 'flick').sign[0]}`, 15); }).join(''));

console.log('\nLast Chair: tricks from the lowest open trail, never the same twice in a row'); for (const [p, s] of Object.entries(PLAYERS)) {
  const len = []; const sum = []; const pay = []; for (let n = 0; n < N; n++) { const r = new Run('chair'); let last = []; while (!r.over && r.n < 400) { const open = doable.filter((k) => ['green', 'blue', 'black', 'double'].indexOf(rating(idOf(k))) >= ['green', 'blue', 'black', 'double'].indexOf(lowestOpen(r.n)) && !last.includes(k)); const k = shuffled(open).sort((a, b) => basePoints(idOf(a)) - basePoints(idOf(b)))[0]; last = [...last.slice(-5), k]; r.add(attempt(k, s, { storm: stormAt(r.n) })); } len.push(r.n); sum.push(r.total); pay.push(r.flakes); }
  console.log(`${p.padEnd(15)} ${pad(median(len), 4)} jumps ${pad(median(sum), 8)} points (${gradeRun('chair', median(sum), 'flick').sign}) ${pad(median(pay), 4)} flakes, longest ${Math.max(...len)}`);
}

console.log('\nHalf an hour of laps at 65 s each, building up to a finish'); for (const [p, s] of Object.entries(PLAYERS)) { let flakes = 0; const M = 27 * 40; for (let n = 0; n < M; n++) { const r = new Run('lap'); const next = PLANS[s > 0.06 ? 'eight different easy ones' : 'build up, big finish'](); while (!r.over) { const [k, o] = next(r.n); r.add(attempt(k, s, o)); } flakes += r.flakes; } console.log(`${p.padEnd(15)} ${Math.round(flakes / 40)} flakes from laps`); }
