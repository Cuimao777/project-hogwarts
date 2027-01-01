// Slytherin common room: bespoke furniture, lamps and curios. Origin on the floor, front faces +Z.
import { PROF, TURN, v3, opening, archHead, offset2, spline, bez, qbez, foil, lerp, smoothstep, PI, TAU, rng } from '../kit.js';
import { pinnacle } from '../arch.js';
import * as P from '../props.js';
import { M, tube, serpent, serpentHead, serpentRelief, coiledSerpent, skull, chain, rosette, tufted, frame, resample, cached, stud } from './sly_geo.js';

const BOOKS = ['#1d3327', '#2a2622', '#3b2a1e', '#23302c', '#4a1c18', '#1c2420', '#3a3a34', '#2c3b2a', '#4b3b28'].map((c) => P.tint(c));
export const bookCol = (R) => R.pick(BOOKS);

/** Side profile extrusion: pts in (z, y), thickness along x centred at cx. */
const side = (k, cx, t, pts, o = {}) => k.tf(cx, 0, 0, -PI / 2, () => k.slab(pts, -t / 2, t / 2, { back: true, bevel: o.bevel ?? Math.min(0.01, t * 0.25), ...o }));

function twist(k, x, y, z, r, h, turns = 3, seg = 10) {
  const n = Math.max(6, Math.round(turns * 4)), pr = [];
  for (let i = 0; i <= n; i++) pr.push([r, (h * i) / n]);
  k.lathe2(x, y, z, pr, { seg, crease: 80, mod: (a, t) => 1 + 0.16 * Math.cos(a * 2 - t * turns * TAU), pen: (i, t, a, m) => k.occ(0.7 + (m - 0.84) * 0.9) });
}
function finial(k, x, y, z, r, h) {
  k.lathe2(x, y, z, [[r * 0.9, 0], [r, h * 0.08], [r * 0.55, h * 0.16], [r * 0.95, h * 0.36], [r * 0.8, h * 0.52], [r * 0.35, h * 0.7], [r * 0.45, h * 0.76], [r * 0.2, h * 0.84], [0, h]], { seg: 8, crease: 60 });
}
function studs(k, a, b, n, r = 0.007) { for (let i = 0; i < n; i++) { const p = v3.lerp(a, b, n === 1 ? 0.5 : i / (n - 1)); stud(k, p[0], p[1], p[2], r); } }

