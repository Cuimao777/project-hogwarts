// Contact-driven poses: the window reader, dining at table and broom flight.
// Everything here is authored in model space against the solved torso, so hands meet what they hold.
import { P, arm, leg, set3, A_POLE, A_SPACE, A_FING, A_PALM, A_ORIENT, A_GRIP, L_POLE, L_PITCH, L_YAW, L_TOE, L_ROLL } from './pose.js';
import { B, ANKLE_Y } from './rig.js';
import { hashf } from './util.js';
import { H, PR } from './anim.js';
import { fk, fkPoint, fkDir, fkJoint } from './solver.js';

const { nz, hold, pulse, bell, setProp, breathe, blink, posture } = H;
const { sin, cos, PI, abs, max, min, sqrt, floor, atan2 } = Math;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const sat = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
const mix = (a, b, t) => a + (b - a) * t;
const ss = (a, b, x) => { let t = (x - a) / (b - a); t = t < 0 ? 0 : t > 1 ? 1 : t; return t * t * (3 - 2 * t); };
const fr = (x) => x - floor(x);
const sgn = (k) => (k ? -1 : 1);

const V3 = () => [0, 0, 0];
const M = V3(), S0 = V3(), S1 = V3(), K0 = V3(), K1 = V3(), D = V3(), T1 = V3(), T2 = V3(), T3 = V3();

function nrm(o, x, y, z) { const l = sqrt(x * x + y * y + z * z) || 1; o[0] = x / l; o[1] = y / l; o[2] = z / l; return o; }
const F_ = V3(), N_ = V3();
/** Place hand k so that its grip point lands on (x,y,z). f = finger direction, n = palm normal (model space). */
function grip(p, k, x, y, z, fx, fy, fz, nx, ny, nz_, g, along = 0.075, off = 0.03) {
  nrm(F_, fx, fy, fz);
  const d = nx * F_[0] + ny * F_[1] + nz_ * F_[2];
  nrm(N_, nx - F_[0] * d, ny - F_[1] * d, nz_ - F_[2] * d);
  const a = arm(k);
  p[a] = x - F_[0] * along - N_[0] * off; p[a + 1] = y - F_[1] * along - N_[1] * off; p[a + 2] = z - F_[2] * along - N_[2] * off;
  p[a + A_SPACE] = 1; p[a + A_GRIP] = g; p[a + A_ORIENT] = 1;
  set3(p, a + A_FING, F_[0], F_[1], F_[2]); set3(p, a + A_PALM, N_[0], N_[1], N_[2]);
  return a;
}
function elbow(p, k, x, y, z) { set3(p, arm(k) + A_POLE, x, y, z); }
function foot(p, k, x, y, z, px, py, pz, pitch = 0, yaw = 0.1) {
  const a = leg(k); set3(p, a, x, y, z); set3(p, a + L_POLE, px, py, pz);
  p[a + L_PITCH] = pitch; p[a + L_YAW] = yaw; p[a + L_TOE] = 0; p[a + L_ROLL] = 0;
}
const mouth = (o) => fkPoint(B.head, 0, 1.537, 0.105, o);
const shoulder = (k, o) => fkPoint(B.chest, sgn(k) * 0.172, 1.395, -0.015, o);

/** Aim the head at a model-space point. */
function face(p, st, x, y, z, w = 1) {
  const lw = st.lookW; st.lookW = 0; fk(p, st); st.lookW = lw;
  fkPoint(B.head, 0, 1.60, 0.0, T1);
  fkDir(B.chest, 0, 0, 1, T2);
  const cyaw = atan2(T2[0], T2[2]), cpit = -Math.asin(clamp(T2[1], -1, 1));
  const dx = x - T1[0], dy = y - T1[1], dz = z - T1[2];
  let ry = atan2(dx, dz) - cyaw; ry = atan2(sin(ry), cos(ry));
  const rx = -atan2(dy, sqrt(dx * dx + dz * dz)) - cpit;
  p[P.head] = mix(p[P.head], clamp(rx, -0.7, 0.75), w); p[P.head + 1] = mix(p[P.head + 1], clamp(ry, -1.2, 1.2), w);
}

