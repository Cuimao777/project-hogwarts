// Hufflepuff common room: foliage, cacti, pots and hanging planters.
import { v3, lerp, clamp, smoothstep, PI, TAU, T, mulc, limb, spline, C } from './huf_util.js';

const green = (R, lo = 0.72) => { const v = R.range(lo, 1); return [Math.min(1, v * R.range(0.85, 1.12)), v, v * R.range(0.7, 0.95)]; };

function basisOf(d, upHint = [0, 1, 0]) {
  let s = v3.cross(d, upHint); if (v3.len(s) < 0.02) s = v3.cross(d, [1, 0, 0]);
  s = v3.norm(s); return [s, v3.cross(s, d)];
}

/** Cheap folded leaf. rows = segments along the length. */
export function leaf(k, p, dir, len, wid, o = {}) {
  const d = v3.norm(dir);
  let [s, up] = basisOf(d, o.up || [0, 1, 0]);
  if (o.roll) { const c = Math.cos(o.roll), sn = Math.sin(o.roll); const s2 = v3.add(v3.scale(s, c), v3.scale(up, sn)); up = v3.add(v3.scale(up, c), v3.scale(s, -sn)); s = s2; }
  const rows = o.rows || 3, droop = o.droop ?? 0.25, fold = o.fold ?? 0.25, col = o.c || [1, 1, 1], sw = o.sway ?? 0.2, sw0 = o.sw0 || 0, ao = o.ao ?? 0.6;
  const shape = o.shape || 0;
  const base = k.vcount;
  k.c(col[0], col[1], col[2]);
  for (let i = 0; i <= rows; i++) {
    const t = i / rows;
    let w;
    if (shape === 1) w = t < 0.15 ? 0.6 + t * 2.6 : 1 - t * t * 0.95; // strap
    else if (shape === 2) w = Math.pow(Math.sin(Math.min(1, 0.12 + t * 0.88) * PI), 0.7) * (1.15 - t * 0.5); // heart
    else w = Math.pow(Math.sin(Math.min(1, 0.04 + t * 0.96) * PI), 0.75);
    if (i === rows) w = 0.02;
    w *= wid * 0.5;
    const bend = -droop * len * t * t + (o.lift || 0) * len * Math.sin(t * PI);
    const cx = p[0] + d[0] * len * t + up[0] * bend, cy = p[1] + d[1] * len * t + up[1] * bend, cz = p[2] + d[2] * len * t + up[2] * bend;
    const sl = 2 * droop * t, nl = Math.hypot(1, sl);
    const nx = (up[0] + d[0] * sl) / nl, ny = (up[1] + d[1] * sl) / nl, nz = (up[2] + d[2] * sl) / nl;
    k.extra(lerp(ao, 1, t), sw0 + sw * t, 0, 0);
    const f = w * fold;
    for (let j = -1; j <= 1; j++) {
      const e = j ? f : 0, q = -j * 0.35;
      k.user(j, t * 0.8 + (o.v || 0));
      k.v(cx + s[0] * w * j + up[0] * e, cy + s[1] * w * j + up[1] * e, cz + s[2] * w * j + up[2] * e, nx + s[0] * q, ny + s[1] * q, nz + s[2] * q, j * w, t * len);
    }
  }
  for (let i = 0; i < rows; i++) { const a = base + i * 3; k.q(a, a + 1, a + 4, a + 3); k.q(a + 1, a + 2, a + 5, a + 4); }
}

/** Three-lobed ivy leaf, 6 triangles. */
const IVY = [[0, 0], [-0.42, 0.08], [-0.55, 0.42], [-0.24, 0.5], [0, 1], [0.24, 0.5], [0.55, 0.42], [0.42, 0.08]];
export function ivyLeaf(k, p, dir, nrm, size, col, sw = 0, ao = 1) {
  const n = v3.norm(nrm); let d = v3.mad(dir, n, -v3.dot(dir, n)); d = v3.norm(d); const s = v3.cross(d, n);
  k.c(col[0], col[1], col[2]); k.extra(ao, sw, 0, 0);
  k.user(0, 0.4);
  const c = k.v(p[0] + d[0] * size * 0.38 - n[0] * size * 0.06, p[1] + d[1] * size * 0.38 - n[1] * size * 0.06, p[2] + d[2] * size * 0.38 - n[2] * size * 0.06, n[0], n[1], n[2], 0, 0.04);
  const b = k.vcount;
  for (const [x, y] of IVY) {
    k.user(x === 0 ? 0.2 : x * 1.6, 0.3 + y * 0.6);
    const X = x * size, Y = y * size, Z = Math.abs(x) * size * 0.12;
    k.v(p[0] + s[0] * X + d[0] * Y + n[0] * Z, p[1] + s[1] * X + d[1] * Y + n[1] * Z, p[2] + s[2] * X + d[2] * Y + n[2] * Z, n[0] - s[0] * x * 0.4, n[1] - s[1] * x * 0.4, n[2] - s[2] * x * 0.4, X, Y);
  }
  for (let i = 0; i < 8; i++) k.t(c, b + i, b + ((i + 1) % 8));
}

/** Simple 2-triangle leaflet. */
function pinna(k, p, d, s, up, len, wid, t0, sw) {
  const b = k.vcount, mx = p[0] + d[0] * len * 0.4, my = p[1] + d[1] * len * 0.4, mz = p[2] + d[2] * len * 0.4;
  k.user(0, t0 * 0.7); k.v(p[0], p[1], p[2], up[0], up[1], up[2], 0, 0);
  k.user(0.6, t0 * 0.7 + 0.15);
  k.v(mx + s[0] * wid, my + s[1] * wid, mz + s[2] * wid, up[0], up[1], up[2], wid, len * 0.4);
  k.v(mx - s[0] * wid, my - s[1] * wid, mz - s[2] * wid, up[0], up[1], up[2], -wid, len * 0.4);
  k.user(0.1, t0 * 0.7 + 0.3);
  k.v(p[0] + d[0] * len - up[0] * len * 0.15, p[1] + d[1] * len - up[1] * len * 0.15, p[2] + d[2] * len - up[2] * len * 0.15, up[0], up[1], up[2], 0, len);
  k.t(b, b + 1, b + 3); k.t(b, b + 3, b + 2);
}

