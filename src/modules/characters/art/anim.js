// Procedural animation library. Each generator fills a pose vector.
import { P, POSE_N, arm, leg, prop, set3, add3, A_POS, A_POLE, A_SPACE, A_FING, A_PALM, A_ORIENT, A_GRIP, A_TWIST, L_POS, L_POLE, L_PITCH, L_YAW, L_TOE, L_ROLL, R_POS, R_FWD, R_UP, R_ATTACH, R_SPACE, R_SCALE, ARM_STRIDE, LEG_STRIDE, PROP_STRIDE } from './pose.js';
import { ANKLE_Y, HIP, THIGH_LEN, SHIN_LEN } from './rig.js';
import { hashf } from './util.js';

const { sin, cos, PI, abs, max, min, sqrt, floor, exp, atan2 } = Math;
const TAU = PI * 2;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const sat = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
const mix = (a, b, t) => a + (b - a) * t;
const ss = (a, b, x) => { let t = (x - a) / (b - a); t = t < 0 ? 0 : t > 1 ? 1 : t; return t * t * (3 - 2 * t); };
const fr = (x) => x - floor(x);
/** smooth 1D noise in -1..1 */
function nz(x, s) { const i = floor(x), f = x - i, u = f * f * (3 - 2 * f); const a = hashf(i * 7919 + s * 104729), b = hashf((i + 1) * 7919 + s * 104729); return (a + (b - a) * u) * 2 - 1; }
/** held random: stays at a value then eases to the next */
function hold(x, s, e = 0.3) { const i = floor(x), f = x - i; const a = hashf(i * 7919 + s * 104729), b = hashf((i + 1) * 7919 + s * 104729); return mix(a, b, ss(1 - e, 1, f)) * 2 - 1; }
const pulse = (x, a, b, c, d) => ss(a, b, x) * (1 - ss(c, d, x));
const bell = (x) => { const t = sat(x); return sin(t * PI); };

export const ANIM_IDS = {};
export const ANIM_LIST = ['idle', 'walk', 'run', 'sneak', 'sit', 'eat', 'talk', 'listen', 'read', 'write', 'cast', 'cheer', 'lookup', 'sleep', 'wake', 'fly', 'grumble', 'wait', 'teach', 'receive', 'shield', 'cower', 'watch', 'tend'];
ANIM_LIST.forEach((a, i) => (ANIM_IDS[a] = i));
const I = ANIM_IDS;

// prop kinds (visual)
export const PR = { none: 0, book: 1, bookOpen: 2, wand: 3, letter: 4, lantern: 5, broom: 6, goblet: 7, quill: 8, fork: 9, paper: 10, bookDesk: 11, ladle: 12, morsel: 13 };
export const PROP_IDS = { book: PR.book, wand: PR.wand, letter: PR.letter, lantern: PR.lantern, broom: PR.broom, goblet: PR.goblet, quill: PR.quill };

// ------------------------------------------------------------------ helpers
const side = (k) => (k ? -1 : 1);

/** arm target in chest space; x given outward-positive for either side */
function A(p, k, x, y, z, grip = 0.3) {
  const a = arm(k), s = side(k);
  p[a] = s * x; p[a + 1] = y; p[a + 2] = z; p[a + A_SPACE] = 0; p[a + A_GRIP] = grip;
  return a;
}
function Am(p, k, x, y, z, grip = 0.3) { // model space, x outward-positive
  const a = arm(k), s = side(k);
  p[a] = s * x; p[a + 1] = y; p[a + 2] = z; p[a + A_SPACE] = 1; p[a + A_GRIP] = grip;
  return a;
}
function pole(p, k, x, y, z) { const a = arm(k) + A_POLE; p[a] = side(k) * x; p[a + 1] = y; p[a + 2] = z; }
function orient(p, k, fx, fy, fz, nx, ny, nz, w = 1) {
  const a = arm(k), s = side(k);
  let l = sqrt(fx * fx + fy * fy + fz * fz) || 1; p[a + A_FING] = (s * fx) / l; p[a + A_FING + 1] = fy / l; p[a + A_FING + 2] = fz / l;
  l = sqrt(nx * nx + ny * ny + nz * nz) || 1; p[a + A_PALM] = (s * nx) / l; p[a + A_PALM + 1] = ny / l; p[a + A_PALM + 2] = nz / l;
  p[a + A_ORIENT] = w;
}
function mixA(p, k, x, y, z, w, grip) {
  const a = arm(k), s = side(k);
  p[a] += (s * x - p[a]) * w; p[a + 1] += (y - p[a + 1]) * w; p[a + 2] += (z - p[a + 2]) * w;
  if (grip !== undefined) p[a + A_GRIP] += (grip - p[a + A_GRIP]) * w;
}
function mixPole(p, k, x, y, z, w) { const a = arm(k) + A_POLE; p[a] += (side(k) * x - p[a]) * w; p[a + 1] += (y - p[a + 1]) * w; p[a + 2] += (z - p[a + 2]) * w; }

