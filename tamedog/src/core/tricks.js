// Turning a recorded rotation into a snowboard trick.
//
// A throw starts flat and screen-up and must end that way, so the finished
// rotation is a pure turn about the vertical: 0 or 180 degrees, give or take a
// messy catch. Following the rotation as a quaternion without ever resetting it
// also tells us the parity of (full spins + full flips), because one full turn
// flips the quaternion's sign and two bring it back. A 360 can therefore never
// be mistaken for a 720, nor a Backflip for a Rodeo 720. What is left to read
// from the path is how often the board went upside down and which edge led.
//
// Snowboard conventions used here:
//  - Frontside opens the chest downhill first. Regular riders turn left for it.
//  - Backflip / Frontflip go over the heel / toe edge.
//  - Wildcat / Tamedog go over the tail / nose, in line with the board.
//  - Rodeo is a backflip with spin, Misty a frontflip with spin, and the
//    backside 540 Misty is a McTwist.
//  - An off-axis spin that never goes upside down is a Cork; from two flips
//    with a full spin on top it is a Double Cork.
//  - Degrees count flips too: one flip plus a 180 is a 540.

import { DEG, clamp, dot, upInBody } from './quat.js';

export const CORK_TILT = 45; // degrees of lean that turn a spin into a cork

/**
 * Reduce a rotation path to numbers.
 * path: [{ t (s), q (world<-body, heading 0 at rest), w (body rates, rad/s) }]
 */
export function measure(path) {
  let spin = 0;
  let roll = 0;
  let pitch = 0;
  let turned = 0;
  let maxTilt = 0;
  const flips = [];
  let inverted = false;
  let edge = null; // which side of the board points up as it goes past vertical
  let prevUp = null;

  for (let i = 0; i < path.length; i++) {
    const p = path[i];
    const up = upInBody(p.q);
    if (i > 0) {
      const dt = p.t - path[i - 1].t;
      const w0 = path[i - 1].w;
      const w1 = p.w;
      spin += 0.5 * (dot(w0, prevUp) + dot(w1, up)) * dt;
      pitch += 0.5 * (w0[0] + w1[0]) * dt;
      roll += 0.5 * (w0[1] + w1[1]) * dt;
      turned += 0.5 * (Math.hypot(...w0) + Math.hypot(...w1)) * dt;
      // Edge that is up at the moment the board passes vertical, interpolated.
      if (prevUp[2] >= 0 && up[2] < 0) {
        const k = prevUp[2] / (prevUp[2] - up[2]);
        edge = [prevUp[0] + (up[0] - prevUp[0]) * k, prevUp[1] + (up[1] - prevUp[1]) * k];
      }
    }
    maxTilt = Math.max(maxTilt, Math.acos(clamp(up[2], -1, 1)) * DEG);
    if (!inverted && up[2] < -0.12) {
      inverted = true;
      flips.push({ edge: edge || [up[0], up[1]] });
    } else if (inverted && up[2] > 0.25) {
      inverted = false;
    }
    prevUp = up;
  }

  const end = path[path.length - 1];
  const endUp = upInBody(end.q);
  // Heading of the finished rotation, modulo 720 because the quaternion keeps
  // its sign: 2*atan2(z, w).
  const lift = 2 * Math.atan2(end.q[3], end.q[0]) * DEG;

  return {
    spin: spin * DEG,
    roll: roll * DEG,
    pitch: pitch * DEG,
    turned: turned * DEG,
    maxTilt,
    endTilt: Math.acos(clamp(endUp[2], -1, 1)) * DEG,
    lift,
    flips,
  };
}

/** Pick the (spins, flips) pair that fits the measurements. */
export function resolve(m) {
  const half = Math.round(m.lift / 180) * 180;
  const off = m.lift - half; // how crooked the landing is, degrees
  const seen = m.flips.length;
  let best = null;
  for (let f = 0; f <= Math.max(4, seen + 1); f++) {
    const base = half - 360 * f;
    const k = Math.round((m.spin - base) / 720);
    for (const kk of [k - 1, k, k + 1]) {
      const s = base + 720 * kk;
      const cost = Math.abs(s - m.spin) / 180 + Math.abs(f - seen) * 1.2;
      if (!best || cost < best.cost - 1e-9) best = { spin: s, flips: f, cost };
    }
  }
  return { ...best, off };
}

