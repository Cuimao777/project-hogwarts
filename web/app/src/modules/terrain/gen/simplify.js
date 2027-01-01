// Quadric edge-collapse simplification for baked rock. Open borders stay locked so that
// neighbouring chunks keep meeting exactly. (Adapted from the castle sculpture kit.)
const NB = 1024;
class Simplifier {
  constructor(M, weight, lock) {
    this.lock = lock;
    const nv = M.P.length / 3, nt = M.I.length / 3;
    this.nv = nv; this.nt = nt; this.live = nt;
    const P = (this.P = Float64Array.from(M.P)), T = (this.T = Int32Array.from(M.I));
    this.dead = new Uint8Array(nt);
    const Q = (this.Q = new Float64Array(nv * 10));
    // corner-linked adjacency: for each corner, next corner around the same vertex
    const head = (this.head = new Int32Array(nv).fill(-1)), next = (this.next = new Int32Array(nt * 3));
    for (let i = 0; i < nt * 3; i++) { const v = T[i]; next[i] = head[v]; head[v] = i; }
    const W = new Float32Array(nv).fill(1);
    if (weight) for (let i = 0; i < nv; i++) W[i] = weight(P[i * 3], P[i * 3 + 1], P[i * 3 + 2], i);
    let area = 0;
    const fa = new Float64Array(nt * 4);
    for (let t = 0; t < nt; t++) {
      const a = T[t * 3] * 3, b = T[t * 3 + 1] * 3, c = T[t * 3 + 2] * 3;
      const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      const l = Math.sqrt(nx * nx + ny * ny + nz * nz); if (l < 1e-30) continue;
      area += l; fa[t * 4] = nx / l; fa[t * 4 + 1] = ny / l; fa[t * 4 + 2] = nz / l; fa[t * 4 + 3] = l;
    }
    const sc = (this.scale = Math.sqrt(area / Math.max(1, nt)) || 1), inv = 1 / (sc * sc);
    for (let t = 0; t < nt; t++) {
      const l = fa[t * 4 + 3]; if (!l) continue;
      const nx = fa[t * 4], ny = fa[t * 4 + 1], nz = fa[t * 4 + 2], a = T[t * 3] * 3, d = -(nx * P[a] + ny * P[a + 1] + nz * P[a + 2]);
      for (let e = 0; e < 3; e++) { const v = T[t * 3 + e]; addQ(Q, v * 10, nx, ny, nz, d, l * inv * W[v]); }
    }
    for (let v = 0; v < nv; v++) {
      const x = P[v * 3], y = P[v * 3 + 1], z = P[v * 3 + 2], w = 0.03 * W[v], o = v * 10;
      Q[o] += w; Q[o + 3] -= w * x; Q[o + 4] += w; Q[o + 6] -= w * y; Q[o + 7] += w; Q[o + 8] -= w * z; Q[o + 9] += w * (x * x + y * y + z * z);
    }
    this.stamp = new Int32Array(nv); this.mark = new Int32Array(nv); this.markId = 0;
    this.gone = new Uint8Array(nv);
    this.A = M.A ? Float32Array.from(M.A) : null; this.N = M.N ? Float32Array.from(M.N) : null;
    // buckets
    this.bh = new Int32Array(NB).fill(-1); this.bmin = 0;
    this.cap = nt * 4; this.ea = new Int32Array(this.cap); this.eb = new Int32Array(this.cap); this.es = new Int32Array(this.cap); this.en = new Int32Array(this.cap); this.ne = 0;
    this.lq = 1 / (sc * sc);
    this.out = new Float64Array(4);
    for (let t = 0; t < nt; t++) for (let e = 0; e < 3; e++) {
      const a = T[t * 3 + e], b = T[t * 3 + (e === 2 ? 0 : e + 1)];
      let shared = 0;
      for (let c = head[a]; c >= 0; c = next[c]) { const f = c - (c % 3); if (T[f] === b || T[f + 1] === b || T[f + 2] === b) shared++; }
      if (shared === 1) {
        const a3 = a * 3, b3 = b * 3, ex = P[b3] - P[a3], ey = P[b3 + 1] - P[a3 + 1], ez = P[b3 + 2] - P[a3 + 2];
        const fx = fa[t * 4], fy = fa[t * 4 + 1], fz = fa[t * 4 + 2];
        let nx = ey * fz - ez * fy, ny = ez * fx - ex * fz, nz = ex * fy - ey * fx; const l = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
        nx /= l; ny /= l; nz /= l; const d = -(nx * P[a3] + ny * P[a3 + 1] + nz * P[a3 + 2]);
        addQ(Q, a * 10, nx, ny, nz, d, 6); addQ(Q, b * 10, nx, ny, nz, d, 6);
        this._push(a, b);
      } else if (a < b) this._push(a, b);
    }
  }
  _bucket(err) { const b = ((Math.log(err * this.lq + 1e-7) + 16) * 32) | 0; return b < 0 ? 0 : b >= NB ? NB - 1 : b; }
  _cost(a, b) {
    const Q = this.Q, P = this.P, i = a * 10, j = b * 10, a3 = a * 3, b3 = b * 3;
    const q0 = Q[i] + Q[j], q1 = Q[i + 1] + Q[j + 1], q2 = Q[i + 2] + Q[j + 2], q3 = Q[i + 3] + Q[j + 3], q4 = Q[i + 4] + Q[j + 4], q5 = Q[i + 5] + Q[j + 5], q6 = Q[i + 6] + Q[j + 6], q7 = Q[i + 7] + Q[j + 7], q8 = Q[i + 8] + Q[j + 8], q9 = Q[i + 9] + Q[j + 9];
    const ex = P[b3] - P[a3], ey = P[b3 + 1] - P[a3 + 1], ez = P[b3 + 2] - P[a3 + 2];
    // optimal point along the edge: minimise q(A + t e)
    const ax = P[a3], ay = P[a3 + 1], az = P[a3 + 2];
    const gx = q0 * ax + q1 * ay + q2 * az + q3, gy = q1 * ax + q4 * ay + q5 * az + q6, gz = q2 * ax + q5 * ay + q7 * az + q8;
    const hx = q0 * ex + q1 * ey + q2 * ez, hy = q1 * ex + q4 * ey + q5 * ez, hz = q2 * ex + q5 * ey + q7 * ez;
    const den = ex * hx + ey * hy + ez * hz;
    let t = den > 1e-20 ? -(ex * gx + ey * gy + ez * gz) / den : 0.5; t = t < 0 ? 0 : t > 1 ? 1 : t;
    const x = ax + ex * t, y = ay + ey * t, z = az + ez * t, o = this.out; o[0] = x; o[1] = y; o[2] = z; o[3] = t;
    const err = x * (q0 * x + 2 * q1 * y + 2 * q2 * z + 2 * q3) + y * (q4 * y + 2 * q5 * z + 2 * q6) + z * (q7 * z + 2 * q8) + q9;
    return (err > 0 ? err : 0) + (ex * ex + ey * ey + ez * ez) * 2e-3;
  }
  _push(a, b, bk = -1) {
    if (bk < 0) bk = this._bucket(this._cost(a, b));
    if (this.ne >= this.cap) this._gc();
    const e = this.ne++;
    this.ea[e] = a; this.eb[e] = b; this.es[e] = this.stamp[a] + this.stamp[b]; this.en[e] = this.bh[bk]; this.bh[bk] = e;
    if (bk < this.bmin) this.bmin = bk;
  }
  _gc() {
    const cap = this.cap * 2, ea = new Int32Array(cap), eb = new Int32Array(cap), es = new Int32Array(cap), en = new Int32Array(cap);
    let n = 0;
    for (let k = 0; k < NB; k++) {
      let e = this.bh[k]; this.bh[k] = -1;
      while (e >= 0) { const a = this.ea[e], b = this.eb[e]; if (!this.gone[a] && !this.gone[b] && this.es[e] === this.stamp[a] + this.stamp[b]) { ea[n] = a; eb[n] = b; es[n] = this.es[e]; en[n] = this.bh[k]; this.bh[k] = n++; } e = this.en[e]; }
    }
    this.cap = cap; this.ea = ea; this.eb = eb; this.es = es; this.en = en; this.ne = n;
  }
  _ok(v, other, x, y, z) {
    const T = this.T, P = this.P, next = this.next, v3 = v * 3;
    for (let c = this.head[v]; c >= 0; c = next[c]) {
      const f = c - (c % 3), k = c - f, b = T[f + (k === 2 ? 0 : k + 1)], d = T[f + (k === 0 ? 2 : k - 1)];
      if (b === other || d === other) continue;
      const b3 = b * 3, c3 = d * 3;
      const ux = P[b3] - x, uy = P[b3 + 1] - y, uz = P[b3 + 2] - z, vx = P[c3] - x, vy = P[c3 + 1] - y, vz = P[c3 + 2] - z;
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      const px = P[b3] - P[v3], py = P[b3 + 1] - P[v3 + 1], pz = P[b3 + 2] - P[v3 + 2], qx = P[c3] - P[v3], qy = P[c3 + 1] - P[v3 + 1], qz = P[c3 + 2] - P[v3 + 2];
      const ox = py * qz - pz * qy, oy = pz * qx - px * qz, oz = px * qy - py * qx;
      const dt = nx * ox + ny * oy + nz * oz;
      if (dt <= 0) return false;
      if (dt * dt < 0.1 * (nx * nx + ny * ny + nz * nz) * (ox * ox + oy * oy + oz * oz)) return false;
    }
    return true;
  }
  _unlink(v, c) {
    let p = -1, q = this.head[v];
    while (q >= 0 && q !== c) { p = q; q = this.next[q]; }
    if (q < 0) return;
    if (p < 0) this.head[v] = this.next[q]; else this.next[p] = this.next[q];
  }
  reduce(target) {
    const T = this.T, P = this.P, Q = this.Q, head = this.head, next = this.next, mark = this.mark, stamp = this.stamp;
    const retry = [];
    while (this.live > target) {
      while (this.bmin < NB && this.bh[this.bmin] < 0) this.bmin++;
      if (this.bmin >= NB) { if (!retry.length) break; for (let i = 0; i < retry.length; i += 2) if (!this.gone[retry[i]] && !this.gone[retry[i + 1]]) this._push(retry[i], retry[i + 1]); retry.length = 0; if (this._retried === this.live) break; this._retried = this.live; continue; }
      const e = this.bh[this.bmin]; this.bh[this.bmin] = this.en[e];
      const a = this.ea[e], b = this.eb[e];
      if (this.gone[a] || this.gone[b] || this.es[e] !== stamp[a] + stamp[b]) continue;
      if (this.lock[a] || this.lock[b]) continue;
      const cost = this._cost(a, b), bk = this._bucket(cost);
      if (bk > this.bmin + 8) { this._push(a, b, bk); continue; }
      const x = this.out[0], y = this.out[1], z = this.out[2];
      if (!this._ok(a, b, x, y, z) || !this._ok(b, a, x, y, z)) { retry.push(a, b); continue; }
      // remove shared faces
      let c = head[a], prev = -1;
      while (c >= 0) {
        const nc = next[c], f = c - (c % 3);
        if (T[f] === b || T[f + 1] === b || T[f + 2] === b) {
          this.dead[f / 3] = 1; this.live--;
          for (let k = f; k < f + 3; k++) if (T[k] !== a) this._unlink(T[k], k);
          if (prev < 0) head[a] = nc; else next[prev] = nc;
        } else prev = c;
        c = nc;
      }
      c = head[b];
      while (c >= 0) { const nc = next[c]; T[c] = a; next[c] = head[a]; head[a] = c; c = nc; }
      head[b] = -1; this.gone[b] = 1;
      if (this.A) { const A = this.A, t = this.out[3]; for (let i = 0; i < 4; i++) A[a * 4 + i] += (A[b * 4 + i] - A[a * 4 + i]) * t; if (this.N) for (let i = 0; i < 3; i++) this.N[a * 3 + i] += (this.N[b * 3 + i] - this.N[a * 3 + i]) * t; }
      P[a * 3] = x; P[a * 3 + 1] = y; P[a * 3 + 2] = z;
      for (let i = 0; i < 10; i++) Q[a * 10 + i] += Q[b * 10 + i];
      stamp[a]++;
      const id = ++this.markId; mark[a] = id;
      for (c = head[a]; c >= 0; c = next[c]) { const f = c - (c % 3); for (let k = f; k < f + 3; k++) { const w = T[k]; if (mark[w] !== id) { mark[w] = id; this._push(a, w); } } }
    }
    for (let i = 0; i < retry.length; i += 2) if (!this.gone[retry[i]] && !this.gone[retry[i + 1]]) this._push(retry[i], retry[i + 1]);
    const I = new Uint32Array(this.live * 3); let n = 0;
    for (let t = 0; t < this.nt; t++) if (!this.dead[t]) { const a = T[t * 3], b = T[t * 3 + 1], c = T[t * 3 + 2]; if (a !== b && b !== c && a !== c) { I[n++] = a; I[n++] = b; I[n++] = c; } }
    if (!this.A) return compact(P, I.subarray(0, n));
    const map = new Int32Array(this.nv).fill(-1), nI = new Uint32Array(n); let m = 0;
    for (let i = 0; i < n; i++) { const v = I[i]; if (map[v] < 0) map[v] = m++; nI[i] = map[v]; }
    const nP = new Float32Array(m * 3), nA = new Float32Array(m * 4), nN = this.N ? new Float32Array(m * 3) : null;
    for (let v = 0; v < this.nv; v++) { const k = map[v]; if (k < 0) continue; for (let c = 0; c < 3; c++) nP[k * 3 + c] = P[v * 3 + c]; for (let c = 0; c < 4; c++) nA[k * 4 + c] = this.A[v * 4 + c]; if (nN) for (let c = 0; c < 3; c++) nN[k * 3 + c] = this.N[v * 3 + c]; }
    return { P: nP, I: nI, A: nA, N: nN };
  }
}
function addQ(Q, o, a, b, c, d, w) {
  Q[o] += w * a * a; Q[o + 1] += w * a * b; Q[o + 2] += w * a * c; Q[o + 3] += w * a * d;
  Q[o + 4] += w * b * b; Q[o + 5] += w * b * c; Q[o + 6] += w * b * d;
  Q[o + 7] += w * c * c; Q[o + 8] += w * c * d; Q[o + 9] += w * d * d;
}

