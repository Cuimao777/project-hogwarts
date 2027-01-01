// Entrance gates with winged boars, boundary walls and the lanterns of the drive.
import { Geo, TAU, add, sub, mul, mad, cross, norm, dot, lerp, clamp, smoothstep, noise2, rng, spline, dist, mix3, m4 } from './geo.js';
import { Sculpt } from './sculpt.js';
import { lantern, scroll, ivy, drystone, placeLamp } from './props.js';

function boarBody() {
  const s = new Sculpt(); s.rough = 0.012;
  // plinth rock
  s.ell([0, 0.05, 0], [0.7, 0.16, 1.2], 0.05);
  // torso: massive shoulders, tapering hindquarters
  s.ell([0, 1.15, 0.35], [0.5, 0.6, 0.64], 0.15);
  s.ell([0, 1.08, -0.2], [0.44, 0.48, 0.6], 0.2);
  s.ell([0, 1.1, -0.62], [0.39, 0.42, 0.4], 0.15);
  s.ell([0, 1.55, 0.4], [0.26, 0.3, 0.5], 0.15); // withers
  // neck and head, raised
  s.cap([0, 1.3, 0.6], [0, 1.42, 1.0], 0.44, 0.36, 0.15);
  s.ell([0, 1.47, 1.08], [0.33, 0.36, 0.38], 0.1, [-0.2, 0, 0]);
  s.cap([0, 1.45, 1.2], [0, 1.3, 1.72], 0.29, 0.15, 0.1);
  s.cap([0, 1.3, 1.72], [0, 1.285, 1.79], 0.165, 0.165, 0.02); // snout disc
  s.cap([0, 1.2, 1.1], [0, 1.13, 1.6], 0.2, 0.1, 0.08); // lower jaw
  s.both((k) => {
    s.ell([k * 0.22, 1.3, 1.0], [0.16, 0.22, 0.26], 0.08); // jowl
    s.ell([k * 0.22, 1.64, 1.24], [0.09, 0.06, 0.13], 0.05, [0.3, 0, k * -0.3]); // brow
    s.cap([k * 0.2, 1.7, 0.98], [k * 0.4, 2.08, 1.0], 0.12, 0.03, 0.05); // ear
    s.ell([k * 0.3, 1.88, 1.0], [0.06, 0.2, 0.12], 0.04, [0, 0, -k * 0.5]);
    // tusk
    s.chain([[k * 0.12, 1.17, 1.52], [k * 0.27, 1.22, 1.6], [k * 0.33, 1.38, 1.6], [k * 0.31, 1.52, 1.54]], 0.06, 0.022, 0.02);
    // foreleg
    const lift = k > 0;
    s.ell([k * 0.3, 1.05, 0.45], [0.17, 0.36, 0.26], 0.1);
    if (lift) { s.chain([[k * 0.3, 0.9, 0.5], [k * 0.3, 0.68, 0.95], [k * 0.28, 0.42, 0.88]], 0.18, 0.1, 0.06); s.cap([k * 0.28, 0.42, 0.88], [k * 0.28, 0.33, 0.84], 0.09, 0.1, 0.02); }
    else { s.chain([[k * 0.3, 0.9, 0.45], [k * 0.28, 0.5, 0.55], [k * 0.27, 0.2, 0.6]], 0.18, 0.1, 0.06); s.cap([k * 0.27, 0.2, 0.62], [k * 0.27, 0.12, 0.66], 0.1, 0.11, 0.02); }
    // hind leg
    s.ell([k * 0.24, 1.0, -0.62], [0.17, 0.34, 0.28], 0.1);
    s.chain([[k * 0.26, 0.85, -0.6], [k * 0.26, 0.5, -0.82 - (k > 0 ? 0.1 : 0)], [k * 0.25, 0.18, -0.72 - (k > 0 ? 0.15 : -0.05)]], 0.18, 0.1, 0.06);
    s.cap([k * 0.25, 0.2, -0.7 - (k > 0 ? 0.15 : -0.05)], [k * 0.25, 0.12, -0.66 - (k > 0 ? 0.15 : -0.05)], 0.1, 0.11, 0.02);
    // wing root
    s.ell([k * 0.36, 1.55, 0.3], [0.16, 0.2, 0.26], 0.1);
  });
  // bristle crest
  for (let i = 0; i < 13; i++) { const t = i / 12, z = lerp(1.05, -0.6, t), y = 1.72 + Math.sin(Math.min(1, t * 1.6) * Math.PI) * 0.12 - Math.max(0, t - 0.5) * 0.6; s.cap([0, y - 0.1, z], [0, y + 0.16 - t * 0.08, z - 0.12], 0.07, 0.015, 0.04); }
  // tail
  s.chain([[0, 1.3, -0.95], [0.05, 1.2, -1.12], [0.1, 0.95, -1.15], [0.05, 0.8, -1.1]], 0.05, 0.035, 0.04);
  s.ell([0.05, 0.76, -1.1], [0.06, 0.1, 0.06], 0.03);
  // carving
  s.both((k) => s.cutCap([k * 0.17, 1.17, 1.72], [k * 0.27, 1.2, 1.38], 0.025, 0.02, 0.015));
  s.both((k) => {
    s.cut([k * 0.28, 1.56, 1.28], [0.06, 0.045, 0.07], 0.03);
    s.cut([k * 0.065, 1.28, 1.96], [0.035, 0.045, 0.06], 0.01);
    s.cut([k * 0.33, 1.89, 1.09], [0.035, 0.12, 0.05], 0.02, [0, 0, -k * 0.5]);
    for (let i = 0; i < 5; i++) s.cutCap([k * 0.5, 1.5 - i * 0.13, 0.75 - i * 0.05], [k * 0.48, 1.42 - i * 0.13, 0.5 - i * 0.08], 0.018, 0.012, 0.02); // chiselled hair
  });
  return s;
}

