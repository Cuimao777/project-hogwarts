// The Great Hall.
import { PI, clamp, saturate, rng } from '../kit.js';
import { iGoblet, HOUSES } from '../common.js';
import { layout, DAIS, BACKWALL, TABLE_H } from './hall_layout.js';
import { buildHallArch } from './hall_arch.js';
import { createCandles, compileCandles } from './hall_candles.js';
import { prewarmHallArt } from './hall_art.js';
import { createHallLight } from './hall_light.js';
import { createFade } from './hall_fade.js';
import { buildFurniture } from './hall_furn.js';
import { buildTableware } from './hall_food.js';
import { buildDecor } from './hall_decor.js';
import { hookCrowd } from './hall_nav.js';
import { createHallSky, compileHallSky } from './hall_sky.js';
import { compileHearthFire } from './hall_fire.js';

const MEALS = [[7.4, 9.2, 'breakfast'], [12.0, 14.2, 'dinner'], [17.3, 20.6, 'dinner']];
const mealAt = (h) => MEALS.find(([a, b]) => h >= a && h < b)?.[2] || null;

const quiet = (p) => { p.catch(() => {}); return p; };
const startSky = (W) => { try { return quiet(compileHallSky(W)); } catch { return Promise.resolve(null); } };

/** Compile the hall's shaders while the shared textures bake. `E` stands in for the world until it exists. */
function warm(E, bindings) {
  E.hallWarm = { fade: quiet(createFade(E, bindings)), sky: startSky(E), candles: quiet(compileCandles(E.ctx, E.mats.buf, E.mats.vol)) };
  quiet(compileHearthFire(E));
}

