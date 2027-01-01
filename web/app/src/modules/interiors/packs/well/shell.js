// Walls, openings, vault, galleries and arcades of the well.
import * as G from '../../layout/poly.js';
import * as M from './geom.js';
import { Geo, m4, v3, clamp, lerp, TAU, rng, archPts, archHalf, archFn, offset2, curve, scaleProf, frameM } from '../../core/geo.js';
import { opening, shift, tracery, wallShaft } from '../../fabric/arch.js';
import { cutIntervals } from '../../layout/collide.js';
import { W_CASTLE } from '../../fabric/shell.js';
import { loft, segSt, flatRail, newel, pier, post, archBay, archRing, MAT } from './kit.js';
import { SIDES, sideU, sideP } from './setup.js';
import { edgeP } from './decor.js';

const { E, HALF, TOP } = M;
export const BANDS = [0, 18, 36, 54, 78, TOP];
export const bandOf = (y) => { let i = 0; while (i < BANDS.length - 2 && y >= BANDS[i + 1] - 0.01) i++; return i; };

export function onSide(g, side, fn) { const { n } = SIDES[side]; g.push(frameM(-n[0] * HALF, 0, -n[1] * HALF, n[0], n[1])); fn(); g.pop(); }

export function openings(well) {
  if (well.holes) return well.holes;
  const H = [[], [], [], []];
  for (const d of well.doors) {
    const u = sideU(d.side, d.x, d.z);
    H[d.side].push({ door: d, u, w: d.w, h: d.h, y0: d.y, y1: d.y + d.h, x0: u - d.w / 2, x1: u + d.w / 2, pts: shift(d.spec.pts, u, d.y) });
  }
  for (const w of well.windows) {
    const u = sideU(w.side, w.x, w.z), grow = W_CASTLE.on ? 0.1 : 0;
    const ww = w.w + grow * 2, hh = Math.min(w.h + grow, TOP - w.sill - 0.3);
    const base = opening('gothic', ww, hh, 10, hh * 0.55);
    H[w.side].push({ win: w, u, w: ww, h: hh, y0: w.sill, y1: w.sill + hh, x0: u - ww / 2, x1: u + ww / 2, base, pts: shift(base, u, w.sill) });
  }
  return (well.holes = H);
}

// ------------------------------------------------------------------ walls
export function buildWalls(g, well, band) {
  const H = openings(well), y0 = BANDS[band], y1 = BANDS[band + 1];
  for (let side = 0; side < 4; side++) onSide(g, side, () => {
    g.m(band < 2 ? MAT.wall : MAT.wall2);
    // columns of the wall split at opening edges; openings belong to the band containing their sill,
    // so clip handling: draw per column over the full band, skipping spans owned by holes crossing in.
    const holes = H[side];
    const xs = [-HALF, HALF];
    for (const h of holes) xs.push(h.x0, h.x1);
    const X = [...new Set(xs.map((v) => +v.toFixed(4)))].sort((a, b) => a - b);
    const ao = (x, y) => { const c = Math.min(1, (HALF - Math.abs(x)) / 3); const f = y % 6; const lv = Math.floor(y / 6); const gal = lv < 17 && well.model.levels[Math.min(16, lv)].full; return (0.62 + 0.38 * c) * (gal ? 0.72 + 0.28 * Math.min(1, Math.min(f, 6 - f) / 1.2) : 1); };
    const rect = (a, b, c, d) => {
      if (c - a < 1e-3 || d - b < 1e-3) return;
      // split on storey lines for AO
      const rows = [b]; for (let y = Math.floor(b / 6) * 6; y < d; y += 6) for (const o of [0, 1.2, 4.8]) { const yy = y + o; if (yy > b + 0.05 && yy < d - 0.05) rows.push(yy); }
      rows.push(d);
      const cols = [a]; for (const x of [-13.5, -12, -8, -4, 0, 4, 8, 12, 13.5]) if (x > a + 0.05 && x < c - 0.05) cols.push(x); cols.push(c);
      const base = g.vcount, W = cols.length;
      for (const y of rows) for (const x of cols) { g.ao(ao(x, y === d && y % 6 === 0 ? y - 0.001 : y)); g.vertex(x, y, 0, 0, 0, 1, x + side * 7.3, y); }
      g.ao(1);
      for (let j = 0; j < rows.length - 1; j++) for (let i = 0; i < W - 1; i++) { const k = base + j * W + i; g.quadIdx(k, k + 1, k + W + 1, k + W); }
    };
    for (let i = 0; i < X.length - 1; i++) {
      const a = X[i], c = X[i + 1], mid = (a + c) / 2;
      const hs = holes.filter((h) => h.x0 < mid && h.x1 > mid && h.y1 > y0 && h.y0 < y1).sort((p, q) => p.y0 - q.y0);
      let y = y0;
      for (const h of hs) {
        rect(a, y, c, Math.max(y, h.y0));
        // spandrel above the arch within this column, clipped to the band
        for (let k = 0; k < h.pts.length - 1; k++) {
          let p = h.pts[k], q = h.pts[k + 1];
          if (q[0] - p[0] < 1e-5 || q[0] <= a + 1e-4 || p[0] >= c - 1e-4) continue;
          const at = (x) => [x, lerp(p[1], q[1], (x - p[0]) / (q[0] - p[0]))];
          if (p[0] < a) p = at(a); if (q[0] > c) q = at(c);
          const top = Math.min(h.y1, y1), pa = clamp(p[1], y0, y1), qa = clamp(q[1], y0, y1);
          if (top > Math.min(pa, qa) + 1e-4) g.face([p[0], pa, 0], [q[0], qa, 0], [q[0], top, 0], [p[0], top, 0], [0, 0, 1], [[p[0] + side * 7.3, pa], [q[0] + side * 7.3, qa], [q[0] + side * 7.3, top], [p[0] + side * 7.3, top]]);
        }
        y = Math.max(y, Math.min(h.y1, y1));
      }
      rect(a, y, c, y1);
    }
    for (const h of holes) if (bandOf(h.y0 + 0.1) === band) (h.door ? dressDoor : dressWindow)(g, well, h, side);
    dressWall(g, well, side, band);
  });
}

