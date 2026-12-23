// Home: the poster itself, with the menu nailed to a signpost.

import { h, raw, num } from './dom.js';
import { ICONS, SIGNS } from './icons.js';
import { dogSVG } from './dog.js';
import { MODES } from '../game/rules.js';
import { ALL_IDS, inBook } from '../core/tricks.js';
import { SnowSetup } from './snowsetup.js';
import { Book } from './book.js';
import { Shop } from './shop.js';
import { Pass } from './pass.js';
import { Settings } from './settings.js';
import { Challenge } from './challenge.js';
import { install } from './install.js';

const LINES = [
  ['You throw it. I am not fetching it.', 'still'], ['Catching it is the whole sport.', 'still'], ['Throw it over a bed. I like beds.', 'still'],
  ['The cocoa is for emergencies. This is not one.', 'still'], ['Yes, the trick is named after me.', 'stoked'], ['Woof. Professionally.', 'wide'],
  ['Height is for show. Spin is for points.', 'still'], ['A wildcat? Where?', 'wide'], ['I have never once landed on my feet.', 'wince'], ['Good dog. That is me. I am the good dog.', 'stoked'],
];

const WORDS = ['', 'one', 'two', 'three', 'four', 'five'];

export function Home(app, { hello = false } = {}) {
  const d = app.d; const ctl = app.control; const best = d.best[ctl];
  const landed = Object.keys(d.tricks).filter(inBook).length; const pass = app.pass;
  const sign = (id, note, go) => { const m = MODES[id]; return h(`button.sign.${m.sign}`, { onclick: go }, raw(SIGNS[m.sign]), h('b', m.short || m.name), h('small', note)); };
  const tool = (icon, name, note, go, ping) => h('button.tool', { onclick: go }, raw(ICONS[icon]), h('span', name), h('small', note), ping ? h('i.ping') : null);
  const wins = d.stats.dogWins.puppy + d.stats.dogWins.good + d.stats.dogWins.bad;

  const nav = h('nav.menu', { 'aria-label': 'Menu' },
    h('div.post', h('i'), h('i'),
      sign('free', landed ? 'Learn a trick' : 'Start here', () => app.play({ mode: 'free' })),
      sign('lap', best.lap ? `Best ${num(best.lap)}` : '8 jumps', () => app.play({ mode: 'lap' })),
      sign('chair', best.chair ? `Best ${num(best.chair)}` : '3 bails', () => app.play({ mode: 'chair' })),
      sign('snow', wins ? `Won ${wins}` : 'You vs. the dog', () => app.show(SnowSetup))),
    h('div.tools',
      tool('book', 'Trickbook', `${landed}/${ALL_IDS.length}`, () => app.show(Book)),
      tool('board', 'Shop', `${num(d.flakes)} flakes`, () => app.show(Shop)),
      tool('ticket', 'Day Pass', `${pass.done.length}/3`, () => app.show(Pass), pass.done.length < 3 && !d.seen.pass),
      tool('dials', 'Settings', ctl === 'throw' ? 'Throwing' : 'Flicking', () => app.show(Settings))));

  const dog = h('button.mascot', { 'aria-label': 'Pet the dog', 'data-hush': true });
  let mood = 'still'; const draw = () => dog.replaceChildren(h('span', raw(dogSVG({ mood, light: app.stage.palette.light })))); draw();
  let bubble = null; let timer = 0; let last = -1; let naps = 0;
  const hush = () => { clearTimeout(timer); bubble?.remove(); bubble = null; mood = 'still'; draw(); nap(); };
  const say = (text, m, act) => { clearTimeout(timer); bubble?.remove(); mood = m; draw(); bubble = h(act ? 'div.bubble.asks' : 'div.bubble', h('span', text), act && h('button.btn.red.short', { onclick: () => { hush(); act[1](); } }, act[0])); el.append(bubble); place(); timer = setTimeout(hush, act ? 14000 : 3600); };
  const nap = () => { clearTimeout(naps); naps = setTimeout(() => { if (!bubble) { mood = 'asleep'; draw(); } }, 26000); };
  dog.addEventListener('click', () => { let i; do i = Math.floor(Math.random() * LINES.length); while (i === last); last = i; app.sound.play('grip'); app.haptics.play('tick'); say(...LINES[i]); });

  // He asks once early on, and once more when somebody has clearly come to stay.
  const offer = () => {
    const n = d.seen.install || 0; if (!app.touch || bubble || app.sheet || n > 1 || d.stats.runs < [0, 3][n] || !['ask', 'safari', 'ios', 'android'].includes(app.install.how)) return;
    d.seen.install = n + 1; app.store.save(); say('Is there room for a dog on your home screen?', 'stoked', ['Add it', () => install(app)]);
  };

  const el = h('div.screen.home', h('h1.sr', { 'data-focus': true, tabindex: '-1' }, 'Tamedog. Your phone is the snowboard.'), dog, nav);

  let spot = null;
  const place = () => { if (!bubble || !spot) return; const w = bubble.offsetWidth; const x = Math.max(12, Math.min(app.rig.w - w - 12, spot.x - 34)); bubble.style.left = `${x}px`; bubble.style.top = `${Math.max(app.rig.inset[0] + 8, spot.y - spot.h - bubble.offsetHeight - 12)}px`; };
  let asks = 0;
  return {
    el, front: true,
    enter() {
      app.stage.home(); nap(); if (hello) timer = setTimeout(() => say(landed ? `Not bad. That is ${WORDS[landed] || landed}. There are ${ALL_IDS.length - landed} more.` : `There are ${ALL_IDS.length} of them. Take your time.`, 'stoked'), 700);
      asks = setTimeout(offer, hello ? 4900 : app.install.how === 'android' ? 4000 : 1000); // Chrome on Android may still be about to hand over its question
    },
    installable() { if (app.install.how === 'ask' && !hello) offer(); },
    leave() { clearTimeout(timer); clearTimeout(naps); clearTimeout(asks); },
    layout() {
      const { rig, stage } = app; const wide = rig.el.dataset.shape === 'wide'; const st = rig.inset[0];
      stage.wordAt = wide ? 0.21 : (st * 0.55 + rig.h * 0.118) / (nav.offsetTop - 14);
      stage.setFrame(wide ? app.beside(nav) : { x: 0, y: 0, w: rig.w, h: nav.offsetTop - 14 });
      stage.update(0);
      const s = stage.homeSpot(wide ? -0.62 : -0.44); const hh = s.metre * 1.06; const w = hh * (176 / 242);
      spot = { x: s.x, y: s.y, h: hh };
      Object.assign(dog.style, { width: `${w}px`, left: `${s.x - w / 2}px`, top: `${s.y - hh + 3}px` }); place();
    },
    dog: { say },
  };
}

/** Where to go when the page opens. */
export function opening(app) { return app.rival ? app.show(Challenge, app.rival) : app.show(Home); }
