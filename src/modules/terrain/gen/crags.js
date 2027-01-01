// Hard rock assembled from convex fracture blocks. Every face is a true plane, so edges stay crisp
// and the distance field is well behaved for meshing and occlusion.

import { ihash3 } from './noise.js';

// Secondary facets: space is cut into irregular cells, each carrying a small tilted offset.
// Offsets ramp across cell borders so the steps stay chamfered and meshable.
const cellH = (i, j, k) => ihash3(i, j, k, 91);
function facetAt(i, j, k, u, v, w) {
  const h = cellH(i, j, k), a = (h & 255) / 255 - 0.5, b = ((h >>> 8) & 255) / 255 - 0.5, c = ((h >>> 16) & 255) / 255 - 0.5, d = (h >>> 24) / 255 - 0.5;
  return a * 1.2 + (u - 0.5) * b * 2.4 + (v - 0.5) * c * 2.0 + (w - 0.5) * d * 2.4;
}
/** Faceted breakup in roughly [-1, 1]. f = 1 / feature size. */
export function fracture(x, y, z, f) {
  let px = (x * 0.8 + z * 0.6 + y * 0.25) * f, py = (y + x * 0.18 - z * 0.1) * f * 1.3, pz = (z * 0.8 - x * 0.6 - y * 0.2) * f;
  py += 0.3 * Math.sin(py * 1.3);
  const j = Math.floor(py), v = py - j;
  const sh = (cellH(j, 7, 3) & 255) / 37;
  px += sh + 0.25 * Math.sin(px * 1.1); pz += sh * 1.7;
  const i = Math.floor(px), k = Math.floor(pz), u = px - i, w = pz - k;
  let d = facetAt(i, j, k, u, v, w);
  const e = 0.14;
  // chamfer toward the nearest neighbour on each axis
  if (u < e || u > 1 - e) { const s = u < e ? -1 : 1, t = 0.5 - Math.min(u, 1 - u) / e * 0.5; d += (facetAt(i + s, j, k, u - s, v, w) - d) * t; }
  if (w < e || w > 1 - e) { const s = w < e ? -1 : 1, t = 0.5 - Math.min(w, 1 - w) / e * 0.5; d += (facetAt(i, j, k + s, u, v, w - s) - d) * t; }
  if (v < e || v > 1 - e) {
    const s = v < e ? -1 : 1, t = 0.5 - Math.min(v, 1 - v) / e * 0.5, sh2 = (cellH(j + s, 7, 3) & 255) / 37;
    const qx = (x * 0.8 + z * 0.6 + y * 0.25) * f + sh2, qz = pz - sh * 1.7 + sh2 * 1.7, qx2 = qx + 0.25 * Math.sin(qx * 1.1);
    const i2 = Math.floor(qx2), k2 = Math.floor(qz);
    d += (facetAt(i2, j + s, k2, qx2 - i2, v - s, qz - k2) - d) * t;
  }
  return d;
}

