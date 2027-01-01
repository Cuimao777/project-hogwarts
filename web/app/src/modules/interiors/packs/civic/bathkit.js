// Fittings of the prefects' bathroom: jewelled taps, foam, marble furniture.
import { M, PI, HP, TAU, lerp, clamp, smoothstep, v3, curve, bez, qbez, smooth, memo, put, latheZ, latheX, ringZ, ringX, discZ, gem, blob, dome, pipe, turned, finial, pendant, knob, panel, field, frame, mouldBox, rosette, scroll, beamSweep, rrect, pathSampler, pillow, cover, folded, roll, hung, curtain, swag, rng, mulc, taper, opening, shift, archPts } from './common.js';
import { bottle, leafBlade, flowers, bowl, ewer } from './props.js';

export const JEWELS = [[0.95, 0.1, 0.14], [0.15, 0.35, 1], [0.1, 0.75, 0.35], [1, 0.6, 0.15], [0.65, 0.3, 0.85], [0.2, 0.75, 0.85], [0.95, 0.95, 1]];
export const SUDS = [[1, 1, 1], [1, 0.86, 0.92], [0.85, 0.92, 1], [0.89, 1, 0.93], [1, 0.95, 0.84], [0.93, 0.89, 1]];

// Each tap stands on y=0 and pours toward +z. Returns via SPOUT the outlet.
export const SPOUT = [[0, 0.2, 0.3], [0, 0.3, 0.34], [0, 0.16, 0.27], [0, 0.26, 0.3], [0, 0.36, 0.36], [0, 0.17, 0.28]];
export const GEMAT = [[0, 0.33, 0], [0, 0.2, -0.1], [0, 0.27, 0], [0, 0.42, 0], [0, 0.535, 0.16], [0, 0.31, -0.02]];

