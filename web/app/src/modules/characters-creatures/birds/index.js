import { Owls } from './owls.js';
import { SPECIES } from './owlSpecies.js';
import { buildOwl } from './owl.js';

export async function create(sys, turn) {
  const { ctx } = sys;
  const kinds = Object.keys(SPECIES);
  const built = await Promise.all(kinds.map((k) => sys.prewarm.take('owl_' + k)));
  await sys.R.ready;
  const models = {};
  for (let i = 0; i < kinds.length; i++) { models[kinds[i]] = built[i] || buildOwl(kinds[i]); if (!built[i]) await sys.breathe(); }
  await turn?.();
  const O = new Owls(sys, +(ctx.params.get('owls') || 320), models);
  sys.owlSim = O;
  const api = {
    count: () => O.owls.length,
    list: (filter) => (filter ? O.owls.filter((o) => (typeof filter === 'function' ? filter(O.info(o)) : filter.flying !== undefined ? (o.mode !== 'perched') === filter.flying : filter.species ? o.species === filter.species : filter.state ? o.state === filter.state : true)) : O.owls).map((o) => o.id),
    get: (id) => { const o = O.byId.get(id) ?? O.byId.get(+id); if (o) O.polled(o); return O.info(o); },
    nearest(pos, flying) { let b = null, bd = 1e9; for (const o of O.owls) { if (flying && o.mode === 'perched') continue; const d = Math.hypot(o.f.x - pos[0], o.f.y - pos[1], o.f.z - pos[2]); if (d < bd) { bd = d; b = o; } } return O.info(b); },
    summon: (o) => O.summon(o || {}),
    flyby: (o) => O.flyby(o || {}),
    deliver: (o) => O.deliver(typeof o === 'number' ? { count: o } : o || {}),
    possess: (id) => O.possess(id),
    release: (id) => O.release(id),
    steer: (id, c) => O.steerOwl(id, c),
    land: (id, position, o = {}) => O.summon({ ...o, id, position, land: true }),
    species: () => Object.keys(SPECIES),
    census() { const c = { total: O.owls.length, flying: 0, byState: {}, bySpecies: {} }; for (const o of O.owls) { if (o.mode !== 'perched') c.flying++; c.byState[o.state] = (c.byState[o.state] || 0) + 1; c.bySpecies[o.species] = (c.bySpecies[o.species] || 0) + 1; } return c; },
    /** Record state changes of one owl. */
    watch(id) { O.logs.set(id, []); return true; },
    unwatch(id) { return O.logs.delete(id); },
    /** Mark the owl being followed; it will not be relocated or recruited while followed. */
    follow: (id) => O.follow(id),
    get following() { return O.followed ?? O.tracked ?? null; },
    history: (id) => O.logs.get(id) || [],
    setActivity(k) { O.activity = k; },
  };
  ctx.services.provide('owls', api);
  ctx.events.on('owl:flyby', (e) => { const id = O.flyby(e || {}); if (e && typeof e === 'object') e.owl = id; });
  ctx.events.on('owl:deliver', (e) => { if (!O.selfEmit) O.deliver(e || {}); });
  ctx.events.on('owl:summon', (e) => O.summon(e || {}));
  let byGame = false;
  ctx.events.on('gameplay:owl', (e) => { byGame = e?.id != null; O.follow(e?.id ?? null); });
  ctx.events.on('gameplay:mode', (e) => { if (byGame && e && e.mode !== 'owl' && e.mode !== 'freeze') { byGame = false; O.follow(null); } });
  ctx.events.on('owl:follow', (e) => O.follow(e && typeof e === 'object' ? e.id ?? null : e ?? null));

  const prov = { list: () => O.owls.map((o) => o.id), get: (id) => { const o = O.byId.get(id); if (o) O.polled(o); return O.info(o); }, count: () => O.owls.length,
    spawn: (o) => O.spawn(o.kind.replace(/_?owl_?/, '') || o.species, o), remove: (id) => { const o = O.byId.get(id); if (!o || !o.temp) return false; O.remove(o); return true; } };
  sys.register('owl', prov, Object.keys(SPECIES).flatMap((k) => [k, k + '_owl', 'owl_' + k]));

  ctx.control('owlActivity', { type: 'range', label: 'Owl activity', min: 0, max: 3, step: 0.1, get: () => O.activity, set: (v) => { O.activity = v; } });
  ctx.control('owlPost', { type: 'button', label: 'Owl post in the Great Hall', action: () => ctx.events.emit('owl:deliver', { room: 'great_hall', count: 90 }) });
  ctx.control('owlFlyby', { type: 'button', label: 'Owl flyby', action: () => O.flyby({ near: ctx.camera.position.slice() }) });
  ctx.control('autoPost', { type: 'toggle', label: 'Daily breakfast post', get: () => O.autoPost !== false, set: (v) => { O.autoPost = v; } });

  const r = O.owlery;
  ctx.addViewpoint('creatures_owlery', { position: [r.center[0] + 2.5, r.y + 2.0, r.center[1] + 3.5], target: [r.center[0] - 4, r.y + 5.5, r.center[1] - 5], fov: 72, interior: true });
  const adoptView = () => { try { const I = ctx.services.get('interiors'); const v = I && !I.placeholder && I.getView?.('owlery', 0); if (v?.position && v.target) ctx.addViewpoint('creatures_owlery', { ...v, interior: true }); } catch {} };
  ctx.debug.layer('creatures_owls', (L) => { for (const o of O.owls) { if (o.mode === 'perched') continue; const g = O.legGoal(o); if (g) L.line([o.f.x, o.f.y, o.f.z], g, o.carry ? [1, 0.6, 0.2] : [0.3, 0.8, 1]); } }, { onTop: true, dynamic: true });

  return {
    O, start: () => { adoptView(); O.start(); }, update: (dt) => O.update(dt), render: (dt) => O.render(dt), settle: () => O.settle(),
    stats: () => ({ ...O.stats, roosts: O.perches.roosts.length, outdoorPerches: O.perches.outdoor.length }),
  };
}
