// The drowned idol at the heart of the merpeople village.
import { Sculpt } from './sculpt.js';

// table-driven value noise in roughly [-0.6, 0.6]
const TAB = new Float32Array(4096); for (let i = 0, s = 12345; i < 4096; i++) { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; TAB[i] = (s / 4294967296 - 0.5) * 1.3; }
function n3(x, y, z, s) {
  x += s * 7.31; y += s * 3.17;
  const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z);
  let u = x - ix, v = y - iy, w = z - iz; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); w = w * w * (3 - 2 * w);
  const X0 = ix & 15, X1 = (ix + 1) & 15, Y0 = (iy & 15) << 4, Y1 = ((iy + 1) & 15) << 4, Z0 = (iz & 15) << 8, Z1 = ((iz + 1) & 15) << 8;
  const a = TAB[X0 | Y0 | Z0], b = TAB[X0 | Y1 | Z0], c = TAB[X0 | Y0 | Z1], d = TAB[X0 | Y1 | Z1];
  const p = a + (TAB[X1 | Y0 | Z0] - a) * u, q = b + (TAB[X1 | Y1 | Z0] - b) * u, r = c + (TAB[X1 | Y0 | Z1] - c) * u, t = d + (TAB[X1 | Y1 | Z1] - d) * u;
  const e = p + (q - p) * v, f = r + (t - r) * v;
  return e + (f - e) * w;
}
const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
const smax = (a, b, k) => -smin(-a, -b, k);
const sat = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
function box(x, y, z, hx, hy, hz, r = 0) {
  const qx = Math.abs(x) - hx + r, qy = Math.abs(y) - hy + r, qz = Math.abs(z) - hz + r;
  const ox = Math.max(qx, 0), oy = Math.max(qy, 0), oz = Math.max(qz, 0);
  return Math.sqrt(ox * ox + oy * oy + oz * oz) + Math.min(Math.max(qx, qy, qz), 0) - r;
}
function ell(x, y, z, rx, ry, rz) {
  const a = x / rx, b = y / ry, c = z / rz, k0 = Math.sqrt(a * a + b * b + c * c);
  const k1 = Math.sqrt((a / rx) ** 2 + (b / ry) ** 2 + (c / rz) ** 2);
  return k1 > 1e-6 ? (k0 * (k0 - 1)) / k1 : -Math.min(rx, ry, rz);
}
function cap(x, y, z, ax, ay, az, bx, by, bz, ra, rb = ra) {
  const px = x - ax, py = y - ay, pz = z - az, dx = bx - ax, dy = by - ay, dz = bz - az;
  const t = sat((px * dx + py * dy + pz * dz) / (dx * dx + dy * dy + dz * dz));
  const ex = px - dx * t, ey = py - dy * t, ez = pz - dz * t;
  return Math.sqrt(ex * ex + ey * ey + ez * ez) - (ra + (rb - ra) * t);
}
const jag = (x, y, z, s) => n3(x * 0.45, y * 0.45, z * 0.45, s) * 1.5 + n3(x * 1.4, y * 1.4, z * 1.4, s + 5) * 0.5;

let prefilled = null;
/** Distance fields computed elsewhere for the next idol() and idolFragment(). */
export function setIdolFields(list) { prefilled = list; }

function fill(S, fn, coarse = 4) {
  const pre = prefilled?.shift();
  if (pre && pre.length === S.d.length) { S.d.set(pre); return S; }
  const [nx, ny, nz] = S.n, c = S.c, m = S.min, D = S.d, lim = c * coarse * 1.2;
  for (let z0 = 0; z0 < nz; z0 += coarse) for (let y0 = 0; y0 < ny; y0 += coarse) for (let x0 = 0; x0 < nx; x0 += coarse) {
    const h = coarse / 2, d0 = fn(m[0] + (x0 + h) * c, m[1] + (y0 + h) * c, m[2] + (z0 + h) * c, true);
    const far = Math.abs(d0) > lim + 1.2;
    const z1 = Math.min(nz, z0 + coarse), y1 = Math.min(ny, y0 + coarse), x1 = Math.min(nx, x0 + coarse);
    for (let z = z0; z < z1; z++) for (let y = y0; y < y1; y++) {
      let o = x0 + nx * (y + ny * z);
      for (let x = x0; x < x1; x++, o++) D[o] = far ? d0 : fn(m[0] + x * c, m[1] + y * c, m[2] + z * c, false);
    }
  }
  return S;
}

