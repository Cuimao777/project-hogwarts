// Decoders for the reduced terrain and cliff data embedded in the lite build.
// Shared with the build script, which uses the same predictors to encode.

// ---------------------------------------------------------------- container
export function readContainer(buf) {
  const u8 = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  const hl = new DataView(u8.buffer, u8.byteOffset, u8.byteLength).getUint32(0, true);
  const head = JSON.parse(new TextDecoder().decode(u8.subarray(4, 4 + hl)));
  const base = 4 + hl;
  const get = (r) => u8.subarray(base + r[0], base + r[0] + r[1]);
  return { head, get };
}

// ---------------------------------------------------------------- grids
const med = (a, b, c) => { const p = a + b - c, lo = a < b ? a : b, hi = a < b ? b : a; return p < lo ? lo : p > hi ? hi : p; };

/** Gradient-predicted 16-bit grid of w x h, residuals in two byte planes. */
export function decodeGrid16(src, w, h) {
  const N = w * h, q = new Int32Array(N);
  for (let j = 0, k = 0; j < h; j++) for (let i = 0; i < w; i++, k++) {
    const a = i ? q[k - 1] : j ? q[k - w] : 0, b = j ? q[k - w] : a, c = i && j ? q[k - w - 1] : b;
    const z = src[k] | (src[N + k] << 8);
    q[k] = med(a, b, c) + ((z >>> 1) ^ -(z & 1));
  }
  return q;
}
export function decodeGrid8(src, w, h) {
  const q = new Uint8Array(w * h);
  for (let j = 0, k = 0; j < h; j++) for (let i = 0; i < w; i++, k++) {
    const a = i ? q[k - 1] : j ? q[k - w] : 0, b = j ? q[k - w] : a, c = i && j ? q[k - w - 1] : b;
    const z = src[k];
    q[k] = (med(a, b, c) + ((z >>> 1) ^ -(z & 1))) & 255;
  }
  return q;
}
export const predict = med;

const cr = (a, b, c, d, t) => b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));

/** Upsample a square grid by an integer factor (separable Catmull-Rom). */
export function upsample(src, n, f, smooth = true) {
  if (f === 1) return src;
  const m = (n - 1) * f + 1, tmp = new Float32Array(m * n), out = new Float32Array(m * m);
  const at = (a, b, c, d, t) => (smooth ? cr(a, b, c, d, t) : b + (c - b) * t);
  for (let j = 0; j < n; j++) {
    const o = j * n;
    for (let i = 0; i < n - 1; i++) {
      const a = src[o + Math.max(0, i - 1)], b = src[o + i], c = src[o + i + 1], d = src[o + Math.min(n - 1, i + 2)];
      for (let s = 0; s < f; s++) tmp[j * m + i * f + s] = s ? at(a, b, c, d, s / f) : b;
    }
    tmp[j * m + m - 1] = src[o + n - 1];
  }
  for (let j = 0; j < n - 1; j++) {
    const A = Math.max(0, j - 1) * m, B = j * m, C = (j + 1) * m, D = Math.min(n - 1, j + 2) * m;
    out.set(tmp.subarray(B, B + m), j * f * m);
    for (let s = 1; s < f; s++) { const o = (j * f + s) * m, t = s / f; for (let i = 0; i < m; i++) out[o + i] = at(tmp[A + i], tmp[B + i], tmp[C + i], tmp[D + i], t); }
  }
  out.set(tmp.subarray((n - 1) * m), (m - 1) * m);
  return out;
}

/** Blend weight of a detail window at full-resolution cell (i, j). */
export function windowWeight(W, i, j) {
  const e = Math.min(i - W.i0, j - W.j0, W.i0 + W.w - 1 - i, W.j0 + W.h - 1 - j);
  if (e <= 0) return 0;
  const t = Math.min(1, e / W.feather);
  return t * t * (3 - 2 * t);
}

function decodeLayer(L, get) {
  const n = L.n, m = (n - 1) / L.f + 1;
  const read = (r, w, h, step, lo) => {
    const src = get(r);
    if (L.kind === 'h') { const q = decodeGrid16(src, w, h), o = new Float32Array(w * h); for (let i = 0; i < o.length; i++) o[i] = lo + q[i] * step; return o; }
    const q = decodeGrid8(src, w, h), o = new Float32Array(w * h); for (let i = 0; i < o.length; i++) o[i] = Math.min(255, q[i] * step); return o;
  };
  let out = upsample(read(L.base, m, m, L.step, L.lo), m, L.f, L.kind === 'h');
  if (out.length !== n * n) throw new Error('bad grid ' + L.name);
  for (const W of L.win || []) {
    const d = read(W.r, W.w, W.h, W.step, W.lo);
    for (let j = 0; j < W.h; j++) for (let i = 0; i < W.w; i++) {
      const k = (W.j0 + j) * n + W.i0 + i, w = windowWeight(W, W.i0 + i, W.j0 + j);
      if (w > 0) out[k] += (d[j * W.w + i] - out[k]) * w;
    }
  }
  if (L.kind !== 'h') { const o = new Uint8Array(out.length); for (let i = 0; i < o.length; i++) o[i] = Math.round(out[i]); out = o; }
  return out;
}

