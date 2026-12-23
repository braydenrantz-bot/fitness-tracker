// The game also runs inside a Claude artifact, where sensors and downloads go
// through the host. The host may take a minute to answer, or never do, so the
// game starts without it and picks up what it offers when that arrives.

const within = (ms, promise) => Promise.race([promise, new Promise((r) => { setTimeout(() => r(null), ms); })]);

export class Host {
  constructor(win = globalThis) {
    this.embedded = typeof win.claude?.use === 'function';
    this.save = null; // (filename, blob) => Promise<boolean>, once offered
    /** What stands between us and the sensors: 'open' | 'ask' | 'refused' | 'unavailable' */
    this.motion = this.embedded ? 'ask' : 'open';
    const get = (name) => (this.embedded ? Promise.resolve().then(() => win.claude.use(name)).catch(() => null) : Promise.resolve(null));
    this.permissions = get('permissions');
    get('downloads').then((d) => { if (d?.save) this.save = async (filename, data) => { try { await d.save({ filename, data }); return true; } catch { return false; } }; });
    /** Resolves when we know where we stand. */
    this.ready = this.permissions.then((p) => this.#look(p));
  }

  async #look(p) {
    if (!p?.state) return;
    try { this.motion = { granted: 'open', unavailable: 'unavailable', denied: 'refused' }[await p.state('motion')] || 'ask'; } catch { /* keep what we had */ }
  }

  /** After a no, only the host's own settings can undo it. */
  async changeMind() {
    const p = await within(5000, this.permissions);
    try { await p?.manage?.(); } catch { /* it may not have such a page */ }
    await this.#look(p);
  }

  /** Put the host's own question to the player. If they allow it, the host may reload the page. */
  async askMotion() {
    const p = await within(5000, this.permissions); if (!p?.request) return;
    try { await p.request(['motion']); } catch { /* the state says it better */ }
    await this.#look(p);
  }
}
