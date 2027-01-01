// Mismatched seating for the staff room. Front faces +Z.
import { M, PI, HP, TAU, lerp, curve, smooth, qbez, latheZ, ringZ, gem, blob, pipe, turned, finial, panel, field, frame, rosette, scroll, beamSweep, pillow, opening, shift, archPts, offset2, rrect } from './common.js';

const four = (w, d, fn) => { for (const i of [-1, 1]) for (const j of [-1, 1]) fn((i * w) / 2, (j * d) / 2, i, j); };
const pad = (g, m, w, d, y, t = 0.06, z = 0) => { M(g, m); g.tintable(true); g.soft(0, y + t / 2, z, w, t, d, t * 0.45, 0.012, 1); g.tintable(false); };
const backPad = (g, m, w, h, y, z, t = 0.05) => { M(g, m); g.tintable(true); g.soft(0, y, z, w, h, t, t * 0.45, 0.012, 1); g.tintable(false); };
const stretch = (g, w, d, y, r = 0.014) => { for (const s of [-1, 1]) { g.rod([s * w / 2, y, -d / 2], [s * w / 2, y, d / 2], r, r, 5, false); } g.rod([-w / 2, y + 0.04, 0], [w / 2, y + 0.04, 0], r, r, 5, false); };
const twist = (g, x, y, z, h, r) => { const n = g.lod ? 1 : 10; g.lathe(curve(n, (t) => [r, t * h]), { x, y, z, seg: 8, smooth: true, rmod: g.lod ? null : (u, v) => 1 + 0.25 * Math.sin(u * TAU * 2 + v * h * 60) }); };
const cabriole = (g, x, z, h, i, j) => { g.tube(smooth([[x, h, z], [x + i * 0.04, h * 0.75, z + j * 0.04], [x, h * 0.3, z], [x + i * 0.03, 0.03, z + j * 0.03]], 3), (t) => lerp(0.035, 0.018, t), { seg: 6 }); blob(g, x + i * 0.03, 0.025, z + j * 0.03, 0.028); };

