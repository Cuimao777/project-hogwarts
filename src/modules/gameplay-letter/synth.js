// Offline DSP: every instrument and sound effect of the experience, rendered to Float32Arrays.

export const SR = 32000;
const TAU = Math.PI * 2;
export const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);

export function rand(seed) {
  let s = seed >>> 0;
  const f = () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  f.r = (a, b) => a + (b - a) * f(); f.n = () => f() * 2 - 1;
  return f;
}
const buf = (sec) => new Float32Array(Math.ceil(sec * SR));

// ---- filters
class BQ {
  constructor(type, f, q = 0.707) { this.x1 = this.x2 = this.y1 = this.y2 = 0; this.set(type, f, q); }
  set(type, f, q = 0.707) {
    const w = (TAU * Math.min(f, SR * 0.45)) / SR, c = Math.cos(w), s = Math.sin(w), a = s / (2 * q);
    let b0, b1, b2; const a0 = 1 + a, a1 = -2 * c, a2 = 1 - a;
    if (type === 'lp') { b0 = (1 - c) / 2; b1 = 1 - c; b2 = b0; } else if (type === 'hp') { b0 = (1 + c) / 2; b1 = -(1 + c); b2 = b0; } else { b0 = a; b1 = 0; b2 = -a; }
    this.b0 = b0 / a0; this.b1 = b1 / a0; this.b2 = b2 / a0; this.a1 = a1 / a0; this.a2 = a2 / a0; return this;
  }
  run(x) { const y = this.b0 * x + this.b1 * this.x1 + this.b2 * this.x2 - this.a1 * this.y1 - this.a2 * this.y2; this.x2 = this.x1; this.x1 = x; this.y2 = this.y1; this.y1 = y; return y; }
}
const filt = (d, type, f, q) => { const b = new BQ(type, f, q); for (let i = 0; i < d.length; i++) d[i] = b.run(d[i]); return d; };
function norm(d, pk = 0.9) { let m = 1e-9; for (const c of Array.isArray(d) ? d : [d]) for (let i = 0; i < c.length; i++) { const v = Math.abs(c[i]); if (v > m) m = v; } for (const c of Array.isArray(d) ? d : [d]) for (let i = 0; i < c.length; i++) c[i] *= pk / m; return d; }
// loudness normalisation over the first `win` seconds, with a peak ceiling
function level(d, target, win = 1e9) { const cs = Array.isArray(d) ? d : [d]; let s = 0, n = 0, pk = 1e-9; for (const c of cs) { const m = Math.min(c.length, win * SR); for (let i = 0; i < c.length; i++) { const v = c[i]; if (i < m) { s += v * v; n++; } if (Math.abs(v) > pk) pk = Math.abs(v); } } const k = Math.min(target / Math.sqrt(s / n + 1e-12), 0.98 / pk); for (const c of cs) for (let i = 0; i < c.length; i++) c[i] *= k; return d; }
function fadeEdges(d, a = 0.002, b = 0.02) { const na = Math.floor(a * SR), nb = Math.floor(b * SR); for (let i = 0; i < na && i < d.length; i++) d[i] *= i / na; for (let i = 0; i < nb && i < d.length; i++) d[d.length - 1 - i] *= i / nb; return d; }

