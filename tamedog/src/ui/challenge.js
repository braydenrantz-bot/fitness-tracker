// Someone sent you their Park Lap.

import { h, raw, num } from './dom.js';
import { ICONS, SIGNS } from './icons.js';
import { jumpLabel } from '../game/rules.js';
import { BAILS, parseId, rating } from '../core/tricks.js';
import { idealPath } from '../core/sim.js';
import { Home } from './home.js';

export function Challenge(app, rival) {
  const who = rival.name || 'A friend'; const best = [...rival.jumps].sort((a, b) => b.points - a.points)[0];
  const done = () => { app.rival = null; };
  // Like against like: a flicked lap is answered by flicking.
  const flicked = rival.control === 'flick'; const how = flicked ? (app.control === 'throw' ? 'flicking. So you flick too.' : 'flicking. Beat it.') : app.control === 'throw' ? 'throwing a real phone. Beat it.' : 'throwing a real phone. You are flicking, so this one is just for fun.';
  const sheet = h('div.sheet', h('h2', { 'data-focus': true, tabindex: '-1' }, `${who} calls you out`), h('p', { style: { margin: '9px 0 2px' } }, `${num(rival.total)} on a Park Lap, ${how}`),
    h('ol.jumps', rival.jumps.map((j) => h(`li${j.bail ? '.bail' : ''}`, raw(j.bail ? ICONS.close.replace('<svg', '<svg width="17" height="17" style="justify-self:center"') : SIGNS[rating(j.id)]), h('span', j.bail ? BAILS.edge.name : jumpLabel(j)), h('b', num(j.points))))),
    h('div.row2', h('button.btn.line', { onclick: () => { done(); app.show(Home); } }, 'Not now'), h('button.btn.red', { onclick: () => { done(); app.play({ mode: 'lap', rival, control: flicked ? 'flick' : app.control }); } }, 'Ride it')));
  const layout = () => { const { rig, stage } = app; const wide = rig.el.dataset.shape === 'wide'; stage.setFrame(wide ? app.beside(sheet, 0.03, 0.8) : { x: 0, y: rig.inset[0], w: rig.w, h: Math.max(150, sheet.offsetTop - rig.inset[0] + 4) }); };
  return { el: h('div.screen.results', sheet), enter() { layout(); app.stage.poster(idealPath(parseId(best.bail ? 'spin-bs-180' : best.id), { switched: best.switched }), { switched: best.switched, duration: 1.4 }); }, layout };
}
