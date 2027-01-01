// Named destinations, teleport resolution and "where am I".
import { vec, camYawTo, planToCamYaw, DEG, pretty, call } from './util.js';
import { roomName, placeName, placeZh } from './names.js';

// Curated fast-travel list: [id, group, priority on map]
const CATALOGUE = [
  ['front_steps', 'castle'], ['entrance_hall', 'castle'], ['great_hall', 'castle'], ['stair_well', 'castle'], ['library', 'castle'],
  ['restricted_section', 'castle'], ['hero_study', 'castle'], ['headmaster_office', 'castle'], ['astronomy_deck', 'castle'], ['owlery', 'castle'],
  ['belfry', 'castle'], ['hospital_wing', 'castle'], ['ror_corridor', 'castle'], ['trophy_room', 'castle'], ['prefects_bathroom', 'castle'],
  ['gryffindor_common', 'houses'], ['slytherin_common', 'houses'], ['ravenclaw_common', 'houses'], ['hufflepuff_common', 'houses'],
  ['potions_classroom', 'classes'], ['charms_classroom', 'classes'], ['dada_classroom', 'classes'], ['transfiguration_classroom', 'classes'],
  ['runes_classroom', 'classes'], ['divination_classroom', 'classes'], ['history_classroom', 'classes'],
  ['kitchens', 'below'], ['dungeon_hall', 'below'], ['chamber_of_secrets', 'below'], ['harbour_landing', 'below'],
  ['courtyard', 'courts'], ['west_court', 'courts'], ['lake_terrace', 'courts'], ['outer_ward', 'courts'], ['gorge_bridge', 'courts'],
  ['front_lawn', 'grounds'], ['greenhouses', 'grounds'], ['hagrid_hut', 'grounds'], ['whomping_willow', 'grounds'], ['quidditch_pitch', 'grounds'],
  ['flying_lawn', 'grounds'], ['paddock', 'grounds'], ['shore_walk', 'grounds'], ['white_tomb', 'grounds'], ['gates', 'grounds'],
  ['forest_fork', 'wilds'], ['unicorn_glade', 'wilds'], ['ancient_tree', 'wilds'], ['thestral_grove', 'wilds'], ['acromantula_hollow', 'wilds'],
  ['black_lake', 'wilds'], ['raven_head', 'wilds'], ['hogsmeade', 'wilds'], ['station_platform', 'wilds'], ['boat_landing', 'wilds'],
  ['shrieking_shack', 'wilds'], ['glen_viaduct', 'wilds'],
  ['establishing', 'views'], ['aerial', 'views'], ['far_peak', 'views'], ['gorge', 'views'], ['s1_reveal', 'views'], ['s5_year', 'views'], ['summit', 'views'],
];
export const GROUPS = {
  castle: ['城堡', 'The Castle'], houses: ['学院', 'Houses'], classes: ['教室', 'Classrooms'], below: ['地下', 'Below'],
  courts: ['庭院与桥', 'Courts & Bridges'], grounds: ['场地', 'Grounds'], wilds: ['湖山与村落', 'Lake, Wilds & Village'], views: ['观景处', 'Vistas'],
};

