import test from 'node:test';
import assert from 'node:assert/strict';
import { GRADES, MODES, Run, gradeRun, isOpen, lowestOpen, score, stormAt } from '../src/game/rules.js';
import { DOGS, Snow, dogLine, dogThrow, formAfter, STORM_ON } from '../src/game/snow.js';
import { QUESTS, dayKey, dealQuests, feedPass, passFor } from '../src/game/quests.js';
import { cleanName, decodeLine, encodeLine } from '../src/game/line.js';
import { ALL_IDS, basePoints, rating, trickName } from '../src/core/tricks.js';
import { SKIES, stormy } from '../src/scene/world.js';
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

test('repeating a trick pays less each time, whatever the hands are doing', () => {
  const a = J('back1'); const pts = [];
  const seen = []; for (let i = 0; i < 4; i++) { pts.push(score(a, seen).points); seen.push({ ...a, switched: undefined }); }
  assert.deepEqual(pts, [250, 150, 80, 30]);
  const grabs = ['indy', 'mute', 'melon', 'stale', 'nose', 'tail'].map((grab, i, all) => score(J('back1', { grab }), all.slice(0, i).map((g) => J('back1', { grab: g }))).points); assert.ok(grabs[3] < grabs[0] * 0.2, `a new grab does not make an old trick new: ${grabs.join()}`);
  assert.equal(score(J('back1'), [J('back1'), ...['wild1', 'tame1', 'front1', 'back2', 'front2', 'wild2'].map((id) => J(id))]).points, 250, 'after six others it is worth doing again');
});

