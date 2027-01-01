// Registry of every modular part, generated for all LODs at start-up.
import { Library, Part } from './mesher.js';
import { buildHead } from './head.js';
import { buildHand } from './body.js';
import { GARMENTS as G } from './wardrobe.js';
import { buildHair, buildBeard, STYLES } from './hair.js';
import { COSTUMES, quidBody, quidRobe, winterCloak, hoodUp } from './costumes.js';
import { HATS, buildHat, buildEarmuffs, buildGlasses, buildBadge } from './hats.js';
import { PROPS } from './props.js';
import { B } from './rig.js';
import { SINGLE_SEX } from './staff.js';

export const PART_DEFS = {};
const def = (name, fn, maxLod = 3) => { PART_DEFS[name] = { fn, maxLod }; };

for (const fem of [0, 1]) {
  const s = fem ? 'f' : 'm';
  def('head_' + s, (P) => buildHead(P, fem));
  def('hands_' + s, (P) => { for (let k = 0; k < 2; k++) buildHand(P, k, { scale: fem ? 0.92 : 1 }); });
  for (const t of ['jumper', 'waistcoat']) { def(`${t}_${s}`, (P) => G.schoolTop(P, fem, t, false)); def(`${t}C_${s}`, (P) => G.schoolTop(P, fem, t, true)); }
  def('shirt_' + s, (P) => G.schoolTop(P, fem, 'shirt', false));
  def('trousers_' + s, (P) => G.trousers(P, fem));
  def('trousers_' + s + 'C', (P) => G.trousers(P, fem, { covered: true }));
  def('trousersW_' + s, (P) => G.trousers(P, fem, { covered: true, boot: 0.2 }));
  def('robe_' + s, (P) => G.schoolRobe(P, fem));
  def('scarf_' + s, (P) => G.scarf(P, fem));
  def('scarfB_' + s, (P) => G.scarf(P, fem, { backTail: true, long: true }));
  def('scarfW_' + s, (P) => G.scarf(P, fem, { thick: 1.3, long: true, out: 0.035 }));
  def('quid_' + s, (P) => quidBody(P, fem));
  def('quidRobe_' + s, (P) => quidRobe(P, fem));
  def('cloak_' + s, (P) => winterCloak(P, fem, true));
  def('cloakN_' + s, (P) => winterCloak(P, fem, false));
  def('hoodUp_' + s, (P) => hoodUp(P, fem));
  def('badge_' + s, (P) => buildBadge(P, fem, true), 1);
  def('badgeIn_' + s, (P) => buildBadge(P, fem, false), 1);
  for (const c of ['gown', 'frock', 'robe', 'gaunt', 'caretaker', 'coach', 'staffA']) def(`c_${c}_${s}`, (P) => COSTUMES[c](P, fem));
}
for (const [c, fem] of Object.entries(SINGLE_SEX)) def('c_' + c, (P) => COSTUMES[c](P, fem));
def('skirt_f', (P) => G.skirtLegs(P, 1));
def('skirt_fC', (P) => G.skirtLegs(P, 1, { covered: true }));
def('skirtW_f', (P) => G.skirtLegs(P, 1, { covered: true, boot: 0.36 }));

const FEM_HAIR = new Set(['bob', 'long', 'wavy', 'curlylong', 'ponytail', 'braid', 'braids2', 'bun', 'lowbun', 'halfup', 'pixie', 'lob', 'wild', 'reader']);
for (const st of Object.keys(STYLES)) def('hair_' + st, (P) => buildHair(P, st, FEM_HAIR.has(st) ? 1 : 0));
for (const b of ['short', 'medium', 'long', 'bushy', 'goatee', 'moustache']) def('beard_' + b, (P) => buildBeard(P, b), b === 'moustache' || b === 'short' || b === 'goatee' ? 2 : 3);
for (const h of Object.keys(HATS)) def('hat_' + h, (P) => buildHat(P, h));
def('earmuffs', buildEarmuffs, 2);
for (const g of ['round', 'square', 'half', 'goggle']) def('glasses_' + g, (P) => buildGlasses(P, g), 1);

const VARIANTS = { wand: 4, book: 4, bookOpen: 4, bookDesk: 4, broom: 4, goblet: 4, quill: 4, morsel: 2 };
const SMALL = new Set(['wand', 'quill', 'fork', 'letter', 'paper', 'goblet', 'ladle', 'morsel']);
for (const [n, fn] of Object.entries(PROPS)) {
  const nv = VARIANTS[n] || 1, maxLod = n === 'broom' || n === 'lantern' ? 3 : SMALL.has(n) ? (n === 'wand' || n === 'goblet' ? 2 : 1) : 2;
  for (let v = 0; v < nv; v++) {
    const key = nv > 1 ? n + v : n;
    if (n !== 'paper') def('p_' + key, (P) => fn(P, B.propA, v), maxLod);
    if (n === 'book' || n === 'bookOpen' || n === 'paper') def('q_' + key, (P) => fn(P, B.propB, v), maxLod);
  }
}

export function buildLibrary(filter) {
  const lib = new Library();
  const timing = {};
  for (const [name, d] of Object.entries(PART_DEFS)) {
    if (filter && !filter(name)) continue;
    const t0 = performance.now();
    for (let l = 0; l <= d.maxLod; l++) { const P = new Part(lib, name, l); d.fn(P); P.finish(); }
    timing[name] = performance.now() - t0;
  }
  lib.timing = timing;
  return lib;
}
