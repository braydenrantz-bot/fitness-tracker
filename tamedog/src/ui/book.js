// The trickbook, set as a resort's trail report: a lamp lights for every trick
// you have landed.

import { h, raw, num, plural, calm, hand, repaint, sideways } from './dom.js';
import { ICONS, SIGNS, SIGN_NAMES } from './icons.js';
import { lockup } from './type.js';
import { ALL_IDS, BOOK, GRABS, basePoints, grabSpots, howTo, inBook, nameParts, parseId, rating, trickName } from '../core/tricks.js';
import { grabKeys, howToFlick, howToKey } from '../input/flick.js';
import { idealPath } from '../core/sim.js';
import { designById, boardPicture } from '../scene/designs.js';
import { Home } from './home.js';

// Where to put a finger, drawn on the player's own board.
function grabMap(app) {
  const got = new Set(Object.values(app.d.tricks).flatMap((t) => t.grabs || [])); const spots = Object.fromEntries(Object.entries(grabSpots({ stance: app.d.stance })).map(([id, [x, y]]) => [id, [50 + 34 * x, 50 - 43 * y]]));
  const keys = !app.touch && grabKeys({ stance: app.d.stance });
  const tag = (id, where) => h(`div.tag.${where}`, h('b', GRABS[id].name, keys && h('kbd', keys[id])), h('span', h(`i.lamp${got.has(id) ? '.on' : ''}`), `×${GRABS[id].mult}`));
  const side = (id) => (spots[id][0] > 50 ? 'r' : 'l'); const more = (id, text) => h('li', h('div.row', h(`i.lamp${got.has(id) ? '.on' : ''}`), h('i'), h(`span${got.has(id) ? '' : '.closed'}`, GRABS[id].name, h('small', text)), h('span.count', `×${GRABS[id].mult}`)));
  return h('section', { 'data-sec': 'grabs' }, h('h3', 'Grabs'), h('p.blurb', app.control === 'throw' ? 'Catch the phone with a finger on one of these spots. It multiplies the trick.' : app.touch ? 'Tap one of these spots to land. It multiplies the trick.' : 'Click its name to land, or land with its key. It multiplies the trick.'),
    h('div.grabmap', tag('nose', 'top'), tag('melon', `front.${side('melon')}`), tag('mute', `front.${side('mute')}`), h('div.deck', { 'aria-hidden': 'true' }, boardPicture(designById(app.d.board), 220), Object.values(spots).map(([l, t]) => h('i', { style: { left: `${l}%`, top: `${t}%` } }))), tag('stale', `back.${side('stale')}`), tag('indy', `back.${side('indy')}`), tag('tail', 'bottom')),
    h('ul', more('method', 'A Melon, held for a second'), more('truck', app.touch ? 'Two fingers, one on each edge' : 'Two keys, one for each edge')));
}

export function Book(app, { at = null } = {}) {
  const T = app.d.tricks; const landed = Object.keys(T).filter(inBook).length; const off = Object.keys(T).filter((id) => !inBook(id) && parseId(id)).sort((a, b) => basePoints(b) - basePoints(a));
  const row = (id) => { const t = T[id]; return h('li', h('button', { 'aria-label': `${trickName(id)}, ${SIGN_NAMES[rating(id)]}, ${t ? `landed ${t.n} times` : 'not landed yet'}`, onclick: () => app.show(Trick, id), 'data-id': id }, h(`i.lamp${t ? '.on' : ''}`), raw(SIGNS[rating(id)]), h(`span${t ? '' : '.closed'}`, trickName(id)), h('span.count', t ? `×${num(t.n)}` : ''), raw(ICONS.next.replace('<svg', '<svg class="go"')))); };
  const scroll = h('div.scroll',
    h('div.sum', h('b', `${landed}`), h('span', `of ${ALL_IDS.length} tricks landed`)), h('div.bar', h('i', { style: { width: `${(100 * landed) / ALL_IDS.length}%` } })),
    BOOK.map((g) => h('section', { 'data-sec': g.key }, h('h3', g.name), h('p.blurb', g.blurb), h('ul', g.ids.map(row)))), grabMap(app),
    h('section', h('h3', 'Off the map'), h('p.blurb', off.length ? 'Real landings that are not in the book.' : 'Land something that is not in the book and it turns up here.'), h('ul', off.map((id) => h('li', h('div.row', h('i.lamp.on'), raw(SIGNS[rating(id)]), h('span', trickName(id)), h('span.count', `×${num(T[id].n)}`)))))));
  const go = (key) => { const s = scroll.querySelector(`[data-sec="${key}"]`); scroll.scrollTo({ top: s.offsetTop, behavior: calm() ? 'auto' : 'smooth' }); };
  const legs = sideways(h('nav.legs', { 'aria-label': 'Jump to' }, [...BOOK.map((g) => [g.key, g.name]), ['grabs', 'Grabs']].map(([k, name]) => h('button', { onclick: () => go(k) }, name))));
  const el = h('div.screen', h('div.page.report', h('header', h('button.round', { 'aria-label': 'Back', onclick: () => app.show(Home) }, raw(ICONS.back)), h('h2', { 'data-focus': true, tabindex: '-1' }, 'Trickbook')), legs, scroll));
  return { el, enter() { app.stage.home(); if (at) scroll.querySelector(`[data-id="${at}"]`)?.scrollIntoView({ block: 'center' }); }, layout() { cover(app); } };
}

