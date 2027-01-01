// Instanced props for the library.
import { TAU, PI, lerp, curve, clamp, OAK, OAK2, GILT, BRASS, SPINES, DARK_SPINES, fz, fzn, fx, fxn, fy, fyn, q4, fbox, rail, stile, fieldPanel, bar2, ring2, foil, circle2, disc2, flatBook, bookPile, books3d, archPts, shift, opening, chain, padlock, strap, starPts, bez } from './common.js';

/** Half-cylinder banker's shade along x, centred at origin, opening down. */
export function shade(g, L = 0.36, r = 0.085, col = [0.025, 0.26, 0.085]) {
  const n = g.lod ? 4 : 8;
  g.m('library_shade');
  const P = (i, x, k = 1) => { const a = (i / n) * PI; return [x, Math.sin(a) * r * 0.85 * k, Math.cos(a) * r * k]; };
  // outer with a gradient: brighter toward the rim
  const base = g.vcount;
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * PI, k = 1.5 - 1.15 * Math.sin(a);
    g.color(col[0] * k, col[1] * k, col[2] * k);
    for (const x of [-L / 2, L / 2]) g.vertex(x, Math.sin(a) * r * 0.85, Math.cos(a) * r, 0, Math.sin(a), Math.cos(a), x, i * 0.03);
  }
  for (let i = 0; i < n; i++) { const a = base + i * 2; g.quadIdx(a, a + 1, a + 3, a + 2); }
  for (const s of [-1, 1]) {
    g.color(col[0] * 0.8, col[1] * 0.8, col[2] * 0.8);
    const c = g.vertex(s * L / 2, 0, 0, s, 0, 0);
    for (let i = 0; i <= n; i++) { const p = P(i, s * L / 2); g.vertex(p[0], p[1], p[2], s, 0, 0); }
    for (let i = 0; i < n; i++) s > 0 ? g.tri(c, c + 1 + i, c + 2 + i) : g.tri(c, c + 2 + i, c + 1 + i);
  }
  g.m('library_bulb').color(1, 0.72, 0.4); fyn(g, -L / 2 + 0.01, -r + 0.01, L / 2 - 0.01, r - 0.01, 0.012);
  g.c(1).m(BRASS);
  if (!g.lod) { g.bx(-L / 2 - 0.004, -0.006, r - 0.004, L / 2 + 0.004, 0.006, r + 0.004); g.bx(-L / 2 - 0.004, -0.006, -r - 0.004, L / 2 + 0.004, 0.006, -r + 0.004); for (const s of [-1, 1]) g.bx(s * L / 2 - 0.004, -0.006, -r, s * L / 2 + 0.004, 0.006, r); }
}

export function bankersLamp(g) {
  g.m(BRASS);
  g.lathe([[0.085, 0], [0.085, 0.015], [0.06, 0.03], [0.025, 0.045], [0.014, 0.07], [0.012, 0.3], [0.02, 0.31], [0.012, 0.33]], { seg: 10 });
  g.tube(curve(6, (t) => [0, 0.32 + 0.1 * Math.sin(t * 1.8), -0.0 + 0.06 * (1 - Math.cos(t * 1.8))]), 0.01, { seg: 5 });
  g.bx(-0.2, 0.405, 0.05, 0.2, 0.42, 0.065);
  for (const s of [-1, 1]) g.bx(s * 0.195 - 0.006, 0.37, 0.05, s * 0.195 + 0.006, 0.42, 0.065);
  if (!g.lod) { g.bx(0.08, 0.27, 0.09, 0.084, 0.36, 0.094); g.ball(0.082, 0.268, 0.092, 0.008, 5); }
  g.in(0, 0.355, 0.07, [0.25, 0, 0], () => shade(g, 0.36, 0.085));
}

/** Double-headed standard lamp for the middle of a reading table. */
export function twinLamp(g) {
  g.m(BRASS);
  g.lathe([[0.11, 0], [0.11, 0.02], [0.07, 0.04], [0.03, 0.07], [0.035, 0.1], [0.016, 0.14], [0.014, 0.4], [0.03, 0.43], [0.015, 0.47], [0.02, 0.52], [0, 0.56]], { seg: 10 });
  for (const s of [-1, 1]) {
    g.tube(curve(6, (t) => [0, 0.36 + 0.12 * Math.sin(t * 2.2), s * 0.2 * t]), 0.011, { seg: 5 });
    g.in(0, 0.4, s * 0.2, [s * 0.3, 0, 0], () => shade(g, 0.42, 0.09));
    g.m(BRASS); g.bx(-0.01, 0.44, s * 0.2 - 0.01, 0.01, 0.49, s * 0.2 + 0.01);
  }
}