/** Damped sinusoid by recursion. */
function partial(d, t0, f, amp, dec, att = 0.002, ph = 0) {
  if (f > SR * 0.45) return;
  const i0 = Math.floor(t0 * SR), n = Math.min(d.length - i0, Math.floor(dec * 7 * SR));
  const w = (TAU * f) / SR, r = Math.exp(-1 / (dec * SR)), c = 2 * r * Math.cos(w), r2 = r * r;
  let y1 = Math.sin(ph - w) / r, y2 = Math.sin(ph - 2 * w) / r2;
  const na = Math.max(1, att * SR);
  for (let i = 0; i < n; i++) { const y = c * y1 - r2 * y2; y2 = y1; y1 = y; d[i0 + i] += y * amp * (i < na ? i / na : 1); }
}
function burst(d, t0, dur, R, { f = 1000, f1 = f, q = 1, amp = 1, att = 0.005, dec = 0, type = 'bp', shape } = {}) {
  const i0 = Math.floor(t0 * SR), n = Math.min(d.length - i0, Math.floor(dur * SR)), b = new BQ(type, f, q);
  for (let i = 0; i < n; i++) {
    const t = i / SR, u = i / n;
    if (f1 !== f && (i & 63) === 0) b.set(type, f * Math.pow(f1 / f, u), q);
    let e = shape ? shape(u, t) : Math.min(1, t / att) * (dec ? Math.exp(-t / dec) : 1 - u);
    d[i0 + i] += b.run(R.n()) * amp * e;
  }
}
function thump(d, t0, f0, f1, amp, dec) {
  const i0 = Math.floor(t0 * SR), n = Math.min(d.length - i0, Math.floor(dec * 7 * SR)); let ph = 0;
  for (let i = 0; i < n; i++) { const t = i / SR; ph += (TAU * (f1 + (f0 - f1) * Math.exp(-t / (dec * 0.5)))) / SR; d[i0 + i] += Math.sin(ph) * amp * Math.exp(-t / dec) * Math.min(1, t / 0.002); }
}
function loopify(d, xf = 0.5) {
  // crossfade the tail into the head for a seamless loop
  const n = Math.floor(xf * SR), L = d.length - n, o = d.slice(0, L);
  for (let i = 0; i < n; i++) { const k = i / n; o[i] = d[i] * Math.sqrt(k) + d[L + i] * Math.sqrt(1 - k); }
  return o;
}

// ================================================================ instruments
// wavetable helper for sustained ensembles
function table(amps) { const N = 2048, t = new Float32Array(N + 1); amps.forEach((a, h) => { if (!a) return; for (let i = 0; i < N; i++) t[i] += a * Math.sin((TAU * (h + 1) * i) / N + h * 1.3); }); t[N] = t[0]; return t; }

function piano(m) {
  const f = mtof(m), R = rand(m * 7), dur = m < 55 ? 6 : m < 72 ? 5 : 3.5, d = buf(dur);
  const B = 0.00025 * Math.pow(2, (m - 60) / 24), base = 3.2 * Math.pow(2, -(m - 48) / 22);
  const nh = Math.min(14, Math.floor(5000 / f));
  for (let h = 1; h <= nh; h++) {
    const fh = f * h * Math.sqrt(1 + B * h * h);
    // felt: steep rolloff, soft strike point notch
    const a = (1 / Math.pow(h, 1.7)) * (0.6 + 0.4 * Math.abs(Math.sin(h * 0.45 + 0.3))) * (h === 1 && m < 45 ? 0.6 : 1);
    const dec = base / (1 + 0.35 * (h - 1));
    for (const det of [-0.6, 0.7]) {
      const fd = fh * Math.pow(2, (det + R.n() * 0.3) / 1200);
      const ph = R() * 6;
      partial(d, 0, fd, a * 0.5, dec * 0.28, 0.006, ph);
      partial(d, 0, fd, a * 0.28, dec * 1.1, 0.01, ph);
    }
  }
  burst(d, 0, 0.05, R, { f: Math.min(1800, f * 3), q: 0.8, amp: 0.05, dec: 0.012, type: 'lp' });
  thump(d, 0, 140, 90, 0.03, 0.02);
  return fadeEdges(level(d, 0.16, 1.2), 0.001, 0.4);
}
function harp(m) {
  const f = mtof(m), R = rand(m * 13), d = buf(3.5), base = 1.6 * Math.pow(2, -(m - 60) / 30);
  for (let h = 1; h <= 10; h++) { const a = Math.abs(Math.sin(h * Math.PI * 0.3)) / (h * h * 0.6 + 0.4); partial(d, 0, f * h * (1 + 0.0002 * h * h), a, base / (1 + 0.6 * (h - 1)), 0.003, R() * 6); }
  burst(d, 0, 0.03, R, { f: 2000, q: 1, amp: 0.08, dec: 0.006 });
  return fadeEdges(level(d, 0.14, 1.0), 0.001, 0.5);
}
function glass(m) {
  // a soft struck-glass / music-box hybrid
  const f = mtof(m), d = buf(4);
  partial(d, 0, f, 1, 1.1, 0.004); partial(d, 0, f * 1.003, 0.4, 0.9, 0.004);
  partial(d, 0, f * 2.0, 0.18, 0.5, 0.003); partial(d, 0, f * 2.76, 0.10, 0.25, 0.002); partial(d, 0, f * 5.4, 0.04, 0.08, 0.002);
  return fadeEdges(norm(d, 0.8), 0.001, 0.5);
}

