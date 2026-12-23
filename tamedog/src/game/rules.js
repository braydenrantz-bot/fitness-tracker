// Scoring and the two solo runs. No drawing, no sensors: every number the game
// shows comes from here, so it can be tested without a browser.

import { GRABS, LANDINGS, basePoints, rating, trickName } from '../core/tricks.js';

export const MODES = {
  free: { id: 'free', name: 'Free Ride', sign: 'green', line: 'Practice anything. No score.' },
  lap: { id: 'lap', name: 'Park Lap', sign: 'blue', line: 'Eight jumps. Best total wins.', jumps: 8 },
  chair: { id: 'chair', name: 'Last Chair', sign: 'black', line: 'Three bails and the lift closes.', bails: 3 },
  snow: { id: 'snow', name: 'Game of S.N.O.W.', short: 'S.N.O.W.', sign: 'double', line: 'Match the trick or take a letter.' },
};

export const FLOW_MAX = 5;
export const NEW_TRICK = 25; // flakes for landing something for the first time
export const SWITCH_MULT = 1.2;
export const MONEY_MULT = 1.5; // the last jump of a Park Lap, the money booter
const DECAY = [1, 0.6, 0.3, 0.1];
const ORDER = ['green', 'blue', 'black', 'double'];
const round10 = (x) => Math.round(x / 10) * 10;

/** Which trails are still open on this jump of Last Chair (0-based). */
export const lowestOpen = (jump) => ORDER[Math.min(3, Math.floor(jump / 5))];
export const isOpen = (id, jump) => ORDER.indexOf(rating(id)) >= ORDER.indexOf(lowestOpen(jump));
/** What a storm leaves of the landing marks, n jumps into it: each landing has to be tidier than the last. */
export const stormAt = (n) => (n < 1 ? 1 : Math.max(0.35, 0.955 ** n));
/** How bad such a storm looks, up to 1. */
export const inStorm = (left) => (left < 1 ? 0.5 + (0.5 * (1 - left)) / 0.65 : 0);

/**
 * Score one throw against the ones before it.
 * jump: { id, grab, landing | bail, switched }
 */
export function score(jump, before = [], { flow = 1, mult = 1 } = {}) {
  if (jump.bail) return { points: 0, parts: [], repeat: 0, base: 0 };
  const recent = before.slice(-6);
  // The same trick again is worth less each time, whatever the hands are doing.
  const same = recent.filter((j) => !j.bail && j.id === jump.id && j.switched === jump.switched).length;
  const decay = DECAY[Math.min(same, DECAY.length - 1)];
  const base = basePoints(jump.id);
  const parts = [];
  const land = LANDINGS[jump.landing];
  if (land.mult !== 1) parts.push({ label: land.name, mult: land.mult });
  if (jump.grab) parts.push({ label: GRABS[jump.grab].name, mult: GRABS[jump.grab].mult });
  if (jump.switched) parts.push({ label: 'Switch', mult: SWITCH_MULT });
  if (decay !== 1) parts.push({ label: 'Repeat', mult: decay });
  if (flow > 1) parts.push({ label: 'Flow', mult: flow });
  if (mult !== 1) parts.push({ label: 'Money booter', mult });
  const points = round10(parts.reduce((p, x) => p * x.mult, base));
  return { points: Math.max(10, points), parts, repeat: same, base };
}

/** A scored run: Park Lap or Last Chair. */
export class Run {
  constructor(mode, { control = 'flick' } = {}) {
    this.mode = mode; this.control = control;
    this.jumps = []; this.total = 0; this.flow = 1; this.topFlow = 1; this.strikes = 0; this.over = false;
  }

  get n() { return this.jumps.length; }
  get left() { return this.mode === 'lap' ? MODES.lap.jumps - this.n : Infinity; }
  get money() { return this.mode === 'lap' && this.left === 1; }
  get lives() { return MODES.chair.bails - this.strikes; }
  /** 1 on a clear day; once every trail is closed, what the storm leaves of the landing marks. */
  get storm() { return this.mode === 'chair' ? stormAt(this.n - 14) : 1; }
  /** How bad the weather looks, 0 to 1. */
  get weather() { return this.storm < 1 ? inStorm(this.storm) : { green: 0.2, blue: 0.38 }[this.closed] || 0; }
  /** Rating closed off by the storm, or null while everything is open. */
  get closed() { if (this.mode !== 'chair') return null; const i = ORDER.indexOf(lowestOpen(this.n)); return i ? ORDER[i - 1] : null; }

  add(jump) {
    if (this.over) throw new Error('run is over');
    const j = { ...jump, switched: !!jump.switched, grab: jump.grab || null };
    const shut = this.mode === 'chair' && !j.bail && !isOpen(j.id, this.n);
    const s = shut ? { points: 0, parts: [], repeat: 0, base: 0 } : score(j, this.jumps, { flow: this.flow, mult: this.money ? MONEY_MULT : 1 });
    const flowWas = this.flow;
    if (j.bail || shut) { this.flow = 1; this.strikes++; }
    else if (!s.repeat && j.landing !== 'sketchy') this.flow = Math.min(FLOW_MAX, this.flow + 1);
    this.topFlow = Math.max(this.topFlow, this.flow);
    Object.assign(j, { points: s.points, parts: s.parts, repeat: s.repeat, shut, flow: flowWas });
    const closedBefore = this.closed;
    this.jumps.push(j); this.total += s.points;
    this.over = this.mode === 'lap' ? this.n >= MODES.lap.jumps : this.strikes >= MODES.chair.bails;
    return { ...j, total: this.total, flowNext: this.flow, over: this.over, justClosed: this.closed !== closedBefore ? this.closed : null };
  }

  get best() { return this.jumps.filter((j) => j.points > 0).sort((a, b) => b.points - a.points)[0] || null; }

  /** Lift-pass money: a little for the score, and never a lot. Nothing for height or airtime. */
  get flakes() { return Math.round(8 * Math.log2(1 + this.total / 1000)) + this.jumps.filter((j) => j.landing === 'stomped' && !j.shut).length; }
}

/** The colour a finished run earns. A thumb is quicker to train than a throw, so flicking has its own. */
export const GRADES = { throw: { lap: [0, 2500, 7000, 15000], chair: [0, 3000, 9000, 20000] }, flick: { lap: [0, 4000, 12000, 28000], chair: [0, 10000, 35000, 90000] } };
export function gradeRun(mode, total, control = 'throw') {
  const t = GRADES[control][mode]; let i = 0; while (i < 3 && total >= t[i + 1]) i++;
  return { sign: ORDER[i], next: i < 3 ? t[i + 1] : null };
}

export function jumpLabel(j) {
  const name = trickName(j.id, j.switched);
  return j.grab ? `${name} ${GRABS[j.grab].name}` : name;
}