export function tapGeo(k) {
  return memo('tap' + k, (g) => {
    M(g, 'bgold');
    const S = SPOUT[k], base = () => g.lathe([[0.06, 0], [0.06, 0.012], [0.042, 0.028], [0.03, 0.05]], { seg: 10 });
    const mouth = (r = 0.02) => g.lathe([[r * 1.3, -0.01], [r * 1.35, 0.005], [r, 0.03]], { x: S[0], y: S[1], z: S[2], seg: 8 });
    const cross = (x, y, z, r = 0.05) => { for (let i = 0; i < 4; i++) { const a = i * HP + PI / 4; g.rod([x, y, z], [x + Math.cos(a) * r, y + 0.01, z + Math.sin(a) * r], 0.009, 0.007, 4, false); gem(g, x + Math.cos(a) * r, y + 0.01, z + Math.sin(a) * r, 0.014); } };
    base();
    switch (k) {
      case 0: // classic pillar cock
        g.lathe([[0.03, 0.05], [0.026, 0.12], [0.036, 0.16], [0.026, 0.2], [0.02, 0.27], [0.03, 0.29], [0.012, 0.31]], { seg: 8, crease: 60 });
        pipe(g, [[0, 0.16, 0], [0, 0.2, 0.12], [0, 0.25, 0.24], [0, 0.22, 0.3]], 0.017, 6, 3); mouth(); cross(0, 0.3, 0); break;
      case 1: // swan neck
        g.lathe([[0.03, 0.05], [0.04, 0.1], [0.025, 0.16]], { seg: 8 });
        g.tube(smooth([[0, 0.14, 0], [0, 0.32, -0.03], [0, 0.46, 0.08], [0, 0.44, 0.26], [0, 0.32, 0.34]], 4), (t) => 0.026 - t * 0.012, { seg: 7 }); mouth(0.017);
        for (const s of [-1, 1]) g.in(s * 0.03, 0.2, 0.0, [0, 0, s * -0.5], () => blob(g, 0, 0.04, -0.02, 0.05, 1.2, 0.3, 1.3));
        g.rod([0, 0.12, 0], [0, 0.18, -0.1], 0.012, 0.012, 5); g.cyl(0, 0.17, -0.1, 0.03, 0.035, 0.015, 8); break;
      case 2: // squat urn
        g.lathe([[0.03, 0.05], [0.06, 0.1], [0.065, 0.15], [0.04, 0.2], [0.02, 0.22], [0.03, 0.24]], { seg: 10, smooth: true, rmod: (t) => 1 + 0.08 * Math.cos(t * TAU * 5) });
        pipe(g, [[0, 0.13, 0.04], [0, 0.14, 0.16], [0, 0.2, 0.24], [0, 0.18, 0.27]], (t) => 0.024 - t * 0.008, 6, 3); mouth(0.019); break;
      case 3: // tall with wheel
        g.lathe([[0.03, 0.05], [0.022, 0.1], [0.022, 0.36], [0.03, 0.38], [0.015, 0.4]], { seg: 8 });
        g.torus(0, 0.39, 0, 0.06, 0.008, 12, 3); for (let i = 0; i < 3; i++) g.rod([Math.cos(i * 2.09) * -0.06, 0.39, Math.sin(i * 2.09) * -0.06], [Math.cos(i * 2.09) * 0.06, 0.39, Math.sin(i * 2.09) * 0.06], 0.005, 0.005, 3, false);
        pipe(g, [[0, 0.28, 0], [0, 0.32, 0.15], [0, 0.31, 0.27], [0, 0.28, 0.3]], 0.017, 6, 3); mouth(); blob(g, 0, 0.28, 0, 0.035); break;
      case 4: // dolphin
        g.lathe([[0.035, 0.05], [0.05, 0.08], [0.03, 0.12]], { seg: 8 });
        g.tube(smooth([[0, 0.1, -0.02], [0, 0.25, -0.08], [0, 0.42, 0.0], [0, 0.47, 0.18], [0, 0.4, 0.32], [0, 0.37, 0.36]], 4), (t) => 0.015 + 0.045 * Math.sin(Math.min(1, t * 1.05) * PI) * (0.5 + t * 0.6), { seg: 8 });
        for (const s of [-1, 1]) { g.in(s * 0.04, 0.4, 0.2, [0.3, 0, s * 0.8], () => blob(g, 0, -0.03, 0, 0.04, 1.3, 0.25, 0.8)); g.in(s * 0.04, 0.13, -0.05, [0, 0, s * 1.1], () => blob(g, 0, 0.03, 0, 0.04, 1.4, 0.3, 0.9)); }
        g.in(0, 0.47, 0.04, [-0.5, 0, 0], () => blob(g, 0, 0.02, 0, 0.04, 1.3, 0.25, 1));
        break;
      default: { // shell-backed spout
        g.lathe([[0.03, 0.05], [0.024, 0.1], [0.034, 0.15], [0.02, 0.2], [0.016, 0.28]], { seg: 8, crease: 60 });
        g.in(0, 0.14, -0.03, [-0.25, 0, 0], () => scallop(g, 0.1, 0.035, 5, { two: true }));
        pipe(g, [[0, 0.15, 0], [0, 0.2, 0.14], [0, 0.19, 0.28]], (t) => 0.022 - t * 0.006, 6, 3); mouth(0.02);
      }
    }
    // bezel
    const G = GEMAT[k]; g.lathe([[0.012, -0.04], [0.03, -0.015], [0.032, 0]], { x: G[0], y: G[1], z: G[2], seg: 8 });
  });
}
export function tapGem(g, k, col) { const G = GEMAT[k]; M(g, 'jewel', col); g.lathe([[0, -0.02], [0.031, 0.006], [0.019, 0.028], [0, 0.03]], { x: G[0], y: G[1], z: G[2], seg: 6, flat: true }); g.c(1); }

