// Hufflepuff common room: overstuffed seating, tables, copper lamps and small comforts.
import * as P from '../props.js';
import { bez, arc2 } from '../kit.js';
import { v3, lerp, smoothstep, PI, TAU, T, C, fab, puff, piping, cushion, drapeOver, limb, spline, cached } from './huf_util.js';

export const LAMP = [1, 0.58, 0.26];
const BUN = [[0.5, 0], [0.8, 0.15], [1, 0.45], [0.9, 0.75], [0.6, 0.9], [0.7, 1]];

// ------------------------------------------------------------------ upholstery
/**
 * Overstuffed sofa / armchair. o: { n, body, seat, trim, pillows:[spec], throw, wing, back, skirt, camel }
 */
export function sofa(k, o = {}) {
  const R = k.R, n = o.n || 3, cw = o.cw || (n > 1 ? 0.66 : 0.64), arm = 0.27, D = o.d || 1.0;
  const iw = cw * n, W = iw + arm * 2, bh = o.back || (n > 1 ? 1.0 : 1.05);
  const body = o.body || C.mustard, seat = o.seat || body, trim = o.trim || ['huf_weave', C.black];
  const y0 = o.skirt ? 0.04 : 0.13, deck = 0.3;

  // feet
  if (!o.skirt) { k.m(o.wood || 'huf_wood2'); for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.turn(sx * (W / 2 - 0.13), 0, sz * (D / 2 - 0.13), 0.055, y0 + 0.02, BUN, 10); }

  // base
  fab(k, body, 0.92); k.jitterUV();
  if (o.skirt) {
    const per = 2 * (W + D), hw = W / 2 - 0.02, hd = D / 2 - 0.02, N = Math.round(per / 0.05);
    const at = (t) => { // rounded rectangle
      const a = t * TAU, c = Math.cos(a), s = Math.sin(a), e = 0.12;
      return [hw * Math.sign(c) * Math.pow(Math.abs(c), e), hd * Math.sign(s) * Math.pow(Math.abs(s), e)];
    };
    k.surf(N, 3, (u, v) => { const [x, z] = at(u), f = (0.012 + 0.012 * Math.sin(u * per * 40)) * (1 - v) + 0.01; const l = Math.hypot(x / hw, z / hd); return [x + (x / hw / l) * f, lerp(0.03, deck, v), z + (z / hd / l) * f]; },
      { wrap: true, face: (p) => [p[0], 0, p[2]], uv: [per, 0.3], pen: (u, v) => k.occ(0.6 + 0.35 * v) });
    k.rectXZ(-hw, -hd, hw, hd, deck);
    fab(k, trim); piping(k, 0, deck - 0.01, 0, W - 0.02, D - 0.02, 0.12, 0.012, 48);
  } else {
    k.rb(0, (y0 + deck) / 2, 0, W - 0.04, deck - y0, D - 0.06, 0.04, 2, { bulge: 0.012, sub: 3, wear: 0.2 });
    fab(k, trim); piping(k, 0, y0 + 0.035, 0, W - 0.035, D - 0.055, 0.1, 0.01, 48);
  }

  // back shell, full width so the arms die into it
  fab(k, body, 0.95);
  const zb = -D / 2 + 0.15, camel = o.camel ?? (n > 1 ? 0.08 : 0.05);
  const H = bh - y0, bw = W - 0.02, bt = 0.3;
  const lift = (x, y) => (y > 0 ? (camel * Math.cos((x / (bw / 2)) * PI * 0.5) - camel * 0.6) * (y / (H / 2)) : 0);
  k.tf(0, y0, zb, [-0.08, 0, 0], () => {
    // rounded upholstered slab swept around its outline
    const rad = 0.16, bev = 0.1, hx = bw / 2, hy = H / 2, nside = n > 1 ? 12 : 6;
    const ring = []; // [x, y, nx, ny]
    const edge = (x0, y0, x1, y1, nx, ny, m) => { for (let i = 0; i < m; i++) ring.push([lerp(x0, x1, i / m), lerp(y0, y1, i / m), nx, ny]); };
    const arc = (cx, cy, a0) => { for (let i = 0; i < 5; i++) { const q = a0 + (i / 5) * PI / 2; ring.push([cx + Math.cos(q) * rad, cy + Math.sin(q) * rad, Math.cos(q), Math.sin(q)]); } };
    edge(-hx + rad, -hy, hx - rad, -hy, 0, -1, nside); arc(hx - rad, -hy + rad, -PI / 2);
    edge(hx, -hy + rad, hx, hy - rad, 1, 0, 5); arc(hx - rad, hy - rad, 0);
    edge(hx - rad, hy, -hx + rad, hy, 0, 1, nside); arc(-hx + rad, hy - rad, PI / 2);
    edge(-hx, hy - rad, -hx, -hy + rad, -1, 0, 5); arc(-hx + rad, -hy + rad, PI);
    const NR = ring.length;
    // profile from the middle of the back, round the edge, to the middle of the front: [inset, depth]
    const prof = [[1, -1], [0.7, -1], [0.4, -1], [0.15, -1], [0, -1], [-0.5, -0.87], [-0.87, -0.5], [-1, 0], [-0.87, 0.5], [-0.5, 0.87], [0, 1], [0.5, 1], [1, 1]];
    const S = (u, v, i, j) => {
      const [x0, y0, nx, ny] = ring[i % NR], [ins, dz] = prof[j];
      let x, y, z;
      if (ins < 0) { x = x0 - nx * bev * (1 + ins); y = y0 - ny * bev * (1 + ins); z = dz * bt / 2; }
      else { const ix = x0 - nx * bev, iy = y0 - ny * bev, t = ins; x = ix * (1 - t); y = iy * (1 - t); z = dz * (bt / 2 + 0.035 * Math.max(0, (1 - (x / hx) ** 2) * (1 - (y / hy) ** 2))); }
      return [x, hy + y + lift(x, y), z];
    };
    k.surf(NR, prof.length - 1, S, { wrap: true, face: (p) => [p[0], p[1] - hy, p[2] * 3], uv: (u, v, p) => [p[0] + p[2] * 0.3, p[1] + p[2] * 0.5], pen: (u, v, p) => k.occ(lerp(0.62, 1, smoothstep(0, H * 0.55, p[1]))) });
    // a row of covered buttons across the outside back
    fab(k, body, 0.7);
    const nb = n * 2 + 1;
    for (let i = 0; i < nb; i++) {
      const x = ((i + 0.5) / nb - 0.5) * (bw - 0.4), y = H * 0.1, a = x / hx, b = y / hy;
      k.ell(x, hy + y + lift(x, y), -(bt / 2 + 0.035 * (1 - a * a) * (1 - b * b)) + 0.004, 0.018, 0.018, 0.01, 6, { rings: 3 });
    }
  });

  // arms
  for (const s of [-1, 1]) {
    const x = s * (W / 2 - arm / 2), ah = o.armH || 0.64, ar = 0.15;
    fab(k, body);
    puff(k, x - s * 0.02, (y0 + ah) / 2, 0.01, arm - 0.05, ah - y0 + 0.02, D - 0.06, { e1: 0.3, e2: 0.3, nu: 16, nv: 8, ao: 0.6, wrinkle: 0.004 });
    // rolled top, flaring toward the front
    const L = D - 0.1;
    k.tf(x + s * 0.03, ah, -D / 2 + 0.12, [PI / 2, 0, 0], () => {
      k.lathe2(0, 0, 0, [[0, -0.04], [ar * 0.6, -0.02], [ar * 0.9, 0.06], [ar, L * 0.5], [ar * 1.06, L - 0.14], [ar * 1.04, L - 0.07], [ar * 0.9, L - 0.03], [ar * 0.6, L - 0.015], [0, L - 0.02]], { seg: 16, crease: 85, sz: 0.92 });
    });
    // scroll face
    const fz = -D / 2 + 0.12 + L - 0.03;
    fab(k, o.scroll || body, 0.85);
    k.tf(x + s * 0.03, ah - 0.01, fz, 0, () => {
      const out = []; for (let i = 0; i <= 14; i++) { const a = lerp(-0.6, PI + 0.6, i / 14); out.push([Math.cos(a) * ar * 0.72, Math.sin(a) * ar * 0.68]); }
      out.push([-0.06, -0.12], [-0.055, -(ah - y0 - 0.08)], [0.055, -(ah - y0 - 0.08)], [0.06, -0.12]);
      k.slab(out.map(([a, b]) => [a - s * 0.0 + (b < -0.1 ? -s * 0.04 : 0), b]), -0.06, 0.03, { bevel: 0.015, smooth: true });
      fab(k, trim);
      const sp = out.map(([a, b]) => [a * 0.93 + (b < -0.1 ? -s * 0.04 : 0), b < -0.2 ? b + 0.01 : b * 0.93, 0.026]); sp.push(sp[0]);
      k.pipe(sp, 0.007, 4, { loop: true });
      k.ell(0, 0, 0.032, 0.022, 0.022, 0.01, 8, { rings: 4 });
    });
    if (o.wing) {
      fab(k, body);
      k.tf(x - s * 0.01, ah + 0.2, -D / 2 + 0.3, [0, s * 0.22, -s * 0.08], () => puff(k, 0, 0, 0, 0.15, 0.56, 0.5, { e1: 0.6, e2: 0.5, nu: 14, nv: 10, deform: (p, hx, hy, hz) => { if (p[2] > 0 && p[1] > 0) p[2] -= (p[1] / hy) * 0.12 * (p[2] / hz); } }));
    }
  }

  // cushions
  const cd = D - 0.3, cz = 0.13;
  for (let i = 0; i < n; i++) {
    const x = -iw / 2 + cw * (i + 0.5), tilt = R.range(-0.02, 0.02);
    fab(k, seat); k.jitterUV();
    k.tf(x, deck + 0.09, cz, [0, tilt, 0], () => {
      puff(k, 0, 0, 0, cw + 0.005, 0.2, cd, { e1: 0.5, e2: 0.32, nu: 20, nv: 10, bulge: 0.025, sag: 0.03, ao: 0.55, uv: (u, v, p) => [p[0] + p[1] * 0.4, p[2] + p[1] * 0.6] });
      fab(k, trim); piping(k, 0, 0.045, 0, cw * 0.985, cd * 0.985, 0.32, 0.008, 28);
    });
    // back cushion
    fab(k, o.backC || seat, 0.97);
    const bch = bh - deck - 0.16;
    k.tf(x, deck + 0.17 + bch / 2, zb + 0.21, [-0.2 + R.range(-0.03, 0.03), R.range(-0.03, 0.03), R.range(-0.02, 0.02)], () => {
      if (o.tuft) tufted(k, cw + 0.01, bch, 0.2, trim);
      else puff(k, 0, 0, 0, cw + 0.02, bch, 0.22, { e1: 0.5, e2: 0.45, nu: 18, nv: 10, bulgeZ: 0.04, ao: 0.55, wrinkle: 0.01 });
    });
    k.mark('seat', x, 0, 0.1, { seat: n > 1 ? 'sofa' : 'chair', h: 0.47 });
  }

  // scatter cushions
  const pl = o.pillows || [];
  pl.forEach((spec, i) => {
    const s = i % 2 ? 1 : -1, inner = i >> 1;
    const x = n > 1 ? s * (iw / 2 - 0.24 - inner * 0.36) : 0.04;
    const sz = inner ? 0.38 : 0.46;
    fab(k, spec); k.jitterUV();
    k.tf(x, deck + 0.2 + sz * 0.42, zb + 0.36 + inner * 0.07, [-0.32, n > 1 ? -s * (0.45 - inner * 0.25) : 0.15, s * 0.12 * R.range(0.5, 1.5)], () =>
      cushion(k, sz, sz * (inner ? 0.85 : 1), 0.17, { pipe: o.ppipe || trim, tassel: !inner && o.tassel, button: inner > 0 }));
  });

  // throw over one arm
  if (o.throw) {
    const s = o.throwSide || 1, x = s * (W / 2 - arm / 2 + 0.03), ah = o.armH || 0.64;
    k.m('huf_knit');
    k.tf(x, 0, 0.1, [0, (s > 0 ? 0 : PI) + 0.1, 0], () => {
      drapeOver(k, [[-0.4, deck + 0.225], [-0.24, deck + 0.23], [-0.17, ah - 0.06], [-0.13, ah + 0.1], [0.0, ah + 0.16], [0.13, ah + 0.1], [0.175, ah - 0.04], [0.165, ah - 0.22], [0.17, 0.24]], 0.46,
        { nu: 14, amp: 0.016, folds: 4, fringe: ['huf_weave', C.cream], stripes: o.throw.map((c) => T(c)), band: 0.07, taper: (v) => 0.85 + 0.2 * Math.sin(v * 5) });
    });
  }
  k.uvOff = [0, 0];
  k.mark('col', 0, 0, 0, { sx: W, sy: 0.85, sz: D });
  return { W, D };
}

