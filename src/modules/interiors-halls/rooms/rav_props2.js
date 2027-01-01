// Further furnishings for the Ravenclaw common room: embroidered hangings, desks, stands and dressing.
import { PI, TAU } from '../kit.js';
import * as P from '../props.js';
import { grid, star3 } from './rav_geo.js';
import { C } from './rav_mats.js';
import { withArt } from './rav_art.js';
import { books, swag, tassel, silkDrop, rodFor } from './rav_props.js';

const T = P.tint, WOOD = 'rav_wood', BR = 'rav_bronze';

/** Embroidered silk hanging with gentle folds and a fringed hem. Origin top centre. kind 0 eagle, 1 heavens. */
export function hanging(k, art, w, h, kind = 0, o = {}) {
  const seed = o.seed ?? k.R() * 10, nf = o.folds || 5, amp = o.amp ?? 0.05;
  const hem = o.hem || ((u) => 0.12 * Math.abs(u - 0.5) * 2);
  const F = (u, v, q) => {
    const ph = u * nf * TAU + seed + v * 0.8, f = Math.sin(ph) * 0.75 + Math.sin(ph * 2.1 + 1) * 0.25;
    q.x = (u - 0.5) * w * (1 + 0.03 * v); q.y = -v * (h - hem(u));
    q.z = f * amp * (0.35 + 0.9 * v);
    q.ao = 0.7 + 0.3 * (0.5 + 0.5 * f); q.c = 0.7 + 0.3 * (0.5 + 0.5 * f);
    q.sway = (o.sway ?? 0.35) * v * v;
    return q;
  };
  const nu = nf * 6, nv = 10;
  const drawn = withArt(art, k, (a) => {
    a.m(art.mat('silk'));
    grid(a, nu, nv, (u, v, q) => { F(u, v, q); q.s = kind * 0.5 + 0.003 + u * 0.494; q.t = 0.997 - v * 0.994; }, { face: [0, 0, 1], raw: true, both: !!o.both });
  });
  if (!drawn) { k.m(kind ? 'rav_silk' : 'rav_banner'); grid(k, nu, nv, (u, v, q) => { F(u, v, q); if (kind) { q.s = u * w; q.t = -v * h; } else { q.s = u; q.t = 1 - v; } }, { face: [0, 0, 1], raw: !kind, both: !!o.both }); }
  // fringe
  const q = {};
  k.m('rav_silk_p', T(C.bronze));
  grid(k, nu * 2, 1, (u, v, p, i) => { F(u, 1, q); p.x = q.x; p.y = q.y - v * (0.09 + (i % 2) * 0.02); p.z = q.z; p.c = i % 2 ? 0.75 : 1; p.ao = 0.9; p.sway = q.sway; }, { face: [0, 0, 1], both: !!o.both });
  for (const u of [0, 0.5, 1]) { F(u, 1, q); tassel(k, q.x, q.y - 0.05, q.z, 1.1); }
}

/** Full dressing for the wall above a bookcase: embroidered panel, flanking silk tails and a swag. */
export function pierHanging(k, art, i, h = 3.2) {
  const z = 0.3, w = 1.45;
  rodFor(k, 2.3, 0, z, z);
  const kind = i % 2;
  for (const s of [-1, 1]) k.tf(s * 0.95, 0, z - 0.04, 0, () => silkDrop(k, 0.44, h + 0.35, { mat: 'rav_silk_s', border: 0.16, folds: 3, amp: 0.05, seed: i * 7 + s, both: false, hem: (u) => 0.55 * (s > 0 ? 1 - u : u) }));
  k.tf(0, -0.02, z, 0, () => hanging(k, art, w, h, kind, { seed: i }));
  k.tf(0, 0.03, z + 0.12, 0, () => swag(k, 2.25, 0.6, { mat: kind ? 'rav_silk_b' : 'rav_silk', trim: kind ? C.blue : C.bronzePale, folds: 4, seed: i * 3 }));
  for (const s of [-1, 1]) {
    k.m(BR); k.ball(s * 1.1, -0.04, z + 0.16, 0.06, 1, 8);
    // jabot tail
    k.tf(s * 1.08, -0.02, z + 0.14, 0, () => silkDrop(k, 0.3, 1.25, { mat: kind ? 'rav_silk_b' : 'rav_silk', bmat: 'rav_silk_p', btint: T(kind ? C.blue : C.bronzePale), border: 0.12, foot: 0.1, folds: 3, amp: 0.04, seed: i + s * 5, both: false, nv: 5, hem: (u) => 0.45 * (s > 0 ? 1 - u : u) }));
    tassel(k, s * 1.1, -0.1, z + 0.2, 1.4);
  }
}

