// The out-of-order washroom: chipped basins around a cracked mirror, peeling cubicles, standing water.
import { vaultBay, column, wallShaft, corbel } from '../../lib.js';
import { M, mat, PI, HP, TAU, lerp, clamp, smoothstep, v3, curve, bez, qbez, smooth, memo, put, latheZ, latheX, ringZ, ringX, discZ, gem, blob, dome, pipe, turned, finial, pendant, knob, panel, field, frame, mouldBox, rosette, scroll, beamSweep, opening, shift, archPts, archFn, offset2, topAt, light, flameAt, taper, CANDLE, MOON, rng, art, artH, artDisc, framed, label, cue, follow, sides, glaze, winLight, sealWindows, moveNodes, candleGroup, setSprite, drip, jet, fxCard, gobo, LIVE, mulc, curtain, hung } from './common.js';
import { book, openBook, sheet, papers, bottle } from './props.js';
import { chainV } from './fittings.js';

const ID = 'myrtle_bathroom';
const SX = 0.84, SZ = 1.3;                 // centre of the basin ring
const XS = [-11.45, -6.9, -2.4, 4.08, 8.48];
const ZS = [-7.28, -2.3, 7.5];
const YS = 3.5, RISE = 1.85;
const COLD = [0.62, 0.78, 0.85];

export function preMyrtle(W) {
  const S = sealWindows(W, ID, (w) => { w.height = 2.6; w.sill = 2.1; w.width = Math.min(w.width, 1.8); });
  if (S) { const n = S.windows.length; S.windows = S.windows.filter((w) => S.F.l(w.p[0], w.p[1])[0] < 8); if (S.windows.length < n) W.addWindow(ID, 8.48, -4.79, { w: 1.7, h: 2.2, sill: 2.6, shape: 'gothic' }); }
  W.addWindow(ID, -4.65, 7.5, { w: 1.5, h: 2.4, sill: 2.3, shape: 'lancet' });
  W.addWindow(ID, 6.28, 7.5, { w: 1.5, h: 2.4, sill: 2.3, shape: 'lancet' });
}

// ------------------------------------------------------------------ pieces
/** Cracked mirror filling an outline in local XY. */
function crackedMirror(g, P, cx, cy, R, z = 0, o = {}) {
  const pts = [];
  const Q = [...P, P[0]];
  for (let i = 0; i < Q.length - 1; i++) { const a = Q[i], b = Q[i + 1], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.1)); for (let k = 0; k < n; k++) pts.push([lerp(a[0], b[0], k / n), lerp(a[1], b[1], k / n)]); }
  M(g, 'mwood', 0.35); g.fill(P, z - 0.004); g.c(1);
  const n = pts.length, NR = 4, rings = [0, 0.12 + R() * 0.06, 0.32 + R() * 0.1, 0.6 + R() * 0.12, 1];
  const jit = pts.map(() => rings.map((r, k) => (k === 0 || k === NR ? 1 : 0.8 + R() * 0.4)));
  const at = (k, r) => { const p = pts[k % n], t = r === NR ? 1 : rings[r] * jit[k % n][r]; return [lerp(cx, p[0], t), lerp(cy, p[1], t)]; };
  const cracks = [];
  M(g, 'mirror');
  let i = 0;
  while (i < n) {
    const span = Math.min(n - i, 2 + R.int(0, 5));
    for (let k = i; k < i + span; k++) for (let r = 1; r < NR; r++) jit[k][r] = lerp(jit[i][r], jit[k][r], 0.25);
    const reach = R() < 0.6 ? NR : 2 + R.int(0, 1);
    cracks.push(Array.from({ length: reach + 1 }, (_, r) => at(i, r)));
    for (let r = 0; r < NR; r++) {
      if (o.missing && r > 0 && R() < o.missing) continue;
      if (r > 0 && r < NR && R() < 0.45) cracks.push(Array.from({ length: span + 1 }, (_, k) => at(i + k, r)));
      const N = v3.norm([(R() - 0.5) * 0.07, (R() - 0.5) * 0.07, 1]), dz = z + R() * 0.004, tone = 0.85 + R() * 0.15;
      g.c(tone, tone, tone * 0.97);
      const V = (k, rr) => { const p = at(k, rr); g.extra(1, 0, 0, rr === NR ? 0.8 : rr === NR - 1 ? 0.25 : 0.1); return g.vertex(p[0], p[1], dz, N[0], N[1], N[2], p[0] + cx * 3.1 + (o.seed || 0), p[1]); };
      for (let k = i; k < i + span; k++) {
        const a = V(k, r), b = V(k + 1, r), c = V(k + 1, r + 1), d = V(k, r + 1);
        const A = at(k, r), C = at(k + 1, r + 1), D = at(k, r + 1), cr = (C[0] - A[0]) * (D[1] - A[1]) - (C[1] - A[1]) * (D[0] - A[0]);
        if (cr > 0) { g.tri(a, c, d); if (r) g.tri(a, b, c); } else { g.tri(a, d, c); if (r) g.tri(a, c, b); }
      }
    }
    i += span;
  }
  g.reset(); M(g, 'ink');
  for (const c of cracks) for (let k = 0; k < c.length - 1; k++) {
    const a = c[k], b = c[k + 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, w = 0.0022, ox = (-(b[1] - a[1]) / l) * w, oy = ((b[0] - a[0]) / l) * w;
    const m = [(a[0] + b[0]) / 2 + (R() - 0.5) * l * 0.12, (a[1] + b[1]) / 2 + (R() - 0.5) * l * 0.12];
    for (const [p, q] of [[a, m], [m, b]]) g.face([p[0] - ox, p[1] - oy, z + 0.007], [p[0] + ox, p[1] + oy, z + 0.007], [q[0] + ox, q[1] + oy, z + 0.007], [q[0] - ox, q[1] - oy, z + 0.007], [0, 0, 1]);
  }
}

function oldChina(g, chip = 0.3, stain = 0.4) { M(g, 'china_old'); g.extra(1, 0, chip, stain); return g; }

/** Copper pillar tap; spout toward +z. */
function oldTap(g, x, y, z, broken = false) {
  put(g, memo('otap' + (broken ? 1 : 0), (g) => {
    M(g, 'oldcopper');
    g.lathe([[0.03, 0], [0.03, 0.01], [0.018, 0.025], [0.016, 0.1], [0.022, 0.11], [0.012, 0.13], [0.008, 0.16]], { seg: 8 });
    pipe(g, [[0, 0.07, 0], [0, 0.09, 0.08], [0, 0.06, 0.13]], 0.012, 6, 2);
    g.cyl(0, 0.045, 0.13, 0.014, 0.013, 0.02, 6, 0);
    if (!broken) { g.rod([-0.04, 0.16, 0], [0.04, 0.16, 0], 0.007, 0.007, 4); g.rod([0, 0.16, -0.04], [0, 0.16, 0.04], 0.007, 0.007, 4); for (const [a, b] of [[-0.04, 0], [0.04, 0], [0, -0.04], [0, 0.04]]) gem(g, a, 0.16, b, 0.011); }
    M(g, 'verdigris'); g.torus(0, 0.012, 0, 0.028, 0.006, 8, 3);
  }), x, y, z);
}

