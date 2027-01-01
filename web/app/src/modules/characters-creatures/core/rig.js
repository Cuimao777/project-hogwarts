// Skeleton + pose evaluation. Bind rotations are identity; transforms are row-major 3x4 (12 floats).
import { clamp, sat } from './util.js';

// ---- quaternions [x,y,z,w] ----
export const qIdent = () => [0, 0, 0, 1];
export function qAxis(x, y, z, a) { const s = Math.sin(a / 2); return [x * s, y * s, z * s, Math.cos(a / 2)]; }
export function qMul(a, b) {
  return [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
    a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
}
/** Yaw (Y) then pitch (X) then roll (Z). +pitch about X tips +Z downward. */
export function qEuler(yaw, pitch = 0, roll = 0) {
  const cy = Math.cos(yaw / 2), sy = Math.sin(yaw / 2), cx = Math.cos(pitch / 2), sx = Math.sin(pitch / 2), cz = Math.cos(roll / 2), sz = Math.sin(roll / 2);
  return [cy * sx * cz + sy * cx * sz, sy * cx * cz - cy * sx * sz, cy * cx * sz - sy * sx * cz, cy * cx * cz + sy * sx * sz];
}
export function qRot(q, v) {
  const [x, y, z, w] = q, tx = 2 * (y * v[2] - z * v[1]), ty = 2 * (z * v[0] - x * v[2]), tz = 2 * (x * v[1] - y * v[0]);
  return [v[0] + w * tx + y * tz - z * ty, v[1] + w * ty + z * tx - x * tz, v[2] + w * tz + x * ty - y * tx];
}
export const qInv = (q) => [-q[0], -q[1], -q[2], q[3]];
export function qNorm(q) { const l = Math.hypot(q[0], q[1], q[2], q[3]) || 1; return [q[0] / l, q[1] / l, q[2] / l, q[3] / l]; }
export function qSlerp(a, b, t) {
  let d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3], s = 1;
  if (d < 0) { d = -d; s = -1; }
  return qNorm([a[0] + (b[0] * s - a[0]) * t, a[1] + (b[1] * s - a[1]) * t, a[2] + (b[2] * s - a[2]) * t, a[3] + (b[3] * s - a[3]) * t]);
}
/** Shortest rotation from unit vector a to unit vector b. */
export function qFromTo(a, b) {
  const d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  if (d < -0.99999) { const ax = Math.abs(a[0]) < 0.9 ? [0, -a[2], a[1]] : [-a[1], a[0], 0]; const l = Math.hypot(...ax); return [ax[0] / l, ax[1] / l, ax[2] / l, 0]; }
  return qNorm([a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0], 1 + d]);
}
/** Quaternion from basis columns X,Y,Z. */
export function qBasis(X, Y, Z) {
  const m00 = X[0], m10 = X[1], m20 = X[2], m01 = Y[0], m11 = Y[1], m21 = Y[2], m02 = Z[0], m12 = Z[1], m22 = Z[2];
  const tr = m00 + m11 + m22;
  if (tr > 0) { const s = 0.5 / Math.sqrt(tr + 1); return [(m21 - m12) * s, (m02 - m20) * s, (m10 - m01) * s, 0.25 / s]; }
  if (m00 > m11 && m00 > m22) { const s = 2 * Math.sqrt(1 + m00 - m11 - m22); return [0.25 * s, (m01 + m10) / s, (m02 + m20) / s, (m21 - m12) / s]; }
  if (m11 > m22) { const s = 2 * Math.sqrt(1 + m11 - m00 - m22); return [(m01 + m10) / s, 0.25 * s, (m12 + m21) / s, (m02 - m20) / s]; }
  const s = 2 * Math.sqrt(1 + m22 - m00 - m11); return [(m02 + m20) / s, (m12 + m21) / s, 0.25 * s, (m10 - m01) / s];
}
/** Frame whose `primary` axis (Z) follows dir and whose Y is as close as possible to up. */
export function frameZY(dir, up) {
  let l = Math.hypot(dir[0], dir[1], dir[2]) || 1; const Z = [dir[0] / l, dir[1] / l, dir[2] / l];
  let X = [up[1] * Z[2] - up[2] * Z[1], up[2] * Z[0] - up[0] * Z[2], up[0] * Z[1] - up[1] * Z[0]];
  l = Math.hypot(X[0], X[1], X[2]);
  if (l < 1e-6) { X = Math.abs(Z[0]) < 0.9 ? [0, Z[2], -Z[1]] : [-Z[2], 0, Z[0]]; l = Math.hypot(X[0], X[1], X[2]) || 1; }
  X = [X[0] / l, X[1] / l, X[2] / l];
  const Y = [Z[1] * X[2] - Z[2] * X[1], Z[2] * X[0] - Z[0] * X[2], Z[0] * X[1] - Z[1] * X[0]];
  return qBasis(X, Y, Z);
}
/** Rotation taking bind frame (d0,u0) to target frame (d1,u1). */
export const qAlign = (d0, u0, d1, u1) => qMul(frameZY(d1, u1), qInv(frameZY(d0, u0)));