function compact(P, I) {
  const map = new Int32Array(P.length / 3).fill(-1), nI = new Uint32Array(I.length); let m = 0;
  for (let i = 0; i < I.length; i++) { const v = I[i]; if (map[v] < 0) map[v] = m++; nI[i] = map[v]; }
  const nP = new Float32Array(m * 3);
  for (let v = 0; v < map.length; v++) { const k = map[v]; if (k >= 0) { nP[k * 3] = P[v * 3]; nP[k * 3 + 1] = P[v * 3 + 1]; nP[k * 3 + 2] = P[v * 3 + 2]; } }
  return { P: nP, I: nI };
}

/** Reduce a mesh to about `ratio` of its triangles. Returns { pos, idx }. */
export function simplify(pos, idx, ratio) {
  const M = compact(pos, idx), nv = M.P.length / 3;
  const o = [M.P[0], M.P[1], M.P[2]], L = new Float64Array(M.P.length);
  for (let i = 0; i < L.length; i++) L[i] = M.P[i] - o[i % 3];
  const cnt = new Map(), I = M.I;
  for (let t = 0; t < I.length; t += 3) for (let e = 0; e < 3; e++) { const a = I[t + e], b = I[t + (e + 1) % 3], k = a < b ? a * 4194304 + b : b * 4194304 + a; cnt.set(k, (cnt.get(k) || 0) + 1); }
  const lock = new Uint8Array(nv);
  for (const [k, c] of cnt) if (c !== 2) { lock[Math.floor(k / 4194304)] = 1; lock[k % 4194304] = 1; }
  const r = new Simplifier({ P: L, I }, null, lock).reduce(Math.floor((I.length / 3) * ratio));
  for (let i = 0; i < r.P.length; i++) r.P[i] += o[i % 3];
  return { pos: r.P, idx: r.I };
}
