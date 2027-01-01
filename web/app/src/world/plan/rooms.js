// Interior skeleton: rooms, doors, stairs. Generates a connected layout for every enterable building,
// then stamps the named (canonical and spec-required) rooms onto it.
import { G, STOREY, levelY, levelName } from './constants.js';
import { toWorld, toLocal, rectPoly, circlePoly, polyBounds, shapeSDF, yawAlongX } from './geom.js';
import { rng } from '../../engine/math.js';
import { finishInterior } from './interiorFinish.js';

// Named rooms placed into generated slots: [id, name, kind, building, level, opts]
// opts.at: preferred [x,z]; opts.span: number of slots to merge; opts.tall: floors occupied.
const NAMED = [
  // ground
  ['staff_room', 'Staff Room', 'staff', 'keep', 0, { at: [48, -20], span: 2, canon: 'canon' }],
  ['filch_office', "Caretaker's Office", 'office', 'keep', 0, { at: [-8, -30], canon: 'canon', tags: ['windowless'] }],
  ['classroom_eleven', 'Classroom Eleven', 'classroom', 'east_north_range', 0, { at: [90, -58], span: 2, canon: 'canon', tags: ['enchanted_forest'] }],
  ['transfiguration_classroom', 'Transfiguration Classroom', 'classroom', 'southwest_range', 0, { span: 2, subject: 'transfiguration', canon: 'inferred' }],
  ['antechamber', "First-years' Antechamber", 'antechamber', 'armoury', 0, { at: [20, -63], canon: 'canon' }],
  // 1
  ['mcgonagall_study', "Deputy Head's Study", 'office', 'keep', 1, { at: [40, -46], canon: 'canon' }],
  ['hospital_wing', 'Hospital Wing', 'hospital', 'hospital_range', 1, { span: 3, canon: 'inferred' }],
  ['matron_office', "Matron's Office", 'office', 'hospital_range', 1, { canon: 'canon' }],
  ['history_classroom', 'History of Magic Classroom', 'classroom', 'charms_range', 1, { span: 2, subject: 'history', canon: 'inferred' }],
  ['muggle_studies', 'Muggle Studies Classroom', 'classroom', 'east_range', 1, { span: 1, subject: 'muggle_studies', canon: 'inferred' }],
  // 2
  ['dada_office', 'Defence Against the Dark Arts Office', 'office', 'cross_range', 2, { at: [-98, 10], canon: 'inferred' }],
  ['myrtle_bathroom', "Out-of-order Girls' Bathroom", 'bathroom', 'keep', 2, { at: [-8, 6], canon: 'inferred', tags: ['chamber_entrance'] }],
  // 3
  ['dada_classroom', 'Defence Against the Dark Arts Classroom', 'classroom', 'cross_range', 3, { at: [-98, 0], span: 2, subject: 'dada', canon: 'inferred' }],
  ['charms_classroom', 'Charms Classroom', 'classroom', 'charms_range', 3, { at: [-62, -84], span: 2, subject: 'charms', canon: 'canon' }],
  ['trophy_room', 'Trophy Room', 'gallery', 'north_range', 3, { at: [74, -95], canon: 'canon' }],
  ['armour_gallery', 'Armour Gallery', 'gallery', 'north_range', 3, { at: [82, -125], span: 2, canon: 'canon' }],
  ['forbidden_corridor_room', 'Trapdoor Room', 'secret', 'keep', 3, { at: [-8, -30], canon: 'canon', tags: ['forbidden'] }],
  // 4
  ['erised_classroom', 'Disused Classroom of the Mirror', 'disused', 'keep', 4, { at: [10, 8], canon: 'inferred' }],
  // 5
  ['prefects_bathroom', "Prefects' Bathroom", 'bathroom', 'keep', 5, { at: [48, -30], span: 2, canon: 'canon' }],
  ['hero_study', 'The Window Study', 'study', 'library_wing', 3, { at: [22, 40], canon: 'invented', tags: ['hero_window', 'fireplace', 'study_desk'] }],
  // 6
  ['runes_classroom', 'Ancient Runes Classroom', 'classroom', 'east_range', 6, { span: 2, subject: 'runes', canon: 'invented' }],
  ['arithmancy_classroom', 'Arithmancy Classroom', 'classroom', 'keep', 6, { at: [48, 0], subject: 'arithmancy', canon: 'invented' }],
  // 7
  ['flitwick_office', "Charms Master's Office", 'office', 'charms_range', 7, { at: [-108, -80], canon: 'canon' }],
];

const GENERIC = [['classroom', 'Classroom', 0.34], ['disused', 'Disused Classroom', 0.2], ['study', 'Study', 0.12], ['office', "Teacher's Office", 0.1], ['store', 'Storeroom', 0.08], ['gallery', 'Gallery', 0.06], ['quarters', "Staff Quarters", 0.1]];

