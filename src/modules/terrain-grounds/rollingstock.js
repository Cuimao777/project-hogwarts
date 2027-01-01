// Models of the express: the scarlet 4-6-2 'Caledon Wyrm', its tender and corridor coaches. +z forward, y=0 on the rail head.

import { Geo, TAU, add, sub, mul, mad, cross, norm, lerp, clamp, smoothstep, noise2, rng, spline, dist, mix3 } from './geo.js';
import { signBoard } from './props.js';

const GX = 0.75;
/** cylinder along z */
function barrelZ(g, x, y, z0, z1, r, seg = 20, r1 = r, caps = true) { g.along([x, y, z0], [x, y, z1]); g.rev(caps ? [[0, 0], [r, 0], [r1, z1 - z0], [0, z1 - z0]] : [[r, 0], [r1, z1 - z0]], g.seg(seg, 6)); g.pop(); }
function latheZ(g, x, y, z, prof, seg = 20, o = {}) { g.push(); g.translate(x, y, z); g.rotateX(Math.PI / 2); g.rev(prof, g.seg(seg, 6), o); g.pop(); }

/** spoked wheel in the local YZ plane, outer face toward +x*side */
function wheel(g, x, y, z, r, side, spokes, mat = 'scarlet') {
  g.push(); g.translate(x, y, z); g.rotateZ(-side * Math.PI / 2); // local +y now points outward
  const seg = g.lo ? 8 : g.hi ? 28 : 14;
  g.m('steel'); g.c(0.7); g.rev(g.lo ? [[r, -0.07], [r, 0.07]] : [[r + 0.03, -0.07], [r, -0.04], [r, 0.07], [r - 0.07, 0.07]], seg);
  g.m(mat); g.c(0.9);
  if (g.lo || !spokes) { g.rev([[r - 0.02, 0.06], [0, 0.06]], seg); if (!g.lo) { g.m('loco_black'); g.rev([[r * 0.3, 0.06], [r * 0.2, 0.14], [0, 0.14]], 8); g.rev([[0, -0.06], [r, -0.06]], seg); } g.pop(); g.c(1); return; }
  g.rev([[r - 0.07, 0.06], [r - 0.13, 0.05], [r - 0.13, -0.05], [r - 0.07, -0.06]], seg);
  g.rev([[0, -0.08], [r * 0.2, -0.08], [r * 0.22, 0.06], [r * 0.15, 0.12], [0, 0.13]], 12);
  g.pop();
  g.push(); g.translate(x, y, z);
  const n = g.hi ? spokes : Math.ceil(spokes / 2);
  for (let i = 0; i < n; i++) { const a = (i / n) * TAU; g.beam([0, Math.cos(a) * r * 0.18, Math.sin(a) * r * 0.18], [0, Math.cos(a) * (r - 0.1), Math.sin(a) * (r - 0.1)], 0.06, 0.05 * (r + 0.3), { ch: 0, skip: 'yY' }); }
  if (r > 0.7) { // balance weight and crank boss
    g.push(); g.rotateY(Math.PI / 2);
    const pts = []; for (let i = 0; i <= 6; i++) { const a = Math.PI + lerp(-0.7, 0.7, i / 6); pts.push([Math.sin(a) * (r - 0.1), Math.cos(a) * (r - 0.1)]); }
    g.slab(pts, -0.04, 0.04); g.pop();
    g.rod([-0.05, r * 0.36, 0], [side * 0.1, r * 0.36, 0], 0.13, 0.11, 10, true);
  }
  g.pop(); g.c(1);
}

function buffers(g, z, dir, y = 1.06) {
  for (const s of [-1, 1]) {
    g.push(); g.translate(s * 0.87, y, z); g.rotateX(dir * Math.PI / 2);
    g.m('loco_black'); g.rev([[0.16, 0], [0.12, 0.3], [0.07, 0.32]], g.seg(10, 5));
    g.m('steel'); g.c(0.8); g.rev([[0.07, 0.3], [0.07, 0.45], [0.21, 0.46], [0.21, 0.5], [0, 0.53]], g.seg(12, 6)); g.c(1);
    g.pop();
  }
  if (g.hi) { g.m('iron'); g.b(-0.04, y - 0.08, z, 0.04, y + 0.05, z + dir * 0.4, 0); g.tube(spline([[0.4, y - 0.1, z], [0.42, y - 0.5, z + dir * 0.2], [0.3, y - 0.3, z + dir * 0.3]], 5), 0.03, { seg: 4 }); }
}

