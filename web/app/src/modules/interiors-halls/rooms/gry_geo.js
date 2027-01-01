// Gryffindor common room: geometry helpers, palette and upholstery primitives.
import { Kit, MATS, PROF, v3, lerp, clamp, saturate, PI, TAU, rng, noise2, spline } from '../kit.js';
import { tint } from '../props.js';

export { tint };
export const D2R = PI / 180;
export const pol = (deg, r) => [Math.cos(deg * D2R) * r, Math.sin(deg * D2R) * r];
export const wrapA = (a) => Math.atan2(Math.sin(a), Math.cos(a));
export const mul = (c, k) => [Math.min(1, c[0] * k), Math.min(1, c[1] * k), Math.min(1, c[2] * k)];

export const PAL = {
  crimson: '#741a16', scarlet: '#82201a', wine: '#561616', brick: '#6e2c20', rust: '#6e3a22',
  gold: '#a67e3c', ochre: '#8a642c', mustard: '#96752f', cream: '#a8987a', olive: '#4a4630', moss: '#3a4032', umber: '#4a2c1c',
};

/** Cached sub-kit, appended into the target kit. */
const cache = new Map();
export function cached(name, fn, detail = 1) {
  let k = cache.get(name);
  if (!k) { k = new Kit(2048); k.R = rng('gry:' + name); k.detail = detail; fn(k); cache.set(name, k); }
  return k;
}
export const clearCache = () => cache.clear();

/** Append a cached kit built with the placeholder material `from`, swapping it for `to` and tinting it. */
export function putTinted(k, other, from, to, col = [1, 1, 1], x = 0, y = 0, z = 0, yaw = 0, s = 1) {
  const b = k.vcount;
  k.put(other, x, y, z, yaw, s);
  const A = MATS.resolve(from), B = MATS.resolve(to), w = k.u32, vm = k.vmat;
  const [r, g, bl] = col;
  for (let i = b; i < k.vcount; i++) {
    if (vm[i] !== A) continue;
    const o = i * 16, c = w[o + 10];
    vm[i] = B; w[o + 3] = ((w[o + 3] & 0xffff0000) | (B & 0xffff)) >>> 0;
    w[o + 10] = (((c & 255) * r) | (((c >> 8) & 255) * g) << 8 | (((c >> 16) & 255) * bl) << 16 | (c & 0xff000000)) >>> 0;
  }
}
/** Reserve capacity up front so large kits do not regrow repeatedly. */
export function reserve(k, verts, tris) {
  if (k.cap < verts) k._allocV(verts);
  if (k.idx.length < tris * 3) { const n = new Uint32Array(tris * 3); n.set(k.idx.subarray(0, k.icount)); k.idx = n; }
}

/** A 2D frame on the floor: local (x,z) -> room (x,z). */
export function frame(x, z, yaw) {
  const c = Math.cos(yaw), s = Math.sin(yaw);
  return { x, z, yaw, p: (lx, lz) => [x + lx * c + lz * s, z - lx * s + lz * c], sub: (lx, lz, dy = 0) => frame(x + lx * c + lz * s, z - lx * s + lz * c, yaw + dy) };
}

