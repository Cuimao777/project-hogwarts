// Furniture and small objects. Each builder works at the origin, standing on y=0, front toward +Z.
import { m4, lerp, clamp, v3 } from '../../../engine/math.js';
import { archPts, bezier } from '../kit/geo.js';

const PI = Math.PI, TAU = PI * 2;
const mute = (c, k = 0.7) => { const l = c[0] * 0.3 + c[1] * 0.55 + c[2] * 0.15; return c.map((v) => l + (v - l) * k); };
export const BOOKC = [[0.42, 0.07, 0.05], [0.30, 0.15, 0.06], [0.10, 0.20, 0.12], [0.09, 0.12, 0.26], [0.45, 0.32, 0.16], [0.16, 0.10, 0.07], [0.36, 0.20, 0.08], [0.22, 0.08, 0.12], [0.5, 0.42, 0.3], [0.12, 0.18, 0.18]].map((c) => mute(c));
export const CLOTHC = [[0.50, 0.08, 0.06], [0.10, 0.24, 0.16], [0.12, 0.16, 0.36], [0.60, 0.38, 0.10], [0.36, 0.14, 0.20], [0.55, 0.46, 0.34], [0.14, 0.28, 0.30]].map((c) => mute(c, 0.85));

// ------------------------------------------------------------------ books
/** Book lying flat (w along x, t along y, d along z), spine toward +Z. */
export function book(g, w = 0.2, t = 0.05, d = 0.28, col = BOOKC[0], cheap = false) {
  g.m('leather', col);
  if (cheap || g.lod) { g.box(0, t / 2, 0, w, t, d); g.m('pages'); g.box(0.004, t / 2, -0.004, w, t * 0.76, d, 'yYz'); return; }
  const c = Math.min(0.008, t * 0.16);
  g.cbox(0, c / 2, 0, w, c, d, 0.002); g.cbox(0, t - c / 2, 0, w, c, d, 0.002);
  g.cbox(0, t / 2, d / 2 - c / 2, w, t, c * 1.4, 0.003);
  g.m('pages'); g.box(0, t / 2, -0.002, w - 0.012, t - c * 2, d - 0.014, 'yYZ');
  g.m('gold'); for (const k of [-0.3, 0.3]) g.box(w * k, t / 2, d / 2 + 0.002, 0.008, t * 0.9, 0.004);
}
export function bookStack(g, R, n = 5, s = 1, cheap) {
  let y = 0;
  for (let i = 0; i < n; i++) {
    const w = R.range(0.16, 0.26) * s, t = R.range(0.035, 0.08) * s, d = w * R.range(1.25, 1.45);
    g.at([R.range(-0.02, 0.02), y, R.range(-0.02, 0.02)], R.range(-0.4, 0.4), () => book(g, w, t, d, R.pick(BOOKC), cheap));
    y += t;
  }
  return y;
}
/** Row of upright books along X from x0 to x1, spines at z. */
export function bookRow(g, R, x0, x1, y, z, hMax = 0.32, d = 0.22, o = {}) {
  let x = x0;
  while (x < x1 - 0.03) {
    if (R() < (o.gaps ?? 0.04)) { x += R.range(0.05, 0.2); continue; }
    const n = R.int(1, 6), hh = hMax * R.range(0.68, 0.98), col = R.pick(BOOKC), tt = R.range(0.03, 0.075);
    for (let i = 0; i < n && x + tt < x1; i++) {
      const t = tt * R.range(0.85, 1.15), h = hh * R.range(0.96, 1.02), zz = z - R.range(0, 0.025), k = R.range(0.75, 1.15);
      if (x + t > x1) break;
      g.m('leather', col.map((c) => c * k));
      const cx = x + t / 2;
      if (o.fine) {
        g.surf(3, 1, (u, v) => [cx + (u - 0.5) * t, y + v * h, zz + Math.sin(u * PI) * t * 0.18], { dir: [0, 0, 1], pen: (u, v) => [0.6 + 0.4 * Math.sin(u * PI) * (1 - v * 0.5), 0, 0] });
        g.pen(0.7); g.box(cx, y + h / 2, zz - d / 2, t * 0.98, h, d, 'Zy'); g.pen();
        if (R() < 0.7) { g.m('gold', 0.8); for (const f of [0.2, 0.78]) g.quad([cx - t * 0.4, y + h * f, zz + t * 0.19], [cx + t * 0.4, y + h * f, zz + t * 0.19], [cx + t * 0.4, y + h * f + 0.008, zz + t * 0.19], [cx - t * 0.4, y + h * f + 0.008, zz + t * 0.19]); }
      } else { g.pen(0.85); g.box(cx, y + h / 2, zz - d / 2, t * 0.97, h, d, 'zy'); g.pen(); }
      x += t;
    }
  }
}
/** Textured shelf filler. */
export function bookFill(g, x0, x1, y, h, z, off = 0) {
  g.m('books');
  const row = Math.floor(off * 4) % 4, v0 = row * 0.4 + 0.4, v1 = row * 0.4; // texture rows run downward
  g.quad([x0, y, z], [x1, y, z], [x1, y + h, z], [x0, y + h, z], [[x0 + off * 3, v0], [x1 + off * 3, v0], [x1 + off * 3, v1], [x0 + off * 3, v1]]);
}

