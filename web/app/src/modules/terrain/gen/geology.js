// Coherent jointed rock for Raven Head and its stacks: one shared, gently tilted bedding and two
// through-going joint sets organise every face.
import { ihash3, n3, sat } from './noise.js';

export const h01 = (a, b, c, s) => (ihash3(a, b, c, s) & 0xffff) / 65535;

/** Shared structural grain. dip = rise of the bedding coordinate per metre in x and z. */
export const GRAIN = { yaw: 0.5, dip: [0.1, -0.06], lean: [0.06, -0.04], skew: 0.22 };
const CA = Math.cos(GRAIN.yaw), SA = Math.sin(GRAIN.yaw);
/** Bedding coordinate of a world point. */
export const bedW = (x, y, z) => y + x * GRAIN.dip[0] + z * GRAIN.dip[1];

/** Sorted irregular boundaries covering [lo, hi]. */
export function breaks(lo, hi, size, jit, seed) {
  const E = [lo]; let i = 0;
  while (E[E.length - 1] < hi) E.push(E[E.length - 1] + size * (1 + (h01(i++, 3, 7, seed) - 0.5) * 2 * jit));
  return E;
}
export function findIn(E, t) {
  let a = 0, b = E.length - 2;
  while (a < b) { const m = (a + b + 1) >> 1; if (E[m] <= t) a = m; else b = m - 1; }
  return a;
}

/**
 * A jointed face: a grid of panels over (s along the face, w across the bedding). Each panel is a
 * plane standing `off` proud of a reference surface. Panels are unioned, giving true risers at the
 * joints and chamfered arrises on whichever side stands proud.
 *
 * S, W: boundary arrays. fill(i, j, panel) sets panel.off, panel.ts, panel.tw (slopes), panel.ch.
 */
export function panelFace(S, W, fill, { under = 1.0, reach = 6 } = {}) {
  const ns = S.length - 1, nw = W.length - 1, N = ns * nw;
  const off = new Float32Array(N), ts = new Float32Array(N), tw = new Float32Array(N), ch = new Float32Array(N), tone = new Float32Array(N);
  const p = {};
  for (let j = 0; j < nw; j++) for (let i = 0; i < ns; i++) {
    p.off = 0; p.ts = 0; p.tw = 0; p.ch = 0.5; p.tone = 0.5; p.cs = (S[i] + S[i + 1]) / 2; p.cw = (W[j] + W[j + 1]) / 2;
    fill(i, j, p);
    const q = j * ns + i; off[q] = p.off; ts[q] = p.ts; tw[q] = p.tw; ch[q] = p.ch; tone[q] = p.tone;
  }
  const cs = new Float32Array(ns), cw = new Float32Array(nw);
  for (let i = 0; i < ns; i++) cs[i] = (S[i] + S[i + 1]) / 2;
  for (let j = 0; j < nw; j++) cw[j] = (W[j] + W[j + 1]) / 2;
  const O = (i, j, s, w) => { const q = j * ns + i; return off[q] + ts[q] * (s - cs[i]) + tw[q] * (w - cw[j]); };
  const res = { tone: 0.5, j: 0 };

  // Arris treatments. f = distance to the panel plane, e = signed distance outside the panel edge,
  // g = how far the panel stands proud of its neighbour, lim = room available inside the panel.
  const arris = (f, e, g, c, lim) => (f + e + Math.min(c, g * 0.8, lim)) * 0.7071;
  // undersides recede on a longer, steeper bevel so they never form a black slot
  const bevel = (f, e, g, lim) => { const k = Math.min(g * 1.5 * under, lim); return (f + (e + k) * 0.5) * 0.894; };
  const edgeW = (f, e, g, c, lim, top) => (top ? arris(f, e, g, c * 1.2, lim) : bevel(f, e, g, lim));

  /** a = signed distance from the reference surface. Returns the displaced distance. */
  const sdf = (a, s, w, wear = 1) => {
    const i = findIn(S, s), j = findIn(W, w);
    let di = s < cs[i] ? -1 : 1, dj = w < cw[j] ? -1 : 1;
    let es = di < 0 ? s - S[i] : S[i + 1] - s, ew = dj < 0 ? w - W[j] : W[j + 1] - w;
    if (i + di < 0 || i + di >= ns) { di = 0; es = 1e3; }
    if (j + dj < 0 || j + dj >= nw) { dj = 0; ew = 1e3; }
    const q = j * ns + i, f0 = a - O(i, j, s, w);
    res.tone = tone[q]; res.j = j;
    if (es > reach && ew > reach) return f0;
    const hs = (S[i + 1] - S[i]) * 0.5, hw = (W[j + 1] - W[j]) * 0.5;
    const f1 = di ? a - O(i + di, j, s, w) : f0, f2 = dj ? a - O(i, j + dj, s, w) : f0;
    const g1 = f1 - f0, g2 = f2 - f0; // >0: neighbour recessed
    const ls = di ? Math.min(hs, (S[i + di + 1] - S[i + di]) * 0.5, reach) * 0.9 : 0, lw = dj ? Math.min(hw, (W[j + dj + 1] - W[j + dj]) * 0.5, reach) * 0.9 : 0;
    let d = f0;
    const c = ch[q] * wear;
    if (g1 > 0) d = Math.max(d, Math.min(-es, f1), arris(f0, -es, g1, c, ls));
    if (g2 > 0) d = Math.max(d, Math.min(-ew, f2), edgeW(f0, -ew, g2, c, lw, dj > 0));
    if (g1 < 0) {
      const t = Math.max(f1, es, arris(f1, es, -g1, ch[q + di] * wear, ls));
      if (t < d) { d = t; res.tone = tone[q + di]; }
    }
    if (g2 < 0) {
      const q2 = q + dj * ns;
      const t = Math.max(f2, ew, edgeW(f2, ew, -g2, ch[q2] * wear, lw, dj < 0));
      if (t < d) { d = t; res.tone = tone[q2]; res.j = j + dj; }
    }
    if (di && dj) {
      const f3 = a - O(i + di, j + dj, s, w);
      if (f3 < d) { const t = Math.max(f3, es, ew); if (t < d) d = t; }
    }
    return d;
  };
  return { sdf, res, off, ns, nw, S, W };
}


