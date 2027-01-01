// Bespoke dormitory beds. Head at -z, foot at +z, origin on the floor at the bed centre.
import { PROF, TURN, v3, lerp, clamp, saturate, smoothstep, PI, TAU, noise2, bez, qbez, spline, arc2, circle2, opening, archHead, offset2, foil } from '../kit.js';
import { cusps, circleCW } from '../arch.js';
import * as P from '../props.js';
import { T, mul, cover, coverMap, curtain, tieBack, pillow, tassel, book, scarf, artQuad } from './dorm_kit.js';

export const BED = {
  gryffindor: { w: 1.25, l: 2.2, ph: 2.55, top: 0.6 },
  ravenclaw: { w: 1.22, l: 2.2, ph: 2.6, top: 0.6 },
  slytherin: { w: 1.25, l: 2.15, ph: 2.4, top: 0.62 },
  hufflepuff: { w: 1.08, l: 2.05, ph: 0, top: 0.56 },
};

function marks(k, B, h) {
  k.mark('seat', 0, 0, 0.05, { seat: 'bed', h: h || B.top });
  k.mark('col', 0, 0, 0, { sx: B.w + 0.1, sy: 0.6, sz: B.l + 0.1 });
}

function rails(k, B, y = 0.3, t = 0.05, hh = 0.18) {
  for (const s of [-1, 1]) { k.rb((s * B.w) / 2, y, 0, t, hh, B.l - 0.06, 0.01); k.rb(0, y, (s * B.l) / 2, B.w - 0.06, hh, t, 0.01); }
  k.keep(() => { k.occ(0.4); k.rectXZ(-B.w / 2, -B.l / 2, B.w / 2, B.l / 2, y - 0.02, -1); });
}
function mattress(k, B, y0 = 0.36, tint = 0.95) {
  const th = B.top - y0 - 0.03;
  k.m('linen', tint);
  k.rb(0, y0 + th / 2, 0, B.w - 0.06, th, B.l - 0.08, 0.06, 2, { skip: 'y', wear: 0 });
}
/** Bed skirt hiding the under-bed void. */
function skirt(k, B, mat, col, y1 = 0.4) {
  k.m(mat, col);
  const hw = B.w / 2 + 0.035, hl = B.l / 2 + 0.035;
  const side = (len, x, z, yaw) => k.tf(x, 0.04, z, yaw, () => k.drape(len, y1 - 0.04, { folds: Math.round(len * 6), amp: 0.01, nv: 1, res: 3, both: false }));
  side(B.l - 0.1, hw, 0, PI / 2); side(B.l - 0.1, -hw, 0, -PI / 2); side(B.w - 0.1, 0, hl, 0);
}

/** Turned-down sheet and pillows. */
function linen(k, B, zEdge, o = {}) {
  const hw = B.w / 2 - 0.01;
  k.m(o.mat || 'linen', o.tint ?? 1);
  cover(k, { hw: hw + 0.012, z0: zEdge - 0.03, z1: zEdge + 0.26, y: B.top + (o.lift ?? 0.025), drop: 0.16, dropF: 0, r: 0.06, nu: 16, nv: 4, wrinkle: 0.006, seed: o.seed || 2, puff: (x, z) => 0.012 * Math.sin(saturate((z - zEdge) / 0.28) * PI) + (o.puff ? o.puff(x, z) : 0) });
  const R = k.R, two = o.two ?? true;
  k.m(o.mat || 'linen', o.ptint ?? 1);
  if (two) {
    pillow(k, -0.02, B.top + 0.07, -B.l / 2 + 0.3, B.w * 0.72, 0.17, 0.44, [0.12, R.range(-0.06, 0.06), 0]);
    pillow(k, 0.03, B.top + 0.2, -B.l / 2 + 0.22, B.w * 0.66, 0.17, 0.42, [0.75, R.range(-0.1, 0.1), R.range(-0.05, 0.05)]);
  } else pillow(k, 0, B.top + 0.09, -B.l / 2 + 0.3, B.w * 0.7, 0.19, 0.46, [0.25, R.range(-0.1, 0.1), 0]);
}
function cushion(k, B, mat, col, x = 0.12, rot = 0.3) {
  k.m(mat, T(col)); pillow(k, x, B.top + 0.17, -B.l / 2 + 0.47, 0.4, 0.15, 0.38, [0.95, rot, 0.12]);
}
function bolster(k, B, mat, col) {
  const L = B.w - 0.3;
  k.m(mat, T(col));
  k.tf(0, B.top + 0.1, -B.l / 2 + 0.5, [0, 0, PI / 2], () => k.lathe2(0, -L / 2, 0, [[0, 0.02], [0.06, 0], [0.1, 0.04], [0.105, L / 2], [0.1, L - 0.04], [0.06, L], [0, L - 0.02]], { seg: 12, crease: 80 }));
}