async function build(room, W) {
  const ctx = W.ctx, world = ctx.world, timing = {};
  let t0 = performance.now();
  const lap = (n) => { const t = performance.now(); timing[n] = Math.round(t - t0); t0 = t; };
  const lay = layout(room);
  routeNav(room);
  const early = W.hallWarm || {};
  W.hallWarm = null;
  const fadeP = early.fade || createFade(W);
  // compile the remaining shaders alongside
  const skyP = early.sky || startSky(W);
  compileHearthFire(W).catch(() => {});
  const candles = await createCandles(room, W, lay, early.candles); lap('candles');
  const fade = await fadeP;
  fade.rebind();
  const arch = buildHallArch(room, W, lay, fade); lap('arch');
  const furn = buildFurniture(room, W, lay); lap('furn');
  const decor = await buildDecor(room, W, lay, arch, furn); lap('decor');
  const ware = buildTableware(room, W, furn.seats, furn.staff, lay); lap('ware');
  for (const m of ware.movable) iGoblet(room, m.x, m.y, m.z, m.m);
  const light = createHallLight(room, W, lay, candles, arch.keepers);
  // the ceiling pass is only needed for the first frame, so the other rooms build while it compiles
  const sky = createHallSky(room, W, light, skyP).catch((e) => console.warn('[halls] ceiling sky skipped', e));
  if (W.late) W.late.push(sky); else await sky;
  const H = (W.hall = { room, lay, arch, candles: { ...candles, C: candles.world }, light, furn, ware, decor, timing });

  // ---- feast ----
  const F = (H.feast = { manual: null, meal: null, on: false, crowd: 0, poll: 0 });
  const applyFeast = (fx) => {
    const auto = mealAt(world.hour) || (F.crowd > 60 ? (world.hour < 11 ? 'breakfast' : 'dinner') : null);
    const on = F.manual ?? !!auto;
    const meal = on ? F.meal || auto || (world.hour > 5 && world.hour < 11 ? 'breakfast' : 'dinner') : 'none';
    if (on && !F.on && fx && room.dist < 5) {
      ctx.events.emit('audio:play', { name: 'magic_chime', position: room.W(0, 2, 0), volume: 0.7 });
      const c = room.L(ctx.camera.position);
      for (const t of lay.tables) for (let i = -3; i <= 3; i++) {
        const z = clamp(c[2] + i * 5, t.z0, t.z1);
        ctx.particles.emit({ position: room.W(t.x, TABLE_H + 0.15, z), count: 14, speed: 0.6, velocity: [0, 0.5, 0], life: 1.0, size: 0.03, sizeEnd: 0, color: [1, 0.8, 0.45], intensity: 5, shape: 'spark', radius: 1.5, drag: 1 });
      }
    }
    if (on !== F.on) ctx.events.emit('halls:feast', { on, meal });
    F.on = on; light.feastOn = on; light.feast = on ? 1 : 0;
    ware.show(meal);
    return on;
  };
  /** setFeast(bool | null | 'auto', {meal:'breakfast'|'dinner'}) */
  W.api.setFeast = (on = true, o) => {
    if (on && typeof on === 'object') { o = on; on = o.on ?? true; }
    if (typeof on === 'string' && (on === 'breakfast' || on === 'dinner' || on === 'lunch')) { o = { meal: on }; on = true; }
    F.manual = on === null || on === undefined || on === 'auto' ? null : !!on;
    F.meal = o?.meal ? (o.meal === 'breakfast' ? 'breakfast' : 'dinner') : null;
    return applyFeast(true);
  };
  W.api.isFeast = () => F.on;
  W.api.getFeast = () => ({ on: F.on, meal: ware.meal, auto: F.manual === null });
  applyFeast(false);

  // ---- mood ----
  W.api.setMood = (o) => light.setMood(o);
  W.api.getMood = () => light.getMood();
  ctx.events.on('halls:mood', (e) => light.setMood(e || { auto: true }));
  ctx.events.on('halls:setFeast', (e) => W.api.setFeast(e && typeof e === 'object' ? e.on ?? true : e, e));

  // ---- house points (shared with the Entrance Hall hourglasses) ----
  const prev = W.api.setHousePoints;
  W.api.setHousePoints = (house, v, o) => {
    if (house && typeof house === 'object') { for (const [h, x] of Object.entries(house)) W.api.setHousePoints(h, x, v); return W.api.getHousePoints(); }
    house = String(house).toLowerCase();
    let r;
    for (const g of W.hourglasses || []) if (g.house === house) { const q = g.set(v, o); r ??= q; }
    if (!(W.hourglasses || []).length) prev?.(house, v, o);
    return r;
  };
  W.api.getHousePoints = (house) => {
    const all = {}; for (const g of W.hourglasses || []) all[g.house] ??= g.get ? g.get() : g.target;
    return house ? all[String(house).toLowerCase()] : all;
  };
  W.api.particles = () => (room.tierVis[0] ? Math.round(candles.C.length * light.candles) : 0);
  W.api.gust = (strength = 1.5, dir = [0.3, 0.1, 1]) => { light.draught = strength; light.draughtDir = dir; return strength; };
  W.api.getHallInfo = () => ({ candles: candles.C.length, lights: light.lightCount, clusters: candles.clusters.length, seats: room.seats.length, tableware: ware.count, timing });

  // ---- draughts ----
  ctx.events.on('owl:deliver', (e) => { if (!e?.room || e.room === 'great_hall') W.api.gust(0.9, [1, -0.2, 0.3]); });
  ctx.events.on('door:changed', (e) => { if (e?.id === 'great_hall_doors' && e.open) W.api.gust(0.8, [-1, 0, 0.4]); });
  // a gust spell stirs the whole canopy, beyond the reach of its local source
  ctx.events.on('wind:gust', (e) => {
    if (!e?.position || e.vortex || !e.direction || room.distTo(e.position) > 2) return;
    light.draught = Math.max(light.draught, Math.min(2.2, 0.6 + (e.strength || 10) * 0.08));
    light.draughtDir = [e.direction[0], 0.15, e.direction[2]];
  });

  // ---- interactable floating candles ----
  const R = rng('hall-int');
  const low = candles.C.filter((c) => c.y < 4.6);
  for (let i = 0; i < 48 && low.length; i++) {
    const c = low[Math.floor(((i + R()) / 48) * low.length)];
    const group = candles.C.filter((q) => Math.hypot(q.x - c.x, q.y - c.y, q.z - c.z) < 1.3);
    const state = { lit: true, count: group.length };
    const p = [c.w[0], c.w[1] + c.h, c.w[2]];
    const set = (on) => {
      if (state.lit === on) return false;
      state.lit = on; for (const q of group) candles.setOn(q, on);
      if (on) ctx.events.emit('audio:play', { name: 'ignite', position: p, volume: 0.5 });
      else ctx.particles.emit({ position: p, count: 10, speed: 0.2, velocity: [0, 0.3, 0], life: 1.8, size: 0.05, sizeEnd: 0.3, color: [0.5, 0.5, 0.5], alpha: 0.2, additive: false, shape: 'smoke', radius: 0.6 });
      it.prompt = on ? '熄灭蜡烛 Extinguish candles' : '点燃蜡烛 Light candles';
    };
    const it = room.item({ kind: 'candle', position: p, radius: 0.9, state, prompt: '熄灭蜡烛 Extinguish candles', tags: ['light', 'floating'], actions: { ignite: () => set(true), extinguish: () => set(false), use: () => set(!state.lit) } });
  }
  // a few sittable places and the feast switch at the high table
  for (const s of room.seats.filter((q, i) => (q.staff && i % 3 === 0) || (!q.staff && i % 32 === 5))) room.item({ kind: 'seat', position: [s.pos[0], s.pos[1] + s.height, s.pos[2]], radius: 0.4, state: { seat: s }, prompt: '坐下 Sit', actions: { use: () => true } });
  room.item({ kind: 'switch', position: room.W(0, DAIS.h + 1.0, 38.2), radius: 0.8, state: F, prompt: '开宴 / 撤宴 Serve or clear the feast', tags: ['feast'], actions: { use: () => W.api.setFeast(!F.on) } });

  // ---- spawns ----
  room.spawn(11.5, 0, -26, -PI / 2); room.spawn(0, 0, -38, 0); room.spawn(0, 0, 0, 0); room.spawn(0, 0, 30.5, 0);
  for (const x of [-6, 6, -11.8, 11.8]) for (const z of [-20, 10]) room.spawn(x, 0, z, 0);
  room.spawn(-5, 0, -37, 0); room.spawn(5, 0, -37, 0);
  room.spawn(0, DAIS.h, 36.2, PI); room.spawn(3, 0, (DAIS.z1 + BACKWALL) / 2, -PI / 2);

  // owl perches on the clerestory sills
  arch.perches.forEach((q, i) => { try { ctx.plan.extend?.anchor('halls.perch.' + i, { pos: room.W(q.p), yaw: q.yaw, tags: ['perch'], room: room.id }); } catch { /* optional */ } });

  // ---- per-frame ----
  const fixed = [...decor.lights, ...decor.fires.flatMap((f) => f.lights)];
  for (const l of room.lights) if (!fixed.includes(l)) { l.mode = 'always'; fixed.push(l); }
  W.updaters.push((dt, t, jump) => {
    F.poll -= ctx.isCapture ? 0.1 : dt;
    if (jump || F.poll <= 0) {
      F.poll = 3;
      const n = ctx.services.get('npcs');
      if (n?.census && F.manual === null && !mealAt(world.hour)) {
        try { const c = n.census(), a = c.byActivity || {}; const eating = (a.breakfast || 0) + (a.lunch || 0) + (a.dinner || 0) + (a.feast || 0); F.crowd = Math.min(eating, c.byPlace?.great_hall || 0); } catch { F.crowd = 0; }
      } else if (mealAt(world.hour)) F.crowd = 0;
      applyFeast(!jump);
    }
    // hearths and torches follow the mood, lingering a little longer than the candles
    const k = saturate(light.candles * 1.4) * light.T.fix * (1 - 0.5 * (light.day || 0));
    for (const l of fixed) l.k = k * (l.base ?? 1);
  });
  room.levelFn = () => Math.max(0.001, light.candles);

  // ---- controls ----
  const C = (id, d) => ctx.control?.(id, d);
  C('hall_candles', { type: 'range', label: 'Great Hall candles', min: 0, max: 1, step: 0.01, get: () => +(light.tc ?? light.candles).toFixed(2), set: (v) => light.setMood({ candles: +v, fade: 1.5 }) });
  C('hall_sky', { type: 'range', label: 'Great Hall sky light', min: 0, max: 1, step: 0.01, get: () => +(light.ts ?? light.sky).toFixed(2), set: (v) => light.setMood({ sky: +v, fade: 1 }) });
  C('hall_starlight', { type: 'button', label: 'Dim hall to starlight', action: () => light.setMood({ candles: 0.08, sky: 1, fade: 5 }) });
  C('hall_auto', { type: 'button', label: 'Great Hall: automatic mood & feast', action: () => { light.setMood({ auto: true, fade: 3 }); W.api.setFeast(null); } });
  C('hall_feast', { type: 'toggle', label: 'Feast in the Great Hall', get: () => F.on, set: (v) => W.api.setFeast(!!v) });
  C('hall_gust', { type: 'button', label: 'Gust through the candles', action: () => W.api.gust(2.2, [0.4, 0.15, 1]) });
  C('hall_air', { type: 'range', label: 'Candle drift', min: 0, max: 3, step: 0.05, get: () => light.T.air, set: (v) => (light.T.air = +v) });
  C('hall_glow', { type: 'range', label: 'Candlelight strength', min: 0.2, max: 2.5, step: 0.05, get: () => light.T.gain ?? 1, set: (v) => (light.T.gain = +v) });
  W.onStart.push(() => hookCrowd(room, ctx));
  W.after.push(() => {
    for (const h of HOUSES) C('hall_points_' + h, { type: 'range', label: `Hall hourglass: ${h}`, min: 0, max: 500, step: 5, get: () => Math.round((W.api.getHousePoints(h) || 0) * 500), set: (v) => W.api.setHousePoints(h, +v / 500) });
  });
  lap('api');
}

