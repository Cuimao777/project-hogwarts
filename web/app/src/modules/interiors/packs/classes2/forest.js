// Classroom Eleven: an enchanted forest clearing held inside castle walls.
import { flameAt, defineMat } from '../../lib.js';
import { PI, HP, TAU, c2, AMBER, ART, clamp, lerp, smoothstep, ease, curve, smooth, v3, rng, noise, fbm, mul, mix, jit, st, ell, limb, opening, shift, fxAt, shade, spriteI, moverGain, moverVis, approach, spans } from './util.js';
import { custom } from './shader.js';
import { GLADE, gapOf } from './glade.js';
import { bough, clump, ivy, tree, rock, mossPad, mushrooms, brackets, stump, log } from './woodkit.js';

defineMat('classes2_pond', null, [0.012, 0.02, 0.016], { rough: 0.06, spec: 0.9 }); custom('classes2_pond', 'wood', { p: [0, 0, 0] });
defineMat('classes2_star', null, [0.5, 0.5, 0.5], { mode: 'glassT', rough: 1, opacity: 0, cls: 'transparent' }); custom('classes2_star', 'star', { emit: 1.2, patch: { renderClass: 'additive', doubleSided: true, castShadow: false } });
defineMat('classes2_fstone', 'ashlar', [0.15, 0.14, 0.12], { rough: 0.88, macro: 1 }); custom('classes2_fstone', 'wood', { p: [0, 0, 0] });
defineMat('classes2_fflag', 'trim', [0.12, 0.115, 0.105], { rough: 0.8, size: 3 }); custom('classes2_fflag', 'wood', { p: [0, 0, 0] });
defineMat('classes2_fwax', null, [0.5, 0.44, 0.33], { rough: 0.5, trans: 0.3 }); custom('classes2_fwax', 'wood', { p: [0, 0, 0] });

const { x0: X0, x1: X1, z0: Z0, z1: Z1, h: H } = GLADE;
const POLY = [[X0, Z0], [11.73, Z0], [X1, -2.82], [X1, Z1], [X0, Z1]];
const DOORX = -7.73;
const FIRE = [4.3, 0.3];
const GREAT = [10.6, 1.3];
const POND = [-11.6, 2.3, 1.7, 1.15];
const GAPS = GLADE.pools.map(gapOf);
const SUN = GLADE.sun;
const GREEN = [0.62, 0.82, 0.55], SUNC = [1.0, 0.92, 0.66];

