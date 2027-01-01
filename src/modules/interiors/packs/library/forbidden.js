// The Restricted Section.
import { flameAt } from '../../lib.js';
import { TAU, PI, clamp, lerp, curve, rng, v3, m4, DARK_SPINES, tmpl, put, q4, fz, fzn, fy, fyn, fx, fxn, fbox, rail, stile, fieldPanel, panelling, bar2, ring2, foil, circle2, disc2, archPts, archHalf, shift, opening, offset2, chain, chainPath, sagPts, padlock, strap, ibar, starPts, annulus, press, stack, bookRun, booksTex, bookPile, ease, pinnacle, colonette, bracket, smooth, shapeLights } from './common.js';
import { tome, openBook, STUBS } from './props.js';
import { lanternGeo, hoop } from './fittings.js';
import { follow } from './features.js';
import { turningPage } from './furniture.js';
import { vaultFill } from './arch.js';
import { IRON, EBON, EBON2, COLD, EMBER, SICK, boundTome, eyeTome, fangTome, seepTome, boneTome, chainedRow, grille, cage, rune, chest, candleTree, TREE } from './tomes.js';

const X0 = -6.26, X1 = 6.04, Z0 = -10.2, Z1 = 8.6, CX = (X0 + X1) / 2, HX = (X1 - X0) / 2;
const YS = 7.4, RISE = 3.9;
const VB = [Z0, -7.3, -1.9, 3.3, Z1];
const prof = (t) => { // pointed profile
  t = Math.min(1, Math.abs(t)); const R = 1.6, c = R - 1, top = Math.sqrt(R * R - c * c), x = t + c; return Math.sqrt(Math.max(0, R * R - x * x)) / top;
};
const bayH = (u, v) => YS + RISE * Math.max(prof(u), prof(v) * 0.92);
export function rCeilAt(x, z) {
  let i = 0; while (i < VB.length - 2 && z > VB[i + 1]) i++;
  return bayH(((x - CX) / HX), ((z - VB[i]) / (VB[i + 1] - VB[i])) * 2 - 1);
}

const MOONC = [0.42, 0.58, 0.95], CANDLEC = [1.0, 0.6, 0.32];

function vault(g) {
  for (let i = 0; i < VB.length - 1; i++) {
    const a = VB[i], b = VB[i + 1], cz = (a + b) / 2, hz = (b - a) / 2;
    const P = (u, v, dy = 0) => [CX + u * HX, bayH(u, v) + dy, cz + v * hz];
    g.m('library_rstone');
    for (const su of [-1, 1]) for (const sv of [-1, 1]) g.surf(10, 8, (s, t) => P(su * (1 - Math.pow(1 - s, 1.4)), sv * (1 - Math.pow(1 - t, 1.4))), { facing: [0, -1, 0], uv: (s, t, p) => [p[0] + p[1] * 0.4, p[2]], ao: (s, t) => 1 - 0.5 * Math.max(s, t) ** 3 });
    g.c(1).m('library_rtrim');
    const path = (u0, v0, u1, v1, n = 10) => curve(n, (t) => P(lerp(u0, u1, t) * 0.995, lerp(v0, v1, t) * 0.995, 0.04));
    g.rib(path(-1, -1, 1, 1, 18), 0.24, 0.3); g.rib(path(-1, 1, 1, -1, 18), 0.24, 0.3);
    g.rib(path(-1, 0, 1, 0, 16), 0.18, 0.22, 'ribS'); g.rib(path(0, -1, 0, 1, 8), 0.18, 0.22, 'ribS');
    for (const su of [-1, 1]) for (const sv of [-1, 1]) { g.rib(path(su, sv, su * 0.5, 0, 8), 0.15, 0.18, 'ribS'); g.rib(path(su, sv, 0, sv * 0.55, 8), 0.15, 0.18, 'ribS'); }
    for (const su of [-1, 1]) g.rib(path(su * 0.985, -1, su * 0.985, 1, 12), 0.2, 0.25, 'ribS');
    if (i > 0) g.rib(curve(20, (t) => [CX + (t * 2 - 1) * HX * 0.998, YS + RISE * prof(t * 2 - 1) + 0.04, a]), 0.45, 0.45);
    g.lathe([[0, -0.5], [0.15, -0.35], [0.35, -0.1], [0.3, 0.2]], { x: CX, y: YS + RISE - 0.25, z: cz, seg: 8 });
  }
  // wall shafts
  g.m('library_rtrim');
  for (let i = 1; i < VB.length - 1; i++) for (const s of [-1, 1]) {
    const x = s < 0 ? X0 : X1;
    g.in(x, 0, VB[i], s < 0 ? PI / 2 : -PI / 2, () => {
      g.bx(-0.3, 0, 0, 0.3, YS, 0.25, 'yz');
      for (const [dx, r, dz] of [[0, 0.17, 0.3], [-0.24, 0.1, 0.25], [0.24, 0.1, 0.25]]) g.cyl(dx, 0, dz, r, r, YS - 0.4, 8, 0);
      g.lathe([[0.3, 0], [0.36, 0.08], [0.34, 0.14], [0.5, 0.4], [0.52, 0.5], [0, 0.5]], { y: YS - 0.45, z: 0.25, seg: 10 });
      g.bmm(-0.4, 0, 0, 0.4, 0.4, 0.55, 0.04, { skip: 'y' });
    });
  }
}

// ------------------------------------------------------------------ helpers
const TRIM = 'library_rtrim';
const DARKP = { mat: EBON, mat2: EBON2, dark: true, d: 0.5, shelf: 0.48, near: 2.2, mid: 3.2, base: 0.25 };
const topAt = (pts, x) => { let y = 0; for (let i = 0; i < pts.length - 1; i++) { const a = pts[i], b = pts[i + 1]; if ((a[0] - x) * (b[0] - x) <= 0 && a[0] !== b[0]) y = Math.max(y, lerp(a[1], b[1], (x - a[0]) / (b[0] - a[0]))); } return y; };
const spikeT = () => tmpl('rspike', (q) => { q.m(IRON); q.lathe([[0.02, 0], [0.02, 0.12], [0.05, 0.18], [0, 0.42]], { seg: 4, flat: true }); });

/** Caged wall press in the current frame (back at z=0). */
function cagedPress(R, x0, x1, h, o = {}) {
  const d = 0.5, cd = d + 0.22, ch = o.ch || 3.3;
  R.solid((x0 + x1) / 2, cd / 2, x1 - x0, cd, 3, 0, { shadow: 0.5 });
  R.geo((g, rnd) => {
    const res = press(g, x0, x1, 0, h, rnd, { ...DARKP, bay: 1.4, fill: o.chained ? (q, a, b, y, hh, zf, i, j) => { if (j === 2 || j === 3) { chainedRow(q, a, b, y, zf - 0.06, hh, rnd, { lo: !(o.hero && j === 2) }); return true; } return false; } : o.fill });
    // upper stage continues into the gloom
    if (o.upper) {
      const up = press(g, x0 + 0.05, x1 - 0.05, h + 0.26, o.upper, rnd, { ...DARKP, d: 0.42, bay: 1.4, near: 0, mid: 0, eye: -5, base: 0.1 });
      const yt = h + 0.26 + o.upper + 0.25;
      if (o.top) vaultFill(g, x0 + 0.05, x1 - 0.05, yt, o.top, 0.36, rnd, { nb: up.nb, mat: EBON, mat2: EBON2, tex: 'library_oldbooks', shelf: 0.48 });
      else for (let i = 0; i <= res.nb; i++) pinnacle(g, clamp(x0 + i * res.bw, x0 + 0.12, x1 - 0.12), yt, 0.3, 0.9, EBON2);
      // iron straps binding the upper stage
      g.m(IRON); for (let i = 0; i < up.nb; i++) { const a = x0 + 0.05 + i * up.bw, b = a + up.bw; if ((i + (o.k || 0)) % 2) continue; g.bx(a, h + 0.26 + o.upper * 0.5, 0.44, b, h + 0.32 + o.upper * 0.5, 0.47, 'xX'); for (let k = 1; k < 6; k++) { const x = lerp(a, b, k / 6); g.bx(x - 0.01, h + 0.36, 0.445, x + 0.01, h + 0.26 + o.upper, 0.465, 'yY'); } }
    }
    if (o.cage === false) return;
    for (let i = 0; i < res.nb; i++) {
      const a = x0 + i * res.bw, b = a + res.bw;
      if (o.ajar === i) { g.in(a + 0.03, 0, cd, -1.9, () => grille(g, 0, res.bw - 0.06, 0.08, ch, 0, { mids: [1.1, 2.2] })); continue; }
      grille(g, a + 0.01, b - 0.01, 0.06, ch, cd, { mids: [1.1, 2.2], spikes: true });
      if (i % 2 === 0) { chain(g, [b - 0.3, 1.35, cd + 0.04], [b + (i < res.nb - 1 ? 0.3 : -0.02), 1.3, cd + 0.04], 0.12, 0.06, !o.hero); padlock(g, i < res.nb - 1 ? b : b - 0.16, 1.2, cd + 0.06, 1.2); }
      else if (o.cross) { g.m(IRON); ibar(g, [a + 0.05, 1.12, cd + 0.03], [b - 0.05, 2.18, cd + 0.03], 0.03); ibar(g, [b - 0.05, 1.12, cd + 0.03], [a + 0.05, 2.18, cd + 0.03], 0.03); }
    }
    g.m(IRON);
    for (const x of [x0 + 0.02, x1 - 0.02]) { g.bx(x - 0.02, ch - 0.04, d, x + 0.02, ch, cd); g.bx(x - 0.02, 1.08, d, x + 0.02, 1.12, cd); g.bx(x - 0.01, 0.06, d + 0.1, x + 0.01, ch, d + 0.12, 'yY'); }
    g.bx(x0, ch - 0.03, d, x1, ch, d + 0.04);
  });
  if (o.ajar !== undefined) { const nb = Math.max(1, Math.round((x1 - x0) / 1.4)), bw = (x1 - x0) / nb, a = x0 + o.ajar * bw + 0.03; const ang = -1.9, L = bw - 0.06; R.solid(a + (Math.cos(ang) * L) / 2, cd - (Math.sin(ang) * L) / 2, L, 0.08, 3, ang, { shadow: false }); }
}

