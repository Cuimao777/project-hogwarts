// Runtime refinement installed through ctx.terrain.setRefinement.
import { bilin } from './gen/grid.js';

/** Adds the baked delta field to the base height. mid/far are Grid instances holding deltas in meters. */
export function makeRefinement(mid, far) {
  const mi = 1 / mid.cell, fi = 1 / far.cell, mx0 = mid.x0, mz0 = mid.z0, mx1 = mx0 + mid.size, mz1 = mz0 + mid.size;
  const md = mid.data, mn = mid.n, fd = far.data, fn = far.n, fx0 = far.x0, fz0 = far.z0;
  return (x, z, h) => {
    if (x > mx0 && z > mz0 && x < mx1 && z < mz1) return h + bilin(md, mn, (x - mx0) * mi, (z - mz0) * mi);
    return h + bilin(fd, fn, (x - fx0) * fi, (z - fz0) * fi);
  };
}