// ------------------------------------------------------------------ terrain
function edgeDist(x, z) {
  let d = Math.min(x - X0, X1 - x, z - Z0, Z1 - z);
  const nx = -0.7245, nz = 0.6893; d = Math.min(d, (x - 11.73) * nx + (z - Z0) * nz);
  return d;
}
const PATH = smooth([[DOORX, Z0 - 0.5], [DOORX + 0.1, -3.6], [-6.9, -1.4], [-5.2, 0.1], [-1.5, 0.35], [1.5, 0.25], [3.2, 0.3]], 6);
const PATH2 = smooth([[-6.8, -1.9], [-9, -1.2], [-10.6, 0.2], [-11.3, 0.9]], 6);
const PD = new Map();
function pathDist(x, z, P = PATH) {
  let G = PD.get(P); const cs = 0.25, nx = 130, nz = 56;
  if (!G) { G = new Float32Array(nx * nz); for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) G[j * nx + i] = pathDist0(X0 - 1 + i * cs, Z0 - 1 + j * cs, P); PD.set(P, G); }
  const fx = clamp((x - X0 + 1) / cs, 0, nx - 1.001), fz = clamp((z - Z0 + 1) / cs, 0, nz - 1.001), i = fx | 0, j = fz | 0, u = fx - i, v = fz - j, k = j * nx + i;
  return lerp(lerp(G[k], G[k + 1], u), lerp(G[k + nx], G[k + nx + 1], u), v);
}
function pathDist0(x, z, P) {
  let m = 1e9;
  for (let i = 1; i < P.length; i++) { const a = P[i - 1], b = P[i], dx = b[0] - a[0], dz = b[1] - a[1], t = clamp(((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz), 0, 1); const ex = a[0] + dx * t - x, ez = a[1] + dz * t - z, d = ex * ex + ez * ez; if (d < m) m = d; }
  return Math.sqrt(m);
}
const nearDoor = (x, z) => smoothstep(1.2, 3.2, Math.hypot(x - DOORX, (z - Z0) * 0.8));
function groundY(x, z) {
  const e = edgeDist(x, z), n = fbm(x * 0.35, z * 0.35, 5);
  const bank = (1 - smoothstep(0.1, 1.5 + n * 0.6, e)) * (0.32 + 0.22 * n) * nearDoor(x, z);
  const dg = Math.hypot(x - GREAT[0], z - GREAT[1]), mound = 0.35 * (1 - smoothstep(0.8, 3.0, dg));
  return 0.012 + Math.max(0, bank) + mound + 0.015 * (noise(x * 0.9, z * 0.9, 9) + 1) * smoothstep(0.5, 2, pathDist(x, z));
}
function bareAt(x, z) {
  const p = 1 - smoothstep(0.25, 0.85, Math.min(pathDist(x, z), pathDist(x, z, PATH2) + 0.2));
  const f = 1 - smoothstep(0.7, 1.7, Math.hypot(x - FIRE[0], z - FIRE[1]));
  return Math.max(p * 0.85, f);
}
const gapAt = (x, z) => { let g = 0; for (const [gx, gz, r] of GAPS) g = Math.max(g, 1 - smoothstep(0.35, 1.15, Math.hypot(x - gx, z - gz) / r)); return g; };
const clampIn = (p, m = 0.15) => { let [x, y, z] = p; x = clamp(x, X0 + m, X1 - m); z = clamp(z, Z0 + m, Z1 - m); const d = (x - 11.73) * -0.7245 + (z - Z0) * 0.6893; if (d < m) { x += -0.7245 * (m - d); z += 0.6893 * (m - d); } return [x, Math.min(y, H - 0.15), z]; };

function ground(g) {
  g.m(c2('moss'));
  const nx = 100, nz = 38;
  g.surf(nx, nz, (u, v) => { const x = lerp(X0, X1, u), z = lerp(Z0, Z1, v); const p = clampIn([x, 0, z], 0); return [p[0], groundY(p[0], p[2]), p[2]]; }, {
    facing: [0, 1, 0], uv: (u, v, p) => [p[0], p[2]],
    onVertex: (q, u, v, p) => { const e = edgeDist(p[0], p[2]); q.extra(0.55 + 0.45 * smoothstep(0, 1.6, e), 0, 0, bareAt(p[0], p[2])); },
  });
  g.extra(1, 0, 0, 0);
}

/** The imagined deep forest on every wall and overhead. */
function backdrop(g, door) {
  const live = ART.live;
  g.m(live ? c2('vista') : c2('canopy')).c(live ? 1 : 0.5);
  for (let i = 0; i < POLY.length; i++) {
    const a = POLY[i], b = POLY[(i + 1) % POLY.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2, nx = -(b[1] - a[1]) / L, nz = (b[0] - a[0]) / L;
    g.onWall(mx, 0, mz, nx, nz, () => {
      if (i === 0) { const u = (door.x - mx) * nz; g.wallHole(-L / 2, L / 2, 0, H, shift(opening('pointed', door.w + 0.1, door.h + 0.05, 8, 0.8), u, 0), 0.03); }
      else g.vrect(-L / 2 - 0.02, 0, L / 2 + 0.02, H, 0.03);
    });
  }
  g.hfill(POLY, H - 0.03, false);
  g.c(1);
}

/** What is left of the classroom wall around the door, half swallowed by the wood. */
function threshold(g, door) {
  const R = rng(404), w = door.w, h = door.h;
  g.in(door.x, 0, Z0, 0, () => {
    const hole = opening('pointed', w + 0.04, h + 0.02, 8, 0.77);
    // a fragment of the old wall, its broken edges hidden by growth
    g.m(c2('fstone')).moss(0.3);
    const W2 = 1.5, top = 4.2, d = 0.16;
    g.wallHole(-W2, W2, 0, top, hole, d, { ao: (x, y) => 0.7 + 0.3 * smoothstep(0, 1, y) });
    for (const s of [-1, 1]) {
      // stepped ruin courses beyond the core
      let y = 0, row = 0;
      while (y < top - 0.2) {
        const ch = 0.3 + R() * 0.08, reach = (1.5 - y * 0.3) * (s < 0 ? 1.15 : 0.9) + jit(R, 0.25) + (row % 2) * 0.15;
        let x = 0;
        while (x < reach) { const bw = 0.4 + R() * 0.35; g.jit(0.25); g.moss(clamp(0.8 - y * 0.2 + (x / 1.5) * 0.5, 0, 1)); g.bb(s * (W2 + x + bw / 2), y + ch / 2, d / 2 + 0.01 + R() * 0.03, bw - 0.012, ch - 0.012, d + 0.04, 0.03); x += bw; }
        y += ch; row++;
      }
    }
    g.c(1).moss(0.3); g.archMould(hole, 'archivolt', 0.3, 0.16, d); g.reveal(hole, d, 0); g.moss(0);
    // roots gripping the masonry
    g.m(c2('bark'));
    for (const s of [-1, 1]) {
      bough(g, [[s * 2.6, 5.3, 0.5], [s * 1.9, 4.2, 0.35], [s * 1.2, 3.6, 0.36], [s * 0.3, 3.45, 0.4], [-s * 0.6, 3.7, 0.36]], 0.2, 0.05, { seg: 8, n: 4, flute: 0.15, seed: s + 3, moss: () => 0.5 });
      bough(g, [[s * 2.4, 4.6, 0.4], [s * 1.7, 3.0, 0.33], [s * 1.45, 1.6, 0.36], [s * 1.5, 0.4, 0.45], [s * 1.9, -0.05, 1.1]], 0.13, 0.05, { seg: 7, n: 4, flute: 0.15, seed: s + 7, moss: (t) => 0.3 + t * 0.6 });
      bough(g, [[s * 1.6, 2.6, 0.35], [s * 2.1, 1.5, 0.3], [s * 2.3, 0.5, 0.3], [s * 2.8, -0.05, 0.7]], 0.08, 0.03, { seg: 6, n: 3, moss: () => 0.6 });
    }
    for (let i = 0; i < 16; i++) { const x = -3 + i * 0.4 + jit(R, 0.15), ax = Math.abs(x); ivy(g, R, [x, 4.2 + R() * 0.4 - Math.max(0, ax - 1.5) * 0.8, 0.42 + R() * 0.15], jit(R, 0.4), ax < 1.1 ? 0.8 + R() * 0.5 : 1.5 + R() * 1.6, 0.9); }
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) clump(g, R, [s * (2.9 - i * 0.35), 0.8 + i * 0.9, 0.45], 0.7, 5, { core: 1, flat: 1 });
    for (let i = 0; i < 6; i++) clump(g, R, [-2.5 + i, 4.5 + jit(R, 0.2), 0.6], 0.8, 5, { core: 1 });
    // fallen blocks
    g.m(c2('fstone'));
    for (const [x, z, a] of [[-2.3, 0.7, 0.4], [-2.7, 0.5, 1.1], [2.2, 0.75, -0.3], [2.75, 0.45, 0.8], [-1.9, 1.1, 0.2]]) { g.moss(0.7); g.in(x, 0.12, z, [0.1, a, 0.08], () => g.bb(0, 0, 0, 0.55, 0.27, 0.3, 0.03)); }
    g.moss(0);
  });
  // flagstones dissolving into moss
  g.m(c2('fflag'));
  for (let i = 0; i < 16; i++) {
    const t = i / 16, k = Math.floor(2 + t * 22), p = PATH[Math.min(PATH.length - 1, k)];
    const n = i < 4 ? 3 : i < 9 ? 2 : 1;
    for (let j = 0; j < n; j++) {
      if (i > 5 && R() < 0.3) continue;
      const x = p[0] + (j - (n - 1) / 2) * 0.55 + jit(R, 0.15), z = Math.max(Z0 + 0.3, p[1] + jit(R, 0.15)), s = (0.34 - t * 0.14) * (0.8 + R() * 0.4);
      const poly = curve(9, (q) => { const a = q * TAU, rr = s * (0.8 + R() * 0.3); return [Math.cos(a) * rr, Math.sin(a) * rr * 0.8]; }).slice(0, 9);
      g.jit(0.25); g.moss(0.2 + t * 0.6); g.in(x, 0, z, R() * 3, () => g.slab(poly, 0, 0.04 + R() * 0.01, { bevel: 0.012 }));
    }
  }
  g.moss(0).c(1);
}

// ------------------------------------------------------------------ light shafts
function shafts(g) {
  if (!ART.live) return;
  const R = rng(77);
  g.m(c2('beam'));
  GLADE.pools.forEach(([x, z, r], i) => {
    const [gx, gz] = gapOf([x, z, r]);
    const n = r > 1.5 ? 3 : r > 0.9 ? 2 : 1;
    for (let k = 0; k < n; k++) {
      const ox = n > 1 ? jit(R, r * 0.55) : 0, oz = n > 1 ? jit(R, r * 0.55) : 0, w = r * (n > 1 ? 0.5 + R() * 0.3 : 0.9);
      const top = [gx + ox, GLADE.canopy + 0.2, gz + oz], bot = [x + ox * 1.2, 0, z + oz * 1.2];
      g.c(1, 1, 0.9, 0.05 + R() * 0.9);
      for (let q = 0; q < 3; q++) {
        const a = (q / 3) * PI + i + k, sx = Math.cos(a), sz = Math.sin(a), nrm = v3.norm(v3.cross([sx, 0, sz], SUN));
        const P = (c, s, ww) => [c[0] + sx * s * ww, c[1], c[2] + sz * s * ww];
        g.face(P(top, -1, w * 0.7), P(top, 1, w * 0.7), P(bot, 1, w), P(bot, -1, w), nrm, [[0, 0], [1, 0], [1, 1], [0, 1]]);
      }
    }
  });
  g.c(1);
}

// ------------------------------------------------------------------ candles in the wood
function woodCandles(R, x, y, z, o = {}) {
  const r = R.sub('wc' + x.toFixed(1) + z.toFixed(1)), n = o.n || 3, list = [];
  for (let i = 0; i < n; i++) { const a = i * 2.3 + r(), d = i ? 0.08 : 0; list.push([x + Math.cos(a) * d, z + Math.sin(a) * d, i ? 0.07 + r() * 0.1 : 0.2 + r() * 0.08, 0.026 + r() * 0.012]); }
  R.geo(() => {
    const g = R.d; g.m(c2('fwax'));
    for (const [cx, cz, h, rr] of list) { g.lathe([[rr * 1.7, 0], [rr * 1.1, 0.015], [rr, 0.03], [rr, h], [rr * 0.8, h + 0.006], [0, h - 0.01]], { x: cx, y, z: cz, seg: 8 }); g.cyl(cx + rr * 0.85, y + h * 0.4, cz + rr * 0.4, rr * 0.28, rr * 0.2, h * 0.6, 4, 0); }
  });
  const fs = list.map(([cx, cz, h]) => flameAt(R, cx, y + h, cz, { w: 0.022, h: 0.065, min: 0.8 }));
  R.sprite('halo', x, y + 0.3, z, 0.45, 1, { i: 0.1, color: AMBER, min: 0.8 });
  const l = o.light ? R.light(x, y + 0.8, z, { i: o.light * 0.7, r: o.r || 5, color: AMBER, flicker: 0.12, min: 0.8, vol: 0.1 }) : null;
  R.flame(fs, { light: l, lit: o.lit });
  return l;
}
/** Candle lantern of bent twigs hanging from a bough. */
function twigLantern(R, x, y, z, top, o = {}) {
  R.geo((g) => {
    st(g, 'tlan', (q) => {
      q.m(c2('fwood')); q.lathe([[0, -0.02], [0.1, -0.02], [0.11, 0], [0, 0.01]], { seg: 8 });
      q.m(c2('bark')); for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU, c = Math.cos(a), s = Math.sin(a); limb(q, [[c * 0.1, 0, s * 0.1], [c * 0.16, 0.15, s * 0.16], [c * 0.08, 0.32, s * 0.08], [0, 0.4, 0]], 0.008, 0.006, 3, 2); }
      q.torus(0, 0.15, 0, 0.16, 0.008, 10, 3);
      q.m(c2('fwax')); q.cyl(0, 0, 0, 0.03, 0.028, 0.12, 8);
    }, x, y, z);
    g.m(c2('fcloth')).c(0.3, 0.25, 0.16); g.rod([x, y + 0.4, z], [x, top, z], 0.006, 0.006, 3, false); g.c(1);
  });
  const f = flameAt(R, x, y + 0.12, z, { w: 0.025, h: 0.075, min: 0.8 });
  const hl = R.sprite('halo', x, y + 0.16, z, 0.6, 1, { i: 0.16, color: AMBER, min: 0.8 });
  const l = o.light ? R.light(x, y - 0.4, z, { i: o.light * 0.8, r: o.r || 7, color: AMBER, flicker: 0.1, min: 0.8, vol: 0.15 }) : null;
  R.flame([f, hl], { light: l });
}

