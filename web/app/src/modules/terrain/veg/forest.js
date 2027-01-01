// Tree rendering: variants, LODs, impostors, spatial index.
import { Geo, mipCount, tex2D } from '../util.js';
import { SPECIES, SPECIES_IDS } from './species.js';
import { growTree, meshTree } from './treeGen.js';
import { drawLeafTiles, leafMips, LEAF, LEAF_VERSION } from './leafTex.js';
import { generateBark } from './barkTex.js';
import { TREE_CODE, packSpecies, LOD_CLASSES, FADE } from './treeShader.js';
import { TREE_COMMON2, TREE_VERTEX, TREE_ALPHA, TREE_SURFACE, TREE_SHADE } from './treeHooks.js';
import { bakeImpostors } from './impostor.js';
import { IMP_CODE, IMP_VERTEX, IMP_ALPHA, IMP_SURFACE } from './impostorShader.js';
import { chutes } from '../gen/chute.js';
import { scatterTrees, bakeCanopy, TREE_STRIDE as TS } from './scatter.js';
import { hashString } from '../../../engine/pack.js';

export const HEROES = [
  { id: 'ancient_tree', name: 'The Elder Oak', base: 'elder', anchor: 'ancient_tree', clear: 48, seed: 12, over: { H: 54, r: 3.8, crown: 32, card: 4.4, leaf: LEAF.giant, limbs: 11, trunk: 0.26, skirt: 12, roots: 10, gnarl: 0.5, maxCards: 6500, hero: true, hang: 0.05, angle: 1.15, levels: 4, density: 1.8, dome: [0.6, 0.38], lean: 0.02, col: ['#84964a', '#56623a', '#8c6e3e', '#765238'] } },
  { id: 'beech_tree', name: 'The Lakeside Beech', base: 'beech', anchor: 'beech_tree', clear: 16, seed: 21, over: { H: 26, r: 1.3, crown: 14, card: 3.0, leaf: LEAF.giant2, limbs: 8, trunk: 0.2, skirt: 4.5, roots: 6, maxCards: 4400, hero: true, angle: 1.15, gnarl: 0.18, levels: 3, density: 1.9 } },
  { id: 'giant_pine', name: 'Grandmother Pine', base: 'scots_pine', at: [905, -330], clear: 14, seed: 5, over: { H: 30, r: 1.0, crown: 9, card: 3.2, maxCards: 1600, hero: true } },
  { id: 'hollow_yew', name: 'The Hollow Yew', base: 'yew', at: [-1010, -640], clear: 22, seed: 11, over: { H: 24, r: 2.8, crown: 15, card: 3.8, roots: 8, maxCards: 3000, hero: true, hang: 0.06, density: 1.8 } },
  { id: 'watch_oak', name: 'Gallowglass Oak', base: 'elder', at: [-1700, -180], clear: 28, seed: 31, over: { H: 40, r: 2.6, crown: 18, card: 4.2, leaf: LEAF.giant, roots: 8, maxCards: 4000, hero: true, trunk: 0.38, skirt: 11, hang: 0.06, density: 1.7 } },
];

export async function loadLeafAtlas(gpu) {
  const N = 512, cnt = Object.keys(LEAF).length, mips = mipCount(N);
  let levels;
  try {
    const { fetchCache } = await import('../cache.js');
    const c = await fetchCache(new URL('../cache/leaves.bin', import.meta.url));
    if (c.meta.count !== cnt || c.meta.version !== LEAF_VERSION) throw new Error('stale');
    levels = Array.from({ length: mips }, (_, l) => c['m' + l]);
  } catch {
    const chains = drawLeafTiles(N).map((t) => leafMips(t, N, 1.04));
    levels = chains[0].map((m, l) => { const d = new Uint8Array(m.length * cnt); chains.forEach((c, i) => d.set(c[l], i * m.length)); return d; });
  }
  const tex = tex2D(gpu, 'land.leaves', N, N, null, { layers: cnt, mips });
  levels.forEach((d, l) => { const s = N >> l; gpu.device.queue.writeTexture({ texture: tex, mipLevel: l }, d, { bytesPerRow: s * 4, rowsPerImage: s }, [s, s, cnt]); });
  return tex.createView({ dimension: '2d-array' });
}

