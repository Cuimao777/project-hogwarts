// Lost property for the warehouse. Each entry: [name, weight, size class, build(g, R, lod), approx footprint, height]
import { rng, lerp } from '../../../engine/math.js';
import * as P from './props.js';
import { bezier } from '../kit/geo.js';

const PI = Math.PI, TAU = PI * 2;
const WOODS = ['wood', 'woodDark', 'woodOld', 'woodPale', 'polish'];
const dull = (c, k = 0.8) => c.map((v) => v * k);

function bx(g, x, y, z, w, h, d) { if (g.lod) g.box(x, y, z, w, h, d); else g.cbox(x, y, z, w, h, d, 0.015); }

const DEFS = {
  crate: [5, 0.9, 0.9, (g) => P.crate(g, 0.9)],
  crate2: [3, 1.2, 0.7, (g) => P.crate(g, 1.3, 'wood', 0.7, 0.8)],
  trunk: [4, 1.0, 0.6, (g) => P.chest(g, 1.0, 0.6, 0.6, 'wood')],
  trunk2: [3, 1.0, 0.55, (g) => { g.m('leather', [0.35, 0.22, 0.14]); bx(g, 0, 0.27, 0, 1.0, 0.54, 0.6); g.m('brass'); for (const s of [-1, 1]) { g.box(s * 0.3, 0.27, 0, 0.05, 0.55, 0.61); for (const t of [-1, 1]) g.box(s * 0.47, 0.5, t * 0.27, 0.08, 0.1, 0.08); } }],
  suitcase: [3, 0.7, 0.22, (g, R) => { g.m('leather', R.pick(P.BOOKC)); bx(g, 0, 0.11, 0, 0.7, 0.22, 0.45); g.m('leather', [0.2, 0.12, 0.08]); for (const s of [-1, 1]) g.box(s * 0.2, 0.11, 0, 0.04, 0.23, 0.46); g.box(0, 0.11, 0.24, 0.14, 0.03, 0.03); }],
  barrel: [3, 0.7, 0.95, (g) => P.barrel(g, 0.34, 0.95)],
  wardrobe: [3, 1.3, 2.2, (g) => P.cabinet(g, 1.3, 2.2, 0.6, 'woodDark')],
  wardrobe2: [2, 1.1, 1.9, (g) => P.cabinet(g, 1.1, 1.9, 0.55, 'woodOld')],
  drawers: [3, 1.1, 1.1, (g) => { g.m('wood'); bx(g, 0, 0.55, 0, 1.1, 1.0, 0.55); bx(g, 0, 1.08, 0, 1.18, 0.06, 0.6); for (let i = 0; i < 4; i++) { const o = i === 1 ? 0.18 : 0; g.m('wood'); bx(g, 0, 0.2 + i * 0.23, 0.28 + o / 2, 0.98, 0.2, 0.03 + o); g.m('brass'); for (const s of [-1, 1]) g.box(s * 0.25, 0.2 + i * 0.23, 0.31 + o, 0.06, 0.03, 0.03); } }],
  shelf: [3, 1.4, 2.0, (g, R) => g.at([0, 0, -0.2], 0, () => P.bookcase(g, R, 1.4, 2.0, { real: 0, wood: 'woodOld' }))],
  shelf2: [2, 1.2, 1.8, (g, R) => { g.m('woodOld'); for (const s of [-1, 1]) g.box(s * 0.6, 0.9, 0, 0.05, 1.8, 0.4); for (let i = 0; i < 5; i++) { g.m('woodOld'); g.box(0, 0.1 + i * 0.42, 0, 1.2, 0.04, 0.4); if (i < 4 && !g.lod) for (let k = 0; k < 4; k++) if (R() < 0.6) g.at([-0.4 + k * 0.27, 0.12 + i * 0.42, 0], 0, () => P.bottle(g, R.pick([[0.12, 0.2, 0.14], [0.3, 0.18, 0.08], [0.2, 0.2, 0.25]]), 1.1, k)); } }],
  chair: [5, 0.5, 1.0, (g) => P.chair(g, 'wood')],
  chair2: [3, 0.5, 1.3, (g) => P.chair(g, 'woodDark', [0.4, 0.12, 0.1], 1.3)],
  armchair: [2.5, 1.0, 1.1, (g) => { g.lod = 1; P.armchair(g, dull(P.CLOTHC[0]), 0.95, 'velvet', true); }],
  armchair2: [2, 1.0, 1.0, (g) => { g.lod = 1; P.armchair(g, dull(P.CLOTHC[1]), 0.95, 'velvet', false); }],
  sofa: [1.2, 2.0, 1.0, (g) => { g.lod = 1; P.armchair(g, dull(P.CLOTHC[3], 0.7), 2.0, 'velvet', false); }],
  table: [3, 1.6, 0.8, (g) => P.table(g, 1.7, 0.9, 0.78, 'woodOld')],
  desk: [2.5, 1.2, 0.8, (g) => { g.m('wood'); g.at([0, 0.78, 0], [0.15, 0, 0], () => bx(g, 0, 0, 0, 1.2, 0.04, 0.6)); g.box(0, 0.66, 0, 1.1, 0.16, 0.5); g.m('iron'); for (const s of [-1, 1]) { g.box(s * 0.5, 0.35, 0, 0.04, 0.7, 0.05); g.box(s * 0.5, 0.03, 0, 0.05, 0.05, 0.55); g.box(s * 0.5, 0.22, 0.45, 0.04, 0.44, 0.04); } g.m('wood'); g.box(0, 0.45, 0.45, 1.2, 0.04, 0.28); }],
  stool: [2, 0.4, 0.5, (g) => P.stool(g, 0.5)],
  books: [5, 0.4, 0.6, (g, R) => P.bookStack(g, R, 9, 1.4, true)],
  books2: [4, 0.8, 0.5, (g, R) => { for (let i = 0; i < 4; i++) g.at([(i % 2) * 0.36 - 0.18, 0, (i >> 1) * 0.4 - 0.2], R(), () => P.bookStack(g, R, R.int(3, 8), 1.4, true)); }],
  bookpile: [3, 1.2, 0.5, (g, R) => { const n = g.lod ? 8 : 22; for (let i = 0; i < n; i++) { const a = R() * TAU, d = R() * 0.55; g.at([Math.cos(a) * d, (0.6 - d) * 0.7, Math.sin(a) * d], [R.range(-0.5, 0.5), R() * 6, R.range(-0.5, 0.5)], () => P.book(g, 0.24, 0.07, 0.32, R.pick(P.BOOKC), true)); } }],
  cauldron: [3, 0.8, 0.6, (g) => P.cauldron(g, 0.4)],
  cauldron2: [0.6, 1.3, 1.0, (g) => P.cauldron(g, 0.65)],
  cage: [1.5, 0.6, 0.8, (g) => P.birdcage(g, 0.3, 0.8)],
  clock: [1.2, 0.6, 2.2, (g) => P.grandfatherClock(g)],
  frame: [2, 1.0, 1.3, (g) => g.at([0, 0.7, 0], 0, () => { P.frameEmpty(g, 0.9, 1.2, 'gilt', null); g.m('woodOld'); g.box(0, 0, 0, 0.9, 1.2, 0.02); g.m('paint', [0.20, 0.17, 0.12]); g.card(-0.45, -0.1, 0.45, 0.6, 0.012); g.m('paint', [0.09, 0.09, 0.06]); g.card(-0.45, -0.6, 0.45, -0.1, 0.012); })],
  mirror: [1.5, 0.8, 1.7, (g) => g.at([0, 0.9, 0], 0, () => { P.frameEmpty(g, 0.7, 1.6, 'gilt', 'glassDark'); g.m('woodDark'); g.box(0, 0, -0.01, 0.8, 1.7, 0.02); })],
  door: [1.5, 1.0, 2.2, (g) => { g.m('woodOld'); bx(g, 0, 1.1, 0, 1.0, 2.2, 0.06); for (let i = 0; i < 4; i++) g.box((i % 2 - 0.5) * 0.45, 0.6 + (i >> 1) * 1.0, 0.04, 0.32, 0.8, 0.03); g.m('iron'); g.box(0.38, 1.05, 0.06, 0.05, 0.12, 0.05); }],
  planks: [3, 2.0, 0.3, (g, R) => { g.m('woodOld'); for (let i = 0; i < 6; i++) g.at([R.range(-0.1, 0.1), 0.03 + i * 0.05, R.range(-0.3, 0.3)], R.range(-0.3, 0.3), () => g.box(0, 0, 0, R.range(1.4, 2.4), 0.045, 0.2)); }],
  beam: [2, 0.3, 3.0, (g) => { g.m('woodOld'); g.box(0, 1.5, 0, 0.16, 3.0, 0.16); g.box(0, 2.2, 0, 0.9, 0.1, 0.1); }],
  ladder: [1.5, 0.5, 3, (g) => { g.lod = 1; P.ladder(g, 3, 0.5, 0.15); }],
  sack: [3, 0.6, 0.7, (g) => P.sack(g, 0.45)],
  bundle: [3, 0.8, 0.5, (g, R) => { g.m('cloth', dull(R.pick(P.CLOTHC), 0.7)); g.lod = 1; P.soft(g, 0, 0.22, 0, 0.8, 0.44, 0.6, 0.6, 0.04); g.m('burlap'); g.box(0, 0.22, 0, 0.04, 0.5, 0.66); }],
  mattress: [2, 1.8, 0.25, (g) => { g.m('cloth', [0.45, 0.42, 0.36]); g.lod = 1; P.soft(g, 0, 0.12, 0, 1.0, 0.24, 1.9, 0.4, 0.03); }],
  rugroll: [2, 1.6, 0.3, (g) => { g.m('cloth', [0.4, 0.14, 0.1]); g.rod([-0.8, 0.15, 0], [0.8, 0.15, 0], 0.15, 0.15, 10, true); g.m('burlap'); for (const s of [-0.5, 0.5]) g.rod([s, 0.15, 0], [s + 0.04, 0.15, 0], 0.155, 0.155, 10); }],
  wheel: [1.5, 1.2, 1.2, (g) => g.at([0, 0.6, 0], [PI / 2, 0, 0], () => { g.m('woodOld'); g.ring(0, 0, 0, 0.56, 0.05, 18, 4); g.cyl(0, -0.1, 0, 0.1, 0.1, 0.2, 8, { capBottom: true }); for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU; g.rod([0, 0, 0], [Math.cos(a) * 0.55, 0, Math.sin(a) * 0.55], 0.025, 0.02, 4); } })],
  urn: [2, 0.5, 0.8, (g) => P.vase(g, 0.8, [0.5, 0.36, 0.26], 'ceramic', 1)],
  urn2: [1.5, 0.5, 0.7, (g) => P.vase(g, 0.7, undefined, 'copper', 0)],
  bust: [1.2, 0.5, 1.6, (g) => { g.m('marble', 0.7); g.rev([[0.25, 0], [0.25, 0.1], [0.15, 0.2], [0.13, 0.9], [0.22, 1.0], [0, 1.0]], { seg: 10 }); g.at([0, 1.0, 0], 0, () => P.bust(g)); }],
  globe: [1, 0.7, 1.3, (g) => { g.lod = 1; P.globe(g, 0.3); }],
  bed: [1.2, 2.0, 2.0, (g) => { g.m('woodDark'); for (const a of [-1, 1]) for (const b of [-1, 1]) g.box(a * 0.7, 1.0, b * 1.0, 0.09, b < 0 && a > 0 ? 1.2 : 2.0, 0.09); g.box(0, 0.4, 0, 1.4, 0.15, 2.0); g.box(0, 0.9, -1.0, 1.4, 0.9, 0.06); g.box(-0.7, 2.0, 0, 0.07, 0.1, 2.0); g.box(0, 2.0, 1.0, 1.4, 0.1, 0.07); g.m('cloth2', [0.35, 0.12, 0.1]); g.at([-0.72, 2.0, 0.3], PI / 2, () => P.drape(g, 1.2, 1.5, { amp: 0.05, folds: 4, nv: 3, tail: 0.4 })); }],
  broom: [2, 0.3, 1.6, (g) => { for (let i = 0; i < 3; i++) g.at([i * 0.12 - 0.12, 0, (i % 2) * 0.1], [0.1 * i - 0.1, i, 0.12], () => { g.m('wood'); g.rod([0, 0.3, 0], [0, 1.6, 0], 0.018, 0.015, 5); g.m('burlap', [0.8, 0.7, 0.5]); g.rev([[0.12, 0], [0.1, 0.15], [0.04, 0.4], [0.02, 0.45]], { seg: 7 }); }); }],
  harp: [0.3, 0.9, 1.7, (g) => { g.m('gilt'); g.rod([0.3, 0, 0], [0.35, 1.7, 0], 0.05, 0.04, 6); g.rod([-0.1, 0.1, 0], [-0.45, 1.3, 0], 0.1, 0.05, 6); g.pipe(bezier([[0.35, 1.7, 0], [0, 1.2, 0], [-0.45, 1.3, 0]], 6), 0.05, 5); g.box(0.1, 0.06, 0, 0.6, 0.12, 0.3); g.m('brass'); if (!g.lod) for (let i = 0; i < 10; i++) { const t = i / 10; g.rod([lerp(0.25, -0.35, t), lerp(0.15, 1.0, t), 0], [lerp(0.25, -0.35, t), 1.45 - t * 0.15, 0], 0.004, 0.004, 3); } }],
  hatbox: [2, 0.5, 0.7, (g, R) => { let y = 0; for (let i = 0; i < 3; i++) { const r = 0.26 - i * 0.04, h = 0.24; g.m('cloth', dull(R.pick(P.CLOTHC))); g.cyl(R.range(-0.03, 0.03), y, 0, r, r, h, 12); g.m('leather', [0.3, 0.2, 0.12]); g.cyl(0, y + h - 0.05, 0, r + 0.035, r + 0.035, 0.05, 12); y += h; } }],
  shield: [1.5, 0.7, 0.9, (g) => g.at([0, 0, 0], 0, () => { g.m('paint', [0.35, 0.12, 0.1]); g.slab([[0, 0], [0.3, 0.35], [0.33, 0.9], [-0.33, 0.9], [-0.3, 0.35]], -0.02, 0.02, { back: true }); g.m('iron'); g.box(0, 0.55, 0.025, 0.08, 0.7, 0.02); g.box(0, 0.65, 0.025, 0.6, 0.08, 0.02); })],
  helm: [1.5, 0.3, 0.35, (g) => { g.m('steelDark'); g.rev([[0.13, 0], [0.15, 0.15], [0.13, 0.27], [0.06, 0.34], [0, 0.35]], { seg: 10 }); g.m('black'); g.box(0, 0.2, 0.14, 0.16, 0.025, 0.02); }],
  bottles: [2, 0.6, 0.4, (g, R) => { g.m('woodOld'); g.box(0, 0.1, 0, 0.6, 0.2, 0.4); for (let i = 0; i < (g.lod ? 3 : 8); i++) g.at([-0.2 + (i % 4) * 0.13, 0.12, (i >> 2) * 0.16 - 0.08], 0, () => P.bottle(g, R.pick([[0.1, 0.22, 0.12], [0.28, 0.16, 0.06], [0.3, 0.3, 0.28]]), 1, i)); }],
  lamp: [1.2, 0.5, 1.7, (g) => { g.m('brass'); g.rev([[0.2, 0], [0.2, 0.04], [0.03, 0.1], [0.02, 1.4]], { seg: 8 }); g.m('cloth2', [0.6, 0.5, 0.35]); g.rev([[0.28, 1.3], [0.15, 1.65]], { seg: 10 }); }],
  telescope: [0.6, 0.8, 1.8, (g) => { g.lod = 1; P.telescope(g, 1); }],
  sheeted: [0.8, 1.4, 1.5, (g, R) => { const s = R() * 9; g.m('cloth', [0.42, 0.40, 0.36]); g.surf(g.seg(20, 10), g.seg(8, 4), (u, v) => { const a = u * TAU; const top = Math.min(1, v * 1.6); const r = v > 0.7 ? 0.5 * Math.cos(((v - 0.7) / 0.3) * PI / 2) : lerp(0.85, 0.5, top) + 0.06 * Math.sin(a * 9 + s) * (1 - v); return [Math.cos(a) * r * 1.1, v > 0.7 ? 1.2 + 0.3 * Math.sin(((v - 0.7) / 0.3) * PI / 2) : (v / 0.7) * 1.2, Math.sin(a) * r * 0.8]; }, { wrap: true, inside: [0, 0.5, 0] }); }],
  bench: [1.5, 1.8, 0.5, (g) => P.bench(g, 1.8, 'woodOld')],
  screen: [1, 1.6, 1.8, (g) => { for (let i = 0; i < 3; i++) g.at([(i - 1) * 0.55, 0, (i % 2) * 0.12], i % 2 ? 0.4 : -0.4, () => { g.m('woodDark'); g.box(0, 0.9, 0, 0.6, 1.8, 0.04); g.m('damask', [0.5, 0.4, 0.3]); g.box(0, 1.0, 0, 0.48, 1.4, 0.05); }); }],
  tub: [1, 1.6, 0.7, (g) => g.at([0, 0, 0], 0, () => { g.m('copper'); g.rev([[0, 0.12], [0.35, 0.12], [0.45, 0.3], [0.5, 0.7], [0.47, 0.7], [0.4, 0.3], [0, 0.2]], { seg: 16 }); g.m('brass'); for (let i = 0; i < 4; i++) g.ball(Math.cos(i * 1.57 + 0.78) * 0.35, 0.07, Math.sin(i * 1.57 + 0.78) * 0.35, 0.07, 6); }, [1.7, 1, 0.9])],
  piano: [0.6, 1.5, 1.3, (g) => { g.m('ebony'); bx(g, 0, 0.65, 0, 1.5, 1.3, 0.5); bx(g, 0, 0.72, 0.35, 1.45, 0.1, 0.3); g.m('ceramic', [0.8, 0.76, 0.66]); g.box(0, 0.78, 0.38, 1.3, 0.03, 0.16); g.m('ebony'); for (const s of [-1, 1]) g.box(s * 0.68, 0.35, 0.45, 0.07, 0.7, 0.07); }],
  birdbath: [0.8, 1.0, 1.2, (g) => { g.m('trim'); g.rev([[0.35, 0], [0.3, 0.15], [0.12, 0.3], [0.1, 0.8], [0.5, 1.05], [0.55, 1.15], [0.45, 1.12], [0, 1.0]], { seg: 12 }); }],
  papers: [3, 0.8, 0.1, (g, R) => { g.m('paper', 0.8); for (let i = 0; i < 8; i++) g.at([R.range(-0.4, 0.4), 0.01 + i * 0.006, R.range(-0.4, 0.4)], [R.range(-0.1, 0.1), R() * 6, 0], () => g.box(0, 0, 0, 0.22, 0.004, 0.3, 'y')); }],
  chandelier: [0.6, 1.6, 0.6, (g) => g.at([0, 0.3, 0], 0, () => { g.m('iron'); g.ring(0, 0, 0, 0.8, 0.04, 16, 4); for (let i = 0; i < 4; i++) { const a = i * 1.57; g.rod([Math.cos(a) * 0.8, 0, Math.sin(a) * 0.8], [0, 0.6, 0], 0.015, 0.015, 3); } })],
};

