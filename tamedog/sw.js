// Offline play. The whole game is a few dozen small files: keep a copy, answer
// from it at once, and refresh it in the background for next time.
//
// This worker only looks after this folder and only touches caches whose names
// start with "tamedog-". Another app on the same site may clear every cache it
// does not know, so a missing cache is normal here: it is simply filled again.

const CACHE = 'tamedog-v1';
const FILES = [
  './', 'index.html', 'style.css', 'manifest.webmanifest', 'vendor/three.js',
  'src/main.js', 'src/app.js', 'src/modes/play.js',
  'src/core/flight.js', 'src/core/quat.js', 'src/core/sensors.js', 'src/core/sim.js', 'src/core/tricks.js',
  'src/game/line.js', 'src/game/quests.js', 'src/game/rules.js', 'src/game/snow.js',
  'src/input/flick.js', 'src/input/throw.js',
  'src/platform/audio.js', 'src/platform/haptics.js', 'src/platform/host.js', 'src/platform/rig.js', 'src/platform/share.js', 'src/platform/store.js',
  'src/scene/board.js', 'src/scene/designs.js', 'src/scene/stage.js', 'src/scene/world.js',
  'src/ui/book.js', 'src/ui/challenge.js', 'src/ui/dog.js', 'src/ui/dom.js', 'src/ui/home.js', 'src/ui/icons.js', 'src/ui/onboard.js', 'src/ui/pass.js', 'src/ui/results.js', 'src/ui/settings.js', 'src/ui/shop.js', 'src/ui/snowsetup.js', 'src/ui/type.js',
  'assets/art/massif.webp', 'assets/art/forest.webp',
  'assets/fonts/anybody.woff2', 'assets/fonts/barlow-500.woff2', 'assets/fonts/barlow-600.woff2', 'assets/fonts/barlow-700.woff2', 'assets/fonts/black-wide.woff2', 'assets/fonts/black-mid.woff2', 'assets/fonts/black-snug.woff2', 'assets/fonts/black-tight.woff2',
  'assets/icons/icon-192.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith('tamedog-') && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin || !url.href.startsWith(self.registration.scope)) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const page = e.request.mode === 'navigate';
    const kept = await cache.match(page ? 'index.html' : e.request, { ignoreSearch: true });
    const fresh = fetch(e.request).then((r) => { if (r.ok && r.type === 'basic') cache.put(page ? 'index.html' : e.request, r.clone()).catch(() => {}); return r; });
    if (!kept) return fresh;
    e.waitUntil(fresh.catch(() => {}));
    return kept;
  })());
});
