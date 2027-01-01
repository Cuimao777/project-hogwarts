// Gentler pieces that sit between the spectacles in the attract loop.
import { mad, timedPath, orbit } from '../curve.js';
import { mover, owlPass } from './common.js';
import * as S from './shots.js';
import { HALL_ENV, stageFeast } from './candle_galaxy.js';
import { w, STAIR_ENV, aimTrack, stageWell, wellCues } from './stairs_awaken.js';

const DIP = 0.7;
const soft = (list) => list.map((sh, i) => ({ optional: true, ...sh, fadeIn: i ? DIP : 0, fadeOut: i < list.length - 1 ? DIP : 0 }));
const piece = (id, title, titleZh, duration, mood, build, o = {}) => ({ id, title, titleZh, kind: 'ambient', hidden: true, duration, ...o, build: (K) => ({ fadeIn: 1.2, fadeOut: 1.2, mood, letterbox: 2.2, shots: soft(build(K)) }) });

function drift(id, dur, env, cam, look, fov, o = {}) {
  const { owls, ...rest } = o;
  const c = mover(cam, dur, 'glide'), l = mover(look, dur, 'glide');
  const cues = (owls || []).map(([t, q]) => owlPass(t, c, l, q));
  return { id, dur, env, cam, look, fov, ease: 'glide', preroll: 0.3, cues, ...rest };
}

const gry = (x, y, z) => [64 + x, 106 + y, -58 + z], huf = (x, y, z) => [x - 62, y + 56, z + 50], sly = (x, y, z) => [39 + x, -16 + y, 68 + z];
const RA = ((180 + (360 / 11) * 1.5) * Math.PI) / 180, rav = (u, y, v) => [-128 + Math.cos(RA) * u - Math.sin(RA) * v, 118 + y, -78 + Math.sin(RA) * u + Math.cos(RA) * v];

export const evening = piece('amb_evening', 'Evening over the Lake', '湖上黄昏', 48, 'exploration', (K) => [
  drift('over_the_lake', 18, S.golden(16.5, { water: { waves: 0.7, leaves: 0 } }), orbit([-10, 0, -30], { r: 480, r1: 430, a0: 238, a1: 226, h: 118, h1: 100 }), [[-10, 122, -30], [0, 124, -30]], 44,
    { owls: [[9, { r: 0, u: -1.5, f: 16, dir: [1, 0.08, 0.6], speed: 12, scale: 1.8 }], [10.2, { r: 2, u: 1.5, f: 24, dir: [1, 0.1, 0.6], speed: 11, scale: 1.8, species: 'barn' }]] }),
  S.spires(K, { dur: 14, reach: 2.2 }),
  drift('low_water', 16, S.golden(16.8, { water: { waves: 0.6, leaves: 0 } }), [[-330, 14, 310], [-270, 22, 350]], [[0, 112, -30], [10, 114, -30]], 46),
]);

export const morning = piece('amb_morning', 'Morning in the Glen', '晨雾山谷', 46, 'exploration', (K) => [
  S.dawnMist(K, { dur: 16, reach: 1.6 }),
  S.express(K, { dur: 14, s0: -90, speed: 14, follow: 0.7, whistle: 2, cam: [[0, [70, 60, 14]], [14, [36, 34, 5]]], look: [[0, [-25, 0, -2]], [14, [-14, 0, 1]]] }),
  drift('from_the_east', 16, S.day(9.2, { weather: { base: 'partlycloudy', cloudCover: 0.3, mist: 0.3 } }), [[430, 70, 400], [360, 85, 450]], [[40, 120, -30], [30, 120, -30]], 46),
]);

export const houses = piece('amb_houses', 'The Four Houses', '四大学院', 44, 'exploration', (K) => [
  S.gryffindor(K, { dur: 11, cam: [gry(-5.5, 1.8, 3.8), gry(-1.5, 1.7, 2.6)], look: [gry(6, 1.5, -0.5), gry(8, 1.4, 0.5)], o: { fov: 58, setup(s) { s.populate('gryffindor_common', 26, { house: 'gryffindor', focus: gry(3, 0, 0), cam: gry(-4, 0, 3), avoid: [[gry(-5.5, 0, 3.8), 3], [gry(-3.5, 0, 3.2), 3], [gry(-1.5, 0, 2.6), 3]] }); } } }),
  S.ravenclaw(K, { dur: 11, magic: false, cam: [rav(-4.8, 1.7, -2), rav(-2.2, 2.2, 1)], look: [rav(10, 3, 0.5), rav(10, 4.5, 0)] }),
  S.hufflepuff(K, { dur: 11, cam: [huf(-4.6, 1.8, -2.2), huf(-3.2, 1.7, -0.2)], look: [huf(3, 1.6, 4.5), huf(4.5, 1.6, 3)], o: { fov: 60, setup(s) { s.populate('hufflepuff_common', 16, { house: 'hufflepuff', focus: huf(1, 0, 4), cam: huf(-4, 0, -1), avoid: [[huf(-4.6, 0, -2.2), 3], [huf(-3.2, 0, -0.2), 3]] }); } } }),
  S.slytherin(K, { dur: 11, cam: [sly(-9.5, 1.9, -4.4), sly(-4.5, 2.0, -3.2)], look: [sly(4, 2.3, 5.5), sly(5, 2.4, 6)], fov: 58, people: 16 }),
], { needs: 'room:gryffindor_common' });

