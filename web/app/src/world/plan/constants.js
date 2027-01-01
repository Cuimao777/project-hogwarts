// Fundamental world constants. Changing these moves everything.
export const WATER_LEVEL = 0;
/** Elevation of the castle ground floor (G). */
export const G = 64;
export const STOREY = 6;
/** Absolute floor elevation for a castle level. 0 = ground, 1..7 upper floors, 8+ tower levels, -1 basement, -2 dungeons, -3 deep dungeons, -4 under-lake. */
export const LEVELS = { '-1': G - 9, '-2': G - 18, '-3': 22, '-4': -16, '-5': -48 };
export const levelY = (n) => (n >= 0 ? G + n * STOREY : LEVELS[n] ?? G + n * 9);
export const levelName = (n) => (n === 0 ? 'G' : n > 0 ? String(n) : { '-1': 'B1', '-2': 'D1', '-3': 'D2', '-4': 'L1', '-5': 'C1' }[n] || 'B' + -n);

export const STYLES = {
  founders:     { name: 'Founders (pre-Romanesque)', era: 990,  wall: 'stone_dark',  roof: 'slate',       trim: 'stone_dark',  window: 'round',   desc: 'Massive cyclopean masonry fused with the living rock; tiny deep openings.' },
  romanesque:   { name: 'Romanesque',                era: 1120, wall: 'stone_rubble', roof: 'slate',      trim: 'stone',       window: 'round',   desc: 'Thick walls, round arches, pilaster buttresses.' },
  earlyEnglish: { name: 'Early English Gothic',      era: 1230, wall: 'stone',       roof: 'slate_blue',  trim: 'stone_trim',  window: 'lancet',  desc: 'Tall lancets, steep roofs, needle pinnacles.' },
  decorated:    { name: 'Decorated Gothic',          era: 1320, wall: 'stone_warm',  roof: 'slate_green', trim: 'stone_light', window: 'gothic',  desc: 'Flowing tracery, crocketed spires, ogee arches.' },
  perpendicular:{ name: 'Perpendicular Gothic',      era: 1450, wall: 'stone_light', roof: 'roof_lead',   trim: 'stone_trim',  window: 'tudor',   desc: 'Large gridded windows, flatter roofs behind pierced parapets.' },
  towerhouse:   { name: 'Scots tower house',         era: 1560, wall: 'stone_cold',  roof: 'slate',       trim: 'stone',       window: 'mullion', desc: 'Sheer harled masses bursting into bartizans and crowsteps.' },
  baronial:     { name: 'Scots Baronial',            era: 1860, wall: 'sandstone',   roof: 'slate_blue',  trim: 'stone_trim',  window: 'gothic',  desc: 'Clustered conical turrets and busy skylines.' },
};
