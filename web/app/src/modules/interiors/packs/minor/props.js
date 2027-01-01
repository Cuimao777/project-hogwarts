// Instanced props for the `minor` pack.
import { defineMat } from '../../lib.js';
import { PI, HP, TAU, lerp, clamp, curve, smooth, opening, shift, zAxis, xAxis, ringV, discZ, annulusZ, starRelief, starZ, ell, boss, limb, spindle, turned, finial, knob, scroll, leaf, rosette, fbox, panel, frameRect, timber, bar2, shieldPts, circ, books, flatBook, sheet, openBookG, SPINES, smoothstep, rng, stroke } from './common.js';
import { art } from './shader.js';

defineMat('minor_plate', 'metal', [1, 1, 1], { rough: 0.28, metal: 0.85, size: 1.5, bump: 0.05 });
export const GOLD = [1.0, 0.7, 0.3], SILVER = [0.9, 0.91, 0.93], BRONZE = [0.62, 0.4, 0.22], ROSEGOLD = [0.95, 0.62, 0.45], OLDGOLD = [0.8, 0.58, 0.28];

const metal = (g) => g.m('minor_plate').tintable(true);
const plain = (g, m) => g.tintable(false).m(m);
// fluting needs several segments per lobe, otherwise the silhouette turns polygonal
const L = (g, prof, seg = 14, o = {}) => {
  if (g.lod) return g.lathe(prof.filter((_, i) => i % 2 === 0 || i === prof.length - 1), { seg, ...o, rmod: undefined });
  return g.lathe(prof, { seg: o.rmod ? Math.max(seg, (o.rmod.n || 8) * 3) : seg, ...o });
};
const flute = (n, a, y0, y1) => { const f = (t, v, y) => (y > y0 && y < y1 ? 1 + a * Math.cos(t * TAU * n) : 1); f.n = n; return f; };

function plinthB(g, r = 0.07, h = 0.08, mat = 'minor_ebony', round = false) {
  plain(g, mat);
  if (round) L(g, [[r * 1.1, 0], [r * 1.1, h * 0.3], [r, h * 0.4], [r * 0.95, h], [0, h]], 12);
  else { g.blk(0, 0, 0, r * 2.2, h * 0.35, r * 2.2, 0.006, { skip: 'y' }); g.blk(0, h * 0.35, 0, r * 1.9, h * 0.65, r * 1.9, 0.006, { skip: 'y' }); }
  if (!g.lod) { plain(g, 'minor_brass'); if (round) g.cyl(0, h * 0.5, 0, r * 0.995, r * 0.985, h * 0.3, 12, 0); else g.vrect(-r * 0.6, h * 0.48, r * 0.6, h * 0.88, r * 0.95 + 0.002); }
  metal(g); return h;
}
function handle(g, s, pts, r = 0.009) { limb(g, pts.map((p) => [s * p[0], p[1], 0]), r, r * 0.8, 5, 2); }