export async function createForest(ctx, land, shadowTex) {
  const gpu = ctx.gpu;
  const [leafView, bark] = await Promise.all([loadLeafAtlas(gpu), generateBark(gpu, 512, ctx.background)]);

  // ---- species & variants ----
  const specList = SPECIES_IDS.map((k) => ({ id: k, ...SPECIES[k] }));
  const heroes = HEROES.map((h) => {
    const a = h.anchor ? ctx.plan.anchor(h.anchor) : null;
    let x = a ? a.pos[0] : h.at[0], z = a ? a.pos[2] : h.at[1];
    if (!a) for (let t = 0; t < 200; t++) { const px = h.at[0] + Math.cos(t) * t * 3, pz = h.at[1] + Math.sin(t) * t * 3; if (land.slope(px, pz, 8) < 0.3 && land.pathDist(px, pz) > 15 && land.streamDist(px, pz) > 20 && land.height(px, pz) > 5) { x = px; z = pz; break; } }
    specList.push({ ...SPECIES[h.base], ...h.over, mayBloom: 0, id: h.id, name: h.name, variants: 0 });
    return { ...h, x, z, si: specList.length - 1 };
  });
  const specBuf = gpu.createBuffer({ label: 'land.species', data: packSpecies(specList), usage: GPUBufferUsage.STORAGE });

  const variants = [], variantsOf = specList.map(() => []);
  specList.forEach((S, si) => {
    for (let v = 0; v < S.variants; v++) {
      const over = v === 1 ? { H: S.H * 1.1, crown: S.crown * 0.85, lean: 0.08 } : v === 2 ? { H: S.H * 0.85, crown: S.crown * 1.15, lean: 0.12, gnarl: (S.gnarl || 0) * 1.3 } : {};
      const T = growTree(S, 1000 + si * 101 + v * 7, over);
      variantsOf[si].push(variants.length); variants.push({ si, S, T });
    }
  });

  const common = [...land.bindings(), { type: 'storage', resource: specBuf }, { type: 'textureArray', resource: leafView }];
  const treeShader = await ctx.renderer.createShader({ name: 'land.tree', code: land.adapt(TREE_CODE + TREE_COMMON2), vertex: TREE_VERTEX, surface: TREE_SURFACE, alpha: TREE_ALPHA, shade: TREE_SHADE,
    bindings: [...common, { type: 'textureArray', resource: bark.A }, { type: 'textureArray', resource: bark.B }, { type: 'texture', resource: shadowTex }] });
  if (treeShader.failed) throw new Error('tree shader failed');
  const mat = ctx.materials.register('terrain_tree', { color: [1, 1, 1], roughness: 0.8, shader: treeShader, renderClass: 'cutout', doubleSided: true, foliage: true, alphaCutoff: 0.5, snow: 0, wet: 0 });
  const mats = { bark: mat, leaf: mat };

  for (const v of variants) {
    v.geos = [0, 1, 2].map((l) => meshTree(v.T, l, mats).build());
    const { lo, hi } = v.T;
    v.center = [0, (Math.max(lo[1], 0) + hi[1]) / 2, 0];
    const rx = Math.max(-lo[0], hi[0], -lo[2], hi[2]);
    v.radius = Math.max(rx, (hi[1] - Math.max(lo[1], 0)) / 2) * 1.02;
    v.deciduous = !v.S.pheno[3] && !v.S.dead;
  }
  const imp = await bakeImpostors(gpu, leafView, variants.map((v) => ({ geo: v.geos[0], center: v.center, radius: v.radius, deciduous: v.deciduous })));
  const info = new Float32Array(variants.length * 8);
  variants.forEach((v, i) => info.set([...v.center, v.radius, v.deciduous ? 1 : 0, 0, 0, 0], i * 8));
  const infoBuf = gpu.createBuffer({ data: info, usage: GPUBufferUsage.STORAGE });
  const impShader = await ctx.renderer.createShader({ name: 'land.impostor', code: land.adapt(IMP_CODE), vertex: IMP_VERTEX, surface: IMP_SURFACE, alpha: IMP_ALPHA, shade: TREE_SHADE,
    bindings: [...common, { type: 'textureArray', resource: imp.A }, { type: 'textureArray', resource: imp.B }, { type: 'texture', resource: shadowTex }, { type: 'textureArray', resource: imp.D }, { type: 'storage', resource: infoBuf }] });
  if (impShader.failed) throw new Error('impostor shader failed');
  const impMat = ctx.materials.register('terrain_tree_imp', { color: [1, 1, 1], roughness: 0.8, shader: impShader, renderClass: 'cutout', doubleSided: true, foliage: true, alphaCutoff: 0.5, snow: 0, wet: 0 });
  const q = new Geo(4, 6); q.mat = impMat;
  q.v(-1, -1, 0, 0, 0, 1); q.v(1, -1, 0, 0, 0, 1); q.v(1, 1, 0, 0, 0, 1); q.v(-1, 1, 0, 0, 0, 1); q.quad(0, 1, 2, 3);
  const quad = ctx.scene.createMesh(q.build(), { name: 'tree_impostor' });

  // ---- scatter ----
  const density = +(ctx.params.get('treedensity') || 1);
  if (land.ledgesP) land.ledges = await land.ledgesP;
  const plant = () => scatterTrees(ctx, land, variantsOf, { density, heroes, ledges: land.ledges || [] });
  let sc;
  if (ctx.params.has('notrees')) sc = { data: new Float32Array(0), count: 0, trees: 0 };
  else if (ctx.cache && !ctx.params.has('landnocache')) {
    const L = land.ledges || [], probe = [];
    for (let i = 0; i < 64; i++) probe.push(land.height(i * 97 - 3000, ((i * 37) % 64) * 91 - 2900));
    const sig = hashString(JSON.stringify([density, land.raw?.meta, heroes.map((h) => [h.x, h.z, h.clear]), variantsOf, L.length, L[0], L[L.length >> 1], L[L.length - 1], probe]));
    sc = await ctx.cache.get('trees', () => { const r = plant(); return { ...r, data: r.data.slice() }; },
      { scope: ['modules/terrain/veg/scatter.js', 'modules/terrain/data.js', 'modules/terrain/rocks.js', 'modules/terrain/cache', 'world'], sig,
        check: (r) => r?.data instanceof Float32Array && r.count > 0 && r.data.length === r.count * TS && r.trees <= r.count });
  } else sc = plant();
  const D = sc.data;
  if (sc.count) bakeCanopy(land, sc);

  // size classes share bounds so that mesh and impostor batches hand over at exactly the same distance
  const classes = LOD_CLASSES.map((c) => ({ ...c }));
  const clsOf = specList.map((S) => classes.findIndex((c) => c.test(S)));
  const byVar = variants.map(() => []), byCls = classes.map(() => []);
  for (let i = 0; i < sc.count; i++) { byVar[D[i * TS + 6]].push(i); byCls[clsOf[D[i * TS + 5]]].push(i); }
  const fill = (b, list, w) => {
    const F = b.data; let o = b.dataOffset;
    for (const i of list) {
      const k = i * TS, s = D[k + 3], c = Math.cos(D[k + 4]) * s, n = Math.sin(D[k + 4]) * s;
      F[o] = c; F[o + 1] = 0; F[o + 2] = n; F[o + 3] = D[k]; F[o + 4] = 0; F[o + 5] = s * D[k + 9]; F[o + 6] = 0; F[o + 7] = D[k + 1]; F[o + 8] = -n; F[o + 9] = 0; F[o + 10] = c; F[o + 11] = D[k + 2];
      F[o + 16] = D[k + 5]; F[o + 17] = D[k + 7]; F[o + 18] = D[k + 8]; F[o + 19] = D[k + 6];
      o += 24;
    }
    b.markDirty(0, list.length);
  };
  const batches = [], impSlot = new Int32Array(sc.count), gone = new Uint8Array(sc.count);
  // Mesh trees live in small dynamic batches refilled around the camera; impostors cover the world.
  const NEAR_R = 480, STEP = 40;
  // capacity per variant from the densest neighbourhood
  const coarse = new Map();
  for (let i = 0; i < sc.count; i++) { const k = (Math.floor(D[i * TS] / 512) + 64) * 256 + Math.floor(D[i * TS + 2] / 512) + 64; let m = coarse.get(k); if (!m) coarse.set(k, (m = new Uint32Array(variants.length))); m[D[i * TS + 6]]++; }
  const peak = new Uint32Array(variants.length);
  for (const k of coarse.keys()) for (let v = 0; v < variants.length; v++) { let s = 0; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const m = coarse.get(k + a * 256 + b); if (m) s += m[v]; } if (s > peak[v]) peak[v] = s; }
  const near = variants.map((v, i) => {
    if (!byVar[i].length) return null;
    const C = classes[clsOf[v.si]];
    const b = ctx.scene.addInstances(v.geos.map((g, l) => ({ mesh: ctx.scene.createMesh(g, { name: `tree_${v.S.id}_${l}` }), distance: C.d[l] })), { name: 'trees_' + v.S.id, capacity: Math.min(byVar[i].length, peak[i] + 16), count: 0, dynamic: true, bounds: C.b, shadowDistance: C.shadow, maxDistance: C.d[2], shelter: false });
    v.geos = null; batches.push(b); return b;
  });
  classes.forEach((C, ci) => {
    const list = byCls[ci]; if (!list.length) return;
    const b = ctx.scene.addInstances(quad, { name: 'tree_imp_' + C.name, count: list.length, bounds: C.b, minDistance: C.d[2] * (1 - FADE) - 2, maxDistance: C.far, shadowDistance: C.shadow * 1.6, castShadow: C.name !== 'shrub' });
    b.cls = C; fill(b, list); batches.push(b);
    list.forEach((t, i) => { impSlot[t] = i; }); C.batch = b;
  });

  // ---- heroes ----
  for (const h of heroes) {
    const S = specList[h.si], T = growTree(S, h.seed);
    const y = ctx.terrain.heightAt(h.x, h.z);
    h.y = y; h.T = T; h.height = Math.round(T.H); h.radius = S.r;
    // lay the roots along the slope they stand on
    const yaw = S.dome ? 0 : h.seed, cy = Math.cos(yaw), sy = Math.sin(yaw);
    for (const b of T.branches) if (b.root) b.pts.forEach((p, i) => { p[1] += (land.height(h.x + cy * p[0] + sy * p[2], h.z - sy * p[0] + cy * p[2]) - y) * Math.min(1, i / 4); });
    const lods = [0, 1, 2].map((l) => ({ mesh: meshTree(T, l, mats).build(), distance: [160, 500, 6000][l] }));
    batches.push(ctx.scene.addInstances(lods, { name: 'hero_' + h.id, instances: [{ position: [h.x, y - 0.3, h.z], rotation: yaw, params: [h.si, 0.5, 0, 0] }], shadowDistance: 1200, shelter: false }));
    ctx.collision?.addCylinder([h.x, y - 2, h.z], S.r * 1.05, S.H * 0.4, { tag: 'terrain:tree', surface: 'wood' });
  }

  // ---- spatial index ----
  const CELL = 32, grid = new Map();
  for (let i = 0; i < sc.count; i++) { const k = (Math.floor(D[i * TS] / CELL) + 512) * 1024 + Math.floor(D[i * TS + 2] / CELL) + 512; let l = grid.get(k); if (!l) grid.set(k, (l = [])); l.push(i); }
  const query = (x, z, r, fn) => {
    for (let i = Math.floor((x - r) / CELL); i <= Math.floor((x + r) / CELL); i++) for (let j = Math.floor((z - r) / CELL); j <= Math.floor((z + r) / CELL); j++) {
      const l = grid.get((i + 512) * 1024 + j + 512); if (!l) continue;
      for (const t of l) { if (gone[t]) continue; const dx = D[t * TS] - x, dz = D[t * TS + 2] - z, d = Math.sqrt(dx * dx + dz * dz); if (d <= r) fn(t, d); }
    }
  };
  const describe = (t, d) => {
    const k = t * TS, S = specList[D[k + 5]], s = D[k + 3];
    return { id: t, species: S.id, name: S.name, position: [D[k], D[k + 1], D[k + 2]], height: S.H * s * D[k + 9], crownRadius: S.crown * s, trunkRadius: S.r * s, conifer: S.kind !== 'broad', evergreen: !!S.pheno[3], shrub: !!S.shrub, distance: d };
  };

  // ---- streaming of mesh trees ----
  let nearAt = [1e9, 1e9, 1e9], nearLists = variants.map(() => []);
  const stream = (p, force) => {
    if (!force && Math.hypot(p[0] - nearAt[0], p[1] - nearAt[1], p[2] - nearAt[2]) < STEP) return;
    nearAt = [p[0], p[1], p[2]];
    for (const l of nearLists) l.length = 0;
    query(p[0], p[2], NEAR_R, (t, d) => {
      const k = t * TS, C = classes[clsOf[D[k + 5]]];
      if (Math.hypot(d, D[k + 1] - p[1]) < C.d[2] + STEP + 40) nearLists[D[k + 6]].push(t);
    });
    near.forEach((b, i) => { if (!b) return; const l = nearLists[i]; const n = Math.min(l.length, b.capacity); if (n < l.length) l.length = n; b.setCount(n); if (n) fill(b, l); });
  };

  // ---- streamed trunk colliders ----
  let cols = [], colAt = [1e9, 1e9];
  const updateColliders = (p) => {
    if (!ctx.collision || Math.hypot(p[0] - colAt[0], p[2] - colAt[1]) < 12) return;
    colAt = [p[0], p[2]];
    for (const c of cols) ctx.collision.remove(c); cols = [];
    if (p[1] - land.height(p[0], p[2]) > 60) return;
    query(p[0], p[2], 45, (t) => {
      const k = t * TS, S = specList[D[k + 5]], r = S.r * D[k + 3];
      if (r < 0.25 || cols.length > 120) return;
      cols.push(ctx.collision.addCylinder([D[k], D[k + 1] - 1, D[k + 2]], r, 8, { tag: 'terrain:trunk', surface: 'wood' }));
    });
  };

  const api = {
    /** Remove trees by index (after other modules have built their structures). */
    remove(list) {
      let n = 0;
      for (const t of list) {
        if (gone[t]) continue; gone[t] = 1; n++;
        const si = D[t * TS + 5]; classes[clsOf[si]].batch?.setVisible(impSlot[t], false);
        if (specList[si].shrub) api.shrubs--; else api.count--;
      }
      if (n) { nearAt = [1e9, 1e9, 1e9]; colAt = [1e9, 1e9]; }
      return n;
    },
    count: sc.trees + heroes.length, shrubs: sc.count - sc.trees, data: D, total: sc.count, heroes, specList, variants, leafView, bark, specBuf, query, describe, updateColliders, stream, batches, classes,
    treesNear(pos, r = 50, opts = {}) {
      const x = pos.x ?? pos[0], z = pos.z ?? (pos.length === 2 ? pos[1] : pos[2]);
      const res = [];
      query(x, z, r, (t, d) => { if (!opts.shrubs && specList[D[t * TS + 5]].shrub) return; res.push([t, d]); });
      res.sort((a, b) => a[1] - b[1]);
      const out = res.slice(0, opts.limit || 500).map(([t, d]) => describe(t, d));
      for (const h of heroes) { const d = Math.hypot(h.x - x, h.z - z); if (d <= r) out.unshift({ id: h.id, species: h.base, name: h.name, position: [h.x, h.y, h.z], height: h.height, crownRadius: specList[h.si].crown, trunkRadius: h.radius, conifer: h.base === 'scots_pine', evergreen: !!specList[h.si].pheno[3], giant: true, shrub: false, distance: d }); }
      return out;
    },
    setVisible(v) { for (const b of batches) b.visible = v; },
    /** Scale LOD distances (0.5..1). */
    setDetail(k) {
      k = Math.min(1.1, Math.max(0.4, k));
      near.forEach((b, i) => { if (!b) return; const C = classes[clsOf[variants[i].si]]; b.lods.forEach((l, j) => (l.distance = C.d[j] * k)); b.setMaxDistance(C.d[2] * k); });
      for (const b of batches) if (b.cls) { b.minDistance = b.cls.d[2] * k * (1 - FADE) - 2; b.setMaxDistance(b.maxDistance); }
      land.set('lod', ctx.scene.lodBias || 1, k, 1, 0); land.upload();
    },
  };
  // nothing grows inside the rock shoulders of the great falls
  const buried = [];
  for (const c of chutes(ctx.plan)) query(c.L.x, c.L.z, 130, (t) => { const [al, ac] = c.toLocal(D[t * TS], D[t * TS + 2]); if (al > -40 && al < 60 && Math.abs(ac) < 90 && c.sdf(D[t * TS], D[t * TS + 1] + 1, D[t * TS + 2], 3) < 2) buried.push(t); });
  api.remove(buried);
  return api;
}
