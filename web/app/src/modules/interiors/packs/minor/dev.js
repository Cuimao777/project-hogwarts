// `minor` interiors pack: trophy room, seventh-floor corridors, galleries and lesser classrooms.
import './common.js';
import { installShader } from './shader.js';
import { registerProps } from './props.js';
import { trophyDef } from './trophy.js';
import { rorDef, fatLadyDef, raiseFatLady } from './corridors.js';
import { galleryDef, anteDef } from './gallery.js';
import { erisedDef, trapDef, cutTrapdoor } from './secrets.js';
import { caretakerDef } from './caretaker.js';
import { historyDef, arithDef } from './classes.js';
import { muggleDef } from './muggle.js';

export default {
  name: 'minor',
  kit(K) { registerProps(K); },
  pre(W) { raiseFatLady(W); cutTrapdoor(W); },
  async init(W, ctx) { try { await installShader(W, ctx); } catch (e) { console.warn('[minor] shader', e); } },
  doors: {
    door_539: { style: 'fine' }, door_541: { style: 'heavy' }, door_609: { style: 'oak' },
    door_228: { style: 'fine' }, door_229: { style: 'fine' }, door_230: { style: 'oak' }, door_234: { style: 'oak' },
    door_137: { style: 'oak' }, door_106: { style: 'heavy' }, door_20: { style: 'heavy' },
    door_263: { style: 'oak' }, door_213: { style: 'fine' }, door_463: { style: 'oak' },
  },
  rooms: {
    trophy_room: trophyDef,
    ror_corridor: rorDef,
    fat_lady_corridor: fatLadyDef,
    armour_gallery: galleryDef,
    antechamber: anteDef,
    erised_classroom: erisedDef,
    filch_office: caretakerDef,
    forbidden_corridor_room: trapDef,
    history_classroom: historyDef,
    arithmancy_classroom: arithDef,
    muggle_studies: muggleDef,
  },
};