/** Thin 3-sided stem without caps. */
export function stem(k, pts, r0, r1 = r0, o = {}) {
  const n = pts.length, b = k.vcount;
  let [s] = basisOf(v3.norm(v3.sub(pts[n - 1], pts[0])));
  for (let i = 0; i < n; i++) {
    const t = v3.norm(v3.sub(pts[Math.min(n - 1, i + 1)], pts[Math.max(0, i - 1)]));
    const u = v3.norm(v3.cross(t, s)), w = v3.cross(u, t), f = i / (n - 1), r = lerp(r0, r1, f);
    if (o.sway) k.extra(0.8, (o.sw0 || 0) + o.sway * f, 0, 0);
    for (let j = 0; j < 3; j++) {
      const a = j * 2.094, c = Math.cos(a), q = Math.sin(a), nx = u[0] * c + w[0] * q, ny = u[1] * c + w[1] * q, nz = u[2] * c + w[2] * q;
      k.v(pts[i][0] + nx * r, pts[i][1] + ny * r, pts[i][2] + nz * r, nx, ny, nz, j * 0.01, f);
    }
  }
  for (let i = 0; i < n - 1; i++) for (let j = 0; j < 3; j++) { const a = b + i * 3 + j, c = b + i * 3 + ((j + 1) % 3); k.q(a, c, c + 3, a + 3); }
}

// ------------------------------------------------------------------ pots
/** Returns soil height. kind: terra | glaze | copper | wicker | urn */
export function pot(k, r, kind = 'terra', o = {}) {
  const h = r * (o.hk || (kind === 'urn' ? 1.5 : kind === 'wicker' ? 1.2 : 1.05)), seg = o.seg || (r > 0.15 ? 16 : 10);
  const ao = (i, t) => k.occ(0.65 + 0.35 * smoothstep(0, 0.5, t));
  if (kind === 'terra') {
    k.m('terracotta', o.tint || 1);
    k.lathe2(0, 0, 0, [[r * 0.66, 0], [r * 0.7, h * 0.04], [r * 0.92, h * 0.78], [r * 1.04, h * 0.8], [r * 1.06, h * 0.97], [r * 1.02, h], [r * 0.93, h], [r * 0.9, h * 0.86]], { seg, crease: 50, pen: ao });
  } else if (kind === 'glaze') {
    k.m('huf_glaze', T(o.color || C.mustard));
    k.lathe2(0, 0, 0, [[r * 0.6, 0], [r * 0.64, h * 0.06], [r * 0.92, h * 0.3], [r * 1.04, h * 0.6], [r * 0.98, h * 0.9], [r * 1.03, h], [r * 0.92, h], [r * 0.9, h * 0.86]], { seg, crease: 70, pen: ao });
    if (o.band) { k.m('huf_glaze', T(o.band)); k.lathe2(0, 0, 0, [[r * 1.045, h * 0.56], [r * 1.035, h * 0.7]], { seg }); }
  } else if (kind === 'copper') {
    k.m('huf_copper');
    k.lathe2(0, 0, 0, [[r * 0.7, 0], [r * 0.74, h * 0.05], [r * 0.68, h * 0.1], [r * 0.95, h * 0.4], [r, h * 0.7], [r * 0.94, h * 0.9], [r * 1.06, h * 0.97], [r * 1.04, h * 1.02], [r * 0.92, h], [r * 0.9, h * 0.86]], { seg, crease: 70, pen: ao });
    if (r > 0.14) for (const s of [-1, 1]) k.tf(s * r * 1.02, h * 0.72, 0, [0, 0, PI / 2], () => k.torus(0, 0, 0, r * 0.16, r * 0.03, 10, 4));
  } else if (kind === 'wicker') {
    k.m('wicker', o.tint || 1);
    k.lathe2(0, 0, 0, [[r * 0.8, 0], [r * 0.86, h * 0.05], [r, h * 0.95], [r * 1.05, h], [r * 0.95, h * 1.02], [r * 0.92, h * 0.86]], { seg, crease: 70, pen: ao });
    k.m('wicker', 0.8); k.torus(0, h, 0, r * 1.0, r * 0.06, seg, 4);
  } else if (kind === 'urn') {
    k.m(o.mat || 'huf_copper', o.color ? T(o.color) : 1);
    k.lathe2(0, 0, 0, [[r * 0.55, 0], [r * 0.58, h * 0.05], [r * 0.3, h * 0.14], [r * 0.28, h * 0.24], [r * 0.7, h * 0.4], [r * 0.98, h * 0.65], [r * 0.95, h * 0.88], [r * 1.08, h * 0.98], [r * 1.02, h * 1.02], [r * 0.9, h * 0.9]], { seg, crease: 70, pen: ao });
  }
  k.m('soil'); k.disc(0, h * 0.88, 0, r * 0.92, seg > 12 ? 12 : 8);
  return h * 0.88;
}

