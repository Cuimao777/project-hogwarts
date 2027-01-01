// Carved wall reliefs, authored as stamped heightfields. Canonical 2 x 1.5, origin bottom centre on the wall.
import { Piece } from './piece.js';
import { TAU, PI, clamp, sat, lerp, ss, noise, resample } from './util.js';
import { poly2 } from './sdf.js';
import { shieldPts, starPts } from './parts.js';

const W = 2, H = 1.5;

class Field {
  constructor(nx = 200) {
    this.nx = nx; this.c = W / nx; this.ny = Math.round(H / this.c);
    this.Z = new Float32Array((nx + 1) * (this.ny + 1)); this.M = new Uint8Array(this.Z.length).fill(1);
    this.D = new Float32Array(this.Z.length); // extra darkening
  }
  each(x0, y0, x1, y1, fn) {
    const c = this.c, i0 = Math.max(0, Math.floor((x0 + W / 2) / c)), i1 = Math.min(this.nx, Math.ceil((x1 + W / 2) / c)), j0 = Math.max(0, Math.floor(y0 / c)), j1 = Math.min(this.ny, Math.ceil(y1 / c));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) fn(j * (this.nx + 1) + i, i * c - W / 2, j * c);
  }
  at(x, y) { const i = clamp(Math.round((x + W / 2) / this.c), 0, this.nx), j = clamp(Math.round(y / this.c), 0, this.ny); return this.Z[j * (this.nx + 1) + i]; }
  /** Raised shape from a 2D sdf. o:{h, bev, base, dome, mod} */
  shape(f, bb, o = {}) {
    const h = o.h ?? 0.04, bev = o.bev ?? 0.015, base = o.base ?? 0, mode = o.mode || 'max', Z = this.Z;
    this.each(bb[0] - 0.02, bb[1] - 0.02, bb[2] + 0.02, bb[3] + 0.02, (k, x, y) => {
      const d = -f(x, y); if (d < -this.c) return;
      let t = sat(d / bev); t = o.sharp ? t : Math.sqrt(1 - (1 - t) * (1 - t));
      let z = h * t + (o.dome ? o.dome * Math.sqrt(sat(d / (o.domeR || 0.15))) : 0);
      if (o.mod) z *= o.mod(x, y, d);
      const cov = sat(d / this.c + 0.5);
      if (mode === 'max') Z[k] = Math.max(Z[k], lerp(Z[k], base + z, cov));
      else if (mode === 'add') Z[k] += z * cov;
      else if (mode === 'cut') { Z[k] -= z * cov; this.D[k] = Math.max(this.D[k], (o.dark ?? 0.5) * t); }
    });
    return this;
  }
  poly(P, o) { const f = poly2(P, o?.res || 80, 0.08); return this.shape(f, f.bounds, o); }
  /** Rounded stroke along a polyline; r and h may be fn(t). */
  stroke(K, r, h, o = {}) {
    const pts = o.linear ? K : resample(K, o.n || K.length * 5), n = pts.length - 1;
    const R = typeof r === 'function' ? r : () => r, Hh = typeof h === 'function' ? h : () => h;
    const acc = this.acc || (this.acc = new Float32Array(this.Z.length)), touched = [], mode = o.mode || 'max';
    for (let s = 0; s < n; s++) {
      const a = pts[s], b = pts[s + 1], t0 = s / n, t1 = (s + 1) / n, ra = R(t0), rb = R(t1), rm = Math.max(ra, rb) + this.c;
      const ex = b[0] - a[0], ey = b[1] - a[1], il = 1 / (ex * ex + ey * ey || 1e-9);
      this.each(Math.min(a[0], b[0]) - rm, Math.min(a[1], b[1]) - rm, Math.max(a[0], b[0]) + rm, Math.max(a[1], b[1]) + rm, (k, x, y) => {
        const u = sat(((x - a[0]) * ex + (y - a[1]) * ey) * il), dx = x - a[0] - ex * u, dy = y - a[1] - ey * u, rr = lerp(ra, rb, u), q = Math.sqrt(dx * dx + dy * dy) / rr;
        if (q >= 1) return;
        let p = o.flat ? Math.sqrt(sat((1 - q) * 3)) : o.steep ? 0.45 + 0.55 * Math.sqrt(1 - q * q) : Math.sqrt(1 - q * q);
        if (o.vein) p *= 1 - o.vein * Math.exp(-(q * q) / 0.03);
        const side = (ex * dy - ey * dx) > 0 ? q : -q;
        if (o.prof) p = o.prof(side, lerp(t0, t1, u), p);
        const z = p * Hh(lerp(t0, t1, u));
        if (z > acc[k]) { if (acc[k] === 0) touched.push(k); acc[k] = z; }
      });
    }
    let base = o.base ?? 0;
    if (o.rel) base = this.at(pts[0][0], pts[0][1]) + (o.base || 0);
    for (const k of touched) {
      const z = acc[k]; acc[k] = 0;
      if (mode === 'max') this.Z[k] = Math.max(this.Z[k], base + z);
      else if (mode === 'add') this.Z[k] += z;
      else if (mode === 'over') this.Z[k] = Math.max(this.Z[k] + z * (o.k ?? 0.5), base + z);
      else { this.Z[k] -= z; this.D[k] = Math.max(this.D[k], (o.dark ?? 0.5) * sat(z / (Hh(0.5) || 1))); }
    }
    return this;
  }
  blob(x, y, rx, ry, h, o = {}) {
    const rot = o.rot || 0, c = Math.cos(rot), s = Math.sin(rot), m = Math.max(rx, ry), base = o.rel ? this.at(x, y) + (o.base || 0) : o.base || 0, mode = o.mode || 'max';
    this.each(x - m, y - m, x + m, y + m, (k, px, py) => {
      const dx = px - x, dy = py - y, u = (dx * c + dy * s) / rx, v = (-dx * s + dy * c) / ry, q = u * u + v * v; if (q >= 1) return;
      const z = h * Math.pow(1 - q, o.p ?? 0.5);
      if (mode === 'max') this.Z[k] = Math.max(this.Z[k], base + z); else if (mode === 'add') this.Z[k] += z;
      else if (mode === 'over') this.Z[k] = Math.max(this.Z[k] + z * (o.k ?? 0.5), base + z);
      else { this.Z[k] -= z; this.D[k] = Math.max(this.D[k], (o.dark ?? 0.6) * (1 - q)); }
    });
    return this;
  }
}

