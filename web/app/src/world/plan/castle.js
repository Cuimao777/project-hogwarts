// Castle massing. +X east, +Z south, Y up, meters.
// The front doors face NORTH. Entering southward, the Great Hall lies to the right (west).
import { G, STOREY, levelY, STYLES } from './constants.js';
import { rectPoly, circlePoly, toWorld, yawAlongX, shapeSDF } from './geom.js';
import { rng, DEG } from '../../engine/math.js';

export function buildCastle() {
  const B = [];
  const byId = {};
  const add = (id, name, o) => {
    const style = o.style || 'earlyEnglish', st = STYLES[style];
    const b = { id, name, kind: 'range', tier: 'primary', enterable: true, canon: 'invented', wall: 1.5, features: [], alterations: [], ...o, style };
    b.shape = o.r ? 'round' : 'rect';
    b.yaw = o.yaw ?? (o.deg || 0) * DEG;
    if (o.r) { b.radius = o.r; b.size = [o.r * 2, o.r * 2]; }
    if (o.facets) b.facets = o.facets;
    b.era = o.era || st.era;
    b.materials = { wall: st.wall, roof: st.roof, trim: st.trim, ...(o.mat || {}) };
    Object.defineProperty(b, '_c', { value: Math.cos(b.yaw), enumerable: false });
    Object.defineProperty(b, '_s', { value: Math.sin(b.yaw), enumerable: false });
    b.footprint = b.shape === 'rect' ? rectPoly(b.center, b.size, b.yaw) : circlePoly(b.center, b.radius, b.facets || 24, b.facets ? Math.PI / b.facets : 0);
    const [l0, l1] = o.levels || [0, 3];
    b.floors = o.floorList || [];
    if (!o.floorList) for (let l = l0; l <= l1; l++) b.floors.push({ level: l, y: levelY(l), height: l >= 0 ? STOREY : 9 });
    const top = b.floors[b.floors.length - 1];
    b.baseY = o.baseY ?? (o.underground || l0 > 0 ? b.floors[0].y : G);
    b.topY = o.topY ?? top.y + top.height;
    b.minY = Math.min(b.baseY, b.floors[0].y);
    b.foundationY = o.foundationY ?? (l0 > 0 && !o.floorList ? b.baseY : b.minY - (o.skirt ?? 16));
    const minSide = Math.min(...b.size);
    const form = o.roof?.form || (b.shape === 'round' ? 'cone' : 'gable');
    const flat = form === 'battlement' || form === 'flat' || form === 'none';
    b.roof = { form, height: flat ? 0 : +(b.shape === 'round' ? b.radius * 2.8 : minSide * 0.7).toFixed(1), overhang: 0.5, ...(o.roof || {}) };
    if (b.shape === 'rect' && !b.roof.axis) b.roof.axis = b.size[0] >= b.size[1] ? 'x' : 'z';
    b.apexY = b.topY + b.roof.height;
    b.windowStyle = o.win || st.window;
    b.rooms = [];
    for (const k of ['r', 'deg', 'levels', 'floorList', 'mat', 'win', 'skirt']) delete b[k];
    B.push(b); byId[id] = b;
    return b;
  };
  const span = (id, name, a, c, width, o = {}) => add(id, name, { ...o, center: [(a[0] + c[0]) / 2, (a[1] + c[1]) / 2], size: [Math.hypot(c[0] - a[0], c[1] - a[1]), width], yaw: yawAlongX(c[0] - a[0], c[1] - a[1]) });

  // ================= CORE =================
  add('entrance_block', 'Entrance Block', { kind: 'hall', center: [0, -72], size: [32, 36], levels: [0, 5], style: 'romanesque', era: 1100, wall: 2, canon: 'canon',
    roof: { form: 'hip', height: 15 }, features: ['front_steps', 'great_door', 'buttresses', 'corner_turrets'], alterations: ['Decorated portal inserted c.1340', 'top storey added c.1400'], mat: { wall: 'stone' } });
  // x -16..16, z -90..-54

  add('great_hall', 'Great Hall', { kind: 'hall', center: [-33, -52], size: [34, 92], style: 'earlyEnglish', era: 1240, wall: 2.2, canon: 'canon', baseY: G,
    floorList: [{ level: -1, y: levelY(-1), height: 9 }, { level: 0, y: G, height: 38 }],
    roof: { form: 'gable', height: 24, axis: 'z' }, features: ['flying_buttresses', 'rose_window', 'great_window', 'pinnacles', 'fleche', 'stepped_gable', 'stained_glass'],
    mat: { wall: 'stone_warm', roof: 'slate_blue' }, alterations: ['Decorated south window c.1330'] });
  // x -50..-16, z -98..-6

  add('keep', 'Great Keep', { kind: 'keep', center: [22, -18], size: [76, 72], levels: [-2, 7], style: 'founders', era: 995, wall: 3, canon: 'canon',
    roof: { form: 'battlement' }, features: ['machicolations', 'corner_towers', 'buttresses', 'bartizans', 'roofscape'], mat: { wall: 'stone', trim: 'stone_dark' },
    alterations: ['Gothic windows inserted 1250-1400', 'floors 6-7 raised c.1300'] });
  // x -16..60, z -54..18

  add('stair_tower', 'Tower of Stairs', { kind: 'tower', center: [18, -20], size: [36, 36], levels: [8, 16], style: 'decorated', era: 1310, wall: 2.5,
    roof: { form: 'crown', height: 40 }, features: ['flying_buttresses', 'corner_turrets', 'exit_window', 'pinnacles', 'great_lancets'], mat: { wall: 'stone', roof: 'slate_blue' } });

  add('hall_chamber', 'Chamber of the High Table', { tier: 'secondary', center: [-33, 1], size: [18, 14], levels: [0, 1], style: 'earlyEnglish', canon: 'canon', roof: { form: 'hip', height: 8 } });

  // ================= GREAT TOWERS =================
  add('astronomy_tower', 'Astronomy Tower', { kind: 'tower', center: [27, -84], r: 12.5, levels: [0, 26], style: 'earlyEnglish', era: 1265, wall: 2.2, canon: 'canon',
    roof: { form: 'battlement', deck: true }, features: ['observation_deck', 'telescopes', 'buttress_fins', 'stair_turret', 'corbelled_parapet', 'setbacks'] });
  add('gryffindor_tower', 'Gryffindor Tower', { kind: 'tower', center: [64, -58], r: 13.5, levels: [0, 17], style: 'towerhouse', era: 1180, wall: 2, canon: 'canon',
    roof: { form: 'cone', height: 36 }, features: ['bartizans', 'chimneys', 'corbelled_parapet', 'setbacks'], mat: { wall: 'stone_warm', roof: 'roof_tile' }, alterations: ['bartizans and cap added c.1580'] });
  add('headmaster_tower', "Headmaster's Tower", { kind: 'tower', center: [62, 20], r: 10.5, levels: [0, 15], style: 'decorated', era: 1345, wall: 1.5, canon: 'canon',
    roof: { form: 'spire', height: 42 }, features: ['oriel', 'gilded_finial', 'sub_turrets', 'setbacks'], mat: { roof: 'copper_roof' } });
  add('ravenclaw_tower', 'Ravenclaw Tower', { kind: 'tower', center: [-128, -78], r: 13, levels: [0, 16], style: 'decorated', era: 1305, wall: 1.6, canon: 'canon',
    roof: { form: 'dome_spire', height: 44 }, features: ['tall_arches', 'balcony_ring', 'sub_turrets', 'setbacks'], mat: { wall: 'stone_light', roof: 'copper_roof' } });
  add('west_tower', 'West Tower', { kind: 'tower', center: [-176, 6], r: 9.5, levels: [0, 12], style: 'romanesque', era: 1150, wall: 1.6, canon: 'canon', skirt: 40,
    roof: { form: 'cone', height: 22, inset: 2.6 }, features: ['owlery', 'open_lancets', 'parapet_walk'] });
  add('north_tower', 'North Tower', { kind: 'tower', center: [96, -168], r: 9.5, levels: [0, 14], style: 'towerhouse', era: 1430, wall: 1.6, canon: 'canon',
    roof: { form: 'spire', height: 30 }, features: ['bartizans', 'setbacks'] });
  add('bell_tower', 'Bell Tower', { kind: 'tower', center: [118, -40], size: [16, 16], deg: -10, levels: [0, 14], style: 'perpendicular', era: 1470, wall: 1.8,
    roof: { form: 'spire', height: 40 }, features: ['belfry', 'clock_faces', 'pinnacles', 'bells', 'buttresses'], mat: { roof: 'slate' } });

  // ================= WEST WING =================
  span('charms_range', 'West Range', [-50, -84], [-120, -80], 20, { levels: [0, 7], style: 'earlyEnglish', canon: 'inferred', features: ['chimneys', 'dormers', 'buttresses'], roof: { height: 13 } });
  span('hospital_range', 'Hospital Wing', [-132, -68], [-170, 0], 17, { levels: [0, 4], style: 'perpendicular', era: 1400, canon: 'inferred', roof: { form: 'gable', height: 10 }, features: ['tall_windows', 'chimneys'] });
  span('southwest_range', 'Transfiguration Range', [-168, 10], [-96, 34], 18, { levels: [0, 5], style: 'romanesque', era: 1170, canon: 'invented', roof: { height: 11 }, features: ['ivy', 'chimneys'], skirt: 30 });
  // Inner west ward: a cross range splits the large court and carries the DADA classrooms.
  span('cross_range', 'Defence Range', [-92, -74], [-100, 26], 17, { levels: [0, 5], style: 'decorated', era: 1280, canon: 'invented', roof: { height: 12 }, features: ['dormers', 'chimneys', 'buttresses'] });
  add('muniment_tower', 'Muniment Tower', { kind: 'tower', tier: 'secondary', center: [-97, -22], r: 9, levels: [0, 10], style: 'earlyEnglish', roof: { form: 'spire', height: 30 }, features: ['pinnacles', 'setbacks'] });
  span('scriptorium', 'Old Scriptorium', [-150, -30], [-104, -24], 13, { tier: 'secondary', levels: [0, 2], style: 'romanesque', roof: { height: 8 }, features: ['ivy', 'arcade'] });
  add('chapter_house', 'Old Chapter House', { kind: 'tower', tier: 'secondary', center: [-92, 36], r: 13, facets: 8, levels: [0, 5], style: 'decorated', roof: { form: 'spire', height: 30 }, features: ['buttresses', 'pinnacles'], skirt: 30 });
  span('cloister_south', 'South Cloister Range', [-82, 30], [-30, 22], 15, { levels: [0, 3], style: 'perpendicular', era: 1420, roof: { form: 'gable', height: 8 }, features: ['arcade', 'ivy'], skirt: 30 });
  span('cloister_link', 'Kitchen Stair Wing', [-24, 6], [-20, 18], 14, { tier: 'secondary', levels: [0, 2], style: 'romanesque', roof: { form: 'hip', height: 6 } });

  // ================= SOUTH (lake front) =================
  span('library_wing', 'Library Wing', [-8, 26], [52, 34], 24, { levels: [0, 6], style: 'decorated', era: 1290, canon: 'inferred', wall: 1.8, roof: { height: 17 }, features: ['tall_windows', 'flying_buttresses', 'pinnacles', 'rose_window'], skirt: 34 });
  add('lake_tower', 'Mere Tower', { kind: 'tower', center: [-14, 40], r: 10, levels: [-2, 11], style: 'founders', era: 1010, wall: 2, skirt: 60,
    roof: { form: 'cone', height: 26 }, features: ['corbelled_parapet', 'bartizans', 'cliff_roots'], mat: { wall: 'stone_dark' } });
  add('slytherin_bastion', 'Serpent Bastion', { kind: 'tower', tier: 'secondary', center: [40, 58], r: 11, levels: [-2, 4], style: 'founders', era: 1000, wall: 2, skirt: 62,
    roof: { form: 'battlement' }, features: ['machicolations', 'cliff_roots', 'bartizan_single'] });
  span('bastion_bridge_range', 'Bastion Gallery', [36, 40], [40, 52], 10, { tier: 'secondary', levels: [0, 2], style: 'founders', roof: { form: 'battlement' }, skirt: 50 });

  // ================= EAST WING around the courtyard =================
  span('east_north_range', 'Long Gallery', [70, -66], [116, -48], 18, { levels: [0, 7], style: 'decorated', canon: 'inferred', roof: { height: 12 }, features: ['dormers', 'chimneys', 'oriel'] });
  span('east_range', 'East Wing', [120, -34], [128, 40], 20, { levels: [0, 7], style: 'perpendicular', era: 1440, canon: 'canon', roof: { form: 'battlement', inner: 'gable' }, features: ['oriel', 'pinnacles', 'chimneys'] });
  span('east_south_range', 'Scholars\' Range', [124, 44], [70, 28], 17, { levels: [0, 5], style: 'towerhouse', era: 1540, roof: { height: 12 }, features: ['crowsteps', 'bartizans', 'chimneys'], skirt: 30 });
  add('southeast_tower', 'Warden\'s Tower', { kind: 'tower', center: [130, 46], r: 10, levels: [0, 11], style: 'towerhouse', roof: { form: 'cone', height: 28 }, features: ['bartizans', 'setbacks'], skirt: 40 });

  // ================= NORTH WING =================
  span('north_range', 'North Range', [66, -70], [94, -160], 19, { levels: [0, 7], style: 'earlyEnglish', era: 1250, canon: 'inferred', roof: { height: 13 }, features: ['north_battlements', 'buttresses', 'chimneys'] });
  span('northeast_range', 'Barbican Range', [100, -160], [150, -110], 15, { tier: 'secondary', levels: [0, 4], style: 'towerhouse', roof: { height: 10 }, features: ['crowsteps', 'north_battlements'] });
  span('postern_range', 'Postern Range', [150, -108], [124, -46], 14, { tier: 'secondary', levels: [0, 3], style: 'romanesque', roof: { height: 9 }, features: ['ivy'] });
  add('northeast_tower', 'Thistle Tower', { kind: 'tower', tier: 'secondary', center: [153, -110], r: 8.5, levels: [0, 9], style: 'baronial', roof: { form: 'cone', height: 26 }, features: ['bartizans'] });

  add('infirmary_annex', 'Physic Tower', { kind: 'tower', tier: 'secondary', center: [-150, -40], r: 7, levels: [0, 8], style: 'perpendicular', roof: { form: 'spire', height: 22 }, features: ['pinnacles'], mat: { roof: 'slate' } });
  add('northwest_turret_tower', 'Founders\' Watch', { kind: 'tower', tier: 'secondary', center: [-84, -96], size: [13, 13], deg: 8, levels: [0, 10], style: 'towerhouse', roof: { form: 'pyramid', height: 18 }, features: ['bartizans', 'crowsteps'] });
  span('kitchens_yard_range', 'Brewhouse', [-56, -4], [-86, 0], 12, { tier: 'secondary', levels: [0, 1], style: 'romanesque', roof: { height: 7 }, features: ['chimneys', 'ivy'] });
  add('chancery_tower', 'Chancery Tower', { kind: 'tower', tier: 'secondary', center: [128, -136], r: 6.5, levels: [0, 9], style: 'baronial', roof: { form: 'cone', height: 22 }, features: ['bartizans'] });
  span('armoury', 'Armoury Range', [16, -63], [56, -63], 16, { tier: 'secondary', levels: [0, 5], style: 'romanesque', roof: { height: 8 }, features: ['machicolations'] });

  // ================= OUTER WARD across the gorge =================
  // The outer ward across the gorge shares the castle's floor levels.
  const eastFloors = (n, from = -1) => Array.from({ length: n }, (_, i) => ({ level: from + i, y: G + (from + i) * STOREY, height: STOREY }));
  add('bridge_tower', 'Bridge Gate Tower', { kind: 'tower', center: [150, 4], size: [16, 18], deg: 0, levels: [0, 8], style: 'romanesque', roof: { form: 'pyramid', height: 16 }, features: ['gate_arch', 'machicolations'], skirt: 40 });
  add('far_gate_tower', 'Far Gate', { kind: 'tower', center: [222, 10], size: [15, 17], baseY: G, floorList: eastFloors(8, 0), style: 'romanesque', roof: { form: 'battlement' }, features: ['gate_arch', 'machicolations', 'bartizans'], skirt: 50 });
  span('outer_hall', 'Hall of Records', [228, 4], [282, -22], 20, { baseY: G, floorList: eastFloors(6, 0), style: 'baronial', era: 1620, roof: { height: 14 }, features: ['crowsteps', 'dormers', 'chimneys', 'bartizans'], skirt: 40 });
  add('sentinel_tower', 'Sentinel Tower', { kind: 'tower', center: [288, -26], r: 10, baseY: G, floorList: eastFloors(13, 0), style: 'towerhouse', era: 1500, roof: { form: 'cone', height: 32 }, features: ['bartizans', 'setbacks', 'sub_turrets'], skirt: 50 });
  span('outer_south', 'Almonry', [226, 18], [252, 62], 15, { tier: 'secondary', baseY: G, floorList: eastFloors(4, 0), style: 'romanesque', roof: { height: 10 }, features: ['ivy', 'chimneys'], skirt: 50 });
  span('outer_north', 'Guesthouse', [226, -4], [262, -44], 13, { tier: 'secondary', baseY: G, floorList: eastFloors(4, 0), style: 'towerhouse', roof: { height: 9 }, features: ['crowsteps', 'chimneys'], skirt: 40 });
  add('outer_north_tower', 'Rook Tower', { kind: 'tower', tier: 'secondary', center: [264, -47], r: 6.5, baseY: G, floorList: eastFloors(8, 0), style: 'towerhouse', roof: { form: 'cone', height: 18 }, features: ['bartizans'], skirt: 40 });
  add('lantern_tower', 'Lantern Tower', { kind: 'tower', tier: 'secondary', center: [255, 68], r: 7, baseY: G, floorList: eastFloors(9, 0), style: 'decorated', roof: { form: 'spire', height: 26 }, features: ['lantern'], skirt: 60 });

  // ================= LOWER CLIFF WORKS (stepping down toward the water) =================
  const low = (y0, n, h = STOREY) => Array.from({ length: n }, (_, i) => ({ level: Math.round((y0 - G) / STOREY) + i, y: y0 + i * h, height: h }));
  add('lower_west_tower', 'Gull Tower', { kind: 'tower', tier: 'secondary', center: [-128, 52], r: 8, baseY: G - 24, floorList: low(G - 24, 9), style: 'romanesque', roof: { form: 'cone', height: 20 }, skirt: 40, enterable: false, features: ['cliff_roots'] });
  span('lower_west_range', 'Undercroft Galleries', [-122, 55], [-88, 60], 12, { tier: 'secondary', baseY: G - 18, floorList: low(G - 18, 4), style: 'founders', roof: { form: 'battlement' }, skirt: 44, enterable: false, features: ['arcade', 'cliff_roots'] });
  add('lower_mid_tower', 'Cormorant Tower', { kind: 'tower', tier: 'secondary', center: [-86, 63], r: 7, baseY: G - 30, floorList: low(G - 30, 9), style: 'earlyEnglish', roof: { form: 'spire', height: 22 }, skirt: 36, enterable: false, features: ['cliff_roots'] });
  span('lower_east_range', 'Sea Gallery', [74, 50], [118, 62], 11, { tier: 'secondary', baseY: G - 18, floorList: low(G - 18, 4), style: 'founders', roof: { form: 'shed', height: 5 }, skirt: 44, enterable: false, features: ['arcade', 'cliff_roots'] });
  add('water_gate_tower', 'Harbour Watch', { kind: 'tower', tier: 'secondary', center: [-96, 84], r: 6.5, baseY: 8, floorList: low(8, 7), style: 'founders', roof: { form: 'cone', height: 16 }, skirt: 24, enterable: false, features: ['cliff_roots', 'lantern'] });

  // ================= SUBTERRANEAN =================
  // Masonry vault at the cliff foot, below the waterline; its south face carries the Slytherin windows.
  add('slytherin_vault', 'Drowned Vaults', { kind: 'undercroft', tier: 'secondary', center: [38, 68], size: [92, 20], underground: true, submerged: true, style: 'founders', wall: 2,
    baseY: levelY(-4), floorList: [{ level: -4, y: levelY(-4), height: 7 }], foundationY: levelY(-4) - 20, roof: { form: 'none' }, enterable: false, features: ['underwater_windows', 'cliff_roots'] });
  // Half-buried sett on the south-west brow; its south wall stands clear of the slope.
  add('badger_sett', 'Badger Sett', { kind: 'undercroft', tier: 'secondary', center: [-62, 50], r: 10, style: 'founders', wall: 1.5, baseY: levelY(-1) + 1,
    floorList: [{ level: -1, y: levelY(-1) + 1, height: 5.5 }], foundationY: levelY(-1) - 22, roof: { form: 'mound', height: 3 }, enterable: false, features: ['round_windows', 'turf_roof', 'cliff_roots'], mat: { wall: 'stone_mossy' } });

  return { buildings: B, byId, add, span };
}