test('Park Lap ends after eight jumps and the last one counts half as much again', () => {
  const r = new Run('lap'); const ids = ['spin-bs-180', 'spin-fs-180', 'spin-bs-360', 'spin-fs-360', 'back1', 'front1', 'wild1', 'tame1'];
  ids.forEach((id, i) => { assert.equal(r.over, false); const o = r.add(J(id)); assert.equal(o.over, i === 7); });
  assert.equal(r.jumps[7].parts.at(-1).label, 'Money booter');
  assert.equal(r.jumps[7].points, 300 * 5 * 1.5);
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

test('once every trail is closed the storm asks for tidier and tidier landings, and looks it', () => {
  assert.equal(stormAt(0), 1); let was = 1; for (let n = 1; n < 80; n++) { const s = stormAt(n); assert.ok(s <= was && s >= 0.35, String(n)); was = s; } assert.equal(was, 0.35);
  const r = new Run('chair'); let looks = 0; assert.deepEqual([r.storm, r.weather], [1, 0]);
  while (r.n < 45) { r.add(J(['back3', 'front3', 'wild3', 'tame3'][r.n % 4])); assert.equal(r.storm < 1, r.n >= 15, `jump ${r.n + 1}`); assert.ok(r.weather >= looks && r.weather <= 1, 'it only gets worse'); looks = r.weather; }
  assert.equal(r.over, false); assert.ok(looks > 0.99); assert.deepEqual([new Run('lap').storm, new Run('lap').weather], [1, 0]);
});

test('grades rise with the total, and flicking and throwing each have their own', () => {
  assert.equal(gradeRun('lap', 0).sign, 'green'); assert.equal(gradeRun('lap', 7000).sign, 'black'); assert.equal(gradeRun('lap', 7000, 'flick').sign, 'blue'); assert.equal(gradeRun('lap', 99999).next, null); assert.equal(gradeRun('chair', 9999, 'flick').next, 10000);
  for (const c of Object.values(GRADES)) for (const t of Object.values(c)) assert.deepEqual(t, [...t].sort((a, b) => a - b));
});

test('variety beats one trick done over and over, and a run never pays a fortune', () => {
  const run = (ids, o = {}) => { const r = new Run('lap', { control: 'flick' }); ids.forEach((id, i) => r.add(J(id, { landing: 'stomped', grab: Array.isArray(o.grab) ? o.grab[i % o.grab.length] : null }))); return r; };
  const easy = run(['spin-bs-360', 'spin-fs-360', 'back1', 'front1', 'wild1', 'tame1', 'back1-bs-180', 'front1-fs-180']); const same = run(Array(8).fill('back3'), { grab: ['indy', 'mute', 'melon', 'stale'] });
  assert.ok(easy.total > same.total * 1.3, `eight easy tricks ${easy.total}, one big trick eight times ${same.total}`);
  const top = run(['back3', 'front3', 'wild3', 'tame3', 'cork-bs-1080', 'cork-fs-1080', 'back2', 'front3'], { grab: ['truck'] }); assert.ok(top.flakes > easy.flakes && top.flakes < 60, `${easy.flakes} and ${top.flakes} flakes`); assert.equal(new Run('lap').flakes, 0);
});

test('lettering can be read under every sky, whatever the weather', () => {
  const light = (hex) => { const [r, g, b] = [1, 3, 5].map((i) => { const v = parseInt(hex.slice(i, i + 2), 16) / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; }; const contrast = (a, b) => { const [x, y] = [light(a), light(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
  for (const [id, sky] of Object.entries(SKIES)) { assert.equal(stormy(sky, 0), sky, 'a clear day is left alone');
    for (let bad = 0; bad <= 1; bad += 0.05) { const p = stormy(sky, bad); const at = `${id} at ${bad.toFixed(2)}`; assert.ok(Math.max(contrast(p.ink, p.sky[1]), contrast(p.paper, p.sky[1])) >= 4.5, `the score, ${at}`); assert.ok(contrast(p.ink, p.snow[0]) >= 7, `the trick's name, ${at}`); for (const c of [...p.sky, ...p.peak, ...p.wood, ...p.snow, p.sun.color, p.sun.glow, p.cable]) assert.match(c, /^#[0-9a-f]{6}$/, at); } }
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

test('S.N.O.W.: a long game brings a storm in, and then a missed set costs a letter too', () => {
  const g = new Snow([{ name: 'A' }, { name: 'B' }]); const miss = () => g.play({ id: 'wild1', bail: 'edge' }); const seen = [];
  for (let i = 0; i < STORM_ON; i++) { assert.deepEqual([g.storm, g.weather], [1, 0]); const o = miss(); assert.equal(o.kind, 'missed-set'); assert.equal(o.letter, undefined); seen.push(!!o.stormy); }
  assert.deepEqual([seen.filter(Boolean).length, seen.at(-1)], [1, true], 'the jump that brings it in says so, once');
  let n = 0; let was = 1; while (!g.over) { assert.ok(g.storm < was && g.weather >= 0.5, 'and the marks shrink with every jump'); was = g.storm; const who = g.turn; const o = miss(); n++; assert.equal(o.kind, 'missed-set'); assert.equal(o.letter, 'SNOW'[g.players[who].letters - 1]); assert.equal(o.stormy, false); }
  assert.equal(n, 7); assert.equal(g.winner, 1, 'whoever missed first is out first');
  const h = new Snow([{ name: 'A' }, { name: 'B' }]); for (let i = 0; i < STORM_ON; i++) h.play({ id: 'wild1', bail: 'edge' });
  assert.equal(h.play(J('back1')).letter, undefined, 'a set that lands costs nothing'); assert.equal(h.play(J('back1')).kind, 'matched'); assert.equal(h.play(J('back1')).letter, 'S', 'the same trick again does'); assert.equal(h.turn, 1);
});

// What a storm leaves of a rider's chance: the marks are narrower, and a sure hand feels it least.
const inWind = (p, storm) => 1 - (1 - p) ** storm;

test('S.N.O.W. ends between two riders who hardly ever miss', () => {
  for (const p of [0.9, 0.97, 0.995]) {
    const rnd = mulberry(5); const long = []; for (let k = 0; k < 300; k++) {
      const g = new Snow([{ name: 'A' }, { name: 'B' }]); while (!g.over) { assert.ok(g.log.length < 250, 'and not next week'); const want = g.phase === 'match' ? g.target.id : ALL_IDS.filter((i) => i !== 'air' && !g.used.includes(i))[0] || 'back1'; g.play(rnd() < inWind(p, g.storm) ? J(want) : { id: want, bail: 'edge' }); } long.push(g.log.length);
    }
    long.sort((a, b) => a - b); assert.ok(long[150] < 90, `with ${p} a middling game takes ${long[150]} jumps`);
  }
});

test('every dog plays a whole game, and harder dogs win more', () => {
  const rate = {};
  for (const level of Object.keys(DOGS)) {
    const rnd = mulberry(7); let wins = 0; const N = 400;
    for (let k = 0; k < N; k++) {
      const g = new Snow([{ name: 'You' }, { name: 'Dog', dog: true }]); let n = 0;
      while (!g.over) {
        const j = g.turn === 1 ? dogThrow(g, level, { rnd }) : (() => { const want = g.phase === 'match' ? g.target.id : ALL_IDS.filter((i) => ['green', 'blue', 'black'].includes(rating(i)) && i !== 'air' && !g.used.includes(i))[Math.floor(rnd() * 12)]; const p = { green: 0.9, blue: 0.75, black: 0.5, double: 0.2 }[rating(want)]; return rnd() < inWind(p, g.storm) ? J(want) : { id: want, bail: 'edge' }; })();
        const o = g.play(j); assert.ok(dogLine(o, 1, rnd).length > 0); assert.ok(++n < 400, 'game never ended');
      }
      wins += g.winner === 1;
    }
    rate[level] = wins / N;
  }
  assert.ok(rate.puppy < rate.good && rate.good < rate.bad, JSON.stringify(rate));
  assert.ok(rate.puppy < 0.45 && rate.bad > 0.6, JSON.stringify(rate));
});

test('a dog learns from the riders he meets, so he stays beatable and stays worth beating', () => {
  // How often three quite different riders land a trick of each colour.
  const RIDERS = { new: { green: 0.75, blue: 0.5, black: 0.2, double: 0.05 }, handy: { green: 0.92, blue: 0.8, black: 0.55, double: 0.25 }, expert: { green: 0.99, blue: 0.96, black: 0.88, double: 0.65 } };
  const SETS = { new: ['green', 'blue'], handy: ['blue', 'black'], expert: ['black', 'double'] };
  for (const level of Object.keys(DOGS)) for (const [who, lands] of Object.entries(RIDERS)) {
    const rnd = mulberry(11); let form = 0; let wins = 0; const N = 600; const own = ALL_IDS.filter((id) => id !== 'air' && SETS[who].includes(rating(id)));
    for (let k = 0; k < N + 40; k++) {
      const g = new Snow([{ name: 'You' }, { name: 'Dog', dog: true }]); let n = 0;
      while (!g.over && n++ < 400) { if (g.turn === 1) { g.play(dogThrow(g, level, { rnd, form })); continue; } const fresh = own.filter((id) => !g.used.includes(id)); const want = g.phase === 'match' ? g.target.id : fresh[Math.floor(rnd() * fresh.length)] || own[0]; g.play(rnd() < inWind(lands[rating(want)], g.storm) ? J(want) : { id: want, bail: 'edge' }); }
      assert.ok(g.over, 'a game always ends'); const won = g.winner === 0; form = formAfter(level, form, won); if (k >= 40) wins += won;
    }
    // A puppy can only grow up so much, so an expert may beat him more often than planned.
    const want = DOGS[level].down / (DOGS[level].up + DOGS[level].down); const off = wins / N - want; assert.ok(off > -0.12 && off < (who === 'expert' && level === 'puppy' ? 0.18 : 0.12), `${who} beats ${level} ${Math.round((100 * wins) / N)}% of the time, meant to be ${Math.round(100 * want)}%`);
  }
  assert.equal(formAfter('good', 3.9, true), 4); assert.equal(formAfter('good', undefined, false), -0.5);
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
