// Courtyard paving: base field, borders, channels, inlays and medallions.
import { getLayout } from '../../mat/layout.js';
import { TAU, clamp, lerp, sat, sstep, hash, fbm, noise, segD, area2, flat, slabPoly, inset, pieces, frame2, quadN, vary, clipHalf, ngon, shapeD } from './util.js';
import { simplify, simplifyLoop } from './site.js';
import { M } from './mats.js';

const PM = (m) => (m === 'flags' || !m ? M('flag') : m === 'setts' ? M('sett') : m === 'turf' ? M('lawn') : m === 'soil' ? M('earth') : M(m));
export { PM };

// ---------------------------------------------------------------- single-stone UVs from the flags layout
let BLOCKS = null;
function blocks() {
  if (BLOCKS) return BLOCKS;
  const L = getLayout('flags'), b = L.blocks; BLOCKS = [];
  for (let i = 0; i < L.count; i++) { const o = i * 5, w = b[o + 2] - b[o], h = b[o + 3] - b[o + 1]; if (w > 0.6 && h > 0.45 && b[o + 2] < L.size && b[o + 3] < L.size) BLOCKS.push([b[o] + 0.07, b[o + 1] + 0.07, w - 0.14, h - 0.14]); }
  return BLOCKS;
}
/** UV mapping that keeps one slab inside a single flagstone of the texture. */
export function stoneUV(P, seed) {
  const B = blocks(), k = B[Math.floor(hash(seed, P[0][0], P[0][1]) * B.length) % B.length];
  let ax = P[1][0] - P[0][0], az = P[1][1] - P[0][1]; const l = Math.hypot(ax, az) || 1; ax /= l; az /= l;
  let u0 = 1e9, u1 = -1e9, v0 = 1e9, v1 = -1e9;
  for (const p of P) { const u = p[0] * ax + p[1] * az, v = -p[0] * az + p[1] * ax; u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); }
  const su = Math.min(1, k[2] / Math.max(0.01, u1 - u0)), sv = Math.min(1, k[3] / Math.max(0.01, v1 - v0));
  return (x, z) => [k[0] + (x * ax + z * az - u0) * su, k[1] + (-x * az + z * ax - v0) * sv];
}

export const TONES = {
  pale: [1.2, 1.18, 1.13], mid: [1, 1, 1], dark: [0.62, 0.63, 0.66], grey: [0.8, 0.8, 0.82], warm: [1.1, 1.03, 0.94], red: [1.08, 0.94, 0.88], cool: [0.9, 0.93, 0.99], moss: [0.9, 0.94, 0.86],
};

/** One dressed paving stone. */
export function paver(g, P, y, tone = TONES.mid, o = {}) {
  if (P.length < 3) return;
  const r = hash(P[0][0] * 1.7, P[0][1] * 1.3, 9.1), r2 = hash(P[1][0], P[1][1], 2.3);
  const k = (o.k ?? 1) * (0.93 + r * 0.13);
  g.mat(o.mat && o.mat !== 'flags' ? PM(o.mat) : M('slab')); vary(g, tone, k, (r2 - 0.5) * 0.04);
  const lift = Math.max(0.006, (o.lift ?? 0.012) + (g.lod ? 0 : (r2 - 0.5) * (o.jit ?? 0.006)));
  const gap = o.gap ?? 0.01;
  if (g.lod > 0) { flat(g, P, y + lift); return; }
  const Q = gap > 0 ? inset(P, gap) : P;
  let tilt = null;
  if (o.tilt !== 0 && !o.lite) {
    let cx = 0, cz = 0; for (const p of P) { cx += p[0] / P.length; cz += p[1] / P.length; }
    let ext = 0.3; for (const p of P) ext = Math.max(ext, Math.hypot(p[0] - cx, p[1] - cz));
    const amp = Math.min(0.01 * (o.tilt ?? 1), (lift * 0.6) / ext), tx = (r - 0.5) * 1.4 * amp, tz = (r2 - 0.5) * 1.4 * amp;
    tilt = (x, z) => (x - cx) * tx + (z - cz) * tz;
  }
  if (lift > 0.05) slabPoly(g, Q, y - 0.03, y + lift, o.bev ?? 0.02, null, tilt);
  else if (o.lite && Q.length === 4) liteSlab(g, Q, y, lift, o.bev ?? 0.025);
  else flushSlab(g, Q, y, lift, o.bev ?? 0.02, tilt);
}
/** Cheapest bevelled stone: arrises on the long sides only. */
function liteSlab(g, P, y, lift, bev) {
  if (area2(P) > 0) P = [P[3], P[2], P[1], P[0]];
  const l0 = Math.hypot(P[1][0] - P[0][0], P[1][1] - P[0][1]), l1 = Math.hypot(P[2][0] - P[1][0], P[2][1] - P[1][1]);
  if (l1 > l0) P = [P[1], P[2], P[3], P[0]];
  const k = Math.min(0.3, bev / Math.max(0.05, Math.min(l0, l1))), [a, b, c, d] = P, t = y + lift;
  const M2 = (p, q) => [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k];
  const A = M2(a, d), B = M2(b, c), C = M2(c, b), D = M2(d, a);
  const v = g.v(A[0], t, A[1], 0, 1, 0); g.v(B[0], t, B[1], 0, 1, 0); g.v(C[0], t, C[1], 0, 1, 0); g.v(D[0], t, D[1], 0, 1, 0); g.qi(v, v + 1, v + 2, v + 3);
  const w0 = g._wear, a0 = g._ao; g.wear(Math.min(1, w0 + 0.4)); g.ao(a0 * 0.85);
  let ex = -(b[1] - a[1]), ez = b[0] - a[0]; const l = Math.hypot(ex, ez) || 1; ex = (ex / l) * 0.6; ez = (ez / l) * 0.6;
  let q = g.v(a[0], y - 0.004, a[1], ex, 0.8, ez); g.v(b[0], y - 0.004, b[1], ex, 0.8, ez); g.v(B[0], t, B[1], ex, 0.8, ez); g.v(A[0], t, A[1], ex, 0.8, ez); g.qi(q, q + 1, q + 2, q + 3);
  q = g.v(c[0], y - 0.004, c[1], -ex, 0.8, -ez); g.v(d[0], y - 0.004, d[1], -ex, 0.8, -ez); g.v(D[0], t, D[1], -ex, 0.8, -ez); g.v(C[0], t, C[1], -ex, 0.8, -ez); g.qi(q, q + 1, q + 2, q + 3);
  g.wear(w0); g.ao(a0);
}
/** Nearly flush stone: a top and a soft arris only. */
function flushSlab(g, P, y, lift, bev, tilt) {
  if (area2(P) > 0) P = P.slice().reverse();
  const n = P.length, Q = inset(P, bev);
  let nx = 0, ny = 1, nz = 0;
  if (tilt) { nx = -(tilt(1, 0) - tilt(0, 0)); nz = -(tilt(0, 1) - tilt(0, 0)); const l = Math.hypot(nx, 1, nz); nx /= l; ny /= l; nz /= l; }
  const Y = (p) => y + lift + (tilt ? tilt(p[0], p[1]) : 0);
  const base = g.nv;
  for (const p of Q) g.v(p[0], Y(p), p[1], nx, ny, nz);
  for (let i = 1; i < n - 1; i++) g.tri(base, base + i, base + i + 1);
  const w0 = g._wear, a0 = g._ao; g.wear(Math.min(1, w0 + 0.4)); g.ao(a0 * 0.85);
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, a = P[i], b = P[j];
    let ex = b[1] - a[1], ez = -(b[0] - a[0]); const l = Math.hypot(ex, ez) || 1; ex = (-ex / l) * 0.6; ez = (-ez / l) * 0.6;
    const v = g.v(a[0], y - 0.004, a[1], ex, 0.8, ez); g.v(b[0], y - 0.004, b[1], ex, 0.8, ez);
    g.v(Q[j][0], Y(Q[j]), Q[j][1], ex, 0.8, ez); g.v(Q[i][0], Y(Q[i]), Q[i][1], ex, 0.8, ez);
    g.qi(v, v + 1, v + 2, v + 3);
  }
  g.wear(w0); g.ao(a0);
}

