// Generic quadruped rig, procedural gait and posing.
// Bind pose: standing on y=0, facing +Z, +X = left.
import { Skeleton, Pose, qEuler, qMul, qRot, qInv, qAxis, qAlign, qSlerp, qFromTo, ik2 } from '../core/rig.js';
import { add, sub, mul, mad, norm, mix3, dist, len, cross, dot, clamp, sat, lerp, smooth, fract, TAU, PI } from '../core/util.js';

const mx = (p) => [-p[0], p[1], p[2]];
const I4 = [0, 0, 0, 1];

/**
 * def: { pelvis, spine, chest, neck:[..], head, nose, jaw?, ear?, tail:[..], tailTip,
 *        fore:[shoulder, elbow, wrist, fetlock, hoof], hind:[hip, stifle, hock, fetlock, hoof] }
 */
export function quadRig(def) {
  const sk = new Skeleton(), R = { def, skel: sk };
  const mid = def.spine;
  R.root = sk.add('root', null, mid);
  R.chest = sk.add('chest', 'root', mix3(mid, def.chest, 0.5));
  R.pelvis = sk.add('pelvis', 'root', mix3(mid, def.pelvis, 0.5));
  R.neck = def.neck.map((p, i) => sk.add('neck' + i, i ? 'neck' + (i - 1) : 'chest', p));
  R.head = sk.add('head', R.neck.length ? R.neck[R.neck.length - 1] : R.chest, def.head);
  if (def.jaw) R.jaw = sk.add('jaw', 'head', def.jaw);
  if (def.ear) R.ear = sk.pair('ear', 'head', def.ear);
  R.tail = (def.tail || []).map((p, i) => sk.add('tail' + i, i ? 'tail' + (i - 1) : 'pelvis', p));
  R.legs = [];
  const mk = (name, J, front) => {
    const par = front ? R.chest : R.pelvis;
    const b0 = sk.pair(name + '0', par, J[0]), b1 = sk.pair(name + '1', b0, J[1]), b2 = sk.pair(name + '2', b1, J[2]), b3 = sk.pair(name + '3', b2, J[3]);
    for (let s = 0; s < 2; s++) {
      const P = J.map((p) => (s ? mx(p) : p.slice()));
      const L = { name, front, s, sx: s ? -1 : 1, J: P, b: [b0 + s, b1 + s, b2 + s, b3 + s], par,
        l: [dist(P[0], P[1]), dist(P[1], P[2]), dist(P[2], P[3]), dist(P[3], P[4])] };
      L.d = [0, 1, 2, 3].map((i) => norm(sub(P[i + 1], P[i])));
      // bend hint from the bind pose
      const ax = norm(sub(P[2], P[0])), rel = sub(P[1], P[0]);
      let pole = mad(rel, ax, -dot(rel, ax));
      if (len(pole) < L.l[0] * 0.05) pole = [0, 0, front ? -1 : 1];
      L.pole = norm(pole);
      L.reach = L.l[0] + L.l[1] + L.l[2];
      R.legs.push(L);
    }
  };
  mk('fore', def.fore, true); mk('hind', def.hind, false);
  // order: FL FR HL HR
  R.height = def.chest[1]; R.length = dist(def.pelvis, def.chest);
  R.neckLen = 0; const nk = [...def.neck, def.head]; for (let i = 1; i < nk.length; i++) R.neckLen += dist(nk[i - 1], nk[i]);
  R.spineStops = [[def.pelvis[2], R.pelvis], [mid[2], R.root], [def.chest[2], R.chest]];
  return R;
}

export const GAITS = {
  //            offsets FL FR HL HR, duty
  walk:   { off: [0.25, 0.75, 0.0, 0.5], duty: 0.65, lift: 1, bob: 0.5, flex: 0.2 },
  trot:   { off: [0.0, 0.5, 0.5, 0.0], duty: 0.45, lift: 1.5, bob: 1, flex: 0.3 },
  gallop: { off: [0.55, 0.65, 0.0, 0.1], duty: 0.36, lift: 1.9, bob: 1.4, flex: 1 },
  bound:  { off: [0.5, 0.58, 0.0, 0.04], duty: 0.35, lift: 1.6, bob: 2.2, flex: 1.4 },
  pace:   { off: [0.1, 0.6, 0.0, 0.5], duty: 0.6, lift: 1, bob: 0.5, flex: 0.3 },
};

