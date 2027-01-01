// II. A Galaxy of Ten Thousand Candles.
import { sub, mad, mix, norm, rel, lerp, sat, smooth, smoother, spline, track, timedPath, slerpDir, bearing, DEG } from '../curve.js';

export const HALL_ENV = { time: 20.4, season: 'autumn', day: 1, weather: { base: 'starry', starBoost: 2.6, moonBoost: 0.3 }, moon: [200, 20], tune: { stars: 1.3 } };

export function stageFeast(s) {
  s.feast(true, 'dinner');
  s.crowd('feast', { count: 500, seed: 'galaxy' });
  s.noGhosts();
}

/** A chase rig that trails a flyer travelling `sp` at constant speed. */
export function chase(sp, t0, dur, { back = 3, side = 0.5, lift = 0.35, span = 3 } = {}) {
  const v = sp.length / dur;
  const sAt = (t) => (t - t0) * v;
  const dirAt = (s) => norm(sub(sp.atS(s + span), sp.atS(s - span)));
  return {
    sAt, v,
    at: (t) => sp.atS(sAt(t)),
    cam: (t) => { const s = sAt(t) - back, d = dirAt(s); return rel(sp.atS(s), d, side, lift, 0); },
    look: (t) => mix(sp.atS(sAt(t)), sp.atS(sAt(t) + 4), 0.4),
    bank: (t) => { const s = sAt(t) - back, a = dirAt(s - 2), b = dirAt(s + 2); return a[2] * b[0] - a[0] * b[2]; },
  };
}

const LETTER = [[-20, 66.8, -87], [-24.5, 67.0, -86], [-28.5, 67.5, -83.5], [-31.5, 68.2, -78.5], [-31.5, 69.0, -72], [-35.5, 69.6, -65], [-36.3, 70.0, -58], [-33, 70.4, -51], [-30, 71.0, -45], [-30.5, 73.0, -39.5], [-33.5, 76.5, -37], [-35, 81, -38], [-34, 87, -42], [-33, 94, -47], [-33, 99, -51]];

/** Through the doors, over the feast, after the letter and up to the galaxy. */
export function hallEntry(K, B = {}) {
  const sp = spline(LETTER);
  const T0 = B.t0 ?? 7.6, D = B.flight ?? 13, dur = B.dur ?? 23;
  const C = chase(sp, T0, D, { back: 2.3, side: 0.45, lift: 0.3 });
  const tIn = T0 + (B.join ?? 1.7), tOut = T0 + D * (B.leave ?? 0.64);

  const lead = timedPath(B.lead || [[0, [-4, 66.2, -78]], [3.2, [-12, 66.3, -78]], [5.0, [-19.5, 66.6, -78.2]], [7.0, [-24, 67.1, -81.2]], [tIn + 1.2, C.cam(tIn + 1.2)]], { easeIn: false, easeOut: false });
  const leadLook = timedPath(B.leadLook || [[0, [-30, 67.8, -78]], [3.2, [-32, 68, -78]], [5.0, [-34, 68, -75]], [7.0, [-36, 67.6, -66]], [tIn + 1.2, C.look(tIn + 1.2)]], { easeIn: false, easeOut: false });
  const pOut = C.cam(tOut), vOut = sub(C.cam(tOut), C.cam(tOut - 0.25)).map((x) => x * 4);
  const pEnd = B.end || [lerp(pOut[0], -33, 0.8), pOut[1] + 1.5, pOut[2] + Math.min(12, (dur - tOut) * 1.8)];
  const camAt = (t) => {
    if (t < tIn - 0.6) return lead(t);
    if (t <= tOut) return t < tIn + 1.2 ? mix(lead(t), C.cam(t), smooth(tIn - 0.6, tIn + 1.2, t)) : C.cam(t);
    // hermite from the chase velocity to rest
    const T = dur - tOut, u = sat((t - tOut) / T), u2 = u * u, u3 = u2 * u;
    const h00 = 2 * u3 - 3 * u2 + 1, h10 = u3 - 2 * u2 + u, h01 = -2 * u3 + 3 * u2;
    return [0, 1, 2].map((i) => h00 * pOut[i] + h10 * vOut[i] * T + h01 * pEnd[i]);
  };
  // Leave the letter as it starts to curl and carry on in yaw and pitch, turning one way only.
  // Slerping after it across the zenith would whip the frame around.
  const tH = tOut - 1.1, dH = norm(sub(C.look(tH), camAt(tH)));
  const az0 = Math.atan2(dH[0], -dH[2]) / DEG, el0 = Math.asin(dH[1]) / DEG;
  const tilt = B.tilt ?? 4, az1 = az0 + ((((B.skyAz ?? 215) - az0) % 360) + 540) % 360 - 180;
  const upAz = track([[tH, az0], [tOut + 0.6, lerp(az0, az1, 0.4)], [tOut + tilt, lerp(az0, az1, 0.75)], [dur, az1]], 'flow');
  const upEl = track([[tH, el0], [tOut + 0.5, 36], [tOut + 1.8, 60], [tOut + tilt, 75], [dur, 80]], 'flow');
  const skyDir = (t) => bearing(upAz(t), upEl(t));
  const lookAt = (t, s) => {
    const p = s._pos || camAt(t);
    const dA = norm(sub(leadLook(t), p));
    let d = t < tIn - 1.5 ? dA : slerpDir(dA, norm(sub(C.look(Math.min(t, tH + 0.6)), p)), smooth(tIn - 1.5, tIn + 0.8, t));
    if (t > tH) d = slerpDir(d, skyDir(t), smooth(tH, tH + 0.6, t));
    return mad(p, d, 20);
  };
  const tm = B.meteor ?? tOut + 2.8;
  return {
    id: B.id || 'candles', dur, env: { ...HALL_ENV, ...(B.env || {}) }, preroll: 1, mood: B.mood,
    cam: camAt, look: lookAt,
    fov: B.fov || [[0, 56], [5, 62], [tIn + 1, 58], [tOut, 60], [tOut + 4, 72]],
    roll: (t) => (t > tIn && t < tOut + 1 ? -C.bank(t) * 12 * smooth(tIn, tIn + 1.5, t) * (1 - smooth(tOut - 1, tOut + 1, t)) : 0) + 18 * smooth(tOut + 1, dur + 3, t),
    candles: B.candles || [[0, 1], [tOut + 1.5, 1], [dur, 0.7]],
    sky: 1,
    time: [[0, 20.4], [tOut, 20.45], [dur, 20.45 + (dur - tOut) * 0.2]],
    exposure: B.exposure ?? [[0, 0], [tOut, 0], [dur, 0.3]],
    setup(s) {
      stageFeast(s);
      s.crowd('clear', { room: 'entrance_hall' });
      if (B.doors !== false) s.door('great_hall_doors', false, true);
    },
    cues: [
      B.doors !== false && [B.doorAt ?? 0.6, 'doors', (s) => s.door('great_hall_doors', true)],
      [T0, 'letter', (s) => { s.letter(LETTER, { duration: D, scale: 2.1, intensity: 10 }); s.sound('whoosh', { volume: 0.4, delay: 0.9, rate: 1.3 }); }],
      [tIn + 1, (s) => s.S.call('halls', 'gust', 0.5, [0, 0.1, 1])],
      [tOut + 0.3, 'sky', { mood: 'wonder' }],
      [tm, 'meteors', (s) => s.meteors({ count: 10, dir: skyDir(tm + 1.5), tight: 0.28, duration: 1.6, intensity: 7, spread: 3.4 })],
    ],
  };
}