/** Chipped Victorian basin, back at z=0, projecting toward +z. */
function basin(g, R, o = {}) {
  const y = 0.86, w = 0.33, d = 0.48;
  const chipA = 0.15 + R() * 0.7, chipW = o.whole ? 0 : 0.05 + R() * 0.07, chipD = 0.03 + R() * 0.04;
  const chip = (u) => { const da = Math.abs(u - chipA); return da < chipW ? (1 - (da / chipW) ** 2) * chipD * (0.8 + 0.2 * Math.sin(u * 160)) : 0; };
  // plan: rounded rectangle blended toward a D
  const plan = (u, k) => { const a = u * PI, c = Math.cos(a), s = Math.sin(a); const e = 0.7; return [Math.sign(c) * Math.abs(c) ** e * w * k, 0.11 + s ** e * (d - 0.11) * k]; };
  // profile [k, dy] from underside, over the rim, into the bowl
  const prof = [[0.3, -0.24], [0.55, -0.225], [0.78, -0.18], [0.92, -0.11], [0.98, -0.05], [1.02, -0.03], [1.02, 0], [0.98, 0.012], [0.9, 0.008], [0.86, -0.03], [0.8, -0.1], [0.66, -0.16], [0.42, -0.195], [0.06, -0.2]];
  oldChina(g);
  const part = (i0, i1, facing, inner) => g.surf(28, i1 - i0, (u, v) => {
    let [k, yy] = prof[i0 + Math.round(v * (i1 - i0))];
    const c = chip(u); if (c > 0 && yy > -c) yy = -c + (yy + c) * 0.15;
    const [x, z] = plan(u, k); return [x, y + yy, z + (1 - k) * 0.1];
  }, { facing, su: 1, sv: 0.3, onVertex: (g, u, v) => { const c = chip(u), rimK = inner ? 1 - v : v; g.extra(inner ? 0.95 - v * 0.2 : 0.9, 0, c > 0.004 && rimK > 0.5 ? 1 : rimK > 0.6 ? 0.35 : 0.05, inner ? 0.3 + v * 0.65 : 0.3); } });
  part(0, 7, [0, -0.6, 1], false); part(7, 13, [0, 0.8, -0.6], true);
  // tap deck and splashback
  oldChina(g, 0.25, 0.45);
  g.bmm(-w - 0.005, y - 0.06, 0, w + 0.005, y + 0.008, 0.14, 0.015);
  g.surf(8, 3, (u, v) => { const x = (u * 2 - 1) * w; return [x, y - 0.05 - v * 0.19 * (1 - 0.3 * Math.abs(u * 2 - 1)), lerp(0.13, 0.2, v) * (1 - v * 0.2)]; }, { facing: [0, -0.3, 1] });
  g.prism([[-w, y], [w, y], [w, y + 0.12], ...curve(8, (t) => [lerp(w * 0.6, -w * 0.6, t), y + 0.12 + Math.sin(t * PI) * 0.07]), [-w, y + 0.12]], 0, 0.035, { bevel: 0.01 });
  g.reset();
  M(g, 'rust'); g.disc(0, y - 0.197, 0.21, 0.028, 8);
  if (o.water) { M(g, 'basinw', [0.8, 0.9, 0.7]); g.in(0, y - 0.12, 0.25, 0, () => g.disc(0, 0, 0, 0.2, 16), [1.2, 1, 0.72]); g.c(1); }
  oldTap(g, -0.13, y + 0.008, 0.085, o.broken); if (!o.single) oldTap(g, 0.13, y + 0.008, 0.085, R() < 0.3);
  if (o.fallen) return;
  // waste trap, supply pipes and iron brackets
  M(g, 'lead'); pipe(g, [[0, y - 0.23, 0.21], [0, y - 0.42, 0.21], [0, y - 0.5, 0.16], [0, y - 0.43, 0.1], [0, y - 0.43, 0]], 0.022, 6, 3);
  M(g, 'oldcopper'); for (const s of [-1, 1]) pipe(g, [[s * 0.13, y - 0.06, 0.07], [s * 0.13, 0.4, 0.06], [s * 0.13, 0.34, 0]], 0.01, 4, 2);
  M(g, 'rust'); for (const s of [-1, 1]) { g.bar([s * 0.24, y - 0.3, 0.01], [s * 0.24, y - 0.1, 0.3], 0.02, 0.02, 0); g.bx(s * 0.24 - 0.012, y - 0.34, 0, s * 0.24 + 0.012, y - 0.06, 0.02); }
  if (o.chain) { M(g, 'rust'); g.sag([0, y - 0.02, 0.14], [0.04, y - 0.19, 0.24], 0.03, 0.004, 5, 3); }
}

function toilet(g, R, broken) {
  // pan
  g.in(0, 0, 0.42, 0, () => {
    oldChina(g, 0.25, 0.5);
    g.in(0, 0, 0, 0, () => g.lathe([[0.13, 0], [0.14, 0.03], [0.1, 0.12], [0.11, 0.2], [0.19, 0.32], [0.2, 0.4], [0.17, 0.41], [0.15, 0.33], [0.07, 0.24], [0, 0.22]], { seg: 14, crease: 60, rmod: broken ? (t, v) => (v > 0.4 && v < 0.8 && t > 0.6 && t < 0.8 ? 0.8 : 1) : null }), [1, 1, 1.3]);
    g.reset();
    M(g, 'basinw', [0.7, 0.7, 0.5]); g.disc(0, 0.27, 0, 0.1, 10); g.c(1);
    if (!broken) { M(g, 'mwood'); g.in(0, 0.42, 0, 0, () => g.lathe([[0.13, 0], [0.21, 0], [0.21, 0.025], [0.13, 0.025], [0.13, 0]], { seg: 14 }), [1, 1, 1.3]); }
    else { M(g, 'mwood'); g.in(0.25, 0.02, 0.3, [0.1, 1, 0.05], () => g.lathe([[0.13, 0], [0.21, 0], [0.21, 0.025], [0.13, 0.025], [0.13, 0]], { seg: 8, arc: 4 })); }
  });
  // high cistern
  M(g, 'rust'); g.bmm(-0.26, 1.95, 0.04, 0.26, 2.25, 0.3, 0.02); g.bmm(-0.28, 2.25, 0.03, 0.28, 2.29, 0.32, 0.01);
  for (const s of [-1, 1]) g.bar([s * 0.18, 1.7, 0.04], [s * 0.18, 1.95, 0.26], 0.025, 0.025, 0);
  M(g, 'lead'); pipe(g, [[0, 1.95, 0.14], [0, 1.2, 0.1], [0, 0.5, 0.1], [0, 0.36, 0.2]], 0.025, 6, 3);
  M(g, 'rust'); g.rod([0.2, 2.2, 0.3], [0.3, 2.2, 0.36], 0.01, 0.01, 4);
  const len = broken ? 0.4 : 0.85; g.rod([0.3, 2.2, 0.36], [0.3, 2.2 - len, 0.36], 0.005, 0.005, 3, false);
  if (!broken) { oldChina(g, 0.2, 0.3); turned(g, 0.3, 2.2 - len - 0.1, 0.36, 0.1, 0.018, 2, 6); g.reset(); }
}

/** Plank door, hinge at x=0 extending toward +x. */
function plankDoor(g, w, h, R, o = {}) {
  const n = 5, pw = w / n, m = o.m || 'peel';
  for (let i = 0; i < n; i++) {
    if (o.gap === i) continue;
    const cut = o.rot ? R() * 0.12 * (i % 2 ? 1 : 0.3) : R() * 0.02, topCut = o.rot && R() < 0.3 ? R() * 0.2 : 0;
    M(g, m, 0.8 + R() * 0.2); g.extra(1, 0, R() * 0.6, 0); g.uvOff = [R() * 3, R() * 3];
    g.bmm(i * pw + 0.003, cut, -0.018, (i + 1) * pw - 0.003, h - topCut, 0.018, 0.006, { wear: 0 });
  }
  g.uvOff = [0, 0];
  M(g, m, 0.85); for (const y of [0.3, h - 0.3]) g.bmm(0.03, y - 0.05, 0.018, w - 0.03, y + 0.05, 0.03, 0.005, { wear: 0 });
  M(g, m, 0.75); for (const y of [0.3, h - 0.3]) g.bx(0.04, y - 0.06, -0.045, w - 0.04, y + 0.06, -0.018);
  g.bar([0.1, 0.36, -0.03], [w - 0.1, h - 0.36, -0.03], 0.1, 0.025, 0, [0, 0, 1]);
  g.reset();
  M(g, 'rust'); for (const y of [0.3, h - 0.3]) g.prism([[-0.01, y - 0.025], [w * 0.4, y - 0.012], [w * 0.46, y], [w * 0.4, y + 0.012], [-0.01, y + 0.025]], 0.03, 0.037);
  knob(g, w - 0.1, h * 0.52, 0.018, 0.025); g.bb(w - 0.1, h * 0.6, 0.022, 0.09, 0.05, 0.008, 0.003); g.bx(w - 0.16, h * 0.6, -0.06, w - 0.02, h * 0.6 + 0.025, -0.045);
}

