import { fill, h, raw } from './dom.js';
import { ICONS } from './icons.js';
import { Home } from './home.js';
import { cover } from './book.js';
import { Onboard } from './onboard.js';
import { cleanName } from '../game/line.js';
import { shareGame } from '../platform/share.js';
import { install } from './install.js';

export function Settings(app) {
  const d = app.d; const { touch } = app; const canThrow = touch && app.motion.mayExist; const thrown = app.control === 'throw';
  const toggle = (key, name, text, after) => { const b = h('button.switch', { role: 'switch', 'aria-checked': String(d[key]), 'aria-label': name, onclick: () => { app.store.set({ [key]: !d[key] }); b.setAttribute('aria-checked', String(d[key])); after?.(); } }); return h('li', h('b', name), h('p', text), h('div.ctl', b)); };
  const seg = (name, text, opts, val, set) => h('li', h('b', name), h('p', text), h('div.ctl', h('div.seg', { role: 'group', 'aria-label': name }, opts.map(([k, l]) => h('button', { 'aria-pressed': String(val === k), onclick: (e) => { [...e.currentTarget.parentNode.children].forEach((b) => b.setAttribute('aria-pressed', String(b === e.currentTarget))); set(k); } }, l)))));
  const spot = h('li', { hidden: true }); const offer = () => { const { how, browser } = app.install; const dock = browser === 'mac'; spot.hidden = !how; spot.replaceChildren(h('b', dock ? 'Dock' : app.touch ? 'Home screen' : 'App'), h('p', `Keep Tamedog next to your other apps. It opens ${app.touch ? 'full screen' : 'in a window of its own'} and plays offline.`), h('div.ctl', h('button.btn.line.short', { onclick: () => install(app) }, dock || app.touch ? 'Add it' : 'Install'))); }; offer();
  let sure = false;
  const reset = h('button.btn.line', { onclick: () => { if (!sure) { sure = true; fill(reset, 'Tap again to erase everything'); setTimeout(() => { sure = false; if (reset.isConnected) reset.replaceChildren('Start over'); }, 4000); return; } app.store.reset(); app.theme(); app.show(Onboard); } }, 'Start over');
  const name = h('input', { value: d.name, maxlength: 8, placeholder: 'RIDER', 'aria-label': 'Name on challenges', autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false', style: { width: '122px', minHeight: '46px', border: '0', borderRadius: '9px', boxShadow: 'inset 0 0 0 2.5px var(--ink)', background: 'transparent', textAlign: 'center', fontWeight: 700, fontSize: '17px', textTransform: 'uppercase', userSelect: 'text', webkitUserSelect: 'text' }, onchange: () => { name.value = cleanName(name.value); app.store.set({ name: name.value }); } });
  const el = h('div.screen', h('div.page', h('header', h('button.round', { 'aria-label': 'Back', onclick: () => app.show(Home) }, raw(ICONS.back)), h('h2', { 'data-focus': true, tabindex: '-1' }, 'Settings')),
    h('div.scroll',
      h('ul.set', spot,
        canThrow || thrown ? h('li', h('b', 'Controls'), h('p', thrown ? 'You are throwing your phone. Bests are kept apart from flicking.' : 'You are flicking the board on screen. Bests are kept apart from throwing.'), h('div.ctl', h('button.btn.line.short', { onclick: () => (thrown ? (app.store.set({ control: 'flick' }), app.show(Settings)) : app.show(Onboard, { from: 'settings' })) }, thrown ? 'Flick instead' : 'Throw instead')))
          : h('li', h('b', 'Throw for real'), h('p', 'On a phone you throw the phone itself, and it names your trick. Open the game there to try it.'), h('div.ctl', h('button.btn.line.short', { onclick: () => shareGame(app) }, 'Copy link'))),
        seg('Stance', 'Regular is left foot first. Goofy is right foot first. It flips frontside and backside.', [['regular', 'Regular'], ['goofy', 'Goofy']], d.stance, (v) => { app.store.set({ stance: v }); app.stage.setStance(v); }),
        toggle('sound', 'Sound', 'Snow, a camera, and a cowbell.'),
        touch && toggle('haptics', 'Vibration', 'A thump when you land.'),
        toggle('grabs', 'Grabs', thrown ? 'Where your finger lands on the screen at the catch adds a grab, like an Indy or a Mute.' : touch ? 'Land with your finger on a grab’s name to add it, like an Indy or a Mute.' : 'Click a grab’s name as you land to add it, like an Indy or a Mute. On the keyboard, land with its key.'),
        h('li', h('b', 'Name'), h('p', 'Shown on challenges you send. Up to 8 letters.'), h('div.ctl', name))),
      h('p.fine', `Everything stays on this ${touch ? 'device' : 'computer'}: no account, no tracking.${canThrow ? ' Motion is read only while you play and never leaves your phone.' : ''}`),
      canThrow && h('p.fine', 'Throw over something soft, low and close. You are the one throwing it, so the screen is on you.'),
      h('div', { style: { display: 'grid', gap: '10px', marginTop: '20px' } }, canThrow && h('button.btn.line', { onclick: () => app.show(Onboard, { from: 'settings', step: 'safety' }) }, 'Safety and setup again'), reset))));
  return { el, enter() { app.stage.home(); }, layout() { cover(app); }, installable: offer };
}
