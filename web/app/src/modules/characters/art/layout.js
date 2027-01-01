// Shared CPU/GPU record layout (units of vec4u = 16 bytes).
import { NBONES } from './rig.js';

export const APP_SIZE = 16;
// 0: girth, belly, bust, skirtLen
// 1: face morphs (jaw, chin, nose, cheek)
// 2: faceIdx(u), flags(u), seed(f), flare(f)
// 3: trimEdge, trimHem, hatY, snow
// 4: pattern params: stripeFreq, age, hairGrey, dirt
// 5..14: palette, 2 entries per vec4: [rgb8(sqrt)|pattern8][rgb8(sqrt)|param8]
// 15: eye/misc
export const APP_PAL = 5;

export const POSE_HDR = 4;
// 0: sway xyz (model space), flutter amp
// 1: flutter phase, eyesClosed, glow, talk
// 2: flags(u) , indoors(f), flight wave, leg push
// 3: featured key light direction xyz, strength
export const POSE_SIZE = POSE_HDR + NBONES * 3;

// draw buckets per LOD: triangles per instance, triangles per block
export const BUCKETS = [
  { tris: 2048, block: 32 },
  { tris: 512, block: 16 },
  { tris: 192, block: 8 },
  { tris: 96, block: 8 },
];

// Fixed colours for props and details (slot >= 20). [r,g,b] linear-from-srgb hex
export const FIXED = [
  '#5a3a22', // 20 wood mid
  '#3a2416', // 21 wood dark
  '#8a6238', // 22 wood light
  '#a88a52', // 23 straw
  '#7a6034', // 24 straw dark
  '#d8ccb0', // 25 parchment
  '#e6dcc4', // 26 paper
  '#8a1c14', // 27 wax red
  '#2a2a2c', // 28 iron
  '#b08a48', // 29 brass
  '#ffb060', // 30 glow
  '#b8b4ac', // 31 pewter
  '#4a2e1c', // 32 leather brown
  '#1e1a18', // 33 leather black
  '#6a1a16', // 34 book red
  '#1e3a2a', // 35 book green
  '#1e2a48', // 36 book blue
  '#c8a050', // 37 gilt
  '#e8e4dc', // 38 feather white
  '#6a5a4a', // 39 feather brown
  '#3a0c10', // 40 wine
  '#c87a20', // 41 pumpkin juice
  '#101012', // 42 black
  '#d0c8b8', // 43 cream
  '#5a5048', // 44 sole
  '#7a1e1a', // 45 ink? ribbon
  '#c0c0c0', // 46 silver
  '#40342a', // 47 tortoiseshell
];
