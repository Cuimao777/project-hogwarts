// Full terrain refinement pipeline. Used offline by tools/bake.mjs and (at reduced quality) as a runtime fallback.
import { n2, fbm, ridged, efbm, sstep, mix, sat, clamp, smin, smax, voro, hash2 } from './noise.js';
import { Grid, blur, bilin, bicubic } from './grid.js';
import { compose, protectedFeatures } from './compose.js';
import { hydraulic, incise, thermal, flowAccum, horizonAO, gullies } from './erode.js';
import { macroHeight } from './macro.js';

export function resample(src, dst, cubic = true) {
  const { n } = dst;
  for (let j = 0; j < n; j++) { const fz = (dst.Z(j) - src.z0) / src.cell; for (let i = 0; i < n; i++) { const fx = (dst.X(i) - src.x0) / src.cell; dst.data[j * n + i] = cubic ? bicubic(src.data, src.n, fx, fz) : bilin(src.data, src.n, fx, fz); } }
  return dst;
}
const down = (g, f) => { const n = Math.floor((g.n - 1) / f) + 1, o = new Grid(g.x0, g.z0, g.size, n); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) o.data[j * n + i] = g.data[j * f * g.n + i * f]; return o; };

/** Slope-aligned gullies and crag bands added in place. */
function addRelief(H, E, { wave, amp, oct, crag }) {
  const n = H.n, cell = H.cell;
  const S = blur(H.data.slice(), n, Math.max(1, (wave * 0.25) / cell), 2);
  const _v = [0, 0, 0, 0, 0];
  for (let j = 1; j < n - 1; j++) for (let i = 1; i < n - 1; i++) {
    const k = j * n + i, e = E[k]; if (e < 0.01) continue;
    const x = H.X(i), z = H.Z(j);
    const gx = (S[k + 1] - S[k - 1]) / (2 * cell), gz = (S[k + n] - S[k - n]) / (2 * cell), sl = Math.hypot(gx, gz);
    let d = gullies(x, z, gx, gz, wave, amp, oct) * sstep(0.12, 0.5, sl);
    if (crag > 0) {
      // broken crag bands: stepped outcrops on steep ground, patchy
      const patch = sstep(-0.05, 0.3, fbm(x / 420 + 31, z / 420, 3));
      const c = patch * sstep(0.35, 0.8, sl) * crag;
      if (c > 0.01) {
        const h = H.data[k] + d;
        const tilt = (x * 0.12 + z * 0.07) + n2(x / 200, z / 200) * 12;
        const st = 26 + 10 * n2(x / 900, z / 900 + 3);
        const q = (h + tilt) / st, fl = Math.floor(q), f = q - fl;
        const stepped = (fl + sstep(0.45, 0.85, f) * 0.85 + f * 0.15) * st - tilt;
        d += (stepped - h) * c * 0.75;
        d += (ridged(x / 90, z / 90, 3) - 0.4) * 9 * c;
      }
    }
    H.data[k] += d * e;
  }
}

/** Angle of repose (rise/run): most ground settles near scree angle, hard bands hold crags. */
function talusMap(G, E, bias = 0) {
  const n = G.n, tal = new Float32Array(n * n);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const k = j * n + i; if (E[k] <= 0.01) { tal[k] = 5; continue; }
    const x = G.X(i), z = G.Z(j), h = G.data[k];
    const a = n2(x / 380 + 7, z / 380), b = n2(x / 130, (z + h) / 130);
    const hard = sstep(0.1, 0.45, a + 0.5 * b);
    tal[k] = 0.66 + bias + a * 0.12 + b * 0.08 + hard * 0.7 + sstep(600, 1100, h) * 0.12;
  }
  return tal;
}