// rounded-rectangle section
function sect(x, z, rx, rz, p = 3) {
  const r = Math.min(rx, rz) * (1.6 / p);
  const qx = Math.abs(x) - rx + r, qz = Math.abs(z) - rz + r;
  const ox = qx > 0 ? qx : 0, oz = qz > 0 ? qz : 0;
  return Math.sqrt(ox * ox + oz * oz) + Math.min(Math.max(qx, qz), 0) - r;
}

/**
 * A colossal idol cut from one standing stone, sunk to the waist and leaning. The crown and one
 * shoulder have sheared off; the face is worn down to brow, sockets and the blade of a nose.
 * Faces +Z; y = 0 is the lakebed.
 */
export function idol(cell = 0.22) {
  const S = new Sculpt([-9, -2.4, -6.5], [8, 23, 8], cell);
  const lean = 0.17, cl = Math.cos(lean), sl = Math.sin(lean), bow = 0.13, cb = Math.cos(bow), sb = Math.sin(bow);
  const toW = (x, y, z) => { const Y = y * cb - z * sb, Z = y * sb + z * cb; return [x * cl - Y * sl, x * sl + Y * cl, Z]; };
  const tines = [[-2.2, 0.4, 2.0], [-1.4, 2.0, 3.0], [0.1, 2.4, 3.8], [1.5, 1.9, 1.0], [-1.6, -1.6, 2.4]].map(([bx, bz, L]) => { const l = Math.hypot(bx, bz); return [bx, bz, L, bx / l, bz / l]; });

  const fn = (wx, wy, wz, rough) => {
    const x = wx * cl + wy * sl, Y0 = -wx * sl + wy * cl, y = Y0 * cb + wz * sb, z = -Y0 * sb + wz * cb;
    const ax = Math.abs(x);
    // ---- body ----
    const t = sat((y + 2) / 11);
    const rx = 3.5 + 1.5 * t * t * (3 - 2 * t), rz = 2.4 + 0.3 * t;
    let d = sect(x, z, rx, rz, 2.8);
    d = smax(d, y - 10.6 + Math.max(0, ax - 2.0) * 0.5, 0.8);
    // chest
    d = smin(d, ell(ax - 1.9, y - 7.6, z - 2.0, 2.0, 1.5, 0.9), 0.7);
    // arms carved in relief, forearms crossed low
    let arm = cap(ax, y, z, 4.5, 8.8, 0.2, 4.7, 4.2, 0.9, 1.25, 1.05);
    arm = smin(arm, cap(ax, y, z, 4.7, 4.2, 0.9, 1.6, 3.0 + (x > 0 ? 0.9 : 0), 2.9, 1.05, 0.85), 0.5);
    arm = smin(arm, ell(ax - 0.9, y - 2.9 - (x > 0 ? 0.9 : 0), z - 3.0, 1.2, 0.75, 0.6), 0.3);
    d = smin(d, arm, 0.2);
    if (!rough && z > 1 && y < 7 && ax < 3.4) {
      const g = Math.abs((((y * 0.8 + ax * 0.5) % 1) + 1) % 1 - 0.5);
      d += (1 - sat(g * 6)) * 0.12 * sat(z - 1.5) * sat(3.4 - ax) * sat(7 - y);
    }
    // mantle of stone hair down the back
    let hair = sect(x, z + 0.9, 2.6 + sat((15 - y) / 7) * 1.5, 2.2, 2.5);
    if (!rough) hair += Math.sin(Math.atan2(x, -z) * 14 + Math.sin(y * 0.7) * 1.2) * 0.13;
    hair = smax(hair, Math.max(y - 16.5, 5 - y + Math.sin(x * 1.7) * 1.2), 0.6);
    d = smin(d, hair, 0.5);

    // ---- head ----
    const hy = y - 14.4, hz = z - 0.6;
    if (y > 8) {
      const w = 2.0 + 0.55 * sat((hy + 4.5) / 6) - 0.5 * sat((hy - 3) / 2);
      const dep = 2.55;
      let h = sect(x, hz, w, dep, 3.0);
      h = smax(h, hy - 4.4 + ax * 0.3, 0.7);
      h = Math.max(h, -6 - hy);
      // brow ridge, angled down toward the nose
      h = smin(h, cap(ax, hy, hz, 0.2, 1.55, 2.55, 2.2, 2.05, 1.7, 0.5, 0.45), 0.35);
      // recess under the brow and deep sockets
      h = smax(h, -ell(ax - 1.35, hy - 0.75, hz - 2.75, 1.05, 0.7, 0.8), 0.3);
      h = smax(h, -ell(ax - 1.3, hy - 0.7, hz - 2.2, 0.7, 0.55, 1.1), 0.12);
      // nose
      const nt = sat((1.8 - hy) / 3.6);
      let nose = Math.max(ax - (0.3 + nt * 0.45) + Math.max(0, hz - 2.3) * 0.3, hz - (2.8 + nt * 0.9));
      nose = smax(nose, Math.max(hy - 2.0, -1.8 - hy - (hz - 2.6) * 0.25), 0.15);
      nose = Math.max(nose, 1.5 - hz);
      h = smin(h, nose, 0.2);
      // cheekbones and hollows
      h = smin(h, cap(ax, hy, hz, 1.0, -0.25, 2.45, 2.3, 0.2, 1.5, 0.32, 0.4), 0.4);
      h = smax(h, -ell(ax - 1.75, hy + 1.7, hz - 2.45, 0.75, 1.1, 0.55), 0.45);
      // mouth
      h = smax(h, -box(x, hy + 2.8 + ax * 0.25, hz - 2.6, 1.05, 0.15, 0.7, 0.1), 0.1);
      // beard
      const bt = sat((-hy - 3.3) / 4.8);
      let beard = sect(x, hz - 1.9 - bt * 0.3, 2.05 - bt * 1.3, 0.85, 2.6);
      if (!rough) beard += Math.abs(Math.sin(x * 3.4 + Math.sin(hy * 1.2) * 0.6)) * 0.18 * sat(hz - 1.8);
      beard = smax(beard, Math.max(hy + 3.4 - ax * 0.5, -8.0 - hy + ax * 1.2), 0.3);
      h = smin(h, beard, 0.3);
      // gill fins sweeping back from the jaw
      const fz = -hz;
      const fin = Math.max(Math.abs(ax - w - 0.05 - Math.max(0, fz + 0.5) * 0.3) - 0.22, Math.max(Math.abs(hy + 0.2 - fz * 0.6) - (1.7 - fz * 0.8), Math.max(-0.8 - fz, fz - 1.8)));
      h = smin(h, fin + (rough ? 0 : Math.sin(Math.atan2(hy, fz + 1) * 12) * 0.06), 0.2);
      // crown
      let crown = Math.max(sect(x, hz, w + 0.22, dep + 0.22, 3.0), Math.abs(hy - 3.0 + ax * 0.1) - 0.5);
      if (hy > 2.5) for (const [bx, bz, L, nx, nz] of tines) {
        const u = sat((hy - 3.2) / 3.8), px = x - bx - nx * u * 0.9, pz = hz - bz - nz * u * 0.9;
        const rad = px * nx + pz * nz, tan = pz * nx - px * nz;
        let bl = Math.max(Math.abs(tan) - (0.85 - u * 0.7), Math.abs(rad) - (0.42 - u * 0.2));
        bl = Math.max(bl, hy - 3.3 - L - tan * 0.7, 3.0 - hy);
        crown = Math.min(crown, bl);
      }
      h = smin(h, crown, 0.2);
      d = smin(d, h, 0.45);
    }
    if (d > 1.5) return d;

    // ---- wear and breakage ----
    if (!rough && d > -1.5) d += n3(x * 0.3, y * 0.3, z * 0.3, 21) * 0.35 + n3(x * 1.0, y * 0.4, z * 1.0, 8) * 0.1 + n3(x * 2.2, y * 2.2, z * 2.2, 3) * 0.04;
    const j = rough ? 0 : jag(x, y, z, 4);
    const c1 = Math.min((x - 3.3) * 0.75 + (y - 8.0) * 0.62 + z * 0.2 + j * 0.6, (11.8 - y) + (x - 2.9) * 1.2 + j * 0.3);
    d = smax(d, c1, 0.12);
    d = smax(d, (x - 1.1) * 0.62 + (y - 17.8) * 0.75 - z * 0.25 + j * 0.5, 0.1);
    d = smax(d, -(ell(x + 2.5, y - 12.8, z - 2.7, 1.0, 1.5, 1.0) + j * 0.4), 0.12);
    d = smax(d, -(ell(x + 5.2, y - 8.6, z - 1.4, 1.4, 1.8, 1.6) + j * 0.5), 0.12);
    d = smax(d, -(ell(x - 0.3, y - 12.7, z - 4.4, 0.8, 0.7, 0.6) + j * 0.2), 0.08);
    const fx = x - 1.7 - (y - 5) * 0.3 - Math.sin(y * 1.1) * 0.35 - Math.sin(y * 3.1) * 0.1;
    d = Math.max(d, -Math.max(Math.abs(fx) - 0.12, Math.max(1.7 - z, Math.abs(y - 5.5) - 4)));
    return Math.max(d, -2.1 - wy);
  };
  fill(S, fn);
  return {
    S,
    eyes: [toW(-1.3, 15.1, 2.0), toW(1.3, 15.1, 2.0)],
    face: toW(0, 14.4, 3.2), top: toW(0, 20, 0),
    ledges: [toW(-4.3, 9.8, 1.3), toW(-3.4, 10.2, 2.2), toW(-5.3, 9.3, 0.2), toW(3.6, 8.4, 2.2), toW(4.6, 7.0, 1.2), toW(-1.8, 16.6, 3.2), toW(1.0, 16.6, 3.5), toW(-0.6, 16.4, 3.6), toW(2.6, 9.3, 2.6), toW(-2.5, 10.2, -2.4), toW(-3, 4.6, 3.2), toW(2.5, 5, 3.4)],
  };
}