// ------------------------------------------------------------------ ferns
export function frond(k, p, a, L, rise, droop, o = {}) {
  const R = k.R, c = Math.cos(a), s = Math.sin(a), n = o.n || 11, col = o.c || green(R);
  const curl = R.range(-0.25, 0.25);
  const P = (t) => { const out = L * t * (o.reach || 0.85), side = curl * L * t * t; return [p[0] + c * out - s * side, p[1] + L * (rise * t - droop * t * t), p[2] + s * out + c * side]; };
  k.c(col[0] * 0.8, col[1] * 0.8, col[2] * 0.7);
  k.extra(0.8, 0.1, 0, 0); k.user(0.5, 0.2);
  stem(k, [0, 0.25, 0.5, 0.75, 1].map(P), L * 0.012, L * 0.003, { sway: 0.25 });
  k.c(col[0], col[1], col[2]);
  const W = (o.w || 0.2) * L;
  for (let i = 0; i < n; i++) {
    const t = 0.12 + (0.86 * i) / n, q = P(t), q2 = P(t + 0.04), d = v3.norm(v3.sub(q2, q));
    const [sd, up] = basisOf(d);
    const ll = W * Math.pow(Math.sin(Math.min(1, t * 0.92 + 0.1) * PI), 0.8) + L * 0.02;
    k.extra(lerp(0.55, 1, t), 0.25 * t, 0, 0);
    for (const e of [-1, 1]) {
      const dir = v3.norm([sd[0] * e + d[0] * 0.55 + up[0] * 0.15, sd[1] * e + d[1] * 0.55 + up[1] * 0.15, sd[2] * e + d[2] * 0.55 + up[2] * 0.15]);
      pinna(k, q, dir, d, up, ll, (L / n) * 0.62, t, 0);
    }
  }
}
export function fern(k, y, L = 0.6, o = {}) {
  const R = k.R, n = o.n || 16;
  k.m(o.mat || 'huf_leaf');
  for (let i = 0; i < n; i++) {
    const inner = i / n, a = i * 2.4 + R() * 0.4;
    const rise = lerp(0.55, 1.5, inner) * (o.rise || 1) + R.range(-0.1, 0.1);
    frond(k, [Math.cos(a) * 0.03 * L, y - 0.01, Math.sin(a) * 0.03 * L], a, L * R.range(0.8, 1.1) * lerp(1.05, 0.8, inner), rise, lerp(0.75, 0.55, inner) * (o.droop || 1), { n: o.pin || 11, reach: lerp(0.95, 0.6, inner) });
  }
  k.pen();
}

// ------------------------------------------------------------------ broad leaves
export function broadleaf(k, y, H = 0.9, o = {}) {
  const R = k.R, n = o.n || 14;
  for (let i = 0; i < n; i++) {
    const f = i / n, a = i * 2.4 + R() * 0.5, c = Math.cos(a), s = Math.sin(a);
    const h = H * lerp(0.3, 0.95, f) * R.range(0.85, 1.1), out = H * lerp(0.36, 0.1, f);
    const e = [c * out, y + h, s * out];
    k.m('huf_succ', [0.13, 0.2, 0.06]); k.user(0.5, 0);
    stem(k, [[c * 0.02, y, s * 0.02], [c * out * 0.2, y + h * 0.5, s * out * 0.2], [c * out * 0.55, y + h * 0.88, s * out * 0.55], e], 0.011 * H, 0.006 * H);
    k.m('huf_leaf');
    const L = H * R.range(0.34, 0.44) * (o.ls || 1);
    leaf(k, e, [c, lerp(0.15, 0.9, f) + R.range(-0.15, 0.15), s], L, L * (o.wk || 0.55), { rows: 7, shape: 2, droop: 0.55, lift: 0.06, fold: 0.22, c: green(R), sway: 0.25, roll: R.range(-0.3, 0.3) });
  }
  k.pen();
}
export function strapPlant(k, y, H = 0.8, o = {}) {
  const R = k.R, n = o.n || 18;
  k.m('huf_leaf');
  for (let i = 0; i < n; i++) {
    const f = i / n, a = i * 2.4 + R() * 0.3, c = Math.cos(a), s = Math.sin(a), sp = lerp(0.75, 0.15, f);
    leaf(k, [c * 0.04, y - 0.01, s * 0.04], [c * sp, 1, s * sp], H * R.range(0.75, 1.1), H * (o.wk || 0.09), { rows: 5, shape: 1, droop: lerp(0.55, 0.15, f) * (o.droop || 1), c: green(R), sway: 0.3, fold: 0.4 });
  }
  k.pen();
}
/** Small leafy tree (lemon / ficus). */
export function tree(k, y, H = 1.7, o = {}) {
  const R = k.R;
  k.m('huf_root'); k.user(0, 0);
  const top = [0.05, y + H * 0.62, 0.02];
  limb(k, [[0, y - 0.02, 0, 0.045], [-0.04, y + H * 0.2, 0.02, 0.036], [0.03, y + H * 0.42, -0.02, 0.03], [...top, 0.02]], { seg: 7, sub: 3 });
  const clusters = [];
  for (let i = 0; i < 7; i++) {
    const a = i * 2.4, f = i / 6, out = i === 6 ? 0.05 : R.range(0.28, 0.42) * H * 0.6;
    const c = [Math.cos(a) * out, y + H * (0.62 + f * 0.33), Math.sin(a) * out];
    const st = [0.02, y + H * (0.42 + f * 0.18), 0];
    k.m('huf_root'); limb(k, [[...st, 0.018], [c[0] * 0.5, lerp(st[1], c[1], 0.6), c[2] * 0.5, 0.012], [...c, 0.005]], { seg: 4, sub: 2 });
    clusters.push(c);
  }
  k.m('huf_ivy');
  for (const c of clusters) for (let j = 0; j < 46; j++) {
    const d = v3.norm([R() - 0.5, R() - 0.4, R() - 0.5]), rr = R.range(0.08, 0.26);
    const p = [c[0] + d[0] * rr, c[1] + d[1] * rr * 0.8, c[2] + d[2] * rr];
    leaf(k, p, [d[0], d[1] * 0.5 - 0.1, d[2]], R.range(0.12, 0.17), 0.075, { rows: 2, c: green(R, 0.75), ao: rr < 0.15 ? 0.5 : 0.8, sway: 0.2, roll: R.range(-0.6, 0.6) });
  }
  k.pen();
  if (o.fruit) { k.m('gloss', T(o.fruit)); for (let i = 0; i < 9; i++) { const c = clusters[i % 6], a = R() * TAU; k.ell(c[0] + Math.cos(a) * 0.2, c[1] - 0.12 - R() * 0.06, c[2] + Math.sin(a) * 0.2, 0.035, 0.045, 0.035, 7); } }
}