/**
 * Name the rotation.
 * stance: 'regular' | 'goofy'; switched: riding tail-first.
 */
export function classify(path, { stance = 'regular', switched = false } = {}) {
  const m = measure(path);
  const r = resolve(m);
  const lead = switched ? -1 : 1;
  const side = stance === 'goofy' ? -1 : 1;

  const deg = Math.abs(r.spin);
  const dir = deg === 0 ? null : r.spin * side * lead > 0 ? 'fs' : 'bs';

  let over = null;
  if (r.flips > 0) {
    let [ex, ey] = m.flips.length
      ? m.flips[0].edge
      : Math.abs(m.roll) > Math.abs(m.pitch) ? [-Math.sign(m.roll), 0] : [0, Math.sign(m.pitch)];
    ex *= side; // now + is the toe edge
    ey *= lead; // now + is the leading end
    if (Math.abs(ex) >= Math.abs(ey)) over = ex > 0 ? 'back' : 'front';
    else over = ey > 0 ? 'wild' : 'tame';
  }

  const cork = r.flips === 0 && deg >= 360 && m.maxTilt >= CORK_TILT;
  return {
    id: trickId({ flips: r.flips, spin: deg, dir, over, cork }),
    flips: r.flips,
    spin: deg,
    dir,
    over,
    cork,
    off: r.off,
    endTilt: m.endTilt,
    maxTilt: m.maxTilt,
    turned: m.turned,
    measured: m,
    // An odd number of half turns leaves you riding the other way.
    endsSwitched: deg % 360 === 180 ? !switched : switched,
  };
}

/** Compact, stable identifier. Saved games and challenge codes rely on it. */
export function trickId({ flips, spin, dir, over, cork }) {
  if (!flips) {
    if (!spin) return 'air';
    return `${cork ? 'cork' : 'spin'}-${dir}-${spin}`;
  }
  return spin ? `${over}${flips}-${dir}-${spin}` : `${over}${flips}`;
}

export function parseId(id) {
  if (id === 'air') return { flips: 0, spin: 0, dir: null, over: null, cork: false };
  let m = /^(spin|cork)-(fs|bs)-(\d+)$/.exec(id);
  if (m) return { flips: 0, spin: +m[3], dir: m[2], over: null, cork: m[1] === 'cork' };
  m = /^(back|front|wild|tame)(\d+)(?:-(fs|bs)-(\d+))?$/.exec(id);
  if (m) return { flips: +m[2], spin: +(m[4] || 0), dir: m[3] || null, over: m[1], cork: false };
  return null;
}

const TIMES = ['', '', 'Double', 'Triple', 'Quad', 'Quint', 'Sext'];
const times = (n) => TIMES[n] ?? `${n}x`;
const SIDE = { fs: 'Frontside', bs: 'Backside' };
const OVER = { back: 'Backflip', front: 'Frontflip', wild: 'Wildcat', tame: 'Tamedog' };

/**
 * Name in parts so the type lockup can set the number on its own line.
 * Returns { pre, big, post }: any part may be ''.
 */