export function createPlaces(ctx, svc, phys) {
  const P = ctx.plan, T = ctx.terrain, E = ctx.engine;
  const castleC = P.anchor('castle_center')?.pos || [20, P.G + 50, -30];
  const ground = (x, z) => [x, T.heightAt(x, z), z];

  // Hand-tuned arrival offsets for outdoor landmarks: [dx, dz] from centre, so we don't land inside them.
  const arrive = {
    front_steps: { pos: () => ground(0, -114), look: [0, P.G + 6, -90] },
    front_doors: { pos: () => ground(0, -108), look: [0, P.G + 5, -90] },
    hagrid_hut: { off: [13, -1] }, whomping_willow: { off: [34, 22] }, greenhouses: { off: [22, 30] }, white_tomb: { off: [7, -6] },
    beech_tree: { off: [12, -8] }, gates: { off: [-18, 8] }, ancient_tree: { off: [26, 10] }, quidditch_pitch: { off: [-30, 8] },
    front_lawn: { off: [0, 20], look: [10, P.G + 30, -80] }, shore_walk: { off: [0, -4], look: [0, 60, 20] },
    boat_landing: { pos: () => ground(1182, 1178), look: [1100, 5, 1120] },
    station_platform: { off: [0, 0] },
    harbour_landing: { pos: () => P.harbour.landing.slice(), look: [P.harbour.basin.center[0], 3, P.harbour.basin.center[1]] },
    black_lake: { pos: () => [150, 0, 330], look: [30, 110, -20], water: true },
    raven_head: { pos: () => ground(640, 760), look: [30, 110, -20] },
    gorge_bridge: { pos: () => P.anchor('bridge_gorge_bridge').pos.slice(), look: [158, 80, 5] },
    glen_viaduct: { pos: () => { const v = P.railway.viaducts[0]; return v ? [(v.start[0] + v.end[0]) / 2, (v.start[1] + v.end[1]) / 2 + 0.5, (v.start[2] + v.end[2]) / 2] : null; }, look: [30, 110, -20], deck: true },
    shrieking_shack: { off: [-16, -14] }, hogsmeade: { pos: () => ground(1520, 1085), look: [1620, 28, 1050] },
  };
  const viewFor = { quidditch_pitch: 'pitch', hogsmeade: 'hogsmeade', raven_head: 'headland', black_lake: 'lake', courtyard: 'courtyard', astronomy_deck: 'summit', front_lawn: 'front' };

  function roomArrival(r) {
    const vp = (E.viewpoints.get('int_' + r.id)?.target ? E.viewpoints.get('int_' + r.id) : null) || E.viewpoints.get(r.id) || svc.interiors.view(r.id);
    const spawns = svc.interiors.spawns(r.id);
    const cands = [];
    for (const s of spawns.slice(0, 6)) cands.push({ pos: s.pos, yaw: s.yaw !== undefined ? planToCamYaw(s.yaw) : undefined });
    if (r.id === 'great_hall') cands.push({ pos: [r.center[0], r.y, r.bounds.min[2] + 5], look: [r.center[0], r.y + 6, r.center[1] + 30] });
    if (r.id === 'entrance_hall') cands.push({ pos: [0, r.y, -85], look: [0, r.y + 4, -56] });
    if (vp?.interior && r.id !== 'stair_well') cands.push({ pos: [vp.position[0], r.y, vp.position[2]], look: vp.target });
    if (r.id === 'stair_well') { const n = ctx.nav.getNode('stair_well.G'); if (n) cands.push({ pos: n.pos.slice(), look: [r.center[0], r.y + 20, r.center[1]] }); }
    if (r.portal?.position) {
      const c = r.centerFloor, d = Math.hypot(c[0] - r.portal.position[0], c[2] - r.portal.position[2]) || 1;
      cands.push({ pos: [r.portal.position[0] + ((c[0] - r.portal.position[0]) / d) * 3, r.y, r.portal.position[2] + ((c[2] - r.portal.position[2]) / d) * 3], look: [c[0], r.y + 2, c[2]] });
    }
    for (const d of P.doorsOf(r.id)) {
      if (!d || d.secret) continue;
      let q = d.pos;
      if (d.via) q = d.a === r.id ? d.via[0] : d.via[d.via.length - 1];
      if (Math.abs(q[1] - r.y) > 1.5) continue;
      const dx = r.center[0] - q[0], dz = r.center[1] - q[2], l = Math.hypot(dx, dz) || 1, k = Math.min(l * 0.5, 3.5);
      cands.push({ pos: [q[0] + (dx / l) * k, r.y, q[2] + (dz / l) * k] });
      if (cands.length > 10) break;
    }
    cands.push({ pos: r.centerFloor.slice() });
    phys.updateBypass(r.centerFloor, true);
    let pick = null;
    for (const c of cands) {
      const s = phys.findSpot(c.pos, { radius: 2.5, room: r, up: 0.8, down: 1.5 });
      if (s) { pick = { ...c, pos: s }; break; }
    }
    if (!pick) pick = { pos: phys.findSpot(r.centerFloor, { radius: Math.min(12, Math.max(...r.size) / 2), room: r }) || r.centerFloor.slice() };
    let yaw = pick.yaw;
    if (yaw === undefined) {
      let look = pick.look;
      if (!look) {
        look = [r.center[0], r.y + 1.6, r.center[1]];
        if (Math.hypot(look[0] - pick.pos[0], look[2] - pick.pos[2]) < 1.5) {
          const w = P.windowsOf(r.id)[0];
          look = w ? w.pos : P.pointInRoom(r, r.size[0] >= r.size[1] ? 1 : 0, r.size[0] >= r.size[1] ? 0 : 1);
        }
      }
      yaw = camYawTo(look[0] - pick.pos[0], look[2] - pick.pos[2]);
    }
    return { feet: pick.pos, yaw, room: r, view: vp?.interior ? vp : null };
  }

  function outdoorArrival(id, c, o = {}) {
    const a = arrive[id] || {};
    let pos = a.pos ? a.pos() : a.off ? ground(c[0] + a.off[0], c[2] + a.off[1]) : c.slice();
    if (!pos) pos = c.slice();
    let look = a.look || (a.off ? [c[0], c[1] + 4, c[2]] : o.look || castleC);
    // The grounds team may publish a better doorstep than our guess.
    const gp = call(svc.get('grounds'), 'getPlace', id);
    if (gp && !a.water) {
      const door = vec(gp.door) || vec(gp.entrance), at = vec(gp.position);
      if (id === 'whomping_willow' && gp.reach > 0) { const k = (gp.reach + 6) / Math.hypot(pos[0] - c[0], pos[2] - c[2]); pos = ground(c[0] + (pos[0] - c[0]) * k, c[2] + (pos[2] - c[2]) * k); }
      else if (door && gp.kind !== 'bridge' && id !== 'quidditch_pitch') {
        const dx = door[0] - c[0], dz = door[2] - c[2], l = Math.hypot(dx, dz) || 1;
        pos = ground(door[0] + (dx / l) * 7, door[2] + (dz / l) * 7); look = [c[0], c[1] + 3, c[2]];
      } else if (at && !a.off && !a.pos && !P.courtyardById[id]) pos = at;
      else if (at && id === 'greenhouses') pos = at;
    }
    return { feet: pos, yaw: camYawTo(look[0] - pos[0], look[2] - pos[2]), look, water: !!a.water, view: E.viewpoints.get(viewFor[id]) || null, outdoor: true, deck: !!a.deck };
  }

  function centreOf(id) {
    if (id === 'black_lake') return [150, 0, 330];
    if (id === 'raven_head') return ground(640, 760);
    if (id === 'glen_viaduct') return arrive.glen_viaduct.pos();
    if (id === 'forbidden_forest') return P.anchor('forest_fork')?.pos;
    const a = P.anchor(id) || P.anchor('bridge_' + id) || P.anchor('lake_' + id);
    if (a) return a.pos;
    const n = ctx.nav.getNode(id) || ctx.nav.getNode('ext:' + id);
    if (n) return n.pos;
    const g = P.grounds[id];
    if (g) return g.center ? ground(g.center[0], g.center[1]) : g.from;
    return vec(call(svc.get('grounds'), 'getPlace', id));
  }

  function labelOf(id) {
    const r = P.room(id);
    if (r) return roomName(r);
    const rec = P.grounds[id] || P.courtyardById[id] || P.bridgeById?.[id] || P.forest.clearings.find((c) => c.id === id) || P.building(id);
    const en = { black_lake: 'The Black Lake', raven_head: P.headland.name, hogsmeade: P.village.name, station_platform: 'Hogsmeade Station', harbour_landing: 'Underground Harbour',
      glen_viaduct: 'Glen Viaduct', boat_landing: 'Boat Landing', shrieking_shack: 'Shrieking Shack', forbidden_forest: P.forest.name, three_broomsticks: 'The Three Broomsticks', hogs_head: "The Hog's Head" }[id]
      || rec?.name || call(svc.get('grounds'), 'getPlace', id)?.name || E.viewpoints.get(id)?.label || pretty(id);
    return placeName(id, en);
  }

  /** Resolve any teleport target. Returns {feet?, eye?, yaw, pitch?, view?, room?, label} or null. */
  function resolve(t, opts = {}) {
    if (t === null || t === undefined) return null;
    if (typeof t === 'string') {
      let id = t.trim();
      if (id.startsWith('ext:')) id = id.slice(4);
      const alias = { lake_centre: 'black_lake', hall: 'great_hall', spawn: 'player_spawn', forest: 'forbidden_forest', harbour: 'harbour_landing', station: 'station_platform', hut: 'hagrid_hut', willow: 'whomping_willow', castle: 'front_steps' };
      if (alias[id] && !P.room(id)) id = alias[id];
      if (opts.view && E.viewpoints.has(id)) return fromView(id);
      if (P.room(id)) {
        let r = P.room(id);
        if (r.virtual && r.parent) r = P.room(r.parent);
        return { id, label: roomName(r), ...roomArrival(r) };
      }
      const c = centreOf(id);
      if (c && !(E.viewpoints.has(id) && !P.anchor(id) && !arrive[id])) {
        const a = P.anchor(id);
        if (a?.room && P.room(a.room) && !a.tags.includes('courtyard')) {
          const r = P.room(a.room);
          phys.updateBypass(r.centerFloor, true);
          const feet = phys.findSpot([c[0], c[1] - r.y < 3 ? r.y : c[1], c[2]], { radius: 5, room: r }) || roomArrival(r).feet;
          return { id, label: roomName(r), feet, yaw: planToCamYaw(a.yaw || 0), room: r };
        }
        return { id, label: labelOf(id), ...outdoorArrival(id, c) };
      }
      if (E.viewpoints.has(id)) return fromView(id);
      const b = P.building(id);
      if (b) {
        const rooms = P.roomsIn(id).filter((r) => !r.virtual);
        const r = rooms.find((x) => x.named) || rooms.sort((x, y) => Math.abs(x.floor) - Math.abs(y.floor))[0];
        if (r) return { id, label: placeName(id, b.name), ...roomArrival(r) };
        return { id, label: placeName(id, b.name), eye: [b.center[0] + 40, b.topY + 10, b.center[1] + 60], look: [b.center[0], b.topY, b.center[1]], outdoor: true };
      }
      const d = P.door(id);
      if (d) return { id, label: labelOf(d.a), feet: d.pos.slice(), yaw: camYawTo(-d.normal[0], -d.normal[1]) };
      // fuzzy match on names
      const q = id.toLowerCase();
      const hit = list().find((p) => p.zh === id || p.en.toLowerCase() === q) || list().find((p) => p.zh.includes(id) || p.en.toLowerCase().includes(q));
      if (hit && hit.id !== id) return resolve(hit.id, opts);
      return null;
    }
    if (t.npc !== undefined || t.owl !== undefined) {
      const n = t.npc !== undefined ? svc.npcs.get(t.npc) : svc.owls.get(t.owl);
      if (!n) return null;
      const back = [n.position[0] - n.forward[0] * 2.5, n.position[1], n.position[2] - n.forward[2] * 2.5];
      return { feet: back, yaw: camYawTo(n.forward[0], n.forward[2]), label: [n.name || '', ''] };
    }
    if (!Array.isArray(t) && typeof t === 'object') {
      const ref = t.view ?? t.room ?? t.place ?? t.anchor ?? t.id;
      if (typeof ref === 'string' && !vec(t.position || t.pos)) return resolve(ref, { ...opts, view: t.view !== undefined });
    }
    const p = vec(t);
    if (!p) return null;
    const out = { eye: p, label: ['', ''], raw: true };
    if (!Array.isArray(t)) {
      const look = vec(t.target || t.look || t.lookAt);
      if (look) out.look = look;
      if (typeof t.yaw === 'number') out.yaw = opts.degrees || t.degrees ? t.yaw * DEG : planToCamYaw(t.yaw);
      if (typeof t.camYaw === 'number') out.yaw = t.camYaw;
      if (typeof t.pitch === 'number') out.pitch = t.degrees ? t.pitch * DEG : t.pitch;
      if (t.feet) { out.feet = p; delete out.eye; }
      if (t.fov) out.fov = t.fov;
    }
    return out;
  }

  function fromView(id) {
    const v = E.viewpoints.get(id);
    const r = P.roomAt(v.position[0], v.position[1], v.position[2]);
    return { id, label: r && r.named && !placeZh(id) ? roomName(r) : placeName(id, v.label || pretty(id)), view: v, eye: v.position.slice(), look: v.target, isView: true, room: r || null };
  }

  let cache = null;
  function list() {
    if (cache) return cache;
    cache = [];
    for (const [id, group] of CATALOGUE) {
      let pos, room = null;
      if (group === 'views') { const v = E.viewpoints.get(id); if (!v) continue; pos = v.position; }
      else if (P.room(id)) { room = P.room(id); pos = room.centerFloor; }
      else pos = centreOf(id);
      if (!pos) continue;
      const [zh, en] = group === 'views' ? placeName(id, E.viewpoints.get(id).label) : labelOf(id);
      cache.push({ id, group, zh, en, pos, room, house: room?.house || null, floor: room ? room.floor : null, view: group === 'views' });
    }
    return cache;
  }

  /** Can the player walk there? Unknown counts as yes. */
  function walkable(id) {
    const r = P.room(id);
    if (!r) return true;
    if (svc.interiors.isBuilt(id)) return true;
    return phys.hasFloor(r);
  }

  // ---- where am I ----
  const outdoorZones = [];
  for (const c of P.courtyards) outdoorZones.push({ id: c.id, c: c.center, r: c.radius + 3, y: c.y, name: placeName(c.id, c.name) });
  for (const g of Object.values(P.grounds)) {
    if (!g.center || g.id === 'front_lawn') continue;
    const r = g.radius || (g.size ? Math.max(...g.size) * 0.6 : 20);
    outdoorZones.push({ id: g.id, c: g.center, r: Math.max(r, 16), y: g.y, name: placeName(g.id, g.name) });
  }
  for (const c of P.forest.clearings) outdoorZones.push({ id: c.id, c: c.center, r: c.radius, name: placeName(c.id, c.name) });
  outdoorZones.sort((a, b) => a.r - b.r);
  const shack = P.village.landmarks.shrieking_shack;
  if (shack) outdoorZones.unshift({ id: 'shrieking_shack', c: shack, r: 40, name: placeName('shrieking_shack', 'Shrieking Shack') });

  function locate(p) {
    let r = P.roomAt(p[0], p[1], p[2]);
    if (!r) { const id = call(svc.live('interiors'), 'roomAt', p); r = typeof id === 'string' ? P.room(id) : null; }
    if (r) return { id: r.id, name: roomName(r), named: !!r.named || !!r.nameZh, room: r };
    const [x, y, z] = p;
    if (svc.water.inHarbour(x, y, z) && y < T.heightFast(x, z)) return { id: 'harbour', name: ['地下码头', 'Underground Harbour'], named: true };
    const h = T.heightFast(x, z), alt = y - Math.max(h, 0);
    if (alt < 40) {
      for (const zn of outdoorZones) if (Math.hypot(x - zn.c[0], z - zn.c[1]) < zn.r && (zn.y === undefined || Math.abs(y - zn.y) < 30)) return { id: zn.id, name: zn.name, named: true };
      for (const b of P.bridges) {
        if (!b.from || b.id === 'bridge_link') continue;
        if (Math.abs(y - b.from[1]) < 6 && P.geom.segDist(x, z, b.from[0], b.from[2], b.to[0], b.to[2]) < b.width) return { id: b.id, name: placeName(b.id, b.name), named: true };
      }
    }
    if (alt > 250) return { id: 'sky', name: ['高地上空', 'Over the Highlands'], named: false };
    if (Math.hypot(x - P.village.center[0], z - P.village.center[1]) < P.village.radius) return { id: 'hogsmeade', name: placeName('hogsmeade', P.village.name), named: true };
    if (Math.hypot(x - P.station.center[0], z - P.station.center[1]) < 80) return { id: 'hogsmeade_station', name: placeName('hogsmeade_station', P.station.name), named: true };
    if (h < 0) {
      if (y < -8) for (const zn of P.lake.zones) if (['village', 'lair', 'weed'].includes(zn.kind) && Math.hypot(x - zn.center[0], z - zn.center[1]) < zn.radius) return { id: zn.id, name: placeName(zn.id, { merpeople_village: 'Merpeople Village', squid_lair: "Squid's Lair" }[zn.id] || 'Weed Forest'), named: true };
      return { id: 'black_lake', name: ['黑湖', 'The Black Lake'], named: true };
    }
    if (T.forestAt(x, z) > 0.5) return { id: 'forbidden_forest', name: placeName('forbidden_forest', P.forest.name), named: true };
    const cb = P.bounds.castle;
    if (x > cb.min[0] && x < cb.max[0] && z > cb.min[2] && z < cb.max[2]) return { id: 'castle', name: ['霍格沃茨城堡', 'Hogwarts Castle'], named: false };
    if (Math.hypot(x - 700, z - 720) < 220) return { id: 'raven_head', name: placeName('raven_head', P.headland.name), named: true };
    return { id: 'grounds', name: Math.hypot(x, z) < 1100 ? ['霍格沃茨场地', 'Hogwarts Grounds'] : ['苏格兰高地', 'The Highlands'], named: false };
  }

  return { resolve, list, locate, walkable, labelOf, roomArrival };
}
