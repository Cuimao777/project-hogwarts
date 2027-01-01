// Living dressing for the castle exterior: smoke, flames, cloth, weathervanes, icicles, ivy and night glints.
import { createSmoke } from './smoke.js';
import { createFire } from './fire.js';
import { createCloth } from './cloth.js';
import { createVanes } from './vanes.js';
import { createIce } from './ice.js';
import { createIvy } from './creepers.js';

/**
 * Build every dressing system from the records on C (smoke, fires, flags, banners, vanes, icicles, ivy, glows).
 * Call before commit(). All motion is analytic in simulation time, so it freezes and settles instantly.
 * Returns { after(out), start(), update(dt), stats, set(key, value), settings, batches, systems }.
 * set() keys: smoke (0..3), ivy (bool), ice (bool), glow (0..3), fire (0..3).
 *
 * Optional record fields beyond the base contract:
 *   banners[].depth    reach of the wall brackets in metres; 0 = free hanging. Measured from C.chunks when omitted.
 *   ivy[].species      'ivy' or 'creeper'; otherwise ~30% of sites become Virginia creeper by seed.
 * House and vane kind also accept names ('gryffindor', 'school', 'owl', ...).
 */
export async function createLife(C, ctx, M) {
  const t0 = performance.now();
  const S = { smoke: 1, ivy: true, ice: true, glow: 1, fire: 1 };
  const timing = {};
  const guard = (name, fn, empty) => Promise.resolve().then(fn)
    .catch((e) => { ctx.error?.(e); console.error('[castle.life] ' + name, e); return empty; })
    .finally(() => { timing[name] = Math.round(performance.now() - t0); });
  const nop = () => {};
  const [smoke, fire, cloth, vanes, ice, ivy] = await Promise.all([
    guard('smoke', () => createSmoke(C, ctx, M, S), { count: 0, particles: () => 0, set: nop }),
    guard('fire', () => createFire(C, ctx, M, S), { fires: 0, glows: 0, update: nop, setGlow: nop, setFire: nop }),
    guard('cloth', () => createCloth(C, ctx, M, S), { flags: 0, banners: 0 }),
    guard('vanes', () => createVanes(C, ctx, M, S), { count: 0 }),
    guard('ice', () => createIce(C, ctx, M, S), { segments: 0, runs: 0, length: 0, update: nop }),
    guard('ivy', () => createIvy(C, ctx), { sites: 0, tiles: 0, area: 0, batches: [], setVisible: nop }),
  ]);
  const batches = [smoke.batch, fire.fire, fire.glow, cloth.batch, vanes.batch, ice.batch, ...ivy.batches].filter(Boolean);
  const stats = {
    smoke: smoke.count, fires: fire.fires, glows: fire.glows, flags: cloth.flags, banners: cloth.banners, vanes: vanes.count,
    icicleSegments: ice.segments, icicleRuns: ice.runs, icicleMetres: Math.round(ice.length),
    ivySites: ivy.sites, creeperSites: ivy.creeper || 0, ivyTiles: ivy.tiles, ivyArea: ivy.area, ivyStemChunks: ivy.stems || 0, ivyCurtainSegs: ivy.curtains || 0,
    ivyTrisPerTile: ivy.tris || [], vaneTris: vanes.tris || [], batches: batches.length, buildMs: Math.round(performance.now() - t0), timing,
  };

  const amt = (v) => Math.max(0, +v || 0);
  const set = (k, v) => {
    if (k === 'smoke') { S.smoke = amt(v); smoke.set(S.smoke); }
    else if (k === 'ivy') { S.ivy = !!v; ivy.setVisible(S.ivy); }
    else if (k === 'ice') { S.ice = !!v; ice.update(); }
    else if (k === 'glow') { S.glow = amt(v); fire.setGlow(S.glow); }
    else if (k === 'fire') { S.fire = amt(v); fire.setFire(S.fire); if (fire.fire) fire.fire.visible = S.fire > 0; }
  };
  ctx.stats?.('extraParticles_castle', () => smoke.particles() + (fire.fire && fire.fire.visible ? fire.fires * 4 : 0));
  ctx.control?.('lifeSmoke', { type: 'range', label: 'Chimney smoke', min: 0, max: 3, step: 0.05, get: () => S.smoke, set: (v) => set('smoke', v) });
  ctx.control?.('lifeIvy', { type: 'toggle', label: 'Ivy', get: () => S.ivy, set: (v) => set('ivy', v) });
  ctx.control?.('lifeIce', { type: 'toggle', label: 'Icicles', get: () => S.ice, set: (v) => set('ice', v) });
  ctx.control?.('lifeGlow', { type: 'range', label: 'Distant lamp glints', min: 0, max: 3, step: 0.05, get: () => S.glow, set: (v) => set('glow', v) });

  // Everything animates on the GPU from world.time; the CPU only gates batches that have nothing to show.
  const update = () => { ice.update(); fire.update(); };
  return {
    stats, set, settings: S, batches, systems: { smoke, fire, cloth, vanes, ice, ivy },
    after() { update(); },
    start() { update(); },
    update,
  };
}
