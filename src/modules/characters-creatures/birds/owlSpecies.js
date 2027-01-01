import { col, mix3, jitterCol, mul } from '../core/util.js';
import { OWL_SHAPES } from './owl.js';

// span in metres; share of the population; traits 0..1
export const SPECIES = {
  tawny: {
    label: 'Tawny owl', share: 0.30, size: 1.0, speed: 9, flapHz: 3.6, night: 0.9, energy: 0.45, bold: 0.5,
    morphs: [
      { dorsal: '#6f5036', ventral: '#b09a7e', accent: '#80583a', dark: '#33261c', pale: '#cfc4b0', disc: '#a08a72', rim: '#4a3626', under: '#b8a488', iris: '#2a1a10', beak: '#8f8468', mask: '#5a4030' },
      { dorsal: '#6e6254', ventral: '#b5ab9a', accent: '#7d6a55', dark: '#2c2620', pale: '#d6d0c4', disc: '#a39a8c', rim: '#3a322a', under: '#b0a898', iris: '#2a1a10', beak: '#8c8670', mask: '#55493c' },
      { dorsal: '#8a4e2a', ventral: '#c09a70', accent: '#a0602e', dark: '#33200f', pale: '#dcc8a8', disc: '#b08a66', rim: '#4a2a16', under: '#c0a080', iris: '#2e1a0e', beak: '#94866a', mask: '#6a4028' },
    ],
    p0: [0.9, 0.25, 0.7, 0], darkAmt: 0.75, paleAmt: 0.5, p2: [0.9, 0.35, 5, 0.42], p3: [0.08, 0.8, 0.45, 0.7], rings: 0.5, maskW: 0.6, pupil: 0.55, rimFleck: 0.5,
  },
  barn: {
    label: 'Barn owl', share: 0.24, size: 0.98, speed: 8.5, flapHz: 3.4, night: 0.85, energy: 0.55, bold: 0.45,
    morphs: [
      { dorsal: '#b08a58', ventral: '#d8d2c6', accent: '#8c8884', dark: '#3a3430', pale: '#e4e0d8', disc: '#dcd6cc', rim: '#8a6440', under: '#d8d2c8', iris: '#241812', beak: '#c8b8a0', mask: '#8a5a3a' },
      { dorsal: '#a87a48', ventral: '#cfb48c', accent: '#807c7a', dark: '#352c26', pale: '#e0d4c0', disc: '#d8c8b0', rim: '#7a5434', under: '#d0b898', iris: '#241812', beak: '#c8b49a', mask: '#7a4a2c' },
      { dorsal: '#b89a70', ventral: '#e0dcd4', accent: '#9a9896', dark: '#403a36', pale: '#e8e4de', disc: '#e2ded8', rim: '#a07c58', under: '#e0dcd4', iris: '#241812', beak: '#ccbca8', mask: '#9a7050' },
    ],
    p0: [0, 0.12, 0.25, 0.75], darkAmt: 0.55, paleAmt: 0.1, p2: [0.35, 0.5, 4, 0.25], p3: [0.0, 0.45, 0.05, 0.2], rings: 0.0, maskW: 0.75, pupil: 0.6, rimFleck: 0.6,
  },
  brown: {
    label: 'Brown owl', share: 0.2, size: 1.08, speed: 9.5, flapHz: 3.3, night: 0.7, energy: 0.5, bold: 0.6,
    morphs: [
      { dorsal: '#5e4632', ventral: '#b8a488', accent: '#6e5038', dark: '#2a1e16', pale: '#cfc4b0', disc: '#8a7058', rim: '#2e2218', under: '#b0a088', iris: '#33200f', beak: '#b0a478', mask: '#3a2a1e' },
      { dorsal: '#6a645c', ventral: '#b4aea4', accent: '#77706a', dark: '#2a2826', pale: '#d0ccc4', disc: '#9a948a', rim: '#34302c', under: '#b4aea4', iris: '#c89a18', beak: '#b8a868', mask: '#4a443c', pupil: 0.36 },
      { dorsal: '#70543a', ventral: '#c0a888', accent: '#84603c', dark: '#30221a', pale: '#d4c8b0', disc: '#9c8268', rim: '#3a2a1e', under: '#bcaa90', iris: '#35220f', beak: '#8f8468', mask: '#44301f' },
    ],
    p0: [0.15, 0.85, 0.35, 0], darkAmt: 0.7, paleAmt: 0.35, p2: [1.0, 0.3, 7, 0.45], p3: [0.1, 0.8, 0.2, 0.7], rings: 0.9, maskW: 0.6, pupil: 0.55, rimFleck: 0.4,
  },
  eagle: {
    label: 'Eagle owl', share: 0.1, size: 1.5, speed: 11, flapHz: 2.6, night: 0.8, energy: 0.35, bold: 0.8,
    morphs: [
      { dorsal: '#8a6238', ventral: '#b88c58', accent: '#a06c34', dark: '#1e1610', pale: '#cdbb9c', disc: '#9a8068', rim: '#1e1812', under: '#b89c78', iris: '#e0640c', beak: '#2a2624', mask: '#4a3626' },
      { dorsal: '#7c6448', ventral: '#b09a78', accent: '#8c7048', dark: '#201a14', pale: '#cfc4b0', disc: '#a09080', rim: '#221c18', under: '#b4a48c', iris: '#e88a10', beak: '#2a2826', mask: '#4c4034' },
    ],
    p0: [1.3, 0.3, 0.8, 0], darkAmt: 0.85, paleAmt: 0.2, p2: [0.85, 0.45, 6, 0.4], p3: [0.12, 0.85, 0.4, 0.6], rings: 0.25, maskW: 0.55, pupil: 0.36, rimFleck: 0.2, lid: 0.3,
  },
  snowy: {
    label: 'Snowy owl', share: 0.07, size: 1.38, speed: 11, flapHz: 2.8, night: 0.4, energy: 0.4, bold: 0.75,
    morphs: [
      { dorsal: '#d6d4ce', ventral: '#dcdad4', accent: '#d0cec8', dark: '#3a3430', pale: '#e6e4e0', disc: '#e0ded8', rim: '#cfcac2', under: '#dcdad6', iris: '#e8b414', beak: '#1c1a1a', mask: '#b8b4ac', k: 0.25 },
      { dorsal: '#d4d2cc', ventral: '#dad8d2', accent: '#c8c6c0', dark: '#342e2a', pale: '#e6e4e0', disc: '#e0ded8', rim: '#c8c4bc', under: '#dad8d4', iris: '#e8b414', beak: '#1c1a1a', mask: '#b8b4ac', k: 0.8 },
      { dorsal: '#d2d0ca', ventral: '#d8d6d0', accent: '#c4c2bc', dark: '#2e2a26', pale: '#e6e4e0', disc: '#dedcd6', rim: '#c0bcb4', under: '#d8d6d2', iris: '#e0a810', beak: '#1c1a1a', mask: '#b0aca4', k: 1.1 },
    ],
    p0: [0, 0.7, 0, 0], darkAmt: 0.6, paleAmt: 0, p2: [0.6, 0.05, 6, 0.3], p3: [0.0, 0.5, 0.0, 0.0], rings: 0, maskW: 0.3, pupil: 0.36, rimFleck: 0, lid: 0.25,
  },
  screech: {
    label: 'Screech owl', share: 0.09, size: 0.66, speed: 8, flapHz: 5.2, night: 0.75, energy: 0.95, bold: 0.7,
    morphs: [
      { dorsal: '#77706a', ventral: '#b0aaa2', accent: '#857a70', dark: '#24201e', pale: '#d4d0c8', disc: '#a09a94', rim: '#26221e', under: '#aaa49c', iris: '#d8b018', beak: '#6a6a60', mask: '#5a544e' },
      { dorsal: '#8e5230', ventral: '#c4a488', accent: '#a05c30', dark: '#2e1c12', pale: '#dccab4', disc: '#b08468', rim: '#3a2216', under: '#c0a48c', iris: '#d8b018', beak: '#8a8468', mask: '#6a3c24' },
    ],
    p0: [1.0, 0.45, 0.6, 0], darkAmt: 0.8, paleAmt: 0.5, p2: [1.0, 0.5, 6, 0.45], p3: [0.06, 0.8, 0.4, 0.8], rings: 0.4, maskW: 0.5, pupil: 0.38, rimFleck: 0.4,
  },
};

