// The Black Lake and its boats. Provides the `water` and `boats` services.
import { createWater } from './core.js';
import { createFx } from './fx.js';
import { createBed } from './bed.js';
import { createBoats } from './boats.js';
import { addControls, addViewpoints } from './controls.js';
import { prepareIdol, takeIdol } from './idolCache.js';

export default {
  id: 'water',
  order: 30,
  alwaysUpdate: true,
  async prepare(ctx) { try { prepareIdol(ctx); } catch { /* carved in init instead */ } },
  async init(ctx) {
    // the surface pipelines keep compiling while the optional layers build
    const W = (this.W = await createWater(ctx, { deferWait: true }));
    ctx.services.provide('water', W.api);
    // optional layers degrade independently
    const part = async (name, fn) => { const t = performance.now(); try { W[name] = await fn(ctx, W); } catch (e) { ctx.error(e); } W[name + 'Ms'] = performance.now() - t; };
    await Promise.all([
      part('fx', createFx),
      ctx.params.get('lakebed') !== '0' && part('bed', async (c, w) => { await takeIdol(); return createBed(c, w); }),
      ctx.params.get('boats') !== '0' && part('boats', createBoats),
    ]);
    if (ctx.background) ctx.background(W.ready); else await W.ready;
    if (W.boats) ctx.services.provide('boats', W.boats.api);
    addControls(ctx, W);
  },
  start(ctx) {
    const W = this.W;
    W.boats?.start();
    W.fx?.leaves.start();
    addViewpoints(ctx, W);
    // halls lights its own rooms with lake caustics and tints the view through its glazing
    ctx.services.use('halls', (h) => {
      W.onDry = () => {
        const room = ctx.world.interiorRoom || 'slytherin_common';
        if (room === W.state.dryRoom && ctx.clock.frame % 60) return;
        W.state.dryRoom = room;
        let built = false;
        try { built = !h.placeholder && !!h.isBuilt?.(room); } catch {}
        W.state.noIntCaust = built; W.state.hallsGlass = built;
      };
    });
  },
  update(dt) { this.W.update(dt); },
};
