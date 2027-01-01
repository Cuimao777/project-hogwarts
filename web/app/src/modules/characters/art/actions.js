// Action library: one generator per ANIMS entry.
import { P, POSE_N, arm, leg, prop, set3, A_SPACE, A_GRIP, A_ORIENT, A_FING, A_PALM, L_PITCH, L_TOE, L_YAW, R_FWD, R_UP, R_SPACE, R_ATTACH, PROP_STRIDE } from './pose.js';
import { ANKLE_Y } from './rig.js';
import { hashf } from './util.js';
import { H, ANIM_IDS as I, PR } from './anim.js';
import * as Q from './poses.js';

const { nz, hold, pulse, bell, side, A, Am, pole, orient, mixA, mixPole, Lg, kpole, setProp, base, breathe, stand, glance, idleArms, crossArms, handOnHip, locomote, seated, tableHand, carry, wandInHand } = H;
const { sin, cos, PI, abs, max, min, floor } = Math;
const TAU = PI * 2;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const sat = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
const mix = (a, b, t) => a + (b - a) * t;
const ss = (a, b, x) => { let t = (x - a) / (b - a); t = t < 0 ? 0 : t > 1 ? 1 : t; return t * t * (3 - 2 * t); };
const fr = (x) => x - floor(x);

const TMP = new Float32Array(POSE_N);
const GP = new Float32Array(5);

/** out = mix(a, b, w). Handles arm-space and prop discontinuities. */
export function blendPose(out, a, b, w) {
  // props: take from the dominant side unless both describe the same attachment
  for (let k = 0; k < 2; k++) {
    const i = arm(k);
    // if one side has no explicit orientation, borrow the other's so it fades cleanly
    const oa = a[i + A_ORIENT], ob = b[i + A_ORIENT];
    if (oa < 0.01 && ob >= 0.01) for (let j = 0; j < 6; j++) a[i + A_FING + j] = b[i + A_FING + j];
    else if (ob < 0.01 && oa >= 0.01) for (let j = 0; j < 6; j++) b[i + A_FING + j] = a[i + A_FING + j];
  }
  for (let k = 0; k < 2; k++) {
    const r = prop(k), same = a[r + R_ATTACH] === b[r + R_ATTACH] && a[r + R_SPACE] === b[r + R_SPACE];
    if (!same) { const src = w < 0.5 ? a : b; for (let j = 0; j < PROP_STRIDE; j++) SAVEP[k * PROP_STRIDE + j] = src[r + j]; SAVED[k] = 1; } else SAVED[k] = 0;
  }
  for (let i = 0; i < POSE_N; i++) out[i] = a[i] + (b[i] - a[i]) * w;
  for (let k = 0; k < 2; k++) if (SAVED[k]) { const r = prop(k); for (let j = 0; j < PROP_STRIDE; j++) out[r + j] = SAVEP[k * PROP_STRIDE + j]; }
}
const SAVEP = new Float32Array(PROP_STRIDE * 2), SAVED = [0, 0];

function gpos(g, u, a) {
  const e = bell(u);
  switch (g) {
    case 0: GP[0] = 0.16; GP[1] = 1.07; GP[2] = 0.28; GP[3] = 0.85; GP[4] = 0.25; break;
    case 1: GP[0] = 0.25 + 0.07 * a * e; GP[1] = 1.10 + 0.05 * a; GP[2] = 0.27; GP[3] = 1.0; GP[4] = 0.15; break;
    case 2: GP[0] = 0.13; GP[1] = 1.15 + 0.10 * a; GP[2] = 0.31 + 0.05 * e; GP[3] = 0.45; GP[4] = 0.6; break;
    case 3: GP[0] = 0.11; GP[1] = 1.03; GP[2] = 0.25; GP[3] = 0.3; GP[4] = 0.4; break;
    case 4: GP[0] = 0.09; GP[1] = 1.20; GP[2] = 0.19; GP[3] = 0.5; GP[4] = 0.2; break;
    default: GP[0] = 0.20; GP[1] = 1.00; GP[2] = 0.18; GP[3] = 0.5; GP[4] = 0.35;
  }
  GP[1] = mix(1.0, GP[1], 0.5 + a * 0.6); GP[2] = mix(0.2, GP[2], 0.6 + a * 0.5);
}
function gesture(p, k, t, amt, seed, yb = 0) {
  const per = 1.7 + hashf(seed) * 1.1;
  const x = t / per + hashf(seed + 1) * 10, i = floor(x), u = x - i;
  gpos(floor(hashf(i * 13 + seed) * 6), u, amt);
  const x0 = GP[0], y0 = GP[1], z0 = GP[2], o0 = GP[3], c0 = GP[4];
  gpos(floor(hashf((i + 1) * 13 + seed) * 6), 0, amt);
  const w = ss(0.68, 1.0, u);
  const beat = sin(u * TAU * 2) * 0.02 * amt * bell(u / 0.8);
  A(p, k, mix(x0, GP[0], w), mix(y0, GP[1], w) + beat + yb, mix(z0, GP[2], w), mix(c0, GP[4], w));
  const o = mix(o0, GP[3], w);
  pole(p, k, 0.5, -0.8, -0.5);
  orient(p, k, -0.3 + (o - 0.5) * 0.6, 0.15 + beat * 4, 1, -0.8 + o * 0.5, mix(-0.8, 1, o), 0.1, 0.85);
}
function talking(p, st, t, on = 1) {
  const syl = abs(sin(t * 11 + st.ph)) * (0.5 + 0.5 * sin(t * 6.3 + st.ph * 2));
  const phrase = ss(-0.4, 0.1, nz(t * 0.7, st.seed + 21));
  p[P.mouth] = syl * phrase * 0.6 * on;
  return phrase;
}
function tpos(g, k, u) {
  const e = sin(u * PI);
  const S = (a, b, c, d, f) => { GP[0] = a; GP[1] = b; GP[2] = c; GP[3] = d; GP[4] = f; };
  if (k === 1) switch (g) {
    case 0: return S(0.30, 1.25, 0.36, 0.9, 0.15);
    case 1: return S(0.20, 1.52 + e * 0.03, 0.26, 0.5, 0.8);
    case 2: return S(0.36 + e * 0.1, 1.36, 0.36 - e * 0.1, 0.6, 0.2);
    case 3: return S(0.10, 1.14, 0.28, 0.5, 0.3);
    default: return S(0.16, 1.16, 0.32, 0.2, 0.5);
  }
  switch (g) {
    case 0: return S(0.30, 1.22, 0.34, 0.9, 0.15);
    case 3: return S(0.10, 1.14, 0.28, 0.5, 0.3);
    case 4: return S(0.24, 1.18, 0.30, 1.0, 0.2);
    default: return S(0.17, 1.04, 0.2, 0.4, 0.45);
  }
}
function chinOnHand(p, st, k) {
  const hy = p[P.root + 1] + 0.49, hz = p[P.root + 2] + 0.21 + st.tz * 0.5;
  p[P.spine] += 0.08; p[P.head + 2] -= side(k) * 0.1;
  Am(p, k, 0.05, hy - 0.07, hz + 0.03, 0.7); pole(p, k, 0.3, -1, 0.6); orient(p, k, -0.3, 1, -0.1, -0.3, 0.2, -1, 0.9);
}
function sitIdle(p, st, t, style) {
  glance(p, st, t * 0.8, 0.9);
  if (st.seatKind === 5 || st.seat < 0.15) return;
  if (st.atTable && style >= 0) { Q.tableIdle(p, st, t, style); return; }
  if (st.atTable) { tableHand(p, st, 0, 0.16 + st.v1 * 0.05); tableHand(p, st, 1, 0.15, 0.34 + st.v2 * 0.05); if (st.v3 < 0.15) chinOnHand(p, st, 1); return; }
  const s = st.v3;
  if (s < 0.18) crossArms(p, st);
  else if (s < 0.32 && st.seatKind !== 3) {
    p[P.spine] += 0.25; p[P.chest] += 0.12; p[P.head] -= 0.3;
    for (let k = 0; k < 2; k++) { Am(p, k, 0.06, p[P.root + 1] + 0.10, 0.47, 0.45); pole(p, k, 1, -0.3, 0); orient(p, k, -1, -0.3, 0.5, 0, -0.5, -1, 0.7); }
  } else if (st.seatKind === 3 && s < 0.6) {
    const k = st.v4 < 0.5 ? 0 : 1; A(p, k, 0.40, 1.10, 0.04, 0.3); pole(p, k, 0.5, 0.2, -1); p[arm(k) + A_ORIENT] = 0;
  }
}
function letterY(p, st) { return st.seated && st.atTable ? max(1.2, 0.95 + st.table - p[P.root + 1] + 0.12) : 1.2; }
function readLetter(p, st, t) {
  const ry = letterY(p, st) + sin(t * 0.8 + st.ph) * 0.008, rz = 0.30;
  for (let k = 0; k < 2; k++) { A(p, k, 0.10, ry - (k ? 0 : 0.01), rz, 0.5); pole(p, k, 0.5, -1, -0.4); orient(p, k, -0.5, 0.6, 0.6, -0.3, 0.6, -0.8, 1); }
  p[P.head] = 0.36; p[P.head + 1] = sin(t * 2.4) * 0.03; p[P.look] = 0.3;
  setProp(p, st, 0, PR.letter, 3, 0, 0.03, 0.0, 0, 0.75, 0.66, 0, 0.66, -0.75);
}
function goblet(p, st, tilt) { setProp(p, st, 0, PR.goblet, 2, 0, 0, 0.012, 0, sin(tilt), cos(tilt), 0, cos(tilt), -sin(tilt), 1); }

