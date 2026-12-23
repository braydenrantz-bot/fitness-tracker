// Offline play. The game is a few dozen small files that only work as a set, so
// a version is fetched whole, kept whole and replaced whole, never file by file.
//
// This worker only answers for the files listed here and only touches caches
// whose names start with "tamedog-". Another app on the same address may clear
// every cache it does not know; then the set is fetched again.

const VERSION = 'b28612823f'; // written by tools/stamp.mjs, from what is in the files
const CACHE = `tamedog-${VERSION}`;
const FILES = [
  'index.html', 'style.css', 'manifest.webmanifest', 'vendor/three.js',
  'src/main.js', 'src/app.js', 'src/modes/play.js',
  'src/core/flight.js', 'src/core/quat.js', 'src/core/sensors.js', 'src/core/sim.js', 'src/core/tricks.js',
  'src/game/line.js', 'src/game/quests.js', 'src/game/rules.js', 'src/game/snow.js',
  'src/input/flick.js', 'src/input/throw.js',
  'src/platform/audio.js', 'src/platform/haptics.js', 'src/platform/host.js', 'src/platform/install.js', 'src/platform/pace.js', 'src/platform/rig.js', 'src/platform/share.js', 'src/platform/store.js',
  'src/scene/board.js', 'src/scene/designs.js', 'src/scene/stage.js', 'src/scene/world.js',
  'src/ui/book.js', 'src/ui/challenge.js', 'src/ui/dog.js', 'src/ui/dom.js', 'src/ui/flickhud.js', 'src/ui/home.js', 'src/ui/icons.js', 'src/ui/install.js', 'src/ui/onboard.js', 'src/ui/pass.js', 'src/ui/results.js', 'src/ui/settings.js', 'src/ui/sheet.js', 'src/ui/shop.js', 'src/ui/snowsetup.js', 'src/ui/type.js',
  'assets/art/massif.webp', 'assets/art/forest.webp',
  'assets/fonts/anybody.woff2', 'assets/fonts/barlow-500.woff2', 'assets/fonts/barlow-600.woff2', 'assets/fonts/barlow-700.woff2', 'assets/fonts/black-wide.woff2', 'assets/fonts/black-mid.woff2', 'assets/fonts/black-snug.woff2', 'assets/fonts/black-tight.woff2',
  'assets/icons/icon-192.png',
];

// no-cache: ask the server whether each file is still the same. What the page has
// just loaded is then not sent a second time, and nothing out of date gets in.
let filling = null;
const fill = () => (filling ||= caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'no-cache' })))).finally(() => { filling = null; }));

// No hurry here: a page that is still loading must not get half of each version.
self.addEventListener('install', (e) => e.waitUntil(fill()));
self.addEventListener('message', (e) => { if (e.data === 'take over') self.skipWaiting(); });

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith('tamedog-') && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const { scope } = self.registration; const at = e.request.url.split(/[?#]/)[0];
  if (e.request.method !== 'GET' || !at.startsWith(scope)) return;
  const file = decodeURI(at.slice(scope.length)) || 'index.html';
  if (!FILES.includes(file)) return;
  e.respondWith((async () => {
    const kept = await (await caches.open(CACHE)).match(file);
    if (kept) return kept.redirected ? new Response(kept.body, { headers: kept.headers }) : kept; // browsers refuse a page that was kept after a detour
    e.waitUntil(fill().catch(() => {}));
    return fetch(e.request);
  })());
});
