// Stress test: random throws, compared with the same trick namer run on the
// true, noise-free motion.  node tools/montecarlo.mjs [count]
import { simulateThrow, simulateHand, mulberry, PHONE_INERTIA } from '../src/core/sim.js';
import { FlightDetector } from '../src/core/flight.js';
import { classify, gradeLanding } from '../src/core/tricks.js';
import { RAD, qMul, heading, yawQuat } from '../src/core/quat.js';

export function detect(samples) {
  const out = { catches: [], noair: 0, drops: 0, launches: 0 };
  const d = new FlightDetector({
    launch: () => out.launches++, catch: (r) => out.catches.push(r), drop: () => out.drops++, noair: () => out.noair++,
  });
  samples.forEach((s) => d.push(s));
  return out;
}

// Sharp truth: 2000 Hz motion from rest to just after the catch.
export function truthOf(sim) {
  const path = [];
  const first = sim.truth.find((p) => p.t >= sim.start - 0.01);
  const undo = yawQuat(-heading(first.q)); // headings count from how it was held
  for (let i = 0; i < sim.truth.length; i += 4) {
    const p = sim.truth[i];
    if (p.t < first.t || p.t > sim.caught + 0.13) continue;
    path.push({ t: p.t, q: qMul(undo, p.q), w: p.w });
  }
  return classify(path);
}

export function randomThrow(rnd, kind) {
  const air = 0.28 + rnd() * 0.45;
  const push = 0.07 + rnd() * 0.1;
  const grip = 0.025 + rnd() * 0.06;
  const eff = air + push / 2 + grip * 0.9;
  let axis; let deg;
  const tiny = () => (rnd() - 0.5) * 0.12;
  if (kind === 'spin') { deg = 180 * (1 + Math.floor(rnd() * 5)); axis = [tiny(), tiny(), rnd() < 0.5 ? 1 : -1]; }
  else if (kind === 'roll') { deg = 360 * (1 + Math.floor(rnd() * 2)); axis = [tiny(), rnd() < 0.5 ? 1 : -1, tiny()]; }
  else if (kind === 'pitch') { deg = 360; axis = [rnd() < 0.5 ? 1 : -1, tiny() * 0.3, tiny() * 0.3]; }
  else { deg = 300 + rnd() * 700; axis = [rnd() - 0.5, (rnd() - 0.5) * 1.6, (rnd() - 0.5) * 2.4]; }
  const l = Math.hypot(...axis);
  deg += (rnd() - 0.5) * 40;
  const w = Math.min((deg * RAD) / eff, 1900 * RAD);
  const inertia = PHONE_INERTIA.map((v) => v * (0.93 + rnd() * 0.14));
  return simulateThrow({
    w0: axis.map((v) => (v / l) * w), air, push, grip, inertia, seed: Math.floor(rnd() * 1e9),
    tilt: [(rnd() - 0.2) * 0.5, (rnd() - 0.5) * 0.25], lever: [(rnd() - 0.5) * 0.05, (rnd() - 0.2) * 0.09, 0],
    impact: 25 + rnd() * 60, windup: rnd() < 0.3 ? rnd() * 0.7 : 0, noise: 1.5, heading0: (rnd() - 0.5) * 6,
  });
}

if (process.argv[1].endsWith('montecarlo.mjs')) {
  const N = +(process.argv[2] || 1500);
  const rnd = mulberry(42);
  for (const kind of ['spin', 'roll', 'pitch', 'tumble']) {
    let ok = 0; let miss = 0; let wrong = 0; let extra = 0; let landed = 0; let landedOk = 0; const bad = {};
    for (let i = 0; i < N; i++) {
      const sim = randomThrow(rnd, kind);
      if (rnd() < 0.3) sim.samples = sim.samples.filter(() => rnd() > 0.03); // lost samples
      const truth = truthOf(sim);
      const res = detect(sim.samples);
      if (res.catches.length > 1) extra++;
      if (!res.catches.length) { miss++; continue; }
      const c = classify(res.catches[0].path);
      const good = c.id === truth.id;
      if (good) ok++; else { wrong++; const k = `${truth.id} -> ${c.id}`; bad[k] = (bad[k] || 0) + 1; }
      if (!gradeLanding(truth).bail) { landed++; if (good) landedOk++; }
    }
    console.log(kind.padEnd(7), `named right ${(100 * ok / N).toFixed(1)}%  missed ${(100 * miss / N).toFixed(1)}%  wrong ${(100 * wrong / N).toFixed(1)}%  extra ${extra}  | when it lands properly: ${(100 * landedOk / landed).toFixed(1)}% of ${landed}`);
    console.log('   ', Object.entries(bad).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([k, v]) => `${k} (${v})`).join(', '));
  }
  let fooled = 0; const M = N;
  for (let i = 0; i < M; i++) {
    const res = detect(simulateHand({ seed: i, axis: [rnd() - 0.5, rnd() - 0.5, rnd() - 0.5], turn: 1 + rnd() * 6, time: 0.25 + rnd() * 0.6, shake: rnd() * 20 }).samples);
    if (res.catches.length) fooled++;
  }
  console.log(`in-hand waving counted as a throw: ${(100 * fooled / M).toFixed(2)}%`);
}
