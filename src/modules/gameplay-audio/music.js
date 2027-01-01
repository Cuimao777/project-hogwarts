// Generative chamber-orchestral score. Original material: modal harmony, motif development, long rests.
import { rng, mtof, clamp } from './dsp.js';
import { zoneOf } from './instruments.js';

// Scale steps (semitones) and chord vocab as [rootOffset, ...intervals].
const SC = { dorian: [0, 2, 3, 5, 7, 9, 10], lydian: [0, 2, 4, 6, 7, 9, 11], ionian: [0, 2, 4, 5, 7, 9, 11], aeolian: [0, 2, 3, 5, 7, 8, 10], mixo: [0, 2, 4, 5, 7, 9, 10], phryg: [0, 1, 3, 5, 7, 8, 10] };
const maj = (r) => [r, 0, 4, 7], min = (r) => [r, 0, 3, 7], maj7 = (r) => [r, 0, 4, 7, 11], min7 = (r) => [r, 0, 3, 7, 10], add9 = (r) => [r, 0, 4, 7, 14], madd9 = (r) => [r, 0, 3, 7, 14], sus = (r) => [r, 0, 5, 7, 14], dom = (r) => [r, 0, 4, 7, 10];

// Motifs: [scaleDegree, beats]. Degree 0 = tonic. Written for this project.
const MOTIFS = {
  wander: [[[4, 1.5], [5, 0.5], [7, 1], [6, 1], [4, 2], [2, 1], [3, 1]], [[0, 1], [2, 1], [4, 1.5], [3, 0.5], [1, 2], [-1, 1], [0, 1]], [[7, 1], [6, 0.5], [4, 0.5], [5, 2], [3, 1], [4, 3]]],
  hush: [[[2, 2], [4, 1], [7, 3], [6, 2]], [[4, 3], [3, 1], [1, 2], [0, 2]], [[0, 1.5], [1, 0.5], [4, 4]]],
  awe: [[[0, 1], [4, 1], [8, 2], [7, 1], [8, 1], [9, 2]], [[4, 0.5], [7, 0.5], [9, 1], [11, 2], [10, 1], [9, 1], [8, 2]], [[7, 2], [8, 1], [10, 1], [9, 3], [7, 1]]],
  dread: [[[0, 3], [1, 1], [0, 4]], [[4, 2], [5, 2], [4, 4]], [[0, 1], [0, 1], [3, 2], [1, 4]]],
  dawn: [[[0, 2], [4, 2], [5, 1], [7, 3], [9, 2], [8, 1], [7, 1], [8, 4]], [[4, 1], [7, 3], [8, 2], [11, 2], [10, 3], [9, 1], [7, 4]]],
};