/** Ensemble of detuned wavetable voices; loopable. */
function ensemble(m, kind) {
  const f = mtof(m), R = rand(m * 31 + kind.length), dur = 5, xf = 1;
  const nh = Math.max(1, Math.min(40, Math.floor(9000 / f)));
  const amps = [];
  for (let h = 1; h <= nh; h++) {
    const fh = f * h; let a;
    if (kind === 'str') a = (1 / h) * (1 / (1 + (fh / 2600) ** 2)) * (1 + 0.8 * Math.exp(-(((fh - 450) / 200) ** 2)) + 0.5 * Math.exp(-(((fh - 1100) / 300) ** 2)));
    else if (kind === 'horn') a = (1 / Math.pow(h, 1.3)) / (1 + (fh / 900) ** 3) * (h === 1 ? 0.8 : 1.2);
    else if (kind === 'choir') a = (1 / h) * (0.15 + 1.6 * Math.exp(-(((fh - 650) / 130) ** 2)) + 0.9 * Math.exp(-(((fh - 1080) / 160) ** 2)) + 0.12 * Math.exp(-(((fh - 2700) / 300) ** 2)));
    else a = h === 1 ? 1 : h === 2 ? 0.25 : h === 3 ? 0.08 : 0; // flute-like air
    amps.push(a);
  }
  const T = table(amps), nv = kind === 'str' ? 6 : kind === 'choir' ? 5 : kind === 'horn' ? 2 : 1;
  const out = [buf(dur + xf), buf(dur + xf)];
  for (let v = 0; v < nv; v++) {
    const det = nv > 1 ? ((v / (nv - 1)) * 2 - 1) * (kind === 'horn' ? 4 : 11) + R.n() * 3 : 0;
    const fv = f * Math.pow(2, det / 1200), vr = R.r(4.6, 5.8), vd = (kind === 'str' ? 0.0035 : kind === 'choir' ? 0.004 : 0.002) * R.r(0.7, 1.3), vp = R() * 6, dr = R.r(0.2, 0.5), dp = R() * 6;
    const pan = nv > 1 ? (v / (nv - 1)) * 1.4 - 0.7 : 0, gl = Math.cos(((pan + 1) * Math.PI) / 4), gr = Math.sin(((pan + 1) * Math.PI) / 4);
    let ph = R() * 2048, inc = 0, am = 1;
    for (let i = 0; i < out[0].length; i++) {
      if ((i & 31) === 0) { const t = i / SR; inc = ((fv * (1 + vd * Math.sin(TAU * vr * t + vp) + 0.0015 * Math.sin(TAU * dr * t + dp))) / SR) * 2048; am = 0.85 + 0.15 * Math.sin(TAU * dr * 1.7 * t + vp); }
      const k = ph | 0, s = (T[k] + (T[k + 1] - T[k]) * (ph - k)) * am;
      out[0][i] += s * gl; out[1][i] += s * gr;
      ph += inc; if (ph >= 2048) ph -= 2048;
    }
  }
  const air = kind === 'air' ? 0.12 : kind === 'choir' ? 0.12 : kind === 'str' ? 0.06 : 0.02;
  let pk = 0; for (let i = 0; i < 4000; i++) pk = Math.max(pk, Math.abs(out[0][i]));
  for (const c of out) { const b = new BQ('bp', Math.min(6000, f * (kind === 'air' ? 2 : 6)), 1.2); for (let i = 0; i < c.length; i++) c[i] += b.run(R.n()) * air * pk * 2; }
  return level(out.map((c) => loopify(c, xf)), 0.13);
}
function timp(m) {
  const f = mtof(m), R = rand(5), d = buf(4);
  [[1, 1, 1.2], [1.5, 0.5, 0.8], [1.99, 0.3, 0.6], [2.44, 0.15, 0.4]].forEach(([k, a, dc]) => partial(d, 0, f * k, a, dc, 0.01));
  burst(d, 0, 0.2, R, { f: 300, type: 'lp', amp: 0.8, dec: 0.04 });
  return fadeEdges(norm(d, 0.8), 0.002, 0.5);
}

