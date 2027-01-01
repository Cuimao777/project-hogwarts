// Great Hall dressing: monumental hearths, banners, house hourglasses, reredos, torches and small props.
import { Kit, PROF, TURN, opening, archHead, offset2, foil, arc2, circle2, outlineTop, wallM, v3, m4, lerp, clamp, saturate, smoothstep, PI, TAU, spline, bez, qbez, rng, noise2 } from '../kit.js';
import { shiftP, tracery, circleCW, cusps, capital, columnBase, corbel, boss, pinnacle, blindArcade } from '../arch.js';
import { P, HCOL, HOUSES, iBook, iGoblet, iVase, iJug, tplChair, tplStool } from '../common.js';
import { HX, HZ, GAL, FIRES, DAIS, HIGH, TABLE_H, BENCH_X, BENCH_H, BAYS } from './hall_layout.js';
import { orderMould, shaft, carvedCorbel, course } from './hall_arch.js';
import { hallArt, tailCut } from './hall_art.js';
import { createHearthFire } from './hall_fire.js';

const T = P.tint;
const dk = (c, k) => c.map((v) => Math.min(1, v * k));
const ST = 'h_stone', TR = 'h_trim', DK = 'h_dark', SH = 'h_shaft';

// ---------------------------------------------------------------- hearth
/** Monumental fireplace. Frame: origin on the floor at the room boundary, +z into the hall. */
function hearth(k, house, seed) {
  const R = rng(seed);
  const w = 3.8, h = 3.0, rise = 1.15, F = 1.55, B = -0.9, J = 1.05, top = 4.15;
  const out = opening(w, h, 'tudor', rise, 10);
  const hw = w / 2 + J;
  // hearth slab
  k.m('flag_dark'); k.rb(0, 0.05, (B + F + 0.7) / 2, hw * 2 + 0.5, 0.1, F + 0.7 - B, 0.03);
  // body
  k.m(ST, 0.95);
  const outer = offset2(out, 0.36);
  k.wall(-hw, 0, hw, top, [{ pts: outer.map(([x, y]) => [x, y < 0.01 ? -0.01 : y]) }], { z: F, step: 1, pen: (x, y) => k.dirt(0.5 * (1 - smoothstep(0, 1.6, Math.abs(x) - w / 2 + 0.6)) * smoothstep(1.5, 3.5, y)) });
  for (const s of [-1, 1]) k.rectZY(0.4, 0, F, top, s * hw, s);
  // firebox
  const back = out.map(([x, y]) => [x * 0.78, y * 1.05]);
  k.m('soot', 1); k.reveal(out, F - 0.4, back, B, { aoA: 0.9, aoB: 0.6 });
  k.occ(0.6); k.poly(back, B); k.pen();
  k.m('h_fireback'); k.tf(0, 0.3, B + 0.04, 0, () => { const o = opening(1.8, 1.7, 'tudor', 0.5, 6); k.slab(o, 0, 0.05, { bevel: 0.02 }); k.tbar(circleCW(0, 0.85, 0.45, 20), 0.06, 0.05, 0.05, { loop: true }); k.tbar(foil(0, 0.85, 0.4, 6, 0.3, 5), 0.04, 0.04, 0.05, { loop: true }); });
  // moulded surround
  k.m(TR);
  orderMould(k, out, 0.42, 0.4, F, 2, { lip: 0.1 });
  // close the joint between the moulding and the chimney breast
  k.reveal(outer, F, offset2(out, 0.05), F - 0.42, { aoA: 0.8, aoB: 0.6 });
  // jamb piers with clustered shafts
  for (const s of [-1, 1]) {
    const x = s * (w / 2 + 0.75);
    k.m(TR); k.rb(x, 0.3, F + 0.05, 0.62, 0.6, 0.5, 0.04);
    for (const [dx, r, m] of [[-0.17, 0.09, SH], [0.02, 0.13, TR], [0.2, 0.09, SH]]) {
      k.m(m); shaft(k, x + s * dx, F + 0.12, r, 0.7, 2.9, 10); k.m(TR);
      columnBase(k, x + s * dx, 0.6, F + 0.12, r, { seg: 10, h: 0.2 }); capital(k, x + s * dx, 2.85, F + 0.12, r, 0.3, { seg: 10, leaves: 5 });
    }
    k.tf(x, top - 0.25, F, 0, () => carvedCorbel(k, 0.55, seed + s));
  }
  // frieze and mantel
  k.m('h_carved'); k.rb(0, 3.72, F + 0.03, w + 0.4, 0.3, 0.08, 0.02);
  k.m(TR);
  k.courseAlong([[-hw, top - 0.3, 0.4], [-hw, top - 0.3, F], [hw, top - 0.3, F], [hw, top - 0.3, 0.4]], PROF.cornice(0.9), { side: 1 });
  k.rb(0, top + 0.14, (F + 0.7) / 2 + 0.1, hw * 2 + 0.5, 0.16, F + 0.1, 0.04);
  // cresting above the mantel, meeting the gallery
  for (let i = -7; i <= 7; i++) { if (Math.abs(i) < 2) continue; k.turn(i * 0.38, top + 0.22, F + 0.2, 0.09, 0.4 + (i % 2 ? 0.1 : 0), TURN.finial, 6); }
  // overmantel shield
  k.tf(0, top + 0.75, F + 0.32, 0, () => P.shield(k, 1.5, 'art_crest_' + house, { rim: 'gold_old' }));
  k.m(TR); k.rb(0, top + 0.6, F - 0.1, 1.5, 0.9, 0.8, 0.05);
  // fire dogs and logs
  const fz = 0.35;
  k.m('iron');
  for (const s of [-1, 1]) {
    const x = s * 1.05;
    k.rb(x, 0.3, fz, 0.08, 0.08, 1.3, 0.02);
    k.turn(x, 0.1, fz + 0.65, 0.07, 1.0, TURN.post, 8);
    k.pipe(qbez([x, 0.35, fz + 0.65], [x + s * 0.25, 0.3, fz + 0.75], [x + s * 0.28, 0.1, fz + 0.8], 5), 0.035, 5);
    k.pipe(qbez([x, 0.35, fz + 0.65], [x - s * 0.25, 0.3, fz + 0.75], [x - s * 0.28, 0.1, fz + 0.8], 5), 0.035, 5);
    k.m('brass'); k.ball(x, 1.18, fz + 0.65, 0.1, 1, 10); k.turn(x, 1.26, fz + 0.65, 0.04, 0.18, TURN.finial, 6); k.m('iron');
  }
  for (let i = 0; i < 7; i++) k.rod([-1.05 + i * 0.35, 0.32, fz - 0.5], [-1.05 + i * 0.35, 0.32, fz + 0.5], 0.025, 4);
  k.m('coal');
  k.surf(14, 8, (u, v) => { const q = Math.sin(u * PI) * Math.sin(v * PI); return [(u - 0.5) * 2.8, 0.11 + q * 0.22 + noise2(u * 7, v * 5, seed) * 0.05 * q, fz + (v - 0.5) * 1.3]; }, { face: [0, 1, 0], uv: [2.8, 1.3], pen: (u, v) => k.dirt(0.03 + 0.7 * Math.sin(u * PI) * Math.sin(v * PI)) });
  k.m('ember');
  const logs = [[0, 0.48, 0.25, 0.05, 2.3], [0.1, 0.48, -0.25, -0.08, 2.2], [-0.1, 0.5, 0, 0.02, 2.4], [0.2, 0.7, 0.05, 0.4, 1.9], [-0.25, 0.7, -0.1, -0.45, 1.9], [0, 0.86, -0.1, 0.15, 1.5], [0.5, 0.62, 0.25, 1.1, 1.1]];
  for (const [lx, ly, lz, a, L] of logs) {
    const c = Math.cos(a) * L / 2, d = Math.sin(a) * L / 2 * 0.7, r = R.range(0.12, 0.17);
    k.pipe([[lx - c, ly, fz + lz - d], [lx, ly + 0.03, fz + lz], [lx + c, ly + 0.02, fz + lz + d]], (t) => r * (1 - t * 0.2), 8, { caps: true, pen: (t) => k.dirt(0.1 + 0.6 * Math.sin(t * PI)) });
  }
  k.pen();
  return { w, h, fz, F, hw, top };
}