export function quadState() {
  return { phase: 0, move: 0, gait: 0, stride: 1, // gait 0 walk, 1 trot, 2 gallop
    lookYaw: 0, lookPitch: 0, lookRoll: 0, graze: 0, lie: 0, sit: 0, sleep: 0, bow: 0, rear: 0, crouch: 0, alert: 0,
    jaw: 0, earL: 0, earR: 0, earBack: 0, tailUp: 0, tailSwing: 0, tailCurl: 0, t: 0, breathe: 0, turn: 0, blink: 0,
    fly: 0, flap: 0, wphase: 0, fold: 1, sweep: 0, flare: 0, bank: 0, ground: null, paw: 0, stretch: 0, shake: 0, groom: 0 };
}

function gaitAt(R, g) {
  const set = R.def.gaits || ['walk', 'trot', 'gallop'];
  const i = clamp(Math.floor(g), 0, set.length - 1), j = Math.min(set.length - 1, i + 1), u = sat(g - i);
  const A = GAITS[set[i]], B = GAITS[set[j]];
  return { off: A.off.map((o, k) => { let d = B.off[k] - o; d -= Math.round(d); return o + d * u; }), duty: lerp(A.duty, B.duty, u), lift: lerp(A.lift, B.lift, u), bob: lerp(A.bob, B.bob, u), flex: lerp(A.flex, B.flex, u) };
}

/** Distance covered per full gait cycle for a given gait blend. */
export function strideLen(R, g) { const k = R.def.stride || 1; return R.legs[0].reach * lerp(1.5, 3.2, sat(g / 2)) * k; }

export class QuadPoser {
  constructor(R) { this.R = R; this.pose = new Pose(R.skel); this.morph = [0, 0]; }

