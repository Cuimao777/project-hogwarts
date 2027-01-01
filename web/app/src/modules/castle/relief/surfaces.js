// Surface preparation and per-tile block generation (CPU, no GPU dependencies).
import { gravityFrame } from '../core/geo.js';
import { LAYOUT_NAMES, getLayout } from '../mat/layout.js';
import { styleFor, layoutKind } from './style.js';

export const K = 32;          // blocks per cluster
export const BSTRIDE = 12;    // floats per block record (3 vec4)
// record: [xa0, xb0, xa1, xb1] [y0, y1, ox, oy] [id, flags, hscale, aux]
// edge modes, 2 bits each: left, right, bottom, top
export const E_NAT = 0, E_SEAM = 1, E_CUT = 2;
export const F_BACK = 256;    // flat backing piece (vacated slate cell)
export const F_WHOLE = 512;   // unclipped block

const TAU = Math.PI * 2;
const fin = (x) => typeof x === 'number' && Number.isFinite(x);

export function ihash(a, b, c) {
  let h = Math.imul(a | 0, 0x27d4eb2d) ^ Math.imul(b | 0, 0x165667b1) ^ Math.imul(c | 0, 0x9e3779b1);
  h ^= h >>> 15; h = Math.imul(h, 0x85ebca6b); h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

// ------------------------------------------------------------------ layout index
const layoutCache = new Map();
export function layoutIndex(name) {
  let X = layoutCache.get(name);
  if (X) return X;
  const L = getLayout(name), S = L.size, n = L.count, b = L.blocks;
  // bucket blocks by the y of their centre for quick range queries
  const nb = Math.max(1, Math.min(64, Math.ceil(S / 0.25)));
  const buckets = Array.from({ length: nb }, () => []);
  let maxW = 0, maxH = 0, wrapY = false;
  const cx = new Float32Array(n), cy = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const o = i * 5;
    cx[i] = (b[o] + b[o + 2]) / 2; cy[i] = (b[o + 1] + b[o + 3]) / 2;
    if (cy[i] >= S || cy[i] < 0) wrapY = true;
    maxW = Math.max(maxW, b[o + 2] - b[o]); maxH = Math.max(maxH, b[o + 3] - b[o + 1]);
    const j = Math.min(nb - 1, Math.max(0, Math.floor((((cy[i] % S) + S) % S) / S * nb)));
    buckets[j].push(i);
  }
  X = { L, S, n, b, cx, cy, nb, buckets: buckets.map((a) => Int32Array.from(a)), maxW, maxH, wrapY, density: n / (S * S) };
  layoutCache.set(name, X);
  return X;
}

// ------------------------------------------------------------------ surfaces
function tintOf(t) {
  if (t == null) return [1, 1, 1];
  if (typeof t === 'number') return [t, t, t];
  if (t.length >= 3) return [+t[0] || 0, +t[1] || 0, +t[2] || 0];
  return [1, 1, 1];
}

/**
 * Build runtime surfaces from C.relief records.
 * mats: MATS table, KIND: kind enum.
 */
export function buildSurfaces(recs, mats, KIND) {
  const out = [], styles = new Map();
  if (!Array.isArray(recs)) return { surfaces: out, styles: [] };
  for (let ri = 0; ri < recs.length; ri++) {
    const r = recs[ri];
    if (!r || typeof r.mat !== 'string') continue;
    const m = mats[r.mat];
    if (!m || !m.params) continue;
    const kid = (m.userId || 0) & 255;
    if (kid !== KIND.slate && kid !== KIND.masonry) continue;
    const lname = LAYOUT_NAMES[m.params[0] | 0];
    const lk = layoutKind(lname);
    if (!lk || (kid === KIND.slate) !== (lk === 'slate')) continue;
    const scale = m.scale || 1;
    let st = styles.get(r.mat);
    if (!st) {
      st = styleFor(lname, scale);
      if (!st) continue;
      st.mat = r.mat; st.layer = m.params[0] | 0; st.index = styles.size; st.X = layoutIndex(lname);
      styles.set(r.mat, st);
    }
    let s = null;
    try { s = r.q ? quadSurface(r) : wallSurface(r); } catch (e) { s = null; }
    if (!s) continue;
    s.rec = r; s.ri = ri; s.st = st; s.mat = r.mat;
    s.tint = tintOf(r.tint);
    s.facade = typeof r.facade === 'object' && r.facade ? (r.facade.id || 0) : (fin(r.facade) ? r.facade : 0);
    s.hero = !!r.hero;
    s.extra = [1, 0, 0, 0];
    finishSurface(s);
    if (s.nu * s.nv === 0) continue;
    s.index = out.length;
    out.push(s);
  }
  return { surfaces: out, styles: [...styles.values()] };
}

