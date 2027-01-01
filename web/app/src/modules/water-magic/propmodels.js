// Procedural prop models. Dynamic props are centred on their centre of mass.
import { v3, m4, clamp, saturate, lerp, smoothstep, TAU, noise2, rng, catmullRom } from './util.js';
import { K, pen, rbox, rbeam, revolve, sweep, smoothProf, ellipsoid, torus } from './model.js';

const OAK = [0.16, 0.095, 0.05], OAKD = [0.085, 0.05, 0.028], PINE = [0.24, 0.16, 0.09], GREY = [0.15, 0.125, 0.10];
const IRON = [0.09, 0.085, 0.08], BRASS = [0.55, 0.4, 0.2], GOLD = [0.8, 0.58, 0.26];
const jit = (c, r, a = 0.15) => { const k = 1 + (r() - 0.5) * 2 * a; return [c[0] * k, c[1] * k * (1 + (r() - 0.5) * 0.08), c[2] * k]; };
const mk = (ctx, mat = 'magic_prop', n = 4000) => { const b = ctx.mesh(n); b.material(mat); return b; };

export const MODELS = {};

// ---------------------------------------------------------------- crate 0.6 x 0.5 x 0.5
MODELS.crate = { half: [0.3, 0.25, 0.25], mass: 12, build(ctx) {
  const b = mk(ctx), r = rng(11), [hx, hy, hz] = this.half, t = 0.012, fw = 0.035;
  // dark core so gaps read as depth
  pen(b, K.WOOD, [0.03, 0.02, 0.012]); b.extra(0.3, 0, 0, 0.5); rbox(b, [0, 0, 0], [hx - 0.03, hy - 0.03, hz - 0.03], 0.005, { seg: 1 });
  const plank = (c, h, g) => { pen(b, K.WOOD, jit(r() < 0.3 ? GREY : [0.2, 0.135, 0.075], r, 0.2)); b.extra(1, 0, 0.1, 0); rbox(b, c, h, 0.005, { seg: 1, grain: g, uvo: r() * 10 }); };
  const n = 4, ph = (hy * 2 - 0.02) / n;
  for (let i = 0; i < n; i++) {
    const y = -hy + 0.01 + ph * (i + 0.5);
    for (const s of [-1, 1]) { plank([0, y, s * (hz - 0.022)], [hx - 0.02, ph / 2 - 0.004, t], 0); plank([s * (hx - 0.022), y, 0], [t, ph / 2 - 0.004, hz - 0.02], 2); }
  }
  for (let i = 0; i < 4; i++) { const w = (hz * 2 - 0.02) / 4, z = -hz + 0.01 + w * (i + 0.5); for (const s of [-1, 1]) plank([0, s * (hy - 0.022), z], [hx - 0.02, t, w / 2 - 0.004], 0); }
  // frame battens
  const fr = (c, h, g) => { pen(b, K.WOOD, jit(OAK, r, 0.15)); b.extra(1, 0, 0.25, 0); rbox(b, c, h, 0.006, { seg: 1, grain: g, uvo: r() * 10 }); };
  for (const s of [-1, 1]) {
    for (const e of [-1, 1]) {
      fr([0, e * (hy - fw), s * (hz - 0.008)], [hx, fw, 0.009], 0);
      fr([e * (hx - fw), 0, s * (hz - 0.008)], [fw, hy - fw * 2, 0.009], 1);
      fr([s * (hx - 0.008), e * (hy - fw), 0], [0.009, fw, hz - 0.016], 2);
      fr([s * (hx - 0.008), 0, e * (hz - fw - 0.016)], [0.009, hy - fw * 2, fw], 1);
      fr([e * (hx - fw), s * (hy - 0.008), 0], [fw, 0.009, hz - 0.016], 2);
    }
    pen(b, K.WOOD, jit(OAK, r)); rbeam(b, [-hx + 0.07, -hy + 0.07, s * (hz - 0.01)], [hx - 0.07, hy - 0.07, s * (hz - 0.01)], 0.016, 0.06, 0.004, { uvo: r() * 5 });
  }
  // iron corners & nails
  pen(b, K.METAL, IRON, 0, 0.3);
  for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) {
    rbox(b, [x * (hx - 0.04), y * (hy - 0.012), z * (hz + 0.001)], [0.045, 0.014, 0.003], 0.002, { seg: 1 });
    rbox(b, [x * (hx - 0.012), y * (hy - 0.04), z * (hz + 0.001)], [0.014, 0.045, 0.003], 0.002, { seg: 1 });
    rbox(b, [x * (hx + 0.001), y * (hy - 0.012), z * (hz - 0.04)], [0.003, 0.014, 0.045], 0.002, { seg: 1 });
  }
  // rope handles
  pen(b, K.ROPE, [0.3, 0.24, 0.15]);
  for (const s of [-1, 1]) { const p = []; for (let i = 0; i <= 10; i++) { const u = i / 10; p.push([s * (hx + 0.005 + Math.sin(u * Math.PI) * 0.03), 0.06 - Math.sin(u * Math.PI) * 0.07, (u - 0.5) * 0.2]); } sweep(b, p, 0.011, { seg: 6 }); }
  return b;
} };