// ------------------------------------------------------------------ lamps
export const LAMP = [0.25, 1.0, 0.55];
export const LAMP_L = [0.42, 1.0, 0.64];
/** Round greenish lamp in a silver cage. Origin at globe centre. */
export function globeLamp(k, r = 0.24, o = {}) {
  const seg = o.seg || 18, rings = seg < 16 ? 7 : 10, cs = seg < 16 ? 10 : 14;
  k.m(M.lamp);
  const pr = []; for (let i = 0; i <= rings; i++) { const a = -PI / 2 + (PI * i) / rings; pr.push([i === 0 || i === rings ? 0 : Math.cos(a) * r, Math.sin(a) * r * 1.05]); }
  k.lathe2(0, 0, 0, pr, { seg, crease: 89, pen: (i, t, a) => { const g = (0.4 + 0.6 * Math.sin(t * PI)) * (0.85 + 0.15 * Math.cos(a * 8)); k.c(g * (0.7 + 0.3 * Math.sin(t * PI)), g, g * 0.85); } });
  const met = o.met || M.silverD;
  k.m(met);
  // crown and foot
  k.lathe2(0, r * 0.78, 0, [[r * 0.72, -r * 0.08], [r * 0.78, 0], [r * 0.7, r * 0.08], [r * 0.5, r * 0.2], [r * 0.42, r * 0.34], [r * 0.2, r * 0.46], [r * 0.12, r * 0.62], [r * 0.18, r * 0.7], [0, r * 0.8]], { seg: cs, crease: 50 });
  k.lathe2(0, -r * 1.75, 0, [[0, 0], [r * 0.06, r * 0.2], [r * 0.16, r * 0.36], [r * 0.08, r * 0.5], [r * 0.14, r * 0.62], [r * 0.45, r * 0.78], [r * 0.66, r * 0.92], [r * 0.7, r * 1.0], [r * 0.6, r * 1.02]], { seg: cs, crease: 50 });
  // cage ribs, gently twisted like serpents
  const n = o.ribs || 8;
  for (let i = 0; i < n; i++) {
    const pts = [], nj = seg < 16 ? 6 : 10; for (let j = 0; j <= nj; j++) { const t = j / nj, b = lerp(-0.85, 0.9, t), a = (i / n) * TAU + Math.sin(t * PI * 2) * 0.12, rr = r * 1.04; pts.push([Math.cos(a) * Math.cos(b) * rr, Math.sin(b) * rr * 1.05, Math.sin(a) * Math.cos(b) * rr]); }
    tube(k, pts, r * 0.035, { seg: 3 });
  }
  k.torus(0, 0, 0, r * 1.06, r * 0.04, seg, 4);
  k.m(M.silver);
  for (let i = 0; i < n; i++) { const a = (i / n) * TAU; const c = Math.cos(a), d = Math.sin(a); stud(k, c * r * 1.09, 0, d * r * 1.09, r * 0.07, [c, 0, d]); }
  k.tf(0, r * 1.68, 0, [PI / 2, 0, 0], () => k.torus(0, 0, 0, r * 0.14, r * 0.04, 10, 4));
  return r * 1.8;
}
/** Hanging lamp with chain up to `drop` above its centre. */
export function hangingLamp(k, r, drop, o = {}) {
  const top = r * 1.8; k.put(cached('globe' + r, (q) => globeLamp(q, r, o)));
  k.m(M.iron, 1);
  if (o.triple) {
    const y1 = top + r * 2.2;
    for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU + 0.3; chain(k, [Math.cos(a) * r * 1.08, 0.01, Math.sin(a) * r * 1.08], [0, y1, 0], 0.045); }
    k.m(M.silverD); k.ball(0, y1, 0, 0.05, 1.3, 8); k.m(M.iron);
    chain(k, [0, y1, 0], [0, drop, 0], 0.08);
  } else chain(k, [0, top, 0], [0, drop, 0], 0.07);
  k.mark('halo', 0, 0, 0, { size: r * 6, color: [0.015, 0.07, 0.035] });
  if (o.light) k.mark('light', 0, -r * 1.9, 0, { i: o.light, r: o.lr || 9, color: o.lc || LAMP_L, size: r, flicker: 0.02, vol: o.vol ?? 0.15 });
}
/** Corona of small globes around a great one. */
export function corona(k, drop, o = {}) {
  const R = 0.95;
  const top = globeLamp(k, 0.34, { ribs: 10, seg: 24 });
  k.mark('halo', 0, 0, 0, { size: 2.4, color: [0.015, 0.07, 0.035] });
  k.m(M.iron);
  k.lathe2(0, 0.25, 0, [[R - 0.03, 0], [R + 0.03, 0], [R + 0.03, 0.09], [R - 0.03, 0.09], [R - 0.03, 0]], { seg: 32, crease: 30 });
  k.m(M.silverD); k.torus(0, 0.35, 0, R, 0.018, 32, 3); k.torus(0, 0.24, 0, R, 0.018, 32, 3);
  // serpents winding round the ring
  for (let s = 0; s < 2; s++) {
    const pts = []; for (let i = 0; i <= 80; i++) { const t = i / 80, a = s * PI + t * PI * 0.95, w = t * TAU * 5; const rr = R + Math.cos(w) * 0.07; pts.push([Math.cos(a) * rr, 0.3 + Math.sin(w) * 0.09, Math.sin(a) * rr]); }
    k.m(M.silver); serpent(k, pts, 0.03, { raw: true, n: 80, seg: 5, open: 0.4, scales: 0 });
  }
  const small = cached('smallglobe', (q) => { const t = globeLamp(q, 0.13, { ribs: 5, seg: 12 }); q.m(M.iron); chain(q, [0, t, 0], [0, 0.55, 0], 0.03); });
  const hub = [0, 1.35, 0];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU, x = Math.cos(a) * R, z = Math.sin(a) * R;
    k.put(small, x, -0.3, z);
    k.mark('halo', x, -0.3, z, { size: 0.8, color: LAMP.map((c) => c * 0.05) });
    if (i % 2 === 0) { k.m(M.iron); const b = a + PI / 6; chain(k, [Math.cos(b) * R, 0.34, Math.sin(b) * R], hub, 0.055); }
  }
  k.m(M.iron); chain(k, [0, top, 0], hub, 0.05);
  k.m(M.silverD); k.lathe2(0, hub[1] - 0.1, 0, [[0, 0], [0.06, 0.05], [0.1, 0.12], [0.05, 0.2], [0.03, 0.26]], { seg: 10 });
  k.m(M.iron); if (drop > hub[1] + 0.2) chain(k, [0, hub[1] + 0.14, 0], [0, drop, 0], 0.09);
  if (o.light) k.mark('light', 0, -0.8, 0, { i: o.light, r: o.lr || 13, color: LAMP_L, size: 0.7, flicker: 0.02, vol: 0.15 });
}
// ------------------------------------------------------------------ seating
/** High-backed carved chair with serpent crest. */
export function throne(k, o = {}) {
  const w = o.w || 0.62, d = 0.56, sh = 0.46, bh = o.back || 1.55, wood = o.wood || M.wood, lea = o.lea || M.leather, arms = o.arms !== false;
  const hw = w / 2, zb = -d / 2 + 0.03, zf = d / 2 - 0.03;
  k.m(wood); k.jitterUV();
  for (const s of [-1, 1]) {
    const x = s * (hw - 0.03);
    // rear stile
    k.rb(x, 0.25, zb, 0.06, 0.5, 0.06, 0.01);
    twist(k, x, 0.5, zb, 0.026, bh - 0.62, 3, 6);
    k.rb(x, bh - 0.08, zb, 0.062, 0.1, 0.062, 0.01);
    k.rb(x, 0.52, zb, 0.066, 0.06, 0.066, 0.01);
    k.keep(() => { k.m(o.rich ? M.silver : wood); finial(k, x, bh - 0.03, zb, 0.036, 0.2); });
    // front leg
    k.turn(x, 0, zf, 0.032, sh - 0.1, [[0.7, 0], [1, 0.05], [0.7, 0.12], [0.75, 0.4], [1.15, 0.62], [1, 0.75], [0.65, 0.85], [0.95, 0.92], [0.9, 1]], 8);
    k.rb(x, sh - 0.06, zf, 0.066, 0.1, 0.066, 0.01);
    // stretchers
    k.rb(x, 0.14, 0, 0.03, 0.04, d - 0.08, 0.008);
    if (arms) {
      k.turn(x, sh - 0.01, zf - 0.02, 0.022, 0.2, [[1, 0], [0.7, 0.15], [1.1, 0.4], [0.6, 0.75], [0.9, 1]], 6);
      const arm = [[x, 0.72, zb], [x, 0.69, -0.05], [x * 1.04, 0.67, 0.15], [x * 1.05, 0.665, zf + 0.02]];
      k.sweep(PROF.rect(0.065, 0.04, 0.35), spline(arm, 3), { closed: true, caps: true, crease: 70 });
      k.keep(() => { k.m(o.rich ? M.silverD : wood); k.tf(x * 1.05, 0.665, zf + 0.01, [0.35, 0, 0], () => serpentHead(k, 0.1, { seg: 6, open: 0.3, eye: o.rich ? M.gem : wood, fang: wood })); });
    }
  }
  k.rb(0, 0.14, 0, w - 0.08, 0.035, 0.03, 0.008);
  // pierced front stretcher
  k.tf(0, 0.1, zf, 0, () => { k.slab([[-hw + 0.05, 0], [hw - 0.05, 0], [hw - 0.05, 0.05], ...archHead(w * 0.5, 'ogee', 0.09, 4).reverse().map(([x, y]) => [x, y + 0.05]), [-hw + 0.05, 0.05]], -0.012, 0.012, { back: true }); });
  // seat frame & apron
  k.rb(0, sh - 0.04, 0, w, 0.05, d, 0.012);
  k.keep(() => { k.m(M.woodC); k.rb(0, sh - 0.11, zf + 0.01, w - 0.1, 0.09, 0.025, 0.006); });
  for (const s of [-1, 1]) k.rb(s * (hw - 0.03), sh - 0.1, 0, 0.025, 0.08, d - 0.1, 0.006);
  // back
  const pw = w - 0.1, ph = bh - sh - 0.08, rise = pw * 0.62;
  k.tf(0, sh + 0.02, zb, [-0.06, 0, 0], () => {
    const out = opening(pw, ph + 0.22, 'rise', rise, 8);
    k.m(wood, 0.9); k.slab(out, -0.02, 0.015, { back: true, bevel: 0.008 });
    k.m(wood); k.archMould(offset2(out, -0.05), PROF.roll(0.4), 0.015);
    k.tf(0, 0, -0.02, PI, () => { k.archMould(offset2(out, -0.06), PROF.roll(0.35), 0); k.m(M.woodC); k.rb(0, ph * 0.45, 0.005, pw - 0.2, ph * 0.6, 0.015, 0.005); });
    // crest tracery
    const cy = ph + 0.22 - rise * 0.62;
    k.m(M.woodC); k.poly(opening(pw - 0.1, ph + 0.16, 'rise', rise * 0.85, 6), 0.018);
    k.m(o.rich ? M.silver : M.silverD);
    k.tf(0, cy, 0.02, 0, () => { k.tf(0, 0, 0.005, [PI / 2, 0, 0], () => k.torus(0, 0, 0, 0.1, 0.01, 16, 3)); serpentRelief(k, 0.16, { seg: 4, n: 28, open: 0.1, thick: 1.6, scales: 0 }); });
    // upholstered panel
    const uh = cy - 0.14 - 0.08;
    k.m(lea); k.tf(0, 0.08 + uh / 2, 0.02, 0, () => tufted(k, pw - 0.13, uh, 0.04, { pitch: 0.13, res: 3 }));
    k.m(M.silverD); for (const s of [-1, 1]) studs(k, [s * (pw / 2 - 0.075), 0.12, 0.04], [s * (pw / 2 - 0.075), uh + 0.04, 0.04], 9, 0.006);
    // crowning finial
    k.m(o.rich ? M.silver : wood); finial(k, 0, ph + 0.2, 0, 0.035, 0.16);
    for (const s of [-1, 1]) { k.m(wood); k.ball(s * pw * 0.36, ph + 0.22 - rise * 0.42, 0, 0.03, 1.2, 6); }
  });
  k.m(lea); k.soft(0, sh + 0.02, 0.02, w - 0.07, 0.08, d - 0.06, 0.03, 0.015, { sub: 2, seg: 2 });
  k.m(M.silverD); studs(k, [-hw + 0.08, sh - 0.035, d / 2 + 0.002], [hw - 0.08, sh - 0.035, d / 2 + 0.002], 10);
  k.uvOff = [0, 0];
  k.mark('seat', 0, 0, 0.04, { seat: 'chair', h: sh + 0.06 });
  if (o.col !== false) k.mark('col', 0, 0, 0, { sx: w, sy: 1.0, sz: d });
}

/** Lighter carved side chair for tables. */
export function sideChair(k, o = {}) {
  const w = 0.48, d = 0.46, sh = 0.45, bh = 1.28, hw = w / 2 - 0.025, zb = -d / 2 + 0.03, zf = d / 2 - 0.03;
  k.m(M.wood); k.jitterUV();
  for (const s of [-1, 1]) {
    k.turn(s * hw, 0, zf, 0.026, sh - 0.04, [[0.55, 0], [0.7, 0.05], [0.6, 0.3], [1, 0.6], [0.6, 0.8], [1, 1]], 6);
    k.rb(s * hw, 0.24, zb, 0.045, 0.48, 0.045, 0.008);
    k.turn(s * hw, 0.46, zb, 0.022, bh - 0.5, [[1, 0], [0.7, 0.1], [0.9, 0.2], [0.65, 0.5], [0.8, 0.55], [0.6, 0.9], [1, 1]], 6);
    finial(k, s * hw, bh - 0.04, zb, 0.026, 0.12);
    k.rb(s * hw, 0.15, 0, 0.025, 0.03, d - 0.06, 0.006);
  }
  k.rb(0, 0.18, zf, w - 0.06, 0.04, 0.022, 0.006);
  k.rb(0, sh - 0.03, 0, w, 0.045, d, 0.01);
  k.tf(0, sh, zb, [-0.07, 0, 0], () => {
    k.rb(0, 0.1, 0, w - 0.06, 0.04, 0.03, 0.008);
    const pw = w - 0.08, out = opening(pw, 0.78, 'rise', 0.26, 6);
    k.tf(0, 0.1, 0, 0, () => {
      k.m(M.wood); k.mould(out, PROF.bar2(0.045, 0.04), 0, { closed: true, inside: [0, 0] });
      k.m(M.wood, 0.85); k.slab(offset2(out, -0.01), -0.012, 0.008, { back: true });
      k.m(M.woodC); k.poly(opening(pw - 0.04, 0.75, 'rise', 0.24, 5), 0.01);
      k.tf(0, 0, -0.012, PI, () => {
        k.m(M.woodC, 0.8); k.poly(opening(pw - 0.08, 0.7, 'rise', 0.22, 5).map(([x, y]) => [x, y + 0.03]), 0.002);
        k.m(M.wood); k.tbar(opening(pw - 0.08, 0.7, 'rise', 0.22, 4).map(([x, y]) => [x, y + 0.03]), 0.025, 0.015, 0);
        k.m(M.silverD, 0.7); rosette(k, 0, 0.52, 0.003, 0.05, { n: 5, d: 0.015 });
      });
      
      k.m(o.lea || M.leather); k.soft(0, 0.25, 0.025, pw - 0.1, 0.42, 0.04, 0.018, 0.01, { sub: 2, seg: 1, skip: 'z' });
      k.m(M.silverD); k.tf(0, 0.58, 0.012, 0, () => rosette(k, 0, 0, 0, 0.045, { n: 5 }));
    });
  });
  k.m(o.lea || M.leather); k.soft(0, sh + 0.015, 0.01, w - 0.04, 0.06, d - 0.04, 0.025, 0.012, { sub: 2, seg: 1 });
  k.uvOff = [0, 0];
  k.mark('seat', 0, 0, 0.02, { seat: 'chair', h: sh + 0.04 });
}