/** One rounded puff of suds. */
function puff(g, x, y, z, r, sy, seg, ao) {
  const base = g.vcount, rings = seg > 8 ? 4 : 3;
  const ao0 = g._ao;
  for (let j = 0; j <= rings; j++) {
    const e = lerp(-0.35, HP, j / rings), ce = j === rings ? 0 : Math.cos(e), se = Math.sin(e);
    g.ao(lerp(ao, 1, clamp((j / rings) * 1.3, 0, 1)));
    for (let i = 0; i < seg; i++) {
      const a = (i / seg) * TAU + j * 0.3, c = Math.cos(a) * ce, s = -Math.sin(a) * ce;
      // normals lean upward so the heap shades as one soft mass
      const l = Math.hypot(c, se / sy + 0.35, s);
      g.vertex(x + c * r, y + se * r * sy, z + s * r, c / l, (se / sy + 0.35) / l, s / l, x + c * r, z + s * r);
    }
  }
  g.ao(ao0);
  for (let j = 0; j < rings; j++) for (let i = 0; i < seg; i++) { const a = base + j * seg, k = (i + 1) % seg; if (j === rings - 1) g.tri(a + i, a + k, a + seg + i); else g.quadIdx(a + i, a + k, a + seg + k, a + seg + i); }
}
/** A heap of bath foam: one billowing drift crowned with smaller puffs. */
export function foamGeo(k) {
  return memo('foam' + k, (g, R) => {
    M(g, 'foam');
    const L = 0.55 + k * 0.3, Wd = L * (k === 0 ? 0.8 : 0.6), H = 0.17 + k * 0.08;
    const lobes = Array.from({ length: 3 + k * 2 }, (_, i) => { const n = 3 + k * 2; return [(i / (n - 1) - 0.5) * 1.2 + (R() - 0.5) * 0.2, (R() - 0.5) * 0.6, 0.65 + R() * 0.5]; });
    const ph = R() * 6;
    const hgt = (x, z) => { let h = 0; for (const [a, b, s] of lobes) { const d = Math.hypot((x - a) * (1.2 + k * 0.3), (z - b) * 1.0); h = Math.max(h, s * Math.sqrt(Math.max(0, 1 - d * d))); } return h * smoothstep(1.05, 0.75, Math.hypot(x, z)); };
    const edge = (a) => 1 + 0.12 * Math.sin(a * 3 + ph) + 0.07 * Math.sin(a * 7 + ph * 2);
    const nu = 20 + k * 8, nv = 6 + k * 2;
    g.surf(nu, nv, (u, v) => {
      const a = u * TAU, d = Math.max(0.001, 1 - v), e = edge(a), x = Math.cos(a) * d, z = Math.sin(a) * d;
      const bump = 0.012 * Math.sin(x * 23 + z * 17 + ph) * Math.sin(z * 21 - x * 9);
      return [x * L * e, hgt(x, z) * H + bump * (1 - d) - 0.02 * d * d * d, z * Wd * e];
    }, { wrap: true, facing: [0, 1, 0], ao: (u, v) => 0.7 + 0.3 * Math.min(1, v * 2) });
    const m = 20 + k * 12;
    for (let i = 0; i < m; i++) {
      const a = R() * TAU, d = Math.sqrt(R()) * 1.0, e = edge(a), x = Math.cos(a) * d, z = Math.sin(a) * d, h = hgt(x, z);
      const r = (0.05 + R() * R() * 0.13) * (0.8 + h * 0.5);
      puff(g, x * L * e, h * H - r * 0.3, z * Wd * e, r, 0.65 + R() * 0.2, r > 0.1 ? 8 : 6, 0.6);
    }
    for (let i = 0; i < 10 + k * 4; i++) { const a = R() * TAU, d = 1.05 + R() * 0.45, r = 0.015 + R() * 0.03; g.ao(0.9); g.lathe([[r, -0.01], [r * 0.8, r * 0.5], [0, r * 0.8]], { x: Math.cos(a) * d * L, y: 0, z: Math.sin(a) * d * Wd, seg: 5, smooth: true }); }
    g.ao(1);
  });
}

