import { simulateThrow, mulberry } from '../src/core/sim.js';
import { classify, gradeLanding } from '../src/core/tricks.js';
import { detect, truthOf, randomThrow } from './montecarlo.mjs';
// node tools/degrade.mjs [count] [mode name]: one mode, or all of them.
const N = +(process.argv[2] || 400);
const only = process.argv[3];
const quant = (v, s) => Math.round(v / s) * s;
const modes = {
  clean: (s) => s,
  'accel 1 sample late': (s) => s.map((p, i) => ({ ...p, a: s[Math.max(0, i - 1)].a })),
  'accel 1 sample early': (s) => s.map((p, i) => ({ ...p, a: s[Math.min(s.length - 1, i + 1)].a })),
  'rounded 0.1': (s) => s.map((p) => ({ t: p.t, a: p.a.map((v) => quant(v, 0.1)), w: p.w.map((v) => quant(v, 0.1 * Math.PI / 180)) })),
  '50 Hz sensor polled at 60': (s) => { const out = []; let k = 0; for (let t = 0; t < s[s.length - 1].t; t += 1 / 60) { while (k + 1 < s.length && s[k + 1].t <= quant(t - 0.01, 0.02)) k++; out.push({ ...s[k], t }); } return out; },
  'timestamps off by up to 7 ms': (s, r) => { let last = 0; return s.map((p) => { last = Math.max(last + 0.0005, p.t + (r() - 0.5) * 0.014); return { ...p, t: last }; }); },
  'frames bunched in pairs': (s) => s.map((p, i) => ({ ...p, t: i % 2 ? p.t : p.t + 0.014 })).map((p, i, a) => ({ ...p, t: i && p.t <= a[i - 1].t ? a[i - 1].t + 0.0003 : p.t })),
  '30 Hz': (s) => s.filter((_, i) => i % 2 === 0),
  '8% lost': (s, r) => s.filter(() => r() > 0.08),
};
for (const [name, f] of Object.entries(modes)) {
  if (only && only !== name) continue;
  const rnd = mulberry(7); const row = [];
  for (const kind of ['spin', 'roll', 'pitch', 'tumble']) {
    let ok = 0; let miss = 0; let land = 0;
    for (let i = 0; i < N; i++) {
      const sim = randomThrow(rnd, kind); const truth = truthOf(sim);
      if (gradeLanding(truth).bail) continue; land++;
      const res = detect(f(sim.samples, rnd));
      if (!res.catches.length) { miss++; continue; }
      if (classify(res.catches[0].path).id === truth.id) ok++;
    }
    row.push(`${kind} ${(100 * ok / land).toFixed(1)}% (missed ${(100 * miss / land).toFixed(1)}%)`);
  }
  console.log(name.padEnd(30), row.join('  '));
}