function erodeLevel(H, E, q, log) {
  const n = H.n, cell = H.cell, N = n * n;
  const before = H.data.slice();
  const dep = new Float32Array(N), flow = new Float32Array(N);
  // seed roughness so droplets find channels
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const k = j * n + i; if (E[k] > 0.01) H.data[k] += (ridged(H.X(i) / 600 + 21, H.Z(j) / 600, 5) - 0.4) * 45 * E[k] * sstep(100, 600, H.data[k]); }
  // multi-scale droplet erosion, coarse to fine
  for (const f of q.scales || []) {
    const C = down(H, f), CE = down(new Grid(H.x0, H.z0, H.size, n, E), f), c0 = C.data.slice();
    const tal = talusMap(C, CE.data, 0.05);
    if (f === q.scales[0]) {
      thermal(C.data, C.n, C.cell, { iters: 40, talusMap: tal, mask: CE.data, rate: 0.35 });
      incise(C.data, C.n, C.cell, { iters: q.incise ?? 8, k: 0.006, mask: CE.data, maxCut: 0.8 });
    }
    const lim = C.cell > 20 ? 1.3 : 1.7;
    hydraulic(C.data, C.n, C.cell, { drops: Math.round(C.n * C.n * (q.density || 1.5)), seed: 5 + f, mask: CE.data, radius: 3, life: 90, capacity: 5, erode: 0.3, deposit: 0.25, inertia: 0.1, evaporate: 0.015, gravity: 4, limit: lim });
    thermal(C.data, C.n, C.cell, { iters: C.cell > 20 ? 24 : 10, talusMap: tal, mask: CE.data, rate: 0.35 });
    for (let i = 0; i < c0.length; i++) C.data[i] = clamp(C.data[i] - c0[i], -C.cell * 4, C.cell * 3);
    const up = resample(C, H.like());
    for (let i = 0; i < N; i++) { const d = up.data[i] * E[i]; H.data[i] += d; dep[i] += d; }
    log?.('erosion /' + f);
  }
  if (q.gully) { addRelief(H, E, q.gully); log?.('relief'); }
  if (q.drops) {
    const r = hydraulic(H.data, n, cell, { drops: q.drops, seed: 9, mask: E, radius: q.radius || 2, life: q.life || 60, capacity: 5, erode: 0.3, deposit: 0.3, inertia: 0.08, evaporate: 0.02 });
    for (let i = 0; i < N; i++) { dep[i] += r.deposit[i]; flow[i] = r.flow[i]; }
    log?.('fine erosion');
  }
  // scree: variable talus angle, hard rock holds steeper faces
  const tal = talusMap(H, E, 0.08), scree = new Float32Array(N);
  thermal(H.data, n, cell, { iters: q.thermal ?? 12, talusMap: tal, mask: E, out: scree, rate: 0.3 });
  for (let i = 0; i < N; i++) { const d = H.data[i] - before[i]; H.data[i] = before[i] + clamp(d, -220, 150); if (before[i] > 0) H.data[i] = Math.max(H.data[i], Math.min(before[i], 4 + before[i] * 0.5)); }
  log?.('thermal');
  return { dep, flow, scree };
}

/** Derived surface fields, each Float32Array in 0..1. */
export function derive(H, er, aoDist) {
  const n = H.n, cell = H.cell, N = n * n, d = H.data;
  const acc = flowAccum(d, n);
  const flow = new Float32Array(N);
  for (let i = 0; i < N; i++) flow[i] = sat((Math.log2(acc[i]) - 3) / 9);
  blur(flow, n, 1, 1);
  // curvature at two scales: 0.5 flat, >0.5 convex ridge, <0.5 concave hollow
  const b1 = blur(d.slice(), n, Math.max(1, 24 / cell), 2), b2 = blur(d.slice(), n, Math.max(2, 120 / cell), 2);
  const curv = new Float32Array(N), curvL = new Float32Array(N);
  const s1 = Math.max(24, cell * 1.5) * 0.25, s2 = Math.max(120, cell * 3) * 0.3;
  for (let i = 0; i < N; i++) { curv[i] = sat(0.5 + (d[i] - b1[i]) / s1 * 0.5); curvL[i] = sat(0.5 + (d[i] - b2[i]) / s2 * 0.5); }
  const ao = horizonAO(d, n, cell, aoDist, 8, 10);
  const sed = new Float32Array(N);
  if (er) {
    const sc = blur(er.scree.slice(), n, 1, 1);
    for (let i = 0; i < N; i++) sed[i] = sat(Math.max(0, er.dep[i]) / 25 * 0.5 + sc[i] / (cell * 0.4));
    blur(sed, n, 1, 1);
  }
  return { flow, curv, curvL, ao, sed };
}

/** Reshape Raven Head: sharper crest, notches, buttress ribs. Returns height delta. */
export function headlandDelta(x, z, b, plan) {
  if (x < 380 || x > 1900 || z < 350 || z > 1150 || b < -30) return 0;
  const w = sstep(1750, 1250, x);
  if (w <= 0) return 0;
  // stacks are left to rock meshes
  for (const s of plan.headland.stacks) if (Math.hypot(x - s.center[0], z - s.center[1]) < s.radius + 14) return 0;
  const up = sstep(5, 60, b);
  // crest notches and pinnacles
  const along = x * 0.94 - z * 0.34;
  let d = (ridged(x / 160 + 3, z / 160, 4) - 0.45) * 55;
  d += Math.sin(along / 70 + n2(x / 200, z / 200) * 3) * 10;
  d += (1 - Math.abs(n2(along / 45, 3.3))) ** 3 * 18;
  d -= sstep(0.55, 0.9, n2(along / 110, 8.1) * 0.5 + 0.5) * 30;
  // keep the prow tall enough to hide the castle
  d = Math.max(d, -25);
  return d * up * w;
}