/** Floor-length pair of tied-back silk drapes framing a pier. Origin on the floor at the wall. */
export function grandDrape(k, art, i, top = 7.0) {
  const z = 0.42, w = 2.3;
  rodFor(k, w + 0.2, top, z, z);
  // backdrop
  k.tf(0, top - 0.05, 0.14, 0, () => silkDrop(k, 1.9, top - 0.1, { mat: 'rav_silk_s', border: 0, folds: 7, amp: 0.035, seed: i * 3, both: false, sway: 0.1 }));
  k.tf(0, top - 1.7, 0.24, 0, () => {
    hanging(k, art, 1.1, 2.2, i % 2, { seed: i + 2, sway: 0.1, amp: 0.02, hem: () => 0 });
    k.m(BR); k.rod([-0.62, 0.01, 0], [0.62, 0.01, 0], 0.018, 6);
    for (const s of [-1, 1]) { k.ball(s * 0.63, 0.01, 0, 0.035, 1, 6); k.rod([s * 0.45, 0.01, 0], [0, 0.6, -0.02], 0.008, 4); }
    k.tf(0, 0.6, -0.03, 0, () => star3(k, 8, 0.1, 0.04, 0.45));
  });
  for (const s of [-1, 1]) k.tf(s * 0.62, top, z, 0, () => silkDrop(k, 1.0, top - 0.03, { mat: 'rav_silk', bmat: 'rav_silk_b', border: 0.1, foot: 0.3, folds: 6, amp: 0.06, seed: i * 11 + s, tie: { v: 0.62, side: s, g: 0.32, pull: 1.0, pow: 0.6 }, sway: 0.25, nv: 20 }));
  for (const s of [-1, 1]) k.tf(s * w / 4, top + 0.03, z + 0.14, 0, () => swag(k, w / 2, 0.8, { mat: 'rav_silk_b', trim: C.blue, folds: 4, seed: i + s }));
  for (const s of [-1, 0, 1]) { k.m(BR); k.ball(s * w / 2, top - 0.05, z + 0.22, 0.07, 1, 8); tassel(k, s * w / 2, top - 0.1, z + 0.22, 1.7); }
}

/** Cheap stack of books for floor piles. */
export function pile(k, x, y, z, n = 6, s = 1.3) {
  const R = k.R; let yy = y; const cols = ['#22305a', '#5a3a20', '#6a2a1c', '#2a4a3a', '#7a5a28', '#34467a', '#4a3020'];
  const r0 = R() * 3;
  for (let i = 0; i < n; i++) {
    const sc = s * R.range(0.85, 1.15) * (1 - i * 0.02), t = R.range(0.035, 0.06) * s, w = 0.17 * sc, d = 0.24 * sc;
    k.tf(x + R.range(-0.02, 0.02), yy, z + R.range(-0.02, 0.02), r0 + R.range(-0.35, 0.35), () => {
      k.m('leather', T(R.pick(cols)));
      k.bx(0, t / 2, 0, w, t, d, 'yX');
      k.m('pages', 0.8); k.rectZY(-d / 2 + 0.006, 0.005, d / 2 - 0.006, t - 0.005, w / 2 - 0.004, 1);
      k.m('gold_old'); k.rectZY(-d * 0.3, 0.004, -d * 0.26, t - 0.004, -w / 2 - 0.001, -1); k.rectZY(d * 0.26, 0.004, d * 0.3, t - 0.004, -w / 2 - 0.001, -1);
    });
    yy += t;
  }
  return yy;
}
export function pileCluster(k) {
  const R = k.R;
  pile(k, 0, 0, 0, R.int(7, 11));
  pile(k, 0.34, 0, 0.08, R.int(4, 7), 1.2);
  const y = pile(k, 0.12, 0, 0.36, R.int(2, 4), 1.2);
  P.openBook(k, 0.12, y, 0.36, { rot: R() * 3 });
  k.mark('cyl', 0.12, 0, 0.12, { r: 0.35, h: 0.6 });
}