/** Button-tufted back cushion in XY. */
function tufted(k, w, h, t, trim) {
  const cols = 3, rows = 3;
  const btn = [];
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) { const off = j % 2 ? 0.5 : 0; if (off && i === cols - 1) continue; btn.push([((i + 0.5 + off) / cols - 0.5) * w * 0.85, ((j + 0.5) / rows - 0.5) * h * 0.8]); }
  const depth = (x, y) => {
    const a = x / (w / 2), b = y / (h / 2), e = Math.pow(Math.max(0, 1 - Math.pow(Math.abs(a), 4)) * Math.max(0, 1 - Math.pow(Math.abs(b), 4)), 0.5);
    let d = 0; for (const [bx, by] of btn) d = Math.max(d, Math.exp(-((x - bx) ** 2 + (y - by) ** 2) / 0.0025));
    return [t * 0.6 * e * (1 - 0.55 * d) + 0.02 * e, d, e];
  };
  k.surf(18, 18, (u, v) => { const x = (u - 0.5) * w, y = (v - 0.5) * h; return [x * (1 - 0.04 * Math.abs(v * 2 - 1) ** 4), y, depth(x, y)[0]]; },
    { face: [0, 0, 1], uv: [w, h], pen: (u, v) => { const [, d, e] = depth((u - 0.5) * w, (v - 0.5) * h); k.occ((0.6 + 0.4 * e) * (1 - 0.5 * d)); } });
  puff(k, 0, 0, -0.03, w, h, t * 0.6, { e1: 0.3, e2: 0.3, nu: 12, nv: 6, wrinkle: 0 });
  k.keep(() => { fab(k, trim); for (const [bx, by] of btn) k.ell(bx, by, depth(bx, by)[0] + 0.004, 0.014, 0.014, 0.008, 6, { rings: 3 }); });
}