/** Free-standing caged stack with an upper tier and gabled iron cresting. */
function cagedStack(R, x, z, yaw, L, h, o = {}) {
  R.at(x, 0, z, yaw, () => {
    R.solid(0, 0, L + 0.1, 1.3, 3.2, 0, { shadow: 0.55 });
    const up = o.up ?? 1.5;
    R.geo((g, rnd) => {
      stack(g, L, h, rnd, { ...DARKP, d: 0.45, ends: 'both', bay: 1.4, fill: (q, a, b, y, hh, zf, i, j) => { if (j === (o.row ?? 3) || (o.row2 && j === o.row2)) { chainedRow(q, a, b, y, zf - 0.06, hh, rnd, { lo: true }); return true; } return false; } });
      const nb = Math.max(1, Math.round(L / 1.4)), bw = L / nb;
      for (const s of [0, PI]) g.in(0, 0, 0, s, () => { for (let i = 0; i < nb; i++) { const a = -L / 2 + i * bw; grille(g, a, a + bw, 0.06, h - 0.1, 0.64, { mids: [1.1, 2.2], spikes: false }); if (i === 1 % nb) { chain(g, [a + bw * 0.3, 1.5, 0.68], [a + bw * 0.7, 1.5, 0.68], 0.2, 0.06); padlock(g, a + bw / 2, 1.3, 0.7, 1.3); } } });
      g.m(IRON);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) { g.bx(sx * L / 2 - 0.035, 0, sz * 0.64 - 0.035, sx * L / 2 + 0.035, h + 0.3, sz * 0.64 + 0.035, 'y'); put(g, spikeT(), sx * L / 2, h + 0.3, sz * 0.64, 0, 1.4); g.bx(sx * L / 2 - 0.02, h - 0.14, Math.min(sz * 0.45, sz * 0.64), sx * L / 2 + 0.02, h - 0.1, Math.max(sz * 0.45, sz * 0.64)); }
      // carved end boards with a ward sigil
      for (const sx of [-1, 1]) g.in(sx * (L / 2 + 0.06), 0, 0, (sx * PI) / 2, () => {
        const pts = shift(opening('lancet', 0.56, 1.5, 5, 0.5), 0, h * 0.5 + 0.1);
        g.m('library_runeglow').c(0.45); g.fill(pts, 0.0); g.c(1).m(IRON); bar2(g, pts, 0.04, 0.04, 0.01);
        for (const bx of [-0.14, 0, 0.14]) ibar(g, [bx, h * 0.5 + 0.1, 0.015], [bx, topAt(pts, bx), 0.015], 0.025);
        g.bx(-0.28, h * 0.5 + 0.6, 0, 0.28, h * 0.5 + 0.64, 0.03);
      });
      let top = h + 0.23;
      if (up > 0) {
        g.in(0, top, 0, 0, () => stack(g, L - 0.3, up, rnd, { ...DARKP, d: 0.36, ends: 'none', bay: 1.4, near: 0, mid: 0, eye: -5, base: 0.1 }));
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) pinnacle(g, sx * (L / 2 - 0.05), top, sz * 0.4, 0.7, EBON2);
        top += up + 0.23;
      }
      const LL = up > 0 ? L - 0.3 : L;
      g.m(IRON);
      const n = Math.floor(LL / 0.35); for (let i = 1; i < n; i++) put(g, spikeT(), -LL / 2 + (i * LL) / n, top + 0.05, 0, 0, i % 3 ? 0.9 : 1.4);
      g.bx(-LL / 2, top + 0.15, -0.014, LL / 2, top + 0.18, 0.014);
      for (const sx of [-1, 1]) pinnacle(g, sx * (LL / 2 - 0.08), top, 0, 1.1, EBON2);
    });
  });
}

/** Iron tie arch spanning an aisle between two points at height y. */
function tieArch(g, a, b, y, rise = 0.9) {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]), yaw = Math.atan2(-(b[1] - a[1]), b[0] - a[0]);
  g.in((a[0] + b[0]) / 2, y, (a[1] + b[1]) / 2, yaw, () => {
    g.m(IRON);
    const pts = archPts('gothic', L, rise, 8, { rise, sill: false });
    bar2(g, pts, 0.06, 0.06, 0); bar2(g, offset2(pts, 0.22).map(([x, yy]) => [clamp(x, -L / 2, L / 2), yy]), 0.04, 0.04, 0);
    for (let i = 2; i < pts.length - 2; i += 2) ring2(g, pts[i][0] * 1.0, pts[i][1] + 0.13, 0.08, 0.02, 0.03, 0, 8);
    put(g, spikeT(), 0, rise + 0.2, 0, 0, 1.6);
  });
}

const flame = (R, x, y, z, k = 1) => flameAt(R, x, y, z, { min: 0.9, w: 0.022 * k, h: 0.07 * k, i: 0.8 });
function stubs(R, x, y, z, o = {}) {
  const yaw = o.yaw ?? Math.abs(x * 3.1 + z) % 6, c = Math.cos(yaw), s = Math.sin(yaw), k = o.s || 1;
  R.prop('library_stubs', x, y, z, yaw, { s: k });
  const fs = STUBS.map(([a, b, h]) => flame(R, x + (a * c + b * s) * k, y + h * k, z + (-a * s + b * c) * k, k));
  fs.push(R.sprite('halo', x, y + 0.25 * k, z, 0.35 * k, 0.35, { i: 0.08, color: CANDLEC, min: 0.9 }));
  const l = o.light ? R.light(x + (o.dx || 0), y + (o.dy ?? 0.7), z + (o.dz || 0), { i: o.light, r: o.r || 5, color: CANDLEC, flicker: 0.16, min: 0.9, size: 0.25, vol: 0.1 }) : null;
  R.flame(fs, { light: l, lit: o.lit });
  return l;
}
function tree(R, x, z, o = {}) {
  const y = o.y || 0, yaw = o.yaw || 0;
  R.at(x, y, z, yaw, () => {
    R.post(0, 0, 0.22, 1.7, { shadow: y ? false : 0.35 });
    R.geo((g) => put(g, tmpl('ctree', candleTree), 0, 0, 0));
    const fs = TREE.map(([a, b, c]) => flame(R, a, b, c, 1.1));
    fs.push(R.sprite('halo', 0, 1.75, 0, 0.5, 0.5, { i: 0.08, color: CANDLEC, min: 0.9 }));
    const l = o.light ? R.light(0, 2.3, 0, { i: o.light, r: o.r || 6, color: CANDLEC, flicker: 0.14, min: 0.9, size: 0.3, vol: 0.1 }) : null;
    R.flame(fs, { light: l });
  });
}

function ironLantern(R, x, y, z, o = {}) {
  const top = o.top ?? rCeilAt(x, z), col = o.col || COLD, s = o.s || 1.5;
  R.geo((g) => {
    g.in(x, y, z, 0.3, () => { lanternGeo(g, s, col.map((v) => v * 0.2), 'library_coldglow', IRON); g.m(IRON); g.torus(0, 0.16 * s, 0, 0.125 * s, 0.012, 12, 3); put(g, spikeT(), 0, -0.05 * s, 0, [PI, 0, 0], 0.8); });
    const y0 = y + 0.53 * s;
    chain(g, [x, y0, z], [x, Math.min(top, y0 + 2.0), z], 0, 0.1);
    g.m(IRON); if (top > y0 + 2.0) g.rod([x, y0 + 2.0, z], [x, top + 0.1, z], 0.018, 0.018, 4, false);
  });
  R.sprite('halo', x, y + 0.17 * s, z, 0.7, 0.7, { i: 0.12, color: col, always: true });
  if (o.i !== 0) R.light(x, y - 0.1, z, { i: o.i || 8, r: o.r || 7, color: col, mode: 'always', flicker: 0.07, size: 0.4, vol: o.vol ?? 0.2 });
}

function pedestal(g, h = 1.0, r = 0.3) {
  g.m(TRIM);
  g.lathe([[r * 1.35, 0], [r * 1.35, 0.12], [r * 1.2, 0.16], [r * 1.2, 0.22], [r * 0.75, 0.32], [r * 0.66, h - 0.28], [r * 0.85, h - 0.2], [r * 0.85, h - 0.16], [r * 1.3, h - 0.08], [r * 1.3, h], [0, h]], { seg: 8, flat: true, phase: PI / 8 });
  g.m(IRON); g.lathe([[r * 0.72, h * 0.5], [r * 0.78, h * 0.5], [r * 0.78, h * 0.5 + 0.06], [r * 0.7, h * 0.5 + 0.06]], { seg: 8, flat: true, phase: PI / 8 });
}

