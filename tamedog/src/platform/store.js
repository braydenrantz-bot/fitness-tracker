// Everything the game remembers, in one localStorage key. Works without
// storage too (private tabs, some embedded pages): it just forgets.

const KEY = 'tamedog.v1';

const fresh = () => ({
  v: 1,
  ready: false, // onboarding finished
  stance: 'regular',
  control: null, // 'throw' | 'flick' once chosen
  sound: true, haptics: true, grabs: true,
  flakes: 0, earned: 0,
  boards: ['house'], board: 'house',
  skies: ['bluebird'], sky: 'bluebird',
  tricks: {}, // id -> { n, stomped, sw, grabs: [], first }
  best: { throw: { lap: 0, chair: 0 }, flick: { lap: 0, chair: 0 } },
  topTrick: null, // { id, points, grab, switched }
  stats: { throws: 0, landed: 0, bails: 0, degrees: 0, flips: 0, runs: 0, dogWins: { puppy: 0, good: 0, bad: 0 }, dogForm: { puppy: 0, good: 0, bad: 0 } },
  pass: null, passes: 0,
  name: '',
  seen: {}, // one-time hints
});

const isObj = (x) => x && typeof x === 'object' && !Array.isArray(x);

// Fill gaps from the defaults and drop values of the wrong type, so an old or
// damaged save can never break the game.
function heal(base, saved) {
  if (!isObj(base)) return typeof saved === typeof base || base === null ? (saved ?? base) : base;
  if (!isObj(saved)) return base;
  const out = { ...base };
  for (const k of Object.keys(saved)) {
    if (!(k in base)) { if (Object.keys(base).length === 0) out[k] = saved[k]; continue; }
    out[k] = Array.isArray(base[k]) ? (Array.isArray(saved[k]) ? saved[k] : base[k]) : heal(base[k], saved[k]);
  }
  return out;
}

function read(raw) {
  let d = fresh();
  try { if (raw) d = heal(d, JSON.parse(raw)); } catch { /* unreadable: start fresh */ }
  // Alpenglow had another name once.
  d.skies = [...new Set(d.skies.map((s) => (s === 'lastchair' ? 'alpenglow' : s)))]; if (d.sky === 'lastchair') d.sky = 'alpenglow';
  if (!d.boards.includes('house')) d.boards.unshift('house');
  if (!d.skies.includes('bluebird')) d.skies.unshift('bluebird');
  if (!d.boards.includes(d.board)) d.board = 'house';
  if (!d.skies.includes(d.sky)) d.sky = 'bluebird';
  if (!['regular', 'goofy'].includes(d.stance)) d.stance = 'regular';
  if (!['throw', 'flick', null].includes(d.control)) d.control = null;
  return d;
}

export class Store {
  constructor(storage) {
    this.storage = storage;
    this.listeners = new Set();
    let raw = null; try { raw = storage?.getItem(KEY); } catch { /* blocked */ }
    this.data = read(raw);
  }

  /** The game may be open in two tabs. Take over what the other one saves, so neither wipes the other's progress. */
  watch(win) { win.addEventListener('storage', (e) => { if (e.key !== KEY && e.key !== null) return; Object.assign(this.data, read(e.newValue)); this.listeners.forEach((f) => f(this.data)); }); }

  save() {
    try { this.storage?.setItem(KEY, JSON.stringify(this.data)); } catch { /* full or blocked */ }
    this.listeners.forEach((f) => f(this.data));
  }

  /** Change values and save: store.set({ sound: false }) */
  set(patch) { Object.assign(this.data, patch); this.save(); }

  on(f) { this.listeners.add(f); return () => this.listeners.delete(f); }

  reset() { Object.assign(this.data, fresh()); this.save(); }

  // ---- bookkeeping -------------------------------------------------------

  earn(n) { this.data.flakes += n; this.data.earned += n; }

  /** Record a throw. Returns { fresh, newGrab } for the poster. */
  log(jump, { rotation = 0, flips = 0 } = {}) {
    const d = this.data; d.stats.throws++;
    if (jump.bail) { d.stats.bails++; this.save(); return { fresh: false, newGrab: false }; }
    d.stats.landed++; d.stats.degrees += rotation; d.stats.flips += flips;
    const t = isObj(d.tricks[jump.id]) ? d.tricks[jump.id] : { n: 0, stomped: 0, sw: 0, grabs: [], first: Date.now() };
    const isFresh = !t.n;
    t.n++; if (jump.landing === 'stomped') t.stomped++; if (jump.switched) t.sw++;
    const newGrab = !!jump.grab && !t.grabs.includes(jump.grab);
    if (newGrab) t.grabs.push(jump.grab);
    d.tricks[jump.id] = t;
    this.save();
    return { fresh: isFresh, newGrab };
  }

  /** Keep a best score per control scheme: flicking and throwing are different sports. */
  best(control, mode, total) {
    const b = this.data.best[control]; const was = b[mode] || 0;
    if (total > was) { b[mode] = total; this.save(); return { was, now: total, record: true }; }
    return { was, now: was, record: false };
  }
}

export function safeStorage(win = globalThis) { try { const s = win.localStorage; s.setItem('tamedog.test', '1'); s.removeItem('tamedog.test'); return s; } catch { return null; } }