/** Buttoned leather chesterfield. */
export function chesterfield(k, n = 3, o = {}) {
  const cw = 0.64, iw = cw * n, W = iw + 0.44, d = 0.92, lea = o.lea || M.leather, bh = o.back || 0.92;
  k.m(M.wood);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.turn(sx * (W / 2 - 0.12), 0, sz * (d / 2 - 0.1), 0.045, 0.12, [[0.5, 0], [0.9, 0.3], [1, 0.6], [0.7, 0.85], [0.9, 1]], 8);
  k.m(lea); k.jitterUV();
  k.keep(() => { k.aoK = 0.85; k.occ(1); k.soft(0, 0.22, 0, W - 0.06, 0.24, d - 0.04, 0.05, 0.008, { sub: 2 }); });
  // back shell
  const zb = -d / 2 + 0.12;
  k.soft(0, (0.3 + bh) / 2, zb - 0.02, W - 0.1, bh - 0.3, 0.2, 0.08, 0.01, { sub: 2 });
  k.keep(() => { k.m(M.silverD); k.tf(0, 0, zb - 0.125, PI, () => { studs(k, [-W / 2 + 0.2, 0.36, 0], [W / 2 - 0.2, 0.36, 0], Math.round(W / 0.08)); for (let i = 1; i < n; i++) { const x = -iw / 2 + cw * i; k.m(lea, 0.5); k.rectXY(x - 0.006, 0.38, x + 0.006, bh - 0.12, 0.004); } }); });
  // rolled top
  k.tf(0, bh - 0.04, zb, [0, 0, -PI / 2], () => { const L = W - 0.16; k.lathe2(0, -L / 2, 0, [[0, 0], [0.09, 0.02], [0.12, 0.1], [0.12, L - 0.1], [0.09, L - 0.02], [0, L]], { seg: 12, crease: 80 }); });
  k.tf(0, 0.42 + (bh - 0.5) / 2, zb + 0.085, [-0.1, 0, 0], () => tufted(k, iw + 0.04, bh - 0.46, 0.06, { pitch: 0.17, res: 3, buttons: false }));
  for (const s of [-1, 1]) {
    const x = s * (W / 2 - 0.13);
    k.soft(x, 0.4, 0.02, 0.22, 0.5, d - 0.04, 0.07, 0.012, { sub: 2 });
    k.tf(x + s * 0.04, 0.66, 0.03, [PI / 2, 0, 0], () => k.lathe2(0, -d / 2 + 0.02, 0, [[0, 0], [0.11, 0.03], [0.14, 0.12], [0.14, d - 0.12], [0.125, d - 0.06], [0.07, d - 0.05], [0, d - 0.07]], { seg: 14, crease: 80 }));
    k.tf(x - s * 0.1, 0.55, 0.08, -s * PI / 2, () => tufted(k, d - 0.36, 0.26, 0.04, { pitch: 0.14, res: 3, buttons: false }));
    // scroll on the arm front
    k.keep(() => { k.m(M.wood); k.tf(x + s * 0.02, 0.42, d / 2 + 0.005, 0, () => { k.slab([[-0.07, -0.3], [0.07, -0.3], [0.08, 0.12], [0.1, 0.2], [0.06, 0.32], [-0.04, 0.33], [-0.1, 0.24], [-0.08, 0.12]].map(([a, b]) => [a * s, b]), -0.01, 0.02, { bevel: 0.01 }); }); });
    k.keep(() => { k.m(M.silverD); studs(k, [x + s * 0.02, 0.16, d / 2 + 0.028], [x + s * 0.02, 0.6, d / 2 + 0.028], 8, 0.008); });
    k.m(lea);
  }
  for (let i = 0; i < n; i++) {
    const x = -iw / 2 + cw * (i + 0.5);
    k.soft(x, 0.4, 0.1, cw - 0.012, 0.15, d - 0.28, 0.06, 0.025, { sub: 3, skip: 'y' });
    k.mark('seat', x, 0, 0.1, { seat: n > 1 ? 'sofa' : 'chair', h: 0.48 });
  }
  k.m(M.silverD); studs(k, [-iw / 2, 0.16, d / 2 - 0.015], [iw / 2, 0.16, d / 2 - 0.015], Math.round(iw / 0.06), 0.007);
  if (o.pillow !== false) for (let i = 0; i < (n > 1 ? 2 : 1); i++) {
    const s = i ? 1 : -1; k.m(i ? M.velvet : M.damask);
    k.tf(n > 1 ? s * (iw / 2 - 0.24) : 0.06, 0.67, -0.14, [1.2, -s * 0.35, 0.12 * s], () => k.pillow(0, 0, 0, 0.42, 0.15, 0.42, { seed: i * 3 + n }));
  }
  k.uvOff = [0, 0];
  k.mark('col', 0, 0, 0, { sx: W, sy: 0.85, sz: d });
}

/** Tall winged leather armchair. */
export function wingChair(k, o = {}) {
  const lea = o.lea || M.leather, W = 0.86, d = 0.86;
  k.m(M.wood);
  for (const s of [-1, 1]) {
    k.sweep(PROF.circ(0.035, 6), bez([s * 0.33, 0.3, 0.33], [s * 0.4, 0.22, 0.4], [s * 0.3, 0.1, 0.32], [s * 0.36, 0.02, 0.37], 6), { closed: true, caps: true, crease: 80, scale: (t) => 1.2 - t * 0.6 });
    k.bar([s * 0.32, 0.3, -0.32], [s * 0.35, 0, -0.38], 0.05);
  }
  k.m(lea); k.jitterUV();
  k.soft(0, 0.32, 0, W - 0.08, 0.16, d - 0.06, 0.05, 0.01, { sub: 2 });
  k.tf(0, 0.36, -0.32, [-0.16, 0, 0], () => {
    k.soft(0, 0.45, 0, 0.7, 0.95, 0.14, 0.06, 0.02, { sub: 3 });
    k.tf(0, 0.5, 0.07, 0, () => tufted(k, 0.56, 0.72, 0.05, { pitch: 0.15, res: 3, buttons: false }));
    for (const s of [-1, 1]) k.tf(s * 0.35, 0.55, 0.16, [0, s * 0.3, 0], () => k.soft(0, 0, 0, 0.1, 0.62, 0.4, 0.045, 0.015, { sub: 2 }));
  });
  for (const s of [-1, 1]) {
    k.soft(s * 0.36, 0.5, 0.04, 0.14, 0.3, 0.74, 0.05, 0.01, { sub: 2 });
    k.tf(s * 0.38, 0.66, 0.05, [PI / 2, 0, 0], () => k.lathe2(0, -0.36, 0, [[0, 0], [0.08, 0.03], [0.095, 0.1], [0.095, 0.66], [0.08, 0.72], [0, 0.73]], { seg: 12, crease: 80 }));
  }
  k.soft(0, 0.45, 0.08, 0.58, 0.13, 0.62, 0.05, 0.02, { sub: 3 });
  k.m(M.silverD); for (const s of [-1, 1]) studs(k, [s * 0.38, 0.3, 0.425], [s * 0.38, 0.6, 0.425], 6, 0.007);
  studs(k, [-0.3, 0.28, 0.405], [0.3, 0.28, 0.405], 10, 0.007);
  if (o.pillow) { k.m(M.damask); k.tf(0.04, 0.7, -0.14, [1.25, 0.2, 0.1], () => k.pillow(0, 0, 0, 0.38, 0.14, 0.38)); }
  k.uvOff = [0, 0];
  k.mark('seat', 0, 0, 0.08, { seat: 'chair', h: 0.52 });
  k.mark('col', 0, 0, 0, { sx: W, sy: 0.9, sz: d });
}

