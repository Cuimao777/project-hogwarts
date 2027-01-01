// IV. Awakening of the Moving Stairs. One continuous rise up the Tower of Stairs and out above the clouds.
import { add, sub, mad, mix, mul, norm, flat, rightOf, bearing, lerp, smooth, smoother, track, timedPath, slerpDir, DEG } from '../curve.js';
import { bearingTo, angleDiff } from './common.js';

export const w = (x, y, z) => [18 + x, 64 + y, -20 + z];
export const STAIR_ENV = { time: 15.75, season: 'autumn', day: 1, weather: { base: 'cloudy', cloudCover: 0.4, overcast: 0.05 } };

/** Up the well in well-local metres, keeping to the clear channel except for one excursion to the great portraits on the south wall. */
const RISE = [
  [0, [-2, 2.5, -8]],
  [4, [-1, 6, -6]],
  [8, [0, 12, -2.5]],
  [11.5, [0, 18, 0]],
  [15, [1, 26, -1]],
  [18, [2, 34, -2]],
  [20.5, [3, 42, -3]],
  [22.3, [2, 49, 1]],
  [23.8, [0.5, 55.5, 6.5]],
  [26.5, [0.5, 57.8, 7.5]],
  [28, [0, 64, 6]],
  [29.3, [0, 73, 4]],
  [30.4, [0.5, 82, 5]],
  [31.3, [0, 90, 8]],
  [31.9, [0, 94.5, 13]],
];

/** Smoothly interpolated view direction from keys [t, target | [yaw, pitch]]. */
export function aimTrack(keys, cam) {
  const A = [];
  let prev = null;
  for (const [t, v] of keys) {
    let az, el;
    if (v.length === 2) [az, el] = v;
    else { const p = cam(t), d = sub(v, p); az = bearingTo(p, v); el = Math.atan2(d[1], Math.hypot(d[0], d[2])) / DEG; }
    if (prev !== null) az = prev + angleDiff(prev, az);
    prev = az; A.push([t, [az, el]]);
  }
  const tr = track(A);
  return (t) => { const a = tr(t); return bearing(a[0], a[1]); };
}

/** Shared staging helpers bound to a camera function. */
export function wellCues(cam, dirAt) {
  const view = (t, r, u, f) => mad(add(mad(cam(t), dirAt(t), f), [0, u, 0]), rightOf(dirAt(t)), r);
  const clampW = (p) => [Math.min(31, Math.max(5, p[0])), Math.min(163, Math.max(66, p[1])), Math.min(-7, Math.max(-33, p[2]))];
  return {
    view,
    // crosses the middle of the frame `mid` seconds after the cue, climbing with the camera
    ghost: (t, who, side = 1, f = 7, span = 8, mid = 2.8) => [t, 'ghost', (s) => {
      const at = (k, x) => view(t + k, x * side, -1.1, f);
      const a = at(0, -span), c = at(mid, 0), b = at(mid * 2, span);
      s.ghost({ who, path: [a, c, b], snap: false, speed: (Math.hypot(c[0] - a[0], c[1] - a[1], c[2] - a[2]) / mid) * 1.15, once: true });
      s.sound('ghost', { volume: 0.5, delay: mid * 0.5 });
    }],
    dive: (t, n = 1, o = {}) => [t, 'owls', (s) => {
      for (let i = 0; i < n; i++) {
        const lead = 1.3 + i * 0.6, tt = t + lead, sp = 7;
        const c = clampW(view(tt, (o.r ?? 0) + [0, 1.2, -1.2, 2][i % 4], [0, 0.8, -0.6, 0.4][i % 4], (o.f ?? 6) + i * 1.2));
        const F = flat(dirAt(tt)), R = rightOf(F);
        // a swooping diagonal across the frame keeps the wings open
        const d = norm(add(add([0, -0.5, 0], mul(R, o.side ?? 1)), mul(F, -0.25)));
        s.owl({ spawn: true, species: ['snowy', 'barn', 'snowy', 'eagle'][i % 4], near: c, dir: d, target: clampW(mad(c, d, 14)), speed: sp, lead: sp * lead, scale: 2.1 });
      }
    }],
  };
}