export const LOCO = { len: 13.2, front: 6.6, drivers: [1.55, -0.55, -2.65], R: 0.98, chimney: [0, 4.15, 4.35], lamp: [0, 3.84, 5.6], cyl: [1.3, 0.7, 4.3], cab: [0, 2.2, -5.2], whistle: [0.5, 4.2, -3.6] };
// bones: 0 body, 1..3 drivers, 4 bogie wheels, 5 trailing, 6/7 coupling rods L/R, 8/9 connecting rods, 10/11 crossheads
export const LOCO_BONES = 12;

export function locomotive(g, grp) {
  const { R, drivers } = LOCO, by = 2.72, br = 0.92;
  g.bone(0);
  // frames
  g.m('loco_black'); g.c(1);
  for (const s of [-1, 1]) g.b(s * 0.58, 0.55, -6.2, s * 0.64, 1.75, 6.0, 0);
  g.b(-0.6, 1.2, -6, 0.6, 1.9, 5.8, 0);
  // running plate with a raised centre over the drivers
  const plate = [[6.3, 1.35], [5.6, 1.35], [5.0, 1.75], [3.2, 1.75], [2.6, 2.08], [-3.6, 2.08], [-4.1, 1.6], [-6.4, 1.6]];
  for (const s of [-1, 1]) {
    for (let i = 0; i < plate.length - 1; i++) {
      const [za, ya] = plate[i], [zb, yb] = plate[i + 1];
      g.m('loco_black'); g.qo([s * 0.6, ya, za], [s * 1.38, ya, za], [s * 1.38, yb, zb], [s * 0.6, yb, zb], [0, 1, 0]);
      if (!g.lo) g.qo([s * 0.6, ya - 0.05, za], [s * 1.38, ya - 0.05, za], [s * 1.38, yb - 0.05, zb], [s * 0.6, yb - 0.05, zb], [0, -1, 0]);
      g.m('scarlet'); g.beam([s * 1.38, ya - 0.07, za], [s * 1.38, yb - 0.07, zb], 0.04, 0.16, { ch: 0 });
      if (g.hi) { g.m('lining'); g.beam([s * 1.405, ya - 0.07, za], [s * 1.405, yb - 0.07, zb], 0.01, 0.03, { ch: 0 }); }
    }
  }
  // buffer beam
  g.m('scarlet'); g.b(-1.38, 0.85, 6.0, 1.38, 1.35, 6.15, 0.02); buffers(g, 6.15, 1);

  // boiler, smokebox, firebox
  g.m('scarlet'); latheZ(g, 0, by, -2.6, [[br + 0.06, 0], [br, 2.5], [br - 0.06, 5.9]], 28);
  g.m('loco_black'); latheZ(g, 0, by, 3.3, [[br - 0.02, 0], [br - 0.02, 2.0], [br - 0.08, 2.05], [0.72, 2.08], [0.6, 2.16], [0.3, 2.22], [0, 2.24]], 28, { crease: 50 });
  g.b(-0.7, 1.6, 3.5, 0.7, 2.3, 5.1, 0.05); // saddle
  // Belpaire firebox
  g.m('scarlet');
  g.push(); g.translate(0, 0, -4.0);
  const fb = [[-0.75, 1.5], [0.75, 1.5], [1.0, 2.3], [1.0, 3.35], [0.85, 3.62], [0.5, 3.74], [-0.5, 3.74], [-0.85, 3.62], [-1.0, 3.35], [-1.0, 2.3]];
  g.slab(fb, 0, 1.6); g.pop();
  if (!g.lo) {
    g.m('brass'); for (const z of [-2.2, -0.9, 0.4, 1.7, 3.0]) { const r = lerp(br + 0.06, br - 0.06, (z + 2.6) / 5.9) + 0.012; latheZ(g, 0, by, z, [[r, 0], [r, 0.06]], 28); }
    g.m('lining'); for (const s of [-1, 1]) { const x = s * 1.006; for (const [a, b, c, d] of [[-3.85, 2.4, -2.55, 2.43], [-3.85, 3.25, -2.55, 3.28], [-3.85, 2.4, -3.82, 3.28], [-2.58, 2.4, -2.55, 3.28]]) g.b(x - 0.005, b, a, x + 0.005, d, c, 0); }
  }
  // smokebox door furniture
  if (!g.lo) {
    g.m('steel'); g.c(0.8); barrelZ(g, 0, by, 5.5, 5.62, 0.06, 8); g.rod([0, by, 5.6], [0.25, by - 0.25, 5.62], 0.02, 0.02, 4); g.rod([0, by, 5.58], [-0.05, by - 0.35, 5.6], 0.02, 0.02, 4);
    for (const y of [-0.3, 0.3]) g.b(-0.75, by + y - 0.03, 5.42, 0.1, by + y + 0.03, 5.5, 0);
    g.c(1);
    // handrails
    g.m('brass'); for (const s of [-1, 1]) { g.rod([s * 0.93, by + 0.35, -2.4], [s * 0.9, by + 0.35, 5.2], 0.022, 0.022, 5); if (g.hi) for (let z = -2; z < 5.2; z += 1.4) g.rod([s * 0.8, by + 0.35, z], [s * 0.92, by + 0.35, z], 0.02, 0.02, 4); }
  }
  // chimney with a flared, crested cap
  const cz = LOCO.chimney[2];
  g.m('loco_black'); g.rev([[0.5, 3.5], [0.36, 3.68], [0.31, 3.85], [0.32, 4.02]], g.seg(18, 8), { z: cz, crease: 60 });
  g.m('copper'); g.rev([[0.32, 4.0], [0.4, 4.1], [0.4, 4.16], [0.3, 4.16], [0.28, 4.0]], g.seg(18, 8), { z: cz });
  g.m('dark'); g.rev([[0.29, 4.05], [0, 4.05]], 10, { z: cz });
  // dome and safety valves
  g.m('brass'); g.rev([[0.5, 3.5], [0.4, 3.68], [0.36, 3.85], [0.25, 4.0], [0, 4.05]], g.seg(18, 8), { z: 0.6, crease: 70 });
  g.rev([[0.3, 3.7], [0.22, 3.8], [0.2, 3.95], [0.24, 4.0], [0, 4.02]], g.seg(12, 6), { z: -3.0 });
  if (!g.lo) { g.rev([[0.05, 3.7], [0.04, 3.95], [0.07, 4.0], [0.07, 4.15], [0, 4.2]], 8, { x: 0.5, z: -3.6 }); }
  // wyrm crest: a low brass spine running back from the chimney
  if (!g.lo) { g.m('brass'); g.push(); g.rotateY(-Math.PI / 2); for (let i = 0; i < 6; i++) { const z = 3.7 - i * 0.42, h = 0.14 - i * 0.015, y = by + br - 0.08; g.slab([[z, y], [z + 0.3, y], [z - 0.12, y + h + 0.08]], -0.02, 0.02); } g.pop(); }

  // swept smoke deflectors shaped like folded wings
  for (const s of [-1, 1]) {
    g.push(); g.translate(s * 1.22, 0, 0); g.rotateY(-Math.PI / 2);
    const sh = [[5.3, 1.7], [5.45, 2.5], [5.15, 3.15], [4.5, 3.4], [3.6, 3.35], [3.85, 3.0], [3.65, 2.7], [3.9, 2.4], [3.8, 1.75]];
    g.m('scarlet'); g.slab(sh, -0.025, 0.025);
    if (g.hi) { g.m('lining'); for (const f of [-1, 1]) { const c = [4.55, 2.6]; const inner = sh.map(([a, b]) => [lerp(a, c[0], 0.1), lerp(b, c[1], 0.1), f * 0.03]); inner.push(inner[0]); g.tube(inner, 0.015, { seg: 3 }); } }
    g.pop();
    // nameplate
    if (!g.lo) g.in(s * 1.0, 2.75, -0.6, s * Math.PI / 2, () => signBoard(g, 'loco', 0, 0, 1.7, 0.02, { frame: 'brass' }));
  }
  // outside cylinders
  for (const s of [-1, 1]) {
    g.m('scarlet'); barrelZ(g, s * 1.08, 0.98, 3.55, 4.75, 0.36, 16);
    g.m('loco_black'); g.b(s * 0.85, 1.2, 3.6, s * 1.3, 1.72, 4.7, 0.04);
    if (!g.lo) { g.m('steel'); g.c(0.8); for (const z of [3.52, 4.75]) latheZ(g, s * 1.08, 0.98, z, z < 4 ? [[0, 0], [0.3, 0], [0.37, 0.04]] : [[0.37, 0], [0.3, 0.05], [0, 0.08]], 16);
      for (const y of [0.86, 1.1]) g.b(s * 1.06, y - 0.025, 2.55, s * 1.12, y + 0.025, 3.55, 0); g.c(1);
      g.m('loco_black'); g.b(s * 0.62, 0.8, 2.55, s * 1.2, 1.9, 2.65, 0); }
  }

  // cab
  const c0 = -6.4, c1 = -4.0;
  g.m('scarlet');
  for (const s of [-1, 1]) {
    g.push(); g.translate(s * 1.36, 0, 0); g.rotateY(-Math.PI / 2);
    g.slab([[c0 + 0.5, 1.55], [c1, 1.55], [c1, 2.75], [c0 + 0.5, 2.75]], -0.03, 0.03);
    g.slab([[c0 + 0.5, 2.75], [c0 + 0.75, 2.75], [c0 + 0.75, 3.75], [c0 + 0.5, 3.75]], -0.03, 0.03);
    g.slab([[-5.0, 2.75], [-4.85, 2.75], [-4.85, 3.75], [-5.0, 3.75]], -0.03, 0.03);
    g.slab([[-4.2, 2.75], [c1, 2.75], [c1, 3.75], [-4.2, 3.75]], -0.03, 0.03);
    g.slab([[c0, 3.55], [c1, 3.55], [c1, 3.8], [c0, 3.8]], -0.03, 0.03);
    if (g.hi) { g.m('lining'); const f = -s * 0.035; for (const [a, b, c, d] of [[c0 + 0.65, 1.75, c1 - 0.15, 1.78], [c0 + 0.65, 2.58, c1 - 0.15, 2.61], [c0 + 0.65, 1.75, c0 + 0.68, 2.61], [c1 - 0.18, 1.75, c1 - 0.15, 2.61]]) g.b(a, b, f - 0.005, c, d, f + 0.005, 0); }
    g.pop();
    if (!g.lo) { g.m('brass'); g.rod([s * 1.38, 1.7, c0 + 0.45], [s * 1.38, 3.0, c0 + 0.45], 0.02, 0.02, 5); g.m('loco_black'); for (const y of [0.6, 1.05]) g.b(s * 1.1, y, c0 + 0.05, s * 1.4, y + 0.04, c0 + 0.5, 0); g.b(s * 1.1, 0.55, c0 + 0.05, s * 1.14, 1.6, c0 + 0.5, 0); }
  }
  g.m('scarlet'); g.b(-1.36, 1.55, c1 - 0.03, 1.36, 3.8, c1 + 0.03, 0);
  g.m('window_dark'); for (const s of [-1, 1]) { g.push(); g.translate(s * 1.12, 3.35, c1 + 0.035); g.pane(-0.16, -0.2, 0.16, 0.2, 0); g.pop(); }
  // roof
  g.m('loco_roof');
  const roof = (u, v, e = 0) => { const a = lerp(-1.25, 1.25, u); return [Math.sin(a) * (1.52 + e), 3.3 + Math.cos(a) * (0.85 + e), lerp(c1 + 0.1, c0 - 0.2, v)]; };
  g.surf(g.seg(12, 4), 1, (u, v) => roof(u, v));
  if (!g.lo) { g.m('loco_black'); g.surf(8, 1, (u, v) => roof(u, v, -0.04), { flip: true }); }
  g.m('scarlet'); { const pts = []; for (let i = 0; i <= 10; i++) { const p = roof(i / 10, 0); pts.push([p[0] * 0.92, Math.max(3.75, p[1])]); } g.slab([[-1.36, 3.75], [1.36, 3.75], ...pts.reverse().filter((p) => p[1] > 3.8)], c1 - 0.03, c1 + 0.03); }
  // backhead and fire glow
  g.m('loco_black'); g.b(-1.3, 1.5, c0, 1.3, 1.62, c1, 0); g.b(-0.8, 1.6, c1 - 0.35, 0.8, 3.3, c1, 0.05);
  g.m('firebox'); g.q([0.3, 1.9, c1 - 0.36], [-0.3, 1.9, c1 - 0.36], [-0.3, 2.3, c1 - 0.36], [0.3, 2.3, c1 - 0.36]);
  if (g.hi) { g.m('brass'); for (const x of [-0.4, 0, 0.4]) { g.push(); g.translate(x, 3.0, c1 - 0.36); g.rotateX(-Math.PI / 2); g.rev([[0.1, 0], [0.1, 0.05], [0, 0.05]], 10); g.pop(); } g.m('copper'); for (const x of [-0.6, 0.6, 0.5]) g.rod([x, 1.7, c1 - 0.42], [x, 3.2, c1 - 0.4], 0.025, 0.025, 5); }

  // headlamp on the smokebox and marker lamps
  const lp = LOCO.lamp;
  g.m('brass'); latheZ(g, 0, by + 1.12, 5.05, [[0, 0], [0.16, 0.02], [0.24, 0.15], [0.25, 0.4], [0.27, 0.42], [0.22, 0.44]], 16);
  g.m('headlamp'); g.group = grp; latheZ(g, 0, by + 1.12, 5.47, [[0.22, 0], [0.12, 0.04], [0, 0.05]], 16); g.group = 0;
  g.m('loco_black'); g.b(-0.05, by + 0.8, 5.15, 0.05, by + 0.95, 5.3, 0);
  for (const s of [-1, 1]) { g.m('loco_black'); g.b(s * 1.0 - 0.1, 1.35, 5.85, s * 1.0 + 0.1, 1.65, 6.05, 0.02); g.m('lamp'); g.group = grp; latheZ(g, s * 1.0, 1.5, 6.05, [[0.07, 0], [0, 0.02]], 8); g.group = 0; }

  // ---- running gear ----
  drivers.forEach((z, i) => {
    g.bone(1 + i);
    for (const s of [-1, 1]) { g.push(); g.translate(0, R, z); if (s < 0) g.rotateX(Math.PI / 2); wheel(g, s * GX, 0, 0, R, s, 20); g.pop(); }
    g.m('loco_black'); if (!g.lo) g.rod([-GX, R, z], [GX, R, z], 0.1, 0.1, 8);
  });
  g.bone(4); for (const z of [3.9, 5.75]) for (const s of [-1, 1]) wheel(g, s * GX, 0.48, z, 0.48, s, g.hi ? 10 : 0, 'loco_black');
  g.bone(5); for (const s of [-1, 1]) wheel(g, s * GX, 0.58, -5.0, 0.58, s, g.hi ? 12 : 0, 'loco_black');
  if (!g.lo) for (const s of [1, -1]) {
    const k = s > 0 ? 0 : 1, cr = R * 0.36, oy = s > 0 ? cr : 0, oz = s > 0 ? 0 : cr, x = s * 0.93;
    g.m('steel'); g.c(0.9);
    g.bone(6 + k); g.beam([x, R + oy, drivers[0] + oz + 0.1], [x, R + oy, drivers[2] + oz - 0.1], 0.05, 0.13, { ch: 0.01 });
    for (const z of drivers) g.rod([x - 0.04, R + oy, z + oz], [x + 0.04, R + oy, z + oz], 0.12, 0.12, 10, true);
    const pin = [s * 1.05, R + oy, drivers[1] + oz], head = [s * 1.09, 0.98, crossZ(s > 0 ? 0 : Math.PI / 2)];
    g.bone(8 + k); g.beam(pin, head, 0.06, 0.15, { ch: 0.01 });
    g.bone(10 + k); g.b(s * 1.03, 0.88, head[2] - 0.15, s * 1.15, 1.08, head[2] + 0.15, 0.01); g.rod([s * 1.08, 0.98, head[2]], [s * 1.08, 0.98, head[2] + 1.0], 0.04, 0.04, 6);
    g.c(1);
  }
  g.bone(null);
}
export const ROD = 3.3;
export function crossZ(a) { const cr = LOCO.R * 0.36, y = Math.cos(a) * cr, z = Math.sin(a) * cr; return LOCO.drivers[1] + z + Math.sqrt(ROD * ROD - y * y); }

