// Procedural posing for birds.
import { Pose, qEuler, qMul, qAxis, qRot, qSlerp, qFromTo, ik2 } from '../core/rig.js';
import { add, sub, mul, mix3, norm, lerp, smooth, sat } from '../core/util.js';

export const mq = (q) => [q[0], -q[1], -q[2], q[3]];
export const mp = (p) => [-p[0], p[1], p[2]];
const I4 = [0, 0, 0, 1];

export function defaultBirdState() {
  return {
    perch: 0, fold: 0, phase: 0, flap: 0, glide: 0, sweep: 0, flare: 0, bank: 0, legs: 0, grip: 0,
    headYaw: 0, headPitch: 0, headRoll: 0, blink: 0, tail: 0.5, tailPitch: 0, tailYaw: 0,
    crouch: 0, breathe: 0, lean: 0, stretchL: 0, stretchR: 0, bodyPitch: 0, carry: 0,
  };
}
export const perchHeight = (R) => R.stand;
/** Morph weights for the folded-wing corrective shape. */
export const foldMorph = (f) => smooth(0.2, 0.9, f);

/**
 * Pose one wing. s: 0 left, 1 right. attach = bone the wing hangs from; foldBone = bone carrying folded targets.
 * follow: how much the flight frame follows the attach bone's rotation.
 */
export function poseWing(P, R, st, s, attach, foldBone, follow = 1, fold = st.fold) {
  const A = st.flap * (1 - fold), ph = st.phase;
  const bank = s ? -st.bank : st.bank;
  // asymmetric stroke: phase warped so the downstroke is a little longer
  const wph = ph + 0.25 * Math.sin(ph);
  const cyc = Math.cos(wph), vel = -Math.sin(wph); // cyc +1 top ; vel<0 downstroke
  const up = Math.max(0, vel) * A, dn = Math.max(0, -vel) * A;
  // the outer wing trails the shoulder, so the stroke travels outward as a wave
  const lag1 = -Math.sin(wph - 0.2), lag2 = -Math.sin(wph - 0.45);
  const up2 = Math.max(0, lag1) * A;
  const sw = st.sweep || 0, fl = st.flare || 0, amp = st.amp ?? 0.75;
  const elev = 0.08 + (st.glide || 0) + A * (0.15 + amp * cyc) + fl * 0.3 + bank * 0.1 - sw * 0.12;
  const fwd = 0.2 * dn - 0.1 * up + fl * 0.5 - sw * 0.85 + (st.reach || 0);
  const twist = 0.18 * dn - 0.22 * up - 0.4 * fl + bank * 0.12;
  const y0 = -fwd + 0.3 * up, y2 = 0.9 * up2 + 0.6 * sw + 0.05 - 0.1 * fl;
  const q0 = qMul(qMul(qAxis(0, 1, 0, y0), qAxis(0, 0, 1, elev + 0.12 * up)), qAxis(1, 0, 0, twist));
  const elbow = 0.55 * up + 0.15 * sw;
  const q1 = qMul(qMul(q0, qAxis(0, 1, 0, -elbow)), qAxis(0, 0, 1, -0.28 * lag1 * A - 0.04));
  const q2 = qMul(qMul(qMul(q1, qAxis(0, 1, 0, y2)), qAxis(0, 0, 1, -0.5 * lag2 * A - 0.05 + 0.1 * dn - 0.1 * sw)), qAxis(1, 0, 0, 0.16 * dn - 0.22 * up2));

  const aq = P.getQ(attach), fq = P.getQ(foldBone);
  const M = s ? mp : (v) => v, MQ = s ? mq : (q) => q;
  const sh = M(P.xf(attach, M(R.wS)));
  const baseL = MQ(follow >= 1 ? aq : qSlerp(I4, aq, follow));
  const fL = MQ(fq), fP = M(P.getP(foldBone)), fB = R.skel.bind[foldBone];
  const Q0 = qMul(baseL, q0), Q1 = qMul(baseL, q1), Q2 = qMul(baseL, q2);
  const E = add(sh, qRot(Q0, sub(R.wE, R.wS))), W = add(E, qRot(Q1, sub(R.wW, R.wE)));
  const fe = smooth(0, 0.7, fold);
  const put = (b, p, q) => {
    if (fe > 0.001) {
      const F = R.fold.get(b);
      p = mix3(p, add(fP, qRot(fL, sub(F.p, fB))), fe); q = qSlerp(q, qMul(fL, F.q), fe);
    }
    P.place(b + s, M(p), MQ(q));
  };
  put(R.arm0, sh, Q0); put(R.arm1, E, Q1); put(R.arm2, W, Q2);
  for (const G of R.groups) {
    const pq = G.prim ? Q2 : Q1;
    const pos = add(G.prim ? W : E, qRot(pq, sub(G.c, G.prim ? R.wW : R.wE)));
    if (fe >= 0.999) { put(G.b, pos, pq); continue; }
    const t = G.n > 1 ? G.g / (G.n - 1) : 0;
    const ax = norm([-G.d[2], 0, G.d[0]]);
    G.ang ??= Math.atan2(G.d[0], -G.d[2]);
    let lq;
    if (G.prim) {
      // gather the fan toward the hand axis when swept
      let close = 0.4 * up2 * (0.2 + 0.8 * t) - (0.14 * fl + 0.07 * dn) * t;
      if (sw > 0) close = lerp(close, G.ang - lerp(0.12, 0.2, t) - (y0 - elbow + y2), sw);
      const tw = (0.25 * dn - 0.4 * up2) * (0.4 + 0.6 * t);
      const flex = (0.3 * dn - 0.3 * Math.max(0, lag2) * A + 0.05) * (0.3 + 0.7 * t);
      lq = qMul(qMul(qAxis(0, 1, 0, close), qAxis(G.d[0], G.d[1], G.d[2], -tw)), qAxis(ax[0], ax[1], ax[2], flex));
    } else {
      // counter-rotate against the elbow so secondaries keep trailing backward
      let back = 0.22 * up * (1 - 0.3 * t);
      if (sw > 0) back = lerp(back, G.ang - lerp(0.0, 0.12, t) - (y0 - elbow), sw);
      lq = qMul(qAxis(0, 1, 0, back), qAxis(ax[0], ax[1], ax[2], (0.16 * dn - 0.16 * up) * (0.6 + 0.4 * t)));
    }
    put(G.b, pos, qMul(pq, lq));
  }
}

