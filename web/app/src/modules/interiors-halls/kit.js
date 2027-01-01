// Geometry kit for the halls interiors: bevelled solids, sweeps, soft forms, arches, walls with openings.
import { MeshBuilder, triangulate } from '../../engine/geometry.js';
import { m4, v3, rng, noise2, clamp, lerp, saturate, smoothstep, TAU } from '../../engine/math.js';

export { v3, m4, rng, noise2, clamp, lerp, saturate, smoothstep, TAU };
export const PI = Math.PI;

const u8 = (x) => (x <= 0 ? 0 : x >= 1 ? 255 : (x * 255 + 0.5) | 0);

/** Material name resolver, installed by materials.js. */
export const MATS = { resolve: (n) => n, grain: new Set() };

// ---------------------------------------------------------------- 2D helpers
export const v2 = {
  add: (a, b) => [a[0] + b[0], a[1] + b[1]], sub: (a, b) => [a[0] - b[0], a[1] - b[1]],
  mul: (a, s) => [a[0] * s, a[1] * s], len: (a) => Math.hypot(a[0], a[1]),
  norm: (a) => { const l = Math.hypot(a[0], a[1]) || 1; return [a[0] / l, a[1] / l]; },
  lerp: (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t],
};

/** Smooth a polyline (2D or 3D) with Catmull-Rom. n samples per segment. */
export function spline(pts, n = 4, closed = false) {
  const L = pts.length, out = [], D = pts[0].length;
  const P = (i) => pts[closed ? ((i % L) + L) % L : clamp(i, 0, L - 1)];
  const segs = closed ? L : L - 1;
  for (let i = 0; i < segs; i++) {
    const p0 = P(i - 1), p1 = P(i), p2 = P(i + 1), p3 = P(i + 2);
    for (let j = 0; j < n; j++) {
      const u = j / n, u2 = u * u, u3 = u2 * u, q = new Array(D);
      for (let k = 0; k < D; k++) q[k] = 0.5 * (2 * p1[k] + (p2[k] - p0[k]) * u + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * u2 + (3 * p1[k] - p0[k] - 3 * p2[k] + p3[k]) * u3);
      out.push(q);
    }
  }
  out.push((closed ? pts[0] : pts[L - 1]).slice());
  return out;
}
export const bez = (a, b, c, d, n = 10) => {
  const o = [];
  for (let i = 0; i <= n; i++) { const t = i / n, s = 1 - t; o.push(a.map((_, k) => s * s * s * a[k] + 3 * s * s * t * b[k] + 3 * s * t * t * c[k] + t * t * t * d[k])); }
  return o;
};
export const qbez = (a, b, c, n = 8) => {
  const o = [];
  for (let i = 0; i <= n; i++) { const t = i / n, s = 1 - t; o.push(a.map((_, k) => s * s * a[k] + 2 * s * t * b[k] + t * t * c[k])); }
  return o;
};
export const arc2 = (cx, cy, r, a0, a1, n = 12, ry = r) => { const o = []; for (let i = 0; i <= n; i++) { const a = a0 + ((a1 - a0) * i) / n; o.push([cx + Math.cos(a) * r, cy + Math.sin(a) * ry]); } return o; };
export const circle2 = (cx, cy, r, n = 24, ry = r) => arc2(cx, cy, r, 0, TAU, n, ry).slice(0, n);

/**
 * Arch head from left spring (-w/2, 0) over the apex to right spring (w/2, 0).
 * kind: 'pointed' (k = pointedness, 1 equilateral), 'round', 'rise' (k = rise in metres), 'tudor', 'ogee', 'seg', 'flat'
 */
export function archHead(w, kind = 'pointed', k = 1, n = 10) {
  const hw = w / 2;
  if (kind === 'flat') return [[-hw, 0], [hw, 0]];
  if (kind === 'round') { const o = []; for (let i = 0; i <= n * 2; i++) { const a = PI - (PI * i) / (n * 2); o.push([Math.cos(a) * hw, Math.sin(a) * hw]); } return o; }
  if (kind === 'seg') { // segmental, k = rise
    const rise = k, R = (hw * hw + rise * rise) / (2 * rise), a = Math.asin(Math.min(1, hw / R)), o = [];
    for (let i = 0; i <= n * 2; i++) { const t = -a + (2 * a * i) / (n * 2); o.push([Math.sin(t) * R, Math.cos(t) * R - (R - rise)]); }
    return o;
  }
  if (kind === 'ell') { const o = []; for (let i = 0; i <= n * 2; i++) { const a = PI - (PI * i) / (n * 2); o.push([Math.cos(a) * hw, Math.sin(a) * k]); } return o; }
  if (kind === 'tudor') { // k = rise
    const rise = k, r1 = Math.min(rise * 0.85, hw * 0.45), a1 = 1.05;
    const L = [];
    for (let i = 0; i <= n / 2; i++) { const a = (a1 * i) / (n / 2); L.push([-hw + r1 - Math.cos(a) * r1, Math.sin(a) * r1]); }
    const p = L[L.length - 1];
    // second arc tangent to the first, ending at (0, rise)
    const nx = Math.cos(a1), ny = -Math.sin(a1); // inward normal
    const dx = -p[0], dy = rise - p[1];
    const r2 = (dx * dx + dy * dy) / (2 * (dx * nx + dy * ny));
    const cx = p[0] + nx * r2, cy = p[1] + ny * r2;
    const s0 = Math.atan2(p[1] - cy, p[0] - cx), s1 = Math.atan2(rise - cy, -cx);
    for (let i = 1; i <= n; i++) { const a = s0 + ((s1 - s0) * i) / n; L.push([cx + Math.cos(a) * r2, cy + Math.sin(a) * r2]); }
    L[L.length - 1] = [0, rise];
    return [...L, ...L.slice(0, -1).reverse().map(([x, y]) => [-x, y])];
  }
  if (kind === 'ogee') { // k = rise
    const L = bez([-hw, 0], [-hw, k * 0.75], [-hw * 0.05, k * 0.45], [0, k], n);
    return [...L, ...L.slice(0, -1).reverse().map(([x, y]) => [-x, y])];
  }
  let R;
  if (kind === 'rise') R = Math.max(hw, (hw * hw + k * k) / w);
  else R = hw * (1 + k);
  const cx = -hw + R, apex = Math.acos(clamp(-cx / R, -1, 1));
  const L = [];
  for (let i = 0; i <= n; i++) { const a = PI + ((apex - PI) * i) / n; L.push([cx + Math.cos(a) * R, Math.sin(a) * R]); }
  L[n][0] = 0;
  return [...L, ...L.slice(0, -1).reverse().map(([x, y]) => [-x, y])];
}
export const archRise = (w, kind = 'pointed', k = 1) => {
  const hw = w / 2;
  if (kind === 'round') return hw; if (kind === 'flat') return 0;
  if (kind === 'pointed') { const R = hw * (1 + k), c = R - hw; return Math.sqrt(R * R - c * c); }
  return kind === 'rise' ? Math.max(k, hw) : k;
};
/** Full opening outline from bottom-left up over the head to bottom-right. Total height h. */
export function opening(w, h, kind = 'pointed', k = 1, n = 10) {
  let rise = archRise(w, kind, k);
  let head = archHead(w, kind, k, n);
  if (rise > h) { head = head.map(([x, y]) => [x, (y * h) / rise]); rise = h; }
  const s = h - rise;
  const pts = head.map(([x, y]) => [x, y + s]);
  return s > 1e-4 ? [[-w / 2, 0], ...pts, [w / 2, 0]] : pts;
}
/** Outline matching plan window shapes (same convention the castle uses). */
export function windowOutline(shape, w, h, n = 10) {
  if (shape === 'rose' || shape === 'oculus') return arc2(0, h / 2, w / 2, -PI / 2, -PI / 2 - TAU, Math.max(24, n * 3), h / 2);
  if (shape === 'mullion') return [[-w / 2, 0], [-w / 2, h], [w / 2, h], [w / 2, 0]];
  if (shape === 'round') return opening(w, h, 'round', 0, n);
  if (shape === 'tudor') return opening(w, h, 'tudor', Math.min(w * 0.32, h * 0.55), n);
  const R = w * (shape === 'lancet' ? 1.5 : 1.0), c = R - w / 2;
  const rise = Math.min(Math.sqrt(R * R - c * c), Math.max(w / 2, h * (shape === 'lancet' ? 0.6 : 0.55)));
  return opening(w, h, 'rise', rise, n);
}
/** Offset a clockwise (left->top->right) outline outward by d (negative = inward). */
export function offset2(pts, d, closed = false) {
  const n = pts.length, o = [];
  for (let i = 0; i < n; i++) {
    const a = pts[closed ? (i - 1 + n) % n : Math.max(0, i - 1)], b = pts[i], c = pts[closed ? (i + 1) % n : Math.min(n - 1, i + 1)];
    let t1 = v2.norm(v2.sub(b, a)), t2 = v2.norm(v2.sub(c, b));
    if (!closed && i === 0) t1 = t2; if (!closed && i === n - 1) t2 = t1;
    const n1 = [-t1[1], t1[0]], n2 = [-t2[1], t2[0]];
    let m = v2.norm(v2.add(n1, n2));
    const s = 1 / Math.max(0.4, m[0] * n1[0] + m[1] * n1[1]);
    o.push([b[0] + m[0] * d * s, b[1] + m[1] * d * s]);
  }
  return o;
}
/** Foiled (cusped) ring outline, clockwise. */
export function foil(cx, cy, r, lobes = 4, depth = 0.28, n = 8, rot = 0) {
  const o = [];
  for (let i = 0; i < lobes; i++) for (let j = 0; j < n; j++) {
    const t = j / n, a = rot - ((i + t) / lobes) * TAU;
    const rr = r * (1 - depth + depth * Math.pow(Math.sin(t * PI), 0.55));
    o.push([cx + Math.cos(a) * rr, cy + Math.sin(a) * rr]);
  }
  return o;
}
/** Height of an arch outline at x (outline left->right). */
export function outlineTop(pts, x) {
  let best = -Infinity;
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1];
    if ((x - a[0]) * (x - b[0]) <= 0 && Math.abs(b[0] - a[0]) > 1e-9) best = Math.max(best, a[1] + ((b[1] - a[1]) * (x - a[0])) / (b[0] - a[0]));
  }
  return best;
}