export const CHAIRS = {
  // Jacobean wainscot armchair
  wainscot: [0.62, 1.25, 0.55, 0.47, (g) => {
    M(g, 'dark'); g.bb(0, 0.43, 0, 0.56, 0.05, 0.5, 0.012);
    four(0.5, 0.44, (x, z, i, j) => { if (j > 0) turned(g, x, 0, z, 0.68, 0.03, 0); else { g.bb(x, 0.6, z, 0.055, 1.2, 0.055, 0.01); finial(g, x, 1.2, z, 0.03); } });
    for (const s of [-1, 1]) { g.bb(s * 0.26, 0.69, 0, 0.07, 0.035, 0.52, 0.012); g.bb(s * 0.25, 0.12, 0, 0.03, 0.04, 0.44, 0.006); }
    g.bb(0, 0.12, 0.22, 0.5, 0.04, 0.03, 0.006); g.bb(0, 0.37, 0.23, 0.5, 0.07, 0.025, 0.006);
    g.bb(0, 0.82, -0.23, 0.46, 0.62, 0.03, 0.008); panel(g, 0, 0.82, 0.44, 0.58, -0.215); g.in(0, 0, -0.245, PI, () => panel(g, 0, 0.82, 0.42, 0.56, 0));
    M(g, 'carve'); g.vrect(-0.13, 0.66, 0.13, 0.98, -0.195);
    M(g, 'dark'); g.prism([[-0.3, 1.12], [0.3, 1.12], [0.3, 1.18], [0.15, 1.2], [0, 1.3], [-0.15, 1.2], [-0.3, 1.18]], -0.25, -0.2, { bevel: 0.01 });
    pad(g, 'leather', 0.44, 0.4, 0.455, 0.04, 0.02);
  }],
  // tall gothic
  gothic: [0.56, 1.6, 0.52, 0.48, (g) => {
    M(g, 'ebony'); g.bb(0, 0.42, 0, 0.52, 0.06, 0.5, 0.012);
    four(0.47, 0.45, (x, z, i, j) => { g.bb(x, j < 0 ? 0.7 : 0.21, z, 0.05, j < 0 ? 1.4 : 0.42, 0.05, 0.008); if (j < 0) g.lathe([[0.035, 0], [0.035, 0.04], [0, 0.22]], { x, y: 1.4, z, seg: 4, phase: PI / 4 }); });
    stretch(g, 0.47, 0.45, 0.14);
    const P = shift(archPts('gothic', 0.42, 1.0, 6), 0, 0.5);
    g.band(P, offset2(P, 0.04), -0.25, -0.2);
    for (const s of [-1, 1]) { const Q = shift(archPts('lancet', 0.17, 0.62, 4), s * 0.1, 0.62); g.band(Q, offset2(Q, 0.02), -0.24, -0.215); }
    ringZ(g, 0, 1.33, -0.225, 0.07, 0.015, 12, 4);
    g.bb(0, 0.56, -0.225, 0.46, 0.08, 0.03, 0.006); g.bb(0, 1.245, -0.225, 0.4, 0.03, 0.025, 0.005); for (const s of [-1, 1]) g.bx(s * 0.1 - 0.008, 0.62, -0.232, s * 0.1 + 0.008, 1.1, -0.218, 'yY');
    pad(g, 'velvet', 0.46, 0.44, 0.45, 0.05);
  }],
  // Windsor hoop-back
  windsor: [0.56, 1.05, 0.52, 0.46, (g) => {
    M(g, 'dark2'); g.in(0, 0, 0, 0, () => g.lathe([[0, 0.42], [0.25, 0.42], [0.26, 0.44], [0.25, 0.46], [0, 0.455]], { seg: 16 }), [1.05, 1, 0.95]);
    four(0.3, 0.26, (x, z, i, j) => g.along([x + i * 0.08, 0, z + j * 0.08], [x, 0.43, z], (L) => turned(g, 0, 0, 0, L, 0.022, 2, 6)));
    stretch(g, 0.4, 0.36, 0.16);
    const hoop = curve(14, (t) => { const a = t * PI; return [Math.cos(a) * 0.24, 0.45 + Math.sin(a) * 0.6 + (t > 0 && t < 1 ? 0.1 * Math.sin(a) : 0), -0.14 - Math.sin(a) * 0.14]; });
    g.tube(hoop, 0.018, { seg: 6 });
    for (let i = 1; i < 10; i++) { if (i === 5) continue; const a = (i / 10) * PI, p = [Math.cos(a) * 0.24, 0.45 + Math.sin(a) * 0.7, -0.14 - Math.sin(a) * 0.14]; g.rod([p[0] * 0.75, 0.45, -0.17 + Math.abs(p[0]) * 0.2], p, 0.008, 0.007, 4, false); }
    g.in(0, 0.45, -0.17, [-0.16, 0, 0], () => g.prism([[-0.03, 0], [0.03, 0], [0.06, 0.3], [0.025, 0.55], [0.03, 0.7], [-0.03, 0.7], [-0.025, 0.55], [-0.06, 0.3]], -0.008, 0.008));
  }],
  // ladder back
  ladder: [0.48, 1.15, 0.46, 0.46, (g) => {
    M(g, 'walnut');
    four(0.4, 0.38, (x, z, i, j) => { turned(g, x, 0, z, j < 0 ? 1.1 : 0.45, 0.022, 1, 6); if (j < 0) finial(g, x, 1.1, z, 0.025, 6); });
    stretch(g, 0.4, 0.38, 0.15); g.rod([-0.2, 0.25, 0.19], [0.2, 0.25, 0.19], 0.014, 0.014, 5, false);
    for (let k = 0; k < 4; k++) { const y = 0.6 + k * 0.13; g.surf(8, 1, (u, v) => [lerp(-0.2, 0.2, u), y + v * 0.075 + Math.sin(u * PI) * 0.025, -0.19 - Math.sin(u * PI) * 0.04], { twoSided: true, facing: [0, 0, 1] }); }
    g.m('straw').c(0.55); g.bb(0, 0.44, 0, 0.44, 0.045, 0.42, 0.015); g.c(1);
  }],
  // barley-twist Carolean
  carolean: [0.54, 1.4, 0.52, 0.48, (g) => {
    M(g, 'walnut'); g.bb(0, 0.42, 0, 0.5, 0.06, 0.48, 0.01);
    four(0.44, 0.42, (x, z, i, j) => { twist(g, x, 0.05, z, j < 0 ? 1.2 : 0.6, 0.024); blob(g, x, 0.04, z, 0.035); if (j < 0) finial(g, x, 1.25, z, 0.03); });
    for (const s of [-1, 1]) beamSweep(g, smooth([[s * 0.23, 0.7, -0.21], [s * 0.25, 0.68, 0], [s * 0.24, 0.66, 0.24]], 3), 0.035, 0.06, [0, 1, 0]);
    g.prism([[-0.22, 0.14], [0.22, 0.14], [0.22, 0.2], [0.08, 0.22], [0, 0.3], [-0.08, 0.22], [-0.22, 0.2]], 0.2, 0.23);
    g.prism([[-0.24, 1.18], [0.24, 1.18], [0.2, 1.26], [0.08, 1.28], [0, 1.4], [-0.08, 1.28], [-0.2, 1.26]], -0.23, -0.19, { bevel: 0.01 });
    for (const s of [-1, 1]) scroll(g, s * 0.13, 1.27, -0.185, 0.05, 0.012, s, 0);
    g.bb(0, 0.6, -0.21, 0.44, 0.05, 0.03, 0.008);
    for (const s of [-1, 1]) g.bb(s * 0.14, 0.89, -0.21, 0.03, 0.58, 0.03, 0.006);
    g.m('wicker').c(0.5); g.bx(-0.13, 0.62, -0.215, 0.13, 1.18, -0.205); g.c(1);
    pad(g, 'velvet', 0.46, 0.44, 0.45, 0.05);
  }],
  // Chippendale with pierced splat
  splat: [0.54, 1.02, 0.5, 0.47, (g) => {
    M(g, 'mahog'); g.bb(0, 0.41, 0, 0.52, 0.06, 0.48, 0.01);
    four(0.46, 0.42, (x, z, i, j) => { if (j > 0) cabriole(g, x, z, 0.4, i, j); else beamSweep(g, [[x, 0, z - 0.06], [x, 0.42, z], [x * 0.95, 1.0, z - 0.07]], 0.04, 0.04, [1, 0, 0]); });
    g.in(0, 0.44, -0.21, [-0.12, 0, 0], () => {
      g.prism([[-0.25, 0.52], [0.25, 0.52], [0.27, 0.6], [0.12, 0.57], [0, 0.61], [-0.12, 0.57], [-0.27, 0.6]], -0.02, 0.02, { bevel: 0.008 });
      for (const s of [-1, 1]) { g.tube(smooth([[s * 0.03, 0, 0], [s * 0.05, 0.15, 0], [s * 0.1, 0.3, 0], [s * 0.04, 0.45, 0], [s * 0.05, 0.54, 0]], 3), 0.014, { seg: 4 }); g.tube(smooth([[0, 0.12, 0], [s * 0.06, 0.25, 0], [0, 0.36, 0], [s * 0.03, 0.5, 0]], 3), 0.009, { seg: 4 }); }
      g.bb(0, 0.02, 0, 0.14, 0.05, 0.04, 0.01);
    });
    pad(g, 'brocade', 0.5, 0.46, 0.43, 0.06);
  }],
  // curule / X-frame
  curule: [0.62, 0.95, 0.52, 0.47, (g) => {
    M(g, 'dark');
    for (const z of [-0.2, 0.2]) for (const s of [-1, 1]) beamSweep(g, smooth([[s * 0.28, 0.02, z], [s * 0.12, 0.14, z], [0, 0.24, z + s * 0.01], [-s * 0.2, 0.36, z], [-s * 0.28, 0.5, z], [-s * 0.3, 0.68, z]], 3), 0.04, 0.05, [0, 0, 1]);
    for (const s of [-1, 1]) { g.bb(s * 0.28, 0.025, 0, 0.06, 0.05, 0.52, 0.01); g.bb(s * 0.3, 0.69, 0, 0.07, 0.04, 0.54, 0.012); blob(g, s * 0.3, 0.69, 0.29, 0.035); g.bb(s * 0.24, 0.72, -0.23, 0.04, 0.5, 0.04, 0.008); finial(g, s * 0.24, 0.97, -0.23, 0.025); }
    g.rod([0, 0.24, -0.22], [0, 0.24, 0.22], 0.02, 0.02, 6);
    M(g, 'brass'); for (const z of [-0.225, 0.225]) blob(g, 0, 0.24, z, 0.03, 1, 1, 0.5);
    pad(g, 'leather', 0.5, 0.46, 0.42, 0.06); backPad(g, 'leather', 0.46, 0.24, 0.82, -0.23, 0.03);
    M(g, 'fringe'); g.bx(-0.23, 0.64, -0.235, 0.23, 0.7, -0.225);
  }],
  // studded leather library chair
  library: [0.56, 1.12, 0.54, 0.48, (g) => {
    M(g, 'mahog'); four(0.46, 0.44, (x, z, i, j) => (j > 0 ? turned(g, x, 0, z, 0.4, 0.03, 0) : g.bb(x, 0.2, z, 0.045, 0.4, 0.045, 0.008)));
    stretch(g, 0.46, 0.44, 0.15);
    M(g, 'leather'); g.tintable(true); g.soft(0, 0.43, 0, 0.54, 0.12, 0.52, 0.04, 0.012, 2);
    g.in(0, 0.45, -0.23, [-0.1, 0, 0], () => { g.soft(0, 0.36, 0, 0.5, 0.66, 0.08, 0.035, 0.015, 2); g.tintable(false); M(g, 'brass'); if (!g.lod) for (let i = 0; i < 9; i++) for (const s of [-1, 1]) gem(g, s * 0.22, 0.1 + i * 0.065, 0.042, 0.008); });
    g.tintable(false); M(g, 'brass'); if (!g.lod) for (let i = 0; i < 10; i++) gem(g, -0.24 + i * 0.053, 0.41, 0.262, 0.008);
  }],
  // shield back
  shield: [0.52, 1.0, 0.5, 0.47, (g) => {
    M(g, 'dark2'); g.bb(0, 0.41, 0, 0.5, 0.05, 0.46, 0.012);
    four(0.44, 0.4, (x, z, i, j) => g.rod([x, 0, z + (j < 0 ? -0.04 : 0)], [x, 0.4, z], 0.014, 0.024, 4));
    g.in(0, 0.44, -0.21, [-0.1, 0, 0], () => {
      for (const s of [-1, 1]) g.rod([s * 0.18, 0, 0], [s * 0.14, 0.2, 0], 0.018, 0.016, 5);
      const P = smooth([[0, 0.1, 0], [0.16, 0.22, 0], [0.23, 0.45, 0], [0.2, 0.56, 0], [0, 0.53, 0], [-0.2, 0.56, 0], [-0.23, 0.45, 0], [-0.16, 0.22, 0], [0, 0.1, 0]], 3);
      g.tube(P, 0.018, { seg: 5 });
      for (const k of [-2, -1, 0, 1, 2]) g.rod([0, 0.12, 0], [k * 0.09, 0.54 - Math.abs(k) * 0.0 - (Math.abs(k) === 2 ? 0.02 : 0), 0], 0.008, 0.01, 4, false);
    });
    pad(g, 'velvet', 0.48, 0.44, 0.43, 0.06);
  }],
  // monk's box settle chair
  boxchair: [0.6, 1.3, 0.54, 0.47, (g) => {
    M(g, 'dark'); g.bmm(-0.28, 0, -0.25, 0.28, 0.42, 0.25, 0.012, { skip: 'y' }); panel(g, 0, 0.21, 0.5, 0.36, 0.25);
    g.bb(0, 0.44, 0.01, 0.6, 0.04, 0.54, 0.012);
    g.prism([[-0.3, 0.44], [0.3, 0.44], [0.3, 1.15], [0.2, 1.15], [0, 1.32], [-0.2, 1.15], [-0.3, 1.15]], -0.26, -0.21, { bevel: 0.012 });
    for (const s of [-1, 1]) { panel(g, s * 0.13, 0.82, 0.24, 0.56, -0.21); g.in(s * 0.28, 0, 0, -HP, () => g.prism([[-0.25, 0.44], [0.25, 0.44], [0.25, 0.66], [0.15, 0.7], [-0.1, 0.72], [-0.25, 0.9]], -0.02, 0.02, { bevel: 0.008 })); }
    rosette(g, 0, 1.19, -0.21, 0.06, 6);
    g.in(0, 0, -0.26, PI, () => { for (const s of [-1, 1]) { panel(g, s * 0.13, 0.82, 0.24, 0.56, 0); panel(g, s * 0.13, 0.22, 0.24, 0.36, -0.01); } });
    for (const s of [-1, 1]) g.in(s * 0.28, 0, 0, s * HP, () => panel(g, 0, 0.21, 0.44, 0.36, 0));
    pad(g, 'wool', 0.48, 0.42, 0.46, 0.04, 0.03);
  }],
  // bentwood-ish balloon back
  balloon: [0.48, 0.95, 0.48, 0.47, (g) => {
    M(g, 'walnut'); g.lathe([[0, 0.39], [0.23, 0.39], [0.24, 0.43], [0, 0.43]], { seg: 16 });
    four(0.32, 0.3, (x, z, i, j) => (j > 0 ? cabriole(g, x, z, 0.4, i, j) : pipe(g, [[x * 1.1, 0, z - 0.1], [x, 0.4, z], [x * 0.6, 0.6, z - 0.04]], 0.02, 5, 3)));
    g.tube(curve(18, (t) => { const a = t * TAU; return [Math.sin(a) * 0.2 * (0.75 + 0.25 * -Math.cos(a)), 0.76 - Math.cos(a) * 0.19, -0.2 - (1 - Math.cos(a)) * 0.03]; }), 0.02, { seg: 6 });
    g.tube(curve(6, (t) => [lerp(-0.15, 0.15, t), 0.7 + Math.sin(t * PI) * 0.04, -0.225]), 0.016, { seg: 5 });
    M(g, 'velvet'); g.tintable(true); g.lathe([[0.23, 0.43], [0.235, 0.46], [0.18, 0.49], [0, 0.5]], { seg: 16, smooth: true }); g.tintable(false);
  }],
  // Glastonbury folding
  folding: [0.58, 1.0, 0.56, 0.46, (g) => {
    M(g, 'dark2');
    for (const s of [-1, 1]) { g.bar([s * 0.26, 0, 0.26], [s * 0.26, 1.0, -0.28], 0.04, 0.06, 0.008); g.bar([s * 0.22, 0, -0.24], [s * 0.22, 0.62, 0.24], 0.04, 0.06, 0.008); g.bar([s * 0.27, 0.72, -0.14], [s * 0.27, 0.62, 0.28], 0.05, 0.035, 0.008); }
    g.bb(0, 0.43, 0.02, 0.46, 0.035, 0.44, 0.008);
    g.in(0, 0.45, 0.017, [-0.495, 0, 0], () => { g.bb(0, 0.4, 0, 0.5, 0.4, 0.025, 0.008); panel(g, 0, 0.4, 0.44, 0.34, 0.012); });
    pad(g, 'leather', 0.42, 0.38, 0.447, 0.035, 0.04);
  }],
};