export function ottoman(k, o = {}) {
  const r = o.r || 0.3, h = 0.42;
  k.m(M.wood); for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU + 0.7; k.ball(Math.cos(a) * r * 0.75, 0.04, Math.sin(a) * r * 0.75, 0.04, 1, 6); }
  k.rcyl(0, 0.07, 0, r * 0.95, 0.05, 0.01, 20, true);
  k.m(o.lea || M.leather);
  k.lathe2(0, 0.11, 0, [[r * 0.93, 0], [r, 0.05], [r, h - 0.2], [r * 0.93, h - 0.14], [r * 0.6, h - 0.11], [r * 0.15, h - 0.13], [0, h - 0.15]], { seg: 24, crease: 85, mod: (a, t, i) => 1 + (i > 0 && i < 6 ? 0.025 * Math.cos(a * 8) : 0), pen: (i, t, a) => k.occ(0.8 + 0.2 * Math.cos(a * 8)) });
  k.m(M.silverD); k.torus(0, 0.13, 0, r * 0.97, 0.008, 24, 4); k.ball(0, h - 0.035, 0, 0.015, 0.6, 6);
  k.mark('seat', 0, 0, 0, { seat: 'stool', h });
}

/** Cushioned window seat / bench along x. */
export function settle(k, L, o = {}) {
  const d = o.d || 0.5, h = o.h || 0.44;
  k.m(M.wood); k.jitterUV();
  k.rb(0, h - 0.1, 0, L, 0.06, d, 0.012);
  k.m(M.woodC); k.rb(0, (h - 0.12) / 2 + 0.04, d / 2 - 0.06, L - 0.1, h - 0.2, 0.04, 0.01);
  k.m(M.wood);
  const n = Math.max(2, Math.round(L / 1.2) + 1);
  for (let i = 0; i < n; i++) { const x = -L / 2 + 0.05 + ((L - 0.1) * i) / (n - 1); k.rb(x, (h - 0.12) / 2, 0, 0.07, h - 0.12, d - 0.04, 0.012); }
  k.rb(0, 0.04, 0, L - 0.04, 0.08, d - 0.06, 0.01);
  const m = Math.max(1, Math.round(L / 0.75));
  k.m(o.lea || M.leather);
  for (let i = 0; i < m; i++) { const x = -L / 2 + (L * (i + 0.5)) / m; k.soft(x, h - 0.03, 0.01, L / m - 0.02, 0.1, d - 0.04, 0.04, 0.015, { sub: 2 }); k.mark('seat', x, 0, 0.03, { seat: 'bench', h: h + 0.02 }); }
  if (o.back) {
    k.m(M.wood); k.rb(0, h + 0.3, -d / 2 + 0.03, L, 0.7, 0.05, 0.012);
    k.m(o.lea || M.leather); k.tf(0, h + 0.3, -d / 2 + 0.055, 0, () => tufted(k, L - 0.12, 0.5, 0.05, { pitch: 0.16, res: 3, buttons: false }));
    k.m(M.wood); k.rb(0, h + 0.67, -d / 2 + 0.04, L + 0.06, 0.06, 0.09, 0.015);
    for (const s of [-1, 1]) { side(k, s * (L / 2), 0.06, [[-d / 2, 0], [d / 2, 0], [d / 2, h + 0.2], [d / 2 - 0.1, h + 0.26], [-d / 2 + 0.2, h + 0.3], [-d / 2 + 0.08, h + 0.75], [-d / 2, h + 0.75]]); finial(k, s * L / 2, h + 0.75, -d / 2 + 0.04, 0.035, 0.15); }
  }
  k.uvOff = [0, 0];
  if (o.col !== false) k.mark('col', 0, 0, 0, { sx: L, sy: h, sz: d });
}

// ------------------------------------------------------------------ tables
/** Long refectory table on carved trestles. */
export function longTable(k, L = 3.6, d = 1.15, o = {}) {
  const h = 0.77;
  k.m(M.wood); k.jitterUV();
  k.rb(0, h - 0.035, 0, L, 0.07, d, 0.02, 2);
  k.rb(0, h - 0.09, 0, L - 0.12, 0.05, d - 0.12, 0.015);
  k.m(M.woodC); for (const s of [-1, 1]) k.rb(0, h - 0.16, s * (d / 2 - 0.14), L - 0.5, 0.1, 0.03, 0.006);
  k.m(M.wood);
  const nt = L > 3 ? 3 : 2;
  for (let i = 0; i < nt; i++) {
    const x = lerp(-L / 2 + 0.45, L / 2 - 0.45, i / (nt - 1));
    k.rb(x, 0.05, 0, 0.14, 0.1, d - 0.2, 0.02); k.rb(x, h - 0.16, 0, 0.12, 0.1, d - 0.24, 0.02);
    for (const s of [-1, 1]) { k.turn(x, 0.1, s * 0.24, 0.07, h - 0.31, [[0.9, 0], [1, 0.06], [0.6, 0.14], [1.2, 0.4], [1.25, 0.5], [0.9, 0.65], [0.5, 0.8], [0.8, 0.88], [0.6, 0.93], [0.9, 1]], 10); k.ball(x, 0.06, s * (d / 2 - 0.1), 0.06, 0.8, 8); }
  }
  k.rb(0, 0.2, 0, L - 0.8, 0.08, 0.08, 0.015);
  // inlaid runner
  if (o.runner !== false) {
    k.m(M.velvet); k.rb(0, h + 0.003, 0, L + 0.01, 0.006, 0.36, 0.002);
    for (const s of [-1, 1]) k.tf(s * (L / 2 + 0.006), h - 0.3, 0, s * PI / 2, () => { k.m(M.velvet); k.drape(0.36, 0.3, { folds: 2, amp: 0.006, nv: 2, hem: (u) => 0.08 * Math.abs(u - 0.5) * 2 }); k.m(M.silverD); k.ball(0, -0.02, 0, 0.02, 1.6, 6); });
    k.m(M.silk, 0.7); for (const s of [-1, 1]) k.bx(0, h + 0.0065, s * 0.15, L, 0.002, 0.015);
  }
  k.uvOff = [0, 0];
  k.mark('col', 0, 0, 0, { sx: L, sy: h, sz: d });
  return h;
}

/** Low table with a green marble top. */
export function lowTable(k, L = 1.4, d = 0.75, h = 0.46) {
  k.m(M.marble); k.rb(0, h - 0.025, 0, L, 0.05, d, 0.015, 2);
  k.m(M.silverD); k.rb(0, h - 0.058, 0, L - 0.02, 0.018, d - 0.02, 0.006);
  k.m(M.wood); k.rb(0, h - 0.11, 0, L - 0.14, 0.09, d - 0.14, 0.01);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const x = sx * (L / 2 - 0.14), z = sz * (d / 2 - 0.13);
    k.sweep(PROF.circ(0.04, 8), bez([x, h - 0.08, z], [x + sx * 0.1, h - 0.16, z + sz * 0.08], [x - sx * 0.05, 0.12, z - sz * 0.04], [x + sx * 0.03, 0.03, z + sz * 0.03], 8), { closed: true, caps: true, crease: 80, scale: (t) => 1.25 - t * 0.65 });
    k.ball(x + sx * 0.03, 0.03, z + sz * 0.03, 0.035, 0.8, 8);
  }
  k.rb(0, 0.12, 0, L - 0.4, 0.025, d - 0.36, 0.008);
  k.mark('col', 0, 0, 0, { sx: L, sy: h, sz: d });
  return h;
}

/** Round pedestal table entwined by a serpent. */
export function roundTable(k, r = 0.55, h = 0.74, o = {}) {
  k.m(o.top || M.wood);
  k.lathe2(0, h - 0.05, 0, [[0, 0], [r - 0.03, 0], [r, 0.015], [r + 0.005, 0.03], [r - 0.015, 0.05], [0, 0.05]], { seg: 32, crease: 50 });
  k.m(M.silverD); k.torus(0, h - 0.025, 0, r + 0.004, 0.006, 32, 4);
  if (o.inlay !== false) { k.m(M.leather); k.disc(0, h + 0.002, 0, r * 0.82, 32); k.m(M.silverD); k.disc(0, h + 0.003, 0, r * 0.84, 32, 1, r * 0.82); }
  k.m(M.woodC); k.lathe2(0, h - 0.13, 0, [[r * 0.7, 0], [r * 0.78, 0.02], [r * 0.8, 0.08]], { seg: 24 });
  k.m(M.wood); k.disc(0, h - 0.13, 0, r * 0.7, 20, -1);
  const cr = Math.max(0.045, r * 0.12);
  k.turn(0, 0.14, 0, cr, h - 0.27, TURN.baluster, 12);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * TAU + 0.5, c = Math.cos(a), s = Math.sin(a), e = r * 0.8;
    tube(k, bez([0, 0.24, 0], [c * e * 0.5, 0.3, s * e * 0.5], [c * e * 0.6, 0.04, s * e * 0.6], [c * e, 0.035, s * e], 8), (t) => [cr * (0.8 - t * 0.35), cr * (1 - t * 0.5)], { seg: 6, caps: 'end' });
    k.ball(c * e, 0.03, s * e, cr * 0.6, 0.7, 8);
  }
  if (o.snake !== false) {
    k.m(M.silverD); const pts = []; for (let i = 0; i <= 40; i++) { const t = i / 40, a = t * TAU * 1.8; pts.push([Math.cos(a) * cr * 1.35, lerp(0.25, h - 0.25, t), Math.sin(a) * cr * 1.35]); }
    serpent(k, pts, cr * 0.3, { raw: true, seg: 5, n: 50, open: 0.3, scales: 0 });
  }
  k.mark('cyl', 0, 0, 0, { r: r * 0.95, h });
  return h;
}