// ------------------------------------------------------------------ flowers
export function bloom(k, p, nrm, r, col, o = {}) {
  const n = v3.norm(nrm), [s, u] = basisOf(n, Math.abs(n[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0]), np = o.n || 7, cup = o.cup ?? 0.25;
  k.m('huf_petal', col); k.extra(1, o.sway || 0, 0, 0);
  const b = k.vcount; k.user(0.3, 0);
  k.v(p[0], p[1], p[2], n[0], n[1], n[2], 0, 0);
  for (let i = 0; i < np; i++) {
    const a = (i / np) * TAU;
    for (const [da, rr] of [[-0.3, 0.7], [0, 1], [0.3, 0.7]]) {
      const q = a + (da * TAU) / np * 1.4, c = Math.cos(q) * r * rr, d = Math.sin(q) * r * rr, h = cup * r * rr;
      k.user(0.3, rr);
      k.v(p[0] + s[0] * c + u[0] * d + n[0] * h, p[1] + s[1] * c + u[1] * d + n[1] * h, p[2] + s[2] * c + u[2] * d + n[2] * h, n[0], n[1], n[2], c, d);
    }
    const j = b + 1 + i * 3; k.t(b, j, j + 1); k.t(b, j + 1, j + 2);
  }
  k.m('matte', o.mid || [0.35, 0.18, 0.03]);
  const m = r * (o.mr || 0.3), c0 = k.v(p[0] + n[0] * m * 0.6, p[1] + n[1] * m * 0.6, p[2] + n[2] * m * 0.6, n[0], n[1], n[2], 0, 0);
  for (let i = 0; i < 6; i++) { const q = (i / 6) * TAU, c = Math.cos(q) * m, d = Math.sin(q) * m; k.v(p[0] + s[0] * c + u[0] * d, p[1] + s[1] * c + u[1] * d, p[2] + s[2] * c + u[2] * d, n[0], n[1], n[2], 0, 0); }
  for (let i = 0; i < 6; i++) k.t(c0, c0 + 1 + i, c0 + 1 + ((i + 1) % 6));
}
export function flowers(k, y, H = 0.35, col = '#d8a830', o = {}) {
  const R = k.R, fc = T(col), n = o.n || 9, sp = o.spread || H * 0.45;
  k.m('huf_leaf');
  for (let i = 0; i < 16; i++) { const a = i * 2.4; leaf(k, [0, y, 0], [Math.cos(a), R.range(0.5, 1.5), Math.sin(a)], H * R.range(0.5, 0.75), H * 0.2, { rows: 3, c: green(R), droop: 0.4 }); }
  for (let i = 0; i < n; i++) {
    const a = i * 2.4 + R(), d = sp * Math.sqrt((i + 0.5) / n), p = [Math.cos(a) * d, y + H * R.range(0.75, 1.1) - d * 0.3, Math.sin(a) * d];
    k.m('huf_succ', [0.14, 0.22, 0.06]); stem(k, [[0, y, 0], [p[0] * 0.5, y + (p[1] - y) * 0.6, p[2] * 0.5], p], 0.004, 0.003, { sway: 0.3 });
    bloom(k, p, [p[0] * 2, H, p[2] * 2], o.r || H * 0.13, mulc(fc, R.range(0.85, 1)), { sway: 0.3, n: o.petals || 7, mid: o.mid });
  }
  k.pen();
}
/** Sunflowers in a jug (no pot). */
export function bouquet(k, y, H = 0.5, o = {}) {
  const R = k.R, n = o.n || 7;
  for (let i = 0; i < n; i++) {
    const a = i * 2.4, d = i ? R.range(0.1, 0.2) * H * 2 : 0.02, p = [Math.cos(a) * d, y + H * R.range(0.7, 1.05), Math.sin(a) * d];
    k.m('huf_succ', [0.14, 0.2, 0.06]); stem(k, [[0, y - 0.05, 0], [p[0] * 0.4, y + H * 0.5, p[2] * 0.4], p], 0.007, 0.005);
    k.m('huf_leaf'); leaf(k, [p[0] * 0.4, y + H * 0.45, p[2] * 0.4], [Math.cos(a + 0.5), 0.3, Math.sin(a + 0.5)], 0.14, 0.09, { rows: 3, c: green(R), sway: 0 });
    bloom(k, p, [Math.cos(a), 0.8, Math.sin(a)], o.r || 0.075, T(o.col || '#d8a020'), { n: 12, cup: 0.1, mid: [0.08, 0.04, 0.015], mr: 0.45 });
  }
  k.pen();
}

// ------------------------------------------------------------------ cacti & succulents
function ribbed(k, x, y, z, r, h, ribs = 8, o = {}) {
  const prof = o.ball ? [[r * 0.6, 0], [r * 0.92, h * 0.2], [r, h * 0.45], [r * 0.9, h * 0.72], [r * 0.6, h * 0.92], [r * 0.2, h], [0, h * 0.97]]
    : [[r * 0.85, 0], [r, h * 0.15], [r * 1.02, h * 0.5], [r * 0.95, h - r], [r * 0.75, h - r * 0.4], [r * 0.4, h - r * 0.08], [0, h]];
  k.lathe2(x, y, z, prof, { seg: ribs * 2, fixed: true, crease: 80, mod: (a) => 1 + 0.13 * Math.cos(a * ribs), pen: (i, t, a, m) => k.occ((m > 1 ? 1 : 0.62) * lerp(0.7, 1, Math.min(1, t * 3))) });
}
function spines(k, x, y, z, r, h, ribs, rows, ball) {
  k.m('matte', [0.75, 0.68, 0.5]);
  for (let i = 0; i < ribs; i++) for (let j = 0; j < rows; j++) {
    const a = (i / ribs) * TAU, t = (j + 0.5 + (i % 2) * 0.4) / (rows + 0.4);
    const rr = (ball ? r * Math.sin(Math.acos(clamp(t * 1.7 - 0.8, -1, 1))) : r * (t > 0.85 ? 0.85 : 1)) * 1.12, yy = y + h * (ball ? 0.1 + t * 0.85 : t * 0.95);
    const c = Math.cos(a), s = Math.sin(a), px = x + c * rr, pz = z + s * rr, L = r * 0.28, w = r * 0.04;
    k.face([px - s * w, yy, pz + c * w], [px + s * w, yy, pz - c * w], [px + c * L, yy + L * 0.5, pz + s * L], null, [c, 1, s]);
    k.face([px, yy - w, pz], [px, yy + w, pz], [px + c * L - s * L * 0.5, yy - L * 0.2, pz + s * L + c * L * 0.5], null, [c, 1, s]);
  }
}
const CACT = [[0.17, 0.28, 0.11], [0.13, 0.23, 0.13], [0.24, 0.3, 0.11], [0.17, 0.26, 0.19]];
const BLOOMS = ['#d8a830', '#c8603a', '#c86a78', '#e0d8c0'];

export function cactus(k, y, kind, s = 1) {
  const R = k.R, col = mulc(R.pick(CACT), R.range(0.9, 1.15)), fl = T(R.pick(BLOOMS));
  k.m('huf_succ', col);
  if (kind === 'barrel') {
    const r = 0.085 * s, h = 0.14 * s;
    ribbed(k, 0, y - 0.01, 0, r, h, 10, { ball: true }); spines(k, 0, y - 0.01, 0, r, h, 10, 3, true);
    for (let i = 0; i < 3; i++) { const a = i * 2.1; bloom(k, [Math.cos(a) * r * 0.3, y + h - 0.015, Math.sin(a) * r * 0.3], [Math.cos(a) * 0.4, 1, Math.sin(a) * 0.4], 0.022 * s, fl, { n: 6, cup: 0.5 }); }
  } else if (kind === 'column') {
    const r = 0.036 * s, h = 0.27 * s;
    ribbed(k, 0, y - 0.01, 0, r, h, 8); spines(k, 0, y, 0, r, h, 8, 4);
    k.m('huf_succ', col);
    for (const [e, f, l] of [[1, 0.4, 0.4], [-1, 0.55, 0.3]]) {
      const yy = y + h * f, ax = e * r * 2.3;
      limb(k, [[0, yy, 0, r * 0.6], [ax * 0.8, yy + 0.005, 0, r * 0.68], [ax, yy + r, 0, r * 0.7], [ax, yy + h * l, 0, r * 0.68], [ax, yy + h * l + r * 0.6, 0, r * 0.3]], { seg: 10, sub: 2, open: 1 });
    }
    bloom(k, [0, y + h - 0.012, 0], [0, 1, 0], 0.028 * s, fl, { n: 7, cup: 0.5 });
  } else if (kind === 'pear') {
    const pad = (x, yy, z, rz, ry, sc, depth) => {
      k.tf(x, yy, z, [0, ry, rz], () => {
        k.m('huf_succ', col);
        k.ell(0, 0.07 * sc, 0, 0.055 * sc, 0.075 * sc, 0.016 * sc, 10, { rings: 6 });
        k.m('matte', [0.7, 0.62, 0.45]);
        for (let i = 0; i < 6; i++) { const a = i * 2.4, d = 0.035 * sc * Math.sqrt((i + 1) / 6); for (const e of [-1, 1]) k.face([Math.cos(a) * d - 0.004, 0.07 * sc + Math.sin(a) * d * 1.3, e * 0.0165 * sc], [Math.cos(a) * d + 0.004, 0.07 * sc + Math.sin(a) * d * 1.3, e * 0.0165 * sc], [Math.cos(a) * d, 0.07 * sc + Math.sin(a) * d * 1.3 + 0.006, e * 0.02 * sc], null, [0, 0, e]); }
        if (depth > 0) { pad(0.02 * sc, 0.13 * sc, 0, -0.55, 0.5, sc * 0.8, depth - 1); if (depth > 1 || R() < 0.5) pad(-0.025 * sc, 0.125 * sc, 0, 0.6, -0.4, sc * 0.75, depth - 1); }
        else bloom(k, [0, 0.142 * sc, 0], [0, 1, 0.3], 0.025 * sc, fl, { n: 6, cup: 0.6 });
      });
    };
    pad(0, y - 0.015, 0, 0.05, 0, s * 0.85, 2);
  } else if (kind === 'cluster') {
    for (let i = 0; i < 5; i++) {
      const a = i * 1.6, d = i ? 0.045 * s : 0, r = (i ? 0.03 : 0.04) * s, h = (i ? R.range(0.08, 0.16) : 0.22) * s;
      k.m('huf_succ', col);
      k.tf(Math.cos(a) * d, y - 0.01, Math.sin(a) * d, [Math.sin(a) * d * 5, 0, -Math.cos(a) * d * 5], () => { ribbed(k, 0, 0, 0, r, h, 6); if (!i) bloom(k, [0, h - 0.005, 0], [0, 1, 0], 0.02 * s, fl, { n: 6, cup: 0.5 }); });
    }
  } else if (kind === 'rosette') {
    const sc = R.pick([[0.3, 0.42, 0.34], [0.36, 0.4, 0.26], [0.4, 0.34, 0.36]]);
    for (let ring = 0; ring < 3; ring++) {
      const n = 9 - ring * 2, L = (0.1 - ring * 0.025) * s;
      k.m('huf_succ', mulc(sc, 0.8 + ring * 0.2));
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU + ring, el = 0.35 + ring * 0.45;
        k.tf(0, y + 0.01 + ring * 0.012 * s, 0, [0, -a, el], () => k.ell(L * 0.55, 0, 0, L * 0.55, L * 0.13, L * 0.3, 5, { rings: 3 }));
      }
    }
  } else if (kind === 'aloe') {
    k.m('huf_succ', [0.28, 0.4, 0.24]);
    for (let i = 0; i < 11; i++) {
      const f = i / 11, a = i * 2.4, c = Math.cos(a), q = Math.sin(a), L = 0.22 * s * (1 - f * 0.4), out = lerp(0.7, 0.2, f);
      limb(k, [[0, y, 0, 0.025 * s, 0.012 * s], [c * L * out * 0.5, y + L * 0.4, q * L * out * 0.5, 0.02 * s, 0.01 * s], [c * L * out, y + L * (0.8 + f * 0.3), q * L * out, 0.002, 0.002]], { seg: 4, sub: 2, ref: [0, 1, 0.01], open: 1 });
    }
  } else if (kind === 'tall') { // floor-standing cereus
    const r = 0.09 * s, h = 1.3 * s;
    ribbed(k, 0, y - 0.02, 0, r, h, 10); spines(k, 0, y, 0, r, h, 10, 8);
    k.m('huf_succ', col);
    for (const [a, f, l] of [[0.3, 0.35, 0.45], [2.6, 0.5, 0.35], [4.4, 0.25, 0.3]]) {
      const c = Math.cos(a), q = Math.sin(a), yy = y + h * f, d = r * 2.6;
      limb(k, [[0, yy, 0, r * 0.55], [c * d * 0.8, yy + 0.02, q * d * 0.8, r * 0.62], [c * d, yy + r * 1.3, q * d, r * 0.66], [c * d * 1.05, yy + h * l, q * d * 1.05, r * 0.64], [c * d * 1.05, yy + h * l + r * 0.55, q * d * 1.05, r * 0.3]], { seg: 12, sub: 3, open: 1 });
    }
  }
  k.pen();
}

