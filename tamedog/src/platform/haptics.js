// Taps you can feel. Android has a vibration API. On iPhones, Safari ticks when
// a switch control is toggled, so a hidden one stands in where that works.

const PATTERNS = { tick: 8, tap: 14, stomped: [26, 30, 46], clean: 24, sketchy: [14, 24, 14, 24, 14], bail: [60, 40, 90, 50, 120], win: [20, 40, 20, 40, 60] };

export class Haptics {
  constructor(win = window) {
    this.win = win; this.on = true;
    this.can = typeof win.navigator.vibrate === 'function';
    if (!this.can) {
      const l = document.createElement('label'); l.setAttribute('aria-hidden', 'true'); l.style.cssText = 'position:fixed;left:-99px;top:0;width:1px;height:1px;overflow:hidden;opacity:0;pointer-events:none';
      const i = document.createElement('input'); i.type = 'checkbox'; i.setAttribute('switch', ''); i.tabIndex = -1; l.append(i); document.body.append(l); this.label = l;
    }
  }

  play(name) {
    if (!this.on) return;
    try {
      if (this.can) { this.win.navigator.vibrate(PATTERNS[name] || 10); return; }
      const n = { stomped: 2, bail: 4, sketchy: 3, win: 3 }[name] || 1;
      for (let i = 0; i < n; i++) this.win.setTimeout(() => this.label.click(), i * 70);
    } catch { /* never worth a crash */ }
  }
}