/** Round tub chair. */
export function tubChair(k, o = {}) {
  const body = o.body || C.ochre, trim = o.trim || ['huf_weave', C.black], r = 0.5;
  k.m('huf_wood2');
  for (let i = 0; i < 4; i++) { const a = PI / 4 + (i * PI) / 2; k.turn(Math.cos(a) * 0.33, 0, Math.sin(a) * 0.33, 0.05, 0.13, BUN, 8); }
  fab(k, body, 0.92);
  k.lathe2(0, 0.11, 0, [[0, 0], [r * 0.8, 0], [r * 0.9, 0.05], [r * 0.94, 0.2], [r * 0.8, 0.22]], { seg: 24, crease: 80 });
  // wraparound back with channel tufting
  const span = 4.3, a0 = PI / 2 + (TAU - span) / 2;
  const H = (u) => 0.62 + 0.36 * Math.pow(Math.sin(u * PI), 0.7);
  const ch = 11;
  k.surf(ch * 4, 12, (u, v) => {
    const a = a0 + u * span, h = H(u) - 0.15;
    // cross-section: up the outside, over the roll, down the inside
    const th = 0.1 * (0.75 + 0.25 * Math.sin(Math.min(1, Math.min(u, 1 - u) * 8) * PI / 2));
    const chan = v > 0.5 ? 0.025 * Math.abs(Math.sin(u * ch * PI)) : 0.008 * Math.abs(Math.sin(u * ch * PI));
    let rr, y;
    if (v < 0.4) { const t = v / 0.4; rr = r * 0.86 + th * 0.6 + 0.06 * t + chan; y = t * (h - th); }
    else if (v < 0.6) { const t = ((v - 0.4) / 0.2) * PI; rr = r * 0.86 + 0.06 - th * 0.4 + Math.cos(t) * th + chan * 0.5; y = h - th + Math.sin(t) * th; }
    else { const t = (v - 0.6) / 0.4; rr = r * 0.86 + 0.06 * (1 - t) - th * 1.4 - chan - 0.03 * Math.sin(t * PI); y = (h - th) * (1 - t * 0.8); }
    return [Math.cos(a) * rr, 0.15 + y, Math.sin(a) * rr];
  }, { face: (p) => [p[0], 0.5, p[2]], uv: [2.2, 1.4], pen: (u, v) => k.occ((v > 0.6 ? 0.65 + 0.35 * Math.abs(Math.sin(u * ch * PI)) : 0.8 + 0.2 * v) * (v > 0.9 ? 0.7 : 1)) });
  for (const u of [0, 1]) { const a = a0 + u * span; k.ell(Math.cos(a) * (r * 0.86), 0.15 + (H(u) - 0.15) / 2, Math.sin(a) * (r * 0.86), 0.1, (H(u) - 0.15) / 2, 0.1, 10); }
  fab(k, o.seat || body);
  k.lathe2(0, 0.3, 0.06, [[r * 0.7, 0], [r * 0.8, 0.04], [r * 0.82, 0.1], [r * 0.76, 0.16], [r * 0.5, 0.19], [0, 0.18]], { seg: 24, crease: 85 });
  fab(k, trim); k.torus(0, 0.44, 0.06, r * 0.79, 0.009, 28, 4);
  if (o.pillow) { fab(k, o.pillow); k.tf(0, 0.66, -0.2, [-0.3, 0.1, 0.1], () => cushion(k, 0.4, 0.36, 0.16, { pipe: trim, button: true })); }
  k.mark('seat', 0, 0, 0.08, { seat: 'chair', h: 0.47 });
  k.mark('cyl', 0, 0, 0, { r: 0.5, h: 0.8 });
}

