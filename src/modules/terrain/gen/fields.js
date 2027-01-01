// Assemble the per-texel fields consumed by shading and scattering.
import { Grid, bilin } from './grid.js';
import { computeEcology } from './ecology.js';

// Packed on the GPU as three RGBA8 layers:
//  A = moist, curv, ao, scree      B = canopy, conifer, heather, bracken      C = forbid, lawn, rock, flow
export const FIELD_NAMES = ['moist', 'curv', 'ao', 'scree', 'canopy', 'conifer', 'heather', 'bracken', 'forbid', 'lawn', 'rock', 'flow'];

function res(src, L, F) {
  const out = new Float32Array(F.n * F.n), s = (L.n - 1) / (F.n - 1);
  const r = Math.max(0, Math.floor(s / 2));
  for (let j = 0; j < F.n; j++) for (let i = 0; i < F.n; i++) {
    if (r === 0) { out[j * F.n + i] = bilin(src, L.n, i * s, j * s); continue; }
    let a = 0, c = 0; const ci = Math.round(i * s), cj = Math.round(j * s);
    for (let b = -r; b <= r; b++) for (let q = -r; q <= r; q++) { const x = Math.min(L.n - 1, Math.max(0, ci + q)), y = Math.min(L.n - 1, Math.max(0, cj + b)); a += src[y * L.n + x]; c++; }
    out[j * F.n + i] = a / c;
  }
  return out;
}

export function buildFields(W, raw, LEVELS, FIELDS, log = () => {}) {
  const out = {};
  for (const l of ['mid', 'far']) {
    const L = LEVELS[l], F = FIELDS[l], g = new Grid(F.x0, F.z0, F.size, F.n);
    const src = { H: new Grid(L.x0, L.z0, L.size, L.n, raw[l + '.h']), F: g };
    for (const f of ['flow', 'curv', 'curvL', 'ao', 'sed', 'rock']) src[f] = res(raw[l + '.' + f], L, F);
    const eco = computeEcology(g, src, W.plan, W.terrain);
    const curv = new Float32Array(g.n * g.n);
    for (let i = 0; i < curv.length; i++) curv[i] = Math.min(1, Math.max(0, 0.5 + (src.curv[i] - 0.5) * 0.6 + (src.curvL[i] - 0.5) * 0.6));
    out[l] = { ...eco, curv, ao: src.ao, rock: src.rock, flow: src.flow };
    log(l + ' ecology');
  }
  return out;
}