function throne(g) {
  M(g, 'dark'); g.bb(0, 0.42, 0, 0.68, 0.08, 0.6, 0.015);
  four(0.6, 0.52, (x, z, i, j) => { if (j > 0) { turned(g, x, 0, z, 0.7, 0.04, 0); blob(g, x, 0.03, z, 0.05); } else { g.bb(x, 0.8, z, 0.07, 1.6, 0.07, 0.012); M(g, 'gilt'); finial(g, x, 1.6, z, 0.045); M(g, 'dark'); } });
  stretch(g, 0.6, 0.52, 0.14, 0.02);
  for (const s of [-1, 1]) { beamSweep(g, smooth([[s * 0.31, 0.78, -0.26], [s * 0.33, 0.72, 0], [s * 0.32, 0.72, 0.3]], 4), 0.05, 0.08, [0, 1, 0]); g.in(s * 0.32, 0.68, 0.31, HP, () => scroll(g, 0, 0, 0, 0.05, 0.02, 1, HP)); }
  g.bb(0, 1.02, -0.27, 0.56, 1.1, 0.05, 0.01); g.in(0, 0, -0.295, PI, () => { panel(g, 0, 0.78, 0.5, 0.5, 0); panel(g, 0, 1.28, 0.5, 0.5, 0); });
  g.prism([[-0.36, 1.55], [0.36, 1.55], [0.3, 1.66], [0.14, 1.7], [0, 1.9], [-0.14, 1.7], [-0.3, 1.66]], -0.3, -0.24, { bevel: 0.012 });
  M(g, 'gilt'); rosette(g, 0, 1.68, -0.24, 0.08, 8); for (const s of [-1, 1]) scroll(g, s * 0.2, 1.62, -0.235, 0.06, 0.012, -s, 0);
  backPad(g, 'velvet', 0.44, 0.9, 1.05, -0.235, 0.06); pad(g, 'velvet', 0.6, 0.54, 0.46, 0.08);
}

