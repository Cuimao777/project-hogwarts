// A library of shots shared by the tour and the attract loop. Each builder takes the kit and options
// ({dur, env, mood, ...}) and returns a shot.
import { add, sub, mul, mad, mix, norm, flat, rightOf, rel, bearing, lerp, sat, smooth, smoother, spline, track, timedPath, slerpDir, dist, up } from '../curve.js';
import { bearingTo, NIGHT_LAKE, yawTo, mover, ride, owlPass } from './common.js';
import { HALL_ENV, stageFeast, chase } from './candle_galaxy.js';
import { w, STAIR_ENV, aimTrack, wellCues, stageWell } from './stairs_awaken.js';
import { YEAR_CAM, YEAR_LOOK } from './year.js';

const DAY = { season: 'autumn', day: 1, weather: { base: 'partlycloudy', cloudCover: 0.32 } };
export const day = (time, o = {}) => ({ ...DAY, time, ...o });
export const golden = (time = 16.55, o = {}) => ({ ...DAY, time, weather: { base: 'partlycloudy', cloudCover: 0.3, mist: 0.08 }, tune: { aerial: 0.6, haze: 0.5, fog: 0.6 }, grade: { contrast: 1.14, vibrance: 0.2, temperature: 0.08 }, ...o });
export const night = (o = {}) => ({ ...NIGHT_LAKE, day: 1, moonPhase: 0.5, moon: [170, 30], ...o });
const env = (base, B) => ({ ...base, ...(B.env || {}) });
const fin = (sh, B) => ({ mood: B.mood, ...sh, ...(B.id ? { id: B.id } : {}), ...(B.o || {}) });

/** Plain two-point move with the functions exposed for staging. */
function move(cam, look, dur, ease = 'glide') { return { cam, look, ease, c: mover(cam, dur, ease), l: mover(look, dur, ease) }; }
const rig = (m) => ({ cam: m.cam, look: m.look, ease: m.ease });

// ====================================================================== exteriors
/** The whole castle over the lake in late light. */
export function goldenWide(K, B = {}) {
  const dur = B.dur ?? 5, k = B.reach ?? 1;
  const m = move([[-425, 122, 190], [-425 + 40 * k, 122 - 8 * k, 190 + 40 * k]], [[-15, 122, -30], [-5, 122, -30]], dur);
  return fin({ id: 'golden', dur, env: env(golden(16.6, { water: { waves: 0.7, leaves: 0 } }), B), ...rig(m), fov: 42, preroll: 0.5,
    cues: [owlPass(Math.min(dur * 0.4, 4), m.c, m.l, { r: -1, u: -1.5, f: 14, dir: [1, 0.08, 0.6], speed: 13, scale: 1.8 }),
      owlPass(Math.min(dur * 0.55, 5.2), m.c, m.l, { r: 1, u: 1.5, f: 22, dir: [1, 0.1, 0.6], speed: 12, scale: 1.8, species: 'barn' })] }, B);
}

/** Drifting past the western spires. */
export function spires(K, B = {}) {
  const dur = B.dur ?? 4, k = B.reach ?? 1;
  const m = move([[-32, 198, 78], [-32 + 20 * k, 198 + 4 * k, 78 + 4 * k]], [[18, 190, -20], [24, 191, -20]], dur);
  return fin({ id: 'spires', dur, env: env(golden(16.6), B), ...rig(m), fov: 46, preroll: 0.5,
    cues: [owlPass(dur * 0.5, m.c, m.l, { r: 0, u: -0.5, f: 10, dir: [-1, -0.05, 0.4], speed: 13, scale: 1.6 })] }, B);
}

/** Backlit silhouette from the east, sun on the water. */
export function silhouette(K, B = {}) {
  const dur = B.dur ?? 6, k = B.reach ?? 1;
  const m = move([[560, 88, 330], [560 - 30 * k, 88 + 8 * k, 330 - 40 * k]], [[60, 125, -10], [60, 125, -20]], dur);
  return fin({ id: 'silhouette', dur, env: env({ season: 'summer', day: 1, time: 18.75, weather: { base: 'partlycloudy', cloudCover: 0.3 } }, B), ...rig(m), fov: 42, preroll: 0.5 }, B);
}