// ------------------------------------------------------------------ ivy
/** Trailing ivy strand from p, bulging toward `out`. */
export function strand(k, p, out, L, o = {}) {
  const R = k.R, ph = R() * 6, bulge = o.bulge ?? 0.08, sz = o.size || 0.085, sway = o.sway ?? 0.6, dens = o.dens || 0.045;
  const side = [-out[2], 0, out[0]];
  const P = (t) => {
    const b = bulge * Math.sin(Math.min(1, (t * L) / 0.25) * PI / 2) + (o.drift || 0) * t, w = Math.sin(t * L * 6 + ph) * 0.035 * Math.min(1, t * 3);
    return [p[0] + out[0] * b + side[0] * w, p[1] - L * t + 0.03 * Math.sin(Math.min(1, (t * L) / 0.15) * PI), p[2] + out[2] * b + side[2] * w];
  };
  const segs = Math.max(3, Math.round(L / 0.15));
  k.m('huf_succ', [0.13, 0.13, 0.06]);
  stem(k, Array.from({ length: segs + 1 }, (_, i) => P(i / segs)), 0.005, 0.002, { sway });
  k.m(o.mat || 'huf_ivy');
  const n = Math.round(L / dens);
  for (let i = 0; i < n; i++) {
    const t = (i + R() * 0.6) / n, e = i % 2 ? 1 : -1, q = P(t), sc = sz * lerp(1.15, 0.6, t) * R.range(0.8, 1.2);
    const dir = [side[0] * e + out[0] * 0.4, -0.7 - R() * 0.6, side[2] * e + out[2] * 0.4];
    const nrm = [out[0] + R.range(-0.5, 0.5), 0.5 + R() * 0.6, out[2] + R.range(-0.5, 0.5)];
    ivyLeaf(k, q, dir, nrm, sc, green(R), sway * t, lerp(0.75, 1, t));
  }
  k.pen();
}
/** Ivy garland along a 3D path. nrm(p,i) gives the outward direction. */
export function garland(k, pts, nrm, o = {}) {
  const R = k.R, path = spline(pts, o.sub || 5), sz = o.size || 0.1, per = o.per || 3, spread = o.spread || 0.08;
  k.m('huf_succ', [0.14, 0.12, 0.06]); stem(k, path, o.r || 0.012, (o.r || 0.012) * 0.6);
  k.m(o.mat || 'huf_ivy');
  for (let i = 0; i < path.length - 1; i++) {
    const t = i / path.length, dens = o.taper ? Math.sin(t * PI) : 1;
    const cnt = Math.round(per * (0.3 + dens * 0.9) + R() - 0.3);
    for (let j = 0; j < cnt; j++) {
      const p = v3.lerp(path[i], path[i + 1], R()), n = nrm(p, t);
      const q = [p[0] + R.range(-1, 1) * spread + n[0] * 0.03, p[1] + R.range(-1, 1) * spread + n[1] * 0.03, p[2] + R.range(-1, 1) * spread + n[2] * 0.03];
      ivyLeaf(k, q, [R() - 0.5, -0.6 - R() * 0.5, R() - 0.5], [n[0] + R.range(-0.6, 0.6), n[1] + R.range(-0.2, 0.7), n[2] + R.range(-0.6, 0.6)], sz * R.range(0.7, 1.25) * (0.6 + 0.4 * dens), green(R), o.sway || 0.1, R.range(0.7, 1));
    }
  }
  k.pen();
}
function mound(k, y, r, n = 26, sz = 0.1) {
  const R = k.R; k.m('huf_ivy');
  for (let i = 0; i < n; i++) {
    const a = i * 2.4, f = Math.sqrt((i + 0.5) / n), c = Math.cos(a), s = Math.sin(a);
    ivyLeaf(k, [c * r * f * 0.9, y + (1 - f * f) * r * 0.6 + 0.02, s * r * f * 0.9], [c, 0.5 - f, s], [c * f, 1, s * f], sz * R.range(0.8, 1.25), green(R), 0.1, 0.7 + f * 0.3);
  }
  k.pen();
}

