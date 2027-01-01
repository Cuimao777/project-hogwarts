// CPU growth of one ivy site in wall space (u along, v up). Produces a coverage grid and woody stems.

import { rng, hash, hashString, noise2, clamp, sat, lerp, sstep, num, okP, TAU } from './util.js';

export function siteSeed(s, i) {
  let h;
  if (typeof s.seed === 'string') h = hashString(s.seed);
  else if (typeof s.seed === 'number' && isFinite(s.seed)) h = hashString('ivy' + s.seed);
  else h = Math.floor(hash(s.o[0], s.o[1], s.o[2] + i) * 4294967295);
  return h >>> 0;
}
export function isCreeper(s, i = 0) {
  if (s.species) return /creep|virginia|parthen/i.test(s.species);
  return rng(siteSeed(s, i) ^ 0x5bd1e995)() < 0.3;
}

/** Normalise a site record. Returns null if unusable. */
export function prepSite(s, i) {
  if (!s || !okP(s.o)) return null;
  const w = num(s.w, 0), h = num(s.h, 0);
  if (w < 0.3 || h < 0.3) return null;
  const v2 = (a) => { if (!a) return null; const x = a[0], z = a.length >= 3 ? a[2] : a[1], l = Math.hypot(x, z); return l > 1e-6 ? [x / l, z / l] : null; };
  let n = v2(s.n), t = v2(s.t);
  if (!n && t) n = [-t[1], t[0]];
  if (!n) n = [0, 1];
  if (!t) t = [n[1], -n[0]];
  const radius = num(s.radius, 0) > 0.05 ? s.radius : 0;
  const circ = TAU * radius;
  const holes = (Array.isArray(s.holes) ? s.holes : []).filter((q) => q && q.length >= 4).map((q) => [Math.min(q[0], q[2]), Math.min(q[1], q[3]), Math.max(q[0], q[2]), Math.max(q[1], q[3])]);
  const site = { o: [s.o[0], s.o[1], s.o[2]], t, n, w: radius ? Math.min(w, circ) : w, h, radius, a0: Math.atan2(n[0], n[1]), wrap: radius > 0 && w > circ - 0.05,
    hang: s.kind === 'hang' || s.kind === 'hanging', seed: siteSeed(s, i), creeper: isCreeper(s, i), holes, lush: clamp(num(s.lush, 0), 0, 1) };
  // keep every site right-handed (u runs to the right seen from outside)
  if (!radius && t[0] * n[1] - t[1] * n[0] < 0) {
    site.o = [s.o[0] + t[0] * w, s.o[1], s.o[2] + t[1] * w];
    site.t = [-t[0], -t[1]];
    site.holes = holes.map((q) => [w - q[2], q[1], w - q[0], q[3]]);
  }
  return site;
}

export function sitePos(S, u, v, d = 0) {
  if (S.radius) { const a = S.a0 + u / S.radius, r = S.radius + d; return [S.o[0] + Math.sin(a) * r, S.o[1] + v, S.o[2] + Math.cos(a) * r]; }
  return [S.o[0] + S.t[0] * u + S.n[0] * d, S.o[1] + v, S.o[2] + S.t[1] * u + S.n[1] * d];
}
export function siteNormal(S, u) { if (S.radius) { const a = S.a0 + u / S.radius; return [Math.sin(a), Math.cos(a)]; } return S.n; }

