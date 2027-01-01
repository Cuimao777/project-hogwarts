// Extra viewpoints for the halls rooms: [name, room, position, target, fov]
const VIEWS = [
  ['hall_axis', 'great_hall', [-33, 66.4, -89], [-33, 72, -22], 68],
  ['hall_from_doors', 'great_hall', [-21.8, 66.5, -78.5], [-39, 71.5, -56], 68],
  ['hall_among_candles', 'great_hall', [-34.5, 70.5, -74], [-32, 70.5, -42], 65],
  ['hall_up', 'great_hall', [-33, 66, -55], [-32.8, 104, -51.5], 72],
  ['hall_west', 'great_hall', [-25, 67, -72], [-41, 76, -37], 70],
  ['hall_table', 'great_hall', [-25.6, 65.5, -48], [-24, 64.8, -46], 55],
  ['hall_high_table', 'great_hall', [-29.8, 66.8, -16.8], [-33, 66.3, -12], 58],
  ['entrance_from_stair', 'entrance_hall', [1.5, 71.8, -56.8], [-1, 68.5, -88], 72],
  ['entrance_hourglasses', 'entrance_hall', [-7.2, 66.4, -65.4], [-14, 67.4, -62], 65],
  ['high_table_chamber', 'high_table_chamber', [-32.8, 65.75, -3.6], [-30, 65.7, 6], 72],
  ['gryffindor_hearth', 'gryffindor_common', [64.6, 107.7, -57.8], [74, 108, -56.1], 66],
  ['gryffindor_portrait', 'gryffindor_common', [47.2, 107.65, -48.5], [50.75, 107.6, -49.8], 60],
  ['slytherin_back', 'slytherin_common', [52.5, -14.2, 64.4], [33, -14.1, 70.5], 72],
  ['slytherin_hearth', 'slytherin_common', [47.6, -14.25, 67.4], [55, -13.8, 69.4], 68],
  ['ravenclaw_statue', 'ravenclaw_common', [-126.68, 119.75, -74.645], [-133.944, 121.4, -86.081], 75],
  ['ravenclaw_knocker', 'ravenclaw_common', [-122.909, 119.65, -72.626], [-124.429, 119.6, -74.429], 72],
  ['hufflepuff_entry', 'hufflepuff_common', [-60.403, 57.7, 43.596], [-61.303, 57.8, 57.97], 72],
  ['dorm_gryffindor', 'gryffindor_dorm_3', [69.523, 125.75, -55.656], [58.204, 125.6, -59.553], 70],
  ['dorm_ravenclaw', 'ravenclaw_dorm_2', [-122.562, 137.75, -75.464], [-133.796, 138.2, -79.553], 70],
  ['dorm_slytherin', 'slytherin_dorm_2', [5.1, -14.3, 64.8], [4.2, -14.5, 76], 72],
  ['dorm_hufflepuff', 'hufflepuff_dorm_1', [-25.552, 56.65, 12.813], [-21.716, 56.1, 19.784], 75],
];

/** Suggested camera for a room. */
export function viewOf(W, room, i = 0) {
  if (!room?.built) return null;
  const list = [];
  const own = W.ctx.plan.viewpoints?.[room.id]; if (own) list.push(own);
  for (const [, id, position, target, fov] of VIEWS) if (id === room.id) list.push({ position, target, fov });
  if (list.length) { const v = list[i % list.length]; return { position: v.position, target: v.target, fov: v.fov || 65 }; }
  const s = room.spawns[0]; if (!s) return null;
  const position = [s.pos[0], s.pos[1] + 1.7, s.pos[2]];
  const far = Math.hypot(room.cx - position[0], room.cz - position[2]) > 1.5;
  return { position, target: far ? [room.cx, room.y + 1.4, room.cz] : [position[0] + Math.sin(s.yaw) * 5, position[1] - 0.2, position[2] + Math.cos(s.yaw) * 5], fov: 70 };
}

export function addViews(W) {
  for (const [name, room, position, target, fov] of VIEWS) if (W.byId.get(room)?.built) W.ctx.addViewpoint?.('halls_' + name, { position, target, fov });
}