// ---------------------------------------------------------------- base field
export function baseField(K0, g, S) {
  const { N, cs, o, fld, wd, bnd, F, bb } = K0, lod = g.lod;
  const step = lod === 0 ? (S.step || 2) : lod === 1 ? 4 : 8, sub = lod === 2 ? 2 : 1;
  const y = K0.fy, base = S.tone || TONES.mid, moss = (S.moss ?? 0.4) * 0.6;
  // tangent along local x
  g.tangent(F.c, 0, -F.s, 1);
  const uvs = S.uvs || 1, uo = (K0.seed % 7) * 1.3;
  const attr = (x, z, w, e) => {
    const n1 = fbm(x * 0.07, z * 0.07, K0.seed), n2 = noise(x * 0.21, z * 0.21, K0.seed + 5);
    const rd = K0.routeD(x, z), cd = Math.hypot(x - K0.cx, z - K0.cz);
    const worn = Math.max(1 - sstep(0.5, 3.5, rd), 1 - sstep(3, 9, cd));
    const near = 1 - sstep(0.3, 4.5, w);
    const damp = sat((near * 0.5 + Math.max(0, n1 - 0.15) * 0.8 + (1 - sstep(0, 2.5, e)) * 0.35) * moss * 1.5 - worn * 0.5);
    const ao = lerp(0.6, 1, sstep(0, 4, w));
    const k = 1 + n1 * 0.13 + n2 * 0.05 + worn * 0.08;
    g.tint(base[0] * k, base[1] * k, base[2] * k * (1 - n2 * 0.02));
    g.extra(ao, 0, worn * 0.6, damp);
  };
  const cache = new Map(), grid = new Int32Array(N * N).fill(-1);
  const V = (i, j) => {
    const key = j * N + i; let v = grid[key]; if (v >= 0) return v;
    const lx = o + i * cs, lz = o + j * cs, x = F.x + lx * F.c + lz * F.s, z = F.z - lx * F.s + lz * F.c;
    attr(x, z, wd[key], bnd[key]);
    v = g.v(x, y + (S.lift || 0), z, 0, 1, 0, lx * uvs + uo, -lz * uvs);
    grid[key] = v; return v;
  };
  const mat0 = PM(S.mat || 'flags');
  const matAt = S.zone ? (i, j) => PM(S.zone(...F.w(o + (i + 0.5) * cs, o + (j + 0.5) * cs), wd[j * N + i]) || 'flags') : () => mat0;
  const i0 = Math.floor(bb[0] / step) * step, j0 = Math.floor(bb[1] / step) * step;
  const cell = (i, j) => {
    const k = j * N + i, a = fld[k], b = fld[k + 1], c = fld[k + N + 1], d = fld[k + N];
    const cnt = (a > 0) + (b > 0) + (c > 0) + (d > 0); if (!cnt) return;
    g.mat(matAt(i, j));
    if (cnt === 4) { g.qi(V(i, j), V(i, j + 1), V(i + 1, j + 1), V(i + 1, j)); return; }
    const C4 = [[i, j, a], [i, j + 1, d], [i + 1, j + 1, c], [i + 1, j, b]], out = [];
    for (let e = 0; e < 4; e++) {
      const p = C4[e], q = C4[(e + 1) % 4];
      if (p[2] > 0) out.push(V(p[0], p[1]));
      if ((p[2] > 0) !== (q[2] > 0)) {
        const t = p[2] / (p[2] - q[2]), fi = lerp(p[0], q[0], t), fj = lerp(p[1], q[1], t);
        const key = Math.round(fi * 64) * 65536 + Math.round(fj * 64);
        let v = cache.get(key);
        if (v === undefined) {
          const lx = o + fi * cs, lz = o + fj * cs, [x, z] = F.w(lx, lz), kp = p[1] * N + p[0], kq = q[1] * N + q[0];
          const w = lerp(wd[kp], wd[kq], t), ed = lerp(bnd[kp], bnd[kq], t);
          attr(x, z, w, ed);
          const open = ed < w + 0.35;
          v = g.v(x, y + (S.lift || 0) - (open && S.sink !== false ? 0.07 : 0), z, 0, 1, 0, lx * uvs + uo, -lz * uvs); cache.set(key, v);
        }
        out.push(v);
      }
    }
    for (let e = 1; e < out.length - 1; e++) g.tri(out[0], out[e], out[e + 1]);
  };
  for (let j = j0; j < bb[3]; j += step) for (let i = i0; i < bb[2]; i += step) {
    const s = Math.min(step, N - 1 - i, N - 1 - j);
    let full = s === step, any = false; const m0 = matAt(i, j);
    for (let b = 0; b <= s && (full || !any); b++) for (let a = 0; a <= s; a++) {
      const f = fld[(j + b) * N + i + a] > 0; if (f) any = true; else full = false;
      if (full && S.zone && a < s && b < s && matAt(i + a, j + b) !== m0) full = false;
    }
    if (full) { g.mat(m0); g.qi(V(i, j), V(i, j + s), V(i + s, j + s), V(i + s, j)); }
    else if (any) {
      if (sub > 1) { for (let b = 0; b + sub <= s; b += sub) for (let a = 0; a + sub <= s; a += sub) { const k = (j + b) * N + i + a; if (fld[k] > 0 || fld[k + sub] > 0 || fld[k + sub * N] > 0 || fld[k + sub * N + sub] > 0 || fld[k + N + 1] > 0) { g.mat(m0); g.qi(V(i + a, j + b), V(i + a, j + b + sub), V(i + a + sub, j + b + sub), V(i + a + sub, j + b)); } } }
      else for (let b = 0; b < s; b++) for (let a = 0; a < s; a++) cell(i + a, j + b);
    }
  }
  g.tan = 0; g.reset();
}

