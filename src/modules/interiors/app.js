// Interiors module: wires layout, streaming, doors, items, stairs and the public services.
import { World } from './runtime/world.js';
import { Renderer } from './runtime/render.js';
import { createItems } from './runtime/items.js';
import { createDoors } from './runtime/doors.js';
import { createStairHub, createPreStep } from './runtime/stairs.js';
import { createMaterials } from './core/materials.js';
import { createFx } from './core/fx.js';
import { W_CASTLE } from './fabric/shell.js';
import { loadContent } from './content.js';
import { cachedLayout } from './layout/snapshot.js';
import { roomOwner, doorOwner } from '../../world/ownership.js';
import { clearIntrusions, shieldThresholds } from './runtime/coexist.js';
import { walkRoute, walkAll, majorRooms, report, brief } from './runtime/testing.js';

export function gatherSlots(get) {
  const out = [];
  for (const [svc, kind] of [['portraits', 'portrait'], ['armour', 'armour'], ['requirement', 'door']]) {
    try { for (const s of get(svc)?.slots?.() || []) out.push({ kind, ...s }); } catch (e) { console.warn('[interiors] slots', e); }
  }
  return out;
}

export function makeModule(id) {
  let A = null;
  return {
    id, order: 40, alwaysUpdate: true,
    async prepare(ctx) { ctx.cache?.prefetch?.('layout'); },
    async init(ctx) {
      const t0 = performance.now();
      const W = new World({ plan: ctx.plan, nav: ctx.nav, terrain: ctx.terrain, C: ctx.collision, params: ctx.params });
      W.ctx = ctx;
      await loadContent(W, ctx.params.has('intpacks') ? ctx.params.get('intpacks').split(',') : null);
      const quality = () => String(ctx.services.get('atmosphere')?.quality || ctx.params.get('rq') || ctx.params.get('quality') || 'high').toLowerCase();
      const matsP = Promise.all([createMaterials(ctx, { texRes: +(ctx.params.get('inttex') || (quality() === 'low' ? 512 : 1024)) }), createFx(ctx)]);
      const castle = ctx.services.get('castle');
      W_CASTLE.any = !!castle; W_CASTLE.on = !!(castle && (castle.setRoomBuilt || castle.seeThrough));
      W_CASTLE.halls = ctx.hasModule('interiors-halls') || ctx.hasModule('_wip_halls');
      const hub = (W.hub = createStairHub(W, ctx));
      try { W.solved = await cachedLayout(ctx.cache, W.plan, W.nav, W.terrain); } catch (e) { console.warn('[interiors] layout cache:', e); }
      W.solve(gatherSlots((n) => ctx.services.get(n)));
      const [mats, fx] = await matsP;
      const R = (W.R = new Renderer(W, ctx, mats, fx));
      W.mats = mats; W.fx = fx;
      const items = (W.items = createItems(W, R, ctx));
      const doors = (W.doors = createDoors(W, ctx));
      const pre = (W.pre = createPreStep(ctx));
      pre.add((dt) => hub.update(dt));
      W.settleFns = []; W.frameFns = [];

      for (const p of W.packs) if (p.init) { try { await p.init(W, ctx); } catch (e) { W.fail('init ' + p.name, e); } }
      doors.finish();

      // release exterior shell collision for every building we furnish
      const blds = new Set(W.cells.map((c) => c.S.building).filter(Boolean));
      for (const s of W.L.spaces) if (!s.dead && s.owner === 'core' && s.building) blds.add(s.building);
      const release = (c) => { for (const b of blds) try { c.releaseShellCollision?.(b); } catch (e) { /* ignore */ } };
      if (castle) release(castle); else ctx.services.use('castle', release);

      // records for named rooms up front (anchors, viewpoints, rerouted nav)
      for (const c of W.cells) if (c.def || (c.S.named && !ctx.params.has('intpacks'))) {
        W.records(c);
        (c.views || []).forEach((v, i) => { const name = v.name ? 'int_' + v.name : i ? `int_${c.id}_${i}` : 'int_' + c.id; ctx.addViewpoint(name, { position: v.position, target: v.target, fov: v.fov, interior: true, room: c.id }); if (!i && ctx.plan.viewpoints[c.id]) ctx.addViewpoint(c.id, { ...ctx.plan.viewpoints[c.id], position: v.position, target: v.target, fov: v.fov }); });
      }

      const halls = () => ctx.services.get('halls');
      const fwd = (rid, fn, dflt) => { const h = halls(); try { return h?.[fn] ? h[fn](rid) : dflt; } catch { return dflt; } };
      const custom = (rid) => W.custom?.[rid] || (rid && String(rid).startsWith('stair_well') ? W.custom?.stair_well : null);
      const cellsOf = (rid) => { const S = W.L.get(rid); if (!S) return []; return (S.parts || [S]).map((q) => W.bySpace.get(q)).filter(Boolean); };
      const svc = {
        isBuilt(rid) {
          if (typeof rid === 'object') rid = rid?.id;
          if (roomOwner(rid) === 'halls') return !!fwd(rid, 'isBuilt', false);
          if (custom(rid)) return true;
          return cellsOf(rid).length > 0;
        },
        getSeats(rid) {
          if (roomOwner(rid) === 'halls') return fwd(rid, 'getSeats', []) || [];
          const k = custom(rid); if (k) return k.seats?.(rid) || [];
          const cs = cellsOf(rid); cs.forEach((c) => W.records(c));
          return cs.length === 1 ? cs[0].seats || [] : cs.flatMap((c) => c.seats || []);
        },
        getSpawnPoints(rid) {
          if (roomOwner(rid) === 'halls') return fwd(rid, 'getSpawnPoints', []) || [];
          const k = custom(rid); if (k) return k.spawns?.(rid) || [];
          const c = W.cell(rid); if (!c) return []; W.records(c); return c.spawns || [];
        },
        /** Is this room's geometry on screen right now? */
        isVisible(rid) {
          if (roomOwner(rid) === 'halls') return !!fwd(rid, 'isVisible', false);
          const k = custom(rid); if (k) return !!(k.visible ?? k.isVisible?.() ?? true);
          return cellsOf(rid).some((c) => c.res?.on);
        },
        /** Is real geometry drawn behind this see-through window? */
        windowLive(wid) {
          if (!W.winCells) { W.winCells = new Map(); for (const c of W.cells) for (const w of c.windows || []) if (w.see) W.winCells.set(w.id, c); }
          const c = W.winCells.get(wid); if (c) return !!c.res?.on;
          const r = ctx.plan.window(wid)?.room; return r && custom(r) ? svc.isVisible(r) : false;
        },
        setDoor(did, open = true, o) {
          const d = ctx.plan.door(did);
          if (d && doorOwner(d) === 'halls') { try { return halls()?.setDoor?.(did, open, o) ?? false; } catch { return false; } }
          return doors.set(did, open, o?.instant ? 'instant' : 'api');
        },
        getDoor(did) {
          const d = ctx.plan.door(did);
          if (d && doorOwner(d) === 'halls') return fwd(did, 'getDoor', null);
          const q = doors.get(did); return q ? { id: q.id, open: q.open, locked: q.locked, secret: q.secret, pos: q.pos, position: q.pos } : null;
        },
        /** Hearths and braziers in rooms whose layout is known. */
        getFires(rid) { if (rid) { const c = W.cell(rid); if (!c) return []; W.records(c); return c.fires || []; } return W.cells.flatMap((c) => c.fires || []); },
        listDoors: () => doors.list.map((q) => ({ id: q.id, open: q.open, secret: q.secret, pos: q.pos, room: q.o.room })),
        openAllDoors: (on = true) => doors.openAll(on),
        /** Suggested camera for a room. */
        getView(rid, i = 0) { const k = custom(rid); if (k?.view) return k.view(i); const c = W.cell(rid); return c ? W.viewOf(c, i) : null; },
        goto(rid, i = 0) { const v = svc.getView(rid, i); if (v) { ctx.gotoView(v); R.update(0, true); } return v; },
        roomAt(p) { const c = R.locate(p); return c ? c.S.room?.id || c.S.id : null; },
        get current() { return R.cur ? R.cur.S.room?.id || R.cur.S.id : null; },
        rooms: (f) => W.cells.filter((c) => c.S.room && !c.S.parent && (!f || c.S.kind === f || (f === 'hero' && c.def))).map((c) => c.id),
        refresh() { R.update(0, true); },
        forceLight: (v) => R.setForce(v ?? null),
        walkTest: (from, to, o) => walkRoute(W, from, to, o),
        walkAll: (o) => walkAll(W, o),
        /** Named rooms covered by walkMajor(). */
        majorRooms: () => majorRooms(W),
        /** Walk from the entrance to each major room (or those listed in o.rooms). */
        walkMajor(o = {}) { return (o.rooms || majorRooms(W)).map((id) => brief(walkRoute(W, o.from || 'entrance_hall', id, { fallback: true, ...o }))); },
        /** Census of rooms, stairs, doors, seats and interactables. Walks every edge, so it takes a few seconds. */
        report: (o) => report(W, o),
        info: () => ({ ...W.stats, layout: W.L.stats, cells: W.cells.length, live: R.live.size, visible: R.vis.length, tris: R.tris, lights: R.nLights, sprites: R.nSprites, doors: doors.list.length, items: items.count(), prebuilt: R.prebuilt, queued: R.queue.length, errors: W.errors.slice(0, 20), warnings: [...W.warnings].slice(0, 50), loadMs: A?.loadMs }),
        owleryFurnished: !!W.cell('owlery')?.anchors?.length && W.cell('owlery').anchors.length >= 60,
        _world: W,
      };
      Object.assign(svc, W.api);
      ctx.services.provide('interiors', svc);
      ctx.services.provide('stairs', hub.service);

      // settling on time jumps
      const settle = () => { hub.settleAll(); items.reset(); for (const f of W.settleFns) try { f(); } catch (e) { W.fail('settle', e); } R.reselect = true; R.dirty = true; };
      ctx.events.on('time:set', settle); ctx.events.on('season:changed', settle);
      ctx.events.on('camera:cut', () => { R.cut = true; });
      const preset = (q) => { const k = { low: [0.7, 80], medium: [0.85, 110] }[q] || [1, 140]; R.range = Math.round(55 * k[0]); R.outRange = Math.round(70 * k[0]); R.maxLive = k[1]; R.reselect = true; };
      if (quality() !== 'high') preset(quality());
      ctx.events.on('quality:changed', (e) => preset(e?.level));

      ctx.stats('extraParticles_interiors', () => R.nSprites);
      ctx.stats('interiors_cells', () => `${R.vis.length}/${R.live.size}`);
      ctx.stats('interiors_lights', () => R.nLights);
      const range = (k, label, min, max, step, get, set) => ctx.control(k, { type: 'range', label, min, max, step, get, set });
      range('gain', 'Interior light gain', 0, 3, 0.05, () => R.gain, (v) => (R.gain = v));
      range('bounce', 'Interior bounce', 0, 3, 0.05, () => mats.cfg[1], (v) => mats.setCfg(1, v));
      range('day', 'Interior daylight', 0, 3, 0.05, () => mats.cfg[2], (v) => mats.setCfg(2, v));
      range('haze', 'Interior haze', 0, 3, 0.05, () => mats.cfg[4], (v) => mats.setCfg(4, v));
      range('range', 'Interior streaming range', 20, 120, 5, () => R.range, (v) => { R.range = v; R.reselect = true; });
      range('interval', 'Stair shift interval (s)', 3, 60, 1, () => hub.interval, (v) => (hub.interval = v));
      ctx.control('autoStairs', { type: 'toggle', label: 'Stairs move by themselves', get: () => hub.auto, set: (v) => (hub.auto = !!v) });
      ctx.control('freezeStairs', { type: 'toggle', label: 'Freeze stairs', get: () => hub.frozen, set: (v) => hub.service.freezeAll(v) });
      ctx.control('moveStairs', { type: 'button', label: 'Move staircases', action: () => hub.moveMany({ count: 4 }) });
      ctx.control('autoDoors', { type: 'toggle', label: 'Doors open automatically', get: () => doors.auto, set: (v) => (doors.auto = !!v) });
      ctx.control('openDoors', { type: 'button', label: 'Open all doors', action: () => doors.openAll(true) });
      ctx.control('allLit', { type: 'toggle', label: 'All interior lights on', get: () => R.force != null, set: (v) => R.setForce(v ? 1 : null) });

      A = { W, R, items, doors, hub, pre, settle, lastHour: ctx.world.hour, loadMs: Math.round(performance.now() - t0), warm: W.cells.filter((c) => !c.rec && !c.core && c.S.kind !== 'passage') };
      globalThis.__interiors = A;
      ctx.log(`interiors ready in ${A.loadMs} ms (${W.cells.length} cells, ${doors.list.length} doors)`);
    },
    start(ctx) {
      if (!A) return;
      for (const p of A.W.packs) if (p.start) try { p.start(A.W, ctx); } catch (e) { A.W.fail('start ' + p.name, e); }
      const atm = ctx.services.get('atmosphere');
      if (atm?.setRoomDust) for (const c of A.W.cells) if (c.def?.dust !== undefined) try { atm.setRoomDust(c.id, c.def.dust); } catch (e) { /* optional */ }
      if (W_CASTLE.on) try { A.W.stats.cleared = clearIntrusions(A.W); } catch (e) { A.W.warn('clearance: ' + e.message); }
      if (W_CASTLE.halls) try { shieldThresholds(A.W); } catch (e) { A.W.warn('thresholds: ' + e.message); }
    },
    update(dt, ctx) {
      if (!A) return;
      const { W, R, pre } = A;
      const h = ctx.world.hour, dh = Math.abs(h - A.lastHour); A.lastHour = h;
      if (dh > 0.5 && dh < 23.5) A.settle();
      pre.fallback(dt);
      A.doors.update(dt);
      R.update(dt, R.cut); R.cut = false;
      A.items.update(dt);
      for (let i = 0; i < W.frameFns.length; i++) try { W.frameFns[i](dt); } catch (e) { W.fail('frame', e); W.frameFns.splice(i--, 1); }
      // quietly compute colliders for the rest of the castle
      if (A.warm.length && !ctx.isCapture && !R.queue.length) { const t = performance.now(); while (A.warm.length && performance.now() - t < 0.4) W.records(A.warm.pop()); }
    },
  };
}