// ------------------------------------------------------------------ the gate
function gateLeaf(g, w, pts, side) {
  // hinge at x=0, leaf extends toward -side*x. pts in door coords.
  const topAt = (x) => { let y = 0; for (let i = 0; i < pts.length - 1; i++) { const a = pts[i], b = pts[i + 1]; if ((a[0] - x) * (b[0] - x) <= 0 && a[0] !== b[0]) y = Math.max(y, lerp(a[1], b[1], (x - a[0]) / (b[0] - a[0]))); } return y; };
  const hw = w / 2, X = (u) => -side * u, H = (u) => topAt(side * (hw - u)) - 0.06;
  const L = hw - 0.03;
  g.m(IRON);
  const outline = [[X(0.04), 0.06], [X(0.04), H(0.04)]];
  for (let i = 1; i <= 10; i++) { const u = lerp(0.04, L, i / 10); outline.push([X(u), H(u)]); }
  outline.push([X(L), 0.06]);
  bar2(g, outline, 0.06, 0.06, 0, true);
  const n = 9;
  for (let i = 1; i < n; i++) { const u = (i / n) * L; ibar(g, [X(u), 0.06, 0], [X(u), H(u), 0], 0.026); g.lathe([[0.02, 0], [0.035, 0.04], [0.02, 0.08]], { x: X(u), y: 1.25, seg: 4 }); }
  for (const y of [0.5, 1.2, 1.9]) ibar(g, [X(0.04), y, 0], [X(L), y, 0], 0.045);
  for (let i = 0; i < n; i++) { const u = ((i + 0.5) / n) * L; ring2(g, X(u), 0.28, L / n / 2 - 0.01, 0.016, 0.02, 0, 8); if (H(u) > 2.3) ring2(g, X(u), 2.02, L / n / 2 - 0.01, 0.016, 0.02, 0, 8); }
  // half of a great wheel medallion centred on the meeting stile
  const cy = 1.55, a0 = side > 0 ? -PI / 2 : PI / 2;
  for (const r of [0.62, 0.45]) bar2(g, circle2(X(L), cy, r, 14, a0, a0 + PI), 0.04, 0.05, 0.0);
  for (let i = 1; i < 6; i++) { const a = a0 + (i / 6) * PI; ibar(g, [X(L) + Math.cos(a) * 0.15, cy + Math.sin(a) * 0.15, 0], [X(L) + Math.cos(a) * 0.62, cy + Math.sin(a) * 0.62, 0], 0.025); }
  // scrollwork
  for (const [u, y, k] of [[0.4, 0.85, 1], [0.4, 2.45, -1]]) if (H(u) > y + 0.3) bar2(g, curve(16, (t) => { const a = t * 9, r = 0.26 * (1 - t * 0.85); return [X(u) + Math.cos(a) * r * side, y + Math.sin(a) * r * k]; }), 0.022, 0.03, 0);
  g.m('bronze');
  for (let i = 1; i < n; i += 2) { const u = (i / n) * L; g.ball(X(u), 1.9, 0, 0.035, 6); g.ball(X(u), 0.5, 0, 0.035, 6); }
  if (side > 0) { g.m(IRON); g.bb(X(L) + 0.08, 1.2, 0, 0.2, 0.26, 0.1, 0.015); g.m('bronze'); for (const f of [-1, 1]) g.in(X(L) + 0.1, 1.2, f * 0.06, [PI / 2, 0, 0], () => g.torus(0, 0, 0, 0.07, 0.012, 12, 4)); }
}

function buildGate(R, door) {
  const spec = door.P ? R.W.doorSpec(door.P) : { w: 3, h: 3.7, pts: opening('gothic', 3, 3.7, 8, 1.5) };
  R.onWall(door, () => {
    const hw = spec.w / 2;
    R.geo((g) => {
      g.m('library_rtrim'); g.archMould(spec.pts, 'archivolt', 0.35, 0.16, 0);
      for (const s of [-1, 1]) { g.bmm(s * (hw + 0.18) - 0.22, 0, 0, s * (hw + 0.18) + 0.22, 0.35, 0.24, 0.03, { skip: 'y' }); g.m(IRON); for (const y of [0.6, 1.8]) g.bx(s * hw - 0.05, y, -0.05, s * hw + 0.05, y + 0.14, 0.12); g.m('library_rtrim'); }
    });
    for (const s of [-1, 1]) {
      // leaves swing into the Restricted Section (+z)
      R.mover(s * (hw - 0.02), 0, 0.06, 0, (g) => gateLeaf(g, spec.w, spec.pts, s), (t, dt, m) => {
        const k = ease(follow(m, R.W, dt, 0.9));
        return { ry: s * 1.62 * k };
      }, { key: 'library_gate' + s + spec.h, pad: 2 });
    }
  });
}

/** Iron overdoor and flanking reliquaries around the gate. */
function gateDressing(R, door) {
  const spec = door.P ? R.W.doorSpec(door.P) : { w: 3, h: 3.7, pts: opening('gothic', 3, 3.7, 8, 1.5) };
  R.onWall(door, () => {
    const hw = spec.w / 2, u1 = 2.9; // clear wall up to the vault shaft
    R.geo((g, rnd) => {
      // blind arcade over the gate with an iron wheel
      const y0 = spec.h + 0.75, cx = 0.4, W = 3.4;
      const pts = shift(opening('gothic', W, 4.6, 10, 2.2), cx, y0);
      g.m('black'); g.fill(pts, 0.02);
      g.m(TRIM); g.band(pts, offset2(pts, 0.25), 0, 0.3, { back: false }); g.archMould(pts, 'archivolt', 0.25, 0.12, 0.3);
      g.bmm(cx - W / 2 - 0.35, y0 - 0.2, 0, cx + W / 2 + 0.35, y0, 0.5, 0.03);
      for (const s of [-1, 0, 1]) bracket(g, cx + s * 1.4, y0 - 0.2, 0, 0.45, 0.5, 0.2, TRIM);
      // shelves of forbidden books behind the bars
      for (let j = 0; j < 5; j++) {
        const y = y0 + 0.05 + j * 0.5, half = j < 4 ? W / 2 - 0.05 : W / 2 - 0.5;
        booksTex(g, cx - half, cx + half, y, 0.12, 0.4, rnd, { mat: 'library_oldbooks' });
        g.m(EBON); rail(g, cx - half, cx + half, y + 0.44, y + 0.5, 0.02, 0.18);
      }
      g.m(IRON);
      for (let i = 1; i < 16; i++) { const x = cx - W / 2 + (i * W) / 16; ibar(g, [x, y0, 0.26], [x, topAt(pts, x), 0.26], 0.03); }
      for (const y of [1.0, 2.0]) g.bx(cx - W / 2, y0 + y, 0.24, cx + W / 2, y0 + y + 0.05, 0.29);
      g.in(cx, y0 + 2.9, 0.32, 0, () => {
        g.m('black'); disc2(g, 0, 0, 0.95, -0.02, 32);
        g.m(IRON); ring2(g, 0, 0, 0.95, 0.08, 0.08, 0, 32); ring2(g, 0, 0, 0.62, 0.05, 0.06, 0, 28); ring2(g, 0, 0, 0.2, 0.05, 0.08, 0, 16);
        for (let i = 0; i < 7; i++) { const a = (i / 7) * TAU + PI / 2, b = ((i + 3) / 7) * TAU + PI / 2; ibar(g, [Math.cos(a) * 0.62, Math.sin(a) * 0.62, 0], [Math.cos(b) * 0.62, Math.sin(b) * 0.62, 0], 0.035); ibar(g, [Math.cos(a) * 0.95, Math.sin(a) * 0.95, 0], [Math.cos(a) * 1.2, Math.sin(a) * 1.2, 0], 0.04); }
        g.m('library_ember').c(0.1, 0.2, 0.26); for (let i = 0; i < 14; i++) g.in(0, 0, 0, [0, 0, (i / 14) * TAU], () => rune(g, i * 7, 0, 0.785, 0.0, 0.08)); g.c(1);
      });

      // narrow reliquary south of the gate
      const a = hw + 0.5, b = u1;
      if (b - a > 0.6) {
        press(g, a, b, 0, 3.4, rnd, { ...DARKP, d: 0.4, nb: 1, near: 0, mid: 3.4, fill: (q, p, r, y, hh, zf, i, j) => { if (j === 2) { q.in((p + r) / 2, y, 0.2, 0.3, () => boneTome(q, 0.8)); return true; } return false; } });
        grille(g, a, b, 0.06, 3.3, 0.5, { mids: [1.1, 2.2], spikes: true });
        pinnacle(g, (a + b) / 2, 3.65, 0.25, 1.0, EBON2);
      }

    });
    if (u1 - hw - 0.5 > 0.6) R.solid((hw + 0.5 + u1) / 2, 0.26, u1 - hw - 0.5, 0.52, 3);
    R.light(0.4, spec.h + 2.5, 2.6, { i: 7, r: 7, color: COLD, mode: 'always', flicker: 0.07, size: 0.6, vol: 0.1 });
  });
}

// ------------------------------------------------------------------ the rattling tome
const SX = -2.75, SZ = 0.7;

