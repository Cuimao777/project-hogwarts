// Headwear, spectacles and badges.
import { sstep, gauss, mix, sat, clamp, curve, norm, sub, cross, dot, add, mad, mul, len, lerp3, PI, TAU, noise3, makeRng, spline } from './util.js';
import { B, S, K } from './rig.js';
import { HC, skull, headPoint, EYE_X, EYE_Y } from './head.js';
import { garmentShape, wTorso, torsoInf } from './body.js';
import { onFront } from './costumes.js';

const RX = 0.090, RZ = 0.114; // fits over hair

/** Hat built in a tilted local frame. fn(u, t) in local coords where y=0 is the brim line. */
function frame(tilt = -0.12, y = 0.045, roll = 0, z = -0.008) {
  const c = Math.cos(tilt), s = Math.sin(tilt), cr = Math.cos(roll), sr = Math.sin(roll);
  return (p) => { const x1 = p[0] * cr - p[1] * sr, y1 = p[0] * sr + p[1] * cr; return [HC[0] + x1, HC[1] + y + y1 * c - p[2] * s, HC[2] + z + y1 * s + p[2] * c]; };
}

/** surface of revolution with elliptical section; prof(t)->[rScale|r, y]; axis bend via spine(t)->[x,y,z] */
function crown(P, X, o) {
  const nu = o.nu ?? P.r(28, 14, 8, 6), nv = o.nv ?? P.r(14, 7, 4, 3);
  const spine = o.spine || ((t) => [0, t * o.h, 0]);
  P.patch(nu, nv, (s, t, v) => {
    const a = s * TAU + PI, c = spine(t);
    const T = norm(sub(spine(Math.min(1, t + 0.02)), spine(Math.max(0, t - 0.02))));
    let ax = norm(cross(T, [0, 0, 1])); if (dot(ax, [1, 0, 0]) < 0 && Math.abs(T[0]) < 0.9) ax = mul(ax, -1);
    ax = norm(mad([1, 0, 0], T, -T[0])); const az = cross(ax, T);
    let r = o.r(t, a);
    const el = mix(1, 0, sstep(0, 0.6, t)) ;
    const rx = r * mix(1, RX / ((RX + RZ) / 2), o.round ? 0 : el), rz = r * mix(1, RZ / ((RX + RZ) / 2), o.round ? 0 : el);
    let lx = Math.sin(a) * rx, lz = Math.cos(a) * rz;
    // keep the base aligned with the brim plane
    const k = sstep(0, 0.35, t);
    const bx = [lx, 0, lz], by = add(mul(ax, lx), mul(az, lz));
    const off = lerp3(bx, by, o.spine ? k : 0);
    if (t >= 1 && o.r(1, a) < 1e-4) { off[0] = off[1] = off[2] = 0; }
    v.p = X(add(c, off));
    v.u = s * 0.6; v.v = t * (o.h || 0.3); v.d = t * (o.h || 0.3); v.c = 1; v.tt = t;
    v.ao = mix(0.8, 1, sstep(0, 0.3, t)); v.cav = 0.5;
    if (o.attr) o.attr(v, t, a);
  }, { wrap: true, autoUV: false });
}
function brim(P, X, o) {
  const nu = P.r(32, 16, 10, 6), nv = P.r(5, 3, 2, 1);
  P.patch(nu, nv, (s, t, v) => {
    const a = s * TAU + PI;
    const w = typeof o.w === 'function' ? o.w(a) : o.w;
    const r0x = (o.rx ?? RX) * 0.97, r0z = (o.rz ?? RZ) * 0.97;
    const x = Math.sin(a) * (r0x + w * t), z = Math.cos(a) * (r0z + w * t);
    const y = (o.y || 0) + (o.shape ? o.shape(a, t) : -0.01 * t);
    v.p = X([x, y, z]); v.u = x; v.v = z; v.d = (1 - t) * w; v.c = 1; v.ao = mix(0.7, 1, t);
  }, { wrap: true, flip: true, autoUV: false });
}
const R0 = (RX + RZ) / 2;
function hatBand(P, X, r, h = 0.03, y = 0.004, slot = S.extra, kind = K.satin) {
  if (P.lod > 2) return;
  P.mat(slot, kind);
  crown(P, X, { h, nv: 1, spine: null, r: (t) => (typeof r === 'function' ? r(t) : r) + 0.004, attr: (v) => { v.ao = 0.9; } , ...(y ? {} : {}) });
}
function bandAt(P, X, rf, h0, h1, H, slot = S.extra, kind = K.satin, spine) {
  if (P.lod > 2) return;
  P.mat(slot, kind);
  const sp = spine || ((t) => [0, t * H, 0]);
  const nu = P.r(28, 14, 8);
  P.patch(nu, 1, (s, q, v) => {
    const t = mix(h0, h1, q) / H, a = s * TAU + PI, c = sp(t), r = rf(t, a) + 0.004, el = 1 - sstep(0, 0.6, t);
    v.p = X([c[0] + Math.sin(a) * r * mix(1, RX / R0, el), c[1], c[2] + Math.cos(a) * r * mix(1, RZ / R0, el)]); v.ao = 0.9;
  }, { wrap: true });
}