// ---- 2D sdf helpers
const sdBox = (cx, cy, hx, hy) => (x, y) => { const a = Math.abs(x - cx) - hx, b = Math.abs(y - cy) - hy; return Math.min(Math.max(a, b), 0) + Math.hypot(Math.max(a, 0), Math.max(b, 0)); };
const tr = (P, x, y, s = 1, rot = 0, fx = 1) => { const c = Math.cos(rot), n = Math.sin(rot); return P.map(([a, b]) => { a *= s * fx; b *= s; return [x + a * c - b * n, y + a * n + b * c]; }); };
const bbOf = (cx, cy, r) => [cx - r, cy - r, cx + r, cy + r];

// ---- charges
function mullet(F, x, y, r, base, n = 5) {
  const P = tr(starPts(r, n, 0.45), x, y);
  F.poly(P, { h: Math.max(0.03, r * 0.6), bev: r * 0.3, sharp: true, base: base + 0.005, res: 40 });
}
function crescent(F, x, y, r, base, rot = 0) {
  const ox = -Math.sin(rot) * r * 0.45, oy = Math.cos(rot) * r * 0.45;
  F.shape((px, py) => Math.max(Math.hypot(px - x, py - y) - r, r * 0.82 - Math.hypot(px - x - ox, py - y - oy)), bbOf(x, y, r), { h: Math.max(0.03, r * 0.5), bev: r * 0.22, base });
}
function fleur(F, x, y, r, base) {
  const o = { base, mode: 'max' };
  F.stroke([[x, y - r * 0.2], [x, y + r * 0.4], [x, y + r]], (t) => r * 0.26 * Math.sin(PI * (0.15 + 0.85 * t)) + 0.004, r * 0.4, { ...o, vein: 0.3 });
  for (const m of [-1, 1]) {
    F.stroke([[x + m * r * 0.1, y - r * 0.15], [x + m * r * 0.5, y + r * 0.35], [x + m * r * 0.85, y + r * 0.15], [x + m * r * 0.75, y - r * 0.2]], (t) => r * lerp(0.2, 0.07, t), r * 0.35, o);
    F.stroke([[x + m * r * 0.1, y - r * 0.3], [x + m * r * 0.4, y - r * 0.65]], r * 0.12, r * 0.3, o);
  }
  F.stroke([[x, y - r * 0.3], [x, y - r * 0.85]], (t) => r * lerp(0.16, 0.05, t), r * 0.3, o);
  F.stroke([[x - r * 0.42, y - r * 0.22], [x + r * 0.42, y - r * 0.22]], r * 0.12, r * 0.5, { ...o, linear: true });
}
function rose(F, x, y, r, base, n = 5) {
  for (let i = 0; i < n; i++) { const a = (i / n) * TAU + PI / 2; F.blob(x + Math.cos(a) * r * 0.56, y + Math.sin(a) * r * 0.56, r * 0.46, r * 0.4, r * 0.4, { base, rot: a, p: 0.35 }); F.blob(x + Math.cos(a) * r * 0.66, y + Math.sin(a) * r * 0.66, r * 0.2, r * 0.18, r * 0.12, { mode: 'cut', rot: a, dark: 0.3 }); }
  for (let i = 0; i < n; i++) { const a = ((i + 0.5) / n) * TAU + PI / 2; F.blob(x + Math.cos(a) * r * 0.28, y + Math.sin(a) * r * 0.28, r * 0.26, r * 0.22, r * 0.52, { base, rot: a, p: 0.4 }); }
  F.blob(x, y, r * 0.2, r * 0.2, r * 0.68, { base });
}
function tower(F, x, y, r, base) {
  const P = [[-0.5, -1], [0.5, -1], [0.42, 0.45], [0.62, 0.55], [0.62, 1], [0.36, 1], [0.36, 0.8], [0.13, 0.8], [0.13, 1], [-0.13, 1], [-0.13, 0.8], [-0.36, 0.8], [-0.36, 1], [-0.62, 1], [-0.62, 0.55], [-0.42, 0.45]];
  F.poly(tr(P, x, y, r), { h: r * 0.42, bev: r * 0.1, base, res: 48 });
  F.blob(x, y - r * 0.7, r * 0.17, r * 0.3, r * 0.25, { mode: 'cut' });
  F.blob(x, y + r * 0.1, r * 0.08, r * 0.18, r * 0.25, { mode: 'cut' });
}
/** Rampant lion silhouette facing +x (m=1) in a unit box of half-height r. */
function lionRampant(F, x, y, r, base, m = 1, k = 1) {
  const T = (P) => P.map(([a, b]) => [x + a * r * m, y + b * r]);
  const S = (P, r0, r1, h = 0.3, o = {}) => F.stroke(T(P), (t) => r * lerp(r0, r1, t), r * h * k, { base, mode: 'over', k: 0.12, steep: true, ...o });
  const B = (a, b, rx, ry, h, rot = 0) => F.blob(x + a * r * m, y + b * r, rx * r, ry * r, r * h * k, { base, mode: 'over', k: 0.12, rot: rot * m, p: 0.33 });
  // tail
  S([[-0.3, -0.4], [-0.6, -0.3], [-0.66, 0.1], [-0.54, 0.4], [-0.66, 0.65]], 0.065, 0.05, 0.18);
  B(-0.66, 0.72, 0.1, 0.14, 0.22, 0.3);
  // far limbs
  S([[0.05, 0.3], [0.35, 0.5], [0.5, 0.78]], 0.1, 0.065, 0.22); B(0.53, 0.83, 0.1, 0.08, 0.24);
  S([[-0.15, -0.4], [0.15, -0.42], [0.3, -0.62], [0.45, -0.62]], 0.12, 0.065, 0.22); B(0.5, -0.62, 0.1, 0.07, 0.24);
  // body
  S([[-0.25, -0.42], [-0.12, -0.1], [0.02, 0.25]], 0.18, 0.23, 0.36);
  B(0.06, 0.2, 0.2, 0.24, 0.4, -0.3);
  // near limbs
  S([[-0.25, -0.42], [-0.1, -0.66], [-0.3, -0.84], [-0.28, -1.0]], 0.17, 0.075, 0.32); B(-0.2, -1.02, 0.14, 0.075, 0.3);
  S([[0.08, 0.18], [0.38, 0.12], [0.62, 0.3]], 0.11, 0.07, 0.32); B(0.67, 0.34, 0.1, 0.09, 0.32);
  for (const [a, b] of [[0.53, 0.83], [0.67, 0.34]]) for (let i = -1; i <= 1; i++) S([[a + 0.05, b + i * 0.05], [a + 0.16, b + 0.04 + i * 0.08]], 0.03, 0.012, 0.2);
  // mane and head
  B(0.02, 0.45, 0.25, 0.3, 0.42, -0.3);
  for (let i = 0; i < 8; i++) { const a = lerp(1.5, 4.9, i / 7); S([[0.05 + Math.cos(a) * 0.1, 0.5 + Math.sin(a) * 0.12], [0.03 + Math.cos(a) * 0.24, 0.46 + Math.sin(a) * 0.27], [0.0 + Math.cos(a + 0.25) * 0.33, 0.42 + Math.sin(a + 0.25) * 0.38]], 0.085, 0.03, 0.42, { n: 6 }); }
  B(0.14, 0.62, 0.18, 0.16, 0.5);
  S([[0.2, 0.64], [0.42, 0.62]], 0.11, 0.085, 0.46);
  S([[0.18, 0.51], [0.36, 0.45]], 0.065, 0.045, 0.4);
  S([[0.3, 0.55], [0.48, 0.55], [0.52, 0.62]], 0.025, 0.015, 0.3);
  B(0.06, 0.78, 0.05, 0.07, 0.45);
  F.blob(x + 0.22 * r * m, y + 0.68 * r, r * 0.035, r * 0.03, r * 0.15, { mode: 'cut', dark: 1 });
}
/** Carved leaf stamp: steep-sided, lobed, with a sunken midrib and swelling halves. */
function leafR(F, x, y, a, L, w, base, o = {}) {
  const bend = o.bend || 0, lobes = o.lobes ?? 3, h = o.h ?? w * 0.45, n = 8, K = [[x, y]];
  for (let i = 1; i <= n; i++) { const an = a + bend * (i / n), p = K[i - 1]; K.push([p[0] + (Math.cos(an) * L) / n, p[1] + (Math.sin(an) * L) / n]); }
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  for (const p of K) { x0 = Math.min(x0, p[0]); y0 = Math.min(y0, p[1]); x1 = Math.max(x1, p[0]); y1 = Math.max(y1, p[1]); }
  const hw = w / 2, over = o.over ?? 0.3, rise = o.rise ?? 0.35;
  F.each(x0 - hw, y0 - hw, x1 + hw, y1 + hw, (k, px, py) => {
    let best = 1e9, bt = 0, sd = 0;
    for (let i = 0; i < n; i++) {
      const A = K[i], B = K[i + 1], ex = B[0] - A[0], ey = B[1] - A[1], il = 1 / (ex * ex + ey * ey), wx = px - A[0], wy = py - A[1];
      const u0 = (wx * ex + wy * ey) * il, u = sat(u0), dx = wx - ex * u, dy = wy - ey * u, d = dx * dx + dy * dy;
      if (d < best) { best = d; bt = (i + (i === n - 1 || i === 0 ? u0 : u)) / n; sd = ex * wy - ey * wx > 0 ? 1 : -1; }
    }
    if (bt <= 0 || bt >= 1) return;
    const d = Math.sqrt(best);
    let env = Math.pow(Math.sin(PI * (0.06 + 0.94 * Math.pow(bt, 0.8))), 0.8);
    // lobes sweep forward toward the tip
    const ph = bt * lobes - (d / hw) * 0.7, lp = ph - Math.floor(ph);
    if (lobes) env *= 0.68 + 0.32 * Math.sqrt(Math.sin(PI * lp));
    const q = d / Math.max(1e-4, hw * env); if (q >= 1) return;
    const edge = Math.sqrt(sat((1 - q) * 3.2));
    const body = 1 - 0.3 * q * q;
    const rib = 1 - 0.25 * Math.exp(-(d * d) / 0.00015);
    const swell = lobes ? 0.8 + 0.2 * Math.sqrt(Math.sin(PI * lp)) : 1;
    const z = h * (1 - rise + rise * bt + 0.15) * (0.5 + 0.5 * edge) * body * rib * swell * (sd > 0 ? 1 : 0.96);
    F.Z[k] = Math.max(F.Z[k] + z * over * edge, base + z);
    if (d < 0.008) F.D[k] = Math.max(F.D[k], 0.3);
  });
  return K;
}
function scroll(F, x, y, a, L, turn, r, h, base, o = {}) {
  const K = [[x, y]], n = 16; let px = x, py = y, an = a;
  for (let i = 1; i <= n; i++) { const t = i / n; an += (turn / n) * (0.3 + 1.6 * t * t); const st = (L / n) * (1.3 - 0.8 * t); px += Math.cos(an) * st; py += Math.sin(an) * st; K.push([px, py]); }
  F.stroke(K, (t) => r * lerp(1, 0.45, t), (t) => h * lerp(1, 0.7, t), { base, linear: true, mode: o.mode || 'max', steep: true });
  return K;
}

