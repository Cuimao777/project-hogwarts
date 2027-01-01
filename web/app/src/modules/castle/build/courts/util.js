// Shared helpers for the courtyard builders.
import { TAU, clamp, lerp, sat, sstep, hash, Geo, area2, triangulate, norm, cross, sub } from '../../core/geo.js';
import { getLayout } from '../../mat/layout.js';
export { TAU, clamp, lerp, sat, sstep, hash, Geo, area2, triangulate };

export const yawTo = (dx, dz) => Math.atan2(dx, dz);
export const d2 = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
export function segD(x, z, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az, l = dx * dx + dz * dz;
  let t = l > 0 ? ((x - ax) * dx + (z - az) * dz) / l : 0; t = t < 0 ? 0 : t > 1 ? 1 : t;
  const ex = x - ax - dx * t, ez = z - az - dz * t; return Math.sqrt(ex * ex + ez * ez);
}
export function segT(x, z, ax, az, bx, bz) { const dx = bx - ax, dz = bz - az, l = dx * dx + dz * dz; return l > 0 ? ((x - ax) * dx + (z - az) * dz) / l : 0; }

/** Smooth value noise in [-1,1]. */
export function noise(x, z, s = 0) {
  const i = Math.floor(x), j = Math.floor(z), u = x - i, v = z - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v);
  const h00 = hash(i, j, s), h10 = hash(i + 1, j, s), h01 = hash(i, j + 1, s), h11 = hash(i + 1, j + 1, s);
  return ((h00 + (h10 - h00) * a) * (1 - b) + (h01 + (h11 - h01) * a) * b) * 2 - 1;
}
export const fbm = (x, z, s = 0) => noise(x, z, s) * 0.65 + noise(x * 2.3 + 7.1, z * 2.3 - 3.3, s + 1) * 0.35;

/** 2D frame: local x along (c,-s), local z along (s,c). */
export function frame2(x, z, yaw = 0) {
  const c = Math.cos(yaw), s = Math.sin(yaw);
  return {
    x, z, yaw, c, s,
    w: (lx, lz) => [x + lx * c + lz * s, z - lx * s + lz * c],
    l: (wx, wz) => { const dx = wx - x, dz = wz - z; return [dx * c - dz * s, dx * s + dz * c]; },
    d: (lx, lz) => [lx * c + lz * s, -lx * s + lz * c],
  };
}

// ---------------------------------------------------------------- shapes for occupancy
export const circ = (x, z, r) => ({ x, z, r });
export const obb = (x, z, hx, hz, yaw = 0) => ({ x, z, hx, hz, yaw, c: Math.cos(yaw), s: Math.sin(yaw), r: Math.hypot(hx, hz) });
export function shapeD(o, x, z) {
  const dx = x - o.x, dz = z - o.z;
  if (o.hx === undefined) return Math.sqrt(dx * dx + dz * dz) - o.r;
  const lx = Math.abs(dx * o.c - dz * o.s) - o.hx, lz = Math.abs(dx * o.s + dz * o.c) - o.hz;
  if (lx <= 0 || lz <= 0) return lx > lz ? lx : lz;
  return Math.sqrt(lx * lx + lz * lz);
}
/** Sample points covering a shape's outline. */
export function shapePts(o, step = 1) {
  const out = [[o.x, o.z]];
  if (o.hx === undefined) { const n = clamp(Math.ceil((TAU * o.r) / step), 6, 20); for (let i = 0; i < n; i++) { const a = (i / n) * TAU; out.push([o.x + Math.cos(a) * o.r, o.z + Math.sin(a) * o.r]); } return out; }
  const F = frame2(o.x, o.z, o.yaw), nx = clamp(Math.ceil((o.hx * 2) / step), 1, 12), nz = clamp(Math.ceil((o.hz * 2) / step), 1, 12);
  for (let i = 0; i <= nx; i++) for (const s of [-1, 1]) out.push(F.w(-o.hx + (2 * o.hx * i) / nx, s * o.hz));
  for (let j = 1; j < nz; j++) for (const s of [-1, 1]) out.push(F.w(s * o.hx, -o.hz + (2 * o.hz * j) / nz));
  return out;
}