/** Upholstered slab with a shaped outline in XY, extruded through z with rounded edges. */
function cushion(g, pts, t, r = 0.04, n = 3) {
  // pts: closed outline (CCW or CW). Build rings shrinking toward both faces.
  let area = 0; for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; area += a[0] * b[1] - b[0] * a[1]; }
  const P = area < 0 ? pts.slice().reverse() : pts, N = P.length;
  const cx = P.reduce((s, p) => s + p[0], 0) / N, cy = P.reduce((s, p) => s + p[1], 0) / N;
  const nrm = P.map((p, i) => { const a = P[(i + N - 1) % N], b = P[(i + 1) % N]; const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1; return [dy / l, -dx / l]; });
  const rings = [];
  for (let k = 0; k <= n; k++) { const a = (k / n) * HP; rings.push([r * (1 - Math.sin(a)), -t / 2 + r * (1 - Math.cos(a)), Math.sin(a), -Math.cos(a)]); }
  for (let k = n; k >= 0; k--) { const a = (k / n) * HP; rings.push([r * (1 - Math.sin(a)), t / 2 - r * (1 - Math.cos(a)), Math.sin(a), Math.cos(a)]); }
  const base = g.vcount;
  for (const [ins, z, o, nz] of rings) for (let i = 0; i < N; i++) g.vertex(P[i][0] - nrm[i][0] * ins, P[i][1] - nrm[i][1] * ins, z, nrm[i][0] * o, nrm[i][1] * o, nz, P[i][0] + z, P[i][1]);
  for (let j = 0; j < rings.length - 1; j++) for (let i = 0; i < N; i++) { const a = base + j * N, k = (i + 1) % N; g.quadIdx(a + i, a + k, a + N + k, a + N + i); }
  for (const [j, s] of [[0, -1], [rings.length - 1, 1]]) {
    const c = g.vertex(cx, cy, s * (t / 2 + r * 0.4), 0, 0, s, cx, cy), a = base + j * N;
    for (let i = 0; i < N; i++) { const k = (i + 1) % N; if (s > 0) g.tri(c, a + i, a + k); else g.tri(c, a + k, a + i); }
  }
}
const archTop = (w, h, rise, n = 8) => { const P = [[-w / 2, 0], [w / 2, 0]]; for (let i = 0; i <= n; i++) { const a = (i / n) * PI; P.push([Math.cos(a) * w / 2, h - rise + Math.sin(a) * rise]); } return P; };

