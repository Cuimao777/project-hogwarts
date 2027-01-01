// Shared materials, palettes and modelling helpers for the domestic pack.
import { LIVE, vapour } from './shader.js';
import { defineMat, Geo, TAU, clamp, lerp, smoothstep, curve, bez, qbez, smooth, v3, m4, rng, hashString, archFn, archPts, archHalf, opening, shift, offset2, scaleProf, PROFILES } from '../../lib.js';

export { Geo, TAU, clamp, lerp, smoothstep, curve, bez, qbez, smooth, v3, m4, rng, hashString, archFn, archPts, archHalf, opening, shift, offset2, scaleProf, PROFILES };
export const PI = Math.PI;

// ------------------------------------------------------------------ materials
const M = (n, tex, c, o) => { defineMat('domestic_' + n, tex, c, o); return 'domestic_' + n; };
export const MAT = {
  // kitchen masonry
  stone: M('stone', 'bigashlar', [0.15, 0.12, 0.095], { rough: 0.86, macro: 1, size: 5 }),
  wall: M('wall', 'bigashlar', [0.16, 0.128, 0.1], { rough: 0.86, macro: 1, size: 4.6 }),
  trim: M('trim', 'trim', [0.18, 0.148, 0.118], { rough: 0.78, macro: 0.8, size: 1.5, bump: 0.45 }),
  carve: M('carve', 'carving', [0.18, 0.15, 0.12], { rough: 0.8, macro: 0.5 }),
  vault: M('vault', 'ashlar', [0.14, 0.11, 0.088], { rough: 0.9, macro: 1, size: 3.4 }),
  floor: M('floor', 'flags', [0.105, 0.088, 0.074], { rough: 0.5, macro: 1, size: 5.5 }),
  floor2: M('floor2', 'flags', [0.075, 0.064, 0.056], { rough: 0.5, macro: 1, size: 4 }),
  brick: M('brick', 'brick', [0.17, 0.075, 0.048], { rough: 0.9, macro: 0.9, size: 2.6 }),
  brick2: M('brick2', 'brick', [0.14, 0.085, 0.06], { rough: 0.9, macro: 0.9, size: 2.6 }),
  paver: M('paver', 'brick', [0.1, 0.055, 0.04], { rough: 0.5, macro: 1, size: 4.4, bump: 0.6 }),
  soot: M('soot', 'brick', [0.06, 0.045, 0.038], { rough: 0.95, macro: 0.6, size: 2.2 }),
  fireback: M('fireback', 'brick', [0.32, 0.13, 0.07], { rough: 0.95, size: 2.2, spec: 0.1 }),
  ovenin: M('ovenin', 'brick', [0.2, 0.1, 0.06], { mode: 'glow', emit: 0.5, rough: 0.95, size: 1.6, spec: 0.1 }),
  coals: M('coals', 'rock', [0.03, 0.03, 0.03], { mode: 'coals', emit: 2.4, size: 0.7, rough: 0.9 }),
  ember: M('ember', null, [0, 0, 0], { mode: 'glow', emit: 1.6 }),
  tile: M('tile', 'checker', [0.3, 0.26, 0.2], { mode: 'checker', color2: [0.25, 0.215, 0.165], rough: 0.3, size: 1.1, macro: 0.6 }),
  quarry: M('quarry', 'checker', [0.17, 0.07, 0.04], { mode: 'checker', color2: [0.13, 0.06, 0.035], rough: 0.5, size: 1.3, macro: 0.8 }),
  marble: M('marble', 'marble', [0.3, 0.285, 0.26], { mode: 'marble', color2: [0.16, 0.15, 0.14], rough: 0.3 }),
  // bright corridor
  pale: M('pale', 'ashlar', [0.42, 0.37, 0.3], { rough: 0.82, macro: 0.7, size: 3.2, bump: 0.8 }),
  paletrim: M('paletrim', 'trim', [0.46, 0.41, 0.34], { rough: 0.72, macro: 0.5, bump: 0.6 }),
  palecarve: M('palecarve', 'carving', [0.42, 0.37, 0.3], { rough: 0.78, macro: 0.4 }),
  palevault: M('palevault', 'plaster', [0.46, 0.41, 0.33], { rough: 0.9, macro: 0.6 }),
  palefloor: M('palefloor', 'flags', [0.27, 0.235, 0.195], { rough: 0.5, macro: 0.9, size: 4 }),
  paleband: M('paleband', 'trim', [0.16, 0.12, 0.095], { rough: 0.45, macro: 0.8, size: 2.4 }),
  // cellar
  rubble: M('rubble', 'rubble', [0.17, 0.145, 0.12], { rough: 0.9, macro: 1 }),
  cvault: M('cvault', 'brick', [0.15, 0.1, 0.075], { rough: 0.9, macro: 1, size: 2.6 }),
  ctrim: M('ctrim', 'trim', [0.15, 0.13, 0.11], { rough: 0.85, macro: 1, size: 1.8, bump: 0.6 }),
  cfloor: M('cfloor', 'flags', [0.11, 0.095, 0.08], { rough: 0.55, macro: 1, size: 3.6 }),
  // burrow
  earth: M('earth', 'earth', [0.19, 0.13, 0.085], { rough: 0.97, macro: 1, size: 1.3, bump: 0.45, spec: 0.3 }),
  earth2: M('earth2', 'earth', [0.14, 0.1, 0.07], { rough: 0.92, macro: 1, size: 1.6, bump: 0.6 }),
  cob: M('cob', 'plaster', [0.3, 0.22, 0.13], { rough: 0.95, macro: 1, size: 3 }),
  root: M('root', 'bark', [0.13, 0.09, 0.06], { rough: 0.95, size: 1.0, bump: 0.6, spec: 0.2 }),
  pebble: M('pebble', 'trim', [0.17, 0.145, 0.12], { rough: 0.7, size: 1.2, macro: 0.6 }),
  moss: M('moss', 'earth', [0.07, 0.1, 0.03], { rough: 0.95, macro: 1, size: 1 }),
  // wood
  oak: M('oak', 'wood', [0.13, 0.078, 0.042], { rough: 0.55, wood: true, macro: 0.4 }),
  oakd: M('oakd', 'wood', [0.075, 0.045, 0.027], { rough: 0.55, wood: true, macro: 0.4 }),
  top: M('top', 'wood', [0.17, 0.11, 0.065], { rough: 0.55, wood: true, macro: 0.8, size: 2.0 }),
  beech: M('beech', 'wood', [0.3, 0.2, 0.12], { rough: 0.65, wood: true, macro: 0.2, size: 0.8 }),
  raw: M('raw', 'wood', [0.19, 0.14, 0.095], { rough: 0.82, wood: true, macro: 0.5 }),
  cask: M('cask', 'wood', [0.15, 0.09, 0.05], { rough: 0.65, wood: true, macro: 0.5, size: 1.0 }),
  honey: M('honey', 'wood', [0.3, 0.17, 0.065], { rough: 0.4, wood: true, macro: 0.3 }),
  honey2: M('honey2', 'wood', [0.2, 0.105, 0.04], { rough: 0.45, wood: true, macro: 0.3 }),
  planks: M('planks', 'planks', [0.12, 0.075, 0.043], { rough: 0.75, wood: true, macro: 0.5 }),
  plankd: M('plankd', 'planks', [0.07, 0.045, 0.028], { rough: 0.8, wood: true, macro: 0.5 }),
  wicker: M('wicker', 'wicker', [0.3, 0.2, 0.1], { rough: 0.75, size: 0.35 }),
  // metal
  copper: M('copper', 'metal', [0.9, 0.45, 0.26], { rough: 0.34, metal: 0.85, size: 0.8, bump: 0.35 }),
  copper2: M('copper2', 'metal', [0.62, 0.34, 0.22], { rough: 0.42, metal: 0.8, size: 2.2, bump: 0.4 }),
  brass: M('brass', 'metal', [0.82, 0.6, 0.28], { rough: 0.32, metal: 0.9, size: 0.6, bump: 0.4 }),
  gold: M('gold', 'metal', [0.95, 0.7, 0.32], { rough: 0.3, metal: 0.9, size: 0.4, bump: 0.3 }),
  silver: M('silver', 'metal', [0.75, 0.73, 0.7], { rough: 0.34, metal: 0.85, size: 0.4, bump: 0.3 }),
  pewter: M('pewter', 'metal', [0.5, 0.5, 0.49], { rough: 0.42, metal: 0.85, size: 0.5, bump: 0.4 }),
  tin: M('tin', 'metal', [0.62, 0.6, 0.57], { rough: 0.4, metal: 0.8, size: 0.5, bump: 0.3 }),
  steel: M('steel', 'metal', [0.7, 0.7, 0.72], { rough: 0.25, metal: 0.85, size: 0.3, bump: 0.2 }),
  iron: M('iron', 'metal', [0.075, 0.07, 0.066], { rough: 0.55, metal: 0.6, size: 0.8 }),
  wrought: M('wrought', 'metal', [0.04, 0.035, 0.032], { rough: 0.7, metal: 0.4, spec: 0.3, size: 0.8 }),
  // food
  food: M('food', 'leather', [0.85, 0.85, 0.85], { rough: 0.55, size: 0.22, bump: 0.35 }),
  crust: M('crust', 'plaster', [0.85, 0.85, 0.85], { rough: 0.6, size: 0.6, bump: 0.6 }),
  glaze: M('glaze', 'leather', [0.85, 0.85, 0.85], { rough: 0.38, size: 0.5, bump: 0.2, spec: 0.5 }),
  fruit: M('fruit', null, [0.85, 0.85, 0.85], { rough: 0.3, spec: 0.55 }),
  soft: M('soft', 'plaster', [0.85, 0.85, 0.85], { rough: 0.75, size: 0.4, bump: 0.5 }),
  jelly: M('jelly', null, [0.85, 0.85, 0.85], { rough: 0.12, spec: 0.8, trans: 0.8 }),
  soup: M('soup', null, [0.85, 0.85, 0.85], { rough: 0.18, spec: 0.6 }),
  flour: M('flour', 'plaster', [0.62, 0.6, 0.55], { rough: 1, size: 0.5, bump: 0.4, spec: 0.1 }),
  // crockery & cloth
  china: M('china', null, [0.6, 0.58, 0.53], { rough: 0.18 }),
  crock: M('crock', 'trim', [0.75, 0.75, 0.75], { rough: 0.3, size: 0.4, bump: 0.2 }),
  terra: M('terra', 'trim', [0.3, 0.13, 0.07], { rough: 0.8, size: 0.6, bump: 0.5 }),
  linen: M('linen', 'cloth', [0.5, 0.47, 0.42], { rough: 0.95, sheen: 0.4, size: 0.4 }),
  cloth: M('cloth', 'cloth', [0.75, 0.73, 0.7], { rough: 0.95, sheen: 0.4, size: 0.4 }),
  sacking: M('sacking', 'cloth', [0.3, 0.23, 0.15], { rough: 0.98, sheen: 0.3, size: 1.1, bump: 1.2 }),
  sacking2: M('sacking2', 'cloth', [0.42, 0.37, 0.29], { rough: 0.98, sheen: 0.3, size: 0.8, bump: 1.1 }),
  leaf: M('leaf', null, [0.8, 0.8, 0.8], { rough: 0.5, trans: 0.5 }),
  foliage: M('foliage', 'leaves', [0.6, 0.6, 0.6], { rough: 0.6, trans: 0.4, size: 0.5 }),
  herb: M('herb', 'leaves', [0.55, 0.55, 0.5], { rough: 0.85, trans: 0.2, size: 0.35 }),
  glass: M('glass', null, [0.8, 0.8, 0.8], { rough: 0.1, spec: 0.8 }),
  preserve: M('preserve', null, [0.7, 0.7, 0.7], { mode: 'glow', rough: 0.12, emit: 0.06, spec: 0.7 }),
  water: M('water', null, [0.03, 0.04, 0.04], { rough: 0.08, spec: 0.6 }),
  suds: M('suds', 'plaster', [0.6, 0.6, 0.58], { rough: 0.5, size: 0.3, bump: 0.8 }),
  // lights
  lamp: M('lamp', null, [0.3, 0.2, 0.12], { mode: 'glow', emit: 0.85, grouped: 1, floorGlow: 0.6 }),
  lamp2: M('lamp2', null, [0.4, 0.3, 0.2], { mode: 'glow', emit: 0.9, grouped: 1, floorGlow: 0.6 }),
  glow: M('glow', null, [0, 0, 0], { mode: 'glow', emit: 1.0 }),
  dim: M('dim', null, [0.2, 0.2, 0.2], { mode: 'glow', emit: 0.25, rough: 0.6 }),
  canvas: M('canvas', 'cloth', [0.8, 0.8, 0.8], { rough: 0.6, size: 0.3, bump: 0.3 }),
  chalk: M('chalk', null, [0.5, 0.5, 0.47], { rough: 0.95 }),
  slate: M('slate', 'trim', [0.045, 0.05, 0.05], { rough: 0.7, size: 1.2 }),
  hood: M('hood', 'plaster', [0.4, 0.19, 0.1], { rough: 0.55, metal: 0.7, size: 3, bump: 0.8, spec: 0.4, macro: 0.8 }),
  oldsilver: M('oldsilver', 'metal', [0.5, 0.48, 0.45], { rough: 0.45, metal: 0.8, size: 0.5, bump: 0.4 }),
  log: 'domestic_log', crackle: 'domestic_crackle', firemouth: 'domestic_firemouth',
};