/** Row of cubicles along the wall from x0, opening toward +z. */
function cubicles(R, x0, n, o = {}) {
  const w = 1.25, d = 1.75, h = 2.15, r = R.sub('cub' + x0 + (o.key || ''));
  const plan = [];
  for (let i = 0; i < n; i++) plan.push({ a: [0.15, 1.2, 0.5, 1.9, 0, 2.6, 0.9][(i * 3 + (o.seed || 0)) % 7], hang: r() < 0.3, gone: (i + (o.seed || 0)) % 5 === 3, broken: r() < 0.35, live: i === o.live });
  R.geo((g, q) => {
    for (let i = 0; i <= n; i++) {
      const x = x0 + i * w;
      // partition of vertical boards on iron feet
      const nb = 9;
      for (let k = 0; k < nb; k++) { if (q() < 0.06) continue; M(g, k % 4 ? 'peel' : 'peel2', 0.75 + q() * 0.25); g.extra(1, 0, q() * 0.6, 0.1); g.uvOff = [q() * 4, q() * 4]; const z = 0.05 + k * ((d - 0.1) / nb); g.bx(x - 0.02, 0.25 + q() * 0.08, z, x + 0.02, h - 0.1 - (q() < 0.15 ? q() * 0.3 : 0), z + (d - 0.1) / nb - 0.006); }
      g.uvOff = [0, 0]; g.reset();
      M(g, 'mwood'); g.bb(x, h - 0.08, d / 2, 0.06, 0.07, d, 0.01); g.bb(x, 0.3, d / 2, 0.055, 0.06, d - 0.05, 0.01);
      M(g, 'peel2'); g.extra(1, 0, 0.4, 0); g.bb(x, (h + 0.36) / 2, d, 0.09, h + 0.36, 0.09, 0.012, { wear: 0 }); g.reset();
      M(g, 'mwood'); finial(g, x, h + 0.36, d, 0.05, 6);
      M(g, 'rust'); g.cyl(x, 0, d * 0.5, 0.03, 0.02, 0.3, 6); g.cyl(x, 0, d, 0.06, 0.055, 0.12, 8);
    }
    M(g, 'mwood'); g.bb(x0 + (n * w) / 2, h + 0.02, d, n * w + 0.1, 0.08, 0.07, 0.012);
    // supply pipe along the wall
    M(g, 'lead'); g.rod([x0, 2.5, 0.08], [x0 + n * w, 2.5, 0.08], 0.025, 0.025, 6);
    plan.forEach((p, i) => {
      const x = x0 + i * w;
      g.in(x + w / 2, 0, 0.03, 0, () => toilet(g, q, p.broken));
      g.rod([x + w / 2 - 0.15, 2.5, 0.08], [x + w / 2 - 0.15, 2.28, 0.1], 0.012, 0.012, 4, false);
      M(g, 'peel'); g.extra(1, 0, 0.5, 0); g.uvOff = [q() * 5, q() * 5]; g.bx(x + w - 0.3, 0.25, d - 0.02, x + w - 0.04, h - 0.05, d + 0.02); g.reset(); M(g, 'mwood'); g.bb(x + w - 0.3, h / 2 + 0.1, d, 0.04, h - 0.3, 0.06, 0.008);
      // transom fretwork over each doorway
      if (q() < 0.75) { M(g, 'mwood'); for (let k = 1; k < 6; k++) if (q() < 0.8) g.bx(x + k * 0.16 - 0.012, h - 0.02, d - 0.012, x + k * 0.16 + 0.012, h + 0.3, d + 0.012, 'yY'); g.bb(x + w / 2, h + 0.32, d, w, 0.05, 0.05, 0.01); }
      if (!p.live) {
        if (p.gone) g.in(x + 0.3 + q() * 0.3, 0.05, d + 0.5 + q() * 0.6, [0, 0, 0], () => g.in(0, 0, 0, [-HP, q() * 3, 0], () => plankDoor(g, 0.85, 1.75, q, { rot: true, gap: 2 })));
        else g.in(x + 0.06, 0.25 + (p.hang ? 0.08 : 0), d, [0, i % 2 ? -Math.min(p.a, 1.5) : Math.min(p.a, 1.4), p.hang ? -0.09 : 0], () => plankDoor(g, 0.86, 1.75, q, { rot: q() < 0.6, gap: q() < 0.25 ? q.int(1, 3) : -1, m: i % 3 ? 'peel' : 'peel2' }));
      }
      if (q() < 0.5) R.fx.web([x + 0.03, h - 0.1, 0.06], [1, 0, 0], [0, -0.6, 0.8], 0.5, 0.7);
      R.fx.wallStain(x + w / 2, 1.2, 0.035, 0.9, 2.2, 0.5, [0.1, 0.12, 0.05]);
    });
  });
  for (let i = 0; i <= n; i++) R.solid(x0 + i * w, d / 2, 0.1, d, h, 0, { shadow: 0.3 });
  for (let i = 0; i < n; i++) { R.solid(x0 + (i + 0.5) * w, 0.45, 0.45, 0.6, 0.45, 0, { shadow: 0.4 }); R.solid(x0 + (i + 1) * w - 0.17, d, 0.26, 0.08, h, 0, { shadow: false }); }
  return { w, d, x: (i) => x0 + i * w };
}

function stubs(R, x, y, z, n, li = 0, o = {}) {
  const r = R.sub(`st${x}${z}`), L = [];
  for (let i = 0; i < n; i++) L.push([x + (i - (n - 1) / 2) * (o.dx ?? 0.14), z + (i - (n - 1) / 2) * (o.dz ?? 0) + (r() - 0.5) * 0.05, 0.05 + r() * 0.1]);
  R.geo(() => { for (const [a, b, h] of L) { const g = R.d; M(g, 'rust'); g.lathe([[0, 0], [0.05, 0], [0.065, 0.015], [0, 0.008]], { x: a, y, z: b, seg: 8 }); M(g, 'wax', [0.8, 0.75, 0.62]); g.lathe([[0.045, 0.008], [0.028, 0.025], [0.024, h], [0.012, h - 0.008], [0, h - 0.01]], { x: a, y, z: b, seg: 7 }); g.rod([a + 0.024, y + h, b], [a + 0.034, y + 0.01, b + 0.01], 0.006, 0.01, 4, false); g.c(1); } });
  const fs = L.map(([a, b, h]) => flameAt(R, a, y + h, b, { w: 0.02, h: 0.06 }));
  const l = li ? light(R, x + (o.lx || 0), y + 0.7, z + (o.lz || 0), li, o.r || 6, { flicker: 0.16, color: [1, 0.6, 0.3], vol: 0.15 }) : null;
  R.flame(fs, { light: l });
  return l;
}

// ------------------------------------------------------------------ the ring of basins
const NF = 8, APO = 0.95; // octagon apothem
function basinRing(R) {
  const fw = 2 * APO * Math.tan(PI / NF);
  const SECRET = 5;
  R.post(SX, SZ, APO + 0.5, 1.0, { walk: false });
  R.post(SX, SZ, APO, 4, { shadow: false });
  const faceYaw = (i) => (i / NF) * TAU + PI / NF;
  R.at(SX, 0, SZ, 0, () => {
    R.geo((g, q) => {
      const oct = { seg: NF, flat: true, minSeg: 8 }; // vertices fall on multiples of 45 degrees
      const k = 1 / Math.cos(PI / NF), O = (P) => g.lathe(P.map(([r, y]) => [r * k, y]), oct);
      M(g, 'mtrim');
      g.c(0.8); O([[APO + 0.75, 0], [APO + 0.75, 0.1], [APO + 0.72, 0.13], [APO + 0.1, 0.13]]); g.c(1);
      O([[APO + 0.12, 0.13], [APO + 0.12, 0.3], [APO + 0.04, 0.38], [APO, 0.42]]);
      M(g, 'otile'); O([[APO, 0.42], [APO, 1.25]]);
      M(g, 'mtrim'); O([[APO, 1.25], [APO + 0.1, 1.3], [APO + 0.12, 1.36], [APO + 0.1, 1.4], [APO - 0.02, 1.4]]);
      O([[APO - 0.02, 1.4], [APO - 0.02, 2.75]]);
      O([[APO - 0.02, 2.75], [APO + 0.08, 2.82], [APO + 0.16, 2.95], [APO + 0.18, 3.05], [APO - 0.1, 3.08], [APO * 0.6, 3.3], [0.42, 3.6], [0.36, 3.75]]);
      // the great soil stack rising into the vault
      M(g, 'mstone'); g.lathe([[0.4, 3.7], [0.36, 3.9], [0.36, 5.6]], { seg: 8, flat: true, minSeg: 8 });
      for (let i = 0; i < 4; i++) { const a = i * HP + PI / 4, c = Math.cos(a), s = Math.sin(a); M(g, i % 2 ? 'oldcopper' : 'lead'); const rr = i % 2 ? 0.05 : 0.08; pipe(g, [[c * 0.5, 3.3, s * 0.5], [c * 0.46, 3.8, s * 0.46], [c * 0.46, 4.6, s * 0.46], [c * 0.7, 4.9, s * 0.7], [c * 1.3, 5.0, s * 1.3], [c * 1.5, 5.5, s * 1.5]], rr, 8, 3); M(g, 'rust'); for (const y of [4.0, 4.5]) g.cyl(c * 0.46, y, s * 0.46, rr * 1.3, rr * 1.3, 0.06, 8, 3); }
      for (let i = 0; i < NF; i++) {
        const yaw = faceYaw(i);
        // corner colonnettes
        const a = (i / NF) * TAU, cx = Math.sin(a) * APO * k, cz = Math.cos(a) * APO * k;
        M(g, 'mtrim'); g.lathe([[0.07, 1.4], [0.07, 1.46], [0.045, 1.5], [0.045, 2.65], [0.07, 2.72], [0.07, 2.78]], { x: cx, z: cz, seg: 8 });
        finial(g, cx * 1.08, 3.06, cz * 1.08, 0.06, 6);
        g.in(Math.sin(yaw) * APO, 0, Math.cos(yaw) * APO, yaw, () => {
          if (i !== SECRET) basin(g, q, { water: i % 3 === 0, broken: i === 2, chain: i % 2, whole: i === 6 });
          const P = shift(archPts('gothic', fw - 0.2, 1.2, 6, { rise: 0.42 }), 0, 1.5);
          M(g, 'rust'); g.archMould(P, 'archivoltS', 0.05, 0.04, -0.02); g.bb(0, 1.48, 0.0, fw - 0.12, 0.04, 0.06, 0.01);
          crackedMirror(g, P, (q() - 0.5) * 0.3, 1.8 + q() * 0.5, q, -0.005, { missing: i % 3 === 1 ? 0.2 : 0.04, seed: i * 1.7 });
          // candle bracket
          if (i % 2 === 0) { M(g, 'rust'); pipe(g, [[0, 2.86, 0.1], [0, 2.8, 0.3], [0, 2.86, 0.42]], 0.012, 4, 2); }
          if (i === 3 || i === 6) jet(g, [[-0.13, 0.91, 0.215], [-0.13, 0.8, 0.22], [-0.13, 0.72, 0.222]], 0.005, 0.004, [0.7, 0.8, 0.8], 0.6, 4);
          if (i === 0) drip(g, 0.13, 0.91, 0.215, 0.18, 0.3);
          R.fx.in(Math.sin(yaw) * APO, 0, Math.cos(yaw) * APO, yaw, () => R.fx.wallStain(0, 0.5, 0.012, 0.5, 0.7, 0.5, [0.08, 0.1, 0.05]));
        });
      }
    });
    for (let i = 0; i < NF; i += 2) { const yaw = faceYaw(i), rr = APO + 0.42; stubs(R, Math.sin(yaw) * rr, 2.86, Math.cos(yaw) * rr, 1, i === 6 || i === 2 ? 8 : 0, { r: 7, lx: Math.sin(yaw) * 0.6, lz: Math.cos(yaw) * 0.6 }); }
    // a few more stubs left on the ledge
    for (const i of [1, 3, 7]) R.at(Math.sin(faceYaw(i)) * (APO + 0.05), 0, Math.cos(faceYaw(i)) * (APO + 0.05), faceYaw(i), () => stubs(R, 0.05, 1.4, 0.02, 2, 0, { dx: 0.3 }));

    // ---- the basin with the serpent scratched on its tap
    const yaw = faceYaw(SECRET), st = R.state('chamber', { open: 0 });
    R.at(Math.sin(yaw) * APO, 0, Math.cos(yaw) * APO, yaw, () => {
      R.geo((g) => {
        // dark mouth behind the basin
        g.m('void'); g.fill(shift(archPts('round', 0.66, 1.05, 8), 0, 0.14), 0.012);
        M(g, 'verdigris'); for (let i = 0; i < 3; i++) ringZ(g, 0, 0.62, 0.016 + i * 0.002, 0.3 - i * 0.09, 0.012, 20, 4);
      });
      R.mover(0, 0, 0.025, 0, (g) => {
        const q = rng('secret');
        M(g, 'otile'); g.prism(shift(archPts('round', 0.7, 1.1, 8), 0, 0.13), -0.02, 0.0);
        g.in(0, 0, 0.0, 0, () => {
          basin(g, q, { whole: true, single: false });
          // tiny engraved serpent on the tap
          M(g, 'verdigris'); g.tube(curve(10, (t) => [-0.13 + 0.0185, 0.86 + 0.03 + t * 0.07, 0.085 + Math.sin(t * 9) * 0.008]), 0.003, { seg: 3 });
        });
      }, (t, dt, m) => { const k = follow(m, st.open, dt, 0.6); const sh = k > 0 && k < 1 ? Math.sin(t * 60) * 0.006 : 0; return { x: sh, y: -k * 1.25, z: k * 0.05 }; }, { pad: 2 });
      const glow = R.light(0, 0.7, 0.5, { i: 5, r: 5, color: [0.4, 0.9, 0.6], mode: 'always', flicker: 0.1, vol: 0.4 }); glow.on = st.open;
      const c = cue(R, 0, 0.9, 0.4);
      R.use(0, 1.0, 0.35, '对蛇形刻痕低语 Whisper to the serpent mark', (cx, s, W) => {
        if (!st.open) { st.open = 1; glow.on = 1; c.sound('secret_open', 0.8); c.sound('stair_grind', 0.6); c.burst('dust', [0.5, 0.6, 0.5], 1); c.say('嘶嘶声中，刻着小蛇的水龙头亮起白光，水池缓缓沉了下去……（再次互动可滑入管道）', 'At the hiss the serpent tap glows white and the sink sinks away. Use again to slide down the pipe', 5); return; }
        c.sound('whoosh', 0.8);
        if (c.travel('chamber_of_secrets')) { W.ctx?.events.emit('passage:used', { id: 'passage_chamber', from: ID, to: 'chamber_of_secrets' }); c.toast('你顺着湿滑的管道一路滑向深处', 'You slide down the slimy pipe into the depths', 4); }
        st.open = 0; glow.on = 0;
      }, { id: 'chamber', r: 0.7 });
    });
  });
}