// ---------------------------------------------------------------- polygons
export function polyD(x, z, P) {
  let best = 1e18, inside = false;
  for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
    const a = P[j], b = P[i], dx = b[0] - a[0], dz = b[1] - a[1], l = dx * dx + dz * dz;
    let t = l > 0 ? ((x - a[0]) * dx + (z - a[1]) * dz) / l : 0; t = t < 0 ? 0 : t > 1 ? 1 : t;
    const ex = x - a[0] - dx * t, ez = z - a[1] - dz * t, q = ex * ex + ez * ez; if (q < best) best = q;
    if ((a[1] > z) !== (b[1] > z) && x < ((b[0] - a[0]) * (z - a[1])) / (b[1] - a[1]) + a[0]) inside = !inside;
  }
  return inside ? -Math.sqrt(best) : Math.sqrt(best);
}
/** Clip polygon to the half plane nx*x+nz*z <= d. */
export function clipHalf(P, nx, nz, d) {
  const out = [], n = P.length;
  for (let i = 0; i < n; i++) {
    const a = P[i], b = P[(i + 1) % n], da = a[0] * nx + a[1] * nz - d, db = b[0] * nx + b[1] * nz - d;
    if (da <= 0) out.push(a);
    if ((da < 0 && db > 0) || (da > 0 && db < 0)) { const t = da / (da - db); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); }
  }
  return out;
}
export const ngon = (cx, cz, r, n, ph = 0) => Array.from({ length: n }, (_, i) => { const a = ph + (i / n) * TAU; return [cx + Math.sin(a) * r, cz + Math.cos(a) * r]; });
/** Inset a convex polygon by d. */
export function inset(P, d) {
  const n = P.length, sg = area2(P) > 0 ? 1 : -1, out = [];
  for (let i = 0; i < n; i++) {
    const a = P[(i + n - 1) % n], b = P[i], c = P[(i + 1) % n];
    let e1x = b[0] - a[0], e1z = b[1] - a[1], e2x = c[0] - b[0], e2z = c[1] - b[1];
    const l1 = Math.hypot(e1x, e1z) || 1, l2 = Math.hypot(e2x, e2z) || 1; e1x /= l1; e1z /= l1; e2x /= l2; e2z /= l2;
    const n1x = -e1z * sg, n1z = e1x * sg, n2x = -e2z * sg, n2z = e2x * sg;
    let mx = n1x + n2x, mz = n1z + n2z; const ml = Math.hypot(mx, mz) || 1; mx /= ml; mz /= ml;
    const k = d / Math.max(0.35, mx * n1x + mz * n1z);
    out.push([b[0] + mx * k, b[1] + mz * k]);
  }
  return out;
}
/** Order a plan loop so Geo.run's outward side points away from the interior. */
export function runLoop(P) { return area2(P) > 0 ? P.slice().reverse() : P; }

// ---------------------------------------------------------------- geometry helpers
/** Upward-facing flat polygon in local XZ. */
export function flat(g, P, y, uv) {
  if (P.length < 3) return;
  const base = g.nv, cw = area2(P) > 0; // positive area in (x,z) faces down
  for (const p of P) { if (uv) { const t = uv(p[0], p[1]); g.v(p[0], y, p[1], 0, 1, 0, t[0], t[1]); } else g.v(p[0], y, p[1], 0, 1, 0); }
  for (let i = 1; i < P.length - 1; i++) { if (cw) g.tri(base, base + i + 1, base + i); else g.tri(base, base + i, base + i + 1); }
}
export function flatConcave(g, P, y) {
  const T = triangulate(P), base = g.nv;
  for (const p of P) g.v(p[0], y, p[1], 0, 1, 0);
  for (let i = 0; i < T.length; i += 3) {
    const a = P[T[i]], b = P[T[i + 1]], c = P[T[i + 2]];
    const cr = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    if (cr > 0) g.tri(base + T[i], base + T[i + 2], base + T[i + 1]); else g.tri(base + T[i], base + T[i + 1], base + T[i + 2]);
  }
}
/** Quad whose winding is fixed to face direction n. */
export function quadN(g, a, b, c, d, n) {
  const ux = c[0] - a[0], uy = c[1] - a[1], uz = c[2] - a[2], vx = d[0] - b[0], vy = d[1] - b[1], vz = d[2] - b[2];
  const s = (uy * vz - uz * vy) * n[0] + (uz * vx - ux * vz) * n[1] + (ux * vy - uy * vx) * n[2];
  return s < 0 ? g.quad(a, d, c, b) : g.quad(a, b, c, d);
}
export function triN(g, a, b, c, n) {
  const k = cross(sub(b, a), sub(c, a));
  return k[0] * n[0] + k[1] * n[1] + k[2] * n[2] < 0 ? g.triangle(a, c, b) : g.triangle(a, b, c);
}
/** Double-sided quad. */
export function quad2(g, a, b, c, d) { g.quad(a, b, c, d); g.quad(d, c, b, a); }
export function tri2(g, a, b, c) { g.triangle(a, b, c); g.triangle(a, c, b); }