// ---------------------------------------------------------------- banners
/** k: kit for cloth, hw: kit for hardware (same frame). */
function greatBanner(k, w, h, mat, o = {}) {
  const hw = o.hw || k;
  const seed = o.seed ?? k.R() * 10, tail = o.tail || 'swallow', amp = o.amp ?? w * 0.045, folds = o.folds || 5;
  const foot = (u) => { const q = Math.abs(u - 0.5) * 2; return tail === 'v' ? q * w * 0.4 : tail === 'swallow' ? tailCut(u) * w : tail === 'tri' ? Math.abs(((u * 3) % 1) - 0.5) * 2 * w * 0.16 : 0; };
  const F = (u, v) => {
    const yb = foot(u), y = -h + yb + (h - yb) * v, t = -y / h;
    const f = Math.sin(u * PI * folds + seed + t * 1.4) + 0.45 * Math.sin(u * PI * folds * 2.1 + seed * 2 + t);
    const billow = Math.sin(t * 3.2 + seed) * amp * 1.5 * t;
    return [(u - 0.5) * w * (1 - 0.03 * t), y, f * amp * (0.25 + t) + billow, f];
  };
  k.m(mat, o.tint || 1);
  const nu = o.nu || 20, nv = o.nv || 24, sway = o.sway ?? 1;
  for (const s of o.both === false ? [1] : [1, -1]) k.surf(nu, nv, (u, v) => { const p = F(u, v); return [p[0], p[1], p[2] + s * 0.006]; }, { face: [0, 0, s], raw: true, uv: (u, v, p) => [s > 0 ? u : 1 - u, 1 + p[1] / h], pen: (u, v, p) => { k.sway(sway * Math.pow(-p[1] / h, 1.5)); k.occ(0.7 + 0.3 * saturate(0.5 + 0.5 * F(u, v)[3] * s)); } });
  k.pen();
  const tc = o.trim || T('#a08040');
  hw.m('cloth', tc);
  const sw = (y) => hw.sway(sway * Math.pow(Math.min(1, -y / h), 1.5));
  const edge = []; for (let i = 0; i <= 24; i++) edge.push(F(i / 24, 0));
  sw(-h); hw.pipe(edge, w * 0.007, 4);
  const tips = tail === 'v' ? [0.5] : tail === 'tri' ? [1 / 6, 0.5, 5 / 6] : [0.01, 0.99];
  for (const u of tips) { const p = F(u, 0); hw.turn(p[0], p[1] - w * 0.13, p[2], w * 0.022, w * 0.13, [[1, 0], [0.8, 0.5], [0.4, 0.7], [0.7, 0.8], [0.2, 1]], 6); }
  hw.pen();
  const r = Math.max(0.025, w * 0.016);
  hw.m('oak_dark'); hw.rod([-w / 2 - w * 0.08, 0.02, 0], [w / 2 + w * 0.08, 0.02, 0], r, 8);
  hw.m('gold_old');
  for (const s of [-1, 1]) hw.along([s * (w / 2 + w * 0.08), 0.02, 0], [s, 0, 0], () => hw.turn(0, 0, 0, r * 2.4, r * 8, TURN.finial, 8));
  hw.m('cloth', dk(tc, 0.6));
  const n = Math.round(w / 0.4);
  for (let i = 0; i <= n; i++) hw.bx(lerp(-w / 2 + 0.05, w / 2 - 0.05, i / n), 0.0, 0, 0.08, r * 3.2, r * 3);
  if (o.back) { hw.m('iron'); for (const s of [-1, 1]) hw.rod([s * w * 0.42, 0.02, 0], [s * w * 0.42, 0.02, -o.back], 0.025, 4); }
}