export function decodeTerrain(buf) {
  const { head, get } = readContainer(buf);
  const out = { meta: head.meta };
  for (const L of head.layers) out[L.name] = decodeLayer(L, get);
  return out;
}

// ---------------------------------------------------------------- meshes
// Streams are shared by all meshes of a file so that deflate sees long homogeneous runs.
export const MESH_STREAMS = ['idx', 'idxHi', 'px', 'py', 'pz', 'pHi', 'a0', 'a1', 'a2', 'a3', 'a4', 'a5'];

/**
 * Walk triangles in coded order and report, for each first-seen vertex, the vertices to predict it from.
 * cb(v, a, b, c): prediction = c >= 0 ? a + b - c : b >= 0 ? (a + b) / 2 : a >= 0 ? a : 0.
 */
export function forEachNewVertex(I, nv, cb) {
  // opposite vertex across each directed edge, in a small open hash
  let cap = 16; while (cap < I.length * 2) cap <<= 1;
  const keys = new Float64Array(cap).fill(-1), vals = new Int32Array(cap), mask = cap - 1;
  const slot = (k) => { let h = (Math.imul(k % 4294967296 | 0, 0x9e3779b1) ^ Math.imul(Math.floor(k / 4294967296) | 0, 0x85ebca6b)) & mask; while (keys[h] !== -1 && keys[h] !== k) h = (h + 1) & mask; return h; };
  const K = 4194304;
  let next = 0;
  for (let t = 0; t < I.length; t += 3) {
    for (let e = 0; e < 3; e++) {
      const v = I[t + e];
      if (v !== next) continue;
      next++;
      const a = I[t + ((e + 1) % 3)], b = I[t + ((e + 2) % 3)];
      const ha = a < v, hb = b < v;
      if (ha && hb) { const s = slot(b * K + a); cb(v, a, b, keys[s] === -1 ? -1 : vals[s]); }
      else cb(v, ha ? a : hb ? b : v - 1, -1, -1);
    }
    const i0 = I[t], i1 = I[t + 1], i2 = I[t + 2];
    let s = slot(i0 * K + i1); keys[s] = i0 * K + i1; vals[s] = i2;
    s = slot(i1 * K + i2); keys[s] = i1 * K + i2; vals[s] = i0;
    s = slot(i2 * K + i0); keys[s] = i2 * K + i0; vals[s] = i1;
  }
}

/** Split vertices along creases. Same clustering as the terrain baker, so recomputed normals match the baked ones. */
export function creaseSplit(pos, idx, thr) {
  const nv = pos.length / 3, nt = idx.length / 3;
  const fn = new Float32Array(nt * 3), fu = new Float32Array(nt * 3), area = new Float32Array(nt);
  const start = new Int32Array(nv + 1);
  for (let t = 0; t < nt; t++) {
    const a = idx[t * 3] * 3, b = idx[t * 3 + 1] * 3, c = idx[t * 3 + 2] * 3;
    const ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2], vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2];
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, l2 = x * x + y * y + z * z, l = Math.sqrt(l2) || 1;
    fn[t * 3] = x; fn[t * 3 + 1] = y; fn[t * 3 + 2] = z; fu[t * 3] = x / l; fu[t * 3 + 1] = y / l; fu[t * 3 + 2] = z / l; area[t] = l2;
    start[idx[t * 3] + 1]++; start[idx[t * 3 + 1] + 1]++; start[idx[t * 3 + 2] + 1]++;
  }
  for (let i = 0; i < nv; i++) start[i + 1] += start[i];
  const fill = start.slice(0, nv), adj = new Int32Array(idx.length);
  for (let i = 0; i < idx.length; i++) adj[fill[idx[i]]++] = i;
  const out = new Uint32Array(idx.length), done = new Uint8Array(idx.length);
  const src = new Int32Array(idx.length), nrm = new Float32Array(idx.length * 3);
  let n = 0; const order = [];
  for (let v = 0; v < nv; v++) {
    const s0 = start[v], cnt = start[v + 1] - s0; order.length = cnt;
    for (let k = 0; k < cnt; k++) { // insertion sort, largest first
      const c = adj[s0 + k], A = area[(c / 3) | 0]; let q = k;
      while (q > 0 && area[(order[q - 1] / 3) | 0] < A) { order[q] = order[q - 1]; q--; }
      order[q] = c;
    }
    for (let k = 0; k < cnt; k++) {
      const c = order[k]; if (done[c]) continue;
      const t = ((c / 3) | 0) * 3, id = n++; src[id] = v;
      let x = 0, y = 0, z = 0;
      for (let q = k; q < cnt; q++) {
        const c2 = order[q]; if (done[c2]) continue;
        const u = ((c2 / 3) | 0) * 3;
        if (c2 === c || fu[t] * fu[u] + fu[t + 1] * fu[u + 1] + fu[t + 2] * fu[u + 2] > thr) { done[c2] = 1; out[c2] = id; x += fn[u]; y += fn[u + 1]; z += fn[u + 2]; }
      }
      const l = Math.sqrt(x * x + y * y + z * z) || 1; nrm[id * 3] = x / l; nrm[id * 3 + 1] = y / l; nrm[id * 3 + 2] = z / l;
    }
  }
  return { n, src: src.subarray(0, n), nrm: nrm.subarray(0, n * 3), idx: out };
}

