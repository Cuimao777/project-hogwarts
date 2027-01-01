// Castle exterior module.
import { Build } from './core/ctx.js';
import { Geo } from './core/geo.js';
import { createMaterials } from './mat/materials.js';
import { commit, commitKit } from './core/commit.js';
import { generate } from './build/castle.js';
import { setSculpture } from './build/kitlib.js';
import { opening } from './kit/arch.js';
import { oakDoor } from './kit/parts.js';
import { createLink } from './core/link.js';
import { createBacking } from './core/backing.js';
import { VIEWS } from './build/views.js';

const GLOWS = 6;
// [lights out, lights on, level in between] on a 12..36 clock, in step with the occupancy schedule of the plan windows
const BEDTIME = [[25.5, 29.5, 0.55], [26.3, 30, 0.25], [25.3, 30.4, 0], [24.7, 99, 0], [24.3, 30.2, 0], [23.9, 99, 0]];

async function optional(path) { try { return await import(path); } catch (e) { console.warn('[castle] optional module unavailable:', path, e?.message); return null; } }

// carved sculpture is costly to generate: bake it in workers while other modules and the rest of the castle load
const startCarving = (ctx) => (typeof Worker === 'undefined' || ctx.params.has('castleNoSculpt') ? Promise.resolve(null) : optional('./core/sculptPool.js').then((m) => (m ? m.bakeSculptures(m.allSculptures()) : null)).catch(() => null));