export function pickSpecies(r) {
  let a = 0; for (const k in SPECIES) { a += SPECIES[k].share; if (r < a) return k; } return 'tawny';
}

export function owlLook(sp, R, morph, rig) {
  const D = SPECIES[sp], S = OWL_SHAPES[sp];
  const m = D.morphs[morph ?? Math.floor(R() * D.morphs.length)];
  const m2 = R.pick(D.morphs), blend = R() * 0.5;
  const c = (k, j = 0.1) => jitterCol(mix3(col(m[k]), col(m2[k]), blend), R, j);
  const k = (m.k ?? 1) * R.range(0.8, 1.2);
  return {
    dorsal: c('dorsal'), ventral: c('ventral', 0.06), accent: c('accent'), dark: c('dark'), pale: c('pale', 0.04),
    scale: 1, pattern: 1, darkAmt: Math.min(1, D.darkAmt * k), paleAmt: D.paleAmt * R.range(0.7, 1.3),
    keratin: col(m.beak), tip: 0.35, iris: col(m.iris), pupil: (m.pupil ?? D.pupil) * R.range(0.9, 1.15),
    x1: c('disc', 0.05), x1w: D.rings, x2: c('rim'), x2w: D.rimFleck, x3: c('under', 0.05), x3w: D.lid ?? 0.12, x4: c('mask'), x4w: D.maskW,
    p0: D.p0.map((v) => v * R.range(0.85, 1.15)), p1: [S.eyeX, S.eyeY, S.eyeR, S.heart],
    p2: [D.p2[0], D.p2[1], D.p2[2] * R.range(0.9, 1.1), D.p2[3] * Math.min(1.2, k)], p3: D.p3,
    rough: 0.85, sheen: 0.55, trans: 0.3, seed: R() * 10, eyeGlow: (m.pupil ?? D.pupil) < 0.5 ? 0.05 : 0,
    d1: [0.012, 0.3, 1, R() * 10], g0: rig?.g0, g1: rig?.g1,
  };
}
