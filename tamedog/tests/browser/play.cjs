// Plays the real game in a real browser. Throws are simulated with rigid-body
// physics and fed in as devicemotion events; swipes and taps are real pointers.
// Needs Playwright with Chromium. Run: node tests/browser/play.cjs [part of a name, a pattern, or a share like 1/3]

const http = require('http'); const fs = require('fs'); const os = require('os'); const path = require('path'); const assert = require('assert/strict');
const { chromium, devices } = require('playwright');

const ROOT = path.join(__dirname, '../..'); const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' };
const changed = new Map(); // address -> text, to play a new release
const tidy = new Set(); // releases on a host that likes short addresses, and sends /index.html on to /
// Everything is tested under the rules the real host is told to send.
const RULES = Object.fromEntries(fs.readFileSync(path.join(ROOT, '_headers'), 'utf8').split(/^\/\*$/m)[1].split(/^\//m)[0].split('\n').map((l) => /^\s+([\w-]+): (.+)$/.exec(l)).filter(Boolean).map((m) => [m[1], m[2]]));
const server = http.createServer((q, r) => { let f = decodeURIComponent(q.url.split('?')[0]).replace(/^\/release\d*\//, (m) => { q.release = m.slice(0, -1); return '/'; }); if (tidy.has(q.release) && f === '/index.html') { r.writeHead(301, { Location: './' }); r.end(); return; } if (f.endsWith('/')) f += 'index.html'; const p = path.join(ROOT, f); const other = changed.get(q.release + f); if (other !== undefined) { r.writeHead(200, { ...RULES, 'Content-Type': TYPES[path.extname(p)], 'Cache-Control': 'no-store' }); r.end(other); return; } if (!p.startsWith(ROOT) || !fs.existsSync(p)) { r.writeHead(404); r.end(); return; } r.writeHead(200, { ...RULES, 'Content-Type': TYPES[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); fs.createReadStream(p).pipe(r); });
const GL = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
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

// Swipe the way the game shows for a trick and tap on its mark, with real
// pointers and a clock held by hand. over: degrees past the mark; spot: tap on
// the name of a grab; aim: as if the game had asked for this one; ms: how long
// the swipe takes, if not as long as the game says; see: false comes back with
// the landing, before the poster.
async function flick(p, id, { over = 0, spot = null, aim = false, ms = null, land = true, see = true } = {}) {
  await phase(p, 'ready');
  const s = await p.evaluate(async ([id, aim]) => {
    const { strokeFor } = await import('./src/input/flick.js'); const { parseId } = await import('./src/core/tricks.js'); const c = window.tamedog.screen; const i = c.input; const t = parseId(id); const s = strokeFor(id, i);
    window.__t = window.__t || 100; i.now = () => window.__t; if (aim) i.aim = t; const at = ([x, y]) => { const q = i.map.at(x, y); return [q.x, q.y]; }; const [a, b] = [at(s.from), at(s.to)];
    const strength = t.flips && t.spin && { gently: 1.8, hard: 3.4, 'as hard as you can': 6 }[s.force]; return { a, b, deg: t.spin + 360 * t.flips, ms: strength ? (1000 * Math.hypot(b[0] - a[0], b[1] - a[1])) / strength / i.size : 0 };
  }, [id, aim]);
  const time = ms || s.ms || (s.deg > 720 ? 40 : s.deg > 360 ? 75 : 130); const at = (k) => s.a.map((v, i) => v + (s.b[i] - v) * k);
  await p.mouse.move(...at(0)); await p.mouse.down(); for (let i = 1; i <= 6; i++) { await p.evaluate((d) => { window.__t += d; }, time / 6000); await p.mouse.move(...at(i / 6)); } await p.mouse.up(); if (!land) return null; await phase(p, 'air');
  const tap = await p.evaluate(async ([id, over, spot]) => {
    const { levels, grabPoints, isMark } = await import('./src/input/flick.js'); const { parseId } = await import('./src/core/tricks.js'); const i = window.tamedog.screen.input; const f = i.flight; const l = levels(f).find((x) => isMark(x, parseId(id))); if (!l) throw new Error(`this swipe never comes to ${id}: ${levels(f).map((x) => x.deg)}`);
    window.__t = i.t0 + l.t + 0.03 + over / (l.rate || Math.max(Math.abs(f.flip), Math.abs(f.spin))); return spot ? grabPoints(i.rig, i)[spot] : [i.rig.w / 2, i.rig.h * 0.47];
  }, [id, over, spot]);
  await p.mouse.click(...tap); return see ? poster(p) : null;
}
// A swipe through the middle of the board from where the screen is, whatever it is showing.
async function swipe(p) {
  const { width: w, height: h } = p.viewportSize(); const x = (k) => w / 2 + (0.5 - k) * Math.min(w, h * 0.62) * 0.62; await p.evaluate(() => { window.__t += 0.3; }); await p.mouse.move(x(0), h * 0.6); await p.mouse.down();
  for (let i = 1; i <= 6; i++) { await p.evaluate(() => { window.__t += 0.02; }); await p.mouse.move(x(i / 6), h * 0.6); } await p.mouse.up();
}
// Timers twenty times as slow: what still happens at once does not wait for one, however busy this computer is.
const slowly = (p) => p.evaluate(() => { const f = window.setTimeout; window.setTimeout = (g, ms, ...a) => f(g, ms * 20, ...a); });
const now = (p) => p.evaluate(() => { const c = window.tamedog.screen; return { phase: c.phase, n: c.run?.n ?? c.game?.log.length }; });
const beat = (p, id) => (id ? flick(p, id, { aim: true }) : flick(p, 'back1', { over: 180 })); // the trick to perfection, or a crash
// The same with the keys the game names for a trick: hold them as long as it says, and land with the space bar.
const KEYS = { '←': 'ArrowLeft', '→': 'ArrowRight', '↑': 'ArrowUp', '↓': 'ArrowDown', A: 'a', D: 'd', Shift: 'Shift' };
async function keyed(p, id) {
  await phase(p, 'ready'); const { keys, hold } = await p.evaluate(async (id) => { const c = window.tamedog.screen; window.__t = window.__t || 100; c.input.now = () => window.__t; return (await import('./src/input/flick.js')).keysFor(id, c.input); }, id);
  for (const k of [...keys].sort((a, b) => b.length - a.length)) await p.keyboard.down(KEYS[k]); await p.evaluate((s) => { window.__t += s; }, [0.1, 0.5, 1][hold]); for (const k of keys) await p.keyboard.up(KEYS[k]); await phase(p, 'air');
  await p.evaluate(async (id) => { const { levels, isMark } = await import('./src/input/flick.js'); const { parseId } = await import('./src/core/tricks.js'); const i = window.tamedog.screen.input; window.__t = i.t0 + levels(i.flight).find((x) => isMark(x, parseId(id))).t + 0.03; }, id); await p.keyboard.press('Space'); return poster(p);
}
const rideOn = async (p) => { await phase(p, 'shown'); await p.waitForTimeout(450); await p.mouse.click(p.viewportSize().width / 2, p.viewportSize().height * 0.42); };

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
  await p.waitForTimeout(3000); assert.equal(await p.evaluate(() => window.tamedog.screen.run.n), 0); await p.done(); // a throw is only scored once its poster is up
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
  const p = await open({ store: { ...READY, stats: { landed: 9 } } }); await button(p, /Park Lap/).click();
  for (const [id, o, name] of [['back1', {}, 'Backflip'], ['tame1', {}, 'Tamedog'], ['spin-fs-360', {}, 'Frontside 360'], ['front1', { spot: 'indy' }, 'Frontflip Indy'], ['cork-bs-720', {}, 'Backside Cork 720'], ['back1', { over: 180 }, 'Scorpion']]) { assert.equal(await flick(p, id, o), name); await rideOn(p); }
  await p.evaluate(() => { const i = window.tamedog.screen.input; i.now = () => performance.now() / 1000; }); await phase(p, 'ready');
  for (const [far, says] of [[20, /Swipe harder/], [4, /Hold the button down/]]) { await p.mouse.move(640, 300); await p.mouse.down(); await p.mouse.move(640, 300 + far); await p.mouse.up(); await p.waitForTimeout(100); assert.match(await p.locator('.prompt').innerText(), says); } await p.done();
});

test('keyboard only: ride, land and move on', async () => {
  const p = await open({ store: READY }); await button(p, /Park Lap/).focus(); await p.keyboard.press('Enter'); await phase(p, 'ready');
  await p.evaluate(() => { const i = window.tamedog.screen.input; window.__t = 50; i.now = () => window.__t; }); await p.keyboard.down('ArrowLeft'); await p.evaluate(() => { window.__t += 0.35; }); await p.keyboard.up('ArrowLeft'); await phase(p, 'air');
  await p.evaluate(async () => { const { levels } = await import('./src/input/flick.js'); const i = window.tamedog.screen.input; window.__t = i.t0 + levels(i.flight)[0].t + 0.03; }); await p.keyboard.press('Space'); assert.equal(await poster(p), 'Backflip'); await p.waitForTimeout(500); await p.keyboard.press('Enter'); await phase(p, 'ready'); await p.done();
});

test('the first jumps on a keyboard: every card, label and hint speaks of keys, and the keys never go dead', async () => {
  const p = await open(); const words = () => p.evaluate(() => document.getElementById('ui').innerText.replace(/\s+/g, ' ')); const fits = async (where) => assert.doesNotMatch(await words(), /\b(tap|tapped|click|clicked|swipe|finger|mouse)\b/i, where);
  const on = async () => { await p.locator('.hintline').waitFor(); await fits('under the poster'); await p.keyboard.press('Space'); };
  await button(p, 'Get on the lift').focus(); await p.keyboard.press('Enter'); await button(p, /Regular/).focus(); await p.keyboard.press('Enter'); await phase(p, 'ready');
  assert.match(await p.locator('.prompt').innerText(), /Press ←\. Press space after one flip/); await fits('the first card'); await p.keyboard.press('d'); assert.match(await p.locator('.prompt').innerText(), /Not that one\. Press ←/); assert.equal((await now(p)).phase, 'ready');
  for (const [id, name] of [['back1', 'Backflip'], ['back2', 'Double Backflip'], ['spin-bs-180', 'Backside 180']]) { await phase(p, 'ready'); await fits(`the card for ${name}`); assert.equal(await keyed(p, id), name); await on(); }
  // A button that is pressed goes away, and the keyboard has to go back to the board by itself.
  await button(p, 'Ride it').waitFor(); await p.keyboard.press('Enter'); await phase(p, 'ready'); assert.match(await p.locator('.prompt').innerText(), /Arrows flip it, A and D spin it/);
  await p.keyboard.down('ArrowUp'); await p.waitForFunction(() => /Tamedog/.test(document.querySelector('.ask .live')?.innerText || ''), null, { timeout: 5000 }); await p.keyboard.up('ArrowUp'); await phase(p, 'air'); await p.keyboard.press('Space');
  await phase(p, 'shown'); await p.waitForTimeout(450); await on(); await phase(p, 'ready'); assert.equal((await now(p)).n, 1); await p.done();
});

test('the first jump with a mouse: the game says to hold the button until that is understood', async () => {
  const p = await open(); await button(p, 'Get on the lift').click(); await button(p, /Regular/).click(); await phase(p, 'ready'); const line = () => p.locator('.prompt span').innerText(); const hand = () => p.evaluate(() => getComputedStyle(document.querySelector('.play [role=application]')).cursor);
  assert.match(await line(), /Hold the mouse button/); assert.equal(await hand(), 'grab');
  const at = await p.evaluate(() => { const c = window.tamedog.screen; window.__t = 100; c.input.now = () => window.__t; return [[0.8, 0], [-0.8, 0], [0, 0]].map(([x, y]) => { const q = c.map.at(x, y); return [q.x, q.y]; }); });
  const sweep = async () => { for (let i = 0; i <= 6; i++) { await p.evaluate(() => { window.__t += 0.02; }); await p.mouse.move(at[0][0] + ((at[1][0] - at[0][0]) * i) / 6, at[0][1]); } };
  await sweep(); assert.equal(await line(), 'Hold the mouse button down while you swipe.'); await p.mouse.click(...at[2]); assert.equal(await line(), 'Hold the button down and swipe across the board.'); assert.equal((await now(p)).phase, 'ready');
  assert.equal(await flick(p, 'back1'), 'Backflip'); assert.equal(await hand(), 'pointer'); await rideOn(p); await phase(p, 'ready'); const next = await line(); await sweep(); assert.equal(await line(), next, 'by now it is understood');
  // Reaching for the keyboard changes the words, and going back to the mouse changes them back.
  await p.keyboard.press('Shift'); await p.waitForFunction(() => /^Hold ←/.test(document.querySelector('.prompt span').innerText), null, { timeout: 5000 }); await p.mouse.move(5, 5); await p.mouse.down(); await p.mouse.up(); await p.waitForFunction((t) => document.querySelector('.prompt span').innerText !== t, 'Hold ←', { timeout: 5000 });
  assert.equal(await flick(p, 'back2'), 'Double Backflip'); await p.done();
});

test('on a wide window the words stand beside the board, on a narrow one below it, and it can change while you wait', async () => {
  const p = await open({ store: READY }); await p.evaluate(() => window.tamedog.play({ mode: 'free', target: 'back2-fs-540' })); await phase(p, 'ready');
  const look = () => p.evaluate(() => { const c = window.tamedog.screen; const R = (s) => { const r = document.querySelector(s).getBoundingClientRect(); return { l: r.left, r: r.right, t: r.top, b: r.bottom }; }; const at = (x, y) => c.map.at(x, y); return { card: R('.prompt'), label: R('.ask .chip'), head: R('.hud'), left: Math.min(at(-0.3, 1).x, at(-0.3, -1).x), top: at(0, 1).y, foot: at(0, -1).y, w: innerWidth, h: innerHeight }; });
  for (const [width, height] of [[1280, 720], [1024, 768], [1920, 1080], [2560, 1080], [1280, 720]]) {
    await p.setViewportSize({ width, height }); await p.waitForFunction((w) => window.tamedog.rig.w === w, width); const v = await look(); const what = `${width}x${height}`;
    assert.ok(v.card.r < v.left - 10 && v.card.l > 10, `${what}: beside the board`); assert.ok(v.label.b < v.card.t && v.label.t > v.head.b, `${what}: the label on top of it`); assert.ok(v.foot < v.h && v.foot - v.top > v.h * 0.25, `${what}: a board of a good size`);
    if (width !== 1280) continue; // and there it can be swiped
    assert.equal(await flick(p, 'back2-fs-540'), 'Frontside Double Rodeo 1260'.replace('Rodeo', 'Cork')); await rideOn(p); await phase(p, 'ready'); await p.evaluate(() => { window.tamedog.play({ mode: 'free', target: 'back2-fs-540' }); }); await phase(p, 'ready');
  }
  for (const [width, height] of [[800, 600], [600, 900], [390, 844]]) {
    await p.setViewportSize({ width, height }); await p.waitForFunction((w) => window.tamedog.rig.w === w, width); const v = await look(); const what = `${width}x${height}`;
    assert.ok(v.card.t > v.foot - 30 && v.card.b < v.h, `${what}: below the board, foot ${v.foot}, card ${v.card.t}`); assert.ok(v.label.t >= v.head.b - 1 && v.label.b < v.top, `${what}: the label over it`);
  }
  assert.equal(await flick(p, 'back2-fs-540'), 'Frontside Double Cork 1260'); await p.done();
});

test('the names of the grabs keep clear of each other and of the timing bar, with and without their keys', async () => {
  for (const [width, height] of [[320, 568], [390, 844], [800, 600], [1280, 720], [1920, 1080]]) {
    const p = await open({ viewport: { width, height }, store: { ...READY, stats: { throws: 20, landed: 9 } } }); await button(p, /Park Lap/).click(); await phase(p, 'ready'); await p.evaluate(() => { window.__t = 100; window.tamedog.screen.input.now = () => window.__t; });
    if (width > 390) { await p.keyboard.down('ArrowLeft'); await p.keyboard.down('a'); await p.evaluate(() => { window.__t += 0.5; }); await p.keyboard.up('ArrowLeft'); await p.keyboard.up('a'); } else await flick(p, 'back2-fs-540', { land: false }); await phase(p, 'air');
    const boxes = await p.evaluate(() => [...document.querySelectorAll('.zones span'), document.querySelector('.gauge .word'), document.querySelector('.gauge'), document.querySelector('.hud .quit'), document.querySelector('.scorebox')].map((e) => { const r = e.getBoundingClientRect(); return [e.innerText.replace(/\s+/g, ' ') || e.className, r.left, r.top, r.right, r.bottom]; }));
    assert.equal(boxes[6][0], 'Two flips'); assert.equal(boxes.slice(0, 6).every(([name]) => /^[←→↑↓AD] /.test(name)), width > 390, boxes.map((b) => b[0]).join());
    for (const a of boxes.slice(0, 6)) { assert.ok(a[1] >= 4 && a[3] <= width - 4, `${a[0]} is on the screen at ${width}`); for (const b of boxes) if (a !== b) assert.ok(Math.max(a[1] - b[3], b[1] - a[3], a[2] - b[4], b[2] - a[4]) >= 3, `${a[0]} and ${b[0]} at ${width} x ${height}`); } await p.done();
  }
});

test('on a wide poster the boards leave each other room', async () => {
  for (const [width, height] of [[1024, 768], [1280, 720], [2000, 900]]) {
    const p = await open({ viewport: { width, height }, store: READY });
    for (const id of ['back1', 'back3', 'spin-fs-1080', 'back3-fs-540']) {
      const gaps = await p.evaluate(async (id) => { const { idealPath } = await import('./src/core/sim.js'); const { parseId } = await import('./src/core/tricks.js'); const s = window.tamedog.stage; s.setFrame({ x: 0, y: 14, w: innerWidth, h: innerHeight * 0.63 }); s.poster(idealPath(parseId(id), {}), { duration: 0.01 }); while (!s.replay.landed) await new Promise((r) => requestAnimationFrame(r)); const g = s.ghosts.map((b) => b.position.clone()); return g.slice(1).map((q, i) => q.distanceTo(g[i])); }, id);
      const long = 1.56; assert.ok(gaps.length >= 3, id); assert.ok(Math.min(...gaps) > long * 0.72, `${id} at ${width}: ${gaps.map((x) => (x / long).toFixed(2))} board lengths apart`);
    } await p.done();
  }
});

test('the space bar closes a poster without starting the next jump', async () => {
  const p = await open({ store: READY }); await p.evaluate(() => { window.tamedog.play({ mode: 'free', target: 'air' }); window.__t = 100; window.tamedog.screen.input.now = () => window.__t; }); await phase(p, 'ready');
  await p.keyboard.press('Space'); await phase(p, 'air'); await p.evaluate(() => { window.__t += 0.9; }); await p.keyboard.press('Space'); assert.equal(await poster(p), 'Straight Air');
  await p.waitForTimeout(450); await p.keyboard.press('Space'); await phase(p, 'ready'); await p.waitForTimeout(250); assert.equal(await p.evaluate(() => window.tamedog.screen.phase), 'ready'); await p.done();
});

test('every trick asked for in Free Ride can be done with the swipe shown', async () => {
  const p = await open({ store: READY }); 
  for (const id of ['back1', 'spin-bs-360', 'front1-bs-180', 'wild1-fs-180', 'cork-fs-540']) {
    await p.evaluate((id) => window.tamedog.play({ mode: 'free', target: id }), id); await phase(p, 'ready'); const name = await p.evaluate(async (id) => (await import('./src/core/tricks.js')).trickName(id), id);
    assert.ok(await p.locator('.guide .run').count(), 'shows the swipe'); assert.equal(await flick(p, id), name); assert.match((await p.locator('.stamp').allInnerTexts()).join(), /new trick/i);
  } await p.done();
});

test('a whole game of S.N.O.W. against the dog', async () => {
  const p = await open({ store: READY }); await button(p, /S\.N\.O\.W/).click(); await button(p, /Puppy/).click(); const book = ['spin-bs-900', 'back2-bs-540', 'front2-fs-540', 'wild3', 'tame3', 'back3-bs-540', 'back3-fs-540', 'spin-fs-1080', 'spin-bs-1080', 'front3', 'cork-bs-1080', 'cork-fs-1080', 'back2-fs-540', 'front2-bs-540'];
  await p.evaluate(() => { window.tamedog.motion; const f = window.setTimeout; window.setTimeout = (g, ms, ...a) => f(g, ms / 6, ...a); });
  const t0 = Date.now(); while (Date.now() - t0 < 60000) { const s = await p.evaluate(() => { const c = window.tamedog.screen; return { phase: c.phase, over: !!document.querySelector('.card h2'), want: c.game?.target?.id, match: c.game?.phase === 'match', used: c.game?.used || [], dog: c.game?.player.dog }; }); if (s.over) break; if (s.phase === 'ready' && !s.dog) { await beat(p, s.match ? s.want : book.find((x) => !s.used.includes(x))); await p.waitForTimeout(60); } else await p.waitForTimeout(40); }
  assert.match(await p.locator('.card h2').innerText(), /You beat the dog|The dog wins/); const s = await save(p); assert.equal(s.stats.runs, 1); await p.done();
});

for (const [thing, o, card] of [['phone', { device: 'Pixel 7' }, 'Pass it to Rider 2'], ['computer', {}, 'Rider 2, you are up']]) test(`two riders share a ${thing} and it is always clear whose turn it is`, async () => {
  const p = await open({ ...o, store: READY }); await button(p, /S\.N\.O\.W/).click(); await button(p, `Play a friend on this ${thing}`).click(); await p.getByText(`Two riders, one ${thing}`).waitFor(); await button(p, 'Start').click(); await phase(p, 'ready'); assert.match(await p.locator('.prompt').innerText(), /Rider 1: set a trick/);
  assert.equal(await beat(p, 'back1'), 'Backflip'); await rideOn(p); await p.getByText(card).waitFor(); await button(p, 'I am Rider 2').click(); await phase(p, 'ready'); assert.match(await p.locator('.ask').innerText(), /Match it: Backflip/);
  await beat(p, null); assert.match(await p.locator('.poster').innerText(), /Rider 2 takes an S/); await p.done();
});

test('Last Chair ends after three bails', async () => {
  const p = await open({ store: READY }); await button(p, /Last Chair/).click(); for (let i = 0; i < 3; i++) { await beat(p, null); await rideOn(p); }
  await p.locator('.results').waitFor(); assert.match(await p.locator('.results').innerText(), /Last Chair/); await button(p, 'Ride again').click(); await phase(p, 'ready'); assert.equal(await p.evaluate(() => window.tamedog.screen.run.n), 0); await p.done();
});

test('the shop takes the money, and a reload remembers', async () => {
  const p = await open({ store: READY }); await button(p, /Shop/).click(); await p.locator('[data-id="moon"]').click(); await button(p, /Buy for 300/).click(); await button(p, 'Riding it').waitFor(); await p.getByRole('tab', { name: 'Skies' }).click(); await p.locator('[data-id="nightlaps"]').click(); await button(p, /Buy for 700/).click(); await button(p, 'Out the window now').waitFor();
  await p.locator('[data-id="powderday"]').click(); assert.ok(await button(p, /Buy for 500/).isDisabled(), 'cannot buy what you cannot afford'); await button(p, 'Back').click(); let s = await save(p); assert.equal(s.flakes, 0); assert.equal(s.board, 'moon'); assert.equal(s.sky, 'nightlaps');
  await p.reload(); await p.waitForFunction(() => window.tamedog?.screen); assert.equal(await p.evaluate(() => window.tamedog.stage.skyId), 'nightlaps'); s = await save(p); assert.equal(s.board, 'moon'); await p.done();
});

test('with a mouse, every board in the shop can be reached', async () => {
  const p = await open({ store: READY }); await button(p, /Shop/).click(); await p.locator('.rack').waitFor(); const hidden = () => p.evaluate(() => { const s = document.querySelector('.sheet').getBoundingClientRect(); return [...document.querySelectorAll('.rack button')].filter((b) => { const r = b.getBoundingClientRect(); return r.left < s.left || r.right > s.right || r.top < s.top || r.bottom > s.bottom; }).map((b) => b.dataset.id); });
  for (const [width, height] of [[1280, 720], [1024, 768], [1920, 1080]]) { await p.setViewportSize({ width, height }); await p.waitForTimeout(150); assert.deepEqual(await hidden(), [], `all on show at ${width} x ${height}`); }
  for (const [width, height] of [[500, 800], [1280, 560]]) { await p.setViewportSize({ width, height }); await p.waitForTimeout(150); await p.locator('.rack').evaluate((r) => { r.scrollLeft = 0; }); const off = await hidden(); assert.ok(off.length, 'here the row runs off the side'); const box = await p.locator('.rack').boundingBox(); await p.mouse.move(box.x + box.width / 2, box.y + 60); for (let i = 0; i < 60; i++) await p.mouse.wheel(0, 14); await p.waitForTimeout(150); assert.ok(!(await hidden()).includes(off.at(-1)), 'the wheel brings the last one'); }
  await p.done();
});

test('a challenge link opens the friend\'s lap and keeps their score in view', async () => {
  const a = await open({ store: { ...READY, name: 'MAX' } }); const code = await a.evaluate(async () => { const { Run } = await import('./src/game/rules.js'); const { encodeLine } = await import('./src/game/line.js'); const r = new Run('lap', { control: 'flick' }); for (const id of ['back1', 'spin-fs-720', 'wild1', 'tame1', 'front1', 'spin-bs-540', 'back2', 'wild2']) r.add({ id, landing: 'clean', grab: null, switched: false }); return encodeLine(r, 'MAX').toLowerCase(); }); await a.done();
  const p = await open({ store: READY, hash: `#line-${code}` }); await p.getByText('MAX calls you out').waitFor(); await button(p, 'Ride it').click(); await phase(p, 'ready'); assert.match(await p.locator('.ask').innerText(), /MAX: Backflip, 250/); await p.done();
  const q = await open({ store: READY, hash: '#line-nonsense' }); await q.locator('.home').waitFor(); await q.done();
});

const HELD = { ...READY, seen: { install: 2 } }; // has been offered the home screen often enough
const started = (p) => p.waitForFunction(() => window.tamedog?.screen && document.getElementById('boot').hidden, null, { timeout: 45000 });

test('an iPhone is shown how to put the game on the home screen, and is not nagged', async () => {
  const p = await open({ device: 'iPhone 13', store: READY }); await p.getByText('Is there room for a dog').waitFor(); await button(p, 'Add it').click(); const card = p.getByRole('dialog', { name: 'Put it on your home screen' }); await card.waitFor();
  assert.deepEqual(await card.locator('.howto li').allInnerTexts(), ['Tap •••, unless you can already see Share.', 'Tap Share.', 'Scroll down and tap Add to Home Screen.', 'Leave Open as Web App on and tap Add.']); await button(p, 'Got it').click(); assert.equal(await card.count(), 0);
  await p.reload(); await started(p); await p.waitForTimeout(1800); assert.equal(await p.locator('.bubble').count(), 0, 'asked once is enough for now');
  await button(p, /Settings/).click(); await button(p, 'Add it').click(); await card.waitFor(); await p.locator('.scrim').click({ position: { x: 5, y: 5 } }); assert.equal(await card.count(), 0, 'a tap beside it closes it'); assert.ok(await p.getByText('Controls').isVisible()); await p.done();
});

test('Android: the browser question waits until the player wants it, then nothing more is offered', async () => {
  const p = await open({ device: 'Pixel 7', store: READY });
  assert.ok(await p.evaluate(() => { const e = new Event('beforeinstallprompt', { cancelable: true }); e.prompt = async () => { window.__put = 1; window.dispatchEvent(new Event('appinstalled')); }; e.userChoice = Promise.resolve({ outcome: 'accepted' }); window.dispatchEvent(e); return e.defaultPrevented; }), 'the page keeps the question');
  await p.getByText('Is there room for a dog').waitFor(); assert.equal(await p.evaluate(() => window.__put), undefined); await button(p, 'Add it').click(); await p.getByText('Tamedog is on your home screen.').waitFor(); assert.equal(await p.evaluate(() => window.__put), 1);
  await button(p, /Settings/).click(); await p.getByText('Controls').waitFor(); assert.equal(await p.getByText('Home screen', { exact: true }).isVisible(), false); await p.done();
});

for (const [who, device, init] of [['iPhone', 'iPhone 13', () => { Object.defineProperty(navigator, 'standalone', { get: () => true }); }], ['Android', 'Pixel 7', () => { const real = window.matchMedia.bind(window); window.matchMedia = (q) => (/display-mode: standalone/.test(q) ? { matches: true, addEventListener() {} } : real(q)); }]]) test(`the installed app on ${who} does not ask to be installed`, async () => {
  const p = await open({ device, store: READY, init }); await p.waitForTimeout(who === 'iPhone' ? 1800 : 4600); assert.equal(await p.locator('.bubble').count(), 0); await button(p, /Settings/).click(); await p.getByText('Controls').waitFor(); assert.equal(await p.getByText('Home screen', { exact: true }).isVisible(), false); await p.done();
});

test('the back button closes one thing at a time and only leaves the game from the lodge', async () => {
  const p = await open({ device: 'Pixel 7', store: HELD }); const home = p.locator('.home'); const ask = p.getByRole('dialog', { name: 'Leave this run?' });
  await button(p, /Shop/).click(); await p.getByRole('tab', { name: 'Skies' }).waitFor(); await p.goBack(); await home.waitFor();
  await button(p, /Trickbook/).click(); await p.locator('[data-id="back1"]').click(); await button(p, 'Next trick').waitFor(); await p.goBack(); await p.locator('[data-id="back1"]').waitFor(); await p.goBack(); await home.waitFor();
  await button(p, /Settings/).click(); await button(p, 'Add it').click(); await p.getByRole('dialog').waitFor(); await p.goBack(); assert.equal(await p.getByRole('dialog').count(), 0); assert.ok(await p.getByText('Controls').isVisible(), 'the card closed, the page behind it stayed'); await p.goBack(); await home.waitFor();
  await button(p, /Park Lap/).click(); await flick(p, 'back1'); await p.goBack(); await ask.waitFor(); await p.goBack(); assert.equal(await ask.count(), 0, 'back again takes the question away'); assert.equal(await p.evaluate(() => window.tamedog.screen.run.n), 1);
  await p.goBack(); await ask.getByRole('button', { name: 'Leave' }).click(); await home.waitFor(); await p.waitForTimeout(300);
  await button(p, /Trickbook/).click(); await p.locator('[data-id="back1"]').waitFor(); await p.evaluate(() => { location.hash = 'something'; }); await p.waitForTimeout(300); assert.ok(await p.locator('[data-id="back1"]').isVisible(), 'a link within the page is not a step back'); await button(p, 'Back').click(); await home.waitFor(); await p.done();
});

// Chrome's own button passes over every step that a page has added without a tap, and Playwright's goBack does not.
// So this one presses the real thing, through an extension, and looks at the page without seeming to touch it.
test('the browser\'s real back button does the same, pressed again and again', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tamedog-')); const ext = path.join(dir, 'ext'); fs.mkdirSync(ext); fs.writeFileSync(path.join(ext, 'manifest.json'), JSON.stringify({ manifest_version: 3, name: 'back', version: '1.0', permissions: ['tabs'], background: { service_worker: 'back.js' } })); fs.writeFileSync(path.join(ext, 'back.js'), 'globalThis.back = async () => { const [t] = await chrome.tabs.query({ active: true }); await chrome.tabs.goBack(t.id); };');
  const c = await chromium.launchPersistentContext(path.join(dir, 'profile'), { channel: 'chromium', headless: true, viewport: { width: 412, height: 839 }, hasTouch: true, args: [`--disable-extensions-except=${ext}`, `--load-extension=${ext}`, ...GL] });
  try {
    const worker = c.serviceWorkers()[0] || await c.waitForEvent('serviceworker', { timeout: 20000 }); const p = c.pages()[0] || await c.newPage(); const errors = []; p.on('pageerror', (e) => errors.push(e.message));
    await p.addInitScript((d) => { for (const k of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) WebGL2RenderingContext.prototype[k] = () => {}; if (!sessionStorage.seeded) { sessionStorage.seeded = 1; localStorage.setItem('tamedog.v1', JSON.stringify(d)); } }, HELD);
    const cdp = await c.newCDPSession(p); const look = async (e) => (await cdp.send('Runtime.evaluate', { expression: e, returnByValue: true, userGesture: false })).result.value; const see = async (e) => { for (const end = Date.now() + 30000; Date.now() < end;) { if (await look(e).catch(() => false)) return; await new Promise((r) => { setTimeout(r, 40); }); } assert.fail(`never saw ${e}`); };
    const tap = async (sel, text = '') => { const at = await look(`(() => { const b = [...document.querySelectorAll('${sel}')].find((x) => (x.getAttribute('aria-label') || x.textContent).includes('${text}')); b.scrollIntoView({ block: 'center' }); const r = b.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })()`); await p.touchscreen.tap(...at); await p.waitForTimeout(400); };
    const back = async (e) => { await worker.evaluate(() => globalThis.back()); await see(e); await p.waitForTimeout(450); }; // a new screen ignores taps for a moment
    const HOME = "!!document.querySelector('.home')"; const ASK = "!!document.querySelector('[role=dialog]')"; const RUN = `!${ASK} && tamedog.screen.run?.n === 1`;
    await p.route('**/start.html', (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html><title>Messages</title><body style="margin:0"><a href="/index.html" style="display:block;height:400px">Play</a>' })); await p.goto(`${base}/start.html`); await p.mouse.click(100, 100); await see("!!window.tamedog?.screen && document.getElementById('boot').hidden");
    await tap('button', 'Trickbook'); await tap('[data-id="back1"]'); await see("!document.querySelector('[data-id=back1]')"); await back("!!document.querySelector('[data-id=back1]')"); await back(HOME);
    await tap('button', 'Park Lap'); await see("tamedog.screen.phase === 'ready'"); await p.mouse.move(300, 420); await p.mouse.down(); for (const x of [260, 210, 160, 110]) await p.mouse.move(x, 420); await p.mouse.up(); await see("tamedog.screen.phase === 'shown'"); await p.waitForTimeout(300);
    await back(ASK); await back(RUN); await back(ASK); await tap('[role=dialog] button', 'Leave'); await see(HOME); await p.waitForTimeout(300); assert.deepEqual(errors, []); await back("document.title === 'Messages'");
  } finally { await c.close(); fs.rmSync(dir, { recursive: true, force: true }); }
});

test('a finished lap counts, however the last poster is left', async () => {
  const p = await open({ store: HELD }); const hide = (v) => p.evaluate((v) => { Object.defineProperty(document, 'hidden', { get: () => v, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); }, v); let runs = 0;
  await button(p, /Park Lap/).click();
  for (const [id, how, leave] of [['spin-fs-180', 'the ✕', () => button(p, 'Leave').click()], ['spin-fs-360', 'Escape', () => p.keyboard.press('Escape')], ['spin-fs-540', 'the back button', () => p.goBack()], ['spin-fs-720', 'putting the game away', () => hide(true)]]) {
    await phase(p, 'ready'); await p.evaluate((id) => { const r = window.tamedog.screen.run; while (r.n < 7) r.add({ id, landing: 'clean', grab: null, switched: false }); }, id); await flick(p, 'back1'); const total = await p.evaluate(() => window.tamedog.screen.run.total);
    await leave(); await p.locator('.results').waitFor({ timeout: 2000 }); const s = await save(p); assert.deepEqual([s.best.flick.lap, s.stats.runs], [total, ++runs], how); if (how.startsWith('putting')) await hide(false); await p.waitForTimeout(400); await button(p, 'Ride again').click(); await p.evaluate(() => { window.tamedog.screen.input.now = () => window.__t; });
  } await p.done();
});

test('throwing, a finished lap counts when the ✕ is held on the last poster', async () => {
  const p = await open({ device: 'Pixel 7', motion: true, store: { ...HELD, control: 'throw' } }); await p.waitForFunction(() => window.tamedog.motion.status === 'live'); await button(p, /Park Lap/).click(); await phase(p, 'ready');
  await p.evaluate(() => { const r = window.tamedog.screen.run; while (r.n < 7) r.add({ id: 'back1', landing: 'clean', grab: null, switched: false }); }); await toss(p, 'left', 360); await poster(p); const total = await p.evaluate(() => window.tamedog.screen.run.total);
  const b = await button(p, /^Leave/).boundingBox(); await p.mouse.move(b.x + 20, b.y + 20); await p.mouse.down(); await p.locator('.results').waitFor({ timeout: 2000 }); await p.mouse.up(); assert.equal((await save(p)).best.throw.lap, total); await p.done();
});

test('throwing, the back button has to be meant', async () => {
  const p = await open({ device: 'Pixel 7', motion: true, store: { ...HELD, control: 'throw' } }); await p.waitForFunction(() => window.tamedog.motion.status === 'live'); await button(p, /Park Lap/).click(); await phase(p, 'ready');
  await p.goBack(); await p.getByText('Go back once more to leave.').waitFor(); assert.equal(await p.locator('.home').count(), 0); await p.goBack(); await p.locator('.home').waitFor(); await p.done();
});

test('the first lessons, played in real time: a flip, a double, a spin, and on to a lap', async () => {
  const p = await open({ device: 'Pixel 7' }); await button(p, /flick/i).click(); await button(p, /Regular/).click();
  for (const [id, name, ms] of [['back1', 'Backflip', 150], ['back2', 'Double Backflip', 60], ['spin-bs-180', 'Backside 180', 150]]) {
    await phase(p, 'ready'); assert.ok((await p.locator('.ask').innerText()).endsWith(name));
    // Swipe where the arrow is, then tap when the bar says so, as a player would.
    await p.evaluate(async ([id, ms]) => {
      const { strokeFor } = await import('./src/input/flick.js'); const c = window.tamedog.screen; const s = strokeFor(id, c.input); const [a, b] = [c.map.at(...s.from), c.map.at(...s.to)]; const until = async (f) => { while (!f()) await new Promise((r) => { requestAnimationFrame(r); }); };
      const at = (n, x, y, pointerId) => document.elementFromPoint(x, y).dispatchEvent(new PointerEvent(n, { bubbles: true, pointerId, pointerType: 'touch', clientX: x, clientY: y })); const t0 = performance.now(); at('pointerdown', a.x, a.y, 1);
      for (let k = 0; k < 1;) { await new Promise((r) => { setTimeout(r, 10); }); k = Math.min(1, (performance.now() - t0) / ms); at('pointermove', a.x + (b.x - a.x) * k, a.y + (b.y - a.y) * k, 1); } at('pointerup', b.x, b.y, 1);
      await until(() => document.querySelector('.gauge .word.now')); at('pointerdown', 200, 380, 2); at('pointerup', 200, 380, 2);
    }, [id, ms]);
    assert.equal(await poster(p), name); await p.waitForTimeout(450); await p.touchscreen.tap(200, 380);
  }
  await p.getByText('Your first Park Lap').waitFor(); await button(p, 'Ride it').click(); await phase(p, 'ready'); assert.equal(await p.evaluate(() => window.tamedog.screen.mode), 'lap'); await p.done();
});

test('a swipe on the poster goes straight into the next jump', async () => {
  const p = await open({ store: READY }); await button(p, /Park Lap/).click(); assert.equal(await flick(p, 'back1'), 'Backflip'); await p.waitForTimeout(450); const move = async (x) => { await p.evaluate(() => { window.__t += 0.02; }); await p.mouse.move(x, 420); };
  await p.mouse.move(760, 420); await p.mouse.down(); for (const x of [720, 680, 640, 600, 560, 520]) await move(x); await p.mouse.up(); await phase(p, 'air'); assert.equal(await p.evaluate(() => window.tamedog.screen.run.n), 1); await p.done();
});

test('no need to wait for the poster: a tap brings it up at once, and a swipe goes on through it', async () => {
  const p = await open({ store: READY }); await button(p, /Park Lap/).click(); await slowly(p); await flick(p, 'back1', { see: false }); assert.deepEqual(await now(p), { phase: 'verdict', n: 0 });
  await p.evaluate(() => { window.__t += 0.3; }); await p.mouse.click(640, 300); assert.deepEqual(await now(p), { phase: 'shown', n: 1 }, 'it is up'); await p.waitForTimeout(500); assert.deepEqual(await now(p), { phase: 'shown', n: 1 }, 'and one tap does no more than that');
  await rideOn(p); await flick(p, 'front1', { see: false }); await swipe(p); await phase(p, 'air'); assert.equal((await now(p)).n, 2, 'the jump counts'); await p.evaluate(() => { window.__t += 0.8; }); await p.keyboard.press('Space'); assert.equal((await now(p)).phase, 'verdict'); await p.waitForTimeout(300); await p.keyboard.press('Space'); assert.deepEqual(await now(p), { phase: 'shown', n: 3 }, 'the space bar does it too'); await p.done();
});

test('the dog can be hurried too, but what he sets has to be seen', async () => {
  const p = await open({ store: READY }); await button(p, /S\.N\.O\.W/).click(); await button(p, /Puppy/).click(); await phase(p, 'ready'); await p.evaluate(() => { Math.random = () => 0; }); // lands everything
  await beat(p, null); await slowly(p); await rideOn(p); await phase(p, 'poster');
  const seen = await p.evaluate(() => { const c = window.tamedog.screen; const fire = (n, x) => c.surface.dispatchEvent(new PointerEvent(n, { clientX: x, clientY: 430, pointerId: 7, bubbles: true })); fire('pointerdown', 640); fire('pointerup', 640); const up = [c.phase, c.game.log.length]; window.__t += 0.3; fire('pointerdown', 760); for (const x of [720, 680, 640, 600, 560, 520]) { window.__t += 0.02; fire('pointermove', x); } fire('pointerup', 520); return [...up, c.phase]; });
  assert.deepEqual(seen, ['shown', 2, 'shown'], 'his jump at once, but a swipe is too soon to know what to match');
  await p.waitForTimeout(550); await swipe(p); await phase(p, 'air'); assert.equal(await p.evaluate(() => window.tamedog.screen.game.phase), 'match'); await p.done();
});

test('the tap that closes a poster does not also take the phone from the next rider', async () => {
  const p = await open({ device: 'Pixel 7', store: READY }); await button(p, /S\.N\.O\.W/).click(); await button(p, /friend/).click(); await button(p, 'Start').click(); await phase(p, 'ready'); await beat(p, 'back1'); await rideOn(p);
  const b = await button(p, 'I am Rider 2').boundingBox(); const at = [b.x + b.width / 2, b.y + b.height / 2]; await p.waitForTimeout(400); await p.touchscreen.tap(...at); await phase(p, 'ready');
  await beat(p, null); await p.waitForTimeout(450); await p.touchscreen.tap(...at); await p.touchscreen.tap(...at); await p.waitForTimeout(100); assert.ok(await button(p, 'I am Rider 1').isVisible(), 'the card is still there'); await p.waitForTimeout(400); await p.touchscreen.tap(...at); await phase(p, 'ready'); await p.done();
});

test('a storm can be seen coming, and its sign takes over from the message', async () => {
  const p = await open({ store: READY }); const bad = () => p.evaluate(() => window.tamedog.stage.world.bad); await button(p, /Last Chair/).click(); await phase(p, 'ready');
  await p.evaluate(() => { for (const id of ['back1', 'front1', 'wild1', 'tame1']) window.tamedog.screen.run.add({ id, landing: 'clean', grab: null, switched: false }); }); await flick(p, 'back2'); await p.getByText('Storm is coming in. Green trails are closed.').waitFor(); assert.equal(await bad(), 0, 'not in the middle of a shot');
  await rideOn(p); await phase(p, 'ready'); assert.equal(await p.locator('.toast').count(), 0, 'said once'); assert.match(await p.locator('.ask').innerText(), /Green trails are closed/); assert.ok(await bad() > 0.1);
  await p.locator('.quit').click(); await p.locator('.card.mid .btn.quiet').click(); await p.locator('.home').waitFor(); assert.equal(await bad(), 0, 'the lodge has its own weather');
  await button(p, /S\.N\.O\.W/).click(); await button(p, /friend/).click(); await button(p, 'Start').click(); await phase(p, 'ready'); await p.evaluate(() => { for (let i = 0; i < 20; i++) window.tamedog.screen.game.play({ id: 'wild1', bail: 'edge' }); });
  await flick(p, 'back1'); await rideOn(p); await p.waitForTimeout(400); await button(p, 'I am Rider 2').click(); await phase(p, 'ready'); const s = await p.evaluate(() => { const c = window.tamedog.screen; return [c.game.storm, c.input.storm]; }); assert.ok(s[0] < 1 && s[0] === s[1], s.join()); assert.match(await p.locator('.ask').innerText(), /Match it: Backflip\s+Landing marks down to 9\d%/); assert.ok(await bad() > 0.5); await p.done();
});

test('any poster can be kept, not only the last one', async () => {
  const p = await open({ store: READY }); await button(p, /Park Lap/).click(); await flick(p, 'back1'); const [file] = await Promise.all([p.waitForEvent('download'), button(p, 'Share this poster').click()]); assert.equal(file.suggestedFilename(), 'tamedog-backflip.png');
  const b = fs.readFileSync(await file.path()); assert.deepEqual([b.readUInt32BE(16), b.readUInt32BE(20)], [1080, 1350]); await p.getByText('Poster saved.').waitFor(); assert.equal(await p.evaluate(() => window.tamedog.screen.phase), 'shown', 'the game waits'); await p.done();
});

test('while a poster is being sent the game waits, and then it goes on by itself', async () => {
  const p = await open({ device: 'Pixel 7', motion: true, store: THROWER, init: () => { navigator.canShare = () => true; navigator.share = (d) => new Promise((r) => { window.__sent = () => r(); window.__what = d.files?.[0]?.type; }); } }); await p.waitForFunction(() => window.tamedog.motion.status === 'live'); await button(p, /Park Lap/).click(); await phase(p, 'ready');
  await toss(p, 'left', 360); await poster(p); await button(p, 'Share this poster').click(); await p.waitForFunction(() => window.__sent); assert.equal(await p.evaluate(() => window.__what), 'image/png'); await p.waitForTimeout(4500); assert.equal(await p.evaluate(() => window.tamedog.screen.phase), 'shown', 'longer than a poster stays up');
  await p.evaluate(() => window.__sent()); await p.waitForTimeout(500); assert.equal(await p.evaluate(() => window.tamedog.screen.phase), 'shown', 'time to look at it again'); await phase(p, 'ready'); await p.done();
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

test('the game keeps itself for later without being asked', async () => {
  const main = fs.readFileSync(path.join(ROOT, 'src/main.js'), 'utf8').split("location.protocol === 'https:'"); assert.equal(main.length, 2, 'the one place that asks for a real address'); changed.set('/release3/src/main.js', main.join('true'));
  const p = await open({ store: READY, at: '/release3' }); await until(p, async () => { const w = await navigator.serviceWorker.getRegistration(); return !!w?.active && (await caches.keys()).some((k) => k.startsWith('tamedog-')); }, null, 'the offline copy is in');
  await restart(p, { offline: true }); await button(p, /Park Lap/).click(); await phase(p, 'ready'); await p.done();
});

test('the kept page also starts when the host sent it round a corner', async () => {
  tidy.add('/release4'); const p = await open({ store: READY, at: '/release4' }); assert.equal(p.url(), `${base}/release4/`); await offlineReady(p); assert.ok(await p.evaluate(async () => (await (await caches.open((await caches.keys())[0])).match('index.html')).redirected), 'the copy is one that was sent on');
  await restart(p); await restart(p, { offline: true }); await button(p, /Park Lap/).click(); await phase(p, 'ready'); await p.done();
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
  const p = await open({ hash: `#line-${code}` }); await button(p, 'Get on the lift').click(); await button(p, /Regular/).click(); for (const id of ['back1', 'back2', 'spin-bs-180']) { await flick(p, id); await rideOn(p); } await p.getByText('KIM calls you out').waitFor({ timeout: 9000 });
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
  for (const id of ['back1-bs-540', 'tame1', 'front2-fs-540']) { await beat(p, id); await p.waitForTimeout(600); const [name, box] = await p.evaluate(() => [document.querySelector('.lockup').textContent, (() => { const b = document.querySelector('.lockup').getBoundingClientRect(); return [...document.querySelectorAll('.lockup .line:not(.ruled) span')].map((s) => { const r = s.getBoundingClientRect(); return [r.left - b.left, r.right - b.right].map(Math.round); }); })()]);
    assert.ok(box.length && box.flat().every((d) => Math.abs(d) <= 4), `${name}: ${JSON.stringify(box)}`); await rideOn(p); await phase(p, 'ready'); }
  await p.done();
});

test('paging through the trickbook keeps the keyboard on the button', async () => {
  const p = await open({ store: READY }); await button(p, /Trickbook/).click(); await p.locator('[data-id="back1"]').click(); await button(p, 'Next trick').focus(); const name = () => p.getByRole('heading', { level: 2 }).first().getAttribute('aria-label'); const seen = new Set([await name()]);
  for (let i = 0; i < 3; i++) { await p.keyboard.press('Enter'); await p.waitForTimeout(60); seen.add(await name()); } assert.equal(seen.size, 4, [...seen].join()); await p.done();
});

test('settings do what they say, and starting over needs two taps', async () => {
  const p = await open({ store: { ...READY, tricks: { back1: { n: 3, stomped: 1, sw: 0, grabs: [], first: 1 } } } }); await button(p, /Settings/).click(); await p.getByRole('switch', { name: 'Sound' }).click(); await button(p, 'Goofy').click(); await p.getByLabel('Name on challenges').fill('zoë!!'); await p.getByLabel('Name on challenges').blur(); let s = await save(p); assert.deepEqual([s.sound, s.stance, s.name], [false, 'goofy', 'ZOE']);
  await button(p, 'Start over').click(); assert.equal((await save(p)).tricks.back1.n, 3); await button(p, /Click again/).click(); await p.getByText('Your phone is the snowboard').waitFor(); s = await save(p); assert.deepEqual(s.tricks, {}); await p.done();
});

test('settings offer what this device can do, and nothing else', async () => {
  const PHONE = [/Throw instead/, /^Vibration/, /Safety and setup again/]; const see = async (o, has, not) => { const p = await open({ ...o, store: READY }); await button(p, /Settings/).click(); await p.getByText('Shown on challenges you send').waitFor(); for (const t of has) assert.equal(await p.getByText(t).count(), 1, String(t)); for (const t of not) assert.equal(await p.getByText(t).count(), 0, String(t)); return p; };
  const phone = await see({ device: 'iPhone 13', motion: true, permission: 'granted' }, [...PHONE, /never leaves your phone/], [/Copy link/]); await phone.done();
  const p = await see({ context: { permissions: ['clipboard-read', 'clipboard-write'] } }, [/Copy link/, /Everything stays on this computer/], [...PHONE, /your phone\./, /finger/]);
  await button(p, 'Copy link').click(); await p.getByText('Link copied. Send it to your phone.').waitFor(); assert.match(await p.evaluate(() => navigator.clipboard.readText()), /^https:\/\/[a-z.]+\/$/); await p.done();
});

for (const [who, o] of [['a phone', { device: 'Pixel 7' }], ['a desktop', {}]]) test(`a monkey on ${who} cannot break it`, async () => {
  const p = await open({ ...o, store: READY }); let seed = 11; const r = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }; const { width: w, height: h } = p.viewportSize(); const t0 = Date.now(); let n = 0;
  while (Date.now() - t0 < 14000) { n++; if (r() < 0.45) { const b = p.locator('#ui button:visible'); const c = await b.count(); if (c) await b.nth(Math.floor(r() * c)).click({ timeout: 250, force: true }).catch(() => {}); } else if (r() < 0.6) { const x = w * r(); const y = h * r(); await p.mouse.move(x, y); await p.mouse.down(); await p.mouse.move(x + (r() - 0.5) * 300, y + (r() - 0.5) * 300, { steps: 3 }); await p.mouse.up(); } else if (r() < 0.5) await p.keyboard.press(['Space', 'Enter', 'ArrowUp', 'a', 'Tab', 'Escape'][Math.floor(r() * 6)]); else await p.setViewportSize(r() < 0.5 ? { width: h, height: w } : { width: w, height: h }); }
  assert.ok(n > 40, `only ${n} moves`); assert.ok(await p.evaluate(() => !!window.tamedog.screen.el.isConnected)); await p.done();
});

(async () => {
  await new Promise((r) => server.listen(0, '127.0.0.1', r)); base = `http://127.0.0.1:${server.address().port}`;
  browser = await chromium.launch({ args: GL });
  const want = process.argv[2] || ''; const share = /^(\d+)\/(\d+)$/.exec(want); const only = new RegExp(want, 'i'); const list = tests.filter((t, i) => (share ? i % share[2] === share[1] - 1 : only.test(t.name))); if (!list.length) { console.log('No test has a name like that.'); process.exit(1); } let failed = 0; let i = 0;
  await Promise.all(Array.from({ length: 5 }, async () => { while (i < list.length) { const t = list[i++]; const t0 = Date.now(); try { await t.f(); console.log(`ok      ${t.name} (${((Date.now() - t0) / 1000).toFixed(1)} s)`); } catch (e) { failed++; console.log(`NOT OK  ${t.name}\n        ${String(e.message).split('\n').slice(0, 9).join('\n        ')}\n        ${(e.stack || '').split('\n').find((l) => /play\.cjs/.test(l)) || ''}`); } } }));
  await browser.close(); server.close(); console.log(`\n${list.length - failed} of ${list.length} passed`); process.exitCode = failed ? 1 : 0;
})();