export const MOODS = {
  exploration: { key: 50, scale: 'dorian', bpm: 76, bar: 4, motif: 'wander', level: 0.8, rest: [14, 34], phrases: [3, 5],
    progs: [[madd9(0), maj(5), add9(10), sus(7)], [min7(0), maj7(3), maj(5), min(0)], [add9(3), maj(10), min7(0), sus(5)], [min(0), min7(7), maj7(3), add9(5)]],
    lead: ['celesta', 'flute', 'harp'], arp: 0.55, strings: 0.5, brass: 0.12, density: 0.7 },
  night: { key: 45, scale: 'aeolian', bpm: 54, bar: 4, motif: 'hush', level: 0.7, rest: [18, 40], phrases: [2, 4],
    progs: [[madd9(0), maj7(8), maj7(3), sus(10)], [min7(0), min7(5), maj7(8), madd9(0)], [maj7(8), add9(10), madd9(0), min(0)]],
    lead: ['celesta', 'celesta', 'flute'], arp: 0.3, strings: 0.42, brass: 0, density: 0.45 },
  wonder: { key: 53, scale: 'lydian', bpm: 66, bar: 4, motif: 'awe', level: 0.9, rest: [10, 24], phrases: [3, 4],
    progs: [[add9(0), maj(2), min7(9), add9(7)], [maj7(0), add9(2), min7(4), sus(7)], [add9(0), maj(2), min7(9), maj(7)]],
    lead: ['celesta', 'horn', 'flute'], arp: 0.9, strings: 0.7, brass: 0.35, density: 0.8, gliss: true },
  tension: { key: 40, scale: 'phryg', bpm: 60, bar: 4, motif: 'dread', level: 0.85, rest: [4, 10], phrases: [3, 5],
    progs: [[[0, 0, 7, 12], [1, 0, 4, 7], [0, 0, 6, 12], [0, 0, 3, 7]], [[0, 0, 3, 7], [-2, 0, 3, 6], [1, 0, 4, 11], [0, 0, 7, 13]]],
    lead: ['lowstr', 'pizz'], arp: 0, strings: 0.6, brass: 0.55, density: 0.5, pulse: true },
  reveal: { key: 50, scale: 'ionian', bpm: 63, bar: 4, motif: 'dawn', level: 1.0, rest: [6, 12], phrases: [2, 3], through: true,
    progs: [[madd9(9), add9(5), maj(0), sus(7)], [add9(5), maj(7), madd9(9), dom(7)], [add9(0), min7(4), maj7(5), add9(7)], [maj(8), maj(10), add9(0), add9(0)]],
    lead: ['horn', 'violins'], arp: 1, strings: 1, brass: 0.8, density: 1, gliss: true },
};
export const MOOD_ALIASES = { explore: 'exploration', exploring: 'exploration', calm: 'exploration', day: 'exploration', adventure: 'exploration', default: 'exploration', peaceful: 'exploration',
  nocturnal: 'night', mystery: 'night', mysterious: 'night', quiet: 'night', sad: 'night', melancholy: 'night',
  awe: 'wonder', magic: 'wonder', magical: 'wonder', majestic: 'wonder', joy: 'wonder', flight: 'wonder',
  danger: 'tension', suspense: 'tension', dark: 'tension', fear: 'tension', threat: 'tension', ominous: 'tension', combat: 'tension',
  epic: 'reveal', triumph: 'reveal', climax: 'reveal', finale: 'reveal', emotional: 'reveal', arrival: 'reveal',
  none: 'silence', off: 'silence', stop: 'silence', silent: 'silence', mute: 'silence' };
export const normMood = (m) => { if (m === null || m === undefined || m === false) return 'silence'; const k = String(m).toLowerCase(); return MOODS[k] || k === 'silence' || k === 'auto' ? k : MOOD_ALIASES[k] || null; };

export class Score {
  /** out: destination node; verb: reverb send; bank: key -> AudioBuffer|null */
  constructor(ac, out, verb, bank, { seed = 1, offline = false } = {}) {
    this.ac = ac; this.out = out; this.verb = verb; this.bank = bank; this.R = rng(seed); this.offline = offline;
    this.mood = 'silence'; this.sec = null; this.sections = [];
    this.waves = this.makeWaves();
  }
  makeWaves() {
    const mk = (n, fn) => { const re = new Float32Array(n), im = new Float32Array(n); for (let k = 1; k < n; k++) im[k] = fn(k); return this.ac.createPeriodicWave(re, im); };
    return {
      str: mk(32, (k) => (1 / k) * (k === 2 ? 1.2 : 1) * (k > 12 ? 0.6 : 1)),
      brass: mk(24, (k) => Math.pow(1 / k, 0.8) * (k < 6 ? 1.1 : 0.8)),
      flute: mk(8, (k) => [0, 1, 0.28, 0.12, 0.04, 0.02, 0.01, 0.005][k]),
      choir: mk(32, (k) => (1 / Math.sqrt(k)) * (Math.exp(-(((k - 3) / 1.5) ** 2)) + 0.6 * Math.exp(-(((k - 6) / 1.5) ** 2)) + 0.15)),
    };
  }

