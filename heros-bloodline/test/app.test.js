/* Installing and playing offline, in a real browser. Skipped without Playwright. */
const { test } = require('node:test'), assert = require('node:assert/strict'), http = require('node:http'), fs = require('node:fs'), path = require('node:path');
let pw = null; try { pw = require('playwright'); } catch (e) { /* skipped */ }
const ROOT = path.join(__dirname, '..'), TYPE = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png' }, skip = pw ? false : 'Playwright is not installed';
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');

test('every file the page loads is in the offline list', () => {
  const list = new Function('self', read('sw.js').replace(/self\.addEventListener[\s\S]*/, '') + '; return FILES;')({}), used = [...read('index.html').matchAll(/(?:src|href)="((?!https?:|data:)[^"]+)"/g)].map((m) => m[1]);
  assert.ok(used.length > 11); for (const f of [...used, ...JSON.parse(read('manifest.json')).icons.map((i) => i.src)]) assert.ok(list.includes(f), f);
  for (const f of list) assert.ok(f === './' || fs.existsSync(path.join(ROOT, f)), f);
});

test('installs, plays offline from a subfolder, updates whole, leaves other caches alone', { skip }, async () => {
  const swap = {}; let broken = '';
  const server = http.createServer((q, r) => { const u = q.url.split('?')[0], f = u === '/games/blood/' ? 'index.html' : u.replace('/games/blood/', ''); const p = path.join(ROOT, f); if (f === broken || !u.startsWith('/games/blood/') || !p.startsWith(ROOT) || !fs.existsSync(p)) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': TYPE[path.extname(p)] }); r.end(swap[f] || fs.readFileSync(p)); });
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok)); const url = 'http://127.0.0.1:' + server.address().port + '/games/blood/', b = await pw.chromium.launch();
  try {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 } }), p = await ctx.newPage(), errs = []; p.setDefaultTimeout(15000); p.on('pageerror', (e) => errs.push(e.message));
    await ctx.route(/fonts\.(googleapis|gstatic)/, (r) => r.abort()); // the lettering is optional
    const ready = () => p.waitForFunction(() => window.HBapp && HBapp.scene === 'title'), cached = (f) => p.evaluate(async (f) => { const r = await (await caches.open('heros-bloodline-files')).match(new URL(f, location.href).href); return r && r.text(); }, f);
    await p.goto(url); await p.evaluate(() => caches.open('reprank-v1')); await ready(); await p.waitForFunction(() => navigator.serviceWorker.controller);
    const cdp = await ctx.newCDPSession(p), man = await cdp.send('Page.getAppManifest'); assert.deepEqual(man.errors, []); assert.deepEqual((await cdp.send('Page.getInstallabilityErrors')).installabilityErrors.filter((e) => e.errorId !== 'in-incognito'), []);
    // the button is there only once the browser offers it
    await p.click('#b-set'); const btn = p.getByRole('button', { name: 'Install the game' }); await p.keyboard.press('Escape');
    await p.evaluate(() => { const e = new Event('beforeinstallprompt', { cancelable: true }); e.prompt = () => { window.asked = true; }; e.userChoice = Promise.resolve({ outcome: 'accepted' }); dispatchEvent(e); });
    await p.waitForTimeout(400); await p.click('#b-set'); await btn.click(); assert.equal(await p.evaluate(() => window.asked), true);
    // no signal
    await new Promise((ok) => { server.close(ok); server.closeAllConnections(); }); await p.reload(); await ready(); await p.click('#b-go'); await p.click('#sheet .acts button'); await p.waitForFunction(() => HBapp.ui.telling); assert.equal(await p.evaluate(async () => (await fetch('icons/icon-192.png')).ok), true);
    // a broken new version is not taken; a whole one is, and shows on the start after
    await new Promise((ok) => server.listen(new URL(url).port, '127.0.0.1', ok)); swap['js/data.js'] = read('js/data.js') + '\nHB.newer = true;'; broken = 'js/scenes.js';
    await p.reload(); await ready(); await p.waitForTimeout(1200); assert.ok(!(await cached('js/data.js')).includes('newer'), 'half an update was kept');
    broken = ''; await p.reload(); await ready(); await p.waitForFunction(async () => (await (await (await caches.open('heros-bloodline-files')).match(new URL('js/data.js', location.href).href)).text()).includes('newer')); await p.reload(); await ready(); assert.equal(await p.evaluate(() => HB.newer), true);
    assert.equal(await p.evaluate(() => caches.has('reprank-v1')), true); assert.deepEqual(errs, []);
    // iPhone: no prompt exists, so the game explains it
    const i = await b.newContext({ ...pw.devices['iPhone 13'], defaultBrowserType: undefined }), q = await i.newPage(); await q.goto(url); await q.waitForFunction(() => window.HBapp && HBapp.scene === 'title'); await q.click('#b-set'); await q.getByRole('button', { name: 'Install the game' }).click(); assert.match(await q.textContent('#sheet'), /Add to Home Screen/);
    if (process.env.SHOT) await q.screenshot({ path: process.env.SHOT, scale: 'css' });
  } finally { await b.close(); server.close(); }
});
