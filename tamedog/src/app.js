// The shell: one stage, one screen at a time, and the things they all share.

import { h, raw } from './ui/dom.js';
import { ICONS } from './ui/icons.js';
import { dayKey, feedPass, passFor } from './game/quests.js';
import { designById } from './scene/designs.js';
import { SKIES } from './scene/world.js';
import { coarse } from './platform/rig.js';

export class App {
  constructor({ rig, stage, store, sound, haptics, motion, ui, host = {} }) {
    Object.assign(this, { rig, stage, store, sound, haptics, motion, ui, host });
    this.toasts = h('div.toasts', { role: 'status', 'aria-live': 'polite' });
    ui.append(this.toasts);
    this.screen = null; this.busy = false;
    store.on(() => this.sync());
    this.sync(); this.theme();
    // First touch wakes the sound; every button ticks.
    window.addEventListener('pointerdown', () => { this.sound.wake(); this.sound.wind(this.store.data.sound && !this.quietAir); }, { capture: true });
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
    this.stage.setSky(sky); this.wear(board); this.stage.setStance(stance);
    const p = SKIES[sky] || SKIES.bluebird; const s = this.rig.el.style;
    s.setProperty('--ink', p.ink); s.setProperty('--paper', p.paper); s.setProperty('--shade', p.snow[1]); s.setProperty('--cast', p.snow[2]); s.setProperty('--deep', p.sky[0]); s.setProperty('--behind', p.sky[1]);
    document.body.style.background = p.sky[0];
    document.querySelector('meta[name=theme-color]')?.setAttribute('content', p.sky[0]);
  }

  wear(id) { const b = this.d.stats.bails; this.stage.setDesign(designById(id).id, id === 'cracked' ? { wear: b > 100 ? 3 : b > 50 ? 2 : 1 } : {}); }

  // ---- screens -----------------------------------------------------------

  /** make: (app) => { el, layout?, frame?, leave?, back? } */
  show(make, ...args) {
    const old = this.screen;
    old?.leave?.(); old?.el.remove();
    this.quietAir = false; this.keepAwake(false);
    this.rig.setFlip(false); this.stage.switched = false; this.stage.hidden = false;
    this.screen = null;
    const s = make(this, ...args);
    this.screen = s;
    this.ui.insertBefore(s.el, this.toasts);
    s.enter?.(); this.layout();
    // Send keyboard and screen-reader focus to the new screen, quietly.
    const t = s.el.querySelector('[data-focus]') || s.el; if (t === s.el) t.tabIndex = -1; t.focus({ preventScroll: true });
    return s;
  }

  /** Start a mode. iPhones only hand over the sensors from a tap, so ask here. */
  async play(opts) {
    if (this.control === 'throw' && this.motion.status !== 'live') {
      if (this.starting) return; this.starting = true;
      const ok = await this.motion.start(); this.starting = false;
      if (!ok) this.toast('No motion sensor, so you are flicking for now.', 'dials');
    }
    this.show(this.Play, opts);
  }

  layout() { this.stage.resize(this.rig.w, this.rig.h); this.screen?.layout?.(); }

  toast(text, icon = 'ticket') { const t = h('div.toast', raw(ICONS[icon]), h('span', text)); this.toasts.append(t); setTimeout(() => t.remove(), 3450); while (this.toasts.children.length > 3) this.toasts.firstChild.remove(); }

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
      const dt = this.last ? Math.min(0.05, (t - this.last) / 1000) : 0.016; this.last = t;
      this.step(dt);
    };
    requestAnimationFrame(tick);
  }

  step(dt) { this.screen?.frame?.(dt); if (!this.stage.hidden) { this.stage.update(dt); this.stage.render(); } }
}