/** One carved feather from a to b, flattened across `n`. */
function feather(g, a, b, w, n, th = 0.03) {
  const d = sub(b, a), L = Math.hypot(...d), D = mul(d, 1 / L), S = norm(cross(D, n)), N = cross(S, D);
  const rows = g.hi ? 5 : 2;
  const P = (t, u, side) => { const ww = w * (t < 0.15 ? 0.5 + t * 3.3 : Math.sqrt(Math.max(0, 1 - Math.pow((t - 0.15) / 0.85, 2.5)))) ; const c = mad(mad(a, D, t * L), N, Math.sin(t * Math.PI) * L * 0.05); return mad(mad(c, S, u * ww), N, side * th * (1 - Math.abs(u) * 0.8) * (1 - t * 0.6)); };
  for (const side of [1, -1]) g.surf(2, rows, (u, v) => P(v, (u * 2 - 1) * side, side), { pv: (u, v) => { const k = 0.65 + 0.35 * v; g.ao(k); g.c(0.8 + 0.2 * v); } });
  g.ao(1); g.c(1);
}

function wing(g, k) {
  // heraldic raised wing, swept up and back
  const root = [k * 0.36, 1.55, 0.35], elbow = [k * 0.8, 2.05, 0.0], wrist = [k * 1.05, 2.65, 0.2], tip = [k * 1.3, 3.05, -0.3];
  const arm = spline([root, elbow, wrist, tip], 16);
  const n = norm([k * 0.8, -0.15, 0.55]);
  g.tube(arm, (t) => 0.17 * (1 - t) + 0.04, { seg: g.seg(8, 4), cap: true });
  const at = (t) => { const f = clamp(t, 0, 1) * 16, i = Math.min(15, Math.floor(f)); return mix3(arm[i], arm[i + 1], f - i); };
  const dirAt = (t) => norm([k * lerp(0.15, 0.45, t), lerp(-0.75, 0.55, Math.pow(t, 1.2)), lerp(-0.9, -0.8, t)]);
  const lenAt = (t) => lerp(0.85, 1.35, Math.sin(Math.min(1, t * 1.1) * 1.9));
  // solid web so the wing reads as carved stone
  g.ao(0.7); g.c(0.85);
  for (const sd of [1, -1]) for (let i = 0; i < 8; i++) { const W = (t, v) => mad(mad(at(t), dirAt(t), v * lenAt(t) * 0.6), n, sd * 0.015); g.qo(W(i / 8, 0), W(i / 8 + 0.125, 0), W(i / 8 + 0.125, 1), W(i / 8, 1), mul(n, sd)); }
  g.ao(1); g.c(1);
  const nf = g.lo ? 6 : g.hi ? 14 : 9;
  for (let i = 0; i < nf; i++) {
    const t = lerp(0.05, 1, i / (nf - 1)), a = at(t);
    feather(g, mad(a, n, 0.03 - t * 0.06), mad(mad(a, dirAt(t), lenAt(t)), n, 0.03 - t * 0.06), g.lo ? 0.3 : g.hi ? 0.19 : 0.24, n, 0.05);
  }
  if (!g.lo) for (let row = 0; row < (g.hi ? 3 : 1); row++) {
    const m = g.hi ? 12 : 7, L = [0.62, 0.4, 0.24][row];
    for (let i = 0; i < m; i++) for (const sd of [1, -1]) {
      const t = lerp(0.04, 0.95, (i + (row % 2) * 0.5) / m), a = mad(at(t), n, sd * (0.08 + row * 0.045));
      feather(g, a, mad(mad(a, dirAt(t), lenAt(t) * L), n, -sd * 0.03), 0.15 - row * 0.02, n, 0.04);
    }
  }
}

