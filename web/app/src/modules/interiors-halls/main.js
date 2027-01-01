// halls: Great Hall, Entrance Hall, house common rooms, dormitories and the window study.
import { roomOwner } from '../../world/ownership.js';
import { createMaterials, warmMaterials } from './materials.js';
import { createFX, compileFX, FLAME } from './fx.js';
import { World, Room, updateMovers } from './room.js';
import { planDoors, buildDoors, setDoor, updateDoors } from './doors.js';
import { clamp, lerp, smoothstep, saturate } from './kit.js';
import { loadBuilders, roomOptions } from './builders.js';
import { liftChimneys } from './coexist.js';
import { addViews, viewOf } from './views.js';
import { startArt } from './art.js';
import { setupPaintJobs, paintStats, dropPaint } from './paintjobs.js';

function pickRooms(ctx) {
  const only = ctx.params.get('halls');
  const filt = only ? only.split(',') : null;
  const want = (rid) => !filt || filt.some((f) => rid === f || rid.startsWith(f));
  return ctx.plan.rooms.filter((r) => roomOwner(r) === 'halls' && want(r.id));
}
function begin(ctx) {
  const rooms = pickRooms(ctx);
  setupPaintJobs(ctx);
  return { rooms, loaded: loadBuilders(ctx, rooms), art: typeof Worker !== 'undefined' ? startArt() : null };
}

export function createModule(id = 'interiors-halls') {
  let W = null;
  return {
    id, order: 42, alwaysUpdate: true,
    // room modules load and artwork is painted while earlier modules initialise
    async prepare(ctx) {
      try { return begin(ctx); } catch (e) { console.warn('[halls] prepare skipped', e); return null; }
    },
    warm(ctx) { ctx.gpu.claimLabels?.(ctx.id, 'halls.', 'stu.', 'huf.'); warmMaterials(ctx); },
    async init(ctx) {
      const t0 = performance.now();
      ctx.gpu.claimLabels?.(ctx.id, 'halls.', 'stu.', 'huf.');
      let { rooms, loaded, art } = ctx.prepared || begin(ctx);
      const now = pickRooms(ctx);
      if (now.length !== rooms.length || now.some((r, i) => r !== rooms[i])) { rooms = now; loaded = loadBuilders(ctx, rooms); }
      const rx = !!ctx.world.env.rx; // renderer with per-room GI and volumetric fog
      // stand-in for the world while room shaders compile ahead of time
      const E = { ctx, rx, mats: null };
      let fxP = null;
      const mats = await createMaterials(ctx, (buf, bindings) => {
        fxP = compileFX(ctx, buf); fxP.catch(() => {});
        E.mats = { buf, vol: [bindings[5], bindings[6]], ids: new Map() };
        loaded.then((L) => L.warm(E, bindings)).catch(() => {});
      }, art);
      const fx = await createFX(ctx, mats, fxP);
      const t1 = performance.now();
      ctx.progress?.(0.25);
      W = new World(ctx, mats, fx);
      W.autoDoors = !ctx.isCapture; W.autoSecret = false;
      W.api = {}; W.providers = []; W.after = []; W.onStart = []; W.late = [];
      W.rx = rx;

      const { BUILDERS, doorOverrides } = await loaded;
      for (const [n, i] of E.mats.ids) mats.ids.set(n, i);
      E.mats = mats;
      for (const k of ['hallWarm', 'hallFireP', 'entGem']) if (E[k]) W[k] = E[k];
      for (const r of rooms) { const b = BUILDERS.find((q) => q.match(r)); if (b) { const room = new Room(W, r, { ...(roomOptions(r) || {}), ...(b.opts?.(r) || {}) }); room.builder = b; } }
      planDoors(W, doorOverrides(W));
      W.doorList = W.doorList.filter((D) => D.sides.length);

      const timing = {};
      for (const room of W.rooms) {
        const s = performance.now();
        try { await room.builder.build(room, W); room.finish(); }
        catch (e) { ctx.error(new Error(`halls: building ${room.id} failed: ${e.stack || e}`)); room.failed = true; room.kits = {}; }
        timing[room.builder.name] = (timing[room.builder.name] || 0) + performance.now() - s;
        ctx.progress?.(0.25 + 0.7 * (W.rooms.indexOf(room) + 1) / W.rooms.length);
      }
      try { buildDoors(W); } catch (e) { ctx.error(e); }
      for (const room of W.rooms) for (const [name, k] of Object.entries(room.kits)) {
        if (k.icount) room.addBatch(ctx.scene.add(k, { name: `halls.${room.id}.pass.${name}`, layers: 'interior', castShadow: true, shadowDistance: 80, lightGroup: room.gid }), 0);
        room.kits = {};
      }
      W.flushPools();
      for (const f of W.after) { try { f(); } catch (e) { ctx.error(e); } }
      await Promise.all(W.late);
      W.late = null; W.hallWarm = null;
      await mats.store.settle();
      if (ctx.isCapture) dropPaint();
      ctx.events.on('quality:changed', (e) => { mats.setQuality(e?.level); });
      if (ctx.renderer.settings?.quality) mats.setQuality(ctx.renderer.settings.quality);

      const castle = ctx.services.get('castle');
      const release = (c) => { for (const b of new Set(W.rooms.map((r) => r.plan.building))) if (ctx.plan.building(b)) { try { c.releaseShellCollision?.(b); } catch (e) { /* ignore */ } } };
      if (castle) release(castle); else ctx.services.use('castle', release);

      setupRuntime(W);
      addViews(W);
      W.timing = { materials: Math.round(t1 - t0), ...Object.fromEntries(Object.entries(timing).map(([k, v]) => [k, Math.round(v)])), total: Math.round(performance.now() - t0) };
      ctx.log('built', JSON.stringify(W.timing), JSON.stringify(W.stats));
      provide(W);
    },
    start(ctx) {
      if (!W) return;
      for (const f of W.onStart) { try { f(); } catch (e) { ctx.error(e); } }
      try { liftChimneys(W); } catch (e) { /* optional */ }
    },
    update(dt, ctx) { if (W?.tick) W.tick(dt); },
  };
}

