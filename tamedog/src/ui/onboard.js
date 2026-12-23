// First run: what this is, how not to break a phone, which foot goes first,
// and then straight into a first jump.

import { h, raw } from './dom.js';
import { ICONS } from './icons.js';
import { Home, opening } from './home.js';
import { Settings } from './settings.js';

const FEET = (goofy) => {
  const shoe = (x, y, r) => `<g transform="translate(${x} ${y}) rotate(${r})"><path d="M-21-8C-21-15-13-16-4-14 6-12 13-15 20-11 26-7 26 7 20 11 13 15 6 12-4 14-13 16-21 15-21 8Z" fill="currentColor"/><path d="M-9-14V14M4-13V13" stroke="var(--paper)" stroke-width="3.500"/></g>`;
  return `<svg class="feet" viewBox="0 0 142 150" aria-hidden="true"><rect x="49" y="6" width="44" height="138" rx="22" fill="var(--red)"/><path d="M71 15 61 27h20Z" fill="var(--paper)"/>${shoe(71, 50, goofy ? 190 : -10)}${shoe(71, 104, goofy ? 172 : 8)}</svg>`;
};

const RULES = [
  ['bed', 'Soft landing', 'Throw over a bed, a sofa or deep grass. Never over a hard floor.'],
  ['low', 'Keep it low', 'A foot of air is plenty. Height scores nothing here.'],
  ['clear', 'Clear the area', 'Nobody in range: not people, pets, or the TV. A case helps.'],
];