/** Writing desk with a raised gallery of pigeonholes. Sitter at +z. */
export function writingDesk(k, w = 1.5) {
  const d = 0.72, h = 0.77;
  k.m(WOOD); k.jitterUV();
  k.rb(0, h - 0.02, 0, w, 0.04, d, 0.012);
  for (const s of [-1, 1]) {
    const x = s * (w / 2 - 0.24);
    k.blk(x, 0.06, 0, 0.42, h - 0.1, d - 0.08, 0.01);
    k.blk(x, 0, 0, 0.44, 0.07, d - 0.06, 0.01);
    for (let i = 0; i < 3; i++) { const y = 0.19 + i * 0.21; k.m(WOOD); k.rb(x, y, d / 2 - 0.035, 0.36, 0.18, 0.02, 0.006); k.m(BR); k.ball(x, y, d / 2 - 0.015, 0.015, 1, 6); }
    k.m(WOOD);
  }
  k.rb(0, 0.45, -d / 2 + 0.06, w - 0.9, 0.5, 0.03, 0.005);
  // gallery
  k.rb(0, h + 0.16, -d / 2 + 0.02, w - 0.04, 0.32, 0.03, 0.006);
  k.rb(0, h + 0.33, -d / 2 + 0.12, w, 0.03, 0.24, 0.008);
  for (let i = 0; i <= 5; i++) k.bx(-w / 2 + 0.03 + (i * (w - 0.06)) / 5, h + 0.16, -d / 2 + 0.12, 0.02, 0.32, 0.2, 'yY');
  k.bx(0, h + 0.16, -d / 2 + 0.12, w - 0.06, 0.015, 0.2);
  k.m('rav_leather'); k.bx(0, h + 0.001, 0.1, w * 0.6, 0.004, 0.42, 'y');
  k.m(BR); k.rod([-w / 2 + 0.02, h + 0.4, -d / 2 + 0.03], [w / 2 - 0.02, h + 0.4, -d / 2 + 0.03], 0.006, 4);
  for (let i = 0; i <= 6; i++) k.rod([-w / 2 + 0.02 + (i * (w - 0.04)) / 6, h + 0.34, -d / 2 + 0.03], [-w / 2 + 0.02 + (i * (w - 0.04)) / 6, h + 0.4, -d / 2 + 0.03], 0.005, 4);
  const R = k.R, cw = (w - 0.06) / 5;
  for (let i = 0; i < 5; i++) for (let j = 0; j < 2; j++) {
    const x = -w / 2 + 0.03 + cw * (i + 0.5), y = h + j * 0.168 + 0.005, r = R();
    if (r < 0.4) books(k, x - cw / 2 + 0.015, x + cw / 2 - 0.015, y, -d / 2 + 0.2, { h: 0.14, d: 0.14, gaps: 0 });
    else if (r < 0.75) for (let m = 0; m < 3; m++) k.tf(x + [-0.03, 0.03, 0][m], y + 0.028 + (m === 2 ? 0.048 : 0), -d / 2 + 0.13, [PI / 2, 0, 0], () => { k.m('paper', 0.9); k.cyl(0, -0.09, 0, 0.026, 0.026, 0.18, 7, 1); });
  }
  k.uvOff = [0, 0];
  k.mark('col', 0, 0, 0, { sx: w, sy: h, sz: d });
  return h + 0.003;
}