export function dawnMist(K, B = {}) {
  const dur = B.dur ?? 8, k = B.reach ?? 1;
  const m = move([[-290, 110, 450], [-290 + 60 * k, 110 - 10 * k, 450 + 10 * k]], [[30, 108, -40], [30, 108, -40]], dur);
  return fin({ id: 'dawn', dur, env: env({ season: 'autumn', day: 1, time: 8.3, weather: 'clear' }, B), ...rig(m), fov: 46, preroll: 0.5 }, B);
}

/** Above the cloud deck. */
export function cloudSea(K, B = {}) {
  const dur = B.dur ?? 8, k = B.reach ?? 1;
  const c0 = [40, 900, 300], f = bearing(212);
  const m = move([c0, mad(c0, f, 90 * k)], [mad(c0, bearing(212, -5), 1000), mad(mad(c0, f, 90 * k), bearing(218, -5), 1000)], dur);
  return fin({ id: 'clouds', dur, env: env({ ...STAIR_ENV, cloudSea: 1 }, B), ...rig(m), fov: 58, preroll: 0.5 }, B);
}

// ====================================================================== the express
function rail(K) {
  const V = K.S.prop('grounds', 'railInfo')?.viaduct ?? 1525;
  const at = (s, o = 0, h = 0) => { const p = K.S.call('grounds', 'railPoint', V + s, o, h); if (p) return [p[0], p[1], p[2]]; const d = [0.51, 0, -0.86]; return [841.5 + d[0] * s - d[2] * o, 65.7 - s * 0.06 + h, 1925.8 + d[2] * s + d[0] * o]; };
  return { V, at };
}

/** The express on the Glen Viaduct. `cam` and `look` are [along, right, up] relative to the locomotive. */
export function express(K, B = {}) {
  const dur = B.dur ?? 5, R = rail(K), v = B.speed ?? 17, s0 = B.s0 ?? -25, pre = 0.5;
  const camK = track(B.cam || [[0, [52, 40, 7]], [dur, [34, 30, 4.5]]]), lookK = track(B.look || [[0, [-20, 0, 0]], [dur, [-14, 0, 1]]]);
  const follow = B.follow ?? 0.6;
  const P = (k, t) => { const q = k(t); return R.at(s0 + v * t * follow + (1 - follow) * v * dur * 0.5 + q[0], q[1], q[2]); };
  return fin({ id: 'express', dur, needs: 'grounds.callTrain', env: env(day(13, { grade: { contrast: 1.1, vibrance: 0.15 } }), B), preroll: pre,
    cam: (t) => P(camK, t), look: (t) => P(lookK, t), fov: B.fov ?? 46,
    setup(s) { s.train({ at: R.V + s0 + 6.5, lead: v * pre, speed: v, direction: 1, whistle: false }); },
    cues: [[B.whistle ?? 0.5, 'train', (s) => { s.sound('train_whistle', { volume: 0.8 }); }]] }, B);
}

/** Close alongside the locomotive. */
export function loco(K, B = {}) {
  const dur = B.dur ?? 3;
  return express(K, { id: 'loco', dur, s0: 30, follow: 1, fov: 44, whistle: 0.2, cam: [[0, [26, 14, 3]], [dur, [14, 13, 3.2]]], look: [[0, [-4, 0, 2.4]], [dur, [-6, 0, 2.6]]], ...B });
}

// ====================================================================== inside the castle
/** The doors of the Great Hall open. */
export function hallDoors(K, B = {}) {
  const dur = B.dur ?? 4;
  const cam = { keys: [[0, [-7.5, 66.1, -78]], [dur * 0.55, [-14.5, 66.4, -78]], [dur, [-21.5, 67.2, -77.2]]], easeIn: false, easeOut: false };
  const look = { keys: [[0, [-30, 67.6, -78]], [dur * 0.55, [-32, 68, -77]], [dur, [-36, 69.5, -66]]], easeIn: false, easeOut: false };
  return fin({ id: 'doors', dur, needs: 'room:great_hall', env: env(HALL_ENV, B), preroll: 1.6, cam, look, fov: [[0, 54], [dur, 62]], candles: 1, sky: 1,
    setup(s) { stageFeast(s); s.crowd('clear', { room: 'entrance_hall' }); s.door('great_hall_doors', false, true); s.door('great_hall_doors', true); },
    cues: [[0, 'doors', (s) => { s.sound('door_open', { rate: 0.7, volume: 0.9 }); s.sound('crowd', { volume: 0.6, delay: 0.4 }); }]] }, B);
}

