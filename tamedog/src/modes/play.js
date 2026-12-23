// Playing: wait for a throw, show it as a poster, keep the score, repeat.
// One controller runs Free Ride, Park Lap, Last Chair and S.N.O.W.

import { h, raw, num, countUp, holdable, calm } from '../ui/dom.js';
import { ICONS, SIGNS } from '../ui/icons.js';
import { lockup } from '../ui/type.js';
import { dogHeadSVG } from '../ui/dog.js';
import { ALL_IDS, BAILS, GRABS, LANDINGS, basePoints, coach, howTo, inBook, nameParts, parseId, rating, trickName, grabSpots } from '../core/tricks.js';
import { idealPath, withRates } from '../core/sim.js';
import { FLOW_MAX, Run } from '../game/rules.js';
import { LETTERS, Snow, dogLine, dogThrow } from '../game/snow.js';
import { ThrowInput } from '../input/throw.js';
import { FlickInput, LATE, flightAt, heightAt, howToFlick, levels, strokeFor } from '../input/flick.js';
import { Results, SnowResult } from '../ui/results.js';
import { Home } from '../ui/home.js';

const REPLAY = 0.95;
const FLICK_AID = '<svg class="aid" viewBox="0 0 54 54" aria-hidden="true"><rect x="19" y="3" width="16" height="48" rx="8" fill="none" stroke="currentColor" stroke-width="2.600"/><path d="M9 30C15 14 32 10 45 17" fill="none" stroke="#ffc22e" stroke-width="4" stroke-linecap="round"/><path d="M38 9.500 46.500 17.500 36.500 23" fill="none" stroke="#ffc22e" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const THROW_AID = '<svg class="aid" viewBox="0 0 54 54" aria-hidden="true"><path d="M8 45c6 5 32 5 38 0" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"/><rect x="21" y="19" width="12" height="22" rx="3" transform="rotate(24 27 30)" fill="none" stroke="currentColor" stroke-width="2.600"/><path d="M13 27C11 13 24 4 36 9" fill="none" stroke="#ffc22e" stroke-width="4" stroke-linecap="round"/><path d="M30 3.500 37.500 9.500 31 16.500" fill="none" stroke="#ffc22e" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/></svg>';

/** The easiest trick in the book this player has not landed yet. */
export function nextTrick(tricks, skip = []) {
  const left = ALL_IDS.filter((id) => !tricks[id]?.n && !skip.includes(id));
  const worth = (id) => (id === 'air' ? 300 : basePoints(id)); // a plain hop is no way to start
  return left.sort((a, b) => worth(a) - worth(b))[0] || ALL_IDS[Math.floor(Math.random() * ALL_IDS.length)];
}

export function Play(app, opts = {}) { return new Controller(app, opts); }