/** Secondary turrets and spires derived deterministically from the primary massing. */
export function buildTurrets(castle) {
  const R = rng('turrets-v1');
  const out = [];
  let n = 0;
  const { buildings, add } = castle;
  const prim = buildings.slice();
  const blocked = (x, z, y, self) => prim.some((b) => b !== self && b.topY + b.roof.height * 0.5 > y && b.baseY <= y + 1 && shapeSDF(b, x, z) < 1.5);
  // Hero interiors must stay clear of intruding turrets.
  const prot = ['great_hall', 'entrance_block', 'stair_tower'].map((id) => castle.byId[id]);
  const turret = (parent, x, z, r, y0, y1, o = {}) => {
    for (const p of prot) if (p !== parent && y0 < p.topY && y1 + 20 > p.baseY && shapeSDF(p, x, z) < r - p.wall + 0.5) return null;
    const id = `turret_${String(++n).padStart(3, '0')}`;
    const t = add(id, o.name || `${parent.name} turret`, {
      kind: 'turret', tier: 'minor', parent: parent.id, center: [x, z], r, enterable: false, style: parent.style, era: parent.era + (o.later || 0),
      baseY: y0, floorList: [{ level: Math.round((y0 - G) / STOREY), y: y0, height: y1 - y0 }], foundationY: o.corbel ? y0 : y0 - (o.skirt ?? 10),
      roof: { form: o.form || 'cone', height: o.roofH ?? r * R.range(3, 4.6) }, mat: { wall: parent.materials.wall, roof: o.roofMat || (parent.materials.roof === 'roof_lead' ? 'slate' : parent.materials.roof) },
      features: o.corbel ? ['corbel'] : [], wall: 0.6, facets: o.facets,
    });
    out.push(t); return t;
  };

  for (const b of prim) {
    const f = new Set(b.features);
    if (b.shape === 'rect') {
      const [sx, sz] = b.size, hx = sx / 2, hz = sz / 2;
      const corners = [[-hx, -hz], [hx, -hz], [hx, hz], [-hx, hz]];
      if (b.id === 'keep') {
        // four great corner towers of differing heights + mid-wall turrets
        const hs = [30, 22, 38, 26];
        corners.forEach(([cx, cz], i) => {
          const [x, z] = toWorld(b, cx, cz);
          if (blocked(x, z, b.topY + 8, b)) return;
          turret(b, x, z, 7.5, G, b.topY + hs[i], { name: 'Keep corner tower', roofH: 24 + i * 3, form: i % 2 ? 'cone' : 'spire', skirt: 20 });
        });
        for (const [lx, lz] of [[-8, hz], [14, hz], [-hx, 22], [hx, 0], [hx, -18], [10, -hz]]) {
          const [x, z] = toWorld(b, lx, lz);
          if (!blocked(x, z, b.topY, b)) turret(b, x, z, 3.2, b.topY - 16, b.topY + R.range(8, 14), { corbel: true });
        }
        continue;
      }
      if (f.has('corner_turrets') || f.has('pinnacles') || b.kind === 'tower' || b.kind === 'hall') {
        corners.forEach(([cx, cz], i) => {
          const [x, z] = toWorld(b, cx * 0.98, cz * 0.98);
          if (blocked(x, z, b.topY + 2, b)) return;
          const big = b.id === 'stair_tower';
          const r = big ? 4.2 : b.kind === 'tower' ? 2.4 : 2.8;
          if (b.id === 'great_hall') { const [ox, oz] = toWorld(b, cx * 1.06, cz * 1.02); turret(b, ox, oz, 2.6, G, b.topY + 8, { form: 'spire', roofH: 16, facets: 8 }); return; }
          turret(b, x, z, r, big ? b.baseY : b.topY - R.range(10, 18), b.topY + (big ? 12 + (i % 2) * 6 : R.range(5, 10)), { corbel: !big, form: 'spire', roofH: big ? 24 : r * 4.5, facets: 8 });
        });
      }
      if (f.has('bartizans') || (b.kind === 'range' && R.chance(0.75))) {
        const k = R.int(1, 3);
        for (let i = 0; i < k; i++) {
          const c = corners[(i * 2 + R.int(0, 1) + (i > 1 ? 1 : 0)) % 4];
          const [x, z] = toWorld(b, c[0], c[1]);
          if (blocked(x, z, b.topY + 2, b)) continue;
          turret(b, x, z, R.range(1.8, 2.8), b.topY - R.range(6, 12), b.topY + R.range(3, 7), { corbel: true, later: 200 });
        }
      }
      // stair turrets on long faces
      if (b.kind === 'range' && sx > 40) {
        const k = sx > 70 ? 2 : 1;
        for (let i = 0; i < k; i++) {
          const lx = (k === 1 ? R.range(-0.2, 0.2) : (i ? 0.24 : -0.22)) * sx, side = R.sign();
          let [x, z] = toWorld(b, lx, side * (hz + 1.2));
          if (blocked(x, z, b.baseY + 6, b)) [x, z] = toWorld(b, lx, -side * (hz + 1.2));
          if (blocked(x, z, b.baseY + 6, b)) continue;
          turret(b, x, z, R.range(3, 4.2), b.baseY, b.topY + R.range(6, 16), { name: `${b.name} stair turret`, facets: R.chance(0.5) ? 8 : undefined, form: R.chance(0.5) ? 'spire' : 'cone', skirt: b.baseY - b.foundationY });
        }
      }
    } else {
      const ring = (count, rad, r, y0f, y1f, o) => {
        const ph = R() * 6.28;
        for (let i = 0; i < count; i++) {
          const a = ph + (i / count) * Math.PI * 2 + R.range(-0.2, 0.2);
          const x = b.center[0] + Math.cos(a) * rad, z = b.center[1] + Math.sin(a) * rad;
          const y1 = y1f(i);
          if (blocked(x, z, y1, b)) continue;
          turret(b, x, z, r * R.range(0.85, 1.15), y0f(i), y1, o);
        }
      };
      if (b.id === 'astronomy_tower') {
        // slender stair turret rising past the deck on the side away from the doors, crowned by the highest needle
        turret(b, b.center[0] + 9, b.center[1] + 7, 3.6, b.topY - 40, b.topY + 8, { name: 'Astronomy stair turret', corbel: true, form: 'spire', roofH: 26 });
        ring(5, b.radius + 0.5, 2.4, () => b.topY - 62, (i) => b.topY - 36 + (i % 2) * 10, { corbel: true, form: 'spire' });
        ring(6, b.radius + 1.5, 3.2, () => b.topY - 125, (i) => b.topY - 92 + (i % 3) * 9, { corbel: true, form: 'spire' });
        ring(8, b.radius + 0.6, 1.3, () => b.topY - 14, () => b.topY + 3, { corbel: true, form: 'spire', roofH: 7, facets: 6 });
        continue;
      }
      if (f.has('bartizans')) ring(b.radius > 11 ? 4 : 3, b.radius, Math.max(1.8, b.radius * 0.24), () => b.topY - 12, () => b.topY + R.range(2, 7), { corbel: true });
      if (f.has('bartizan_single')) ring(1, b.radius - 1, 3, () => b.topY - 8, () => b.topY + 10, { corbel: true });
      if (f.has('sub_turrets')) ring(3, b.radius + 2.5, b.radius * 0.36, () => b.topY - 62, (i) => b.topY - 30 + i * 9, { corbel: true, form: 'spire' });
      if (f.has('pinnacles')) ring(4, b.radius, 1.8, () => b.topY - 10, () => b.topY + 5, { corbel: true, form: 'spire', facets: 8 });
    }
  }
  // Clustered spirelets on the keep roof around the Tower of Stairs
  const keep = castle.byId.keep;
  for (const [x, z, r, h] of [[-6, -46, 4, 20], [44, -44, 5, 28], [46, 6, 4.5, 18], [-6, 8, 5, 24], [40, -20, 3, 14], [-8, -20, 3, 16], [18, 8, 3.5, 12]]) {
    turret(keep, x, z, r, keep.topY, keep.topY + h, { name: 'Keep roof spire', form: 'spire', facets: 8, roofH: r * 5, skirt: 0 });
  }
  return out;
}