// ---------------------------------------------------------------- barrel
MODELS.barrel = { half: [0.27, 0.38, 0.27], mass: 25, build(ctx) {
  const b = mk(ctx), r = rng(5), H = 0.38, R0 = 0.215, R1 = 0.265, N = 18;
  const rad = (y) => lerp(R1, R0, (y / H) ** 2);
  for (let i = 0; i < N; i++) {
    const a0 = (i / N) * TAU + 0.006, a1 = ((i + 1) / N) * TAU - 0.006, off = (r() - 0.5) * 0.004;
    pen(b, K.WOOD, jit(r() < 0.25 ? GREY : [0.17, 0.105, 0.055], r, 0.2));
    const prof = []; for (let k = 0; k <= 10; k++) { const y = lerp(-H, H, k / 10); prof.push([rad(y) + off, y]); }
    const v0 = b.vcount;
    revolve(b, prof, { seg: 3, a0, a1, onV: (b, s, u) => b.extra(s === 0 || s === 1 ? 0.6 : 1, 0, 0.1, s === 0 || s === 1 ? 0.5 : 0) });
    for (let k = v0; k < b.vcount; k++) b.f32[k * 16 + 8] += i * 0.731;
    // stave ends
    revolve(b, [[R0 + off, H], [R0 - 0.022, H], [R0 - 0.022, H - 0.04]], { seg: 3, a0, a1 });
    revolve(b, [[R0 - 0.022, -H + 0.04], [R0 - 0.022, -H], [R0 + off, -H]], { seg: 3, a0, a1 });
  }
  pen(b, K.WOOD, [0.03, 0.02, 0.01]); revolve(b, [[R0 - 0.01, -H + 0.01], [R1 - 0.012, 0], [R0 - 0.01, H - 0.01]], { seg: 18 });
  for (const s of [-1, 1]) for (let i = -2; i <= 2; i++) {
    const w = 0.08, x = i * w, L = Math.sqrt(Math.max(0, (R0 - 0.02) ** 2 - (Math.abs(x) + 0.0) ** 2));
    pen(b, K.WOOD, jit(OAK, r, 0.2)); rbox(b, [x, s * (H - 0.04), 0], [w / 2 - 0.003, 0.01, Math.min(L, R0 - 0.03) * (Math.abs(i) === 2 ? 0.8 : 0.97)], 0.003, { seg: 1, grain: 2, uvo: r() * 9 });
  }
  pen(b, K.WOOD, [0.05, 0.03, 0.02]); for (const s of [-1, 1]) revolve(b, s > 0 ? [[R0 - 0.015, H - 0.05], [0.001, H - 0.05]] : [[0.001, -H + 0.05], [R0 - 0.015, -H + 0.05]], { seg: 18 });
  pen(b, K.METAL, IRON, 0, 0.35);
  for (const y of [-0.31, -0.17, 0.17, 0.31]) { const h = 0.022; revolve(b, [[rad(y - h) - 0.002, y - h], [rad(y - h) + 0.006, y - h + 0.002], [rad(y + h) + 0.006, y + h - 0.002], [rad(y + h) - 0.002, y + h]], { seg: 36 }); }
  return b;
} };
MODELS.barrel.shape = { type: 'box', half: [0.23, 0.38, 0.23] };