// ------------------------------------------------------------------ colour
export const hex = (h, k = 1.15) => { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => Math.min(1, Math.pow(v / 255, 2.2) * k)); };
export const mul = (c, k) => [Math.min(1, c[0] * k), Math.min(1, c[1] * k), Math.min(1, c[2] * k)];
export const mix = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
export const grey = (k) => [k, k, k];

export const C = {
  crust: hex('#b8783a'), crustD: hex('#7e4a1e'), crustL: hex('#d4a462'), crumb: hex('#cbb68e'), dough: hex('#d8c8a8'),
  roast: hex('#a05a28'), roastD: hex('#6e3816'), roastL: hex('#c07e40'), meat: hex('#a85a50'), raw: hex('#a84840'), ham: hex('#c08070'), fat: hex('#d8c0a0'),
  pea: hex('#5c842c'), carrot: hex('#cc6a22'), potato: hex('#c08c40'), spud: hex('#9a7a50'), mash: hex('#c8b48c'), leaf: hex('#4a742c'), leafD: hex('#2e5220'), leafL: hex('#7a9a44'),
  apple: hex('#a02820'), appleG: hex('#86a03c'), orange: hex('#d47c22'), lemon: hex('#d8bc40'), grape: hex('#4a2040'), grapeG: hex('#a0b050'), pear: hex('#b09a44'), plum: hex('#5a2a48'),
  cheese: hex('#d8aa44'), rind: hex('#b07a30'), cream: hex('#d8ccb8'), choc: hex('#4a2a1a'), jam: hex('#861422'), jelly: hex('#b01c30'), jellyG: hex('#4a7a38'), jellyO: hex('#d07a18'),
  gravy: hex('#5a3018'), soup: hex('#c06a24'), stew: hex('#6a3a1c'), egg: hex('#d8ccb4'), eggB: hex('#c09a70'), yolk: hex('#e8a020'), sausage: hex('#8a4a28'), pumpkin: hex('#c86c20'),
  onion: hex('#b07a3c'), redonion: hex('#7a3450'), garlic: hex('#d0c4b0'), cabbage: hex('#7c9a50'), redcab: hex('#6a3050'), turnip: hex('#c8b8a8'), leek: hex('#c8d0a0'), tomato: hex('#b83020'),
  beet: hex('#5a1830'), fish: hex('#8a9498'), salmon: hex('#d08060'), butter: hex('#e0c878'), treacle: hex('#b87020'), berry: hex('#a01c28'),
};

