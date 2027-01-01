// Landscape layout: lake, crags, gorge, headland, grounds, routes. [x, z] in meters; +X east, +Z south.

import { G } from './constants.js';

// ---------------- Lake ----------------
// Near the castle this outline passes beneath the crags; the crag cliffs form the actual shore there.
export const LAKE = {
  level: 0,
  maxDepth: 72,
  outline: [
    [-1640, 420], [-1420, 300], [-1250, 330], [-1080, 200], [-900, 230], [-760, 150], [-640, 175], [-520, 100], [-400, 92], [-300, 72], [-220, 20], [-150, -20],
    [0, -30], [150, -10], [260, 10], [360, 80], [450, 190], [560, 250], [700, 230], [820, 300], [960, 290], [1090, 380], [1200, 520],
    [1260, 700], [1330, 860], [1340, 1010], [1260, 1140], [1120, 1215], [980, 1200], [860, 1290], [700, 1250], [560, 1330],
    [400, 1420], [250, 1330], [120, 1300], [-60, 1380], [-260, 1420], [-420, 1330], [-560, 1300], [-700, 1380], [-900, 1330], [-1020, 1180],
    [-1200, 1150], [-1330, 1010], [-1380, 860], [-1560, 780], [-1680, 600],
  ],
  deepCenter: [-200, 700],
  zones: [
    { id: 'shallows_west', kind: 'shallows', center: [-430, 150], radius: 80, note: 'Warm shallows where the squid basks' },
    { id: 'weed_forest', kind: 'weed', center: [-420, 520], radius: 160 },
    { id: 'weed_forest_east', kind: 'weed', center: [150, 950], radius: 140 },
    { id: 'merpeople_village', kind: 'village', center: [-220, 760], radius: 90 },
    { id: 'squid_lair', kind: 'lair', center: [60, 520], radius: 130 },
    { id: 'reed_beds_west', kind: 'reeds', center: [-600, 150], radius: 110 },
    { id: 'reed_beds_east', kind: 'reeds', center: [640, 215], radius: 90 },
    { id: 'slytherin_window_deep', kind: 'deep', center: [40, 110], radius: 45, note: 'Deep water directly outside the Slytherin windows' },
  ],
};

// ---------------- Crags: raised rock masses with steep edges ----------------
export const CRAGS = [
  { id: 'castle_crag', top: G - 0.6, skirt: 14, outline: [
    [-194, 6], [-188, -26], [-166, -62], [-152, -96], [-118, -110], [-70, -114], [-30, -108], [30, -110], [58, -128], [80, -184], [112, -188],
    [150, -152], [174, -116], [170, -72], [162, -30], [164, 16], [154, 52], [136, 68], [104, 62], [74, 56], [58, 70], [40, 76], [22, 68],
    [-2, 58], [-22, 60], [-52, 54], [-92, 58], [-130, 48], [-160, 36], [-184, 26] ] },
  { id: 'outer_crag', top: G - 0.6, skirt: 12, outline: [
    [210, -24], [210, 28], [228, 64], [250, 84], [272, 78], [292, 42], [310, 2], [312, -36], [298, -60], [262, -62], [232, -50] ] },
  { id: 'west_ledge', top: G - 25, skirt: 9, outline: [[-146, 36], [-142, 62], [-112, 70], [-72, 76], [-48, 74], [-44, 48], [-100, 46]] },
  { id: 'east_ledge', top: G - 19, skirt: 9, outline: [[64, 44], [68, 62], [100, 73], [128, 74], [132, 58], [96, 46]] },
  { id: 'watch_rock', top: 7.5, skirt: 5, outline: [[-106, 80], [-105, 92], [-95, 96], [-86, 89], [-88, 77], [-98, 74]] },
];