// ---------------------------------------------------------------- book (lies flat, spine at -x)
MODELS.book = { half: [0.085, 0.024, 0.115], mass: 0.9, build(ctx) {
  const b = mk(ctx, 'magic_prop2s', 3000), hx = 0.085, hy = 0.024, hz = 0.115;
  const leather = (part) => { pen(b, K.LEATHER, [1, 1, 1], part); b.extra(1, 1, 0.15, 0); };
  for (const s of [-1, 1]) {
    const P = s > 0 ? 3.0 : 2.0;
    leather(P); rbox(b, [0.004, s * (hy - 0.003), 0], [hx - 0.004, 0.003, hz], 0.002, { seg: 1 });
    // gilt border and lozenge
    pen(b, K.GILT, GOLD, P);
    const y = s * (hy + 0.0004), q = (x0, z0, x1, z1) => { const A = [x0, y, z1], B = [x1, y, z1], C = [x1, y, z0], D = [x0, y, z0]; s > 0 ? b.quad(A, B, C, D) : b.quad(D, C, B, A); };
    for (const m of [0.014, 0.02]) { const w = m === 0.014 ? 0.0025 : 0.001; const x0 = -hx + 0.012 + m, x1 = hx - m, z0 = -hz + m, z1 = hz - m; q(x0, z0, x1, z0 + w); q(x0, z1 - w, x1, z1); q(x0, z0, x0 + w, z1); q(x1 - w, z0, x1, z1); }
    const cx = 0.008, d = 0.03; const pts = [[cx, y, d * 1.3], [cx + d, y, 0], [cx, y, -d * 1.3], [cx - d, y, 0]];
    for (let i = 0; i < 4; i++) { const p = pts[i], n = pts[(i + 1) % 4], pi = v3.lerp(p, [cx, y, 0], 0.18), ni = v3.lerp(n, [cx, y, 0], 0.18); s > 0 ? b.quad(p, n, ni, pi) : b.quad(pi, ni, n, p); }
    const c4 = pts.map((p) => v3.lerp(p, [cx, y, 0], 0.6)); s > 0 ? b.quad(...c4) : b.quad(c4[3], c4[2], c4[1], c4[0]);
    // brass corners
    pen(b, K.METAL, BRASS, P, 0.4);
    for (const z of [-1, 1]) rbox(b, [hx - 0.011, s * (hy - 0.003), z * (hz - 0.011)], [0.0125, 0.0042, 0.0125], 0.002, { seg: 1 });
  }
  // spine
  leather(0);
  const sp = []; for (let i = 0; i <= 8; i++) { const a = -Math.PI / 2 + (i / 8) * Math.PI; sp.push([-hx + 0.008 - Math.cos(a) * 0.012, Math.sin(a) * hy]); }
  b.grid(8, 1, (u, v) => { const p = sp[Math.round(u * 8)]; return [p[0], p[1], lerp(hz, -hz, v)]; }, { uvScale: [0.06, 0.23] });
  for (const z of [-0.075, -0.03, 0.03, 0.075]) { leather(0); sweep(b, sp.map((p) => [p[0] - 0.0005, p[1], z]), 0.0028, { seg: 5 }); }
  pen(b, K.GILT, GOLD, 0); for (const z of [-0.052, 0.052, 0.095, -0.095]) sweep(b, sp.slice(1, 8).map((p) => [p[0] - 0.0006, p[1], z]), 0.0009, { seg: 4 });
  // page block split into leaves so it can fan open
  const L = 9;
  for (let i = 0; i < L; i++) {
    const s0 = i / L, s1 = (i + 1) / L, y0 = lerp(-hy + 0.006, hy - 0.006, s0), y1 = lerp(-hy + 0.006, hy - 0.006, s1), part = 0.02 + 0.96 * ((i + 0.5) / L);
    pen(b, K.PAPER, [0.62, 0.54, 0.38], part);
    const x0 = -hx + 0.006, x1 = hx - 0.006, z = hz - 0.006;
    // top & bottom faces subdivided along x for bending; edges
    b.grid(6, 1, (u, v) => [lerp(x0, x1, u), y1, lerp(z, -z, v)], { uvScale: [0.16, 0.22] });
    b.extra(0.85, 0, 0, 0);
    const e = (p, q) => b.quad([p[0], y0, p[1]], [q[0], y0, q[1]], [q[0], y1, q[1]], [p[0], y1, p[1]]);
    b.grid(1, 1, (u, v) => [x1 - 0.002 * Math.sin(((s0 + v) * Math.PI)), lerp(y0, y1, v), lerp(z, -z, u)]);
    for (let k = 0; k < 6; k++) { const a = lerp(x0, x1, k / 6), c = lerp(x0, x1, (k + 1) / 6); e([a, z], [c, z]); e([c, -z], [a, -z]); }
  }
  // ribbon bookmark
  pen(b, K.CLOTH, [0.3, 0.03, 0.02], 0.5);
  b.grid(1, 4, (u, v) => [0.01 + u * 0.008 + v * 0.01, -0.004 - v * v * 0.018, hz - 0.01 + v * 0.05]);
  return b;
} };

// ---------------------------------------------------------------- stool
MODELS.stool = { half: [0.17, 0.23, 0.17], mass: 4, build(ctx) {
  const b = mk(ctx), r = rng(3);
  pen(b, K.WOOD, OAK, 0, 0.3);
  revolve(b, [[0.001, 0.19], [0.16, 0.19], [0.172, 0.198], [0.175, 0.212], [0.168, 0.226], [0.15, 0.23], [0.08, 0.226], [0.001, 0.224]], { seg: 32, mod: (a) => 1 + 0.01 * Math.sin(a * 3) });
  const legs = [0, 1, 2].map((i) => (i / 3) * TAU + 0.3);
  const lp = smoothProf([[0.014, 0], [0.02, 0.03], [0.016, 0.08], [0.024, 0.16], [0.017, 0.24], [0.022, 0.27], [0.016, 0.3], [0.02, 0.44]], 24);
  for (const a of legs) {
    const top = [Math.cos(a) * 0.09, 0.2, Math.sin(a) * 0.09], bot = [Math.cos(a) * 0.165, -0.23, Math.sin(a) * 0.165];
    pen(b, K.WOOD, jit(OAKD, r, 0.2), 0, 0.15);
    const path = lp.map((p) => v3.lerp(bot, top, p[1] / 0.44));
    sweep(b, path, (t, i) => lp[i][0], { seg: 10 });
  }
  pen(b, K.WOOD, OAKD);
  for (let i = 0; i < 3; i++) { const P = (a) => [Math.cos(a) * 0.137, -0.07, Math.sin(a) * 0.137]; sweep(b, [P(legs[i]), P(legs[(i + 1) % 3])], 0.011, { seg: 8 }); }
  return b;
} };

