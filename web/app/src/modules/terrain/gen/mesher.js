// Sparse surface-nets mesher and helpers for sculpted rock.

/** 2D signed distance (in cells) for a binary mask, positive outside (mask 0). Felzenszwalb EDT. */
export function edt(mask, w, h) {
  const INF = 1e20;
  const run = (inside) => {
    const g = new Float64Array(w * h);
    for (let i = 0; i < w * h; i++) g[i] = (mask[i] ? 1 : 0) === inside ? 0 : INF;
    const n = Math.max(w, h), f = new Float64Array(n), d = new Float64Array(n), v = new Int32Array(n), z = new Float64Array(n + 1);
    const pass = (len) => {
      let k = 0; v[0] = 0; z[0] = -INF; z[1] = INF;
      for (let q = 1; q < len; q++) {
        let s;
        for (;;) { const p = v[k]; s = (f[q] + q * q - (f[p] + p * p)) / (2 * q - 2 * p); if (s <= z[k]) { k--; if (k < 0) { k = 0; break; } } else break; }
        k++; v[k] = q; z[k] = s; z[k + 1] = INF;
      }
      k = 0;
      for (let q = 0; q < len; q++) { while (z[k + 1] < q) k++; d[q] = (q - v[k]) ** 2 + f[v[k]]; }
    };
    for (let x = 0; x < w; x++) { for (let y = 0; y < h; y++) f[y] = g[y * w + x]; pass(h); for (let y = 0; y < h; y++) g[y * w + x] = d[y]; }
    for (let y = 0; y < h; y++) { for (let x = 0; x < w; x++) f[x] = g[y * w + x]; pass(w); for (let x = 0; x < w; x++) g[y * w + x] = d[x]; }
    return g;
  };
  const a = run(1), b = run(0), out = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) out[i] = mask[i] ? -(Math.sqrt(b[i]) - 0.5) : Math.sqrt(a[i]) - 0.5;
  return out;
}

/**
 * Surface nets over a sparse set of columns.
 * vol: { nx, ny, nz, x0, y0, z0, s, sdf(x,y,z,i,k), active(i,k) -> [j0,j1] | null }
 * Processes in xz tiles; vertices on tile borders are shared through a global scheme per tile with overlap.
 */