// ------------------------------------------------------------------ trophies (tinted metal)
export const TROPHIES = [];
function trophies(D) {
  const T = (n, size, f) => { TROPHIES.push({ n: 'minor_' + n, w: size[0], h: size[1], d: size[2] }); D(n, size, (g, R) => { metal(g); f(g, R); g.tintable(false); }, { dist: 32, kind: 'prop', cap: 128 }); };

  T('cup', [0.3, 0.46, 0.2], (g) => {
    const y = plinthB(g, 0.065, 0.09);
    g.in(0, y, 0, () => {
      L(g, [[0.06, 0], [0.058, 0.012], [0.03, 0.03], [0.014, 0.06], [0.026, 0.085], [0.014, 0.11], [0.02, 0.13], [0.06, 0.16], [0.085, 0.22], [0.09, 0.3], [0.1, 0.33], [0.092, 0.335], [0.08, 0.24], [0, 0.17]], 16, { rmod: flute(8, 0.04, 0.14, 0.25) });
      for (const s of [-1, 1]) handle(g, s, [[0.085, 0.3], [0.13, 0.36], [0.15, 0.3], [0.12, 0.22], [0.06, 0.17]]);
    });
  });
  T('urncup', [0.28, 0.56, 0.2], (g) => {
    const y = plinthB(g, 0.07, 0.08, 'minor_marbled', true);
    g.in(0, y, 0, () => {
      L(g, [[0.06, 0], [0.055, 0.015], [0.02, 0.05], [0.016, 0.08], [0.03, 0.1], [0.07, 0.14], [0.095, 0.21], [0.09, 0.27], [0.07, 0.31], [0.085, 0.33], [0.07, 0.34], [0.05, 0.38], [0.015, 0.41], [0.02, 0.44], [0, 0.48]], 16, { rmod: flute(8, 0.05, 0.12, 0.22) });
      for (const s of [-1, 1]) handle(g, s, [[0.07, 0.31], [0.12, 0.4], [0.135, 0.33], [0.12, 0.25], [0.09, 0.2]], 0.008);
    });
  });
  T('chalice', [0.16, 0.3, 0.16], (g) => {
    L(g, [[0.065, 0], [0.06, 0.012], [0.025, 0.04], [0.013, 0.08], [0.03, 0.1], [0.03, 0.115], [0.013, 0.135], [0.02, 0.15], [0.055, 0.18], [0.07, 0.24], [0.075, 0.29], [0.068, 0.29], [0.05, 0.2], [0, 0.17]], 12);
    if (!g.lod) { plain(g, 'minor_gem').c(0.8, 0.08, 0.06); for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU; g.ball(Math.cos(a) * 0.062, 0.205, Math.sin(a) * 0.062, 0.009, 4); } g.c(1); }
  });
  T('tazza', [0.3, 0.26, 0.3], (g) => {
    L(g, [[0.07, 0], [0.065, 0.015], [0.025, 0.05], [0.018, 0.1], [0.03, 0.12], [0.02, 0.14], [0.08, 0.17], [0.13, 0.21], [0.15, 0.25], [0.143, 0.252], [0.1, 0.2], [0, 0.18]], 16, { rmod: flute(8, 0.05, 0.16, 0.3) });
  });
  T('loving', [0.26, 0.36, 0.24], (g) => {
    L(g, [[0.07, 0], [0.07, 0.02], [0.05, 0.04], [0.06, 0.08], [0.1, 0.16], [0.1, 0.24], [0.085, 0.3], [0.095, 0.35], [0.088, 0.35], [0.08, 0.28], [0, 0.2]], 14);
    for (let i = 0; i < 3; i++) g.in(0, 0, 0, (i / 3) * TAU, () => handle(g, 1, [[0.09, 0.3], [0.135, 0.3], [0.14, 0.2], [0.09, 0.14]], 0.01));
  });
  T('tankard', [0.2, 0.3, 0.16], (g) => {
    L(g, [[0.075, 0], [0.075, 0.02], [0.065, 0.03], [0.058, 0.2], [0.066, 0.21], [0.06, 0.23], [0.03, 0.26], [0.012, 0.27], [0.016, 0.29], [0, 0.3]], 14);
    handle(g, 1, [[0.06, 0.19], [0.11, 0.19], [0.12, 0.12], [0.1, 0.06], [0.065, 0.05]], 0.011);
  });
  T('ewer', [0.2, 0.44, 0.16], (g) => {
    L(g, [[0.055, 0], [0.05, 0.015], [0.02, 0.05], [0.03, 0.08], [0.07, 0.15], [0.07, 0.21], [0.035, 0.29], [0.03, 0.35], [0.05, 0.41], [0.045, 0.41], [0.02, 0.34], [0, 0.33]], 14, { rmod: flute(7, 0.05, 0.1, 0.25) });
    handle(g, -1, [[0.04, 0.39], [0.1, 0.44], [0.11, 0.33], [0.07, 0.2]], 0.009);
    spindle(g, [0.03, 0.38, 0], [0.09, 0.43, 0], 0.02, 6);
  });
  T('salver', [0.36, 0.36, 0.12], (g) => {
    g.in(0, 0.18, 0, [HP - 0.2, 0, 0], () => {
      const sc = (t, v) => (v > 0.2 && v < 0.8 ? 1 + 0.03 * Math.abs(Math.cos(t * TAU * 4)) : 1); sc.n = 12;
      L(g, [[0, -0.012], [0.1, -0.012], [0.13, 0.004], [0.17, 0.012], [0.176, 0.02], [0.166, 0.024], [0.15, 0.016], [0.13, 0.014], [0.115, 0.002], [0.06, -0.002], [0, 0.004]], 24, { rmod: sc, crease: 60 });
      if (!g.lod) { g.torus(0, 0.001, 0, 0.095, 0.004, 24, 3); g.torus(0, 0.016, 0, 0.142, 0.003, 24, 3); g.in(0, 0.002, 0, [-HP, 0, 0], () => starRelief(g, 0, 0, 0, 0.055, 8, 0.45, 0.012)); }
    });
    plain(g, 'minor_ebony'); g.bar([0, 0, -0.1], [0, 0.22, -0.04], 0.02, 0.015, 0.003); g.bb(0, 0.012, 0.02, 0.16, 0.024, 0.06, 0.005);
  });
  T('charger', [0.46, 0.46, 0.14], (g) => {
    g.in(0, 0.23, 0, [HP - 0.18, 0, 0], () => {
      const gd = (t, v) => (v > 0.55 && v < 0.85 ? 1 + 0.025 * Math.cos(t * TAU * 12) : 1); gd.n = 12;
      L(g, [[0, -0.03], [0.14, -0.012], [0.17, 0.008], [0.225, 0.018], [0.23, 0.028], [0.22, 0.03], [0.19, 0.026], [0.17, 0.018], [0.15, 0.004], [0.12, -0.004], [0.1, -0.008], [0.06, -0.01], [0.045, 0.012], [0, 0.022]], 24, { smooth: true, rmod: gd });
      if (!g.lod) { g.torus(0, -0.006, 0, 0.1, 0.005, 24, 3); g.torus(0, 0.02, 0, 0.172, 0.004, 24, 3); g.in(0, 0.0, 0, [-HP, 0, 0], () => { for (let i = 0; i < 8; i++) leaf(g, Math.cos((i / 8) * TAU) * 0.04, Math.sin((i / 8) * TAU) * 0.04, -0.01, (i / 8) * TAU, 0.055, 0.018, 0.012, 3); }); }
    });
    plain(g, 'minor_ebony'); g.bar([0, 0, -0.12], [0, 0.28, -0.05], 0.025, 0.015, 0.003); g.bb(0, 0.012, 0.03, 0.2, 0.024, 0.07, 0.005);
  });
  T('shield', [0.3, 0.4, 0.12], (g) => {
    g.in(0, 0.2, 0, [-0.16, 0, 0], () => {
      plain(g, 'minor_mahog'); g.prism(shieldPts(0.3, 0.38, 6), -0.025, 0, { bevel: 0.008 });
      metal(g); g.prism(shift(shieldPts(0.2, 0.25, 5), 0, 0.01), 0, 0.01, { bevel: 0.005, back: false });
      if (!g.lod) {
        boss(g, 0, 0.03, 0.008, 0.085, 0.1, 0.012, 12);
        starRelief(g, 0, 0.045, 0.018, 0.045, 5, 0.42, 0.014); g.bb(0, 0.165, 0.003, 0.12, 0.018, 0.006, 0);
        for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { const x = s * (0.125 - (i % 2) * 0.004) * (i > 1 ? 0.8 : 1); g.vrect(x - 0.012, 0.1 - i * 0.06, x + 0.012, 0.125 - i * 0.06, 0.002); }
        plain(g, 'minor_ink'); for (let i = 0; i < 3; i++) g.vrect(-0.035 + i * 0.006, -0.03 - i * 0.014, 0.035 - i * 0.006, -0.025 - i * 0.014, 0.0215 - i * 0.002);
      }
    });
    plain(g, 'minor_mahog'); g.bb(0, 0.015, 0, 0.2, 0.03, 0.1, 0.006); g.bar([0, 0, -0.1], [0, 0.25, -0.05], 0.025, 0.015, 0.003);
  });
  T('obelisk', [0.14, 0.5, 0.14], (g) => {
    const y = plinthB(g, 0.06, 0.08, 'minor_marbled');
    g.lathe([[0.06, 0], [0.06, 0.02], [0.045, 0.03], [0.03, 0.34], [0, 0.42]], { y, seg: 4, phase: PI / 4, flat: true });
  });
  T('starcup', [0.24, 0.48, 0.12], (g) => {
    const y = plinthB(g, 0.055, 0.08);
    g.lathe([[0.04, 0], [0.012, 0.04], [0.01, 0.2]], { y, seg: 8 });
    starRelief(g, 0, y + 0.28, 0, 0.12, 5, 0.42, 0.03); g.in(0, y + 0.28, 0, PI, () => starRelief(g, 0, 0, 0, 0.12, 5, 0.42, 0.03));
    ringV(g, 0, y + 0.28, 0, 0.115, 0.006, 20, 4);
  });
  T('globe_t', [0.24, 0.46, 0.24], (g) => {
    const y = plinthB(g, 0.06, 0.08, 'minor_walnut', true);
    g.lathe([[0.05, 0], [0.015, 0.04], [0.022, 0.08], [0.012, 0.14]], { y, seg: 8 });
    const c = y + 0.25;
    g.ball(0, c, 0, 0.06, 10);
    g.torus(0, c, 0, 0.11, 0.007, 20, 4); ringV(g, 0, c, 0, 0.11, 0.007, 20, 4); g.in(0, c, 0, [0.9, 0.8, 0], () => g.torus(0, 0, 0, 0.105, 0.006, 20, 4));
    finial(g, 0, c + 0.11, 0, 0.05, 0.012, 6);
  });
  T('wings', [0.34, 0.46, 0.14], (g) => {
    const y = plinthB(g, 0.06, 0.09, 'minor_marbled', true);
    g.lathe([[0.04, 0], [0.012, 0.05], [0.01, 0.2]], { y, seg: 8 });
    g.ball(0, y + 0.25, 0, 0.055, 12);
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) {
      const a = 0.75 - i * 0.28, len = 0.15 - i * 0.025, x0 = s * 0.045, y0 = y + 0.26 - i * 0.012;
      spindle(g, [x0, y0, 0], [x0 + s * Math.cos(a) * len, y0 + Math.sin(a) * len, 0], 0.022, 5, { sz: 0.3, peak: 0.4, up: [0, 0, 1] });
    }
  });
  T('hoops', [0.3, 0.48, 0.12], (g) => {
    const y = plinthB(g, 0.06, 0.07);
    g.blk(0, y, 0, 0.24, 0.015, 0.06, 0.004);
    for (const [x, h] of [[-0.1, 0.26], [0, 0.32], [0.1, 0.26]]) { g.cyl(x, y, 0, 0.007, 0.006, h, 5, 0); ringV(g, x, y + h + 0.042, 0, 0.042, 0.007, 14, 4); }
  });
  T('laurel', [0.3, 0.42, 0.12], (g) => {
    const y = plinthB(g, 0.06, 0.08, 'minor_walnut');
    g.cyl(0, y, 0, 0.012, 0.01, 0.08, 6, 0);
    const c = y + 0.2;
    for (const s of [-1, 1]) {
      g.tube(circ(0, c, 0.12, 8, -HP, -HP + s * 2.7).map((p) => [p[0], p[1], 0]), 0.006, { seg: 4 });
      for (let i = 0; i < 7; i++) { const a = -HP + s * (0.3 + i * 0.36), x = Math.cos(a) * 0.12, yy = c + Math.sin(a) * 0.12, t = a + s * HP; for (const k of [-0.6, 0.6]) spindle(g, [x, yy, 0], [x + Math.cos(t + k) * 0.05, yy + Math.sin(t + k) * 0.05, 0.005], 0.013, 4, { k: 3, sz: 0.4, up: [0, 0, 1] }); }
    }
    starRelief(g, 0, c, 0, 0.05, 5, 0.42, 0.015);
  });
  T('figure', [0.2, 0.46, 0.14], (g) => {
    const y = plinthB(g, 0.06, 0.1, 'minor_marbled');
    g.in(0, y, 0, 0.3, () => statuette(g, 0.36, 0));
  });
  T('figure2', [0.22, 0.44, 0.16], (g) => {
    const y = plinthB(g, 0.06, 0.08, 'minor_ebony', true);
    g.in(0, y, 0, -0.2, () => statuette(g, 0.36, 1));
  });
  T('rider', [0.34, 0.36, 0.14], (g) => {
    const y = plinthB(g, 0.06, 0.07, 'minor_walnut');
    g.in(0, y, 0, () => {
      g.rod([0, 0, 0], [0.02, 0.14, 0], 0.008, 0.008, 5, false);
      g.in(0, 0.15, 0, [0, 0, 0.35], () => {
        g.rod([-0.16, 0, 0], [0.16, 0, 0], 0.007, 0.006, 5);
        g.along([-0.1, 0, 0], [-0.2, 0, 0], (l) => g.lathe([[0.01, 0], [0.025, l * 0.4], [0.03, l]], { seg: 6 }));
        ell(g, 0, 0.06, 0, 0.03, 0.05, 0.03, 7, [0, 0, -0.5]);
        g.ball(0.04, 0.12, 0, 0.022, 7);
        limb(g, [[0.02, 0.08, 0.02], [0.07, 0.04, 0.02], [0.1, 0.005, 0.01]], 0.012, 0.009, 4, 1);
        limb(g, [[0.01, 0.09, -0.02], [0.05, 0.14, -0.04], [0.1, 0.17, -0.04]], 0.011, 0.008, 4, 1);
        g.ball(0.11, 0.18, -0.04, 0.015, 5);
        spindle(g, [0.01, 0.09, 0], [-0.1, 0.07, 0], 0.035, 6, { sx: 0.4 });
        limb(g, [[-0.01, 0.03, 0.02], [0.03, 0.0, 0.03], [0.0, -0.04, 0.03]], 0.013, 0.01, 4, 1);
      });
    });
  });
  T('knight', [0.2, 0.36, 0.14], (g) => {
    const y = plinthB(g, 0.06, 0.07, 'minor_marbled', true);
    g.in(0, y, 0, () => {
      L(g, [[0.055, 0], [0.055, 0.02], [0.04, 0.04], [0.035, 0.1]], 10);
      g.prism([[-0.04, 0.08], [0.03, 0.08], [0.02, 0.14], [0.07, 0.15], [0.08, 0.18], [0.02, 0.25], [0.0, 0.28], [-0.03, 0.25], [-0.06, 0.18]], -0.025, 0.025, { bevel: 0.01 });
    });
  });
  T('crown', [0.22, 0.24, 0.22], (g) => {
    const y = plinthB(g, 0.08, 0.08, 'minor_ebony', true);
    g.lathe([[0.08, 0], [0.085, 0.05], [0.078, 0.05], [0.074, 0]], { y, seg: 16 });
    for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; g.cyl(Math.cos(a) * 0.082, y + 0.045, Math.sin(a) * 0.082, 0.018, 0, 0.07, 4, 0); }
    for (let i = 0; i < 2; i++) g.tube(circ(0, y + 0.05, 0.08, 8, 0, PI, 0.1).map((p) => (i ? [0, p[1], p[0]] : [p[0], p[1], 0])), 0.006, { seg: 4 });
    g.ball(0, y + 0.155, 0, 0.014, 6);
  });
  T('casket', [0.3, 0.22, 0.2], (g) => {
    for (const i of [-1, 1]) for (const j of [-1, 1]) g.ball(i * 0.12, 0.015, j * 0.07, 0.016, 5);
    g.blk(0, 0.025, 0, 0.28, 0.11, 0.18, 0.01);
    g.in(0, 0.135, 0, HP, () => g.prism(circ(0, 0, 0.09, 8, PI, 0, 0.06), -0.14, 0.14, { smooth: true }));
    finial(g, 0, 0.19, 0, 0.04, 0.012, 6);
    if (!g.lod) { plain(g, 'minor_gem').c(0.1, 0.6, 0.3); boss(g, 0, 0.08, 0.09, 0.018, 0.018, 0.01, 6); g.c(1); }
  });
  T('medals', [0.4, 0.3, 0.2], (g) => {
    g.in(0, 0.02, 0.06, [-0.5, 0, 0], () => {
      plain(g, 'minor_walnut'); g.bb(0, 0.15, -0.015, 0.4, 0.3, 0.03, 0.008);
      plain(g, 'minor_velvet').c(0.12, 0.03, 0.035); g.vrect(-0.18, 0.02, 0.18, 0.28, 0.002); g.c(1);
      for (let i = 0; i < 4; i++) {
        const x = -0.135 + i * 0.09;
        plain(g, 'minor_cloth').c([[0.3, 0.04, 0.03], [0.04, 0.14, 0.07], [0.05, 0.08, 0.22], [0.4, 0.28, 0.07]][i]);
        g.face([x - 0.025, 0.26, 0.005], [x, 0.26, 0.005], [x + 0.008, 0.15, 0.005], [x - 0.008, 0.15, 0.005], [0, 0, 1]);
        g.face([x, 0.26, 0.006], [x + 0.025, 0.26, 0.006], [x + 0.008, 0.15, 0.006], [x - 0.008, 0.15, 0.006], [0, 0, 1]); g.c(1);
        if (i % 2) plain(g, i === 1 ? 'minor_silver' : 'minor_bronze'); else metal(g);
        zAxis(g, x, 0.12, 0.004, () => g.lathe([[0.036, 0], [0.036, 0.008], [0.028, 0.008], [0.026, 0.005], [0, 0.007]], { seg: 12 }));
        if (!g.lod) starRelief(g, x, 0.12, 0.01, 0.02, 5, 0.45, 0.006);
      }
    });
    plain(g, 'minor_walnut'); g.bb(0, 0.012, 0.02, 0.4, 0.024, 0.16, 0.005); g.bar([0, 0, -0.06], [0, 0.2, -0.05], 0.03, 0.02, 0.003);
  });
  T('bowlcup', [0.22, 0.2, 0.22], (g) => {
    L(g, [[0.05, 0], [0.05, 0.02], [0.03, 0.04], [0.08, 0.08], [0.105, 0.15], [0.11, 0.18], [0.102, 0.18], [0.08, 0.1], [0, 0.07]], 14, { rmod: flute(7, 0.05, 0.06, 0.16) });
  });
  T('column_t', [0.16, 0.55, 0.16], (g) => {
    const y = plinthB(g, 0.07, 0.1, 'minor_mahog');
    g.in(0, y, 0, () => {
      L(g, [[0.05, 0], [0.05, 0.02], [0.03, 0.04], [0.028, 0.25], [0.045, 0.28], [0.045, 0.3], [0.02, 0.31], [0.06, 0.36], [0.07, 0.42], [0.064, 0.42], [0, 0.35]], 12, { rmod: flute(6, 0.08, 0.03, 0.26) });
    });
  });
}

