// Great Hall furniture: refectory tables, benches, dais, high table and staff chairs.
import { Kit, PROF, TURN, opening, archHead, offset2, foil, arc2, circle2, v3, lerp, clamp, saturate, smoothstep, PI, TAU, spline, bez, qbez, rng, basis } from '../kit.js';
import { circleCW, cusps, shiftP, pinnacle, blindArcade, tracery } from '../arch.js';
import * as P from '../props.js';
import { HCOL } from '../common.js';
import { TABLE_H, TABLE_W, BENCH_X, BENCH_H, DAIS, HIGH } from './hall_layout.js';

const T = P.tint;
const dk = (c, k) => c.map((v) => Math.min(1, v * k));

export function defineFurnMats(M) {
  if (M.ids.has('h_table')) return;
  M.define('h_table', 'wood', 2.6, '#6b4a2e', '#4a3020', 0.46, { mac: 0.2, wear: 1.3, rv: 1.2 });
  M.define('h_oak', 'wood', 1.8, '#553922', '#3a281a', 0.58, { mac: 0.15, wear: 1.1 });
  M.define('h_bench', 'wood', 2.2, '#5e4129', '#43301f', 0.5, { mac: 0.18, wear: 1.4 });
  M.define('h_throne', 'hammered', 0.5, [0.62, 0.36, 0.08], [0.3, 0.17, 0.05], 0.38, { mode: 'metal', metal: 0.85, x: 0.5, bump: 0.5 });
  M.define('h_dais', 'flag', 5, '#6a6258', '#544e47', 0.45, { mac: 0.2 });
}

// ---------------------------------------------------------------- refectory table (long axis = z)
function refectory(k, L, seed) {
  const R = rng(seed), W = TABLE_W, H = TABLE_H, th = 0.075;
  // top made of separate planks
  const n = 5, pw = W / n;
  for (let i = 0; i < n; i++) {
    k.m('h_table', R.range(0.82, 1.0)); k.jitterUV();
    k.rb(-W / 2 + pw * (i + 0.5), H - th / 2 - R() * 0.003, 0, pw - 0.004, th, L - 0.16, 0.012, 1, { wear: 0.5 });
  }
  k.m('h_table', 0.85); k.jitterUV();
  for (const s of [-1, 1]) k.rb(0, H - th / 2, s * (L / 2 - 0.045), W + 0.01, th + 0.004, 0.09, 0.014);
  // moulded under-edge
  k.m('h_oak', 0.9);
  k.rb(0, H - th - 0.02, 0, W - 0.08, 0.04, L - 0.08, 0.012);
  // apron
  for (const s of [-1, 1]) k.rb(s * (W / 2 - 0.16), H - th - 0.09, 0, 0.04, 0.11, L - 0.5, 0.01);
  // trestles
  const nt = Math.max(2, Math.round(L / 2.4) + 1);
  const zs = Array.from({ length: nt }, (_, i) => lerp(-L / 2 + 0.45, L / 2 - 0.45, i / (nt - 1)));
  for (const z of zs) {
    k.m('h_oak', R.range(0.85, 1)); k.jitterUV();
    // foot and bearer
    const prof = [[-0.5, 0], [-0.3, 0], [-0.26, 0.04], [0.26, 0.04], [0.3, 0], [0.5, 0], [0.5, 0.06], [0.42, 0.11], [-0.42, 0.11], [-0.5, 0.06]];
    k.tf(0, 0, z, 0, () => {
      k.slab(prof, -0.06, 0.06, { back: true, bevel: 0.012 });
      k.rb(0, H - th - 0.08, 0, W - 0.2, 0.09, 0.11, 0.015);
      for (const s of [-1, 1]) {
        k.rb(s * 0.27, 0.15, 0, 0.13, 0.08, 0.13, 0.012);
        k.turn(s * 0.27, 0.19, 0, 0.065, 0.36, [[0.9, 0], [1, 0.06], [0.7, 0.14], [1.15, 0.42], [1.1, 0.55], [0.65, 0.8], [0.9, 0.88], [0.7, 0.93], [0.95, 1]], 10);
        k.rb(s * 0.27, 0.585, 0, 0.12, 0.08, 0.12, 0.012);
      }
      // arched brace between the posts
      const a = archHead(0.42, 'rise', 0.22, 6).map(([x, y]) => [x, y + 0.36]);
      k.slab([...a, [0.21, 0.6], [-0.21, 0.6]], -0.025, 0.025, { back: true });
    });
  }
  // stretcher with through-tenons
  k.m('h_oak', 0.85); k.jitterUV();
  k.rb(0, 0.2, 0, 0.08, 0.12, L - 0.6, 0.012);
  for (const z of zs) k.rb(0, 0.2, z, 0.56, 0.08, 0.07, 0.01);
  k.uvOff = [0, 0];
}