// ---------------------------------------------------------------- moulding profiles
// Profiles for wall mouldings: [outward in plane, out of wall]. Listed so that the visible side is on the left of travel
// when going from the inner edge outward? We orient explicitly in sweep via `face`.
export const PROF = {
  // arch moulding: x from inner edge (0) outward, y = projection from wall
  arch: (s = 1) => [[0, -0.25], [0, 0.02], [0.03, 0.07], [0.08, 0.09], [0.12, 0.07], [0.13, 0.03], [0.17, 0.03], [0.2, 0.1], [0.26, 0.16], [0.32, 0.17], [0.36, 0.14], [0.37, 0.1], [0.42, 0.12], [0.46, 0.2], [0.52, 0.22], [0.56, 0.18], [0.58, 0]].map(([x, y]) => [x * s, y * s]),
  archSimple: (s = 1) => [[0, -0.2], [0, 0.04], [0.05, 0.1], [0.11, 0.08], [0.14, 0.04], [0.2, 0.12], [0.27, 0.14], [0.3, 0]].map(([x, y]) => [x * s, y * s]),
  roll: (s = 1) => [[0, -0.1], [0, 0.03], [0.03, 0.08], [0.08, 0.09], [0.12, 0.05], [0.13, 0]].map(([x, y]) => [x * s, y * s]),
  chamfer: (s = 1) => [[0, -0.1], [0, 0.05], [0.05, 0.1], [0.14, 0.1], [0.16, 0]].map(([x, y]) => [x * s, y * s]),
  // symmetric bar centred on x=0, projecting in +y
  bar: (w = 0.1, d = 0.1) => [[-w / 2, 0], [-w / 2, d * 0.5], [-w * 0.22, d], [w * 0.22, d], [w / 2, d * 0.5], [w / 2, 0]],
  bar2: (w = 0.12, d = 0.2) => [[-w * 0.2, -d / 2], [-w / 2, -d * 0.15], [-w / 2, d * 0.15], [-w * 0.2, d / 2], [w * 0.2, d / 2], [w / 2, d * 0.15], [w / 2, -d * 0.15], [w * 0.2, -d / 2]],
  rib: (w = 0.3, d = 0.35) => [[-w / 2, -0.02], [-w / 2, d * 0.3], [-w * 0.36, d * 0.42], [-w * 0.3, d * 0.62], [-w * 0.34, d * 0.78], [-w * 0.22, d * 0.95], [0, d], [w * 0.22, d * 0.95], [w * 0.34, d * 0.78], [w * 0.3, d * 0.62], [w * 0.36, d * 0.42], [w / 2, d * 0.3], [w / 2, -0.02]],
  rect: (w = 0.1, d = 0.1, c = 0.15) => { const e = Math.min(w, d) * c, x = w / 2, y = d / 2; return [[-x + e, -y], [-x, -y + e], [-x, y - e], [-x + e, y], [x - e, y], [x, y - e], [x, -y + e], [x - e, -y]]; },
  circ: (r = 0.05, n = 8) => Array.from({ length: n }, (_, i) => { const a = (-i / n) * TAU; return [Math.cos(a) * r, Math.sin(a) * r]; }),
  // string course / cornice: x = up along wall, y = projection. bottom -> top
  cornice: (s = 1) => [[0, 0], [0.04, 0.05], [0.1, 0.06], [0.12, 0.12], [0.2, 0.16], [0.26, 0.24], [0.34, 0.25], [0.36, 0.22], [0.42, 0]].map(([x, y]) => [x * s, y * s]),
  string: (s = 1) => [[0, 0], [0.05, 0.08], [0.1, 0.12], [0.14, 0.12], [0.2, 0]].map(([x, y]) => [x * s, y * s]),
  plinth: (s = 1) => [[0, 0.12], [0.25, 0.12], [0.28, 0.08], [0.33, 0.08], [0.4, 0]].map(([x, y]) => [x * s, y * s]),
};

// turned profiles (r, y) normalised: r in units of radius, y 0..1
export const TURN = {
  baluster: [[0.8, 0], [1, 0.03], [1, 0.08], [0.7, 0.12], [0.75, 0.18], [1, 0.32], [0.95, 0.42], [0.6, 0.6], [0.45, 0.75], [0.7, 0.8], [0.5, 0.84], [0.6, 0.92], [0.9, 0.95], [0.9, 1]],
  leg: [[0.5, 0], [0.7, 0.03], [0.55, 0.08], [0.6, 0.3], [0.9, 0.5], [1, 0.62], [0.8, 0.72], [0.55, 0.78], [0.8, 0.82], [0.6, 0.86], [0.9, 0.92], [1, 1]],
  post: [[1, 0], [1, 0.05], [0.7, 0.08], [0.95, 0.15], [0.7, 0.25], [0.6, 0.5], [0.8, 0.53], [0.6, 0.56], [0.55, 0.85], [0.85, 0.9], [0.65, 0.94], [1, 0.97], [1, 1]],
  finial: [[0.8, 0], [1, 0.1], [0.5, 0.2], [0.9, 0.4], [0.85, 0.55], [0.4, 0.7], [0.3, 0.85], [0, 1]],
  column: [[1.5, 0], [1.5, 0.03], [1.3, 0.04], [1.35, 0.06], [1.1, 0.08], [1, 0.1], [0.95, 0.88], [1.1, 0.89], [1, 0.9], [1.1, 0.94], [1.4, 0.97], [1.5, 0.975], [1.5, 1]],
  vase: [[0.5, 0], [0.55, 0.04], [0.9, 0.25], [1, 0.42], [0.85, 0.62], [0.45, 0.8], [0.42, 0.9], [0.6, 1], [0.5, 1], [0.35, 0.9]],
  urn: [[0.6, 0], [0.6, 0.06], [0.3, 0.14], [0.35, 0.25], [0.9, 0.5], [1, 0.7], [0.8, 0.85], [0.9, 0.92], [0.95, 1], [0.8, 1], [0.7, 0.9]],
};

/** Matrix with basis axes and origin. */
export const basis = (X, Y, Z, o) => new Float32Array([X[0], X[1], X[2], 0, Y[0], Y[1], Y[2], 0, Z[0], Z[1], Z[2], 0, o[0], o[1], o[2], 1]);
/** Frame whose +Z faces horizontal direction (nx,nz), +Y up. */
export const wallM = (p, nx, nz) => { const l = Math.hypot(nx, nz) || 1; nx /= l; nz /= l; return basis([nz, 0, -nx], [0, 1, 0], [nx, 0, nz], p); };