  // ------------------------------------------------------------ conducting
  setMood(m, t, { immediate = false } = {}) {
    if (m === this.mood) return;
    this.mood = m;
    if (this.sec) { this.fadeOut(this.sec, t, immediate ? 0.8 : 3.5); this.sec = null; }
    if (!MOODS[m]) return;
    const g = this.ac.createGain(), s = this.ac.createGain();
    g.gain.value = 0; g.connect(this.out); s.gain.value = 0; s.connect(this.verb);
    const lvl = MOODS[m].level, fin = immediate ? 0.05 : 1.5, t0 = t + (immediate || !this.sections.length ? 0.05 : 1.2);
    for (const n of [g, s]) { n.gain.setValueAtTime(0, t); n.gain.setValueAtTime(0, t0); n.gain.linearRampToValueAtTime(lvl, t0 + fin); }
    this.sec = { m, M: MOODS[m], g, s, next: t0 + 0.05, phrase: 0, left: 0, bar: 0, voices: 0, end: Infinity };
    this.sections.push(this.sec);
  }
  fadeOut(sec, t, d) {
    for (const n of [sec.g, sec.s]) { n.gain.cancelScheduledValues(t); n.gain.setTargetAtTime(0, t, d / 4); }
    sec.end = t + d * 1.5;
  }
  /** Schedule everything that starts before `until`. */
  tick(until, now = 0) {
    const S = this.sec;
    if (this.sections.length > 1 || (this.sections[0] && this.sections[0].end < now)) {
      if (!this.offline) this.sections = this.sections.filter((s) => { if (s.end < now) { s.g.disconnect(); s.s.disconnect(); return false; } return true; });
    }
    if (!S) return;
    if (S.next < now - 1) S.next = now + 0.1; // tab was asleep
    let guard = 0;
    while (S.next < until && guard++ < 400) this.bar(S);
  }

  // ------------------------------------------------------------ composition
  deg(M, d, base) { const sc = SC[M.scale], o = Math.floor(d / 7), i = ((d % 7) + 7) % 7; return base + o * 12 + sc[i]; }
  chordNotes(M, ch, lo, hi) {
    const pcs = ch.slice(1).map((i) => (((M.key + ch[0] + i) % 12) + 12) % 12), out = [];
    for (let n = lo; n <= hi; n++) if (pcs.includes(n % 12)) out.push(n);
    return out;
  }
  nearest(list, n) { let b = list[0]; for (const x of list) if (Math.abs(x - n) < Math.abs(b - n)) b = x; return b; }

