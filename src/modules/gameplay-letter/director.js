// Choreography. evaluate() poses the whole stage for a moment on the canonical timeline.
import { FLOOR, ROOM, WIN, SEAT, STAND, OWL_OUT, OWL_IN, OWL_S, DIS_O, BOAT_AT } from './layout.js';
import { AT, at, locate, DURATION, KNOCKS, MEET, UNMAKE, REVEAL, LAND, OPEN, WRITE, STEPS } from './timeline.js';
import { setSash } from './scene.js';
import { MOON } from './takeover.js';
import { EW, EH, LW, LH } from './envelope.js';
import { M, PI, DEG, clamp, sat, lerp, smooth, smoother, ease, easeOut, sine, win, track, add, sub, mul, mad, norm, cross, dot, mix3, len, dist, wob, catmullRom, lerpA, wrapA, gauss, hashString } from './util.js';

const T = (id, o = 0) => AT[id].t0 + o;
const hash = (n) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

// ---- camera helpers. yaw 0 looks down -Z, positive turns left.
const fwd = (yaw, pitch) => [-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)];
const aimAt = (p, t) => { const d = sub(t, p), l = len(d) || 1; return [Math.atan2(-d[0], -d[2]), Math.asin(clamp(d[1] / l, -1, 1))]; };
function basis(c) { const f = fwd(c.yaw, c.pitch), r = [Math.cos(c.yaw), 0, -Math.sin(c.yaw)], u = cross(r, f); return { f, r, u }; }
/** Frame in front of the camera whose +Z faces the viewer. off = [right, up, forward]. */
function held(c, off, tilt = [0, 0, 0], s = 1) {
  const { f, r, u } = basis(c);
  const p = add(add(mad(c.pos, r, off[0]), mul(u, off[1])), mul(f, off[2]));
  return M.mul(M.basis(r, u, mul(f, -1), p), M.trs([0, 0, 0], tilt, s));
}
/** Build a camera track from [t, pos, target|[yaw,pitch], fov, blur, focus?]. */
function camTrack(keys, o = {}) {
  let prev = null;
  const K = keys.map(([t, p, tg, fov, blur = 0, focus]) => {
    let [y, pi] = tg.length === 2 ? tg : aimAt(p, tg);
    if (prev !== null) y = prev + wrapA(y - prev);
    prev = y;
    const fd = focus ?? (tg.length === 3 ? dist(p, tg) : 50);
    return [t, [p[0], p[1], p[2], y, pi, fov, blur, Math.log(fd)]];
  });
  const tr = track(K, { spline: true, ...o });
  return (t) => { const v = tr(t); return { pos: [v[0], v[1], v[2]], yaw: v[3], pitch: v[4], fov: v[5], blur: Math.max(0, v[6]), focus: Math.exp(v[7]), roll: 0 }; };
}
const mixCam = (a, b, k) => (k <= 0 ? a : k >= 1 ? b : { pos: mix3(a.pos, b.pos, k), yaw: lerpA(a.yaw, b.yaw, k), pitch: lerp(a.pitch, b.pitch, k), fov: lerp(a.fov, b.fov, k), blur: lerp(a.blur, b.blur, k), focus: Math.exp(lerp(Math.log(a.focus), Math.log(b.focus), k)), roll: lerp(a.roll || 0, b.roll || 0, k) });

// owl mannerisms, deterministic in time
function blinkAt(t, seed = 0) {
  const per = 3.7, i = Math.floor(t / per), ph = t - i * per - hash(i + seed) * 2.2;
  const one = (x) => (x < 0 || x > 0.32 ? 0 : Math.sin((x / 0.32) * PI));
  return Math.max(one(ph), hash(i * 3.1 + seed) > 0.7 ? one(ph - 0.4) : 0);
}
function glance(t, per, seed, amp) {
  // saccadic head moves: hold, then snap
  const i = Math.floor(t / per), u = t - i * per;
  const v = (k) => [(hash(k * 1.7 + seed) - 0.5) * 2 * amp[0], (hash(k * 2.3 + seed) - 0.5) * 2 * amp[1], (hash(k * 3.9 + seed) > 0.6 ? (hash(k + seed * 2) - 0.5) * 2 : 0) * amp[2]];
  const a = v(i - 1), b = v(i), k = easeOut(u / 0.35);
  return [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], easeOut(u / 0.6))];
}

