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

(async () => {
  const server = http.createServer((q, r) => { const p = path.join(ROOT, q.url.split('?')[0].replace(/\/$/, '/index.html')); if (!p.startsWith(ROOT) || !fs.existsSync(p)) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'Content-Type': TYPES[path.extname(p)] || 'application/octet-stream' }); fs.createReadStream(p).pipe(r); });
  await new Promise((ok) => { server.listen(0, '127.0.0.1', ok); }); const base = `http://127.0.0.1:${server.address().port}/`;
  const browser = await chromium.launch(); await launch(browser, base); await browser.close(); server.close();
})();