// ------------------------------------------------------------------ constellations
const CONSTELL = [
  [[0, 0], [0.5, 0.2], [1.0, 0.25], [1.4, 0.5], [1.5, 1.1], [2.2, 1.2], [2.3, 0.6], [1.4, 0.5]],
  [[0, 0.8], [0.5, 0], [1.0, 0.6], [1.5, 0.1], [2.0, 1.0]],
  [[0.3, 0], [0.5, 1], [0.9, 1.05], [1.1, 0.1], [0.3, 0], [0.2, 2.0], [0.7, 2.3], [1.3, 2.1], [1.1, 0.1]],
  [[0, 1.2], [0.6, 1.0], [1.0, 0.6], [1.1, 0], [1.5, -0.4], [2.0, -0.3], [2.1, 0.1]],
  [[0, 0], [1.0, 0.1], [2.2, 0.2]], [[1.1, -0.8], [1.0, 0.1], [0.95, 0.9]],
];
function starMap(g) {
  const R = rng(2024);
  const star = (p, s, col, a = 1) => { g.c(col[0], col[1], col[2], a); for (const [u, v] of [[[1, 0, 0], [0, 0, 1]], [[0.7, 0, 0.7], [0, 1, 0]], [[0.7, 0, -0.7], [0, 1, 0]]]) g.face([p[0] - u[0] * s - v[0] * s, p[1] - v[1] * s, p[2] - u[2] * s - v[2] * s], [p[0] + u[0] * s - v[0] * s, p[1] - v[1] * s, p[2] + u[2] * s - v[2] * s], [p[0] + u[0] * s + v[0] * s, p[1] + v[1] * s, p[2] + u[2] * s + v[2] * s], [p[0] - u[0] * s + v[0] * s, p[1] + v[1] * s, p[2] - u[2] * s + v[2] * s], null, [[0, 0], [1, 0], [1, 1], [0, 1]]); };
  const line = (a, b) => { const d = v3.sub(b, a), s = v3.scale(v3.norm(v3.cross(d, [0, 1, 0.01])), 0.01); g.c(0.5, 0.65, 1, 0.3); g.face(v3.sub(a, s), v3.sub(b, s), v3.add(b, s), v3.add(a, s), null, [[2.5, 0], [2.5, 0], [2.5, 1], [2.5, 1]]); };
  if (!ART.live) { g.m('glow_soft'); for (let i = 0; i < 80; i++) { g.c(0.8, 0.85, 1); g.ball(jit(R, 6), jit(R, 0.3), jit(R, 3), 0.02, 4); } return; }
  g.m(c2('star'));
  const dome = (x, z) => -0.06 * (x * x * 0.3 + z * z);
  const spots = [[-4.5, -1.5, 0.3], [-1.5, 1.2, -0.4], [1.2, -1.8, 0.2], [3.6, 0.8, 2.6], [-3.2, 1.6, 1.2], [-3.2, 1.6, 1.2]];
  CONSTELL.forEach((cs, i) => {
    const [ox, oz, a] = spots[i], c = Math.cos(a), s = Math.sin(a), k = 1.15;
    const P = cs.map(([u, v]) => { const x = ox + (u * c - v * s) * k - 1, z = oz + (u * s + v * c) * k - 0.5; return [x, dome(x, z), z]; });
    P.forEach((p, j) => { star(p, 0.14 + ((j * 7 + i) % 3) * 0.05, j % 3 ? [0.8, 0.88, 1] : [1, 0.9, 0.75]); if (j) line(P[j - 1], p); });
  });
  for (let i = 0; i < 220; i++) { const x = jit(R, 8), z = jit(R, 3.6); star([x, dome(x, z) + 0.1, z], 0.06 + R() * R() * 0.1, mix([1, 0.85, 0.7], [0.7, 0.8, 1], R()), 0.5 + R() * 0.5); }
  // wandering planets
  star([0.2, -0.5, 0.3], 0.3, [1, 0.45, 0.25]); star([-2.2, -0.45, -0.4], 0.26, [1, 0.85, 0.6]); star([2.8, -0.5, -0.6], 0.22, [0.95, 0.95, 0.8]);
  g.c(1);
}

// ------------------------------------------------------------------ build
function seatLayout() {
  const R = rng(1111), out = [];
  // loose arcs west of the fire, split by the path
  const rows = [[3.0, 2, 2], [4.4, 3, 3], [5.8, 3, 3], [7.2, 3, 3], [8.6, 2, 3]];
  rows.forEach(([r, a0, a1], j) => { for (const s of [-1, 1]) { const per = s < 0 ? a0 : a1; for (let i = 0; i < per; i++) {
    const off = 1.35 + (j % 2) * 0.4 + i * 1.1 + jit(R, 0.15), a = Math.min(1.25, off / r), rr = r + jit(R, 0.28);
    const x = FIRE[0] - Math.cos(a) * rr, z = clamp(FIRE[1] + s * Math.sin(a) * rr, Z0 + 1.6, Z1 - 1.6);
    out.push([x, z]);
  } } });
  // stragglers on the flanks
  out.push([FIRE[0] - 0.6, FIRE[1] - 3.3], [FIRE[0] - 0.4, FIRE[1] + 3.4], [FIRE[0] + 0.6, FIRE[1] + 3.5]);
  return out;
}