function pier(g, h, w) {
  const hw = w / 2;
  g.m('ashlar'); g.c(0.95); g.shift();
  g.bc(0, -3, 0, w + 0.7, 3.9, w + 0.7, { ch: 0.06, skip: 'y' });
  g.m('trim'); g.c(0.85); g.bc(0, 0.9, 0, w + 0.45, 0.3, w + 0.45, 0.08);
  g.m('ashlar'); g.c(1);
  g.b(-hw, 1.2, -hw, hw, h - 1.2, hw, { ch: 0.04, skip: 'yY' });
  if (g.hi) { // rusticated banding
    g.m('trim'); let i = 0;
    for (let y = 1.3; y < h - 1.6; y += 0.62, i++) { g.jit(0.08, 0.88); const e = i % 2 ? 0.1 : 0.03; if (i % 2) g.b(-hw - e, y, -hw - e, hw + e, y + 0.5, hw + e, 0.05); else for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.b(sx * (hw - 0.55), y, sz * (hw - 0.55), sx * (hw + 0.1), y + 0.5, sz * (hw + 0.1), 0.05); }
  } else if (!g.lo) { g.m('trim'); g.c(0.88); for (let y = 1.9; y < h - 1.6; y += 1.24) g.b(-hw - 0.08, y, -hw - 0.08, hw + 0.08, y + 0.5, hw + 0.08, 0); }
  // capital
  g.m('trim'); g.c(0.9);
  g.bc(0, h - 1.25, 0, w + 0.2, 0.25, w + 0.2, 0.05);
  g.bc(0, h - 1.0, 0, w + 0.05, 0.45, w + 0.05, 0.03);
  g.bc(0, h - 0.55, 0, w + 0.5, 0.25, w + 0.5, 0.08);
  g.bc(0, h - 0.3, 0, w + 0.8, 0.3, w + 0.8, 0.06);
  if (g.hi) for (let s = 0; s < 4; s++) g.in(0, 0, 0, s * Math.PI / 2, () => { for (let x = -hw; x <= hw + 0.01; x += w / 7) g.b(x - 0.08, h - 0.75, hw, x + 0.08, h - 0.55, hw + 0.2, 0); });
  g.m('ashlar'); g.c(0.95); g.bc(0, h, 0, w - 0.1, 0.45, w - 0.1, 0.05);
  return h + 0.45;
}