/** After the letter through the candles and up into the galaxy. */
export function letterRise(K, B = {}) {
  const dur = B.dur ?? 6.5, pre = 1.2, D = 9.5;
  const path = [[-31.5, 69.0, -76], [-33, 69.4, -70], [-35.8, 69.8, -63], [-36, 70.1, -57], [-33, 70.5, -51], [-30.3, 71.2, -45.5], [-30.6, 73.0, -40.5], [-33.3, 76.3, -38], [-34.8, 81, -38.5], [-34, 87, -42], [-33, 94, -47], [-33, 99, -51]];
  const sp = spline(path), C = chase(sp, -pre, D, { back: 2.3, side: 0.45, lift: 0.3 });
  const tOut = B.out ?? 3.6;
  const pOut = C.cam(tOut), vOut = mul(sub(pOut, C.cam(tOut - 0.25)), 4);
  const pEnd = [lerp(pOut[0], -33, 0.6), pOut[1] + 1.2, pOut[2] + 5];
  const camAt = (t) => {
    if (t <= tOut) return C.cam(t);
    const T = dur - tOut, u = sat((t - tOut) / T), u2 = u * u, u3 = u2 * u;
    const h00 = 2 * u3 - 3 * u2 + 1, h10 = u3 - 2 * u2 + u, h01 = -2 * u3 + 3 * u2;
    return [0, 1, 2].map((i) => h00 * pOut[i] + h10 * vOut[i] * T + h01 * pEnd[i]);
  };
  const skyDir = (t) => bearing(lerp(180, 200, smooth(tOut, dur, t)), lerp(66, 76, smooth(tOut, dur, t)));
  const lookAt = (t, s) => {
    const p = s._pos || camAt(t);
    let d = norm(sub(C.look(Math.min(t, tOut + 1)), p));
    if (t > tOut - 0.5) d = slerpDir(d, skyDir(t), smoother(tOut - 0.5, tOut + 2.2, t));
    return mad(p, d, 20);
  };
  return fin({ id: 'galaxy', dur, needs: 'room:great_hall', env: env(HALL_ENV, B), preroll: pre, cam: camAt, look: lookAt,
    fov: [[0, 58], [tOut, 60], [dur, 72]],
    roll: (t) => (t < tOut + 1 ? -C.bank(t) * 10 * (1 - smooth(tOut - 1, tOut + 1, t)) : 0) + 10 * smooth(tOut + 0.5, dur + 2, t),
    candles: [[0, 1], [tOut + 0.8, 1], [dur, 0.6]], sky: 1,
    time: [[0, 20.4], [tOut, 20.42], [dur, 21.2]], exposure: [[0, 0], [tOut, 0], [dur, 0.3]],
    setup(s) { stageFeast(s); s.letter(path, { duration: D, scale: 2.1, intensity: 10 }); },
    cues: [[0.1, 'letter', (s) => { s.sound('whoosh', { volume: 0.4, rate: 1.3 }); s.S.call('halls', 'gust', 0.5, [0, 0.1, 1]); }],
      [tOut + 0.8, 'meteors', (s) => s.meteors({ count: 9, dir: skyDir(dur), tight: 0.28, duration: 1.5, intensity: 7, spread: Math.max(0.8, dur - tOut - 1.2) })]] }, B);
}