/** Fluted marble column with gilded capital. */
export function marbleColumn(g, h, r = 0.24) {
  M(g, 'marble');
  g.blk(0, 0, 0, r * 3, 0.5, r * 3, 0.02, { skip: 'y' });
  mouldBox(g, -r * 1.5, -r * 1.5, r * 1.5, r * 1.5, 0.5, 'ovolo', 0.04, 0.08);
  g.bx(-r * 1.5, 0.5, -r * 1.5, r * 1.5, 0.58, r * 1.5, 'y');
  mouldBox(g, -r * 1.5, -r * 1.5, r * 1.5, r * 1.5, 0, 'plinth', 0.05, 0.14);
  M(g, 'marbles'); for (let i = 0; i < 4; i++) g.in(0, 0, 0, i * HP, () => g.vrect(-r * 1.1, 0.2, r * 1.1, 0.44, r * 1.5 + 0.004));
  M(g, 'marble');
  const y0 = 0.58, top = h - 0.5;
  g.lathe([[r * 1.4, 0], [r * 1.42, 0.05], [r * 1.3, 0.1], [r * 1.15, 0.12], [r * 1.12, 0.16], [r * 1.2, 0.2], [r * 1.05, 0.25], [r, 0.28]], { y: y0, seg: 20, crease: 60 });
  g.lathe([[r, y0 + 0.28], [r * 0.99, lerp(y0, top, 0.4)], [r * 0.86, top]], { seg: 48, minSeg: 12, rmod: (t) => 1 - 0.06 * Math.pow(Math.abs(Math.sin(t * PI * 16)), 0.7), crease: 80 });
  M(g, 'bgilt');
  g.lathe([[r * 0.86, top], [r * 0.95, top + 0.02], [r * 0.95, top + 0.05], [r * 0.88, top + 0.07], [r * 0.95, top + 0.2], [r * 1.2, top + 0.36], [r * 1.3, top + 0.4]], { seg: 20, crease: 60 });
  if (!g.lod) for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU, row = i % 2; g.in(Math.cos(a) * r * 0.9, top + 0.07 + row * 0.1, Math.sin(a) * r * 0.9, -a + HP, () => g.surf(2, 3, (u, v) => [(u - 0.5) * 0.11 * Math.sin(v * 2.6 + 0.4), v * 0.2, v * v * 0.1 + 0.02 * (1 - Math.abs(u - 0.5) * 2)], { twoSided: true, facing: [0, 0, 1] })); }
  for (let i = 0; i < 4; i++) g.in(0, top + 0.33, 0, i * HP + PI / 4, () => g.in(0, 0, r * 1.3, HP, () => scroll(g, 0, 0, 0, 0.06, 0.02, 1, 0, 1.2)));
  M(g, 'marble'); g.blk(0, h - 0.1, 0, r * 3.1, 0.1, r * 3.1, 0.02);
}

/** Scallop shell, hinge at origin, opening upward in XY, bulging toward -z (a niche hood) or +z. */
export function scallop(g, r, depth = 0.3, ribs = 11, o = {}) {
  g.surf(ribs * 4, 6, (u, v) => { const a = lerp(0.08, PI - 0.08, u), rib = Math.cos(u * ribs * TAU) * 0.5 + 0.5, rr = r * v * (0.96 + 0.04 * rib); return [Math.cos(a) * rr, Math.sin(a) * rr * (o.sy || 1), (o.dir || 1) * depth * (0.6 * (1 - v * v) + 0.4 * Math.sin(v * PI)) * Math.sin(a) + rib * r * 0.03 * v]; }, { facing: [0, 0, 1], twoSided: !!o.two, ao: (u) => 0.75 + 0.25 * (Math.cos(u * ribs * TAU) * 0.5 + 0.5) });
}

export function urn(g, s = 1, m = 'marble') {
  put(g, memo('urn' + m, (g) => {
    M(g, m);
    g.lathe([[0.16, 0], [0.16, 0.04], [0.08, 0.08], [0.06, 0.16], [0.1, 0.2], [0.24, 0.32], [0.28, 0.45], [0.26, 0.55], [0.2, 0.62], [0.24, 0.68], [0.25, 0.7], [0.22, 0.7], [0.18, 0.62], [0, 0.6]], { seg: 20, crease: 60 });
    g.lathe([[0.1, 0.2], [0.25, 0.32], [0.285, 0.42]], { seg: 32, rmod: (t) => 1 + 0.05 * Math.abs(Math.sin(t * PI * 16)), smooth: true });
    for (const s of [-1, 1]) pipe(g, [[s * 0.2, 0.62, 0], [s * 0.36, 0.72, 0], [s * 0.38, 0.58, 0], [s * 0.27, 0.48, 0]], 0.022, 6, 3);
    M(g, 'bgilt'); g.torus(0, 0.45, 0, 0.285, 0.012, 20, 4);
  }), 0, 0, 0, 0, s);
}