/** Bookcase w x h x d, back at z=0. */
export function bookcase(g, R, w, h, o = {}) {
  const d = o.d || 0.4, wood = o.wood || 'woodDark', sh = o.shelf || 0.42, t = 0.05, base = o.base ?? 0.12;
  g.m(wood);
  g.cbox(-w / 2 + t / 2, h / 2, d / 2, t, h, d, 0.008); g.cbox(w / 2 - t / 2, h / 2, d / 2, t, h, d, 0.008);
  g.cbox(0, base / 2, d / 2, w, base, d + 0.02, 0.01);
  g.cbox(0, h + 0.04, d / 2 + 0.02, w + 0.08, 0.08, d + 0.06, 0.015); g.cbox(0, h + 0.11, d / 2 + 0.04, w + 0.14, 0.06, d + 0.1, 0.015);
  g.pen(0.5); g.box(0, h / 2, 0.01, w, h, 0.02); g.pen();
  const n = Math.floor((h - base) / sh), step = (h - base) / n;
  const bays = Math.max(1, Math.round(w / 1.3)), bw = w / bays;
  for (let b = 1; b < bays; b++) g.cbox(-w / 2 + b * bw, h / 2, d / 2, t, h, d, 0.008);
  for (let i = 0; i < n; i++) {
    const y = base + i * step;
    g.m(wood); if (i) g.box(0, y - 0.015, d / 2, w - t, 0.03, d - 0.01);
    for (let b = 0; b < bays; b++) {
      const x0 = -w / 2 + b * bw + t / 2 + 0.01, x1 = x0 + bw - t - 0.02;
      if (o.real) bookRow(g, R, x0, x1, y, d - 0.05, step - 0.05, Math.min(0.26, d - 0.1), { fine: o.real > 1 });
      else bookFill(g, x0, x1, y, step - 0.03, d - 0.06, R());
    }
  }
  if (o.crest) { g.m(wood); g.push(m4.compose([0, h + 0.14, d - 0.05])); g.slab([[-w / 2, 0], [w / 2, 0], [w * 0.2, 0.25], [0, 0.4], [-w * 0.2, 0.25]], -0.05, 0.03); g.pop(); }
}

export function openBook(g, s = 1, col = BOOKC[0]) {
  const w = 0.22 * s, d = 0.3 * s;
  for (const k of [-1, 1]) {
    g.m('leather', col); g.at([k * w / 2, 0.012 * s, 0], [0, 0, k * 0.08], () => g.box(0, 0, 0, w * 1.04, 0.012 * s, d * 1.05));
    g.m('script');
    g.surf(6, 1, (u, v) => [k * u * w, (0.03 + 0.035 * Math.sin(Math.min(1, u * 1.6) * PI * 0.75) + u * 0.012) * s, (v - 0.5) * d], { dir: [0, 1, 0], uv: (u, v) => [k > 0 ? u : 1 - u, v] });
    g.m('pages'); g.surf(6, 1, (u, v) => [k * u * w, lerp(0.015, 0.03 + 0.035 * Math.sin(Math.min(1, u * 1.6) * PI * 0.75) + u * 0.012, v) * s, d / 2], { dir: [0, 0, 1] });
    g.surf(6, 1, (u, v) => [k * u * w, lerp(0.015, 0.03 + 0.035 * Math.sin(Math.min(1, u * 1.6) * PI * 0.75) + u * 0.012, v) * s, -d / 2], { dir: [0, 0, -1] });
  }
}
export function scroll(g, len = 0.3, r = 0.03) {
  g.m('paper'); g.rod([-len / 2, r, 0], [len / 2, r, 0], r, r, 8, true);
  g.m('cloth', [0.5, 0.06, 0.05]); g.rod([-0.012, r, 0], [0.012, r, 0], r * 1.08, r * 1.08, 8);
}

