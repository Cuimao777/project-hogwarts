// Verlet chains for tentacles, tails, manes and cloth strips.
import { qAlign } from './rig.js';

export class Chain {
  constructor(n, segLen) {
    this.n = n; this.seg = segLen;
    this.p = new Float32Array(n * 3); this.o = new Float32Array(n * 3);
    this.tgt = new Float32Array(n * 3);
  }
  set(i, x, y, z) { const k = i * 3; this.p[k] = this.o[k] = x; this.p[k + 1] = this.o[k + 1] = y; this.p[k + 2] = this.o[k + 2] = z; }
  get(i, out = [0, 0, 0]) { out[0] = this.p[i * 3]; out[1] = this.p[i * 3 + 1]; out[2] = this.p[i * 3 + 2]; return out; }
  snap() { this.p.set(this.tgt); this.o.set(this.tgt); }
  shift(dx, dy, dz) { for (let i = 0; i < this.n * 3; i += 3) { this.p[i] += dx; this.p[i + 1] += dy; this.p[i + 2] += dz; this.o[i] += dx; this.o[i + 1] += dy; this.o[i + 2] += dz; } }
  /**
   * Advance. Root is pinned to tgt[0]. o: { drag (per second), k0, k1 (spring toward target at root/tip, per second), g, follow (carry fraction of root motion) }
   */
  step(dt, o) {
    const P = this.p, O = this.o, T = this.tgt, n = this.n;
    const keep = Math.exp(-(o.drag ?? 3) * dt);
    const rx = T[0] - P[0], ry = T[1] - P[1], rz = T[2] - P[2], fol = o.follow || 0;
    P[0] = O[0] = T[0]; P[1] = O[1] = T[1]; P[2] = O[2] = T[2];
    const g = (o.g || 0) * dt * dt, k0 = o.k0 ?? 8, k1 = o.k1 ?? 1;
    const ax = (o.ax || 0) * dt * dt, az = (o.az || 0) * dt * dt;
    for (let i = 1; i < n; i++) {
      const k = i * 3, t = i / (n - 1);
      const s = 1 - Math.exp(-(k0 + (k1 - k0) * Math.sqrt(t)) * dt);
      for (let c = 0; c < 3; c++) {
        const j = k + c, r = (c === 0 ? rx : c === 1 ? ry : rz) * fol;
        const x = P[j] + r, v = (P[j] - O[j]) * keep;
        O[j] = x;
        let y = x + v + (c === 1 ? -g : c === 0 ? ax : az);
        y += (T[j] - y) * s;
        P[j] = y;
      }
    }
    this.solve(o.iters || 2, o.bend ?? 0.3);
  }
  solve(iters = 2, bend = 0.3) {
    const P = this.p, n = this.n, L = this.seg;
    for (let it = 0; it < iters; it++) {
      if (bend > 0) for (let i = 1; i < n - 1; i++) {
        const k = i * 3;
        for (let c = 0; c < 3; c++) P[k + c] += ((P[k - 3 + c] + P[k + 3 + c]) * 0.5 - P[k + c]) * bend * 0.5;
      }
      for (let i = 1; i < n; i++) {
        const k = i * 3;
        let dx = P[k] - P[k - 3], dy = P[k + 1] - P[k - 2], dz = P[k + 2] - P[k - 1];
        const d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6, f = L / d;
        P[k] = P[k - 3] + dx * f; P[k + 1] = P[k - 2] + dy * f; P[k + 2] = P[k - 1] + dz * f;
      }
    }
  }
}

/**
 * Pose bones along a polyline. bones[i] sits at pts[i]; bindDir/bindUp describe the bind frame.
 * `up` is carried along the chain by parallel transport. Returns the last up vector.
 */
export function poseChain(pose, bones, pt, bindDir, bindUp, up, scale) {
  let ux = up[0], uy = up[1], uz = up[2];
  const n = bones.length;
  for (let i = 0; i < n; i++) {
    const a = pt(Math.max(0, i - 1)), b = pt(i + 1), c = pt(i);
    let dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2];
    const l = Math.hypot(dx, dy, dz) || 1; dx /= l; dy /= l; dz /= l;
    const d = ux * dx + uy * dy + uz * dz; ux -= dx * d; uy -= dy * d; uz -= dz * d;
    const ul = Math.hypot(ux, uy, uz) || 1; ux /= ul; uy /= ul; uz /= ul;
    pose.place(bones[i], c, qAlign(bindDir, bindUp, [dx, dy, dz], [ux, uy, uz]));
    if (scale) pose.scale(bones[i], scale);
  }
}

/** Skin stops for a chain of bones evenly spaced over t in [t0,t1]. */
export function chainStops(bones, t0 = 0, t1 = 1, root) {
  const n = bones.length, s = [];
  if (root !== undefined) s.push([t0 - (t1 - t0) / n, root]);
  for (let i = 0; i < n; i++) s.push([t0 + ((i + 0.5) / n) * (t1 - t0), bones[i]]);
  return s;
}
