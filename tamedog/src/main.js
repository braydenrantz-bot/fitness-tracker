// Boot: fonts, art, sensors, then the first screen.

import { App, wearOf } from './app.js';
import { Rig, isPhone } from './platform/rig.js';
import { Store, safeStorage } from './platform/store.js';
import { Sound } from './platform/audio.js';
import { Haptics } from './platform/haptics.js';
import { codeFrom } from './platform/share.js';
import { Host } from './platform/host.js';
import { Install } from './platform/install.js';
import { MotionSource } from './core/sensors.js';
import { Stage } from './scene/stage.js';
import { decodeLine } from './game/line.js';
import { opening } from './ui/home.js';
import { Onboard } from './ui/onboard.js';
import { Play } from './modes/play.js';

const $ = (id) => document.getElementById(id);
const FONTS = ['900 40px Anybody', '900 40px "TD wide"', '900 40px "TD mid"', '900 40px "TD snug"', '900 40px "TD tight"', '500 16px Barlow', '600 16px Barlow', '700 16px Barlow'];

function sorry(title, text) { const b = $('boot'); b.replaceChildren(); const t = document.createElement('strong'); t.textContent = title; const p = document.createElement('span'); p.textContent = text; p.style.cssText = 'max-width:300px;text-align:center'; b.append(t, p); }

async function boot() {
  const rig = new Rig($('rig'));
  const store = new Store(safeStorage());
  const host = new Host(window); const install = new Install(window, { embedded: host.embedded });
  if (install.running) navigator.storage?.persist?.().catch(() => {}); // an app should not lose its scores to a full phone
  store.watch(window);
  // A font that is slow or will not load must not hold the lift.
  const fonts = Promise.race([Promise.allSettled(FONTS.map((f) => document.fonts.load(f, 'TAMEDOG 0123456789'))), new Promise((r) => setTimeout(r, 6000))]);
  const d = store.data; let stage;
  try { stage = await Stage.create($('world'), { ready: fonts, low: isPhone() && (navigator.deviceMemory || 8) <= 3, sky: d.sky, board: d.board, stance: d.stance, ...wearOf(d.board, d) }); } catch (e) {
    console.error(e); sorry('The lift is not running', 'This browser could not start 3D graphics. Try a current version of Safari or Chrome.'); return;
  }
  $('world').addEventListener('webglcontextlost', (e) => { e.preventDefault(); sorry('Lost the light', 'The graphics chip dropped out.'); $('boot').hidden = false; $('boot').classList.remove('out'); });
  $('world').addEventListener('webglcontextrestored', () => location.reload());

  const motion = new MotionSource(); motion.host = host;
  const app = new App({ rig, stage, store, sound: new Sound(), haptics: new Haptics(), motion, ui: $('ui'), install, host });
  app.Play = Play; window.tamedog = app;

  const code = codeFrom(location.hash); const rival = code && decodeLine(code); if (rival) app.rival = rival;
  window.addEventListener('hashchange', () => { const c = codeFrom(location.hash); const r = c && decodeLine(c); if (!r) return; app.rival = r; if (d.ready) opening(app); }); // a new rider meets it after the first jump

  if (d.ready) opening(app); else app.show(Onboard, d.seen.step ? { step: d.seen.step } : {});
  app.start();
  requestAnimationFrame(() => requestAnimationFrame(() => {
    $('boot').classList.add('out'); setTimeout(() => { $('boot').hidden = true; }, 420);
    // Android mostly hands over the sensors without asking; iPhones want a tap first.
    host.ready.then(() => { if (d.control === 'throw' && d.ready && motion.status === 'idle') motion.start({ quiet: true }); });
  }));

  if ('serviceWorker' in navigator && location.protocol === 'https:' && !host.embedded) offline();
}

// Keep a copy for playing offline. By now this page has loaded everything it
// needs, so a newer version may take over: it is used from the next start.
export async function offline() {
  const sw = navigator.serviceWorker; let reg; try { reg = await sw.register('sw.js'); } catch { return; }
  const next = (w) => { if (w?.state === 'installed' && sw.controller) w.postMessage('take over'); };
  next(reg.waiting); reg.addEventListener('updatefound', () => { const w = reg.installing; w?.addEventListener('statechange', () => next(w)); });
  // Browsers take their time to look for a new version, so ask: now, and when a game left open is picked up again.
  const look = () => { if (sw.controller && document.visibilityState === 'visible') reg.update().catch(() => {}); };
  look(); document.addEventListener('visibilitychange', look);
}

boot();