/** Continuous bedding: a few resistant beds stand out as ledges right around the mass. */
export function bedding(w, along, size, amp, seed = 1, rise0 = 0.12) {
  const P = w / size + 0.35 * Math.sin(w / size * 0.9 + seed);
  const j = Math.floor(P), t = P - j;
  const s = h01(j, 1, 1, seed), s2 = h01(j, 2, 1, seed);
  // sawtooth: each bed is proudest at its base and recedes upward; the riser sits at the bottom
  const strength = s < 0.45 ? 0.15 : (s - 0.3) * 1.4;
  const rise = rise0 + 0.1 * s2;
  const prof = t < rise ? t / rise : 1 - (t - rise) / (1 - rise);
  const fade = sat(0.55 + n3(along / (size * 6), j * 3.7, seed) * 1.5);
  return (prof - 0.4) * strength * amp * fade;
}

/** Finer fracture facets aligned with the same grain. Returns roughly [-1, 1]. */
export function facets(x, y, z, size, seed = 3, ramp = 0.3) {
  let w = (y + x * GRAIN.dip[0] + z * GRAIN.dip[1]) / (size * 0.65);
  const u = (x * CA + z * SA + y * GRAIN.lean[0]) / size, v = (-x * SA + z * CA) / (size * 1.25);
  w += 0.3 * Math.sin(w * 1.7 + u * 0.21);
  const j = Math.floor(w), fw = w - j;
  const at = (ii, jj, kk, p, q, r) => { const h = ihash3(ii, jj, kk, seed); return ((h & 255) / 255 - 0.5) * 1.1 + (p - 0.5) * (((h >>> 8) & 255) / 255 - 0.5) * 2.2 + (r - 0.5) * (((h >>> 16) & 255) / 255 - 0.5) * 2 + (q - 0.5) * ((h >>> 24) / 255 - 0.5) * 2.2; };
  const val = (jj, r) => {
    const sh = (ihash3(jj, 7, 3, seed) & 255) / 97;
    const a = u + sh, c = v + sh * 1.7, i = Math.floor(a), k = Math.floor(c), fu = a - i, fv = c - k;
    let d = at(i, jj, k, fu, fv, r);
    if (fu < ramp || fu > 1 - ramp) { const s = fu < ramp ? -1 : 1, t = 0.5 - (Math.min(fu, 1 - fu) / ramp) * 0.5; d += (at(i + s, jj, k, fu - s, fv, r) - d) * t; }
    if (fv < ramp || fv > 1 - ramp) { const s = fv < ramp ? -1 : 1, t = 0.5 - (Math.min(fv, 1 - fv) / ramp) * 0.5; d += (at(i, jj, k + s, fu, fv - s, r) - d) * t; }
    return d;
  };
  let d = val(j, fw);
  if (fw < ramp || fw > 1 - ramp) { const s = fw < ramp ? -1 : 1, t = 0.5 - (Math.min(fw, 1 - fw) / ramp) * 0.5; d += (val(j + s, fw - s) - d) * t; }
  return d;
}

/** Ridged multi-octave breakup, roughly [-1,1]. */
export function cragNoise(x, y, z, f, oct = 3) {
  let s = 0, a = 0.6, n = 0;
  x *= f; y *= f; z *= f;
  for (let i = 0; i < oct; i++) {
    const v = n3(x, y, z);
    s += (0.3 - Math.abs(v)) * 2.2 * a; n += a;
    a *= 0.5; const t = x * 1.6 + z * 1.2 + 3.1; z = z * 1.6 - x * 1.2 - 1.7; x = t; y = y * 2.03 + 5.3;
  }
  return s / n;
}

