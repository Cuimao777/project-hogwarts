// Loads (or regenerates) the baked landscape and exposes CPU + GPU access.
import { Grid, bilin, rasterLines } from './gen/grid.js';
import { LEVELS, FIELDS, CACHE_VERSION } from './layout.js';
import { fetchCache, fingerprint } from './cache.js';
import { makeRefinement } from './refine.js';
import { exclusionShapes, shapeDist } from './gen/ecology.js';
import { LAND_UNIFORMS } from './shared.wgsl.js';
import { tex2D, sstep, clamp } from './util.js';
import { prepareCourses } from './water/index.js';
import { n2 } from './gen/noise.js';

/** Grazed pasture around settlements: no heath, bracken or bog between the houses. */
function tameSettlements(plan, F, L) {
  const V = plan.village, cell = L.size / (L.n - 1);
  const zones = [[V.center[0], V.center[1], V.radius * 0.85, 0.7], [plan.station.center[0], plan.station.center[1], 70, 0.5]];
  for (const p of Object.values(V.landmarks)) zones.push([p[0], p[1], 35, 0.3]);
  for (const [cx, cz, r, lawn] of zones) {
    const R = r * 1.6;
    for (let j = Math.max(0, Math.floor((cz - R - L.z0) / cell)); j <= Math.min(L.n - 1, (cz + R - L.z0) / cell); j++)
      for (let i = Math.max(0, Math.floor((cx - R - L.x0) / cell)); i <= Math.min(L.n - 1, (cx + R - L.x0) / cell); i++) {
        const x = L.x0 + i * cell, z = L.z0 + j * cell, k = j * L.n + i;
        const w = 1 - sstep(r * 0.8, r * 1.35, Math.hypot(x - cx, z - cz) + n2(x / 60, z / 60) * r * 0.3);
        if (w <= 0) continue;
        F.heather[k] *= 1 - w; F.bracken[k] *= 1 - w;
        F.moist[k] = Math.min(F.moist[k], 255 - w * 110);
        F.lawn[k] = Math.max(F.lawn[k], w * lawn * 255);
      }
  }
}

const FIELD_NAMES = ['moist', 'curv', 'ao', 'scree', 'canopy', 'conifer', 'heather', 'bracken', 'forbid', 'lawn', 'rock', 'flow'];

async function loadRaw(ctx) {
  const fp = fingerprint(ctx.terrain);
  if (!ctx.params.has('landnocache')) {
    try {
      const c = await fetchCache(new URL('./cache/terrain.bin', import.meta.url));
      if (c.meta.version === CACHE_VERSION && Math.abs(c.meta.fingerprint - fp) < 4) return c;
      console.warn('[terrain] baked cache is stale; regenerating at reduced quality. Run tools/bake.mjs.');
    } catch (e) { console.warn('[terrain] cache unavailable, regenerating:', e.message); }
  }
  const { generate, sampleBase, QUALITY } = await import('./gen/pipeline.js');
  const { buildFields } = await import('./gen/fields.js');
  const L = { near: { ...LEVELS.near, n: 513 }, mid: { ...LEVELS.mid, n: 513 }, far: { ...LEVELS.far, n: 257 } };
  const F = { mid: { ...FIELDS.mid, n: 257 }, far: { ...FIELDS.far, n: 129 } };
  const W = { plan: ctx.plan, terrain: ctx.terrain, nav: ctx.nav };
  const o = generate(W, L, QUALITY.fallback, (k) => sampleBase(ctx.terrain, L[k]));
  const raw = {};
  for (const l of ['mid', 'far']) { raw[l + '.h'] = o[l].H.data; raw[l + '.d'] = o[l].delta.data; raw[l + '.rock'] = o[l].base.R.data; for (const f of ['flow', 'curv', 'curvL', 'ao', 'sed']) raw[l + '.' + f] = o[l][f]; }
  const fields = buildFields(W, raw, L, F);
  const ref = makeRefinement(o.mid.delta, o.far.delta), nb = sampleBase(ctx.terrain, L.near);
  const out = { meta: { levels: L, fields: F, fallback: true } };
  out['near.h'] = nb.B.fill((x, z, k) => { const b = nb.B.data[k]; return b + (ref(x, z, b) - b) * (1 - nb.K.data[k]); }).data;
  const to8 = (a) => Uint8Array.from(a, (v) => clamp(Math.round(v * 255), 0, 255));
  out['near.rock'] = to8(nb.R.data);
  for (const l of ['mid', 'far']) { out[l + '.h'] = raw[l + '.h']; out[l + '.d'] = raw[l + '.d']; for (const f of FIELD_NAMES) out[l + '.' + f] = to8(fields[l][f]); }
  return out;
}