/** Chaise longue along X, head at -x. */
export function chaise(g, col = [0.75, 0.68, 0.55]) {
  M(g, 'bgilt');
  for (const i of [-1, 1]) for (const j of [-1, 1]) turned(g, i * 0.8, 0, j * 0.28, 0.26, 0.035, 2);
  g.bb(0, 0.29, 0, 1.8, 0.08, 0.68, 0.02);
  M(g, 'velvet', col);
  g.soft(0.05, 0.4, 0, 1.72, 0.16, 0.68, 0.07, 0.02, 2);
  g.in(-0.86, 0.62, 0, [0, 0, -0.75], () => g.soft(0, 0, 0, 0.5, 0.16, 0.68, 0.07, 0.02, 2));
  g.rod([-0.98, 0.86, -0.34], [-0.98, 0.86, 0.34], 0.1, 0.1, 12);
  // half back
  g.surf(10, 3, (u, v) => { const h = 0.5 * (1 - smoothstep(0.2, 1, u)); return [lerp(-0.95, 0.5, u), 0.4 + v * h, -0.33 - v * 0.04]; }, { facing: [0, 0, 1], twoSided: true });
  g.c(1);
  M(g, 'bgilt'); g.tube(curve(10, (u) => [lerp(-0.95, 0.5, u), 0.4 + 0.5 * (1 - smoothstep(0.2, 1, u)), -0.37]), 0.025, { seg: 6 });
  for (const s of [-1, 1]) g.tube(smooth([[-0.75, 0.32, s * 0.345], [-1.0, 0.5, s * 0.345], [-1.08, 0.8, s * 0.345], [-0.98, 0.95, s * 0.345]], 4), 0.025, { seg: 6 });
  M(g, 'brocade', [0.5, 0.62, 0.62]); g.in(-0.62, 0.6, 0.02, [0.1, 0.2, -0.6], () => pillow(g, 0, 0, 0, 0.42, 0.14, 0.42));
  M(g, 'towel'); g.in(0.55, 0, 0, HP, () => cover(g, 0.35, -0.2, 0.2, 0.49, { drop: 0.25, nu: 14, nv: 4, amp: 0.01 }));
}

export function marbleBench(g, w = 1.8) {
  M(g, 'marble'); g.bmm(-w / 2, 0.38, -0.25, w / 2, 0.46, 0.25, 0.02);
  for (const s of [-1, 1]) g.in(s * (w / 2 - 0.25), 0, 0, HP, () => g.prism([[-0.22, 0], [0.22, 0], [0.2, 0.06], [0.1, 0.14], [0.09, 0.24], [0.18, 0.34], [0.2, 0.38], [-0.2, 0.38], [-0.18, 0.34], [-0.09, 0.24], [-0.1, 0.14], [-0.2, 0.06]], -0.06, 0.06, { bevel: 0.015 }));
  M(g, 'bgilt'); g.bx(-w / 2 + 0.02, 0.405, 0.25, w / 2 - 0.02, 0.425, 0.256, 'z');
}

export function towelStack(g, x, y, z, R, n = 4) {
  const c = R.pick([[0.5, 0.65, 0.8], [0.85, 0.7, 0.45], [0.55, 0.75, 0.65], [0.9, 0.65, 0.65]]);
  for (let i = 0; i < n; i++) g.in(x + (R() - 0.5) * 0.02, y + i * 0.065, z, (R() - 0.5) * 0.12, () => { M(g, 'towel'); g.bb(0, 0.032, 0, 0.4, 0.064, 0.3, 0.028, { soft: 0.9, skip: 'y', wear: 0 }); M(g, 'wool', c); g.bx(-0.17, 0.064, 0.06, 0.17, 0.066, 0.09, 'y'); g.vrect(-0.17, 0.022, 0.17, 0.042, 0.151); });
  g.c(1);
}
export function towelRolls(g, x, y, z, n = 3, r = 0.07) { M(g, 'towel'); for (let j = 0; j < n; j++) for (let i = 0; i < n - j; i++) g.in(x + (i - (n - j - 1) / 2) * r * 2.02, y + j * r * 1.75, z, HP, () => roll(g, 0, 0, 0, r, 0.34)); }

