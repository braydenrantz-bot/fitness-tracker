// A Park Lap packed into a short code you can send to a friend. Letters and
// digits only, with a checksum; anything odd decodes to null.

import { GRABS, parseId, trickId } from '../core/tricks.js';
import { MODES, Run } from './rules.js';

const ABC = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'; // Crockford base 32
const OVERS = ['back', 'front', 'wild', 'tame'];
const LANDS = ['bail', 'sketchy', 'clean', 'stomped'];
const GRAB_IDS = [null, ...Object.keys(GRABS)];
const NAME = ' ABCDEFGHIJKLMNOPQRSTUVWXYZ01234'; // 32 symbols, 5 bits
const VERSION = 1;

class Bits {
  constructor(a = []) { this.a = a; this.i = 0; }
  put(v, n) { for (let k = n - 1; k >= 0; k--) this.a.push((v >>> k) & 1); }
  get(n) { let v = 0; for (let k = 0; k < n; k++) v = (v << 1) | (this.a[this.i++] || 0); return v; }
}
const check = (a) => a.reduce((h, b) => (((h << 1) | (h >>> 9)) & 1023) ^ (b ? 0x2d5 : 0x11b), 0x155);

export const cleanName = (s) => String(s || '').toUpperCase().normalize('NFD').replace(/[^A-Z0-4 ]/g, '').trim().slice(0, 8);

/** run: { jumps, total, control }. */
export function encodeLine({ jumps, control }, name = '') {
  const b = new Bits();
  b.put(VERSION, 3); b.put(control === 'throw' ? 1 : 0, 1);
  const nm = cleanName(name).padEnd(8); for (const ch of nm) b.put(Math.max(0, NAME.indexOf(ch)), 5);
  for (const j of jumps.slice(0, MODES.lap.jumps)) {
    const t = parseId(j.id) || parseId('air');
    b.put(Math.min(7, t.flips), 3); b.put(Math.max(0, OVERS.indexOf(t.over)), 2); b.put(t.dir === 'bs' ? 1 : 0, 1); b.put(Math.min(15, t.spin / 180), 4); b.put(t.cork ? 1 : 0, 1);
    b.put(Math.max(0, GRAB_IDS.indexOf(j.grab || null)), 4); b.put(j.bail ? 0 : LANDS.indexOf(j.landing), 2); b.put(j.switched ? 1 : 0, 1);
  }
  b.put(check(b.a), 10);
  while (b.a.length % 5) b.a.push(0);
  let s = ''; for (let i = 0; i < b.a.length; i += 5) s += ABC[(b.a[i] << 4) | (b.a[i + 1] << 3) | (b.a[i + 2] << 2) | (b.a[i + 3] << 1) | b.a[i + 4]];
  return s;
}

/** Returns { name, control, jumps, total } or null. The score is worked out again, never trusted. */
export function decodeLine(code) {
  const s = String(code || '').toUpperCase().replace(/O/g, '0').replace(/[IL]/g, '1').replace(/[^0-9A-Z]/g, '');
  const n = MODES.lap.jumps; const size = 3 + 1 + 40 + 18 * n;
  if (s.length !== Math.ceil((size + 10) / 5)) return null;
  const bits = [];
  for (const ch of s) { const v = ABC.indexOf(ch); if (v < 0) return null; for (let k = 4; k >= 0; k--) bits.push((v >> k) & 1); }
  const b = new Bits(bits);
  if (b.get(3) !== VERSION) return null;
  const control = b.get(1) ? 'throw' : 'flick';
  let name = ''; for (let i = 0; i < 8; i++) name += NAME[b.get(5)];
  const jumps = [];
  for (let i = 0; i < n; i++) {
    const flips = b.get(3); const over = OVERS[b.get(2)]; const dir = b.get(1) ? 'bs' : 'fs'; const spin = b.get(4) * 180; const cork = !!b.get(1);
    const grab = GRAB_IDS[b.get(4)] ?? null; const land = LANDS[b.get(2)]; const switched = !!b.get(1);
    const id = trickId({ flips, spin, dir: spin ? dir : null, over: flips ? over : null, cork: cork && !flips && spin >= 360 });
    jumps.push(land === 'bail' ? { id, bail: 'edge', switched, grab: null } : { id, landing: land, grab, switched });
  }
  if (b.get(10) !== check(bits.slice(0, size))) return null;
  const run = new Run('lap', { control }); jumps.forEach((j) => run.add(j));
  return { name: name.trim(), control, jumps: run.jumps, total: run.total };
}