export const FIRE = [1.0, 0.46, 0.17], AMBER = [1.0, 0.58, 0.27], WARM = [1.0, 0.66, 0.38], CANDLE = [1.0, 0.6, 0.3];
export const HOUSE = { gryffindor: [[0.22, 0.035, 0.025], [0.45, 0.3, 0.09]], slytherin: [[0.04, 0.12, 0.065], [0.36, 0.37, 0.36]], ravenclaw: [[0.04, 0.065, 0.16], [0.38, 0.24, 0.11]], hufflepuff: [[0.42, 0.28, 0.06], [0.04, 0.035, 0.03]] };
export const CROCKS = [[0.55, 0.48, 0.36], [0.3, 0.17, 0.08], [0.16, 0.22, 0.34], [0.62, 0.58, 0.5], [0.25, 0.3, 0.2], [0.5, 0.32, 0.14]];
export const JAMS = [[0.45, 0.05, 0.04], [0.7, 0.35, 0.05], [0.3, 0.35, 0.08], [0.3, 0.05, 0.15], [0.65, 0.5, 0.12], [0.5, 0.15, 0.05]];
export const WINES = [[0.03, 0.07, 0.03], [0.06, 0.05, 0.02], [0.08, 0.02, 0.02], [0.04, 0.05, 0.03], [0.1, 0.06, 0.02]];
export const COPPERS = [[1, 1, 1], [1, 0.88, 0.8], [0.8, 0.72, 0.66], [0.95, 1, 0.85], [0.7, 0.62, 0.58]];

// ------------------------------------------------------------------ cached stamps
const cache = new Map();
export function tmpl(key, fn, lod = 0) {
  const k = key + ':' + lod; let g = cache.get(k);
  if (!g) { g = new Geo(512, { lod, rng: rng(hashString(key)) }); fn(g, g.R); cache.set(k, g); }
  return g;
}
const _m = new Float32Array(16);
export function put(g, src, x, y, z, rot = 0, s = 1, tint) {
  if (g.dry) return g;
  g.push(m4.compose([x, y, z], rot, s, _m)); g.stamp(src, tint || ONE); return g.pop();
}
const ONE = [1, 1, 1];
/** Stamp a kit prop's mesh straight into static geometry. */
export function bake(R, g, name, x, y, z, rot = 0, s = 1, tint) { if (!g.dry) put(g, R.W.kit.geo(name), x, y, z, rot, s, tint); }

