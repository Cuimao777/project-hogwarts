// Food and tableware. Builders draw into any Geo; dishes are registered as instanced props (long axis = X).
import { MAT, C, PI, TAU, lerp, curve, v3, hex, mul, mix, rev, lump, blob, stick, limb, leaf, wob, cheap, ALIAS } from './common.js';

const lo = (g) => g.lod > 0;
const mid = (g) => g.lod > 0 || g.det < 0.7 || g.bulk;

// ------------------------------------------------------------------ tableware
export function platter(g, x, y, z, r, mat = MAT.silver, sx = 1, o = {}) {
  g.m(mat); if (o.tint) g.c(o.tint);
  const h = o.h || Math.max(0.018, r * 0.12);
  const P = mid(g) ? [[r * 0.7, 0], [r, h], [r * 0.7, h * 0.3], [0, h * 0.3]] : [[r * 0.7, 0], [r, h], [r * 0.95, h * 1.05], [r * 0.72, h * 0.35], [0, h * 0.3]];
  rev(g, P, { x, y, z, seg: o.seg || 16, sx, crease: 70, keep: true });
  g.c(1);
  return y + h * 0.32;
}
export function bowlG(g, x, y, z, r, h, mat = MAT.pewter, foot = 0, o = {}) {
  g.m(mat); if (o.tint) g.c(o.tint);
  const P = mid(g) ? [[r * 0.4, 0], [r * (foot ? 0.2 : 0.45), foot + 0.005], [r, foot + h], [r * 0.9, foot + h * 0.7]]
    : foot ? [[r * 0.45, 0], [r * 0.42, 0.01], [r * 0.14, foot * 0.4], [r * 0.16, foot * 0.8], [r * 0.45, foot + 0.01], [r * 0.85, foot + h * 0.4], [r, foot + h], [r * 0.95, foot + h], [r * 0.88, foot + h * 0.65]]
      : [[r * 0.45, 0], [r * 0.5, 0.008], [r * 0.82, h * 0.4], [r, h], [r * 0.95, h], [r * 0.88, h * 0.65]];
  rev(g, P, { x, y, z, seg: o.seg || 14, sx: o.sx || 1, crease: 70, keep: true });
  g.c(1);
  return y + foot + h * 0.78;
}
export function boardG(g, w, d, y = 0, mat = MAT.beech) {
  g.m(mat).c(0.85);
  if (mid(g)) g.bx(-w / 2, y, -d / 2, w / 2, y + 0.028, d / 2, 'y'); else g.bb(0, y + 0.014, 0, w, 0.028, d, 0.008, { skip: 'y' });
  g.c(1); return y + 0.028;
}
export function basketG(g, x, y, z, r, h, sx = 1, o = {}) {
  g.m(MAT.wicker).c(o.tint || [0.9, 0.9, 0.9]);
  const P = mid(g) ? [[r * 0.7, 0], [r, h], [r * 0.9, h * 0.6]] : [[r * 0.68, 0], [r * 0.9, h * 0.55], [r * 1.02, h * 0.95], [r * 1.0, h * 1.05], [r * 0.93, h], [r * 0.86, h * 0.6]];
  rev(g, P, { x, y, z, seg: o.seg || 14, sx, crease: 70, keep: true, ao: (t) => 0.7 + 0.3 * Math.min(1, t * 2) });
  g.c(1);
  return y + h * 0.75;
}
export function standG(g, x, y, z, r, h, mat = MAT.silver) {
  g.m(mat);
  rev(g, mid(g) ? [[r * 0.5, 0], [r * 0.12, h * 0.5], [r, h], [0, h]] : [[r * 0.5, 0], [r * 0.45, h * 0.08], [r * 0.14, h * 0.3], [r * 0.2, h * 0.5], [r * 0.12, h * 0.75], [r * 0.4, h * 0.92], [r, h * 0.97], [r, h * 1.04], [0, h]], { x, y, z, seg: 16, keep: true });
  return y + h;
}
export function gobletG(g, x, y, z, mat = MAT.gold, fill = [0.5, 0.18, 0.02], s = 1) {
  g.m(mat);
  const P = (mid(g) ? [[0.036, 0], [0.01, 0.04], [0.01, 0.09], [0.042, 0.13], [0.043, 0.18]] : [[0.036, 0], [0.012, 0.025], [0.009, 0.07], [0.015, 0.085], [0.036, 0.12], [0.043, 0.18], [0.038, 0.16]]).map(([a, b]) => [a * s, b * s]);
  rev(g, P, { x, y, z, seg: 8, keep: true });
  if (fill) { g.m(MAT.soup).c(fill); g.disc(x, y + 0.165 * s, z, 0.039 * s, 8); g.c(1); }
}
export function jugG(g, x, y, z, mat = MAT.gold, s = 1, yaw = 0, tint, simple) {
  g.in(x, y, z, yaw, () => {
    g.m(mat); if (tint) g.c(tint);
    const q = mid(g) || simple;
    rev(g, q ? [[0.05, 0], [0.08, 0.11], [0.045, 0.23], [0.06, 0.29], [0, 0.26]] : [[0.05, 0], [0.05, 0.03], [0.078, 0.1], [0.078, 0.14], [0.045, 0.23], [0.046, 0.26], [0.06, 0.29], [0.05, 0.29], [0, 0.255]], { seg: q ? 9 : 12, keep: true, crease: 70, mod: lo(g) ? null : (a, t) => (t > 0.65 && t < 0.95 ? 1 + 0.35 * Math.pow(Math.max(0, -Math.cos(a)), 6) : 1) });
    g.tube(q ? [[0.045, 0.26, 0], [0.12, 0.23, 0], [0.07, 0.12, 0]] : curve(5, (t) => [0.045 + 0.03 * t + 0.075 * Math.sin(t * PI), 0.265 - 0.15 * t + 0.02 * Math.sin(t * PI), 0]), 0.011, { seg: q ? 3 : 4 });
    g.c(1);
  }, s);
}
export function tureenG(g, x, y, z, mat = MAT.silver, s = 1, open) {
  g.in(x, y, z, 0, () => {
    g.m(mat);
    const P = open ? [[0.07, 0], [0.075, 0.01], [0.05, 0.03], [0.12, 0.07], [0.15, 0.13], [0.15, 0.18], [0.14, 0.18], [0.135, 0.14]] : [[0.07, 0], [0.075, 0.01], [0.05, 0.03], [0.12, 0.07], [0.15, 0.13], [0.14, 0.17], [0.152, 0.18], [0.12, 0.21], [0.06, 0.25], [0.02, 0.26], [0.03, 0.28], [0, 0.3]];
    rev(g, g.bulk && !lo(g) && !open ? [[0.07, 0], [0.06, 0.03], [0.13, 0.08], [0.15, 0.14], [0.145, 0.185], [0.09, 0.235], [0.02, 0.265], [0.03, 0.285], [0, 0.3]] : P, { seg: 14, sx: 1.3, crease: g.bulk ? 80 : 60, keep: !!g.bulk });
    if (!lo(g)) for (const e of [-1, 1]) g.tube([[e * 0.18, 0.15, 0], [e * 0.25, 0.16, 0], [e * 0.25, 0.11, 0], [e * 0.17, 0.1, 0]], 0.01, { seg: 4 });
    if (open) { g.m(MAT.soup).c(open); g.in(0, 0.15, 0, 0, () => g.disc(0, 0, 0, 0.14, 14), [1.3, 1, 1]); g.c(1); }
  }, s);
}