export function nameParts(id, switched = false) {
  const t = parseId(id);
  if (!t) return { pre: '', big: id, post: '' };
  const { flips, spin, dir, over, cork } = t;
  // Switch frontside has its own name on snow: Cab.
  const cab = switched && dir === 'fs';
  const pre = [];
  if (switched && !cab) pre.push('Switch');
  const sideWord = cab ? 'Cab' : SIDE[dir];

  if (!flips) {
    if (!spin) return { pre: switched ? 'Switch' : '', big: 'Straight Air', post: '' };
    if (cab && spin === 180) return { pre: '', big: 'Half-Cab', post: '' };
    pre.push(sideWord);
    if (cork) pre.push('Cork');
    return { pre: pre.join(' '), big: String(spin), post: '' };
  }
  const total = spin + 360 * flips;
  if (!spin) return { pre: [...pre, times(flips)].filter(Boolean).join(' '), big: OVER[over], post: '' };
  if (over === 'wild' || over === 'tame') {
    return {
      pre: [...pre, sideWord, times(flips)].filter(Boolean).join(' '),
      big: OVER[over],
      post: String(spin),
    };
  }
  // McTwist: frontflip with a backside half turn. Its double adds 540.
  if (over === 'front' && dir === 'bs' && ((flips === 1 && spin === 180) || (flips === 2 && spin === 540))) {
    return {
      pre: [...pre, times(flips)].filter(Boolean).join(' '),
      big: 'McTwist',
      post: flips === 2 ? String(total) : '',
    };
  }
  const kind = flips > 1 && spin >= 360 && over === 'back' ? 'Cork' : over === 'back' ? 'Rodeo' : 'Misty';
  return { pre: [...pre, sideWord, times(flips), kind].filter(Boolean).join(' '), big: String(total), post: '' };
}

export function trickName(id, switched = false) {
  const p = nameParts(id, switched);
  return [p.pre, p.big, p.post].filter(Boolean).join(' ');
}

// ---------------------------------------------------------------- scoring --

const SPIN_POINTS = [0, 100, 200, 350, 550, 800, 1100, 1450, 1900];
const ROLL_POINTS = [0, 250, 700, 1500, 2800];
const PITCH_POINTS = [0, 300, 850, 1800, 3200];
const table = (list, i) => (i < list.length ? list[i] : list[list.length - 1] + (i - list.length + 1) * 600);

export function basePoints(id) {
  const t = parseId(id);
  if (!t) return 0;
  if (id === 'air') return 40;
  const s = table(SPIN_POINTS, t.spin / 180);
  if (!t.flips) return Math.round((s * (t.cork ? 1.35 : 1)) / 10) * 10;
  const f = table(t.over === 'wild' || t.over === 'tame' ? PITCH_POINTS : ROLL_POINTS, t.flips);
  return Math.round(((f + s) * (s ? 1.2 : 1)) / 10) * 10;
}

/** Trail-sign rating: green circle, blue square, black diamond, double black. */
export function rating(id) {
  const p = basePoints(id);
  return p <= 200 ? 'green' : p <= 500 ? 'blue' : p <= 1100 ? 'black' : 'double';
}

export const GRABS = {
  indy: { name: 'Indy', mult: 1.25, how: 'Toe edge, back half' },
  mute: { name: 'Mute', mult: 1.25, how: 'Toe edge, front half' },
  melon: { name: 'Melon', mult: 1.25, how: 'Heel edge, front half' },
  stale: { name: 'Stalefish', mult: 1.3, how: 'Heel edge, back half' },
  nose: { name: 'Nose Grab', mult: 1.3, how: 'On the nose' },
  tail: { name: 'Tail Grab', mult: 1.3, how: 'On the tail' },
  method: { name: 'Method', mult: 1.4, how: 'Melon, held for a second' },
  truck: { name: 'Truck Driver', mult: 1.5, how: 'Both edges at once' },
};

/**
 * Where a finger lands on the board decides the grab.
 * x: -1 (left edge) .. 1 (right edge); y: -1 (bottom) .. 1 (top), both as the
 * device sees them. Two fingers on opposite edges make a Truck Driver.
 */
export function grabFrom(points, { stance = 'regular', switched = false } = {}) {
  if (!points || !points.length) return null;
  const side = stance === 'goofy' ? -1 : 1;
  const lead = switched ? -1 : 1;
  const pts = points.map((p) => ({ toe: p.x * side, front: p.y * lead }));
  if (pts.length > 1) {
    const lo = Math.min(...pts.map((p) => p.toe));
    const hi = Math.max(...pts.map((p) => p.toe));
    if (lo < -0.25 && hi > 0.25) return 'truck';
  }
  const { toe, front } = pts[0];
  if (Math.abs(toe) < 0.3 && Math.abs(front) < 0.36) return null; // flat on the deck: no grab
  if (front > 0.62) return 'nose';
  if (front < -0.62) return 'tail';
  if (toe >= 0) return front >= 0 ? 'mute' : 'indy';
  return front >= 0 ? 'melon' : 'stale';
}

