// Small quaternion and vector helpers. Quaternions are [w, x, y, z] and map
// body coordinates to world coordinates. World: z is up. Body (device frame):
// x to the right edge, y to the top edge, z out of the screen.

export const DEG = 180 / Math.PI;
export const RAD = Math.PI / 180;

export const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
export const lerp = (a, b, t) => a + (b - a) * t;

export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
export const len = (a) => Math.hypot(a[0], a[1], a[2]);
export const scale = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
export const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const unit = (a) => {
  const l = len(a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};

export const qIdentity = () => [1, 0, 0, 0];
export const qConj = (q) => [q[0], -q[1], -q[2], -q[3]];

export function qMul(a, b) {
  return [
    a[0] * b[0] - a[1] * b[1] - a[2] * b[2] - a[3] * b[3],
    a[0] * b[1] + a[1] * b[0] + a[2] * b[3] - a[3] * b[2],
    a[0] * b[2] - a[1] * b[3] + a[2] * b[0] + a[3] * b[1],
    a[0] * b[3] + a[1] * b[2] - a[2] * b[1] + a[3] * b[0],
  ];
}

export function qNormalize(q) {
  const l = Math.hypot(q[0], q[1], q[2], q[3]) || 1;
  return [q[0] / l, q[1] / l, q[2] / l, q[3] / l];
}

export function qFromAxisAngle(axis, angle) {
  const [x, y, z] = unit(axis);
  const s = Math.sin(angle / 2);
  return [Math.cos(angle / 2), x * s, y * s, z * s];
}

// Rotate a body vector into the world.
export function qRotate(q, v) {
  const [w, x, y, z] = q;
  const tx = 2 * (y * v[2] - z * v[1]);
  const ty = 2 * (z * v[0] - x * v[2]);
  const tz = 2 * (x * v[1] - y * v[0]);
  return [
    v[0] + w * tx + y * tz - z * ty,
    v[1] + w * ty + z * tx - x * tz,
    v[2] + w * tz + x * ty - y * tx,
  ];
}

export const qRotateInv = (q, v) => qRotate(qConj(q), v);

// World "up" seen from the body. This is what an accelerometer reads at rest.
export const upInBody = (q) => qRotateInv(q, [0, 0, 1]);

// One gyro step: body rates in rad/s held for dt seconds.
export function qIntegrate(q, w, dt) {
  const m = len(w);
  const a = m * dt;
  if (a < 1e-9) return q;
  const s = Math.sin(a / 2) / m;
  return qNormalize(qMul(q, [Math.cos(a / 2), w[0] * s, w[1] * s, w[2] * s]));
}

export function qSlerp(a, b, t) {
  let d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3];
  let s = 1;
  if (d < 0) { d = -d; s = -1; }
  let ka = 1 - t;
  let kb = t;
  if (d < 0.9995) {
    const th = Math.acos(d);
    const sn = Math.sin(th);
    ka = Math.sin((1 - t) * th) / sn;
    kb = Math.sin(t * th) / sn;
  }
  kb *= s;
  return qNormalize([
    a[0] * ka + b[0] * kb,
    a[1] * ka + b[1] * kb,
    a[2] * ka + b[2] * kb,
    a[3] * ka + b[3] * kb,
  ]);
}

// Heading of the nose (body y) in the ground plane, radians, 0 = world +y,
// counter-clockwise positive when seen from above.
export function heading(q) {
  const n = qRotate(q, [0, 1, 0]);
  return Math.atan2(-n[0], n[1]);
}

export const yawQuat = (a) => [Math.cos(a / 2), 0, 0, Math.sin(a / 2)];

// Attitude with a given "up" reading and the nose pointing to `head`.
export function attitudeFromUp(upBody, head = 0) {
  const u = unit(upBody);
  const c = u[2];
  let q;
  if (c < -0.9999) q = [0, 1, 0, 0];
  else {
    // Shortest rotation that takes u to +z.
    const ax = cross(u, [0, 0, 1]);
    q = qNormalize([1 + c, ax[0], ax[1], ax[2]]);
  }
  return qNormalize(qMul(yawQuat(head - heading(q)), q));
}

export const wrapPi = (a) => {
  let x = (a + Math.PI) % (2 * Math.PI);
  if (x < 0) x += 2 * Math.PI;
  return x - Math.PI;
};
