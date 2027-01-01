// Bespoke furniture for the Entrance Hall and the chamber.
import { Kit, PROF, TURN, opening, archHead, offset2, outlineTop, spline, bez, qbez, arc2, circle2, foil, v3, lerp, clamp, PI, TAU, noise2 } from '../kit.js';
import { circleCW, cusps, blindArcade, shiftP } from '../arch.js';
import * as P from '../props.js';
import { rosette, archN, headOf, rectP } from './ent_kit.js';

/** Heavy oak settle with panelled back and carved ends. Back at -z. */
export function settle(k, L = 2.6, o = {}) {
  const wood = o.wood || 'oak_old', d = 0.55, h = 0.46, bh = o.back || 1.25;
  k.m(wood); k.jitterUV();
  // end boards
  const end = [[-d / 2, 0], [-d / 2 + 0.12, 0], [0, 0.1], [d / 2 - 0.12, 0], [d / 2, 0], [d / 2, 0.62], [d / 2 + 0.04, 0.7], [d / 2 - 0.04, 0.78], [d / 2 - 0.16, 0.74], [-d / 2 + 0.22, 0.8], [-d / 2 + 0.14, bh - 0.1], [-d / 2 + 0.06, bh + 0.04], [-d / 2, bh]];
  for (const s of [-1, 1]) {
    // local x of the slab -> +z
    k.tf(s * (L / 2 - 0.04), 0, 0, -PI / 2, () => {
      k.slab(end, -0.04, 0.04, { back: true, bevel: 0.012 });
    });
    k.turn(s * (L / 2 - 0.04), bh, -d / 2 + 0.07, 0.05, 0.2, TURN.finial, 8);
    k.ball(s * (L / 2 - 0.04), 0.8, d / 2 - 0.05, 0.05, 1, 8);
  }
  k.rb(0, h - 0.03, 0.02, L - 0.1, 0.06, d - 0.02, 0.015);
  k.rb(0, h - 0.14, d / 2 - 0.04, L - 0.14, 0.16, 0.04, 0.01);
  k.rb(0, 0.12, 0, L - 0.14, 0.06, 0.06, 0.01);
  if (L > 2.2) k.rb(0, h / 2 - 0.03, 0, 0.06, h - 0.06, d - 0.12, 0.01);
  // back
  k.keep(() => { k.c(0.75); k.rb(0, (h + bh) / 2, -d / 2 + 0.03, L - 0.14, bh - h, 0.03, 0.005); });
  k.rb(0, bh - 0.04, -d / 2 + 0.05, L - 0.1, 0.1, 0.08, 0.02);
  const n = Math.max(2, Math.round(L / 0.55)), pw = (L - 0.2) / n;
  for (let i = 0; i < n; i++) {
    const x = -L / 2 + 0.1 + pw * (i + 0.5), ph = bh - h - 0.22;
    k.tf(x, h + 0.08, -d / 2 + 0.045, 0, () => {
      const op = opening(pw - 0.12, ph, 'round', 0, 5);
      k.archMould(op, PROF.roll(0.35), 0);
      k.keep(() => { k.m('carved_wood'); k.poly(op, 0.004); });
    });
  }
  if (o.cushion) { k.m(o.cushionMat || 'leather_red', o.cushion === true ? 1 : P.tint(o.cushion)); for (let i = 0; i < 2; i++) k.soft((i - 0.5) * (L - 0.2) / 2, h + 0.035, 0.04, (L - 0.24) / 2, 0.07, d - 0.12, 0.03, 0.012, { sub: 2, seg: 1 }); }
  k.uvOff = [0, 0];
  const m = Math.max(1, Math.floor(L / 0.7));
  for (let i = 0; i < m; i++) k.mark('seat', -L / 2 + (L * (i + 0.5)) / m, 0, 0.05, { seat: 'bench', h: h + (o.cushion ? 0.06 : 0) });
  k.mark('col', 0, 0, 0, { sx: L, sy: 0.9, sz: d });
}