/** Walk the nav graph around the tables and the dais. */
function routeNav(room) {
  const nav = room.ctx.nav; if (!nav) return;
  const zN = -36.3, zS = 30.6, ax = 11.8, side = DAIS.x + 1.35, back = (DAIS.z1 + BACKWALL) / 2;
  room.reroute('great_hall>great_hall#1', [[0, zN], [ax, zN]]);
  room.reroute('great_hall>great_hall#-1', [[0, zS], [-ax, zS]]);
  room.reroute('door:great_hall_doors', [[ax, -24], [12.6, -26], [14.2, -26]]);
  room.reroute('door:door_657', [[0, zS], [side, zS + 1.5], [side, back - 0.6], [side - 0.8, back], [0.8, back], [0, back + 0.5]]);
  // close the loop so paths from the west side need not double back
  const node = nav.getNode('great_hall');
  if (node && !nav.getNode('great_hall#halls_s')) {
    const base = { room: room.id, kind: 'junction', building: node.building, floor: node.floor };
    for (const k in base) if (base[k] === undefined) delete base[k];
    nav.addNode({ ...base, id: 'great_hall#halls_n', pos: room.W(0, 0, zN) });
    nav.addNode({ ...base, id: 'great_hall#halls_s', pos: room.W(0, 0, zS) });
    nav.addEdge('great_hall', 'great_hall#halls_n', { kind: 'walk', width: 2.5 });
    nav.addEdge('great_hall', 'great_hall#halls_s', { kind: 'walk', width: 2.5 });
    if (nav.getNode('great_hall#1')) nav.addEdge('great_hall#halls_s', 'great_hall#1', { kind: 'walk', width: 2, points: [room.W(ax, 0, zS)] });
    if (nav.getNode('great_hall#-1')) nav.addEdge('great_hall#halls_n', 'great_hall#-1', { kind: 'walk', width: 2, points: [room.W(-ax, 0, zN)] });
    room.navSegs = room.collectNav();
  }
}

export default {
  prewarm: prewarmHallArt, warm,
  builders: [{ name: 'hall', match: (r) => r.id === 'great_hall', opts: () => ({ look: { kind: 1, glowK: 1.2 } }), build }],
  doors: (W) => ({
    great_hall_doors: { startOpen: true, owner: 'great_hall', swing: 1, leafAt: 0.2, angle: 1.55, speed: 1, leaf: { t: 0.16, fancy: true, studs: 0.6, studS: 1.5, straps: 5, handleMat: 'gold_old' } },
  }),
};