// ------------------------------------------------------------------ single items
export function loaf(g, x, y, z, s = 1, yaw = 0, kind = 0, k = 1) {
  const c0 = mul(C.crust, k), c1 = mul(C.crustD, k);
  g.m(MAT.crust);
  if (kind === 0) lump(g, x, y, z, 0.11 * s, 0.075 * s, 0.11 * s, c0, c1, { nu: 10, nv: 4, flat: 0.4, yaw, mod: lo(g) ? null : (a, t) => 1 - 0.1 * Math.pow(Math.abs(Math.cos(a * 2)), 10) * t });
  else if (kind === 1) lump(g, x, y, z, 0.22 * s, 0.048 * s, 0.052 * s, c0, c1, { nu: 12, nv: 4, flat: 0.5, sq: 0.8, yaw, mod: lo(g) ? null : (a, t) => 1 - 0.1 * Math.pow(Math.abs(Math.sin(Math.cos(a) * 8)), 6) * t });
  else if (kind === 2) lump(g, x, y, z, 0.048 * s, 0.036 * s, 0.045 * s, c0, mix(c0, c1, 0.7), { nu: 7, nv: 3, flat: 0.4, yaw, vary: 0 });
  else if (kind === 3) lump(g, x, y, z, 0.15 * s, 0.075 * s, 0.085 * s, c0, c1, { nu: 10, nv: 4, flat: 0.5, sq: 0.75, yaw, mod: lo(g) ? null : (a, t) => 1 - 0.08 * Math.pow(Math.abs(Math.sin(Math.cos(a) * 5 + 0.5)), 8) * t });
  else { // cottage loaf
    lump(g, x, y, z, 0.12 * s, 0.06 * s, 0.12 * s, c0, mix(c0, c1, 0.6), { nu: 10, nv: 4, flat: 0.5, yaw });
    lump(g, x, y + 0.07 * s, z, 0.075 * s, 0.055 * s, 0.075 * s, c0, c1, { nu: 9, nv: 4, flat: 0.5, yaw: yaw + 1 });
  }
}
export function pie(g, x, y, z, r, h, o = {}) {
  g.m(MAT.crust);
  const P = g.bulk && !lo(g) ? [[r * 0.88, 0], [r * 1.03, h * 0.95], [r * 0.9, h * 1.08], [r * 0.55, h * 1.16], [0, h * 1.24]] : mid(g) ? [[r * 0.9, 0], [r, h], [r * 0.6, h * 1.15], [0, h * 1.2]] : [[r * 0.86, 0], [r * 0.96, h * 0.6], [r * 1.04, h], [r * 0.95, h * 1.1], [r * 0.85, h * 1.03], [r * 0.55, h * 1.17], [0, h * 1.24]];
  if (o.fill && !mid(g)) {
    rev(g, [[r * 0.86, 0], [r, h], [r * 1.03, h * 1.05], [r * 0.9, h * 1.05], [r * 0.86, h * 0.85]], { x, y, z, seg: 16, crease: 80, col: (t) => mix(C.crustL, C.crust, t) });
    g.m(MAT.glaze).c(o.fill); g.disc(x, y + h * 0.92, z, r * 0.9, 14);
    g.m(MAT.crust).c(C.crust);
    for (let i = -2; i <= 2; i++) { const q = (i / 3) * r * 0.85, L = Math.sqrt(Math.max(0, (r * 0.9) ** 2 - q * q)), w = r * 0.07; g.hrect(x - L, z + q - w, x + L, z + q + w, y + h * 0.97); g.hrect(x + q - w, z - L, x + q + w, z + L, y + h * 1.0); }
    g.c(1); return;
  }
  rev(g, P, { x, y, z, seg: o.seg || 16, crease: 80, keep: true, mod: mid(g) ? null : (a, t, i) => (i === 2 || i === 3 ? 1 + 0.035 * Math.sin(a * 9) : 1), col: g.bulk && !lo(g) ? [C.crustL, C.crust, C.crustD, C.crust, C.crustD] : (t) => (o.fill && t > 0.6 ? o.fill : mix(C.crustL, C.crustD, t * 0.85)) });
  if (g.bulk && !lo(g)) { g.c(C.crustL); for (let i = 0; i < 4; i++) { const a = i * 1.57 + 0.4, c = Math.cos(a), s = Math.sin(a), q = (u, v, k) => [x + (c * u - s * v) * r, y + h * k, z + (s * u + c * v) * r]; g.face(q(0.12, 0, 1.25), q(0.4, 0.14, 1.21), q(0.72, 0, 1.15), q(0.4, -0.14, 1.21), [0, 1, 0]); } g.c(1); }
  if (!mid(g) && o.deco !== false) {
    g.c(C.crustD);
    for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU; blob(g, x + Math.cos(a) * r * 0.42, y + h * 1.19, z + Math.sin(a) * r * 0.42, r * 0.12, C.crust, { seg: 5, sy: 0.3, open: true }); }
    blob(g, x, y + h * 1.25, z, r * 0.12, C.crustD, { seg: 6, sy: 0.6, open: true });
    g.c(1);
  }
}
export function raisedPie(g, x, y, z, r, h, sx = 1, seg = 16) {
  g.m(MAT.crust);
  rev(g, g.bulk && !lo(g) ? [[r, 0], [r * 0.96, h * 0.8], [r * 1.06, h], [r * 0.85, h * 1.06], [0, h * 1.18]] : mid(g) ? [[r, 0], [r, h], [0, h * 1.15]] : [[r * 1.02, 0], [r * 0.97, h * 0.3], [r * 0.96, h * 0.85], [r * 1.05, h], [r * 0.92, h * 1.04], [r * 0.6, h * 1.12], [0, h * 1.18]], { x, y, z, seg, sx, crease: 80, keep: true, mod: lo(g) ? null : (a, t) => (t < 0.7 ? 1 + 0.03 * Math.sin(a * 8) : 1), col: g.bulk && !lo(g) ? [C.crustL, C.crust, C.crustD, C.crust, C.crustD] : (t) => mix(C.crustL, C.crustD, 0.2 + t * 0.7) });
  if (!mid(g)) { blob(g, x, y + h * 1.2, z, r * 0.18, C.crustD, { sy: 0.6, open: true }); g.c(1); }
}
export function fowl(g, x, y, z, s = 1, yaw = 0) {
  g.in(x, y, z, yaw, () => {
    g.m(MAT.glaze);
    lump(g, 0, 0, 0, 0.13, 0.085, 0.095, C.roastD, C.roastL, { nu: 12, nv: 6, amp: 0.06, mod: (a) => 1 + 0.08 * Math.cos(a * 2) });
    for (const e of [-1, 1]) {
      g.m(MAT.glaze);
      lump(g, 0.06, 0.03, e * 0.085, 0.065, 0.042, 0.04, C.roastD, C.roast, { nu: 8, nv: 4, yaw: e * 0.3, vary: 0 });
      if (!lo(g)) {
        stick(g, [0.1, 0.08, e * 0.09], [0.17, 0.125, e * 0.06], 0.024, 0.014, C.roast, C.roastD, { k: 2 });
        g.m('bone').rod([0.165, 0.122, e * 0.062], [0.2, 0.14, e * 0.05], 0.008, 0.011, 4);
        if (!mid(g)) { g.m(MAT.glaze); lump(g, -0.06, 0.04, e * 0.09, 0.05, 0.025, 0.022, C.roastD, C.roast, { nu: 6, nv: 3, yaw: -e * 0.4, vary: 0 }); }
      }
    }
  }, s);
}
export function apple(g, x, y, z, r, c, fine = true) {
  g.m(MAT.fruit);
  blob(g, x, y + r * 0.85, z, r, c, { seg: fine ? 8 : 6, fine, sy: 0.9, top: mix(c, C.cheese, 0.3) });
  if (fine && !mid(g)) { g.m('bark').bx(x - 0.003, y + r * 1.6, z - 0.003, x + 0.003, y + r * 2.0, z + 0.003, 'yY'); }
  g.c(1);
}
export function pear(g, x, y, z, s = 1, c = C.pear, rot) {
  g.m(MAT.fruit);
  const P = [[0, 0], [0.03, 0.008], [0.04, 0.035], [0.03, 0.065], [0.018, 0.095], [0, 0.11]];
  g.in(x, y, z, rot || 0, () => { rev(g, P, { seg: 8, crease: 89, col: (t) => mix(mul(c, 0.7), mix(c, C.appleG, 0.4), t) }); if (!lo(g)) g.m('bark').bx(-0.003, 0.105, -0.003, 0.003, 0.13, 0.003, 'yY'); }, s);
}
export function grapes(g, x, y, z, c, dir = [1, -0.3, 0], n = 12, s = 1) {
  g.m(MAT.fruit);
  const d = v3.norm(dir), R = g.R;
  if (lo(g)) { const m = v3.mad([x, y, z], d, 0.06 * s); blob(g, m[0], m[1], m[2], 0.045 * s, c, { sx: 1.3 }); g.c(1); return; }
  if (mid(g)) n = Math.ceil(n * 0.6);
  for (let i = 0; i < n; i++) {
    const t = i / n, sp = 0.035 * s * (1 - t * 0.7), p = v3.mad([x, y, z], d, t * 0.14 * s);
    blob(g, p[0] + R.range(-sp, sp), p[1] + R.range(-sp, sp) * 0.7, p[2] + R.range(-sp, sp), 0.016 * s, mul(c, R.range(0.7, 1.4)), { seg: 5, sy: 1.1 });
  }
  g.c(1);
}
export function heap(g, x, y, z, rx, rz, h, n, r, cols, o = {}) {
  const R = g.R, mat = o.mat || MAT.food;
  g.m(mat);
  lump(g, x, y - h * 0.1, z, rx * 0.95, h * 0.8, rz * 0.95, mul(cols[0], 0.45), mul(cols[0], 0.8), { nu: 10, nv: 3, flat: 0.15, amp: 0.12, vary: 0.2 });
  if (lo(g)) return;
  if (mid(g)) { n = Math.ceil(n * 0.55); r *= 1.25; }
  for (let i = 0; i < n; i++) {
    const a = i * 2.39996 + R() * 0.5, d = Math.sqrt((i + 0.5) / n) * 0.92, hh = h * 0.72 * Math.sqrt(Math.max(0, 1 - d * d));
    const c = mul(R.pick(cols), R.range(0.8, 1.15)), s = r * R.range(0.8, 1.2);
    blob(g, x + Math.cos(a) * d * rx, y + hh, z + Math.sin(a) * d * rz, s, c, { seg: o.seg || 6, sy: o.sy || 0.85, sx: o.sx || 1, open: true, fine: o.fine });
  }
  g.c(1);
}
export function garnish(g, rx, rz, y, n, cols, r = 0.026) {
  if (lo(g)) return;
  if (mid(g)) n = Math.ceil(n * 0.5);
  g.m(MAT.glaze);
  for (let i = 0; i < n; i++) { const a = (i / n) * TAU + g.R() * 0.3; blob(g, Math.cos(a) * rx, y + r * 0.6, Math.sin(a) * rz, r, g.R.pick(cols), { seg: 5, sy: 0.8, sx: 1.2, open: true }); }
  g.c(1);
}
export function wheel(g, x, y, z, r, h, rind = C.rind, top = C.cheese, o = {}) {
  g.m(MAT.food);
  if (g.bulk && !lo(g)) { rev(g, [[r * 0.96, 0], [r, h * 0.85], [r * 0.9, h], [0, h]], { x, y, z, seg: o.seg || 14, keep: true, crease: 60, col: [mul(rind, 0.7), rind, top, top] }); return; }
  rev(g, mid(g) ? [[r, 0], [r, h], [0, h]] : [[r * 0.95, 0], [r, h * 0.25], [r * 0.97, h], [r * 0.82, h], [0, h]], { x, y, z, seg: o.seg || 14, keep: true, crease: 60, col: mid(g) ? [rind, rind, top] : [mul(rind, 0.7), rind, rind, top, top] });
}
export function wedge(g, x, y, z, r, h, ang, yaw, c, side) {
  g.in(x, y, z, yaw, () => {
    const n = lo(g) ? 3 : 6, pts = []; for (let i = 0; i <= n; i++) { const a = -ang / 2 + (ang * i) / n; pts.push([Math.cos(a) * r, Math.sin(a) * r]); }
    g.m(MAT.food).c(side || c);
    for (let i = 0; i < n; i++) { const a = pts[i], b = pts[i + 1], m = -ang / 2 + (ang * (i + 0.5)) / n; g.face([a[0], 0, a[1]], [b[0], 0, b[1]], [b[0], h, b[1]], [a[0], h, a[1]], [Math.cos(m), 0, Math.sin(m)]); }
    g.c(c);
    for (const [p, s] of [[pts[0], -1], [pts[n], 1]]) g.face([0, 0, 0], [p[0], 0, p[1]], [p[0], h, p[1]], [0, h, 0], [(-p[1] / r) * s, 0, (p[0] / r) * s]);
    g.hfill([[0, 0], ...pts], h);
    g.c(1);
  });
}
export function slice(g, x, y, z, rx, rz, yaw, c, rim, tilt = 0.25) {
  g.in(x, y, z, [0, yaw, tilt], () => { g.m(MAT.food); rev(g, [[rx, 0], [rx, 0.012], [rx * 0.85, 0.014], [0, 0.014]], { seg: 10, sz: rz / rx, keep: true, col: [rim, rim, c, c] }); });
}
export function pumpkin(g, x, y, z, r, c = C.pumpkin) {
  g.m(MAT.glaze);
  lump(g, x, y, z, r, r * 0.72, r, mul(c, 0.6), c, { nu: 20, nv: 5, flat: 0.8, amp: 0.03, mod: (a) => 1 + 0.07 * Math.cos(a * 10) });
  g.m('bark').c(0.8, 0.9, 0.6); limb(g, [[x, y + r * 1.2, z], [x + r * 0.03, y + r * 1.45, z], [x + r * 0.15, y + r * 1.55, z]], r * 0.1, r * 0.07, 5, 1); g.c(1);
}
export function cabbage(g, x, y, z, r, red) {
  const a = red ? mul(C.redcab, 0.7) : C.leaf, b = red ? mix(C.redcab, C.turnip, 0.25) : C.cabbage;
  g.m(MAT.food); lump(g, x, y, z, r, r * 0.85, r, a, b, { nu: 9, nv: 4, flat: 0.8, amp: 0.1 });
  if (!lo(g)) { g.m(MAT.leaf); for (let i = 0; i < 4; i++) { const t = i * 1.57 + x; leaf(g, [x + Math.cos(t) * r * 0.6, y + r * 0.3, z + Math.sin(t) * r * 0.6], [Math.cos(t), 0.9, Math.sin(t)], r * 1.1, r * 0.55, a, b, { droop: 0.3 }); } g.c(1); }
}
export function onion(g, x, y, z, r, c = C.onion, seg = 7) {
  g.m(MAT.glaze);
  rev(g, lo(g) ? [[0, 0], [r, r * 0.7], [0, r * 2]] : [[0, 0], [r, r * 0.6], [r * 0.75, r * 1.3], [0, r * 2.1]], { x, y, z, seg, crease: 89, keep: true, col: (t) => mix(mul(c, 0.65), mul(c, 1.15), t) });
}
export function carrot(g, a, b, r = 0.018, top = true) {
  g.m(MAT.food); stick(g, a, b, r, r * 0.3, C.carrot, mul(C.carrot, 0.8), { k: 2, seg: 5, blunt: true });
  if (top && !lo(g)) { const d = v3.norm(v3.sub(a, b)); g.m(MAT.leaf); for (let i = 0; i < 2; i++) leaf(g, a, [d[0] + (i - 0.5) * 0.5, d[1] + 0.3, d[2] + (0.5 - i) * 0.5], r * 6, r * 0.9, C.leafD, C.leaf, { n: 1 }); g.c(1); }
}
export function leek(g, a, b, r = 0.02) {
  g.m(MAT.food); const m = v3.lerp(a, b, 0.5);
  stick(g, a, m, r, r, C.leek, C.leafL, { k: 1, seg: 5, blunt: true });
  g.m(MAT.leaf); const d = v3.sub(b, m), L = v3.len(d);
  for (let i = -1; i <= 1; i++) leaf(g, m, [d[0] / L + i * 0.15, d[1] / L + 0.1, d[2] / L - i * 0.15], L, r * 1.2, C.leafL, C.leafD, { n: 1, droop: 0.1 });
  g.c(1);
}
export function fish(g, x, y, z, L, yaw = 0, c = C.fish, c2) {
  g.in(x, y, z, yaw, () => {
    g.m(MAT.glaze);
    const r = L * 0.13;
    g.in(-L / 2, r * 0.45, 0, [0, 0, -PI / 2], () => rev(g, [[0, 0], [r * 0.6, L * 0.08], [r, L * 0.3], [r * 0.8, L * 0.55], [r * 0.25, L * 0.82], [r * 0.2, L * 0.85]], { seg: 8, sx: 0.45, crease: 89, col: (t, a) => mix(mul(c, 0.6), c2 || mul(c, 1.3), 0.5 + 0.5 * Math.sin(a)) }));
    g.c(mul(c, 0.7)); g.card([L * 0.33, r * 0.45, 0], [L * 0.52, r * 0.5, r * 0.9], [L * 0.47, r * 0.5, 0], [L * 0.52, r * 0.5, -r * 0.9]);
    if (!lo(g)) { g.m('black').c(1); g.bx(-L * 0.4, r * 0.75, r * 0.2, -L * 0.37, r * 0.85, r * 0.4, 'y'); }
    g.c(1);
  });
}
export function hamJoint(g, x, y, z, s = 1, yaw = 0, cured) {
  g.in(x, y, z, yaw, () => {
    g.m(MAT.glaze);
    const a = cured ? hex('#3e2216') : C.roastD, b = cured ? hex('#6a4430') : hex('#a04a20');
    g.in(-0.16, 0.1, 0, [0, 0, -PI / 2], () => rev(g, [[0, 0], [0.07, 0.02], [0.105, 0.09], [0.1, 0.16], [0.065, 0.25], [0.035, 0.32], [0.028, 0.38], [0, 0.39]], { seg: 12, sx: cured ? 0.7 : 0.9, crease: 89, keep: !!g.bulk, col: (t, q) => mix(a, b, 0.5 + 0.5 * wob(q, t * 3, 2)) }));
    if (!cured) { g.m(MAT.linen); g.in(0.2, 0.1, 0, [0, 0, -PI / 2], () => rev(g, [[0.03, 0], [0.045, 0.06], [0, 0.06]], { seg: 8 })); }
    else g.m('bone').rod([0.22, 0.1, 0], [0.27, 0.1, 0], 0.018, 0.025, 5);
  }, s);
}
export function cakeTier(g, x, y, z, r, h, icing, drip, n = 3) {
  let yy = y;
  for (let i = 0; i < n; i++) {
    const rr = r * (1 - i * 0.27), hh = h * (1 - i * 0.1);
    g.m(MAT.soft);
    rev(g, g.bulk ? [[rr, 0], [rr, hh * 0.8]] : [[rr, 0], [rr, hh * 0.95], [rr * 0.95, hh], [0, hh]], { x, y: yy, z, seg: 16, keep: true, col: [mul(icing, 0.8), icing, icing, icing] });
    g.m(MAT.glaze).c(drip);
    rev(g, [[rr * 1.02, hh * 0.72], [rr * 1.02, hh * 0.97], [rr * 0.95, hh * 1.03], [0, hh * 1.03]], { x, y: yy, z, seg: 16, keep: true, mod: (a, t, k) => (k === 0 ? 1.01 + 0.02 * Math.sin(a * 9) : 1) });
    if (!lo(g)) { const m = Math.max(4, (mid(g) ? 5 : 8) - i * 2); for (let k = 0; k < m; k++) { const a = (k / m) * TAU; g.m(MAT.fruit); blob(g, x + Math.cos(a) * rr * 0.86, yy + hh + 0.015, z + Math.sin(a) * rr * 0.86, 0.018, k % 2 ? C.berry : C.cream, { seg: 5, open: true }); } }
    g.c(1); yy += hh;
  }
  g.m(MAT.fruit); blob(g, x, yy + 0.03, z, 0.035, C.berry, { seg: 8, fine: true }); g.c(1);
}
export function jellyG(g, x, y, z, r, h, c) {
  g.m(MAT.jelly);
  rev(g, lo(g) ? [[r, 0], [r * 0.7, h * 0.7], [0, h]] : (g.bulk ? [[r, 0], [r * 0.86, h * 0.38], [r * 0.9, h * 0.52], [r * 0.55, h * 0.9], [0, h]] : [[r, 0], [r * 1.05, h * 0.12], [r * 0.85, h * 0.4], [r * 0.92, h * 0.52], [r * 0.62, h * 0.85], [r * 0.35, h * 0.97], [0, h]]), { x, y, z, seg: 20, crease: 80, keep: true, mod: (a) => 1 + 0.1 * Math.cos(a * (g.bulk ? 8 : g.det ? 6 : 10)), col: (t) => mix(mul(c, 0.7), mul(c, 1.3), t) });
}
export function tart(g, x, y, z, r, c) {
  g.m(MAT.crust).c(C.crust); rev(g, [[r * 0.75, 0], [r, r * 0.6], [r * 0.85, r * 0.62]], { x, y, z, seg: 8, keep: true });
  g.m(MAT.glaze).c(c); g.disc(x, y + r * 0.55, z, r * 0.88, 8); g.c(1);
}
export function puddingG(g, x, y, z, r) {
  g.m(MAT.crust); lump(g, x, y, z, r, r * 1.05, r, mul(C.choc, 0.9), hex('#5a3018'), { nu: 12, nv: 5, flat: 0.3 });
  g.m(MAT.glaze); lump(g, x, y + r * 0.75, z, r * 0.75, r * 0.72, r * 0.75, C.cream, C.cream, { nu: 12, nv: 4, flat: 0.1, amp: 0.12, vary: 0, mod: (a, t) => 1 + 0.14 * Math.sin(a * 6) * (1 - t) });
  if (!lo(g)) { g.m(MAT.leaf); for (let i = 0; i < 3; i++) leaf(g, [x, y + r * 1.52, z], [Math.cos(i * 2.1), 0.3, Math.sin(i * 2.1)], r * 0.5, r * 0.18, C.leafD, C.leaf, { n: 1 }); g.m(MAT.fruit); for (let i = 0; i < 3; i++) blob(g, x + Math.cos(i * 2) * 0.015, y + r * 1.6, z + Math.sin(i * 2) * 0.015, 0.013, C.berry, { seg: 5 }); g.c(1); }
}
export function croissant(g, x, y, z, yaw, s = 1) {
  g.m(MAT.crust);
  g.in(x, y + 0.022 * s, z, yaw, () => {
    const n = lo(g) ? 3 : mid(g) ? 4 : 6, P = curve(n, (t) => { const a = lerp(-1.3, 1.3, t); return [Math.sin(a) * 0.045, 0, Math.cos(a) * 0.045 - 0.03]; });
    g.tube(P, (t) => 0.008 + 0.022 * Math.sin(t * PI) * (1 + 0.12 * Math.sin(t * 30)), { seg: 5, onRing: (q, t) => q.c(mix(C.crustL, C.crustD, 0.5 + 0.5 * Math.sin(t * 30))) });
  }, s);
  g.c(1);
}
export function eggG(g, x, y, z, c = C.egg, s = 1) { g.m(MAT.soft); blob(g, x, y + 0.028 * s, z, 0.024 * s, c, { seg: 6, sy: 1.25, bot: mul(c, 0.75) }); g.c(1); }

