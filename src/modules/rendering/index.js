// Rendering & atmosphere workstream. Falls back to the phase-1 pipeline if the full one cannot start.
import main from './main.js';
import legacy from './legacy_index.js';

let impl = main;
export default {
  id: 'rendering',
  order: 0,
  alwaysUpdate: true,
  async init(ctx) {
    if (ctx.params.has('legacyrender')) { impl = legacy; return legacy.init(ctx); }
    const r = ctx.renderer, chunks = { ...r.chunks }, libs = r.extraLib.length, model = ctx.world.environmentModel;
    try { await main.init(ctx); }
    catch (e) {
      ctx.error(e);
      console.warn('[rendering] falling back to the legacy pipeline');
      r.chunks = chunks; r.extraLib.length = libs; r.invalidateShaders();
      r.ext = {}; r.mainView.ext = {}; r.globalKey++; r.beforeRender = [];
      ctx.world.environmentModel = model; ctx.lights.filter = null; ctx.lights.priority = 0;
      if (r.scene.cullExtra) await r.scene.setCullingExtension(null); ctx.post.setBackend(null); r.settings.jitter = false;
      r.removeByOwner(ctx.id); ctx.events && ctx.engine.events.removeByOwner(ctx.id);
      delete ctx.world.strike;
      r.localShadowProvider = null;
      if (r._rxAdapted) { r.createShader = r._rxAdapted; delete r._rxAdapted; }
      impl = legacy; await legacy.init(ctx);
    }
  },
  start(ctx) { return impl.start?.(ctx); },
  update(dt, ctx) { impl.update?.(dt, ctx); },
};