class Controller {
  constructor(app, { mode = 'lap', target = null, players = null, level = null, rival = null, lesson = null } = {}) {
    Object.assign(this, { app, mode, target, level, rival, lesson });
    this.control = app.control;
    this.switched = false; this.phase = 'ready'; this.timers = new Set(); this.alive = true;
    this.run = mode === 'lap' || mode === 'chair' ? new Run(mode, { control: this.control }) : null;
    this.game = mode === 'snow' ? new Snow(players) : null;
    this.free = mode === 'free'; this.skipped = [];
    if (this.free && !target) { this.target = lesson ? (this.control === 'throw' ? 'spin-bs-180' : 'back1') : nextTrick(app.d.tricks); this.guided = !lesson; }

    this.surface = h('div.hit', { style: { position: 'absolute', inset: '0', touchAction: 'none' }, role: 'application', 'aria-label': this.control === 'throw' ? 'Throw your phone to do a trick' : 'Arrow keys flip the board, A and D spin it. Hold for power, let go to send it, then press space to land.', tabindex: '0', 'data-focus': true });
    this.hud = h('div.hud'); this.ask = h('div.ask'); this.layer = h('div');
    this.el = h('div.screen.pass-through.play', this.surface, this.layer, this.ask, this.hud);
    this.#buildHud();

    const on = { touch: () => { this.#showOff(null); app.stage.nudge(-0.5); app.sound.play('grip'); }, drag: (p) => this.#trace(p), weak: () => { this.#trace(null); this.#hint('Swipe harder, right across the board.'); }, launch: (f) => this.#launch(f), land: (j) => this.#land(j), hand: () => this.#hint('That one never left your hand. Let go of it!'), regrip: () => app.turnRound(!app.rig.flip) };
    if (this.control === 'throw') this.input = new ThrowInput({ rig: app.rig, on }); else this.input = new FlickInput({ rig: app.rig, surface: this.surface, on });
    this.surface.addEventListener('pointerdown', () => { if (this.phase === 'shown' && performance.now() - this.shownAt > 380) this.#advance(); });
    this.surface.addEventListener('keydown', (e) => { if (this.phase === 'shown' && (e.key === ' ' || e.key === 'Enter') && performance.now() - this.shownAt > 380) { e.preventDefault(); this.#advance(); } });
  }

  // ---- screen life -------------------------------------------------------

  enter() { this.app.quietAir = false; this.app.keepAwake(true); this.app.rig.setLocked(this.control === 'throw'); if (this.control === 'throw') this.switched = this.app.rig.flip; this.stance = this.#stance(); this.#next(); }

  leave() {
    this.alive = false; this.timers.forEach(clearTimeout); this.input.close();
    this.app.rig.setLocked(false); this.app.theme();
  }

  /** Motion samples, while throwing. */
  sample(s) { if (this.control !== 'throw') return; this.input.feed(s); this.#sway(s); }

  /** In the middle of a throw: do not judge which way up the phone is. */
  busy() { return this.control === 'throw' && this.input.detector.state !== 'held'; }

  /** The phone has been turned round in the player's hand. */
  turned(on) { if (this.control === 'throw') this.#setSwitch(on); }

  pause() { if (this.phase === 'air' && this.control === 'flick') { this.input.disarm(); this.#ready(); } }

  after(ms, f) { const id = setTimeout(() => { this.timers.delete(id); if (this.alive) f(); }, ms); this.timers.add(id); return id; }

  #quit() { this.app.show(Home); }

  layout() {
    const { rig, stage } = this.app; const wide = rig.el.dataset.shape === 'wide';
    this.wide = wide; const top = 62 + rig.inset[0];
    // A swipe across the nose needs room above the board.
    if (this.phase === 'ready' || (this.phase === 'air' && this.control === 'throw')) { const foot = this.prompt ? this.prompt.offsetHeight + 34 + rig.inset[2] : 30; const ask = this.ask.childElementCount ? (this.guide && this.stroke.off > 0.3 ? 82 : 52) : 0; stage.setFrame({ x: 0, y: top + ask, w: rig.w, h: Math.max(200, rig.h - top - ask - foot) }); this.spot = stage.deckSpot(); this.input.centre = this.spot; this.#placeGuide(); } else if (this.phase === 'air') stage.setFrame({ x: 0, y: 0, w: rig.w, h: rig.h - 60 });
    else if (this.card) this.#placePoster();
  }

  // ---- heads-up display --------------------------------------------------

  #buildHud() {
    const quit = h('button.round.quit', { 'aria-label': this.control === 'throw' ? 'Leave. Press and hold.' : 'Leave', 'data-hush': true }, raw(ICONS.close));
    quit.classList.add('hit');
    if (this.control === 'throw') { holdable(quit, 750, () => this.#quit()); quit.addEventListener('click', () => this.#hint('Hold the ✕ to leave.')); } else quit.addEventListener('click', () => this.#quit());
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

  #hint(text) { if (!this.alive) return; if (this.prompt && this.phase === 'ready') { this.prompt.querySelector('span').textContent = text; } else this.app.toast(text, 'board'); }

  // ---- getting ready -----------------------------------------------------

  #stance() { return this.game ? this.game.player.stance || this.app.d.stance : this.app.d.stance; }

  #next() {
    if (this.game && this.game.player.dog) return this.#dogTurn();
    if (this.game && this.handoff && !this.game.players.some((p) => p.dog)) return this.#handOver();
    return this.#ready();
  }

  #want() { return this.game?.phase === 'match' ? this.game.target.id : this.free ? this.target : null; }

  #ready() {
    const { app } = this; this.phase = 'ready'; this.card = null; this.stance = this.#stance();
    app.stage.setStance(this.stance);
    if (this.game) app.wear(this.game.player.board || app.d.board);
    this.el.classList.remove('on-sky', 'on-dog'); this.el.classList.add('deck');
    app.stage.switched = this.switched; app.stage.deck();
    const want = this.#want(); const o = { stance: this.stance, switched: this.switched };
    this.ask.replaceChildren(...[this.#askLine(want)].filter(Boolean));
    const [title, line] = this.#words(want, o);
    this.prompt = h('div.prompt', h('b', title), h('span', line), raw(this.control === 'throw' ? THROW_AID : FLICK_AID));
    this.layer.replaceChildren(this.#stanceChip(), this.#zones(), this.prompt);
    this.#paintHud(); this.layout();
    this.input.arm({ ...o, grabs: app.d.grabs, aim: want ? parseId(want) : null });
    if (want) this.#showOff(want, o);
  }

  // Act the trick out on the deck and draw the swipe for it.
  #showOff(id, o) {
    if (!id) { this.app.stage.demo?.(null); this.guide?.remove(); this.guide = null; return; }
    const t = parseId(id); if (!calm()) this.app.stage.demo(idealPath(t, o), { loop: 0.95 + 0.22 * (t.flips + t.spin / 360) });
    const s = this.control === 'flick' && strokeFor(id, o); if (!s) return;
    this.stroke = s; this.layer.insertAdjacentHTML('afterbegin', '<svg class="guide" aria-hidden="true"><path class="lane"/><path class="run" pathLength="100"/><path class="tip"/></svg>'); this.guide = this.layer.firstElementChild; this.layout();
  }

  #placeGuide() {
    if (!this.guide || !this.spot) return; const { rig } = this.app; const { from, to, off, way } = this.stroke; const k = this.input.size; const p = ([x, y]) => [this.spot.x + x * k, this.spot.y - y * k];
    const [a, b] = [p(from), p(to)]; const [dx, dy] = [b[0] - a[0], b[1] - a[1]]; const L = Math.hypot(dx, dy); const [ux, uy] = [dx / L, dy / L];
    // Strokes across the end of the board follow the turn a little.
    const bow = off > 0.3 ? 0.16 * L * (way === 'left' ? 1 : -1) : 0; const m = [(a[0] + b[0]) / 2 - uy * -bow, (a[1] + b[1]) / 2 + ux * -bow * -1]; const d = `M${a.map(Math.round)}Q${m.map(Math.round)} ${b.map(Math.round)}`;
    const [tx, ty] = [b[0] - m[0], b[1] - m[1]]; const tl = Math.hypot(tx, ty) || 1; const [vx, vy] = [tx / tl, ty / tl]; const w = 17;
    this.guide.setAttribute('viewBox', `0 0 ${rig.w} ${rig.h}`); this.guide.children[0].setAttribute('d', d); this.guide.children[1].setAttribute('d', d);
    this.guide.children[2].setAttribute('d', `M${b[0] - vx * w - vy * w} ${b[1] - vy * w + vx * w}L${b[0]} ${b[1]}L${b[0] - vx * w + vy * w} ${b[1] - vy * w - vx * w}`);
  }

  #askLine(want) {
    if (this.free && want) {
      const b = h('button.chip.hit', { 'aria-label': `Practising ${trickName(want)}. Tap for another trick.` }, raw(SIGNS[rating(want)]), h('span', trickName(want, false)), raw(ICONS.next.replace('<svg', '<svg width="17" height="17"')));
      b.addEventListener('click', (e) => { e.stopPropagation(); if (this.phase !== 'ready') return; this.skipped.push(want); this.guided = true; this.target = nextTrick(this.app.d.tricks, this.skipped.slice(-12)); this.#ready(); if (!e.detail) this.ask.querySelector('button')?.focus(); });
      return this.lesson ? h('div.chip', h('span', 'First jump: '), raw(SIGNS[rating(want)]), h('span', trickName(want))) : b;
    }
    if (this.game && want) return h('div.chip', raw(SIGNS[rating(want)]), h('span', `Match it: ${trickName(want)}`));
    const r = this.run;
    const them = this.rival?.jumps[r?.n]; const theirs = them && `${this.rival.name || 'They'}: ${them.bail ? 'bailed here' : `${trickName(them.id, them.switched)}, ${num(them.points)}`}`;
    if (r?.money) return h('div.chip', raw(ICONS.flake.replace('<svg', '<svg width="20" height="20"')), h('span', theirs ? ['Money booter: double points', h('br'), theirs] : 'Last jump: the money booter. Double points.'));
    if (r?.closed) return h('div.chip', raw(SIGNS[r.closed]), h('span', { green: 'Green trails are closed', blue: 'Green and blue trails are closed', black: 'Only double blacks are open' }[r.closed]));
    return theirs ? h('div.chip', h('span', theirs)) : null;
  }

  #words(want, o) {
    const thr = this.control === 'throw'; const me = this.game?.player.name === 'You';
    if (want) return [!this.game ? 'How to do it' : me ? 'Your turn' : `${this.game.player.name}, your turn`, thr ? howTo(want, o) : howToFlick(want, o)];
    if (this.game) return [me ? 'Set a trick' : `${this.game.player.name}: set a trick`, 'Anything you land, they have to match.'];
    const n = this.run?.n || 0;
    if (thr) return ['Throw it', !n ? 'Hold it flat, screen up. Low and spinny beats high.' : n > 1 && this.app.d.grabs && !Object.values(this.app.d.tricks).some((t) => t.grabs?.length) ? 'Catch it with a finger on an edge of the glass and you get a grab.' : 'Whenever you are ready. A new trick each time builds flow.'];
    return ['Swipe the board', n > 1 ? 'Middle flips it, ends spin it. New tricks build flow.' : 'Through the middle flips it. Across an end spins it.'];
  }

  #stanceChip() {
    if (!this.switched && this.control !== 'throw') return h('span');
    const label = this.switched ? 'Switch' : this.stance === 'goofy' ? 'Goofy' : 'Regular';
    // Only a label: it sits where fingers grip the phone, and the picture finds the right way up by itself.
    return h(`div.stance-chip${this.switched ? '' : '.off'}`, { title: this.switched ? 'Riding tail first' : 'Your stance' }, label);
  }

  #setSwitch(on) { this.switched = on; this.input.switched = on; if (this.phase === 'ready') this.#ready(); }

  // Names of the grab spots, at the edges of the glass.
  #zones() {
    if (!this.app.d.grabs || this.phase === 'ready') return h('span');
    const names = { nose: 'Nose', tail: 'Tail', mute: 'Mute', indy: 'Indy', melon: 'Melon', stale: 'Stale' };
    const at = ([x, y]) => (x ? { [x < 0 ? 'left' : 'right']: '10px', top: y > 0 ? '34%' : '60%' } : { left: '50%', transform: 'translateX(-50%)', [y > 0 ? 'top' : 'bottom']: y > 0 ? '13%' : 'max(17%, 114px)' }); // clear of the timing bar on short phones
    return h('div.zones', { 'aria-hidden': 'true' }, Object.entries(grabSpots({ stance: this.stance, switched: this.switched })).map(([id, p]) => h('span', { style: at(p), 'data-grab': id }, names[id])));
  }

  #trace(points) {
    if (!points) { this.tr?.remove(); this.tr = null; return; }
    const { rig } = this.app; const { x: cx, y: cy } = this.input.middle;
    if (!this.tr) { this.layer.insertAdjacentHTML('beforeend', `<svg class="trace" viewBox="0 0 ${rig.w} ${rig.h}" aria-hidden="true"><path fill="none" stroke="#ffc22e" stroke-width="11" stroke-linecap="round" stroke-linejoin="round" opacity=".95"/></svg>`); this.tr = this.layer.lastElementChild; }
    const now = points[points.length - 1].t; const p = points.filter((q) => now - q.t < 0.22);
    this.tr.firstElementChild.setAttribute('d', `M${p.map((q) => `${(cx + q.x).toFixed(1)} ${(cy - q.y).toFixed(1)}`).join('L')}`);
  }

  #sway(s) { const g = 9.81; const k = this.switched ? -1 : 1; this.app.stage.tilt = [Math.max(-1, Math.min(1, (s.a[0] / g) * 1.6 * k)), Math.max(-1, Math.min(1, (s.a[1] / g) * 1.2 * k))]; }

  // ---- in the air --------------------------------------------------------

  #launch(f) {
    const { app } = this; this.timers.forEach(clearTimeout); this.timers.clear();
    this.phase = 'air'; this.#showOff(null); app.sound.play('launch', f?.power ?? 0.5); app.haptics.play('tap');
    if (!f) { this.after(2600, () => { if (this.phase === 'air') this.#ready(); }); return; } // a real throw: nobody is looking at the screen
    this.flight = f; this.prompt = null; this.el.classList.remove('deck'); this.el.classList.add('on-sky');
    app.stage.air(0.24); this.gauge = this.#gauge(f);
    this.ask.replaceChildren(); this.layer.replaceChildren(this.#zones(), this.gauge.el); this.tr = null;
    this.layout(); this.half = 0;
  }

  #gauge(f) {
    const end = f.T + LATE; const pct = (t) => `${(100 * t) / end}%`; const rate = Math.max(Math.abs(f.flip), Math.abs(f.spin)) || 200; const hot = 20 / rate; const ok = 38 / rate;
    const lv = levels(f).filter((l) => l.t < f.T); const want = this.#want() ? parseId(this.#want()) : null; const wantDeg = want ? want.spin + 360 * want.flips : null;
    const bar = h('div.bar', h('div.snow', { style: { width: pct(LATE) } }), lv.map((l) => h('div.win', { style: { left: pct(l.t - ok), width: pct(ok * 2) } })), lv.map((l) => h('div.hot', { style: { left: pct(l.t - hot), width: pct(hot * 2) } })));
    const needle = h('div.needle'); const name = (l) => (f.spin === 0 && f.flip ? ['', 'Flip', 'Double', 'Triple'][l.flips] : l.deg ? String(l.deg) : 'Land');
    // Thin the labels out when a fast spin packs them together.
    const gap = lv.length > 1 ? lv[1].t - lv[0].t : 1; const every = gap / end < 0.13 ? 2 : 1;
    const ticks = h('ol', lv.map((l, i) => { const show = l.deg === wantDeg || (i % every === every - 1); return h('li', { style: { left: pct(l.t) } }, show ? name(l) : ''); }));
    const el = h('div.gauge', { 'aria-hidden': 'true' }, bar, needle, ticks);
    return { el, set: (t) => { needle.style.transform = `translateX(${Math.min(1, t / end) * bar.clientWidth}px)`; [...ticks.children].forEach((li, i) => li.classList.toggle('gone', t > lv[i].t + ok)); } };
  }

  frame() {
    if (this.phase !== 'air' || this.control !== 'flick') return;
    const f = this.flight; const t = Math.min(this.input.aloft, f.T + LATE);
    this.app.stage.setAir(flightAt(f, Math.min(t, f.T)), Math.max(0, heightAt(f, Math.min(t, f.T)))); this.gauge.set(t);
    const half = Math.floor((Math.abs(f.flip || f.spin) * t) / 180); if (half > this.half) { this.half = half; this.app.sound.play('spin', f.power); }
    this.input.tick();
  }

  // ---- the poster --------------------------------------------------------

  #land(jump) {
    const { app } = this; this.phase = 'poster'; this.jump = jump; this.timers.forEach(clearTimeout); this.timers.clear();
    app.haptics.play('tap');
    // Nothing counts as a new throw until this one is scored: a dropped phone bounces more than once.
    if (this.control === 'throw') this.input.disarm();
    // The phone itself has turned round: keep the poster the right way up for the player.
    if (this.control === 'throw') { this.switched = jump.res.endsSwitched; app.turnRound(this.switched); }
    this.#showPoster(this.#lines(this.input.settle(jump)), jump.path, { bail: !!jump.bail, switched: jump.opts.switched });
    this.after(REPLAY * 1000, () => { const done = this.input.settle(jump); this.#reveal({ id: jump.res.id, landing: done.landing, bail: done.bail || null, grab: done.grab, switched: jump.opts.switched, res: jump.res }); });
  }

  #showPoster(lines, path, o) {
    const { app } = this; this.prompt = null; this.tr = null;
    this.el.classList.remove('deck'); this.el.classList.add('on-sky'); this.ask.replaceChildren();
    this.card = { el: h('div.poster'), lines, extra: null }; this.layer.replaceChildren(this.card.el, calm() ? '' : h('div.flash'));
    this.#setCard(lines); app.stage.poster(path, { ...o, duration: calm() ? 0.01 : REPLAY });
    const n = app.stage.ghosts.length; for (let i = 0; i <= n && !calm(); i++) this.after((i / (n + 1)) * REPLAY * 1000, () => app.sound.play('shutter'));
  }

  #lines(j) {
    if (j.bail) return [{ text: BAILS[j.bail].name, cap: 92, cls: 'accent' }];
    const p = nameParts(j.res?.id ?? j.id, j.opts?.switched ?? j.switched);
    return [{ text: p.pre, cap: 43 }, { text: p.big, cap: 116 }, { text: p.post, cap: 60 }, { text: j.grab ? GRABS[j.grab].name : '', cap: 42, cls: 'accent' }];
  }

  // Set the type, then give the flight everything above it.
  #setCard(lines) { this.card.lines = lines; this.card.key = lines.map((l) => l.text).join('|'); this.#placePoster(); }

  #placePoster() {
    const { rig, stage } = this.app; const c = this.card; if (!c) return; const wide = rig.el.dataset.shape === 'wide'; const short = rig.h < 700;
    const width = wide ? Math.min(640, rig.w * 0.5) : Math.min(rig.w - 36, 560); const k = wide ? Math.min(1.15, Math.max(0.62, rig.h / 860)) : (short ? 0.80 : 1) * Math.min(1.25, Math.max(0.85, width / 354));
    const L = lockup(c.lines.map((l) => ({ ...l, cap: l.cap * k })), width);
    c.el.replaceChildren(...[L.el, c.extra].filter(Boolean));
    const below = wide ? 104 : !short ? 158 : this.game?.players.some((p) => p.dog) ? 148 : 112; const top = Math.round(rig.h - rig.inset[2] - below - L.height);
    Object.assign(c.el.style, { left: '0', right: '0', width: 'auto', top: `${top}px`, padding: `0 ${(rig.w - width) / 2}px` });
    c.width = width; stage.setFrame({ x: 0, y: (wide ? 14 : 52) + rig.inset[0], w: rig.w, h: top - (wide ? 14 : 52) - rig.inset[0] + 5 });
  }

  /** The type lands, the score is counted, and the mode decides what is next. */
  #reveal(j) {
    const { app } = this; const c = this.card; const lines = this.#lines(j); if (lines.map((l) => l.text).join('|') !== c.key) this.#setCard(lines);
    app.sound.play('slam'); app.sound.play(j.bail ? 'bail' : j.landing); app.haptics.play(j.bail ? 'bail' : j.landing);
    c.el.classList.add('go');
    const t = parseId(j.id) || {}; const isDog = this.game?.player.dog;
    const log = isDog ? {} : app.store.log(j, { rotation: (t.spin || 0) + 360 * (t.flips || 0), flips: t.flips || 0 });
    if (this.control === 'flick' && !isDog) this.switched = j.bail ? false : j.res.endsSwitched;
    const out = this.run ? this.#scoreRun(j, log) : this.game ? this.#scoreSnow(j) : this.#scoreFree(j, log);
    c.extra = h('div.after', out.nodes); c.el.append(c.extra);
    if (out.stamp) this.#stamp(...out.stamp);
    if (log.fresh && inBook(j.id)) { app.sound.play('new'); app.store.earn(25); app.store.save(); if (out.stamp?.[0] !== 'New trick') this.#stamp('New trick', 'gold', 1); }
    if (!isDog) app.event({ type: 'jump', jump: { ...j, shut: out.shut }, fresh: log.fresh && inBook(j.id), flowNext: this.run?.flow });
    this.phase = 'shown'; this.shownAt = performance.now(); this.over = out.over;
    if (!out.over && this.control === 'throw' && !(this.game && (this.game.player.dog || this.handoff))) { const want = this.#want(); this.input.arm({ stance: this.#stance(), switched: this.switched, grabs: app.d.grabs, aim: want && parseId(want) }); } else this.input.disarm();
    if (this.control === 'flick') this.after(900, () => { if (this.phase === 'shown') this.layer.append(h('div.hintline', out.over ? 'Tap for the results' : 'Tap to ride on')); });
    this.after(out.hold || (this.control === 'flick' ? 5200 : 3600), () => { if (this.phase === 'shown') this.#advance(); });
  }

  #advance() { this.timers.forEach(clearTimeout); this.timers.clear(); if (this.over) return this.#finish(); return this.#next(); }

  #stamp(text, tone = '', i = 0) {
    const s = h(`div.stamp.go${tone ? `.${tone}` : ''}`, { style: { '--r': `${i ? 5 : -7}deg` } }, text); const { rig } = this.app;
    const wide = rig.el.dataset.shape === 'wide'; Object.assign(s.style, { [i ? 'right' : 'left']: wide ? `calc(50% - ${this.card.width / 2 + 34}px)` : '15px', top: i ? '-98px' : wide ? '-44px' : '-52px' });
    this.card.el.append(s); this.app.sound.play('stamp');
  }

  // ---- rules of each mode ------------------------------------------------

  #scoreFree(j, log) {
    const want = this.target; const o = { stance: this.stance, switched: j.switched }; const hit = !j.bail && j.id === want; let note;
    if (j.bail) note = `${BAILS[j.bail].tip} ${j.res.id !== want && want ? coach(j.res, want, o) : ''}`; else if (want) note = hit && !log.fresh ? coach(j.res, want, o) : hit ? 'That is the one.' : coach(j.res, want, o);
    if (hit && this.guided && !this.lesson) this.target = nextTrick(this.app.d.tricks, this.skipped.slice(-12));
    if (this.lesson && !j.bail && !hit) note = `That was a ${trickName(j.id, j.switched)}. Not the plan, but it counts.`;
    return { nodes: [h('p.note', note)], stamp: hit ? [log.fresh ? 'New trick' : LANDINGS[j.landing].name, log.fresh ? 'gold' : ''] : j.bail ? null : [LANDINGS[j.landing].name, 'ink'], over: !!this.lesson && !j.bail };
  }

  #scoreRun(j) {
    const { app, run } = this; const was = run.total; const top = run.best?.points || 0; const o = run.add(j);
    if (o.points > top) this.bestPath = { path: this.jump.path, switched: o.switched }; this.shownTotal = was; this.#paintHud(); this.shownTotal = null;
    countUp(this.scoreEl, was, o.total, 650, (k) => app.sound.play('count', k));
    if (o.landing === 'stomped') this.after(120, () => app.sound.play(o.points >= 2000 ? 'cowbells' : 'cowbell'));
    const pts = h('div.pts', '0'); countUp(pts, 0, o.points, 480);
    let nodes;
    if (o.shut) nodes = [h('p.note', `That trail is closed. Only ${{ blue: 'blue squares or harder', black: 'black diamonds or harder', double: 'double blacks' }[{ green: 'blue', blue: 'black', black: 'double' }[run.closed]] || 'harder tricks'} count now.`)];
    else if (j.bail) nodes = [h('p.note', `${BAILS[j.bail].tip} ${this.mode === 'chair' ? (run.over ? 'The lift is closed.' : `${run.lives === 1 ? 'One bail' : `${run.lives} bails`} left.`) : 'Your flow is gone.'}`)];
    else nodes = [h('div.tally', pts, h('ul', { 'aria-label': 'Multipliers' }, h('li', 'Base ', h('b', num(basePoints(j.id)))), o.parts.map((p) => h('li', `${p.label} `, h('b', `×${p.mult}`)))))];
    if (o.justClosed) this.after(1500, () => { app.sound.play('close'); app.toast({ green: 'Storm is coming in. Green trails are closed.', blue: 'Blue trails are closed.', black: 'Black trails are closed. Double blacks only.' }[o.justClosed], 'flake'); });
    return { nodes, stamp: o.shut ? ['Trail closed', 'ink'] : j.bail ? null : [LANDINGS[j.landing].name, j.landing === 'stomped' ? '' : 'ink'], over: o.over, shut: o.shut, hold: o.over ? 3000 : 0 };
  }

  #scoreSnow(j) {
    const g = this.game; const me = g.turn; const isDog = g.player.dog; const o = g.play(j); const name = g.players[me].name; const other = g.players[1 - me].name; const dogI = g.players.findIndex((p) => p.dog);
    const T = trickName(j.id);
    const text = { set: `${other} ${other === 'You' ? 'have' : 'has'} to match it.`, 'missed-set': `No trick set. ${other === 'You' ? 'Your' : `${other}'s`} turn to set.`, 'too-easy': 'A straight air does not count here.', used: `${T} has been done. Pick a new one next time.`, matched: `Matched. ${g.players[g.setter].name === 'You' ? 'You set' : `${g.players[g.setter].name} sets`} the next one.`, letter: `${name} ${name === 'You' ? 'take' : 'takes'} ${o.letter === 'W' ? 'a' : 'an'} ${o.letter}.` }[o.kind];
    if (o.kind === 'letter') { this.app.sound.play('letter'); } else if (o.kind === 'matched' || o.kind === 'set') this.after(150, () => this.app.sound.play('cowbell'));
    this.#paintHud(); this.handoff = g.turn !== me; if (g.turn !== me && this.control === 'flick') this.switched = false;
    const nodes = [h('p.note', text)];
    if (dogI >= 0) { this.after(650, () => this.card?.extra.append(h('div', { style: { display: 'flex', gap: '12px', alignItems: 'center', marginTop: '10px' } }, raw(dogHeadSVG({ mood: o.kind === 'letter' ? (me === dogI ? 'wince' : 'stoked') : o.kind === 'missed-set' && me === dogI ? 'wince' : 'still' }).replace('<svg', '<svg width="58"')), h('div.bubble.left', { style: { position: 'relative', fontSize: '15.5px' } }, dogLine(o, dogI))))); }
    return { nodes, stamp: o.kind === 'letter' ? [o.letter] : o.kind === 'matched' ? ['Matched', 'ink'] : o.kind === 'set' ? ['Set', 'ink'] : null, over: o.over, hold: isDog ? 3600 : 0 };
  }

  #handOver() {
    const g = this.game; this.phase = 'wait'; this.handoff = false; this.input.disarm(); this.el.classList.remove('on-sky'); this.el.classList.add('deck'); this.stance = this.#stance(); this.app.stage.setStance(this.stance); this.app.wear(g.player.board || this.app.d.board); this.app.stage.switched = this.switched; this.app.stage.deck(); this.card = null; this.prompt = null; this.ask.replaceChildren(); this.#paintHud();
    const go = h('button.btn.red.hit', { onclick: () => this.#ready() }, `I am ${g.player.name}`);
    this.layer.replaceChildren(h('div.card.mid.hit', h('h2', `Pass it to ${g.player.name}`), h('p', g.phase === 'match' ? `Match the ${trickName(g.target.id)} or take a letter.` : 'Set any trick you like.'), h('div.stack', go))); go.focus({ preventScroll: true });
  }

  #dogTurn() {
    const { app } = this; const g = this.game; this.phase = 'dog'; this.input.disarm(); this.handoff = false; if (this.control === 'flick') this.switched = false; app.stage.switched = false; this.#paintHud();
    const j = dogThrow(g, this.level); const t = parseId(j.id); const o = { stance: 'regular' };
    let path = idealPath(t, { ...o, steps: 140 }); if (j.bail) path = path.slice(0, Math.round(path.length * (j.bail === 'scorpion' && t.flips ? 0.60 : 0.86)));
    path = withRates(path, 0.9); app.stage.setStance('regular'); app.wear('bernard'); this.el.classList.add('on-dog');
    const jump = { ...j, bail: j.bail || null, grab: null, switched: false, res: { id: j.id, endsSwitched: false }, opts: { switched: false } };
    this.#showPoster(this.#lines(jump), path, { bail: !!j.bail, switched: false }); this.after(REPLAY * 1000, () => this.#reveal(jump));
  }

  // ---- the end -----------------------------------------------------------

  #finish() {
    const { app } = this;
    if (this.lesson) return this.lesson.next();
    if (this.game) { const g = this.game; const w = g.players[g.winner]; const dog = g.players.some((p) => p.dog); const beat = dog && !w.dog; if (beat) app.d.stats.dogWins[this.level]++; app.d.stats.runs++; app.event({ type: 'snow', beatDog: beat }); return app.show(SnowResult, { game: g, level: this.level, again: () => app.play({ mode: 'snow', players: g.players.map(({ letters, ...p }) => p).reverse(), level: this.level }) }); }
    const r = this.run; const best = app.store.best(this.control, this.mode, r.total); app.d.stats.runs++; app.store.earn(r.flakes);
    const b = r.best; if (b && (!app.d.topTrick || b.points > app.d.topTrick.points)) app.d.topTrick = { id: b.id, points: b.points, grab: b.grab, switched: b.switched };
    app.event({ type: 'run', mode: this.mode, total: r.total, jumps: r.n });
    return app.show(Results, { run: r, best, mode: this.mode, control: this.control, rival: this.rival, path: this.bestPath });
  }
}
