// Library pack: the galleried Library and the Restricted Section.
import './common.js';
import { registerKit } from './props.js';
import { buildHall } from './main.js';
import { ceilAt } from './ceiling.js';
import { buildRestricted, rCeilAt } from './forbidden.js';

export default {
  kit: registerKit,
  doors: {
    door_715: { style: 'fine', mw: 0.26 },
    door_restricted: { h: 3.7, maxRise: 1.5, plain: true },
  },
  rooms: {
    library: {
      style: { wall: 'library_stone', trim: 'trim_warm', floor: 'library_floor', ceiling: 'custom', wallTop: 11.4, ceilAt, cornice: false, plinth: false, shafts: false, arch: 'gothic' },
      look: { min: 0.85, bounce: [0.02, 0.012, 0.0065], day: 0.28, base: [0.003, 0.004, 0.007], haze: 0.0015, topFall: 0.55, grime: 0.4 },
      reroute: true,
      fixtures: false,
      build: buildHall,
    },
    restricted_section: {
      style: { wall: 'library_rstone', trim: 'library_rtrim', floor: 'library_flags', ceiling: 'custom', wallTop: 11.4, ceilAt: rCeilAt, cornice: false, plinth: false, shafts: false, glassTint: [0.55, 0.68, 0.9] },
      look: { min: 0.7, bounce: [0.005, 0.008, 0.012], day: 0.04, base: [0.002, 0.003, 0.005], fill: [0.001, 0.002, 0.004], haze: 0.005, topFall: 0.3, grime: 0.9, damp: 0.1 },
      reroute: true,
      fixtures: false,
      build: buildRestricted,
    },
  },
};