  newPhrase(S) {
    const { M, m } = S, R = this.R;
    if (S.left <= 0) {
      if (S.phrase > 0 && !S.rested) { S.rested = true; S.next += this.offline ? R.r(1.5, 3) : R.r(M.rest[0], M.rest[1]); return false; }
      S.rested = false; S.left = R.i(M.phrases[0], M.phrases[1]); S.idx = 0; S.total = S.left;
      S.motif = R.pick(MOTIFS[M.motif]);
      S.leadI = R.i(0, M.lead.length - 1);
      if (m === 'reveal') S.left = S.total = 4;
    }
    S.prog = M.through ? M.progs[S.idx % M.progs.length] : S.idx === 0 ? M.progs[R.i(0, 1) % M.progs.length] : R.pick(M.progs);
    S.lead = M.lead[(S.leadI + (S.idx > 0 && R() < 0.5 ? 1 : 0)) % M.lead.length];
    if (m === 'reveal') S.lead = ['celesta', 'horn', 'violins', 'violins'][S.idx];
    S.inten = M.through ? [0.35, 0.6, 0.9, 1][S.idx] : 0.55 + 0.45 * Math.sin(((S.idx + 0.5) / S.total) * Math.PI);
    S.shift = S.idx === 0 || M.through ? 0 : R.pick([0, 2, -1, 1, 3, -2]);
    S.mel = this.develop(S);
    S.bar = 0; S.left--; S.idx++; S.phrase++;
    return true;
  }
  /** Vary the motif: transpose, invert fragments, re-rhythm, and cadence home on the last phrase. */
  develop(S) {
    const R = this.R, M = S.M;
    if (!M.through && S.idx > 0 && R() > M.density + 0.25) return [];
    let src = S.motif.map((n) => n.slice());
    if (M.through) src = MOTIFS.dawn[S.idx % 2].map((n) => n.slice());
    else if (S.idx > 0) {
      const op = R.i(0, 3);
      if (op === 0) src = src.map(([d, b]) => [src[0][0] * 2 - d, b]);                       // inversion
      else if (op === 1) src = [...src.slice(0, 3), ...src.slice(0, 3).map(([d, b]) => [d + 1, b]), [src[2 % src.length][0], 2]]; // sequence
      else if (op === 2) src = R.pick(MOTIFS[M.motif]).map((n) => n.slice());
      else src = src.map(([d, b], i) => [d + (i % 3 === 2 ? R.pick([-1, 1]) : 0), b]);
    }
    const total = M.bar * 4 * (M.through ? 1 : 1);
    const out = []; let t = M.through || S.m === 'tension' ? 0 : R.pick([0, 0, 1, 2]);
    const stretch = !M.through && S.m !== 'tension' && src.reduce((a, n) => a + n[1], 0) <= 8 && R() < 0.3 ? 1.5 : 1;
    let k = 0;
    while (t < total - 2 && k < 40) {
      const [d, b] = src[k % src.length];
      const rep = Math.floor(k / src.length);
      if (rep > 0 && (k % src.length === 0) && (M.through ? false : R() < 0.5)) break;
      const len = Math.min(b * stretch, total - t);
      out.push({ t, d: d + S.shift + (rep ? (M.through ? 0 : -1 * rep) : 0) + (M.through && rep ? 2 : 0), len });
      t += len; k++;
      if (!M.through && R() < 0.08) t += 1;
    }
    if (out.length) { const L = out[out.length - 1]; L.len = Math.max(L.len, Math.min(4, total - L.t)); L.cad = true; }
    return out;
  }

