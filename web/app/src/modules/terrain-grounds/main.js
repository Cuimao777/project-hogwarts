// Grounds & landmarks: assembly, light scheduling and the public `grounds` service.
import { setupShading } from './shading.js';
import { setupFx } from './fx.js';
import { Site } from './site.js';
import { smoothstep, clamp, lerp } from '../../engine/math.js';

const PARTS = ['props', 'bridges', 'hut', 'greenhouses', 'pitch', 'willow', 'gates', 'shore', 'railway', 'village', 'train'];

function groupLevel(g, W) {
  const night = W.night, gloom = Math.max(night, W.weather.overcast * 0.35 + W.weather.storm * 0.3 + W.weather.fog * 0.2);
  const dusk = smoothstep(0.08 + g.seed * 0.25, 0.4 + g.seed * 0.3, gloom);
  const h = W.hour < 12 ? W.hour + 24 : W.hour; // 12..36
  switch (g.kind) {
    case 'lamp': return smoothstep(0.1, 0.45, gloom);
    case 'home': { // households go dark at staggered hours, a few stay up, early risers relight
      const bed = 22.5 + g.seed * 4.5, wake = 29.5 + ((g.seed * 7.3) % 1) * 2;
      let on = h < bed ? 1 : h > wake ? 0.8 : g.seed > 0.72 ? 0.55 : 0.12;
      return dusk * on;
    }
    case 'inn': return Math.max(dusk, 0.25) * (h > 26 && h < 30 ? 0.6 : 1);
    case 'shop': return dusk * (h > 23.5 + g.seed * 2 && h < 30.5 ? 0.3 : 1);
    case 'hearth': return Math.max(0.35, smoothstep(0.05, 0.5, gloom)) * (h > 25 && h < 29.5 ? 0.6 : 1);
    case 'always': return 1;
    case 'train': return smoothstep(0.05, 0.4, gloom);
    case 'eerie': return dusk * (0.5 + 0.5 * Math.sin(W.hour * 3));
    default: return dusk;
  }
}