/** Decode into the layout the terrain module's cliff loader expects. */
export function decodeCliffs(buf) {
  const { head, get } = readContainer(buf);
  const S = {}; for (const k of MESH_STREAMS) S[k] = { d: get(head.streams[k]), p: 0 };
  const rd = (lo, hi) => { let z = lo.d[lo.p++]; if (z === 255) { let sh = 0, v = 0, b; do { b = hi.d[hi.p++]; v |= (b & 127) << sh; sh += 7; } while (b & 128); z = 255 + v; } return z; };
  const unz = (z) => (z >>> 1) ^ -(z & 1);
  const PS = [S.px, S.py, S.pz], AS = [S.a0, S.a1, S.a2, S.a3, S.a4, S.a5];
  const out = { meta: { ...head.meta, chunks: [] } };
  let ci = 0;
  const one = (e) => {
    const { nv, nt, o, q, aq } = e;
    const I = new Uint32Array(nt * 3); let next = 0;
    for (let i = 0; i < I.length; i++) { const c = rd(S.idx, S.idxHi); I[i] = c === 0 ? next++ : next - c; }
    const P = new Int32Array(nv * 3), A = new Int32Array(nv * 6);
    forEachNewVertex(I, nv, (v, a, b, c) => {
      for (let k = 0; k < 3; k++) {
        const p = c >= 0 ? P[a * 3 + k] + P[b * 3 + k] - P[c * 3 + k] : b >= 0 ? (P[a * 3 + k] + P[b * 3 + k]) >> 1 : a >= 0 ? P[a * 3 + k] : 0;
        P[v * 3 + k] = p + unz(rd(PS[k], S.pHi));
      }
      for (let k = 0; k < 6; k++) {
        const p = k === 4 || k === 5 ? (a >= 0 ? A[a * 6 + k] : 0) : b >= 0 ? (A[a * 6 + k] + A[b * 6 + k]) >> 1 : a >= 0 ? A[a * 6 + k] : 0;
        A[v * 6 + k] = (p + unz(AS[k].d[AS[k].p++])) & 255;
      }
    });
    const pos = new Float32Array(nv * 3);
    for (let i = 0; i < pos.length; i++) pos[i] = P[i] * q; // local, keeps precision for normals
    const sp = creaseSplit(pos, I, e.crease);
    const n = sp.n, ext = [0, 1, 2].map((k) => Math.max(1e-3, e.ext[k]));
    const P16 = new Uint16Array(n * 3), N8 = new Int8Array(n * 3), A8 = new Uint8Array(n * 4), B8 = e.b ? new Uint8Array(n * 4) : null;
    const val = (v, k) => Math.min(255, A[v * 6 + k] * aq[k]);
    for (let i = 0; i < n; i++) {
      const v = sp.src[i];
      for (let k = 0; k < 3; k++) { P16[i * 3 + k] = Math.min(65535, Math.round((pos[v * 3 + k] / ext[k]) * 65535)); N8[i * 3 + k] = Math.round(sp.nrm[i * 3 + k] * 127); }
      for (let k = 0; k < 4; k++) A8[i * 4 + k] = val(v, k);
      if (B8) { B8[i * 4] = val(v, 4); B8[i * 4 + 1] = val(v, 5); }
    }
    const D = n > 65535 ? new Uint32Array(I.length) : new Uint16Array(I.length); let prev = 0;
    for (let i = 0; i < I.length; i++) { D[i] = sp.idx[i] - prev; prev = sp.idx[i]; }
    const id = 'c' + ci++;
    out[id + 'p'] = P16; out[id + 'n'] = new Uint8Array(N8.buffer); out[id + 'a'] = A8; out[id + 'i'] = D; if (B8) out[id + 'b'] = B8;
    return { id, mn: o, mx: [o[0] + ext[0], o[1] + ext[1], o[2] + ext[2]], nv: n };
  };
  for (const ch of head.chunks) out.meta.chunks.push({ ...ch.extra, r: ch.r, hi: one(ch.hi), lo: ch.lo ? one(ch.lo) : null });
  return out;
}