// ---------------------------------------------------------------- hourglasses
const HG = { y0: 1.25, H: 3.0, R: 0.52 };
const hgR = (t) => { // t 0..1 over full height
  const u = Math.abs(t - 0.5) * 2;
  return HG.R * (0.07 + 0.93 * Math.pow(Math.sin(Math.min(1, u * 1.08) * PI * 0.62), 1.3)) * (u > 0.93 ? 1 - (u - 0.93) * 3 : 1);
};
function hourglassFrame(k, house) {
  const C = HCOL[house], { y0, H, R } = HG;
  const metal = house === 'slytherin' ? 'silver' : house === 'ravenclaw' ? 'bronze' : 'gold_old';
  // plinth
  k.m(TR);
  const oct = (r) => Array.from({ length: 8 }, (_, i) => { const a = (i / 8) * TAU + PI / 8; return [Math.cos(a) * r, Math.sin(a) * r]; });
  k.prism(oct(0.95), 0, 0.25, { bevel: 0.05 });
  k.m(SH); k.prism(oct(0.78), 0.25, y0 - 0.3, {});
  k.m(TR); k.prism(oct(0.9), y0 - 0.3, y0 - 0.12, { bevel: 0.05, back: true });
  k.tf(0, 0.62, 0.73, 0, () => P.shield(k, 0.75, 'art_crest_' + house, { rim: metal }));
  // frame
  k.m('walnut');
  k.lathe2(0, y0 - 0.12, 0, [[0.7, 0], [0.78, 0.04], [0.78, 0.12], [0.7, 0.16], [0, 0.16]], { seg: 8, flat: true, fixed: true, phase: PI / 8 });
  const yt = y0 + H + 0.04;
  k.lathe2(0, yt, 0, [[0, 0], [0.7, 0], [0.78, 0.04], [0.78, 0.12], [0.7, 0.16], [0.5, 0.2], [0, 0.2]], { seg: 8, flat: true, fixed: true, phase: PI / 8 });
  k.m(metal);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU + PI / 4, x = Math.cos(a) * 0.68, z = Math.sin(a) * 0.68;
    k.turn(x, y0 + 0.04, z, 0.045, H, [[1.5, 0], [1.5, 0.02], [1, 0.04], [1.4, 0.1], [0.9, 0.2], [0.8, 0.45], [1.5, 0.5], [0.8, 0.55], [0.9, 0.8], [1.4, 0.9], [1, 0.96], [1.5, 0.98], [1.5, 1]], 8);
    k.turn(x, yt + 0.16, z, 0.06, 0.35, TURN.finial, 8);
    k.pipe(qbez([x, yt + 0.18, z], [x * 0.8, yt + 0.7, z * 0.8], [0, yt + 0.75, 0], 8), 0.03, 6);
  }
  k.turn(0, yt + 0.7, 0, 0.1, 0.5, TURN.finial, 8);
  k.torus(0, y0 + 0.04 + H / 2, 0, 0.09, 0.035, 12, 6);
  for (const y of [y0 + 0.06, yt - 0.02]) k.torus(0, y, 0, hgR(0) * 1.02, 0.04, 20, 6);
  k.m('gem', C.gem); k.ball(0, yt + 0.62, 0, 0.1, 1.3, 8);
  // glass
  k.m('h_glass');
  const prof = []; for (let i = 0; i <= 32; i++) prof.push([hgR(i / 32), (i / 32) * H]);
  k.lathe2(0, y0 + 0.04, 0, prof, { seg: 24, crease: 85 });
}

