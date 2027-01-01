// Slytherin common room: the great carved chimneypiece at the far end.
import { PROF, opening, archHead, offset2, outlineTop, bez, qbez, foil, lerp, saturate, smoothstep, PI, TAU, rng, noise2 } from '../kit.js';
import { cusps, pinnacle, capital, columnBase, corbel } from '../arch.js';
import { M, tube, serpent, serpentRelief, skull, rosette, volute, resample, cached } from './sly_geo.js';
import { WALLS, XW, FIRE_Z } from './sly_arch.js';

export const HEARTH = { w: 2.5, h: 1.5, rise: 0.62, D: 0.62, back: -0.6, HW: 2.25, top: 2.36, shelf: 2.5, hy: 0.1 };
const fireOut = (n = 10) => opening(HEARTH.w, HEARTH.h, 'tudor', HEARTH.rise, n).map(([x, y]) => [x, y + HEARTH.hy]);

/** Openings the shell must leave for the firebox. */
export function hearthCuts() {
  return {
    cuts: [{ wall: 'e', x: XW, z: FIRE_Z, hw: HEARTH.HW - 0.05, y1: 6 }],
    holes: [{ wall: 'e', x: XW, z: FIRE_Z, pts: fireOut(6).map(([x, y]) => [x, y <= HEARTH.hy + 1e-4 ? -0.01 : y]) }],
  };
}

/** Side-profile extrusion: pts in (z, y). */
const sideSlab = (k, cx, t, pts, bev = 0.015) => k.tf(cx, 0, 0, -PI / 2, () => k.slab(pts, -t / 2, t / 2, { back: true, bevel: bev }));

/** Carved acanthus-like leaf in relief, growing from (x,y) along angle a. */
function leaf(k, x, y, z, a, L, w, lift = 0.04, curl = 0) {
  const c = Math.cos(a), s = Math.sin(a);
  k.surf(4, 7, (u, v) => {
    const q = u * 2 - 1, bend = curl * v * v * L;
    const wd = w * Math.pow(Math.sin(Math.min(1, v * 0.96 + 0.04) * PI), 0.8) * (1 + 0.28 * Math.sin(v * 19));
    const along = v * L, across = q * wd + bend;
    const h = lift * (0.35 + 0.65 * Math.sin(v * PI * 0.85)) * (1 - Math.abs(q) * 0.85) + lift * 0.25 * Math.sin(v * 19) * Math.abs(q) + (v > 0.75 ? (v - 0.75) * lift * 2 : 0);
    return [x + c * along - s * across, y + s * along + c * across, z + h];
  }, { face: [0, 0, 1], uv: [w * 2, L], pen: (u, v) => { k.occ(0.55 + 0.45 * (1 - Math.abs(u * 2 - 1)) * (0.5 + 0.5 * v)); k.edge((1 - Math.abs(u * 2 - 1)) * 0.5); } });
}

/** Running scroll of vine and leaves between x0 and x1. */
function rinceau(k, x0, x1, y, z, h, n) {
  const L = x1 - x0, pts = [];
  for (let i = 0; i <= n * 10; i++) { const t = i / (n * 10); pts.push([x0 + L * t, y + Math.sin(t * n * PI) * h * 0.3, z + 0.02]); }
  tube(k, pts, h * 0.06, { seg: 5, up: [0, 0, 1], caps: true });
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n, s = i % 2 ? -1 : 1, x = x0 + L * t, r = Math.min(h * 0.3, (L / n) * 0.36);
    volute(k, x, y - s * h * 0.06, z + 0.025, r, s, { a0: s > 0 ? PI / 2 : -PI / 2, d: 0.35 });
    leaf(k, x - L / n * 0.45, y, z + 0.005, s * 0.75, h * 0.55, h * 0.13, 0.035, s * 0.2);
    leaf(k, x + L / n * 0.2, y + s * h * 0.25, z + 0.005, -s * 0.5, h * 0.4, h * 0.1, 0.03, -s * 0.2);
  }
}