function quadSurface(r) {
  const q = r.q;
  if (!q || q.length < 3) return null;
  const pts = [];
  for (const p of q) {
    if (!p || !fin(p[0]) || !fin(p[1]) || !fin(p[2])) return null;
    if (!pts.some((o) => Math.abs(o[0] - p[0]) + Math.abs(o[1] - p[1]) + Math.abs(o[2] - p[2]) < 1e-4)) pts.push([p[0], p[1], p[2]]);
  }
  if (pts.length < 3) return null;
  let n = r.n && fin(r.n[0]) ? [r.n[0], r.n[1], r.n[2]] : null;
  if (!n || Math.hypot(...n) < 0.5) {
    const a = pts[1].map((v, i) => v - pts[0][i]), b = pts[2].map((v, i) => v - pts[0][i]);
    n = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  }
  const nl = Math.hypot(...n); if (nl < 1e-6) return null;
  n = n.map((v) => v / nl);
  const fr = gravityFrame(n[0], n[1], n[2]);
  const T = [fr[0], fr[1], fr[2]], B = [fr[3], fr[4], fr[5]];
  const uo = fin(r.uoff) ? r.uoff : 0, vo = fin(r.voff) ? r.voff : 0;
  const d3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const poly = pts.map((p) => [d3(p, T) + uo, d3(p, B) + vo]);
  // plane offset: use the outermost point so relief never sinks into a slightly warped quad
  let dsum = 0, dmax = -1e9, dmin = 1e9;
  for (const p of pts) { const d = d3(p, n); dsum += d; dmax = Math.max(dmax, d); dmin = Math.min(dmin, d); }
  if (dmax - dmin > 0.05) return null;
  const d = dmax - dmin < 0.004 ? dsum / pts.length : dmax;
  let area = 0;
  for (let i = 0; i < poly.length; i++) { const a = poly[i], b = poly[(i + 1) % poly.length]; area += a[0] * b[1] - b[0] * a[1]; }
  area /= 2;
  if (Math.abs(area) < 0.05) return null;
  if (area < 0) poly.reverse();
  // convexity
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length], c = poly[(i + 2) % poly.length];
    if ((b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]) < -1e-6) return null;
  }
  const O = [0, 1, 2].map((i) => n[i] * d - T[i] * uo - B[i] * vo);
  return { round: false, quad: true, O, T, B, N: n, poly, holes: [], uo, vo };
}

function wallSurface(r) {
  let { u0, u1, y0, y1 } = r;
  if (!fin(u0) || !fin(u1) || !fin(y0) || !fin(y1)) return null;
  if (u1 < u0) [u0, u1] = [u1, u0];
  if (y1 < y0) [y0, y1] = [y1, y0];
  if (u1 - u0 < 0.1 || y1 - y0 < 0.1) return null;
  const uo = fin(r.uoff) ? r.uoff : 0, vo = fin(r.voff) ? r.voff : 0, d = fin(r.d) ? r.d : 0;
  const s = { quad: false, uo, vo, d, holes: [] };
  s.poly = [[u0 + uo, y0 + vo], [u1 + uo, y0 + vo], [u1 + uo, y1 + vo], [u0 + uo, y1 + vo]];
  if (r.round) {
    if (!r.c || !(r.r > 0.2)) return null;
    s.round = true; s.c = [r.c[0], r.c[1]]; s.r = r.r; s.a0 = r.a0 || 0; s.R = r.r + d;
    s.circ = TAU * r.r;
  } else {
    if (!r.o || !r.n) return null;
    const nl = Math.hypot(r.n[0], r.n[1]) || 1, nx = r.n[0] / nl, nz = r.n[1] / nl;
    const tx = r.t ? r.t[0] : nz, tz = r.t ? r.t[1] : -nx;
    // standard handedness: t = (nz, -nx)
    if (tx * nz - tz * nx < 0) return null;
    s.round = false;
    s.T = [tx, 0, tz]; s.B = [0, 1, 0]; s.N = [nx, 0, nz];
    s.O = [r.o[0] + nx * d - tx * uo, -vo, r.o[1] + nz * d - tz * uo];
  }
  for (const h of r.holes || []) {
    if (!h || !fin(h[0]) || !fin(h[1]) || !fin(h[2]) || !fin(h[3])) continue;
    const a = Math.min(h[0], h[2]), b = Math.max(h[0], h[2]), c = Math.min(h[1], h[3]), e = Math.max(h[1], h[3]);
    if (b <= u0 || a >= u1 || e <= y0 || c >= y1) continue;
    if (a <= u0 + 1e-3 && b >= u1 - 1e-3 && c <= y0 + 1e-3 && e >= y1 - 1e-3) return null; // fully covered
    const q = [a + uo, c + vo, b + uo, e + vo];
    const A = h[4];
    if (A && A.prof) q[4] = { x0: A.x0 + uo, w: A.w, prof: A.prof.map((v) => v + vo), spring: A.spring + vo, e: A.e };
    s.holes.push(q);
  }
  return s;
}

export function toWorld(s, u, v, h, out = [0, 0, 0]) {
  if (s.round) {
    const a = s.a0 + (u - s.uo) / s.r, R = s.R + h;
    out[0] = s.c[0] + Math.sin(a) * R; out[1] = v - s.vo; out[2] = s.c[1] + Math.cos(a) * R;
    return out;
  }
  const O = s.O, T = s.T, B = s.B, N = s.N;
  out[0] = O[0] + T[0] * u + B[0] * v + N[0] * h;
  out[1] = O[1] + T[1] * u + B[1] * v + N[1] * h;
  out[2] = O[2] + T[2] * u + B[2] * v + N[2] * h;
  return out;
}

