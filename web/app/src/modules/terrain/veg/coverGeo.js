// Geometry for ground cover plants. Encoding: extra = (ao, wind weight, 0, 0), color = (rand, 0, 0, 1), user = (layer, size).
import { Geo, pack4, mix } from '../util.js';
import { rng } from '../gen/noise.js';

const nrm = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

function builder(mat) {
  const g = new Geo(256, 512); g.mat = mat;
  g.vert = (p, n, u, v, w, ao, r) => { g.ext = pack4(ao, w, 0, 0); g.col = pack4(r, 0, 0, 1); return g.v(p[0], p[1], p[2], n[0], n[1], n[2], u, v); };
  return g;
}

/** Upright card from base point, facing `yaw`, leaning outward. */
function card(g, layer, base, yaw, w, h, lean, r, segs = 1, tilt = 0) {
  g.u0 = layer; g.u1 = Math.max(w, h);
  const dx = Math.cos(yaw), dz = Math.sin(yaw), ax = -dz, az = dx, flip = r > 0.5;
  const b = g.n;
  for (let s = 0; s <= segs; s++) {
    const t = s / segs, o = lean * h * t * t, y = h * t * (1 - lean * lean * 0.3 * t);
    for (const sd of [-1, 1]) {
      const p = [base[0] + dx * o + ax * sd * w / 2, base[1] + y + tilt * sd * t, base[2] + dz * o + az * sd * w / 2];
      const n = nrm([dx * 0.5 + ax * sd * 0.4, 1, dz * 0.5 + az * sd * 0.4]);
      g.vert(p, n, (sd > 0) !== flip ? 1 : 0, 1 - t, t, mix(0.55, 1, t), r);
    }
  }
  for (let s = 0; s < segs; s++) { const a = b + s * 2; g.quad(a, a + 1, a + 3, a + 2); }
}

/** Arching frond. */
function frond(g, layer, base, yaw, L, w, rise, droop, r, segs) {
  g.u0 = layer; g.u1 = L;
  const dx = Math.cos(yaw), dz = Math.sin(yaw), ax = -dz, az = dx, b = g.n;
  let x = 0, y = 0;
  for (let s = 0; s <= segs; s++) {
    const t = s / segs, ang = rise - droop * t;
    if (s) { x += (Math.cos(ang) * L) / segs; y += (Math.sin(ang) * L) / segs; }
    for (const sd of [-1, 1]) {
      const ww = w / 2;
      const p = [base[0] + dx * x + ax * sd * ww, base[1] + y - 0.06 * w, base[2] + dz * x + az * sd * ww];
      g.vert(p, nrm([dx * 0.4 + ax * sd * 0.3, 1, dz * 0.4 + az * sd * 0.3]), sd > 0 ? 1 : 0, 1 - t, t, mix(0.5, 1, t), r);
    }
  }
  for (let s = 0; s < segs; s++) { const a = b + s * 2; g.quad(a, a + 1, a + 3, a + 2); }
}