// ---------------------------------------------------------------- strips
/** Resample a polyline to roughly even spacing. */
export function resample(P, st, closed = false) {
  const Q = closed ? [...P, P[0]] : P, out = [Q[0]]; let acc = 0;
  for (let i = 1; i < Q.length; i++) {
    const a = Q[i - 1], b = Q[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]); let s = st - acc;
    while (s <= l) { out.push([lerp(a[0], b[0], s / l), lerp(a[1], b[1], s / l)]); s += st; }
    acc = l - (s - st);
  }
  if (!closed) { const e = Q[Q.length - 1], l = out[out.length - 1]; if (Math.hypot(e[0] - l[0], e[1] - l[1]) > st * 0.3) out.push(e); else out[out.length - 1] = e; }
  return out;
}
function normals(P, closed) {
  const n = P.length;
  return P.map((p, i) => {
    const a = P[i > 0 ? i - 1 : closed ? n - 1 : 0], b = P[i < n - 1 ? i + 1 : closed ? 0 : n - 1];
    let tx = b[0] - a[0], tz = b[1] - a[1]; const l = Math.hypot(tx, tz) || 1; tx /= l; tz /= l;
    let k = 1;
    if ((closed || (i > 0 && i < n - 1))) { const ex = p[0] - a[0], ez = p[1] - a[1], el = Math.hypot(ex, ez) || 1; k = 1 / Math.max(0.6, (ex * tx + ez * tz) / el); }
    return [-tz * k, tx * k]; // left of travel (inside for contours)
  });
}
/** Continuous profiled strip along a polyline. prof: [[offset, dy, ao?]] with offset to the left of travel. */
export function strip(g, P, y, prof, o = {}) {
  if (P.length < 2) return;
  const closed = !!o.closed, Nn = normals(P, closed), n = P.length, cnt = closed ? n + 1 : n;
  let s = 0; const S = [0]; for (let i = 1; i < cnt; i++) { const a = P[i - 1], b = P[i % n]; s += Math.hypot(b[0] - a[0], b[1] - a[1]); S.push(s); }
  const a0 = g._ao;
  for (let j = 0; j < prof.length - 1; j++) {
    const A = prof[j], B = prof[j + 1], dd = B[0] - A[0], dy = B[1] - A[1], l = Math.hypot(dd, dy) || 1;
    // surface faces up when travelling +offset; normal = (-dy, dd)
    const no = -dy / l, ny = dd / l, base = g.nv;
    for (let i = 0; i < cnt; i++) {
      const p = P[i % n], q = Nn[i % n], ql = Math.hypot(q[0], q[1]) || 1, ux = q[0] / ql, uz = q[1] / ql;
      if (o.tan !== false) g.tangent(uz, 0, -ux, -1);
      g.ao(a0 * (A[2] ?? 1)); g.v(p[0] + q[0] * A[0], y + A[1], p[1] + q[1] * A[0], ux * no, ny, uz * no, S[i], A[0] + A[1]);
      g.ao(a0 * (B[2] ?? 1)); g.v(p[0] + q[0] * B[0], y + B[1], p[1] + q[1] * B[0], ux * no, ny, uz * no, S[i], B[0] + B[1]);
    }
    for (let i = 0; i < cnt - 1; i++) { const v = base + i * 2; g.qi(v, v + 1, v + 3, v + 2); }
  }
  g.ao(a0); g.tan = 0;
}
/** Row of individual stones along a polyline between offsets o0..o1. */
export function course(g, P, y, o0, o1, tone, o = {}) {
  if (P.length < 2) return;
  if (g.lod > 0 || o.cheap) { g.mat(o.mat && o.mat !== 'flags' ? PM(o.mat) : M('slab')); vary(g, tone, 1); strip(g, P, y, [[o0, o.lift ?? 0.012], [o1, o.lift ?? 0.012]], { closed: o.closed }); return; }
  const Q = o.closed ? [...P, P[0]] : P;
  let total = 0; const S = [0]; for (let i = 1; i < Q.length; i++) { total += Math.hypot(Q[i][0] - Q[i - 1][0], Q[i][1] - Q[i - 1][1]); S.push(total); }
  if (total < 0.2) return;
  const Nn = normals(P, o.closed); if (o.closed) Nn.push(Nn[0]);
  let idx = 1;
  const at = (s) => { while (idx < S.length - 1 && S[idx] < s) idx++; while (idx > 1 && S[idx - 1] > s) idx--; const t = clamp((s - S[idx - 1]) / ((S[idx] - S[idx - 1]) || 1), 0, 1), a = Q[idx - 1], b = Q[idx], na = Nn[idx - 1], nb = Nn[idx]; return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(na[0], nb[0], t), lerp(na[1], nb[1], t)]; };
  for (const [s0, s1] of pieces(total, o.lo ?? 0.6, o.hi ?? 1.2, o.seed ?? P[0][0])) {
    const A = at(s0), B = at(s1);
    if (o.skip && o.skip((A[0] + B[0]) / 2 + A[2] * (o0 + o1) / 2, (A[1] + B[1]) / 2 + A[3] * (o0 + o1) / 2)) continue;
    paver(g, [[A[0] + A[2] * o0, A[1] + A[3] * o0], [B[0] + B[2] * o0, B[1] + B[3] * o0], [B[0] + B[2] * o1, B[1] + B[3] * o1], [A[0] + A[2] * o1, A[1] + A[3] * o1]], y, tone, o);
  }
}
/** Split a polyline into runs where pred holds. */
export function runs(P, pred, closed = false, minLen = 1.5) {
  let Q = P;
  if (closed) { const k = P.findIndex((p) => !pred(p[0], p[1])); if (k < 0) return [{ P, closed: true }]; Q = [...P.slice(k), ...P.slice(0, k + 1)]; }
  const out = []; let cur = [];
  const flush = () => { if (cur.length > 1) { let l = 0; for (let i = 1; i < cur.length; i++) l += Math.hypot(cur[i][0] - cur[i - 1][0], cur[i][1] - cur[i - 1][1]); if (l >= minLen) out.push({ P: cur, closed: false }); } cur = []; };
  for (const p of Q) { if (pred(p[0], p[1])) cur.push(p); else flush(); }
  flush(); return out;
}

