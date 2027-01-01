// Second half of interior generation: connectivity, the 142 staircases, secrets, courtyards and windows.
import { G, STOREY, levelY, levelName } from './constants.js';
import { toWorld, toLocal, shapeSDF, rot } from './geom.js';
import { hashString } from '../../engine/math.js';

export const STAIR_COUNT = 142;

export const COURTYARDS = [
  { id: 'courtyard', name: 'The Courtyard', center: [92, -12], radius: 20, canon: 'canon', tags: ['break', 'cloister', 'hero_minor'], main: true },
  { id: 'west_court', name: 'West Court', center: [-70, -42], radius: 14, canon: 'invented', tags: ['quiet'] },
  { id: 'herb_court', name: 'Physic Garden', center: [-124, -52], radius: 10, canon: 'invented', tags: ['garden'] },
  { id: 'lower_court', name: 'Well Court', center: [-128, -2], radius: 10, canon: 'invented', tags: ['well'] },
  { id: 'north_court', name: 'North Ward', center: [112, -100], radius: 16, canon: 'invented', tags: ['training'] },
  { id: 'lake_terrace', name: 'Lake Terrace', center: [-36, 42], radius: 7, canon: 'invented', tags: ['viewpoint'] },
  { id: 'outer_ward', name: 'Outer Ward', center: [272, 22], radius: 12, canon: 'invented', tags: [] },
];

