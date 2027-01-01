// Pose parameter vector. Everything an animation controls lives in one flat, blendable array.
// Positions are in canonical model units (1.72 m body), +Z forward, +X = character left.

let n = 0;
const def = (k = 1) => { const i = n; n += k; return i; };
export const P = {};
P.root = def(3);      // pelvis position
P.rootR = def(3);     // pelvis pitch, yaw, roll
P.spine = def(3);
P.chest = def(3);
P.head = def(3);      // head rotation relative to chest (split over neck+head)
P.shrug = def(2);     // L, R shoulder raise
P.reach = def(2);     // L, R shoulder forward
// arms: per side block
export const ARM_STRIDE = 16;
P.arm = def(ARM_STRIDE * 2);
export const A_POS = 0;    // 3 wrist target
export const A_POLE = 3;   // 3 elbow hint direction
export const A_SPACE = 6;  // 0 = chest space (bind coords), 1 = model space
export const A_FING = 7;   // 3 desired finger direction
export const A_PALM = 10;  // 3 desired palm normal
export const A_ORIENT = 13;// weight of explicit hand orientation
export const A_GRIP = 14;  // 0 open .. 1 fist
export const A_TWIST = 15; // forearm twist when not explicitly oriented
export const LEG_STRIDE = 10;
P.leg = def(LEG_STRIDE * 2);
export const L_POS = 0;    // 3 ankle target (model space)
export const L_POLE = 3;   // 3 knee hint
export const L_PITCH = 6;  // + toes down
export const L_YAW = 7;    // + toes outward
export const L_TOE = 8;    // toe bend
export const L_ROLL = 9;
// cloth modes
P.sit = def(); P.fly = def(); P.lie = def(); P.spread = def();
P.seatY = def();      // seat surface height in model units (for drape clamping)
P.ground = def();     // 1 = clamp cloth to ground
// face
P.eyes = def(); P.mouth = def(); P.look = def(); // look = how much look-at applies
P.breath = def();
// props: two slots, each pos3 + fwd3 + up3 + attach
export const PROP_STRIDE = 12;
P.prop = def(PROP_STRIDE * 2);
export const R_POS = 0, R_FWD = 3, R_UP = 6, R_ATTACH = 9, R_SPACE = 10, R_SCALE = 11;
// attach: 0 free, 1 left hand, 2 right hand (weights blend poorly, so attach is resolved before blending)
P.page = def();       // page turn 0..1
P.glow = def();
P.floor = def();      // sitting on the floor
P.cross = def();      // legs stretched out on the floor
P.twist = def();      // roll of the whole body about its own spine axis (side lying)
P.curl = def();       // curled up on a deep seat: cloth wraps the drawn-up legs
P.footF = def();      // feet follow the shins
export const POSE_N = n;

export const arm = (k) => P.arm + k * ARM_STRIDE;
export const leg = (k) => P.leg + k * LEG_STRIDE;
export const prop = (k) => P.prop + k * PROP_STRIDE;

export function set3(p, i, x, y, z) { p[i] = x; p[i + 1] = y; p[i + 2] = z; }
export function add3(p, i, x, y, z) { p[i] += x; p[i + 1] += y; p[i + 2] += z; }