/** A set of convex polyhedra bucketed on an xz grid. */
export class Crags {
  constructor(x0, z0, x1, z1, cell, pad) {
    this.x0 = x0; this.z0 = z0; this.cell = cell; this.pad = pad;
    this.w = Math.ceil((x1 - x0) / cell) + 1; this.h = Math.ceil((z1 - z0) / cell) + 1;
    this.cells = new Array(this.w * this.h).fill(null);
    this.blocks = []; this.last = null;
  }
  add(b) {
    this.blocks.push(b);
    const r = b.r + this.pad, c = this.cell;
    const i0 = Math.max(0, Math.floor((b.x - r - this.x0) / c)), i1 = Math.min(this.w - 1, Math.floor((b.x + r - this.x0) / c));
    const k0 = Math.max(0, Math.floor((b.z - r - this.z0) / c)), k1 = Math.min(this.h - 1, Math.floor((b.z + r - this.z0) / c));
    for (let k = k0; k <= k1; k++) for (let i = i0; i <= i1; i++) (this.cells[k * this.w + i] ||= []).push(b);
    return b;
  }
  sdf(x, y, z) {
    let best = this.pad; this.last = null;
    const i = Math.floor((x - this.x0) / this.cell), k = Math.floor((z - this.z0) / this.cell);
    if (i < 0 || k < 0 || i >= this.w || k >= this.h) return best;
    const L = this.cells[k * this.w + i]; if (!L) return best;
    for (let n = 0; n < L.length; n++) {
      const b = L[n];
      if (y - b.y1 > best || b.y0 - y > best) continue;
      const dx = x - b.x, dz = z - b.z, lim = b.r + best;
      if (lim < 0 || dx * dx + dz * dz > lim * lim) continue;
      const P = b.p; let d = -1e9;
      for (let q = 0; q < P.length; q += 4) {
        const v = P[q] * x + P[q + 1] * y + P[q + 2] * z - P[q + 3];
        if (v > d) { d = v; if (d >= best) break; }
      }
      if (d < best) { best = d; this.last = b; }
    }
    return best;
  }
  /** Union with filleted junctions, which closes narrow crevices between blocks. */
  smooth(x, y, z, k) {
    let best = this.pad, second = this.pad; this.last = null;
    const i = Math.floor((x - this.x0) / this.cell), kk = Math.floor((z - this.z0) / this.cell);
    if (i < 0 || kk < 0 || i >= this.w || kk >= this.h) return best;
    const L = this.cells[kk * this.w + i]; if (!L) return best;
    for (let n = 0; n < L.length; n++) {
      const b = L[n], lim0 = second;
      if (y - b.y1 > lim0 || b.y0 - y > lim0) continue;
      const dx = x - b.x, dz = z - b.z, lim = b.r + lim0;
      if (lim < 0 || dx * dx + dz * dz > lim * lim) continue;
      const P = b.p; let d = -1e9;
      for (let q = 0; q < P.length; q += 4) {
        const v = P[q] * x + P[q + 1] * y + P[q + 2] * z - P[q + 3];
        if (v > d) { d = v; if (d >= lim0) break; }
      }
      if (d < best) { second = best; best = d; this.last = b; } else if (d < second) second = d;
    }
    // fillet only between the two nearest blocks, so crowded overlaps do not swell
    const h = Math.max(k - (second - best), 0) / k;
    return best - h * h * k * 0.25;
  }
  has(x, z) { const i = Math.floor((x - this.x0) / this.cell), k = Math.floor((z - this.z0) / this.cell); return i >= 0 && k >= 0 && i < this.w && k < this.h && !!this.cells[k * this.w + i]; }
  /** Distance ignoring block bottoms: how deep inside the footprint a point lies. */
  lateral(x, y, z) {
    let best = this.pad;
    const i = Math.floor((x - this.x0) / this.cell), k = Math.floor((z - this.z0) / this.cell);
    if (i < 0 || k < 0 || i >= this.w || k >= this.h) return best;
    const L = this.cells[k * this.w + i]; if (!L) return best;
    for (let n = 0; n < L.length; n++) {
      const b = L[n];
      if (y < b.y0 || y - b.y1 > best) continue;
      const dx = x - b.x, dz = z - b.z, lim = b.r + best;
      if (lim < 0 || dx * dx + dz * dz > lim * lim) continue;
      const P = b.p, end = b.open ? P.length - 4 : P.length; let d = -1e9;
      for (let q = 0; q < end; q += 4) { const v = P[q] * x + P[q + 1] * y + P[q + 2] * z - P[q + 3]; if (v > d) { d = v; if (d >= best) break; } }
      if (d < best) best = d;
    }
    return best;
  }
  /** Normal of the plane bounding the nearest block at this point; returns its distance or 1e9. */
  normal(x, y, z, out) {
    const d = this.sdf(x, y, z), b = this.last;
    if (!b) return 1e9;
    const P = b.p; let m = -1e9, bi = 0;
    for (let q = 0; q < P.length; q += 4) { const v = P[q] * x + P[q + 1] * y + P[q + 2] * z - P[q + 3]; if (v > m) { m = v; bi = q; } }
    out[0] = P[bi]; out[1] = P[bi + 1]; out[2] = P[bi + 2];
    return d;
  }
}

/** Plane builder: each plane passes through a point with the given outward normal. */
export function planes() {
  const a = [];
  const f = (nx, ny, nz, px, py, pz) => { const l = Math.hypot(nx, ny, nz); nx /= l; ny /= l; nz /= l; a.push(nx, ny, nz, nx * px + ny * py + nz * pz); return f; };
  f.done = () => Float64Array.from(a);
  return f;
}

/**
 * A fracture block seated on a cliff face. (x,y,z) lies on the target surface, (fx,fz) points outward.
 * The block spans y-down .. y+h; its front stands `out` proud of the surface.
 */