// ------------------------------------------------------------------ dishes
const DISH = {
  turkey: [[0.7, 0.3, 0.48], (g) => { const y = platter(g, 0, 0, 0, 0.22, MAT.gold, 1.45); fowl(g, 0, y, 0, 1.45); garnish(g, 0.24, 0.15, y, 12, [C.potato, C.carrot, C.leaf], 0.03); }],
  chickens: [[0.6, 0.22, 0.4], (g) => { const y = platter(g, 0, 0, 0, 0.19, MAT.silver, 1.5); fowl(g, -0.12, y, 0, 0.95, 0.3); fowl(g, 0.12, y, 0.01, 0.95, 2.9); garnish(g, 0.22, 0.13, y, 8, [C.leaf, C.potato]); }],
  beef: [[0.6, 0.22, 0.4], (g) => {
    const y = platter(g, 0, 0, 0, 0.2, MAT.silver, 1.5);
    g.m(MAT.glaze); lump(g, -0.08, y, 0, 0.14, 0.1, 0.1, C.roastD, C.roast, { sq: 0.7, amp: 0.08, nu: 12 });
    if (!lo(g)) for (let i = 0; i < 4; i++) slice(g, 0.1 + i * 0.032, y + 0.012 + i * 0.009, 0, 0.065, 0.08, 0.1 * i, C.meat, C.roastD, 0.3);
    garnish(g, 0.23, 0.14, y, 10, [C.crust, C.leaf, C.potato]);
  }],
  ham: [[0.6, 0.26, 0.4], (g) => { const y = platter(g, 0, 0, 0, 0.2, MAT.gold, 1.45); hamJoint(g, -0.04, y - 0.01, 0, 1.15); garnish(g, 0.22, 0.14, y, 10, [C.orange, C.jam, C.leaf], 0.022); }],
  pie: [[0.44, 0.16, 0.44], (g) => { const y = platter(g, 0, 0, 0, 0.21, MAT.pewter); pie(g, 0, y, 0, 0.17, 0.09); }],
  pies: [[0.6, 0.24, 0.4], (g) => { const y = platter(g, 0, 0, 0, 0.19, MAT.silver, 1.5); pie(g, -0.11, y, 0, 0.11, 0.065, { fill: C.jam }); raisedPie(g, 0.12, y, 0.01, 0.1, 0.13); }],
  gamepie: [[0.6, 0.3, 0.42], (g) => { const y = platter(g, 0, 0, 0, 0.21, MAT.gold, 1.4); raisedPie(g, 0, y, 0, 0.16, 0.18, 1.35); garnish(g, 0.25, 0.17, y, 10, [C.leaf, C.leafL], 0.025); }],
  bread: [[0.6, 0.22, 0.36], (g) => {
    const y = boardG(g, 0.58, 0.34);
    loaf(g, -0.15, y, 0.01, 1.1, 0.4, 0); loaf(g, 0.08, y, -0.08, 1, 0.1, 1); loaf(g, 0.1, y, 0.07, 0.9, -0.15, 1);
    for (let i = 0; i < 3; i++) loaf(g, 0.0 + i * 0.09, y + 0.06, (i % 2) * 0.02, 1.1, i, 2);
  }],
  rolls: [[0.44, 0.2, 0.34], (g) => {
    const y = basketG(g, 0, 0, 0, 0.16, 0.1, 1.3);
    g.m(MAT.linen).c(0.85); rev(g, [[0.15, 0], [0.175, 0.04], [0.12, 0.02], [0, 0.01]], { y: y - 0.01, seg: 12, sx: 1.3, mod: (a) => 1 + 0.08 * Math.sin(a * 5) }); g.c(1);
    for (let i = 0; i < 7; i++) { const a = (i / 7) * TAU; loaf(g, Math.cos(a) * 0.12, y, Math.sin(a) * 0.08, 1.1, a, 2); }
    loaf(g, 0.04, y + 0.045, 0, 1.15, 1, 2); loaf(g, -0.05, y + 0.045, 0.01, 1.05, 2, 2);
  }],
  potatoes: [[0.38, 0.22, 0.38], (g) => { const y = bowlG(g, 0, 0, 0, 0.18, 0.1, MAT.silver); heap(g, 0, y - 0.01, 0, 0.16, 0.16, 0.12, 18, 0.036, [C.potato, C.crust, C.crustL], { mat: MAT.glaze, sx: 1.2 }); }],
  peas: [[0.32, 0.16, 0.32], (g) => { const y = bowlG(g, 0, 0, 0, 0.15, 0.09, MAT.gold); heap(g, 0, y - 0.01, 0, 0.13, 0.13, 0.07, 34, 0.014, [C.pea, hex('#6f9a30')], { seg: 4, mat: MAT.glaze }); }],
  carrots: [[0.34, 0.16, 0.34], (g) => {
    const y = bowlG(g, 0, 0, 0, 0.16, 0.08, MAT.silver);
    g.m(MAT.glaze); lump(g, 0, y - 0.02, 0, 0.135, 0.05, 0.135, mul(C.carrot, 0.5), mul(C.carrot, 0.75), { flat: 0.2, nu: 10, nv: 3 });
    if (lo(g)) return;
    for (let i = 0; i < (mid(g) ? 8 : 12); i++) { const a = g.R() * TAU, d = Math.sqrt(g.R()) * 0.1, x = Math.cos(a) * d, z = Math.sin(a) * d, b = g.R() * TAU, L = 0.05, yy = y + 0.045 - d * 0.3 + g.R() * 0.015; g.m(MAT.glaze); stick(g, [x - Math.cos(b) * L, yy, z - Math.sin(b) * L], [x + Math.cos(b) * L, yy + g.R.range(-0.01, 0.015), z + Math.sin(b) * L], 0.015, 0.008, C.carrot, hex('#d88030'), { k: 1, seg: 5 }); }
  }],
  mash: [[0.34, 0.18, 0.34], (g) => { const y = bowlG(g, 0, 0, 0, 0.16, 0.1, MAT.pewter); g.m(MAT.soft); lump(g, 0, y - 0.02, 0, 0.14, 0.075, 0.14, mul(C.mash, 0.75), C.mash, { amp: 0.12, flat: 0.2, nu: 12, mod: (a, t) => 1 + 0.06 * Math.sin(a * 3 + t * 12) }); if (!lo(g)) { g.m(MAT.glaze).c(C.butter).bx(-0.01, y + 0.06, -0.015, 0.03, y + 0.078, 0.015, 'y'); g.c(1); } }],
  greens: [[0.34, 0.2, 0.34], (g) => { const y = bowlG(g, 0, 0, 0, 0.16, 0.1, MAT.china); heap(g, 0, y - 0.01, 0, 0.14, 0.14, 0.1, 20, 0.03, [C.leaf, C.leafD, C.leafL], { sx: 1.3, sy: 0.7 }); }],
  fruit: [[0.42, 0.42, 0.42], (g) => {
    const y = bowlG(g, 0, 0, 0, 0.19, 0.08, MAT.gold, 0.12), cols = [C.apple, C.appleG, C.orange, C.apple, C.pear];
    g.m(MAT.fruit); lump(g, 0, y - 0.02, 0, 0.15, 0.08, 0.15, mul(C.apple, 0.5), mul(C.orange, 0.6), { flat: 0.2, nu: 8, nv: 3, vary: 0 });
    for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU; apple(g, Math.cos(a) * 0.125, y, Math.sin(a) * 0.125, 0.043, cols[i % 5], false); }
    for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU + 0.4; apple(g, Math.cos(a) * 0.065, y + 0.06, Math.sin(a) * 0.065, 0.043, cols[(i + 2) % 5], i % 2 === 0); }
    pear(g, 0, y + 0.11, 0, 1.1);
    grapes(g, 0.12, y + 0.08, 0.08, C.grape, [0.6, -0.7, 0.5]); grapes(g, -0.12, y + 0.08, -0.06, C.grapeG, [-0.6, -0.7, -0.4]);
  }],
  cheese: [[0.5, 0.16, 0.34], (g) => {
    const y = boardG(g, 0.48, 0.32);
    wedge(g, -0.12, y, 0, 0.12, 0.09, 4.8, PI, C.cheese, C.rind);
    wedge(g, 0.05, y, -0.07, 0.12, 0.065, 0.7, 0.3, C.cream, C.crumb);
    wedge(g, 0.07, y, 0.08, 0.1, 0.055, 0.8, -0.4, hex('#e0c070'), C.jam);
    grapes(g, -0.02, y + 0.03, 0.1, C.grape, [1, 0, 0.2], 10);
  }],
  cake: [[0.4, 0.5, 0.4], (g) => { const y = standG(g, 0, 0, 0, 0.19, 0.1); cakeTier(g, 0, y, 0, 0.15, 0.11, C.cream, C.jam, 3); }],
  cake2: [[0.36, 0.36, 0.36], (g) => { const y = standG(g, 0, 0, 0, 0.17, 0.08, MAT.gold); cakeTier(g, 0, y, 0, 0.135, 0.1, hex('#c89a90'), C.choc, 2); }],
  jelly: [[0.54, 0.22, 0.36], (g) => { const y = platter(g, 0, 0, 0, 0.18, MAT.silver, 1.5); jellyG(g, -0.11, y, 0, 0.09, 0.18, C.jelly); jellyG(g, 0.11, y, 0, 0.09, 0.16, C.jellyG); }],
  tarts: [[0.56, 0.08, 0.38], (g) => { const y = platter(g, 0, 0, 0, 0.18, MAT.gold, 1.5); for (let i = 0; i < 8; i++) tart(g, -0.165 + (i % 4) * 0.11, y, i < 4 ? -0.055 : 0.055, 0.046, [C.jam, hex('#d09a20'), C.choc, C.treacle][i % 4]); }],
  treacle: [[0.44, 0.1, 0.44], (g) => { const y = platter(g, 0, 0, 0, 0.21, MAT.gold); pie(g, 0, y, 0, 0.17, 0.045, { fill: C.treacle }); }],
  pudding: [[0.38, 0.26, 0.38], (g) => { const y = platter(g, 0, 0, 0, 0.18, MAT.silver); puddingG(g, 0, y, 0, 0.12); }],
  sausages: [[0.54, 0.14, 0.36], (g) => {
    const y = platter(g, 0, 0, 0, 0.18, MAT.pewter, 1.5); g.m(MAT.glaze);
    const n = lo(g) ? 5 : mid(g) ? 10 : 12;
    for (let i = 0; i < n; i++) { const L = i < 8 ? 0 : i < 12 ? 1 : 2, j = L === 0 ? i - 3.5 : L === 1 ? i - 9.5 : i - 12.5, x = j * (lo(g) ? 0.07 : 0.042); stick(g, [x, y + 0.018 + L * 0.032, -0.075], [x + g.R.range(-0.02, 0.02), y + 0.018 + L * 0.032, 0.075], 0.02, 0.02, C.sausage, C.roastD, { k: 2, seg: 5, band: 9 }); }
  }],
  stew: [[0.5, 0.3, 0.36], (g) => {
    tureenG(g, 0, 0, 0, MAT.copper, 1.15, C.stew);
    if (lo(g)) return;
    g.m(MAT.glaze); for (let i = 0; i < 12; i++) { const a = g.R() * 6, d = g.R() * 0.12; blob(g, Math.cos(a) * d * 1.3, 0.175, Math.sin(a) * d, 0.02, g.R.pick([C.roastD, C.carrot, C.potato]), { seg: 5, sy: 0.6, open: true }); }
    g.c(1).m(MAT.silver).rod([0.05, 0.17, 0], [0.22, 0.33, 0.05], 0.007, 0.007, 4);
  }],
  tureen: [[0.56, 0.36, 0.36], (g) => tureenG(g, 0, 0, 0, MAT.oldsilver, 1.15)],
  fish: [[0.64, 0.12, 0.36], (g) => {
    const y = platter(g, 0, 0, 0, 0.17, MAT.silver, 1.8);
    fish(g, 0, y, -0.04, 0.48, 0.05, hex('#b06a48'), hex('#d8a080')); fish(g, 0.02, y, 0.06, 0.4, PI - 0.1, C.fish);
    if (!lo(g)) { g.m(MAT.fruit).c(C.lemon); for (let i = 0; i < 4; i++) g.cyl(-0.15 + i * 0.09, y + 0.005, 0.12 - (i % 2) * 0.24, 0.024, 0.024, 0.008, 8); g.c(1); }
  }],
  chops: [[0.6, 0.14, 0.4], (g) => {
    const y = platter(g, 0, 0, 0, 0.2, MAT.gold, 1.5), n = lo(g) ? 4 : mid(g) ? 7 : 11;
    for (let i = 0; i < n; i++) { const L = i < 7 ? 0 : 1, a = (i / 7) * TAU, x = Math.cos(a) * (L ? 0.08 : 0.16), z = Math.sin(a) * (L ? 0.04 : 0.09); g.m(MAT.glaze); lump(g, x, y + L * 0.035, z, 0.065, 0.024, 0.045, C.roastD, C.roast, { yaw: a * 1.3, seed: i, sq: 0.7, nu: 7, nv: 3, vary: 0 }); if (!lo(g)) g.m('bone').rod([x, y + L * 0.035 + 0.02, z], [x * 1.35, y + L * 0.035 + 0.03, z * 1.4], 0.007, 0.008, 4, false); }
  }],
  trifle: [[0.36, 0.28, 0.36], (g) => {
    const y = bowlG(g, 0, 0, 0, 0.17, 0.11, MAT.gold, 0.06);
    g.m(MAT.soft); lump(g, 0, y - 0.01, 0, 0.15, 0.08, 0.15, mul(C.cream, 0.85), C.cream, { flat: 0.2, amp: 0.1, nu: 12, vary: 0 });
    if (!lo(g)) { g.m(MAT.fruit); for (let i = 0; i < 10; i++) { const a = i * 2.4, d = 0.02 + (i / 10) * 0.1; blob(g, Math.cos(a) * d, y + 0.085 - d * 0.45, Math.sin(a) * d, 0.018, i % 3 ? C.berry : C.jam, { seg: 5, sy: 1.1, open: true }); } g.c(1); }
  }],
  pastries: [[0.56, 0.1, 0.38], (g) => { const y = platter(g, 0, 0, 0, 0.18, MAT.silver, 1.5); for (let i = 0; i < 6; i++) croissant(g, -0.14 + (i % 3) * 0.14, y, i < 3 ? -0.06 : 0.06, i * 1.3, 1.15); croissant(g, 0, y + 0.04, 0, 0.5, 1.1); }],
  eggs: [[0.56, 0.08, 0.38], (g) => {
    const y = platter(g, 0, 0, 0, 0.18, MAT.pewter, 1.5);
    for (let i = 0; i < 5; i++) { const x = -0.15 + (i % 3) * 0.1 + (i > 2 ? 0.05 : 0), z = i > 2 ? 0.05 : -0.05; g.m(MAT.glaze); lump(g, x, y, z, 0.05, 0.008, 0.045, C.egg, C.egg, { amp: 0.15, flat: 0.2, seed: i, nu: 8, nv: 2, vary: 0 }); blob(g, x, y + 0.01, z, 0.018, C.yolk, { seg: 6, sy: 0.7, open: true }); }
    g.m(MAT.glaze).c(C.bacon || hex('#a04a34')); for (let i = 0; i < 4; i++) g.bx(0.13 + i * 0.025, y, -0.07, 0.15 + i * 0.025, y + 0.01 + i * 0.004, 0.07, 'y'); g.c(1);
  }],
  // ---- mountains of food
  breadheap: [[0.9, 0.5, 0.7], (g) => {
    const y = basketG(g, 0, 0, 0, 0.32, 0.16, 1.3, { seg: 16 });
    g.m(MAT.crust); lump(g, 0, y - 0.04, 0, 0.36, 0.2, 0.27, mul(C.crustD, 0.6), C.crustD, { nu: 10, nv: 3, flat: 0.2 });
    const R = g.R;
    for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU; loaf(g, Math.cos(a) * 0.28, y - 0.02, Math.sin(a) * 0.2, 1.1, a + 1.57, i % 3 === 0 ? 3 : 0, R.range(0.8, 1.1)); }
    for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU + 0.5; loaf(g, Math.cos(a) * 0.15, y + 0.1, Math.sin(a) * 0.1, 1.1, a, i % 2 ? 1 : 0, R.range(0.8, 1.1)); }
    loaf(g, 0, y + 0.19, 0, 1.1, 0.3, 4);
    for (let i = 0; i < 3; i++) loaf(g, Math.cos(i * 2.1) * 0.2, y + 0.08, Math.sin(i * 2.1) * 0.15, 1.15, i * 2.1 + 1.57, 3, 0.95);
  }],
  cheesetower: [[0.6, 0.6, 0.6], (g) => {
    const y = boardG(g, 0.56, 0.5, 0, MAT.oak);
    wheel(g, 0, y, 0, 0.24, 0.16, C.rind, C.cheese, { seg: 16 });
    wheel(g, 0.02, y + 0.16, 0.01, 0.19, 0.14, hex('#9a3a24'), C.cheese);
    wheel(g, -0.01, y + 0.3, 0, 0.14, 0.12, hex('#c8b890'), C.cream);
    wedge(g, -0.04, y + 0.42, 0, 0.12, 0.08, 1.2, 0.5, C.cheese, C.rind);
    grapes(g, 0.12, y + 0.33, 0.08, C.grape, [0.5, -0.8, 0.4], 12, 1.2);
    apple(g, -0.2, y, 0.18, 0.04, C.appleG, false); apple(g, 0.2, y, -0.18, 0.04, C.apple, false);
  }],
  fruitheap: [[0.7, 0.75, 0.7], (g) => {
    const y = bowlG(g, 0, 0, 0, 0.32, 0.12, MAT.silver, 0.16, { seg: 20 }), cols = [C.apple, C.orange, C.appleG, C.plum, C.lemon, C.apple];
    g.m(MAT.fruit); lump(g, 0, y - 0.03, 0, 0.24, 0.24, 0.24, mul(C.apple, 0.3), mul(C.apple, 0.45), { flat: 0.2, nu: 8, nv: 3, vary: 0 });
    const rings = lo(g) ? [[0.22, 0.0, 8], [0.1, 0.16, 4]] : [[0.24, 0.0, 12], [0.19, 0.08, 10], [0.13, 0.16, 7], [0.06, 0.23, 4]];
    rings.forEach(([r, h, n], j) => { for (let i = 0; i < n; i++) { const a = (i / n) * TAU + j; apple(g, Math.cos(a) * r, y + h, Math.sin(a) * r, 0.064, cols[(i + j * 2) % 6], false); } });
    // pineapple crown
    g.m(MAT.crust); lump(g, 0, y + 0.27, 0, 0.06, 0.09, 0.06, C.crustD, C.cheese, { nu: 10, nv: 5, flat: 0.8, mod: (a, t) => 1 + 0.08 * Math.sin(a * 5 + t * 20) });
    g.m(MAT.leaf); for (let i = 0; i < 7; i++) leaf(g, [0, y + 0.42, 0], [Math.cos(i) * 0.5, 1, Math.sin(i) * 0.5], 0.16, 0.02, C.leafD, C.leafL, { droop: 0.3 }); g.c(1);
    for (let i = 0; i < 3; i++) { const a = i * 2.1 + 0.4; grapes(g, Math.cos(a) * 0.26, y + 0.08, Math.sin(a) * 0.26, i % 2 ? C.grape : C.grapeG, [Math.cos(a) * 0.6, -0.8, Math.sin(a) * 0.6], 9, 1.3); }
  }],
  pieheap: [[0.7, 0.45, 0.6], (g) => {
    const y = platter(g, 0, 0, 0, 0.3, MAT.pewter, 1.15);
    for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU; raisedPie(g, Math.cos(a) * 0.19, y, Math.sin(a) * 0.16, 0.1, 0.11, 1, 10); }
    for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU + 0.6; raisedPie(g, Math.cos(a) * 0.1, y + 0.12, Math.sin(a) * 0.09, 0.09, 0.1, 1, 10); }
    pie(g, 0, y + 0.23, 0, 0.12, 0.07);
  }],
  epergne: [[0.6, 0.8, 0.6], (g) => { // three-tier sweet stand
    g.m(MAT.gold); rev(g, [[0.1, 0], [0.03, 0.05], [0.02, 0.7], [0.04, 0.74], [0, 0.8]], { seg: 8 });
    [[0.28, 0.08, 8], [0.2, 0.32, 6], [0.13, 0.54, 4]].forEach(([r, h, n], j) => {
      platter(g, 0, h, 0, r, MAT.gold);
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU + j, x = Math.cos(a) * r * 0.72, z = Math.sin(a) * r * 0.72;
        if (j === 0) { g.m(MAT.crust).c(C.crust); rev(g, [[0.03, 0], [0.04, 0.04]], { x, y: h + 0.01, z, seg: 7, keep: true }); g.m(MAT.soft); rev(g, [[0.042, 0.04], [0.03, 0.07], [0, 0.1]], { x, y: h + 0.01, z, seg: 7, keep: true, crease: 89, col: () => [C.cream, hex('#d8a0a0'), C.choc][i % 3] }); }
        else if (j === 1) tart(g, x, h + 0.01, z, 0.04, i % 2 ? C.jam : C.lemon);
        else { g.m(MAT.soft); blob(g, x, h + 0.03, z, 0.03, [hex('#d8a0a8'), hex('#b8c890'), C.lemon][i % 3], { seg: 6, sy: 0.6 }); }
      }
      g.c(1);
    });
  }],
  boar: [[1.1, 0.45, 0.6], (g) => { // roast suckling pig on a great charger
    const y = platter(g, 0, 0, 0, 0.3, MAT.gold, 1.8, { seg: 22 });
    g.m(MAT.glaze);
    lump(g, 0.05, y + 0.02, 0, 0.3, 0.15, 0.16, C.roastD, C.roast, { nu: 14, nv: 7, flat: 0.7, sq: 0.85 });
    lump(g, -0.3, y + 0.04, 0, 0.13, 0.11, 0.11, C.roastD, C.roast, { nu: 10, nv: 5, flat: 0.7 });
    stick(g, [-0.38, y + 0.13, 0], [-0.48, y + 0.11, 0], 0.06, 0.045, C.roast, C.roastD, { k: 2, seg: 8, blunt: true });
    for (const e of [-1, 1]) {
      g.m(MAT.glaze);
      stick(g, [-0.28, y + 0.24, e * 0.06], [-0.32, y + 0.31, e * 0.1], 0.035, 0.005, C.roastD, C.roast, { k: 1, sz: 0.5 });
      stick(g, [-0.12, y + 0.08, e * 0.12], [-0.36, y + 0.04, e * 0.14], 0.05, 0.03, C.roastD, C.roast, { k: 2 });
      lump(g, 0.24, y + 0.02, e * 0.13, 0.11, 0.09, 0.06, C.roastD, C.roast, { nu: 8, nv: 4 });
      stick(g, [0.26, y + 0.06, e * 0.16], [0.44, y + 0.04, e * 0.15], 0.04, 0.025, C.roastD, C.roast, { k: 1 });
    }
    apple(g, -0.51, y + 0.06, 0, 0.045, C.apple);
    garnish(g, 0.45, 0.23, y, 16, [C.apple, C.leaf, C.potato, C.orange], 0.035);
  }],
  // ---- tableware groups
  plates: [[0.3, 0.3, 0.3], (g) => stack(g, 0, 0, 0, 0.14, 14, MAT.gold)],
  plates2: [[0.3, 0.2, 0.3], (g) => stack(g, 0, 0, 0, 0.14, 9, MAT.china)],
  plates3: [[0.62, 0.36, 0.34], (g) => { stack(g, -0.15, 0, 0, 0.14, 16, MAT.gold); stack(g, 0.15, 0, 0.02, 0.14, 10, MAT.gold); stack(g, 0.15, 0.2, 0.02, 0.1, 5, MAT.gold); }],
  bowls: [[0.3, 0.26, 0.3], (g) => { g.m(MAT.china); const P = [[0.06, 0]]; for (let i = 0; i < 4; i++) P.push([0.13, 0.08 + i * 0.045], [0.11, 0.09 + i * 0.045]); P.push([0.06, 0.19], [0, 0.18]); rev(g, P, { seg: 12, crease: 40, keep: true }); }],
  goblets: [[0.56, 0.2, 0.36], (g) => { // tray of goblets
    g.m(MAT.oak).bb(0, 0.012, 0, 0.54, 0.024, 0.34, 0.006, { skip: 'y' });
    for (const s of [-1, 1]) { g.bx(-0.27, 0.02, s * 0.165 - 0.008, 0.27, 0.05, s * 0.165 + 0.008, 'y'); g.bx(s * 0.265 - 0.008, 0.02, -0.17, s * 0.265 + 0.008, 0.05, 0.17, 'y'); }
    for (let i = 0; i < 8; i++) gobletG(g, -0.18 + (i % 4) * 0.12, 0.024, i < 4 ? -0.075 : 0.075, MAT.gold, i % 3 ? [0.55, 0.2, 0.02] : null);
  }],
  jugs: [[0.5, 0.34, 0.3], (g) => { jugG(g, -0.12, 0, 0, MAT.gold, 1.15, 0.4); jugG(g, 0.1, 0, -0.04, MAT.silver, 1.0, 2.2); gobletG(g, 0.14, 0, 0.1, MAT.gold); gobletG(g, 0.02, 0, 0.11, MAT.gold, [0.3, 0.02, 0.03]); }],
  jug: [[0.2, 0.3, 0.17], (g) => jugG(g, 0, 0, 0, MAT.gold)],
  setting: [[0.44, 0.2, 0.34], (g) => { // one place setting, diner at +z
    platter(g, 0, 0, 0.02, 0.13, MAT.gold, 1, { seg: 14 });
    gobletG(g, 0.15, 0, -0.12, MAT.gold);
    if (!lo(g)) { g.m(MAT.gold); for (const s of [-1, 1]) g.bx(s * 0.17 - 0.008, 0, -0.07, s * 0.17 + 0.008, 0.008, 0.11, 'y'); g.m(MAT.linen).c(0.9); g.bx(-0.04, 0.008, -0.05, 0.04, 0.025, 0.09, 'y'); g.c(1); }
  }],
  cloche: [[0.44, 0.26, 0.44], (g) => { const y = platter(g, 0, 0, 0, 0.21, MAT.oldsilver); g.m(MAT.oldsilver); rev(g, [[0.17, 0], [0.165, 0.06], [0.13, 0.14], [0.06, 0.19], [0.015, 0.2], [0.03, 0.225], [0, 0.24]], { y, seg: 16, crease: 80 }); }],
};
export function stack(g, x, y, z, r, n, mat) {
  g.m(mat);
  const h = n * 0.018, P = [[r * 0.7, 0]];
  if (lo(g)) P.push([r, 0.02], [r, h], [r * 0.7, h - 0.01], [0, h - 0.01]);
  else { const k = Math.min(n, mid(g) ? 3 : 5); for (let i = 0; i < k; i++) { const yy = (h * (i + 1)) / k; P.push([r, yy - h / k * 0.3], [r * 0.9, yy]); } P.push([r, h + 0.012], [r * 0.7, h], [0, h]); }
  rev(g, P, { x, y, z, seg: 12, crease: 30, keep: true });
}

