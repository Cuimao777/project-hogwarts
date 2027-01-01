// Reusable dressing: barrels, crates, carts, woodpiles, lanterns, benches, fences, drystone walls, planting.
import { Geo, TAU, add, sub, mul, mad, cross, norm, dot, dist, mix3, lerp, clamp, smoothstep, noise2, rng, spline, basis, AN, M, ATLAS } from './geo.js';
import { keep } from './arch.js';

// ------------------------------------------------------------------ small props (drawn at origin)
export function barrel(g, r = 0.32, h = 0.9, o = {}) {
  const prof = (t) => r * (0.82 + 0.18 * Math.sin(t * Math.PI));
  g.m(o.mat || 'planks'); g.jit(0.12, 0.85); g.shift();
  const n = g.hi ? 6 : 2, p = []; for (let i = 0; i <= n; i++) p.push([prof(i / n), (i / n) * h]);
  g.rev(p, g.seg(14, 6), { crease: 60 });
  g.m('planks_dark'); g.rev([[prof(1), h], [prof(1) * 0.9, h], [prof(1) * 0.9, h - 0.04], [0, h - 0.04]], g.seg(14, 6));
  if (o.water) { g.m('water_dark'); g.rev([[prof(1) * 0.9, h - 0.03], [0, h - 0.03]], 10); }
  if (!g.lo) { g.m('iron'); g.c(1); for (const t of g.hi ? [0.1, 0.28, 0.72, 0.9] : [0.2, 0.8]) g.rev([[prof(t - 0.03) + 0.008, (t - 0.03) * h], [prof(t + 0.03) + 0.008, (t + 0.03) * h]], g.seg(14, 6)); }
}
export function crate(g, s = 0.7, sy = s, sz = s) {
  g.m('planks'); g.jit(0.15, 0.85); g.shift();
  const hx = s / 2, hz = sz / 2, e = 0.02;
  if (!g.hi) { g.b(-hx, 0, -hz, hx, sy, hz, 'y'); return; }
  g.b(-hx + e, 0, -hz + e, hx - e, sy - e, hz - e, { ch: 0, skip: 'y' });
  g.m('timber'); const t = 0.07;
  for (const x of [-1, 1]) for (const z of [-1, 1]) g.b(x * hx - (x > 0 ? t : 0), 0, z * hz - (z > 0 ? t : 0), x * hx + (x < 0 ? t : 0), sy, z * hz + (z < 0 ? t : 0), { ch: 0, grain: true });
  for (const y of [0, sy - t]) { for (const z of [-1, 1]) g.b(-hx + t, y, z * hz - (z > 0 ? t : 0), hx - t, y + t, z * hz + (z < 0 ? t : 0), { ch: 0, grain: true }); for (const x of [-1, 1]) g.b(x * hx - (x > 0 ? t : 0), y, -hz + t, x * hx + (x < 0 ? t : 0), y + t, hz - t, { ch: 0, grain: true }); }
  for (const z of [-1, 1]) g.beam([-hx + t, t, z * (hz - 0.012)], [hx - t, sy - t, z * (hz - 0.012)], 0.02, 0.07, { ch: 0, up: [0, 1, 0] });
}
export function sack(g, s = 1) {
  g.m('sack'); g.jit(0.12, 0.85); const ph = g.R() * 6;
  g.rev([[0, 0], [0.26 * s, 0.02], [0.3 * s, 0.15 * s], [0.27 * s, 0.4 * s], [0.16 * s, 0.58 * s], [0.06 * s, 0.66 * s], [0.1 * s, 0.76 * s], [0, 0.74 * s]], g.seg(10, 5), { crease: 80, sz: 0.75, rfn: g.hi ? (a, t) => 1 + 0.08 * Math.sin(a * 3 + ph + t * 4) : null });
}
export function log(g, a, b, r, o = {}) {
  const L = dist(a, b); g.along(a, b);
  g.m(o.mat || 'bark'); g.jit(0.15, 0.85); g.shift();
  const s = g.seg(o.seg || 7, 4);
  g.rev([[r, 0], [r * 0.93, L]], s, { ph: g.R() * 3 });
  if (!g.lo || o.caps) { g.m('endgrain'); g.jit(0.2, 0.75); g.rev([[r * 0.93, L], [0, L]], s); if (o.both !== false) g.rev([[0, 0], [r, 0]], s); }
  g.pop();
}
export function woodpile(g, w = 2.4, h = 1.3, d = 0.5) {
  const R = g.R;
  if (!g.hi) { g.m('endgrain'); g.c(0.6); g.b(-w / 2, 0, -d / 2, w / 2, h, d / 2, 'yY'); g.m('bark'); g.q([-w / 2, h, d / 2], [w / 2, h, d / 2], [w / 2, h, -d / 2], [-w / 2, h, -d / 2]); return; }
  g.m('dark'); g.b(-w / 2 + 0.05, 0, -d / 2 + 0.08, w / 2 - 0.05, h - 0.12, d / 2 - 0.08, 0);
  let y = 0.08;
  while (y < h - 0.05) {
    let x = -w / 2 + 0.08 + R() * 0.05; const row = R.range(0.13, 0.17);
    while (x < w / 2 - 0.06) {
      const r = R.range(0.065, 0.1), z = R.range(-0.05, 0.05), l = d * R.range(0.9, 1.05);
      if (y > h - 0.25 && R() < 0.25) { x += r * 2; continue; }
      // split log: wedge prism
      const n = R() < 0.5 ? 5 : 4, a0 = R() * 6, pts = [];
      for (let i = 0; i < n; i++) { const a = a0 + (i / n) * TAU * (n === 4 ? 0.75 : 1); pts.push([x + Math.cos(a) * r * 1.1, y + Math.sin(a) * r]); }
      g.m('endgrain'); g.jit(0.25, 0.72); g.shift();
      g.slab(pts, z - l / 2, z + l / 2, { sides: false });
      g.m(R() < 0.6 ? 'bark' : 'timber_fresh'); g.c(0.8);
      g.slab(pts, z - l / 2, z + l / 2, { front: false, back: false });
      x += r * 1.9;
    }
    y += row;
  }
  for (const s of [-1, 1]) { g.m('timber_grey'); g.beam([s * (w / 2 + 0.05), -0.3, 0], [s * (w / 2 + 0.07), h + 0.1, 0.02], 0.09); }
}
export function wheel(g, r = 0.6, spokes = 12, w = 0.07) {
  // wheel in local XY plane (axis Z)
  g.push(); g.rotateX(Math.PI / 2);
  const s = g.seg(20, 8);
  g.m('timber'); g.c(0.8);
  g.rev([[r - 0.09, -w / 2], [r - 0.01, -w / 2], [r - 0.01, w / 2], [r - 0.09, w / 2], [r - 0.09, -w / 2]], s);
  g.m('iron'); g.c(1); g.rev([[r, -w / 2 - 0.005], [r, w / 2 + 0.005]], s);
  if (g.hi) { g.rev([[r, w / 2 + 0.005], [r - 0.015, w / 2 + 0.005]], s); }
  g.m('timber_dark'); g.rev([[0, -0.14], [0.09, -0.14], [0.12, -0.05], [0.12, 0.05], [0.08, 0.14], [0, 0.14]], g.seg(10, 5));
  g.pop();
  if (g.lo) return;
  g.m('timber'); const n = g.hi ? spokes : 6;
  for (let i = 0; i < n; i++) { const a = (i / n) * TAU; g.beam([Math.cos(a) * 0.1, Math.sin(a) * 0.1, 0], [Math.cos(a) * (r - 0.08), Math.sin(a) * (r - 0.08), 0], 0.045, 0.035, { ch: 0, skip: 'yY' }); }
}
/** two-wheeled farm cart, shafts toward +z resting on the ground */
export function cart(g, load) {
  const R = g.R, r = 0.68;
  for (const s of [-1, 1]) g.in(s * 0.85, r, 0, Math.PI / 2, () => wheel(g, r));
  g.m('iron'); g.rod([-0.85, r, 0], [0.85, r, 0], 0.04, 0.04, 6);
  g.push(); g.translate(0, r + 0.12, 0); g.rotateX(0.2);
  g.m('planks_grey'); g.c(0.85);
  g.b(-0.7, 0, -1.2, 0.7, 0.06, 1.2, { ch: 0.01, grain: true });
  for (const s of [-1, 1]) {
    g.m('timber'); g.beam([s * 0.5, -0.05, -1.25], [s * 0.42, -0.12, 3.1], 0.09, 0.1);
    g.m('planks_grey');
    if (g.hi) { for (let k = 0; k < 2; k++) g.b(s * 0.7 - 0.02, 0.1 + k * 0.24, -1.2, s * 0.7 + 0.02, 0.3 + k * 0.24, 1.2, { ch: 0, grain: true }); for (const z of [-1.15, -0.4, 0.4, 1.15]) { g.m('timber'); g.b(s * 0.74 - 0.03, -0.05, z - 0.03, s * 0.74 + 0.03, 0.62, z + 0.03, 0); } }
    else g.b(s * 0.7 - 0.02, 0.06, -1.2, s * 0.7 + 0.02, 0.55, 1.2, 0);
  }
  g.m('planks_grey'); g.b(-0.7, 0.06, 1.18, 0.7, 0.55, 1.22, { ch: 0, grain: true }); g.b(-0.7, 0.06, -1.22, 0.7, 0.4, -1.18, { ch: 0, grain: true });
  if (load === 'hay') { g.m('straw'); g.c(0.9); hayMound(g, 0, 0.06, 0, 0.85, 1.35, 1.0); }
  else if (load === 'logs') for (let i = 0; i < 9; i++) { const row = i < 5 ? 0 : i < 8 ? 1 : 2, k = i < 5 ? i - 2 : i < 8 ? i - 6 : 0; log(g, [k * 0.26, 0.19 + row * 0.22, -1.4 + R() * 0.2], [k * 0.26, 0.19 + row * 0.22, 1.0 + R() * 0.15], 0.13); }
  else if (load === 'sacks') for (let i = 0; i < 5; i++) { g.push(); g.transform([(i % 2 - 0.5) * 0.6, 0.25, -0.9 + i * 0.4], [1.4, R() - 0.5, 0]); sack(g, 1.1); g.pop(); }
  else if (load === 'barrels') for (let i = 0; i < 3; i++) g.in((i % 2 - 0.5) * 0.6, 0.06, -0.7 + i * 0.7, i, () => barrel(g, 0.28, 0.8));
  else if (load === 'pumpkins') for (let i = 0; i < 6; i++) pumpkin(g, (i % 2 - 0.5) * 0.65, 0.06, -0.8 + (i >> 1) * 0.75, 0.3 + R() * 0.08);
  g.pop();
}
export function hayMound(g, x, y, z, rx, rz, h) {
  const ph = g.R() * 9;
  g.surf(g.seg(14, 6), g.seg(6, 3), (u, v) => { const a = u * TAU, t = v * Math.PI / 2, k = 1 + 0.12 * noise2(Math.cos(a) * 1.5 + ph, Math.sin(a) * 1.5 + v * 2); const c = Math.cos(t) * (v === 1 ? 0 : 1); return [x + Math.cos(a) * rx * c * k * (1 + 0.1 * Math.sin(v * 3)), y + Math.sin(t) * h * k, z - Math.sin(a) * rz * c * k]; }, { wrap: true });
}
export function hayBale(g) {
  g.m('straw'); g.jit(0.1, 0.9);
  g.push(); g.translate(0, 0.6, -0.6); g.rotateX(Math.PI / 2);
  const s = g.seg(14, 7);
  g.rev(g.hi ? [[0, 0.03], [0.5, 0], [0.6, 0.08], [0.62, 0.6], [0.6, 1.12], [0.5, 1.2], [0, 1.17]] : [[0, 0], [0.6, 0], [0.6, 1.2], [0, 1.2]], s, { crease: 50 });
  g.pop();
}
export function pumpkin(g, x, y, z, r, o = {}) {
  const R = g.R, ribs = o.ribs || 10, sq = o.squash ?? R.range(0.68, 0.85), ph = R() * 6;
  g.m(o.mat || 'pumpkin'); const dirt = R(); const v = R.range(0.65, 1.0), gk = R.range(0.72, 1.0); g.uo = R() * 3;
  const nu = g.lo ? 7 : g.hi ? (r > 0.6 ? ribs * 4 : ribs * 2) : 10, nv = g.lo ? 3 : g.hi ? (r > 0.6 ? 10 : 6) : 4;
  const H = r * sq;
  g.surf(nu, nv, (u, vv) => {
    const a = u * TAU, t = lerp(-Math.PI / 2 + 0.25, Math.PI / 2 - 0.12, vv);
    const rib = g.hi ? 1 - 0.07 * Math.pow(Math.abs(Math.cos((a * ribs) / 2)), 6) - 0.03 * Math.cos(a * ribs) : 1;
    const lump = 1 + 0.05 * Math.sin(a * 2 + ph) + 0.03 * Math.sin(a * 3 + ph * 2);
    let rr = Math.cos(t) * r * rib * lump, yy = Math.sin(t) * H;
    yy -= H * 0.28 * smoothstep(0.9, 1.45, t); // dimple
    if (vv === 1) rr = r * 0.08;
    return [x + Math.cos(a) * rr, y + H * 0.92 + yy, z - Math.sin(a) * rr];
  }, { wrap: true, uv: (u, vv) => [u * r * 6 + g.uo, vv * r * 2.5], pv: (u, vv) => { g.ao(0.5 + 0.5 * smoothstep(0, 0.5, vv)); const k = v * (0.55 + 0.45 * smoothstep(0.05, 0.45 + dirt * 0.3, vv)); g.c(k, k * gk, k * 0.8); } });
  g.ao(1); g.uo = 0;
  if (!g.lo) {
    g.m('bark'); g.c(0.9, 1, 0.6); const top = y + H * 0.92 + H * 0.72, a = R() * 6;
    g.tube([[x, top - 0.02, z], [x, top + r * 0.25, z], [x + Math.cos(a) * r * 0.15, top + r * 0.42, z + Math.sin(a) * r * 0.15]], (t) => r * (0.13 - t * 0.05), { seg: 5, cap: true });
  }
  g.c(1);
}