/** Hand-hewn timber along a path. Profile hangs below the path when hang, else centred. */
export function timber(k, path, w, h, o = {}) {
  const c = o.c ?? Math.min(w, h) * 0.16, x = w / 2, y0 = o.hang ? -h : -h / 2, y1 = o.hang ? 0 : h / 2;
  let prof;
  if (o.moulded) {
    const b = Math.min(w, h) * 0.22;
    prof = [[-x, y1], [-x, y0 + b * 1.3], [-x + b * 0.45, y0 + b], [-x + b * 0.5, y0 + b * 0.5], [-x + b, y0], [x - b, y0], [x - b * 0.5, y0 + b * 0.5], [x - b * 0.45, y0 + b], [x, y0 + b * 1.3], [x, y1]];
  } else if (o.open) prof = [[-x, y1], [-x, y0 + c], [-x + c, y0], [x - c, y0], [x, y0 + c], [x, y1]];
  else prof = PROF.rect(w, h, c / Math.min(w, h)).map(([a, b]) => [a, b + (y0 + y1) / 2]);
  const closed = !o.moulded && !o.open;
  let P = path;
  const L = v3.dist(path[0], path[path.length - 1]);
  if (path.length === 2 && o.hewn !== false && L > 1.5) { const n = Math.min(6, Math.ceil(L / 1.6)); P = Array.from({ length: n + 1 }, (_, i) => v3.lerp(path[0], path[1], i / n)); }
  const seed = k.R() * 50, amp = o.hewn === false ? 0 : (o.amp ?? 0.035);
  k.jitterUV();
  k.sweep(prof, P, {
    closed, caps: o.caps ?? closed, crease: o.crease ?? 50, ref: o.ref, refFn: o.refFn, inside: [0, (y0 + y1) / 2],
    scale: o.scale || (amp ? (t) => [1 + amp * noise2(t * L * 0.7 + seed, 1.3, 4), 1 + amp * noise2(t * L * 0.6 + seed, 7.1, 4)] : 1),
    pen: o.pen,
  });
  k.uvOff = [0, 0];
}

/** Curved brace in a vertical plane from a (low) to b (high), bulging toward the corner (a.x, b.y). */
export function bracePath(a, b, n = 8, k = 0.75) {
  const c = [lerp(a[0], b[0], 1 - k), lerp(a[1], b[1], k), lerp(a[2], b[2], 1 - k)];
  const o = [];
  for (let i = 0; i <= n; i++) { const t = i / n, s = 1 - t; o.push([0, 1, 2].map((j) => s * s * a[j] + 2 * s * t * c[j] + t * t * b[j])); }
  return o;
}

/**
 * Upholstered block centred at c with half extents. Rounded edges of radius r, crowned faces.
 * o: { r, crown:[x,y,z]|num, n:[nx,ny,nz], seg, skip, disp(p, n, face)->offset along normal (p in -1..1), sag, ao, wear, taper }
 */
export function pad(k, cx, cy, cz, sx, sy, sz, o = {}) {
  const h = [sx / 2, sy / 2, sz / 2];
  const r = Math.min(o.r ?? Math.min(sx, sy, sz) * 0.4, h[0], h[1], h[2]);
  const crown = Array.isArray(o.crown) ? o.crown : [o.crown ?? 0.02, o.crown ?? 0.02, o.crown ?? 0.02];
  const seg = o.seg ?? 2, res = o.res ?? 0.16;
  const ax = h.map((H, i) => {
    const inner = H - r, n = o.n?.[i] ?? clamp(Math.round((inner * 2) / res), 1, o.max ?? 8);
    const s = [];
    for (let j = seg; j >= 1; j--) s.push([-inner, -Math.tan((j / seg) * PI / 4)]);
    for (let j = 0; j <= n; j++) { if (inner < 1e-5 && j > 0) break; s.push([lerp(-inner, inner, j / n), 0]); }
    for (let j = 1; j <= seg; j++) s.push([inner, Math.tan((j / seg) * PI / 4)]);
    return s;
  });
  const names = ['xX', 'yY', 'zZ'], skip = o.skip || '';
  const saved = k.save();
  const base = k.tint.slice();
  const P = [0, 0, 0], N = [0, 0, 0], Q = [0, 0, 0], M = [0, 0, 0];
  const h0 = h[0], h1 = h[1], h2 = h[2];
  for (let f = 0; f < 3; f++) for (const sg of [-1, 1]) {
    const fn = names[f][sg > 0 ? 1 : 0];
    if (skip.includes(fn)) continue;
    const ua = f === 0 ? 2 : 0, va = f === 1 ? 2 : 1;
    const A = ax[ua], B = ax[va], W = A.length, b0 = k.vcount;
    const cr = (o.crownF && o.crownF[fn] !== undefined) ? o.crownF[fn] : crown[f];
    const hu = h[ua], hv = h[va], hf = h[f] - r;
    for (let j = 0; j < B.length; j++) for (let i = 0; i < W; i++) {
      const a = A[i], b = B[j];
      N[f] = sg; N[ua] = a[1]; N[va] = b[1];
      const l = Math.sqrt(N[0] * N[0] + N[1] * N[1] + N[2] * N[2]); N[0] /= l; N[1] /= l; N[2] /= l;
      P[f] = sg * hf + N[f] * r; P[ua] = a[0] + N[ua] * r; P[va] = b[0] + N[va] * r;
      Q[0] = P[0] / h0; Q[1] = P[1] / h1; Q[2] = P[2] / h2;
      const fu = Math.max(0, 1 - Q[ua] * Q[ua]), fv = Math.max(0, 1 - Q[va] * Q[va]), ff = fu * fv;
      let d = cr * ff * (1.6 - 0.6 * ff);
      let ao = 1, wear = 0;
      if (o.disp) { const e = o.disp(Q, fn, P); if (e) { d += e[0]; ao = e[1] ?? 1; wear = e[2] ?? 0; } }
      M[0] = N[0]; M[1] = N[1]; M[2] = N[2];
      M[ua] += (2 * Q[ua] / hu) * fv * cr; M[va] += (2 * Q[va] / hv) * fu * cr;
      const ml = Math.sqrt(M[0] * M[0] + M[1] * M[1] + M[2] * M[2]);
      let px = P[0] + N[0] * d, py = P[1] + N[1] * d, pz = P[2] + N[2] * d;
      if (o.warp) { const w = o.warp(px, py, pz, Q); px = w[0]; py = w[1]; pz = w[2]; }
      if (o.ao) ao *= o.ao(Q, fn);
      if (o.wear) wear = Math.max(wear, o.wear(Q, fn));
      k._ao = ao * k.aoK; k._wear = wear; k._packExtra();
      if (o.shade) { const s = o.shade(Q, fn); k.c(base[0] * s, base[1] * s, base[2] * s); }
      k.v(cx + px, cy + py, cz + pz, M[0] / ml, M[1] / ml, M[2] / ml, P[ua] + cx, P[va] + cy + cz);
    }
    for (let j = 0; j < B.length - 1; j++) for (let i = 0; i < W - 1; i++) { const q = b0 + j * W + i; k.q(q, q + 1, q + W + 1, q + W); }
  }
  k.load(saved);
}