export function sampleBase(T, L) {
  const B = new Grid(L.x0, L.z0, L.size, L.n), K = B.like(), R = B.like(), info = {};
  for (let j = 0; j < L.n; j++) for (let i = 0; i < L.n; i++) { const k = j * L.n + i; B.data[k] = T.sample(B.X(i), B.Z(j), info); K.data[k] = info.lock; R.data[k] = info.rock; }
  return { B, K, R };
}

function finish(H, B, K) {
  // apply the same attenuation setRefinement applies, and return the delta to store
  const N = H.n * H.n, delta = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    const b = B.data[i], l = K.data[i];
    let d = H.data[i] - b;
    if (l > 0.98) d = 0; else if (l > 0) d = d / Math.max(0.25, 1 - l) * sstep(0.98, 0.75, l);
    delta[i] = d; H.data[i] = b + d * (1 - l);
  }
  return new Grid(H.x0, H.z0, H.size, H.n, delta);
}

/**
 * Generate far + mid levels. sample(level) -> {B,K,R}.
 * Returns { far:{H,delta,...fields}, mid:{...} }.
 */
export function generate({ plan, terrain: T, nav }, levels, q, sample, log = () => {}) {
  const F = protectedFeatures(plan, nav);
  // ---- far ----
  const fb = sample('far'); log('far base');
  const fc = compose(fb.B, fb.K, T, F, { detail: q.detail ?? 1 }); log('far compose');
  const fer = erodeLevel(fc.H, fc.E.data, q.far, log);
  const fdelta = finish(fc.H, fb.B, fb.K);

  // ---- mid ----
  const mb = sample('mid'); log('mid base');
  const mc = compose(mb.B, mb.K, T, F, { detail: q.detail ?? 1 }); log('mid compose');
  const mer = erodeLevel(mc.H, mc.E.data, q.mid, log);
  const H = mc.H, n = H.n;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const k = j * n + i, x = H.X(i), z = H.Z(j);
    H.data[k] += headlandDelta(x, z, mb.B.data[k], plan) * mc.W.data[k];
    // blend into the far level at the border
    const e = Math.min(i, j, n - 1 - i, n - 1 - j) * H.cell;
    const t = sstep(60, 700, e);
    if (t < 1) H.data[k] = mix(mb.B.data[k] + fdelta.at(x, z) * (1 - mb.K.data[k]), H.data[k], t);
  }
  const mdelta = finish(H, mb.B, mb.K);
  // far level mirrors mid inside the overlap
  for (let j = 0; j < fc.H.n; j++) for (let i = 0; i < fc.H.n; i++) {
    const x = fc.H.X(i), z = fc.H.Z(j);
    if (!H.inside(x, z)) continue;
    const k = j * fc.H.n + i; fdelta.data[k] = mdelta.at(x, z); fc.H.data[k] = H.at(x, z);
  }
  const out = { far: { H: fc.H, delta: fdelta, base: fb, comp: fc }, mid: { H, delta: mdelta, base: mb, comp: mc } };
  if (q.derive !== false) {
    Object.assign(out.far, derive(fc.H, fer, 1500)); log('far derive');
    Object.assign(out.mid, derive(H, mer, 500)); log('mid derive');
  }
  return out;
}

export const QUALITY = {
  full: {
    far: { scales: [4, 2], density: 1.5, drops: 600000, gully: { wave: 600, amp: 22, oct: 3, crag: 0 }, thermal: 8 },
    mid: { scales: [8, 4, 2], density: 1.2, drops: 2500000, radius: 3, gully: { wave: 200, amp: 7, oct: 4, crag: 1 }, thermal: 14 },
  },
  quick: {
    far: { scales: [4], drops: 100000, thermal: 4 },
    mid: { scales: [8, 4], drops: 200000, gully: { wave: 240, amp: 9, oct: 3, crag: 1 }, thermal: 4 },
  },
  fallback: {
    detail: 0.5,
    far: { scales: [], drops: 20000, gully: { wave: 700, amp: 30, oct: 2, crag: 0 }, thermal: 2 },
    mid: { scales: [2], density: 0.6, incise: 5, drops: 30000, gully: { wave: 300, amp: 12, oct: 3, crag: 0.6 }, thermal: 3 },
  },
};
