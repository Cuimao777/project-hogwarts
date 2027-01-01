// Shared skeleton. Canonical body is 1.72 m tall, faces +Z; the character's left is +X.
import { norm, sub, len, mad, cross } from './util.js';

export const HEIGHT = 1.72;

const names = [];
const bind = [];
const parent = [];
function bone(name, par, p) { const i = names.length; names.push(name); bind.push(p); parent.push(par); return i; }

export const B = {};
B.pelvis = bone('pelvis', -1, [0, 0.95, 0]);
B.spine = bone('spine', B.pelvis, [0, 1.07, -0.005]);
B.chest = bone('chest', B.spine, [0, 1.22, -0.01]);
B.neck = bone('neck', B.chest, [0, 1.435, -0.018]);
B.head = bone('head', B.neck, [0, 1.535, -0.005]);

export const ARM_ANGLE = 0.42; // radians from vertical in bind pose
export const UPPER_LEN = 0.285, FORE_LEN = 0.25;
export const THIGH_LEN = 0.42, SHIN_LEN = 0.415;
export const SHOULDER = [0.172, 1.395, -0.015];
export const HIP = [0.092, 0.915, 0];
export const ANKLE_Y = 0.08;

// side 0 = left (+X), 1 = right (-X)
export const armDir = (s) => [s * Math.sin(ARM_ANGLE), -Math.cos(ARM_ANGLE), 0];
B.clav = []; B.upper = []; B.fore = []; B.hand = []; B.fing = []; B.fing2 = [];
B.thigh = []; B.shin = []; B.foot = []; B.toe = [];
for (let k = 0; k < 2; k++) {
  const s = k ? -1 : 1, d = armDir(s);
  const sh = [s * SHOULDER[0], SHOULDER[1], SHOULDER[2]];
  const el = mad(sh, d, UPPER_LEN), wr = mad(el, d, FORE_LEN);
  B.clav.push(bone('clav' + k, B.chest, [s * 0.03, 1.40, -0.01]));
  B.upper.push(bone('upper' + k, B.clav[k], sh));
  B.fore.push(bone('fore' + k, B.upper[k], el));
  B.hand.push(bone('hand' + k, B.fore[k], wr));
  const kn = mad(wr, d, 0.092);
  B.fing.push(bone('fing' + k, B.hand[k], kn));
  B.fing2.push(bone('fing2' + k, B.fing[k], mad(kn, d, 0.042)));
}
for (let k = 0; k < 2; k++) {
  const s = k ? -1 : 1;
  B.thigh.push(bone('thigh' + k, B.pelvis, [s * HIP[0], HIP[1], HIP[2]]));
  B.shin.push(bone('shin' + k, B.thigh[k], [s * HIP[0], HIP[1] - THIGH_LEN, HIP[2]]));
  B.foot.push(bone('foot' + k, B.shin[k], [s * HIP[0], ANKLE_Y, HIP[2]]));
  B.toe.push(bone('toe' + k, B.foot[k], [s * HIP[0], 0.025, 0.125]));
}

// Skirt / robe chains. Angle 0 = front, +PI/2 = character left.
export const SKIRT_N = 8;
export const SKIRT_TOP = 0.97, SKIRT_MID = 0.52, SKIRT_END = 0.10;
export const SKIRT_ANG = [];
B.skirtA = []; B.skirtB = [];
for (let i = 0; i < SKIRT_N; i++) {
  const a = (i / SKIRT_N) * Math.PI * 2; // 0 front, 2 left, 4 back, 6 right
  SKIRT_ANG.push(a > Math.PI + 1e-6 ? a - Math.PI * 2 : a);
  const x = Math.sin(a) * 0.11, z = Math.cos(a) * 0.06;
  B.skirtA.push(bone('skA' + i, B.pelvis, [x, SKIRT_TOP - 0.04, z]));
  B.skirtB.push(bone('skB' + i, B.skirtA[i], [x, SKIRT_MID, z]));
}

// secondary chains
B.scarfA = bone('scarfA', B.chest, [0.07, 1.40, 0.10]);
B.scarfB = bone('scarfB', B.scarfA, [0.08, 1.22, 0.15]);
B.hairA = bone('hairA', B.head, [0, 1.56, -0.09]);
B.hairB = bone('hairB', B.hairA, [0, 1.40, -0.13]);
B.sleeve = [];
for (let k = 0; k < 2; k++) {
  const s = k ? -1 : 1, d = armDir(s);
  B.sleeve.push(bone('sleeve' + k, B.fore[k], mad(bind[B.fore[k]], d, 0.12)));
}
B.beard = bone('beard', B.head, [0, 1.50, 0.07]);
B.propA = bone('propA', -1, [0, 0, 0]);
B.propB = bone('propB', -1, [0, 0, 0]);
B.propC = bone('propC', -1, [0, 0, 0]);
B.jaw = bone('jaw', B.head, [0, 1.565, 0.0]);

export const NBONES = names.length;
export const BIND = bind;
export const PARENT = parent;
export const BONE_NAMES = names;
export const BIND_F = new Float32Array(bind.flat());

// Palette slots
export const S = {
  skin: 0, hair: 1, outer: 2, lining: 3, trim: 4, top: 5, shirt: 6, accent: 7,
  bottom: 8, legs: 9, shoes: 10, scarfA: 11, scarfB: 12, hat: 13, metal: 14, hands: 15,
  extra: 16, extra2: 17, sleeveIn: 18, brow: 19,
  fixed: 20, // vertex-defined fixed colours start here (props etc.)
};
export const NSLOTS = 20;

// Surface kinds
export const K = {
  cloth: 0, skin: 1, face: 2, hair: 3, knit: 4, leather: 5, metal: 6, satin: 7,
  wood: 8, paper: 9, glow: 10, straw: 11, fur: 12, brocade: 13, plaid: 14, stripes: 15,
  tie: 16, shirt: 17, felt: 18, quilt: 19, crest: 20, page: 21, glass: 22, feather: 23,
};