/** Valance around the tester. */
function valance(k, B, o) {
  const y = B.ph + (o.dy ?? 0.04), h = o.h || 0.3, off = o.off ?? 0.06;
  const side = (len, x, z, yaw) => k.tf(x, y - h, z, yaw, () => {
    const n = Math.max(2, Math.round(len / (o.pitch || 0.42)));
    const hem = o.hem === 'swag' ? (u) => -0.1 * Math.sin(((u * n) % 1) * PI) + 0.06
      : o.hem === 'point' ? (u) => 0.1 * Math.abs(((u * n) % 1) * 2 - 1)
      : o.hem === 'tab' ? (u) => { const f = Math.abs(((u * n) % 1) * 2 - 1); return f > 0.8 ? 0.08 : 0.02 * f; }
      : (u) => 0.05 * (1 - Math.sin(((u * n) % 1) * PI));
    const swag = o.hem === 'swag', nu = n * (swag ? 10 : 6), nv = swag ? 4 : 2;
    const F = (u, v, dz = 0) => {
      const s = Math.sin(((u * n) % 1) * PI);
      const z = swag ? s * (0.035 * (1 - v * 0.6) + 0.008 * Math.sin(v * PI * 4)) : Math.sin(u * len * 22) * 0.006 * (1 - v);
      return [(u - 0.5) * len, lerp(hem(u), h, v), dz + z];
    };
    k.m(o.mat, o.col ?? 1);
    k.surf(nu, nv, (u, v) => F(u, v), { face: [0, 0, 1], uv: [len, h], pen: (u, v) => k.occ(swag ? 0.72 + 0.28 * Math.sin(((u * n) % 1) * PI) * (0.75 + 0.25 * Math.sin(v * PI * 4)) : 0.8 + 0.2 * (1 - v)) });
    if (o.trim) {
      k.m('dorm_cloth', T(o.trim));
      const band = (v0, v1, m, lift = 0) => k.surf(m, 1, (u, v) => { const p = F(u, lerp(v0, v1, v), 0.007); p[1] -= (1 - v) * lift; return p; }, { face: [0, 0, 1], uv: [len, 0.05] });
      band(0, 0.022 / h, nu, 0.008);
      if (o.top !== false) band(1 - 0.06 / h, 1 - 0.044 / h, swag ? nu : n * 2);
      if (o.tassels) for (let i = 1; i < n; i++) tassel(k, (i / n - 0.5) * len, hem(i / n + 1e-4) + 0.03, 0.012, 0.55);
    }
  });
  side(B.l + off * 2, B.w / 2 + off, 0, PI / 2); side(B.l + off * 2, -B.w / 2 - off, 0, -PI / 2);
  side(B.w + off * 2, 0, B.l / 2 + off, 0);
}

/** One curtain hanging from the tester rail beside a post. side: +1/-1 in x, end: -1 head / +1 foot. */
function sideCurtain(k, B, side, end, o) {
  const y0 = o.y0 ?? 0.06, h = B.ph - y0 - 0.05, off = o.off ?? 0.0;
  // frame: origin at the post, curtain extends toward the middle of the bed
  const z = end * (B.l / 2 - 0.06);
  const yaw = side * PI / 2; // +z faces outward; local +x = -side*z
  const dir = -end * -side; // direction toward bed middle in local x
  k.tf(side * (B.w / 2 + off), y0, z, yaw, () => {
    k.m(o.mat, o.col ?? 1);
    const amp = o.amp ?? 0.035;
    // keep the cloth outside the mattress
    const c = curtain(k, o.w || 0.8, h, { dir, tie: o.closed ? null : o.tie ?? 0.42, pinch: o.pinch ?? 0.24, flare: o.flare ?? 0.5, folds: o.folds || 5, curve: 1.25, amp, sway: o.sway ?? 0.15, x0: o.closed ? -0.04 : 0.02, z: (u, v) => amp * 0.9 * smoothstep(0.95, 0.6, v) * smoothstep(0, 0.15, u) });
    if (!o.closed && o.tieCol) tieBack(k, c, o.tieCol, { back: -dir * 0.1, r: 0.011, tassel: 0.85 });
  });
}
function endCurtain(k, B, side, end, o) {
  const y0 = o.y0 ?? 0.06, h = B.ph - y0 - 0.05;
  const yaw = end > 0 ? 0 : PI, dir = -side * end;
  k.tf(side * (B.w / 2 - 0.05), y0, end * (B.l / 2 + (o.off ?? 0)), yaw, () => {
    k.m(o.mat, o.col ?? 1);
    const c = curtain(k, o.w || 0.5, h, { dir, tie: o.closed ? null : o.tie ?? 0.42, pinch: o.pinch ?? 0.25, flare: o.flare ?? 0.45, folds: o.folds || 4, amp: o.amp ?? 0.03, sway: o.sway ?? 0.15, x0: o.closed ? -0.04 : 0.02 });
    if (!o.closed && o.tieCol) tieBack(k, c, o.tieCol, { tassel: false });
  });
}
/** Full set of hangings for a state: 'open' | 'half' | 'closed' | 'loose'. */
function hangings(k, B, state, o) {
  const half = B.l / 2 + 0.02;
  for (const s of [-1, 1]) {
    const shut = state === 'closed' || (state === 'half' && s < 0);
    for (const e of [-1, 1]) {
      if (shut) sideCurtain(k, B, s, e, { ...o, closed: true, w: half, folds: 6, amp: (o.amp ?? 0.035) * 1.4, off: (o.off ?? 0) + (e > 0 ? 0.02 : 0) });
      else if (state === 'loose' && s > 0 && e < 0) sideCurtain(k, B, s, e, { ...o, closed: true, w: 0.8, folds: 6, amp: (o.amp ?? 0.035) * 1.4 });
      else sideCurtain(k, B, s, e, { ...o, w: e < 0 ? o.wHead || 1.0 : o.wFoot || 0.85 });
    }
    if (state === 'closed') endCurtain(k, B, s, 1, { ...o, closed: true, w: B.w / 2 + 0.02, folds: 4, amp: (o.amp ?? 0.035) * 1.2, y0: 0.08, off: 0.09 + (s > 0 ? 0.03 : 0) });
  }
}

