import { moody } from './common.js';
import { registerKit } from './props.js';
import { classroomDef, CLASS_H } from './potions.js';
import { officeDef, storeDef } from './office.js';
import { corridorDefs } from './corridors.js';
import { hallDefs } from './halls.js';
import { chamberDef } from './chamber.js';

// per-room light shaping: [radius scale, intensity scale]
const MOOD = { potions_classroom: [0.62, 1.5], potions_office: [0.6, 1.6], potions_store: [0.62, 1.5], dungeon_corridor: [0.62, 1.2], dungeon_corridor_s: [0.62, 1.2], dungeon_stair_foot: [0.65, 1.2], dungeon_3: [0.8, 1.2], dungeon_hall: [0.7, 1.4] };
const rooms = { potions_classroom: classroomDef, potions_office: officeDef, potions_store: storeDef, ...corridorDefs, ...hallDefs };
for (const k of Object.keys(rooms)) rooms[k] = moody(rooms[k], ...(MOOD[k] || [0.65, 1.4]));
rooms.chamber_of_secrets = chamberDef;

export default {
  kit: registerKit,
  pre(W) {
    W.raise('potions_classroom', Math.min(CLASS_H, W.headroom('potions_classroom')));
    const S = W.L.get('potions_store');
    for (const P of S?.portals || []) if (!P.link.off) W.doorOv[P.link.id] = { style: 'heavy', locked: true, prompt: '私人储藏室已上锁 Private stores are locked' };
  },
  rooms,
  cores: { dungeon_stair: { tread: 'dungeons_trim', soffit: 'dungeons_stone', newel: 'dungeons_trim', rail: 'iron' }, deep_stair: { tread: 'trim_dark', soffit: 'stone_dark', newel: 'trim_dark', rail: 'iron' } },
};
