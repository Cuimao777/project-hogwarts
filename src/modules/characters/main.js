// Students & staff: crowd simulation, character rendering and the `npcs` service.
import { Simulation, MAX_POP } from './sim/sim.js';
import { createApi } from './sim/api.js';
import { createFx } from './fx.js';
import { Visibility } from './sim/visibility.js';

const HOUSE_COL = { gryffindor: [1, 0.25, 0.15], slytherin: [0.2, 0.9, 0.4], ravenclaw: [0.3, 0.5, 1], hufflepuff: [1, 0.8, 0.2] };

export function createModule(id = 'characters', loadArt) {
  let sim = null, api = null, R = null, fx = null, rErr = 0, vis = null;
  const items = new Map();
  let itemT = 0, layerT = 0, layer = null, lastCam = [0, 0, 0];

  const syncCam = (ctx) => {
    const c = ctx.camera;
    sim.setCamera(c.position, c.forward);
    if (Math.hypot(c.position[0] - lastCam[0], c.position[1] - lastCam[1], c.position[2] - lastCam[2]) > 8) sim.tierDirty = true;
    lastCam[0] = c.position[0]; lastCam[1] = c.position[1]; lastCam[2] = c.position[2];
    const g = ctx.services.get('gameplay'), pl = g?.player;
    const onFoot = pl && pl.position && (pl.active !== undefined ? pl.active && (g.mode === 'explore' || pl.mode === 'explore') : /explore|walk/i.test(String(g.mode || '')));
    sim.player = onFoot && !pl.following ? pl.position : null;
  };

  function syncItems(ctx) {
    const want = new Set();
    const c = sim.player || sim.cam;
    const near = sim.near.filter((a) => !a.hidden && !a.fl && Math.abs(a.x - c[0]) < 14 && Math.abs(a.z - c[2]) < 14 && Math.abs(a.y - c[1]) < 4).sort((a, b) => a.camD - b.camD).slice(0, 24);
    for (const a of near) {
      want.add(a.id);
      let it = items.get(a.id);
      if (!it) {
        const pos = [0, 0, 0];
        it = ctx.interact.register({ id: 'npcs.' + a.id, kind: 'npc', npcId: a.id, name: a.p.name, radius: 0.45, tags: ['npc', a.p.role], room: a.room,
          position: () => { pos[0] = a.x; pos[1] = a.y + (a.seated ? 0.9 : 1.1); pos[2] = a.z; return pos; },
          state: { npcId: a.id, id: a.id, name: a.p.name, house: a.p.house, state: a.state }, prompt: '交谈 Talk',
          actions: { use: () => sim.talk(a) || true, talk: () => sim.talk(a) || true } });
        items.set(a.id, it);
      }
      it.room = a.room; it.state.state = a.state;
    }
    for (const [k, it] of items) if (!want.has(k)) { ctx.interact.unregister(it); items.delete(k); }
  }

  function drawPaths(L) {
    let n = 0;
    const A = [0, 0, 0], B = [0, 0, 0];
    for (const a of sim.agents) {
      if (a.hidden || (a.camD > 160 && !a.followed)) continue;
      const col = a.followed ? [1, 1, 1] : HOUSE_COL[a.p.house] || [0.9, 0.9, 0.9];
      if (a.route && (a.mode === 'move' || a.mode === 'hold')) {
        const r = a.route, c = a.blocked >= 0 || a.mode === 'hold' ? [1, 0.1, 0.6] : a.state === 'rerouting' ? [1, 0.5, 0] : col;
        A[0] = a.x; A[1] = a.y + 0.15; A[2] = a.z;
        const lim = a.followed ? r.n : Math.min(r.n, a.seg + 60);
        for (let i = a.seg + 1; i <= lim; i++) { B[0] = r.xyz[i * 3]; B[1] = r.xyz[i * 3 + 1] + 0.15; B[2] = r.xyz[i * 3 + 2]; L.line(A, B, c); A[0] = B[0]; A[1] = B[1]; A[2] = B[2]; }
        L.cross(B, 0.4, c);
        if (++n > 400) break;
      } else if (a.fl) L.line([a.x, a.y, a.z], [a.fl.tx, a.fl.ty, a.fl.tz], col);
      if (a.camD < 60 || a.followed) { const h = a.p.appearance.height; L.line([a.x, a.y + h + 0.1, a.z], [a.x, a.y + h + 0.4, a.z], a.tier === 0 ? col : [0.4, 0.4, 0.4]); }
    }
  }

  return {
    id, order: 50, alwaysUpdate: true,
    async init(ctx) {
      ctx.stats('npcs', () => (sim ? sim.agents.length : 0));
      try {
        const create = loadArt ? await loadArt(ctx) : (await import('./art/index.js')).createCharacterRenderer;
        R = await create(ctx, { capacity: MAX_POP });
      } catch (e) { ctx.error(e); R = null; }
    },
    async start(ctx) {
      const q = ctx.params, t0 = performance.now();
      const pop = q.has('npcs') ? +q.get('npcs') : 1040;
      // capture and offline rendering place every crowd in the same frame; live play spreads the work
      const live = !ctx.isCapture && q.get('npcsync') !== '1';
      sim = new Simulation(ctx, { population: pop, lang: q.get('npclang') || 'both', furniture: q.get('npcfurniture') !== '0', live });
      sim.useColGround = true;
      if (live) {
        sim.syncCam = () => sim.setCamera(ctx.camera.position, ctx.camera.forward);
        let filming = false;
        ctx.events.on('cinematic:start', () => { filming = true; if (sim.settling) sim.settleAll(); });
        ctx.events.on('cinematic:end', (e) => { if (e?.reason !== 'replaced') filming = false; });
        sim.mustSync = () => filming || !!ctx.renderer.immediate || !!ctx.services.get('cinematics')?.playing || ctx.services.get('gameplay')?.mode === 'cinematic';
      }
      fx = await createFx(ctx, sim, () => R);
      vis = new Visibility(sim); vis.enabled = q.get('npccull') !== '0'; sim.visibility = vis;
      sim.fx = fx;
      if (R) {
        for (const a of sim.agents) R.add(a.index, a.p.appearance);
        sim.onAdd = (a) => R.add(a.index, a.p.appearance);
        sim.onRemove = (a) => R.remove(a.index);
      }
      sim.onReset = () => { R?.reset?.(); fx.reset(); for (const it of items.values()) ctx.interact.unregister(it); items.clear(); };
      api = createApi(sim, { renderStats: () => R?.stats?.() || null });
      sim.initMs = performance.now() - t0;
      syncCam(ctx);
      sim.lighting.attach();
      sim.repopulate();
      ctx.services.provide('npcs', api);

      layer = ctx.debug.layer('npcPaths', drawPaths, { onTop: true });
      ctx.stats('npcsNear', () => sim.stats.near);
      ctx.stats('npcsWalking', () => sim.stats.moving);

      const C = ctx.control;
      C('population', { type: 'range', label: '人数 Population', min: 0, max: MAX_POP, step: 20, get: () => sim.agents.length, set: (v) => api.setPopulation(v) });
      C('pace', { type: 'range', label: '步速 Walking pace', min: 0.5, max: 2.5, step: 0.05, get: () => sim.opts.pace, set: (v) => { sim.opts.pace = v; } });
      C('chatter', { type: 'toggle', label: '闲谈 Chatter', get: () => sim.opts.chatter, set: (v) => { sim.opts.chatter = !!v; } });
      C('lights', { type: 'toggle', label: '人来灯亮 Occupancy lighting', get: () => sim.lighting.enabled, set: (v) => { sim.lighting.enabled = !!v; sim.lighting.update(0, true); } });
      C('paths', { type: 'toggle', label: '显示路径 Show NPC paths', get: () => !!layer.enabled, set: (v) => ctx.debug.toggle('npcPaths', !!v) });
      if (R?.setQuality) { let k = 1; C('quality', { type: 'range', label: '人物细节 Character detail', min: 0.3, max: 1.5, step: 0.05, get: () => k, set: (v) => { k = v; R.setQuality(v); } }); }
      for (const [s, label] of [['feast', '布景：晚宴 Stage feast'], ['class_change', '布景：课间 Stage class change'], ['courtyard', '布景：庭院 Stage courtyard'], ['quidditch', '布景：魁地奇 Stage Quidditch'], ['flying', '布景：飞行课 Stage flying lesson']]) C('stage_' + s, { type: 'button', label, action: () => { api.releaseAll(); api.stage(s); } });
      C('stage_here', { type: 'button', label: '布景：此处人流 Crowd flow here', action: () => { api.releaseAll(); api.stage('class_change', { position: ctx.camera.position.slice(), here: true }); } });
      C('stage_off', { type: 'button', label: '解除布景 Release staged crowds', action: () => api.releaseAll() });
      C('cheer', { type: 'button', label: '人群欢呼 Crowd cheers', action: () => api.react('cheer', ctx.camera.position, 60) });
      C('bell', { type: 'button', label: '敲钟 Ring the bell', action: () => sim.ring('hour') });

      addViews(ctx, sim);
      if (q.get('npcstage')) for (const s of q.get('npcstage').split(',')) api.stage(s);
    },
    update(dt, ctx) {
      if (!sim) return;
      syncCam(ctx);
      sim.update(dt);
      api._tick();
      if (R && rErr < 5) { try { const av = ctx.renderer.activeViews; let extra = false; if (av) for (const v of av) if (v.kind !== 'reflection' && (v.mask & 128)) { extra = true; break; } const L = vis.collect(ctx.camera.position, extra); R.update(dt, L, L.length); } catch (e) { if (rErr++ === 0) ctx.error(e); } }
      fx.update(dt);
      itemT -= ctx.clock.realDt || 0.016;
      if (itemT <= 0) { itemT = 0.4; syncItems(ctx); }
      if (layer.enabled) { layerT -= ctx.clock.realDt || 0.016; if (layerT <= 0) { layerT = 0.2; layer.invalidate(); } }
    },
    dispose() { sim?.lighting.detach(); try { R?.dispose?.(); } catch { /* ignore */ } },
  };
}

