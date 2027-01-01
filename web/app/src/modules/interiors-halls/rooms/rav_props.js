// Bespoke furniture, hangings and astronomical instruments for the Ravenclaw common room.
import { PROF, TURN, v3, lerp, smoothstep as ss, PI, TAU, opening, archHead, offset2, arc2, spline, bez, qbez, rng } from '../kit.js';
import * as P from '../props.js';
import { grid, star3, band, annulus, foldSet } from './rav_geo.js';
import { C } from './rav_mats.js';

const T = P.tint;
const WOOD = 'rav_wood', BR = 'rav_bronze';
const LEG = [[0.55, 0], [0.7, 0.04], [0.55, 0.1], [0.75, 0.55], [1, 0.72], [0.8, 0.8], [0.6, 0.84], [0.9, 0.88], [0.7, 0.92], [1, 1]];

// ------------------------------------------------------------------ seating
/** Library chair with an arched back and a bronze star. */
export function chair(k, o = {}) {
  const w = 0.47, d = 0.45, h = 0.45, bh = 1.02;
  k.m(o.wood || WOOD); k.jitterUV();
  for (const sx of [-1, 1]) {
    const x = sx * (w / 2 - 0.03);
    k.turn(x, 0, d / 2 - 0.03, 0.024, h - 0.05, LEG, 6);
    k.sweep(PROF.rect(0.038, 0.042, 0.25), [[x, 0, -d / 2 - 0.02], [x, h, -d / 2 + 0.03], [x, bh - 0.12, -d / 2 - 0.02]], { closed: true, crease: 60 });
    k.rb(x, 0.17, 0, 0.022, 0.028, d - 0.06, 0.006);
    k.rb(x, h - 0.07, 0, 0.025, 0.06, d - 0.06, 0.006);
  }
  for (const s of [-1, 1]) k.rb(0, h - 0.07, s * (d / 2 - 0.03), w - 0.06, 0.06, 0.025, 0.006);
  k.rb(0, 0.2, 0, w - 0.06, 0.022, 0.022, 0.005);
  // arched crest rail
  k.tf(0, 0, -d / 2 - 0.005, [-0.09, 0, 0], () => {
    const hw = w / 2 - 0.03;
    const top = arc2(0, bh - 0.14, hw, PI, 0, 10, 0.16), bot = arc2(0, bh - 0.14, hw - 0.0, 0, PI, 10, 0.09).map(([x, y]) => [x, y - 0.06]);
    k.slab([...top, ...bot], -0.018, 0.018, { back: true, bevel: 0.006 });
    k.rb(0, h + 0.13, 0, w - 0.08, 0.035, 0.025, 0.006);
    // lyre splat
    for (const s of [-1, 1]) k.sweep(PROF.rect(0.03, 0.018, 0.3), spline([[s * 0.03, h + 0.14, 0], [s * 0.09, h + 0.24, 0], [s * 0.05, h + 0.36, 0], [s * 0.1, bh - 0.08, 0]], 3), { closed: true, ref: [0, 0, 1], crease: 60 });
    k.m(BR); k.tf(0, bh - 0.1, 0, 0, () => { star3(k, 8, 0.05, 0.012, 0.45, PI / 2, 0.7); k.tf(0, 0, 0, PI, () => star3(k, 8, 0.05, 0.012, 0.45, PI / 2, 0.7)); });
    k.rod([0, h + 0.14, 0], [0, bh - 0.14, 0], 0.006, 4); k.rod([0, bh - 0.06, 0], [0, bh - 0.02, 0], 0.006, 4);
  });
  k.m(o.mat || 'velvet', T(o.seat || C.blueMid));
  k.soft(0, h - 0.015, 0.005, w, 0.07, d, 0.03, 0.012, { sub: 2, seg: 1, skip: 'y' });
  k.uvOff = [0, 0];
  if (o.mark !== false) k.mark('seat', 0, 0, 0.02, { seat: 'chair', h: h + 0.02 });
}

/** Upholstered reading chair or settee with a curved back and exposed wood frame. */
export function lounge(k, o = {}) {
  const n = o.seats || 1, W = n > 1 ? 0.66 * n + 0.3 : 0.86, D = 0.82, bh = o.back || (n > 1 ? 0.98 : 1.12);
  const mat = o.mat || 'velvet', col = o.mat ? 1 : T(o.color || C.blue);
  const hw = W / 2;
  k.m(WOOD);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) { k.turn(sx * (hw - 0.07), 0.03, sz * (D / 2 - 0.08), 0.035, 0.17, LEG, 8); }
  if (n > 2) for (const sz of [-1, 1]) k.turn(0, 0.03, sz * (D / 2 - 0.08), 0.035, 0.17, LEG, 8);
  k.m(BR); for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.cyl(sx * (hw - 0.07), 0, sz * (D / 2 - 0.08), 0.018, 0.022, 0.05, 8, 0);
  k.m(WOOD); k.rb(0, 0.22, 0, W, 0.06, D - 0.02, 0.015);
  // back + arms as one wrapped shell
  const plan = [];
  const rr = 0.22, zb = -D / 2 + 0.09, zf = D / 2 - 0.06, xs = hw - 0.08;
  const ctrl = [[-xs, zf], [-xs, 0], [-xs + 0.02, zb + rr], [-xs + rr * 0.8, zb + 0.01], [0, zb - 0.02], [xs - rr * 0.8, zb + 0.01], [xs - 0.02, zb + rr], [xs, 0], [xs, zf]];
  if (n > 1) ctrl.splice(4, 1, [-xs * 0.4, zb - 0.02], [xs * 0.4, zb - 0.02]);
  const S = spline(ctrl, n > 1 ? 7 : 6);
  const acc = [0]; for (let i = 1; i < S.length; i++) acc.push(acc[i - 1] + Math.hypot(S[i][0] - S[i - 1][0], S[i][1] - S[i - 1][1]));
  const Lt = acc[acc.length - 1];
  const topAt = (i) => { const z = S[i][1], e = Math.min(acc[i], Lt - acc[i]); const t = ss(0.25, 0.85, e); const mid = 1 - Math.abs(S[i][0]) / hw; return lerp(0.64, bh - 0.08 + 0.1 * mid * mid + (o.wing ? 0.05 : 0), t) + 0 * z; };
  const NR = S.map((_, i) => { const a = S[Math.max(0, i - 1)], b = S[Math.min(S.length - 1, i + 1)], tx = b[0] - a[0], tz = b[1] - a[1], l = Math.hypot(tx, tz); return [-tz / l, tx / l]; });
  const nrm = (i) => NR[i];
  // travelling from front-left toward -z: (-tz, tx) = (1, 0) → inward. 
  const sec = [[0.07, 0], [0.085, 0.3], [0.085, 0.7], [0.07, 0.9], [0.035, 0.98], [0, 1], [-0.035, 0.98], [-0.07, 0.9], [-0.085, 0.7], [-0.085, 0.3], [-0.07, 0]];
  k.m(mat, col); k.jitterUV();
  const shellPt = (i, j, q) => {
    const [nx, nz] = nrm(i), top = topAt(i), [off, f] = sec[j];
    const e = Math.min(acc[i], Lt - acc[i]), endK = 0.55 + 0.45 * ss(0, 0.06, e);
    const lean = -0.1 * f * ss(0.7, 0.95, top);
    const y = lerp(0.24, top, f);
    const ch = (i % 2 ? 1 : 0) * ss(0.1, 0.3, f) * ss(0.98, 0.8, f), puff = Math.sign(off) * 0.012 * ch;
    q.x = S[i][0] + nx * (off * endK + lean + puff); q.y = y; q.z = S[i][1] + nz * (off * endK + lean + puff);
    q.s = acc[i]; q.t = j < 6 ? y : 2 * top - y; q.ao = (0.65 + 0.35 * ss(0, 0.6, f)) * (0.85 + 0.15 * ch); q.c = 0.88 + 0.12 * ch;
  };
  grid(k, S.length - 1, sec.length - 1, (u, v, q, i, j) => shellPt(i, j, q), { face: [0, 1, 0] });
  for (const i of [0, S.length - 1]) { const q = {}; const pts = sec.map((_, j) => { shellPt(i, j, q); return [q.x, q.y, q.z]; }); const c = v3.lerp(pts[0], pts[5], 0.5); c[2] += 0.03; for (let j = 0; j < pts.length - 1; j++) k.face(pts[j], pts[j + 1], c, null, [0, 0, 1]); }
  // base and cushions
  k.keep(() => { k.aoK = 0.85; k.occ(1); k.soft(0, 0.3, 0.04, W - 0.2, 0.14, D - 0.14, 0.04, 0.005, { sub: 1, seg: 1 }); });
  const iw = W - 0.32, cw = iw / n;
  for (let i = 0; i < n; i++) {
    const x = -iw / 2 + cw * (i + 0.5);
    k.soft(x, 0.41, 0.07, cw - 0.012, 0.13, D - 0.24, 0.055, 0.02, { sub: 2, seg: 2, skip: 'y' });
    k.mark('seat', x, 0, 0.08, { seat: n > 1 ? 'sofa' : 'chair', h: 0.47 });
  }
  k.uvOff = [0, 0];
  // wood crest along the top
  k.m(WOOD);
  const crest = []; for (let i = 0; i < S.length; i++) { const q = {}; shellPt(i, 5, q); crest.push([q.x, q.y, q.z]); }
  k.pipe(crest.filter((_, i) => i % 1 === 0), 0.022, 6, { caps: true });
  for (const s of [-1, 1]) { k.m(WOOD); k.turn(s * xs, 0.24, zf + 0.01, 0.03, 0.4, LEG, 8); k.m(BR); k.ball(s * xs, 0.655, zf + 0.01, 0.035, 0.8, 8); }
  // bronze piping along the outside and a star on the back
  k.m('rav_silk_p', T(C.bronze));
  const pipeL = []; for (let i = 0; i < S.length; i += 2) { const q = {}; shellPt(i, 9, q); const [nx, nz] = nrm(i); pipeL.push([q.x - nx * 0.012, q.y, q.z - nz * 0.012]); }
  k.pipe(pipeL, 0.008, 3);
  { const q = {}, i = S.length >> 1; shellPt(i, 8, q); k.m(BR); k.tf(0, q.y, q.z - 0.012, [-0.12, PI, 0], () => star3(k, 8, 0.07, 0.015, 0.42, PI / 2, 0.65)); }
  // piping
  const pil = o.pillows || (n > 1 ? [C.bronze, C.bluePale] : o.pillow ? [o.pillow] : []);
  pil.forEach((c, i) => {
    const s = n > 1 ? (i ? 1 : -1) : 1, x = n > 1 ? s * (iw / 2 - 0.24) : 0.03;
    k.m(i % 2 ? 'rav_silk_p' : 'velvet', T(c));
    k.tf(x, 0.68, -0.13, [1.2, -s * 0.35 + k.R.range(-0.1, 0.1), 0.08 * s], () => k.pillow(0, 0, 0, 0.42, 0.15, 0.42));
  });
  k.mark('col', 0, 0, 0, { sx: W, sy: 0.8, sz: D });
}