const NB = 28;
const bandT = (up, i) => (up ? 0.505 + (i / NB) * 0.44 : 0.015 + (i / NB) * 0.45);
/** Gem fill split into horizontal bands, each bound to its own bone. */
function gemColumn(k) {
  const { H } = HG, R = rng('gems');
  k.m('h_gems');
  for (const up of [0, 1]) for (let i = 0; i < NB; i++) {
    k.bone(up * NB + i);
    const t0 = bandT(up, i), t1 = bandT(up, i + 1), r0 = hgR(t0) * 0.92, r1 = hgR(t1) * 0.92;
    k.c(1); k.lathe2(0, 0, 0, [[r0, t0 * H], [r1, t1 * H]], { seg: 18, crease: 85, fixed: true });
    for (let j = 0; j < 9; j++) {
      const t = lerp(t0, t1, R()), a = R() * TAU, r = hgR(t) * 0.9;
      k.c(R.range(0.55, 1));
      k.lathe2(Math.cos(a) * r, t * H, Math.sin(a) * r, [[0, -0.03], [0.03, 0], [0, 0.03]], { seg: 4, flat: true, fixed: true, phase: a });
    }
  }
  // caps: unit radius mounds
  for (const up of [0, 1]) {
    k.bone(NB * 2 + up); k.c(1);
    const hgt = up ? -0.25 : 0.4;
    k.lathe2(0, 0, 0, up ? [[1, 0], [0.6, hgt * 0.5], [0, hgt]] : [[1, 0], [0.7, hgt * 0.45], [0.3, hgt * 0.85], [0, hgt]], { seg: 18, crease: 85, fixed: true });
    for (let j = 0; j < 40; j++) { const a = R() * TAU, d = Math.sqrt(R()) * 0.95; k.c(R.range(0.55, 1)); k.lathe2(Math.cos(a) * d, hgt * (1 - d) * (up ? 1 : 1.1), Math.sin(a) * d, [[0, -0.07], [0.07, 0], [0, 0.07]], { seg: 4, flat: true, fixed: true, phase: a }); }
  }
  k.bone(null);
}

// ---------------------------------------------------------------- reredos
function reredos(k, y0, y1) {
  // carved screen on the wall behind the high table; frame on the wall face
  const hw = 8.6;
  k.m('oak_dark');
  k.rb(0, (y0 + y1) / 2, 0.08, hw * 2, y1 - y0, 0.16, 0.03);
  const n = 11, p = (hw * 2) / n;
  for (let i = 0; i < n; i++) {
    const x = -hw + p * (i + 0.5), c = Math.abs(i - 5);
    if (c <= 1) continue;
    const ph = y1 - y0 - 0.5;
    k.tf(x, y0 + 0.25, 0.16, 0, () => {
      const o = opening(p - 0.3, ph, 'rise', 0.9, 6);
      k.m('velvet', T(i % 2 ? '#4a1018' : '#1c2440')); k.poly(o, 0.01);
      k.m('oak'); k.archMould(o, PROF.archSimple(0.4), 0);
      tracery(k, p - 0.3, ph, { lights: 2, rise: 0.9, bar: 0.05, depth: 0.06, z: 0.01, n: 5, transoms: [ph * 0.45] });
      k.m('gold_old'); k.ball(0, ph * 0.25, 0.06, 0.12, 1, 8);
    });
  }
  k.m('oak');
  for (let i = 0; i <= n; i++) {
    const x = -hw + p * i; if (Math.abs(x) < 2) continue;
    k.rb(x, (y0 + y1) / 2, 0.22, 0.16, y1 - y0, 0.2, 0.03);
    pinnacle(k, x, y1, 0.22, 0.18, 1.1, { crockets: false });
  }
  course(k, -hw, hw, y1 - 0.2, PROF.cornice(0.6), 0.16);
  course(k, -hw, hw, y0, PROF.string(1), 0.16);
}