export function surfaceNets(vol, tile = 48) {
  const { nx, ny, nz, x0, y0, z0, s } = vol;
  const chunks = [];
  for (let tk = 0; tk < nz - 1; tk += tile) for (let ti = 0; ti < nx - 1; ti += tile) {
    const w = Math.min(tile, nx - 1 - ti), d = Math.min(tile, nz - 1 - tk);
    // gather active range
    let jlo = ny, jhi = -1;
    const W = w + 2, D = d + 2; // cells from -1 .. w
    const rngs = new Int32Array(W * D * 2).fill(-1);
    for (let k = -1; k <= d; k++) for (let i = -1; i <= w; i++) {
      const gi = ti + i, gk = tk + k; if (gi < 0 || gk < 0 || gi >= nx || gk >= nz) continue;
      const r = vol.active(gi, gk); if (!r) continue;
      const q = ((k + 1) * W + i + 1) * 2; rngs[q] = Math.max(0, r[0]); rngs[q + 1] = Math.min(ny - 1, r[1]);
      if (i >= 0 && k >= 0 && i < w && k < d) { if (r[0] < jlo) jlo = r[0]; if (r[1] > jhi) jhi = r[1]; }
    }
    if (jhi < 0) continue;
    jlo = Math.max(0, jlo - 1); jhi = Math.min(ny - 1, jhi + 1);
    const H = jhi - jlo + 1;
    const val = new Float32Array(W * D * H).fill(NaN);
    let coarse = null, cW = 0, cH = 0;
    const sk = vol.skip || 0;
    if (sk) { cW = Math.ceil(W / sk) + 1; cH = Math.ceil(H / sk) + 1; coarse = new Float32Array(cW * cH * (Math.ceil(D / sk) + 1)).fill(NaN); }
    const far = sk * s * 1.6;
    const get = (i, j, k) => {
      const q = ((k + 1) * W + (i + 1)) * H + (j - jlo);
      let v = val[q];
      if (v !== v) {
        if (sk) {
          // samples well away from the surface take the value of their coarse block
          const ci = ((i + 1) / sk) | 0, cj = ((j - jlo) / sk) | 0, ck = ((k + 1) / sk) | 0, cq = (ck * cW + ci) * cH + cj;
          let cv = coarse[cq];
          if (cv !== cv) cv = coarse[cq] = vol.sdf(x0 + (ti + ci * sk - 1 + sk / 2) * s, y0 + (jlo + cj * sk + sk / 2) * s, z0 + (tk + ck * sk - 1 + sk / 2) * s);
          if (cv > far || cv < -far) return (val[q] = cv);
        }
        v = vol.sdf(x0 + (ti + i) * s, y0 + j * s, z0 + (tk + k) * s, ti + i, tk + k); val[q] = v;
      }
      return v;
    };
    if (vol.fill) {
      // Prop up every overhang from below: solidity carries downward, receding slowly, so undersides
      // become steep bevels instead of black slots.
      const inc = vol.fill * s;
      for (let k = -1; k <= d; k++) for (let i = -1; i <= w; i++) {
        const o = ((k + 1) * W + (i + 1)) * H, x = x0 + (ti + i) * s, z = z0 + (tk + k) * s;
        if (vol.has && !vol.has(x, z)) continue;
        let carry = 1e9;
        for (let j = H - 1; j >= 0; j--) {
          const y = y0 + (j + jlo) * s;
          let v = vol.sdf(x, y, z);
          carry += inc;
          if (carry < v && carry < s * 2) { v = vol.post ? Math.max(carry, Math.min(v, vol.post(x, y, z, carry))) : carry; }
          const l = Math.max(vol.lateral(x, y, z), -vol.fillMax); if (l < carry) carry = l;
          val[o + j] = v;
        }
      }
    }
    const vid = new Int32Array(W * D * H).fill(-1);
    const pos = [], idx = [];
    const c = new Float32Array(8);
    const cellVert = (i, j, k) => {
      const q = ((k + 1) * W + (i + 1)) * H + (j - jlo);
      if (vid[q] !== -1) return vid[q];
      let m = 0;
      for (let e = 0; e < 8; e++) { c[e] = get(i + (e & 1), j + ((e >> 1) & 1), k + ((e >> 2) & 1)); if (c[e] < 0) m |= 1 << e; }
      if (m === 0 || m === 255) return (vid[q] = -2);
      let sx = 0, sy = 0, sz = 0, n = 0;
      for (let e = 0; e < 12; e++) {
        const a = EDGES[e * 2], b = EDGES[e * 2 + 1];
        if ((c[a] < 0) === (c[b] < 0)) continue;
        const t = c[a] / (c[a] - c[b]);
        const ax = a & 1, ay = (a >> 1) & 1, az = (a >> 2) & 1;
        sx += ax + ((b & 1) - ax) * t; sy += ay + (((b >> 1) & 1) - ay) * t; sz += az + (((b >> 2) & 1) - az) * t; n++;
      }
      vid[q] = pos.length / 3;
      let mx = sx / n, my = sy / n, mz = sz / n;
      if (vol.sharp && n >= 3) {
        // Pull the vertex onto the intersection of the planes crossing this cell, which restores sharp edges.
        const bx = x0 + (ti + i) * s, by = y0 + j * s, bz = z0 + (tk + k) * s;
        let cnt = 0;
        for (let e = 0; e < 12; e++) {
          const a = EDGES[e * 2], b = EDGES[e * 2 + 1];
          if ((c[a] < 0) === (c[b] < 0)) continue;
          const t = c[a] / (c[a] - c[b]);
          const ax = a & 1, ay = (a >> 1) & 1, az = (a >> 2) & 1;
          const px = ax + ((b & 1) - ax) * t, py = ay + (((b >> 1) & 1) - ay) * t, pz = az + (((b >> 2) & 1) - az) * t;
          if (!vol.sharp(bx + px * s, by + py * s, bz + pz * s, NQ)) { cnt = 0; break; }
          const o6 = cnt++ * 6; Q[o6] = px; Q[o6 + 1] = py; Q[o6 + 2] = pz; Q[o6 + 3] = NQ[0]; Q[o6 + 4] = NQ[1]; Q[o6 + 5] = NQ[2];
        }
        if (cnt === 0) { pos.push(bx + mx * s, by + my * s, bz + mz * s); return vid[q]; }
        let vx = mx, vy = my, vz = mz;
        for (let it = 0; it < 10; it++) {
          let ex = 0, ey = 0, ez = 0;
          for (let e = 0; e < cnt * 6; e += 6) {
            const dd = (vx - Q[e]) * Q[e + 3] + (vy - Q[e + 1]) * Q[e + 4] + (vz - Q[e + 2]) * Q[e + 5];
            ex -= dd * Q[e + 3]; ey -= dd * Q[e + 4]; ez -= dd * Q[e + 5];
          }
          vx += ex / cnt * 1.5; vy += ey / cnt * 1.5; vz += ez / cnt * 1.5;
        }
        mx += (Math.min(1, Math.max(0, vx)) - mx) * 0.85; my += (Math.min(1, Math.max(0, vy)) - my) * 0.85; mz += (Math.min(1, Math.max(0, vz)) - mz) * 0.85;
      }
      pos.push(x0 + (ti + i + mx) * s, y0 + (j + my) * s, z0 + (tk + k + mz) * s);
      return vid[q];
    };
    const quad = (a, b, cc, dd, flip) => {
      if (a < 0 || b < 0 || cc < 0 || dd < 0) return;
      const d2 = (p, q) => (pos[p * 3] - pos[q * 3]) ** 2 + (pos[p * 3 + 1] - pos[q * 3 + 1]) ** 2 + (pos[p * 3 + 2] - pos[q * 3 + 2]) ** 2;
      if (d2(b, dd) < d2(a, cc)) { if (flip) idx.push(a, dd, b, b, dd, cc); else idx.push(a, b, dd, b, cc, dd); }
      else if (flip) idx.push(a, cc, b, a, dd, cc); else idx.push(a, b, cc, a, cc, dd);
    };
    for (let k = 0; k < d; k++) for (let i = 0; i < w; i++) {
      const q = ((k + 1) * W + i + 1) * 2; if (rngs[q] < 0) continue;
      if (ti + i < 1 || tk + k < 1 || ti + i >= nx - 1 || tk + k >= nz - 1) continue;
      const ja = Math.max(rngs[q], jlo + 1, 1), jb = Math.min(rngs[q + 1], jhi - 1);
      for (let j = ja; j < jb; j++) {
        const v0 = get(i, j, k) < 0;
        if ((get(i + 1, j, k) < 0) !== v0) quad(cellVert(i, j - 1, k - 1), cellVert(i, j, k - 1), cellVert(i, j, k), cellVert(i, j - 1, k), !v0);
        if ((get(i, j + 1, k) < 0) !== v0) quad(cellVert(i - 1, j, k - 1), cellVert(i - 1, j, k), cellVert(i, j, k), cellVert(i, j, k - 1), !v0);
        if ((get(i, j, k + 1) < 0) !== v0) quad(cellVert(i - 1, j - 1, k), cellVert(i, j - 1, k), cellVert(i, j, k), cellVert(i - 1, j, k), !v0);
      }
    }
    if (idx.length) chunks.push({ pos: new Float32Array(pos), idx: new Uint32Array(idx), key: `${ti / tile}_${tk / tile}` });
  }
  return chunks;
}
const Q = new Float64Array(72), NQ = [0, 0, 0];
const EDGES = [0, 1, 2, 3, 4, 5, 6, 7, 0, 2, 1, 3, 4, 6, 5, 7, 0, 4, 1, 5, 2, 6, 3, 7];