function dressDoor(g, well, h, side) {
  g.m(MAT.trim);
  // a slim reveal lip hides the seam with the corridor wall
  g.reveal(h.pts, 0.02, -0.06);
  g.archMould(h.pts, 'archivolt', 0.55, 0.26);
  // hood mould and flanking shafts
  const outer = offset2(h.pts.slice(1, -1), 0.62);
  g.archMould([[outer[0][0], outer[0][1] - 0.4], ...outer, [outer[outer.length - 1][0], outer[outer.length - 1][1] - 0.4]], 'archivoltS', 0.16, 0.2);
  for (const s of [-1, 1]) {
    g.bmm(h.u + s * (h.w / 2 + 0.28) - 0.32, h.y0, 0, h.u + s * (h.w / 2 + 0.28) + 0.32, h.y0 + 0.4, 0.32, 0.03, { skip: 'y' });
    g.lathe([[0, -0.3], [0.12, -0.15], [0.16, 0], [0.16, 0.08], [0, 0.08]], { x: h.u + s * (h.w / 2 + 0.7), y: h.pts[1][1] - 0.4, z: 0.12, seg: 6 });
  }
  // keystone boss
  g.in(h.u, h.y1 + 0.3, 0.2, [Math.PI / 2, 0, 0], () => g.lathe([[0.26, 0], [0.24, 0.1], [0.12, 0.2], [0, 0.22]], { seg: 8 }));
  g.m(MAT.floor); g.hrect(h.x0, -0.3, h.x1, 0.05, h.y0 + 0.004);
}

function dressWindow(g, well, h, side) {
  const w = h.win, through = W_CASTLE.on;
  g.m(MAT.trim);
  if (through) {
    const far = w.exit ? w.depth - 0.9 : Math.max(0.8, w.depth - 1.6);
    // splayed embrasure meeting the castle tunnel
    const inner = w.exit ? h.pts : shift(opening('gothic', w.w - 0.06, w.h - 0.03, 10, w.h * 0.55), h.u, w.sill + 0.01);
    const mid = w.exit ? 0.3 : 0.5;
    g.reveal(h.pts, 0, -mid, { inner, bottom: true, aoIn: 0.95 });
    g.reveal(inner, -mid, -Math.max(far, mid + 1.2), { bottom: true, aoIn: 0.9 });
  } else {
    const depth = w.exit ? 2.4 : 1.1;
    const inner = w.exit ? h.pts : shift(h.base.map((p) => [p[0] * 0.88, p[1] * 0.97]), h.u, h.y0 + 0.05);
    g.m(MAT.wall2); g.reveal(h.pts, 0, -depth, { inner, bottom: true, aoIn: 0.85 });
    if (!w.open) {
      const stained = w.glass === 'stained';
      g.m(stained ? 'stained' : 'window'); g.fill(inner, -depth); 
      g.m(MAT.trim);
      g.in(h.u, h.y0 + 0.05, 0, 0, () => tracery(g, 'gothic', h.w * 0.88, h.h * 0.97, -depth + 0.12, { pts: h.base.map((p) => [p[0] * 0.88, p[1] * 0.97]), t: 0.13, lights: w.sill > 75 ? 3 : 2 }));
    }
  }
  g.m(MAT.trim);
  const big = w.exit;
  if (big) {
    // receding orders inside the great reveal, kept tight to the jambs so the flight path stays open
    const dep = through ? w.depth - 0.9 : 2.4;
    for (const z of [-0.45, -dep * 0.55, -dep + 0.35]) {
      const inner = offset2(h.pts, -0.16);
      g.band(inner, offset2(h.pts, 0.05), z - 0.14, z + 0.14, { outer: false });
      g.archMould(inner, 'archivoltS', 0.2, 0.1, z + 0.14);
    }
    // cusping in the head, well above the camera path
    const head = h.pts.slice(Math.floor(h.pts.length * 0.3), Math.ceil(h.pts.length * 0.7));
    const cusp = offset2(head, -0.55).map((p, i, A) => { const k = Math.sin((i / (A.length - 1)) * Math.PI); return [lerp(head[i][0], p[0], k), lerp(head[i][1], p[1], k)]; });
    g.band(cusp, head, -dep * 0.55 - 0.1, -dep * 0.55 + 0.1, { outer: false });
  }
  g.archMould(h.pts, 'archivolt', big ? 0.9 : 0.42, big ? 0.45 : 0.22);
  const sp = h.pts[1][1];
  for (const s of [-1, 1]) {
    const x = h.u + s * (h.w / 2 + (big ? 1.25 : 0.62));
    if (!well.slotHit(side, x - 0.25, x + 0.25, h.y0, sp)) wallShaft(g, x, h.y0, sp, big ? 0.24 : 0.13, { triple: big });
  }
  // sill
  g.bmm(h.x0 - (big ? 1.6 : 0.8), h.y0 - 0.22, -0.05, h.x1 + (big ? 1.6 : 0.8), h.y0 + 0.02, big ? 0.6 : 0.3, 0.04);
  if (!big) for (const s of [-0.6, 0, 0.6]) corbelAt(g, h.u + s * h.w * 0.6, h.y0 - 0.22, 0.3, 0.5, 0.26);
  else {
    for (let i = -3; i <= 3; i++) corbelAt(g, h.u + i * 1.4, h.y0 - 0.22, 0.5, 1.4 - Math.abs(i) * 0.2, 0.55);
    // gablet over the great window is clipped by the vault; add flanking pinnacles instead
    for (const s of [-1, 1]) {
      const x = h.u + s * (h.w / 2 + 1.25);
      g.lathe([[0.4, 0], [0.4, 0.3], [0.28, 0.4], [0.28, 1.6], [0.4, 1.7], [0.03, 4.2]], { x, y: sp, z: 0.3, seg: 8, flat: true });
    }
  }
}