/**
 * The same six spots the other way round, for drawing: x is -1 (left) to 1
 * (right) and y is 1 (ahead) to -1 (behind) for someone looking the way they
 * ride. Riding switch puts the toes on the other side, like the other stance.
 */
export function grabSpots({ stance = 'regular', switched = false } = {}) {
  const toe = (stance === 'goofy') !== switched ? -1 : 1;
  return { nose: [0, 1], tail: [0, -1], mute: [toe, 0.4], indy: [toe, -0.4], melon: [-toe, 0.4], stale: [-toe, -0.4] };
}

export const LANDINGS = {
  stomped: { name: 'Stomped', mult: 1.2 },
  clean: { name: 'Clean', mult: 1 },
  sketchy: { name: 'Sketchy', mult: 0.5 },
};

export const BAILS = {
  edge: { name: 'Caught an edge', tip: 'You landed sideways.' },
  scorpion: { name: 'Scorpion', tip: 'You landed face down.' },
  yardsale: { name: 'Yard sale', tip: 'The board got away from you.' },
  late: { name: 'Went to flat', tip: 'You never tapped, and the snow does not wait.' },
};

/** Grade the catch: how crooked, and how far from flat. k below 1 asks for a tidier one. */
export function gradeLanding(res, k = 1) {
  if (res.endTilt > 100) return { bail: 'scorpion' };
  const off = Math.abs(res.off);
  if (res.endTilt > 62 * k || off > 66 * k) return { bail: 'edge' };
  if (off <= 20 * k && res.endTilt <= 28 * k) return { landing: 'stomped' };
  if (off <= 38 * k && res.endTilt <= 42 * k) return { landing: 'clean' };
  return { landing: 'sketchy' };
}

const TURNS = { 180: 'Half a turn', 360: 'One full turn', 540: 'A turn and a half', 720: 'Two full turns', 900: 'Two and a half turns', 1080: 'Three full turns' };

/** What to change next time, for practice mode with a real phone. */
export function coach(res, targetId, opts) {
  const want = parseId(targetId);
  if (!want) return '';
  const got = res;
  if (res.id === targetId) {
    const off = Math.round(res.off * (got.dir ? Math.sign(res.measured.spin) : 1));
    if (Math.abs(off) <= 20) return 'That is the one. Do it again.';
    return off > 0 ? `Landed it, ${off}° past straight. A little less spin.` : `Landed it, ${-off}° short of straight. A little more spin.`;
  }
  if (want.flips && !got.flips) return got.maxTilt > 60 ? 'So close to flipping. Flick the edge harder.' : 'It stayed flat. Flick one edge up so it rolls over.';
  if (!want.flips && got.flips) return 'It flipped over. Keep it level and turn it like a steering wheel.';
  if (want.flips && got.flips) {
    if (want.over !== got.over) return `That went over the ${ {back:'heel edge', front:'toe edge', wild:'tail', tame:'nose'}[got.over] }. This one goes over the ${ {back:'heel edge', front:'toe edge', wild:'tail', tame:'nose'}[want.over] }.`;
    if (want.flips > got.flips) return 'Good flip. Now flick faster for one more.';
    if (want.flips < got.flips) return 'One flip too many. Ease off.';
  }
  if (want.dir && got.dir && want.dir !== got.dir) return `Other way. ${SIDE[want.dir]} turns ${turnWord(want.dir, opts)}.`;
  if (want.flips && !want.spin && got.spin) return 'It turned as well as flipped. Keep it straight.';
  const amount = TURNS[want.spin] || `${want.spin} degrees`;
  if (want.spin > got.spin) return `Not enough spin. This one needs ${amount.toLowerCase()}.`;
  if (want.spin < got.spin) return want.spin ? `Too much spin. ${amount} will do.` : 'It turned. Keep it pointing the same way.';
  if (want.cork && !got.cork) return 'Right spin, too flat. Tip one end up as you let go.';
  if (!want.cork && got.cork) return 'Right spin, but it wobbled into a cork. Keep it level.';
  return 'Not that one. Watch the preview and try again.';
}

