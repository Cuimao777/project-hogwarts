// The ninety-second tour: arrival by night, a day at the school, the turning year, and home again.
import { lakeShot, SHORT } from './black_lake.js';
import { stormWindow, windowEnd } from './blizzard.js';
import * as S from './shots.js';

const ARRIVAL = {
  ...SHORT, id: 'arrival', dur: 7, short: true,
  sched: [[0, -13], [2.4, 4], [5, 19], [7, 28]],
  owl: 0, owlLead: 0.8, owlO: { r: 1.2, u: 0.9, f: 5.5, side: 0.05, tr: 14, tu: 9 }, reveal: 2.4, bolt: 4.8, squid: undefined,
  hold: [[0, [3.3, 0.2, -2.8]], [3, [3.2, 0.25, -4.6]], [7, [3.1, 0.6, -8]]],
  keep: [[0, 1], [1.5, 1], [4.5, 0.6], [7, 0.5]], lampOff: [[0, 15], [1.5, 15], [4.5, 27]],
  aim: [[0, 0.85], [3.2, 1]],
  yaw: 0,
  pitch: [[0, 7], [3.5, 6.5], [7, 6.5]],
  lift: 7, climb: [[8, [0, 2, 0]]], endW: undefined,
  fleet: { n: 7, startAt: 0.5 },
  fov: [[0, 50], [2, 50], [5.5, 43], [7, 42]],
  exposure: [[0, 0], [3, 0], [5, 0.15]],
  fog: [[0, 0.1], [1.5, 0.08], [4, 0.03]],
  bankD: [[0, 0.075], [1.2, 0.06], [2.8, 0.025], [4.2, 0]],
  bankE: [[0, 0.18], [2, 0.24], [4.5, 0.45]],
};

function winterWindow(K, dur) {
  const W = K.window('w_hero'), E = windowEnd(K);
  return stormWindow(K, { id: 'window', dur, page: dur * 0.6, mood: 'night',
    cam: [[0, W(24, -4, 3.5)], [dur * 0.5, E.at(-5)], [dur, E.at(0.8)]],
    look: [[0, W(0, 0, 0.8)], [dur * 0.5, E.look], [dur, E.look]],
    fov: [[0, 46], [dur, 38]], exposure: [[0, 0.05], [dur, -0.1]],
    o: { shake: [[0, 0.12], [dur, 0]], weather: { snowfall: [[0, 0.7], [dur, 0.25]], fog: 0.12 } } });
}

export function tourShots(K) {
  const shots = [
    // I. Arrival
    lakeShot(K, ARRIVAL),
    S.hallDoors(K, { dur: 4, mood: 'wonder' }),
    // II. Morning
    S.express(K, { dur: 4.5, mood: 'exploration' }),
    S.stairsShort(K, { dur: 5 }),
    S.library(K, { dur: 3.5 }),
    S.hufflepuff(K, { dur: 3 }),
    S.slytherin(K, { dur: 3.5 }),
    // III. Afternoon
    S.unicorn(K, { dur: 3.5 }),
    S.hippogriffBow(K, { dur: 3.5 }),
    S.hippogriffFlight(K, { dur: 4 }),
    S.quidditchWide(K, { dur: 3 }),
    S.quidditchChase(K, { dur: 4 }),
    // IV. Evening
    S.spires(K, { dur: 3.5, mood: 'wonder' }),
    S.goldenWide(K, { dur: 4.5 }),
    S.gryffindor(K, { dur: 3 }),
    S.ravenclaw(K, { dur: 3.5 }),
    // V. Night
    S.letterRise(K, { dur: 6, out: 3.3 }),
    S.patronusLake(K, { dur: 4.5 }),
    // VI. The year turns
    S.seasons(K, { dur: 5 }),
    winterWindow(K, 4),
    // VII. Home
    S.finale(K, { dur: 7.5, mood: 'reveal' }),
  ];
  return shots;
}

export const tour = {
  id: 'tour', title: 'Hogwarts: The Tour', titleZh: '霍格沃茨之旅', kind: 'tour', duration: 90,
  description: 'Ninety seconds across the whole world: arrival by night, a day at school, the turning year.',
  build(K) {
    let shots = tourShots(K);
    // When content is missing, hold the running time with exterior views.
    const spare = [S.dawnMist, S.silhouette, S.cloudSea];
    let n = 0;
    shots = shots.map((sh) => {
      if (!sh.needs || [].concat(sh.needs).every((q) => K.has(q))) return sh;
      const alt = spare[n++ % spare.length](K, { dur: sh.dur, mood: sh.mood, reach: 0.6 });
      return { ...alt, id: sh.id + '_alt' };
    });
    const total = shots.reduce((a, s) => a + s.dur, 0);
    const last = shots[shots.length - 1];
    return {
      fadeIn: 0.25, fadeOut: 1.4, mood: 'night', letterbox: 2.2, shots,
      titles: [{ t: total - last.dur + 3.0, dur: last.dur - 3.1, main: 'HOGWARTS', sub: '霍格沃茨', y: 0.29, w: 0.6, fade: 1.3 }],
      audio: { fadeIn: 0.1, fadeOut: 2.5 },
    };
  },
};