/** Small robed figure of height h. */
export function statuette(g, h, pose = 0) {
  const s = h / 1.8;
  g.in(0, 0, 0, 0, () => {
    const seg = g.lod ? 6 : 10;
    g.lathe(g.lod ? [[0.3, 0], [0.18, 1.0], [0.2, 1.4], [0.06, 1.5]] : [[0.3, 0], [0.27, 0.3], [0.2, 0.8], [0.16, 1.05], [0.19, 1.25], [0.21, 1.4], [0.08, 1.5], [0.06, 1.56]], { seg, smooth: true, rmod: (t, v) => 1 + 0.08 * (1 - v) * Math.sin(t * TAU * 5) });
    ell(g, 0, 1.66, 0.01, 0.1, 0.125, 0.11, 8);
    if (pose === 0) {
      limb(g, [[0.18, 1.38, 0], [0.34, 1.55, 0.05], [0.36, 1.85, 0.1]], 0.06, 0.04, 5, 2);
      g.rod([0.36, 1.8, 0.1], [0.4, 2.1, 0.14], 0.015, 0.008, 4, false);
      limb(g, [[-0.18, 1.38, 0], [-0.28, 1.12, 0.05], [-0.15, 1.05, 0.2]], 0.06, 0.045, 5, 2);
      g.lathe([[0.14, 1.72], [0.1, 1.78], [0.0, 2.05]], { seg: 8 });
    } else {
      limb(g, [[0.18, 1.38, 0], [0.3, 1.15, 0.12], [0.12, 1.15, 0.28]], 0.06, 0.045, 5, 2);
      limb(g, [[-0.18, 1.38, 0], [-0.3, 1.15, 0.12], [-0.12, 1.15, 0.28]], 0.06, 0.045, 5, 2);
      g.ball(0, 1.24, 0.3, 0.11, 8);
      ell(g, 0, 1.68, -0.04, 0.13, 0.15, 0.12, 8);
    }
  }, s);
}

// ------------------------------------------------------------------ sculpture
/** Smooth loft through elliptical sections [y, rx, rz, cx, cz]. mod(a, y) scales the radius. */
export function loft(g, S, o = {}) {
  const nu = o.nu || 32, nv = o.nv || 16, y0 = S[0][0], y1 = S[S.length - 1][0];
  const at = (y) => {
    let i = 0; while (i < S.length - 2 && y > S[i + 1][0]) i++;
    const a = S[i], b = S[i + 1], p = S[Math.max(0, i - 1)], q = S[Math.min(S.length - 1, i + 2)];
    const t = clamp((y - a[0]) / (b[0] - a[0]), 0, 1), out = [];
    for (let k = 1; k < 5; k++) { const A = a[k] || 0, B = b[k] || 0, P = p[k] || 0, Q = q[k] || 0; out.push(0.5 * (2 * A + (B - P) * t + (2 * P - 5 * A + 4 * B - Q) * t * t + (3 * A - P - 3 * B + Q) * t * t * t)); }
    return out;
  };
  const a0 = o.a0 ?? 0, a1 = o.a1 ?? TAU, full = !o.a1;
  return g.surf(nu, nv, (u, v) => {
    const a = lerp(a0, a1, u), y = lerp(y0, y1, v), [rx, rz, cx, cz] = at(y);
    const k = o.mod ? o.mod(a, y, v) : 1;
    const yy = o.hem ? y + o.hem(a) * (1 - v) * (1 - v) : y;
    return [cx + Math.sin(a) * Math.max(0, rx) * k, yy, cz + Math.cos(a) * Math.max(0, rz) * k];
  }, { wrap: full, twoSided: !!o.two, ao: o.ao });
}