// book frame
const BX = V3(), BY = V3(), BZ = V3(), BO = V3();
let BS = 1;
function bookFrame(x, y, z, fx, fy, fz, ux, uy, uz, sc) {
  BO[0] = x; BO[1] = y; BO[2] = z; BS = sc;
  nrm(BZ, fx, fy, fz);
  const d = ux * BZ[0] + uy * BZ[1] + uz * BZ[2];
  nrm(BY, ux - BZ[0] * d, uy - BZ[1] * d, uz - BZ[2] * d);
  BX[0] = BY[1] * BZ[2] - BY[2] * BZ[1]; BX[1] = BY[2] * BZ[0] - BY[0] * BZ[2]; BX[2] = BY[0] * BZ[1] - BY[1] * BZ[0];
}
function bk(o, x, y, z) { for (let i = 0; i < 3; i++) o[i] = BO[i] + (BX[i] * x + BY[i] * y + BZ[i] * z) * BS; return o; }
function bdir(o, x, y, z) { for (let i = 0; i < 3; i++) o[i] = BX[i] * x + BY[i] * y + BZ[i] * z; return o; }

// ------------------------------------------------------------------ the reader in the window seat
export const READ_CYCLE = 14;
/** Seconds into the reading cycle at which a page is half turned (for previews). */
export const READ_TURN_MID = 9.6;

export function windowRead(p, st, t) {
  const h = st.seat, w = st.hero < 0 ? -1 : 1; // side of the window: +1 = her left
  const near = w > 0 ? 0 : 1, far = 1 - near;
  breathe(p, st, t * 0.85, 1.3); blink(p, st, t);
  p[P.sit] = 1; p[P.seatY] = h; p[P.floor] = 1; p[P.curl] = 1; p[P.footF] = 0.35; p[P.look] = 0.35;

  const cyc = st.heroT >= 0 ? st.heroT : t;
  const ci = floor(cyc / READ_CYCLE), u = cyc - ci * READ_CYCLE;
  // a page turns once a cycle; every third cycle she looks up at the weather instead
  const gazing = ((ci % 3) + 3) % 3 === 2;
  const reach = gazing ? 0 : pulse(u, 7.6, 8.5, 10.6, 11.6);
  const turn = gazing ? 0 : ss(8.5, 10.7, u);
  const gaze = gazing ? pulse(u, 6.5, 8.2, 11.0, 12.8) : 0;
  const settle = nz(t * 0.12, st.seed + 3);

  // reclined into the cushions, leaning a little away from the glass and opening the chest toward it
  set3(p, P.root, 0, h + 0.125, -0.10);
  set3(p, P.rootR, -0.30 + settle * 0.015, w * 0.06, w * 0.04);
  set3(p, P.spine, 0.15 - gaze * 0.03, w * 0.14, w * 0.04);
  set3(p, P.chest, 0.10 - gaze * 0.04, w * (0.20 + gaze * 0.08), -w * 0.04);
  set3(p, P.head, 0.25, 0, 0);
  p[P.shrug] = p[P.shrug + 1] = -0.03;

  // knees drawn up together and tipped gently away from the window
  const tip = -w * 0.07;
  foot(p, near, w * 0.05 + tip * 0.3, h + ANKLE_Y + 0.005, 0.45, tip * 2.0 + w * 0.02, 1, 0.3, 0.1, 0.05);
  foot(p, far, -w * 0.065 + tip * 0.3, h + ANKLE_Y + 0.01, 0.50, tip * 2.3 - w * 0.08, 1, 0.3, 0.2, 0.1);
  fk(p, st);
  fkJoint(B.shin[0], K0); fkJoint(B.shin[1], K1);
  fkJoint(B.thigh[0], S0); fkJoint(B.thigh[1], S1);
  const kx = (K0[0] + K1[0]) / 2, ky = (K0[1] + K1[1]) / 2, kz = (K0[2] + K1[2]) / 2;
  const hx = (S0[0] + S1[0]) / 2, hy = (S0[1] + S1[1]) / 2, hz = (S0[2] + S1[2]) / 2;

  // the book rests against her thighs, opened toward her face and canted so the page shows from outside
  nrm(D, kx - hx, ky - hy, kz - hz);
  const lift = max(st.girth, 0) * 0.03;
  const bx = mix(hx, kx, 0.6) * 0.5 + w * 0.04, by = ky + 0.05 + lift - gaze * 0.03, bz = kz - 0.10 + lift;
  // spine runs up and away; the pages face her and lean open toward the window
  bookFrame(bx, by, bz, -w * 0.05, 0.55 - gaze * 0.2, 0.83, w * 0.65, 0.9, -0.55, 1.15);
  setProp(p, st, 0, PR.bookOpen, 0, BO[0], BO[1], BO[2], BZ[0], BZ[1], BZ[2], BY[0], BY[1], BY[2], 0, BS);
  p[P.page] = 0.30 + turn * (PI - 0.62);

  // eyes travel down the page; the head stays lifted enough to be seen
  const line = fr(u / 2.6), scan = (0.5 - line) * 0.10 * (1 - ss(0.85, 1, line)) + (u < 4 ? 0.05 : -0.05);
  // absolute aim in model space, cheated toward the window
  const yaw = mix(w * 0.46 + mix(scan, mix(-0.06, 0.05, turn), reach) * 1.2, w * 0.95, gaze);
  const pitch = mix(0.30 + fr(u / 8) * 0.05, -0.08, gaze);
  fkPoint(B.head, 0, 1.60, 0.0, T3);
  face(p, st, T3[0] + sin(yaw) * cos(pitch), T3[1] - sin(pitch), T3[2] + cos(yaw) * cos(pitch), 1);
  p[P.head + 2] = -w * 0.10 + settle * 0.04 + gaze * w * 0.06;
  p[P.eyes] = max(p[P.eyes], 0.22 * (1 - gaze));

  // each hand closes round the outer edge of a cover, thumb over the page
  const coverY = 0.14 * 0.31 + 0.012;
  bk(T1, 0.138, coverY, -0.04);
  bdir(T2, -0.35, 0.1, 1); bdir(T3, -1, 0.45, -0.2);
  grip(p, 0, T1[0], T1[1], T1[2], T2[0], T2[1], T2[2], T3[0], T3[1], T3[2], 0.62, 0.085, 0.022);
  elbow(p, 0, 0.6, -1, -0.4);
  // the right hand now and then carries a page across
  const ang = 0.30 + turn * (PI - 0.62), rr = 0.115;
  const px = -cos(ang) * rr, py = 0.03 + sin(ang) * rr + 0.03;
  bk(T1, mix(-0.138, px, reach), mix(coverY, py, reach), mix(-0.04, -0.03, reach));
  bdir(T2, mix(0.35, 0.55, reach), mix(0.1, -0.35, reach), 1);
  bdir(T3, mix(1, 0.5, reach), mix(0.45, -0.9, reach), -0.2);
  grip(p, 1, T1[0], T1[1], T1[2], T2[0], T2[1], T2[2], T3[0], T3[1], T3[2], mix(0.62, 0.4, reach), 0.085, 0.022);
  elbow(p, 1, -0.6, -1, -0.4);
}

