// Planting for the courtyards: shrubs, topiary, herbs, hedges and small trees.
import { TAU, lerp, sat, hash, lump } from './util.js';
import { M, hasCustom } from './mats.js';

export const G = {
  leaf: [0.1, 0.17, 0.045], leaf2: [0.14, 0.22, 0.055], sage: [0.17, 0.22, 0.14], dark: [0.065, 0.115, 0.04], yew: [0.055, 0.1, 0.04], box: [0.09, 0.15, 0.045],
  lav: [0.26, 0.2, 0.42], gold: [0.7, 0.42, 0.08], rose: [0.55, 0.16, 0.2], white: [0.72, 0.7, 0.62], blue: [0.18, 0.24, 0.5], pink: [0.55, 0.28, 0.36],
};
const set = (g, m, c, k = 1) => g.mat(M(m)).tint(c[0] * k, c[1] * k, c[2] * k);
export const foliage = (g, c, k = 1, m = 'leaf') => set(g, m, c, k);
const nrm = (x, y, z) => { const l = Math.hypot(x, y, z) || 1; return [x / l, y / l, z / l]; };

/** Single leaf blade. */
export function blade(g, p, dir, side, len, wid, droop = 0.3, n0) {
  const m = [p[0] + dir[0] * len * 0.45, p[1] + dir[1] * len * 0.45 + len * 0.1, p[2] + dir[2] * len * 0.45];
  const t = [p[0] + dir[0] * len, p[1] + dir[1] * len - droop * len, p[2] + dir[2] * len];
  const l = [m[0] + side[0] * wid, m[1] + side[1] * wid, m[2] + side[2] * wid], r = [m[0] - side[0] * wid, m[1] - side[1] * wid, m[2] - side[2] * wid];
  const ux = t[0] - p[0], uy = t[1] - p[1], uz = t[2] - p[2], vx = l[0] - r[0], vy = l[1] - r[1], vz = l[2] - r[2];
  let cx = uy * vz - uz * vy, cy = uz * vx - ux * vz, cz = ux * vy - uy * vx;
  const up = cy >= 0;
  if (!up) { cx = -cx; cy = -cy; cz = -cz; }
  const c = nrm(cx, cy, cz), n = n0 || nrm(c[0] * 0.6, c[1] + 0.6, c[2] * 0.6);
  const a0 = g._ao;
  g.ao(a0 * 0.65); const i = g.v(p[0], p[1], p[2], n[0], n[1], n[2], 0, 0); g.ao(a0);
  g.v(r[0], r[1], r[2], n[0], n[1], n[2], -1, 0.45); g.v(t[0], t[1], t[2], n[0], n[1], n[2], 0, 1); g.v(l[0], l[1], l[2], n[0], n[1], n[2], 1, 0.45);
  // (p, r, t): cross(r-p, t-p) = cross(u*0.45 - v/2, u) = -0.5 cross(v,u) = 0.5 cross(u,v)
  if (up) g.qi(i, i + 1, i + 2, i + 3); else g.qi(i, i + 3, i + 2, i + 1);
  if (!hasCustom()) { if (up) g.qi(i, i + 3, i + 2, i + 1); else g.qi(i, i + 1, i + 2, i + 3); }
}

/** Cut-out card of leaves centred at p, roughly facing d, shaded with normal n. */
export function spray(g, p, d, size, n, seed, ao = 1) {
  const a = hash(seed, 3.3) * TAU;
  let tx = -d[2], tz = d[0]; const tl = Math.hypot(tx, tz);
  let T = tl > 0.05 ? [tx / tl, 0, tz / tl] : [1, 0, 0];
  let B = [d[1] * T[2] - d[2] * T[1], d[2] * T[0] - d[0] * T[2], d[0] * T[1] - d[1] * T[0]];
  const ca = Math.cos(a), sa = Math.sin(a), h = size / 2;
  const U = [(T[0] * ca + B[0] * sa) * h, (T[1] * ca + B[1] * sa) * h, (T[2] * ca + B[2] * sa) * h];
  const V = [(B[0] * ca - T[0] * sa) * h, (B[1] * ca - T[1] * sa) * h, (B[2] * ca - T[2] * sa) * h];
  g.user(hash(seed, 9.1) * 20, 0);
  const a0 = g._ao; g.ao(a0 * ao);
  const i = g.v(p[0] - U[0] - V[0], p[1] - U[1] - V[1], p[2] - U[2] - V[2], n[0], n[1], n[2], 0, 0);
  g.v(p[0] + U[0] - V[0], p[1] + U[1] - V[1], p[2] + U[2] - V[2], n[0], n[1], n[2], 1, 0);
  g.v(p[0] + U[0] + V[0], p[1] + U[1] + V[1], p[2] + U[2] + V[2], n[0], n[1], n[2], 1, 1);
  g.v(p[0] - U[0] + V[0], p[1] - U[1] + V[1], p[2] - U[2] + V[2], n[0], n[1], n[2], 0, 1);
  g.qi(i, i + 1, i + 2, i + 3); // cross(U,V) = cross(T,B) = d
  g.ao(a0); g.user(0, 0);
}

