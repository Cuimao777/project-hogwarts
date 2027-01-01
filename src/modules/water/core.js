// Black Lake core: state, passes and the public `water` service.
import { clamp, saturate, lerp, smoothstep, damp, v3, m4, frustumPlanes, sphereInFrustum, DEG } from '../../engine/math.js';
import { WATER_BLOCK, LibPipes, bgl, ubuf, tex, fsPipe, drawFS, toVec, NDRY, NGLINTS, NHULLS, NWIN } from './util.js';
import { createHarbour, createField, collectDry, inDry } from './field.js';
import { WaveModel } from './waves.js';
import { createFFT, makeMipper, CASCADES } from './fft.js';
import { createTextures } from './textures.js';
import { createCaustics, createBlit } from './caustics.js';
import { createSim } from './sim.js';
import { createGrid, GRID_LAYOUT } from './grid.js';
import { createReflection } from './reflect.js';
import { commonWGSL, COMMON_SPEC } from './common.js';
import { SURFACE_WGSL, SURF_SPEC } from './surfaceShader.js';
import { fallsWGSL } from './optics.js';
import { BED_WGSL, BED_SPEC, RAYS_WGSL, RAYS_SPEC, COMP_WGSL, COMP_SPEC, BLUR_WGSL } from './underwaterShader.js';
import { createInteraction } from './interact.js';
import { createHorizon } from './horizon.js';
import { createMass } from './mass.js';