/** A broken length of the idol: shoulder and upper arm, half sunk where it fell. */
export function idolFragment(cell = 0.24) {
  const S = new Sculpt([-6, -2, -4], [6, 4, 4], cell);
  fill(S, (x, y, z, rough) => {
    let d = Math.max(sect(y - 0.6, z, 2.0, 2.3, 2.6), Math.abs(x + 2.2) - 2.6);
    d = smin(d, cap(x, y, z, -1, 0.8, 0.3, 4.5, 1.0, 1.0, 1.35, 1.1), 0.6);
    // carved armlet
    d = smin(d, cap(x, y, z, 1.6, 0.9, 0.6, 2.4, 0.95, 0.7, 1.45), 0.1);
    if (d > 1.5) return d;
    const j = rough ? 0 : jag(x, y, z, 9);
    d += n3(x * 0.4, y * 0.4, z * 0.4, 31) * 0.35 + n3(x * 1.5, y * 1.5, z * 1.5, 5) * 0.08;
    d = smax(d, -(x + 3.6) + (y - 1) * 0.6 + z * 0.3 + j * 0.6, 0.1);
    d = smax(d, (x - 4.2) + (y - 1) * 0.5 + j * 0.4, 0.1);
    return Math.max(d, -1.7 - y);
  });
  return S;
}
