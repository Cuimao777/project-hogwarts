// Headless harness: real plan, nav, terrain and world clock without a GPU.
import { createWorld } from '../../../world/index.js';
import { EventBus, ServiceRegistry } from '../../../engine/events.js';
import { WorldState, DEFAULT_DAY_LENGTH } from '../../../engine/worldState.js';
import { Simulation } from '../sim/sim.js';

export { DEFAULT_DAY_LENGTH };

export function makeSim(o = {}) {
  const events = new EventBus(), services = new ServiceRegistry();
  const W = createWorld(events);
  const world = new WorldState(events);
  W.nav.context.world = world; W.nav.context.plan = W.plan;
  world.environmentModel = () => {};
  if (o.season) world.setSeason(o.season);
  world.setWeather(o.weather || 'clear', 0);
  world.day = o.day || 0;
  world.setTime(o.hour ?? 6);
  world.dayLength = o.dayLength ?? DEFAULT_DAY_LENGTH;
  const log = { counts: {}, says: [], bells: [] };
  events.on('*', (e, t) => { log.counts[t] = (log.counts[t] || 0) + 1; if (t === 'npc:say') log.says.push(e); if (t === 'bell:ring') log.bells.push(e); });
  for (const [k, v] of Object.entries(o.services || {})) services.provide(k, v);
  o.prepare?.(W, services, events); W.nav.flush();
  const clock = { time: 0, timeScale: 1 };
  const env = { ...W, world, events, services, clock };
  const t0 = performance.now();
  const sim = new Simulation(env, o);
  const initMs = performance.now() - t0;
  sim.flush();
  const step = (dt = 0.1) => { clock.time += dt; world.update(dt, clock.time); sim.update(dt); W.nav.flush(); };
  const run = (sec, dt = 0.1, each) => { const n = Math.round(sec / dt); for (let i = 0; i < n; i++) { step(dt); each?.(i); } };
  return { sim, world, events, services, W, log, step, run, initMs, clock };
}

export function census(sim, key = (a) => a.mode === 'move' || a.mode === 'path' ? '(walking)' : a.task?.act) {
  const c = {}; for (const a of sim.agents) { const k = key(a); c[k] = (c[k] || 0) + 1; }
  return Object.entries(c).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k}:${v}`).join(' ');
}
