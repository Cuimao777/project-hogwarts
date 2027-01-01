// The great suspended orrery beneath the dome.
import { Kit, TURN, v3, m4, lerp, PI, TAU, bez, spline, rng } from '../kit.js';
import { grid, star3, band, annulus } from './rav_geo.js';

const BR = 'rav_bronze', GI = 'rav_gilt';

function planet(k, x, y, z, r, cols, o = {}) {
  // banded sphere using vertex tint
  k.m(o.mat || 'ceramic', 1);
  const from = k.vcount, seed = o.seed || 1;
  k.tf(x, y, z, [o.tilt || 0.3, seed, 0], () => {
    grid(k, r > 0.15 ? 24 : 16, r > 0.15 ? 16 : 10, (u, v, q) => {
      const a = u * TAU, b = (v - 0.5) * PI;
      q.x = Math.cos(a) * Math.cos(b) * r; q.y = Math.sin(b) * r; q.z = Math.sin(a) * Math.cos(b) * r; q.s = u * r * 6; q.t = v * r * 3;
    }, { wrap: true, poles: true, face: (a, b, c) => [a, b, c] });
  });
  const cy = k.W(x, y, z)[1], sc = k.scl;
  k.edit(from, (p, n, io) => {
    const t = (p[1] - cy) / (r * sc);
    const w = 0.5 + 0.5 * Math.sin(t * (o.bands || 9) + seed + 0.8 * Math.sin(Math.atan2(n[2], n[0]) * 3 + seed));
    const m = o.bands === 0 ? 0.5 + 0.5 * Math.sin(n[0] * 5 + n[1] * 4 + seed) * Math.sin(n[2] * 6 + seed) : w;
    io.r = lerp(cols[0][0], cols[1][0], m); io.g = lerp(cols[0][1], cols[1][1], m); io.b = lerp(cols[0][2], cols[1][2], m);
  });
}