// ------------------------------------------------------------------ fast primitives
const hash = (n) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
export { hash };
/** Cheap smooth-ish periodic wobble. */
export const wob = (a, b, s = 0) => Math.sin(a * 3 + s * 1.3 + b * 2.1) * 0.5 + Math.sin(a * 5 - s * 2.7 + b * 3.3) * 0.3 + Math.sin(a * 2 + s + b * 5.1) * 0.2;

/**
 * Lathe with per-ring or per-vertex colour and optional radial modulation.
 * prof [[r,y],...]. o: {seg, x,y,z, sx, sz, col: fn(t, a, i)->rgb | rgb[], mod: fn(a,t,i)->k, smooth, ao}
 */
export function rev(g, prof, o = {}) {
  if (g.dry) return g;
  let seg = o.seg || 12; if (g.lod) seg = Math.max(o.min || 5, Math.round(seg * 0.55)); else if (g.det && seg > 6) seg = Math.max(6, Math.round(seg * g.det));
  let P = prof;
  if ((g.lod || (g.det && g.det < 0.7)) && P.length > 6 && !o.keep) P = P.filter((_, i) => i === 0 || i === P.length - 1 || i % 2 === 0);
  const n = P.length, cx = o.x || 0, cy = o.y || 0, cz = o.z || 0, sx = o.sx || 1, sz = o.sz || 1;
  const col = o.col, perV = typeof col === 'function' && col.length > 1, mod = o.mod, ao0 = g._ao;
  const crease = Math.cos(((o.crease ?? 60) * PI) / 180);
  const sn = [], acc = [0];
  for (let i = 0; i < n - 1; i++) { const dr = P[i + 1][0] - P[i][0], dy = P[i + 1][1] - P[i][1], l = Math.hypot(dr, dy) || 1e-6; sn.push([dy / l, -dr / l]); acc.push(acc[i] + l); }
  let maxR = 0.01; for (const p of P) maxR = Math.max(maxR, p[0]);
  const circ = maxR * TAU, ph = o.phase || 0, arc = o.arc || TAU;
  const ring = (i, nr, ny) => {
    const base = g.vcount, [r, y] = P[i], t = i / (n - 1);
    if (col && !perV) { const c = typeof col === 'function' ? col(t) : col[Math.min(col.length - 1, i)]; g.c(c[0], c[1], c[2]); }
    if (o.ao) g.ao(ao0 * o.ao(t, i));
    for (let s = 0; s <= seg; s++) {
      const a = ph + (arc * s) / seg, ca = Math.cos(a), sa = -Math.sin(a);
      if (perV) { const c = col(t, a, i); g.c(c[0], c[1], c[2]); }
      const rr = mod ? r * mod(a, t, i) : r;
      g.vertex(cx + ca * rr * sx, cy + y, cz + sa * rr * sz, ca * nr / sx, ny, sa * nr / sz, (circ * s) / seg, acc[i]);
    }
    return base;
  };
  let prev = -1;
  for (let i = 0; i < n - 1; i++) {
    const s = sn[i]; let r0 = prev;
    if (r0 < 0) { const q = sn[i - 1]; if (q && q[0] * s[0] + q[1] * s[1] > crease) { const x = q[0] + s[0], y = q[1] + s[1], l = Math.hypot(x, y) || 1; r0 = ring(i, x / l, y / l); } else r0 = ring(i, s[0], s[1]); }
    const q = sn[i + 1]; let r1;
    if (q && q[0] * s[0] + q[1] * s[1] > crease) { const x = q[0] + s[0], y = q[1] + s[1], l = Math.hypot(x, y) || 1; r1 = prev = ring(i + 1, x / l, y / l); } else { r1 = ring(i + 1, s[0], s[1]); prev = -1; }
    const z0 = P[i][0] < 1e-6, z1 = P[i + 1][0] < 1e-6;
    for (let k = 0; k < seg; k++) { const a = r0 + k, b = a + 1, c = r1 + k + 1, d = r1 + k; if (!z0) g.tri(a, b, c); if (!z1) g.tri(a, c, d); }
  }
  if (o.ao) g.ao(ao0);
  if (col) g.c(1);
  return g;
}

