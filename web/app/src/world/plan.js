// ============================================================================================
// PROJECT HOGWARTS — authoritative world master plan.
// Units: meters. Right-handed, +Y up, +X east, +Z south (north = -Z). Lake surface y = 0.
// yaw: radians about +Y (same as math.m4.compose). Local +X -> (cos, -sin), local +Z -> (sin, cos).
// Treat everything here as read-only; extend at runtime through plan.extend.*.
// ============================================================================================
import * as K from './plan/constants.js';
import * as geom from './plan/geom.js';
import * as geo from './plan/geography.js';
import { buildCastle, buildTurrets } from './plan/castle.js';
import { buildInterior } from './plan/rooms.js';
import { buildAnchors, buildViewpoints, SPECTACLES } from './plan/views.js';
import { STAIR_COUNT } from './plan/interiorFinish.js';

const clone = (o) => structuredClone(o);
const index = (arr) => Object.fromEntries(arr.map((o) => [o.id, o]));

function makeHoles(plan) {
  const holes = [];
  const H = plan.harbour, m = H.mouth;
  // Opening for the harbour tunnel where it pierces the cliff.
  const [dx, , dz] = m.dir;
  holes.push({ id: 'harbour_mouth', kind: 'tunnel', owner: 'castle', center: m.pos, dir: m.dir, width: m.width, height: m.height, path: H.tunnel.path,
    contains(x, y, z) {
      const rx = x - m.pos[0], rz = z - m.pos[2], along = rx * dx + rz * dz, across = Math.abs(rx * dz - rz * dx);
      return along > -25 && along < 40 && across < m.width / 2 && y < m.height + 2 && y > -8;
    } });
  // Keep terrain out of the space in front of and inside the drowned vaults and the sett.
  for (const id of ['slytherin_vault', 'badger_sett']) {
    const b = plan.buildingById[id];
    holes.push({ id: id + '_cut', kind: 'volume', owner: 'castle', building: id, bounds: { min: [b.center[0] - b.size[0] / 2, b.baseY - 1, b.center[1] - b.size[1] / 2], max: [b.center[0] + b.size[0] / 2, b.topY, b.center[1] + b.size[1] / 2] },
      contains(x, y, z) { return y > b.baseY - 2 && y < b.topY - 0.5 && geom.shapeSDF(b, x, z) < 0.5; } });
  }
  const e = H.exit;
  holes.push({ id: 'harbour_exit', kind: 'shaft', owner: 'castle', center: e, radius: 3, contains(x, y, z) { return Math.hypot(x - e[0], z - e[2]) < 3; } });
  return holes;
}