export const wilds = piece('amb_wilds', 'Creatures of the Grounds', '旷野生灵', 40, 'exploration', (K) => [
  S.hippogriffBow(K, { dur: 9, bow: 3.5 }),
  S.hippogriffFlight(K, { dur: 11, off: [[0, [12, 0.2, 9]], [11, [12.5, 1.8, -2]]] }),
  S.unicorn(K, { dur: 10 }),
  S.quidditchWide(K, { dur: 10, o: (() => {
    const P = S.pitch;
    return { cam: [P(40, -22, 16), P(22, -24, 17)], look: [P(5, 2, 14), P(0, 2, 14)], fov: 48, preroll: 2, setup(s) { s.match((t) => P(8 - t * 1.2, 2, 14), { crowd: 600, clock: 30 }); } };
  })() }),
], { needs: 'creatures.spawn' });

export const halls = piece('amb_halls', 'Within the Walls', '城堡之内', 42, 'wonder', (K) => {
  const cam = timedPath([[0, w(-1.5, 4, -7)], [14, w(0.5, 24, -0.5)]], { easeIn: false, easeOut: false });
  const dirAt = aimTrack([[0, w(4, 10, 6)], [7, w(0, 18, 8)], [14, w(-6, 30, 6)]], cam);
  return [
    drift('feast', 14, HALL_ENV, [[-33, 67, -88], [-33, 70.5, -68]], [[-33, 71, -30], [-33, 76, -30]], 62, { needs: 'room:great_hall', candles: 1, sky: 1, preroll: 0.5, setup: (s) => stageFeast(s) }),
    S.library(K, { dur: 14, cam: [[11.5, 90.6, 29.2], [17, 90.8, 29.8]], look: [[30, 91, 33.5], [32, 91.2, 34.5]], fov: 54 }),
    { id: 'well', dur: 14, needs: 'room:stair_well', env: STAIR_ENV, preroll: 1, cam: (t) => cam(t), look: (t, s) => mad(s._pos || cam(t), dirAt(t), 30), fov: 68,
      setup(s) { stageWell(s, 500); }, cues: [[1, 'stairs', (s) => s.stairs(['grand_1', 'grand_3'])], [6, (s) => s.stairs(['grand_4', 'grand_2'])], wellCues(cam, dirAt).ghost(4, 'ysolde', 1, 7)] },
  ];
}, { needs: 'room:great_hall' });

export const starlight = piece('amb_starlight', 'Under the Stars', '星空之下', 44, 'night', (K) => [
  S.patronusLake(K, { dur: 10, off: [[0, [9, -1.6, 6]], [10, [10, -1, 1]]], path: [[-150, 5.5, 290], [-125, 5.8, 278], [-100, 6.2, 268], [-75, 6.8, 260], [-50, 7.4, 254], [-20, 8, 250], [20, 9, 248], [60, 10, 248]] }),
  drift('moonrise', 16, S.night({ time: 22, moon: [8, 17], weather: { base: 'moonlit', cloudCover: 0.2, starBoost: 1.6 } }), [[130, 6, 430], [70, 12, 400]], [[20, 125, -20], [20, 128, -20]], 52),
  S.finale(K, { dur: 18, winter: false, c0: [-120, 10, 400], c1: [-165, 40, 520], l0: [15, 130, -20], l1: [15, 170, -20] }),
]);

export const heavens = piece('amb_heavens', 'Above the Clouds', '云海之上', 34, 'wonder', (K) => [
  S.silhouette(K, { dur: 17, reach: 2 }),
  S.cloudSea(K, { dur: 17, reach: 2, env: { season: 'summer', time: 17.8 } }),
]);

export const winter = piece('amb_winter', 'Winter Quiet', '冬日静谧', 32, 'exploration', (K) => {
  const W = { season: 'winter', day: 1, time: 12.5, weather: 'aftersnow', snow: 1 };
  return [
    drift('snowbound', 16, W, [[280, 70, 460], [190, 85, 490]], [[40, 116, -20], [35, 116, -20]], 48),
    drift('hogsmeade', 16, { ...W, time: 'dusk', weather: { base: 'snow', snowfall: 0.5, wind: 0.2 } }, [[1464, 22.2, 1112], [1490, 23.5, 1100.5]], [[1548, 28, 1075], [1548, 28.5, 1075]], 56, { needs: 'grounds' }),
  ];
});

export const AMBIENT = [evening, morning, houses, wilds, halls, starlight, heavens, winter];
