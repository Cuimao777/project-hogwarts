// Wires the shared world services into the engine.
import { createPlan, finalizePlan } from './plan.js';
import { createTerrain } from './terrain.js';
import { CollisionWorld, COLLIDE } from './collision.js';
import { NavGraph } from './nav.js';
import { buildNav } from './navBuild.js';
import { InteractionRegistry } from './interact.js';
import { hashString, smoothstep } from '../engine/math.js';

export function createWorld(events) {
  const plan = createPlan();
  const terrain = createTerrain(plan);
  finalizePlan(plan, terrain);
  const collision = new CollisionWorld();
  collision.heightFn = (x, z) => terrain.heightAt(x, z);
  collision.enclosureFn = (x, y, z) => {
    const r = plan.roomAt(x, y, z);
    return r && !r.outdoor && !r.magical ? r : null;
  };
  const nav = buildNav(new NavGraph(events), plan, terrain);
  const interact = new InteractionRegistry(events);
  return { plan, terrain, collision, nav, interact };
}

/** Default occupancy-driven lighting schedule, used until an NPC/lighting owner takes manual control of a group. */
export function scheduledLight(group, room, hour, night) {
  const h = (hashString(group) % 1000) / 1000;
  const dark = smoothstep(0.15, 0.6, night);
  if (room?.tags.includes('underwater_windows')) return 1;
  if (room?.tags.includes('hero_window')) return 0.5 + 0.5 * dark;
  const late = hour < 12 ? hour + 24 : hour; // 12..36
  let on;
  const kind = room?.kind || 'facade';
  if (kind === 'disused' || kind === 'attic' || kind === 'store' || kind === 'cellar' || kind === 'secret') on = h < 0.08 ? 1 : 0;
  else if (kind === 'hall' && room.id === 'great_hall') on = late < 23.5 || late > 30 ? 1 : 0.15;
  else if (kind === 'corridor' || kind === 'landing' || kind === 'stairwell' || kind === 'hall') on = late < 25 ? (h < 0.85 ? 1 : 0.3) : h < 0.4 ? 0.6 : 0.1;
  else if (kind === 'common') on = late < 25.5 ? 1 : 0.35;
  else if (kind === 'dorm') on = late > 20.5 && late < 22.5 + h * 2.5 ? 1 : late > 30.3 && h < 0.5 ? 0.8 : 0;
  else if (kind === 'library') on = late < 20.5 ? 1 : 0.05;
  else if (kind === 'kitchen') on = 0.8;
  else on = (late < 22 + h * 4 && h < 0.72) || (late > 30 + h && h < 0.5) ? 0.6 + h * 0.5 : 0;
  if (room?.underground) return Math.max(on, kind === 'corridor' ? 0.7 : 0.25);
  return on * (0.3 + 0.7 * dark);
}