/** Bevelled slab over a convex plan polygon: top at y1, skirt down to y0. */
export function slabPoly(g, P, y0, y1, bev = 0.02, uv, tilt) {
  if (P.length < 3) return;
  if (area2(P) > 0) P = P.slice().reverse(); // now CCW seen from above
  const n = P.length;
  if (g.lod > 0 || bev <= 0) { flat(g, P, y1, uv); if (g.lod === 0 || y1 - y0 > 0.08) for (let i = 0; i < n; i++) { const a = P[i], b = P[(i + 1) % n]; g.quad([a[0], y0, a[1]], [b[0], y0, b[1]], [b[0], y1, b[1]], [a[0], y1, a[1]]); } return; }
  const Q = inset(P, bev), yb = y1 - bev * 0.7;
  const Y = (p) => y1 + (tilt ? tilt(p[0], p[1]) : 0);
  let nx = 0, ny = 1, nz = 0;
  if (tilt) { nx = -(tilt(1, 0) - tilt(0, 0)); nz = -(tilt(0, 1) - tilt(0, 0)); const l = Math.hypot(nx, 1, nz); nx /= l; ny /= l; nz /= l; }
  const base = g.nv;
  for (const p of Q) { if (uv) { const t = uv(p[0], p[1]); g.v(p[0], Y(p), p[1], nx, ny, nz, t[0], t[1]); } else g.v(p[0], Y(p), p[1], nx, ny, nz); }
  for (let i = 1; i < n - 1; i++) g.tri(base, base + i, base + i + 1);
  const w0 = g._wear, a0 = g._ao;
  g.wear(Math.min(1, w0 + 0.5));
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, a = P[i], b = P[j], qa = Q[i], qb = Q[j];
    g.quad([a[0], yb, a[1]], [b[0], yb, b[1]], [qb[0], Y(qb), qb[1]], [qa[0], Y(qa), qa[1]]);
  }
  g.wear(w0); g.ao(a0 * 0.7);
  for (let i = 0; i < n; i++) { const a = P[i], b = P[(i + 1) % n]; g.quad([a[0], y0, a[1]], [b[0], y0, b[1]], [b[0], yb, b[1]], [a[0], yb, a[1]]); }
  g.ao(a0);
}

/** Cheap chamfered block: top bevel only plus vertical sides. */
export function stone(g, x0, y0, z0, x1, y1, z1, c = 0.025) {
  if (g.lod > 0) return g.box(x0, y0, z0, x1, y1, z1, 'y');
  c = Math.min(c, (x1 - x0) * 0.3, (z1 - z0) * 0.3, (y1 - y0) * 0.4);
  const yb = y1 - c;
  g.floor(x0 + c, z0 + c, x1 - c, z1 - c, y1);
  const w0 = g._wear; g.wear(Math.min(1, w0 + 0.5));
  g.quad([x0, yb, z1], [x1, yb, z1], [x1 - c, y1, z1 - c], [x0 + c, y1, z1 - c]);
  g.quad([x1, yb, z0], [x0, yb, z0], [x0 + c, y1, z0 + c], [x1 - c, y1, z0 + c]);
  g.quad([x1, yb, z1], [x1, yb, z0], [x1 - c, y1, z0 + c], [x1 - c, y1, z1 - c]);
  g.quad([x0, yb, z0], [x0, yb, z1], [x0 + c, y1, z1 - c], [x0 + c, y1, z0 + c]);
  g.wear(w0);
  return g.box(x0, y0, z0, x1, yb, z1, 'yY');
}
/** Vertical side quad with ao/damp gradient from bottom to top. */
export function gquad(g, a, b, c, d, ao0, ao1, damp0 = 0, damp1 = 0) {
  const n = norm(cross(sub(c, a), sub(d, b)));
  const A = g._ao, D = g._damp;
  g.ao(A * ao0); if (damp0 || damp1) g.damp(Math.max(D, damp0));
  const i = g.v(a[0], a[1], a[2], n[0], n[1], n[2]); g.v(b[0], b[1], b[2], n[0], n[1], n[2]);
  g.ao(A * ao1); if (damp0 || damp1) g.damp(Math.max(D, damp1));
  g.v(c[0], c[1], c[2], n[0], n[1], n[2]); g.v(d[0], d[1], d[2], n[0], n[1], n[2]);
  g.qi(i, i + 1, i + 2, i + 3);
  g.ao(A); if (damp0 || damp1) g.damp(D);
}
/** Box sides with ground occlusion and damp. */
export function gbox(g, x0, y0, z0, x1, y1, z1, o = {}) {
  const ao0 = o.ao ?? 0.6, dm = o.damp ?? 0.5, sk = o.skip || '';
  if (!sk.includes('Z')) gquad(g, [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], ao0, 1, dm, 0);
  if (!sk.includes('z')) gquad(g, [x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], ao0, 1, dm, 0);
  if (!sk.includes('X')) gquad(g, [x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], ao0, 1, dm, 0);
  if (!sk.includes('x')) gquad(g, [x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], ao0, 1, dm, 0);
  if (o.top) g.floor(x0, z0, x1, z1, y1);
}