/** Rounded lump resting on y, coloured bottom->top. */
export function lump(g, x, y, z, rx, ry, rz, c0, c1 = c0, o = {}) {
  const nu = o.nu || 10, nv = g.lod ? Math.max(2, (o.nv || 5) - 2) : g.det && g.det < 0.8 ? Math.max(3, (o.nv || 5) - 1) : o.nv || 5, flat = o.flat ?? 0.5, amp = o.amp ?? 0.06, seed = o.seed ?? x * 31.7 + z * 17.3 + y * 7.1;
  const sq = o.sq || 1, P = [];
  for (let i = 0; i <= nv; i++) {
    const b = lerp(-PI / 2 * flat, PI / 2, i / nv);
    let cb = Math.cos(b), sb = Math.sin(b);
    if (sq !== 1) { cb = Math.pow(Math.max(cb, 0), sq); sb = Math.sign(sb) * Math.pow(Math.abs(sb), sq); }
    P.push([i === nv || (i === 0 && flat >= 1) ? 0 : cb, sb + Math.sin((PI / 2) * flat)]);
  }
  if (o.mat) g.m(o.mat);
  const yaw = o.yaw || 0, vary = o.vary ?? 0.12;
  const opt = {
    seg: nu, sx: rx, sz: rz, crease: 89, keep: true, min: 4,
    mod: amp || o.mod ? (a, t) => (t >= 1 ? 1 : 1 + amp * wob(a, t * 2, seed)) * (o.mod ? o.mod(a, t) : 1) : null,
    col: g.lod || !vary ? (t) => mix(c0, c1, clamp(t * 1.25 - 0.1, 0, 1)) : (t, a) => mul(mix(c0, c1, clamp(t * 1.25 - 0.1 + 0.2 * wob(a, t * 3, seed + 4), 0, 1)), 1 - vary * (0.5 + 0.5 * wob(a * 2, t * 5, seed))),
    ao: o.noao ? null : (t) => 0.6 + 0.4 * Math.min(1, t * 2.5),
  };
  const Q = P.map(([r, h]) => [r, h * ry * (o.sink ?? 0.95)]);
  if (yaw || o.rot) { g.push(m4.compose([x, y, z], o.rot || yaw, 1, _m)); rev(g, Q, opt); g.pop(); }
  else { opt.x = x; opt.y = y; opt.z = z; rev(g, Q, opt); }
  return g;
}
/** Very cheap blob (fruit, peas): ~20-30 tris. Centred. */
export function blob(g, x, y, z, r, c, o = {}) {
  const seg = o.seg || 6, sy = o.sy || 0.9, sx = o.sx || 1;
  if (g.dry) return g;
  const n = g.lod ? 4 : g.det && g.det < 0.7 ? Math.min(seg, 5) : seg, base = g.vcount, ph = o.ph ?? x * 13 + z * 7;
  const top = o.top || c, bot = o.bot || mul(c, 0.6);
  g.c(top[0], top[1], top[2]); g.vertex(x, y + r * sy, z, 0, 1, 0, x, z);
  const rings = o.fine && !g.lod && !(g.det < 0.7) ? [[0.75, 0.62, 0.8], [1, 0.05, 0.5], [0.75, -0.6, 0.1]] : [[0.92, 0.35, 0.7], [0.85, -0.45, 0.15]];
  for (const [k, h, t] of rings) {
    const cc = mix(bot, top, t); g.c(cc[0], cc[1], cc[2]);
    for (let i = 0; i < n; i++) { const a = ph + ((i + (h < 0 ? 0.5 : 0)) / n) * TAU, ca = Math.cos(a), sa = -Math.sin(a); g.vertex(x + ca * r * k * sx, y + r * sy * h, z + sa * r * k, ca * k, h, sa * k, x + ca * r, z + sa * r); }
  }
  g.c(bot[0], bot[1], bot[2]); const b = g.vertex(x, y - r * sy, z, 0, -1, 0, x, z);
  const R = rings.length;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    g.tri(base, base + 1 + i, base + 1 + j);
    for (let q = 0; q < R - 1; q++) { const a0 = base + 1 + q * n; g.quadIdx(a0 + i, a0 + n + i, a0 + n + j, a0 + j); }
    if (!o.open) g.tri(b, base + 1 + (R - 1) * n + j, base + 1 + (R - 1) * n + i);
  }
  return g;
}
/** Ellipsoid centred at (x,y,z). */
export function ell(g, x, y, z, rx, ry, rz, seg = 10, rot, o = {}) {
  const rings = Math.max(3, Math.round(seg / 2)), P = [];
  for (let i = 0; i <= rings; i++) { const a = -PI / 2 + (PI * i) / rings; P.push([i === 0 || i === rings ? 0 : Math.cos(a), Math.sin(a) * ry]); }
  const opt = { seg, sx: rx, sz: rz, crease: 89, ...o };
  if (rot) { g.push(m4.compose([x, y, z], rot, 1, _m)); rev(g, P, opt); return g.pop(); }
  opt.x = x; opt.y = y; opt.z = z; return rev(g, P, opt);
}
/** Tapered rounded stick from a to b. */
export function stick(g, a, b, r0, r1 = r0, c0, c1 = c0, o = {}) {
  if (g.dry) return g;
  const seg = o.seg || 6, k = g.lod || g.det < 0.7 ? Math.min(2, o.k || 4) : o.k || 4;
  return g.along(a, b, (len) => {
    const P = [[0, 0]];
    for (let i = 0; i <= k; i++) { const t = i / k, e = o.blunt ? (i === 0 || i === k ? 0.6 : 1) : 0.45 + 0.55 * Math.pow(Math.sin(clamp(t, 0.03, 0.97) * PI), 0.35); P.push([lerp(r0, r1, t) * e * (o.prof ? o.prof(t) : 1), len * (0.04 + 0.92 * t)]); }
    P.push([0, len]);
    rev(g, P, { seg, crease: 89, keep: true, min: 4, sx: o.sx, sz: o.sz, col: c0 ? (t) => (o.band ? mix(c0, c1, 0.5 + 0.5 * Math.sin(t * o.band + a[0] * 40)) : mix(c0, c1, t)) : null });
  }, o.up);
}
/** Smoothed tapered tube. */
export function limb(g, pts, r0, r1 = r0, seg = 6, n = 3, rf) {
  const path = n > 1 && pts.length > 2 && !g.lod ? smooth(pts, n) : pts;
  return g.tube(path, rf || (r0 === r1 ? r0 : (t) => lerp(r0, r1, t)), { seg });
}
/** Torus standing in the XY plane. */
export const ringV = (g, x, y, z, R, r, seg = 12, tseg = 4, yaw = 0) => g.in(x, y, z, [PI / 2, yaw, 0], () => g.torus(0, 0, 0, R, r, seg, tseg));
/** Run fn with local +Y pointing along +Z. */
export const zAxis = (g, x, y, z, fn, s = 1) => g.in(x, y, z, [PI / 2, 0, 0], fn, s);
/** Run fn with local +Y pointing along +X. */
export const xAxis = (g, x, y, z, fn, s = 1) => g.in(x, y, z, [0, 0, -PI / 2], fn, s);
/** Flat band hoop in XZ. */
export const hoop = (g, x, y, z, R, w, t, seg = 20) => g.lathe([[R - t, -w / 2], [R, -w / 2], [R, w / 2], [R - t, w / 2], [R - t, -w / 2]], { x, y, z, seg, crease: 30 });
/** Cheap square-section bar. */
export function rod4(g, a, b, w, h = w) { return g.along(a, b, (len) => g.bx(-w / 2, 0, -h / 2, w / 2, len, h / 2, 'yY')); }