// The great rock wall hiding the castle from the station landing. Boats travel along its south-east flank and round the prow.
export const HEADLAND = {
  id: 'raven_head', name: 'Raven Head',
  spine: [[1750, 420], [1500, 520], [1300, 600], [1130, 660], [980, 700], [840, 745], [720, 760], [620, 775], [555, 770]],
  widths: [320, 260, 200, 150, 118, 100, 84, 64, 44],   // half widths
  heights: [420, 330, 250, 205, 185, 180, 170, 160, 135],
  prow: [515, 768],
  stacks: [{ center: [462, 812], radius: 16, height: 74 }, { center: [440, 752], radius: 9, height: 40 }, { center: [540, 868], radius: 11, height: 48 }],
};

// Gorge between main and outer crag. [x, floorY, z, halfWidth]
export const GORGE = {
  id: 'gorge', name: 'The Linn Gorge',
  path: [[300, 44, -520, 7], [262, 38, -450, 10], [250, 33, -390, 12], [232, 28, -330, 14], [226, 24, -270, 16], [204, 19, -200, 18], [200, 15, -130, 19], [188, 10, -60, 20], [187, 6, 10, 21], [192, -3, 75, 25], [204, -12, 150, 40]],
};

// ---------------- Harbour & boats ----------------
export const HARBOUR = {
  mouth: { pos: [-178, 0, 44], dir: [0.42, 0, -0.91], width: 16, height: 10 }, // dir points inward
  tunnel: { path: [[-184, 0, 57], [-178, 0, 44], [-168, 0, 22], [-154, 0, 0], [-136, 0, -20], [-118, 0, -32]], width: 13, height: 10, depth: 5 },
  basin: { center: [-104, -38], radius: 24, size: [48, 34], yaw: 0.45, floorY: -5, ceilY: 16 },
  landing: [-92, 1.0, -52],
  passage: { path: [[-92, 1.0, -52], [-80, 6, -66], [-100, 14, -86], [-76, 24, -100], [-98, 34, -116], [-74, 44, -128], [-92, 53, -142], [-72, G - 5, -156]], width: 4.5, height: 4.5 },
  exit: [-70, G - 5, -160],
  berths: 14,
};

export const BOAT_ROUTE = {
  path: [[1150, 0, 1150], [1060, 0, 1090], [930, 0, 1010], [790, 0, 950], [670, 0, 935], [570, 0, 930], [480, 0, 905], [400, 0, 845],
    [372, 0, 750], [360, 0, 650], [300, 0, 520], [190, 0, 400], [60, 0, 290], [-70, 0, 200], [-150, 0, 125], [-188, 0, 72], [-178, 0, 44]],
  hiddenIndex: 5,  // last stretch fully hidden behind the headland
  revealIndex: 8,  // castle fully revealed
};

