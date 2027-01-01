// Geometry helpers for the drowned village: hewn and split stone, silt, cordage and growth.
// Vertex extra = (ao, sway, silt, algae); user.xy receives baked lamplight afterwards.
import { v3, m4, clamp } from '../../engine/math.js';
import { icosphere, n3, sweep, circle } from './geo.js';

export const pen = { ao: 1, sway: 0, silt: 0, algae: 0.6, ground: null, siltH: 0.8 };
export function setPen(b, ao = pen.ao, p = null) {
  let silt = pen.silt;
  if (p && pen.ground) silt = Math.max(silt, clamp(1 - (p[1] - pen.ground(p[0], p[2])) / pen.siltH, 0, 1));
  b.extra(clamp(ao, 0, 1), pen.sway, silt, pen.algae);
}

// Lattice on the surface of a rounded box, cached per resolution.
const latCache = new Map();
function lattice(nx, ny, nz) {
  const key = nx + ',' + ny + ',' + nz;
  if (latCache.has(key)) return latCache.get(key);
  const n = [nx, ny, nz], V = [], F = [], idx = new Map();
  const vid = (i, j, k) => { const q = i + 64 * (j + 64 * k); let v = idx.get(q); if (v === undefined) { v = V.length; idx.set(q, v); V.push([i, j, k].map((c, a) => { const t = (c / n[a]) * 2 - 1; return Math.sign(t) * (1 - Math.pow(1 - Math.abs(t), 1.6)); })); } return v; };
  for (let ax = 0; ax < 3; ax++) for (const sg of [0, 1]) {
    const ua = (ax + 1) % 3, va = (ax + 2) % 3;
    const at = (i, j) => { const c = [0, 0, 0]; c[ax] = sg ? n[ax] : 0; c[ua] = i; c[va] = j; return vid(...c); };
    for (let j = 0; j < n[va]; j++) for (let i = 0; i < n[ua]; i++) {
      const a = at(i, j), b = at(i + 1, j), c = at(i + 1, j + 1), d = at(i, j + 1);
      if (sg) F.push(a, b, c, a, c, d); else F.push(a, c, b, a, d, c);
    }
  }
  const r = { V, F }; latCache.set(key, r); return r;
}

/**
 * A rough, water-worn block with an irregular outline, eroded arrises and knocked-off corners.
 * c centre, h half extents. o: { rot:[rx,ry,rz] | yaw, M, taper, chip, n, seg, skew, rough, top, round }
 */