export const SHAPES = {
  cross(mat, layer, { w = 1, h = 1, n = 3, lean = 0.15, spread = 0.15, seed = 1 }, lod) {
    const g = builder(mat), R = rng(seed), cnt = lod ? Math.max(2, n - 1) : n;
    for (let i = 0; i < cnt; i++) { const a = (i / cnt) * Math.PI * 2 + R() * 0.5; card(g, layer, [Math.cos(a) * spread * w, -0.03, Math.sin(a) * spread * w], a, w * R.range(0.85, 1.1), h * R.range(0.85, 1.1), lean, R(), lod ? 1 : 2); }
    return g.build();
  },
  patch(mat, layer, { w = 1, h = 1, n = 6, radius = 1, lean = 0.2, seed = 1 }, lod) {
    const g = builder(mat), R = rng(seed), cnt = lod ? Math.ceil(n / 2) : n;
    for (let i = 0; i < cnt; i++) { const a = R() * 6.283, d = Math.sqrt(R()) * radius, k = lod ? 1.3 : 1; card(g, layer, [Math.cos(a) * d, -0.05, Math.sin(a) * d], R() * 6.283, w * k * R.range(0.8, 1.2), h * R.range(0.75, 1.15), lean, R(), lod ? 1 : 2); }
    return g.build();
  },
  mound(mat, layer, { w = 1, h = 0.6, n = 7, seed = 1 }, lod) {
    const g = builder(mat), R = rng(seed), cnt = lod ? 4 : n;
    for (let i = 0; i < cnt; i++) { const a = (i / cnt) * 6.283 + R() * 0.6, d = w * 0.12; card(g, layer, [Math.cos(a) * d, -0.06, Math.sin(a) * d], a + R.range(-0.5, 0.5), w * 0.9, h * R.range(0.8, 1.2), R.range(0.3, 0.7), R(), lod ? 1 : 2); }
    if (!lod) for (let i = 0; i < 3; i++) frond(g, layer, [0, h * 0.3, 0], (i / 3) * 6.283 + R(), w * 0.55, w * 0.6, 0.9, 1.3, R(), 2);
    return g.build();
  },
  fern(mat, layer, { L = 0.9, w = 0.7, n = 9, seed = 1 }, lod) {
    const g = builder(mat), R = rng(seed), cnt = lod ? 5 : n;
    for (let i = 0; i < cnt; i++) frond(g, layer, [0, -0.02, 0], (i / cnt) * 6.283 + R() * 0.5, L * R.range(0.7, 1.15), w * (lod ? 1.3 : 1), R.range(1.0, 1.35), R.range(1.2, 1.8), R(), lod ? 2 : 4);
    return g.build();
  },
  bracken(mat, layer, { n = 5, radius = 0.9, seed = 1 }, lod) {
    const g = builder(mat), R = rng(seed), cnt = lod ? 3 : n;
    for (let i = 0; i < cnt; i++) {
      const a = R() * 6.283, d = Math.sqrt(R()) * radius, base = [Math.cos(a) * d, -0.05, Math.sin(a) * d], L = R.range(0.9, 1.4), r = R(), yaw = R() * 6.283;
      frond(g, layer, base, yaw, L, L * 0.8, 1.45, 1.5, r, lod ? 2 : 4);
      if (!lod) frond(g, layer, [base[0], L * 0.35, base[2]], yaw + 2.5, L * 0.6, L * 0.55, 0.6, 0.9, r, 2);
    }
    return g.build();
  },
  // sprays radiating from a low centre, like a miniature crown
  bush(mat, layer, { r = 1, h = 1.3, n = 30, seed = 1, flat = 1 }, lod) {
    const g = builder(mat), R = rng(seed), cnt = lod ? Math.ceil(n / 2.5) : n, c = [0, h * 0.3, 0];
    g.u0 = layer;
    for (let i = 0; i < cnt; i++) {
      const a = i * 2.4 + R() * 0.8, el = mix(-0.05, 1.45, Math.pow((i + R()) / cnt, 0.8));
      const d = [Math.cos(a) * Math.cos(el), Math.sin(el), Math.sin(a) * Math.cos(el)];
      const s = r * (lod ? 1.05 : 0.68) * R.range(0.75, 1.2), k = R.range(0.45, 0.85);
      const o = [c[0] + d[0] * r * k, Math.max(0, c[1] + d[1] * h * 0.6 * k), c[2] + d[2] * r * k];
      const Y = nrm([d[0] + R.range(-0.5, 0.5), d[1] * flat + 0.25 + R.range(-0.3, 0.3), d[2] + R.range(-0.5, 0.5)]);
      let X = nrm([Y[2], 0, -Y[0] + 1e-3]);
      const B = [Y[1] * X[2] - Y[2] * X[1], Y[2] * X[0] - Y[0] * X[2], Y[0] * X[1] - Y[1] * X[0]], roll = R.range(-1.6, 1.6);
      X = nrm([0, 1, 2].map((q) => X[q] * Math.cos(roll) + B[q] * Math.sin(roll)));
      const rr = R(), flip = R() < 0.5; g.u1 = s;
      const ids = [[-1, 0], [1, 0], [1, 1], [-1, 1]].map(([u, v]) => {
        const p = [0, 1, 2].map((q) => o[q] + X[q] * u * s * 0.5 + Y[q] * (v - 0.25) * s); p[1] = Math.max(p[1], -0.08);
        const t = Math.min(1, Math.max(0, p[1] / h));
        return g.vert(p, nrm([p[0] - c[0], (p[1] - c[1]) * 1.2 + 0.4, p[2] - c[2]]), (u > 0) !== flip ? 1 : 0, 1 - v, t * 0.7, mix(0.55, 1, t * 0.7 + v * 0.3), rr);
      });
      g.quad(...ids);
    }
    return g.build();
  },
  // sprawling mat of low shrubs
  mat(mat, layer, { r = 1.2, h = 0.45, n = 22, seed = 1 }, lod) {
    const g = builder(mat), R = rng(seed), cnt = lod ? 9 : n;
    for (let i = 0; i < cnt; i++) {
      const a = R() * 6.283, d = Math.sqrt(R()) * r, x = Math.cos(a) * d, z = Math.sin(a) * d;
      const hh = h * R.range(0.6, 1.3) * (1.15 - (d / r) * 0.5), w = hh * (lod ? 2.6 : 1.8);
      card(g, layer, [x, -0.08, z], R() * 6.283, w, hh + 0.08, R.range(0.2, 0.9), R(), 1, R.range(-0.1, 0.1));
    }
    return g.build();
  },
  flat(mat, layer, { w = 2, seed = 1 }) {
    const g = builder(mat), R = rng(seed); g.u0 = layer; g.u1 = w;
    const r = R(), N = 3;
    for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) g.vert([((i / N) - 0.5) * w, 0.06, ((j / N) - 0.5) * w], [0, 1, 0], i / N, j / N, 0, 0.8, r);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const q = j * (N + 1) + i; g.quad(q, q + 1, q + N + 2, q + N + 1); }
    return g.build();
  },
};

