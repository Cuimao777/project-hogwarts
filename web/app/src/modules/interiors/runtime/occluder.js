// Cheap shadow casters for heavily dressed rooms.
// The architectural shell is kept exactly, since window reveals and tracery shape the sun patches.
// Dressing is split into connected pieces: broad structure survives, middling objects become
// crossed cards, dense large pieces are clustered and small clutter is gathered into coarse blocks.

const CH = 40000;
const GRID = [0.08, 0.12, 0.18, 0.27, 0.4, 0.6];

/**
 * g: Geo in world space. keep: number of leading indices belonging to the shell.
 * skip(matId): true for materials that cast no shadow.
 * Returns geometry for ctx.scene.createMesh, or null when a proxy would not pay off.
 */
export function buildOccluder(g, S, keep = 0, skip = null, o = {}) { const it = occluderSteps(g, S, keep, skip, o); let r; while (!(r = it.next()).done); return r.value; }

const hash3 = (a, b, c) => { let h = Math.imul(a, 0x8da6b343) ^ Math.imul(b, 0xd8163841) ^ Math.imul(c, 0xcb1ab31f); h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d); return h ^ (h >>> 12); };

/** Open-addressing map from three integers to a dense index. */
class KeyMap {
  constructor(n = 4096) { let s = 1024; while (s < n * 2) s *= 2; this.t = new Int32Array(s).fill(-1); this.m = s - 1; this.n = 0; this.cap = n; this.k = new Int32Array(n * 3); }
  get(a, b, c) {
    const t = this.t, k = this.k, m = this.m; let h = hash3(a, b, c) & m;
    for (;;) {
      const j = t[h];
      if (j < 0) {
        const i = this.n++;
        if (i >= this.cap) { this.cap *= 2; const q = new Int32Array(this.cap * 3); q.set(k); this.k = q; }
        this.k[i * 3] = a; this.k[i * 3 + 1] = b; this.k[i * 3 + 2] = c; t[h] = i;
        if (this.n * 2 > m) this.rehash();
        return i;
      }
      if (k[j * 3] === a && k[j * 3 + 1] === b && k[j * 3 + 2] === c) return j;
      h = (h + 1) & m;
    }
  }
  rehash() { const s = (this.m + 1) * 2; this.t = new Int32Array(s).fill(-1); this.m = s - 1; const k = this.k; for (let i = 0; i < this.n; i++) { let h = hash3(k[i * 3], k[i * 3 + 1], k[i * 3 + 2]) & this.m; while (this.t[h] >= 0) h = (h + 1) & this.m; this.t[h] = i; } }
}
const grown = (a) => { const b = new a.constructor(a.length * 2); b.set(a); return b; };