/** Wrought iron leaf hinged at origin, extending along +x. */
function gateLeaf(g, W, H) {
  g.m('iron'); g.c(1);
  const top = (x) => H + 1.3 * Math.pow(x / W, 1.8) + 0.5 * Math.pow(1 - x / W, 4);
  const bar = (a, b, t = 0.035) => g.beam([a[0], a[1], 0], [b[0], b[1], 0], t, t, { ch: 0, skip: 'yY' });
  const th = g.lo ? 2.5 : g.hi ? 1 : 1.5;
  bar([0.08, 0.1], [0.08, top(0) + 0.2], 0.12 * th); bar([W - 0.06, 0.1], [W - 0.06, top(W) + 0.2], 0.1 * th);
  for (const y of [0.2, 0.5, 1.5, 1.8, H - 0.9, H - 0.5]) bar([0.08, y], [W - 0.06, y], 0.06 * th);
  const rail = []; for (let i = 0; i <= 12; i++) { const x = lerp(0.08, W - 0.06, i / 12); rail.push([x, top(x), 0]); }
  g.tube(rail, 0.045 * th, { seg: 4 });
  const n = Math.round(W / (g.lo ? 0.6 : g.hi ? 0.16 : 0.24));
  for (let i = 1; i < n; i++) {
    const x = lerp(0.08, W - 0.06, i / n), t = top(x), ext = i % 2 ? 0.25 : 0.45;
    bar([x, 0.2], [x, t + ext], 0.032 * th);
    if (g.hi) { g.rev([[0.02, 0], [0.05, 0.06], [0, 0.24]], 4, { x, y: t + ext, z: 0, flat: true }); if (i % 2 === 0) g.rev([[0.02, -0.05], [0.045, 0], [0.02, 0.05]], 6, { x, y: 3.0, z: 0 }); }
    if (!g.lo && i % 2) bar([x + W / n / 2, 0.5], [x + W / n / 2, 1.2], 0.025); // dog bars
  }
  if (g.lo) return;
  // ring friezes
  const rings = Math.floor(W / 0.32);
  if (g.hi) for (let i = 0; i < rings; i++) for (const y of [1.65, H - 0.7]) { g.push(); g.translate(0.25 + (i * (W - 0.5)) / (rings - 1), y, 0); g.rotateX(Math.PI / 2); g.torus(0, 0, 0, y > 2 ? 0.17 : 0.13, 0.016, 10, 3); g.pop(); }
  // central roundel and scrolls
  const cx = W * 0.5, cy = (1.8 + H - 0.9) / 2, r = Math.min(0.9, W * 0.22);
  g.push(); g.translate(cx, cy, 0.04); g.rotateX(Math.PI / 2); g.torus(0, 0, 0, r, 0.04, 28, 5); g.torus(0, 0, 0, r * 0.55, 0.03, 20, 4); g.pop();
  for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; g.beam([cx + Math.cos(a) * r * 0.55, cy + Math.sin(a) * r * 0.55, 0.04], [cx + Math.cos(a) * r, cy + Math.sin(a) * r, 0.04], 0.03, 0.03, { ch: 0 }); }
  g.m('gold'); g.c(0.8); g.push(); g.translate(cx, cy, 0.05); g.rotateX(Math.PI / 2); g.rev([[r * 0.5, 0], [r * 0.3, 0.06], [0, 0.1]], 8, { flat: true }); g.pop();
  g.m('iron'); g.c(1);
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
    scroll(g, cx + sx * (r + 0.45), cy + sy * 0.55, 0.42, sx > 0 ? Math.PI : 0, 1.3, sx * sy, 0.022, 0.03);
    if (g.hi) scroll(g, cx + sx * 0.5, cy + sy * (r + 0.35), 0.3, sy > 0 ? -Math.PI / 2 : Math.PI / 2, 1.2, -sx * sy, 0.02, 0.03);
  }
  // cresting scrolls above the top rail
  for (let i = 0; i < 4; i++) { const x = lerp(W * 0.45, W - 0.3, i / 3); scroll(g, x, top(x) + 0.55 + i * 0.08, 0.22 + i * 0.04, -Math.PI / 2, 1.2, 1, 0.02); bar([x, top(x)], [x, top(x) + 0.35 + i * 0.04], 0.03); }
  for (const y of [0.8, H - 0.7]) g.b(-0.15, y - 0.08, -0.06, 0.7, y + 0.08, 0.06, 0);
}