function twistCol(k, x, y, z, r, h, turns = 2.5) {
  const n = Math.round(turns * 8), pr = [];
  for (let i = 0; i <= n; i++) pr.push([r * (1 - 0.08 * (i / n)), (h * i) / n]);
  k.lathe2(x, y, z, pr, { seg: 12, crease: 85, mod: (a, t) => 1 + 0.13 * Math.cos(a * 3 - t * turns * TAU), pen: (i, t, a, m) => { k.occ(0.6 + (m - 0.87) * 1.5); k.edge(saturate((m - 1.05) * 6)); } });
}

export function buildHearth(room) {
  const k = room.k, w = WALLS.e, u = w.u(XW, FIRE_Z);
  const { w: FW, h: FH, D, back, HW, top, shelf, hy } = HEARTH;
  const out = fireOut(10), hw = FW / 2, crown = hy + FH;
  const ceil = (x) => w.top(u + x);

  k.tf(XW, 0, FIRE_Z, w.yaw, () => {
    // ---------------- hearth slab
    k.m(M.marbleK);
    const hz = D + 0.95, hx = HW + 0.35;
    k.prism([[-hx, back], [hx, back], [hx, hz - 0.25], [hx - 0.25, hz], [-hx + 0.25, hz], [-hx, hz - 0.25]], 0, hy, { bevel: 0.025 });
    k.m(M.marble); k.rectXZ(-hx + 0.3, D + 0.3, hx - 0.3, hz - 0.16, hy + 0.002);
    k.m(M.silverD, 0.8);
    for (const zz of [D + 0.3, hz - 0.16]) k.rectXZ(-hx + 0.3, zz - 0.012, hx - 0.3, zz + 0.012, hy + 0.004);
    for (const xx of [-hx + 0.3, hx - 0.3]) k.rectXZ(xx - 0.012, D + 0.3, xx + 0.012, hz - 0.16, hy + 0.004);

    // ---------------- firebox
    const inner = out.map(([x, y]) => [x * 0.74, hy + (y - hy) * 0.92]);
    k.m(M.soot);
    const lip = out.map(([x, y]) => [x * 1.01, y + 0.01]);
    k.reveal(lip, D - 0.1, lip, D - 0.24, { aoA: 0.9, aoB: 0.8 });
    k.reveal(lip, D - 0.24, inner, back, { aoA: 0.8, aoB: 0.55 });
    k.occ(0.55); k.poly(inner, back); k.pen();
    k.m(M.soot, 0.8); k.rectXZ(-hw, back, hw, D + 0.02, hy + 0.003);
    // cast-iron fireback
    k.tf(0, hy + 0.02, back + 0.01, 0, () => {
      const fb = opening(1.5, 1.15, 'tudor', 0.4, 6);
      k.m(M.soot, 0.6); k.slab(fb, 0, 0.04, { bevel: 0.015 });
      k.m(M.soot, 1); k.archMould(offset2(fb, -0.1), PROF.roll(0.5), 0.04);
      k.tf(0, 0.62, 0.04, 0, () => serpentRelief(k, 0.75, { seg: 5, n: 44, scales: 0, eye: M.soot, fang: M.soot, tongue: false, open: 0.3 }));
      for (const s of [-1, 1]) rosette(k, s * 0.48, 0.6, 0.04, 0.1, { n: 6 });
    });
    // grate and fuel
    const fz = 0.02, gw = 1.5;
    k.m(M.iron, 0.7);
    for (const zz of [-0.2, 0.2]) k.rod([-gw / 2, hy + 0.16, fz + zz], [gw / 2, hy + 0.16, fz + zz], 0.02, 6);
    for (let i = 0; i <= 8; i++) {
      const x = lerp(-gw / 2, gw / 2, i / 8);
      tube(k, [[x, hy + 0.5, fz - 0.3], [x, hy + 0.3, fz - 0.27], [x, hy + 0.17, fz - 0.2], [x, hy + 0.15, fz], [x, hy + 0.17, fz + 0.2], [x, hy + 0.28, fz + 0.28], [x, hy + 0.36, fz + 0.3]], 0.014, { seg: 5, caps: 'end' });
    }
    k.rod([-gw / 2, hy + 0.3, fz + 0.285], [gw / 2, hy + 0.3, fz + 0.285], 0.016, 6);
    for (const s of [-1, 1]) for (const zz of [-0.18, 0.18]) k.rod([s * 0.6, hy, fz + zz], [s * 0.6, hy + 0.16, fz + zz], 0.02, 5);
    k.m('coal');
    k.surf(14, 6, (a, b) => { const q = Math.sin(a * PI) * Math.sin(b * PI); return [(a - 0.5) * 1.5, hy + 0.15 + q * 0.14 + noise2(a * 9, b * 5, 2) * 0.03 * q, fz + (b - 0.5) * 0.5]; }, { face: [0, 1, 0], uv: [1.5, 0.5], pen: (a, b) => k.dirt(0.1 + 0.9 * Math.sin(a * PI) * Math.sin(b * PI)) });
    k.surf(10, 5, (a, b) => { const q = Math.sin(a * PI) * Math.sin(b * PI); return [(a - 0.5) * 1.3, hy + 0.005 + q * 0.04, fz + (b - 0.5) * 0.5]; }, { face: [0, 1, 0], uv: [1.3, 0.5], pen: (a, b) => k.dirt(0.05 + 0.5 * Math.sin(a * PI) * Math.sin(b * PI)) });
    const R = rng('sly_logs');
    const logs = [[0, 0.33, 0.1, 0.08, 0.62], [0.03, 0.33, -0.12, -0.1, 0.6], [-0.15, 0.47, 0, 0.4, 0.5], [0.18, 0.46, 0.02, -0.45, 0.5], [0, 0.58, -0.04, 0.15, 0.42]];
    k.m('ember');
    logs.forEach(([lx, ly, lz, a, L], i) => {
      const c = Math.cos(a) * L, d = Math.sin(a) * L * 0.55, r = R.range(0.075, 0.1), tilt = i > 1 ? 0.08 : 0.01;
      const pts = [0, 0.25, 0.5, 0.75, 1].map((t) => [lx + lerp(-c, c, t), hy + ly + tilt * (t - 0.5) * (i % 2 ? 1 : -1) + Math.sin(t * 5 + i) * 0.012, fz + lz + lerp(-d, d, t)]);
      tube(k, pts, (t) => r * (1 - t * 0.2), { seg: 9, caps: true, mod: (t, an) => 1 + 0.08 * Math.sin(an * 3 + i + t * 4), pen: (t, an) => k.dirt(saturate(0.1 + 0.8 * Math.sin(t * PI) * (Math.sin(an) < 0.3 ? 1 : 0.4))) });
    });
    k.pen();
    // andirons: rearing serpents
    const andiron = cached('andiron', (q) => {
      q.m(M.iron);
      q.bar([0, 0.14, -0.55], [0, 0.14, 0], 0.05);
      for (const s of [-1, 1]) { tube(q, qbez([0, 0.2, 0], [s * 0.12, 0.18, 0.05], [s * 0.15, 0.03, 0.1], 6), (t) => 0.03 - t * 0.01, { seg: 6 }); q.ball(s * 0.15, 0.03, 0.1, 0.032, 0.9, 8); }
      q.lathe2(0, 0.14, 0, [[0.05, 0], [0.07, 0.05], [0.035, 0.1], [0.03, 0.3], [0.05, 0.34], [0.028, 0.38], [0.025, 0.5], [0.045, 0.54], [0.03, 0.57]], { seg: 10, crease: 60 });
      q.m(M.silverD, 0.7);
      const pts = []; for (let i = 0; i <= 30; i++) { const t = i / 30, a = t * TAU * 1.6, r = 0.05; pts.push([Math.cos(a) * r, 0.24 + t * 0.4, Math.sin(a) * r]); }
      const e = pts[30]; pts.push([e[0] * 0.5, 0.74, -0.02], [0, 0.8, 0.0], [0, 0.81, 0.05]);
      serpent(q, pts, 0.024, { raw: true, n: 50, seg: 6, dir: [0, -0.1, 1], headUp: [0, 1, 0], open: 0.6, head: 1.5 });
    });
    for (const s of [-1, 1]) k.put(andiron, s * 0.92, hy, D - 0.12, -s * 0.25);
    k.mark('fire', 0, hy + 0.28, fz, { w: 1.6, h: 1.1, d: 0.45, i: 0.75, light: 48, r: 12, off: 1.8, lc: [1.0, 0.5, 0.2] });

    // ---------------- surround body
    k.m(M.hearthD, 0.85);
    k.wall(-HW, 0, HW, top, [{ pts: out.map(([x, y]) => [x, y <= hy + 1e-4 ? -0.01 : y]) }], { z: D, step: 0.8, vstep: 0.8 });
    for (const s of [-1, 1]) k.rectZY(-0.05, 0, D, top, s * HW, s);

    // archivolt in three orders
    const arch = out;
    k.m(M.hearth, 0.92);
    const from = k.vcount;
    k.archMould(arch, [[0, -0.2], [0, 0.03], [0.03, 0.07], [0.07, 0.08], [0.1, 0.05], [0.11, 0.03], [0.2, 0.03], [0.21, 0.08], [0.25, 0.13], [0.3, 0.14], [0.34, 0.1], [0.35, 0.05], [0.38, 0.06], [0.4, 0]], D, { crease: 45 });
    // soot creeping over the inner order
    k.edit(from, (p, n, io) => { const l = room.L(p); const g = 1 - 0.45 * smoothstep(0.9, 1.7, l[1]) * (1 - smoothstep(0.2, 1.4, Math.abs(l[2] - FIRE_Z))); io.r *= g; io.g *= g; io.b *= g; });
    // ball flowers in the hollow
    const bf = resample(offset2(arch, 0.155), 34);
    k.m(M.hearth);
    bf.forEach((p, i) => { if (p[1] < 0.3 || Math.abs(p[0]) < 0.3) return; k.tf(p[0], p[1], D + 0.03, [PI / 2, 0, 0], () => k.lathe2(0, 0, 0, [[0.04, 0], [0.042, 0.02], [0.03, 0.045], [0, 0.055]], { seg: 8, crease: 80, mod: (a) => 1 + 0.2 * Math.cos(a * 4) })); });

    // keystone: a great carved skull gripped by serpents
    k.tf(0, crown + 0.02, D, 0, () => {
      k.m(M.hearth);
      k.slab([[-0.2, -0.06], [0.2, -0.06], [0.3, 0.5], [0, 0.6], [-0.3, 0.5]], 0, 0.2, { bevel: 0.03 });
      skull(k, 0, 0.0, 0.26, 2.3, [0.12, 0, 0], { mat: M.hearth, res: 34, dark: 0.12 });
      k.m(M.brew); for (const s of [-1, 1]) k.ball(s * 0.062, 0.215, 0.26 + 0.13, 0.014, 1, 6);
    });

    // spandrels: recessed marble with silver serpents coiling outward
    for (const s of [-1, 1]) {
      const sp = offset2(arch, 0.43).filter((p) => p[0] * s > 0.3 && p[1] > 1.0);
      const X = s * 1.62, Y = 1.98;
      const edge = (s > 0 ? sp : sp.slice().reverse()).filter((p) => Math.abs(p[0]) < 1.6 && p[1] < Y - 0.05);
      if (edge.length > 2) {
        const poly = [[edge[0][0], Y], [X, Y], [X, edge[edge.length - 1][1]], ...edge.slice().reverse()];
        k.m(M.marble, 0.9); k.occ(0.8); k.poly(poly, D + 0.006); k.pen();
        k.m(M.hearth, 0.9); k.tbar(poly, 0.05, 0.05, D, { loop: true });
      }
      k.m(M.silver);
      rosette(k, s * 1.45, 1.83, D + 0.01, 0.1, { n: 8, d: 0.04 });
      k.m(M.gem); k.ell(s * 1.45, 1.83, D + 0.065, 0.025, 0.025, 0.015, 8);
      k.m(M.silverD);
      leaf(k, s * 1.36, 1.88, D + 0.01, s > 0 ? PI + 0.12 : -0.12, 0.3, 0.05, 0.025, s * 0.1);
      leaf(k, s * 1.5, 1.74, D + 0.01, -PI / 2 + s * 0.15, 0.26, 0.045, 0.025, -s * 0.1);
    }

    // ---------------- flanking piers
    for (const s of [-1, 1]) {
      const x = s * 1.97;
      k.m(M.hearth, 0.9);
      // plinth
      k.blk(x, hy, D + 0.14, 0.62, 0.36, 0.4, 0.03);
      k.rb(x, hy + 0.39, D + 0.13, 0.56, 0.07, 0.36, 0.02);
      k.m(M.hearthD); k.rb(x, hy + 0.18, D + 0.345, 0.46, 0.24, 0.02, 0.008);
      k.m(M.hearth); rinceau(k, x - 0.2, x + 0.2, hy + 0.18, D + 0.35, 0.18, 2);
      // pilaster backing
      k.m(M.hearthD, 0.8); k.bx(x, 1.25, D + 0.03, 0.5, 1.5, 0.06, 'zyY');
      k.m(M.hearthC, 0.8); k.rectXY(x - 0.2, 0.6, x + 0.2, 1.95, D + 0.065);
      // paired colonnettes and a central twisted shaft
      k.m(M.hearth);
      columnBase(k, x, hy + 0.42, D + 0.17, 0.1, { h: 0.14, seg: 14 });
      k.m(M.marble); twistCol(k, x, hy + 0.55, D + 0.17, 0.1, 0.95);
      k.m(M.hearth); capital(k, x, hy + 1.5, D + 0.17, 0.095, 0.26, { seg: 14, leaves: 8, rows: 2 });
      for (const e of [-1, 1]) {
        k.m(M.hearth); columnBase(k, x + e * 0.2, hy + 0.42, D + 0.1, 0.04, { h: 0.08, seg: 8 });
        k.m(M.marbleK); k.cyl(x + e * 0.2, hy + 0.5, D + 0.1, 0.04, 0.04, 1.08, 8, 0);
        k.m(M.hearth); capital(k, x + e * 0.2, hy + 1.58, D + 0.1, 0.04, 0.18, { seg: 8, leaves: false });
      }
      // silver serpent climbing the shaft
      k.m(M.silver);
      const pts = []; for (let i = 0; i <= 50; i++) { const t = i / 50, a = s * t * TAU * 1.8 + 1.2, r = 0.135; pts.push([x + Math.cos(a) * r, lerp(0.72, 1.42, t), D + 0.17 + Math.sin(a) * r]); }
      const e = pts[50]; pts.push([lerp(e[0], x, 0.6), 1.5, D + 0.36], [x - s * 0.04, 1.55, D + 0.42]);
      serpent(k, pts, 0.034, { raw: true, n: 64, seg: 8, dir: [-s * 0.5, -0.1, 1], headUp: [0, 1, 0], open: 0.6, head: 1.25 });
      // console carrying the shelf
      k.m(M.hearth);
      k.rb(x, 1.9, D + 0.15, 0.56, 0.08, 0.34, 0.02);
      const con = [[0, 1.94], [0.3, 1.94], ...bez([0.3, 1.94], [0.3, 2.2], [0.52, 2.1], [0.5, 2.36], 6).slice(1), [0, 2.36]].map(([z, y]) => [z + D, y]);
      sideSlab(k, x, 0.4, con, 0.02);
      for (const e of [-1, 1]) k.tf(x + e * 0.2, 0, 0, e * PI / 2, () => { volute(k, -e * (D + 0.36), 2.24, 0.01, 0.1, e, { d: 0.25 }); volute(k, -e * (D + 0.2), 2.03, 0.01, 0.06, -e, { d: 0.25 }); });
      // fluting down the console face
      for (let i = -2; i <= 2; i++) tube(k, con.slice(1, -1).map(([z, y]) => [x + i * 0.07, y, z + 0.005]), 0.022, { seg: 5, up: [0, 0, 1] });
      k.tf(x, 2.33, D + 0.5, [0, 0, -PI / 2], () => k.cyl(0, -0.21, 0, 0.05, 0.05, 0.42, 10, 3));
    }

    // ---------------- frieze
    const fx = 1.7;
    k.m(M.hearth, 0.9);
    k.course(-fx - 0.05, fx + 0.05, 1.99, PROF.string(0.4), D);
    k.m(M.marbleK); k.occ(0.75); k.rectXY(-fx, 2.06, fx, 2.3, D + 0.008); k.pen();
    // twin serpents running out from the keystone
    for (const s of [-1, 1]) {
      k.m(M.hearth);
      const pts = []; for (let i = 0; i <= 40; i++) { const t = i / 40; pts.push([s * lerp(1.66, 0.5, t), 2.18 + Math.sin(t * TAU * 2.5) * 0.065, D + 0.04]); }
      serpent(k, pts, 0.036, { raw: true, n: 56, seg: 8, up: [0, 0, 1], flat: 0.75, headUp: [0, 0.2, 1], dir: [-s, 0, 0.25], open: 0.5, fang: M.hearth, tongue: false });
      for (let i = 0; i < 5; i++) { const t = 0.1 + i * 0.2; rosette(k, s * lerp(1.66, 0.5, t), 2.18 - (i % 2 ? -1 : 1) * 0.06, D + 0.01, 0.04, { n: 5 }); }
    }
    // cornice wrapping the body
    k.m(M.hearth);
    const cw = HW + 0.02, cz = D + 0.02;
    const path = [[-cw, 2.28, -0.05], [-cw, 2.28, cz], [cw, 2.28, cz], [cw, 2.28, -0.05]];
    k.courseAlong(path, [[0, 0], [0.02, 0.04], [0.05, 0.05], [0.06, 0.09], [0.1, 0.12], [0.12, 0.16]], { side: 1 });
    // dentils
    for (let x = -1.7; x <= 1.71; x += 0.1) k.bx(x, 2.33, D + 0.08, 0.055, 0.06, 0.08, 'zY');
    // shelf
    k.m(M.marbleK, 0.7);
    const sw = HW + 0.2, sz = D + 0.56;
    k.prism([[-sw, -0.05], [sw, -0.05], [sw, sz - 0.12], [sw - 0.12, sz], [1.65, sz], [1.55, sz - 0.16], [-1.55, sz - 0.16], [-1.65, sz], [-sw + 0.12, sz], [-sw, sz - 0.12]], shelf - 0.14, shelf, { bevel: 0.03, back: true });
    k.m(M.silverD); k.courseAlong([[-sw, shelf - 0.1, 0], [-sw, shelf - 0.1, sz - 0.12], [-sw + 0.12, shelf - 0.1, sz], [-1.65, shelf - 0.1, sz], [-1.55, shelf - 0.1, sz - 0.16], [1.55, shelf - 0.1, sz - 0.16], [1.65, shelf - 0.1, sz], [sw - 0.12, shelf - 0.1, sz], [sw, shelf - 0.1, sz - 0.12], [sw, shelf - 0.1, 0]], [[0, 0], [0.01, 0.012], [0.03, 0.012], [0.04, 0]]);

    buildOvermantel(k, ceil);

    // ---------------- fender
    k.m(M.iron);
    const fpts = [[-1.45, hy + 0.16, D + 0.42], [-1.45, hy + 0.16, D + 0.62], [-1.3, hy + 0.16, D + 0.74], [1.3, hy + 0.16, D + 0.74], [1.45, hy + 0.16, D + 0.62], [1.45, hy + 0.16, D + 0.42]];
    k.sweep(PROF.rect(0.03, 0.04), fpts, { closed: true, caps: true });
    k.sweep(PROF.rect(0.03, 0.04), fpts.map(([x, , z]) => [x, hy + 0.03, z]), { closed: true, caps: true });
    for (let i = 0; i <= 16; i++) { const x = lerp(-1.28, 1.28, i / 16); k.rod([x, hy + 0.03, D + 0.74], [x, hy + 0.16, D + 0.74], 0.008, 4); }
    k.m(M.silverD, 0.7); k.sweep(PROF.circ(0.022, 8), fpts.map(([x, , z]) => [x, hy + 0.2, z]), { closed: true, caps: true, crease: 90 });
    for (const s of [-1, 1]) { k.ball(s * 1.3, hy + 0.26, D + 0.74, 0.04, 1.2, 10); k.ball(s * 1.45, hy + 0.24, D + 0.42, 0.035, 1.2, 8); }

    k.mark('col', 0, 0, (D + 0.4) / 2, { sx: HW * 2 + 0.1, sy: 3, sz: D + 0.4 });
  });
  const at = (x, y, z) => [XW - z, y, FIRE_Z + x];
  return { at, yaw: w.yaw, shelf, D };
}