// ------------------------------------------------------------------ shell
function shell(R, Sd) {
  R.geo((g, q) => {
    // floor with puddle weights
    const puddles = [[SX, SZ, 4.2, 0.8], [-3, -4.2, 2.8, 0.85], [4.5, -3.5, 2.4, 0.75], [-8, 2, 2.6, 0.75], [5.5, 4.5, 2.2, 0.7], [-4.6, 0.2, 2.2, 0.75], [1, -4.5, 2, 0.9], [-1.5, 5, 2, 0.7], [-8.5, -3.5, 1.8, 0.6]];
    M(g, 'wfloor');
    g.surf(60, 44, (u, v) => [lerp(R.x0, R.x1, u), 0, lerp(R.z0, R.z1, v)], { facing: [0, 1, 0], uv: (u, v, p) => [p[0], p[2]], onVertex: (g, u, v, p) => {
      let w = 0; for (const [x, z, r, k] of puddles) w = Math.max(w, k * smoothstep(r, r * 0.2, Math.hypot(p[0] - x, p[2] - z)));
      const e = Math.min(p[0] - R.x0, R.x1 - p[0], p[2] - R.z0, R.z1 - p[2]);
      g.extra(0.6 + 0.4 * smoothstep(0, 1.2, e), 0, 0, w);
    } });
    g.reset();
    // vaults
    for (let i = 0; i < XS.length - 1; i++) for (let j = 0; j < ZS.length - 1; j++) vaultBay(g, XS[i], ZS[j], XS[i + 1], ZS[j + 1], YS, RISE, { web: mat('mvault'), rib: mat('mtrim'), pointed: 0.5, edges: 'xz' + (i === XS.length - 2 ? 'X' : '') + (j === ZS.length - 2 ? 'Z' : ''), rw: 0.26, n: j ? 8 : 6, boss: !(i === 2 && j === 1) });
    M(g, 'mtrim');
    for (const [x, z] of COLS) column(g, x, 0, z, 0.3, YS, { cluster: 4 });
    for (const S of Sd.list) {
      const along = S.alongX ? XS : ZS;
      for (let i = 1; i < along.length - 1; i++) S.g(g, along[i], () => { M(g, 'mtrim'); if (S.doors.some((d) => Math.abs(S.of(d) - along[i]) < 1.4) || S.key === 'n' || S.key === 'w') corbel(g, 0, YS, 0.45, 0.6, 0.35); else wallShaft(g, 0, 0, YS, 0.18, { triple: true }); });
      // tiled dado
      S.g(g, 0, () => {
        for (const [a, b] of S.spans(0, 1.9, 0.28)) {
          M(g, 'otile'); g.vgrid(a, 0, b, 1.95, 0.025, Math.max(1, Math.ceil((b - a) / 2)), 2, (x, y) => 0.7 + 0.3 * Math.min(1, y));
          M(g, 'glaze', [0.08, 0.13, 0.1]); g.mould(a, b, 1.95, [[0, 0], [0.05, 0], [0.06, 0.03], [0.04, 0.07], [0, 0.08]], 0.06, 0.08); g.c(1);
        }
        R.fx.in(S.x, 0, S.z, S.yaw, () => { for (let u = S.lo + 1; u < S.hi - 1; u += 2 + q() * 3) R.fx.wallStain(u, 2.6 + q(), 0.04, 1 + q() * 1.5, 2 + q() * 2, 0.35 + q() * 0.3, [0.05, 0.08, 0.04]); });
      });
    }
  });
  for (const [x, z] of COLS) R.post(x, z, 0.42, 3.5);
}
const COLS = [[-6.9, -2.3], [-2.4, -2.3], [4.08, -2.3]];

// ------------------------------------------------------------------ decay
function shard(g, x, z, s, R, y = 0) {
  const n = 5, P = []; for (let i = 0; i < n; i++) { const a = (i / n) * TAU + R() * 0.6, r = s * (0.5 + R() * 0.6); P.push([Math.cos(a) * r, Math.sin(a) * r * 0.8]); }
  g.in(x, y, z, [(R() - 0.5) * 0.3, R() * 6, (R() - 0.5) * 0.3], () => g.slab(P, 0, s * (0.15 + R() * 0.3)));
}
function debris(g, x, z, r, n, R) {
  for (let i = 0; i < n; i++) {
    const a = R() * TAU, d = r * R() * R() * 1.1, s = (0.03 + R() * R() * 0.13) * (1.3 - (d / r) * 0.7);
    if (i % 6 === 0) M(g, 'china_old', 0.45); else M(g, i % 3 ? 'mtrim' : 'mstone', 0.55 + R() * 0.4);
    shard(g, x + Math.cos(a) * d, z + Math.sin(a) * d, s, R);
  }
  g.c(1);
}
function plank(g, x, y, z, len, yaw, R, tilt = 0, m = 'peel') { M(g, m, 0.7 + R() * 0.3); g.extra(1, 0, 0.6, 0); g.uvOff = [R() * 4, R() * 4]; g.in(x, y, z, [0, yaw, tilt], () => g.bb(0, 0.015, 0, len, 0.03, 0.16, 0.006, { wear: 0 })); g.reset(); }
function slatBench(g, len, R, broken) {
  for (let i = 0; i < 4; i++) {
    if (broken && i === 2) { plank(g, 0.3, 0, 0.5, len * 0.7, 0.3, R, 0, 'peel2'); continue; }
    M(g, 'mwood', 0.7 + R() * 0.3); const l = broken && i === 3 ? len * 0.6 : len; g.bb((len - l) / 2, 0.44, (i - 1.5) * 0.11, l, 0.035, 0.095, 0.008);
  }
  g.c(1); M(g, 'rust');
  for (const s of [-1, 1]) g.in(s * (len / 2 - 0.25), 0, 0, HP, () => { g.bb(0, 0.41, 0, 0.44, 0.03, 0.04, 0.005); for (const e of [-1, 1]) pipe(g, [[e * 0.15, 0.41, 0], [e * 0.12, 0.22, 0], [e * 0.22, 0, 0]], 0.02, 5, 3); g.rod([-0.13, 0.2, 0], [0.13, 0.2, 0], 0.012, 0.012, 4, false); });
  g.rod([-len / 2 + 0.25, 0.2, 0], [len / 2 - 0.25, 0.2, 0], 0.012, 0.012, 4, false);
}
function pail(g, x, z, R, tipped) {
  g.in(x, tipped ? 0.17 : 0, z, tipped ? [0, R() * 6, 1.45] : R() * 6, () => {
    M(g, 'pewter', 0.45); g.lathe([[0, 0.01], [0.14, 0], [0.19, 0.34], [0.18, 0.34], [0.13, 0.03], [0, 0.03]], { seg: 12 }); g.torus(0, 0.34, 0, 0.188, 0.008, 12, 3);
    g.tube(curve(8, (t) => [Math.cos(t * PI) * 0.19, 0.32 + Math.sin(t * PI) * (tipped ? 0.05 : 0.16), Math.sin(t * PI) * 0.1]), 0.005, { seg: 3 }); g.c(1);
    if (!tipped) { M(g, 'basinw'); g.disc(0, 0.25, 0, 0.165, 12); }
  });
}

