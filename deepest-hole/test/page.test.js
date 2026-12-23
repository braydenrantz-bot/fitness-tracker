/* The real page in a real browser. Needs Playwright and is skipped without it.
   Run with: node --test "deepest-hole/test/*.test.js" */
const { test, before, after } = require('node:test'), assert = require('node:assert/strict'), http = require('node:http'), fs = require('node:fs'), path = require('node:path');
let pw = null; try { pw = require('playwright'); } catch (e) { /* skipped */ }
const ROOT = path.join(__dirname, '..'), TYPE = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' }, skip = pw ? false : 'Playwright is not installed';
let server, url, browser;
before(async () => {
  if (skip) return;
  server = http.createServer((q, r) => { const f = path.join(ROOT, q.url === '/' ? 'index.html' : path.normalize(q.url.split('?')[0])); if (!f.startsWith(ROOT) || !fs.existsSync(f)) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': TYPE[path.extname(f)] || 'application/octet-stream' }); r.end(fs.readFileSync(f)); });
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok)); url = 'http://127.0.0.1:' + server.address().port + '/'; browser = await pw.chromium.launch();
});
after(async () => { if (browser) await browser.close(); if (server) server.close(); });

const open = async ({ w = 390, h = 844, touch = false, ctx, init, arg } = {}) => {
  const c = ctx || await browser.newContext({ viewport: { width: w, height: h }, hasTouch: touch }), p = await c.newPage(); p.setDefaultTimeout(20000); p.errs = []; p.on('pageerror', (e) => p.errs.push(e.message));
  if (init) await p.addInitScript(init, arg); await p.goto(url); await p.waitForFunction(() => window.DHapp && DHapp.scene === 'title'); return p;
};
const S = (p, f, a) => p.evaluate(f, a);
const intro = async (p) => { await p.click('#b-go'); await p.waitForFunction(() => DHapp.ui.telling); await p.click('#story-skip'); await p.click('#sheet .acts button'); await p.waitForFunction(() => DHapp.scene === 'dive'); };
const home = async (p) => { await p.click('#t-home'); await p.waitForFunction(() => DHapp.scene === 'home', null, { timeout: 8000 }); };
const played = (best, time, id) => S0(best, time, id); // a finished-looking save, built in Node
const { DH } = require('./bot.js');
function S0(best, time, id) { const g = new DH.Game({ seed: 9 }); g.stats.trips = 5; g.stats.time = time; g.best = g.paidDepth = best; g.coins = 1234; if (id) g.id = id; return JSON.stringify(g.serialize()); }

test('fits four screen sizes with nothing off the side', { skip }, async () => {
  await Promise.all([[390, 844], [360, 640], [844, 390], [1280, 800]].map(async ([w, h]) => {
    const p = await open({ w, h, init: (s) => localStorage.setItem('deepest-hole-save-v1', s), arg: played(150, 900) }), wide = () => S(p, () => [...document.querySelectorAll('#app button, #app p, #app h2')].filter((n) => { const r = n.getBoundingClientRect(); return r.width && getComputedStyle(n).visibility !== 'hidden' && !n.closest('#from') && (r.right > innerWidth + 1 || r.left < -1); }).map((n) => n.textContent.slice(0, 30)));
    assert.deepEqual(await wide(), []); await p.click('#b-go'); await p.waitForFunction(() => DHapp.scene === 'home'); await p.waitForTimeout(700); assert.deepEqual(await wide(), [], w + ' garden');
    for (const t of ['orders', 'museum', 'journal']) { await S(p, (t) => { const b = document.getElementById('tab-' + t); if (!b.hidden) b.click(); }, t); assert.deepEqual(await wide(), [], w + ' ' + t); }
    await p.click('#b-menu'); await p.waitForTimeout(250); assert.deepEqual(await wide(), [], w + ' settings'); await p.keyboard.press('Escape'); await p.click('#b-dive'); await p.waitForFunction(() => DHapp.scene === 'dive'); await p.waitForTimeout(700); assert.deepEqual(await wide(), [], w + ' dive');
    assert.equal(await S(p, () => document.documentElement.scrollWidth <= innerWidth && document.documentElement.scrollHeight <= innerHeight + 1), true); assert.deepEqual(p.errs, []); await p.context().close();
  }));
});

test('first ten minutes: intro, dig, home, buy, reload', { skip }, async () => {
  const p = await open(); await intro(p); await p.keyboard.down('ArrowDown'); await p.waitForFunction(() => DHapp.game.p.y >= 5, null, { timeout: 15000 }); await p.keyboard.up('ArrowDown'); await S(p, () => { DHapp.game.gotOre(0, 30, 5); DHapp.game.gotOre(0, 30, 5); DHapp.game.gotOre(0, 30, 5); DHapp.game.gotOre(0, 30, 5); });
  await home(p); assert.ok(await S(p, () => DHapp.game.coins) >= 20); await p.click('[data-k=bag]'); await p.waitForTimeout(150);
  const at = await S(p, () => ({ coins: DHapp.game.coins, up: DHapp.game.up, best: DHapp.game.best })); await p.reload(); await p.waitForFunction(() => window.DHapp && DHapp.scene === 'title'); assert.equal(await p.textContent('#b-go'), 'Keep digging');
  assert.deepEqual(await S(p, () => ({ coins: DHapp.game.coins, up: DHapp.game.up, best: DHapp.game.best })), at); await p.click('#b-go'); assert.equal(await S(p, () => DHapp.scene), 'home'); assert.deepEqual(p.errs, []); await p.context().close();
});