function buildOvermantel(k, ceil) {
  const { shelf, HW } = HEARTH;
  const bd = 0.42, bw = HW - 0.1, y0 = shelf;
  // breast rising into the vault
  k.m(M.hearthD, 0.8);
  const top = []; for (let i = 0; i <= 16; i++) { const x = lerp(bw, -bw, i / 16); top.push([x, ceil(x) + 0.3]); }
  k.slab([[-bw, y0], [bw, y0], ...top], -0.05, bd);
  k.m(M.hearthC, 0.75); k.occ(0.8);
  k.poly([[-bw, y0], [bw, y0], ...top], bd + 0.004); k.pen();

  // central niche
  const nw = 1.9, nh = 2.1, ny = y0 + 0.3, nr = 1.05, nz = bd;
  const niche = opening(nw, nh, 'rise', nr, 12).map(([x, y]) => [x, y + ny]);
  k.m(M.marble); k.occ(0.85); k.poly(niche, nz + 0.01); k.pen();
  // radiating flutes behind the charge
  k.m(M.silverD, 0.55);
  const cy = ny + 1.0;
  for (let i = 0; i < 28; i++) {
    const a = (i / 28) * TAU, c = Math.cos(a), s = Math.sin(a);
    let r1 = 0.2; while (r1 < 1.6) { const x = c * (r1 + 0.03), y = cy + s * (r1 + 0.03); if (Math.abs(x) > nw / 2 - 0.08 || y < ny + 0.08 || y > outlineTop(niche, x) - 0.08) break; r1 += 0.03; }
    const r0 = 0.55; if (r1 < r0 + 0.1) continue; if (i % 2) r1 = lerp(r0, r1, 0.6);
    const wd = 0.018;
    k.face([c * r0 - s * wd, cy + s * r0 + c * wd, nz + 0.014], [c * r1, cy + s * r1, nz + 0.014], [c * r0 + s * wd, cy + s * r0 - c * wd, nz + 0.014], null, [0, 0, 1]);
  }
  k.m(M.hearth);
  k.archMould(niche, [[0, 0], [0, 0.12], [0.04, 0.18], [0.09, 0.19], [0.12, 0.14], [0.14, 0.12], [0.17, 0.2], [0.23, 0.25], [0.29, 0.24], [0.32, 0.16], [0.33, 0]], nz, { crease: 45 });
  // ogee hood with crockets
  const hood = archHead(nw + 0.62, 'ogee', 1.25, 10).map(([x, y]) => [x, y + ny + nh - nr - 0.05]);
  const hoodTop = Math.min(ceil(0) - 0.12, 5.2), hb = hood[0][1], hk = (hoodTop - hb) / 1.25;
  const H2 = hood.map(([x, y]) => [x, hb + (y - hb) * hk]);
  k.m(M.hearth);
  k.mould(H2, [[-0.08, 0], [-0.08, 0.24], [-0.04, 0.3], [0.04, 0.3], [0.08, 0.24], [0.08, 0]], nz, { inside: [0, 0.1] });
  for (const s of [-1, 1]) for (let i = 1; i < 5; i++) {
    const idx = s < 0 ? i * 2 : 20 - i * 2, p = H2[idx];
    leaf(k, p[0] + s * 0.04, p[1] + 0.02, nz + 0.2, s < 0 ? 2.3 : 0.84, 0.24, 0.07, 0.08, s * 0.25);
  }
  // the great serpent
  k.m(M.silver);
  k.tf(0, cy - 0.02, nz + 0.02, 0, () => serpentRelief(k, 1.55, { seg: 12, n: 110, thick: 1.15, open: 0.55, head: 1.15, horns: true, scales: 1.4 }));
  // sill of the niche
  k.m(M.hearth);
  k.rb(0, y0 + 0.14, nz + 0.12, nw + 0.7, 0.28, 0.26, 0.025);
  k.m(M.hearthC); k.rb(0, y0 + 0.14, nz + 0.255, nw + 0.4, 0.16, 0.02, 0.008);

  // flanking bays
  for (const s of [-1, 1]) {
    const x = s * 1.72, sw = 0.62, sh = 1.45, sy = y0 + 0.3;
    const o2 = opening(sw, sh, 'rise', 0.5, 8).map(([a, b]) => [a + x, b + sy]);
    k.m(M.marbleK); k.occ(0.6); k.poly(o2, nz + 0.01); k.pen();
    k.m(M.hearth);
    k.archMould(o2, [[0, 0], [0, 0.16], [0.03, 0.2], [0.08, 0.2], [0.11, 0.15], [0.12, 0]], nz);
    cusps(k, x, sy + sh - 0.5, sw, 0.5, 0.04, 0.12, nz);
    // corbel shelf with a skull
    k.tf(x, sy + 0.42, nz, 0, () => { corbel(k, 0.4, 0.36, 0.3, { n: 3 }); });
    skull(k, x, sy + 0.42, nz + 0.15, 1.5, -s * 0.25, { res: 22 });
    k.m(M.silverD);
    k.tf(x, sy + 0.42, nz + 0.15, 0, () => {
      const pts = []; for (let i = 0; i <= 24; i++) { const t = i / 24, a = t * 5 + 2; pts.push([Math.cos(a) * 0.15, 0.015 + t * 0.01, Math.sin(a) * 0.13]); }
      serpent(k, pts, 0.016, { raw: true, n: 36, seg: 5, scales: 0, open: 0.3 });
    });
    // gablet
    k.m(M.hearth);
    const gy = sy + sh - 0.42, gt = Math.min(ceil(x) - 0.25, sy + sh + 0.5);
    k.mould([[x - 0.44, gy], [x, gt], [x + 0.44, gy]], [[-0.05, 0], [-0.05, 0.2], [0, 0.25], [0.05, 0.2], [0.05, 0]], nz, { inside: [0, 0.1] });
    k.m(M.hearthC, 0.85); k.poly([[x - 0.42, gy], [x, gt - 0.03], [x + 0.42, gy], [x + 0.42, gy + 0.0], ...o2.slice(1, -1).reverse().filter(([a, b]) => b > gy)], nz + 0.12);
    k.m(M.silverD); rosette(k, x, sy + sh + 0.2, nz + 0.12, 0.09, { n: 6 });
    // outer buttress and pinnacle
    const px = s * (bw + 0.02);
    k.m(M.hearth, 0.95);
    k.blk(px, y0, nz, 0.26, 1.5, 0.3, 0.02);
    k.m(M.hearthC); k.rb(px, y0 + 0.8, nz + 0.155, 0.14, 1.1, 0.02, 0.006);
    k.m(M.hearth); pinnacle(k, px, y0 + 1.5, nz, 0.2, Math.min(0.85, ceil(px) - y0 - 1.6));
    // inner colonnette
    const ix = s * 1.33;
    k.m(M.marbleK); k.cyl(ix, y0 + 0.2, nz + 0.2, 0.05, 0.05, 1.2, 10, 0);
    k.m(M.hearth); columnBase(k, ix, y0, nz + 0.2, 0.05, { h: 0.2, seg: 10 }); capital(k, ix, y0 + 1.4, nz + 0.2, 0.05, 0.16, { seg: 10, leaves: 5 });
  }
  // quatrefoils under the side niches
  k.m(M.hearth);
  for (const s of [-1, 1]) for (let i = -1; i <= 1; i++) k.tbar(foil(s * 1.72 + i * 0.26, y0 + 0.14, 0.1, 4, 0.3, 5, PI / 4), 0.03, 0.05, nz, { loop: true });
}