function Lg(p, k, x, y, z, yaw = 0.12, pitch = 0) {
  const a = leg(k), s = side(k);
  p[a] = s * x; p[a + 1] = y; p[a + 2] = z; p[a + L_YAW] = yaw; p[a + L_PITCH] = pitch;
  p[a + L_POLE] = s * (0.1 + yaw * 0.8); p[a + L_POLE + 1] = 0; p[a + L_POLE + 2] = 1;
  p[a + L_TOE] = 0; p[a + L_ROLL] = 0;
  return a;
}
function kpole(p, k, x, y, z) { const a = leg(k) + L_POLE; p[a] = side(k) * x; p[a + 1] = y; p[a + 2] = z; }

function setProp(p, st, slot, kind, attach, x, y, z, fx, fy, fz, ux, uy, uz, space = 0, scale = 1) {
  const r = prop(slot);
  if (slot === 0) st.propA = kind; else st.propB = kind;
  set3(p, r + R_POS, x, y, z); set3(p, r + R_FWD, fx, fy, fz); set3(p, r + R_UP, ux, uy, uz);
  p[r + R_ATTACH] = attach; p[r + R_SPACE] = space; p[r + R_SCALE] = scale;
}

function restArm(p, k, st, out = 0) {
  const v = st.v1;
  const clear = st.robed ? (st.fem ? 0.065 : 0.04) : 0; // hang outside the robe
  A(p, k, 0.212 + out + clear + (st.fem ? -0.012 : 0.005), 0.895 + v * 0.01, 0.05 + (k ? 0.01 : 0) , 0.26 + st.v2 * 0.12);
  pole(p, k, 0.25, 0, -1);
  p[arm(k) + A_ORIENT] = 0; p[arm(k) + A_TWIST] = 0.2;
  set3(p, arm(k) + A_FING, 0, -1, 0); set3(p, arm(k) + A_PALM, -side(k), 0, 0);
}

function base(p, st) {
  p.fill(0);
  set3(p, P.root, 0, 0.935, 0);
  for (let k = 0; k < 2; k++) { restArm(p, k, st); Lg(p, k, 0.105, ANKLE_Y, 0); }
  p[P.ground] = 1; p[P.look] = 1; p[P.glow] = 1;
  for (let k = 0; k < 2; k++) { const r = prop(k); p[r + R_FWD + 2] = 1; p[r + R_UP + 1] = 1; p[r + R_SCALE] = 1; }
  st.propA = 0; st.propB = 0;
}

/** posture bias from archetype / personality */
function posture(p, st, w = 1) {
  const s = st.stoop * w;
  p[P.spine] += s * 0.5 + st.lean * w; p[P.chest] += s * 0.6;
  p[P.head] -= s * 0.75;
  p[P.reach] += s * 0.3; p[P.reach + 1] += s * 0.3;
}

function breathe(p, st, t, k = 1) {
  const b = sin(t * st.breathRate + st.ph);
  p[P.breath] = b * k;
  p[P.chest] -= b * 0.006 * k;
}
function blink(p, st, t) {
  const per = 3.2 + st.v3 * 2.5, x = (t + st.ph * 3) / per, i = floor(x);
  const at = 0.2 + hashf(i + st.seed) * 0.6, d = (x - i - at) * per;
  p[P.eyes] = d > 0 && d < 0.16 ? sin((d / 0.16) * PI) : 0;
}