test('a finger drag digs, a tap elsewhere does not get stuck', { skip }, async () => {
  const p = await open({ touch: true }); await intro(p); const cdp = await p.context().newCDPSession(p), t = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
  await t('touchStart', 200, 600); await t('touchMove', 202, 640); await t('touchMove', 203, 660); await p.waitForFunction(() => DHapp.game.p.y >= 2, null, { timeout: 20000 }); assert.equal(await S(p, () => document.getElementById('stick').hidden), false); await t('touchEnd'); await p.waitForTimeout(700); assert.equal(await S(p, () => document.getElementById('stick').hidden), true);
  const y = await S(p, () => DHapp.game.p.y); await p.waitForTimeout(500); assert.equal(await S(p, () => DHapp.game.p.y), y, 'stops when the finger lifts'); assert.deepEqual(p.errs, []); await p.context().close();
});

test('a save code moves the hole to another browser, and a bad one is refused', { skip }, async () => {
  const p = await open({ init: (s) => localStorage.setItem('deepest-hole-save-v1', s), arg: played(321, 5000, 'aaa') }), code = await S(p, () => DHapp.export()), q = await open(); assert.match(code, /^DH1\./);
  await q.click('#b-title-menu'); await q.click('text=Bring a save'); const box = q.locator('#sheet textarea').last(); await box.fill('DH1.nonsense'); await q.click('text=Load this code'); assert.match(await q.textContent('#sheet'), /not a Deepest Hole code/); await box.fill(code.slice(0, 40) + '\n ' + code.slice(40)); await q.click('text=Load this code');
  await q.waitForFunction(() => DHapp.scene === 'home'); assert.equal(await S(q, () => DHapp.game.best), 321); assert.equal(await S(q, () => DHapp.game.id), 'aaa'); assert.deepEqual([...p.errs, ...q.errs], []); await p.context().close(); await q.context().close();
});

/* A stand-in for the account copy: one document, a slow answer, and a log of every write */
const fake = ({ local, far, mode }) => {
  if (local) localStorage.setItem('deepest-hole-save-v1', local); window.log = []; const doc = { onSnapshot(ok, bad) { let on = true; if (mode === 'error') setTimeout(() => bad({ code: 'permission_denied' }), 80); else { setTimeout(() => on && ok({ exists: false, metadata: { fromCache: true, hasPendingWrites: false }, data: () => undefined }), 30); setTimeout(() => on && ok({ exists: !!far, metadata: { fromCache: false, hasPendingWrites: false }, data: () => (far ? Object.freeze({ v: 1, save: far }) : undefined) }), 140); } return () => { on = false; }; }, async set(d) { window.log.push({ at: performance.now(), id: d.id, best: d.best, bytes: JSON.stringify(d).length }); if (mode === 'full') throw { code: 'invalid_argument' }; } };
  window.claude = { use: async (n) => (mode === 'none' ? null : n === 'db' ? { doc: () => doc } : { id: async () => 'u1' }) };
};
const state = (p) => S(p, () => ({ best: DHapp.game.best, id: DHapp.game.id, writes: window.log.length, wrote: window.log.map((w) => w.best), dialog: DHapp.ui.busy ? document.getElementById('sheet').textContent : '' }));
test('account copy: the right hole wins and nothing is lost', { skip }, async () => {
  const go = async (a) => { const p = await open({ init: fake, arg: a }); await p.waitForTimeout(420); const s = await state(p); s.p = p; assert.deepEqual(p.errs, []); return s; };
  const [first, newer, older, blank, two, none, error, junk] = await Promise.all([
    go({ local: played(150, 900, 'a') }), go({ local: played(150, 900, 'a'), far: played(420, 9000, 'a') }), go({ local: played(420, 9000, 'a'), far: played(150, 900, 'a') }), go({ far: played(420, 9000, 'a') }),
    go({ local: played(150, 900, 'a'), far: played(420, 9000, 'b') }), go({ local: played(150, 900, 'a'), mode: 'none' }), go({ local: played(150, 900, 'a'), mode: 'error' }), go({ local: played(150, 900, 'a'), far: '{"v":9}' })]);
  assert.deepEqual([first.best, first.wrote], [150, [150]], 'nothing stored yet: this hole goes up'); assert.deepEqual([newer.best, newer.wrote], [420, []], 'the account copy is further on'); assert.equal(await S(newer.p, () => JSON.parse(localStorage.getItem('deepest-hole-save-v1')).best), 420);
  assert.deepEqual([older.best, older.wrote], [420, [420]], 'this device is further on'); assert.equal(blank.best, 420, 'a new device picks up the hole'); assert.match(two.dialog, /two holes/); assert.deepEqual(two.wrote, [], 'two different holes: ask before writing');
  await two.p.click('text=The one with my account'); assert.equal(await S(two.p, () => DHapp.game.best), 420); for (const s of [none, error]) { assert.equal(s.best, 150); assert.equal(s.writes, 0); } assert.equal(junk.best, 150, 'an unreadable copy is ignored');
  for (const s of [first, newer, older, blank, two, none, error, junk]) await s.p.context().close();
});
test('account copy: writes are spaced out, and a refusal stops them', { skip }, async () => {
  const p = await open({ init: fake, arg: { local: played(150, 900, 'a') } }); await p.waitForTimeout(400); await S(p, () => { for (let i = 0; i < 20; i++) DHapp.save(); }); await p.waitForTimeout(300); assert.equal((await state(p)).writes, 1); await p.context().close();
  const q = await open({ init: fake, arg: { local: played(150, 900, 'a'), mode: 'full' } }); await q.waitForTimeout(500); await S(q, () => DHapp.save()); await q.waitForTimeout(200); assert.equal((await state(q)).writes, 1); assert.deepEqual(q.errs, []); await q.context().close();
});

