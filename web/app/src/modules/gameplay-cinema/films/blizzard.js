// III. Castle in the Blizzard.
import { dist, norm, sub, mad, mix, up } from '../curve.js';

const STORM = { base: 'blizzard', fog: 0.25, visibility: 0.5, snowfall: 0.85, moonBoost: 1.4 };
export const stormEnv = (w = {}, o = {}) => ({
  time: 19.5, season: 'winter', weather: { ...STORM, ...w }, wind: 0.2, snow: 1,
  lights: { castle: { share: 0.8, level: 1 }, hero_study: 1 }, controls: { 'castle.glow': 1.4 },
  grade: { contrast: 1.12, temperature: -0.12, vignette: 1.35, shadows: [0.82, 0.95, 1.2], highlights: [1.12, 1.0, 0.86] }, ...o,
});

// a thinner storm for long views, where the full preset swallows the landscape
const OPEN = { base: 'snow', wind: 1.3, gust: 0.9, storm: 0.4, overcast: 0.5, fog: 0.06, visibility: 0.8, snowfall: 0.8, snow: 1, moonBoost: 1.8 };
const openEnv = (w = {}, o = {}) => stormEnv({ ...OPEN, ...w }, { tune: { fog: 0.5, haze: 0.4, aerial: 0.6 }, moon: [230, 30], moonPhase: 0.5, ...o });

export function stormWide(K, B = {}) {
  return { id: 'storm', dur: B.dur ?? 5.5, env: openEnv(), preroll: 1.5, mood: B.mood, ambience: { wind: 1.5, storm: 0.7, snow: 1 },
    cam: [[-150, 62, 400], [-110, 66, 360]], look: [[15, 122, 0], [22, 122, 0]], fov: 50, shake: 0.1, ...B.o };
}
export function stormFlag(K, B = {}) {
  return { id: 'flag', dur: B.dur ?? 4, env: stormEnv({ fog: 0.2 }), preroll: 1.5, mood: B.mood,
    cam: [[-27, 169.5, 51], [-23.5, 170.5, 53]], look: [[-12.5, 172.5, 38], [-12, 172.8, 38]], fov: 42, shake: 0.25, shakeFreq: 1.6,
    cues: [[0.2, 'flag', (s) => s.sound('whoosh', { volume: 0.5, rate: 0.6 })]], ...B.o };
}
export function stormTowers(K, B = {}) {
  return { id: 'towers', dur: B.dur ?? 5, env: stormEnv({ fog: 0.22 }), preroll: 1.5, mood: B.mood,
    cam: [[104, 172, 26], [96, 166, 12]], look: [[10, 160, -26], [14, 158, -34]], fov: 58, shake: 0.15, ...B.o };
}
export function stormForest(K, B = {}) {
  const G = K.G;
  return { id: 'forest', dur: B.dur ?? 4, env: openEnv({ base: 'aftersnow', cloudCover: 0.7, cloudDensity: 0.8, overcast: 0.45, snowfall: 0.7 }), preroll: 1.5, mood: B.mood, ambience: { wind: 1.4, storm: 0.6, snow: 1 },
    cam: [G(-360, -236, 48), G(-372, -258, 49)], look: [G(-700, -290, 30), G(-700, -310, 30)], fov: 52, exposure: 0.2, shake: 0.1, ...B.o };
}

/** Fly through the storm to the one warm window. */
/** The sightline the study was dressed for. */
export function windowEnd(K) {
  const W = K.window('w_hero'), V = K.view('s3_window') || { position: W(7, 1.5, 0.3), target: W(-4, 0, -0.8) };
  const d = norm(sub(V.target, V.position)), seat = K.anchor('hero_window_seat') || W(-2.6, 0.6, -2.7);
  return { at: (k) => mad(V.position, d, k), look: mix(V.target, up(seat, 1), 0.4) };
}

export function stormWindow(K, B = {}) {
  const W = K.window('w_hero'), dur = B.dur ?? 14, k = dur / 14;
  const T = (t) => t * k, E = windowEnd(K);
  const cam = B.cam || [[0, W(75, -22, 20)], [T(4), W(44, -11, 9)], [T(7.5), W(20, -3, 2.6)], [T(10.5), E.at(-3.5)], [dur, E.at(1.2)]];
  const look = B.look || [[0, W(0, -3, 7)], [T(4), W(0, -0.5, 2.5)], [T(7.5), W(0, 0, 0.3)], [T(10.5), E.look], [dur, E.look]];
  return {
    id: B.id || 'window', dur, env: stormEnv({ fog: 0.16 }, { lights: { castle: { share: B.share ?? 0.35, level: 0.7, rest: 0.05 }, hero_study: 1 }, tune: { localFog: 0.5 } }), preroll: 1.5, mood: B.mood,
    cam: { keys: cam, easeIn: false, easeOut: true }, look: { keys: look, easeIn: false, easeOut: true },
    fov: B.fov || [[0, 44], [T(8), 46], [dur, 36]],
    shake: [[0, 0.2], [T(9), 0.08], [dur, 0]],
    weather: { snowfall: [[0, 0.9], [T(7), 0.8], [T(11), 0.3], [dur, 0.22]], fog: [[0, 0.16], [T(8), 0.12]] },
    exposure: B.exposure ?? [[0, 0.1], [T(8), 0], [dur, -0.1]],
    setup(s) {
      const c = W(0, 0, 0);
      s.dimLights((l) => l.owner === 'castle' && l.tag === 'fire' && dist(l.position, c) < 90, 0.15);
      // the reader turns a page about five seconds after she is staged
      s.reader(B.page ?? T(11.5));
    },
    cues: [[T(9.5), 'hearth', { mood: 'night' }], [B.page ?? T(11.5), (s) => s.sound('page', { volume: 0.35 })]],
    ...(B.o || {}),
  };
}

export const blizzard = {
  id: 'blizzard', title: 'Castle in the Blizzard', titleZh: '暴风雪中的城堡', kind: 'spectacle', duration: 32.5,
  description: 'A night blizzard over the highlands, and one warm window where a student reads by the fire.',
  build: (K) => ({ fadeIn: 1.2, fadeOut: 1.8, mood: 'tension', shots: [stormWide(K), stormFlag(K), stormTowers(K), stormForest(K), stormWindow(K)] }),
};