// ---------------------------------------------------------------- lantern (carryable)
function lanternGeo(b, y0 = 0, s = 1) {
  b.push(m4.compose([0, y0, 0], 0, s));
  const hexR = 0.075;
  pen(b, K.METAL, IRON, 0, 0.3);
  b.lathe([[0.001, -0.15], [0.07, -0.15], [0.088, -0.14], [0.09, -0.125], [0.08, -0.118], [0.078, -0.105], [0.001, -0.105]], { seg: 6, flat: true });
  b.lathe([[0.001, 0.07], [0.08, 0.07], [0.095, 0.078], [0.095, 0.088], [0.07, 0.10], [0.04, 0.135], [0.03, 0.15], [0.036, 0.158], [0.02, 0.175], [0.001, 0.185]], { seg: 6, flat: true });
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU, a2 = ((i + 1) / 6) * TAU, P = (a, y, r = hexR + 0.004) => [Math.cos(a) * r, y, -Math.sin(a) * r];
    pen(b, K.METAL, IRON, 0, 0.4); sweep(b, [P(a, -0.11), P(a, 0.075)], 0.006, { seg: 6 });
    sweep(b, [P(a, -0.02), P(a2, -0.02)], 0.003, { seg: 4 });
    // gothic arch tracery in each pane
    const m = (u, y) => v3.lerp(P(a, y), P(a2, y), u);
    sweep(b, [m(0, 0.02), m(0.15, 0.045), m(0.5, 0.068), m(0.85, 0.045), m(1, 0.02)], 0.0028, { seg: 4 });
  }
  pen(b, K.METAL, BRASS, 0, 0.4); torus(b, [0, 0.205, 0], 0.026, 0.004, { axis: 'z', seg: 16, sides: 6 });
  revolve(b, [[0.001, -0.105], [0.03, -0.105], [0.032, -0.095], [0.024, -0.09]], { seg: 12 });
  pen(b, K.WAX, [0.75, 0.66, 0.5]);
  revolve(b, [[0.02, -0.095], [0.02, -0.06], [0.019, -0.035], [0.016, -0.03], [0.008, -0.036], [0.001, -0.037]], { seg: 12, onV: (b, s, u) => b.extra(1, 0, 0, u) });
  pen(b, K.WOOD, [0.02, 0.02, 0.02]); sweep(b, [[0, -0.037, 0], [0.001, -0.026, 0]], 0.0015, { seg: 4 });
  b.pop();
}
function lanternGlass(b, y0 = 0, s = 1) {
  b.push(m4.compose([0, y0, 0], 0, s)); b.material('magic_glass');
  b.lathe([[0.076, -0.105], [0.076, 0.07]], { seg: 6, flat: true }); b.pop();
}
MODELS.lantern = { half: [0.085, 0.15, 0.085], mass: 1.5, flame: [0, -0.03, 0], build(ctx) { const b = mk(ctx); lanternGeo(b); lanternGlass(b); return b; } };

