// Runs the real page and server code against a local Netlify database and a pretend leaderboard.
import { createServer } from 'node:http'; import { createRequire } from 'node:module'; import { readFileSync, existsSync, mkdtempSync } from 'node:fs'; import { tmpdir } from 'node:os'; import assert from 'node:assert/strict';
import { BlobsServer } from '@netlify/blobs/server'; import { getStore } from '@netlify/blobs';
const { chromium } = createRequire(import.meta.url)('playwright');
const blobs = new BlobsServer({ directory: mkdtempSync(tmpdir() + '/gdb-'), token: 't' }); const { port } = await blobs.start();
process.env.NETLIFY_BLOBS_CONTEXT = Buffer.from(JSON.stringify({ edgeURL: `http://localhost:${port}`, uncachedEdgeURL: `http://localhost:${port}`, token: 't', siteID: 's' })).toString('base64');
const day = new Date().toISOString().slice(0, 10);
const lb = createServer((q, r) => { const u = new URL(q.url, 'http://x'); r.setHeader('content-type', 'application/json'); r.end(JSON.stringify({ rows: u.searchParams.get('day') === day ? [{ id: 'a' }, { id: 'b' }] : [] })); }).listen(0); await new Promise((r) => lb.once('listening', r));
process.env.DAILY_FEED = `http://localhost:${lb.address().port}/`;
const api = (await import('../netlify/functions/api.mjs')).default; const store = getStore('gamedb');
await store.setJSON('catalog/main', { days: { '2026-12-17': 8 }, games: [{ id: 'daily-circuit', name: 'Daily Circuit', reach: 'public', links: [], updated: day }, { id: 'x', name: 'Solo', reach: 'private', links: [] }] });
await store.setJSON('issues/i1', { game: 'x', title: 'Broken thing', pri: 'High', state: 'open', created: day });
const type = { html: 'text/html', js: 'text/javascript', png: 'image/png', webmanifest: 'application/manifest+json' };
const web = createServer(async (q, r) => { const url = `http://${q.headers.host}${q.url}`;
  if (q.url === '/api/data') { let body = ''; for await (const c of q) body += c; const a = await api(new Request(url, { method: q.method, headers: q.headers, body: body || undefined })); r.writeHead(a.status, { 'content-type': 'application/json' }); return r.end(await a.text()); }
  const f = new URL('../public' + (q.url === '/' ? '/index.html' : q.url), import.meta.url); if (!existsSync(f)) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': type[f.pathname.split('.').pop()] }); r.end(readFileSync(f)); }).listen(0); await new Promise((r) => web.once('listening', r));
const at = `http://localhost:${web.address().port}`; const post = (body, h = {}) => fetch(at + '/api/data', { method: 'POST', headers: { 'content-type': 'application/json', origin: at, ...h }, body: JSON.stringify(body) }).then((r) => r.status);
assert.equal(await post({ op: 'set', path: 'issues/z', data: {} }, { origin: 'https://evil.example' }), 403); assert.equal(await post({ op: 'set', path: 'catalog/main', data: {} }), 400); assert.equal(await post({ op: 'update', path: 'issues/none', data: {} }), 404);
const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 390, height: 844 } }); const p = await ctx.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
await p.goto(at); await p.waitForSelector('.cart'); const nums = () => p.locator('.nums').innerText();
assert.match(await nums(), /2\s*raced Daily Circuit today/); assert.match(await p.locator('#days').innerText(), /8/);
await p.click('[data-f]'); await p.waitForFunction(() => document.querySelector('.nums .hot').textContent === '0'); assert.equal((await store.get('issues/i1', { type: 'json' })).state, 'fixed');
await p.click('#addI'); await p.fill('#iN', 'New bug'); await p.click('#iF .go'); await p.waitForSelector('.issue h3:has-text("New bug")');
await p.click('#addG'); await p.fill('#gN', 'Mine'); await p.click('#gF .go'); await p.waitForFunction(() => document.querySelectorAll('.cart').length === 3);
await p.reload(); await p.waitForSelector('.issue h3:has-text("New bug")'); assert.equal(await p.locator('.cart').count(), 3);
await p.evaluate(() => navigator.serviceWorker.ready); await p.waitForTimeout(500); await p.reload(); await p.waitForSelector('.cart'); await ctx.setOffline(true); await p.reload(); await p.waitForSelector('.cart'); assert.equal(await p.locator('.cart').count(), 3);
await p.click('#addI'); await p.fill('#iN', 'Offline'); await p.click('#iF .go'); await p.waitForSelector('#msg:has-text("did not save")');
assert.deepEqual(errs, []); assert.equal(await p.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0);
console.log('All checks passed'); await b.close(); web.close(); lb.close(); await blobs.stop(); process.exit(0);