// ------------------------------------------------------------------ at table
/** Per-person way of sitting at a long table. Applied over the seated base. */
export function tablePosture(p, st, t, amt = 1) {
  const r = hashf(st.seed * 7 + 3), r2 = hashf(st.seed * 13 + 5), r3 = hashf(st.seed * 17 + 9);
  const style = floor(r * 6);
  const drift = nz(t * 0.08, st.seed + 40);
  const sd = r2 < 0.5 ? -1 : 1;
  let lean = 0, roll = 0, yaw = (r3 - 0.5) * 0.3, dz = 0, dx = (r2 - 0.5) * 0.05;
  switch (style) {
    case 0: lean = 0.16; dz = 0.03; break;                    // hunched over the plate
    case 1: lean = -0.05; dz = -0.01; break;                  // sitting up straight
    case 2: lean = 0.06; roll = sd * 0.11; yaw = -sd * 0.22; break; // on one elbow
    case 3: lean = 0.02; yaw = sd * 0.32; dx = sd * 0.04; break;    // turned to a neighbour
    case 4: lean = 0.10; roll = -sd * 0.06; dz = 0.02; break;
    default: lean = 0.0; roll = sd * 0.04;
  }
  if (st.age > 30) amt *= 0.5;
  if (st.lookW > 0.2) yaw = mix(yaw, clamp(st.lookYaw, -1.2, 1.2) * 0.28, st.lookW);
  lean = (lean + drift * 0.04) * amt; roll *= amt; yaw *= amt;
  p[P.root] += dx * amt; p[P.root + 2] += dz * amt;
  p[P.rootR] += lean * 0.4; p[P.rootR + 1] += yaw * 0.4;
  p[P.spine] += lean * 0.4; p[P.spine + 1] += yaw * 0.3; p[P.spine + 2] += roll * 0.6;
  p[P.chest] += lean * 0.3; p[P.chest + 1] += yaw * 0.3; p[P.chest + 2] += roll * 0.5;
  p[P.head] -= lean * 0.7; p[P.head + 2] -= roll * 0.6;
  // feet: tucked under, stretched out, or one of each
  const f = hashf(st.seed * 5 + 1);
  for (let k = 0; k < 2; k++) {
    const a = leg(k);
    if (p[a + 1] > ANKLE_Y + 0.02) continue;
    if (f < 0.3) { p[a + 2] -= 0.13; p[a + 1] += 0.03; p[a + L_PITCH] = 0.45; p[a + L_TOE] = 0.45; }
    else if (f < 0.5) { p[a + 2] += 0.12; p[a + L_PITCH] = -0.2; }
    else if (f < 0.75 && k === (r2 < 0.5 ? 0 : 1)) { p[a + 2] -= 0.12; p[a + 1] += 0.03; p[a + L_PITCH] = 0.4; p[a + L_TOE] = 0.4; }
  }
  return style;
}