export function chessTable(k) {
  const h = 0.72, s = 0.36;
  k.m(M.wood); k.rb(0, h - 0.03, 0, s * 2, 0.06, s * 2, 0.015, 2);
  k.m(M.woodC); k.rb(0, h - 0.11, 0, s * 2 - 0.1, 0.1, s * 2 - 0.1, 0.01);
  k.m(M.wood); k.turn(0, 0.1, 0, 0.07, h - 0.26, TURN.baluster, 10);
  for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU + PI / 4, c = Math.cos(a), d = Math.sin(a); tube(k, bez([0, 0.2, 0], [c * 0.2, 0.22, d * 0.2], [c * 0.25, 0.03, d * 0.3], [c * 0.36, 0.03, d * 0.36], 6), (t) => 0.045 - t * 0.02, { seg: 6, caps: 'end' }); }
  // marble board
  const b = 0.24, q = (b * 2) / 8;
  k.m(M.silverD); k.rb(0, h + 0.004, 0, b * 2 + 0.04, 0.01, b * 2 + 0.04, 0.004);
  for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) { k.m((i + j) % 2 ? M.marble : 'marble'); k.rectXZ(-b + i * q, -b + j * q, -b + (i + 1) * q, -b + (j + 1) * q, h + 0.011); }
  const R = rng('chess');
  const piece = (i, j, kind, white) => {
    const x = -b + (i + 0.5) * q, z = -b + (j + 0.5) * q, y = h + 0.011;
    k.m(white ? M.silver : M.marbleK);
    const H = [0.05, 0.075, 0.085, 0.1, 0.11][kind], r = 0.02;
    k.lathe2(x, y, z, [[r, 0], [r, 0.008], [r * 0.6, 0.016], [r * 0.4, H * 0.6], [r * 0.7, H * 0.68], [r * 0.45, H * 0.74], [r * (kind === 1 ? 0.75 : 0.6), H * 0.9], [kind === 1 ? r * 0.7 : 0, H]], { seg: 8, crease: 60 });
    if (kind === 4) { k.bx(x, y + H + 0.008, z, 0.005, 0.02, 0.005); k.bx(x, y + H + 0.01, z, 0.016, 0.005, 0.005); }
    if (kind === 1) k.disc(x, y + H, z, r * 0.7, 8);
  };
  for (const w of [0, 1]) {
    const back = w ? 7 : 0, dir = w ? -1 : 1;
    [1, 2, 2, 3, 4, 2, 2, 1].forEach((kd, i) => { if (R() < 0.15 && kd < 3) return; const adv = kd === 2 && R() < 0.5 ? 2 : 0; piece(i, back + dir * adv, kd, w); });
    for (let i = 0; i < 8; i++) { if (R() < 0.2) continue; const adv = i > 1 && i < 6 && R() < 0.6 ? R.int(1, 2) : 0; if (adv === 1) continue; piece(i, back + dir * (1 + adv), 0, w); }
  }
  k.mark('col', 0, 0, 0, { sx: 0.7, sy: h, sz: 0.7 });
  return h;
}

// ------------------------------------------------------------------ storage
export function book(k, x, y, z, w, t, h, rot = 0, c) {
  k.tf(x, y, z, rot, () => {
    const b = 0.005; k.m('leather', c || bookCol(k.R));
    k.bx(0, b, 0, w, b * 2, h, 'y'); k.rb(0, t - b, 0, w, b * 2, h, 0.003, 1, 'y'); k.rb(-w / 2 + 0.006, t / 2, 0, 0.014, t, h, 0.006);
    k.m('pages', 0.8); k.bx(0.004, t / 2, 0, w - 0.016, t - b * 4, h - 0.012);
    k.m(M.silverD); for (const f of [-0.3, 0, 0.3]) k.rectZY(h * f - 0.004, t * 0.05, h * f + 0.004, t * 0.95, -w / 2 - 0.002, -1);
    for (const f of [-1, 1]) k.rectXZ(w / 2 - 0.03, f * (h / 2 - 0.015) - 0.015, w / 2, f * (h / 2 - 0.015) + 0.015, t + 0.001);
  });
}
export function books(k, x, y, z, n = 3, s = 1) {
  let yy = y; const R = k.R, r0 = R() * 3;
  for (let i = 0; i < n; i++) { const q = s * R.range(0.9, 1.3) * (1 - i * 0.06), t = R.range(0.035, 0.07) * s; book(k, x + R.range(-0.015, 0.015), yy, z + R.range(-0.015, 0.015), 0.17 * q, t, 0.24 * q, r0 + R.range(-0.35, 0.35)); yy += t; }
  return yy;
}
/** Row of dark leather spines. */
export function shelfBooks(k, x0, x1, y, z, maxH = 0.3, d = 0.22) {
  const R = k.R; let x = x0 + 0.005;
  while (x < x1 - 0.03) {
    const run = R.int(3, 8), bh = maxH * R.range(0.7, 1), bc = bookCol(R), same = R() < 0.55;
    for (let i = 0; i < run; i++) {
      const t = R.range(0.03, 0.065); if (x + t > x1) return;
      const h = same ? bh : bh * R.range(0.85, 1.05), c = same ? bc : bookCol(R), zz = z - R.range(0, 0.02), g = R.range(0.8, 1.2);
      const col = c.map((v) => Math.min(1, v * g * 1.3));
      k.m('leather', col);
      const xa = x, xb = x + t - 0.002, xm = (xa + xb) / 2;
      // rounded spine
      const a = k.v(xa, y, zz - 0.008, -0.6, 0, 0.8, 0, 0); k.v(xm, y, zz, 0, 0, 1, t / 2, 0); k.v(xb, y, zz - 0.008, 0.6, 0, 0.8, t, 0);
      k.v(xa, y + h, zz - 0.008, -0.6, 0, 0.8, 0, h); k.v(xm, y + h, zz, 0, 0, 1, t / 2, h); k.v(xb, y + h, zz - 0.008, 0.6, 0, 0.8, t, h);
      k.q(a, a + 1, a + 4, a + 3); k.q(a + 1, a + 2, a + 5, a + 4);
      k.occ(0.7); k.rectXZ(xa, zz - d, xb, zz - 0.004, y + h); k.rectZY(zz - d, y, zz - 0.008, y + h, xa, -1); k.rectZY(zz - d, y, zz - 0.008, y + h, xb, 1); k.occ(1);
      k.m(M.silverD, 0.8);
      for (const f of [0.15, 0.8, 0.88]) k.rectXY(xa + 0.004, y + h * f, xb - 0.004, y + h * f + 0.008, zz + 0.001);
      x += t;
    }
    if (R() < 0.14 && x + 0.3 < x1) {
      if (R() < 0.7) { let yy = y; for (let i = 0; i < R.int(2, 4); i++) { const t = R.range(0.035, 0.055); k.m('leather', bookCol(R)); k.bx(x + 0.14, yy + t / 2, z - 0.01 - d / 2, 0.24, t - 0.002, d * 0.85, 'yz'); yy += t; } }
      else skull(k, x + 0.14, y, z - 0.1, 1.05, R.range(-0.4, 0.4), { res: 16 });
      x += 0.29;
    }
  }
}

