// Forward kinematics with analytic two-bone IK for the harness.
import { m4, v3, clamp } from '../../../engine/math.js';
import { B, NB, PARENT, JOINT } from './model.js';

// rotation helpers producing 3x3 in a mat4
const tmpR = new Float32Array(16);

export class Rig {
  constructor() {
    this.W = Array.from({ length: NB }, () => m4.create()); // posed world (model-space) transform of each joint frame: maps bind space -> posed space
    this.rot = new Float32Array(NB * 3);
    this.off = [0, 0, 0];
  }
  reset() { this.rot.fill(0); this.off[0] = this.off[1] = this.off[2] = 0; }
  r(b, x = 0, y = 0, z = 0) { this.rot[b * 3] += x; this.rot[b * 3 + 1] += y; this.rot[b * 3 + 2] += z; }
  /** skin(b) = skin(parent) * T(j) * R * T(-j) */
  fk(b) {
    const j = JOINT[b], o = b * 3;
    m4.compose([0, 0, 0], [this.rot[o], this.rot[o + 1], this.rot[o + 2]], 1, tmpR);
    // translate so that rotation pivots about j
    tmpR[12] = j[0] - (tmpR[0] * j[0] + tmpR[4] * j[1] + tmpR[8] * j[2]);
    tmpR[13] = j[1] - (tmpR[1] * j[0] + tmpR[5] * j[1] + tmpR[9] * j[2]);
    tmpR[14] = j[2] - (tmpR[2] * j[0] + tmpR[6] * j[1] + tmpR[10] * j[2]);
    const p = PARENT[b];
    if (p < 0) { tmpR[12] += this.off[0]; tmpR[13] += this.off[1]; tmpR[14] += this.off[2]; this.W[b].set(tmpR); }
    else m4.multiply(this.W[p], tmpR, this.W[b]);
  }
  pos(b) { return m4.transformPoint(this.W[b], JOINT[b]); }

  /** Solve a two-bone chain so that joint c reaches target. pole hints the bend direction. */
  ik(a, b, c, target, pole) {
    const S = m4.transformPoint(this.W[PARENT[a]], JOINT[a]);
    const A0 = JOINT[a], B0 = JOINT[b], C0 = JOINT[c];
    const l1 = v3.dist(A0, B0), l2 = v3.dist(B0, C0);
    let d = v3.sub(target, S); let L = v3.len(d);
    const dir = v3.scale(d, 1 / (L || 1));
    L = clamp(L, Math.abs(l1 - l2) + 0.01, (l1 + l2) * 0.999);
    const x = (l1 * l1 - l2 * l2 + L * L) / (2 * L), h = Math.sqrt(Math.max(0, l1 * l1 - x * x));
    let n = v3.mad(pole, dir, -v3.dot(pole, dir)); n = v3.norm(n);
    const E = v3.add(v3.mad(S, dir, x), v3.scale(n, h)), T = v3.mad(S, dir, L);
    // reference bend axis in bind space
    const ref = this.ref || [0, 0, 1];
    this.W[a].set(align(A0, B0, S, E, ref, n));
    this.W[b].set(align(B0, C0, E, T, ref, n));
    return T;
  }
  /** Place bone c rigidly: bind point c0 maps to p with rotation matrix R (3x3 in mat4). */
  place(c, p, R, pivot = JOINT[c]) {
    const M = this.W[c]; M.set(R);
    M[12] = p[0] - (R[0] * pivot[0] + R[4] * pivot[1] + R[8] * pivot[2]);
    M[13] = p[1] - (R[1] * pivot[0] + R[5] * pivot[1] + R[9] * pivot[2]);
    M[14] = p[2] - (R[2] * pivot[0] + R[6] * pivot[1] + R[10] * pivot[2]);
  }
}

function basis(d, ref) {
  const y = v3.norm(d);
  let x = v3.cross(y, ref); if (v3.len(x) < 1e-4) x = v3.cross(y, [1, 0, 0]);
  x = v3.norm(x); const z = v3.cross(x, y);
  return [x, y, z];
}
const out = new Float32Array(16);
/** Matrix mapping segment a0->b0 onto a1->b1. */
function align(a0, b0, a1, b1, ref0, ref1) {
  const [x0, y0, z0] = basis(v3.sub(b0, a0), ref0), [x1, y1, z1] = basis(v3.sub(b1, a1), ref1);
  // R = F1 * F0^T
  for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) out[c * 4 + r] = x1[r] * x0[c] + y1[r] * y0[c] + z1[r] * z0[c];
  out[3] = out[7] = out[11] = 0; out[15] = 1;
  for (let r = 0; r < 3; r++) out[12 + r] = a1[r] - (out[r] * a0[0] + out[4 + r] * a0[1] + out[8 + r] * a0[2]);
  return out;
}
export function frameFrom(y, zHint) { // rotation taking +Y to y and +Z toward zHint
  const Y = v3.norm(y); let X = v3.cross(Y, zHint); if (v3.len(X) < 1e-4) X = [1, 0, 0]; X = v3.norm(X); const Z = v3.cross(X, Y);
  return new Float32Array([X[0], X[1], X[2], 0, Y[0], Y[1], Y[2], 0, Z[0], Z[1], Z[2], 0, 0, 0, 0, 1]);
}
export { B };