export async function createGrounds(ctx) {
  const t0 = performance.now();
  const imports = Object.fromEntries(PARTS.map((p) => [p, import(`./${p}.js`)]));
  for (const p in imports) imports[p].catch(() => {});
  const shading = await setupShading(ctx, { early: true });
  const S = new Site(ctx);
  S.shading = shading;
  const only = ctx.params.get('gparts')?.split(',');
  const timing = { shading: Math.round(performance.now() - t0) };
  S.api = {};
  for (const part of PARTS) {
    ctx.progress?.(0.4 + (0.5 * PARTS.indexOf(part)) / PARTS.length);
    if (only && part !== 'props' && !only.includes(part)) continue;
    const t = performance.now();
    // one failing landmark should not take the rest of the grounds down with it
    try { const mod = await imports[part]; await mod.default(S, ctx); } catch (e) { if (part === 'props') throw e; ctx.error(e); }
    timing[part] = Math.round(performance.now() - t);
    await new Promise((r) => setTimeout(r, 0));
  }
  S.flushChunks(); S.flushProps();
  const fx = await setupFx(ctx, S);
  if (ctx.background) ctx.background(shading.ready); else await shading.ready;
  S.fx = fx;
  for (const f of S.afterFx || []) f(fx);

  // fill in any plan entries we did not build explicitly
  for (const [id, g] of Object.entries(ctx.plan.grounds)) if (!S.places[id]) {
    const c = g.center || [g.from[0], g.from[2]]; S.place(id, g.name, [c[0], g.y ?? ctx.terrain.heightAt(c[0], c[1]), c[1]]);
  }

  // ---- lights ----
  const W = ctx.world, L = ctx.lights;
  const state = { lights: 1, forceLights: -1, smoke: 1 };
  const level = new Float32Array(4096);
  const applyGroups = (snap) => {
    for (const g of S.groups.values()) {
      if (g.rec.manual) continue;
      const v = state.forceLights >= 0 ? state.forceLights : groupLevel(g, W) * state.lights;
      if (snap) { if (g.rec.intensity !== v || g.rec.target !== v) L.setGroup(g.name, v, { manual: false }); }
      else if (Math.abs(g.rec.target - v) > 0.01) L.setGroup(g.name, v, { fade: 2, manual: false });
    }
  };
  // spatial buckets for the light provider
  const LC = 128, buckets = new Map();
  for (const l of S.lights) { const k = Math.floor(l.x / LC) * 4096 + Math.floor(l.z / LC); if (!buckets.has(k)) buckets.set(k, []); buckets.get(k).push(l); }
  const bucketList = [...buckets.entries()].map(([k, list]) => ({ x: list.reduce((a, l) => a + l.x, 0) / list.length, z: list.reduce((a, l) => a + l.z, 0) / list.length, list, far: Math.max(...list.map((l) => l.far)) }));
  let activeLights = 0;
  L.addProvider((w) => {
    const c = ctx.camera.position, t = ctx.clock.time; activeLights = 0;
    for (const g of S.groups.values()) level[g.id & 4095] = g.rec.enabled ? g.rec.intensity : 0;
    for (const b of bucketList) {
      const bd = Math.hypot(b.x - c[0], b.z - c[2]) - 100; if (bd > b.far) continue;
      for (const l of b.list) {
        const k = l.g ? level[l.g & 4095] : 1; if (k < 0.01) continue;
        const d = Math.hypot(l.x - c[0], l.y - c[1], l.z - c[2]); if (d > l.far) continue;
        let i = l.i * k * (1 - smoothstep(l.far * 0.7, l.far, d));
        if (l.fl) i *= 1 + l.fl * (Math.sin(t * 9 + l.seed) * 0.6 + Math.sin(t * 15.3 + l.seed * 2) * 0.4);
        w.push(l.x, l.y, l.z, l.r, l.c[0] * i, l.c[1] * i, l.c[2] * i, 0.25, 1);
        activeLights++;
      }
    }
  });

  const env = () => {
    const sw = W.seasonW;
    shading.U[6] = clamp(1 - sw[3] * 0.85 - sw[0] * 0.35, 0.12, 1); // crop growth
    shading.U[5] = W.night;
    const cold = clamp(1.15 - (W.temperature - 2) / 22, 0.35, 1.2);
    const h = W.hour, busy = 0.75 + 0.35 * Math.exp(-((h - 7.5) ** 2) / 4) + 0.35 * Math.exp(-((h - 19) ** 2) / 6) - (h > 1 && h < 5 ? 0.3 : 0);
    fx.setDensity(cold * busy * state.smoke);
    if (fx.glowBatch) { const vis = W.night > 0.01; if (fx.glowBatch.visible !== vis) fx.glowBatch.visible = vis; }
  };
  const settle = () => { applyGroups(true); env(); for (const f of S.settlers) f(); shading.flush(); };
  settle();
  let lastHour = W.hour, acc = 0, pending = false;
  ctx.events.on('time:set', () => { pending = true; settle(); lastHour = W.hour; });
  ctx.events.on('season:changed', () => { env(); shading.flush(); });
  ctx.events.on('weather:changed', (e) => { if (!e.transition) applyGroups(true); });

  const update = (dt) => {
    let dh = Math.abs(W.hour - lastHour); dh = Math.min(dh, 24 - dh);
    const expect = W.dayLength > 0 ? (dt * 24) / W.dayLength : 0;
    if (dh > expect + 0.25) settle();
    lastHour = W.hour;
    acc += dt;
    if (acc > 1 || (dt === 0 && pending)) { acc = 0; pending = false; applyGroups(false); env(); }
    if (dt > 0) for (const f of S.updaters) f(dt);
    for (const f of S.always || []) f(dt);
    shading.U[7] = ctx.clock.time;
    shading.flush();
  };

  // ---- service ----
  const noTrain = { position: [0, 0, 0], velocity: [0, 0, 0], direction: [0, 0, 1], speed: 0, state: 'absent' };
  const api = {
    houses: S.houses || 0,
    berths: [],
    fires: [],
    getFires: () => (S.api.fires || []).map((position) => ({ position, room: null })),
    buildings: S.buildings,
    places: S.places,
    getPlace: (id) => S.places[id] || null,
    listPlaces: (kind) => Object.values(S.places).filter((p) => !kind || p.kind === kind),
    getTrain: () => noTrain,
    callTrain: () => null,
    getSeats: (near, r = 50) => (near ? S.seats.filter((s) => Math.hypot(s.pos[0] - near[0], s.pos[2] - near[2]) < r) : S.seats),
    viewpoints: S.views,
    lightGroups: () => [...S.groups.keys()],
    setLights: (v) => { state.forceLights = v == null || v < 0 ? -1 : v; applyGroups(true); },
    info: () => ({ timing, loadMs, triangles: S.tris, vertices: S.verts, colliders: S.colliders, lights: S.lights.length, activeLights, glows: S.glows.length, chimneys: S.smokes.length, batches: S.batches.length, buildings: S.buildings }),
    ...S.api,
  };
  ctx.services.provide('grounds', api);
  ctx.stats('extraParticles_grounds', () => fx.count + fx.live);
  ctx.stats('groundsBuildings', () => S.buildings);
  ctx.control('callTrain', { type: 'button', label: 'Call the train', action: () => api.callTrain() });
  ctx.control('willow', { type: 'button', label: 'Provoke the Whomping Willow', action: () => api.provokeWillow?.(8) });
  ctx.control('smoke', { type: 'range', label: 'Chimney smoke', min: 0, max: 2, step: 0.05, get: () => state.smoke, set: (v) => { state.smoke = v; fx.density = Math.min(1.5, v); env(); } });
  ctx.control('lights', { type: 'range', label: 'Grounds lights', min: 0, max: 2, step: 0.05, get: () => state.lights, set: (v) => { state.lights = v; applyGroups(true); } });
  ctx.control('forceLights', { type: 'toggle', label: 'Force grounds lights on', get: () => state.forceLights >= 0, set: (v) => api.setLights(v ? 1 : -1) });
  const loadMs = Math.round(performance.now() - t0);
  ctx.log('grounds built', JSON.stringify(api.info()));
  return { update, start() { for (const f of S.starters || []) f(); }, api, S };
}