/** Stone wall bench with an arcaded base. Back at z=0. */
export function stoneBench(k, L = 3, mat = 'ent_trim') {
  k.m(mat, 0.9); k.jitterUV();
  k.rb(0, 0.42, 0.28, L, 0.1, 0.56, 0.03, 2, 'z');
  const n = Math.max(2, Math.round(L / 0.6)), pw = (L - 0.16) / n, holes = [];
  for (let i = 0; i < n; i++) {
    const c = -L / 2 + 0.08 + pw * (i + 0.5), o = shiftP(opening(pw - 0.14, 0.3, 'round', 0, 5), c, 0);
    holes.push({ pts: o.map(([x, y]) => [x, y || -0.01]) });
    k.reveal(o, 0.46, o, 0.3, { aoA: 0.8, aoB: 0.5 });
    k.keep(() => { k.c(0.5); k.occ(0.5); k.poly(o, 0.3); });
  }
  k.wall(-L / 2 + 0.06, 0, L / 2 - 0.06, 0.37, holes, { z: 0.46 });
  for (const s of [-1, 1]) k.rectZY(0, 0, 0.46, 0.37, s * (L / 2 - 0.06), s);
  k.uvOff = [0, 0];
  const m = Math.max(1, Math.floor(L / 0.75));
  for (let i = 0; i < m; i++) k.mark('seat', -L / 2 + (L * (i + 0.5)) / m, 0, 0.3, { seat: 'bench', h: 0.47 });
  k.mark('col', 0, 0, 0.27, { sx: L, sy: 0.47, sz: 0.54 });
}

/** A pinned parchment in the XY plane. */
export function notice(k, x, y, z, w, h, rot, o = {}) {
  const R = k.R, curl = o.curl ?? R.range(0.005, 0.03), seed = R() * 9;
  k.tf(x, y, z, [0, 0, rot], () => {
    const art = o.art || (R() < 0.7 ? 'art_manuscript' : R() < 0.5 ? 'art_pages' : 'paper');
    const t = o.tint || R.pick([[1, 1, 1], [1, 0.93, 0.8], [0.9, 0.85, 0.75], [1, 0.85, 0.8], [0.85, 0.9, 1], [0.95, 1, 0.85]]);
    k.m(art, t.map((v) => v * 0.78));
    const crop = art === 'art_pages' ? [0.05, 0.05, 0.45, 0.95] : art === 'art_manuscript' ? [0.05, 0.1, 0.95, 0.95] : [0, 0, 1, 1];
    k.surf(3, 4, (u, v) => [(u - 0.5) * w, (v - 0.5) * h, curl * (1 - v) ** 2 * (0.6 + 0.4 * Math.sin(u * 3 + seed)) + 0.002], { face: [0, 0, 1], raw: art !== 'paper', uv: (u, v) => [lerp(crop[0], crop[2], u), lerp(crop[1], crop[3], v)] });
    k.m('brass'); k.ball(0, h / 2 - 0.02, 0.008, 0.009, 1, 5);
    if (o.seal || R() < 0.2) { k.m('gloss', [0.35, 0.02, 0.02]); k.ell(w * 0.25, -h / 2 + 0.05, curl * 0.7 + 0.006, 0.022, 0.022, 0.006, 8); }
  });
}