/** Same as buildOccluder, yielding between slices so that the work can be spread over frames. */
export function* occluderSteps(g, S, keep = 0, skip = null, o = {}) {
  const f = g.f32, I = g.idx, nT = (g.icount / 3) | 0, nv = g.vcount;
  if (nT < (o.min ?? 30000)) return null;
  let k0 = (keep / 3) | 0; if (k0 > (o.maxKeep ?? 20000)) k0 = 0;
  const budget = o.budget || 30000;
  const F = S.F, fc = F.c, fs = F.s, fx = F.x, fz = F.z, fy = S.y;

  const skipC = new Uint8Array(65536);
  if (skip) for (let t = 0; t < nT; t++) { const m = g.vmat[I[t * 3]]; if (!skipC[m]) skipC[m] = skip(m) ? 2 : 1; }
  yield;

  // ---- local positions, welding
  let v0 = nv; for (let i = k0 * 3; i < nT * 3; i++) if (I[i] < v0) v0 = I[i];
  if (v0 >= nv) return null;
  const P = new Float32Array(nv * 3), par = new Int32Array(nv), Q = new Int32Array(nv * 3);
  let hs = 1024; while (hs < (nv - v0) * 1.5) hs *= 2;
  const tab = new Int32Array(hs).fill(-1), mask = hs - 1;
  for (let s0 = v0; s0 < nv; s0 += CH) {
    const s1 = Math.min(nv, s0 + CH);
    for (let i = s0; i < s1; i++) {
      const o3 = i * 3, o16 = i << 4, dx = f[o16] - fx, dz = f[o16 + 2] - fz;
      const x = dx * fc - dz * fs, y = f[o16 + 1] - fy, z = dx * fs + dz * fc;
      P[o3] = x; P[o3 + 1] = y; P[o3 + 2] = z;
      const a = Math.round(x * 250), b = Math.round(y * 250), c = Math.round(z * 250);
      let h = (Math.imul(a, 73856093) ^ Math.imul(b, 19349663) ^ Math.imul(c, 83492791)) & mask;
      for (;;) {
        const j = tab[h];
        if (j < 0) { tab[h] = i; par[i] = i; Q[o3] = a; Q[o3 + 1] = b; Q[o3 + 2] = c; break; }
        const q = j * 3;
        if (Q[q] === a && Q[q + 1] === b && Q[q + 2] === c) { par[i] = j; break; }
        h = (h + 1) & mask;
      }
    }
    yield;
  }
  for (let s0 = k0; s0 < nT; s0 += CH * 2) {
    const s1 = Math.min(nT, s0 + CH * 2);
    for (let t = s0; t < s1; t++) {
      let a = I[t * 3]; while (par[a] !== a) a = par[a] = par[par[a]];
      let b = I[t * 3 + 1]; while (par[b] !== b) b = par[b] = par[par[b]];
      if (a !== b) par[b] = a;
      let c = I[t * 3 + 2]; while (par[c] !== c) c = par[c] = par[par[c]];
      if (a !== c) par[c] = a;
    }
    yield;
  }
  const cid = new Int32Array(nv).fill(-1), tc = new Int32Array(nT).fill(-1);
  let nc = 0;
  for (let t = k0; t < nT; t++) {
    let r = I[t * 3]; if (skipC[g.vmat[r]] === 2) continue;
    while (par[r] !== r) r = par[r] = par[par[r]];
    if (cid[r] < 0) cid[r] = nc++; tc[t] = cid[r];
    if (t % (CH * 2) === CH) yield;
  }
  yield;
  const ST = 11; // n, area, lo3, hi3, projected area3
  const C = new Float32Array(nc * ST);
  for (let i = 0; i < nc; i++) { const q = i * ST; C[q + 2] = C[q + 3] = C[q + 4] = 1e9; C[q + 5] = C[q + 6] = C[q + 7] = -1e9; }
  for (let s0 = k0; s0 < nT; s0 += CH) {
    const s1 = Math.min(nT, s0 + CH);
    for (let t = s0; t < s1; t++) {
      const id = tc[t]; if (id < 0) continue;
      const a = I[t * 3] * 3, b = I[t * 3 + 1] * 3, c = I[t * 3 + 2] * 3, q = id * ST;
      const ax = P[a], ay = P[a + 1], az = P[a + 2], bx = P[b], by = P[b + 1], bz = P[b + 2], cx = P[c], cy = P[c + 1], cz = P[c + 2];
      const ux = bx - ax, uy = by - ay, uz = bz - az, vx = cx - ax, vy = cy - ay, vz = cz - az;
      const nx = Math.abs(uy * vz - uz * vy) * 0.5, ny = Math.abs(uz * vx - ux * vz) * 0.5, nz = Math.abs(ux * vy - uy * vx) * 0.5;
      C[q]++; C[q + 1] += Math.sqrt(nx * nx + ny * ny + nz * nz); C[q + 8] += nx; C[q + 9] += ny; C[q + 10] += nz;
      let lo = ax < bx ? ax : bx, hi = ax < bx ? bx : ax; if (cx < lo) lo = cx; else if (cx > hi) hi = cx; if (lo < C[q + 2]) C[q + 2] = lo; if (hi > C[q + 5]) C[q + 5] = hi;
      lo = ay < by ? ay : by; hi = ay < by ? by : ay; if (cy < lo) lo = cy; else if (cy > hi) hi = cy; if (lo < C[q + 3]) C[q + 3] = lo; if (hi > C[q + 6]) C[q + 6] = hi;
      lo = az < bz ? az : bz; hi = az < bz ? bz : az; if (cz < lo) lo = cz; else if (cz > hi) hi = cz; if (lo < C[q + 4]) C[q + 4] = lo; if (hi > C[q + 7]) C[q + 7] = hi;
    }
    yield;
  }

  // ---- decide per piece: 0 drop, 1 exact, 2 cards, 3 clutter, 4 clustered
  const mode = new Uint8Array(nc), score = new Float32Array(nc), size = new Float32Array(nc), gi = new Uint8Array(nc);
  const order = [], small = o.small ?? 0.45;
  for (let i = 0; i < nc; i++) {
    const q = i * ST, s = Math.max(C[q + 5] - C[q + 2], C[q + 6] - C[q + 3], C[q + 7] - C[q + 4]), ar = C[q + 1]; size[i] = s;
    if (!(s >= 0.12) || !(ar >= 0.004)) continue;
    if (s < small) { mode[i] = 3; continue; }
    // worth of keeping the exact shape per triangle spent
    score[i] = (ar * (s > 4 ? 4 : s > 2 ? 2 : 1)) / C[q] + (s > 6 ? 1 : 0);
    mode[i] = 2; order.push(i);
  }
  order.sort((a, b) => score[b] - score[a]);
  let used = k0, gk = 0;
  const exact = budget * 0.7, d = [0, 0, 0], cs0 = Math.sqrt(1 / (o.density ?? 14)) * 1.3;
  while (gk < 5 && GRID[gk] < cs0) gk++;
  for (const i of order) {
    const q = i * ST, n = C[q];
    if (used + n <= exact && (score[i] > 0.004 || n <= 12)) { mode[i] = 1; used += n; continue; }
    if (size[i] > 2.5) mode[i] = 4;
    else {
      for (let k = 0; k < 3; k++) d[k] = C[q + 5 + k] - C[q + 2 + k];
      let fill = 0; for (let k = 0; k < 3; k++) { const fa = d[(k + 1) % 3] * d[(k + 2) % 3]; if (fa > 0.01) fill = Math.max(fill, C[q + 8 + k] / fa); }
      if (fill < 0.45) mode[i] = 4; // rings, frames and other open shapes
    }
    if (mode[i] === 4) { if (C[q + 1] < 0.05) mode[i] = 0; else gi[i] = C[q + 1] * 14 < 12 ? 1 : gk; }
  }
  yield;

  // ---- output
  let ov = new Float32Array(3 * 32768), oi = new Uint32Array(3 * 32768), nvo = 0, nio = 0;
  const vert = (x, y, z) => { if (nvo * 3 + 3 > ov.length) ov = grown(ov); ov[nvo * 3] = x; ov[nvo * 3 + 1] = y; ov[nvo * 3 + 2] = z; return nvo++; };
  const wv = (x, y, z) => vert(fx + x * fc + z * fs, y + fy, fz - x * fs + z * fc);
  const tri = (a, b, c) => { if (nio + 3 > oi.length) oi = grown(oi); oi[nio++] = a; oi[nio++] = b; oi[nio++] = c; };
  const remap = new Int32Array(nv).fill(-1);
  const rv = (i) => { let r = remap[i]; if (r < 0) r = remap[i] = vert(f[i << 4], f[(i << 4) + 1], f[(i << 4) + 2]); return r; };
  const tmp = [0, 0, 0];
  const card = (ax, at, u0, u1, w0, w1) => {
    const u = (ax + 1) % 3, v = (ax + 2) % 3; tmp[ax] = at;
    tmp[u] = u0; tmp[v] = w0; const a = wv(tmp[0], tmp[1], tmp[2]); tmp[u] = u1; const b = wv(tmp[0], tmp[1], tmp[2]);
    tmp[v] = w1; const c = wv(tmp[0], tmp[1], tmp[2]); tmp[u] = u0; const e = wv(tmp[0], tmp[1], tmp[2]);
    tri(a, b, c); tri(a, c, e);
  };

  const clus = new KeyMap(8192), ctri = new KeyMap(8192);
  let acc = new Float32Array(8192 * 4), cidx = new Int32Array(8192);
  const cvert = (i, k) => {
    if (remap[i] >= 0) return remap[i];
    const inv = 1 / GRID[k], x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2];
    const j = clus.get(Math.floor(x * inv), Math.floor(y * inv) * 8 + k, Math.floor(z * inv));
    if (j >= cidx.length) { acc = grown(acc); cidx = grown(cidx); }
    if (acc[j * 4 + 3] === 0) cidx[j] = vert(0, 0, 0);
    acc[j * 4] += x; acc[j * 4 + 1] += y; acc[j * 4 + 2] += z; acc[j * 4 + 3]++;
    return (remap[i] = j);
  };
  for (let t = 0; t < k0; t++) if (skipC[g.vmat[I[t * 3]]] !== 2) tri(rv(I[t * 3]), rv(I[t * 3 + 1]), rv(I[t * 3 + 2]));
  if (k0) remap.fill(-1);
  for (let s0 = k0; s0 < nT; s0 += CH) {
    const s1 = Math.min(nT, s0 + CH);
    for (let t = s0; t < s1; t++) {
      const id = tc[t]; if (id < 0) continue;
      const m = mode[id];
      if (m === 1) tri(rv(I[t * 3]), rv(I[t * 3 + 1]), rv(I[t * 3 + 2]));
      else if (m === 4) {
        const k = gi[id], a = cvert(I[t * 3], k), b = cvert(I[t * 3 + 1], k), c = cvert(I[t * 3 + 2], k);
        if (a === b || b === c || a === c) continue;
        const lo = Math.min(a, b, c), hi = Math.max(a, b, c), n0 = ctri.n;
        if (ctri.get(lo, a + b + c - lo - hi, hi) < n0) continue;
        tri(cidx[a], cidx[b], cidx[c]);
      }
    }
    yield;
  }
  for (let j = 0; j < clus.n; j++) { const w = 1 / acc[j * 4 + 3], x = acc[j * 4] * w, y = acc[j * 4 + 1] * w, z = acc[j * 4 + 2] * w, q = cidx[j] * 3; ov[q] = fx + x * fc + z * fs; ov[q + 1] = y + fy; ov[q + 2] = fz - x * fs + z * fc; }

  let cards = 0;
  const vox = new KeyMap(4096), vs = o.cell || 0.3;
  let V = new Float32Array(4096 * 9);
  const lo = [0, 0, 0], hi = [0, 0, 0];
  for (let i = 0; i < nc; i++) {
    if (i % 8000 === 7999) yield;
    const m = mode[i]; if (m !== 2 && m !== 3) continue;
    const q = i * ST;
    for (let k = 0; k < 3; k++) { lo[k] = C[q + 2 + k]; hi[k] = C[q + 5 + k]; d[k] = hi[k] - lo[k]; }
    if (m === 3) {
      const n0 = vox.n, j = vox.get(Math.floor((lo[0] + hi[0]) / 2 / vs), Math.floor((lo[1] + hi[1]) / 2 / vs), Math.floor((lo[2] + hi[2]) / 2 / vs)), e = j * 9;
      if (e + 9 > V.length) V = grown(V);
      for (let k = 0; k < 3; k++) { V[e + k] += C[q + 8 + k]; if (j === n0 || lo[k] < V[e + 3 + k]) V[e + 3 + k] = lo[k]; if (j === n0 || hi[k] > V[e + 6 + k]) V[e + 6 + k] = hi[k]; }
      continue;
    }
    const thin = d[0] < d[1] ? (d[0] < d[2] ? 0 : 2) : (d[1] < d[2] ? 1 : 2), mid = Math.min(d[(thin + 1) % 3], d[(thin + 2) % 3]);
    for (let k = 0; k < 3; k++) {
      if (d[thin] < mid * 0.2 && k !== thin) continue;
      const u = (k + 1) % 3, v = (k + 2) % 3, fa = d[u] * d[v]; if (fa < 0.004) continue;
      const fill = Math.min(1, C[q + 8 + k] / fa / 1.3); if (fill < 0.2) continue;
      // shrink to the covered share and tuck inside the silhouette
      const sh = 0.5 * (1 - Math.min(0.9, Math.sqrt(fill) * 0.95));
      card(k, (lo[k] + hi[k]) / 2, lo[u] + d[u] * sh, hi[u] - d[u] * sh, lo[v] + d[v] * sh, hi[v] - d[v] * sh); cards++;
    }
  }
  // clutter: one card along the dominant axis of each well-filled cell
  const need = vs * vs * (o.cover ?? 1.2);
  for (let j = 0; j < vox.n; j++) {
    if (j % 8000 === 7999) yield;
    const e = j * 9, k = V[e] > V[e + 1] ? (V[e] > V[e + 2] ? 0 : 2) : (V[e + 1] > V[e + 2] ? 1 : 2);
    if (V[e + k] < need) continue;
    const u = (k + 1) % 3, v = (k + 2) % 3, du = V[e + 6 + u] - V[e + 3 + u], dv = V[e + 6 + v] - V[e + 3 + v];
    const sh = 0.5 * (1 - Math.min(0.85, Math.sqrt(Math.min(1, V[e + k] / (du * dv * 1.5 + 1e-6)))));
    card(k, (V[e + 3 + k] + V[e + 6 + k]) / 2, V[e + 3 + u] + du * sh, V[e + 6 + u] - du * sh, V[e + 3 + v] + dv * sh, V[e + 6 + v] - dv * sh); cards++;
  }
  if (!nio || nio / 3 > nT * 0.75) return null;
  yield;

  const vertices = new ArrayBuffer(nvo * 64), vf = new Float32Array(vertices), vu = new Uint32Array(vertices), mat = o.mat || 0;
  for (let i = 0; i < nvo; i++) { const q = i << 4; vf[q] = ov[i * 3]; vf[q + 1] = ov[i * 3 + 1]; vf[q + 2] = ov[i * 3 + 2]; vu[q + 3] = mat; vf[q + 5] = 1; vu[q + 7] = 255; vu[q + 10] = 0xffffffff; vu[q + 11] = 0x7f00007f; if (i % CH === CH - 1) yield; }
  return { vertices, indices: oi.slice(0, nio), vertexCount: nvo, stats: { src: nT, out: nio / 3, cards, pieces: nc } };
}