function brazier(k) {
  k.m('iron');
  for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU, c = Math.cos(a), s = Math.sin(a); k.pipe(spline([[c * 0.45, 0, s * 0.45], [c * 0.3, 0.3, s * 0.3], [c * 0.12, 0.8, s * 0.12], [c * 0.3, 1.25, s * 0.3]], 4), 0.03, 6); }
  k.torus(0, 0.8, 0, 0.13, 0.03, 12, 5);
  k.lathe2(0, 1.15, 0, [[0, 0], [0.2, 0.03], [0.38, 0.15], [0.45, 0.3], [0.47, 0.32], [0.42, 0.32], [0.36, 0.18]], { seg: 16, crease: 60 });
  for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU; k.rod([Math.cos(a) * 0.45, 1.45, Math.sin(a) * 0.45], [Math.cos(a) * 0.5, 1.65, Math.sin(a) * 0.5], 0.015, 4, 0.005); }
  k.m('coal'); k.dirt(0.9); k.blob(0, 1.42, 0, 0.38, 0.12, 0.38, 0.2, 3, 10); k.pen();
}

// ---------------------------------------------------------------- build
export async function buildDecor(room, W, lay, arch, furn) {
  const ctx = W.ctx, M = W.mats, f = room.f, k = room.k, R = rng('hall-decor');
  const out = { fires: [], hourglasses: [], lights: [] };
  const cache = new Map();
  const tpl = (n, fn) => { let t = cache.get(n); if (!t) { t = new Kit(4096); t.R = rng(n); t.info = fn(t); cache.set(n, t); } return t; };

  if (!M.ids.has('h_gems')) {
    M.define('h_gems', 'flat', 1, [0.55, 0.55, 0.55], [0.55, 0.55, 0.55], 0.2, { mode: 'gem', x: 0.45, spec: 0.8, metal: 0.1 });
    const gid = ctx.materials.register('halls_h_glass', { interior: true, shader: W.fx.glass, renderClass: 'transparent', color: [0.6, 0.65, 0.7], opacity: 0.08 });
    M.ids.set('h_glass', gid);
    M.define('h_fireback', 'hammered', 0.8, [0.05, 0.045, 0.04], [0.04, 0.03, 0.025], 0.8, { spec: 0.2 });
    const d = M.def('art_arms'); M.variant('h_arms', 'art_arms', { color: [0.8, 0.78, 0.76], params2: [d.params2[0] * 0.7, 0.12, 1, 0.015] });
  }

  // ---- hearths ----
  const flames = await createHearthFire(room, W, FIRES.map(([side, z]) => ({ p: [side * (HX - 0.55), 0.5, z], yaw: side < 0 ? PI / 2 : -PI / 2, w: 2.6, h: 2.0, d: 0.7 })));
  FIRES.forEach(([side, z], i) => {
    const house = side < 0 ? (z < 0 ? 'gryffindor' : 'hufflepuff') : (z < 0 ? 'slytherin' : 'ravenclaw');
    const yaw = side < 0 ? PI / 2 : -PI / 2, x = side * HX;
    const t = tpl('hearth' + i, (q) => hearth(q, house, i + 1)), I = t.info;
    k.put(t, x, 0, z, yaw);
    const at = (d, y, u = 0) => [x - side * d, y, z + (side < 0 ? -u : u)];
    const p = at(I.fz, 0.45);
    const e1 = flames ? flames[i] : room.fx('fire', p[0], p[1], p[2], 2.8, 2.0, { d: 0.9, yaw, flag: 3, i: 0.75 });
    const e2 = flames ? null : room.fx('fire', p[0] - side * 0.25, p[1] + 0.05, p[2] + 0.4, 1.8, 1.4, { d: 0.6, yaw: yaw + 0.4, flag: 3, i: 0.55 });
    const em = room.fx('embers', p[0], p[1] + 0.3, p[2], 2.2, 2.4, { d: 0.8, yaw, flag: 3 });
    const sh = room.fx('shimmer', p[0] - side * 0.6, p[1] + 1.2, p[2], 2.8, 2.6, { flag: 3 });
    const halo = room.fx('halo', ...at(I.F + 0.3, 1.4), 5, 5, { color: [0.06, 0.025, 0.008], flag: 3 });
    const l1 = room.light(...at(I.F + 1.0, 1.3), { i: 60, r: 13, color: [1, 0.45, 0.15], flicker: 0.16, size: 1.0, mode: 'always', vol: 0.4 });
    const l2 = room.light(...at(I.fz + 0.5, 1.2), { i: 2.5, r: 3.5, color: [1, 0.4, 0.12], flicker: 0.22, size: 0.8, mode: 'always', vol: 0 });
    const [cx, , cz] = at(I.F / 2 + 0.1, 0);
    room.col(cx, 0, cz, I.F + 0.3, 4, I.hw * 2);
    const fire = { fx: [e1, e2, em, sh, halo].filter(Boolean), lights: [l1, l2], on: true };
    const state = { lit: true };
    const set = (on) => { if (state.lit === on) return false; state.lit = fire.on = on; for (const e of fire.fx) room.setFx(e, on); for (const l of fire.lights) l.on = on ? 1 : 0; ctx.events.emit('audio:play', { name: on ? 'ignite' : 'whoosh', position: e1.p, volume: 0.8 }); it.prompt = on ? '熄灭炉火 Extinguish fire' : '点燃炉火 Light fire'; };
    const it = room.item({ kind: 'torch', position: room.W(...at(I.F, 1.2)), radius: 1.6, state, prompt: '熄灭炉火 Extinguish fire', tags: ['light', 'fire', 'fireplace'], actions: { ignite: () => set(true), extinguish: () => set(false), use: () => set(!state.lit) } });
    out.fires.push(fire);
    // mantel candles
    for (const s of [-1, 1]) { const q = at(I.F - 0.05, I.top + 0.22, s * 1.6); room.candles(f, q[0], q[1], q[2] , yaw, (c) => P.candleCluster(c, 0, 0, 0, 3, { s: 1.6, mat: 'brass' })); }
  });

  // ---- torches on a few piers, flanking the doors and the ends of the hall ----
  const lit = new Set(['1:-31.5', '1:-22.5', '-1:-31.5', '-1:4.5', '1:4.5', '-1:31.5', '1:31.5']);
  for (const t of arch.torches) {
    if (!lit.has(t.side + ':' + t.z)) continue;
    const r = room.build(f, t.p[0], t.p[1], t.p[2], t.yaw, (q) => P.torch(q, { s: 1.4, light: 18, r: 10 }));
    for (const l of r.lights) { l.mode = 'always'; l.vol = 0.3; out.lights.push(l); }
  }

  // ---- banners ----
  const art = await hallArt(W), bk = art.kit(room);
  const trimOf = (h) => T(h === 'hufflepuff' ? '#2a2622' : HCOL[h].b).map((v) => v * 0.8);
  const hang = (x, y, z, yaw, w, house, o) => {
    const seed = R() * 10;
    bk.push(m4.compose([x, y, z], yaw)); f.push(m4.compose([x, y, z], yaw));
    greatBanner(bk, w, w * 3, art.mat(house), { hw: f, seed, trim: trimOf(house), tail: 'swallow', ...o });
    bk.pop(); f.pop();
  };
  for (const b of arch.bannerHooks) {
    let house;
    if (b.end) house = b.end > 0 ? (b.x < 0 ? 'gryffindor' : 'slytherin') : (b.x < 0 ? 'hufflepuff' : 'ravenclaw');
    else if (b.side < 0) house = b.z < -30 ? 'gryffindor' : 'hufflepuff';
    else { const i = BAYS.indexOf(b.z); if (i % 2 === 1 && i !== 7) continue; house = ['slytherin', 'ravenclaw', 'slytherin', 'gryffindor', 'ravenclaw', 'hufflepuff', 'slytherin', 'ravenclaw', 'ravenclaw'][i]; }
    hang(b.p[0], b.end ? 17.4 : 18.4, b.p[2], b.yaw, b.end ? 2.6 : 3.0, house, { back: 0.8, sway: 0.6, both: false });
  }
  // banners floating over each table
  for (const b of lay.hanging) hang(b.x, b.y, b.z, PI + R.range(-0.06, 0.06), b.w, b.house, { sway: 1 });

  // ---- reredos and the school arms ----
  const S = arch.south;
  f.tf(0, 0, S.z, PI, () => {
    reredos(f, S.y0 + 0.1, S.sill - 1.9);
    // cloth of estate behind the throne
    f.m('velvet', T('#4a0e18'));
    f.tf(0, S.y0 + 0.1, 0.3, 0, () => f.drape(5.6, S.sill - 1.6 - S.y0, { folds: 12, amp: 0.06, nv: 6, both: false }));
  });
  f.tf(0, S.sill - 1.25, S.z - 0.75, PI, () => greatBanner(f, 4.5, 6.0, 'h_arms', { tail: 'tri', amp: 0.05, folds: 5, nu: 24, nv: 24, sway: 0.4, back: 0.8, both: false }));

  // ---- dais dressing ----
  for (const s of [-1, 1]) {
    const run = (DAIS.steps - 1) * DAIS.tread, x = s * (DAIS.x + 0.3), z = DAIS.z0 - run / 2 + 0.1, y = DAIS.h + 0.29;
    f.put(tpl('brazier', brazier), x, y, z, 0, 0.9);
    const e = room.fx('torch', x, y + 1.3, z, 0.8, 1.1, { flag: 3 });
    room.fx('embers', x, y + 1.4, z, 0.6, 2.2, { flag: 3 });
    const l = room.light(x - s * 0.4, y + 2.0, z - 0.4, { i: 24, r: 11, color: [1, 0.5, 0.2], flicker: 0.15, size: 0.5, mode: 'always', vol: 0.4 });
    room.candleItem(e.p, [e], [l], 'torch'); out.lights.push(l);
    // floor candelabra behind the high table ends
    room.candles(f, s * 9.4, DAIS.h, 35.7, 0, (q) => P.floorCandelabra(q, { mat: 'gold_old', h: 1.7 }));
  }
  // light washing the arms and the high table
  out.lights.push(room.light(0, 8.5, 38.5, { i: 22, r: 10, color: [1, 0.68, 0.4], flicker: 0.03, size: 1.5, mode: 'always', vol: 0.1 }));

  // ---- hourglasses on the north wall ----
  await buildHourglasses(room, W, arch, out);

  // ---- niche dressing and small props ----
  const taps = { '-1': ['art_tap_red', 'art_crest_gryffindor', 'art_crest_hufflepuff'], 1: ['art_tap_green', 'art_tap_blue', 'art_crest_slytherin'] };
  for (const n of arch.niches) {
    if (n.i !== 0) continue;
    const [x, , z] = n.p, xw = n.side * (HX - 0.17);
    const r = R();
    if (r < 0.45) f.tf(xw, 1.0, z, n.yaw, () => P.tapestry(f, 1.5, 2.0, R.pick(taps[n.side]), { z: 0.08 }));
    else if (r < 0.8) f.tf(xw, 2.6, z, n.yaw, () => P.shield(f, 1.3, 'art_crest_' + (n.side < 0 ? R.pick(['gryffindor', 'hufflepuff']) : R.pick(['slytherin', 'ravenclaw']))));
    // candles left on the stone bench
    if (R() < 0.5) { const zz = z + R.range(-2.5, 2.5); room.candles(f, n.side * (HX - 1.0), 0.5, zz, 0, (q) => P.candleCluster(q, 0, 0, 0, 3, { s: 1.3 })); }
  }
  // urns in the side niches of a few bays
  arch.niches.filter((n, i) => n.i !== 0 && i % 4 === 0).forEach((n) => iVase(room, n.side * (HX - 1.0), 0.5, n.z, 1.8));

  // a few stools near the north end
  for (const [x, z] of [[-12.6, -38.5], [12.4, -37.5], [-10.8, -40.4]]) {
    room.movable(tplStool(W, 'oak_old'), x, 0, z, R() * 3, { kind: 'prop', lift: 0.25, radius: 0.3, tags: ['chair'] });
  }
  // books and jugs left at the table ends
  lay.tables.forEach((t, i) => {
    iBook(room, t.x + 0.3, TABLE_H, t.z0 + 0.22, 0.3 * i);
    iBook(room, t.x - 0.35, TABLE_H, t.z1 - 0.22, 1 + i);
    iJug(room, t.x - 0.1, TABLE_H, t.z0 + 0.2);
    if (i % 2 === 0) iBook(room, (i ? 1 : -1) * (HX - 1.0), 0.5, i ? 1.2 : -16.6, 0.5);
  });
  iVase(room, -10.0, DAIS.h + HIGH.h, HIGH.z - 0.2, 1.2); iVase(room, 10.0, DAIS.h + HIGH.h, HIGH.z - 0.2, 1.2);
  iBook(room, 0.6, DAIS.h + HIGH.h + 0.004, HIGH.z + 0.3, 0.2);
  // a couple of spare chairs by the back passage
  for (const s of [-1, 1]) room.movable(tplChair(W, 'oak_dark', '#5a1418'), -13.4, 0, 37.5 + s * 0.6, PI / 2 + s * 0.2, { kind: 'prop', lift: 0.5, radius: 0.45, tags: ['chair'] });
  return out;
}

