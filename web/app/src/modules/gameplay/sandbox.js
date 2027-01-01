// SANDBOX: world shaping and one-shot magic events, routed to whichever team implements them.
import { v3, call, has, toArray, clamp } from './util.js';

export function createSandbox(G) {
  const { ctx, svc } = G, W = ctx.world, cam = ctx.camera, P = ctx.plan, T = ctx.terrain;
  const emit = (t, p) => ctx.events.emit(t, p);
  const flat = () => { const f = cam.forward, l = Math.hypot(f[0], f[2]) || 1; return [f[0] / l, 0, f[2] / l]; };
  const ahead = (d, up = 0) => { const f = flat(); return [cam.position[0] + f[0] * d, cam.position[1] + up, cam.position[2] + f[2] * d]; };

  /** Prefer a direct service call; fall back to the event. Never both, so nothing fires twice. */
  function route(service, method, arg, event, payload = arg) {
    const s = svc.get(service);
    if (has(s, method)) { const r = call(s, method, arg); if (r !== false) return true; if (!svc.listened(event)) return false; }
    if (event && svc.listened(event)) { emit(event, payload); return true; }
    return false;
  }
  const can = (service, method, event) => has(svc.get(service), method) || (!!event && svc.listened(event));

  function lakePoint() {
    const f = cam.forward, c = cam.position;
    const deep = (x, z) => T.heightFast(x, z) < -14;
    if (f[1] < -0.02 && c[1] > 0) {
      const t = Math.min(900, -c[1] / f[1]), x = c[0] + f[0] * t, z = c[2] + f[2] * t;
      if (deep(x, z)) return [x, -6, z];
    }
    for (let d = 60; d <= 900; d += 40) { const p = ahead(d); if (deep(p[0], p[2])) return [p[0], -6, p[2]]; }
    const a = P.anchor('squid_reveal')?.pos || [300, -14, 610];
    return a.slice();
  }

  let squidN = 0, bellN = 0;
  const events = [
    { id: 'lightning', zh: '闪电', en: 'Lightning', can: () => true, run(o = {}) {
      const p = o.position || (() => { const q = ahead(1400 + Math.random() * 1200); const r = cam.right, s = (Math.random() - 0.5) * 1200; return [q[0] + r[0] * s, 700 + Math.random() * 500, q[2] + r[2] * s]; })();
      const arg = { position: p, intensity: o.intensity ?? 1.2, ...(o.hold ? { hold: o.hold } : {}) };
      const a = svc.get('atmosphere');
      if (has(a, 'strike')) call(a, 'strike', arg); else emit('lightning:strike', arg);
      return true;
    } },
    { id: 'squid', zh: '巨乌贼', en: 'Giant squid', can: () => can('squid', 'appear', 'squid:appear'), run(o = {}) {
      const mode = o.mode || ['surface', 'tentacle', 'shadow'][squidN++ % 3];
      const sq = svc.get('squid');
      if (W.interiorRoom === 'slytherin_common' && has(sq, 'pass') && !o.mode) { call(sq, 'pass', {}); return true; }
      // without a position the creatures module frames the squid in view itself
      const auto = !o.position && has(sq, 'pass') && has(sq, 'setFrequency');
      return route('squid', 'appear', auto ? { mode } : { position: o.position || lakePoint(), mode }, 'squid:appear');
    } },
    { id: 'owls', zh: '群枭', en: 'Owls', can: () => can('owls', 'summon', 'owl:flyby') || svc.listened('owl:deliver'), run(o = {}) {
      const room = W.interiorRoom;
      if (room === 'great_hall' && svc.listened('owl:deliver')) { emit('owl:deliver', { room, count: o.count || 40 }); return true; }
      const r = cam.right, near = v3.mad(cam.position, cam.forward, room ? 4 : 14);
      const arg = { near, position: near, dir: [r[0], 0.1, r[2]], count: o.count || 12 };
      if (has(svc.get('owls'), 'flyby')) { call(svc.get('owls'), 'flyby', arg); svc.audio.play('wings', { volume: 0.6, delay: 0.4 }); svc.audio.play('owl', { volume: 0.6, delay: 1.2 }); return true; }
      if (svc.listened('owl:flyby')) {
        emit('owl:flyby', arg);
        for (let i = 1; i < 5; i++) G.after(i * 0.35, () => emit('owl:flyby', { near: v3.add(near, [(Math.random() - 0.5) * 8, Math.random() * 4, (Math.random() - 0.5) * 8]), dir: arg.dir }));
        return true;
      }
      return route('owls', 'summon', arg, 'owl:deliver', { room: room || 'great_hall', count: arg.count });
    } },
    { id: 'stairs', zh: '楼梯移位', en: 'Shift stairs', can: () => { if (!can('stairs', 'move', 'stairs:move')) return false; const l = call(svc.get('stairs'), 'list', { moving: true }); return !Array.isArray(l) || !l.length && !has(svc.get('stairs'), 'moveMany') || l.some((x) => !x || typeof x !== 'object' || x.moving !== false); }, run(o = {}) {
      const count = o.count || 4;
      if (!o.id && has(svc.get('stairs'), 'moveMany')) return call(svc.get('stairs'), 'moveMany', count, o) > 0;
      if (svc.listened('stairs:move')) { emit('stairs:move', { count, ...o }); return true; }
      const s = svc.get('stairs');
      let ids = toArray(call(s, 'list')).map((x) => (x && typeof x === 'object' ? (x.moving === false ? null : x.id) : x)).filter((x) => x !== null && x !== undefined);
      const moving = new Set(P.stairs.filter((x) => x.moving).map((x) => x.id));
      const pref = ids.filter((i) => moving.has(i)); if (pref.length) ids = pref;
      if (!ids.length) ids = [...moving];
      ids = ids.sort(() => Math.random() - 0.5).slice(0, count);
      let ok = false; for (const id of ids) if (call(s, 'move', id) !== false) ok = true;
      return ok;
    } },
    { id: 'bells', zh: '钟声', en: 'Bells', can: () => svc.audio.available || svc.listened('bell:ring'), run(o = {}) {
      const kind = o.kind || ['hour', 'lesson_start', 'lesson_end', 'curfew'][bellN++ % 4];
      emit('bell:ring', { kind, hour: Math.floor(W.hour), source: 'gameplay' });
      return true;
    } },
    { id: 'meteors', zh: '流星雨', en: 'Meteors', can: () => can('atmosphere', 'meteor', 'sky:meteor'), run(o = {}) {
      const arg = { count: o.count || 12, ...(o.dir ? { dir: o.dir } : {}) };
      let ok;
      if (svc.listened('sky:meteor')) { emit('sky:meteor', arg); ok = true; } else ok = route('atmosphere', 'meteor', arg, null);
      if (ok) { if (W.night < 0.4) G.toast(['流星要到夜里才看得见', 'Meteors show best at night']); emit('crowd:react', { kind: 'lookup', position: cam.position.slice(), radius: 120 }); }
      return ok;
    } },
    // extras, shown only when their owner exists
    { id: 'ghosts', extra: true, zh: '幽灵', en: 'Ghosts', can: () => has(svc.get('ghosts'), 'summon'), run() { call(svc.get('ghosts'), 'summon', { position: v3.mad(cam.position, cam.forward, 6) }); return true; } },
    { id: 'fleet', extra: true, zh: '灯船', en: 'Lantern boats', can: () => has(svc.get('boats'), 'fleet'), run() { call(svc.get('boats'), 'fleet', 8, 'boat_crossing', { lantern: true, startAt: 0.45 }); return true; } },
    { id: 'portraits', extra: true, zh: '惊动画像', en: 'Stir portraits', can: () => has(svc.get('portraits'), 'agitate') && toArray(call(svc.get('portraits'), 'list')).length > 0, run() { const s = svc.get('portraits'); call(s, 'agitate', 1); G.after(8, () => call(s, 'agitate', 0)); return true; } },
    { id: 'cheer', extra: true, zh: '人群欢呼', en: 'Crowd cheers', can: () => svc.listened('crowd:react'), run() { emit('crowd:react', { kind: 'cheer', position: cam.position.slice(), radius: 60 }); return true; } },
    { id: 'train', extra: true, zh: '列车进站', en: 'Call the train', can: () => { const g = svc.get('grounds'); return has(g, 'callTrain') && call(g, 'getTrain')?.state !== 'absent'; }, run() { call(svc.get('grounds'), 'callTrain'); return true; } },
    { id: 'willow', extra: true, zh: '惊动打人柳', en: 'Provoke willow', can: () => has(svc.get('grounds'), 'provokeWillow'), run() { call(svc.get('grounds'), 'provokeWillow', 8); return true; } },
    { id: 'gust', extra: true, zh: '狂风', en: 'Gust', can: () => true, run() { emit('wind:gust', { position: v3.mad(cam.position, cam.forward, 15), radius: 60, strength: 18, direction: flat(), life: 4 }); svc.audio.play('whoosh', { volume: 0.8 }); return true; } },
  ];

  const staged = new Map();
  const S = {
    events, transition: 3,
    trigger(id, o) {
      const e = events.find((x) => x.id === id);
      if (!e || !e.can()) return false;
      if (ctx.clock.frozen && id !== 'bells') ctx.clock.freeze(false);
      let ok = false;
      try { ok = e.run(o || {}) !== false; } catch (err) { console.warn(`[gameplay] event ${id} failed:`, err?.message || err); }
      return ok;
    },
    setTime(h) { W.setTime(h); },
    setSeason(s) { W.setSeason(s); W.update(0, ctx.clock.time); },
    setWeather(w, t = S.transition) { return W.setWeather(w, ctx.clock.frozen ? 0 : t); },
    setWind(o) { W.setWind(o); W.update(0, ctx.clock.time); },
    releaseWind() { delete W.overrides.wind; delete W.overrides.gust; W.update(0, ctx.clock.time); },
    setOverride(k, v) { if (v === null || v === undefined) delete W.overrides[k]; else W.overrides[k] = clamp(v, 0, 1); W.update(0, ctx.clock.time); },
    setPopulation(n) { svc.npcs.setPopulation(Math.round(n)); },
    get canStage() { return has(svc.get('npcs'), 'stage'); },
    stage(name) {
      if (staged.has(name)) { const h0 = staged.get(name); staged.delete(name); if (h0.active !== false) { call(h0, 'release'); return false; } }
      const h = call(svc.get('npcs'), 'stage', name, name === 'clear' ? { position: cam.position.slice() } : {});
      if (h && h.ok !== false) { staged.set(name, h); return true; }
      return false;
    },
    isStaged: (n) => staged.has(n) && staged.get(n).active !== false,
    controls() {
      const groups = new Map();
      for (const c of ctx.engine.controls.values()) { const g = c.group || 'other'; if (!groups.has(g)) groups.set(g, []); groups.get(g).push(c); }
      return groups;
    },
    enter() { cam.roll = 0; G.free.enter(); },
    exit() {},
    update(dt) { G.free.update(dt); },
  };
  return S;
}