/** Chain of cheap links. */
export function chain(g, a, b, link = 0.1, drop = 0, mat = MAT.iron) {
  if (g.dry) return;
  const L = v3.dist(a, b) + drop * 0.8, n = Math.max(2, Math.round(L / (link * 0.8)));
  const at = (t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t) - drop * 4 * t * (1 - t), lerp(a[2], b[2], t)];
  if (g.lod > 0 || n > 50) { g.m(mat); if (drop) g.sag(a, b, drop, link * 0.2, 8, 4); else g.rod(a, b, link * 0.2, link * 0.2, 4, false); return; }
  const src = tmpl('link' + mat, (q) => { q.m(mat); const p = []; for (let i = 0; i <= 4; i++) { const t = (i / 4) * TAU, c = Math.cos(t), s = Math.sin(t); p.push([c * 0.3, s * 0.6, 0]); } q.tube(p, 0.11, { seg: 3 }); });
  for (let i = 0; i < n; i++) g.along(at(i / n), at((i + 1) / n), (len) => put(g, src, 0, len / 2, 0, (i % 2) * PI / 2, link));
}
/** Suspension: links near the bottom, plain rod above. */
export function hangRod(g, x, y0, z, y1, links = 0.8, r = 0.014) {
  if (g.dry || y1 <= y0) return;
  const m = Math.min(y1, y0 + links);
  if (links > 0) chain(g, [x, y0, z], [x, m, z], 0.1);
  g.m(MAT.iron);
  if (y1 > m + 0.01) { g.rod([x, m, z], [x, y1, z], r, r, 4, false); if (links > 0) g.bx(x - 0.03, m - 0.03, z - 0.03, x + 0.03, m + 0.03, z + 0.03); }
}
/** S-hook hanging from (x,y,z). */
export function hook(g, x, y, z, s = 1, yaw = 0) {
  put(g, tmpl('hook', (q) => { q.m(MAT.iron); q.tube([[0.02, -0.01, 0], [0.015, 0.02, 0], [-0.015, 0.02, 0], [-0.02, -0.01, 0], [0.015, -0.06, 0], [0.015, -0.09, 0], [-0.01, -0.1, 0], [-0.025, -0.075, 0]], 0.006, { seg: 3 }); }), x, y, z, yaw, s);
}

/** Two-sided leaf blade from p along dir. */
export function leaf(g, p, dir, len, w, c0, c1 = c0, o = {}) {
  if (g.dry) return g;
  const d = v3.norm(dir); let side = v3.cross(d, o.up || [0, 1, 0]); if (v3.len(side) < 0.1) side = [1, 0, 0]; side = v3.norm(side);
  const nrm = v3.norm(v3.cross(side, d)), droop = o.droop ?? 0.25, n = g.lod ? 1 : o.n || 2;
  if (n === 1) { // pointed kite
    const at1 = (t, s) => [p[0] + d[0] * len * t + side[0] * w * s, p[1] + d[1] * len * t + side[1] * w * s - droop * len * t * t, p[2] + d[2] * len * t + side[2] * w * s];
    const Q = [at1(0, 0), at1(0.4, 1), at1(1, 0), at1(0.4, -1)], K = [c0, mix(c0, c1, 0.45), c1, mix(c0, c1, 0.45)];
    for (const f of [1, -1]) { const b = g.vcount; for (let i = 0; i < 4; i++) { g.c(K[i][0], K[i][1], K[i][2]); g.vertex(Q[i][0], Q[i][1], Q[i][2], nrm[0] * f, nrm[1] * f + 0.3, nrm[2] * f, i * 0.05, i * 0.05); } if (f > 0) g.quadIdx(b, b + 1, b + 2, b + 3); else g.quadIdx(b, b + 3, b + 2, b + 1); }
    return g;
  }
  const at = (t, s) => { const ww = w * Math.sin(Math.min(1, t * 0.92 + 0.06) * PI) ** 0.8; return [p[0] + d[0] * len * t + side[0] * ww * s, p[1] + d[1] * len * t + side[1] * ww * s - droop * len * t * t, p[2] + d[2] * len * t + side[2] * ww * s]; };
  for (const f of [1, -1]) {
    const base = g.vcount, N = [nrm[0] * f, nrm[1] * f + 0.3, nrm[2] * f];
    for (let i = 0; i <= n; i++) {
      const t = i / n, c = mix(c0, c1, t); g.c(c[0], c[1], c[2]);
      const A = at(t, -1), B = at(t, 1);
      g.vertex(A[0], A[1], A[2], N[0], N[1], N[2], 0, t * len); g.vertex(B[0], B[1], B[2], N[0], N[1], N[2], w * 2, t * len);
    }
    // winding: cross(side, d) = nrm, so A(i) -> B(i) -> B(i+1) faces nrm
    for (let i = 0; i < n; i++) { const k = base + i * 2; if (f > 0) g.quadIdx(k, k + 1, k + 3, k + 2); else g.quadIdx(k, k + 2, k + 3, k + 1); }
  }
  return g;
}

/** Moulding wrapping front and sides of a box backed at z0. */
export function wrapMould(g, hw, z0, z1, y, prof, d, h, all = false) {
  const pts = all ? [[-hw, z0], [-hw, z1], [hw, z1], [hw, z0], [-hw, z0]] : [[-hw, z0], [-hw, z1], [hw, z1], [hw, z0]];
  return g.mouldPath(pts, y, prof, d, h, { loop: all });
}
/** Rectangular moulded frame in XY. */
export function frameRect(g, x0, y0, x1, y1, z, w = 0.06, d = 0.04) {
  const pts = [[x0, y0], [x0, y1], [x1, y1], [x1, y0], [x0, y0]];
  return g.sweep(pts.map((p) => [p[0], p[1], z]), [[0, 0], [d * 0.7, w * 0.15], [d, w * 0.5], [d * 0.6, w * 0.85], [0, w]], { side: [0, 0, 1], center: [-d, w / 2], loop: true, crease: 50 });
}
/** Turned spindle. */
export function turned(g, x, y, z, h, r, kind = 'bal', seg = 8) {
  const K = {
    bal: [[1.2, 0], [1.2, 0.08], [0.8, 0.12], [1.35, 0.3], [1.1, 0.42], [0.6, 0.7], [0.75, 0.82], [1.1, 0.86], [0.8, 0.9], [1, 1]],
    finial: [[1, 0], [0.6, 0.15], [1.1, 0.35], [1, 0.5], [0.4, 0.65], [0.5, 0.75], [0, 1]],
    knob: [[0.5, 0], [0.5, 0.3], [1, 0.6], [0.8, 0.9], [0, 1]],
    col: [[1.5, 0], [1.5, 0.06], [1.1, 0.1], [1.3, 0.14], [1, 0.18], [0.9, 0.86], [1.2, 0.9], [1.5, 1]],
  }[kind];
  return rev(g, K.map(([a, b]) => [a * r, b * h]), { x, y, z, seg, crease: 50 });
}

