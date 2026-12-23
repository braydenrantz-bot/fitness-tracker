// Plays the real game in a real browser. Throws are simulated with rigid-body
// physics and fed in as devicemotion events; swipes and taps are real pointers.
// Needs Playwright with Chromium. Run: node tests/browser/play.cjs [part of a name, or a pattern]

const http = require('http'); const fs = require('fs'); const path = require('path'); const assert = require('assert/strict');
const { chromium, devices } = require('playwright');

const ROOT = path.join(__dirname, '../..'); const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' };
const changed = new Map(); // address -> text, to play a new release
const server = http.createServer((q, r) => { let f = decodeURIComponent(q.url.split('?')[0]).replace(/^\/release\d*\//, (m) => { q.release = m.slice(0, -1); return '/'; }); if (f.endsWith('/')) f += 'index.html'; const p = path.join(ROOT, f); const other = changed.get(q.release + f); if (other !== undefined) { r.writeHead(200, { 'Content-Type': TYPES[path.extname(p)], 'Cache-Control': 'no-store' }); r.end(other); return; } if (!p.startsWith(ROOT) || !fs.existsSync(p)) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'Content-Type': TYPES[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); fs.createReadStream(p).pipe(r); });
let base; let browser; const tests = []; const test = (name, f) => tests.push({ name, f });

// Runs in the page: a pretend phone lying in a hand, that can be thrown.
function pretendPhone({ sign, permission }) {
  const DEG = 180 / Math.PI; let clock = 1; let timer = 0;
  window.__asked = 0; if (permission) { window.DeviceMotionEvent = window.DeviceMotionEvent || class {}; window.DeviceMotionEvent.requestPermission = async () => { window.__asked++; return permission; }; }
  const send = (t, a, w) => { const e = new Event('devicemotion'); Object.defineProperties(e, { timeStamp: { value: t * 1000 }, accelerationIncludingGravity: { value: { x: a[0] * sign, y: a[1] * sign, z: a[2] * sign } }, rotationRate: { value: { alpha: w[0] * DEG, beta: w[1] * DEG, gamma: w[2] * DEG } }, interval: { value: 16 } }); window.dispatchEvent(e); };
  let lean = 0.2; let face = 1; const still = () => { clock += 1 / 60; send(clock, [0.05 * Math.sin(clock * 9), lean, face * Math.sqrt(96 - lean * lean)], [0.02 * Math.sin(clock * 11), 0.01, 0.02 * Math.cos(clock * 7)]); };
  window.phone = {
    face(v) { face = v; }, // -1 lies it on its screen
    lean(v) { lean = v; }, // m/s² of gravity along the long side: + when the top edge is raised
    turn(axis, rad, time = 0.6) { this.off(); const n = Math.round(time * 60); for (let i = 0; i < n; i++) { clock += 1 / 60; const w = (rad / time) * (1 - Math.cos((2 * Math.PI * (i + 0.5)) / n)); send(clock, [0, 0.2, 9.8], axis.map((v) => v * w)); } this.on(); },
    on() { clearInterval(timer); timer = setInterval(still, 16); }, off() { clearInterval(timer); },
    async toss(axis, deg, o = {}) {
      this.off(); const { simulateThrow } = await import('./src/core/sim.js'); const air = o.air ?? 0.45; const rate = (deg / DEG) / (air + 0.055 + 0.0465);
      const s = simulateThrow({ w0: axis.map((v) => v * rate), air, seed: 3, ...o }); const t0 = clock + 0.02; let n = 0;
      for (const x of s.samples) { if (o.during && !n && x.t > s.release + 0.1) { n = 1; await o.during(); } send(t0 + x.t, x.a, x.w); clock = t0 + x.t; }
      if (o.again) for (let i = 0; i < 54; i++) { clock += 1 / 60; const up = i < 14; send(clock, up ? [0.1, 0.1, 0.2] : [0.1, 0.2, i < 17 ? 40 : 9.8], up ? [3, 1, 2] : [0.1, 0, 0]); }
      this.on();
    },
  };
}

async function open({ device, viewport, store, hash = '', permission = null, motion = false, draw = false, context = {}, init, at = '', route } = {}) {
  const c = await browser.newContext({ ...(device ? devices[device] : { viewport: viewport || { width: 1280, height: 720 } }), ...context, deviceScaleFactor: 1 });
  if (motion && !permission) await c.grantPermissions(['accelerometer', 'gyroscope']);
  const p = await c.newPage(); p.errors = [];
  p.on('pageerror', (e) => p.errors.push(`${e.message} ${(e.stack || '').split('\n')[1] || ''}`)); p.on('console', (m) => { if (m.type() === 'error') p.errors.push(m.text()); });
  // Software rendering is slow and beside the point in most tests: leave the pictures out.
  if (!draw) await p.addInitScript(() => { for (const k of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) WebGL2RenderingContext.prototype[k] = () => {}; });
  if (motion) await p.addInitScript(pretendPhone, { sign: /iPhone/.test(device) ? -1 : 1, permission });
  if (store) await p.addInitScript((d) => { try { if (!sessionStorage.seeded) { sessionStorage.seeded = 1; localStorage.setItem('tamedog.v1', JSON.stringify(d)); } } catch { /* storage may be off in this test */ } }, store);
  if (init) await p.addInitScript(init);
  if (motion) await p.addInitScript(() => window.phone.on());
  if (route) await p.route(...route);
  await p.goto(`${base}${at}/index.html${hash}`); await p.waitForFunction(() => window.tamedog?.screen && document.getElementById('boot').hidden, null, { timeout: 45000 });
  p.done = async () => { assert.deepEqual(p.errors, [], 'no errors in the console'); await c.close(); };
  return p;
}

const READY = { ready: true, control: 'flick', flakes: 1000 }; const THROWER = { ready: true, control: 'throw' };
const save = (p) => p.evaluate(() => JSON.parse(localStorage.getItem('tamedog.v1')));
const phase = (p, name) => p.waitForFunction((n) => window.tamedog.screen.phase === n, name, { timeout: 15000 });
const poster = async (p) => { await phase(p, 'shown'); return p.evaluate(() => [...document.querySelectorAll('.poster .line span')].map((s) => s.textContent).join(' ')); };
const button = (p, name) => p.getByRole('button', { name }).first();
const SPIN = { left: [0, 0, 1], right: [0, 0, -1], back: [0, -1, 0], front: [0, 1, 0], wild: [1, 0, 0], tame: [-1, 0, 0] };
const toss = (p, dir, deg, o) => p.evaluate(([a, d, o]) => window.phone.toss(a, d, o), [SPIN[dir], deg, o || {}]);

// A swipe with the real pointer against a clock we control, landed when it comes round level.
async function flick(p, from, to, { nth = 0, late = 0, at = [0, 0], ms = 130 } = {}) {
  await phase(p, 'ready'); const g = await p.evaluate(() => { const c = window.tamedog.screen; window.__t = window.__t || 100; c.input.now = () => window.__t; const m = c.input.middle; return { x: m.x, y: m.y, k: c.input.size, w: window.tamedog.rig.w, h: window.tamedog.rig.h }; });
  const P = (a, b, i) => [g.x + (a[0] + (b[0] - a[0]) * i) * g.k, g.y - (a[1] + (b[1] - a[1]) * i) * g.k];
  await p.mouse.move(...P(from, to, 0)); await p.mouse.down(); for (let i = 1; i <= 6; i++) { await p.evaluate((d) => { window.__t += d; }, ms / 6000); await p.mouse.move(...P(from, to, i / 6)); } await p.mouse.up(); await phase(p, 'air');
  await p.evaluate(async ([n, late]) => { const { levels } = await import('./src/input/flick.js'); const i = window.tamedog.screen.input; const l = levels(i.flight); window.__t = i.t0 + l[Math.min(n, l.length - 1)].t + 0.03 + (late * 180) / Math.abs(i.flight.flip || i.flight.spin); }, [nth, late]);
  await p.mouse.click(g.w / 2 + at[0] * g.w / 2, g.h / 2 - at[1] * g.h / 2); return poster(p);
}

// ------------------------------------------------------------------------

test('first run on an iPhone: from the welcome card to a first landed throw', async () => {
  const p = await open({ device: 'iPhone 13', motion: true, permission: 'granted' });
  await button(p, 'Throw my phone').click(); await p.getByText('Before you throw it').waitFor(); await button(p, /something soft/).click();
  await p.getByText('Which foot goes first?').waitFor(); assert.equal(await p.evaluate(() => window.__asked), 1, 'asked for the sensors once'); await button(p, /Goofy/).click();
  await p.waitForFunction(() => window.tamedog.screen.mode === 'free', null, { timeout: 8000 }); // the level check passes by itself
  await phase(p, 'ready'); assert.match(await p.locator('.ask').innerText(), /First jump/); assert.match(await p.locator('.prompt').innerText(), /half a turn/);
  await toss(p, 'left', 180); assert.equal(await poster(p), 'Backside 180', 'goofy riders turn left for backside');
  await p.waitForFunction(() => document.querySelector('.home'), null, { timeout: 9000 }); await p.getByText('Not bad.').waitFor();
  const s = await save(p); assert.equal(s.ready, true); assert.equal(s.stance, 'goofy'); assert.equal(s.control, 'throw'); assert.equal(s.tricks['spin-bs-180'].n, 1); await p.done();
});

test('saying no to the sensors still gets you riding', async () => {
  const p = await open({ device: 'iPhone 13', motion: true, permission: 'denied' });
  await button(p, 'Throw my phone').click(); await button(p, /something soft/).click(); await p.getByText('Motion is switched off').waitFor();
  await button(p, 'Flick for now').click(); await button(p, /Regular/).click(); await phase(p, 'ready'); assert.equal((await save(p)).control, 'flick'); await p.done();
});

test('a Park Lap by throwing: eight throws, right names, right sums', async () => {
  const p = await open({ device: 'Pixel 7', motion: true, store: THROWER }); await p.waitForFunction(() => window.tamedog.motion.status === 'live');
  await button(p, /Park Lap/).click(); await phase(p, 'ready');
  const lap = [['left', 360, 'Frontside 360'], ['back', 360, 'Backflip'], ['right', 540, 'Backside 540'], ['left', 180, 'Switch Backside 180'], ['tame', 360, 'Tamedog'], ['front', 180, null], ['front', 720, 'Double Frontflip'], ['left', 720, 'Frontside 720']];
  let sum = 0;
  for (const [dir, deg, name] of lap) { await toss(p, dir, deg); const got = await poster(p); if (name) assert.equal(got, name); else assert.equal(got, 'Scorpion'); const r = await p.evaluate(() => { const r = window.tamedog.screen.run; return { total: r.total, last: r.jumps.at(-1).points }; }); sum += r.last; assert.equal(r.total, sum); if (r && !(await p.evaluate(() => window.tamedog.screen.run.over))) await p.waitForTimeout(380); }
  await p.locator('.results').waitFor({ timeout: 9000 }); await p.waitForTimeout(1100); assert.equal(await p.locator('.big').innerText(), sum.toLocaleString('en-US')); assert.equal(await p.locator('.jumps li').count(), 8);
  const s = await save(p); assert.equal(s.best.throw.lap, sum); assert.equal(s.best.flick.lap, 0); assert.ok(s.flakes >= 25 * 6, 'paid for new tricks'); await p.done();
});

test('waving the phone about without letting go does not count', async () => {
  const p = await open({ device: 'Pixel 7', motion: true, store: THROWER }); await p.waitForFunction(() => window.tamedog.motion.status === 'live'); await button(p, /Last Chair/).click(); await phase(p, 'ready');
  await p.evaluate(async () => { const { simulateHand } = await import('./src/core/sim.js'); window.phone.off(); let t0 = 50; for (let i = 0; i < 12; i++) { const s = simulateHand({ seed: i + 1, axis: [[0, 0, 1], [0, 1, 0], [1, 0, 0]][i % 3], turn: 3 + i / 3, time: 0.35 + i * 0.03, shake: 4 }); const list = s.samples || s; for (const x of list) { const e = new Event('devicemotion'); const D = 180 / Math.PI; Object.defineProperties(e, { timeStamp: { value: (t0 + x.t) * 1000 }, accelerationIncludingGravity: { value: { x: x.a[0], y: x.a[1], z: x.a[2] } }, rotationRate: { value: { alpha: x.w[0] * D, beta: x.w[1] * D, gamma: x.w[2] * D } } }); window.dispatchEvent(e); } t0 += list.at(-1).t + 0.3; } window.phone.on(); });
  assert.equal(await p.evaluate(() => window.tamedog.screen.run.n), 0); await p.done();
});

test('catching with a finger on the edge adds the grab', async () => {
  const p = await open({ device: 'Pixel 7', motion: true, store: THROWER }); await p.waitForFunction(() => window.tamedog.motion.status === 'live'); await button(p, /Park Lap/).click(); await phase(p, 'ready');
  // The finger arrives a moment before the hand closes, as it does in a real catch.
  await p.evaluate(() => { window.__touch = (x, y) => { const r = window.tamedog.rig; for (const n of ['pointerdown', 'pointerup']) document.elementFromPoint(r.vw / 2 + x * r.vw / 2, r.vh / 2 - y * r.vh / 2).dispatchEvent(new PointerEvent(n, { bubbles: true, pointerId: 7, pointerType: 'touch', clientX: r.vw / 2 + x * r.vw / 2, clientY: r.vh / 2 - y * r.vh / 2 })); }; });
  await p.evaluate(async () => { const wait = (ms) => new Promise((r) => setTimeout(r, ms)); await window.phone.toss([0, -1, 0], 360, { during: async () => { await wait(120); window.__touch(0.85, -0.35); } }); });
  assert.equal(await poster(p), 'Backflip Indy'); await p.done();
});

test('the picture stays put on the glass when the browser rotates mid-throw', async () => {
  const p = await open({ device: 'Pixel 7', motion: true, store: THROWER }); await p.waitForFunction(() => window.tamedog.motion.status === 'live'); await button(p, /Park Lap/).click(); await phase(p, 'ready');
  const cdp = await p.context().newCDPSession(p); const { width: w, height: h } = p.viewportSize(); const turn = (angle, type) => cdp.send('Emulation.setDeviceMetricsOverride', { width: angle % 180 ? h : w, height: angle % 180 ? w : h, deviceScaleFactor: 1, mobile: true, screenOrientation: { type, angle } });
  const nose = () => p.evaluate(() => { const r = window.tamedog.rig; const b = document.getElementById('rig').getBoundingClientRect(); return { w: r.w, h: r.h, turn: ((r.turn % 360) + 360) % 360, box: [b.x, b.y, b.width, b.height].map(Math.round), right: r.glass({ clientX: window.innerWidth, clientY: window.innerHeight / 2 }) }; });
  await turn(90, 'landscapePrimary'); await p.waitForTimeout(400); const a = await nose(); assert.deepEqual([a.w, a.h, a.turn], [w, h, 270]); assert.deepEqual(a.box, [0, 0, h, w], 'covers the whole window');
  assert.ok(Math.abs(Math.abs(a.right.y) - 1) < 0.02 && Math.abs(a.right.x) < 0.02, 'the side of the window is an end of the phone');
  await turn(270, 'landscapeSecondary'); await p.waitForTimeout(400); assert.equal((await nose()).turn, 90);
  await turn(0, 'portraitPrimary'); await p.waitForTimeout(400); assert.equal((await nose()).turn, 0); await toss(p, 'wild', 360); assert.equal(await poster(p), 'Wildcat'); await p.done();
});

test('the picture follows the phone when it ends up back to front', async () => {
  const p = await open({ device: 'Pixel 7', motion: true, store: THROWER }); await p.waitForFunction(() => window.tamedog.motion.status === 'live'); await button(p, /Park Lap/).click(); await phase(p, 'ready');
  const flip = () => p.evaluate(() => window.tamedog.rig.flip); const chip = () => p.locator('.stance-chip').innerText();
  await toss(p, 'left', 180); assert.equal(await flip(), true, 'the poster is already the right way up'); assert.equal(await poster(p), 'Frontside 180'); await phase(p, 'ready'); assert.match(await chip(), /switch/i); assert.equal(await flip(), true);
  await toss(p, 'left', 180); assert.equal(await poster(p), 'Switch Backside 180'); assert.equal(await flip(), false); await phase(p, 'ready');
  // Turning it round by hand counts too, once.
  await p.evaluate(() => window.phone.turn([0, 0, 1], Math.PI, 1.6)); await p.waitForTimeout(500); assert.equal(await flip(), true); assert.match(await chip(), /switch/i);
  // If the game has it wrong, reading the screen puts it right.
  await p.evaluate(() => window.phone.lean(5)); await p.waitForFunction(() => window.tamedog.rig.flip === false); await p.evaluate(() => window.phone.lean(-5)); await p.waitForFunction(() => window.tamedog.rig.flip === true); await p.evaluate(() => window.phone.lean(0.2)); await p.waitForTimeout(900); assert.equal(await flip(), true, 'lying flat changes nothing');
  await p.evaluate(() => { const c = window.tamedog.screen; while (!c.run.over) c.run.add({ id: 'back1', landing: 'clean' }); c.over = true; }); await p.evaluate(() => window.phone.lean(5)); await p.waitForFunction(() => window.tamedog.rig.flip === false); await p.done();
});

test('swiping with a mouse: flips, spins, corks, grabs and a crash', async () => {
  const p = await open({ store: READY }); await button(p, /Park Lap/).click();
  const next = async () => { await p.waitForTimeout(450); await p.mouse.click(300, 300); };
  assert.equal(await flick(p, [0.25, 0], [-0.25, 0]), 'Backflip'); await next();
  assert.equal(await flick(p, [0, -0.3], [0, 0.3]), 'Tamedog'); await next();
  assert.equal(await flick(p, [0.25, 0.52], [-0.25, 0.52], { nth: 1 }), 'Frontside 360'); await next();
  assert.equal(await flick(p, [-0.25, 0], [0.25, 0], { at: [0.8, -0.3] }), 'Frontflip Indy'); await next();
  assert.equal(await flick(p, [0.25, 0], [-0.25, 0], { late: 1 }), 'Scorpion', 'half a flip late is upside down'); await next();
  await p.evaluate(() => { const i = window.tamedog.screen.input; i.now = () => performance.now() / 1000; }); await phase(p, 'ready');
  await p.mouse.move(640, 300); await p.mouse.down(); await p.mouse.move(640, 306); await p.mouse.up(); await p.waitForTimeout(100); assert.match(await p.locator('.prompt').innerText(), /harder/i); await p.done();
});

test('keyboard only: ride, land and move on', async () => {
  const p = await open({ store: READY }); await button(p, /Park Lap/).focus(); await p.keyboard.press('Enter'); await phase(p, 'ready');
  await p.evaluate(() => { const i = window.tamedog.screen.input; window.__t = 50; i.now = () => window.__t; }); await p.keyboard.down('ArrowLeft'); await p.evaluate(() => { window.__t += 0.35; }); await p.keyboard.up('ArrowLeft'); await phase(p, 'air');
  await p.evaluate(async () => { const { levels } = await import('./src/input/flick.js'); const i = window.tamedog.screen.input; window.__t = i.t0 + levels(i.flight)[0].t + 0.03; }); await p.keyboard.press('Space'); assert.equal(await poster(p), 'Backflip'); await p.waitForTimeout(500); await p.keyboard.press('Enter'); await phase(p, 'ready'); await p.done();
});

test('the lessons: every trick asked for in Free Ride can be done with the swipe shown', async () => {
  const p = await open({ store: READY }); 
  for (const id of ['back1', 'spin-bs-360', 'front1-bs-180', 'wild1-fs-180', 'cork-fs-540']) {
    await p.evaluate((id) => window.tamedog.play({ mode: 'free', target: id }), id); await phase(p, 'ready'); const s = await p.evaluate(async (id) => { const { strokeFor } = await import('./src/input/flick.js'); const { trickName, parseId } = await import('./src/core/tricks.js'); const t = parseId(id); return { ...strokeFor(id), name: trickName(id), nth: t.flips ? t.flips - 1 : t.spin / 180 - 1, hard: t.cork }; }, id);
    assert.ok(await p.locator('.guide .run').count(), 'shows the swipe'); assert.equal(await flick(p, s.from, s.to, { nth: s.nth, ms: s.hard ? 75 : 130 }), s.name); assert.match(await p.locator('.stamp').first().innerText(), /new trick/i);
  } await p.done();
});

const beat = async (p, id) => p.evaluate(async (id) => { // hand a perfect landing (or a crash) to the input layer
  const { idealPath, withRates } = await import('./src/core/sim.js'); const { parseId, classify, gradeLanding } = await import('./src/core/tricks.js'); const c = window.tamedog.screen; const o = { stance: c.stance, switched: c.switched }; let q = withRates(idealPath(parseId(id || 'back1'), o), 0.9); if (!id) q = q.slice(0, Math.round(q.length * 0.6)); const res = classify(q, o); const j = { path: q, res, opts: o, at: performance.now() / 1000, hits: [], dropped: false, ...gradeLanding(res) }; c.input.state = 'landed'; c.input.cur = j; c.input.on.land(j);
}, id);

test('a whole game of S.N.O.W. against the dog', async () => {
  const p = await open({ store: READY }); await button(p, /S\.N\.O\.W/).click(); await button(p, /Puppy/).click(); const book = ['spin-bs-900', 'back2-bs-540', 'front2-fs-540', 'wild3', 'tame3', 'back3-bs-540', 'back3-fs-540', 'spin-fs-1080', 'spin-bs-1080', 'front3', 'cork-bs-1080', 'cork-fs-1080', 'back2-fs-540', 'front2-bs-540'];
  await p.evaluate(() => { window.tamedog.motion; const f = window.setTimeout; window.setTimeout = (g, ms, ...a) => f(g, ms / 6, ...a); });
  const t0 = Date.now(); while (Date.now() - t0 < 60000) { const s = await p.evaluate(() => { const c = window.tamedog.screen; return { phase: c.phase, over: !!document.querySelector('.card h2'), want: c.game?.target?.id, match: c.game?.phase === 'match', used: c.game?.used || [], dog: c.game?.player.dog }; }); if (s.over) break; if (s.phase === 'ready' && !s.dog) { await beat(p, s.match ? s.want : book.find((x) => !s.used.includes(x))); await p.waitForTimeout(60); } else await p.waitForTimeout(40); }
  assert.match(await p.locator('.card h2').innerText(), /You beat the dog|The dog wins/); const s = await save(p); assert.equal(s.stats.runs, 1); await p.done();
});

test('two riders share a phone and it is always clear whose turn it is', async () => {
  const p = await open({ store: READY }); await button(p, /S\.N\.O\.W/).click(); await button(p, /friend/).click(); await button(p, 'Start').click(); await phase(p, 'ready'); assert.match(await p.locator('.prompt').innerText(), /Rider 1: set a trick/);
  await beat(p, 'back1'); assert.equal(await poster(p), 'Backflip'); await p.waitForTimeout(450); await p.mouse.click(200, 300); await p.getByText('Pass it to Rider 2').waitFor(); await button(p, 'I am Rider 2').click(); await phase(p, 'ready'); assert.match(await p.locator('.ask').innerText(), /Match it: Backflip/);
  await beat(p, null); await phase(p, 'shown'); assert.match(await p.locator('.poster').innerText(), /Rider 2 takes an S/); await p.done();
});

test('Last Chair ends after three bails', async () => {
  const p = await open({ store: READY }); await button(p, /Last Chair/).click(); for (let i = 0; i < 3; i++) { await phase(p, 'ready'); await beat(p, null); await phase(p, 'shown'); await p.waitForTimeout(450); await p.mouse.click(300, 300); }
  await p.locator('.results').waitFor(); assert.match(await p.locator('.results').innerText(), /Last Chair/); await button(p, 'Ride again').click(); await phase(p, 'ready'); assert.equal(await p.evaluate(() => window.tamedog.screen.run.n), 0); await p.done();
});

test('the shop takes the money, and a reload remembers', async () => {
  const p = await open({ store: READY }); await button(p, /Shop/).click(); await p.locator('[data-id="moon"]').click(); await button(p, /Buy for 300/).click(); await button(p, 'Riding it').waitFor(); await p.getByRole('tab', { name: 'Skies' }).click(); await p.locator('[data-id="nightlaps"]').click(); await button(p, /Buy for 700/).click(); await button(p, 'Out the window now').waitFor();
  await p.locator('[data-id="powderday"]').click(); assert.ok(await button(p, /Buy for 500/).isDisabled(), 'cannot buy what you cannot afford'); await button(p, 'Back').click(); let s = await save(p); assert.equal(s.flakes, 0); assert.equal(s.board, 'moon'); assert.equal(s.sky, 'nightlaps');
  await p.reload(); await p.waitForFunction(() => window.tamedog?.screen); assert.equal(await p.evaluate(() => window.tamedog.stage.skyId), 'nightlaps'); s = await save(p); assert.equal(s.board, 'moon'); await p.done();
});

test('a challenge link opens the friend\'s lap and keeps their score in view', async () => {
  const a = await open({ store: { ...READY, name: 'MAX' } }); const code = await a.evaluate(async () => { const { Run } = await import('./src/game/rules.js'); const { encodeLine } = await import('./src/game/line.js'); const r = new Run('lap', { control: 'flick' }); for (const id of ['back1', 'spin-fs-720', 'wild1', 'tame1', 'front1', 'spin-bs-540', 'back2', 'wild2']) r.add({ id, landing: 'clean', grab: null, switched: false }); return encodeLine(r, 'MAX').toLowerCase(); }); await a.done();
  const p = await open({ store: READY, hash: `#line-${code}` }); await p.getByText('MAX calls you out').waitFor(); await button(p, 'Ride it').click(); await phase(p, 'ready'); assert.match(await p.locator('.ask').innerText(), /MAX: Backflip, 250/); await p.done();
  const q = await open({ store: READY, hash: '#line-nonsense' }); await q.locator('.home').waitFor(); await q.done();
});

test('works with storage switched off', async () => {
  const p = await open({ init: () => { Object.defineProperty(window, 'localStorage', { get() { throw new Error('denied'); } }); } }); await button(p, 'Get on the lift').click(); await button(p, /Regular/).click(); await phase(p, 'ready'); await p.done();
});

const offlineReady = (p) => p.evaluate(async () => { const { offline } = await import('./src/main.js'); await offline(); await navigator.serviceWorker.ready; if (!navigator.serviceWorker.controller) await new Promise((r) => navigator.serviceWorker.addEventListener('controllerchange', r, { once: true })); });
// waitForFunction does not wait for a promise, so ask again and again from here.
const until = async (p, f, arg, what) => { for (const end = Date.now() + 12000; Date.now() < end;) { if (await p.evaluate(f, arg)) return; await p.waitForTimeout(100); } assert.fail(`never happened: ${what}`); };
const restart = async (p, { offline = false } = {}) => { await p.context().setOffline(offline); await p.reload(); await p.waitForFunction(() => window.tamedog?.screen && document.getElementById('boot').hidden); p.errors = p.errors.filter((e) => !/ERR_INTERNET_DISCONNECTED|Failed to fetch/.test(e)); };

test('plays with the network off after one visit, whatever else was opened', async () => {
  const p = await open({ store: READY, at: '/release1' }); await offlineReady(p);
  const q = await p.context().newPage(); await q.goto(`${base}/release1/assets/icons/social.jpg`); await q.goto(`${base}/release1/README.md`).catch(() => {}); await q.close();
  await restart(p, { offline: true }); await button(p, /Park Lap/).click(); await phase(p, 'ready'); await p.done();
});

test('a new release arrives whole, and a wiped copy is fetched again', async () => {
  const p = await open({ store: READY, at: '/release2' }); await offlineReady(p); const word = () => p.evaluate(async () => (await import('./src/core/tricks.js')).NEWS || 'old'); const kept = () => p.evaluate(async () => { const out = {}; for (const k of (await caches.keys()).filter((x) => x.startsWith('tamedog-'))) out[k] = (await (await caches.open(k)).keys()).length; return out; });
  const [name, count] = Object.entries(await kept())[0]; assert.equal(await word(), 'old');
  // The new page needs something only the new module has: any mixture would not start.
  changed.set('/release2/src/core/tricks.js', `${fs.readFileSync(path.join(ROOT, 'src/core/tricks.js'), 'utf8')}\nexport const NEWS = 'new';`); changed.set('/release2/src/app.js', fs.readFileSync(path.join(ROOT, 'src/app.js'), 'utf8').replace(/^import /m, "import { NEWS } from './core/tricks.js';\nif (NEWS !== 'new') throw new Error('mixed');\nimport ")); changed.set('/release2/sw.js', fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8').replace(/VERSION = '[^']*'/, "VERSION = 'next'"));
  await restart(p); assert.equal(await word(), 'old', 'this start still has the old set, all of it'); await offlineReady(p); await until(p, async () => (await caches.keys()).join() === 'tamedog-next', null, 'the new set is in');
  await restart(p, { offline: true }); assert.equal(await word(), 'new'); assert.deepEqual(await kept(), { 'tamedog-next': count }); assert.notEqual(name, 'tamedog-next');
  await p.context().setOffline(false); await p.evaluate(() => caches.delete('tamedog-next')); await restart(p); await until(p, async (n) => (await caches.has('tamedog-next')) && (await (await caches.open('tamedog-next')).keys()).length === n, count, 'the wiped copy is back'); await restart(p, { offline: true }); await p.done();
});

test('starts without its fonts', async () => { const p = await open({ store: READY, route: ['**/*.woff2', (r) => r.abort()] }); await button(p, /Park Lap/).click(); await phase(p, 'ready'); p.errors = p.errors.filter((e) => !/ERR_FAILED/.test(e)); await p.done(); });

test('a new rider who follows a challenge link meets the challenge after the first jump', async () => {
  const a = await open({ store: READY }); const code = await a.evaluate(async () => { const { Run } = await import('./src/game/rules.js'); const { encodeLine } = await import('./src/game/line.js'); const r = new Run('lap', { control: 'flick' }); for (let i = 0; i < 8; i++) r.add({ id: ['back1', 'front1', 'wild1', 'tame1'][i % 4], landing: 'clean', grab: null, switched: false }); return encodeLine(r, 'KIM').toLowerCase(); }); await a.done();
  const p = await open({ hash: `#line-${code}` }); await button(p, 'Get on the lift').click(); await button(p, /Regular/).click(); await phase(p, 'ready'); await beat(p, 'back1'); await p.getByText('KIM calls you out').waitFor({ timeout: 9000 });
  await button(p, 'Ride it').click(); await phase(p, 'ready'); await p.evaluate(() => { const c = window.tamedog.screen; while (!c.run.money) c.run.add({ id: 'air', landing: 'clean' }); }); await beat(p, 'back1'); await p.done();
});

test('inside a Claude page: allowing motion reloads it, and the player carries on from the same card', async () => {
  const p = await open({ device: 'iPhone 13', motion: true, permission: 'granted', init: () => { const yes = () => sessionStorage.getItem('yes'); window.claude = { use: async (n) => (n === 'permissions' ? { state: async () => (yes() ? 'granted' : 'prompt'), request: () => new Promise(() => { sessionStorage.setItem('yes', '1'); setTimeout(() => location.reload(), 60); }) } : null) }; } });
  await button(p, 'Throw my phone').click(); await Promise.all([p.waitForEvent('load'), button(p, /something soft/).click()]); await p.waitForFunction(() => window.tamedog?.host.motion === 'open' && document.getElementById('boot').hidden, null, { timeout: 15000 });
  await p.getByText('Before you throw it').waitFor(); assert.equal(await p.evaluate(() => window.__asked), 0); await button(p, /something soft/).click(); await button(p, /Regular/).click(); await phase(p, 'ready'); assert.equal(await p.evaluate(() => window.tamedog.motion.status), 'live'); await toss(p, 'left', 360); assert.equal(await poster(p), 'Frontside 360'); await p.done();
});

test('inside the Claude app, where there is no motion, the player is told at once and can flick', async () => {
  const p = await open({ device: 'iPhone 13', init: () => { window.claude = { use: async (n) => (n === 'permissions' ? { state: async () => 'unavailable' } : null) }; } });
  await button(p, 'Throw my phone').click(); await p.getByText('Open this page in Safari or Chrome').waitFor(); assert.equal(await p.getByRole('button', { name: 'Try again' }).count(), 0); await button(p, 'Flick for now').click(); await button(p, /Goofy/).click(); await phase(p, 'ready'); await p.done();
});

test('lying the phone face down does not pass the level check or spoil the sensors', async () => {
  const p = await open({ device: 'iPhone 13', motion: true, permission: 'granted' }); await p.evaluate(() => window.phone.face(-1));
  await button(p, 'Throw my phone').click(); await button(p, /something soft/).click(); await button(p, /Regular/).click(); await p.getByText('Hold it like a tray').waitFor(); await p.getByText('reads as face down').waitFor(); assert.ok(await p.getByText('Hold it like a tray').isVisible());
  await p.evaluate(() => window.phone.face(1)); await p.waitForFunction(() => window.tamedog.screen.mode === 'free', null, { timeout: 8000 }); await phase(p, 'ready'); await toss(p, 'left', 360); assert.equal(await poster(p), 'Frontside 360'); await p.done();
});

test('a dropped phone that bounces twice costs exactly one bail', async () => {
  const p = await open({ device: 'Pixel 7', motion: true, store: THROWER }); await p.waitForFunction(() => window.tamedog.motion.status === 'live'); await button(p, /Last Chair/).click(); await phase(p, 'ready');
  await toss(p, 'left', 360, { drop: true, after: 0.45, again: true }); assert.equal(await poster(p), 'Yard sale'); assert.deepEqual(await p.evaluate(() => { const r = window.tamedog.screen.run; return [r.n, r.strikes]; }), [1, 1]);
  await toss(p, 'left', 360); await p.waitForFunction(() => window.tamedog.screen.run.n === 2, null, { timeout: 9000 }); assert.equal(await p.evaluate(() => window.tamedog.screen.run.strikes), 1); await p.done();
});

for (const reducedMotion of ['no-preference', 'reduce']) test(`the trick name fills the poster and never runs off it (motion: ${reducedMotion})`, async () => {
  const p = await open({ device: 'Pixel 7', store: READY, context: { reducedMotion } }); await button(p, /Park Lap/).click(); await phase(p, 'ready');
  for (const id of ['back1-bs-540', 'tame1', 'front2-fs-1080']) { await beat(p, id); await phase(p, 'shown'); await p.waitForTimeout(600); const [name, box] = await p.evaluate(() => [document.querySelector('.lockup').textContent, (() => { const b = document.querySelector('.lockup').getBoundingClientRect(); return [...document.querySelectorAll('.lockup .line:not(.ruled) span')].map((s) => { const r = s.getBoundingClientRect(); return [r.left - b.left, r.right - b.right].map(Math.round); }); })()]);
    assert.ok(box.length && box.flat().every((d) => Math.abs(d) <= 4), `${name}: ${JSON.stringify(box)}`); await p.touchscreen.tap(200, 300); await phase(p, 'ready'); }
  await p.done();
});

test('paging through the trickbook keeps the keyboard on the button', async () => {
  const p = await open({ store: READY }); await button(p, /Trickbook/).click(); await p.locator('[data-id="back1"]').click(); await button(p, 'Next trick').focus(); const name = () => p.getByRole('heading', { level: 2 }).first().getAttribute('aria-label'); const seen = new Set([await name()]);
  for (let i = 0; i < 3; i++) { await p.keyboard.press('Enter'); await p.waitForTimeout(60); seen.add(await name()); } assert.equal(seen.size, 4, [...seen].join()); await p.done();
});

test('settings do what they say, and starting over needs two taps', async () => {
  const p = await open({ store: { ...READY, tricks: { back1: { n: 3, stomped: 1, sw: 0, grabs: [], first: 1 } } } }); await button(p, /Settings/).click(); await p.getByRole('switch', { name: 'Sound' }).click(); await button(p, 'Goofy').click(); await p.getByLabel('Name on challenges').fill('zoë!!'); await p.getByLabel('Name on challenges').blur(); let s = await save(p); assert.deepEqual([s.sound, s.stance, s.name], [false, 'goofy', 'ZOE']);
  await button(p, 'Start over').click(); assert.equal((await save(p)).tricks.back1.n, 3); await button(p, /Tap again/).click(); await p.getByText('Your phone is the snowboard').waitFor(); s = await save(p); assert.deepEqual(s.tricks, {}); await p.done();
});

for (const [who, o] of [['a phone', { device: 'Pixel 7' }], ['a desktop', {}]]) test(`a monkey on ${who} cannot break it`, async () => {
  const p = await open({ ...o, store: READY }); let seed = 11; const r = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }; const { width: w, height: h } = p.viewportSize(); const t0 = Date.now(); let n = 0;
  while (Date.now() - t0 < 14000) { n++; if (r() < 0.45) { const b = p.locator('#ui button:visible'); const c = await b.count(); if (c) await b.nth(Math.floor(r() * c)).click({ timeout: 250, force: true }).catch(() => {}); } else if (r() < 0.6) { const x = w * r(); const y = h * r(); await p.mouse.move(x, y); await p.mouse.down(); await p.mouse.move(x + (r() - 0.5) * 300, y + (r() - 0.5) * 300, { steps: 3 }); await p.mouse.up(); } else if (r() < 0.5) await p.keyboard.press(['Space', 'Enter', 'ArrowUp', 'a', 'Tab', 'Escape'][Math.floor(r() * 6)]); else await p.setViewportSize(r() < 0.5 ? { width: h, height: w } : { width: w, height: h }); }
  assert.ok(n > 40, `only ${n} moves`); assert.ok(await p.evaluate(() => !!window.tamedog.screen.el.isConnected)); await p.done();
});

(async () => {
  await new Promise((r) => server.listen(0, '127.0.0.1', r)); base = `http://127.0.0.1:${server.address().port}`;
  browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const only = new RegExp(process.argv[2] || '', 'i'); const list = tests.filter((t) => only.test(t.name)); if (!list.length) { console.log('No test has a name like that.'); process.exit(1); } let failed = 0; let i = 0;
  await Promise.all(Array.from({ length: 5 }, async () => { while (i < list.length) { const t = list[i++]; const t0 = Date.now(); try { await t.f(); console.log(`ok      ${t.name} (${((Date.now() - t0) / 1000).toFixed(1)} s)`); } catch (e) { failed++; console.log(`NOT OK  ${t.name}\n        ${String(e.message).split('\n').slice(0, 9).join('\n        ')}\n        ${(e.stack || '').split('\n').find((l) => /play\.cjs/.test(l)) || ''}`); } } }));
  await browser.close(); server.close(); console.log(`\n${list.length - failed} of ${list.length} passed`); process.exitCode = failed ? 1 : 0;
})();