/** Pages hide the stage on phones and share the screen with it on desktops. */
export function cover(app) {
  const { rig, stage } = app; const wide = rig.el.dataset.shape === 'wide'; stage.hidden = !wide; stage.wordAt = 0.21;
  if (wide) stage.setFrame({ x: rig.w * 0.46, y: 0, w: rig.w * 0.54, h: rig.h * 0.96 });
}

export function Trick(app, first) {
  let id = first; const sheet = h('div.sheet'); const opts = { stance: app.d.stance }; const thr = app.control === 'throw';
  const step = (n) => { id = ALL_IDS[(ALL_IDS.indexOf(id) + n + ALL_IDS.length) % ALL_IDS.length]; repaint(sheet, draw); };
  function draw() {
    const t = app.d.tricks[id]; const p = nameParts(id); const inner = sheet.clientWidth ? sheet.clientWidth - 40 : app.rig.w - 40; const w = Math.min(inner, 390);
    const L = lockup([{ text: p.pre, cap: 27 }, { text: p.big, cap: 66 }, { text: p.post, cap: 32 }], w, 5);
    sheet.replaceChildren(h('div', { role: 'heading', 'aria-level': '2', 'aria-label': trickName(id), 'data-focus': true, tabindex: '-1' }, L.el),
      h('div.meta', raw(SIGNS[rating(id)]), h('span', SIGN_NAMES[rating(id)]), h('span', { style: { opacity: .55 }, 'aria-hidden': 'true' }, '/'), h('span', `${num(basePoints(id))} points`)),
      h('p', (thr ? howTo : hand.now === 'keys' ? howToKey : howToFlick)(id, opts)),
      h('div.facts', { 'aria-label': 'Your record' }, t ? [h('span.on', `Landed ${num(t.n)}`), t.stomped ? h('span', `Stomped ${num(t.stomped)}`) : null, t.sw ? h('span', `Switch ${num(t.sw)}`) : null, t.grabs.map((g) => GRABS[g] && h('span', GRABS[g].name))] : h('span', 'Not landed yet')),
      h('div.pager', h('button.btn.line', { 'aria-label': 'Previous trick', onclick: () => step(-1) }, raw(ICONS.back)), h('button.btn.red', { onclick: () => app.play({ mode: 'free', target: id }) }, 'Practice this'), h('button.btn.line', { 'aria-label': 'Next trick', onclick: () => step(1) }, raw(ICONS.next))));
    const turn = parseId(id); app.stage.table(idealPath(turn, opts), { loop: 1.5 + 0.35 * (turn.flips + turn.spin / 360) }); layout();
  }
  const layout = () => { const { rig, stage } = app; const wide = rig.el.dataset.shape === 'wide'; stage.setFrame(wide ? app.beside(sheet, 0.08, 0.78) : { x: 0, y: rig.inset[0] + 40, w: rig.w, h: Math.max(140, sheet.offsetTop - rig.inset[0] - 44) }); };
  const el = h('div.screen', h('div.topbar', h('button.round', { 'aria-label': 'Back to the Trickbook', onclick: () => app.show(Book, { at: id }) }, raw(ICONS.back)), h('span.money', plural(ALL_IDS.length - Object.keys(app.d.tricks).filter(inBook).length, 'trick', 'tricks'), ' to go')), sheet);
  return { el, enter() { app.stage.setStance(app.d.stance); draw(); }, layout };
}