// ------------------------------------------------------------------ standing base
function stand(p, st, t, amt = 1) {
  // slow weight shift
  const w = hold(t / (5 + st.v1 * 4) + st.ph, st.seed, 0.25) * amt;
  const sh = clamp(w * 1.6, -1, 1);
  p[P.root] = sh * 0.035; p[P.root + 1] = 0.928 - abs(sh) * 0.008 - st.stoop * 0.05;
  p[P.root + 2] = 0;
  set3(p, P.rootR, 0.02, sh * 0.06 + (st.v2 - 0.5) * 0.1, sh * 0.045);
  set3(p, P.spine, 0.0, -sh * 0.03, -sh * 0.04);
  set3(p, P.chest, 0.01, -sh * 0.02, -sh * 0.025);
  set3(p, P.head, 0.03, 0, sh * 0.02);
  const stance = 0.10 + st.v3 * 0.03 + (st.fem ? -0.015 : 0.01);
  const fwd = (st.v4 - 0.5) * 0.16;
  for (let k = 0; k < 2; k++) {
    const s = side(k), free = max(0, -sh * s); // unloaded leg
    Lg(p, k, stance + free * 0.025, ANKLE_Y + free * 0.012, (k ? -fwd : fwd) * 0.5 + free * 0.05, 0.10 + st.v1 * 0.12 + free * 0.12, free * 0.12);
    p[leg(k) + L_TOE] = free * 0.12;
  }
  breathe(p, st, t); blink(p, st, t);
  posture(p, st);
}

function glance(p, st, t, amt = 1) {
  const g = hold(t / (2.5 + st.v2 * 3) + st.ph, st.seed + 11, 0.22);
  const g2 = hold(t / (3.1 + st.v3 * 2) + st.ph, st.seed + 12, 0.25);
  p[P.head + 1] += g * 0.38 * amt * (abs(g) > 0.25 ? 1 : 0.4);
  p[P.head] += g2 * 0.12 * amt;
  p[P.chest + 1] += g * 0.08 * amt;
}

// idle arm styles
function idleArms(p, st, t, style) {
  const n = nz(t * 0.4, st.seed + 3) * 0.01;
  switch (style) {
    case 1: // hands clasped in front
      for (let k = 0; k < 2; k++) { A(p, k, 0.06, 0.95 + k * 0.015 + n, 0.185 + k * 0.012, 0.55); pole(p, k, 0.6, -0.2, -0.6); orient(p, k, -0.8, -0.5, 0.2, -0.3, 0, -1, 0.8); }
      break;
    case 2: // hands behind back
      for (let k = 0; k < 2; k++) { A(p, k, 0.05, 0.99 + k * 0.02, -0.17 - k * 0.01, 0.5); pole(p, k, 0.8, 0, -0.5); orient(p, k, -1, -0.3, 0, 0, 0, 1, 0.7); }
      p[P.chest] -= 0.04; p[P.reach] -= 0.08; p[P.reach + 1] -= 0.08;
      break;
    case 3: // arms crossed
      crossArms(p, st, n);
      break;
    case 4: // one hand on hip
      handOnHip(p, st.v1 > 0.5 ? 0 : 1);
      break;
    case 5: // hands in pockets-ish / holding robe front
      for (let k = 0; k < 2; k++) { A(p, k, 0.19, 0.96, 0.15, 0.4); pole(p, k, 0.5, 0, -1); }
      break;
    default:
      for (let k = 0; k < 2; k++) { const a = arm(k); p[a + 2] += nz(t * 0.3, st.seed + k) * 0.02; p[a] += side(k) * n * 0.5; }
  }
}
function crossArms(p, st, n = 0) {
  A(p, 0, -0.07, 1.165 + n, 0.175, 0.55); pole(p, 0, 0.7, -1, 0.1); orient(p, 0, -1, 0.25, -0.45, 0, 0, -1, 0.9);
  A(p, 1, -0.08, 1.20 + n, 0.205, 0.55); pole(p, 1, 0.7, -1, 0.1); orient(p, 1, -1, 0.15, -0.6, 0, -0.2, -1, 0.9);
  p[P.reach] += 0.12; p[P.reach + 1] += 0.12;
}
function handOnHip(p, k) {
  A(p, k, 0.215, 1.075, -0.01, 0.3); pole(p, k, 1, 0.1, -0.45); orient(p, k, -0.25, -0.75, 0.6, -1, -0.1, -0.2, 0.9);
}

