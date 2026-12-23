import { simulateThrow, simulateHand } from '../src/core/sim.js';
import { FlightDetector } from '../src/core/flight.js';
import { classify, trickName, gradeLanding } from '../src/core/tricks.js';
import { RAD } from '../src/core/quat.js';
const run = (sim) => { const ev = []; const d = new FlightDetector({ launch: (x) => ev.push(['launch', x.t.toFixed(2)]), catch: (r) => { const c = classify(r.path); ev.push(['catch', trickName(c.id), 'off', c.off.toFixed(0), 'tilt', c.endTilt.toFixed(0), 'air', r.air.toFixed(2), 'res', r.residual.toFixed(2), JSON.stringify(gradeLanding(c))]); }, drop: () => ev.push(['drop']), noair: (x) => ev.push(['noair', x.why]) }); sim.samples.forEach((s) => d.push(s)); return ev; };
const T = (deg, air, push = 0.11, grip = 0.05) => (deg * RAD) / (air + push / 2 + grip * 0.93);
for (const [n, axis, deg] of [['fs180', [0, 0, 1], 180], ['bs180', [0, 0, -1], 180], ['fs360', [0, 0, 1], 360], ['bs540', [0, 0, -1], 540], ['fs720', [0, 0, 1], 720], ['fs900', [0, 0, 1], 900], ['back', [0, -1, 0], 360], ['front', [0, 1, 0], 360], ['wild', [1, 0, 0], 360], ['tame', [-1, 0, 0], 360], ['back2', [0, -1, 0], 720], ['straight', [0, 0, 1], 0]]) {
  const air = 0.45; const w = T(deg, air);
  const out = run(simulateThrow({ w0: axis.map((v) => v * w), air, seed: 3 }));
  console.log(n.padEnd(9), out.map((e) => e.join(' ')).join(' | '));
}
for (const [n, o] of [['hand spin 360/0.5s', { axis: [0, 0, 1], turn: 6.28, time: 0.5 }], ['hand spin 360/0.3s', { axis: [0, 0, 1], turn: 6.28, time: 0.3 }], ['hand roll 360/.4', { axis: [0, 1, 0], turn: 6.28, time: 0.4 }], ['hand roll 180/.25', { axis: [0, 1, 0], turn: 3.14, time: 0.25 }], ['shake', { axis: [1, 0, 0], turn: 0.5, time: 0.6, shake: 25 }]]) console.log(n.padEnd(20), run(simulateHand(o)).map((e) => e.join(' ')).join(' | ') || '(nothing)');
