// "Add to home screen": the browser's own question where it has one, and where
// it has none, a card that shows which buttons to press.

import { h, raw } from './dom.js';
import { ICONS } from './icons.js';
import { sheet } from './sheet.js';
import { copy } from '../platform/share.js';

const b = (t) => ['b', t]; // a word that is written on a button
const STEPS = {
  safari: [
    ['more', ['Tap ', b('•••'), ', unless you can already see Share.']],
    ['share', ['Tap ', b('Share'), '.']],
    ['add', ['Scroll down and tap ', b('Add to Home Screen'), '.']],
    ['check', ['Leave ', b('Open as Web App'), ' on and tap ', b('Add'), '.']],
  ],
  ios: [
    ['share', ['Tap ', b('Share'), ', next to the address.']],
    ['add', ['Scroll down and tap ', b('Add to Home Screen'), '.']],
    ['check', ['Tap ', b('Add'), '.']],
  ],
  android: [
    ['dots', ['Open the browser menu.']],
    ['add', ['Tap ', b('Install app'), ' or ', b('Add to Home screen'), '.']],
  ],
  mac: [
    ['more', ['In the menu bar, open ', b('File'), '.']],
    ['add', ['Choose ', b('Add to Dock'), '.']],
  ],
};

export async function install(app) {
  const { how } = app.install;
  if (how === 'ask') { await app.install.put(); return; }
  const done = h('button.btn.red', { onclick: () => me.close() }, 'Got it'); let me;
  if (how === 'inside') {
    const name = app.install.apple ? 'Safari' : 'Chrome'; const link = location.href.split('#')[0];
    me = sheet(app, `Open it in ${name}`, h('h2', `Open it in ${name}`), h('p', `Tamedog is running inside another app, which cannot install it or feel a throw. Open the link in ${name} and you can do both.`),
      h('div.stack', h('button.btn.red', { onclick: async () => { const ok = await copy(link); me.close(); app.toast(ok ? 'Link copied.' : link, ok ? 'check' : 'share'); } }, 'Copy the link'), h('button.btn.quiet', { onclick: () => me.close() }, 'Not now')));
    return;
  }
  if (!STEPS[how]) return;
  const title = how === 'mac' ? 'Put it in your Dock' : 'Put it on your home screen';
  me = sheet(app, title, h('h2', title), h('p', `It opens ${app.touch ? 'full screen' : 'in a window of its own'} and plays without a signal.`),
    h('ol.howto', STEPS[how].map(([icon, words]) => h('li', h('i', raw(ICONS[icon])), h('span', words.map((w) => (Array.isArray(w) ? h(w[0], w[1]) : w)))))),
    how === 'safari' || how === 'ios' ? h('p.small', 'The app keeps its own scores, apart from the ones in the browser.') : null,
    h('div.stack', done));
}