function setupRuntime(W) {
  const { ctx, mats } = W, world = ctx.world;
  const rl = ctx.services.get('roomLights');
  let lastHour = world.hour, jump = true, frame = 0;
  ctx.events.on('time:set', () => { jump = true; });
  ctx.events.on('season:changed', () => { jump = true; });
  W.env = { day: [0, 0, 0], dayK: 0, exposure: 1 };

  const groupLevel = (r) => (rl ? rl.get(r.id) : ctx.lights.getGroup(r.gid));
  let settle = 0;
  const ambComp = W.rx ? 0.7 : 1.15, dayComp = W.rx ? 0.45 : 1.0;
  mats.G(6, 1, W.rx ? 0.75 : 1.1, W.rx ? 0.3 : 0.55, 1);

  ctx.lights.addProvider((w) => {
    const t = ctx.clock.time, g = W.gain * W.lightComp;
    for (const r of W.rooms) {
      if (!r.tierVis[1] && !(r.farLights && r.tierVis[0])) continue;
      const L = r.lights;
      for (let i = 0; i < L.length; i++) {
        const l = L[i];
        if (l.on <= 0) continue;
        let k;
        switch (l.mode) {
          case 'room': k = r.level; break;
          case 'fire': k = Math.max(r.level, 0.55); break;
          case 'torch': k = Math.max(r.level, 0.45); break;
          case 'always': k = 1; break;
          case 'day': k = W.env.dayK; break;
          case 'night': k = world.night; break;
          default: k = r.level;
        }
        k *= l.i * l.on * l.k * g;
        if (k < 0.01) continue;
        if (l.flicker) { const s = l.seed; k *= 1 + l.flicker * (Math.sin(t * 11 + s) * 0.5 + Math.sin(t * 23.7 + s * 1.3) * 0.3 + Math.sin(t * 5.3 + s * 2.1) * 0.4); }
        let c = l.color;
        if (l.mode === 'day') c = W.env.dayCol;
        w.push(l.p[0], l.p[1], l.p[2], l.r, c[0] * k, c[1] * k, c[2] * k, l.size, l.vol);
      }
    }
    for (const f of W.providers || []) f(w, t);
  });
  W.lightComp = 1;

  W.tick = (dt) => {
    frame++;
    const cam = ctx.camera.position, E = world.env;
    let dh = Math.abs(world.hour - lastHour); dh = Math.min(dh, 24 - dh);
    if (dh > 0.5) jump = true; lastHour = world.hour;
    // the light schedule is applied after module updates, so keep snapping for a few frames
    if (jump) settle = 4; else if (settle > 0) { settle--; jump = true; }

    // daylight summary
    const sky = [0, 1, 2].map((i) => (E.skyZenith[i] * 0.5 + E.skyHorizon[i] * 0.5) * (E.ambient ?? 1));
    const sun = E.lightIsMoon ? [0, 0, 0] : E.lightColor;
    const dl = world.daylight;
    const dayCol = [0, 1, 2].map((i) => sky[i] + sun[i] * 0.08);
    const mx = Math.max(dayCol[0], dayCol[1], dayCol[2], 1e-4);
    W.env.day = dayCol; W.env.dayK = dl * (1 - world.weather.storm * 0.5); W.env.dayCol = dayCol.map((c) => c / mx); W.env.sky = sky;
    const shaftK = saturate(world.daylight * 1.2) * (1 - world.weather.overcast * 0.75);
    const sc = E.lightIsMoon ? [0.5, 0.6, 1] : [0, 1, 2].map((i) => lerp(E.sunColor[i], 1, 0.3));
    mats.G(12, sc[0], sc[1], sc[2], E.lightIsMoon ? 0 : shaftK);

    // inside an enclosed room, distant showpiece rooms cannot be seen through their windows
    const here = ctx.plan.roomAt(cam[0], cam[1], cam[2]);
    const enclosed = here && !here.outdoor && !here.virtual && (W.byId.has(here.id) || here.underground) ? here : null;
    for (const r of W.rooms) {
      if (r.failed) continue;
      const d = r.distTo(cam); r.dist = d;
      let vd = W.noCull ? 0 : d;
      if (enclosed && !W.noCull && d > (enclosed.underground || r.plan.underground || !r.windows.length ? 30 : 90) && enclosed.id !== r.id && !enclosed.connections?.includes(r.id)) vd = 1e6;
      r.setVis(vd);
      let target = groupLevel(r);
      const manual = ctx.lights.groupList[r.gid]?.manual;
      if (!manual) target = r.levelFn ? r.levelFn(target, world, r) : Math.max(r.levelFloor, target);
      if (W.forceLevel != null) target = W.forceLevel;
      r.level = jump || frame < 3 ? target : lerp(r.level, target, 1 - Math.exp(-Math.max(dt, 0) * 3));
      if (dt === 0 && Math.abs(r.level - target) > 0.001 && !ctx.clock.frozen) r.level = target;
      if ((r.tierVis[0] && (frame % 4 === r.slot % 4 || Math.abs(r.level - target) > 0.002)) || jump || frame < 3) writeLook(r);
      if (r.tierVis[0]) for (const u of r.updaters) u(dt, ctx.clock.time, jump);
    }
    W.syncPools();
    for (const u of W.updaters) u(dt, ctx.clock.time, jump);
    updateDoors(W, dt);
    updateMovers(W, dt);
    mats.flush(frame < 2);
    jump = false;
  };
  const writeLook = (r) => {
    const L = r.look, lv = r.level, s = r.slot;
    const amb = L.ambK ?? 1, base = L.base ?? 0.25;
    const kk = (base + (1 - base) * lv) * amb * W.lightComp * ambComp * W.gain;
    const day = L.day * W.lightComp * dayComp;
    const dc = W.env.day;
    const top = [0, 1, 2].map((i) => L.top[i] * kk + dc[i] * day);
    const bot = [0, 1, 2].map((i) => L.bot[i] * kk + dc[i] * day * 0.6);
    mats.R(s, 2, top[0], top[1], top[2], lv);
    mats.R(s, 3, bot[0], bot[1], bot[2], 1);
    const gk = L.glowK * lv * W.lightComp;
    mats.R(s, 4, L.glow[0] * gk, L.glow[1] * gk, L.glow[2] * gk, L.density);
    const wk = (L.winK ?? 1.0) * (L.day > 0.05 ? 1 : 0) * (W.rx ? 0.6 : 1);
    const wc = L.winCol || [dc[0] * wk, dc[1] * wk, dc[2] * wk];
    mats.R(s, 5, wc[0], wc[1], wc[2], L.env);
    const wd = r.Wd(L.win[0], L.win[1]);
    mats.R(s, 6, wd[0], wd[1], L.caustic ? L.caustic * (0.45 + 0.55 * world.daylight) : 0, L.cdepth || 0);
    mats.R(s, 7, L.ceil, L.fill, L.cper || 6.5, L.cphase || 0);
  };
  W.writeLook = writeLook;
}