/** Grow. cell = grid spacing in metres. */
export function growSite(S, cell) {
  const R = rng(S.seed), ns = S.seed & 0xffff;
  const { w, h } = S;
  const gw = Math.max(2, Math.ceil(w / cell)), gh = Math.max(2, Math.ceil(h / cell));
  const cu = w / gw, cv = h / gh;
  const N = gw * gh;
  const cov = new Float32Array(N), mat = new Float32Array(N), clear = new Float32Array(N).fill(1), vary = new Float32Array(N);
  const stems = [];

  // holes, duplicated across the seam on wrapped cylinders
  let holes = S.holes;
  if (S.wrap) holes = holes.flatMap((q) => [q, [q[0] - w, q[1], q[2] - w, q[3]], [q[0] + w, q[1], q[2] + w, q[3]]]);
  const holeDist = (u, v) => {
    let best = 1e9;
    for (let i = 0; i < holes.length; i++) {
      const q = holes[i];
      const dx = Math.max(q[0] - u, u - q[2]), dy = Math.max(q[1] - v, v - q[3]);
      if (dx > best || dy > best) continue;
      const d = dx > 0 && dy > 0 ? Math.hypot(dx, dy) : Math.max(dx, dy);
      if (d < best) best = d;
    }
    return best;
  };
  const nz = (u, v, f, k = 0) => {
    if (S.wrap) { const a = (u / w) * TAU, r = (w / TAU) * f; return noise2(Math.cos(a) * r + v * f * 0.31, Math.sin(a) * r + v * f, ns + k); }
    return noise2(u * f, v * f, ns + k);
  };
  const fb = (u, v, f, k = 0, o = 3) => { let s = 0, a = 0.5, t = 0; for (let i = 0; i < o; i++) { s += a * nz(u, v, f, k + i * 7); t += a; a *= 0.5; f *= 2.1; } return s / t; };
  // irregular keep-out margin around openings
  const margin = (u, v) => Math.max(0, 0.02 + 0.8 * Math.pow(sat(fb(u, v, 0.55, 101, 2) * 1.5 + 0.4), 1.6) + 0.12 * nz(u, v, 2.3, 102));

  const idx = (i, j) => j * gw + (S.wrap ? ((i % gw) + gw) % gw : i);
  const splat = (u, v, r, amt, m) => {
    const i0 = Math.floor((u - r) / cu), i1 = Math.ceil((u + r) / cu), j0 = Math.max(0, Math.floor((v - r) / cv)), j1 = Math.min(gh - 1, Math.ceil((v + r) / cv));
    for (let j = j0; j <= j1; j++) for (let i = S.wrap ? i0 : Math.max(0, i0); i <= (S.wrap ? i1 : Math.min(gw - 1, i1)); i++) {
      const d = Math.hypot((i + 0.5) * cu - u, (j + 0.5) * cv - v) / r;
      if (d >= 1) continue;
      const k = idx(i, j), f = (1 - d * d);
      cov[k] += amt * f * f;
      if (m * f > mat[k]) mat[k] = m * f;
    }
  };

  if (!S.hang) growClimb(); else growHang();

  function growClimb() {
    const scale = clamp(Math.sqrt(w * h) / 12, 0.5, 2.0);
    const vigour = R.range(0.8, 1.15) * (1 + S.lush * 0.5);
    // coarse fields, sampled bilinearly
    const fc = Math.max(cu, 0.5), fw = Math.max(2, Math.ceil(w / fc)), fh = Math.max(2, Math.ceil(h / fc));
    const F = { gw: fw, gh: fh, cu: w / fw, cv: h / fh, wrap: S.wrap };
    const field = (fn) => { const g = new Float32Array(fw * fh); for (let j = 0; j < fh; j++) for (let i = 0; i < fw; i++) g[j * fw + i] = fn((i + 0.5) * F.cu, (j + 0.5) * F.cv); return g; };
    const occ = new Float32Array(fw * fh);
    const fidx = (u, v) => { let i = Math.floor(u / F.cu); const j = clamp(Math.floor(v / F.cv), 0, fh - 1); i = S.wrap ? ((i % fw) + fw) % fw : clamp(i, 0, fw - 1); return j * fw + i; };
    const du = (a, b) => { let d = a - b; if (S.wrap) { d = ((d % w) + w) % w; if (d > w / 2) d -= w; } return d; };

    const nRoots = clamp(Math.round((w / (9 - S.lush * 3)) * R.range(0.7, 1.25)), 1, 7);
    const roots = [];
    const edgePad = Math.min(1.2, w * 0.3);
    for (let k = 0; k < nRoots; k++) {
      const span = w / nRoots;
      for (let tries = 0; tries < 16; tries++) {
        let u = (k + R.range(0.2, 0.8)) * span;
        if (tries > 8) u = R() * w;
        if (!S.wrap) u = clamp(u, edgePad, w - edgePad);
        if (holeDist(u, 0.2) < 0.5 || holeDist(u, 1.2) < 0.35) continue;
        const main = k === Math.floor(nRoots / 2) || nRoots === 1;
        roots.push({ u, reach: Math.min(h * 0.97, h * (main || S.lush > 0.5 ? R.range(0.75, 1.0) : R.range(0.4, 0.85))), spread: clamp(span * R.range(0.3, 0.5) * (1 + S.lush * 0.6), 1.0, 7 + S.lush * 3) });
        break;
      }
    }
    if (!roots.length) return;
    const envG = field((u, v) => {
      let e = -1;
      for (const r of roots) {
        const t = v / r.reach;
        const half = r.spread * (0.75 + 0.45 * Math.sin(Math.PI * sat(t * 0.9 + 0.1))) * (1 - 0.5 * sstep(0.6, 1.1, t)) + 0.4;
        const x = Math.abs(du(u, r.u)) / half;
        e = Math.max(e, 1 - x * x - Math.max(0, t - 0.6) * 2.2);
      }
      return e + fb(u, v, 0.25 / Math.sqrt(scale), 11) * 1.1;
    });
    const env = (u, v) => sampleGrid(F, envG, u, v);
    const hdG = holes.length ? field((u, v) => Math.min(4, holeDist(u, v))) : null;
    const hd = (u, v) => { if (!hdG) return 9; const d = sampleGrid(F, hdG, u, v); return d > 1.5 ? d : holeDist(u, v); };
    const blocked = (u, v) => hdG && hd(u, v) < 0.22;

    const queue = [];
    const step = 0.35;
    const trunkR = (S.creeper ? 0.03 : 0.05) * clamp(scale, 0.6, 1.4);
    for (const r of roots) {
      const nT = r.spread > 3 ? 3 : 2;
      for (let k = 0; k < nT; k++) {
        const f = k / (nT - 1) - 0.5;
        queue.push({ u: r.u + f * 0.2, v: -0.15, a: Math.PI / 2 - f * 0.9 + R.range(-0.15, 0.15), len: r.reach * R.range(1.0, 1.3) * (1 - Math.abs(f) * 0.5), r0: trunkR * R.range(0.75, 1.25), depth: 0, bias: -f * R.range(0.5, 1.0) });
      }
      for (const sd of [-1, 1]) if (R() < 0.6) queue.push({ u: r.u, v: 0.3, a: Math.PI / 2 - sd * 1.25, len: r.spread * R.range(0.7, 1.2), r0: trunkR * 0.5, depth: 1, bias: -sd * 1.15 });
    }
    let budget = Math.floor(clamp((w * h) / 4, 25, 260));
    const OFFS = [0, 0.3, -0.3, 0.65, -0.65, 1.05, -1.05, 1.5, -1.5];
    for (let qi = 0; qi < queue.length; qi++) {
      const b = queue[qi];
      let { u, v, a } = b;
      const pts = [[u, v]]; let len = 0, nextBr = R.range(0.8, 1.8), sg = R.sign();
      const target = Math.PI / 2 + b.bias, ph = R() * 50;
      const maxSteps = Math.ceil((b.len * 1) / step);
      const runner = b.depth >= 1 && b.depth <= 2 && R() < 0.16;
      for (let s = 0; s < maxSteps; s++) {
        a += noise2(len * 0.45 + ph, ph, ns) * 0.4 + (R() - 0.5) * 0.22;
        let da = target - a; da = Math.atan2(Math.sin(da), Math.cos(da));
        a += da * (b.depth === 0 ? 0.1 : 0.07);
        let best = null, bs = -1e9;
        for (let oi = 0; oi < OFFS.length; oi++) {
          const off = OFFS[oi] * sg, aa = a + off, ca = Math.cos(aa), sa = Math.sin(aa);
          const nu = u + ca * step, nv = v + sa * step;
          if ((!S.wrap && (nu < 0.25 || nu > w - 0.25)) || nv > h - 0.2 || (nv < 0.2 && s > 1)) continue;
          if (blocked(nu, nv)) continue;
          let sc = -Math.abs(off) * 1.5 - occ[fidx(nu, nv)] * 0.25;
          if (sa < -0.2) sc -= 1.5;
          if (hdG && hd(u + ca * 0.9, v + sa * 0.9) < 0.3) sc -= 1.0;
          if (!S.wrap && Math.min(nu, w - nu) < 1.0 && (nu < w / 2 ? ca < 0 : ca > 0)) sc -= 0.5;
          if (sc > bs) { bs = sc; best = aa; }
          if (oi === 0 && sc > -0.7) break;
        }
        if (best === null) break;
        a = best; u += Math.cos(a) * step; v += Math.sin(a) * step; len += step;
        pts.push([u, v]);
        occ[fidx(u, v)] += 1;
        const t = len / b.len, e = env(u, v);
        if (!runner && t > 0.35 && e < (b.depth === 0 ? -0.7 : -0.3)) break;
        if (runner && (len > 3.5 || e < -0.9)) break;
        if (len > nextBr && b.depth < 3 && budget > 0 && t < 0.92) {
          nextBr = len + R.range(0.9, 2.0) * [1.1, 0.9, 0.8][b.depth];
          sg = -sg; budget--;
          const rem = b.len - len;
          const bl = clamp(rem * R.range(0.45, 0.85) + 1.0, 1.0, [8, 4, 2][b.depth] * clamp(scale, 0.7, 1.5));
          const ba = a + sg * R.range(0.55, 1.05);
          let bias = Math.atan2(Math.sin(ba - Math.PI / 2), Math.cos(ba - Math.PI / 2));
          queue.push({ u, v, a: ba, len: bl, r0: b.r0 * (1 - t * 0.75) * 0.62, depth: b.depth + 1, bias: clamp(bias, -1.35, 1.35) * 0.75 });
        }
      }
      if (pts.length < 3) continue;
      stems.push({ pts, r0: b.r0, r1: Math.max(0.005, b.r0 * 0.18), depth: b.depth });
      const n = pts.length;
      const baseR = [1.45, 1.15, 0.85, 0.6][b.depth] * clamp(scale, 0.65, 1.35) * vigour;
      const lushB = R.range(0.7, 1.25);
      for (let i = 0; i < n; i++) {
        const t = i / (n - 1), [pu, pv] = pts[i];
        const lush = sat(env(pu, pv) * 0.9 + 0.35);
        let rad = baseR * lushB * (0.4 + 0.8 * lush) * lerp(1, 0.3, sstep(0.55, 1, t));
        rad *= 0.75 + 0.5 * (noise2(i * 0.12 + ph, 3.3, ns) * 0.5 + 0.5);
        if (runner) rad = Math.min(rad, 0.4);
        const foot = b.depth === 0 ? lerp(0.3, 1, sstep(0.3, 1.5 + scale * 1.2, pv)) : 1;
        rad = Math.max(rad, cu * 1.6);
        const amt = ((runner ? 0.75 : (0.45 + 0.95 * lush) * (b.depth > 0 && pv < 1.2 ? 0.6 + 0.6 * lush : 1)) * foot * step) / rad;
        splat(pu, pv, rad, amt, sat((1 - t * 0.8) * [1, 0.8, 0.6, 0.5][b.depth] * (0.4 + lush)));
      }
    }
    // old growth closes into a continuous mantle
    if (S.lush > 0) for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) {
      const u = (i + 0.5) * cu, v = (j + 0.5) * cv, e = env(u, v);
      if (e < -0.1) continue;
      const k = j * gw + i, c = sat((e + 0.1) * 2.5) * S.lush;
      cov[k] = Math.max(cov[k], c * 1.3); mat[k] = Math.max(mat[k], c * 0.8);
    }
  }

  function growHang() {
    // Bunches of trailing strands under a bushy crown. Narrow strips (chained curtains) keep full ends.
    const narrow = w < 3.5;
    const endK = (u) => (S.wrap || narrow ? 1 : lerp(0.55, 1, sstep(0, Math.min(2.0, w * 0.22), Math.min(u, w - u))));
    const lenAt = (u) => clamp((0.74 + fb(u, 3.3, 0.25, 51, 3) * 0.8 + nz(u, 7.7, 0.9, 52) * 0.15) * endK(u), 0.2, 1.05);
    const crownAt = (u) => Math.min(h * 0.45, (0.6 + 1.5 * sat(fb(u, 5.1, 0.5, 54, 2) * 1.2 + 0.5) + 0.6 * lenAt(u)) * (0.6 + 0.4 * endK(u)));
    const topAt = (u) => (0.05 + 0.45 * sat(nz(u, 9.3, 0.8, 55) * 0.9 + 0.5)) * Math.min(1, h / 5);
    const limit = (u, len) => { for (const q of holes) if (u > q[0] - 0.1 && u < q[2] + 0.1 && q[3] < h + 0.5) len = Math.min(len, Math.max(0, h - q[3] - 0.1)); return len; };

    // crown coverage
    for (let i = 0; i < gw; i++) {
      const u = (i + 0.5) * cu, cr = limit(u, crownAt(u)), tp = topAt(u);
      const side = S.wrap || narrow ? 1 : sstep(-0.2, 0.8 + 0.6 * (nz(u, 2.2, 1, 56) + 0.5), Math.min(u, w - u));
      for (let j = gh - 1; j >= 0; j--) {
        const drop = h - (j + 0.5) * cv; if (drop > cr + 1) break;
        const br = fb(u, drop * 0.6, 0.9, 57, 3);
        const c = sat((1 - drop / Math.max(cr, 0.1)) * 2.2 + br * 1.3 + 0.1) * sstep(tp - 0.25, tp + 0.2, drop) * side;
        const k = j * gw + i; cov[k] = c; mat[k] = sat(1.1 - drop / Math.max(cr, 0.3));
      }
    }

    S.strands = [];
    const spacing = narrow ? 0.6 : 0.55;
    const n = Math.max(1, Math.round(w / spacing));
    for (let k = 0; k < n; k++) {
      const u = ((k + 0.2 + R() * 0.6) / n) * w;
      if (!narrow && nz(u, 1.1, 0.45, 53) < -0.5 && R() < 0.7) continue;
      let L = lenAt(u) * (0.65 + 0.5 * R());
      if (R() < 0.12) L = Math.max(L, R.range(0.85, 1));
      if (R() < 0.2) L *= 0.6;
      const len = limit(u, clamp(L, 0.1, 1) * h);
      if (len < 0.4) continue;
      const bunch = { u, len, d: 0.08 + R() * 0.22, s: R(), top: topAt(u) + 0.1, bush: R.range(0.7, 1.3), subs: [] };
      const ns2 = 2 + (R() < 0.6 ? 1 : 0);
      for (let q = 0; q < ns2; q++) {
        const sl = q === 0 ? len : limit(u, len * R.range(0.5, 0.95));
        bunch.subs.push({ dx: q === 0 ? 0 : (q === 1 ? 1 : -1) * R.range(0.1, 0.24), len: sl, d: bunch.d + (q ? R.range(-0.06, 0.12) : 0), s: R() });
      }
      S.strands.push(bunch);
      S.hangArea = (S.hangArea || 0) + len * 0.5;
    }
  }

  // ---- resolve ----
  const out = new Uint8Array(N * 4);
  let area = 0;
  // distance to openings, only evaluated near them
  const HD = new Float32Array(N).fill(9);
  for (const q of holes) {
    const i0 = Math.max(0, Math.floor((q[0] - 2) / cu)), i1 = Math.min(gw - 1, Math.ceil((q[2] + 2) / cu)), j0 = Math.max(0, Math.floor((q[1] - 2) / cv)), j1 = Math.min(gh - 1, Math.ceil((q[3] + 2) / cv));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const u = (i + 0.5) * cu, v = (j + 0.5) * cv, dx = Math.max(q[0] - u, u - q[2]), dy = Math.max(q[1] - v, v - q[3]);
      const d = dx > 0 && dy > 0 ? Math.hypot(dx, dy) : Math.max(dx, dy), k = j * gw + i;
      if (d < HD[k]) HD[k] = d;
    }
  }
  for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) {
    const k = j * gw + i, u = (i + 0.5) * cu, v = (j + 0.5) * cv;
    let c = cov[k];
    if (c <= 0.001) { clear[k] = sat(HD[k]); cov[k] = 0; continue; }
    if (!S.hang) {
      const br = fb(u, v, 0.6, 71, 3);
      c = sat((Math.min(c, 1.6) - 0.4 + br * 0.8) * 1.7);
      // ragged limits at the site border
      if (!S.wrap) { const e = Math.min(u, w - u); c *= sstep(0.0, 0.5 + 0.9 * (nz(u, v, 0.7, 81) * 0.5 + 0.5), e); }
      c *= sstep(0.0, 0.4 + 0.8 * (nz(u, v, 0.6, 82) * 0.5 + 0.5), h - v);
    }
    const d = HD[k];
    if (d < 2 && c > 0) { const m = margin(u, v); c *= sstep(m * 0.6, m + 0.3, d); }
    cov[k] = c; clear[k] = sat(d); area += c * cu * cv; // clear = distance to nearest opening, 0..1 m
    if (c > 0) vary[k] = sat(nz(u, v, 0.35, 91) * 0.9 + nz(u, v, 1.1, 92) * 0.3 + 0.5);
  }
  // drop small islands the breakup noise has all but cut loose from the main growth
  if (!S.hang && area > 4) {
    const T = 0.45, lab = new Int32Array(N).fill(-1), stack = new Int32Array(N), comps = [], cellA = cu * cv;
    const each = (k, r, fn) => {
      const i = k % gw, j = (k / gw) | 0;
      for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) {
        const jj = j + dj, ii = i + di;
        if (jj >= 0 && jj < gh && (S.wrap || (ii >= 0 && ii < gw))) fn(idx(ii, jj));
      }
    };
    for (let k0 = 0; k0 < N; k0++) {
      if (lab[k0] >= 0 || cov[k0] < T) continue;
      const id = comps.length; let sp = 0, cnt = 0, low = gh;
      lab[k0] = id; stack[sp++] = k0;
      while (sp) {
        const k = stack[--sp]; cnt++; low = Math.min(low, (k / gw) | 0);
        each(k, 1, (q) => { if (lab[q] < 0 && cov[q] >= T) { lab[q] = id; stack[sp++] = q; } });
      }
      comps.push({ a: cnt * cellA, low: low * cv });
    }
    const lim = Math.min(4, area * 0.1), drop = new Uint8Array(N);
    let any = false;
    for (let k = 0; k < N; k++) {
      const c = comps[lab[k]];
      if (c && c.a < lim && c.low > 0.6) { any = true; each(k, 2, (q) => { drop[q] = 1; }); }
    }
    if (any) {
      for (let k = 0; k < N; k++) if (lab[k] >= 0 && !(comps[lab[k]].a < lim && comps[lab[k]].low > 0.6)) each(k, 1, (q) => { drop[q] = 0; });
      for (let k = 0; k < N; k++) if (drop[k]) { area -= cov[k] * cellA; cov[k] = 0; }
    }
  }
  S.twigs = [];
  // fine twig sprays sprouting from creeper stems, seen once the leaves have fallen
  if (S.creeper && !S.hang) {
    for (const st of stems) {
      let acc = R() * 1.0, sg = R.sign();
      for (let i = 1; i < st.pts.length; i++) {
        const [u0, v0] = st.pts[i - 1], [u1, v1] = st.pts[i], sl = Math.hypot(u1 - u0, v1 - v0);
        acc += sl; if (acc < 1.15) continue;
        acc = R() * -0.7; sg = -sg;
        const a = Math.atan2(v1 - v0, u1 - u0) + sg * R.range(0.35, 1.0), size = R.range(0.6, 1.05);
        const mu = u1 + Math.cos(a) * 0.7 * size, mv = v1 + Math.sin(a) * 0.7 * size;
        if (mv < 0.3 || mv > h - 0.2 || (!S.wrap && (mu < 0.1 || mu > w - 0.1))) continue;
        if (holeDist(mu, mv) < 0.5 * size || holeDist(u1 + Math.cos(a) * 1.3 * size, v1 + Math.sin(a) * 1.3 * size) < 0.1) continue;
        if (sampleGrid({ gw, gh, cu, cv, wrap: S.wrap }, cov, mu, mv) < 0.15) continue;
        S.twigs.push({ u: u1, v: v1, a, size, s: R() });
      }
    }
  }
  // thickness follows a blurred coverage
  const blur = blurGrid(cov, gw, gh, Math.max(1, Math.round(0.8 / cu)), S.wrap);
  for (let k = 0; k < N; k++) {
    const th = S.hang ? sat(blur[k] * (0.5 + 0.7 * mat[k])) : sat(blur[k] * 1.1 * (0.55 + 0.6 * mat[k]));
    mat[k] = th;
    out[k * 4] = cov[k] * 255; out[k * 4 + 1] = th * 255; out[k * 4 + 2] = clear[k] * 255; out[k * 4 + 3] = vary[k] * 255;
  }
  Object.assign(S, { gw, gh, cu, cv, cov, thick: mat, clear, data: out, stems, area: S.hang ? S.hangArea || 0 : area });
  return S;
}

function blurGrid(src, w, h, r, wrap) {
  const tmp = new Float32Array(w * h), dst = new Float32Array(w * h);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    let s = 0; for (let d = -r; d <= r; d++) { let x = i + d; x = wrap ? ((x % w) + w) % w : clamp(x, 0, w - 1); s += src[j * w + x]; } tmp[j * w + i] = s / (2 * r + 1);
  }
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    let s = 0; for (let d = -r; d <= r; d++) s += tmp[clamp(j + d, 0, h - 1) * w + i]; dst[j * w + i] = s / (2 * r + 1);
  }
  return dst;
}

export function sampleGrid(S, g, u, v) {
  let x = u / S.cu - 0.5, y = clamp(v / S.cv - 0.5, 0, S.gh - 1);
  const x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0, y1 = Math.min(S.gh - 1, y0 + 1);
  const W = (i) => (S.wrap ? ((i % S.gw) + S.gw) % S.gw : clamp(i, 0, S.gw - 1));
  const a = W(x0), b = W(x0 + 1);
  return lerp(lerp(g[y0 * S.gw + a], g[y0 * S.gw + b], fx), lerp(g[y1 * S.gw + a], g[y1 * S.gw + b], fx), fy);
}
