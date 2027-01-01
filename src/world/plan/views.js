// Named anchors and camera viewpoints.
import { G, levelY } from './constants.js';

export function buildAnchors(plan) {
  const A = {};
  // yaw: rotation about +Y; the anchor faces local +Z => facing = (sin(yaw), cos(yaw)).
  const add = (id, pos, o = {}) => { const a = (A[id] = { id, pos: pos.map((v) => +v.toFixed(2)), yaw: 0, tags: [], ...o }); a.facing = [+Math.sin(a.yaw).toFixed(4), +Math.cos(a.yaw).toFixed(4)]; return a; };
  const R = plan.roomById, W = plan.windowById;
  const rc = (id, dy = 0) => [R[id].center[0], R[id].y + dy, R[id].center[1]];

  // --- castle ---
  add('castle_center', [20, G + 50, -30], { tags: ['landmark'] });
  add('front_doors', [0, G, -90], { yaw: Math.PI, tags: ['entrance', 'spawn'] });
  add('front_steps', [0, G - 3, -104], { yaw: Math.PI, tags: ['spawn', 'gather'] });
  add('player_spawn', [0, G - 3, -112], { yaw: 0, tags: ['spawn'] });
  add('entrance_hall_center', rc('entrance_hall'), { room: 'entrance_hall' });
  add('marble_stair_foot', [0, G, -69], { room: 'entrance_hall' });
  const gh = R.great_hall;
  add('great_hall_center', rc('great_hall'), { room: 'great_hall' });
  add('great_hall_entry', [-21, G, -78], { room: 'great_hall', yaw: -Math.PI / 2 });
  add('great_hall_dais', gh.layout.dais.center, { room: 'great_hall', yaw: Math.PI });
  add('headmaster_seat', [gh.center[0], G + 0.8, -12], { room: 'great_hall', yaw: Math.PI });
  add('great_hall_candles', [gh.center[0], G + 9, gh.center[1]], { room: 'great_hall', extent: [12, 5, 38] });
  add('great_hall_ceiling', [gh.center[0], gh.ceiling.apexY, gh.center[1]], { room: 'great_hall' });
  const sw = R.stair_well;
  add('stair_well_bottom', rc('stair_well'), { room: 'stair_well' });
  add('stair_well_mid', [sw.center[0], levelY(6), sw.center[1]], { room: 'stair_well' });
  add('stair_well_top', [sw.center[0], sw.y + sw.height - 4, sw.center[1]], { room: 'stair_well' });
  add('stair_exit_window', W.w_stair_exit.pos, { room: 'stair_well', window: 'w_stair_exit', tags: ['flythrough'] });

  // hero window study: window on the south wall, fireplace on a side wall, desk by the window
  const hs = R.hero_study, hw = W.w_hero, n = hw.normal, t = [n[2], 0, -n[0]];
  const inward = (d, s = 0, y = 0) => [hw.pos[0] - n[0] * d + t[0] * s, hs.y + y, hw.pos[2] - n[2] * d + t[2] * s];
  const faceOut = Math.atan2(n[0], n[2]);
  add('hero_window', hw.pos, { room: hs.id, window: 'w_hero', normal: n, yaw: faceOut });
  add('hero_window_seat', inward(2.8, 0.6), { room: hs.id, yaw: faceOut + 2.2, tags: ['reader'] });
  add('hero_fireplace', inward(9.0, -3.35), { room: hs.id, yaw: faceOut, tags: ['fireplace'] });
  add('hero_cat', inward(6.65, -3.1), { room: hs.id, tags: ['cat', 'sleeping'] });
  add('study_desk', inward(3.4, 3.6, 0.78), { room: hs.id, yaw: faceOut, tags: ['study_desk', 'quill', 'parchment', 'candle'], note: 'pos is on the desktop surface' });
  add('study_desk_candle', inward(3.2, 4.1, 0.78), { room: hs.id });

  for (const h of ['gryffindor', 'slytherin', 'ravenclaw', 'hufflepuff']) add(`${h}_common`, rc(`${h}_common`), { room: `${h}_common`, house: h });
  add('library_desk', rc('library', 0.78), { room: 'library', tags: ['study_desk'] });
  add('owlery', rc('owlery', 6), { room: 'owlery', tags: ['owls', 'roost'] });
  add('astronomy_deck', rc('astronomy_deck'), { room: 'astronomy_deck', tags: ['summit'] });
  add('belfry', rc('belfry', 8), { room: 'belfry', tags: ['bells', 'audio'] });
  add('headmaster_desk', rc('headmaster_office', 0.8), { room: 'headmaster_office' });
  add('ror_door', plan.requirement.door.pos, { room: 'ror_corridor', yaw: Math.PI });
  for (const c of plan.courtyards) add(c.id, [c.center[0], c.y, c.center[1]], { tags: ['courtyard', ...c.tags], radius: c.radius });

  // --- harbour & lake ---
  const H = plan.harbour;
  add('harbour_mouth', H.mouth.pos, { tags: ['water', 'ivy_curtain'] });
  add('harbour_landing', H.landing, { tags: ['landing'] });
  add('harbour_exit', H.exit, { tags: ['spawn'] });
  add('boat_landing', plan.station.landing, { tags: ['water', 'boats'] });
  add('boat_start', plan.boatRoute.path[0], { tags: ['water', 'spawn'] });
  add('reveal_point', plan.boatRoute.path[plan.boatRoute.revealIndex], { tags: ['water', 'cinematic'] });
  add('headland_prow', [plan.headland.prow[0], 60, plan.headland.prow[1]], { tags: ['landmark'] });
  for (const z of plan.lake.zones) add('lake_' + z.id, [z.center[0], z.kind === 'reeds' || z.kind === 'shallows' ? 0 : -20, z.center[1]], { radius: z.radius, tags: ['lake', z.kind], onBed: !['reeds', 'shallows'].includes(z.kind) });
  add('squid_reveal', [300, -14, 610], { tags: ['squid', 'cinematic'] });
  add('lightning_reveal', [-500, 900, -1600], { tags: ['lightning', 'cinematic'] });

  // --- grounds (y resolved after terrain init) ---
  for (const g of Object.values(plan.grounds)) if (g.center) add(g.id, [g.center[0], g.y ?? 0, g.center[1]], { yaw: g.yaw || 0, tags: ['grounds', g.kind], onGround: true });
  for (const c of plan.forest.clearings) add(c.id, [c.center[0], 0, c.center[1]], { radius: c.radius, tags: ['forest', 'clearing'], onGround: true });
  add('hogsmeade', [plan.village.center[0], plan.village.y, plan.village.center[1]], { tags: ['village'], onGround: true, radius: plan.village.radius });
  for (const [k, p] of Object.entries(plan.village.landmarks)) add(k, [p[0], 0, p[1]], { tags: ['village'], onGround: true });
  add('station_platform', [plan.station.center[0], plan.station.y, plan.station.center[1]], { yaw: plan.station.yaw, tags: ['station', 'spawn'] });
  for (const b of plan.bridges) if (b.from) add('bridge_' + b.id, [(b.from[0] + b.to[0]) / 2, b.from[1], (b.from[2] + b.to[2]) / 2], { tags: ['bridge'] });
  // perches: tops of major towers
  for (const b of plan.buildings) if (b.kind === 'tower' && b.tier === 'primary') add('perch_' + b.id, [b.center[0], b.apexY, b.center[1]], { tags: ['perch', 'tower_top'] });
  return A;
}