/** Oak-framed notice board hung on a wall. Origin on the floor at the wall. */
export function noticeBoard(k, o = {}) {
  const w = o.w || 2.2, h = o.h || 1.4, y0 = o.y0 ?? 1.0, R = k.R, wood = 'oak_dark';
  k.m(wood); k.jitterUV();
  k.rb(0, y0 + h / 2, 0.03, w + 0.1, h + 0.1, 0.06, 0.01, 1, 'z');
  for (const s of [-1, 1]) {
    const x = s * (w / 2 + 0.08);
    k.rb(x, y0 + h / 2, 0.07, 0.16, h + 0.5, 0.14, 0.02, 1, 'z');
    k.turn(x, y0 + h + 0.25, 0.08, 0.07, 0.32, TURN.finial, 8);
    if (!o.stand) k.turn(x, y0 - 0.5, 0.08, 0.06, 0.26, [[0, 0], [0.5, 0.3], [0.9, 0.6], [0.6, 0.8], [1, 1]], 8);
  }
  k.rb(0, y0 - 0.07, 0.08, w + 0.1, 0.14, 0.14, 0.02, 1, 'z');
  k.rb(0, y0 + h + 0.07, 0.08, w + 0.1, 0.14, 0.14, 0.02, 1, 'z');
  // crested head
  const head = [[-w / 2, 0], ...archHead(w * 0.7, 'seg', 0.42, 8).map(([x, y]) => [x, y + 0.12]), [w / 2, 0.12], [w / 2, 0]];
  head.splice(1, 0, [-w / 2, 0.12]);
  k.tf(0, y0 + h + 0.13, 0, 0, () => {
    k.slab(head, o.stand ? -0.1 : 0, 0.1, { bevel: 0.015, back: !!o.stand });
    k.archMould(head.slice(1, -1), PROF.roll(0.5), 0.08);
    k.tf(0, 0.24, 0.1, 0, () => P.shield(k, 0.5, 'art_arms', { rim: 'ent_gilt' }));
  });
  k.tf(0, y0, 0.06, 0, () => {
    k.m('art_notices', 0.7);
    const a = k.vertex(-w / 2, 0, 0.004, 0, 0, 1, 0, 0.15); k.vertex(w / 2, 0, 0.004, 0, 0, 1, 1, 0.15); k.vertex(w / 2, h, 0.004, 0, 0, 1, 1, 0.85); k.vertex(-w / 2, h, 0.004, 0, 0, 1, 0, 0.85); k.q(a, a + 1, a + 2, a + 3);
    const cols = Math.round(w / 0.4);
    for (let i = 0; i < cols * 3; i++) {
      if (R() < 0.25) continue;
      const nw = R.range(0.22, 0.34), nh = nw * R.range(1.2, 1.4);
      const x = -w / 2 + ((i % cols) + 0.5 + R.range(-0.2, 0.2)) * (w / cols), y = (Math.floor(i / cols) + 0.5 + R.range(-0.15, 0.15)) * (h / 3);
      notice(k, clamp(x, -w / 2 + nw / 2 + 0.04, w / 2 - nw / 2 - 0.04), clamp(y, nh / 2 + 0.04, h - nh / 2 - 0.04), 0.008 + (i % 5) * 0.002, nw, nh, R.range(-0.1, 0.1));
    }
    notice(k, -w * 0.12, h * 0.55, 0.03, 0.52, 0.7, 0.03, { art: 'art_manuscript', seal: true, tint: [1, 0.95, 0.85], curl: 0.01 });
    notice(k, w * 0.27, h * 0.42, 0.03, 0.4, 0.5, -0.05, { art: 'art_manuscript', seal: true, tint: [0.95, 0.9, 0.8], curl: 0.012 });
  });
  // ledge
  k.m(wood); k.rb(0, y0 - 0.16, 0.14, w * 0.9, 0.05, 0.28, 0.012, 1, 'z');
  for (const s of [-1, 1]) k.tf(s * w * 0.35, y0 - 0.18, 0, -PI / 2, () => k.slab([[0, 0], [0.22, 0], [0.05, -0.12], [0, -0.25]], -0.025, 0.025, { back: true }));
  P.scroll(k, -w * 0.25, y0 - 0.135, 0.16, { rot: 0.1 }); P.scroll(k, -w * 0.1, y0 - 0.135, 0.17, { rot: -0.15, ribbon: '#22305a' });
  k.uvOff = [0, 0];
}