export const TENDER = { len: 7.6 };
export function tender(g) {
  const h = 3.3;
  g.m('loco_black'); g.b(-1.2, 0.9, -h, 1.2, 1.35, h, 0.02);
  for (const s of [-1, 1]) { g.b(s * 0.95, 0.5, -h + 0.3, s * 1.02, 1.3, h - 0.3, 0); for (const z of [-2.2, 0, 2.2]) { wheel(g, s * GX, 0.62, z, 0.62, s, g.hi ? 12 : 0, 'loco_black'); g.m('loco_black'); if (!g.lo) { g.b(s * 1.0, 0.45, z - 0.18, s * 1.15, 0.85, z + 0.18, 0.02); g.b(s * 1.02, 0.95, z - 0.6, s * 1.12, 1.08, z + 0.6, 0.02); } } }
  // tank with flared coping
  g.m('scarlet'); g.b(-1.36, 1.35, -h, 1.36, 3.2, h - 0.4, 0.04);
  for (const s of [-1, 1]) {
    g.m('scarlet'); g.qo([s * 1.36, 3.2, -h], [s * 1.36, 3.2, h - 0.4], [s * 1.45, 3.6, h - 0.6], [s * 1.45, 3.6, -h - 0.08], [s, -0.2, 0]); g.qo([s * 1.32, 3.2, -h], [s * 1.32, 3.2, h - 0.4], [s * 1.41, 3.6, h - 0.6], [s * 1.41, 3.6, -h - 0.08], [-s, 0.2, 0]);
    if (!g.lo) { g.m('lining'); const x = s * 1.365; for (const [z0, z1] of [[-h + 0.25, -0.3], [0.0, h - 0.65]]) for (const [a, b, c, d] of [[z0, 1.6, z1, 1.64], [z0, 2.95, z1, 2.99], [z0, 1.6, z0 + 0.04, 2.99], [z1 - 0.04, 1.6, z1, 2.99]]) g.b(x - 0.006, b, a, x + 0.006, d, c, 0);
      g.m('brass'); g.push(); g.translate(s * 1.37, 2.3, -1.65); g.rotateZ(-s * Math.PI / 2); g.rev([[0.42, 0], [0.4, 0.03], [0.3, 0.05], [0, 0.07]], 16); g.pop(); }
  }
  g.m('scarlet'); g.qo([-1.36, 3.2, -h], [1.36, 3.2, -h], [1.45, 3.6, -h - 0.08], [-1.45, 3.6, -h - 0.08], [0, 0, -1]);
  g.m('loco_black'); g.b(-1.3, 1.35, h - 0.4, 1.3, 2.6, h - 0.3, 0); g.b(-1.3, 1.5, h - 0.4, 1.3, 1.62, h + 0.3, 0);
  g.m('coal'); g.c(1); g.surf(g.seg(10, 3), g.seg(14, 4), (u, v) => { const x = lerp(-1.3, 1.3, u), z = lerp(h - 0.5, -h + 1.2, v); return [x, 3.2 + Math.sin(u * Math.PI) * Math.sin(v * Math.PI) * 0.75 + (g.hi ? noise2(x * 3, z * 3) * 0.12 : 0), z]; });
  if (!g.lo) { g.m('loco_black'); g.cyl(0, 3.2, -h + 0.6, 0.4, 0.3, 12); }
  g.m('scarlet'); g.b(-1.36, 0.85, -h - 0.1, 1.36, 1.35, -h, 0.02); buffers(g, -h - 0.1, -1);
}