// ---------------------------------------------------------------- radial work
const pol = (cx, cz, r, a) => [cx + Math.sin(a) * r, cz + Math.cos(a) * r];
export function arcPts(cx, cz, r, a0 = 0, a1 = TAU, st = 0.8) { const n = Math.max(3, Math.ceil((Math.abs(a1 - a0) * r) / st)), full = Math.abs(a1 - a0) > TAU - 1e-3; return Array.from({ length: full ? n : n + 1 }, (_, i) => pol(cx, cz, r, a0 + ((a1 - a0) * i) / n)); }

/** Annulus of wedge stones. */
export function ring(g, cx, cz, r0, r1, y, tone, o = {}) {
  const a0 = o.a0 ?? 0, a1 = o.a1 ?? a0 + TAU, span = a1 - a0, rm = (r0 + r1) / 2;
  let n = o.n || Math.max(3, Math.round((span * rm) / (o.len ?? 0.9)));
  if (g.lod > 0) n = Math.max(Math.min(n, 6), Math.round(n * (g.lod > 1 ? 0.4 : 0.7)));
  if (g.lod > 0 && !o.alt) {
    g.mat(o.mat && o.mat !== 'flags' ? PM(o.mat) : M('slab')); vary(g, tone, 1);
    const m = Math.max(8, Math.round(n * (g.lod > 1 ? 0.7 : 0.85)));
    if (!o.skip) { g.lathe([[r1, y + (o.lift ?? 0.012)], [r0, y + (o.lift ?? 0.012)]], { x: cx, z: cz, seg: m, a0, a1 }); return; }
  }
  const ph = o.ph ?? (o.n ? 0 : hash(r0, cx) * 0.5);
  for (let i = 0; i < n; i++) {
    const b0 = a0 + ((i + (span > TAU - 1e-3 ? ph : 0)) / n) * span, b1 = b0 + span / n, bm = (b0 + b1) / 2;
    if (o.skip) { const p = pol(cx, cz, rm, bm); if (o.skip(p[0], p[1])) continue; }
    const t = o.alt && i % 2 ? o.alt : tone;
    const wide = (span / n) * r1 > 1.0 && rm < 5 && g.lod === 0;
    const P = r0 < 0.01 ? [pol(cx, cz, 0, 0), pol(cx, cz, r1, b0), pol(cx, cz, r1, b1)] : wide ? [pol(cx, cz, r0, b0), pol(cx, cz, r0, bm), pol(cx, cz, r0, b1), pol(cx, cz, r1, b1), pol(cx, cz, r1, bm), pol(cx, cz, r1, b0)] : [pol(cx, cz, r0, b0), pol(cx, cz, r0, b1), pol(cx, cz, r1, b1), pol(cx, cz, r1, b0)];
    paver(g, P, y, t, o);
  }
}
/** Flat annulus with circumferential UVs (for setts laid in rings). */
export function annulus(g, cx, cz, r0, r1, y, mat, tone, o = {}) {
  const a0 = o.a0 ?? 0, a1 = o.a1 ?? a0 + TAU, rm = (r0 + r1) / 2, n = Math.max(6, Math.round(((a1 - a0) * r1) / g.L(0.8, 1.6, 3)));
  g.mat(PM(mat)); vary(g, tone || TONES.mid, 1);
  const sc = o.uvs || 1;
  // quantise circumference to whole tiles to hide the seam
  const circ = (a1 - a0) * rm * sc, tile = mat === 'setts' ? 4.8 : 8, k = Math.abs(a1 - a0) > 6.28 ? (Math.max(1, Math.round(circ / tile)) * tile) / circ : 1;
  for (let i = 0; i < n; i++) {
    const b0 = lerp(a0, a1, i / n), b1 = lerp(a0, a1, (i + 1) / n), bm = (b0 + b1) / 2;
    if (o.skip) { const p = pol(cx, cz, rm, bm); if (o.skip(p[0], p[1])) continue; }
    g.tangent(Math.cos(bm), 0, -Math.sin(bm), 1);
    const u0 = (b0 - a0) * rm * sc * k, u1 = (b1 - a0) * rm * sc * k;
    const A = pol(cx, cz, r1, b0), B = pol(cx, cz, r1, b1), C = pol(cx, cz, r0, b1), D = pol(cx, cz, r0, b0);
    const v = g.v(A[0], y, A[1], 0, 1, 0, u0, 0); g.v(B[0], y, B[1], 0, 1, 0, u1, 0); g.v(C[0], y, C[1], 0, 1, 0, u1, (r1 - r0) * sc); g.v(D[0], y, D[1], 0, 1, 0, u0, (r1 - r0) * sc);
    g.qi(v, v + 1, v + 2, v + 3);
  }
  g.tan = 0;
}
/** Textured flat polygon with UVs in a frame. */
export function patch(g, P, y, mat, tone, F, o = {}) {
  if (P.length < 3) return;
  g.mat(PM(mat)); vary(g, tone || TONES.mid, 1);
  if (o.ao) g.ao(o.ao); if (o.damp) g.damp(o.damp); if (o.wear) g.wear(o.wear);
  const sc = o.uvs || 1;
  if (F) { g.tangent(F.c, 0, -F.s, 1); flat(g, P, y, (x, z) => { const l = F.l(x, z); return [l[0] * sc + (o.uo || 0), -l[1] * sc]; }); g.tan = 0; }
  else flat(g, P, y);
  g.extra();
}
export const rectP = (F, x0, z0, x1, z1) => [F.w(x0, z0), F.w(x1, z0), F.w(x1, z1), F.w(x0, z1)];