/** world -> [u, v, h] */
export function toLocal(s, x, y, z, out = [0, 0, 0]) {
  if (s.round) {
    const dx = x - s.c[0], dz = z - s.c[1];
    let a = Math.atan2(dx, dz) - s.a0;
    let u = a * s.r + s.uo;
    // bring into the turn nearest the surface centre
    const mid = (s.u0 + s.u1) / 2;
    u += Math.round((mid - u) / s.circ) * s.circ;
    out[0] = u; out[1] = y + s.vo; out[2] = Math.hypot(dx, dz) - s.R;
    return out;
  }
  const px = x - s.O[0], py = y - s.O[1], pz = z - s.O[2];
  out[0] = px * s.T[0] + py * s.T[1] + pz * s.T[2];
  out[1] = px * s.B[0] + py * s.B[1] + pz * s.B[2];
  out[2] = px * s.N[0] + py * s.N[1] + pz * s.N[2];
  return out;
}

function finishSurface(s) {
  let u0 = 1e9, v0 = 1e9, u1 = -1e9, v1 = -1e9;
  for (const p of s.poly) { u0 = Math.min(u0, p[0]); u1 = Math.max(u1, p[0]); v0 = Math.min(v0, p[1]); v1 = Math.max(v1, p[1]); }
  Object.assign(s, { u0, v0, u1, v1 });
  // axis aligned rectangle?
  s.rect = s.poly.length === 4 && s.poly.every((p) => (Math.abs(p[0] - u0) < 2e-3 || Math.abs(p[0] - u1) < 2e-3) && (Math.abs(p[1] - v0) < 2e-3 || Math.abs(p[1] - v1) < 2e-3));
  // inward half planes: nx*u + ny*v + c >= 0 inside
  s.planes = s.poly.map((a, i) => {
    const b = s.poly[(i + 1) % s.poly.length], ex = b[0] - a[0], ey = b[1] - a[1], l = Math.hypot(ex, ey) || 1;
    const nx = -ey / l, ny = ex / l; return [nx, ny, -(nx * a[0] + ny * a[1])];
  });
  // world bounds
  const mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9], p = [0, 0, 0];
  const acc = (q) => { for (let i = 0; i < 3; i++) { if (q[i] < mn[i]) mn[i] = q[i]; if (q[i] > mx[i]) mx[i] = q[i]; } };
  if (s.round) { const n = 16; for (let i = 0; i <= n; i++) for (const v of [v0, v1]) acc(toWorld(s, u0 + ((u1 - u0) * i) / n, v, 0.3, p)); }
  else for (const q of s.poly) acc(toWorld(s, q[0], q[1], 0, p));
  s.min = mn; s.max = mx;
  // tiling
  const st = s.st, dens = st.X.density / (st.scale * st.scale);
  const target = st.kind === 'slate' ? 96 : 64;
  let ts = Math.sqrt(target / dens);
  ts = Math.min(6, Math.max(1.6, ts));
  s.nu = 0; s.nv = 0;
  if (u1 - u0 < 0.08 || v1 - v0 < 0.08) return;
  s.nu = Math.max(1, Math.round((u1 - u0) / ts)); s.nv = Math.max(1, Math.round((v1 - v0) / ts));
  s.tw = (u1 - u0) / s.nu; s.th = (v1 - v0) / s.nv;
  s.tiles = new Array(s.nu * s.nv);
}

/** Index exclusion rects per tile. */
export function indexHoles(s) {
  s.tileHoles = null;
  if (!s.holes.length) return;
  const pad = Math.max(s.st.X.maxW, s.st.X.maxH) * s.st.scale;
  const bins = new Array(s.nu * s.nv);
  for (const h of s.holes) {
    const i0 = Math.max(0, Math.floor((h[0] - pad - s.u0) / s.tw)), i1 = Math.min(s.nu - 1, Math.floor((h[2] + pad - s.u0) / s.tw));
    const j0 = Math.max(0, Math.floor((h[1] - pad - s.v0) / s.th)), j1 = Math.min(s.nv - 1, Math.floor((h[3] + pad - s.v0) / s.th));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) (bins[j * s.nu + i] ||= []).push(h);
  }
  s.tileHoles = bins;
}

// ------------------------------------------------------------------ generation
class Out {
  constructor() { this.f = new Float32Array(BSTRIDE * 1024); this.n = 0; }
  push(xa0, xb0, xa1, xb1, y0, y1, ox, oy, id, flags, hs, aux) {
    if ((this.n + 1) * BSTRIDE > this.f.length) { const g = new Float32Array(this.f.length * 2); g.set(this.f); this.f = g; }
    const f = this.f, o = this.n++ * BSTRIDE;
    f[o] = xa0; f[o + 1] = xb0; f[o + 2] = xa1; f[o + 3] = xb1;
    f[o + 4] = y0; f[o + 5] = y1; f[o + 6] = ox; f[o + 7] = oy;
    f[o + 8] = id; f[o + 9] = flags; f[o + 10] = hs; f[o + 11] = aux;
  }
}
const OUT = new Out();