// ------------------------------------------------------------------ light fittings
/** Candle; returns flame position. */
export function candle(g, x, y, z, h = 0.18, r = 0.018) {
  g.m('wax'); g.cyl(x, y, z, r, r * 0.95, h, 8);
  if (!g.lod) g.cyl(x, y, z, r * 1.35, r, 0.02, 8, { caps: false });
  return [x, y + h, z];
}
export function candlestick(g, h = 0.25) {
  g.m('brass'); g.rev([[0, 0], [0.07, 0], [0.07, 0.012], [0.03, 0.03], [0.014, 0.06], [0.022, h * 0.5], [0.012, h * 0.6], [0.014, h - 0.03], [0.04, h - 0.01], [0.04, h], [0, h]], { seg: 10 });
  return candle(g, 0, h, 0, 0.16);
}
export function candelabra(g, h = 1.5, n = 5) {
  g.m('brass');
  g.rev([[0, 0], [0.2, 0], [0.2, 0.03], [0.08, 0.1], [0.04, 0.25], [0.05, 0.3], [0.025, 0.36], [0.022, h * 0.6], [0.045, h * 0.63], [0.022, h * 0.66], [0.02, h - 0.1], [0.05, h - 0.05], [0, h - 0.04]], { seg: 10 });
  const out = [candle(g, 0, h - 0.05, 0, 0.22, 0.022)];
  for (let i = 0; i < n - 1; i++) {
    const a = (i / (n - 1)) * TAU + 0.4, c = Math.cos(a), s = Math.sin(a), r = 0.26;
    g.m('brass'); g.pipe(bezier([[0, h - 0.3, 0], [c * r, h - 0.42, s * r], [c * r, h - 0.15, s * r]], 6), 0.012, 5);
    g.cyl(c * r, h - 0.16, s * r, 0.015, 0.045, 0.03, 8);
    out.push(candle(g, c * r, h - 0.13, s * r, 0.18, 0.02));
  }
  return out;
}
/** Ring chandelier hanging with its ring at y=0; chain goes up `drop`. */
export function chandelier(g, r = 1.2, n = 12, drop = 4, mat = 'iron') {
  g.m(mat);
  g.rev([[r, -0.04], [r + 0.03, -0.04], [r + 0.03, 0.04], [r, 0.04], [r, -0.04]], { seg: 32, crease: 20 });
  g.ring(0, 0.5 * r, 0, r * 0.45, 0.025, 20, 5);
  const out = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU, c = Math.cos(a), s = Math.sin(a);
    g.m(mat); g.cyl(c * r, 0.06, s * r, 0.02, 0.06, 0.04, 6);
    out.push(candle(g, c * r, 0.1, s * r, 0.2 + 0.06 * ((i * 7) % 3) / 2, 0.025));
    if (i % 3 === 0) { g.m(mat); g.rod([c * r, 0, s * r], [c * r * 0.45, 0.5 * r, s * r * 0.45], 0.015, 0.015, 4); g.rod([c * r * 0.45, 0.5 * r, s * r * 0.45], [0, r * 1.3, 0], 0.012, 0.012, 4); }
  }
  g.m(mat); g.rod([0, -0.3, 0], [0, r * 1.3 + drop, 0], 0.02, 0.02, 5);
  g.rev([[0, -0.5], [0.08, -0.3], [0.04, -0.15], [0.1, 0], [0.03, 0.2]], { seg: 8 });
  for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU; g.rod([0, 0, 0], [Math.cos(a) * r, 0, Math.sin(a) * r], 0.015, 0.015, 4); }
  return out;
}
/** Wall torch bracket; wall at z=0. */
export function sconce(g, s = 1) {
  g.push(m4.compose([0, 0, 0], 0, s));
  g.m('iron'); g.cbox(0, 0, 0.015, 0.12, 0.4, 0.03, 0.01);
  g.pipe(bezier([[0, -0.12, 0.02], [0, -0.15, 0.3], [0, 0.1, 0.3]], 6), 0.015, 5);
  g.rev([[0.03, 0.05], [0.09, 0.16], [0.11, 0.24], [0.1, 0.24], [0.07, 0.16]], { seg: 10, z: 0.3 });
  g.m('ember', [1, 0.4, 0.1]); g.ell(0, 0.21, 0.3, 0.085, 0.04, 0.085, 8);
  g.pop();
  return [0, 0.2 * s, 0.3 * s];
}
export function brazier(g, s = 1) {
  g.push(m4.compose([0, 0, 0], 0, s));
  g.m('iron');
  for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU, c = Math.cos(a), n = Math.sin(a); g.pipe(bezier([[c * 0.45, 0, n * 0.45], [c * 0.1, 0.5, n * 0.1], [c * 0.35, 0.95, n * 0.35]], 6), 0.025, 5); }
  g.ring(0, 0.45, 0, 0.24, 0.015, 12, 4);
  g.rev([[0, 0.8], [0.2, 0.82], [0.38, 0.95], [0.45, 1.1], [0.47, 1.12], [0.43, 1.12], [0.36, 0.98]], { seg: 16 });
  g.m('ember', [1, 0.35, 0.08]); g.ell(0, 1.04, 0, 0.38, 0.1, 0.38, 10);
  g.pop();
  return [0, 1.05 * s, 0];
}
export function lantern(g, col = [1, 0.65, 0.3], s = 1) {
  g.push(m4.compose([0, 0, 0], 0, s));
  g.m('brass'); g.lathe([[0, 0], [0.1, 0], [0.11, 0.03], [0.09, 0.05]], { seg: 6, flat: true });
  g.lathe([[0.09, 0.3], [0.13, 0.31], [0.04, 0.42], [0.015, 0.46], [0, 0.5]], { seg: 6, flat: true });
  for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; g.box(Math.cos(a) * 0.09, 0.175, -Math.sin(a) * 0.09, 0.012, 0.26, 0.012); }
  g.m('flame', col); g.lathe([[0.08, 0.05], [0.08, 0.3]], { seg: 6, flat: true });
  g.pop();
}