export const MAINS = ['turkey', 'chickens', 'beef', 'ham', 'pie', 'pies', 'stew', 'fish', 'sausages', 'chops', 'gamepie', 'turkey', 'beef'];
export const SIDES = ['bread', 'rolls', 'potatoes', 'peas', 'carrots', 'mash', 'cheese', 'potatoes', 'greens', 'rolls'];
export const SWEETS = ['fruit', 'cake', 'cake2', 'jelly', 'tarts', 'pudding', 'trifle', 'treacle', 'pastries'];
export const HEAPS = ['breadheap', 'cheesetower', 'fruitheap', 'pieheap', 'epergne', 'boar'];
export const WARE = ['plates', 'plates2', 'plates3', 'bowls', 'goblets', 'jugs', 'tureen', 'cloche'];
export const dishSize = (n) => DISH[n][0];
export const dishGeo = (g, n) => DISH[n][1](g);

export function registerFood(K) {
  for (const [n, [size, fn]] of Object.entries(DISH)) {
    const big = HEAPS.includes(n);
    if (ALIAS[n]) continue;
    K.def('dom_' + n, (g) => { cheap(g, big ? 0.85 : 0.9, fn); g.c(1); }, { size, dist: big ? 75 : 50, cap: 128, cast: false, kind: 'prop' });
  }
  for (const n of Object.keys(RUNS)) K.def('dom_' + n, (g) => { runGeo(g, n); g.c(1); }, { size: [2.5, 0.5, 1.3], dist: 80, cap: 64, cast: false });
}
export function runGeo(g, n, det = 0.8) {
  g.det = det; g.bulk = true;
  RUNS[n].forEach(([d, x, z, a = 0, s = 1], i) => g.in(x, 0, z, a, () => (BULK[d] || DISH[d][1])(g, i), s));
  g.bulk = false; g.det = 0;
}

