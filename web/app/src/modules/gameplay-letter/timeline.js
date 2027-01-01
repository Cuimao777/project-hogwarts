// The canonical (hands-free) timeline. Pure data, shared by picture and sound.

// [id, duration, gate?]  A gate holds at the end of its segment until the player acts.
// gate.auto = pause used in autoplay (included in the canonical timeline); gate.wait = patience in interactive play.
const DEF = [
  ['room', 15],
  ['knock', 7, { id: 'approach', auto: 1.5, wait: 14, zh: '走近窗边', en: 'Go to the window', key: 'W' }],
  ['walk', 7],
  ['meet', 17, { id: 'take', auto: 1.5, wait: 12, zh: '接过信', en: 'Take the letter', key: 'E' }],
  ['take', 7],
  ['awaken', 11],
  ['unmake', 24],
  ['drift', 7],
  ['reveal', 22],
  ['land', 11, { id: 'open', auto: 1.5, wait: 12, zh: '拆开信', en: 'Open the letter', key: 'E' }],
  ['open', 8],
  ['read', 27],
  ['rise', 30],
];

export const SEG = [], AT = {};
let t = 0;
for (const [id, dur, gate] of DEF) {
  const s = { id, t0: t, dur, t1: t + dur, gate: gate || null, i: SEG.length };
  SEG.push(s); AT[id] = s;
  t += dur + (gate ? gate.auto : 0);
}
export const DURATION = t;
export const at = (id, off = 0) => AT[id].t0 + off;
/** Accepts seconds, a beat id, or 'beat:offset' / 'beat+offset'. */
export function parseTime(t) {
  if (t === undefined || t === null || t === '') return 0;
  if (typeof t === 'number' || !isNaN(+t)) return +t;
  const m = /^([a-z]+)(?:[:+@ ]?(-?[\d.]+))?$/i.exec(String(t).trim());
  const s = m && AT[m[1].toLowerCase()];
  return s ? s.t0 + (+m[2] || 0) : 0;
}

/** Locate canonical time. Returns {seg, lt, held} where held is seconds spent in the gate. */
export function locate(time) {
  for (let i = SEG.length - 1; i >= 0; i--) {
    const s = SEG[i];
    if (time >= s.t0) { const lt = time - s.t0; return { seg: s, lt: Math.min(lt, s.dur), held: Math.max(0, lt - s.dur) }; }
  }
  return { seg: SEG[0], lt: 0, held: 0 };
}

// ---- beats inside segments (seconds from segment start)
export const KNOCKS = [0.6, 1.05, 1.5, 4.2, 4.6];
export const STEPS = [2.3, 3.0, 3.7, 4.4, 5.1, 5.8];
export const MEET = { look: 0, sash0: 3.2, sash1: 5.6, hop0: 6.2, hop1: 7.0, shake0: 8.0, shake1: 9.6, tilt: 11.0, offer: 13.5 };
export const UNMAKE = { owlOff: 0.2, dis0: 0.5, look0: 12.5, build0: 14.0, build1: 21.5, lamp: 18.0 };
export const REVEAL = { part0: 1.0, part1: 13 };
export const LAND = { touch: 6.0, down0: 7.5 };
export const OPEN = { crack: 1.0, flap0: 1.6, flap1: 3.0, slide0: 2.8, slide1: 4.4, f2a: 4.6, f2b: 6.0, f1a: 5.8, f1b: 7.3 };
// writing: [start, end] for each of the four lines
export const WRITE = [[1.0, 4.6], [5.0, 7.6], [10.6, 14.8], [15.2, 17.6]];
