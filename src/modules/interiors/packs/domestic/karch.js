// Plan and masonry of the kitchens. Tables sit exactly beneath those of the Great Hall.
import { MAT, PI, TAU, clamp, lerp, curve, rev, tmpl, put } from './common.js';

export const X0 = -14.8, X1 = 14.4, Z0 = -39.8, Z1 = 43.8, H = 7.9;
export const TABLES = [{ x: -9, house: 'gryffindor' }, { x: -3, house: 'hufflepuff' }, { x: 3, house: 'ravenclaw' }, { x: 9, house: 'slytherin' }];
export const TZ0 = -32.8, TZ1 = 25.2, TW = 1.5, TH = 0.84;
export const HIGH = { z: 38.6, hw: 8.6, d: 1.5 };
export const DOOR = { x: 14.4, z: 25 }, SECRET = { x: -11, z: 43.8 };

export const XS = [X0, -6, 6, X1];
export const ZS = [Z0, -31.4, -23.0, -14.6, -6.2, 2.2, 10.6, 19.6, 30.4, 36.4, Z1];
export const YS = 4.5, RISE = 3.3;
export const PIERS = [];
for (const x of [-6, 6]) for (let j = 1; j < ZS.length - 1; j++) PIERS.push([x, ZS[j]]);

// elliptical-segmental profile: t -1..1 -> 0..1
const prof = (t) => { const a = Math.min(1, Math.abs(t)); return Math.pow(Math.max(0, 1 - Math.pow(a, 2.3)), 0.62); };
const find = (a, v) => { let i = 0; while (i < a.length - 2 && v > a[i + 1]) i++; return i; };
const DOME = 0.12;
const riseOf = (i) => (i === 1 ? RISE : RISE - 0.25);
// transverse arches (running along X at a z line) follow the profile of bay column i
const edgeX = (i, u) => YS + (riseOf(i) - DOME) * prof(u);
// longitudinal arches (running along Z) share one height
const LR = RISE - 0.25 - DOME;
const edgeZ = (v) => YS + LR * prof(v);
function bayH(i, u, v) {
  const a = (riseOf(i) - DOME) * prof(u), b = LR * prof(v);
  return YS + Math.max(a, b) + DOME * (1 - Math.abs(u)) * (1 - Math.abs(v));
}
export function ceilAt(x, z) {
  const i = find(XS, x), j = find(ZS, z);
  return bayH(i, clamp(((x - XS[i]) / (XS[i + 1] - XS[i])) * 2 - 1, -1, 1), clamp(((z - ZS[j]) / (ZS[j + 1] - ZS[j])) * 2 - 1, -1, 1));
}
/** Height of the vault where it meets the long walls. */
export const sideTop = (z) => { const j = find(ZS, z); return edgeZ(((z - ZS[j]) / (ZS[j + 1] - ZS[j])) * 2 - 1); };
export const endTop = (x) => { const i = find(XS, x); return edgeX(i, ((x - XS[i]) / (XS[i + 1] - XS[i])) * 2 - 1); };
export const archUnder = (x) => endTop(x) - 0.5; // underside of a transverse arch

const ARCH = [[-0.5, 0], [-0.5, 0.55], [-0.32, 0.6], [-0.26, 1], [0.26, 1], [0.32, 0.6], [0.5, 0.55], [0.5, 0]];
const RIB = [[-0.5, 0], [-0.3, 0.8], [0, 1], [0.3, 0.8], [0.5, 0]];
const warp = (s) => { const t = s * 2 - 1; return Math.sign(t) * (1 - Math.pow(1 - Math.abs(t), 1.35)); };