/** Life-size robed statue, about 1.85 m, facing +Z. */
export function statue(g, pose = 0, o = {}) {
  const lo = g.lod > 0, nu = lo ? 14 : 48, nv = lo ? 6 : 22;
  const fold = (a, y) => { const k = clamp(1.1 - y / 1.15, 0, 1); return k * (0.075 * Math.sin(a * 9 + y * 1.2 + 0.6 * Math.sin(a * 2)) + 0.04 * Math.sin(a * 14 - y * 2.5) + 0.03 * Math.sin(a * 5 + 1)); };
  const body = [[0, 0.27, 0.2, 0.02, 0], [0.06, 0.275, 0.205, 0.02, 0], [0.3, 0.24, 0.18, 0.025, 0.01], [0.55, 0.215, 0.16, 0.03, 0.02], [0.85, 0.19, 0.135, 0.02, 0.01], [1.05, 0.155, 0.11, 0.005, 0], [1.2, 0.17, 0.12, -0.005, 0.01], [1.33, 0.195, 0.125, -0.01, 0.01], [1.41, 0.2, 0.11, -0.01, 0], [1.46, 0.14, 0.085, -0.01, 0], [1.5, 0.065, 0.06, -0.01, 0.01], [1.6, 0.05, 0.052, -0.01, 0.02]];
  // knee pushing through the cloth
  const knee = (a, y) => 0.16 * Math.exp(-((a - 0.55) ** 2) * 6 - ((y - 0.55) ** 2) * 14);
  loft(g, body, { nu, nv, mod: (a, y) => { const s = Math.atan2(Math.sin(a), Math.cos(a)); return 1 + fold(a, y) + knee(s, y) + (y > 1.05 && y < 1.3 ? 0.02 * Math.sin(a * 11) * (1.3 - y) * 4 : 0); }, ao: (u, v, p) => clamp(0.82 + fold(u * TAU, p[1]) * 3.2, 0.5, 1) * (0.75 + 0.25 * Math.min(1, p[1] / 0.8)) });
  // feet
  for (const [x, z, r] of [[0.13, 0.2, 0.3], [-0.1, 0.17, -0.2]]) ell(g, x, 0.035, z, 0.05, 0.04, 0.1, 8, r);
  // mantle wrapped from the left shoulder across the back and gathered at the hip
  const mf = (u, v) => 0.5 * Math.sin(u * 34 + v * 3) + 0.3 * Math.sin(u * 21 - v * 5) + 0.2 * Math.sin(u * 55);
  g.surf(lo ? 10 : 40, lo ? 5 : 16, (u, v) => {
    const a = lerp(1.0 + v * 0.5, TAU - 0.75 - v * 0.3, u);
    const top = 1.47, hem = 0.1 + 0.25 * Math.pow(Math.abs(u - 0.45) * 2, 2) * (u > 0.45 ? 1.6 : 0.6);
    const y = lerp(hem, top, v);
    const sh = smoothstep(1.36, 1.5, y);
    const rx = lerp(0.34, 0.235, smoothstep(0, 1.3, y)) * (1 - sh * 0.55), rz = lerp(0.27, 0.165, smoothstep(0, 1.2, y)) * (1 - sh * 0.45);
    const k = 1 + 0.1 * mf(u, v) * (1 - v * 0.75);
    return [Math.sin(a) * rx * k, y, Math.cos(a) * rz * k - 0.01];
  }, { twoSided: true, ao: (u, v) => clamp(0.78 + 0.25 * mf(u, v), 0.5, 1) });
  // rolled edge of the mantle over the shoulders
  if (!lo) {
    const edge = curve(16, (t) => { const a = lerp(1.5, TAU - 1.05, t); return [Math.sin(a) * 0.15, 1.455 + 0.02 * Math.sin(t * PI), Math.cos(a) * 0.11 - 0.01]; });
    g.tube(edge, 0.03, { seg: 6 });
    // sash across the chest
    const sash = curve(10, (t) => { const a = lerp(-1.3, 1.4, t); return [Math.sin(a) * 0.2, lerp(1.42, 1.02, t), Math.cos(a) * 0.14 + 0.012]; });
    g.tube(sash, (t) => 0.035 + 0.01 * Math.sin(t * 9), { seg: 6 });
    // girdle
    g.tube(curve(20, (t) => { const a = t * TAU; return [Math.sin(a) * 0.162, 1.04 - 0.03 * Math.max(0, Math.cos(a)), Math.cos(a) * 0.118]; }), 0.016, { seg: 5 });
    limb(g, [[-0.04, 1.01, 0.125], [-0.06, 0.8, 0.16], [-0.05, 0.5, 0.19]], 0.014, 0.012, 5); ell(g, -0.05, 0.47, 0.195, 0.025, 0.045, 0.025, 6);
  }
  g.in(-0.01, 1.68, 0.03, [0.08, o.turn ?? (pose === 1 ? 0.35 : -0.2), 0.04], () => head(g, o), 1.08);
  const arm = (pts) => {
    ell(g, pts[0][0] * 0.95, pts[0][1], pts[0][2], 0.075, 0.07, 0.075, 10);
    limb(g, pts, 0.065, 0.06, lo ? 6 : 12, 4, (t) => 0.064 - 0.016 * t + (t > 0.6 ? (t - 0.6) * 0.09 : 0));
    const e = pts[pts.length - 1], p = pts[pts.length - 2], d = [e[0] - p[0], e[1] - p[1], e[2] - p[2]], l = Math.hypot(...d);
    // hanging sleeve
    if (!lo) { const m = [lerp(p[0], e[0], 0.6), lerp(p[1], e[1], 0.6), lerp(p[2], e[2], 0.6)]; spindle(g, [m[0], m[1] + 0.02, m[2]], [m[0] * 1.02, m[1] - 0.24, m[2] - 0.04], 0.06, 8, { peak: 0.35, sx: 0.6 }); }
    const h = [e[0] + (d[0] / l) * 0.07, e[1] + (d[1] / l) * 0.07, e[2] + (d[2] / l) * 0.07];
    spindle(g, [e[0] - (d[0] / l) * 0.02, e[1] - (d[1] / l) * 0.02, e[2] - (d[2] / l) * 0.02], [e[0] + (d[0] / l) * 0.14, e[1] + (d[1] / l) * 0.14, e[2] + (d[2] / l) * 0.14], 0.036, 8, { sz: 0.7 });
    return h;
  };
  if (pose === 0) {
    const hnd = arm([[0.19, 1.39, 0], [0.29, 1.15, 0.05], [0.34, 1.2, 0.24]]);
    g.rod([hnd[0], 0, hnd[2]], [hnd[0], 1.95, hnd[2]], 0.02, 0.017, 8); g.lathe([[0.02, 1.9], [0.04, 1.93], [0.025, 1.95], [0.05, 1.98], [0.03, 2.0]], { x: hnd[0], z: hnd[2], seg: 10 }); g.ball(hnd[0], 2.05, hnd[2], 0.055, 12);
    arm([[-0.2, 1.39, 0], [-0.27, 1.13, 0.06], [-0.13, 1.12, 0.22]]);
    g.in(-0.05, 1.22, 0.24, [0.3, 0.3, 0.15], () => { g.bb(0, 0, 0, 0.23, 0.3, 0.07, 0.012); g.bb(0, 0, 0.036, 0.16, 0.22, 0.01, 0.004); g.bb(-0.115, 0, 0, 0.02, 0.3, 0.08, 0.008); });
  } else if (pose === 1) {
    const hnd = arm([[0.19, 1.39, 0], [0.38, 1.47, 0.12], [0.48, 1.68, 0.24]]);
    if (o.cup) g.in(hnd[0], hnd[1] + 0.03, hnd[2], () => { g.lathe([[0.06, 0], [0.05, 0.015], [0.015, 0.05], [0.025, 0.08], [0.015, 0.11], [0.07, 0.15], [0.09, 0.24], [0.1, 0.28], [0.085, 0.28], [0, 0.18]], { seg: 14 }); for (const s of [-1, 1]) limb(g, [[s * 0.09, 0.26, 0], [s * 0.14, 0.29, 0], [s * 0.13, 0.2, 0], [s * 0.06, 0.15, 0]], 0.01, 0.01, 5); });
    else g.rod(hnd, [hnd[0] + 0.08, hnd[1] + 0.3, hnd[2] + 0.1], 0.012, 0.006, 5);
    arm([[-0.2, 1.39, 0], [-0.28, 1.13, 0.02], [-0.22, 1.0, 0.16]]);
  } else {
    for (const s of [-1, 1]) arm([[s * 0.195, 1.39, 0], [s * 0.27, 1.15, 0.1], [s * 0.13, 1.14, 0.27]]);
    g.ball(0, 1.27, 0.31, 0.12, 16);
    if (!lo) g.in(0, 1.27, 0.31, [0.4, 0, 0.3], () => g.torus(0, 0, 0, 0.15, 0.008, 20, 4));
  }
}
export function head(g, o = {}) {
  const lo = g.lod > 0;
  // cranium, face and jaw as one sculpted form
  const S = [[-0.125, 0.012, 0.015, 0, 0.06], [-0.11, 0.04, 0.045, 0, 0.045], [-0.07, 0.066, 0.08, 0, 0.02], [-0.02, 0.078, 0.098, 0, 0.008], [0.03, 0.083, 0.104, 0, 0], [0.08, 0.08, 0.1, 0, -0.008], [0.12, 0.055, 0.07, 0, -0.01], [0.14, 0.005, 0.005, 0, -0.01]];
  const feat = (a, y) => {
    const s = Math.atan2(Math.sin(a), Math.cos(a)), ax = Math.abs(s);
    const G = (da, dy, wa, wy) => Math.exp(-((ax - da) ** 2) / wa - ((y - dy) ** 2) / wy);
    return 1 - 0.07 * G(0.4, 0.012, 0.03, 0.0003) + 0.04 * G(0.35, 0.04, 0.08, 0.0003) + 0.04 * G(0.6, -0.02, 0.06, 0.0006) + 0.16 * G(0, -0.015, 0.012, 0.0008) + 0.03 * G(0, -0.062, 0.05, 0.0001);
  };
  loft(g, S, { nu: lo ? 10 : 32, nv: lo ? 6 : 18, mod: lo ? null : feat, ao: lo ? null : (u, v, p) => { const s = Math.abs(Math.atan2(Math.sin(u * TAU), Math.cos(u * TAU))); return 1 - 0.45 * Math.exp(-((s - 0.4) ** 2) / 0.03 - ((p[1] - 0.012) ** 2) / 0.0003); } });
  if (!lo) {
    spindle(g, [0, 0.03, 0.1], [0, -0.035, 0.128], 0.014, 6, { peak: 0.8 });
    for (const s of [-1, 1]) { ell(g, s * 0.082, 0, -0.008, 0.012, 0.03, 0.02, 6); ell(g, s * 0.032, 0.012, 0.09, 0.014, 0.008, 0.008, 6); }
  }
  if (o.beard) {
    loft(g, [[-0.36, 0.004, 0.004, 0, 0.13], [-0.28, 0.035, 0.025, 0, 0.12], [-0.17, 0.065, 0.045, 0, 0.1], [-0.09, 0.08, 0.06, 0, 0.065], [-0.04, 0.08, 0.06, 0, 0.045], [-0.02, 0.075, 0.05, 0, 0.03]].map((q) => (o.short ? [q[0] * 0.55, ...q.slice(1)] : q)), { nu: lo ? 8 : 24, nv: lo ? 4 : 10, mod: (a, y) => 1 + 0.1 * Math.sin(a * 10 + y * 20), ao: (u) => 0.75 + 0.25 * Math.sin(u * TAU * 10) });
    for (const s of [-1, 1]) spindle(g, [0, -0.04, 0.112], [s * 0.065, -0.09, 0.095], 0.015, 6);
  }
  if (o.hat) g.in(0, 0.07, -0.005, [-0.14, 0, 0.06], () => {
    g.lathe([[0.09, -0.01], [0.16, -0.015], [0.185, 0.0], [0.16, 0.012], [0.105, 0.03]], { seg: 20, smooth: true, rmod: (t, v) => 1 + 0.04 * Math.sin(t * TAU * 3) * (v < 0.8 ? 1 : 0) });
    limb(g, [[0, 0.02, 0], [0, 0.13, -0.01], [0.01, 0.24, -0.04], [0.04, 0.32, -0.1], [0.07, 0.34, -0.16]], 0.105, 0.005, 16, 4, (t) => 0.106 * Math.pow(1 - t, 1.15) + 0.004 + 0.006 * Math.sin(t * 18) * (1 - t));
    g.torus(0, 0.045, 0, 0.1, 0.012, 16, 4);
  });
  else if (o.hood) {
    loft(g, [[-0.24, 0.2, 0.16, 0, -0.03], [-0.14, 0.14, 0.14, 0, -0.03], [-0.02, 0.125, 0.145, 0, -0.02], [0.09, 0.115, 0.135, 0, -0.02], [0.16, 0.07, 0.1, 0, -0.04], [0.2, 0.01, 0.03, 0, -0.08]], { nu: lo ? 8 : 20, nv: lo ? 4 : 10, a0: 0.85, a1: TAU - 0.85, two: true, mod: (a, y) => 1 + 0.05 * Math.sin(a * 8) * clamp(-y * 5, 0, 1) });
  } else {
    loft(g, [[-0.06, 0.07, 0.07, 0, -0.04], [0.02, 0.092, 0.108, 0, -0.022], [0.08, 0.09, 0.11, 0, -0.015], [0.13, 0.06, 0.075, 0, -0.012], [0.152, 0.005, 0.005, 0, -0.01]], { nu: lo ? 8 : 24, nv: lo ? 4 : 8, mod: (a, y) => 1 + 0.04 * Math.sin(a * 13 + y * 30), hem: (a) => 0.13 * Math.max(0, Math.cos(a)) ** 2 });
    if (o.long !== false && !o.beard) loft(g, [[-0.3, 0.13, 0.1, 0, -0.06], [-0.15, 0.115, 0.11, 0, -0.04], [0.0, 0.095, 0.11, 0, -0.025], [0.06, 0.09, 0.1, 0, -0.02]], { nu: lo ? 8 : 20, nv: 6, a0: 1.2, a1: TAU - 1.2, two: true, mod: (a, y) => 1 + 0.07 * Math.sin(a * 16 + y * 12) });
    if (o.wreath && !lo) for (let i = 0; i < 14; i++) { const a = 0.4 + (i / 13) * (TAU - 0.8); g.in(Math.sin(a) * 0.095, 0.075, Math.cos(a) * 0.112 - 0.015, a, () => leaf(g, 0, 0, 0, a < PI ? 2.6 : 0.5, 0.05, 0.014, 0.01, 2)); }
  }
}
export function bustG(g, o = {}) {
  g.lathe([[0.1, 0], [0.1, 0.03], [0.06, 0.06], [0.05, 0.1], [0.09, 0.14]], { seg: 12 });
  g.in(0, 0.13, 0, 0, () => g.lathe([[0.08, 0], [0.16, 0.06], [0.22, 0.14], [0.23, 0.2], [0.16, 0.25], [0.06, 0.29], [0.055, 0.36]], { seg: 14, smooth: true, rmod: (t, v) => 1 + (v < 0.6 ? 0.04 * Math.sin(t * TAU * 6 + v * 8) : 0) }), [1, 1, 0.55]);
  g.in(0, 0.55, 0.01, [0.05, o.turn ?? 0.25, 0], () => head(g, o), 1.15);
}