// ---------------- Grounds ----------------
export const GROUNDS = {
  front_steps: { id: 'front_steps', name: 'Front Steps', kind: 'steps', from: [0, G - 3, -101], to: [0, G, -90], width: 14 },
  front_lawn: { id: 'front_lawn', name: 'Front Lawn', kind: 'lawn', center: [-10, -200], radius: 85 },
  flying_lawn: { id: 'flying_lawn', name: 'Flying Lawn', kind: 'lawn', center: [350, -250], size: [100, 64], yaw: 0.25, y: null, flatten: true },
  vegetable_patch: { id: 'vegetable_patch', name: 'Vegetable Patch', kind: 'garden', center: [-245, -175], size: [46, 30], yaw: 0.3, y: null, flatten: true },
  greenhouses: { id: 'greenhouses', name: 'Greenhouses', kind: 'garden', center: [-320, -250], size: [84, 50], yaw: 0.3, y: null, flatten: true,
    houses: [0, 1, 2, 3].map((i) => ({ id: `greenhouse_${i + 1}`, name: `Greenhouse ${['One', 'Two', 'Three', 'Four'][i]}`, offset: [(i - 1.5) * 19, i % 2 ? 4 : -2], size: [10, 28], height: 8 })) },
  whomping_willow: { id: 'whomping_willow', name: 'Whomping Willow', kind: 'tree', center: [-400, -440], radius: 16, height: 20, clearing: 60, y: null },
  hagrid_hut: { id: 'hagrid_hut', name: "Gamekeeper's Hut", kind: 'building', center: [-478, -170], size: [9, 7], yaw: Math.PI / 2 + 0.1, y: null, flatten: true, pad: 16,
    note: 'Door (local +Z) faces the castle. Novels: small wooden hut. SPEC 05: stone hut.' },
  pumpkin_patch: { id: 'pumpkin_patch', name: 'Pumpkin Patch', kind: 'garden', center: [-500, -160], size: [18, 16], yaw: 0.1, y: null, follow: 'hagrid_hut' },
  paddock: { id: 'paddock', name: 'Paddock', kind: 'field', center: [-560, -10], size: [70, 50], yaw: 0.15, y: null, flatten: true },
  quidditch_pitch: { id: 'quidditch_pitch', name: 'Quidditch Pitch', kind: 'pitch', center: [560, -470], size: [152, 55], yaw: -0.45, y: null, flatten: true, pad: 40,
    hoopHeight: 15.24, stands: [104, 56], changingRooms: [478, -392], broomshed: [462, -408] },
  beech_tree: { id: 'beech_tree', name: 'Lakeside Beech', kind: 'tree', center: [-392, 66], radius: 8 },
  white_tomb: { id: 'white_tomb', name: 'White Tomb', kind: 'monument', center: [-318, 58], size: [5, 3], yaw: 0.2 },
  shore_walk: { id: 'shore_walk', name: 'Western Shore', kind: 'shore', center: [-370, 70], radius: 60 },
  gates: { id: 'gates', name: 'Winged Boar Gates', kind: 'gate', center: [700, -640], yaw: -1.2, width: 10 },
};

export const FOREST = {
  id: 'forbidden_forest', name: 'Forbidden Forest',
  outline: [[-610, 130], [-600, 30], [-540, -70], [-508, -150], [-520, -240], [-500, -330], [-480, -430], [-440, -530], [-350, -610], [-270, -720], [-230, -900],
    [-260, -1150], [-380, -1500], [-700, -2000], [-1500, -2300], [-2500, -1700], [-2900, -700], [-2700, 300], [-2000, 420], [-1650, 280], [-1300, 130], [-1000, 150], [-800, 100]],
  clearings: [
    { id: 'forest_fork', name: 'Fork in the Path', center: [-660, -230], radius: 14 },
    { id: 'unicorn_glade', name: 'Unicorn Glade', center: [-930, -470], radius: 40 },
    { id: 'centaur_glade', name: 'Centaur Glade', center: [-800, -820], radius: 45 },
    { id: 'acromantula_hollow', name: 'Spider Hollow', center: [-1550, -760], radius: 70 },
    { id: 'thestral_grove', name: 'Thestral Grove', center: [-620, -1080], radius: 40 },
    { id: 'ancient_tree', name: 'Elder Oak', center: [-1180, -260], radius: 38 },
  ],
};

// ---------------- Village, station, railway ----------------
export const VILLAGE = {
  id: 'hogsmeade', name: 'Hogsmeade', center: [1560, 1060], radius: 210, y: 24,
  highStreet: [[1340, 1150], [1430, 1125], [1520, 1085], [1620, 1050], [1700, 990], [1760, 900]],
  lanes: [[[1520, 1085], [1530, 990], [1580, 910]], [[1620, 1050], [1660, 1140], [1690, 1200]], [[1430, 1125], [1420, 1040]]],
  landmarks: {
    three_broomsticks: [1556, 1056], honeydukes: [1596, 1076], hogs_head: [1548, 950], post_office: [1478, 1122], shrieking_shack: [1790, 1330],
  },
  houseCount: 70,
};
export const STATION = { id: 'hogsmeade_station', name: 'Hogsmeade Station', center: [1290, 1250], yaw: 0.42, length: 120, y: 16, landing: [1170, 0, 1165] };