/** Gothic reliquary wall behind the shrine. Frame on the wall, centred. */
function reredos(R) {
  const FW = 2.15;
  R.solid(0, 0.4, FW * 2, 0.8, 3, 0, { shadow: 0.5 });
  R.geo((g, rnd) => {
    const pts = shift(opening('gothic', FW * 2 - 0.6, 9.2, 12, 3.0), 0, 0);
    g.m('library_rstone').c(0.8); g.wallHole(-FW, FW, 0, 7.4, pts, 0.7, { depth: 0.6, aoIn: 0.5 }); g.c(1);
    for (const s of [-1, 1]) { g.m('library_rstone').c(0.8); g.face([s * FW, 0, 0], [s * FW, 0, 0.7], [s * FW, 7.4, 0.7], [s * FW, 7.4, 0], [s, 0, 0]); }
    g.c(1).m(TRIM); g.band(pts, offset2(pts, 0.3), 0.1, 0.72, { back: false }); g.archMould(pts, 'archivolt', 0.3, 0.16, 0.72);
    g.m('black'); g.fill(pts, 0.1);
    for (const s of [-1, 1]) {
      const x = s * (FW - 0.12);
      g.m(TRIM); g.bmm(x - 0.2, 0, 0.3, x + 0.2, 7.6, 0.9, 0.03, { skip: 'y' }); g.bmm(x - 0.26, 0, 0.3, x + 0.26, 0.6, 0.98, 0.03, { skip: 'y' });
      colonette(g, x, 0.6, 0.9, 0.1, 6.6, TRIM, true);
      g.m(TRIM); g.bmm(x - 0.26, 7.2, 0.3, x + 0.26, 7.6, 1.0, 0.03);
      pinnacle(g, x, 7.6, 0.65, 1.2, TRIM);
    }
    // lower tier: three barred niches holding tomes
    const iw = FW - 0.3;
    g.m(EBON); g.bx(-iw, 0, 0.1, iw, 1.0, 0.6, 'yz');
    g.m(EBON2); panelling(g, -iw, iw, 0.1, 0.95, 0.6, { nx: 5, ny: 1 }); g.bmm(-iw, 1.0, 0.1, iw, 1.08, 0.68, 0.02);
    for (let row = 0; row < 2; row++) for (let i = 0; i < 3; i++) {
      const x = (i - 1) * 1.2, y = 1.15 + row * 1.45, w = 1.0, h = 1.3;
      const np = shift(opening('lancet', w, h, 6, 0.55), x, y);
      g.m('library_runeglow').c(0.6); g.fill(np, 0.13); g.c(1);
      g.m(EBON2); g.band(np, offset2(np, 0.1), 0.1, 0.55, { back: false }); g.bx(x - 0.6, y - 0.07, 0.1, x + 0.6, y, 0.6);
      const k = (row * 3 + i) % 6;
      g.in(x, y + 0.02, 0.34, [0.6, 0, 0], () => {
        g.in(0, 0.16, 0, 0, () => {
          if (k === 0) eyeTome(g, 1.2); else if (k === 1) seepTome(g, COLD, 1.3); else if (k === 2) boneTome(g, 1.25);
          else if (k === 3) boundTome(g, 0.4, 0.14, 0.52, [0.2, 0.05, 0.05], { lock: true }); else if (k === 4) seepTome(g, EMBER, 1.3, [0.15, 0.05, 0.04]); else fangTome(g, 1.2);
        }, 0.8);
      });
      g.m(IRON); g.bx(x - 0.15, y, 0.15, x + 0.15, y + 0.2, 0.3);
      for (let b = 1; b < 6; b++) { const bx = x - w / 2 + (b * w) / 6; ibar(g, [bx, y, 0.56], [bx, topAt(np, bx), 0.56], 0.022); }
      g.bx(x - w / 2, y + 0.7, 0.54, x + w / 2, y + 0.74, 0.58);
    }
    g.m(EBON); for (let i = 0; i <= 3; i++) { const x = (i - 1.5) * 1.2; g.bx(x - 0.1, 1.08, 0.1, x + 0.1, 4.0, 0.5); }
    g.m(EBON2); g.bx(-iw, 3.95, 0.1, iw, 4.15, 0.6); g.mould(-iw, iw, 4.1, 'cornice', 0.1, 0.14, 0.58);
    // great ward wheel in the head
    g.in(0, 6.2, 0.2, 0, () => {
      g.m('library_ward').c(0.03, 0.065, 0.09); g.fill(circle2(0, 0, 1.45, 40).slice(0, -1), 0.0); g.c(1);
      g.m(TRIM); g.band(circle2(0, 0, 1.45, 40), circle2(0, 0, 1.7, 40), -0.1, 0.3, { back: false });
      g.m(IRON); ring2(g, 0, 0, 1.1, 0.06, 0.08, 0.15, 36); ring2(g, 0, 0, 0.4, 0.07, 0.1, 0.15, 20);
      for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; ibar(g, [Math.cos(a) * 0.4, Math.sin(a) * 0.4, 0.15], [Math.cos(a) * 1.45, Math.sin(a) * 1.45, 0.15], i % 2 ? 0.035 : 0.06); const b = a + TAU / 24; bar2(g, foil(Math.cos(b) * 0.8, Math.sin(b) * 0.8, 0.17, 3, 12, 0.3, b), 0.025, 0.04, 0.15, true); }
      g.m('library_ember').c(0.1, 0.22, 0.28); for (let i = 0; i < 24; i++) g.in(0, 0, 0, [0, 0, ((i + 0.5) / 24) * TAU], () => rune(g, i * 3, 0, 1.28, 0.1, 0.09)); g.c(1);
      g.m('bronze').c(0.7); g.in(0, 0, 0.15, [PI / 2, 0, 0], () => g.lathe([[0.36, 0], [0.3, 0.1], [0.12, 0.2], [0, 0.22]], { seg: 16 })); g.c(1);
    }, [0.92, 0.92, 1]);
    // chains crossing the head
    chain(g, [-iw + 0.1, 5.6, 0.62], [iw - 0.1, 5.6, 0.62], 1.0, 0.1);
    void rnd;
  });
  R.light(0, 6.3, 1.6, { i: 5, r: 5, color: [0.45, 0.68, 0.85], mode: 'always', flicker: 0.1, size: 0.8, vol: 0.1 });
  R.light(0, 2.6, 1.4, { i: 3, r: 4, color: [0.55, 0.7, 0.85], mode: 'always', flicker: 0.1, size: 0.6, vol: 0.05 });
}

