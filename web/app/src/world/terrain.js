// Shared terrain contract. Every module queries the ground through this object (ctx.terrain).
import { createBaseTerrain, FieldGrid } from './terrainBase.js';
import { shapeSDF, polyBounds } from './plan/geom.js';
import { smoothstep, saturate, clamp } from '../engine/math.js';

export function createTerrain(plan) {
  const base = createBaseTerrain(plan);
  const info = { lock: 0, rock: 0, path: 0 };

  // building footprint index
  const bIdx = new Map(), BC = 32;
  const solids = plan.buildings.filter((b) => !b.underground && !b.features.includes('corbel') && b.foundationY < b.baseY + 0.1 && !(b.tier === 'minor' && b.baseY > plan.G + 20));
  for (const b of solids) {
    const bb = polyBounds(b.footprint);
    for (let i = Math.floor((bb[0] - 8) / BC); i <= Math.floor((bb[2] + 8) / BC); i++) for (let j = Math.floor((bb[1] - 8) / BC); j <= Math.floor((bb[3] + 8) / BC); j++) {
      const k = i * 4096 + j; if (!bIdx.has(k)) bIdx.set(k, []); bIdx.get(k).push(b);
    }
  }
  const buildingSDF = (x, z) => {
    const l = bIdx.get(Math.floor(x / BC) * 4096 + Math.floor(z / BC)); let d = 1e3;
    if (l) for (const b of l) d = Math.min(d, shapeSDF(b, x, z));
    return d;
  };

  // Baked cache over the core area for fast repeated queries.
  let refinement = null;
  const modifiers = [];
  const evalH = (x, z, inf) => {
    let h = base.height(x, z, inf || (refinement ? info : null));
    if (refinement) { const I = inf || info; const r = refinement(x, z, h, I); h = h + (r - h) * (1 - I.lock); }
    for (const m of modifiers) h = m(x, z, h);
    return h;
  };

  const caches = [];
  function bake(x0, z0, size, n) {
    const t = { x0, z0, size, n };
    caches.push(t); fill(t); return t;
  }
  function fill(c) { c.grid = new FieldGrid(c.x0, c.z0, c.size, c.n, (x, z) => evalH(x, z)); }

  const T = {
    waterLevel: plan.waterLevel,
    version: 0,
    /** Regions where terrain surface triangles must be omitted (cave mouths, submerged windows). See plan.terrainHoles. */
    holes: plan.terrainHoles,

    /** Exact ground height. */
    heightAt(x, z) { return evalH(x, z); },
    /** Height plus the cheap generator channels written to out {lock, rock, path}. */
    sample(x, z, out) { out.lock = out.rock = out.path = 0; return evalH(x, z, out); },
    /** Height from the unmodified base generator. */
    baseHeightAt(x, z) { return base.height(x, z); },
    /** Faster approximate height (bilinear from baked grids when available). Use for scattering, AI, audio. */
    heightFast(x, z) {
      for (const c of caches) if (x >= c.x0 && z >= c.z0 && x < c.x0 + c.size && z < c.z0 + c.size) return c.grid.sample(x, z);
      return evalH(x, z);
    },
    normalAt(x, z, e = 1) {
      const hx = T.heightAt(x + e, z) - T.heightAt(x - e, z), hz = T.heightAt(x, z + e) - T.heightAt(x, z - e);
      const l = Math.hypot(hx, 2 * e, hz); return [-hx / l, (2 * e) / l, -hz / l];
    },
    slopeAt(x, z) { return 1 - T.normalAt(x, z)[1]; },
    /** Signed distance to the nearest building footprint in meters (negative inside; 1000 if none nearby). */
    buildingDistance: buildingSDF,
    lakeDistance: (x, z) => base.lakeSDF(x, z),
    waterDepthAt(x, z) { return Math.max(0, plan.waterLevel - T.heightAt(x, z)); },
    isWater(x, z) { return T.heightAt(x, z) < plan.waterLevel; },

    /**
     * Surface masks at (x,z), each 0..1:
     *  water, shore, path, building, forest (Forbidden Forest density), woods (general tree density), rock, lock (plan-constrained), grass
     */
    masksAt(x, z, out = {}) {
      const I = { lock: 0, rock: 0, path: 0 };
      const h = evalH(x, z, I);
      const n = T.normalAt(x, z, 1.5), slope = 1 - n[1];
      const bd = buildingSDF(x, z);
      out.height = h;
      out.water = h < plan.waterLevel ? 1 : 0;
      out.depth = Math.max(0, plan.waterLevel - h);
      out.shore = (1 - smoothstep(0.5, 5, Math.abs(h - plan.waterLevel))) ;
      out.path = I.path;
      out.building = smoothstep(3, -1, bd);
      out.rock = saturate(Math.max(I.rock * smoothstep(0.08, 0.3, slope), smoothstep(0.22, 0.42, slope)));
      const clear = (1 - out.water) * (1 - out.path) * (1 - smoothstep(8, 2, bd)) * (1 - out.rock * 0.9);
      out.forest = base.forestDensity(x, z) * clear;
      let woods = base.woodland(x, z, h) * clear;
      for (const g of plan.groundList) if (g.clearR && Math.hypot(x - g.center[0], z - g.center[1]) < g.clearR) woods *= smoothstep(g.clearR * 0.7, g.clearR, Math.hypot(x - g.center[0], z - g.center[1]));
      out.woods = woods;
      out.lock = I.lock;
      out.slope = slope;
      out.grass = saturate((1 - out.rock) * (1 - out.water) * (1 - out.path) * (1 - out.building) * smoothstep(0.5, 3, h));
      return out;
    },
    forestAt: (x, z) => base.forestDensity(x, z),
    woodsAt: (x, z, h = T.heightAt(x, z)) => base.woodland(x, z, h),

    /** True if the terrain surface should be cut away at this point. */
    isHole(x, y, z) {
      for (const h of T.holes) if (h.contains(x, y, z)) return true;
      return false;
    },

    /**
     * Install a refinement from the terrain workstream: fn(x, z, baseHeight, {lock, rock, path}) -> height.
     * Its effect is attenuated by `lock`, so foundations, pads, paths and streams stay put.
     */
    setRefinement(fn) { refinement = fn; T.invalidate(); },
    /** Unconditional modifier fn(x,z,h)->h. Use sparingly. */
    addModifier(fn) { modifiers.push(fn); T.invalidate(); return () => { modifiers.splice(modifiers.indexOf(fn), 1); T.invalidate(); }; },
    invalidate() { for (const c of caches) if (!c.external) fill(c); T.version++; T.onchange?.(T.version); },

    /** Sample a square grid. Returns Float32Array (n*n), row-major with z as rows. */
    sampleGrid(x0, z0, size, n, fn = T.heightAt) {
      const a = new Float32Array(n * n), s = size / (n - 1);
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) a[j * n + i] = fn(x0 + i * s, z0 + j * s);
      return a;
    },
    /** Register an externally baked height grid for heightFast (finer grids first). */
    addCache(x0, z0, size, n, data) {
      const g = Object.create(FieldGrid.prototype); Object.assign(g, { x0, z0, size, n, cell: size / (n - 1), data });
      const c = { x0, z0, size, n, grid: g, external: true }; caches.push(c); caches.sort((a, b) => a.size - b.size); return c;
    },
    bakeCache: bake,
    raycast(o, d, maxDist = 5000) {
      let t = 0, prev = 0;
      while (t < maxDist) {
        const h = o[1] + d[1] * t - T.heightFast(o[0] + d[0] * t, o[2] + d[2] * t);
        if (h < 0) { let a = prev, b = t; for (let i = 0; i < 12; i++) { const m = (a + b) / 2; if (o[1] + d[1] * m < T.heightAt(o[0] + d[0] * m, o[2] + d[2] * m)) b = m; else a = m; } return [o[0] + d[0] * b, o[1] + d[1] * b, o[2] + d[2] * b]; }
        prev = t; t += clamp(h * 0.6, 0.5, 80);
      }
      return null;
    },
    _base: base,
  };
  return T;
}
