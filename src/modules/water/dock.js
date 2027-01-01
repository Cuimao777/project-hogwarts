// Grid path planner for the harbour basin, so arriving boats find their berths around piers and posts.

export function createDockPlanner(nav, H, B) {
  const cell = 0.75, R = Math.max(B.size[0], B.size[1]) / 2 + 16;
  const x0 = B.center[0] - R, z0 = B.center[1] - R, n = Math.ceil((2 * R) / cell);
  const solid = new Uint8Array(n * n), clear = new Float32Array(n * n);
  const cx = (i) => x0 + (i + 0.5) * cell, cz = (j) => z0 + (j + 0.5) * cell;
  const ci = (x) => Math.min(n - 1, Math.max(0, Math.floor((x - x0) / cell))), cj = (z) => Math.min(n - 1, Math.max(0, Math.floor((z - z0) / cell)));
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = cx(i), z = cz(j);
    solid[j * n + i] = H.sdf(x, z) > -0.3 || nav.blocked(x, z, 0.4) ? 1 : 0;
  }
  // clearance in metres (two-pass chamfer)
  for (let k = 0; k < n * n; k++) clear[k] = solid[k] ? 0 : 1e3;
  const dg = cell * 1.414;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const k = j * n + i; let d = clear[k];
    if (i > 0) d = Math.min(d, clear[k - 1] + cell);
    if (j > 0) { d = Math.min(d, clear[k - n] + cell); if (i > 0) d = Math.min(d, clear[k - n - 1] + dg); if (i < n - 1) d = Math.min(d, clear[k - n + 1] + dg); }
    clear[k] = d;
  }
  for (let j = n - 1; j >= 0; j--) for (let i = n - 1; i >= 0; i--) {
    const k = j * n + i; let d = clear[k];
    if (i < n - 1) d = Math.min(d, clear[k + 1] + cell);
    if (j < n - 1) { d = Math.min(d, clear[k + n] + cell); if (i < n - 1) d = Math.min(d, clear[k + n + 1] + dg); if (i > 0) d = Math.min(d, clear[k + n - 1] + dg); }
    clear[k] = d;
  }
  const at = (x, z) => clear[cj(z) * n + ci(x)];
  const nearestFree = (x, z, need) => {
    const i0 = ci(x), j0 = cj(z);
    for (let r = 0; r < 12; r++) {
      let best = -1, bd = 1e9;
      for (let j = j0 - r; j <= j0 + r; j++) for (let i = i0 - r; i <= i0 + r; i++) {
        if (i < 0 || j < 0 || i >= n || j >= n || clear[j * n + i] < need) continue;
        const d = (i - i0) ** 2 + (j - j0) ** 2; if (d < bd) { bd = d; best = j * n + i; }
      }
      if (best >= 0) return best;
    }
    return -1;
  };
  const line = (ax, az, bx, bz, need) => {
    const L = Math.hypot(bx - ax, bz - az), m = Math.ceil(L / (cell * 0.6));
    for (let s = 1; s < m; s++) if (at(ax + ((bx - ax) * s) / m, az + ((bz - az) * s) / m) < need) return false;
    return true;
  };

  /** Waypoints [[x,z],...] from a to b, or null. */
  function path(ax, az, bx, bz) {
    const need = 1.1, s = nearestFree(ax, az, need), g = nearestFree(bx, bz, need);
    if (s < 0 || g < 0) return null;
    const G = new Float32Array(n * n).fill(1e9), from = new Int32Array(n * n).fill(-1), done = new Uint8Array(n * n);
    const heap = [];
    const push = (f, k) => { heap.push([f, k]); let i = heap.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (heap[p][0] <= f) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
    const pop = () => { const t = heap[0], l = heap.pop(); if (heap.length) { heap[0] = l; let i = 0; for (;;) { const a = 2 * i + 1, b = a + 1; let m = i; if (a < heap.length && heap[a][0] < heap[m][0]) m = a; if (b < heap.length && heap[b][0] < heap[m][0]) m = b; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } } return t[1]; };
    const gi = g % n, gj = (g / n) | 0;
    G[s] = 0; push(0, s);
    while (heap.length) {
      const k = pop(); if (done[k]) continue; done[k] = 1; if (k === g) break;
      const i = k % n, j = (k / n) | 0;
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        if (!di && !dj) continue;
        const a = i + di, b = j + dj; if (a < 0 || b < 0 || a >= n || b >= n) continue;
        const q = b * n + a; if (clear[q] < need || done[q]) continue;
        const c = G[k] + (di && dj ? dg : cell) * (1 + Math.max(0, 3.5 - clear[q]) * 0.8);
        if (c < G[q]) { G[q] = c; from[q] = k; push(c + Math.hypot(a - gi, b - gj) * cell, q); }
      }
    }
    if (!done[g]) return null;
    const raw = []; for (let k = g; k >= 0; k = from[k]) raw.push([cx(k % n), cz((k / n) | 0)]);
    raw.reverse();
    // string pulling
    const out = [raw[0]]; let i = 0;
    while (i < raw.length - 1) {
      let j = raw.length - 1;
      while (j > i + 1 && !line(raw[i][0], raw[i][1], raw[j][0], raw[j][1], Math.min(1.8, at(...raw[i]), at(...raw[j])))) j--;
      out.push(raw[j]); i = j;
    }
    out.push([bx, bz]);
    return out;
  }

  /** The most open spot near (x,z). */
  function open(x, z, r = 12) {
    let best = [x, z], bs = -1e9;
    for (let dz = -r; dz <= r; dz += 1.5) for (let dx = -r; dx <= r; dx += 1.5) {
      const sc = Math.min(at(x + dx, z + dz), 8) - Math.hypot(dx, dz) * 0.25; if (sc > bs) { bs = sc; best = [x + dx, z + dz]; }
    }
    return best;
  }
  return { path, clearAt: at, line, open };
}