export function turnWord(dir, { stance = 'regular', switched = false } = {}) {
  const left = (dir === 'fs') === ((stance === 'regular') === !switched);
  return left ? 'left' : 'right';
}

// ------------------------------------------------------------- trickbook --

const both = (f) => ['fs', 'bs'].flatMap(f);

export const BOOK = [
  { key: 'spins', name: 'Flat spins', blurb: 'Level board, turning like a steering wheel.',
    ids: ['air', ...[180, 360, 540, 720, 900, 1080].flatMap((d) => both((s) => [`spin-${s}-${d}`]))] },
  { key: 'flips', name: 'Edge flips', blurb: 'Over the heel or toe edge, like flipping a pancake.',
    ids: ['back1', 'front1', 'back2', 'front2', 'back3', 'front3'] },
  { key: 'dogs', name: 'Cats and dogs', blurb: 'End over end. Over the tail is a Wildcat, over the nose is a Tamedog.',
    ids: ['wild1', 'tame1', ...both((s) => [`wild1-${s}-180`]), ...both((s) => [`tame1-${s}-180`]),
      ...both((s) => [`wild1-${s}-360`]), ...both((s) => [`tame1-${s}-360`]), 'wild2', 'tame2', 'wild3', 'tame3'] },
  { key: 'corks', name: 'Corks', blurb: 'A spin that leans off its axis but never goes upside down.',
    ids: [360, 540, 720, 900, 1080].flatMap((d) => both((s) => [`cork-${s}-${d}`])) },
  { key: 'rodeos', name: 'Rodeos', blurb: 'A backflip and a spin in one throw.',
    ids: [180, 360, 540].flatMap((d) => both((s) => [`back1-${s}-${d}`])) },
  { key: 'mistys', name: 'Mistys', blurb: 'A frontflip and a spin. The backside 540 is the McTwist.',
    ids: [180, 360, 540].flatMap((d) => both((s) => [`front1-${s}-${d}`])) },
  { key: 'doubles', name: 'Doubles', blurb: 'Two flips with spin on top.',
    ids: [...[180, 360, 540].flatMap((d) => both((s) => [`back2-${s}-${d}`])),
      ...[180, 360, 540].flatMap((d) => both((s) => [`front2-${s}-${d}`]))] },
  { key: 'triples', name: 'Triples', blurb: 'Three flips. Use a very big bed.',
    ids: [...[360, 540].flatMap((d) => both((s) => [`back3-${s}-${d}`]))] },
];

export const ALL_IDS = BOOK.flatMap((g) => g.ids);
export const inBook = (id) => ALL_IDS.includes(id);

/** How to throw it, in plain words, for this rider's stance. */
export function howTo(id, opts = {}) {
  const t = parseId(id);
  if (!t) return '';
  const reg = (opts.stance || 'regular') === 'regular';
  const toe = reg ? 'right' : 'left';
  const heel = reg ? 'left' : 'right';
  if (id === 'air') return 'Hold the phone flat, pop it straight up, catch it flat. No spin at all.';
  const turn = t.dir ? turnWord(t.dir, opts) : '';
  const spinHow = TURNS[t.spin]?.toLowerCase() || `${t.spin} degrees`;
  if (!t.flips) {
    if (t.cork) return `Spin it ${turn} for ${spinHow}, but tip the nose as you let go so it wobbles like a coin settling. It must not go upside down.`;
    return `Keep it level and spin it ${turn} for ${spinHow}. Turn from the wrist and let go early.`;
  }
  const n = ['', 'once', 'twice', 'three times'][t.flips] || `${t.flips} times`;
  const how = {
    back: `Flick the ${toe} edge up so it rolls over to the ${heel}, ${n}`,
    front: `Flick the ${heel} edge up so it rolls over to the ${toe}, ${n}`,
    wild: `Flick the top edge up and back toward you, end over end, ${n}`,
    tame: `Flick the bottom edge up so the top dives away from you, end over end, ${n}`,
  }[t.over];
  return t.spin ? `${how}, and turn it ${turn} ${spinHow} on the way.` : `${how}.`;
}