export const HATS = {
  pointed: { clip: 0.05, build(P) { // classic straight witch/wizard hat
    const X = frame(-0.14, 0.05), H = 0.36;
    const sp = (t) => [0.01 * t * t, t * H, -0.05 * t * t * t];
    const r = (t, a) => R0 * Math.pow(1 - t, 1.05) * (1 + 0.03 * Math.sin(a * 3 + t * 8)) + 0.002;
    P.mat(S.hat, K.felt, S.hat, 0); crown(P, X, { h: H, spine: sp, r: (t, a) => (t >= 1 ? 0 : r(t, a)) });
    P.mat(S.hat, K.felt, S.lining, 2); brim(P, X, { w: 0.115, shape: (a, t) => -0.018 * t * t + 0.008 * Math.sin(a * 2 + 1) * t });
    bandAt(P, X, r, 0.0, 0.035, H, S.trim, K.satin, sp);
  } },
  crooked: { clip: 0.05, build(P) {
    const X = frame(-0.10, 0.048, 0.08), H = 0.40;
    const pts = [[0, 0, 0], [0, 0.10, -0.005], [0.012, 0.19, -0.02], [0.045, 0.25, -0.05], [0.10, 0.265, -0.08], [0.15, 0.235, -0.10], [0.175, 0.19, -0.11]];
    const sp = (t) => spline(pts, t);
    const r = (t, a) => (t >= 1 ? 0 : R0 * 1.02 * Math.pow(1 - t, 0.95) * (1 + 0.07 * Math.sin(t * 22 + a) * sstep(0.05, 0.3, t) + 0.04 * Math.sin(a * 3 + t * 5)) + 0.003);
    P.mat(S.hat, K.felt, S.hat, 0); crown(P, X, { h: H, spine: sp, r, nv: P.r(20, 10, 6, 4), attr: (v, t, a) => { v.cav = 0.5 + 0.4 * Math.sin(t * 22 + a); } });
    P.mat(S.hat, K.felt, S.lining, 2); brim(P, X, { w: (a) => 0.10 + 0.015 * Math.sin(a * 3), shape: (a, t) => (-0.03 + 0.02 * Math.sin(a * 2 + 0.5) + 0.012 * Math.sin(a * 5)) * t * t });
    bandAt(P, X, (t, a) => r(t, a) + 0.004, 0.005, 0.04, H, S.extra, K.leather, sp);
  } },
  tall: { clip: 0.05, build(P) { // headmaster's tall soft cap, brimless, gently bent
    const X = frame(-0.16, 0.05), H = 0.34;
    const sp = (t) => [0, t * H * (1 - 0.15 * t * t), -0.11 * t * t * t];
    const r = (t, a) => (t >= 1 ? 0 : R0 * 1.03 * Math.pow(1 - t, 0.7) * (1 + 0.025 * Math.sin(a * 8) * t) + 0.004);
    P.mat(S.hat, K.cloth, S.hat, 0); crown(P, X, { h: H, spine: sp, r });
    bandAt(P, X, (t, a) => r(t, a) + 0.004, 0.0, 0.05, H, S.trim, K.cloth, sp);
    if (P.lod < 2) { P.mat(S.metal, K.metal); P.blob(X(sp(0.985)), [0.014, 0.014, 0.014], { seg: 8, rings: 5 }); P.blob(X([0, 0.028, RZ * 1.03 + 0.012]), [0.014, 0.018, 0.008], { seg: 8, rings: 5 }); }
  } },
  wide: { clip: 0.05, build(P) { // wide-brimmed, low dented crown
    const X = frame(-0.10, 0.052, -0.05), H = 0.13;
    const r = (t, a) => { const q = t < 0.75 ? 1 - 0.18 * (t / 0.75) : 0.82 * Math.sqrt(Math.max(0, 1 - ((t - 0.75) / 0.25) ** 2)); return R0 * q * (1 - 0.10 * gauss(Math.abs(Math.sin(a)), 0.6, 0.25) * (Math.cos(a) > 0 ? 1 : 0) * sstep(0.2, 0.8, t)); };
    const sp = (t) => [0, t < 0.75 ? (t / 0.75) * H * 0.85 : H * 0.85 + H * 0.15 * Math.sin(((t - 0.75) / 0.25) * PI * 0.5) - 0.0, 0];
    P.mat(S.hat, K.felt, S.hat, 0); crown(P, X, { h: H, spine: sp, r: (t, a) => (t >= 1 ? 0 : r(t, a)) });
    P.mat(S.hat, K.felt, S.lining, 2); brim(P, X, { w: 0.15, shape: (a, t) => 0.035 * t * t * Math.abs(Math.sin(a)) ** 2 - 0.02 * t * Math.max(0, Math.cos(a)) });
    bandAt(P, X, r, 0.0, 0.03, H / 0.75 * 0.85 * 1.0 , S.extra, K.leather, (t) => sp(t));
    if (P.lod < 2) { // feather
      P.mat(S.accent, K.feather);
      const pts = [[RX + 0.005, 0.02, 0.0], [RX + 0.03, 0.09, -0.06], [RX + 0.04, 0.15, -0.15], [RX + 0.03, 0.17, -0.24]].map(X);
      P.patch(2, P.r(8, 4), (s, t, v) => { const c = spline(pts, t), w = 0.028 * Math.sin(Math.min(1, t * 1.1 + 0.08) * PI) ; v.p = [c[0] + (s - 0.5) * 0.01, c[1] + (s - 0.5) * 2 * w, c[2]]; v.u = s * 0.05; v.v = t * 0.3; }, { autoUV: false });
    }
  } },
  floppy: { clip: 0.045, build(P) { // battered gardener's hat
    const X = frame(-0.2, 0.062, 0.08), H = 0.2;
    const pts = [[0, 0, 0], [0.005, 0.08, 0], [-0.01, 0.14, -0.02], [-0.05, 0.175, -0.05], [-0.10, 0.165, -0.07]];
    const sp = (t) => spline(pts, t);
    const r = (t, a) => (t >= 1 ? 0 : R0 * 1.05 * Math.pow(1 - t, 0.6) * (1 + 0.08 * Math.sin(a * 4 + t * 9) + 0.05 * Math.sin(t * 17)) );
    P.mat(S.hat, K.cloth, S.hat, 0); crown(P, X, { h: H, spine: sp, r, attr: (v, t, a) => { v.cav = 0.5 + 0.4 * Math.sin(a * 4 + t * 9); } });
    P.mat(S.hat, K.cloth, S.hat, 0); brim(P, X, { w: (a) => 0.075 + 0.015 * Math.sin(a * 3 + 1) - 0.015 * Math.max(0, Math.cos(a)), rx: RX * 1.03, rz: RZ * 1.03, shape: (a, t) => (-0.03 + 0.02 * Math.sin(a * 3) + 0.01 * Math.sin(a * 7) + 0.04 * Math.max(0, Math.cos(a))) * t * t });
    bandAt(P, X, (t, a) => r(t, a) + 0.006, 0.0, 0.03, H * 1.1, S.extra, K.cloth, sp);
  } },
  cap: { clip: 0.04, build(P) { // soft beret / tudor bonnet
    const X = frame(-0.12, 0.055, 0.16);
    const prof = curve([[0, 1.0], [0.15, 1.08], [0.4, 1.5], [0.6, 1.52], [0.8, 1.1], [1, 0.0]]);
    const hy = curve([[0, 0], [0.15, 0.02], [0.4, 0.04], [0.6, 0.065], [0.8, 0.088], [1, 0.095]]);
    P.mat(S.hat, K.felt, S.hat, 0);
    crown(P, X, { h: 0.1, spine: (t) => [0.02 * t, hy(t), 0], r: (t, a) => R0 * prof(t) * (1 + 0.03 * Math.sin(a * 7) * sstep(0.2, 0.5, t)) });
    bandAt(P, X, (t) => R0 * 1.04, 0, 0.022, 0.1, S.trim, K.satin);
    if (P.lod < 2) { P.mat(S.metal, K.metal); P.blob(X([0.07, 0.03, 0.105]), [0.014, 0.014, 0.01], { seg: 8, rings: 4 }); }
  } },
  toque: { clip: 0.05, build(P) { // tall cylindrical scholar's cap with flared top
    const X = frame(-0.12, 0.055), H = 0.17;
    const r = (t, a) => (t < 0.8 ? R0 * (1 + 0.18 * (t / 0.8) ** 1.5) * (1 + 0.035 * Math.cos(a * 8)) : R0 * 1.18 * Math.cos(((t - 0.8) / 0.2) * PI / 2));
    P.mat(S.hat, K.cloth, S.hat, 0); crown(P, X, { h: H, spine: (t) => [0, t < 0.8 ? (t / 0.8) * H : H + 0.025 * Math.sin(((t - 0.8) / 0.2) * PI / 2), 0], r: (t, a) => (t >= 1 ? 0 : r(t, a)) });
    bandAt(P, X, () => R0 * 1.04, 0, 0.04, H, S.trim, K.cloth);
  } },
  mortar: { clip: 0.05, build(P) { // square academic cap
    const X = frame(-0.12, 0.06);
    P.mat(S.hat, K.felt, S.hat, 0); crown(P, X, { h: 0.075, nv: 2, r: (t) => R0 * (1 - 0.05 * t) });
    P.bind(B.head);
    const c = X([0, 0.082, 0]), ux = norm(sub(X([1, 0, 1]), X([0, 0, 0]))), uz = norm(sub(X([-1, 0, 1]), X([0, 0, 0]))), uy = cross(uz, ux);
    P.box(c, [0.125, 0.007, 0.125], { ax: [ux, uy, uz], bevel: P.lod ? 0 : 0.003 });
    if (P.lod < 2) { P.mat(S.trim, K.satin); const a = X([0, 0.092, 0]), b = X([0.15, 0.092, 0.03]), d = X([0.165, -0.02, 0.035]); P.tube((s) => spline([a, b, lerp3(b, d, 0.3), d], s), (s) => 0.004 + 0.008 * sstep(0.7, 0.8, s), { seg: 5, rings: 8 }); }
  } },
  nurse: { clip: 0.07, build(P) { // starched nurse's cap perched toward the back of the head
    const X = frame(-0.45, 0.075, 0, -0.03);
    P.mat(S.shirt, K.shirt, S.shirt, 0);
    const r = (t) => R0 * 0.86 * Math.sqrt(Math.max(0, 1 - Math.pow(t, 2.5)));
    crown(P, X, { h: 0.085, nv: P.r(8, 5, 3, 2), r: (t, a) => (t >= 1 ? 0 : r(t) * (1 + 0.03 * Math.sin(a * 10) * (1 - t))), attr: (v, t, a) => { v.cav = 0.5 + 0.25 * Math.sin(a * 10); } });
    // folded front cuff
    P.patch(P.r(16, 8, 6, 4), 2, (s, t, v) => {
      const c = s * 2 - 1, a = c * 1.35, up = 0.062 * (1 - 0.45 * c * c), rr = 1.0 + t * 0.16;
      v.p = X([Math.sin(a) * RX * 0.88 * rr, -0.008 + t * up, Math.cos(a) * RZ * 0.88 * rr + 0.004]); v.ao = mix(0.8, 1, t);
    }, {});
    if (P.lod < 2) for (const s of [1, -1]) P.patch(1, 3, (u, t, v) => { v.p = X([s * (0.015 + 0.02 * t) + (u - 0.5) * 0.025, -t * 0.12, -0.10 - 0.03 * t]); });
  } },
  beanie: { clip: 0.035, build(P) {
    const X = frame(-0.22, 0.035);
    P.mat(S.hat, K.knit, -1, 0);
    const r = (t) => R0 * 1.0 * Math.sqrt(Math.max(0, 1 - Math.pow(t, 2.2))) ;
    crown(P, X, { h: 0.125, r: (t, a) => (t >= 1 ? 0 : r(t) * (1 + (P.lod ? 0 : 0.012 * Math.sin(a * 14)))), nv: P.r(10, 6, 4, 3), attr: (v) => { v.u *= 1; } });
    if (P.lod < 3) { P.mat(S.hat, K.knit, -1, 6); crown(P, X, { h: 0.04, nv: P.r(3, 2, 1), r: (t) => R0 * 1.0 + 0.008 + 0.004 * Math.sin(t * PI), attr: (v) => { v.a = 1; } }); }
    if (P.lod < 3) { P.mat(S.scarfB, K.fur); P.blob(X([0, 0.14, 0]), [0.032, 0.03, 0.032], { seg: P.r(10, 6, 4), rings: P.r(7, 4, 3) }); }
  } },
  school: { clip: 0.05, build(P) {
    const X = frame(-0.12, 0.052), H = 0.30, sp = (t) => [0, t * H, -0.03 * t * t];
    const r = (t) => R0 * (1 - t) + 0.002;
    P.mat(S.outer, K.felt, S.outer, 0); crown(P, X, { h: H, spine: sp, r: (t) => (t >= 1 ? 0 : r(t)) });
    P.mat(S.outer, K.felt, S.outer, 0); brim(P, X, { w: 0.075, shape: (a, t) => -0.012 * t });
    bandAt(P, X, r, 0, 0.028, H, S.scarfA, K.satin, sp);
  } },
  hood: null,
};
delete HATS.hood;