// ------------------------------------------------------------------ locomotion
/** Gait parameters for canonical speed v. Fills G. */
export const G = { stride: 1.4, duty: 0.6, run: 0, freq: 1 };
export function gait(v, mode, slope, st) {
  // v is in canonical units, so small students transition to a jog a little earlier
  let run = mode === I.run ? ss(1.5, 2.5, v) : ss(2.6, 3.3, v);
  if (mode === I.sneak) run = 0;
  const stairs = ss(0.2, 0.32, abs(slope));
  const vk = st ? st.cadence : 1;
  let fw = (0.56 + 0.31 * v + 0.12 * max(0, v - 1.6)) * vk;
  let fRun = (1.15 + 0.08 * v) * vk;
  let f = mix(fw, fRun, run);
  let duty = mix(clamp(0.66 - 0.10 * (v - 1.0), 0.50, 0.7), clamp(0.38 - 0.025 * (v - 3), 0.29, 0.40), run);
  // keep stance travel within what the legs can reach without crouching
  const dmax = mix(0.86, 1.0, run);
  if ((v / f) * duty > dmax) duty = max(mix(0.46, 0.26, run), (dmax * f) / v);
  if (mode === I.sneak) { f = 0.55 + 0.35 * v; duty = 0.68; }
  if (stairs > 0) {
    // one step per stair (~0.3 m tread) => stride ~0.6-0.64
    const fs = max(v / mix(0.62, 0.9, run * 0.7), 0.5);
    f = mix(f, max(fs, min(f, fs * 1.0)), stairs); duty = mix(duty, 0.62, stairs);
  }
  f = max(f, 0.45);
  G.freq = f; G.stride = max(v / f, 0.25); G.duty = duty; G.run = run * (1 - stairs * 0.6); G.stairs = stairs;
  return G;
}