export function ottoman(k, o = {}) {
  const r = o.r || 0.3;
  k.m(WOOD); k.rcyl(0, 0.06, 0, r * 0.95, 0.06, 0.015, 18);
  for (let i = 0; i < 4; i++) { const a = i * PI / 2 + 0.78; k.ball(Math.cos(a) * r * 0.75, 0.04, Math.sin(a) * r * 0.75, 0.04, 1, 6); }
  k.m('velvet', T(o.color || C.bronzeDeep));
  k.lathe2(0, 0.11, 0, [[r * 0.95, 0], [r, 0.06], [r, 0.2], [r * 0.93, 0.28], [r * 0.6, 0.32], [0.05, 0.3], [0, 0.29]], { seg: 24, crease: 85, mod: (a, t, i) => 1 + (i > 2 ? 0.02 * Math.cos(a * 8) : 0.008 * Math.cos(a * 12)) });
  k.m(BR); k.ball(0, 0.405, 0, 0.025, 0.5, 6); k.torus(0, 0.13, 0, r * 0.97, 0.008, 24, 4);
  k.mark('seat', 0, 0, 0, { seat: 'stool', h: 0.42 });
}

// ------------------------------------------------------------------ tables
/** Long library table with turned legs and a bronze inlay. */
export function longTable(k, w = 3.2, d = 1.15, o = {}) {
  const h = 0.77;
  k.m(o.wood || WOOD); k.jitterUV();
  k.rb(0, h - 0.025, 0, w, 0.05, d, 0.018, 2);
  k.rb(0, h - 0.06, 0, w - 0.06, 0.025, d - 0.06, 0.01);
  const ix = w / 2 - 0.16, iz = d / 2 - 0.13;
  for (const s of [-1, 1]) { k.rb(0, h - 0.12, s * iz, w - 0.3, 0.11, 0.035, 0.008); k.rb(s * ix, h - 0.12, 0, 0.035, 0.11, d - 0.26, 0.008); }
  const xs = w > 2.6 ? [-ix, 0, ix] : [-ix, ix];
  for (const x of xs) {
    for (const s of [-1, 1]) {
      k.rb(x, h - 0.12, s * iz, 0.1, 0.13, 0.1, 0.01);
      k.turn(x, 0.06, s * iz, 0.05, h - 0.24, [[0.6, 0], [0.8, 0.05], [0.6, 0.1], [0.7, 0.4], [1.15, 0.62], [1.05, 0.72], [0.6, 0.82], [0.9, 0.87], [0.65, 0.92], [1, 1]], 10);
      k.keep(() => { k.m(BR); k.lathe2(x, 0, s * iz, [[0.03, 0], [0.045, 0.02], [0.035, 0.07]], { seg: 10 }); });
    }
    k.rb(x, 0.16, 0, 0.05, 0.06, d - 0.26, 0.01);
  }
  k.rb(0, 0.16, 0, w - 0.32, 0.06, 0.06, 0.012);
  k.m('rav_leather');
  const np = Math.round(w / 1.05), pw = (w - 0.2) / np;
  for (let i = 0; i < np; i++) k.bx(-w / 2 + 0.1 + pw * (i + 0.5), h + 0.001, 0, pw - 0.05, 0.004, d - 0.22, 'y');
  k.m(BR);
  for (let i = 0; i < np; i++) for (const s of [-1, 1]) { const x = -w / 2 + 0.1 + pw * (i + 0.5); k.rb(x, h - 0.12, s * (iz + 0.02), pw * 0.7, 0.075, 0.012, 0.004); }
  k.m(WOOD); for (let i = 0; i < np; i++) for (const s of [-1, 1]) k.rb(-w / 2 + 0.1 + pw * (i + 0.5), h - 0.12, s * (iz + 0.024), pw * 0.7 - 0.02, 0.058, 0.012, 0.004);
  k.m(BR); for (let i = 0; i < np; i++) for (const s of [-1, 1]) k.ball(-w / 2 + 0.1 + pw * (i + 0.5), h - 0.12, s * (iz + 0.04), 0.014, 1, 6);
  k.uvOff = [0, 0];
  k.mark('col', 0, 0, 0, { sx: w, sy: h, sz: d });
  return h + 0.003;
}

export function roundTable(k, r = 0.7, o = {}) {
  const h = o.h || 0.76;
  k.m(o.wood || WOOD);
  k.lathe2(0, h - 0.05, 0, [[0, 0], [r - 0.03, 0], [r, 0.015], [r, 0.035], [r - 0.015, 0.05], [0, 0.05]], { seg: 32, crease: 50 });
  k.lathe2(0, h - 0.14, 0, [[r * 0.78, 0], [r * 0.8, 0.02], [r * 0.8, 0.1]], { seg: 24 });
  k.turn(0, 0.12, 0, Math.max(0.05, r * 0.12), h - 0.2, [[1.2, 0], [1.3, 0.1], [0.8, 0.2], [1.3, 0.4], [1.1, 0.55], [0.6, 0.75], [0.8, 0.85], [0.6, 0.9], [1.4, 1]], 12);
  const n = r > 0.45 ? 4 : 3;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU + 0.4, c = Math.cos(a), s = Math.sin(a);
    k.m(o.wood || WOOD);
    k.sweep(PROF.rect(0.06, 0.06, 0.3), bez([0, 0.24, 0], [c * r * 0.3, 0.24, s * r * 0.3], [c * r * 0.45, 0.04, s * r * 0.45], [c * r * 0.72, 0.05, s * r * 0.72], 6), { closed: true, caps: true, crease: 70, scale: (t) => 1.2 - t * 0.5 });
    k.m(BR); k.ball(c * r * 0.72, 0.035, s * r * 0.72, 0.035, 1, 6);
  }
  k.m(BR); k.torus(0, h - 0.025, 0, r + 0.002, 0.007, 32, 4);
  if (o.inlay !== false) {
    k.m('rav_leather'); k.disc(0, h + 0.002, 0, r * 0.86, 32);
    k.m(BR); k.disc(0, h + 0.003, 0, r * 0.8, 32, 1, r * 0.785);
    k.tf(0, h + 0.003, 0, [-PI / 2, 0, 0], () => star3(k, 8, r * 0.3, 0.002, 0.35, 0, 0.6));
  }
  k.mark('cyl', 0, 0, 0, { r, h });
  return h + 0.004;
}

