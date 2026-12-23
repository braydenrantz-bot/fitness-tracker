// Small helpers for building the interface.

import { coarse } from '../platform/rig.js';

const SVG = /^\s*<svg/;

/** What the player is using right now: touch, mouse or keys. */
export const hand = { keys: false, get now() { return coarse() ? 'touch' : this.keys ? 'keys' : 'mouse'; } };
if (typeof window !== 'undefined') {
  window.addEventListener('pointerdown', () => { hand.keys = false; }, { capture: true });
  window.addEventListener('keydown', (e) => { if (e.key !== 'Escape' && !e.metaKey && !e.ctrlKey && !e.altKey) hand.keys = true; }, { capture: true });
}

// On a computer there is nothing to tap, so every sentence says what to do instead.
const WORDS = { mouse: { Tap: 'Click', tap: 'click', Tapped: 'Clicked', tapped: 'clicked' }, keys: { Tap: 'Press space', tap: 'press space', Tapped: 'Pressed', tapped: 'pressed' } };
const spoken = (s) => { const w = WORDS[hand.now]; return w ? s.replace(/\b[Tt]ap(ped)?\b/g, (x) => w[x]) : s; };

/** h('button.sign', { onclick, 'aria-label': 'x' }, 'text', child, [more]) */
export function h(spec, props, ...kids) {
  const [tag, ...cls] = spec.split('.');
  const el = document.createElement(tag || 'div');
  if (cls.length) el.className = cls.join(' ');
  if (props && (props.nodeType || props instanceof Raw || typeof props !== 'object' || Array.isArray(props))) { kids.unshift(props); props = null; }
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'style') Object.entries(v).forEach(([a, b]) => (a.startsWith('--') ? el.style.setProperty(a, b) : (el.style[a] = b)));
    else if (k === 'class') el.className += ` ${v}`;
    else el.setAttribute(k, v === true ? '' : v);
  }
  add(el, kids);
  return el;
}

function add(el, kids) {
  for (const k of kids.flat(3)) {
    if (k == null || k === false) continue;
    // Only our own drawings are ever inserted as markup; everything else is text.
    if (k instanceof Raw) el.insertAdjacentHTML('beforeend', k.s); else el.append(k.nodeType ? k : spoken(String(k)));
  }
}

/** Replace everything inside an element. */
export function fill(el, ...kids) { el.replaceChildren(); add(el, kids); return el; }

class Raw { constructor(s) { if (!SVG.test(s)) throw new Error('raw() takes drawings only'); this.s = s; } }
/** Wrap one of our own SVG strings for h(). */
export const raw = (s) => new Raw(s);

export const num = (n) => Math.round(n).toLocaleString('en-US');
export const plural = (n, one, many = `${one}s`) => `${num(n)} ${n === 1 ? one : many}`;
export const wait = (ms) => new Promise((r) => setTimeout(r, ms));
/** Repaint part of a screen without dropping the keyboard focus that was in it. */
export function repaint(root, paint) {
  const label = (b) => b.getAttribute('aria-label') || b.textContent; const was = root.contains(document.activeElement) && document.activeElement.matches('button') ? label(document.activeElement) : null;
  paint(); if (was === null || root.contains(document.activeElement)) return;
  const all = [...root.querySelectorAll('button:not([disabled])')]; (all.find((b) => label(b) === was) || root.querySelector('[data-focus]') || all[0])?.focus({ preventScroll: true });
}

export const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Roll a number up to its value. */
export function countUp(el, from, to, ms = 600, onStep) {
  if (calm() || from === to) { el.textContent = num(to); return; }
  const t0 = performance.now(); let last = -1;
  const step = (t) => {
    const k = Math.min(1, Math.max(0, (t - t0) / ms)); const v = Math.round((from + (to - from) * (1 - (1 - k) ** 3)) / 10) * 10;
    el.textContent = num(k < 1 ? v : to); const s = Math.floor(k * 9); if (s !== last) { last = s; onStep?.(k); }
    if (k < 1 && el.isConnected) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

/** A row that runs off the side: turn a mouse wheel, and it moves along. */
export function sideways(row) {
  row.addEventListener('wheel', (e) => { if (row.scrollWidth <= row.clientWidth || Math.abs(e.deltaX) >= Math.abs(e.deltaY)) return; e.preventDefault(); row.scrollLeft += e.deltaY * (e.deltaMode ? 30 : 1); }, { passive: false }); return row;
}

/** A button that only fires when held, so catching the phone cannot press it. */
export function holdable(el, ms, fire) {
  let raf = 0; let t0 = 0;
  const stop = () => { cancelAnimationFrame(raf); el.style.setProperty('--hold', 0); el.classList.remove('holding'); };
  const tick = () => { const k = Math.min(1, (performance.now() - t0) / ms); el.style.setProperty('--hold', k); if (k >= 1) { stop(); fire(); } else raf = requestAnimationFrame(tick); };
  el.addEventListener('pointerdown', (e) => { e.stopPropagation(); t0 = performance.now(); el.classList.add('holding'); tick(); });
  for (const n of ['pointerup', 'pointerleave', 'pointercancel']) el.addEventListener(n, stop);
  el.addEventListener('keydown', (e) => { if ((e.key === 'Enter' || e.key === ' ') && !e.repeat) { e.preventDefault(); e.stopPropagation(); t0 = performance.now(); el.classList.add('holding'); tick(); } });
  el.addEventListener('keyup', stop);
  el.addEventListener('blur', stop);
}