export function hewn(b, R, c, h, o = {}) {
  const M = o.M || m4.compose(c, o.rot || [0, o.yaw || 0, 0]);
  const taper = o.taper ?? 0.1, chip = o.chip ?? 0.25, rough = o.rough ?? 0.07;
  const big = Math.max(h[0], h[1], h[2]), small = Math.min(h[0], h[1], h[2]);
  const res = o.seg ? o.seg.map((s) => Math.min(8, s + 2)) : h.map((e) => (o.n > 1 ? 4 : e > big * 0.6 ? 3 : 2));
  const { V, F } = lattice(res[0], res[1], res[2]);
  const seed = R() * 100, sk = (o.skew ?? 0.2) * 1.2;
  const C = new Float32Array(24); for (let i = 0; i < 24; i++) C[i] = R.range(-sk, sk);
  const cuts = [];
  const nc = (o.cuts ?? 1) + (R() < 0.6 ? 1 : 0);
  for (let i = 0; i < nc; i++) { const cn = v3.norm([R.sign() * R.range(0.4, 1), R.range(-0.3, 1), R.sign() * R.range(0.4, 1)]); cuts.push(cn[0], cn[1], cn[2], 1.2 - chip * R.range(0.8, 1.6)); }
  const top = o.top || 0, rr = small * (o.round ?? 0.55) * 0.6;
  const ix = h[0] - rr, iy = h[1] - rr, iz = h[2] - rr;
  const amp = rough * Math.min(2.2, big) * 1.8, fq = 1.1 / Math.max(0.5, Math.min(big, 1.5));
  const nv = V.length, P = new Float32Array(nv * 3), N = new Float32Array(nv * 3);
  const bulge = R.range(-0.04, 0.06);
  for (let i = 0; i < nv; i++) {
    let [x, y, z] = V[i];
    for (let k = 0; k < cuts.length; k += 4) { const e = x * cuts[k] + y * cuts[k + 1] + z * cuts[k + 2] - cuts[k + 3]; if (e > 0) { x -= cuts[k] * e; y -= cuts[k + 1] * e; z -= cuts[k + 2] * e; } }
    // rounded box
    let X = x * h[0], Y = y * h[1], Z = z * h[2];
    const qx = clamp(X, -ix, ix), qy = clamp(Y, -iy, iy), qz = clamp(Z, -iz, iz);
    let dx = X - qx, dy = Y - qy, dz = Z - qz; const dl = Math.hypot(dx, dy, dz) || 1; dx /= dl; dy /= dl; dz /= dl;
    X = qx + dx * rr; Y = qy + dy * rr; Z = qz + dz * rr;
    const u = x * 0.5 + 0.5, v = y * 0.5 + 0.5, w = z * 0.5 + 0.5;
    let ox = 0, oy = 0, oz = 0;
    for (let k = 0; k < 8; k++) { const f = (k & 1 ? u : 1 - u) * (k & 2 ? v : 1 - v) * (k & 4 ? w : 1 - w); ox += C[k * 3] * f; oy += C[k * 3 + 1] * f; oz += C[k * 3 + 2] * f; }
    const t = (1 - taper * v) * (1 + bulge * (1 - y * y));
    X = (X + ox * h[0]) * t; Z = (Z + oz * h[2]) * t; Y += oy * h[1] * 0.5;
    if (top) Y += top * h[1] * v * v * (x * 0.7 + n3(x * 2 + seed, 0, z * 2, 3) * 0.8);
    const r = n3(X * fq + seed, Y * fq, Z * fq, 11) * amp;
    X += dx * r; Y += dy * r; Z += dz * r;
    P[i * 3] = M[0] * X + M[4] * Y + M[8] * Z + M[12]; P[i * 3 + 1] = M[1] * X + M[5] * Y + M[9] * Z + M[13]; P[i * 3 + 2] = M[2] * X + M[6] * Y + M[10] * Z + M[14];
  }
  for (let f = 0; f < F.length; f += 3) {
    const a = F[f] * 3, bb = F[f + 1] * 3, cc = F[f + 2] * 3;
    const ux = P[bb] - P[a], uy = P[bb + 1] - P[a + 1], uz = P[bb + 2] - P[a + 2], vx = P[cc] - P[a], vy = P[cc + 1] - P[a + 1], vz = P[cc + 2] - P[a + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    for (const q of [a, bb, cc]) { N[q] += nx; N[q + 1] += ny; N[q + 2] += nz; }
  }
  const base = b.vcount, aoK = pen.ao * (o.ao ?? 1), p = [0, 0, 0];
  for (let i = 0; i < nv; i++) {
    const q = i * 3, l = Math.hypot(N[q], N[q + 1], N[q + 2]) || 1;
    p[0] = P[q]; p[1] = P[q + 1]; p[2] = P[q + 2];
    const ny = N[q + 1] / l, rel = clamp((p[1] - M[13]) / (big + 1e-3), -1, 1);
    setPen(b, aoK * (0.75 + 0.25 * (rel * 0.5 + 0.5)) * (ny < -0.3 ? 0.75 : 1), p);
    b.vertex(p[0], p[1], p[2], N[q] / l, ny, N[q + 2] / l, 0, 0);
  }
  for (let f = 0; f < F.length; f += 3) b.tri(base + F[f], base + F[f + 1], base + F[f + 2]);
}

/** Irregular flat slab lying on the ground: a fractured flagstone. */
export function flag(b, R, c, r, th, o = {}) {
  const k = R.int(5, 7), yaw = R() * 6.283, el = o.el ?? R.range(1, 1.7);
  const M = m4.compose(c, [o.tilt?.[0] ?? R.range(-0.08, 0.08), yaw, o.tilt?.[1] ?? R.range(-0.08, 0.08)]);
  const ring = [];
  for (let i = 0; i < k; i++) { const a = ((i + R.range(-0.3, 0.3)) / k) * 6.283, rr = r * R.range(0.7, 1.1); ring.push([Math.cos(a) * rr * el, -Math.sin(a) * rr]); }
  const T = (x, y, z) => m4.transformPoint(M, [x, y, z]);
  const up = m4.transformDir(M, [0, 1, 0]);
  const emit = (p, n, ao) => { setPen(b, pen.ao * ao, p); return b.vertex(p[0], p[1], p[2], n[0], n[1], n[2], 0, 0); };
  const c0 = emit(T(0, th * 0.1, 0), up, 1);
  const inner = ring.map(([x, z]) => emit(T(x * 0.86, 0, z * 0.86), up, 1));
  const outer = ring.map(([x, z]) => emit(T(x, -th * 0.3, z), v3.norm(m4.transformDir(M, [x / r, 0.8, z / r])), 0.8));
  const low = ring.map(([x, z]) => emit(T(x * 1.02, -th, z * 1.02), v3.norm(m4.transformDir(M, [x, 0, z])), 0.5));
  for (let i = 0; i < k; i++) {
    const j = (i + 1) % k;
    b.tri(c0, inner[i], inner[j]);
    b.quadIdx(inner[i], outer[i], outer[j], inner[j]);
    b.quadIdx(outer[i], low[i], low[j], outer[j]);
  }
}

/** Smooth or faceted lump. fn(dir) -> world position. */
export function lump(b, sub, fn, { flat = false, ao = null } = {}) {
  const { V, F } = icosphere(sub);
  const P = V.map(fn);
  if (flat) {
    for (const [i, j, k] of F) {
      const n = v3.norm(v3.cross(v3.sub(P[j], P[i]), v3.sub(P[k], P[i])));
      const base = b.vcount;
      for (const q of [i, j, k]) { const p = P[q]; setPen(b, pen.ao * (ao ? ao(p, n, V[q]) : 1), p); b.vertex(p[0], p[1], p[2], n[0], n[1], n[2], 0, 0); }
      b.tri(base, base + 1, base + 2);
    }
    return;
  }
  const N = P.map(() => [0, 0, 0]);
  for (const [i, j, k] of F) { const n = v3.cross(v3.sub(P[j], P[i]), v3.sub(P[k], P[i])); for (const q of [i, j, k]) { N[q][0] += n[0]; N[q][1] += n[1]; N[q][2] += n[2]; } }
  const base = b.vcount;
  for (let i = 0; i < P.length; i++) {
    const n = v3.len(N[i]) > 1e-12 ? v3.norm(N[i]) : V[i], p = P[i];
    setPen(b, pen.ao * (ao ? ao(p, n, V[i]) : 1), p);
    b.vertex(p[0], p[1], p[2], n[0], n[1], n[2], 0, 0);
  }
  for (const [i, j, k] of F) b.tri(base + i, base + j, base + k);
}

/** Water-worn or fractured stone of mixed character. */
export function cobble(b, R, c, s, o = {}) {
  const sx = s * R.range(0.8, 1.5), sy = s * R.range(0.35, 0.8), sz = s * R.range(0.7, 1.1);
  const M = m4.compose(c, [R.range(-0.4, 0.4), R() * 6.283, R.range(-0.4, 0.4)]);
  const seed = R() * 50, sub = o.sub ?? (s > 0.5 ? 2 : 1);
  const cut = v3.norm([R.range(-1, 1), R.range(0, 1), R.range(-1, 1)]), cd = R.range(0.5, 0.9);
  lump(b, sub, (d) => {
    let r = 1 + n3(d[0] * 1.4 + seed, d[1] * 1.4, d[2] * 1.4, 5) * 0.35;
    const k = v3.dot(d, cut); if (k > 0.1) r = Math.min(r, cd / k);
    return m4.transformPoint(M, [d[0] * r * sx, d[1] * r * sy, d[2] * r * sz]);
  }, { flat: o.flat ?? false, ao: (p) => 0.55 + 0.45 * clamp((p[1] - c[1]) / sy + 0.5, 0, 1) });
}

/** Parametric shell. fn(u,v) -> [x,y,z]. Faces along cross(du,dv) unless flip. */
export function shell(b, nu, nv, fn, { flip = false, wrap = false, skip = null, attr = null } = {}) {
  const W = nu + 1, P = [];
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) P.push(fn(i / nu, j / nv, i, j));
  const base = b.vcount, sg = flip ? -1 : 1;
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
    let il = i - 1, ir = i + 1;
    if (wrap) { if (il < 0) il = nu - 1; if (ir > nu) ir = 1; } else { il = Math.max(0, il); ir = Math.min(nu, ir); }
    const du = v3.sub(P[j * W + ir], P[j * W + il]), dv = v3.sub(P[Math.min(nv, j + 1) * W + i], P[Math.max(0, j - 1) * W + i]);
    let n = v3.cross(du, dv); const l = v3.len(n); n = l > 1e-10 ? v3.scale(n, sg / l) : [0, 1, 0];
    const p = P[j * W + i];
    const ao = attr ? attr(i / nu, j / nv, p, n) : 1;
    setPen(b, pen.ao * (ao ?? 1), p);
    b.vertex(p[0], p[1], p[2], n[0], n[1], n[2], i / nu, j / nv);
  }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
    if (skip && skip((i + 0.5) / nu, (j + 0.5) / nv)) continue;
    const a = base + j * W + i;
    if (flip) b.quadIdx(a, a + W, a + W + 1, a + 1); else b.quadIdx(a, a + 1, a + W + 1, a + W);
  }
}