// ---------------------------------------------------------------- builder
export class Kit extends MeshBuilder {
  constructor(cap = 4096) {
    super(cap);
    this.R = rng(7);
    this.detail = 1;
    this.uvOff = [0, 0];
    this.grain = false;
    this.tint = [1, 1, 1, 1];
    this.aoK = 1;
    this.mname = '';
    this.anchors = []; // collected attachment points (flames, lights) in output space
  }
  // ---- pen ----
  m(name, r = 1, g, b) {
    this.mname = name;
    const id = MATS.resolve(name);
    this.material(id);
    this.grain = MATS.grain.has(name);
    if (Array.isArray(r)) this.c(r[0], r[1], r[2]); else this.c(r, g ?? r, b ?? r);
    return this;
  }
  c(r, g = r, b = r, a = 1) { if (Array.isArray(r)) { [r, g, b, a = 1] = r; } this.tint[0] = r; this.tint[1] = g; this.tint[2] = b; this.tint[3] = a; return this.color(r, g, b, a); }
  /** hex tint helper (sRGB -> linear) */
  hex(h, k = 1) { const n = parseInt(h.replace('#', ''), 16); const f = (v) => { v /= 255; return (v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)) * k; }; return this.c(f((n >> 16) & 255), f((n >> 8) & 255), f(n & 255)); }
  occ(v) { this._ao = v * this.aoK; return this._packExtra(); }
  sway(v) { this._wind = v; return this._packExtra(); }
  edge(v) { this._wear = v; return this._packExtra(); }
  dirt(v) { this._moss = v; return this._packExtra(); }
  pen() { this._ao = this.aoK; this._wind = 0; this._wear = 0; this._moss = 0; this._u0 = this._u1 = 0; return this._packExtra(); }
  save() { return [this.mat, this._color, this._extra, this._ao, this._wind, this._wear, this._moss, this._u0, this._u1, this.grain, this.mname, this.tint.slice(), this.aoK]; }
  load(s) { [this.mat, this._color, this._extra, this._ao, this._wind, this._wear, this._moss, this._u0, this._u1, this.grain, this.mname, this.tint, this.aoK] = s; return this; }
  /** run fn and restore pen afterwards */
  keep(fn) { const s = this.save(); fn(this); return this.load(s); }

  // ---- transforms ----
  tf(x, y, z, yaw, fn, s = 1) { this.push(m4.compose([x, y, z], yaw, s)); fn(this); return this.pop(); }
  tm(M, fn) { this.push(M); fn(this); return this.pop(); }
  /** world/output-space position of a local point */
  W(x, y = 0, z = 0) { if (Array.isArray(x)) [x, y, z] = x; const m = this._m; return [m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14]]; }
  Wd(x, y, z) { const m = this._m; return v3.norm([m[0] * x + m[4] * y + m[8] * z, m[1] * x + m[5] * y + m[9] * z, m[2] * x + m[6] * y + m[10] * z]); }
  get yaw() { const m = this._m; return Math.atan2(m[8], m[10]); }
  get scl() { const m = this._m; return Math.hypot(m[0], m[1], m[2]); }
  /** record an attachment (flame, light, seat...) in output space */
  mark(kind, x, y, z, o = {}) { const a = { kind, p: this.W(x, y, z), yaw: this.yaw + (o.yaw || 0), s: this.scl, ...o }; a.yaw = this.yaw + (o.yaw || 0); this.anchors.push(a); return a; }
  /** orient local +Y along dir at p */
  along(p, dir, fn, s = 1) {
    const Y = v3.norm(dir); const ref = Math.abs(Y[1]) > 0.95 ? [1, 0, 0] : [0, 1, 0];
    const X = v3.norm(v3.cross(Y, ref)), Z = v3.cross(X, Y);
    return this.tm(basis(v3.scale(X, s), v3.scale(Y, s), v3.scale(Z, s), p), fn);
  }

  // ---- raw ----
  v(x, y, z, nx, ny, nz, u, w) { return this.vertex(x, y, z, nx, ny, nz, u + this.uvOff[0], w + this.uvOff[1]); }
  /** triangle with winding fixed to agree with vertex normals */
  t(a, b, c) {
    const f = this.f32, A = a * 16, B = b * 16, C = c * 16;
    const ux = f[B] - f[A], uy = f[B + 1] - f[A + 1], uz = f[B + 2] - f[A + 2], vx = f[C] - f[A], vy = f[C + 1] - f[A + 1], vz = f[C + 2] - f[A + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    if (nx * nx + ny * ny + nz * nz < 1e-16) return this;
    const d = nx * (f[A + 4] + f[B + 4] + f[C + 4]) + ny * (f[A + 5] + f[B + 5] + f[C + 5]) + nz * (f[A + 6] + f[B + 6] + f[C + 6]);
    if (this.icount + 3 > this.idx.length) { const n = new Uint32Array(this.idx.length * 2); n.set(this.idx); this.idx = n; }
    const I = this.idx; I[this.icount++] = a;
    if (d < 0) { I[this.icount++] = c; I[this.icount++] = b; } else { I[this.icount++] = b; I[this.icount++] = c; }
    return this;
  }
  q(a, b, c, d) { this.t(a, b, c); return this.t(a, c, d); }
  /** flat quad facing roughly toward n (auto winding, auto planar uv) */
  face(p0, p1, p2, p3, n, uvs) {
    let N = v3.cross(v3.sub(p1, p0), v3.sub(p2, p0));
    if (v3.len(N) < 1e-10 && p3) N = v3.cross(v3.sub(p2, p0), v3.sub(p3, p0));
    if (v3.len(N) < 1e-12) return this;
    N = v3.norm(N);
    if (n && v3.dot(N, n) < 0) N = v3.scale(N, -1);
    const pts = p3 ? [p0, p1, p2, p3] : [p0, p1, p2];
    if (!uvs) uvs = this.planarUV(pts, N);
    const a = this.vcount;
    for (let i = 0; i < pts.length; i++) this.v(pts[i][0], pts[i][1], pts[i][2], N[0], N[1], N[2], uvs[i][0], uvs[i][1]);
    return p3 ? this.q(a, a + 1, a + 2, a + 3) : this.t(a, a + 1, a + 2);
  }
  planarUV(pts, N) {
    let T, B;
    if (Math.abs(N[1]) > 0.7) { T = [1, 0, 0]; B = [0, 0, 1]; }
    else { T = v3.norm(v3.cross([0, 1, 0], N)); B = v3.cross(N, T); }
    return pts.map((p) => [v3.dot(p, T), v3.dot(p, B)]);
  }
  /** axis-aligned rectangle helpers */
  rectXY(x0, y0, x1, y1, z, s = 1) { return this.face([x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z], [0, 0, s], [[x0 * s, y0], [x1 * s, y0], [x1 * s, y1], [x0 * s, y1]]); }
  rectXZ(x0, z0, x1, z1, y, s = 1) { return this.face([x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1], [0, s, 0], [[x0, z0], [x1, z0], [x1, z1], [x0, z1]]); }
  rectZY(z0, y0, z1, y1, x, s = 1) { return this.face([x, y0, z0], [x, y0, z1], [x, y1, z1], [x, y1, z0], [s, 0, 0], [[-z0 * s, y0], [-z1 * s, y0], [-z1 * s, y1], [-z0 * s, y1]]); }
  /** subdivided rectangle in XY (for vertex ao gradients). fn(x,y) may set pen */
  gridXY(x0, y0, x1, y1, z, nu, nv, fn, s = 1) {
    const a = this.vcount;
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const x = lerp(x0, x1, i / nu), y = lerp(y0, y1, j / nv); if (fn) fn(x, y, i / nu, j / nv); this.v(x, y, z, 0, 0, s, x * s, y); }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const k = a + j * (nu + 1) + i; this.q(k, k + 1, k + nu + 2, k + nu + 1); }
    return this;
  }
  gridXZ(x0, z0, x1, z1, y, nu, nv, fn, s = 1) {
    const a = this.vcount;
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const x = lerp(x0, x1, i / nu), z = lerp(z0, z1, j / nv); if (fn) fn(x, z, i / nu, j / nv); this.v(x, y, z, 0, s, 0, x, z); }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const k = a + j * (nu + 1) + i; this.q(k, k + 1, k + nu + 2, k + nu + 1); }
    return this;
  }

  /** Plain box (cheap). skip faces as in MeshBuilder. */
  bx(cx, cy, cz, sx, sy, sz, skip = '') {
    const x0 = cx - sx / 2, x1 = cx + sx / 2, y0 = cy - sy / 2, y1 = cy + sy / 2, z0 = cz - sz / 2, z1 = cz + sz / 2;
    const F = (k, p, n, ua, va, su, sv) => {
      if (skip.includes(k)) return;
      const sw = this.grain && su > sv;
      this.face(p[0], p[1], p[2], p[3], n, p.map((q) => (sw ? [q[va], q[ua]] : [q[ua], q[va]])));
    };
    F('Z', [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], [0, 0, 1], 0, 1, sx, sy);
    F('z', [[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]], [0, 0, -1], 0, 1, sx, sy);
    F('X', [[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]], [1, 0, 0], 2, 1, sz, sy);
    F('x', [[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]], [-1, 0, 0], 2, 1, sz, sy);
    F('Y', [[x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]], [0, 1, 0], 0, 2, sx, sz);
    F('y', [[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]], [0, -1, 0], 0, 2, sx, sz);
    return this;
  }
  /** box with base at y */
  blk(cx, y, cz, sx, sy, sz, r) { return r === 0 ? this.bx(cx, y + sy / 2, cz, sx, sy, sz, 'y') : this.rb(cx, y + sy / 2, cz, sx, sy, sz, r, 1, 'y'); }

  /**
   * Bevelled / rounded box centred at c. r = bevel radius, seg = bevel segments (1 = soft chamfer).
   * o: { skip, bulge, sub } or skip string.
   */
  rb(cx, cy, cz, sx, sy, sz, r, seg = 1, o) {
    const mn = Math.min(sx, sy, sz);
    if (r === undefined) r = Math.min(0.02, mn * 0.18);
    r = Math.min(r, mn * 0.5);
    const opt = typeof o === 'string' ? { skip: o } : o || {};
    const skip = opt.skip || '';
    if (r <= 1e-5 || this.detail < 0.5) return this.bx(cx, cy, cz, sx, sy, sz, skip);
    const h = [sx / 2, sy / 2, sz / 2], c = [cx, cy, cz];
    const bulge = opt.bulge || 0, sub = opt.sub || (bulge ? 3 : 1);
    const wear0 = this._wear, wearE = opt.wear ?? 0.6;
    // samples along an axis: list of [pos, ncomp]
    const axis = (H) => {
      const s = [];
      for (let i = seg; i >= 0; i--) { const a = (i / seg) * (PI / 4); const t = Math.tan(a); s.push([-(H - r) - r * t, -1, t]); }
      if (H - r > 1e-5) for (let i = 1; i < sub; i++) s.push([lerp(-(H - r), H - r, i / sub), 0, 0]);
      for (let i = 0; i <= seg; i++) { if (i === 0 && H - r <= 1e-5) continue; const a = (i / seg) * (PI / 4); const t = Math.tan(a); s.push([(H - r) + r * t, 1, t]); }
      return s;
    };
    const ax = [axis(h[0]), axis(h[1]), axis(h[2])];
    const names = ['xX', 'yY', 'zZ'];
    const P = [0, 0, 0], N = [0, 0, 0], D = [0, 0, 0];
    const long = sx >= sy && sx >= sz ? 0 : sy >= sz ? 1 : 2;
    for (let f = 0; f < 3; f++) for (const sg of [-1, 1]) {
      if (skip.includes(names[f][sg > 0 ? 1 : 0])) continue;
      let ua = (f + 1) % 3, va = (f + 2) % 3;
      if (f !== 1) { ua = f === 0 ? 2 : 0; va = 1; } else { ua = 0; va = 2; }
      if (this.grain && (ua === long || (va !== long && h[ua] > h[va]))) [ua, va] = [va, ua];
      const A = ax[ua], B = ax[va], base = this.vcount;
      for (let j = 0; j < B.length; j++) for (let i = 0; i < A.length; i++) {
        const a = A[i], b = B[j];
        D[f] = 1 * sg; D[ua] = a[1] * a[2]; D[va] = b[1] * b[2];
        const l = Math.hypot(D[0], D[1], D[2]);
        N[0] = D[0] / l; N[1] = D[1] / l; N[2] = D[2] / l;
        P[f] = sg * (h[f] - r); P[ua] = a[1] * (h[ua] - r) || (a[1] ? 0 : a[0]); P[va] = b[1] * (h[va] - r) || (b[1] ? 0 : b[0]);
        if (!a[1]) P[ua] = a[0]; if (!b[1]) P[va] = b[0];
        let px = P[0] + N[0] * r, py = P[1] + N[1] * r, pz = P[2] + N[2] * r;
        if (bulge) {
          const fu = 1 - (a[0] / h[ua]) ** 2, fv = 1 - (b[0] / h[va]) ** 2, k = bulge * fu * fv * (Array.isArray(opt.bk) ? opt.bk[f] : 1);
          if (f === 0) px += sg * k; else if (f === 1) py += sg * k; else pz += sg * k;
          const gu = (-2 * a[0] / (h[ua] * h[ua])) * fv * bulge, gv = (-2 * b[0] / (h[va] * h[va])) * fu * bulge;
          N[ua] -= gu; N[va] -= gv; const l2 = Math.hypot(N[0], N[1], N[2]); N[0] /= l2; N[1] /= l2; N[2] /= l2;
        }
        const e = Math.max(a[2], b[2]);
        this._wear = Math.max(wear0, e * wearE); this._packExtra();
        this.v(c[0] + px, c[1] + py, c[2] + pz, N[0], N[1], N[2], a[0] * (sg < 0 && f !== 1 ? -1 : 1) + c[ua], b[0] + c[va]);
      }
      const W = A.length;
      for (let j = 0; j < B.length - 1; j++) for (let i = 0; i < W - 1; i++) { const k = base + j * W + i; this.q(k, k + 1, k + W + 1, k + W); }
    }
    this._wear = wear0; this._packExtra();
    return this;
  }
  /** Soft cushion. */
  soft(cx, cy, cz, sx, sy, sz, r, bulge = 0.03, o = {}) {
    r ??= Math.min(sx, sy, sz) * 0.45;
    return this.rb(cx, cy, cz, sx, sy, sz, r, o.seg ?? (this.detail > 0.8 ? 2 : 1), { bulge, sub: o.sub ?? (this.detail > 0.8 ? 4 : 2), wear: o.wear ?? 0.3, bk: o.bk, skip: o.skip });
  }
  /** Pillow: puffy superellipsoid with pinched seam. Lies in XZ (thickness along Y). */
  pillow(cx, cy, cz, sx, sy, sz, o = {}) {
    const n = o.n || (this.detail > 0.8 ? 8 : 5), pinch = o.pinch ?? 0.12, seed = o.seed ?? this.R() * 10;
    for (const s of [1, -1]) {
      this.surf(n, n, (u, v) => {
        const a = u * 2 - 1, b = v * 2 - 1;
        const k = Math.pow(Math.max(0, (1 - a * a) * (1 - b * b)), 0.55);
        const wr = 1 + 0.08 * Math.sin(a * 9 + seed) * Math.sin(b * 7 + seed * 2) * (1 - k);
        const ex = 1 - pinch * (1 - b * b), ez = 1 - pinch * (1 - a * a);
        return [cx + a * sx * 0.5 * ex, cy + s * sy * 0.5 * k * wr, cz + b * sz * 0.5 * ez];
      }, { face: [0, s, 0], uv: [sx, sz], pen: (u, v) => this.occ(0.75 + 0.25 * Math.sin(u * PI) * Math.sin(v * PI)) });
    }
    return this;
  }

  /**
   * Parametric surface. fn(u,v) -> [x,y,z]. o: { face:[x,y,z] | fn(p)->n (orientation hint), flip, uv:[su,sv] | fn, wrap, pen(u,v,p), skip, uvRaw }
   */
  surf(nu, nv, fn, o = {}) {
    const W = nu + 1, P = new Float32Array(W * (nv + 1) * 3);
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const p = fn(i / nu, j / nv, i, j); const k = (j * W + i) * 3; P[k] = p[0]; P[k + 1] = p[1]; P[k + 2] = p[2]; }
    const N = new Float32Array(P.length);
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      let il = i - 1, ir = i + 1;
      if (o.wrap) { if (il < 0) il = nu - 1; if (ir > nu) ir = 1; } else { il = Math.max(0, il); ir = Math.min(nu, ir); }
      let jd = Math.max(0, j - 1), ju = Math.min(nv, j + 1);
      let a = (j * W + il) * 3, b = (j * W + ir) * 3, c = (jd * W + i) * 3, d = (ju * W + i) * 3;
      let ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2];
      if (ux * ux + uy * uy + uz * uz < 1e-14) { const jj = j < nv ? j + 1 : j - 1; a = (jj * W + il) * 3; b = (jj * W + ir) * 3; ux = P[b] - P[a]; uy = P[b + 1] - P[a + 1]; uz = P[b + 2] - P[a + 2]; }
      const vx = P[d] - P[c], vy = P[d + 1] - P[c + 1], vz = P[d + 2] - P[c + 2];
      let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1;
      const k = (j * W + i) * 3; N[k] = nx / l; N[k + 1] = ny / l; N[k + 2] = nz / l;
    }
    let sg = o.flip ? -1 : 1;
    if (o.face) {
      let acc = 0;
      for (let s = 0; s < 5; s++) {
        const i = Math.round(((s * 0.37 + 0.5) % 1) * nu), j = Math.round(((s * 0.61 + 0.5) % 1) * nv), k = (j * W + i) * 3;
        const h = typeof o.face === 'function' ? o.face([P[k], P[k + 1], P[k + 2]]) : o.face;
        acc += N[k] * h[0] + N[k + 1] * h[1] + N[k + 2] * h[2];
      }
      sg = acc < 0 ? -1 : 1;
    }
    const base = this.vcount, uvf = typeof o.uv === 'function' ? o.uv : null, su = o.uv?.[0] ?? 1, sv = o.uv?.[1] ?? 1;
    const saved = o.pen ? this.save() : null;
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const k = (j * W + i) * 3, u = i / nu, v = j / nv;
      if (o.pen) o.pen(u, v, [P[k], P[k + 1], P[k + 2]]);
      let tu = u * su, tv = v * sv;
      if (uvf) [tu, tv] = uvf(u, v, [P[k], P[k + 1], P[k + 2]]);
      if (o.raw) this.vertex(P[k], P[k + 1], P[k + 2], N[k] * sg, N[k + 1] * sg, N[k + 2] * sg, tu, tv);
      else this.v(P[k], P[k + 1], P[k + 2], N[k] * sg, N[k + 1] * sg, N[k + 2] * sg, tu, tv);
    }
    if (saved) this.load(saved);
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      if (o.skip && o.skip(i, j)) continue;
      const a = base + j * W + i;
      if (sg > 0) this.quadIdx(a, a + 1, a + W + 1, a + W); else this.quadIdx(a, a + W, a + W + 1, a + 1);
    }
    return this;
  }

  /**
   * Lathe around Y at (x,y,z). prof [[r,y],...] bottom->top gives outward faces.
   * o: { seg, arc, phase, mod(a,t,i)->radius multiplier, smooth, crease, inward, pen(i,t,a), sx, sz, cap }
   */
  lathe2(x, y, z, prof, o = {}) {
    const seg = Math.max(3, Math.round((o.seg || 16) * (o.fixed ? 1 : Math.max(0.5, this.detail))));
    const arc = o.arc ?? TAU, ph = o.phase || 0, n = prof.length, sgn = o.inward ? -1 : 1;
    const crease = Math.cos(((o.crease ?? 50) * PI) / 180);
    const sx = o.sx || 1, sz = o.sz || 1;
    const sn = [], acc = [0]; let maxR = 0.001;
    for (let i = 0; i < n; i++) maxR = Math.max(maxR, prof[i][0]);
    for (let i = 0; i < n - 1; i++) { const dr = prof[i + 1][0] - prof[i][0], dy = prof[i + 1][1] - prof[i][1], l = Math.hypot(dr, dy) || 1e-6; sn.push([dy / l, -dr / l]); acc.push(acc[i] + l); }
    const vn = (i, s) => { const a = sn[s], b = sn[s === i ? i - 1 : i]; if (!b || o.flat || a[0] * b[0] + a[1] * b[1] < crease) return a; return v2.norm([a[0] + b[0], a[1] + b[1]]); };
    const saved = o.pen ? this.save() : null;
    const cs = [], ss = [];
    for (let s = 0; s <= seg; s++) { const a = ph + (arc * s) / seg; cs.push(Math.cos(a)); ss.push(Math.sin(a)); }
    const ring = (i, nn) => {
      const base = this.vcount, [r, py] = prof[i];
      for (let s = 0; s <= seg; s++) {
        const a = ph + (arc * s) / seg;
        const k = o.mod ? o.mod(a, i / (n - 1), i, r) : 1;
        if (o.pen) o.pen(i, i / (n - 1), a, k);
        let nx = cs[s] * nn[0] / sx, nz = ss[s] * nn[0] / sz, ny = nn[1];
        if (o.flat) { nx = cs[s] * nn[0]; }
        const l = Math.hypot(nx, ny, nz) || 1;
        this.v(x + cs[s] * r * k * sx, y + py, z + ss[s] * r * k * sz, (nx / l) * sgn, (ny / l) * sgn, (nz / l) * sgn, (s / seg) * arc * maxR, acc[i]);
      }
      return base;
    };
    if (o.flat) {
      for (let i = 0; i < n - 1; i++) for (let s = 0; s < seg; s++) {
        const [r0, y0] = prof[i], [r1, y1] = prof[i + 1];
        const am = ph + (arc * (s + 0.5)) / seg;
        if (o.pen) o.pen(i, i / (n - 1), am, 1);
        const P = (r, yy, q) => [x + cs[q] * r * sx, y + yy, z + ss[q] * r * sz];
        const nn = [Math.cos(am) * sn[i][0] * sgn, sn[i][1] * sgn, Math.sin(am) * sn[i][0] * sgn];
        const w = (arc / seg) * maxR;
        this.face(P(r0, y0, s), P(r0, y0, s + 1), P(r1, y1, s + 1), P(r1, y1, s), nn, [[s * w, acc[i]], [s * w + w, acc[i]], [s * w + w, acc[i + 1]], [s * w, acc[i + 1]]]);
      }
    } else {
      let prev = -1;
      for (let i = 0; i < n - 1; i++) {
        const smoothPrev = i > 0 && sn[i][0] * sn[i - 1][0] + sn[i][1] * sn[i - 1][1] >= crease;
        const A = smoothPrev && prev >= 0 ? prev : ring(i, vn(i, i));
        const B = ring(i + 1, vn(i + 1, i));
        for (let s = 0; s < seg; s++) {
          const a = A + s, b = B + s;
          // cs/ss: angle increases from +x to +z (clockwise seen from above)
          if (sgn > 0) { if (prof[i][0] > 1e-6) this.tri(a, b, a + 1); if (prof[i + 1][0] > 1e-6) this.tri(a + 1, b, b + 1); }
          else { if (prof[i][0] > 1e-6) this.tri(a, a + 1, b); if (prof[i + 1][0] > 1e-6) this.tri(a + 1, b + 1, b); }
        }
        prev = B;
      }
    }
    if (saved) this.load(saved);
    return this;
  }
  /** turned part from a normalised profile */
  turn(x, y, z, r, h, prof = TURN.baluster, seg = 10, o = {}) { return this.lathe2(x, y, z, prof.map(([a, b]) => [a * r, b * h]), { seg, crease: 70, ...o }); }
  cyl(x, y, z, r0, r1, h, seg = 12, caps = 1) {
    const p = []; if (caps & 2) p.push([0, 0]); p.push([r0, 0], [r1, h]); if (caps & 1 && r1 > 0) p.push([0, h]);
    return this.lathe2(x, y, z, p, { seg, crease: 30 });
  }
  /** cylinder with rounded rims */
  rcyl(x, y, z, r, h, e = r * 0.1, seg = 16, bottom = false) {
    const p = bottom ? [[0, 0], [r - e, 0], [r - e * 0.3, e * 0.3], [r, e]] : [[r, 0]];
    p.push([r, h - e], [r - e * 0.3, h - e * 0.3], [r - e, h], [0, h]);
    return this.lathe2(x, y, z, p, { seg, crease: 60 });
  }
  ball(x, y, z, r, sy = 1, seg = 12, o = {}) {
    const rings = o.rings || Math.max(4, Math.round(seg * 0.6)), p = [];
    for (let i = 0; i <= rings; i++) { const a = -PI / 2 + (PI * i) / rings; p.push([i === 0 || i === rings ? 0 : Math.cos(a) * r, Math.sin(a) * r * sy]); }
    return this.lathe2(x, y, z, p, { seg, crease: 89, ...o });
  }
  /** ellipsoid */
  ell(x, y, z, rx, ry, rz, seg = 12, o = {}) { return this.ball(x, y, z, rx, ry / rx, seg, { sz: rz / rx, ...o }); }
  /** organic lumpy blob */
  blob(x, y, z, rx, ry, rz, amp = 0.15, seed = 1, seg = 12) {
    const rings = Math.max(5, seg >> 1), from = this.vcount, ifrom = this.icount;
    this.surf(seg, rings, (u, v) => {
      const a = u * TAU, b = -PI / 2 + v * PI, cb = Math.cos(b);
      const dx = Math.cos(a) * cb, dy = Math.sin(b), dz = Math.sin(a) * cb;
      const k = 1 + amp * (noise2(dx * 1.7 + seed * 3.1, dy * 1.7 + dz * 1.3, 5) + 0.5 * noise2(dz * 3.3 + seed, dx * 3.1 + dy * 2, 9));
      return [x + dx * rx * k, y + dy * ry * k, z + dz * rz * k];
    }, { wrap: true, face: (p) => [p[0] - x, p[1] - y, p[2] - z], uv: [rx * 6, ry * 3] });
    void from; void ifrom;
    return this;
  }
  torus(x, y, z, R, r, seg = 20, n = 6, o = {}) {
    const p = []; for (let i = 0; i <= n; i++) { const a = -PI / 2 + (i / n) * TAU; p.push([R + Math.cos(a) * r, Math.sin(a) * r * (o.sy || 1)]); }
    return this.lathe2(x, y, z, p, { seg, crease: 89, ...o });
  }
  /** disc in XZ */
  disc(x, y, z, r, seg = 20, s = 1, r0 = 0) {
    const a = this.vcount;
    for (let i = 0; i <= seg; i++) { const t = (i / seg) * TAU, c = Math.cos(t), d = Math.sin(t); this.v(x + c * r, y, z + d * r, 0, s, 0, c * r, d * r); this.v(x + c * r0, y, z + d * r0, 0, s, 0, c * r0, d * r0); }
    for (let i = 0; i < seg; i++) this.q(a + i * 2, a + i * 2 + 2, a + i * 2 + 3, a + i * 2 + 1);
    return this;
  }

  /**
   * Sweep a 2D profile along a 3D path.
   * Profile x maps to side axis S, profile y to axis N. N is `ref` projected perpendicular to the tangent (default up).
   * S = cross(T, N). o: { ref, refFn(i,p,T), closed (profile), loop (path), scale: num|fn(t)->num|[sx,sy], caps, crease, pen(t,i), out: [x,y] inside point of profile }
   */
  sweep(prof, path, o = {}) {
    const n = path.length; if (n < 2) return this;
    let pr = prof; if (o.closed) pr = [...prof, prof[0]];
    const m = pr.length;
    // orientation: determine inside point
    let cx = 0, cy = 0; for (const p of prof) { cx += p[0]; cy += p[1]; } cx /= prof.length; cy /= prof.length;
    if (o.inside) [cx, cy] = o.inside;
    const sn = [], pacc = [0]; let vote = 0;
    for (let i = 0; i < m - 1; i++) {
      const dx = pr[i + 1][0] - pr[i][0], dy = pr[i + 1][1] - pr[i][1], l = Math.hypot(dx, dy) || 1e-9;
      const nn = [-dy / l, dx / l]; sn.push(nn); pacc.push(pacc[i] + l);
      vote += (nn[0] * ((pr[i][0] + pr[i + 1][0]) / 2 - cx) + nn[1] * ((pr[i][1] + pr[i + 1][1]) / 2 - cy)) * l;
    }
    if (vote < 0) for (const s of sn) { s[0] = -s[0]; s[1] = -s[1]; }
    const crease = Math.cos(((o.crease ?? 40) * PI) / 180);
    // columns: list of [pi, normal]
    const cols = [], strips = [];
    const sm = (a, b) => a && b && a[0] * b[0] + a[1] * b[1] > crease;
    for (let i = 0; i < m - 1; i++) {
      const pv = i > 0 ? sn[i - 1] : o.closed ? sn[m - 2] : null, nx = i < m - 2 ? sn[i + 1] : o.closed ? sn[0] : null;
      let c0;
      if (i > 0 && sm(pv, sn[i])) c0 = cols.length - 1;
      else { c0 = cols.length; cols.push([i, sm(pv, sn[i]) ? v2.norm(v2.add(pv, sn[i])) : sn[i]]); }
      cols.push([i + 1, sm(nx, sn[i]) ? v2.norm(v2.add(nx, sn[i])) : sn[i]]);
      strips.push([c0, cols.length - 1]);
    }
    const acc = [0]; for (let i = 1; i < n; i++) acc.push(acc[i - 1] + v3.dist(path[i], path[i - 1]));
    const total = acc[n - 1] || 1;
    const saved = o.pen ? this.save() : null;
    const base = this.vcount, C = cols.length;
    let prevN = null; const frames = [];
    for (let i = 0; i < n; i++) {
      const a = path[o.loop && i === 0 ? n - 2 : Math.max(0, i - 1)], b = path[o.loop && i === n - 1 ? 1 : Math.min(n - 1, i + 1)];
      let T = v3.norm(v3.sub(b, a));
      let N;
      if (o.refFn) N = o.refFn(i, path[i], T);
      else if (o.ref) N = o.ref;
      else N = prevN || (Math.abs(T[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0]);
      N = v3.mad(N, T, -v3.dot(N, T));
      if (v3.len(N) < 1e-5) N = v3.cross(T, [1, 0, 0]);
      N = v3.norm(N); prevN = N;
      const S = v3.cross(T, N);
      // mitre
      let mit = 1;
      if (o.mitre !== false && i > 0 && i < n - 1) { const t1 = v3.norm(v3.sub(path[i], path[i - 1])); mit = 1 / Math.max(0.5, v3.dot(t1, T)); }
      const t = acc[i] / total;
      let sc = typeof o.scale === 'function' ? o.scale(t, i) : o.scale ?? 1;
      const kx = Array.isArray(sc) ? sc[0] : sc, ky = Array.isArray(sc) ? sc[1] : sc;
      if (o.pen) o.pen(t, i, path[i]);
      const P = path[i];
      if (o.caps) frames.push([P, S, N, T, kx, ky]);
      for (let c = 0; c < C; c++) {
        const [pi, nn] = cols[c], px = pr[pi][0] * kx * mit, py = pr[pi][1] * ky * (o.mitreN ? mit : 1);
        if (o.colPen) o.colPen(pi, pr[pi], t);
        this.v(P[0] + S[0] * px + N[0] * py, P[1] + S[1] * px + N[1] * py, P[2] + S[2] * px + N[2] * py,
          S[0] * nn[0] + N[0] * nn[1], S[1] * nn[0] + N[1] * nn[1], S[2] * nn[0] + N[2] * nn[1], pacc[pi] * kx, acc[i]);
      }
    }
    for (let i = 0; i < n - 1; i++) for (const [c0, c1] of strips) { const a = base + i * C; this.q(a + c0, a + c1, a + C + c1, a + C + c0); }
    if (o.caps) {
      const tris = triangulate(prof);
      for (const [fi, s] of [[0, -1], [n - 1, 1]]) {
        if (o.caps === 'end' && s < 0 || o.caps === 'start' && s > 0) continue;
        if (o.pen) o.pen(fi / (n - 1), fi, path[fi]);
        const [P, S, N, T, kx, ky] = frames[fi], b0 = this.vcount;
        for (const [px, py] of prof) this.v(P[0] + S[0] * px * kx + N[0] * py * ky, P[1] + S[1] * px * kx + N[1] * py * ky, P[2] + S[2] * px * kx + N[2] * py * ky, T[0] * s, T[1] * s, T[2] * s, px, py);
        for (let k = 0; k < tris.length; k += 3) this.t(b0 + tris[k], b0 + tris[k + 1], b0 + tris[k + 2]);
      }
    }
    if (saved) this.load(saved);
    return this;
  }
  /** round tube */
  pipe(path, r, seg = 6, o = {}) {
    const sc = typeof r === 'function' ? r : 1, R = typeof r === 'function' ? 1 : r;
    return this.sweep(PROF.circ(R, this.detail < 0.7 ? Math.max(3, seg - 2) : seg), path, { closed: true, crease: 100, scale: sc, ...o });
  }
  /** straight rod between points */
  rod(a, b, r, seg = 6, r1 = r) { return this.pipe([a, b], r1 === r ? r : (t) => lerp(r, r1, t), seg, { caps: true }); }
  /** bevelled beam between points */
  bar(a, b, w, h = w, o = {}) { return this.sweep(PROF.rect(w, h, o.c ?? 0.18), [a, b], { closed: true, caps: true, crease: 60, ...o }); }

  /**
   * Moulding around a 2D outline in the local XY plane (outline clockwise: left bottom -> top -> right bottom).
   * prof x = outward from the opening, prof y = +Z.
   */
  mould(outline, prof, z = 0, o = {}) {
    const path = outline.map(([x, y]) => [x + (o.x || 0), y + (o.y || 0), z]);
    if (o.loop) path.push(path[0]);
    // T up on the left side, N=+Z => S = T x N = +X (inward). Negate x so +x goes outward.
    const pr = prof.map(([x, y]) => [-x, y]);
    return this.sweep(pr, path, { ref: [0, 0, 1], inside: o.inside ? [-o.inside[0], o.inside[1]] : undefined, ...o, ...(o.inside ? { inside: [-o.inside[0], o.inside[1]] } : {}) });
  }
  /** arch moulding with a sensible inside point */
  archMould(outline, prof, z = 0, o = {}) {
    let mx = 0; for (const p of prof) mx = Math.max(mx, p[0]);
    return this.mould(outline, prof, z, { inside: [mx * 0.6, -0.3], ...o });
  }
  /** symmetric tracery bar along a 2D path */
  tbar(path, w = 0.1, d = 0.1, z = 0, o = {}) { return this.mould(path, PROF.bar(w, d), z, { inside: [0, d * 0.3], ...o }); }
  /** horizontal moulding along local X at height y on the wall z=0; prof x = up, y = out */
  course(x0, x1, y, prof, z = 0, o = {}) {
    // T=+X, N=+Z => S = T x N = +Y
    let my = 0; for (const p of prof) my = Math.max(my, p[0]);
    return this.sweep(prof, [[x0, y, z], [x1, y, z]], { ref: [0, 0, 1], inside: [my * 0.5, -0.2], ...o });
  }
  /** moulding following a 3D horizontal path; prof x = up, y = to the left of travel? side = +1/-1 */
  courseAlong(path, prof, o = {}) {
    // N = up, S = T x up (right of travel). Map prof (up, out) -> (out*side, up)
    const side = o.side ?? 1; let my = 0; for (const p of prof) my = Math.max(my, p[0]);
    return this.sweep(prof.map(([u, out]) => [out * side, u]), path, { ref: [0, 1, 0], inside: [-0.2 * side, my * 0.5], ...o });
  }

  /** Fill a 2D polygon in local XY at z, facing s (+1/-1). */
  poly(pts, z = 0, s = 1, uvf) {
    const tris = triangulate(pts), a = this.vcount;
    for (const p of pts) { const uv = uvf ? uvf(p) : [p[0] * s, p[1]]; this.v(p[0], p[1], z, 0, 0, s, uv[0], uv[1]); }
    for (let i = 0; i < tris.length; i += 3) this.t(a + tris[i], a + tris[i + 1], a + tris[i + 2]);
    return this;
  }
  /** Extrude a 2D polygon (local XY) from z0 to z1 with optional bevel on the front. */
  slab(pts, z0, z1, o = {}) {
    let area = 0; for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; area += a[0] * b[1] - b[0] * a[1]; }
    const P = area > 0 ? pts.slice().reverse() : pts; // clockwise
    const bev = o.bevel || 0, n = P.length;
    const F = bev ? offset2(P, -bev, true) : P;
    const zf = z1 - bev;
    let u = 0;
    const smooth = o.smooth;
    for (let i = 0; i < n; i++) {
      const a = P[i], b = P[(i + 1) % n], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < 1e-7) continue;
      const nn = [-(b[1] - a[1]) / l, (b[0] - a[0]) / l, 0];
      if (o.skipEdge && o.skipEdge(a, b)) { u += l; continue; }
      if (smooth) {
        const pa = P[(i - 1 + n) % n], nb = P[(i + 2) % n];
        const t1 = v2.norm(v2.sub(b, pa)), t2 = v2.norm(v2.sub(nb, a));
        const k = this.vcount;
        this.v(a[0], a[1], z0, -t1[1], t1[0], 0, u, z0); this.v(b[0], b[1], z0, -t2[1], t2[0], 0, u + l, z0);
        this.v(b[0], b[1], zf, -t2[1], t2[0], 0, u + l, zf); this.v(a[0], a[1], zf, -t1[1], t1[0], 0, u, zf);
        this.q(k, k + 1, k + 2, k + 3);
      } else this.face([a[0], a[1], z0], [b[0], b[1], z0], [b[0], b[1], zf], [a[0], a[1], zf], nn, [[u, z0], [u + l, z0], [u + l, zf], [u, zf]]);
      if (bev) { const c = F[(i + 1) % n], d = F[i]; const w0 = this._wear; this.edge(0.7); this.face([a[0], a[1], zf], [b[0], b[1], zf], [c[0], c[1], z1], [d[0], d[1], z1], [nn[0], nn[1], 1]); this.edge(w0); }
      u += l;
    }
    if (o.front !== false) this.poly(F, z1, 1, o.uvf);
    if (o.back) this.poly(P, z0, -1);
    return this;
  }
  /** Extrude a plan polygon [[x,z],...] vertically. */
  prism(pts, y0, y1, o = {}) {
    // local XY -> XZ: rotate so that +Z -> +Y
    return this.tm(basis([1, 0, 0], [0, 0, -1], [0, 1, 0], [0, 0, 0]), () => this.slab(pts.map(([x, z]) => [x, -z]), y0, y1, o));
  }
  /** flat polygon in XZ */
  polyXZ(pts, y, s = 1) {
    const tris = triangulate(pts), a = this.vcount;
    for (const p of pts) this.v(p[0], y, p[1], 0, s, 0, p[0], p[1]);
    for (let i = 0; i < tris.length; i += 3) this.t(a + tris[i], a + tris[i + 1], a + tris[i + 2]);
    return this;
  }

  /**
   * Wall surface in local XY (facing +Z) spanning x0..x1, y0..y1 with convex holes.
   * holes: [{ pts: [[x,y],...] closed convex polygon }]. o.pen(x,y), o.step (max cell size for subdivision), o.map(x,y)->[x,y,z]
   */
  wall(x0, y0, x1, y1, holes = [], o = {}) {
    const z = o.z || 0;
    const H = holes.map((h) => {
      const pts = h.pts || h; let a = Infinity, b = -Infinity, c = Infinity, d = -Infinity;
      for (const p of pts) { a = Math.min(a, p[0]); b = Math.max(b, p[0]); c = Math.min(c, p[1]); d = Math.max(d, p[1]); }
      return { pts, a, b, c, d };
    }).filter((h) => h.b > x0 && h.a < x1 && h.d > y0 && h.c < y1);
    const span = (h, x) => {
      let lo = Infinity, hi = -Infinity; const P = h.pts;
      for (let i = 0; i < P.length; i++) {
        const p = P[i], q = P[(i + 1) % P.length];
        if ((x - p[0]) * (x - q[0]) > 0) continue;
        if (Math.abs(q[0] - p[0]) < 1e-9) { lo = Math.min(lo, p[1], q[1]); hi = Math.max(hi, p[1], q[1]); continue; }
        const y = p[1] + ((q[1] - p[1]) * (x - p[0])) / (q[0] - p[0]); lo = Math.min(lo, y); hi = Math.max(hi, y);
      }
      return [lo, hi];
    };
    let xs = [x0, x1];
    for (const h of H) for (const p of h.pts) if (p[0] > x0 && p[0] < x1) xs.push(p[0]);
    const step = o.step || 0;
    if (step) for (let x = x0 + step; x < x1 - step * 0.3; x += step) xs.push(x);
    xs.sort((a, b) => a - b); xs = xs.filter((x, i) => i === 0 || x - xs[i - 1] > 1e-4);
    const saved = o.pen ? this.save() : null;
    const V = (x, y) => {
      if (o.pen) o.pen(x, y);
      if (o.map) { const r = o.map(x, y); return this.v(r[0], r[1], r[2], r[3], r[4], r[5], x, y); }
      return this.v(x, y, z, 0, 0, 1, x, y);
    };
    const vstep = o.vstep || step;
    const cell = (xa, xb, la, ha, lb, hb) => {
      if (ha - la < 1e-5 && hb - lb < 1e-5) return;
      const n = vstep ? Math.max(1, Math.ceil(Math.max(ha - la, hb - lb) / vstep)) : 1;
      let pa = V(xa, la), pb = V(xb, lb);
      for (let i = 1; i <= n; i++) { const qa = V(xa, lerp(la, ha, i / n)), qb = V(xb, lerp(lb, hb, i / n)); this.q(pa, pb, qb, qa); pa = qa; pb = qb; }
    };
    for (let i = 0; i < xs.length - 1; i++) {
      const xa = xs[i], xb = xs[i + 1], xm = (xa + xb) / 2, e = Math.min(1e-5, (xb - xa) * 0.01);
      const cut = [];
      for (const h of H) if (xm > h.a && xm < h.b) {
        // evaluate just inside to avoid picking vertical edges
        const A = span({ pts: h.pts }, xa + e), B = span(h, xb - e);
        const fix = (x, s) => { // recompute ignoring vertical edges
          let lo = Infinity, hi = -Infinity; const P = h.pts;
          for (let k = 0; k < P.length; k++) { const p = P[k], q = P[(k + 1) % P.length]; if (Math.abs(q[0] - p[0]) < 1e-9) continue; if (xm < Math.min(p[0], q[0]) || xm > Math.max(p[0], q[0])) continue; const y = p[1] + ((q[1] - p[1]) * (x - p[0])) / (q[0] - p[0]); lo = Math.min(lo, y); hi = Math.max(hi, y); }
          return lo === Infinity ? s : [lo, hi];
        };
        cut.push([fix(xa, A), fix(xb, B)]);
      }
      cut.sort((p, q) => p[0][0] - q[0][0]);
      let ca = y0, cb = y0;
      for (const [A, B] of cut) {
        const ta = clamp(A[0], y0, y1), tb = clamp(B[0], y0, y1);
        if (ta > ca || tb > cb) cell(xa, xb, ca, Math.max(ca, ta), cb, Math.max(cb, tb));
        ca = Math.max(ca, clamp(A[1], y0, y1)); cb = Math.max(cb, clamp(B[1], y0, y1));
      }
      if (ca < y1 || cb < y1) cell(xa, xb, ca, y1, cb, y1);
    }
    if (saved) this.load(saved);
    return this;
  }
  /** Reveal between two outlines (same point count) at different depths; faces inward to the opening centre. */
  reveal(A, za, B, zb, o = {}) {
    const n = A.length; let cx = 0, cy = 0; for (const p of A) { cx += p[0]; cy += p[1]; } cx /= n; cy /= n;
    const cnt = o.closed ? n : n - 1;
    let u = 0;
    const saved = this.save();
    for (let i = 0; i < cnt; i++) {
      const j = (i + 1) % n, a = A[i], b = A[j], c = B[j], d = B[i];
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < 1e-7) continue;
      const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
      let inward = [-(b[1] - a[1]) / l, (b[0] - a[0]) / l, 0];
      if (inward[0] * (cx - mx) + inward[1] * (cy - my) < 0) inward = [-inward[0], -inward[1], 0];
      if (o.out) inward = [-inward[0], -inward[1], 0];
      const P = [[a[0], a[1], za], [b[0], b[1], za], [c[0], c[1], zb], [d[0], d[1], zb]];
      let N = v3.norm(v3.cross(v3.sub(P[1], P[0]), v3.sub(P[3], P[0])));
      if (v3.dot(N, inward) < 0) N = v3.scale(N, -1);
      const k = this.vcount, dd = Math.hypot(d[0] - a[0], d[1] - a[1], zb - za);
      const vert = Math.abs(b[0] - a[0]) < Math.abs(b[1] - a[1]);
      const uv = (p, s, t) => (vert ? [t, p[1]] : [p[0], t]);
      if (o.aoA !== undefined) this.occ(o.aoA);
      let t0 = uv(P[0], u, za), t1 = uv(P[1], u + l, za), t2 = uv(P[2], u + l, za + dd), t3 = uv(P[3], u, za + dd);
      this.v(...P[0], ...N, ...t0); this.v(...P[1], ...N, ...t1);
      if (o.aoB !== undefined) this.occ(o.aoB);
      this.v(...P[2], ...N, ...t2); this.v(...P[3], ...N, ...t3);
      this.q(k, k + 1, k + 2, k + 3);
      u += l;
    }
    this.load(saved);
    return this;
  }

  /** Hanging cloth with folds in local XY, top edge at y=h. o: folds, amp, gather(v)->width scale, shift(v), sway, uv01, both */
  drape(w, h, o = {}) {
    const folds = o.folds ?? Math.max(2, Math.round(w / 0.22)), amp = o.amp ?? 0.05;
    const nu = Math.max(4, Math.round(folds * (o.res || 4) * Math.max(0.6, this.detail))), nv = o.nv || 6, seed = o.seed ?? this.R() * 20;
    const F = (u, v) => { // v 0 bottom .. 1 top
      const g = o.gather ? o.gather(v) : 1, sh = o.shift ? o.shift(v) : 0;
      const ph = u * folds * TAU + Math.sin(v * 3 + seed) * 0.6 + seed;
      const a = amp * (o.ampV ? o.ampV(v) : 0.6 + 0.6 * (1 - v)) * (1 + (1 - g) * 1.5);
      const f = Math.sin(ph) + 0.35 * Math.sin(ph * 2.3 + seed * 1.7);
      const x = (u - 0.5) * w * g + sh;
      let y = v * h; if (o.hem) y += o.hem(u) * (1 - v);
      return [x, y, f * a + (o.z ? o.z(u, v) : 0), f];
    };
    const emit = (s) => this.surf(nu, nv, (u, v) => F(u, v), {
      face: [0, 0, s], raw: !!o.uv01, uv: o.uv01 ? [1, 1] : [w, h],
      pen: (u, v) => { const f = F(u, v)[3]; this.occ(0.62 + 0.38 * saturate(0.5 + 0.5 * f * s)); if (o.sway) this.sway(o.sway * (1 - v) ** 1.5); if (o.pen) o.pen(u, v); },
    });
    emit(1); if (o.both !== false) emit(-1);
    return this;
  }

  /** Append another kit, carrying its anchors. */
  put(other, x = 0, y = 0, z = 0, yaw = 0, s = 1) {
    this.push(m4.compose([x, y, z], yaw, s));
    const base = this.vcount;
    this.append(other);
    if (this.group) for (let i = 0; i < other.vcount; i++) { const o = (base + i) * 16 + 3; this.u32[o] = ((this.u32[o] & 0xffff) | (this.group << 16)) >>> 0; }
    for (const a of other.anchors) this.anchors.push({ ...a, p: this.W(a.p), yaw: a.yaw + this.yaw, s: a.s * this.scl });
    return this.pop();
  }
  /** Post-process vertices since `from`: fn(p, n, io) where io = {ao, r,g,b,a, wear, dirt, sway, u0, u1}. */
  edit(from, fn, to = this.vcount) {
    const f = this.f32, w = this.u32, p = [0, 0, 0], n = [0, 0, 0], io = {};
    for (let i = from; i < to; i++) {
      const o = i * 16; p[0] = f[o]; p[1] = f[o + 1]; p[2] = f[o + 2]; n[0] = f[o + 4]; n[1] = f[o + 5]; n[2] = f[o + 6];
      const e = w[o + 7], c = w[o + 10];
      io.ao = (e & 255) / 255; io.sway = ((e >> 8) & 255) / 255; io.wear = ((e >> 16) & 255) / 255; io.dirt = (e >>> 24) / 255;
      io.r = (c & 255) / 255; io.g = ((c >> 8) & 255) / 255; io.b = ((c >> 16) & 255) / 255; io.a = (c >>> 24) / 255;
      io.u0 = f[o + 14]; io.u1 = f[o + 15]; io.mat = this.vmat[i];
      fn(p, n, io, i);
      f[o] = p[0]; f[o + 1] = p[1]; f[o + 2] = p[2];
      w[o + 7] = (u8(io.ao) | (u8(io.sway) << 8) | (u8(io.wear) << 16) | (u8(io.dirt) << 24)) >>> 0;
      w[o + 10] = (u8(io.r) | (u8(io.g) << 8) | (u8(io.b) << 16) | (u8(io.a) << 24)) >>> 0;
      f[o + 14] = io.u0; f[o + 15] = io.u1;
    }
    return this;
  }
  /** multiply tint of vertices since from */
  shade(from, k, g = k, b = k) { const w = this.u32; for (let i = from; i < this.vcount; i++) { const o = i * 16 + 10, c = w[o]; w[o] = (Math.min(255, (c & 255) * k) | (Math.min(255, ((c >> 8) & 255) * g) << 8) | (Math.min(255, ((c >> 16) & 255) * b) << 16) | (c & 0xff000000)) >>> 0; } return this; }
  jitterUV() { this.uvOff = [this.R() * 7, this.R() * 7]; return this; }
}

export const hexLin = (h) => { const n = parseInt(h.replace('#', ''), 16); const f = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return [f((n >> 16) & 255), f((n >> 8) & 255), f(n & 255)]; };