/** The caretaker's abandoned trolley of buckets and rags. */
function caretaker(R, x, z, yaw) {
  R.at(x, 0, z, yaw, () => {
    R.solid(0, 0, 1.1, 0.6, 1.0);
    R.geo((g, q) => {
      M(g, 'rust');
      for (const i of [-1, 1]) for (const j of [-1, 1]) { g.cyl(i * 0.5, 0.12, j * 0.26, 0.015, 0.015, 0.85, 5, 0); ringZ(g, i * 0.5, 0.07, j * 0.26, 0.06, 0.015, 10, 4); }
      pipe(g, [[0.5, 0.95, -0.26], [0.65, 1.05, -0.2], [0.65, 1.05, 0.2], [0.5, 0.95, 0.26]], 0.015, 5, 2);
      M(g, 'mwood'); for (const y of [0.2, 0.8]) for (let k = 0; k < 4; k++) { g.jit(0.3); g.bb(0, y, -0.21 + k * 0.14, 1.06, 0.03, 0.13, 0.006); } g.c(1);
      g.in(-0.25, 0.215, 0, 0, () => pail(g, 0, 0, q, false));
      for (let i = 0; i < 5; i++) bottle(g, -0.4 + i * 0.13, 0.815, -0.12 + (i % 2) * 0.08, [0, 5, 6, 1, 2][i], [[0.2, 0.25, 0.12], [0.3, 0.2, 0.1], [0.15, 0.22, 0.25]][i % 3], 1.2);
      hung(g, 0.25, 0.82, 0.27, 0.3, 0.35, 0.15, 'rag', 1, 0.02);
      M(g, 'rag', 0.8); g.soft(0.25, 0.32, 0, 0.36, 0.2, 0.36, 0.08, 0.03, 1); g.c(1);
      // mop propped against it
      M(g, 'mwood'); g.rod([-0.75, 0.05, 0.1], [-0.5, 1.5, -0.05], 0.015, 0.015, 5);
      M(g, 'rag'); for (let i = 0; i < 12; i++) { const a = i * 2.4; g.tube([[-0.74, 0.14, 0.1], [-0.75 + Math.cos(a) * 0.06, 0.06, 0.1 + Math.sin(a) * 0.06], [-0.75 + Math.cos(a) * 0.16, 0.012, 0.1 + Math.sin(a) * 0.16]], 0.012, { seg: 3 }); }
    });
    stubs(R, 0.3, 0.815, -0.1, 2, 4, { dx: 0.12, lz: -0.5, r: 5 });
  });
}

function dressing(R, Sd) {
  // a run of wall basins beneath the great window, one torn away
  Sd.s.at(SX, () => {
    R.solid(0, 0.3, 3.0, 0.6, 1.0);
    R.geo((g, q) => {
      M(g, 'mtrim'); g.bmm(-1.5, 0, 0, 1.5, 0.12, 0.7, 0.02, { skip: 'y' });
      g.in(0, 0.0, 0.04, 0, () => {
        for (const [x, k] of [[-1.0, 0], [0, 1], [1.0, 2]]) g.in(x, 0.0, 0, 0, () => {
          if (k === 1) { // torn off: stubs and a scar
            M(g, 'oldcopper'); for (const s of [-1, 1]) pipe(g, [[s * 0.13, 0.3, 0], [s * 0.13, 0.6, 0.06], [s * 0.16, 0.72, 0.14]], 0.01, 4, 2);
            M(g, 'lead'); pipe(g, [[0, 0.43, 0], [0, 0.43, 0.12], [0.03, 0.38, 0.2]], 0.022, 6, 2);
            g.m('black'); discZ(g, 0, 0.43, 0.005, 0.05, 10);
            return;
          }
          basin(g, q, { water: k === 0, broken: k === 2, chain: true, single: k === 2 });
          if (k === 0) jet(g, [[0.13, 0.91, 0.215], [0.13, 0.8, 0.22], [0.13, 0.74, 0.222]], 0.005, 0.004, [0.7, 0.8, 0.8], 0.6, 4);
        });
        M(g, 'lead'); g.rod([-1.6, 0.3, 0.05], [1.6, 0.3, 0.05], 0.03, 0.03, 6);
        for (const x of [-1.0, 1.0]) { g.in(x, 0, 0, 0, () => { const P = shift(archPts('gothic', 0.6, 0.75, 5, { rise: 0.3 }), 0, 1.2); M(g, 'rust'); g.archMould(P, 'archivoltS', 0.04, 0.03, 0); crackedMirror(g, P, 0.1, 1.5, q, 0.005, { missing: x > 0 ? 0.3 : 0.08, seed: x * 5 }); }); }
      });
      // what is left of the fallen basin
      oldChina(g, 0.5, 0.6); for (let i = 0; i < 16; i++) { const a = q() * 6, d = q() * q() * 0.8; shard(g, 0.1 + Math.cos(a) * d, 1.2 + Math.sin(a) * d * 0.6, 0.04 + q() * (0.14 - d * 0.1), q); }
      for (let i = 0; i < 4; i++) g.in(0.1 + (q() - 0.5) * 0.5, 0.0, 1.15 + (q() - 0.5) * 0.3, [0.3 * q(), q() * 6, 0], () => g.lathe([[0.12, 0], [0.2, 0.06], [0.24, 0.14], [0.22, 0.14], [0.18, 0.07], [0.11, 0.02]], { seg: 5, arc: 1.3 }));
      g.reset();
    });
  });

  // slatted benches in the open floor
  const bench = (x, z, yaw, len, broken) => { R.solid(x, z, len, 0.45, 0.46, yaw); R.geo((g, q) => g.in(x, 0, z, yaw, () => slatBench(g, len, q, broken))); };
  bench(-6.2, 3.4, 0.5, 2.2, true);
  bench(6.4, 1.6, HP + 0.08, 2.0, false);
  R.geo((g, q) => {
    g.in(6.4, 0.46, 1.6, HP + 0.08, () => { openBook(g, 0.4, 0, 0, 0.4, 1, [0.15, 0.12, 0.1]); hung(g, -0.5, 0, 0.16, 0.35, 0.3, 0.2, 'rag', 1, 0.03); });
  });
  caretaker(R, -8.0, 4.9, 0.6);

  // salvaged boards leaning on the wall and strewn about
  R.geo((g, q) => {
    g.in(-7.6, 0, 7.5, PI, () => { for (let i = 0; i < 7; i++) g.in(-0.6 + i * 0.17, 0, 0.55 + i * 0.02, 0, () => g.in(0, 0, 0, [-0.26 - q() * 0.05, 0, 0], () => { M(g, i % 3 ? 'peel' : 'peel2', 0.8); g.extra(1, 0, 0.6, 0); g.uvOff = [q() * 4, q() * 4]; g.bx(-0.08, 0, -0.015, 0.08, 1.3 + q() * 0.5, 0.015); })); g.reset(); });
    for (let i = 0; i < 9; i++) plank(g, -7.6 + (q() - 0.5) * 1.2, i * 0.012, -0.6 + (q() - 0.5) * 1.0, 0.8 + q() * 1.0, q() * 3, q, 0, i % 2 ? 'peel' : 'mwood');
    for (let i = 0; i < 5; i++) plank(g, -7.8 + (q() - 0.5), i * 0.012, 3.2 + (q() - 0.5) * 0.6, 0.6 + q() * 0.9, q() * 3, q);
    // a collapsed partition lying by the west cubicles
    g.in(-8.4, 0.06, 1.4, [0, 0.35, 0], () => { for (let k = 0; k < 7; k++) if (k !== 3) plank(g, (q() - 0.5) * 0.1, 0, (k - 3) * 0.18, 1.5 + q() * 0.3, (q() - 0.5) * 0.05, q); M(g, 'mwood'); for (const s of [-0.6, 0.6]) g.bb(s, 0.05, 0, 0.07, 0.05, 1.3, 0.01); });
    // a toppled cistern
    g.in(-3.6, 0.14, -3.3, [0.1, 0.7, 0.15], () => { M(g, 'rust'); g.bb(0, 0, 0, 0.52, 0.26, 0.3, 0.02); g.m('black'); g.hrect(-0.23, -0.12, 0.23, 0.12, 0.132); });
    M(g, 'lead'); pipe(g, [[-3.3, 0.05, -3.2], [-2.8, 0.04, -3.0], [-2.3, 0.04, -3.3], [-1.9, 0.06, -3.1]], 0.025, 6, 3);
    pail(g, 3.3, -2.9, q, true); pail(g, -1.6, -3.9, q, false); pail(g, 7.3, -2.1, q, false);
    for (const [x, z, r, n] of [[-8.6, 6.7, 0.7, 16], [7.4, 3.3, 0.9, 22], [4.3, -1.8, 0.8, 10], [-9.5, -1.8, 1.0, 16], [7.8, -6.6, 0.9, 14], [-2.2, 7.0, 0.8, 12], [3.9, 7.0, 0.7, 10], [-6.6, -2.6, 0.8, 10]]) debris(g, x, z, r, n, q);
    // cast-iron radiator, half off the wall
    Sd.e.g(g, 4.6, () => { M(g, 'rust'); g.in(0, 0, 0.15, [0.06, 0, 0.03], () => { for (let i = 0; i < 14; i++) { const x = -0.65 + i * 0.1; for (const z of [-0.05, 0.05]) g.cyl(x, 0.15, z, 0.035, 0.035, 0.6, 6, 0); g.bb(x, 0.76, 0, 0.07, 0.06, 0.17, 0.02); g.bb(x, 0.15, 0, 0.07, 0.06, 0.17, 0.02); } }); pipe(g, [[0.75, 0.2, 0.15], [1.0, 0.2, 0.15], [1.05, 0.1, 0.1], [1.05, 0, 0.1]], 0.02, 5, 2); });
    // overhead pipe runs feeding the cubicles
    M(g, 'lead'); g.tube([[-11.32, 3.2, -7.1], [7.5, 3.2, -7.1], [7.7, 3.0, -7.1], [7.7, 2.5, -7.15], [6.9, 2.5, -7.2]], 0.045, { seg: 6 });
    M(g, 'oldcopper'); g.tube([[-7.4, 3.2, -7.15], [-7.4, 2.95, -7.15], [-6.2, 2.95, -7.15], [-6.0, 2.8, -7.15], [-6.0, 2.5, -7.2], [-5.6, 2.5, -7.2]], 0.025, { seg: 6 });
    M(g, 'rust'); for (let x = -10; x < 7.5; x += 2.2) g.bx(x, 3.15, -7.28, x + 0.05, 3.25, -7.04);
  });
  R.solid(R.x1 - 0.15, 4.6, 0.3, 1.5, 0.8);
  R.solid(-7.6, 7.2, 1.4, 0.6, 1.6);
}