export const INSTR = {
  piano: { roots: [36, 43, 50, 57, 62, 67, 72, 79, 86], gen: piano },
  harp: { roots: [50, 57, 64, 71, 78, 86], gen: harp },
  glass: { roots: [74, 81, 88, 95], gen: glass },
  str: { roots: [38, 45, 52, 59, 66, 73, 81, 90], gen: (m) => ensemble(m, 'str'), loop: true },
  horn: { roots: [50, 57, 64, 71], gen: (m) => ensemble(m, 'horn'), loop: true },
  choir: { roots: [57, 64, 71], gen: (m) => ensemble(m, 'choir'), loop: true },
  air: { roots: [76, 83, 90], gen: (m) => ensemble(m, 'air'), loop: true },
  timp: { roots: [38], gen: timp },
};

// ================================================================ ambience beds (stereo loops)
function stereo(sec, fn) { return [fn(rand(11), 0, buf(sec)), fn(rand(23), 1, buf(sec))]; }
function noiseBed(d, R, type, f, q, amp, mod) {
  const b = new BQ(type, f, q); let e = 1;
  for (let i = 0; i < d.length; i++) { if (mod && (i & 127) === 0) e = mod(i / SR); d[i] += b.run(R.n()) * amp * e; }
  return d;
}
const slow = (seed) => (t) => 0.5 + 0.25 * Math.sin(t * 0.7 + seed) + 0.25 * Math.sin(t * 1.31 + seed * 2.1);