export function pouf(k, o = {}) {
  const r = o.r || 0.32, h = o.h || 0.4, a = T(o.a || C.mustard), b = T(o.b || C.black), n = 16;
  k.m(o.mat || 'huf_velvet');
  const prof = [[r * 0.75, 0], [r * 0.92, h * 0.1], [r, h * 0.35], [r, h * 0.6], [r * 0.93, h * 0.85], [r * 0.75, h * 0.98], [r * 0.4, h * 1.02], [r * 0.1, h * 0.95], [0, h * 0.94]];
  for (let i = 0; i < n; i++) {
    k.c(o.solid || i % 2 ? a : b);
    k.lathe2(0, 0, 0, prof, { seg: 3, fixed: true, arc: TAU / n, phase: (i / n) * TAU, crease: 85, mod: (q) => 1 + 0.03 * Math.abs(Math.sin(q * n * 0.5)), pen: (j, t) => k.occ(0.6 + 0.4 * Math.min(1, t * 2.5)) });
  }
  k.m('huf_weave', o.solid ? b : a); k.torus(0, h * 0.86, 0, r * 0.935, 0.01, 24, 4);
  k.ell(0, h * 0.95, 0, 0.035, 0.015, 0.035, 8);
  k.mark('seat', 0, 0, 0, { seat: 'stool', h });
}
export function floorCushion(k, spec, s = 0.7, pipe) {
  fab(k, spec); k.jitterUV();
  k.tf(0, 0.1, 0, [-PI / 2, 0, 0], () => cushion(k, s, s, 0.22, { pipe: pipe || ['huf_weave', C.black], tassel: true, button: true }));
  k.uvOff = [0, 0];
  k.mark('seat', 0, 0, 0, { seat: 'floor', h: 0.16 });
}
export function ottoman(k, spec, o = {}) {
  const w = o.w || 0.7, d = o.d || 0.55;
  k.m('huf_wood2'); for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.turn(sx * (w / 2 - 0.08), 0, sz * (d / 2 - 0.08), 0.04, 0.16, BUN, 8);
  fab(k, spec); puff(k, 0, 0.28, 0, w, 0.26, d, { e1: 0.5, e2: 0.35, bulge: 0.02, uv: (u, v, p) => [p[0] + p[1] * 0.5, p[2] + p[1] * 0.7] });
  fab(k, ['huf_weave', C.black]); piping(k, 0, 0.33, 0, w * 0.99, d * 0.99, 0.35);
  k.mark('seat', 0, 0, 0, { seat: 'stool', h: 0.42 });
}

// ------------------------------------------------------------------ wooden furniture
/** Hoop-backed country chair. */
export function hoopChair(k, o = {}) {
  const wood = o.wood || 'huf_wood', h = 0.45;
  k.m(wood); k.jitterUV();
  k.lathe2(0, h - 0.045, 0, [[0, 0], [0.22, 0], [0.245, 0.015], [0.245, 0.035], [0.225, 0.05], [0, 0.045]], { seg: 20, crease: 60, sz: 0.95 });
  for (let i = 0; i < 4; i++) {
    const a = PI / 4 + (i * PI) / 2, c = Math.cos(a), s = Math.sin(a);
    const top = [c * 0.17, h - 0.03, s * 0.16], bot = [c * 0.27, 0, s * 0.26];
    k.along(bot, v3.sub(top, bot), () => k.turn(0, 0, 0, 0.024, v3.dist(top, bot), [[0.6, 0], [0.8, 0.05], [0.7, 0.3], [1.15, 0.55], [1.2, 0.62], [0.8, 0.72], [1, 0.78], [0.8, 0.84], [0.9, 1]], 7));
  }
  for (const s of [-1, 1]) k.rod([s * 0.165, 0.17, -0.16], [s * 0.165, 0.17, 0.16], 0.011, 5);
  k.rod([-0.165, 0.17, 0], [0.165, 0.17, 0], 0.012, 5);
  // hoop back
  k.tf(0, h, -0.12, [-0.16, 0, 0], () => {
    const hoop = []; for (let i = 0; i <= 16; i++) { const a = PI - (i / 16) * PI; const x = Math.cos(a) * 0.21, y = 0.22 + Math.sin(a) * 0.32; hoop.push([x, y, -0.08 * Math.sin(a) - 0.02]); }
    hoop.unshift([-0.19, -0.02, 0.02]); hoop.push([0.19, -0.02, 0.02]);
    k.pipe(spline(hoop.filter((_, i) => i % 2 === 0 || i === 17), 3), 0.017, 6);
    for (let i = -3; i <= 3; i++) { const f = i / 3.6, a = PI / 2 - f * 1.25; k.rod([f * 0.17, 0, -0.07 + Math.abs(f) * 0.05], [Math.cos(a) * 0.21, 0.22 + Math.sin(a) * 0.32, -0.08 * Math.sin(a) - 0.02], 0.008, 5); }
  });
  if (o.seat) { fab(k, o.seat); k.lathe2(0, h, 0.02, [[0.19, 0], [0.215, 0.02], [0.2, 0.05], [0.12, 0.065], [0, 0.062]], { seg: 16, crease: 85 }); }
  k.uvOff = [0, 0];
  k.mark('seat', 0, 0, 0.02, { seat: 'chair', h: h + (o.seat ? 0.04 : 0) });
}

/** Round pedestal table with a moulded edge and inlaid band. */
export function roundTable(k, r = 0.6, h = 0.74, o = {}) {
  const wood = o.wood || 'huf_wood', th = o.th || 0.05;
  k.m(wood); k.jitterUV();
  k.lathe2(0, h - th, 0, [[0, 0], [r - 0.03, 0], [r - 0.005, th * 0.25], [r, th * 0.55], [r - 0.012, th * 0.9], [r - 0.03, th]], { seg: 36, crease: 60 });
  k.m(o.top || 'huf_top'); k.disc(0, h, 0, r - 0.03, 36);
  k.m('huf_dark'); k.disc(0, h + 0.0015, 0, r - 0.06, 36, 1, r - 0.075);
  k.m(wood, 0.9);
  k.lathe2(0, h - th - 0.08, 0, [[0, 0], [r * 0.72, 0.0], [r * 0.75, 0.01], [r * 0.76, 0.08]], { seg: 24 });
  const pr = Math.max(0.045, r * 0.14), ph = h - th - 0.12;
  k.turn(0, 0.1, 0, pr, ph, spline([[1.1, 0], [1.3, 0.08], [0.9, 0.16], [1.5, 0.35], [1.3, 0.5], [0.7, 0.7], [0.9, 0.78], [0.7, 0.84], [1.2, 1]], 2), 14);
  const n = r > 0.45 ? 4 : 3;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU + 0.6, c = Math.cos(a), s = Math.sin(a), L = r * 0.78;
    limb(k, [[c * 0.03, 0.2, s * 0.03, 0.035, 0.045], [c * L * 0.4, 0.17, s * L * 0.4, 0.03, 0.04], [c * L * 0.8, 0.06, s * L * 0.8, 0.025, 0.03], [c * L, 0.035, s * L, 0.028, 0.03]], { seg: 8, sub: 3, ref: [0, 1, 0] });
    k.ball(c * L, 0.025, s * L, 0.035, 0.7, 8);
  }
  k.uvOff = [0, 0];
  if (o.col !== false) k.mark('cyl', 0, 0, 0, { r: r * 0.95, h });
  return h;
}

