// Defensive coexistence with exterior dressing that is instanced and therefore not clipped by the castle.

/**
 * Deep-footed chimney stacks standing over a halls room can hang through its ceiling.
 * Shorten such stacks from below, keeping their tops where they are.
 */
export function liftChimneys(W) {
  const S = W.ctx.scene;
  if (!Array.isArray(S?.batches)) return 0;
  let n = 0;
  for (const b of S.batches) {
    if (!b || !/^castle\.kit\.ch_/.test(b.name || '') || !b.data || !b.getPosition) continue;
    const bb = b.lods?.[0]?.mesh?.bounds; if (!bb?.min) continue;
    for (let i = 0; i < b.count; i++) {
      const f = b.data, o = b.dataOffset + i * 24;
      const x = f[o + 3], y = f[o + 7], z = f[o + 11], sy = f[o + 5];
      if (Math.abs(f[o + 4]) > 1e-3 || Math.abs(f[o + 6]) > 1e-3 || sy <= 0) continue;
      const foot = y + bb.min[1] * sy, top = y + bb.max[1] * sy;
      let floor = -Infinity;
      for (const r of W.rooms) {
        if (!r.built) continue;
        const l = r.L([x, y, z]), ceil = r.y + r.h;
        if (r.inset(l[0], l[2]) > 0.5 && foot < ceil && top > ceil + 2 && y > ceil) floor = Math.max(floor, ceil + 0.3);
      }
      if (floor === -Infinity) continue;
      const k = (top - floor) / (top - foot);
      f[o + 5] = sy * k; f[o + 7] = top + (y - top) * k;
      b.markDirty(i, 1); n++;
    }
  }
  return n;
}