export class BirdPoser {
  constructor(R) { this.R = R; this.pose = new Pose(R.skel); this.morph = [0, 0]; }

  solve(st) {
    const R = this.R, P = this.pose;
    P.reset();
    const perch = st.perch;
    const lift = perch * ((R.perchPitch ?? 1.2) - st.lean - st.crouch * 0.3) + st.flare * 0.7 * (1 - perch) + st.bodyPitch;
    P.rot(R.root, qEuler(0, -lift, 0));
    P.evalBone(R.root); P.evalBone(R.chest);
    const chestQ = P.getQ(R.chest);

    const stab = lerp(0.8, 1, perch), hb0 = R.headBind || 0;
    // desired head orientation in model space, then remove the bind pitch
    const want = -lift * (1 - stab) + (st.look || 0);
    const hq = qMul(qMul(qEuler(0, want, 0), qEuler(st.headYaw, st.headPitch, st.headRoll)), qAxis(1, 0, 0, -hb0));
    const rel = want + lift - hb0; // head pitch relative to chest
    const neckQ = qMul(qMul(qEuler(0, -lift + rel * 0.5, 0), qEuler(st.headYaw * 0.45, st.headPitch * 0.4, st.headRoll * 0.3)), I4);
    // place neck & head explicitly so the head settles into the shoulders when perched
    const nb = R.skel.bind[R.neck], hb = R.skel.bind[R.head];
        let np = P.xf(R.chest, nb);
    const ho = R.headOff || [0, 0, 0], hy = (ho[1] - st.crouch * 0.02) * perch + st.breathe * 0.0015, hz = ho[2] * perch;
    np = add(np, [0, hy * 0.5, hz * 0.5]);
    P.place(R.neck, np, neckQ);
    let hp = add(np, qRot(neckQ, sub(hb, nb)));
    hp = add(hp, [0, hy * 0.5, hz * 0.5]);
    P.place(R.head, hp, hq);
    P.evalBone(R.hips);

    P.rot(R.tail, qEuler(st.tailYaw, st.tailPitch + (R.tailDrop ?? 0.35) * perch - 0.3 * st.flare, st.bank * 0.3));
    P.evalBone(R.tail);
    const tq = qEuler((0.8 - st.tail) * 0.7, 0, 0);
    P.rot(R.tailS, tq); P.rot(R.tailS + 1, mq(tq));
    P.evalBone(R.tailS); P.evalBone(R.tailS + 1);

    const L = R.l1 + R.l2, u = L / 0.12;
    for (let s = 0; s < 2; s++) {
      const sx = s ? -1 : 1;
      const hip = P.xf(R.hips, s ? mp(R.hip) : R.hip);
      const tucked = add(hip, [-sx * 0.008 * u, -0.03 * u + (R.tuckY || 0), -L * 0.8]);
      const carry = add(hip, [-sx * 0.012 * u, -L * 0.62, -L * 0.25]);
      const reach = add(hip, [sx * 0.012 * u, -L * 0.7, L * 0.6]);
      const stand = [sx * (R.hip[0] + 0.004), -R.stand + 0.017 * u, R.footZ ?? 0.03];
      let tgt = mix3(mix3(tucked, carry, st.carry), reach, st.legs);
      tgt = mix3(tgt, stand, perch);
      const ext = Math.max(perch, st.legs, st.carry);
      const pole = norm(mix3([sx * 0.3, -1, 0.3], [sx * 0.25, 0.2, 1], ext));
      const { mid, end } = ik2(hip, tgt, R.l1, R.l2, pole);
      const q1 = qFromTo([0, -1, 0], norm(sub(mid, hip))), q2 = qFromTo([0, -1, 0], norm(sub(end, mid)));
      P.place(R.thigh + s, hip, q1); P.place(R.shin + s, mid, q2);
      const fq = qSlerp(qMul(q2, qEuler(0, 0.6, 0)), qEuler(sx * 0.2, lerp(-0.6, 0.1, perch), 0), Math.max(perch, st.legs));
      P.place(R.foot + s, end, fq);
      P.evalBone(R.toes + s);
      const c = lerp(lerp(1, 0, st.legs), 0.35, perch);
      P.scale(R.toes + s, 1 - c * 0.35, 1 + c * 0.2, 1 - c * 0.45);
    }
    const fL = sat(st.fold - st.stretchL), fR = sat(st.fold - st.stretchR);
    const follow = lerp(0.3, 1, perch);
    poseWing(P, R, st, 0, R.chest, R.root, follow, fL);
    poseWing(P, R, st, 1, R.chest, R.root, follow, fR);
    this.morph[0] = foldMorph(fL); this.morph[1] = foldMorph(fR);
    return P;
  }
}