// ---- frames and output
/** Crisp moulded frame swept around a closed CCW outline. prof: [[inset, z, ao]] from the outer back edge inward. */
function moulding(b, outline, prof) {
  const n = outline.length;
  const off = (i, e) => {
    const p = outline[(i + n) % n], a = outline[(i - 1 + n) % n], c = outline[(i + 1) % n];
    let ux = p[0] - a[0], uy = p[1] - a[1], vx = c[0] - p[0], vy = c[1] - p[1];
    const lu = Math.hypot(ux, uy), lv = Math.hypot(vx, vy); ux /= lu; uy /= lu; vx /= lv; vy /= lv;
    let nx = -(uy + vy), ny = ux + vx; const l = Math.hypot(nx, ny); nx /= l; ny /= l;
    const k = e / Math.max(0.5, -nx * uy + ny * ux);
    return [p[0] + nx * k, p[1] + ny * k];
  };
  for (let j = 0; j < prof.length - 1; j++) {
    const A = prof[j], B = prof[j + 1];
    b.wear = j === 1 || j === 2 ? 0.5 : 0.1;
    // hard corners on rectangles, smooth along arches
    const runs = outline.runs || [[0, n]];
    for (const [r0, r1] of runs) b.grid(r1 - r0, 1, (u, v, i) => { const q = v ? B : A, p = off(r0 + i, q[0]); return [p[0], p[1], q[1], q[2] ?? 1]; });
  }
  b.wear = 0;
}
const frameProf = (lod, fw, h, g) => lod === 2 ? [[0, -0.02, 0.8], [0, h, 1], [fw, h, 1], [fw, g, 0.6]]
  : lod === 1 ? [[0, -0.02, 0.8], [0, h, 1], [fw * 0.5, h, 1], [fw, h * 0.6, 0.9], [fw, g, 0.6]]
  : [[0, -0.02, 0.8], [0, h * 0.85, 1], [fw * 0.12, h, 1], [fw * 0.4, h, 1], [fw * 0.52, h * 0.72, 0.7], [fw * 0.62, h * 0.8, 0.9], [fw * 0.75, h * 0.86, 1], [fw * 0.9, h * 0.78, 0.9], [fw, h * 0.62, 0.8], [fw, g - 0.005, 0.6]];