export const BEDS = {
  rainGlass() { // heard from inside: a hush plus individual ticks on the pane
    return norm(stereo(9, (R, c, d) => {
      const m = slow(c);
      noiseBed(d, R, 'bp', 900, 0.5, 0.5, (t) => 0.7 + 0.5 * m(t));
      noiseBed(d, R, 'lp', 300, 0.7, 0.3);
      noiseBed(d, R, 'hp', 3500, 0.7, 0.05, (t) => 0.5 + m(t + 3));
      for (let i = 0; i < 900; i++) { const t = R() * 8.9, a = Math.pow(R(), 3) * 0.5; partial(d, t, R.r(1800, 5200), a * 0.15, R.r(0.002, 0.008), 0.0005); }
      for (let i = 0; i < 40; i++) burst(d, R() * 8.9, 0.03, R, { f: R.r(700, 2500), q: 3, amp: R.r(0.3, 0.8), att: 0.001, dec: 0.006 });
      return loopify(d, 1);
    }), 0.7);
  },
  rainOpen() {
    return norm(stereo(8, (R, c, d) => {
      const m = slow(c + 4);
      noiseBed(d, R, 'bp', 2500, 0.4, 0.6, (t) => 0.8 + 0.3 * m(t));
      noiseBed(d, R, 'hp', 5000, 0.7, 0.18);
      noiseBed(d, R, 'lp', 500, 0.7, 0.3);
      for (let i = 0; i < 500; i++) burst(d, R() * 7.9, 0.02, R, { f: R.r(1500, 7000), q: 2, amp: Math.pow(R(), 2) * 0.8, att: 0.0005, dec: 0.004 });
      for (let i = 0; i < 25; i++) { const t = R() * 7.8, f = R.r(600, 1400); let ph = 0; const i0 = Math.floor(t * SR); for (let k = 0; k < 1500; k++) { ph += (TAU * f * (1 + k / 1500)) / SR; d[i0 + k] += Math.sin(ph) * 0.12 * Math.exp(-k / 300); } }
      return loopify(d, 1);
    }), 0.7);
  },
  hum() { // refrigerator compressor and the room itself
    const d = buf(6), R = rand(3);
    // exact multiples so the loop is seamless
    for (let i = 0; i < d.length; i++) { const t = i / SR, w = 0.9 + 0.1 * Math.sin((TAU * t) / 3); d[i] = (Math.sin(TAU * 50 * t) * 0.5 + Math.sin(TAU * 100 * t) * 0.6 + Math.sin(TAU * 150 * t) * 0.25 + Math.sin(TAU * 200.5 * t) * 0.12 + Math.sin(TAU * 300 * t) * 0.05) * w; }
    const n = buf(7); noiseBed(n, R, 'bp', 220, 1.5, 1); const nl = loopify(n, 1);
    for (let i = 0; i < d.length; i++) d[i] = d[i] * 0.5 + nl[i] * 1.2;
    return norm(d, 0.6);
  },
  city() {
    return norm(stereo(10, (R, c, d) => { const m = slow(c + 9); noiseBed(d, R, 'lp', 160, 0.7, 1, (t) => 0.6 + 0.6 * m(t * 0.8)); noiseBed(d, R, 'bp', 420, 0.8, 0.25, (t) => m(t * 0.6 + 2) ** 2); return loopify(d, 1.5); }), 0.6);
  },
  clock() { // two seconds: tick, tock
    const d = buf(2), R = rand(8);
    [[0, 1], [1, 0.86]].forEach(([t, k]) => { partial(d, t + 0.001, 2600 * k, 0.5, 0.006, 0.0005); partial(d, t + 0.001, 4100 * k, 0.25, 0.004, 0.0005); partial(d, t + 0.001, 900 * k, 0.4, 0.012, 0.001); burst(d, t, 0.02, R, { f: 3000, q: 1, amp: 0.8, att: 0.0005, dec: 0.003 }); partial(d, t + 0.03, 2200 * k, 0.12, 0.005); });
    return norm(d, 0.7);
  },
  lake() {
    return norm(stereo(11, (R, c, d) => {
      noiseBed(d, R, 'lp', 400, 0.7, 0.25, slow(c));
      let t = R() * 0.5;
      while (t < 10) {
        const len = R.r(0.5, 1.2), a = R.r(0.4, 1);
        burst(d, t, len, R, { f: R.r(300, 600), f1: R.r(700, 1300), q: 1.2, amp: a * 1.5, shape: (u) => Math.sin(Math.PI * u ** 0.6) ** 2 });
        for (let k = 0; k < 6; k++) { const tt = t + R() * len * 0.7, f = R.r(250, 700), i0 = Math.floor(tt * SR); let ph = 0; const am = R.r(0.05, 0.2) * a; for (let j = 0; j < 2400 && i0 + j < d.length; j++) { ph += (TAU * f * (1 + j / 2000)) / SR; d[i0 + j] += Math.sin(ph) * am * Math.exp(-j / 500) * Math.min(1, j / 60); } }
        t += R.r(0.9, 2.0);
      }
      return loopify(d, 1);
    }), 0.6);
  },
  wind() {
    return norm(stereo(12, (R, c, d) => { const m = slow(c * 3 + 1); noiseBed(d, R, 'bp', 380, 0.9, 1, (t) => 0.3 + m(t * 0.7)); noiseBed(d, R, 'bp', 900, 2, 0.25, (t) => m(t * 0.5 + 5) ** 2); return loopify(d, 2); }), 0.6);
  },
  flutter() { // hundreds of pages in the air
    return norm(stereo(8, (R, c, d) => {
      for (let i = 0; i < 70; i++) {
        const t = R() * 7, len = R.r(0.3, 1.0), rate = R.r(7, 16), a = R.r(0.2, 1), ph = R() * 6;
        burst(d, t, len, R, { f: R.r(900, 3500), q: 0.9, amp: a, shape: (u, tt) => Math.sin(Math.PI * u) * (0.3 + 0.7 * Math.max(0, Math.sin(TAU * rate * tt + ph)) ** 3) });
      }
      noiseBed(d, R, 'bp', 600, 0.6, 0.25, slow(c));
      return loopify(d, 1);
    }), 0.6);
  },
  shimmer() {
    return norm(stereo(8, (R, c, d) => {
      const notes = [86, 88, 90, 93, 95, 98, 100, 102];
      for (let i = 0; i < 90; i++) partial(d, R() * 7.5, mtof(notes[Math.floor(R() * notes.length)]), R.r(0.1, 0.5), R.r(0.15, 0.5), 0.01);
      return loopify(d, 1);
    }), 0.5);
  },
};