export function vertexNormals(pos, idx) {
  const n = new Float32Array(pos.length);
  for (let t = 0; t < idx.length; t += 3) {
    const a = idx[t] * 3, b = idx[t + 1] * 3, c = idx[t + 2] * 3;
    const ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2], vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2];
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
    n[a] += x; n[a + 1] += y; n[a + 2] += z; n[b] += x; n[b + 1] += y; n[b + 2] += z; n[c] += x; n[c + 1] += y; n[c + 2] += z;
  }
  for (let i = 0; i < n.length; i += 3) { const l = Math.hypot(n[i], n[i + 1], n[i + 2]) || 1; n[i] /= l; n[i + 1] /= l; n[i + 2] /= l; }
  return n;
}

/** Remove small disconnected islands. */
export function dropIslands(pos, idx, minTris) {
  const nv = pos.length / 3, par = new Int32Array(nv); for (let i = 0; i < nv; i++) par[i] = i;
  const find = (a) => { while (par[a] !== a) { par[a] = par[par[a]]; a = par[a]; } return a; };
  for (let t = 0; t < idx.length; t += 3) { const a = find(idx[t]), b = find(idx[t + 1]), c = find(idx[t + 2]); par[b] = a; par[find(c)] = a; }
  const cnt = new Int32Array(nv); for (let t = 0; t < idx.length; t += 3) cnt[find(idx[t])]++;
  const out = []; for (let t = 0; t < idx.length; t += 3) if (cnt[find(idx[t])] >= minTris) out.push(idx[t], idx[t + 1], idx[t + 2]);
  return new Uint32Array(out);
}

