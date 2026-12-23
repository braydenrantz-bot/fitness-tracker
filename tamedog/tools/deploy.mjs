// Puts the game online, on Netlify: only the files a player needs, and only the
// ones that changed since last time. No Netlify software needed.
//   node tools/deploy.mjs            a trial copy at an address of its own
//   node tools/deploy.mjs --live     the real address
// It asks for a token in NETLIFY_AUTH_TOKEN, unless a proxy adds one.
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { page, PAGES, version } from './stamp.mjs';

const SITE = 'playtamedog'; // https://playtamedog.netlify.app
const PARTS = ['index.html', '404.html', '_headers', 'manifest.webmanifest', 'style.css', 'sw.js', 'src', 'vendor', 'assets'];

const root = new URL('../', import.meta.url); const live = process.argv.includes('--live'); const token = process.env.NETLIFY_AUTH_TOKEN;
const walk = (p) => (statSync(new URL(p, root)).isDirectory() ? readdirSync(new URL(`${p}/`, root)).filter((f) => !f.startsWith('.')).flatMap((f) => walk(`${p}/${f}`)) : [p]);

async function api(method, path, body, type = 'application/json') {
  for (let turn = 1; ; turn++) {
    const res = await fetch(`https://api.netlify.com/api/v1${path}`, { method, headers: { 'User-Agent': 'tamedog-deploy', ...(body ? { 'Content-Type': type } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body }).catch((e) => ({ ok: false, status: 503, text: async () => e.message }));
    if (res.ok) return res.json(); const why = (await res.text()).slice(0, 300);
    if (turn > 4 || (res.status < 500 && res.status !== 429)) throw new Error(`${method} ${path}: ${res.status} ${why}`);
    await new Promise((r) => { setTimeout(r, 1000 * 2 ** turn); });
  }
}

/** Being online is not the same as being open: ask as a stranger would. */
async function who(url) {
  const { status } = await fetch(url).catch(() => ({ status: 0 }));
  return status === 200 ? 'Anyone with the link can open it.' : status === 401 ? 'Only you can open it, signed in to Netlify: the project is private (Project visibility).' : `It does not open yet: ${status || 'no answer'}.`;
}

const stale = version(); if (stale.now !== stale.want || Object.keys(PAGES).some((f) => page(f).now !== page(f).want)) { console.error('Run node tools/stamp.mjs first: players would keep the old version.'); process.exit(1); }
const files = PARTS.flatMap(walk); const data = new Map(files.map((f) => [f, readFileSync(new URL(f, root))])); const sums = new Map(files.map((f) => [f, createHash('sha1').update(data.get(f)).digest('hex')]));

const mine = (await api('GET', `/sites?filter=all&name=${SITE}`)).find((s) => s.name === SITE);
const site = mine || await api('POST', '/sites', JSON.stringify({ name: SITE })); if (!mine) console.log(`New site: ${site.ssl_url}`);
const deploy = await api('POST', `/sites/${site.id}/deploys`, JSON.stringify({ files: Object.fromEntries([...sums].map(([f, s]) => [`/${f}`, s])), draft: !live, title: `Tamedog ${stale.now}` }));

const wanted = new Set(deploy.required); const send = files.filter((f) => wanted.has(sums.get(f)) && wanted.delete(sums.get(f)));
console.log(`${files.length} files, ${Math.round([...data.values()].reduce((n, d) => n + d.length, 0) / 1024)} KB. ${send.length} to send.`);
await Promise.all(Array.from({ length: 4 }, async () => { while (send.length) { const f = send.shift(); await api('PUT', `/deploys/${deploy.id}/files/${f.split('/').map(encodeURIComponent).join('/')}`, data.get(f), 'application/octet-stream'); } }));

for (const end = Date.now() + 90000; ;) {
  const d = await api('GET', `/deploys/${deploy.id}`);
  if (d.state === 'ready') { const url = live ? d.ssl_url : d.deploy_ssl_url; console.log(`${live ? 'The real address' : 'Trial'}: ${url}\nDeploy ${d.id}, version ${stale.now}\n${await who(url)}`); break; }
  if (d.state === 'error' || Date.now() > end) throw new Error(`The deploy is ${d.state}: ${d.error_message || 'no reason given'}`); await new Promise((r) => { setTimeout(r, 1500); });
}
