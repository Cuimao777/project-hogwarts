// Landscape & vegetation workstream. Built landmarks live in ../terrain-grounds.
import { loadLand } from './data.js';
import { prefetchCache } from './cache.js';
import { generateTextures } from './texgen.js';
import { createTerrainMesh } from './terrainMesh.js';
import { createFarShadow } from './farShadow.js';
import { detectRenderer, lightAdapter } from './light.js';
import { createForest } from './veg/forest.js';
import { createGrass } from './veg/grass.js';
import { createCover } from './veg/cover.js';
import { createFallingLeaves } from './veg/fallingLeaves.js';
import { createRocks, scatterTalus } from './rocks.js';
import { createWater } from './water/index.js';
import { makeBiome, uniformAccess, BIOMES } from './service.js';
import { registerViews } from './views.js';
import { coexist } from './coexist.js';
import { createExclusion, toShape } from './exclude.js';

export default {
  id: 'terrain',
  order: 10,
  alwaysUpdate: true,
  // baked data starts downloading while earlier modules initialise
  async prepare(ctx) {
    for (const n of ['terrain', 'cliffs', 'leaves']) if (n !== 'terrain' || !ctx.params?.has('landnocache')) prefetchCache(new URL(`./cache/${n}.bin`, import.meta.url));
    if (!ctx.params?.has('landnocache')) ctx.cache?.prefetch?.('trees');
  },
  async init(ctx) {
    const t0 = performance.now(); let tm = t0; const times = (this.times = {});
    const mark = (k) => { const n = performance.now(); times[k] = Math.round(n - tm); tm = n; if (ctx.params.has('landdebug')) ctx.log(k, times[k]); };
    const optional = async (name, fn) => { if (ctx.params.has('no' + name)) return null; try { return await fn(); } catch (e) { ctx.error(e); return null; } };

    const texP = generateTextures(ctx.gpu, 1024, ctx.background);
    const land = (this.land = await loadLand(ctx)); mark('data');
    land.tex = await texP; mark('textures');
    const RF = (land.rf = detectRenderer(ctx.renderer)), ad = lightAdapter(RF);
    land.adapt = (code) => code.replace('//#ADAPTER', ad);
    this.shadow = await createFarShadow(ctx, land, !RF.farShadow);
    const aniso = ctx.device.createSampler({ magFilter: 'linear', minFilter: 'linear', mipmapFilter: 'linear', addressModeU: 'repeat', addressModeV: 'repeat', maxAnisotropy: 8 });
    land.matBindings = () => [...land.bindings(), { type: 'textureArray', resource: land.tex.viewA }, { type: 'textureArray', resource: land.tex.viewB }, { type: 'sampler', resource: aniso }, { type: 'texture', resource: this.shadow.tex }];
    land.set('tune2', 3000, RF.farShadow ? 0 : 1, RF.weather ? 1 : 0, 0);

    const rocksP = createRocks(ctx, land);
    land.ledgesP = rocksP.then((r) => r.ledges, () => []);
    const forestP = createForest(ctx, land, this.shadow.tex); forestP.catch(() => {});
    const grassP = optional('grass', () => createGrass(ctx, land)), leavesP = optional('leaves', () => createFallingLeaves(ctx, land));
    const [mesh, rocks] = await Promise.all([createTerrainMesh(ctx, land), rocksP]);
    this.mesh = mesh; this.rocks = rocks; mark('mesh+cliffs');
    scatterTalus(ctx, land, rocks); mark('talus');
    this.water = await optional('streams', () => createWater(ctx, land, rocks)); mark('streams');
    rocks.flush();
    this.forest = await forestP; mark('forest');
    [this.grass, this.cover, this.leaves] = await Promise.all([grassP, optional('cover', () => createCover(ctx, land, this.forest, rocks)), leavesP]);
    mark('cover');

    // rock colliders near the camera
    const rc = rocks.colliders || []; let rcols = [], rat = [1e9, 1e9];
    this.rockColliders = (p) => {
      if (!ctx.collision || Math.hypot(p[0] - rat[0], p[2] - rat[1]) < 15) return;
      rat = [p[0], p[2]];
      for (const c of rcols) ctx.collision.remove(c); rcols = [];
      for (const c of rc) if (c[3] > 0 && Math.abs(c[0] - p[0]) < 50 && Math.abs(c[2] - p[2]) < 50 && rcols.length < 60) rcols.push(ctx.collision.addSphere([c[0], c[1], c[2]], c[3], { tag: 'terrain:rock', surface: 'stone' }));
    };

    this.update(0, ctx);
    this.provide(ctx);
    try { registerViews(ctx, this); } catch (e) { console.warn('[terrain] viewpoints incomplete', e); }
    ctx.log(`landscape ready in ${(performance.now() - t0).toFixed(0)} ms: ${this.forest.count} trees, ${this.forest.shrubs} shrubs, ${rocks.count} boulders ${JSON.stringify(times)}`);
  },

  provide(ctx) {
    const { land, forest, water, grass, cover, leaves, mesh } = this;
    const { biomeAt, sample } = makeBiome(ctx, land);
    const U = uniformAccess(land);
    land.exclusion = createExclusion(ctx, land, () => this.cover?.reset());
    const api = {
      get treeCount() { return forest.count; }, get trees() { return forest.count; }, get shrubCount() { return forest.shrubs; },
      /** Trees within r metres of pos, nearest first. opts: { limit=500, shrubs=false } */
      treesNear: (pos, r = 50, opts) => forest.treesNear(pos, r, opts),
      /** Biome id at (x,z); see `biomes`. */
      biomeAt, biomes: BIOMES,
      /** Ecology sample: height, slope, moist, canopy, conifer, heather, bracken, forbid, lawn, rock, scree, ... */
      sampleAt: sample,
      canopyAt: (x, z) => land.field('canopy', x, z),
      heightAt: land.height,
      giants: forest.heroes.map((h) => ({ id: h.id, name: h.name, species: h.base, position: [h.x, h.y, h.z], height: h.height, trunkRadius: h.radius })),
      // lip: point where the sheet leaves the rock; lipOffset: its distance downstream of top along dir
      waterfalls: (water?.falls || []).map((f) => ({ id: f.id, name: f.name, top: f.top, bottom: f.bottom, width: f.width, drop: f.drop,
        lip: f.lip || f.top, lipOffset: f.lipOffset || 0, dir: [f.dir[0], 0, f.dir[1]],
        path: f.path.filter((_, i) => i % 4 === 0 || i === f.path.length - 1).map((p) => [p.x, p.y, p.z]) })),
      streams: (water?.courses || []).map((c) => ({ id: c.id, name: c.name, width: c.width, length: c.length, points: c.pts.filter((_, i) => i % 4 === 0).map((p) => [p.x, p.y, p.z]) })),
      streamAt: (x, z, r) => water?.streamAt(x, z, r) ?? null,
      /** Remove trees within r metres of pos; returns how many went. */
      clearTrees: (pos, r = 10) => forest.remove(forest.treesNear(pos, r, { shrubs: true, limit: 1e6 }).filter((t) => !t.giant).map((t) => t.id)),
      /**
       * Keep grass and ground cover off an area. shape: [x, z] | [x, y, z] with radius r, an array of
       * polygon points, or { center, radius } | { center, size:[w,d], yaw } | { min, max } | { polygon } |
       * { path, width } | { sdf(x,z) | test(x,z), bounds:[x0,z0,x1,z1] }. opts: { margin=0.3, strength=1 }.
       * Returns an id for restoreGrass(id).
       */
      excludeGrass: (shape, r, opts) => {
        if (r && typeof r === 'object') { opts = r; r = undefined; }
        let sh; try { sh = toShape(shape, r); } catch (e) { console.warn('[terrain]', e.message); return null; }
        return land.exclusion.add(sh, { margin: shape.margin, strength: shape.strength, ...opts });
      },
      restoreGrass: (id) => land.exclusion.remove(id),
      /** 0 = grass grows freely, 1 = fully excluded. */
      grassExcludedAt: (x, z) => land.excluded(x, z),
      setWind: (k) => U.set('tune', 0, k),
      setVisible: (what, v) => ({ terrain: mesh, trees: forest, grass, cover, water })[what]?.setVisible(v),
      loadTimes: this.times,
    };
    if (ctx.params.has('landdebug')) api._mod = this;
    this.api = api;
    ctx.services.provide('landscape', api);

    ctx.stats('trees', () => forest.count);
    ctx.stats('extraParticles_terrain', () => (leaves?.count || 0) + (water?.particles || 0));

    const range = (k, label, min, max, step, get, set) => ctx.control(k, { type: 'range', label, min, max, step, get, set });
    const toggle = (k, label, o, init = true) => { if (!o) return; let on = init; ctx.control(k, { type: 'toggle', label, get: () => on, set: (v) => { on = !!v; o.setVisible(on); } }); };
    range('wind', 'Vegetation wind', 0, 3, 0.05, () => U.get('tune', 0), (v) => U.set('tune', 0, v));
    let detail = 1;
    range('treeDetail', 'Tree detail', 0.4, 1.1, 0.05, () => detail, (v) => { detail = v; forest.setDetail(v); });
    range('terrainDetail', 'Terrain detail', 0.6, 1.5, 0.05, () => mesh.quality, (v) => (mesh.quality = v));
    if (grass) {
      range('grassRange', 'Grass distance', 20, 120, 5, () => U.get('tune', 1), (v) => { U.set('tune', 1, v); grass.setRange(v); });
      range('grassDensity', 'Grass density', 0, 1.5, 0.05, () => U.get('wind', 0), (v) => U.set('wind', 0, v));
    }
    if (cover) range('coverRange', 'Ground cover distance', 0.4, 1.5, 0.05, () => cover.range, (v) => { cover.range = v; U.set('wind', 1, v); cover.reset(); });
    if (leaves) range('leaves', 'Falling leaves', 0, 3, 0.1, () => leaves.gain, (v) => { leaves.gain = v; U.set('misc', 0, v); });
    if (water) range('mist', 'Waterfall mist', 0, 2, 0.05, () => U.get('misc', 1), (v) => U.set('misc', 1, v));
    toggle('showTrees', 'Show trees', forest); toggle('showGrass', 'Show grass', grass); toggle('showCover', 'Show ground cover', cover); toggle('showWater', 'Show streams', water);
    toggle('showEcology', 'Debug ecology overlay', { setVisible: (v) => U.set('tune', 2, v ? 1 : 0) }, false);
  },

  start(ctx) {
    if (!this.forest || ctx.params.has('nocoexist')) return;
    try {
      const st = coexist(ctx, this);
      this.api.coexist = st;
      if (st.colliders || st.trees) ctx.log('made room for other structures', JSON.stringify(st));
    } catch (e) { console.warn('[terrain] coexistence pass failed', e); }
    this.rocks.shells = null; this.rocks.cpu = null;
  },

  update(dt, ctx) {
    const p = ctx.camera.position;
    if (this.mesh.update(ctx.camera)) { this.land.set('cam', p[0], p[1], p[2], ctx.clock.time); this.land.upload(); }
    this.forest.stream(p);
    this.forest.updateColliders(p);
    this.rockColliders(p);
    this.grass?.update(p);
    this.cover?.update(p, ctx.isCapture);
    this.leaves?.update(p);
    this.shadow.update(ctx.world.env.lightDir, ctx.isCapture);
  },
};