async function buildHourglasses(room, W, arch, out) {
  const ctx = W.ctx, M = W.mats, f = room.f, k = room.k;
  const START = { gryffindor: 0.62, slytherin: 0.74, ravenclaw: 0.55, hufflepuff: 0.4 };
  const xs = [-7.3, -4.3, 4.3, 7.3], z = arch.north.z + 1.05;
  // niches behind
  k.tf(0, 0, arch.north.z, 0, () => {
    for (const x of xs) k.tf(x, 0, 0, 0, () => {
      const o = opening(2.1, 4.7, 'rise', 1.4, 8);
      k.m(TR); k.archMould(o, PROF.archSimple(0.8), 0);
    });
  });
  const y = HG.y0 + 0.04, NBN = NB * 2 + 2;
  const q = new Kit(8192); gemColumn(q); W.stats.tris += q.triangleCount;
  const bones = ctx.scene.allocBones(NBN * 4);
  const insts = HOUSES.map((h, i) => ({ position: room.W(xs[i], y, z), color: [...HCOL[h].gem, 1] }));
  room.addBatch(ctx.scene.addInstances(ctx.scene.createMesh(q, { name: 'halls.hgems' }), { name: 'halls.hgems', instances: insts, bones, bonesPerInstance: NBN, layers: 'interior', castShadow: false, lightGroup: room.gid, shelter: false }), 1);
  const I = m4.create(), HID = m4.compose([0, 0, 0], 0, 0.00001);
  W.hourglasses ||= [];
  HOUSES.forEach((house, i) => {
    const x = xs[i], C = HCOL[house];
    f.tf(x, 0, z, 0, () => hourglassFrame(f, house));
    f.m('velvet', dk(T(C.a), house === 'hufflepuff' ? 0.22 : 0.45)); f.poly(shiftP(opening(2.1, 4.7, 'rise', 1.4, 8), x, 0.05), arch.north.z + 0.04);
    room.colCyl(x, 0, z, 0.95, 4.5);
    const lc = C.gem.map((c) => 0.15 + c * 0.85);
    const l = room.light(x, 2.4, z + 1.3, { i: 6, r: 6, color: lc, flicker: 0.03, size: 0.6, mode: 'always', vol: 0.3 });
    const halo = room.fx('halo', x, 2.0, z + 0.3, 2.6, 2.6, { color: C.gem.map((c) => c * 0.03), flag: 1 });
    const twin = W.hourglasses.find((g) => g.house === house), v0 = twin ? (twin.get ? twin.get() : twin.target) : START[house];
    const G = { house, value: v0, target: v0, pos: room.W(x, 2.6, z), light: l };
    out.lights.push(l);
    G.apply = (v) => {
      const o = i * NBN;
      const nl = Math.round(v * NB * 0.95), nu = Math.round(Math.sqrt(1 - v) * NB * 0.95);
      for (let b = 0; b < NB; b++) { bones.set(o + b, b < nl ? I : HID); bones.set(o + NB + b, b < nu ? I : HID); }
      const cap = (b, up, n) => { if (n <= 0) return bones.set(o + b, HID); const t = bandT(up, n), r = hgR(t) * 0.92; bones.set(o + b, m4.compose([0, t * HG.H, 0], 0, [r, r, r])); };
      cap(NB * 2, 0, nl); cap(NB * 2 + 1, 1, nu > 1 ? nu : 0);
      l.base = 0.6 + 0.8 * v; l.k = l.base;
      halo.i = 0.4 + v; if (halo.batch) room.setFx(halo, true);
    };
    G.set = (v, o) => {
      v = +v; if (!isFinite(v)) return G.target;
      G.target = clamp(v > 1 ? v / 500 : v, 0, 1);
      if (o?.instant || ctx.isCapture || ctx.clock?.frozen || !room.visible) { G.value = G.target; G.apply(G.value); }
      return G.target;
    };
    G.get = () => G.target;
    G.apply(G.value);
    W.hourglasses.push(G); out.hourglasses.push(G);
    const name = house[0].toUpperCase() + house.slice(1);
    room.item({ kind: 'prop', position: room.W(x, 1.8, z + 0.8), radius: 1.0, state: { house, get points() { return Math.round(G.target * 500); } }, tags: ['hourglass', house], prompt: `查看学院分 ${name} points`,
      actions: { use: () => { ctx.events.emit('audio:play', { name: 'magic_chime', position: G.pos, volume: 0.5 }); ctx.events.emit('fx:burst', { kind: 'sparkle', position: G.pos, color: C.gem }); ctx.particles.emit({ position: G.pos, count: 40, speed: 1.2, life: 1.2, size: 0.04, sizeEnd: 0, color: C.gem, intensity: 6, shape: 'spark', drag: 1.5 }); return Math.round(G.target * 500); } } });
  });
  room.updaters.push((dt) => {
    for (const G of out.hourglasses) {
      if (G.value === G.target || dt <= 0) continue;
      const d = G.target - G.value, st = Math.max(0.08, Math.abs(d) * 1.5) * dt;
      G.value = Math.abs(d) <= st ? G.target : G.value + Math.sign(d) * st; G.apply(G.value);
    }
  });
}
