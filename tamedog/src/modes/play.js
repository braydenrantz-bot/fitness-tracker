// Playing: wait for a throw, show it as a poster, keep the score, repeat.
// One controller runs Free Ride, Park Lap, Last Chair and S.N.O.W.

import { h, raw, num, plural, countUp, holdable, calm, fill, hand } from '../ui/dom.js';
import { ICONS, SIGNS } from '../ui/icons.js';
import { lockup } from '../ui/type.js';
import { dogHeadSVG } from '../ui/dog.js';
import { Gauge, Guide, grabLabels, keyIcon, strokeIcon } from '../ui/flickhud.js';
import { ALL_IDS, BAILS, GRABS, LANDINGS, basePoints, coach, howTo, inBook, nameParts, parseId, rating, trickName } from '../core/tricks.js';
import { idealPath, withRates } from '../core/sim.js';
import { FLOW_MAX, MONEY_MULT, NEW_TRICK, Run } from '../game/rules.js';
import { LETTERS, Snow, dogLine, dogThrow, formAfter } from '../game/snow.js';
import { ThrowInput } from '../input/throw.js';
import { FLIPS, FlickInput, LATE, coachFlick, flightAt, heightAt, howToFlick, howToKey, keysFor, promise, reachOf, strokeFor, swipeFault, timing } from '../input/flick.js';
import { sharePoster } from '../platform/share.js';
import { Results, SnowResult } from '../ui/results.js';
import { Home } from '../ui/home.js';

const REPLAY = { throw: 0.95, flick: 0.75 }; // s for the poster to fill up
const HOLD = 0.45; // s a flicked landing stays on screen first: this is where you learn how your timing was
const GRABS_AFTER = 3; // flicking shows no grab names until this many tricks are landed
const THROW_AID = '<svg class="aid" viewBox="0 0 54 54" aria-hidden="true"><path d="M8 45c6 5 32 5 38 0" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"/><rect x="21" y="19" width="12" height="22" rx="3" transform="rotate(24 27 30)" fill="none" stroke="currentColor" stroke-width="2.600"/><path d="M13 27C11 13 24 4 36 9" fill="none" stroke="#ffc22e" stroke-width="4" stroke-linecap="round"/><path d="M30 3.500 37.500 9.500 31 16.500" fill="none" stroke="#ffc22e" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/></svg>';

// The first jumps. slow: how fast time runs while the board is on the mark.
const LESSONS = {
  throw: [{ id: 'spin-bs-180' }],
  flick: [
    { id: 'back1', slow: 0.1, title: 'Swipe the board', line: 'Follow the arrow. That sends it off the jump.', mouse: (key) => `Hold the mouse button and swipe along the arrow, or press ${key}.`, keys: 'Send it off the jump' },
    { id: 'back2', slow: 0.3, title: 'Now twice round', line: 'The same swipe, faster.' },
    { id: 'spin-bs-180', slow: 0.4, title: 'Now a spin', line: 'Swipe across the end instead of the middle.' },
  ],
};

/** The easiest trick in the book this player has not landed yet. */
export function nextTrick(tricks, skip = []) {
  const left = ALL_IDS.filter((id) => !tricks[id]?.n && !skip.includes(id));
  const worth = (id) => (id === 'air' ? 300 : basePoints(id)); // a plain hop is no way to start
  return left.sort((a, b) => worth(a) - worth(b))[0] || ALL_IDS[Math.floor(Math.random() * ALL_IDS.length)];
}

const icon = (name, size) => raw(ICONS[name].replace('<svg', `<svg width="${size}" height="${size}"`));

export function Play(app, opts = {}) { return new Controller(app, opts); }