function turnedLeg(g, x, z, h, r) {
  if (g.lod) { g.bx(x - r, 0, z - r, x + r, h, z + r, 'yY'); return; }
  g.lathe([[r * 0.7, 0], [r, h * 0.08], [r * 0.7, h * 0.16], [r * 1.25, h * 0.45], [r * 0.75, h * 0.75], [r * 1.05, h * 0.82], [r, h]], { x, z, seg: 6 });
}

/** Gothic library chair, sitter faces +z. */
function chair(g) {
  g.m(OAK2);
  g.bb(0, 0.425, 0, 0.46, 0.04, 0.44, 0.012);
  for (const s of [-1, 1]) {
    turnedLeg(g, s * 0.2, 0.19, 0.41, 0.022);
    g.bb(s * 0.2, 0.52, -0.2, 0.042, 1.04, 0.042, 0.008);
    if (!g.lod) { g.lathe([[0.02, 1.04], [0.03, 1.07], [0, 1.13]], { x: s * 0.2, z: -0.2, seg: 6 }); g.bx(s * 0.2 - 0.012, 0.16, -0.2, s * 0.2 + 0.012, 0.185, 0.19, 'zZ'); }
  }
  g.bx(-0.2, 0.2, 0.18, 0.2, 0.225, 0.2, 'xX');
  g.bb(0, 0.6, -0.2, 0.38, 0.05, 0.03, 0.008);
  // arched crest rail
  const crest = [[-0.2, 0.93], [0.2, 0.93], [0.2, 1.0], [0.1, 1.03], [0, 1.08], [-0.1, 1.03], [-0.2, 1.0]];
  g.prism(crest, -0.215, -0.185);
  if (g.lod) g.bx(-0.12, 0.62, -0.21, 0.12, 0.93, -0.19, 'yY');
  else {
    for (const x of [-0.12, 0, 0.12]) g.bx(x - 0.012, 0.62, -0.21, x + 0.012, 0.94, -0.19, 'yY');
    for (const x of [-0.06, 0.06]) bar2(g, shift(archPts('gothic', 0.1, 0.1, 3, { sill: false }), x, 0.82), 0.016, 0.018, -0.2);
  }
  g.m('leather').tintable(true);
  g.bb(0, 0.46, 0.01, 0.4, 0.04, 0.38, 0.015, { soft: 0.8, skip: 'y' });
  g.tintable(false);
}

/** Open book, larger and nicer. */
export function openBook(g, w = 0.22, d = 0.3, col = [0.3, 0.08, 0.05], o = {}) {
  const n = g.lod ? 2 : 6;
  g.m('library_spine').c(col);
  g.bx(-w - 0.012, 0, -d / 2 - 0.01, w + 0.012, 0.01, d / 2 + 0.01, 'y');
  g.c(1);
  const th = o.th || 0.03;
  const H = (u) => 0.012 + th * (0.35 + 0.65 * Math.sin(Math.min(1, u * 2.2) * PI / 2)) * (1 - 0.25 * u);
  for (const s of [-1, 1]) {
    g.m(o.page || 'paper').c(o.pageCol || [0.85, 0.8, 0.72]);
    g.surf(n, 1, (u, v) => [s * u * w, H(u), d / 2 - v * d], { facing: [0, 1, 0], uv: (u, v) => [s > 0 ? u : 1 - u, v] });
    g.c(1).m('pages').c(0.85);
    for (const e of [-1, 1]) for (let i = 0; i < n; i++) { const u0 = i / n, u1 = (i + 1) / n; g.face([s * u0 * w, 0.01, (e * d) / 2], [s * u1 * w, 0.01, (e * d) / 2], [s * u1 * w, H(u1), (e * d) / 2], [s * u0 * w, H(u0), (e * d) / 2], [0, 0, e]); }
    g.face([s * w, 0.01, -d / 2], [s * w, 0.01, d / 2], [s * w, H(1), d / 2], [s * w, H(1), -d / 2], [s, 0, 0]);
    g.c(1);
  }
  if (o.ribbon !== false && !g.lod) { g.m('wool_red'); g.card([0.01, H(0.1) + 0.003, -d / 2], [0.025, H(0.1) + 0.003, -d / 2], [0.06, H(0.27) + 0.004, d / 2 + 0.08], [0.045, H(0.2) + 0.004, d / 2 + 0.08]); }
}

