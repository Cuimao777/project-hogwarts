// I. Above the Black Lake. One continuous take from 20 cm over the water to a high wide of the whole valley.
import { add, sub, mul, mad, mix, norm, flat, rightOf, rel, bearing, lerp, smooth, spline, track, timedPath, slerpDir, wobble } from '../curve.js';
import { CASTLE, bearingTo, STROKES, STROKES_SHORT, NIGHT_LAKE, angleDiff } from './common.js';

// The course runs up the shadow of the great sea stack off Raven Head, then swings west around its foot.
const COURSE = [[528, 0, 950], [517, 0, 928], [506, 0, 906], [495, 0, 885], [484, 0, 867], [472, 0, 854], [459, 0, 844], [447, 0, 835], [438, 0, 825], [432, 0, 812], [428, 0, 797], [424, 0, 780], [419, 0, 760], [412, 0, 732], [394, 0, 698], [382, 0, 660], [368, 0, 615], [352, 0, 565], [330, 0, 510]];
const REVEAL = [443, 831], REVEAL_SHIFT = -13; // metres along the course at which the castle has just cleared the stack

export function lakeShot(K, B) {
  const course = spline(COURSE);
  const sAt = (x, z) => { let best = 0, bd = 1e9; for (let s = 0; s < course.length; s += 0.5) { const p = course.atS(s), d = Math.hypot(p[0] - x, p[2] - z); if (d < bd) { bd = d; best = s; } } return best; };
  const sReveal = sAt(...REVEAL) + (B.shift ?? REVEAL_SHIFT);
  const sched = track(B.sched.map(([t, ds]) => [t, sReveal + ds]), 'flow');
  const boatAt = (t) => course.atS(sched(t));
  const headAt = (t) => flat(sub(course.atS(sched(t) + 12), course.atS(sched(t) - 12)));

  const t0 = B.lift;
  const aimK = track(B.aim); // 0 = along the course, 1 = toward the castle
  const pitch = track(B.pitch), yawOff = track(B.yaw || 0);
  const azAt = (t, p) => { const az0 = bearingTo([0, 0, 0], headAt(Math.min(t, t0))); return az0 + angleDiff(az0, bearingTo(p, CASTLE)) * aimK(t) + yawOff(t); };

  // `hold` places the camera off the starboard quarter: [metres to starboard, camera height, metres ahead of midships]
  const hold = track(B.hold);
  const lowPos = (t) => { const o = hold(t); return rel(boatAt(t), headAt(t), o[0], o[1], o[2]); };
  // keep the lantern inside the frame while the boat is the subject
  const lampOff = track(B.lampOff ?? 15);
  const keep = track(B.keep ?? [[0, 1], [B.reveal, 0.6], [B.lift, 0]]);

  // After `lift` the camera leaves the boat and climbs along its own path.
  const p0 = lowPos(t0), v0 = mul(sub(lowPos(t0), lowPos(t0 - 0.5)), 2);
  const climb = timedPath([[t0, p0], ...B.climb.map(([t, c]) => [t, c.abs || [p0[0] + c[0], c[1], p0[2] + c[2]]])], { easeIn: false, easeOut: true });
  const camAt = (t, s) => {
    let p;
    if (t <= t0) p = lowPos(t);
    else {
      p = climb(t);
      const k = t - t0, carry = ((1 - Math.exp(-k * 0.7)) / 0.7) * (1 - smooth(1, 8, k));
      p = [p[0] + v0[0] * carry, p[1], p[2] + v0[2] * carry];
    }
    const c = s?.data?.corr;
    if (c) { const w = 1 - smooth(t0, t0 + 5, t); p = [p[0] + c[0] * w, p[1], p[2] + c[2] * w]; }
    if (p[1] < 2) p = [p[0], Math.max(0.16, p[1] + 0.02 * wobble(t * 0.9, 3)), p[2]];
    return p;
  };

  const endW = B.endW ? track(B.endW) : () => 0;
  const lookAt = (t, s) => {
    const p = s._pos || camAt(t, s);
    let a = azAt(t, t <= t0 ? boatAt(t) : p);
    const kw = keep(t) * (1 - smooth(t0, t0 + (B.short ? 1.8 : 3), t));
    if (kw > 0) {
      const lamp = mad(boatAt(t), headAt(t), 3.0), la = bearingTo(p, lamp);
      // lantern sits about 14 degrees left of centre
      a += angleDiff(a, la + lampOff(t)) * kw;
    }
    let dir = bearing(a, pitch(t));
    const w = endW(t);
    if (w > 0) dir = slerpDir(dir, norm(sub(B.endLook, p)), w);
    return mad(p, dir, 400);
  };
  const probe = (t) => { const p = camAt(t, null); return { pos: p, fwd: norm(sub(lookAt(t, { _pos: p }), p)) }; };

  const az = bearingTo(boatAt(B.reveal), CASTLE);
  const env = { ...NIGHT_LAKE, moon: [az + (B.moonAz ?? 140), B.moonEl ?? 34], moonPhase: 0.5, ...(B.env || {}) };
  const bankD = track(B.bankD), bankE = track(B.bankE || [[0, 0], [B.dur, 0.3]]);

  function drive(s, t, dt) {
    const a = s.find('boat'), b = s.pose('boat');
    if (b && a?.id != null && t < t0) {
      const want = sub([b.position[0], 0, b.position[2]], boatAt(t));
      const L = Math.hypot(want[0], want[2]); if (L > 6) { want[0] *= 6 / L; want[2] *= 6 / L; }
      s.data.corr = mix(s.data.corr, want, dt > 0 ? 1 - Math.exp(-1.2 * dt) : 1);
    }
    const bank = s.data.bank; if (!bank) return;
    const dens = bankD(t);
    bank.density = dens; bank.erosion = bankE(t);
    if (b?.lantern) bank.lights[0].position = b.lantern;
    if (dens <= 0.0004) { if (s.D.atmos.bank === bank) s.D.atmos.set(null); } else if (s.D.atmos.bank !== bank) s.D.atmos.set(bank);
  }

  return {
    id: B.id || 'crossing', dur: B.dur, env, fogbank: true, preroll: 2, mood: B.mood,
    cam: camAt, look: lookAt,
    fov: B.fov, exposure: B.exposure, roll: (t) => 0.45 * wobble(t * 0.6, 8) * (1 - smooth(t0, t0 + 4, t)),
    weather: { fog: B.fog || [[0, 0.12], [B.reveal - 3, 0.1], [B.reveal + 2, 0.03]], mist: [[0, 0.25], [B.reveal, 0.18], [B.reveal + 3, 0.08]] },
    grade: B.grade || { contrast: 1.14, vignette: 1.3, saturation: 1.08 },
    setup(s) {
      s.boat(COURSE, { schedule: sched, speed: 4.5, livery: 1, cargo: false });
      s.data.corr = [0, 0, 0];
      if (B.fleet) {
        // a flotilla already on its way across, discovered on the climb
        const F = B.fleet;
        s.fleet(F.n || 9, F.route || [[400, 0, 800], [370, 0, 720], [330, 0, 640], [280, 0, 560], [220, 0, 480], [140, 0, 390], [50, 0, 300]], { speed: 4, startAt: F.startAt ?? 0.3, spacing: F.spacing || 14, spread: F.spread || 12 });
      }
      s.data.bank = s.fogbank({ center: [480, 0, 860], radius: 240, density: 0.1, height: 9, scale: 0.05, wind: [-1.8, 0.08, 1.1], reflect: 1, start: 4, near: 12, range: 260, gain: 1.0, fill: 0.04, contrast: 2.6, shade: 10,
        lights: [{ position: boatAt(0), radius: 18, color: [1, 0.52, 0.2], intensity: 0.8 }], ...(B.bank || {}) });
    },
    ready(s) { drive(s, 0, 0); },
    update(s, t, dt) { drive(s, t, dt); },
    cues: [
      [0.1, (s) => { for (let t = 0; t < B.reveal + 1; t += 2.1) s.sound('oars', { volume: 0.35, delay: t }); }],
      B.owl !== undefined && [B.owl, 'owl', (s) => {
        // swoop in over the lens and glide on ahead of the boat
        const lead = B.owlLead ?? 1.2, sp = 11, at = probe(B.owl + lead), f = flat(at.fwd), r = rightOf(f);
        const O = B.owlO || {};
        const near = rel(at.pos, f, O.r ?? 0.9, O.u ?? 0.9, O.f ?? 5.5);
        const dir = norm(add(add(f, mul(r, O.side ?? -0.1)), [0, -0.06, 0]));
        const target = rel(at.pos, f, O.tr ?? 3, O.tu ?? 8, 70);
        s.owl({ spawn: true, species: 'snowy', near, dir, target, speed: sp, lead: sp * lead, scale: 1.4 }, 'owl');
        s.sound('owl', { volume: 0.55, delay: lead + 1.0 });
      }],
      [Math.max(0, B.reveal - 0.8), 'reveal', { mood: 'reveal' }],
      B.bolt !== undefined && [B.bolt, 'lightning', (s) => {
        const p = probe(B.bolt).pos, d = bearing(bearingTo(p, CASTLE) + (B.boltAz ?? -17));
        s.strike({ position: [p[0] + d[0] * 3200, 1500, p[2] + d[2] * 3200], intensity: B.boltI ?? 1.05, strokes: B.short ? STROKES_SHORT : STROKES, seed: B.boltSeed ?? 11, thunder: B.short ? 0.6 : 1.1 });
      }],
      B.squid !== undefined && [B.squid, 'squid', (s) => {
        const Q = B.squidO || {}, arrive = Q.arrive ?? 4;
        const at = probe(B.squid + arrive), f = flat(at.fwd), r = rightOf(f);
        const pos = rel([at.pos[0], 0, at.pos[2]], f, Q.r ?? 0, 0, Q.d ?? 70);
        const dir = norm(add(mul(r, Q.side ?? -1), mul(f, Q.fwd ?? 0.5)));
        s.squid({ position: pos, mode: 'shadow', duration: Q.dur ?? 16, speed: Q.speed ?? 5, dir, arrive, exact: true, strength: 1.3, depth: 4.5, arm: Q.arm ?? true, ...(Q.o || {}) });
      }],
      ...(B.cues || []),
    ],
  };
}