// cheap stand-ins for stacked masses: [w, h, d, mat, kind]
const BLOCKS = [[1.3, 2.1, 0.65, 'woodDark', 'cab'], [1.1, 1.8, 0.6, 'wood', 'cab'], [1.2, 1.0, 0.6, 'wood', 'draw'], [1.0, 1.0, 1.0, 'planksOld', 'crate'], [1.4, 0.8, 0.9, 'planksOld', 'crate'],
  [1.1, 0.6, 0.65, 'wood', 'trunk'], [1.0, 0.55, 0.6, 'leather', 'trunk'], [1.4, 2.0, 0.45, 'woodOld', 'shelf'], [1.6, 0.8, 0.9, 'woodOld', 'table'], [0.7, 0.95, 0.7, 'woodOld', 'barrel'],
  [1.8, 0.9, 0.9, 'velvet', 'sofa'], [0.8, 0.5, 0.6, 'cloth', 'soft'], [1.0, 0.25, 1.6, 'cloth', 'soft'], [1.2, 0.7, 0.5, 'books', 'books'], [0.9, 1.2, 0.9, 'woodPale', 'crate'], [1.5, 1.3, 0.6, 'ebony', 'cab']];

function block(g, R, B, lod) {
  const [w, h, d, mat, kind] = B;
  const col = mat === 'leather' ? R.pick(P.BOOKC) : mat === 'velvet' ? dull(R.pick(P.CLOTHC), 0.7) : mat === 'cloth' ? (R() < 0.5 ? [0.42, 0.4, 0.35] : dull(R.pick(P.CLOTHC), 0.7)) : R.range(0.75, 1.1);
  g.m(mat, col);
  if (lod >= 2) { g.box(0, h / 2, 0, w, h, d, 'y'); return; }
  if (kind === 'barrel') { g.rev([[w * 0.4, 0], [w * 0.5, h / 2], [w * 0.4, h], [0, h]], { seg: 8, fixed: true }); if (!lod) { g.m('iron'); for (const t of [0.2, 0.8]) g.cylinder(0, h * t, 0, w * 0.47, w * 0.47, 0.05, 8, { caps: false }); } return; }
  if (kind === 'table') { g.box(0, h - 0.04, 0, w, 0.08, d); for (const a of [-1, 1]) for (const b of [-1, 1]) g.box(a * (w / 2 - 0.08), h / 2, b * (d / 2 - 0.08), 0.08, h, 0.08, 'yY'); g.m('planksOld'); g.box(0.1, 0.3, 0, w * 0.6, 0.6, d * 0.7, 'y'); return; }
  if (kind === 'sofa') { g.box(0, 0.25, 0, w, 0.4, d, 'y'); g.box(0, 0.65, -d / 2 + 0.12, w, 0.5, 0.24, 'y'); for (const s of [-1, 1]) g.box(s * (w / 2 - 0.1), 0.55, 0, 0.2, 0.25, d, 'y'); return; }
  if (kind === 'shelf' || kind === 'books') {
    g.m('woodOld'); g.box(0, h / 2, 0, w, h, d, 'y');
    for (const s of [1, -1]) g.at([0, 0, 0], s > 0 ? 0 : PI, () => { const n = Math.max(1, Math.round(h / 0.45)); if (lod) { g.m('books'); g.quad([-w / 2 + 0.05, 0.05, d / 2 + 0.01], [w / 2 - 0.05, 0.05, d / 2 + 0.01], [w / 2 - 0.05, h - 0.05, d / 2 + 0.01], [-w / 2 + 0.05, h - 0.05, d / 2 + 0.01], [[0, h], [w, h], [w, 0], [0, 0]]); } else for (let i = 0; i < n; i++) P.bookFill(g, -w / 2 + 0.05, w / 2 - 0.05, 0.05 + (i * (h - 0.1)) / n, (h - 0.1) / n - 0.03, d / 2 + 0.01, R()); });
    return;
  }
  if (kind === 'soft') { g.lod = 1; P.soft(g, 0, h / 2, 0, w, h, d, 0.5, 0.03); g.lod = lod; return; }
  if (lod) g.box(0, h / 2, 0, w, h, d, 'y'); else g.cbox(0, h / 2, 0, w, h, d, 0.02, { skipBottom: true });
  if (kind === 'cab') {
    g.box(0, h + 0.03, 0, w + 0.1, 0.08, d + 0.08, 'y');
    if (!lod) for (const s of [1, -1]) for (const k of [-1, 1]) { g.c(col, 0.8); g.box(k * w * 0.23, h * 0.52, s * (d / 2 + 0.012), w * 0.38, h * 0.78, 0.025, s > 0 ? 'z' : 'Z'); }
  } else if (kind === 'draw' && !lod) { g.c(col, 0.8); for (let i = 0; i < 3; i++) g.box(0, 0.2 + i * 0.3, 0, w * 0.88, 0.24, d + 0.04 + (i === 1 ? 0.2 : 0)); }
  else if (kind === 'crate' && !lod) { g.m('woodOld'); for (const a of [-1, 1]) { g.box(0, h / 2 + a * (h / 2 - 0.06), 0, w + 0.03, 0.12, d + 0.03, 'yY'); for (const b of [-1, 1]) g.box(a * (w / 2 - 0.05), h / 2, b * (d / 2 - 0.05), 0.13, h, 0.13, 'yY'); } }
  else if (kind === 'trunk' && !lod) { g.m(mat === 'leather' ? 'brass' : 'iron'); for (const s of [-1, 1]) g.box(s * w * 0.32, h / 2, 0, 0.05, h + 0.015, d + 0.015, 'y'); }
}