/** A short rise through the stair tower. */
export function stairsShort(K, B = {}) {
  const dur = B.dur ?? 6;
  const cam = timedPath(B.cam || [[0, w(-0.6, 8, -5)], [dur * 0.5, w(-0.2, 13, -2.2)], [dur, w(0.2, 19, 0)]], { easeIn: false, easeOut: false });
  const dirAt = aimTrack(B.aim || [[0, w(3, 13, 8.5)], [dur * 0.5, w(-2, 17.5, 8)], [dur, w(-6, 22, 6.5)]], cam);
  const Q = wellCues(cam, dirAt);
  return fin({ id: 'stairs', dur, needs: 'room:stair_well', env: env({ ...STAIR_ENV, time: 13 }, B), preroll: 2.5,
    cam: (t) => cam(t), look: (t, s) => mad(s._pos || cam(t), dirAt(t), 30), fov: 66,
    setup(s) {
      stageWell(s, 600); s.stairs(['grand_3']);
      // the ghost is already under way when we cut in
      const tm = dur * 0.45, c = Q.view(tm, 0.3, -1.1, 6.5), a = Q.view(0, -5, -1.1, 6.5), b = Q.view(dur, 6, -1.1, 6.5);
      const v = dist(a, c) / tm, a0 = mad(a, norm(sub(a, c)), v * 2.2);
      s.ghost({ who: 'ysolde', path: [a0, c, b], snap: false, speed: v * 1.1, once: true });
    },
    cues: [[0.05, 'bell', (s) => s.bell('lesson_end', { strokes: 2 })], [0.1, 'stairs', (s) => s.stairs(['grand_2', 'grand_4'])],
      [dur * 0.3, 'ghost', (s) => s.sound('ghost', { volume: 0.5 })], Q.dive(dur * 0.5, 3, { side: -1 }), [dur * 0.4, (s) => s.stairs(['grand_5'])]] }, B);
}

/** Readers in the sun shafts of the library. */
export function library(K, B = {}) {
  const dur = B.dur ?? 4, k = B.reach ?? 1;
  const m = move(B.cam || [[14.5, 90.3, 30.0], [14.5 + 2.6 * k, 90.2, 30.0 + 0.3 * k]], B.look || [[21, 89.5, 36.2], [22.5, 89.6, 36.4]], dur);
  return fin({ id: 'library', dur, needs: 'room:library', env: env(day(13), B), ...rig(m), fov: B.fov ?? 50, preroll: 0.8,
    setup(s) { s.populate('library', 50, { acts: ['library', 'library', 'read'], focus: [19, 0, 35], spread: 3, cam: m.c(0) }); },
    cues: [[0.6, 'library', (s) => s.sound('page', { volume: 0.5 })], [dur * 0.65, (s) => s.sound('page', { volume: 0.35, rate: 1.1 })]] }, B);
}

const house = (s, h, n, focus, m, o = {}) => s.populate(h + '_common', n, { house: h, focus, cam: m.c(0), avoid: [[m.c(0), 3], [m.c(s.dur), 3]], ...o });
const gry = (x, y, z) => [64 + x, 106 + y, -58 + z], huf = (x, y, z) => [x - 62, y + 56, z + 50], sly = (x, y, z) => [39 + x, -16 + y, 68 + z];
// Ravenclaw's own axes: u runs toward the statue
const RA = ((180 + (360 / 11) * 1.5) * Math.PI) / 180, rav = (u, y, v) => [-128 + Math.cos(RA) * u - Math.sin(RA) * v, 118 + y, -78 + Math.sin(RA) * u + Math.cos(RA) * v];

export function gryffindor(K, B = {}) {
  const dur = B.dur ?? 3.5, k = B.reach ?? 1;
  const m = move(B.cam || [gry(1.6, 1.65, 4.6), gry(1.6 + 1.2 * k, 1.6, 4.6 - 1.4 * k)], B.look || [gry(8, 1.25, -0.2), gry(8.2, 1.25, -0.6)], dur);
  return fin({ id: 'gryffindor', dur, needs: 'room:gryffindor_common', env: env(day(21, { weather: 'clear' }), B), ...rig(m), fov: 54, preroll: 0.8, ambience: { fire: 0.8 },
    setup(s) { house(s, 'gryffindor', 12, gry(7, 0, 0), m, { spread: 2.5 }); } }, B);
}