export function lowTable(k, w = 1.2, d = 0.65) {
  const h = 0.44;
  k.m(WOOD);
  k.lathe2(0, h - 0.04, 0, [[0, 0], [0.97, 0], [1, 0.012], [1, 0.03], [0.98, 0.04], [0, 0.04]], { seg: 28, sx: w / 2, sz: d / 2 });
  k.lathe2(0, 0.12, 0, [[0, 0], [0.8, 0], [0.8, 0.025], [0, 0.025]], { seg: 20, sx: w / 2, sz: d / 2 });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.turn(sx * w * 0.32, 0, sz * d * 0.3, 0.03, h - 0.04, LEG, 8);
  k.m(BR); k.torus(0, h - 0.02, 0, 1.003, 0.01, 28, 4, { sx: w / 2, sz: d / 2 });
  k.mark('col', 0, 0, 0, { sx: w * 0.9, sy: h, sz: d * 0.9 });
  return h;
}

// ------------------------------------------------------------------ bookcases
const SPINES = [2, 2, 2, 9, 3, 4, 5, 12, 12, 13, 7, 15, 0, 1, 11, 14];
/** Cheaper, bluer row of books. */
export function books(k, x0, x1, y, z, o = {}) {
  const R = k.R, maxH = o.h || 0.3, d = o.d || 0.22;
  let x = x0 + 0.008;
  while (x < x1 - 0.03) {
    const roll = R();
    if (roll < (o.gaps ?? 0.07) && x + 0.3 < x1) {
      const gw = R.range(0.22, 0.3);
      if (R() < 0.65) { let yy = y; const n = R.int(2, 5); for (let i = 0; i < n; i++) { const t = R.range(0.03, 0.05), si = R.pick(SPINES), bw = gw * R.range(0.8, 0.95), cx = x + gw / 2; spineQ(k, cx - bw / 2, cx + bw / 2, yy, yy + t, z - 0.01, si, true); k.m('leather', [0.12, 0.08, 0.06]); k.rectXZ(cx - bw / 2, z - d, cx + bw / 2, z - 0.01, yy + t); yy += t; } }
      else if (o.curio && R() < 0.7) o.curio(k, x + gw / 2, y, z - d / 2);
      x += gw; continue;
    }
    const run = R.int(4, 11), bh = maxH * R.range(0.68, 1), si0 = R.pick(SPINES), same = R() < 0.45, t0 = R.range(0.03, 0.055);
    const start = x;
    for (let i = 0; i < run; i++) {
      const t = same ? t0 : R.range(0.026, 0.06); if (x + t > x1) break;
      const h = same ? bh : bh * R.range(0.86, 1.04), zz = z - (same ? 0.005 : R() * 0.025), si = same ? si0 : R.pick(SPINES);
      spineQ(k, x, x + t - 0.002, y, y + Math.min(h, maxH), zz, si, false, 0.8 + R() * 0.2);
      if (!same) { k.m('pages', 0.55); k.occ(0.6); k.rectXZ(x, zz - d, x + t - 0.002, zz, y + Math.min(h, maxH)); }
      x += t;
    }
    if (same && x > start) { k.m('pages', 0.55); k.occ(0.6); k.rectXZ(start, z - 0.005 - d, x, z - 0.005, y + Math.min(bh, maxH)); }
    k.m('leather', [0.1, 0.08, 0.08]); k.occ(0.6);
    k.rectZY(z - d, y, z - 0.01, y + bh * 0.9, start, -1); k.rectZY(z - d, y, z - 0.01, y + bh * 0.9, x - 0.002, 1);
    k.occ(1);
    if (R() < 0.12 && x + 0.16 < x1) { // leaning volume
      const h = bh * 0.85, t = 0.04, a = 0.3;
      k.tf(x + 0.005 + Math.sin(a) * h, y, z - 0.01, [0, 0, a], () => { spineQ(k, 0, t, 0, h, 0, R.pick(SPINES)); k.m('leather', [0.15, 0.1, 0.08]); k.rectZY(-d, 0, 0, h, t, 1); k.rectZY(-d, 0, 0, h, 0, -1); });
      x += Math.sin(a) * h + t + 0.01;
    }
  }
}
function spineQ(k, x0, x1, y0, y1, z, si, flat, tone = 1) {
  k.m('rav_spines', tone);
  const u0 = si / 16 + 0.002, u1 = (si + 1) / 16 - 0.002, a = k.vcount;
  if (flat) { k.vertex(x0, y0, z, 0, -0.3, 0.95, u0, 0); k.vertex(x1, y0, z, 0, -0.3, 0.95, u0, 1); k.vertex(x1, y1, z, 0, 0.3, 0.95, u1, 1); k.vertex(x0, y1, z, 0, 0.3, 0.95, u1, 0); }
  else { k.vertex(x0, y0, z, -0.35, 0, 0.94, u0, 0); k.vertex(x1, y0, z, 0.35, 0, 0.94, u1, 0); k.vertex(x1, y1, z, 0.35, 0, 0.94, u1, 1); k.vertex(x0, y1, z, -0.35, 0, 0.94, u0, 1); }
  k.q(a, a + 1, a + 2, a + 3);
}

function curio(k, x, y, z) {
  const r = k.R();
  if (r < 0.35) { k.m('ceramic', T(k.R.pick(['#c8c0b0', '#3a5288', '#8a6a48']))); k.turn(x, y, z, 0.07, 0.2, TURN.vase, 10); }
  else if (r < 0.65) { k.m(BR); k.cyl(x, y, z, 0.05, 0.02, 0.06, 8); k.tf(x, y + 0.14, z, [0.5, 0.4, 0], () => { k.torus(0, 0, 0, 0.08, 0.006, 14, 3); k.tf(0, 0, 0, [PI / 2, 0, 0], () => k.torus(0, 0, 0, 0.08, 0.006, 14, 3)); }); k.ball(x, y + 0.14, z, 0.025, 1, 6); }
  else { for (let i = 0; i < 5; i++) { const row = i < 3 ? 0 : 1, cx = x + (row ? (i - 3.5) * 0.06 : (i - 1) * 0.06); k.tf(cx, y + 0.03 + row * 0.052, z, [PI / 2, 0, 0], () => { k.m('paper', 0.9); k.cyl(0, -0.1, 0, 0.028, 0.028, 0.22, 7); }); } }
}