// scratch rect lists: [x0,y0,x1,y1,flags]
let RA = [], RB = [];

function insidePoly(s, x0, y0, x1, y1) {
  // 1 fully inside, 0 outside, 2 partial
  let full = true;
  for (const p of s.planes) {
    const a = p[0] * x0 + p[1] * y0 + p[2], b = p[0] * x1 + p[1] * y0 + p[2], c = p[0] * x1 + p[1] * y1 + p[2], d = p[0] * x0 + p[1] * y1 + p[2];
    const mx = Math.max(a, b, c, d), mn = Math.min(a, b, c, d);
    if (mx <= 1e-4) return 0;
    if (mn < -1e-4) full = false;
  }
  return full ? 1 : 2;
}

const setE = (f, e, m) => (f & ~(3 << (e * 2))) | (m << (e * 2));
const getE = (f, e) => (f >> (e * 2)) & 3;

/** Subtract hole from rect list. */
function subtract(list, res, h) {
  res.length = 0;
  for (let i = 0; i < list.length; i++) {
    const r = list[i];
    const x0 = r[0], y0 = r[1], x1 = r[2], y1 = r[3], f = r[4];
    if (h[0] >= x1 || h[2] <= x0 || h[1] >= y1 || h[3] <= y0) { res.push(r); continue; }
    const L = h[0] > x0, R = h[2] < x1, Bm = h[1] > y0, T = h[3] < y1;
    const wL = L ? h[0] - x0 : 0, wR = R ? x1 - h[2] : 0, hB = Bm ? h[1] - y0 : 0, hT = T ? y1 - h[3] : 0;
    // choose the split that keeps the larger full-span piece
    const horizFirst = Math.max(hB, hT) * (x1 - x0) >= Math.max(wL, wR) * (y1 - y0);
    const cutMode = E_CUT;
    if (horizFirst) {
      if (Bm) res.push([x0, y0, x1, h[1], setE(f, 3, cutMode)]);
      if (T) res.push([x0, h[3], x1, y1, setE(f, 2, cutMode)]);
      const ya = Bm ? h[1] : y0, yb = T ? h[3] : y1;
      let g = f; if (Bm) g = setE(g, 2, E_SEAM); if (T) g = setE(g, 3, E_SEAM);
      if (L) res.push([x0, ya, h[0], yb, setE(g, 1, cutMode)]);
      if (R) res.push([h[2], ya, x1, yb, setE(g, 0, cutMode)]);
    } else {
      if (L) res.push([x0, y0, h[0], y1, setE(f, 1, cutMode)]);
      if (R) res.push([h[2], y0, x1, y1, setE(f, 0, cutMode)]);
      const xa = L ? h[0] : x0, xb = R ? h[2] : x1;
      let g = f; if (L) g = setE(g, 0, E_SEAM); if (R) g = setE(g, 1, E_SEAM);
      if (Bm) res.push([xa, y0, xb, h[1], setE(g, 3, cutMode)]);
      if (T) res.push([xa, h[3], xb, y1, setE(g, 2, cutMode)]);
    }
  }
  return res;
}

function clipPoly(poly, planes) {
  let P = poly;
  for (const p of planes) {
    const Q = [];
    for (let i = 0; i < P.length; i++) {
      const a = P[i], b = P[(i + 1) % P.length];
      const da = p[0] * a[0] + p[1] * a[1] + p[2], db = p[0] * b[0] + p[1] * b[1] + p[2];
      if (da >= 0) Q.push(a);
      if ((da >= 0) !== (db >= 0)) { const t = da / (da - db); Q.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); }
    }
    P = Q;
    if (P.length < 3) return null;
  }
  return P;
}

function spanAt(P, y) {
  let lo = 1e9, hi = -1e9;
  for (let i = 0; i < P.length; i++) {
    const a = P[i], b = P[(i + 1) % P.length];
    if ((a[1] - y) * (b[1] - y) > 0) continue;
    if (Math.abs(a[1] - b[1]) < 1e-7) { lo = Math.min(lo, a[0], b[0]); hi = Math.max(hi, a[0], b[0]); continue; }
    const x = a[0] + ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]);
    if (x < lo) lo = x; if (x > hi) hi = x;
  }
  return [lo, hi];
}

/**
 * Generate block records for tile (ti,tj). Returns {n, f:Float32Array}, valid until the next call.
 */