/** Straight paved walk from a to b with edging courses. */
export function walk(K0, g, a, b, w, o = {}) {
  const dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz); if (L < 0.5) return;
  const ux = dx / L, uz = dz / L, y = K0.fy + (o.dy ?? 0.006);
  // frame with local z along the walk
  const F = frame2(a[0], a[1], Math.atan2(ux, uz));
  let end = L; for (let s = 0; s < L; s += 0.5) { const p = F.w(0, s); if (!K0.inside(p[0], p[1], 0.2) && s > 1) { end = s; break; } }
  const hw = w / 2, e = o.edge ?? 0.3;
  const G = o.across ? frame2(a[0], a[1], Math.atan2(ux, uz) + Math.PI / 2) : F;
  patch(g, rectP(F, -hw + e, 0, hw - e, end), y, o.mat || 'flags', o.tone, G, { wear: 0.6, uvs: o.uvs, uo: hash(a[0], a[1]) * 8 });
  if (e > 0) for (const s of [-1, 1]) {
    const P = [F.w(s * (hw - e / 2), 0), F.w(s * (hw - e / 2), end)];
    course(g, P, y, -e / 2, e / 2, o.edgeTone || TONES.dark, { lift: 0.01, lo: 1.0, hi: 1.7, lite: true, skip: (x, z) => !K0.inside(x, z, 0.3) });
  }
  if (o.cross && g.lod < 2) for (let s = o.cross; s < end - 0.5; s += o.cross) course(g, [F.w(-hw + e, s), F.w(hw - e, s)], y, -0.14, 0.14, o.edgeTone || TONES.dark, { lift: 0.008 });
  return end;
}

/** Drainage channel: dished gutter between two kerb lines. */
export function channel(g, P, y, o = {}) {
  const w = o.w ?? 0.36, h = w / 2;
  g.mat('steps').tint(0.72, 0.73, 0.72).damp(0.25);
  if (g.lod > 0) { strip(g, P, y, [[-h, 0.008, 0.7], [h, 0.008, 0.7]], { closed: o.closed }); g.reset(); return; }
  strip(g, P, y, [[-h - 0.12, -0.01], [-h - 0.1, 0.028], [-h, 0.028], [0, 0.006, 0.55], [h, 0.028], [h + 0.1, 0.028], [h + 0.12, -0.01]], { closed: o.closed });
  g.reset();
  // iron grates at intervals
  let acc = o.phase ?? 3; const every = o.every ?? 11;
  for (let i = 1; i < P.length; i++) {
    const a = P[i - 1], b = P[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]); acc += l;
    if (acc > every && l > 0.01) { acc = 0; grate(g, (a[0] + b[0]) / 2, y + 0.03, (a[1] + b[1]) / 2, Math.atan2(b[0] - a[0], b[1] - a[1]), w); }
  }
}
export function grate(g, x, y, z, yaw, w = 0.36) {
  g.at(x, y, z, yaw);
  g.mat('dark').floor(-w / 2, -0.3, w / 2, 0.3, -0.012);
  g.mat('iron');
  for (let i = 0; i < 6; i++) { const zz = -0.25 + i * 0.1; g.floor(-w / 2, zz - 0.02, w / 2, zz + 0.02, 0.004); }
  g.box(-0.015, -0.02, -0.3, 0.015, 0.006, 0.3, 'y');
  g.pop();
}

/** Raised kerb along a polyline (offset to the left). */
export function kerb(K0, g, P, o = {}) {
  const w = o.w ?? 0.28, h = o.h ?? 0.12, y = o.y ?? K0.fy, tone = o.tone || TONES.mid;
  if (g.lod > 0) { g.mat(M('slab')); vary(g, tone, 1); strip(g, P, y, [[-w / 2, -0.15, 0.7], [-w / 2, h], [w / 2, h], [w / 2, -0.15, 0.7]], { closed: o.closed }); g.reset(); return; }
  course(g, P, y, -w / 2, w / 2, tone, { lift: h, bev: 0.03, lo: 0.9, hi: 1.6, closed: o.closed, gap: 0.008, skip: o.skip, jit: 0.02 });
  // deeper skirt so kerbs never float
  g.mat('steps').tint(0.7); strip(g, P, y, [[-w / 2 + 0.01, -0.4, 0.6], [-w / 2 + 0.01, 0, 0.8]], { closed: o.closed }); strip(g, P, y, [[w / 2 - 0.01, 0, 0.8], [w / 2 - 0.01, -0.4, 0.6]], { closed: o.closed });
  g.reset();
}

// ---------------------------------------------------------------- medallions
function star(g, cx, cz, y, n, r0, r1, rm, A, B, ph = 0) {
  for (let i = 0; i < n; i++) {
    const a = ph + (i / n) * TAU, d = TAU / n / 2;
    const c = pol(cx, cz, r0, a), tip = pol(cx, cz, r1, a), l = pol(cx, cz, rm, a - d), r = pol(cx, cz, rm, a + d);
    paver(g, [c, l, tip], y, A, { lift: 0.02, gap: 0.008, tilt: 0 }); paver(g, [c, tip, r], y, B, { lift: 0.02, gap: 0.008, tilt: 0 });
  }
}
function brassRing(g, cx, cz, r, y, w = 0.05) { g.mat('bronze').lathe(g.lod ? [[r + w, y + 0.012], [r - w, y + 0.012]] : [[r + w, y], [r, y + 0.012], [r - w, y]], { x: cx, z: cz, seg: g.L(40, 24, 12) }); }