/** Tall arched bookcase; back at z=0, front at z=d. */
export function bookcase(k, w = 2.0, h = 3.6, o = {}) {
  const d = o.d || 0.4, base = o.base ?? 0.8, wood = o.wood || WOOD;
  const rise = o.flat ? 0 : Math.min(w / 2, o.rise ?? w * 0.32), spring = h - rise;
  const kind = rise >= w / 2 - 1e-3 ? 'round' : 'ell';
  k.m(wood); k.jitterUV();
  // lower cabinet
  const bd = d + 0.1;
  if (base > 0) {
    k.blk(0, 0, bd / 2, w + 0.06, 0.12, bd + 0.02, 0.015);
    k.rb(0, (base + 0.12) / 2, bd / 2 - 0.01, w, base - 0.12, bd - 0.02, 0.01, 1, 'zy');
    k.rb(0, base, bd / 2 + 0.01, w + 0.1, 0.05, bd + 0.06, 0.015);
    const nd = Math.max(2, Math.round(w / 0.55)), dw = (w - 0.1) / nd;
    for (let i = 0; i < nd; i++) {
      const x = -w / 2 + 0.05 + dw * (i + 0.5), y = (base + 0.12) / 2, ph = base - 0.24;
      k.m(wood); k.rb(x, y, bd - 0.015, dw - 0.04, ph, 0.025, 0.008); k.rb(x, y, bd, dw - 0.16, ph - 0.12, 0.02, 0.01);
      k.m(BR); k.ball(x + (i % 2 ? -1 : 1) * (dw / 2 - 0.07), y + 0.05, bd + 0.015, 0.016, 1, 6);
    }
  }
  const y0 = base > 0 ? base + 0.025 : 0.1;
  if (base <= 0) { k.m(wood); k.blk(0, 0, d / 2, w + 0.04, 0.1, d + 0.02, 0.012); }
  const iw = w - 0.16;
  const out = o.flat ? [[-iw / 2, 0], [-iw / 2, h - y0], [iw / 2, h - y0], [iw / 2, 0]] : opening(iw, h - y0 - 0.08, kind, rise - 0.08, 8);
  k.m('rav_paint', 0.8); k.occ(0.7); k.poly(out.map(([x, y]) => [x, y + y0]), 0.03); k.pen();
  k.m(wood);
  for (const s of [-1, 1]) {
    k.rb(s * (w / 2 - 0.04), (y0 + spring) / 2, d / 2, 0.08, spring - y0, d, 0.01, 1, 'y');
    // fluted pilaster strip
    k.m(BR); k.bx(s * (w / 2 - 0.04), (y0 + spring) / 2, d + 0.003, 0.014, spring - y0 - 0.3, 0.008, 'z');
    k.m(wood); k.rb(s * (w / 2 - 0.04), spring, d / 2 + 0.01, 0.13, 0.08, d + 0.05, 0.012); k.rb(s * (w / 2 - 0.04), y0 + 0.06, d / 2 + 0.01, 0.12, 0.12, d + 0.04, 0.012);
  }
  if (!o.flat) {
    const outer = archHead(w, kind, rise, 8).map(([x, y]) => [x, y + spring]), inner = out.slice(1, -1).map(([x, y]) => [x, y + y0]);
    k.reveal(inner, d, inner, 0.03, { aoA: 0.9, aoB: 0.7 });
    k.reveal(outer, d, outer, 0, { out: true });
    for (let i = 0; i < outer.length - 1; i++) k.face([...outer[i], d], [...outer[i + 1], d], [...inner[i + 1], d], [...inner[i], d], [0, 0, 1]);
    k.archMould(outer, [[-0.02, 0], [-0.02, 0.03], [0.03, 0.06], [0.08, 0.07], [0.1, 0.02], [0.1, -0.12]], d);
    k.m(BR); k.tbar(offset2(inner, 0.04), 0.016, 0.012, d);
    k.tf(0, h + 0.02, d + 0.02, 0, () => { k.slab([[-0.07, -0.14], [-0.1, 0.12], [0.1, 0.12], [0.07, -0.14]], -0.05, 0.08, { bevel: 0.015 }); });
    k.tf(0, h + 0.01, d + 0.1, 0, () => star3(k, 8, 0.07, 0.03, 0.45));
    if (o.crest) {
      // tympanum panel in the arch head and finials on the shoulders
      const ty = spring + rise * 0.45;
      k.m('rav_paint');
      const q0 = (ty - spring) / (rise - 0.08), hx = (iw / 2) * Math.sqrt(Math.max(0, 1 - q0 * q0));
      k.poly([[-hx, ty], ...inner.filter((p) => p[1] > ty + 0.01), [hx, ty]], d - 0.08);
      k.m('rav_gilt'); k.tf(0, ty + rise * 0.2, d - 0.075, 0, () => star3(k, 12, rise * 0.2, 0.03, 0.45, PI / 2, 0.7));
      for (const s of [-1, 1]) { k.m(wood); k.rb(s * (w / 2 - 0.04), spring + 0.1, d / 2, 0.12, 0.14, 0.14, 0.01); k.m(BR); k.turn(s * (w / 2 - 0.04), spring + 0.17, d / 2, 0.05, 0.3, TURN.finial, 8); }
    }
  } else {
    k.rb(0, h + 0.03, d / 2 + 0.02, w + 0.08, 0.06, d + 0.05, 0.015);
    k.rb(0, h + 0.09, d / 2 + 0.03, w + 0.14, 0.06, d + 0.08, 0.02);
  }
  // shelves
  const top = o.flat ? h : spring + rise * 0.45;
  const n = Math.max(2, Math.round((top - y0) / 0.39)), sh = (top - y0) / n;
  const nb = w > 1.7 ? 2 : 1;
  if (nb > 1) { k.m(wood); k.rb(0, (y0 + top) / 2, d / 2, 0.04, top - y0, d - 0.03, 0.006); }
  const halfAt = (y) => { if (o.flat || y <= spring) return iw / 2; const q = (y - spring) / (rise - 0.08); return (iw / 2) * Math.sqrt(Math.max(0, 1 - q * q)); };
  for (let i = 0; i <= n; i++) {
    const y = y0 + i * sh;
    if (i > 0 && (i < n || !o.flat)) { k.m(wood); const hw2 = halfAt(y); k.rb(0, y, d / 2, hw2 * 2, 0.03, d - 0.04, 0.006, 1, 'z'); }
    if (i === n) break;
    const bh = Math.min(0.31, sh - 0.07), hw2 = halfAt(y + bh) - 0.01;
    k.keep(() => {
      k.aoK = 1;
      if (nb > 1) { books(k, -hw2, -0.02, y + 0.015, d - 0.06, { h: bh, curio }); books(k, 0.02, hw2, y + 0.015, d - 0.06, { h: bh, curio }); }
      else books(k, -hw2, hw2, y + 0.015, d - 0.06, { h: bh, curio });
    });
  }
  k.uvOff = [0, 0];
  k.mark('col', 0, 0, bd / 2, { sx: w, sy: Math.min(h, 3), sz: bd });
}

/** Cushioned window seat with book cubbies beneath. Back at z=0. */
export function windowSeat(k, w = 2.8, o = {}) {
  const d = 0.62, h = 0.4;
  k.m(WOOD); k.jitterUV();
  k.blk(0, 0, d / 2 - 0.02, w - 0.04, 0.08, d - 0.06, 0.01);
  k.rb(0, h - 0.02, d / 2, w + 0.04, 0.04, d + 0.03, 0.012);
  k.keep(() => { k.c(0.5); k.occ(0.5); k.rectXY(-w / 2, 0.08, w / 2, h - 0.04, 0.2); });
  const n = 4, cw = w / n;
  for (let i = 0; i <= n; i++) k.rb(-w / 2 + i * cw, (h + 0.04) / 2, d / 2, 0.04, h - 0.12, d - 0.02, 0.006);
  for (let i = 0; i < n; i++) k.keep(() => { k.aoK = 0.8; books(k, -w / 2 + i * cw + 0.03, -w / 2 + (i + 1) * cw - 0.03 - (i % 2) * 0.15, 0.08, d - 0.06, { h: 0.24, gaps: 0.2 }); });
  for (const s of [-1, 1]) { // scrolled ends
    k.m(WOOD);
    k.tf(s * (w / 2), h, 0, -PI / 2, () => k.slab([[0, 0], [0, 0.42], ...qbez([0, 0.42], [0.25, 0.42], [d - 0.08, 0.2], 5).slice(1), [d, 0.16], [d, 0]], -0.03, 0.03, { back: true, bevel: 0.01 }));
    k.m(BR); k.ball(s * (w / 2), h + 0.2, d - 0.05, 0.04, 1, 8);
  }
  k.m('velvet', T(o.color || C.blueMid));
  for (let i = 0; i < 2; i++) k.soft((i - 0.5) * (w / 2 - 0.02), h + 0.05, d / 2 + 0.01, w / 2 - 0.05, 0.11, d - 0.04, 0.05, 0.015, { sub: 3, seg: 2 });
  const R = k.R, cols = [C.bronze, C.bluePale, C.blueDeep, C.cream, C.bronzeDeep];
  const np = o.pillows ?? 3;
  for (let i = 0; i < np; i++) {
    const x = np === 1 ? 0 : lerp(-w / 2 + 0.35, w / 2 - 0.35, i / (np - 1)) + R.range(-0.1, 0.1);
    if (np === 3 && i === 1 && R() < 0.5) continue;
    k.m(R() < 0.5 ? 'rav_silk_p' : 'velvet', T(R.pick(cols)));
    k.tf(x, h + 0.3, 0.16, [1.25, R.range(-0.3, 0.3), R.range(-0.15, 0.15)], () => k.pillow(0, 0, 0, 0.46, 0.16, 0.44));
  }
  for (const s of [-1, 0, 1]) if (s || w > 2.6) k.mark('seat', s * w * 0.3, 0, d / 2 + 0.05, { seat: 'sofa', h: h + 0.1 });
  k.uvOff = [0, 0];
  k.mark('col', 0, 0, d / 2, { sx: w, sy: 0.5, sz: d });
}