function restOnTable(p, st, k, x, z, lift = 0) {
  const s = sgn(k);
  grip(p, k, x, st.table + 0.012 + lift, z, -s * 0.45, -0.12, 1, -s * 0.25, -1, 0, 0.3);
  elbow(p, k, s * 0.7, -0.6, -0.4);
}
/** Forearm laid along the table edge. */
function forearmOnTable(p, st, k, z) {
  const s = sgn(k);
  grip(p, k, s * 0.06, st.table + 0.02, z, -s, -0.05, 0.35, -s * 0.1, -1, -0.2, 0.4);
  elbow(p, k, s, -0.4, -0.2);
}

/** Idle and listening arms at a dining table. */
export function tableIdle(p, st, t, style) {
  const e = 0.32 + st.tz, r = hashf(st.seed * 3 + 77), v = floor(r * 5);
  const j = (st.v1 - 0.5) * 0.06;
  // come forward over the arms when they rest on the table
  const come = 0.08 + max(0, st.tz) * 1.2;
  p[P.spine] += come * 0.6; p[P.chest] += come * 0.4; p[P.head] -= come * 0.6;
  if (v === 0 || style === 0) { forearmOnTable(p, st, 0, e + 0.07 + j); forearmOnTable(p, st, 1, e + 0.11 + j); }
  else if (v === 1) { // chin on hand
    const k = st.v2 < 0.5 ? 0 : 1, s = sgn(k);
    p[P.spine] += 0.12; p[P.chest] += 0.06; p[P.head + 2] -= s * 0.12;
    fk(p, st); fkPoint(B.head, s * 0.03, 1.50, 0.07, M);
    grip(p, k, M[0], M[1] - 0.01, M[2] + 0.01, -s * 0.2, 1, -0.2, -s * 0.5, 0.3, -1, 0.75);
    elbow(p, k, s * 0.3, -1, 0.5);
    forearmOnTable(p, st, 1 - k, e + 0.09);
  } else if (v === 2) { // hands clasped on the edge
    for (let k = 0; k < 2; k++) { const s = sgn(k); grip(p, k, s * 0.03, st.table + 0.035, e + 0.08, -s * 0.8, 0.1, 0.6, -s, -0.3, -0.3, 0.55); elbow(p, k, s, -0.5, -0.3); }
  } else if (v === 3) { // one hand in the lap
    const k = st.v4 < 0.5 ? 0 : 1, s = sgn(k);
    restOnTable(p, st, 1 - k, -s * 0.2, e + 0.12 + j);
    grip(p, k, s * 0.12, p[P.root + 1] + 0.10, p[P.root + 2] + 0.26, -s * 0.4, -0.2, 1, 0, -1, 0, 0.3);
    elbow(p, k, s * 0.5, -0.3, -1);
  } else { restOnTable(p, st, 0, 0.21, e + 0.11 + j); restOnTable(p, st, 1, -0.19, e + 0.15 - j); }
}

