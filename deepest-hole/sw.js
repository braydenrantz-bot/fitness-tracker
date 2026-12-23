/* Deepest Hole offline copy.
   The game always starts from the saved copy, so it opens at once and works without a signal.
   After it has started, the page asks for a check: every file is fetched again, and the saved copy
   is replaced only if all of them arrived. A new version therefore shows on the next start, and old
   and new files never mix. Other apps on the same address keep their caches; only ours is touched. */
const CACHE = 'deepest-hole-files', FONTS = 'deepest-hole-fonts';
const FILES = ['./', 'style.css', 'manifest.json', 'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png',
  ...['data', 'world', 'game', 'art', 'paint', 'scene', 'render', 'title', 'audio', 'ui', 'install', 'main'].map((n) => 'js/' + n + '.js')];
const abs = (f) => new URL(f, self.registration.scope).href;

async function refresh() {
  const got = await Promise.all(FILES.map(async (f) => { const r = await fetch(abs(f), { cache: 'no-cache' }); if (!r.ok || r.redirected) throw new Error(f + ' ' + r.status); return [abs(f), r]; }));
  const c = await caches.open(CACHE); await Promise.all(got.map(([u, r]) => c.put(u, r)));
}
/* The lettering comes from Google Fonts. Without it the game still works in the phone's own font. */
async function fonts(css) {
  const c = await caches.open(FONTS); if (!css || await c.match(css)) return;
  const r = await fetch(css); if (!r.ok) return;
  const files = [...(await r.clone().text()).matchAll(/\/\* latin \*\/[^}]*?url\(([^)]+)\)/g)].map((m) => m[1]);
  await c.addAll([...new Set(files)]); await c.put(css, r);
}

self.addEventListener('install', (e) => e.waitUntil(refresh().then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('message', (e) => { if (e.data && e.data.check) e.waitUntil(Promise.allSettled([refresh(), fonts(e.data.fonts)])); });
self.addEventListener('fetch', (e) => {
  const q = e.request, u = new URL(q.url); if (q.method !== 'GET') return;
  const font = /^fonts\.(googleapis|gstatic)\.com$/.test(u.hostname);
  if (!font && !q.url.startsWith(self.registration.scope)) return;
  const key = font ? q.url : q.mode === 'navigate' ? abs('./') : u.origin + u.pathname;
  e.respondWith(caches.open(font ? FONTS : CACHE).then((c) => c.match(key)).then((r) => r || fetch(q)));
});