/** Lantern head centred at origin-ish: base at y=0, ~0.5 tall. Returns light centre height. */
export function lantern(g, x, y, z, s = 1, grp = 0, o = {}) {
  keep(g, () => {
    g.push(); g.transform([x, y, z], o.yaw || 0, s);
    const n = o.n || 4, ph = n === 4 ? Math.PI / 4 : 0;
    g.c(1); g.ao(1);
    g.m(o.glow || 'lamp'); g.group = grp;
    g.rev([[0.11, 0.08], [0.16, 0.42]], n, { flat: true, ph });
    g.group = 0; g.m(o.metal || 'iron');
    if (g.lo) { g.rev([[0.2, 0.42], [0, 0.62]], n, { flat: true, ph }); g.pop(); return; }
    g.rev([[0.02, -0.04], [0.08, 0.02], [0.14, 0.08], [0.11, 0.09]], n, { flat: true, ph });
    g.rev([[0.15, 0.41], [0.22, 0.42], [0.2, 0.45], [0.07, 0.58], [0.06, 0.64], [0.09, 0.66], [0, 0.74]], n, { flat: true, ph });
    if (g.hi) {
      for (let i = 0; i < n; i++) { const a = ph + (i / n) * TAU; g.beam([Math.cos(a) * 0.115, 0.08, -Math.sin(a) * 0.115], [Math.cos(a) * 0.165, 0.42, -Math.sin(a) * 0.165], 0.022, 0.022, { ch: 0, skip: 'yY' }); }
      if (o.ring !== false) { g.push(); g.translate(0, 0.78, 0); g.rotateX(Math.PI / 2); g.torus(0, 0, 0, 0.045, 0.01, 8, 3); g.pop(); }
    }
    g.pop();
  });
  return [x, y + 0.25 * s, z];
}
export function scroll(g, cx, cy, r, a0, turns, dir = 1, th = 0.015, z = 0) {
  const pts = [], n = g.hi ? Math.ceil(turns * 12) : 6;
  for (let i = 0; i <= n; i++) { const t = i / n, a = a0 + dir * t * turns * TAU, rr = r * (1 - t * 0.8); pts.push([cx + Math.cos(a) * rr, cy + Math.sin(a) * rr, z]); }
  g.tube(pts, th, { seg: g.hi ? 4 : 3 });
  return pts;
}
/** wrought iron lamp post; arm reaches toward +z. returns lamp position */
export function lampPost(g, grp, h = 3.2) {
  g.m('iron'); g.c(1);
  g.rev(g.hi ? [[0.16, -0.4], [0.16, 0.15], [0.11, 0.25], [0.09, 0.7], [0.12, 0.75], [0.06, 0.85], [0.045, h], [0.07, h + 0.03], [0, h + 0.2]] : [[0.13, -0.4], [0.05, 0.8], [0.04, h]], g.seg(8, 4));
  return lampArm(g, grp, h);
}
function lampArm(g, grp, h) {
  const arm = spline([[0, h - 0.5, 0], [0, h - 0.05, 0.12], [0, h + 0.08, 0.45], [0, h - 0.02, 0.7]], g.seg(8, 3));
  g.tube(arm, 0.025, { seg: g.seg(5, 3) });
  if (g.hi) { g.push(); g.rotateY(-Math.PI / 2); scroll(g, 0.2, h - 0.22, 0.16, Math.PI, 1.2, -1, 0.014); g.pop(); }
  return lantern(g, 0, h - 0.86, 0.68, 1.05, grp);
}
/** rustic timber post with hanging lantern toward +z */
export function woodLamp(g, grp, h = 2.9) {
  g.m('timber_grey'); g.jit(0.1, 0.8);
  g.beam([0, -0.6, 0], [0.03, h + 0.15, 0], 0.16, 0.16, { rough: 1 });
  g.beam([0, h - 0.1, -0.15], [0, h - 0.05, 0.85], 0.1, 0.12);
  if (!g.lo) g.beam([0, h - 0.7, 0.05], [0, h - 0.12, 0.55], 0.07, 0.07);
  g.m('iron'); g.c(1); if (!g.lo) g.rod([0, h - 0.1, 0.72], [0, h - 0.3, 0.72], 0.012, 0.012, 4);
  return lantern(g, 0, h - 1.08, 0.72, 1.0, grp);
}
export function wallLamp(g, x, y, z, grp) {
  keep(g, () => {
    g.m('iron'); g.c(1);
    if (!g.lo) { g.b(x - 0.05, y - 0.25, z, x + 0.05, y + 0.1, z + 0.03, 0); g.rod([x, y, z], [x, y + 0.05, z + 0.5], 0.018, 0.018, 4); g.rod([x, y - 0.22, z], [x, y + 0.03, z + 0.32], 0.014, 0.014, 4); }
    lantern(g, x, y - 0.68, z + 0.48, 0.85, grp);
  });
  return [x, y - 0.47, z + 0.48];
}