export class Skeleton {
  constructor() { this.names = []; this.parent = []; this.bind = []; this.index = {}; this.mirror = []; }
  add(name, parent, pos) {
    const i = this.names.length;
    this.names.push(name); this.index[name] = i;
    this.parent.push(parent == null ? -1 : typeof parent === 'string' ? this.index[parent] : parent);
    this.bind.push([pos[0], pos[1], pos[2]]); this.mirror.push(i);
    return i;
  }
  /** Add a left/right pair; returns left (+X) index. Right is left+1. */
  pair(name, parent, pos) {
    const pl = parent == null ? -1 : typeof parent === 'string' ? this.index[parent + '.L'] ?? this.index[parent] : parent;
    const pr = parent == null ? -1 : this.mirror[pl];
    const l = this.add(name + '.L', pl, pos), r = this.add(name + '.R', pr, [-pos[0], pos[1], pos[2]]);
    this.mirror[l] = r; this.mirror[r] = l;
    return l;
  }
  i(name) { const v = this.index[name]; if (v === undefined) throw new Error('no bone ' + name); return v; }
  get count() { return this.names.length; }
  map = (b) => this.mirror[b] ?? b;
}

/** Evaluated pose: model-space rotation (quat) and position per bone. */
export class Pose {
  constructor(skel) {
    this.skel = skel; const n = (this.n = skel.count);
    this.q = new Float32Array(n * 4); this.p = new Float32Array(n * 3); this.s = new Float32Array(n * 3);
    this.lq = new Float32Array(n * 4); this.lt = new Float32Array(n * 3);
    this.abs = new Uint8Array(n);
    this.reset();
  }
  reset() {
    this.lq.fill(0); this.lt.fill(0); this.abs.fill(0); this.s.fill(1);
    for (let i = 0; i < this.n; i++) this.lq[i * 4 + 3] = 1;
    return this;
  }
  /** Local rotation relative to parent. */
  rot(i, q) { this.lq[i * 4] = q[0]; this.lq[i * 4 + 1] = q[1]; this.lq[i * 4 + 2] = q[2]; this.lq[i * 4 + 3] = q[3]; return this; }
  eul(i, yaw, pitch, roll) { return this.rot(i, qEuler(yaw, pitch, roll)); }
  move(i, x, y, z) { this.lt[i * 3] = x; this.lt[i * 3 + 1] = y; this.lt[i * 3 + 2] = z; return this; }
  scale(i, x, y = x, z = x) { this.s[i * 3] = x; this.s[i * 3 + 1] = y; this.s[i * 3 + 2] = z; return this; }
  /** Absolute model-space placement of bone i (its bind pivot goes to p). */
  place(i, p, q) { this.abs[i] = 1; this.p[i * 3] = p[0]; this.p[i * 3 + 1] = p[1]; this.p[i * 3 + 2] = p[2]; this.q[i * 4] = q[0]; this.q[i * 4 + 1] = q[1]; this.q[i * 4 + 2] = q[2]; this.q[i * 4 + 3] = q[3]; return this; }
  getQ(i) { return [this.q[i * 4], this.q[i * 4 + 1], this.q[i * 4 + 2], this.q[i * 4 + 3]]; }
  getP(i) { return [this.p[i * 3], this.p[i * 3 + 1], this.p[i * 3 + 2]]; }
  /** Transform a bind-space point by bone i. */
  xf(i, v) {
    const b = this.skel.bind[i], r = qRot(this.getQ(i), [(v[0] - b[0]) * this.s[i * 3], (v[1] - b[1]) * this.s[i * 3 + 1], (v[2] - b[2]) * this.s[i * 3 + 2]]);
    return [r[0] + this.p[i * 3], r[1] + this.p[i * 3 + 1], r[2] + this.p[i * 3 + 2]];
  }
  evalBone(i) {
    if (this.abs[i]) return;
    const S = this.skel, par = S.parent[i], b = S.bind[i], Q = this.q, P = this.p, L = this.lq, T = this.lt;
    const lx = L[i * 4], ly = L[i * 4 + 1], lz = L[i * 4 + 2], lw = L[i * 4 + 3];
    if (par < 0) {
      Q[i * 4] = lx; Q[i * 4 + 1] = ly; Q[i * 4 + 2] = lz; Q[i * 4 + 3] = lw;
      P[i * 3] = b[0] + T[i * 3]; P[i * 3 + 1] = b[1] + T[i * 3 + 1]; P[i * 3 + 2] = b[2] + T[i * 3 + 2];
      return;
    }
    const pb = S.bind[par], x = Q[par * 4], y = Q[par * 4 + 1], z = Q[par * 4 + 2], w = Q[par * 4 + 3];
    const vx = b[0] - pb[0] + T[i * 3], vy = b[1] - pb[1] + T[i * 3 + 1], vz = b[2] - pb[2] + T[i * 3 + 2];
    const tx = 2 * (y * vz - z * vy), ty = 2 * (z * vx - x * vz), tz = 2 * (x * vy - y * vx);
    P[i * 3] = P[par * 3] + vx + w * tx + y * tz - z * ty;
    P[i * 3 + 1] = P[par * 3 + 1] + vy + w * ty + z * tx - x * tz;
    P[i * 3 + 2] = P[par * 3 + 2] + vz + w * tz + x * ty - y * tx;
    Q[i * 4] = w * lx + x * lw + y * lz - z * ly; Q[i * 4 + 1] = w * ly - x * lz + y * lw + z * lx;
    Q[i * 4 + 2] = w * lz + x * ly - y * lx + z * lw; Q[i * 4 + 3] = w * lw - x * lx - y * ly - z * lz;
  }
  evaluate(from = 0, to = this.n) { for (let i = from; i < to; i++) this.evalBone(i); return this; }
  /** Set model rotation of bone i keeping its FK position. */
  orient(i, q) { this.abs[i] = 0; this.evalBone(i); this.abs[i] = 1; this.q[i * 4] = q[0]; this.q[i * 4 + 1] = q[1]; this.q[i * 4 + 2] = q[2]; this.q[i * 4 + 3] = q[3]; }

