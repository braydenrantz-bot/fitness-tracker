// Pick an opponent for a game of S.N.O.W.

import { h, raw } from './dom.js';
import { ICONS, SIGNS } from './icons.js';
import { dogHeadSVG } from './dog.js';
import { DOGS } from '../game/snow.js';
import { Home } from './home.js';

export function SnowSetup(app) {
  const you = () => ({ name: 'You', stance: app.d.stance });
  const dog = { name: 'Dog', dog: true, stance: 'regular', board: 'bernard' };
  const faces = { puppy: 'wide', good: 'still', bad: 'wince' }; const signs = { puppy: 'green', good: 'black', bad: 'double' };
  let second = app.d.stance; const thing = app.touch ? 'phone' : 'computer';
  const card = h('div.card');
  const main = () => card.replaceChildren(
    h('h2', { 'data-focus': true, tabindex: '-1' }, 'Game of S.N.O.W.'),
    h('p', 'Land a trick and the other rider has to match it. Miss, and you take a letter. Four letters and you walk home.'),
    h('div.dogs', { style: { marginTop: '15px' } }, Object.entries(DOGS).map(([k, d]) => h('button', { onclick: () => app.play({ mode: 'snow', level: k, players: [you(), dog] }) }, raw(dogHeadSVG({ mood: faces[k], goggles: k === 'bad' ? 'down' : 'up' })), h('span', h('b', d.name), d.line, app.d.stats.dogWins[k] ? ` You have won ${app.d.stats.dogWins[k]}.` : ''), raw(SIGNS[signs[k]])))),
    h('div.stack', { style: { marginTop: '9px' } }, h('button.btn.line', { onclick: friend }, `Play a friend on this ${thing}`), h('button.btn.quiet', { onclick: () => app.show(Home) }, 'Back')));
  function friend() {
    const seg = (v, set) => h('div.seg', { role: 'group' }, ['regular', 'goofy'].map((s) => h('button', { 'aria-pressed': String(v() === s), onclick: (e) => { set(s); [...e.currentTarget.parentNode.children].forEach((b) => b.setAttribute('aria-pressed', String(b === e.currentTarget))); } }, s === 'regular' ? 'Regular' : 'Goofy')));
    let first = app.d.stance;
    card.replaceChildren(h('h2', `Two riders, one ${thing}`), h('p', `${app.touch ? 'Pass it back and forth.' : 'Take turns.'} Pick a stance for each rider: regular is left foot first, goofy is right foot first.`),
      h('ul.set', h('li', h('b', 'Rider 1'), h('div.ctl', { style: { gridRow: '1' } }, seg(() => first, (s) => { first = s; }))), h('li', h('b', 'Rider 2'), h('div.ctl', { style: { gridRow: '1' } }, seg(() => second, (s) => { second = s; })))),
      h('div.stack', h('button.btn.red', { onclick: () => app.play({ mode: 'snow', players: [{ name: 'Rider 1', stance: first }, { name: 'Rider 2', stance: second, board: app.d.board === 'hotwax' ? 'house' : 'hotwax' }] }) }, 'Start'), h('button.btn.quiet', { onclick: main }, 'Back')));
  }
  main(); void ICONS;
  const el = h('div.screen', card);
  return { el, enter() { app.stage.home(); }, layout() { const { rig, stage } = app; const wide = rig.el.dataset.shape === 'wide'; const st = rig.inset[0]; stage.wordAt = 0.2; stage.setFrame(wide ? app.beside(card) : { x: 0, y: st, w: rig.w, h: Math.max(180, card.offsetTop - st + 60) }); } };
}