// ================================================================== Gryffindor
const G_RED = '#5c1513', G_GOLD = '#7c6034';
export function gryffFrame(k) {
  const B = BED.gryffindor, wood = 'oak_dark';
  k.m(wood); k.jitterUV();
  const post = [[1.0, 0], [1.25, 0.02], [1.0, 0.05], [1.5, 0.12], [1.45, 0.18], [0.95, 0.27], [0.8, 0.3], [1.05, 0.32], [0.8, 0.34], [0.68, 0.62], [0.9, 0.64], [0.66, 0.66], [0.6, 0.9], [0.95, 0.94], [0.8, 0.96], [1.1, 1]];
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const x = (sx * B.w) / 2, z = (sz * B.l) / 2;
    k.rb(x, 0.36, z, 0.11, 0.72, 0.11, 0.015, 1, 'y');
    k.rb(x, 0.05, z, 0.13, 0.1, 0.13, 0.015, 1, 'y');
    k.turn(x, 0.72, z, 0.048, B.ph - 0.72, post, 10);
    k.rb(x, B.ph, z, 0.12, 0.14, 0.12, 0.015);
  }
  rails(k, B);
  // tester frame and cornice
  for (const s of [-1, 1]) { k.rb((s * B.w) / 2, B.ph + 0.02, 0, 0.07, 0.12, B.l, 0.012); k.rb(0, B.ph + 0.02, (s * B.l) / 2, B.w, 0.12, 0.07, 0.012); }
  const hw = B.w / 2 + 0.05, hl = B.l / 2 + 0.05, cy = B.ph + 0.06;
  k.courseAlong([[-hw, cy, hl], [hw, cy, hl], [hw, cy, -hl], [-hw, cy, -hl], [-hw, cy, hl]], [[0, 0], [0.02, 0.03], [0.06, 0.04], [0.1, 0.08], [0.13, 0.08], [0.14, -0.1]], { side: 1, loop: true });
  // carved headboard
  k.tf(0, 0.38, -B.l / 2, 0, () => {
    const w = B.w - 0.1;
    const out = [[-w / 2, 0], [-w / 2, 0.95], ...spline([[-w / 2, 0.95], [-w * 0.3, 1.02], [-w * 0.15, 1.2], [0, 1.26], [w * 0.15, 1.2], [w * 0.3, 1.02], [w / 2, 0.95]], 3).slice(1), [w / 2, 0]];
    k.slab(out, -0.025, 0.025, { back: true, bevel: 0.012 });
    for (let i = -1; i <= 1; i++) k.tf(i * w * 0.31, 0.3, 0.025, 0, () => { k.m('carved_wood', 0.8); k.slab(opening(w * 0.25, i ? 0.55 : 0.7, 'ell', 0.1, 4), 0, 0.015, { bevel: 0.008 }); });
    k.m(wood); k.tbar(out.slice(1, -1), 0.05, 0.04, 0.02);
  });
  // low footboard
  k.tf(0, 0.38, B.l / 2, 0, () => { k.rb(0, 0.14, 0, B.w - 0.1, 0.28, 0.04, 0.01); k.rb(0, 0.29, 0, B.w - 0.1, 0.05, 0.07, 0.015); });
  // gilt finials
  k.m('dorm_brass');
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.turn((sx * B.w) / 2, B.ph + 0.2, (sz * B.l) / 2, 0.055, 0.24, TURN.finial, 8);
  // tester cloth
  k.m('velvet', mul(G_RED, 0.7));
  k.surf(6, 8, (u, v) => [(u - 0.5) * B.w, B.ph + 0.03 - 0.05 * Math.sin(u * PI) * Math.sin(v * PI * 3) ** 2, (v - 0.5) * B.l], { face: [0, -1, 0], uv: [B.w, B.l] });
  k.rectXZ(-B.w / 2, -B.l / 2, B.w / 2, B.l / 2, B.ph + 0.1, 1);
  // back cloth
  k.m('dorm_velvet', mul(G_RED, 0.8));
  k.tf(0, 0.5, -B.l / 2 - 0.05, 0, () => k.drape(B.w, B.ph - 0.5, { folds: 8, amp: 0.025, nv: 2, res: 3, both: false }));
  valance(k, B, { mat: 'dorm_velvet', col: mul(G_RED, 0.72), trim: G_GOLD, h: 0.32, hem: 'tab', pitch: 0.36, tassels: true, off: 0.075 });
  mattress(k, B);
  skirt(k, B, 'dorm_velvet', mul(G_RED, 0.6), 0.36);
  marks(k, B);
}
export function gryffHang(k, state) {
  hangings(k, BED.gryffindor, state, { mat: 'dorm_velvet', col: T(G_RED), tieCol: G_GOLD, off: 0.04, amp: 0.04 });
}
export function gryffBedding(k, v) {
  const B = BED.gryffindor, zE = -B.l / 2 + 0.62;
  const o = { hw: B.w / 2 + 0.03, z0: zE, z1: B.l / 2 - 0.04, y: B.top, drop: 0.3, dropF: 0, r: 0.07, flare: 0.01, seed: 3 + v * 5, wrinkle: v === 1 ? 0.03 : 0.012, nu: 20, nv: 14,
    puff: (x, z) => 0.02 * (1 - (x / (B.w / 2)) ** 2) + (v === 1 ? 0.05 * Math.exp(-((x - 0.2) ** 2 * 8 + (z - 0.3) ** 2 * 5)) + 0.03 * Math.sin(z * 7 + x * 5) * smoothstep(0, 0.6, z) : 0) };
  k.m(v === 2 ? 'dorm_upholstery' : 'dorm_g_spread', v === 2 ? T('#641a16') : 1); k.jitterUV();
  const map = cover(k, o);
  linen(k, B, zE, { seed: v, puff: o.puff, two: v !== 1 });
  if (v === 0) cushion(k, B, 'brocade', '#a07a38');
  if (v === 2) cushion(k, B, 'dorm_upholstery', '#7e6230', -0.15, -0.35);
  // throw across the foot
  if (v !== 1) {
    k.m(v === 0 ? 'tartan' : 'wool', v === 0 ? 1 : T('#8a6a3a'));
    cover(k, { ...o, z0: B.l / 2 - 0.62, z1: B.l / 2 - 0.14, drop: 0.36, lift: 0.022, nu: 20, nv: 4, skew: v === 2 ? 0.12 : 0.03 });
  } else {
    // rumpled blanket and a book left open
    k.m('wool', T('#6a5a48'));
    cover(k, { ...o, z0: 0.25, z1: 0.85, drop: 0.42, lift: 0.03, nu: 20, nv: 8, skew: 0.35, wrinkle: 0.05 });
    P.openBook(k, -0.15, map(-0.15, -0.05)[1] + 0.005, -0.05, { rot: 0.5, w: 0.15, h: 0.21 });
  }
}