const BALL = 0.13, HEEL = 0.055;
function locomote(p, st, t) {
  const v = st.gv, ph = st.phase, slope = st.slope;
  gait(v, st.gaitMode, slope, st);
  const run = G.run, duty = G.duty, stairs = G.stairs, sneak = st.gaitMode === I.sneak ? 1 : 0;
  const D = min(G.stride * duty, 1.25);
  const amp = sat(v / 1.2) * (0.75 + 0.5 * st.energy);
  const moving = ss(0.05, 0.5, v);
  // centre of stance travel: walk slightly forward-biased? run lands closer under body
  const zc = mix(-0.02, -0.11, run) - (slope > 0 ? 0.0 : -0.03) * stairs;
  const width = mix(st.fem ? 0.075 : 0.095, 0.06, run) + sneak * 0.03;
  const lift = mix(mix(0.07 + 0.03 * amp, (0.24 + 0.04 * min(v - 3, 3) * 0.5 + 0.05) * (st.robed ? 0.7 : 1), run) * (0.4 + 0.6 * moving), (slope > 0 ? 0.07 : 0.04) + abs(slope) * 0.04, stairs) + sneak * 0.04;
  let maxPel = 2;
  const sl = clamp(slope, -0.9, 0.9);

  for (let k = 0; k < 2; k++) {
    const q = fr(ph + k * 0.5);
    let z, y = 0, pitch = 0, toe = 0;
    const strike = mix(-0.28, -0.08, run) * moving * (1 - stairs) ;
    const off = mix(0.8 + 0.15 * sat(v - 1.5), 0.9, run) * moving * (1 - sneak * 0.5) * (1 - stairs * 0.45);
    if (q < duty) {
      const u = q / duty;
      z = zc + D * (0.5 - u);
      // roll: heel strike -> flat -> toe off
      pitch = strike * (1 - ss(0, 0.18, u)) + off * ss(mix(0.5, 0.35, run), 1, u) * (sneak ? 0.6 : 1);
      if (sneak) pitch = 0.25 * (1 - ss(0, 0.3, u)) + 0.4 * ss(0.6, 1, u);
      toe = max(pitch, 0);
    } else {
      const u = (q - duty) / (1 - duty);
      // swing path; for running the foot lags then reaches
      let e;
      if (run > 0.01) { const er = ss(st.robed ? 0.0 : 0.08, 0.92, u); const ew = u * u * (3 - 2 * u); e = mix(ew, er, run); e = e + run * 0.04 * bell((u - 0.6) / 0.4); }
      else e = mix(u, u * u * (3 - 2 * u), 0.75);
      // carry some backward velocity at both ends for continuity
      z = zc + D * (-0.5 + e);
      const lw = sin(PI * Math.pow(u, mix(0.8, 0.62, run)));
      y = lift * lw * lw * (run > 0.5 ? 1 : 0.6) + lift * lw * (run > 0.5 ? 0.25 : 0.5);

      pitch = mix(off, strike, ss(0.1, 0.85, u)) + run * 0.5 * bell(u / 0.6);
      if (sneak) pitch = mix(0.4, 0.25, u) + 0.3 * bell(u);
      toe = max(pitch, 0) * (1 - ss(0, 0.3, u));
    }
    // ground height under the foot
    let gy = z * sl;
    if (stairs > 0 && q >= duty) {
      // on stairs interpolate between discrete contacts
      const u = (q - duty) / (1 - duty);
      const g0 = (zc - D * 0.5) * sl, g1 = (zc + D * 0.5) * sl;
      // contacts in model space move down as the body advances; approximate with eased height
      gy = mix(gy, mix(g0, g1, sl > 0 ? ss(0, 0.7, u) : ss(0.05, 0.95, u)), stairs);
    }
    // ankle from contact pivot
    let az = z, ay = ANKLE_Y + y + gy;
    const cp = cos(pitch), spch = sin(pitch);
    if (pitch > 0) { // pivot at ball: ankle relative to ball = (0, ANKLE_Y, -BALL); rotate by +pitch about X
      const ry = ANKLE_Y - 0.02, rz = -BALL;
      ay = y + gy + 0.02 + ry * cp - rz * spch; az = z + BALL + ry * spch + rz * cp;
    } else if (pitch < 0) {
      const ry = ANKLE_Y, rz = HEEL;
      ay = y + gy + ry * cp - rz * spch; az = z - HEEL + ry * spch + rz * cp;
    }
    if (stairs < 0.5) pitch += -sl * 0.6 * (q < duty ? 1 : 0.3);
    const a = Lg(p, k, width, ay, az, 0.08 * (1 - run), pitch);
    p[a + L_TOE] = toe;
    kpole(p, k, 0.08 + sneak * 0.15, 0.1 * run, 1);
    // reach constraint
    const reach = (THIGH_LEN + SHIN_LEN) * 0.99;
    const dz = (az - 0.0) * 0.93, dx = width - HIP[0]; // hip rotation covers a little of the reach
    const hmax = ay + sqrt(max(reach * reach - dz * dz - dx * dx, 0.05)) + 0.035;
    const wgt = q < duty ? 1 : 1 - ss(0, 0.25, (q - duty) / (1 - duty)) * (1 - ss(0.8, 1, (q - duty) / (1 - duty)));
    maxPel = min(maxPel, mix(1.2, hmax, wgt));
  }

  // pelvis
  const c2 = cos(TAU * 2 * (ph - duty * 0.5)); // +1 at midstance
  const c1 = sin(TAU * (ph - duty * 0.5) + PI / 2); // +1 at left midstance
  const sw = cos(TAU * ph); // +1 when left foot strikes (left forward)
  let py = mix(0.922, 0.895, sat((v - 1.2) / 1.4));
  py = mix(py + 0.014 * c2 * amp, 0.885 - 0.03 * c2 + 0.01, run);
  py -= sneak * 0.15 + stairs * (0.01 + abs(sl) * 0.04) + st.stoop * 0.05;
  if (sl < 0) py -= -sl * 0.03;
  { // smooth minimum against the reach limit
    const lim = maxPel + 0.012, k = 0.03, h = sat(0.5 + (0.5 * (lim - py)) / k);
    py = mix(lim, py, h) - k * h * (1 - h);
  }
  const swayX = mix(0.022, 0.012, run) * (st.fem ? 1.25 : 1) * moving + sneak * 0.02;
  set3(p, P.root, c1 * swayX, py, -sneak * 0.05 + run * 0.02);
  const yawA = (0.11 + 0.05 * run) * amp * (st.fem ? 1.2 : 1);
  const rollA = (st.fem ? 0.07 : 0.045) * amp;
  const lean = 0.03 + 0.03 * sat(v - 1) + run * (0.14 + 0.02 * v) + sneak * 0.32 + max(sl, 0) * 0.25 * (0.4 + stairs) + min(sl, 0) * 0.08;
  set3(p, P.rootR, lean * 0.5, -sw * yawA, c1 * rollA);
  set3(p, P.spine, lean * 0.3, sw * yawA * 0.9, -c1 * rollA * 0.7);
  set3(p, P.chest, lean * 0.25 - run * 0.04, sw * yawA * (1.0 + run * 0.6), -c1 * rollA * 0.4);
  // head stabilisation
  set3(p, P.head, -lean * 0.85 + 0.02 + (sl < -0.2 ? 0.15 : 0), -sw * yawA * 0.9, c1 * rollA * 0.1);
  p[P.head + 1] += nz(t * 0.25, st.seed + 5) * 0.25 * (1 - run) * (st.looking ? 0 : 1);

  // arms
  const armA = (0.16 + 0.07 * sat((v - 1) / 1.5)) * amp * st.armSwing;
  for (let k = 0; k < 2; k++) {
    const s = k ? sw : -sw; // right arm forward when left foot forward
    const lagS = (k ? 1 : -1) * cos(TAU * ph - 0.35);
    // walk
    let x = 0.215 + (st.fem ? -0.01 : 0.01) + (st.robed ? (st.fem ? 0.045 : 0.028) : 0), y = 0.895 + 0.05 * max(lagS, 0) * amp + abs(lagS) * 0.02, z = 0.04 + lagS * armA - max(-lagS, 0) * 0.02;
    let grip = 0.3;
    // run: elbows ~90deg
    const rx = 0.19 - 0.07 * max(lagS, 0), ry = 1.06 + 0.10 * lagS + 0.02, rz = 0.10 + 0.24 * lagS;
    x = mix(x, rx, run); y = mix(y, ry, run); z = mix(z, rz, run); grip = mix(grip, 0.75, run);
    if (sneak) { x = 0.24; y = 1.02 + 0.02 * s; z = 0.24 + 0.06 * lagS; grip = 0.35; }
    A(p, k, x, y, z, grip);
    pole(p, k, mix(0.2, 0.25, run), mix(0, -0.3, run), -1);
    p[arm(k) + A_TWIST] = 0.2;
    p[P.reach + k] = lagS * 0.06 * amp;
  }
  if (sneak) for (let k = 0; k < 2; k++) orient(p, k, -0.2, -0.5, 1, 0, -1, -0.3, 0.6);
  breathe(p, st, t, 1 + run); blink(p, st, t);
  posture(p, st, 0.8);
  p[P.spread] = 0.0;
}