// ================================================================ one-shots
export const SFX = {
  knock(v) { // a beak on glass
    const d = buf(0.5), R = rand(40 + v), k = 1 + v * 0.04;
    thump(d, 0, 260, 170, 0.7, 0.025);
    [[410, 0.5, 0.06], [730, 0.35, 0.05], [1180, 0.3, 0.04], [1930, 0.2, 0.03], [2870, 0.12, 0.02]].forEach(([f, a, dc]) => partial(d, 0, f * k, a, dc, 0.001));
    burst(d, 0, 0.03, R, { f: 2500, q: 1, amp: 0.8, att: 0.0005, dec: 0.004 });
    burst(d, 0.01, 0.15, R, { f: 500, q: 4, amp: 0.3, dec: 0.04 });
    return fadeEdges(norm(d, 0.8));
  },
  step(v) {
    const d = buf(0.4), R = rand(60 + v);
    thump(d, 0, 120 + v * 10, 70, 1, 0.04); burst(d, 0, 0.12, R, { f: 500, type: 'lp', amp: 1.2, dec: 0.025 });
    burst(d, 0.05, 0.15, R, { f: 1800, q: 0.7, amp: 0.15, shape: (u) => Math.sin(Math.PI * u) });
    partial(d, 0.005, 190 + v * 17, 0.2, 0.05);
    return fadeEdges(norm(d, 0.8));
  },
  chair() {
    const d = buf(1.4), R = rand(71);
    burst(d, 0, 1.0, R, { f: 300, f1: 200, q: 1, amp: 1, shape: (u, t) => Math.sin(Math.PI * u) * (0.7 + 0.3 * Math.sin(t * 90)) });
    creak(d, 0.05, 0.35, R, 90, 60, 700, 0.5);
    burst(d, 0.3, 0.8, R, { f: 2500, q: 0.5, amp: 0.25, shape: (u) => Math.sin(Math.PI * u) });
    return fadeEdges(norm(d, 0.7));
  },
  latch() {
    const d = buf(2.6), R = rand(72);
    partial(d, 0, 1500, 0.5, 0.02); partial(d, 0, 2300, 0.3, 0.015); thump(d, 0, 300, 200, 0.5, 0.02);
    burst(d, 0.02, 0.15, R, { f: 1200, q: 2, amp: 0.6, shape: (u) => Math.sin(u * 3.14) });
    partial(d, 0.17, 1100, 0.5, 0.03); thump(d, 0.17, 220, 150, 0.6, 0.03);
    burst(d, 0.3, 0.2, R, { f: 700, q: 1, amp: 0.6, dec: 0.05 });
    creak(d, 0.6, 1.3, R, 55, 38, 900, 0.25);
    return fadeEdges(norm(d, 0.7));
  },
  flap(v) {
    const d = buf(0.45), R = rand(80 + v);
    burst(d, 0, 0.4, R, { f: 250 + v * 40, f1: 600, q: 0.8, amp: 1.5, shape: (u) => Math.sin(Math.PI * u ** 0.7) ** 2 });
    burst(d, 0.05, 0.3, R, { f: 2000, q: 0.6, amp: 0.25, shape: (u, t) => Math.sin(Math.PI * u) * (0.6 + 0.4 * Math.sin(t * 160)) });
    return fadeEdges(norm(d, 0.7));
  },
  shake() {
    const d = buf(2.2), R = rand(90);
    const env = (u) => Math.min(1, u * 6) * Math.min(1, (1 - u) * 3);
    burst(d, 0, 1.7, R, { f: 1400, q: 0.6, amp: 1, shape: (u, t) => env(u) * (0.25 + 0.75 * Math.abs(Math.sin(t * 18)) ** 2) });
    burst(d, 0, 1.7, R, { f: 350, q: 0.8, amp: 1.2, shape: (u, t) => env(u) * Math.abs(Math.sin(t * 18 + 1)) ** 2 });
    for (let i = 0; i < 160; i++) { const t = R() * 2.0; partial(d, t, R.r(1500, 5000), R() * 0.25, 0.006, 0.0005); }
    return fadeEdges(norm(d, 0.7));
  },
  hoot() { // low, breathy, two-part
    const d = buf(1.8), R = rand(91);
    const call = (t0, len, f0, f1, a) => {
      const i0 = Math.floor(t0 * SR), n = Math.floor(len * SR); let ph = 0; const b = new BQ('bp', f0 * 1.5, 3);
      for (let i = 0; i < n; i++) { const u = i / n, t = i / SR; const f = f0 + (f1 - f0) * u + 12 * Math.sin(Math.PI * u); ph += (TAU * f * (1 + 0.006 * Math.sin(t * 40))) / SR; const e = Math.sin(Math.PI * Math.min(1, u)) ** 1.5; d[i0 + i] += (Math.sin(ph) + 0.15 * Math.sin(2 * ph) + b.run(R.n()) * 1.5) * e * a; }
    };
    call(0.02, 0.28, 330, 350, 0.6); call(0.5, 0.22, 340, 345, 0.5); call(0.8, 0.8, 350, 310, 0.8);
    return fadeEdges(norm(d, 0.7));
  },
  paper(v) {
    const len = [0.7, 1.0, 1.4][v % 3], d = buf(len + 0.1), R = rand(100 + v);
    burst(d, 0, len, R, { f: 2500, f1: 4000, q: 0.6, amp: 0.5, shape: (u, t) => Math.sin(Math.PI * u) * (0.6 + 0.4 * Math.sin(t * 23 + v)) });
    burst(d, 0, len, R, { f: 700, q: 0.8, amp: 0.5, shape: (u) => Math.sin(Math.PI * u) ** 2 });
    for (let i = 0; i < 90 * len; i++) { const t = (0.5 + (R() + R() - 1) * 0.5) * len; burst(d, t, 0.01, R, { f: R.r(2000, 8000), q: 1.5, amp: R() * 2.5, att: 0.0003, dec: 0.002 }); }
    return fadeEdges(norm(d, 0.7));
  },
  slide() {
    const d = buf(1.6), R = rand(110);
    burst(d, 0, 1.5, R, { f: 1800, f1: 3200, q: 0.7, amp: 1, shape: (u, t) => Math.sin(Math.PI * u) * (0.8 + 0.2 * Math.sin(t * 31)) });
    return fadeEdges(norm(d, 0.6));
  },
  crack() {
    const d = buf(0.5), R = rand(111);
    for (let i = 0; i < 14; i++) { const t = i === 0 ? 0 : Math.pow(R(), 2) * 0.15; burst(d, t, 0.02, R, { f: R.r(1500, 5000), q: 2, amp: i ? R() : 3, att: 0.0003, dec: 0.003 }); partial(d, t, R.r(900, 2500), 0.15, 0.008, 0.0005); }
    thump(d, 0, 400, 250, 0.3, 0.015);
    return fadeEdges(norm(d, 0.8));
  },
  quill(v) {
    const len = [3.6, 2.6, 4.2, 2.4][v % 4], d = buf(len + 0.1), R = rand(120 + v);
    let t = 0.02;
    while (t < len - 0.1) { const l = R.r(0.06, 0.22); burst(d, t, l, R, { f: R.r(3000, 5500), f1: R.r(2500, 6000), q: 1.8, amp: R.r(0.4, 1), shape: (u, tt) => Math.sin(Math.PI * u) * (0.7 + 0.3 * Math.sin(tt * 300)) }); t += l + (R() < 0.15 ? R.r(0.1, 0.2) : R.r(0.01, 0.05)); }
    return fadeEdges(norm(d, 0.6));
  },
  powerdown() {
    const d = buf(3), R = rand(130); let ph = 0;
    for (let i = 0; i < d.length; i++) { const t = i / SR, f = 120 * Math.pow(0.3, t / 3); ph += (TAU * f) / SR; d[i] = (Math.sin(ph) + 0.4 * Math.sin(ph * 2) + 0.2 * Math.sin(ph * 3)) * Math.exp(-t * 1.3) * Math.min(1, t / 0.05); }
    burst(d, 0, 0.05, R, { f: 3000, amp: 0.5, dec: 0.01 });
    return fadeEdges(norm(d, 0.6), 0.002, 0.3);
  },
  swell() { // reversed airy bloom
    const out = stereo(5, (R, c, d) => { burst(d, 0, 5, R, { f: 300, f1: 3000, q: 0.8, amp: 1, shape: (u) => u ** 3 * (u > 0.97 ? (1 - u) / 0.03 : 1) }); const p = buf(5); for (let i = 0; i < 6; i++) partial(p, 0, mtof([62, 69, 74, 78, 81, 86][i]) * (1 + c * 0.002), 0.12, 1.3, 0.15); p.reverse(); for (let i = 0; i < d.length; i++) d[i] += p[i]; return fadeEdges(d, 0.5, 0.05); });
    return norm(out, 0.6);
  },
  bloom() {
    return norm(stereo(6, (R, c, d) => { burst(d, 0, 6, R, { f: 2500, f1: 300, q: 0.7, amp: 1, att: 0.4, dec: 1.6 }); return fadeEdges(d, 0.01, 1); }), 0.6);
  },
  creak(v) { const d = buf(0.9), R = rand(140 + v); creak(d, 0.02, 0.7, R, 40 + v * 12, 65, 420 + v * 90, 1); return fadeEdges(norm(d, 0.6)); },
  ignite() { const d = buf(1.5), R = rand(150); burst(d, 0, 1.4, R, { f: 200, f1: 900, q: 0.7, amp: 1, att: 0.15, dec: 0.35 }); return fadeEdges(norm(d, 0.6)); },
  bell() {
    const d = buf(8), f = mtof(50);
    [[0.5, 0.6, 4], [1, 1, 3], [1.25, 0.12, 1.5], [1.5, 0.3, 1.8], [2, 0.5, 1.5], [2.5, 0.2, 1], [3, 0.15, 0.8], [4.07, 0.1, 0.5]].forEach(([k, a, dc]) => { partial(d, 0, f * k, a, dc, 0.005); partial(d, 0, f * k * 1.002, a * 0.5, dc, 0.005); });
    return fadeEdges(norm(filt(d, 'lp', 1500), 0.7), 0.002, 1);
  },
};
function creak(d, t0, len, R, r0, r1, f, amp) {
  const i0 = Math.floor(t0 * SR), n = Math.min(d.length - i0, Math.floor(len * SR)), b1 = new BQ('bp', f, 8), b2 = new BQ('bp', f * 1.7, 10);
  let ph = 0;
  for (let i = 0; i < n; i++) { const u = i / n; ph += ((r0 + (r1 - r0) * u) * (1 + 0.2 * Math.sin(u * 9))) / SR; let x = 0; if (ph >= 1) { ph -= 1; x = 1 + R.n() * 0.3; } d[i0 + i] += (b1.run(x) * 6 + b2.run(x) * 4) * amp * Math.sin(Math.PI * u); }
}

export function impulse(sec, sr, { damp = 0.5, pre = 0.02, seed = 1 } = {}) {
  const n = Math.floor(sec * sr), out = [];
  for (let c = 0; c < 2; c++) {
    const R = rand(seed * 100 + c), d = new Float32Array(n); let lp = 0; const p0 = Math.floor(pre * sr);
    for (let i = p0; i < n; i++) {
      const t = (i - p0) / sr, u = t / sec;
      const k = 0.9 - 0.8 * Math.min(1, u * (1 + damp * 2));
      lp += (R.n() - lp) * k;
      d[i] = lp * Math.exp((-6.9 * t) / sec) * Math.min(1, t / 0.03) * (1 + u);
    }
    out.push(d);
  }
  return out;
}