function build(R) {
  if (!R.dry) ART.need('wood');
  const rnd = R.sub('layout');
  const door = R.doors[0] || { x: DOORX, z: Z0, w: 1.6, h: 2.9 };
  const S = R.state('stars', { on: 0, k: 0 });

  // ================================================================ trees (layout is deterministic data)
  const T = [];
  const add = (x, z, r, o = {}) => T.push({ x, z, r, seed: T.length * 13 + 5, ...o });
  // along the south edge
  [[-13.6, 0.4], [-11.4, 0.28], [-4.6, 0.42], [-2.2, 0.26], [0.6, 0.36], [3.4, 0.3], [6.4, 0.45], [9.4, 0.32]].forEach(([x, r], i) => add(x, Z0 + 0.55 + (i % 2) * 0.25, r, { dir: HP, grey: i % 3 === 1 }));
  // along the north edge
  [[-13.9, 0.34], [-10.4, 0.45], [-7.6, 0.5], [-5.0, 0.28], [-2.4, 0.4], [0.9, 0.27], [3.6, 0.38], [6.8, 0.3], [9.0, 0.36], [12.6, 0.4]].forEach(([x, r], i) => add(x, Z1 - 0.6 - (i % 2) * 0.2, r, { dir: -HP, grey: i % 3 === 2 }));
  // ends
  add(X0 + 0.7, -2.4, 0.45, { dir: 0 }); add(X0 + 0.8, 1.0, 0.3, { dir: 0, grey: true }); add(X0 + 0.9, 3.4, 0.36, { dir: 0 });
  add(12.4, -3.2, 0.38, { dir: PI + 0.6 }); add(13.3, -0.9, 0.3, { dir: PI, grey: true }); add(13.2, 3.6, 0.34, { dir: PI });
  // a few standing forward in the western grove
  add(-10.3, -3.9, 0.3, { grey: true }); add(-13.3, -0.9, 0.26, { grey: true }); add(-9.0, 3.9, 0.24, { grey: true });
  // slender birches scattered between
  const thin = [[-12.5, Z0 + 0.4], [-3.4, Z0 + 0.35], [2.0, Z0 + 0.4], [5.0, Z0 + 0.35], [8.0, Z0 + 0.4], [11.0, Z0 + 0.5], [-12.2, Z1 - 0.4], [-6.2, Z1 - 0.35], [-0.8, Z1 - 0.4], [2.3, Z1 - 0.35], [5.3, Z1 - 0.4], [10.8, Z1 - 0.4], [X0 + 0.4, -0.6], [X0 + 0.45, -4.0], [13.6, 1.4]];
  thin.forEach(([x, z], i) => add(x, z, 0.11 + (i % 3) * 0.03, { grey: true, thin: true, dir: Math.atan2(0.2 - z, -x * 0.3) }));

  for (const t of T) R.post(t.x, t.z, t.r * 1.15 + 0.05, 4, { shadow: t.thin ? false : 0.5 });
  R.post(GREAT[0], GREAT[1], 1.35, 5, { shadow: 0.6 });
  // keep walkers off the banks
  for (const [a, b] of spans(X0, 11.7, [[DOORX - 1.3, DOORX + 1.3]])) R.solid((a + b) / 2, Z0 + 0.35, b - a, 0.7, 2, 0, { shadow: false });
  R.solid((X0 + X1) / 2, Z1 - 0.35, X1 - X0, 0.7, 2, 0, { shadow: false });
  R.solid(X0 + 0.35, 0.2, 0.7, 11, 2, 0, { shadow: false }); R.solid(X1 - 0.35, 1.4, 0.7, 8.6, 2, 0, { shadow: false });
  R.solid(12.65, -3.8, 3.4, 0.7, 2, Math.atan2(-0.7245, 0.6893), { shadow: false });

  R.geo((g) => {
    backdrop(g, door); ground(g); threshold(g, door);
    const leafAt = (dens) => (p, k, Rr) => { const q = clampIn(p, 0.5); if (gapAt(q[0], q[2]) > 0.45) return; clump(g, Rr, q, (0.75 + Rr() * 0.4) * k * dens, 7, { core: 2, droop: 0.15 }); if (Rr() < 0.18) ivy(g, Rr, [q[0], q[1] - 0.1, q[2]], Rr() * 3, 0.8 + Rr() * 1.0); };
    for (const t of T) {
      const inward = [Math.cos(t.dir ?? 0), Math.sin(t.dir ?? 0)];
      tree(g, t.x, t.z, { r: t.r, h: H, seed: t.seed, grey: t.grey, dir: t.dir, spread: 2.6, lean: t.dir !== undefined ? [inward[0] * 0.35, inward[1] * 0.35] : undefined, branches: t.thin ? 2 : 4, reach: t.thin ? 1.4 : 2.4 + t.r * 2, fork: t.thin ? 3.2 : 2.9 + (t.seed % 5) * 0.12, roots: t.thin ? 0 : undefined, flare: t.thin ? 0.3 : 0.7, clampP: (p) => clampIn(p, 0.2), leaf: leafAt(t.thin ? 0.8 : 1.1), tint: t.grey ? [1, 1, 0.95] : [0.95, 0.92, 0.9] });
    }
    greatTree(g);
    canopy(g);
    shafts(g);
  });

  // ================================================================ seats
  const seats = seatLayout();
  seats.forEach(([x, z], i) => {
    const yaw = Math.atan2(FIRE[0] - x, FIRE[1] - z);
    R.prop('c2_stump' + (i % 7 === 3 ? 3 : (i * 7 + (i >> 2)) % 3), x, 0, z, yaw);
    if (!R.dry) R.fx.blob(x, 0.03, z, 0.5, 0.45);
    const q = rnd(), sx = x + Math.cos(yaw) * 0.48, sz = z - Math.sin(yaw) * 0.48;
    if (q < 0.14) R.prop('c2_fsatchel', sx, 0.01, sz, rnd() * 6);
    else if (q < 0.24) R.movable('book', sx, 0.02, sz, rnd() * 6, { tint: rnd.pick([[0.3, 0.12, 0.06], [0.1, 0.16, 0.1], [0.12, 0.12, 0.2]]) });
    else if (q < 0.32) R.prop('c2_herbs', x + 0.05, 0.44, z, rnd() * 6);
  });

  // ================================================================ the heart: herb fire and the teacher's place
  R.at(FIRE[0], 0, FIRE[1], 0, () => {
    R.post(0, 0, 0.75, 0.5, { walk: false });
    R.geo((g, r) => {
      const v0 = g.vcount; for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU + jit(r, 0.1), s = 0.14 + r() * 0.07; rock(g, Math.cos(a) * 0.68, 0.02, Math.sin(a) * 0.68, s * 1.2, s, s, i, 0.1); } shade(g, v0, () => 0.3);
      g.m(c2('fmatte')).c(0.05, 0.045, 0.04); g.disc(0, 0.05, 0, 0.62, 16); g.c(1);
      g.m(c2('coals')); ell(g, 0, 0.06, 0, 0.36, 0.07, 0.36, 10);
      g.m(c2('bark')).c(0.4); for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; g.rod([Math.cos(a) * 0.42, 0.06, Math.sin(a) * 0.42], [Math.cos(a + 0.4) * 0.06, 0.36, Math.sin(a + 0.4) * 0.06], 0.045, 0.03, 6); } g.c(1);
    });
    const f1 = R.sprite('fire', 0, 0.12, 0, 0.36, 0.7, { i: 1.2, min: 0.8 }), f2 = R.sprite('fire', 0.1, 0.12, 0.08, 0.24, 0.5, { i: 0.9, min: 0.8 });
    const sm = R.sprite('smoke', 0, 0.6, 0, 0.5, 2.6, { i: 0.5, a: 0.14, color: [0.6, 0.62, 0.6], always: true });
    const hl = R.sprite('halo', 0, 0.4, 0, 1.2, 1, { i: 0.12, color: AMBER, min: 0.8 });
    const fl = R.light(0, 1.5, 0, { i: 7, r: 8, color: [1, 0.55, 0.25], flicker: 0.18, mode: 'fire', vol: 0.2 });
    R.flame([f1, f2, hl], { light: fl, kind: 'torch', tags: ['fire'] });
    R.emit(0, 0.4, 0, { rate: 3, radius: 0.2, velocity: [0, 0.7, 0], speed: 0.2, life: 3, size: 0.015, sizeEnd: 0.004, color: [1, 0.55, 0.2], alpha: 1, alphaEnd: 0, intensity: 2, turbulence: 0.5, shape: 'spark' });
    S.smoke = 0;
    R.update((dt, t, W) => { S.smoke = approach(S.smoke || 0, 0, dt, 0.15); spriteI(W, sm, 0.4 - S.k * 0.2 + S.smoke * 1.2); });
  });

  // teacher's seat: a broad root-cradled stump
  const TS = [6.9, 0.9];
  R.at(TS[0], 0, TS[1], -HP - 0.2, () => {
    R.geo((g, r) => {
      g.in(0, 0, 0, 0, () => stump(g, 0.42, 0.5, 300, { moss: 0.9 }), [1.5, 1, 1]);
      g.m(c2('bark'));
      for (const s of [-1, 1]) bough(g, [[s * 0.85, -0.05, 0.4], [s * 0.74, 0.5, 0.22], [s * 0.72, 0.74, -0.1], [s * 0.62, 0.95, -0.42], [s * 0.3, 1.15 + s * 0.08, -0.5], [-s * 0.1, 1.2, -0.5]], 0.13, 0.06, { seg: 8, n: 4, flute: 0.15, seed: s + 2, moss: (t, dy) => 0.4 + dy * 0.5 });
      g.in(0, 0, -0.55, 0, () => bough(g, [[0, -0.05, 0], [0.05, 0.6, 0.03], [-0.05, 1.15, 0.03], [0, 1.25, 0.03]], 0.5, 0.3, { seg: 12, n: 3, r: (t) => t > 0.95 ? 0.05 : lerp(0.55, 0.42, t), flute: 0.12, seed: 4, moss: () => 0.6 }), [1, 1, 0.35]);
      clump(g, r, [0.5, 1.15, -0.5], 0.35, 5, { core: false });
      mossPad(g, 0.1, 0.49, 0, 0.4, 0.05, 1);
    });
    R.solid(0, -0.4, 1.4, 0.2, 1.4, 0, { shadow: false });
    R.shadow(0, 0, 1.4, 0.9, 0.45, 0, 0.03);
    R.seat(0, 0.05, 0, 'bench', { height: 0.52, teacher: true });
  });
  R.spawn(5.9, -1.0, -HP, { teacher: true });

  // herb table: the interaction that calls down the stars
  R.at(5.9, 0, -1.9, -HP + 0.5, () => {
    R.post(0, 0, 0.4, 0.85, { walk: false });
    R.geo((g) => stump(g, 0.36, 0.82, 501, { moss: 0.8, fungus: true }));
    R.prop('c2_wbowl2', -0.08, 0.82, 0.05, 0); R.prop('c2_herbs', 0.12, 0.82, -0.12, 1.2); R.prop('c2_herbs2', 0.15, 0.83, 0.14, 0.4);
    const fx = fxAt(R, 0, 1.0, 0), wf = R.toWorld(FIRE[0], 0.8, FIRE[1]);
    const W = R.W;
    const go = () => {
      S.on = S.on ? 0 : 1; S.smoke = 1;
      fx.sound('whoosh', 0.5); fx.sound(S.on ? 'magic_chime' : 'page', 0.45);
      try { const ctx = W.ctx; if (ctx) { if (ctx.services?.get('magic')) ctx.events.emit('fx:burst', { kind: 'smoke', position: wf, color: [0.8, 0.8, 0.75], scale: 1.2 }); ctx.particles?.emit({ position: wf, count: 30, speed: 0.6, velocity: [0, 1.2, 0], life: 2.5, size: 0.03, sizeEnd: 0.005, color: [1, 0.6, 0.25], alphaEnd: 0, intensity: 2.5, gravity: -0.4, drag: 1, shape: 'spark', radius: 0.3 }); } } catch (e) { /* optional */ }
      if (S.on) fx.say('鼠尾草与锦葵在火中升起青烟。林间暗了下来，星辰在树冠间一一亮起。火星今夜格外明亮。', 'Sage and mallowsweet smoke on the fire. The wood darkens and stars kindle among the branches. Mars is bright tonight.', 7);
      else fx.say('星光隐去，斑驳的绿光重新洒满林间空地。', 'The stars withdraw and dappled green light spills over the clearing again.', 5);
    };
    R.use(0, 1.0, 0, () => (S.on ? '唤回日光 Bring back the daylight' : '焚香观星 Burn herbs and call the stars'), go, { id: 'stars', r: 0.6, state: S, actions: { hit: () => go() } });
  });
  R.at(6.3, 0, 2.9, 0, () => {
    R.post(0, 0, 0.3, 0.6, { walk: false }); R.geo((g) => stump(g, 0.28, 0.6, 502, { moss: 0.7 }));
    woodCandles(R, 0, 0.6, 0, { light: 4 });
    R.movable('c2_wbowl', 0.55, 0.02, 0.2, 0); R.movable('c2_herbs2', 0.5, 0.02, -0.3, 1); R.movable('c2_cones', -0.5, 0.02, 0.35, 0);
  });

  // ================================================================ western grove: pond and fallen log
  R.at(POND[0], 0, POND[1], 0, () => {
    const [, , rx, rz] = POND;
    R.solid(0, 0, rx * 1.8, rz * 1.7, 0.6, 0, { walk: false, shadow: false });
    R.geo((g, r) => {
      const shape = (a, k = 1) => { const w = 1 + 0.1 * Math.sin(a * 3 + 1) + 0.06 * Math.sin(a * 5); return [Math.cos(a) * rx * w * k, Math.sin(a) * rz * w * k]; };
      g.m(c2('pond')); g.hfill(curve(32, (t) => shape(t * TAU, 1.02)).slice(0, 32), 0.09);
      g.m(c2('moss'));
      g.surf(40, 4, (u, v) => { const a = u * TAU, p = shape(a, lerp(0.96, 1.5, v)); return [p[0], 0.06 + Math.sin(Math.min(1, v * 1.6) * HP) * 0.12 * (1 - v) + (1 - v) * 0.04 - v * 0.06, p[1]]; }, { facing: [0, 1, 0], wrap: true, onVertex: (q, u, v) => q.extra(0.7 + 0.3 * v, 0, 0, 0.8 * (1 - v)) });
      g.extra(1, 0, 0, 0);
      for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU + r() * 0.2; if (Math.sin(a) < -0.6 && i % 2) continue; const p = shape(a, 1.05), s = 0.15 + r() * 0.25; rock(g, p[0], 0.08, p[1], s * 1.2, s * 0.8, s, i); }
      // lily pads
      for (let i = 0; i < 9; i++) { const p = shape(r() * TAU, 0.3 + r() * 0.5), s = 0.1 + r() * 0.1; g.m(c2('fmatte')).c(0.07, 0.14 + r() * 0.05, 0.04); g.in(p[0], 0.1, p[1], r() * 6, () => g.lathe([[s, 0], [0, 0.005]], { seg: 10, arc: TAU * 0.9 })); if (i % 3 === 0) { g.c(0.85, 0.8, 0.75); g.lathe([[0.01, 0.1], [0.05, 0.13], [0.03, 0.16], [0, 0.14]], { x: p[0], z: p[1], seg: 6 }); } }
      g.c(1);
      // reeds
      for (let i = 0; i < 40; i++) { const a = 0.3 + r() * 2.2, p = shape(a, 0.95 + r() * 0.1), h = 0.5 + r() * 0.6; g.m(c2('fmatte')).c(0.12, 0.18 + r() * 0.06, 0.05); limb(g, [[p[0], 0.05, p[1]], [p[0] + jit(r, 0.05), h * 0.6, p[1]], [p[0] + jit(r, 0.15), h, p[1] + jit(r, 0.15)]], 0.012, 0.002, 3, 2); if (i % 6 === 0) { g.c(0.2, 0.12, 0.06); g.cyl(p[0], h * 0.62, p[1], 0.022, 0.022, 0.14, 5, 3); } }
      g.c(1);
    });
    if (!R.dry) R.fx.mist(0, 0.35, 0, 5, 3.5, [0.6, 0.75, 0.6], 0.25);
  });
  R.at(-11.4, 0, -2.6, 0.35, () => {
    R.solid(0, 0, 3.6, 0.6, 0.6, 0, { walk: false });
    R.geo((g, r) => { log(g, 3.8, 0.3, 8); for (let i = 0; i < 3; i++) g.in(-1 + i * 0.9, 0.25, 0.27, 0, () => brackets(g, r, 2)); });
    R.prop('c2_gshroom', -1.2, 0.02, 0.5, 0, { s: 1.3 }); R.prop('c2_shroom', 0.8, 0.02, 0.45, 1, { s: 1.2 }); R.prop('c2_fern1', 2.1, 0, 0.1, 0);
    woodCandles(R, 0.2, 0.52, 0.02, { light: 4, n: 3 });
  });
  R.movable('c2_logseat', -9.6, 0.0, -0.2, 0.5); R.movable('c2_logseat', -12.6, 0.0, -0.9, 2);
  R.at(-13.4, 0, -3.6, 0, () => { R.post(0, 0, 0.6, 1); R.geo((g) => rock(g, 0, 0.2, 0, 0.8, 1.1, 0.7, 3)); });

  // eastern nook behind the great tree: a bow and quiver resting on the roots, herb drying rack
  R.at(9.0, 0, -3.3, 0.3, () => {
    R.solid(0, 0, 1.8, 0.4, 1.6, 0, { walk: false });
    R.geo((g, r) => {
      g.m(c2('bark'));
      for (const s of [-1, 1]) { bough(g, [[s * 0.85, 0, -0.2], [s * 0.8, 1.0, 0], [s * 0.78, 1.75, 0.08]], 0.04, 0.025, { seg: 5 }); bough(g, [[s * 0.85, 0, 0.25], [s * 0.8, 1.0, 0.02], [s * 0.8, 1.7, -0.1]], 0.035, 0.025, { seg: 5 }); }
      bough(g, [[-1.05, 1.62, 0], [0, 1.58, 0.02], [1.05, 1.63, 0]], 0.03, 0.025, { seg: 5 });
      for (let i = 0; i < 7; i++) {
        const x = -0.6 + i * 0.2, L = 0.3 + r() * 0.2, col = [[0.25, 0.32, 0.18], [0.4, 0.34, 0.18], [0.3, 0.3, 0.2], [0.42, 0.3, 0.36]][i % 4];
        g.m(c2('fcloth')).c(0.4, 0.33, 0.2); g.rod([x, 1.6, 0.01], [x, 1.48, 0.01], 0.005, 0.005, 3, false);
        for (let k = 0; k < 7; k++) { const a = k * 2.4; g.m(c2('fmatte')).c(mul(col, 0.7 + r() * 0.4)); g.rod([x, 1.5, 0.01], [x + Math.cos(a) * 0.07, 1.5 - L * (0.8 + r() * 0.3), 0.01 + Math.sin(a) * 0.07], 0.01, 0.022, 4); }
      }
      g.c(1);
    });
    R.movable('c2_wbowl2', 0.3, 0.03, 0.5, 0); R.movable('c2_herbs', -0.4, 0.03, 0.55, 2);
  });
  R.at(8.6, 0, 3.6, -0.4, () => {
    R.solid(0, 0, 2.4, 0.5, 0.5, 0, { walk: false });
    R.geo((g) => log(g, 2.6, 0.26, 21, { stubs: false }));
    woodCandles(R, -0.7, 0.45, 0, { light: 3.5 });
    R.prop('c2_cones', 0.4, 0.44, 0, 0);
  });

  // ================================================================ candle stumps and lanterns around the seats
  [[-4.9, -3.3, 4], [-5.4, 3.3, 4], [-1.0, -4.1, 3.5], [-0.9, 4.5, 3.5], [2.6, 4.5, 0], [2.4, -4.1, 3]].forEach(([x, z, l], i) => {
    R.post(x, z, 0.24, 0.7, { walk: false, shadow: 0.4 });
    R.geo((g) => g.in(x, 0, z, i, () => stump(g, 0.2, 0.62 + (i % 3) * 0.1, 600 + i, { moss: 0.9, fungus: i % 2 === 0 })));
    woodCandles(R, x, 0.62 + (i % 3) * 0.1, z, { light: l, lit: i === 4 ? false : undefined });
  });
  // lanterns on shepherd's-crook branches
  [[-6.1, -4.3, 1], [-9.4, -4.3, -1], [-3.7, 4.6, 1], [7.4, -3.9, -1], [-13.6, 0.4, 1]].forEach(([x, z, s], i) => {
    const lx = x + s * 0.55;
    R.post(x, z, 0.12, 2.5, { shadow: false });
    R.geo((g) => { g.m(c2('bark')); bough(g, [[x, -0.1, z], [x + 0.05, 1.2, z + 0.03], [x - 0.04 * s, 2.4, z], [x + 0.02 * s, 3.3, z - 0.05], [x, 4.6, z]], 0.08, 0.04, { seg: 7, n: 3, seed: i, flute: 0.1, moss: (t) => 0.8 - t }); bough(g, [[x, 2.3, z], [x + s * 0.3, 2.62, z], [lx + s * 0.2, 2.72, z + 0.03]], 0.035, 0.012, { seg: 5, n: 3 }); });
    twigLantern(R, lx, 2.05, z, 2.7, { light: i < 2 || i === 3 ? 5 : 0 });
  });

  // ================================================================ undergrowth
  const clear = (x, z, m = 0) => {
    if (pathDist(x, z) < 0.9 + m || pathDist(x, z, PATH2) < 0.6 + m) return false;
    if (Math.hypot(x - FIRE[0], z - FIRE[1]) < 2.6 + m) return false;
    if (Math.hypot((x - POND[0]) / (POND[2] + 0.3 + m), (z - POND[1]) / (POND[3] + 0.3 + m)) < 1) return false;
    for (const [sx, sz] of seats) if (Math.hypot(x - sx, z - sz) < 0.55 + m) return false;
    for (const c of R.rec.cols) if (c.h < 1.99 || c.t === 'c') { if (c.t === 'c' ? Math.hypot(c.x - x, c.z - z) < c.r + m * 0.5 : Math.hypot(c.x - x, c.z - z) < Math.max(c.w, c.d) * 0.5 + m * 0.5) return false; }
    return Math.hypot(x - DOORX, z - Z0) > 2.2;
  };
  const scatter = (names, n, test, s0, s1, m = 0) => {
    let placed = 0;
    for (let i = 0; i < n * 12 && placed < n; i++) {
      const x = lerp(X0 + 0.3, X1 - 0.3, rnd()), z = lerp(Z0 + 0.3, Z1 - 0.3, rnd()), a = rnd() * TAU, s = lerp(s0, s1, rnd()), nm = names[(rnd() * names.length) | 0];
      if (edgeDist(x, z) < 0.3 || !test(x, z) || !clear(x, z, m)) continue;
      R.prop(nm, x, groundY(x, z) - 0.02, z, a, { s }); placed++;
    }
  };
  const edge = (d) => (x, z) => edgeDist(x, z) < d || Math.hypot(x - GREAT[0], z - GREAT[1]) < 3.2;
  scatter(['c2_shrub0', 'c2_shrub1'], 40, (x, z) => edgeDist(x, z) < 1.0, 0.8, 1.5, 0.2);
  scatter(['c2_fern0', 'c2_fern1', 'c2_fern2'], 90, (x, z) => edge(2.0)(x, z) || x < -9 || x > 8, 0.7, 1.3, 0.1);
  scatter(['c2_tuft0', 'c2_tuft1'], 200, (x, z) => edgeDist(x, z) < 2.6 || noise(x * 0.6, z * 0.6, 8) > 0.25, 0.5, 1.0, -0.1);
  scatter(['c2_flower', 'c2_flower2', 'c2_flower2', 'c2_flower3'], 46, (x, z) => noise(x * 0.5, z * 0.5, 3) > -0.1, 0.8, 1.3);
  scatter(['c2_shroom', 'c2_shroom2'], 16, edge(2.2), 0.9, 1.5);
  scatter(['c2_gshroom', 'c2_gshroom', 'c2_gshroom2'], 16, edge(1.8), 1.0, 1.6);

  R.geo((g, r) => {
    // rocks and moss cushions along the banks
    for (let i = 0; i < 46; i++) {
      const x = lerp(X0 + 0.4, X1 - 0.4, r()), z = lerp(Z0 + 0.4, Z1 - 0.4, r()); if (edgeDist(x, z) > 1.3 || edgeDist(x, z) < 0.2 || nearDoor(x, z) < 1) continue;
      const s = 0.25 + r() * 0.5; rock(g, x, groundY(x, z) - 0.05, z, s * 1.3, s, s, i);
    }
    for (let i = 0; i < 40; i++) {
      const x = lerp(X0 + 1, X1 - 1, r()), z = lerp(Z0 + 1, Z1 - 1, r()); if (bareAt(x, z) > 0.1 || edgeDist(x, z) < 0.8 || Math.hypot((x - POND[0]) / 2.6, (z - POND[1]) / 1.9) < 1) continue;
      if (edgeDist(x, z) < 2.8) mossPad(g, x, groundY(x, z), z, 0.3 + r() * 0.4, 0.06 + r() * 0.06, i);
    }
    // twigs
    g.m(c2('bark'));
    for (let i = 0; i < 50; i++) { const x = lerp(X0 + 1, X1 - 1, r()), z = lerp(Z0 + 1, Z1 - 1, r()), a = r() * 6, l = 0.2 + r() * 0.5; if (edgeDist(x, z) < 1) continue; const y = groundY(x, z) + 0.015; g.rod([x, y, z], [x + Math.cos(a) * l, y + 0.01, z + Math.sin(a) * l], 0.012, 0.006, 3, false); }
    for (const t of T) if (!t.thin && r() < 0.4) { const a = t.dir ?? 0; g.in(t.x + Math.cos(a) * t.r * 0.95, 0.8 + r(), t.z + Math.sin(a) * t.r * 0.95, Math.atan2(Math.cos(a), Math.sin(a)), () => brackets(g, r, 4)); }
  });

  // wildlife
  R.prop('c2_owl', GREAT[0] - 1.9, 3.02, GREAT[1] - 1.25, -HP - 0.5, { s: 1.2 });
  R.prop('c2_rabbitb', -8.6, 0.01, 1.6, 2.2); R.prop('c2_hedgehog', 1.2, 0.01, 4.0, -1);
  for (let i = 0; i < 5; i++) butterfly(R, [-1 + i * 2.2 - (i === 4 ? 16 : 0), 1.0 + (i % 2) * 0.5, (i % 2 ? 1.8 : -1.6)], i);

  // ================================================================ light
  const day = [], night = [];
  GLADE.pools.forEach(([x, z, r], i) => {
    if (r < 0.8) return;
    const k = 4.6 / SUN[1];
    const l = R.light(x + SUN[0] * k, 4.6, z + SUN[2] * k, { i: 7 + r * 7, r: 9, color: SUNC, dir: [-SUN[0], -SUN[1], -SUN[2]], angle: 12 + r * 8, mode: 'always', flicker: 0.02, size: 0.6, vol: 0.15 });
    day.push([l, l.i, 0.12]);
    if (i < 4) R.emit(x + SUN[0] * 1.5, 1.6, z + SUN[2] * 1.5, { rate: 3, box: [r * 0.7, 1.2, r * 0.7], velocity: [0.02, -0.02, 0.01], speed: 0.05, life: 8, size: 0.014, color: [1, 0.95, 0.7], alpha: 0.7, intensity: 1.2, turbulence: 0.2, shape: 'glow', fadeIn: 2 });
  });
  for (const x of [-10, -3, 3.5, 9.5]) { const l = R.light(x, 3.6, 0.2, { i: 7, r: 10, color: GREEN, mode: 'always', flicker: 0, size: 2, vol: 0.1 }); day.push([l, l.i, 0.05]); }
  for (const x of [-6, 3]) { const l = R.light(x, 3.8, 0.2, { i: 6, r: 12, color: [0.45, 0.58, 1.0], mode: 'always', flicker: 0, size: 2, vol: 0.2 }); l.on = 0; night.push(l); }
  // glow of the fungi
  for (const [x, z] of [[-12.4, -2.2], [9.0, 2.6], [-3.5, Z1 - 1.4]]) { const l = R.light(x, 0.7, z, { i: 0.6, r: 4, color: [0.5, 0.85, 0.7], mode: 'always', flicker: 0.05, vol: 0.1 }); day.push([l, 0.6, 4]); }
  R.geo((g) => { for (const [x, z, s] of [[9.0, 2.4, 1.6], [9.4, -0.2, 1.3], [-3.4, Z1 - 1.1, 1.4]]) g.in(x, groundY(x, z), z, 0, () => mushrooms(g, g.R, 10, [0.2, 0.36, 0.3], true, 0.3 * s), s); });

  // fireflies
  R.emit(0, 1.3, 0.2, { rate: 5, box: [12, 0.9, 4], velocity: [0, 0.03, 0], speed: 0.15, life: 7, size: 0.025, sizeEnd: 0.02, color: [0.8, 1.0, 0.45], alpha: 0.9, alphaEnd: 0, intensity: 2.2, turbulence: 0.6, shape: 'glow', fadeIn: 1.5 });
  R.emit(1, 4.2, 0.2, { rate: 0.8, box: [8, 0.2, 3.5], velocity: [0.1, -0.45, 0.05], speed: 0.1, life: 9, size: 0.035, color: [0.35, 0.4, 0.12], alpha: 0.9, alphaEnd: 0.6, intensity: 0.5, additive: false, turbulence: 0.5, shape: 'leaf', fadeIn: 0.5 });

  // the summoned sky
  const so = { ry: 0 };
  R.mover(0.5, 3.75, 0.2, 0, starMap, (t, dt, m) => { moverVis(m, S.k > 0.02); moverGain(m, ease(S.k)); so.ry = Math.sin(t * 0.02) * 0.05; return so; }, { pad: 2 });
  let applied = -1;
  R.update((dt) => {
    S.k = approach(S.k, S.on, dt, 0.45);
    if (S.k === applied) return; applied = S.k;
    const e = ease(S.k);
    ART.set(0, e);
    for (const [l, b, k] of day) l.i = b * lerp(1, k, e);
    for (const l of night) l.on = e;
  });

  R.node(1.0, 0.3, 0);
  R.view([-7.4, 2.2, -0.6], [6, 1.5, 0.6], 68);
  R.view([8.4, 2.1, -2.6], [-4, 1.2, 1.2], 72);
  R.view([-7.6, 1.7, -1.8], [-12.5, 0.8, 2.6], 70);
  R.view([0.5, 1.3, -2.6], [5.5, 2.6, 1.0], 74);
}