// ------------------------------------------------------------------ furniture
function leg4(hx, hz, f) { for (const i of [-1, 1]) for (const j of [-1, 1]) f(i * hx, j * hz, i, j); }

export function chairG(g, mat = 'minor_oak', o = {}) {
  g.m(mat);
  g.bb(0, 0.44, 0, 0.44, 0.04, 0.42, 0.012);
  leg4(0.19, 0.18, (x, z, i, j) => {
    if (j < 0) g.bar([x, 0, z - 0.03], [x, 0.98, z - 0.02], 0.04, 0.04, 0.008);
    else if (g.lod || o.plain) g.bx(x - 0.02, 0, z - 0.02, x + 0.02, 0.43, z + 0.02, 'yY'); else turned(g, x, 0, z, 0.43, 0.022, 'slim', 6);
  });
  g.in(0, 0.9, -0.205, () => g.prism([[-0.21, -0.05], [0.21, -0.05], [0.21, 0.04], [0, 0.08], [-0.21, 0.04]], -0.015, 0.015, { bevel: 0.006 }));
  g.bx(-0.18, 0.58, -0.21, 0.18, 0.62, -0.19);
  if (!g.lod) {
    for (const x of [-0.1, 0, 0.1]) g.bx(x - 0.018, 0.62, -0.208, x + 0.018, 0.86, -0.192, 'yY');
    for (const x of [-0.19, 0.19]) g.bx(x - 0.012, 0.16, -0.19, x + 0.012, 0.185, 0.18, 'zZ');
    g.bx(-0.19, 0.22, 0.17, 0.19, 0.245, 0.19, 'xX');
  }
}
/** Two-seat school desk. Students sit on the +Z side facing -Z. */
export function deskG(g, mat = 'minor_oak', o = {}) {
  const w = 1.4, d = 0.6, h = 0.76;
  g.m(mat);
  g.bb(0, h - 0.02, 0, w, 0.04, d, 0.012);
  g.bb(0, h + 0.012, -d / 2 + 0.07, w - 0.04, 0.025, 0.12, 0.006); // pen ledge
  for (const s of [-1, 1]) {
    const x = s * (w / 2 - 0.1);
    if (o.iron) {
      g.m('minor_iron');
      g.in(x, 0, 0, HP, () => {
        bar2(g, smooth([[-0.26, 0.02], [-0.12, 0.2], [-0.08, 0.45], [-0.2, 0.72]], 3), 0.035, 0.03);
        bar2(g, smooth([[0.26, 0.02], [0.12, 0.2], [0.08, 0.45], [0.2, 0.72]], 3), 0.035, 0.03);
        if (!g.lod) ringV(g, 0, 0.36, 0, 0.08, 0.012, 10, 4);
        g.bb(0, 0.015, 0, 0.58, 0.03, 0.05, 0.006);
      });
      g.m(mat);
    } else {
      g.in(x, 0, 0, HP, () => g.prism([[-0.26, 0], [-0.1, 0], [-0.06, 0.06], [0.06, 0.06], [0.1, 0], [0.26, 0], [0.26, 0.08], [0.16, 0.16], [0.14, 0.5], [0.24, 0.62], [0.24, 0.72], [-0.24, 0.72], [-0.24, 0.62], [-0.14, 0.5], [-0.16, 0.16], [-0.26, 0.08]], -0.025, 0.025, { bevel: 0.008 }));
    }
  }
  g.bx(-w / 2 + 0.1, 0.56, -0.26, w / 2 - 0.1, 0.585, 0.2);
  g.bx(-w / 2 + 0.1, 0.3, -0.25, w / 2 - 0.1, 0.72, -0.23);
  g.bx(-0.012, 0.585, -0.23, 0.012, 0.72, 0.2, 'yYz');
  g.bx(-w / 2 + 0.1, 0.2, -0.02, w / 2 - 0.1, 0.26, 0.02, 'xX');
  if (!g.lod) for (const s of [-1, 1]) { g.m('minor_enamel').c(0.8).cyl(s * 0.55, h + 0.02, -d / 2 + 0.07, 0.022, 0.02, 0.015, 8); g.m('minor_ink').c(1).disc(s * 0.55, h + 0.036, -d / 2 + 0.07, 0.012, 6); }
}
export function tableG(g, w, d, h = 0.78, mat = 'minor_walnut', o = {}) {
  g.m(mat);
  g.bb(0, h - 0.025, 0, w, 0.05, d, 0.015);
  g.bx(-w / 2 + 0.03, h - 0.07, -d / 2 + 0.03, w / 2 - 0.03, h - 0.05, d / 2 - 0.03, 'Y');
  g.bx(-w / 2 + 0.08, h - 0.18, -d / 2 + 0.08, w / 2 - 0.08, h - 0.07, d / 2 - 0.08, 'Y');
  const lx = w / 2 - 0.12, lz = d / 2 - 0.12;
  leg4(lx, lz, (x, z) => { turned(g, x, 0, z, h - 0.18, o.lr || 0.04, 'leg', 8); g.bx(x - 0.045, h - 0.2, z - 0.045, x + 0.045, h - 0.07, z + 0.045, 'Y'); });
  if (o.stretch !== false) { for (const s of [-1, 1]) g.bb(s * lx, 0.14, 0, 0.04, 0.05, lz * 2, 0.008); g.bb(0, 0.14, 0, lx * 2, 0.05, 0.04, 0.008); }
  if (o.drawers) for (let i = 0; i < o.drawers; i++) { const dw = (w - 0.36) / o.drawers, x = -w / 2 + 0.18 + dw * (i + 0.5); fbox(g, x - dw / 2 + 0.02, h - 0.17, d / 2 - 0.08, x + dw / 2 - 0.02, h - 0.08, d / 2 - 0.065, 0.006); g.m('minor_brass'); knob(g, x, h - 0.125, d / 2 - 0.065, 0.014); g.m(mat); }
}
/** Pedestal writing desk; the sitter is on the +Z side. */
export function writingDeskG(g, w = 1.8, d = 0.9, mat = 'minor_mahog', o = {}) {
  const h = 0.78, pw = 0.5;
  g.m(mat);
  g.bb(0, h - 0.025, 0, w, 0.05, d, 0.015);
  g.bx(-w / 2 + 0.02, h - 0.08, -d / 2 + 0.02, w / 2 - 0.02, h - 0.05, d / 2 - 0.02, 'Y');
  for (const s of [-1, 1]) {
    const x = s * (w / 2 - pw / 2 - 0.05);
    g.m(mat); g.blk(x, 0, 0, pw + 0.03, 0.1, d - 0.07, 0.012, { skip: 'y' }); g.blk(x, 0.1, 0, pw, h - 0.18, d - 0.1, 0.01, { skip: 'y' });
    for (let k = 0; k < 3; k++) { const y = 0.14 + k * 0.185; g.m(mat); fbox(g, x - pw / 2 + 0.04, y, d / 2 - 0.05, x + pw / 2 - 0.04, y + 0.16, d / 2 - 0.035, 0.008); g.m('minor_brass'); knob(g, x, y + 0.08, d / 2 - 0.035, 0.016); }
    g.m(mat); g.in(x, 0, -d / 2 + 0.05, PI, () => panel(g, 0, 0.4, 0, pw - 0.1, 0.5, 0.015));
  }
  g.m(mat); g.bx(-w / 2 + pw, 0.2, -d / 2 + 0.08, w / 2 - pw, h - 0.08, -d / 2 + 0.12);
  g.in(0, 0, -d / 2 + 0.08, PI, () => panel(g, 0, 0.45, 0, w - pw * 2 - 0.2, 0.4, 0.015));
  fbox(g, -w / 2 + pw + 0.08, h - 0.18, d / 2 - 0.08, w / 2 - pw - 0.08, h - 0.09, d / 2 - 0.05, 0.006); g.bx(-w / 2 + pw, h - 0.19, -0.2, w / 2 - pw, h - 0.08, d / 2 - 0.08, 'YZ');
  g.m('minor_leather').c(o.leather || [0.06, 0.16, 0.1]); g.hrect(-w / 2 + 0.1, -d / 2 + 0.1, w / 2 - 0.1, d / 2 - 0.1, h + 0.003); g.c(1);
}
export function benchG(g, w = 1.8, mat = 'minor_oakd', o = {}) {
  g.m(mat);
  g.bb(0, 0.42, 0, w, 0.05, 0.44, 0.012);
  const n = Math.max(2, Math.round(w / 1.4) + 1);
  for (let i = 0; i < n; i++) { const x = -w / 2 + 0.12 + ((w - 0.24) * i) / (n - 1); for (const s of [-1, 1]) turned(g, x, 0, s * 0.17, 0.4, 0.035, 'leg', 8); g.bb(x, 0.12, 0, 0.04, 0.05, 0.34, 0.008); }
  g.bb(0, 0.12, 0, w - 0.24, 0.05, 0.04, 0.008);
  g.bx(-w / 2 + 0.08, 0.32, 0.16, w / 2 - 0.08, 0.4, 0.19, 'Y');
  if (o.back) {
    for (const s of [-1, 1]) { g.bb(s * (w / 2 - 0.03), 0.55, -0.21, 0.06, 1.1, 0.06, 0.01); finial(g, s * (w / 2 - 0.03), 1.1, -0.21, 0.14, 0.035, 6); g.bb(s * (w / 2 - 0.03), 0.68, 0, 0.06, 0.04, 0.46, 0.012); turned(g, s * (w / 2 - 0.03), 0.44, 0.18, 0.23, 0.025, 'bal', 6); }
    g.bb(0, 0.75, -0.21, w - 0.1, 0.56, 0.03, 0.008);
    const k = Math.max(2, Math.round(w / 0.5)); for (let i = 0; i < k; i++) panel(g, -w / 2 + 0.06 + ((w - 0.12) * (i + 0.5)) / k, 0.76, -0.195, (w - 0.12) / k - 0.06, 0.42, 0.012);
  }
  if (o.cushion) { g.m('minor_velvet').c(o.cushion); g.soft(0, 0.48, 0.01, w - 0.12, 0.08, 0.4, 0.035, 0.012, 1); g.c(1); }
}
export function armchairG(g, mat = 'minor_walnut') {
  g.m(mat); leg4(0.3, 0.28, (x, z) => turned(g, x, 0, z, 0.2, 0.04, 'bal', 6));
  g.m('minor_hide').tintable(true);
  g.soft(0, 0.3, 0, 0.74, 0.24, 0.72, 0.05, 0, 1);
  g.soft(0, 0.45, 0.06, 0.52, 0.12, 0.58, 0.05, 0.02, 1);
  g.in(0, 0.75, -0.28, [-0.15, 0, 0], () => g.soft(0, 0, 0, 0.74, 0.8, 0.18, 0.07, 0.03, 1));
  for (const s of [-1, 1]) { g.soft(s * 0.33, 0.52, 0.02, 0.16, 0.3, 0.7, 0.06, 0, 1); g.rod([s * 0.34, 0.66, -0.3], [s * 0.34, 0.66, 0.38], 0.09, 0.09, 8); g.in(s * 0.33, 0.88, -0.18, () => g.soft(0, 0, 0, 0.12, 0.42, 0.3, 0.05, 0, 1)); }
  g.tintable(false);
}
export function throneG(g, mat = 'minor_oakd') {
  g.m(mat);
  g.bb(0, 0.43, 0, 0.6, 0.06, 0.54, 0.012);
  leg4(0.27, 0.24, (x, z, i, j) => { if (j < 0) { g.bb(x, 0.8, z, 0.07, 1.6, 0.07, 0.012); finial(g, x, 1.6, z, 0.2, 0.04, 6); } else { turned(g, x, 0, z, 0.7, 0.035, 'leg', 8); g.ball(x, 0.74, z, 0.04, 6); } });
  for (const s of [-1, 1]) { g.bb(s * 0.28, 0.7, 0, 0.07, 0.04, 0.52, 0.012); g.bb(s * 0.27, 0.15, 0, 0.04, 0.05, 0.46, 0.008); }
  g.prism(shift(opening('gothic', 0.5, 1.3, 6, 0.35), 0, 0.45), -0.27, -0.23, { bevel: 0.01 });
  finial(g, 0, 1.73, -0.25, 0.18, 0.035, 6);
  g.m('minor_uphol').tintable(true);
  g.soft(0, 0.49, 0.02, 0.5, 0.07, 0.48, 0.03, 0.01, 1);
  g.prism(shift(opening('gothic', 0.38, 1.0, 5, 0.28), 0, 0.6), -0.23, -0.2, { bevel: 0.012, back: false });
  g.tintable(false);
}