function build(R) {
  const Sd = sides(R);
  moveNodes(R, () => [-3.8, 0.2]);
  shell(R, Sd);
  R.windows.forEach((w, i) => {
    glaze(R, w, 'leaded3', { fn: (g, I) => {
      const iw = I.w * 0.9, ih = I.h * 0.97, z = -I.depth + 0.08, q = rng('mw' + i);
      M(g, 'mtrim'); g.bb(0, ih * 0.36, z, 0.09, ih * 0.72, 0.14, 0.02);
      for (const s of [-1, 1]) beamSweep(g, shift(archPts('lancet', iw / 2, 1, 5, { sill: false, rise: Math.min(0.8, ih * 0.3) }), s * iw / 4, ih * 0.62).map((p) => [p[0], Math.min(p[1], topAt(I.inner, clamp(p[0], -iw / 2 + 0.02, iw / 2 - 0.02))), z]), 0.1, 0.07, [0, 0, 1], 0);
      g.archMould(I.pts, 'archivoltS', 0.2, 0.1); g.bmm(-I.w / 2 - 0.2, -0.14, -0.1, I.w / 2 + 0.2, 0, 0.18, 0.03);
      M(g, 'rust'); for (let y = 0.5; y < ih * 0.65; y += 0.55) g.bx(-iw / 2, y, z - 0.05, iw / 2, y + 0.025, z - 0.03);
      if (i >= 2) { M(g, 'mwood'); for (let k = 0; k < (i === 3 ? 4 : 2); k++) { g.jit(0.3); g.in((q() - 0.5) * 0.2, 0.4 + k * 0.42 + q() * 0.2, -0.12 - k * 0.03, [0, 0, (q() - 0.5) * 0.5], () => g.bb(0, 0, 0, I.w + 0.1, 0.2, 0.03, 0.008)); } g.c(1); }
      R.fx.in(w.x, w.sill, w.z, w.yaw, () => { R.fx.web([-I.w / 2 + 0.05, ih * 0.6, -0.2], [1, 0, 0], [0, -1, 0], 0.7, 0.8); R.fx.wallStain(0, -1.0, 0.04, I.w, 1.8, 0.6, [0.05, 0.07, 0.04]); });
    } });
    const main = i === 0;
    winLight(R, w, { day: main ? 14 : i === 3 ? 0 : 6, r: main ? 10 : 7, d: 1.5, color: [0.7, 0.85, 0.9], vol: 0.2, moon: i < 3 ? (main ? 34 : 16) : 0, mr: 14, angle: 28, skew: 0.1, mvol: 0.6, shaft: main ? 0.5 : i === 3 ? 0 : 0.2, run: 6, shaftCol: [0.8, 0.92, 1], gobo: i === 3 ? null : [1.8, 6.5, 0.5], goboO: { a: main ? 0.9 : 0.6, c: [0.8, 0.92, 1], moon: 0.9 } });
    if (i < 2) R.onWall(w, () => R.light(0, w.sill + w.h * 0.8, 0.4, { mode: 'day', i: main ? 60 : 26, r: 15, color: [0.7, 0.9, 0.9], keep: true, flicker: 0, dir: [0.1, -0.75, 1], angle: 30, size: 0.6, vol: 0.4 }));
  });

  basinRing(R);
  dressing(R, Sd);

  // ---- cubicles
  Sd.n.at(0, () => {
    const C = cubicles(R, -5.6, 10, { live: 6, key: 'n' });
    const x = C.x(6), st = R.state('myrtle', { k: 0, n: 0 }), c = cue(R, x + 0.6, 1.2, 1.2);
    R.mover(x + 0.06, 0.25, C.d, 0, (g) => plankDoor(g, 0.86, 1.75, rng('md'), { rot: true, m: 'peel2' }), (t, dt, m) => { const idle = Math.sin(t * 0.7) * 0.12 - 0.5; return { ry: idle - Math.sin(clamp(st.k, 0, 1) * PI) * 1.0 + (st.k > 0 ? Math.sin(t * 20) * 0.05 * st.k : 0) }; }, { pad: 1.5 });
    const ghost = R.sprite('orb', x + 0.62, 1.5, C.d + 0.5, 0.5, 0.8, { color: [0.6, 0.8, 1], i: 0.5, always: true }); ghost.on = 0;
    const wisp = R.sprite('wisp', x + 0.62, 0.6, C.d + 0.4, 0.5, 2.0, { color: [0.6, 0.8, 1], i: 0.5, a: 0.8, always: true }); wisp.on = 0;
    const gl = R.light(x + 0.62, 1.6, C.d + 0.8, { i: 6, r: 6, color: [0.55, 0.75, 1], mode: 'always', flicker: 0.2, vol: 0.5 }); gl.on = 0;
    const lines = [['“这是女生盥洗室！走开，让我一个人待着！”', '"This is a girls\' bathroom! Go away and leave me in peace!"'], ['“没有人在乎可怜的、哭哭啼啼的我……”', '"Nobody cares about miserable, moaning me..."'], ['“你也是来朝我扔东西的吗？”隔间里传来一阵抽泣', '"Have you come to throw something at me too?" A sob echoes from the cubicle']];
    R.use(x + 0.6, 1.2, C.d + 0.1, '敲敲隔间门 Knock on the cubicle', (cx, s, W) => { st.k = 1.6; const l = lines[st.n++ % 3]; c.sound('knock', 0.5); c.sound('ghost', 0.7); c.sound('splash', 0.6); c.burst('splash', [0.7, 0.85, 1], 1.3); c.say(l[0], l[1], 4.5); setSprite(W, ghost, 1); setSprite(W, wisp, 1); gl.on = 1; }, { id: 'moan', r: 0.8 });
    R.update((dt, t, W) => { if (st.k > 0) { st.k -= dt * 0.3; gl.on = clamp(st.k, 0, 1); if (st.k <= 0) { gl.on = 0; setSprite(W, ghost, 0); setSprite(W, wisp, 0); } } });
  });
  Sd.w.at(1.6, () => cubicles(R, -3.1, 5, { seed: 2, key: 'w' }));

  // ---- illicit brewing left in the corner cubicle zone: a cauldron on the floor
  R.at(6.4, 0, -3.9, 0.4, () => {
    R.geo((g, q) => {
      for (let i = 0; i < 7; i++) { const a = i * 0.9; M(g, 'mtrim', 0.7); g.in(Math.cos(a) * 0.4, 0.06, Math.sin(a) * 0.4, a, () => g.bb(0, 0, 0, 0.2, 0.12, 0.12, 0.02)); }
      g.c(1); M(g, 'coals'); g.disc(0, 0.03, 0, 0.3, 10);
      openBook(g, 0.8, 0.0, 0.3, 0.7, 1.2, [0.2, 0.1, 0.08]); papers(g, 0.9, 0, -0.3, 4, q);
      for (let i = 0; i < 4; i++) bottle(g, -0.7 + (i % 2) * 0.13, 0, 0.4 + i * 0.1, i, [[0.3, 0.4, 0.15], [0.4, 0.3, 0.1], [0.2, 0.3, 0.3], [0.35, 0.15, 0.1]][i], 1.1);
    });
    R.movable('cauldron', 0, 0.05, 0, 0);
    R.sprite('fire', 0, 0.02, 0, 0.22, 0.2, { i: 0.6, always: true, color: [0.5, 0.7, 1] });
    R.sprite('wisp', 0, 0.5, 0, 0.3, 1.6, { color: [0.5, 0.6, 0.4], i: 0.25, a: 0.6, always: true });
    R.light(0, 0.8, 0.3, { i: 5, r: 6, color: [0.5, 0.75, 0.6], mode: 'always', flicker: 0.2, vol: 0.3 });
  });

  // ---- long stone trough on the east wall
  Sd.e.at(0.6, () => {
    R.solid(0, 0.4, 4.4, 0.8, 1.0);
    R.geo((g, q) => {
      M(g, 'mtrim');
      for (const x of [-1.8, 0, 1.8]) g.bmm(x - 0.15, 0, 0.1, x + 0.15, 0.55, 0.65, 0.03, { skip: 'y' });
      g.bmm(-2.2, 0.55, 0.03, 2.2, 0.65, 0.75, 0.02); g.bmm(-2.2, 0.6, 0.63, 2.2, 0.92, 0.75, 0.03); g.bmm(-2.2, 0.6, 0.03, 2.2, 0.92, 0.15, 0.02);
      for (const s of [-1, 1]) g.bmm(s * 2.14 - 0.06, 0.6, 0.1, s * 2.14 + 0.06, 0.92, 0.7, 0.02);
      M(g, 'slime'); g.hrect(-2.08, 0.15, 2.08, 0.63, 0.66);
      M(g, 'basinw', [0.7, 0.8, 0.6]); g.hrect(-2.08, 0.15, 0.6, 0.63, 0.74); g.c(1);
      M(g, 'oldcopper'); g.rod([-2.3, 1.3, 0.1], [2.3, 1.3, 0.1], 0.03, 0.03, 8); pipe(g, [[2.3, 1.3, 0.1], [2.5, 1.4, 0.1], [2.5, 3.4, 0.1]], 0.03, 8, 3);
      for (let i = 0; i < 5; i++) { const x = -1.6 + i * 0.8; g.in(x, 1.3, 0.1, [HP, 0, 0], () => { M(g, 'oldcopper'); g.cyl(0, 0, 0, 0.02, 0.02, 0.12, 6); }); g.in(x, 1.22, 0.22, 0, () => oldTap(g, 0, 0, 0, i === 3)); if (i === 1) jet(g, [[x, 1.275, 0.35], [x, 1.0, 0.355], [x, 0.74, 0.36]], 0.007, 0.005, [0.7, 0.8, 0.8], 0.6, 4); }
      // three shattered wall mirrors
      for (let i = -1; i <= 1; i++) g.in(i * 1.25, 0, 0, 0, () => {
        const P = shift(archPts('gothic', 0.85, 1.35, 6, { rise: 0.45 }), 0, 1.7);
        M(g, 'mwood'); g.archMould(P, 'archivoltS', 0.08, 0.06, 0.03); g.bb(0, 1.66, 0.06, 1.05, 0.08, 0.08, 0.01);
        crackedMirror(g, P, (q() - 0.5) * 0.4, 2.1 + q() * 0.5, q, 0.04, { missing: i === 1 ? 0.35 : 0.1, seed: 9 + i * 3 });
      });
    });
    stubs(R, 1.2, 0.92, 0.69, 3, 5, { dx: 0.4, lz: 1.1 });
  });

  // ---- abandoned clawfoot baths under the south windows
  const tub = (x, z, yaw, full) => R.at(x, 0, z, yaw, () => {
    R.solid(0, 0, 1.8, 0.8, 0.7);
    R.geo((g, q) => {
      const P = [[0.3, 0.15], [0.36, 0.2], [0.4, 0.4], [0.41, 0.6], [0.44, 0.63], [0.43, 0.66], [0.39, 0.64], [0.37, 0.4], [0.32, 0.24], [0, 0.22]];
      g.in(0, 0, 0, 0, () => { M(g, 'rust'); g.lathe([[0, 0.15], ...P.slice(0, 5)], { seg: 20, smooth: true }); oldChina(g, 0.35, 0.6); g.lathe(P.slice(4), { seg: 20, smooth: true }); g.reset(); if (full) { M(g, 'basinw', [0.6, 0.75, 0.6]); g.disc(0, 0.48, 0, 0.375, 18); g.c(1); } }, [2.1, 1, 1]);
      M(g, 'rust'); for (const i of [-1, 1]) for (const j of [-1, 1]) { pipe(g, [[i * 0.5, 0.25, j * 0.22], [i * 0.58, 0.12, j * 0.28], [i * 0.56, 0.03, j * 0.27]], 0.035, 6, 2); blob(g, i * 0.57, 0.04, j * 0.28, 0.05); }
      M(g, 'oldcopper'); for (const j of [-1, 1]) pipe(g, [[-1.0, 0, j * 0.1], [-1.0, 0.8, j * 0.1], [-0.9, 0.85, j * 0.1], [-0.8, 0.75, j * 0.1]], 0.018, 6, 3);
      if (!full) { M(g, 'slime'); g.in(0, 0.25, 0, 0, () => g.disc(0, 0, 0, 0.3, 14), [2.1, 1, 1]); hung(g, 0.2, 0.66, 0.42, 0.4, 0.35, 0.25, 'rag', 1, 0.03); }
    });
  });
  tub(-5.2, 6.75, 0.05, true); tub(6.2, 6.4, PI - 0.12, false);

  // ---- copper water boiler in the south-west corner, with pipework
  R.at(-9.9, 0, 6.3, 0, () => {
    R.post(0, 0, 0.75, 3);
    R.geo((g, q) => {
      M(g, 'mtrim'); g.bcyl(0, 0, 0, 0.8, 0.5, 0.04, 12);
      M(g, 'rust'); g.cyl(0, 0.5, 0, 0.6, 0.62, 0.5, 16); g.bb(0.45, 0.75, -0.45, 0.3, 0.25, 0.05, 0.01);
      M(g, 'oldcopper'); g.lathe([[0.62, 1.0], [0.65, 1.05], [0.65, 2.6], [0.55, 2.85], [0.3, 3.0], [0.1, 3.05], [0.1, 3.3]], { seg: 20, crease: 50 });
      M(g, 'verdigris'); for (const y of [1.1, 1.8, 2.55]) g.torus(0, y, 0, 0.655, 0.025, 20, 4);
      M(g, 'oldcopper');
      pipe(g, [[0, 3.25, 0], [0, 3.8, 0], [0.05, 4.3, 0.1], [0.1, 5.2, 0.15]], 0.08, 8, 3);
      // low run along the south wall, dropping to the tub
      g.tube([[0.6, 1.6, 0.2], [0.9, 1.6, 0.6], [1.0, 1.9, 1.05], [1.3, 2.1, 1.08], [3.65, 2.1, 1.08], [3.7, 1.9, 1.08], [3.7, 0.9, 1.08], [3.7, 0.8, 0.7], [3.7, 0.8, 0.55]], 0.035, { seg: 6 });
      g.tube([[-0.3, 2.85, -0.3], [-0.6, 3.2, -0.6], [-1.3, 3.2, -1.3], [-1.42, 3.2, -1.6], [-1.42, 3.2, -13.5]], 0.05, { seg: 6 });
      M(g, 'rust'); for (let k = 0; k < 6; k++) g.bx(-1.56, 3.17, -2.5 - k * 2, -1.36, 3.23, -2.45 - k * 2); for (const x of [2, 3.0]) g.bx(x, 2.08, 1.04, x + 0.04, 2.12, 1.2);
      M(g, 'verdigris'); for (const y of [3.5, 4.0]) g.cyl(0.01, y, 0.02, 0.1, 0.1, 0.05, 8, 3);
      // valve wheel and gauge
      g.in(0.72, 1.6, -0.3, HP + 0.6, () => { M(g, 'rust'); g.rod([0, 0, -0.2], [0, 0, 0.1], 0.03, 0.03, 6); ringZ(g, 0, 0, 0.1, 0.14, 0.018, 14, 4); for (let i = 0; i < 4; i++) g.rod([0, 0, 0.1], [Math.cos(i * HP) * 0.14, Math.sin(i * HP) * 0.14, 0.1], 0.012, 0.012, 4, false); });
      g.in(0.5, 2.2, -0.45, PI * 0.75, () => { M(g, 'brass', 0.6); ringZ(g, 0, 0, 0.05, 0.1, 0.02, 14, 4); g.rod([0, 0, -0.1], [0, 0, 0.05], 0.02, 0.02, 5); artDisc(g, 'dial', 0, 0, 0.05, 0.09, 'art', 14); });
    });
    const c = cue(R, 0.8, 1.6, -0.4);
    R.use(0.9, 1.6, -0.5, '转动阀门 Turn the valve', () => { c.sound('creak', 0.7); c.sound('stair_grind', 0.3); c.puff([0.7, 0.75, 0.75], 14, 1); c.burst('steam', [0.8, 0.85, 0.85], 1.2); c.toast('管道深处传来沉闷的轰鸣，像有什么庞然大物在蠕动', 'A deep rumble rolls through the pipes, as if something huge were stirring'); }, { id: 'valve', r: 0.6 });
  });

  // ---- entrance: sign, caretaker's leavings
  const d = R.doors[0];
  if (d) R.onWall(d, () => {
    R.geo((g, q) => {
      g.in(1.75, 1.6, 0.05, [0, 0, 0.12], () => { M(g, 'mwood'); g.bb(0, 0, 0, 0.86, 0.56, 0.03, 0.01); art(g, 'ooo', -0.4, -0.25, 0.4, 0.25, 0.018); M(g, 'rust'); g.rod([-0.3, 0.27, 0], [0, 0.5, 0], 0.005, 0.005, 3, false); g.rod([0.3, 0.27, 0], [0, 0.5, 0], 0.005, 0.005, 3, false); });
    });
    stubs(R, -1.5, 0, 0.5, 3, 6, { dx: 0.16, lz: 0.4, r: 7 });
  });
  R.geo((g, q) => {
    // mop bucket and bench near the door
    g.in(-10.9, 0, -4.3, HP, () => { M(g, 'mwood'); for (let i = 0; i < 3; i++) { if (i === 1) { g.bb(-0.5, 0.44, 0, 0.9, 0.04, 0.11, 0.01); continue; } g.jit(0.3); g.bb(0, 0.44, (i - 1) * 0.13, 1.9, 0.04, 0.11, 0.01); } g.c(1); M(g, 'rust'); for (const s of [-0.75, 0.75]) { g.bb(s, 0.21, 0, 0.04, 0.42, 0.36, 0.01); } M(g, 'mwood'); g.bb(0, 1.7, -0.5, 1.8, 0.12, 0.04, 0.01); for (let i = 0; i < 5; i++) { M(g, 'rust'); pipe(g, [[-0.7 + i * 0.35, 1.7, -0.48], [-0.7 + i * 0.35, 1.66, -0.38], [-0.7 + i * 0.35, 1.74, -0.34]], 0.01, 4, 2); } M(g, 'rag'); curtain(g, -0.5, -0.15, 0.95, 1.7, -0.38, { folds: 3, amp: 0.03, gather: (v) => 0.3 + 0.7 * (1 - v), sway: 0, hem: (u) => 0.1 * Math.sin(u * 9) }); });
    // mop leaning in a pail
    pail(g, -6.6, -5.6, q, false); M(g, 'mwood'); g.rod([-6.6, 0.1, -5.6], [-6.35, 1.5, -6.1], 0.016, 0.016, 5);
    // debris: fallen plaster, loose tiles, sodden pages
    for (let i = 0; i < 12; i++) {
      const edge = q.int(0, 3); let x = lerp(R.x0 + 0.3, R.x1 - 0.3, q()), z = lerp(R.z0 + 0.3, R.z1 - 0.3, q());
      if (i < 26) { const o = 0.2 + q() * q() * 1.5; if (edge === 0) z = R.z1 - o; else if (edge === 1) x = R.x1 - o; else if (edge === 2) z = R.z0 + 2 + o; else { x = R.x0 + 2.2 + o; } }
      const s = 0.025 + q() * 0.05;
      M(g, i % 3 ? 'mtrim' : 'mstone', 0.55 + q() * 0.4);
      shard(g, x, z, s, q);
    }
    g.c(1);
    for (let i = 0; i < 7; i++) { g.in(lerp(-1, 5, q()), 0.004, lerp(-5, -3.6, q()), q() * 6, () => { g.m('paper').c(0.26, 0.24, 0.2); g.surf(2, 2, (u, v) => [(u - 0.5) * 0.2, 0.004 + 0.012 * u * u * v, (v - 0.5) * 0.28], { facing: [0, 1, 0] }); }); }
    g.c(1);
    // floor drain
    g.in(-3.2, 0, -3.6, 0.3, () => { g.m('black'); g.hrect(-0.25, -0.25, 0.25, 0.25, 0.006); M(g, 'rust'); for (let i = 0; i < 7; i++) g.bx(-0.25, 0, -0.25 + i * 0.08, 0.25, 0.02, -0.22 + i * 0.08, 'y'); });
    // drips from the vault
    for (let i = 0; i < 26; i++) { const c = [[-3, -4.2], [4.5, -3.5], [-8, 2], [5.5, 4.5], [-5, 0.5], [1, -4.5], [SX + 2.2, SZ + 1]][i % 7]; drip(g, c[0] + (q() - 0.5) * 2.4, 4.3, c[1] + (q() - 0.5) * 2.4, 4.3, q()); }
    // damp staining creeping out from the wall feet and around the ring
    for (let i = 0; i < 26; i++) { const a = q() * TAU; if (i < 8) R.fx.stain(SX + Math.cos(a) * 2.0, 0.004, SZ + Math.sin(a) * 2.0, 0.7 + q() * 0.5, 0.6, [0.05, 0.08, 0.03]); else R.fx.stain(lerp(R.x0, R.x1, q()), 0.004, i % 2 ? R.z1 - 0.3 : R.z0 + 2.2, 0.8 + q(), 0.55, [0.05, 0.07, 0.03]); }
    for (const [x, z] of COLS) R.fx.stain(x, 0.004, z, 1.1, 0.6, [0.05, 0.08, 0.03]);
    // ground mist
    for (let i = 0; i < 6; i++) R.fx.mist(lerp(-8, 6, i / 5), 0.25 + (i % 2) * 0.2, (i % 3 - 1) * 3, 7, 6, [0.4, 0.5, 0.5], 0.18);
    for (const [x, z, a, b] of [[R.x0, R.z1, 1, -1], [R.x1, R.z1, -1, -1], [R.x1, R.z0, -1, 1], [R.x0, R.z0, 1, 1]]) { R.fx.web([x + a * 0.03, YS + 0.3, z + b * 0.03], [a, 0, 0], [0, -1, 0], 1.3); R.fx.web([x + a * 0.03, YS + 0.3, z + b * 0.03], [0, 0, b], [0, -1, 0], 1.2); }
  });
  R.solid(-10.9, -4.3, 0.45, 1.9, 0.46);
  R.movable('book', -1.6, 0.0, -1.2, 0.8, { tint: [0.05, 0.05, 0.05] });
  R.movable('bucket', 3.6, 0, -4.4, 0);
  R.prop('broom', -11.2, 0.05, -2.6, 0, { rot: [0, 0, -0.2] });
  R.breakable('bottle', 5.6, 0, -3.3, 0, { tint: [0.2, 0.3, 0.2] });
  R.breakable('jar', -6.9, 0, 5.4, 0, { tint: [0.3, 0.3, 0.2] });
  R.prop('rubble', -2.6, 0, 7.0, 1, { s: 0.6 }); R.prop('rubble', 7.9, 0, -6.7, 2, { s: 0.7 });

  // hanging iron ring, half its candles dead, over the approach
  for (const [x, z, li] of [[-4.65, -4.8, 8], [6.28, 2.6, 7], [-9.2, 2.6, 7]]) {
    const y = 3.15;
    R.geo((g, q) => { M(g, 'rust'); g.in(x, y, z, [0.06, 0, 0.05], () => { g.lathe([[0.59, -0.04], [0.61, -0.04], [0.61, 0.04], [0.59, 0.04], [0.59, -0.04]], { seg: 24 }); for (let i = 0; i < 12; i++) g.lathe([[0, -0.1], [0.02, 0]], { x: Math.cos(i * 0.5236) * 0.6, y: -0.04, z: Math.sin(i * 0.5236) * 0.6, seg: 4 }); for (let i = 0; i < 3; i++) g.rod([Math.cos(i * 2.09) * 0.6, 0, Math.sin(i * 2.09) * 0.6], [0, 0.8, 0], 0.008, 0.008, 3, false); }); chainV(g, x, y + 0.8, YS + RISE, z, 0.012); });
    for (let i = 0; i < 6; i++) { const a = i * 1.047, px = x + Math.cos(a) * 0.6, pz = z + Math.sin(a) * 0.6, py = y + (px - x) * 0.05 - (pz - z) * 0.06; if (i % 2 === 0 || i === 3) stubs(R, px, py, pz, 1, 0); }
    light(R, x, y - 0.2, z, li, 8, { flicker: 0.14, color: [1, 0.6, 0.32], vol: 0.2 });
  }
  stubs(R, -1.0, 0, -5.2, 3, 3, { dx: 0.2, lz: 0.9 });
  stubs(R, 3.4, 0, -5.2, 2, 3, { dx: 0.2, lz: 0.9 });
  // cold ambient fill
  R.light(SX - 2.2, 3.2, SZ - 2.6, { i: 5, r: 9, color: COLD, mode: 'always', flicker: 0, vol: 0.1, size: 1.2 });
  R.spawn(-4.5, -2.5, 1.2); R.spawn(5.2, 2.0, -HP);

  R.view([-4.3, 1.75, 0.1], [2.0, 1.6, 1.5], 72);
  R.view([5.4, 1.75, -0.8], [-2, 1.6, 1.9], 72);
  R.view([SX - 2.7, 1.65, SZ - 1.5], [SX, 1.45, SZ], 62);
}

export const myrtleDef = {
  style: { wall: mat('dampwall'), trim: mat('mtrim'), reveal: mat('mtrim'), floor: 'none', ceiling: 'custom', ceilAt: () => YS + RISE * 0.7, dado: null, cornice: false, plinth: false, noTracery: true, plainWindows: true, winShape: 'lancet', winDepth: 0.6, tint: [1, 1, 1] },
  look: { min: 0.7, bounce: [0.008, 0.008, 0.007], day: 0.06, sun: 0, base: [0.002, 0.0035, 0.004], fill: [0.001, 0.0025, 0.0028], damp: 0.6, grime: 1, haze: 0.008, topFall: 0.3 },
  reroute: true, fixtures: false, build,
};
