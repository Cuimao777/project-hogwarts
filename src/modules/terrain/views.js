// Viewpoints showcasing the landscape. Ground-relative entries are [x, height above ground, z].
export function registerViews(ctx, M) {
  const { land, forest, water } = M;
  const g = (x, up, z) => [x, Math.max(0, land.height(x, z)) + up, z];
  // nudge a ground position clear of trunks
  const clear = (x, z) => {
    for (let i = 0; i < 40; i++) { const a = i * 2.4, r = i * 0.6, px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r; if (!forest.treesNear([px, 0, pz], 6, { limit: 1, shrubs: true }).length) return [px, pz]; }
    return [x, z];
  };
  const V = (id, label, position, target, fov = 55, o = {}) => ctx.addViewpoint('land_' + id, { label, position, target, fov, ...o });
  land.keepClear = [];
  const G = (id, label, a, b, fov, o) => { const [x, z] = clear(a[0], a[2]); land.keepClear.push([x, z]); V(id, label, g(x, a[1], z), g(b[0], b[1], b[2]), fov, o); };

  V('vista', 'Highland vista', [700, 650, 1900], [-300, 300, -1500], 60);
  V('glen', 'Over the northern glen', [-200, 420, -500], [-900, 350, -2600], 60);
  V('rail_glen', 'Glen beyond the viaduct', [1000, 130, 1800], [700, 200, 2200], 62);
  V('crag', 'Castle crag from the lake', [-150, 25, 190], [-60, 35, 60], 55);
  V('raven_head', 'Raven Head', [330, 30, 900], [600, 90, 770], 55);
  G('meadow', 'Meadow west of the grounds', [-416, 1.6, -360], [-560, 12, -420], 60);
  G('lawn', 'Front lawn', [-60, 1.6, -260], [-150, 8, -300], 60);
  G('heath', 'Heather moor', [1040, 2.2, -472], [900, 10, -560], 60);
  G('bracken', 'Bracken slope', [848, 1.7, 24], [760, 6, -60], 60);
  // Pick a standing spot and heading inside woodland: framed by mature trunks, with an open sight line.
  const D = forest.data;
  // height at which foliage begins, and how far it reaches
  const crownOf = (S, s) => {
    const low = S.shrub ? 0 : S.dead ? 99 : S.kind === 'pine' ? S.H * 0.5 : S.kind === 'conifer' ? S.H * S.base : S.skirt ?? Math.min(S.H * 0.3, Math.max(1.8, S.H * S.trunk * 0.9));
    return { low: low * s, r: S.crown * s, tr: S.r * s };
  };
  const around = (x, z, R) => {
    const out = [];
    forest.query(x, z, R, (t, d) => { const k = t * 10, S = forest.specList[D[k + 5]], s = D[k + 3]; out.push({ t, x: D[k], y: D[k + 1], z: D[k + 2], d, S, s, ...crownOf(S, s) }); });
    return out;
  };
  // does this tree stand in, or hang into, the first stretch of the view?
  const blocks = (o, x, z, dx, dz, reach) => {
    const ox = o.x - x, oz = o.z - z, al = ox * dx + oz * dz, ac = Math.abs(ox * dz - oz * dx);
    if (Math.hypot(ox, oz) < o.tr * 2 + 3.5) return true;
    if (al < -o.r * 0.5 || al > reach + o.r) return false;
    if (al > 0 && al < reach && ac < o.tr * 1.5 + 1.5 + al * 0.2) return true;
    const eye = land.height(x, z) + 1.7 + Math.max(0, al) * 0.12;
    return o.y + o.low < eye + 1.5 && ac < o.r * 0.9 + 1 + Math.max(0, al) * 0.25;
  };
  const frame = (x, z, want) => {
    const near = around(x, z, 36), h0 = land.height(x, z);
    let best = { s: -1e9, a: 0 };
    for (let k = 0; k < 16; k++) {
      const a = (k / 16) * 6.283, dx = Math.cos(a), dz = Math.sin(a);
      const rise = land.height(x + dx * 40, z + dz * 40) - h0;
      let s = -Math.abs(rise) * 0.5 - Math.max(0, rise) * 0.4 - Math.abs(land.height(x + dx * 12, z + dz * 12) - h0) * 1.2;
      s += (land.field('canopy', x + dx * 25, z + dz * 25) + land.field('canopy', x + dx * 50, z + dz * 50)) * 6;
      for (const o of near) {
        const ox = o.x - x, oz = o.z - z, al = ox * dx + oz * dz, ac = Math.abs(ox * dz - oz * dx);
        if (blocks(o, x, z, dx, dz, 20)) { s -= o.S.shrub ? 1 : 4; continue; }
        if (al > 5 && !o.S.shrub && ac < al * 0.8 + 3) s += (want(o.S) ? 1 : -0.4) * (0.6 + o.tr * 1.5) * (al < 24 ? 1.3 : 1.0);
      }
      if (s > best.s) best = { s, a };
    }
    return best;
  };
  const open = (x, z, dx, dz, reach) => {
    forest.remove(around(x + dx * reach * 0.5, z + dz * reach * 0.5, reach * 0.5 + 16).filter((o) => blocks(o, x, z, dx, dz, reach)).map((o) => o.t));
    for (let d = 0; d <= 18; d += 6) land.keepClear.push([x + dx * d, z + dz * d, 7]);
  };
  const W = (id, label, cx, cz, R, want, up = 5) => {
    let best = null;
    for (let i = 0; i < 140 && (i < 70 || !best); i++) {
      const r = R * Math.sqrt((i % 70) / 70), x = cx + Math.cos(i * 2.4) * r, z = cz + Math.sin(i * 2.4) * r;
      if (land.field('canopy', x, z) < 0.5 || land.streamDist(x, z) < 8 || land.slope(x, z, 6) > (i < 70 ? 0.3 : 0.6) || land.pathDist(x, z) < 6 || forest.heroes.some((h) => Math.hypot(h.x - x, h.z - z) < h.clear + 20)) continue;
      const f = frame(x, z, want); f.s -= r * 0.01;
      if (!best || f.s > best.s) best = { ...f, x, z };
    }
    if (!best) best = { x: cx, z: cz, a: 0 };
    const dx = Math.cos(best.a), dz = Math.sin(best.a);
    open(best.x, best.z, dx, dz, 20);
    V(id, label, g(best.x, 1.7, best.z), g(best.x + dx * 60, up, best.z + dz * 60), 65);
  };
  W('wood', 'Broadleaf wood', 192, -632, 140, (S) => S.kind === 'broad' && !S.dark && S.H > 10);
  W('pinewood', 'Caledonian pines', 96, -728, 260, (S) => S.id === 'scots_pine');
  // along the forest path, where the oldest trees crowd it
  {
    const path = ctx.plan.paths.find((p) => p.id === 'forest_fork_west') || ctx.plan.paths.find((p) => p.id === 'forest_path');
    let best = null;
    if (path) for (let i = 4; i < path.samples.length - 12; i += 2) {
      const a = path.samples[i];
      let j = i; while (j < path.samples.length - 1 && Math.hypot(path.samples[j][0] - a[0], path.samples[j][2] - a[2]) < 60) j++;
      const b = path.samples[j], L = Math.hypot(b[0] - a[0], b[2] - a[2]), dx = (b[0] - a[0]) / L, dz = (b[2] - a[2]) / L;
      if (forest.heroes.some((h) => Math.hypot(h.x - b[0], h.z - b[2]) < h.clear + 10)) continue;
      let s = 0;
      for (const o of around(a[0] + dx * 15, a[2] + dz * 15, 28)) {
        if (o.S.shrub) continue;
        const ox = o.x - a[0], oz = o.z - a[2], al = ox * dx + oz * dz, ac = Math.abs(ox * dz - oz * dx);
        if (blocks(o, a[0], a[2], dx, dz, 18)) { s -= 1.5; continue; }
        if (al > 4 && ac < al * 0.8 + 3) s += o.S.dark ? (o.S.dead ? 0.5 : 1 + o.S.r) * (al < 20 ? 1.5 : 1) : -0.3;
      }
      if (!best || s > best.s) best = { s, a, b, dx, dz };
    }
    if (best) { open(best.a[0], best.a[2], best.dx, best.dz, 18); V('forest', 'Forbidden Forest path', g(best.a[0], 1.7, best.a[2]), g(best.b[0], 6, best.b[2]), 65); }
  }
  W('deep_forest', 'Deep in the Forbidden Forest', -1124, -172, 160, (S) => S.dark && !S.dead && S.id !== 'yew', 7);
  V('reeds', 'Western reed beds', [-585, 2.0, 172], [-650, 1.2, 172], 60);
  for (const h of forest.heroes) {
    if (h.id === 'ancient_tree') {
      // stand back far enough to take in the whole crown, preferably on the path that leads to it
      const R = 92, top = Math.max(h.height, h.T.hi[1]);
      let best = { s: 1e9, a: 0 };
      for (let k = 0; k < 48; k++) {
        const a = (k / 48) * 6.283, x = h.x + Math.cos(a) * R, z = h.z + Math.sin(a) * R;
        const s = Math.abs(land.height(x, z) - h.y - 1) + (land.streamDist(x, z) < 6 ? 50 : 0) + Math.min(20, Math.max(0, land.pathDist(x, z)));
        if (s < best.s) best = { s, a, x, z };
      }
      // open a tapering glade between the viewer and the tree
      const dx = -Math.cos(best.a), dz = -Math.sin(best.a);
      forest.remove(around(best.x + dx * R * 0.5, best.z + dz * R * 0.5, R * 0.5 + 30).filter((o) => {
        const ox = o.x - best.x, oz = o.z - best.z, al = ox * dx + oz * dz, ac = Math.abs(ox * dz - oz * dx);
        return Math.hypot(ox, oz) < 12 + o.r * 0.6 || (al > 0 && al < R && ac < 8 + o.r * 0.8 + al * 0.36);
      }).map((o) => o.t));
      for (let d = 0; d < R - 30; d += 10) land.keepClear.push([best.x + dx * d, best.z + dz * d, 10 + d * 0.4]);
      const F = land.fields.mid, cell = F.size / (F.n - 1), can = land.F.mid.canopy;
      for (let j = Math.floor((h.z - 130 - F.z0) / cell); j <= (h.z + 130 - F.z0) / cell; j++) for (let i = Math.floor((h.x - 130 - F.x0) / cell); i <= (h.x + 130 - F.x0) / cell; i++) {
        const ox = F.x0 + i * cell - best.x, oz = F.z0 + j * cell - best.z, al = ox * dx + oz * dz, ac = Math.abs(ox * dz - oz * dx);
        if (al < -20 || al > R) continue;
        const e = Math.min(1, Math.max(0, (ac - 4 - Math.max(0, al) * 0.36) / 16)), k = j * F.n + i;
        can[k] = Math.min(can[k], 60 + 195 * e);
      }
      land.refreshFields();
      V('elder_oak', h.name, g(best.x, 7, best.z), [h.x, h.y + top * 0.46, h.z], 58);
    }
    if (h.id === 'beech_tree') V('beech', h.name, g(h.x + 32, 2.5, h.z - 24), [h.x, h.y + 13, h.z], 64);
  }
  for (const f of water?.falls || []) {
    const d = Math.max(34, f.drop * 1.9), [dx, dz] = f.dir, side = f.drop < 15 ? 0.12 : 0.35, b = f.anchor || f.bottom;
    const mid = [(f.top[0] + b[0]) / 2, (f.top[1] + b[1]) / 2, (f.top[2] + b[2]) / 2];
    const x = b[0] + dx * d - dz * d * side, z = b[2] + dz * d + dx * d * side;
    V(f.id, f.name, [x, Math.max(land.height(x, z), 0) + Math.max(6, f.drop * 0.3), z], mid, 55);
  }
  const along = (id, sid, frac, label) => {
    const c = water?.courses.find((q) => q.id === sid); if (!c) return;
    const i = Math.floor(c.pts.length * frac), p = c.pts[i], q = c.pts[Math.max(0, i - 14)];
    V(id, label, [p.x - p.dz * Math.min(2, p.wr * 0.4), p.y + 2.6 + p.wide * 3, p.z + p.dx * Math.min(2, p.wr * 0.4)], [q.x, q.y + 0.5 + p.wide * 4, q.z], 60);
  };
  along('burn', 'linn_burn', 0.62, 'Linn Burn');
  along('rapids', 'forest_burn', 0.66, 'Forest Burn rapids');
  along('gorge_floor', 'linn_burn', 0.9, 'Floor of the gorge');
}