export function finishInterior(X) {
  const { castle, geo, R, rooms, roomById, doors, stairs, hubs, room, door, stair, rename, retarget, hubsOf, rangeStairs, gap, WC, WS } = X;
  const { byId } = castle;

  // ---------- named corridors ----------
  const nameCorr = (old, id, name, tags = []) => { const r = roomById[old]; if (!r) return console.warn('missing', old); rename(r, id, { name, tags: [...r.tags, ...tags], canon: 'canon' }); retarget(old, id); for (const s of [...stairs, ...rangeStairs]) { if (s.a === old) s.a = id; if (s.b === old) s.b = id; } return r; };
  nameCorr('charms_range.3.corr', 'charms_corridor', 'Charms Corridor');
  nameCorr('keep.3.corr_w', 'forbidden_corridor', 'Forbidden Third-Floor Corridor', ['forbidden']);
  nameCorr('east_range.5.corr', 'east_wing_corridor', 'Fifth-Floor East Wing Corridor');
  nameCorr(doors.find((d) => d.id === 'gryffindor_portrait')?.a || 'keep.7.corr_e', 'fat_lady_corridor', 'Seventh-Floor Corridor to Gryffindor');
  const ror = nameCorr('keep.7.corr_s', 'ror_corridor', 'Corridor of the Room of Requirement', ['room_of_requirement', 'tapestry']);

  // ---------- courtyards & side doors ----------
  const courtyards = COURTYARDS.map((c) => ({ ...c, y: G - 0.6 }));
  for (const c of courtyards) {
    // connect to the nearest ground-floor hubs of up to 3 distinct buildings
    const probe = { shape: 'round', center: c.center, radius: 1, size: [2, 2] };
    const cands = [];
    for (const k in hubs) { if (!k.endsWith(':0')) continue; for (const r of hubs[k]) { if (r.virtual || r.floor !== 0 || ['common', 'dorm'].includes(r.kind)) continue; const g = gap(r, probe); cands.push({ r, ...g }); } }
    cands.sort((a, b) => a.d - b.d);
    const used = new Set(); c.doors = [];
    for (const k of cands) {
      if (used.has(k.r.building) || k.d > 40 || used.size >= 3) continue;
      used.add(k.r.building);
      const b = byId[k.r.building];
      // push the door point out to the facade
      let p = k.p; const dx = c.center[0] - p[0], dz = c.center[1] - p[1], l = Math.hypot(dx, dz) || 1;
      for (let s = 0; s < 30 && shapeSDF(b, p[0], p[1]) < 0; s++) p = [p[0] + dx / l, p[1] + dz / l];
      const d = door(k.r.id, 'ext:' + c.id, [p[0], G, p[1]], { kind: 'side_door', exterior: true, normal: [dx / l, dz / l], width: 2.6, height: 3.6 });
      c.doors.push(d.id);
    }
  }

  // ---------- connectivity ----------
  const adj = () => { const m = new Map(); const add = (a, b) => { if (!m.has(a)) m.set(a, []); if (!m.has(b)) m.set(b, []); m.get(a).push(b); m.get(b).push(a); }; for (const d of doors) add(d.a, d.b); for (const s of stairs) add(s.a, s.b); for (const c of courtyards) add('ext:front_steps', 'ext:' + c.id); return m; };
  const reach = () => { const m = adj(), seen = new Set(['entrance_hall']), q = ['entrance_hall']; while (q.length) for (const n of m.get(q.pop()) || []) if (!seen.has(n)) { seen.add(n); q.push(n); } return seen; };

  // ---------- allocate exactly 142 staircases ----------
  // Group tower spiral runs into single multi-stop staircases.
  const fixed = stairs.filter((s) => !s.tower || s.key);
  const runs = new Map();
  for (const s of stairs) if (s.tower && !s.key) { if (!runs.has(s.tower)) runs.set(s.tower, []); runs.get(s.tower).push(s); }
  // split runs where discontinuous
  const groups = fixed.map((s) => [s]);
  for (const list of runs.values()) { let cur = [list[0]]; for (let i = 1; i < list.length; i++) { if (list[i].a === cur[cur.length - 1].b) cur.push(list[i]); else { groups.push(cur); cur = [list[i]]; } } groups.push(cur); }

  // Alternate flights in the great well (these make rerouting possible when stairs move)
  const extra = [];
  const h = WS / 2 - 2, c4 = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  const wp = (k, l, inset = 0) => [WC[0] + c4[k % 4][0] * (h - inset), levelY(l), WC[1] + c4[k % 4][1] * (h - inset)];
  const L = (l) => `stair_well.${levelName(l)}`;
  for (let l = 0; l < 12; l++) extra.push({ a: L(l), b: L(l + 1), from: wp(l + 2, l), to: wp(l + 3, l + 1), kind: l < 7 ? 'grand' : 'stone', width: 3, well: true, key: `grand_alt_${l}`, name: `Counter Stair ${levelName(l)}–${l + 1}` });
  for (let l = 1; l < 9; l += 1) if (l !== 4) extra.push({ a: L(l), b: L(l + 2), from: wp(l + 1, l, 3), to: wp(l + 3, l + 2, 3), kind: 'sweeping', width: 3.2, well: true, moving: l % 3 === 0, key: `sweep_${l}`, name: `Sweeping Stair ${l}–${l + 2}` });
  // hidden & trick stairs
  const hidden = [
    { a: 'keep.4.corr_e', b: 'keep.2.corr_e', key: 'trick_stair', name: 'Tapestry Shortcut with the Trick Step', kind: 'narrow', hidden: true, trick: 'vanishing_step', width: 1.4 },
    { a: 'keep.5.corr_w', b: 'keep.3.corr_n', key: 'friday_stair', name: 'The Friday Stair', kind: 'stone', width: 2.4, conditional: { notWeekday: 4 }, alt: 'keep.6.corr_w' },
    { a: 'cross_range.2.corr', b: 'cross_range.4.corr', key: 'swivel_stair', name: 'Swivelling Staircase', kind: 'swivel', moving: true, width: 2.6, alt: 'cross_range.3.corr' },
    { a: 'keep.G.corr_s', b: 'dungeon_corridor_s', key: 'cellar_secret', name: 'Hidden Cellar Stair', kind: 'narrow', hidden: true, width: 1.3 },
    { a: 'library', b: 'keep.6.corr_s', key: 'bookcase_stair', name: 'Stair behind the Bookcase', kind: 'wooden', hidden: true, width: 1.3 },
    { a: 'kitchens', b: 'high_table_chamber', key: 'servants_stair', name: "Servants' Stair", kind: 'narrow', hidden: true, width: 1.3 },
    { a: 'east_range.1.corr', b: 'east_range.3.corr', key: 'panel_stair_e', name: 'Sliding Panel Stair', kind: 'wooden', hidden: true, width: 1.3 },
    { a: 'north_range.4.corr', b: 'north_range.6.corr', key: 'panel_stair_n', name: 'North Wall Stair', kind: 'narrow', hidden: true, width: 1.3 },
    { a: 'charms_range.5.corr', b: 'charms_range.7.corr', key: 'moon_stair', name: 'Moonlit Stair', kind: 'spiral', hidden: true, width: 1.4, conditional: { nightOnly: true } },
    { a: 'hospital_range.G.corr', b: 'hospital_range.2.corr', key: 'rickety_stair', name: 'Rickety Stair', kind: 'wooden', width: 1.5, trick: 'vanishing_step' },
  ].filter((s) => roomById[s.a] && roomById[s.b]).map((s) => { const A = roomById[s.a], B = roomById[s.b]; const g = gap(A, B); return { ...s, from: [g.p[0], A.y, g.p[1]], to: [g.q[0], B.y, g.q[1]] }; });

  const commit = (s) => { const { a, b, from, to, prio, ...o } = s; return stair(a, b, from, to, o); };
  for (const s of [...extra, ...hidden]) groups.push([commit(s)]);

  // Range stairs: first those needed for connectivity, then by priority.
  rangeStairs.sort((a, b) => a.prio - b.prio);
  let seen = reach();
  const pending = rangeStairs.slice();
  for (let progress = true; progress && groups.length < STAIR_COUNT;) {
    progress = false;
    for (let i = 0; i < pending.length && groups.length < STAIR_COUNT; i++) {
      const s = pending[i];
      if (seen.has(s.a) !== seen.has(s.b)) { groups.push([commit(s)]); pending.splice(i--, 1); seen = reach(); progress = true; }
    }
  }
  // Repair any remaining islands with a passage to the nearest reachable hub on the same level.
  const isHub = (r) => ['corridor', 'landing', 'tower_room', 'hall', 'library'].includes(r.kind) && !r.virtual;
  for (let guard = 0; guard < 200; guard++) {
    const lost = rooms.find((r) => !seen.has(r.id) && isHub(r) && !r.tags.includes('optional'));
    if (!lost) break;
    let best = null;
    for (const r of rooms) { if (!seen.has(r.id) || !isHub(r) || Math.abs(r.y - lost.y) > 0.5) continue; const g = gap(lost, r); if (!best || g.d < best.d) best = { ...g, r }; }
    if (best && best.d < 45) door(lost.id, best.r.id, [(best.p[0] + best.q[0]) / 2, lost.y, (best.p[1] + best.q[1]) / 2], { kind: 'passage', width: 2.6, auto: true, via: [[best.p[0], lost.y, best.p[1]], [best.q[0], lost.y, best.q[1]]] });
    else {
      // fall back to a stair from the closest reachable hub on another level
      let bb = null; for (const r of rooms) { if (!seen.has(r.id) || !isHub(r)) continue; const d = Math.hypot(r.center[0] - lost.center[0], r.center[1] - lost.center[1]) + Math.abs(r.y - lost.y) * 2; if (!bb || d < bb.d) bb = { d, r }; }
      groups.push([commit({ a: bb.r.id, b: lost.id, from: [...bb.r.centerFloor], to: [...lost.centerFloor], kind: 'narrow', width: 1.6 })]);
    }
    seen = reach();
  }
  // spread remaining range stairs round-robin across buildings
  const byRange = new Map(); for (const s of pending) { if (!byRange.has(s.range)) byRange.set(s.range, []); byRange.get(s.range).push(s); }
  while (groups.length < STAIR_COUNT && [...byRange.values()].some((l) => l.length)) for (const l of byRange.values()) if (l.length && groups.length < STAIR_COUNT) groups.push([commit(l.shift())]);
  // If over budget, merge consecutive flights of the same range/well; if under, split multi-stop runs.
  while (groups.length > STAIR_COUNT) {
    let merged = false;
    for (let i = groups.length - 1; i > 0 && !merged; i--) for (let j = i - 1; j >= 0; j--) {
      const A = groups[j], B = groups[i], la = A[A.length - 1], fb = B[0];
      if (!la.key && !fb.key && !la.hidden && !fb.hidden && (la.b === fb.a) && la.range === fb.range) { A.push(...B); groups.splice(i, 1); merged = true; break; }
    }
    if (!merged) { const i = groups.findLastIndex((g) => g[0].key?.startsWith('grand_alt')); const g = groups.splice(i, 1)[0]; for (const s of g) stairs.splice(stairs.indexOf(s), 1); }
  }
  while (groups.length < STAIR_COUNT) {
    const i = groups.reduce((bi, g, k) => (g.length > groups[bi].length ? k : bi), 0);
    if (groups[i].length < 2) break;
    const g = groups[i], m = g.length >> 1; groups.splice(i, 1, g.slice(0, m), g.slice(m));
  }

  const staircases = groups.map((g, i) => {
    const id = `stair_${String(i + 1).padStart(3, '0')}`, f = g[0], last = g[g.length - 1];
    for (const s of g) { s.id = id; const A = roomById[s.a], B = roomById[s.b]; if (!A.connections.includes(s.b)) A.connections.push(s.b); if (!B.connections.includes(s.a)) B.connections.push(s.a); }
    const A = roomById[f.a], B = roomById[last.b];
    const bname = byId[f.tower || f.range || A.building]?.name || A.name;
    return {
      id, index: i + 1, key: f.key || null, name: f.name || `${bname} ${f.kind === 'spiral' ? 'Spiral' : 'Stair'} ${A.floorName}–${B.floorName}`,
      kind: f.kind, width: f.width, building: f.well ? 'stair_tower' : f.tower || f.range || A.building,
      from: f.from, to: last.to, a: f.a, b: last.b, floors: [A.floor, B.floor],
      stops: [f.a, ...g.map((s) => s.b)],
      flights: g.map((s) => ({ a: s.a, b: s.b, from: s.from, to: s.to, via: s.via || [] })),
      moving: !!f.moving, hidden: !!f.hidden, trick: f.trick || null, secret: f.secret || null, conditional: f.conditional || null,
      alternates: f.alt && roomById[f.alt] ? [f.alt] : f.moving && f.well ? [L(Math.min(16, B.floor + 1))].filter((x) => x !== f.b) : [],
      inWell: !!f.well, hero: !!f.hero,
    };
  });

  // ---------- secret passages ----------
  const passages = [
    { id: 'passage_honeydukes', name: "One-Eyed Witch Passage", from: 'charms_corridor', to: 'ext:honeydukes', secret: 'dissendium', canon: 'canon' },
    { id: 'passage_willow', name: 'Whomping Willow Tunnel', from: 'ext:whomping_willow', to: 'ext:shrieking_shack', secret: 'press_knot', canon: 'canon' },
    { id: 'passage_mirror', name: 'Caved-in Mirror Passage', from: 'keep.4.corr_w', to: 'ext:hogsmeade', blocked: true, canon: 'canon' },
    { id: 'passage_gregory', name: 'Passage behind Gregory the Smarmy', from: 'east_wing_corridor', to: 'ext:north_court', canon: 'inferred' },
    { id: 'passage_fifth', name: 'Unnamed Passage (Ground)', from: 'keep.G.corr_e', to: 'ext:front_lawn', canon: 'invented', knownToCaretaker: true },
    { id: 'passage_sixth', name: 'Unnamed Passage (First)', from: 'north_range.1.corr', to: 'ext:front_lawn', canon: 'invented', knownToCaretaker: true },
    { id: 'passage_seventh', name: 'Unnamed Passage (Sixth)', from: 'east_north_range.6.corr', to: 'ext:lake_terrace', canon: 'invented', knownToCaretaker: true },
    { id: 'passage_hogshead', name: "Tunnel to the Hog's Head", from: 'ror_corridor', to: 'ext:hogs_head', secret: 'room_of_requirement', canon: 'canon' },
    { id: 'passage_chamber', name: 'Pipe to the Chamber', from: 'myrtle_bathroom', to: 'chamber_of_secrets', secret: 'parseltongue', canon: 'canon' },
  ].filter((p) => (roomById[p.from] || p.from.startsWith('ext:')) && (roomById[p.to] || p.to.startsWith('ext:')));

  // ---------- Room of Requirement ----------
  const pocket = { id: 'ror_pocket', origin: [0, 1200, -9000], size: [400, 200, 400], layer: 'portalOnly' };
  // offset from the corridor's midpoint into free vault bays, clear of the arches on both walls
  const rorDoor = { id: 'ror_door', pos: [ror.center[0] - 2.5, ror.y, ror.bounds.max[2]], normal: [0, -1], width: 3, height: 4.5 };
  // normal of the portal frame points out of the wall into the corridor (north, -Z) => yaw = PI
  const rorForms = [['secret_library', 'Secret Library', [40, 16, 60]], ['training_room', 'Hall of Practice', [50, 18, 80]], ['hidden_warehouse', 'Warehouse of Hidden Things', [160, 40, 200]], ['fireside_lounge', 'Fireside Refuge', [16, 6, 14]], ['star_chamber', 'Chamber of Stars', [60, 40, 60]]];
  rorForms.forEach(([id, name, sz], i) => {
    const o = [pocket.origin[0] + (i - 2) * 400, pocket.origin[1], pocket.origin[2]];
    room('ror_' + id, `Room of Requirement: ${name}`, { kind: 'magic', building: 'pocket', floor: 7, y: o[1], center: [o[0], o[2] - sz[2] / 2], size: [sz[0], sz[2]], height: sz[1], named: true, magical: true, form: id, tags: ['room_of_requirement', 'pocket'],
      portal: { position: [o[0], o[1], o[2]], yaw: Math.PI } });
  });
  pocket.size = [2000, 200, 400];
  const requirement = { corridor: 'ror_corridor', door: { ...rorDoor, yaw: Math.PI }, pacing: { from: [ror.center[0] - 10, ror.y, ror.center[1]], to: [ror.center[0] + 10, ror.y, ror.center[1]], passes: 3 },
    tapestry: { pos: [ror.center[0] - 7.5, ror.y + 2.1, ror.bounds.min[2]], normal: [0, 1] }, forms: rorForms.map((f) => 'ror_' + f[0]), pocket };

  // ---------- windows ----------
  const windows = buildWindows(X);

  // Windows that must be true openings (see-through both ways). Others may be faked at distance but should still line up.
  for (const w of windows) {
    const r = w.room && roomById[w.room];
    w.seeThrough = !!r && (w.hero || w.open || !!r.named || r.kind === 'corridor');
  }

  // ---------- finalize ----------
  for (const r of rooms) { delete r._slot; delete r._frame; const b = byId[r.building]; if (b) b.rooms.push(r.id); for (const ab of r.alsoBuildings || []) byId[ab]?.rooms.push(r.id); }
  return { rooms, roomById, doors, staircases, passages, windows, courtyards, requirement, links: X.links };
}