function vaultBay(g, i, hx, hz) {
  const n = i === 1 ? 5 : 4;
  g.m(MAT.vault);
  for (let q = 0; q < 4; q++) {
    const map = (a, b) => (q === 0 ? [a, -b] : q === 1 ? [b, a] : q === 2 ? [-a, b] : [-b, -a]);
    g.surf(n * 2, n, (s, t) => { const b = Math.max(1 - Math.pow(1 - t, 1.3), 0.002), a = warp(s) * b; const [u, v] = map(a, b); return [u * hx, bayH(i, u, v), v * hz]; },
      { facing: [0, -1, 0], uv: (s, t, p) => (q % 2 ? [p[2], Math.abs(p[0]) + (p[1] - YS) * 0.7] : [p[0], Math.abs(p[2]) + (p[1] - YS) * 0.7]),
        ao: (s, t) => 0.5 + 0.5 * Math.min(1, (1 - Math.abs(s * 2 - 1) * t) * 1.6),
        onVertex: (gg, s, t) => { const k = 0.95 - 0.35 * (1 - t); gg.color(k, k * 0.95, k * 0.9); } });
  }
  g.c(0.8).m(MAT.trim);
  const m = 8, path = (u0, v0, u1, v1, k = m) => curve(k, (t) => { const w = (warp(t) + 1) / 2, u = lerp(u0, u1, w), v = lerp(v0, v1, w); return [u * hx, bayH(i, u, v) + 0.04, v * hz]; });
  g.rib(path(-0.995, -0.995, 0.995, 0.995), 0.26, 0.26, RIB); g.rib(path(-0.995, 0.995, 0.995, -0.995), 0.26, 0.26, RIB);
  if (i === 1) {
    g.rib(path(-1, 0, 1, 0, 4), 0.2, 0.2, RIB); g.rib(path(0, -1, 0, 1, 4), 0.2, 0.2, RIB);
    for (const su of [-1, 1]) for (const sv of [-1, 1]) { g.rib(path(su * 0.99, sv * 0.99, su * 0.5, 0, 4), 0.18, 0.18, RIB); g.rib(path(su * 0.99, sv * 0.99, 0, sv * 0.5, 4), 0.18, 0.18, RIB); }
  }
  const y = bayH(i, 0, 0) - 0.18, s = i === 1 ? 1.3 : 0.9;
  g.in(0, y, 0, 0, () => rev(g, [[0, -0.32], [0.12, -0.28], [0.2, -0.15], [0.36, -0.06], [0.4, 0.05], [0.3, 0.4]], { seg: 12, mod: (a, t) => 1 + (t > 0.3 && t < 0.9 ? 0.14 * Math.cos(a * 6) : 0) }), s);
  if (i === 1) for (const [u, v] of [[0.5, 0], [-0.5, 0], [0, 0.5], [0, -0.5]]) rev(g, [[0, -0.2], [0.14, -0.12], [0.2, 0], [0.15, 0.2]], { x: u * hx, y: bayH(i, u, v) - 0.14, z: v * hz, seg: 8 });
}

function pierG(g) {
  const r = 0.4, capH = 0.7, top = YS - capH;
  const oct = (rr) => Array.from({ length: 8 }, (_, i) => { const a = (i / 8) * TAU + PI / 8; return [Math.cos(a) * rr, Math.sin(a) * rr]; });
  g.m(MAT.trim).c(0.8); g.slab(oct(r * 1.5), 0, 0.32, { bevel: 0.03 }); g.c(0.95).slab(oct(r * 1.36), 0.32, 0.44, { bevel: 0.03 }); g.c(1);
  rev(g, [[r * 1.3, 0.44], [r * 1.32, 0.5], [r * 1.14, 0.6], [r * 1.02, 0.74]], { seg: 12 });
  const n = 4;
  for (let i = 0; i < n; i++) { const a = lerp(0.74, top, i / n), b = lerp(0.74, top, (i + 1) / n); g.jit(0.14); g.uvOff = [i * 0.37, i * 0.71]; rev(g, [[r * 0.98, a], [r, a + 0.03], [r, b]], { seg: 12, keep: true }); }
  g.uvOff = [0, 0]; g.c(1);
  for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU, sr = 0.12; rev(g, [[sr * 1.5, 0.44], [sr * 1.5, 0.58], [sr, 0.74], [sr, top], [sr * 1.25, top + 0.07], [sr * 1.05, top + 0.13], [sr * 1.6, top + capH * 0.7]], { x: Math.cos(a) * r, z: Math.sin(a) * r, seg: 7, keep: true }); }
  rev(g, [[r, top], [r * 1.1, top + 0.04], [r * 1.1, top + 0.1], [r * 1.02, top + 0.14], [r * 1.1, top + capH * 0.4], [r * 1.35, top + capH * 0.62], [r * 1.5, top + capH * 0.72]], { seg: 12, ao: (t) => (t > 0.4 && t < 0.7 ? 0.75 : 1) });
  for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU + PI / 8; g.in(Math.cos(a) * r * 1.05, top + 0.14, Math.sin(a) * r * 1.05, -a + PI / 2, () => g.tube([[0, 0, 0], [0, 0.16, 0.04], [0, 0.28, 0.1], [0, 0.26, 0.16], [0, 0.2, 0.15]], (t) => 0.03 + 0.03 * Math.sin(t * 2.6), { seg: 3 })); }
  g.slab(oct(r * 1.75), top + capH * 0.7, YS - 0.08, { bottom: true }); g.slab(oct(r * 1.85), YS - 0.1, YS + 0.12, { bottom: true });
  // iron collar for hooks
  g.m(MAT.iron); rev(g, [[r + 0.13, 2.62], [r + 0.13, 2.7]], { seg: 12 }); rev(g, [[r * 0.98, 2.62], [r + 0.13, 2.62]], { seg: 12 });
}