// ---------------------------------------------------------------- trunk (school luggage)
MODELS.trunk = { half: [0.42, 0.24, 0.25], mass: 30, build(ctx) {
  const b = mk(ctx), [hx, hy, hz] = this.half;
  pen(b, K.LEATHER, [1, 1, 1]); b.extra(1, 1, 0.2, 0);
  rbox(b, [0, -0.06, 0], [hx, hy - 0.06, hz], 0.02);
  rbox(b, [0, hy - 0.065, 0], [hx + 0.004, 0.062, hz + 0.004], 0.03, { seg: 3 });
  pen(b, K.WOOD, [0.02, 0.015, 0.01]); rbox(b, [0, hy - 0.125, 0], [hx - 0.004, 0.006, hz - 0.004], 0.002, { seg: 1 });
  for (const x of [-0.24, 0.24]) {
    pen(b, K.WOOD, OAK, 0, 0.3);
    rbox(b, [x, -0.005, 0], [0.03, hy + 0.006, hz + 0.01], 0.012);
  }
  pen(b, K.WOOD, OAKD, 0, 0.3); rbox(b, [0, -hy + 0.02, 0], [hx + 0.008, 0.022, hz + 0.008], 0.008, { seg: 1 });
  pen(b, K.METAL, BRASS, 0, 0.1);
  for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) rbox(b, [x * (hx - 0.02), y * (hy - 0.02), z * (hz - 0.02)], [0.03, 0.03, 0.03], 0.016);
  rbox(b, [0, hy - 0.13, hz + 0.008], [0.04, 0.05, 0.008], 0.006);
  pen(b, K.METAL, [0.02, 0.02, 0.02]); rbox(b, [0, hy - 0.14, hz + 0.016], [0.005, 0.012, 0.002], 0.001, { seg: 1 });
  pen(b, K.LEATHER, [0.08, 0.045, 0.02], 0, 0.4);
  for (const s of [-1, 1]) { const p = []; for (let i = 0; i <= 8; i++) { const u = i / 8; p.push([s * (hx + Math.sin(u * Math.PI) * 0.035), 0.02 - Math.sin(u * Math.PI) * 0.03, (u - 0.5) * 0.16]); } sweep(b, p, [0.006, 0.016], { seg: 6 }); }
  return b;
} };

// ---------------------------------------------------------------- cauldron
MODELS.cauldron = { half: [0.2, 0.19, 0.2], mass: 14, build(ctx) {
  const b = mk(ctx);
  pen(b, K.METAL, [0.07, 0.07, 0.075], 0, 0.15);
  const out = smoothProf([[0.001, -0.14], [0.1, -0.13], [0.18, -0.07], [0.205, 0.02], [0.18, 0.11], [0.155, 0.15]], 20);
  revolve(b, [...out, [0.17, 0.158], [0.172, 0.17], [0.158, 0.176], [0.145, 0.165]], { seg: 36 });
  b.extra(0.4, 0, 0, 0.6);
  revolve(b, [[0.145, 0.165], ...out.slice(0, -1).reverse().map(([r, y]) => [Math.max(0.001, r - 0.012), y + 0.012])], { seg: 36 });
  pen(b, K.GLASS, [0.03, 0.08, 0.05]); revolve(b, [[0.165, 0.09], [0.001, 0.09]], { seg: 28 });
  pen(b, K.METAL, [0.07, 0.07, 0.075], 0, 0.3);
  for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU; sweep(b, [[Math.cos(a) * 0.11, -0.11, Math.sin(a) * 0.11], [Math.cos(a) * 0.14, -0.15, Math.sin(a) * 0.14], [Math.cos(a) * 0.15, -0.19, Math.sin(a) * 0.15]], (t) => 0.022 - t * 0.01, { seg: 8 }); }
  const h = []; for (let i = 0; i <= 16; i++) { const a = (i / 16) * Math.PI; h.push([Math.cos(a) * 0.175, 0.15 + Math.sin(a) * 0.06, Math.sin(a) * 0.17]); }
  sweep(b, h, 0.007, { seg: 6 });
  torus(b, [0, 0.03, 0], 0.205, 0.006, { seg: 36, sides: 6 });
  return b;
} };