const FULL = {
  dur: 36,
  // [t, metres relative to the reveal point]
  sched: [[0, -48], [6, -25], [11, -3], [13, 7], [18, 33], [26, 66], [36, 102]],
  owl: 3.6, reveal: 12.5, bolt: 18.4, squid: 18.8,
  hold: [[0, [3.3, 0.2, -2.6]], [7, [3.3, 0.2, -2.4]], [12, [3.2, 0.25, -4.5]], [16, [3.0, 0.4, -7.5]], [20, [3.4, 0.7, -9.5]]],
  keep: [[0, 1], [9, 1], [15, 0.6], [20, 0.45]], lampOff: [[0, 15], [9, 15], [15, 27]],
  aim: [[0, 0.8], [7, 0.85], [13, 1]],
  yaw: 0,
  pitch: [[0, 7], [8, 7.5], [14, 7], [19.5, 6.5], [23.8, -5.5], [27, -5.5], [36, -4]],
  lift: 19.8,
  climb: [[23.8, [-8, 20, -8]], [27, [-16, 42, -8]], [31.5, [-30, 100, 6]], [36, [-42, 150, 24]]],
  endW: [[27, 0], [35, 1]], endLook: [30, 85, -40],
  squidO: { d: 88, arrive: 5, r: -22, side: -1, fwd: 0.9, speed: 5, dur: 14 },
  fleet: { n: 9, startAt: 0.36 },
  fov: [[0, 50], [10, 50], [16, 43], [19.8, 43], [23.8, 56], [36, 50]],
  exposure: [[0, -0.1], [12, -0.1], [16, 0.1]],
  bankD: [[0, 0.11], [5, 0.095], [9, 0.06], [12.5, 0.022], [15, 0]],
  bankE: [[0, 0.16], [7, 0.2], [14, 0.45]],
};