/** Engaged respond, wall at z=0. */
export function respondG(g, w = 0.8, d = 0.4, h = YS, mat = MAT.trim) {
  g.m(mat).c(0.85);
  g.bmm(-w / 2 - 0.1, 0, 0, w / 2 + 0.1, 0.4, d + 0.1, 0.03, { skip: 'y' }); g.bmm(-w / 2 - 0.05, 0.4, 0, w / 2 + 0.05, 0.54, d + 0.05, 0.03, { skip: 'y' }); g.c(1);
  const capH = 0.6, n = Math.max(2, Math.round((h - capH - 0.54) / 0.85));
  for (let i = 0; i < n; i++) { const a = lerp(0.54, h - capH, i / n), b = lerp(0.54, h - capH, (i + 1) / n); g.jit(0.15); g.bmm(-w / 2, a, -0.02, w / 2, b - 0.006, d, 0.035, { skip: 'y' }); }
  g.c(1);
  const sr = Math.min(0.16, w * 0.22);
  g.lathe([[sr * 1.4, 0.54], [sr * 1.4, 0.64], [sr, 0.74], [sr, h - capH], [sr * 1.25, h - capH + 0.05], [sr * 1.5, h - capH * 0.3]], { z: d, seg: 6, arc: PI, phase: PI });
  g.bmm(-w / 2 - 0.05, h - capH, 0, w / 2 + 0.05, h - capH + 0.12, d + 0.06, 0.02);
  g.mouldPath([[-w / 2, 0], [-w / 2, d], [w / 2, d], [w / 2, 0]], h - capH + 0.12, 'cavetto', 0.16, capH - 0.26);
  g.bx(-w / 2, h - capH + 0.1, 0, w / 2, h - 0.1, d, 'yYz');
  g.bmm(-w / 2 - 0.2, h - 0.15, 0, w / 2 + 0.2, h + 0.1, d + 0.22, 0.03);
}