export function createPlan() {
  const castle = buildCastle();
  buildTurrets(castle);
  const plan = {
    version: 1,
    units: 'meters', up: [0, 1, 0], north: [0, 0, -1], east: [1, 0, 0],
    waterLevel: K.WATER_LEVEL, G: K.G, storey: K.STOREY, levelY: K.levelY, levelName: K.levelName,
    bounds: { playable: { min: [-2600, -100, -2400], max: [2800, 2000, 2600] }, castle: { min: [-210, -60, -200], max: [320, 280, 110] }, vista: 12000 },
    styles: K.STYLES,
    geom,
    // landscape
    lake: clone(geo.LAKE), crags: clone(geo.CRAGS), headland: clone(geo.HEADLAND), gorge: clone(geo.GORGE), massifs: clone(geo.MASSIFS),
    harbour: clone(geo.HARBOUR), boatRoute: clone(geo.BOAT_ROUTE),
    grounds: clone(geo.GROUNDS), forest: clone(geo.FOREST), village: clone(geo.VILLAGE), station: clone(geo.STATION), railway: clone(geo.RAILWAY),
    paths: clone(geo.PATHS), streams: clone(geo.STREAMS), waterfalls: clone(geo.WATERFALLS), bridges: clone(geo.BRIDGES),
    // castle
    buildings: castle.buildings, buildingById: castle.byId,
    stairCount: STAIR_COUNT,
    defaultView: 'establishing',
  };
  plan.groundList = Object.values(plan.grounds);
  for (const g of plan.groundList) {
    g.clearR = g.clearing || (g.size ? Math.hypot(...g.size) / 2 + (g.pad || 10) : g.kind === 'gate' ? 30 : 0);
    if (g.houses) for (const h of g.houses) { h.center = geom.toWorld(g, h.offset[0], h.offset[1]); h.yaw = g.yaw; }
  }
  plan.grounds.front_lawn.clearR = 120;
  plan.village.clearR = plan.village.radius;
  plan.groundList.push({ id: 'village_clear', center: plan.village.center, clearR: plan.village.radius + 40 });

  const I = buildInterior(castle, plan);
  Object.assign(plan, { rooms: I.rooms, roomById: I.roomById, doors: I.doors, doorById: index(I.doors), stairs: I.staircases, stairById: index(I.staircases),
    passages: I.passages, windows: I.windows, windowById: index(I.windows), courtyards: I.courtyards, courtyardById: index(I.courtyards), requirement: I.requirement, buildingLinks: I.links });
  for (const s of plan.stairs) if (s.key) plan.stairById[s.key] = s;
  plan.pockets = { ror: plan.requirement.pocket, letter_room: { id: 'letter_room', origin: [4000, 1200, -9000], size: [60, 40, 60], layer: 'portalOnly', note: 'Reserved volume for the easter-egg prologue room' } };

  // Underground harbour as rooms so that streaming, audio and nav can see it.
  plan.terrainHoles = makeHoles(plan);

  // spatial hash of rooms
  const grid = new Map(), C = 24;
  const insert = (r) => { for (let i = Math.floor(r.bounds.min[0] / C); i <= Math.floor(r.bounds.max[0] / C); i++) for (let j = Math.floor(r.bounds.min[2] / C); j <= Math.floor(r.bounds.max[2] / C); j++) { const k = i + ',' + j; if (!grid.has(k)) grid.set(k, []); grid.get(k).push(r); } };
  plan.rooms.forEach(insert);

  // ---------------- queries ----------------
  plan.building = (id) => plan.buildingById[id];
  plan.room = (id) => plan.roomById[id];
  plan.door = (id) => plan.doorById[id];
  plan.window = (id) => plan.windowById[id];
  plan.stair = (id) => plan.stairById[id];
  plan.anchor = (id) => plan.anchors[id];
  /** Smallest room containing the point, or null. */
  plan.roomAt = (x, y, z) => {
    if (Array.isArray(x)) [x, y, z] = x;
    const l = grid.get(Math.floor(x / C) + ',' + Math.floor(z / C)); if (!l) return null;
    let best = null;
    for (const r of l) {
      if (r.virtual || y < r.y - 0.5 || y > r.y + r.height) continue;
      if (geom.shapeSDF(r, x, z) > 0) continue;
      if (!best || r.area * r.height < best.area * best.height) best = r;
    }
    return best;
  };
  plan.buildingAt = (x, y, z) => plan.buildings.find((b) => b.tier !== 'minor' && y >= b.minY - 1 && y <= b.apexY && geom.shapeSDF(b, x, z) <= 0) || null;
  /** findRooms({kind, house, floor, building, tag, subject, named}) */
  plan.findRooms = (f = {}) => plan.rooms.filter((r) => !r.virtual && Object.entries(f).every(([k, v]) => (k === 'tag' ? r.tags.includes(v) : Array.isArray(v) ? v.includes(r[k]) : r[k] === v)));
  plan.roomsIn = (bid, floor) => (plan.buildingById[bid]?.rooms || []).map((id) => plan.roomById[id]).filter((r) => floor === undefined || r.floor === floor);
  plan.windowsOf = (id) => (plan.roomById[id] ? plan.roomById[id].windows.map((w) => plan.windowById[w]) : plan.windows.filter((w) => w.building === id));
  plan.doorsOf = (rid) => (plan.roomById[rid]?.doors || []).map((d) => plan.doorById[d]);
  plan.neighbors = (rid) => (plan.roomById[rid]?.connections || []).slice();
  plan.findAnchors = (tag) => Object.values(plan.anchors).filter((a) => a.tags.includes(tag));
  /** Is this point inside (or within `margin` of) any interior room volume? Exterior generators should keep such space clear. */
  plan.insideInterior = (x, y, z, margin = 0) => {
    for (let i = Math.floor((x - margin) / C); i <= Math.floor((x + margin) / C); i++) for (let j = Math.floor((z - margin) / C); j <= Math.floor((z + margin) / C); j++)
      for (const r of grid.get(i + ',' + j) || []) if (!r.virtual && !r.outdoor && y > r.y - margin && y < r.y + r.height + margin && geom.shapeSDF(r, x, z) < margin) return r;
    return null;
  };
  plan.floorAt = (y) => (y >= K.G - 1 ? Math.floor((y - K.G + 1) / K.STOREY) : Object.entries(K.LEVELS).map(([k, v]) => [+k, v]).sort((a, b) => b[1] - a[1]).find(([, v]) => y >= v - 1)?.[0] ?? -5);
  /** World position of a point given in a building's or room's local frame. */
  plan.toWorld = (obj, lx, ly, lz) => { const p = geom.toWorld(obj, lx, lz); return [p[0], (obj.y ?? obj.baseY ?? 0) + ly, p[1]]; };
  plan.contains = (obj, x, z, margin = 0) => geom.shapeSDF(obj, x, z) <= margin;
  /** Random-access point on a room floor; u,v in -1..1. */
  plan.pointInRoom = (r, u = 0, v = 0) => { if (typeof r === 'string') r = plan.roomById[r]; const k = r.shape === 'round' ? 0.7 : 1; return plan.toWorld(r, (u * r.size[0]) / 2 * k, 0, (v * r.size[1]) / 2 * k); };

  // ---------------- append-only runtime extension ----------------
  plan.extend = {
    anchor(id, a) { if (plan.anchors[id]) { console.warn(`[plan] anchor '${id}' exists`); return plan.anchors[id]; } const yaw = a.yaw || 0; return (plan.anchors[id] = { id, yaw, facing: [Math.sin(yaw), Math.cos(yaw)], tags: [], ...a, runtime: true }); },
    room(r) {
      if (plan.roomById[r.id]) throw new Error(`room '${r.id}' exists`);
      const o = { kind: 'room', yaw: 0, tags: [], doors: [], connections: [], windows: [], canon: 'invented', height: 5, floor: 0, ...r, runtime: true };
      o.shape = o.radius ? 'round' : 'rect'; if (o.radius) o.size = [o.radius * 2, o.radius * 2];
      o.y ??= K.levelY(o.floor); o.floorName = K.levelName(o.floor);
      o.footprint = o.radius ? geom.circlePoly(o.center, o.radius) : geom.rectPoly(o.center, o.size, o.yaw);
      const bb = geom.polyBounds(o.footprint); o.bounds = { min: [bb[0], o.y, bb[1]], max: [bb[2], o.y + o.height, bb[3]] };
      o.centerFloor = [o.center[0], o.y, o.center[1]]; o.area = o.radius ? Math.PI * o.radius ** 2 : o.size[0] * o.size[1]; o.lightGroup ??= 'room:' + o.id;
      plan.rooms.push(o); plan.roomById[o.id] = o; plan.buildingById[o.building]?.rooms.push(o.id); insert(o); return o;
    },
    window(w) {
      if (plan.windowById[w.id]) throw new Error(`window '${w.id}' exists`);
      const r = plan.roomById[w.room]; const o = { shape: 'gothic', glass: 'leaded', depth: 1.5, tags: [], open: false, sill: w.pos[1] - w.height / 2, lightGroup: r?.lightGroup || 'facade:' + w.building, ...w, runtime: true };
      plan.windows.push(o); plan.windowById[o.id] = o; r?.windows.push(o.id); return o;
    },
    viewpoint(id, v) { if (!plan.viewpoints[id]) { plan.viewpoints[id] = { fov: 55, ...v }; plan._onViewpoint?.(id, plan.viewpoints[id]); } return plan.viewpoints[id]; },
  };

  plan.spectacles = SPECTACLES;
  plan.anchors = {}; plan.viewpoints = {};
  return plan;
}