/** Low round drum table on bun feet. */
export function drumTable(k, r = 0.55, h = 0.44) {
  k.m('huf_wood2');
  for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU; k.turn(Math.cos(a) * r * 0.75, 0, Math.sin(a) * r * 0.75, 0.05, 0.1, BUN, 8); }
  k.m('huf_wood');
  k.lathe2(0, 0.09, 0, [[r * 0.9, 0], [r * 0.95, 0.02], [r * 0.95, 0.05], [r * 0.9, 0.06], [r * 0.9, h - 0.17], [r * 0.97, h - 0.16], [r, h - 0.13], [r * 0.99, h - 0.1], [r * 0.96, h - 0.09]], { seg: 36, crease: 50 });
  k.m('huf_wood2'); k.lathe2(0, 0.16, 0, [[r * 0.9, 0], [r * 0.91, (h - 0.26) / 2], [r * 0.9, h - 0.26]], { seg: 72, mod: (a) => 1 + 0.02 * Math.cos(a * 36), pen: (i, t, a, m) => k.occ(m > 1 ? 1 : 0.7) });
  k.m('huf_top'); k.disc(0, h, 0, r * 0.96, 36);
  k.m('huf_dark'); k.disc(0, h + 0.0015, 0, r * 0.86, 36, 1, r * 0.83);
  // inlaid star
  for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU, L = i % 2 ? r * 0.3 : r * 0.45; k.m(i % 2 ? 'huf_pale' : 'huf_dark'); k.face([0, h + 0.002, 0], [Math.cos(a - 0.39) * r * 0.12, h + 0.002, Math.sin(a - 0.39) * r * 0.12], [Math.cos(a) * L, h + 0.002, Math.sin(a) * L], [Math.cos(a + 0.39) * r * 0.12, h + 0.002, Math.sin(a + 0.39) * r * 0.12], [0, 1, 0]); }
  k.mark('cyl', 0, 0, 0, { r, h });
  return h;
}

/** Refectory table with bulbous turned legs. */
export function longTable(k, w = 2.2, d = 1.0, h = 0.76) {
  k.m('huf_top'); k.jitterUV();
  k.rb(0, h - 0.03, 0, w, 0.06, d, 0.022, 2);
  k.m('huf_wood');
  k.rb(0, h - 0.075, 0, w - 0.06, 0.03, d - 0.06, 0.01);
  const ix = w / 2 - 0.16, iz = d / 2 - 0.13;
  for (const s of [-1, 1]) { k.rb(0, h - 0.14, s * iz, ix * 2, 0.11, 0.035, 0.008); k.rb(s * ix, h - 0.14, 0, 0.035, 0.11, iz * 2, 0.008); k.rb(s * ix, 0.12, 0, 0.06, 0.06, iz * 2, 0.012); }
  k.rb(0, 0.12, 0, ix * 2, 0.06, 0.06, 0.012);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const x = sx * ix, z = sz * iz;
    k.rb(x, h - 0.14, z, 0.1, 0.14, 0.1, 0.01); k.rb(x, 0.11, z, 0.09, 0.12, 0.09, 0.01);
    k.turn(x, 0, z, 0.045, 0.06, BUN, 8);
    k.turn(x, 0.17, z, 0.06, h - 0.38, spline([[0.7, 0], [0.8, 0.06], [0.55, 0.12], [1.15, 0.38], [1.1, 0.52], [0.55, 0.72], [0.8, 0.8], [0.55, 0.86], [0.8, 1]], 2), 10);
  }
  k.m('huf_copper2'); for (const x of [-0.5, 0.5]) for (const s of [-1, 1]) k.ball(x * w * 0.5, h - 0.14, s * (iz + 0.025), 0.016, 1, 6);
  k.uvOff = [0, 0];
  k.mark('col', 0, 0, 0, { sx: w, sy: h, sz: d });
  return h;
}

/** Three-legged plant stand. Returns top height. */
export function plantStand(k, h = 0.7, r = 0.2) {
  k.m('huf_wood');
  k.rcyl(0, h - 0.035, 0, r, 0.035, 0.012, 18, true);
  k.rcyl(0, h * 0.35, 0, r * 0.75, 0.025, 0.008, 14, true);
  for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU, c = Math.cos(a), s = Math.sin(a); k.pipe(spline([[c * r * 0.8, h - 0.02, s * r * 0.8], [c * r * 0.55, h * 0.65, s * r * 0.55], [c * r * 0.75, h * 0.35, s * r * 0.75], [c * r * 1.05, 0, s * r * 1.05]], 3), 0.018, 6); }
  k.mark('cyl', 0, 0, 0, { r, h });
  return h;
}