function formBench(k, L, seed) {
  const R = rng(seed), d = 0.34, H = BENCH_H;
  k.m('h_bench', R.range(0.85, 1)); k.jitterUV();
  k.rb(0, H - 0.028, 0, d, 0.056, L, 0.016, 2, { wear: 0.8 });
  k.m('h_oak', 0.9);
  const n = Math.max(2, Math.round(L / 1.7) + 1);
  const leg = [[-0.16, 0], [-0.07, 0], [-0.04, 0.06], [0, 0.09], [0.04, 0.06], [0.07, 0], [0.16, 0], [0.15, 0.05], [0.1, 0.16], [0.09, 0.26], [0.13, H - 0.056], [-0.13, H - 0.056], [-0.09, 0.26], [-0.1, 0.16], [-0.15, 0.05]];
  for (let i = 0; i < n; i++) k.tf(0, 0, lerp(-L / 2 + 0.3, L / 2 - 0.3, i / (n - 1)), 0, () => k.slab(leg, -0.028, 0.028, { back: true, bevel: 0.008 }));
  k.rb(0, 0.2, 0, 0.04, 0.07, L - 0.5, 0.008);
  for (const s of [-1, 1]) k.rb(s * 0.1, H - 0.09, 0, 0.025, 0.07, L - 0.6, 0.006);
  k.uvOff = [0, 0];
}

// ---------------------------------------------------------------- chairs
function claw(k, x, z, r, mat) {
  k.m(mat);
  k.ball(x, r * 0.8, z, r * 0.85, 0.95, 8);
  for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU + 0.6; k.pipe(qbez([x, r * 1.9, z], [x + Math.cos(a) * r * 1.3, r * 1.4, z + Math.sin(a) * r * 1.3], [x + Math.cos(a) * r * 0.95, r * 0.15, z + Math.sin(a) * r * 0.95], 4), (t) => r * (0.35 - t * 0.2), 5); }
}
function scrollArm(k, x, y, z0, z1, w) {
  k.sweep(PROF.rect(w, w * 0.7, 0.35), spline([[x, y + 0.06, z0], [x, y, lerp(z0, z1, 0.4)], [x, y + 0.01, z1 - 0.05], [x, y - 0.01, z1 + 0.03], [x, y - 0.06, z1 + 0.04], [x, y - 0.08, z1]], 3), { closed: true, caps: true, crease: 70, ref: [0, 1, 0] });
}
function twist(k, x, y, z, r, h) {
  const P2 = []; for (let i = 0; i <= 16; i++) P2.push([r, (h * i) / 16]);
  k.lathe2(x, y, z, P2, { seg: 10, crease: 85, mod: (a, t) => 1 + 0.22 * Math.sin(a * 2 + t * h * 40) });
}
function tufted(k, w, h, d, c, mat = 'velvet') {
  k.m(mat, c);
  const nx = Math.max(2, Math.round(w / 0.16)), ny = Math.max(2, Math.round(h / 0.16));
  k.surf(nx * 4, ny * 4, (u, v) => {
    const a = u * nx, b = v * ny, f = Math.abs(Math.sin(a * PI)) * Math.abs(Math.sin(b * PI));
    const e = smoothstep(0, 0.08, Math.min(u, 1 - u, v, 1 - v));
    return [(u - 0.5) * w, v * h, d * e * (0.55 + 0.45 * Math.sqrt(f))];
  }, { face: [0, 0, 1], uv: [w, h], pen: (u, v) => k.occ(0.6 + 0.4 * Math.abs(Math.sin(u * nx * PI) * Math.sin(v * ny * PI))) });
}
function chairBase(k, w, d, wood, o = {}) {
  k.m(wood); k.jitterUV();
  const sh = o.sh || 0.42;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const x = sx * (w / 2 - 0.04), z = sz * (d / 2 - 0.04);
    if (o.legs === 'claw' && sz > 0) { claw(k, x, z, 0.05, o.clawMat || wood); k.m(wood); k.turn(x, 0.08, z, 0.045, sh - 0.1, TURN.baluster, 10); }
    else if (o.legs === 'twist') { k.rb(x, 0.05, z, 0.08, 0.1, 0.08, 0.01); twist(k, x, 0.1, z, 0.032, sh - 0.14); }
    else if (o.legs === 'block') k.rb(x, sh / 2, z, 0.09, sh, 0.09, 0.015);
    else k.turn(x, 0, z, 0.04, sh, TURN.leg, 10);
  }
  k.rb(0, sh - 0.03, 0, w, 0.07, d, 0.015);
  k.rb(0, sh - 0.12, d / 2 - 0.04, w - 0.08, 0.12, 0.03, 0.01);
  for (const s of [-1, 1]) { k.rb(s * (w / 2 - 0.04), sh - 0.12, 0, 0.03, 0.12, d - 0.08, 0.01); k.rb(s * (w / 2 - 0.04), 0.13, 0, 0.035, 0.04, d - 0.08, 0.008); }
  k.rb(0, 0.13, 0, w - 0.08, 0.035, 0.04, 0.008);
  return sh;
}
function cushion(k, w, d, y, c, mat = 'velvet') { k.m(mat, c); k.soft(0, y + 0.035, 0.01, w - 0.04, 0.08, d - 0.04, 0.035, 0.015, { sub: 3 }); }
function arms(k, w, d, sh, wood, o = {}) {
  k.m(wood);
  for (const s of [-1, 1]) {
    const x = s * (w / 2 - 0.035);
    k.turn(x, sh, d / 2 - 0.06, 0.028, 0.24, TURN.baluster, 8);
    scrollArm(k, x, sh + 0.26, -d / 2 + 0.03, d / 2 - 0.02, 0.065);
    if (o.panel) k.tf(x, sh, 0, PI / 2, () => { for (let i = -1; i <= 1; i++) k.turn(i * 0.12, 0, 0, 0.014, 0.24, TURN.baluster, 6); });
  }
}