/** Closed book with raised bands and gilt, lying flat, spine at -x. */
export function tome(g, w, t, d, col, o = {}) {
  const hw = w / 2, hd = d / 2, c = Math.min(0.012, t * 0.15);
  if (o.tint) g.m('leather').tintable(true); else g.m(o.mat || 'library_spine').c(col);
  if (g.lod) { g.bx(-hw, 0, -hd, hw, t, hd); g.tintable(false); g.c(1); return; }
  if (o.cheap) { g.bx(-hw, 0, -hd, hw, c, hd, 'y'); g.bx(-hw, t - c, -hd, hw, t, hd); }
  else { g.bb(0, c / 2, 0, w, c, d, c * 0.4); g.bb(0, t - c / 2, 0, w, c, d, c * 0.4); }
  g.in(-hw + c, t / 2, 0, [PI / 2, 0, 0], () => g.lathe([[t / 2, -hd], [t / 2, hd]], { seg: 6, arc: PI, phase: PI / 2 }), [0.5, 1, 1]);
  g.tintable(false); g.c(1);
  g.m('pages').c(o.pageCol || [0.9, 0.85, 0.75]); g.bx(-hw + c, c, -hd + 0.008, hw - 0.008, t - c, hd - 0.008, 'yYx'); g.c(1);
  const metal = o.metal || GILT;
  g.m(metal).c(o.metal ? [1, 1, 1] : [0.8, 0.75, 0.65]);
  for (let i = 0; i < 4; i++) { const z = -hd + d * (0.15 + i * 0.233); g.bx(-hw - t * 0.25 + c - 0.002, t * 0.15, z - 0.005, -hw + c * 0.5, t * 0.85, z + 0.005, 'X'); }
  // tooled border on the cover
  const m = w * 0.12, y = t + 0.0015, l = 0.006;
  fy(g, -hw + m, -hd + m, hw - m, -hd + m + l, y); fy(g, -hw + m, hd - m - l, hw - m, hd - m, y);
  fy(g, -hw + m, -hd + m, -hw + m + l, hd - m, y); fy(g, hw - m - l, -hd + m, hw - m, hd - m, y);
  g.hfill([[0, -d * 0.18], [w * 0.18, 0], [0, d * 0.18], [-w * 0.18, 0]], y);
  if (o.clasp) {
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) { if (sx < 0) continue; g.bx(hw - 0.05, -0.002, sz > 0 ? hd - 0.05 : -hd - 0.003, hw + 0.003, t + 0.003, sz > 0 ? hd + 0.003 : -hd + 0.05); }
    for (const z of [-0.25, 0.25]) g.bx(hw - 0.06, t * 0.3, z * d - 0.015, hw + 0.008, t + 0.004, z * d + 0.015);
  }
  g.c(1);
}