function corbelAt(g, x, y, w, h, d) {
  g.in(x, y, 0, -Math.PI / 2, () => g.prism([[0, -h], [d * 0.2, -h], [d * 0.35, -h * 0.7], [d * 0.65, -h * 0.55], [d * 0.75, -h * 0.3], [d, -h * 0.2], [d, 0], [0, 0]], -w / 2, w / 2));
}

/** Free intervals along a wall between y0 and y1. */
export function freeSpans(well, side, y0, y1, pad = 0.3, lim = HALF - 1.2) {
  const cuts = [];
  for (const h of openings(well)[side]) if (h.y0 < y1 + pad && h.y1 > y0 - pad) { const m = h.win ? (h.win.exit ? 1.8 : 0.95) : 0.95; cuts.push([h.x0 - m + HALF, h.x1 + m + HALF]); }
  for (const s of well.slots) if (s.side === side && s.y0 < y1 + pad && s.y1 > y0 - pad) cuts.push([s.u - s.hw - pad + HALF, s.u + s.hw + pad + HALF]);
  return cutIntervals(2 * HALF, cuts).map(([a, b]) => [Math.max(a - HALF, -lim), Math.min(b - HALF, lim)]).filter(([a, b]) => b - a > 0.05);
}

function dressWall(g, well, side, band) {
  const R = rng(side * 31 + band * 7 + 5), lv = well.model.levels;
  const galAt = (l, u) => l === 0 || (lv[l] && well.onGallery(lv[l], sideP(side, u, 1)));
  for (let l = 0; l < 17; l++) {
    const y = l * 6; if (bandOf(y + 0.1) !== band) continue;
    // plinth and string course
    g.m(MAT.trim);
    const doorCuts = openings(well)[side].filter((h) => h.y0 < y + 0.6 && h.y1 > y - 0.9).map((h) => [h.x0 - 0.7 + HALF, h.x1 + 0.7 + HALF]);
    for (const [a0, b0] of cutIntervals(2 * HALF, doorCuts)) {
      // walk in 1 m steps to follow partial galleries
      let run = null;
      const flush = () => { if (!run) return; const [a, b, on] = run; run = null; if (b - a < 0.3) return;
        if (on) g.mould(a, b, y, 'plinth', 0.1, 0.4, 0, false);
        else if (l > 0) g.mould(a, b, y - 0.3, 'string', 0.16, 0.3, 0, true); };
      for (let u = a0 - HALF; u < b0 - HALF - 1e-3; u += 1) { const e = Math.min(u + 1, b0 - HALF), on = galAt(l, (u + e) / 2); if (run && run[2] !== on) flush(); if (run) run[1] = e; else run = [u, e, on]; }
      flush();
    }
    // blind arcading and shafts in the gaps the portraits leave
    const spans = freeSpans(well, side, y + 1.0, y + 5.0, 0.35);
    for (const [a, b] of spans) {
      const w = b - a;
      if (w < 1.6) { if (w > 0.7 && l >= 8) { g.m(MAT.trim); wallShaft(g, (a + b) / 2, y + 0.4, y + 5.4, 0.12); } continue; }
      if (l < 8) {
        // lower storeys: keep most wall plain for the salon hang; occasional tall niche or tapestry
        if (w > 3.2 && R() < 0.55) {
          const cx = (a + b) / 2, tw = Math.min(w - 1.2, 2.6);
          if (R() < 0.5) tapestry(g, cx, y + 1.5, tw, 3.2, R);
          else niche(g, cx, y + 1.3, Math.min(1.5, tw), 3.4);
        }
        continue;
      }
      // upper tower: blind gothic panelling
      const n = Math.max(1, Math.floor(w / 1.7)), pw = Math.min(1.7, w / n), x0 = (a + b) / 2 - (n * pw) / 2;
      const hh = l === 16 ? 3.2 : 3.9;
      for (let i = 0; i < n; i++) blindLight(g, x0 + (i + 0.5) * pw, y + 0.9, pw - 0.3, hh);
    }
  }
}
function blindLight(g, cx, y, w, h) {
  const pts = shift(opening('lancet', w, h, 5, h * 0.5), cx, y);
  g.m(MAT.wall).c(0.7).ao(0.7); g.fill(pts, 0.015); g.c(1).ao(1);
  g.m(MAT.trim); g.archMould(pts, [[0, -0.02], [0, 0.08], [0.06, 0.12], [0.14, 0.06], [0.16, 0]], 0.16, 0.12);
  g.bx(cx - w / 2 - 0.16, y - 0.12, 0, cx + w / 2 + 0.16, y, 0.14, 'z');
}
function niche(g, cx, y, w, h) {
  blindLight(g, cx, y, w, h);
  g.m(MAT.trim);
  corbelAt(g, cx, y + 0.5, 0.6, 0.5, 0.4);
  // abstract robed figure
  g.lathe([[0.26, 0], [0.24, 0.5], [0.18, 1.1], [0.22, 1.35], [0.1, 1.5], [0.13, 1.65], [0.1, 1.8], [0, 1.86]], { x: cx, y: y + 0.5, z: 0.2, seg: 8 });
  g.lathe([[0.36, 0], [0.36, 0.15], [0.05, 0.8]], { x: cx, y: y + 2.5, z: 0.15, seg: 6, flat: true });
}
const HOUSE = [[0.42, 0.06, 0.05], [0.07, 0.2, 0.11], [0.07, 0.11, 0.3], [0.5, 0.34, 0.07]];
function tapestry(g, cx, y, w, h, R) {
  g.m('tapestry').c(0.85); g.fitV(cx - w / 2, y, cx + w / 2, y + h, 0.06);
  g.m('iron'); g.bx(cx - w / 2 - 0.15, y + h, 0.04, cx + w / 2 + 0.15, y + h + 0.05, 0.1);
}