// ------------------------------------------------------------------ sitting base
function seated(p, st, t, upright = 0) {
  const h = st.seat; // seat height in model units
  const kind = st.seatKind;
  breathe(p, st, t); blink(p, st, t);
  p[P.sit] = 1; p[P.seatY] = h;
  if (kind === 5 || h < 0.15) { // floor
    p[P.floor] = 1;
    set3(p, P.root, 0, h + 0.12, -0.05);
    set3(p, P.rootR, -0.12, 0, 0);
    set3(p, P.spine, 0.16, 0, 0); set3(p, P.chest, 0.12, 0, 0); set3(p, P.head, -0.12, 0, 0);
    const pad = st.draped ? 0.03 : 0;
    if (st.v1 < 0.55 || st.robeLong || upright > 0.5) { // knees up, forearms resting on them
      const kx = st.fem ? 0.09 : 0.13;
      for (let k = 0; k < 2; k++) { Lg(p, k, kx, h + ANKLE_Y, 0.47 + k * 0.05 * st.v2, 0.12); kpole(p, k, st.fem ? 0.08 : 0.22, 1, 0.3); }
      p[P.spine] += 0.18; p[P.chest] += 0.06; p[P.head] -= 0.16;
      for (let k = 0; k < 2; k++) { Am(p, k, kx + 0.03, h + 0.455 + pad, 0.23 + k * 0.02 * st.v2, 0.3); pole(p, k, 0.45, -1, -0.4); orient(p, k, -0.5, -0.45, 0.8, -0.3, -0.8, -0.4, 0.6); }
    } else { // leaning back on one hand, legs stretched out
      const up = st.v4 < 0.5 ? 0 : 1, dn = 1 - up;
      set3(p, P.rootR, -0.34, 0, 0); set3(p, P.spine, 0.08, 0, 0); set3(p, P.chest, 0.12, 0, 0); set3(p, P.head, 0.12, 0, 0);
      if (st.fem && st.draped) { // knees together
        Lg(p, up, 0.08, h + ANKLE_Y, 0.60, 0.1, -0.3); kpole(p, up, 0.05, 1, 0.3);
        Lg(p, dn, 0.08, h + ANKLE_Y, 0.64, 0.1, -0.4); kpole(p, dn, 0.05, 1, 0.3);
        Am(p, up, 0.10, h + 0.25 + pad, 0.12, 0.3); pole(p, up, 0.5, -0.5, -1); orient(p, up, -0.4, -0.1, 1, 0, -1, 0, 0.7);
      } else {
        Lg(p, up, 0.13, h + ANKLE_Y, 0.50, 0.15); kpole(p, up, 0.2, 1, 0.3);
        Lg(p, dn, 0.13, h + 0.09, 0.72, 0.3, -0.9); kpole(p, dn, 0.2, 1, 0.2);
        Am(p, up, 0.17, h + 0.43 + pad, 0.25, 0.3); pole(p, up, 0.45, -1, -0.4); orient(p, up, -0.5, -0.45, 0.8, -0.3, -0.8, -0.4, 0.6);
      }
      Am(p, dn, 0.28, h + 0.05, -0.22, 0.05); pole(p, dn, 0.4, 0, -1); orient(p, dn, 0.5, -0.15, -1, 0, -1, 0.1, 1);
      p[P.cross] = 1;
    }
    posture(p, st, 0.6);
    return;
  }
  const sofa = kind === 3 ? 1 : 0, stool = kind === 2 ? 1 : 0, chair = kind === 1 ? 1 : 0;
  const py = h + 0.105;
  const relax = (1 - upright);
  const back = (sofa * 0.16 + chair * 0.07) * relax;
  set3(p, P.root, 0, py, -0.02 - sofa * 0.05 * relax);
  set3(p, P.rootR, -0.10 - back, (st.v2 - 0.5) * 0.08, 0);
  set3(p, P.spine, 0.08 + 0.04 * st.v3 - back * 0.2, 0, (st.v4 - 0.5) * 0.05);
  set3(p, P.chest, 0.07 + 0.05 * relax * st.v1, 0, 0);
  set3(p, P.head, -0.02 + back * 0.8, 0, 0);
  // legs
  const kneeOut = st.fem ? 0.10 : 0.15 + st.v3 * 0.05;
  const drop = py - 0.035 - ANKLE_Y; // vertical hip->ankle
  for (let k = 0; k < 2; k++) {
    let fz = 0.40 + (hashf(st.seed + k * 31) - 0.4) * 0.14 * (0.4 + relax);
    let fy = ANKLE_Y, pitch = 0;
    const kz = sqrt(max(THIGH_LEN * THIGH_LEN - 0.0, 0)) ;
    // if the seat is high, feet dangle or rest on a rung
    const shinReach = SHIN_LEN * 0.97;
    if (drop > shinReach + 0.02) {
      fy = ANKLE_Y + (drop - shinReach) - 0.03; fz = 0.36 + (k ? 0.03 : -0.02); pitch = 0.35;
      if (stool) { fy = max(fy, min(h - 0.42, 0.25)); fz = 0.30; pitch = 0.1; if (k === 1 && st.v1 > 0.5) { fy = max(ANKLE_Y, drop > 0.6 ? fy - 0.12 : ANKLE_Y); fz = 0.40; } }
    } else {
      // keep within reach
      const maxF = sqrt(max(0, 0.80 * 0.80 - drop * drop));
      fz = min(fz + max(0, 0.40 - drop) * 0.8, maxF);
      if (drop < 0.36) fz += 0.05;
    }
    void kz;
    let fx = kneeOut * (st.fem ? 0.95 : 1.15);
    if (st.fem && st.v4 > 0.6 && relax > 0.5 && !stool) { fx = 0.07; fz = 0.40 + k * 0.03; }
    Lg(p, k, fx, fy, fz, st.fem ? 0.08 : 0.2, pitch);
    kpole(p, k, st.fem ? 0.05 : 0.3, 0.6, 1);
  }
  // hands on lap
  for (let k = 0; k < 2; k++) lapHand(p, st, k);
  posture(p, st, 0.7);
}
function lapHand(p, st, k) {
  const y = p[P.root + 1] + 0.115 + max(st.girth, 0) * 0.02;
  if (st.seatKind === 5 || st.seat < 0.15) return;
  const together = st.v2 < 0.4;
  Am(p, k, together ? 0.07 : 0.13, y + (together ? 0.01 : 0), (together ? 0.20 : 0.24) + st.belly * 0.06, 0.28);
  pole(p, k, 0.5, -0.3, -1);
  orient(p, k, together ? -0.7 : -0.25, -0.25, 1, together ? -0.5 : -0.1, -1, 0, 0.85);
}
function tableY(st) { return st.table; }
function tableHand(p, st, k, x = 0.17, z = 0.36) {
  Am(p, k, x, tableY(st) + 0.03, z + st.belly * 0.05 + st.tz, 0.25);
  pole(p, k, 0.7, -0.6, -0.5);
  orient(p, k, -0.45, -0.05, 1, -0.2, -1, 0, 0.9);
}