export function makeModule(id) {
  let S = null;
  return {
    id, order: 20, alwaysUpdate: true,
    async prepare(ctx) {
      if (!ctx.params.has('noworkers')) optional('./mat/art.js').then((m) => m?.prepareArt?.());
      return { pool: await startCarving(ctx) };
    },
    async init(ctx) {
      const t0 = performance.now();
      const progress = (f) => ctx.progress?.(f);
      // give the loading screen a chance to paint between long synchronous stretches
      const stage = async (f) => { progress(f); if (!ctx.isCapture && ctx.progress) await new Promise((r) => setTimeout(r, 0)); };
      const poolP = ctx.prepared ? Promise.resolve(ctx.prepared.pool) : startCarving(ctx);
      const [M, sculpt, lifeMod, reliefMod] = await Promise.all([createMaterials(ctx, { early: true }), ctx.params.has('castleNoSculpt') ? null : optional('./kit/sculpture.js'), optional('./life/index.js'), optional('./relief/index.js')]);
      const t1 = performance.now();
      await stage(0.3);
      if (sculpt) setSculpture(sculpt);
      const L = ctx.lights;
      for (let i = 0; i < GLOWS; i++) L.group('castle:glow' + i);
      L.group('castle:dark', { intensity: 0 }); L.group('castle:reveal', { intensity: 0 }); L.group('castle:lamps'); L.group('castle:beacon');
      const C = new Build({ plan: ctx.plan, terrain: ctx.terrain, nav: ctx.nav, collision: ctx.collision, ctx });
      const only = ctx.params.get('castleOnly');
      generate(C, { only: only ? only.split(',') : null, clear: !ctx.params.has('castleNoClip'), progress: (f) => progress(0.3 + f * 0.35) });
      await stage(0.65);
      for (const f of C.failures || []) console.warn('[castle] ' + f);
      await M.tex.ready; // textures baked while the geometry was generated
      const sub = async (fn) => { try { return await fn(); } catch (e) { ctx.error?.(e); console.error(e); return null; } };
      const [relief, life] = await Promise.all([reliefMod && sub(() => reliefMod.createRelief(C, ctx, M)), lifeMod && sub(() => lifeMod.createLife(C, ctx, M))]);
      const pool = await poolP;
      await stage(0.82);
      const out = commit(C, ctx, M, { defer: !!pool });
      progress(0.93);
      const carving = Promise.all(out.deferred.map((n) => new Promise((res) => pool.when(n, () => { try { commitKit(C.kits.get(n), ctx, out); } finally { C.kits.get(n).inst = null; res(); } }))));
      if (ctx.isCapture) await carving;
      await Promise.all([sub(() => createBacking(C, ctx, M)), life?.after?.(out), relief?.after?.(out)]);
      progress(0.98);

      // fallback door leaves
      const leaves = [];
      for (const kind of ['g', 'r']) {
        const list = C.leaves.filter((l) => (l.round ? 'r' : 'g') === kind); if (!list.length) continue;
        const g = new Geo(4096, 0); const op = opening(kind === 'r' ? 'round' : 'gothic', 2.6, 3.6, 6, kind === 'r' ? {} : { rise: 1.44 });
        oakDoor(g, op, -0.8);
        const g2 = new Geo(512, 2); oakDoor(g2, op, -0.8);
        const batch = ctx.scene.addInstances([{ mesh: g.build(), distance: 60 }, { mesh: g2.build(), distance: 800 }], { name: 'castle.leaves.' + kind, instances: list.map((l) => { const m = l.m.slice(), sx = l.w / 2.6, sy = l.h / 3.6; for (let i = 0; i < 3; i++) { m[i] *= sx; m[4 + i] *= sy; } return { matrix: m }; }), castShadow: false, shelter: false });
        list.forEach((l, i) => leaves.push({ batch, i, room: l.room, id: l.door?.id, door: l.door, gate: l.gate, p: [l.m[12], l.m[13], l.m[14]] }));
      }
      // dynamic parts (bells, clock hands)
      const dyn = C.dyn.map((d) => ({ ...d, batch: ctx.scene.add(d.geo.build(), { name: 'castle.dyn.' + d.name, matrix: d.matrix(0, ctx.world.hour), dynamic: true, maxDistance: d.max || 1500, shadowDistance: 200 }) }));

      for (const [k, v] of Object.entries({ ...VIEWS, ...C.views })) ctx.addViewpoint('castle_' + k, { fov: 55, ...v });

      const count = ctx.plan.buildings.filter((t) => t.tier !== 'minor').length;
      ctx.stats('buildings', () => count); ctx.stats('spires', () => C.counts.spires);
      for (const k of ['spires', 'pinnacles', 'chimneys', 'turrets', 'windows', 'extraLights', 'statues', 'gargoyles']) ctx.stats('castle_' + k, () => C.counts[k]);

      S = { C, M, out, life, relief, leaves, dyn, lastHour: -99, poll: 0, bell: 0, bellT: 0, cfg: { glow: 1.1, extra: 1, weather: 1, impostor: 140, lift: 1.2, parallax: true } };
      const apply = () => { const c = S.cfg; M.cfg[0] = c.glow; M.cfg[1] = c.extra; M.cfg[2] = c.weather; M.cfg[6] = c.parallax ? 1 : 0; M.cfg[10] = c.impostor; M.cfg[11] = c.lift; M.flushCfg(); };
      S.apply = apply; apply();
      const range = (k, label, min, max, step) => ctx.control(k, { type: 'range', label, min, max, step, get: () => S.cfg[k], set: (v) => { S.cfg[k] = v; apply(); } });
      range('glow', 'Window glow', 0, 4, 0.05); range('extra', 'Lamp glow', 0, 4, 0.05); range('weather', 'Weathering', 0, 2, 0.05); range('impostor', 'Interior impostor distance', 20, 600, 10); range('lift', 'Night lift of real interiors', 0, 6, 0.1);
      ctx.control('parallax', { type: 'toggle', label: 'Parallax masonry', get: () => S.cfg.parallax, set: (v) => { S.cfg.parallax = v; apply(); } });
      ctx.control('ring', { type: 'button', label: 'Ring the bell', action: () => ring(8) });
      const ring = (s = 8, sound = true) => { S.bell = Math.max(S.bell, s); if (sound) { const b = C.anchors.find((a) => a.id === 'castle.great_bell'); ctx.events.emit('audio:play', { name: 'bell', position: b?.pos, volume: 1 }); } };
      ctx.events.on('bell:ring', (e) => ring(e?.kind === 'alarm' ? 14 : 8, false));
      ctx.events.on('time:set', () => { S.lastHour = -99; });

      S.link = createLink(ctx, C, M, leaves);
      S.fill = 0; S.fillTo = 0; S.fillT = 0; S.fillGroups = null; S.fillSnap = 2;
      const snapFill = () => { S.fillSnap = 2; };
      for (const e of ['camera:cut', 'cinematic:start', 'cinematic:end', 'cinematic:shot', 'letter:start', 'letter:stop']) ctx.events.on(e, snapFill);
      const seats = C.anchors.filter((a) => a.tags?.includes('seat')).map((a) => ({ pos: a.pos, yaw: a.yaw, kind: a.kind || 'bench', height: a.height ?? 0.45 }));
      // one sittable spot per bench for the player
      if (ctx.interact) {
        const taken = [];
        for (const s of seats) {
          if (s.kind === 'stand' || taken.some((q) => Math.hypot(q[0] - s.pos[0], q[1] - s.pos[1], q[2] - s.pos[2]) < 1.6)) continue;
          taken.push(s.pos);
          ctx.interact.register({ id: 'castle.seat.' + taken.length, kind: 'seat', position: [s.pos[0], s.pos[1] + s.height + 0.1, s.pos[2]], radius: 0.6, state: { seat: s }, prompt: '坐下 Sit', actions: { use: () => true } });
        }
      }

      const info = { tris: out.tris, kitTris: out.kitTris, instances: out.instances, kits: out.kits.size, merged: out.merged, chunks: out.chunks.size, lights: C.lights.length, counts: C.counts, cleared: C.cleared, failures: C.failures || [], clashes: C.clashes || [], life: life?.stats, timing: { ...C.timing, materials: Math.round(t1 - t0), total: Math.round(performance.now() - t0) } };
      ctx.services.provide('castle', {
        getShell: (bid) => out.chunks.get(ctx.plan.building(bid)?.parent || bid),
        /** Interiors call this when they take over collision for a building. */
        releaseShellCollision: (bid) => ctx.collision.removeByTag('shell:' + bid),
        buildings: [...C.B.keys()],
        ringBell: ring,
        setGlow: (v) => { S.cfg.glow = v; apply(); },
        /** Mark a room's windows as having (or lacking) real interior geometry. */
        setRoomBuilt: (room, v = true) => S.link.set(room, v),
        seeThrough: true,
        harbour: [...out.chunks.keys()].some((k) => k.startsWith('harbour')) ? { built: true, mouth: ctx.plan.harbour.mouth.pos, landing: ctx.plan.harbour.landing, exit: ctx.plan.harbour.exit, berths: C.anchors.filter((a) => a.tags?.includes('mooring') || a.tags?.includes('berth')).map((a) => ({ id: a.id, pos: a.pos, yaw: a.yaw, tie: a.tie })) } : null,
        seats: () => seats.slice(),
        getSeats: () => seats.slice(),
        getFires: () => C.fires.map((f) => ({ position: f.p, room: null, size: f.k })),
        chimneys: () => C.smoke.map((s) => s.p),
        info: () => ({ ...info, relief: relief?.info?.() }),
        /** Resolves once all carved sculpture has streamed in. */
        ready: carving,
        life: life ? { set: life.set, settings: life.settings } : null,
        relief: relief ? { setEnabled: relief.setEnabled, setRange: relief.setRange, setStrength: relief.setStrength } : null,
        viewpoints: Object.keys({ ...VIEWS, ...C.views }).map((k) => 'castle_' + k),
      });
      ctx.log(`castle built in ${info.timing.total}ms`, JSON.stringify(info));
      const sync = () => { info.kitTris = out.kitTris; info.instances = out.instances; info.kits = out.kits.size; info.timing.sculpture = Math.round(performance.now() - t0); };
      if (ctx.isCapture) sync(); else carving.then(sync);
      globalThis.__castle = { C, out, M, info, S };
      // release bulky CPU data
      for (const k of C.kits.values()) if (!out.deferred.includes(k.name)) k.inst = null;
    },
    start(ctx) { S?.life?.start?.(ctx); S?.relief?.start?.(ctx); if (S) { S.link.poll(); S.hour = ctx.world.hour; } },
    update(dt, ctx) {
      if (!S) return;
      const W = ctx.world;
      if (Math.abs(W.hour - S.lastHour) > 0.1) {
        const jump = Math.abs(W.hour - S.lastHour) > 1; S.lastHour = W.hour;
        const late = W.hour < 12 ? W.hour + 24 : W.hour, sched = ctx.services.get('roomLights')?.schedule;
        for (let i = 0; i < GLOWS && sched?.enabled !== false; i++) {
          // generous until midnight, then each group keeps its own bedtime; only the landmark group burns all night
          const name = 'castle:glow' + i; if (ctx.lights.group(name)?.manual) continue;
          const [off, wake, low] = BEDTIME[i], on = late < off || late > wake ? 1 - (i % 3) * 0.1 : low;
          ctx.lights.setGroup(name, on, { fade: jump ? 0 : 2, manual: false });
        }
      }
      S.link.update();
      // when a director forces most room groups on by hand, the night clusters relax into a full reveal
      const rdt = ctx.clock.realDt || 0.016;
      S.fillT -= rdt;
      if (S.fillT <= 0 || S.fillSnap > 0 || ctx.isCapture) {
        S.fillT = 0.25;
        const L = ctx.lights.groupList;
        if (L) {
          if (!S.fillGroups || S.fillN !== L.length) { S.fillN = L.length; S.fillGroups = L.filter((g) => g && typeof g.name === 'string' && /^(room|facade):/.test(g.name)); }
          let n = 0; for (const g of S.fillGroups) if (g.manual && g.target > 0.2) n++;
          const share = S.fillGroups.length > 20 ? n / S.fillGroups.length : 0;
          S.fillTo = Math.max(0, Math.min(1, (share - 0.5) / 0.25));
        }
      }
      if (S.fill !== S.fillTo) {
        const step = ctx.isCapture || S.fillSnap > 0 ? 1 : rdt / 1.5;
        S.fill = S.fillTo > S.fill ? Math.min(S.fillTo, S.fill + step) : Math.max(S.fillTo, S.fill - step);
        S.M.cfg[13] = S.fill; S.M.flushCfg();
        ctx.lights.setGroup('castle:reveal', S.fill, { fade: 0, manual: false });
      }
      if (S.fillSnap > 0) S.fillSnap--;
      if (S.dyn.length) {
        if (S.bell > 0) { S.bell -= dt; S.bellT += dt; }
        const amp = Math.max(0, Math.min(1, S.bell / 3));
        for (const d of S.dyn) if (d.kind !== 'bell' || amp > 0 || d.moving) { d.moving = amp > 0; d.batch.setMatrix(0, d.matrix(Math.sin(S.bellT * 2.4) * 0.7 * amp, W.hour)); }
      }
      S.life?.update?.(dt, ctx); S.relief?.update?.(dt, ctx);
    },
  };
}
