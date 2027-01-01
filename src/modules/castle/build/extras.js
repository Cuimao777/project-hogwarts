// Site-wide works beyond individual buildings.
import * as skyline from './skyline.js';
import * as bridges from './bridges.js';
import * as cliff from './cliff.js';
import * as harbour from './harbour.js';
import * as courts from './courts.js';
import * as outworks from './outworks.js';
import * as junction from './junction.js';

const MODS = [['bridges', bridges], ['harbour', harbour], ['courts', courts], ['skyline', skyline], ['cliff', cliff], ['outworks', outworks], ['junction', junction]];

function guard(C, name, fn) {
  try { fn(C); } catch (e) {
    if (C.strict) throw e;
    console.error(`[castle] ${name} failed:`, e); (C.failures ||= []).push(name + ': ' + e.message);
    C.rec = true; C.lod = 0; C.g = null;
  }
}
export function plan(C) { for (const [n, m] of MODS) if (m.plan) guard(C, n + '.plan', m.plan); }
export function build(C) { for (const [n, m] of MODS) if (m.build) guard(C, n, m.build); }