/** One entry per hearth, merged from neighbouring flame emitters. */
function collectFires(W) {
  const out = [];
  const add = (r, e) => { if (e?.p && !out.some((f) => f.room === r.id && Math.hypot(f.position[0] - e.p[0], f.position[1] - e.p[1], f.position[2] - e.p[2]) < 3)) out.push({ position: [...e.p], room: r.id, e }); };
  for (const r of W.rooms) {
    if (!r.built) continue;
    for (const f of r.fires || []) add(r, f.e);
    for (const e of r.fxList) if (e.kind === FLAME.fire) add(r, e);
  }
  for (const f of W.hall?.decor?.fires || []) add(W.hall.room, f.fx[0]);
  return out;
}

function doorInfo(d) {
  if (!d) return null;
  const pos = d.pos || [d.D.a.p[0], d.D.y, d.D.a.p[1]];
  return { id: d.id, open: d.open, locked: d.locked, secret: d.D.d.secret || false, t: d.t, pos, position: pos, room: d.room.id };
}

function provide(W) {
  const { ctx } = W;
  const get = (id) => W.byId.get(typeof id === 'object' && id ? id.id : id);
  const api = {
    isBuilt: (id) => !!get(id)?.built,
    getSeats: (id) => get(id)?.seats || [],
    getSpawnPoints: (id) => get(id)?.spawns || [],
    setDoor: (id, open = true, o) => setDoor(W, typeof id === 'object' ? id?.id : id, open, o?.instant || o === true ? 'instant' : o?.source || 'api'),
    getDoor: (id) => doorInfo(W.doors.get(id)),
    listDoors: () => [...W.doors.values()].filter((d) => !d.fixed).map(doorInfo),
    getView: (id, i = 0) => viewOf(W, get(id), i),
    rooms: () => W.rooms.filter((r) => r.built).map((r) => r.id),
    setMood: (o) => W.api.setMood?.(o) ?? null,
    getMood: () => W.api.getMood?.() ?? null,
    setFeast: (on, o) => W.api.setFeast?.(on, o) ?? false,
    isFeast: () => W.api.isFeast?.() ?? false,
    setHousePoints: (house, v) => W.api.setHousePoints?.(house, v),
    getRoomLevel: (id) => get(id)?.level ?? 0,
    getFires: (rid) => (W.fireList ||= collectFires(W)).filter((f) => (!rid || f.room === rid) && f.e.on !== false && f.e.i > 0).map((f) => ({ position: f.position, room: f.room })),
    stats: () => ({ ...W.stats, timing: W.timing, textures: { quality: W.mats.quality, size: W.mats.tex.size, art: W.mats.art.tex.width, compressed: W.mats.store.bc }, paint: { ...paintStats }, lights: W.lights.length, rooms: W.rooms.filter((r) => r.built).length, failed: W.rooms.filter((r) => r.failed).map((r) => r.id) }),
    debug: W,
    ...Object.fromEntries(Object.entries(W.api).filter(([k]) => !['setMood', 'getMood', 'setFeast', 'isFeast', 'setHousePoints'].includes(k))),
  };
  ctx.services.provide('halls', api);
  ctx.stats('extraParticles_halls', () => (W.api.particles?.() || 0) + W.rooms.reduce((n, r) => n + (r.tierVis[1] ? r.fxList.length : 0), 0));
  ctx.stats('hallsRooms', () => W.rooms.filter((r) => r.visible).length);
  ctx.control('gain', { type: 'range', label: 'Interior light gain', min: 0.2, max: 3, step: 0.05, get: () => W.gain, set: (v) => (W.gain = v) });
  ctx.control('autodoors', { type: 'toggle', label: 'Doors open on approach', get: () => W.autoDoors, set: (v) => (W.autoDoors = v) });
  ctx.control('opendoors', { type: 'button', label: 'Open all hall doors', action: () => { for (const id of W.doors.keys()) setDoor(W, id, true, 'ui'); } });
}