export function defineJunk(room) {
  const list = []; let total = 0;
  for (const [name, [w, f, h, build]] of Object.entries(DEFS)) {
    const small = f < 0.75 && h < 1;
    room.proto('j_' + name, (g, lod) => { g.lod = lod; build(g, rng('junk' + name), lod); }, { lods: small ? [12, 40] : [18, 80], cast: !small });
    total += w; list.push({ name: 'j_' + name, key: name, w, f, h, small, acc: total });
  }
  const pick = (R, filter) => { for (let i = 0; i < 12; i++) { const x = R() * total; const e = list.find((q) => q.acc >= x) || list[0]; if (!filter || filter(e)) return e; } return list[0]; };

  // Stacked towers: several columns of furniture heaped on one another, about 3.4 m across.
  const towers = [];
  const spindly = ['chair', 'chair2', 'stool', 'wheel', 'cage', 'broom', 'lamp', 'frame', 'table', 'clock', 'chair', 'globe'];
  for (let k = 0; k < 14; k++) {
    const H = [3, 4.5, 6, 8, 10, 12, 14][k % 7];
    const name = 'jt' + k; towers.push({ name, h: H });
    room.proto(name, (g, lod) => {
      const R = rng('tower' + k);
      const cols = [[-0.8, -0.7], [0.8, -0.6], [-0.7, 0.8], [0.8, 0.8], [0, 0]];
      const lean = [R.range(-0.08, 0.08), R.range(-0.08, 0.08)];
      // dark heart so that gaps never show daylight
      g.m('clutter', [0.35, 0.32, 0.3]); g.lathe([[1.3, 0], [1.0, H * 0.4], [0.4, H * 0.8], [0, H * 0.85]], { seg: 6, flat: true });
      cols.forEach(([cx, cz], ci) => {
        const top = H * (ci === 4 ? 1 : R.range(0.35, 0.85));
        let y = 0;
        while (y < top) {
          const t = y / H, B = R.pick(y < 0.1 ? BLOCKS.slice(0, 9) : BLOCKS);
          const s = R.range(1.0, 1.4) * (1 - t * 0.3), pull = 1.15 - t * 0.7;
          const x = cx * pull + lean[0] * y + R.range(-0.15, 0.15), z = cz * pull + lean[1] * y + R.range(-0.15, 0.15);
          const tilt = 0.05 + t * 0.22, lying = B[1] > 1.5 && y > 1 && R() < 0.5;
          const rot = [R.range(-tilt, tilt), R() * TAU, R.range(-tilt, tilt) + (lying ? PI / 2 : 0)];
          const seed = R() * 1e6;
          if (lod < 2 || ci % 2 === 0 || B[1] > 1.2) g.at([x, y + (lying ? B[0] * 0.5 * s : 0), z], rot, () => { if (lying) g.translate(0, -B[1] / 2, 0); block(g, rng(seed | 0), B, lod); }, s);
          y += (lying ? B[0] : B[1]) * s * 0.96;
        }
        // something spindly crowning the stack
        const key = R.pick(spindly), rot = [R.range(-0.6, 0.6), R() * TAU, R.range(-0.6, 0.6)];
        if (lod < 2 && (ci === 4 || ci % 2 === k % 2)) g.at([cx * 0.6 + lean[0] * y, y - 0.1, cz * 0.6 + lean[1] * y], rot, () => { g.lod = 1; DEFS[key][3](g, rng(k * 7 + ci), 1); g.lod = lod; }, 1.3);
      });
      // planks and poles jutting out
      for (let i = 0; i < 2; i++) {
        const a = R() * TAU, y = R.range(0.3, 0.8) * H, l = R.range(1.4, 2.2);
        if (lod < 2) { g.m('woodOld'); g.beam([Math.cos(a) * 0.5, y, Math.sin(a) * 0.5], [Math.cos(a) * l, y + R.range(-0.5, 1.5), Math.sin(a) * l], 0.08, 0.2); } else R();
      }
    }, { lods: [30, 75, 300] });
  }
  // low spill of loose things
  for (let k = 0; k < 6; k++) room.proto('jc' + k, (g, lod) => {
    const R = rng('jc' + k);
    for (let i = 0; i < 7; i++) {
      const B = R.pick(BLOCKS), a = (i / 7) * TAU + R(), d = i < 5 ? R.range(0.6, 1.1) : 0.2, y = i < 5 ? 0 : 0.7;
      const rot = [R.range(-0.3, 0.3), R() * TAU, R.range(-0.3, 0.3) + (B[1] > 1.2 ? PI / 2 : 0)], seed = (R() * 1e6) | 0;
      g.at([Math.cos(a) * d, y + (B[1] > 1.2 ? B[0] / 2 : 0), Math.sin(a) * d], rot, () => { if (B[1] > 1.2) g.translate(0, -B[1] / 2, 0); block(g, rng(seed), B, lod); });
    }
  }, { lods: [25, 70, 250] });
  return { list, pick, towers, clusters: 6 };
}
