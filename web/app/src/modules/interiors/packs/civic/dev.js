// Civic pack: hospital wing, matron's office, prefects' bathroom, staff room and the out-of-order washroom.
import './mats.js';
import { installShaders } from './shader.js';
import { registerProps } from './props.js';
import { registerChairs } from './chairs.js';
import { hospitalDef, preHospital } from './hospital.js';
import { matronDef, preMatron } from './matron.js';
import { bathDef, preBath } from './bath.js';
import { staffDef, preStaff } from './staff.js';
import { myrtleDef, preMyrtle } from './myrtle.js';

export default {
  kit(K) { registerProps(K); registerChairs(K); },
  pre(W) { preHospital(W); preMatron(W); preBath(W); preStaff(W); preMyrtle(W); },
  async init(W, ctx) { try { await installShaders(W, ctx); } catch (e) { console.warn('[civic] shaders', e); } },
  rooms: { hospital_wing: hospitalDef, matron_office: matronDef, prefects_bathroom: bathDef, staff_room: staffDef, myrtle_bathroom: myrtleDef },
  doors: { door_296: { style: 'oak' }, door_295: { style: 'oak' }, door_178: { style: 'fine' }, door_25: { style: 'fine' }, door_79: { style: 'oak' } },
};