// ------------------------------------------------------------------ weapons
export function swordG(g, len = 1.0) { // point at origin, hilt up
  const b = len * 0.78;
  g.m('minor_steel'); g.in(0, 0, 0, 0, () => g.lathe([[0, 0], [0.022, 0.1], [0.03, b]], { seg: 4, flat: true }), [1, 1, 0.25]);
  g.m('minor_brass'); g.bb(0, b, 0, 0.22, 0.025, 0.03, 0.008); for (const s of [-1, 1]) g.ball(s * 0.11, b, 0, 0.018, 5);
  g.ball(0, len, 0, 0.028, 6);
  g.m('minor_leather').c(0.15, 0.08, 0.05).cyl(0, b, 0, 0.016, 0.014, len - b, 6, 0); g.c(1);
}
export function polearmG(g, kind = 0, len = 2.4) {
  g.m('minor_oak'); g.cyl(0, 0, 0, 0.018, 0.016, len - 0.3, 6, 0);
  g.m('minor_iron'); g.cyl(0, 0, 0, 0.02, 0.02, 0.1, 6, 0); g.cyl(0, len - 0.55, 0, 0.022, 0.02, 0.25, 6, 0);
  g.m('minor_steel');
  const y = len - 0.4;
  g.in(0, y, 0, 0, () => g.lathe([[0.02, 0], [0.04, 0.12], [0, 0.45]], { seg: 4, flat: true }), [1, 1, 0.3]);
  g.in(0, y - 0.05, 0, () => {
    if (kind === 1) { g.prism([[0, -0.1], [0.1, -0.08], [0.17, -0.18], [0.21, -0.08], [0.22, 0.02], [0.2, 0.12], [0.16, 0.2], [0.1, 0.1], [0, 0.1]], -0.006, 0.006); g.prism([[0, -0.04], [-0.15, -0.03], [0, 0.06]], -0.006, 0.006); }
    if (kind === 2) { g.prism([[-0.02, -0.05], [0.05, -0.05], [0.1, 0.15], [0.09, 0.35], [0.03, 0.55], [-0.02, 0.3], [-0.06, 0.22], [-0.03, 0.18]], -0.006, 0.006); }
    if (kind === 3) for (const s of [-1, 1]) g.prism([[0, -0.02], [s * 0.11, 0.1], [s * 0.05, 0.07], [0, 0.08]], -0.008, 0.008);
  });
}
export function helmG(g) {
  g.m('minor_steel');
  g.lathe([[0.13, 0], [0.11, 0.06], [0.115, 0.16], [0.1, 0.24], [0.05, 0.29], [0, 0.3]], { seg: 12, smooth: true });
  g.in(0, 0.13, 0.06, 0, () => g.lathe([[0.08, -0.07], [0.11, 0], [0.07, 0.08]], { seg: 8, arc: PI, phase: PI }), [1, 1, 1.1]);
  g.m('black'); g.bx(-0.07, 0.15, 0.1, 0.07, 0.165, 0.165, 'z');
  g.m('minor_brass'); g.torus(0, 0.05, 0, 0.115, 0.008, 12, 3);
}
/** Painted heater shield, centred, facing +Z. */
export function shieldG(g, name, w = 0.6, h = 0.75, rim = 'minor_steel') {
  const P = shieldPts(w, h, 7);
  g.m(rim); g.prism(P, -0.03, 0.01, { bevel: 0.012 });
  art(g, name);
  const k = 0.9, Q = P.map((p) => [p[0] * k, p[1] * k + h * 0.01]);
  g.fill(Q, 0.014, 1, (p) => [p[0] / (w * k) + 0.5, (p[1] - h * 0.01) / (h * k) + 0.5]);
}