export async function createWater(ctx, { deferWait = false } = {}) {
  const { gpu, device, renderer, world, clock, plan, terrain, camera } = ctx;
  const level = plan.waterLevel ?? 0;
  const t0 = performance.now();

  const harbour = createHarbour(plan);
  const field = createField(ctx, harbour);
  let dry = collectDry(plan);
  const horizon = createHorizon(ctx, field);
  const waves = new WaveModel(field);
  waves.setAnchor(world.wind.angle);

  // start the long shader compiles first so they overlap the rest of setup
  const common = commonWGSL(harbour.wgsl) + fallsWGSL(plan, ctx.services.get('landscape')?.waterfalls);
  const commonL = bgl(device, COMMON_SPEC);
  const pipes = new LibPipes(ctx);
  const layout = (spec) => { const L = bgl(device, spec); return { L, PL: renderer.createPipelineLayout(commonL, L) }; };
  // ---------------- pipelines ----------------
  const sL = layout(SURF_SPEC), bL = layout(BED_SPEC), rL = layout(RAYS_SPEC), cL = layout(COMP_SPEC);
  const mainPipes = Promise.all([
    pipes.add('surface', common + SURFACE_WGSL, (module) => gpu.renderPipeline({ label: 'water.surface', layout: sL.PL,
      vertex: { module, entryPoint: 'lkVs', buffers: [GRID_LAYOUT] },
      fragment: { module, entryPoint: 'lkFs', targets: [{ format: 'rgba16float' }] },
      primitive: { topology: 'triangle-list', cullMode: 'none' },
      depthStencil: { format: 'depth32float', depthWriteEnabled: true, depthCompare: 'greater' } }, 'water')),
    fsPipe(ctx, pipes, 'bed', common + BED_WGSL, bL.PL),
    fsPipe(ctx, pipes, 'rays', common + RAYS_WGSL, rL.PL),
    fsPipe(ctx, pipes, 'comp', common + COMP_WGSL, cL.PL),
  ]);

  const blurL = bgl(device, ['t', 'smp', 'u'], GPUShaderStage.FRAGMENT);
  const blurP = gpu.fullscreen('water.blur', BLUR_WGSL, { layout: device.createPipelineLayout({ bindGroupLayouts: [blurL] }) });
  mainPipes.catch(() => {});

  const simP = createSim(ctx, field), reflP = createReflection(ctx, level), blitP = createBlit(gpu);
  const mipper = await makeMipper(gpu);
  const fftP = createFFT(ctx, mipper), bakedP = createTextures(ctx, mipper);
  const causP = Promise.all([fftP, blitP]).then(([f, b]) => createCaustics(ctx, f, b));
  const grid = createGrid(ctx, field, harbour);
  const [fft, baked, sim, refl, caustics] = await Promise.all([fftP, bakedP, simP, reflP, causP]);

  const U = WATER_BLOCK.clone();
  const ubo = ubuf(gpu, 'uniforms', U.byteLength);
  const aniso = device.createSampler({ magFilter: 'linear', minFilter: 'linear', mipmapFilter: 'linear', addressModeU: 'repeat', addressModeV: 'repeat', maxAnisotropy: 8 });
  const commonRes = [ubo, field.view, fft.slopeView, fft.auxView, baked.view, caustics.view, sim.viewA, sim.viewB, aniso];
  const commonBG = gpu.bindGroup(commonL, commonRes);
  const meshBindings = COMMON_SPEC.map((t, i) => ({ type: { u: 'uniform', t: 'texture', ta: 'textureArray', smp: 'sampler' }[t], resource: commonRes[i] }));

  const tune = { reflections: true, reflScale: 0.5, waves: 1, chop: 1, glitter: 1, distort: 1, clarity: 1, mist: -1, leaves: -1, ice: -1, caustics: 1, godrays: 1, debug: +(ctx.params.get('wdebug') || 0), interiorCaustics: 0.5, quality: 1, ior: 1.333, window: 0.62, wobble: 1, shadow: 1, spray: 1 };

  const W = { ctx, level, harbour, field, waves, sim, fft, refl, U, ubo, common, commonL, commonBG, commonRes, meshBindings, pipes, layout, tune, dry, mipper, horizon, hooks: [], hulls: [], glints: [], staticGlints: [], state: {} };
  const I = (W.inter = createInteraction(ctx, W));
  const mass = (W.mass = await createMass(ctx, W));

  let pSurf, pBed, pRays, pComp, pBlur;
  W.ready = Promise.all([mainPipes, blurP]).then(([[a, b, c, d], e]) => { pSurf = a; pBed = b; pRays = c; pComp = d; pBlur = e; });
  if (deferWait) W.ready.catch(() => {}); else await W.ready;

  const blurU = [ubuf(gpu, 'bh', 16), ubuf(gpu, 'bv', 16)];

  // ---------------- queries ----------------
  const dryAt = (x, y, z, m = 0) => { for (const v of dry) if (inDry(v, x, y, z, m)) return v; return null; };
  const heightAt = (x, z) => level + waves.height(x, z);
  const depthAt = (x, z) => {
    const d = Math.max(0, level - terrain.heightAt(x, z));
    if (d < harbour.depth && harbour.sdf(x, z) < 0) return harbour.depth;
    return d;
  };
  const isDryPoint = (x, y, z) => {
    if (dryAt(x, y, z)) return true;
    const r = plan.roomAt(x, y, z);
    return !!(r && !r.outdoor && !(r.tags || []).includes('flooded'));
  };
  const hasWater = (x, z) => harbour.sdf(x, z) < 0 || (field.inside(x, z) ? field.bedAt(x, z) < 0.5 || terrain.heightFast(x, z) < level : terrain.heightFast(x, z) < level);
  const isUnderwater = (p) => {
    p = toVec(p); if (!p) return false;
    if (p[1] > level + 3) return false;
    if (p[1] >= heightAt(p[0], p[2])) return false;
    if (isDryPoint(p[0], p[1], p[2])) return false;
    if (harbour.sdf(p[0], p[2]) < 0) return true;
    return terrain.heightAt(p[0], p[2]) < level;
  };
  Object.assign(W, { heightAt, depthAt, isUnderwater, dryAt, hasWater });

  // ---------------- environment-driven state ----------------
  const S = W.state;
  Object.assign(S, { mode: 0, visible: true, coverage: 1, mist: 0, ice: 0, leaves: 0, rain: 0, snap: true, drift: [0, 0], mdrift: [0, 0], lastHour: world.hour, uw: 0 });
  const snap = () => { S.snap = true; };
  ctx.events.on('time:set', snap);
  ctx.events.on('season:changed', snap);
  ctx.events.on('weather:changed', (e) => { if (!(e.transition > 0)) snap(); });
  ctx.events.on('terrain:changed', () => { S.rebake = true; });

  const windows = plan.windows.filter((w) => (w.tags || []).includes('underwater') || w.pos[1] < level - 0.5);

  function targets() {
    const w = world.weather, sw = world.seasonW, h = world.hour;
    const { rise, set } = S.sun || (S.sun = world.sunTimes());
    const dawn = Math.exp(-(((h - rise - 0.3) / 1.8) ** 2)), dusk = Math.exp(-(((h - set - 0.8) / 1.6) ** 2));
    const calm = 1 - smoothstep(0.3, 0.8, world.wind.strength);
    const seasonal = sw[0] * 0.55 + sw[1] * 0.15 + sw[2] * 0.6 + sw[3] * 0.3;
    let mist = (Math.max(0, w.mist - 0.08) * 0.9 + seasonal * (dawn * 1.0 + dusk * 0.35 + world.night * 0.3)) * calm;
    mist = Math.max(mist, w.fog * 0.5 * calm);
    if (world.env.rx) mist *= 0.6; // the full atmosphere already lays mist over the lake
    const ice = smoothstep(0.55, 0.95, sw[3]) * (1 - smoothstep(0.9, 1.4, world.wind.strength) * 0.5);
    const leaves = smoothstep(0.25, 0.8, sw[2]) + 0.06 * sw[3] * (1 - ice);
    return { mist: tune.mist >= 0 ? tune.mist : saturate(mist), ice: tune.ice >= 0 ? tune.ice : ice, leaves: tune.leaves >= 0 ? tune.leaves : saturate(leaves) };
  }

  // ---------------- per-frame simulation ----------------
  W.update = (dt) => {
    if (S.rebake) { S.rebake = false; field.bake(); grid.rebuild(); W.onRebake?.(); }
    const dh = Math.abs(world.hour - S.lastHour); if (Math.min(dh, 24 - dh) > 0.5) S.snap = true;
    S.lastHour = world.hour;
    if (S.season !== world.season) { if (S.season === undefined || Math.abs(S.season - world.season) > 0.01) { if (S.season !== undefined && Math.abs(S.season - world.season) > 0.05) S.snap = true; S.season = world.season; S.sun = world.sunTimes(); } }
    const sn = S.snap; S.snap = false; if (sn) { S.hzSnap = true; refl.planner.anchor = null; }
    waves.scale = tune.waves;
    const windT = world.wind.strength + world.weather.storm * 0.15;
    waves.update(dt, clock.time, windT, world.wind.angle, sn);
    if (sn || (clock.frame % 600 === 0)) fft.setWind(waves.windAngle, sn);
    const T = targets();
    for (const k of ['mist', 'ice', 'leaves']) S[k] = sn || tune[k] >= 0 || S.forced ? T[k] : damp(S[k], T[k], k === 'mist' ? 0.3 : 0.5, dt);
    S.forced = false;
    S.rain = world.weather.rain;
    const wd = world.wind.dir, ws = world.wind.strength;
    S.drift[0] += wd[0] * (0.5 + ws * 4) * dt; S.drift[1] += wd[1] * (0.5 + ws * 4) * dt;
    S.mdrift[0] += (wd[0] * (0.4 + ws * 2.5) + 0.15) * dt; S.mdrift[1] += (wd[1] * (0.4 + ws * 2.5) + 0.05) * dt;

    const cp = camera.position, f = camera.forward;
    const ahead = clamp(20 - Math.abs(cp[1] - level) * 0.2, 0, 20);
    sim.follow(cp[0] + f[0] * ahead, cp[2] + f[2] * ahead);
    W.staticGlints.length = 0;
    for (const h of W.hooks) h(dt, sn);
    I.update(dt);
    S.massDt = (S.massDt || 0) + dt;
    sim.advance(dt);
  };

  // ---------------- visibility & camera classification ----------------
  const planes = new Float32Array(24);
  function classify(cam) {
    const [x, y, z] = cam.position;
    const inH = harbour.sdf(x, z) < 4 && y < harbour.ceil + 2;
    S.shelter = inH ? harbour.shelter(x, z) : 0;
    S.camH = 0; S.rel = y - level;
    let mode = 0;
    if (y < level + 4) {
      const dv = dryAt(x, y, z) || (y < level + 1 && isDryPoint(x, y, z) ? true : null);
      if (dv) mode = y < level + 0.5 ? 3 : 0;
      else {
        const wet = inH || terrain.heightFast(x, z) < level + 0.5 || field.bedAt(x, z) < 0;
        if (wet) {
          S.camH = waves.height(x, z); S.rel = y - level - S.camH;
          S.nearMask = Math.max(cam.near * 1.2, 0.06);
          const band = S.nearMask * (0.6 + Math.tan((cam.fov * DEG) / 2)) + waves.hs * 0.05;
          if (Math.abs(S.rel) < band && tune.meniscus !== false) mode = 2;
          else if (S.rel < 0) mode = 1;
        }
      }
    }
    S.mode = mode;
  }
  function visibility(cam) {
    frustumPlanes(cam.viewProj, planes);
    const [x, y, z] = cam.position;
    let cov = 0, any = false;
    const tanH = Math.tan((cam.fov * DEG) / 2);
    for (const c of field.cells) {
      if (!sphereInFrustum(planes, c.x, level, c.z, c.r)) continue;
      any = true;
      const d = Math.max(Math.hypot(c.x - x, c.z - z), 30), hgt = Math.max(y - level, 0.5);
      // approximate solid angle of the cell
      const r3 = Math.hypot(d, hgt);
      cov += (c.cover * 10000 * (hgt / r3 + 0.02)) / (r3 * r3);
    }
    S.visible = any; S.coverage = cov / (4 * tanH * tanH * cam.aspect);
  }

  // Openings through which the lake can be seen from inside a room.
  const openings = new Map();
  function openingsOf(room) {
    let o = openings.get(room.id);
    if (o) return o;
    o = { list: [], always: false };
    for (const id of room.windows || []) {
      const w = plan.windowById[id]; if (!w || w.seeThrough === false) continue;
      const n = w.normal, sill = w.sill ?? w.pos[1] - w.height / 2;
      // steepest downward sight line the opening allows from inside the room
      const reach = Math.max(w.depth || 1.5, 1.2);
      if (!field.cells.some((c) => (c.x - w.pos[0]) * n[0] + (c.z - w.pos[2]) * n[2] > -c.r)) continue;
      o.list.push({ x: w.pos[0], y: w.pos[1], z: w.pos[2], nx: n[0], nz: n[2], hw: w.width / 2, sill, reach, r: Math.hypot(w.width, w.height) / 2 + 1 });
    }
    const facing = (x, z, nx, nz) => field.cells.some((c) => (c.x - x) * nx + (c.z - z) * nz > -c.r);
    for (const id of room.doors || []) {
      const d = plan.doorById[id]; if (!d) continue;
      const ext = d.exterior || String(d.a).startsWith('ext') || String(d.b).startsWith('ext');
      if (!ext) { if (d.width > 8 && !d.via) o.always = true; continue; }
      let nx = d.normal?.[0] ?? 0, nz = d.normal?.[d.normal.length - 1] ?? 0;
      if (!nx && !nz) { o.always = true; continue; }
      if ((d.pos[0] - room.center[0]) * nx + (d.pos[2] - room.center[1]) * nz < 0) { nx = -nx; nz = -nz; }
      if (facing(d.pos[0], d.pos[2], nx, nz)) o.list.push({ x: d.pos[0], y: d.pos[1] + d.height / 2, z: d.pos[2], nx, nz, hw: d.width / 2, sill: d.pos[1], reach: 1, r: Math.hypot(d.width, d.height) / 2 + 1 });
    }
    openings.set(room.id, o);
    return o;
  }
  function seesLake(room, cam) {
    const o = openingsOf(room);
    if (o.always) return true;
    const [x, y, z] = cam.position;
    for (const w of o.list) {
      if (!sphereInFrustum(planes, w.x, w.y, w.z, w.r)) continue;
      const back = Math.max(0, (w.x - x) * w.nx + (w.z - z) * w.nz);
      if (back < 4) return true;
      const drop = y - w.sill; if (drop <= 0.02) continue;
      const slope = (drop / (back + w.reach)) * 1.15;
      const side = Math.abs((w.x - x) * w.nz - (w.z - z) * w.nx);
      for (const c of field.cells) {
        const dx = c.x - x, dz = c.z - z, fwd = dx * w.nx + dz * w.nz;
        if (fwd < back) continue;
        const d = Math.hypot(dx, dz) - c.r;
        if ((y - level) / Math.max(d, 1) > slope) continue;
        // inside the horizontal wedge through the opening
        const lat = (dx * w.nz - dz * w.nx) - ((w.x - x) * w.nz - (w.z - z) * w.nx) * (fwd / back);
        if (Math.abs(lat) - c.r < (w.hw + 1 + side * 0.1) * (fwd / back) + 20) return true;
      }
    }
    return false;
  }

  refl.decide = (cam) => {
    classify(cam); visibility(cam);
    refl.want = 0;
    const mainMasked = !(renderer.mainView.mask & ctx.LAYERS.default);
    S.off = mainMasked;
    if (mainMasked || renderer.debugMode === 100) return;
    if (!tune.reflections) return;
    if (S.mode === 0 || S.mode === 2) {
      if (!S.visible) return;
      const room = world.interiorRoom && plan.roomById[world.interiorRoom];
      if (room && !(room.windows?.length) && !room.outdoor && world.interior > 0.9) return;
      if (room && !room.outdoor && world.interior > 0.9 && S.shelter < 0.05 && !ctx.isCapture) {
        if (S.gateRoom !== room || renderer.mainView.cut || (S.gateT = (S.gateT || 0) + 1) % 6 === 0) {
          S.gateRoom = room;
          if (seesLake(room, cam)) S.gateHold = 60; else S.gateHold = renderer.mainView.cut ? 0 : Math.max(0, (S.gateHold || 0) - 6);
        }
        if (!S.gateHold) return;
      } else S.gateRoom = null;
      if (S.coverage < 0.002 && cam.position[1] - level > 5) return;
      refl.want = 1;
      // scale with importance; hysteresis handled by quantising
      let sc = tune.reflScale * (renderer.settings.reflectionScale || 1);
      if (S.coverage < 0.04 || room) sc *= 0.6; else if (waves.wind > 0.9) sc *= 0.7;
      if (renderer.height > 1600) sc *= 0.75;
      refl.lod = (S.coverage < 0.08 ? 3.5 : 2.5) * ((renderer.settings.reflectionScale || 1) < 1 ? 1.3 : 1);
      refl.inside = S.shelter > 0.3; // the harbour's quays and lanterns may live on the interior layer
      if (refl.inside) { refl.lod = 1.5; sc = tune.reflScale; }
      if (sc !== S.sc) { S.scHold = (S.scHold || 0) + 1; if (S.sc === undefined || S.scHold > 90 || renderer.mainView.cut) { S.sc = sc; refl.setScale(sc); S.scHold = 0; } } else S.scHold = 0;
    } else if (S.mode === 1) {
      const depth = -S.rel;
      if (depth > 35 || S.shelter > 0.8) return;
      const q = refl.planner.plan(cam, level, depth, tune.ior, tune.window, refl.view.width / refl.view.height, 0.8 + waves.hs);
      if (!q) return;
      refl.refr = q; refl.want = 2;
      if (S.sc !== 0.5) { S.sc = 0.5; refl.setScale(0.5); }
    }
  };

  // ---------------- uniforms ----------------
  const lum = (c) => c[0] * 0.2126 + c[1] * 0.7152 + c[2] * 0.0722;
  function writeUniforms(cam) {
    const E = world.env, w = world.weather, t = clock.time;
    const sea = waves.wind * tune.chop;
    U.set('time', t % 3600, clock.dt, level, S.rel);
    U.set('cam', cam.position[0], cam.position[1], cam.position[2], S.mode);
    U.set('sea', sea, Math.max(waves.hs, 0.01), tune.chop, S.rain);
    U.set('wind', Math.cos(waves.windAngle), Math.sin(waves.windAngle), world.wind.strength, clamp(0.5 + world.wind.gust, 0, 1.2));
    U.set('drift', S.drift[0] % 100000, S.drift[1] % 100000, S.mdrift[0], S.mdrift[1]);
    // slope scales per cascade (1.0 == mss 0.05). Cox-Munk: mss ~ 0.003 + 0.005*U
    const s = Math.max(sea, 0);
    const lo = smoothstep(0.0, 0.3, s), mid = smoothstep(0.2, 0.6, s), hi = smoothstep(0.5, 1.3, s);
    const c0 = 0.025 + 0.02 * lo + 0.16 * mid + 0.6 * hi;
    const c1 = 0.02 + 0.03 * lo + 0.17 * mid + 0.5 * hi;
    const c2 = 0.015 + 0.035 * lo + 0.2 * mid + 0.4 * hi;
    const c3 = 0.012 + 0.04 * lo + 0.16 * mid + 0.3 * hi + S.rain * 0.1;
    const cs = tune.casc || [1, 1, 1, 1];
    const hush = lerp(1, 0.75, world.night * (1 - smoothstep(0.25, 0.5, s)));
    U.set('casc', c0 * cs[0] * hush, c1 * cs[1] * hush, c2 * cs[2] * hush, c3 * cs[3]);
    U.set('cascL', ...CASCADES);
    U.set('field', field.x0, field.z0, 1 / field.w, 1 / field.h);
    const a = sim.A.shown, b = sim.B.shown;
    U.set('simA', a[0], a[1], 1 / sim.A.size, sim.activeA ? 1 : 0);
    U.set('simB', b[0], b[1], 1 / sim.B.size, sim.activeB ? 1 : 0);
    U.set('env', S.leaves, S.mist, S.ice, smoothstep(0.55, 1.15, sea));

    // optics: peaty, cold, green-black
    const murk = (1 + w.storm * 0.3 + world.seasonW[2] * 0.1) / tune.clarity;
    const ab = tune.absorb || [0.75, 0.42, 0.50];
    U.set('absorb', ab[0] * murk, ab[1] * murk, ab[2] * murk, murk);
    const scat = tune.scatter || [0.010, 0.021, 0.019];
    const key = E.lightColor, L = E.lightDir;
    const amb = E.rx?.ambUp && E.rx.ambSide ? [0, 1, 2].map((i) => lerp(E.rx.ambSide[i], E.rx.ambUp[i], 0.6)) : [0, 1, 2].map((i) => lerp(E.skyHorizon[i], E.skyZenith[i], 0.6) * (E.ambient ?? 1));
    U.set('amb', amb[0], amb[1], amb[2], 0);
    const ly = Math.max(L[1], 0);
    const kin = key.map((v) => (v * ly) / Math.PI);
    const lightIn = amb.map((v, i) => v + kin[i]);
    const keyF = saturate(lum(kin) / Math.max(lum(lightIn), 1e-6));
    const direct = keyF * (1 - w.overcast * 0.7);
    U.set('scatter', scat[0], scat[1], scat[2], tune.caustics * saturate(direct * 1.5) * (E.lightIsMoon ? 0.4 : 0.95));
    // refracted sun
    const hx = L[0] / 1.333, hz = L[2] / 1.333; const Lw = v3.norm([hx, Math.sqrt(Math.max(0.05, 1 - hx * hx - hz * hz)), hz]);
    // underwater light: lift a floor at night so dives are not pure black
    const night = world.night;
    const floorL = [0.004, 0.007, 0.008].map((v) => v * (0.4 + night));
    const ul0 = lightIn.map((v, i) => v + floorL[i]), ull = lum(ul0);
    const ul = ul0.map((v) => lerp(v, ull, 0.55));
    U.set('light', ul[0], ul[1], ul[2], keyF);
    const gr = tune.godrays * saturate(direct * 1.6) * smoothstep(0.05, 0.3, L[1]) * (E.lightIsMoon ? 1.0 : 1.5) * (1 - S.shelter);
    U.set('lightDirW', Lw[0], Lw[1], Lw[2], S.mode ? gr : 0);
    const ex = tune.ext || [0.115, 0.072, 0.08];
    // the deeps are colder and greyer than the peaty margins
    if (S.mode === 3) W.onDry?.();
    const deepK = S.mode === 1 ? smoothstep(14, 42, -S.rel) * (tune.deepMood ?? 1) : 0, ek = murk * lerp(1, 0.62, deepK) * (S.mode === 3 && S.hallsGlass ? (tune.glassK ?? 0.6) : 1);
    U.set('ext', ex[0] * ek * lerp(1, 0.78, deepK), ex[1] * ek * lerp(1, 1.02, deepK), ex[2] * ek * lerp(1, 0.9, deepK), 80);
    const sw = tune.scatW || [0.040, 0.066, 0.058];
    const depth = Math.max(0, -S.rel);
    // eye adaptation with depth
    const adapt = S.mode === 1 || S.mode === 2 ? Math.min(3.2, Math.exp(depth * 0.03)) * lerp(1, 0.95, deepK) : 1;
    S.adapt = S.mode === 2 ? 1 : adapt;
    U.set('scatW', sw[0] * lerp(1, 0.62, deepK), sw[1] * lerp(1, 0.5, deepK), sw[2] * lerp(1, 0.68, deepK), tune.winGain ?? lerp(2.0, 0.8, world.daylight) );
    const expo = E.exposure || 1;
    U.set('tune', tune.glitter * lerp(0.1, 1.4, night), tune.distort * lerp(1, 0.85, night), tune.reflGain ?? 1, tune.debug);
    U.set('tune2', S.adapt * (tune.uwGain ?? 1), tune.ior, tune.transGain ?? 0.8, tune.downK ?? 0.16);
    U.set('misc', S.shelter, S.nearMask || 0.1, tune.quality, waves.sharp);

    // secondary view
    const rv = refl.view, on = refl.want !== 0;
    if (on) { U.set('reflVP', rv.viewProj); U.set('reflInvVP', rv.invViewProj); }
    U.set('reflCam', rv.position[0], rv.position[1], rv.position[2], on ? refl.mode : 0);
    U.set('reflInfo', rv.width, rv.height, rv.near, refl.ensure().mips);

    waves.write(U);
    horizon.update(E.lightIsMoon ? world.moonDir : world.sunDir, S.hzSnap); S.hzSnap = false; horizon.write(U);
    S.yExt = waves.hs * 1.5 + (waves.nSwells || waves.nRings ? 1 : 0) + 0.5;
    U.set('envp', waves.env1, waves.env2, S.yExt, 0);

    // dry volumes near the camera
    const cp = cam.position;
    let nd = 0, cross = 0;
    const near = dry.map((v) => [Math.hypot(v.c[0] - cp[0], v.c[2] - cp[2]) - Math.max(v.h[0], v.h[2]), v]).filter((e) => e[0] < 400).sort((p, q) => p[0] - q[0]);
    for (const [, v] of near) {
      if (nd >= NDRY) break;
      if (S.mode === 0 && !v.crosses && cp[1] > level + 60) continue;
      U.setAt('dry', nd * 2, v.c[0], v.c[1], v.c[2], v.yaw); U.setAt('dry', nd * 2 + 1, v.h[0], v.h[1], v.h[2], v.round ? 1 : 0);
      if (v.crosses) cross = 1; nd++;
    }
    U.setAt('envp', 0, waves.env1, waves.env2, S.yExt, cross);

    let nh = 0;
    for (const h of W.hulls) { if (nh >= NHULLS) break; U.setAt('hulls', nh * 2, h.x, h.y, h.z, h.yaw); U.setAt('hulls', nh * 2 + 1, 2.5, 0.85, h.pitch, h.roll); nh++; }
    U.set('counts', waves.nRings, waves.nSwells, nh, nd);

    // glint lights: our lanterns plus other punctual lights near the water
    let ng = 0;
    const cand = [];
    for (const g of W.glints) cand.push(g);
    for (const g of W.staticGlints) cand.push(g);
    {
      const LS = ctx.lights.lights;
      for (let i = 0; i < LS.length; i++) {
        const l = LS[i];
        if (!l.enabled || l.intensity <= 0 || l.tag === 'water' || l.direction) continue;
        const p = l.position; if (p[1] > level + 40 || p[1] < level - 90) continue;
        const d = Math.hypot(p[0] - cp[0], p[2] - cp[2]); if (d > (S.mode ? 60 : 500)) continue;
        if (p[1] < level !== (S.mode === 1)) continue;
        if (!hasWaterQuick(p[0], p[2]) || dryAt(p[0], p[1], p[2], 1)) continue;
        let k = l.intensity * (l.nightOnly ? night : 1) * (l.specular ?? 1);
        if (l.group) k *= ctx.lights.getGroup(l.group);
        if (k <= 0.01) continue;
        // other teams' lamps are often broad fill sources; keep their glitter modest
        if (S.mode !== 1) k = (k / (1 + k / 30)) * 0.45;
        cand.push({ x: p[0], y: p[1], z: p[2], r: l.color[0] * k, g: l.color[1] * k, b: l.color[2] * k, size: clamp(l.size, 0.12, 0.3), d });
      }
    }
    cand.sort((p, q) => p.d - q.d);
    for (const g of cand) {
      if (ng >= NGLINTS) break;
      if ((g.y < level) !== (S.mode === 1) && S.mode !== 2) continue;
      const k = S.mode === 1 ? 1 : (tune.glintGain ?? 0.5);
      U.setAt('glints', ng * 2, g.x, g.y, g.z, g.size); U.setAt('glints', ng * 2 + 1, g.r * k, g.g * k, g.b * k, g.own ? 0.0008 : 0.0004); ng++;
    }
    let nw = 0;
    if (S.mode === 3) {
      const ws2 = windows.map((q) => [Math.hypot(q.pos[0] - cp[0], q.pos[2] - cp[2]), q]).filter((e) => e[0] < 40).sort((p, q) => p[0] - q[0]);
      for (const [, q] of ws2) { if (nw >= NWIN) break; U.setAt('wins', nw * 2, q.pos[0], q.pos[1], q.pos[2], q.width); U.setAt('wins', nw * 2 + 1, q.normal[0], q.normal[2], q.height, 1); nw++; }
    }
    U.set('counts2', ng, I.write(U), nw, waves.n);
    const vz = W.village;
    U.set('village', vz ? vz.x : 0, vz ? vz.z : 0, vz ? vz.r : 1, vz ? (tune.villageGlow ?? 0.006) * (0.5 + night) : 0);
    U.set('misc2', tune.bed ?? 0.6, tune.bedGain ?? 1.0, tune.geoGain ?? 1, vz ? vz.y + 6 : 0);
    U.set('misc3', (S.noIntCaust ? 0 : tune.interiorCaustics) * (0.25 + 0.75 * world.daylight), tune.window, (tune.villageLamp ?? 1) * lerp(0.45, 1.6, world.daylight), 0);
    U.set('below', refl.refr?.tiled ? 1 : 0, tune.wobble, (tune.belowAbs ?? 0.8) * murk, tune.rim ?? 1);
    S.spray = smoothstep(0.7, 1.15, sea) * Math.max(0, tune.spray) * (1 - S.ice);
    U.set('look', mass.write(U, cam, S.massDt || 0, S.mode === 0), deepK, S.spray, night);
    S.massDt = 0;
    const dk = tune.down || [0.075, 0.05, 0.056];
    U.set('downK', dk[0] * murk, dk[1] * murk, dk[2] * murk, 0);
    gpu.write(ubo, U.f32);
  }
  const hasWaterQuick = (x, z) => field.bedAt(x, z) < 2 || harbour.sdf(x, z) < 6;

  // ---------------- frame resources ----------------
  let F = null;
  function frameRes(c) {
    const R = refl.ensure();
    if (F && F.ver === c.view.version && F.rver === refl.version) return F;
    if (F && F.ver !== c.view.version) { F.rays.destroy(); F.rays2.destroy(); }
    const keep = F && F.ver === c.view.version ? F : null;
    const rw = Math.max(1, c.width >> 2), rh = Math.max(1, c.height >> 2);
    const rays = keep?.rays || tex(gpu, 'rays', rw, rh), rays2 = keep?.rays2 || tex(gpu, 'rays2', rw, rh);
    const raysV = rays.createView(), rays2V = rays2.createView();
    gpu.write(blurU[0], new Float32Array([1 / rw, 0, 0, 0])); gpu.write(blurU[1], new Float32Array([0, 1 / rh, 0, 0]));
    F = { ver: c.view.version, rver: refl.version, rays, raysV, rays2, rays2V,
      bh: gpu.bindGroup(blurL, [raysV, gpu.samplers.linear, blurU[0]]), bv: gpu.bindGroup(blurL, [rays2V, gpu.samplers.linear, blurU[1]]),
      surf: gpu.bindGroup(sL.L, [c.colorCopyView, c.depthCopyView, R.view, R.streak, c.normalView, refl.dome]),
      bed: gpu.bindGroup(bL.L, [c.colorCopyView, c.depthView, c.normalView]),
      raysBG: gpu.bindGroup(rL.L, [c.depthView]),
      comp: gpu.bindGroup(cL.L, [c.colorCopyView, c.depthView, raysV, renderer.dummy.black, c.normalView]) };
    return F;
  }
  W.frameRes = frameRes;

  const active = () => !S.off && (S.visible || S.mode !== 0);

  renderer.addPass({ name: 'water.compute', stage: 'compute', order: 0, execute(c) {
    if (c.simulateOnly) { sim.run(c.encoder, clock.time, world.wind.dir[0] * 0.1, world.wind.dir[1] * 0.1); return; }
    pipes.check();
    // refl.decide normally ran this frame; make sure state is fresh even if the view was culled from the list
    if (!refl.view || refl.view.enabled === false) { refl.decide(c.camera); refl.want = 0; }
    writeUniforms(c.camera);
    sim.run(c.encoder, clock.time, world.wind.dir[0] * (0.05 + world.wind.strength * 0.2), world.wind.dir[1] * (0.05 + world.wind.strength * 0.2));
    if (!active()) return;
    // indoors with the lake out of sight the wave field only needs an occasional refresh
    if (S.fftRan && S.gateRoom && !S.gateHold && S.mode === 0 && clock.frame % 8) return;
    S.fftRan = true;
    const pass = gpu.beginComputePass(c.encoder, 'water.fft');
    fft.run(pass, clock.time, 0.6 + 0.6 * saturate(waves.wind));
    pass.end();
    if (S.mode !== 0 || c.camera.position[1] - level < 80) caustics.run(c.encoder, clock.time);
  } });

  renderer.addPass({ name: 'water.bed', stage: 'afterSky', order: 50, execute(c) {
    if (!active() || renderer.debugMode) return;
    if (S.mode === 0 && (c.camera.position[1] - level > 150)) return;
    const f = frameRes(c);
    c.copyColor();
    drawFS(gpu, c.encoder, 'water.bed', c.colorView, pBed.pipe, [c.globalBG, commonBG, f.bed]);
  } });

  function composite(c) {
    const f = frameRes(c);
    if (U.f32[U.fields.lightDirW.off + 3] > 0) {
      drawFS(gpu, c.encoder, 'water.rays', f.raysV, pRays.pipe, [c.globalBG, commonBG, f.raysBG]);
      drawFS(gpu, c.encoder, 'water.rays', f.rays2V, pBlur, [f.bh]);
      drawFS(gpu, c.encoder, 'water.rays', f.raysV, pBlur, [f.bv]);
    }
    c.copyColor();
    drawFS(gpu, c.encoder, 'water.under', c.colorView, pComp.pipe, [c.globalBG, commonBG, f.comp]);
  }

  renderer.addPass({ name: 'water.surface', stage: 'afterWater', order: -50, execute(c) {
    S.drawn = false;
    if (!active()) return;
    const f = frameRes(c);
    if (refl.want === 2) {
      const E = world.env, k = 1 - (world.weather.overcast || 0) * 0.8, G = refl.glow;
      G.dir = E.lightDir; G.col = [E.lightColor[0] * k, E.lightColor[1] * k, E.lightColor[2] * k]; G.cap = 12 / Math.max(renderer.exposure || 1, 0.05);
    }
    if (refl.want !== 0 && refl.view.rendered) refl.process(c.encoder, world.env.exposure || 1, world.night, tune.streak ?? (0.05 + 0.10 * saturate(waves.wind * 1.5)), refl.mode === 1);
    const amp = waves.hs;
    const n = S.mode === 1 && S.rel < -40 ? 0 : grid.update(c.camera.position, c.view.planes, level, { quality: tune.quality, min: amp < 0.03 && !waves.nRings ? 2 : amp < 0.15 ? 1 : 0, amp: S.yExt - 0.5 });
    const p = gpu.beginRenderPass(c.encoder, 'water.surface', {
      colorAttachments: [{ view: c.colorView, loadOp: 'load', storeOp: 'store' }],
      depthStencilAttachment: { view: c.depthView, depthLoadOp: 'load', depthStoreOp: 'store' } });
    if (n) {
      p.setPipeline(pSurf.pipe); p.setBindGroup(0, c.globalBG); p.setBindGroup(1, commonBG); p.setBindGroup(2, f.surf);
      p.setVertexBuffer(0, grid.vbuf); p.setIndexBuffer(grid.ibuf, 'uint16');
      p.drawIndexed(grid.indexCount, n);
      gpu.countDraw((n * grid.indexCount) / 3);
    }
    p.end();
    S.drawn = true; S.patches = n;
    if (n) c.copyDepth();
    if (renderer.debugMode) return;

    if (S.mode === 3 || (S.mode !== 0 && tune.earlyComp)) { composite(c); W.afterComposite?.(c, f); }
  } });
  // mist lies over anything other teams composite onto the surface
  renderer.addPass({ name: 'water.mist', stage: 'afterWater', order: 40, execute(c) { if (S.drawn && !renderer.debugMode) W.afterSurface?.(c, frameRes(c)); } });
  renderer.addPass({ name: 'water.under', stage: 'afterTransparent', order: 900, execute(c) {
    if (!S.drawn || renderer.debugMode || tune.earlyComp) return;
    if (S.mode === 1 || S.mode === 2) { composite(c); W.afterComposite?.(c, frameRes(c)); }
  } });

  // ---------------- service ----------------
  let emitting = false;
  const fwd = (type, o) => { emitting = true; try { ctx.events.emit(type, o); } finally { emitting = false; } };
  ctx.events.on('water:disturb', (e) => { if (!emitting) I.disturb(e); });
  ctx.events.on('water:splash', (e) => { if (!emitting) I.disturb(e, true); });
  ctx.events.on('water:wake', (e) => {
    if (emitting || !e) return;
    if (e.remove === true || e.stop === true) { for (const w of I.wakes) if (w.id === e.id) w.remove(); return; }
    const ex = e.id !== undefined && [...I.wakes].find((w) => w.id === e.id);
    if (ex) { ex.set(e.position ?? e.pos); ex.age = 0; return; }
    const o = { ...e };
    if (!o.follow && o.duration === undefined && o.life === undefined) o.life = o.id !== undefined ? 20 : o.velocity ? 6 : 0;
    if (!o.follow && !o.velocity && o.id === undefined) { I.disturb({ position: o.position, radius: o.radius ?? o.size ?? 1, strength: o.strength ?? 0.6 }); return; }
    const w = I.addWake(o); try { e.handle = w; } catch {}
  });
  // magic normally turns fx:burst splashes into disturbances itself
  ctx.events.on('fx:burst', (e) => {
    if (!e || (e.kind || e.type) !== 'splash' || ctx.services.get('magic')) return;
    const p = toVec(e.position || e.pos); if (!p || Math.abs(p[1] - level) > 3 || depthAt(p[0], p[2]) <= 0) return;
    const k = e.scale || 1; I.disturb({ position: p, radius: 1.5 * k, strength: 0.6 * k, sound: false }, true);
  });
  ctx.events.on('squid:appear', (e) => I.squidAppear(e));
  ctx.events.on('squid:hide', () => I.squidHide());

  const api = {
    level, heightAt, depthAt, isUnderwater,
    normalAt(x, z, e = 0.35) {
      const dx = waves.height(x + e, z) - waves.height(x - e, z), dz = waves.height(x, z + e) - waves.height(x, z - e), l = Math.hypot(dx, 2 * e, dz);
      return [-dx / l, (2 * e) / l, -dz / l];
    },
    disturb(o) { if (!o) return; I.disturb(o, !!o.splash); fwd('water:disturb', o); },
    splash(o) { if (!o) return; I.disturb(o, true); fwd('water:splash', o); },
    addWake(o = {}) { const w = I.addWake(o); fwd('water:wake', o); return w; },
    addSwell: (o) => I.addSwell(o),
    reflection: refl.view,
    /** true when (x,z) is open water (lake or harbour basin) */
    isWater: (x, z) => depthAt(x, z) > 0,
    shoreDistance: (x, z) => field.shoreAt(x, z),
    inHarbour: (x, z) => harbour.sdf(x, z) < 0,
    get state() { return { waveHeight: waves.hs, wind: waves.wind, mist: S.mist, ice: S.ice, leaves: S.leaves, underwater: S.mode === 1, cameraMode: ['above', 'under', 'waterline', 'interior'][S.mode] }; },
    settings: tune,
    /** Intersect a ray with the water plane. */
    raycast(o, d, maxDist = 2000) {
      if (Math.abs(d[1]) < 1e-5) return null;
      let t = (level - o[1]) / d[1]; if (t < 0 || t > maxDist) return null;
      for (let i = 0; i < 3; i++) t = (heightAt(o[0] + d[0] * t, o[2] + d[2] * t) - o[1]) / d[1];
      const p = [o[0] + d[0] * t, o[1] + d[1] * t, o[2] + d[2] * t];
      return depthAt(p[0], p[2]) > 0 ? { distance: t, point: p } : null;
    },
    _debug: W,
  };
  W.api = api;
  W.loadMs = performance.now() - t0;
  W.update(0);
  return W;
}
