// Getting onto the home screen. Chrome and its relatives hand the page a
// question to put to the player. iPhones do not: there the player has to find
// the right menu, so all the game can do is show where it is.

const INSIDE = /FBAN|FBAV|Instagram|Snapchat|Pinterest|LinkedInApp|musical_ly|Bytedance|GSA\/|; wv\)/; // browsers built into other apps

/** iPhone, iPod or iPad. An iPad says it is a Mac, but no Mac has a touch screen. */
export const isApple = ({ userAgent: ua = '', platform = '', maxTouchPoints = 0 }) => /iPhone|iPad|iPod/.test(ua) || (platform === 'MacIntel' && maxTouchPoints > 1);

/** What kind of browser this is, as far as installing goes. */
export function browserOf(nav) {
  const ua = nav.userAgent || '';
  if (isApple(nav)) return INSIDE.test(ua) || !/Safari\//.test(ua) ? 'inside' : /CriOS|FxiOS|EdgiOS|OPiOS|DuckDuckGo/.test(ua) ? 'ios' : 'safari';
  if (/Android/.test(ua)) return INSIDE.test(ua) ? 'inside' : 'android';
  return /Macintosh/.test(ua) && !/Chrom/.test(ua) && Number(/Version\/(\d+)/.exec(ua)?.[1]) >= 17 ? 'mac' : 'other';
}

export class Install {
  constructor(win = window, { embedded = false } = {}) {
    Object.assign(this, { win, embedded, ask: null, done: false, onChange: () => {}, browser: browserOf(win.navigator), apple: isApple(win.navigator) });
    // Chrome asks whenever it feels like it. Keep the question for when the player wants it.
    win.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); this.ask = e; this.onChange(false); });
    win.addEventListener('appinstalled', () => { this.ask = null; this.done = true; this.onChange(true); });
  }

  /** Already in a window of its own. */
  get running() { return !!this.win.navigator.standalone || ['standalone', 'fullscreen', 'minimal-ui'].some((m) => this.win.matchMedia(`(display-mode: ${m})`).matches); }

  /** How to get it from here: 'ask', 'safari', 'ios', 'android', 'mac' or 'inside'. Null when there is nothing to offer. */
  get how() { return this.embedded || this.running || this.done ? null : this.ask ? 'ask' : this.browser === 'other' ? null : this.browser; }

  /** Put the browser's question. It can only be used once. */
  async put() {
    const e = this.ask; this.ask = null; if (!e) return false;
    try { await e.prompt(); return (await e.userChoice).outcome === 'accepted'; } catch { return false; } finally { this.onChange(false); }
  }
}