// ================================================================== Ravenclaw
const R_BLUE = '#34466c', R_BRONZE = '#8a6a48';
export function ravFrame(k) {
  const B = BED.ravenclaw, wood = 'dorm_r_wood';
  k.m(wood); k.jitterUV();
  const post = [[1.1, 0], [1.3, 0.015], [0.9, 0.04], [1.25, 0.1], [1.1, 0.16], [0.7, 0.24], [0.85, 0.26], [0.62, 0.28], [0.5, 0.9], [0.8, 0.93], [0.6, 0.95], [1.0, 1]];
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const x = (sx * B.w) / 2, z = (sz * B.l) / 2;
    k.turn(x, 0, z, 0.05, 0.22, [[0.5, 0], [0.7, 0.3], [1, 0.8], [1, 1]], 8);
    k.rb(x, 0.42, z, 0.09, 0.42, 0.09, 0.012);
    k.turn(x, 0.63, z, 0.042, B.ph - 0.63, post, 10);
  }
  rails(k, B, 0.32, 0.045, 0.15);
  for (const s of [-1, 1]) { k.rb((s * B.w) / 2, B.ph, 0, 0.05, 0.08, B.l + 0.06, 0.012); k.rb(0, B.ph, (s * B.l) / 2, B.w + 0.06, 0.08, 0.05, 0.012); }
  // arched upholstered headboard
  k.tf(0, 0.38, -B.l / 2, 0, () => {
    const w = B.w - 0.08, out = opening(w, 1.35, 'rise', 0.75, 8);
    k.slab(out, -0.03, 0.02, { back: true, bevel: 0.012 });
    const inn = offset2(out, -0.07).map(([x, y]) => [x, Math.max(0.2, y)]);
    k.m('velvet', T('#3a4866')); k.slab(inn, 0.02, 0.05, { bevel: 0.025 });
    k.m('bronze'); k.tbar(offset2(out, -0.035).slice(0), 0.015, 0.015, 0.02);
    for (let i = 0; i < 7; i++) { const a = (i / 6) * PI; k.ball(Math.cos(a) * 0.3, 0.75 + Math.sin(a) * 0.25, 0.055, 0.012, 1, 5); }
  });
  // bronze coronet: arched ribs over the tester meeting at a star finial
  k.m('bronze');
  const rise = 0.42, top = B.ph + 0.04 + rise;
  const domeY = (e) => B.ph + 0.03 + rise * Math.pow(Math.max(0, 1 - e), 1.6) ;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const x = (sx * B.w) / 2, z = (sz * B.l) / 2;
    k.pipe(Array.from({ length: 9 }, (_, i) => { const e = 1 - i / 8; return [x * e, domeY(e) + 0.025, z * e]; }), 0.014, 5);
    k.turn(x, B.ph + 0.04, z, 0.04, 0.22, [[1, 0], [0.5, 0.2], [1.1, 0.4], [0.4, 0.6], [0.2, 0.8], [0, 1]], 8);
    k.torus(x, 0.63 + (B.ph - 0.63) * 0.26, z, 0.037, 0.008, 10, 3);
  }
  k.turn(0, top - 0.05, 0, 0.06, 0.3, TURN.finial, 8);
  // starry tester
  k.m('dorm_r_stars_s');
  for (const sd of [-1, 1]) k.surf(10, 12, (u, v) => { const a = u * 2 - 1, b = v * 2 - 1, e = Math.max(Math.abs(a), Math.abs(b)); const sag = 0.04 * Math.sin(Math.abs(Math.abs(a) - Math.abs(b)) * PI) * (1 - e); return [(a * B.w) / 2, domeY(e) - sag + sd * 0.008, (b * B.l) / 2]; }, { face: [0, sd, 0], uv: [B.w, B.l] });
  valance(k, B, { mat: 'dorm_silk', col: T(R_BLUE), trim: R_BRONZE, h: 0.22, dy: 0.03, hem: 'swag', pitch: 0.7, tassels: true, off: 0.07, top: false });
  k.m('dorm_r_silk', 0.9);
  k.tf(0, 0.5, -B.l / 2 - 0.05, 0, () => k.drape(B.w, B.ph - 0.5, { folds: 7, amp: 0.02, nv: 2, res: 3, both: false }));
  mattress(k, B);
  skirt(k, B, 'dorm_silk', T('#8a94a4'), 0.38);
  marks(k, B, B.top + 0.04);
}
export function ravHang(k, state) {
  hangings(k, BED.ravenclaw, state, { mat: 'dorm_sheer', col: T('#8c9cb4'), tieCol: R_BRONZE, off: 0.06, amp: 0.03, folds: 5, wHead: 0.85, wFoot: 0.65, pinch: 0.2, sway: 0.3 });
}
/** Plump eiderdown: a soft lofted slab whose edges roll over and sag down the sides of the bed. */
function eiderdown(k, o) {
  const { hw, z0, z1, y, nx, nz, seed } = o, th = o.th ?? 0.1, over = o.over ?? 0.16;
  const X = hw + over, Z = (z1 - z0) + over, cw = (2 * X) / nx, cd = Z / nz;
  const cell = (cx, cz) => { const a = (cx + X) / cw, b = (cz - z0) / cd; return Math.pow(Math.max(0, Math.sin((a - Math.floor(a)) * PI) * Math.sin((b - Math.floor(b)) * PI)), 0.6); };
  // mid-surface: flat over the mattress, then a generous roll
  const R = 0.09;
  const mid = (cx, cz) => {
    const ax = Math.abs(cx), sx = cx < 0 ? -1 : 1, dx = Math.max(0, ax - hw), dz = Math.max(0, cz - z1), d = Math.hypot(dx, dz);
    let x = Math.min(ax, hw), z = Math.min(cz, z1), yy = y, nx2 = 0, ny = 1, nz2 = 0;
    if (d > 1e-6) {
      const a = Math.min(d / R, 1.45), out = R * Math.sin(a) + Math.max(0, d - R * 1.45) * 0.12, down = R * (1 - Math.cos(a)) + Math.max(0, d - R * 1.45);
      const ux = dx / d, uz = dz / d, corner = dx > 0 && dz > 0 ? Math.min(dx, dz) / d : 0;
      const wob = Math.sin((cz + ax) * 9 + seed) * 0.012 * saturate(d / over);
      const tuck = 1 - corner * 0.75; x += ux * (out + wob) * tuck; z += uz * (out + wob) * tuck; yy -= down * (1 - corner * 0.5);
      nx2 = ux * Math.sin(a); nz2 = uz * Math.sin(a); ny = Math.cos(a);
    }
    return [x * sx, yy, z, nx2 * sx, ny, nz2];
  };
  const thick = (cx, cz) => {
    const e = Math.min(X - Math.abs(cx), z1 + over - cz, cz - z0);
    const rim = Math.pow(saturate(e / 0.2), 0.7);
    const body = 1 + 0.25 * (1 - Math.min(1, (cx / X) ** 2));
    return th * rim * body * (0.74 + 0.26 * cell(cx, cz)) * (o.mod ? o.mod(cx, cz) : 1);
  };
  const top = (cx, cz) => { const m = mid(cx, cz), t = thick(cx, cz) + noise2(cx * 2.5 + seed, cz * 2.5, 4) * 0.008; return [m[0] + m[3] * t, m[1] + m[4] * t, m[2] + m[5] * t]; };
  const nu = nx * 5, nv = nz * 5;
  const C = (u, v) => [(u * 2 - 1) * X, z0 + v * Z];
  k.surf(nu, nv, (u, v) => top(...C(u, v)), { face: [0, 1, 0], uv: [2 * X, Z], pen: (u, v) => { const [cx, cz] = C(u, v); k.occ(0.86 + 0.14 * cell(cx, cz)); } });
  top.mid = mid;
  return top;
}
export function ravBedding(k, v) {
  const B = BED.ravenclaw, zE = -B.l / 2 + 0.6;
  k.m('cloth', T('#a8acb4'));
  cover(k, { hw: B.w / 2 + 0.02, z0: zE - 0.02, z1: B.l / 2 + 0.01, y: B.top - 0.01, drop: 0.26, dropF: 0.24, r: 0.08, flare: 0.01, nu: 14, nv: 10, seed: v });
  k.m('dorm_r_eider', v === 2 ? [0.94, 0.97, 1] : 1); k.jitterUV();
  const map = eiderdown(k, {
    hw: B.w / 2 - 0.07, z0: zE + 0.12, z1: B.l / 2 - 0.08, y: B.top - 0.015, nx: 5, nz: 6, seed: 7 + v, th: 0.085, over: 0.22,
    mod: v === 1 ? (x, z) => 1 + 0.22 * Math.sin(z * 3.5 + x * 2) * smoothstep(-0.2, 0.5, z) : null,
  });
  linen(k, B, zE - 0.06, { seed: v + 4, lift: 0.012, two: true });
  if (v === 0) cushion(k, B, 'brocade', '#8a7050', 0.1, 0.25);
  if (v === 1) { const p = map(0.1, 0.2); P.openBook(k, 0.1, p[1] - 0.005, 0.2, { rot: -0.6, w: 0.15, h: 0.21 }); book(k, -0.25, map(-0.25, 0.6)[1] - 0.005, 0.6, 0.16, 0.04, 0.23, 0.8); }
  if (v === 2) {
    bolster(k, B, 'silk', '#8a7050');
    k.m('wool', T('#4a5470'));
    // folded blanket laid across the foot
    k.tf(0.05, map(0.05, B.l / 2 - 0.42)[1] + 0.02, B.l / 2 - 0.42, 0.08, () => { k.soft(0, 0, 0, 0.8, 0.06, 0.34, 0.028, 0.01, { seg: 1, sub: 3 }); k.soft(0.01, 0.05, 0, 0.78, 0.05, 0.32, 0.024, 0.008, { seg: 1, sub: 3 }); });
  }
}