// ---------------------------------------------------------------- urn (breakable) + shards
const URN = smoothProf([[0.07, -0.2], [0.085, -0.19], [0.08, -0.17], [0.12, -0.1], [0.15, 0.0], [0.135, 0.08], [0.08, 0.14], [0.062, 0.17], [0.075, 0.2]], 36);
const urnR = (y) => { for (let i = 1; i < URN.length; i++) if (URN[i][1] >= y) { const a = URN[i - 1], c = URN[i]; return lerp(a[0], c[0], saturate((y - a[1]) / (c[1] - a[1] || 1))); } return URN[URN.length - 1][0]; };
function urnPen(b, y) {
  // banded decoration
  const band = (Math.abs(y - 0.0) < 0.035), line = Math.abs(Math.abs(y) - 0.045) < 0.006 || Math.abs(y - 0.165) < 0.006;
  if (line) pen(b, K.GILT, GOLD); else if (band) { pen(b, K.GLAZE, [0.28, 0.23, 0.17]); } else { pen(b, K.GLAZE, [1, 1, 1]); b.extra(1, 1, y > 0.19 || y < -0.185 ? 0.6 : 0, 0); }
}
MODELS.urn = { half: [0.14, 0.2, 0.14], mass: 3, build(ctx) {
  const b = mk(ctx);
  const onV = (b, s, u, p) => urnPen(b, p[1]);
  urnPen(b, 0.1);
  revolve(b, [[0.001, -0.2], ...URN, [0.078, 0.204], [0.07, 0.207]], { seg: 40, onV });
  pen(b, K.CLAY, [0.3, 0.2, 0.13]); b.extra(0.5, 0, 0, 0.3);
  revolve(b, [[0.07, 0.207], ...URN.slice(4).reverse().map(([r, y]) => [r - 0.01, y]), [0.001, -0.17]], { seg: 40 });
  urnPen(b, 0.1);
  for (const s of [-1, 1]) { const p = []; for (let i = 0; i <= 12; i++) p.push(catmullRom([[s * 0.06, 0.165, 0], [s * 0.12, 0.185, 0], [s * 0.165, 0.14, 0], [s * 0.16, 0.09, 0], [s * 0.135, 0.06, 0]], i / 12)); sweep(b, p, (t) => [0.014, 0.008 + 0.004 * Math.abs(t - 0.5)], { seg: 8, up: [0, 0, 1] }); }
  return b;
} };
/** Fracture the urn into curved shards. Returns [{builder, center, half}] */
export function urnShards(ctx, seed = 7) {
  const r = rng(seed), rows = 5, out = [];
  const ys = [-0.2]; for (let i = 1; i < rows; i++) ys.push(-0.2 + (0.4 * i) / rows + (r() - 0.5) * 0.03); ys.push(0.205);
  // shared jagged boundary per row line
  const NA = 48, edge = ys.map((y, i) => [...Array(NA)].map((_, j) => (i === 0 || i === rows ? y : y + Math.sin((j / NA) * TAU * 3 + i * 2) * 0.018 + (r() - 0.5) * 0.012)));
  const E = (i, a) => { const f = (((a / TAU) % 1) + 1) % 1 * NA, j = Math.floor(f) % NA; return lerp(edge[i][j], edge[i][(j + 1) % NA], f - Math.floor(f)); };
  for (let i = 0; i < rows; i++) {
    const n = i === 0 ? 3 : i === rows - 1 ? 3 : 5, cuts = [r() * TAU]; for (let k = 1; k < n; k++) cuts.push(cuts[0] + ((k + (r() - 0.5) * 0.5) / n) * TAU); cuts.push(cuts[0] + TAU);
    const skew = [...Array(n)].map(() => (r() - 0.5) * 0.5); skew.push(skew[0]);
    for (let k = 0; k < n; k++) {
      const b = mk(ctx, 'magic_prop', 400);
      const am = (cuts[k] + cuts[k + 1]) / 2, ym = (ys[i] + ys[i + 1]) / 2, rm = urnR(ym);
      const C = [Math.cos(am) * rm * 0.93, ym, -Math.sin(am) * rm * 0.93];
      const P = (u, v, inset = 0) => { const a = lerp(cuts[k] + skew[k] * (v - 0.5) + Math.sin(v * 9 + k) * 0.03, cuts[k + 1] + skew[k + 1] * (v - 0.5) + Math.sin(v * 9 + ((k + 1) % n)) * 0.03, u); const y = lerp(E(i, a), E(i + 1, a), v), rr = urnR(Math.min(0.2, y)) - inset; return [Math.cos(a) * rr - C[0], y - C[1], -Math.sin(a) * rr - C[2]]; };
      const nu = 6, nv = 6, th = 0.011;
      b.grid(nu, nv, (u, v) => P(u, v), { uvScale: [0.2, 0.1], onVertex: (b, u, v, p) => urnPen(b, p[1] + C[1]) });
      pen(b, K.CLAY, [0.42, 0.3, 0.2]);
      b.grid(nu, nv, (u, v) => P(u, v, th), { flip: true, uvScale: [0.2, 0.1] });
      const strip = (f, m, flip) => b.grid(m, 1, (u, v) => f(u, v * th), { flip });
      strip((u, d) => P(u, 0, d), nu, true); strip((u, d) => P(u, 1, d), nu, false); strip((u, d) => P(0, u, d), nv, false); strip((u, d) => P(1, u, d), nv, true);
      if (i === 0) { const c0 = [-C[0], -0.2 - C[1], -C[2]]; for (let s = 0; s < nu; s++) { b.triangle(c0, P((s + 1) / nu, 0), P(s / nu, 0)); b.triangle([c0[0], c0[1] + th, c0[2]], P(s / nu, 0, th).map((v, q) => v + (q === 1 ? th : 0)), P((s + 1) / nu, 0, th).map((v, q) => v + (q === 1 ? th : 0))); } }
      out.push({ b, center: C, size: Math.max(0.04, (cuts[k + 1] - cuts[k]) * rm * 0.5) });
    }
  }
  return out;
}