// ------------------------------------------------------------------ copperware & lamps
export function kettle(k, x, y, z, s = 1, yaw = 0) {
  k.tf(x, y, z, yaw, () => {
    k.m('huf_copper');
    k.lathe2(0, 0, 0, [[0, 0], [0.1, 0], [0.13, 0.03], [0.135, 0.08], [0.11, 0.14], [0.07, 0.17], [0.065, 0.18], [0.04, 0.2], [0, 0.205]], { seg: 18, crease: 70 });
    k.pipe(spline([[0.11, 0.06, 0], [0.17, 0.09, 0], [0.2, 0.15, 0], [0.23, 0.18, 0]], 3), (t) => 0.028 - t * 0.016, 8);
    k.m('huf_ebony'); k.ball(0, 0.22, 0, 0.018, 1, 8);
    k.m('brass'); k.pipe(arc2(0, 0.15, 0.1, 0, PI, 10, 0.14).map(([a, b]) => [0, b, a]), 0.006, 5);
    k.m('huf_ebony'); k.rod([0, 0.288, -0.04], [0, 0.288, 0.04], 0.013, 6);
  }, s);
}
export function copperPot(k, x, y, z, r = 0.12, o = {}) {
  k.m('huf_copper');
  const h = r * (o.hk || 1.1);
  k.lathe2(x, y, z, [[0, 0], [r * 0.7, 0], [r, h * 0.35], [r * 0.98, h * 0.7], [r * 0.85, h * 0.92], [r * 0.92, h], [r * 0.82, h], [r * 0.8, h * 0.8]], { seg: 16, crease: 70 });
  if (o.lid) { k.lathe2(x, y + h, z, [[r * 0.9, 0], [r * 0.6, h * 0.15], [r * 0.15, h * 0.22], [r * 0.18, h * 0.32], [0, h * 0.36]], { seg: 14, crease: 70 }); }
  else { k.m('black'); k.disc(x, y + h * 0.82, z, r * 0.8, 12); k.m('huf_copper'); }
  for (const s of [-1, 1]) k.tf(x + s * r, y + h * 0.75, z, [0, 0, PI / 2], () => k.torus(0, 0, 0, r * 0.2, r * 0.04, 8, 4));
}
/** Helga's two-handled cup. */
export function helgaCup(k, x, y, z, s = 1) {
  k.tf(x, y, z, 0, () => {
    k.m('gold');
    k.lathe2(0, 0, 0, [[0, 0], [0.04, 0], [0.04, 0.008], [0.015, 0.025], [0.012, 0.045], [0.04, 0.06], [0.055, 0.1], [0.058, 0.13], [0.054, 0.13], [0.05, 0.1], [0, 0.07]], { seg: 16, crease: 60 });
    for (const e of [-1, 1]) k.pipe(bez([e * 0.055, 0.12, 0], [e * 0.1, 0.14, 0], [e * 0.09, 0.07, 0], [e * 0.042, 0.068, 0], 8), 0.005, 5);
  }, s);
}
export function mug(k, x, y, z, col = C.cream) {
  k.m('huf_glaze', T(col));
  k.lathe2(x, y, z, [[0, 0], [0.036, 0], [0.042, 0.02], [0.042, 0.09], [0.037, 0.09], [0.037, 0.07]], { seg: 10 });
  k.pipe(arc2(x + 0.042, y + 0.048, 0.025, -1.4, 1.4, 6).map(([a, b]) => [a, b, z]), 0.006, 4);
  k.m('gloss', [0.15, 0.06, 0.02]); k.disc(x, y + 0.075, z, 0.037, 8);
}
export function teapotC(k, x, y, z, yaw = 0) {
  k.tf(x, y, z, yaw, () => {
    k.m('huf_copper2');
    k.lathe2(0, 0, 0, [[0, 0], [0.05, 0], [0.09, 0.04], [0.095, 0.08], [0.065, 0.125], [0.05, 0.13], [0.03, 0.15], [0.01, 0.155], [0.014, 0.17], [0, 0.178]], { seg: 16, crease: 60 });
    k.pipe(bez([0.07, 0.05, 0], [0.14, 0.06, 0], [0.12, 0.12, 0], [0.16, 0.14, 0], 6), (t) => 0.02 - t * 0.011, 6);
    k.m('huf_ebony'); k.pipe(bez([-0.07, 0.11, 0], [-0.16, 0.13, 0], [-0.15, 0.03, 0], [-0.08, 0.04, 0], 6), 0.009, 5);
  });
}
export function cake(k, x, y, z) {
  k.m('huf_glaze', T(C.cream));
  k.lathe2(x, y, z, [[0.06, 0], [0.02, 0.03], [0.02, 0.07], [0.15, 0.09], [0.15, 0.1], [0, 0.1]], { seg: 18 });
  k.m('crust', T('#b07a40')); k.lathe2(x, y + 0.1, z, [[0.11, 0], [0.11, 0.08]], { seg: 18 });
  k.m('food', T('#e0c890')); k.lathe2(x, y + 0.135, z, [[0.112, 0], [0.112, 0.012]], { seg: 18 });
  k.lathe2(x, y + 0.175, z, [[0.114, 0], [0.114, 0.015], [0.1, 0.025], [0, 0.027]], { seg: 18, crease: 70 });
  k.m('gloss', T('#8a1c18')); for (let i = 0; i < 7; i++) { const a = (i / 7) * TAU; k.ball(x + Math.cos(a) * 0.075, y + 0.21, z + Math.sin(a) * 0.075, 0.013, 1, 6); }
}
export function fruitBowl(k, x, y, z, r = 0.16) {
  P.bowl(k, x, y, z, r, { mat: 'huf_copper', hk: 0.55 });
  const cols = ['#9a2a1c', '#b8862a', '#7a8a30', '#a8401c', '#c8a040'];
  for (let i = 0; i < 9; i++) {
    const a = i * 2.4, d = i < 6 ? r * 0.55 : r * 0.22, yy = y + r * 0.45 + (i < 6 ? 0 : r * 0.3);
    k.m('gloss', T(cols[i % 5], 0.9)); k.ball(x + Math.cos(a) * d, yy, z + Math.sin(a) * d, r * 0.27, 0.92, 8);
  }
}
export function biscuits(k, x, y, z) {
  P.plate(k, x, y, z, 0.13, { mat: 'huf_glaze', tint: T(C.cream) });
  k.m('crust', T('#b88444'));
  for (let i = 0; i < 6; i++) { const a = i * 1.3, d = i < 5 ? 0.055 : 0; k.rcyl(x + Math.cos(a) * d, y + 0.008 + (i < 5 ? 0 : 0.014), z + Math.sin(a) * d, 0.032, 0.014, 0.005, 8); }
}
export function breadBoard(k, x, y, z, yaw = 0) {
  k.tf(x, y, z, yaw, () => {
    k.m('huf_pale'); k.rb(0, 0.012, 0, 0.4, 0.024, 0.26, 0.008);
    k.m('crust', T('#a8703a')); k.ell(-0.07, 0.07, 0, 0.11, 0.065, 0.08, 12);
    k.m('food', T('#d8b050')); k.prism([[0.06, -0.08], [0.17, -0.06], [0.15, 0.08]], 0.024, 0.09, { bevel: 0.005 });
  });
}
export function jar(k, x, y, z, s = 1, col = '#b07a20') {
  k.m('gloss', T(col)); k.lathe2(x, y, z, [[0, 0], [0.045 * s, 0], [0.05 * s, 0.01], [0.05 * s, 0.1 * s], [0.035 * s, 0.12 * s]], { seg: 10 });
  k.m('huf_weave', T(C.cream)); k.lathe2(x, y + 0.105 * s, z, [[0.055 * s, 0], [0.042 * s, 0.02 * s], [0.04 * s, 0.035 * s], [0, 0.04 * s]], { seg: 10, mod: (a) => 1 + 0.08 * Math.sin(a * 5) });
}
export function wateringCan(k, x, y, z, yaw = 0) {
  k.tf(x, y, z, yaw, () => {
    k.m('huf_copper');
    k.lathe2(0, 0, 0, [[0, 0], [0.11, 0], [0.115, 0.01], [0.1, 0.22], [0.07, 0.25], [0.06, 0.25], [0.06, 0.22]], { seg: 16, crease: 60 });
    k.rod([0.09, 0.05, 0], [0.3, 0.27, 0], 0.022, 8, 0.012);
    k.along([0.3, 0.27, 0], [1, 1, 0], () => k.lathe2(0, 0, 0, [[0.012, 0], [0.04, 0.04], [0, 0.045]], { seg: 10 }));
    k.pipe(arc2(-0.02, 0.22, 0.1, 0.2, PI + 0.6, 10).map(([a, b]) => [a, b, 0]), 0.009, 5);
    k.torus(0, 0.06, 0, 0.113, 0.006, 16, 3); k.torus(0, 0.17, 0, 0.105, 0.006, 16, 3);
  });
}