// ================================================================== Slytherin
const S_SILVER = '#4e5350';
export function slyFrame(k) {
  const B = BED.slytherin, wood = 'dorm_s_wood';
  k.m(wood); k.jitterUV();
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const x = (sx * B.w) / 2, z = (sz * B.l) / 2;
    // claw-ish block foot and heavy carved post
    k.lathe2(x, 0, z, [[0.07, 0], [0.085, 0.04], [0.06, 0.1]], { seg: 8, mod: (a) => 1 + 0.15 * Math.cos(a * 4) });
    k.rb(x, 0.45, z, 0.13, 0.72, 0.13, 0.02);
    k.rb(x, 0.82, z, 0.15, 0.05, 0.15, 0.012);
    // barley-twist shaft
    const y0 = 0.84, y1 = B.ph - 0.2, n = 22, prof = [];
    for (let i = 0; i <= n; i++) prof.push([0.05, ((y1 - y0) * i) / n]);
    k.lathe2(x, y0, z, prof, { seg: 8, fixed: true, crease: 89, mod: (a, t) => 1 + 0.28 * Math.sin(a * 2 + t * 26) });
    k.lathe2(x, y0, z, [[0.07, 0], [0.075, 0.03], [0.05, 0.07]], { seg: 8 });
    k.lathe2(x, y1 - 0.06, z, [[0.05, 0], [0.075, 0.04], [0.07, 0.07]], { seg: 8 });
    k.rb(x, B.ph - 0.08, z, 0.13, 0.26, 0.13, 0.015);
    // gothic pinnacle
    k.lathe2(x, B.ph + 0.16, z, [[0.07, 0], [0.075, 0.03], [0.05, 0.05], [0.012, 0.36], [0, 0.38]], { seg: 4, flat: true, fixed: true, phase: PI / 4 });
  }
  rails(k, B, 0.32, 0.06, 0.22);
  // heavy carved tester
  for (const s of [-1, 1]) {
    k.m(wood); k.rb((s * B.w) / 2, B.ph + 0.04, 0, 0.08, 0.2, B.l, 0.015); k.rb(0, B.ph + 0.04, (s * B.l) / 2, B.w, 0.2, 0.08, 0.015);
    k.m('dorm_s_carved'); k.rectZY(-B.l / 2 + 0.08, B.ph - 0.03, B.l / 2 - 0.08, B.ph + 0.11, s * (B.w / 2 + 0.043), s);
    k.rectXY(-B.w / 2 + 0.08, B.ph - 0.03, B.w / 2 - 0.08, B.ph + 0.11, s * (B.l / 2 + 0.043), s);
  }
  k.m(wood);
  const hw = B.w / 2 + 0.04, hl = B.l / 2 + 0.04, cy = B.ph + 0.13;
  k.courseAlong([[-hw, cy, hl], [hw, cy, hl], [hw, cy, -hl], [-hw, cy, -hl], [-hw, cy, hl]], [[0, 0], [0.03, 0.04], [0.07, 0.06], [0.09, 0.06], [0.1, -0.1]], { side: 1, loop: true });
  k.keep(() => { k.occ(0.5); k.rectXZ(-B.w / 2, -B.l / 2, B.w / 2, B.l / 2, B.ph + 0.05, -1); });
  k.rectXZ(-B.w / 2, -B.l / 2, B.w / 2, B.l / 2, B.ph + 0.12, 1);
  // full-height panelled head with gothic arcading
  k.tf(0, 0.4, -B.l / 2, 0, () => {
    const w = B.w - 0.12, h = B.ph - 0.45;
    k.bx(0, h / 2, -0.01, w, h, 0.04);
    const n = 3, pw = w / n;
    for (let i = 0; i < n; i++) {
      const cx = -w / 2 + pw * (i + 0.5);
      k.tf(cx, 0.45, 0.01, 0, () => {
        const out = opening(pw - 0.08, 1.25, 'pointed', 1, 5);
        k.m('dorm_s_carved', 0.8); k.occ(0.8); k.poly(out, 0.004); k.occ(1);
        k.m(wood); k.archMould(out, [[0, 0], [0, 0.02], [0.015, 0.035], [0.035, 0.03], [0.04, 0]], 0);
      });
    }
    k.m(wood); k.rb(0, 0.42, 0.02, w, 0.06, 0.04, 0.01); k.rb(0, 1.78, 0.02, w, 0.06, 0.04, 0.01);
    // carved quatrefoils in the lancet heads and a small tarnished crest
    k.m(wood, 0.95);
    for (let i = 0; i < n; i++) k.tbar(foil(-w / 2 + pw * (i + 0.5), 1.42, 0.085, 4, 0.3, 4, PI / 4), 0.018, 0.02, 0.012, { loop: true });
    k.tf(0, 1.05, 0.012, 0, () => P.shield(k, 0.34, 'art_crest_slytherin', { rim: 'dorm_silver' }));
  });
  // footboard with cresting
  k.tf(0, 0.4, B.l / 2, 0, () => {
    const w = B.w - 0.12;
    k.m(wood); k.rb(0, 0.15, 0, w, 0.3, 0.05, 0.012); k.rb(0, 0.32, 0, w, 0.05, 0.08, 0.015);
    k.m('dorm_s_carved'); k.rectXY(-w / 2 + 0.06, 0.06, w / 2 - 0.06, 0.25, 0.028);
  });
  valance(k, B, { mat: 'dorm_s_silk', trim: S_SILVER, h: 0.28, dy: -0.04, hem: 'scallop', pitch: 0.42, tassels: true, off: 0.1 });
  mattress(k, B, 0.4, [0.6, 0.62, 0.6]);
  skirt(k, B, 'dorm_cloth', T('#14201a'), 0.3);
  marks(k, B);
}
export function slyHang(k, state) {
  hangings(k, BED.slytherin, state, { mat: 'dorm_s_silk', tieCol: S_SILVER, off: 0.05, amp: 0.035, folds: 5, wHead: 1.0, wFoot: 0.8 });
}
export function slyBedding(k, v) {
  const B = BED.slytherin, zE = -B.l / 2 + 0.6;
  const o = { hw: B.w / 2 + 0.03, z0: zE, z1: B.l / 2 - 0.05, flare: 0.01, y: B.top, drop: 0.34, dropF: 0, r: 0.07, seed: 11 + v * 3, wrinkle: v === 1 ? 0.025 : 0.008, nu: 20, nv: 14, puff: (x) => 0.018 * (1 - (x / (B.w / 2)) ** 2) };
  k.m('dorm_s_spread'); k.jitterUV();
  const map = cover(k, o);
  // silver embroidered border along the hem
  k.m('dorm_cloth', T('#6a706c'));
  for (const s of [-1, 1]) k.surf(10, 1, (u, w) => { const p = map(s * (o.hw + 0.03 + 0.24 + w * 0.025), lerp(zE + 0.2, o.z1, u)); p[0] += s * 0.006; return p; }, { face: [s, 0, 0], uv: [1.4, 0.03] });
  linen(k, B, zE, { seed: v + 8, puff: o.puff, tint: [0.62, 0.64, 0.61], ptint: [0.62, 0.64, 0.61] });
  if (v === 0) bolster(k, B, 'dorm_upholstery', '#1e4430');
  if (v === 1) { cushion(k, B, 'dorm_upholstery', '#24483a', -0.1, -0.3); book(k, 0.2, map(0.2, 0.3)[1], 0.3, 0.17, 0.05, 0.25, 0.4, '#1c3326'); }
  if (v === 2) { cushion(k, B, 'brocade', '#5e6462', 0.1, 0.2); k.m('wool', T('#3a403c')); cover(k, { ...o, z0: B.l / 2 - 0.6, z1: B.l / 2 - 0.12, drop: 0.3, lift: 0.03, nu: 20, nv: 5, skew: 0.06, wrinkle: 0.02 }); }
}