// ------------------------------------------------------------------ lights
/** Library lamp with a blue glass shade. */
export function deskLamp(k, x, y, z, o = {}) {
  k.m(BR);
  k.lathe2(x, y, z, [[0, 0], [0.09, 0], [0.09, 0.015], [0.05, 0.04], [0.018, 0.07], [0.014, 0.3], [0.025, 0.32], [0.014, 0.36]], { seg: 12, crease: 60 });
  const dbl = o.double;
  const shade = (cx, len) => {
    k.tf(cx, y + 0.4, z, 0, () => {
      // half-cylinder shade along x
      const r = 0.085;
      k.m('rav_shade');
      grid(k, 10, 1, (u, v, q) => { const a = lerp(-0.25, PI + 0.25, u); q.x = (v - 0.5) * len; q.y = Math.sin(a) * r; q.z = Math.cos(a) * r; }, { face: [0, 1, 0] });
      k.m('rav_lamp');
      grid(k, 8, 1, (u, v, q) => { const a = lerp(-0.2, PI + 0.2, u); q.x = (v - 0.5) * len; q.y = Math.sin(a) * r * 0.95; q.z = Math.cos(a) * r * 0.95; }, { face: [0, -1, 0] });
      k.ball(0, 0.01, 0, 0.03, 1, 8, { sx: 2.2 });
      k.m(BR);
      for (const s of [-1, 1]) { const pts = arc2(0, 0, r, -0.25, PI + 0.25, 10); for (let i = 0; i < 10; i++) k.face([s * len / 2, 0, 0], [s * len / 2, pts[i][1], pts[i][0]], [s * len / 2, pts[i + 1][1], pts[i + 1][0]], null, [s, 0, 0]); }
    });
  };
  if (dbl) { k.pipe([[x - 0.2, y + 0.4, z], [x - 0.18, y + 0.36, z], [x, y + 0.35, z], [x + 0.18, y + 0.36, z], [x + 0.2, y + 0.4, z]], 0.01, 5); shade(x, 0.42); }
  else { k.pipe(bez([x, y + 0.3, z], [x, y + 0.45, z - 0.12], [x, y + 0.5, z - 0.05], [x, y + 0.47, z + 0.04], 6), 0.01, 5); k.tf(0, 0, 0.05, 0, () => shade(x, 0.28)); }
  k.mark('halo', x, y + 0.36, z, { size: 0.9, color: [0.08, 0.05, 0.022] });
  if (o.light) k.mark('light', x, y + 0.3, z, { i: o.light, r: o.r || 5, color: [1, 0.68, 0.38], size: 0.15, flicker: 0.01, vol: 0.2 });
}

/** Standard lamp: bronze tripod carrying a glowing globe in rings. */
export function floorLamp(k, o = {}) {
  const h = o.h || 1.75;
  k.m(BR);
  for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU, c = Math.cos(a), s = Math.sin(a); k.pipe(bez([0, 0.45, 0], [c * 0.05, 0.2, s * 0.05], [c * 0.25, 0.2, s * 0.25], [c * 0.26, 0.02, s * 0.26], 6), (t) => 0.022 - t * 0.008, 6); k.ball(c * 0.26, 0.02, s * 0.26, 0.025, 0.8, 6); }
  k.lathe2(0, 0.3, 0, [[0.01, 0], [0.04, 0.08], [0.045, 0.16], [0.02, 0.25], [0.016, h * 0.55], [0.035, h * 0.58], [0.016, h * 0.61], [0.014, h - 0.5], [0.05, h - 0.44], [0.08, h - 0.4], [0.03, h - 0.4]], { seg: 10, crease: 60 });
  orbLamp(k, 0, h, 0, 0.13, o);
  k.mark('cyl', 0, 0, 0, { r: 0.22, h: 1.8 });
}
export function orbLamp(k, x, y, z, r, o = {}) {
  k.m(o.glow || 'rav_lamp'); k.ball(x, y, z, r, 1, 14);
  k.m(BR);
  k.tf(x, y, z, [0.4, 0.3, 0], () => k.torus(0, 0, 0, r * 1.35, r * 0.06, 24, 4));
  k.tf(x, y, z, [PI / 2, 0.8, 0], () => k.torus(0, 0, 0, r * 1.45, r * 0.06, 24, 4));
  k.mark('halo', x, y, z, { size: r * 9, color: o.halo || [0.08, 0.055, 0.03] });
  if (o.light) k.mark('light', x, y + r * 1.6, z, { i: o.light, r: o.r || 7, color: o.lc || [1, 0.7, 0.42], size: 0.25, flicker: 0.015, vol: 0.3, mode: o.mode });
}

/** Wall bracket lamp; origin on the wall, projecting +z. */
export function wallLamp(k, o = {}) {
  k.m(BR);
  k.tf(0, 0, 0, 0, () => star3(k, 8, 0.16, 0.05, 0.5, PI / 2, 0.7));
  k.pipe(bez([0, 0, 0.02], [0, -0.25, 0.25], [0, -0.2, 0.45], [0, 0.02, 0.45], 8), 0.016, 6);
  k.pipe(bez([0, -0.05, 0.03], [0, 0.05, 0.2], [0, -0.12, 0.25], [0, -0.1, 0.15], 6), 0.009, 4);
  k.lathe2(0, 0.0, 0.45, [[0.015, 0], [0.03, 0.03], [0.08, 0.08], [0.09, 0.1], [0.04, 0.1]], { seg: 12 });
  orbLamp(k, 0, 0.22, 0.45, 0.12, o);
}

/** Ring chandelier; origin at ring centre, suspension rises by drop. */
export function chandelier(k, o = {}) {
  const r = o.r || 1.1, n = o.n || 10, drop = o.drop || 4;
  k.m(BR);
  band(k, r, 0.12, 0.035, 40);
  k.torus(0, 0.075, 0, r, 0.018, 40, 3); k.torus(0, -0.075, 0, r, 0.018, 40, 3);
  band(k, r * 0.55, 0.07, 0.025, 28, 0.45);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU, c = Math.cos(a), s = Math.sin(a);
    k.m(BR);
    if (i % 2 === 0) k.pipe(bez([c * r, 0, s * r], [c * r * 0.8, -0.05, s * r * 0.8], [c * r * 0.6, 0.2, s * r * 0.6], [c * r * 0.55, 0.45, s * r * 0.55], 6), 0.014, 5);
    k.lathe2(c * r, 0.07, s * r, [[0.015, 0], [0.02, 0.06], [0.06, 0.1], [0.025, 0.1]], { seg: 8 });
    P.candle(k, c * r, 0.165, s * r, 0.2, 0.02, { drips: 0, seg: 6, flame: 1.6 });
    // pendant star
    const am = a + PI / n, px = Math.cos(am) * r, pz = Math.sin(am) * r, L = 0.18 + (i % 2) * 0.14;
    k.m(BR); k.rod([px, -0.07, pz], [px, -0.07 - L, pz], 0.004, 3);
    k.m('rav_gilt'); k.tf(px, -0.13 - L, pz, -am + PI / 2, () => { star3(k, 8, 0.07, 0.02, 0.4); k.tf(0, 0, 0, PI, () => star3(k, 8, 0.07, 0.02, 0.4)); });
  }
  k.m(BR);
  const hub = r * 1.5;
  for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU + 0.3; k.rod([Math.cos(a) * r, 0.05, Math.sin(a) * r], [0, hub, 0], 0.01, 4); }
  k.rod([0, -0.3, 0], [0, drop, 0], 0.016, 6);
  k.turn(0, hub - 0.15, 0, 0.07, 0.35, TURN.finial, 8);
  k.turn(0, -0.75, 0, 0.08, 0.5, TURN.finial.slice().reverse().map(([a, b]) => [a, 1 - b]), 8);
  for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU + 0.3; k.rod([0, -0.25, 0], [Math.cos(a) * r * 0.55, 0.45, Math.sin(a) * r * 0.55], 0.01, 4); }
  orbLamp(k, 0, 0.1, 0, 0.16, { light: o.light, r: o.lr || 13 });
  if (o.light) { const m = k.anchors[k.anchors.length - 1]; m.size = r * 0.7; m.vol = 0.3; m.p = k.W(0, -0.5, 0); m.color = [1, 0.64, 0.34]; }
}