function shrine(R, x, z) {
  // faces east (+x), toward the gate
  R.at(x, 0, z, PI / 2, () => {
    const d1 = 0.15, dh = 0.3, CR = 1.5, CH = 2.9, APEX = 4.7;
    const ang = (i) => (i + 0.5) * (TAU / 6); // bay 5/0 boundary straddles the front
    const cp = (i, r = CR) => [Math.sin(ang(i)) * r, Math.cos(ang(i)) * r];
    const AH = 1.02, TILT = 0.42;
    R.geo((g, rnd) => {
      const oct = { seg: 12, flat: true, phase: PI / 12 };
      g.m(TRIM); g.lathe([[2.1, 0], [2.1, d1 - 0.03], [2.07, d1], [1.8, d1], [1.8, dh - 0.03], [1.77, dh], [0, dh]], oct);
      g.m('slate'); g.disc(0, dh + 0.004, 0, 1.68, 48);
      // warding circle
      g.m('bronze').c(0.7); annulus(g, 0, 0, 1.3, 1.34, dh + 0.01, 48); annulus(g, 0, 0, 1.06, 1.09, dh + 0.01, 48); annulus(g, 0, 0, 0.7, 0.72, dh + 0.01, 32);
      for (let i = 0; i < 7; i++) { const a = (i / 7) * TAU + PI / 2, b = ((i + 3) / 7) * TAU + PI / 2; const p = [Math.cos(a) * 1.06, Math.sin(a) * 1.06], q = [Math.cos(b) * 1.06, Math.sin(b) * 1.06]; const dx = q[0] - p[0], dz = q[1] - p[1], l = Math.hypot(dx, dz), nx = (-dz / l) * 0.014, nz = (dx / l) * 0.014; g.hfill([[p[0] + nx, p[1] + nz], [q[0] + nx, q[1] + nz], [q[0] - nx, q[1] - nz], [p[0] - nx, p[1] - nz]], dh + 0.011); }
      g.c(1).m('library_ember');
      for (let i = 0; i < 24; i++) { const k = 0.5 + rnd() * 0.5; g.c(0.1 * k, 0.22 * k, 0.28 * k); g.in(0, dh + 0.012, 0, (i / 24) * TAU, () => g.in(0, 0, 1.195, [-PI / 2, 0, 0], () => rune(g, i * 7 + (i >> 2), 0, 0, 0, 0.07))); }
      g.c(1);

      // baldachin
      for (let i = 0; i < 6; i++) {
        const [px, pz] = cp(i);
        g.in(px, dh, pz, ang(i), () => {
          g.m(TRIM); g.lathe([[0.17, 0], [0.17, 0.2], [0.12, 0.28], [0.12, 0.34]], { seg: 8, flat: true });
          g.m(IRON);
          g.lathe([[0.1, 0.34], [0.1, 0.4], [0.06, 0.46], [0.05, 1.3], [0.085, 1.36], [0.05, 1.42], [0.05, CH - 0.2], [0.1, CH - 0.08], [0.11, CH], [0, CH]], { seg: 8 });
          for (let k = 0; k < 4; k++) { const a = (k / 4) * TAU + PI / 4; g.cyl(Math.cos(a) * 0.075, 0.42, Math.sin(a) * 0.075, 0.018, 0.018, CH - 0.55, 5, 0); }
          put(g, spikeT(), 0, CH, 0, 0, 2.2);
        });
        // rib to the apex
        g.m(IRON);
        const rib = (r0, y0, y1, w) => g.tube(curve(12, (t) => { const a = t * PI / 2, rr = r0 * Math.cos(a) * (1 - 0.25 * Math.sin(t * PI)); return [Math.sin(ang(i)) * rr, dh + lerp(y0, y1, Math.sin(a) * 0.6 + t * 0.4), Math.cos(ang(i)) * rr]; }), w, { seg: 6 });
        rib(CR, CH, APEX, 0.045);
        for (const t of [0.25, 0.45, 0.65]) { const a = t * PI / 2, rr = CR * Math.cos(a) * (1 - 0.25 * Math.sin(t * PI)); put(g, spikeT(), Math.sin(ang(i)) * rr, dh + lerp(CH, APEX, Math.sin(a) * 0.6 + t * 0.4), Math.cos(ang(i)) * rr, 0, 0.9); }
        // bay between i and i+1
        const [qx, qz] = cp(i + 1), mx = (px + qx) / 2, mz = (pz + qz) / 2, bw = Math.hypot(qx - px, qz - pz), yaw = Math.atan2(mx, mz);
        g.in(mx, dh, mz, yaw, () => {
          g.m(IRON);
          const ar = shift(archPts('gothic', bw - 0.08, 0.95, 7, { rise: 0.95, sill: false }), 0, CH - 0.75);
          bar2(g, ar, 0.05, 0.05, 0);
          bar2(g, foil(0, CH - 0.2, 0.2, 3, 15, 0.35, PI / 2), 0.03, 0.03, 0, true);
          if (mz < -0.1) { g.bx(-bw / 2, CH - 0.78, -0.025, bw / 2, CH - 0.73, 0.025); grille(g, -bw / 2 + 0.06, bw / 2 - 0.06, 0.05, CH - 0.78, 0, { mids: [0.9, 1.6], sp: 0.17 }); }
          else {
            // cusped pendants under the open arches
            for (const k of [3, 5, 9, 11]) put(g, spikeT(), ar[k][0], ar[k][1], 0, [PI, 0, 0], 0.45);
            if (mz < 1.0) chain(g, [-bw / 2 + 0.05, 1.0, 0], [bw / 2 - 0.05, 1.0, 0], 0.35, 0.09);
          }
        });
      }
      g.m(IRON);
      for (const t of [0.35]) { const a = t * PI / 2, rr = CR * Math.cos(a) * (1 - 0.25 * Math.sin(t * PI)); g.in(0, dh + lerp(CH, APEX, Math.sin(a) * 0.6 + t * 0.4), 0, 0, () => hoop(g, rr + 0.02, 0.07, 0.05, 36)); }
      g.lathe([[0, -0.7], [0.08, -0.5], [0.05, -0.3], [0.22, -0.05], [0.24, 0.05], [0.12, 0.2], [0.08, 0.5], [0.13, 0.6], [0.04, 0.8], [0, 1.5]], { y: dh + APEX, seg: 10 });

      // altar
      g.in(0, dh, 0, 0, () => {
        g.m(TRIM);
        g.lathe([[0.62, 0], [0.62, 0.12], [0.55, 0.16], [0.55, 0.24], [0.4, 0.32], [0.34, 0.36], [0.32, 0.78], [0.4, 0.84], [0.52, 0.94], [0.52, AH - 0.02], [0, AH - 0.02]], { seg: 8, flat: true, phase: PI / 8 });
        for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; colonette(g, Math.sin(a) * 0.36, 0.3, Math.cos(a) * 0.36, 0.04, 0.56, 'marble_dark'); }
        g.m(IRON); g.lathe([[0.36, 0.52], [0.43, 0.52], [0.43, 0.6], [0.36, 0.6]], { seg: 8, flat: true, phase: PI / 8 });
        g.in(0, AH + 0.16, 0, [TILT, 0, 0], () => {
          g.m(EBON2); g.bb(0, 0, 0, 1.0, 0.06, 0.95, 0.015); g.bb(0, 0.07, 0.47, 1.0, 0.14, 0.05, 0.012);
          g.m('wool_red').c(0.25); g.bb(0, 0.036, 0, 0.86, 0.02, 0.84, 0.008); g.c(1);
          g.m(IRON);
          for (const s of [-1, 1]) for (const e of [-1, 1]) { g.bx(s * 0.5 - 0.06, -0.04, e * 0.47 - 0.06, s * 0.5 + 0.06, 0.045, e * 0.47 + 0.06); g.tube(curve(6, (t) => [s * (0.5 + 0.1 * Math.sin(t * 2.5)), 0.02 + t * 0.34, e * (0.47 + 0.06 * Math.sin(t * 2.5))]), (t) => 0.03 - t * 0.026, { seg: 5 }); }
          for (const s of [-1, 1]) g.in(s * 0.54, 0, 0, [0, 0, PI / 2], () => g.torus(0, 0, 0, 0.06, 0.015, 10, 4));
        });
        g.m(IRON); g.cyl(0, AH - 0.05, 0, 0.2, 0.14, 0.2, 8); g.bar([0, AH - 0.05, -0.3], [0, AH + 0.3, -0.36], 0.08);
        // heavy chains to floor anchors
        for (const [ax, az] of [[-1.15, 0.45], [1.15, 0.45], [-0.95, -0.75], [0.95, -0.75]]) {
          chain(g, [Math.sign(ax) * 0.56, AH + 0.14, az > 0 ? 0.05 : -0.05], [ax, 0.05, az], 0.22, 0.1);
          g.m(IRON); g.torus(ax, 0.05, az, 0.09, 0.024, 10, 4); g.cyl(ax, 0, az, 0.14, 0.13, 0.03, 8);
        }
      });
      // binding chains from the vault to the canopy
      for (const i of [0, 2, 3, 5]) { const [px, pz] = cp(i), [qx, qz] = cp(i, 3.2); const w = R.P(qx, 0, qz); const cx = clamp(w[0], X0 + 0.5, X1 - 0.5); const lx = qz + (cx - w[0]); chain(g, [px, dh + CH + 0.1, pz], [qx, Math.min(rCeilAt(cx, w[2]) - 0.2, 9.5), lx], 0.5, 0.14); }
    });
    R.floor(-1.25, -1.25, 1.25, 1.25, dh, { th: dh }); R.floor(-1.65, -0.7, 1.65, 0.7, dh, { th: dh }); R.floor(-0.7, -1.65, 0.7, 1.65, dh, { th: dh });
    R.floor(-1.45, -1.45, 1.45, 1.45, d1, { th: d1 }); R.floor(-1.95, -0.8, 1.95, 0.8, d1, { th: d1 }); R.floor(-0.8, -1.95, 0.8, 1.95, d1, { th: d1 });
    R.post(0, 0, 0.6, 1.8, { shadow: false });
    for (let i = 0; i < 6; i++) {
      const [px, pz] = cp(i), [qx, qz] = cp(i + 1), mx = (px + qx) / 2, mz = (pz + qz) / 2;
      R.post(px, pz, 0.14, 3, { shadow: false });
      if (mz < 1.0) R.solid(mx, mz, 1.5, 0.1, mz < -0.1 ? 2.5 : 1.2, Math.atan2(mx, mz), { shadow: false, walk: false });
    }
    // candles on the lower step
    [[1.05, 0], [-1.05, 0], [2.1, 0], [-2.1, 0]].forEach(([a, l]) => { const r = 1.93; stubs(R, Math.sin(a) * r, d1, Math.cos(a) * r, { light: l, r: 5, s: 1.1, dy: 1.0 }); });

    // the black-and-silver tome: body + snapping cover
    const st = R.state('rattle', { fury: 0 });
    const K = 1.6;
    const T = m4.compose([0, 0, 0], [TILT, 0, 0], K);
    const by = dh + AH + 0.16 + 0.05 * Math.cos(TILT), bz = 0.05 * Math.sin(TILT);
    const W = 0.4, D = 0.52, TH = 0.13;
    let last = -1, amp = 0;
    const drive = (t, dt) => {
      if (t !== last) {
        last = t; st.fury = Math.max(0, (st.fury || 0) - dt * 0.25);
        const cyc = (t % 6) / 6, burst = cyc < 0.3 ? Math.sin((cyc / 0.3) * PI) : 0;
        const cyc2 = ((t + 3.1) % 11) / 11, b2 = cyc2 < 0.08 ? 0.6 : 0;
        amp = Math.max(0.08, burst, b2, Math.min(1.4, st.fury * 1.4));
      }
      return amp;
    };
    const shake = (t, a) => m4.multiply(T, m4.compose([Math.sin(t * 61) * 0.012 * a, Math.abs(Math.sin(t * 23)) * 0.035 * a, Math.sin(t * 47 + 1) * 0.01 * a], [Math.sin(t * 39) * 0.04 * a, Math.sin(t * 31) * 0.12 * a, Math.sin(t * 53) * 0.05 * a]));
    const wp = R.W3(0, by, bz);
    const provoke = () => { st.fury = 1; const ev = R.W.ctx?.events; ev?.emit('audio:play', { name: 'ghost', position: wp, volume: 0.8 }); ev?.emit('audio:play', { name: 'armour', position: wp, volume: 0.5 }); try { R.W.ctx?.particles?.emit({ position: wp, count: 40, speed: 1.6, life: 1.4, size: 0.05, sizeEnd: 0, color: [0.6, 0.8, 0.9], intensity: 2, drag: 1.5, shape: 'spark' }); } catch { /* optional */ } };
    R.mover(0, by, bz, 0, (g) => {
      g.m('leather_black'); g.bb(0, 0.012, 0, W, 0.024, D, 0.008); g.bb(-W / 2 + 0.01, TH / 2, 0, 0.04, TH, D, 0.015);
      g.m('pages').c(0.4, 0.38, 0.35); g.bx(-W / 2 + 0.03, 0.024, -D / 2 + 0.015, W / 2 - 0.015, TH - 0.03, D / 2 - 0.015, 'y');
      g.m('library_coldglow').c(0.22, 0.4, 0.5); fy(g, -W / 2 + 0.05, -D / 2 + 0.04, W / 2 - 0.04, D / 2 - 0.04, TH - 0.028);
      g.bx(W / 2 - 0.016, 0.05, -D / 2 + 0.03, W / 2 - 0.012, 0.058, D / 2 - 0.03); g.bx(W / 2 - 0.016, 0.075, -D / 2 + 0.03, W / 2 - 0.012, 0.08, D / 2 - 0.03); g.c(1);
      g.m('pewter').c(0.8); for (let i = 0; i < 5; i++) g.bx(-W / 2 - 0.016, 0.01, -D / 2 + 0.05 + i * 0.1, -W / 2 + 0.0, TH - 0.01, -D / 2 + 0.07 + i * 0.1);
      for (const e of [-1, 1]) g.bx(W / 2 - 0.07, -0.003, e * D / 2 - (e > 0 ? 0.07 : 0.004), W / 2 + 0.004, 0.03, e * D / 2 + (e > 0 ? 0.004 : 0.07));
      g.c(1);
    }, (t, dt) => ({ matrix: shake(t, drive(t, dt)) }), { key: 'library_rattle_b', id: 'rattle', state: st, use: provoke, useY: 0.15, r: 0.9, prompt: '触碰黑银魔典 Disturb the black tome', tags: ['tome', 'cursed'] });
    R.mover(0, by, bz, 0, (g) => {
      g.m('leather_black'); g.bb(W / 2, 0, 0, W, 0.026, D, 0.008);
      g.m('pewter').c(0.8);
      for (const e of [-1, 1]) for (const s of [0, 1]) { const cx = s ? W + 0.003 : -0.003, cz = e * (D / 2 + 0.003), dx = s ? -1 : 1; g.slab([[cx, cz], [cx + dx * 0.09, cz], [cx, cz - e * 0.09]], -0.015, 0.017, { bottom: true }); }
      g.in(W / 2, 0.015, 0, [-PI / 2, 0, 0], () => {
        bar2(g, [[-0.13, -0.19], [-0.13, 0.19], [0.13, 0.19], [0.13, -0.19]], 0.012, 0.008, 0, true); ring2(g, 0, 0, 0.09, 0.012, 0.01, 0, 20); g.prism(starPts(0, 0, 0.03, 0.08, 7), 0, 0.012, { back: false });
        g.m('library_coldglow').c(0.2, 0.38, 0.48); disc2(g, 0, 0, 0.022, 0.014, 10); for (let i = 0; i < 4; i++) { rune(g, i + 2, -0.09 + i * 0.06, 0.145, 0.002, 0.022); rune(g, i + 5, -0.09 + i * 0.06, -0.145, 0.002, 0.022); }
      });
      g.c(1).m(IRON);
      for (const zc of [-0.105, 0.105]) chainPath(g, [[-0.03, -0.02, zc], [0.0, 0.035, zc], [W, 0.035, zc], [W + 0.03, -0.03, zc], [W + 0.02, -0.12, zc]], 0.055);
      g.in(W + 0.05, -0.02, 0.105, PI / 2, () => padlock(g, 0, 0, 0, 1.1));
    }, (t, dt) => {
      const a = drive(t, dt), open = (0.04 + Math.max(0, Math.sin(t * 27)) * 0.24 + Math.max(0, Math.sin(t * 9.3)) * 0.14) * a;
      return { matrix: m4.multiply(shake(t, a), m4.compose([-W / 2, TH - 0.012, 0], [0, 0, open])) };
    }, { key: 'library_rattle_c' });
    // a ring of warding sigils slowly circling above the tome
    R.mover(0, dh + 2.35, 0, 0, (g) => {
      for (let i = 0; i < 12; i++) { const k = 0.4 + 0.6 * ((i * 7) % 5) / 4; g.m('library_ember').c(0.07 * k, 0.15 * k, 0.2 * k); g.in(0, Math.sin(i * 2.1) * 0.06, 0, (i / 12) * TAU, () => { rune(g, i * 3, 0, 0, 0.9, 0.065, 0.007); g.in(0, 0, 0.9, PI, () => rune(g, i * 3, 0, 0, 0.002, 0.065, 0.007)); }); }
      g.c(1);
    }, (t, dt) => { const a = drive(t, dt); return { ry: t * 0.2, y: Math.sin(t * 0.7) * 0.06 + Math.sin(t * 30) * 0.012 * a, rx: 0.12 }; }, { key: 'library_sigils', pad: 2 });

    const glowL = R.light(0, by + 0.8, 0.8, { i: 8, r: 5, color: [0.45, 0.7, 0.95], mode: 'always', flicker: 0.1, size: 0.3, vol: 0.2 });
    R.update((dt, t) => { const a = drive(t, dt); glowL.on = 0.6 + a * 0.9; });
    R.sprite('wisp', 0, by + 0.15, 0, 0.4, 1.8, { color: [0.45, 0.68, 0.85], i: 0.2, a: 0.7, always: true });
    R.sprite('halo', 0, by + 0.25, 0.1, 0.8, 0.8, { i: 0.1, color: [0.45, 0.7, 0.9], always: true });
    // shaft of cold light from the vault
    R.geo(() => { R.fx.shaft([0, 10.8, 0], [0.6, 0, 0], [0, 0, 0.6], [0, -10.5, 0], { kind: 'beam', color: [0.5, 0.66, 1.0], a: 0.55, spread: 2.4, layers: 4, minK: 1 }); R.fx.glow([0, dh + 0.03, 0], 1.7, [0, 1, 0], [0.4, 0.6, 0.9], 0.06); });
    R.light(0, 7.5, 1.2, { i: 110, r: 11, color: [0.45, 0.64, 1.0], mode: 'always', flicker: 0.02, dir: [0, -1, -0.17], angle: 18, size: 0.5, vol: 0.4 });
  });
}