export function buildViewpoints(plan) {
  const V = {}, A = plan.anchors, R = plan.roomById;
  const v = (id, position, target, o = {}) => (V[id] = { position, target, fov: 55, ...o });
  const route = plan.boatRoute.path, C = [30, G + 55, -20];

  // review / establishing
  v('establishing', [250, 60, 470], [45, G + 52, -20], { fov: 52, label: 'Castle over the lake' });
  v('lake', [-120, 6, 430], [20, G + 55, 0], { fov: 55, label: 'From the lake' });
  v('lake_low', [180, 1.2, 380], [30, G + 50, 0], { fov: 58, label: 'Low over the water' });
  v('aerial', [-420, 330, 420], [40, G + 20, -40], { fov: 50, label: 'Aerial south-west' });
  v('aerial_north', [300, 260, -560], [20, G + 30, -40], { fov: 50, label: 'Aerial north-east' });
  v('front', [-30, G + 6, -250], [10, G + 45, -70], { fov: 62, label: 'Front approach' });
  v('front_steps', [6, G - 1.2, -128], [0, G + 8, -90], { fov: 65, label: 'Front steps' });
  v('gorge', [215, 40, 190], [185, G + 25, 0], { fov: 60, label: 'Gorge bridges' });
  v('west', [-480, 110, 160], [-60, G + 50, -30], { fov: 50, label: 'From the west' });
  v('east', [620, 140, 220], [80, G + 50, -30], { fov: 50, label: 'From the east' });
  v('cliff', [60, 12, 190], [30, G + 20, 30], { fov: 65, label: 'Under the cliff' });
  v('harbour_mouth', [-215, 5, 120], [-172, 14, 36], { fov: 60, label: 'Harbour mouth' });
  v('top', [40, 900, -40], [40, 0, -41], { fov: 50, label: 'Plan view' });
  v('far_peak', [-900, 520, 1500], [20, G + 60, 0], { fov: 30, label: 'From a far peak' });
  v('grounds_west', [-250, 110, -330], [-420, 45, -200], { fov: 60, label: 'Western grounds', ground: [60, 5] });
  v('pitch', [380, 120, -300], [560, 60, -470], { fov: 55, label: 'Quidditch pitch', ground: [50, 10] });
  v('hogsmeade', [1180, 60, 1050], [1560, 30, 1060], { fov: 55, label: 'Hogsmeade' });
  v('headland', [150, 40, 1050], [560, 80, 780], { fov: 55, label: 'Raven Head' });
  const deck = A.astronomy_deck.pos; v('summit', [deck[0] - 7, deck[1] + 2.2, deck[2] - 7], [-300, G + 40, -330], { fov: 65, label: 'Astronomy summit' });
  const cy = A.courtyard.pos; v('courtyard', [cy[0] + 12, cy[1] + 1.7, cy[2] + 10], [cy[0] - 20, cy[1] + 25, cy[2] - 15], { fov: 70, label: 'Courtyard' });

  // interiors
  const gh = R.great_hall;
  v('entrance_hall', [0, G + 1.7, -86], [0, G + 5, -56], { fov: 70, interior: true });
  v('great_hall', [gh.center[0], G + 1.7, gh.center[1] - 40], [gh.center[0], G + 8, gh.center[1] + 40], { fov: 70, interior: true });
  v('great_hall_ceiling', [gh.center[0], G + 1.7, gh.center[1] - 30], [gh.center[0], G + 24, gh.center[1] + 10], { fov: 75, interior: true });
  const sw = R.stair_well;
  v('stair_well', [sw.center[0] - 8, G + 2, sw.center[1] - 8], [sw.center[0] + 4, G + 60, sw.center[1] + 4], { fov: 75, interior: true });
  for (const id of ['gryffindor_common', 'slytherin_common', 'ravenclaw_common', 'hufflepuff_common', 'library', 'potions_classroom', 'kitchens', 'owlery', 'headmaster_office', 'hero_study']) {
    const r = R[id], ox = r.size[0] * 0.3, oz = r.size[1] * 0.3;
    v(id, [r.center[0] - ox, r.y + 1.7, r.center[1] - (r.shape === 'round' ? oz * 0.8 : oz)], [r.center[0] + ox * 0.5, r.y + Math.min(2.5, r.height / 2), r.center[1] + oz], { fov: 72, interior: true });
  }
  const sd = A.study_desk.pos, hw = A.hero_window, n = hw.normal;
  v('study_desk', [sd[0] - n[0] * 0.9 + 0.3, sd[1] + 0.45, sd[2] - n[2] * 0.9], sd, { fov: 50, interior: true, near: 0.02 });

  // ---- the five spectacles ----
  const hid = route[plan.boatRoute.hiddenIndex], rev = route[plan.boatRoute.revealIndex], mid = route[plan.boatRoute.hiddenIndex + 1];
  v('s1_start', [hid[0], 0.2, hid[2]], [mid[0] - 40, 22, mid[2] - 70], { fov: 55, time: 23.5, weather: 'moonlit', spectacle: 1, label: 'I. Above the Black Lake (start)' });
  v('s1_reveal', [rev[0], 0.2, rev[2]], [C[0], G + 40, C[2]], { fov: 42, time: 23.5, weather: 'moonlit', spectacle: 1, label: 'I. Above the Black Lake (reveal)' });
  v('s1_rise', [rev[0] + 60, 260, rev[2] + 150], [0, G + 20, -60], { fov: 55, time: 23.5, weather: 'moonlit', spectacle: 1, label: 'I. Above the Black Lake (rise)' });
  v('s2_doors', [0, G + 1.7, -96], [0, G + 4, -60], { fov: 65, time: 22.5, weather: 'starry', spectacle: 2, interior: true, label: 'II. Galaxy of Ten Thousand Candles (doors)' });
  v('s2_candles', [gh.center[0] - 3, G + 9, gh.center[1] - 25], [gh.center[0] + 2, G + 14, gh.center[1] + 20], { fov: 65, time: 22.5, weather: 'starry', spectacle: 2, interior: true, label: 'II. Among the candles' });
  v('s2_sky', [gh.center[0], G + 6, gh.center[1] - 6], [gh.center[0] + 1, G + 60, gh.center[1] + 8], { fov: 75, time: 23, weather: 'starry', spectacle: 2, interior: true, label: 'II. The enchanted sky' });
  const off = (d, s, y) => [hw.pos[0] + n[0] * d + n[2] * s, hw.pos[1] + y, hw.pos[2] + n[2] * d - n[0] * s];
  v('s3_approach', off(160, 60, 40), off(0, 0, 10), { fov: 55, time: 21.5, weather: 'blizzard', season: 'winter', spectacle: 3, label: 'III. Castle in the Blizzard (approach)' });
  v('s3_window', off(7, 1.5, 0.3), off(-4, -1, -0.8), { fov: 50, time: 21.5, weather: 'blizzard', season: 'winter', spectacle: 3, label: 'III. The warm window' });
  const ex = A.stair_exit_window.pos;
  v('s4_bottom', [sw.center[0], G + 3, sw.center[1] - 6], [sw.center[0], G + 50, sw.center[1] + 6], { fov: 75, time: 10.5, weather: 'cloudy', spectacle: 4, interior: true, label: 'IV. Awakening of the Stairs' });
  v('s4_mid', [sw.center[0] + 3, levelY(7), sw.center[1] - 3], [sw.center[0] - 3, levelY(12), sw.center[1] + 5], { fov: 75, time: 10.5, spectacle: 4, interior: true });
  v('s4_exit', [ex[0], ex[1], ex[2] - 8], [ex[0], ex[1] + 2, ex[2] + 50], { fov: 70, time: 10.5, spectacle: 4, interior: true });
  v('s4_clouds', [ex[0] + 40, 900, ex[2] + 300], [ex[0], 700, ex[2] - 400], { fov: 65, time: 10.5, weather: 'cloudy', spectacle: 4 });
  v('s5_year', [-260, 120, 470], [30, G + 40, -40], { fov: 52, time: 9, weather: 'partlycloudy', season: 'spring', spectacle: 5, label: 'V. A Year at Hogwarts' });
  return V;
}

export const SPECTACLES = [
  { id: 'black_lake', index: 1, title: 'Above the Black Lake', views: ['s1_start', 's1_reveal', 's1_rise'], cues: ['owl:flyby', 'weather:lightning', 'squid:appear'] },
  { id: 'candle_galaxy', index: 2, title: 'A Galaxy of Ten Thousand Candles', views: ['s2_doors', 's2_candles', 's2_sky'], cues: ['magic:letter', 'sky:meteor'] },
  { id: 'blizzard', index: 3, title: 'Castle in the Blizzard', views: ['s3_approach', 's3_window'], cues: [] },
  { id: 'stairs_awaken', index: 4, title: 'Awakening of the Moving Stairs', views: ['s4_bottom', 's4_mid', 's4_exit', 's4_clouds'], cues: ['bell:ring', 'stairs:move'] },
  { id: 'year', index: 5, title: 'A Year at Hogwarts', views: ['s5_year'], cues: [] },
];