export function medallion(K0, g, kind, R, cx = K0.cx, cz = K0.cz, ph = 0) {
  const y = K0.fy + 0.012, T = TONES, lod = g.lod;
  // dark bedding under the joints
  g.mat(M('slab')).tint(0.45).lathe([[R, y + 0.002], [0, y + 0.002]], { x: cx, z: cz, seg: g.L(40, 20, 12) }); g.reset();
  g.wear(0.4);
  switch (kind) {
    case 'compass': {
      ring(g, cx, cz, R * 0.9, R, y, T.pale, { len: 1.1 });
      ring(g, cx, cz, R * 0.8, R * 0.9, y, T.dark, { n: 32, alt: T.warm });
      annulus(g, cx, cz, R * 0.2, R * 0.8, y + 0.008, 'setts', [0.95, 0.95, 0.97]);
      star(g, cx, cz, y + 0.004, 8, 0.01, R * 0.56, R * 0.2, T.warm, T.dark, ph + TAU / 16);
      star(g, cx, cz, y + 0.012, 4, 0.01, R * 0.79, R * 0.2, T.pale, T.red, ph);
      star(g, cx, cz, y + 0.008, 4, 0.01, R * 0.66, R * 0.18, T.pale, T.dark, ph + TAU / 8);
      if (lod < 2) { brassRing(g, cx, cz, R * 0.8, y + 0.012); brassRing(g, cx, cz, R * 0.42, y + 0.01, 0.035); }
      g.mat('bronze').lathe([[R * 0.1, y + 0.03], [R * 0.08, y + 0.05], [0, y + 0.055]], { x: cx, z: cz, seg: 16 });
      break;
    }
    case 'rose': { // interlaced petals
      ring(g, cx, cz, R * 0.88, R, y, T.mid, { len: 1.0 });
      ring(g, cx, cz, R * 0.8, R * 0.88, y, T.dark, { len: 0.7 });
      annulus(g, cx, cz, 0.01, R * 0.8, y + 0.008, 'flags', T.cool, { uvs: 1.6 });
      const n = 8;
      for (let i = 0; i < n; i++) {
        const a = ph + (i / n) * TAU, pts = [], m = lod ? 3 : 6;
        for (let k = 0; k <= m; k++) { const t = k / m, w = Math.sin(t * Math.PI) * 0.2 * R; const r = lerp(R * 0.14, R * 0.78, t); pts.push([cx + Math.sin(a) * r + Math.cos(a) * w * 0.8, cz + Math.cos(a) * r - Math.sin(a) * w * 0.8]); }
        for (let k = m - 1; k > 0; k--) { const t = k / m, w = -Math.sin(t * Math.PI) * 0.2 * R; const r = lerp(R * 0.14, R * 0.78, t); pts.push([cx + Math.sin(a) * r + Math.cos(a) * w * 0.8, cz + Math.cos(a) * r - Math.sin(a) * w * 0.8]); }
        paver(g, pts, y, i % 2 ? T.pale : T.warm, { lift: 0.022, tilt: 0 });
        const b = a + TAU / n / 2; paver(g, [pol(cx, cz, R * 0.55, b), pol(cx, cz, R * 0.66, b - 0.1), pol(cx, cz, R * 0.77, b), pol(cx, cz, R * 0.66, b + 0.1)], y, T.dark, { lift: 0.02, tilt: 0 });
      }
      ring(g, cx, cz, 0, R * 0.16, y + 0.01, T.red, { n: 8, alt: T.pale });
      break;
    }
    case 'sun': {
      ring(g, cx, cz, R * 0.86, R, y, T.warm, { len: 0.8 });
      annulus(g, cx, cz, 0.01, R * 0.86, y + 0.008, 'setts', T.moss);
      for (let i = 0; i < 12; i++) { const a = ph + (i / 12) * TAU, L1 = i % 2 ? 0.66 : 0.84; paver(g, [pol(cx, cz, R * 0.3, a - 0.2), pol(cx, cz, R * L1, a), pol(cx, cz, R * 0.3, a + 0.2)], y, i % 2 ? T.pale : T.warm, { lift: 0.022, tilt: 0 }); }
      ring(g, cx, cz, 0, R * 0.3, y + 0.008, T.red, { n: 6, alt: T.warm });
      if (lod < 2) brassRing(g, cx, cz, R * 0.3, y + 0.03, 0.04);
      break;
    }
    case 'wheel': { // rough concentric cobbles
      let r = R * 0.18; ring(g, cx, cz, 0, r, y, T.dark, { n: 1 + 5 });
      let i = 0; while (r < R - 0.2) { const r1 = Math.min(R, r + 0.45 + (i % 2) * 0.15); ring(g, cx, cz, r, r1, y, i % 3 === 2 ? T.dark : i % 3 === 1 ? T.warm : T.mid, { len: 0.6 + i * 0.08, jit: 0.008, tilt: 1.5, lift: 0.014 }); r = r1; i++; }
      break;
    }
    case 'shield': { // quartered duelling roundel
      ring(g, cx, cz, R * 0.9, R, y, T.dark, { len: 1.2 });
      ring(g, cx, cz, R * 0.84, R * 0.9, y, T.pale, { len: 0.8 });
      const tones = [[1.15, 0.86, 0.78], [0.86, 1.0, 0.88], [0.86, 0.92, 1.12], [1.18, 1.08, 0.82]];
      for (let q = 0; q < 4; q++) {
        const a0 = ph + (q * TAU) / 4 + 0.03, a1 = a0 + TAU / 4 - 0.06;
        for (let k = 0; k < 4; k++) ring(g, cx, cz, R * (0.24 + k * 0.15), R * (0.39 + k * 0.15), y, tones[q], { a0, a1, n: 2 + k * 2 });
      }
      star(g, cx, cz, y + 0.006, 4, 0.01, R * 0.3, R * 0.12, T.pale, T.dark, ph);
      if (lod < 2) brassRing(g, cx, cz, R * 0.87, y + 0.014, 0.03);
      break;
    }
    case 'waves': {
      // concentric swells of pale and slate-blue stone
      ring(g, cx, cz, R * 0.88, R, y, T.pale, { len: 0.9 });
      const n = lod ? 24 : 48, swell = [0.84, 0.95, 1.12], deep = [0.6, 0.68, 0.8], foam = [1.15, 1.17, 1.2];
      const rad = (k, a) => R * (0.26 + k * 0.155 + (k > 0 && k < 4 ? Math.sin(a * 8 + k * 0.8) * 0.035 : 0));
      for (let k = 0; k < 4; k++) for (let i = 0; i < n; i += 2) {
        const a0 = ph + (i / n) * TAU, am = ph + ((i + 1) / n) * TAU, a1 = ph + ((i + 2) / n) * TAU;
        const P = [pol(cx, cz, rad(k, a0), a0), pol(cx, cz, rad(k, am), am), pol(cx, cz, rad(k, a1), a1), pol(cx, cz, rad(k + 1, a1), a1), pol(cx, cz, rad(k + 1, am), am), pol(cx, cz, rad(k + 1, a0), a0)];
        paver(g, P, y, [deep, swell, deep, foam][k], { lift: 0.014, tilt: 0, gap: 0.006, bev: 0.012 });
      }
      g.mat(M('slab')).tint(deep[0] * 0.8, deep[1] * 0.8, deep[2] * 0.8).lathe([[R * 0.265, y + 0.008], [0, y + 0.008]], { x: cx, z: cz, seg: 24 });
      star(g, cx, cz, y, 8, 0.01, R * 0.25, R * 0.11, T.pale, swell, ph);
      if (lod < 2) brassRing(g, cx, cz, R * 0.88, y + 0.012, 0.04);
      break;
    }
    default: { // octagon
      const n = 8;
      annulus(g, cx, cz, 0.01, R * 0.32, y + 0.008, 'setts', T.grey);
      for (let k = 0; k < 3; k++) ring(g, cx, cz, R * (0.3 + k * 0.23), R * (0.53 + k * 0.23), y, k === 1 ? T.dark : T.mid, { n: n * (k + 1), a0: ph, alt: k === 1 ? T.warm : null });
      star(g, cx, cz, y + 0.006, 8, 0.01, R * 0.3, R * 0.14, T.warm, T.dark, ph);
    }
  }
  g.reset();
}