/** Diamond tufting field. Returns [height 0..1, buttonness]. */
export function tuft(x, y, px, py) {
  const u = x / px + y / py, v = x / px - y / py;
  const fu = u - Math.floor(u), fv = v - Math.floor(v);
  const du = Math.min(fu, 1 - fu), dv = Math.min(fv, 1 - fv);
  const puff = Math.sin(fu * PI) * Math.sin(fv * PI);
  const q = (du * du + dv * dv) * 12, btn = q < 1 ? (1 - q) * (1 - q) : 0;
  return [Math.sqrt(puff) * (0.8 + 0.2 * puff), btn];
}

/** Loft through a list of rings (arrays of points, same length, closed loop). */
export function loft(k, rings, o = {}) {
  const n = rings[0].length, m = rings.length;
  const cen = rings.map((R) => { let x = 0, y = 0, z = 0; for (const p of R) { x += p[0]; y += p[1]; z += p[2]; } return [x / n, y / n, z / n]; });
  let per = 0; for (let i = 0; i < n; i++) per += v3.dist(rings[0][i], rings[0][(i + 1) % n]);
  let len = 0; for (let j = 1; j < m; j++) len += v3.dist(cen[j], cen[j - 1]);
  // orientation: compare one face normal with outward
  const j0 = Math.min(m - 2, m >> 1); let vote = 0;
  for (let i = 0; i < n; i++) {
    const a = rings[j0][i], b = rings[j0][(i + 1) % n], c = rings[j0 + 1][i];
    const nn = v3.cross(v3.sub(b, a), v3.sub(c, a));
    vote += v3.dot(nn, v3.sub(a, cen[j0]));
  }
  k.surf(n, m - 1, (u, v, i, j) => rings[j][i % n], { wrap: true, flip: vote < 0, uv: o.uv || [per, Math.max(len, 0.1)], pen: o.pen ? (u, v, p) => o.pen(u, v, p) : undefined });
  const cap = (j, s) => {
    const R = rings[j], c = cen[j], other = cen[j === 0 ? 1 : m - 2];
    let N = v3.norm(v3.sub(c, other));
    const b0 = k.vcount, bulge = o.capBulge || 0;
    const cc = v3.mad(c, N, bulge);
    k.v(cc[0], cc[1], cc[2], N[0], N[1], N[2], 0, 0);
    for (let i = 0; i < n; i++) { const p = R[i], d = v3.sub(p, c); const nn = v3.norm(v3.mad(N, v3.norm(d), bulge ? 0.6 : 0.2)); k.v(p[0], p[1], p[2], nn[0], nn[1], nn[2], d[0] + d[2], d[1]); }
    for (let i = 0; i < n; i++) k.t(b0, b0 + 1 + i, b0 + 1 + ((i + 1) % n));
    void s;
  };
  if (o.cap0) cap(0, -1);
  if (o.cap1) cap(m - 1, 1);
}

