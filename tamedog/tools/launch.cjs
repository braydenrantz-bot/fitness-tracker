// Draws what an iPhone shows between the tap on the icon and the first frame of
// the game: the loading screen itself, once for every size of iPhone, so the one
// passes into the other unseen. Also the pictures for the install dialog of
// Android and desktop browsers. Needs Playwright with Chromium, and Pillow.
//   node tools/launch.cjs          the launch screens
//   node tools/launch.cjs shots    the pictures for the install dialog
const fs = require('fs'); const path = require('path'); const http = require('http'); const { execFileSync } = require('child_process');
const { chromium } = require('playwright');

const ROOT = path.join(__dirname, '..');
// Width and height in points, and pixels per point. index.html has a line for each.
const PHONES = [[375, 667, 2], [414, 896, 2], [375, 812, 3], [390, 844, 3], [393, 852, 3], [402, 874, 3], [414, 896, 3], [420, 912, 3], [428, 926, 3], [430, 932, 3], [440, 956, 3], [466, 678, 3], [626, 890, 3]];
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.png': 'image/png', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' };

const small = (file) => execFileSync('python3', ['-c', 'import sys\nfrom PIL import Image\nf=sys.argv[1]\nImage.open(f).convert("RGB").quantize(64, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE).save(f, optimize=True)', file]);
const line = ([w, h, k]) => `<link rel="apple-touch-startup-image" media="(device-width:${w}px) and (device-height:${h}px) and (-webkit-device-pixel-ratio:${k}) and (orientation:portrait)" href="assets/launch/${w * k}x${h * k}.png">`;

async function launch(browser, base) {
  const dir = path.join(ROOT, 'assets/launch'); fs.mkdirSync(dir, { recursive: true }); for (const f of fs.readdirSync(dir)) fs.unlinkSync(path.join(dir, f));
  await Promise.all(PHONES.map(async ([w, h, k]) => {
    const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: k }); await page.route('**/src/main.js', (r) => r.abort()); // stay on the loading screen
    await page.goto(base); await page.evaluate(() => document.fonts.load('600 16px Barlow', 'Waxing').then(() => document.fonts.ready)); await page.addStyleTag({ content: '*{animation:none!important;transition:none!important}' });
    const file = path.join(dir, `${w * k}x${h * k}.png`); await page.screenshot({ path: file }); small(file); await page.close(); console.log(path.basename(file), `${Math.round(fs.statSync(file).size / 1024)} KB`);
  }));
  const at = path.join(ROOT, 'index.html'); const html = fs.readFileSync(at, 'utf8'); const lines = PHONES.map(line).join('\n');
  const next = /<link rel="apple-touch-startup-image"/.test(html) ? html.replace(/(<link rel="apple-touch-startup-image"[^\n]*\n)+/, `${lines}\n`) : html.replace(/(<link rel="apple-touch-icon"[^\n]*\n)/, `$1${lines}\n`); if (next !== html) fs.writeFileSync(at, next);
}

// ---- pictures for the install dialog --------------------------------------

const SHOTS = [ // name, narrow or wide, what it shows for those who cannot see it
  ['home', 'narrow', 'The lodge: a St. Bernard, a snowboard and four trail signs to choose from'],
  ['swipe', 'narrow', 'The board on the run-in, with an arrow for the swipe that sends it'],
  ['air', 'narrow', 'The board over the jump, coming round level'],
  ['poster', 'narrow', 'The trick named and scored on a ski poster'],
  ['results', 'narrow', 'The score sheet of a Park Lap'],
  ['home-wide', 'wide', 'The lodge on a computer'],
  ['poster-wide', 'wide', 'A trick on a computer'],
];
const SIZE = { narrow: { width: 390, height: 844, scale: 2 }, wide: { width: 1280, height: 800, scale: 1.5 } };
const PLAYER = { ready: true, control: 'flick', flakes: 640, name: 'RIDER', boards: ['house', 'moon'], best: { flick: { lap: 14250, chair: 21700 } }, stats: { landed: 60, runs: 9, dogWins: { puppy: 3, good: 1, bad: 0 } }, seen: { switch: true, install: 2, pass: true },
  tricks: Object.fromEntries(['spin-bs-180', 'spin-fs-180', 'spin-fs-360', 'spin-bs-360', 'back1', 'front1', 'wild1', 'tame1', 'back1-bs-180', 'spin-fs-540', 'spin-bs-540', 'cork-bs-540', 'back2'].map((id) => [id, { n: 3, stomped: 1, sw: 0, grabs: ['indy'], first: 1 }])) };

