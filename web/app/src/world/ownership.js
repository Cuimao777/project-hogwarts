// Which interior module builds which room. Shared, read-only contract for the parallel interior teams.
//   'halls'     -> src/modules/interiors-halls
//   'enchanted' -> src/modules/interiors-enchanted
//   'core'      -> src/modules/interiors

const HALLS = new Set(['great_hall', 'entrance_hall', 'high_table_chamber', 'hero_study',
  'gryffindor_common', 'slytherin_common', 'ravenclaw_common', 'hufflepuff_common']);

/** @param {string|{id:string}} room */
export function roomOwner(room) {
  const id = typeof room === 'string' ? room : room?.id;
  if (!id) return null;
  if (id.startsWith('ext:')) return null;
  if (HALLS.has(id) || /^(gryffindor|slytherin|ravenclaw|hufflepuff)_dorm_\d+$/.test(id)) return 'halls';
  if (id.startsWith('ror_') && id !== 'ror_corridor') return 'enchanted';
  return 'core';
}

/** Door leaves belong to 'halls' when either side is a halls room, otherwise to 'core'. */
export function doorOwner(door) {
  return roomOwner(door.a) === 'halls' || roomOwner(door.b) === 'halls' ? 'halls' : 'core';
}

/** Geometry and collision of the marble staircase belong to 'halls'; every other stair to 'core'. */
export function stairOwner(stair) {
  return stair.key === 'marble_stair' || stair.id === 'stair_010' ? 'halls' : 'core';
}