/** Foliage mass: a lumpy core dressed with leaf sprays. */
export function mass(g, x, y, z, rx, ry, rz, col, seed, o = {}) {
  const lod = g.lod, cust = hasCustom(), mat = o.mat || 'leaf';
  const dressed = cust && (lod === 0 || (lod === 1 && o.far));
  const k = dressed ? 0.86 : 1;
  set(g, mat, col, dressed ? 0.8 : 1);
  const big = Math.max(rx, ry) > 0.5;
  lump(g, x, y, z, rx * k, ry * k, rz * k, seed, { nu: o.nu || (lod ? (big ? 7 : 5) : big ? 8 : 6), nv: o.nv || (lod ? (lod > 1 ? 2 : 3) : big ? 4 : 3), lo: o.lo ?? -0.5, amp: o.amp ?? 0.14, ao: 0.5 });
  if (lod > 0 && !dressed) { g.tint(1); return; }
  const area = rx * ry + ry * rz + rx * rz;
  const size = (o.size ?? Math.min(0.75, Math.max(0.22, Math.sqrt(area / 3) * 0.75))) * (lod ? 1.4 : 1);
  const n = Math.round((o.n ?? Math.min(40, Math.max(5, Math.round((area * 4.2) / (size * size) * 0.8)))) * (lod ? 0.4 : 1));
  for (let i = 0; i < n; i++) {
    const e = lerp(o.lo ?? -0.4, 1, (i + hash(seed, i, 1)) / n), a = i * 2.39996 + seed, ce = Math.sqrt(Math.max(0, 1 - e * e));
    const d = [Math.cos(a) * ce, e, Math.sin(a) * ce];
    const p = [x + d[0] * rx * 0.9, y + d[1] * ry * 0.9, z + d[2] * rz * 0.9];
    const nn = nrm(d[0], d[1] + 0.45, d[2]);
    const kk = 0.85 + hash(seed, i, 2) * 0.4;
    if (cust) {
      set(g, 'spray', col, kk);
      const f = nrm(d[0] + (hash(seed, i, 3) - 0.5) * 1.3, d[1] + (hash(seed, i, 4) - 0.3) * 1.0, d[2] + (hash(seed, i, 5) - 0.5) * 1.3);
      spray(g, p, f, size * (0.8 + hash(seed, i, 6) * 0.4), nn, seed * 7 + i, lerp(0.6, 1, sat(e + 0.5)));
    } else {
      set(g, mat, col, kk);
      blade(g, p, d, [-Math.sin(a), 0, Math.cos(a)], size * 0.5, size * 0.15, 0.2, nn);
    }
  }
  g.tint(1);
}

export function shrub(g, x, y, z, r, h, seed, col = G.dark) { mass(g, x, y + h * 0.45, z, r, h * 0.58, r, col, seed, { lo: -0.6, mat: 'hedge', amp: 0.1 }); }