/** Across a table: faces lift to the sky. */
export function hallGaze(K, B = {}) {
  const dur = B.dur ?? 5.5;
  return {
    id: B.id || 'gaze', dur, env: { ...HALL_ENV, time: 21.8 }, preroll: 0.6, mood: B.mood,
    cam: B.cam || [[-31.0, 65.7, -62.5], [-31.0, 65.85, -61.3]], look: B.look || [[-29, 65.2, -61.4], [-29, 65.45, -60.2]],
    fov: 46, ease: 'glide', aperture: 2.8, focus: 2.4,
    candles: [[0, B.c0 ?? 0.75], [dur, B.c1 ?? 0.6]], sky: 1,
    exposure: 0.1,
    setup(s) { stageFeast(s); },
    cues: [
      [0.4, 'lookup', (s) => s.react('lookup', [-40, 90, -58], 100, { duration: 16, force: true })],
      [0.2, (s) => s.sound('magic_chime', { volume: 0.3, rate: 0.7 })],
    ],
  };
}

/** Candlelight gives way to starlight. */
export function hallStars(K, B = {}) {
  const dur = B.dur ?? 10;
  const cam = timedPath(B.cam || [[0, [-33, 66.3, -86]], [dur, [-33, 70, -77]]], { easeIn: false });
  const pit = track(B.pitch || [[0, 10], [dur * 0.3, 16], [dur, 58]]);
  return {
    id: B.id || 'starlight', dur, env: { ...HALL_ENV, time: 21.9 }, preroll: 3, mood: B.mood,
    cam: (t) => cam(t), look: (t, s) => mad(s._pos || cam(t), bearing(180, pit(t)), 30),
    fov: B.fov || [[0, 62], [dur, 72]],
    candles: [[0, B.c0 ?? 0.7], [dur * 0.15, B.c0 ?? 0.7], [dur * 0.8, B.c1 ?? 0.05]], sky: 1,
    time: [[0, 21.9], [dur, 21.9 + dur * 0.18]],
    exposure: B.exposure ?? [[0, 0], [dur, 0.5]],
    setup(s) { stageFeast(s); s.react('lookup', [-33, 100, -50], 100, { duration: 40, force: true }); },
    cues: [
      [0.5, 'starlight', {}],
      [dur * 0.5, 'meteors', (s) => s.meteors({ count: 10, dir: bearing(180, Math.min(75, pit(dur * 0.75) + 6)), tight: 0.28, duration: 1.6, intensity: 7, spread: dur * 0.4 })],
    ],
  };
}

export const candleGalaxy = {
  id: 'candle_galaxy', title: 'A Galaxy of Ten Thousand Candles', titleZh: '万烛星河', kind: 'spectacle', duration: 38.5, needs: 'room:great_hall',
  description: 'Through the doors of the Great Hall, after a flying letter among the candles, up into a turning galaxy.',
  build: (K) => ({ fadeIn: 1.0, fadeOut: 2, mood: 'exploration', shots: [hallEntry(K), hallGaze(K), hallStars(K)] }),
};
