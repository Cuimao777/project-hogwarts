// Towers pack: the headmaster's office and the Divination classroom.
import './util.js';
import { officeDef } from './study.js';
import { registerOfficeProps } from './office_props.js';
import { registerInstruments } from './instruments.js';
import { divDef } from './divination.js';
import { registerDivProps } from './div_props.js';
import { installShader } from './shader.js';

export default {
  kit(K) { registerOfficeProps(K); registerInstruments(K); registerDivProps(K); },
  async init(W, ctx) { try { await installShader(W, ctx); } catch (e) { console.warn('[towers] shader', e); } },
  rooms: { headmaster_office: officeDef, divination_classroom: divDef },
  cores: {
    gargoyle_stair: { tread: 'towers_tread', soffit: 'towers_stone', newel: 'towers_marble', rail: 'iron', railMat: 'towers_iron' },

  },
};