  bar(S) {
    if (S.bar === 0 || !S.prog) { if (!this.newPhrase(S)) return; }
    const { M, m } = S, R = this.R, beat = 60 / M.bpm, len = beat * M.bar, t = S.next;
    const ch = M.progs && S.prog[S.bar % S.prog.length];
    const last = S.bar === 3 && S.left === 0;
    const I = S.inten, hold = last ? len * 1.8 : len;
    const rootPc = M.key + ch[0];
    let bass = rootPc; while (bass > 47) bass -= 12; while (bass < 36) bass += 12;

    // --- strings bed ---
    const sv = M.strings * I;
    if (sv > 0.05) {
      const tones = this.chordNotes(M, ch, 52, 72);
      const prev = S.voicing || [55, 60, 64, 67];
      const voicing = []; const pool = tones.slice();
      for (const p of prev) { if (!pool.length) break; const n = this.nearest(pool.filter((x) => !voicing.some((v) => Math.abs(v - x) < 3)).concat(pool.length ? [] : [p]).length ? pool.filter((x) => !voicing.some((v) => Math.abs(v - x) < 3)) : pool, p + R.n() * 1.5); voicing.push(n); pool.splice(pool.indexOf(n), 1); }
      S.voicing = voicing;
      const att = m === 'tension' ? 1.5 : Math.min(1.6, len * 0.4);
      this.strings(S, bass + 12 >= 52 ? bass : bass + 12, t, hold, 0.11 * sv + 0.03, att, 1.8, -0.2);
      voicing.slice(0, m === 'night' ? 3 : 4).forEach((n, i) => this.strings(S, n, t + i * 0.03, hold, (0.06 * sv + 0.012) * (m === 'tension' ? 0.7 : 1), att, 2.0, (i - 1.5) * 0.35, m === 'tension'));
      if ((m === 'wonder' || m === 'reveal') && I > 0.5) this.strings(S, this.nearest(this.chordNotes(M, ch, 76, 88), 81), t, hold, 0.03 * I, 2, 2.5, 0.4);
    }
    // --- low brass ---
    const bv = M.brass * I * (m === 'exploration' ? (S.idx === 2 ? 1 : 0) : 1);
    if (bv > 0.08) {
      this.brass(S, bass, t, hold, 0.10 * bv, m === 'reveal' ? 0.5 : 1.4);
      this.brass(S, bass + 7, t + 0.05, hold, 0.07 * bv, m === 'reveal' ? 0.6 : 1.6);
      if (m === 'reveal' && I > 0.8) this.brass(S, bass + 12 + ch[2], t + 0.05, hold, 0.05 * bv, 0.6);
    }
    if (m === 'reveal' && I > 0.8) for (const n of this.chordNotes(M, ch, 60, 72).slice(0, 3)) this.choir(S, n, t, hold, 0.035);

    // --- harp ---
    if (R() < M.arp * (0.5 + I * 0.6) || (M.through && S.bar >= 0)) {
      const notes = this.chordNotes(M, ch, 48, 84);
      const start = Math.max(0, notes.indexOf(this.nearest(notes, bass + 12)));
      const style = S.arpStyle && S.bar ? S.arpStyle : (S.arpStyle = R.i(0, 2));
      const slow = m === 'night';
      const steps = slow ? 4 : 8, pats = [[0, 2, 4, 5, 7, 5, 4, 2], [0, 1, 2, 3, 4, 5, 6, 7], [0, 4, 2, 5, 3, 6, 4, 7]];
      if (M.gliss && S.bar === 0 && R() < 0.7) for (let i = 0; i < 12; i++) this.note(S, 'harp', this.deg(M, i, M.key + 12), t - 0.0 + i * 0.045, 0.10 + i * 0.006);
      else for (let i = 0; i < steps; i++) {
        if (last && i > 4) break;
        const n = notes[Math.min(notes.length - 1, start + pats[style][slow ? i * 2 : i])];
        this.note(S, 'harp', n, t + (i * len) / steps + R.n() * 0.008, (0.16 + (i === 0 ? 0.06 : 0)) * (0.6 + 0.5 * I));
      }
    }
    // --- pulse & percussion ---
    if (M.pulse) {
      const pat = S.idx % 2 ? [0, 1.5, 2, 3.5] : [0, 0.75, 2, 2.75, 3.5];
      for (const b of pat) this.note(S, 'pizz', bass + 12 + (b === 3.5 && R() < 0.4 ? 1 : 0), t + b * beat, 0.32 * (0.6 + I * 0.5));
      if (S.bar % 2 === 0) this.hit(S, 'timp:40', t, 0.35 * I + 0.1);
      if (R() < 0.3) this.note(S, 'celesta', this.deg(M, R.pick([0, 1, 6]), 88), t + R.i(1, 3) * beat, 0.07);
    }
    if (m === 'reveal') {
      if (S.idx === 2 && S.bar === 3) { this.hit(S, 'swell:0', t + len - 3, 0.12); for (let i = 0; i < 12; i++) this.hit(S, 'timp:45', t + len - 1.5 + i * 0.125, 0.05 + i * 0.02); }
      if (S.idx >= 3 && S.bar === 0) this.hit(S, 'timp:38', t, 0.4);
      if (S.idx === 4 && S.bar === 0) { this.hit(S, 'boom:0', t, 0.4); this.hit(S, 'timp:38', t, 0.45); }
      if (S.idx === 4 && S.bar === 2) this.hit(S, 'timp:38', t, 0.5);
    }

    // --- melody ---
    const b0 = S.bar * M.bar;
    const range = { celesta: [72, 96, 12], harp: [60, 84, 12], flute: [67, 88, 12], horn: [53, 74, 0], violins: [67, 91, 12], lowstr: [40, 60, 0], pizz: [48, 67, 12] }[S.lead];
    for (const n of S.mel) {
      if (n.t < b0 || n.t >= b0 + M.bar) continue;
      let p = this.deg(M, n.d, M.key + range[2] + (M.key < 48 && range[2] ? 12 : 0));
      while (p < range[0]) p += 12; while (p > range[1]) p -= 12;
      const strong = n.t % 2 === 0 || n.len >= 2 || n.cad;
      if (strong && m !== 'tension') p = this.nearest(this.chordNotes(M, ch, range[0], range[1]), p);
      const at = t + (n.t - b0) * beat + R.n() * 0.01, d = n.len * beat * (n.cad ? 1.5 : 1), v = 0.7 + 0.3 * I;
      switch (S.lead) {
        case 'celesta': this.note(S, 'celesta', p, at, 0.3 * v); if (m === 'night' && R() < 0.3) this.note(S, 'celesta', p + 12 <= 100 ? p + 12 : p - 12, at + beat * 0.5, 0.06); break;
        case 'harp': this.note(S, 'harp', p, at, 0.4 * v); break;
        case 'pizz': this.note(S, 'pizz', p, at, 0.3 * v); break;
        case 'flute': this.flute(S, p, at, d, 0.1 * v); break;
        case 'horn': this.horn(S, p, at, d, 0.11 * v); break;
        case 'violins': this.strings(S, p, at, d, 0.11 * v, 0.25, 0.9, 0.15); this.note(S, 'celesta', Math.min(100, p + 12), at, 0.07); if (I > 0.95) this.horn(S, p - 12, at, d, 0.06); break;
        case 'lowstr': this.strings(S, p, at, d, 0.12 * v, 0.8, 1.5, -0.1); break;
      }
    }
    // stray celesta glints
    if ((m === 'night' || m === 'wonder') && R() < 0.5) { const g = this.chordNotes(M, ch, 84, 98); this.note(S, 'celesta', R.pick(g), t + R.r(0.5, 3.5) * beat, 0.06); }

    S.bar = (S.bar + 1) % 4;
    S.next = t + len + (last ? len * 0.8 : 0);
  }