export function stageWell(s, n = 800) {
  s.S.call('stairs', 'reset'); s.S.call('stairs', 'reset');
  return s.crowd('class_change', { count: n, seed: 'stairs' });
}

export function stairRise(K, B = {}) {
  const tExit = 31.9, fly = 7.6, dur = tExit + fly;
  const out = [
    [tExit + 0.8, w(0, 96, 26)],
    [tExit + 1.8, w(3, 118, 70)],
    [tExit + 3.1, w(5, 260, 170)],
    [tExit + 4.4, w(0, 560, 290)],
    [tExit + 5.7, w(-20, 760, 390)],
    [dur, w(-60, 820, 470)],
  ];
  const cam = timedPath([...RISE.map(([t, p]) => [t, w(...p)]), ...out], { easeIn: true, easeOut: true });
  const dirAt = aimTrack([
    [0, [150, 64]], [1.6, [155, 56]],
    [4.5, w(4, 11, 6)], [8, w(3, 15, 9)], [11.5, w(-6, 21, 7)],
    [15, w(-5, 29, 6)], [18, w(-8, 37, 4)], [20.5, w(-7, 43, -6)],
    [22.3, [230, 22]], [24, w(0.5, 57, 15)], [26.5, w(0.8, 57.6, 15)],
    [28.5, [180, 40]], [30.2, [180, 34]], [31.2, [180, 16]], [tExit, [180, 6]],
    [tExit + 2.3, [182, 30]], [tExit + 4.2, [195, 16]], [tExit + 6.1, [212, -3]], [dur, [218, -5]],
  ], cam);
  const Q = wellCues(cam, dirAt);

  return {
    id: B.id || 'ascent', dur, env: { ...STAIR_ENV, ...(B.env || {}) }, preroll: 2, mood: B.mood, maxFF: 45,
    cam: (t) => cam(t), look: (t, s) => mad(s._pos || cam(t), dirAt(t), 30),
    fov: [[0, 74], [8, 68], [21, 68], [24, 52], [26.5, 52], [28.5, 72], [tExit, 72], [dur, 60]],
    cloudSea: [[0, 0], [22, 0], [29, 1]],
    rush: [[0, 0], [27, 0], [tExit, 0.5], [tExit + 4, 0.8], [dur, 0.1]],
    exposure: B.exposure ?? 0,
    setup(s) { stageWell(s); },
    cues: [
      [0.4, 'bell', (s) => s.bell('lesson_end', { strokes: 3 })],
      [1.2, 'stairs', (s) => s.stairs(['grand_1'])],
      [2.5, (s) => s.stairs(['grand_2'])],
      [5, (s) => s.stairs(['sweep_3'])],
      [7.5, (s) => s.stairs(['grand_3'])],
      Q.ghost(8.0, 'ysolde', 1, 6.5, 6),
      [10.5, (s) => s.stairs(['grand_4'])],
      Q.dive(11.5, 3),
      [13, (s) => s.stairs(['grand_5'])],
      Q.ghost(13.6, 'wren', -1, 6.5, 6),
      [15.5, (s) => s.stairs(['grand_6', 'sweep_6'])],
      Q.dive(17.2, 3, { r: 0.5, f: 6, side: -1 }),
      [17.5, (s) => s.stairs(['grand_8'])],
      [22.5, 'portraits', (s) => s.portraits(0.45)],
      [23.3, (s) => s.visit(w(0.5, 57, 15), 4)],
      [24.6, (s) => s.visit(w(0.5, 57, 15), 4)],
      [27, 'climb', { mood: 'wonder' }],
      [tExit + 3.3, 'clouds', { mood: 'reveal' }],
    ],
  };
}

export const stairsAwaken = {
  id: 'stairs_awaken', title: 'Awakening of the Moving Stairs', titleZh: '魔法楼梯的觉醒', kind: 'spectacle', duration: 39.5, needs: 'room:stair_well',
  description: 'The bell rings, the great stairs swing, and the camera rises through the tower and out above the clouds.',
  build: (K) => ({ fadeIn: 1.0, fadeOut: 1.6, mood: 'exploration', shots: [stairRise(K)] }),
};