/** Fallen log or stump with bark UVs. user.x = -1 - bark. */
export function logGeo(mat, seed, lod, { L = 6, r = 0.3, stump = false, bark = 0 } = {}) {
  const g = new Geo(256, 512), R = rng(seed); g.mat = mat; g.u0 = -1 - bark; g.u1 = 1.5;
  const sides = lod ? 6 : 12, segs = lod ? 3 : 10, ph = R() * 10;
  const ring = (c, ax, ay, rad, v, jag = 0) => {
    const b = g.n;
    for (let s = 0; s <= sides; s++) {
      const a = (s / sides) * 6.2832, cs = Math.cos(a), sn = Math.sin(a);
      const n = [ax[0] * cs + ay[0] * sn, ax[1] * cs + ay[1] * sn, ax[2] * cs + ay[2] * sn];
      const k = rad * (1 + 0.08 * Math.sin(a * 3 + ph + v * 2));
      const j = jag ? jag * (0.5 + 0.5 * Math.sin(a * 5 + ph) * Math.sin(a * 2 + 1)) : 0;
      const along = stump ? [0, j, 0] : [j, 0, 0];
      g.ext = pack4(stump ? 0.8 : mix(0.5, 1, n[1] * 0.5 + 0.6), 0, 0, 0); g.col = pack4(0.5, 0, 0, 1);
      g.v(c[0] + n[0] * k + along[0], c[1] + n[1] * k + along[1], c[2] + n[2] * k + along[2], n[0], n[1], n[2], s / sides * Math.max(1, Math.round(rad * 4)), v);
    }
    return b;
  };
  const strip = (a, b) => { for (let s = 0; s < sides; s++) g.quad(a + s, a + s + 1, b + s + 1, b + s); };
  const cap = (b, c, n) => { g.ext = pack4(0.7, 0, 0, 0); g.col = pack4(0.5, 1, 0, 1); const m = g.v(c[0], c[1], c[2], n[0], n[1], n[2], 0.5, 0.5); for (let s = 0; s < sides; s++) g.tri(b + s, b + s + 1, m); };
  let prev = -1, first = -1, last;
  for (let i = 0; i <= segs; i++) {
    const t = i / segs; let b;
    if (stump) { const y = mix(-0.4, L, t); last = [0, y, 0]; b = ring(last, [1, 0, 0], [0, 0, -1], r * (1 + 0.6 * Math.exp(-Math.max(0, y) / (r * 0.8))), y / 1.5, i === segs ? r * 0.8 : 0); }
    else { const x = (t - 0.5) * L; last = [x, r * 0.7 + Math.sin(t * 3 + ph) * r * 0.15, Math.sin(t * 2.5 + ph) * r * 0.4]; b = ring(last, [0, 1, 0], [0, 0, 1], r * mix(1.15, 0.7, t), x / 1.5, i === segs ? r * 1.2 : i === 0 ? -r * 0.6 : 0); }
    if (prev >= 0) strip(prev, b); else first = b;
    prev = b;
  }
  if (stump) cap(prev, [0, L, 0], [0, 1, 0]);
  else {
    cap(prev, last, [1, 0, 0]); cap(first, [-L / 2, r * 0.7, Math.sin(ph) * r * 0.4], [-1, 0, 0]);
    if (!lod) for (let i = 0; i < 4; i++) { // broken stubs
      const x = R.range(-0.3, 0.4) * L, a = R.range(-1.2, 1.2), d = nrm([0.5, Math.cos(a), Math.sin(a)]), l = R.range(0.4, 1.1);
      const ax = nrm([d[1], -d[0], 0]), ay = [d[1] * ax[2] - d[2] * ax[1], d[2] * ax[0] - d[0] * ax[2], d[0] * ax[1] - d[1] * ax[0]];
      const c0 = [x, r * 0.7, 0], c1 = [c0[0] + d[0] * l, c0[1] + d[1] * l, c0[2] + d[2] * l];
      strip(ring(c0, ax, ay, r * 0.25, 0), ring(c1, ax, ay, r * 0.12, l / 1.5));
    }
  }
  return g.build();
}