export function dine(p, st, t, style) {
  const ty = st.table, e = 0.32 + st.tz;
  // where the plate and the resting goblet are
  const pz = st.plateZ > 0 ? st.plateZ : e + 0.19, px = st.plateZ > 0 ? st.plateX : 0;
  const per = 3.8 + st.v1 * 2.6, x = t / per + st.ph, i = floor(x), u = x - i;
  const r = hashf(i * 3 + st.seed), r2 = hashf(i * 7 + st.seed);
  const byHand = hashf(st.seed + 91) < 0.3;
  const drinkP = st.prop === PR.goblet ? 0.7 : 0.24;
  const mode = r < drinkP ? 1 : r2 < 0.16 ? 2 : r2 < 0.26 ? 3 : 0; // 0 eat, 1 drink, 2 chat, 3 help yourself
  const lift = mode === 0 ? pulse(u, 0.28, 0.46, 0.54, 0.74) : mode === 1 ? pulse(u, 0.2, 0.42, 0.66, 0.88) : 0;
  const chat = mode === 2 ? bell(u) : 0, serve = mode === 3 ? pulse(u, 0.1, 0.4, 0.55, 0.9) : 0;

  // how far forward the body must come for the hand to reach the plate
  const need = clamp((pz - 0.40) * 1.3, 0, 0.32);
  const over = need * (mode === 0 ? 1 - lift * 0.5 : 0.55) + serve * 0.28;
  p[P.spine] += 0.06 + over * 0.6; p[P.chest] += 0.05 + over * 0.5;
  p[P.root + 2] += need * 0.15;
  p[P.head] += mix(0.30, mode === 1 ? -0.28 : 0.06, lift) - chat * 0.3 - over * 0.4;
  if (chat > 0) {
    p[P.head + 1] += (st.v2 < 0.5 ? -0.65 : 0.65) * chat; p[P.chest + 1] += (st.v2 < 0.5 ? -0.12 : 0.12) * chat;
    p[P.mouth] = abs(sin(t * 11 + st.ph)) * 0.5 * chat;
  }
  p[P.look] = 0.6 * (1 - lift);
  p[P.reach + 1] = 0.08 + over * 0.5;
  fk(p, st); mouth(M); fkDir(B.head, 0, 0, 1, D); nrm(D, D[0], 0, D[2]);
  const bite = mode === 0 ? pulse(u, 0.40, 0.46, 0.5, 0.56) * 0.7 + (u > 0.56 ? abs(sin(t * 9)) * 0.12 : 0) : 0;
  p[P.mouth] = max(p[P.mouth], bite);

  // off hand
  const off = hashf(st.seed + 55);
  if (mode === 3) {
    grip(p, 0, mix(px + 0.2, px + 0.08, serve), ty + mix(0.012, 0.10, serve) + bell(serve) * 0.05, mix(e + 0.14, min(pz + 0.30, 0.78), serve), -0.2, -0.5, 1, -0.3, -1, -0.2, mix(0.3, 0.6, serve));
    elbow(p, 0, 0.7, -0.6, -0.3); p[P.reach] = serve * 0.25;
  } else if (off < 0.35) forearmOnTable(p, st, 0, e + 0.07);
  else if (off < 0.55) { // knife hand beside the plate
    grip(p, 0, px + 0.17, ty + 0.03, min(pz - 0.10, e + 0.16), -0.5, -0.2, 1, -0.8, -0.6, 0, 0.7); elbow(p, 0, 0.7, -0.6, -0.4);
  } else if (off < 0.7 && style !== 0) {
    grip(p, 0, 0.12, p[P.root + 1] + 0.10, p[P.root + 2] + 0.26, -0.4, -0.2, 1, 0, -1, 0, 0.3); elbow(p, 0, 0.5, -0.3, -1);
  } else restOnTable(p, st, 0, px + 0.21, e + 0.13);

  const arc = bell(lift) * 0.03;
  if (mode === 1) {
    // goblet stands at the near right of the plate, fingers round its stem
    const gx = px - 0.20, gz = min(pz - 0.04, e + 0.17), gy = ty + 0.075;
    const tilt = ss(0.6, 1, lift) * 0.7;
    // rim meets the lips: goblet axis tilts back toward the face
    const ux = D[0] * -sin(tilt), uy = cos(tilt), uz = -D[2] * sin(tilt);
    const mx = M[0] + D[0] * 0.03 - ux * 0.12, my = M[1] - uy * 0.12 - 0.01, mz = M[2] + D[2] * 0.03 - uz * 0.12;
    grip(p, 1, mix(gx, mx, lift), mix(gy, my, lift) + arc, mix(gz, mz, lift), mix(0.55, 0.8, lift), 0.05, mix(1, 0.6, lift), 1, 0, mix(-0.55, -0.9, lift), 0.85);
    elbow(p, 1, -0.6, mix(-0.7, -1, lift), -0.2);
    setProp(p, st, 0, PR.goblet, 2, 0, 0, 0, D[0] * cos(tilt), sin(tilt), D[2] * cos(tilt), ux, uy, uz, 1);
    return;
  }
  const scoop = mode === 0 ? sin(u * 40) * 0.012 * (1 - lift) : 0;
  const fx0 = px - 0.01 + scoop, fz0 = pz - 0.02 + scoop;
  if (byHand) {
    // a roll or a drumstick taken in the fingers
    const hx = mix(fx0 - 0.03, M[0] + D[0] * 0.05 - 0.01, lift), hy = mix(ty + 0.045, M[1] - 0.02, lift) + arc, hz = mix(fz0 - 0.02, M[2] + D[2] * 0.05, lift);
    grip(p, 1, hx, hy, hz, mix(0.5, 0.6, lift), mix(-0.4, 0.5, lift), mix(1, -0.5, lift), mix(0.3, 0.6, lift), mix(-1, 0.3, lift), mix(0, -0.7, lift), 0.6);
    elbow(p, 1, -0.6, mix(-0.7, -1, lift), -0.3);
    setProp(p, st, 0, PR.morsel, 2, 0, 0.02, 0.005, 0, 1, 0, 0, 0, 1, 0, u > 0.55 && mode === 0 ? 0.75 : 1);
    return;
  }
  // fork: tines in the food, then at the lips
  nrm(T1, 0.55, -0.55, 0.65);
  nrm(T2, 0.45 - D[0] * 0.3, 0.35, -0.85);
  nrm(T3, mix(T1[0], T2[0], lift), mix(T1[1], T2[1], lift), mix(T1[2], T2[2], lift) + 0.001);
  const L = 0.10;
  const tx = mix(fx0, M[0] + D[0] * 0.01, lift), tyy = mix(ty + 0.025, M[1], lift) + arc, tz = mix(fz0, M[2] + D[2] * 0.01, lift);
  grip(p, 1, tx - T3[0] * L, tyy - T3[1] * L, tz - T3[2] * L, mix(0.5, 0.7, lift), mix(-0.35, 0.3, lift), mix(1, -0.3, lift), 0.5, -0.6, -0.5, 0.85);
  elbow(p, 1, -0.7, -1, -0.3);
  setProp(p, st, 0, PR.fork, 2, 0, 0, 0, T3[0], T3[1], T3[2], 0, 1, 0, 1);
}