/** The same board carried on a panelled oak stand with a stone footing. Origin at floor centre. */
export function noticeStand(k, o = {}) {
  const w = o.w || 2.0;
  k.m('ent_trim', 0.85); k.rb(0, 0.1, 0, w + 0.7, 0.2, 0.7, 0.03, 1, 'y'); k.rb(0, 0.24, 0, w + 0.5, 0.08, 0.5, 0.02, 1, 'y');
  k.m('oak_dark');
  k.rb(0, 0.62, 0, w + 0.1, 0.7, 0.16, 0.015);
  for (const s of [-1, 1]) { k.rb(s * (w / 2 + 0.08), 1.4, 0, 0.16, 2.3, 0.2, 0.02, 1, 'y'); k.bar([s * (w / 2 + 0.08), 0.28, -0.22], [s * (w / 2 + 0.08), 0.9, -0.08], 0.08, 0.08); }
  for (const f of [1, -1]) k.tf(0, 0, f * 0.08, f > 0 ? 0 : PI, () => { for (let i = 0; i < 4; i++) { k.m('carved_wood', 0.8); k.rb((i - 1.5) * (w / 4), 0.6, 0.005, w / 4 - 0.12, 0.42, 0.02, 0.006, 1, 'z'); } });
  k.m('oak_dark'); k.rb(0, 1.7, -0.02, w + 0.1, 1.6, 0.12, 0.01);
  k.tf(0, 0, -0.08, PI, () => { k.m('carved_wood', 0.7); for (let i = 0; i < 3; i++) k.rb((i - 1) * (w / 3), 1.7, 0.005, w / 3 - 0.14, 1.3, 0.02, 0.006, 1, 'z'); });
  k.tf(0, 0, 0.04, 0, () => noticeBoard(k, { w, h: 1.3, y0: 1.05, stand: true }));
  k.mark('col', 0, 0, 0, { sx: w + 0.5, sy: 2.6, sz: 0.5 });
}

/** Dutch-style brass chandelier with scrolled arms. Origin at the bowl. */
export function chandelier(k, r = 0.7, drop = 2, o = {}) {
  const mat = o.mat || 'bronze', n = o.n || 8;
  k.m(mat);
  k.lathe2(0, -0.45, 0, [[0, 0], [0.03, 0.03], [0.02, 0.08], [0.1, 0.14], [0.16, 0.24], [0.15, 0.32], [0.07, 0.4], [0.05, 0.46], [0.09, 0.52], [0.05, 0.6], [0.04, 0.75], [0.08, 0.85], [0.04, 0.95], [0.03, 1.1], [0.05, 1.15], [0, 1.2]], { seg: 16, crease: 70 });
  const tier = (rr, y, m, ph) => {
    for (let i = 0; i < m; i++) {
      const a = (i / m) * TAU + ph, c = Math.cos(a), s = Math.sin(a), Q = (u, v) => [c * u, y + v, s * u];
      k.m(mat);
      k.pipe(bez(Q(0.06, 0), Q(rr * 0.5, -0.28), Q(rr * 0.85, -0.2), Q(rr, 0.08), 10), 0.013, 5);
      k.pipe(bez(Q(rr * 0.3, -0.12), Q(rr * 0.45, 0.12), Q(rr * 0.7, 0.1), Q(rr * 0.62, -0.02), 6), 0.008, 4);
      const [x, yy, z] = Q(rr, 0.08);
      k.lathe2(x, yy, z, [[0.01, -0.03], [0.06, 0], [0.055, 0.008], [0.02, 0.005], [0.025, 0.05], [0.03, 0.06]], { seg: 10 });
      P.candle(k, x, yy + 0.05, z, 0.16 + (i % 3) * 0.025, 0.016, { drips: 1, seg: 6, flame: 1.5 });
    }
  };
  tier(r, 0.05, n, 0.2); tier(r * 0.6, 0.45, Math.max(4, n >> 1), 0.6);
  k.m(mat); P.chain(k, [0, 0.74, 0], [0, drop, 0], 0.04);
  k.mark('halo', 0, 0.4, 0, { size: r * 3, color: [0.04, 0.02, 0.007] });
}

