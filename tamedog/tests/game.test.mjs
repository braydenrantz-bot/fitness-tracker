import test from 'node:test';
import assert from 'node:assert/strict';
import { MODES, Run, gradeRun, isOpen, lowestOpen, score } from '../src/game/rules.js';
import { DOGS, Snow, dogLine, dogThrow } from '../src/game/snow.js';
import { QUESTS, dayKey, dealQuests, feedPass, passFor } from '../src/game/quests.js';
import { cleanName, decodeLine, encodeLine } from '../src/game/line.js';
import { ALL_IDS, basePoints, rating, trickName } from '../src/core/tricks.js';
import { mulberry } from '../src/core/sim.js';

const J = (id, o = {}) => ({ id, landing: 'clean', ...o });

test('a clean first trick scores its base value', () => {
  for (const id of ALL_IDS) assert.equal(score(J(id)).points, basePoints(id), id);
});

test('landing, grab, switch and flow multiply', () => {
  const s = score(J('spin-bs-360', { landing: 'stomped', grab: 'indy', switched: true }), [], { flow: 3 });
  assert.equal(s.points, Math.round((200 * 1.2 * 1.25 * 1.2 * 3) / 10) * 10);
  assert.deepEqual(s.parts.map((p) => p.label), ['Stomped', 'Indy', 'Switch', 'Flow']);
});

test('repeating a trick pays less each time, a new grab softens it', () => {
  const a = J('back1'); const pts = [];
  const seen = []; for (let i = 0; i < 4; i++) { pts.push(score(a, seen).points); seen.push({ ...a, switched: undefined }); }
  assert.ok(pts[0] > pts[1] && pts[1] > pts[2] && pts[2] > pts[3], pts.join());
  assert.equal(score(J('back1', { grab: 'indy' }), [a]).points, Math.round((250 * 1.25 * 0.8) / 10) * 10);
});

test('Park Lap ends after eight jumps and the last one counts double', () => {
  const r = new Run('lap'); const ids = ['spin-bs-180', 'spin-fs-180', 'spin-bs-360', 'spin-fs-360', 'back1', 'front1', 'wild1', 'tame1'];
  ids.forEach((id, i) => { assert.equal(r.over, false); const o = r.add(J(id)); assert.equal(o.over, i === 7); });
  assert.equal(r.jumps[7].parts.at(-1).label, 'Money booter');
  assert.equal(r.jumps[7].points, 300 * 5 * 2);
  assert.equal(r.total, r.jumps.reduce((s, j) => s + j.points, 0));
  assert.throws(() => r.add(J('air')));
});

test('flow climbs with new tricks, holds on a sketchy one, resets on a bail', () => {
  const r = new Run('lap');
  assert.equal(r.add(J('spin-bs-180')).flowNext, 2);
  assert.equal(r.add(J('spin-fs-180', { landing: 'sketchy' })).flowNext, 2);
  assert.equal(r.add(J('back1')).flowNext, 3);
  assert.equal(r.add(J('back1')).flowNext, 3, 'a repeat does not build flow');
  assert.equal(r.add({ id: 'wild1', bail: 'edge' }).flowNext, 1);
});

test('Last Chair closes trails as the storm comes in, so every run ends', () => {
  assert.equal(lowestOpen(0), 'green'); assert.equal(lowestOpen(5), 'blue'); assert.equal(lowestOpen(10), 'black'); assert.equal(lowestOpen(40), 'double');
  assert.equal(isOpen('spin-bs-180', 4), true); assert.equal(isOpen('spin-bs-180', 5), false);
  const r = new Run('chair'); let n = 0; const easy = ALL_IDS.filter((id) => rating(id) === 'green');
  while (!r.over) { r.add(J(easy[n % easy.length])); n++; assert.ok(n < 60); }
  assert.equal(n, 8, 'five open jumps, then three strikes for riding a closed trail');
});

test('grades rise with the total', () => {
  assert.equal(gradeRun('lap', 0).sign, 'green'); assert.equal(gradeRun('lap', 7000).sign, 'black'); assert.equal(gradeRun('lap', 99999).next, null);
});

test('S.N.O.W.: set, match, letters, passing the snow, and an end', () => {
  const g = new Snow([{ name: 'A' }, { name: 'B' }]);
  assert.equal(g.play(J('back1')).kind, 'set'); assert.equal(g.turn, 1);
  assert.equal(g.play(J('back1')).kind, 'matched'); assert.equal(g.turn, 0, 'setter keeps the snow');
  assert.equal(g.play(J('back1')).kind, 'used'); assert.equal(g.turn, 1);
  assert.equal(g.play({ id: 'wild1', bail: 'edge' }).kind, 'missed-set'); assert.equal(g.turn, 0);
  for (let i = 0; i < 4; i++) { assert.equal(g.play(J(['spin-bs-360', 'spin-fs-360', 'front1', 'tame1'][i])).kind, 'set'); const o = g.play(J('air')); assert.equal(o.kind, 'letter'); assert.equal(o.letter, 'SNOW'[i]); }
  assert.equal(g.over, true); assert.equal(g.winner, 0);
});

