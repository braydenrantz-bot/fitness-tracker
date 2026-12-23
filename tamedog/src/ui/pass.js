// The Day Pass: a lift ticket with three jobs to get punched.

import { h, raw, num, plural } from './dom.js';
import { ICONS } from './icons.js';
import { lockup } from './type.js';
import { ALL_DONE, QUESTS, ticketColor } from '../game/quests.js';
import { Home } from './home.js';

export function Pass(app) {
  const p = app.pass; const col = ticketColor(p.day); const [y, m, d] = p.day.split('-').map(Number); const date = new Date(y, m - 1, d);
  app.d.seen.pass = true; app.store.save();
  const w = Math.min(338, app.rig.w - 36);
  const quest = (id, i) => { const q = QUESTS[id]; const done = p.done.includes(id); return h('li', h('b', q.text), h('small', raw(ICONS.flake), done ? `${q.flakes} earned` : `${q.flakes} flakes`, done ? null : h('span.meter', h('i', { style: { width: `${(100 * p.prog[i]) / q.goal}%` } }))), h(`span.punch${done ? '.done' : ''}`, { 'aria-label': done ? 'Done' : `${num(p.prog[i])} of ${num(q.goal)}` }, done ? '' : q.goal > 99 ? `${Math.floor((100 * p.prog[i]) / q.goal)}%` : `${p.prog[i]}/${q.goal}`)); };
  const left = new Date(y, m - 1, d + 1) - Date.now(); const hrs = Math.max(1, Math.round(left / 36e5));
  const ticket = h('div.ticket', { style: { '--tint': col.bg, '--tink': col.ink } },
    h('div.top', h('div.hole'), lockup([{ text: 'All day', cap: 66 }], w - 40).el, h('div.when', h('span', date.toLocaleDateString('en-US', { weekday: 'long' })), h('span', date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })))),
    h('ul', p.ids.map(quest)),
    h('div.foot', h('span', p.done.length === 3 ? `Full pass. New jobs in ${plural(hrs, 'hour')}.` : `Punch all three for ${num(ALL_DONE + 10 * Math.min(5, p.streak))} more flakes. New jobs in ${plural(hrs, 'hour')}.`), p.streak ? h('b', `${plural(p.streak, 'full pass', 'full passes')} in a row`) : null, h('div.bars', { 'aria-hidden': 'true' })));
  const el = h('div.screen', h('div.ticketwrap', ticket), h('div.topbar', h('button.round', { 'aria-label': 'Back', onclick: () => app.show(Home) }, raw(ICONS.back)), h('h2.sr', { 'data-focus': true, tabindex: '-1' }, 'Day Pass'), h('span.money', raw(ICONS.flake), num(app.d.flakes))));
  return { el, enter() { app.stage.home(); }, layout() { const { rig, stage } = app; const wide = rig.el.dataset.shape === 'wide'; stage.wordAt = 0.21; stage.setFrame(wide ? { x: 0, y: 0, w: rig.w, h: rig.h * 0.96 } : { x: 0, y: 0, w: rig.w, h: rig.h * 0.64 }); stage.word.visible = false; stage.board.visible = stage.mound.visible = stage.shadow.visible = false; } };
}
