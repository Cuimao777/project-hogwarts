// Occlusion of a low sun or moon by distant mountains, which the near shadow cascades miss.
// A coarse visibility grid over the lake, refreshed a few rows at a time as the light moves.
import { clamp } from '../../engine/math.js';

export const HZ = { nx: 32, nz: 16 };

export function createHorizon(ctx, field) {
  const { terrain } = ctx, lvl = ctx.plan.waterLevel ?? 0;
  const C = 110, X0 = -6500, Z0 = -5500, NX = 118, NZ = 112;
  const H = new Float32Array(NX * NZ);
  let top = 0;
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) { const h = Math.max(0, terrain.heightFast(X0 + i * C, Z0 + j * C) - lvl); H[j * NX + i] = h; if (h > top) top = h; }
  const at = (x, z) => {
    const fx = (x - X0) / C, fz = (z - Z0) / C;
    if (fx < 0 || fz < 0 || fx >= NX - 1 || fz >= NZ - 1) return 0;
    const i = fx | 0, j = fz | 0, u = fx - i, v = fz - j, k = j * NX + i;
    return (H[k] * (1 - u) + H[k + 1] * u) * (1 - v) + (H[k + NX] * (1 - u) + H[k + NX + 1] * u) * v;
  };
  const vis = new Float32Array(HZ.nx * HZ.nz).fill(1);
  let cur = [0, 0, 0], job = null, row = 0;

  function cell(x, z, L) {
    let v = 1, t = 60;
    for (let i = 0; i < 70; i++) {
      const y = 1 + L[1] * t;
      if (y > top + t * 0.02 || t > 9000) break;
      const d = y - at(x + L[0] * t, z + L[2] * t);
      v = Math.min(v, clamp(0.5 + d / (t * 0.02 + 4), 0, 1));
      if (v <= 0) break;
      t = t * 1.08 + 25;
    }
    return v;
  }
  function rows(n) {
    for (let r = 0; r < n && row < HZ.nz; r++, row++) for (let i = 0; i < HZ.nx; i++) {
      vis[row * HZ.nx + i] = job[1] > 0.6 ? 1 : job[1] < -0.02 ? 0 : cell(field.x0 + ((i + 0.5) / HZ.nx) * field.w, field.z0 + ((row + 0.5) / HZ.nz) * field.h, job);
    }
    if (row >= HZ.nz) { cur = job; job = null; }
  }
  return {
    vis,
    update(L, snap) {
      const ref = job || cur, d = L[0] * ref[0] + L[1] * ref[1] + L[2] * ref[2];
      if (d < 0.99995 && !(L[1] > 0.6 && ref[1] > 0.6)) {
        if (!job || snap || d < 0.999) { job = [L[0], L[1], L[2]]; row = 0; }
        if (snap || d < 0.999) rows(HZ.nz);
      }
      if (job) rows(2);
    },
    write(U) { U.set('horizon', vis); },
    sample(x, z) { const i = clamp(Math.floor(((x - field.x0) / field.w) * HZ.nx), 0, HZ.nx - 1), j = clamp(Math.floor(((z - field.z0) / field.h) * HZ.nz), 0, HZ.nz - 1); return vis[j * HZ.nx + i]; },
  };
}

export const HORIZON_WGSL = /* wgsl */`
fn lkHz(i: vec2i) -> f32 { let c = clamp(i, vec2i(0), vec2i(${HZ.nx - 1}, ${HZ.nz - 1})); let k = c.y * ${HZ.nx} + c.x; return lkU.horizon[k >> 2u][k & 3]; }
fn lkHorizon(p: vec2f) -> f32 {
  let q = (p - lkU.field.xy) * lkU.field.zw * vec2f(${HZ.nx}.0, ${HZ.nz}.0) - 0.5;
  let i = vec2i(floor(q)); let f = fract(q);
  return mix(mix(lkHz(i), lkHz(i + vec2i(1, 0)), f.x), mix(lkHz(i + vec2i(0, 1)), lkHz(i + vec2i(1, 1)), f.x), f.y);
}`;