// invented continents as blobs on the sphere [lon, lat, rx, ry]
const LANDS = [[0.3, 0.55, 0.55, 0.3], [0.6, 0.1, 0.25, 0.4], [0.75, -0.35, 0.15, 0.25], [1.5, 0.6, 0.7, 0.28], [1.9, 0.25, 0.3, 0.25], [2.6, -0.4, 0.3, 0.18], [3.9, 0.6, 0.5, 0.32], [4.1, 0.2, 0.18, 0.2], [4.5, -0.25, 0.25, 0.38], [4.6, -0.65, 0.1, 0.2], [5.6, 0.9, 0.3, 0.15], [3.2, 0.1, 0.12, 0.1]];
function land(lon, lat) {
  let v = -1;
  for (const [a, b, rx, ry] of LANDS) { let d = lon - a; d = Math.atan2(Math.sin(d), Math.cos(d)); v = Math.max(v, 1 - Math.hypot(d / rx, (lat - b) / ry)); }
  v += 0.22 * Math.sin(lon * 7 + lat * 5) * Math.sin(lat * 9 - lon * 3) + 0.12 * Math.sin(lon * 17 + lat * 13);
  if (lat < -1.25) v = 1;
  return v;
}
/** Painted globe. */
export function globeBall(g, r, mat = 'library_globe', seg = 24) {
  const cel = mat === 'library_celestial';
  const nu = g.lod ? 16 : r < 0.2 ? 20 : 40, nv = nu / 2;
  g.m('library_globe2');
  const sea = cel ? [0.05, 0.08, 0.2] : [0.36, 0.42, 0.36], lnd = cel ? [0.1, 0.14, 0.3] : [0.78, 0.6, 0.36], lnd2 = cel ? [0.16, 0.2, 0.36] : [0.6, 0.42, 0.24];
  const base = g.vcount;
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
    const lon = (i / nu) * TAU, lat = (j / nv - 0.5) * PI, c = Math.cos(lat), x = c * Math.cos(lon), y = Math.sin(lat), z = -c * Math.sin(lon);
    const L = land(lon, lat), k = clamp(L * 6 + 0.5, 0, 1), m = clamp(L * 1.5, 0, 1);
    g.color(lerp(sea[0], lerp(lnd[0], lnd2[0], m), k), lerp(sea[1], lerp(lnd[1], lnd2[1], m), k), lerp(sea[2], lerp(lnd[2], lnd2[2], m), k));
    g.vertex(x * r, y * r, z * r, x, y, z, lon * r, lat * r);
  }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = base + j * (nu + 1) + i; g.quadIdx(a, a + 1, a + nu + 2, a + nu + 1); }
  g.c(1);
  if (g.lod || r < 0.2) return;
  if (cel) g.m(GILT); else g.m('paint').c(0.25, 0.16, 0.1);
  const t = r * 0.006;
  for (const la of [-0.8, -0.4, 0, 0.4, 0.8]) g.lathe([[Math.cos(la) * r * 1.004, Math.sin(la) * r - t], [Math.cos(la) * r * 1.004, Math.sin(la) * r + t]], { seg: 40 });
  for (let i = 0; i < 6; i++) g.in(0, 0, 0, [PI / 2, (i / 6) * PI, 0], () => g.lathe([[r * 1.004, -t], [r * 1.004, t]], { seg: 40 }));
  if (cel) { g.m('glow_soft').c(1, 0.85, 0.55); for (let i = 0; i < 40; i++) { const a = i * 2.39996, y = 1 - (2 * (i + 0.5)) / 40, q = Math.sqrt(1 - y * y); g.ball(Math.cos(a) * q * r, y * r, Math.sin(a) * q * r, r * (i % 5 ? 0.012 : 0.022), 4); } }
  g.c(1);
}

export function globeStand(g, r = 0.4, H = 1.05) {
  const R2 = r * 1.25;
  g.m(OAK2);
  // horizon ring
  g.lathe([[r * 1.08, H - 0.03], [R2 + 0.06, H - 0.03], [R2 + 0.07, H - 0.015], [R2 + 0.06, H], [r * 1.08, H], [r * 1.08, H - 0.03]], { seg: 28 });
  g.m('parchment').c(0.8); g.lathe([[R2 + 0.03, H + 0.002], [r * 1.12, H + 0.002]], { seg: 28 }); g.c(1);
  g.m(OAK2);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU + PI / 4, x = Math.cos(a) * R2, z = Math.sin(a) * R2;
    g.lathe([[0.03, 0], [0.045, 0.04], [0.025, 0.1], [0.03, 0.25], [0.05, H * 0.45], [0.025, H * 0.75], [0.04, H * 0.85], [0.03, H - 0.03]], { x, z, seg: 8 });
    g.bar([x, 0.22, z], [0, 0.2, 0], 0.04, 0.04, 0.008);
  }
  g.lathe([[0.06, 0.16], [0.08, 0.22], [0.04, 0.3], [0.05, 0.4], [0.02, H - r * 1.08]], { seg: 8 });
  g.m(BRASS);
  g.in(0, H, 0, [PI / 2, 0.6, 0], () => g.lathe([[r * 1.04, -0.012], [r * 1.1, -0.012], [r * 1.1, 0.012], [r * 1.04, 0.012], [r * 1.04, -0.012]], { seg: 32 }));
}