// Railway [x, z]; rail-top heights are derived from the terrain when the plan is built (points become [x,y,z]).
export const RAILWAY = {
  id: 'railway', gauge: 1.435,
  route: [[500, 3400], [560, 2900], [640, 2450], [760, 2080], [930, 1780], [1080, 1520], [1185, 1320], [1300, 1262],
    [1440, 1238], [1600, 1250], [1800, 1215], [2050, 1110], [2400, 900], [2900, 720], [3500, 640]],
  stationIndex: 7,
  viaducts: [{ id: 'glen_viaduct', name: 'Glen Viaduct', from: 3, to: 4, arches: 16, clearance: 38 }],
};

export const PATHS = [
  { id: 'drive', name: 'Castle Drive', kind: 'drive', width: 7, points: [[0, -103], [2, -160], [18, -240], [10, -340], [50, -450], [150, -560], [300, -610], [450, -640], [580, -630], [700, -640]] },
  { id: 'coach_road', name: 'Coach Road', kind: 'road', width: 6, points: [[700, -640], [880, -620], [1080, -520], [1260, -330], [1400, -100], [1520, 150], [1640, 380], [1730, 560], [1770, 740], [1760, 900]] },
  { id: 'station_path', name: 'Path to the Boats', kind: 'track', width: 2.2, points: [[1250, 1252], [1228, 1228], [1212, 1218], [1196, 1192], [1180, 1176]] },
  { id: 'station_road', name: 'Station Road', kind: 'road', width: 5, points: [[1296, 1236], [1320, 1190], [1340, 1150]] },
  { id: 'high_street', name: 'High Street', kind: 'street', width: 7, points: VILLAGE.highStreet },
  { id: 'shack_lane', name: 'Shack Lane', kind: 'track', width: 1.8, points: [[1690, 1200], [1730, 1270], [1780, 1322]] },
  { id: 'harbour_walk', name: 'Harbour Walk', kind: 'path', width: 3, points: [[-70, -160], [-48, -140], [-18, -122], [0, -106]] },
  { id: 'to_hut', name: 'Path to the Hut', kind: 'path', width: 2.6, points: [[1, -140], [-60, -175], [-150, -215], [-240, -225], [-300, -205], [-390, -185], [-470, -171]] },
  { id: 'to_greenhouses', name: 'Greenhouse Path', kind: 'path', width: 3, points: [[-150, -215], [-200, -190], [-228, -180], [-268, -200], [-300, -228]] },
  { id: 'to_willow', name: 'Track past the Willow', kind: 'track', width: 1.8, points: [[-335, -275], [-360, -340], [-372, -400], [-420, -500], [-470, -540]] },
  { id: 'forest_path', name: 'Forest Path', kind: 'track', width: 1.8, points: [[-474, -180], [-520, -205], [-590, -215], [-660, -230], [-760, -320], [-850, -400], [-930, -470], [-1120, -560], [-1330, -680], [-1550, -760]] },
  { id: 'forest_fork_north', name: 'North Fork', kind: 'track', width: 1.5, points: [[-660, -230], [-690, -420], [-740, -620], [-800, -820], [-720, -960], [-620, -1080]] },
  { id: 'forest_fork_west', name: 'West Fork', kind: 'track', width: 1.5, points: [[-760, -320], [-900, -300], [-1050, -270], [-1180, -260]] },
  { id: 'to_paddock', name: 'Paddock Path', kind: 'track', width: 2, points: [[-470, -165], [-500, -110], [-545, -38]] },
  { id: 'to_lake', name: 'Lake Path', kind: 'path', width: 2.6, points: [[-200, -190], [-225, -120], [-240, -40], [-275, 25], [-320, 50], [-385, 60], [-460, 70], [-520, 50], [-550, 18]] },
  { id: 'to_pitch', name: 'Pitch Path', kind: 'path', width: 4, points: [[16, -235], [110, -280], [190, -318], [212, -326], [256, -340], [330, -350], [410, -370], [470, -400], [505, -430]] },
  { id: 'to_flying_lawn', name: 'Flying Lawn Path', kind: 'path', width: 2.5, points: [[330, -350], [345, -285]] },
];

