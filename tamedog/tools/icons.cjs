// Renders the app icons and the link preview from the game's own art.
// Usage: serve this folder, then: node tools/icons.cjs http://127.0.0.1:8000
const { chromium } = require('playwright'); const path = require('path');

const base = process.argv[2] || 'http://127.0.0.1:8000'; const out = (f) => path.join(__dirname, '../assets/icons', f);

const icon = async ({ size, inset, round }) => {
  const { dogHeadSVG } = await import('/src/ui/dog.js');
  document.body.style.cssText = 'margin:0;background:transparent';
  const k = 100 / inset; // how much of the square the art may use
  document.body.innerHTML = `<div style="position:relative;width:${size}px;height:${size}px;overflow:hidden;border-radius:${round ? '22%' : 0};background:#1e6fdc">
    <svg viewBox="0 0 100 100" style="position:absolute;inset:0;width:100%;height:100%"><rect width="100" height="100" fill="#1c5fc4"/><circle cx="50" cy="46" r="${41 * k}" fill="#2f7fe2"/><circle cx="50" cy="46" r="${31 * k}" fill="#559cf0"/>
    <path d="M0 78C24 68 46 80 66 74 82 69 92 70 100 72V100H0Z" fill="#bcd5f4"/><path d="M0 89C30 81 60 93 100 83V100H0Z" fill="#fffdf6"/></svg>
    <div style="position:absolute;left:50%;top:52%;width:${76 * k}%;transform:translate(-50%,-50%)">${dogHeadSVG({ mood: 'still', goggles: 'down' })}</div></div>`;
};

(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await b.newPage(); await p.goto(`${base}/manifest.webmanifest`);
  for (const [f, o] of [['icon-512.png', { size: 512, inset: 100, round: true }], ['icon-192.png', { size: 192, inset: 100, round: true }], ['maskable-512.png', { size: 512, inset: 122, round: false }], ['apple-touch-icon.png', { size: 180, inset: 104, round: false }]]) {
    await p.setViewportSize({ width: o.size, height: o.size }); await p.evaluate(icon, o); await p.screenshot({ path: out(f), omitBackground: true });
  }
  // The link preview is the home screen without its menu.
  const c = await b.newContext({ viewport: { width: 1200, height: 630 } }); const h = await c.newPage(); await h.addInitScript(() => localStorage.setItem('tamedog.v1', JSON.stringify({ ready: true, control: 'flick' })));
  await h.goto(`${base}/index.html`); await h.waitForFunction(() => document.getElementById('boot').hidden);
  await h.evaluate(() => { const a = window.tamedog; document.querySelector('.menu').style.visibility = 'hidden'; const s = a.stage; s.wordAt = 0.24; s.setFrame({ x: 150, y: 0, w: 900, h: 640 }); s.update(0); const q = s.homeSpot(-0.62); const hh = q.metre * 1.08; Object.assign(document.querySelector('.mascot').style, { width: `${hh * 176 / 242}px`, left: `${q.x - hh * 0.364}px`, top: `${q.y - hh + 3}px` }); });
  await h.waitForTimeout(600); await h.screenshot({ path: out('social.jpg'), type: 'jpeg', quality: 86 }); await b.close();
})();
