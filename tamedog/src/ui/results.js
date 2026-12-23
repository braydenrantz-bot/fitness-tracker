// The end of a run: your best trick on the poster, the score sheet below.

import { h, raw, num, plural, countUp } from './dom.js';
import { ICONS, SIGNS, SIGN_NAMES } from './icons.js';
import { dogHeadSVG } from './dog.js';
import { gradeRun, jumpLabel, MODES, NEW_TRICK } from '../game/rules.js';
import { BAILS, parseId, rating } from '../core/tricks.js';
import { idealPath } from '../core/sim.js';
import { encodeLine } from '../game/line.js';
import { DOGS } from '../game/snow.js';
import { shareLine, sharePoster } from '../platform/share.js';
import { Home } from './home.js';

const frameFor = (app, sheet) => { const { rig, stage } = app; const wide = rig.el.dataset.shape === 'wide'; stage.setFrame(wide ? app.beside(sheet, 0.03, 0.8) : { x: 0, y: rig.inset[0], w: rig.w, h: Math.max(150, sheet.offsetTop - rig.inset[0] + 4) }); };

export function Results(app, { run, best, mode, control, rival, path, fresh = 0 }) {
  const g = gradeRun(mode, run.total, control); const b = run.best; const fair = rival && rival.control === control; const learned = fresh * NEW_TRICK; const name = MODES[mode].name;
  const big = h('div.big', '0');
  const verdict = rival && !fair ? `${rival.name || 'They'} ${rival.control === 'throw' ? 'threw a real phone' : 'flicked'}, so that was just for fun.` : rival ? (run.total > rival.total ? `You beat ${rival.name || 'them'} by ${num(run.total - rival.total)}.` : run.total === rival.total ? `Dead even with ${rival.name || 'them'}.` : `${rival.name || 'They'} still ${rival.name ? 'leads' : 'lead'} by ${num(rival.total - run.total)}.`)
    : best.record && best.was ? `New best. ${num(run.total - best.was)} more than last time.` : best.record ? 'First one on the board.' : g.next && run.total > best.now * 0.8 ? `${num(best.now - run.total)} short of your best.` : `Your best is ${num(best.now)}.`;
  const next = g.next ? `${num(g.next - run.total)} more makes it a ${{ green: 'blue square', blue: 'black diamond', black: 'double black' }[g.sign]} run.` : 'A double black run. There is nothing harder.';
  const send = h('button.btn.line', { 'aria-label': 'Challenge a friend', onclick: () => shareLine(app, { run, code: encodeLine(run, app.d.name), path }) }, raw(ICONS.share), 'Challenge');
  const pic = h('button.btn.line', { onclick: () => sharePoster(app, { jump: b, path }) }, raw(ICONS.share), 'Share poster');
  const again = h('button.btn.red', { onclick: () => app.play({ mode, rival, ...(rival ? { control } : {}) }) }, 'Ride again');
  const sheet = h('div.sheet',
    h('div.total', h('div', h('div', { style: { fontWeight: 700, fontSize: '16px', marginBottom: '7px' } }, `${name}, ${control === 'throw' ? 'throwing' : 'flicking'}`), big), h('div', { style: { display: 'grid', justifyItems: 'end', gap: '5px', fontWeight: 600, fontSize: '14px' } }, raw(SIGNS[g.sign].replace('<svg', '<svg style="height:38px"')), SIGN_NAMES[g.sign])),
    h('p.verdict', { 'data-focus': true, tabindex: '-1' }, `${verdict} ${next}`),
    h('ol.jumps', { 'aria-label': 'Jumps' }, run.jumps.map((j) => h(`li${j.bail || j.shut ? '.bail' : ''}`, raw(j.bail ? ICONS.close.replace('<svg', '<svg width="17" height="17" style="justify-self:center"') : SIGNS[rating(j.id)]), h('span', j.bail ? BAILS[j.bail].name : jumpLabel(j)), h('b', j.shut ? 'closed' : j.bail ? '0' : num(j.points))))),
    h('div.earned', h('span', { style: { display: 'inline-flex', gap: '6px', alignItems: 'center' } }, raw(ICONS.flake.replace('<svg', '<svg width="19" height="19"')), learned ? `${num(run.flakes + learned)} flakes: ${run.flakes} for the run, ${learned} for ${fresh === 1 ? 'a new trick' : `${fresh} new tricks`}` : `${plural(run.flakes, 'flake')} for the run`), h('span', `Top flow ×${run.topFlow}`)),
    h(`div.row2${mode === 'lap' ? '.three' : ''}`, mode === 'lap' ? [again, send, pic] : [pic, again]),
    h('button.btn.quiet', { style: { width: '100%', marginTop: '4px' }, onclick: () => app.show(Home) }, 'Back to the lodge'));
  const el = h('div.screen.results', sheet); const list = sheet.querySelector('.jumps');
  // On a small phone the score sheet scrolls: fade its end so that shows.
  const fade = () => list.classList.toggle('fades', list.scrollHeight - list.clientHeight - list.scrollTop > 6); list.addEventListener('scroll', fade, { passive: true });
  return {
    el,
    enter() {
      const p = b ? path || { path: idealPath(parseId(b.id), { stance: app.d.stance, switched: b.switched }), switched: b.switched } : { path: idealPath(parseId('spin-bs-180')), switched: false };
      app.stage.setStance(app.d.stance); app.wear(app.d.board); app.layoutOnce = null; frameFor(app, sheet); app.stage.poster(p.path, { switched: p.switched, instant: true });
      countUp(big, 0, run.total, 900, (k) => app.sound.play('count', k)); setTimeout(() => app.sound.play(best.record || (fair && run.total > rival.total) ? 'win' : 'cowbell'), 820);
    },
    layout() { fade(); frameFor(app, sheet); },
  };
}