export function bench(g, w = 1.8, o = {}) {
  const hw = w / 2;
  g.m(o.frame || 'iron'); g.c(1);
  for (const s of [-1, 1]) {
    const x = s * (hw - 0.15);
    if (o.wood) { g.m('timber'); g.b(x - 0.05, -0.3, -0.22, x + 0.05, 0.42, 0.22, 0.01); g.beam([x, 0.3, -0.2], [x, 0.95, -0.32], 0.08, 0.08); continue; }
    if (g.hi) {
      g.tube(spline([[x, -0.2, 0.25], [x, 0.2, 0.2], [x, 0.42, 0.22], [x, 0.42, -0.2], [x, 0.7, -0.28], [x, 0.95, -0.36]], 10), 0.025, { seg: 5 });
      g.tube([[x, -0.2, -0.28], [x, 0.42, -0.18]], 0.025, { seg: 5 });
      g.tube(spline([[x, 0.42, 0.2], [x, 0.62, 0.26], [x, 0.66, 0.1], [x, 0.64, -0.26]], 6), 0.022, { seg: 5 });
    } else { g.b(x - 0.03, -0.2, -0.25, x + 0.03, 0.42, 0.25, 0); g.beam([x, 0.4, -0.2], [x, 0.95, -0.35], 0.05); }
  }
  g.m(o.mat || 'timber'); g.jit(0.1, 0.85);
  if (g.hi) {
    for (let i = 0; i < 4; i++) { g.shift(); g.b(-hw, 0.42, -0.2 + i * 0.115, hw, 0.455, -0.2 + i * 0.115 + 0.1, { ch: 0.008, grain: true }); }
    for (let i = 0; i < 3; i++) { const y = 0.56 + i * 0.14, z = -0.215 - i * 0.035; g.push(); g.translate(0, y, z); g.rotateX(-0.25); g.shift(); g.b(-hw, 0, 0, hw, 0.11, 0.03, { ch: 0.008, grain: true }); g.pop(); }
  } else { g.b(-hw, 0.41, -0.2, hw, 0.46, 0.25, 0); g.beam([-hw, 0.75, -0.26], [hw, 0.75, -0.26], 0.04, 0.36); }
}
export function table(g, w = 1.8, d = 0.8, h = 0.78) {
  g.m('planks'); g.jit(0.1, 0.85);
  g.b(-w / 2, h - 0.06, -d / 2, w / 2, h, d / 2, { ch: 0.015, grain: true });
  g.m('timber');
  for (const s of [-1, 1]) { const x = s * (w / 2 - 0.25); g.beam([x, 0, -d / 2 + 0.05], [x, h - 0.06, 0.1], 0.07); g.beam([x, 0, d / 2 - 0.05], [x, h - 0.06, -0.1], 0.07); }
  g.beam([-w / 2 + 0.25, h * 0.45, 0], [w / 2 - 0.25, h * 0.45, 0], 0.07);
}
export function bucket(g, x = 0, y = 0, z = 0, s = 1) {
  g.m('planks'); g.c(0.8); g.rev([[0.13 * s, 0], [0.17 * s, 0.3 * s], [0.15 * s, 0.3 * s], [0.12 * s, 0.05 * s], [0, 0.05 * s]], g.seg(10, 6), { x, y, z });
  if (g.hi) { g.m('iron'); g.c(1); g.rev([[0.142 * s, 0.06 * s], [0.148 * s, 0.1 * s]], 10, { x, y, z }); g.rev([[0.165 * s, 0.22 * s], [0.17 * s, 0.26 * s]], 10, { x, y, z });
    const p = []; for (let i = 0; i <= 8; i++) { const a = (i / 8) * Math.PI; p.push([x + Math.cos(a) * 0.17 * s, y + 0.28 * s + Math.sin(a) * 0.16 * s, z + Math.sin(a) * 0.05]); } g.tube(p, 0.008, { seg: 3 }); }
}
export function pot(g, x, y, z, r = 0.15, h = r * 1.1, soil = true) {
  g.m('terracotta'); g.jit(0.15, 0.85);
  const s = g.seg(10, 5);
  if (g.hi) g.rev([[r * 0.65, 0], [r * 0.92, h * 0.78], [r * 1.05, h * 0.8], [r * 1.05, h], [r * 0.9, h], [r * 0.88, h * 0.85]], s, { x, y, z });
  else g.rev([[r * 0.65, 0], [r, h]], s, { x, y, z });
  if (soil && !g.lo) { g.m('soil'); g.c(0.8); g.rev([[r * 0.9, h * (g.hi ? 0.86 : 0.98)], [0, h * (g.hi ? 0.9 : 1)]], s, { x, y, z }); }
  g.c(1);
}
export function cauldron(g, x, y, z, r = 0.4) {
  g.m('iron'); g.c(0.8);
  g.rev([[0, 0.05 * r], [0.5 * r, 0.1 * r], [0.9 * r, 0.4 * r], [r, 0.8 * r], [0.85 * r, 1.25 * r], [0.92 * r, 1.35 * r], [0.8 * r, 1.35 * r], [0.78 * r, 1.1 * r]], g.seg(14, 6), { x, y, z, crease: 60 });
  g.m('dark'); g.rev([[0.8 * r, 1.1 * r], [0, 1.1 * r]], 8, { x, y, z });
  if (g.hi) { g.m('iron'); for (let i = 0; i < 3; i++) { const a = i * 2.09; g.rod([x + Math.cos(a) * r * 0.6, y + r * 0.3, z + Math.sin(a) * r * 0.6], [x + Math.cos(a) * r * 0.75, y - 0.02, z + Math.sin(a) * r * 0.75], r * 0.08, r * 0.05, 5); } }
  g.c(1);
}
export function barrow(g) {
  g.in(0, 0.22, 0.75, Math.PI / 2, () => wheel(g, 0.22, 8, 0.06));
  g.m('timber'); for (const s of [-1, 1]) { g.beam([s * 0.08, 0.22, 0.78], [s * 0.3, 0.62, -0.9], 0.05, 0.06); g.beam([s * 0.24, 0, -0.35], [s * 0.24, 0.48, -0.35], 0.05); }
  g.m('planks_grey'); g.c(0.85);
  const A = [[-0.25, 0.42, 0.4], [0.25, 0.42, 0.4], [0.25, 0.5, -0.4], [-0.25, 0.5, -0.4]], B = [[-0.4, 0.78, 0.65], [0.4, 0.78, 0.65], [0.38, 0.8, -0.5], [-0.38, 0.8, -0.5]];
  for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; g.q(A[i], A[j], B[j], B[i]); g.q(A[j], A[i], B[i], B[j]); }
  g.m('soil'); g.surf(4, 4, (u, v) => [lerp(-0.36, 0.36, u), 0.7 + Math.sin(u * Math.PI) * Math.sin(v * Math.PI) * 0.18, lerp(0.58, -0.46, v)]);
}
export function trough(g, w = 2) {
  g.m('trim_dark'); g.c(0.9); const hw = w / 2;
  g.b(-hw, -0.2, 0.25, hw, 0.6, 0.37); g.b(-hw, -0.2, -0.37, hw, 0.6, -0.25); g.b(-hw, -0.2, -0.25, -hw + 0.12, 0.6, 0.25); g.b(hw - 0.12, -0.2, -0.25, hw, 0.6, 0.25);
  g.m('water_dark'); g.q([-hw + 0.1, 0.5, 0.26], [hw - 0.1, 0.5, 0.26], [hw - 0.1, 0.5, -0.26], [-hw + 0.1, 0.5, -0.26]);
}
export function rock(g, x, y, z, r, sy = 0.65, seed = g.R() * 50, sx = 1) {
  g.m('fieldstone'); g.jit(0.15, 0.85);
  const nu = g.seg(r > 1 ? 12 : 8, 5), nv = g.seg(r > 1 ? 7 : 5, 3);
  g.surf(nu, nv, (u, v) => {
    const a = u * TAU, t = lerp(-0.5, Math.PI / 2, v), c = v === 1 ? 0 : Math.cos(t);
    const dx = Math.cos(a), dz = -Math.sin(a);
    const k = 1 + 0.28 * noise2(dx * 1.1 + seed + v, dz * 1.1 + v * 1.7) + 0.1 * noise2(dx * 3 + seed, dz * 3 + v * 4);
    return [x + dx * c * r * k * sx, y + Math.sin(t) * r * sy * k, z + dz * c * r * k];
  }, { wrap: true });
}
export function signpost(g, arms) {
  g.m('timber_grey'); g.c(0.85); g.beam([0, -0.5, 0], [0, 2.7, 0], 0.14, 0.14, { rough: 0.6 });
  g.rev([[0.11, 2.7], [0, 2.85]], 4, { flat: true, ph: Math.PI / 4 });
  arms.forEach(([name, yaw], i) => {
    g.push(); g.transform([0, 2.4 - i * 0.3, 0], yaw);
    // arm extends along +x
    g.m('timber'); g.c(0.8);
    g.slab([[0.05, -0.12], [1.0, -0.12], [1.15, 0], [1.0, 0.12], [0.05, 0.12]], -0.02, 0.02, { swap: true });
    if (!g.lo) { g.m('sign'); g.c(1); g.decal('sign_' + name, 0.1, -0.105, 1.0, 0.105, 0.023); g.push(); g.rotateY(Math.PI); g.decal('sign_' + name, -1.0, -0.105, -0.1, 0.105, 0.023); g.pop(); }
    g.pop();
  });
}
export function signBoard(g, name, cx, cy, w, z = 0, o = {}) {
  const A = ATLAS[name.includes('_') && ATLAS[name] ? name : 'sign_' + name], key = ATLAS[name] ? name : 'sign_' + name, h = o.h || w / A.aspect;
  keep(g, () => {
    g.m(o.frame || 'timber_dark'); g.c(0.9); g.ao(1);
    g.b(cx - w / 2 - 0.05, cy - h / 2 - 0.05, z - 0.05, cx + w / 2 + 0.05, cy + h / 2 + 0.05, z, { ch: 0.015, grain: true });
    if (!g.lo || o.always) { g.m('sign'); g.c(1); g.decal(key, cx - w / 2, cy - h / 2, cx + w / 2, cy + h / 2, z + 0.006); }
  });
}
/** hanging shop sign projecting along +z from the wall at origin */
export function hangingSign(g, name, x, y, z, s = 0.8) {
  keep(g, () => {
    g.push(); g.translate(x, y, z);
    g.m('iron'); g.c(1); g.ao(1);
    g.rod([0, 0, 0], [0, 0, s + 0.35], 0.02, 0.02, 4);
    if (g.hi) { g.rod([0, -0.5, 0], [0, 0, 0.45], 0.015, 0.015, 4); g.push(); g.rotateY(-Math.PI / 2); scroll(g, 0.14, -0.14, 0.11, Math.PI, 1.1, -1, 0.012); g.pop(); for (const k of [0.35, s + 0.15]) g.rod([0, 0, k], [0, -0.12, k], 0.008, 0.008, 3); }
    g.rotateY(Math.PI / 2); // now local -x... after +90 yaw local +x -> -z
    const cx = -(0.25 + s / 2);
    g.m('timber_dark'); g.b(cx - s / 2, -0.12 - s, -0.025, cx + s / 2, -0.12, 0.025, 0.01);
    if (!g.lo) { g.m('sign'); g.c(1); g.decal('hang_' + name, cx - s / 2 + 0.03, -0.09 - s, cx + s / 2 - 0.03, -0.15, 0.03); g.rotateY(Math.PI); g.decal('hang_' + name, -cx - s / 2 + 0.03, -0.09 - s, -cx + s / 2 - 0.03, -0.15, 0.03); }
    g.pop();
  });
}