export function evaluate(p, st, id) {
  base(p, st);
  const t = st.t, lt = st.lt, en = 0.55 + st.energy * 0.9;
  const sit = st.seated;
  st.crossLeg = 0;
  let carried = st.prop;

  if (id === I.fly) { Q.fly(p, st, t); return; }
  if (sit && st.hero) { Q.windowRead(p, st, t); if (id === I.talk) p[P.mouth] = abs(sin(t * 10)) * 0.4; return; }
  if (id === I.sleep && !sit) { lieDown(p, st, t); return; }

  const mv = sit ? 0 : st.moveW;
  if (sit) seated(p, st, t, id === I.eat || id === I.write || id === I.read || id === I.tend ? 1 : id === I.cheer || id === I.cast ? 0.8 : 0);
  else if (mv > 0.001) {
    locomote(p, st, t);
    if (mv < 0.999) { base(TMP, st); stand(TMP, st, t); blendPose(p, TMP, p, mv); }
  } else {
    stand(p, st, t, id === I.idle || id === I.wait || id === I.watch || id === I.listen ? 1 : 0.5);
    if (id === I.sneak) {
      p[P.root + 1] = 0.78; p[P.root + 2] = -0.05; p[P.rootR] = 0.16; p[P.spine] = 0.1; p[P.chest] = 0.1; p[P.head] = -0.3;
      Lg(p, 0, 0.13, ANKLE_Y, 0.14); Lg(p, 1, 0.13, ANKLE_Y + 0.04, -0.16, 0.2, 0.4); p[leg(1) + L_TOE] = 0.4;
      for (let k = 0; k < 2; k++) { A(p, k, 0.24, 1.02, 0.24, 0.35); pole(p, k, 0.3, -0.5, -1); }
      glance(p, st, t * 1.5, 1.3);
    }
  }
  const still = 1 - mv;
  const dom = st.v4 < 0.85 ? 1 : 0, oth = 1 - dom;
  const onFloor = sit && (st.seatKind === 5 || st.seat < 0.15);
  let tstyle = -1;
  if (sit && st.atTable && !onFloor && (id === I.eat || id === I.talk || id === I.listen || id === I.sit || id === I.idle || id === I.watch)) tstyle = Q.tablePosture(p, st, t, id === I.eat ? 0.8 : 1);

  switch (id) {
    case I.idle: case I.walk: case I.run: case I.sneak: case I.sit: {
      if (sit) { sitIdle(p, st, t, tstyle); break; }
      if (id === I.sneak || still <= 0.01) break;
      glance(p, st, t, still);
      if (carried) break;
      const per = 40, xx = (t + st.ph * 10) / per, epoch = floor(xx), r = hashf(st.seed * 3 + epoch);
      let style = st.idleStyle, w = 1;
      if (style < 0) { style = r < 0.5 ? 0 : r < 0.64 ? 1 : r < 0.72 ? 2 : r < 0.86 ? 3 : r < 0.93 ? 4 : 5; w = pulse(xx - epoch, 0, 0.03, 0.97, 1); }
      w *= still;
      idleArms(p, st, t, 0);
      if (style && w > 0.001) {
        if (w >= 0.999) idleArms(p, st, t, style);
        else { TMP.set(p); idleArms(TMP, st, t, style); blendPose(p, p, TMP, w); }
      }
      break;
    }
    case I.talk: {
      const ph = talking(p, st, t);
      const two = st.v1 < 0.45;
      const k = carried === PR.book ? 1 : carried ? 0 : dom;
      if (sit && st.atTable) { if (tstyle >= 0) Q.tableIdle(p, st, t, tstyle === 0 ? 5 : tstyle); else { tableHand(p, st, 0); tableHand(p, st, 1); } p[P.spine] += 0.06; }
      const yb = sit ? 0.0 : 0;
      gesture(p, k, t, en * (0.6 + 0.4 * ph) * (0.4 + 0.6 * still), st.seed + 1, yb);
      if (two && !carried && still > 0.5) gesture(p, 1 - k, t + 0.37, en * 0.8, st.seed + 1 + (st.v2 < 0.5 ? 0 : 7), yb - 0.02);
      else if (!sit && !carried && st.v3 < 0.4 && still > 0.5) handOnHip(p, 1 - k);
      p[P.head] += sin(t * 5.1) * 0.025 * ph + nz(t * 0.8, st.seed) * 0.06;
      p[P.head + 1] += nz(t * 0.5, st.seed + 2) * 0.25;
      p[P.head + 2] += nz(t * 0.4, st.seed + 3) * 0.08;
      p[P.chest + 1] += nz(t * 0.35, st.seed + 4) * 0.12 * en;
      p[P.spine] += 0.03 * ph;
      p[P.shrug] += 0.03 * ph * en; p[P.shrug + 1] += 0.03 * ph * en;
      break;
    }
    case I.listen: {
      const nodT = fr(t / (3 + st.v1 * 3) + st.ph);
      const nod = pulse(nodT, 0.1, 0.15, 0.35, 0.4) * (st.v2 < 0.85 ? 1 : 0.3);
      p[P.head] += 0.04 + max(0, sin(nodT * 60)) * 0.11 * nod;
      p[P.head + 2] += (st.v3 - 0.5) * 0.22;
      p[P.head + 1] += nz(t * 0.2, st.seed) * 0.12;
      if (sit) {
        p[P.spine] += 0.06;
        if (st.atTable) Q.tableIdle(p, st, t, tstyle);
        else if (st.v1 < 0.3 && !onFloor) crossArms(p, st);
      } else if (!carried && still > 0.5) {
        if (st.v4 < 0.15) {
          A(p, 1, 0.03, 1.40, 0.17, 0.7); pole(p, 1, 0.2, -1, 0.2); orient(p, 1, -0.2, 1, -0.2, -0.5, 0, -1, 0.8);
          A(p, 0, -0.08, 1.13, 0.19, 0.4); pole(p, 0, 0.6, -1, 0); orient(p, 0, -1, 0.1, 0, 0, 1, 0, 0.8);
        } else idleArms(p, st, t, st.v1 < 0.35 ? 3 : st.v1 < 0.55 ? 1 : st.v1 < 0.7 ? 2 : 0);
      }
      break;
    }
    case I.eat: {
      carried = 0;
      if (sit && !onFloor && (st.atTable || st.tableKnown !== 1)) { Q.dine(p, st, t, tstyle >= 0 ? tstyle : Q.tablePosture(p, st, t, 0.8)); return; }
      const per = 3.6 + st.v1 * 2.2, x = t / per + st.ph, i = floor(x), u = x - i;
      const drink = hashf(i * 3 + st.seed) < (st.prop === PR.goblet ? 0.65 : 0.25);
      const pause = hashf(i * 7 + st.seed) < 0.18;
      const lift = pause ? 0 : pulse(u, 0.25, 0.45, drink ? 0.68 : 0.55, drink ? 0.85 : 0.75);
      const bite = pause ? 0 : pulse(u, 0.38, 0.45, 0.5, 0.56) * 0.7 + (u > 0.56 ? abs(sin(t * 9)) * 0.12 : 0);
      if (sit && !onFloor && (st.atTable || st.tableKnown !== 1)) {
        p[P.spine] += 0.10 + lift * 0.04; p[P.chest] += 0.06;
        const ty = st.table, tz = st.tz;
        tableHand(p, st, 0, 0.16, 0.36);
        p[P.head] += mix(0.32, drink ? -0.2 : 0.10, lift) - (pause ? 0.3 : 0);
        if (pause) { p[P.head + 1] += (st.v2 < 0.5 ? -0.6 : 0.6) * bell(u); talking(p, st, t, bell(u)); }
        const my = p[P.root + 1] + 0.55, mz = p[P.root + 2] + 0.19 + st.stoop * 0.15;
        const scoop = sin(u * 40) * 0.012 * (1 - lift) * (pause ? 0 : 1);
        if (drink) {
          Am(p, 1, mix(0.21, 0.06, lift), mix(ty + 0.07, my - 0.08, lift), mix(0.36 + tz, mz + 0.12, lift), 0.7);
          pole(p, 1, 0.6, -1, -0.3); orient(p, 1, -0.6, 0.1, 1, -1, 0, -0.6, 1);
          goblet(p, st, ss(0.6, 1, lift) * 0.9);
        } else {
          Am(p, 1, mix(0.12, 0.09, lift) + scoop, mix(ty + 0.08, my - 0.07, lift), mix(0.34 + tz + scoop, mz + 0.08, lift), 0.75);
          pole(p, 1, 0.7, -1, -0.3);
          orient(p, 1, mix(-0.6, -0.8, lift), mix(-0.3, 0.3, lift), mix(1, 0.2, lift), -0.4, -0.5, -0.6, 1);
          setProp(p, st, 0, PR.fork, 2, 0, 0, 0, mix(0.5, 0.6, lift), mix(-0.5, 0.5, lift), mix(0.8, -0.6, lift), 0, 1, 0, 1);
          p[P.mouth] = max(p[P.mouth], bite);
        }
      } else {
        const useG = st.prop === PR.goblet || drink || st.v3 < 0.6;
        A(p, 1, mix(0.16, 0.07, lift), mix(1.12, 1.43, lift), mix(0.26, 0.24, lift), 0.7); pole(p, 1, 0.5, -1, -0.2);
        orient(p, 1, -0.6, 0.1, 1, -1, 0, -0.6, 1);
        if (useG) { goblet(p, st, ss(0.6, 1, lift) * 0.9); p[P.head] -= 0.25 * lift; }
        else { setProp(p, st, 0, PR.fork, 2, 0, 0, 0, 0.5, 0.6, mix(0.6, -0.6, lift), 0, 1, 0, 1); p[P.mouth] = bite; }
        glance(p, st, t, 0.6 * (1 - lift));
      }
      break;
    }
    case I.read: {
      carried = 0;
      if (st.prop === PR.letter) { readLetter(p, st, t); break; }
      const per = 7 + st.v1 * 6, u = fr(t / per + st.ph);
      const turn = ss(0.86, 0.97, u), reachP = pulse(u, 0.80, 0.86, 0.95, 1.0);
      const scan = sin(t * 2.2) * 0.03 + (u < 0.45 ? 0.07 : -0.07);
      p[P.look] = 0.5;
      if (sit && st.atTable) {
        const ty = st.table, tz = st.tz;
        p[P.spine] += 0.14; p[P.chest] += 0.10; p[P.head] = 0.42; p[P.head + 1] = scan;
        setProp(p, st, 0, PR.bookDesk, 0, 0, ty + 0.005, 0.47 + tz, 0, 0, 1, 0, 1, 0);
        p[P.page] = 0.06 + turn * (PI - 0.12);
        tableHand(p, st, 0, 0.19, 0.40);
        if (st.v2 < 0.25) chinOnHand(p, st, 0);
        Am(p, 1, mix(0.18, mix(0.13, -0.08, turn), reachP), ty + 0.045 + (bell(turn) * 0.10 + 0.02) * reachP, mix(0.36, 0.40, reachP) + tz, 0.3);
        pole(p, 1, 0.7, -0.6, -0.5); orient(p, 1, -0.4, -0.2, 1, 0, -1, 0, 0.9);
      } else {
        const by = sit ? 1.10 : 1.13, bz = 0.31;
        const tilt = 0.7, fz = cos(tilt), fy = sin(tilt);
        p[P.head] = 0.40 + nz(t * 0.3, st.seed) * 0.04; p[P.head + 1] = scan; p[P.chest] += 0.05;
        A(p, 0, 0.15, by - 0.06, bz - 0.07, 0.45); pole(p, 0, 0.5, -1, -0.4); orient(p, 0, -0.5, 0.5, 0.7, -0.5, 0.8, -0.4, 1);
        const rl = bell(turn) * 0.08 * reachP;
        A(p, 1, mix(0.15, mix(0.12, -0.05, turn), reachP), by - 0.06 + rl + reachP * 0.06, bz - 0.07 + reachP * 0.02 - rl * 0.5, 0.45 - reachP * 0.2);
        pole(p, 1, 0.5, -1, -0.4); orient(p, 1, -0.5, 0.5, 0.7, -0.5, mix(0.8, -0.6, reachP), -0.4, 1);
        setProp(p, st, 0, PR.bookOpen, 4, 0, by - 0.03, bz + 0.01 + max(st.girth, 0) * 0.04 + st.belly * 0.09, 0, fy, fz, 0, fz, -fy);
        p[P.page] = 0.3 + turn * (PI - 0.6);
      }
      break;
    }
    case I.write: {
      carried = 0; p[P.look] = 0.4;
      const u = fr(t / (6 + st.v2 * 4) + st.ph);
      const think = st.v3 < 0.6 ? pulse(u, 0.76, 0.81, 0.93, 0.98) : 0;
      const line = fr(t / 2.5), lx = (line - 0.5) * 0.09;
      const jx = sin(t * 23) * 0.004 + sin(t * 9.1) * 0.004, jz = cos(t * 19) * 0.005;
      if (sit && !onFloor && (st.atTable || st.tableKnown !== 1)) {
        const ty = st.table, tz = st.tz;
        p[P.spine] += 0.16 - think * 0.08; p[P.chest] += 0.12 - think * 0.06; p[P.chest + 1] -= 0.10;
        p[P.head] = mix(0.45, 0.0, think); p[P.head + 1] = -lx * 1.2 + think * 0.3 * (st.v1 - 0.3); p[P.head + 2] = 0.08;
        setProp(p, st, 1, PR.paper, 0, -0.02, ty + 0.004, 0.47 + tz, 0.15, 0, 1, 0, 1, 0);
        Am(p, 0, 0.11, ty + 0.03, 0.40 + tz, 0.25); pole(p, 0, 1, -0.4, -0.3); orient(p, 0, -0.8, -0.1, 0.6, 0, -1, 0, 1);
        const row = fr(t / 20) * 0.08;
        Am(p, 1, mix(0.11 - lx + jx, 0.13, think), ty + 0.05 + think * 0.07 + (line > 0.93 ? 0.015 : 0), mix(0.44 - row + jz, 0.36, think) + tz, 0.7);
        pole(p, 1, 0.9, -0.5, -0.4); orient(p, 1, -0.6, mix(-0.35, 0.2, think), 0.8, -0.6, -0.8, 0, 1);
      } else {
        p[P.head] = mix(0.42, 0.05, think);
        A(p, 0, 0.10, 1.10, 0.27, 0.45); pole(p, 0, 0.5, -1, -0.4); orient(p, 0, -0.6, 0.3, 0.7, -0.3, 1, -0.3, 1);
        setProp(p, st, 1, PR.bookOpen, 4, 0.0, 1.13, 0.33 + max(st.girth, 0) * 0.04 + st.belly * 0.09, 0, 0.5, 0.86, 0, 0.86, -0.5, 0, 0.8);
        A(p, 1, 0.11 - lx * 0.6 + jx, 1.20 + think * 0.1 + jz, 0.26, 0.7); pole(p, 1, 0.8, -0.7, -0.4); orient(p, 1, -0.7, -0.3, 0.7, -0.5, -0.8, 0, 1);
      }
      setProp(p, st, 0, PR.quill, 2, 0, 0.03, 0, 0.3, -1, 0.35, 0, 0.3, 1, 1);
      break;
    }
    case I.cast: {
      carried = 0;
      const per = 2.2 + st.v1 * 1.4, x = t / per + st.ph, i = floor(x), u = x - i;
      const kind = floor(hashf(i + st.seed * 5) * 4);
      const wind = pulse(u, 0.0, 0.18, 0.22, 0.32), thr = pulse(u, 0.22, 0.32, 0.62, 0.9);
      let hx = 0.20 + wind * 0.06, hy = 1.18 + wind * 0.16, hz = 0.30 - wind * 0.14, fx = -0.1, fy = 0.5;
      const fz = 1;
      if (kind === 0) { hx -= thr * 0.08; hy += thr * 0.16; hz += thr * 0.20; fy -= thr * 0.45; }
      else if (kind === 1) { const sw = ss(0.25, 0.5, u); hx += thr * mix(0.18, -0.25, sw); hy += thr * 0.14; hz += thr * 0.14; fx += thr * mix(0.8, -0.8, sw); fy -= thr * 0.3; }
      else if (kind === 2) { const a = u * 22; hx += cos(a) * 0.06 * thr - thr * 0.05; hy += thr * 0.2 + sin(a) * 0.06 * thr; hz += thr * 0.14; fy += 0.1; }
      else { const d = ss(0.3, 0.42, u); hx -= thr * 0.02; hy += thr * mix(0.32, 0.08, d); hz += thr * 0.16; fy += thr * mix(0.8, -0.6, d); }
      A(p, 1, hx, hy, hz, 0.9); pole(p, 1, 0.6, -1, -0.2);
      orient(p, 1, fx - 0.2, fy - 0.45, fz, -1, -0.3, 0.1, 1);
      setProp(p, st, 0, PR.wand, 2, 0, 0, 0, -fx, fy, fz, 0, 1, 0, 1);
      const tw = (thr * 0.22 - wind * 0.18) * (sit ? 0.5 : 1);
      p[P.chest + 1] += tw; p[P.spine] += thr * 0.06 - wind * 0.04; p[P.head + 1] -= tw * 0.9;
      p[P.reach + 1] = thr * 0.15;
      p[P.mouth] = pulse(u, 0.2, 0.26, 0.34, 0.42) * 0.6;
      if (!sit) {
        A(p, 0, 0.27 + thr * 0.05, 1.02 + thr * 0.08, 0.12 - thr * 0.12, 0.3); pole(p, 0, 0.6, -0.5, -1);
        if (still > 0.5) {
          p[P.rootR + 1] = 0.3; p[P.chest + 1] -= 0.12; p[P.head + 1] -= 0.18; p[P.root + 1] -= 0.03;
          Lg(p, 1, 0.10, ANKLE_Y, 0.17, -0.15); Lg(p, 0, 0.15, ANKLE_Y, -0.15, 0.6);
        }
      } else { p[P.spine] += 0.06; if (st.atTable) tableHand(p, st, 0); }
      break;
    }
    case I.cheer: {
      if (carried !== PR.wand && carried !== PR.goblet) carried = 0;
      const x = t * (1.5 + st.v1 * 0.8) + st.ph;
      const b = sin(x * TAU), bb = abs(sin(x * PI));
      const style = floor(st.v2 * 4);
      const burst = 0.65 + 0.35 * ss(-0.5, 0.3, nz(t * 0.4, st.seed + 8));
      const e = min(1.2, en * burst);
      p[P.mouth] = 0.5 + 0.4 * bb; p[P.head] = -0.15 - 0.08 * bb; p[P.look] = 0.7;
      if (!sit && still > 0.5) {
        const j = st.v3 < 0.6 && style !== 2 ? max(0, b) * 0.08 * e * (st.age > 30 ? 0.15 : 1) : 0;
        p[P.root + 1] += j - max(0, -b) * 0.04 * e - 0.01;
        for (let k = 0; k < 2; k++) { const a = leg(k); if (j > 0.005) { p[a + 1] = ANKLE_Y + j + min(j, 0.03); p[a + L_PITCH] = min(0.6, j * 12); } }
      }
      p[P.chest] -= 0.06; p[P.chest + 2] += b * 0.04 * e;
      if (carried) {
        A(p, 0, 0.26, 1.72 + b * 0.07, 0.10, 0.9); pole(p, 0, 1, -0.3, 0); p[arm(0) + A_ORIENT] = 0;
        A(p, 1, 0.28, 1.55 - b * 0.05, 0.2, 0.9); pole(p, 1, 1, -0.5, 0); p[arm(1) + A_ORIENT] = 0;
        if (carried === PR.wand) setProp(p, st, 0, PR.wand, 2, 0, 0, 0, -0.2, 1, 0.2, 0, 0, 1, 1); else goblet(p, st, 0);
        carried = 0;
      } else if (style === 0 || (st.age > 40 && style === 1)) {
        for (let k = 0; k < 2; k++) { const o = sin(x * TAU + k * (st.v4 < 0.5 ? 0 : PI)); A(p, k, 0.30 + 0.04 * o, 1.80 + 0.07 * o * e - (1 - burst) * 0.3, 0.08, 0.3 + st.v3 * 0.7); pole(p, k, 1, -0.5, -0.2); p[P.shrug + k] = 0.15; orient(p, k, 0.3, 1, 0.1, -0.3, 0, 1, 0.7); }
      } else if (style === 1) {
        const pump = max(0, b);
        A(p, dom, 0.22, 1.50 + 0.32 * pump * e, 0.14, 1); pole(p, dom, 1, -0.6, 0); p[P.shrug + dom] = 0.12 * pump; p[arm(dom) + A_ORIENT] = 0;
        A(p, oth, 0.2, 1.08, 0.2, 0.9); pole(p, oth, 0.4, -0.6, -1); p[arm(oth) + A_ORIENT] = 0;
        p[P.chest + 2] -= side(dom) * 0.06 * pump;
      } else {
        const c = abs(sin(x * TAU * 1.3)), hi = style === 3 ? 0.28 : 0;
        for (let k = 0; k < 2; k++) { A(p, k, 0.03 + c * 0.10, 1.25 + hi, 0.30 - hi * 0.2, 0.1); pole(p, k, 0.8, -1, -0.2); orient(p, k, -0.1, 0.6 + hi, 1, -1, 0, 0, 1); }
      }
      break;
    }
    case I.lookup: {
      const w = nz(t * 0.3, st.seed);
      p[P.head] = -0.6 - st.v1 * 0.2 + w * 0.06; p[P.head + 1] = (st.v2 - 0.5) * 0.6 + nz(t * 0.2, st.seed + 1) * 0.25;
      p[P.chest] -= 0.08; p[P.spine] -= 0.04;
      p[P.mouth] = st.v3 < 0.5 ? 0.35 : 0.1;
      const per = fr(t / 9 + st.ph);
      const up = st.v4 < 0.4 ? 1 : st.v4 < 0.6 ? pulse(per, 0, 0.08, 0.42, 0.5) : 0;
      if (up > 0.001) {
        const k = carried && carried !== PR.book ? 0 : 1;
        if (p[arm(k) + A_SPACE] > 0.5) A(p, k, 0.2, 1.0, 0.25, 0.3);
        mixA(p, k, 0.24 + w * 0.05, 1.78, 0.36, up, 0.8); mixPole(p, k, 0.8, -1, 0, up);
        orient(p, k, 0.1, 0.8, 0.6, -1, 0, 0, 0.6 * up);
        p[P.shrug + k] = 0.12 * up;
      } else if (st.v4 > 0.85 && !carried) {
        A(p, 1, 0.07, 1.62, 0.17, 0.15); pole(p, 1, 1, -0.3, 0.2); orient(p, 1, -1, 0.2, 0.3, 0, -1, 0.2, 0.9);
      } else if (st.v3 > 0.7 && !carried && !sit && still > 0.5) idleArms(p, st, t, 1);
      break;
    }
    case I.sleep: {
      carried = 0; p[P.look] = 0; p[P.eyes] = 1;
      breathe(p, st, t * 0.6, 2.2);
      const d = st.v1 < 0.5 ? 1 : -1;
      if (st.atTable) {
        const ty = st.table, tz = st.tz;
        const over = p[P.root + 1] + 0.36 - ty + tz * 0.5;
        set3(p, P.rootR, 0.12, 0, 0); set3(p, P.spine, 0.42 + clamp(over * 1.5, -0.25, 0.3), 0, 0); set3(p, P.chest, 0.36 + p[P.breath] * 0.01, 0, 0);
        p[P.root + 2] -= 0.04;
        set3(p, P.head, 0.0, d * 0.9, d * 0.1);
        for (let k = 0; k < 2; k++) { Am(p, k, -0.06 + k * 0.02, ty + 0.05 + k * 0.035, 0.40 + k * 0.03 + tz, 0.4); pole(p, k, 1, -0.1, 0.1); orient(p, k, -1, 0, 0.15, 0, -1, 0, 1); p[P.shrug + k] = 0.12; }
      } else {
        if (st.v2 < 0.5) { p[P.spine] += 0.12; p[P.chest] += 0.16; set3(p, P.head, 0.55, d * 0.2, d * 0.3); }
        else { p[P.spine] -= 0.12; p[P.chest] -= 0.05; p[P.chest + 2] = d * 0.12; set3(p, P.head, -0.25, d * 0.3, d * 0.4); p[P.mouth] = 0.25; }
        p[P.shrug] = p[P.shrug + 1] = -0.05;
      }
      break;
    }
    case I.wake: {
      carried = 0;
      const per = 3.6, u = sat(lt / per);
      const s1 = lt > per ? pulse(fr((lt - per) / 8), 0.3, 0.45, 0.6, 0.75) * 0.8 : pulse(u, 0.0, 0.28, 0.62, 0.95);
      const lean = sin(lt * 1.3 + st.ph) * 0.12 * s1;
      if (s1 > 0.001) for (let k = 0; k < 2; k++) {
        const asym = (k ? st.v1 : 1 - st.v1) * 0.08;
        A(p, k, mix(0.22, st.v2 < 0.3 ? 0.08 : 0.30, s1), mix(sit ? 1.0 : 0.9, 1.98 - asym * 0.6, s1), mix(sit ? 0.2 : 0.04, 0.0, s1) + bell(s1) * 0.22, mix(0.3, 0.7, s1));
        pole(p, k, 1, -0.2, 0.3 - s1 * 0.3); p[P.shrug + k] = 0.18 * s1; p[arm(k) + A_ORIENT] = 0;
      }
      p[P.spine] -= 0.08 * s1; p[P.chest] -= 0.14 * s1; p[P.chest + 2] += lean; p[P.spine + 2] += lean * 0.5;
      p[P.head] = mix(lt > per ? 0.05 : 0.25 * (1 - u), -0.3, s1); p[P.mouth] = s1 * 0.9; p[P.eyes] = max(s1, 0.5 * (1 - ss(0.6, 1, u)));
      p[P.look] = 1 - s1;
      if (!sit) p[P.root + 1] += 0.015 * s1;
      break;
    }
    case I.grumble: {
      const x = fr(t / (4 + st.v2 * 3) + st.ph);
      const shake = pulse(x, 0.1, 0.15, 0.35, 0.42), ex = pulse(x, 0.55, 0.62, 0.75, 0.85);
      p[P.head + 1] = sin(t * 13) * 0.22 * shake; p[P.head] = 0.14; p[P.mouth] = shake * 0.3 * abs(sin(t * 10)) + 0.05;
      p[P.look] = 0.6;
      const style = floor(st.v1 * 3);
      if (carried) {
        p[P.shrug] = p[P.shrug + 1] = 0.12 * ex + 0.04;
        if (carried !== PR.book) { A(p, 0, 0.30, 1.08 + ex * 0.06, 0.24, 0.2); pole(p, 0, 0.5, -1, -0.5); orient(p, 0, 0.4, 0.1, 1, 0, 1, 0, 1); }
      } else if (style === 0 || (sit && style === 1)) {
        crossArms(p, st); p[P.chest] -= 0.05; p[P.chest + 1] += 0.3 * (st.v3 - 0.5); p[P.shrug] = p[P.shrug + 1] = 0.05 + 0.06 * ex;
        if (!sit && still > 0.5) p[leg(1) + L_PITCH] = -max(0, sin(t * 12)) * pulse(x, 0.5, 0.55, 0.9, 0.95) * 0.3;
      } else if (style === 1) {
        handOnHip(p, 0); handOnHip(p, 1); p[P.chest] += 0.06; p[P.shrug] = p[P.shrug + 1] = 0.08 * ex;
      } else {
        const s2 = 0.35 + 0.65 * max(ex, shake * 0.7);
        for (let k = 0; k < 2; k++) { A(p, k, 0.24 + 0.12 * s2, 1.02 + 0.12 * s2, 0.24, 0.15); pole(p, k, 0.4, -1, -0.6); orient(p, k, 0.5, 0.1, 1, -0.2, 1, 0, 1); p[P.shrug + k] = 0.16 * s2; }
        p[P.head + 2] = 0.15 * s2;
      }
      break;
    }
    case I.wait: {
      const x = fr(t / (7 + st.v1 * 4) + st.ph);
      const look = pulse(x, 0.2, 0.28, 0.5, 0.58), d = st.v2 < 0.5 ? 1 : -1, sigh = pulse(x, 0.7, 0.76, 0.78, 0.88);
      p[P.head + 1] = d * 1.0 * look + nz(t * 0.3, st.seed) * 0.2; p[P.chest + 1] += d * 0.3 * look;
      p[P.shrug] = p[P.shrug + 1] = sigh * 0.1; p[P.breath] += sigh * 2; p[P.head] += 0.05 - sigh * 0.15;
      if (!sit && still > 0.5) {
        const a = leg(dom); p[a + L_PITCH] = -max(0, sin(t * 14)) * 0.28 * ss(-0.2, 0.3, nz(t * 0.3, st.seed + 4)); p[a + 2] += 0.06;
        p[P.root] = -side(dom) * 0.04; p[P.rootR + 2] = -side(dom) * 0.05;
        if (!carried) {
          if (st.v3 < 0.4) crossArms(p, st); else if (st.v3 < 0.75) { handOnHip(p, 0); handOnHip(p, 1); }
          else { const c = pulse(x, 0.6, 0.66, 0.8, 0.86); idleArms(p, st, t, 5); mixA(p, 0, 0.02, 1.2, 0.28, c, 0.6); orient(p, 0, -1, 0.1, 0.3, 0, -1, 0, c); p[P.head] += 0.4 * c; }
        }
      } else if (sit && !carried) crossArms(p, st);
      break;
    }
    case I.teach: {
      const ph = talking(p, st, t, 1.2);
      const x = t / (3.2 + st.v1 * 1.5) + st.ph, i = floor(x), u = x - i;
      const scanA = sin(t * 0.45 + st.ph) * 0.5;
      p[P.head + 1] = scanA * 0.7; p[P.chest + 1] += scanA * 0.35; p[P.head] = 0.02 + sin(t * 4) * 0.02 * ph; p[P.chest] -= 0.04;
      const g = floor(hashf(i + st.seed) * 5), gN = floor(hashf(i + 1 + st.seed) * 5), w = ss(0.78, 1, u);
      for (let k = 0; k < 2; k++) {
        tpos(g, k, u); const a0 = GP[0], a1 = GP[1], a2 = GP[2], a3 = GP[3], a4 = GP[4];
        tpos(gN, k, 0);
        const gx = mix(a0, GP[0], w), gy = mix(a1, GP[1], w), o = mix(a3, GP[3], w);
        A(p, k, gx, gy + sin(t * 7 + k) * 0.012 * ph, mix(a2, GP[2], w), mix(a4, GP[4], w));
        pole(p, k, 0.6, -1, -0.3);
        orient(p, k, 0.1 + (gx - 0.2) * 2, 0.35 + max(0, gy - 1.3) * 3, 1, -0.8 + o * 0.6, mix(-0.7, 1, o), 0.3, 0.85);
      }
      if (carried === PR.wand) { p[arm(1) + A_GRIP] = 0.9; wandInHand(p, st, 0); carried = 0; }
      else if (carried === PR.book) {
        A(p, 0, 0.17, 1.12, 0.28, 0.4); pole(p, 0, 0.5, -1, -0.4); orient(p, 0, -0.4, 0.2, 1, 0, 1, -0.2, 1);
        setProp(p, st, 1, PR.bookOpen, 1, 0, 0.03, 0.035, 0, 0.35, 1, 0.2, 1, -0.35, 1, 0.9);
        carried = 0; if (g === 4) p[P.head] += 0.35 * (1 - w);
      }
      break;
    }
    case I.receive: {
      carried = 0;
      const T = lt; // one shot, then keep reading
      const up = 1 - ss(1.4, 2.2, T), grab = ss(1.0, 1.25, T);
      if (up <= 0.001) { readLetter(p, st, t); break; }
      const ry = letterY(p, st), rz = 0.30;
      A(p, 1, mix(0.10, 0.20, up), mix(ry, 1.86 + sin(t * 3) * 0.015, up), mix(rz, 0.22, up), mix(0.5, mix(0.1, 0.6, grab), up));
      pole(p, 1, mix(0.5, 1, up), -1 + up * 0.6, -0.4);
      orient(p, 1, mix(-0.5, 0, up), mix(0.6, 1, up), mix(0.6, 0.2, up), mix(-0.3, 0, up), mix(0.6, 0.3, up), mix(-0.8, 1, up), 1);
      p[P.shrug + 1] = 0.18 * up;
      const two = 1 - up;
      if (two > 0.01) {
        if (sit) A(p, 0, 0.2, 1.0, 0.25);
        mixA(p, 0, 0.10, ry - 0.01, rz, two, 0.5); mixPole(p, 0, 0.5, -1, -0.4, two); orient(p, 0, -0.5, 0.6, 0.6, -0.3, 0.6, -0.8, two);
      }
      p[P.head] = mix(0.38, -0.6, up); p[P.chest] -= 0.06 * up; p[P.look] = 0.3 * up;
      if (!sit) p[P.root + 1] += 0.015 * up;
      if (T > 1.1) {
        if (up > 0.5) setProp(p, st, 0, PR.letter, 2, 0, 0.06, 0.01, 0, 1, 0, 0, 0, 1);
        else setProp(p, st, 0, PR.letter, 3, 0, 0.03, 0.0, 0, 0.75, 0.66, 0, 0.66, -0.75);
      }
      break;
    }
    case I.shield: {
      carried = 0;
      A(p, 1, 0.24, 1.60 + sin(t * 1.7 + st.ph) * 0.01, 0.24, 0.9); pole(p, 1, 1, -0.8, 0.1); p[P.shrug + 1] = 0.10;
      orient(p, 1, -0.2, 1, 0.5, -1, 0, -0.3, 0.9);
      setProp(p, st, 0, PR.wand, 2, 0, 0, 0, 0.3, 1, -0.12, 0, 0, 1, 1);
      p[P.head] -= 0.15 * pulse(fr(t / 6 + st.ph), 0.1, 0.2, 0.4, 0.5);
      p[P.chest + 2] += 0.04;
      break;
    }
    case I.cower: {
      const deep = st.v1;
      if (!sit) p[P.root + 1] -= (0.07 + deep * 0.08) * (1 - mv * 0.5);
      p[P.spine] += 0.2 + deep * 0.1; p[P.chest] += 0.22; p[P.head] = 0.25 - mv * 0.3; p[P.head + 1] *= 0.3;
      p[P.root] += sin(t * 31 + st.ph) * 0.004 * en; p[P.shrug] = p[P.shrug + 1] = 0.2; p[P.reach] = p[P.reach + 1] = 0.15; p[P.look] = 0.4;
      const k = carried && carried !== PR.book ? 0 : dom;
      A(p, k, -0.04, 1.70, 0.17, 0.4); pole(p, k, 1, 0.1, 0.8); orient(p, k, -1, 0.1, -0.1, 0, -1, -0.3, 1);
      if (!carried) {
        if (deep > 0.5 && mv < 0.5) { A(p, 1 - k, -0.02, 1.66, 0.21, 0.4); pole(p, 1 - k, 1, 0.0, 0.8); orient(p, 1 - k, -1, 0.2, 0, 0, -1, -0.3, 1); }
        else { A(p, 1 - k, 0.02, 1.15, 0.2, 0.8); pole(p, 1 - k, 0.4, -1, -0.3); p[arm(1 - k) + A_ORIENT] = 0; }
      }
      break;
    }
    case I.watch: {
      p[P.head] = -0.08 - st.v1 * 0.35 + nz(t * 0.15, st.seed) * 0.08;
      p[P.head + 1] = nz(t * 0.12, st.seed + 1) * 0.6;
      p[P.chest + 1] += p[P.head + 1] * 0.25; p[P.chest] -= 0.03;
      if (sit) { if (st.atTable) Q.tableIdle(p, st, t, tstyle); }
      else if (!carried && still > 0.5) {
        const s = st.v2;
        if (s < 0.25) idleArms(p, st, t, 2); else if (s < 0.45) idleArms(p, st, t, 3); else if (s < 0.6) { handOnHip(p, 0); handOnHip(p, 1); }
        else if (s < 0.72) { A(p, 1, 0.07, 1.64, 0.16, 0.1); pole(p, 1, 1, -0.2, 0.3); orient(p, 1, -1, 0.1, 0.4, 0, -1, 0, 1); handOnHip(p, 0); }
        else idleArms(p, st, t, s < 0.86 ? 1 : 5);
      }
      break;
    }
    case I.tend: {
      if (carried !== PR.wand) carried = 0;
      let style = st.tendStyle >= 0 ? st.tendStyle : st.indoor ? (st.v1 < 0.55 ? 0 : 1) : (st.v1 < 0.6 ? 2 : 1);
      if (style === 2 && (st.indoor || st.tableSet)) style = 1;
      const f = 0.8 + st.v2 * 0.5;
      p[P.look] = 0.5;
      if (carried === PR.wand) {
        const a = t * 3 * f;
        A(p, 1, 0.18 + cos(a) * 0.06, 1.2 + sin(a) * 0.05, 0.36, 0.9); pole(p, 1, 0.6, -1, -0.3); orient(p, 1, -0.2, -0.2, 1, -1, -0.5, 0, 1);
        wandInHand(p, st, 0); carried = 0; p[P.head] = 0.3; A(p, 0, 0.2, 1.0, 0.2, 0.3); p[arm(0) + A_ORIENT] = 0;
      } else if (sit) {
        const ty = st.atTable ? st.table : p[P.root + 1] + 0.2;
        p[P.spine] += 0.12; p[P.head] = 0.4;
        for (let k = 0; k < 2; k++) { const a = t * 4 * f + k * 2; Am(p, k, 0.10 + cos(a) * 0.03, ty + 0.06 + max(0, sin(a * 0.5)) * 0.04, 0.36 + st.tz + sin(a) * 0.03, 0.55); pole(p, k, 0.7, -0.6, -0.5); orient(p, k, -0.4, -0.4, 1, -0.3, -1, 0, 1); }
      } else if (mv > 0.5) {
        const a = t * 3.2 * f; p[P.spine] += 0.1; p[P.head] = 0.35;
        for (let k = 0; k < 2; k++) { const b = a + k * 1.9; A(p, k, 0.14 + cos(b) * 0.05, 1.02, 0.36 + sin(b) * 0.05, 0.5); pole(p, k, 0.8, -0.5, -0.5); orient(p, k, -0.3, -0.5, 1, -0.2, -1, -0.3, 1); }
      } else if (style === 0) { // stirring
        const a = t * 4.5 * f, y = st.tableSet ? st.table + 0.2 : 1.08;
        p[P.spine] += 0.14; p[P.chest] += 0.1; p[P.head] = 0.35; p[P.chest + 1] = cos(a) * 0.08;
        Am(p, 1, 0.06 + cos(a) * 0.08, y, 0.40 + sin(a) * 0.08, 0.9); pole(p, 1, 0.8, -0.5, -0.5); orient(p, 1, -0.5, -0.3, 1, -1, 0, -0.3, 1);
        Am(p, 0, 0.22, y - 0.14, 0.32, 0.5); pole(p, 0, 0.8, -0.5, -0.5);
        setProp(p, st, 0, PR.ladle, 2, 0, 0, 0, 0.1, -1, 0.25, 0, 0, 1, 1);
      } else if (style === 1) { // bench work
        const a = t * 3.2 * f, y = (st.tableSet ? st.table : 0.93) + 0.05;
        p[P.spine] += 0.16; p[P.chest] += 0.12; p[P.head] = 0.38; p[P.head + 1] = sin(a * 0.3) * 0.15;
        for (let k = 0; k < 2; k++) {
          const b = a + k * 1.9, r = k ? 0.07 : 0.04;
          Am(p, k, 0.13 + cos(b) * r, y + max(0, sin(b * 0.7 + k)) * 0.06, 0.40 + sin(b * 1.3) * r, 0.45 + 0.2 * sin(b));
          pole(p, k, 0.8, -0.5, -0.5); orient(p, k, -0.3, -0.5, 1, -0.2, -1, -0.3, 1);
        }
      } else { // kneeling garden work
        const a = t * 2.6 * f;
        set3(p, P.root, 0, 0.50, -0.08); set3(p, P.rootR, 0.35, 0, 0); set3(p, P.spine, 0.25, sin(a * 0.4) * 0.1, 0); set3(p, P.chest, 0.2, 0, 0); set3(p, P.head, 0.15, 0, 0);
        Lg(p, 0, 0.14, ANKLE_Y, 0.26, 0.2); kpole(p, 0, 0.3, 0.5, 1);
        const l1 = Lg(p, 1, 0.13, 0.13, -0.40, 0.1, 1.0); p[l1 + L_TOE] = 1.0; kpole(p, 1, 0.1, -0.6, 1);
        p[P.spread] = 0.1;
        for (let k = 0; k < 2; k++) { const b = a + k * PI; Am(p, k, 0.13 + sin(b * 0.5) * 0.04, 0.30 + max(0, sin(b)) * 0.12, 0.50 + cos(b) * 0.05, 0.6); pole(p, k, 0.8, 0, -0.6); orient(p, k, -0.2, -1, 0.5, -0.3, -0.4, -1, 0.9); }
      }
      break;
    }
  }

  // keep gesturing hands above a table top
  if (sit && st.atTable && !onFloor) {
    p[P.spine] += st.tz * (tstyle >= 0 ? (id === I.talk ? 0.8 : 0) : 1.2);
    const lim = st.table + 0.04;
    for (let k = 0; k < 2; k++) {
      const a = arm(k);
      if (p[a + A_SPACE] < 0.5 && p[a + 2] > 0.12) { const lo = 0.95 + (lim - p[P.root + 1]) + 0.03 + st.tz; if (p[a + 1] < lo) p[a + 1] = lo; }
    }
  }

  if (carried) {
    if (!sit) carry(p, st, t, carried);
    else if (id === I.idle || id === I.sit || id === I.talk || id === I.listen || id === I.watch || id === I.wait || id === I.walk) {
      if (carried === PR.goblet || carried === PR.letter || carried === PR.wand || carried === PR.quill) { p[arm(1) + A_ORIENT] = 0; carry(p, st, t, carried); }
      else if (carried === PR.book && id !== I.talk && !onFloor) {
        if (st.atTable) setProp(p, st, 1, PR.book, 0, 0, st.table + 0.025, 0.48 + st.tz, 0.3, 0, 1, 1, 0, -0.3);
        else {
          setProp(p, st, 1, PR.book, 0, 0, p[P.root + 1] + 0.125, 0.25, 0, 0, 1, 1, 0, 0);
          for (let k = 0; k < 2; k++) { Am(p, k, 0.09, p[P.root + 1] + 0.175, 0.2, 0.3); pole(p, k, 0.5, -0.3, -1); orient(p, k, -0.4, -0.1, 1, 0, -1, 0, 0.9); }
        }
      }
    }
  }
}

