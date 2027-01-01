// V. A Year at Hogwarts. Locked camera; the world's own clock and calendar run through four seasons.
import { add, mad, norm, flat, rightOf, rel, bearing, lerp, smooth, track, clamp } from '../curve.js';
import { bearingTo } from './common.js';

export const YEAR_CAM = [-424, 19, 140], YEAR_LOOK = [-100, 98, -78];

/**
 * Build a clock for `days` cycles over `dur` seconds. Daylight gets the larger share of each cycle and
 * twilight is never rushed, so the picture breathes instead of strobing.
 */
export function lapseClock(K, { dur = 30, days = 4, season, start = 0.12, dayShare = 0.5 }) {
  const keys = [];
  const cyc = dur / days;
  for (let d = 0; d < days; d++) {
    const t0 = d * cyc, s = season(t0 + cyc * 0.4);
    const rise = K.sun(0, false, s), set = K.sun(0, true, s), base = d * 24;
    // phase layout inside a cycle: dawn, day, dusk, night
    const tw = cyc * (1 - dayShare) * 0.24, day = cyc * dayShare;
    const pts = [[0, rise - 1.6], [tw, rise + 0.8], [tw + day, set - 0.8], [tw * 2 + day, set + 1.6]];
    for (const [t, h] of pts) keys.push([t0 + t - start * cyc, base + h]);
    if (d === days - 1) { const r2 = K.sun(0, false, season(dur)); keys.push([t0 + cyc - start * cyc, base + 24 + r2 - 1.6], [t0 + cyc + tw - start * cyc, base + 24 + r2 + 0.8]); }
  }
  return track(keys, 'flow');
}

export function yearShot(K, B = {}) {
  const dur = B.dur ?? 30, days = B.days ?? 4;
  const cam = B.cam || YEAR_CAM, look = B.look || YEAR_LOOK;
  // each season holds through its day and turns over during the night
  const season = B.season || track([[0, 0.1], [5, 0.17], [7.8, 0.32], [12.3, 0.42], [15.2, 0.58], [19.5, 0.67], [22.8, 0.85], [30, 0.93]], 'flow');
  const time = lapseClock(K, { dur, days, season, start: B.start ?? 0.1 });
  const f = flat([look[0] - cam[0], 0, look[2] - cam[2]]), r = rightOf(f);
  const az = bearingTo(cam, look);
  const cyc = dur / days;

  // the moon crosses the visible sky each night
  const nights = [];
  for (let d = 0; d <= days; d++) { const s = season(Math.min(dur, (d + 0.8) * cyc)); nights.push([K.sun(-3, true, s), K.sun(-3, false, s) + 24]); }
  const moon = (t) => {
    const h = time(t), d = Math.floor((h - 12) / 24);
    const [set, rise] = nights[clamp(d, 0, days)];
    const hh = h - d * 24, u = (hh - set) / (rise - set);
    if (u < -0.1 || u > 1.1) return bearing(az, -30);
    const c = clamp(u, -0.1, 1.1);
    return bearing(az + lerp(-10, -38, c), 6 + 24 * Math.sin(Math.PI * clamp(c, 0, 1)));
  };
  const k = dur / 30, T = (t) => t * k;
  const cues = [];
  // owls crossing the middle distance
  const n = Math.round(dur / 2.2);
  for (let i = 0; i < n; i++) {
    const t = 0.3 + i * 2.2, side = i % 2 ? 1 : -1, D = 28 + ((i * 37) % 40), up = 4 + ((i * 13) % 12);
    cues.push([t, (s) => {
      const near = rel(cam, f, ((i * 7) % 11) - 5, up, D);
      const dir = norm(add(add(r.map((v) => v * side), f.map((v) => v * (i % 3 === 0 ? 0.8 : -0.2))), [0, 0.05, 0]));
      s.owl({ spawn: true, species: ['snowy', 'barn', 'tawny', 'eagle'][i % 4], near, dir, speed: 13, lead: 30, scale: 1.6, duration: 8 });
    }]);
  }
  ['spring', 'summer', 'autumn', 'winter'].forEach((name, i) => cues.push([i * cyc + 0.5, name, {}]));

  return {
    id: B.id || 'year', dur, mood: B.mood, preroll: 1,
    env: { day: 1, weather: { base: 'partlycloudy', cloudCover: 0.3, mist: 0.1, starBoost: 1.6, moonBoost: 1.3 }, wind: 0.4, moonPhase: 0.5, post: { adaptSpeed: 4 }, tune: { moon: 1.3 }, ...(B.env || {}) },
    cam, look, fov: B.fov ?? 60,
    time, season, moon,
    clouds: (t) => [t * 260, t * 90],
    weather: {
      cloudCover: [[0, 0.26], [T(8), 0.2], [T(15), 0.3], [T(19.5), 0.45], [T(22), 0.8], [T(24), 0.75], [T(26.5), 0.2]],
      overcast: [[0, 0], [T(19.5), 0.05], [T(22), 0.5], [T(24), 0.45], [T(26.5), 0]],
      snowfall: [[0, 0], [T(20.5), 0], [T(22), 0.55], [T(24.5), 0.45], [T(26.5), 0.08]],
      fog: [[0, 0.04], [T(19.5), 0.05], [T(22.5), 0.12], [T(26.5), 0.05]],
      mist: [[0, 0.15], [T(10), 0.05], [T(17), 0.3], [T(24), 0.2]],
      wind: [[0, 0.3], [T(10), 0.15], [T(17), 0.6], [T(23), 0.7], [T(28), 0.15]],
    },
    water: [[0, { mist: 0.3, ice: 0, waves: 0.8 }], [T(10), { mist: 0, ice: 0, waves: 0.6 }], [T(17), { mist: 0.5, ice: 0, waves: 1.3 }], [T(22), { mist: 0.3, ice: 0, waves: 1 }], [T(26), { mist: 0.4, ice: 1, waves: 0.4 }]],
    setup(s) {
      s.guardBirds();
      s.crowd('courtyard', { place: 'shore_walk', count: 60, weather: false, seed: 'year' });
      s.crowd('courtyard', { place: 'lake_terrace', count: 20, weather: false, seed: 'year2' });
      s.fleet(4, [[-330, 0, 150], [-280, 0, 130], [-230, 0, 110], [-200, 0, 85], [-186, 0, 62]], { speed: 3, startAt: 0.35, spacing: 14, spread: 8, lantern: undefined });
    },
    cues,
  };
}

export const year = {
  id: 'year', title: 'A Year at Hogwarts', titleZh: '霍格沃茨的一年', kind: 'spectacle', duration: 30,
  description: 'Thirty seconds, one locked camera, four seasons and four turns of sun and moon.',
  build: (K) => ({ fadeIn: 0.8, fadeOut: 1.2, mood: 'wonder', letterbox: 2.0, shots: [yearShot(K)] }),
};