  /** Write skinning matrices into a Float32Array at float offset o. */
  write(out, o) {
    const Q = this.q, P = this.p, S = this.s, B = this.skel.bind;
    for (let i = 0; i < this.n; i++, o += 12) {
      const x = Q[i * 4], y = Q[i * 4 + 1], z = Q[i * 4 + 2], w = Q[i * 4 + 3], sx = S[i * 3], sy = S[i * 3 + 1], sz = S[i * 3 + 2];
      const m00 = (1 - 2 * (y * y + z * z)) * sx, m01 = 2 * (x * y - w * z) * sy, m02 = 2 * (x * z + w * y) * sz;
      const m10 = 2 * (x * y + w * z) * sx, m11 = (1 - 2 * (x * x + z * z)) * sy, m12 = 2 * (y * z - w * x) * sz;
      const m20 = 2 * (x * z - w * y) * sx, m21 = 2 * (y * z + w * x) * sy, m22 = (1 - 2 * (x * x + y * y)) * sz;
      const b = B[i];
      out[o] = m00; out[o + 1] = m01; out[o + 2] = m02; out[o + 3] = P[i * 3] - (m00 * b[0] + m01 * b[1] + m02 * b[2]);
      out[o + 4] = m10; out[o + 5] = m11; out[o + 6] = m12; out[o + 7] = P[i * 3 + 1] - (m10 * b[0] + m11 * b[1] + m12 * b[2]);
      out[o + 8] = m20; out[o + 9] = m21; out[o + 10] = m22; out[o + 11] = P[i * 3 + 2] - (m20 * b[0] + m21 * b[1] + m22 * b[2]);
    }
  }
}

/** Two-bone IK. Returns the middle joint position. pole = direction hint for the bend. */
export function ik2(a, target, l1, l2, pole) {
  let dx = target[0] - a[0], dy = target[1] - a[1], dz = target[2] - a[2];
  let d = Math.hypot(dx, dy, dz) || 1e-6;
  dx /= d; dy /= d; dz /= d;
  const dc = clamp(d, Math.abs(l1 - l2) + 1e-4, (l1 + l2) * 0.9995);
  const x = (l1 * l1 - l2 * l2 + dc * dc) / (2 * dc), h = Math.sqrt(Math.max(0, l1 * l1 - x * x));
  const pd = pole[0] * dx + pole[1] * dy + pole[2] * dz;
  let px = pole[0] - dx * pd, py = pole[1] - dy * pd, pz = pole[2] - dz * pd;
  const pl = Math.hypot(px, py, pz) || 1; px /= pl; py /= pl; pz /= pl;
  return { mid: [a[0] + dx * x + px * h, a[1] + dy * x + py * h, a[2] + dz * x + pz * h], end: [a[0] + dx * dc, a[1] + dy * dc, a[2] + dz * dc] };
}

/** Write an instance transform (row-major 3x4) from position, quaternion, scale. */
export function writeInstance(f, o, p, q, s = 1, sy = s, sz = s) {
  const x = q[0], y = q[1], z = q[2], w = q[3];
  f[o] = (1 - 2 * (y * y + z * z)) * s; f[o + 1] = 2 * (x * y - w * z) * sy; f[o + 2] = 2 * (x * z + w * y) * sz; f[o + 3] = p[0];
  f[o + 4] = 2 * (x * y + w * z) * s; f[o + 5] = (1 - 2 * (x * x + z * z)) * sy; f[o + 6] = 2 * (y * z - w * x) * sz; f[o + 7] = p[1];
  f[o + 8] = 2 * (x * z - w * y) * s; f[o + 9] = 2 * (y * z + w * x) * sy; f[o + 10] = (1 - 2 * (x * x + y * y)) * sz; f[o + 11] = p[2];
}