export function faceBlock(R, x, y, z, fx, fz, o) {
  const tx = -fz, tz = fx;
  const { w, h, down, out = 0, deep, dip = [0, 0], joint = 0, lay = 0.15, chip = 1, tilt = 0.16 } = o;
  const P = planes();
  const pl = (na, nb, nc, a, b, c) => P(fx * na + tx * nb, nc, fz * na + tz * nb, x + fx * a + tx * b, y + c, z + fz * a + tz * b);
  const side = (ang, t, a, b, c = 0) => pl(Math.cos(ang), Math.sin(ang), t, a, b, c);
  const L = () => lay * R.range(0.3, 1.8);
  const kind = R(), ridge = R.range(-0.5, 0.5) * w, sg = R() < 0.5 ? -1 : 1;
  if (kind < 0.5) {
    side(joint + R.range(0.2, 0.6), L(), out, ridge);
    side(joint - R.range(0.2, 0.6), L(), out, ridge);
  } else if (kind < 0.8) {
    side(joint + sg * R.range(0.05, 0.3), L(), out, 0);
    side(joint - sg * R.range(0.45, 0.85), L(), out, -sg * w * R.range(0.15, 0.6));
  } else {
    side(joint + R.range(-0.35, 0.35), L(), out, 0);
    side(joint + R.range(-0.7, 0.7), lay + R.range(0.2, 0.45), out - w * 0.05, ridge, h * R.range(-0.3, 0.5));
  }
  P(dip[0] + R.range(-tilt, tilt) + fx * 0.06, 1, dip[1] + R.range(-tilt, tilt) + fz * 0.06, x, y + h, z);
  // flanks open toward the back so neighbours merge instead of leaving slots
  side(1.25 + R.range(-0.15, 0.25), R.range(0, 0.25), -w * 0.15, w * R.range(0.8, 1.1));
  side(-1.25 - R.range(-0.15, 0.25), R.range(0, 0.25), -w * 0.15, -w * R.range(0.8, 1.1));
  side(Math.PI, -lay, -deep, 0);
  side(Math.PI, 3, -w, 0, h + w * 0.2);
  const hh = Math.max(0.2, h);
  if (R() < 0.85 * chip) side(R.range(-1.2, 1.2), R.range(0.7, 1.6), out - w * R.range(0.1, 0.35) - lay * hh, R.range(-0.6, 0.6) * w, h - Math.min(hh * 0.9, w * R.range(0.15, 0.55)));
  if (R() < 0.55 * chip) side(R.range(-1.4, 1.4), R.range(0.5, 1.3), out - w * 0.4, R.range(-0.9, 0.9) * w, h - Math.min(hh * 0.9, w * R.range(0.1, 0.5)));
  P(0, -1, 0, x, y - down, z); // kept last
  const ca = (out - deep) * 0.5, spread = down * (lay * 1.6 + 0.15);
  return { x: x + fx * ca, z: z + fz * ca, r: Math.hypot(w * 1.2 + deep * 0.8, (deep + out) * 0.5) + spread + down * 0.1,
    y1: y + h + w * 0.8, y0: y - down, p: P.done(), id: R(), bed: R(), open: true };
}

/**
 * A free-standing prism: irregular polygon shaft with a tilted, broken top.
 * r is the radius at height yRef.
 */
export function prism(R, x, z, r, yRef, top, bot, { sides = 6, rot = 0, batter = 0.08, dip = [0, 0], elong = 1, chip = 2, jit = 0.2, leanX = 0, leanZ = 0, tilt = 0.12, cuts = 0, cutK = 1 } = {}) {
  const P = planes();
  P(dip[0] + R.range(-tilt, tilt), 1, dip[1] + R.range(-tilt, tilt), x, top, z);
  const cr = Math.cos(rot), sr = Math.sin(rot);
  let maxB = 0;
  const rad = (nx, nz) => { const u = nx * cr + nz * sr, v = -nx * sr + nz * cr; return r / Math.hypot(u, v / elong); };
  for (let i = 0; i < sides; i++) {
    const a = rot + ((i + R.range(-0.28, 0.28)) / sides) * Math.PI * 2, nx = Math.cos(a), nz = Math.sin(a);
    const rr = rad(nx, nz) * (1 + R.range(-jit, jit));
    const b = batter * R.range(0.3, 1.7); maxB = Math.max(maxB, b);
    P(nx, b + nx * leanX + nz * leanZ, nz, x + nx * rr, yRef, z + nz * rr);
  }
  for (let i = 0; i < cuts; i++) {
    const a = R() * 6.283, nx = Math.cos(a), nz = Math.sin(a), k = rad(nx, nz) * R.range(0.9, 1.05);
    P(nx, R.range(0.15, 0.4) * cutK + nx * leanX + nz * leanZ, nz, x + nx * k, yRef + (top - yRef) * R.range(0, 0.5), z + nz * k);
  }
  for (let i = 0; i < chip; i++) {
    const a = R() * 6.283, nx = Math.cos(a), nz = Math.sin(a), k = rad(nx, nz) * R.range(0.7, 0.95);
    P(nx, R.range(0.8, 1.8), nz, x + nx * k, top - r * R.range(0.05, 0.35), z + nz * k);
  }
  P(0, -1, 0, x, bot, z);
  const spread = Math.max(0, yRef - bot) * (maxB + Math.hypot(leanX, leanZ));
  return { x, z, r: r * (1 + jit) * 1.5 + spread, y1: top + r * 0.9, y0: bot, p: P.done(), id: R(), bed: R(), open: true };
}
