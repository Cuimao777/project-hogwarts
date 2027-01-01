// After every other module has built its structures, make room for them: fell trees standing in
// buildings, bridges and sight lines, keep ground cover off floors, and draw rock back from stairs.
import { n2 } from './gen/noise.js';
import { sstep, clamp } from './util.js';
import { edt } from './gen/mesher.js';
import { toShape } from './exclude.js';

const CELL = 16;
const key = (i, j) => (i + 2048) * 4096 + j + 2048;

/** Signed horizontal distance from (x,z) to a collider footprint. */
export function footDist(c, x, z) {
  const dx = x - c.center[0], dz = z - c.center[2];
  if (c.type === 'cylinder' || c.type === 'sphere') return Math.hypot(dx, dz) - c.radius;
  const lx = Math.abs(dx * c.cos - dz * c.sin) - c.half[0], lz = Math.abs(dx * c.sin + dz * c.cos) - c.half[2];
  return Math.hypot(Math.max(lx, 0), Math.max(lz, 0)) + Math.min(Math.max(lx, lz), 0);
}
const topAt = (c, x, z) => {
  if (c.type !== 'ramp') return c.max[1];
  const lx = (x - c.center[0]) * c.cos - (z - c.center[2]) * c.sin;
  return c.min[1] + clamp((lx + c.half[0]) / (2 * c.half[0]), 0, 1) * 2 * c.half[1];
};
const halfMin = (c) => (c.half ? Math.min(c.half[0], c.half[2]) : c.radius);
const area = (c) => (c.half ? 4 * c.half[0] * c.half[2] : Math.PI * c.radius * c.radius);

class Index {
  constructor() { this.m = new Map(); this.n = 0; }
  add(c, pad = 0) {
    this.n++;
    for (let i = Math.floor((c.min[0] - pad) / CELL); i <= Math.floor((c.max[0] + pad) / CELL); i++)
      for (let j = Math.floor((c.min[2] - pad) / CELL); j <= Math.floor((c.max[2] + pad) / CELL); j++) { const k = key(i, j); let l = this.m.get(k); if (!l) this.m.set(k, (l = [])); l.push(c); }
  }
  at(x, z) { return this.m.get(key(Math.floor(x / CELL), Math.floor(z / CELL))); }
}