// ------------------------------------------------------------------ registry
export function registerProps(K) {
  const D = (n, size, f, o = {}) => K.def('minor_' + n, f, { size, ...o });
  trophies(D);

  D('chair', [0.46, 1.0, 0.46], (g) => chairG(g), { seat: { kind: 'chair', h: 0.46 }, kind: 'seat' });
  D('chair_d', [0.46, 1.0, 0.46], (g) => chairG(g, 'minor_walnut'), { seat: { kind: 'chair', h: 0.46 }, kind: 'seat' });
  D('chair_old', [0.46, 1.0, 0.46], (g) => chairG(g, 'minor_dustwood', { plain: true }), { kind: 'seat' });
  D('desk', [1.4, 0.78, 0.6], (g) => deskG(g), { solid: { w: 1.4, d: 0.6, h: 0.76 } });
  D('desk_i', [1.4, 0.78, 0.6], (g) => deskG(g, 'minor_walnut', { iron: true }), { solid: { w: 1.4, d: 0.6, h: 0.76 } });
  D('desk_old', [1.4, 0.78, 0.6], (g) => deskG(g, 'minor_dustwood'));
  D('throne', [0.62, 1.8, 0.56], (g) => throneG(g), { seat: { kind: 'chair', h: 0.5 } });
  D('armchair', [0.85, 1.15, 0.8], (g) => armchairG(g), { seat: { kind: 'chair', h: 0.48 }, solid: { w: 0.75, d: 0.7, h: 0.9 } });
  D('stool', [0.38, 0.62, 0.38], (g) => { g.m('minor_oak'); g.bcyl(0, 0.58, 0, 0.18, 0.04, 0.012, 14, true); for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU + 0.78; g.rod([Math.cos(a) * 0.2, 0, Math.sin(a) * 0.2], [Math.cos(a) * 0.11, 0.59, Math.sin(a) * 0.11], 0.02, 0.022, 6, false); } g.torus(0, 0.22, 0, 0.165, 0.012, 12, 4); }, { seat: { kind: 'stool', h: 0.62 }, kind: 'seat' });

  // desk clutter sets, origin on the desk top in front of one student
  for (let v = 0; v < 4; v++) D('kit' + v, [0.6, 0.15, 0.4], (g, R) => {
    if (v !== 3) g.in(-0.03, 0, 0.05, (R() - 0.5) * 0.3, () => openBookG(g, 0.36, 0.25, R.pick(SPINES)));
    else { sheet(g, 0, 0.004, 0.05, 0.1); sheet(g, 0.08, 0.008, 0.02, -0.3); }
    if (v % 2 === 0) { g.in(0.2, 0, -0.12, 1.4 + R() * 0.4, () => { flatBook(g, 0.16, 0.04, 0.22, R.pick(SPINES)); g.in(0, 0.04, 0, 0.3, () => flatBook(g, 0.15, 0.035, 0.2, R.pick(SPINES))); }); }
    else sheet(g, 0.2, 0.004, -0.02, 0.5, 0.16, 0.22);
    g.m('minor_parch').rod([-0.25, 0.02, -0.14], [-0.02, 0.02, -0.16], 0.02, 0.02, 6);
    g.m('glass_dark').cyl(0.24, 0, 0.12, 0.025, 0.02, 0.04, 6);
    g.m('feather').c(0.7); spindle(g, [0.24, 0.03, 0.12], [0.3, 0.22, 0.06], 0.018, 4, { sz: 0.2, peak: 0.65 }); g.c(1);
  }, { dist: 24 });
  D('satchel', [0.4, 0.32, 0.16], (g) => {
    g.m('minor_leather').tintable(true); g.soft(0, 0.14, 0, 0.38, 0.28, 0.13, 0.04, 0.01, 1); g.c(0.8); g.bb(0, 0.2, 0.07, 0.38, 0.17, 0.015, 0.006); g.c(1);
    g.tube(curve(8, (t) => [lerp(-0.19, 0.19, t), 0.24 - Math.sin(t * PI) * 0.22, 0.02 + Math.sin(t * PI) * 0.2]), 0.012, { seg: 4 });
    g.tintable(false).m('minor_brass'); for (const s of [-1, 1]) g.bx(s * 0.1 - 0.015, 0.11, 0.075, s * 0.1 + 0.015, 0.15, 0.085);
  }, { kind: 'prop' });
  D('abacus', [0.34, 0.24, 0.1], (g) => {
    g.m('minor_walnut'); g.blk(0, 0, 0, 0.36, 0.02, 0.1, 0.005); for (const s of [-1, 1]) g.blk(s * 0.16, 0, 0, 0.02, 0.24, 0.03, 0.004); g.bb(0, 0.235, 0, 0.34, 0.02, 0.03, 0.004);
    for (let r = 0; r < 4; r++) { const y = 0.06 + r * 0.045; g.m('minor_brass').c(1).rod([-0.15, y, 0], [0.15, y, 0], 0.003, 0.003, 3, false); g.m('minor_enamel').c(r % 2 ? [0.5, 0.08, 0.06] : [0.1, 0.2, 0.5]); for (let i = 0; i < 7; i++) { const x = i < 3 + r ? -0.135 + i * 0.024 : 0.135 - (6 - i) * 0.024; g.bx(x - 0.01, y - 0.014, -0.014, x + 0.01, y + 0.014, 0.014); } }
    g.c(1);
  }, { dist: 22, kind: 'prop' });

  // sculpture
  D('bust', [0.5, 0.72, 0.3], (g) => { g.m('minor_marble'); bustG(g, { beard: true }); }, { kind: 'prop' });
  D('bust2', [0.5, 0.72, 0.3], (g) => { g.m('minor_marble'); bustG(g, { turn: -0.3 }); }, { kind: 'prop' });
  D('bust3', [0.5, 0.9, 0.4], (g) => { g.m('minor_bronze'); bustG(g, { hat: true, beard: true, turn: 0.1 }); }, { kind: 'prop' });
  D('pedestal', [0.5, 1.15, 0.5], (g) => {
    g.m('minor_marbled'); g.blk(0, 0, 0, 0.5, 0.12, 0.5, 0.015, { skip: 'y' }); g.blk(0, 0.12, 0, 0.44, 0.06, 0.44, 0.02);
    g.m('minor_marbler'); g.lathe([[0.2, 0.18], [0.2, 0.22], [0.16, 0.26], [0.15, 1.0], [0.19, 1.04], [0.19, 1.08]], { seg: 16, rmod: (t, v, y) => (y > 0.25 && y < 1.01 ? 1 + 0.05 * Math.cos(t * TAU * 8) : 1) });
    g.m('minor_marbled'); g.blk(0, 1.08, 0, 0.46, 0.07, 0.46, 0.015);
  }, { solid: { w: 0.5, d: 0.5, h: 1.8 } });

  // vessels
  D('vase', [0.36, 0.6, 0.36], (g) => {
    g.m('minor_enamel').c(0.9, 0.9, 0.86); g.lathe([[0.08, 0], [0.09, 0.03], [0.08, 0.05], [0.15, 0.2], [0.17, 0.32], [0.12, 0.44], [0.06, 0.5], [0.06, 0.56], [0.09, 0.6], [0.08, 0.6], [0.04, 0.52], [0, 0.5]], { seg: 16, crease: 60 });
    g.tintable(true); g.lathe([[0.153, 0.2], [0.173, 0.32], [0.15, 0.38]], { seg: 16, rmod: (t) => 1.01 }); g.lathe([[0.093, 0.03], [0.1, 0.08]], { seg: 16, rmod: () => 1.02 }); g.cyl(0, 0.51, 0, 0.063, 0.063, 0.04, 16, 0); g.tintable(false); g.c(1);
  }, { color: [0.7, 0.7, 0.75] });
  D('amphora', [0.4, 0.7, 0.4], (g) => {
    g.m('terracotta'); g.lathe([[0.06, 0], [0.08, 0.03], [0.06, 0.06], [0.16, 0.3], [0.17, 0.42], [0.07, 0.54], [0.06, 0.66], [0.09, 0.7], [0.07, 0.7], [0, 0.6]], { seg: 14, crease: 60 });
    for (const s of [-1, 1]) handle(g, s, [[0.06, 0.64], [0.15, 0.66], [0.17, 0.55], [0.14, 0.47]], 0.015);
    g.m('minor_ink'); g.lathe([[0.168, 0.36], [0.173, 0.42], [0.16, 0.45]], { seg: 14, rmod: () => 1.01 });
  }, { color: [0.4, 0.18, 0.1] });

  // arms
  D('sword', [0.24, 1.0, 0.05], (g) => swordG(g), { kind: 'prop' });
  D('helm', [0.26, 0.3, 0.32], (g) => helmG(g), { kind: 'prop' });
  for (let i = 0; i < 8; i++) D('arms' + i, [0.6, 0.75, 0.06], (g) => shieldG(g, 'arms' + i), { dist: 50 });

  // storage & oddments
  D('crate', [0.8, 0.7, 0.7], (g) => {
    g.m('minor_dustwood').c(0.8); g.blk(0, 0.01, 0, 0.76, 0.66, 0.66, 0.01, { skip: 'y' }); g.c(1);
    for (const s of [-1, 1]) { for (const y of [0.05, 0.63]) { g.bb(0, y, s * 0.34, 0.8, 0.09, 0.03, 0.006); g.bb(s * 0.39, y, 0, 0.03, 0.09, 0.7, 0.006); } for (const t of [-1, 1]) g.bb(t * 0.35, 0.34, s * 0.34, 0.09, 0.6, 0.028, 0.006); g.bar([-0.32, 0.1, s * 0.34], [0.32, 0.58, s * 0.34], 0.08, 0.025, 0.005, [0, 0, 1]); }
  }, { solid: { w: 0.8, d: 0.7, h: 0.7 }, kind: 'prop' });
  D('trunk', [0.9, 0.5, 0.5], (g) => {
    g.m('minor_leather').tintable(true); g.blk(0, 0, 0, 0.9, 0.34, 0.5, 0.02, { skip: 'y' }); g.blk(0, 0.345, 0, 0.91, 0.15, 0.51, 0.03); g.tintable(false);
    g.m('minor_oak'); for (const x of [-0.25, 0.25]) g.bb(x, 0.25, 0, 0.05, 0.505, 0.52, 0.005);
    g.m('minor_brass'); for (const i of [-1, 1]) for (const j of [-1, 1]) for (const y of [0.04, 0.46]) g.bb(i * 0.42, y, j * 0.22, 0.08, 0.08, 0.08, 0.01); g.bb(0, 0.34, 0.258, 0.08, 0.1, 0.015, 0.005);
  }, { solid: { w: 0.9, d: 0.5, h: 0.5 }, kind: 'prop' });
  D('files', [0.5, 0.3, 0.36], (g, R) => { // stack of ledgers and folders
    let y = 0; for (let i = 0; i < 6; i++) { const t = 0.03 + R() * 0.03; g.in((R() - 0.5) * 0.05, y, (R() - 0.5) * 0.04, (R() - 0.5) * 0.4, () => flatBook(g, 0.26, t, 0.34, [[0.3, 0.24, 0.14], [0.2, 0.1, 0.06], [0.12, 0.14, 0.1], [0.35, 0.3, 0.22]][i % 4])); y += t; }
  }, { kind: 'book' });
  D('papers', [0.3, 0.12, 0.36], (g, R) => { for (let i = 0; i < 6; i++) g.in((R() - 0.5) * 0.03, i * 0.018, (R() - 0.5) * 0.03, (R() - 0.5) * 0.3, () => { g.m('pages').c(0.75 + R() * 0.2).bx(-0.11, 0, -0.15, 0.11, 0.017, 0.15, 'y'); }); g.c(1); sheet(g, 0, 0.11, 0, 0.2); }, { dist: 20 });
  D('scrolls', [0.4, 0.16, 0.36], (g, R) => { let k = 0; for (let r = 0; r < 3; r++) for (let i = 0; i < 4 - r; i++) { const x = (i - (3 - r) / 2) * 0.065, y = 0.032 + r * 0.056, z = (R() - 0.5) * 0.06; g.m('minor_parch').c(0.8 + R() * 0.2).rod([x, y, z - 0.17], [x, y, z + 0.17], 0.032, 0.032, 7); g.m(k++ % 2 ? 'wool_red' : 'wool_green').c(1).rod([x, y, z - 0.012], [x, y, z + 0.012], 0.034, 0.034, 7, false); } });
  D('bone', [0.9, 0.16, 0.2], (g) => {
    g.m('minor_bone');
    limb(g, [[-0.38, 0.06, 0], [-0.15, 0.055, 0.025], [0.15, 0.05, 0.02], [0.38, 0.055, -0.01]], 0.04, 0.04, 10, 4, (t) => 0.027 + 0.03 * Math.pow(Math.abs(t - 0.5) * 2, 2.5));
    // head and trochanter at one end, paired condyles at the other
    spindle(g, [-0.36, 0.06, 0], [-0.45, 0.07, 0.06], 0.04, 8); ell(g, -0.45, 0.07, 0.065, 0.048, 0.046, 0.048, 10);
    ell(g, -0.41, 0.06, -0.04, 0.05, 0.04, 0.035, 8);
    ell(g, 0.41, 0.055, 0.025, 0.05, 0.045, 0.035, 10); ell(g, 0.415, 0.055, -0.045, 0.048, 0.043, 0.033, 10);
  }, { kind: 'prop' });
  D('rib', [0.7, 0.08, 0.4], (g) => { g.m('minor_bone').c(0.85); g.in(0, 0, 0, 0, () => limb(g, [[-0.35, 0.06, -0.15], [-0.15, 0.08, 0.08], [0.1, 0.07, 0.15], [0.35, 0.05, 0.05]], 0.028, 0.012, 6, 4), [1, 0.5, 1]); ell(g, -0.35, 0.03, -0.15, 0.03, 0.022, 0.03, 6); }, { kind: 'prop' });
  D('covered', [1.1, 1.25, 1.1], (g) => dustSheet(g, 'chair', 1), { solid: { w: 0.9, d: 0.9, h: 1.15 } });
  D('covered2', [1.0, 2.1, 0.9], (g) => dustSheet(g, 'tall', 2), { solid: { w: 0.8, d: 0.7, h: 2.0 } });
  D('covered3', [2.2, 1.05, 1.2], (g) => dustSheet(g, 'table', 3), { solid: { w: 1.9, d: 0.95, h: 0.85 } });
  D('covered4', [2.1, 1.2, 1.1], (g) => dustSheet(g, 'sofa', 4), { solid: { w: 1.9, d: 0.9, h: 1.0 } });
}