// ================================================================== Hufflepuff
const QUILTS = [
  ['#b08a3a', '#8a5a2a', '#c8b48a', '#6a6a3a', '#9a4a2a', '#4a3a2a', '#a8946a'],
  ['#a8743a', '#c0a060', '#5a6a4a', '#7a3a2a', '#c8b898', '#6a4a30', '#b89a50'],
  ['#8a7a3a', '#b89040', '#7a5a6a', '#c4ae84', '#5a4a30', '#a0603a', '#6a7a5a'],
];
export function huffFrame(k) {
  const B = BED.hufflepuff, wood = 'dorm_h_wood';
  k.m(wood); k.jitterUV();
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const x = (sx * B.w) / 2, z = (sz * B.l) / 2, top = sz < 0 ? 1.12 : 0.78;
    k.turn(x, 0, z, 0.045, top, [[0.7, 0], [1, 0.04], [0.8, 0.1], [1, 0.2], [1, 0.45], [0.75, 0.5], [1.15, 0.62], [1.05, 0.72], [0.7, 0.85], [0.9, 0.9], [0.7, 0.95], [0.8, 1]], 10);
    k.ball(x, top + 0.04, z, 0.05, 0.9, 10);
  }
  rails(k, B, 0.28, 0.05, 0.16);
  // rounded headboard with spindles
  const w = B.w - 0.06;
  k.tf(0, 0, -B.l / 2, 0, () => {
    const arch = arc2(0, 0.95, w / 2, PI, 0, 12, 0.28);
    k.sweep(PROF.rect(0.06, 0.09, 0.3), arch.map(([x, y]) => [x, y, 0]), { closed: true, ref: [0, 0, 1], crease: 70 });
    k.rb(0, 0.62, 0, w, 0.1, 0.05, 0.012);
    for (let i = 1; i < 8; i++) {
      const x = -w / 2 + (w * i) / 8, yt = 0.95 + 0.28 * Math.sqrt(1 - (x / (w / 2)) ** 2);
      if (i === 4) continue;
      k.turn(x, 0.66, 0, 0.018, yt - 0.68, [[1, 0], [0.7, 0.2], [1.3, 0.45], [0.7, 0.8], [1, 1]], 6);
    }
    // central roundel
    k.tf(0, 0.93, 0, [PI / 2, 0, 0], () => { k.m('dorm_h_wood2'); k.rcyl(0, -0.02, 0, 0.17, 0.04, 0.01, 18, true); k.m('dorm_copper'); k.torus(0, 0.022, 0, 0.13, 0.01, 18, 4); k.lathe2(0, 0.02, 0, [[0.07, 0], [0.05, 0.015], [0, 0.02]], { seg: 12, mod: (a) => 1 + 0.2 * Math.cos(a * 6) }); });
    k.m(wood); k.rb(0, 0.72, 0, 0.05, 0.12, 0.03, 0.01); k.rb(0, 1.15, 0, 0.05, 0.12, 0.03, 0.01);
  });
  k.tf(0, 0, B.l / 2, 0, () => {
    k.m(wood);
    const arch = arc2(0, 0.68, w / 2, PI, 0, 10, 0.1);
    k.sweep(PROF.rect(0.06, 0.07, 0.3), arch.map(([x, y]) => [x, y, 0]), { closed: true, ref: [0, 0, 1], crease: 70 });
    for (let i = 1; i < 7; i++) { const x = -w / 2 + (w * i) / 7, yt = 0.68 + 0.1 * Math.sqrt(1 - (x / (w / 2)) ** 2); k.turn(x, 0.35, 0, 0.018, yt - 0.37, [[1, 0], [0.7, 0.2], [1.3, 0.5], [0.7, 0.8], [1, 1]], 6); }
  });
  mattress(k, B, 0.34);
  marks(k, B);
}
/** Patchwork quilt made of individually coloured, puffed squares. */
function patchwork(k, o, pal, cell = 0.2) {
  const f = coverMap(o), R = k.R;
  const r = o.r ?? 0.06, arc = (r * PI) / 2, X = o.hw - r + arc + o.drop;
  const nx = Math.round((2 * X) / cell), nz = Math.round((o.z1 - o.z0) / cell), cw = (2 * X) / nx, cd = (o.z1 - o.z0) / nz;
  const mats = ['cloth', 'dorm_h_check', 'cloth', 'dorm_h_tick', 'wool'];
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
    const ci = (i * 3 + j * 5 + ((i * j) % 3) + R.int(0, 2)) % pal.length;
    const m = mats[(i + j * 2 + R.int(0, 4)) % mats.length];
    k.m(m, mul(pal[ci], R.range(0.9, 1.05)));
    const split = R() < 0.18, c2 = mul(pal[(ci + 2) % pal.length], 1);
    const P3 = (u, v) => {
      const cx = -X + (i + u) * cw, cz = o.z0 + (j + v) * cd + (o.skew || 0) * cx;
      const p = f(cx, cz), b = Math.sin(u * PI) * Math.sin(v * PI) * 0.014;
      if (p[3] > 0.01) p[0] += Math.sign(p[0]) * b; else p[1] += b;
      return p;
    };
    const uo = R() * 3;
    k.surf(3, 3, P3, { face: (p) => [p[0] * 0.5, 1, 0], uv: (u, v) => [u * cw + uo, v * cd + uo], pen: (u, v, p) => { k.occ((0.78 + 0.22 * Math.sin(u * PI) * Math.sin(v * PI)) * (p[1] < o.y - 0.1 ? 0.85 : 1)); if (split) k.c(u > 0.5 ? c2 : mul(pal[ci], 1)); } });
  }
  return f;
}
export function huffBedding(k, v) {
  const B = BED.hufflepuff, zE = -B.l / 2 + 0.58, pal = QUILTS[v % 3];
  const o = { hw: B.w / 2 + 0.04, z0: zE, z1: B.l / 2 - 0.06, y: B.top, drop: 0.3, dropF: 0, r: 0.07, seed: 20 + v, wrinkle: v === 1 ? 0.025 : 0.012, puff: (x) => 0.025 * (1 - (x / (B.w / 2)) ** 2), skew: v === 1 ? 0.08 : 0 };
  const map = patchwork(k, o, pal, 0.19);
  linen(k, B, zE - 0.02, { seed: v, puff: o.puff, two: v !== 2, lift: 0.03 });
  cushion(k, B, v === 1 ? 'tartan_y' : 'wool', v === 1 ? null : v ? '#8a5a2a' : '#b08a3a', v ? -0.12 : 0.12, v ? -0.3 : 0.3);
  if (v !== 1) { k.m('wool', T(v ? '#6a5a3a' : '#7a4a2a')); cover(k, { ...o, z0: B.l / 2 - 0.55, z1: B.l / 2 - 0.15, drop: 0.36, lift: 0.03, nu: 18, nv: 4, skew: 0.08 }); }
  else book(k, 0.1, map(0.1, 0.2)[1] + 0.012, 0.2, 0.16, 0.04, 0.22, 0.7);
}