export function buildInterior(castle, geo) {
  const R = rng('interior-v1');
  const rooms = [], roomById = {}, doors = [], stairs = [], links = [];
  const { byId } = castle;

  function room(id, name, o) {
    if (roomById[id]) throw new Error('duplicate room ' + id);
    const r = { id, name, kind: 'room', yaw: 0, tags: [], canon: 'invented', doors: [], connections: [], windows: [], ...o };
    r.shape = o.radius ? 'round' : 'rect';
    if (r.radius) r.size = [r.radius * 2, r.radius * 2];
    r.floorName = levelName(r.floor);
    if (r.y === undefined) r.y = levelY(r.floor);
    r.height ??= STOREY - 0.6;
    const fp = r.shape === 'round' ? circlePoly(r.center, r.radius, 16) : rectPoly(r.center, r.size, r.yaw);
    const bb = polyBounds(fp);
    r.footprint = fp;
    r.bounds = { min: [bb[0], r.y, bb[1]], max: [bb[2], r.y + r.height, bb[3]] };
    r.centerFloor = [r.center[0], r.y, r.center[1]];
    r.area = Math.round(r.shape === 'round' ? Math.PI * r.radius ** 2 : r.size[0] * r.size[1]);
    r.lightGroup ??= 'room:' + id;
    r.capacity ??= Math.max(2, Math.round(r.area / (r.kind === 'corridor' ? 6 : r.kind === 'hall' ? 3 : 5)));
    Object.defineProperty(r, '_c', { value: Math.cos(r.yaw), enumerable: false, configurable: true });
    Object.defineProperty(r, '_s', { value: Math.sin(r.yaw), enumerable: false, configurable: true });
    rooms.push(r); roomById[id] = r;
    return r;
  }
  function rename(r, id, props) {
    delete roomById[r.id];
    Object.assign(r, props, { id, lightGroup: 'room:' + id, named: true });
    r.tags = props.tags || [];
    roomById[id] = r; return r;
  }
  function removeRoom(r) { rooms.splice(rooms.indexOf(r), 1); delete roomById[r.id]; }
  function reshape(r, o) {
    const { id, name } = r; const idx = rooms.indexOf(r);
    const keep = { ...r, ...o }; delete keep.capacity; if (o.capacity) keep.capacity = o.capacity;
    removeRoom(r); const n = room(id, keep.name || name, keep); rooms.splice(rooms.indexOf(n), 1); rooms.splice(idx, 0, n); return n;
  }
  let doorN = 0;
  /** Connect two rooms (b may be an exterior node id 'ext:*'). */
  function door(a, b, pos, o = {}) {
    const A = roomById[a], B = roomById[b];
    if (!A || (!B && !String(b).startsWith('ext:'))) throw new Error(`bad door ${a} -> ${b}`);
    let n = o.normal;
    if (!n) { const tx = B ? B.center[0] - A.center[0] : pos[0] - A.center[0], tz = B ? B.center[1] - A.center[1] : pos[2] - A.center[1], l = Math.hypot(tx, tz) || 1; n = [tx / l, tz / l]; }
    const d = { id: o.id || `door_${++doorN}`, a, b, pos, normal: n, width: 2.2, height: 3.2, kind: 'door', ...o };
    d.normal = n;
    doors.push(d); A.doors.push(d.id); A.connections.push(b);
    if (B) { B.doors.push(d.id); B.connections.push(a); }
    return d;
  }
  function stair(a, b, from, to, o = {}) {
    const s = { id: null, a, b, from, to, kind: 'stone', width: 3, ...o };
    stairs.push(s);
    const A = roomById[a], B = roomById[b];
    if (A && !A.connections.includes(b)) A.connections.push(b);
    if (B && !B.connections.includes(a)) B.connections.push(a);
    return s;
  }

  // ================================================================ HERO SPACES
  const hallB = byId.great_hall, keepB = byId.keep;
  const GH = room('great_hall', 'Great Hall', { kind: 'hall', building: 'great_hall', floor: 0, center: [...hallB.center], size: [hallB.size[0] - 2 * hallB.wall, hallB.size[1] - 2 * hallB.wall], height: 38, canon: 'canon', named: true, capacity: 600,
    tags: ['enchanted_ceiling', 'floating_candles', 'hero', 'feast'], ceiling: { kind: 'enchanted', springY: G + 26, apexY: G + 38 },
    layout: { axis: 'z', highTableEnd: 'south', dais: { center: [hallB.center[0], G + 0.8, -14], size: [26, 8] },
      // order walking in from the doors on the east wall (GoF 12)
      tables: ['slytherin', 'ravenclaw', 'hufflepuff', 'gryffindor'].map((h, i) => ({ house: h, from: [-24 - i * 6, G, -86], to: [-24 - i * 6, G, -24] })) } });
  const EH = room('entrance_hall', 'Entrance Hall', { kind: 'hall', building: 'entrance_block', floor: 0, center: [0, -72], size: [28, 32], height: 17.4, canon: 'canon', named: true, capacity: 250, tags: ['hero', 'hourglasses', 'torches'] });
  room('kitchens', 'Kitchens', { kind: 'kitchen', building: 'great_hall', floor: -1, center: [...hallB.center], size: [...GH.size], height: 8.2, canon: 'canon', named: true, capacity: 120, tags: ['house_elves'] });
  room('high_table_chamber', 'Chamber off the Hall', { kind: 'antechamber', building: 'hall_chamber', floor: 0, center: [-33, 1], size: [15, 11], canon: 'canon', named: true, tags: ['fireplace', 'portraits'] });

  // Grand staircase well: one continuous void from G up through the Tower of Stairs.
  const stB = byId.stair_tower, WC = stB.center, WS = 30;
  const wellTop = stB.topY;
  const WELL = room('stair_well', 'Grand Staircase', { kind: 'stairwell', building: 'keep', alsoBuildings: ['stair_tower'], floor: 0, center: [...WC], size: [WS, WS], height: wellTop - G, canon: 'invented', named: true, capacity: 300,
    tags: ['hero', 'moving_stairs', 'portraits', 'vertical'], spansFloors: [0, 16], galleryWidth: 4 });

  // ================================================================ KEEP floors: ring corridor + perimeter rooms
  const kx0 = keepB.center[0] - keepB.size[0] / 2 + keepB.wall, kx1 = keepB.center[0] + keepB.size[0] / 2 - keepB.wall;
  const kz0 = keepB.center[1] - keepB.size[1] / 2 + keepB.wall, kz1 = keepB.center[1] + keepB.size[1] / 2 - keepB.wall;
  const cw = 5, wx0 = WC[0] - WS / 2, wx1 = WC[0] + WS / 2, wz0 = WC[1] - WS / 2, wz1 = WC[1] + WS / 2;
  const rx0 = wx0 - cw, rx1 = wx1 + cw, rz0 = wz0 - cw, rz1 = wz1 + cw;
  const slots = []; // generated assignable rooms
  const hubs = {}; // `${building}:${level}` -> [corridor-like rooms]
  const hub = (b, l, r) => ((hubs[`${b}:${l}`] ||= []).push(r), r);
  const box = (x0, z0, x1, z1) => ({ center: [(x0 + x1) / 2, (z0 + z1) / 2], size: [x1 - x0, z1 - z0] });
  const generic = (b, l, i, geoR, extra = {}) => {
    let t = R(), g = GENERIC[0]; for (const c of GENERIC) { if ((t -= c[2]) <= 0) { g = c; break; } }
    if (l < 0) g = ['cellar', l === -1 ? 'Cellar' : 'Dungeon'];
    const r = room(`${b.id}.${levelName(l)}.${i}`, `${g[1]} ${levelName(l)}-${i + 1}`, { kind: g[0], building: b.id, floor: l, ...geoR, ...extra });
    r._slot = { b: b.id, l, i, group: extra._group }; delete r._group;
    slots.push(r); return r;
  };

  for (let l = 0; l <= 7; l++) {
    const y = levelY(l), L = levelName(l);
    // gallery landing inside the well for this floor
    const land = hub('keep', l, room(`stair_well.${L}`, `Grand Staircase Landing ${L}`, { kind: 'landing', building: 'keep', floor: l, center: [...WC], size: [WS, WS], parent: 'stair_well', lightGroup: 'room:stair_well', tags: ['gallery'], virtual: true }));
    const sides = {
      n: box(rx0, rz0, rx1, wz0), s: box(rx0, wz1, rx1, rz1), w: box(rx0, wz0, wx0, wz1), e: box(wx1, wz0, rx1, wz1),
    };
    const ring = {};
    for (const k in sides) {
      ring[k] = hub('keep', l, room(`keep.${L}.corr_${k}`, `${L === 'G' ? 'Ground' : 'Floor ' + L} Corridor`, { kind: 'corridor', building: 'keep', floor: l, ...sides[k], tags: ['arched', 'portraits', 'armour'] }));
      const c = sides[k].center, p = k === 'n' ? [c[0], y, wz0] : k === 's' ? [c[0], y, wz1] : k === 'w' ? [wx0, y, c[1]] : [wx1, y, c[1]];
      door(land.id, ring[k].id, p, { kind: 'arch', width: 6, height: 4.5 });
    }
    door(ring.n.id, ring.w.id, [rx0 + cw / 2, y, wz0], { kind: 'open', width: cw }); door(ring.n.id, ring.e.id, [rx1 - cw / 2, y, wz0], { kind: 'open', width: cw });
    door(ring.s.id, ring.w.id, [rx0 + cw / 2, y, wz1], { kind: 'open', width: cw }); door(ring.s.id, ring.e.id, [rx1 - cw / 2, y, wz1], { kind: 'open', width: cw });

    // passages through the perimeter band so neighbouring buildings can connect
    let i = 0;
    const band = (k, x0, z0, x1, z1, alongX, nSeg, passAt) => {
      const a0 = alongX ? x0 : z0, a1 = alongX ? x1 : z1, seg = (a1 - a0) / nSeg;
      for (let s = 0; s < nSeg; s++) {
        const u0 = a0 + s * seg, u1 = u0 + seg;
        const mk = (p, q) => (alongX ? box(p, z0, q, z1) : box(x0, p, x1, q));
        const dpos = (u) => (k === 'n' ? [u, y, z1] : k === 's' ? [u, y, z0] : k === 'w' ? [x1, y, u] : [x0, y, u]);
        if (passAt.includes(s)) {
          const m = (u0 + u1) / 2;
          const pr = hub('keep', l, room(`keep.${L}.pass_${k}${s}`, 'Passage', { kind: 'corridor', building: 'keep', floor: l, ...mk(m - 2.5, m + 2.5) }));
          door(ring[k].id, pr.id, dpos(m), { kind: 'arch', width: 4, height: 4 });
          const r1 = generic(keepB, l, i++, mk(u0, m - 2.5), { _group: k + s }); door(pr.id, r1.id, alongX ? [m - 2.5, y, r1.center[1]] : [r1.center[0], y, m - 2.5]);
          const r2 = generic(keepB, l, i++, mk(m + 2.5, u1), { _group: k + s + 'b' }); door(pr.id, r2.id, alongX ? [m + 2.5, y, r2.center[1]] : [r2.center[0], y, m + 2.5]);
          continue;
        }
        const r = generic(keepB, l, i++, mk(u0, u1), { _group: k });
        const u = Math.min(Math.max((u0 + u1) / 2, (alongX ? rx0 : wz0) + 1.5), (alongX ? rx1 : wz1) - 1.5);
        door(ring[k].id, r.id, dpos(u));
      }
    };
    if (l <= 1) {
      // vestibule carrying the marble stair and the ground passage in from the Entrance Hall
      const v = hub('keep', l, room(`keep.${L}.vestibule`, l ? 'Marble Landing' : 'Inner Vestibule', { kind: 'corridor', building: 'keep', floor: l, ...box(kx0, kz0, 14, rz0) }));
      door(v.id, ring.n.id, [6, y, rz0], { kind: 'arch', width: 8, height: 5 });
      band('n', 14, kz0, kx1, rz0, true, 3, [1]);
    } else band('n', kx0, kz0, kx1, rz0, true, 4, [0, 3]);
    band('s', kx0, rz1, kx1, kz1, true, 3, [1]);
    band('w', kx0, rz0, rx0, rz1, false, 3, [1]);
    band('e', rx1, rz0, kx1, rz1, false, 3, [1]);
  }
  // upper landings in the Tower of Stairs
  for (let l = 8; l <= 16; l++) hub('stair_tower', l, room(`stair_well.${l}`, `Tower of Stairs Gallery ${l}`, { kind: 'landing', building: 'stair_tower', floor: l, center: [...WC], size: [WS, WS], parent: 'stair_well', lightGroup: 'room:stair_well', tags: ['gallery'], virtual: true }));

  // ================================================================ generic ranges & towers
  const special = new Set(['great_hall', 'keep', 'stair_tower', 'hall_chamber']);
  const towerPlans = {
    // level -> [id,name,kind,floorsTall,extra]
    gryffindor_tower: { 7: ['gryffindor_common', 'Gryffindor Common Room', 'common', 1, { house: 'gryffindor', canon: 'canon', tags: ['hero', 'fireplace', 'common_room'], height: 5.4 }] },
    ravenclaw_tower: { 9: ['ravenclaw_common', 'Ravenclaw Common Room', 'common', 2, { house: 'ravenclaw', canon: 'canon', tags: ['hero', 'star_dome', 'common_room', 'tall_windows'] }] },
    headmaster_tower: { 10: ['headmaster_office', "Headmaster's Office", 'office', 2, { canon: 'canon', tags: ['hero', 'portraits', 'instruments'] }] },
    west_tower: { 10: ['owlery', 'Owlery', 'owlery', 3, { canon: 'canon', tags: ['hero', 'open_windows', 'owls'] }] },
    north_tower: { 13: ['divination_classroom', 'Divination Classroom', 'classroom', 2, { canon: 'canon', subject: 'divination', tags: ['attic', 'trapdoor'] }] },
    astronomy_tower: { 26: ['astronomy_classroom', 'Astronomy Classroom', 'classroom', 1, { canon: 'inferred', subject: 'astronomy' }] },
    bell_tower: { 12: ['belfry', 'Belfry', 'belfry', 3, { tags: ['bells', 'open_windows'] }], 9: ['clock_room', 'Clock Room', 'belfry', 2, { tags: ['clockwork'] }] },
  };
  // One dormitory storey per year; each storey is understood to hold both the boys' and girls' rooms.
  for (let i = 0; i < 7; i++) {
    towerPlans.gryffindor_tower[8 + i] = [`gryffindor_dorm_${i + 1}`, `Gryffindor Dormitory (Year ${i + 1})`, 'dorm', 1, { house: 'gryffindor', year: i + 1, canon: 'canon', capacity: 36 }];
    towerPlans.ravenclaw_tower[[11, 12, 13, 14, 15, 16, 8][i]] = [`ravenclaw_dorm_${i + 1}`, `Ravenclaw Dormitory (Year ${i + 1})`, 'dorm', 1, { house: 'ravenclaw', year: i + 1, canon: 'inferred', capacity: 36 }];
  }

  const enterable = castle.buildings.filter((b) => b.enterable && !special.has(b.id));
  for (const b of enterable) {
    const inset = b.wall;
    if (b.kind === 'tower') {
      const tp = towerPlans[b.id] || {};
      const inner = b.shape === 'round' ? { radius: b.radius - inset } : { size: [b.size[0] - 2 * inset, b.size[1] - 2 * inset], yaw: b.yaw };
      for (let fi = 0; fi < b.floors.length; fi++) {
        const f = b.floors[fi], l = f.level, t = tp[l];
        if (t) {
          const [id, name, kind, tall, extra] = t;
          hub(b.id, l, room(id, name, { kind, building: b.id, floor: l, y: f.y, center: [...b.center], ...inner, height: tall * STOREY - 0.6, named: true, spansFloors: [l, l + tall - 1], ...extra }));
          for (let k = 1; k < tall; k++) (hubs[`${b.id}:${l + k}`] ||= []);
          fi += tall - 1; continue;
        }
        // keep every floor in the shared range (<=7) and every 3rd above, others are stair-only
        const topL = b.floors[b.floors.length - 1].level;
        const nextNamed = Object.keys(tp).some((k) => +k === l + 1);
        if (l > 7 && l % 3 !== 0 && l !== topL && !nextNamed) continue;
        if (l < 0 && b.id !== 'lake_tower' && b.id !== 'slytherin_bastion') continue;
        const isStore = l > 7;
        hub(b.id, l, room(`${b.id}.${levelName(l)}`, `${b.name} ${isStore ? 'Chamber' : 'Landing'} ${levelName(l)}`, { kind: isStore ? 'tower_room' : 'landing', building: b.id, floor: l, y: f.y, center: [...b.center], ...inner, height: f.height - 0.6 }));
      }
      continue;
    }
    // rectangular range
    const alongX = b.size[0] >= b.size[1];
    const len = (alongX ? b.size[0] : b.size[1]) - 2 * inset, dep = (alongX ? b.size[1] : b.size[0]) - 2 * inset;
    const yaw = b.yaw + (alongX ? 0 : -Math.PI / 2); // local frame with +x along length
    const F = { center: b.center, yaw };
    for (const f of b.floors) {
      const l = f.level, L = levelName(l);
      if (b.id === 'entrance_block' && l < 3) continue;
      if (len < 16 || dep < 11) { hub(b.id, l, room(`${b.id}.${L}`, `${b.name} ${L}`, { kind: 'corridor', building: b.id, floor: l, y: f.y, center: [...b.center], size: [len, dep], yaw, height: f.height - 0.6 })); continue; }
      // Library occupies floors 4-5 of its wing as full volumes
      if (b.id === 'library_wing' && (l === 4 || l === 5)) {
        if (l === 5) { hubs[`${b.id}:5`] = []; continue; }
        const cut = len * 0.22;
        const lib = hub(b.id, 4, room('library', 'Library', { kind: 'library', building: b.id, floor: 4, center: toWorld(F, -len / 2 + cut + (len - cut) / 2, 0), size: [len - cut, dep], yaw, height: 11.4, spansFloors: [4, 5], canon: 'canon', named: true, capacity: 160, tags: ['hero', 'books', 'galleried'] }));
        const rs = room('restricted_section', 'Restricted Section', { kind: 'library', building: b.id, floor: 4, center: toWorld(F, -len / 2 + cut / 2, 0), size: [cut, dep], yaw, height: 11.4, spansFloors: [4, 5], canon: 'canon', named: true, tags: ['restricted', 'books', 'dark'] });
        const p = toWorld(F, -len / 2 + cut, 0); door(lib.id, rs.id, [p[0], f.y, p[1]], { kind: 'rope', width: 3, id: 'door_restricted', access: 'permission' });
        continue;
      }
      const cwid = dep > 16 ? 4.5 : 3.6;
      // corridor on local -z side for shallow ranges, central for deep ones
      const central = dep >= 19;
      const cz = central ? 0 : -dep / 2 + cwid / 2;
      const corr = hub(b.id, l, room(`${b.id}.${L}.corr`, `${b.name} Corridor ${L}`, { kind: 'corridor', building: b.id, floor: l, y: f.y, center: toWorld(F, 0, cz), size: [len, cwid], yaw, height: f.height - 0.6, tags: ['arched', 'portraits'] }));
      corr._frame = { F, len, cz };
      const sidesR = central ? [[-dep / 2, -cwid / 2, -cwid / 2], [cwid / 2, dep / 2, cwid / 2]] : [[-dep / 2 + cwid, dep / 2, -dep / 2 + cwid]];
      let i = 0;
      sidesR.forEach(([v0, v1, vd], si) => {
        const n = Math.max(1, Math.round(len / 15)), seg = len / n;
        for (let s = 0; s < n; s++) {
          const u = -len / 2 + (s + 0.5) * seg;
          const r = generic(b, l, i++, { center: toWorld(F, u, (v0 + v1) / 2), size: [seg, v1 - v0], yaw, y: f.y, height: f.height - 0.6 }, { _group: 's' + si });
          Object.assign(r._slot, { F, u0: u - seg / 2, u1: u + seg / 2, v0, v1, vd, corr: corr.id });
          const p = toWorld(F, u, vd); door(corr.id, r.id, [p[0], f.y, p[1]]);
        }
      });
    }
    // attic in the roof void of larger ranges
    if (b.roof.form === 'gable' && b.roof.height >= 10 && b.tier === 'primary') {
      const l = b.floors[b.floors.length - 1].level + 1;
      const at = room(`${b.id}.attic`, `${b.name} Attic`, { kind: 'attic', building: b.id, floor: l, y: b.topY, center: [...b.center], size: [len * 0.8, dep * 0.55], yaw, height: b.roof.height * 0.5, tags: ['attic', 'roof_void'] });
      const below = hubs[`${b.id}:${l - 1}`]?.[0];
      if (below) { const p = toWorld(F, len * 0.3, 0); stair(below.id, at.id, [below.center[0] + (p[0] - b.center[0]), below.y, below.center[1] + (p[1] - b.center[1])], [p[0], at.y, p[1]], { kind: 'wooden', width: 1.4 }); }
    }
  }

  // ================================================================ assign named rooms
  const dropDoorsTo = (id) => { for (let i = doors.length - 1; i >= 0; i--) if (doors[i].a === id || doors[i].b === id) { const d = doors[i]; for (const k of [d.a, d.b]) { const r = roomById[k]; if (r) { r.doors = r.doors.filter((x) => x !== d.id); r.connections = r.connections.filter((x) => x !== id); } } doors.splice(i, 1); } };
  const retarget = (oldId, newId) => { for (const d of doors) { if (d.a === oldId) d.a = newId; if (d.b === oldId) d.b = newId; } for (const r of rooms) r.connections = r.connections.map((c) => (c === oldId ? newId : c)); };
  const solidB = castle.buildings.filter((b) => b.tier !== 'minor');
  const exposed = (r) => {
    const b = byId[r.building], y = r.y + 3;
    for (const [ux, uz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const p = toWorld(r, ux * (r.size[0] / 2 + b.wall + 3), uz * (r.size[1] / 2 + b.wall + 3));
      if (shapeSDF(b, p[0], p[1]) < 0) continue;
      if (!solidB.some((o) => o !== b && y > o.foundationY && y < o.topY && shapeSDF(o, p[0], p[1]) < 1)) return true;
    }
    return false;
  };
  for (const [id, name, kind, bid, l, o = {}] of NAMED) {
    let cand = slots.filter((s) => s._slot && s._slot.b === bid && s._slot.l === l && roomById[s.id] === s && !s.named);
    if (!cand.length) { console.warn('no slot for', id); continue; }
    const span = o.span || 1;
    const groupOf = (s) => cand.filter((c) => c._slot.group === s._slot.group);
    let pool = cand.filter((s) => groupOf(s).length >= span); if (!pool.length) pool = cand;
    const ref = o.at || byId[bid].center;
    const score = (p) => Math.hypot(p.center[0] - ref[0], p.center[1] - ref[1]) + (o.tags?.includes('windowless') || exposed(p) ? 0 : 60);
    pool.sort((p, q) => score(p) - score(q));
    let pick = pool[0];
    const props = { name, kind, canon: o.canon || 'invented', tags: o.tags || [], ...(o.subject ? { subject: o.subject } : {}) };
    const grp = groupOf(pick).sort((p, q) => p._slot.i - q._slot.i);
    if (span > 1 && grp.length > 1) {
      let k = grp.indexOf(pick); k = Math.min(k, Math.max(0, grp.length - span));
      const set = grp.slice(k, k + span);
      for (const s of set.slice(1)) { dropDoorsTo(s.id); removeRoom(s); }
      let geoN;
      const S0 = set[0]._slot, S1 = set[set.length - 1]._slot;
      if (S0.F) geoN = { center: toWorld(S0.F, (S0.u0 + S1.u1) / 2, (S0.v0 + S0.v1) / 2), size: [S1.u1 - S0.u0, S0.v1 - S0.v0] };
      else { const x0 = Math.min(...set.map((s) => s.bounds.min[0])), x1 = Math.max(...set.map((s) => s.bounds.max[0])), z0 = Math.min(...set.map((s) => s.bounds.min[2])), z1 = Math.max(...set.map((s) => s.bounds.max[2])); geoN = box(x0, z0, x1, z1); }
      pick = reshape(set[0], geoN); pick._slot = S0;
    }
    const old = pick.id; rename(pick, id, props); retarget(old, id);
  }

  // ================================================================ fixed connections of the core
  door('entrance_hall', 'ext:front_steps', [0, G, -90], { id: 'front_doors', kind: 'great_door', width: 6, height: 9, normal: [0, -1], exterior: true });
  door('entrance_hall', 'great_hall', [-16, G, -78], { id: 'great_hall_doors', kind: 'double', width: 5, height: 7, normal: [-1, 0] });
  door('great_hall', 'high_table_chamber', [-33, G, -6], { kind: 'door', normal: [0, 1] });
  door('high_table_chamber', 'ext:west_court', [-42, G, 2], { id: 'hall_back_door', kind: 'door', normal: [-1, 0], exterior: true });
  stair('entrance_hall', 'keep.1.vestibule', [0, G, -68], [0, levelY(1), -54], { key: 'marble_stair', name: 'Marble Staircase', kind: 'marble', width: 8, hero: true });
  door('entrance_hall', 'keep.G.vestibule', [9, G, -54], { kind: 'arch', width: 4, height: 5, normal: [0, 1] });

  // ================================================================ basement: kitchens & Hufflepuff
  const B1 = levelY(-1), D1 = levelY(-2), D2 = levelY(-3), L1 = levelY(-4);
  const U = (id, name, kind, floor, g, o = {}) => room(id, name, { kind, building: 'undercroft', floor, height: 4.5, underground: true, named: true, ...g, ...o });
  const seg = (a, b, w) => ({ center: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], size: [Math.hypot(b[0] - a[0], b[1] - a[1]), w], yaw: yawAlongX(b[0] - a[0], b[1] - a[1]) });

  // Facing the marble stair (looking south), the kitchen door is on the right (west) and the dungeon door on the left (east).
  U('kitchen_stair_foot', 'Foot of the Kitchen Stair', 'landing', -1, box(-12, -50, -4, -42), { height: 5 });
  stair('entrance_hall', 'kitchen_stair_foot', [-9, G, -57], [-8, B1, -46], { key: 'kitchen_stair', name: 'Stairs down to the Kitchens', kind: 'stone', width: 3 });
  U('kitchen_corridor', 'Kitchen Corridor', 'corridor', -1, box(-12, -42, -6, 12), { height: 5.5, canon: 'canon', tags: ['food_paintings', 'bright', 'torches'] });
  door('kitchen_stair_foot', 'kitchen_corridor', [-9, B1, -42], { kind: 'arch', width: 5, height: 4.5 });
  U('kitchen_lobby', 'Kitchen Lobby', 'corridor', -1, box(-18, -30, -12, -24), { height: 5 });
  door('kitchen_corridor', 'kitchen_lobby', [-12, B1, -27], { kind: 'open', width: 5 });
  door('kitchen_lobby', 'kitchens', [-18, B1, -27], { id: 'kitchen_door', kind: 'painting', normal: [-1, 0], width: 2.5, height: 3, secret: 'tickle_pear' });
  U('cellars', 'Castle Cellars', 'cellar', -1, box(-6, -40, 20, -14), { height: 6, tags: ['barrels', 'vaulted'] });
  door('kitchen_corridor', 'cellars', [-6, B1, -20], { kind: 'heavy' });
  U('barrel_recess', 'Barrel Recess', 'corridor', -1, box(-18, 4, -12, 10), { height: 4.5, canon: 'inferred' });
  door('kitchen_corridor', 'barrel_recess', [-12, B1, 7], { kind: 'open', width: 5 });

  const sett = byId.badger_sett, HY = sett.baseY;
  const huff = room('hufflepuff_common', 'Hufflepuff Common Room', { kind: 'common', house: 'hufflepuff', building: 'badger_sett', floor: -1, center: [...sett.center], radius: sett.radius - sett.wall, y: HY, height: 4.5,
    canon: 'inferred', named: true, underground: true, capacity: 80, tags: ['hero', 'common_room', 'round_windows', 'plants', 'daylight', 'fireplace'] });
  // earthy passage from the recess, bending under the cloister to the sett; dorm burrows branch off it
  const hp0 = [-18, 7], hp1 = [-52, 16], hp2 = [-60, 41.6];
  U('hufflepuff_passage', 'Earthy Passage', 'corridor', -1, seg(hp0, hp1, 3.6), { height: 3.4, canon: 'inferred' });
  U('hufflepuff_burrow', 'Burrow Passage', 'corridor', -1, seg(hp1, hp2, 3.6), { y: HY, height: 3.4, canon: 'inferred' });
  door('barrel_recess', 'hufflepuff_passage', [-18, B1, 7], { id: 'hufflepuff_barrels', kind: 'barrels', secret: 'barrel_rhythm', width: 1.8, height: 1.8, normal: [-1, 0] });
  door('hufflepuff_passage', 'hufflepuff_burrow', [hp1[0], B1, hp1[1]], { kind: 'open', width: 3.4 });
  door('hufflepuff_burrow', huff.id, [hp2[0], HY, hp2[1]], { kind: 'round', width: 2.2, height: 2.4 });
  {
    const spots = [['hufflepuff_passage', -24, 16.5], ['hufflepuff_passage', -35, 19.5], ['hufflepuff_passage', -45, 25], ['hufflepuff_passage', -24, 0.5], ['hufflepuff_passage', -36, 3.5], ['hufflepuff_burrow', -64, 22], ['hufflepuff_burrow', -67, 33]];
    spots.forEach(([cid, x, z], i) => {
      const c = roomById[cid], l = toLocal(c, x, z), u = Math.max(-c.size[0] / 2 + 1, Math.min(c.size[0] / 2 - 1, l[0]));
      const dp = toWorld(c, u, Math.sign(l[1]) * 1.8);
      const r = U(`hufflepuff_dorm_${i + 1}`, `Hufflepuff Dormitory (Year ${i + 1})`, 'dorm', -1, { center: [x, z], radius: 5 }, { y: c.y, height: 3.6, house: 'hufflepuff', year: i + 1, capacity: 36 });
      door(cid, r.id, [dp[0], c.y, dp[1]], { kind: 'round', width: 1.6, height: 2.1 });
    });
  }

  // ================================================================ dungeons
  const K = (id, name, kind, g, o = {}) => U(id, name, kind, -2, g, { building: 'keep', height: 5, canon: 'canon', tags: ['dungeon'], ...o });
  const dN = K('dungeon_stair_foot', 'Dungeon Stair Foot', 'corridor', box(8, -48, 13, -24), { height: 4.5, tags: ['cold', 'torches'] });
  stair('entrance_hall', dN.id, [12, G, -57], [10.5, D1, -46], { key: 'dungeon_stair', name: 'Stairs down to the Dungeons', kind: 'spiral', width: 2.2 });
  const dcorr = K('dungeon_corridor', 'Dungeon Passage', 'corridor', box(-10, -24, 54, -19), { height: 4.5, tags: ['cold', 'torches', 'maze'] });
  const dcorr2 = K('dungeon_corridor_s', 'South Dungeon Passage', 'corridor', box(24, -19, 29, 14), { height: 4.5, canon: 'inferred', tags: ['cold', 'torches'] });
  door(dN.id, dcorr.id, [10.5, D1, -24], { kind: 'arch', width: 4 });
  door(dcorr.id, dcorr2.id, [26.5, D1, -19], { kind: 'arch', width: 4 });
  hub('keep', -2, dcorr); hub('keep', -2, dcorr2);
  const dg = (id, name, kind, b, dc, dp, extra = {}) => { const r = K(id, name, kind, b, extra); door(dc.id, id, dp, { kind: 'heavy' }); return r; };
  dg('potions_classroom', 'Potions Classroom', 'classroom', box(-12, -48, 8, -24), dcorr, [0, D1, -24], { subject: 'potions', tags: ['cauldrons', 'dungeon', 'hero_minor'], capacity: 40, height: 6 });
  dg('potions_office', "Potions Master's Office", 'office', box(13, -38, 25, -24), dcorr, [19, D1, -24], { tags: ['dungeon', 'fireplace'] });
  dg('potions_store', 'Private Ingredient Store', 'store', box(13, -48, 25, -38), roomById.potions_office, [19, D1, -38], { tags: ['dungeon', 'locked'] });
  dg('dungeon_hall', 'The Roomy Dungeon', 'hall', box(25, -48, 54, -24), dcorr, [40, D1, -24], { tags: ['dungeon', 'ghosts'], height: 7.5 });
  dg('dungeon_classroom_1', 'Dungeon Five', 'classroom', box(-10, -19, 8, -3), dcorr, [0, D1, -19], { subject: 'potions' });
  dg('dungeon_classroom_2', 'Underground Classroom', 'classroom', box(8, -19, 24, -3), dcorr, [16, D1, -19], { subject: 'general', canon: 'inferred' });
  dg('dungeon_2', 'Dungeon Two', 'cellar', box(29, -19, 42, -3), dcorr, [35, D1, -19], { canon: 'inferred' });
  dg('dungeon_3', 'Dungeon Three', 'classroom', box(42, -19, 55, -3), dcorr, [48, D1, -19], { canon: 'inferred', subject: 'general' });
  dg('dungeon_4', 'Dungeon Four', 'cellar', box(29, -3, 50, 13), dcorr2, [29, D1, 5], { canon: 'inferred' });
  dg('undercroft_vault', 'Founders\' Vault', 'cellar', box(0, -3, 24, 13), dcorr2, [24, D1, 5], { canon: 'invented', height: 7 });

  // long descent through the rock to the lake
  U('deep_stair_foot', 'Landing of the Long Descent', 'landing', -3, { center: [34, 28], radius: 6 }, { height: 6, tags: ['cold', 'damp'] });
  stair(dcorr2.id, 'deep_stair_foot', [26.5, D1, 13], [34, D2, 28], { key: 'deep_stair', name: 'The Long Descent', kind: 'spiral', width: 2.6 });
  U('slytherin_threshold', 'Bare Damp Wall', 'corridor', -4, box(36, 44, 42, 60), { height: 4.2, canon: 'canon', tags: ['damp'] });
  stair('deep_stair_foot', 'slytherin_threshold', [34, D2, 28], [39, L1, 45], { key: 'sunken_stair', name: 'The Sunken Stair', kind: 'spiral', width: 2.6 });
  const V = (id, name, kind, g, o = {}) => U(id, name, kind, -4, g, { building: 'slytherin_vault', ...o });
  const sly = V('slytherin_common', 'Slytherin Common Room', 'common', box(22, 60, 56, 76), { house: 'slytherin', height: 5.5, canon: 'canon', capacity: 100, tags: ['hero', 'common_room', 'underwater_windows', 'fireplace', 'vaulted'] });
  door('slytherin_threshold', sly.id, [39, L1, 60], { id: 'slytherin_door', kind: 'hidden_wall', secret: 'password', normal: [0, 1], width: 2.4, height: 3 });
  V('slytherin_passage_w', 'West Dormitory Passage', 'corridor', box(-6, 60, 22, 64), { height: 3.8 });
  V('slytherin_passage_e', 'East Dormitory Passage', 'corridor', box(56, 60, 82, 64), { height: 3.8 });
  door(sly.id, 'slytherin_passage_w', [22, L1, 62], { kind: 'arch' }); door(sly.id, 'slytherin_passage_e', [56, L1, 62], { kind: 'arch' });
  for (let i = 0; i < 7; i++) {
    const west = i < 4, w = west ? 7 : 26 / 3, x0 = west ? -6 + i * 7 : 56 + (i - 4) * w;
    const r = V(`slytherin_dorm_${i + 1}`, `Slytherin Dormitory (Year ${i + 1})`, 'dorm', box(x0, 64, x0 + w, 76), { house: 'slytherin', year: i + 1, height: 4.2, capacity: 36, tags: ['underwater_windows'] });
    door(west ? 'slytherin_passage_w' : 'slytherin_passage_e', r.id, [x0 + w / 2, L1, 64]);
  }
  U('chamber_of_secrets', 'Chamber of Secrets', 'secret', -5, box(-60, -150, -36, -40), { height: 20, canon: 'canon', tags: ['secret', 'deep', 'optional'] });

  // ================================================================ automatic links between neighbouring buildings
  const linked = new Set();
  const pairKey = (a, b) => (a < b ? a + '|' + b : b + '|' + a);
  const closest = (r, x, z) => { // closest point inside room r to (x,z)
    if (r.shape === 'round') { const dx = x - r.center[0], dz = z - r.center[1], d = Math.hypot(dx, dz) || 1, k = Math.min(d, r.radius - 0.5) / d; return [r.center[0] + dx * k, r.center[1] + dz * k]; }
    const l = toLocal(r, x, z), hx = Math.max(0, r.size[0] / 2 - 0.8), hz = Math.max(0, r.size[1] / 2 - 0.8);
    return toWorld(r, Math.max(-hx, Math.min(hx, l[0])), Math.max(-hz, Math.min(hz, l[1])));
  };
  const gap = (A, B) => { let p = A.center, q = B.center; for (let i = 0; i < 4; i++) { q = closest(B, p[0], p[1]); p = closest(A, q[0], q[1]); } return { d: Math.hypot(p[0] - q[0], p[1] - q[1]), p, q }; };
  const hubsOf = (bid, l) => (hubs[`${bid}:${l}`] || []).filter((r) => !r.virtual);
  // restricted tower access: house/headmaster private floors are not through-routes
  const isPrivate = (r) => ['common', 'dorm'].includes(r.kind) || r.id === 'headmaster_office';
  const linkable = castle.buildings.filter((b) => b.enterable && !['great_hall', 'stair_tower', 'hall_chamber'].includes(b.id));
  // Entrance block upper floors and ground hall as hub
  hub('entrance_block', 0, EH);
  const bridgePairs = new Set(geo.bridges.filter((b) => b.connects).map((b) => pairKey(...b.connects)));
  const noAuto = new Set([pairKey('entrance_block', 'keep') + 0, pairKey('entrance_block', 'keep') + 1]);

  for (let i = 0; i < linkable.length; i++) for (let j = i + 1; j < linkable.length; j++) {
    const A = linkable[i], B = linkable[j];
    if (bridgePairs.has(pairKey(A.id, B.id))) continue;
    const reach = Math.hypot(...A.size) / 2 + Math.hypot(...B.size) / 2 + 6;
    if (Math.hypot(A.center[0] - B.center[0], A.center[1] - B.center[1]) > reach) continue;
    for (const f of A.floors) {
      const l = f.level; if (noAuto.has(pairKey(A.id, B.id) + l)) continue;
      let best = null;
      for (const ra of hubsOf(A.id, l)) for (const rb of hubsOf(B.id, l)) {
        if (Math.abs(ra.y - rb.y) > 0.5) continue;
        const g = gap(ra, rb); if (!best || g.d < best.d) best = { ...g, ra, rb };
      }
      if (!best) continue;
      const tol = A.wall + B.wall + 5;
      const limit = tol + (A.kind === 'range' && B.kind === 'range' ? 12 : 9);
      if (best.d > limit) continue;
      const pos = [(best.p[0] + best.q[0]) / 2, best.ra.y, (best.p[1] + best.q[1]) / 2];
      const priv = isPrivate(best.ra) || isPrivate(best.rb);
      const o = { kind: best.d > 8 ? 'passage' : 'arch', width: 3, height: 3.8, auto: true };
      if (best.d > 8) o.via = [[best.p[0], best.ra.y, best.p[1]], [best.q[0], best.ra.y, best.q[1]]];
      if (priv) {
        const pr = isPrivate(best.ra) ? best.ra : best.rb;
        if (pr.id === 'gryffindor_common' && !linked.has('gc') && (A.id === 'keep' || B.id === 'keep')) { Object.assign(o, { id: 'gryffindor_portrait', kind: 'portrait', secret: 'password', width: 1.6, height: 1.8 }); linked.add('gc'); }
        else continue;
      }
      if ((best.ra.id === 'library' || best.rb.id === 'library')) Object.assign(o, { kind: 'double', width: 3.5, height: 5 });
      door(best.ra.id, best.rb.id, pos, o);
      links.push({ a: A.id, b: B.id, level: l });
    }
  }

  // bridges
  for (const br of geo.bridges) {
    if (!br.connects) continue;
    for (const l of [br.level, ...(br.alsoLevels || [])]) {
      const ra = hubsOf(br.connects[0], l), rb = hubsOf(br.connects[1], l);
      if (!ra.length || !rb.length) { console.warn('bridge hub missing', br.id, l); continue; }
      let best = null; for (const a of ra) for (const b of rb) { const g = gap(a, b); if (!best || g.d < best.d) best = { ...g, a, b }; }
      const y = levelY(l);
      door(best.a.id, best.b.id, [(br.from[0] + br.to[0]) / 2, y, (br.from[2] + br.to[2]) / 2], { kind: 'bridge', bridge: br.id, width: br.width, via: [[br.from[0], y, br.from[2]], [br.to[0], y, br.to[2]]] });
    }
  }

  // ================================================================ vertical circulation
  // Grand stair: one principal flight per storey, plus alternates added in the 142 allocation.
  for (let l = 0; l < 16; l++) {
    const a = `stair_well.${levelName(l)}`, b = `stair_well.${levelName(l + 1)}`;
    const c = [[-1, -1], [1, -1], [1, 1], [-1, 1]], h = WS / 2 - 2;
    const p = c[l % 4], q = c[(l + 1) % 4];
    const moving = l >= 1 && l <= 9 && l % 1 === 0 && [1, 2, 3, 4, 5, 6, 8].includes(l);
    stair(a, b, [WC[0] + p[0] * h, levelY(l), WC[1] + p[1] * h], [WC[0] + q[0] * h, levelY(l + 1), WC[1] + q[1] * h],
      { key: `grand_${l}`, name: `Grand Stair ${levelName(l)}–${l + 1}`, kind: l < 8 ? 'grand' : 'stone', width: l < 8 ? 4 : 3, moving, well: true });
  }
  // towers: spiral between consecutive hubs
  for (const b of castle.buildings) {
    if (b.kind !== 'tower' || !b.enterable || b.id === 'stair_tower') continue;
    const ls = b.floors.map((f) => f.level).filter((l) => hubsOf(b.id, l).length);
    for (let i = 0; i + 1 < ls.length; i++) {
      const A = hubsOf(b.id, ls[i])[0], B = hubsOf(b.id, ls[i + 1])[0];
      const rr = (b.radius || b.size[0] / 2) - b.wall - 1.5, ox = b.center[0] + rr * 0.7, oz = b.center[1] + rr * 0.7;
      const o = { kind: 'spiral', width: 1.6, tower: b.id };
      if (B.id === 'ravenclaw_common') Object.assign(o, { key: 'ravenclaw_stair', name: 'Ravenclaw Spiral', secret: 'riddle' });
      if (B.id === 'headmaster_office') Object.assign(o, { key: 'gargoyle_stair', name: "Headmaster's Rising Stair", kind: 'escalator', secret: 'password', width: 2.4 });
      if (A.id === 'gryffindor_common') Object.assign(o, { key: 'gryffindor_dorm_stair', name: 'Gryffindor Dormitory Stair' });
      if (b.id === 'gryffindor_tower' && B.id === 'gryffindor_common') continue; // entry only through the portrait
      if (B.id === 'divination_classroom') Object.assign(o, { kind: 'ladder', width: 1 });
      stair(A.id, B.id, [ox, A.y, oz], [ox, B.y, oz], o);
    }
  }
  // Astronomy deck
  const astro = byId.astronomy_tower;
  room('astronomy_deck', 'Astronomy Tower Summit', { kind: 'deck', building: 'astronomy_tower', floor: 27, y: astro.topY, center: [...astro.center], radius: astro.radius - 1, height: 6, outdoor: true, named: true, canon: 'canon', subject: 'astronomy', tags: ['hero', 'observation', 'open_air'] });
  stair('astronomy_classroom', 'astronomy_deck', [astro.center[0] + 6, levelY(26), astro.center[1] + 5], [astro.center[0] + 6, astro.topY, astro.center[1] + 5], { key: 'astronomy_stair', name: 'Stair to the Summit', kind: 'spiral', width: 1.5 });

  // ranges: a stair at one end of each corridor per storey (candidates; trimmed/extended later)
  const rangeStairs = [];
  for (const b of enterable) {
    if (b.kind === 'tower') continue;
    for (let i = 0; i + 1 < b.floors.length; i++) {
      const A = hubsOf(b.id, b.floors[i].level)[0], B = hubsOf(b.id, b.floors[i + 1].level)[0];
      if (!A || !B || A.kind !== 'corridor' || B.kind !== 'corridor') continue;
      const len = A.size[0], u = (i % 2 ? 1 : -1) * Math.max(0, len / 2 - 8);
      const p = toWorld(A, u - 4, 0), q = toWorld(A, u + 4, 0);
      rangeStairs.push({ a: A.id, b: B.id, from: [p[0], A.y, p[1]], to: [q[0], B.y, q[1]], kind: R.pick(['stone', 'stone', 'wooden', 'narrow']), width: 2.4, range: b.id, prio: (b.tier === 'primary' ? 0 : 1) + R() });
    }
  }

  return finishInterior({ castle, geo, R, rooms, roomById, doors, stairs, links, hubs, room, door, stair, rename, retarget, hubsOf, rangeStairs, gap, closest, WC, WS, box, seg, U });
}