/** Pleated fabric shade, brightest around the burner. */
function shade(k, y, r0, r1, h, n = 16) {
  k.m('huf_shade');
  const prof = [[r0, 0], [lerp(r0, r1, 0.2) + 0.004, h * 0.25], [lerp(r0, r1, 0.45) + 0.004, h * 0.5], [lerp(r0, r1, 0.72) + 0.002, h * 0.75], [r1, h]];
  const glow = [0.6, 0.95, 1, 0.8, 0.55];
  k.lathe2(0, y, 0, prof, { seg: n * 2, fixed: true, crease: 80, mod: (a) => 1 + 0.03 * Math.cos(a * n), pen: (i, t, a, m) => { const g = glow[i] * (m > 1 ? 1 : 0.82); k.c(g, g * 0.95, g * 0.85); } });
  k.m('huf_weave', T(C.brown)); k.torus(0, y, 0, r0 + 0.002, 0.008, 24, 3); k.torus(0, y + h, 0, r1 + 0.002, 0.007, 16, 3);
}

/** Copper oil lamp with a pleated shade. */
export function tableLamp(k, x, y, z, o = {}) {
  const s = o.s || 1;
  k.tf(x, y, z, 0, () => {
    k.m('huf_copper');
    k.lathe2(0, 0, 0, [[0, 0], [0.09, 0], [0.09, 0.015], [0.05, 0.04], [0.025, 0.08], [0.03, 0.12], [0.085, 0.17], [0.09, 0.21], [0.06, 0.26], [0.025, 0.28], [0.03, 0.31]], { seg: 16, crease: 65 });
    k.m('huf_lamp'); k.lathe2(0, 0.3, 0, [[0.025, 0], [0.045, 0.05], [0.03, 0.12], [0.02, 0.16]], { seg: 10, crease: 80 });
    shade(k, 0.3, 0.18, 0.1, 0.2);
  }, s);
  if (o.light) k.mark('light', x, y + 0.36 * s, z, { i: o.light, r: o.r || 4.5, color: LAMP, size: 0.2, flicker: 0.02, vol: 0.1 });
  k.mark('halo', x, y + 0.4 * s, z, { size: 1.3 * s, color: [0.1, 0.05, 0.016] });
}
export function floorLamp(k, o = {}) {
  k.m('huf_copper');
  k.lathe2(0, 0, 0, [[0, 0], [0.17, 0], [0.17, 0.02], [0.08, 0.06], [0.03, 0.12], [0.018, 0.2]], { seg: 16, crease: 60 });
  k.cyl(0, 0.2, 0, 0.016, 0.014, 1.05, 8, 0);
  for (const y of [0.5, 0.9]) k.ball(0, y, 0, 0.03, 1.3, 8);
  k.m('huf_lamp'); k.ball(0, 1.36, 0, 0.05, 1.3, 8);
  shade(k, 1.22, 0.25, 0.15, 0.3, 18);
  if (o.light) k.mark('light', 0, 1.3, 0, { i: o.light, r: o.r || 5, color: LAMP, size: 0.25, flicker: 0.02, vol: 0.1 });
  k.mark('halo', 0, 1.38, 0, { size: 1.7, color: [0.1, 0.05, 0.016] });
  k.mark('cyl', 0, 0, 0, { r: 0.18, h: 1.5 });
}

/** Onion-shaped copper lantern, origin at centre. */
export function lantern(k, o = {}) {
  const s = o.s || 1;
  k.put(cached('lantern', (k) => {
    const G = [[0.05, -0.16], [0.11, -0.1], [0.14, -0.02], [0.135, 0.06], [0.1, 0.13], [0.07, 0.16]];
    const gl = [0.5, 0.85, 1, 0.9, 0.65, 0.5];
    k.m('huf_lamp'); k.lathe2(0, 0, 0, G, { seg: 12, crease: 85, pen: (i) => k.c(gl[i]) });
    k.m('huf_copper');
    k.lathe2(0, 0.14, 0, [[0.08, 0], [0.13, 0.0], [0.135, 0.015], [0.1, 0.05], [0.05, 0.1], [0.025, 0.14], [0.03, 0.16], [0.01, 0.2], [0, 0.21]], { seg: 12, crease: 60 });
    k.lathe2(0, -0.15, 0, [[0, -0.12], [0.012, -0.09], [0.025, -0.06], [0.015, -0.04], [0.06, -0.02], [0.085, 0.01], [0.07, 0.02]], { seg: 12, crease: 60 });
    for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU, c = Math.cos(a), q = Math.sin(a); k.pipe(G.map(([r, y]) => [c * (r + 0.004), y, q * (r + 0.004)]), 0.006, 3); }
    k.torus(0, 0.02, 0, 0.143, 0.006, 12, 3);
  }), 0, 0, 0, 0, s);
  if (o.light) k.mark('light', 0, -0.1, 0, { i: o.light, r: o.r || 5.5, color: LAMP, size: 0.25, flicker: 0.04, vol: 0.1 });
  k.mark('halo', 0, 0, 0, { size: 1.8 * s, color: [0.1, 0.05, 0.016] });
}
/** Wall bracket lantern; origin on the wall. */
export function sconce(k, o = {}) {
  k.m('huf_copper');
  k.tf(0, 0, 0, 0, () => k.ell(0, 0, 0.01, 0.07, 0.13, 0.025, 10));
  k.pipe(bez([0, -0.05, 0.02], [0, 0.25, 0.05], [0, 0.32, 0.3], [0, 0.2, 0.32], 10), 0.011, 5);
  k.pipe(bez([0, 0.05, 0.02], [0, 0.0, 0.15], [0, 0.12, 0.2], [0, 0.2, 0.14], 8), 0.007, 4);
  k.tf(0, 0.04, 0.32, 0, () => lantern(k, { s: 0.75, ...o }));
}