const rectOutline = () => { const P = [[-W / 2, 0], [W / 2, 0], [W / 2, H], [-W / 2, H]]; P.runs = [[0, 1], [1, 2], [2, 3], [3, 4]]; return P; };
function frameRect(F, fw, h, g) {
  F.Z.fill(g); F.g = g;
  F.each(-W, 0, W, H, (k, x, y) => { if (Math.min(W / 2 - Math.abs(x), y, H - y) < fw - F.c * 1.5) F.M[k] = 0; });
  F.frame = (b) => moulding(b, rectOutline(), frameProf(b.lod, fw, h, g));
  F.inner = (x, y) => Math.min(W / 2 - Math.abs(x), y, H - y) - fw;
}

function toPiece(F, seed, budget, depth = 1) {
  const { nx, ny, c, Z, M, D } = F, w1 = nx + 1, g0 = F.g;
  for (let k = 0; k < Z.length; k++) Z[k] = Math.max(0.004, g0 + (Z[k] - g0) * depth);
  const blur = (src, r) => {
    let A = Float32Array.from(src), B = new Float32Array(src.length);
    for (let p = 0; p < 2; p++) {
      for (let j = 0; j <= ny; j++) { let s = 0; for (let i = -r; i <= r; i++) s += A[j * w1 + clamp(i, 0, nx)]; for (let i = 0; i <= nx; i++) { B[j * w1 + i] = s / (2 * r + 1); s += A[j * w1 + Math.min(nx, i + r + 1)] - A[j * w1 + Math.max(0, i - r)]; } }
      for (let i = 0; i <= nx; i++) { let s = 0; for (let j = -r; j <= r; j++) s += B[clamp(j, 0, ny) * w1 + i]; for (let j = 0; j <= ny; j++) { A[j * w1 + i] = s / (2 * r + 1); s += B[Math.min(ny, j + r + 1) * w1 + i] - B[Math.max(0, j - r) * w1 + i]; } }
    }
    return A;
  };
  const b1 = blur(Z, 2), b2 = blur(Z, 5);
  const pc = new Piece({ seed, grime: 0.5, wear: 0.8, ao: 0.4 });
  pc.solid({ lods: [budget, Math.round(budget * 0.2), Math.round(budget * 0.05)], aw: 1.2, eps: 1e-4 }, (b) => {
    const id = new Int32Array(Z.length).fill(-1);
    for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
      const k = j * w1 + i; if (!M[k]) continue;
      const x = i * c - W / 2, y = j * c;
      // reliefs are often drawn without cast shadows, so the carving is carried by baked occlusion
      const low = 1 - sat((Z[k] - g0) / 0.06);
      const cav = sat((b1[k] - Z[k]) * 50) * 0.65 + sat((b2[k] - Z[k]) * 16) * 0.65 + sat(1 - F.inner(x, y) / 0.06) * 0.5 + low * 0.3, cvx = sat((Z[k] - b1[k]) * 40);
      const v = (id[k] = b.v(x, y, Z[k], clamp(1 - cav * 0.8 - D[k] * 0.5, 0.2, 1)));
      b.A[v * 4 + 1] = sat(cav * 0.7 + D[k] * 0.4); b.A[v * 4 + 2] = cvx * 0.7;
    }
    const i0 = b.I.length;
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const k = j * w1 + i, a = id[k], bb = id[k + 1], d = id[k + w1], e = id[k + w1 + 1];
      const n = (a >= 0) + (bb >= 0) + (d >= 0) + (e >= 0);
      if (n === 4) { if (Math.abs(Z[k] - Z[k + w1 + 1]) < Math.abs(Z[k + 1] - Z[k + w1])) b.q(a, bb, e, d); else { b.t(a, bb, d); b.t(bb, e, d); } }
      else if (n === 3) { const L = [a, bb, e, d].filter((q) => q >= 0); b.t(L[0], L[1], L[2]); }
    }
    b.smooth(i0, 0);
  });
  pc.mesh(F.frame);
  return pc;
}

