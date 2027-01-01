import { GARGOYLES } from '../kit/sculpt/gargoyles.js';
import { GROTESQUES } from '../kit/sculpt/grotesques.js';
import { STATUES } from '../kit/sculpt/statues.js';
import { BEASTS } from '../kit/sculpt/beasts.js';
import { RELIEFS } from '../kit/sculpt/reliefs.js';

/** kit prefix -> [factory list, factory index] */
export const SCULPT_LISTS = { garg: GARGOYLES, grot: GROTESQUES, stat: STATUES, beast: BEASTS, relief: RELIEFS };
export function sculptJob(name) {
  const m = /^(garg|grot|stat|beast|relief)(\d+)$/.exec(name);
  return m && SCULPT_LISTS[m[1]][+m[2]] ? { kind: m[1], i: +m[2] } : null;
}