function greatTree(g) {
  const [x, z] = GREAT, R = rng(9001);
  const t = tree(g, x, z, { r: 1.05, h: H, seed: 77, lean: [0.3, 0.1], flare: 0.55, roots: 10, rootLen: 0.75, branches: 7, reach: 4.6, dir: PI, spread: 4.2, fork: 2.7, moss: 1, clampP: (p) => clampIn(p, 0.2), rootOk: (a, b) => edgeDist(a, b) > -0.5,
    leaf: (p, k, Rr) => { const q = clampIn(p, 0.5); if (gapAt(q[0], q[2]) > 0.4) return; clump(g, Rr, q, 1.1 * k, 8, { core: 2, droop: 0.2 }); if (Rr() < 0.3) ivy(g, Rr, q, Rr() * 3, 1 + Rr() * 1.2, 1.1); } });
  // owl bough
  g.m(c2('bark'));
  bough(g, [[x - 0.6, 2.5, z - 0.4], [x - 1.3, 2.85, z - 0.9], [x - 1.9, 2.95, z - 1.25], [x - 2.6, 3.2, z - 1.5]], 0.2, 0.04, { seg: 8, n: 4, r: (q) => lerp(0.2, 0.04, q), moss: (q, dy) => 0.3 + dy * 0.6 });
  // twisted secondary stems
  for (let i = 0; i < 4; i++) { const a = i * 1.6 + 0.4; bough(g, curve(5, (q) => { const b = a + q * 1.8, rr = 1.25 - q * 0.5; return [x + Math.cos(b) * rr + q * 0.3, q * 5.3, z + Math.sin(b) * rr]; }), 0.3, 0.15, { seg: 8, n: 3, flute: 0.15, seed: i, moss: (q) => 0.9 - q * 0.7 }); }
  // hollow
  g.in(x - 1.02, 1.3, z + 0.1, -HP, () => { g.m(c2('fmatte')).c(0.01); ell(g, 0, 0, 0, 0.28, 0.42, 0.12, 10); g.c(1).m(c2('bark')); g.in(0, 0, 0.02, [HP, 0, 0], () => g.torus(0, 0, 0, 0.32, 0.09, 14, 6), [1, 1, 1.4]); });
  for (let i = 0; i < 3; i++) { const a = 2 + i * 0.9; g.in(x + Math.cos(a) * 1.05, 0.7 + i * 0.5, z + Math.sin(a) * 1.05, Math.atan2(Math.cos(a), Math.sin(a)), () => brackets(g, R, 4), 1.8); }
  // a longbow and quiver hung on the trunk
  g.in(x - 0.75, 1.5, z - 0.95, -0.65, () => {
    g.m(c2('fwood')).c(0.8, 0.6, 0.45); limb(g, curve(8, (q) => [0.18 * Math.sin(q * PI) - 0.05 * Math.sin(q * PI * 3), (q - 0.5) * 1.7, 0.1]), (q) => 0.012 + 0.012 * Math.sin(q * PI), 0, 5, 1);
    g.m(c2('fmatte')).c(0.7); g.rod([0, -0.85, 0.1], [0, 0.85, 0.1], 0.003, 0.003, 3, false);
    g.in(0.45, -0.2, 0.12, [0, 0, -0.2], () => { g.m(c2('fcloth')).c(0.3, 0.17, 0.08); g.cyl(0, -0.4, 0, 0.06, 0.08, 0.75, 8, 2); for (let i = 0; i < 6; i++) { const a = i * 2.4; g.m(c2('fwood')).c(1); g.rod([Math.cos(a) * 0.03, 0, Math.sin(a) * 0.03], [Math.cos(a) * 0.05, 0.6, Math.sin(a) * 0.05], 0.005, 0.005, 3, false); g.m(c2('fmatte')).c(0.75, 0.72, 0.65); g.bx(Math.cos(a) * 0.05 - 0.015, 0.48, Math.sin(a) * 0.05, Math.cos(a) * 0.05 + 0.015, 0.6, Math.sin(a) * 0.05 + 0.004); } });
    g.c(1);
  });
  void t;
}