/** Superellipse ring in a plane. */
export function ringSE(c, U, V, ru, rv, n = 12, e = 2.5) {
  const o = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU, ca = Math.cos(a), sa = Math.sin(a);
    const x = Math.sign(ca) * Math.abs(ca) ** (2 / e) * ru, y = Math.sign(sa) * Math.abs(sa) ** (2 / e) * rv;
    o.push([c[0] + U[0] * x + V[0] * y, c[1] + U[1] * x + V[1] * y, c[2] + U[2] * x + V[2] * y]);
  }
  return o;
}

/** Cloth ribbon draped along a 3D path; width across `side`. */
export function ribbon(k, path, w, o = {}) {
  const P = o.smooth === false ? path : spline(path, o.smooth || 4);
  const n = P.length, nu = o.nu || 6, seed = o.seed ?? k.R() * 20, amp = o.amp ?? 0.012, folds = o.folds || 3;
  let len = 0; const acc = [0]; for (let i = 1; i < n; i++) { len += v3.dist(P[i], P[i - 1]); acc.push(len); }
  const S = [], N = [];
  for (let i = 0; i < n; i++) {
    const T = v3.norm(v3.sub(P[Math.min(n - 1, i + 1)], P[Math.max(0, i - 1)]));
    let s = o.side || [1, 0, 0];
    if (o.twist) { const up = Math.abs(T[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0]; s = v3.cross(T, up); }
    s = v3.norm(v3.mad(s, T, -v3.dot(s, T)));
    S.push(s); N.push(v3.cross(s, T));
  }
  const F = (u, v, i, j, off = 0) => {
    const t = acc[j] / (len || 1), q = u * 2 - 1;
    const ww = (typeof w === 'function' ? w(t) : w) * 0.5;
    const a = typeof amp === 'function' ? amp(t) : amp;
    const f = Math.sin(u * folds * TAU + seed + t * 4) * a + Math.sin(u * folds * 1.7 * TAU + seed * 2 - t * 6) * a * 0.4;
    const p = P[j], s = S[j], nn = N[j], d = f + off + (o.lift || 0);
    return [p[0] + s[0] * q * ww + nn[0] * d, p[1] + s[1] * q * ww + nn[1] * d, p[2] + s[2] * q * ww + nn[2] * d];
  };
  const W0 = typeof w === 'function' ? w(0.5) : w;
  const bands = o.bands || 1;
  const G = []; for (let j = 0; j < n; j++) for (let i = 0; i <= nu; i++) G.push(F(i / nu, 0, i, j));
  for (let b = 0; b < bands; b++) {
    const j0 = Math.floor((b * (n - 1)) / bands), j1 = Math.floor(((b + 1) * (n - 1)) / bands);
    if (j1 <= j0) continue;
    if (o.band) o.band(b);
    for (const s of o.both === false ? [1] : [1, -1]) {
      k.surf(nu, j1 - j0, (u, v, i, j) => { const g = G[(j + j0) * (nu + 1) + i], nn = N[j + j0], e = s * 0.003; return [g[0] + nn[0] * e, g[1] + nn[1] * e, g[2] + nn[2] * e]; }, {
        flip: s < 0, uv: (u, v) => { const jj = j0 + Math.round(v * (j1 - j0)); return o.swap ? [acc[jj], u * W0] : [u * W0, acc[jj]]; },
        pen: (u, v) => { k.occ(0.8 + 0.2 * Math.sin(u * folds * TAU + seed) * s); if (o.pen) o.pen(u, acc[j0 + Math.round(v * (j1 - j0))] / len); },
      });
    }
  }
  return { P, S, N, F, len };
}

/** Cheap quad facing n. */
export function quad(k, a, b, c, d, nx, ny, nz) {
  const i = k.v(a[0], a[1], a[2], nx, ny, nz, 0, 0);
  k.v(b[0], b[1], b[2], nx, ny, nz, 0.02, 0); k.v(c[0], c[1], c[2], nx, ny, nz, 0.02, 0.06); k.v(d[0], d[1], d[2], nx, ny, nz, 0, 0.06);
  k.q(i, i + 1, i + 2, i + 3);
}
/** Fringe / tassels along a segment. */
export function fringe(k, a, b, dir, n, len = 0.06, w = 0.012) {
  const d = v3.sub(b, a), L = v3.len(d), t = v3.scale(d, 1 / L);
  const nn = v3.norm(v3.cross(t, dir));
  for (let i = 0; i < n; i++) {
    const p = v3.mad(a, t, ((i + 0.5) / n) * L), l = len * (0.85 + k.R() * 0.3);
    const q = v3.mad(v3.mad(p, dir, l), t, (k.R() - 0.5) * 0.02);
    const A = v3.mad(p, t, -w / 2), B = v3.mad(p, t, w / 2), C = v3.mad(q, t, w / 3), D = v3.mad(q, t, -w / 3);
    quad(k, A, B, C, D, nn[0], nn[1], nn[2]); quad(k, A, B, C, D, -nn[0], -nn[1], -nn[2]);
  }
}

/** Hanging cloth, cheaper than Kit.drape. Same conventions. */
export function curtain(k, w, h, o = {}) {
  const folds = o.folds ?? 5, amp = o.amp ?? 0.05, nu = Math.round(folds * (o.res || 4)), nv = o.nv || 8, seed = o.seed ?? k.R() * 20;
  const G = [], Fv = [];
  for (let j = 0; j <= nv; j++) {
    const v = j / nv, g = o.gather ? o.gather(v) : 1, sh = o.shift ? o.shift(v) : 0, a = amp * (0.6 + 0.6 * (1 - v)) * (1 + (1 - g) * 1.2);
    for (let i = 0; i <= nu; i++) {
      const u = i / nu, ph = u * folds * TAU + Math.sin(v * 3 + seed) * 0.6 + seed, f = Math.sin(ph) + 0.35 * Math.sin(ph * 2.3 + seed * 1.7);
      G.push([(u - 0.5) * w * g + sh, v * h + (o.hem ? o.hem(u) * (1 - v) : 0), f * a]); Fv.push(f);
    }
  }
  for (const s of o.both === false ? [1] : [1, -1]) k.surf(nu, nv, (u, v, i, j) => G[j * (nu + 1) + i], {
    face: [0, 0, s], uv: [w, h],
    pen: (u, v) => { const f = Fv[Math.round(v * nv) * (nu + 1) + Math.round(u * nu)]; k.occ(0.62 + 0.38 * saturate(0.5 + 0.5 * f * s)); if (o.sway) k.sway(o.sway * (1 - v) * (1 - v)); },
  });
}

export function tassel(k, x, y, z, s = 1) {
  k.lathe2(x, y - 0.16 * s, z, [[0.03 * s, 0], [0.028 * s, 0.03 * s], [0.014 * s, 0.1 * s], [0.02 * s, 0.12 * s], [0.016 * s, 0.14 * s], [0.004 * s, 0.16 * s]], { seg: 7, crease: 70 });
}

/** Flat art quad in XY facing +z, with optional crop [u0,v0,u1,v1]. */
export function artQuad(k, x0, y0, x1, y1, z, crop = [0, 0, 1, 1], s = 1) {
  const [u0, v0, u1, v1] = crop;
  const a = s > 0 ? u0 : u1, b = s > 0 ? u1 : u0;
  const i = k.vertex(x0, y0, z, 0, 0, s, a, v0);
  k.vertex(x1, y0, z, 0, 0, s, b, v0); k.vertex(x1, y1, z, 0, 0, s, b, v1); k.vertex(x0, y1, z, 0, 0, s, a, v1);
  k.q(i, i + 1, i + 2, i + 3);
}
export function artDisc(k, cx, cy, z, r, seg = 32, sc = 0.5) {
  const c = k.vertex(cx, cy, z, 0, 0, 1, 0.5, 0.5);
  for (let i = 0; i <= seg; i++) { const a = (i / seg) * TAU; k.vertex(cx + Math.cos(a) * r, cy + Math.sin(a) * r, z, 0, 0, 1, 0.5 + Math.cos(a) * sc, 0.5 + Math.sin(a) * sc); }
  for (let i = 0; i < seg; i++) k.t(c, c + 1 + i, c + 2 + i);
}
/** Closed mitred rectangle loop for mouldings. */
export const rectLoop = (x0, y0, x1, y1) => [[(x0 + x1) / 2, y0], [x0, y0], [x0, y1], [x1, y1], [x1, y0]];

/** Cheap nailhead / stud: a little pyramid dome. */
export function stud(k, x, y, z, r, n = [0, 0, 1]) {
  const U = Math.abs(n[1]) > 0.9 ? [1, 0, 0] : v3.norm(v3.cross([0, 1, 0], n)), V = v3.cross(n, U);
  const b = k.vcount;
  k.v(x + n[0] * r * 0.7, y + n[1] * r * 0.7, z + n[2] * r * 0.7, n[0], n[1], n[2], 0, 0);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU + 0.78, c = Math.cos(a), s = Math.sin(a);
    const dx = U[0] * c + V[0] * s, dy = U[1] * c + V[1] * s, dz = U[2] * c + V[2] * s;
    k.v(x + dx * r, y + dy * r, z + dz * r, dx * 0.8 + n[0] * 0.6, dy * 0.8 + n[1] * 0.6, dz * 0.8 + n[2] * 0.6, c * r, s * r);
  }
  for (let i = 0; i < 4; i++) k.t(b, b + 1 + i, b + 1 + ((i + 1) % 4));
}

