// Rendering & atmosphere workstream.
import { Kit, Params, QUALITY, LIB_WGSL } from './common.js';
import { environmentModel, envState, tune } from './environment.js';
import { ATMO_WGSL, AP_WGSL, createAtmo } from './atmo.js';
import { createCloudNoise } from './cloudnoise.js';
import { layoutThreshold } from './cloudlayout.js';
import { createClouds } from './clouds.js';
import { SKY_WGSL, CLOUDLIB_WGSL, createGalaxy } from './sky.js';
import { WORLDMAP_WGSL, createWorldMaps } from './worldmaps.js';
import { ROOMS_WGSL, createRooms } from './rooms.js';
import { GILIB_WGSL, createGI, createLightLOD } from './gi.js';
import { FOGLIB_WGSL, FOG_WGSL, createFog } from './atmosphere.js';
import { createShadowProvider, SHADOW_WGSL } from './shadows.js';
import { AMBIENT_WGSL, LIGHTING_WGSL } from './lighting.js';
import { WEATHER_WGSL } from './weathering.js';
import { createScreenFX } from './ao.js';
import { LOCAL_WGSL, createLocalLights } from './locallights.js';
import { createPrecipitation } from './precipitation.js';
import { createFootprints } from './footprints.js';
import { createLightning, createMeteors } from './lightning.js';
import { createPost } from './post.js';
import { createHiZ } from './hiz.js';
import { upgradedPatterns } from './patterns.js';
import { installAdapters } from './adapters.js';
import { lerp, smoothstep, saturate, clamp, scl, v3 } from './util.js';
const v3n = (d) => v3.norm(d);

const S = {};