function canopy(g) {
  const R = rng(555);
  // deep masses overhead, leaving the light gaps open
  for (let x = X0 + 0.5; x < X1; x += 1.1) for (let z = Z0 + 0.5; z < Z1; z += 1.1) {
    const px = x + jit(R, 0.5), pz = z + jit(R, 0.5), e = edgeDist(px, pz); if (e < 0) continue;
    const gp = gapAt(px, pz); if (gp > 0.55) continue;
    const y = lerp(4.1, 4.85, smoothstep(0, 3.5, e)) + jit(R, 0.18) + gp * 0.3;
    const p = clampIn([px, y, pz], 0.4);
    clump(g, R, p, 1.05, gp > 0.1 ? 4 : 6, { core: gp > 0.1 ? false : 2, flat: 0.35, roll: 0.6, k: 0.95, ao0: 0.5, ao1: 0.9 });
  }
  // lower skirts of leaves softening the wall line
  for (let i = 0; i < 40; i++) {
    const per = i / 70, L = 2 * (X1 - X0 + Z1 - Z0); let d = per * L, x, z;
    const w = X1 - X0, h = Z1 - Z0;
    if (d < w) { x = X0 + d; z = Z0; } else if ((d -= w) < h) { x = X1; z = Z0 + d; } else if ((d -= h) < w) { x = X1 - d; z = Z1; } else { x = X0; z = Z1 - (d - w); }
    if (Math.hypot(x - DOORX, z - Z0) < 2.5) continue;
    const p = clampIn([x, 3.3 + R() * 0.8, z], 0.6);
    clump(g, R, p, 1.1, 5, { core: 2, flat: 0.8, k: 0.8 });
    if (noise(per * 30, 1.5, 4) > -0.15) { const q = clampIn([x, 1.2 + R() * 1.6, z], 0.55); clump(g, R, q, 1.0 + R() * 0.3, 5, { core: 2, upright: true, flat: 1, k: 0.72 }); }
  }
}