// ---------------- Water courses ----------------
// route: [x, z] from source to mouth. Surface heights are derived from terrain at build time -> points [[x,y,z]].
// `fixed` entries pin heights (used inside the gorge). `falls` = [{ at: routeIndex, drop }] creates a knickpoint.
export const STREAMS = [
  { id: 'linn_burn', name: 'Linn Burn', width: 7, route: [[420, -1500], [360, -1250], [300, -1020], [330, -820], [300, -680], [310, -580], [300, -520], [262, -450], [250, -390], [232, -330], [226, -270], [204, -200], [200, -130], [188, -60], [187, 10], [192, 75], [200, 130]], fixedFrom: 6 },
  { id: 'forest_burn', name: 'Forest Burn', width: 5, route: [[-1300, -1350], [-1180, -1080], [-1040, -820], [-900, -600], [-830, -450], [-800, -360], [-760, -230], [-770, -90], [-740, 40], [-745, 175]] },
  { id: 'south_burn', name: 'White Mare Burn', width: 10, route: [[-760, 2500], [-700, 2250], [-610, 2000], [-560, 1800], [-520, 1620], [-500, 1480], [-495, 1400], [-490, 1330]], falls: [{ at: 6, drop: 90, name: 'White Mare Falls' }] },
  { id: 'west_burn', name: 'Silver Thread', width: 7, route: [[-2300, 1500], [-2050, 1380], [-1800, 1250], [-1600, 1150], [-1440, 1080], [-1360, 1045], [-1300, 1010]], falls: [{ at: 5, drop: 80, name: 'Silver Thread' }] },
];
// Waterfalls on streams are generated from `falls`; these are additional fixed ones.
export const WATERFALLS = [
  { id: 'linn_falls', name: 'Linn Falls', stream: 'linn_burn', top: [187.5, 6.5, 18], bottom: [190, 0, 50], width: 9 },
  { id: 'cistern_fall', name: 'Cistern Fall', stream: null, top: [104, G - 21, 72], bottom: [106, 0, 88], width: 3.5, note: 'Castle outflow spilling off the east ledge' },
];

// ---------------- Bridges ----------------
export const BRIDGES = [
  { id: 'gorge_bridge', name: 'Linn Bridge', kind: 'stone_arch', from: [158, G + 12, 5], to: [214.5, G + 12, 9], width: 7, arches: 3, connects: ['bridge_tower', 'far_gate_tower'], level: 2, deck: 'open' },
  { id: 'high_bridge', name: 'High Bridge', kind: 'covered', from: [158, G + 42, 3], to: [214.5, G + 42, 8], width: 4, arches: 1, connects: ['bridge_tower', 'far_gate_tower'], level: 7, deck: 'covered' },
  { id: 'bridge_link', name: 'Gate Passage', kind: 'covered', from: [132, G + 12, 4], to: [142, G + 12, 4], width: 6, arches: 1, connects: ['east_range', 'bridge_tower'], level: 2, deck: 'covered', alsoLevels: [0, 7] },
  { id: 'drove_bridge', name: 'Old Drove Bridge', kind: 'stone_arch', span: 52, width: 6, arches: 1, onPath: 'to_pitch', over: 'linn_burn', ground: true },
  { id: 'coach_bridge', name: "King's Bridge", kind: 'stone_arch', span: 44, width: 8, arches: 3, onPath: 'drive', over: 'linn_burn', ground: true },
  { id: 'forest_bridge', name: "Foresters' Bridge", kind: 'stone_arch', span: 26, width: 3.5, arches: 1, onPath: 'forest_path', over: 'forest_burn', ground: true },
];
