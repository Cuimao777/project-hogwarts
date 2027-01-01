// House dormitories: one crafted template per house, reused across its seven years.
import { defineMats } from './dorm_kit.js';
import { dormDoors } from './dorm_doors.js';
import * as gryffindor from './dorm_gryff.js';
import * as ravenclaw from './dorm_rav.js';
import * as slytherin from './dorm_sly.js';
import * as hufflepuff from './dorm_huff.js';

const HOUSES = { gryffindor, ravenclaw, slytherin, hufflepuff };

export default {
  builders: Object.entries(HOUSES).map(([house, H]) => ({
    name: 'dorm_' + house,
    match: (r) => r.kind === 'dorm' && r.house === house,
    opts: (r) => ({ look: { ...H.look }, ...(H.opts ? H.opts(r) : {}) }),
    build(room, W) { defineMats(W); return H.build(room, W); },
  })),
  doors: (W) => {
    defineMats(W);
    // start any shader compilation early so that it overlaps geometry building
    for (const [house, H] of Object.entries(HOUSES)) if (H.prepare && W.rooms.some((r) => r.plan.kind === 'dorm' && r.house === house)) H.prepare(W);
    return dormDoors(W);
  },
};