// Shrouded furniture: footprint, and the height of the hidden top across it (x, z in -1..1).
const SHROUD = {
  chair: { w: 0.85, d: 0.85, top: (x, z) => Math.max(0.46, 1.12 - Math.max(0, z + 0.55) * 1.5, 0.7 - Math.max(0, 0.6 - Math.abs(x)) * 1.6) },
  sofa: { w: 1.9, d: 0.85, top: (x, z) => Math.max(0.45, 0.98 - Math.max(0, z + 0.55) * 1.4, 0.66 - Math.max(0, 0.82 - Math.abs(x)) * 3) },
  table: { w: 1.9, d: 0.95, top: (x, z) => 0.8 + 0.22 * Math.exp(-(((x + 0.45) * 3.2) ** 4) - ((z * 1.8) ** 4)) + 0.3 * Math.exp(-(((x - 0.5) * 5) ** 2) - (z * 2.5) ** 2) },
  tall: { w: 0.75, d: 0.6, top: (x, z) => 1.75 + 0.25 * Math.exp(-(x * x * 3 + z * z * 3)) },
};
/** Furniture under a dust sheet. */
export function dustSheet(g, kind = 'chair', seed = 1) {
  const F = SHROUD[kind] || SHROUD.chair, R = rng(seed * 77 + 5), ph = [R() * 6, R() * 6, R() * 6];
  const hx = F.w / 2, hz = F.d / 2, per = 2 * (F.w + F.d), nf = Math.round(per / 0.28);
  const nu = g.lod ? 20 : nf * 4, nv = g.lod ? 6 : 16, split = 0.6;
  // point on a rounded rectangle, parametrised evenly round the perimeter
  const rim = (u) => {
    const a = u * TAU, c = Math.cos(a), s = Math.sin(a), e = 0.32;
    return [Math.sign(c) * Math.abs(c) ** e, Math.sign(s) * Math.abs(s) ** e];
  };
  const fold = (u) => Math.sin(u * TAU * nf + ph[0]) * 0.6 + Math.sin(u * TAU * Math.round(nf * 0.45) + ph[1]) * 0.4;
  g.m('minor_sheet');
  g.surf(nu, nv, (u, v) => {
    const [px, pz] = rim(u), top = F.top(px * 0.92, pz * 0.92);
    const l = Math.hypot(px * hx, pz * hz) || 1, ox = (px * hx) / l, oz = (pz * hz) / l;
    if (v <= split) {
      const t = v / split, f = fold(u);
      const corner = Math.abs(px * pz) ** 3;
      const out = 0.03 + (1 - t) * 0.07 + Math.pow(1 - t, 5) * (0.12 + 0.2 * corner) + f * 0.045 * (1 - t * 0.9);
      const y = lerp(0.015, top - 0.06, t);
      return [px * hx + ox * out, y, pz * hz + oz * out];
    }
    const t = (v - split) / (1 - split);
    const sh = Math.min(1, t * 6);
    const x = px * (t < 0.17 ? 1 - t * 0.47 : 0.92 * (1 - (t - 0.17) / 0.83)), z = pz * (t < 0.17 ? 1 - t * 0.47 : 0.92 * (1 - (t - 0.17) / 0.83));

    const out = 0.03 * (1 - sh) + fold(u) * 0.0045 * (1 - sh);
    return [x * hx + ox * out, F.top(clamp(x, -0.92, 0.92), clamp(z, -0.92, 0.92)) - 0.06 * (1 - Math.sin(sh * HP)), z * hz + oz * out];
  }, { wrap: true, flip: true, ao: (u, v) => (v <= split ? clamp(0.62 + 0.3 * (v / split) + fold(u) * 0.16 * (1 - v / split), 0.4, 1) : 1) });
}
