// What flicking puts on the glass: the stroke to make, the timing bar, and the
// names of the grabs.

import { h } from './dom.js';
import { LATE, grabPoints, isMark, levels, markName, windowsAt } from '../input/flick.js';

const SUN = '#ffc22e';
/** The harder the swipe, the more heads on the arrow. */
const heads = (stroke) => ({ hard: 2, 'as hard as you can': 3 }[stroke?.force] || 1);

/** A little board with the stroke across it, drawn from strokeFor. Without one: through the middle, and across the end. */
export function strokeIcon(stroke) {
  const arrow = ({ from, to, force }, o = 1) => {
    // Strokes are short next to a board this small, so draw them longer.
    const p = ([x, y]) => [27 + x * 47, 27 - y * 21]; const [a, b] = [p(from), p(to)]; if (!stroke) { a[1] = b[1] += from[1] ? 0 : 3; }
    const [dx, dy] = [b[0] - a[0], b[1] - a[1]]; const l = Math.hypot(dx, dy); const [ux, uy] = [(dx / l) * 7, (dy / l) * 7]; const n = (v) => v.toFixed(1);
    const head = (k) => { const [x, y] = [b[0] - ux * k * 1.15, b[1] - uy * k * 1.15]; return `M${n(x - ux - uy)} ${n(y - uy + ux)}L${n(x)} ${n(y)}L${n(x - ux + uy)} ${n(y - uy - ux)}`; };
    return `<path d="M${n(a[0])} ${n(a[1])}L${n(b[0])} ${n(b[1])}${Array.from({ length: heads({ force }) }, (_, k) => head(k)).join('')}" fill="none" stroke="${SUN}" stroke-width="4.2" stroke-linecap="round" stroke-linejoin="round" opacity="${o}"/>`;
  };
  const any = [{ from: [-0.42, 0], to: [0.42, 0] }, { from: [0.42, 0.9], to: [-0.42, 0.9] }];
  return `<svg class="aid" viewBox="0 0 54 54" aria-hidden="true"><rect x="19" y="3" width="16" height="48" rx="8" fill="none" stroke="currentColor" stroke-width="2.600"/><path d="M23.500 19.200h7M23.500 34.800h7" stroke="currentColor" stroke-width="3.400" stroke-linecap="round"/>${stroke ? arrow(stroke) : any.map((s) => arrow(s)).join('')}</svg>`;
}

/** The stroke to make, drawn over the board on the snow. */
export class Guide {
  constructor(layer, stroke) {
    this.stroke = stroke; layer.insertAdjacentHTML('afterbegin', `<svg class="guide" data-force="${stroke.force}" aria-hidden="true"><path class="lane"/><path class="run" pathLength="100"/><path class="tip"/></svg>`); this.el = layer.firstElementChild;
  }

  /** map: Stage.deckMap() */
  place(map, { w, h: tall }) {
    const { from, to, off, way } = this.stroke; const p = ([x, y]) => { const q = map.at(x, y); return [q.x, q.y]; }; const [a, b] = [p(from), p(to)];
    // Strokes across the end of the board follow the turn a little.
    const across = way === 'left' || way === 'right'; const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - (across && off > 0.55 ? 0.17 * Math.abs(b[0] - a[0]) : 0)];
    const d = `M${a.map(Math.round)}Q${m.map(Math.round)} ${b.map(Math.round)}`; const l = Math.hypot(b[0] - m[0], b[1] - m[1]) || 1; const [ux, uy] = [((b[0] - m[0]) / l) * 17, ((b[1] - m[1]) / l) * 17]; const [lane, run, tip] = this.el.children;
    this.el.setAttribute('viewBox', `0 0 ${w} ${tall}`); lane.setAttribute('d', d); run.setAttribute('d', d);
    const head = (k) => { const [x, y] = [b[0] - ux * k * 1.05, b[1] - uy * k * 1.05]; return `M${x - ux - uy} ${y - uy + ux}L${x} ${y}L${x - ux + uy} ${y - uy - ux}`; };
    tip.setAttribute('d', Array.from({ length: heads(this.stroke) }, (_, k) => head(k)).join(''));
  }

  remove() { this.el.remove(); }
}

/** Names of the grabs, where a finger has to land for them. */
export function grabLabels(rig, opts) {
  const names = { nose: 'Nose', tail: 'Tail', mute: 'Mute', indy: 'Indy', melon: 'Melon', stale: 'Stale' };
  return h('div.zones', { 'aria-hidden': 'true' }, Object.entries(grabPoints(rig, opts)).map(([id, [x, y]]) => h('span', { style: { left: `${x}px`, top: `${y}px` }, 'data-grab': id }, names[id])));
}

/** The timing bar: a needle, and a mark for every time the board comes round level. */
export class Gauge {
  /** aim: the trick that is asked for, see parseId; only: leave the other marks out; storm: see tolerance() */
  constructor(f, { storm = 1, aim = null, only = false } = {}) {
    this.f = f; this.end = f.T + LATE; const pct = (t) => `${(100 * t) / this.end}%`; const all = levels(f).filter((l) => l.t < f.T);
    const asked = (l) => !!aim && isMark(l, aim);
    this.marks = (only ? all.filter(asked) : all).map((l) => ({ ...l, ...windowsAt(f, l, { storm }) }));
    const box = (cls, l, half) => h(`div.${cls}`, { style: { left: pct(l.t - half), width: pct(half * 2) } });
    this.bar = h('div.bar', h('div.snow', { style: { width: pct(LATE) } }), this.marks.map((l) => box('win', l, l.fine)), this.marks.map((l) => box('hot', l, l.hot))); this.needle = h('div.needle');
    // Thin the labels out when a fast spin packs them together.
    const tight = !only && all.length > 1 && (all[1].t - all[0].t) / this.end < 0.13; const at = this.marks.findIndex(asked); const start = at < 0 ? 1 : at;
    this.ticks = h('ol', this.marks.map((l, i) => h(`li${i === at ? '.aim' : ''}`, { style: { left: pct(l.t) } }, tight && (i - start) % 2 ? '' : markName(l))));
    this.word = h('div.word', { role: 'status' }); this.el = h('div.gauge', this.word, h('div', { 'aria-hidden': 'true' }, this.bar, this.needle, this.ticks));
  }

  set(t) { this.needle.style.transform = `translateX(${Math.min(1, t / this.end) * this.bar.clientWidth}px)`; [...this.ticks.children].forEach((li, i) => li.classList.toggle('gone', t > this.marks[i].t + this.marks[i].fine)); }
  /** How well placed a tap would be right now: 1 for the middle of a mark, 0.5 for its edge, 0 for neither. */
  near(t) { const l = this.marks.find((m) => Math.abs(m.t - t) <= m.fine); return !l ? 0 : Math.abs(l.t - t) <= l.hot ? 1 : 0.5; }
  say(text, tone = '', small = '') { if (this.said === text) return; this.said = text; this.word.replaceChildren(h('b', text), small && h('span', small)); this.word.className = `word${text ? ' on' : ''}${tone ? ` ${tone}` : ''}`; }
  /** Hold the needle where the tap caught it, in the colour of the landing. */
  stop(t, landing, text, small) { this.set(t); this.el.classList.add('held', landing); this.say(text, landing, small); }
}