// ------------------------------------------------------------------ lying on the back or side
function lieDown(p, st, t) {
  const h = st.seat;
  p[P.lie] = 1; p[P.ground] = 0; p[P.look] = 0; p[P.eyes] = 1;
  breathe(p, st, t * 0.55, 2.5);
  const g = max(st.girth, 0) * 0.03;
  if (st.tuck) {
    // tucked in under a quilt: only the head is drawn, and the renderer pins it onto the pillow
    const d = st.v3 < 0.5 ? -1 : 1, turn = st.v1 < 0.3 ? (st.v3 - 0.5) * 0.4 : d * (0.45 + st.v4 * 0.6);
    set3(p, P.root, 0, h + 0.07, 0.08);
    set3(p, P.rootR, -PI / 2 + st.tuck[3] * 0.6, 0, 0);
    set3(p, P.spine, 0, 0, 0); set3(p, P.chest, 0, 0, 0);
    p[P.twist] = turn * 0.35;
    set3(p, P.head, 0.18 + st.v2 * 0.12, turn * 0.65, (st.v4 - 0.5) * 0.2);
    for (let k = 0; k < 2; k++) {
      Lg(p, k, 0.11, h + 0.05, 0.08 + 0.78, 0.3, 0.9);
      kpole(p, k, 0.25, 1, 0);
      A(p, k, 0.2, 0.92, 0.0, 0.35); pole(p, k, 1, 0, -0.2);
    }
    return;
  }
  if (st.v1 >= 0.35) {
    set3(p, P.root, 0, h + 0.115 + g, 0.08);
    set3(p, P.rootR, -PI / 2, 0, 0);
    set3(p, P.spine, 0.0, 0, 0); set3(p, P.chest, 0.03, 0, 0);
    set3(p, P.head, 0.2, (st.v3 - 0.5) * 0.9, (st.v4 - 0.5) * 0.2);
    for (let k = 0; k < 2; k++) {
      const bent = k === 0 && st.v4 > 0.65;
      Lg(p, k, 0.11 + (bent ? 0.10 : 0.02), h + 0.085, 0.08 + (bent ? 0.66 : 0.83), 0.35, 0.75);
      kpole(p, k, bent ? 1.2 : 0.25, bent ? 0.5 : 1, 0);
      if (st.v1 > 0.75 || (st.v2 < 0.6 && k === 1)) { A(p, k, 0.03, 1.06 + k * 0.06, 0.165, 0.35); pole(p, k, 1, -0.3, -0.4); orient(p, k, -1, -0.3, 0, 0, 0, -1, 0.9); }
      else { A(p, k, 0.27, 0.90, -0.02, 0.35); pole(p, k, 1, 0, -0.2); }
    }
  } else {
    const d = st.v2 < 0.5 ? 1 : -1; // facing direction along X
    const low = d > 0 ? 0 : 1, high = 1 - low;
    set3(p, P.root, -d * 0.08, h + 0.175 + g, 0.05);
    set3(p, P.rootR, -PI / 2, 0, 0); p[P.twist] = d * 1.45;
    set3(p, P.spine, 0.14, 0, -d * 0.06); set3(p, P.chest, 0.12, 0, -d * 0.04);
    set3(p, P.head, 0.12, 0, d * 0.28);
    for (let k = 0; k < 2; k++) {
      const a = leg(k), isLow = k === low;
      set3(p, a, -d * 0.08 + d * (isLow ? 0.02 : 0.10), h + (isLow ? 0.07 : 0.17), 0.05 + (isLow ? 0.66 : 0.60));
      set3(p, a + 3, d, isLow ? 0.1 : -0.1, 0.1);
      p[a + L_PITCH] = 0.6; p[a + L_YAW] = 0;
    }
    A(p, low, 0.10, 1.42, 0.24, 0.4); pole(p, low, 0.3, -1, 0.6);
    A(p, high, -0.02, 1.12, 0.26, 0.4); pole(p, high, 0.6, -0.6, 0.2);
  }
}