export function hufflepuff(K, B = {}) {
  const dur = B.dur ?? 3, k = B.reach ?? 1;
  const m = move(B.cam || [huf(-2.4, 1.6, -2.2), huf(-2.4 + 1.0 * k, 1.6, -2.2 + 1.4 * k)], B.look || [huf(7.8, 1.5, 1.6), huf(7.8, 1.5, 1.2)], dur);
  return fin({ id: 'hufflepuff', dur, needs: 'room:hufflepuff_common', env: env(day(13), B), ...rig(m), fov: 56, preroll: 0.8,
    setup(s) { house(s, 'hufflepuff', 14, huf(4, 0, 1), m); } }, B);
}

/** Ravenclaw tower; a sigil is inscribed in the air before the statue. */
export function ravenclaw(K, B = {}) {
  const dur = B.dur ?? 4, k = B.reach ?? 1;
  const m = move(B.cam || [rav(-4.9, 1.6, -1.4), rav(-4.9 + 1.2 * k, 1.75, -1.4 + 1.0 * k)], B.look || [rav(10, 2.5, -0.4), rav(10, 2.9, -0.4)], dur);
  const magic = B.magic !== false;
  return fin({ id: 'ravenclaw', dur, needs: 'room:ravenclaw_common', env: env(day(magic ? 21 : 15, { weather: 'clear' }), B), ...rig(m), fov: 58, preroll: magic ? 0.9 : 0.6,
    setup(s) {
      house(s, 'ravenclaw', 12, rav(3, 0, 0), m, { acts: ['read', 'homework', 'chat'] });
      if (magic) {
        const caster = rav(2.2, 0, B.side ?? 2.3), sig = rav(4.0, 2.6, -1.3);
        const who = (s.S.call('npcs', 'list', { house: 'ravenclaw', year: 6, limit: 1 }) || [])[0];
        s.crowd('lineup', { position: caster, yaw: yawTo(caster, sig), poses: ['cast'], ...(who ? { ids: [who.id ?? who] } : {}) });
        s.cast('runes', { origin: add(mad(caster, flat(sub(sig, caster)), 0.5), [0, 1.45, 0]), target: sig, sigil: 'orrery', size: 1.6, normal: norm(sub(m.c(0), sig)), drawTime: 2.4, duration: 30 });
      }
    },
    cues: magic ? [[0.1, 'runes', (s) => s.sound('magic_chime', { volume: 0.5 })]] : [] }, B);
}

/** Under the lake: the squid glides past the Slytherin windows. */
export function slytherin(K, B = {}) {
  const dur = B.dur ?? 4, k = B.reach ?? 1;
  const m = move(B.cam || [sly(-1.0, 2.1, -2.2), sly(-1.0 + 1.2 * k, 2.2, -2.2 + 2.6 * k)], B.look || [sly(0, 2.5, 12), sly(0.3, 2.6, 12)], dur);
  return fin({ id: 'slytherin', dur, needs: 'room:slytherin_common', env: env(day(B.time ?? 13), B), ...rig(m), fov: B.fov ?? 56, preroll: B.pre ?? 1.8,
    setup(s) {
      house(s, 'slytherin', B.people ?? 12, sly(0, 0, 2), m, { avoid: [[m.c(0), 3.5], [m.c(dur), 3.5], [sly(0, 0, 7), 3]] });
      if (B.squid !== false) s.squid({ mode: 'window', instant: true, side: 1, speed: 4, distance: 5.5, duration: 60, ...(B.squid || {}) });
    },
    cues: B.squid === false ? [] : [[0.3, 'squid', (s) => s.sound('squid', { volume: 0.6 })]] }, B);
}

// ====================================================================== creatures
/** A hippogriff in the paddock considers us, then bows. */
export function hippogriffBow(K, B = {}) {
  const dur = B.dur ?? 3.5, p = K.G(-556, -12, 0);
  const at = (az, d, h) => { const q = K.around(p, az, d); return K.G(q[0], q[2], h); };
  const az = B.az ?? 262;
  const m = move([at(az - 6, 7.6, 1.25), at(az + 6, 6.6, 1.2)], [up(p, 1.35), up(p, 1.15)], dur);
  const f = flat(sub(p, m.c(0)));
  return fin({ id: 'hippogriff', dur, needs: 'creatures.spawn', env: env(day(15), B), ...rig(m), fov: 38, aperture: 2.8, focus: 'look', preroll: 1,
    setup(s) {
      s.clearBeasts('hippogriff', p, 120); s.crowd('clear', { position: p, radius: 60 });
      s.data.h = s.spawn('hippogriff', { position: p, yaw: yawTo(p, m.c(0)) + 0.95, script: 'idle', variant: 0 });
      s.spawn('hippogriff', { position: rel(p, f, 7, 0, 14), yaw: 2.2, script: 'graze', variant: 1 });
      s.spawn('hippogriff', { position: rel(p, f, -8, 0, 18), yaw: 4, script: 'idle', variant: 3 });
    },
    cues: [[B.bow ?? 0.5, 'bow', (s) => { if (!s.act(s.data.h, 'bow')) s.note('bow', false); s.sound('wings', { volume: 0.5, rate: 0.6 }); }]] }, B);
}