function butterfly(R, c, i) {
  const col = [[0.9, 0.85, 0.6], [0.85, 0.55, 0.25], [0.6, 0.7, 0.9], [0.9, 0.9, 0.85], [0.85, 0.7, 0.3]][i % 5];
  for (const s of [-1, 1]) {
    const o = { x: 0, y: 0, z: 0, ry: 0, rz: 0 };
    R.mover(c[0], c[1], c[2], 0, (g) => { g.m(c2('fmatte')).c(col); const P = [[0, 0, 0.02], [s * 0.07, 0, 0.06], [s * 0.08, 0, 0.0], [0, 0, -0.01]], Q = [[0, 0, 0], [s * 0.06, 0, -0.01], [s * 0.04, 0, -0.06], [0, 0, -0.03]]; for (const q of [P, Q]) { g.face(...q, [0, 1, 0]); g.face(...q, [0, -1, 0]); } },
      (t) => { const a = t * 0.35 + i * 1.7; o.x = Math.sin(a) * 1.4 + Math.sin(a * 2.3) * 0.3; o.z = Math.cos(a * 0.8) * 1.0; o.y = Math.sin(t * 1.3 + i) * 0.25; o.ry = Math.atan2(Math.cos(a) * 1.4, -Math.sin(a * 0.8) * 0.8); o.rz = s * (0.2 + Math.sin(t * 16 + i) * 0.9); return o; }, { key: 'c2_bfly' + i + s, pad: 3 });
  }
}

export default {
  style: { wall: c2('canopy'), trim: c2('fstone'), floor: 'none', ceiling: 'custom', ceilAt: () => 5.0, wallTop: H, dado: null, cornice: false, plinth: false, plainDoors: true, plainWindows: true, noShafts: true, surround: c2('fstone') },
  look: { min: 1, bounce: [0.03, 0.045, 0.02], day: 0, sun: 0, base: [0.012, 0.018, 0.01], haze: 0.008, topFall: 0.9, grime: 0.2 },
  reroute: true, fixtures: false, build,
};