/** Open towel étagère, back at z=0. */
export function etagere(g, w, R) {
  const d = 0.45, h = 2.1;
  M(g, 'bgilt');
  for (const s of [-1, 1]) for (const z of [0.05, d]) { g.cyl(s * w / 2, 0, z, 0.018, 0.018, h, 6, 0); finial(g, s * w / 2, h, z, 0.03, 6); }
  for (let j = 0; j < 5; j++) {
    const y = 0.15 + j * 0.46;
    M(g, 'marble'); g.bb(0, y, d / 2 + 0.02, w + 0.04, 0.03, d, 0.008);
    const n = Math.floor(w / 0.48);
    for (let i = 0; i < n; i++) { const x = (i - (n - 1) / 2) * (w / n); if (j === 4) { if (i % 2 === 0) bathOils(g, x, y + 0.015, 0.25, R, 3); else { M(g, 'sponge'); blob(g, x, y + 0.07, 0.25, 0.09, 0.7, 1.2, 1, 8); } } else if ((i + j) % 2) towelRolls(g, x, y + 0.015, 0.25, 3, 0.062); else towelStack(g, x, y + 0.015, 0.25, R, 3 + R.int(0, 2)); }
  }
}
export function bathOils(g, x, y, z, R, n = 4) {
  const cols = [[0.8, 0.4, 0.5], [0.4, 0.6, 0.9], [0.5, 0.8, 0.5], [0.9, 0.7, 0.35], [0.65, 0.5, 0.85], [0.4, 0.8, 0.8]];
  for (let i = 0; i < n; i++) bottle(g, x + (i - (n - 1) / 2) * 0.1, y, z + (R() - 0.5) * 0.08, R.pick([1, 2, 4, 5, 0]), R.pick(cols), 0.7 + R() * 0.3, { glow: R() < 0.6 });
}
export function soaps(g, x, y, z, R) {
  M(g, 'bgold'); g.lathe([[0, 0], [0.08, 0], [0.13, 0.03], [0.125, 0.035], [0.08, 0.01], [0, 0.01]], { x, y, z, seg: 14 });
  for (let i = 0; i < 5; i++) { M(g, 'soap', mulc(R.pick(SUDS), 0.9)); const a = i * 1.3; g.in(x + Math.cos(a) * 0.05 * (i ? 1 : 0), y + 0.035 + (i ? 0 : 0.04), z + Math.sin(a) * 0.05 * (i ? 1 : 0), a, () => blob(g, 0, 0, 0, 0.04, 0.6, 1.3, 0.9, 8)); }
  g.c(1);
}
/** Dressing table with a triple mirror, back at z=0. */
export function vanity(g, R) {
  const w = 1.6, d = 0.55, h = 0.78;
  M(g, 'paintw');
  for (const s of [-1, 1]) for (const z of [0.08, d - 0.06]) turned(g, s * (w / 2 - 0.06), 0, z, h - 0.03, 0.028, 2);
  g.bmm(-w / 2 + 0.03, h - 0.17, 0.05, w / 2 - 0.03, h - 0.03, d - 0.03, 0.01);
  M(g, 'bgilt'); for (const x of [-0.5, 0, 0.5]) { frame(g, x - 0.2, h - 0.15, x + 0.2, h - 0.06, 0.012, 0.01, d - 0.03); knob(g, x, h - 0.105, d - 0.03, 0.012); }
  M(g, 'marble'); g.bmm(-w / 2, h - 0.03, 0.03, w / 2, h, d, 0.01);
  const mir = (mw, mh) => { const P = opening('round', mw, mh, 8); M(g, 'bgilt'); g.prism(P.map((p) => [p[0] * 1.04, p[1]]), -0.03, 0); g.archMould(P, 'archivoltS', 0.05, 0.04, 0); g.bb(0, -0.02, 0, mw + 0.1, 0.05, 0.06, 0.01); M(g, 'mirror2'); g.fill(P, 0.005); };
  g.in(0, h + 0.12, 0.1, 0, () => { mir(0.7, 1.05); M(g, 'bgilt'); g.in(0, 1.08, 0, 0, () => scallop(g, 0.16, 0.05, 9)); });
  for (const s of [-1, 1]) { g.in(s * 0.4, h + 0.12, 0.1, -s * 0.5, () => g.in(s * 0.22, 0, 0, 0, () => mir(0.36, 0.8))); M(g, 'bgilt'); g.cyl(s * 0.3, h, 0.1, 0.015, 0.015, 0.12, 6); }
  bathOils(g, -0.5, h, 0.36, R, 4); soaps(g, 0.5, h, 0.36, R);
  M(g, 'silver'); g.in(0.15, h, 0.4, 0.4, () => { g.bb(0, 0.012, 0, 0.07, 0.024, 0.13, 0.01); g.bb(0, 0.012, 0.12, 0.025, 0.02, 0.12, 0.008); });
  // stool
  g.in(0, 0, 0.95, 0, () => { M(g, 'bgilt'); for (let i = 0; i < 4; i++) turned(g, Math.cos(i * HP + 0.78) * 0.17, 0, Math.sin(i * HP + 0.78) * 0.17, 0.36, 0.02, 2, 6); M(g, 'velvet', [0.55, 0.68, 0.7]); g.lathe([[0, 0.35], [0.22, 0.35], [0.24, 0.4], [0.2, 0.46], [0, 0.48]], { seg: 16, smooth: true }); g.c(1); });
}