export function coexist(ctx, M) {
  const t0 = performance.now();
  const { land, forest, rocks, cover } = M;
  const world = ctx.collision?.world;
  const stats = { colliders: 0, trees: 0, rocks: 0, reeds: 0, views: 0, cliffVerts: 0 };
  const cols = [];
  if (world) for (const c of world.colliders.values()) {
    if (c.owner === ctx.id || c.dynamic || !c.enabled || !(c.layer & 9)) continue;
    if (String(c.tag || '').startsWith('terrain:')) continue;
    if ((c.max[0] - c.min[0]) * (c.max[2] - c.min[2]) > 40000) continue;
    const g = land.height(c.center[0], c.center[2]);
    if (c.max[1] < g - 3 && c.max[1] < -2) continue; // drowned or buried
    if (c.max[1] < g - 6) continue;
    cols.push(c);
  }
  stats.colliders = cols.length;

  // ---- spatial index of structures near the ground ----
  const idx = new Index();
  for (const c of cols) idx.add(c, 4);
  /** True when a structure occupies the column (x,z) within r metres, between y0 and y1. */
  land.built = (x, z, r = 0, y0 = -1e9, y1 = 1e9) => {
    const l = idx.at(x, z); if (!l) return false;
    for (const c of l) if (c.max[1] > y0 && c.min[1] < y1 && footDist(c, x, z) < r) return true;
    return false;
  };

  // ---- trees ----
  const fell = new Set();
  const D = forest.data, TS = 10, S = forest.specList;
  for (const c of cols) {
    const ext = Math.hypot(c.max[0] - c.min[0], c.max[2] - c.min[2]) / 2;
    const thin = halfMin(c) < 0.5;
    forest.query(c.center[0], c.center[2], ext + 8, (t) => {
      if (fell.has(t)) return;
      const k = t * TS, sp = S[D[k + 5]], s = D[k + 3], y = D[k + 1], top = y + sp.H * s * D[k + 9];
      if (c.min[1] > top + 1 || c.max[1] < y - 1) return;
      const r = thin ? sp.r * s + 1.2 : Math.max(sp.r * s + 1.5, sp.crown * s * 0.55);
      if (footDist(c, D[k], D[k + 2]) < r) fell.add(t);
    });
  }

  // ---- sight lines of other teams' viewpoints ----
  const vps = ctx.engine?.viewpoints;
  if (vps) for (const [name, v] of vps) {
    if (name.startsWith('land_') || !v.position || !v.target) continue;
    const a = v.position, b = v.target;
    if (a[1] - land.height(a[0], a[2]) > 60) continue;
    const len = Math.hypot(b[0] - a[0], b[2] - a[2]); if (len < 1) continue;
    const own = !!ctx.plan.viewpoints?.[name];
    const reach = Math.min(len, own ? 30 : 120);
    const before = fell.size;
    for (let d = 0; d <= reach; d += 4) {
      const u = d / len, x = a[0] + (b[0] - a[0]) * u, y = a[1] + (b[1] - a[1]) * u, z = a[2] + (b[2] - a[2]) * u;
      const w = 2.5 + d * 0.22;
      forest.query(x, z, w + 12, (t, dist) => {
        const k = t * TS, sp = S[D[k + 5]], s = D[k + 3], ty = D[k + 1], top = ty + sp.H * s * D[k + 9];
        if (y > top + 1.5) return;
        if (dist < w + sp.crown * s * 0.8) fell.add(t);
      });
    }
    if (fell.size > before) stats.views++;
  }
  stats.trees = forest.remove([...fell]);

  // ---- boulders and reeds ----
  stats.rocks = rocks.removeWhere((x, y, z, r) => land.built(x, z, Math.min(3.5, r), y - r, y + r * 1.5));
  if (cover) {
    stats.reeds = cover.removeReeds((x, y, z) => land.built(x, z, 3, y - 2, y + 6));
    cover.reset();
  }

  // ---- grass: keep it out from under structures and paving ----
  const X = land.exclusion;
  if (X) {
    stats.grassStamps = 0;
    for (const c of cols) {
      const tag = String(c.tag || ''), castle = /^castle/.test(tag) || /^_?(wip_)?castle/.test(String(c.owner || ''));
      const bb = [c.min[0], c.min[2], c.max[0], c.max[2]], dist = (x, z) => footDist(c, x, z);
      if (castle) {
        // every piece of castle masonry that meets the ground, however thin; tested per cell so that
        // long walls and terraces on slopes are covered along their whole length
        if (area(c) < 0.5) continue;
        const tall = c.max[1] - c.min[1] > 4;
        X.stamp({ bb, dist }, { margin: /steps/.test(tag) ? 0.8 : tall ? 1.0 : 0.5, where: (x, z) => { const gy = land.height(x, z); return c.min[1] < gy + 1.5 && topAt(c, x, z) > gy - 0.6; } });
        stats.grassStamps++;
        continue;
      }
      if (halfMin(c) < 0.7 || area(c) < 4) continue;
      const gy = land.height(c.center[0], c.center[2]);
      if (c.min[1] > gy + 1.5 || c.max[1] < gy - 0.5) continue;
      X.stamp({ bb, dist }, { margin: 0 });
    }
    try { stats.courts = excludeCourts(ctx, X, cols); } catch (e) { console.warn('[terrain] court exclusion failed', e); }
    X.flush();
  }

  // ---- rock ----
  if (!ctx.params.has('noretract')) stats.cliffVerts = retractRock(ctx, land, rocks, cols);
  stats.ms = Math.round(performance.now() - t0);
  return stats;
}