function railing(g, pts, H) {
  // pts along the ground in local space
  g.m('iron'); g.c(1);
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1], L = dist(a, b), n = Math.max(2, Math.round(L / (g.lo ? 0.8 : g.hi ? 0.18 : 0.36)));
    for (const y of [0.25, H - 0.3]) g.beam(add(a, [0, y, 0]), add(b, [0, y, 0]), 0.05, 0.06, { ch: 0, skip: 'yY' });
    for (let k = 0; k < n; k++) { const p = mix3(a, b, k / n); g.beam(add(p, [0, 0, 0]), add(p, [0, H, 0]), k ? (g.lo ? 0.08 : 0.03) : 0.08, k ? (g.lo ? 0.08 : 0.03) : 0.08, { ch: 0, skip: 'yY' }); if (g.hi) g.rev([[0.02, 0], [0.045, 0.05], [0, 0.2]], 4, { x: p[0], y: p[1] + H, z: p[2], flat: true }); }
  }
}

export default function buildGates(S, ctx) {
  const G = S.plan.grounds.gates; if (!G) return;
  const drive = S.plan.pathById.drive, road = S.plan.pathById.coach_road;
  // align with the actual road; local +z faces outward (toward arriving visitors)
  let yaw = G.yaw + Math.PI;
  if (drive && road) { const a = drive.samples[Math.max(0, drive.samples.length - 5)], b = road.samples[Math.min(road.samples.length - 1, 4)]; yaw = Math.atan2(b[0] - a[0], b[2] - a[2]); }
  const F = S.frame(G.center[0], G.center[1], yaw); F.tag = 'grounds:gates';
  const half = (G.width || 10) / 2, pw = 2.8, ph = 7.0, px = half + pw / 2;
  const grp = S.group('gates', 'lamp');

  // sculpt once per LOD
  const body = boarBody();
  const boars = [0.05, 0.11, 0.24].map((cell, l) => { const g = new Geo(l, 16384, 'boar'); g.m('statue'); body.mesh(g, [-0.8, -0.15, -1.35], [0.8, 2.25, 2.25], cell, { ao: Math.max(0.25, cell * 3), moss: 0.5 }); g.m('statue'); wing(g, 1); wing(g, -1); return g; });

  const lamps = [];
  const wingPts = (s) => { // quadrant screen wall sweeping outward
    const out = []; for (let i = 0; i <= 8; i++) { const t = i / 8, a = t * 1.1; const x = s * (px + pw / 2 + Math.sin(a) * 14 + t * 4), z = (1 - Math.cos(a)) * 10; out.push([x, F.g(x, z), z]); } return out;
  };
  S.build('gates', F, (g) => {
    for (const s of [-1, 1]) {
      let top; g.in(s * px, 0, 0, 0, () => { top = pier(g, ph, pw); });
      g.push(); g.transform([s * px, top - 0.02, -0.2], -s * 0.5, 1.6); g.merge(boars[g.lod]); g.pop();
      // wheel guard
      g.m('trim_dark'); g.c(0.9); if (!g.lo) g.rev([[0.35, -0.3], [0.3, 0.5], [0.15, 0.9], [0, 1.0]], 10, { x: s * (half - 0.05), z: 1.5 });
      // lanterns on scrolled brackets
      for (const f of [1, -1]) g.in(s * px, 4.2, f * (pw / 2 + 0.1), f > 0 ? 0 : Math.PI, () => {
        g.m('iron'); g.c(1);
        g.tube(spline([[0, -0.6, 0], [0, -0.1, 0.3], [0, 0.15, 0.8], [0, 0.05, 1.15]], g.seg(10, 4)), 0.04, { seg: 5 });
        if (g.hi) { g.rod([0, 0.1, 0], [0, 0.1, 1.2], 0.03, 0.03, 5); g.push(); g.rotateY(-Math.PI / 2); scroll(g, 0.35, -0.25, 0.25, Math.PI, 1.3, -1, 0.02); g.pop(); g.b(-0.12, -0.8, -0.1, 0.12, 0.3, 0.05, 0.02); }
        lantern(g, 0, -1.35, 1.12, 1.8, grp, { n: 6 });
        if (g.first) lamps.push([s * px, 4.2 - 0.9, f * (pw / 2 + 1.22), f]);
      });
      // heraldic shield on the outer face
      if (!g.lo) g.in(s * px, 5.05, pw / 2 + 0.1, 0, () => { g.m('trim'); g.c(0.95); g.slab([[-0.5, 0.55], [0.5, 0.55], [0.5, 0], [0.35, -0.4], [0, -0.65], [-0.35, -0.4], [-0.5, 0]], -0.05, 0.12); g.c(0.75); g.b(-0.06, -0.5, 0.1, 0.06, 0.5, 0.17, 0.01); g.b(-0.45, 0.1, 0.1, 0.45, 0.22, 0.17, 0.01); });
      // screen walls with railings
      const P = wingPts(s);
      g.m('rubble_old'); g.c(0.95);
      g.sweep(P, [[0.45, -2.5], [0.4, 1.3], [-0.4, 1.3], [-0.45, -2.5]], { miter: true });
      g.m('trim'); g.c(0.8); g.sweep(P.map((p) => add(p, [0, 1.3, 0])), [[0.5, -0.05], [0.5, 0.12], [0.3, 0.22], [-0.3, 0.22], [-0.5, 0.12], [-0.5, -0.05]]);
      railing(g, P.map((p) => add(p, [0, 1.5, 0])), 2.3);
      const e = P[P.length - 1];
      g.in(e[0], e[1], e[2], 0, () => { const t = pier(g, 4.6, 1.5); g.m('trim'); g.c(0.85); g.rev([[0.5, 0], [0.3, 0.2], [0.25, 0.35]], 10, { y: t }); g.ball(0, t + 0.8, 0, 0.55, 14); });
      if (!g.lo) g.in(s * (px + pw / 2 + 0.1), 0, 0, s * Math.PI / 2, () => ivy(g, 0, 0, 3, 5.5));
    }
  }, { lods: [90, 400, 3000], shadow: 600 });

  // gate leaves, animated
  const leafW = half - 0.1, leafH = 4.4;
  const mk = (mirror) => [60, 300, 2000].map((distance, l) => { const g = new Geo(l, 8192, 'leaf'); if (mirror) { g.push(); g.scale(-1, 1, 1); gateLeaf(g, leafW, leafH); g.pop(); } else gateLeaf(g, leafW, leafH); return { mesh: S.mesh(g, 'gateleaf' + l), distance }; });
  const leaves = [-1, 1].map((s) => { const p = F.w(s * (half - 0.05), 0.05, -0.6); const b = ctx.scene.add(mk(s > 0), { name: 'grounds.gateleaf', position: p, rotation: F.yaw, dynamic: true, shadowDistance: 300 }); S.batches.push(b); return { s, p, b }; });
  const blocker = F.solid(-half, -1, -0.8, half, 5, -0.4, { walkable: false });
  const st = { open: 1, target: 1, auto: true };
  const apply = () => { const e = st.open * st.open * (3 - 2 * st.open); for (const L of leaves) L.b.setTRS(0, L.p[0], L.p[1], L.p[2], F.yaw + -L.s * e * 1.45); blocker.enabled = st.open < 0.5; };
  // left leaf (s=-1) extends +x; +yaw turns +x toward -z, i.e. inward
  apply();
  S.updaters.push((dt) => { if (st.open !== st.target) { st.open = st.target > st.open ? Math.min(st.target, st.open + dt * 0.3) : Math.max(st.target, st.open - dt * 0.3); apply(); } });
  const setGate = (open, instant) => { st.target = open ? 1 : 0; if (instant || ctx.isCapture) { st.open = st.target; apply(); } item.state.open = !!open; ctx.events.emit('audio:play', { name: open ? 'door_open' : 'door_close', position: F.w(0, 2, 0) }); };
  const item = ctx.interact.register({ id: 'grounds.gates', kind: 'door', position: F.w(half - 0.6, 1.6, -2), radius: 3, prompt: '开关大门 Open / close gates', state: { open: true, locked: false }, tags: ['grounds', 'gate'],
    actions: { open: () => setGate(true), close: () => setGate(false), unlock: () => { item.state.locked = false; setGate(true); }, use: () => setGate(st.target < 0.5) } });
  S.api.setGates = (open, instant) => setGate(open, instant);
  ctx.control('gates', { type: 'toggle', label: 'Entrance gates open', get: () => st.target > 0.5, set: (v) => setGate(v) });

  for (const s of [-1, 1]) {
    F.solid(s * px - pw / 2 - 0.2, -2, -pw / 2 - 0.2, s * px + pw / 2 + 0.2, ph + 3, pw / 2 + 0.2);
    const P = wingPts(s);
    for (let i = 0; i < P.length - 1; i++) F.wall(P[i][0], P[i][2], P[i + 1][0], P[i + 1][2], Math.min(P[i][1], P[i + 1][1]) - 1, Math.max(P[i][1], P[i + 1][1]) + 3.8, 0.9);
    // boundary wall running off over the hills
    const e = P[P.length - 1], pts = [F.w2(e[0], e[2])];
    for (let i = 1; i <= 14; i++) { const x = e[0] + s * i * 22, z = e[2] + noise2(i * 0.3, s * 5) * 14 - i * 3; pts.push(F.w2(x, z)); }
    drystone(S, pts.slice(0, 5), { h: 2.3, w: 1.0, mat: 'rubble_old', coped: 'trim_dark' });
    drystone(S, pts.slice(4, 11), { h: 1.7, w: 1.0, ruin: 0.35, lite: true });
  }
  for (const l of lamps) { S.light(F.w(l[0], l[1], l[2]), { i: 0, group: grp, glow: 1.5 }); S.light(F.w(l[0], l[1] - 0.3, l[2] + l[3] * 1.6), { i: 14, r: 16, group: grp, glow: 0, far: 700 }); }
  S.occupy(F.x, F.z, 25);
  S.place('gates', G.name, F.w(0, 0, 0), { radius: 15, yaw: F.yaw, inward: F.dir(0, -1) });
  S.view('gates', F.w(7, 3.0, 22), F.w(0, 6.0, 0), 58);
  S.view('gates_boar', F.w(px + 4.5, ph + 2.6, 9), F.w(px - 0.3, ph + 2.7, 0.3), 50);
  S.view('gates_in', F.w(-6, 2.2, -24), F.w(1, 5.5, 0), 58);

  // ---- lanterns along the drive ----
  if (drive) {
    const sm = drive.samples; let acc = 0, next = 30, k = 0, first = null;
    const lg = S.group('drive', 'lamp');
    for (let i = 1; i < sm.length; i++) {
      const a = sm[i - 1], b = sm[i], dx = b[0] - a[0], dz = b[2] - a[2], l = Math.hypot(dx, dz); acc += l;
      if (acc < next) continue;
      next = acc + (acc < 200 ? 32 : 48);
      if (i > sm.length - 6) break;
      const pair = acc < 200;
      for (const sd of pair ? [-1, 1] : [k++ % 2 ? 1 : -1]) {
        const off = drive.width / 2 + 1.6, x = b[0] - (dz / l) * off * sd, z = b[2] + (dx / l) * off * sd;
        if (S.clear(x, z, 'drive') < 1.5 || !S.free(x, z, 4) || Math.abs(S.H(x, z) - S.H(b[0], b[2])) > 1.5) continue;
        if (S.T.buildingDistance && S.T.buildingDistance(x, z) < 3) continue;
        placeLamp(S, x, z, Math.atan2(b[0] - x, b[2] - z), 'lamp', { group: lg, i: 14, r: 15, glow: 1.2 });
        if (!first && acc > 60) first = i;
      }
    }
    if (first) { const a = sm[Math.max(0, first - 2)], b = sm[Math.min(sm.length - 1, first + 12)]; S.view('drive', [a[0] + 1, S.H(a[0], a[2]) + 2.2, a[2]], [b[0], S.H(b[0], b[2]) + 2.5, b[2]], 62); }
  }
}