// ------------------------------------------------------------------ 0 shield with charges in a cusped panel
function shieldPanel() {
  const F = new Field(150), g = 0.03;
  frameRect(F, 0.13, 0.16, g);
  // lobed frame
  const cx = 0, cy = 0.75;
  const foil = (x, y) => { let d = 1e9; for (let i = 0; i < 4; i++) { const a = (i * PI) / 2; d = Math.min(d, Math.hypot((x - cx - Math.cos(a) * 0.36) / (i % 2 ? 1.25 : 1.15), y - cy - Math.sin(a) * 0.2) - 0.4); } return d; };
  F.shape((x, y) => Math.max(foil(x, y), sdBox(0, cy, 0.86, 0.61)(x, y)), [-0.9, 0.1, 0.9, 1.4], { h: 0.012, bev: 0.01, base: g });
  F.shape((x, y) => Math.max(Math.abs(foil(x, y)) - 0.028, sdBox(0, cy, 0.87, 0.62)(x, y)), [-0.9, 0.1, 0.9, 1.4], { h: 0.06, bev: 0.028, base: g });
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
    rose(F, sx * 0.73, cy + sy * 0.48, 0.1, g);
  }
  // shield
  const sw = 0.76, sh = 0.92, sy = 0.74, SP = tr(shieldPts(sw, sh, 12), 0, sy), sf = poly2(SP, 90, 0.06), zb = 0.04;
  F.shape(sf, sf.bounds, { h: 0.06, bev: 0.02, dome: 0.025, domeR: 0.3, base: zb });
  F.shape((x, y) => Math.abs(sf(x, y) + 0.035) - 0.014, sf.bounds, { h: 0.018, bev: 0.014, mode: 'add' });
  const zc = zb + 0.075;
  // chevron between three charges, over a chief
  const inside = (f) => (x, y) => Math.max(f(x, y), sf(x, y) + 0.05);
  F.shape(inside((x, y) => Math.abs(y - (0.78 - Math.abs(x) * 0.85)) - 0.075), sf.bounds, { h: 0.035, bev: 0.018, base: zc });
  F.shape(inside((x, y) => 0.995 - y), sf.bounds, { h: 0.02, bev: 0.012, base: zc - 0.005 });
  for (const x of [-0.19, 0, 0.19]) mullet(F, x, 1.07, 0.062, zc + 0.012);
  crescent(F, -0.2, 0.88, 0.075, zc); crescent(F, 0.2, 0.88, 0.075, zc);
  fleur(F, 0, 0.52, 0.12, zc);
  // flanking sprigs
  for (const m of [-1, 1]) {
    const K = scroll(F, m * 0.36, 0.42, m > 0 ? 0.5 : PI - 0.5, 0.75, m * 5.5, 0.018, 0.04, g + 0.01);
    for (const [i, s] of [[3, -1], [6, -1], [9, -1]]) { const p = K[i], q = K[i + 1], a = Math.atan2(q[1] - p[1], q[0] - p[0]); leafR(F, p[0], p[1], a + s * m * 0.9, 0.17, 0.1, g + 0.01, { bend: -s * m * 0.6, lobes: 2 }); }
    F.blob(K[16][0], K[16][1], 0.03, 0.03, 0.05, { base: g + 0.01 });
  }
  return toPiece(F, 61, 4800, 1.25);
}