/** Timber member between two points with grain along its length. */
export function wood(g, a, b, w, h = w, o = {}) {
  const l = g.along(a, b, o.hint);
  const m = o.mat || 'timber'; g.mat(m);
  const off = hash(a[0], a[1] + b[0], a[2]) * 3;
  const hw = w / 2, hh = h / 2;
  // keep u inside one plank so joints do not cross the member
  const pl = plankU(off), lv = Math.min(l, 2.2);
  const f2 = (p, q, n) => {
    const i = g.v(p[0], 0, p[1], n[0], 0, n[1], pl, off); g.v(q[0], 0, q[1], n[0], 0, n[1], pl + 0.11, off);
    g.v(q[0], l, q[1], n[0], 0, n[1], pl + 0.11, off + lv); g.v(p[0], l, p[1], n[0], 0, n[1], pl, off + lv);
    g.qi(i, i + 1, i + 2, i + 3);
  };
  f2([-hw, hh], [hw, hh], [0, 1]); f2([hw, hh], [hw, -hh], [1, 0]); f2([hw, -hh], [-hw, -hh], [0, -1]); f2([-hw, -hh], [-hw, hh], [-1, 0]);
  if (!o.open) { g.floor(-hw, -hh, hw, hh, l); if (o.both) g.floor(-hw, -hh, hw, hh, 0, true); }
  g.pop();
  return l;
}
let PLANKS = null;
function plankU(s) {
  if (!PLANKS) { const L = getLayout('planks'); PLANKS = []; for (let i = 0; i < L.count; i++) { const b = L.blocks, o = i * 5; if (b[o + 2] - b[o] > 0.17 && b[o + 2] < L.size) PLANKS.push(b[o] + 0.03); } }
  return PLANKS[Math.floor(Math.abs(s * 7.31)) % PLANKS.length] ?? 0.03;
}
/** Box of timber with grain along its longest axis. */
export function plank(g, x0, y0, z0, x1, y1, z1, mat = 'timber') {
  const sx = x1 - x0, sy = y1 - y0, sz = z1 - z0, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, cz = (z0 + z1) / 2;
  if (sy >= sx && sy >= sz) wood(g, [cx, y0, cz], [cx, y1, cz], sx, sz, { mat, hint: [0, 0, -1], both: true });
  else if (sx >= sz) wood(g, [x0, cy, cz], [x1, cy, cz], sz, sy, { mat, both: true });
  else wood(g, [cx, cy, z0], [cx, cy, z1], sx, sy, { mat, both: true });
}