/** Air to air with a hippogriff, the castle behind. */
export function hippogriffFlight(K, B = {}) {
  const dur = B.dur ?? 4.5, pre = 1.5;
  const d = bearing(118), p = [-175, 118, 245];
  const path = B.path || [0, 1, 2, 3, 4, 5, 6].map((i) => add(mad(p, d, (i - 1.5) * 40), [0, (i - 1.5) * 4, 0]));
  const r = ride('hippogriff', { off: B.off || [[0, [11, 0.2, 8]], [dur, [11.5, 1.0, 3.5]]], aim: [0, 1.6, 0.3], turn: 1.2 });
  return fin({ id: 'flight', dur, needs: 'creatures.spawn', env: env(day(15, { grade: { contrast: 1.1, vibrance: 0.15 } }), B), ...r, fov: 44, frame: B.frame || [0.28, -0.05], preroll: pre, rush: 0.35,
    setup(s) { s.beastFly('hippogriff', path, { variant: 0, flap: (t) => (t < dur * 0.65 ? 1 : 0) }); },
    cues: [[0.1, 'hippogriff', (s) => { for (let t = 0; t < dur * 0.6; t += 0.67) s.sound('wings', { volume: 0.8, rate: 0.55, delay: t }); }]] }, B);
}

/** Unicorn and foal in a forest glade. */
export function unicorn(K, B = {}) {
  const dur = B.dur ?? 3.5, p = K.G(-1091, -271, 0);
  const at = (az, d, h) => { const q = K.around(p, az, d); return K.G(q[0], q[2], h); };
  const az = B.az ?? 250;
  const c0 = at(az - 7, 9, 1.5), c1 = at(az + 5, 8, 1.5), f = flat(sub(p, c0)), yaw = yawTo(p, c0) + 1.0;
  const m = move([c0, c1], [rel(p, f, -0.7, 1.3, 0), rel(p, f, -0.6, 1.4, 0)], dur);
  return fin({ id: 'unicorn', dur, needs: 'creatures.spawn', env: env(day(13, { weather: { base: 'partlycloudy', cloudCover: 0.25, mist: 0.3 }, tune: { shafts: 1.6 } }), B), ...rig(m), fov: 38, aperture: 2.8, focus: 'look', preroll: 1.2,
    setup(s) {
      s.clearBeasts('unicorn', p, 120);
      s.data.u = s.spawn('unicorn', { position: p, yaw, script: 'graze' });
      s.spawn('unicorn_foal', { position: rel(p, f, B.fr ?? -2.3, 0, -1.3), yaw: yaw - 0.5, script: 'idle' });
    },
    cues: [[0.7, 'unicorn', (s) => { s.act(s.data.u, 'alert'); s.sound('magic_chime', { volume: 0.25, rate: 1.2 }); }]] }, B);
}

// ====================================================================== Quidditch
/** Pitch frame: u along the long axis (east), v across (south), h above the turf. */
export const pitch = (u, v, h) => [560 + u * 0.9 - v * 0.435, 61.8 + h, -470 + u * 0.435 + v * 0.9];
const QENV = day(15, { grade: { contrast: 1.1, vibrance: 0.15 } });