/** Hanging house banner in local XY, top at y. */
export function banner(g, cx, y, w, h, k, z = 0.15) {
  const col = HOUSE[k % 4], col2 = k % 4 === 3 ? [0.05, 0.05, 0.05] : k % 4 === 1 ? [0.5, 0.5, 0.48] : k % 4 === 2 ? [0.45, 0.28, 0.12] : [0.6, 0.42, 0.1];
  const N = 6, hem = (u) => (1 - Math.abs(u * 2 - 1)) * w * 0.35;
  g.m('cloth').c(col);
  const f = (u, v, dz = 0) => [cx + (u - 0.5) * w, y - h * (1 - v) + hem(u) * (1 - v) ** 3, z + dz + Math.sin(u * 9 + k) * 0.04 * (1 - v * 0.7)];
  g.surf(N, 6, (u, v) => f(u, v), { facing: [0, 0, 1], twoSided: true, onVertex: (q, u, v) => q.wind((1 - v) * 0.8) });
  g.wind(0);
  g.c(col2);
  for (const [a, b] of [[0.06, 0.12], [0.88, 0.94]]) for (const dz of [0.012, -0.012]) g.surf(1, 6, (u, v) => f(lerp(a, b, u), lerp(0.08, 0.97, v), dz), { facing: [0, 0, Math.sign(dz)], onVertex: (q, u, v) => q.wind((1 - lerp(0.08, 0.97, v)) * 0.8) });
  g.wind(0);
  // lozenge charge
  const cy = y - h * 0.38, r = w * 0.24;
  for (const dz of [0.07, -0.07]) g.face([cx, cy - r * 1.3, z + dz], [cx + r, cy, z + dz], [cx, cy + r * 1.3, z + dz], [cx - r, cy, z + dz], [0, 0, Math.sign(dz)]);
  g.c(1).m('iron'); g.bx(cx - w / 2 - 0.2, y - 0.03, z - 0.03, cx + w / 2 + 0.2, y + 0.04, z + 0.03);
}

// ------------------------------------------------------------------ corner piers
export function buildCorners(g, band) {
  const y0 = BANDS[band], y1 = Math.min(BANDS[band + 1], 96);
  for (let k = 0; k < 4; k++) {
    const [cx, cz] = edgeP(k, -HALF, HALF);
    g.in(cx, 0, cz, -k * Math.PI / 2, () => {
      // local: corner at origin, room toward +x +z
      g.m(MAT.trim);
      for (let y = y0; y < y1; y += 6) {
        g.lathe([[0.75, 0], [0.75, 5.5]], { y, seg: 6, arc: Math.PI / 2, phase: -Math.PI / 2 });
        for (const [x, z, r] of [[0.85, 0.12, 0.16], [0.12, 0.85, 0.16], [0.62, 0.62, 0.2]]) g.cyl(x, y, z, r, r, 5.5, 8, 0);
        g.lathe([[0.8, 5.2], [1.15, 5.45], [1.15, 5.6], [0, 5.6]], { y, seg: 6, arc: Math.PI / 2, phase: -Math.PI / 2 });
        g.lathe([[1.15, 0], [1.15, 0.3], [0.8, 0.5]], { y, seg: 6, arc: Math.PI / 2, phase: -Math.PI / 2 });
      }
    });
  }
}