// ------------------------------------------------------------------ hanging planter
/** Origin at the soil surface. Suspension rises to `hang`. */
export function hangingPlanter(k, o = {}) {
  const R = k.R, r = o.r || 0.27, hang = o.hang || 0.62;
  // copper bowl
  k.m('huf_copper');
  const prof = [[0, -r * 0.95], [r * 0.08, -r * 0.93], [r * 0.12, -r * 0.84], [r * 0.3, -r * 0.8], [r * 0.62, -r * 0.66], [r * 0.86, -r * 0.42], [r * 0.98, -r * 0.15], [r, 0], [r * 1.07, 0.01], [r * 1.08, 0.035], [r * 1.0, 0.045], [r * 0.95, 0]];
  k.lathe2(0, 0, 0, prof, { seg: 20, crease: 70 });
  k.m('huf_copper2'); k.torus(0, -r * 0.42, 0, r * 0.87, 0.012, 20, 3);
  k.lathe2(0, -r * 0.95, 0, [[0, -0.07], [0.015, -0.04], [0.025, -0.015], [0.015, 0.01]], { seg: 8 });
  k.m('soil'); k.disc(0, 0, 0, r * 0.96, 14);
  // chains
  k.m('bronze');
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * TAU + 0.3, b = [Math.cos(a) * r * 1.05, 0.03, Math.sin(a) * r * 1.05];
    k.ball(b[0], b[1], b[2], 0.018, 1, 6);
    k.rod(b, [0, hang, 0], 0.007, 4);
    for (let j = 1; j < 6; j++) { const p = v3.lerp(b, [0, hang, 0], j / 6); k.ell(p[0], p[1], p[2], 0.012, 0.022, 0.012, 4, { rings: 2 }); }
  }
  k.tf(0, hang + 0.02, 0, [PI / 2, 0, 0], () => k.torus(0, 0, 0, 0.03, 0.008, 10, 4));
  const len = o.len || 1;
  if (o.kind === 'fern') {
    fern(k, 0.02, 0.68, { n: 20, droop: 1.5, rise: 0.9, pin: 10 });
    for (let i = 0; i < 3; i++) { const a = i * 2.1 + R(); strand(k, [Math.cos(a) * r, 0.03, Math.sin(a) * r], [Math.cos(a), 0, Math.sin(a)], R.range(0.5, 0.8) * len); }
  } else {
    mound(k, 0, r, 36, 0.13);
    // a collar of leaves spilling over the rim
    k.m('huf_ivy');
    for (let i = 0; i < 28; i++) {
      const a = i * 2.4, c = Math.cos(a), s = Math.sin(a), dn = R() * r * 0.25, rr = r * 1.08 + 0.03;
      ivyLeaf(k, [c * rr, 0.05 - dn, s * rr], [c * 0.4 + R.range(-0.5, 0.5), -1, s * 0.4 + R.range(-0.5, 0.5)], [c, 0.4, s], R.range(0.09, 0.13), green(R), 0.1, 0.85);
    }
    k.m('huf_leaf');
    for (let i = 0; i < 10; i++) { const a = i * 2.4; leaf(k, [Math.cos(a) * 0.05, 0.02, Math.sin(a) * 0.05], [Math.cos(a) * 0.7, 1, Math.sin(a) * 0.7], R.range(0.25, 0.38), 0.1, { rows: 4, droop: 0.5, c: green(R) }); }
    if (o.kind === 'flower') for (let i = 0; i < 16; i++) { const a = i * 2.4, d = r * (0.4 + 0.8 * R()); bloom(k, [Math.cos(a) * d, 0.26 - d * 0.6, Math.sin(a) * d], [Math.cos(a), 0.7, Math.sin(a)], 0.04, T(i % 3 ? '#d0a83c' : '#d8d0b8'), { n: 6 }); }
    // vines fall in loose clusters so the copper bowl still shows between them
    const n = o.vines || 11;
    for (let i = 0; i < n; i++) {
      const a = (i % 3) * 2.1 + R.range(-0.6, 0.6), L = (i < 3 ? R.range(0.85, 1.1) : i < 7 ? R.range(0.5, 0.75) : R.range(0.28, 0.45)) * len;
      strand(k, [Math.cos(a) * r * 0.98, 0.04, Math.sin(a) * r * 0.98], [Math.cos(a), 0, Math.sin(a)], L, { bulge: 0.08 + R() * 0.08, drift: R.range(-0.06, 0.06), size: 0.105, dens: 0.048 });
    }
  }
  k.pen();
}