// ------------------------------------------------------------------ 2D helpers
export function topAt(pts, x) { let y = 0; for (let i = 0; i < pts.length - 1; i++) { const a = pts[i], b = pts[i + 1]; if ((a[0] - x) * (b[0] - x) <= 0 && a[0] !== b[0]) y = Math.max(y, lerp(a[1], b[1], (x - a[0]) / (b[0] - a[0]))); } return y; }
export function halfAt(pts, y) { let w = 0; for (let i = 0; i < pts.length - 1; i++) { const a = pts[i], b = pts[i + 1]; if ((a[1] - y) * (b[1] - y) <= 0 && a[1] !== b[1]) w = Math.max(w, Math.abs(lerp(a[0], b[0], (y - a[1]) / (b[1] - a[1])))); } return w; }
export function stroke(g, pts, w, z) {
  for (let i = 0; i < pts.length - 1; i++) { const a = pts[i], b = pts[i + 1], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, nx = (-dy / l) * w / 2, ny = (dx / l) * w / 2; g.face([a[0] - nx, a[1] - ny, z], [b[0] - nx, b[1] - ny, z], [b[0] + nx, b[1] + ny, z], [a[0] + nx, a[1] + ny, z], [0, 0, 1]); }
}
export const circ = (cx, cy, r, n = 20, a0 = 0, a1 = TAU, ry = r) => curve(n, (t) => { const a = lerp(a0, a1, t); return [cx + Math.cos(a) * r, cy + Math.sin(a) * ry]; });
/** Segmental arch outline with vertical jambs. */
export function segArch(w, h, rise, n = 12) {
  const hw = w / 2, R = (hw * hw + rise * rise) / (2 * rise), cy = h - R, a0 = Math.asin(Math.min(1, hw / R)), pts = [];
  if (h - rise > 1e-3) pts.push([-hw, 0]);
  for (let i = 0; i <= n; i++) { const a = lerp(-a0, a0, i / n); pts.push([Math.sin(a) * R, cy + Math.cos(a) * R]); }
  if (h - rise > 1e-3) pts.push([hw, 0]);
  return pts;
}
/** Individual voussoirs around an arch head. */
export function voussoirs(g, loc, cx, y0, z, w = 0.35, depth = 0.08, o = {}) {
  const head = loc.filter((p, i) => !(i === 0 && Math.abs(loc[1][0] - p[0]) < 1e-4) && !(i === loc.length - 1 && Math.abs(loc[i - 1][0] - p[0]) < 1e-4));
  const outer = offset2(head, w), mid = (head.length - 1) >> 1, gap = o.gap ?? 0.05;
  for (let i = 0; i < head.length - 1; i++) {
    const key = i === mid && o.key !== false;
    const q = [head[i], head[i + 1], outer[i + 1], outer[i]], mx = (q[0][0] + q[1][0] + q[2][0] + q[3][0]) / 4, my = (q[0][1] + q[1][1] + q[2][1] + q[3][1]) / 4;
    g.jit(o.jit ?? 0.22, o.base ?? 1);
    const k = key ? 1.25 : 1;
    g.prism(q.map((p) => [cx + lerp(p[0], mx, gap) + (key ? (p[0] - mx) * (k - 1) * 0.3 : 0), y0 + lerp(p[1], my, gap) + (key ? (p[1] - my) * 0.3 : 0)]), z - 0.01, z + depth + (key ? 0.05 : 0) + ((i * 7) % 3) * 0.008, { back: false, bevel: o.bevel ?? 0.015 });
  }
  g.c(1);
}
/** Alternating quoin blocks up both jambs. */
export function quoins(g, cx, hw, y0, y1, z, depth = 0.08, w = 0.3, course = 0.4) {
  const n = Math.max(1, Math.round((y1 - y0) / course)), h = (y1 - y0) / n;
  for (const s of [-1, 1]) for (let i = 0; i < n; i++) { const ww = i % 2 ? w * 0.75 : w * 1.2; g.jit(0.2); g.bmm(cx + (s > 0 ? hw : -hw - ww), y0 + i * h + 0.004, z - 0.01, cx + (s > 0 ? hw + ww : -hw), y0 + (i + 1) * h - 0.004, z + depth, 0.02, { skip: 'y' }); }
  g.c(1);
}
export function blobPoly(r, rnd, n = 14, sx = 1, sz = 1, amp = 0.3) {
  const p1 = rnd() * 6, p2 = rnd() * 6, p3 = rnd() * 6, out = [];
  for (let i = 0; i < n; i++) { const a = (i / n) * TAU, k = 1 + amp * (0.55 * Math.sin(a * 2 + p1) + 0.3 * Math.sin(a * 3 + p2) + 0.2 * Math.sin(a * 5 + p3)); out.push([Math.cos(a) * r * k * sx, Math.sin(a) * r * k * sz]); }
  return out;
}
/** Soft-edged irregular patch on a horizontal surface (flour, spills). */
export function patch(g, x, y, z, r, rnd, c0 = [1, 1, 1], c1 = [0.5, 0.45, 0.4], sx = 1, sz = 1) {
  if (g.dry) return;
  const poly = blobPoly(r, rnd, 12, sx, sz, 0.4), n = poly.length, b = g.vcount;
  g.c(c0); g.vertex(x, y, z, 0, 1, 0, x, z);
  for (const [k, c] of [[0.6, c0], [1, c1]]) { g.c(c); for (const p of poly) g.vertex(x + p[0] * k, y, z + p[1] * k, 0, 1, 0, x + p[0] * k, z + p[1] * k); }
  for (let i = 0; i < n; i++) { const a = b + 1 + i, d = b + 1 + ((i + 1) % n); g.tri(b, d, a); g.tri(a, d, d + n); g.tri(a, d + n, a + n); }
  g.c(1);
}
/** Multiply vertex colours since `from`. */
export function shadeCol(g, from, fn) {
  if (g.dry) return;
  const f = g.f32, w = g.u32;
  for (let i = from; i < g.vcount; i++) {
    const o = i << 4, k = clamp(fn(f[o], f[o + 1], f[o + 2]), 0, 1), c = w[o + 10];
    w[o + 10] = (((c & 255) * k) | ((((c >> 8) & 255) * k) << 8) | ((((c >> 16) & 255) * k) << 16) | (c & 0xff000000)) >>> 0;
  }
}