// ------------------------------------------------------------------ floor
export function buildFloor(g) {
  g.m(MAT.floor);
  const n = 10;
  g.surf(n, n, (u, v) => [lerp(-HALF, HALF, u), 0, lerp(-HALF, HALF, v)], { facing: [0, 1, 0], uv: (u, v, p) => [p[0], p[2]], ao: (u, v, p) => 0.6 + 0.4 * clamp((HALF - Math.max(Math.abs(p[0]), Math.abs(p[2]))) / 3, 0, 1) });
  // inlaid compass rose
  const ring = (r0, r1, mat, seg = 48, y = 0.006) => { g.m(mat); for (let i = 0; i < seg; i++) { const a = (i / seg) * TAU, b = ((i + 1) / seg) * TAU; g.face([Math.cos(a) * r0, y, Math.sin(a) * r0], [Math.cos(b) * r0, y, Math.sin(b) * r0], [Math.cos(b) * r1, y, Math.sin(b) * r1], [Math.cos(a) * r1, y, Math.sin(a) * r1], [0, 1, 0]); } };
  g.m('well_marble').c(0.62).disc(0, 0.005, 0, 4.2, 48); g.c(1);
  ring(4.2, 4.6, 'marble_dark'); ring(3.3, 3.4, 'bronze', 48, 0.009); ring(5.2, 5.35, 'marble_dark');
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * TAU, L = i % 4 === 0 ? 4.1 : i % 2 === 0 ? 3.0 : 2.0, w = i % 2 ? 0.25 : 0.4, c = Math.cos(a), s = Math.sin(a), y = 0.01 + (i % 2 ? 0 : 0.003) + (i % 4 ? 0 : 0.003);
    g.m('marble_dark').face([0, y, 0], [c * L, y, s * L], [c * 0.9 - s * w, y, s * 0.9 + c * w], null, [0, 1, 0]);
    g.m(i % 4 ? 'marble_red' : 'bronze').face([0, y, 0], [c * L, y, s * L], [c * 0.9 + s * w, y, s * 0.9 - c * w], null, [0, 1, 0]);
  }
  // border
  g.m('marble_dark');
  for (let k = 0; k < 4; k++) g.in(0, 0, 0, k * Math.PI / 2, () => g.hrect(-11.6, -11.6, 11.6, -11.3, 0.005));
}

// ------------------------------------------------------------------ vault
export const VAULT = { spring: 93.5, crown: 101.75 };
export function buildVault(g, well) {
  // Octagonal stellar vault. Webs rise from an octagon; the four corners are filled by squinch fans.
  const crown = VAULT.crown, apo = HALF; // octagon apothem
  const oct = (a) => { const k = ((a % (Math.PI / 4)) + Math.PI / 4) % (Math.PI / 4) - Math.PI / 8; return apo / Math.cos(k); };
  // height of the vault boundary around the octagon: high over the cardinal sides (clears windows), lower on the diagonals
  const edgeY = (a) => { const q = Math.abs(Math.sin(2 * a)); return lerp(100.9, 99.2, q * q); };
  const prof = (t) => 1 - Math.pow(1 - t, 2.2); // t 0 edge -> 1 centre
  const Y = (a, t) => lerp(edgeY(a), crown, prof(t));
  const Pt = (a, t) => { const r = oct(a + Math.PI / 8) * (1 - t); return [Math.cos(a) * r, Y(a, t), Math.sin(a) * r]; };
  // NOTE oct(a+pi/8): flats face the cardinal directions
  g.m('well_vault');
  const NA = 64;
  g.surf(NA, 8, (u, v) => Pt(u * TAU, v * 0.86), { facing: [0, -1, 0], wrap: true, uv: (u, v, p) => [p[0], p[2]], ao: (u, v) => 0.7 + 0.3 * v });
  // corner squinches: from the diagonal octagon edge down to the corner
  for (let k = 0; k < 4; k++) {
    const a = Math.PI / 4 + (k * Math.PI) / 2, cx = Math.sign(Math.cos(a)) * HALF, cz = Math.sign(Math.sin(a)) * HALF;
    // keep headroom over the topmost landing
    const top = well.model.levels[16], used = well.onGallery(top, [cx * 0.9, cz * 0.9]);
    const foot = [cx * 0.95, used ? top.y + 2.7 : VAULT.spring, cz * 0.95];
    const F = (u, t) => { const e = Pt(a + (u - 0.5) * (Math.PI / 4), 0), b = Math.sin(t * Math.PI) * 0.4; return [lerp(foot[0], e[0], t) - Math.sign(cx) * b, lerp(foot[1], e[1], Math.sin(t * Math.PI / 2)), lerp(foot[2], e[2], t) - Math.sign(cz) * b]; };
    g.m('well_vault');
    g.surf(8, 6, F, { toward: [0, 90, 0], ao: (u, v) => 0.6 + 0.3 * v });
    g.m(MAT.trim);
    for (let i = 0; i <= 4; i++) g.rib(curve(6, (t) => { const p = F(i / 4, t); p[1] -= 0.02; return p; }), 0.3, 0.35);
    if (used) { g.cyl(foot[0], 95.5, foot[2], 0.5, 0.5, foot[1] - 95.5, 10, 0); g.lathe([[0.5, -0.6], [0.7, -0.3], [1.0, 0], [1.0, 0.15], [0, 0.15]], { x: foot[0], y: foot[1], z: foot[2], seg: 10 }); }
    else g.lathe([[0.2, -1.6], [0.5, -1.2], [0.6, -0.8], [1.0, -0.3], [1.1, 0.1], [0, 0.1]], { x: foot[0], y: foot[1], z: foot[2], seg: 10 });
  }
  // fill between wall top and vault edge on cardinal sides is covered by the walls themselves (walls reach 102)
  g.m(MAT.trim);
  const rib = (a0, t0, a1, t1, w = 0.4) => g.rib(curve(8, (t) => { const p = Pt(lerp(a0, a1, t), lerp(t0, t1, t)); p[1] += 0.03; return p; }), w, w * 1.1);
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * TAU + Math.PI / 8 * 0 + Math.PI / 8;
    rib(a, 0, a, 0.86, i % 2 ? 0.3 : 0.5);
    rib(a, 0.3, a + TAU / 32, 0.55, 0.24); rib(a, 0.3, a - TAU / 32, 0.55, 0.24);
  }
  for (const t of [0.3, 0.55, 0.86]) g.rib(curve(64, (u) => { const p = Pt(u * TAU, t); p[1] += 0.03; return p; }), 0.3, 0.32);
  // wall ribs along the octagon edge
  g.rib(curve(64, (u) => { const p = Pt(u * TAU, 0.004); return p; }), 0.5, 0.5);
  // lantern oculus
  const r0 = apo * 0.14, yo = Y(0, 0.86);
  g.m('stained').c(0.8).disc(0, crown, 0, r0 * 1.25, 24, -1); g.c(1);
  g.m(MAT.trim);
  for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU + Math.PI / 8; g.rib([[Math.cos(a) * 0.8, crown - 0.05, Math.sin(a) * 0.8], [Math.cos(a) * r0 * 1.2, yo, Math.sin(a) * r0 * 1.2]], 0.22, 0.25); }
  g.m('gold').c(0.7);
  g.lathe([[0, -2.2], [0.25, -1.7], [0.18, -1.3], [0.6, -0.8], [0.9, -0.2], [1.0, 0.3]], { y: crown - 0.1, seg: 12, rmod: (t) => 1 + 0.12 * Math.cos(t * TAU * 6) });
  g.c(1);
  for (let i = 0; i < 8; i++) { const p = Pt((i / 8) * TAU + Math.PI / 8, 0.55); g.m(i % 2 ? MAT.trim : 'gold'); g.lathe([[0, -0.7], [0.25, -0.45], [0.4, -0.1], [0.4, 0.1]], { x: p[0], y: p[1] - 0.2, z: p[2], seg: 8 }); }
  return { Y: (x, z) => { const a = Math.atan2(z, x), r = Math.hypot(x, z); return Y(a, clamp(1 - r / oct(a + Math.PI / 8), 0, 1)); }, yo };
}

