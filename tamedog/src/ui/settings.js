import { fill, h, raw } from './dom.js';
import { ICONS } from './icons.js';
import { Home } from './home.js';
import { cover } from './book.js';
import { Onboard } from './onboard.js';
import { cleanName } from '../game/line.js';
import { install } from './install.js';

export function Settings(app) {
  const d = app.d;
  const toggle = (key, name, text, after) => { const b = h('button.switch', { role: 'switch', 'aria-checked': String(d[key]), 'aria-label': name, onclick: () => { app.store.set({ [key]: !d[key] }); b.setAttribute('aria-checked', String(d[key])); after?.(); } }); return h('li', h('b', name), h('p', text), h('div.ctl', b)); };
  const seg = (name, text, opts, val, set) => h('li', h('b', name), h('p', text), h('div.ctl', h('div.seg', { role: 'group', 'aria-label': name }, opts.map(([k, l]) => h('button', { 'aria-pressed': String(val === k), onclick: (e) => { [...e.currentTarget.parentNode.children].forEach((b) => b.setAttribute('aria-pressed', String(b === e.currentTarget))); set(k); } }, l)))));
  const spot = h('li', { hidden: true }); const offer = () => { const { how, browser } = app.install; const dock = browser === 'mac'; spot.hidden = !how; spot.replaceChildren(h('b', dock ? 'Dock' : app.touch ? 'Home screen' : 'App'), h('p', `Keep Tamedog next to your other apps. It opens ${app.touch ? 'full screen' : 'in a window of its own'} and plays offline.`), h('div.ctl', h('button.btn.line.short', { onclick: () => install(app) }, dock || app.touch ? 'Add it' : 'Install'))); }; offer();
  let sure = false;
  const reset = h('button.btn.line', { onclick: () => { if (!sure) { sure = true; fill(reset, 'Tap again to erase everything'); setTimeout(() => { sure = false; if (reset.isConnected) reset.replaceChildren('Start over'); }, 4000); return; } app.store.reset(); app.theme(); app.show(Onboard); } }, 'Start over');
  const name = h('input', { value: d.name, maxlength: 8, placeholder: 'RIDER', 'aria-label': 'Name on challenges', autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false', style: { width: '122px', minHeight: '46px', border: '0', borderRadius: '9px', boxShadow: 'inset 0 0 0 2.5px var(--ink)', background: 'transparent', textAlign: 'center', fontWeight: 700, fontSize: '17px', textTransform: 'uppercase', userSelect: 'text', webkitUserSelect: 'text' }, onchange: () => { name.value = cleanName(name.value); app.store.set({ name: name.value }); } });
  const el = h('div.screen', h('div.page', h('header', h('button.round', { 'aria-label': 'Back', onclick: () => app.show(Home) }, raw(ICONS.back)), h('h2', { 'data-focus': true, tabindex: '-1' }, 'Settings')),
    h('div.scroll',
      h('ul.set', spot,
        h('li', h('b', 'Controls'), h('p', app.control === 'throw' ? 'You are throwing your phone. Bests are kept apart from flicking.' : 'You are flicking the board on screen. Bests are kept apart from throwing.'), h('div.ctl', h('button.btn.line.short', { onclick: () => (app.control === 'throw' ? (app.store.set({ control: 'flick' }), app.show(Settings)) : app.show(Onboard, { from: 'settings' })) }, app.control === 'throw' ? 'Flick instead' : 'Throw instead'))),
        seg('Stance', 'Regular is left foot first. Goofy is right foot first. It flips frontside and backside.', [['regular', 'Regular'], ['goofy', 'Goofy']], d.stance, (v) => { app.store.set({ stance: v }); app.stage.setStance(v); }),
        toggle('sound', 'Sound', 'Snow, a camera, and a cowbell.'),
        toggle('haptics', 'Vibration', 'A thump when you land.'),
        toggle('grabs', 'Grabs', 'Where your finger lands on the screen at the catch adds a grab, like an Indy or a Mute.'),
        h('li', h('b', 'Name'), h('p', 'Shown on challenges you send. Up to 8 letters.'), h('div.ctl', name))),
      h('p.fine', 'Everything stays on this device: no account, no tracking. Motion is read only while you play and never leaves your phone.'),
      h('p.fine', 'Throw over something soft, low and close. You are the one throwing it, so the screen is on you.'),
      h('div', { style: { display: 'grid', gap: '10px', marginTop: '20px' } }, h('button.btn.line', { onclick: () => app.show(Onboard, { from: 'settings', step: 'safety' }) }, 'Safety and setup again'), reset))));
  return { el, enter() { app.stage.home(); }, layout() { cover(app); }, installable: offer };
}