export default {
  id: 'rendering',
  order: 0,
  alwaysUpdate: true,
  async init(ctx) {
    const r = ctx.renderer, W = ctx.world;
    const kit = new Kit(ctx), params = new Params(ctx.gpu);
    Object.assign(S, { ctx, kit, params });
    r.setExtResource('rxBuf', params.buffer);

    const LIB = LIB_WGSL + ATMO_WGSL + AP_WGSL + CLOUDLIB_WGSL + WORLDMAP_WGSL + ROOMS_WGSL + GILIB_WGSL + FOGLIB_WGSL + LOCAL_WGSL;
    if (!(await r.addLibrary('rendering', LIB))) throw new Error('rendering library failed to compile');
    const chunks = { sky: SKY_WGSL, shadow: SHADOW_WGSL, weather: WEATHER_WGSL, ambient: AMBIENT_WGSL, lighting: LIGHTING_WGSL, fog: FOG_WGSL };
    const pat = upgradedPatterns(); if (pat && !ctx.params.has('oldpat')) chunks.patterns = pat;
    if (!(await r.overrideChunks(chunks))) throw new Error('rendering chunks failed to compile');
    installAdapters(r);
    const lib = r.libraryWGSL({ lighting: false });
    const libF = lib + FOG_WGSL;

    W.environmentModel = environmentModel;
    W.update(0, ctx.clock.time);

    const qn = ctx.params.get('rq') || ctx.params.get('quality');
    let Q = QUALITY[qn] || QUALITY.high;

    const rooms = (S.rooms = createRooms(kit, params));
    const noiseP = createCloudNoise(kit);
    const [atmo, noise, clouds, maps, gi, fog, fx, precip, prints, bolt, post] = await Promise.all([
      createAtmo(kit), noiseP, noiseP.then((n) => n && createClouds(kit, n, lib)), createWorldMaps(kit, params, lib), createGI(kit, params, lib),
      createFog(kit, lib), createScreenFX(kit, lib), createPrecipitation(kit, libF), createFootprints(kit, params), createLightning(kit, params, lib),
      createPost(kit, lib, S), createGalaxy(kit),
    ]);
    Object.assign(S, { noise, atmo, clouds, maps, gi, fog, fx, precip, prints, bolt, post });
    if (atmo) { r.setExtResource('rxTexA', atmo.atlas.view); r.setExtResource('rxVolA', atmo.ap.view); }
    if (noise) r.setGlobalResource('gTex3D1', noise.base);

    const hiz = (S.hiz = await createHiZ(kit, lib));
    if (hiz && ctx.params.has('nohiz')) hiz.enabled = false;
    const shadows = (S.shadows = createShadowProvider());
    r.setShadowProvider(shadows);
    if (fx) r.setAOProvider(fx);
    const meteors = (S.meteors = createMeteors(ctx, params));
    const lod = (S.lod = createLightLOD());
    const local = (S.local = createLocalLights(kit, params, rooms));
    ctx.lights.filter = (d, n, cam) => { const m = lod.filter(d, n, cam); ctx.lights.priority = lod.active ? lod.priority : 0; local?.tag(d, m, cam); return m; };

    const st = (S.st = { sea: 0, seaTarget: 0, seaRate: 0, drip: 0, reset: true, lastSun: null, lastHour: W.hour, fogWind: [0, 0, 0], evo: 0, frame: 0, indoorFog: false, feat: { clouds: true, fog: true, volumetrics: true, localShadows: true } });

    // other teams' own detail knobs follow the preset
    let forwarded = false;
    const forwardQuality = (S.forwardQuality = () => {
      if (Q.name === 'high' && !forwarded) return;
      forwarded = true;
      for (const [id, v] of [['terrain.treeDetail', Q.trees], ['characters.quality', Q.chars]]) {
        const c = ctx.engine.controls.get(id);
        if (c?.set && v !== undefined) { try { c.set(clamp(v, c.min ?? 0, c.max ?? 2)); } catch {} }
      }
    });
    const applyQuality = (level) => {
      if (typeof level === 'number') level = ['low', 'medium', 'high', 'ultra'][clamp(Math.round(level <= 1 && !Number.isInteger(level) ? level * 3 : level), 0, 3)];
      const q = QUALITY[String(level).toLowerCase()]; if (!q) return Q.name;
      Q = S.quality = q;
      if (r.settings.shadowSize !== q.shadowSize || r.settings.cascades !== 4) { r.configureShadows({ size: q.shadowSize, cascades: 4 }); shadows.invalidate(); }
      if (clouds) { clouds.scale = q.cloudScale; clouds.steps = q.cloudSteps; clouds.interleave = !!q.cloudInterleave; clouds.maxPixels = q.cloudMax || 960 * 540; }
      if (fog) fog.res = q.froxel;
      if (fx) { fx.scale = q.aoScale; fx.dirs = q.aoDirs; fx.contact = !!q.contact; fx.ssr = q.ssr; fx.ssgi = q.name !== 'low'; }
      if (precip) precip.scale = q.precip;
      if (local) { local.count = q.lsh; local.invalidate(); }
      post?.setQuality?.(q);
      // world-wide levers, so presets also scale geometry and reflections
      r.settings.quality = q.name; r.settings.reflectionScale = q.refl ?? 1;
      shadows.intervals = q.shadowEvery || [1, 2, 4, 8]; shadows.minRadius = q.shadowMin || 1; shadows.invalidate();
      forwardQuality();
      ctx.events.emit('quality:changed', { level: q.name });
      st.reset = true;
      return q.name;
    };
    applyQuality(Q.name);

    const resetAll = () => { st.reset = true; };
    ctx.events.on('time:set', (e) => { const d = Math.abs(e.hour - st.lastHour); if (Math.min(d, 24 - d) > 0.25) resetAll(); });
    ctx.events.on('weather:changed', (e) => { if (!(e.transition > 0)) { resetAll(); st.drip = -1; } });
    ctx.events.on('season:changed', () => { if (ctx.isCapture) resetAll(); });
    ctx.events.on('sky:meteor', (e) => meteors.spawn(e || {}));
    ctx.events.on('surface:footprint', (e) => { if (e && prints) prints.add(e.position || e.pos, e.yaw || 0, e.size ?? 1, e); });

    // ------------------------------------------------------------ per-frame parameters
    // Very large rooms get thinner dust so long sight lines stay clear.
    const roomDust = new Map();
    const dustScale = (X) => {
      const user = tune.indoorDust ?? 1;
      let e = st.camRoom && rooms ? rooms.get(st.camRoom) : null; if (e?.link) e = e.link;
      if (!e) return user;
      if (roomDust.has(e.name)) return user * roomDust.get(e.name);
      const span = 2 * Math.max(e.hx, e.hz);
      const auto = lerp(1, lerp(0.3, 0.45, X.day), smoothstep(50, 85, span));
      // an owner that already thins the dust through tune.indoorDust is not thinned twice
      return user < 1 ? Math.min(user, auto) : user * auto;
    };
    r.onBeforeRender(({ mainView: mv, camera, clock }) => {
      const t0 = performance.now();
      const cam = camera.position;
      envState.camY = cam[1]; envState.cloudSea = st.sea;
      const dh = Math.abs(W.hour - st.lastHour); const jump = Math.min(dh, 24 - dh);
      st.lastHour = W.hour;
      if (jump > 0.5) st.reset = true;
      // the world update already ran the model this frame; rerun only when camera-dependent inputs moved
      if (!W.env.rx || envState.cloudSea !== envState.usedSea || Math.abs(cam[1] - (envState.usedY ?? -1e9)) > 5 || st.reset || mv.cut || W.environmentModel !== environmentModel) {
        envState.usedSea = envState.cloudSea; envState.usedY = cam[1];
        W.environmentModel(W, W.env);
        r.exposure = W.env.exposure; r._writeWorld(W, clock);
      }
      // _writeWorld leaves shadow/shelter params untouched
      const E = W.env, X = E.rx, w = W.weather, C = X.cloud;
      if (st.drip < 0) st.drip = Math.max(X.drip, w.rain > 0 ? 0.6 * w.rain + 0.3 : 0);
      const cut = mv.cut, reset = st.reset; st.reset = false;
      const fast = W.lightning.flash > 0.01 || jump > 0.004 || (W.transition < 1 && W.transitionDur < 5) || st.sea !== st.seaTarget;
      st.frame++;
      const P = params;

      // rooms & camera
      const camRoom = rooms ? rooms.roomAt(cam[0], cam[1], cam[2], 0) : 0;
      const pocket = cam[2] < -5000;
      const under = cam[1] < W.waterLevel - 0.05 && !camRoom;
      st.camRoom = camRoom;

      // atmosphere
      const alt = clamp(cam[1], 20, 3000) / 1000 + 0.05;
      P.set3('SUN_TOA', X.sunE, X.mie); P.set3('MOON_TOA', X.moonE, 0);
      P.set('ATMO', pocket ? 0.15 : alt, 16, X.aerial, X.ozone);
      P.set3('SKY_TINT', X.skyTint, X.skySat); P.set3('SKY_GRAD', X.apAmb, X.apSun);
      P.set3('SKY_NIGHT', X.nZen, X.twiK); P.set3('SKY_NIGHT2', X.nHor, 0); P.set3('SKY_OC', X.ocCol, X.ocBlend);
      P.set3('SKY_GLOW', X.glow, X.glowW); P.set3('SKY_GLOW2', X.venus, 0.08 + Math.max(X.golden, X.eve) * 0.06);
      P.set3('SUN_DISK', X.sunDisk, 0.0075);

      // clouds
      const wind = [-W.cloudOffset[0], -W.cloudOffset[1]];
      const cloudsOn = !!clouds && st.feat.clouds;
      P.set('CLOUD0', C.base, C.thick, cloudsOn ? C.cover : 0, C.density);
      P.set('CLOUD1', wind[0], wind[1], C.type, C.towers);
      P.set('CLOUD2', C.sea, C.cirrus, C.dark, 0.6);
      P.set('CLOUD3', cloudsOn ? C.shadow * smoothstep(0.02, 0.15, C.cover + C.sea) : 0, 1, 1, st.evo);
      P.set('CLOUD4', 1 / 3600, lerp(lerp(55000, 30000, X.ocBlend), 16000, saturate(w.fog)), 0.05, 40000);
      // layout area fraction; erosion eats into it, so aim a little high
      const frac = C.cover <= 0.005 ? 0 : Math.min(0.95, C.cover * 0.72);
      P.set('CLOUD5', clouds ? layoutThreshold(clouds.table, frac) + (frac < 0.05 ? (0.05 - frac) * 10 : 0) : 9, C.deck, C.storm, C.curtain);
      P.set('CLOUD6', C.skyTowers, 1, C.gold, C.eve);
      P.set3('CLOUD7', C.haze, 7000); P.set3('CLOUD8', C.hazeSun, 0);
      P.set('CLOUD9', C.skyBase, C.skyThick, cloudsOn ? C.cover : 0, 0);
      P.set3('CLOUD_SUN', scl(C.sun, 2.6 * lerp(1, lerp(0.6, 0.75, C.eve), C.sea)), C.moon); P.set3('CLOUD_DIR', C.dir, 0);
      P.set3('CLOUD_AMB', C.amb, lerp(0.3, 0.5, X.ocBlend)); P.set3('CLOUD_GND', C.gnd, 0);
      P.set3('CIRRUS', C.cirrusSun, 8000);
      const ext = 8000, snap = ext / 256;
      P.set('CSM', Math.round(cam[0] / snap) * snap, Math.round(cam[2] / snap) * snap, 1 / ext, 0);

      // fog
      const indoor = W.interior > 0.5 && !!camRoom;
      if (indoor !== st.indoorFog) { st.indoorFog = indoor; fog?.reset(); }
      const fogOn = st.feat.fog && !pocket;
      P.set('FOG0', X.fogDensity, E.fogFalloff, E.fogBase, E.fogAnisotropy);
      const mist = X.mist * (1 - C.sea);
      P.set('FOG1', (mist * mist * 0.006 + mist * 0.0006) * lerp(1, 0.8, X.dawn), lerp(3, 9, mist), (mist * mist * 0.0025 + mist * 0.0003 + w.fog * 0.001) * tune.mist, lerp(0.8, 1.0, X.dawn));
      P.set('FOG2', 1, 1, 1, lerp(0.8, 0.7, X.dawn));
      const far = indoor ? 160 : 900;
      P.set('FOG3', far, indoor ? 0.3 : 0.5, lerp(1.0, 0.25, W.interior) * (tune.localFog ?? 1), 0.012 * dustScale(X));
      const shaft = (0.00006 + 0.0003 * X.golden + 0.0003 * X.dawn + 0.0002 * mist) * tune.shafts * (1 - X.ocBlend);
      P.set('FOG4', 1, (E.lightIsMoon ? 10 : 7) * tune.shafts, shaft, !fogOn ? 0 : fog && st.feat.volumetrics && r.settings.inShaderFog ? 2 : 1);
      P.set3('FOG5', X.fogAmb, 1);
      P.set3('FOG6', scl(E.lightColor, E.lightIsMoon ? 1.0 : lerp(0.4, 0.75, X.dawn)), lerp(lerp(0.8, 0.5, X.golden), 0.8, X.dawn));
      P.set('FOG7', 0.000005, (0.0003 + w.fog * 0.003 + X.oc * 0.0012 + mist * 0.0006) * tune.mist * (1 - C.sea), 18, 420);

      P.set('FOGWIND', st.fogWind[0], 0, st.fogWind[2], clock.time);
      const HZ = X.haze;
      P.set('FOG8', fogOn ? HZ.d : 0, HZ.h, 260, 180);
      P.set3('FOG9', HZ.a, HZ.cap); P.set3('FOG10', HZ.s, HZ.layer);
      const bliz = saturate((w.snowfall - 0.5) * 2) * Math.min(1, W.wind.strength);
      P.set('FOG11', bliz, X.dawn * (1 - X.ocBlend), 0, Q.name === 'low' ? 4 : HZ.layer > 0.05 ? 9 : 7);
      P.set('LOOK', X.day, X.golden, X.dawn, X.night);

      // night
      const nightVis = smoothstep(-0.07, -0.2, W.sunDir[1]) * (1 - X.ocBlend);
      const moonWash = 1 - 0.45 * saturate(X.moonK * 0.7);
      const sb = w.starBoost * tune.stars;
      P.set('NIGHT', nightVis * sb * 0.5 * lerp(1, moonWash, 0.6), nightVis * nightVis * sb * 0.04 * moonWash, ((W.hour - 23) / 24) * Math.PI * 2 * 0.5, X.moonK * X.night * (1 - X.ocBlend * 0.8) * 0.5);
      P.set('NIGHT2', 0, 0.35, 0, 0);
      P.set3('MOON', W.moonDir, 0.019);
      P.set('MOON2', W.moonPhase * Math.PI * 2, lerp(0.4, 0.9, W.night) * (1 - X.ocBlend) * (W.moonDir[1] > -0.02 ? 1 : 0), 0.01 * W.night, saturate(C.cirrus * 2 + w.mist));
      meteors.prepare(3);

      // ambient & GI
      P.set3('AMB_UP', X.ambUp, 0); P.set3('AMB_SIDE', X.ambSide, 0); P.set3('AMB_DOWN', X.ambDown, 0);
      P.set3('AMB_SUN', scl(E.lightColor, (E.lightIsMoon ? 0.05 : 0.025) * (1 + X.golden * 0.5)), E.lightIsMoon ? 0.12 : 0);
      P.set('GI', tune.gi * r.settings.giStrength, 1, 0.85, 0);
      P.set('GI4', 0, 0, 1, 1);
      P.set('CAMROOM', camRoom, W.interior, under ? 1 : 0, pocket ? 1 : 0);

      // weather surfaces
      const puddles = W.overrides.wetness ?? W.puddles;
      P.set('WET', puddles, st.drip, w.rain, X.rainbow);
      const frost = W.seasonW[3] * (1 - W.effectiveSnow) + (W.temperature < 3 ? 0.3 * X.dawn : 0);
      P.set('SNOW', 1, saturate(frost) * 0.6, X.dawn * W.seasonW[0] * 0.6 * (1 - w.rain), 0);
      P.set('SNOW2', 0.24, 1, 1 - X.night * 0.6, 0);
      P.set('QUAL', Q.shadowTaps, Q.pcss, 1, Q.name === 'low' ? 0.6 : 1);
      P.set('QUAL2', 8, 3, 3, 0); // loop trip counts kept dynamic so the compiler doesn't unroll them
      const aoOn = !!fx && r.settings.ao;
      P.set('SCREEN', aoOn && fx.contact && E.shadowStrength > 0 ? 1 : 0, fx && fx.ssr ? 1 : 0, st.frame % 1024, r.settings.jitter ? st.frame % 64 : 0);
      P.set('SCREEN2', fx && fx.ssgi ? 0.5 * tune.gi : 0, 0, 0, 0);
      // the sky seen from a bright-adapted interior is compressed a little so windows and the ceiling keep detail
      P.set('MISC', E.exposure, lerp(1, lerp(1.25, 0.6, X.day), W.interior), 0, 0);

      // subsystems
      // interior contrast pass; pocket rooms author their own lighting
      const ik = pocket ? 0 : saturate(tune.interiorContrast ?? 1);
      if (rooms) { rooms.shape = ik; rooms.gatherLights(ctx.lights); const fl = W.lightning.flash > 0; rooms.update(W, E, clock.realDt, reset || cut || (fl && st.frame % 2 === 0) || (st.fl && !fl)); st.fl = fl; }
      let lon = false;
      if (local) {
        local.shape = ik; local.enabled = ik > 0; local.shadows = st.feat.localShadows !== false;
        lon = local.prepare(camera, ctx.lights, camRoom, clock.realDt, cut || (reset && ctx.isCapture));
      }
      P.set('IN0', lon ? 1 : 0, 1.3, 0.65, 0.3);
      P.set('IN1', Q.lshTaps, ik, 1, 0.8);
      P.set('IN2', ik, 0.3, ik, W.interior);
      if (gi) gi.tight = ik;
      maps?.prepare(E.lightDir);
      bolt?.prepare(X);
      if (gi) { gi.strength = Q.name === 'low' ? 0 : 1; gi.prepare(camera, ctx.lights.count, reset || cut, indoor); }
      if (clouds) {
        // the cloud sea fills the foreground, so it is traced finer
        clouds.boost = C.sea > 0.5 && (Q.name === 'high' || Q.name === 'ultra') ? 1.3 : 1;
        if (reset) clouds.reset(); else if (cut) clouds.reset(); clouds.prepare(mv, wind, fast); clouds.upload(); }
      if (fog) {
        if (fogOn && st.feat.volumetrics) { if (reset || cut) fog.reset(); fog.prepare(mv, fast, indoor && Q.name !== 'low' && E.shadowStrength > 0.01 && r.settings.shadows); st.fogRun = true; }
        else { fog.disable(mv); st.fogRun = false; }
      }
      if (fx) {
        if (reset || cut) fx.dropHistory();
        if (st.frame % 10 === 1 || reset || cut) fx.lights = pickLights(ctx.lights, cam);
        fx.indoor = [indoor && ik > 0 ? 1 : 0, 2.0, 0.85, 1];
        fx.prepare(mv);
      }
      prints?.prepare(cam);
      hiz?.prepare(mv, camera);
      precip?.prepare(st.drip, !pocket && !under && cam[1] < C.base + C.thick);
      post?.prepare?.({ X, E, W, reset: reset || cut, indoor, ik: camRoom && rooms.get(camRoom).sky ? 0 : ik });
      P.upload();
      st.cpu = (st.cpu || 0) * 0.95 + (performance.now() - t0) * 0.05;
    });

    r.addPass({ name: 'rx.pre', stage: 'preCompute', order: -100, execute(c) {
      const X = W.env.rx;
      atmo?.update(c.encoder, c.view, X.mie + '|' + X.ozone);
      if (clouds && st.feat.clouds) clouds.pre(c.encoder, c.view);
      prints?.run(c.encoder);
    } });
    r.addPass({ name: 'rx.light', stage: 'afterShadows', order: -100, execute(c) {
      maps?.run(c.encoder, c.view);
      gi?.run(c.encoder, c.view);
      if (st.fogRun) fog.run(c.encoder, c.view);
    } });
    r.addPass({ name: 'rx.screen', stage: 'afterPrepass', order: -100, execute(c) {
      if (clouds && st.feat.clouds) clouds.trace(c.encoder, c.view);
      fx?.trace(c.encoder, c.view);
      if (st.fogRun) fog.traceShafts(c.encoder, c.view);
      precip?.sim(c.encoder, c.view);
      hiz?.build(c.encoder, c.view, c.camera);
    } });
    r.addPass({ name: 'rx.fog', stage: 'afterOpaque', order: -100, execute(c) {
      if (r.debugMode) return;
      fx?.capture(c.encoder, c.view);
      if (st.fogRun && r.settings.inShaderFog) fog.composite(c.encoder, c.view);
    } });
    // after the cloud composite so rain curtains and low cloud never cut a bolt short
    r.addPass({ name: 'rx.bolt', stage: 'afterWater', order: 60, views: ['main', 'reflection'], execute(c) { bolt?.draw(c); } });
    r.addPass({ name: 'rx.cloudComp', stage: 'afterWater', order: 50, execute(c) {
      if (!clouds || !st.feat.clouds || r.debugMode) return;
      const C = W.env.rx.cloud;
      // only needed when geometry can sit inside or behind the cloud layer
      if (C.base < 1700 || C.curtain > 0.01 || c.camera.position[1] > C.base - 200) clouds.composite(c.encoder, c.view);
    } });
    r.addPass({ name: 'rx.precip', stage: 'transparent', order: 10, execute(c) { precip?.draw(c); } });

    // ------------------------------------------------------------ service
    const api = {
      env: W.env, shadows, settings: r.settings, post: ctx.post.settings, tune,
      strike: (o) => (bolt ? bolt.strike(o) : W.strike(o)),
      meteor: (o) => meteors.spawn(o || {}),
      addFootprint: (pos, yaw, size, o) => { if (pos && !Array.isArray(pos) && pos.position) return prints?.add(pos.position, pos.yaw, pos.size, pos); prints?.add(pos, yaw, size, o); },
      clearFootprints: () => prints?.clear(),
      /** k 0..1. Optional `seconds` animates the change. */
      setCloudSea: (k, seconds = 0) => { st.seaTarget = saturate(+k || 0); if (seconds > 0) st.seaRate = 1 / seconds; else { if (Math.abs(st.sea - st.seaTarget) > 0.2) st.reset = true; st.sea = st.seaTarget; } return st.seaTarget; },
      get cloudSea() { return st.sea; },
      setGrade: (g) => post?.setGrade(g),
      getGrade: () => post?.getGrade(),
      getGradeOverride: () => post?.getOverride?.() ?? null,
      /** Scale indoor dust in one room (1 = default density); null restores the automatic, size-dependent value. */
      setRoomDust: (id, k) => { if (k == null) roomDust.delete(id); else roomDust.set(id, Math.max(0, +k || 0)); },
      setQuality: applyQuality,
      get quality() { return Q.name; },
      setExposureBias: (ev) => { ctx.post.settings.exposureBias = ev; },
      /** {exposure, base, correction (EV), luminance, log2Luminance, valid}. Metered values lag a few frames. */
      getExposure: () => (post?.meter ? post.meter() : { exposure: r.exposure, base: r.exposure, correction: 0, luminance: 0.18 / Math.max(r.exposure, 0.01), log2Luminance: Math.log2(0.18 / Math.max(r.exposure, 0.01)), valid: false }),
      setMoonDir: (d) => { W.moonDirOverride = d ? v3n(d) : null; st.reset = true; },
      setMoonPhase: (p) => { W.moonPhaseOverride = p == null ? null : ((p % 1) + 1) % 1; },
      refresh: () => { st.reset = true; local?.invalidate(); r.refreshEnvironment(); ctx.post.resetExposure(); shadows.invalidate(); },
      features: st.feat,
      roomAt: (p) => { const id = rooms?.roomAt(p[0], p[1], p[2]); return id ? rooms.get(id).name || null : null; },
      _debug: S,
    };
    S.api = api;
    ctx.services.provide('atmosphere', api);
    ctx.stats('extraParticles_rendering', () => precip?.count || 0);
    ctx.stats('renderCpuMs', () => +(st.cpu || 0).toFixed(2));

    // ------------------------------------------------------------ controls
    const ps = ctx.post.settings;
    const range = (k, label, min, max, step, get, set) => ctx.control(k, { type: 'range', label, min, max, step, get, set });
    const toggle = (k, label, get, set) => ctx.control(k, { type: 'toggle', label, get, set });
    ctx.control('quality', { type: 'select', label: 'Render quality', options: Object.keys(QUALITY), get: () => Q.name, set: applyQuality });
    range('exposure', 'Exposure bias', -4, 4, 0.1, () => ps.exposureBias, (v) => (ps.exposureBias = v));
    range('bloom', 'Bloom', 0, 0.3, 0.005, () => ps.bloom, (v) => (ps.bloom = v));
    for (const [k, l] of [['sun', 'Sun strength'], ['ambient', 'Ambient strength'], ['aerial', 'Aerial perspective'], ['fog', 'Fog density'], ['mist', 'Mist'], ['shafts', 'Light shafts'], ['stars', 'Stars'], ['moon', 'Moonlight'], ['gi', 'Bounce light']])
      range(k, l, 0, 3, 0.05, () => tune[k], (v) => (tune[k] = v));
    range('cloudSea', 'Cloud sea', 0, 1, 0.01, () => st.seaTarget, (v) => api.setCloudSea(v));
    range('moonPhase', 'Moon phase', 0, 1, 0.01, () => W.moonPhase, (v) => api.setMoonPhase(v));
    toggle('shadows', 'Shadows', () => r.settings.shadows, (v) => (r.settings.shadows = v));
    toggle('ao', 'Ambient occlusion', () => r.settings.ao, (v) => (r.settings.ao = v));
    toggle('clouds', 'Volumetric clouds', () => st.feat.clouds, (v) => { st.feat.clouds = v; r.setExtResource('rxViewA', v && clouds ? clouds.view : null, r.mainView); r.setExtResource('rxTexB', v && clouds ? clouds.pano.view : null); });
    if (local) toggle('localShadows', 'Interior light shadows', () => st.feat.localShadows, (v) => (st.feat.localShadows = v));
    toggle('volumetrics', 'Volumetric fog', () => st.feat.volumetrics, (v) => (st.feat.volumetrics = v));
    if (hiz) toggle('occlusion', 'Occlusion culling', () => hiz.enabled, (v) => (hiz.enabled = v));
    if (post) toggle('taa', 'Temporal AA', () => post.taa, (v) => post.setTAA(v));
    ctx.control('strike', { type: 'button', label: 'Lightning strike', action: () => api.strike({}) });
    ctx.control('meteors', { type: 'button', label: 'Meteor shower', action: () => api.meteor({ count: 8 }) });

    // extra debug views cost compile time in every pipeline, so they are opt-in
    if (ctx.params.has('rdebug')) {
      r.registerDebugMode('rooms', 'let id = rxFindRoom(si.worldPos, si.normal, s.interior); return select(hash33(vec3f(f32(id), 1.0, 2.0)), vec3f(0.05), id == 0u) * (0.5 + 0.5 * s.normal.y * 0.5 + 0.25);');
      r.registerDebugMode('gi', 'return rxLightVolN(si.worldPos, s.normal) * world.world.y * 2.0;');
      r.registerDebugMode('skyvis', 'return vec3f(rxSkyVis(si.worldPos, si.normal));');
      r.registerDebugMode('lshadow', 'let ci = clusterIndex(si.fragCoord, dot(si.worldPos - view.camPos.xyz, view.camFwd.xyz)); var a = 0.0; var b = 0.0; for (var i = 0u; i < clusterCount(ci); i++) { let li = clusterGrid[clusterBase(ci) + 1u + i]; let R = rxBuf[RX_LIGHT_BASE + li]; if (R.y > 0.5) { let l = lights[li]; let e = lightFalloff(l, si.worldPos) * rxLuma(l.color.rgb); a += e * rxLocalShadow(u32(R.y) - 1u, si.worldPos); b += e; } } return select(vec3f(0.1, 0.1, 0.3), vec3f(a / max(b, 1e-5)), b > 1e-4);');
      r.registerDebugMode('contact', 'return textureSampleLevel(aoTex, linearClamp, si.fragCoord * view.viewport.zw, 0.0).rgb;');
      r.registerDebugMode('indirect', 'return ambientDiffuse(si.worldPos, s.normal, s.interior) * world.world.y;');
    }
    if (ctx.params.has('cloudsea')) api.setCloudSea(+ctx.params.get('cloudsea') || 1);
  },
  start(ctx) { S.maps?.bake(); S.forwardQuality?.(); },
  update(dt, ctx) {
    const st = S.st; if (!st) return;
    const W = ctx.world, w = W.weather;
    if (dt > 0) {
      if (st.sea !== st.seaTarget) { const d = st.seaRate * dt; st.sea = Math.abs(st.seaTarget - st.sea) <= d ? st.seaTarget : st.sea + Math.sign(st.seaTarget - st.sea) * d; }
      st.fogWind[0] += W.wind.dir[0] * (1.5 + W.wind.strength * 5) * dt; st.fogWind[2] += W.wind.dir[1] * (1.5 + W.wind.strength * 5) * dt;
      st.evo += dt * (2 + w.wind * 4);
      if (st.drip >= 0) {
        if (w.rain > 0.05) st.drip = Math.min(1, st.drip + dt * 0.1 * (0.5 + w.rain));
        else st.drip = Math.max(W.env.rx?.drip ? Math.min(st.drip, 0.5) * (W.effectiveWetness > 0.5 ? 1 : 0) : 0, st.drip - dt * 0.012);
      }
    }
    S.precip?.update(dt); S.bolt?.update(dt); S.prints?.update(dt, W);
    S.meteors?.update(dt, W.night * (1 - w.overcast) * Math.min(2, w.starBoost));
  },
};

function pickLights(L, cam) {
  const d = L.data, best = [];
  for (let i = 0; i < L.count; i++) {
    const o = i * 16; if (d[o + 11] < -2.5 && d[o + 11] > -3.5) continue;
    const I = d[o + 4] + d[o + 5] + d[o + 6]; if (I < 6) continue;
    const dist = Math.hypot(d[o] - cam[0], d[o + 1] - cam[1], d[o + 2] - cam[2]); if (dist > 40) continue;
    best.push([I / (dist * dist + 25), o]);
  }
  best.sort((a, b) => b[0] - a[0]);
  return best.slice(0, 4).map(([, o]) => [d[o], d[o + 1], d[o + 2], Math.min(d[o + 3], 14)]);
}