// Outline of the outer ward's enclosure, used only if the castle's own paving fields are unavailable.
const FALLBACK_COURTS = { outer_ward: [[284, -14], [296, -2], [292, 14], [284, 27], [281, 36], [273, 50], [254, 56], [228, 14], [232, 10]] };

/** Castle paving carries no colliders, so read the paved region of each court from the castle build. */
function excludeCourts(ctx, X, cols) {
  let svc = null; try { svc = ctx.services.get('castle'); } catch { /* not loaded */ }
  if (!svc || svc.placeholder) return 0;
  const list = globalThis.__castle?.C?.courts?.list;
  let n = 0;
  if (Array.isArray(list)) for (const K of list) {
    if (!K?.fld || typeof K.sample !== 'function' || !(K.ext > 0)) continue;
    // rebuild a true distance field from the paved mask
    const cs = 1, R = Math.ceil(K.ext * 1.42) + 4, W = Math.ceil((2 * R) / cs), x0 = K.cx - R, z0 = K.cz - R, m = new Uint8Array(W * W);
    let any = 0;
    for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) if (K.sample(K.fld, x0 + i * cs, z0 + j * cs) > 0) { m[j * W + i] = 1; any++; }
    if (!any) continue;
    const D = edt(m, W, W);
    const dist = (x, z) => {
      const fx = clamp((x - x0) / cs, 0, W - 1.001), fz = clamp((z - z0) / cs, 0, W - 1.001), i = fx | 0, j = fz | 0, u = fx - i, v = fz - j, q = j * W + i;
      return ((D[q] * (1 - u) + D[q + 1] * u) * (1 - v) + (D[q + W] * (1 - u) + D[q + W + 1] * u) * v) * cs;
    };
    X.stamp({ bb: [x0, z0, x0 + 2 * R, z0 + 2 * R], dist }, { margin: 0.6 });
    n++;
  }
  if (!n && cols.some((c) => /^castle/.test(String(c.tag || '')))) for (const c of ctx.plan.courtyards || []) {
    const ring = FALLBACK_COURTS[c.id];
    X.stamp(toShape(ring ? { polygon: ring } : { center: c.center, radius: c.radius * 1.3 }), { margin: 0.6 });
    n++;
  }
  return n;
}

/**
 * Draw sculpted rock back behind stairs, terraces and towers that other teams hung on the crag.
 * Offsets live on a shared lattice so chunk seams and both LODs move together.
 */