// ------------------------------------------------------------------ planting
export function bush(g, x, y, z, r, o = {}) {
  const R = g.R, mat = o.mat || 'shrub', cell = o.cell || 'broad', sy = o.sy ?? 0.8;
  keep(g, () => {
    const n = g.lo ? 3 : g.hi ? Math.round(10 + r * 10) : 6;
    if (!o.nocore) { g.m('hedge_core'); g.c(1); g.ao(0.6); g.ball(x, y + r * sy * 0.75, z, r * 0.62, 7, sy); }
    g.m(mat); const c = [x, y + r * sy * 0.7, z];
    const nf = (p) => norm([p[0] - c[0], (p[1] - c[1]) / sy + r * 0.35, p[2] - c[2]]);
    for (let i = 0; i < n; i++) {
      const a = R() * TAU, e = Math.acos(1 - R() * 1.25), d = [Math.cos(a) * Math.sin(e), Math.cos(e), Math.sin(a) * Math.sin(e)];
      const p = [c[0] + d[0] * r * 0.7, c[1] + d[1] * r * sy * 0.7, c[2] + d[2] * r * 0.7];
      const s = r * (g.hi ? R.range(0.45, 0.65) : 0.85);
      let [t, b] = basis(norm(add(d, [R() - 0.5, R() - 0.5, R() - 0.5])));
      const v = R.range(0.8, 1.1); g.c(v, v, v); g.ao(clamp(0.55 + d[1] * 0.5, 0.4, 1));
      g.anim(o.anim || AN.SWAY, R() * 50, o.amp ?? 0.6);
      g.card(cell === 'broad' && i % 2 ? 'broad2' : cell, p, mul(t, s), mul(b, s), nf, 0.5, 1);
    }
    g.still(); g.w(0);
  });
}
export function tuft(g, x, y, z, s = 0.6, mat = 'grass', cell = 'grass') {
  keep(g, () => {
    g.m(mat); const v = g.R.range(0.8, 1.1); g.c(v, v, v); g.anim(AN.SWAY, g.R() * 50, 0.8); g.cardAO = 0.5;
    const a0 = g.R() * 3;
    for (let i = 0; i < (g.hi ? 3 : 2); i++) { const a = a0 + i * (g.hi ? 1.047 : 1.57); g.card(cell, [x, y + s * 0.45, z], [Math.cos(a) * s * 0.6, 0, Math.sin(a) * s * 0.6], [0, s * 0.5, 0], [0, 1, 0], 0, 1); }
    g.cardAO = 0; g.still();
  });
}
/** ivy patch on a wall in local XY (facing +z) */
export function ivy(g, cx, y0, w, h, o = {}) {
  if (g.lo) return;
  keep(g, () => {
    const R = rng(Math.floor(cx * 100 + w * 37 + h * 11)), n = Math.round(w * h * (g.hi ? 5 : 1.6));
    g.m(o.mat || 'ivy'); const ph = R() * 10;
    for (let i = 0; i < n; i++) {
      const v = Math.pow(R(), 1.3), spread = w * 0.5 * (1 - v * 0.75) * (0.7 + 0.5 * noise2(v * 3 + ph, 1));
      const x = cx + (R() * 2 - 1) * spread + noise2(v * 2, ph) * w * 0.3, y = y0 + v * h;
      if (o.avoid && o.avoid.some((q) => x > q.x0 - 0.1 && x < q.x1 + 0.1 && y > q.y0 - 0.1 && y < q.y1 + 0.1)) continue;
      const s = (g.hi ? 0.42 : 0.75) * (1 - v * 0.4) * R.range(0.7, 1.2), a = R() * 6, z = (o.z || 0) + 0.04 + R() * 0.12;
      const k = R.range(0.75, 1.1); g.c(k, k, k); g.ao(0.7 + R() * 0.3);
      g.anim(AN.SWAY, R() * 50, 0.15);
      g.card('ivy', [x, y, z], [Math.cos(a) * s, Math.sin(a) * s, (R() - 0.5) * 0.15], [-Math.sin(a) * s, Math.cos(a) * s, (R() - 0.5) * 0.15], norm([(R() - 0.5) * 0.6, 0.5, 1]), 0.3, 1);
    }
    g.still();
  });
}
export function hedge(g, pts, h = 1.4, w = 1.0, o = {}) {
  // pts: [[x,y,z],...] along ground
  keep(g, () => {
    const R = g.R;
    g.m('hedge_core'); g.c(1); g.ao(0.8);
    const hw = w / 2;
    g.sweep(pts, [[hw * 0.8, -0.3], [hw, h * 0.5], [hw * 0.8, h * 0.88], [hw * 0.3, h], [-hw * 0.3, h], [-hw * 0.8, h * 0.88], [-hw, h * 0.5], [-hw * 0.8, -0.3]], { caps: true, scale: (t, i) => 1 + 0.06 * Math.sin(i * 1.7) });
    if (g.lo) return;
    g.m(o.mat || 'hedge');
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1], L = dist(a, b), d = norm(sub(b, a)), s = [d[2], 0, -d[0]];
      const n = Math.ceil(L * (g.hi ? 5 : 1.5) * h);
      for (let k = 0; k < n; k++) {
        const p = mix3(a, b, R()), side = R() < 0.5 ? -1 : 1, top = R() < 0.3;
        const off = top ? (R() - 0.5) * w : side * hw * R.range(0.85, 1.1), yy = top ? h * R.range(0.92, 1.05) : R.range(0.15, 1) * h;
        const c = [p[0] + s[0] * off, p[1] + yy, p[2] + s[2] * off], sz = g.hi ? R.range(0.3, 0.45) : 0.7, an = R() * 6;
        const nn = top ? [0, 1, 0] : norm([s[0] * side, 0.5, s[2] * side]);
        const [t, bb] = basis(norm(add(nn, [(R() - 0.5), (R() - 0.5) * 0.5, (R() - 0.5)])));
        const r1 = add(mul(t, Math.cos(an) * sz), mul(bb, Math.sin(an) * sz)), r2 = add(mul(t, -Math.sin(an) * sz), mul(bb, Math.cos(an) * sz));
        g.ao(0.6 + 0.4 * (yy / h)); const v = R.range(0.8, 1.1); g.c(v, v, v);
        g.anim(AN.SWAY, R() * 50, 0.25); g.card(o.cell || 'broad', c, r1, r2, nn, 0.5, 1);
      }
    }
    g.still();
  });
}