function scrollPile(g, R) {
  const pos = [[-0.07, 0.035], [0, 0.035], [0.07, 0.035], [-0.035, 0.095], [0.035, 0.095], [0, 0.155]];
  for (const [x, y] of pos) {
    const o = (R() - 0.5) * 0.06;
    g.m('parchment').jit(0.25); g.rod([x, y, -0.16 + o], [x, y, 0.16 + o], 0.033, 0.033, 7);
    if (!g.lod) { g.m('wool_red').rod([x, y, o - 0.012], [x, y, o + 0.012], 0.036, 0.036, 7, false); }
  }
  g.c(1);
}

export function registerKit(K) {
  const D = (n, size, f, o = {}) => K.def('library_' + n, f, { size, ...o });
  D('chair', [0.46, 1.1, 0.46], chair, { seat: { kind: 'chair', h: 0.48 }, kind: 'seat', cap: 128, dist: 60 });
  D('lamp', [0.42, 0.45, 0.2], bankersLamp, { dist: 60, cast: false });
  D('twinlamp', [0.44, 0.56, 0.6], twinLamp, { dist: 60, cast: false });
  D('open', [0.46, 0.05, 0.32], (g) => openBook(g), { dist: 40, kind: 'book' });
  D('open2', [0.56, 0.06, 0.4], (g) => openBook(g, 0.27, 0.38, [0.1, 0.16, 0.1], { th: 0.045 }), { dist: 40, kind: 'book' });
  D('folio', [0.3, 0.1, 0.4], (g) => tome(g, 0.3, 0.1, 0.4, null, { tint: true, clasp: true, metal: BRASS }), { kind: 'book', dist: 40 });
  D('vol', [0.2, 0.06, 0.28], (g) => tome(g, 0.2, 0.06, 0.28, null, { tint: true }), { kind: 'book', dist: 36, cap: 256 });
  D('pile', [0.36, 0.3, 0.36], (g, R) => { let y = 0; for (let i = 0; i < 5; i++) { const t = 0.04 + R() * 0.03, w = 0.24 - i * 0.015; g.in((R() - 0.5) * 0.03, y, (R() - 0.5) * 0.03, (R() - 0.5) * 0.9, () => tome(g, w, t, w * 1.35, R.pick(SPINES), { cheap: true })); y += t; } }, { dist: 40 });
  D('pile2', [0.4, 0.55, 0.4], (g, R) => { let y = 0; for (let i = 0; i < 10; i++) { const t = 0.04 + R() * 0.035, w = 0.27 - i * 0.01 + R() * 0.03; g.in((R() - 0.5) * 0.05, y, (R() - 0.5) * 0.05, (R() - 0.5) * 1.4, () => (i % 3 ? flatBook(g, 0, 0, 0, w, t, w * 1.35, R.pick(SPINES)) : tome(g, w, t, w * 1.35, R.pick(SPINES), { cheap: true }))); y += t; } }, { dist: 40 });
  D('darkpile', [0.45, 0.5, 0.45], (g, R) => { let y = 0; for (let i = 0; i < 6; i++) { const t = 0.06 + R() * 0.05, w = 0.32 - i * 0.015; g.in((R() - 0.5) * 0.06, y, (R() - 0.5) * 0.06, (R() - 0.5) * 1.6, () => tome(g, w, t, w * 1.3, R.pick(DARK_SPINES), { metal: 'library_iron', clasp: i % 2 === 0, pageCol: [0.6, 0.55, 0.45] })); y += t; } }, { dist: 40 });
  D('scrolls', [0.22, 0.2, 0.36], scrollPile, { dist: 30 });
  D('sheet', [0.22, 0.01, 0.3], (g) => { g.m('paper').c(0.8, 0.75, 0.68); g.surf(1, 3, (u, v) => [(u - 0.5) * 0.21, 0.004 + 0.012 * Math.pow(Math.abs(v - 0.5) * 2, 3), (0.5 - v) * 0.29], { facing: [0, 1, 0], uv: (u, v) => [u, v] }); }, { dist: 25 });
  D('deskglobe', [0.3, 0.45, 0.3], (g) => {
    g.m(OAK2).lathe([[0.1, 0], [0.1, 0.02], [0.03, 0.05], [0.02, 0.12], [0.03, 0.14]], { seg: 10 });
    g.in(0, 0.29, 0, [0, 0, 0.4], () => { globeBall(g, 0.13, 'library_globe', 16); g.m(BRASS).in(0, 0, 0, [PI / 2, 0, 0], () => g.torus(0, 0, 0, 0.145, 0.007, 20, 4, PI * 1.2, PI * 0.9)); });
  }, { dist: 30 });
  D('globe', [1.1, 1.5, 1.1], (g) => { globeStand(g, 0.4, 1.05); g.in(0, 1.05, 0, [0.4, 0.6, 0], () => globeBall(g, 0.4)); }, { solid: { r: 0.55, h: 1.4 }, dist: 70 });
  D('cglobe', [1.1, 1.5, 1.1], (g) => { globeStand(g, 0.4, 1.05); g.in(0, 1.05, 0, [0.4, 0.6, 0], () => { globeBall(g, 0.4, 'library_celestial'); g.m(GILT).torus(0, 0, 0, 0.401, 0.006, 32, 3); }); }, { solid: { r: 0.55, h: 1.4 }, dist: 70 });
  // book trolley
  D('trolley', [1.0, 1.05, 0.5], (g, R) => {
    g.m(OAK2);
    for (const s of [-1, 1]) { g.in(s * 0.46, 0, 0, PI / 2, () => g.prism([[-0.24, 0.12], [0.24, 0.12], [0.24, 0.95], [0.12, 1.05], [-0.12, 1.05], [-0.24, 0.95]], -0.02, 0.02, { bevel: 0.008 })); for (const z of [-0.17, 0.17]) { g.m('iron'); g.in(s * 0.4, 0.06, z, [0, 0, PI / 2], () => g.cyl(0, -0.015, 0, 0.06, 0.06, 0.03, 10, 3)); g.m(OAK2); } }
    for (const y of [0.2, 0.6]) { g.bb(0, y, 0, 0.9, 0.03, 0.44, 0.008); g.in(0, 0, 0, 0, () => books3d(g, -0.42, y > 0.5 ? 0.15 : 0.42, y + 0.015, 0.18, 0.3, R, { gaps: 0 })); g.in(0, 0, 0, PI, () => books3d(g, y > 0.5 ? -0.15 : -0.42, 0.42, y + 0.015, 0.18, 0.3, R, { gaps: 0 })); g.m(OAK2); }
    bookPile(g, 0.3, 0.615, 0, 4, R);
    g.m(BRASS).rod([0.48, 0.9, -0.15], [0.56, 0.9, -0.15], 0.012); g.rod([0.48, 0.9, 0.15], [0.56, 0.9, 0.15], 0.012); g.rod([0.56, 0.9, -0.16], [0.56, 0.9, 0.16], 0.015);
  }, { solid: { w: 1.0, d: 0.5, h: 1.05 } });
  // library steps
  D('steps', [0.5, 0.9, 0.6], (g) => {
    g.m(OAK2);
    for (const s of [-1, 1]) g.in(s * 0.22, 0, 0, -PI / 2, () => g.prism([[0.3, 0], [0.3, 0.25], [0.1, 0.25], [0.1, 0.5], [-0.1, 0.5], [-0.1, 0.75], [-0.3, 0.75], [-0.3, 0], [-0.2, 0], [0.15, 0.12], [0.2, 0]], -0.02, 0.02));
    for (let i = 0; i < 3; i++) g.bb(0, 0.25 * (i + 1), 0.2 - i * 0.2, 0.48, 0.035, 0.22, 0.008);
    g.m(BRASS).rod([0.25, 0.5, -0.25], [0.25, 1.5, -0.25], 0.014); g.ball(0.25, 1.52, -0.25, 0.03, 8);
  }, { solid: { w: 0.5, d: 0.6, h: 0.8 } });
  // upholstered leather club chair
  D('club', [0.9, 1.05, 0.85], (g) => {
    g.m(OAK); for (const i of [-1, 1]) for (const j of [-1, 1]) g.lathe([[0.025, 0], [0.04, 0.06], [0.035, 0.14]], { x: i * 0.36, z: j * 0.32, seg: 6 });
    g.m('leather').tintable(true);
    const n = g.lod ? 1 : 2;
    g.soft(0, 0.27, 0, 0.86, 0.28, 0.8, 0.05, 0, n); g.soft(0, 0.45, 0.07, 0.56, 0.13, 0.64, 0.05, 0.02, n);
    g.in(0, 0.72, -0.31, [-0.14, 0, 0], () => { g.soft(0, 0, 0, 0.8, 0.78, 0.2, 0.08, 0.03, n); for (const s of [-1, 1]) g.soft(s * 0.38, 0.12, 0.14, 0.12, 0.5, 0.3, 0.05, 0, 1); });
    for (const s of [-1, 1]) { g.soft(s * 0.36, 0.5, 0.03, 0.16, 0.3, 0.76, 0.06, 0, n); g.rod([s * 0.37, 0.66, -0.28], [s * 0.37, 0.66, 0.42], 0.095, 0.095, 10); }
    g.tintable(false);
    if (!g.lod) { g.m(BRASS); for (const s of [-1, 1]) for (let i = 0; i < 6; i++) g.bx(s * 0.37 - 0.006 + (i % 2) * 0.0, 0.2 + i * 0.07, 0.405, s * 0.37 + 0.006, 0.212 + i * 0.07, 0.415); }
  }, { seat: { kind: 'sofa', h: 0.5, z: 0.05 }, solid: { w: 0.85, d: 0.8, h: 0.9 } });
  // satchel left by a student
  D('satchel', [0.4, 0.32, 0.16], (g) => {
    g.m('leather').tintable(true); g.soft(0, 0.14, 0, 0.38, 0.28, 0.12, 0.03, 0.01, 1); g.soft(0, 0.19, 0.065, 0.38, 0.2, 0.02, 0.01, 0, 1); g.tintable(false);
    g.m(BRASS); for (const s of [-1, 1]) g.bx(s * 0.1 - 0.015, 0.1, 0.075, s * 0.1 + 0.015, 0.13, 0.085);
    g.m('leather_brown').tube(curve(8, (t) => [lerp(-0.19, 0.19, t), 0.24 * Math.abs(Math.cos(t * PI)) + 0.01, 0.1 + 0.15 * Math.sin(t * PI)]), 0.01, { seg: 4 });
  }, { dist: 25 });
  // candle cluster on a dish with drips (flames added by caller)
  D('candelabrum', [0.5, 1.9, 0.5], (g) => {
    g.m(BRASS).c(0.85);
    for (let i = 0; i < 3; i++) g.in(0, 0, 0, (i / 3) * TAU, () => g.tube(curve(6, (t) => [0, 0.35 * (1 - t) * (1 - t) + 0.03, 0.26 * t]), (t) => 0.025 - t * 0.01, { seg: 5 }));
    g.lathe([[0.05, 0.25], [0.07, 0.35], [0.03, 0.45], [0.022, 0.9], [0.05, 0.95], [0.02, 1.0], [0.018, 1.45], [0.05, 1.5], [0.02, 1.55], [0.02, 1.7], [0.05, 1.72], [0, 1.72]], { seg: 8 });
    for (let i = 0; i < 4; i++) g.in(0, 0, 0, (i / 4) * TAU, () => { g.tube(curve(6, (t) => [0.22 * t, 1.48 - 0.06 * Math.sin(t * PI) + 0.1 * t, 0]), 0.012, { seg: 4 }); g.lathe([[0.01, 1.57], [0.045, 1.6], [0, 1.6]], { x: 0.22, seg: 8 }); });
    g.c(1).m('wax');
    for (const [x, y, z] of CANDELABRUM) g.cyl(x, y - 0.16, z, 0.018, 0.017, 0.16, 6);
  }, { solid: { r: 0.2, h: 1.6 }, shadow: 0.3 });
  // melted candle group for the restricted section
  D('stubs', [0.3, 0.3, 0.3], (g, R) => {
    g.m('library_iron').lathe([[0, 0], [0.15, 0.005], [0.16, 0.025], [0.14, 0.015], [0, 0.012]], { seg: 12 });
    g.m('library_wax');
    for (const [x, z, h, r] of STUBS) { g.lathe([[r * 1.5, 0.012], [r, 0.04], [r, h], [r * 0.7, h + 0.01], [0, h - 0.01]], { x, z, seg: 8 }); if (!g.lod) for (let i = 0; i < 3; i++) { const a = R() * 6; g.ball(x + Math.cos(a) * r, h * (0.5 + R() * 0.4), z + Math.sin(a) * r, r * 0.3, 5, 3); } }
  }, { dist: 30 });
}

export const CANDELABRUM = [[0, 1.88, 0], [0.22, 1.76, 0], [0, 1.76, -0.22], [-0.22, 1.76, 0], [0, 1.76, 0.22]];
export const STUBS = [[-0.05, 0.03, 0.24, 0.035], [0.06, 0.04, 0.15, 0.03], [0.02, -0.07, 0.1, 0.032]];