// ------------------------------------------------------------------ set pieces
function chainedDesk(R, x, z, yaw) {
  // medieval chained-library desk: sloping double desk with a shelf of chained folios above
  R.at(x, 0, z, yaw, () => {
    const L = 2.6, hl = L / 2;
    R.solid(0, 0, L, 1.1, 1.6);
    R.geo((g, rnd) => {
      g.m(EBON2);
      for (const s of [-1, 1]) g.in(s * hl, 0, 0, PI / 2, () => { g.prism([[-0.6, 0], [0.6, 0], [0.6, 0.95], [0.22, 1.15], [0.22, 2.1], [0, 2.4], [-0.22, 2.1], [-0.22, 1.15], [-0.6, 0.95]], -0.05, 0.05, { bevel: 0.015 }); });
      for (const s of [-1, 1]) g.in(s * (hl + 0.05), 0, 0, (s * PI) / 2, () => {
        g.m(EBON); const p = shift(opening('gothic', 0.8, 0.75, 5, 0.35), 0, 0.12); g.fill(p, 0.004); g.m(EBON2); bar2(g, p, 0.04, 0.03, 0.01);
        const q = shift(opening('lancet', 0.26, 0.8, 4, 0.25), 0, 1.25); g.m(EBON); g.fill(q, 0.004); g.m(EBON2); bar2(g, q, 0.03, 0.03, 0.01);
        g.m(IRON); strap(g, -0.6, 0.9, 0.6, 0.95, 0.02, 0.02); strap(g, -0.22, 1.15, 0.22, 1.2, 0.02, 0.02);
      });
      for (const s of [-1, 1]) for (const e of [-1, 1]) pinnacle(g, s * hl, 0.95, e * 0.56, 0.5, EBON2);
      for (const s of [-1, 1]) pinnacle(g, s * hl, 2.36, 0, 0.7, EBON2);
      g.m(EBON); g.bx(-hl, 0.1, -0.03, hl, 2.05, 0.03);
      g.bmm(-hl, 1.42, -0.24, hl, 1.46, 0.24, 0.01); g.bmm(-hl, 2.0, -0.26, hl, 2.06, 0.26, 0.012);
      g.m(IRON); for (let i = 1; i < 8; i++) if (i !== 2 && i !== 6) put(g, spikeT(), -hl + (i * L) / 8, 2.06, 0, 0, 0.7);
      for (const s of [0, PI]) g.in(0, 0, 0, s, () => {
        g.m(EBON2); panelling(g, -hl + 0.05, hl - 0.05, 0.15, 0.95, 0.03, { nx: 4, ny: 1 });
        g.m(EBON); g.bx(-hl, 0.86, 0.03, hl, 0.92, 0.6, '');
        g.m(EBON2); for (let i = 0; i < 4; i++) { const cx = -hl + 0.05 + ((i + 0.5) * (L - 0.1)) / 4; bar2(g, shift(archPts('tudor', 0.5, 0.26, 4), cx, 1.12), 0.03, 0.03, 0.05); }
        g.in(0, 1.0, 0.36, [0.3, 0, 0], () => {
          g.m(EBON2); g.bb(0, 0, 0, L, 0.04, 0.52, 0.01); g.bb(0, 0.04, 0.25, L, 0.05, 0.03, 0.008);
          g.in(-0.6, 0.02, 0, 0.05, () => openBook(g, 0.24, 0.34, [0.12, 0.06, 0.05], { th: 0.045, pageCol: [0.45, 0.41, 0.35] }));
          g.in(0.55, 0.02, 0, -0.1, () => boundTome(g, 0.28, 0.09, 0.36, rnd.pick(DARK_SPINES)));
        });
        chainedRow(g, -hl + 0.05, hl - 0.05, 1.46, 0.2, 0.52, rnd, { lo: s !== 0 });
        g.m(IRON); g.rod([-hl, 1.36, 0.27], [hl, 1.36, 0.27], 0.012, 0.012, 6);
        chain(g, [-0.36, 1.06, 0.3], [-0.3, 1.36, 0.27], 0.1, 0.045, s !== 0);
        chain(g, [0.7, 1.08, 0.35], [0.8, 1.36, 0.27], 0.1, 0.045, s !== 0);
      });
    });
    for (const s of [-1, 1]) {
      R.geo((g) => g.in(0, 0, s * 1.05, 0, () => {
        g.m(EBON2); g.bmm(-hl + 0.1, 0.42, -0.17, hl - 0.1, 0.48, 0.17, 0.015);
        for (const e of [-1, 1]) g.in(e * (hl - 0.35), 0, 0, PI / 2, () => g.prism([[-0.16, 0], [-0.08, 0], [0, 0.14], [0.08, 0], [0.16, 0], [0.12, 0.42], [-0.12, 0.42]], -0.035, 0.035));
        g.bx(-hl + 0.35, 0.2, -0.025, hl - 0.35, 0.27, 0.025);
      }));
      R.solid(0, s * 1.05, L - 0.2, 0.32, 0.46);
      for (const e of [-0.6, 0.6]) R.seat(e, s * 1.05, s > 0 ? PI : 0, 'bench', { height: 0.48 });
    }
    stubs(R, 0.65, 2.06, 0, { light: 6, r: 5.5 });
    stubs(R, -0.65, 2.06, 0.02, {});
  });
}

