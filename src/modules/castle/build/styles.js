// Architectural language per era.
export const STYLES = {
  founders: {
    wall: 'founders', trim: 'trim_dark', roof: 'stoneslate', spire: 'stoneslate', accent: 'trim_dark',
    arch: 'round', surround: 'heavy', depth: 0.75, sw: 0.35, tracery: ['none', 'none', 'norman'], hood: false, sill: 'plain',
    buttress: 'raking', eave: 'machicolation', gable: 'plain', pitch: 1.0, course: 'band', courseEvery: 3, quoins: false,
    pinnacle: null, turretRoof: 'cone', ornament: 0.1, merlon: 'rough', chimney: 'square', dormer: 'plain', shafts: false, gothic: false,
  },
  romanesque: {
    wall: 'romanesque', trim: 'trim_warm', roof: 'stoneslate', spire: 'slate_moss', accent: 'trim_warm',
    arch: 'round', surround: 'norman', depth: 0.6, sw: 0.36, tracery: ['none', 'norman', 'norman'], hood: true, sill: 'plain',
    buttress: 'pilaster', eave: 'corbel', gable: 'coped', pitch: 1.0, course: 'roll', courseEvery: 2, quoins: true,
    pinnacle: 'stout', turretRoof: 'cone', ornament: 0.3, merlon: 'plain', chimney: 'round', dormer: 'plain', shafts: true, gothic: false,
  },
  earlyEnglish: {
    wall: 'earlyEnglish', trim: 'trim', roof: 'slate_blue', spire: 'earlyEnglish', accent: 'shaft',
    arch: 'lancet', surround: 'gothic', depth: 0.55, sw: 0.32, tracery: ['single', 'y', 'geometric'], hood: true, sill: 'moulded',
    buttress: 'stepped', eave: 'corbel', gable: 'coped', pitch: 1.25, course: 'string', courseEvery: 2, quoins: false,
    pinnacle: 'needle', turretRoof: 'spire', ornament: 0.5, merlon: 'plain', chimney: 'octagonal', dormer: 'gablet', shafts: true, gothic: true,
  },
  decorated: {
    wall: 'decorated', trim: 'trim_warm', roof: 'slate_green', spire: 'decorated', accent: 'trim_warm',
    arch: 'gothic', surround: 'rich', depth: 0.6, sw: 0.36, tracery: ['single', 'flowing', 'flowing'], hood: true, sill: 'moulded',
    buttress: 'gabled', eave: 'parapet', gable: 'crocketed', pitch: 1.2, course: 'string', courseEvery: 1, quoins: false,
    pinnacle: 'crocketed', turretRoof: 'spire', ornament: 1.0, merlon: 'pierced', chimney: 'octagonal', dormer: 'gablet', shafts: true, gothic: true,
  },
  perpendicular: {
    wall: 'perpendicular', trim: 'trim_pale', roof: 'slate_blue', spire: 'lead', accent: 'trim_pale',
    arch: 'tudor', surround: 'perp', depth: 0.45, sw: 0.28, tracery: ['single', 'perpendicular', 'perpendicular'], hood: true, sill: 'moulded',
    buttress: 'panelled', eave: 'battlement', gable: 'coped', pitch: 0.8, course: 'string', courseEvery: 1, quoins: false,
    pinnacle: 'crocketed', turretRoof: 'ogee', ornament: 0.7, merlon: 'pierced', chimney: 'cluster', dormer: 'flat', shafts: false, gothic: true,
  },
  towerhouse: {
    wall: 'towerhouse', trim: 'trim_warm', roof: 'slate', spire: 'slate', accent: 'trim_warm',
    arch: 'flat', surround: 'scots', depth: 0.3, sw: 0.3, tracery: ['none', 'cross', 'cross'], hood: false, sill: 'plain',
    buttress: null, eave: 'corbelled', gable: 'crow', pitch: 1.2, course: 'roll', courseEvery: 4, quoins: true,
    pinnacle: null, turretRoof: 'witch', ornament: 0.2, merlon: 'plain', chimney: 'stack', dormer: 'pediment', shafts: false, gothic: false, scots: true,
  },
  baronial: {
    wall: 'baronial', trim: 'trim_red', roof: 'slate_purple', spire: 'slate_scale', accent: 'trim_red',
    arch: 'gothic', surround: 'scots', depth: 0.35, sw: 0.3, tracery: ['single', 'y', 'geometric'], hood: true, sill: 'moulded',
    buttress: 'stepped', eave: 'corbelled', gable: 'crow', pitch: 1.3, course: 'roll', courseEvery: 2, quoins: true,
    pinnacle: 'needle', turretRoof: 'witch', ornament: 0.6, merlon: 'plain', chimney: 'cluster', dormer: 'crow', shafts: false, gothic: false, scots: true,
  },
};
for (const k in STYLES) STYLES[k].id = k;