/** Console / refectory side table. */
export function sideTable(k, w = 2.2, d = 0.7, h = 0.9, wood = 'oak_dark') {
  k.m(wood); k.jitterUV();
  k.rb(0, h - 0.04, 0, w, 0.08, d, 0.02, 2);
  k.rb(0, h - 0.16, 0, w - 0.2, 0.16, d - 0.14, 0.01);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const x = sx * (w / 2 - 0.16), z = sz * (d / 2 - 0.12);
    k.turn(x, 0.1, z, 0.07, h - 0.34, [[0.6, 0], [0.8, 0.05], [0.6, 0.12], [1.3, 0.4], [1.2, 0.55], [0.6, 0.75], [0.9, 0.8], [0.6, 0.85], [0.9, 1]], 10);
    k.rb(x, 0.06, z, 0.13, 0.12, 0.13, 0.015); k.rb(x, h - 0.2, z, 0.13, 0.1, 0.13, 0.01);
  }
  for (const sz of [-1, 1]) k.rb(0, 0.14, sz * (d / 2 - 0.12), w - 0.3, 0.06, 0.06, 0.01);
  for (const sx of [-1, 1]) k.rb(sx * (w / 2 - 0.16), 0.14, 0, 0.06, 0.06, d - 0.24, 0.01);
  k.keep(() => { k.m('carved_wood'); k.rb(0, h - 0.16, d / 2 - 0.065, w - 0.5, 0.11, 0.02, 0.005); });
  k.uvOff = [0, 0];
  k.mark('col', 0, 0, 0, { sx: w, sy: h, sz: d });
  return h;
}

/** Large floor urn / amphora. */
export function amphora(k, s = 1, mat = 'bronze') {
  k.tf(0, 0, 0, 0, () => {
    k.m(mat);
    k.lathe2(0, 0, 0, spline([[0.2, 0], [0.2, 0.05], [0.1, 0.12], [0.12, 0.2], [0.3, 0.5], [0.32, 0.7], [0.2, 0.9], [0.12, 1.0], [0.13, 1.1], [0.2, 1.18]], 3).concat([[0.17, 1.18], [0.1, 1.05]]), { seg: 20, crease: 70 });
    for (const e of [-1, 1]) k.pipe(bez([e * 0.13, 1.08, 0], [e * 0.45, 1.2, 0], [e * 0.42, 0.85, 0], [e * 0.3, 0.75, 0], 8), 0.025, 6);
    k.m('black'); k.disc(0, 1.06, 0, 0.11, 12);
  }, s);
}

/** School trunk with straps; stackable. */
export function luggage(k, R) {
  const cols = ['#4a3020', '#3a2a22', '#5a2a1c', '#2e3a30', '#6a4a2a'];
  const one = (x, y, z, yaw, w) => k.tf(x, y, z, yaw, () => P.trunk(k, { w, color: R.pick(cols) }));
  one(0, 0, 0, 0.1, 1.0); one(1.15, 0, 0.15, -0.25, 0.9); one(0.1, 0.5, 0, -0.12, 0.85);
  k.tf(-0.95, 0, 0.2, 0.5, () => P.trunk(k, { w: 0.7, color: '#4a3a2a' }));
  P.owlCage(k, 1.15, 0.5, 0.15);
  k.mark('col', 0.15, 0, 0.05, { sx: 3.0, sy: 1.0, sz: 0.7 });
}

/** Crossed halberds behind a shield, on a wall. */
export function trophy(k, s, art) {
  for (const e of [-1, 1]) k.tf(0, 0, 0.04, [0, 0, e * 0.6], () => {
    k.m('oak_dark'); k.cyl(0, -1.3 * s, 0, 0.025 * s, 0.025 * s, 2.6 * s, 6);
    k.m('steel', 0.8);
    k.slab([[0, 1.6 * s], [0.05 * s, 1.3 * s], [0, 1.25 * s], [-0.05 * s, 1.3 * s]], -0.01, 0.01, { back: true });
    k.slab([[0.02, 1.2 * s], [0.3 * s, 1.32 * s], [0.36 * s, 1.1 * s], [0.3 * s, 0.9 * s], [0.02, 1.02 * s]], -0.008, 0.008, { back: true });
  });
  k.tf(0, 0, 0.07, 0, () => P.shield(k, 1.5 * s, art, { rim: 'ent_gilt' }));
}