// ------------------------------------------------------------------ carried props (applied over idle / locomotion)
function carry(p, st, t, kind, allowLeft = true) {
  const mv = st.moveW;
  switch (kind) {
    case PR.book: {
      if (st.v3 < 0.5 || st.fem && st.v3 < 0.75) {
        // hugged to chest with the left arm (or both)
        const both = st.fem && st.v1 < 0.6 && mv < 2;
        A(p, 0, both ? -0.02 : 0.0, 1.13, 0.215, 0.35); pole(p, 0, 0.5, -1, -0.3); orient(p, 0, -1, 0.35, 0.1, 0, 0, -1, 1);
        if (both) { A(p, 1, 0.0, 1.19, 0.225, 0.35); pole(p, 1, 0.5, -1, -0.3); orient(p, 1, -1, 0.1, 0.1, 0, 0, -1, 1); }
        // book: local X thickness, Y height, Z width
        setProp(p, st, 1, PR.book, 4, 0.03, 1.17, 0.165 + st.belly * 0.03 + max(st.girth, 0) * 0.03, 1, 0.25, 0, -0.25, 1, 0);
      } else {
        // under the arm at the side
        A(p, 0, 0.235, 0.99, 0.13, 0.5); pole(p, 0, 0.3, 0, -1); orient(p, 0, -0.1, -0.5, 1, -1, 0.2, 0, 1);
        setProp(p, st, 1, PR.book, 4, 0.215 + max(st.girth, 0) * 0.045 + st.belly * 0.03, 1.04, 0.07, 0, 0.25, 1, 0, 1, -0.25);
      }
      break;
    }
    case PR.wand:
      A(p, 1, 0.23, 1.0 + 0.02 * sin(st.phase * TAU) * mv, 0.17, 0.9); pole(p, 1, 0.3, -0.2, -1);
      orient(p, 1, -0.2, -0.8, 0.7, -1, 0.1, -0.2, 0.9);
      setProp(p, st, 0, PR.wand, 2, 0, 0.0, 0.0, 0.12, -0.12, 1, 0, 1, 0, 1);
      break;
    case PR.letter:
      A(p, 1, 0.17, 1.08, 0.25, 0.55); pole(p, 1, 0.4, -0.6, -1); orient(p, 1, -0.3, 0.3, 1, -1, 0.3, 0, 0.9);
      setProp(p, st, 0, PR.letter, 2, 0.0, 0.05, 0.0, 0, 1, 0, 0, 0, 1);
      break;
    case PR.lantern: {
      const sw = sin(st.phase * TAU) * 0.08 * mv + st.swayZ * 1.5;
      A(p, 1, 0.27, 1.13, 0.30, 0.9); pole(p, 1, 0.5, -1, -0.4); orient(p, 1, -0.6, 0, 1, 0, -1, 0, 0.9);
      setProp(p, st, 0, PR.lantern, 2, 0, 0, 0, 0, sw, 1, st.swayX * -1.5, 1, sw, 1);
      break;
    }
    case PR.broom:
      if (st.v2 < 0.5) { // over the shoulder
        A(p, 1, 0.17, 1.27, 0.22, 0.9); pole(p, 1, 0.3, -1, 0.3); orient(p, 1, -0.7, 0.6, 0.3, -0.6, -0.5, -0.4, 0.8);
        setProp(p, st, 0, PR.broom, 2, 0, 0, -0.70, 0.08, -0.62, 1, 0, 1, 0.62, 2);
      } else { // carried at the side, nose up
        A(p, 1, 0.28, 1.02, 0.20, 0.9); pole(p, 1, 0.5, -0.5, -1); orient(p, 1, -0.3, -0.5, 0.8, -1, 0.2, -0.2, 1);
        setProp(p, st, 0, PR.broom, 2, 0, 0, -0.25, -0.05, 0.62, 1, 0, 1, -0.62, 2);
      }
      break;
    case PR.goblet:
      A(p, 1, 0.17, 1.10, 0.25, 0.7); pole(p, 1, 0.4, -0.6, -1); orient(p, 1, -0.5, 0, 1, -1, 0, -0.5, 1);
      setProp(p, st, 0, PR.goblet, 2, 0, 0.0, 0.012, 0, 0, 1, 0, 1, 0, 1);
      break;
    case PR.quill:
      A(p, 1, 0.2, 1.05, 0.22, 0.7); pole(p, 1, 0.4, -0.6, -1);
      setProp(p, st, 0, PR.quill, 2, 0, 0.02, 0, -0.5, 1, 0.2, 1, 0.3, 0);
      break;
  }
  void allowLeft;
}
// wand held in the right fist, pointing out of the thumb side and forward along the fingers
function wandInHand(p, st, slot = 0) { setProp(p, st, slot, PR.wand, 2, 0, 0.0, 0.0, 0.75, 0.65, 0.1, 0, 0, 1); }

export const H = { nz, hold, pulse, bell, side, A, Am, pole, orient, mixA, mixPole, Lg, kpole, setProp, restArm, base, posture, breathe, blink, stand, glance, idleArms, crossArms, handOnHip, locomote, seated, lapHand, tableHand, carry, wandInHand };