export function buildArch(R) {
  for (const [x, z] of PIERS) R.post(x, z, 0.55, YS, { force: true, walk: false });
  for (let j = 1; j < ZS.length - 1; j++) for (const [x, s] of [[X0, 1], [X1, -1]]) R.solid(x + s * 0.22, ZS[j], 0.44, 0.9, 3, 0, { shadow: false });
  R.geo((g) => {
    const pier = tmpl('kpier', pierG), resp = tmpl('kresp', (q) => respondG(q));
    for (const [x, z] of PIERS) put(g, pier, x, 0, z);
    for (let j = 1; j < ZS.length - 1; j++) { put(g, resp, X0, 0, ZS[j], PI / 2); put(g, resp, X1, 0, ZS[j], -PI / 2); }
    for (const x of [-6, 6]) { put(g, resp, x, 0, Z0, 0); put(g, resp, x, 0, Z1, PI); }

    for (let i = 0; i < XS.length - 1; i++) for (let j = 0; j < ZS.length - 1; j++) {
      const hx = (XS[i + 1] - XS[i]) / 2, hz = (ZS[j + 1] - ZS[j]) / 2, cx = XS[i] + hx, cz = ZS[j] + hz;
      const key = `kv${i === 1 ? 1 : 0}_${hx.toFixed(2)}_${hz.toFixed(2)}`;
      put(g, tmpl(key, (q) => vaultBay(q, i, hx, hz)), cx, 0, cz);
      g.m(MAT.trim);
      const k = i === 1 ? 16 : 12;
      if (j > 0) put(g, tmpl(`kt${hx.toFixed(2)}${i === 1}`, (q) => { q.m(MAT.trim); q.rib(curve(k, (t) => { const u = warp(t) * 0.998; return [u * hx, edgeX(i, u) + 0.06, 0]; }), 0.8, 0.55, ARCH); }), cx, 0, ZS[j]);
      if (i > 0) put(g, tmpl(`kl${hz.toFixed(2)}`, (q) => { q.m(MAT.trim); q.rib(curve(12, (t) => { const v = warp(t) * 0.998; return [0, edgeZ(v) + 0.06, v * hz]; }), 0.8, 0.55, ARCH); }), XS[i], 0, cz);
      // wall ribs
      const wr = (fn) => g.rib(curve(10, (t) => fn(warp(t) * 0.998)), 0.4, 0.28, 'beam');
      if (i === 0) wr((v) => [X0 + 0.1, edgeZ(v) + 0.05, cz + v * hz]);
      if (i === 2) wr((v) => [X1 - 0.1, edgeZ(v) + 0.05, cz + v * hz]);
      if (j === 0) wr((u) => [cx + u * hx, edgeX(i, u) + 0.05, Z0 + 0.1]);
      if (j === ZS.length - 2) wr((u) => [cx + u * hx, edgeX(i, u) + 0.05, Z1 - 0.1]);
    }
    // corner responds
    g.m(MAT.trim);
    for (const [x, z, sx, sz] of [[X0, Z0, 1, 1], [X1, Z0, -1, 1], [X0, Z1, 1, -1], [X1, Z1, -1, -1]]) {
      const B = (e, y0, y1) => g.bmm(Math.min(x, x + sx * e), y0, Math.min(z, z + sz * e), Math.max(x, x + sx * e), y1, Math.max(z, z + sz * e), 0.03, { skip: 'y' });
      B(0.55, 0, 0.5); B(0.45, 0.5, YS - 0.5); B(0.55, YS - 0.5, YS - 0.15); B(0.65, YS - 0.15, YS + 0.1);
    }
    floorInlay(g);
  });
  for (const x of [-6, 6]) { R.solid(x, Z0 + 0.22, 0.9, 0.44, 3, 0, { shadow: false }); R.solid(x, Z1 - 0.22, 0.9, 0.44, 3, 0, { shadow: false }); }
}

function floorInlay(g) {
  // brick-paved borders along the cooking walls and a darker runner down the nave
  const strip = (x0, z0, x1, z1, mat, y = 0.006) => { g.m(mat); g.hrect(x0, z0, x1, z1, y); };
  const kerb = (x0, z0, x1, z1) => { g.m(MAT.trim).c(0.5); g.hrect(x0, z0, x1, z1, 0.009); g.c(1); };
  strip(X0, Z0, X0 + 2.6, Z1, MAT.paver); strip(X1 - 2.6, Z0, X1, Z1, MAT.paver);
  strip(X0 + 2.6, Z0, X1 - 2.6, Z0 + 4.6, MAT.paver);
  kerb(X0 + 2.6, Z0 + 4.6, X0 + 2.9, Z1); kerb(X1 - 2.9, Z0 + 4.6, X1 - 2.6, Z1); kerb(X0 + 2.6, Z0 + 4.6, X1 - 2.6, Z0 + 4.9);
  // runner
  strip(-1.3, Z0 + 4.9, 1.3, 34.5, MAT.floor2);
  kerb(-1.5, Z0 + 4.9, -1.3, 34.5); kerb(1.3, Z0 + 4.9, 1.5, 34.5);
  // cross bands at each pier line
  for (let j = 1; j < ZS.length - 1; j++) { const z = ZS[j]; if (z < Z0 + 5) continue; kerb(X0 + 2.9, z - 0.18, X1 - 2.9, z + 0.18); }
  // drains
  for (let j = 3; j < ZS.length - 4; j += 2) {
    const z = (ZS[j] + ZS[j + 1]) / 2;
    g.m(MAT.trim).c(0.4); g.bx(-0.5, 0, z - 0.5, 0.5, 0.02, z + 0.5, 'y'); g.c(1);
    g.m('void').hrect(-0.38, z - 0.38, 0.38, z + 0.38, 0.024);
    g.m(MAT.iron); for (let i = 1; i < 8; i++) { const x = -0.38 + i * 0.095; g.bx(x - 0.015, 0.02, z - 0.38, x + 0.015, 0.035, z + 0.38, 'y'); }
    g.bx(-0.38, 0.02, z - 0.02, 0.38, 0.033, z + 0.02, 'y');
  }
}