test('both endings, then a new hole', { skip }, async () => {
  await Promise.all(['leave', 'keep'].map(async (kind, n) => {
    const p = await open({ w: n ? 1280 : 390, h: n ? 800 : 844 });
    await S(p, () => { const g = DHapp.game; g.up.drill = 20; g.up.lantern = 20; g.stats.trips = 99; for (let k = 1; k <= 9; k++) { g.pages.add(k - 1); g.pageText[k - 1] = ['x']; g.best = k * 100; g.atDepot(k); g.openHatch(k); } g.pages.add(9); g.pageText[9] = ['x']; g.events.length = 0; });
    await p.click('#b-go'); await p.waitForFunction(() => DHapp.scene === 'home'); await p.click('#b-dive'); await S(p, () => { const g = DHapp.game; g.mode = 'dive'; g.travel = null; g.p = g.newPlayer(28, 997); g.world.set(28, 997, 0); g.trip.layer = 9; g.trip.top = 997; }); await p.keyboard.down('ArrowDown'); await p.waitForFunction(() => DHapp.scene === 'end', null, { timeout: 15000 }); await p.keyboard.up('ArrowDown');
    await p.waitForFunction(() => DHapp.ui.telling, null, { timeout: 15000 }); await p.click('#story-skip'); await p.waitForTimeout(1000); await p.click(`#sheet .acts button:nth-child(${n + 1})`); await p.waitForFunction(() => DHapp.ui.telling); await p.click('#story-skip'); await p.waitForSelector('#sheet .tally'); assert.equal(await S(p, () => [...DHapp.game.endings].join()), kind); assert.equal(await S(p, () => /undefined|NaN|\[object/.test(document.getElementById('sheet').textContent)), false);
    if (n) { await p.click('text=Dig a new hole'); await p.click('#sheet .acts button'); await p.click('#story-skip'); await p.waitForFunction(() => DHapp.scene === 'home'); assert.equal(await S(p, () => DHapp.game.loop), 1); } else { await p.click('text=Back to the garden'); await p.waitForFunction(() => DHapp.scene === 'home'); assert.equal(await S(p, () => DHapp.game.loop), 0); }
    await p.click('#b-dive'); await p.waitForFunction(() => DHapp.scene === 'dive'); assert.deepEqual(p.errs, []); await p.context().close();
  }));
});

test('nothing can scroll the game off the screen', { skip }, async () => {
  for (const old of [false, true]) { const p = await open({ h: 664 }); if (old) await S(p, () => { document.getElementById('app').style.overflow = 'hidden'; });
    await S(p, () => { document.getElementById('app').scrollTop = 400; document.getElementById('b-dive').scrollIntoView(); }); await p.waitForTimeout(200); assert.equal(await S(p, () => document.getElementById('app').scrollTop + scrollY), 0); await p.context().close(); }
});

test('an old tab never overwrites newer progress', { skip }, async () => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } }), arg = played(150, 900, 'same'), init = (s) => { if (!localStorage.getItem('deepest-hole-save-v1')) localStorage.setItem('deepest-hole-save-v1', s); };
  const a = await open({ ctx, init, arg }), b = await open({ ctx, init, arg });
  await b.click('#b-go'); await b.waitForFunction(() => DHapp.scene === 'home'); await b.click('#b-dive'); await S(b, () => { const g = DHapp.game; g.stats.time += 3600; g.best = g.paidDepth = 420; DHapp.input.want.home = true; }); await b.waitForFunction(() => DHapp.scene === 'home', null, { timeout: 9000 });
  await a.bringToFront(); await S(a, () => { Object.defineProperty(document, 'hidden', { get: () => true, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); }); await a.close({ runBeforeUnload: true }); await b.waitForTimeout(300);
  assert.equal(await S(b, () => JSON.parse(localStorage.getItem('deepest-hole-save-v1')).best), 420); await ctx.close();
});