/** A loose formation sweeping along the pitch. dir -1 flies west, toward the castle. */
function formation(u0, v0, h0, speed, dir, n = 10, spread = 1) {
  // [along, across, up]; the pack keeps to the +v side of the leader so a camera on -v stays clear
  const slots = [[0, 0, 0], [-2.5, 3.5, 0.8], [-5.5, 1, -0.9], [-8, 6, 1.4], [-4, 8, -0.4], [-11, 3, 0.3], [-9.5, -1, 1.8], [-14, 7, -1.2], [-7, 12, 2.4], [-17, 2, 2], [-13, 12, 0.5], [-20, 9, 3]];
  return slots.slice(0, n).map(([a, b, c], i) => (t) => {
    const u = u0 + dir * (speed * t + a * spread + Math.sin(t * 0.7 + i * 2.1) * (i ? 1.2 : 0));
    const sw = Math.sin(t * 0.8 + i * 1.7);
    return pitch(u, v0 + b * spread + sw * (i ? 1.0 : 0.4) + Math.sin(t * 0.45) * 3, h0 + c * spread + Math.sin(t * 0.9 + i) * 0.5);
  });
}

export function quidditchWide(K, B = {}) {
  const dur = B.dur ?? 3, pre = 1.5;
  const lines = formation(B.u0 ?? -4, 0, 17, 13, -1, 12, 1.1);
  const m = move(B.cam || [pitch(-28, -12, 12), pitch(-38, -12, 12.5)], B.look || [pitch(-10, 3, 17), pitch(-34, 3, 17.5)], dur);
  return fin({ id: 'quidditch', dur, needs: 'npcs.stage', env: env(QENV, B), ...rig(m), fov: B.fov ?? 50, preroll: pre, ambience: { crowd: 0.9 },
    setup(s) { s.match((t) => lines[2](t), { clock: 20, crowd: 500, lines }); },
    cues: [[0.2, 'quidditch', (s) => s.react('cheer', pitch(0, 0, 10), 140, { duration: 6, force: true })], [dur - 0.8, (s) => s.sound('whoosh', { volume: 0.8 })]] }, B);
}

/** In among the chasers. */
export function quidditchChase(K, B = {}) {
  const dur = B.dur ?? 4, pre = 1.5, v = B.v ?? 13, u0 = B.u0 ?? 28, h0 = 14;
  const lines = formation(u0, 0, h0, v, -1, 12, 1);
  const O = track(B.off || [[0, [1, -8.5, -0.6]], [dur, [-5, -9, 0.2]]]);
  const base = (t, o) => pitch(u0 - v * t - o[0], Math.sin(t * 0.45) * 3 + o[1], h0 + o[2]);
  return fin({ id: 'chase', dur, needs: 'npcs.stage', env: env(QENV, B), preroll: pre, ambience: { crowd: 0.9 }, rush: 0.4,
    cam: (t) => base(t, O(t)), look: (t) => base(t, B.aim || [-4, 1.5, 1.6]), fov: B.fov ?? 50, roll: [[0, -2.5], [dur, 2]],
    setup(s) { s.data.m = s.match((t) => lines[2](t), { clock: 40, crowd: 500, lines }); },
    cues: [[0.3, (s) => s.sound('whoosh', { volume: 0.7 })], [1.2, (s) => s.data.m.pass(2)], [dur * 0.6, (s) => s.sound('whoosh', { volume: 0.6, rate: 1.2 })], [dur * 0.4, (s) => s.sound('cheer', { volume: 0.5 })]] }, B);
}

// ====================================================================== magic
/** The silver heron skims the lake before the lit castle. */
export function patronusLake(K, B = {}) {
  const dur = B.dur ?? 5, pre = 2.2;
  const path = B.path || [[-95, 5.5, 262], [-75, 5.8, 250], [-55, 6.2, 240], [-33, 6.8, 232], [-10, 7.6, 226], [15, 8.6, 222], [45, 10, 220]];
  const r = ride('patronus', { off: B.off || [[0, [8.5, -1.6, 5]], [dur, [9, -1.2, 1.5]]], aim: [0, 0.4, 0.5], turn: 1.2, minY: 1 });
  return fin({ id: 'patronus', dur, needs: 'magic.cast', env: env(night({ moon: [160, 35] }), B), ...r, fov: 50, frame: B.frame || [-0.15, -0.12], preroll: pre,
    setup(s) { s.patronus(path, { flap: 1, scale: 1.6 }); },
    cues: [[0.05, 'patronus', (s) => { s.sound('magic_chime', { volume: 0.7 }); s.sound('whoosh', { volume: 0.4, rate: 0.8, delay: 0.3 }); }]] }, B);
}