  solve(st) {
    const R = this.R, D = R.def, P = this.pose, T = D.tune || {};
    P.reset();
    const G = gaitAt(R, st.gait), mv = st.move, ph = st.phase;
    const H = R.legs[0].J[0][1]; // shoulder height
    const cyc = ph * TAU;
    const run = sat(st.gait - 1);
    const stride = strideLen(R, st.gait) * st.stride;
    const lie = st.lie, sit = st.sit, fly = st.fly;

    // ---- trunk
    let y = -H * 0.03 * mv + Math.sin(cyc * (run > 0.5 ? 1 : 2)) * H * 0.018 * G.bob * mv * (T.bob || 1);
    let pitch = Math.sin(cyc + 1.0) * 0.07 * run * mv + (st.pitch || 0);
    let roll = Math.sin(cyc) * 0.025 * mv * (1 - run) + (st.roll || 0);
    let z = 0;
    const flex = Math.sin(cyc) * 0.06 * G.flex * mv * (T.flex || 1);
    y -= H * (T.lieDrop ?? 0.62) * lie;
    y -= H * 0.25 * st.crouch;
    y -= H * (T.sitDrop ?? 0.3) * sit; pitch -= (T.sitPitch ?? 0.7) * sit;
    pitch += (T.bowPitch ?? 0.3) * st.bow; y -= H * 0.12 * st.bow;
    pitch += (T.grazePitch ?? 0.06) * st.graze; y -= H * (T.grazeDrop ?? 0.03) * st.graze;
    pitch -= 0.75 * st.rear; y += H * 0.1 * st.rear; z -= H * 0.25 * st.rear;
    pitch += 0.3 * st.stretch; y -= H * 0.1 * st.stretch;
    if (fly > 0) { y = lerp(y, Math.sin(st.wphase + 1.5) * 0.05 * H * st.flap, fly); pitch = lerp(pitch, (st.pitch || 0) - st.flare * 0.4, fly); }
    roll += (T.lieRoll ?? 0.12) * lie + (T.sleepRoll ?? 0.3) * st.sleep;
    if (st.shake) roll += Math.sin(st.t * 40) * 0.12 * st.shake;
    const br = Math.sin(st.t * (T.breathHz || 1.6)) ;
    P.move(R.root, 0, y + br * H * 0.004, z);
    P.rot(R.root, qEuler(0, pitch, roll));
    const bend = st.turn * 0.25 + (T.curl ?? 0.5) * st.sleep * (st.sleepSide || 1);
    P.rot(R.chest, qEuler(bend * 0.6 + Math.sin(cyc) * 0.03 * mv, flex + (T.chestSit || 0) * sit, 0));
    P.rot(R.pelvis, qEuler(-bend * 0.6 - Math.sin(cyc) * 0.04 * mv, -flex, Math.sin(cyc) * 0.03 * mv));
    P.evaluate(0, R.pelvis + 1);

    // ---- neck & head
    const nN = R.neck.length;
    const nod = Math.sin(cyc * (run > 0.5 ? 1 : 2) + 0.5) * (T.nod ?? 0.04) * mv * (1 + run);
    let nP = (T.neckRest || 0) + nod + (T.graze || 1.2) * st.graze + (T.bowNeck ?? 0.7) * st.bow - 0.15 * st.alert + (T.runNeck ?? 0.3) * run * mv + (T.flyNeck ?? 0.5) * fly
      + (T.lieNeck ?? 0.1) * lie + (T.sleepNeck ?? 0.6) * st.sleep + (T.sitNeck ?? 0.35) * sit + 0.3 * st.crouch + st.lookPitch * 0.5 + (T.groomNeck ?? 0.6) * st.groom;
    let nY = st.lookYaw + (T.sleepYaw ?? 1.6) * st.sleep * (st.sleepSide || 1) + (T.groomYaw ?? 0.8) * st.groom;
    const wsum = nN + 0.8;
    for (let i = 0; i < nN; i++) {
      const w = (T.neckW ? T.neckW[i] : 1 / nN) ;
      P.rot(R.neck[i], qEuler((nY * 0.6) / nN, nP * w, 0));
      if (T.grazeExt && st.graze > 0 && i > 0) { const d = sub(R.skel.bind[R.neck[i]], R.skel.bind[R.neck[i - 1]]); const e = (T.grazeExt * st.graze) / R.neckLen; P.move(R.neck[i], d[0] * e, d[1] * e, d[2] * e); }
      P.evalBone(R.neck[i]);
    }
    // head keeps a steadier attitude
    const comp = (T.headComp ?? 0.6);
    const hp = -nP * comp * (1 - st.graze) + (T.grazeHead ?? -0.5) * st.graze + st.lookPitch * 0.5 - pitch * 0.7 * (1 - fly) + (T.bowHead ?? 0.2) * st.bow + (T.sleepHead ?? 0) * st.sleep + (T.flyHead ?? 0) * fly + Math.sin(st.t * 9) * 0.08 * st.groom;
    const chew = st.graze > 0.5 || st.chew ? Math.sin(st.t * 7) * 0.5 + 0.5 : 0;
    P.rot(R.head, qEuler(nY * (nN ? 0.4 : 1), hp + chew * 0.02, st.lookRoll + (T.sleepHeadRoll ?? 0.3) * st.sleep));
    P.evalBone(R.head);
    if (R.jaw !== undefined) { P.rot(R.jaw, qEuler(chew * 0.04 * Math.sin(st.t * 3.5), st.jaw * 0.4 + chew * 0.06, 0)); P.evalBone(R.jaw); }
    if (R.ear !== undefined) for (let s = 0; s < 2; s++) {
      const sx = s ? -1 : 1, tw = s ? st.earR : st.earL, back = sat(st.earBack + run * mv * 0.6 + fly * 0.8 + st.sleep * 0.4);
      P.rot(R.ear + s, qEuler(sx * (tw + back * 0.6), -back * (T.earFlat ?? 0.8) + st.alert * 0.15, -sx * (back * 0.3 + (T.earOut || 0))));
      P.evalBone(R.ear + s);
    }

    // ---- tail
    const nT = R.tail.length;
    for (let i = 0; i < nT; i++) {
      const u = nT > 1 ? i / (nT - 1) : 0;
      const sw = (Math.sin(st.t * (T.tailHz || 1.3) - i * 0.7) * (T.tailSway ?? 0.08) + st.tailSwing * Math.sin(st.t * 5 - i * 0.8) * 0.3 + Math.sin(cyc - i * 0.6) * 0.08 * mv) * (i ? 1 : 0.7);
      const up = (i === 0 ? (T.tailRest || 0) + st.tailUp * (T.tailUp ?? 0.8) + (T.tailRun ?? 0.4) * run * mv + (T.tailFly ?? 0.8) * fly - pitch * 0.5 : (T.tailCurl || 0) + st.tailUp * (T.tailUpCurl || 0)) ;
      const curl = ((T.tailLie ?? 0.5) * Math.max(lie * (T.tailLieK ?? 1), sit * (T.tailSit ?? 0)) + st.tailCurl) ;
      const flut = fly * Math.sin(st.t * 6 - i) * 0.06;
      // +pitch about X raises a backward-pointing tail
      let q = qEuler(sw / Math.max(1, nT * 0.5) - st.turn * 0.15 + curl + (i === 0 ? 0 : 0), up + flut + (i === 0 ? (T.tailLieUp || 0) * Math.max(lie, sit) : 0), 0);
      P.rot(R.tail[i], q); P.evalBone(R.tail[i]);
    }

    // ---- legs
    for (let i = 0; i < 4; i++) this.leg(R.legs[i], i, st, G, stride, H);
    if (R.extra) R.extra(this, st);
    return P;
  }