/** Signed-distance raster of paths, streams and hard exclusions. */
function buildPathRaster(plan, courses) {
  const n = 2048, size = 4096, x0 = -1792, z0 = -1792, range = 32;
  // covers x,z in [-1792, 2304]: grounds, village and most paths
  const g = new Grid(x0 + 1, z0 + 1, size - 2, n);
  const N = n * n, D = new Float32Array(N).fill(99), K = new Float32Array(N), S = new Float32Array(N).fill(99), X = new Float32Array(N);
  const kind = { drive: 1, road: 0.9, street: 1, path: 0.55, track: 0.2 };
  const reach = range * 0.75;
  rasterLines(g, plan.paths.map((p) => ({ pts: p.samples, w: p.width / 2, k: kind[p.kind] ?? 0.5 })), reach, (k, d, L) => { const e = d - L.w; if (e < D[k]) { D[k] = e; K[k] = L.k; } });
  // a path that ends at the foot of the ancient tree peters out before reaching the trunk
  const oak = plan.anchor?.('ancient_tree');
  if (oak) for (let j = Math.floor((oak.pos[2] - 40 - g.z0) / g.cell); j <= (oak.pos[2] + 40 - g.z0) / g.cell; j++) for (let i = Math.floor((oak.pos[0] - 40 - g.x0) / g.cell); i <= (oak.pos[0] + 40 - g.x0) / g.cell; i++) {
    const k = j * n + i; if (D[k] < 20) D[k] += (1 - sstep(12, 36, Math.hypot(g.X(i) - oak.pos[0], g.Z(j) - oak.pos[2]))) * 4;
  }
  rasterLines(g, plan.village.lanes.map((pts) => ({ pts, w: 1.8, k: 0.7 })), reach, (k, d, L) => { const e = d - L.w; if (e < D[k]) { D[k] = e; K[k] = L.k; } });
  const lines = [];
  for (const c of courses) for (let i = 0; i < c.pts.length - 1; i += 4) { const seg = c.pts.slice(i, i + 5); lines.push({ pts: seg.map((p) => { const o = (p.wr - p.wl) / 2; return [p.x - p.dz * o, p.z + p.dx * o]; }), w: (seg[0].wl + seg[0].wr) / 2 }); }
  rasterLines(g, lines, reach, (k, d, L) => { const e = d - L.w; if (e < S[k]) S[k] = e; });
  const stamp = (cx, cz, R, fn) => {
    const i0 = Math.max(0, Math.floor((cx - R - g.x0) / g.cell)), i1 = Math.min(n - 1, Math.ceil((cx + R - g.x0) / g.cell));
    const j0 = Math.max(0, Math.floor((cz - R - g.z0) / g.cell)), j1 = Math.min(n - 1, Math.ceil((cz + R - g.z0) / g.cell));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const v = fn(g.X(i), g.Z(j)), k = j * n + i; if (v > X[k]) X[k] = v; }
  };
  for (const s of exclusionShapes(plan)) {
    if (s.kind !== 'hard' && s.kind !== 'pitch') continue;
    const R = (s.r || Math.hypot(s.hx, s.hz)) + 6;
    stamp(s.x, s.z, R, (x, z) => 1 - sstep(-1, 3, shapeDist(s, x, z)));
  }
  for (const b of plan.buildings) {
    if (b.underground || b.features.includes('corbel') || b.baseY > plan.G + 10) continue;
    const R = Math.hypot(b.size[0], b.size[1]) / 2 + 4;
    stamp(b.center[0], b.center[1], R, (x, z) => 1 - sstep(0.5, 3, plan.geom.shapeSDF(b, x, z)));
  }
  rasterLines(g, [{ pts: plan.railway.points, w: 4 }], 8, (k, d) => { X[k] = Math.max(X[k], 1 - sstep(5, 10, d)); });
  const px = new Uint8Array(N * 4), enc = (d) => clamp(Math.round((d / range + 0.25) * 255), 0, 255);
  for (let k = 0; k < N; k++) { px[k * 4] = enc(D[k]); px[k * 4 + 1] = K[k] * 255; px[k * 4 + 2] = enc(S[k]); px[k * 4 + 3] = X[k] * 255; }
  return { n, size, x0, z0, range, px, g, D, S, X, K };
}

