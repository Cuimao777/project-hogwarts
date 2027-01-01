// Classes pack: Defence Against the Dark Arts and Charms, with their masters' offices.
import './common.js';
import { registerKit } from './props.js';
import { dadaDef } from './dada.js';
import { dadaOfficeDef } from './dada_office.js';
import { charmsDef, charmsPre } from './charms.js';
import { flitwickDef } from './flitwick.js';

export default {
  kit: registerKit,
  pre(W) { charmsPre(W); },
  rooms: { dada_classroom: dadaDef, dada_office: dadaOfficeDef, charms_classroom: charmsDef, flitwick_office: flitwickDef },
};