/** Wingback armchair. */
function wingback(g, m = 'velvet') {
  M(g, 'dark'); four(0.6, 0.58, (x, z, i, j) => (j > 0 ? cabriole(g, x, z, 0.2, i, j) : g.rod([x, 0, z - 0.04], [x, 0.2, z], 0.02, 0.03, 5)));
  M(g, m); g.tintable(true);
  g.soft(0, 0.29, 0, 0.78, 0.2, 0.74, 0.05, 0, 1);
  g.soft(0, 0.44, 0.06, 0.54, 0.13, 0.62, 0.06, 0.02, 2);
  g.in(0, 0.3, -0.31, [-0.13, 0, 0], () => {
    cushion(g, archTop(0.74, 0.98, 0.2), 0.15, 0.06);
    for (const s of [-1, 1]) g.in(s * 0.35, 0.3, 0.02, -HP + s * 0.22, () => cushion(g, [[-0.04, 0], [0.3, 0], [0.34, 0.12], [0.3, 0.3], [0.2, 0.46], [0.06, 0.56], [-0.04, 0.58]], 0.09, 0.04, 2));
    if (!g.lod) { g.c(0.5); for (const [x, y] of [[-0.14, 0.45], [0.14, 0.45], [0, 0.6], [-0.14, 0.75], [0.14, 0.75]]) gem(g, x, y, 0.1, 0.013); g.c(1); }
  });
  for (const s of [-1, 1]) { g.soft(s * 0.34, 0.5, 0.04, 0.13, 0.3, 0.68, 0.05, 0, 1); g.along([s * 0.36, 0.66, -0.25], [s * 0.37, 0.68, 0.38], (L) => g.lathe([[0.07, 0], [0.075, L * 0.7], [0.095, L - 0.03], [0.08, L], [0, L + 0.005]], { seg: 10, smooth: true })); }
  g.tintable(false);
}
function chester(g, w = 0.95) {
  M(g, 'ebony'); four(w - 0.16, 0.64, (x, z) => blob(g, x, 0.06, z, 0.05, 1.2));
  M(g, 'leather'); g.tintable(true);
  g.soft(0, 0.25, 0, w - 0.04, 0.3, 0.82, 0.05, 0, 1);
  const n = Math.max(1, Math.round((w - 0.4) / 0.6)), cw = (w - 0.38) / n;
  for (let i = 0; i < n; i++) g.soft((i - (n - 1) / 2) * cw, 0.45, 0.09, cw - 0.01, 0.14, 0.64, 0.06, 0.02, 2);
  // back and arms as one rolled, continuous shell
  const hx = w / 2 - 0.11;
  const path = smooth([[-hx, 0, 0.42], [-hx, 0, 0.1], [-hx, 0, -0.22], [-hx + 0.1, 0, -0.32], [0, 0, -0.33], [hx - 0.1, 0, -0.32], [hx, 0, -0.22], [hx, 0, 0.1], [hx, 0, 0.42]], 3);
  const prof = [[-0.1, 0.12], [-0.1, 0.66], [-0.13, 0.74], [-0.1, 0.83], [0, 0.86], [0.09, 0.82], [0.11, 0.72], [0.1, 0.4]];
  g.sweep(path, prof, { up: [0, 1, 0], center: [0, 0.5], crease: 70, caps: false });
  for (const s of [-1, 1]) { g.soft(s * hx, 0.45, 0.4, 0.2, 0.66, 0.08, 0.035, 0, 1); g.in(s * (hx + 0.01), 0.75, 0.43, [HP, 0, 0], () => g.lathe([[0.115, -0.03], [0.11, 0.01], [0.07, 0.03], [0, 0.035]], { seg: 12, smooth: true })); }
  if (!g.lod) {
    g.c(0.45); const k = Math.floor((w - 0.5) / 0.14);
    for (let i = 0; i <= k; i++) for (let j = 0; j < 2; j++) gem(g, (i - k / 2) * 0.14 + (j ? 0.07 : 0) - 0.03, 0.6 + j * 0.1, -0.225, 0.014);
    g.c(1);
  }
  g.tintable(false);
  if (!g.lod) { M(g, 'brass', 0.8); const k = Math.floor((w - 0.1) / 0.08); for (let i = 0; i <= k; i++) { gem(g, -w / 2 + 0.05 + (i / k) * (w - 0.1), 0.14, -0.435, 0.009); } }
}
function rocker(g) {
  M(g, 'walnut');
  for (const s of [-1, 1]) { beamSweep(g, curve(8, (t) => [s * 0.24, 0.02 + Math.pow((t - 0.5) * 2, 2) * 0.1, lerp(-0.45, 0.42, t)]), 0.03, 0.05, [1, 0, 0]); g.rod([s * 0.24, 0.04, 0.2], [s * 0.22, 0.62, 0.18], 0.02, 0.02, 6); g.rod([s * 0.24, 0.04, -0.18], [s * 0.22, 1.1, -0.34], 0.022, 0.018, 6); g.bb(s * 0.25, 0.63, 0.0, 0.06, 0.03, 0.52, 0.01); }
  g.bb(0, 0.4, 0, 0.5, 0.04, 0.46, 0.01);
  for (let i = -3; i <= 3; i++) g.rod([i * 0.055, 0.42, -0.24], [i * 0.058, 1.05, -0.335], 0.009, 0.009, 4, false);
  g.surf(8, 1, (u, v) => [lerp(-0.25, 0.25, u), 1.02 + v * 0.1 + Math.sin(u * PI) * 0.03, -0.33 - v * 0.015 - Math.sin(u * PI) * 0.03], { twoSided: true, facing: [0, 0, 1] });
  pad(g, 'tartan', 0.44, 0.42, 0.42, 0.06);
}