export function genTile(s, ti, tj) {
  OUT.n = 0;
  if (s.skip) return OUT;
  const st = s.st, X = st.X, sc = st.scale, S = X.S * sc, b = X.b;
  const slate = st.kind === 'slate';
  const tu0 = s.u0 + ti * s.tw, tu1 = ti === s.nu - 1 ? s.u1 : tu0 + s.tw;
  const tv0 = s.v0 + tj * s.th, tv1 = tj === s.nv - 1 ? s.v1 : tv0 + s.th;
  // ownership range extends past the surface border on outer tiles
  const ou0 = ti === 0 ? -1e9 : tu0, ou1 = ti === s.nu - 1 ? 1e9 : tu1;
  const ov0 = tj === 0 ? -1e9 : tv0, ov1 = tj === s.nv - 1 ? 1e9 : tv1;
  const hw = (X.maxW * sc) / 2 + 1e-3, hh = (X.maxH * sc) / 2 + 1e-3;
  const qu0 = ti === 0 ? tu0 - hw : tu0, qu1 = ti === s.nu - 1 ? tu1 + hw : tu1;
  const qv0 = tj === 0 ? tv0 - hh : tv0, qv1 = tj === s.nv - 1 ? tv1 + hh : tv1;
  const tIdx = tj * s.nu + ti;
  const holes = s.tileHoles ? s.tileHoles[tIdx] : null;
  // interior volumes overlapping this tile
  let vols = null;
  if (s.vols) {
    let mnx = 1e9, mny = 1e9, mnz = 1e9, mxx = -1e9, mxy = -1e9, mxz = -1e9;
    for (let c = 0; c < 9; c++) {
      toWorld(s, tu0 - hw + ((c % 3) / 2) * (s.tw + 2 * hw), tv0 - hh + (Math.floor(c / 3) / 2) * (s.th + 2 * hh), 0, WP);
      mnx = Math.min(mnx, WP[0]); mxx = Math.max(mxx, WP[0]); mny = Math.min(mny, WP[1]); mxy = Math.max(mxy, WP[1]); mnz = Math.min(mnz, WP[2]); mxz = Math.max(mxz, WP[2]);
    }
    for (const v of s.vols) if (v.min[0] <= mxx + 0.1 && v.max[0] >= mnx - 0.1 && v.min[1] <= mxy + 0.1 && v.max[1] >= mny - 0.1 && v.min[2] <= mxz + 0.1 && v.max[2] >= mnz - 0.1) (vols ||= []).push(v);
  }
  const occ = s.occ && occAny(s, tu0 - 2 * hw, tv0 - 2 * hh, tu1 + 2 * hw, tv1 + 2 * hh) ? s.occ : null;
  const capH = st.kind === 'stone' ? st.hMax * 1.1 : st.lipMax * 1.3;

  let tileIn = 1;
  if (!s.rect) { tileIn = insidePoly(s, tu0 - hw, tv0 - hh, tu1 + hw, tv1 + hh); if (!tileIn) return OUT; }
  else if (ti === 0 || tj === 0 || ti === s.nu - 1 || tj === s.nv - 1) tileIn = 2;
  if (holes) for (const h of holes) if (h[0] <= tu0 - hw && h[2] >= tu1 + hw && h[1] <= tv0 - hh && (h[4] ? h[4].spring : h[3]) >= tv1 + hh) return OUT;

  const minPiece = slate ? 0.03 : 0.02;
  const ky0 = Math.floor((qv0 - hh) / S), ky1 = Math.floor(qv1 / S);
  const kx0 = Math.floor((qu0 - hw) / S), kx1 = Math.floor(qu1 / S);
  const bh = S / X.nb;

  for (let ky = ky0; ky <= ky1; ky++) {
    const oyT = ky * S;
    // centres may exceed S by up to hh
    const j0 = Math.max(0, Math.floor((qv0 - oyT - hh) / bh)), j1 = Math.min(X.nb - 1, Math.floor((qv1 - oyT) / bh));
    // wrapped centres (cy >= S) live in low buckets
    const wrapJ = X.wrapY && qv1 - oyT > S ? Math.min(X.nb - 1, Math.floor((qv1 - oyT - S) / bh)) : -1;
    for (let j = 0; j < X.nb; j++) {
      if (!((j >= j0 && j <= j1) || j <= wrapJ)) continue;
      const bk = X.buckets[j];
      for (let q = 0; q < bk.length; q++) {
        const id = bk[q], cy = oyT + X.cy[id] * sc;
        if (cy < qv0 || cy >= qv1 || cy < ov0 || cy >= ov1) continue;
        const o = id * 5;
        for (let kx = kx0; kx <= kx1; kx++) {
          const oxT = kx * S, cx = oxT + X.cx[id] * sc;
          if (cx < qu0 || cx >= qu1 || cx < ou0 || cx >= ou1) continue;
          const x0 = oxT + b[o] * sc, y0 = oyT + b[o + 1] * sc, x1 = oxT + b[o + 2] * sc, y1 = oyT + b[o + 3] * sc;
          let hs = 1;
          if (vols) {
            toWorld(s, cx, cy, 0, WP);
            if (inVols(vols, WP[0], WP[1], WP[2])) continue;
            let cut = false;
            for (let c = 0; c < 4 && !cut; c++) { toWorld(s, c & 1 ? x1 - 0.03 : x0 + 0.03, c & 2 ? y1 - 0.03 : y0 + 0.03, 0, WP); cut = inVols(vols, WP[0], WP[1], WP[2]); }
            if (cut) continue;
          }
          let hl = holes;
          if (occ) {
            const r = occQuery(s, occ, x0, y0, x1, y1, capH);
            if (r) {
              if (r.cut) { TMPH.length = 0; if (holes) for (const h of holes) TMPH.push(h); for (const h of r.cut) TMPH.push(h); hl = TMPH; }
              if (r.lim < capH) hs = Math.min(hs, Math.max(0, r.lim - 0.006) / capH);
              if (hs < 0.12) continue;
            }
          }
          emitBlock(s, st, slate, x0, y0, x1, y1, id, kx, ky, hs, tileIn, hl, minPiece);
        }
      }
    }
  }
  return OUT;
}