// ------------------------------------------------------------------ 1 foliate tympanum
const bez = (p0, p1, p2, p3, n = 14) => Array.from({ length: n + 1 }, (_, i) => { const t = i / n, u = 1 - t; return [0, 1].map((k) => u * u * u * p0[k] + 3 * u * u * t * p1[k] + 3 * u * t * t * p2[k] + t * t * t * p3[k]); });
function spiral(K, cx, cy, dir, turns = 1.0) { const p = K[K.length - 1], r0 = Math.hypot(p[0] - cx, p[1] - cy), a0 = Math.atan2(p[1] - cy, p[0] - cx); for (let i = 1; i <= 16; i++) { const t = i / 16, a = a0 + dir * t * turns * TAU, r = r0 * (1 - 0.62 * t); K.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]); } return K; }
function grapes(F, x, y, r, base, h) {
  const P = [[-1, 0.6], [0, 0.7], [1, 0.6], [-0.5, -0.2], [0.5, -0.2], [0, -1]];
  for (const [a, b] of P) F.blob(x + a * r * 1.5, y + b * r * 1.5, r, r, h, { base, p: 0.4 });
}
function tympanum() {
  const F = new Field(160), g = 0.025, spring = 0.3, fw = 0.12;
  // two-centred arch
  const half = W / 2, rise = H - spring, RR = (half * half + rise * rise) / (2 * half), ac = RR - half;
  const arch = (x, y) => { const ax = Math.abs(x); const d = y < spring ? ax - half : Math.hypot(ax + ac, y - spring) - RR; return Math.max(d, -y); };
  F.Z.fill(g); F.g = g;
  F.each(-W, 0, W, H, (k, x, y) => { if (-arch(x, y) < fw - F.c * 1.6) F.M[k] = 0; });
  F.inner = (x, y) => -arch(x, y) - fw;
  F.frame = (b) => {
    const n = b.L(14, 7, 4), amax = Math.acos(ac / RR), P = [[-half, 0], [half, 0]];
    for (let i = 0; i <= n; i++) { const a = (i / n) * amax; P.push([-ac + RR * Math.cos(a), spring + RR * Math.sin(a)]); }
    for (let i = n - 1; i >= 0; i--) { const a = (i / n) * amax; P.push([ac - RR * Math.cos(a), spring + RR * Math.sin(a)]); }
    P.runs = [[0, 1], [1, 2 + n], [2 + n, P.length]];
    moulding(b, P, frameProf(b.lod, fw, 0.17, g));
  };
  const zb = g, stem = (K, r0, r1, h = 0.1) => F.stroke(K, (t) => lerp(r0, r1, t), (t) => h * lerp(1, 0.85, t), { base: zb, linear: true, steep: true });
  // central trunk rising from a mound, with binding collars
  F.shape((x, y) => (Math.hypot(x / 0.34, (y - 0.1) / 0.14) - 1) * 0.14, [-0.36, 0.08, 0.36, 0.26], { h: 0.07, bev: 0.05, base: zb });
  stem(bez([0, 0.14], [0.03, 0.4], [-0.03, 0.6], [0, 0.86]), 0.065, 0.04, 0.12);
  for (const y of [0.4, 0.64]) F.stroke([[-0.065, y], [0.065, y]], 0.026, 0.14, { base: zb, linear: true });
  for (const m of [-1, 1]) {
    const X = (p) => [p[0] * m, p[1]], A = (a) => (m > 0 ? a : PI - a);
    const L = (x, y, a, len, w, bend, h = 0.085, lobes = 3) => leafR(F, x * m, y, A(a), len * 1.08, w * 1.2, zb, { bend: bend * m, h: h * 1.15, lobes });
    // lower scroll sweeping out and curling up
    const k1 = spiral(bez(...[[0, 0.32], [0.2, 0.17], [0.8, 0.15], [0.8, 0.4]].map(X)), 0.63 * m, 0.4, m, 0.8);
    stem(k1, 0.04, 0.022);
    rose(F, 0.63 * m, 0.4, 0.085, zb + 0.01, 5);
    L(0.12, 0.27, 0.55, 0.32, 0.19, -0.5);
    L(0.36, 0.23, 1.0, 0.24, 0.16, 0.4, 0.075);
    L(0.74, 0.53, 1.8, 0.22, 0.15, 0.7, 0.075);
    L(0.5, 0.2, 1.3, 0.14, 0.1, 0.3, 0.07, 2);
    // middle scroll
    const k2 = spiral(bez(...[[0, 0.55], [0.18, 0.48], [0.56, 0.56], [0.55, 0.76]].map(X)), 0.41 * m, 0.76, m, 0.8);
    stem(k2, 0.036, 0.02);
    grapes(F, 0.41 * m, 0.765, 0.032, zb, 0.11);
    L(0.08, 0.53, 1.25, 0.28, 0.17, -0.6);
    L(0.3, 0.54, -0.2, 0.22, 0.14, -0.5, 0.07, 2);
    L(0.53, 0.84, 1.9, 0.2, 0.14, 0.8, 0.075, 2);
    // upper sprays flanking the rosette
    const k3 = bez(...[[0, 0.74], [0.1, 0.8], [0.2, 0.84], [0.24, 0.92]].map(X), 8);
    stem(k3, 0.03, 0.022, 0.09);
    L(0.22, 0.9, 0.8, 0.24, 0.16, 0.8, 0.085);
    L(0.15, 1.08, 0.6, 0.19, 0.13, 0.9, 0.075, 2);
    L(0.05, 0.2, 0.2, 0.2, 0.12, 0.4, 0.09, 2);
  }
  // crowning rosette in a roundel
  F.each(-0.2, 0.8, 0.2, 1.2, (k, x, y) => { if (Math.hypot(x, y - 1.0) < 0.16) F.Z[k] = zb + 0.04; });
  F.shape((x, y) => Math.abs(Math.hypot(x, y - 1.0) - 0.155) - 0.026, bbOf(0, 1.0, 0.2), { h: 0.12, bev: 0.026, base: zb });
  rose(F, 0, 1.0, 0.13, zb + 0.05, 6);
  leafR(F, 0, 1.16, PI / 2, 0.18, 0.15, zb, { h: 0.08, lobes: 2 });
  // sink the carving toward the frame
  F.each(-W, 0, W, H, (k, x, y) => { const d = F.inner(x, y); if (d < 0.04) F.Z[k] = lerp(g, F.Z[k], ss(-0.005, 0.04, d)); });
  return toPiece(F, 62, 5300, 1.2);
}

