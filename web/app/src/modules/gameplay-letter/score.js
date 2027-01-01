// The score and the cue sheet. An original theme in D, in a slow 4/4.
import { AT, DURATION, KNOCKS, STEPS, MEET, UNMAKE, REVEAL, LAND, OPEN, WRITE } from './timeline.js';
import { rand } from './synth.js';

const T = (id, o = 0) => AT[id].t0 + o;
const N = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const n = (s) => { const m = /^([A-G])(#|b)?(\d)$/.exec(s); return 12 * (+m[3] + 1) + N[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0); };
const ch = (s) => s.split(' ').map(n);

// Harmony: [bass, ...upper voices]
const H = {
  D: ch('D2 A3 D4 F#4 A4'), Dadd9: ch('D2 A3 E4 F#4 A4'), 'G/B': ch('B1 B3 D4 G4 A4'), G: ch('G1 B3 D4 G4 B4'), Gmaj7: ch('G1 B3 D4 F#4 B4'),
  Em7: ch('E2 B3 D4 G4 B4'), Asus: ch('A1 A3 D4 E4 A4'), A: ch('A1 A3 C#4 E4 A4'), Bm: ch('B1 B3 D4 F#4 B4'), Bm7: ch('B1 A3 D4 F#4 A4'),
  'F#m': ch('F#2 A3 C#4 F#4 A4'), 'D/F#': ch('F#2 A3 D4 F#4 A4'), Em9: ch('E2 B3 D4 F#4 G4'), A7sus: ch('A1 G3 D4 E4 A4'), Bb: ch('A#1 A#3 D4 F4 A#4'), C: ch('C2 G3 C4 E4 G4'),
};

// The theme: eight bars, [note, beats]. It climbs a fourth, leans on the ninth, and comes home by step.
const THEME = [
  ['D', [['F#4', 1], ['A4', 1], ['E5', 2]]],
  ['Gmaj7', [['D5', 1.5], ['B4', 0.5], ['A4', 2]]],
  ['Em7', [['G4', 1], ['B4', 1], ['F#5', 2]]],
  ['Asus', [['E5', 3], ['C#5', 1]]],
  ['Bm', [['D5', 1], ['F#5', 1], ['B5', 2]]],
  ['G', [['A5', 1.5], ['G5', 0.5], ['D5', 2]]],
  ['Em9', [['E5', 1], ['G5', 1], ['F#5', 1], ['E5', 1]]],
  ['D', [['D5', 4]]],
];
// second chord inside some bars
const SPLIT = { 3: 'A', 6: 'A7sus' };

export function compose() {
  const ev = [], R = rand(2027);
  const note = (inst, t, m, dur, vel, o = {}) => ev.push({ t: Math.max(0, t), inst, m, dur, vel, ...o });
  const sfx = (name, t, vel = 1, o = {}) => ev.push({ t, sfx: name, v: o.v || 0, vel, ...o });
  const pad = (inst, t, chord, dur, vel, o = {}) => { const c = typeof chord === 'string' ? H[chord] : chord; c.forEach((m, i) => { if (i === 0 && !o.bass) return; note(inst, t + (o.spread || 0) * i, m + (o.tr || 0), dur, vel * (i === 0 ? 1.1 : 1), { att: o.att ?? 1.5, rel: o.rel ?? 2, pan: (i - 2) * 0.2 }); }); };
  const bass = (t, chord, dur, vel, o = {}) => { const b = H[chord][0]; note('str', t, b < 36 ? b + 12 : b, dur, vel, { att: o.att ?? 1, rel: o.rel ?? 2 }); if (o.low) note('str', t, b < 36 ? b + 24 : b + 12, dur, vel * 0.6, { att: o.att ?? 1, rel: o.rel ?? 2 }); };
  const arp = (inst, t, chord, beat, count, vel, o = {}) => {
    const c = H[chord], tones = [c[1], c[2], c[3], c[4], c[2] + 12, c[3] + 12, c[4] + 12].map((m) => m + (o.tr || 0));
    const pat = o.pat || [0, 1, 2, 3, 4, 3, 2, 1];
    for (let i = 0; i < count; i++) note(inst, t + i * beat + R.n() * 0.008, tones[pat[i % pat.length] % tones.length], beat * 3, vel * (i % 4 === 0 ? 1.15 : 0.85 + R() * 0.2) * (o.ramp ? o.ramp(i / count) : 1), { pan: ((i % 5) - 2) * 0.15 });
  };
  const melody = (inst, t, beat, bars, vel, o = {}) => {
    let tt = t;
    for (const b of bars) for (const [nm, len] of THEME[b][1]) { note(inst, tt + R.n() * 0.01, n(nm) + (o.tr || 0), len * beat * (o.leg ?? 1.05), vel * (0.9 + R() * 0.15), { att: o.att, rel: o.rel, pan: o.pan || 0 }); tt += len * beat; }
    return tt;
  };
  const harmony = (t, beat, bars, fn) => bars.forEach((b, i) => {
    const t0 = t + i * 4 * beat;
    if (SPLIT[b]) { fn(THEME[b][0], t0, 2 * beat, b); fn(SPLIT[b], t0 + 2 * beat, 2 * beat, b); } else fn(THEME[b][0], t0, 4 * beat, b);
  });

  // ------------------------------------------------------------ foley
  KNOCKS.forEach((k, i) => sfx('knock', T('knock', k), 0.5 + (i % 2) * 0.08, { v: i % 3, pan: i < 3 ? 0.6 : 0.15, verb: 0.15 }));
  sfx('chair', T('walk', 0.1), 0.22, { verb: 0.1 });
  STEPS.forEach((s, i) => sfx('step', T('walk', s), 0.3, { v: i % 3, pan: i % 2 ? 0.1 : -0.1, verb: 0.1 }));
  sfx('latch', T('meet', MEET.sash0 - 0.3), 0.4, { pan: -0.2, verb: 0.1 });
  for (let i = 0; i < 2; i++) sfx('flap', T('meet', MEET.hop0 + i * 0.35), 0.25, { v: i });
  sfx('step', T('meet', MEET.hop1), 0.12, { v: 1, rate: 1.8 });
  sfx('shake', T('meet', MEET.shake0), 0.28);
  sfx('hoot', T('meet', MEET.tilt + 0.2), 0.16, { verb: 0.25 });
  sfx('paper', T('take', 0.1), 0.35, { v: 1 });
  sfx('powerdown', T('awaken', 1.0), 0.18, { pan: -0.4 });
  for (let i = 0; i < 7; i++) sfx('flap', T('unmake', UNMAKE.owlOff + i * 0.42), 0.3 * (1 - i / 8), { v: i % 3, pan: 0.1 + i * 0.06 });
  for (let i = 0; i < 26; i++) sfx('paper', T('unmake', UNMAKE.dis0 + 1 + i * 0.55 + R() * 0.4), 0.12 + R() * 0.12, { v: i % 3, pan: R.n() * 0.8, rate: R.r(0.8, 1.3), verb: 0.4 });
  sfx('creak', T('unmake', 19), 0.25, { v: 0 }); sfx('creak', T('unmake', 21.5), 0.2, { v: 1, pan: 0.3 });
  sfx('ignite', T('unmake', UNMAKE.lamp), 0.25, { pan: -0.3 });
  for (let t = T('drift', 3); t < T('rise', 8); t += R.r(6, 11)) if (t < T('open') || t > T('rise')) sfx('creak', t, 0.1, { v: Math.floor(R() * 3), pan: R.n() * 0.5 });
  for (let i = 0; i < 5; i++) sfx('flap', T('reveal', 6 + i * 0.42), 0.16, { v: i % 3, pan: 0.5 - i * 0.2 });
  sfx('bell', T('reveal', 19.2), 0.14, { verb: 0.8, pan: -0.1 });
  for (let i = 0; i < 8; i++) sfx('flap', T('land', LAND.touch - 3.2 + i * 0.4), 0.06 + i * 0.025, { v: i % 3, pan: 0.5 - i * 0.06 });
  sfx('step', T('land', LAND.touch), 0.2, { v: 2, rate: 1.5 });
  sfx('hoot', T('land', LAND.touch + 1.2), 0.14, { verb: 0.4, ext: 'owl' });
  sfx('hoot', T('drift', 2.5), 0.06, { verb: 0.9, ext: 'owl', pan: -0.6 });
  sfx('paper', T('open', 0.2), 0.25, { v: 0 });
  sfx('crack', T('open', OPEN.crack), 0.3);
  sfx('paper', T('open', OPEN.flap0 + 0.1), 0.25, { v: 0, rate: 1.1 });
  sfx('slide', T('open', OPEN.slide0), 0.22);
  sfx('paper', T('open', OPEN.f2a), 0.3, { v: 2 });
  sfx('paper', T('open', OPEN.f1a + 0.1), 0.3, { v: 2, rate: 0.92 });
  WRITE.forEach(([a], i) => sfx('quill', T('read', a), 0.12, { v: i }));
  sfx('paper', T('rise', 1.5), 0.15, { v: 1 });
  sfx('bell', T('rise', 23.4), 0.12, { verb: 0.8 });

  // ------------------------------------------------------------ music
  // meet: the first, hesitant hint
  note('air', T('meet', 0.5), n('A5'), 9, 0.05, { att: 4, rel: 4 });
  note('str', T('meet', 6), n('D3'), 10, 0.07, { att: 5, rel: 4 });
  [['F#4', 0], ['A4', 1.1], ['E5', 2.2]].forEach(([m, o]) => note('piano', T('meet', MEET.tilt - 0.6 + o), n(m), 3, 0.32));
  note('glass', T('meet', MEET.offer + 0.5), n('A5'), 2, 0.10, { pan: 0.2 });

  // take: recognition
  pad('str', T('take', 0.8), 'Dadd9', 6.5, 0.055, { att: 3, rel: 3, bass: true });
  [['D5', 0], ['B4', 1.6], ['A4', 2.2]].forEach(([m, o]) => note('piano', T('take', 2.4 + o), n(m), 3, 0.3));
  note('piano', T('take', 2.4), n('G2'), 4, 0.25);

  // awaken: lights fail, something stirs
  note('str', T('awaken', 0.5), n('B2'), 10, 0.09, { att: 3, rel: 3 });
  note('str', T('awaken', 2), n('F#3'), 9, 0.06, { att: 4, rel: 3 });
  for (let i = 0; i < 16; i++) note('glass', T('awaken', 3.8 + i * 0.45 + R() * 0.2), ch('F#5 A5 B5 D6 E6 F#6 A6')[Math.floor(R() * 7)], 2, 0.04 + i * 0.004, { pan: R.n() * 0.7 });
  arp('harp', T('awaken', 6), 'Bm7', 0.3, 8, 0.16, { ramp: (u) => 0.5 + u });
  arp('harp', T('awaken', 8.5), 'Gmaj7', 0.3, 8, 0.2);
  pad('str', T('awaken', 7), 'Gmaj7', 4.5, 0.08, { att: 3, rel: 2 });

  // unmake: the world lifts away. 6 chords of 4 s.
  {
    const prog = ['D', 'G/B', 'Em7', 'Asus', 'Bm', 'G'], t0 = T('unmake', 0), L = 4;
    prog.forEach((c, i) => {
      const t = t0 + i * L, k = [0.7, 0.85, 1.0, 1.1, 1.0, 0.75][i];
      pad('str', t, c, L + 0.3, 0.085 * k, { att: 1.6, rel: 2.2 });
      bass(t, c, L + 0.3, 0.12 * k, { att: 1.5 });
      arp('harp', t, c, 0.25, 16, 0.13 * k, { pat: [0, 1, 2, 3, 4, 5, 4, 2], ramp: (u) => 0.7 + 0.5 * Math.sin(u * Math.PI) });
      if (i >= 2) pad('choir', t, c, L, 0.05 * k, { att: 2, rel: 2.5 });
      if (i >= 3) note('str', t, H[c][4] + 12, L, 0.05 * k, { att: 2, rel: 2 });
    });
    melody('piano', t0 + 0.5, 1.0, [0, 1], 0.34, { tr: 12 });
    melody('air', t0 + 8.5, 1.0, [2, 3], 0.12, { tr: 12, att: 0.3, rel: 0.8 });
    melody('piano', t0 + 16, 1.0, [4], 0.3);
    sfx('bloom', t0 + 0.5, 0.12, { verb: 0.6, music: true });
  }
  // drift: held breath
  pad('str', T('drift', 0), 'A7sus', 10.5, 0.06, { att: 2.5, rel: 3 });
  bass(T('drift', 0), 'Asus', 10.5, 0.07, { att: 3 });
  note('air', T('drift', 1), n('E5'), 6, 0.06, { att: 3, rel: 3 });
  note('glass', T('drift', 3), n('E6'), 2, 0.06); note('glass', T('drift', 5), n('A5'), 2, 0.06);
  sfx('swell', T('reveal', -1.5), 0.22, { verb: 0.5, music: true });

  // reveal: the theme in full. 6 bars at 0.8 s/beat = 19.2 s
  {
    const beat = 0.78, t0 = T('reveal', 3.5), bars = [0, 1, 4, 5, 6, 7];
    note('timp', t0, n('D2'), 3, 0.35);
    sfx('bloom', t0 - 0.3, 0.16, { verb: 0.6, music: true });
    harmony(t0, beat, bars, (c, t, d, b) => {
      const last = b === 7, dd = last ? d + 3 : d + 0.15;
      pad('str', t, c, dd, 0.13, { att: 0.5, rel: last ? 4 : 1.2 });
      pad('str', t, H[c].slice(2), dd, 0.06, { att: 0.8, rel: 1.5, tr: 12, bass: true });
      bass(t, c, dd, 0.2, { att: 0.4, rel: last ? 4 : 1.2, low: true });
      pad('choir', t, c, dd, 0.085, { att: 1, rel: last ? 4 : 1.5 });
      if (!last) arp('harp', t, c, beat / 2, Math.round((d / beat) * 2), 0.16, { pat: [0, 2, 3, 4, 5, 4, 3, 2] });
      else arp('harp', t, c, 0.12, 7, 0.16, { pat: [0, 1, 2, 3, 4, 5, 6] });
    });
    melody('horn', t0, beat, bars, 0.2, { tr: -12, att: 0.12, rel: 0.6, pan: -0.15 });
    melody('str', t0, beat, bars, 0.2, { att: 0.18, rel: 0.7, pan: 0.1 });
    melody('str', t0 + 8 * beat, beat, [4, 5, 6, 7], 0.09, { tr: 12, att: 0.25, rel: 0.8, pan: 0.25 });
    note('timp', t0 + 8 * beat, n('D2'), 3, 0.22, { rate: 0.8409 });
    note('timp', t0 + 20 * beat, n('D2'), 3, 0.2);
  }
  // land: settling
  pad('str', T('land', 2.5), 'Gmaj7', 4, 0.06, { att: 2.5, rel: 3 });
  pad('str', T('land', 6.5), 'Dadd9', 5, 0.05, { att: 2.5, rel: 4, bass: true });
  [['A4', 0], ['D5', 1.2], ['E5', 2.4]].forEach(([m, o]) => note('piano', T('land', 7.5 + o), n(m), 3, 0.2));

  // open & read: almost nothing
  note('str', T('open', 1), n('D3'), 8, 0.045, { att: 3, rel: 4 });
  note('glass', T('open', OPEN.crack + 0.1), n('D6'), 2, 0.06);
  note('air', T('open', 5), n('A5'), 5, 0.03, { att: 3, rel: 4 });
  const r = (o) => T('read', o);
  note('piano', r(WRITE[1][1] + 0.5), n('F#4'), 4, 0.2);
  note('piano', r(WRITE[1][1] + 0.52), n('D3'), 4, 0.16);
  note('piano', r(WRITE[1][1] + 1.7), n('A4'), 4, 0.17);
  note('str', r(WRITE[2][0]), n('G2'), 8, 0.04, { att: 4, rel: 4 });
  note('str', r(WRITE[2][0] + 1), n('D4'), 7, 0.025, { att: 4, rel: 4 });
  const e2 = WRITE[3][1];
  [['E5', 0.6], ['D5', 2.2], ['B4', 3.4], ['A4', 4.0]].forEach(([m, o]) => note('piano', r(e2 + o), n(m), 4, 0.17));
  note('piano', r(e2 + 0.6), n('B2'), 5, 0.14); note('piano', r(e2 + 4.0), n('G2'), 5, 0.14);
  pad('str', r(e2 + 2), 'Gmaj7', 8, 0.05, { att: 5, rel: 3 });

  // rise: reprise, broadening. 7 bars at 0.85 = 23.8 s
  {
    const beat = 0.85, t0 = T('rise', 3), bars = [0, 1, 2, 3, 4, 5, 7];
    melody('piano', t0, beat, [0, 1], 0.32);
    melody('air', t0 + 8 * beat, beat, [2, 3], 0.13, { tr: 12, att: 0.2, rel: 0.8 });
    melody('str', t0 + 8 * beat, beat, [2, 3, 4, 5, 7], 0.16, { att: 0.25, rel: 1 });
    melody('horn', t0 + 16 * beat, beat, [4, 5, 7], 0.15, { tr: -12, att: 0.2, rel: 1.2 });
    let i = 0;
    harmony(t0, beat, bars, (c, t, d, b) => {
      const k = Math.min(1, 0.45 + (t - t0) / 16), last = b === 7, dd = last ? 3.5 : d + 0.15;
      pad('str', t, c, dd, 0.12 * k, { att: 1.0, rel: last ? 5 : 1.5 });
      bass(t, c, dd, 0.17 * k, { att: 0.8, rel: last ? 5 : 1.5, low: k > 0.8 });
      if (k > 0.7) pad('choir', t, c, dd, 0.08 * k, { att: 1.5, rel: last ? 5 : 2 });
      if (!last) arp(i++ < 2 ? 'piano' : 'harp', t, c, beat / 2, Math.round((d / beat) * 2), 0.14, { pat: [0, 1, 2, 3, 4, 3, 2, 1] });
      else { arp('harp', t, c, 0.18, 7, 0.15, { pat: [0, 1, 2, 3, 4, 5, 6] }); note('glass', t + 1.5, n('A6'), 3, 0.07); note('glass', t + 2.6, n('D6'), 3, 0.07); note('timp', t, n('D2'), 3, 0.18); }
    });
  }
  ev.sort((a, b) => a.t - b.t);
  return ev;
}

// Continuous beds: gain over canonical time.
const S = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export const BEDMIX = {
  rainGlass: { g: 0.16, f: (t) => S(0, 3, t) * (0.8 + 0.3 * S(T('walk'), T('meet'), t)) * (1 - 0.6 * S(T('meet', 3), T('meet', 6), t)) * (1 - S(T('awaken', 3), T('awaken', 9), t)) },
  rainOpen: { g: 0.11, f: (t) => S(T('meet', MEET.sash0), T('meet', MEET.sash1), t) * (1 - S(T('awaken', 3), T('awaken', 9), t)) },
  hum: { g: 0.028, f: (t) => S(0, 3, t) * (1 - S(T('awaken', 1), T('awaken', 4), t)) },
  city: { g: 0.06, f: (t) => S(0, 4, t) * (1 + 0.6 * S(T('meet', 3), T('meet', 6), t)) * (1 - S(T('awaken', 3), T('awaken', 9), t)) },
  clock: { g: 0.14, f: (t) => (t > 0.5 && t < T('awaken', 3) ? 1 : 0) },
  shimmer: { g: 0.14, music: true, f: (t) => S(T('awaken', 4), T('unmake', 4), t) * (1 - S(T('unmake', 16), T('drift', 3), t)) },
  flutter: { g: 0.22, f: (t) => S(T('unmake', 1), T('unmake', 7), t) * (1 - S(T('unmake', 15), T('unmake', 23), t)) },
  lake: { g: 0.36, f: (t) => S(T('unmake', 12), T('drift'), t) * (1 - 0.55 * S(T('open'), T('read'), t) * (1 - S(T('rise'), T('rise', 5), t))) * (1 - S(T('rise', 8), T('rise', 16), t)) },
  wind: { g: 0.13, f: (t) => S(T('unmake', 8), T('drift'), t) * (1 - 0.6 * S(T('open'), T('read'), t)) + 0.9 * S(T('rise', 6), T('rise', 20), t) * (1 - 0.5 * S(DURATION - 6, DURATION, t)) },
};