const WP = [0, 0, 0], TMPH = [];
function inVols(list, x, y, z) {
  outer: for (let n = 0; n < list.length; n++) {
    const v = list[n];
    if (y < v.min[1] || y > v.max[1] || x < v.min[0] || x > v.max[0] || z < v.min[2] || z > v.max[2]) continue;
    const P = v.p; for (let i = 0; i < P.length; i += 4) if (P[i] * x + P[i + 1] * y + P[i + 2] * z > P[i + 3]) continue outer;
    return true;
  }
  return false;
}
function occAny(s, x0, y0, x1, y1) {
  const O = s.occ, inv = 1 / O.res;
  const i0 = Math.max(0, Math.floor((x0 - s.u0) * inv)), i1 = Math.min(O.W - 1, Math.floor((x1 - s.u0) * inv));
  const j0 = Math.max(0, Math.floor((y0 - s.v0) * inv)), j1 = Math.min(O.H - 1, Math.floor((y1 - s.v0) * inv));
  for (let j = j0 >> 4; j <= j1 >> 4; j++) for (let i = i0 >> 4; i <= i1 >> 4; i++) if (O.pages[j * O.PW + i]) return true;
  return false;
}
const occAt = (O, i, j) => { const pg = O.pages[(j >> 4) * O.PW + (i >> 4)]; return pg === undefined ? 0 : pg[((j & 15) << 4) | (i & 15)]; };
const OQ = { lim: 1, cut: null };
/**
 * How shallow applied geometry constrains one block. Returns null when free.
 * Substantial coverage is cut away (as up to a few rects); slivers only lower the block.
 */
function occQuery(s, O, x0, y0, x1, y1, capH) {
  const inv = 1 / O.res, lim8 = capH * 1000 + 6;
  const i0 = Math.max(0, Math.floor((x0 - s.u0) * inv + 0.25)), i1 = Math.min(O.W - 1, Math.floor((x1 - s.u0) * inv - 0.25));
  const j0 = Math.max(0, Math.floor((y0 - s.v0) * inv + 0.25)), j1 = Math.min(O.H - 1, Math.floor((y1 - s.v0) * inv - 0.25));
  if (i1 < i0 || j1 < j0) return null;
  let n = 0, mn = 255, a0 = 1e9, a1 = -1, b0 = 1e9, b1 = -1;
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
    const v = occAt(O, i, j);
    if (v && v < lim8) { n++; if (v < mn) mn = v; if (i < a0) a0 = i; if (i > a1) a1 = i; if (j < b0) b0 = j; if (j > b1) b1 = j; }
  }
  if (!n) return null;
  const tot = (i1 - i0 + 1) * (j1 - j0 + 1), box = (a1 - a0 + 1) * (b1 - b0 + 1);
  OQ.lim = 1; OQ.cut = null;
  const depth = mn / 1000;
  // trim standing well proud of typical relief only needs the block lowered a little
  if (depth > capH * 0.72) { OQ.lim = depth; return OQ; }
  if (n >= tot * 0.8) { OQ.lim = 0; return OQ; }
  const X = (i) => s.u0 + i * O.res, Y = (j) => s.v0 + j * O.res;
  const ex0 = a0 === i0 ? x0 - 1 : X(a0), ex1 = a1 === i1 ? x1 + 1 : X(a1 + 1), ey0 = b0 === j0 ? y0 - 1 : Y(b0), ey1 = b1 === j1 ? y1 + 1 : Y(b1 + 1);
  if (n >= box * 0.6 || box <= 6) { OQ.cut = [[ex0, ey0, ex1, ey1]]; return OQ; }
  // sparse / L-shaped coverage: one rect per run of similar rows
  const cut = []; let cur = null;
  for (let j = b0; j <= b1; j++) {
    let l = -1, r = -1;
    for (let i = a0; i <= a1; i++) { const v = occAt(O, i, j); if (v && v < lim8) { if (l < 0) l = i; r = i; } }
    if (l < 0) { cur = null; continue; }
    if (cur && Math.abs(cur[4] - l) <= 1 && Math.abs(cur[5] - r) <= 1) { cur[4] = Math.min(cur[4], l); cur[5] = Math.max(cur[5], r); cur[7] = j; }
    else { cur = [0, 0, 0, 0, l, r, j, j]; cut.push(cur); }
  }
  if (cut.length > 3) { OQ.lim = depth; return OQ; }
  for (const c of cut) { c[0] = c[4] === i0 ? x0 - 1 : X(c[4]); c[2] = c[5] === i1 ? x1 + 1 : X(c[5] + 1); c[1] = c[6] === j0 ? y0 - 1 : Y(c[6]); c[3] = c[7] === j1 ? y1 + 1 : Y(c[7] + 1); }
  OQ.cut = cut;
  return OQ;
}