function exhibit(R, x, z, yaw, kind, o = {}) {
  R.at(x, 0, z, yaw, () => {
    const h = 1.05;
    R.post(0, 0, 0.4, 1.6);
    R.geo((g) => {
      pedestal(g, h, 0.3);
      if (kind === 'eye') { g.in(0, h + 0.08, 0, [0.4, 0.3, 0], () => { g.m(IRON); g.bx(-0.24, -0.04, -0.3, 0.24, 0, 0.3); eyeTome(g, 1.4); }); g.m(IRON); g.cyl(0, h, 0, 0.1, 0.06, 0.1, 8); chain(g, [0.25, h + 0.08, 0.1], [0.22, h - 0.5, 0.2], 0.08, 0.06); }
      if (kind === 'fang') { g.in(0, h, 0, 0, () => { cage(g, 0.4, 0.95); g.in(0, 0.06, 0, 0.6, () => fangTome(g, 1.35)); }); padlock(g, 0, h + 0.5, 0.42, 1.1); }
      if (kind === 'seep') { g.in(0, h, 0, 0.4, () => { seepTome(g, o.col || SICK, 1.4); }); g.in(0.03, h + 0.18, 0, -0.3, () => boneTome(g, 1.1)); }
      if (kind === 'bone') { g.in(0, h, 0, -0.5, () => { boundTome(g, 0.4, 0.13, 0.5, [0.1, 0.07, 0.06], { lock: true }); g.in(0, 0.135, 0, 0.5, () => boneTome(g, 1.2)); }); }
      if (kind === 'open') {
        g.in(0, h + 0.12, 0, [0.35, 0, 0], () => { g.m(IRON); g.bb(0, 0, 0, 0.8, 0.04, 0.56, 0.01); g.in(0, 0.02, 0, 0, () => openBook(g, 0.34, 0.46, [0.15, 0.04, 0.04], { th: 0.05, pageCol: [0.42, 0.34, 0.28], ribbon: false })); g.m('library_ember').c(0.45, 0.12, 0.04); g.in(-0.18, 0.075, 0, [-PI / 2, 0, 0], () => { ring2(g, 0, 0, 0.1, 0.008, 0.004, 0, 20); bar2(g, starPts(0, 0, 0.04, 0.1, 5), 0.007, 0.004, 0, true); }); g.c(1); });
        g.m(IRON); g.cyl(0, h, 0, 0.1, 0.06, 0.12, 8);
        chain(g, [0.38, h + 0.12, 0], [0.2, h - 0.5, 0.05], 0.1, 0.06);
      }
    });
    if (kind === 'eye') { R.sprite('halo', 0, h + 0.3, 0, 0.3, 0.3, { i: 0.2, color: [1, 0.6, 0.2], always: true }); if (o.light !== false) R.light(0, h + 0.7, 0.4, { i: 2.5, r: 4, color: [1, 0.6, 0.25], mode: 'always', flicker: 0.1, vol: 0.05 }); }
    if (kind === 'fang' && o.light) R.light(0, h + 0.9, 0.6, { i: o.light, r: 4, color: [0.9, 0.6, 0.4], mode: 'always', flicker: 0.1, vol: 0.05 });
    if (kind === 'seep') { const c = o.col || SICK; R.sprite('wisp', 0, h + 0.15, 0, 0.28, 1.3, { color: c, i: 0.14, a: 0.7, always: true }); R.light(0, h + 0.7, 0.4, { i: 3.5, r: 4.5, color: c, mode: 'always', flicker: 0.12, vol: 0.1 }); }
    if (kind === 'open') { turningPage(R, 0, h + 0.12 + 0.08, 0.03, 0, { tilt: 0.35, w: 0.33, d: 0.45, per: 7, col: [0.42, 0.34, 0.28] }); R.sprite('wisp', 0, h + 0.2, 0, 0.3, 1.4, { color: EMBER, i: 0.12, a: 0.7, always: true }); R.light(0, h + 0.8, 0.3, { i: 4.5, r: 5, color: EMBER, mode: 'always', flicker: 0.15, vol: 0.1 }); }
  });
}

function hangingCage(R, x, y, z, i) {
  const top = rCeilAt(x, z);
  R.geo((g) => { g.m(IRON); g.rod([x, y + 1.6, z], [x, top + 0.1, z], 0.018, 0.018, 4, false); });
  R.mover(x, y + 1.6, z, i, (g) => {
    chain(g, [0, 0, 0], [0, -0.75, 0], 0, 0.09);
    g.in(0, -1.95, 0, 0, () => { cage(g, 0.42, 1.1, { n: 12 }); put(g, spikeT(), 0, 0.02, 0, [PI, 0, 0], 1.3); g.in(0, 0.06, 0, 0.5, () => (i % 2 ? seepTome(g, COLD, 1.3) : boundTome(g, 0.36, 0.13, 0.46, [0.16, 0.05, 0.05], { lock: true }))); g.in(0, 0.23, 0, -0.4, () => tome(g, 0.26, 0.09, 0.34, [0.1, 0.1, 0.08], { metal: IRON, clasp: true, pageCol: [0.5, 0.46, 0.4] })); });
  }, (t) => ({ rx: Math.sin(t * 0.7 + i) * 0.025, rz: Math.sin(t * 0.53 + i * 2) * 0.025, ry: Math.sin(t * 0.2 + i) * 0.4 }), { key: 'library_hcage' + (i % 2), pad: 3 });
}

function studyTable(R, x, z, yaw) {
  R.at(x, 0, z, yaw, () => {
    R.solid(0, 0, 2.2, 1.0, 0.8);
    R.geo((g) => {
      g.m(EBON2).wear(0.2); g.bmm(-1.1, 0.72, -0.5, 1.1, 0.8, 0.5, 0.02); g.wear(0);
      g.m(EBON); for (const i of [-1, 1]) for (const j of [-1, 1]) g.lathe([[0.05, 0], [0.06, 0.1], [0.04, 0.2], [0.07, 0.4], [0.04, 0.6], [0.06, 0.72]], { x: i * 0.95, z: j * 0.38, seg: 8 });
      g.bx(-0.95, 0.6, -0.4, 0.95, 0.72, 0.4, 'Y'); g.bmm(-0.95, 0.15, -0.04, 0.95, 0.22, 0.04, 0.01);
      g.in(-0.1, 0.8, 0.12, 0.1, () => openBook(g, 0.27, 0.38, [0.1, 0.08, 0.07], { th: 0.05, pageCol: [0.45, 0.4, 0.33] }));
      g.in(0.6, 0.8, 0.15, -0.4, () => { tome(g, 0.3, 0.1, 0.4, [0.2, 0.17, 0.13], { metal: IRON, pageCol: [0.55, 0.5, 0.42] }); g.m('gloss').c(0.06, 0.005, 0.005); g.hfill(circle2(0.03, 0.02, 0.1, 14).slice(0, -1).map(([a, b], k) => [a * (1 + 0.3 * Math.sin(k * 2.3)), b * (1 + 0.25 * Math.cos(k * 1.7))]), 0.103); g.c(1); });
      g.in(-0.75, 0.8, -0.15, 0.3, () => { boundTome(g, 0.3, 0.1, 0.4, [0.1, 0.1, 0.08]); g.in(0, 0.105, 0, 0.4, () => seepTome(g, EMBER, 0.8)); });
    });
    stubs(R, 0.75, 0.8, -0.28, { light: 7, r: 6 });
    stubs(R, -0.45, 0.8, -0.33, { s: 0.8 });
    R.prop('skull', 0.35, 0.8, -0.3, -0.4);
    R.prop('inkwell', 0.3, 0.8, 0.32, 1);
    R.movable('tome', -0.72, 0.8, 0.27, 1.2, { tint: [0.15, 0.06, 0.05] });
    R.prop('chair_tall', 0, 0, 0.95, PI + 0.2, { tint: [0.12, 0.05, 0.06] });
  });
}

function strongbox(R, x, z, yaw, s = 1) {
  R.at(x, 0, z, yaw, () => { R.solid(0, 0, 1.1 * s, 0.6 * s, 0.65 * s); R.geo((g) => put(g, tmpl('rchest', (q) => chest(q, 1.1, 0.65, 0.6)), 0, 0, 0, 0, s)); });
}