export const COACH = { len: 17.4, bogie: 5.9 };
export function coach(g, grp, last = false) {
  const h = 8.2, w = 1.38, fl = 1.25, eave = 3.35;
  // underframe
  g.m('loco_black'); g.c(1);
  g.b(-1.25, 0.95, -h, 1.25, fl, h, 0.02);
  if (!g.lo) { g.b(-0.8, 0.55, -1.5, 0.8, 0.95, 0.5, 0.02); barrelZ(g, 0.5, 0.75, 1.2, 3.0, 0.2, 8); for (const s of [-1, 1]) { g.tube([[s * 1.15, 0.95, -4.3], [s * 1.15, 0.6, -2], [s * 1.15, 0.6, 2], [s * 1.15, 0.95, 4.3]], 0.025, { seg: 3 }); } }
  for (const bz of [-COACH.bogie, COACH.bogie]) {
    for (const s of [-1, 1]) {
      for (const dz of [-1.3, 1.3]) wheel(g, s * GX, 0.5, bz + dz, 0.5, s, 0, 'loco_black');
      g.m('loco_black'); g.b(s * 0.95, 0.45, bz - 1.9, s * 1.03, 0.8, bz + 1.9, 0.02);
      if (g.hi) { for (const dz of [-1.3, 1.3]) { g.b(s * 1.0, 0.35, bz + dz - 0.16, s * 1.15, 0.68, bz + dz + 0.16, 0.02); g.b(s * 1.03, 0.82, bz + dz - 0.7, s * 1.12, 0.92, bz + dz + 0.7, 0.02); } for (const dz of [-0.3, 0.3]) g.cyl(s * 1.08, 0.4, bz + dz, 0.1, 0.4, 8); }
    }
    g.m('loco_black'); g.b(-0.95, 0.6, bz - 0.3, 0.95, 0.95, bz + 0.3, 0);
  }
  for (const e of [-1, 1]) buffers(g, e * h, e);

  // body: lower panels with tumblehome, window band, cant rail
  const side = (s) => {
    g.push(); g.translate(s * w, 0, 0); g.rotateY(s * Math.PI / 2);
    g.m('maroon'); g.c(1);
    g.surf(1, g.lo ? 1 : 3, (u, v) => [lerp(-h, h, u), lerp(fl, 2.15, v), -0.1 * (1 - v) ** 2]);
    g.q([-h, 3.05, 0], [h, 3.05, 0], [h, eave, 0], [-h, eave, 0]);
    // window layout
    const bays = []; const n = 8, span = (h * 2 - 2.6) / n;
    bays.push([-h + 0.45, -h + 0.95, true]); for (let i = 0; i < n; i++) { const a = -h + 1.3 + i * span; bays.push([a + 0.25, a + span - 0.25, false]); } bays.push([h - 0.95, h - 0.45, true]);
    let x = -h;
    for (const [a, b, door] of bays) {
      g.m('maroon'); g.group = 0; g.q([x, 2.15, 0], [a, 2.15, 0], [a, 3.05, 0], [x, 3.05, 0]); x = b;
      const d = g.lo ? 0 : 0.05;
      if (d) { g.m('loco_black'); g.q([a, 2.15, 0], [a, 2.15, -d], [a, 3.05, -d], [a, 3.05, 0]); g.q([b, 2.15, -d], [b, 2.15, 0], [b, 3.05, 0], [b, 3.05, -d]); g.q([a, 3.05, 0], [a, 3.05, -d], [b, 3.05, -d], [b, 3.05, 0]); g.q([a, 2.15, -d], [a, 2.15, 0], [b, 2.15, 0], [b, 2.15, -d]); }
      g.m('window_train'); g.group = grp; g.pane(a, 2.15, b, 3.05, -d); g.group = 0;
      if (g.hi && !door) { g.m('lining'); const y0 = 1.5, y1 = 2.0; for (const [p, q, r, t] of [[a, y0, b, y0 + 0.025], [a, y1, b, y1 + 0.025], [a, y0, a + 0.025, y1], [b - 0.025, y0, b, y1]]) { const zz = (y) => -0.1 * (1 - (y - fl) / 0.9) ** 2 + 0.006; g.q([p, q, zz(q)], [r, q, zz(q)], [r, t, zz(t)], [p, t, zz(t)]); } }
      if (g.hi && door) { g.m('loco_black'); for (const e of [a - 0.15, b + 0.15]) g.b(e - 0.01, fl + 0.3, -0.03, e + 0.01, 3.15, 0.006, 0); g.m('brass'); g.b(b + 0.03, 2.0, 0, b + 0.07, 2.05, 0.05, 0); g.rod([a - 0.22, 1.9, 0.06], [a - 0.22, 2.8, 0.06], 0.015, 0.015, 4); g.m('loco_black'); g.b(a - 0.2, 0.75, -0.2, b + 0.2, 0.79, 0.05, 0); }
    }
    g.m('maroon'); g.q([x, 2.15, 0], [h, 2.15, 0], [h, 3.05, 0], [x, 3.05, 0]);
    if (!g.lo) { g.m('lining'); g.b(-h, 2.08, -0.01, h, 2.12, 0.012, 0); g.b(-h, 3.1, -0.01, h, 3.13, 0.012, 0); }
    g.pop();
  };
  side(1); side(-1);
  // ends and gangways
  const roofP = (u, e = 0) => { const a = lerp(-Math.PI / 2, Math.PI / 2, u); return [Math.sin(a) * (w + 0.06 + e), eave + Math.pow(Math.max(0, Math.cos(a)), 0.8) * 0.62 + e]; };
  const nr = g.seg(12, 4);
  for (const e of [-1, 1]) {
    g.m('maroon'); g.c(0.8); const pts = [[-w + 0.1, fl], [w - 0.1, fl], [w, 2.15]]; for (let i = nr; i >= 0; i--) pts.push(roofP(i / nr)); pts.push([-w, 2.15]); g.slab(pts, e * h - 0.03, e * h + 0.03); g.c(1);
    g.m('loco_black'); g.b(-0.5, fl + 0.05, e * h, 0.5, 3.2, e * (h + 0.45), 0.03);
    if (g.hi) for (let i = 1; i < 5; i++) g.b(-0.54, fl + 0.05, e * (h + i * 0.09) - 0.02, 0.54, 3.24, e * (h + i * 0.09) + 0.02, 0);
  }
  g.m('loco_roof'); g.c(1);
  g.surf(nr, g.lo ? 1 : 6, (u, v) => { const p = roofP(u), z = lerp(h + 0.05, -h - 0.05, v), k = Math.min(v, 1 - v) < 0.01 && !g.lo ? 0.97 : 1; return [p[0] * k, p[1], z]; });
  if (!g.lo) { g.m('loco_black'); for (let i = 0; i < 8; i++) { const z = -h + 2.2 + i * 1.72; g.rev([[0.1, 3.93], [0.1, 4.02], [0.16, 4.05], [0, 4.12]], 8, { x: i % 2 ? 0.4 : -0.4, z }); } }
  if (last) { g.m('loco_black'); g.b(0.75, 1.6, -h - 0.25, 0.95, 1.9, -h - 0.03, 0.02); g.m('taillamp'); g.group = grp; g.push(); g.translate(0.85, 1.75, -h - 0.26); g.rotateX(-Math.PI / 2); g.rev([[0.08, 0], [0, 0.02]], 8); g.pop(); g.group = 0; }
}