export function buildOrrery(room, W, o) {
  const { x = 0, y = 6.6, z = 0, top = 11.1 } = o;
  const ctx = room.ctx, parts = [];
  const centre = room.W(x, y, z);
  const add = (name, fn, motion) => {
    const k = new Kit(4096); k.lightGroup(room.gid); k.R = rng(name);
    fn(k);
    const b = ctx.scene.add(k, { name: 'halls.rav.orrery.' + name, layers: 'interior', castShadow: false, dynamic: true, lightGroup: room.gid, position: centre });
    W.stats.tris += k.triangleCount; W.stats.verts += k.vcount;
    room.addBatch(b, 0);
    parts.push({ b, motion, M: m4.create() });
  };

  // ---- fixed spindle, sun and horizon ring
  const k = room.k, up = top - y, RO = 3.25, SR = 0.42;
  const down = TURN.finial.slice().reverse().map(([p, q]) => [p, 1 - q]);
  const hy = -0.35; // horizon ring height
  k.tf(x, y, z, 0, () => {
    k.m('rav_sun'); k.ball(0, 0, 0, SR, 1, 24, { rings: 16 });
    k.m(GI);
    // corona: alternating straight and wavy rays in a horizontal crown
    for (let i = 0; i < 20; i++) {
      const a = (i / 20) * TAU, L = i % 2 ? 0.14 : 0.26, d = [Math.cos(a), 0, Math.sin(a)];
      k.along(v3.scale(d, SR - 0.02), d, () => k.lathe2(0, 0, 0, [[0.045, 0], [0, L]], { seg: 4, flat: true, fixed: true }));
    }
    k.m(BR);
    k.torus(0, 0, 0, SR + 0.01, 0.018, 32, 4);
    // spindle
    k.cyl(0, 0.38, 0, 0.04, 0.035, up - 0.3, 10, 0);
    k.cyl(0, -1.35, 0, 0.045, 0.045, 1.0, 10, 0);
    for (const yy of [0.4, 1.15, up - 0.45]) k.turn(0, yy, 0, 0.1, 0.28, [[0.4, 0], [1, 0.3], [0.6, 0.5], [1, 0.7], [0.4, 1]], 12);
    k.lathe2(0, 0.36, 0, [[0.2, 0], [0.16, 0.05], [0.06, 0.1]], { seg: 16 });
    k.lathe2(0, -0.46, 0, [[0.06, 0], [0.16, 0.05], [0.2, 0.1]], { seg: 16 });
    // gear drum and pendant
    k.lathe2(0, -1.5, 0, [[0.08, 0], [0.3, 0.04], [0.34, 0.1], [0.34, 0.24], [0.3, 0.3], [0.08, 0.33]], { seg: 24, crease: 40 });
    k.lathe2(0, -2.15, 0, [[0, 0], [0.03, 0.12], [0.09, 0.26], [0.12, 0.36], [0.07, 0.46], [0.13, 0.54], [0.14, 0.6], [0.08, 0.66]], { seg: 14, crease: 60 });
    k.m(GI);
    for (let i = 0; i < 24; i++) { const a = (i / 24) * TAU; k.tf(Math.cos(a) * 0.35, -1.33, Math.sin(a) * 0.35, -a, () => k.bx(0, 0, 0, 0.04, 0.1, 0.04, 'x')); }
    // horizon ring hung from the crown by sweeping ribs
    k.m(BR);
    annulus(k, RO - 0.1, RO + 0.18, 0.045, 80, hy);
    band(k, RO + 0.18, 0.14, 0.035, 80, hy);
    k.torus(0, hy, 0, RO - 0.1, 0.03, 80, 4);
    k.m('rav_lapis'); k.disc(0, hy - 0.026, 0, RO + 0.15, 80, -1, RO - 0.06);
    k.m(GI);
    for (let i = 0; i < 96; i++) {
      const a = (i / 96) * TAU, l = i % 8 === 0 ? 0.2 : i % 4 === 0 ? 0.13 : 0.07;
      k.tf(Math.cos(a) * (RO + 0.14), hy - 0.029, Math.sin(a) * (RO + 0.14), -a, () => k.rectXZ(-l, -0.008, 0, 0.008, 0, -1));
    }
    for (let i = 0; i < 12; i++) { const a = ((i + 0.5) / 12) * TAU; k.tf(Math.cos(a) * (RO + 0.2), hy, Math.sin(a) * (RO + 0.2), PI / 2 - a, () => star3(k, 8, 0.065, 0.03, 0.42, PI / 2, 0.7)); }
    k.m(BR);
    const crown = Math.min(up - 0.3, 2.3);
    k.lathe2(0, crown - 0.1, 0, [[0.05, 0], [0.22, 0.04], [0.26, 0.12], [0.2, 0.2], [0.05, 0.24]], { seg: 16 });
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU + 0.26, c = Math.cos(a), s = Math.sin(a), P = (r, yy) => [c * r, yy, s * r];
      k.pipe(bez(P(0.2, crown), P(1.6, crown + 0.1), P(RO + 0.1, 1.3), P(RO + 0.05, hy + 0.02), 14), (t) => 0.035 - t * 0.01, 6);
      k.pipe(spline([P(RO - 0.25, 0.75), P(RO - 0.55, 0.85), P(RO - 0.62, 1.05), P(RO - 0.48, 1.1), P(RO - 0.45, 1.0)], 3), (t) => 0.016 - t * 0.008, 4);
      k.turn(c * (RO + 0.05), hy - 0.36, s * (RO + 0.05), 0.055, 0.34, down, 8);
      k.ball(c * (RO + 0.05), hy + 0.06, s * (RO + 0.05), 0.06, 1, 8);
    }
  });

  // ---- planets
  const PL = [
    [0.85, 0.08, [[0.35, 0.3, 0.26], [0.55, 0.5, 0.45]], { bands: 0 }],
    [1.15, 0.12, [[0.6, 0.45, 0.25], [0.8, 0.68, 0.45]], { bands: 6 }],
    [1.5, 0.14, [[0.08, 0.18, 0.45], [0.2, 0.35, 0.2]], { bands: 0, moon: 1 }],
    [1.85, 0.11, [[0.5, 0.16, 0.07], [0.7, 0.35, 0.18]], { bands: 0 }],
    [2.25, 0.27, [[0.55, 0.36, 0.22], [0.85, 0.72, 0.55]], { bands: 14, moon: 2 }],
    [2.72, 0.21, [[0.65, 0.52, 0.3], [0.85, 0.75, 0.52]], { bands: 10, ring: true }],
  ];
  PL.forEach(([r, pr, cols, po], i) => {
    const ay = -0.55 - i * 0.1, py = (i % 2 ? 0.1 : -0.05) + (i > 3 ? 0.12 : 0);
    const ph = i * 2.4 + 0.6, speed = 0.16 / Math.pow(r, 1.5);
    add('p' + i, (q) => {
      q.m(BR);
      q.lathe2(0, ay - 0.04, 0, [[0.05, 0], [0.09 + i * 0.012, 0], [0.09 + i * 0.012, 0.08], [0.05, 0.08]], { seg: 10 });
      q.bar([0.08, ay, 0], [r, ay, 0], 0.03, 0.045);
      q.rod([0, ay, 0], [-0.4 - i * 0.05, ay, 0], 0.014, 5); q.ball(-0.42 - i * 0.05, ay, 0, 0.045, 1, 8);
      q.rod([r, ay, 0], [r, py - pr, 0], 0.015, 6);
      q.ball(r, ay, 0, 0.04, 1, 8);
      q.lathe2(r, py - pr - 0.08, 0, [[0.016, 0], [0.03, 0.03], [pr * 0.5, 0.1]], { seg: 10 });
      planet(q, r, py, 0, pr, cols, { ...po, seed: i * 1.7 + 0.3 });
      if (po.ring) q.tf(r, py, 0, [0.35, 0, 0.25], () => {
        q.m('matte', [0.75, 0.65, 0.48]); annulus(q, pr * 1.3, pr * 1.6, 0.008, 36);
        q.m('matte', [0.55, 0.47, 0.36]); annulus(q, pr * 1.66, pr * 1.9, 0.008, 36);
      });
      for (let m = 0; m < (po.moon || 0); m++) {
        const a = m * 2.6 + 1.2, d = pr + 0.1 + m * 0.04, mx = r + Math.cos(a) * d, mz = Math.sin(a) * d;
        q.m(BR); q.pipe([[r, py - pr - 0.05, 0], [mx, py - pr - 0.03, mz], [mx, py, mz]], 0.006, 4);
        q.m('ceramic', [0.7, 0.7, 0.68]); q.ball(mx, py + 0.02 * m, mz, 0.035, 1, 8);
      }
      if (i % 2) { q.m(GI, 0.7); q.torus(0, ay, 0, r, 0.006, 64, 3); }
    }, (t, M) => m4.compose(centre, ph + t * speed, 1, M));
  });

  // ---- slowly precessing zodiac ring outside the horizon
  const zc = [centre[0], centre[1] + hy, centre[2]];
  add('zodiac', (q) => {
    const rad = RO + 0.55, w = 0.26;
    q.m('rav_lapis'); band(q, rad, w, 0.035, 96);
    q.m(GI);
    for (const s of [-1, 1]) q.torus(0, s * w / 2, 0, rad, 0.026, 96, 4);
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * TAU;
      for (const s of [1, -1]) q.tf(Math.cos(a) * (rad + s * 0.02), 0, Math.sin(a) * (rad + s * 0.02), PI / 2 - a + (s < 0 ? PI : 0), () => {
        if (i % 2) q.rectXY(-0.008, -0.11, 0.008, 0.11, 0.002); else star3(q, [8, 6, 4, 5][(i / 2) % 4], 0.09, 0.025, 0.42);
      });
    }
  }, (t, M) => m4.compose(zc, [0.2, 0.8 + t * 0.025, 0], 1, M));

  let clock = 40;
  const place = () => { for (const p of parts) p.b.setMatrix(0, p.motion(clock, p.M)); };
  place();
  room.updaters.push((dt) => {
    if (dt <= 0) return;
    clock += dt;
    if (room.dist < 80) place();
  });
  room.light(x, y - 0.6, z, { i: o.light ?? 14, r: 13, color: [1, 0.72, 0.42], size: 0.6, flicker: 0.02, vol: 0.3, mode: 'torch' });
  room.fx('halo', x, y, z, 2.6, 2.6, { color: [0.14, 0.085, 0.035], flag: 3 });
}