// One real jump: a flight, a clock held by hand, and a tap on the mark (and on a grab).
const ride = (page, { zone, dir, turn = 1, power, deg, spot, tap = true }) => page.evaluate(async ({ zone, dir, turn, power, deg, spot, tap }) => {
  const F = await import('./src/input/flick.js'); const c = window.tamedog.screen; const i = c.input; let T = 100; i.now = () => T; const f = F.makeFlight({ zone, dir, turn, power }); i.launch(f); const l = F.levels(f).find((x) => x.deg === deg);
  for (let k = 1; k <= 12; k++) { T = 100 + (l.t * k) / 12; await new Promise((r) => requestAnimationFrame(r)); } if (!tap) return; T += 0.03;
  const [x, y] = spot ? F.grabPoints(i.rig, i)[spot] : [i.rig.w / 2, i.rig.h * 0.47]; const at = { clientX: x, clientY: y, pointerId: 9, pointerType: 'touch', bubbles: true }; c.surface.dispatchEvent(new PointerEvent('pointerdown', at)); T += 0.08; c.surface.dispatchEvent(new PointerEvent('pointerup', at)); i.now = () => performance.now() / 1000;
}, { zone, dir, turn, power, deg, spot, tap });
const RODEO = { zone: 'both', dir: [-1, 0], turn: -1, power: 0.4, deg: 540, spot: 'indy' };
const SCENES = {
  home: (page) => page.waitForTimeout(900),
  swipe: async (page) => { await page.evaluate(() => window.tamedog.play({ mode: 'free', target: 'back1' })); await page.waitForTimeout(1500); },
  air: async (page) => { await page.evaluate(() => window.tamedog.play({ mode: 'lap' })); await page.waitForTimeout(400); await ride(page, { zone: 'flip', dir: [-1, 0], power: 0.62, deg: 360, tap: false }); await page.waitForTimeout(500); },
  poster: async (page) => { await page.evaluate(() => window.tamedog.play({ mode: 'lap' })); await page.waitForTimeout(400); await ride(page, RODEO); await page.waitForTimeout(2600); },
  results: async (page) => { await page.evaluate(async () => { const { app } = { app: window.tamedog }; app.play({ mode: 'lap' }); const { run } = app.screen; for (const [id, landing, grab] of [['back1', 'stomped', 'indy'], ['spin-fs-720', 'clean', null], ['back1-bs-180', 'stomped', 'mute'], ['wild1', 'clean', 'tail'], ['spin-bs-540', 'sketchy', null], ['tame1', 'stomped', 'nose'], ['cork-bs-720', 'clean', 'melon'], ['back2-fs-360', 'stomped', 'indy']]) run.add({ id, landing, grab, switched: false }); const { Results } = await import('./src/ui/results.js'); app.show(Results, { run, best: app.store.best('flick', 'lap', run.total), mode: 'lap', control: 'flick', rival: null, path: null }); }); await page.waitForTimeout(2200); },
};

async function shots(browser, base) {
  const dir = path.join(ROOT, 'assets/shots'); fs.mkdirSync(dir, { recursive: true }); for (const f of fs.readdirSync(dir)) fs.unlinkSync(path.join(dir, f)); const list = [];
  await Promise.all(SHOTS.map(async ([name, form, label], n) => {
    const { width, height, scale } = SIZE[form]; const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: scale, isMobile: form === 'narrow', hasTouch: form === 'narrow' }); const page = await context.newPage(); page.setDefaultTimeout(40000);
    await page.addInitScript((d) => localStorage.setItem('tamedog.v1', JSON.stringify(d)), PLAYER); await page.goto(base); await page.waitForFunction(() => window.tamedog?.screen && document.getElementById('boot').hidden);
    await page.evaluate(() => { window.tamedog.pace.settled = true; }); await SCENES[name.split('-')[0]](page); const file = path.join(dir, `${name}.jpg`); await page.screenshot({ path: file, type: 'jpeg', quality: 84 }); await context.close();
    list[n] = { src: `assets/shots/${name}.jpg`, sizes: `${width * scale}x${height * scale}`, type: 'image/jpeg', form_factor: form, label }; console.log(path.basename(file), `${Math.round(fs.statSync(file).size / 1024)} KB`);
  }));
  const at = path.join(ROOT, 'manifest.webmanifest'); const text = fs.readFileSync(at, 'utf8'); const lines = list.map((s) => `    { ${Object.entries(s).map(([k, v]) => `"${k}": "${v}"`).join(', ')} }`).join(',\n');
  fs.writeFileSync(at, text.replace(/,\n  "screenshots": \[[\s\S]*?\n  \]/, '').replace(/\n\}\s*$/, `,\n  "screenshots": [\n${lines}\n  ]\n}\n`));
}

(async () => {
  const server = http.createServer((q, r) => { const p = path.join(ROOT, q.url.split('?')[0].replace(/\/$/, '/index.html')); if (!p.startsWith(ROOT) || !fs.existsSync(p)) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'Content-Type': TYPES[path.extname(p)] || 'application/octet-stream' }); fs.createReadStream(p).pipe(r); });
  await new Promise((ok) => { server.listen(0, '127.0.0.1', ok); }); const base = `http://127.0.0.1:${server.address().port}/`;
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  await (process.argv[2] === 'shots' ? shots : launch)(browser, base); await browser.close(); server.close();
})();