export class Director {
  constructor(S, place) {
    this.S = S; this.place = place;
    const bt = S.boat, D = S.room.D;
    this.eyeB = add(BOAT_AT, bt.eye);
    this.perch = add(BOAT_AT, bt.perch);
    const mug = S.room.mug, scr = S.room.screen.pos;
    const owlHead = add(OWL_IN, [0, 0.34 * OWL_S, 0.03]), owlOutHead = add(OWL_OUT, [0, 0.34 * OWL_S, 0]);
    this.owlHead = owlHead;
    const seatLook = add(scr, [0, -0.08, -0.05]);

    // ---------------- room through the unmaking: one unbroken move
    const st2 = [0.52, FLOOR + 1.47, -1.72];      // leaning in toward the owl
    this.st2 = st2;
    const st3 = [0.45, FLOOR + 1.5, -1.35];
    this.st3 = st3;
    const k0 = T('knock'), w0 = T('walk'), m0 = T('meet'), t0 = T('take'), a0 = T('awaken'), u0 = T('unmake'), d0 = T('drift');
    const seat = SEAT;
    const lookWin = aimAt(seat, owlOutHead);
    const holdLook = aimAt(st3, add(DIS_O, [0, 0.10, 0]));
    this.camA = camTrack([
      // open close on the cold coffee, the monitor glowing behind
      [0, add(mug, [0.30, 0.15, 0.10]), add(mug, [-0.03, 0.0, 0.03]), 32, 0.010],
      [6, add(mug, [0.46, 0.22, 0.32]), add(mug, [-0.08, 0.08, 0.14]), 38, 0.007, 0.7],
      [11.5, add(seat, [0.12, 0.03, 0.14]), add(seatLook, [0, 0.0, -0.08]), 48, 0.003],
      [k0, seat, seatLook, 52, 0.0015],
      [k0 + 1.3, seat, seatLook, 52, 0.0015],
      [k0 + 3.6, add(seat, [0.03, 0.01, 0]), [lookWin[0] + 0.16, lookWin[1] + 0.04], 50, 0.002, 2.2],
      [k0 + 7, add(seat, [0.06, 0.02, -0.03]), [lookWin[0] + 0.10, lookWin[1] + 0.03], 44, 0.003, 2.2],
      // rise and cross the room
      [w0 + 1.6, [-0.62, FLOOR + 1.55, -0.95], [lookWin[0] * 0.8, -0.06], 52, 0.001, 2.0],
      [w0 + 3.6, [-0.05, FLOOR + 1.58, -1.15], aimAt([-0.05, FLOOR + 1.58, -1.15], owlOutHead), 50, 0.001, 1.7],
      [w0 + 7, STAND, owlOutHead, 46, 0.004],
      [m0 + 3.0, add(STAND, [0.02, -0.01, -0.08]), owlOutHead, 42, 0.006],
      [m0 + 5.8, add(STAND, [-0.04, 0.0, 0.02]), add(owlOutHead, [0, -0.04, 0.1]), 46, 0.004],
      [m0 + 7.6, add(STAND, [0.0, -0.03, -0.06]), add(owlHead, [0, -0.1, 0]), 44, 0.006],
      [m0 + 10.5, st2, add(owlHead, [0, -0.09, 0.06]), 42, 0.008],
      [m0 + 13.5, st2, add(owlHead, [0, -0.10, 0.06]), 42, 0.008],
      [m0 + 17, add(st2, [0, -0.03, 0.02]), add(owlHead, [0, -0.10, 0.10]), 43, 0.008],
    ]);
    const cEnd = this.camA(m0 + 17);
    // after taking the letter
    const readC = { pos: add(st2, [-0.04, 0, 0.08]), yaw: cEnd.yaw * 0.5 + 0.25, pitch: -0.34 };
    this.readC = readC;
    const E = this.eyeB;
    const mid = [0.55, FLOOR + 1.5, -0.55];
    this.camB = camTrack([
      [t0, cEnd.pos, [cEnd.yaw, cEnd.pitch], cEnd.fov, cEnd.blur, cEnd.focus],
      [t0 + 2.6, readC.pos, [readC.yaw, readC.pitch], 40, 0.012, 0.36],
      [t0 + 7, add(readC.pos, [0, 0, 0.03]), [readC.yaw, readC.pitch + 0.02], 38, 0.012, 0.34],
      [a0 + 4, mix3(readC.pos, st3, 0.6), [holdLook[0], holdLook[1] + 0.04], 44, 0.008, 0.55],
      [a0 + 8, st3, [holdLook[0] + 0.03, holdLook[1] + 0.10], 50, 0.006, 0.7],
      [a0 + 11, add(st3, [0, 0, 0.1]), [0.02, -0.16], 54, 0.004, 1.1],
      // the room comes undone around us
      [u0 + 1.6, add(st3, [0, 0, 0.15]), [0.0, -0.04], 56, 0.003, 2.0],
      [u0 + 4, mix3(st3, mid, 0.6), [0.65, 0.14], 58, 0.002, 2.0],
      [u0 + 7, mid, [1.2, -0.06], 60, 0.0015, 2.4],
      [u0 + 10, add(mid, [0.05, 0, -0.05]), [1.25, -0.16], 60, 0.0015, 2.6],
      [u0 + 13.5, [E[0], FLOOR + 1.45, E[2] + 0.25], [0.35, -0.55], 58, 0.001, 2.2],
      [u0 + 17.5, [E[0], lerp(FLOOR + 1.45, E[1], 0.45), E[2] + 0.1], [0.05, -0.36], 56, 0.001, 3],
      [u0 + 21.5, E, [0.0, -0.10], 54, 0.001, 4],
      [d0, E, [0.0, -0.02], 54, 0.0, 6],
    ]);

    // ---------------- on the lake
    const P = place;
    const cyaw = -P.mid * 0.7;
    // keep the tallest spire inside the frame with a band of water beneath
    const cfov = clamp((P.el * 2.05) / DEG, 40, 54);
    const cpitch = clamp(P.el - ((cfov * DEG) / 2) * 0.74, 0.06, 0.26);
    this.castle = { yaw: cyaw, pitch: cpitch, fov: cfov };
    const r0 = T('reveal'), l0 = T('land'), o0 = T('open'), rd0 = T('read'), z0 = T('rise');
    const perchHead = add(this.perch, [0, 0.36, 0]);
    const toPerch = aimAt(E, perchHead), dPerch = dist(E, perchHead);
    this.lap = { yaw: 0.0, pitch: -0.62 };
    // the letter sits left of centre so the owl on the prow is seen whole beside it;
    // on narrow screens the gaze drops far enough to leave the owl out of frame
    const rr = S.ctx?.renderer, asp = rr?.width && rr?.height ? rr.width / rr.height : 16 / 9;
    const wide = asp > 1.5;
    this.read = wide ? { yaw: toPerch[0] + 0.40 * Math.min(1, asp / 1.75), pitch: toPerch[1] - 0.12 } : { yaw: 0.02, pitch: toPerch[1] - 0.56 };
    const fit = wide ? 1 : Math.max(1, 1.15 / asp);
    this.readOff = (rd) => [wide ? -0.068 * Math.min(1, asp / 1.75) : 0, wide ? -0.008 : 0, lerp(0.465, 0.45, rd) * fit];
    this.camC = camTrack([
      [d0, E, [0.0, -0.02], 54, 0, 6],
      [d0 + 7, E, [cyaw * 0.5, 0.03], 54, 0, 20],
      [r0 + 6, add(E, [0, 0.02, -0.05]), [cyaw, cpitch * 0.8], 54, 0, 200],
      [r0 + 14, add(E, [0, 0.04, -0.12]), [cyaw, cpitch], cfov + 3, 0, 400],
      [r0 + 22, add(E, [0, 0.04, -0.2]), [cyaw, cpitch], cfov, 0, 400],
      [l0 + 3.5, add(E, [0, 0.02, -0.2]), [lerp(cyaw, toPerch[0], 0.6), lerp(cpitch, toPerch[1], 0.6)], 44, 0.0015, 8],
      [l0 + 6.5, add(E, [0, 0.0, -0.25]), [toPerch[0] - 0.03, toPerch[1] + 0.06], 40, 0.004, dPerch],
      [l0 + 7.6, add(E, [0, 0.0, -0.25]), [toPerch[0] - 0.03, toPerch[1] + 0.05], 40, 0.004, dPerch],
      [l0 + 11, add(E, [0, -0.02, -0.15]), [this.lap.yaw, this.lap.pitch], 42, 0.012, 0.42],
      [o0 + 3, add(E, [0, -0.02, -0.15]), [this.lap.yaw, this.lap.pitch + 0.06], 42, 0.012, 0.42],
      [o0 + 8, add(E, [0, 0, -0.15]), [this.read.yaw, this.read.pitch], 42, 0.008, this.readOff(0)[2]],
      [rd0 + 27, add(E, [0, 0, -0.15]), [this.read.yaw, this.read.pitch + 0.01], 41, 0.008, this.readOff(1)[2]],
    ]);
    const c0 = this.camC(rd0 + 27);
    const far = (yaw, pitch) => [yaw, pitch];
    // rise: lift the eyes to the castle, then ascend
    const up = (h, back, side = 0) => [E[0] + side, h, E[2] + back];
    const tgt = (h) => { const d = P.dist; return [-Math.sin(cyaw) * d, h, -Math.cos(cyaw) * d]; };
    this.camD = camTrack([
      [z0, c0.pos, [c0.yaw, c0.pitch], c0.fov, c0.blur, c0.focus],
      [z0 + 5, add(c0.pos, [0, 0.05, 0]), [cyaw, cpitch * 0.85], cfov + 4, 0.0, 300],
      [z0 + 9, up(4.0, 4.0, 0.6), tgt(P.top * 0.36), 52, 0, 400],
      [z0 + 16, up(30, 14, 10), tgt(P.top * 0.40), 54, 0, 500],
      [z0 + 23, up(72, 18, 30), tgt(P.top * 0.70), 56, 0, 600],
      [z0 + 30, up(98, 16, 46), tgt(P.top * 0.78), 56, 0, 600],
    ]);

    // distance travelled by the boat
    this.go0 = u0 + 17;
    const N = Math.ceil((DURATION - this.go0 + 600) * 4);
    this.trav = new Float32Array(N + 1);
    for (let i = 0; i < N; i++) { const t = this.go0 + i / 4; this.trav[i + 1] = this.trav[i] + this.speed(t) / 4; }
    this.evaluate(T('take') - 1e-4, T('take'));
    this.beakAt = this.lastBeak;
  }