// ------------------------------------------------------------------ instruments
/** Planispheric astrolabe in local XY, centred at origin, facing +z. */
export function astrolabe(k, r = 0.16, o = {}) {
  const t = r * 0.07, seg = r > 0.3 ? 48 : 28, lo = r < 0.2;
  k.tf(0, 0, 0, [PI / 2, 0, 0], () => {
    k.m('rav_bronze_dk'); k.cyl(0, -t, 0, r, r, t, seg, 3);
    k.m(o.face || 'rav_lapis'); k.disc(0, 0.001, 0, r * 0.86, seg);
    k.m(BR);
    k.lathe2(0, 0, 0, [[r, 0], [r, t], [r * 0.97, t * 1.2], [r * 0.86, t * 1.2], [r * 0.85, 0]], { seg, crease: 40 });
    // rete
    const y = t * 0.7, w = r * 0.018;
    k.torus(0, y, -r * 0.25, r * 0.58, w * 1.6, seg, 4, { sy: 0.5 }); // ecliptic (local -z is up)
    k.torus(0, y, 0, r * 0.8, w, seg, 3, { sy: 0.6 });
    k.torus(0, y, 0, r * 0.36, w, 20, 3, { sy: 0.6 });
    k.bx(0, y, 0, r * 1.6, w, w * 1.5); k.bx(0, y, r * 0.4, w * 1.5, w, r * 0.8);
    const np = lo ? 5 : 9;
    for (let i = 0; i < np; i++) { const a = (i / np) * TAU + 0.3, c = Math.cos(a), s = Math.sin(a); k.pipe([[c * r * 0.8, y, s * r * 0.8], [c * r * 0.68 - s * r * 0.08, y, s * r * 0.68 + c * r * 0.08], [c * r * 0.55, y, s * r * 0.55]], (q) => w * (1.3 - q), 3); }
    if (!lo) { k.m('rav_gilt'); for (let i = 0; i < 48; i++) { const a = (i / 48) * TAU, l = i % 4 ? 0.04 : 0.08; k.tf(Math.cos(a) * r * 0.93, t * 1.2, Math.sin(a) * r * 0.93, -a, () => k.rectXZ(-l * r, -0.004 * r, l * r * 0.5, 0.004 * r, 0.001)); } }
    k.m('rav_gilt');
    k.tf(0, t * 1.5, 0, o.rot ?? 0.6, () => { k.bx(0, 0, 0, r * 1.9, w, w * 2.2); for (const s of [-1, 1]) k.bx(s * r * 0.6, w * 2, 0, w, w * 4, w * 3); });
    k.ball(0, t * 1.6, 0, r * 0.06, 1, 8);
  });
  // throne and shackle
  k.m(BR);
  k.slab([[-r * 0.3, r * 0.93], [-r * 0.18, r * 1.08], [-r * 0.06, r * 1.12], [0, r * 1.22], [r * 0.06, r * 1.12], [r * 0.18, r * 1.08], [r * 0.3, r * 0.93]], -t, t * 0.6, { back: true });
  k.tf(0, r * 1.3, 0, [PI / 2, 0, 0], () => k.torus(0, 0, 0, r * 0.1, r * 0.025, 12, 4));
}
/** Astrolabe hung from a small gallows stand. */
export function astrolabeStand(k, r = 0.16, o = {}) {
  const H = r * 2.75 + 0.06, big = r > 0.3;
  k.m(o.wood || WOOD);
  if (big) { k.lathe2(0, 0, 0, [[r * 0.9, 0], [r * 0.9, 0.06], [r * 0.7, 0.12], [r * 0.3, 0.2], [0, 0.22]], { seg: 8, flat: true, fixed: true }); }
  else k.rcyl(0, 0, 0, r * 0.75, 0.025, 0.008, 16);
  const lift = o.lift || 0;
  k.m(BR);
  const px = -r * 1.2;
  if (big) {
    k.turn(0, 0.2, 0, 0.06, lift, TURN.baluster, 10);
    for (const s of [-1, 1]) k.pipe(spline([[0, lift + 0.15, 0], [s * r * 0.9, lift + 0.3, 0], [s * r * 1.25, lift + r * 1.4, 0], [s * r * 0.8, lift + r * 2.6, 0], [0, lift + H + 0.12, 0]], 5), 0.018, 6);
    k.turn(0, lift + H + 0.1, 0, 0.04, 0.2, TURN.finial, 8);
    k.tf(0, lift + 0.12 + r * 1.05, 0, 0, () => astrolabe(k, r, o));
    k.rod([0, lift + 0.12 + r * 2.42, 0], [0, lift + H + 0.12, 0], 0.008, 4);
    k.mark('cyl', 0, 0, 0, { r: r * 0.9, h: lift + H });
  } else {
    k.cyl(0, 0.02, -r * 0.35, 0.012, 0.01, 0.01, 6);
    k.pipe(spline([[px * 0.5, 0.02, -0.02], [px, r * 0.8, -0.02], [px * 0.8, H, -0.02], [0, H + r * 0.15, 0]], 4), r * 0.045, 5);
    k.tf(0, H + r * 0.12 - r * 1.38, 0, 0.25, () => astrolabe(k, r, o));
  }
}

/** Armillary sphere with graduated bands. */
export function armillary(k, r = 0.4, o = {}) {
  const seg = o.seg || (r > 0.3 ? 40 : 24), t = Math.max(0.006, r * 0.022), tilt = o.tilt ?? 0.5;
  k.m(BR);
  // fixed meridian and horizon
  annulus(k, r * 1.04, r * 1.2, t * 1.2, seg);
  k.tf(0, 0, 0, [PI / 2, 0, 0], () => annulus(k, r * 1.0, r * 1.1, t * 1.2, seg));
  k.tf(0, 0, 0, [tilt, 0, 0], () => {
    k.m(BR);
    k.rod([0, -r * 1.25, 0], [0, r * 1.3, 0], t * 0.7, 5);
    k.turn(0, r * 1.28, 0, t * 2.5, t * 10, TURN.finial, 6);
    for (const a of [0.4, 0.4 + PI / 2]) k.tf(0, 0, 0, [PI / 2, a, 0], () => band(k, r * 0.95, t * 3, t, seg));
    band(k, r * 0.95, t * 3.5, t, seg);
    for (const s of [-1, 1]) { k.torus(0, s * r * 0.38, 0, r * 0.87, t * 0.8, seg, 3); if (r > 0.3) k.torus(0, s * r * 0.86, 0, r * 0.4, t * 0.8, 20, 3); }
    // zodiac band
    k.tf(0, 0, 0, [0, 0.7, 0.41], () => {
      k.m('rav_lapis'); band(k, r * 0.93, r * 0.2, t * 0.8, seg);
      k.m('rav_gilt'); for (const s of [-1, 1]) k.torus(0, s * r * 0.1, 0, r * 0.935, t * 0.7, seg, 3);
      if (r > 0.3) for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; k.tf(Math.cos(a) * (r * 0.93 + t * 0.5), 0, Math.sin(a) * (r * 0.93 + t * 0.5), PI / 2 - a, () => star3(k, 4 + (i % 3) * 2, r * 0.06, t, 0.45)); }
    });
  });
  k.m(o.core || 'rav_gilt'); k.ball(0, 0, 0, r * 0.14, 1, 12);
}
export function armillaryStand(k, o = {}) {
  const r = o.r || 0.45, h = o.h || 1.05;
  k.m(WOOD);
  k.lathe2(0, 0, 0, [[r * 0.75, 0], [r * 0.75, 0.07], [r * 0.62, 0.12], [r * 0.3, 0.18]], { seg: 8, flat: true, fixed: true, phase: PI / 8 });
  k.turn(0, 0.16, 0, 0.075, h - 0.16, [[1.6, 0], [1.6, 0.05], [1, 0.1], [1.5, 0.3], [1.2, 0.45], [0.6, 0.7], [0.8, 0.8], [0.55, 0.85], [0.9, 1]], 12);
  const cy = h + r * 1.12;
  k.m(BR);
  for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU + PI / 4, c = Math.cos(a), s = Math.sin(a); k.pipe(bez([c * 0.05, h - 0.05, s * 0.05], [c * r * 0.5, h - 0.1, s * r * 0.5], [c * r * 1.15, h + r * 0.3, s * r * 1.15], [c * r * 1.12, cy, s * r * 1.12], 8), 0.016, 6); }
  k.tf(0, cy, 0, 0, () => armillary(k, r, o));
  k.mark('cyl', 0, 0, 0, { r: r * 0.9, h: cy + r });
}
export function deskArmillary(k, x, y, z, r = 0.13) {
  k.m(WOOD); k.lathe2(x, y, z, [[r * 0.6, 0], [r * 0.6, 0.02], [r * 0.2, 0.05], [r * 0.12, r * 0.6]], { seg: 10 });
  k.tf(x, y + r * 1.65, z, k.R() * 3, () => armillary(k, r, { seg: 16 }));
}