// ------------------------------------------------------------------ galleries
const FASCIA = [[0, 0], [0.1, -0.04], [0.12, -0.14], [0.04, -0.2], [0.04, -0.42], [-0.06, -0.55], [-0.2, -0.62], [-0.3, -0.75]];
const FASCIA_LO = [[0.05, 0], [0.05, -0.45], [-0.3, -0.75]];

export function buildLevel(g, well, Lv) {
  const y = Lv.y, lod = g.lod, TH = 0.6;
  // walking surface and soffit
  for (const p of Lv.pieces) {
    const b = G.bounds(p), W = b[2] - b[0], D = b[3] - b[1];
    if (!lod && p.length === 4 && Math.abs(G.area(p) - W * D) < 0.01) {
      const nu = Math.max(1, Math.round(W / 3)), nv = Math.max(1, Math.round(D / 3)), fn = (yy) => (u, v) => [b[0] + W * u, yy, b[1] + D * v];
      g.m(MAT.floor); g.surf(nu, nv, fn(y), { facing: [0, 1, 0], uv: (u, v, q) => [q[0], q[2]] });
      g.m(MAT.soffit).ao(0.8); g.surf(nu, nv, fn(y - TH), { facing: [0, -1, 0], uv: (u, v, q) => [q[0], q[2]] }); g.ao(1);
      continue;
    }
    g.m(MAT.floor); g.hfill(p, y, true);
    g.m(MAT.soffit).ao(0.8); g.hfill(p, y - TH, false); g.ao(1);
  }
  // fascia on every exposed edge
  const segs = (Lv.edges ||= G.boundary(Lv.pieces).filter((s) => Math.abs((s.a[0] + s.b[0]) / 2) < HALF - 0.05 && Math.abs((s.a[1] + s.b[1]) / 2) < HALF - 0.05));
  g.m(MAT.trim);
  for (const s of segs) {
    const st = segSt([s.a[0], y, s.a[1]], [s.b[0], y, s.b[1]]);
    // outward = -n ; r of station
    const sg = st[0].rx * -s.n[0] + st[0].rz * -s.n[1] > 0 ? 1 : -1;
    loft(g, st, (lod ? FASCIA_LO : FASCIA).map(([a, b]) => [a * sg, b]), { ctr: [-sg, -0.2] });
  }
  // ribs and corbels under the gallery
  for (const p of Lv.gallery) {
    const b = G.bounds(p), alongX = b[2] - b[0] > b[3] - b[1];
    const a0 = alongX ? b[0] : b[1], a1 = alongX ? b[2] : b[3], c0 = alongX ? b[1] : b[0], c1 = alongX ? b[3] : b[2];
    const wallC = Math.abs(c0) > Math.abs(c1) ? c0 : c1, inC = wallC === c0 ? c1 : c0, dir = Math.sign(inC - wallC);
    const Q = (a, c, yy) => (alongX ? [a, yy, c] : [c, yy, a]);
    const lo = Math.max(a0, -E), hi = Math.min(a1, E);
    if (hi - lo < 1) continue;
    const n = Math.max(1, Math.round((hi - lo) / ((2 * E) / 12)));
    g.m('well_rib');
    for (let i = 0; i <= n; i++) {
      const a = lerp(lo, hi, i / n);
      g.m('well_rib');
      const A = Q(a, wallC, y - TH), B = Q(a, inC - dir * 0.25, y - TH);
      const st = segSt(A, B);
      loft(g, st, [[-0.14, 0.02], [-0.1, -0.2], [0.1, -0.2], [0.14, 0.02]], { ctr: [0, 0] });
      if (i % 2 === 0 && !lod) {
        // bracket: shallow near the wall (portraits), deepening toward the edge only where supported is impossible,
        // so use a long shallow haunch
        const side = alongX ? (wallC < 0 ? 0 : 2) : wallC > 0 ? 1 : 3, wp = Q(a, wallC, 0), u = sideU(side, wp[0], wp[2]);
        const deep = !well.slotHit(side, u - 0.4, u + 0.4, y - 2.6, y - 0.6) && !well.holeHit(side, u - 0.8, u + 0.8, y - 2.4, y - 0.6);
        const dep = deep ? 1.9 : 0.36, reach = deep ? 2.2 : 1.6;
        const pr = [[0, -dep], [0.25, -dep * 0.92], [reach * 0.45, -dep * 0.5], [reach * 0.75, -dep * 0.22], [reach, -0.12], [reach, 0], [0, 0]];
        // prism in local XY extruded along z; map local x -> dir*c
        const o = Q(a, wallC, y - TH);
        const yaw = alongX ? (dir > 0 ? -Math.PI / 2 : Math.PI / 2) : dir > 0 ? 0 : Math.PI;
        g.in(o[0], o[1], o[2], yaw, () => g.prism(pr, -0.16, 0.16));
      }
    }
  }
  // brackets under docks
  for (const d of Lv.docks) {
    if (!d.own?.length) continue;
    g.m('well_rib');
    if (d.mode === 'p') {
      const dep = well.model.clear(d.c[0], d.c[1], 1.2, y - 3.2, y - 1.0) ? 2.4 : 0.5;
      g.lathe([[0, -dep], [0.3, -dep * 0.85], [0.5, -dep * 0.6], [d.R * 0.6, -dep * 0.35], [d.R * 0.95, -0.1], [d.R, 0.05]], { x: d.c[0], y: y - TH, z: d.c[1], seg: 16, rmod: lod ? undefined : (t) => 1 + 0.06 * Math.cos(t * TAU * 8) });
      g.m('bronze').c(0.8); g.lathe([[d.R * 0.55, 0.008], [d.R * 0.5, 0.008]], { x: d.c[0], y, z: d.c[1], seg: 20 }); g.disc(d.c[0], y + 0.008, d.c[1], 0.35, 12); g.c(1);
      continue;
    }
    const a = d.path[d.path.length - 2], len = M.toSq(a, d.dir);
    if (len < 1.2) continue;
    const b = [a[0] + d.dir[0] * (len + 0.6), a[1] + d.dir[1] * (len + 0.6)];
    const s = [d.dir[1], -d.dir[0]];
    const overDoor = well.doors.some((q) => Math.abs(q.y + 6 - y) < 0.5 && Math.hypot(q.x - b[0], q.z - b[1]) < 3 + q.w / 2 + 1.5);
    const room = overDoor ? 0.1 : Math.min(1.1, d.depthMax ?? (d.depthMax = clearBelow(well, d)));
    for (const o of [-0.8, 0.8]) {
      const A = [a[0] + s[0] * o, a[1] + s[1] * o], L = len + 0.5;
      if (!G.piecesInside(Lv.pieces, A[0], A[1])) continue;
      const yaw = Math.atan2(-d.dir[1], d.dir[0]);
      // cantilever that swells toward the gallery and tucks back under it
      const pr = [[0, 0], [0, -0.12]];
      for (let i = 1; i <= 5; i++) { const t = i / 5; pr.push([L * 0.85 * t, -0.12 - room * (1 - Math.sqrt(1 - t * t * 0.96))]); }
      pr.push([L + 0.9, -0.1], [L + 0.9, 0]);
      g.in(A[0], y - TH + 0.02, A[1], yaw, () => g.prism(pr, -0.15, 0.15));
    }
    void b;
  }
  // balustrades
  const style = Lv.l % 4 === 3 ? 1 : 0;
  // static flights bring their own newels to the junction
  const posts = [];
  for (const d of Lv.docks) if (!d.moving && d.mode !== 'p') { const { p, o, hw } = d.mouth; for (const s of [-1, 1]) posts.push([p[0] + o[1] * s * hw, p[1] - o[0] * s * hw]); }
  for (const ch of Lv.chains) {
    const pts = insetChain(ch, 0.14);
    // merge nearly straight runs handled by flatRail; curved runs (turntables) get a simpler treatment
    let run = [pts[0]];
    const flushRun = () => { if (run.length > 1) curvedRail(g, run, y, style); run = []; };
    for (let i = 1; i < pts.length; i++) {
      const L = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
      if (L < 1.0) { if (!run.length) run.push(pts[i - 1]); run.push(pts[i]); continue; }
      flushRun();
      flatRail(g, [pts[i - 1], pts[i]], y, { style, h: 1.05 });
      const n = Math.floor(L / 4.2);
      for (let k = 1; k < n + (L % 4.2 > 2 ? 1 : 0); k++) { const t = k / (n + (L % 4.2 > 2 ? 1 : 0)); if (t >= 1) break; newelLite(g, lerp(pts[i - 1][0], pts[i][0], t), y, lerp(pts[i - 1][1], pts[i][1], t), Math.atan2(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])); }
      run = [];
    }
    flushRun();
    for (let i = 0; i < pts.length; i++) {
      const end = i === 0 || i === pts.length - 1;
      if (!end) { const a = pts[i - 1], b = pts[i], c = pts[i + 1]; const u = [b[0] - a[0], b[1] - a[1]], v = [c[0] - b[0], c[1] - b[1]]; const cs = (u[0] * v[0] + u[1] * v[1]) / (Math.hypot(...u) * Math.hypot(...v) || 1); if (cs > 0.8) continue; }
      if (Math.max(Math.abs(pts[i][0]), Math.abs(pts[i][1])) > HALF - 0.3) continue;
      if (end) { if (!posts.some((q) => Math.hypot(q[0] - pts[i][0], q[1] - pts[i][1]) < 0.7)) newelLite(g, pts[i][0], y, pts[i][1], 0, 1.15); } else newelLite(g, pts[i][0], y, pts[i][1], 0);
    }
  }
}
function clearBelow(well, d) {
  const a = d.path[d.path.length - 2];
  for (const dep of [1.8, 1.2, 0.7]) {
    const len = M.toSq(a, d.dir), m = [a[0] + d.dir[0] * len * 0.6, a[1] + d.dir[1] * len * 0.6];
    const g = M.group([M.flatSlice(G.circlePoly(m[0], m[1], 1.0, 8), d.y - 0.6 - dep, 0, dep)]);
    if (!well.model.flights.some((f) => M.clash(g, f.swept || f.poses[0].occ))) return dep;
  }
  return 0.2;
}
function newelLite(g, x, y, z, yaw, h = 1.2) {
  if (g.lod) { g.m(MAT.trim); g.bx(x - 0.17, y, z - 0.17, x + 0.17, y + h, z + 0.17, 'y'); return; }
  newel(g, x, y, z, yaw, { w: 0.32, h, cap: 'pin', ph: 0.45 });
}
function insetChain(ch, k) {
  const { pts, ns } = ch;
  return pts.map((p, i) => {
    const a = ns[Math.max(0, i - 1)], b = ns[Math.min(ns.length - 1, i)];
    let nx = a[0] + b[0], nz = a[1] + b[1]; const l = Math.hypot(nx, nz) || 1; nx /= l; nz /= l;
    const m = k / Math.max(0.5, nx * a[0] + nz * a[1]);
    return [p[0] + nx * m, p[1] + nz * m];
  });
}
function curvedRail(g, pts, y, style) {
  const st = []; let s = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    if (i) s += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    st.push({ x: pts[i][0], y, z: pts[i][1], rx: (b[1] - a[1]) / l, rz: -(b[0] - a[0]) / l, s, slope: 0 });
  }
  g.m(MAT.trim);
  loft(g, st, [[-0.12, 0.9], [0.12, 0.9], [0.12, 1.05], [-0.12, 1.05]], { closed: true, caps: true });
  loft(g, st, [[-0.11, 0], [-0.11, 0.15], [0.11, 0.15], [0.11, 0]], { ctr: [0, 0.07] });
  for (let i = 0; i < st.length; i++) post(g, st[i], y + 0.15, y + 0.9, 0.05, 0.06);
}