export function buildHat(P, name) { P.bind(B.head).flag(0); HATS[name].build(P); }

export function buildEarmuffs(P) {
  P.bind(B.head);
  for (const s of [1, -1]) { P.mat(S.scarfA, K.fur); P.blob([s * 0.098, HC[1] - 0.012, HC[2] - 0.012], [0.026, 0.042, 0.042], { seg: P.r(12, 8, 5), rings: P.r(8, 5, 3) }); }
  P.mat(S.extra, K.leather);
  P.tube((s) => { const a = mix(-1.5, 1.5, s); return [Math.sin(a) * 0.104, HC[1] + Math.cos(a) * 0.142, HC[2] - 0.012]; }, 0.007, { seg: 4, rings: P.r(12, 6, 4) });
}

export function buildGlasses(P, kind) {
  P.bind(B.head).flag(0);
  const z = 0.104, wire = kind === 'square' ? 0.0022 : kind === 'goggle' ? 0.004 : 0.0016;
  P.mat(kind === 'square' ? 47 : kind === 'goggle' ? 29 : S.metal, kind === 'square' ? K.leather : K.metal);
  const n = P.r(16, 8), seg = P.r(4, 3);
  const W = (x, y, zz) => [HC[0] + x, HC[1] + y, HC[2] + zz];
  const zAt = (x) => z - Math.max(0, Math.abs(x) - 0.02) * 0.25;
  for (const s of [1, -1]) {
    const cx = s * (EYE_X + 0.002), cy = EYE_Y - 0.002 + (kind === 'half' ? -0.008 : 0);
    const rx = kind === 'goggle' ? 0.024 : kind === 'square' ? 0.021 : 0.0185, ry = kind === 'square' ? 0.015 : kind === 'half' ? 0.014 : kind === 'goggle' ? 0.023 : 0.0175;
    const ring = (u) => {
      let a = u * TAU;
      if (kind === 'half') { const q = u < 0.7 ? (u / 0.7) * PI : PI; if (u >= 0.7) { const k = (u - 0.7) / 0.3; const x = cx + mix(-rx, rx, k); return W(x, cy + 0.004, zAt(x)); } a = -q; }
      let ex = Math.cos(a), ey = Math.sin(a);
      if (kind === 'square') { ex = Math.sign(ex) * Math.abs(ex) ** 0.5; ey = Math.sign(ey) * Math.abs(ey) ** 0.5; }
      const x = cx + ex * rx; return W(x, cy + ey * ry + (kind === 'half' ? 0.004 : 0), zAt(x));
    };
    P.tube(ring, wire, { seg, rings: n, up: [0, 0, 1] });
    const o = W(cx + s * rx, cy + 0.004, zAt(cx + s * rx));
    P.tube((u) => spline([o, W(s * 0.071, 0.008, 0.06), W(s * 0.074, 0.006, -0.01), W(s * 0.070, -0.012, -0.035)], u), wire * 0.9, { seg: 3, rings: P.r(6, 3) });
  }
  const yb = kind === 'half' ? -0.006 : 0.004;
  P.tube((u) => W(mix(-0.014, 0.014, u), yb + 0.004 * Math.sin(u * PI), z + 0.004), wire, { seg: 3, rings: 3 });
}