/** Grassy bank with dandelions, seen through the foot of a window. */
export function tuft(k, o = {}) {
  const R = k.R; k.m('huf_leaf');
  const bank = (z) => { const v = clamp((z + 0.28) / 0.73, 0, 1); return 0.06 * (1 - v) - 0.2 * v * v - 0.04; };
  for (let i = 0; i < 70; i++) {
    const x = R.range(-0.45, 0.45), z = R.range(-0.25, 0.3), e = 1 - Math.abs(x) / 0.6, y = bank(z);
    leaf(k, [x, y, z], [R.range(-0.6, 0.6), 1, R.range(-0.5, 0.5)], R.range(0.16, 0.36) * (0.5 + e * 0.6), 0.026, { rows: 2, shape: 1, droop: 0.35, c: green(R, 0.8), sway: 0.5 });
  }
  for (let i = 0; i < (o.n ?? 8); i++) {
    const x = R.range(-0.36, 0.36), z = R.range(-0.2, 0.15), y = bank(z), p = [x + R.range(-0.05, 0.05), y + R.range(0.22, 0.38), z];
    k.m('huf_succ', [0.2, 0.28, 0.08]); stem(k, [[x, y, z], p], 0.004, 0.003, { sway: 0.5 });
    if (i % 4 === 3) { k.m('huf_petal', [0.8, 0.8, 0.75]); k.extra(1, 0.5, 0, 0); k.ball(p[0], p[1], p[2], 0.03, 1, 6, { rings: 4 }); k.pen(); }
    else bloom(k, p, [R.range(-0.3, 0.3), 0.8, 0.8], 0.045, T('#d8aa24'), { n: 10, cup: 0.3, sway: 0.5, mid: [0.7, 0.4, 0.02] });
  }
  k.pen();
}

