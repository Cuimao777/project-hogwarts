// Relief styles per block layout. Lengths in world metres.
import { LAYOUTS, getLayout } from '../mat/layout.js';

const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);

// h: [min,max] typical face protrusion of a block
// tilt: max face slope   cap: hard limit   para: 0 = follow baked height, 1 = parametric chiselled profile
// steep: squarer shoulders than the baked dome   nk: strength of baked normals
const STONE = {
  ashlar:    { h: [0.012, 0.026], tilt: 0.014, cap: 0.032, para: 0.85, odd: 0.006, nk: 1.0 },
  norman:    { h: [0.014, 0.032], tilt: 0.03, cap: 0.042, para: 0.4, odd: 0.008, nk: 1.1, steep: 0.6 },
  snecked:   { h: [0.014, 0.038], tilt: 0.035, cap: 0.050, para: 0.3, odd: 0.010, nk: 1.1, steep: 0.7 },
  rubble:    { h: [0.012, 0.030], tilt: 0.05, cap: 0.040, para: 0.0, odd: 0.008, nk: 1.25, steep: 1.0 },
  cyclopean: { h: [0.024, 0.054], tilt: 0.05, cap: 0.070, para: 0.0, odd: 0.010, nk: 1.15, steep: 0.85 },
  flags:     { h: [0.005, 0.012], tilt: 0.006, cap: 0.016, para: 0.5, odd: 0.0, nk: 1.0 },
};

// lip: [min,max] exposed thickness of the lower edge
const SLATE = {
  slate:      { lip: [0.008, 0.022], tilt: 0.07, jit: 0.03, slip: 0.03, chip: 0.28, gap: 0.004, bev: 0.002, rough: 0.004 },
  stoneslate: { lip: [0.030, 0.044], tilt: 0.04, jit: 0.02, slip: 0.008, chip: 0.14, gap: 0.006, bev: 0.010, rough: 0.004 },
  fishscale:  { lip: [0.017, 0.023], tilt: 0.02, jit: 0.0, slip: 0.0, chip: 0.0, gap: 0.003, bev: 0.004, rough: 0.0008 },
};

export function layoutKind(name) {
  const D = LAYOUTS[name];
  if (!D) return null;
  if (D.kind === 'coursed' || D.kind === 'snecked') return 'stone';
  if (D.kind === 'slate') return 'slate';
  return null;
}

export function styleFor(name, scale = 1) {
  const D = LAYOUTS[name], kind = layoutKind(name);
  if (!kind) return null;
  const L = getLayout(name);
  if (!L.count) return null;
  let aw = 0, ah = 0;
  for (let i = 0; i < L.count; i++) { aw += L.blocks[i * 5 + 2] - L.blocks[i * 5]; ah += L.blocks[i * 5 + 3] - L.blocks[i * 5 + 1]; }
  aw = (aw / L.count) * scale; ah = (ah / L.count) * scale;
  const range = (D.depth || 0.02) * 2.5 + (D.bulge || 0) * 2; // metres represented by baked height 1.0
  if (kind === 'stone') {
    const r = D.rough ?? 0.5;
    const S = STONE[name] || { h: [0.012 + r * 0.02, 0.024 + r * 0.04], tilt: 0.012 + r * 0.035, cap: 0.03 + r * 0.045, para: clamp(1.1 - r * 1.2, 0, 0.85), odd: 0.008, nk: 1 };
    const k = clamp(Math.pow(scale, 0.25), 0.9, 1.1);
    const o = { kind, name, ...S, aw, ah, scale, range: range * scale };
    o.hMin = S.h[0] * k; o.hMax = S.h[1] * k; o.cap = Math.min(0.085, S.cap * k);
    o.joint = (D.joint || 0.01) * scale; o.bevel = (D.bevel || 0.03) * scale;
    o.band = o.joint * 0.5 + o.bevel * (S.para > 0.6 ? 1.1 : 1.5) + (D.round || 0) * scale * 0.3;
    o.rough01 = r;
    o.feather = o.joint * 0.5 + o.bevel * (1.6 - S.para) + (1 - S.para) * Math.min((D.wobble || 0) * 2, 0.09) * scale * 0.25;
    o.cutW = Math.max(o.bevel * 0.8, 0.012);
    o.fam = r >= 0.45 && !D.floor ? (aw * ah > 0.28 ? 'big' : 'rough') : 'fine';
    return o;
  }
  const heavy = D.heavy ? 1 : 0;
  const S = SLATE[name] || (heavy ? SLATE.stoneslate : D.scale ? SLATE.fishscale : SLATE.slate);
  const fish = D.scale ? 1 : 0, joint = (D.joint || 0.006) * scale;
  // ext: how far a slab runs on under the next course (fraction of exposure); maxLift bounds the lower edge
  const ext = fish ? 0.85 : 0.3, maxLift = fish ? 1 : 0.26;
  const zEnd = fish ? S.lip[0] * 0.45 : S.lip[1] * ext + 0.002;
  return { kind, name, ...S, aw, ah, scale, heavy, range: range * scale, fish, lipMin: S.lip[0], lipMax: S.lip[1], joint, ext, maxLift, zEnd,
    inset: joint * 1.3 + 0.006 + heavy * 0.014, cap: S.lip[1] + zEnd, fam: fish ? 'fish' : heavy ? 'stone' : 'slate' };
}