export function SnowResult(app, { game, level, again }) {
  const w = game.players[game.winner]; const l = game.players[1 - game.winner]; const dog = game.players.some((p) => p.dog); const youWon = dog && !w.dog;
  const head = dog ? (youWon ? 'You beat the dog' : 'The dog wins') : `${w.name} wins`;
  const text = dog ? (youWon ? { puppy: 'He is very small. Still counts.', good: 'He is telling everyone the snow was bad.', bad: 'Nobody beats the bad dog. Except you, just now.' }[level] : `S.N.O.W. ${DOGS[level].name} takes it. He would like a biscuit.`) : `${l.name} walks home. ${w.letters ? `${w.name} finished with ${'SNOW'.slice(0, w.letters).split('').join('.')}.` : 'Not a single letter for the winner.'}`;
  const sets = game.log.filter((o) => o.kind === 'set').length;
  const card = h('div.card', dog ? h('div', { style: { width: '118px', marginBottom: '10px' } }, raw(dogHeadSVG({ mood: youWon ? 'wince' : 'stoked', goggles: youWon ? 'up' : 'down' }))) : null, h('h2', { 'data-focus': true, tabindex: '-1' }, head), h('p', text), h('p', `${sets} ${sets === 1 ? 'trick was' : 'tricks were'} set, ${game.log.filter((o) => o.kind === 'matched').length} matched.`),
    h('div.stack', h('button.btn.red', { onclick: again }, 'Play again'), h('button.btn.quiet', { onclick: () => app.show(Home) }, 'Back to the lodge')));
  const el = h('div.screen', card);
  return { el, enter() { app.stage.home(); app.sound.play(youWon || !dog ? 'win' : 'lose'); }, layout() { const { rig, stage } = app; const wide = rig.el.dataset.shape === 'wide'; const st = rig.inset[0]; stage.wordAt = 0.2; stage.setFrame(wide ? app.beside(card) : { x: 0, y: st, w: rig.w, h: Math.max(180, card.offsetTop - st + 40) }); } };
}