  leg(L, i, st, G, stride, H) {
    const R = this.R, D = R.def, T = D.tune || {}, P = this.pose;
    const pq = P.getQ(L.par);
    const hip = P.xf(L.par, L.J[0]);
    const home = L.J[4];
    let fx = home[0], fy = 0, fz = home[2];
    if (st.ground) fy = st.ground[i] || 0;
    // gait cycle
    const lp = fract(st.phase + G.off[i]);
    const span = stride * G.duty * st.move;
    let swing = 0, lift = 0, push = 0;
    if (st.move > 0.001) {
      if (lp < G.duty) { const u = lp / G.duty; fz += span * (0.5 - u); push = smooth(0.7, 1, u) * 0.5; }
      else { const u = (lp - G.duty) / (1 - G.duty); const e = u * u * (3 - 2 * u); fz += span * (e - 0.5); swing = Math.sin(u * PI); lift = swing; push = Math.max(swing, (1 - u) * 0.5) * (1 - smooth(0.6, 1, u) * 0.6); }
      fz += (L.front ? 0.05 : -0.02) * H * st.move * (T.reachK || 1) * 0;
    }
    lift *= H * (T.lift ?? 0.13) * G.lift * Math.min(1, st.move * 1.5) * (L.front ? 1 : 0.8);
    push *= Math.min(1, st.move * 1.5);
    fy += lift;
    let fold = push * (L.front ? (T.foldF ?? 1.3) : (T.foldH ?? 0.7)) * (0.55 + 0.3 * G.lift);

    // static pose adjustments of the foot target
    if (L.front) {
      fz += (i === 0 ? 0.12 : -0.06) * H * st.graze * (T.grazeSplit ?? 1);
      if (st.paw && i === 1) { const c = Math.sin(st.t * 6); fz += H * (0.15 + 0.12 * c) * st.paw; fy += H * 0.12 * Math.max(0, Math.cos(st.t * 6)) * st.paw; fold += 0.6 * st.paw; }
      fz += H * 0.45 * st.stretch;
      fz -= H * (T.sitF ?? 0.05) * st.sit;
    } else fz += H * (T.sitH ?? 0.35) * st.sit;

    // cannon direction: rotate the bind direction about X
    let target = [fx, fy + home[1], fz];
    let d3 = L.d[3], d2 = L.d[2];
    // body-relative overrides
    const rel = (o) => add(hip, qRot(pq, [o[0] * L.sx * H, o[1] * H, o[2] * H]));
    let free = 0; // 0 = hoof planted flat
    const over = (w, tgt, f) => { if (w <= 0) return; target = mix3(target, tgt, w); fold = lerp(fold, f, w); free = Math.max(free, w); };

    if (st.lie > 0) {
      const o = L.front ? (T.lieF || [0.02, 0, 0.12]) : (T.lieH || [0.12, 0, 0.3]);
      const tgt = [hip[0] + o[0] * L.sx * H, home[1] + o[1] * H, hip[2] + o[2] * H];
      const f = L.front ? (T.lieFoldF ?? 2.6) : (T.lieFoldH ?? -1.3);
      target = mix3(target, tgt, st.lie); fold = lerp(fold, f, st.lie); free = Math.max(free, st.lie * (T.lieFree ?? 1));
    }
    if (st.sit > 0 && !L.front) fold = lerp(fold, T.sitFold ?? -1.4, st.sit);
    if (st.bow > 0 && L.front) {
      if (i === 1) { target = mix3(target, [fx, home[1] + 0.02 * H, fz - 0.25 * H], st.bow); fold = lerp(fold, 1.9, st.bow); free = Math.max(free, st.bow); }
      else fz = 0, target = mix3(target, [fx, home[1], home[2] + 0.4 * H], st.bow);
    }
    if (st.rear > 0 && L.front) over(st.rear, rel([0, -0.45 + 0.08 * Math.sin(st.t * 8 + i * 2), 0.3]), 1.6);
    if (st.groom > 0 && i === 0 && T.groomPaw) over(st.groom, rel([-0.1, -0.1, 0.45]), 1.2);
    if (st.fly > 0) {
      const o = L.front ? (T.flyF || [0, -0.36, 0.05]) : (T.flyH || [0.02, -0.42, -0.62]);
      const ext = L.front ? [0, -0.85, 0.35] : [0, -0.95, 0.1];
      const sw = Math.sin(st.wphase + (L.front ? 0 : 1)) * 0.03;
      over(st.fly, rel(mix3([o[0], o[1] + sw, o[2]], ext, st.flare)), lerp(L.front ? (T.flyFoldF ?? 2.5) : (T.flyFoldH ?? 1.2), 0.1, st.flare));
    }

    // solve: orient cannon, then 2-bone IK to its top
    const base = free > 0 ? qSlerp(I4, pq, free) : I4;
    // positive fold swings the lower end backward (rotation about +X by +a moves -Y toward -Z)
    let a2 = fold * (L.front ? 1 : 1);
    if (!L.front && free < 0.5) a2 = fold + clamp((target[2] - hip[2]) / H, -0.6, 0.6) * -0.5;
    if (L.front && free < 0.5) a2 = fold + clamp((target[2] - hip[2]) / H, -0.6, 0.6) * -0.35 * (1 - push);
    const qc = qMul(base, qAxis(1, 0, 0, a2));
    const qf = qMul(base, qAxis(1, 0, 0, a2 * lerp(0.9, 1.1, free) * (free > 0 ? 1 : sat(push * 1.5 + Math.abs(fold) * 0.5))));
    d2 = qRot(qc, L.d[2]); d3 = qRot(qf, L.d[3]);
    const fet = mad(target, d3, -L.l[3]);
    let top = mad(fet, d2, -L.l[2]);
    let pole = qRot(pq, L.pole);
    if (st.lie > 0 && !L.front) pole = norm(add(pole, [L.sx * 0.8 * st.lie, 0, 0]));
    const ik = ik2(hip, top, L.l[0], L.l[1], pole);
    const side = qRot(pq, [1, 0, 0]);
    const al = (k, dir) => qAlign(L.d[k], [1, 0, 0], dir, side);
    const tuck = L.front ? T.tuckF : T.tuckH;
    if (tuck && st.fly > 0) {
      // explicit per-segment directions for legs folded away in flight
      const w = smooth(0, 1, st.fly) * (1 - st.flare);
      const sw = Math.sin(st.wphase + (L.front ? 0 : 1)) * 0.04 * st.flap;
      const cur = [norm(sub(ik.mid, hip)), norm(sub(ik.end, ik.mid)), d2, d3];
      let p = hip;
      for (let k = 0; k < 4; k++) {
        const t = tuck[k], want = qRot(pq, norm([t[0] * L.sx, t[1] + sw, t[2]]));
        const d = norm(mix3(cur[k], want, w));
        P.place(L.b[k], p, al(k, d));
        p = mad(p, d, L.l[k]);
      }
      return;
    }
    // keep roll consistent: qAlign with the lateral axis as 'up'
    const e1 = ik.end, f2 = mad(e1, d2, L.l[2]);
    P.place(L.b[0], hip, al(0, sub(ik.mid, hip)));
    P.place(L.b[1], ik.mid, al(1, sub(e1, ik.mid)));
    P.place(L.b[2], e1, al(2, d2));
    P.place(L.b[3], f2, al(3, d3));
  }
}