// ---------------------------------------------------------------- static dressing
export function buildTable(ctx) { // top at y=0.78, origin on floor
  const b = mk(ctx), r = rng(21), W = 0.8, D = 0.4, H = 0.78;
  for (let i = 0; i < 4; i++) { pen(b, K.WOOD, jit(OAK, r, 0.15), 0, 0.2); rbox(b, [(r() - 0.5) * 0.01, H - 0.025, -D + 0.1 + i * 0.2], [W + (r() - 0.5) * 0.015, 0.025, 0.098], 0.008, { grain: 0, uvo: r() * 9 }); }
  pen(b, K.WOOD, OAKD, 0, 0.2);
  for (const x of [-1, 1]) {
    const X = x * (W - 0.2);
    rbox(b, [X, 0.04, 0], [0.045, 0.04, D - 0.04], 0.012); rbox(b, [X, H - 0.085, 0], [0.04, 0.035, D - 0.06], 0.01);
    rbox(b, [X, 0.38, 0], [0.035, 0.32, 0.07], 0.01, { grain: 1 });
    for (const z of [-1, 1]) rbeam(b, [X, 0.08, z * 0.26], [X, 0.36, z * 0.05], 0.05, 0.05, 0.008);
  }
  rbox(b, [0, 0.3, 0], [W - 0.12, 0.04, 0.025], 0.008, { grain: 0 });
  for (const x of [-1, 1]) rbox(b, [x * (W - 0.145), 0.3, 0], [0.012, 0.07, 0.015], 0.004, { seg: 1 });
  return b;
}

export function lampPost(ctx) {
  const b = mk(ctx);
  pen(b, K.STONE, [0.15, 0.14, 0.125], 0, 0.3);
  revolve(b, [[0.26, -0.4], [0.23, 0.1], [0.2, 0.2], [0.13, 0.27], [0.06, 0.29]], { seg: 10, mod: (a, y) => 1 + 0.1 * noise2(Math.cos(a) * 2 + y * 3, Math.sin(a) * 2) });
  pen(b, K.WOOD, [0.085, 0.058, 0.036], 0, 0.25);
  rbox(b, [0, 1.3, 0], [0.055, 1.15, 0.055], 0.012, { grain: 1, div: 3, taper: (x, y, z) => { const k = 1 - y * 0.12; return [x * k + Math.sin(y * 3) * 0.006, y, z * k]; } });
  rbox(b, [0, 2.46, 0], [0.06, 0.02, 0.06], 0.01, { seg: 1 });
  rbeam(b, [-0.12, 2.36, 0], [0.56, 2.38, 0], 0.075, 0.065, 0.01);
  rbeam(b, [0.03, 1.98, 0], [0.32, 2.35, 0], 0.05, 0.045, 0.008);
  pen(b, K.METAL, IRON, 0, 0.3);
  for (const y of [0.45, 2.2]) rbox(b, [0, y, 0], [0.064 - (y - 1.3) * 0.007, 0.018, 0.064 - (y - 1.3) * 0.007], 0.004, { seg: 1 });
  for (let i = 0; i < 4; i++) torus(b, [0.45, 2.325 - i * 0.026, 0], 0.013, 0.0035, { axis: i % 2 ? 'x' : 'z', seg: 10, sides: 4 });
  b.push(m4.compose([0.45, 0, 0])); lanternGeo(b, 1.96, 1.3); lanternGlass(b, 1.96, 1.3); b.pop();
  return b;
}
export const LAMP_FLAME = [0.45, 1.96 - 0.03 * 1.3, 0];

export function buildBench(ctx) {
  const b = mk(ctx), r = rng(4);
  for (let i = 0; i < 3; i++) { pen(b, K.WOOD, jit(GREY, r, 0.15).map((c, k) => c * [1.1, 1, 0.9][k]), 0, 0.3); rbox(b, [0, 0.44, (i - 1) * 0.135], [0.85, 0.025, 0.064], 0.01, { grain: 0, uvo: r() * 7 }); }
  pen(b, K.STONE, [0.16, 0.15, 0.135], 0, 0.3);
  for (const x of [-0.6, 0.6]) { rbox(b, [x, 0.16, 0], [0.09, 0.26, 0.17], 0.03, { seg: 2, div: 2, taper: (X, Y, Z) => [X * (1 + 0.1 * noise2(Y * 8 + x, Z * 8)), Y, Z * (0.8 + 0.3 * Math.abs(Y) * 3)] }); }
  return b;
}

export function buildPlinth(ctx) { // stone pedestal, top at 0.8
  const b = mk(ctx);
  pen(b, K.STONE, [0.17, 0.16, 0.145], 0, 0.3);
  b.lathe([[0.26, -0.2], [0.26, 0.08], [0.23, 0.11], [0.2, 0.12], [0.19, 0.16], [0.15, 0.2]], { seg: 8, flat: true, phase: Math.PI / 8 });
  revolve(b, [[0.15, 0.2], [0.135, 0.3], [0.125, 0.55], [0.14, 0.64]], { seg: 32, mod: (a) => 1 - 0.06 * Math.max(0, Math.cos(a * 12)) });
  b.lathe([[0.14, 0.64], [0.17, 0.67], [0.18, 0.7], [0.23, 0.74], [0.24, 0.76], [0.24, 0.8], [0.001, 0.8]], { seg: 8, flat: true, phase: Math.PI / 8 });
  return b;
}