/** Gothic bookcase; back at z=0. */
export function bookcase(k, w = 2.4, h = 2.7, o = {}) {
  const d = 0.42, bays = Math.max(1, Math.round(w / 1.2)), bw = w / bays;
  k.m(M.wood); k.jitterUV();
  // lower cupboards
  const lh = 0.8;
  k.rb(0, lh / 2, d / 2 + 0.04, w, lh, d + 0.08, 0.012);
  k.rb(0, 0.06, d / 2 + 0.06, w + 0.06, 0.12, d + 0.12, 0.015);
  k.rb(0, lh, d / 2 + 0.07, w + 0.08, 0.05, d + 0.16, 0.015);
  const nd = bays * 2, dw = (w - 0.1) / nd;
  for (let i = 0; i < nd; i++) {
    const x = -w / 2 + 0.05 + dw * (i + 0.5);
    k.tf(x, 0.17, d + 0.08, 0, () => {
      const out = opening(dw - 0.12, 0.52, 'rise', (dw - 0.12) * 0.6, 5);
      k.m(M.woodC); k.poly(out, 0.004);
      k.m(M.wood); k.archMould(out, PROF.roll(0.3), 0);
      k.m(M.silver); k.ball((i % 2 ? -1 : 1) * (dw / 2 - 0.04), 0.3, 0.02, 0.016, 1, 6);
    });
  }
  // upper
  const uh = h - lh;
  k.m(M.wood, 0.6); k.occ(0.6); k.bx(0, lh + uh / 2, 0.015, w - 0.04, uh, 0.03, 'z'); k.pen();
  k.m(M.wood);
  for (let i = 0; i <= bays; i++) {
    const x = -w / 2 + i * bw;
    k.rb(x, lh + uh / 2, d / 2, 0.06, uh, d, 0.01);
    twist(k, x, lh + 0.03, d + 0.02, 0.03, uh - 0.1, 5, 6);
    pinnacle(k, x, h + 0.12, d - 0.02, 0.07, 0.4, { crockets: false });
  }
  const ns = Math.max(3, Math.round(uh / 0.4)), sh = (uh - 0.05) / ns;
  for (let i = 0; i < ns; i++) {
    const y = lh + 0.025 + i * sh;
    k.m(M.wood); if (i) k.rb(0, y - 0.015, d / 2, w - 0.04, 0.03, d - 0.02, 0.006);
    for (let b = 0; b < bays; b++) {
      const x0 = -w / 2 + b * bw + 0.04;
      k.keep(() => { k.aoK = 0.85; k.occ(1); if (o.fill && o.fill(k, x0, x0 + bw - 0.08, y, d - 0.06, i, b)) return; shelfBooks(k, x0, x0 + bw - 0.08, y, d - 0.07, Math.min(0.32, sh - (i === ns - 1 ? 0.12 : 0.07))); });
    }
  }
  k.m(M.wood);
  for (let b = 0; b < bays; b++) {
    const x = -w / 2 + (b + 0.5) * bw;
    // arched valance and gable
    const head = archHead(bw - 0.06, 'seg', 0.16, 6);
    k.slab([...head.map(([a, c]) => [a + x, c + h - 0.2]), [x + bw / 2 - 0.03, h], [x - bw / 2 + 0.03, h]], d - 0.04, d - 0.01, { back: true });
    k.tf(x, h + 0.12, d - 0.03, 0, () => {
      const g = [[-bw / 2 + 0.06, 0], [0, 0.42], [bw / 2 - 0.06, 0]];
      k.slab(g, -0.03, 0.02, { back: true, bevel: 0.01 });
      k.keep(() => { k.m(M.silverD); k.tbar(foil(0, 0.15, 0.1, 3, 0.3, 6, PI / 2), 0.02, 0.02, 0.02, { loop: true }); });
      finial(k, 0, 0.4, 0, 0.03, 0.14);
    });
  }
  k.rb(0, h + 0.03, d / 2 + 0.02, w + 0.1, 0.06, d + 0.06, 0.012);
  k.course(-w / 2 - 0.06, w / 2 + 0.06, h + 0.04, PROF.cornice(0.22), d + 0.04, { caps: true });
  k.rb(0, h + 0.1, d / 2 + 0.04, w + 0.14, 0.05, d + 0.1, 0.012);
  k.uvOff = [0, 0];
  k.mark('col', 0, 0, d / 2 + 0.05, { sx: w, sy: h, sz: d + 0.1 });
}

/** Specimen jar. */
export function jar(k, x, y, z, s = 1, o = {}) {
  const r = 0.07 * s, h = 0.22 * s;
  k.m(o.glow ? M.brew : 'gloss', o.glow ? (o.tint || 0.5) : (o.tint || [0.08, 0.14, 0.06]));
  k.lathe2(x, y + 0.005, z, [[r * 0.85, 0], [r * 0.9, 0.01], [r * 0.9, h * 0.7], [0, h * 0.7]], { seg: 10 });
  k.m(M.bone, 0.7);
  const pts = []; for (let i = 0; i <= 16; i++) { const t = i / 16, a = t * 12; pts.push([x + Math.cos(a) * r * 0.92, y + h * (0.1 + t * 0.55), z + Math.sin(a) * r * 0.92]); }
  if (o.thing !== false) tube(k, pts, (t) => r * 0.12 * (0.4 + t), { seg: 4 });
  k.m('glass'); k.lathe2(x, y, z, [[r, 0], [r * 1.05, 0.01], [r * 1.05, h * 0.8], [r * 0.75, h * 0.9], [r * 0.75, h]], { seg: 12, crease: 70 });
  k.m(M.silverD); k.rcyl(x, y + h * 0.97, z, r * 0.85, h * 0.1, 0.005, 12); k.ball(x, y + h * 1.1, z, r * 0.2, 1, 6);
}

/** Glazed cabinet of curiosities. Back at z=0. */
export function curio(k, w = 1.8, h = 2.5) {
  const d = 0.5, lh = 0.85, R = k.R;
  k.m(M.wood); k.jitterUV();
  k.rb(0, lh / 2, d / 2, w, lh, d, 0.012);
  k.rb(0, 0.06, d / 2 + 0.02, w + 0.06, 0.12, d + 0.04, 0.015);
  k.m(M.marble); k.rb(0, lh, d / 2 + 0.03, w + 0.08, 0.05, d + 0.08, 0.012);
  for (let i = 0; i < 3; i++) {
    const x = (i - 1) * (w / 3), pw = w / 3 - 0.1;
    k.m(M.woodC); k.rb(x, 0.46, d + 0.005, pw, 0.52, 0.02, 0.008);
    k.m(M.wood); k.mould([[x - pw / 2, 0.2], [x - pw / 2, 0.72], [x + pw / 2, 0.72], [x + pw / 2, 0.2]], PROF.bar(0.04, 0.03), d, { loop: true, inside: [0, 0.01] });
    k.m(M.silver); k.tf(x, 0.5, d + 0.02, [PI / 2, 0, 0], () => k.torus(0, 0.01, 0.03, 0.03, 0.006, 10, 4));
  }
  const uh = h - lh, ud = 0.4;
  k.m(M.velvet, 0.7); k.rectXY(-w / 2 + 0.04, lh, w / 2 - 0.04, h, 0.03);
  k.m(M.wood);
  for (const s of [-1, 1]) { k.rb(s * (w / 2 - 0.03), lh + uh / 2, ud / 2, 0.06, uh, ud, 0.01); twist(k, s * (w / 2 - 0.02), lh + 0.02, ud + 0.02, 0.03, uh - 0.04, 6, 8); finial(k, s * (w / 2 - 0.02), h + 0.1, ud, 0.04, 0.22); }
  k.rb(0, h + 0.04, ud / 2 + 0.02, w + 0.12, 0.1, ud + 0.08, 0.015);
  k.tf(0, h + 0.09, ud - 0.02, 0, () => {
    k.slab([[-w / 2 + 0.1, 0], ...archHead(w * 0.7, 'ogee', 0.4, 6), [w / 2 - 0.1, 0]], -0.03, 0.02, { back: true, bevel: 0.01 });
    skull(k, 0, 0.04, 0.08, 1.3, 0, { mat: M.silverD, res: 16 });
  });
  const ns = 4, sh = (uh - 0.05) / ns;
  for (let i = 0; i < ns; i++) {
    const y = lh + 0.025 + i * sh;
    if (i) { k.m(M.wood); k.rb(0, y - 0.012, ud / 2, w - 0.1, 0.025, ud - 0.04, 0.005); }
    const n = 5;
    for (let j = 0; j < n; j++) {
      const x = -w / 2 + 0.25 + ((w - 0.5) * j) / (n - 1) + R.range(-0.03, 0.03), z = 0.2 + R.range(-0.03, 0.04), pick = (i * 3 + j * 2 + R.int(0, 2)) % 6;
      if (pick === 0 && (i + j) % 2) skull(k, x, y, z, 1.1, R.range(-0.5, 0.5), { res: 16 });
      else if (pick === 0) books(k, x, y, z, 3);
      else if (pick === 1) jar(k, x, y, z, R.range(0.9, 1.2), { glow: true, tint: [0.5, 0.8, 0.6] });
      else if (pick === 2) { P.bottle(k, x - 0.05, y, z, { s: 0.9, color: '#1f4a30' }); P.bottle(k, x + 0.07, y, z + 0.04, { s: 1, flask: true, color: '#4a5a50' }); }
      else if (pick === 3) { k.m(M.silver); k.tf(x, y, z, R.range(-0.5, 0.5), () => coiledSerpent(k, 0.09, { seg: 5, n: 50, scales: 0, open: 0.3 })); }
      else if (pick === 4) jar(k, x, y, z, 1.1, { tint: [0.2, 0.16, 0.05] });
      else { k.m(M.wood); k.rcyl(x, y, z, 0.07, 0.03, 0.008, 10); k.m(M.gem); for (let c = 0; c < 4; c++) k.along([x + (c - 1.5) * 0.025, y + 0.03, z], [(c - 1.5) * 0.4, 1, (c % 2) * 0.3], () => k.lathe2(0, 0, 0, [[0.018, 0], [0.018, 0.08 + c * 0.02], [0, 0.12 + c * 0.02]], { seg: 5, flat: true, fixed: true })); }
    }
  }
  // glazed doors
  k.m(M.wood);
  for (const s of [-1, 1]) {
    const cx = s * w / 4, dw = w / 2 - 0.08;
    k.tf(cx, lh + 0.04, ud, 0, () => {
      const out = opening(dw, uh - 0.08, 'rise', dw * 0.55, 6);
      k.mould(out, PROF.bar2(0.04, 0.03), 0, { closed: true, loop: true, inside: [0, 0] });
      k.m('glass'); k.poly(out, 0);
      k.m(M.silver); k.ball(-s * (dw / 2 - 0.05), 0.6, 0.03, 0.015, 1, 6); k.m(M.wood);
    });
  }
  k.uvOff = [0, 0];
  k.mark('col', 0, 0, d / 2, { sx: w, sy: h, sz: d });
}

