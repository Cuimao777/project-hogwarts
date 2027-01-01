// Runtime grass exclusion. Shapes are stamped into the exclusion channel of the path raster, which
// grass and ground cover both read.
import { clamp } from './util.js';

// Grass vanishes at 0.6 and is untouched below 0.2. A linear ramp wider than the 2 m raster cell
// lets bilinear filtering put the cut exactly on the requested edge.
const RAMP = 5, OUT = 0.6 * RAMP;
const encode = (d) => clamp(0.6 - d / RAMP, 0, 1);

const xz = (p) => (p.length === undefined ? [p.x, p.z] : p.length >= 3 ? [p[0], p[2]] : [p[0], p[1]]);
const segD = (x, z, a, b) => { const dx = b[0] - a[0], dz = b[1] - a[1], l = dx * dx + dz * dz, t = l ? clamp(((x - a[0]) * dx + (z - a[1]) * dz) / l, 0, 1) : 0; return Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t); };
const boundsOf = (P, pad = 0) => { const b = [1e9, 1e9, -1e9, -1e9]; for (const [x, z] of P) { b[0] = Math.min(b[0], x - pad); b[1] = Math.min(b[1], z - pad); b[2] = Math.max(b[2], x + pad); b[3] = Math.max(b[3], z + pad); } return b; };

export function polyDist(P, x, z) {
  let d = 1e9, inside = false;
  for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
    const a = P[j], b = P[i];
    d = Math.min(d, segD(x, z, a, b));
    if (a[1] > z !== b[1] > z && x < ((b[0] - a[0]) * (z - a[1])) / (b[1] - a[1]) + a[0]) inside = !inside;
  }
  return inside ? -d : d;
}

/** Normalise any accepted shape to { bb:[x0,z0,x1,z1], dist(x,z) } with dist < 0 inside. */
export function toShape(s, r) {
  if (Array.isArray(s) || ArrayBuffer.isView(s)) {
    if (typeof s[0] === 'number') s = { center: s, radius: r };
    else s = { polygon: s };
  }
  if (!s || typeof s !== 'object') throw new Error('excludeGrass: expected a shape');
  if (s.polygon || s.points || s.poly) {
    const P = (s.polygon || s.points || s.poly).map(xz);
    if (P.length < 3) throw new Error('excludeGrass: polygon needs at least 3 points');
    return { bb: boundsOf(P), dist: (x, z) => polyDist(P, x, z) };
  }
  if (s.path || s.line) {
    const P = (s.path || s.line).map(xz), hw = (s.width ?? 2) / 2;
    return { bb: boundsOf(P, hw), dist: (x, z) => { let d = 1e9; for (let i = 1; i < P.length; i++) d = Math.min(d, segD(x, z, P[i - 1], P[i])); return d - hw; } };
  }
  if (typeof s.sdf === 'function' || typeof s.test === 'function') {
    const bb = s.bounds || (s.min && s.max ? [...xz(s.min), ...xz(s.max)] : null);
    if (!bb) throw new Error('excludeGrass: sdf/test shapes need bounds [x0, z0, x1, z1]');
    if (s.sdf) return { bb, dist: s.sdf };
    // a boolean test has no distance; probe around the point to estimate one
    const t = s.test;
    return { bb, dist: (x, z) => { const c = t(x, z); for (const e of [0.7, 1.4, 2.2, 3]) for (let a = 0; a < 8; a++) if (!!t(x + Math.cos(a * 0.7854) * e, z + Math.sin(a * 0.7854) * e) !== !!c) return (c ? -1 : 1) * (e - 0.35); return c ? -9 : 9; } };
  }
  if (s.min && s.max) { const a = xz(s.min), b = xz(s.max); s = { ...s, center: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], size: [Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1])], yaw: 0 }; }
  const c = s.center || s.centre || s.pos || s.position;
  if (!c) throw new Error('excludeGrass: unrecognised shape');
  const [cx, cz] = xz(c);
  if (!Number.isFinite(cx) || !Number.isFinite(cz)) throw new Error('excludeGrass: invalid centre');
  if (s.size || s.half) {
    const h = s.half ? xz(s.half) : xz(s.size).map((v) => v / 2), co = Math.cos(s.yaw || 0), si = Math.sin(s.yaw || 0);
    const ex = Math.abs(co) * h[0] + Math.abs(si) * h[1], ez = Math.abs(si) * h[0] + Math.abs(co) * h[1];
    return { bb: [cx - ex, cz - ez, cx + ex, cz + ez], dist: (x, z) => {
      const dx = x - cx, dz = z - cz, lx = Math.abs(dx * co - dz * si) - h[0], lz = Math.abs(dx * si + dz * co) - h[1];
      return Math.hypot(Math.max(lx, 0), Math.max(lz, 0)) + Math.min(Math.max(lx, lz), 0);
    } };
  }
  const R = s.radius ?? s.r ?? r;
  if (!(R >= 0)) throw new Error('excludeGrass: circle needs a radius');
  return { bb: [cx - R, cz - R, cx + R, cz + R], dist: (x, z) => Math.hypot(x - cx, z - cz) - R };
}