/** The headmaster's great golden chair. */
function throne(k) {
  const G = 'h_throne', w = 0.95, d = 0.75, sh = 0.44;
  chairBase(k, w, d, G, { legs: 'claw', sh });
  k.m('carved_gold'); k.rb(0, sh - 0.13, d / 2 - 0.02, w - 0.14, 0.13, 0.03, 0.01);
  cushion(k, w - 0.06, d - 0.04, sh, T('#7a1018'));
  // arms ending in beast heads
  for (const s of [-1, 1]) {
    const x = s * (w / 2 - 0.04);
    k.m(G); k.turn(x, sh, d / 2 - 0.08, 0.045, 0.26, TURN.baluster, 10);
    scrollArm(k, x, sh + 0.3, -d / 2 + 0.05, d / 2 - 0.04, 0.1);
    k.ball(x, sh + 0.33, d / 2 + 0.02, 0.065, 1, 10);
    k.ell(x, sh + 0.31, d / 2 + 0.08, 0.035, 0.03, 0.05, 8);
    for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; k.ell(x + Math.cos(a) * 0.06, sh + 0.33 + Math.sin(a) * 0.06, d / 2 - 0.01, 0.025, 0.025, 0.03, 5); }
    k.tf(x, sh + 0.02, -0.02, PI / 2, () => { for (let i = -1; i <= 1; i++) k.tbar(shiftP(opening(0.15, 0.24, 'rise', 0.12, 4), i * 0.16, 0), 0.025, 0.03, -0.015); });
    k.m('velvet', T('#7a1018')); k.soft(x, sh + 0.345, -0.05, 0.09, 0.03, 0.4, 0.012, 0.005, { sub: 2, seg: 1 });
  }
  // back
  k.tf(0, sh, -d / 2 + 0.04, [-0.06, 0, 0], () => {
    const bw = w - 0.04, bh = 2.15, rise = 0.85;
    const out = opening(bw, bh, 'rise', rise, 10);
    k.m(G); k.slab(out, -0.05, 0.03, { back: true, bevel: 0.015 });
    k.archMould(offset2(out, -0.1), PROF.archSimple(0.36), 0.03);
    const inner = shiftP(opening(bw - 0.26, bh - 0.75, 'rise', 0.5, 8), 0, 0.05);
    k.m('velvet', T('#6e0e16')); k.slab(inner, 0.03, 0.06, { bevel: 0.02 });
    k.tf(0, 0.08, 0.055, 0, () => tufted(k, bw - 0.32, 0.85, 0.04, T('#7a1018')));
    k.m(G); k.archMould(inner, PROF.roll(0.35), 0.04);
    // sunburst crest
    const cy = bh - 0.5;
    k.tf(0, cy, 0.04, [PI / 2, 0, 0], () => k.lathe2(0, 0, 0, [[0.13, 0], [0.12, 0.02], [0.08, 0.04], [0, 0.06]], { seg: 16 }));
    for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU, L = i % 2 ? 0.2 : 0.27; k.slab([[Math.cos(a - 0.12) * 0.12, cy + Math.sin(a - 0.12) * 0.12], [Math.cos(a) * L, cy + Math.sin(a) * L], [Math.cos(a + 0.12) * 0.12, cy + Math.sin(a + 0.12) * 0.12]], 0.03, 0.05); }
    k.m('gem', [0.9, 0.1, 0.15]); k.ball(0, cy, 0.1, 0.04, 1, 8);
    k.m(G);
    // posts with crocketed pinnacles
    for (const s of [-1, 1]) {
      const x = s * (bw / 2 + 0.03);
      twist(k, x, -sh, 0, 0.045, sh + bh - rise);
      for (const y of [0, 0.5, bh - rise]) k.lathe2(x, y, 0, [[0.05, -0.04], [0.075, 0], [0.05, 0.04]], { seg: 10 });
      pinnacle(k, x, bh - rise + 0.03, 0, 0.1, 0.75);
      // crockets up the arch
      const head = archHead(bw, 'rise', rise, 10);
      for (let i = 2; i < 10; i += 2) { const p = head[s < 0 ? i : 20 - i]; k.blob(p[0] + s * 0.04, p[1] + bh - rise + 0.04, 0, 0.05, 0.06, 0.04, 0.3, i + s, 6); }
    }
    // crowning finial: a phoenix-like spread of plumes
    k.turn(0, bh - 0.03, 0, 0.07, 0.3, TURN.finial, 10);
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) {
      const a = 0.35 + i * 0.33, L = 0.42 - i * 0.06;
      k.pipe(qbez([s * 0.03, bh + 0.05, 0], [s * Math.sin(a) * L * 0.7, bh + 0.05 + L * 0.2, 0], [s * Math.sin(a) * L, bh + 0.1 + Math.cos(a) * L, 0], 6), (t) => 0.03 * Math.sin(clamp(t, 0.1, 0.97) * PI) + 0.006, 6);
    }
  });
  return sh + 0.07;
}