// ------------------------------------------------------------------ templates
export function plantTemplates(W) {
  const t = (n, fn, o = {}) => W.tpl('huf_' + n, fn, { maxDist: 60, ...o });
  const P = {};
  P.fernL = t('fernL', (k) => fern(k, pot(k, 0.24, 'copper'), 0.85, { n: 26, pin: 13 }));
  P.fernW = t('fernW', (k) => fern(k, pot(k, 0.22, 'wicker'), 0.75, { n: 20 }));
  P.fernM = t('fernM', (k) => fern(k, pot(k, 0.14, 'terra'), 0.5, { n: 15, pin: 9 }));
  P.fernS = t('fernS', (k) => fern(k, pot(k, 0.09, 'glaze', { color: '#c8b890' }), 0.3, { n: 11, pin: 7 }));
  P.sunflow = t('sunflow', (k) => { const y = pot(k, 0.13, 'glaze', { color: '#b8a888', hk: 2.0, band: '#3a3530' }); bouquet(k, y, 0.55, { n: 7, r: 0.085 }); });
  P.broad = t('broad', (k) => broadleaf(k, pot(k, 0.25, 'glaze', { color: '#9a7430', band: '#2e2a26' }), 1.1, { n: 22 }));
  P.broadS = t('broadS', (k) => broadleaf(k, pot(k, 0.13, 'terra'), 0.45, { n: 10, ls: 1.2 }));
  P.strap = t('strap', (k) => strapPlant(k, pot(k, 0.2, 'urn'), 1.0, { n: 30, wk: 0.08 }));
  P.strapS = t('strapS', (k) => strapPlant(k, pot(k, 0.1, 'copper'), 0.4, { n: 14, droop: 1.4 }));
  P.tree = t('tree', (k) => tree(k, pot(k, 0.32, 'wicker', { hk: 1.3 }), 1.75, { fruit: '#d0a020' }));
  P.flowY = t('flowY', (k) => flowers(k, pot(k, 0.1, 'terra'), 0.3, '#d8a828'));
  P.flowW = t('flowW', (k) => flowers(k, pot(k, 0.1, 'glaze', { color: '#3a3530' }), 0.28, '#e4dcc8', { petals: 10 }));
  P.flowO = t('flowO', (k) => flowers(k, pot(k, 0.1, 'copper'), 0.26, '#c8702c'));
  const kinds = ['barrel', 'column', 'pear', 'cluster', 'rosette', 'aloe', 'barrel', 'column'];
  const pots = [['terra'], ['glaze', '#a8842e'], ['terra'], ['glaze', '#b8ac90'], ['copper'], ['terra'], ['glaze', '#5e4430'], ['terra']];
  P.cacti = kinds.map((kd, i) => t('cac' + i, (k) => { const r = kd === 'barrel' ? 0.1 : 0.085; cactus(k, pot(k, r, pots[i][0], { color: pots[i][1], tint: 0.85 + (i % 3) * 0.07 }), kd, 1); }, { tier: 1 }));
  P.cereus = t('cereus', (k) => cactus(k, pot(k, 0.24, 'terra', { hk: 1.3 }), 'tall', 1));
  P.dancer = t('dancer', (k) => cactus(k, 0, 'column', 1.15));
  P.dancer2 = t('dancer2', (k) => cactus(k, 0, 'pear', 1.1));
  P.hangIvy = t('hangIvy', (k) => hangingPlanter(k, { kind: 'ivy' }));
  P.hangFern = t('hangFern', (k) => hangingPlanter(k, { kind: 'fern', r: 0.25 }));
  P.hangFlow = t('hangFlow', (k) => hangingPlanter(k, { kind: 'flower', r: 0.24, len: 0.8 }));
  P.trail = t('trail', (k) => {
    const y = pot(k, 0.11, 'glaze', { color: '#b08a2c' }); mound(k, y, 0.11, 16, 0.08);
    for (let i = 0; i < 5; i++) { const a = PI / 2 + (i - 2) * 0.5; strand(k, [Math.cos(a) * 0.11, y + 0.02, Math.sin(a) * 0.11], [Math.cos(a), 0, Math.sin(a)], k.R.range(0.3, 0.6), { bulge: 0.1, size: 0.07, sway: 0.3 }); }
  });
  P.tuft = t('tuft', (k) => tuft(k));
  return P;
}