// ====================================================================== the turning year
/** Locked frame: from an autumn night, through one last autumn day, into a winter night. */
export function seasons(K, B = {}) {
  const dur = B.dur ?? 5.5, T = (u) => u * dur;
  const cam = B.cam || [-300, 60, 380], look = B.look || [10, 112, -30];
  const rise = K.sun(0, false, 0.64), set = K.sun(0, true, 0.8);
  return fin({ id: 'seasons', dur, env: env({ day: 1, weather: { base: 'partlycloudy', cloudCover: 0.3, mist: 0.1, starBoost: 1.8, moonBoost: 1.3 }, wind: 0.4, moonPhase: 0.5, post: { adaptSpeed: 6 } }, B),
    cam, look, fov: B.fov ?? 50, preroll: 0.5,
    time: [[0, rise - 1.8], [T(0.1), rise - 0.5], [T(0.22), rise + 1.3], [T(0.7), set - 1.3], [T(0.84), set + 0.5], [dur, set + 2.2]],
    interp: { time: 'flow' },
    season: [[0, 0.6], [T(0.32), 0.64], [T(0.6), 0.87], [dur, 0.9]],
    moon: bearing(bearingTo(cam, look) - 22, 20),
    clouds: (t) => [t * 600, t * 200],
    weather: { cloudCover: [[0, 0.15], [T(0.3), 0.3], [T(0.65), 0.4], [dur, 0.65]], snowfall: [[0, 0], [T(0.5), 0], [T(0.75), 0.35], [dur, 0.6]], wind: [[0, 0.3], [dur, 1.1]], overcast: [[0, 0], [T(0.7), 0.05], [dur, 0.35]] },
    water: [[0, { mist: 0.3, ice: 0 }], [T(0.45), { mist: 0.3, ice: 0 }], [T(0.8), { mist: 0.3, ice: 0.6 }]],
    setup(s) { s.guardBirds(); },
    cues: [[0.1, 'seasons', (s) => s.sound('whoosh', { volume: 0.35, rate: 0.5 })]] }, B);
}

// ====================================================================== finale
/** Drawing back over the lake under the Milky Way while one owl flies home. */
export function finale(K, B = {}) {
  const dur = B.dur ?? 7;
  const c0 = B.c0 || [-140, 16, 455], c1 = B.c1 || [-150, 24, 485];
  const cam = timedPath([[0, c0], [dur, c1]], { easeIn: false, easeOut: true });
  const look = timedPath([[0, B.l0 || [15, 150, -20]], [dur, B.l1 || [15, 212, -20]]], { easeIn: false, easeOut: true });
  const winter = B.winter !== false;
  return fin({ id: 'finale', dur, env: env(night({ time: 22.3, moon: [200, 30], ...(winter ? { season: 'winter', snow: 1, water: { ice: 0.25, mist: 0.2, waves: 0.5, leaves: 0 } } : {}), weather: { base: 'starry', cloudCover: 0.06, fog: 0.02, mist: 0.08, wind: 0.08, starBoost: 2.6, moonBoost: 0.7 } }), B),
    cam: (t) => cam(t), look: (t) => look(t), fov: B.fov ?? 62, preroll: 1,
    cues: [
      owlPass(1.1, cam, look, { name: 'homeward', r: 3.4, u: 0.8, f: 7.5, dir: [-0.3, 0.2, 1], target: [-10, 26, 160], speed: 10, scale: 2.0, lead: 1.0, hoot: true, light: B.owlLight ?? 5 }),
      [dur * 0.25, 'meteors', (s) => {
        const c = cam(dur * 0.6), f = norm(sub(look(dur * 0.6), c)), r = rightOf(f);
        for (const sd of [-1, 1]) s.meteors({ count: 5, dir: norm(add(mad(f, r, sd * 0.6), [0, 0.12, 0])), tight: 0.2, duration: 1.6, intensity: 7, spread: dur * 0.5 });
      }],
    ] }, B);
}