  speed(t) {
    const r0 = T('reveal'), l0 = T('land'), z0 = T('rise');
    return 1.3 * smooth(this.go0, this.go0 + 8, t) * (1 + 0.5 * win(t, r0, r0 + 20, 6, 6)) * lerp(1, 0.45, smooth(l0, l0 + 8, t)) * lerp(1, 2.2, smooth(z0, z0 + 10, t));
  }
  travel(t) { const f = clamp((t - this.go0) * 4, 0, this.trav.length - 1.001), i = Math.floor(f); return lerp(this.trav[i], this.trav[i + 1], f - i); }

  camera(t) {
    if (t < T('take')) return this.camA(t);
    if (t < T('drift')) return this.camB(t);
    if (t < T('rise')) return this.camC(t);
    return this.camD(t);
  }

  /**
   * t: canonical time. amb: free-running clock for idle motion. live: {look:[yaw,pitch], walk, extra}
   */
  evaluate(t, amb, live = {}) {
    const S = this.S, st = S.stage, L = S.L, fx = S.fx, owl = S.owl, env = S.env, bt = S.boat;
    const { seg, lt } = locate(t);
    const out = (this.out = { seg: seg.id, lt });
    const k0 = T('knock'), w0 = T('walk'), m0 = T('meet'), t0 = T('take'), a0 = T('awaken'), u0 = T('unmake'), d0 = T('drift'), r0 = T('reveal'), l0 = T('land'), o0 = T('open'), rd0 = T('read'), z0 = T('rise');

    // ------------------------------------------------------------ boat & travel
    const over = live.over || 0;
    const trav = this.travel(t + over);
    out.travel = trav;
    const rock = smooth(u0 + 16, u0 + 23, t);
    const bob = Math.sin(amb * 0.9) * 0.012 * rock, roll = (Math.sin(amb * 0.7 + 1) * 0.012 + Math.sin(amb * 1.3) * 0.004) * rock, pitchB = Math.sin(amb * 0.8 + 2) * 0.006 * rock;
    const landDip = t > l0 + LAND.touch ? Math.exp(-(t - l0 - LAND.touch) * 1.5) * Math.sin((t - l0 - LAND.touch) * 5) * 0.006 : 0;
    const BM = M.mul(M.t(BOAT_AT[0], bob, BOAT_AT[2]), M.rz(roll), M.rx(pitchB - landDip));

    // ------------------------------------------------------------ camera
    let c = { ...this.camera(t) };
    c.pos = c.pos.slice();
    if (live.walk) c = live.walk(c);
    // footsteps
    if (t > w0 && t < w0 + 7 && !live.walk) {
      const w = win(t, w0 + 1.8, w0 + 6.4, 0.6, 0.8), ph = ((t - w0 - STEPS[0]) / 0.7) * PI;
      c.pos[1] += Math.abs(Math.cos(ph)) * 0.018 * w - 0.009 * w; c.roll = Math.sin(ph) * 0.004 * w;
    }
    // breathing
    const still = 1 - smooth(z0 + 4, z0 + 9, t);
    const calm = t > o0 && t < z0 ? 0.4 : 1;
    c.yaw += wob(amb * 0.23, 1) * 0.006 * still * calm; c.pitch += wob(amb * 0.19, 2) * 0.005 * still * calm + Math.sin(amb * 1.4) * 0.0015 * still;
    if (t >= u0 + 16) {
      const k = rock * still;
      const rel = M.pt(BM, sub(c.pos, BOAT_AT));
      c.pos = mix3(c.pos, rel, k); c.roll = (c.roll || 0) + roll * 0.5 * k;
    }
    if (over > 0) { const q = 40 * (1 - Math.exp(-over / 40)); c.pos = add(c.pos, [q * 0.8, q * 0.4, 0]); }
    const base = { ...c };
    if (live.look) { c.yaw += live.look[0]; c.pitch = clamp(c.pitch + live.look[1], -1.4, 1.4); }
    out.cam = c;

    // ------------------------------------------------------------ room state
    const dis = t - (u0 + UNMAKE.dis0);
    const roomOn = t < u0 + UNMAKE.dis0 + fx.maxT + 2;
    const screenK = 1 - smooth(a0 + 1.0, a0 + 2.2, t) ;
    const flick = t > a0 + 0.6 && t < a0 + 2.2 ? 0.75 + 0.25 * Math.sin(t * 40) : 1;
    const lampK = 1 - smoother(a0 + 2.0, a0 + 5.0, t);
    const cityK = 1 - smoother(a0 + 3.5, a0 + 9.5, t);
    const ambK = lerp(1, 0.45, smoother(a0 + 2, a0 + 9, t));
    const outK = smoother(u0 + 4, u0 + 16, t);
    S.roomObj.visible = S.sash.visible = roomOn;
    S.hand.visible = roomOn && dis < 6;
    if (S.hand.visible) { const tick = t < a0 + 3 ? Math.floor(amb) + easeOut(sat((amb % 1) * 8)) : Math.floor(amb - (t - a0 - 3)); S.hand.m = M.mul(S.room.clock.m, M.rz(-(tick % 60) / 60 * PI * 2)); }
    for (const k of ['lamp', 'lampFill']) L[k].I = roomOn ? L[k].base * lampK : 0;
    L.screen.I = roomOn ? L.screen.base * screenK * flick : 0;
    L.win.I = roomOn ? L.win.base * cityK : 0; L.street.I = roomOn ? L.street.base * cityK : 0;
    st.shadows[0].on = L.lamp.I > 0; st.shadows[1].on = L.screen.I > 0; st.shadows[2].on = L.street.I > 0;

    const worldOn = t >= a0 + 9.6;
    out.world = worldOn;
    S.win.dome.visible = !worldOn;
    const dark = worldOn ? 1 - smoother(a0 + 9.8, u0 + 6, t) : 0;

    const rainK = 1 - smooth(a0 + 3, a0 + 9, t);
    S.win.rain = rainK; S.win.on = roomOn && dis < 6;

    // sash and knocks
    const sashA = 1.72 * ease((t - m0 - MEET.sash0) / (MEET.sash1 - MEET.sash0));
    setSash(S, sashA);
    let kt = -1;
    for (const k of KNOCKS) if (t >= k0 + k) kt = t - k0 - k;
    if (live.knockT !== undefined && live.knockT >= 0) kt = live.knockT;
    const g = S.room.glassSash;
    S.win.sash.c = [3.1, OWL_OUT[0] - S.room.hinge[0], OWL_OUT[1] + 0.33, kt > 2 ? -1 : kt];

    st.set('room', lampK, screenK * flick, cityK, 1);
    st.set('city', 2.2 * cityK, 0.08 * cityK, 0.10 * cityK, 0.14 * cityK);
    const warm = smooth(a0 + 5, u0 + 6, t);
    st.set3('ambUp', mix3(mul([0.07, 0.082, 0.105], ambK), [0.08, 0.075, 0.09], warm), outK);
    st.set3('ambDn', mix3(mul([0.04, 0.04, 0.045], ambK), [0.07, 0.05, 0.035], warm));
    st.set3('ambSide', mix3(mul([0.065, 0.075, 0.095], ambK), [0.09, 0.075, 0.07], warm));
    st.set3('dis', DIS_O, dis);
    st.set('dis2', dis > -4 && t < d0 + 12 ? 1 : 0, 0, 1, lampK);
    const curtain = win(t, m0 + MEET.sash0 + 0.5, a0 + 6, 2, 4) * 0.5 + win(t, u0, u0 + 12, 3, 3) * 0.8;

    // outdoor light
    const rev = smooth(r0 + REVEAL.part0, r0 + REVEAL.part1, t);
    // our own key keeps a three-quarter back angle so hull and feathers keep an edge
    const kd = norm([-0.7, 0.5, -0.5]);
    st.set3('keyDir', kd, t > u0 + 14 ? 3 : -1);
    const lift = win(t, u0 + 8, d0 + 4, 5, 6);
    st.set3('keyCol', mul([0.32, 0.40, 0.58], lerp(0.6, 1, rev) + 0.6 * lift));
    st.set3('outUp', mul([0.075, 0.095, 0.15], 1 + 0.8 * lift)); st.set3('outSide', mul([0.05, 0.062, 0.095], 1 + 0.8 * lift)); st.set3('outDn', [0.02, 0.022, 0.03]);
    if (t > u0 + 14) st.orthoShadow(3, add(BOAT_AT, [0, 0.5, -0.3]), mul(kd, -1), 3.2, 8); else if (st.shadows[3]) st.shadows[3].on = false;

    // ------------------------------------------------------------ boat
    const build = sat((t - u0 - UNMAKE.build0) / (UNMAKE.build1 - UNMAKE.build0));
    const lampOn = smooth(u0 + UNMAKE.lamp, u0 + UNMAKE.lamp + 2.0, t);
    bt.obj.visible = build > 0; bt.lantern.visible = build > 0.3;
    bt.obj.m = BM; bt.obj.b[1] = build; bt.lantern.b[1] = sat((build - 0.3) / 0.22);
    // the gold of the unmaking lingers over the water until the lantern takes over
    const after = win(t, u0 + 9, u0 + UNMAKE.lamp + 3, 4, 4);
    const sw = Math.sin(amb * 1.1) * 0.05 + Math.sin(amb * 0.63 + 1) * 0.03;
    bt.lantern.m = M.mul(BM, M.t(bt.hook), M.rz(sw), M.rx(sw * 0.6 + 0.03), M.s(1.25));
    const lp = M.pt(bt.lantern.m, bt.lanternC);
    const fl = 0.93 + 0.05 * Math.sin(amb * 9.1) * Math.sin(amb * 5.3) + 0.03 * wob(amb * 3, 5);
    L.lantern.pos = lp; L.lantern.I = 2.2 * lampOn * fl;
    out.lamp = lp; out.lampK = lampOn * fl;
    st.set('extra', 10, 0.25 * rev, curtain, lampOn);
    st.set('extra2', 1, 0, lerp(1.0, 0.6, smooth(m0, m0 + 4, t)), rainK);

    // ------------------------------------------------------------ owl
    const P = owl.reset();
    let om = null;
    P.breath = Math.sin(amb * 2.2);
    P.blink = blinkAt(amb);
    const lookTo = (pos, yaw, target) => { const d = sub(target, add(pos, [0, 0.36, 0])); return [clamp(wrapA(Math.atan2(d[0], d[2]) - yaw), -1.6, 1.6), clamp(-Math.atan2(d[1], Math.hypot(d[0], d[2])), -0.5, 0.6)]; };
    let carry = false;
    if (t < u0 + 9) {
      carry = t < t0;
      const m = t - m0;
      P.wet = 1 - 0.3 * smooth(MEET.shake0, MEET.shake1, m);
      P.ruffle = 0.15 + 0.5 * win(m, MEET.shake0, MEET.shake1 + 3, 0.3, 2.5);
      let pos = OWL_OUT, yaw = 0;
      if (m > MEET.hop0) {
        const h = sat((m - MEET.hop0) / (MEET.hop1 - MEET.hop0));
        pos = mix3(OWL_OUT, OWL_IN, ease(h)); pos = [pos[0], pos[1] + Math.sin(h * PI) * 0.09, pos[2]];
        P.wingLift = Math.sin(h * PI) * 1.6; P.crouch = gauss(m, MEET.hop0 - 0.1, 0.2) * 0.8 + gauss(m, MEET.hop1 + 0.1, 0.18) * 0.8;
        P.lean = Math.sin(h * PI) * 0.25;
      }
      yaw = lerp(-0.35, -0.42, smooth(MEET.hop0, MEET.hop1, m));
      let [ly, lpi] = lookTo(pos, yaw, c.pos); lpi = Math.max(lpi, -0.12);
      const gl = glance(amb, 2.6, 3, [0.5, 0.15, 0.3]);
      const attend = smooth(w0 + 2, w0 + 5, t);
      P.yaw = lerp(gl[0] - 0.5, ly + gl[0] * 0.15, attend); P.pitch = lerp(gl[1], lpi * 0.8, attend); P.roll = gl[2] * (1 - attend * 0.6);
      // pecks at the glass
      let peck = 0;
      for (const k of KNOCKS) peck = Math.max(peck, gauss(t, k0 + k, 0.09));
      if (live.knockT !== undefined && live.knockT > -0.3 && live.knockT < 0.4) peck = Math.max(peck, gauss(live.knockT, 0, 0.09));
      const near = win(t, k0 - 1, k0 + 6, 0.8, 0.8);
      P.lean += 0.25 * near + peck * 0.2; P.reach = peck; P.pitch += peck * 0.3;
      if (near > 0) { P.yaw = lerp(P.yaw, 0.2, near); pos = add(pos, [0, 0, 0.06 * near]); }
      // shake off the rain
      const shk = win(m, MEET.shake0, MEET.shake1, 0.25, 0.5);
      P.shake = shk; P.shakeT = m; if (shk > 0) { P.blink = Math.max(P.blink, sat(shk * 2)); P.yaw *= 1 - shk; P.roll *= 1 - shk; P.crouch += shk * 0.3; }
      P.puff = win(m, MEET.shake1 - 0.3, MEET.shake1 + 2, 0.4, 1.5) * 0.6;
      // the long look, head tilted
      const tilt = win(m, MEET.tilt, MEET.tilt + 2.6, 0.5, 0.6);
      P.roll += tilt * 0.32; P.yaw += tilt * 0.1;
      P.blink = Math.max(P.blink, gauss(m, MEET.tilt + 1.3, 0.22) > 0.3 ? sat(gauss(m, MEET.tilt + 1.3, 0.22) * 1.3) : 0);
      // offering
      const offer = smooth(MEET.offer, MEET.offer + 1.5, m) * (1 - smooth(t0 + 0.3, t0 + 1.8, t));
      P.lean += offer * 0.15; P.reach += offer * 1.2; P.pitch = lerp(P.pitch, -0.02, offer); P.yaw -= offer * 0.12;
      if (t > t0) {
        // watches the letter, then the rising light, then leaves
        const [ey, ep] = lookTo(pos, yaw, this.envPos || c.pos);
        P.yaw = lerp(ly, ey, 0.6); P.pitch = lerp(lpi, ep, 0.6) - 0.3 * smooth(a0 + 5, u0, t);
        P.roll = 0.25 * win(t, t0 + 2.5, t0 + 6, 0.6, 0.8);
        P.glow = smooth(a0 + 3, a0 + 8, t);
        const f = t - (u0 + UNMAKE.owlOff);
        if (f > -0.6) {
          P.crouch = gauss(f, -0.15, 0.25);
          if (f > 0) {
            const path = [OWL_IN, add(OWL_IN, [0.0, 0.3, -0.7]), add(OWL_IN, [0.5, 0.9, -3]), add(OWL_IN, [2.2, 2.4, -8]), add(OWL_IN, [4, 5, -18])];
            om = this.fly(P, path, sat(f / 6) ** 1.15, f, smooth(0, 0.45, f), yaw, 0);
          }
        }
      }
      om ||= M.trs(pos, yaw, OWL_S);
    } else if (t > r0 + 4 && t < r0 + 16) {
      // a silent pass overhead as the fog opens
      const f = (t - r0 - 4) / 12;
      const path = [[7, 4, 8], [3.5, 3.0, -3], [1.5, 3.6, -16], [-4, 6, -34], [-10, 11, -60]].map((p) => add(p, [BOAT_AT[0], 0, BOAT_AT[2]]));
      P.wet = 0.1; P.rig = 1; om = this.fly(P, path, f, t, 1, null, 0.5);
    } else if (t > l0 - 1) {
      const f = t - l0;
      P.wet = 0.1; P.rig = 1;
      const perch = M.pt(BM, bt.perch);
      const rest = 0.25;
      if (f < LAND.touch) {
        const u = sat((f + 1) / (LAND.touch + 1));
        const path = [[10, 6, -24], [6, 3.6, -13], [2.6, 1.8, -5.5], [0.8, 0.65, -1.8], [0.25, 0.2, -0.6], [0, 0, 0]].map((p) => add(perch, p));
        const e = 1 - (1 - u) ** 1.8;
        om = this.fly(P, path, e, t, 1, null, 0.3, smooth(0.62, 0.97, u), rest);
        P.flap *= 1 - 0.45 * smooth(0.8, 1, u);
      } else {
        const s = f - LAND.touch;
        P.spread = 1 - smooth(0, 0.7, s); P.flap = 0.5 * (1 - smooth(0, 0.5, s)); P.flapPh = t * 16; P.crouch = gauss(s, 0.1, 0.25) * 0.9;
        P.legs = 1 - smooth(0, 0.15, s); P.legsFwd = 1;
        P.ruffle = win(s, 0.6, 2.2, 0.3, 1) * 0.6; P.shake = win(s, 0.9, 1.6, 0.2, 0.3) * 0.35; P.shakeT = s;
        const yaw = rest;
        const [ly, lpi] = lookTo(perch, yaw, c.pos);
        const gl = glance(amb, 3.1, 8, [0.9, 0.2, 0.35]);
        const away = win(t, rd0 + 2, z0 + 2, 1, 1) * 0.4;
        P.yaw = lerp(ly + gl[0] * 0.12, gl[0], away) * smooth(0.3, 1.2, s); P.pitch = lerp(lpi, gl[1], away); P.roll = gl[2] * 0.8 + 0.3 * win(t, z0 + 3, z0 + 7, 0.6, 0.8);
        P.squint = 0.3 * win(t, z0 + 3.5, z0 + 6, 0.5, 0.5);
        om = M.mul(BM, M.trs(bt.perch, yaw, OWL_S * 1.15));
      }
    }
    owl.visible = !!om;
    if (om) owl.update(om);
    if (om && t > l0 && t < l0 + LAND.down0) { const k = smooth(l0 + 0.5, l0 + 2.5, t); c.focus = Math.exp(lerp(Math.log(c.focus), Math.log(dist(c.pos, add(M.pos(om), [0, 0.3, 0]))), k)); }

    // ------------------------------------------------------------ envelope & letter
    env.reset(); const E = env.s;
    let ink = [0, 0, 0, 0], pen = null, penK = 0;
    const inBeak = () => {
      const H = owl.headMatrix(), b = owl.beak();
      const hf = norm([H[8], 0, H[10]]);
      // gripped by one top corner, so it hangs down and aside and leaves the face clear
      const yawE = Math.atan2(hf[0], hf[2]);
      const sway = Math.sin(amb * 1.7) * 0.025 + P.shake * Math.sin(P.shakeT * 30) * 0.1;
      const s = 0.68;
      return M.mul(M.t(b), M.ry(yawE - 0.15), M.rx(-0.36 + sway), M.rz(0.5 + P.roll * 0.3 + sway * 0.5), M.s(s), M.t(-EW / 2 + 0.008, -EH / 2 + 0.006, -0.002));
    };
    const handA = (k = 0) => held(base, [-0.025, -0.008, lerp(0.36, 0.34, k)], [-0.12, 0.12, 0.04]);
    const lowA = M.mul(M.t(DIS_O), M.ry(0.1), M.rx(-0.85));
    if (carry && om) { E.show = true; env.m = inBeak(); E.light = mul([0.07, 0.072, 0.08], lerp(0.6, 1, smooth(w0, m0, t))); this.lastBeak = env.m; }
    else if (t >= t0 && t < u0 + 16) {
      E.show = true;
      const k = ease((t - t0) / 2.4);
      let m = M.blend(this.beakAt, handA(smooth(t0 + 2.6, t0 + 7, t)), k);
      m = M.mul(M.t(0, Math.sin(k * PI) * 0.03, 0), m);
      const down = smoother(a0 + 1, a0 + 6, t);
      m = M.blend(m, M.mul(M.t(0, Math.sin(amb * 1.2) * 0.006, 0), lowA, M.ry(Math.sin(amb * 0.5) * 0.05)), down);
      // drifts along beneath the gaze once the room goes
      const follow = smoother(u0 + 1, u0 + 6, t);
      if (follow > 0) m = M.mul(M.t(0.1 * follow, -0.7 * follow, 0.3 * follow), m);
      E.show = t < u0 + 6;
      env.m = m;
      E.wet = 1 - smooth(a0 + 2, a0 + 8, t);
      E.glow = smooth(a0 + 1.5, a0 + 6, t) * (0.8 + 0.2 * Math.sin(amb * 2));
      E.sealGlow = smooth(t0 + 4, a0 + 3, t) * 0.8;
      E.light = mix3([0.16, 0.16, 0.17], [0.10, 0.08, 0.06], smooth(a0 + 2, a0 + 6, t));
    } else if (t >= l0 + LAND.down0 - 1 && t < o0 + 7) {
      const o = t - o0;
      E.show = true; E.wet = 0;
      const lapM = held(this.camC(l0 + 11), [0.0, -0.01, 0.42], [-0.25, -0.06, -0.05]);
      const up = easeOut((t - l0 - LAND.down0 - 1.2) / 2.2);
      const lapB = M.mul(BM, M.t(mul(BOAT_AT, -1)), lapM, M.t(0.04 * (1 - up), -0.4 * (1 - up), 0), M.rx(-0.5 * (1 - up)));
      E.show = up > 0;
      let m = M.blend(lapB, held(base, [0, -0.04, 0.44], [-0.2, 0, 0]), ease(o / 1.5));
      const away = smoother(OPEN.slide1 - 0.8, OPEN.slide1 + 1.2, o);
      m = M.mul(m, M.t(0.03 * away, -0.55 * away, -0.05 * away), M.rx(-0.6 * away));
      env.m = m; E.show = away < 0.999;
      E.crack = easeOut((o - OPEN.crack) / 0.3); E.open = sat((o - OPEN.flap0) / (OPEN.flap1 - OPEN.flap0));
      E.light = [0.30, 0.24, 0.17]; E.sealGlow = 0.25 + 0.5 * win(o, 0, OPEN.crack + 0.4, 0.8, 0.4); E.glow = 0.12 * win(o, OPEN.flap0, OPEN.slide1, 0.8, 1);
      this.envM = m;
    }
    if (t >= o0 + OPEN.slide0 - 0.3 && t < z0 + 8) {
      const o = t - o0;
      E.sshow = true;
      E.fold2 = 1 - ease((o - OPEN.f2a) / (OPEN.f2b - OPEN.f2a));
      E.fold1 = 1 - ease((o - OPEN.f1a) / (OPEN.f1b - OPEN.f1a));
      const rd = smooth(rd0, rd0 + 27, t);
      const readM = held(base, this.readOff(rd), [-0.14 + Math.sin(amb * 0.7) * 0.01, 0.16, 0.02 + 0.012 * Math.sin(amb * 0.4)]);
      let m = readM;
      if (o < 8) {
        const em = held(this.camC(o0 + 3), [0, -0.04, 0.44], [-0.2, 0, 0]);
        const sl = ease((o - OPEN.slide0) / (OPEN.slide1 - OPEN.slide0));
        const hold = M.blend(em, held(base, [0, -0.04, 0.44], [-0.2, 0, 0]), 1 - smooth(OPEN.slide1 - 0.8, OPEN.slide1 + 0.5, o));
        const inside = M.mul(hold, M.t(0, lerp(-0.004, 0.13, sl), -0.0012));
        m = M.blend(inside, readM, smoother(OPEN.slide1 - 0.5, OPEN.f1b, o));
        const turn = win(o, OPEN.slide1 - 0.4, 8, 1.4, 1.6);
        if (turn > 0) m = M.mul(m, M.t(0, 0, -0.05 * turn), M.ry(-0.35 * turn), M.rx(-0.25 * turn));
      }
      const lower = smoother(z0 + 0.5, z0 + 5, t);
      if (lower > 0) { const rest = M.mul(BM, M.trs([0.02, 0.62, bt.seat[2] - 0.42], [-1.35, 0.1, 0])); m = M.blend(held(this.camC(rd0 + 27), this.readOff(1), [-0.14, 0.16, 0.02]), rest, lower); }
      env.sm = m;
      E.slight = [0.66, 0.46, 0.27]; E.flick = 0.6 + 0.43 * fl;
      E.curl = 1;
      const r = t - rd0;
      ink = WRITE.map(([a, b], i) => { const u = (r - a) / (b - a); if (u > 0 && u < 1) { pen = S.ink.pen(i, u); penK = win(u, 0, 1, 0.06, 0.1); } return u <= 0 ? -1 : u >= 1 ? 1 + (r - b) * 0.5 : u; });
    }
    env.update();
    this.envPos = M.pos(env.m);
    st.set('ink', ...ink);

    // ------------------------------------------------------------ hero lighting
    L.key.I = L.rim.I = L.fill.I = L.magic.I = 0;
    if (t < u0 + 9) {
      const op = om ? M.pos(om) : OWL_IN, vis = smooth(w0, w0 + 5, t) * 0.7 + 0.3;
      const inside = smooth(m0 + MEET.sash0, m0 + MEET.hop1, t);
      // the envelope keeps a gentle share of the same light
      L.key.pos = add(op, [-0.8, 0.7, 0.9]); L.key.col = mix3([0.9, 0.88, 0.9], [1.0, 0.86, 0.7], inside); L.key.I = lerp(0.7, 1.5, inside) * vis * lerp(0.3, 1, lampK); L.key.range = 3;
      L.rim.pos = add(op, [0.7, 0.8, -0.6]); L.rim.col = [0.55, 0.7, 1.0]; L.rim.I = 1.8 * vis * lerp(0.3, 1, cityK); L.rim.range = 3;
      // the owl's own rig: warm key from the lamp side of the room, cool rim from the window
      st.set3('glowCol', norm([-0.85, 0.5, 0.5]), lerp(0.45, 0.95, inside) * lerp(0.6, 1, vis) * lerp(0.3, 1, lampK));
      st.set3('fogCol', norm([0.9, 0.4, -0.45]), 1.4 * lerp(0.6, 1, vis) * lerp(0.3, 1, cityK));
    } else {
      const k = t > l0 ? smooth(l0 + 2, l0 + 6, t) : 0;
      st.set3('glowCol', norm([-0.75, 0.45, 0.6]), lerp(0.12, 0.5, k));
      st.set3('fogCol', norm([0.85, 0.45, -0.4]), lerp(0.7, 0.8, k));
    }
    const mt = t - (a0 + 3.5);
    const magicK = smooth(a0 + 2.5, a0 + 8, t) * (1 - smooth(u0 + 12, u0 + 22, t));
    if (magicK > 0) {
      L.magic.pos = add(DIS_O, [0, 0.25 + 0.6 * smooth(a0 + 6, u0 + 8, t), 0.1]);
      L.magic.I = magicK * lerp(0.2, 2.6, smooth(a0 + 5, u0 + 5, t)) * (0.92 + 0.08 * Math.sin(amb * 3.1));
      L.magic.size = lerp(0.1, 0.8, smooth(a0 + 6, u0 + 6, t));
    }
    if (t > u0 + 12) {
      // soft bounce inside the hull so the timber reads
      L.fill.pos = M.pt(BM, [0.3, 1.6, 0.6 - 1.2 * after * (1 - lampOn)]); L.fill.col = [1.0, 0.72, 0.48]; L.fill.I = Math.max(0.35 * lampOn * (1 - 0.6 * win(t, o0, z0 + 4, 2, 3)), 1.1 * after * (1 - lampOn * 0.7)); L.fill.range = 6;
    }

    // ------------------------------------------------------------ effects
    const moteK = 1 - smooth(u0 + 20, d0 + 6, t);
    st.set3('fx0', this.envPos, mt > 0 && moteK > 0 ? mt : -10);
    const spray = t - (m0 + MEET.shake0);
    const veil = 1 - smooth(u0 + 15, d0 + 1, t);
    st.set('fx1', moteK, roomOn ? lampK : 0, spray, veil);
    st.set3('fx2', add(OWL_IN, [0, 0.25, 0]), trav);
    st.set3('glow', BOAT_AT, magicK * (1 - smooth(u0 + 6, u0 + 12, t)));
    fx.pages = dis > 0 && dis < fx.maxT + 15;
    const part = sine(sat((t - r0 - REVEAL.part0) / (REVEAL.part1 + 4.5 - REVEAL.part0)));
    const fogD = 0.03 * (1 - smooth(0.7, 1, part)) * lerp(0.8, 1, 1 - veil);
    st.set('fog', dark, 1 - smooth(0.02, 0.25, part), Math.tan(this.place.mid * 0.7), after);
    const mist = lerp(1.0, 0.35, part) * (1 - smooth(z0 + 8, z0 + 18, t));
    fx.fog = worldOn && (fogD > 1e-4 || mist > 0.01 || dark > 0);
    st.set('fx3', fogD, part * 0.999, t, mist);
    const fk = 1.1 + 0.45 * lift;
    st.set('fx4', 0.046 * fk, 0.057 * fk, 0.085 * fk, 0.012 + 0.07 * smooth(d0, r0 + 5, t) * (1 - 0.5 * smooth(r0 + 8, r0 + 16, t)));
    if (pen) st.set3('fx5', env.onSheet(pen[0], pen[1]), penK); else st.set('fx5', 0, 0, 0, 0);
    st.set3('fx6', lp, lampOn * fl);
    const lake = smooth(u0 + 10, u0 + 15, t) * lerp(1, 0.35, smooth(r0 + 8, r0 + 20, t)) * (1 - smooth(z0 + 6, z0 + 14, t));
    st.set('fx7', lake, build > 0 && build < 1 ? build : 0, 0.4, -0.8);
    fx.reflMotes = worldOn && t < z0 + 14;
    fx.count = (mt > 0 && moteK > 0 ? 5000 : 0) + (fx.pages ? 7000 : 0) + (lake > 0 ? 180 : 0) + (roomOn ? 300 : 0);

    // ------------------------------------------------------------ grade & exposure
    const G = fx.grade;
    const w = smooth(a0 + 3, u0 + 10, t);
    G.gain = mix3([0.95, 1.0, 1.06], [1.05, 1.0, 0.95], w);
    G.sat = lerp(0.78, 1.0, w);
    G.shadow = mix3([0.92, 1.0, 1.08], [0.96, 0.99, 1.06], w);
    G.vig = lerp(0.35, 0.25, w) + 0.15 * win(t, o0, z0 + 5, 3, 4);
    G.lift = [0, 0, 0];
    // exposure compensation in stops, applied to the world only through camera.exposure
    out.ev = (this.ev ?? 0.15) + 0.7 * lift + 0.15 * win(t, r0 + 4, r0 + 24, 6, 8) - 0.25 * win(t, l0 + 9, z0 + 5, 3, 4);
    out.bloom = lerp(0.07, 0.11, win(t, a0 + 4, d0 + 4, 5, 6));
    out.reveal = rev; out.lights = smooth(r0 + 1, r0 + 11, t); out.amb = smooth(u0 + 10, d0, t);
    out.fade = 1 - smoother(0, 3.5, t);
    out.bars = 0.045;
    out.look = t < k0 ? 0.25 : t < w0 ? 0.5 : t < t0 ? 0.35 : t < a0 ? 0.12 : t < u0 ? 0.3 : t < d0 ? 0.6 : t < l0 + 7 ? 0.7 : t < o0 ? 0.2 : t < z0 ? 0.06 : 0.3 * (1 - smooth(z0, z0 + 3, t));
    return out;
  }


