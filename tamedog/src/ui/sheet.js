// A card over the screen that is up, with a way out for every kind of player: a
// button, a tap beside it, Escape, and the back button.

import { h } from './dom.js';

export function sheet(app, label, ...kids) {
  app.sheet?.close(); const was = document.activeElement;
  const el = h('div.over.hit', h('div.scrim', { onclick: () => me.close() }), h('div.card.mid', { role: 'dialog', 'aria-modal': 'true', 'aria-label': label }, kids));
  const me = { el, onclose: null, close() { if (app.sheet !== me) return; app.sheet = null; el.remove(); app.markTrail(); me.onclose?.(); if (was?.isConnected) was.focus({ preventScroll: true }); } };
  el.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); me.close(); } });
  app.sheet = me; app.screen.el.append(el); app.markTrail();
  (el.querySelector('[data-focus]') || el.querySelector('.stack button'))?.focus({ preventScroll: true });
  return me;
}