export function setupWorld(engine) {
  const W = createWorld(engine.events);
  const { plan, terrain, collision, nav } = W;
  engine.attachWorld(W);
  engine.collisionLayers = COLLIDE;
  nav.context.world = engine.world;
  nav.context.plan = plan;
  engine.world.waterLevel = plan.waterLevel;
  terrain.onchange = (v) => engine.events.emit('terrain:changed', { version: v });

  for (const [id, v] of Object.entries(plan.viewpoints)) engine.registerViewpoint(id, v);
  plan._onViewpoint = (id, v) => engine.registerViewpoint(id, v);

  // ---- light groups for every room and facade cluster ----
  const L = engine.renderer.lights;
  const groups = new Map();
  for (const r of plan.rooms) if (!groups.has(r.lightGroup)) groups.set(r.lightGroup, r);
  for (const w of plan.windows) if (!groups.has(w.lightGroup)) groups.set(w.lightGroup, null);
  for (const g of groups.keys()) L.group(g);
  let lastHour = -1;
  const schedule = { enabled: true, fn: scheduledLight, refresh() { lastHour = -1; } };
  const applySchedule = (force) => {
    const w = engine.world;
    if (!schedule.enabled || (!force && Math.abs(w.hour - lastHour) < 0.05)) return;
    const jump = force || Math.abs(w.hour - lastHour) > 0.5; lastHour = w.hour;
    for (const [name, room] of groups) {
      const g = L.group(name); if (g.manual) continue;
      const v = schedule.fn(name, room, w.hour, Math.max(w.night, w.weather.overcast * 0.5));
      g.target = v; g.fade = jump ? 0 : 1.5; if (jump) { g.intensity = v; L._writeGroup(g); }
    }
  };
  /** Room lighting facade used by NPCs, magic and cinematics. */
  engine.services.provide('roomLights', {
    groupOf: (roomId) => plan.roomById[roomId]?.lightGroup || roomId,
    set(roomId, v, fade = 0.5) { return L.setGroup(this.groupOf(roomId), v, { fade }); },
    get(roomId) { return L.getGroup(this.groupOf(roomId)); },
    release(roomId) { const g = L.group(this.groupOf(roomId)); g.manual = false; lastHour = -1; },
    releaseAll() { for (const g of L.groupList) g.manual = false; lastHour = -1; },
    setAll(v, filter) { for (const [name, room] of groups) if (!filter || filter(room, name)) L.setGroup(name, v); },
    schedule,
  }, 'engine');
  engine.events.on('light:set', (e) => engine.services.get('roomLights').set(e.room || e.group, e.on ?? e.intensity ?? 1, e.fade ?? 0.5));
  engine.events.on('time:set', () => { lastHour = -1; });

  // ---- fallback water query (replaced by the water module) ----
  engine.services.provide('water', {
    level: plan.waterLevel, fallback: true,
    heightAt: () => plan.waterLevel, normalAt: () => [0, 1, 0],
    depthAt: (x, z) => terrain.waterDepthAt(x, z),
    isUnderwater: (p) => p[1] < plan.waterLevel && terrain.heightAt(p[0], p[2]) < plan.waterLevel,
    disturb() {}, addWake() {},
  }, 'engine');

  // ---- world event shortcuts that the core can honour by itself ----
  engine.events.on('weather:set', (e) => engine.world.setWeather(e.weather ?? e.params, e.transition ?? 10));
  engine.events.on('lightning:strike', (e) => engine.world.strike(e));
  engine.events.on('wind:gust', (e) => engine.world.addWindSource({ life: 2, ...e }));

  // ---- camera location tracking ----
  let lastRoom = null;
  engine.worldHooks.preRender = (e) => {
    applySchedule(false);
    const p = e.camera.position, r = plan.roomAt(p[0], p[1], p[2]);
    const inside = r && !r.outdoor ? r : null;
    const id = inside ? inside.id : null;
    if (id !== lastRoom) { e.events.emit('camera:room', { room: id, previous: lastRoom, building: inside?.building || null }); lastRoom = id; }
    e.world.interiorRoom = id;
    const target = inside ? 1 : 0;
    e.world.interior = e.camera.cut || e.manual ? target : e.world.interior + (target - e.world.interior) * Math.min(1, e.clock.realDt * 4);
  };

  // ---- debug layers ----
  const D = engine.renderer.debug;
  D.layer('nav', (l) => nav.debugDraw(l), { onTop: true });
  D.layer('colliders', (l) => collision.debugDraw(l, engine.camera.position, 200), { onTop: false, follow: 60 });
  D.layer('rooms', (l) => { const p = engine.camera.position; for (const r of plan.rooms) { if (r.virtual || Math.hypot(r.center[0] - p[0], r.center[1] - p[2]) > 160) continue; const c = r.named ? [1, 0.7, 0.2] : [0.3, 0.6, 1]; l.path(r.footprint.map((q) => [q[0], r.y + 0.1, q[1]]), c, true); l.path(r.footprint.map((q) => [q[0], r.y + r.height, q[1]]), c, true); } }, { onTop: true, follow: 50 });
  D.layer('windows', (l) => { for (const w of plan.windows) l.line(w.pos, [w.pos[0] + w.normal[0] * 3, w.pos[1], w.pos[2] + w.normal[2] * 3], w.hero ? [1, 0, 0] : w.room ? [0.2, 1, 0.4] : [0.6, 0.6, 0.6]); }, { onTop: true });
  engine.events.on('nav:changed', () => D.layers.get('nav')?.invalidate());
  return W;
}