/** Refracting telescope on a tripod, pointing toward +z and up. */
export function telescope(k, o = {}) {
  const s = o.s || 1, h = 1.3 * s, L = 1.7 * s, pitch = o.pitch ?? 0.5;
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * TAU + PI / 2 + PI / 3, c = Math.cos(a), sn = Math.sin(a), f = [c * 0.55 * s, 0.02, sn * 0.55 * s], tp = [c * 0.07, h - 0.08, sn * 0.07];
    k.m(WOOD);
    const side = [-sn * 0.03, 0, c * 0.03];
    for (const e of [-1, 1]) k.bar(v3.mad(tp, side, e), v3.mad(v3.lerp(tp, f, 0.7), side, e * 0.4), 0.025, 0.035);
    k.bar(v3.lerp(tp, f, 0.6), f, 0.03, 0.035);
    k.m(BR); k.rod(v3.lerp(tp, f, 0.93), [f[0], 0, f[2]], 0.02, 6, 0.008);
    k.rod([0, h * 0.45, 0], v3.lerp(tp, f, 0.55), 0.006, 4);
  }
  k.m(BR);
  k.lathe2(0, h * 0.45 - 0.01, 0, [[0, 0], [0.16, 0], [0.17, 0.015], [0, 0.012]], { seg: 3 * 6 });
  k.lathe2(0, h - 0.14, 0, [[0.06, 0], [0.1, 0.04], [0.1, 0.1], [0.05, 0.14], [0.035, 0.2], [0.035, 0.26]], { seg: 12 });
  for (const e of [-1, 1]) k.bar([e * 0.1 * s, h + 0.1, 0], [e * 0.1 * s, h + 0.24 * s, 0], 0.02, 0.05);
  k.rb(0, h + 0.11, 0, 0.22 * s, 0.03, 0.06, 0.008);
  k.tf(0, h + 0.24 * s, 0, [PI / 2 - pitch, 0, 0], () => {
    const r = 0.075 * s, y0 = -L * 0.42;
    k.m(BR);
    k.lathe2(0, y0, 0, [[0, 0], [r * 0.3, 0], [r * 0.32, L * 0.02], [r * 0.25, L * 0.03], [r * 0.25, L * 0.14], [r * 0.6, L * 0.15], [r * 0.8, L * 0.18], [r, L * 0.86], [r * 1.18, L * 0.87], [r * 1.2, L], [r * 1.1, L], [r * 1.08, L * 0.95]], { seg: 18, crease: 40 });
    k.m('rav_leather'); k.cyl(0, y0 + L * 0.3, 0, r * 0.86, r * 0.99, L * 0.45, 18, 0);
    k.m('rav_gilt');
    for (const f of [0.3, 0.42, 0.75]) { const rr = lerp(r * 0.8, r, (f - 0.18) / 0.68) + 0.006; k.lathe2(0, y0 + L * f - 0.015, 0, [[rr - 0.005, 0], [rr + 0.006, 0.005], [rr + 0.006, 0.03], [rr - 0.005, 0.035]], { seg: 18 }); }
    k.m('mirror', [0.5, 0.6, 0.8]); k.disc(0, y0 + L * 0.955, 0, r * 1.08, 16);
    // finder scope and focuser
    k.m(BR);
    k.cyl(0, y0 + L * 0.3, -r * 1.9, r * 0.25, r * 0.3, L * 0.25, 8, 3);
    for (const f of [0.35, 0.5]) k.rod([0, y0 + L * f, -r * 0.8], [0, y0 + L * f, -r * 1.8], 0.008, 4);
    k.rod([-r * 0.9, y0 + L * 0.16, 0], [r * 0.9, y0 + L * 0.16, 0], 0.008, 4);
    for (const e of [-1, 1]) k.ball(e * r * 0.95, y0 + L * 0.16, 0, 0.018, 1, 6);
    k.rod([-0.11 * s, 0, 0], [0.11 * s, 0, 0], 0.02, 6);
  });
  k.mark('cyl', 0, 0, 0, { r: 0.45 * s, h: 1.6 });
}

/** Celestial globe on a four-legged stand. */
export function celestialGlobe(k, o = {}) {
  const r = o.r || 0.42, h = o.h || 1.0;
  k.m(WOOD);
  annulus(k, r * 1.12, r * 1.4, 0.04, 36, h);
  k.m('rav_gilt'); k.disc(0, h + 0.022, 0, r * 1.3, 36, 1, r * 1.27);
  k.m(WOOD);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU + PI / 4, x = Math.cos(a) * r * 1.26, z = Math.sin(a) * r * 1.26;
    k.turn(x, 0, z, 0.04, h, TURN.baluster, 8);
    k.sweep(PROF.rect(0.05, 0.04, 0.3), qbez([x, 0.25, z], [x * 0.4, 0.2, z * 0.4], [0, 0.3, 0], 5), { closed: true, crease: 70 });
  }
  k.turn(0, 0.28, 0, 0.05, h - r * 1.1 - 0.28, TURN.baluster, 8);
  k.tf(0, h, 0, [0.5, 0.6, 0], () => {
    k.m('rav_celestial');
    // map the disc twice, once per hemisphere-ish, as an azimuthal cap pair
    for (const s of [1, -1]) grid(k, 32, 10, (u, v, q) => {
      const a = u * TAU, b = v * PI / 2, cb = Math.cos(b);
      q.x = Math.cos(a) * cb * r; q.y = s * Math.sin(b) * r; q.z = Math.sin(a) * cb * r;
      const m = (1 - v) * 0.44; q.s = 0.5 + Math.cos(a) * m * s; q.t = 0.5 + Math.sin(a) * m;
    }, { wrap: true, raw: true, face: (x, y, z) => [x, y, z] });
    k.m(BR); k.torus(0, 0, 0, r * 1.002, 0.006, 36, 4);
    k.tf(0, 0, 0, [PI / 2, 0, 0], () => annulus(k, r * 1.03, r * 1.11, 0.018, 40));
    k.rod([0, -r * 1.15, 0], [0, r * 1.18, 0], 0.01, 5);
  });
  k.mark('cyl', 0, 0, 0, { r: r * 1.4, h: h + r });
}

// ------------------------------------------------------------------ hangings
/** A silk hanging: swagged valance over a long drop, or a pair of tied-back curtains. Origin at top centre. */
export function swag(k, w, drop, o = {}) {
  const n = o.folds || 5, seed = o.seed ?? k.R() * 10;
  const F = (u, v, q) => {
    const s = u * 2 - 1, sag = 1 - s * s;
    const depth = drop * (0.12 + 0.88 * Math.pow(sag, 0.8));
    const ph = v * n * TAU + Math.sin(u * 5 + seed) * 0.4;
    const f = Math.sin(ph);
    q.x = s * w / 2 * (1 - 0.03 * v);
    q.y = -depth * v - 0.02;
    q.z = (0.04 + 0.1 * sag) * Math.sin(v * PI * 0.85 + 0.2) + f * 0.035 * (0.3 + sag) * (o.amp || 1) + (o.z || 0);
    q.ao = 0.6 + 0.4 * (0.5 + 0.5 * f); q.s = u * w; q.t = v * drop; q.sway = 0.15 * v * sag;
  };
  k.m(o.mat || 'rav_silk', o.tint || 1);
  const nu = Math.max(12, Math.round(w * 10));
  grid(k, nu, n * 3, F, { face: [0, 0, 1], both: !!o.both });
  // fringe
  k.m('rav_silk_p', T(o.trim || C.bronze));
  const q = {};
  grid(k, nu * 2, 1, (u, v, p, i) => { F(u, 1, q); p.x = q.x; p.y = q.y - v * (0.07 + (i % 2) * 0.015); p.z = q.z + 0.005; p.ao = 0.9 - v * 0.2; p.c = i % 2 ? 0.8 : 1; p.sway = 0.15; }, { face: [0, 0, 1], both: !!o.both });
}

