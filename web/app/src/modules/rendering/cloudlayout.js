// Authored layout of cloud formations for the weather map. Tileable, units in km.
// Formations are chains of overlapping lobes laid along cloud streets, so thresholding the
// field at any coverage yields connected masses of varied size instead of scattered specks.
import { rng } from './util.js';

export const LAYOUT_KM = 48;
export const LAYOUT_N = 512;
// direction of the cloud streets (x, z)
export const STREET = [0.42, -0.9075];

function smax(a, b, k) { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.max(a, b) + h * h * k * 0.25; }

export function buildLayout(seed = 7) {
  const R = rng(seed), S = LAYOUT_KM, N = LAYOUT_N;
  const ax = STREET[0], az = STREET[1], px = -az, pz = ax;
  const ang0 = Math.atan2(az, ax);
  const lobes = [], centres = [];
  const wrapd = (d) => d - S * Math.round(d / S);
  // o: onset (lower appears first), h: height 0..1, tw: tower 0..1
  const lobe = (x, z, ra, rb, ang, o, h, tw = 0) => lobes.push({ x, z, ra, rb, c: Math.cos(ang), s: Math.sin(ang), o, h, tw });

  function formation(cx, cz, len, wid, o, hgt, tower, ang = ang0 + R.range(-0.3, 0.3), core = R.range(0.3, 0.7)) {
    centres.push([cx, cz, Math.max(len, wid) * 0.45]);
    const dx = Math.cos(ang), dz = Math.sin(ang), qx = -dz, qz = dx;
    const n = Math.max(3, Math.round(len / (wid * 0.42)));
    const bend = R.range(-0.18, 0.18) * len;
    for (let i = 0; i < n; i++) {
      const u = (i + 0.5) / n, along = (u - 0.5) * len;
      const env = Math.exp(-(((u - core) / 0.45) ** 2));
      const side = bend * (4 * (u - 0.5) ** 2 - 0.5) + R.gauss() * wid * 0.1;
      const x = cx + dx * along + qx * side, z = cz + dz * along + qz * side;
      const r = wid * (0.3 + 0.25 * env) * R.range(0.85, 1.15);
      const tw = tower * Math.exp(-(((u - core) / 0.2) ** 2));
      const h = hgt * (0.6 + 0.4 * env) * R.range(0.75, 1.2);
      lobe(x, z, r * 1.3, r, ang + R.range(-0.3, 0.3), o + (1 - env) * 0.2, h, tw);
      const ns = wid > 1.8 ? 2 : 1;
      for (let k = 0; k < ns; k++) {
        if (R() < 0.3) continue;
        const off = r * R.range(0.65, 1.0) * (ns === 1 ? R.sign() : k ? 1 : -1), sh = R.range(-0.5, 0.5) * r;
        const rr = r * R.range(0.5, 0.8);
        lobe(x + qx * off + dx * sh, z + qz * off + dz * sh, rr * 1.25, rr, ang + R.range(-0.5, 0.5), o + 0.1 + (1 - env) * 0.2, h * R.range(0.55, 0.9), tw * 0.35);
      }
    }
    // companions trailing the group
    const nc = len > 5 ? 2 : len > 3 ? 1 : 0;
    for (let k = 0; k < nc; k++) {
      const along = (k ? 1 : -1) * (len * 0.5 + wid * R.range(0.45, 0.8)), side = R.gauss() * wid * 0.4;
      const r = Math.max(0.6, wid * R.range(0.22, 0.3));
      const x = cx + dx * along + qx * side, z = cz + dz * along + qz * side;
      lobe(x, z, r * 1.4, r, ang, o + 0.3, hgt * 0.6, 0);
      lobe(x + dx * r * 1.1, z + dz * r * 1.1, r * 1.1, r * 0.8, ang, o + 0.35, hgt * 0.5, 0);
    }
  }

  // Hero formations framing the castle views at the start of the session.
  // at(bearing deg from north, distance km)
  const at = (b, d) => [(Math.sin((b * Math.PI) / 180) * d), (-Math.cos((b * Math.PI) / 180) * d)];
  const tang = (b) => (b * Math.PI) / 180; // axis across the line of sight
  const hero = (b, d, len, wid, o, h, tw, tilt, core) => formation(...at(b, d), len, wid, o, h, tw, tang(b) + tilt, core);
  hero(-55, 8, 7.5, 2.8, 0.0, 0.6, 1.0, 0.6, 0.4);    // north-west bank
  hero(10, 10, 9, 2.6, 0.05, 0.6, 1.0, 1.25, 0.6);    // northern street receding to the horizon
  hero(58, 9, 7, 2.8, 0.08, 0.6, 1.0, -0.7, 0.55);    // north-east bank
  hero(105, 10, 7, 2.6, 0.1, 0.58, 0.9, 0.8);
  hero(-100, 11, 7, 2.6, 0.1, 0.58, 0.9, -0.8);
  hero(160, 10, 8, 2.8, 0.1, 0.58, 0.9, 0.5);
  hero(-150, 11, 7, 2.6, 0.15, 0.58, 0.8, -0.6);
  hero(-25, 16, 8, 3.0, 0.15, 0.62, 1.0, 0.3);
  hero(35, 17, 7, 3.0, 0.2, 0.6, 0.9, 0.8);
  hero(-24, 7, 3.0, 1.4, 0.35, 0.5, 0.2, 1.1);
  hero(33, 6.5, 3.0, 1.4, 0.4, 0.48, 0, 1.2);
  hero(-8, 4.6, 2.4, 1.2, 0.6, 0.42, 0, 0.8);
  hero(82, 6.5, 3.0, 1.4, 0.4, 0.48, 0, 1.0);
  hero(-78, 7, 2.8, 1.3, 0.45, 0.46, 0, 1.0);
  hero(175, 2.6, 3.4, 1.6, 0.3, 0.45, 0, 0.5);        // partly overhead for the enchanted ceiling
  hero(130, 6.5, 3.0, 1.4, 0.45, 0.46, 0, 0.9);
  hero(-125, 7, 3.0, 1.4, 0.45, 0.46, 0.2, 0.9);

  const free = (x, z, gap) => {
    if (Math.hypot(wrapd(x), wrapd(z)) < 11) return false;
    for (const [cx, cz, r] of centres) if (Math.hypot(wrapd(x - cx), wrapd(z - cz)) < r + gap) return false;
    return true;
  };
  const scatter = (count, gap, fn) => {
    let made = 0;
    for (let t = 0; t < 800 && made < count; t++) {
      const a = R.range(-S / 2, S / 2), b = (Math.round(R.range(-5, 5)) + R.gauss() * 0.2) * 6;
      const x = wrapd(ax * a + px * b), z = wrapd(az * a + pz * b);
      if (!free(x, z, gap)) continue;
      fn(x, z); made++;
    }
  };
  scatter(7, 4.5, (x, z) => formation(x, z, R.range(7, 11), R.range(2.8, 3.6), R.range(0, 0.25), R.range(0.5, 0.62), R.range(0.6, 1)));
  scatter(18, 2.0, (x, z) => formation(x, z, R.range(3.5, 6), R.range(1.6, 2.4), R.range(0.25, 0.6), R.range(0.42, 0.58), R() < 0.35 ? R.range(0.4, 0.8) : 0));
  scatter(26, 1.0, (x, z) => formation(x, z, R.range(2.2, 3.4), R.range(1.2, 1.6), R.range(0.5, 0.95), R.range(0.35, 0.48), 0));
  for (let i = 0; i < 150; i++) { // late filler so heavy cover closes up
    const x = R.range(-S / 2, S / 2), z = R.range(-S / 2, S / 2), r = R.range(1.3, 2.3);
    lobe(x, z, r * 1.4, r, ang0 + R.range(-0.4, 0.4), R.range(1.4, 2.2), R.range(0.4, 0.55), 0);
  }

  const F = new Float32Array(N * N).fill(-4), Hs = new Float32Array(N * N), Ws = new Float32Array(N * N), T = new Float32Array(N * N), D = new Float32Array(N * N);
  const cell = S / N;
  for (const L of lobes) {
    const rm = Math.min(L.ra, L.rb), o = L.o * 1.6, rM = Math.max(L.ra, L.rb);
    const reach = rM * (1 + Math.min(2.2, Math.max(0.6, (3.6 - o) / 0.9)) / rm);
    const rmax2 = (reach / rM) ** 2, wk = Math.max(0.15, 1.6 - L.o);
    const i0 = Math.floor((L.x - reach) / cell), i1 = Math.ceil((L.x + reach) / cell);
    const j0 = Math.floor((L.z - reach) / cell), j1 = Math.ceil((L.z + reach) / cell);
    for (let j = j0; j <= j1; j++) {
      const dz = (j + 0.5) * cell - L.z, row = (((j % N) + N) % N) * N;
      for (let i = i0; i <= i1; i++) {
        const dx = (i + 0.5) * cell - L.x;
        const u = (dx * L.c + dz * L.s) / L.ra, v = (-dx * L.s + dz * L.c) / L.rb;
        const r2 = u * u + v * v; if (r2 > rmax2) continue;
        const k = row + (((i % N) + N) % N), r = Math.sqrt(r2);
        // plateau inside each lobe so a formation arrives nearly whole
        const d = (1 - r) * rm;
        F[k] = smax(F[k], (d > 0 ? 1.0 * (1 - Math.exp(-d / 0.8)) : d * 0.9) - o, 0.6);
        const q = 1 / (1 + r2 * 2); const w = q * q * q * wk;
        Hs[k] += w * L.h; Ws[k] += w;
        if (r2 < 1.3) { const dm = Math.sqrt(1 - r2 / 1.3); D[k] = smax(D[k], dm * L.h, 0.12); }
        if (L.tw > 0.05 && r2 < 1.5) { const t2 = Math.sqrt(r2 / 1.5); T[k] = smax(T[k], L.tw * (1 - t2), 0.1); }
      }
    }
  }
  const out = new Float32Array(N * N * 4);
  for (let k = 0; k < N * N; k++) {
    const h = (Hs[k] + 0.4 * 0.01) / (Ws[k] + 0.01);
    out[k * 4] = Math.max(F[k], -4);
    out[k * 4 + 1] = Math.max(h * 0.62, D[k]);
    out[k * 4 + 2] = Math.min(T[k], 1);
    out[k * 4 + 3] = Math.min(1, D[k] / Math.max(h, 0.1));
  }
  const M = (N * N) >> 3, sorted = new Float32Array(M);
  for (let i = 0; i < M; i++) sorted[i] = F[(i * 8 + ((i * 5) & 7)) % (N * N)];
  sorted.sort();
  const table = new Float32Array(101);
  for (let i = 0; i <= 100; i++) table[i] = sorted[Math.min(M - 1, Math.max(0, Math.floor((1 - i / 100) * (M - 1))))];
  return { data: out, table, n: N, count: lobes.length };
}

/** Field threshold covering fraction `f` of the sky. */
export function layoutThreshold(table, f) {
  const x = Math.min(100, Math.max(0, f * 100)), i = Math.min(99, Math.floor(x));
  return table[i] + (table[i + 1] - table[i]) * (x - i);
}