/** Surface roots snaking out from a trunk. Draped onto the terrain in the vertex shader. */
export function rootGeo(mat, seed, lod, { n = 6, L = 4, r = 0.16, bark = 5 } = {}) {
  const g = new Geo(512, 1500), R = rng(seed); g.mat = mat; g.u0 = -1 - bark; g.u1 = 1.2;
  const sides = lod ? 4 : 6, segs = lod ? 5 : 10;
  const root = (x, z, a, len, rad, depth) => {
    let prev = -1; const ph = R() * 10;
    for (let i = 0; i <= segs; i++) {
      const t = i / segs, rr = rad * (1 - t * 0.85);
      const y = rr * 0.3 + Math.sin(t * 9 + ph) * rr * 0.6 + (depth ? 0 : rad * 1.5 * Math.exp(-t * 6)) - (t > 0.85 ? (t - 0.85) * rad * 6 : 0);
      const sx = -Math.sin(a), sz = Math.cos(a), b = g.n;
      for (let s = 0; s <= sides; s++) {
        const q = (s / sides) * Math.PI * 1.3 - Math.PI * 0.15, c = Math.cos(q), u = Math.sin(q);
        g.ext = pack4(mix(0.45, 1, Math.max(0, u)), 0, 0, 0); g.col = pack4(0.5, 0, 0, 1);
        g.v(x + sx * c * rr, y + u * rr * 0.8, z + sz * c * rr, sx * c, u, sz * c, (s / sides) * 0.6, (t * len) / 1.2);
      }
      if (prev >= 0) for (let s = 0; s < sides; s++) g.quad(prev + s, prev + s + 1, b + s + 1, b + s);
      prev = b;
      if (!depth && !lod && i === 4 && R() < 0.7) root(x, z, a + (R() < 0.5 ? 0.7 : -0.7), len * 0.5, rr * 0.7, 1);
      a += R.range(-0.35, 0.35) * (10 / segs) * 0.8 + Math.sin(t * 5 + ph) * 0.15;
      x += (Math.cos(a) * len) / segs; z += (Math.sin(a) * len) / segs;
    }
  };
  for (let i = 0; i < n; i++) { const a = (i / n) * 6.283 + R() * 0.6; root(Math.cos(a) * r * 2, Math.sin(a) * r * 2, a, L * R.range(0.6, 1.2), r * R.range(0.7, 1.3), 0); }
  return g.build();
}

/** Moss cushion: a cluster of low, lumpy hummocks with a ragged rim. */
export function mossGeo(mat, seed, lod) {
  const g = new Geo(400, 1200), R = rng(seed); g.mat = mat; g.u0 = -8; g.u1 = 1;
  const lumps = lod ? 3 : 6, seg = lod ? 6 : 9, rings = lod ? 2 : 3;
  for (let l = 0; l < lumps; l++) {
    const a0 = l * 2.4 + R(), d0 = l ? R.range(0.2, 0.65) : 0, cx = Math.cos(a0) * d0, cz = Math.sin(a0) * d0, rad = l ? R.range(0.16, 0.34) : 0.36, h = rad * R.range(0.25, 0.4), ph = R() * 9, id = R();
    const b = g.n;
    for (let j = 0; j <= rings; j++) for (let i = 0; i <= seg; i++) {
      const a = ((i % seg) / seg) * 6.2832, e = (j / rings) * 1.5708, w = 1 + 0.25 * Math.sin(a * 3 + ph) + 0.12 * Math.sin(a * 5 + ph * 2);
      const n = [Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e)];
      const bump = 1 + 0.25 * Math.sin(a * 4 + j * 1.7 + ph) * (j < rings ? 1 : 0);
      g.ext = pack4(mix(0.45, 1, j / rings), 0, 0, 0); g.col = pack4(id, 0, 0, 1);
      g.v(cx + n[0] * rad * w, n[1] * h * bump - 0.03, cz + n[2] * rad * w, n[0], n[1] + 0.3, n[2], id, j / rings);
    }
    for (let j = 0; j < rings; j++) for (let i = 0; i < seg; i++) { const q = b + j * (seg + 1) + i; g.quad(q, q + seg + 1, q + seg + 2, q + 1); }
  }
  return g.build();
}