/** Gilded standing candelabrum; returns flame offsets. */
export const TORCH_FLAMES = [[0, 2.02, 0], ...[0, 1, 2, 3, 4].map((i) => [Math.sin(i * 1.2566) * 0.3, 1.86, Math.cos(i * 1.2566) * 0.3])];
export function torchere() {
  return memo('torchere', (g) => {
    M(g, 'bgold');
    for (let i = 0; i < 3; i++) g.in(0, 0, 0, i * 2.094, () => { pipe(g, [[0, 0.3, 0], [0, 0.2, 0.12], [0, 0.06, 0.2], [0, 0.03, 0.28]], (t) => 0.035 - t * 0.015, 6, 3); blob(g, 0, 0.03, 0.28, 0.035); });
    g.lathe([[0.05, 0.2], [0.07, 0.3], [0.03, 0.4], [0.025, 0.7], [0.05, 0.78], [0.025, 0.86], [0.02, 1.4], [0.06, 1.5], [0.07, 1.56], [0.03, 1.62], [0.02, 1.8], [0.05, 1.84], [0, 1.84]], { seg: 10, crease: 60 });
    for (let i = 0; i < 5; i++) g.in(0, 0, 0, i * 1.2566, () => { pipe(g, [[0, 1.55, 0.05], [0, 1.5, 0.18], [0, 1.58, 0.28], [0, 1.66, 0.3]], 0.011, 4, 3); g.lathe([[0.01, 1.65], [0.045, 1.68], [0, 1.68]], { z: 0.3, seg: 8 }); });
    for (const f of TORCH_FLAMES) taper(g, f[0], f[1] - 0.18, f[2], 0.18, 0.016);
  });
}

/** Potted palm in a marble jardiniere. */
export function palm(g, R, s = 1) {
  put(g, memo('palm' + R.int(0, 1), (g, r) => {
    M(g, 'marble'); g.lathe([[0.2, 0], [0.22, 0.05], [0.16, 0.1], [0.3, 0.3], [0.34, 0.55], [0.37, 0.58], [0.37, 0.62], [0.32, 0.62], [0.31, 0.56]], { seg: 18, crease: 60 });
    M(g, 'bgilt'); g.torus(0, 0.5, 0, 0.335, 0.015, 18, 4);
    g.m('earth').c(1); g.disc(0, 0.57, 0, 0.31, 12);
    for (let i = 0; i < 11; i++) {
      const a = i * 2.4, L = 1.1 + r() * 0.6, up = 1.5 - (i / 11) * 0.8;
      g.in(0, 0.57, 0, a, () => {
        const P = (t) => [0, L * (up * t - 0.75 * t * t) * 0.9, L * t * 0.75];
        M(g, 'leaf', [0.2, 0.28, 0.1]); g.tube(curve(6, P), (t) => 0.014 - t * 0.01, { seg: 3 });
        M(g, 'leaf', mulc([0.12, 0.26, 0.07], 0.75 + r() * 0.5));
        for (let k = 2; k < 13; k++) { const t = k / 13, p = P(t), l = 0.38 * Math.sin(t * PI * 0.95 + 0.1) + 0.08; for (const s of [-1, 1]) { const tip = [s * l, p[1] - l * 0.45, p[2] + l * 0.45], mid = [s * l * 0.5, p[1] - l * 0.08, p[2] + l * 0.2]; g.wind(0.25 * t); g.card(p, [mid[0], mid[1], mid[2] - 0.03], tip, [mid[0], mid[1] + 0.01, mid[2] + 0.035]); } }
        g.wind(0);
      });
    }
  }), 0, 0, 0, R() * 6, s);
}