/** Easel carrying a star chart. */
export function easel(k, o = {}) {
  k.m('rav_wood_lt');
  const top = [0, 2.0, -0.12];
  for (const s of [-1, 1]) k.bar([s * 0.45, 0, 0.2], [s * 0.06, 2.0, -0.12], 0.04, 0.03);
  k.bar([0, 0, -0.6], top, 0.035, 0.03);
  k.bar([-0.3, 0.6, 0.1], [0.3, 0.6, 0.1], 0.03, 0.03);
  k.rb(0, 0.85, 0.12, 1.0, 0.04, 0.12, 0.008);
  k.tf(0, 1.37, 0.06, [-0.16, 0, 0], () => {
    k.m(WOOD); k.rb(0, 0, 0, 1.0, 1.0, 0.03, 0.008);
    k.m(o.mat || 'art_chart');
    const a = k.vertex(-0.46, -0.46, 0.017, 0, 0, 1, 0, 0); k.vertex(0.46, -0.46, 0.017, 0, 0, 1, 1, 0); k.vertex(0.46, 0.46, 0.017, 0, 0, 1, 1, 1); k.vertex(-0.46, 0.46, 0.017, 0, 0, 1, 0, 1); k.q(a, a + 1, a + 2, a + 3);
  });
  k.mark('cyl', 0, 0, -0.1, { r: 0.45, h: 1.8 });
}

/** Basket of rolled charts. */
export function scrollBasket(k) {
  const R = k.R;
  k.m('wicker', 0.8); k.lathe2(0, 0, 0, [[0.16, 0], [0.2, 0.1], [0.22, 0.45], [0.2, 0.45], [0.18, 0.1]], { seg: 14 });
  k.torus(0, 0.45, 0, 0.215, 0.015, 14, 4);
  for (let i = 0; i < 9; i++) {
    const a = i * 2.4, r = 0.04 + (i / 9) * 0.11, L = R.range(0.6, 0.95);
    k.along([Math.cos(a) * r * 0.6, 0.1, Math.sin(a) * r * 0.6], [Math.cos(a) * r * 1.2, 1, Math.sin(a) * r * 1.2], () => {
      k.m('paper', R.range(0.75, 1)); k.cyl(0, 0, 0, 0.03, 0.03, L, 7, 1);
      k.m('cloth', T(i % 2 ? C.blue : C.bronze)); k.cyl(0, L * 0.7, 0, 0.032, 0.032, 0.02, 7, 0);
    });
  }
  k.mark('cyl', 0, 0, 0, { r: 0.24, h: 0.9 });
}

/** Marble pedestal; returns top height. */
export function pedestal(k, h = 1.1, r = 0.2) {
  k.m('rav_marble2');
  k.blk(0, 0, 0, r * 2.6, 0.12, r * 2.6, 0.015);
  k.lathe2(0, 0.12, 0, [[r * 1.2, 0], [r * 1.2, 0.05], [r, 0.12]], { seg: 16 });
  k.m('rav_lapis');
  k.lathe2(0, 0.24, 0, [[r * 0.85, 0], [r * 0.8, h - 0.42]], { seg: 24, fixed: true, mod: (a) => 1 - 0.06 * Math.abs(Math.sin(a * 6)) });
  k.m('rav_marble2');
  k.lathe2(0, h - 0.18, 0, [[r * 0.85, 0], [r * 1.05, 0.05], [r * 1.2, 0.1]], { seg: 16 });
  k.rb(0, h - 0.04, 0, r * 2.6, 0.08, r * 2.6, 0.015);
  k.mark('cyl', 0, 0, 0, { r: r * 1.3, h });
  return h;
}