export function buildCandle(ctx, h = 0.16, rad = 0.022, seed = 1) {
  const b = mk(ctx, 'magic_prop', 800), r = rng(seed);
  pen(b, K.METAL, BRASS, 0, 0.3);
  revolve(b, smoothProf([[0.001, 0], [0.05, 0.002], [0.055, 0.012], [0.03, 0.014], [rad + 0.006, 0.02], [rad + 0.006, 0.035]], 10), { seg: 20 });
  pen(b, K.WAX, [0.66, 0.58, 0.44]);
  const y0 = 0.02, prof = []; for (let i = 0; i <= 8; i++) prof.push([rad * (1 - i * 0.004), y0 + (h * i) / 8]);
  prof.push([rad * 0.85, y0 + h + 0.004], [rad * 0.5, y0 + h - 0.006], [0.001, y0 + h - 0.008]);
  const drips = [...Array(5)].map(() => [r() * TAU, 0.2 + r() * 0.6]);
  revolve(b, prof, { seg: 16, mod: (a, y, u) => { let m = 1; for (const [da, dl] of drips) { const d = Math.atan2(Math.sin(a - da), Math.cos(a - da)); const yy = (y0 + h - y) / h; if (yy < dl && u < 0.8) m += 0.12 * Math.exp(-d * d * 12); } return [m, u > 0.7 ? 0.003 * Math.sin(a * 2 + seed) : 0]; }, onV: (b, s, u, p) => b.extra(1, 0, 0, saturate(1 - (y0 + h - p[1]) / 0.25)) });
  pen(b, K.WOOD, [0.02, 0.02, 0.02]); sweep(b, [[0, y0 + h - 0.008, 0], [0.002, y0 + h + 0.006, 0]], 0.0015, { seg: 4 });
  return b;
}

export function buildLetter(ctx) {
  const b = mk(ctx, 'magic_prop2s', 600), hx = 0.11, hz = 0.075;
  const part = (x) => 4 + saturate(Math.abs(x) / hx);
  const sheet = (y, inset, c) => { pen(b, K.PAPER, c); b.grid(10, 4, (u, v) => [lerp(-hx + inset, hx - inset, u), y, lerp(hz - inset, -hz + inset, v)], { onVertex: (b, u, v, p) => b.user(K.PAPER, part(p[0])), flip: y < 0 }); };
  sheet(0.002, 0, [0.72, 0.62, 0.44]); sheet(-0.002, 0, [0.66, 0.56, 0.4]);
  // envelope flaps
  pen(b, K.PAPER, [0.6, 0.5, 0.34]);
  const tri = (A, B, C) => { const n = 4; for (let i = 0; i < n; i++) for (let j = 0; j < n - i; j++) {
    const P = (i, j) => [A[0] + (B[0] - A[0]) * i / n + (C[0] - A[0]) * j / n, 0.0035, A[1] + (B[1] - A[1]) * i / n + (C[1] - A[1]) * j / n];
    const T = (p, q, s) => { const ids = [p, q, s].map((v) => { b.user(K.PAPER, part(v[0])); return b.vertex(v[0], v[1], v[2], 0, 1, 0, v[0], v[2]); }); b.tri(...ids); };
    T(P(i, j), P(i + 1, j), P(i, j + 1)); if (j < n - i - 1) T(P(i + 1, j), P(i + 1, j + 1), P(i, j + 1)); } };
  tri([-hx, -hz], [hx, -hz], [0, 0.015]);
  pen(b, K.PAPER, [0.64, 0.54, 0.38]); tri([hx, hz], [-hx, hz], [0, -0.005]);
  // ink address on the back
  pen(b, K.GLOW, [0.05, 0.3, 0.15]);
  const r = rng(9);
  for (let l = 0; l < 3; l++) { let x = -0.06 + l * 0.008; const z = -0.025 + l * 0.022; while (x < 0.05 - l * 0.01) { const w = 0.008 + r() * 0.02; b.user(K.GLOW, part(x)); const y = -0.003; const i0 = b.vertex(x, y, z, 0, -1, 0); b.vertex(x + w, y, z, 0, -1, 0); b.vertex(x + w, y, z + 0.004, 0, -1, 0); b.vertex(x, y, z + 0.004, 0, -1, 0); b.quadIdx(i0, i0 + 1, i0 + 2, i0 + 3); x += w + 0.007; } }
  pen(b, K.WAX, [0.35, 0.02, 0.02], 4);
  revolve(b, [[0.001, 0.003], [0.017, 0.004], [0.018, 0.007], [0.013, 0.009], [0.009, 0.0075], [0.001, 0.008]], { seg: 16, at: [0, 0, 0.012], mod: (a) => 1 + 0.08 * Math.sin(a * 5) });
  return b;
}