const CHAIRS = [
  // tall gothic oak with tracery
  (k, c) => {
    const w = 0.66, d = 0.58, wood = 'oak_dark', sh = chairBase(k, w, d, wood, { legs: 'block' });
    cushion(k, w, d, sh, c); arms(k, w, d, sh, wood, { panel: true });
    k.tf(0, sh, -d / 2 + 0.04, 0, () => {
      const bh = 1.75, out = opening(w - 0.06, bh, 'rise', 0.55, 8);
      k.m(wood); k.slab(out, -0.03, 0.01, { back: true });
      for (const s of [-1, 1]) { k.rb(s * (w / 2 - 0.03), 0.65, 0, 0.07, 1.3, 0.07, 0.012); pinnacle(k, s * (w / 2 - 0.03), 1.3, 0, 0.07, 0.45, { crockets: false }); }
      k.archMould(offset2(out, -0.05), PROF.roll(0.35), 0.01);
      k.tf(0, 0.95, 0, 0, () => tracery(k, w - 0.18, 0.72, { lights: 2, rise: 0.42, bar: 0.03, depth: 0.035, z: 0.01, n: 5 }));
      k.turn(0, bh - 0.02, 0, 0.04, 0.22, TURN.finial, 8);
      k.tf(0, 0.08, 0.01, 0, () => tufted(k, w - 0.2, 0.82, 0.05, c));
    });
    return sh + 0.07;
  },
  // wingback leather
  (k, c) => {
    const w = 0.74, d = 0.64, wood = 'walnut', sh = chairBase(k, w, d, wood, { legs: 'claw' });
    const L = 'leather';
    cushion(k, w - 0.1, d, sh, c, L);
    k.m(L, c);
    k.tf(0, sh, -d / 2 + 0.07, [-0.1, 0, 0], () => {
      k.soft(0, 0.62, 0, w - 0.06, 1.25, 0.14, 0.06, 0.03);
      k.tf(0, 0.1, 0.07, 0, () => tufted(k, w - 0.22, 1.0, 0.05, c, L));
      k.m(L, c); k.tf(0, 1.22, 0, 0, () => k.ell(0, 0, 0, w / 2 - 0.06, 0.16, 0.07, 14));
      k.m('brass'); for (let i = 0; i < 12; i++) for (const s of [-1, 1]) k.ball(s * (w / 2 - 0.07), 0.35 + i * 0.075, 0.075, 0.009, 1, 4);
    });
    for (const s of [-1, 1]) {
      k.m(L, c);
      k.soft(s * (w / 2 - 0.07), sh + 0.12, 0.02, 0.13, 0.26, d - 0.06, 0.05, 0.01, { sub: 2 });
      k.tf(s * (w / 2 - 0.06), sh + 0.26, 0.03, [PI / 2, 0, 0], () => k.rcyl(0, -d / 2 + 0.06, 0, 0.075, d - 0.1, 0.03, 12, true));
      k.tf(s * (w / 2 - 0.08), sh + 0.7, -d / 2 + 0.2, [0, s * 0.2, 0], () => k.soft(0, 0, 0, 0.1, 0.8, 0.36, 0.045, 0.015, { sub: 2 }));
    }
    return sh + 0.07;
  },
  // barley-twist with carved crest
  (k, c) => {
    const w = 0.62, d = 0.56, wood = 'mahogany', sh = chairBase(k, w, d, wood, { legs: 'twist' });
    cushion(k, w, d, sh, c, 'brocade'); arms(k, w, d, sh, wood);
    k.tf(0, sh, -d / 2 + 0.04, [-0.08, 0, 0], () => {
      k.m(wood);
      for (const s of [-1, 1]) { twist(k, s * (w / 2 - 0.04), 0, 0, 0.03, 1.35); k.turn(s * (w / 2 - 0.04), 1.35, 0, 0.04, 0.2, TURN.finial, 8); }
      k.rb(0, 0.15, 0, w - 0.08, 0.06, 0.04, 0.01); k.rb(0, 1.25, 0, w - 0.08, 0.07, 0.04, 0.01);
      const cr = spline([[-w / 2, 1.27], [-0.2, 1.4], [-0.08, 1.42], [0, 1.55], [0.08, 1.42], [0.2, 1.4], [w / 2, 1.27]], 3);
      k.m('carved_wood'); k.slab(cr, -0.025, 0.025, { back: true, bevel: 0.01 });
      k.m('gilt'); k.ball(0, 1.38, 0.03, 0.05, 1, 8);
      k.m(wood); k.rb(0, 0.7, -0.01, w - 0.2, 1.04, 0.03, 0.01);
      k.m('brocade', c); k.soft(0, 0.7, 0.015, w - 0.24, 0.98, 0.05, 0.02, 0.015, { sub: 3 });
    });
    return sh + 0.07;
  },
  // round-arched ebony with silver moon
  (k, c) => {
    const w = 0.64, d = 0.56, wood = 'ebony', sh = chairBase(k, w, d, wood);
    cushion(k, w, d, sh, c); arms(k, w, d, sh, wood);
    k.tf(0, sh, -d / 2 + 0.04, [-0.05, 0, 0], () => {
      const bh = 1.6, out = opening(w, bh, 'round', 0, 10);
      k.m(wood); k.slab(out, -0.03, 0.02, { back: true, bevel: 0.012 });
      const inner = shiftP(opening(w - 0.16, bh - 0.14, 'round', 0, 10), 0, 0.06);
      k.m('velvet', c); k.slab(inner, 0.02, 0.05, { bevel: 0.02 });
      k.m('silver'); k.archMould(inner, PROF.roll(0.2), 0.03);
      const cy = bh - 0.36, moon = [...arc2(0, cy, 0.13, 0.6, TAU - 0.6, 14), ...arc2(0.07, cy, 0.1, TAU - 1.0, 1.0, 10)];
      k.slab(moon, 0.05, 0.065);
      for (let i = 0; i < 7; i++) k.ball(Math.sin(i * 2.4) * 0.16, 0.5 + i * 0.09, 0.055, 0.012, 1, 5);
      k.m(wood); k.turn(0, bh - 0.02, 0, 0.05, 0.25, TURN.finial, 8);
    });
    return sh + 0.07;
  },
  // ogee-topped with fan splat
  (k, c) => {
    const w = 0.64, d = 0.56, wood = 'walnut', sh = chairBase(k, w, d, wood);
    cushion(k, w, d, sh, c, 'silk'); arms(k, w, d, sh, wood, { panel: true });
    k.tf(0, sh, -d / 2 + 0.04, 0, () => {
      k.m(wood);
      const bh = 1.7, out = opening(w - 0.05, bh, 'ogee', 0.6, 10);
      k.mould(out, PROF.rect(0.06, 0.06, 0.3), 0, { closed: true, inside: [0, 0] });
      for (let i = -3; i <= 3; i++) k.pipe(qbez([i * 0.02, 0.1, 0], [i * 0.06, 0.7, 0], [i * 0.085, 1.12 + (3 - Math.abs(i)) * 0.1, 0], 6), 0.014, 5);
      k.tbar(circleCW(0, 1.25, 0.1, 16), 0.025, 0.04, -0.02, { loop: true });
      k.turn(0, bh, 0, 0.035, 0.2, TURN.finial, 8);
      k.m('silk', c); k.soft(0, 0.42, 0.03, w - 0.18, 0.6, 0.06, 0.03, 0.02, { sub: 3 });
    });
    return sh + 0.07;
  },
  // tudor panel back
  (k, c) => {
    const w = 0.7, d = 0.58, wood = 'oak', sh = chairBase(k, w, d, wood, { legs: 'block' });
    cushion(k, w, d, sh, c, 'leather');
    k.m(wood);
    for (const s of [-1, 1]) { k.rb(s * (w / 2 - 0.03), sh + 0.13, 0, 0.04, 0.26, d - 0.06, 0.01); k.rb(s * (w / 2 - 0.03), sh + 0.28, 0.02, 0.08, 0.05, d + 0.02, 0.015); }
    k.tf(0, sh, -d / 2 + 0.04, 0, () => {
      k.m(wood); k.rb(0, 0.7, 0, w, 1.4, 0.05, 0.01);
      k.m('panel'); k.rectXY(-w / 2 + 0.05, 0.1, w / 2 - 0.05, 1.0, 0.027);
      k.m('carved_wood'); k.rb(0, 1.2, 0.03, w - 0.12, 0.28, 0.03, 0.01);
      k.m(wood); k.rb(0, 1.43, 0.03, w + 0.1, 0.08, 0.14, 0.015);
      for (let i = -3; i <= 3; i++) k.rb(i * 0.11, 1.51, 0.06, 0.06, 0.08, 0.06, 0.01);
      for (const s of [-1, 1]) k.turn(s * (w / 2), 1.46, 0.03, 0.04, 0.25, TURN.finial, 8);
      k.tf(0, 0.1, 0.03, 0, () => tufted(k, w - 0.2, 0.85, 0.05, c, 'leather'));
    });
    return sh + 0.07;
  },
  // slender elven-ish with star
  (k, c) => {
    const w = 0.6, d = 0.54, wood = 'honey', sh = chairBase(k, w, d, wood);
    cushion(k, w, d, sh, c, 'brocade'); arms(k, w, d, sh, wood);
    k.tf(0, sh, -d / 2 + 0.04, [-0.07, 0, 0], () => {
      const out = spline([[-0.26, 0], [-0.3, 0.6], [-0.22, 1.1], [-0.26, 1.35], [0, 1.85], [0.26, 1.35], [0.22, 1.1], [0.3, 0.6], [0.26, 0]], 4);
      k.m(wood); k.slab(out, -0.025, 0.02, { back: true, bevel: 0.01 });
      k.m('brocade', c); k.slab(out.map(([x, y]) => [x * 0.75, 0.08 + y * 0.68]), 0.02, 0.05, { bevel: 0.015 });
      k.m('brass'); const st = []; for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU, r = i % 2 ? 0.04 : 0.12; st.push([Math.cos(a) * r, 1.5 + Math.sin(a) * r]); }
      k.slab(st, 0.02, 0.04);
      k.ball(0, 1.88, 0, 0.04, 1, 8);
    });
    return sh + 0.07;
  },
  // plush scalloped armchair
  (k, c) => {
    const w = 0.78, d = 0.66, wood = 'gilt', sh = chairBase(k, w, d, wood, { legs: 'claw' });
    cushion(k, w - 0.12, d, sh, c);
    k.m('velvet', c);
    k.tf(0, sh, -d / 2 + 0.08, [-0.1, 0, 0], () => {
      k.surf(28, 8, (u, v) => { const a = (u - 0.5) * 2.2, top = 1.25 - 0.35 * Math.abs(u - 0.5) * 2; const r = 0.36 + 0.025 * Math.cos(u * 7 * TAU); return [Math.sin(a) * r * 1.1, v * top * (v > 0.99 ? 1 : 1), 0.3 - Math.cos(a) * r]; }, { face: [0, 0, 1], uv: [1, 1.2], pen: (u) => k.occ(0.65 + 0.35 * (0.5 - 0.5 * Math.cos(u * 7 * TAU))) });
      k.surf(14, 4, (u, v) => { const a = (u - 0.5) * 2.2, top = 1.25 - 0.35 * Math.abs(u - 0.5) * 2, r = 0.44; return [Math.sin(a) * r * 1.1, v * top, 0.3 - Math.cos(a) * r]; }, { face: [0, 0, -1] });
      const rim = []; for (let i = 0; i <= 20; i++) { const u = i / 20, a = (u - 0.5) * 2.2; rim.push([Math.sin(a) * 0.44, 1.25 - 0.35 * Math.abs(u - 0.5) * 2, 0.3 - Math.cos(a) * 0.4]); }
      k.m(wood); k.pipe(rim, 0.045, 6);
      for (const e of [rim[0], rim[20]]) k.pipe([[e[0], 0, e[2]], e], 0.045, 6);
    });
    k.m('velvet', c);
    for (const s of [-1, 1]) k.tf(s * (w / 2 - 0.08), sh + 0.14, 0.05, 0, () => k.soft(0, 0, 0, 0.16, 0.3, d - 0.12, 0.07, 0.02, { sub: 2 }));
    return sh + 0.07;
  },
];
/** Oversized rustic chair for the gamekeeper. */
function giantChair(k) {
  const w = 1.15, d = 0.85, sh = 0.56;
  k.m('oak_old');
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) { k.m('bark'); k.cyl(sx * (w / 2 - 0.08), 0, sz * (d / 2 - 0.08), 0.08, 0.07, sz < 0 ? 1.9 : sh + 0.35, 9); }
  k.m('oak_old'); k.rb(0, sh - 0.05, 0, w, 0.1, d, 0.02);
  for (const s of [-1, 1]) k.rb(s * (w / 2 - 0.08), sh + 0.36, 0, 0.14, 0.08, d, 0.03);
  for (let i = -2; i <= 2; i++) k.rb(i * 0.19, sh + 0.65, -d / 2 + 0.08, 0.17, 1.2 + (2 - Math.abs(i)) * 0.08, 0.06, 0.015);
  k.m('bark'); k.rod([-w / 2, sh + 1.1, -d / 2 + 0.03], [w / 2, sh + 1.1, -d / 2 + 0.03], 0.06, 8);
  k.m('fur', [0.6, 0.5, 0.4]); k.soft(0, sh + 0.04, 0.03, w - 0.2, 0.1, d - 0.15, 0.04, 0.02, { sub: 3 });
  k.soft(0, sh + 0.6, -d / 2 + 0.15, w - 0.3, 0.8, 0.08, 0.04, 0.03, { sub: 3 });
  return sh + 0.08;
}

