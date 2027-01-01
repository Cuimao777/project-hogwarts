// Public `landscape` service.
import { LAND_UNIFORMS } from './shared.wgsl.js';

export const BIOMES = ['lake', 'stream', 'shore', 'reedbed', 'path', 'grounds', 'lawn', 'meadow', 'heath', 'bracken', 'bog', 'woodland', 'pinewood', 'forbidden_forest', 'scree', 'crag', 'alpine'];

export function makeBiome(ctx, land) {
  const beds = ['lake_reed_beds_west', 'lake_reed_beds_east'].map((k) => ctx.plan.anchor(k)).filter(Boolean);
  const f = land.field;
  const sample = (x, z) => {
    const o = { height: land.height(x, z), slope: land.slope(x, z, 2) };
    for (const k of ['moist', 'curv', 'ao', 'scree', 'canopy', 'conifer', 'heather', 'bracken', 'forbid', 'lawn', 'rock', 'flow']) o[k] = f(k, x, z);
    o.pathDistance = land.pathDist(x, z); o.streamDistance = land.streamDist(x, z);
    return o;
  };
  const biomeAt = (x, z) => {
    if (typeof x === 'object') { z = x.z ?? x[x.length === 2 ? 1 : 2]; x = x.x ?? x[0]; }
    const h = land.height(x, z);
    if (h < 1.6 && h > -1.3 && beds.some((a) => Math.hypot(x - a.pos[0], z - a.pos[2]) < a.radius)) return 'reedbed';
    if (h < 0) return 'lake';
    if (land.streamDist(x, z) < 0) return 'stream';
    if (land.pathDist(x, z) < 0) return 'path';
    if (land.excluded(x, z) > 0.5) return 'grounds';
    const sl = land.slope(x, z, 3);
    if (sl > 1.0 || (f('rock', x, z) > 0.5 && sl > 0.4)) return 'crag';
    if (h < 2) return 'shore';
    const can = f('canopy', x, z);
    if (can > 0.4) return f('forbid', x, z) > 0.4 ? 'forbidden_forest' : f('conifer', x, z) > 0.55 ? 'pinewood' : 'woodland';
    if (f('lawn', x, z) > 0.5) return 'lawn';
    if (f('scree', x, z) > 0.5) return 'scree';
    if (h > 750) return 'alpine';
    if (f('heather', x, z) > 0.5) return 'heath';
    if (f('bracken', x, z) > 0.5) return 'bracken';
    if (f('moist', x, z) > 0.72 && sl < 0.1) return 'bog';
    return 'meadow';
  };
  return { biomeAt, sample };
}

export function uniformAccess(land) {
  return {
    get: (n, i) => land.U[LAND_UNIFORMS.indexOf(n) * 4 + i],
    set: (n, i, v) => { land.U[LAND_UNIFORMS.indexOf(n) * 4 + i] = v; land.upload(); },
  };
}