function addViews(ctx, sim) {
  const P = ctx.plan, G = P.G, H = sim.places.hall;
  if (H && H.tables.length) {
    const mid = H.aisles[H.aisles.length >> 1], t = H.tables[Math.max(0, (H.tables.length >> 1) - 1)];
    ctx.addViewpoint('npcs_feast', { position: [mid + 0.6, H.y + 2.6, H.tz0 - 3], target: [t.x - 1, H.y + 1.2, H.tz0 + 25], fov: 60, interior: true, label: 'Feast in the Great Hall' });
  } else ctx.addViewpoint('npcs_feast', { position: [-33, G + 3.2, -91], target: [-33, G + 1.5, -50], fov: 62, interior: true, label: 'Feast in the Great Hall' });

  const Y = sim.places.get('courtyard'), cy = P.anchor('courtyard')?.pos || Y?.center;
  if (cy) {
    let v = { position: [cy[0] + 13, cy[1] + 2.6, cy[2] + 12], target: [cy[0] - 4, cy[1] + 1.2, cy[2] - 4] };
    if (Y?.dressed) {
      // stand off to one side of the court's main feature with a clear line of sight
      const f = Y.hub, S = sim.router.space, g = Y.yard.g;
      const dx = f[0] - Y.center[0], dz = f[2] - Y.center[2], dl = Math.hypot(dx, dz);
      let best = null, bs = -1;
      for (let i = 0; i < 24; i++) {
        const a = (i / 24) * Math.PI * 2, x = f[0] + Math.cos(a) * 17, z = f[2] + Math.sin(a) * 17;
        if (!S.isFree(g, x, z)) continue;
        let n = 0; for (const q of Y.groups) if (Math.hypot(q.x - (x + f[0]) / 2, q.z - (z + f[2]) / 2) < 9) n++;
        const sc = n + (Math.hypot(x - cy[0], z - cy[2]) < 14 ? 6 : 0);
        if (sc > bs) { bs = sc; best = [x, z]; }
      }
      if (best) v = { position: [best[0], f[1] + 2.4, best[1]], target: [f[0], f[1] + 1.6, f[2]] };
      if (dl > 10) {
        // look across the open middle of the court toward its fountain
        const ux = dx / dl, uz = dz / dl, back = Math.max(0, 34 - dl);
        for (const side of [-6, 6, -3, 3, 0]) {
          const x = Y.center[0] - ux * back + uz * side, z = Y.center[2] - uz * back - ux * side;
          if (S.isFree(g, x, z) && S.isFree(g, x + ux * 2, z + uz * 2)) { v = { position: [x, f[1] + 3.4, z], target: [f[0], f[1] + 1.6, f[2]], fov: 62 }; break; }
        }
      }
    }
    ctx.addViewpoint('npcs_courtyard', { fov: 60, ...v, label: 'Courtyard crowd' });
  }
  const Q = sim.places.get('quidditch_pitch');
  if (Q) {
    const f = Q.field, [x, z] = f.F.w(-f.hl * 0.55, -f.hw * 0.6), [tx, tz] = f.F.w(0, f.hw * 0.2);
    ctx.addViewpoint('npcs_pitch', { position: [x, f.y + 15, z], target: [tx, f.y + 13, tz], fov: 60, label: 'Quidditch practice' });
  }
  const M = sim.places.get('flying_meadow');
  if (M) { const f = M.field, [x, z] = f.F.w(-f.hl * 0.95, 9), [tx, tz] = f.F.w(-f.hl * 0.2, 0); ctx.addViewpoint('npcs_flying', { position: [x, f.y + 2.5, z], target: [tx, f.y + 3.5, tz], fov: 60, label: 'Flying lesson' }); }
}