/** Per-building overrides for variety within an era. */
const OVR = {
  great_hall: { wall: 'earlyEnglish', trim: 'trim_warm', roof: 'slate_band', tracery: ['single', 'geometric', 'geometric'] },
  entrance_block: { wall: 'romanesque', roof: 'slate_moss' },
  keep: { wall: 'founders', trim: 'trim_dark', roof: 'slate' },
  astronomy_tower: { wall: 'earlyEnglish', trim: 'trim', roof: 'lead', spire: 'lead' },
  gryffindor_tower: { wall: 'towerhouse', trim: 'trim_warm', roof: 'slate_warm', spire: 'slate_warm' },
  ravenclaw_tower: { wall: 'perpendicular', trim: 'trim_pale', roof: 'copper', spire: 'copper' },
  headmaster_tower: { roof: 'copper', spire: 'copper' },
  west_tower: { wall: 'rubble', roof: 'stoneslate', spire: 'stoneslate' },
  bell_tower: { roof: 'slate_blue', spire: 'slate_blue' },
  north_tower: { wall: 'harl', roof: 'slate_purple', spire: 'slate_purple', cap: 'bell' },
  east_south_range: { wall: 'harl', roof: 'slate_purple' },
  northeast_range: { wall: 'sand', roof: 'slate_purple', gable: 'crow' },
  outer_north: { wall: 'harl' },
  sentinel_tower: { wall: 'towerhouse', roof: 'slate', spire: 'slate_scale', cap: 'caphouse' },
  southeast_tower: { wall: 'harl', roof: 'slate_blue', spire: 'slate_blue', cap: 'caphouse' },
  charms_range: { roof: 'slate_blue' },
  hospital_range: { wall: 'granite', roof: 'slate_purple', pitch: 0.9, gable: 'crow' },
  cloister_south: { roof: 'slate_green' },
  cross_range: { roof: 'slate_blue', tracery: ['single', 'geometric', 'geometric'] },
  library_wing: { roof: 'slate_band' },
  east_north_range: { wall: 'sand', roof: 'slate_green', tracery: ['single', 'y', 'reticulated'] },
  east_range: { wall: 'perpendicular', roof: 'lead' },
  north_range: { wall: 'granite', roof: 'slate_moss', eave: 'battlement', gable: 'crow' },
  southwest_range: { roof: 'stoneslate', gable: 'crow', dormer: 'crow' },
  scriptorium: { wall: 'rubble', roof: 'shingle' },
  kitchens_yard_range: { wall: 'rubble', roof: 'shingle' },
  postern_range: { roof: 'slate_moss' },
  outer_south: { wall: 'rubble', roof: 'slate_moss', gable: 'crow' },
  outer_hall: { roof: 'slate_purple' },
  armoury: { wall: 'whin', roof: 'slate', eave: 'machicolation', gable: 'crow' },
  // the blizzard film frames this standard in close-up
  lake_tower: { roof: 'slate_moss', spire: 'slate_moss', cap: 'hoard', standard: { top: 175, len: 6.5 } },
  lower_west_tower: { wall: 'rubble', cap: 'bell' },
  lower_mid_tower: { wall: 'granite', roof: 'slate_purple', spire: 'slate_purple', cap: 'helm' },
  water_gate_tower: { cap: 'hoard', spire: 'shingle' },
  muniment_tower: { wall: 'sand', spire: 'slate_blue' },
  northeast_tower: { cap: 'bell', spire: 'slate_purple' },
  outer_north_tower: { wall: 'whin', cap: 'helm', spire: 'slate_green' },
  lantern_tower: { roof: 'copper_dark', spire: 'copper_dark' },
  chapter_house: { roof: 'lead', spire: 'lead' },
  infirmary_annex: { spire: 'slate_green', cap: 'helm' },
  northwest_turret_tower: { wall: 'harl', roof: 'slate_blue' },
  chancery_tower: { roof: 'copper_dark', spire: 'copper_dark', cap: 'flare' },
  hall_chamber: { roof: 'lead' },
  lower_east_range: { roof: 'stoneslate' },
};
const cache = new Map();
export function styleOf(b) {
  const id = b.parent && OVR[b.parent] ? b.parent : b.id;
  const key = b.style + ':' + (OVR[id] ? id : '');
  if (!cache.has(key)) cache.set(key, { ...(STYLES[b.style] || STYLES.earlyEnglish), ...(OVR[id] || {}) });
  return cache.get(key);
}
export const isStoneRoof = (m) => ['earlyEnglish', 'decorated', 'perpendicular', 'romanesque', 'trim', 'founders'].includes(m);

/** Per-building cast of the stone and roof, so neighbours of one era still differ. */
export function buildingTint(b) {
  let h = 2166136261; for (let i = 0; i < b.id.length; i++) h = Math.imul(h ^ b.id.charCodeAt(i), 16777619);
  const r = (k) => (((Math.imul(h ^ (k * 0x9e3779b1), 0x85ebca6b) >>> 8) & 0xffff) / 65535);
  const v = 0.9 + r(1) * 0.24, w = (r(2) - 0.5) * 0.2, rv = 0.85 + r(3) * 0.3, rw = (r(4) - 0.5) * 0.2;
  return { wall: [v * (1 + w), v, v * (1 - w * 1.2)], roof: [rv * (1 + rw), rv, rv * (1 - rw)] };
}
