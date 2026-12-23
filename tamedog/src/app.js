// The shell: one stage, one screen at a time, and the things they all share.

import { calm, h, raw } from './ui/dom.js';
import { ICONS } from './ui/icons.js';
import { dayKey, feedPass, passFor } from './game/quests.js';
import { designById } from './scene/designs.js';
import { SKIES, stormy } from './scene/world.js';
import { coarse } from './platform/rig.js';
import { Pace } from './platform/pace.js';

const light = (hex) => { const [r, g, b] = [1, 3, 5].map((i) => { const v = parseInt(hex.slice(i, i + 2), 16) / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const contrast = (a, b) => { const [x, y] = [light(a), light(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };

const STEPS = 4; // how many times in a row "back" can be pressed before it leaves the game

/** How battered a board looks. Only the cracked one keeps count. */
export const wearOf = (id, d) => (id === 'cracked' ? { wear: d.stats.bails > 100 ? 3 : d.stats.bails > 50 ? 2 : 1 } : {});

export class App {
  constructor({ rig, stage, store, sound, haptics, motion, ui, install, host = {} }) {
    Object.assign(this, { rig, stage, store, sound, haptics, motion, ui, install, host });
    this.toasts = h('div.toasts', { role: 'status', 'aria-live': 'polite' });
    ui.append(this.toasts);
    this.screen = null; this.busy = false; this.sheet = null;
    install.onChange = (done) => { if (done) this.toast(this.touch ? 'Tamedog is on your home screen.' : 'Tamedog is installed.', 'check'); this.screen?.installable?.(); };
    // iPhones have no back button, and there the extra steps would only switch on a swipe that gets in the way of flicking.
    this.trail = !host.embedded && !install.apple; this.tapped = false; this.homeward = 0;
    if (this.trail) {
      this.level = history.state?.open || 0; history.replaceState({ open: this.level }, ''); window.addEventListener('popstate', () => this.#stepped());
      for (const n of ['pointerup', 'keydown']) window.addEventListener(n, (e) => { if (e.key === 'Escape') return; this.tapped = true; setTimeout(() => this.markTrail(1)); }, { capture: true });
    }
    store.on(() => this.sync());
    motion.onSample = (s) => { this.#keepUpright(s); this.screen?.sample?.(s); };
    this.sync(); this.theme();
    this.pace = new Pace((share) => { stage.sharp = share; stage.resize(rig.w, rig.h); });
    // First touch wakes the sound; every button ticks.
    window.addEventListener('pointerdown', () => { this.sound.wake(); this.sound.wind(this.store.data.sound && !this.quietAir); }, { capture: true });
    // A screen only answers presses that began on it, and not in its first moment: the
    // tap that closed the last one must not go through to a button on this one.
    ui.addEventListener('pointerdown', (e) => { this.pressAt = performance.now(); this.pressBy = e.pointerType; }, { capture: true });
    ui.addEventListener('click', (e) => { if (!e.detail) return; if (this.pressAt < this.shownAt || (this.pressBy === 'touch' && performance.now() - this.shownAt < 350)) { e.stopImmediatePropagation(); e.preventDefault(); } }, { capture: true });
    ui.addEventListener('click', (e) => { const b = e.target.closest('button'); if (b && !b.dataset.hush) this.sound.play(b.classList.contains('round') ? 'back' : 'tap'); });
    window.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse') { const p = rig.local(e); stage.tilt = [(p.x / rig.w) * 2 - 1, 1 - (p.y / rig.h) * 2]; } });
    rig.onLayout = () => this.layout();
    document.addEventListener('visibilitychange', () => { if (document.hidden) { this.sound.wind(false); this.screen?.pause?.(); } else { this.last = 0; if (this.awake) this.keepAwake(true); } });
  }

  get d() { return this.store.data; }
  /** How this player rides: throwing, unless there is no sensor to throw with. */
  get control() { return this.d.control === 'throw' && !['denied', 'none'].includes(this.motion.status) ? 'throw' : 'flick'; }
  get touch() { return coarse(); }

  sync() { this.sound.on = this.d.sound; if (!this.d.sound) this.sound.wind(false); this.haptics.on = this.d.haptics; }

  /** Dress the stage and the interface in the player's board, stance and sky. */
  theme({ sky = this.d.sky, board = this.d.board, stance = this.d.stance } = {}) {
    this.stage.setSky(sky); this.wear(board); this.stage.setStance(stance); this.weather(0);
    document.body.style.background = SKIES[this.stage.skyId].sky[0];
    document.querySelector('meta[name=theme-color]')?.setAttribute('content', SKIES[this.stage.skyId].sky[0]);
  }

  /** How bad the weather is, 0 to 1: in the picture, and in everything painted to match it. */
  weather(bad) {
    this.stage.world.weather(bad, calm()); this.sound.gale(bad); const p = stormy(SKIES[this.stage.skyId], bad); const s = this.rig.el.style;
    s.setProperty('--ink', p.ink); s.setProperty('--paper', p.paper); s.setProperty('--shade', p.snow[1]); s.setProperty('--cast', p.snow[2]); s.setProperty('--deep', p.sky[0]); s.setProperty('--behind', p.sky[1]);
    const pale = contrast(p.paper, p.sky[1]) < contrast(p.ink, p.sky[1]); s.setProperty('--hud', pale ? p.ink : p.paper); s.setProperty('--lit', pale ? '#d93721' : '#ffc22e'); // pale skies need dark lettering
  }

  /** On a wide screen: the space to the right of a panel, for the 3D scene. y and h are shares of the height. */
  beside(panel, y = 0, h = 0.96) { const x = panel.offsetLeft + panel.offsetWidth + 18; return { x, y: this.rig.h * y, w: this.rig.w - x - 8, h: this.rig.h * h }; }

  wear(id) { this.stage.setDesign(designById(id).id, wearOf(id, this.d)); }

  // ---- screens -----------------------------------------------------------

  /** make: (app) => { el, layout?, frame?, leave?, back?, front?, steps? }. front: the way out of here is out of the game. */
  show(make, ...args) {
    const old = this.screen;
    old?.leave?.(); old?.el.remove();
    this.quietAir = false; this.keepAwake(false);
    if (this.control !== 'throw' || this.motion.status !== 'live') this.rig.setFlip(false);
    this.stage.switched = false; this.stage.hidden = false;
    this.screen = null; this.sheet = null;
    const s = make(this, ...args);
    this.screen = s; this.shownAt = performance.now();
    this.ui.insertBefore(s.el, this.toasts);
    s.enter?.(); this.rig.layout(); this.markTrail(); // measured afresh: a home-screen app can start before iOS knows its size
    // Send keyboard and screen-reader focus to the new screen, quietly, unless it has put it on a button itself.
    if (s.el.contains(document.activeElement)) return s; const t = s.el.querySelector('[data-focus]') || s.el; if (t === s.el) t.tabIndex = -1; t.focus({ preventScroll: true });
    return s;
  }

  /**
   * A thrown half turn leaves the phone back to front in the player's hand, so
   * the picture turns round with it. Nobody reads a screen that tilts away from
   * them, so a lasting tilt tells us if we ever have it the wrong way up.
   */
  turnRound(on) { this.wrong = 0; if (on === this.rig.flip) return; this.rig.setFlip(on); this.screen?.turned?.(on); }

  #keepUpright(s) {
    const dt = Math.min(0.05, Math.max(0, s.t - (this.sampleT || s.t))); this.sampleT = s.t;
    if (this.control !== 'throw' || this.screen?.busy?.()) { this.wrong = 0; return; }
    const g = Math.hypot(...s.a); const calm = Math.abs(g - 9.81) < 1.6 && Math.hypot(...s.w) < 1.5 && s.a[2] > 1;
    const lean = (s.a[1] / (g || 1)) * (this.rig.flip ? -1 : 1);
    this.wrong = calm && lean < -0.2 ? (this.wrong || 0) + dt : 0;
    if (this.wrong > 0.7) this.turnRound(!this.rig.flip);
  }

  /** Start a mode. iPhones only hand over the sensors from a tap, so ask here. */
  async play(opts) {
    if ((opts.control || this.control) === 'throw' && this.motion.status !== 'live') {
      if (this.starting) return; this.starting = true; // the question may sit there for a while
      const ok = await this.motion.start(); this.starting = false;
      if (this.motion.status === 'tap') { this.toast('Tap once more to allow motion.', 'dials'); return; }
      if (!ok) { this.toast('No motion sensor, so you are flicking for now.', 'dials'); opts = { ...opts, control: 'flick' }; }
    }
    this.show(this.Play, opts);
  }

  layout() { this.stage.resize(this.rig.w, this.rig.h); this.screen?.layout?.(); }

  toast(text, icon = 'ticket') { const t = h('div.toast', raw(ICONS[icon]), h('span', text)); this.toasts.append(t); setTimeout(() => t.remove(), 3450); while (this.toasts.children.length > 3) this.toasts.firstChild.remove(); return t; }

  // ---- the back button ---------------------------------------------------
  //
  // Android has one and so do browsers, and it must not drop anybody out of the
  // game half way through a run. While something is open that "back" should
  // close, the history holds a few steps more for it to use up. Browsers pass
  // over steps that no tap has paid for, so none can be added in answer to
  // "back" itself: every tap puts one by instead, up to STEPS.

  /** Keep those steps in line with what is on screen. extra: a tap has just paid for one more. */
  markTrail(extra = 0) {
    if (!this.trail || performance.now() < this.homeward) return;
    if (this.screen?.front && !this.sheet) { if (this.level) { this.homeward = performance.now() + 500; history.go(-this.level); } return; }
    if (!this.tapped) return; const want = Math.min(STEPS, Math.max(this.screen?.steps || 1, this.level + extra));
    while (this.level < want) history.pushState({ open: ++this.level }, '');
  }

  #stepped() {
    const was = this.level; const now = history.state?.open; this.level = now || 0;
    if (now === undefined) history.replaceState({ open: 0 }, ''); // a link to this page with something else after the #: no step back
    else if (!now && performance.now() < this.homeward) this.homeward = 0; // our own way home
    else if (now < was) { this.tapped = false; this.back(); }
    this.markTrail();
  }

  /** Do what the screen's own way out does. */
  back() {
    const s = this.screen; if (this.sheet) { this.sheet.close(); return; } if (s?.back) { s.back(); return; }
    [...(s?.el.querySelectorAll('button') || [])].reverse().find((b) => /^(Back|Not now)\b/.test(b.getAttribute('aria-label') || b.textContent))?.click();
  }

  // ---- the day pass ------------------------------------------------------

  get pass() { const p = passFor(this.d.pass, dayKey()); if (p !== this.d.pass) { this.d.pass = p; this.store.save(); } return p; }

  /** Tell the pass something happened. */
  event(e) {
    const done = feedPass(this.pass, e);
    done.forEach((q, i) => { this.store.earn(q.flakes); setTimeout(() => { this.sound.play('punch'); this.toast(q.id === 'all' ? `Full Day Pass! ${q.flakes} flakes.` : `Punched: ${q.text}. ${q.flakes} flakes.`); }, 700 + i * 900); });
    if (done.some((q) => q.id === 'all')) this.d.passes++;
    this.store.save();
    return done;
  }

  async keepAwake(on) {
    this.awake = on;
    try { if (on && !this.lock) { this.lock = await navigator.wakeLock?.request('screen'); this.lock?.addEventListener('release', () => { this.lock = null; }); if (!this.awake) this.lock?.release(); } else if (!on) { this.lock?.release(); this.lock = null; } } catch { this.lock = null; }
  }

  // ---- the clock ---------------------------------------------------------

  start() {
    const tick = (t) => {
      requestAnimationFrame(tick);
      if (document.hidden) return;
      const real = this.last ? (t - this.last) / 1000 : 0.016; const dt = Math.min(0.05, real); this.last = t;
      if (!this.stage.hidden) this.pace.frame(real);
      this.step(dt);
    };
    requestAnimationFrame(tick);
  }

  step(dt) { this.screen?.frame?.(dt); if (!this.stage.hidden) { this.stage.update(dt); this.stage.render(); } }
}