// =====================================================================================
const WIN = { // width, height, sill, spacing
  round: [1.4, 2.8, 1.4, 7.5], lancet: [1.4, 3.8, 1.1, 6.5], gothic: [2.2, 4.0, 1.0, 7.5], tudor: [2.6, 3.6, 1.1, 7], mullion: [1.8, 2.6, 1.3, 7.5],
};

function buildWindows({ castle, rooms, roomById: RB, R }) {
  const windows = [];
  const solids = castle.buildings.filter((b) => b.tier !== 'minor');
  const roomsByB = {};
  for (const r of rooms) { if (r.virtual || r.magical || r.outdoor) continue; for (const b of [r.building, ...(r.alsoBuildings || [])]) (roomsByB[b] ||= []).push(r); }
  const occupied = (x, y, z, self) => { for (const b of solids) if (b !== self && y > b.foundationY && y < b.topY + 1 && Math.abs(x - b.center[0]) < 80 && Math.abs(z - b.center[1]) < 80 && shapeSDF(b, x, z) < 0.5) return true; return false; };
  const findRoom = (b, x, y, z) => { let best = null, bd = 2.5; for (const r of roomsByB[b.id] || []) { if (y < r.y || y > r.y + r.height) continue; const d = shapeSDF(r, x, z); if (d < bd) { bd = d; best = r; } } return best; };
  let n = 0;
  const add = (b, x, y, z, nx, nz, w, h, o = {}) => {
    const r = o.room !== undefined ? o.room : findRoom(b, x - nx * (b.wall + 1), y, z - nz * (b.wall + 1));
    if (r && r.tags.includes('windowless')) return null;
    const floor = o.floor ?? Math.floor((y - G) / STOREY + 0.01);
    const win = { id: o.id || `w${String(++n).padStart(4, '0')}`, building: b.id, room: r ? r.id : null, floor, pos: [+x.toFixed(2), +y.toFixed(2), +z.toFixed(2)], normal: [+nx.toFixed(4), 0, +nz.toFixed(4)],
      width: w, height: h, depth: b.wall, sill: +(y - h / 2).toFixed(2), shape: o.shape || b.windowStyle, glass: o.glass || 'leaded',
      lightGroup: r ? r.lightGroup : `facade:${b.id}:${Math.floor(n / 6)}`, open: !!o.open, tags: o.tags || [] };
    if (o.hero) win.hero = true;
    windows.push(win); if (r) r.windows.push(win.id);
    return win;
  };
  // iterate facade sample points
  const facade = (b, spacing, margin, fn) => {
    if (b.shape === 'round') {
      const k = b.facets || Math.max(3, Math.round((2 * Math.PI * b.radius) / spacing));
      for (let i = 0; i < k; i++) { const a = ((i + (b.facets ? 1 : 0.5)) / k) * Math.PI * 2, nx = Math.cos(a), nz = Math.sin(a), rr = b.facets ? b.radius * Math.cos(Math.PI / k) : b.radius; fn(b.center[0] + nx * rr, b.center[1] + nz * rr, nx, nz, i, k, 'ring'); }
      return;
    }
    const [sx, sz] = b.size;
    for (const [side, len, cx, cz, ax, az, nx, nz] of [['n', sx, 0, -sz / 2, 1, 0, 0, -1], ['s', sx, 0, sz / 2, 1, 0, 0, 1], ['w', sz, -sx / 2, 0, 0, 1, -1, 0], ['e', sz, sx / 2, 0, 0, 1, 1, 0]]) {
      const k = Math.floor((len - margin * 2) / spacing); if (k < 1) { if (len < 5) continue; }
      const kk = Math.max(1, k);
      for (let i = 0; i < kk; i++) { const u = (i - (kk - 1) / 2) * ((len - margin * 2) / kk); const p = toWorld(b, cx + ax * u, cz + az * u), d = rot(nx, nz, b.yaw); fn(p[0], p[1], d[0], d[1], i, kk, side); }
    }
  };
  const clear = (b, x, y, z, nx, nz, w, h) => !occupied(x + nx * 2, y, z + nz * 2, b) && !occupied(x + nx * 2 - nz * w / 2, y - h / 2, z + nz * 2 + nx * w / 2, b) && !occupied(x + nx * 2 + nz * w / 2, y + h / 2, z + nz * 2 - nx * w / 2, b);

  for (const b of castle.buildings) {
    if (b.tier === 'minor') {
      if (b.radius >= 3) { const hgt = b.topY - b.baseY; for (let y = b.topY - 4; y > b.baseY + 4 && y > b.topY - Math.min(hgt, 40); y -= 9) facade(b, 9, 0, (x, z, nx, nz, i) => { if ((i + Math.round(y)) % 2 === 0 && clear(b, x, y, z, nx, nz, 1, 2)) add(b, x, y, z, nx, nz, 0.9, 2, { room: null, shape: 'lancet', tags: ['decorative'] }); }); }
      continue;
    }
    if (b.id === 'great_hall') {
      const r = RB.great_hall, [cx, cz] = b.center, hx = b.size[0] / 2, hz = b.size[1] / 2;
      for (let i = 0; i < 9; i++) {
        const z = cz - hz + 10 + i * 9;
        for (const s of [-1, 1]) {
          const x = cx + s * hx;
          if (clear(b, x, G + 14, z, s, 0, 4.5, 16)) add(b, x, G + 14, z, s, 0, 4.5, 16, { room: r, floor: 0, shape: 'gothic', glass: i % 3 === 1 ? 'stained' : 'leaded', tags: ['tall'] });
          else if (clear(b, x, G + 31, z, s, 0, 3, 7)) add(b, x, G + 31, z, s, 0, 3, 7, { room: r, floor: 0, shape: 'lancet', tags: ['clerestory'] });
          if (s < 0) add(b, x, G + 31, z, s, 0, 2.2, 5, { room: r, floor: 0, shape: 'lancet', glass: 'none', open: true, tags: ['clerestory', 'owl_entrance'] });
        }
      }
      add(b, cx, G + 3.2, cz - hz, 0, -1, 2.4, 3.6, { room: r, floor: 0, id: 'w_hall_low', tags: ['low', 'from_front_steps'] });
      add(b, cx, G + 15, cz - hz, 0, -1, 12, 18, { room: r, floor: 0, id: 'w_hall_north', shape: 'gothic', glass: 'stained', tags: ['great'] });
      add(b, cx, G + 31, cz - hz, 0, -1, 9, 9, { room: r, floor: 0, id: 'w_hall_rose', shape: 'rose', glass: 'stained' });
      add(b, cx, G + 24, cz + hz, 0, 1, 13, 22, { room: r, floor: 0, id: 'w_hall_south', shape: 'gothic', glass: 'stained', tags: ['great'] });
      continue;
    }
    if (b.id === 'slytherin_vault') {
      const z = b.center[1] + b.size[1] / 2, y0 = levelY(-4);
      for (let i = 0; i < 5; i++) add(b, 26 + i * 6.5, y0 + 2.9, z, 0, 1, 3.6, 3.8, { room: RB.slytherin_common, floor: -4, shape: 'round', glass: 'thick', tags: ['underwater'], id: `w_slytherin_${i + 1}` });
      for (let i = 1; i <= 7; i++) { const r = RB['slytherin_dorm_' + i]; add(b, r.center[0], y0 + 2.3, z, 0, 1, 2.2, 2.4, { room: r, floor: -4, shape: 'round', glass: 'thick', tags: ['underwater'] }); }
      continue;
    }
    if (b.id === 'badger_sett') {
      for (let i = 0; i < 5; i++) { const a = Math.PI * (0.2 + i * 0.15), nx = Math.cos(a), nz = Math.sin(a); add(b, b.center[0] + nx * b.radius, b.baseY + 2.6, b.center[1] + nz * b.radius, nx, nz, 1.5, 1.5, { room: RB.hufflepuff_common, floor: -1, shape: 'oculus', tags: ['daylight', 'ground_level'], id: `w_hufflepuff_${i + 1}` }); }
      continue;
    }
    if (b.id === 'stair_tower') {
      const r = RB.stair_well, hz = b.size[1] / 2;
      add(b, b.center[0], levelY(15) + 5, b.center[1] + hz, 0, 1, 7, 11, { room: r, floor: 15, id: 'w_stair_exit', shape: 'gothic', glass: 'none', open: true, hero: true, tags: ['exit_window', 'flythrough'] });
      for (let l = 9; l < 15; l += 2) facade(b, 11, 5, (x, z, nx, nz, i, k, side) => { if (side === 's' && l >= 13) return; add(b, x, levelY(l) + 5.5, z, nx, nz, 3.2, 9.5, { room: r, floor: l, shape: 'gothic', glass: (i + l) % 4 === 0 ? 'stained' : 'leaded', tags: ['tall'] }); });
      facade(b, 11, 5, (x, z, nx, nz, i, k, side) => { if (side !== 's') add(b, x, levelY(15) + 5, z, nx, nz, 3.2, 8, { room: r, floor: 15, shape: 'gothic' }); });
      continue;
    }
    const [w, h, sill, sp] = WIN[b.windowStyle] || WIN.gothic;
    const done = new Set();
    for (const f of b.floors) {
      if (f.level < 0 && b.baseY >= G - 1) continue;
      // tall special rooms get bespoke windows once
      const here = (roomsByB[b.id] || []).filter((r) => r.spansFloors && f.level >= r.spansFloors[0] && f.level <= r.spansFloors[1]);
      if (here.length && b.kind === 'tower' || (here.length && here[0].kind === 'library')) {
        const r = here[0]; if (done.has(r.id)) continue; done.add(r.id);
        const H = r.height, open = r.tags.includes('open_windows');
        const spec = r.id === 'ravenclaw_common' ? [3.4, 8.5, 1.5, 7.5, 'round'] : r.id === 'owlery' ? [1.8, 5, 3, 5, 'lancet'] : r.kind === 'library' ? [3.2, 8, 1.8, 7, 'gothic'] : r.kind === 'belfry' ? [3.5, 9, 3, 7, 'gothic'] : r.id === 'gryffindor_common' ? [1.8, 3.2, 1.1, 8, 'gothic'] : [w * 1.2, Math.min(H - 2.5, h * 1.6), 1.3, sp * 1.2, b.windowStyle];
        facade(b, spec[3], 3, (x, z, nx, nz) => {
          const y = r.y + spec[2] + spec[1] / 2;
          if (!clear(b, x, y, z, nx, nz, spec[0], spec[1])) return;
          const rr = b.kind === 'tower' ? r : findRoom(b, x - nx * (b.wall + 1), y, z - nz * (b.wall + 1)) || r;
          add(b, x, y, z, nx, nz, spec[0], spec[1], { room: rr, floor: r.floor, shape: spec[4], glass: open ? 'none' : 'leaded', open, tags: open ? [r.kind === 'owlery' ? 'owl_entrance' : 'louvre'] : [] });
        });
        continue;
      }
      const isTower = b.kind === 'tower';
      const spacing = isTower ? sp * 1.7 : b.id === 'keep' ? 9 : sp;
      const ww = b.id === 'keep' ? 2.2 : w, hh = b.id === 'keep' ? 3.8 : Math.min(h, f.height - sill - 0.8);
      facade(b, spacing, b.id === 'keep' ? 9 : 3, (x, z, nx, nz, i, k, side) => {
        if (isTower && f.level > 7 && (i + f.level) % 2) return;
        if (isTower && f.level <= 7 && (i + f.level) % 3 === 0) return;
        if (b.id === 'entrance_block' && side === 'n' && f.level < 2 && Math.abs(x) < 6) return;
        const y = f.y + sill + hh / 2;
        if (!clear(b, x, y, z, nx, nz, ww, hh)) return;
        const r = findRoom(b, x - nx * (b.wall + 1), y, z - nz * (b.wall + 1));
        if (r && r.id === 'hero_study') return;
        // rhythm: blank bays in vertical strips and occasional omissions, but every named room keeps its windows
        const bay = hashString(b.id + side + i) % 7;
        if (!isTower && !(r && r.named && !r.windows.length) && (bay === 0 || R() < 0.12 || (f.level === 0 && R() < 0.3))) return;
        const vs = isTower ? 1 : [1, 1, 0.8, 1.15, 1, 0.9, 1.1][bay] * (f.level >= 6 ? 0.85 : 1);
        add(b, x, y, z, nx, nz, +(ww * vs).toFixed(2), +(hh * Math.min(1.05, 0.6 + vs * 0.4)).toFixed(2), { room: r, floor: f.level, shape: b.id === 'keep' ? (f.level > 4 ? 'gothic' : f.level < 2 ? 'round' : 'lancet') : undefined });
      });
    }
  }
  // hero window for the blizzard shot: centred on the study's lake-facing wall
  const hs = RB.hero_study, lb = castle.byId[hs.building];
  const lz = toLocal(lb, hs.center[0], hs.center[1]);
  const side = Math.sign(lz[1]) || 1;
  const p = toWorld(lb, lz[0], side * lb.size[1] / 2), d = rot(0, side, lb.yaw);
  add(lb, p[0], hs.y + 2.7, p[1], d[0], d[1], 3.6, 4.0, { room: hs, floor: hs.floor, id: 'w_hero', shape: 'gothic', glass: 'clear', hero: true, tags: ['hero_window', 'flythrough'] });
  return windows;
}
