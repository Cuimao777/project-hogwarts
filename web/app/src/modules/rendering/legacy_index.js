// Rendering & atmosphere workstream. Each feature lives in its own file and plugs into an engine hook.
import { environmentModel } from './legacy_environment.js';
import { SKY_WGSL } from './legacy_sky.js';
import { createShadowProvider, SHADOW_WGSL } from './legacy_shadows.js';
import { AMBIENT_WGSL, LIGHTING_WGSL } from './legacy_lighting.js';
import { FOG_WGSL } from './legacy_atmosphere.js';
import { WEATHER_WGSL } from './legacy_weathering.js';
import { createAO } from './legacy_ao.js';
import { createPrecipitation } from './legacy_precipitation.js';
import { setupPost } from './legacy_post.js';

export default {
  id: 'rendering',
  order: 0,
  async init(ctx) {
    const r = ctx.renderer;
    ctx.world.environmentModel = environmentModel;
    ctx.world.update(0, ctx.clock.time);

    const chunks = { sky: SKY_WGSL, shadow: SHADOW_WGSL, weather: WEATHER_WGSL, ambient: AMBIENT_WGSL, lighting: LIGHTING_WGSL, fog: FOG_WGSL };
    if (!(await r.overrideChunks(chunks))) for (const [k, v] of Object.entries(chunks)) await r.overrideChunk(k, v);

    r.configureShadows({ size: 2048, cascades: 4 });
    const shadows = createShadowProvider();
    r.setShadowProvider(shadows);
    const ao = await createAO(ctx);
    if (ao) r.setAOProvider(ao);
    await createPrecipitation(ctx);
    await setupPost(ctx);

    ctx.services.provide('atmosphere', {
      env: ctx.world.env, shadows, settings: r.settings, post: ctx.post.settings,
      strike: (o) => ctx.world.strike(o),
      setExposureBias: (ev) => { ctx.post.settings.exposureBias = ev; },
      refresh: () => { r.refreshEnvironment(); ctx.post.resetExposure(); },
    });
    ctx.control('bloom', { type: 'range', label: 'Bloom', min: 0, max: 0.3, step: 0.005, get: () => ctx.post.settings.bloom, set: (v) => (ctx.post.settings.bloom = v) });
    ctx.control('exposure', { type: 'range', label: 'Exposure bias', min: -4, max: 4, step: 0.1, get: () => ctx.post.settings.exposureBias, set: (v) => (ctx.post.settings.exposureBias = v) });
    ctx.control('shadows', { type: 'toggle', label: 'Shadows', get: () => r.settings.shadows, set: (v) => (r.settings.shadows = v) });
    ctx.control('ao', { type: 'toggle', label: 'Ambient occlusion', get: () => r.settings.ao, set: (v) => (r.settings.ao = v) });
  },
};