export const blackLake = {
  id: 'black_lake', title: 'Above the Black Lake', titleZh: '黑湖之上', kind: 'spectacle', duration: 36,
  description: 'A lantern boat rounds Raven Head through the fog and Hogwarts is revealed over the lake.',
  build: (K) => ({ fadeIn: 1.5, fadeOut: 2, mood: 'night', shots: [lakeShot(K, FULL)] }),
};

export const SHORT = {
  ...FULL, dur: 15, short: true,
  sched: [[0, -22], [3.5, -3], [5, 8], [9, 35], [15, 62]],
  owl: 0.1, reveal: 4.8, bolt: 7.4, squid: 7.4,
  hold: [[0, [3.3, 0.2, -2.6]], [3.5, [3.3, 0.25, -4]], [6.5, [3.0, 0.4, -7.5]], [8.5, [3.4, 0.7, -9.5]]],
  keep: [[0, 1], [3, 1], [6.5, 0.6], [8.5, 0.45]], lampOff: [[0, 15], [3, 15], [6, 27]],
  aim: [[0, 0.8], [2.5, 0.85], [5.3, 1]],
  yaw: 0,
  pitch: [[0, 7], [5, 7], [8.5, 6.5], [11, -5.5], [12.6, -5.5], [15, -4]],
  lift: 8.5,
  climb: [[11, [-7, 20, -6]], [12.8, [-14, 48, -6]], [15, [-22, 95, 2]]],
  endW: [[12.4, 0], [15, 0.8]],
  squidO: { d: 84, arrive: 3.8, r: -24, side: -1, fwd: 0.9, speed: 6, dur: 12 },
  fleet: { n: 9, startAt: 0.45 },
  fov: [[0, 50], [3.5, 50], [7, 43], [8.5, 43], [11, 56], [15, 50]],
  exposure: [[0, -0.1], [4.5, -0.1], [7, 0.1]],
  fog: [[0, 0.12], [3, 0.1], [6, 0.03]],
  bankD: [[0, 0.1], [2.2, 0.08], [4.5, 0.03], [6, 0]],
  bankE: [[0, 0.16], [3, 0.22], [6, 0.45]],
};
export const blackLake15 = {
  id: 'black_lake_15', title: 'Above the Black Lake (15 s)', titleZh: '黑湖揭幕', kind: 'trailer', duration: 15,
  description: 'Fifteen-second cut of the Black Lake reveal.',
  build: (K) => ({ fadeIn: 0.4, fadeOut: 0.8, mood: 'night', shots: [lakeShot(K, SHORT)] }),
};
export { FULL as LAKE_FULL };
