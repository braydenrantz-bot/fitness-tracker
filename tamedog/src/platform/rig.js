// The rig is the screen as the game sees it. A thrown phone makes the browser
// flip between portrait and landscape; the rig turns the other way so the game
// stays fixed to the glass. It can also turn half way round, for riding switch.

const ANGLES = { 0: 0, 90: 90, 180: 180, 270: 270, '-90': 270 };

export function screenAngle(win = window) {
  const a = win.screen?.orientation?.angle ?? win.orientation ?? 0;
  return ANGLES[a] ?? 0;
}

export const coarse = (win = window) => !!win.matchMedia?.('(pointer: coarse)').matches;
export const isPhone = (win = window) => coarse(win) && Math.min(win.screen?.width || win.innerWidth, win.screen?.height || win.innerHeight) < 600;

export class Rig {
  constructor(el, { win = window, onLayout } = {}) {
    this.el = el; this.win = win; this.onLayout = onLayout || (() => {});
    this.phone = isPhone(win);
    this.locked = this.phone; // tablets lock only while throwing
    this.flip = false;
    this.probe = document.createElement('div');
    this.probe.style.cssText = 'position:fixed;visibility:hidden;pointer-events:none;padding:env(safe-area-inset-top,0px) env(safe-area-inset-right,0px) env(safe-area-inset-bottom,0px) env(safe-area-inset-left,0px)';
    document.body.append(this.probe);
    const again = () => { this.layout(); this.win.setTimeout(() => this.layout(), 260); };
    win.addEventListener('resize', again);
    win.addEventListener('orientationchange', again);
    win.screen?.orientation?.addEventListener?.('change', again);
    win.visualViewport?.addEventListener?.('resize', again);
    this.layout();
  }

  setLocked(on) { const v = this.phone || on; if (v !== this.locked) { this.locked = v; this.layout(); } }
  setFlip(on) { if (on !== this.flip) { this.flip = on; this.layout(); } }

  layout() {
    const vw = this.win.innerWidth; const vh = this.win.innerHeight;
    const angle = this.locked ? screenAngle(this.win) : 0;
    const steps = (angle / 90 + (this.flip ? 2 : 0)) % 4; // quarter turns anticlockwise
    const swap = angle % 180 !== 0;
    this.w = swap ? vh : vw; this.h = swap ? vw : vh; this.vw = vw; this.vh = vh;
    this.angle = angle; this.turn = -steps * 90;
    const s = this.el.style;
    s.width = `${this.w}px`; s.height = `${this.h}px`;
    s.transform = steps ? `translate(-50%,-50%) rotate(${this.turn}deg)` : 'translate(-50%,-50%)';
    const p = getComputedStyle(this.probe); const inset = [p.paddingTop, p.paddingRight, p.paddingBottom, p.paddingLeft].map((v) => parseFloat(v) || 0);
    this.inset = [0, 1, 2, 3].map((i) => inset[(i - steps + 8) % 4]);
    ['--st', '--sr', '--sb', '--sl'].forEach((k, i) => s.setProperty(k, `${this.inset[i]}px`));
    this.el.dataset.shape = this.w / this.h > 0.95 ? 'wide' : 'tall';
    this.el.dataset.short = this.h < 700 ? 'yes' : 'no';
    this.el.dataset.big = this.w >= 1500 && this.h >= 860 ? 'yes' : 'no'; // a whole desktop: larger lettering
    this.onLayout(this);
  }

  #rot(e, deg) { const a = (deg * Math.PI) / 180; const x = e.clientX - this.vw / 2; const y = e.clientY - this.vh / 2; return [x * Math.cos(a) + y * Math.sin(a), -x * Math.sin(a) + y * Math.cos(a)]; }

  /** Pointer position in rig pixels, from its top left corner. */
  local(e) { const [x, y] = this.#rot(e, this.turn); return { x: x + this.w / 2, y: y + this.h / 2 }; }

  /** Pointer position on the glass itself, -1..1, y up, whichever way the picture is turned. */
  glass(e) { const [x, y] = this.#rot(e, -this.angle); return { x: x / (this.w / 2), y: -y / (this.h / 2) }; }
}