// ---------------------------------------------------------------- perimeter treatment
/** Contours at a fixed distance from the walls, cached on the court. */
export function wallLines(K0, d) {
  K0._wl ||= {};
  if (K0._wl[d]) return K0._wl[d];
  const loops = K0.contours(K0.wd, d), out = [];
  for (const L of loops) {
    const R = resample(L, 0.75, true);
    for (const r of runs(R, (x, z) => K0.inside(x, z, 0.4) && K0.edgeD(x, z) > 0.6, true, 3)) out.push({ P: r.closed ? simplifyLoop(r.P, 0.08) : simplify(r.P, 0.08), closed: r.closed });
  }
  return (K0._wl[d] = out);
}
export function edgeLines(K0, d = 0.5) {
  K0._el ||= {};
  if (K0._el[d]) return K0._el[d];
  const out = [];
  for (const L of K0.contours(K0.fld, d)) {
    const R = resample(L, 0.75, true);
    for (const r of runs(R, (x, z) => K0.wallD(x, z) > d + 1.0, true, 3)) out.push({ P: r.closed ? simplifyLoop(r.P, 0.12) : simplify(r.P, 0.12), closed: r.closed });
  }
  return (K0._el[d] = out);
}
export function nearDoor(K0, x, z, m = 0.3) { const A = K0.doors; for (let i = 0; i < A.length; i++) { const d = A[i]; if (Math.abs(d.x - x) < 10 && Math.abs(d.z - z) < 10 && shapeD(d.shape, x, z) < m) return true; } return false; }
export function inCloister(K0, x, z, m = 0) {
  const A = K0.cloisters;
  for (let i = 0; i < A.length; i++) {
    const c = A[i];
    let L = c._loc;
    if (!L) { const o = c.F.P(0, 0, 0); L = c._loc = { x: o[0], z: o[2], a: c.ends[0].join ? c.ends[0].back : c.a, b: c.ends[1].join ? c.ends[1].back : c.b, t: c.F.t, n: c.F.n }; }
    const dx = x - L.x, dz = z - L.z, d = dx * L.n[0] + dz * L.n[1];
    if (d <= -1 || d >= c.st.D + m) continue;
    const u = dx * L.t[0] + dz * L.t[1];
    if (u > L.a - m && u < L.b + m) return true;
  }
  return false;
}

/** Standard perimeter: apron along walls, channel, border course. */
export function perimeter(K0, g, o = {}) {
  const y = K0.fy, d0 = o.d ?? 1.3;
  if (!K0._per) {
    K0._per = [];
    const clear = (x, z) => !nearDoor(K0, x, z, 0.5) && !inCloister(K0, x, z, 0.6) && !(o.skip && o.skip(x, z));
    for (const L of wallLines(K0, d0)) for (const r of runs(resample(L.P, 1.0, L.closed), clear, L.closed, 2.5)) K0._per.push({ closed: r.closed, P: r.closed ? simplifyLoop(r.P, 0.06) : simplify(r.P, 0.06) });
  }
  {
    for (const r of K0._per) {
      const P = r.P;
      if (o.apron !== false) { g.mat(PM(o.apron || 'setts')); vary(g, o.apronTone || [0.9, 0.9, 0.9], 1); g.damp((o.damp ?? 0.5) * 0.5); strip(g, P, y, [[-d0 - 0.4, 0.008, 0.6], [0, 0.008, 0.95]], { closed: r.closed }); g.reset(); }
      if (o.channel !== false) channel(g, P, y, { closed: r.closed });
      if (o.border !== false) course(g, P, y, 0.32, 0.32 + (o.bw ?? 0.5), o.tone || TONES.pale, { closed: r.closed, lift: 0.014, lo: 0.9, hi: 1.6, lite: true });
    }
  }
  // channels in front of cloisters
  for (const c of K0.cloisters) {
    const off = c.st.D + c.st.butt + 0.7, a = c.a + (c.ends[0].join ? off - c.st.D : 0), b = c.b - (c.ends[1].join ? off - c.st.D : 0);
    const P = []; for (let u = a; u <= b; u += 1) { const p = c.F.P(u, 0, off); P.push([p[0], p[2]]); }
    for (const r of runs(P, (x, z) => K0.inside(x, z, 0.8), false, 3)) {
      const Q = simplify(r.P, 0.05);
      // facade travel has the court on the left in (x,z)? t=(nz,-nx); left=(-tz,tx)=(nx,nz). yes.
      g.mat(PM('setts')).tint(0.92).damp(0.15); strip(g, Q, y, [[-(off - c.st.D) + 0.1, 0.008, 0.75], [0, 0.008]]); g.reset();
      channel(g, Q, y, { every: 9 });
      course(g, Q, y, 0.32, 0.85, o.tone || TONES.pale, { lift: 0.014, lo: 0.9, hi: 1.6, lite: true });
    }
  }
  g.reset();
}

/** Scattered settled or heaved slabs and repair patches to break up the field. */
export function wearPatches(K0, g, n, o = {}) {
  if (g.lod > 0) return;
  const R = K0.C.rng('wear' + K0.id), [i0, j0, i1, j1] = K0.bb;
  let made = 0;
  for (let t = 0; t < n * 4 && made < n; t++) {
    const lx = K0.o + lerp(i0, i1, R()) * K0.cs, lz = K0.o + lerp(j0, j1, R()) * K0.cs, [x, z] = K0.F.w(lx, lz);
    if (!K0.inside(x, z, 2.5) || Math.hypot(x - K0.cx, z - K0.cz) < (o.avoid ?? 6) || inCloister(K0, x, z, 2.5) || nearDoor(K0, x, z, 1) || (o.skip && o.skip(x, z))) continue;
    made++;
    const cnt = 1 + Math.floor(R() * 4), tone = R() < 0.3 ? TONES.warm : R() < 0.5 ? TONES.cool : [0.8, 0.8, 0.8];
    let cx = lx;
    for (let k = 0; k < cnt; k++) {
      const w = 0.6 + R() * 0.7, h = 0.5 + R() * 0.4, zz = lz + (R() - 0.5) * 0.3;
      paver(g, rectP(K0.F, cx, zz, cx + w, zz + h), K0.fy, tone, { lift: 0.012 + R() * 0.012, tilt: 2.5, k: 0.95 + R() * 0.1 });
      cx += w;
    }
  }
  g.reset();
}