  // ------------------------------------------------------------ voices
  dest(S, pan, send) {
    const ac = this.ac, g = ac.createGain(); g.gain.value = 0;
    let tail = g;
    if (pan && ac.createStereoPanner) { const p = ac.createStereoPanner(); p.pan.value = clamp(pan, -1, 1); g.connect(p); tail = p; }
    tail.connect(S.g);
    const s = ac.createGain(); s.gain.value = send; tail.connect(s); s.connect(S.s);
    return g;
  }
  note(S, inst, m, t, v) {
    const z = zoneOf(inst, m), b = this.bank(`${inst}:${z}`); if (!b) return;
    const src = this.ac.createBufferSource(); src.buffer = b; src.playbackRate.value = Math.pow(2, (m - z) / 12);
    const g = this.dest(S, clamp((m - 66) / 40, -0.6, 0.6), inst === 'pizz' ? 0.35 : 0.6);
    g.gain.value = v; src.connect(g); src.start(Math.max(0, t));
  }
  hit(S, key, t, v) {
    const b = this.bank(key); if (!b) return;
    const src = this.ac.createBufferSource(); src.buffer = b;
    const g = this.dest(S, 0, 0.5); g.gain.value = v; src.connect(g); src.start(Math.max(0, t));
  }
  adsr(g, t, dur, v, a, r) {
    a = Math.min(a, dur * 0.8);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + a); g.gain.setValueAtTime(v, t + dur); g.gain.setTargetAtTime(0, t + dur, r / 4);
    return t + dur + r * 1.3;
  }
  osc(wave, f, det, t, end, to) {
    const o = this.ac.createOscillator();
    if (typeof wave === 'string') o.type = wave; else o.setPeriodicWave(wave);
    o.frequency.value = f; o.detune.value = det; o.connect(to); o.start(t); o.stop(end); return o;
  }
  vibrato(oscs, t, end, rate, depth, delay = 0.3) {
    const l = this.ac.createOscillator(), g = this.ac.createGain(); l.frequency.value = rate;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(depth, t + delay + 0.6);
    l.connect(g); for (const o of oscs) g.connect(o.detune); l.start(t); l.stop(end);
  }
  strings(S, m, t, dur, v, a, r, pan, trem = false) {
    const ac = this.ac, f = mtof(m), g = this.dest(S, pan, 0.7), end = this.adsr(g, t, dur, v, a, r);
    const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 0.3;
    const cut = clamp(f * 7, 700, 5500);
    lp.frequency.setValueAtTime(cut * 0.5, t); lp.frequency.linearRampToValueAtTime(cut, t + a + 0.2);
    let inp = lp;
    if (trem) { const am = ac.createGain(); am.gain.value = 0.6; const l = ac.createOscillator(), lg = ac.createGain(); l.frequency.value = 9 + this.R() * 3; lg.gain.value = 0.4; l.connect(lg); lg.connect(am.gain); l.start(t); l.stop(end); lp.connect(am); am.connect(g); }
    else lp.connect(g);
    const os = [-9, 0, 8].map((d, i) => this.osc(this.waves.str, f, d + this.R.n() * 3, t + i * 0.011, end, inp));
    this.vibrato(os, t, end, 4.8 + this.R(), 7);
  }
  brass(S, m, t, dur, v, a) {
    const ac = this.ac, f = mtof(m), g = this.dest(S, -0.15, 0.6), end = this.adsr(g, t, dur, v, a, 1.6);
    const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 0.8; lp.connect(g);
    lp.frequency.setValueAtTime(f * 1.5, t); lp.frequency.linearRampToValueAtTime(clamp(f * (4 + v * 40), 200, 1800), t + a * 1.2); lp.frequency.linearRampToValueAtTime(f * 3, t + Math.max(dur, a * 1.3));
    this.osc(this.waves.brass, f, -5, t, end, lp); this.osc(this.waves.brass, f, 6, t, end, lp);
  }
  horn(S, m, t, dur, v) {
    const ac = this.ac, f = mtof(m), g = this.dest(S, -0.25, 0.75), end = this.adsr(g, t, dur, v, 0.14, 0.6);
    const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 0.5; lp.connect(g);
    lp.frequency.setValueAtTime(f * 1.5, t); lp.frequency.linearRampToValueAtTime(f * 5, t + 0.18); lp.frequency.setTargetAtTime(f * 3.2, t + 0.2, 0.5);
    const os = [this.osc(this.waves.brass, f, -4, t, end, lp), this.osc(this.waves.brass, f, 5, t, end, lp)];
    this.vibrato(os, t, end, 5, 5, 0.4);
  }
  flute(S, m, t, dur, v) {
    const ac = this.ac, f = mtof(m), g = this.dest(S, 0.2, 0.7), end = this.adsr(g, t, dur * 0.95, v, 0.09, 0.35);
    const o = this.osc(this.waves.flute, f, 0, t, end, g);
    this.vibrato([o], t, end, 5.2, 9, 0.2);
    const nb = this.bank('noise');
    if (nb) { const s = ac.createBufferSource(); s.buffer = nb; s.loop = true; const bp = ac.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = f * 2; bp.Q.value = 2; const ng = ac.createGain(); ng.gain.setValueAtTime(0.5, t); ng.gain.setTargetAtTime(0.08, t, 0.06); s.connect(bp); bp.connect(ng); ng.connect(g); s.start(t, this.R() * 3); s.stop(end); }
  }
  choir(S, m, t, dur, v) {
    const f = mtof(m), g = this.dest(S, this.R.n() * 0.5, 0.9), end = this.adsr(g, t, dur, v, 1.2, 2);
    const os = [this.osc(this.waves.choir, f, -7, t, end, g), this.osc(this.waves.choir, f, 7, t, end, g)];
    this.vibrato(os, t, end, 5, 10);
  }
}

/** Every baked sample the score may ask for. */
export function scoreSamples() {
  const k = ['timp:40', 'timp:45', 'timp:38', 'swell:0', 'boom:0'];
  for (let m = 60; m <= 100; m += 4) k.push('celesta:' + m);
  for (let m = 40; m <= 88; m += 4) k.push('harp:' + m);
  for (let m = 36; m <= 72; m += 4) k.push('pizz:' + m);
  return k;
}