/**
 * Split vertices along sharp creases so facets shade flat while gentle curvature stays smooth.
 * thr = cosine of the crease angle.
 */
export function creaseSplit(pos, idx, thr = 0.7) {
  const nv = pos.length / 3, nt = idx.length / 3;
  const fn = new Float32Array(nt * 3), fu = new Float32Array(nt * 3);
  const start = new Int32Array(nv + 1);
  for (let t = 0; t < nt; t++) {
    const a = idx[t * 3] * 3, b = idx[t * 3 + 1] * 3, c = idx[t * 3 + 2] * 3;
    const ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2], vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2];
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, l = Math.hypot(x, y, z) || 1;
    fn[t * 3] = x; fn[t * 3 + 1] = y; fn[t * 3 + 2] = z; fu[t * 3] = x / l; fu[t * 3 + 1] = y / l; fu[t * 3 + 2] = z / l;
    start[idx[t * 3] + 1]++; start[idx[t * 3 + 1] + 1]++; start[idx[t * 3 + 2] + 1]++;
  }
  for (let i = 0; i < nv; i++) start[i + 1] += start[i];
  const fill = start.slice(0, nv), adj = new Int32Array(idx.length);
  for (let i = 0; i < idx.length; i++) adj[fill[idx[i]]++] = i;
  const out = new Uint32Array(idx.length), src = [], nrm = [], done = new Uint8Array(idx.length);
  // cluster incident corners greedily, largest faces first
  const order = [];
  for (let v = 0; v < nv; v++) {
    order.length = 0;
    for (let k = start[v]; k < start[v + 1]; k++) order.push(adj[k]);
    const area = (c) => { const t = ((c / 3) | 0) * 3; return fn[t] * fn[t] + fn[t + 1] * fn[t + 1] + fn[t + 2] * fn[t + 2]; };
    order.sort((p, q) => area(q) - area(p));
    for (const c of order) {
      if (done[c]) continue;
      const t = ((c / 3) | 0) * 3, id = src.length; src.push(v);
      let x = 0, y = 0, z = 0;
      for (const c2 of order) {
        if (done[c2]) continue;
        const u = ((c2 / 3) | 0) * 3;
        if (c2 === c || fu[t] * fu[u] + fu[t + 1] * fu[u + 1] + fu[t + 2] * fu[u + 2] > thr) { done[c2] = 1; out[c2] = id; x += fn[u]; y += fn[u + 1]; z += fn[u + 2]; }
      }
      const l = Math.hypot(x, y, z) || 1; nrm.push(x / l, y / l, z / l);
    }
  }
  return { n: src.length, src: Int32Array.from(src), nrm: Float32Array.from(nrm), idx: out };
}