export function buildBadge(P, fem, onRobe) {
  const shape = onRobe ? garmentShape({ fem, ease: 0.024, loose: 0.6, shoulderEase: -0.006 }) : garmentShape({ fem, ease: 0.011, loose: 0.25 });
  const c = onRobe ? onFront(shape, -0.112, 1.30, 0.008) : onFront(shape, -0.085, 1.315, 0.006);
  P.bind(wTorso);
  const n = norm([-0.35, 0.1, 1]), t = norm(cross([0, 1, 0], n)), u = cross(n, t);
  const shield = (k, d, slot, kind) => {
    P.mat(slot, kind);
    P.patch(P.r(12, 8), 1, (s, q, v) => {
      const a = s * TAU; let x = Math.sin(a), y = Math.cos(a);
      y = y > 0 ? Math.min(y, 0.8) * 1.0 : y * 1.25; x *= y < 0 ? 1 + y * 0.35 : 1; if (Math.cos(a) > 0) x = clamp(x * 1.3, -1, 1);
      const r = 0.017 * k * q;
      v.p = add(mad(mad(c, t, x * r), u, y * r), mul(n, d + (1 - q) * 0.003)); v.n = n; torsoInf(v, c[0], c[1], c[2]);
    }, { wrap: true, flip: false });
  };
  shield(1, 0.002, S.metal, K.metal); shield(0.68, 0.0045, S.scarfA, K.satin);
}