// ------------------------------------------------------------------ 2 coat of arms with supporters
function arms() {
  const F = new Field(160), g = 0.025;
  frameRect(F, 0.09, 0.12, g);
  // compartment mound and motto scroll
  F.shape((x, y) => Math.max((Math.pow(Math.abs(x) / 0.92, 4) + Math.pow(Math.max(0, y - 0.1) / 0.24, 2) - 1) * 0.15, 0.09 - y), [-0.93, 0.08, 0.93, 0.36], { h: 0.06, bev: 0.05, base: g, mod: (x, y) => 0.85 + 0.15 * noise(x * 12, y * 12, 3) });
  // supporters
  for (const m of [-1, 1]) lionRampant(F, m * 0.55, 0.7, 0.42, g, -m, 0.9);
  // mantling
  for (const m of [-1, 1]) for (let i = 0; i < 4; i++) leafR(F, m * 0.08, 1.13 - i * 0.02, (m > 0 ? 0 : PI) + m * (0.5 - i * 0.42), 0.3 - i * 0.02, 0.11, g + 0.01, { bend: -m * 1.3, h: 0.05, lobes: 3, over: 0.15 });
  // shield, quartered
  const sw = 0.56, sh = 0.66, sy = 0.68, sf = poly2(tr(shieldPts(sw, sh, 12), 0, sy), 80, 0.06), zb = 0.06;
  F.each(...sf.bounds, (k, x, y) => { if (sf(x, y) < 0) F.Z[k] = Math.min(F.Z[k], zb); });
  F.shape(sf, sf.bounds, { h: 0.07, bev: 0.02, dome: 0.02, domeR: 0.2, base: zb });
  const zc = zb + 0.085, qy = sy + 0.07;
  F.shape((x, y) => Math.max(sf(x, y) + 0.03, Math.min(Math.max(x, qy - y), Math.max(-x, y - qy))), sf.bounds, { h: 0.012, bev: 0.008, mode: 'add' });
  F.shape((x, y) => Math.max(sf(x, y) + 0.02, Math.min(Math.abs(x), Math.abs(y - qy)) - 0.008), sf.bounds, { h: 0.015, bev: 0.008, mode: 'cut' });
  F.shape((x, y) => Math.abs(sf(x, y) + 0.022) - 0.012, sf.bounds, { h: 0.016, bev: 0.012, mode: 'add' });
  mullet(F, -0.135, qy + 0.125, 0.085, zc + 0.005, 6);
  crescent(F, 0.135, qy + 0.125, 0.08, zc - 0.005, 0.5);
  tower(F, -0.12, qy - 0.125, 0.09, zc - 0.005);
  fleur(F, 0.12, qy - 0.125, 0.105, zc + 0.005);
  // helm, torse and crest
  const hy = 1.1;
  F.blob(0, hy, 0.1, 0.115, 0.13, { base: 0.04, p: 0.4 });
  F.shape(sdBox(0, hy - 0.08, 0.12, 0.03), bbOf(0, hy - 0.08, 0.13), { h: 0.1, bev: 0.03, base: 0.04 });
  for (let i = -1; i <= 1; i++) F.stroke([[i * 0.04, hy - 0.04], [i * 0.04, hy + 0.04]], 0.013, 0.03, { mode: 'cut', linear: true, dark: 1 });
  F.stroke([[-0.11, hy + 0.1], [0, hy + 0.115], [0.11, hy + 0.1]], 0.025, 0.15, { base: 0.03, prof: (s, t, p) => p * (0.85 + 0.15 * Math.sin(t * 40 + s * 3)) });
  // crest: crown with a star between wings
  for (const m of [-1, 1]) for (let i = 0; i < 4; i++) F.stroke([[m * 0.06, 1.24], [m * (0.16 + i * 0.03), 1.3 + (3 - i) * 0.01], [m * (0.2 + i * 0.07), 1.39 - i * 0.035]], (t) => lerp(0.03, 0.014, t), 0.07 - i * 0.006, { base: g + 0.02, vein: 0.3 });
  mullet(F, 0, 1.31, 0.085, g + 0.06, 8);
  // motto ribbon
  const rib = (x) => 0.2 + 0.05 * Math.cos(x * 4.2);
  F.shape((x, y) => Math.max(Math.abs(y - rib(x)) - 0.045, Math.abs(x) - 0.5 + 0.6 * Math.max(0, 0.045 - Math.abs(y - rib(x)))), [-0.55, 0.1, 0.55, 0.32], { h: 0.035, bev: 0.01, base: 0.085 });
  for (let i = -6; i <= 6; i++) { const x = i * 0.062; if (i % 4 === 0) continue; F.stroke([[x, rib(x) - 0.018], [x + 0.008, rib(x) + 0.018]], 0.011, 0.012, { mode: 'cut', linear: true, dark: 0.8 }); }
  return toPiece(F, 63, 5600, 1.1);
}

export const RELIEFS = [shieldPanel, tympanum, arms];
