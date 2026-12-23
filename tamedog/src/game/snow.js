// S.N.O.W., the horse game: set a trick, the other one matches it or takes a
// letter. Four letters and you walk home.

import { ALL_IDS, basePoints, rating } from '../core/tricks.js';
import { inStorm, stormAt } from './rules.js';

export const LETTERS = 'SNOW';
export const STORM_ON = 20; // jumps into a game a storm comes in: marks shrink and a missed set costs a letter too, so every game ends

// up and down: how much a dog's form changes after losing and after winning. In
// the long run you beat him down / (up + down) of the time, whoever you are.
export const DOGS = {
  puppy: { name: 'Puppy', up: 0.3, down: 0.8, line: 'Falls over a lot.', set: ['green', 'blue'], lands: 0.78, match: { green: 0.72, blue: 0.42, black: 0.14, double: 0.04 } },
  good: { name: 'Good boy', up: 0.5, down: 0.5, line: 'Has done this before.', set: ['blue', 'black'], lands: 0.82, match: { green: 0.92, blue: 0.76, black: 0.46, double: 0.18 } },
  bad: { name: 'Bad dog', up: 0.7, down: 0.4, line: 'Named after the trick. Or the trick after him.', set: ['black', 'double'], lands: 0.86, match: { green: 0.98, blue: 0.92, black: 0.76, double: 0.5 } },
};

export class Snow {
  constructor(players) {
    this.players = players.map((p) => ({ ...p, letters: 0 }));
    this.turn = 0; // whose throw it is
    this.setter = 0;
    this.phase = 'set'; // or 'match'
    this.target = null;
    this.used = [];
    this.over = false;
    this.log = [];
  }

  get player() { return this.players[this.turn]; }
  get other() { return this.players[1 - this.turn]; }
  /** 1 on a clear day; in a storm, what is left of the landing marks. */
  get storm() { return stormAt(this.log.length - STORM_ON + 1); }
  /** How bad the weather looks, 0 to 1. */
  get weather() { return inStorm(this.storm); }

  /** jump: { id, landing | bail, grab, switched }. Returns what happened. */
  play(jump) {
    const who = this.turn; const landed = !jump.bail; const storm = this.storm < 1;
    const out = { who, phase: this.phase, landed, id: jump.id };
    if (this.phase === 'set') {
      if (!landed) { out.kind = 'missed-set'; this.#pass(1 - who); }
      else if (jump.id === 'air') { out.kind = 'too-easy'; this.#pass(1 - who); }
      else if (this.used.includes(jump.id)) { out.kind = 'used'; this.#pass(1 - who); }
      else { out.kind = 'set'; this.target = { id: jump.id }; this.used.push(jump.id); this.phase = 'match'; this.turn = 1 - who; }
      if (storm && out.kind !== 'set') this.#letter(who, out);
    } else {
      const ok = landed && jump.id === this.target.id;
      out.kind = ok ? 'matched' : 'letter'; out.target = this.target.id;
      if (!ok) this.#letter(who, out);
      // The setter keeps the snow until they miss a set.
      if (!this.over) { this.phase = 'set'; this.turn = this.setter; this.target = null; }
    }
    out.over = this.over;
    this.log.push(out); out.stormy = !storm && this.storm < 1; // this jump brought it in
    return out;
  }

  #letter(who, out) { const p = this.players[who]; p.letters++; out.letter = LETTERS[p.letters - 1]; if (p.letters >= LETTERS.length) { this.over = true; this.winner = 1 - who; } }

  #pass(next) { this.setter = next; this.turn = next; this.phase = 'set'; this.target = null; }
}

// A dog's chance p, by his form (0 leaves it alone) and by the storm, which
// costs a good dog less than a bad one. The same goes for riders.
const chance = (p, form, storm) => 1 - (1 - 1 / (1 + ((1 - p) / p) * Math.exp(-form))) ** storm;

/** The dog's form after a game. He learns from the riders he meets. */
export const formAfter = (level, form, beaten) => Math.max(-4, Math.min(4, (form || 0) + (beaten ? DOGS[level].up : -DOGS[level].down)));

/** The dog's throw: what he tries and whether it works. */
export function dogThrow(game, level, { rnd = Math.random, form = 0 } = {}) {
  const d = DOGS[level];
  if (game.phase === 'match') {
    const id = game.target.id; const ok = rnd() < chance(d.match[rating(id)], form, game.storm);
    return ok ? { id, landing: rnd() < 0.4 ? 'stomped' : 'clean' } : { id, bail: rnd() < 0.5 ? 'edge' : 'scorpion' };
  }
  const pool = ALL_IDS.filter((id) => id !== 'air' && d.set.includes(rating(id)) && !game.used.includes(id) && basePoints(id) < 3000);
  // Later in the game he digs deeper, and further on a good day.
  pool.sort((a, b) => basePoints(a) - basePoints(b));
  const heat = Math.max(0.15, Math.min(1, 0.45 + game.log.length * 0.05 + form * 0.1));
  const id = pool[Math.floor(rnd() * pool.length * heat)] || pool[0] || 'spin-bs-360';
  return rnd() < chance(d.lands, form, game.storm) ? { id, landing: rnd() < 0.5 ? 'stomped' : 'clean' } : { id, bail: rnd() < 0.5 ? 'edge' : 'scorpion' };
}

const pick = (list, rnd = Math.random) => list[Math.floor(rnd() * list.length)];

/** What the dog has to say about it. */
export function dogLine(out, dogIndex, rnd = Math.random) {
  const mine = out.who === dogIndex;
  const lines = {
    set: mine ? ['Your turn.', 'Do that. If you can.', 'Woof. That means "your turn".', 'I have had a lot of practice falling off things.'] : ['Fine.', 'I was going to do that one.', 'Hold my cocoa.', 'Cute.'],
    'missed-set': mine ? ['The snow moved.', 'I saw a squirrel.', 'Nobody saw that.'] : ['I saw that.', 'Ouch. My snow now.', 'I will call it a nap.'],
    'too-easy': ['That was a hop.', 'My grandmother hops higher.'],
    used: mine ? ['Did that one already. My mistake.'] : ['We did that one. Pick a new trick.'],
    matched: mine ? ['Easy.', 'Told you.', 'I am a professional.'] : ['Hm. Not bad.', 'Lucky.', 'Okay. Okay.'],
    letter: mine ? ['I meant to do that.', 'The sun was in my goggles.', 'Letters are just letters.'] : ['That is a letter.', 'Good effort. Bad result.', 'Should I fetch the sled?'],
  };
  return pick(lines[out.kind] || ['...'], rnd);
}