export function createExclusion(ctx, land, onChange = () => {}) {
  const P = land.paths, g = P.g, n = P.n;
  const base = P.X.slice(); // exclusion that is always present
  const live = new Map(); let next = 1, dirty = null, pending = false;

  const cells = (bb, m) => [Math.max(0, Math.floor((bb[0] - m - g.x0) / g.cell)), Math.max(0, Math.floor((bb[1] - m - g.z0) / g.cell)), Math.min(n - 1, Math.ceil((bb[2] + m - g.x0) / g.cell)), Math.min(n - 1, Math.ceil((bb[3] + m - g.z0) / g.cell))];
  const touch = (R) => { if (R[2] < R[0] || R[3] < R[1]) return; dirty = dirty ? [Math.min(dirty[0], R[0]), Math.min(dirty[1], R[1]), Math.max(dirty[2], R[2]), Math.max(dirty[3], R[3])] : R.slice(); };
  const paint = (e, clip, into) => {
    const i0 = Math.max(e.R[0], clip[0]), j0 = Math.max(e.R[1], clip[1]), i1 = Math.min(e.R[2], clip[2]), j1 = Math.min(e.R[3], clip[3]);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const x = g.X(i), z = g.Z(j), d = e.dist(x, z) - e.margin;
      if (!(d < OUT)) continue;
      if (e.where && !e.where(x, z, d)) continue;
      const v = encode(d) * e.k, k = j * n + i;
      if (v > into[k]) into[k] = v;
    }
  };
  const entry = (shape, o = {}) => { const margin = o.margin ?? 0.3; return { dist: shape.dist, margin, k: clamp(o.strength ?? 1, 0, 1), where: o.where, R: cells(shape.bb, margin + OUT) }; };
  const flush = () => {
    pending = false;
    if (!dirty) return;
    const [i0, j0, i1, j1] = dirty; dirty = null;
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) P.px[(j * n + i) * 4 + 3] = Math.round(P.X[j * n + i] * 255);
    ctx.gpu.device.queue.writeTexture({ texture: land.ptex, origin: [i0, j0, 0] }, P.px, { offset: (j0 * n + i0) * 4, bytesPerRow: n * 4 }, [i1 - i0 + 1, j1 - j0 + 1, 1]);
    onChange();
  };
  const later = () => { if (!pending) { pending = true; queueMicrotask(flush); } };

  return {
    flush,
    /** Permanent stamp used by the coexistence pass; call flush() afterwards. */
    stamp(shape, o) { const e = entry(shape, o); paint(e, e.R, base); paint(e, e.R, P.X); touch(e.R); },
    add(shape, o) {
      const e = entry(shape, o), id = next++;
      live.set(id, e); paint(e, e.R, P.X); touch(e.R); later();
      return id;
    },
    remove(id) {
      const e = live.get(id); if (!e) return false;
      live.delete(id);
      const [i0, j0, i1, j1] = e.R;
      if (i1 < i0 || j1 < j0) return true;
      for (let j = j0; j <= j1; j++) P.X.set(base.subarray(j * n + i0, j * n + i1 + 1), j * n + i0);
      for (const o of live.values()) paint(o, e.R, P.X);
      touch(e.R); later();
      return true;
    },
    get count() { return live.size; },
  };
}