class Controller {
  constructor(app, { mode = 'lap', target = null, players = null, level = null, rival = null, lesson = null, intro = false, control = app.control } = {}) {
    Object.assign(this, { app, mode, target, level, rival, lesson, intro, control });
    this.switched = false; this.phase = 'ready'; this.timers = new Set(); this.alive = true; this.fresh = 0;
    this.run = mode === 'lap' || mode === 'chair' ? new Run(mode, { control }) : null;
    this.game = mode === 'snow' ? new Snow(players) : null;
    this.free = mode === 'free'; this.skipped = [];
    if (lesson) { this.plan = LESSONS[control]; this.at = 0; this.tries = 0; this.target = this.plan[0].id; } else if (this.free && !target) { this.target = nextTrick(app.d.tricks); this.guided = true; }

    this.surface = h('div.hit', { style: { position: 'absolute', inset: '0', touchAction: 'none' }, role: 'application', 'aria-label': control === 'throw' ? 'Throw your phone to do a trick' : 'Arrow keys flip the board, A and D spin it. Hold for power, let go to send it, then press space to land.', tabindex: '0', 'data-focus': true });
    this.hud = h('div.hud'); this.ask = h('div.ask'); this.layer = h('div');
    this.el = h(`div.screen.pass-through.play.${this.mode}`, this.surface, this.layer, this.ask, this.hud);
    this.#buildHud();

    const on = {
      touch: () => { this.#showOff(null); app.stage.nudge(-0.5); app.sound.play('grip'); },
      drag: (points) => this.#drag(points),
      allow: (f) => this.#allow(f),
      weak: (f, moved) => { if (!f) this.#hint(moved ? 'Swipe harder, all the way across.' : hand.now === 'mouse' ? 'Hold the button down and swipe across the board.' : 'A tap will not do it. Swipe all the way across.'); this.#undrag(); },
      sweep: () => { if (!app.d.stats.throws) this.#hint('Hold the mouse button down while you swipe.'); },
      lost: () => this.#undrag(),
      // A swipe goes from the last poster straight into the next jump, but a trick to be matched has to be seen first.
      skip: () => { if (!this.over && (this.game?.phase !== 'match' || this.game.player.dog || performance.now() - this.shownAt > 500)) this.#advance(); },
      hurry: () => { this.hurried = true; this.#hurry(); },
      launch: (f) => this.#launch(f), land: (j) => this.#land(j),
      hand: () => this.#hint('That one never left your hand. Let go of it!'), regrip: () => app.turnRound(!app.rig.flip),
    };
    this.input = control === 'throw' ? new ThrowInput({ rig: app.rig, on }) : new FlickInput({ rig: app.rig, surface: this.surface, on });
    // A tap closes the poster: a whole one, begun after the poster was up. One that brought it up has done its work.
    this.surface.addEventListener('pointerdown', () => { this.pressed = this.hurried ? 0 : performance.now(); this.hurried = false; });
    const close = () => { if (this.phase === 'shown' && performance.now() - this.shownAt > 380) this.#advance(); };
    this.surface.addEventListener('click', () => { if (this.pressed > this.shownAt) close(); });
    this.surface.addEventListener('keydown', (e) => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat && ['verdict', 'poster', 'shown'].includes(this.phase)) { e.preventDefault(); e.stopPropagation(); if (this.phase === 'shown') close(); else if (control === 'flick' && performance.now() - this.landedAt > 250) this.#hurry(); } }); // stopped here, or the same press would start the next jump
    this.el.addEventListener('keydown', (e) => { if (e.key === 'Escape' && control === 'flick') { if (this.asking) this.asking(); else this.#leave(); } });
  }

  // ---- screen life -------------------------------------------------------

  enter() {
    const { app } = this; const thrown = this.control === 'throw'; app.quietAir = false; app.keepAwake(true); app.rig.setLocked(thrown);
    if (thrown) this.switched = app.rig.flip; this.stance = this.#stance();
    if (this.intro) this.#welcome(); else this.#next();
  }

  leave() {
    this.alive = false; this.#clear(); this.input.close();
    this.app.rig.setLocked(false); this.app.theme();
  }

  /** Motion samples, while throwing. */
  sample(s) { if (this.control !== 'throw') return; this.input.feed(s); this.#sway(s); }

  /** In the middle of a throw: do not judge which way up the phone is. */
  busy() { return this.control === 'throw' && this.input.detector.state !== 'held'; }

  /** The phone has been turned round in the player's hand. */
  turned(on) { if (this.control === 'throw') { this.switched = on; this.input.switched = on; if (this.phase === 'ready') this.#ready(); } }

  /** The page is put away, perhaps for good. */
  pause() { if (this.over && !this.lesson) this.#finish(); else if (this.phase === 'air' && this.control === 'flick') { this.input.disarm(); this.#ready(); } }

  after(ms, f) { const id = setTimeout(() => { this.timers.delete(id); if (this.alive) f(); }, ms); this.timers.add(id); return id; }
  #clear() { this.timers.forEach(clearTimeout); this.timers.clear(); }

  /** The back button of the phone or the browser. With the phone in the air anything may brush the edge, so throwing takes two. */
  back() {
    if (this.asking) this.asking(); else if (this.control === 'flick' || this.over) this.#leave();
    else if (performance.now() - this.wentBack < 2600) this.#out(); else { this.wentBack = performance.now(); this.app.toast('Go back once more to leave.', 'back'); }
  }
  get steps() { return this.control === 'throw' ? 2 : 1; }

  /** Whichever way the player leaves, a run that is over counts and shows its results. */
  #out() { if (this.over && !this.lesson) this.#finish(); else this.app.show(Home); }

  // A thumb finds the ✕ by accident sooner or later, so a run that has begun asks first.
  #leave() {
    const n = this.run?.n || this.game?.log.length; if (this.asking) return; if (!n || this.over) { this.#out(); return; }
    if (this.phase === 'air') this.pause(); const { input } = this; const was = input.state; if (this.phase === 'ready') input.disarm();
    const stay = h('button.btn.red', { onclick: () => this.asking() }, 'Keep riding');
    const box = h('div.over.hit', h('div.scrim', { onclick: () => this.asking() }), h('div.card.mid', { role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Leave this run?' }, h('h2', 'Leave this run?'),
      h('p', this.run ? `${num(this.run.total)} points after ${plural(n, 'jump')}. They will not be kept.` : 'The game is not over. Nobody wins if you leave.'), h('div.stack', stay, h('button.btn.quiet', { onclick: () => this.app.show(Home) }, 'Leave'))));
    this.asking = () => { this.asking = null; box.remove(); if (this.phase === 'ready' && was !== 'off') this.#ready(); this.surface.focus({ preventScroll: true }); };
    this.el.append(box); stay.focus({ preventScroll: true });
  }

  layout() {
    const { rig, stage } = this.app; const [st, , sb] = rig.inset; const f = (y, bottom) => stage.setFrame({ x: 0, y, w: rig.w, h: Math.max(200, rig.h - y - bottom) });
    if (this.phase === 'ready' || this.phase === 'wait' || (this.phase === 'air' && this.control === 'throw')) {
      const roomy = rig.w >= 960 && rig.w / rig.h >= 1.3; this.el.classList.toggle('roomy', roomy); // the words stand beside the board then, and the picture gets the whole height
      this.#fitLabel(); if (roomy) f(0, 26); else f(this.ask.childElementCount ? st + 40 : 0, this.prompt ? this.prompt.offsetHeight + 28 + sb : 30); // leave the jump in view below the label
      this.map = stage.deckMap(); this.input.map = this.map; this.guide?.place(this.map, rig);
    } else if (this.phase === 'air' || this.phase === 'verdict') f(58 + st, 118 + sb);
    else if (this.card) this.#placePoster();
  }

  // Beside the board the label stands on the card, however many lines that has.
  #fitLabel() { if (this.prompt) this.el.style.setProperty('--card', `${this.prompt.offsetHeight}px`); }

  // ---- heads-up display --------------------------------------------------

  #buildHud() {
    const thrown = this.control === 'throw'; const quit = h('button.round.quit.hit', { 'aria-label': thrown ? 'Leave. Press and hold.' : 'Leave', 'data-hush': true }, raw(ICONS.close));
    if (thrown) { holdable(quit, 750, () => this.#out()); quit.addEventListener('click', () => this.#hint('Hold the ✕ to leave.')); } else quit.addEventListener('click', () => this.#leave());
    this.mid = h('div.mid'); this.box = h('div.scorebox');
    this.hud.append(quit, this.mid, this.box); this.#paintHud();
  }

  #paintHud() {
    const r = this.run; const flow = (n) => h('span.flow', { 'aria-label': `Flow times ${n}` }, Array.from({ length: FLOW_MAX }, (_, i) => h(i < n ? 'i.on' : 'i')), h('span', `×${n}`));
    if (this.mode === 'lap') {
      this.mid.replaceChildren(h('div.pips', { role: 'img', 'aria-label': `Jump ${Math.min(8, r.n + 1)} of 8` }, Array.from({ length: 8 }, (_, i) => { const j = r.jumps[i]; const c = j ? (j.bail ? 'bail' : j.landing) : i === r.n ? 'now' : ''; const e = h('i', j?.bail ? raw(ICONS.close) : null); if (c) e.classList.add(c); if (i === 7 && !j) e.classList.add('money'); return e; })));
    } else if (this.mode === 'chair') {
      this.mid.replaceChildren(h('div.pips', { role: 'img', 'aria-label': `${r.lives} bails left` }, Array.from({ length: 3 }, (_, i) => { const lost = i < r.strikes; const e = h('i', lost ? raw(ICONS.close) : null); e.classList.add(lost ? 'bail' : 'ok'); return e; })), h('small', { style: { fontWeight: 700, fontSize: '15px' } }, `Jump ${r.n + 1}`));
    } else if (this.mode === 'snow') {
      const g = this.game;
      this.mid.replaceChildren(h('div.letters', g.players.map((p, i) => h(`div${g.turn === i ? '.on' : ''}`, { 'aria-label': `${p.name}: ${p.letters ? LETTERS.slice(0, p.letters).split('').join(' ') : 'no letters'}` }, h('em', p.name), [...LETTERS].map((l, k) => h(`i${k < p.letters ? '.hit' : ''}`, h('span', l)))))));
    } else this.mid.replaceChildren();
    if (r) this.box.replaceChildren(this.scoreEl = h('b', num(this.shownTotal ?? r.total)), h('small', flow(r.flow))); else if (this.free) this.box.replaceChildren(h('small', `${Object.keys(this.app.d.tricks).filter(inBook).length} of ${ALL_IDS.length} landed`));
  }

  #hint(text) {
    if (!this.alive) return; if (!this.prompt || this.phase !== 'ready') { this.app.toast(text, 'board'); return; }
    const line = this.prompt.querySelector('span'); const was = line.textContent; fill(line, text); this.#fitLabel(); if (was === line.textContent && !calm()) line.animate([{ opacity: 0.2 }, { opacity: 1 }], 350); // said before: say it again
  }

  // ---- getting ready -----------------------------------------------------

  #stance() { return this.game?.player.stance || this.app.d.stance; }
  get #rider() { return { stance: this.stance, switched: this.switched }; }
  get #keys() { return this.control === 'flick' && hand.now === 'keys'; }
  get #grabs() { const { d } = this.app; return d.grabs && (this.control === 'throw' || d.stats.landed >= GRABS_AFTER); }
  get #storm() { return (this.run || this.game)?.storm ?? 1; }
  get #want() { return this.game?.phase === 'match' ? this.game.target.id : this.free ? this.target : null; }
  get #step() { return this.lesson ? this.plan[Math.min(this.at, this.plan.length - 1)] : null; }

  #next() {
    if (this.game?.player.dog) return this.#dogTurn();
    if (this.handoff && !this.game.players.some((p) => p.dog)) return this.#handOver();
    return this.#ready();
  }

  // A button that goes away takes the keyboard with it: give it back to the board.
  #refocus() { if (!this.el.contains(document.activeElement)) this.surface.focus({ preventScroll: true }); }

  // The board at the top of the run-in, dressed for whoever is up.
  #setOut(phase) {
    const { app } = this; const { stage } = app; this.#weather(); this.news?.remove(); this.news = null; this.phase = phase; this.card = null; this.prompt = null; this.guide = null; this.naming = null; this.stance = this.#stance();
    stage.setStance(this.stance); if (this.game) app.wear(this.game.player.board || app.d.board);
    this.el.classList.remove('on-dog'); this.el.classList.add('deck'); this.surface.style.cursor = phase === 'ready' ? '' : 'default'; stage.switched = this.switched; stage.deck(); this.#paintHud();
  }

  // The weather only turns between two shots.
  #weather() { this.app.weather((this.run || this.game)?.weather ?? 0); }

  /** Something has changed for the jumps to come. The label over the next one says it too, and takes the place of this. */
  #tell(text) { this.after(1500, () => { this.app.sound.play('close'); this.news = this.app.toast(text, 'flake'); }); }

  #ready() {
    this.#setOut('ready'); const want = this.#want; const o = this.#rider;
    this.#askFor(); this.prompt = this.#card(want, o);
    this.layer.replaceChildren(this.#stanceChip(), this.prompt); this.#refocus(); this.layout();
    this.input.arm({ ...o, grabs: this.#grabs, aim: want ? parseId(want) : null, storm: this.#storm });
    if (want) this.#showOff(want);
  }

  // What to do now, in the words of whatever is in use: a finger, a mouse or the keys.
  #card(want, o) {
    this.spoke = hand.now; const [title, line] = this.#words(want, o);
    return h('div.prompt', h('b', title), h('span', line), raw(this.control === 'throw' ? THROW_AID : this.#keys ? keyIcon(want ? keysFor(want, o).keys : undefined) : strokeIcon(want && strokeFor(want, o))));
  }

  // Act the trick out over the jump and draw the swipe for it.
  #showOff(id) {
    this.guide?.remove(); this.guide = null; if (!id) { this.app.stage.demo(null); return; }
    const t = parseId(id); const o = this.#rider; if (!calm()) this.app.stage.demo(idealPath(t, o), { loop: 0.95 + 0.22 * (t.flips + t.spin / 360) });
    const s = this.control === 'flick' && strokeFor(id, o); if (s) { this.guide = new Guide(this.layer, s); this.guide.place(this.map, this.app.rig); }
  }

  #askFor() { this.ask.replaceChildren(...[this.#askLine()].filter(Boolean)); }

  #askLine() {
    const want = this.#want; const r = this.run; const chip = (...kids) => h('div.chip', kids);
    if (this.lesson && want) return chip(raw(SIGNS[rating(want)]), h('span', `${this.plan.length > 1 ? `${this.at + 1} of ${this.plan.length}: ` : 'First jump: '}${trickName(want)}`));
    if (this.free && want) {
      const b = h('button.chip.hit', { 'aria-label': `Practicing ${trickName(want)}. Tap for another trick.` }, raw(SIGNS[rating(want)]), h('span', trickName(want, false)), icon('next', 17));
      b.addEventListener('click', (e) => { if (this.phase !== 'ready') return; this.skipped.push(want); this.guided = true; this.target = nextTrick(this.app.d.tricks, this.skipped.slice(-12)); this.#ready(); if (!e.detail) this.ask.querySelector('button')?.focus(); });
      return b;
    }
    const marks = this.#storm < 1 && [h('br'), this.control === 'throw' ? 'Every catch has to be flatter' : `Landing marks down to ${Math.round(100 * this.#storm)}%`];
    if (this.game && want) return chip(raw(SIGNS[rating(want)]), h('span', `Match it: ${trickName(want)}`, marks));
    if (this.game && marks) return chip(icon('flake', 20), h('span', 'A missed set is a letter too', marks));
    const them = this.rival?.jumps[r?.n]; const theirs = them && `${this.rival.name || 'They'}: ${them.bail ? 'bailed here' : `${trickName(them.id, them.switched)}, ${num(them.points)}`}`;
    if (r?.money) return chip(icon('flake', 20), h('span', theirs ? [`Money booter: points ×${MONEY_MULT}`, h('br'), theirs] : `Last jump: the money booter. Points ×${MONEY_MULT}.`));
    if (r?.closed) return chip(raw(SIGNS[r.closed === 'black' ? 'double' : r.closed]), h('span', marks ? ['Double blacks only, in a storm', marks] : { green: 'Green trails are closed', blue: 'Green and blue trails are closed', black: 'Only double blacks are open' }[r.closed]));
    return theirs ? chip(h('span', theirs)) : null;
  }

  #words(want, o) {
    const thrown = this.control === 'throw'; const me = this.game?.player.name === 'You'; const step = this.#step; const n = this.run?.n || 0;
    const keys = this.#keys; const mouse = hand.now === 'mouse'; const how = want && (thrown ? howTo : keys ? howToKey : howToFlick)(want, o);
    if (step?.title) return [(keys && step.keys) || step.title, keys ? how : mouse && step.mouse ? step.mouse(keysFor(want, o).keys[0]) : step.line];
    if (want) return [!this.game ? 'How to do it' : me ? 'Your turn' : `${this.game.player.name}, your turn`, how];
    if (this.game) return [me ? 'Set a trick' : `${this.game.player.name}: set a trick`, 'Anything you land, they have to match.'];
    if (thrown) return ['Throw it', !n ? 'Hold it flat, screen up. Low and spinny beats high.' : n > 1 && this.app.d.grabs && !Object.values(this.app.d.tricks).some((t) => t.grabs?.length) ? 'Catch it with a finger on an edge of the glass and you get a grab.' : 'Whenever you are ready. A new trick each time builds flow.'];
    if (n === 2 && this.#grabs && !Object.values(this.app.d.tricks).some((t) => t.grabs?.length)) return ['Try a grab', { touch: 'Land with your finger on one of the names round the edge.', mouse: 'Click one of the names round the edge as you land.', keys: 'Land with one of the keys round the edge instead of space.' }[hand.now]];
    if (n === 4 && !Object.keys(this.app.d.tricks).some((id) => { const t = parseId(id); return t?.flips && t.spin; })) return ['Flip and turn', keys ? 'Press an arrow together with A or D. Hold for more flips, land later for more turn.' : 'Swipe over a foot. Harder makes more flips, a later tap more turn.'];
    if (keys) return ['Pick your trick', n > 1 ? 'Arrows flip it, A and D spin it. New tricks build flow.' : 'Arrows flip it, A and D spin it. Hold for more, let go to send it, then land with space.'];
    return ['Swipe the board', n > 1 ? 'Middle flips it, ends spin it. New tricks build flow.' : mouse ? 'Through the middle flips it, across an end spins it. Or use the arrow keys, A and D, and land with space.' : 'Through the middle flips it. Across an end spins it.'];
  }

  #stanceChip() {
    if (!this.switched && this.control !== 'throw') return h('span');
    const label = this.switched ? 'Switch' : this.stance === 'goofy' ? 'Goofy' : 'Regular';
    // Only a label: it sits where fingers grip the phone, and the picture finds the right way up by itself.
    return h(`div.stance-chip${this.switched ? '' : '.off'}`, { title: this.switched ? 'Riding tail first' : 'Your stance' }, label);
  }

  // The stroke so far, and the trick it would be.
  #drag(points) {
    const { rig } = this.app; const now = points[points.length - 1].t; const p = points.filter((q) => now - q.t < 0.22);
    if (!this.tr) { this.layer.insertAdjacentHTML('beforeend', `<svg class="trace" viewBox="0 0 ${rig.w} ${rig.h}" aria-hidden="true"><path fill="none" stroke="#ffc22e" stroke-width="11" stroke-linecap="round" stroke-linejoin="round" opacity=".95"/></svg>`); this.tr = this.layer.lastElementChild; }
    this.tr.firstElementChild.setAttribute('d', `M${p.map((q) => `${q.px.toFixed(1)} ${q.py.toFixed(1)}`).join('L')}`);
    const f = this.input.read(points); if (f) this.#name(promise(f, this.#rider));
  }

  #name(id) { if (id === this.naming) return; this.naming = id; this.ask.replaceChildren(h('div.chip.live', raw(SIGNS[rating(id)]), h('span', trickName(id)))); }

  #undrag() { this.tr?.remove(); this.tr = null; this.naming = null; if (this.phase === 'ready') { this.#askFor(); if (this.#want) this.#showOff(this.#want); } }

  // In a lesson only the right swipe takes off, so a first jump cannot go wrong before it starts.
  #allow(f) { const fault = this.lesson && swipeFault(f, this.target, { ...this.#rider, keys: this.#keys }); if (fault) this.#hint(fault); return !fault; }

  #sway(s) { const g = 9.81; const k = this.switched ? -1 : 1; this.app.stage.tilt = [Math.max(-1, Math.min(1, (s.a[0] / g) * 1.6 * k)), Math.max(-1, Math.min(1, (s.a[1] / g) * 1.2 * k))]; }

  // ---- in the air --------------------------------------------------------

  #launch(f) {
    const { app } = this; this.#clear(); this.phase = 'air'; this.#showOff(null); app.sound.play('launch', f?.power ?? 0.5); app.haptics.play('tap');
    if (!f) { this.after(2600, () => { if (this.phase === 'air') this.#ready(); }); return; } // a real throw: nobody is looking at the screen
    const want = this.#want; this.flight = f; this.prompt = null; this.tr = null; this.half = 0; this.el.classList.remove('deck'); app.stage.air(0.24);
    this.gauge = new Gauge(f, { storm: this.input.storm, aim: want && parseId(want), only: !!this.lesson });
    if (f.steps && !this.lesson) this.gauge.say(FLIPS[f.flips].replace(/^./, (c) => c.toUpperCase())); // over a foot this is what the strength of a swipe decides
    this.ask.replaceChildren(); this.layer.replaceChildren(this.#grabs ? grabLabels(app.rig, this.#rider, this.#keys) : '', this.gauge.el); this.#refocus(); this.layout();
  }

  frame() {
    if (this.control !== 'flick') return;
    if (this.phase === 'ready') { // a key held down says how far it goes by now, and a change from mouse to keys changes the words
      const f = this.input.charge; if (f) this.#name(reachOf(f, this.#rider)); else if (this.prompt && this.spoke !== hand.now && !this.input.points) { const card = this.#card(this.#want, this.#rider); this.prompt.replaceWith(card); this.prompt = card; this.#fitLabel(); }
    }
    if (this.phase !== 'air') return;
    const f = this.flight; const t = Math.min(this.input.aloft, f.T + LATE); const u = Math.min(t, f.T);
    this.app.stage.setAir(flightAt(f, u), Math.max(0, heightAt(f, u)), this.gauge.near(t)); this.gauge.set(t);
    const half = Math.floor((Math.abs(f.flip || f.spin) * t) / 180); if (half > this.half) { this.half = half; this.app.sound.play('spin', f.power); }
    if (this.lesson) this.#help(t); this.input.tick();
  }

  // Time slows down on the mark, so there is a moment to see what the tap is for.
  #help(t) {
    const [m] = this.gauge.marks; if (!m) return; const to = m.t - t; const on = Math.abs(to) < m.fine * 0.95;
    this.input.slow(on ? this.#step.slow : to > 0 && to < 0.3 ? 0.55 : 1); this.gauge.say(on ? 'Tap now' : to > 0 ? 'Tap when it comes round level' : '', on ? 'now' : '');
  }

  #land(jump) {
    const { app } = this; this.jump = jump; this.#clear();
    if (this.control === 'throw') {
      // Nothing counts as a new throw until this one is scored: a dropped phone bounces more than once.
      this.input.disarm(); app.haptics.play('tap');
      // The phone itself has turned round: keep the poster the right way up for the player.
      this.switched = jump.res.endsSwitched; app.turnRound(this.switched); this.#replay(jump); return;
    }
    this.phase = 'verdict'; this.landedAt = performance.now(); const what = jump.bail ? 'bail' : jump.landing;
    this.gauge.stop(jump.dropped ? this.flight.T + LATE : jump.t, what, (BAILS[jump.bail] || LANDINGS[jump.landing]).name, timing(jump));
    app.stage.touchdown(what); app.sound.play(what); app.haptics.play(what);
    this.after(HOLD * 1000, () => this.#replay(jump));
  }

  // ---- the poster --------------------------------------------------------

  #replay(jump) {
    this.#showPoster(this.#lines(this.input.settle(jump)), jump.path, { bail: !!jump.bail, switched: jump.opts.switched });
    this.#then(() => { const done = this.input.settle(jump); this.#reveal({ id: jump.res.id, landing: done.landing, bail: done.bail || null, grab: done.grab, switched: jump.opts.switched, res: jump.res }); });
  }

  /** What follows once the poster has filled up, or when a touch asks for it. */
  #then(f) { this.pending = f; this.after(REPLAY[this.control] * 1000, f); }

  #hurry() {
    if (this.phase === 'verdict') { this.#clear(); this.#replay(this.jump); }
    if (this.phase === 'poster') { this.#clear(); this.app.stage.hurry(); this.pending(); }
  }

  #showPoster(lines, path, o) {
    const { app } = this; const time = REPLAY[this.control]; this.phase = 'poster'; this.prompt = null; this.tr = null; this.guide = null;
    this.el.classList.remove('deck'); this.ask.replaceChildren();
    this.card = { el: h('div.poster'), lines, extra: null }; this.layer.replaceChildren(this.card.el, calm() ? '' : h('div.flash'));
    this.#setCard(lines); app.stage.poster(path, { ...o, duration: calm() ? 0.01 : time });
    const n = app.stage.ghosts.length; for (let i = 0; i <= n && !calm(); i++) this.after((i / (n + 1)) * time * 1000, () => app.sound.play('shutter'));
  }

  #lines(j) {
    if (j.bail) return [{ text: BAILS[j.bail].name, cap: 92, cls: 'accent' }];
    const p = nameParts(j.res?.id ?? j.id, j.opts?.switched ?? j.switched);
    return [{ text: p.pre, cap: 43 }, { text: p.big, cap: 116 }, { text: p.post, cap: 60 }, { text: j.grab ? GRABS[j.grab].name : '', cap: 42, cls: 'accent' }];
  }

  // Set the type, then give the flight everything above it.
  #setCard(lines) { this.card.lines = lines; this.card.key = lines.map((l) => l.text).join('|'); this.#placePoster(); }

  #placePoster() {
    const { rig, stage } = this.app; const c = this.card; if (!c) return; const wide = rig.el.dataset.shape === 'wide'; const short = rig.h < 700; const big = rig.el.dataset.big === 'yes';
    const width = wide ? Math.min(big ? 860 : 640, rig.w * 0.5) : Math.min(rig.w - 36, 560); const k = wide ? Math.min(big ? 1.5 : 1.15, Math.max(0.62, rig.h / 860)) : (short ? 0.80 : 1) * Math.min(1.25, Math.max(0.85, width / 354));
    const L = lockup(c.lines.map((l) => ({ ...l, cap: l.cap * k })), width);
    c.el.replaceChildren(...[L.el, c.extra].filter(Boolean));
    // Room for the score, the dog if he has something to say, and the line at the foot.
    const dog = this.game?.players.some((p) => p.dog); const said = c.extra?.querySelector('.dogsays') ? c.extra.offsetHeight + 62 : 0; const below = Math.max(said, wide ? (dog ? 162 : big ? 132 : 104) : short ? (dog ? 160 : 118) : dog ? 174 : 158); const top = Math.round(rig.h - rig.inset[2] - below - L.height);
    Object.assign(c.el.style, { left: '0', right: '0', width: 'auto', top: `${top}px`, padding: `0 ${(rig.w - width) / 2}px` });
    c.width = width; const roof = (wide ? 14 : short ? 58 : 84) + rig.inset[0]; stage.setFrame({ x: 0, y: roof, w: rig.w, h: top - roof + 5 }); this.#placeStamps();
  }

  /** The type lands, the score is counted, and the mode decides what is next. */
  #reveal(j) {
    const { app } = this; const c = this.card; const lines = this.#lines(j); if (lines.map((l) => l.text).join('|') !== c.key) this.#setCard(lines);
    const isDog = !!this.game?.player.dog; const flicked = this.control === 'flick' && !isDog; const what = j.bail ? 'bail' : j.landing;
    app.sound.play('slam'); if (!flicked) { app.sound.play(what); app.haptics.play(what); } // a flicked landing was heard at the tap
    c.el.classList.add('go');
    const t = parseId(j.id) || {}; const log = isDog ? {} : app.store.log(j, { rotation: (t.spin || 0) + 360 * (t.flips || 0), flips: t.flips || 0 }); const isNew = !!log.fresh && inBook(j.id);
    if (flicked) this.switched = j.bail ? false : j.res.endsSwitched;
    const out = this.run ? this.#scoreRun(j) : this.game ? this.#scoreSnow(j) : this.#scoreFree(j, isNew); this.over = out.over;
    c.extra = h('div.after', out.nodes); c.el.append(c.extra); if (out.says) this.#dogSays(...out.says);
    if (out.stamp) this.#stamp(...out.stamp, flicked && !out.shut ? timing(this.jump) : '');
    if (isNew) { this.fresh++; app.store.earn(NEW_TRICK); app.store.save(); app.sound.play('new'); this.after(420, () => app.sound.play('flakes')); this.#stamp('New trick', 'gold', [icon('flake', 15), `+${NEW_TRICK} flakes`], 1); }
    if (!isDog) app.event({ type: 'jump', jump: { ...j, shut: out.shut }, fresh: isNew, flowNext: this.run?.flow });
    if (this.free) this.#paintHud();
    // Riding backwards needs a word the first time.
    let hold = out.hold || (flicked ? 5200 : 3600); if (!this.game && !j.bail && this.switched && !app.d.seen.switch) { app.d.seen.switch = true; app.store.save(); hold = 6500; this.#dogSays(flicked ? 'You landed tail first. That is riding switch, and it pays 20% more.' : 'I turned the picture round, because you are riding switch now. It pays 20% more.', 'stoked'); }
    this.phase = 'shown'; this.shownAt = performance.now(); if (!j.bail) this.layer.append(this.#shareButton({ ...j, points: out.points ?? basePoints(j.id) }));
    if (!out.over && this.control === 'throw' && !(this.game && (this.game.player.dog || this.handoff))) { const want = this.#want; this.input.arm({ stance: this.#stance(), switched: this.switched, grabs: this.#grabs, aim: want && parseId(want), storm: this.#storm }); } else if (this.control === 'flick' && !out.over) this.input.rest(); else this.input.disarm();
    if (this.control === 'flick') this.after(700, () => { if (this.phase === 'shown') this.layer.append(h('div.hintline', out.over ? (this.lesson ? 'Tap to go on' : 'Tap for the results') : this.lesson ? (out.again ? 'Tap to try that again' : 'Tap for the next one') : `${this.#keys ? 'Tap' : 'Tap or swipe'} ${isDog ? 'for your turn' : 'to ride on'}`)); });
    this.hold = hold; this.#wait();
  }

  // The poster closes by itself after a while, except in a lesson on the screen.
  #wait() { if (!this.lesson || this.control === 'throw') this.auto = this.after(this.hold, () => this.#advance()); }

  #advance() { if (this.phase !== 'shown') return; if (this.asking || this.app.sheet) { this.auto = this.after(1500, () => this.#advance()); return; } this.#clear(); if (this.over) this.#finish(); else this.#next(); }

  #shareButton(jump) {
    const path = this.game?.player.dog ? null : { path: this.jump?.path, switched: jump.switched }; const { card } = this; let busy = false;
    // The game waits until the poster is sent, and then as long again as it would have.
    const share = async () => { if (busy) return; busy = true; clearTimeout(this.auto); this.timers.delete(this.auto); try { await sharePoster(this.app, { jump, path }); } finally { busy = false; if (this.alive && this.card === card && this.phase === 'shown') this.#wait(); } };
    return h('button.round.share.hit', { 'aria-label': 'Share this poster', onclick: share }, raw(ICONS.share));
  }

  /** small: a second line, like the date on a rubber stamp. */
  #stamp(text, tone = '', small = '', right = 0) {
    const s = h(`div.stamp.go${tone ? `.${tone}` : ''}`, { style: { '--r': `${right ? 5 : -7}deg` } }, text, small && h('small', small));
    this.card.stamps = [...(this.card.stamps || []), { s, right }]; this.layer.append(s); this.#placeStamps(); this.app.sound.play('stamp');
  }

  // Off the type and off the boards: over the jump at the left, and in the far corner of the sky.
  #placeStamps() {
    const { rig } = this.app; const wide = rig.el.dataset.shape === 'wide'; const top = parseFloat(this.card.el.style.top); const edge = wide ? (rig.w - this.card.width) / 2 - 34 : 15;
    for (const { s, right } of this.card.stamps || []) Object.assign(s.style, { [right ? 'right' : 'left']: `${edge}px`, top: `${right ? (wide ? top - 98 : rig.inset[0] + 66) : top - s.offsetHeight - 10}px` });
  }

  // His room is kept from the start, so the poster stays put when he speaks up.
  #dogSays(text, mood = 'still', wait = 0) { const el = h('div.dogsays', raw(dogHeadSVG({ mood })), h('div.bubble.left', text)); if (wait) { el.classList.add('wait'); this.after(wait, () => el.classList.remove('wait')); } this.card.extra.append(el); this.#placePoster(); }

  // ---- rules of each mode ------------------------------------------------

  #tip(j) { return `${this.control === 'flick' && !this.jump.dropped ? `${timing(this.jump)}. ` : ''}${BAILS[j.bail].tip}`; }

  #scoreFree(j, isNew) {
    const want = this.target; const o = { stance: this.stance, switched: j.switched, keys: this.#keys }; const hit = !j.bail && j.id === want; const flicked = this.control === 'flick'; let over = false; let again = false; let note;
    if (flicked) note = `${j.bail ? `${this.#tip(j)} ` : ''}${coachFlick(this.jump, want, o)}`;
    else note = j.bail ? `${BAILS[j.bail].tip} ${j.id !== want ? coach(j.res, want, o) : ''}` : hit && isNew ? 'That is the one.' : coach(j.res, want, o);
    if (this.lesson) {
      this.tries++; if (!flicked && !j.bail && !hit) note = `That was a ${trickName(j.id, j.switched)}. Not the plan, but it counts.`;
      // Nobody gets stuck in a lesson: after three goes, any landing will do.
      if (hit || (!j.bail && (!flicked || this.tries >= 3))) { this.at++; this.tries = 0; } else again = true; over = this.at >= this.plan.length; if (!over) this.target = this.plan[this.at].id;
    } else if (hit && this.guided) this.target = nextTrick(this.app.d.tricks, this.skipped.slice(-12));
    return { nodes: [h('p.note', note)], stamp: j.bail ? null : [LANDINGS[j.landing].name, j.landing === 'stomped' ? '' : 'ink'], over, again };
  }

  #scoreRun(j) {
    const { app, run } = this; const was = run.total; const top = run.best?.points || 0; const o = run.add(j); const chair = this.mode === 'chair'; const sign = raw(SIGNS[rating(j.id)]); const bails = run.over ? 'The lift is closed.' : `${plural(run.lives, 'bail')} left.`;
    if (o.points > top) this.bestPath = { path: this.jump.path, switched: o.switched }; this.shownTotal = was; this.#paintHud(); this.shownTotal = null;
    countUp(this.scoreEl, was, o.total, 650, (k) => app.sound.play('count', k));
    if (o.landing === 'stomped' && !o.shut) this.after(120, () => app.sound.play(o.points >= 2000 ? 'cowbells' : 'cowbell'));
    const pts = h('div.pts', '0'); countUp(pts, 0, o.points, 480); let nodes;
    if (o.shut) nodes = [h('p.note.signed', sign, h('span', `${{ green: 'Green', blue: 'Blue', black: 'Black' }[rating(j.id)]} trail, closed. That cost a bail: ${run.over ? 'the lift is closed.' : `${run.lives} left.`}`))];
    else if (j.bail) nodes = [h('p.note', `${this.#tip(j)} ${chair ? bails : 'Your flow is gone.'}`)];
    else nodes = [h('div.tally', pts, h('ul', { 'aria-label': 'Multipliers' }, h('li', sign, 'Base ', h('b', num(basePoints(j.id)))), o.parts.map((p) => h('li', `${p.label} `, h('b', `×${p.mult}`)))))];
    if (o.justClosed) this.#tell({ green: 'Storm is coming in. Green trails are closed.', blue: 'Blue trails are closed.', black: 'Black trails are closed. Double blacks only.' }[o.justClosed]);
    return { nodes, points: o.points, stamp: o.shut ? ['Trail closed', 'ink'] : j.bail ? null : [LANDINGS[j.landing].name, j.landing === 'stomped' ? '' : 'ink'], over: o.over, shut: o.shut, hold: o.over ? 4200 : 0 };
  }

  #scoreSnow(j) {
    const g = this.game; const me = g.turn; const isDog = g.player.dog; const o = g.play(j); const [p, q] = [g.players[me], g.players[1 - me]]; const dogI = g.players.findIndex((x) => x.dog);
    const Who = (x) => (x.dog ? 'The dog' : x.name); const T = trickName(j.id); const S = g.players[g.setter];
    const takes = o.letter && `${Who(p)} ${p.name === 'You' ? 'take' : 'takes'} ${o.letter === 'W' ? 'a' : 'an'} ${o.letter}.`;
    const text = { set: `${Who(q)} ${q.name === 'You' ? 'have' : 'has'} to match it.`, 'missed-set': `No trick set. ${q.name === 'You' ? 'Your' : `${Who(q)}’s`} turn to set.`, 'too-easy': 'A straight air does not count here.', used: `${T} has been done. Pick a new one next time.`, matched: `Matched. ${Who(S)} ${S.name === 'You' ? 'set' : 'sets'} the next one.`, letter: takes }[o.kind];
    if (o.stormy && !o.over) this.#tell('Storm is coming in. A missed set costs a letter now.');
    if (o.letter) { this.app.sound.play('letter'); } else if (o.kind === 'matched' || o.kind === 'set') this.after(150, () => this.app.sound.play('cowbell'));
    this.#paintHud(); this.handoff = g.turn !== me; if (g.turn !== me && this.control === 'flick') this.switched = false;
    const says = dogI >= 0 && [dogLine(o, dogI), o.letter ? (me === dogI ? 'wince' : 'stoked') : o.kind === 'missed-set' && me === dogI ? 'wince' : 'still', 650];
    return { nodes: [h('p.note', o.letter && o.kind !== 'letter' ? `${text} ${takes}` : text)], says, stamp: o.letter ? [o.letter] : o.kind === 'matched' ? ['Matched', 'ink'] : o.kind === 'set' ? ['Set', 'ink'] : null, over: o.over, hold: isDog ? 3600 : 0 };
  }

  // A card over the waiting board, before anybody jumps. The tap that closed the last poster must not go on to a button here.
  #waitFor(title, text, ...buttons) {
    this.#setOut('wait'); this.handoff = false; this.app.shownAt = performance.now(); this.input.disarm(); this.ask.replaceChildren(); this.layer.replaceChildren(h('div.card.mid.hit', h('h2', title), h('p', text), h('div.stack', buttons))); this.layout(); buttons[0].focus({ preventScroll: true });
  }

  #welcome() { this.#waitFor('Your first Park Lap', 'Eight jumps, any trick you like. Doing the same one again pays less each time. A new one builds your flow, and flow multiplies everything.', h('button.btn.red', { onclick: () => this.#ready() }, 'Ride it'), h('button.btn.quiet', { onclick: () => this.app.show(Home, { hello: true }) }, 'Look around first')); }

  #handOver() { const g = this.game; this.#waitFor(this.app.touch ? `Pass it to ${g.player.name}` : `${g.player.name}, you are up`, g.phase === 'match' ? `Match the ${trickName(g.target.id)} or take a letter.` : 'Set any trick you like.', h('button.btn.red', { onclick: () => this.#ready() }, `I am ${g.player.name}`)); }

  #dogTurn() {
    const { app } = this; const g = this.game; this.phase = 'dog'; this.handoff = false; this.#weather(); if (this.control === 'flick') { this.switched = false; this.input.watch(); } else this.input.disarm(); app.stage.switched = false; this.#paintHud();
    const j = dogThrow(g, this.level, { form: app.d.stats.dogForm[this.level] }); const t = parseId(j.id);
    let path = idealPath(t, { stance: 'regular', steps: 140 }); if (j.bail) path = path.slice(0, Math.round(path.length * (j.bail === 'scorpion' && t.flips ? 0.60 : 0.86)));
    path = withRates(path, 0.9); app.stage.setStance('regular'); app.wear('bernard'); this.el.classList.add('on-dog');
    const jump = { ...j, bail: j.bail || null, grab: null, switched: false, res: { id: j.id, endsSwitched: false }, opts: { switched: false } }; this.jump = { ...jump, path };
    this.#showPoster(this.#lines(jump), path, { bail: !!j.bail, switched: false }); this.#then(() => this.#reveal(jump));
  }

  // ---- the end -----------------------------------------------------------

  #finish() {
    const { app } = this; const { stats } = app.d;
    if (this.lesson) return this.lesson.next();
    if (this.game) {
      const g = this.game; const dog = g.players.some((p) => p.dog); const beat = dog && !g.players[g.winner].dog; if (beat) stats.dogWins[this.level]++; if (dog) stats.dogForm[this.level] = formAfter(this.level, stats.dogForm[this.level], beat); stats.runs++; app.event({ type: 'snow', beatDog: beat });
      return app.show(SnowResult, { game: g, level: this.level, again: () => app.play({ mode: 'snow', players: g.players.map(({ letters, ...p }) => p).reverse(), level: this.level }) });
    }
    const r = this.run; const best = app.store.best(this.control, this.mode, r.total); stats.runs++; app.store.earn(r.flakes);
    const b = r.best; if (b && (!app.d.topTrick || b.points > app.d.topTrick.points)) app.d.topTrick = { id: b.id, points: b.points, grab: b.grab, switched: b.switched };
    app.event({ type: 'run', mode: this.mode, total: r.total, jumps: r.n });
    return app.show(Results, { run: r, best, mode: this.mode, control: this.control, rival: this.rival, path: this.bestPath, fresh: this.fresh });
  }
}