// ------------------------------------------------------------------ layout helpers
export const uOf = (w, x, z) => (x - w.x) * w.tx + (z - w.z) * w.tz;
export function cut(iv, cuts) {
  let res = iv.map((q) => q.slice());
  for (const [a, b] of cuts) { const nx = []; for (const [p, q] of res) { if (b <= p || a >= q) { nx.push([p, q]); continue; } if (a > p) nx.push([p, a]); if (b < q) nx.push([b, q]); } res = nx; }
  return res;
}
export const ceilHere = (R, x, z) => { const p = R.P(x, 0, z); return R.ceilAt(p[0], p[2]) - R.fr.y; };
/** Near-duplicates folded together so that fewer instanced batches are drawn. */
export const ALIAS = { openpot: 'souppot', saucepan: 'pot', cauldron_e: 'cauldron', crock2: 'crock', flagon: 'crock', jar2: 'jar', bottle3: 'bottle', sack2: 'sack', grainsack: 'floursack', herbs2: 'herbs', crate_tomato: 'crate_apple', crate_orange: 'crate_apple', chops: 'sausages', eggs: 'sausages', gamepie: 'pies', greens: 'peas', trifle: 'pudding', treacle: 'pie', mould: 'pot', tray_tarts: 'tray_buns', chickens: 'turkey', pastries: 'tarts', sausages: 'ham', mash: 'potatoes', beef: 'turkey', chillies: 'sausagestr', gamebird: 'hangham', plates2: 'plates', roastpan: 'turkey', cask2: 'cask' };
/** Shorthand for placing a domestic prop. */
export const P = (R, name, x, y, z, yaw = 0, o) => R.prop('dom_' + (ALIAS[name] || name), x, y, z, yaw, o);
/** Build with reduced tessellation. */
export function cheap(g, k, fn) { const d = g.det; g.det = k; try { fn(g); } finally { g.det = d; } }

// ------------------------------------------------------------------ runtime glue
export function cue(R, x, y, z) {
  const p = R.W3(x, y, z), W = R.W;
  const emit = (o) => { try { W.ctx?.particles?.emit({ position: p, ...o }); } catch { /* optional */ } };
  return {
    p, emit,
    sound(name, volume = 0.6) { try { W.ctx?.events.emit('audio:play', { name, position: p, volume }); } catch { /* optional */ } },
    burst(kind, color, scale = 1, dy = 0) {
      const ctx = W.ctx; if (!ctx) return; const q = [p[0], p[1] + dy, p[2]];
      try {
        if (ctx.services.get('magic')) ctx.events.emit('fx:burst', { kind, position: q, color, scale });
        else emit({ position: q, count: 36, speed: 1.0 * scale, velocity: [0, 0.8, 0], life: 1.6, size: 0.04, sizeEnd: 0.01, color: color || [1, 0.8, 0.5], intensity: 2.5, gravity: -0.3, drag: 1.5, shape: 'spark', radius: 0.25 * scale });
      } catch { /* optional */ }
    },
    puff(color = [0.8, 0.75, 0.7], n = 12, s = 1) { emit({ count: n, speed: 0.5 * s, velocity: [0, 0.8 * s, 0], life: 2.4, size: 0.2 * s, sizeEnd: 0.9 * s, color, alpha: 0.3, alphaEnd: 0, intensity: 0.4, additive: 0.3, gravity: -0.2, drag: 1.2, shape: 'smoke', radius: 0.2 * s, turbulence: 0.4 }); },
    say(zh, en, secs = 4.5) { try { const ctx = W.ctx; if (ctx && !ctx.isCapture) ctx.services.get('gameplay')?.subtitle?.([zh, en], secs); } catch { /* optional */ } },
  };
}
export function spriteI(W, s, i) { if (!s || Math.abs(s.i - i) < 0.01) return; s.i = i; W.R?.writeSprite(s); }
export const ease = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
/** Elliptical additive glow on the local XY plane, clipped below y0. */
export function fireWash(R, x, y, z, rx, ry, a = 0.3, y0 = -1e9, col = FIRE) {
  if (R.dry) return;
  const f = R.fx, b = Math.max(y - ry, y0), v0 = (b - (y - ry)) / (2 * ry);
  f.k('glow', col[0], col[1], col[2], a); f.extra(1, 0.8, 0, 0);
  f._q([[x - rx, b, z], [x + rx, b, z], [x + rx, y + ry, z], [x - rx, y + ry, z]], [0, 0, 1], [[0, v0], [1, v0], [1, 1], [0, 1]]);
}
/** Steam column tuned for these rooms. */
export function steam(R, x, y, z, w = 0.3, h = 1.4, k = 1, slot = 0) {
  if (LIVE.fx) { vapour(R.g, x, y - 0.08, z, w * 1.5, h * 1.2, Math.min(1, 0.62 * k), { slot }); return null; }
  return R.sprite('wisp', x, y - 0.05, z, w * 1.5, h * 1.15, { color: [1, 0.72, 0.48], i: 0.1 * k, a: 0.8, always: true });
}
/** Next controllable fire slot of this room. */
export const fireSlot = (R) => { R._dmFire = (R._dmFire || 0) + 1; return R._dmFire < 16 ? R._dmFire : 0; };