// ------------------------------------------------------------------ broom flight. Origin = point on the handle under the pelvis.
const shaftY = (z) => 0.07 * Math.pow(ss(0.35, 0.95, z), 1.5);

export function fly(p, st, t) {
  const sp = st.flyK; // 0 hover .. 1 fast
  p[P.fly] = 1; p[P.ground] = 0; p[P.look] = 0.7;
  breathe(p, st, t); blink(p, st, t);
  const role = st.flyRole || 0; // 1 keeper
  const bob = sin(t * 1.6 + st.ph) * 0.01 * (1 - sp * 0.5);
  const crouch = role === 1 ? sp * 0.5 : sp;
  const lean = mix(0.42, 1.08, crouch) + (st.v1 - 0.5) * 0.12 - (st.ball || 0) * 0.12;
  const bank = st.bank; // + = banking right
  set3(p, P.root, 0, 0.105 + bob * 0.3, -0.06 - crouch * 0.04);
  set3(p, P.rootR, lean * 0.62, 0, 0);
  set3(p, P.spine, lean * 0.26, -bank * 0.1, bank * 0.10);
  set3(p, P.chest, lean * 0.14 - 0.06, -bank * 0.15, bank * 0.08);
  set3(p, P.head, -lean * 0.92 - 0.04, -bank * 0.45 + nz(t * 0.3, st.seed) * 0.35 * (1 - sp), -bank * 0.2);
  fk(p, st); shoulder(0, S0);
  const lead = st.v2 < 0.5 ? 0 : 1;
  for (let k = 0; k < 2; k++) {
    const s = sgn(k);
    // both fists on the grip, one ahead of the other
    const reachZ = sqrt(max(0.01, 0.50 * 0.50 - (S0[1] - 0.04) ** 2 - 0.02));
    const hz = clamp(S0[2] + min(mix(0.26, 0.20, crouch), reachZ - 0.06), 0.22, 0.56) + (k === lead ? 0.09 : 0);
    grip(p, k, 0, shaftY(hz), hz, -s * 0.8, -0.55, 0.25, -s * 0.5, -0.85, -0.1, 1.0);
    elbow(p, k, s * mix(0.7, 0.55, crouch), mix(-0.7, -0.9, crouch), -0.4);
    p[P.reach + k] = 0.12 + crouch * 0.1;
    // knees forward and tucked in beside the shaft, feet drawn back under the tail
    const fz = mix(-0.02, -0.24, crouch) + (k ? 0.03 : 0), fy = mix(-0.48, -0.24, crouch);
    foot(p, k, s * mix(0.14, 0.13, crouch), fy + bob, fz, s * mix(0.3, 0.22, crouch), mix(0.1, -0.25, crouch), 1, mix(0.35, 0.7, crouch), 0.05);
  }
  // carrying, catching or throwing the quaffle with the right arm
  const carry = st.ball || 0, thr = st.throwK || 0;
  if (carry > 0.001 || thr > 0.001) {
    const a = arm(1);
    fkPoint(B.chest, -0.33, 1.22, 0.24, T1);            // tucked against the ribs
    fkPoint(B.chest, -0.42, 1.50, 0.30, T2);            // arm out for the pass or catch
    const w = max(carry, thr);
    const gx = mix(T1[0], T2[0], thr), gy = mix(T1[1], T2[1], thr), gz = mix(T1[2], T2[2], thr);
    const ox = p[a], oy = p[a + 1], oz = p[a + 2];
    grip(p, 1, gx, gy, gz, 0.2, mix(0.1, 0.5, thr), 1, mix(1, 0.3, thr), mix(0.4, 0.8, thr), 0.2, 0.6);
    p[a] = mix(ox, p[a], w); p[a + 1] = mix(oy, p[a + 1], w); p[a + 2] = mix(oz, p[a + 2], w);
    p[a + A_GRIP] = mix(1, 0.55, w);
    elbow(p, 1, -0.8, -0.5, -0.6);
  } else if (role === 1) {
    // keeper: one hand ready off the shaft
    const r = 0.6 + 0.4 * sin(t * 0.8 + st.ph);
    fkPoint(B.chest, 0.36, 1.25, 0.30, T1);
    const a = arm(0), ox = p[a], oy = p[a + 1], oz = p[a + 2];
    grip(p, 0, T1[0], T1[1], T1[2], 0.3, 0.8, 0.5, 0, 0, 1, 0.25);
    p[a] = mix(ox, p[a], r); p[a + 1] = mix(oy, p[a + 1], r); p[a + 2] = mix(oz, p[a + 2], r); p[a + A_GRIP] = mix(1, 0.25, r);
    elbow(p, 0, 0.8, -0.8, -0.2);
  } else if (st.v3 > 0.92 && sp > 0.5 && st.energy > 0.7) {
    const r = pulse(fr(t / 11 + st.ph), 0.7, 0.75, 0.85, 0.9);
    if (r > 0) { const a = arm(1); p[a] = mix(p[a], -0.12, r); p[a + 1] = mix(p[a + 1], 0.36, r); p[a + 2] = mix(p[a + 2], 0.85, r); p[a + A_GRIP] = mix(1, 0.3, r); p[a + A_ORIENT] = 1 - r; }
  }
  setProp(p, st, 0, PR.broom, 0, 0, 0, 0, 0, 0, 1, 0, 1, 0);
}
void hold; void posture;