// ------------------------------------------------------------------ furniture
export function legTurned(g, x, z, h, r = 0.04, y = 0) {
  if (g.lod) { g.box(x, y + h / 2, z, r * 1.6, h, r * 1.6, 'yY'); return; }
  g.lathe([[r * 0.7, 0], [r * 1.1, h * 0.06], [r * 0.7, h * 0.12], [r * 0.8, h * 0.4], [r * 1.35, h * 0.55], [r * 0.8, h * 0.7], [r * 1.1, h * 0.76], [r, h * 0.8], [r, h]], { seg: 8, x, y, z, crease: 60 });
}
export function table(g, w = 1.8, d = 0.9, h = 0.78, wood = 'wood') {
  g.m(wood);
  g.cbox(0, h - 0.025, 0, w, 0.05, d, 0.012, { grain: true });
  g.cbox(0, h - 0.1, 0, w - 0.16, 0.1, d - 0.16, 0.008);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) legTurned(g, sx * (w / 2 - 0.12), sz * (d / 2 - 0.12), h - 0.05, 0.04);
  if (w > 1.5) { g.cbox(0, 0.15, 0, w - 0.24, 0.05, 0.06, 0.01); for (const sx of [-1, 1]) g.cbox(sx * (w / 2 - 0.12), 0.15, 0, 0.06, 0.05, d - 0.24, 0.01); }
}
export function roundTable(g, r = 0.5, h = 0.72, wood = 'polish') {
  g.m(wood);
  g.rev([[0, h - 0.04], [r - 0.01, h - 0.04], [r, h - 0.025], [r, h - 0.01], [r - 0.01, h], [0, h]], { seg: 24 });
  g.rev([[0.06, 0.12], [0.05, 0.2], [0.08, h * 0.45], [0.04, h * 0.7], [0.06, h - 0.04]], { seg: 10 });
  for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU, c = Math.cos(a), s = Math.sin(a); g.pipe(bezier([[0, 0.2, 0], [c * r * 0.5, 0.22, s * r * 0.5], [c * r * 0.7, 0.02, s * r * 0.7]], 5), (t) => 0.035 - t * 0.015, 6); }
}
export function chair(g, wood = 'woodDark', seat = null, tall = 1.0) {
  g.m(wood);
  g.cbox(0, 0.45, 0, 0.46, 0.04, 0.44, 0.01);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    if (sz < 0) g.cbox(sx * 0.2, tall / 2, sz * 0.19, 0.045, tall, 0.045, 0.008); else legTurned(g, sx * 0.2, sz * 0.19, 0.44, 0.024);
  }
  g.cbox(0, tall - 0.06, -0.19, 0.44, 0.1, 0.035, 0.01); g.cbox(0, 0.62, -0.19, 0.4, 0.05, 0.03, 0.008);
  for (const x of [-0.1, 0, 0.1]) g.box(x, (0.62 + tall - 0.1) / 2, -0.19, 0.03, tall - 0.72, 0.02);
  for (const sx of [-1, 1]) g.box(sx * 0.2, 0.15, 0, 0.025, 0.025, 0.38);
  if (seat) { g.m('velvet', seat); cushion(g, 0, 0.47, 0.01, 0.42, 0.06, 0.4); }
}
export function stool(g, h = 0.46, wood = 'wood') {
  g.m(wood); g.rev([[0, h - 0.04], [0.17, h - 0.04], [0.18, h - 0.02], [0.17, h], [0, h]], { seg: 14 });
  for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU; g.rod([Math.cos(a) * 0.17, 0, Math.sin(a) * 0.17], [Math.cos(a) * 0.1, h - 0.03, Math.sin(a) * 0.1], 0.018, 0.022, 6); }
}
export function bench(g, w = 1.8, wood = 'wood') {
  g.m(wood); g.cbox(0, 0.44, 0, w, 0.06, 0.36, 0.012, { grain: true });
  for (const s of [-1, 1]) g.cbox(s * (w / 2 - 0.2), 0.21, 0, 0.06, 0.42, 0.3, 0.01);
  g.cbox(0, 0.25, 0, w - 0.4, 0.08, 0.04, 0.01);
}
/** Soft box sitting on y. */
export function cushion(g, x, y, z, w, h, d, pinch = 0.5) {
  const n = g.lod ? 3 : 6;
  const f = (u, v, s) => {
    const a = u * 2 - 1, b = v * 2 - 1;
    const e = Math.pow(Math.max(0, (1 - a ** 4) * (1 - b ** 4)), 0.5);
    const k = 1 - 0.06 * pinch * (1 - Math.abs(a * b));
    return [x + a * (w / 2) * (1 - (1 - k) * (1 - Math.abs(b)) ), y + h / 2 + s * (h / 2) * (0.15 + 0.85 * e) , z + b * (d / 2) * (1 - (1 - k) * (1 - Math.abs(a)))];
  };
  g.surf(n, n, (u, v) => f(u, v, 1), { dir: [0, 1, 0] });
  g.surf(n, n, (u, v) => f(u, v, -1), { dir: [0, -1, 0], pen: () => [0.6, 0, 0] });
  // seam
  const ring = (t) => { const q = (t * 4) % 4, i = Math.floor(q), r = q - i; return [[r, 0], [1, r], [1 - r, 1], [0, 1 - r]][Math.min(3, i)]; };
  g.surf(n * 4, 1, (u, v) => { const [a, b] = u >= 1 ? [0, 0] : ring(u); return f(a, b, v ? 1 : -1); }, { inside: [x, y + h / 2, z] });
}
/** Rounded upholstered block centred at c. r = corner radius. */
export function soft(g, cx, cy, cz, w, h, d, e = 0.35, bulge = 0.012) {
  const H = [w / 2, h / 2, d / 2], r = Math.min(Math.min(...H) * 0.95, e * 0.22 + 0.01);
  const n = g.lod ? 2 : 4;
  // six faces of a rounded box
  const co = (t, hh) => { const s = t * 2 - 1, a = Math.abs(s); const inner = hh - r; const k = 0.5; return Math.sign(s) * (a <= k ? (a / k) * inner : inner + Math.tan(((a - k) / (1 - k)) * PI / 4) * r); };
  const N = n * 2;
  for (let ax = 0; ax < 3; ax++) for (const sg of [1, -1]) {
    if (ax === 1 && sg < 0) continue;
    const u = (ax + 1) % 3, v = (ax + 2) % 3;
    g.surf(N, N, (a, b) => {
      const p = [0, 0, 0]; p[ax] = sg * H[ax]; p[u] = co(a, H[u]); p[v] = co(b, H[v]);
      const q = p.map((c, i) => clamp(c, -(H[i] - r), H[i] - r)), dd = v3.sub(p, q), l = v3.len(dd) || 1;
      const o = [q[0] + (dd[0] / l) * r, q[1] + (dd[1] / l) * r, q[2] + (dd[2] / l) * r];
      o[ax] += sg * bulge * Math.cos((a - 0.5) * PI) * Math.cos((b - 0.5) * PI) * 1.5;
      return [cx + o[0], cy + o[1], cz + o[2]];
    }, { inside: [cx, cy, cz], pen: (a, b) => { const yy = ax === 1 ? 1 : ax === 0 ? a : b; return [0.62 + 0.38 * Math.min(1, yy * 1.6 + 0.1), 0, 0]; } });
  }
}
export function armchair(g, col = CLOTHC[0], w = 0.95, mat = 'velvet', wing = true) {
  g.m('woodDark');
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.rev([[0.022, 0], [0.03, 0.03], [0.042, 0.09], [0.03, 0.13]], { seg: 8, x: sx * (w / 2 - 0.08), z: sz * 0.33 });
  g.m(mat, col);
  soft(g, 0, 0.24, 0, w - 0.04, 0.24, 0.82, 0.15);
  const seats = Math.max(1, Math.round((w - 0.3) / 0.65)), sw = (w - 0.34) / seats;
  for (let i = 0; i < seats; i++) {
    const x = -((seats - 1) / 2) * sw + i * sw;
    soft(g, x, 0.43, 0.07, sw - 0.012, 0.15, 0.68, 0.25, 0.015);
    g.at([x, 0.76, -0.25], [-0.16, 0, 0], () => soft(g, 0, 0, 0, sw - 0.012, 0.56, 0.16, 0.3, 0.02));
  }
  const bh = wing ? 1.0 : 0.78;
  g.at([0, 0.2 + bh / 2, -0.37], [-0.12, 0, 0], () => {
    soft(g, 0, 0, 0, w - 0.06, bh, 0.14, 0.25);
    if (wing && !g.lod) { g.m(mat, col.map((c) => c * 0.5)); for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) g.ell((i - 1.5 + (j ? 0.5 : 0)) * 0.16 - 0.04, bh / 2 - 0.14 - j * 0.13, 0.085, 0.014, 0.014, 0.008, 6); g.m(mat, col); }
  });
  for (const s of [-1, 1]) {
    soft(g, s * (w / 2 - 0.09), 0.38, 0.0, 0.17, 0.5, 0.84, 0.2);
    g.surf(g.seg(12, 6), 4, (u, v) => { const a = u * TAU, e = v > 0.99 || v < 0.01 ? 0.75 : 1; return [s * (w / 2 - 0.08) + Math.cos(a) * 0.105 * e, 0.62 + Math.sin(a) * 0.1 * e, lerp(-0.36, 0.44, v)]; }, { wrap: true, inside: (p) => [s * (w / 2 - 0.08), 0.62, p[2]] });
    g.ell(s * (w / 2 - 0.08), 0.62, 0.44, 0.085, 0.08, 0.03, 10);
    if (wing) g.surf(g.seg(10, 6), 6, (u, v) => { const a = u * TAU; const len = 0.36 * Math.sin(Math.min(1, v * 1.15 + 0.25) * PI * 0.62) * (v > 0.97 ? 0.3 : 1); const zc = -0.40 + len / 2 - v * 0.08; return [s * (w / 2 - 0.07 + v * 0.03) + Math.cos(a) * 0.055, 0.6 + v * 0.56, zc + Math.sin(a) * len / 2]; }, { wrap: true, inside: (p) => [s * (w / 2 - 0.06), p[1], -0.3 - (p[1] - 0.6) * 0.1] });
  }
}
export function rug(g, w, d, col = [1, 1, 1], y = 0.012) {
  g.m('rug', col);
  g.quad([-w / 2, y, d / 2], [w / 2, y, d / 2], [w / 2, y, -d / 2], [-w / 2, y, -d / 2], [[0.002, 0.998], [0.998, 0.998], [0.998, 0.002], [0.002, 0.002]]);
}
export function lectern(g, wood = 'woodDark') {
  g.m(wood);
  g.cbox(0, 0.04, 0, 0.6, 0.08, 0.5, 0.015);
  g.rev([[0.12, 0.08], [0.08, 0.2], [0.06, 0.5], [0.09, 0.6], [0.06, 0.7], [0.07, 1.0], [0.12, 1.05]], { seg: 10 });
  g.at([0, 1.1, 0], [0.4, 0, 0], () => { g.cbox(0, 0, 0, 0.62, 0.04, 0.46, 0.01); g.cbox(0, 0.04, 0.22, 0.62, 0.06, 0.03, 0.008); g.at([0, 0.02, 0], 0, () => openBook(g, 1.15)); });
}
export function globe(g, r = 0.3, mat = 'brass') {
  g.m('woodDark');
  for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU; legTurned(g, Math.cos(a) * r * 1.05, Math.sin(a) * r * 1.05, 0.9, 0.03); g.bar([0, 0.25, 0], [Math.cos(a) * r, 0.25, Math.sin(a) * r], 0.03, 0.03); }
  g.rev([[r * 1.02, 0.88], [r * 1.3, 0.88], [r * 1.3, 0.92], [r * 1.02, 0.92], [r * 1.02, 0.88]], { seg: 24, crease: 20 });
  g.m('ceramic', [0.75, 0.62, 0.42]); g.ball(0, 0.9, 0, r, 20);
  g.m('paint', [0.35, 0.4, 0.3]);
  for (let i = 0; i < 7; i++) { const a = i * 2.4, b = Math.sin(i * 1.7) * 0.8; g.push(m4.compose([0, 0.9, 0], [b, a, 0])); g.surf(5, 4, (u, v) => { const p = (u - 0.5) * 0.9 * (0.6 + 0.4 * Math.sin(v * 9 + i)), q = (v - 0.5) * 0.7; const rr = r * 1.004; return [Math.sin(p) * Math.cos(q) * rr, Math.sin(q) * rr, Math.cos(p) * Math.cos(q) * rr]; }, { inside: [0, 0, 0] }); g.pop(); }
  g.m(mat); g.at([0, 0.9, 0], [PI / 2, 0, 0.4], () => g.ring(0, 0, 0, r * 1.08, 0.012, 28, 5));
}
export function ladder(g, h = 3, w = 0.45, lean = 0.25) {
  g.m('wood');
  g.push(m4.compose([0, 0, 0], [-lean, 0, 0]));
  for (const s of [-1, 1]) g.cbox(s * w / 2, h / 2, 0, 0.04, h, 0.07, 0.008);
  for (let y = 0.3; y < h - 0.1; y += 0.3) g.rod([-w / 2, y, 0], [w / 2, y, 0], 0.016, 0.016, 6);
  g.pop();
}