/** Loose clump of individual leaves. */
export function clump(g, x, y, z, r, h, col, seed, o = {}) {
  const lod = g.lod;
  set(g, 'leaf', col, lod ? 0.85 : 0.7);
  if (lod >= 1) lump(g, x, y + h * 0.28, z, r * 0.75, h * 0.6, r * 0.75, seed, { nu: 5, nv: 2, lo: -0.3, amp: 0.2 });
  else if (o.core !== false) lump(g, x, y + h * 0.2, z, r * 0.62, h * 0.5, r * 0.62, seed, { nu: 6, nv: 3, lo: -0.3, amp: 0.12 });
  if (lod >= 1) { g.tint(1); return; }
  const n = Math.round((o.n ?? 8 + r * 30) * 1.0);
  for (let i = 0; i < n; i++) {
    const a = hash(seed, i, 1) * TAU, e = hash(seed, i, 2), rr = r * (0.3 + 0.5 * hash(seed, i, 3));
    const ca = Math.cos(a), sa = Math.sin(a), up = 0.3 + e * 0.9;
    const p = [x + ca * rr * 0.6, y + h * (0.15 + e * 0.6), z + sa * rr * 0.6];
    const l = Math.hypot(1, up), len = (o.len ? o.len * Math.max(1, r / 0.28) : r * 0.85) * (0.7 + 0.6 * hash(seed, i, 4));
    set(g, 'bloom', col, 0.8 + hash(seed, i, 5) * 0.5);
    blade(g, p, [ca / l, up / l, sa / l], [-sa, 0, ca], len, len * (o.wid ?? 0.3), o.droop ?? 0.35, nrm(ca * 0.7, 1, sa * 0.7));
  }
  g.tint(1);
}
function bloom(g, x, y, z, s, col, tilt = 0) {
  set(g, 'bloom', col);
  const i = g.v(x, y + s * 0.4, z, 0, 1, 0, 0, 0.2);
  for (let k = 0; k < 4; k++) { const a = (k / 4) * TAU + tilt; g.v(x + Math.sin(a) * s * 1.1, y + Math.cos(a + tilt) * s * 0.3, z + Math.cos(a) * s * 1.1, Math.sin(a) * 0.4, 0.9, Math.cos(a) * 0.4, 0.5, 1); }
  for (let k = 0; k < 4; k++) g.tri(i, i + 1 + k, i + 1 + ((k + 1) % 4));
}
function spike(g, x, y, z, h, lean, a, col, s = 0.025) {
  const tx = x + Math.cos(a) * lean, tz = z + Math.sin(a) * lean;
  const mx = lerp(x, tx, 0.6), mz = lerp(z, tz, 0.6), my = y + h * 0.6;
  set(g, 'bloom', G.sage, 0.8);
  const i = g.v(x - 0.01, y, z, 0, 1, 0, -1, 0); g.v(x + 0.01, y, z + 0.005, 0, 1, 0, 1, 0); g.v(mx, my, mz, 0, 1, 0, 0, 1); g.tri(i, i + 1, i + 2); if (!hasCustom()) g.tri(i, i + 2, i + 1);
  set(g, 'leaf', col, 1.1);
  const ex = tx + (tx - mx) * 0.3, ez = tz + (tz - mz) * 0.3;
  const c = g.v(mx, my, mz, 0, -1, 0);
  for (let k = 0; k < 3; k++) { const b = (k / 3) * TAU + a; g.v(lerp(mx, ex, 0.3) + Math.sin(b) * s * 1.3, my + h * 0.12, lerp(mz, ez, 0.3) + Math.cos(b) * s * 1.3, Math.sin(b), 0.3, Math.cos(b)); }
  g.v(ex, my + h * 0.42, ez, 0, 1, 0);
  for (let k = 0; k < 3; k++) { const p = c + 1 + k, q = c + 1 + ((k + 1) % 3); g.tri(c, q, p); g.tri(p, q, c + 4); }
}