function retractRock(ctx, land, rocks, cols) {
  const chunks = (rocks.shells || []).filter((s) => s.region === 'castle' || s.region === 'gorge');
  if (!chunks.length) return 0;
  const zones = [];
  for (const c of cols) {
    const tag = String(c.tag || ''), [x, , z] = c.center;
    if (x < -260 || x > 380 || z < -530 || z > 150) continue;
    if (/^(shell|int|halls)/.test(tag) || /harbour/.test(tag)) continue;
    const h = c.max[1] - c.min[1];
    const walk = c.type === 'ramp' || /step|stair/.test(tag);
    const deck = /terrace|bridge/.test(tag) || (c.half && h < 2.5 && halfMin(c) > 1.2);
    const tower = c.type === 'cylinder' && c.radius >= 3 && h > 15;
    if (!walk && !deck && !tower) continue;
    if (tower) zones.push({ c, kind: 2, pad: 1.5, y0: c.min[1], y1: c.max[1] + 2 });
    else if (walk) zones.push({ c, kind: 0, pad: 1.6, y0: c.min[1] - 3, y1: c.max[1] + 5 });
    else zones.push({ c, kind: 1, pad: 1.2, y0: c.max[1] - 9, y1: c.max[1] + 4 });
  }
  if (!zones.length) return 0;
  const zi = new Index();
  for (const q of zones) { q.min = q.c.min; q.max = q.c.max; zi.add(q, 8); }

  // > 0 inside a keep-out volume, fading to 0 over `soft` metres outside it
  const soft = 4;
  const weight = (x, y, z) => {
    const l = zi.at(x, z); if (!l) return 0;
    let w = 0;
    for (const q of l) {
      if (y < q.y0 - soft * 2 || y > q.y1 + soft) continue;
      const d = footDist(q.c, x, z) - q.pad; if (d > soft) continue;
      let y0 = q.y0, y1 = q.y1;
      if (q.kind === 0) { const t = topAt(q.c, x, z); y0 = Math.min(t, q.c.min[1] + (q.c.type === 'ramp' ? 99 : 0)) - 3; y1 = t + 5; }
      if (q.kind === 2) y0 = Math.max(q.y0, land.height(x, z) + 4);
      const below = Math.max(0, y0 - y) / (q.kind === 1 ? 8 : 5), above = Math.max(0, y - y1) / soft;
      const e = Math.max(Math.max(0, d) / soft, below, above);
      const v = 1 - sstep(0, 1, e);
      if (v > w) { w = v; if (w >= 1) break; }
    }
    return w;
  };

  // inward direction and reach per 2 m column
  const colCache = new Map();
  const column = (x, z) => {
    const i = Math.round(x / 2), j = Math.round(z / 2), k = key(i, j);
    let c = colCache.get(k); if (c) return c;
    const px = i * 2, pz = j * 2, e = 6;
    let gx = land.height(px + e, pz) - land.height(px - e, pz), gz = land.height(px, pz + e) - land.height(px, pz - e);
    const l = Math.hypot(gx, gz) || 1; gx /= l; gz /= l;
    colCache.set(k, (c = [gx, gz])); return c;
  };
  const lat = new Map();
  const L = 1.5;
  const latW = (i, j, k) => {
    const id = ((i + 1024) * 2048 + (k + 1024)) * 256 + (j + 64);
    let w = lat.get(id); if (w === undefined) { w = weight(i * L, j * L, k * L); lat.set(id, w); }
    return w;
  };
  const sampleW = (x, y, z) => {
    const fx = x / L, fy = y / L, fz = z / L, i = Math.floor(fx), j = Math.floor(fy), k = Math.floor(fz), u = fx - i, v = fy - j, w = fz - k;
    const a = latW(i, j, k) * (1 - u) + latW(i + 1, j, k) * u, b = latW(i, j + 1, k) * (1 - u) + latW(i + 1, j + 1, k) * u;
    const c = latW(i, j, k + 1) * (1 - u) + latW(i + 1, j, k + 1) * u, d = latW(i, j + 1, k + 1) * (1 - u) + latW(i + 1, j + 1, k + 1) * u;
    return (a * (1 - v) + b * v) * (1 - w) + (c * (1 - v) + d * v) * w;
  };

  let moved = 0;
  for (const sh of chunks) for (const lod of sh.lods) {
    const bb = lod.mesh.bounds;
    if (!zones.some((q) => q.max[0] > bb.min[0] - 8 && q.min[0] < bb.max[0] + 8 && q.max[2] > bb.min[2] - 8 && q.min[2] < bb.max[2] + 8)) continue;
    const F = new Float32Array(lod.geo.vertices); let any = 0;
    for (let i = 0; i < lod.geo.vertexCount; i++) {
      const o = i * 16, x = F[o], y = F[o + 1], z = F[o + 2];
      if (!zi.at(x, z)) continue;
      const w = sampleW(x, y, z); if (w < 0.01) continue;
      const [gx, gz] = column(x, z);
      // distance back to just inside the heightfield
      let t = 0;
      while (t < 16 && land.height(x + gx * t, z + gz * t) < y) t += 0.5;
      if (t <= 0) continue;
      const keep = 0.6 + 0.8 * (n2(x / 7 + y / 9, z / 7) * 0.5 + 0.5);
      const m = Math.max(0, t - keep) * w;
      if (m < 0.02) continue;
      F[o] = x + gx * m; F[o + 2] = z + gz * m; any++;
    }
    if (any) { ctx.gpu.write(lod.mesh.vbuf, F, 0, lod.geo.vertexCount * 64); moved += any; }
  }
  return moved;
}