// ------------------------------------------------------------------ linear structures in world space
function resample(S, pts, step) {
  const out = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(L / step));
    for (let k = 0; k < n; k++) out.push([lerp(a[0], b[0], k / n), lerp(a[1], b[1], k / n)]);
  }
  out.push(pts[pts.length - 1]);
  return out.map(([x, z]) => [x, S.H(x, z), z]);
}

/** Post-and-rail fence along world XZ points. o: {h, rails, gap(x,z)->bool skip, style:'rail'|'picket'|'estate', mat} */
export function fence(S, pts, o = {}) {
  const h = o.h ?? 1.25, step = o.step ?? 2.6, P = resample(S, pts, step), R = rng(Math.floor(pts[0][0] * 10 + pts[0][1]));
  const rails = o.rails ?? 3, mat = o.mat || 'timber_grey', style = o.style || 'rail';
  const posts = P.map((p) => ({ p, lean: [(R() - 0.5) * 0.12 * (o.rough ?? 1), (R() - 0.5) * 0.12 * (o.rough ?? 1)], dh: (R() - 0.5) * 0.15 * (o.rough ?? 1), skip: R() < (o.broken || 0) }));
  for (let i = 0; i < P.length - 1; i++) {
    const A = posts[i], B = posts[i + 1], a = A.p, b = B.p, mx = (a[0] + b[0]) / 2, mz = (a[2] + b[2]) / 2;
    if (o.gap && o.gap(mx, mz)) continue;
    if (o.avoidPaths !== false && S.clear(mx, mz) < 0.8) continue;
    if (o.collide !== false) S.col(S.ctx.collision.addWall([a[0], a[2]], [b[0], b[2]], Math.min(a[1], b[1]) - 0.5, Math.max(a[1], b[1]) + h, 0.2, { tag: 'grounds:fence' }));
    const last = i === P.length - 2 || (o.gap && o.gap((b[0] + P[i + 2][0]) / 2, (b[2] + P[i + 2][2]) / 2)) || (o.avoidPaths !== false && S.clear((b[0] + P[i + 2][0]) / 2, (b[2] + P[i + 2][2]) / 2) < 0.8);
    S.chunk(mx, mz, (g, l) => {
      if (l === 2 && !o.far) return;
      if (l === 2) {
        g.m(style === 'estate' ? 'iron' : mat); g.c(0.8);
        const t = mul(norm([b[0] - a[0], 0, b[2] - a[2]]), 0.1), up = (p, y) => [p[0], p[1] + y, p[2]];
        for (const f of [1, -1]) {
          const q = (p0, p1, p2, p3) => (f > 0 ? g.q(p0, p1, p2, p3) : g.q(p1, p0, p3, p2));
          for (const k of [0.4, 0.85]) q(up(a, h * k - 0.08), up(b, h * k - 0.08), up(b, h * k + 0.08), up(a, h * k + 0.08));
          q(sub(a, t), add(a, t), up(add(a, t), h), up(sub(a, t), h));
        }
        return;
      }
      const top = (Q) => [Q.p[0] + Q.lean[0], Q.p[1] + h + Q.dh, Q.p[2] + Q.lean[1]];
      const d = norm([b[0] - a[0], 0, b[2] - a[2]]), nrm = [-d[2], 0, d[0]];
      if (style === 'estate') {
        g.m('iron'); g.c(1);
        for (const Q of last ? [A, B] : [A]) g.beam([Q.p[0], Q.p[1] - 0.4, Q.p[2]], [Q.p[0], Q.p[1] + h + 0.1, Q.p[2]], 0.07);
        for (let k = 0; k < 4; k++) { const y = 0.3 + k * (h - 0.35) / 3; if (l && k % 2) continue; g.beam([a[0], a[1] + y, a[2]], [b[0], b[1] + y, b[2]], 0.025, 0.05, { ch: 0, skip: 'yY' }); }
        return;
      }
      g.m(mat);
      for (const Q of last ? [A, B] : [A]) {
        g.jit(0.15, 0.82); const t = top(Q);
        if (o.round) g.rod([Q.p[0], Q.p[1] - 0.5, Q.p[2]], t, 0.09, 0.075, 6, true);
        else g.beam([Q.p[0], Q.p[1] - 0.5, Q.p[2]], t, o.pw || 0.14, o.pw || 0.14, { ch: 0.02, skip: 'y' });
      }
      if (A.skip && B.skip) return;
      for (let k = 0; k < rails; k++) {
        const f = rails === 1 ? 0.8 : lerp(0.35, 0.9, k / (rails - 1)) ;
        const pa = mad(mix3(a, top(A), f), nrm, 0.09), pb = mad(mix3(b, top(B), f), nrm, 0.09);
        if (A.skip && k === rails - 1) { pb[1] = b[1] + 0.05; }
        g.jit(0.15, 0.85);
        const e0 = mad(pa, d, -0.08), e1 = mad(pb, d, 0.08);
        if (o.round) g.rod(e0, e1, 0.05, 0.045, 5); else g.beam(e0, e1, 0.05, o.rh || 0.13, { ch: 0, skip: 'yY' });
      }
      if (style === 'picket' && l === 0) {
        const L = dist(a, b), n = Math.floor(L / 0.16);
        for (let k = 0; k < n; k++) { const p = mad(mix3(a, b, (k + 0.5) / n), nrm, 0.13); g.jit(0.15, 0.85); const hh = h * (0.85 + g.R() * 0.15); g.beam([p[0], p[1] - 0.05, p[2]], [p[0] + (g.R() - 0.5) * 0.04, p[1] + hh, p[2]], 0.025, 0.09, { ch: 0, up: d }); }
      }
    }, o.far ? 'misc' : 'small');
  }
  return P;
}