// ------------------------------------------------------------------ cheap, generous dishes for crowding the long tables
const plate = (g, r, sx, mat) => { g.m(mat); rev(g, lo(g) ? [[r, 0.03], [0, 0.01]] : [[r * 0.75, 0], [r, 0.035], [r * 0.78, 0.014], [0, 0.012]], { seg: 18, sx, keep: true, crease: 60 }); return 0.012; };
const mound = (g, r, h, mat, cols, n = 9, br = 0.05) => {
  g.m(mat); rev(g, lo(g) ? [[r * 0.5, 0], [r, h * 0.5]] : [[r * 0.5, 0], [r * 0.88, h * 0.22], [r, h * 0.5], [r * 0.92, h * 0.46]], { seg: 16, keep: true, crease: 70 });
  g.m(MAT.glaze); lump(g, 0, h * 0.4, 0, r * 0.93, h * 0.5, r * 0.93, mul(cols[0], 0.5), mul(cols[0], 0.8), { nu: 14, nv: 3, flat: 0.1, amp: 0.1, vary: 0.3 });
  if (!lo(g)) for (let i = 0; i < n; i++) { const a = i * 2.4, d = Math.sqrt((i + 0.5) / n) * 0.82; blob(g, Math.cos(a) * d * r, h * 0.4 + h * 0.48 * Math.sqrt(1 - d * d), Math.sin(a) * d * r, br * (0.85 + 0.3 * ((i * 0.618) % 1)), mul(cols[i % cols.length], 0.85 + 0.25 * ((i * 0.37) % 1)), { seg: 6, open: true, sx: 1.15 }); }
  g.c(1);
};
const board = (g, w, d, mat) => { g.m(mat).c(0.8); g.bx(-w / 2, 0, -d / 2, w / 2, 0.035, d / 2, 'y'); g.c(1); return 0.035; };
const BULK = {
  bird: (g, i) => { const y = plate(g, 0.3, 1.4, i % 2 ? MAT.gold : MAT.silver); fowl(g, 0, y, 0, 2.3); g.m(MAT.glaze); if (!lo(g)) for (let k = 0; k < 8; k++) { const a = (k / 8) * TAU; blob(g, Math.cos(a) * 0.34, 0.05, Math.sin(a) * 0.23, 0.045, [C.potato, C.carrot, C.leaf][k % 3], { seg: 6, open: true }); } },
  joint: (g) => {
    const y = plate(g, 0.28, 1.4, MAT.silver); g.m(MAT.glaze); lump(g, -0.08, y, 0, 0.22, 0.16, 0.16, C.roastD, C.roast, { sq: 0.8, amp: 0.08, nu: 14, nv: 5 });
    if (lo(g)) return;
    g.m('rope').c(0.6); for (const x of [-0.16, -0.06, 0.03]) { const k = Math.sqrt(1 - ((x + 0.08) / 0.24) ** 2); g.tube(curve(5, (t) => { const a = t * PI; return [x, y + 0.04 + Math.sin(a) * 0.2 * (0.6 + 0.4 * k), Math.cos(a) * 0.165 * k]; }), 0.006, { seg: 3 }); } g.c(1);
    for (let k = 0; k < 3; k++) g.in(0.17 + k * 0.05, y + 0.01 + k * 0.022, 0, [0, 0, 0.25], () => { g.m(MAT.food); rev(g, [[0.08, 0], [0.08, 0.015], [0.068, 0.018], [0, 0.018]], { seg: 12, sz: 1.45, keep: true, col: [C.roastD, C.roastD, C.meat, mul(C.meat, 1.15)] }); });
  },
  gammon: (g) => { const y = plate(g, 0.28, 1.4, MAT.gold); hamJoint(g, -0.08, y - 0.02, 0, 1.9); g.m(MAT.glaze); if (!lo(g)) for (let k = 0; k < 6; k++) { const a = (k / 6) * TAU + 0.5; blob(g, Math.cos(a) * 0.32, 0.04, Math.sin(a) * 0.22, 0.035, k % 2 ? C.orange : C.leaf, { seg: 5, open: true }); } },
  spuds: (g) => mound(g, 0.24, 0.3, MAT.silver, [C.potato, C.crust, C.crustL], 11, 0.05),
  pea: (g) => mound(g, 0.2, 0.24, MAT.gold, [C.pea, hex('#6f9a30')], 12, 0.028),
  carr: (g) => mound(g, 0.21, 0.25, MAT.pewter, [C.carrot, hex('#d88030')], 10, 0.038),
  mashy: (g) => { mound(g, 0.22, 0.28, MAT.china, [mul(C.mash, 0.95)], 0); if (!lo(g)) { g.m(MAT.glaze).c(C.butter).bx(-0.03, 0.24, -0.03, 0.03, 0.27, 0.03, 'y'); g.c(1); } },
  apples: (g) => mound(g, 0.24, 0.32, MAT.copper, [C.apple, C.appleG, C.orange], 12, 0.058),
  loaves: (g) => { board(g, 0.72, 0.44, MAT.beech); loaf(g, -0.18, 0.035, -0.06, 1.5, 0.3, 0); loaf(g, 0.14, 0.035, -0.08, 1.4, 0.2, 3); loaf(g, 0.05, 0.035, 0.12, 1.3, -0.1, 1); loaf(g, -0.02, 0.17, -0.05, 1.3, 1, 0, 0.9); },
  buns: (g) => { g.m(MAT.wicker); rev(g, [[0.16, 0], [0.23, 0.07], [0.25, 0.14], [0.22, 0.12]], { seg: 16, sx: 1.25, keep: true, crease: 70 }); for (let k = 0; k < 7; k++) { const a = k * 1.05, d = k === 6 ? 0 : 0.14; g.m(MAT.crust); lump(g, Math.cos(a) * d * 1.25, k === 6 ? 0.2 : 0.1, Math.sin(a) * d, 0.085, 0.065, 0.08, C.crust, C.crustD, { nu: 9, nv: 3, flat: 0.3, vary: 0.1 }); } },
  tart: (g) => { const y = plate(g, 0.27, 1, MAT.pewter); pie(g, 0, y, 0, 0.23, 0.12, { seg: 18, deco: false }); },
  pork: (g) => { const y = plate(g, 0.26, 1.3, MAT.gold); raisedPie(g, -0.1, y, 0, 0.16, 0.2, 1.2, 16); raisedPie(g, 0.2, y, 0.04, 0.1, 0.13, 1, 12); },
  fromage: (g) => { board(g, 0.6, 0.44, MAT.oak); wheel(g, -0.1, 0.035, 0, 0.18, 0.13, C.rind, C.cheese, { seg: 16 }); wheel(g, -0.1, 0.165, 0, 0.12, 0.1, hex('#9a3a24')); wedge(g, 0.1, 0.035, 0.05, 0.18, 0.1, 0.8, 0.2, C.cream, C.crumb); },
  pot: (g) => { tureenG(g, 0, 0, 0, MAT.copper, 1.5, C.stew); if (!lo(g)) { g.m(MAT.glaze); for (let k = 0; k < 9; k++) { const a = k * 2.4, d = 0.16 * Math.sqrt((k + 0.5) / 9); blob(g, Math.cos(a) * d * 1.3, 0.228, Math.sin(a) * d, 0.03, [C.roastD, C.carrot, C.potato][k % 3], { seg: 5, sy: 0.6, open: true }); } g.c(1); } },
  ewer: (g, i) => { jugG(g, 0, 0, 0, i % 2 ? MAT.gold : MAT.silver, 1.5, 0, null, true); gobletG(g, 0.16, 0, 0.1, MAT.gold, undefined, 1.3); gobletG(g, 0.05, 0, 0.18, MAT.gold, undefined, 1.3); },
  stackp: (g, i) => { stack(g, 0, 0, 0, 0.17, 14, i % 2 ? MAT.gold : MAT.china); },
  dome: (g) => { const y = plate(g, 0.26, 1, MAT.oldsilver); g.m(MAT.oldsilver); rev(g, [[0.22, 0], [0.21, 0.1], [0.15, 0.2], [0.03, 0.26], [0.04, 0.3], [0, 0.32]], { y, seg: 18, crease: 80, keep: true }); },
  gateau: (g, i) => { const y = standG(g, 0, 0, 0, 0.25, 0.14, MAT.gold); cakeTier(g, 0, y, 0, 0.21, 0.15, i % 2 ? C.cream : hex('#c89a90'), i % 2 ? C.jam : C.choc, 2); },
  wobble: (g, i) => { const y = plate(g, 0.24, 1.3, MAT.silver); jellyG(g, -0.13, y, 0, 0.12, 0.25, i % 2 ? C.jelly : C.jellyO); jellyG(g, 0.13, y, 0, 0.12, 0.22, C.jellyG); },
  pud: (g) => { const y = plate(g, 0.23, 1, MAT.gold); puddingG(g, 0, y, 0, 0.17); },
  flan: (g, i) => { const y = plate(g, 0.27, 1, MAT.silver); g.m(MAT.crust); rev(g, [[0.2, 0], [0.24, 0.08], [0.21, 0.085]], { y, seg: 18, keep: true, col: () => C.crust }); g.m(MAT.glaze).c([C.jam, C.treacle, C.lemon, C.choc][i % 4]); g.disc(0, y + 0.075, 0, 0.215, 14); if (!lo(g)) { g.m(MAT.crust).c(C.crustL); for (const q of [-0.08, 0, 0.08]) { const L = Math.sqrt(0.2 * 0.2 - q * q); g.hrect(-L, q - 0.015, L, q + 0.015, y + 0.079); g.hrect(q - 0.015, -L, q + 0.015, L, y + 0.081); } } g.c(1); },
  cups: (g) => { board(g, 0.64, 0.4, MAT.oak); for (let k = 0; k < 6; k++) gobletG(g, -0.2 + (k % 3) * 0.2, 0.035, k < 3 ? -0.09 : 0.09, MAT.gold, undefined, 1.3); },
};
/** Crowded 2.5 m stretches of feast table. */
const RUNS = {
  run_a: [['bird', -0.7, -0.2, 0.1], ['spuds', 0.1, -0.36], ['pea', 0.05, 0.3], ['joint', 0.75, 0.1, 1.3, 0.95], ['buns', -0.6, 0.38, 0.1], ['ewer', 0.75, -0.45, 1], ['stackp', -1.08, 0.42, 0, 0.9]],
  run_b: [['gammon', 0.6, 0.22, 3.0], ['pork', -0.55, -0.28, 0.1, 1.1], ['mashy', -0.05, 0.36], ['loaves', 0.5, -0.38, 0, 0.95], ['carr', -0.8, 0.36], ['ewer', 1.1, -0.1, 2, 0.9], ['tart', -1.0, -0.3, 0, 0.8]],
  run_c: [['pot', -0.75, 0.2, 0.2], ['joint', 0.15, -0.28, 0], ['buns', 0.2, 0.36, 0.1], ['tart', 0.95, 0.25, 0, 1.05], ['spuds', 0.9, -0.36], ['stackp', -0.3, 0.45], ['pea', -0.8, -0.4]],
  run_d: [['bird', 0.6, -0.2, 3.2, 0.95], ['fromage', -0.7, -0.32, 0.1, 1.1], ['loaves', -0.75, 0.32, -0.05, 0.95], ['mashy', 0.0, 0.35], ['carr', -0.1, -0.3], ['ewer', 0.95, 0.35, 0.5], ['buns', 0.5, 0.42, 0, 0.8]],
  run_s: [['gateau', -0.8, -0.2, 0, 1.15], ['wobble', 0.1, 0.3, 0.1], ['flan', 0.0, -0.35], ['pud', 0.85, 0.28, 0, 1.1], ['apples', 0.8, -0.32], ['flan', -0.75, 0.4, 0, 0.85], ['ewer', -0.35, 0.0, 1, 0.85]],
  run_t: [['gateau', 0.65, 0.15, 0, 1.25], ['wobble', -0.3, -0.32, 0.1], ['pud', -0.9, 0.3], ['flan', -0.15, 0.36], ['apples', -0.98, -0.35, 0, 0.9], ['flan', 0.6, -0.42, 0, 0.8], ['stackp', 1.1, -0.3, 0, 0.85]],
  run_w: [['stackp', -0.9, -0.35], ['stackp', -0.55, -0.4, 0, 0.9], ['cups', 0.2, 0.35, 0.05], ['pot', 0.15, -0.35], ['dome', 0.9, -0.25], ['ewer', -0.7, 0.3, 0.2, 1.1], ['dome', 0.95, 0.38, 0, 0.8], ['stackp', -0.3, 0.1, 0, 0.9]],
  run_k: [['loaves', -0.75, -0.33, 0.1, 1.1], ['pork', 0.25, -0.33], ['buns', -0.8, 0.35, 0, 1.1], ['tart', 0.0, 0.35], ['loaves', 0.85, 0.3, 0.3], ['tart', 0.95, -0.35, 0, 0.95]],
};
export const RUN_MAIN = ['run_a', 'run_b', 'run_c', 'run_d'], RUN_SWEET = ['run_s', 'run_t'];