function emitBlock(s, st, slate, x0, y0, x1, y1, id, kx, ky, hs, tileIn, holes, minPiece) {
  let inside = 1;
  if (tileIn === 2) {
    if (s.rect) {
      if (x1 <= s.u0 || x0 >= s.u1 || y1 <= s.v0 || y0 >= s.v1) return;
      if (x0 < s.u0 || x1 > s.u1 || y0 < s.v0 || y1 > s.v1) inside = 2;
    } else { inside = insidePoly(s, x0, y0, x1, y1); if (!inside) return; }
  }
  let hit = false;
  if (holes) for (let m = 0; m < holes.length; m++) {
    const h = holes[m];
    if (h[0] < x1 && h[2] > x0 && h[1] < y1 && h[3] > y0) {
      if (h[0] <= x0 && h[2] >= x1 && h[1] <= y0 && (h[4] ? h[4].spring : h[3]) >= y1) return;
      hit = true; break;
    }
  }
  const aux = slate ? slateAux(s, st, x0, y0, x1, y1, id, kx, ky, inside === 1 && !hit && hs > 0.99) : 0;
  if (inside === 1 && !hit) {
    if (slate && (aux & 1)) OUT.push(x0, x1, x0, x1, y0, y1, x0, y0, id, F_BACK | F_WHOLE, hs, 0);
    OUT.push(x0, x1, x0, x1, y0, y1, x0, y0, id, F_WHOLE, hs, aux);
    return;
  }
  // clipped path
  const r = [x0, y0, x1, y1, 0];
  if (s.rect && inside === 2) {
    if (r[0] < s.u0) { r[0] = s.u0; r[4] = setE(r[4], 0, E_CUT); }
    if (r[2] > s.u1) { r[2] = s.u1; r[4] = setE(r[4], 1, E_CUT); }
    if (r[1] < s.v0) { r[1] = s.v0; r[4] = setE(r[4], 2, E_CUT); }
    if (r[3] > s.v1) { r[3] = s.v1; r[4] = setE(r[4], 3, E_CUT); }
  }
  RA.length = 0; RA.push(r);
  if (hit) for (let m = 0; m < holes.length; m++) {
    let h = holes[m];
    if (h[4] && y1 > h[4].spring && h[0] < x1 && h[2] > x0 && h[1] < y1 && h[3] > y0) {
      // arched head: fit the cut to this block's own span
      const A = h[4], n = A.prof.length - 1, l = Math.max(x0, h[0]), rr = Math.min(x1, h[2]);
      let top = A.spring;
      for (let k = 0; k <= 4; k++) {
        const px = l + ((rr - l) * k) / 4, t = ((px - A.x0) / A.w) * n;
        if (t < -0.01 || t > n + 0.01) { const off = t < 0 ? A.x0 - px : px - A.x0 - A.w; top = Math.max(top, A.spring + (A.prof[t < 0 ? 0 : n] - A.spring) * Math.max(0, 1 - off / (A.e + 0.05))); continue; }
        const i = Math.min(n - 1, Math.max(0, Math.floor(t))); top = Math.max(top, A.prof[i] + (A.prof[i + 1] - A.prof[i]) * Math.min(1, Math.max(0, t - i)));
      }
      if (top <= y0) continue;
      h = [h[0], h[1], h[2], Math.min(h[3], top)];
    }
    if (h[0] < x1 && h[2] > x0 && h[1] < y1 && h[3] > y0) { subtract(RA, RB, h); const t = RA; RA = RB; RB = t; if (!RA.length) return; }
  }
  // drop slivers; a seam toward a dropped sliver becomes a cut
  if (RA.length > 1) {
    for (const p of RA) if (p[2] - p[0] < minPiece || p[3] - p[1] < minPiece) {
      p[5] = 1;
      for (const q of RA) {
        if (q === p) continue;
        if (getE(q[4], 0) === E_SEAM && Math.abs(q[0] - p[2]) < 1e-5) q[4] = setE(q[4], 0, E_CUT);
        if (getE(q[4], 1) === E_SEAM && Math.abs(q[2] - p[0]) < 1e-5) q[4] = setE(q[4], 1, E_CUT);
        if (getE(q[4], 2) === E_SEAM && Math.abs(q[1] - p[3]) < 1e-5) q[4] = setE(q[4], 2, E_CUT);
        if (getE(q[4], 3) === E_SEAM && Math.abs(q[3] - p[1]) < 1e-5) q[4] = setE(q[4], 3, E_CUT);
      }
    }
  }
  for (const p of RA) {
    if (p[5] || p[2] - p[0] < minPiece || p[3] - p[1] < minPiece) continue;
    let a2 = aux;
    if (slate && (getE(p[4], 3) !== E_NAT)) a2 = 0;
    if (s.rect || inside === 1) { OUT.push(p[0], p[2], p[0], p[2], p[1], p[3], x0, y0, id, p[4], hs, a2); continue; }
    const ins = insidePoly(s, p[0], p[1], p[2], p[3]);
    if (!ins) continue;
    if (ins === 1) { OUT.push(p[0], p[2], p[0], p[2], p[1], p[3], x0, y0, id, p[4], hs, a2); continue; }
    emitPoly(s, p, x0, y0, id, hs, minPiece, slate ? (y1 - y0) * (st.ext + 0.02) : 0);
  }
}