export function Onboard(app, { from = null, step = null } = {}) {
  const card = h('div.card'); const el = h('div.screen', card);
  const canThrow = app.touch && app.motion.mayExist; let ball = null; let still = 0; let gone = false; let feel = null;
  const again = from === 'settings';
  const order = canThrow ? ['hello', 'safety', 'stance'] : ['hello', 'stance'];
  const dots = (name) => h('div.steps', { 'aria-hidden': 'true' }, order.map((s) => h(order.indexOf(s) <= order.indexOf(name) ? 'i.on' : 'i')));

  const put = (...kids) => { card.replaceChildren(...kids.filter(Boolean)); card.scrollTop = 0; layout(); card.querySelector('[data-focus]')?.focus({ preventScroll: true }); };
  const title = (t) => h('h2', { 'data-focus': true, tabindex: '-1' }, t);

  const steps = {
    hello() {
      put(dots('hello'), title('Your phone is the snowboard'), h('p', canThrow ? 'Throw it, spin it, catch it. The game reads the spin and tells you which trick you just landed.' : app.touch ? 'You throw the real thing where there is a motion sensor. Here you flick the board on screen, and tap to land it.' : 'On a phone you throw the real thing. Here you flick the board with the mouse or the arrow keys, then land it with a click or the space bar.'),
        h('div.stack', canThrow ? [h('button.btn.red', { onclick: () => (app.motion.reachable ? steps.safety() : steps.nope('none')) }, 'Throw my phone'), h('button.btn.line', { onclick: () => { app.store.set({ control: 'flick' }); steps.stance(); } }, 'Flick it on screen instead')] : h('button.btn.red', { onclick: () => { app.store.set({ control: 'flick' }); steps.stance(); } }, 'Get on the lift')));
    },

    safety() {
      const go = h('button.btn.red', { onclick: () => ask(go) }, 'I am over something soft');
      put(again ? null : dots('safety'), title('Before you throw it'), h('ul.rules', RULES.map(([i, a, b]) => h('li', raw(ICONS[i]), h('span', h('b', `${a}. `), b)))),
        h('p', { style: { fontSize: '15px', marginTop: '14px', opacity: '.85' } }, 'If it lands badly, that is on you, not the dog. Next, your phone will ask to share its motion sensors.'),
        h('div.stack', go, h('button.btn.quiet', { onclick: () => { app.store.set({ control: 'flick' }); if (again) app.show(Settings); else steps.stance(); } }, 'Flick on screen instead')));
    },

    nope(status) {
      const { host } = app; const off = status === 'denied'; const shut = host.motion === 'unavailable';
      const why = off ? (host.embedded ? 'The game cannot feel a throw without it. Allow motion in the permissions of this page, then try again.' : `The game cannot feel a throw without it. ${app.install.running ? 'Close the app, open it again and choose Allow.' : 'Close this tab, open the page again and choose Allow. On iPhone it has to be Safari or Chrome, not a page inside another app.'}`)
        : shut ? 'This app keeps the motion sensors to itself. Open this page in Safari or Chrome on your phone, and you can throw for real.' : 'This browser is not passing on any movement. If you opened the game inside another app, open it in Safari or Chrome instead.';
      put(title(off ? 'Motion is switched off' : 'No motion sensor here'), h('p', why), h('p', 'You can flick the board on screen in the meantime. Same tricks, same names.'),
        h('div.stack', h('button.btn.red', { onclick: () => { app.store.set({ control: 'flick' }); if (again) app.show(Settings); else steps.stance(); } }, 'Flick for now'),
          shut ? null : h('button.btn.quiet', { onclick: async () => { if (host.motion === 'refused') await host.changeMind(); if (!gone) steps.safety(); } }, 'Try again')));
    },

    stance() {
      const choose = (s) => { app.store.set({ stance: s }); app.stage.setStance(s); if (app.control === 'throw') steps.level(); else steps.first(); };
      const b = (s, name, line) => h('button', { onclick: () => choose(s), 'aria-pressed': String(app.d.ready && app.d.stance === s) }, raw(FEET(s === 'goofy')), h('span', h('b', name), line));
      put(again ? null : dots('stance'), title('Which foot goes first?'), h('p', 'Picture sliding on ice in socks. Which foot leads?'), h('div.pick', b('regular', 'Regular', 'Left foot first'), b('goofy', 'Goofy', 'Right foot first')));
    },

    level() {
      ball = h('i'); const ring = h('div.level', ball); const msg = h('p', { style: { textAlign: 'center' }, role: 'status' }, 'Hold it flat in your hand, screen up.'); still = 0; let under = 0;
      put(title('Hold it like a tray'), h('p', 'Start every throw like this: flat, screen up, with the top of the phone pointing away from you.'), ring, msg, h('button.btn.quiet', { style: { width: '100%' }, onclick: () => { app.motion.frame.confirmFaceUp(app.motion.lastRaw?.a); steps.first(); } }, 'It is flat already'));
      feel = (s) => {
        if (!ball || gone) return; const g = Math.hypot(...s.a) || 1; const x = s.a[0] / g; const y = s.a[1] / g; const up = s.a[2] / g; const flat = up > 0.965 && Math.abs(g - 9.81) < 1.6; const clampR = (v) => Math.max(-44, Math.min(44, v * 120));
        ball.style.transform = `translate(${clampR(x)}px,${clampR(-y)}px)`; ring.classList.toggle('ok', flat); still = flat ? still + 1 : 0; under = up < -0.9 ? under + 1 : 0;
        // Face down, or a phone that counts gravity the other way: only the player can tell.
        if (under === 60) msg.textContent = 'That reads as face down. If you can see this, tap below.';
        if (still > 45) { ball = null; app.haptics.play('clean'); app.sound.play('cowbell'); steps.first(); }
      };
    },

    first() {
      ball = null; feel = null;
      const was = app.d.ready; app.store.set({ ready: true }); app.d.seen.step = null; app.store.save();
      if (again && was) return app.show(Settings);
      return app.play({ mode: 'free', lesson: { next: () => (app.rival ? opening(app) : app.control === 'flick' ? app.play({ mode: 'lap', intro: true }) : app.show(Home, { hello: true })) } });
    },
  };

  async function ask(button) {
    button.disabled = true; button.replaceChildren('Checking the sensors');
    // Some hosts reload the page once motion is allowed, so leave a bookmark first.
    app.d.seen.step = 'safety'; app.store.set({ control: 'throw' });
    const ok = await app.motion.start(); if (gone) return;
    if (app.motion.status === 'tap') { button.disabled = false; button.replaceChildren('Tap once more to allow motion'); return; }
    if (!ok) { app.store.set({ control: 'flick' }); app.d.seen.step = null; steps.nope(app.motion.status); return; }
    app.keepAwake(true); if (again && app.d.ready) steps.level(); else steps.stance();
  }

  const layout = () => { const { rig, stage } = app; const wide = rig.el.dataset.shape === 'wide'; stage.wordAt = wide ? 0.21 : 0.24; stage.setFrame(wide ? app.beside(card) : { x: 0, y: 0, w: rig.w, h: Math.max(190, card.offsetTop + 34) }); };
  return { el, front: !again, back() { app.show(Settings); }, enter() { app.stage.home(); steps[(canThrow || step !== 'safety') && step ? step : again && canThrow ? 'safety' : 'hello'](); }, leave() { gone = true; }, sample(s) { feel?.(s); }, layout };
}