/** Lathe helper with fewer points at distance. */
export function lathe(g, prof, seg, o = {}) {
  let P = prof;
  if (g.lod > 0 && prof.length > 6) { const k = g.lod === 1 ? 2 : 3; P = prof.filter((p, i) => i === 0 || i === prof.length - 1 || i % k === 0 || p[2]); }
  return g.lathe(P, { seg: Math.max(o.min || 4, Math.round(seg * g.L(1, 0.55, 0.35))), ...o });
}
/** Octagonal / polygonal prism with chamfered top. */
export function polyBlock(g, r, y0, y1, n = 8, c = 0.03, ph = Math.PI / n) {
  if (g.lod > 0 || c <= 0) return g.lathe([[r, y0], [r, y1], [0, y1]], { seg: n, a0: ph, flat: true });
  return g.lathe([[r, y0], [r, y1 - c], [r - c, y1], [0, y1]], { seg: n, a0: ph, flat: true });
}
/** Horizontal disc facing up. */
export function discUp(g, x, y, z, r, n = 16) { return g.lathe([[r, y], [0, y]], { x, z, seg: n }); }
export function ringUp(g, x, y, z, r0, r1, n = 24, a0 = 0, a1 = TAU) { return g.lathe([[r1, y], [r0, y]], { x, z, seg: n, a0, a1 }); }

/** Cylinder between two points. */
export function rod(g, a, b, r, seg = 6, r1 = r) { const l = g.along(a, b); g.cyl(0, 0, 0, r, r1, l, seg, { top: false }); g.pop(); }

/** Irregular lumpy blob for foliage, sacks, hay. */
export function lump(g, x, y, z, rx, ry, rz, seed = 0, o = {}) {
  const nu = o.nu || g.L(9, 6, 5), nv = o.nv || g.L(6, 4, 3), amp = o.amp ?? 0.18, lo = o.lo ?? -1;
  const a0 = g._ao;
  g.grid(nu, nv, (u, v, i, j) => {
    const th = u * TAU, ph = lerp(lo, 1, v) * Math.PI / 2;
    const ii = i % nu, k = 1 + (j === 0 && lo <= -1 || j === nv ? 0 : (hash(ii, j, seed) - 0.5) * 2 * amp);
    const cr = Math.cos(ph) * k;
    return [x + Math.sin(th) * cr * rx, y + Math.sin(ph) * ry * (j === nv ? 1 : k), z + Math.cos(th) * cr * rz];
  }, { wrapU: true, onV: (q, u, v) => q.ao(a0 * lerp(o.ao ?? 0.55, 1, sat(v * 1.4))) });
  g.ao(a0);
}

/** Two-sided leaf blade from p along dir. */
export function leaf(g, p, dir, side, len, wid, droop = 0.3) {
  const m = [p[0] + dir[0] * len * 0.5, p[1] + dir[1] * len * 0.5 + len * 0.08, p[2] + dir[2] * len * 0.5];
  const t = [p[0] + dir[0] * len, p[1] + dir[1] * len - droop * len, p[2] + dir[2] * len];
  const l = [m[0] + side[0] * wid, m[1] + side[1] * wid, m[2] + side[2] * wid], r = [m[0] - side[0] * wid, m[1] - side[1] * wid, m[2] - side[2] * wid];
  // soft upward normals on both faces
  let n = norm(cross(sub(t, p), sub(l, r))); if (n[1] < 0) n = [-n[0], -n[1], -n[2]];
  n = norm([n[0] * 0.6, n[1] + 0.6, n[2] * 0.6]);
  const a0 = g._ao;
  g.ao(a0 * 0.6); const i = g.v(p[0], p[1], p[2], n[0], n[1], n[2]); g.ao(a0);
  g.v(r[0], r[1], r[2], n[0], n[1], n[2]); g.v(t[0], t[1], t[2], n[0], n[1], n[2]); g.v(l[0], l[1], l[2], n[0], n[1], n[2]);
  g.qi(i, i + 1, i + 2, i + 3); g.qi(i, i + 3, i + 2, i + 1);
}

/** Set a grey/hue tint around a base. */
export function vary(g, base, k, hue = 0) { g.tint(base[0] * k * (1 + hue), base[1] * k, base[2] * k * (1 - hue)); }

/** Run fn with a temporary lower detail level. */
export function cheaper(g, lod, fn) { const l = g.lod; g.lod = Math.max(l, lod); fn(); g.lod = l; }

/** Split a length into irregular pieces. */
export function pieces(len, lo, hi, seed) {
  const out = []; let s = 0, i = 0;
  while (s < len - lo * 0.6) { const v = lerp(lo, hi, hash(seed, i++, 3.7)); out.push(v); s += v; }
  if (!out.length) return [[0, len]];
  const k = len / s; let a = 0;
  return out.map((v) => { const r = [a, a + v * k]; a += v * k; return r; });
}