/** Hanging banner on an iron bracket projecting from a wall; cloth faces along the wall normal. */
export function wallBanner(k, w, h, art, o = {}) {
  const off = o.off ?? 0.35;
  k.tf(0, 0, off, 0, () => P.banner(k, w, h, art, { tail: o.tail || 'v', sway: 0.5, amp: w * 0.03, tint: o.tint ?? 0.85, nu: 12, nv: 18 }));
  k.m('ent_iron');
  for (const s of [-1, 1]) { k.rod([s * w * 0.4, 0.01, 0], [s * w * 0.4, 0.01, off], 0.025, 5); k.rod([s * w * 0.4, 0.4, 0], [s * w * 0.4, 0.02, off * 0.9], 0.015, 4); }
}

/** Heavy refectory table on bulbous turned legs. */
export function refectory(k, w = 3, d = 1.1, o = {}) {
  const h = o.h || 0.78, wood = o.wood || 'walnut';
  k.m(o.top || wood); k.jitterUV();
  k.rb(0, h - 0.035, 0, w, 0.07, d, 0.02, 2);
  k.m(wood, 0.9);
  k.rb(0, h - 0.09, 0, w - 0.12, 0.04, d - 0.12, 0.015);
  const ix = w / 2 - 0.22, iz = d / 2 - 0.16;
  for (const s of [-1, 1]) { k.rb(0, h - 0.17, s * iz, ix * 2, 0.13, 0.04, 0.008); k.rb(s * ix, h - 0.17, 0, 0.04, 0.13, iz * 2, 0.008); k.rb(0, 0.12, s * iz, ix * 2, 0.07, 0.07, 0.012); k.rb(s * ix, 0.12, 0, 0.07, 0.07, iz * 2, 0.012); }
  k.keep(() => { k.m('carved_wood'); for (const s of [-1, 1]) k.rb(0, h - 0.17, s * (iz + 0.02), ix * 2 - 0.3, 0.09, 0.015, 0.005); });
  const legs = w > 2.6 ? [-ix, 0, ix] : [-ix, ix], q = clamp(h / 0.78, 0.6, 1);
  for (const x of legs) for (const s of [-1, 1]) {
    k.rb(x, 0.09 * q, s * iz, 0.13 * q, 0.18 * q, 0.13 * q, 0.015, 1, 'y'); k.rb(x, h - 0.18, s * iz, 0.13 * q, 0.16, 0.13 * q, 0.012);
    k.turn(x, 0.18 * q, s * iz, 0.075 * q, Math.max(0.05, h - 0.26 - 0.18 * q), [[0.7, 0], [0.85, 0.06], [0.6, 0.14], [1.25, 0.42], [1.2, 0.58], [0.6, 0.78], [0.9, 0.84], [0.65, 0.9], [0.85, 1]], 12, { mod: (a, t, i) => (i === 3 || i === 4 ? 1 + 0.06 * Math.cos(a * 6) : 1) });
  }
  k.uvOff = [0, 0];
  k.mark('col', 0, 0, 0, { sx: w, sy: h, sz: d });
  return h;
}

/** Wrought-iron floor standard with three candles. */
export function standard(k, h = 1.5) {
  k.m('ent_iron', 0.7);
  for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU, c = Math.cos(a), s = Math.sin(a); k.pipe(bez([0, 0.35, 0], [c * 0.05, 0.1, s * 0.05], [c * 0.2, 0.12, s * 0.2], [c * 0.26, 0.02, s * 0.26], 6), 0.016, 5); }
  k.cyl(0, 0.25, 0, 0.018, 0.014, h - 0.25, 6);
  for (const y of [0.35, h * 0.6, h - 0.2]) k.ball(0, y, 0, 0.035, 1.3, 8);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * TAU + 0.5, x = Math.cos(a) * 0.2, z = Math.sin(a) * 0.2, y = h + (i === 0 ? 0.08 : 0);
    k.m('ent_iron', 0.7);
    k.pipe(bez([0, h - 0.2, 0], [x * 0.6, h - 0.3, z * 0.6], [x, h - 0.15, z], [x, y, z], 6), 0.011, 4);
    k.lathe2(x, y, z, [[0.01, 0], [0.06, 0.025], [0.02, 0.03]], { seg: 10 });
    P.candle(k, x, y + 0.025, z, 0.18 + i * 0.04, 0.02, { drips: 1 });
  }
  k.mark('cyl', 0, 0, 0, { r: 0.22, h: h + 0.2 });
}