export async function loadLand(ctx) {
  const raw = await loadRaw(ctx);
  const { levels, fields } = raw.meta;
  const G = (L, d) => new Grid(L.x0, L.z0, L.size, L.n, d);
  const H = {}, Dl = {};
  for (const l of ['near', 'mid', 'far']) { H[l] = G(levels[l], raw[l + '.h']); if (raw[l + '.d']) Dl[l] = G(levels[l], raw[l + '.d']); }
  const T = ctx.terrain;
  T.setRefinement(makeRefinement(Dl.mid, Dl.far));

  // Blend the near grid into the mid grid at its border on the CPU so lookups stay single-tap consistent.
  const edge = (g, x, z) => Math.min(x - g.x0, z - g.z0, g.x0 + g.size - x, g.z0 + g.size - z);
  const height = (x, z) => {
    const e0 = edge(H.near, x, z);
    if (e0 > 48) return H.near.at(x, z);
    const h = edge(H.mid, x, z) > 0 ? H.mid.at(x, z) : H.far.at(x, z);
    return e0 > 0 ? h + (H.near.at(x, z) - h) * sstep(0, 48, e0) : h;
  };
  const courses = prepareCourses(ctx.plan, H, height);
  for (const l of ['near', 'mid', 'far']) T.addCache(H[l].x0, H[l].z0, H[l].size, H[l].n, H[l].data);

  const F = { mid: {}, far: {} };
  for (const l of ['mid', 'far']) for (const f of FIELD_NAMES) F[l][f] = raw[l + '.' + f];
  tameSettlements(ctx.plan, F.mid, fields.mid);
  const fm = fields.mid, ff = fields.far, fmi = (fm.n - 1) / fm.size, ffi = (ff.n - 1) / ff.size;
  const field = (name, x, z) => {
    const u = (x - fm.x0) * fmi, v = (z - fm.z0) * fmi;
    if (u > 0 && v > 0 && u < fm.n - 1 && v < fm.n - 1) return bilin(F.mid[name], fm.n, u, v) / 255;
    return bilin(F.far[name], ff.n, (x - ff.x0) * ffi, (z - ff.z0) * ffi) / 255;
  };

  const P = buildPathRaster(ctx.plan, courses);
  const pr = (arr, x, z, def) => (P.g.inside(x, z) ? bilin(arr, P.n, (x - P.g.x0) / P.g.cell, (z - P.g.z0) / P.g.cell) : def);

  // ---- GPU ----
  const gpu = ctx.gpu;
  // Sea stacks are drawn as sculpted meshes; lower the rendered heightfield inside them.
  const renderMid = H.mid.data.slice();
  for (const st of ctx.plan.headland.stacks) {
    const g = H.mid, R = st.radius + 12;
    for (let j = Math.floor((st.center[1] - R - g.z0) / g.cell); j <= (st.center[1] + R - g.z0) / g.cell; j++)
      for (let i = Math.floor((st.center[0] - R - g.x0) / g.cell); i <= (st.center[0] + R - g.x0) / g.cell; i++) {
        const d = Math.hypot(g.X(i) - st.center[0], g.Z(j) - st.center[1]), k = j * g.n + i;
        if (d < R) renderMid[k] = Math.min(renderMid[k], -12 + Math.max(0, d - st.radius) * 0.5);
      }
  }
  const total = H.near.data.length + H.mid.data.length + H.far.data.length;
  const all = new Float32Array(total); all.set(H.near.data, 0); all.set(renderMid, H.near.data.length); all.set(H.far.data, H.near.data.length + H.mid.data.length);
  const hbuf = gpu.createBuffer({ label: 'land.heights', data: all, usage: GPUBufferUsage.STORAGE });

  const FN = fm.n;
  const layers = [];
  for (const l of ['mid', 'far']) for (let a = 0; a < 3; a++) {
    const px = new Uint8Array(FN * FN * 4), src = fields[l].n;
    for (let c = 0; c < 4; c++) {
      const d = F[l][FIELD_NAMES[a * 4 + c]];
      if (src === FN) for (let i = 0; i < FN * FN; i++) px[i * 4 + c] = d[i];
      else { const s = (src - 1) / (FN - 1); for (let j = 0; j < FN; j++) for (let i = 0; i < FN; i++) px[(j * FN + i) * 4 + c] = bilin(d, src, i * s, j * s); }
    }
    layers.push(px);
  }
  const ftex = tex2D(gpu, 'land.fields', FN, FN, layers, { layers: 6 });
  const ptex = tex2D(gpu, 'land.paths', P.n, P.n, P.px);

  const U = new Float32Array(LAND_UNIFORMS.length * 4);
  const ubuf = gpu.createBuffer({ label: 'land.u', size: U.byteLength, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  const set = (name, a, b = 0, c = 0, d = 0) => { const o = LAND_UNIFORMS.indexOf(name) * 4; U[o] = a; U[o + 1] = b; U[o + 2] = c; U[o + 3] = d; };
  ['near', 'mid', 'far'].forEach((l, i) => set('lv' + i, H[l].x0, H[l].z0, 1 / H[l].cell, H[l].n));
  set('off', 0, H.near.data.length, H.near.data.length + H.mid.data.length, 0);
  // texel-centre correct mapping: uv = (p - x0)/size*(n-1)/n + 0.5/n
  const fmap = (L) => { const s = (L.size * FN) / (FN - 1), t = s / FN; return [L.x0 - t / 2, L.z0 - t / 2, 1 / s, t]; };
  set('fld0', ...fmap(fm)); set('fld1', ...fmap(ff));
  set('path', P.x0, P.z0, 1 / P.size, P.range);
  set('tune', 1, 90, 0, 0); set('wind', 1, 1, 0, 0); set('misc', 1, 1, 0, 0); set('lod', 1, 1, 1, 0);
  const upload = () => gpu.write(ubuf, U);
  upload();

  const land = {
    H, F, fields, raw, courses, height, field, U, set, upload, ubuf, hbuf, ftex, ptex, paths: P,
    fview: ftex.createView({ dimension: '2d-array' }),
    pathDist: (x, z) => pr(P.D, x, z, 99), streamDist: (x, z) => pr(P.S, x, z, 99), excluded: (x, z) => pr(P.X, x, z, 0),
    normal(x, z, e = 1) { const hx = height(x + e, z) - height(x - e, z), hz = height(x, z + e) - height(x, z - e), l = Math.hypot(hx, 2 * e, hz); return [-hx / l, (2 * e) / l, -hz / l]; },
    slope(x, z, e = 2) { return Math.hypot(height(x + e, z) - height(x - e, z), height(x, z + e) - height(x, z - e)) / (2 * e); },
    nearRock: G(levels.near, raw['near.rock']),
    bindings() { return [{ type: 'uniform', resource: ubuf }, { type: 'storage', resource: hbuf }, { type: 'textureArray', resource: land.fview }, { type: 'texture', resource: ptex }, { type: 'texture', resource: land.tex.noise }]; },
    /** Rewrite one ecology field layer on the GPU (after scattering adjusts canopy). */
    refreshFields() {
      for (let a = 0; a < 3; a++) {
        const px = layers[a];
        for (let c = 0; c < 4; c++) { const d = F.mid[FIELD_NAMES[a * 4 + c]]; for (let i = 0; i < FN * FN; i++) px[i * 4 + c] = d[i]; }
        gpu.device.queue.writeTexture({ texture: ftex, origin: [0, 0, a] }, px, { bytesPerRow: FN * 4 }, [FN, FN, 1]);
      }
    },
  };
  return land;
}
