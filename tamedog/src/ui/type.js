// Wood-type lockups: every line is set to the full measure by choosing its
// width on the font's own axis, not by stretching the letters.

import { h } from './dom.js';

const CAP = 0.715; // cap height of Anybody, in em
const AXIS = [50, 60, 75, 100, 125, 150];
const RULE = 34; // px: a rule and the space beside it, at the least
const memo = new Map();
let ruler;

function widths(text) {
  if (memo.has(text)) return memo.get(text);
  if (!ruler) { ruler = h('span.disp', { 'aria-hidden': 'true', style: { position: 'fixed', left: '0', top: '-500px', whiteSpace: 'nowrap', fontSize: '100px', visibility: 'hidden', transition: 'none' } }); document.body.append(ruler); }
  ruler.textContent = text;
  // offsetWidth ignores transforms on the page, so a turned rig measures the same.
  const w = AXIS.map((a) => { ruler.style.fontStretch = `${a}%`; return ruler.offsetWidth; });
  if (document.fonts.check('900 20px Anybody')) memo.set(text, w);
  return w;
}

/** Size and width axis that make `text` fill `width` at up to `cap` px tall. */
export function setLine(text, width, cap) {
  const w = widths(text); let fs = cap / CAP; const want = (width * 100) / fs;
  if (w[0] >= want) { fs = (width * 100) / w[0]; return { fs, axis: AXIS[0], cap: fs * CAP, full: true }; }
  for (let i = 1; i < w.length; i++) if (w[i] >= want) { const k = (want - w[i - 1]) / (w[i] - w[i - 1]); return { fs, axis: AXIS[i - 1] + (AXIS[i] - AXIS[i - 1]) * k, cap, full: true }; }
  return { fs, axis: 150, cap, full: false };
}

/**
 * lines: [{ text, cap, cls }]. Short lines that cannot fill the measure get
 * rules either side, or a little air between the letters where a rule would be
 * no more than a dot. Returns { el, height }.
 */
export function lockup(lines, width, gap = 7) {
  const el = h('div.lockup', { style: { width: `${width}px` } }); let height = 0;
  lines.filter((l) => l.text).forEach((l, i) => {
    const s = setLine(l.text.toUpperCase(), width, l.cap);
    const line = h(`div.line.disp${l.cls ? `.${l.cls}` : ''}`, { style: { height: `${s.cap}px`, lineHeight: `${s.cap}px`, fontSize: `${s.fs}px`, fontStretch: `${s.axis}%`, marginTop: i ? `${gap}px` : '0', '--i': i } }, h('span', l.text));
    if (!s.full) {
      const spare = width - (widths(l.text.toUpperCase())[AXIS.length - 1] * s.fs) / 100; const gaps = l.text.length - 1; const air = spare / gaps;
      if (spare / 2 < RULE && air < s.cap * 0.3) Object.assign(line.firstChild.style, { letterSpacing: `${air}px`, marginRight: `${-air}px` });
      else { line.classList.add('ruled'); line.prepend(h('i')); line.append(h('i')); }
    }
    el.append(line); height += s.cap + (i ? gap : 0);
  });
  return { el, height };
}