/** Herb planting for one patch of about 0.6 m. */
export function herb(g, kind, x, y, z, seed, s = 1) {
  const R = (i, k) => hash(seed, i, k);
  switch (kind) {
    case 'lavender':
      clump(g, x, y, z, 0.28 * s, 0.3 * s, G.sage, seed, { n: 10, wid: 0.15, len: 0.25 });
      if (g.lod === 0) for (let i = 0; i < 8; i++) { const a = R(i, 1) * TAU, r = R(i, 2) * 0.2 * s; spike(g, x + Math.cos(a) * r, y + 0.1, z + Math.sin(a) * r, (0.4 + R(i, 3) * 0.2) * s, 0.12, a, G.lav, 0.025); }
      else { set(g, 'leaf', G.lav, 0.8); lump(g, x, y + 0.4 * s, z, 0.2 * s, 0.1, 0.2 * s, seed, { nu: 5, nv: 2, lo: -0.2 }); }
      break;
    case 'cabbage':
      set(g, 'leaf', [0.2, 0.28, 0.15]); lump(g, x, y + 0.13 * s, z, 0.15 * s, 0.14 * s, 0.15 * s, seed, { nu: g.L(6, 5, 4), nv: g.L(3, 2, 2), amp: 0.08, lo: -0.5 });
      if (g.lod === 0) for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU + R(i, 1); set(g, 'bloom', [0.13, 0.21, 0.12], 0.8 + R(i, 2) * 0.4); blade(g, [x + Math.cos(a) * 0.08, y + 0.04, z + Math.sin(a) * 0.08], [Math.cos(a) * 0.8, 0.6, Math.sin(a) * 0.8], [-Math.sin(a), 0, Math.cos(a)], 0.3 * s, 0.14 * s, 0.5); }
      break;
    case 'marigold': case 'daisy': case 'poppy': {
      const c = kind === 'marigold' ? G.gold : kind === 'daisy' ? G.white : G.rose;
      clump(g, x, y, z, 0.27 * s, 0.3 * s, G.leaf, seed, { n: 10 });
      if (g.lod === 0) for (let i = 0; i < 7; i++) { const a = R(i, 1) * TAU, r = R(i, 2) * 0.24 * s; bloom(g, x + Math.cos(a) * r, y + (0.3 + R(i, 3) * 0.12) * s, z + Math.sin(a) * r, 0.05, c, i); }
      else { set(g, 'leaf', c, 0.6); lump(g, x, y + 0.3 * s, z, 0.16 * s, 0.06, 0.16 * s, seed, { nu: 5, nv: 2, lo: 0 }); }
      break;
    }
    case 'foxglove':
      clump(g, x, y, z, 0.26 * s, 0.25 * s, G.leaf2, seed, { n: 9, wid: 0.35 });
      if (g.lod < 2) for (let i = 0; i < (g.lod ? 1 : 2); i++) {
        const a = R(i, 1) * TAU, bx = x + Math.cos(a) * 0.1, bz = z + Math.sin(a) * 0.1, hh = (0.75 + R(i, 2) * 0.3) * s, c = i % 2 ? [0.62, 0.55, 0.55] : [0.48, 0.2, 0.32];
        if (g.lod) { spike(g, bx, y, bz, hh, 0.06, a, c, 0.04); continue; }
        set(g, 'bloom', G.leaf, 0.8);
        const v = g.v(bx - 0.012, y, bz, 0, 1, 0, -1, 0); g.v(bx + 0.012, y, bz + 0.006, 0, 1, 0, 1, 0); g.v(bx, y + hh, bz, 0, 1, 0, 0, 1); g.tri(v, v + 1, v + 2); if (!hasCustom()) g.tri(v, v + 2, v + 1);
        for (let k = 0; k < 9; k++) { // bells spiralling up the spike
          const f = k / 9, b = a + k * 2.4, yy = y + hh * (0.45 + f * 0.52), r = 0.045 * (1 - f * 0.6) * s, cx = bx + Math.cos(b) * r * 0.7, cz = bz + Math.sin(b) * r * 0.7;
          set(g, 'bloom', c, 0.8 + R(k, i + 7) * 0.35);
          const q = g.v(bx, yy + r, bz, Math.cos(b) * 0.5, 0.85, Math.sin(b) * 0.5, 0, 0.3);
          for (let j = 0; j < 3; j++) { const e = b + j * 2.094; g.v(cx + Math.cos(e) * r, yy - r * 0.8, cz + Math.sin(e) * r, Math.cos(e) * 0.7, 0.7, Math.sin(e) * 0.7, 0.5, 1); }
          for (let j = 0; j < 3; j++) g.tri(q, q + 1 + ((j + 1) % 3), q + 1 + j);
        }
      }
      break;
    case 'rosemary':
      clump(g, x, y, z, 0.26 * s, 0.55 * s, [0.1, 0.16, 0.09], seed, { n: 14, wid: 0.14, len: 0.28, droop: 0.05 });
      break;
    case 'fern':
      if (g.lod) { clump(g, x, y, z, 0.3 * s, 0.35 * s, G.leaf, seed); break; }
      for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU + R(i, 1) * 0.5; set(g, 'bloom', G.leaf2, 0.7 + R(i, 2) * 0.4); blade(g, [x, y + 0.02, z], [Math.cos(a) * 0.6, 0.8, Math.sin(a) * 0.6], [-Math.sin(a), 0, Math.cos(a)], (0.45 + R(i, 3) * 0.2) * s, 0.08, 0.6); }
      break;
    case 'grass':
      if (g.lod) { clump(g, x, y, z, 0.25 * s, 0.5 * s, G.sage, seed); break; }
      for (let i = 0; i < 16; i++) { const a = R(i, 1) * TAU, r = R(i, 4) * 0.12; set(g, 'bloom', i % 3 ? [0.16, 0.2, 0.07] : [0.28, 0.25, 0.12], 0.7 + R(i, 2) * 0.5); blade(g, [x + Math.cos(a) * r, y, z + Math.sin(a) * r], [Math.cos(a) * 0.35, 0.94, Math.sin(a) * 0.35], [-Math.sin(a), 0, Math.cos(a)], (0.45 + R(i, 3) * 0.35) * s, 0.025, 0.25); }
      break;
    case 'rose':
      mass(g, x, y + 0.35 * s, z, 0.38 * s, 0.36 * s, 0.38 * s, G.leaf, seed, { n: 10 });
      if (g.lod === 0) for (let i = 0; i < 7; i++) { const a = R(i, 1) * TAU, e = R(i, 2) * 1.3; bloom(g, x + Math.cos(a) * Math.cos(e) * 0.42 * s, y + (0.38 + Math.sin(e) * 0.38) * s, z + Math.sin(a) * Math.cos(e) * 0.42 * s, 0.06, i % 3 ? G.rose : G.pink, i); }
      break;
    default: clump(g, x, y, z, 0.28 * s, 0.36 * s, R(0, 9) < 0.5 ? G.leaf : G.sage, seed, { n: 12 });
  }
  g.tint(1);
}
export const HERBS = ['lavender', 'cabbage', 'marigold', 'rosemary', 'foxglove', 'sage', 'daisy', 'fern', 'poppy', 'grass', 'rose'];