export function registerChairs(K) {
  for (const [n, [w, h, d, sh, f]] of Object.entries(CHAIRS)) K.def('civic_ch_' + n, f, { size: [w, h, d], seat: { kind: 'chair', h: sh }, kind: 'seat', cap: 64 });
  K.def('civic_throne', throne, { size: [0.72, 1.9, 0.62], seat: { kind: 'chair', h: 0.52 }, kind: 'seat' });
  K.def('civic_wing', (g) => wingback(g), { size: [0.9, 1.25, 0.85], seat: { kind: 'sofa', h: 0.5, z: 0.06 }, solid: { w: 0.82, d: 0.8, h: 1.0 } });
  K.def('civic_wingl', (g) => wingback(g, 'leather'), { size: [0.9, 1.25, 0.85], seat: { kind: 'sofa', h: 0.5, z: 0.06 }, solid: { w: 0.82, d: 0.8, h: 1.0 } });
  K.def('civic_club', (g) => chester(g, 0.98), { size: [1.0, 0.92, 0.86], seat: { kind: 'sofa', h: 0.5, z: 0.08 }, solid: { w: 0.95, d: 0.84, h: 0.9 } });
  K.def('civic_sofa', (g) => chester(g, 2.1), { size: [2.1, 0.92, 0.86], seat: [{ kind: 'sofa', x: -0.55, h: 0.5, z: 0.08 }, { kind: 'sofa', x: 0, h: 0.5, z: 0.08 }, { kind: 'sofa', x: 0.55, h: 0.5, z: 0.08 }], solid: { w: 2.1, d: 0.84, h: 0.9 } });
  K.def('civic_rocker', rocker, { size: [0.56, 1.15, 0.9], seat: { kind: 'chair', h: 0.47 }, kind: 'seat' });
  K.def('civic_foot', (g) => { M(g, 'dark'); four(0.4, 0.28, (x, z) => turned(g, x, 0, z, 0.24, 0.025, 0, 6)); M(g, 'velvet'); g.tintable(true); g.soft(0, 0.3, 0, 0.52, 0.14, 0.4, 0.05, 0.02, 2); g.tintable(false); }, { size: [0.52, 0.38, 0.4], kind: 'prop' });
}
export const CHAIR_NAMES = Object.keys(CHAIRS).map((n) => 'civic_ch_' + n);
