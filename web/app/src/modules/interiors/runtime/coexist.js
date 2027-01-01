// Defensive coexistence with exterior collision and terrain that reach into rooms we built.

/**
 * Deep foundations of exterior masses sometimes run down through cellars and dungeons.
 * Where such a collider blocks one of our walking routes, keep only the part above the room.
 * Returns the number of colliders trimmed.
 */
export function clearIntrusions(W, match = (c) => c.tag === 'castle') {
  const C = W.C.world || W.C, nav = W.nav, L = W.L;
  if (!C?.colliders) return 0;
  const cand = [];
  for (const c of C.colliders.values()) if (c.enabled && !c.dynamic && (c.type === 'box' || c.type === 'cylinder') && match(c)) cand.push(c);
  if (!cand.length) return 0;
  const inFoot = (c, x, z, m) => {
    const dx = x - c.center[0], dz = z - c.center[2];
    if (c.type === 'cylinder') return dx * dx + dz * dz < (c.radius + m) ** 2;
    return Math.abs(dx * c.cos - dz * c.sin) < c.half[0] + m && Math.abs(dx * c.sin + dz * c.cos) < c.half[2] + m;
  };
  const lift = new Map();
  for (const e of nav.edges.values()) {
    if ((!e.enabled && !e.stairId) || e.passageId || e.kind === 'outdoor' || e.kind === 'fly' || e.kind === 'swim' || e.kind === 'bridge') continue;
    const A = L.nodeSpace.get(e.a), B = L.nodeSpace.get(e.b);
    if (!A || !B || (A.external && B.external) || A.outdoor || B.outdoor) continue;
    const pts = [nav.getNode(e.a).pos, ...(e.points || []), nav.getNode(e.b).pos];
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9, y0 = 1e9, y1 = -1e9;
    for (const p of pts) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); z0 = Math.min(z0, p[2]); z1 = Math.max(z1, p[2]); }
    for (const c of cand) {
      if (c.max[0] < x0 - 0.5 || c.min[0] > x1 + 0.5 || c.max[2] < z0 - 0.5 || c.min[2] > z1 + 0.5 || c.max[1] < y0 + 0.6 || c.min[1] > y1 + 1.8) continue;
      for (let i = 1; i < pts.length; i++) {
        const a = pts[i - 1], b = pts[i], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[2] - a[2]) / 0.5));
        for (let k = 0; k <= n; k++) {
          const t = k / n, x = a[0] + (b[0] - a[0]) * t, y = a[1] + (b[1] - a[1]) * t, z = a[2] + (b[2] - a[2]) * t;
          if (y + 0.6 > c.max[1] || y + 1.8 < c.min[1] || !inFoot(c, x, z, 0.3)) continue;
          // only inside volumes of our own
          const S = L.index.at(x, y + 1, z);
          if (S ? S.external || S.outdoor : !e.stairId) continue;
          const top = S ? Math.max(y + 2.6, Math.min(S.y + S.h, y + 6)) : y + 3.2;
          // above ground, only masses that continue overhead qualify; piers and buttresses beside a route stay
          if (!(S ? S.underground : A.underground || B.underground) && (c.max[1] - top < 1 || !inFoot(c, x, z, 0))) continue;
          if (top > (lift.get(c) ?? -1e9)) lift.set(c, top);
        }
      }
    }
  }
  W.trimmed = [];
  for (const [c, top] of lift) {
    const hi = c.max[1];
    W.trimmed.push({ type: c.type, at: c.center.map(Math.round), y0: Math.round(c.min[1]), y1: Math.round(hi), top: Math.round(top) });
    if (hi - top < 1) { c.enabled = false; C.version++; continue; }
    if (c.type === 'cylinder') c.halfHeight = (hi - top) / 2; else c.half[1] = (hi - top) / 2;
    C.move(c, [c.center[0], (hi + top) / 2, c.center[2]], c.yaw);
  }
  return lift.size;
}

/**
 * Steep terrain (the cliff under the lake) can slice through the floor just inside doorways we share with other teams,
 * lifting anyone who walks back out. Ground queries made inside those approaches ignore terrain wherever a floor exists.
 * Returns the number of approaches covered.
 */
export function shieldThresholds(W) {
  const C = W.C.world || W.C, nav = W.nav, L = W.L;
  if (!C?.heightFn || !C.groundAt || C._intShield) return 0;
  const grid = new Map(), G = 8; let n = 0;
  for (const l of L.links) {
    if (l.off || !l.foreign || !l.portals.length || !l.edge) continue;
    const e = nav.getEdge(l.edge); if (!e) continue;
    const pts = [nav.getNode(e.a).pos, ...(e.points || []), nav.getNode(e.b).pos];
    let pierced = false;
    for (let i = 1; i < pts.length && !pierced; i++) {
      const a = pts[i - 1], b = pts[i], m = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[2] - a[2]) / 0.25));
      for (let k = 0; k <= m; k++) { const t = k / m, y = a[1] + (b[1] - a[1]) * t, h = C.heightFn(a[0] + (b[0] - a[0]) * t, a[2] + (b[2] - a[2]) * t); if (h > y + 0.1 && h < y + 4) { pierced = true; break; } }
    }
    if (!pierced) continue;
    n++;
    const r = Math.max(1.5, (l.width || 2) / 2 + 0.8);
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i], dx = b[0] - a[0], dz = b[2] - a[2];
      const s = { x: a[0], z: a[2], dx, dz, l2: dx * dx + dz * dz || 1, r2: r * r, y0: Math.min(a[1], b[1]) - 1, y1: Math.max(a[1], b[1]) + 4 };
      for (let u = Math.floor((Math.min(a[0], b[0]) - r) / G); u <= Math.floor((Math.max(a[0], b[0]) + r) / G); u++) for (let v = Math.floor((Math.min(a[2], b[2]) - r) / G); v <= Math.floor((Math.max(a[2], b[2]) + r) / G); v++) {
        const k = u * 8192 + v; let q = grid.get(k); if (!q) grid.set(k, (q = [])); q.push(s);
      }
    }
  }
  if (!n) return 0;
  const base = C.groundAt, none = { terrain: false };
  C._intShield = true;
  C.groundAt = function (x, z, maxY = Infinity, opts) {
    const g = base.call(this, x, z, maxY, opts);
    if (g.collider || maxY === Infinity || (opts && opts.terrain === false)) return g;
    const q = grid.get(Math.floor(x / G) * 8192 + Math.floor(z / G)); if (!q) return g;
    for (let i = 0; i < q.length; i++) {
      const s = q[i]; if (maxY < s.y0 || maxY > s.y1) continue;
      const t = Math.max(0, Math.min(1, ((x - s.x) * s.dx + (z - s.z) * s.dz) / s.l2)), ex = x - s.x - s.dx * t, ez = z - s.z - s.dz * t;
      if (ex * ex + ez * ez > s.r2) continue;
      const f = base.call(this, x, z, maxY, opts ? { ...opts, terrain: false } : none);
      return f.y > s.y0 ? f : g;
    }
    return g;
  };
  return n;
}