export function sideboard(k, w = 2.0) {
  const h = 0.92, d = 0.52;
  k.m(M.wood); k.jitterUV();
  for (const sx of [-1, 0, 1]) for (const sz of [-1, 1]) k.turn(sx * (w / 2 - 0.08), 0, sz * (d / 2 - 0.07), 0.04, 0.3, TURN.baluster, 8);
  k.rb(0, 0.6, 0, w - 0.04, 0.6, d - 0.04, 0.012);
  k.rb(0, 0.12, 0, w - 0.14, 0.03, d - 0.12, 0.008);
  k.m(M.marble); k.rb(0, h - 0.02, 0, w + 0.04, 0.04, d + 0.04, 0.012);
  const n = 4, pw = (w - 0.12) / n;
  for (let i = 0; i < n; i++) k.tf(-w / 2 + 0.06 + pw * (i + 0.5), 0.36, d / 2 - 0.02, 0, () => {
    const out = opening(pw - 0.1, 0.46, 'rise', (pw - 0.1) * 0.6, 5);
    k.m(M.woodC); k.poly(out, 0.004); k.m(M.wood); k.archMould(out, PROF.roll(0.3), 0);
    k.m(M.silver); k.ball(0, 0.24, 0.03, 0.018, 1, 6);
  });
  k.uvOff = [0, 0];
  k.mark('col', 0, 0, 0, { sx: w, sy: h, sz: d });
  return h;
}

// ------------------------------------------------------------------ curios
export function goblet(k, x = 0, y = 0, z = 0) {
  P.goblet(k, x, y, z, { mat: M.silver, fill: [0.12, 0.02, 0.03] });
  k.m(M.gem); for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU; stud(k, x + Math.cos(a) * 0.039, y + 0.13, z + Math.sin(a) * 0.039, 0.007, [Math.cos(a), 0, Math.sin(a)]); }
}
export function urn(k, i = 0) {
  const h = i ? 0.42 : 0.34;
  k.m('ceramic', i ? [0.05, 0.12, 0.08] : [0.04, 0.05, 0.05]);
  k.turn(0, 0, 0, h * 0.34, h, spline(i ? TURN.urn : TURN.vase, 3).map(([r, v]) => [Math.max(0, r), v]), 18);
  k.m('black'); k.disc(0, h * 0.9, 0, h * 0.34 * (i ? 0.7 : 0.36), 10);
  k.m(M.silver); k.torus(0, h * (i ? 0.7 : 0.42), 0, h * 0.34, 0.006, 18, 4); k.torus(0, h * 0.03, 0, h * 0.34 * (i ? 0.6 : 0.53), 0.006, 18, 4);
  if (i) for (const s of [-1, 1]) tube(k, bez([s * h * 0.28, h * 0.85, 0], [s * h * 0.55, h * 1.05, 0], [s * h * 0.5, h * 0.6, 0], [s * h * 0.32, h * 0.6, 0], 8), 0.008, { seg: 5 });
}
export function decanter(k, x, y, z) {
  k.m('gloss', [0.1, 0.015, 0.02]); k.lathe2(x, y, z, [[0.06, 0.005], [0.075, 0.05], [0.07, 0.1], [0, 0.1]], { seg: 12 });
  k.m('crystal'); k.lathe2(x, y, z, [[0.065, 0], [0.08, 0.05], [0.075, 0.11], [0.025, 0.18], [0.02, 0.26], [0.03, 0.27]], { seg: 12, crease: 70 });
  k.m(M.silver); k.torus(x, y + 0.2, z, 0.024, 0.006, 10, 4); k.ball(x, y + 0.3, z, 0.025, 1.2, 8);
}
export function candelabra(k, x, y, z, o = {}) { P.candelabra(k, x, y, z, { mat: M.silver, h: 0.42, arms: 4, rot: PI / 4, ...o }); }
export function candles(k, x, y, z, n = 3, o = {}) { P.candleCluster(k, x, y, z, n, { mat: M.silverD, tint: [0.85, 0.9, 0.85], ...o }); }
/** Candle guttering on a skull. */
export function skullCandle(k, x, y, z, yaw = 0, s = 1.1) {
  skull(k, x, y, z, s, yaw, { res: 16 });
  P.candle(k, x, y + 0.175 * s, z - 0.01, 0.09, 0.022, { pool: true, drips: 5 });
}
export function floorStand(k, o = {}) {
  k.m(M.iron);
  for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU; tube(k, bez([0, 0.3, 0], [Math.cos(a) * 0.1, 0.25, Math.sin(a) * 0.1], [Math.cos(a) * 0.2, 0.02, Math.sin(a) * 0.2], [Math.cos(a) * 0.3, 0.02, Math.sin(a) * 0.3], 6), (t) => 0.025 - t * 0.01, { seg: 6, caps: 'end' }); }
  twist(k, 0, 0.25, 0, 0.022, 1.15, 6, 6);
  k.m(M.silverD); for (const y of [0.3, 0.9, 1.4]) k.ball(0, y, 0, 0.045, 0.8, 8);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * TAU, c = Math.cos(a), s = Math.sin(a);
    k.m(M.silverD); tube(k, bez([0, 1.38, 0], [c * 0.15, 1.3, s * 0.15], [c * 0.28, 1.4, s * 0.28], [c * 0.26, 1.55, s * 0.26], 8), 0.012, { seg: 5 });
    k.lathe2(c * 0.26, 1.55, s * 0.26, [[0.01, 0], [0.05, 0.025], [0.02, 0.03]], { seg: 8 });
    P.candle(k, c * 0.26, 1.575, s * 0.26, 0.2 + (i % 2) * 0.05, 0.016, { drips: 2 });
  }
  k.m(M.silverD); k.lathe2(0, 1.4, 0, [[0.02, 0], [0.015, 0.25], [0.05, 0.28], [0.02, 0.285]], { seg: 8 });
  P.candle(k, 0, 1.68, 0, 0.26, 0.018, { drips: 2 });
  k.mark('cyl', 0, 0, 0, { r: 0.25, h: 1.7 });
}