/** Clipped yew: a soft flame shape with an uneven outline. */
export function topiary(g, x, y, z, h, seed, col = G.yew, wk = 1) {
  const lod = g.lod, cust = hasCustom() && lod < 2;
  const R0 = 0.3 * h * wk;
  const rad = (v) => R0 * Math.pow(Math.sin(Math.min(1, v * 0.82 + 0.18) * Math.PI), 0.75) * (1 - v * 0.45);
  const n = g.L(9, 7, 5), rows = g.L(6, 4, 3), k = cust ? 0.92 : 1;
  set(g, 'hedge', col, 1.1);
  g.grid(n, rows, (u, v, i, j) => { const a = u * TAU, r = j === rows ? 0.02 : rad(v) * k * (1 + (hash(i % n, j, seed) - 0.5) * 0.14); return [x + Math.sin(a) * r, y + v * h, z + Math.cos(a) * r]; }, { wrapU: true, onV: (q, u, v) => q.ao(lerp(0.7, 1, v)) });
  g.ao(1);
  if (cust) {
    const cnt = Math.round((10 + h * 11) * (lod ? 0.45 : 1)), size = Math.min(0.5, 0.18 + h * 0.09) * (lod ? 1.4 : 1);
    for (let i = 0; i < cnt; i++) {
      const v = 0.04 + ((i + hash(seed, i, 1)) / cnt) * 0.85, a = i * 2.39996 + seed, r = rad(v) * 0.95, ca = Math.cos(a), sa = Math.sin(a);
      set(g, 'spray', col, 1.15 + hash(seed, i, 3) * 0.5);
      spray(g, [x + sa * r, y + v * h, z + ca * r], nrm(sa + (hash(seed, i, 4) - 0.5) * 0.8, 0.4 + hash(seed, i, 5) * 0.4, ca + (hash(seed, i, 6) - 0.5) * 0.8), size * (1 - v * 0.5), nrm(sa, 0.8, ca), seed + i * 1.7, lerp(0.75, 1, v));
    }
  }
  g.tint(1);
}