/** Five-bar field gate from a to b (world xz), swung open by `open` radians about a. */
export function fieldGate(g, a, b, open = 0, h = 1.25) {
  const L = Math.hypot(b[0] - a[0], b[2] - a[2]), yaw = Math.atan2(-(b[2] - a[2]), b[0] - a[0]);
  keep(g, () => {
    g.m('timber_grey'); g.c(0.8);
    for (const p of [a, b]) g.beam([p[0], p[1] - 0.5, p[2]], [p[0], p[1] + h + 0.25, p[2]], 0.22, 0.22, { rough: 0.7 });
    g.push(); g.transform([a[0], a[1], a[2]], yaw + open);
    g.beam([0.18, 0.1, 0], [0.18, h, 0], 0.1, 0.1); g.beam([L - 0.18, 0.15, 0], [L - 0.18, h - 0.05, 0], 0.08, 0.08);
    for (let i = 0; i < 5; i++) { const y = 0.22 + (i / 4) * (h - 0.3) ; if (g.lo && i % 2) continue; g.beam([0.18, y, 0], [L - 0.18, y, 0], 0.04, i === 4 ? 0.12 : 0.08, { ch: 0 }); }
    g.beam([0.2, 0.22, 0.04], [L * 0.6, h - 0.1, 0.04], 0.04, 0.09, { ch: 0 }); g.beam([L * 0.6, 0.2, 0.0], [L * 0.6, h - 0.08, 0], 0.07, 0.05, { ch: 0 });
    g.pop();
  });
}

/** Drystone dyke along world XZ points. */
export function drystone(S, pts, o = {}) {
  const h = o.h ?? 1.2, P = resample(S, pts, 2), R = rng(Math.floor(pts[0][0] * 7 + pts[0][1] * 3)), seed = R() * 100;
  const wb = o.w ?? 0.85, wt = wb * 0.55, mat = o.mat || 'drystone';
  // split into runs
  const runs = []; let cur = [];
  P.forEach((p, i) => { const bad = (o.gap && o.gap(p[0], p[2])) || (o.avoidPaths !== false && S.clear(p[0], p[2]) < 1.0) || p[1] < 0.3; if (bad) { if (cur.length > 1) runs.push(cur); cur = []; } else cur.push(p); });
  if (cur.length > 1) runs.push(cur);
  for (const run of runs) {
    for (let s0 = 0; s0 < run.length - 1; s0 += 12) {
      const seg = run.slice(s0, Math.min(run.length, s0 + 13)); if (seg.length < 2) continue;
      const first = s0 === 0, lastS = s0 + 13 >= run.length;
      for (let i = 0; i < seg.length - 1; i += 3) { const a = seg[i], b = seg[Math.min(seg.length - 1, i + 3)]; S.col(S.ctx.collision.addWall([a[0], a[2]], [b[0], b[2]], Math.min(a[1], b[1]) - 1, Math.max(a[1], b[1]) + h, wb * 0.8, { tag: 'grounds:wall' })); }
      const mid = seg[seg.length >> 1];
      S.chunk(mid[0], mid[2], (g, l) => {
        const Q = l === 2 ? seg.filter((_, i) => i % 3 === 0 || i === seg.length - 1) : seg;
        const hh = (p) => h * (1 + 0.08 * noise2(p[0] * 0.15 + seed, p[2] * 0.15)) - (o.ruin ? o.ruin * h * smoothstep(0.1, 0.5, noise2(p[0] * 0.08 + seed, p[2] * 0.08)) : 0);
        const side = Q.map((p, i) => { const a = Q[Math.max(0, i - 1)], b = Q[Math.min(Q.length - 1, i + 1)], d = norm([b[0] - a[0], 0, b[2] - a[2]]); return [-d[2], 0, d[0]]; });
        let acc = [0]; for (let i = 1; i < Q.length; i++) acc.push(acc[i - 1] + dist(Q[i], Q[i - 1]));
        g.m(mat); g.c(o.tint ?? 0.95);
        const bodyH = (p) => hh(p) - (l === 0 && !o.coped ? 0.22 : 0);
        for (const sd of [1, -1]) {
          const base = g.vcount, rows = l === 0 ? 3 : 1;
          Q.forEach((p, i) => {
            const H = bodyH(p);
            for (let r = 0; r <= rows; r++) {
              const t = r / rows, w = lerp(wb, wt, t) / 2 + (l === 0 && r > 0 && r < rows ? 0.04 * noise2(acc[i] + s0, r + sd) : 0), y = lerp(-0.6, H, r === 0 ? 0 : lerp(0.6 / (H + 0.6), 1, t) );
              const n = norm([side[i][0] * sd, 0.18, side[i][2] * sd]);
              g.ao(r === 0 ? 0.6 : 1);
              g.vertex(p[0] + side[i][0] * sd * w, p[1] + y, p[2] + side[i][2] * sd * w, n[0], n[1], n[2], (acc[i] + s0 * 2) * sd, y + p[1] * 0);
            }
          });
          g.ao(1);
          const W = rows + 1;
          for (let i = 0; i < Q.length - 1; i++) for (let r = 0; r < rows; r++) { const a = base + i * W + r; if (sd < 0) g.quadIdx(a, a + 1, a + W + 1, a + W); else g.quadIdx(a, a + W, a + W + 1, a + 1); }
        }
        // top
        const tp = (i, sd, up = 0) => { const p = Q[i]; return [p[0] + side[i][0] * sd * wt / 2, p[1] + bodyH(p) + up, p[2] + side[i][2] * sd * wt / 2]; };
        for (let i = 0; i < Q.length - 1; i++) g.qo(tp(i, 1), tp(i + 1, 1), tp(i + 1, -1), tp(i, -1), [0, 1, 0]);
        for (const [i, on, dir] of [[0, first, -1], [Q.length - 1, lastS, 1]]) if (on) {
          const p = Q[i], s = side[i], d = [s[2] * dir, 0, -s[0] * dir];
          g.qo([p[0] + s[0] * wb / 2, p[1] - 0.6, p[2] + s[2] * wb / 2], [p[0] - s[0] * wb / 2, p[1] - 0.6, p[2] - s[2] * wb / 2], tp(i, -1), tp(i, 1), d);
        }
        if (o.coped) { if (l < 2) { g.m(o.coped); g.sweep(Q.map((p) => [p[0], p[1] + hh(p), p[2]]), [[wt / 2 + 0.06, -0.05], [wt / 2 + 0.06, 0.08], [0, 0.2], [-wt / 2 - 0.06, 0.08], [-wt / 2 - 0.06, -0.05]]); } return; }
        if (l === 0 && o.lite) {
          // cheaper serrated coping for long rural runs
          g.m('fieldstone'); g.c(0.8);
          for (let i = 0; i < Q.length - 1; i++) {
            const a = Q[i], b = Q[i + 1], s = side[i], n = 7, ha = bodyH(a), hb = bodyH(b);
            let prev = null;
            for (let k = 0; k <= n * 2; k++) {
              const t = k / (n * 2), c = mix3(a, b, t), y = c[1] + lerp(ha, hb, t) - 0.03, ch = k % 2 ? 0.3 + 0.08 * Math.sin(c[0] * 3.1 + c[2]) : 0.14, w = wt / 2;
              const cur = [[c[0] + s[0] * w, y, c[2] + s[2] * w], [c[0] + s[0] * w * 0.7, y + ch, c[2] + s[2] * w * 0.7], [c[0] - s[0] * w * 0.7, y + ch, c[2] - s[2] * w * 0.7], [c[0] - s[0] * w, y, c[2] - s[2] * w]];
              if (prev) { g.qo(prev[0], cur[0], cur[1], prev[1], s); g.qo(prev[1], cur[1], cur[2], prev[2], [0, 1, 0]); g.qo(prev[2], cur[2], cur[3], prev[3], mul(s, -1)); }
              prev = cur;
            }
          }
          return;
        }
        if (l === 0) {
          // upright coping stones and a few proud face stones
          g.m('fieldstone');
          for (let i = 0; i < Q.length - 1; i++) {
            const a = Q[i], b = Q[i + 1], L = acc[i + 1] - acc[i], d = norm(sub(b, a)), s = side[i];
            let t = 0;
            while (t < L) {
              const th = o.lite ? g.R.range(0.2, 0.34) : g.R.range(0.13, 0.24), c = mix3(a, b, (t + th / 2) / L), ch = g.R.range(0.2, 0.34), cw = wt * g.R.range(0.95, 1.2), y = c[1] + lerp(bodyH(a), bodyH(b), t / L) - 0.04;
              const X = norm([d[0], 0, d[2]]), tilt = 0.25 + (g.R() - 0.5) * 0.3, Y = norm([X[0] * tilt, 1, X[2] * tilt]), Z = cross(X, Y), X2 = cross(Y, Z);
              g.frame([c[0], y, c[2]], X2, Y, Z); g.jit(0.2, 0.8);
              const k = g.R.range(0.6, 0.95), e = th / 2 - 0.008;
              // tapered slab, 5 faces
              const A = [-e, 0, -cw / 2], B = [e, 0, -cw / 2], C = [e, 0, cw / 2], D = [-e, 0, cw / 2], A2 = [-e * 0.8, ch, -cw / 2 * k], B2 = [e * 0.8, ch * 0.95, -cw / 2 * k], C2 = [e * 0.8, ch, cw / 2 * k], D2 = [-e * 0.8, ch * 0.9, cw / 2 * k];
              g.q(D, C, C2, D2); g.q(B, A, A2, B2); g.q(C, B, B2, C2); g.q(A, D, D2, A2); g.q(D2, C2, B2, A2);
              g.pop(); t += th;
            }
            for (let k = 0; k < (o.lite ? 0 : 3); k++) {
              const sd = k % 2 ? 1 : -1, f = g.R.range(0.1, 0.85), c = mix3(a, b, g.R()), H = bodyH(a), w = lerp(wb, wt, f) / 2;
              const X = norm([d[0] * -sd, 0, d[2] * -sd]), Z = [s[0] * sd, 0, s[2] * sd], X3 = cross([0, 1, 0], Z);
              g.frame([c[0] + Z[0] * w, c[1] + f * H, c[2] + Z[2] * w], X3, [0, 1, 0], Z); g.jit(0.2, 0.8);
              const sw = g.R.range(0.15, 0.3), sh = g.R.range(0.06, 0.11), pr = g.R.range(0.03, 0.07);
              const F4 = [[-sw * 0.8, -sh * 0.7, pr], [sw * 0.8, -sh * 0.8, pr], [sw * 0.75, sh * 0.7, pr], [-sw * 0.7, sh * 0.8, pr]], B4 = [[-sw, -sh, -0.08], [sw, -sh, -0.08], [sw, sh, -0.08], [-sw, sh, -0.08]];
              g.q(...F4); for (let e = 0; e < 4; e++) g.q(B4[e], B4[(e + 1) % 4], F4[(e + 1) % 4], F4[e]);
              g.pop();
            }
          }
        }
      }, o.kind || 'misc');
    }
  }
}