// ------------------------------------------------------------------ containers & clutter
export function chest(g, w = 0.9, h = 0.5, d = 0.5, wood = 'wood', col) {
  g.m(wood, col); g.cbox(0, h * 0.36, 0, w, h * 0.72, d, 0.012, { grain: true });
  g.surf(8, 1, (u, v) => { const a = u * PI; return [(v - 0.5) * w, h * 0.72 + Math.sin(a) * h * 0.28, Math.cos(a) * d / 2]; }, { inside: (p) => [p[0], h * 0.7, 0] });
  for (const s of [-1, 1]) g.face(Array.from({ length: 9 }, (_, i) => [s * w / 2, h * 0.72 + Math.sin((i / 8) * PI) * h * 0.28, Math.cos((i / 8) * PI) * d / 2]), [s, 0, 0]);
  g.m('iron');
  for (const s of [-0.36, 0.36]) { g.box(s * w, h * 0.36, 0, 0.05, h * 0.72, d + 0.012); g.surf(8, 1, (u, v) => { const a = u * PI; return [s * w + (v - 0.5) * 0.05, h * 0.72 + Math.sin(a) * (h * 0.28 + 0.006), Math.cos(a) * (d / 2 + 0.006)]; }, { inside: (p) => [p[0], h * 0.7, 0] }); }
  g.m('brass'); g.box(0, h * 0.66, d / 2 + 0.008, 0.09, 0.12, 0.016);
}
export function crate(g, s = 0.8, wood = 'woodOld', sy = s, sz = s) {
  g.m('planksOld'); g.box(0, sy / 2, 0, s * 0.96, sy * 0.96, sz * 0.96);
  g.m(wood); const t = Math.min(s, sy, sz) * 0.12;
  for (const a of [-1, 1]) for (const b of [-1, 1]) {
    g.box(a * (s - t) / 2, sy / 2, b * (sz - t) / 2, t, sy, t);
    g.box(0, sy / 2 + a * (sy - t) / 2, b * (sz - t) / 2, s, t * 0.98, t * 0.98);
    g.box(a * (s - t) / 2, sy / 2 + b * (sy - t) / 2, 0, t * 0.97, t * 0.97, sz);
  }
  if (!g.lod) for (const b of [-1, 1]) g.beam([-s * 0.4, sy * 0.12, b * sz * 0.485], [s * 0.4, sy * 0.88, b * sz * 0.485], t * 0.3, t * 0.8);
}
export function barrel(g, r = 0.32, h = 0.9) {
  const R = (t) => r * (0.82 + 0.18 * Math.sin(t * PI));
  g.m('woodOld'); g.rev([0, 0.2, 0.4, 0.6, 0.8, 1].map((t) => [R(t), t * h]), { seg: 14, crease: 80 });
  g.rev([[R(1), h], [R(1) * 0.92, h], [R(1) * 0.92, h - 0.03], [0, h - 0.03]], { seg: 14 }); g.rev([[0, 0.01], [R(0), 0.01]], { seg: 10 });
  g.m('iron'); for (const t of [0.12, 0.3, 0.7, 0.88]) g.rev([[R(t - 0.025) + 0.006, (t - 0.025) * h], [R(t + 0.025) + 0.006, (t + 0.025) * h]], { seg: 14 });
}
export function bottle(g, col = [0.1, 0.25, 0.15], s = 1, kind = 0) {
  g.push(m4.compose([0, 0, 0], 0, s));
  g.m('ceramic', col);
  const P = [[[0, 0], [0.04, 0], [0.042, 0.16], [0.015, 0.22], [0.014, 0.29], [0.018, 0.3], [0, 0.3]], [[0, 0], [0.05, 0], [0.075, 0.06], [0.06, 0.12], [0.018, 0.16], [0.016, 0.24], [0.022, 0.25], [0, 0.25]], [[0, 0], [0.06, 0], [0.065, 0.12], [0.045, 0.15], [0.045, 0.18], [0, 0.18]]][kind % 3];
  g.rev(P, { seg: 10, crease: 70 });
  const top = P[P.length - 1][1];
  g.m('woodPale'); g.cyl(0, top - 0.005, 0, P[P.length - 2][0] * 0.8, P[P.length - 2][0] * 0.9, 0.03, 6);
  g.pop();
}
export function vase(g, h = 0.5, col = [0.5, 0.45, 0.4], mat = 'ceramic', kind = 0) {
  const k = h;
  const P = kind % 2 ? [[0, 0], [0.18, 0], [0.16, 0.06], [0.3, 0.35], [0.32, 0.55], [0.2, 0.8], [0.14, 0.9], [0.2, 1], [0.17, 1], [0.12, 0.85], [0, 0.8]] : [[0, 0], [0.2, 0], [0.2, 0.04], [0.08, 0.12], [0.1, 0.2], [0.34, 0.45], [0.36, 0.65], [0.26, 0.85], [0.3, 0.95], [0.3, 1], [0.26, 1], [0.22, 0.85], [0, 0.8]];
  g.m(mat, col); g.rev(P.map(([r, y]) => [r * k, y * k]), { seg: 16, crease: 60 });
}
export function cauldron(g, r = 0.35, brew = null) {
  g.m('iron');
  const y = r * 0.25;
  g.rev([[0, y], [r * 0.6, y + r * 0.1], [r * 0.95, y + r * 0.5], [r, y + r * 0.8], [r * 0.85, y + r * 1.2], [r * 0.92, y + r * 1.3], [r * 0.86, y + r * 1.33], [r * 0.8, y + r * 1.2], [r * 0.85, y + r * 0.8]], { seg: 16, crease: 60 });
  for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU; g.rod([Math.cos(a) * r * 0.7, 0, Math.sin(a) * r * 0.7], [Math.cos(a) * r * 0.55, y + r * 0.25, Math.sin(a) * r * 0.55], r * 0.05, r * 0.1, 5); }
  if (brew) g.m('glowSoft', brew); else g.m('black');
  g.rev([[r * 0.84, y + r * 1.1], [0, y + r * 1.1]], { seg: 14 });
}
export function goblet(g, mat = 'gold', s = 1) {
  g.m(mat); g.rev([[0, 0], [0.04, 0], [0.04, 0.006], [0.008, 0.03], [0.012, 0.06], [0.008, 0.09], [0.04, 0.12], [0.045, 0.18], [0.04, 0.18], [0.03, 0.13], [0, 0.125]].map(([r, y]) => [r * s, y * s]), { seg: 10, crease: 60 });
}
export function cabinet(g, w = 1.2, h = 2.1, d = 0.55, wood = 'woodDark') {
  g.m(wood);
  g.cbox(0, h / 2 + 0.05, 0, w, h - 0.1, d, 0.015);
  g.cbox(0, 0.06, 0, w + 0.06, 0.12, d + 0.06, 0.015); g.cbox(0, h, 0.01, w + 0.12, 0.1, d + 0.1, 0.02);
  for (const s of [-1, 1]) {
    g.cbox(s * w * 0.24, h * 0.52, d / 2 + 0.01, w * 0.44, h * 0.78, 0.03, 0.01);
    if (!g.lod) for (const k of [0.33, 0.7]) g.cbox(s * w * 0.24, h * k, d / 2 + 0.03, w * 0.3, h * 0.28, 0.02, 0.012);
    g.m('brass'); g.ball(s * 0.05, h * 0.5, d / 2 + 0.05, 0.02, 6); g.m(wood);
  }
}
export function grandfatherClock(g) {
  g.m('polish');
  g.cbox(0, 0.3, 0, 0.55, 0.6, 0.32, 0.015); g.cbox(0, 1.1, 0, 0.4, 1.0, 0.26, 0.01); g.cbox(0, 1.85, 0, 0.52, 0.52, 0.32, 0.015); g.cbox(0, 2.14, 0, 0.6, 0.07, 0.38, 0.015);
  g.m('ceramic', [0.8, 0.75, 0.6]); g.at([0, 1.85, 0.165], [PI / 2, 0, 0], () => g.cyl(0, 0, 0, 0.19, 0.19, 0.01, 20));
  g.m('black'); g.box(0, 1.9, 0.18, 0.012, 0.12, 0.005); g.box(0.04, 1.85, 0.18, 0.09, 0.012, 0.005);
  g.box(0, 1.1, 0.131, 0.22, 0.7, 0.005);
  g.m('brass'); g.box(0, 1.15, 0.14, 0.015, 0.5, 0.01); g.ell(0, 0.92, 0.14, 0.07, 0.07, 0.015, 10);
  for (const x of [-0.25, 0, 0.25]) g.ball(x, 2.22, 0, 0.04, 6);
}
export function birdcage(g, r = 0.25, h = 0.6) {
  g.m('brass'); g.cyl(0, 0, 0, r * 1.05, r * 1.05, 0.04, 14);
  const n = g.lod ? 6 : 12;
  for (let i = 0; i < n; i++) { const a = (i / n) * TAU, c = Math.cos(a), s = Math.sin(a); const pts = [[c * r, 0.04, s * r], [c * r, h * 0.65, s * r]]; for (let k = 1; k <= 4; k++) { const b = (k / 4) * PI / 2; pts.push([c * r * Math.cos(b), h * 0.65 + Math.sin(b) * h * 0.35, s * r * Math.cos(b)]); } g.tube(pts, 0.005, { seg: 3 }); }
  g.ring(0, h * 0.65, 0, r, 0.008, 14, 3); g.ring(0, h * 0.35, 0, r, 0.006, 14, 3); g.ball(0, h + 0.02, 0, 0.025, 6);
}
export function bust(g, mat = 'marble') {
  g.m(mat);
  g.rev([[0, 0], [0.11, 0], [0.11, 0.03], [0.06, 0.06], [0.05, 0.12], [0.09, 0.16]], { seg: 12 });
  g.surf(g.seg(16, 8), g.seg(6, 3), (u, v) => { const a = u * TAU, w = lerp(0.1, 0.24, Math.sin(Math.min(1, v * 1.3) * PI / 2)) * (v > 0.75 ? lerp(1, 0.3, (v - 0.75) / 0.25) : 1); return [Math.cos(a) * w, 0.15 + v * 0.24, Math.sin(a) * lerp(0.08, 0.12, Math.sin(v * PI)) * (v > 0.75 ? 0.7 : 1)]; }, { wrap: true, inside: (p) => [0, p[1], 0] });
  g.cyl(0, 0.36, 0, 0.055, 0.05, 0.1, 10);
  g.ell(0, 0.53, 0.01, 0.085, 0.115, 0.1, 14); g.ell(0, 0.47, 0.04, 0.06, 0.06, 0.07, 10);
  g.ell(0, 0.52, 0.108, 0.014, 0.03, 0.022, 6); g.ell(0, 0.58, -0.01, 0.093, 0.085, 0.105, 12);
}
export function frameEmpty(g, w, h, mat = 'gilt', fill = 'black') {
  g.m(mat); const b = Math.min(w, h) * 0.12;
  g.sweep([[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]], [[0, 0], [0, b * 0.4], [b * 0.6, b * 0.7], [b, b * 0.5], [b, 0]]);
  if (fill) { g.m(fill); g.card(-w / 2, -h / 2, w / 2, h / 2, 0.01); }
}
/** Hanging cloth / banner in XY, top at y=0, hanging down. */
export function drape(g, w, h, o = {}) {
  const folds = o.folds || Math.max(3, Math.round(w * 5)), amp = o.amp ?? 0.05, nu = g.lod ? folds * 2 : folds * 4, nv = o.nv || 6;
  g.surf(nu, nv, (u, v) => {
    const pinch = o.tie ? 1 - 0.6 * Math.exp(-(((v - o.tie) / 0.18) ** 2)) : 1;
    const x = (u - 0.5) * w * pinch + (o.tie ? (o.side || 1) * (1 - pinch) * w * 0.5 : 0);
    let y = -v * h; if (o.tail) y += v * o.tail * (1 - Math.abs(u * 2 - 1)) * (o.tail > 0 ? 1 : 1);
    if (o.point) y -= v * v * o.point * (1 - Math.abs(u * 2 - 1));
    return [x, y, Math.sin(u * folds * TAU + (o.seed || 0)) * amp * (0.5 + v * 0.7) * (2 - pinch) + Math.sin(u * 17 + v * 3) * amp * 0.2];
  }, { dir: [0, 0, 1], uv: o.fit ? (u, v) => [u, v] : undefined, pen: (u, v) => [0.6 + 0.4 * (0.5 + 0.5 * Math.sin(u * folds * TAU + (o.seed || 0))), 0, 0] });
}
export function sack(g, s = 0.4) {
  g.m('burlap');
  g.surf(g.seg(12, 6), g.seg(8, 4), (u, v) => { const a = u * TAU; const r = s * (v < 0.8 ? 0.55 + 0.25 * Math.sin((v / 0.8) * PI * 0.9 + 0.3) : lerp(0.3, 0.25, (v - 0.8) * 5) * (v > 0.85 ? 1.3 : 0.6)) * (1 + 0.06 * Math.sin(a * 5 + v * 7)) * (v > 0.99 ? 0.1 : 1); return [Math.cos(a) * r, v * s * 1.5, Math.sin(a) * r * 0.85]; }, { wrap: true, inside: (p) => [0, p[1] * 0.9, 0] });
}
export function telescope(g, s = 1) {
  g.push(m4.compose([0, 0, 0], 0, s));
  g.m('woodDark');
  for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU; g.rod([Math.cos(a) * 0.5, 0, Math.sin(a) * 0.5], [0, 1.25, 0], 0.02, 0.03, 6); }
  g.m('brass'); g.cyl(0, 1.2, 0, 0.05, 0.04, 0.15, 10);
  g.at([0, 1.42, 0], [PI / 2 - 0.6, 0, 0], () => {
    g.rev([[0, -0.75], [0.025, -0.75], [0.025, -0.6], [0.045, -0.58], [0.05, -0.2], [0.065, -0.18], [0.075, 0.6], [0.09, 0.62], [0.09, 0.8], [0.08, 0.8]], { seg: 14 });
    g.m('leather', [0.3, 0.1, 0.06]); g.cyl(0, -0.1, 0, 0.07, 0.076, 0.5, 14, { caps: false });
    g.m('glassDark'); g.rev([[0.08, 0.78], [0, 0.78]], { seg: 12 });
  });
  g.pop();
}
export function armillary(g, r = 0.5, n = 4) {
  g.m('brass');
  const rots = [[0, 0, 0], [PI / 2, 0, 0], [PI / 2, PI / 2, 0], [0.41, 0.3, 0], [1.1, 1.0, 0.3]];
  for (let i = 0; i < n; i++) g.at([0, 0, 0], rots[i % 5], () => band(g, r * (1 - i * 0.07), r * 0.09, r * 0.02, i === 3 || i === 0));
  g.rod([0, -r * 1.15, 0], [0, r * 1.15, 0], r * 0.015, r * 0.015, 6);
  g.m('gold'); g.ball(0, 0, 0, r * 0.16, 14);
}
/** Flat graduated ring in XZ. */
export function band(g, r, w, t, engraved = true, seg = 48) {
  const m = g.mat, S = g.seg(seg, 16);
  const reps = Math.max(1, Math.round((TAU * r) / (w * 12)));
  if (engraved) g.mat = g.mats.engraved;
  for (const s of [1, -1]) g.surf(S, 1, (u, v) => { const a = u * TAU, rr = r + (v - 0.5) * w; return [Math.cos(a) * rr, (s * t) / 2, Math.sin(a) * rr]; }, { dir: [0, s, 0], wrap: true, uv: engraved ? (u, v) => [u * reps, 0.02 + v * 0.96] : undefined });
  g.mat = m;
  for (const s of [1, -1]) g.surf(S, 1, (u, v) => { const a = u * TAU, rr = r + (s * w) / 2; return [Math.cos(a) * rr, (v - 0.5) * t, Math.sin(a) * rr]; }, { wrap: true, inside: [0, 0, 0], inward: s < 0 });
}
export { archPts, clamp, v3 };