/** Cord or pole along a path. sway(t) in 0..1. */
export function cord(b, path, r, { seg = 4, sway = null, caps = false, ao = 1 } = {}) {
  const s0 = pen.sway;
  sweep(b, path, circle(1, seg), { smooth: true, caps, scale: (t) => (typeof r === 'function' ? r(t) : r), onRing: (t, i) => { pen.sway = sway ? sway(t) : s0; setPen(b, pen.ao * ao, path[i]); } });
  pen.sway = s0;
}

/** Hanging or drifting strand of growth. uv.x across -1..1 plus 4*seed, uv.y along 0..1. */
export function strand(b, path, width, side, sway0 = 0, sway1 = 1, ao0 = 0.6) {
  const base = b.vcount, n = path.length, seed = 4 * (Math.abs(Math.floor(path[0][0] * 37.1 + path[0][2] * 91.7 + path[0][1] * 13.3)) % 64);
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1), T = v3.norm(v3.sub(path[Math.min(n - 1, i + 1)], path[Math.max(0, i - 1)]));
    let S = v3.mad(side, T, -v3.dot(side, T)); if (v3.len(S) < 1e-4) S = v3.cross(T, [1, 0, 0]); S = v3.norm(S);
    const N = v3.cross(S, T), w = typeof width === 'function' ? width(t) : width;
    b.extra(ao0 + (1 - ao0) * t, sway0 + (sway1 - sway0) * t, 0, 0);
    for (const u of [-1, 1]) { const p = v3.mad(path[i], S, u * w); b.vertex(p[0], p[1], p[2], N[0], N[1], N[2], u + seed, t); }
  }
  for (let i = 0; i < n - 1; i++) { const a = base + i * 2; b.quadIdx(a, a + 1, a + 3, a + 2); }
}