/** Ground-hugging decal patch (soil, gravel, cobble) with a ragged, sunken rim. */
export function patch(g, S, F, cx, cz, rx, rz, o = {}) {
  const n = o.n || (g.hi ? 20 : 10), rings = g.hi ? (o.rings || 5) : 2, seed = o.seed ?? cx * 0.37 + cz, lift = o.lift ?? 0.06, rag = o.rag ?? 0.18, sq = o.square || 0;
  const H = (x, z) => (F ? S.Hd(F.wx(x, z), F.wz(x, z)) - F.y : S.Hd(x, z));
  g.m(o.mat || 'earth'); g.c(o.tint ?? 1);
  g.surf(n, rings, (u, v) => {
    const a = u * TAU; let c = Math.cos(a), s = -Math.sin(a);
    if (sq) { const m = Math.max(Math.abs(c), Math.abs(s)); const k = lerp(1, 1 / m, sq); c *= k; s *= k; }
    const e = 1 + rag * (noise2(Math.cos(a) * 1.6 + seed, Math.sin(a) * 1.6) + 0.5 * noise2(Math.cos(a) * 4 + seed, Math.sin(a) * 4));
    const r = (1 - v) * e, x = cx + c * rx * r, z = cz + s * rz * r;
    return [x, H(x, z) + (v === 0 ? -0.12 : lift * Math.min(1, v * rings * 0.8 + 0.2)), z];
  }, { wrap: true, uv: (u, v, p) => [p[0], -p[2]], nfn: undefined });
}

/** Ribbon draped on terrain along world points. */
export function track(g, S, pts, w, o = {}) {
  const P = o.raw ? pts : resample(S, pts, o.step || 3), lift = o.lift ?? 0.08;
  g.m(o.mat || 'earth'); g.c(o.tint ?? 1);
  const cols = g.hi ? o.cols || [-1, -0.8, 0, 0.8, 1] : [-1, 0, 1];
  const base = g.vcount; let acc = 0;
  P.forEach((p, i) => {
    if (i) acc += Math.hypot(p[0] - P[i - 1][0], p[2] - P[i - 1][2]);
    const a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)], d = norm([b[0] - a[0], 0, b[2] - a[2]]);
    const ww = (w / 2) * (o.wfn ? o.wfn(p[0], p[2]) : 1) * (1 + (o.rag ?? 0.12) * noise2(acc * 0.2, 3.3)) * (o.taper ? Math.min(1, 0.3 + Math.min(i, P.length - 1 - i) / 3) : 1);
    for (const c of cols) {
      const x = p[0] - d[2] * c * ww, z = p[2] + d[0] * c * ww, edge = Math.abs(c) === 1;
      const y = (o.y ? o.y(x, z, i) : S.Hd(x, z)) + (edge ? -0.15 : lift);
      g.vertex(x, y, z, 0, 1, 0, o.along ? c * ww : x, o.along ? acc : -z);
    }
  });
  const W = cols.length;
  for (let i = 0; i < P.length - 1; i++) for (let k = 0; k < W - 1; k++) { const a = base + i * W + k; g.quadIdx(a, a + 1, a + W + 1, a + W); }
}