/** Loose stones feathering an open edge into the grass. */
export function feather(K0, g, o = {}) {
  if (g.lod > 1) return;
  for (const L of edgeLines(K0, 0.2)) {
    const R = resample(L.P, 0.9, L.closed), Nn = normals(R, L.closed);
    R.forEach((p, i) => {
      const h = hash(p[0], p[1], 3.3); if (h > (o.density ?? 0.6)) return;
      const off = -0.2 - hash(p[1], p[0], 1.1) * 1.3, x = p[0] + Nn[i][0] * off, z = p[1] + Nn[i][1] * off;
      if (K0.wallD(x, z) < 0.8) return;
      const gy = K0.ground(x, z); if (Math.abs(gy - K0.y) > 0.3) return;
      const F = frame2(x, z, h * 20), w = 0.25 + hash(x, z, 5) * 0.3, d = 0.2 + hash(z, x, 6) * 0.25;
      g.damp(0.2);
      paver(g, [F.w(-w, -d * 0.8), F.w(w * 0.9, -d), F.w(w, d * 0.7), F.w(-w * 0.7, d)], gy, TONES.moss, { lift: 0.035, tilt: 4, bev: 0.03 });
    });
  }
  g.reset();
}
export { ngon, clipHalf, segD };

// ---------------------------------------------------------------- composite patterns
/** Straight band clipped to the paved region. */
export function band(K0, g, a, b, w, tone, o = {}) {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 0.5) return;
  // clipping is shared by all LOD passes
  const cache = (K0._bands ||= new Map()), key = `${a[0]},${a[1]},${b[0]},${b[1]},${w}`;
  let segs = cache.get(key);
  if (!segs) {
    segs = []; const n = Math.ceil(L / 0.75), m = o.m ?? 1.5, cm = o.cm ?? 2.2, min = o.min ?? 1.5; let s = -1;
    for (let i = 0; i <= n + 1; i++) {
      let ok = false;
      if (i <= n) { const x = lerp(a[0], b[0], i / n), z = lerp(a[1], b[1], i / n); ok = K0.inside(x, z, m) && !inCloister(K0, x, z, cm) && !nearDoor(K0, x, z, 0.3) && !(o.skip && o.skip(x, z)); }
      if (ok && s < 0) s = i;
      if (!ok && s >= 0) { if (((i - 1 - s) / n) * L >= min) segs.push([[lerp(a[0], b[0], s / n), lerp(a[1], b[1], s / n)], [lerp(a[0], b[0], (i - 1) / n), lerp(a[1], b[1], (i - 1) / n)]]); s = -1; }
    }
    cache.set(key, segs);
  }
  for (const Q of segs) {
    const y = K0.fy + (o.dy || 0);
    if (o.mat && o.mat !== 'flags' || o.flat) {
      const F = frame2(Q[0][0], Q[0][1], Math.atan2(Q[1][0] - Q[0][0], Q[1][1] - Q[0][1])), l = Math.hypot(Q[1][0] - Q[0][0], Q[1][1] - Q[0][1]);
      patch(g, rectP(F, -w / 2, 0, w / 2, l), y + (o.lift ?? 0.008), o.mat || 'flags', tone, o.across ? frame2(Q[0][0], Q[0][1], F.yaw + Math.PI / 2) : F, { uvs: o.uvs, damp: o.damp });
      if (o.edge) for (const s of [-1, 1]) course(g, Q, y, s * w / 2 - 0.12, s * w / 2 + 0.12, o.edge, { lift: (o.lift ?? 0.008) + 0.008 });
    } else course(g, Q, y, -w / 2, w / 2, tone, { lift: o.lift ?? 0.012, lo: o.lo ?? 1.1, hi: o.hi ?? 2.0, cheap: o.cheap, lite: true });
  }
  g.reset();
}
/** Orthogonal grid of bands in frame F. */
export function lattice(K0, g, F, sx, sz, w, tone, o = {}) {
  const [x0, z0, x1, z1] = K0.bb.map((v) => K0.o + v * K0.cs);
  for (let x = (o.ox || 0) + Math.ceil((x0 - (o.ox || 0)) / sx) * sx; x <= x1; x += sx) band(K0, g, F.w(x, z0), F.w(x, z1), w, tone, o);
  for (let z = (o.oz || 0) + Math.ceil((z0 - (o.oz || 0)) / sz) * sz; z <= z1; z += sz) band(K0, g, F.w(x0, z), F.w(x1, z), w, tone, { ...o, dy: (o.dy || 0) + 0.003 });
}
/** Concentric courses of individual flags. */
export function radial(g, cx, cz, r0, r1, y, o = {}) {
  const cw = o.cw ?? 0.7; let r = r0, i = 0;
  if (g.lod > 0) { annulus(g, cx, cz, r0, r1, y + (o.lift ?? 0.01), 'flags', o.tones?.[0] || TONES.mid, o); return; }
  while (r < r1 - 0.05) {
    let e = r + cw * (0.85 + hash(i, cx) * 0.3); if (r1 - e < cw * 0.5) e = r1;
    const tones = o.tones || [TONES.mid];
    ring(g, cx, cz, r, e, y, tones[i % tones.length], { len: (o.len ?? 1.25) * (0.9 + hash(i, cz) * 0.3), lift: o.lift ?? 0.01, skip: o.skip, a0: o.a0, a1: o.a1, jit: o.jit, lite: r > 4.5 });
    r = e; i++;
  }
}
/** Surround for a feature: apron ring. */
export function apron(K0, g, x, z, r0, r1, o = {}) {
  const skip = (px, pz) => !K0.inside(px, pz, 0.6);
  if (o.mat) annulus(g, x, z, r0, r1 - 0.35, K0.fy + 0.01, o.mat, o.tone, { skip });
  else radial(g, x, z, r0, r1 - 0.35, K0.fy, { skip, tones: o.tones, lift: 0.012 });
  ring(g, x, z, r1 - 0.35, r1, K0.fy, o.edge || TONES.grey, { skip, lift: 0.016, len: 1.1 });
  g.reset();
}
