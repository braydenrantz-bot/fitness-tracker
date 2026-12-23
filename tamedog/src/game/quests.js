// The Day Pass: three jobs a day, picked by date so everyone gets the same ones.

import { mulberry } from '../core/sim.js';
import { parseId } from '../core/tricks.js';

const landed = (e) => e.type === 'jump' && !e.jump.bail && !e.jump.shut;
const T = (e) => parseId(e.jump.id);

export const QUESTS = {
  land10: { tier: 0, text: 'Land 10 tricks', goal: 10, flakes: 30, add: (e) => (landed(e) ? 1 : 0) },
  stomp5: { tier: 0, text: 'Stomp 5 landings', goal: 5, flakes: 30, add: (e) => (landed(e) && e.jump.landing === 'stomped' ? 1 : 0) },
  back4: { tier: 0, text: 'Land 4 backside spins', goal: 4, flakes: 30, add: (e) => (landed(e) && T(e).dir === 'bs' ? 1 : 0) },
  front4: { tier: 0, text: 'Land 4 frontside spins', goal: 4, flakes: 30, add: (e) => (landed(e) && T(e).dir === 'fs' ? 1 : 0) },
  spin3600: { tier: 0, text: 'Spin 3,600 degrees in total', goal: 3600, flakes: 30, add: (e) => (landed(e) ? T(e).spin + 360 * T(e).flips : 0) },
  flips3: { tier: 1, text: 'Land 3 flips', goal: 3, flakes: 45, add: (e) => (landed(e) && T(e).flips ? 1 : 0) },
  grabs3: { tier: 1, text: 'Land 3 different grabs', goal: 3, flakes: 45, set: (e) => (landed(e) && e.jump.grab) || null },
  switch3: { tier: 1, text: 'Land 3 tricks riding switch', goal: 3, flakes: 45, add: (e) => (landed(e) && e.jump.switched ? 1 : 0) },
  flow4: { tier: 1, text: 'Get your flow to ×4', goal: 4, flakes: 45, max: (e) => (e.type === 'jump' ? e.flowNext || 0 : 0) },
  lap1: { tier: 1, text: 'Finish a Park Lap', goal: 1, flakes: 45, add: (e) => (e.type === 'run' && e.mode === 'lap' ? 1 : 0) },
  chair8: { tier: 1, text: 'Take 8 jumps in one Last Chair', goal: 8, flakes: 45, max: (e) => (e.type === 'run' && e.mode === 'chair' ? e.jumps : 0) },
  dogs2: { tier: 2, text: 'Land a Wildcat and a Tamedog', goal: 2, flakes: 70, set: (e) => (landed(e) && ['wild', 'tame'].includes(T(e).over) ? T(e).over : null) },
  new2: { tier: 2, text: 'Learn 2 new tricks', goal: 2, flakes: 70, add: (e) => (e.type === 'jump' && e.fresh ? 1 : 0) },
  seven: { tier: 2, text: 'Land a 720 or bigger', goal: 1, flakes: 70, add: (e) => (landed(e) && T(e).spin + 360 * T(e).flips >= 720 ? 1 : 0) },
  lap5k: { tier: 2, text: 'Score 5,000 in a Park Lap', goal: 5000, flakes: 70, max: (e) => (e.type === 'run' && e.mode === 'lap' ? e.total : 0) },
  beatdog: { tier: 2, text: 'Beat the dog at S.N.O.W.', goal: 1, flakes: 70, add: (e) => (e.type === 'snow' && e.beatDog ? 1 : 0) },
};
export const ALL_DONE = 60;

export const dayKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const seedOf = (key) => [...key].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261);

export function dealQuests(key) {
  const r = mulberry(seedOf(key));
  return [0, 1, 2].map((tier) => { const ids = Object.keys(QUESTS).filter((id) => QUESTS[id].tier === tier); return ids[Math.floor(r() * ids.length)]; });
}

export const TICKET_COLORS = [
  { name: 'Alpenglow', bg: '#e2467a', ink: '#ffffff' }, { name: 'Safety Orange', bg: '#f2641f', ink: '#ffffff' }, { name: 'Sunspot', bg: '#ffc22e', ink: '#10131c' },
  { name: 'Spruce', bg: '#1f8a4c', ink: '#ffffff' }, { name: 'Glacier', bg: '#14a3b8', ink: '#ffffff' }, { name: 'Bluebird', bg: '#1e5fbf', ink: '#ffffff' }, { name: 'Dusk', bg: '#6b3fa0', ink: '#ffffff' },
];
export const ticketColor = (key) => TICKET_COLORS[seedOf(`${key}!`) % TICKET_COLORS.length];

const yesterday = (key) => { const [y, m, d] = key.split('-').map(Number); return dayKey(new Date(y, m - 1, d - 1)); };

/** Roll the pass over to today. Returns the pass for `key`. */
export function passFor(pass, key) {
  if (pass && pass.day === key) return pass;
  const full = pass && pass.done && pass.done.length === 3;
  const streak = pass && pass.day === yesterday(key) && full ? pass.streak || 0 : 0;
  return { day: key, ids: dealQuests(key), prog: [0, 0, 0], sets: [[], [], []], done: [], streak };
}

/** Feed one event to the pass. Mutates it; returns quests finished by this event. */
export function feedPass(pass, e) {
  const finished = [];
  pass.ids.forEach((id, i) => {
    const q = QUESTS[id];
    if (!q || pass.done.includes(id)) return;
    if (q.add) pass.prog[i] = Math.min(q.goal, pass.prog[i] + q.add(e));
    else if (q.max) pass.prog[i] = Math.min(q.goal, Math.max(pass.prog[i], q.max(e)));
    else if (q.set) { const v = q.set(e); if (v && !pass.sets[i].includes(v)) pass.sets[i].push(v); pass.prog[i] = Math.min(q.goal, pass.sets[i].length); }
    if (pass.prog[i] >= q.goal) { pass.done.push(id); finished.push({ id, ...q }); }
  });
  if (finished.length && pass.done.length === 3) { pass.streak = (pass.streak || 0) + 1; finished.push({ id: 'all', text: 'Full pass', flakes: ALL_DONE + 10 * Math.min(5, pass.streak - 1) }); }
  return finished;
}