  /** Fly along a path. land 0..1 flares into a landing. */
  fly(P, path, u, t, spread, yaw0, glide, land = 0, restYaw = 0) {
    const p = catmullRom(path, u), q = catmullRom(path, Math.min(1, u + 0.02)), q0 = catmullRom(path, Math.max(0, u - 0.02));
    const d = norm(sub(q, q0));
    let yaw = Math.atan2(d[0], d[2]);
    if (yaw0 !== null) yaw = lerpA(yaw0, yaw, smooth(0, 0.12, u));
    if (land > 0) { const a = path[path.length - 3], b = path[path.length - 1]; yaw = lerpA(yaw, Math.atan2(b[0] - a[0], b[2] - a[2]), smooth(0, 0.3, land)); yaw = lerpA(yaw, restYaw, smooth(0.2, 1, land)); }
    const climb = Math.asin(clamp(d[1], -1, 1));
    const beat = glide > 0 ? 0.35 + 0.65 * smooth(-0.3, 0.5, Math.sin(t * 0.9)) : 1;
    P.spread = spread; P.flap = lerp(beat, 1, land); P.flapPh = t * 15;
    P.bodyPitch = lerp(1.15 - climb * 0.6, 0.15, land) * spread;
    P.legs = spread; P.legsFwd = land; P.glide = 0.1 + land * 0.3;
    P.yaw = 0; P.pitch = 0.1; P.roll = 0; P.lean = 0;
    const q2 = catmullRom(path, Math.min(1, u + 0.08)), d2 = norm(sub(q2, p));
    const bank = clamp(wrapA(Math.atan2(d2[0], d2[2]) - yaw) * 2, -0.5, 0.5) * (1 - smooth(0, 0.3, land));
    const s = yaw0 !== null ? OWL_S : OWL_S * 1.15;
    return M.mul(M.t(p[0], p[1] + Math.sin(P.flapPh) * 0.012 * P.flap, p[2]), M.ry(yaw), M.about([0, 0.15, 0], M.rz(-bank)), M.s(s));
  }
}