/** Great copper ring chandelier. Origin at ring centre. */
export function chandelier(k, o = {}) {
  const r = o.r || 1.0, drop = o.drop || 1.0, n = 10;
  k.m('huf_copper');
  k.lathe2(0, 0, 0, [[r - 0.03, -0.05], [r + 0.03, -0.05], [r + 0.04, -0.03], [r + 0.03, -0.02], [r + 0.03, 0.03], [r + 0.045, 0.04], [r + 0.04, 0.06], [r - 0.03, 0.06], [r - 0.03, -0.05]], { seg: 48, crease: 50 });
  k.m('huf_copper2');
  for (let i = 0; i < 30; i++) { const a = (i / 30) * TAU; k.ell(Math.cos(a) * (r + 0.035), 0.005, Math.sin(a) * (r + 0.035), 0.014, 0.014, 0.014, 5, { rings: 3 }); }
  k.torus(0, 0.32, 0, r * 0.5, 0.02, 32, 5);
  // central stem
  k.m('huf_copper');
  k.lathe2(0, -0.45, 0, spline([[0, 0], [0.03, 0.08], [0.02, 0.14], [0.1, 0.28], [0.12, 0.38], [0.05, 0.5], [0.04, 0.7], [0.08, 0.78], [0.03, 0.88], [0.02, 1.05]], 2).map(([a, b]) => [Math.max(0, a), b]), { seg: 14, crease: 70 });
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * TAU + 0.3, c = Math.cos(a), s = Math.sin(a), Q = (u, v) => [c * u, v, s * u];
    k.pipe(bez(Q(0.08, -0.1), Q(r * 0.4, -0.3), Q(r * 0.7, 0.15), Q(r - 0.02, 0), 12), 0.014, 5);
    k.pipe(bez(Q(0.05, 0.33), Q(r * 0.2, 0.45), Q(r * 0.35, 0.25), Q(r * 0.5, 0.32), 8), 0.011, 5);
    k.rod(Q(r, 0.05), Q(0.02, 0.6), 0.007, 4);
  }
  P.chain(k, [0, 0.6, 0], [0, drop, 0], 0.05);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU, x = Math.cos(a) * r, z = Math.sin(a) * r;
    k.m('huf_copper2'); k.lathe2(x, 0.06, z, [[0.015, 0], [0.06, 0.025], [0.065, 0.035], [0.025, 0.03]], { seg: 10 });
    P.candle(k, x, 0.085, z, 0.16 + (i % 3) * 0.025, 0.02, { drips: 1, seg: 6 });
    if (i % 2 === 0) { const b = a + TAU / n / 2; k.m('huf_copper'); k.rod([Math.cos(b) * r, -0.05, Math.sin(b) * r], [Math.cos(b) * r, -0.16, Math.sin(b) * r], 0.005, 3); k.tf(Math.cos(b) * r, -0.27, Math.sin(b) * r, 0, () => lantern(k, { s: 0.6 })); }
  }
  for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU + 0.9, x = Math.cos(a) * r * 0.5, z = Math.sin(a) * r * 0.5; k.m('huf_copper2'); k.lathe2(x, 0.33, z, [[0.01, 0], [0.045, 0.025], [0.02, 0.025]], { seg: 8 }); P.candle(k, x, 0.35, z, 0.13, 0.016, { drips: 0, seg: 6 }); }
  if (o.light) k.mark('light', 0, -0.3, 0, { i: o.light, r: o.lr || 8, color: LAMP, size: 0.8, flicker: 0.03, vol: 0.1 });
  k.mark('halo', 0, 0.1, 0, { size: 3.2, color: [0.05, 0.026, 0.008] });
}

// ------------------------------------------------------------------ odds and ends
export function logBasket(k) {
  k.m('wicker');
  k.lathe2(0, 0, 0, [[0.24, 0], [0.3, 0.1], [0.32, 0.36], [0.34, 0.38], [0.3, 0.39], [0.28, 0.2]], { seg: 16, crease: 70 });
  for (const s of [-1, 1]) k.pipe(arc2(0, 0.38, 0.08, 0, PI, 6).map(([a, b]) => [s * 0.32, b, a]), 0.015, 5);
  const R = k.R;
  for (let i = 0; i < 7; i++) {
    const a = i * 2.4, d = i ? 0.15 : 0, p = [Math.cos(a) * d, 0.15, Math.sin(a) * d], q = [Math.cos(a) * d * 1.6, 0.55 + R() * 0.15, Math.sin(a) * d * 1.6];
    log(k, p, q, 0.055 + R() * 0.015);
  }
  k.mark('cyl', 0, 0, 0, { r: 0.33, h: 0.6 });
}
export function log(k, a, b, r) {
  k.m('bark', 1); k.pipe([a, b], r, 7);
  k.m('huf_pale', 0.9); const d = v3.norm(v3.sub(b, a));
  k.along(b, d, () => k.disc(0, 0.001, 0, r * 0.97, 7)); k.along(a, v3.scale(d, -1), () => k.disc(0, 0.001, 0, r * 0.97, 7));
}
export function satchel(k, col = '#5e4430') {
  k.m('leather', T(col));
  puff(k, 0, 0.14, 0, 0.38, 0.28, 0.14, { e1: 0.4, e2: 0.35, nu: 14, nv: 8 });
  k.m('leather', T(col, 0.8)); puff(k, 0, 0.2, 0.03, 0.39, 0.18, 0.12, { e1: 0.4, e2: 0.3, nu: 12, nv: 6, wrinkle: 0 });
  k.m('brass'); for (const s of [-1, 1]) k.rb(s * 0.1, 0.14, 0.095, 0.03, 0.035, 0.01, 0.004);
  k.m('leather', T(col, 0.7)); k.pipe(spline([[-0.18, 0.22, 0], [-0.3, 0.02, 0.1], [0, 0.01, 0.25], [0.3, 0.02, 0.1], [0.18, 0.22, 0]], 4), 0.012, 4);
}
export function knitting(k) {
  k.m('wicker'); k.lathe2(0, 0, 0, [[0.15, 0], [0.2, 0.22], [0.21, 0.23], [0.18, 0.23], [0.17, 0.15]], { seg: 14 });
  [[C.mustard, -0.07, 0.02], [C.black, 0.07, -0.03], [C.cream, 0, 0.08], [C.rust, 0.02, -0.09]].forEach(([c, x, z], i) => { k.m('wool', T(c)); k.ball(x, 0.22 + (i % 2) * 0.03, z, 0.07, 1, 10); });
  k.m('huf_pale'); k.rod([-0.05, 0.2, 0], [0.12, 0.45, 0.05], 0.005, 4); k.rod([0, 0.2, 0.02], [0.05, 0.47, -0.06], 0.005, 4);
}