// ------------------------------------------------------------------ instanced library
export default function defineProps(S) {
  const D = (n, fn, o) => S.defProp(n, fn, o);
  const lampG = S.group('lamps', 'lamp');
  S.lampGroup = lampG;
  D('barrel', (g) => barrel(g), { col: [0.32, 0.9], lods: [35, 140, 300] });
  D('barrel_water', (g) => barrel(g, 0.4, 1.1, { water: true }), { col: [0.4, 1.1], lods: [35, 140] });
  D('crate', (g) => crate(g), { col: [0.35, 0.7, 0.35], lods: [35, 160] });
  D('crate_l', (g) => crate(g, 1.2, 0.8, 0.8), { col: [0.6, 0.8, 0.4], lods: [35, 200] });
  D('sack', (g) => sack(g), { lods: [30, 120] });
  D('sacks', (g) => { sack(g); g.in(0.55, 0, 0.1, 1, () => sack(g, 0.9)); g.in(0.2, 0, 0.55, 2, () => sack(g, 0.95)); g.push(); g.transform([-0.1, 0.75, 0.2], [0.3, 0.5, 1.5]); sack(g, 0.9); g.pop(); }, { col: [0.6, 0.8], lods: [30, 140] });
  D('woodpile', (g) => woodpile(g), { col: [1.2, 1.3, 0.28], lods: [40, 220] });
  D('woodpile_s', (g) => woodpile(g, 1.5, 1.0, 0.45), { col: [0.75, 1.0, 0.25], lods: [40, 180] });
  for (const l of ['none', 'hay', 'logs', 'sacks', 'barrels', 'pumpkins']) D('cart_' + l, (g) => cart(g, l), { col: [0.9, 1.4, 1.3], lods: [50, 200, 500] });
  D('haybale', hayBale, { col: [0.6, 1.2, 0.6], lods: [40, 250] });
  D('haystack', (g) => { g.m('straw'); g.c(0.9); hayMound(g, 0, -0.2, 0, 1.8, 1.8, 3.2); g.m('timber_grey'); g.rod([0, 2.5, 0], [0.05, 3.8, 0], 0.05, 0.04, 5); }, { col: [1.6, 2.5], lods: [60, 400] });
  D('lamp', (g) => lampPost(g, lampG), { col: [0.15, 3.2], lods: [45, 180, 700], shadow: 120 });
  D('woodlamp', (g) => woodLamp(g, lampG), { col: [0.12, 3], lods: [45, 180, 600], shadow: 120 });
  D('bench', (g) => bench(g), { col: [0.9, 0.5, 0.25], lods: [40, 200] });
  D('bench_wood', (g) => bench(g, 1.8, { wood: true, mat: 'timber_grey' }), { col: [0.9, 0.5, 0.25], lods: [40, 200] });
  D('table', (g) => table(g), { col: [0.9, 0.8, 0.4], lods: [40, 160] });
  D('bucket', (g) => bucket(g), { lods: [25, 80] });
  D('barrow', barrow, { lods: [35, 140] });
  D('trough', (g) => trough(g), { col: [1, 0.6, 0.37], lods: [40, 200] });
  D('cauldron', (g) => cauldron(g, 0, 0, 0, 0.4), { lods: [30, 120] });
  for (let i = 0; i < 3; i++) D('rock' + i, (g) => rock(g, 0, 0, 0, 1, [0.6, 0.8, 0.45][i], i * 7.3, [1, 1.3, 1.1][i]), { lods: [60, 250, 700] });
  for (let i = 0; i < 3; i++) D('bush' + i, (g) => bush(g, 0, -0.1, 0, 1, { mat: ['shrub', 'hedge', 'shrub'][i], sy: [0.8, 0.9, 0.65][i] }), { lods: [50, 220, 450], shadow: 100 });
  D('yewbush', (g) => bush(g, 0, -0.1, 0, 1, { mat: 'yew', cell: 'yew', sy: 1.5 }), { lods: [50, 220, 450], shadow: 100 });
  D('tuft', (g) => { for (let i = 0; i < 4; i++) tuft(g, g.R.range(-0.6, 0.6), -0.05, g.R.range(-0.6, 0.6), g.R.range(0.4, 0.8), 'tuft'); }, { lods: [45, 110], cast: false });
  D('fern', (g) => { g.m('fern_out'); for (let i = 0; i < 7; i++) { const a = i * 0.9 + g.R(), d = [Math.cos(a), 0, Math.sin(a)], s = [-d[2], 0, d[0]], L = g.R.range(0.7, 1.1); g.anim(AN.SWAY, i, 0.6); g.ribbon('fern', [[0, 0, 0], [d[0] * L * 0.4, L * 0.55, d[2] * L * 0.4], [d[0] * L, L * 0.5, d[2] * L]], s, 0.6, { up: true, n: () => [0, 1, 0], pv: (t) => { g.w(t); g.ao(0.5 + t * 0.5); } }); } }, { lods: [50], cast: false });
  D('pumpkin0', (g) => pumpkin(g, 0, -0.05, 0, 0.5), { lods: [40, 150, 400] });
  D('pumpkin1', (g) => pumpkin(g, 0, -0.05, 0, 0.5, { squash: 0.95, ribs: 8 }), { lods: [40, 150, 400] });
  D('pumpkin2', (g) => pumpkin(g, 0, -0.08, 0, 1.2, { squash: 0.72, ribs: 12 }), { lods: [60, 200, 500], col: [1.1, 1.5] });
  D('gourd', (g) => pumpkin(g, 0, -0.05, 0, 0.4, { mat: 'gourd', squash: 1.1, ribs: 8 }), { lods: [40, 150] });
  D('pots', (g) => { pot(g, 0, 0, 0, 0.2, 0.24, false); pot(g, 0.02, 0.1, 0, 0.2, 0.24, false); pot(g, 0, 0.2, 0.02, 0.2, 0.24); pot(g, 0.45, 0, 0.1, 0.16); pot(g, 0.2, 0, 0.42, 0.13); }, { lods: [30, 100] });
  D('stump', (g) => { g.m('bark'); g.rev([[0.5, -0.3], [0.36, 0.1], [0.32, 0.55]], g.seg(10, 6)); g.m('endgrain'); g.rev([[0.32, 0.55], [0, 0.56]], g.seg(10, 6));
    if (g.hi) { g.m('iron'); g.b(-0.02, 0.5, -0.08, 0.02, 0.68, 0.1, 0.005); g.m('timber_fresh'); g.rod([0, 0.62, 0.05], [0.1, 1.05, 0.6], 0.022, 0.02, 5, true); } }, { col: [0.35, 0.55], lods: [35, 120] });
  D('logpile', (g) => { let k = 0; for (let r = 0; r < 3; r++) for (let i = 0; i < 5 - r; i++) { const x = (i - (4 - r) / 2) * 0.42; log(g, [x, 0.2 + r * 0.36, -1.6 + g.R() * 0.3], [x + 0.03, 0.2 + r * 0.36, 1.6 - g.R() * 0.3], 0.21, { seg: 8 }); k++; } }, { col: [1.05, 1.1, 1.5], lods: [50, 250] });
  D('milestone', (g) => { g.m('trim'); g.c(0.8); g.moss(0.4); g.slab([[-0.25, -0.4], [0.25, -0.4], [0.25, 0.6], [0.15, 0.75], [0, 0.8], [-0.15, 0.75], [-0.25, 0.6]], -0.12, 0.12); }, { lods: [60, 200], col: [0.25, 0.8] });
  D('trunk_l', (g) => luggage(g, 0), { lods: [35, 150] });
  D('trunk_s', (g) => luggage(g, 1), { lods: [35, 150] });
  D('trolley', trolley, { lods: [40, 160], col: [0.5, 1, 0.9] });
}

export function luggage(g, v) {
  const one = (w, h, d, c, y, yaw) => g.in(0, y, 0, yaw, () => {
    g.m('vc'); g.c(...c); g.b(-w / 2, 0, -d / 2, w / 2, h, d / 2, 0.03);
    if (g.hi) { g.m('brass'); g.c(1); for (const s of [-1, 1]) { g.b(s * w * 0.28 - 0.025, -0.003, -d / 2 - 0.006, s * w * 0.28 + 0.025, h + 0.006, d / 2 + 0.006, 0); } g.m('leather'); g.b(-0.08, h * 0.5, d / 2, 0.08, h * 0.5 + 0.03, d / 2 + 0.03, 0); }
  });
  if (v === 0) { one(0.95, 0.5, 0.55, [0.16, 0.08, 0.04], 0, 0); one(0.7, 0.25, 0.45, [0.08, 0.1, 0.07], 0.5, 0.3); }
  else { one(0.8, 0.42, 0.5, [0.2, 0.05, 0.04], 0, 0.2); g.in(0.75, 0, 0.1, 0.5, () => { g.m('vc'); g.c(0.25, 0.17, 0.09); g.b(-0.3, 0, -0.1, 0.3, 0.42, 0.1, 0.03); }); g.m('vc'); g.c(0.1, 0.1, 0.16); g.cyl(-0.1, 0.42, 0, 0.2, 0.25, 12); }
}
function trolley(g) {
  g.m('planks'); g.b(-0.45, 0.35, -0.9, 0.45, 0.42, 0.9, 0.01);
  g.m('paint_green'); for (const s of [-1, 1]) { g.rod([s * 0.42, 0.4, -0.88], [s * 0.42, 1.2, -1.0], 0.025, 0.025, 5); g.rod([s * 0.42, 0.4, 0.88], [s * 0.42, 1.0, 0.95], 0.025, 0.025, 5); }
  g.rod([-0.42, 1.2, -1.0], [0.42, 1.2, -1.0], 0.025, 0.025, 5); g.rod([-0.42, 1.0, 0.95], [0.42, 1.0, 0.95], 0.025, 0.025, 5);
  g.m('iron'); for (const s of [-1, 1]) for (const z of [-0.6, 0.6]) g.rod([s * 0.36, 0.18, z], [s * 0.42, 0.18, z], 0.18, 0.18, 10, true);
  g.in(0, 0.42, -0.3, 1.57, () => luggage(g, 0)); g.in(0, 0.42, 0.5, 1.4, () => luggage(g, 0), 0.8);
}

// helpers on Site for lamps & benches with their side effects
export function placeLamp(S, x, z, yaw, kind = 'lamp', o = {}) {
  const y = o.y ?? S.H(x, z);
  S.prop(kind, x, y, z, yaw, 1, o.group ? { lightGroup: o.group } : undefined);
  const off = kind === 'lamp' ? [2.6, 0.68] : [2.07, 0.72];
  const p = [x + Math.sin(yaw) * off[1], y + off[0], z + Math.cos(yaw) * off[1]];
  S.light(p, { i: o.i ?? 11, r: o.r ?? 13, group: o.group ?? S.lampGroup, glow: o.glow ?? 1, far: o.far });
  return p;
}
export function placeBench(S, x, z, yaw, kind = 'bench', y) {
  y = y ?? S.H(x, z);
  S.prop(kind, x, y - 0.02, z, yaw);
  for (const s of [-0.45, 0.45]) S.seat([x + Math.cos(yaw) * s, y, z - Math.sin(yaw) * s], yaw);
}