export function tassel(k, x, y, z, s = 1, col = C.bronze) {
  k.m('rav_silk_p', T(col));
  k.lathe2(x, y - 0.2 * s, z, [[0, 0.01 * s], [0.04 * s, 0], [0.035 * s, 0.06 * s], [0.018 * s, 0.13 * s], [0.028 * s, 0.16 * s], [0.012 * s, 0.2 * s], [0, 0.21 * s]], { seg: 8, crease: 80, mod: (a, t, i) => (i < 3 ? 1 + 0.1 * Math.cos(a * 8) : 1) });
}

/** Long silk drop with a contrasting border. Origin top centre, hangs down h. */
export function silkDrop(k, w, h, o = {}) {
  const R = rng(o.seed ?? Math.floor(k.R() * 1e6));
  const nf = o.folds || Math.max(3, Math.round(w / 0.24));
  const FS = foldSet(nf, 0, 1, R, { w0: 0.7, w1: 1.4 });
  const cols = FS.cols(4), amp = o.amp ?? 0.06, ph = R() * 6;
  const tie = o.tie; // {v, side, g}
  const shape = (v) => { // returns [width scale, centre shift]
    if (!tie) return [1 + 0.06 * v, 0];
    const tv = tie.v, g = v < tv ? lerp(1, tie.g, Math.pow(v / tv, tie.pow || 1.6)) : lerp(tie.g, tie.g * 1.7, Math.pow((v - tv) / (1 - tv), 0.8));
    return [g, tie.side * (w / 2) * (1 - g) * (tie.pull ?? 0.9)];
  };
  const hem = o.hem || ((u) => 0);
  const F = (u, v, q) => {
    const [g, sh] = shape(v), r = FS.at(Math.min(u, 0.9999) + 1e-5), f = FS.cur;
    const wob = Math.sin(v * 4 + f.ph + ph) * 0.02 * v;
    q.x = (u - 0.5) * w * g + sh + wob;
    q.y = -v * (h - hem(u));
    const a = amp * (0.5 + 0.7 * v) * (1 + (1 - Math.min(1, g)) * 1.2) * f.a;
    q.z = (r - 0.5) * 2 * a + (o.z || 0) + (o.bulge ? o.bulge(u, v) : 0);
    q.ao = 0.55 + 0.45 * r; q.c = 0.85 + 0.15 * r;
    q.s = u * w * 1.3; q.t = -v * h; q.sway = (o.sway ?? 0.5) * v * v * (tie && v < tie.v ? 0.3 : 1);
  };
  const nv = o.nv || (tie ? 16 : 8);
  // split into border | field | border
  const b = o.border ?? 0.1;
  const emit = (u0, u1, v0, v1, mat, tint, rows) => {
    const cs = [u0, ...cols.filter((c) => c > u0 + 0.01 && c < u1 - 0.01), u1];
    k.m(mat, tint);
    grid(k, cs.length - 1, rows, (u, v, q, i) => F(cs[i], lerp(v0, v1, v), q), { face: [0, 0, 1], both: o.both !== false });
  };
  const fm = o.mat || 'rav_silk', ft = o.tint || 1, bm = o.bmat || 'rav_silk_b', bt = o.btint || 1;
  const vb = 1 - (o.foot ?? 0.25) / h;
  if (b > 0) {
    emit(0, b, 0, 1, bm, bt, nv); emit(1 - b, 1, 0, 1, bm, bt, nv);
    emit(b, 1 - b, 0, vb, fm, ft, nv); emit(b, 1 - b, vb, 1, bm, bt, 1);
  } else emit(0, 1, 0, 1, fm, ft, nv);
  if (tie) {
    const [g, sh] = shape(tie.v);
    k.m('rav_silk_p', T(C.bronzePale));
    k.torus(sh, -tie.v * h, o.z || 0, (w * g) / 2 + 0.01, 0.02, 14, 5, { sz: Math.min(1, (amp * 2.2) / ((w * g) / 2)) });
    tassel(k, sh - tie.side * (w * g) * 0.3, -tie.v * h - 0.12, (o.z || 0) + 0.1, 1.2);
    k.rod([sh - tie.side * w * g * 0.3, -tie.v * h, (o.z || 0) + 0.1], [sh - tie.side * w * g * 0.3, -tie.v * h - 0.13, (o.z || 0) + 0.1], 0.008, 4);
  }
  return F;
}

export function rodFor(k, w, y, z, back = 0.3) {
  k.m(BR);
  k.rod([-w / 2, y, z], [w / 2, y, z], 0.022, 8);
  for (const s of [-1, 1]) {
    k.along([s * w / 2, y, z], [s, 0, 0], () => k.turn(0, 0, 0, 0.045, 0.16, TURN.finial, 8));
    k.rod([s * (w / 2 - 0.15), y, z], [s * (w / 2 - 0.15), y, z - back], 0.014, 5);
  }
}

// ------------------------------------------------------------------ small dressing
export function satchel(k, x, y, z, rot = 0, col) {
  k.tf(x, y, z, rot, () => {
    k.m(col ? 'leather' : 'leather_brown', col ? T(col) : 1);
    k.soft(0, 0.14, 0, 0.38, 0.28, 0.13, 0.04, 0.015, { sub: 2, seg: 1 });
    k.soft(0, 0.2, 0.07, 0.39, 0.18, 0.03, 0.012, 0.01, { sub: 2, seg: 1 });
    k.m(BR); for (const s of [-1, 1]) k.rb(s * 0.1, 0.14, 0.095, 0.03, 0.04, 0.01, 0.003);
    k.m('leather_brown', 0.8); k.pipe(spline([[-0.19, 0.24, 0], [-0.3, 0.05, 0.1], [-0.1, 0.01, 0.25], [0.2, 0.01, 0.2], [0.19, 0.24, 0]], 4), 0.012, 4);
  });
}
export function scarf(k, x, y, z, rot = 0) {
  // folded striped scarf
  k.tf(x, y, z, rot, () => {
    for (let i = 0; i < 6; i++) { k.m('wool', T(i % 2 ? C.bronze : C.blue)); k.soft(-0.25 + i * 0.1, 0.02, 0, 0.105, 0.04, 0.2, 0.015, 0.005, { sub: 1, seg: 1 }); }
  });
}
export function chartSheet(k, x, y, z, s = 0.5, rot = 0) { P.sheet(k, x, y, z, { w: s, h: s, mat: 'art_chart', rot, curl: 0.012 }); }

/** Clutter for one study place; the sitter is toward +z. */
export function studyPlace(k, x, y, z, rot = 0, kind) {
  const R = k.R; kind ??= R.int(0, 5);
  k.tf(x, y, z, rot, () => {
    const j = () => R.range(-0.25, 0.25);
    switch (kind) {
      case 0: P.openBook(k, 0, 0, 0.05, { rot: j() }); P.inkwell(k, 0.3, 0, -0.12, { feather: '#c8b8a0' }); P.sheet(k, -0.36, 0, 0.02, { rot: j() + 0.2 }); break;
      case 1: P.bookStack(k, -0.25, 0, -0.1, R.int(2, 4)); P.sheet(k, 0.1, 0, 0.05, { rot: j() }); P.sheet(k, 0.16, 0.004, 0.03, { rot: j() + 0.4 }); P.scroll(k, 0.15, 0, -0.2, { rot: j(), ribbon: C.blue }); break;
      case 2: chartSheet(k, 0, 0, 0, 0.42, j()); P.book(k, 0.36, 0, -0.05, 0.17, 0.04, 0.24, { rot: j(), color: '#22305a' }); k.m(BR); k.rod([-0.05, 0.012, 0], [0.08, 0.012, 0.1], 0.004, 4); k.rod([-0.05, 0.012, 0], [0.1, 0.012, 0.02], 0.004, 4); break;
      case 3: P.openBook(k, -0.1, 0, 0.03, { rot: j(), w: 0.22, h: 0.3 }); P.cup(k, 0.3, 0, 0.08); P.bookStack(k, 0.3, 0, -0.16, 2, { s: 0.9 }); break;
      case 4: for (let i = 0; i < 3; i++) P.scroll(k, -0.1 + i * 0.03, i === 2 ? 0.045 : 0, -0.1 + (i % 2) * 0.055 + (i === 2 ? -0.027 : 0), { rot: 0.1 * i, ribbon: i % 2 ? C.bronze : C.blue }); P.sheet(k, 0.2, 0, 0.1, { rot: j() }); P.inkwell(k, -0.3, 0, 0.05); break;
      default: P.book(k, 0, 0, 0, 0.2, 0.05, 0.28, { rot: j() * 2 }); P.book(k, 0.02, 0.05, 0, 0.16, 0.035, 0.22, { rot: j() * 3, color: '#6a4a28' });
    }
  });
}