test('every dog plays a whole game, and harder dogs win more', () => {
  const rate = {};
  for (const level of Object.keys(DOGS)) {
    const rnd = mulberry(7); let wins = 0; const N = 400;
    for (let k = 0; k < N; k++) {
      const g = new Snow([{ name: 'You' }, { name: 'Dog', dog: true }]); let n = 0;
      while (!g.over) {
        const j = g.turn === 1 ? dogThrow(g, level, rnd) : (() => { const want = g.phase === 'match' ? g.target.id : ALL_IDS.filter((i) => ['green', 'blue', 'black'].includes(rating(i)) && i !== 'air' && !g.used.includes(i))[Math.floor(rnd() * 12)]; const p = { green: 0.9, blue: 0.75, black: 0.5, double: 0.2 }[rating(want)]; return rnd() < p ? J(want) : { id: want, bail: 'edge' }; })();
        const o = g.play(j); assert.ok(dogLine(o, 1, rnd).length > 0); assert.ok(++n < 400, 'game never ended');
      }
      wins += g.winner === 1;
    }
    rate[level] = wins / N;
  }
  assert.ok(rate.puppy < rate.good && rate.good < rate.bad, JSON.stringify(rate));
  assert.ok(rate.puppy < 0.45 && rate.bad > 0.6, JSON.stringify(rate));
});

test('the pass deals one quest per tier, the same for everyone on a day', () => {
  for (let d = 1; d <= 28; d++) { const k = `2027-01-${String(d).padStart(2, '0')}`; const a = dealQuests(k); assert.deepEqual(a, dealQuests(k)); assert.deepEqual(a.map((i) => QUESTS[i].tier), [0, 1, 2]); }
});

test('quests count up, finish once, and a full pass builds a streak', () => {
  let p = passFor(null, '2026-12-23'); p.ids = ['stomp5', 'grabs3', 'dogs2'];
  const jump = (id, o) => feedPass(p, { type: 'jump', jump: J(id, o) });
  for (let i = 0; i < 4; i++) assert.equal(jump('back1', { landing: 'stomped', grab: 'indy' }).length, 0);
  assert.deepEqual(jump('back1', { landing: 'stomped', grab: 'mute' }).map((q) => q.id), ['stomp5']);
  assert.deepEqual(jump('wild1', { landing: 'stomped', grab: 'nose' }).map((q) => q.id), ['grabs3']);
  const last = jump('tame1'); assert.deepEqual(last.map((q) => q.id), ['dogs2', 'all']); assert.equal(p.streak, 1);
  const next = passFor(p, '2026-12-24'); assert.equal(next.streak, 1); assert.equal(next.done.length, 0);
  assert.equal(passFor(p, '2026-12-26').streak, 0, 'a missed day breaks it');
  assert.equal(passFor(p, '2026-12-23'), p); assert.match(dayKey(), /^\d{4}-\d\d-\d\d$/);
});

test('a lap survives the trip through a code, and the score is recomputed', () => {
  const rnd = mulberry(3); const pick = (a) => a[Math.floor(rnd() * a.length)];
  for (let k = 0; k < 300; k++) {
    const run = new Run('lap', { control: pick(['throw', 'flick']) });
    while (!run.over) run.add(rnd() < 0.2 ? { id: pick(ALL_IDS), bail: 'edge' } : J(pick(ALL_IDS), { landing: pick(['sketchy', 'clean', 'stomped']), grab: pick([null, 'indy', 'truck', 'method']), switched: rnd() < 0.3 }));
    const code = encodeLine(run, 'Brayden'); assert.match(code, /^[0-9A-Z]+$/); assert.ok(code.length < 45);
    const d = decodeLine(code); assert.equal(d.name, 'BRAYDEN'); assert.equal(d.total, run.total); assert.equal(d.control, run.control);
    assert.deepEqual(d.jumps.map((j) => trickName(j.id, j.switched)), run.jumps.map((j) => trickName(j.id, j.switched)));
  }
});

test('damaged or hostile codes are refused', () => {
  const run = new Run('lap'); while (!run.over) run.add(J('back1')); const code = encodeLine(run, 'x');
  let passed = 0; for (let i = 0; i < code.length; i++) { const c = code.slice(0, i) + (code[i] === '7' ? '8' : '7') + code.slice(i + 1); if (decodeLine(c)) passed++; }
  assert.ok(passed <= 1, `${passed} single-character errors slipped through`);
  for (const bad of ['', null, undefined, 'x', '<img src=x onerror=alert(1)>', 'Z'.repeat(40), code + '0', code.slice(1), {}]) assert.equal(decodeLine(bad), null);
  assert.equal(cleanName('<b>Zoë!!</b> 9999'), 'BZOEB'); assert.ok(MODES.lap.jumps === 8);
});