// ------------------------------------------------------------------ arcades
export function buildArcades(g, well, l) {
  const D = well.decor, spring = 3.1, top = 6 - 0.6;
  for (const p of D.piers) if (p.l === l) pier(g, p.p[0], p.y, p.p[1], l === 0 ? 0.28 : 0.24, spring);
  for (const A of D.arcades) {
    if (A.l !== l) continue;
    const m = edgeP(A.k, (A.u0 + A.u1) / 2, A.v), w = A.u1 - A.u0;
    g.in(m[0], A.y, m[1], (-A.k * Math.PI) / 2, () => {
      g.m('well_body');
      const ow = w - 0.6, rise = top - spring - (A.wide ? 0.3 : 0.35);
      const pts = archBay(g, -ow / 2, ow / 2, spring, rise, top, 0.4, A.wide ? { shape: 'tudor', n: g.lod ? 6 : 10 } : { shape: 0.8 });
      for (const s of [-1, 1]) g.bx(s > 0 ? ow / 2 : -w / 2, spring, -0.2, s > 0 ? w / 2 : -ow / 2, top, 0.2, 'Y');
      g.m(MAT.trim);
      archRing(g, pts, 0.4, 0.24, 0.07);
      if (!g.lod) {
        // cusped inner order
        const inner = offset2(pts, -0.16);
        g.sweep(inner.map((p) => [p[0], p[1], 0]), [[-0.08, 0], [0, -0.1], [0.08, 0], [0, 0.14]], { side: [0, 0, 1], closed: true });
      }
    });
  }
}
