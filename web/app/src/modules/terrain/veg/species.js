// Tree species: structure for the generator and phenology for the shader.
import { LEAF } from './leafTex.js';

export const BARK = { furrowed: 0, pine: 1, birch: 2, smooth: 3, flaky: 4, gnarled: 5 };

// col: [spring, summer, autumn a, autumn b]   pheno: [leafOut start, autumn start, fall start, evergreen(0/1)]
export const SPECIES = {
  scots_pine: {
    name: 'Scots pine', kind: 'pine', H: 20, r: 0.38, crown: 4.8, leaf: LEAF.pine, bark: BARK.pine, card: 2.1, variants: 3,
    col: ['#56683f', '#3a4a3a', '#3a4a3a', '#3e4a38'], pheno: [0, 2, 2, 1], stiff: 0.7,
  },
  spruce: {
    name: 'Spruce', kind: 'conifer', H: 22, r: 0.36, crown: 3.8, leaf: LEAF.spruce, bark: BARK.flaky, card: 2.5, variants: 2, droop: 0.35, base: 0.1,
    col: ['#50643e', '#38483b', '#38483b', '#3c4a42'], pheno: [0, 2, 2, 1], stiff: 0.8,
  },
  larch: {
    name: 'Larch', kind: 'conifer', H: 21, r: 0.32, crown: 4.0, leaf: LEAF.larch, bark: BARK.flaky, card: 2.6, variants: 2, droop: 0.2, base: 0.22, sparse: 0.9,
    col: ['#93a84a', '#54683a', '#a8843e', '#8e6c3c'], pheno: [0.02, 0.54, 0.7, 0], stiff: 0.8,
  },
  oak: {
    name: 'Oak', kind: 'broad', H: 16, r: 0.55, crown: 7.5, leaf: LEAF.oak, bark: BARK.furrowed, card: 1.9, maxCards: 1150, variants: 3, skirt: 4.5,
    trunk: 0.26, limbs: 6, angle: 1.05, gnarl: 0.35, up: 0.1, shape: 'dome', levels: 3, density: 1,
    col: ['#8c9a48', '#485a33', '#8a7040', '#6e5234'], pheno: [0.04, 0.55, 0.7, 0], stiff: 1, mayBloom: 0.2,
  },
  birch: {
    name: 'Birch', kind: 'broad', H: 13, r: 0.17, crown: 3.2, leaf: LEAF.birch, bark: BARK.birch, card: 1.6, maxCards: 1000, variants: 3,
    trunk: 0.85, limbs: 12, angle: 0.75, gnarl: 0.15, up: 0.05, droop: 0.4, shape: 'oval', levels: 2, density: 0.95, start: 0.32, leader: true,
    col: ['#98ac4c', '#586a3a', '#a88c48', '#947444'], pheno: [0.02, 0.5, 0.66, 0], stiff: 0.5, mayBloom: 0.25,
  },
  beech: {
    name: 'Beech', kind: 'broad', H: 22, r: 0.6, crown: 8, leaf: LEAF.beech, bark: BARK.smooth, card: 2.15, maxCards: 1150, variants: 2, skirt: 6,
    trunk: 0.34, limbs: 7, angle: 0.8, gnarl: 0.12, up: 0.13, shape: 'dome', levels: 3, density: 1.15,
    col: ['#9aae4a', '#4c6034', '#96703e', '#7c5436'], pheno: [0.03, 0.53, 0.69, 0], stiff: 1, mayBloom: 0.18,
  },
  rowan: {
    name: 'Rowan', kind: 'broad', H: 8.5, r: 0.16, crown: 3, leaf: LEAF.rowan, bark: BARK.smooth, card: 1.6, variants: 2,
    trunk: 0.3, limbs: 5, angle: 0.7, gnarl: 0.2, up: 0.15, shape: 'dome', levels: 2, density: 1, multi: 0.5,
    col: ['#8ea04a', '#54683a', '#8e5238', '#9c6c40'], fruit: '#84301f', fruit2: '#e8e4d4', pheno: [0.04, 0.49, 0.65, 0], stiff: 0.6,
  },
  cherry: {
    name: 'Wild cherry', kind: 'broad', H: 11, r: 0.24, crown: 4, leaf: LEAF.blossom, bark: BARK.flaky, card: 1.9, variants: 2,
    trunk: 0.32, limbs: 6, angle: 0.85, gnarl: 0.15, up: 0.12, shape: 'dome', levels: 2, density: 1,
    col: ['#8a9a4c', '#506238', '#8e5a3e', '#9c7444'], fruit: '#000000', fruit2: '#f2c8d2', blossomOnly: true, pheno: [0.05, 0.51, 0.67, 0], stiff: 0.8,
  },
  alder: {
    name: 'Alder', kind: 'broad', H: 12, r: 0.25, crown: 3.6, leaf: LEAF.beech, bark: BARK.furrowed, card: 2.0, variants: 2,
    trunk: 0.8, limbs: 11, angle: 1.0, gnarl: 0.2, up: 0.08, shape: 'cone', levels: 2, density: 1, start: 0.22, leader: true, multi: 0.4,
    col: ['#849a46', '#445638', '#6e6a40', '#5e5c3a'], pheno: [0.03, 0.58, 0.69, 0], stiff: 0.8, mayBloom: 0.3,
  },
  // ---- Forbidden Forest ----
  elder: {
    name: 'Forbidden oak', kind: 'broad', H: 27, r: 1.15, crown: 10, leaf: LEAF.dark, bark: BARK.gnarled, card: 2.5, variants: 3, skirt: 8,
    trunk: 0.42, limbs: 7, angle: 1.1, gnarl: 0.6, up: 0.1, droop: 0.12, shape: 'dome', levels: 3, density: 1.05, roots: 6, twist: 1, moss: 1, hang: 0.2, maxCards: 1300,
    col: ['#6e7e44', '#46523b', '#76603e', '#684a38'], pheno: [0.06, 0.54, 0.72, 0], stiff: 1.4, dark: 1,
  },
  blackfir: {
    name: 'Black fir', kind: 'conifer', H: 32, r: 0.75, crown: 5.2, leaf: LEAF.spruce, bark: BARK.gnarled, card: 3.4, variants: 2, droop: 0.5, base: 0.3, sparse: 0.9, ragged: 1, roots: 5, hang: 0.15,
    col: ['#445044', '#3c483e', '#3c483e', '#3f4a41'], pheno: [0, 2, 2, 1], stiff: 1.2, dark: 1,
  },
  yew: {
    name: 'Ancient yew', kind: 'broad', H: 14, r: 1.0, crown: 7.5, leaf: LEAF.yew, bark: BARK.gnarled, card: 2.2, variants: 2, skirt: 2.5,
    trunk: 0.22, limbs: 7, angle: 1.15, gnarl: 0.5, up: 0.1, droop: 0.15, shape: 'dome', levels: 3, density: 1.2, roots: 5, twist: 1,
    col: ['#46523e', '#404c3b', '#404c3b', '#424e3e'], pheno: [0, 2, 2, 1], stiff: 1.3, dark: 1,
  },
  snag: {
    name: 'Dead snag', kind: 'broad', H: 18, r: 0.7, crown: 6, leaf: LEAF.twig, bark: BARK.gnarled, card: 3, variants: 2,
    trunk: 0.6, limbs: 6, angle: 0.95, gnarl: 0.7, up: 0.1, shape: 'dome', levels: 3, density: 0, roots: 4, twist: 1, dead: true, hang: 0.3,
    col: ['#333333', '#333333', '#333333', '#333333'], pheno: [2, 2, 2, 0], stiff: 2, dark: 1,
  },
  // ---- understorey ----
  hazel: {
    name: 'Hazel', kind: 'broad', H: 4.5, r: 0.07, crown: 2.4, leaf: LEAF.bush, bark: BARK.smooth, card: 1.15, variants: 2,
    trunk: 0.1, limbs: 7, angle: 0.55, gnarl: 0.15, up: 0.1, shape: 'dome', levels: 2, density: 0.8, multi: 1, stems: 6, shrub: true, maxCards: 220,
    col: ['#8a9e48', '#4e6038', '#90804a', '#7c6a42'], pheno: [0.03, 0.52, 0.68, 0], stiff: 0.4, mayBloom: 0.3,
  },
  juniper: {
    name: 'Juniper', kind: 'conifer', H: 3.2, r: 0.08, crown: 1.1, leaf: LEAF.yew, bark: BARK.flaky, card: 1.2, variants: 2, droop: -0.3, base: 0.05, shrub: true, ragged: 0.6, maxCards: 160,
    col: ['#56624e', '#4a584a', '#4a584a', '#4e584c'], pheno: [0, 2, 2, 1], stiff: 0.8,
  },
};
export const SPECIES_IDS = Object.keys(SPECIES);
