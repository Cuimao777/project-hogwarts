// Packs a Geo into the engine vertex layout and the creature side tables. Runs on either thread.
import { computeTangents, computeBounds } from '../../../engine/geometry.js';

const u8 = (x) => (x <= 0 ? 0 : x >= 1 ? 255 : (x * 255 + 0.5) | 0);
const s8 = (x) => (Math.round(Math.max(-1, Math.min(1, x)) * 127)) & 255;
const pk = (a, b, c, d) => (u8(a) | (u8(b) << 8) | (u8(c) << 16) | (u8(d) << 24)) >>> 0;

/** Material slots hold the class index and indices are relative; CreatureRenderer.mesh() rebases them. */
export function packGeo(g) {
  const n = g.n;
  const buf = new ArrayBuffer(Math.max(1, n) * 64), f = new Float32Array(buf), u = new Uint32Array(buf);
  const V = new Uint32Array(n * 4);
  let nm = 0;
  if (g.morph) for (let i = 0; i < n; i++) if (g.morph[i]) nm++;
  const M = nm ? new Float32Array(nm * 8) : null;
  let mc = 0;
  for (let i = 0; i < n; i++) {
    const k = i * 16;
    f[k] = g.P[i * 3]; f[k + 1] = g.P[i * 3 + 1]; f[k + 2] = g.P[i * 3 + 2];
    u[k + 3] = g.CL[i];
    f[k + 4] = g.N[i * 3]; f[k + 5] = g.N[i * 3 + 1]; f[k + 6] = g.N[i * 3 + 2];
    u[k + 7] = pk(g.E[i * 4], g.E[i * 4 + 1], g.E[i * 4 + 2], g.E[i * 4 + 3]);
    f[k + 8] = g.UV[i * 2]; f[k + 9] = g.UV[i * 2 + 1];
    u[k + 10] = pk(g.C[i * 4], g.C[i * 4 + 1], g.C[i * 4 + 2], g.C[i * 4 + 3]);
    const tx = g.T[i * 4], ty = g.T[i * 4 + 1], tz = g.T[i * 4 + 2];
    if (tx || ty || tz) u[k + 11] = (s8(tx) | (s8(ty) << 8) | (s8(tz) << 16) | (s8(g.T[i * 4 + 3] < 0 ? -1 : 1) << 24)) >>> 0;
    f[k + 14] = i; f[k + 15] = g.PR[i];
    const b = i * 4, j = i * 4;
    V[b] = (g.B[j] | (g.B[j + 1] << 8) | (g.B[j + 2] << 16) | (g.B[j + 3] << 24)) >>> 0;
    let w0 = g.W[j], w1 = g.W[j + 1], w2 = g.W[j + 2], w3 = g.W[j + 3]; const ws = w0 + w1 + w2 + w3;
    if (ws > 0) { w0 /= ws; w1 /= ws; w2 /= ws; w3 /= ws; } else w0 = 1;
    V[b + 1] = pk(w0, w1, w2, w3);
    let mi = 0;
    const mo = g.morph && g.morph[i];
    if (mo) { M.set(mo, mc * 8); mi = ++mc; }
    V[b + 2] = ((g.KD[i * 2] & 31) | ((g.KD[i * 2 + 1] & 31) << 5) | (mi << 10)) >>> 0;
    V[b + 3] = pk(g.Q[j], g.Q[j + 1], g.Q[j + 2], g.Q[j + 3]);
  }
  const indices = new Uint32Array(g.idx);
  computeTangents(buf, indices, n);
  return { packed: true, n, buf, V, M, indices, bounds: computeBounds(buf, n) };
}
export const packTransfer = (p) => [p.buf, p.V.buffer, p.indices.buffer, ...(p.M ? [p.M.buffer] : [])];