/** Second phase, after terrain exists: resolve ground-relative data. */
export function finalizePlan(plan, terrain) {
  const H = plan.harbour;
  H.exit[1] = +terrain.heightAt(H.exit[0], H.exit[2]).toFixed(2);
  H.passage.path[H.passage.path.length - 1] = [H.exit[0], H.exit[1], H.exit[2]];
  for (const c of plan.courtyards) c.y = +terrain.heightAt(c.center[0], c.center[1]).toFixed(2);
  for (const z of plan.lake.zones) z.bedY = +terrain.heightAt(z.center[0], z.center[1]).toFixed(1);
  for (const g of Object.values(plan.grounds)) if (g.houses) for (const h of g.houses) h.y = g.y;
  plan.pathById = index(plan.paths); plan.bridgeById = index(plan.bridges); plan.streamById = index(plan.streams);

  plan.anchors = buildAnchors(plan);
  for (const a of Object.values(plan.anchors)) {
    if (a.onGround || a.onBed) a.pos[1] = +terrain.heightAt(a.pos[0], a.pos[2]).toFixed(2);
  }
  plan.viewpoints = buildViewpoints(plan);
  for (const v of Object.values(plan.viewpoints)) {
    if (v.ground) { v.position[1] = terrain.heightAt(v.position[0], v.position[2]) + v.ground[0]; v.target[1] = terrain.heightAt(v.target[0], v.target[2]) + v.ground[1]; delete v.ground; }
    else if (!v.interior) { const g = terrain.heightAt(v.position[0], v.position[2]); if (v.position[1] < g + 1.5) v.position[1] = g + 1.7; }
  }

  // Cinematic camera rails for the spectacles: [{pos, target}]
  const V = plan.viewpoints, key = (id) => ({ pos: V[id].position, target: V[id].target, fov: V[id].fov });
  const route = plan.boatRoute.path, hi = plan.boatRoute.hiddenIndex, ri = plan.boatRoute.revealIndex;
  const gh = plan.roomById.great_hall, sw = plan.roomById.stair_well;
  plan.rails = {
    boat_crossing: route.map((p) => [p[0], 1.2, p[2]]),
    black_lake: [key('s1_start'), ...route.slice(hi + 1, ri).map((p, i, arr) => ({ pos: [p[0], 0.2, p[2]], target: i < arr.length - 1 ? [route[hi + 2 + i][0] - 150, 30, route[hi + 2 + i][2] - 200] : V.s1_reveal.target, fov: 55 })), key('s1_reveal'), key('s1_rise')],
    candle_galaxy: [key('s2_doors'), { pos: [-6, K.G + 2.5, -78], target: [-30, K.G + 5, -76], fov: 65 }, { pos: [-24, K.G + 4, -80], target: [gh.center[0], K.G + 9, -50], fov: 65 }, key('s2_candles'), key('s2_sky')],
    blizzard: [key('s3_approach'), key('s3_window')],
    stairs_awaken: [key('s4_bottom'), { pos: [sw.center[0], K.levelY(3), sw.center[1]], target: [sw.center[0] + 8, K.levelY(6), sw.center[1] + 8], fov: 75 }, key('s4_mid'), key('s4_exit'), key('s4_clouds')],
    year: [key('s5_year')],
  };
  return plan;
}