/** Clipped hedge along a world polyline. */
export function hedge(g, P, y, h = 0.5, w = 0.45, o = {}) {
  const col = o.col || G.box, lod = g.lod, closed = !!o.close;
  const Q = closed ? [...P, P[0]] : P;
  const prof = lod ? [[-w / 2, -0.05], [-w / 2, h * 0.9], [w / 2, h * 0.9], [w / 2, -0.05]] : [[-w / 2, -0.05], [-w / 2, h * 0.82], [-w * 0.36, h], [w * 0.36, h], [w / 2, h * 0.82], [w / 2, -0.05]];
  for (let s = 0; s < Q.length - 1; s++) {
    const a = Q[s], b = Q[s + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 0.2) continue;
    const dx = (b[0] - a[0]) / L, dz = (b[1] - a[1]) / L, nx = -dz, nz = dx, e = w * 0.4;
    const n = lod ? 1 : Math.max(1, Math.round(L / 1.3));
    set(g, 'hedge', col, 1);
    g.grid(prof.length - 1, n, (u, v, i, j) => {
      const t = lerp(-e, L + e, v), pr = prof[i], wob = lod ? 0 : (hash(a[0] + j, a[1], i) - 0.5) * 0.05;
      return [a[0] + dx * t + nx * pr[0], y + pr[1] + (i ? wob : 0), a[1] + dz * t + nz * pr[0]];
    }, { onV: (q, u, v, p) => q.ao(lerp(0.55, 1, sat((p[1] - y) / h))) });
    g.ao(1);
    for (const [t, sg] of [[-e, -1], [L + e, 1]]) {
      const pts = prof.map((pr) => [a[0] + dx * t + nx * pr[0], y + pr[1], a[1] + dz * t + nz * pr[0]]);
      g.poly(sg < 0 ? pts.reverse() : pts);
    }
    if (lod === 0 && hasCustom() && o.sprays !== false) {
      const cnt = Math.round(L * 1.6);
      for (let i = 0; i < cnt; i++) {
        const t = ((i + 0.5) / cnt) * L, sd = i % 2 ? 1 : -1, r = hash(a[0], a[1], i);
        set(g, 'spray', col, 0.9 + r * 0.4);
        const off = sd * w * (0.36 + r * 0.12);
        spray(g, [a[0] + dx * t + nx * off, y + h * (0.55 + r * 0.45), a[1] + dz * t + nz * off], nrm(nx * sd, 0.8, nz * sd), Math.min(0.5, h * 0.8), nrm(nx * sd * 0.6, 1, nz * sd * 0.6), a[0] + i);
      }
    }
  }
  g.reset();
}

/** Small courtyard tree with a few boughs and clustered canopy. */
export function tree(g, h, seed, col = G.leaf2, blossom) {
  const lod = g.lod, R = (i, k) => hash(seed, i, k);
  const th = h * 0.42, lean = [(R(0, 1) - 0.5) * 0.5, (R(0, 2) - 0.5) * 0.5];
  g.mat('timber').tint(0.8, 0.75, 0.7);
  const top = [lean[0], th, lean[1]];
  g.tube([[0, -0.2, 0], [lean[0] * 0.3, th * 0.5, lean[1] * 0.2], top, [lean[0] * 1.2, h * 0.7, lean[1]]], (t) => lerp(h * 0.035, h * 0.01, t), g.L(7, 5, 4));
  const nb = 5, tips = [[lean[0] * 1.2, h * 0.82, lean[1], h * 0.2]];
  for (let i = 0; i < nb; i++) {
    const a = (i / nb) * TAU + R(i, 3), d = h * (0.17 + R(i, 4) * 0.08), yy = h * (0.6 + R(i, 5) * 0.14);
    const tip = [lean[0] + Math.cos(a) * d, yy, lean[1] + Math.sin(a) * d];
    if (lod < 2) g.tube([[lean[0], th * 0.9, lean[1]], [lerp(lean[0], tip[0], 0.5), lerp(th, yy, 0.65), lerp(lean[1], tip[2], 0.5)], tip], (t) => lerp(h * 0.016, h * 0.005, t), g.L(5, 3));
    tips.push([...tip, h * (0.15 + R(i, 6) * 0.05)]);
  }
  g.tint(1);
  tips.forEach(([x, y, z, r], i) => {
    mass(g, x, y, z, r * 1.15, r * 0.85, r * 1.15, col.map((c) => c * (0.85 + R(i, 8) * 0.3)), seed + i * 3, { lo: -0.8, amp: 0.2, n: 18, size: r * 0.95, far: true });
    if (blossom && lod === 0) for (let k = 0; k < 7; k++) { const a = R(k, i + 20) * TAU, e = R(k, i + 40) * 1.6 - 0.3; bloom(g, x + Math.cos(a) * Math.cos(e) * r * 1.25, y + Math.sin(e) * r, z + Math.sin(a) * Math.cos(e) * r * 1.25, 0.07, blossom, k); }
  });
  g.tint(1);
}