/** Bowl of fruit. */
export function fruitBowl(k, x, y, z, r = 0.18) {
  P.bowl(k, x, y, z, r, { mat: 'silver', hk: 0.5 });
  const cols = [[0.45, 0.06, 0.04], [0.35, 0.4, 0.08], [0.7, 0.3, 0.04], [0.5, 0.1, 0.05]];
  for (let i = 0; i < 8; i++) { const a = i * 2.4, q = i > 5 ? r * 0.2 : r * 0.55; k.m('food', cols[i % 4]); k.ball(x + Math.cos(a) * q, y + r * (i > 5 ? 0.62 : 0.42), z + Math.sin(a) * q, r * 0.24, 0.95, 8); }
}

/** Upholstered dining chair with a finished back. */
export function dineChair(k, o = {}) {
  const wood = o.wood || 'ent_ch_oak', w = 0.5, d = 0.5, bh = o.back || 1.15, c = P.tint(o.color || '#401814');
  k.m(wood); k.jitterUV();
  for (const s of [-1, 1]) {
    const x = s * (w / 2 - 0.03);
    k.turn(x, 0, d / 2 - 0.04, 0.03, o.arms ? 0.66 : 0.42, TURN.leg, 8);
    k.rb(x, bh / 2, -d / 2 + 0.03, 0.055, bh, 0.055, 0.01);
    k.turn(x, bh, -d / 2 + 0.03, 0.035, 0.12, TURN.finial, 6);
    k.rb(x, 0.14, 0, 0.03, 0.04, d - 0.08, 0.006);
    if (o.arms) { k.rb(x, 0.68, 0, 0.06, 0.04, d, 0.015); k.ball(x, 0.7, d / 2, 0.035, 1, 8); }
  }
  k.rb(0, 0.14, 0, w - 0.08, 0.04, 0.03, 0.006);
  k.rb(0, 0.41, 0, w, 0.08, d, 0.015);
  k.tf(0, 0.45, -d / 2 + 0.03, [-0.08, 0, 0], () => {
    const ph = bh - 0.45, pw = w - 0.1;
    k.m(wood);
    k.rb(0, 0.12, 0, pw, 0.06, 0.04, 0.01);
    const crest = [[-pw / 2, ph - 0.1], ...archHead(pw, 'seg', o.peak || 0.1, 6).map(([x, y]) => [x, y + ph - 0.02]), [pw / 2, ph - 0.1]];
    k.slab(crest, -0.025, 0.025, { back: true, bevel: 0.008 });
    k.m(o.mat || 'velvet', c);
    k.soft(0, (ph + 0.05) / 2, 0, pw - 0.02, ph - 0.24, 0.06, 0.025, 0.012, { sub: 2, seg: 1 });
    if (o.crest) { k.m('ent_gilt'); rosette(k, 0, ph + 0.02, 0.025, 0.06, 8); }
  });
  k.m(o.mat || 'velvet', c); k.soft(0, 0.48, 0.02, w - 0.04, 0.08, d - 0.06, 0.03, 0.015, { sub: 2, seg: 1 });
  k.uvOff = [0, 0];
  k.mark('seat', 0, 0, 0.03, { seat: 'chair', h: 0.52 });
  k.mark('col', 0, 0, 0, { sx: w, sy: 1.0, sz: d });
}