/** Serpent statue rearing on a marble plinth. */
export function statue(k, o = {}) {
  const h = o.h || 1.1;
  k.m(M.marbleK);
  k.lathe2(0, 0, 0, [[0.42, 0], [0.42, 0.12], [0.36, 0.16], [0.36, 0.22], [0.28, 0.28], [0.26, h - 0.2], [0.32, h - 0.14], [0.38, h - 0.1], [0.38, h], [0, h]], { seg: 8, flat: true, fixed: true, phase: PI / 8 });
  k.m(M.silverD); k.torus(0, h - 0.22, 0, 0.265, 0.015, 16, 4); k.torus(0, 0.3, 0, 0.285, 0.015, 16, 4);
  k.m(o.mat || M.scale);
  const pts = [], r = 0.08;
  for (let i = 0; i <= 50; i++) { const t = i / 50, a = t * TAU * 2.3, rr = lerp(0.27, 0.1, t); pts.push([Math.cos(a) * rr, h + r * (0.4 + 0.6 * smoothstep(0, 0.3, t)) + t * 0.2, Math.sin(a) * rr]); }
  const e = pts[50];
  const neck = spline([e, [0.02, h + 0.5, -0.12], [-0.06, h + 0.72, -0.14], [0, h + 0.95, -0.08], [0, h + 1.12, 0.04], [0, h + 1.15, 0.18]], 8);
  serpent(k, [...pts, ...neck.slice(1)], r, { raw: true, n: 120, seg: 10, dir: [0, -0.25, 1], headUp: [0, 1, 0], open: 0.7, horns: true, head: 1.15 });
  // cobra hood following the neck
  const N = resample(neck, 40).slice(10, 37);
  for (const f of [1, -1]) k.surf(8, N.length - 1, (u, v, i, j) => {
    const p = N[j], q = u * 2 - 1, wd = 0.04 + 0.17 * Math.pow(Math.sin(v * PI), 0.7) * (0.7 + 0.5 * v);
    return [p[0] + q * wd, p[1], p[2] - q * q * 0.07 + f * 0.012 * (1 - q * q)];
  }, { face: [0, 0, f], uv: [0.4, 0.4], pen: (u, v) => k.occ(0.75 + 0.25 * Math.abs(u * 2 - 1)) });
  k.mark('cyl', 0, 0, 0, { r: 0.42, h: 2.2 });
}

/** Silver armillary sphere. */
export function orrery(k) {
  k.m(M.wood); k.turn(0, 0, 0, 0.08, 1.0, [[3.2, 0], [3.2, 0.05], [1.6, 0.12], [0.9, 0.25], [1.3, 0.45], [0.7, 0.7], [0.6, 0.92], [1.2, 1]], 12);
  const y = 1.45, r = 0.4;
  k.m(M.silver);
  [[0, 0, 0], [PI / 2, 0, 0], [PI / 2, PI / 2, 0], [0.41, 0.3, 0], [1.1, 1.0, 0.3]].forEach((rot, i) => k.tf(0, y, 0, rot, () => { const t = 0.012, rr = r * (1 - i * 0.04); k.lathe2(0, 0, 0, [[rr, -t * 2], [rr + t, -t * 2], [rr + t, t * 2], [rr, t * 2], [rr, -t * 2]], { seg: 32, crease: 40 }); }));
  k.tf(0, y, 0, [0, 0, 0.41], () => { k.rod([0, -r * 1.2, 0], [0, r * 1.2, 0], 0.008, 5); k.m(M.gem); k.ball(0, 0, 0, 0.07, 1, 12); });
  k.m(M.silverD); for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU; tube(k, qbez([0, 0.98, 0], [Math.cos(a) * 0.4, 1.05, Math.sin(a) * 0.4], [Math.cos(a) * r, y, Math.sin(a) * r], 8), 0.012, { seg: 5 }); }
  k.mark('cyl', 0, 0, 0, { r: 0.4, h: 1.9 });
}

/** Lectern borne by a coiled serpent. */
export function lectern(k) {
  k.m(M.marbleK); k.lathe2(0, 0, 0, [[0.34, 0], [0.34, 0.08], [0.26, 0.14], [0, 0.14]], { seg: 8, flat: true, fixed: true });
  k.m(M.wood); k.turn(0, 0.14, 0, 0.06, 0.95, TURN.post, 10);
  k.m(M.silverD); const pts = []; for (let i = 0; i <= 50; i++) { const t = i / 50, a = t * TAU * 2.5; pts.push([Math.cos(a) * 0.1, lerp(0.2, 0.95, t), Math.sin(a) * 0.1]); }
  serpent(k, pts, 0.035, { raw: true, seg: 6, n: 70, open: 0.4 });
  k.tf(0, 1.12, 0, [0.38, 0, 0], () => { k.m(M.wood); k.rb(0, 0, 0, 0.66, 0.04, 0.48, 0.012); k.rb(0, 0.035, 0.23, 0.66, 0.05, 0.03, 0.01); P.openBook(k, 0, 0.02, 0, { w: 0.25, h: 0.35, color: '#1d3327' }); });
  k.mark('cyl', 0, 0, 0, { r: 0.34, h: 1.2 });
}

/** Banner on a silver rod with serpent finials. Origin at top centre. */
export function banner(k, w, h, o = {}) {
  P.banner(k, w, h, o.mat || 'art_banner_slytherin', { rod: false, tail: o.tail || 'swallow', sway: o.sway ?? 0.25, tint: o.tint ?? 0.85, amp: w * 0.02 });
  k.m(M.iron); k.rod([-w / 2 - 0.12, 0.02, 0], [w / 2 + 0.12, 0.02, 0], 0.018, 6);
  k.m(M.silver);
  for (const s of [-1, 1]) { k.along([s * (w / 2 + 0.1), 0.02, 0], [s, 0, 0], () => finial(k, 0, 0, 0, 0.035, 0.16)); if (o.wall !== false) { k.m(M.iron); k.rod([s * w * 0.35, 0.02, 0], [s * w * 0.35, 0.02, -(o.off || 0.15)], 0.012, 4); k.m(M.silver); } }
  for (let i = 0; i < 6; i++) k.tf(lerp(-w / 2 + 0.06, w / 2 - 0.06, i / 5), 0.02, 0, [0, 0, PI / 2], () => k.torus(0, 0, 0, 0.028, 0.006, 8, 3));
}

/** Shield with crossed blades. */
export function trophy(k, s = 1.4) {
  for (const e of [-1, 1]) k.tf(0, 0, 0.03, [0, 0, e * 0.75], () => {
    k.m('steel'); k.slab([[-0.03, -0.3], [0.03, -0.3], [0.025, 0.75], [0, 0.85], [-0.025, 0.75]].map(([x, y]) => [x * s * 0.8, y * s * 0.8]), -0.005, 0.008, { bevel: 0.004 });
    k.m(M.silver); k.rb(0, -0.3 * s * 0.8, 0.005, 0.26 * s * 0.8, 0.03, 0.03, 0.01);
    k.m(M.leatherK); k.cyl(0, -0.5 * s * 0.8, 0.005, 0.016, 0.016, 0.2 * s * 0.8, 6);
    k.m(M.gem); k.ball(0, -0.52 * s * 0.8, 0.005, 0.025, 1, 6);
  });
  k.tf(0, 0, 0.05, 0, () => P.shield(k, s, 'art_crest_slytherin', { rim: M.silverD }));
}

export function noticeBoard(k) {
  k.m(M.wood); k.rb(0, 0, 0.02, 1.5, 1.1, 0.04, 0.01);
  k.m('art_notices', [0.75, 0.8, 0.75]);
  const a = k.vertex(-0.68, -0.48, 0.045, 0, 0, 1, 0, 0.15); k.vertex(0.68, -0.48, 0.045, 0, 0, 1, 1, 0.15); k.vertex(0.68, 0.48, 0.045, 0, 0, 1, 1, 0.85); k.vertex(-0.68, 0.48, 0.045, 0, 0, 1, 0, 0.85); k.q(a, a + 1, a + 2, a + 3);
  k.m(M.wood); k.mould([[0, -0.5], [-0.7, -0.5], [-0.7, 0.5], [0.7, 0.5], [0.7, -0.5]], [[0, 0.04], [0.02, 0.08], [0.07, 0.08], [0.09, 0]], 0, { loop: true, inside: [0.04, 0] });
}

export function studySet(k, x, y, z, rot = 0, v = 0) {
  const R = k.R;
  k.tf(x, y, z, rot, () => {
    if (v % 3 === 0) { P.openBook(k, 0, 0, 0.05, { rot: R.range(-0.2, 0.2), color: '#1d3327' }); P.inkwell(k, 0.32, 0, -0.12, { feather: '#3a4a40' }); }
    else if (v % 3 === 1) { P.sheet(k, 0, 0, 0.05, { rot: R.range(-0.3, 0.3) }); P.sheet(k, 0.12, 0.004, 0.0, { rot: 0.5 }); P.scroll(k, -0.25, 0, -0.05, { rot: 1.2, ribbon: '#1f4a30' }); P.inkwell(k, 0.3, 0, -0.15, { feather: '#20282a' }); }
    else { books(k, -0.1, 0, -0.05, R.int(2, 4)); P.scroll(k, 0.22, 0, 0.05, { rot: 0.4, ribbon: '#8a8c88' }); P.scroll(k, 0.25, 0, 0.13, { rot: 0.6, ribbon: '#1f4a30' }); }
  });
}

export function rug(k, x, z, w, d, rot = 0, tint = 0.9) { P.rug(k, x, z, w, d, 'art_rug_green', rot, { tint: [tint * 0.7, tint, tint * 0.85], edge: '#141a16' }); }