/** Cylindrical patch around (cx,cz). side 1 outward, -1 inward. */
export function cylPatch(k, cx, cz, r, a0, a1, y0, y1, side = 1, o = {}) {
  const n = o.n || Math.max(2, Math.ceil((Math.abs(a1 - a0) * r) / (o.step || 0.5))), m = o.m || 1;
  const b = k.vcount, saved = o.pen ? k.save() : null;
  for (let j = 0; j <= m; j++) for (let i = 0; i <= n; i++) {
    const a = lerp(a0, a1, i / n), y = lerp(y0, y1, j / m), c = Math.cos(a), s = Math.sin(a);
    const rr = typeof r === 'function' ? r(i / n, j / m) : r;
    if (o.pen) o.pen(i / n, j / m, y);
    k.v(cx + c * rr, y, cz + s * rr, c * side, 0, s * side, (side > 0 ? -a : a) * rr, y);
  }
  for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) { const q = b + j * (n + 1) + i; k.q(q, q + 1, q + n + 2, q + n + 1); }
  if (saved) k.load(saved);
}

/** Moulding around a cylinder. prof [up, out]. side 1 = on the outside. */
export function cylCourse(k, cx, cz, r, y, prof, a0, a1, side = 1, o = {}) {
  const n = o.n || Math.max(3, Math.ceil((Math.abs(a1 - a0) * r) / (o.step || 0.5)));
  const path = []; for (let i = 0; i <= n; i++) { const a = lerp(a0, a1, i / n); path.push([cx + Math.cos(a) * r, y, cz + Math.sin(a) * r]); }
  // travelling with increasing angle: T = (-sin, 0, cos); S = T x up = (-cos, 0, -sin) => inward
  k.courseAlong(path, prof, { side: -side, caps: o.caps });
}