function emitPoly(s, p, ox, oy, id, hs, minPiece, ext) {
  const P = clipPoly([[p[0], p[1]], [p[2], p[1]], [p[2], p[3]], [p[0], p[3]]], s.planes);
  if (!P) return;
  const ys = P.map((q) => q[1]).sort((a, b) => a - b);
  const Y = [ys[0]];
  for (let i = 1; i < ys.length; i++) if (ys[i] - Y[Y.length - 1] > 0.004) Y.push(ys[i]);
  if (Y.length < 2) return;
  Y[Y.length - 1] = ys[ys.length - 1];
  if (Y[Y.length - 1] - Y[0] < minPiece) return;
  const slabs = [];
  for (let i = 0; i < Y.length - 1; i++) {
    const ya = Y[i], yb = Y[i + 1], e = Math.min(1e-3, (yb - ya) * 0.1);
    const A = spanAt(P, ya + e), B = spanAt(P, yb - e);
    if (A[1] < A[0] || B[1] < B[0]) continue;
    slabs.push([A[0], A[1], B[0], B[1], ya, yb]);
  }
  if (!slabs.length) return;
  // collapse into a single trapezoid if the shape is close to one (keeps one piece per slate)
  let list = slabs;
  if (slabs.length > 1) {
    const f = slabs[0], l = slabs[slabs.length - 1];
    let area = 0; for (const q of slabs) area += ((q[1] - q[0]) + (q[3] - q[2])) * 0.5 * (q[5] - q[4]);
    // inscribed single trapezoid
    const one = [f[0], f[1], l[2], l[3], f[4], l[5]];
    const a1 = ((one[1] - one[0]) + (one[3] - one[2])) * 0.5 * (one[5] - one[4]);
    if (a1 > area * 0.93 || (slabs.length === 2 && Math.min(f[5] - f[4], l[5] - l[4]) < 0.03)) list = [one];
  }
  for (let i = 0; i < list.length; i++) {
    const q = list[i];
    if (Math.max(q[1] - q[0], q[3] - q[2]) < minPiece) continue;
    let f = p[4];
    const eps = 0.006;
    if (q[0] > p[0] + eps || q[2] > p[0] + eps) f = setE(f, 0, E_CUT);
    if (q[1] < p[2] - eps || q[3] < p[2] - eps) f = setE(f, 1, E_CUT);
    if (i > 0) f = setE(f, 2, E_SEAM); else if (q[4] > p[1] + eps) f = setE(f, 2, E_CUT);
    if (i < list.length - 1) f = setE(f, 3, E_SEAM); else if (q[5] < p[3] - eps) f = setE(f, 3, E_CUT);
    // avoid zero-width ends
    const w0 = q[1] - q[0], w1 = q[3] - q[2];
    if (w0 < 0.004) { const c = (q[0] + q[1]) / 2; q[0] = c - 0.002; q[1] = c + 0.002; }
    if (w1 < 0.004) { const c = (q[2] + q[3]) / 2; q[2] = c - 0.002; q[3] = c + 0.002; }
    // a cut slate may still run on under the next course if that strip lies inside the roof
    const aux = ext > 0 && getE(f, 3) === E_NAT && insidePoly(s, q[2], q[5], q[3], q[5] + ext) === 1 ? 2 : 0;
    OUT.push(q[0], q[1], q[2], q[3], q[4], q[5], ox, oy, id, f, hs, aux);
  }
}

// slate aux bits: 1 = slipped, 2 = may extend upward under the next course
function slateAux(s, st, x0, y0, x1, y1, id, kx, ky, whole) {
  const h = y1 - y0;
  let a = 0;
  const ext = h * (st.ext + 0.02);
  const canExt = s.rect ? y1 + ext < s.v1 : insidePoly(s, x0, y1, x1, y1 + ext) === 1;
  if (canExt) a |= 2;
  if (whole && canExt && st.slip > 0) {
    // cluster slips a little so damage looks weathered rather than uniform
    const zone = ihash(Math.floor(x0 / 5), Math.floor(y0 / 4), s.index + 77);
    const p = st.slip * (zone > 0.7 ? 2.6 : 0.35);
    if (ihash(id, kx * 31 + ky, s.index * 7 + 3) < p) {
      const below = s.rect ? y0 - h > s.v0 : insidePoly(s, x0, y0 - h, x1, y0) === 1;
      if (below) a |= 1;
    }
  }
  return a;
}