// ---------------------------------------------------------------- build
export function buildFurniture(room, W, lay) {
  defineFurnMats(W.mats);
  const R = rng('hall-furn'), f = room.f, k = room.k;
  const seats = [], out = { seats, staff: null, interact: [] };
  const cache = new Map();
  const tpl = (n, fn) => { let t = cache.get(n); if (!t) { t = new Kit(4096); t.R = rng(n); fn(t); cache.set(n, t); } return t; };

  // ---- house tables ----
  const SEG = 8, GAP = 0.12;
  lay.tables.forEach((t, ti) => {
    const L = t.z1 - t.z0, sl = (L - GAP * (SEG - 1)) / SEG;
    const metal = ti % 2 ? 'silver' : 'gold';
    for (let i = 0; i < SEG; i++) {
      const zc = t.z0 + sl / 2 + i * (sl + GAP), v = (i + ti) % 3;
      f.put(tpl('tab' + v, (q) => refectory(q, sl, 'tab' + v)), t.x, 0, zc, (i % 2) * PI);
      for (const s of [-1, 1]) {
        const bl = sl / 2 - 0.12;
        for (const h of [-1, 1]) {
          const bz = zc + h * (sl / 4), bx = t.x + s * (BENCH_X + R.range(-0.02, 0.03));
          f.put(tpl('ben' + ((i + h + 2) % 2), (q) => formBench(q, bl, 'b' + h)), bx, 0, bz, R.range(-0.008, 0.008));
          const n = 4;
          for (let j = 0; j < n; j++) {
            const z = bz + (j - (n - 1) / 2) * (bl / n) + R.range(-0.04, 0.04), yaw = s > 0 ? -PI / 2 : PI / 2;
            room.seat(bx, 0, z, yaw, 'bench', BENCH_H, t.house);
            seats.push({ x: bx, y: TABLE_H, z, yaw, reach: Math.abs(bx - t.x) - TABLE_W / 2 + 0.2, metal: R() < 0.85 ? metal : metal === 'gold' ? 'silver' : 'gold', interactive: j === 1 && h < 0 && i % 2 === (s > 0 ? 0 : 1) });
          }
        }
        room.col(t.x + s * BENCH_X, 0, zc, 0.34, BENCH_H, sl - 0.2);
      }
      room.col(t.x, 0, zc, TABLE_W, TABLE_H, sl);
    }
  });

  // ---- dais ----
  const D = DAIS, dz = (D.z0 + D.z1) / 2, dd = D.z1 - D.z0, rise = D.h / D.steps;
  k.m('h_dais');
  k.gridXZ(-D.x, D.z0 - 0.01, D.x, D.z1, D.h + 0.001, 12, 4, (x, z) => k.occ(lerp(1, 0.8, smoothstep(D.z1 - 1.5, D.z1, z))));
  k.pen();
  k.m('h_trim', 0.72);
  // front steps across the full width
  for (let i = 0; i < D.steps; i++) {
    const y1 = D.h - i * rise, zf = D.z0 - i * D.tread;
    k.rb(0, y1 / 2, zf + D.tread / 2, D.x * 2, y1, D.tread + 0.02, 0.025, 1, i ? 'yZ' : 'yZY');
  }
  // body sides and back
  k.m('h_stone');
  for (const s of [-1, 1]) k.rectZY(D.z0, 0, D.z1, D.h, s * D.x, s);
  k.rectXY(-D.x, 0, D.x, D.h, D.z1, 1);
  k.m('h_trim');
  for (const s of [-1, 1]) {
    k.rb(s * D.x, D.h - 0.05, dz, 0.12, 0.1, dd, 0.03);
    k.rb(s * D.x, 0.08, dz, 0.14, 0.16, dd, 0.03);
    // cheek blocks at the ends of the steps
    const run = (D.steps - 1) * D.tread;
    k.rb(s * (D.x + 0.3), D.h / 2 + 0.1, D.z0 - run / 2 + 0.1, 0.6, D.h + 0.2, run + 0.5, 0.04);
    k.rb(s * (D.x + 0.3), D.h + 0.24, D.z0 - run / 2 + 0.1, 0.72, 0.1, run + 0.62, 0.03);
    room.col(s * (D.x + 0.3), 0, D.z0 - run / 2 + 0.1, 0.6, D.h + 0.3, run + 0.5);
  }
  k.rb(0, D.h - 0.05, D.z1, D.x * 2, 0.1, 0.12, 0.03);
  room.col(0, 0, dz, D.x * 2, D.h, dd);
  const run = (D.steps - 1) * D.tread;
  room.colliders.push(room.ctx.collision.addRamp(room.W(0, 0, D.z0 - run - D.tread), room.W(0, D.h, D.z0), D.x * 2, { tag: 'halls:' + room.id }));
  // carpet runner up the centre steps and across the dais front
  f.m('art_runner', 0.8);
  const rw = 1.6;
  const strip = (za, ya, zb, yb, v0) => {
    const l = Math.hypot(zb - za, yb - ya), n = v3.norm([0, zb - za, -(yb - ya)]);
    f.face([-rw, ya, za], [rw, ya, za], [rw, yb, zb], [-rw, yb, zb], n, [[0, v0], [1, v0], [1, v0 + l / 3.2], [0, v0 + l / 3.2]]);
    return v0 + l / 3.2;
  };
  let v = strip(D.z0 - run - 3.2, 0.012, D.z0 - run - 0.012, 0.012, 0);
  for (let i = D.steps - 1; i >= 0; i--) {
    const y1 = D.h - i * rise, zf = D.z0 - i * D.tread - 0.022;
    v = strip(zf, y1 - rise + 0.012, zf, y1 + 0.012, v);
    v = strip(zf, y1 + 0.012, i ? zf + D.tread : D.z0 + 1.6, y1 + 0.012, v);
  }
  // long carpet under the high table
  f.m('art_runner', 0.7);
  f.face([-10.8, D.h + 0.01, HIGH.z - 1.6], [10.8, D.h + 0.01, HIGH.z - 1.6], [10.8, D.h + 0.01, HIGH.z + 2.0], [-10.8, D.h + 0.01, HIGH.z + 2.0], [0, 1, 0], [[0, 0], [0, 6], [1, 6], [1, 0]]);

  // ---- high table ----
  const ty = D.h + HIGH.h;
  f.tf(0, D.h, HIGH.z, PI, () => { // +z faces the hall
    const hw = HIGH.hw, d = HIGH.d, h = HIGH.h;
    f.m('h_table', 0.9); f.rb(0, h - 0.04, 0, hw * 2, 0.08, d, 0.02, 2);
    f.m('oak_dark');
    f.rb(0, h - 0.13, d / 2 - 0.12, hw * 2 - 0.2, 0.12, 0.06, 0.015);
    f.rb(0, h - 0.13, -d / 2 + 0.12, hw * 2 - 0.2, 0.1, 0.05, 0.015);
    // carved front screen
    f.m('panel_dark'); f.rb(0, 0.36, d / 2 - 0.14, hw * 2 - 0.3, 0.6, 0.05, 0.01);
    f.m('oak_dark');
    f.tf(0, 0, d / 2 - 0.115, 0, () => blindArcade(f, -hw + 0.3, hw - 0.3, 0.12, 0.48, { pitch: 0.42, depth: 0.03, cusp: false, n: 4 }));
    for (let x = -hw + 0.15; x <= hw; x += (hw * 2 - 0.3) / 8) {
      f.rb(x, 0.36, d / 2 - 0.12, 0.14, 0.72, 0.14, 0.02);
      f.turn(x, 0, -d / 2 + 0.14, 0.07, h - 0.08, TURN.baluster, 10);
      f.rb(x, 0.05, 0, 0.14, 0.1, d - 0.1, 0.02);
    }
    for (const s of [-1, 1]) f.rb(s * (hw - 0.15), 0.36, 0, 0.05, 0.6, d - 0.3, 0.01);
    // cloth of gold-edged crimson over the front
    f.m('velvet', T('#5e1016'));
    f.surf(160, 4, (u, vv) => { const x = lerp(-hw - 0.01, hw + 0.01, u); return [x, h - vv * 0.34 - 0.06 * Math.abs(Math.sin(u * PI * 16)) * vv, d / 2 + 0.015 + (0.012 + 0.012 * Math.sin(u * 400)) * vv]; }, { face: [0, 0, 1], uv: [hw * 2, 0.4], pen: (u) => f.occ(0.75 + 0.25 * Math.sin(u * 400)) });
    f.rectXZ(-hw, -d / 2 + 0.02, hw, d / 2 + 0.015, h + 0.004);
    f.m('cloth', T('#b08a40'));
    f.surf(160, 1, (u, vv) => { const x = lerp(-hw - 0.01, hw + 0.01, u), yb = h - 0.34 - 0.06 * Math.abs(Math.sin(u * PI * 16)); return [x, yb + vv * 0.04, d / 2 + 0.02 + 0.012 + 0.012 * Math.sin(u * 400)]; }, { face: [0, 0, 1], uv: [hw * 2, 0.05] });
    for (let i = 0; i <= 16; i++) { const x = lerp(-hw, hw, i / 16); f.turn(x, h - 0.5, d / 2 + 0.04, 0.025, 0.16, [[1, 0], [0.5, 0.6], [0.8, 0.75], [0.3, 1]], 6); }
    for (const s of [-1, 1]) f.rectZY(-d / 2 + 0.02, h - 0.3, d / 2 + 0.015, h, s * (hw + 0.012), s);
  });
  room.col(0, D.h, HIGH.z, HIGH.hw * 2, HIGH.h, HIGH.d);

  // ---- staff chairs: headmaster first, then alternating outward ----
  const cols = ['#6a1420', '#1e3a2a', '#1e2a50', '#6a4a18', '#3e1e44', '#5a2a18', '#24403e', '#4a1a1a'].map(T);
  const staffSeats = [];
  const place = (x, fn, key, extra, yaw = PI) => {
    let hgt = 0.5;
    const t = tpl(key, (q) => { q.seatH = fn(q); });
    hgt = t.seatH;
    f.put(t, x, D.h, HIGH.seat, yaw);
    room.seat(x, D.h, HIGH.seat, PI, 'chair', hgt, null, { staff: true, ...extra });
    staffSeats.push({ x, y: ty + 0.004, z: HIGH.seat, yaw: PI, reach: HIGH.seat - HIGH.z - HIGH.d / 2 + 0.24, metal: 'gold', interactive: staffSeats.length < 5 });
  };
  place(0, throne, 'throne', { role: 'headmaster', headmaster: true });
  const per = 9;
  for (let i = 1; i <= per; i++) for (const s of [1, -1]) {
    const idx = (i - 1) * 2 + (s > 0 ? 0 : 1);
    if (i === per && s > 0) { place(s * (0.25 + i * 1.06 + 0.1), giantChair, 'giant', { role: 'gamekeeper' }); continue; }
    const ci = (i * 3 + (s > 0 ? 0 : 5)) % CHAIRS.length, cc = (idx * 3 + 1) % cols.length;
    place(s * (0.25 + i * 1.06), (q) => CHAIRS[ci](q, cols[cc]), `ch${ci}_${cc}`, {}, PI + R.range(-0.06, 0.06));
  }
  for (const s of [-1, 1]) room.col(s * 5.6, D.h, HIGH.seat + 0.25, 9.4, 1.4, 0.3);
  room.col(0, D.h, HIGH.seat + 0.3, 1.1, 2.4, 0.3);
  seats.push(...staffSeats);

  // candelabra on the high table
  const cand = [-8.2, -4.6, -1.9, 1.9, 4.6, 8.2];
  for (const x of cand) room.candles(f, x, ty, HIGH.z - 0.3, 0.3, (q) => P.candelabra(q, 0, 0, 0, { h: 0.55, arms: 5, mat: 'gold', span: 0.2 }), { light: Math.abs(x) < 5 && Math.abs(x) > 3 ? 5 : 0, r: 7 });
  out.staff = { hw: HIGH.hw, y: ty + 0.004, z: HIGH.z - 0.3, skip: (x) => Math.abs(x) > 9.5 || cand.some((c) => Math.abs(c - x) < 0.5) };
  return out;
}