// ------------------------------------------------------------------ build
export function buildRestricted(R) {
  const door = R.doors.find((d) => d.id === 'door_restricted') || { x: X1, z: 0, nx: -1, nz: 0, w: 3, h: 3.7 };
  const r = R.sub('rs');
  R.node(2.4, 0.4);
  R.geo((g) => vault(g));
  for (let i = 1; i < VB.length - 1; i++) for (const x of [X0 + 0.25, X1 - 0.25]) R.solid(x, VB[i], 0.5, 0.7, 3, 0, { shadow: false });
  buildGate(R, door);
  gateDressing(R, door);

  const N = (fn) => R.at(0, 0, Z0, 0, fn), S = (fn) => R.at(0, 0, Z1, PI, fn), Wl = (fn) => R.at(X0, 0, 0, PI / 2, fn), E = (fn) => R.at(X1, 0, 0, -PI / 2, fn);
  const cap = (f, m = 10.2) => (u) => Math.min(m, f(u) - 0.45);
  const tN = cap((u) => rCeilAt(u, Z0 + 0.3)), tS = cap((u) => rCeilAt(-u, Z1 - 0.3)), tW = cap((u) => rCeilAt(X0 + 0.3, -u)), tE = cap((u) => rCeilAt(X1 - 0.3, u));
  N(() => { cagedPress(R, X0 + 0.05, -0.4, 4.0, { upper: 2.6, chained: true, top: tN }); cagedPress(R, 0.2, X1 - 0.05, 4.0, { upper: 2.6, chained: true, ajar: 2, top: tN, k: 1 }); });
  S(() => { cagedPress(R, -(X1 - 0.05), 0.3, 4.0, { upper: 2.6, top: tS, cross: true }); cagedPress(R, 0.9, -(X0 + 0.05), 4.0, { upper: 2.6, chained: true, top: tS, k: 1 }); });
  Wl(() => {
    cagedPress(R, 7.75, 9.45, 4.0, { upper: 2.2 });
    R.at(-SZ, 0, 0, 0, () => reredos(R));
    cagedPress(R, -7.85, -3.75, 4.0, { upper: 2.4, top: tW, chained: true, cross: true });
  });
  E(() => {
    cagedPress(R, -9.45, -7.75, 4.0, { upper: 2.2 });
    cagedPress(R, -6.85, -2.35, 4.0, { upper: 2.4, chained: true, top: tE, hero: true });
    cagedPress(R, 3.75, 7.85, 4.0, { upper: 2.4, top: tE, cross: true, k: 1 });
  });

  // free-standing caged stacks
  cagedStack(R, -0.5, -7.45, 0, 6.2, 3.4, { row: 3, row2: 1, up: 1.6 });
  cagedStack(R, 2.2, -4.5, 0, 3.0, 3.4, { row: 2, up: 1.4 });
  cagedStack(R, -3.4, 6.0, PI / 2, 3.2, 3.4, { row: 2, up: 1.6 });
  cagedStack(R, -0.5, 6.0, PI / 2, 3.2, 3.4, { row: 3, up: 1.6 });
  R.geo((g) => {
    for (const z of [4.6, 7.4]) { tieArch(g, [-2.75, z], [-1.15, z], 3.2, 0.8); tieArch(g, [-5.54, z], [-4.05, z], 3.2, 0.8); }
    for (const x of [1.0, 2.4]) tieArch(g, [x, -6.8], [x, -5.15], 3.2, 0.8);
    for (const x of [-3.3, -0.5]) tieArch(g, [x, -9.48], [x, -8.1], 3.2, 0.7);
  });

  shrine(R, SX, SZ);

  // window bay
  chainedDesk(R, -2.9, -4.1, PI / 2);
  exhibit(R, 0.15, -4.5, -PI / 2, 'seep', { col: SICK });
  exhibit(R, 0.75, 5.9, PI / 2 + 0.3, 'open');
  exhibit(R, -1.95, 7.35, PI, 'bone');
  exhibit(R, 2.2, -3.3, 0.2, 'fang');
  exhibit(R, -5.0, -2.45, PI * 0.6, 'eye');
  studyTable(R, 3.6, 6.8, PI);
  strongbox(R, 4.9, 4.4, -PI / 2);
  strongbox(R, -4.6, -6.6, 0.3, 0.8);
  strongbox(R, 3.1, -7.5, PI / 2, 0.9);

  tree(R, -0.75, 2.95, { light: 5, yaw: 0.4 });
  tree(R, -0.75, -1.6, { light: 5, yaw: 1.3 });
  tree(R, 4.6, -6.2, { light: 5, yaw: 2 });

  hangingCage(R, 0.6, 4.6, -2.6, 1);
  hangingCage(R, -1.95, 4.9, 6.0, 2);
  hangingCage(R, 0.0, 4.4, -5.9, 3);
  hangingCage(R, 2.6, 4.0, 5.2, 4);

  // barred window
  const win = R.windows[0];
  if (win) R.onWall(win, () => {
    R.geo((g) => {
      const pts = shift(opening('gothic', win.w, win.h, 8, win.h * 0.55), 0, win.sill);
      g.m(IRON);
      for (let i = 1; i < 10; i++) { const x = -win.w / 2 + (i * win.w) / 10; ibar(g, [x, win.sill, -0.12], [x, topAt(pts, x), -0.12], 0.04); }
      for (let y = win.sill + 0.9; y < win.sill + win.h - 2.6; y += 1.1) ibar(g, [-win.w / 2, y, -0.12], [win.w / 2, y, -0.12], 0.045);
      g.m(TRIM); g.archMould(offset2(pts, 0.2), 'archivolt', 0.3, 0.15, 0);
      g.m('cloth').c(0.09, 0.07, 0.08);
      for (const s of [-1, 1]) g.drape(s < 0 ? -win.w / 2 - 0.75 : win.w / 2 + 0.25, s < 0 ? -win.w / 2 - 0.25 : win.w / 2 + 0.75, 2.5, 8.2, 0.3, { amp: 0.06, hem: (u) => 0.5 * Math.abs(Math.sin(u * 9 + s)) + u * 0.6 * (s > 0 ? 1 : 0) });
      g.c(1);
    });
    R.solid(0, 0.3, win.w, 0.6, 0.5);
    R.geo((g, rnd) => { g.m(TRIM); g.bmm(-win.w / 2, 0, 0, win.w / 2, 0.5, 0.6, 0.04, { skip: 'y' }); for (const x of [-1.2, -0.5, 1.1]) bookPile(g, x + rnd() * 0.1, 0.5, 0.3, 2 + ((rnd() * 5) | 0), rnd, DARK_SPINES, 1.3); });
    stubs(R, 0.3, 0.5, 0.3, {});
    R.light(0, 5, 2.0, { mode: 'day', i: 26, r: 11, color: [0.7, 0.8, 1.0], keep: true, size: 2, flicker: 0, vol: 0.4 });
    R.light(0, 7.0, 0.6, { mode: 'night', i: 120, r: 14, color: MOONC, size: 1.2, flicker: 0, dir: [0.08, -0.8, 1], angle: 24, vol: 0.5 });
    R.geo(() => R.fx.shaft([0, win.sill + 4.2, 0.1], [1.3, 0, 0], [0, 3, 0], [0.6, -5.5, 7.5], { kind: 'beam', color: [0.5, 0.65, 1.0], a: 0.6, layers: 4, minK: 1 }));
  });

  // lanterns
  ironLantern(R, -1.2, 4.0, -8.8, { i: 7, r: 6.5 });
  ironLantern(R, -4.8, 4.3, 6.0, { i: 7, r: 6.5 });


  // clutter
  const piles = [[-5.1, -8.9], [4.9, -9.0], [-4.0, -7.6], [-5.15, 7.5], [-2.5, 7.6], [0.55, 7.55], [-5.3, -1.6], [-1.5, -6.5], [1.6, 7.55], [-5.2, 4.6], [1.1, -5.45]];
  piles.forEach(([x, z], i) => { R.prop('library_darkpile', x, 0, z, r() * 6, { s: 0.9 + r() * 0.4 }); R.shadow(x, z, 0.4, 0.4, 0.4); if (i % 2 === 0) R.movable('tome', x + 0.45, 0, z + (z > 7 ? -0.4 : 0.25), r() * 6, { tint: r.pick(DARK_SPINES).map((v) => v * 1.6), s: 1.2 }); });
  stubs(R, -5.2, 0, 3.95, { light: 4 }); stubs(R, -1.4, 0, 7.6, { light: 4 }); stubs(R, -0.1, 0, -9.9, { light: 4, dz: 0.5 }); stubs(R, -0.6, 0, 8.3, {});
  R.prop('skull', 3.1, 0.58, -7.5, 1.2);
  R.breakable('urn', 5.0, 0, -2.6, 0, { s: 0.9 });
  R.breakable('jar', 3.5, 0.8, 7.15, 0, { tint: [0.3, 0.4, 0.3] });
  R.movable('library_folio', 1.6, 0, 5.2, 0.7, { tint: [0.2, 0.08, 0.07] });
  R.movable('tome', -1.3, 0, -5.9, 2.0, { tint: [0.12, 0.14, 0.12], s: 1.3 });

  // a whispering book that drifts in the dark of the north aisle
  R.mover(-0.5, 2.4, -8.8, 0, (g) => g.in(0, -0.06, 0, 0, () => seepTome(g, COLD, 1.2)), (t) => ({ x: Math.sin(t * 0.15) * 2.2, y: Math.sin(t * 0.8) * 0.15, ry: t * 0.3, rx: 0.4 + Math.sin(t * 0.6) * 0.2 }), { key: 'library_whisper', pad: 3 });

  // atmosphere
  R.geo((g, rnd) => {
    const F = R.fx;
    F.mist(-1.0, 0.5, -6.5, 9, 6, [0.3, 0.38, 0.5], 0.12); F.mist(-2.5, 0.5, 6, 7, 5, [0.3, 0.38, 0.5], 0.12);
    for (let i = 0; i < 14; i++) F.stain(rnd.range(X0 + 1, X1 - 1), 0, rnd.range(Z0 + 1, Z1 - 1), rnd.range(0.6, 1.8), 0.5);
    for (const z of VB.slice(1, -1)) for (const [x, a] of [[X0 + 0.5, 1], [X1 - 0.5, -1]]) F.web([x, YS - 0.4, z], [a, 0.3, 0], [0, -1, 0], 1.1, 0.45);
    F.web([-3.6, 3.4, -6.78], [1, 0, 0], [0, -1, 0], 0.7, 0.5); F.web([3.7, 3.4, -3.83], [-1, 0, 0], [0, -1, 0], 0.6, 0.5); F.web([-2.75, 3.3, 4.6], [1, 0, 0], [0, -1, 0], 0.7, 0.5); F.web([0.15, 3.4, 7.5], [0, 0, -1], [0, -1, 0], 0.7, 0.5);
    // long chains slung across the vault
    for (const [a, b, d] of [[[X0 + 0.4, 7.2, -1.9], [X1 - 0.4, 7.2, 3.3], 1.3], [[X0 + 0.4, 7.2, 3.3], [X1 - 0.4, 7.2, -1.9], 1.5], [[X0 + 0.4, 7.1, -7.3], [X1 - 0.4, 7.1, -1.9], 0.8]]) chain(g, a, b, d, 0.2);
    // a few dropped leaves beside the study table
    g.m('paper').c(0.4, 0.36, 0.3);
    for (let i = 0; i < 6; i++) g.in(2.0 + rnd.range(-0.3, 0.3), 0.006 + i * 0.002, 6.6 + rnd.range(-0.3, 0.3), rnd() * 6, () => g.fit([-0.1, 0, 0.14], [0.1, 0, 0.14], [0.1, 0, -0.14], [-0.1, 0, -0.14], [0, 1, 0]));
    g.c(1);
  });
  for (const [x, y, z] of [[-1.95, 1.0, 6.6], [3, 1.5, -9.2], [-4.8, 1.5, 6.5]]) R.sprite('wisp', x, y, z, 0.5, 2.2, { color: [0.45, 0.6, 0.7], i: 0.1, a: 0.6, always: true });
  R.emit(CX, 3, -0.8, { rate: 4, box: [5, 2.5, 8], velocity: [0, 0.02, 0], speed: 0.05, life: 8, size: 0.02, sizeEnd: 0.02, color: [0.6, 0.75, 1], intensity: 0.5, alpha: 0.5, alphaEnd: 0, fadeIn: 2, turbulence: 0.05, shape: 'glow' });

  // keep warm sources small and let the cold key lights carry the room
  shapeLights(R, (l) => {
    if (l.dir) return;
    if (l.mode === 'day') { l.i *= 0.7; return; }
    const warm = l.c[0] > l.c[2];
    l.r = Math.max(2.8, l.r * (warm ? 0.62 : 0.75)); l.i *= warm ? 0.6 : 0.9;
    l.vol = Math.min(l.vol ?? 0.3, 0.12);
  });

  R.spawn(1.6, 1.6, -PI / 2); R.spawn(1.2, -2.2, PI);
  R.view([5.0, 2.0, 1.3], [-4, 3.0, 0.2], 72);
  R.view([0.5, 2.2, 1.05], [-2.8, 1.85, 0.7], 58);
  R.view([0.2, 2.3, -2.4], [-5.5, 3.4, -5.0], 72);
  R.view([-1.95, 1.8, 3.6], [-1.95, 2.4, 8], 75);
}
