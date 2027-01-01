// Offline DSP toolkit used to bake procedural sounds into sample arrays.

export const SR = 32000;
export const TAU = Math.PI * 2;
export const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
export const lerp = (a, b, t) => a + (b - a) * t;
export const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

export function rng(seed = 1) {
  let s = seed >>> 0;
  if (typeof seed === 'string') { s = 2166136261; for (let i = 0; i < seed.length; i++) s = Math.imul(s ^ seed.charCodeAt(i), 16777619) >>> 0; }
  const f = () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  f.r = (a, b) => a + (b - a) * f();
  f.n = () => f() * 2 - 1;
  f.i = (a, b) => a + Math.floor(f() * (b - a + 1));
  f.pick = (a) => a[Math.floor(f() * a.length)];
  return f;
}

export const buf = (sec, sr = SR) => new Float32Array(Math.max(1, Math.ceil(sec * sr)));

/** RBJ biquad. */
export class Biquad {
  constructor(type, f, q = 0.707, gain = 0, sr = SR) { this.sr = sr; this.x1 = this.x2 = this.y1 = this.y2 = 0; this.type = type; this.set(f, q, gain); }
  set(f, q = this.q, gain = this.gain || 0) {
    this.q = q; this.gain = gain;
    const w = (TAU * clamp(f, 10, this.sr * 0.45)) / this.sr, c = Math.cos(w), s = Math.sin(w), al = s / (2 * q), A = Math.pow(10, gain / 40);
    let b0, b1, b2, a0, a1, a2;
    switch (this.type) {
      case 'lp': b0 = (1 - c) / 2; b1 = 1 - c; b2 = b0; a0 = 1 + al; a1 = -2 * c; a2 = 1 - al; break;
      case 'hp': b0 = (1 + c) / 2; b1 = -(1 + c); b2 = b0; a0 = 1 + al; a1 = -2 * c; a2 = 1 - al; break;
      case 'bp': b0 = al; b1 = 0; b2 = -al; a0 = 1 + al; a1 = -2 * c; a2 = 1 - al; break;
      case 'peak': b0 = 1 + al * A; b1 = -2 * c; b2 = 1 - al * A; a0 = 1 + al / A; a1 = -2 * c; a2 = 1 - al / A; break;
      default: throw new Error(this.type);
    }
    this.b0 = b0 / a0; this.b1 = b1 / a0; this.b2 = b2 / a0; this.a1 = a1 / a0; this.a2 = a2 / a0;
    return this;
  }
  run(x) { const y = this.b0 * x + this.b1 * this.x1 + this.b2 * this.x2 - this.a1 * this.y1 - this.a2 * this.y2; this.x2 = this.x1; this.x1 = x; this.y2 = this.y1; this.y1 = y; return y; }
  apply(a) { for (let i = 0; i < a.length; i++) a[i] = this.run(a[i]); return a; }
}
export const filt = (a, type, f, q = 0.707, g = 0) => new Biquad(type, f, q, g).apply(a);

export function white(sec, R) { const a = buf(sec); for (let i = 0; i < a.length; i++) a[i] = R() * 2 - 1; return a; }
export function pink(sec, R) {
  const a = buf(sec); let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
  for (let i = 0; i < a.length; i++) {
    const w = R() * 2 - 1;
    b0 = 0.99886 * b0 + w * 0.0555179; b1 = 0.99332 * b1 + w * 0.0750759; b2 = 0.969 * b2 + w * 0.153852; b3 = 0.8665 * b3 + w * 0.3104856; b4 = 0.55 * b4 + w * 0.5329522; b5 = -0.7616 * b5 - w * 0.016898;
    a[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11; b6 = w * 0.115926;
  }
  return a;
}
export function brown(sec, R) { const a = buf(sec); let l = 0; for (let i = 0; i < a.length; i++) { l = (l + 0.02 * (R() * 2 - 1)) / 1.02; a[i] = l * 3.5; } return a; }

/** Smooth random control signal in 0..1, `rate` points per second. */
export function wander(n, rate, R, sr = SR) {
  const a = new Float32Array(n), step = Math.max(1, Math.floor(sr / rate));
  let p = R(), q = R();
  for (let i = 0; i < n; i++) { const k = i % step; if (k === 0 && i) { p = q; q = R(); } const t = k / step, u = t * t * (3 - 2 * t); a[i] = p + (q - p) * u; }
  return a;
}

export function mix(dst, src, at = 0, g = 1) { const o = Math.floor(at * SR); for (let i = Math.max(0, -o); i < src.length && o + i < dst.length; i++) dst[o + i] += src[i] * g; return dst; }
export function gain(a, g) { for (let i = 0; i < a.length; i++) a[i] *= g; return a; }
export function env(a, fn) { const n = a.length; for (let i = 0; i < n; i++) a[i] *= fn(i / SR, i / n); return a; }
export const perc = (att, dec) => (t) => (t < att ? t / att : Math.exp(-(t - att) / dec));
export const swell = (att, hold, rel) => (t) => (t < att ? smooth(0, att, t) : t < att + hold ? 1 : 1 - smooth(att + hold, att + hold + rel, t));
export function fade(a, i = 0.002, o = 0.02) { const ni = Math.min(a.length, i * SR | 0), no = Math.min(a.length, o * SR | 0); for (let k = 0; k < ni; k++) a[k] *= k / ni; for (let k = 0; k < no; k++) a[a.length - 1 - k] *= k / no; return a; }
export function peak(a) { let p = 0; for (let i = 0; i < a.length; i++) { const v = Math.abs(a[i]); if (v > p) p = v; } return p; }
export function rms(a) { let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * a[i]; return Math.sqrt(s / Math.max(1, a.length)); }
export function norm(a, p = 0.9) { const k = peak(a); return k > 1e-9 ? gain(a, p / k) : a; }
export function normRms(a, r = 0.1, maxPeak = 0.98) { const k = rms(a); if (k < 1e-9) return a; return gain(a, Math.min(r / k, maxPeak / peak(a))); }
export function drive(a, k = 2) { const n = 1 / Math.tanh(k); for (let i = 0; i < a.length; i++) a[i] = Math.tanh(a[i] * k) * n; return a; }

/** Decaying sine partial added into dst. Uses a rotating phasor for speed. */
export function partial(dst, at, f, amp, dec, att = 0.002, f2 = f, glide = 0) {
  const o = Math.floor(at * SR), n = Math.min(dst.length - o, Math.ceil((att + dec * 7) * SR));
  if (n <= 0 || f > SR * 0.45) return dst;
  const k = Math.exp(-1 / (dec * SR)), na = Math.max(1, att * SR);
  let e = 1;
  if (f2 === f) {
    const w = (TAU * f) / SR, c = Math.cos(w), s = Math.sin(w); let x = 1, y = 0;
    for (let i = 0; i < n; i++) { const g = i < na ? i / na : (e *= k); dst[o + i] += y * amp * g; const nx = x * c - y * s; y = x * s + y * c; x = nx; }
  } else {
    let ph = 0; const gl = (glide || dec) * SR;
    for (let i = 0; i < n; i++) { const g = i < na ? i / na : (e *= k); const ff = f2 + (f - f2) * Math.exp(-i / gl); ph += (TAU * ff) / SR; dst[o + i] += Math.sin(ph) * amp * g; }
  }
  return dst;
}
/** Modal body: list of [freq, amp, decay]. */
export function modal(dst, at, modes, g = 1, R = null, detune = 0) { for (const [f, a, d] of modes) partial(dst, at, f * (R ? 1 + R.n() * detune : 1), a * g, d, 0.0008); return dst; }

/** Filtered noise burst added into dst. */
export function burst(dst, at, R, { dur = 0.1, type = 'bp', f = 1000, f2 = f, q = 1, att = 0.002, dec = dur / 4, amp = 1, color = 'white', shape } = {}) {
  const a = color === 'pink' ? pink(dur, R) : color === 'brown' ? brown(dur, R) : white(dur, R);
  const F = new Biquad(type, f, q), n = a.length, e = shape || perc(att, dec);
  for (let i = 0; i < n; i++) { if (f2 !== f && (i & 31) === 0) F.set(f * Math.pow(f2 / f, i / n), q); a[i] = F.run(a[i]) * e(i / SR, i / n); }
  fade(a, 0.0005, Math.min(0.01, dur * 0.2));
  return mix(dst, a, at, amp);
}

/** Continuous oscillator with per-sample frequency and amplitude functions. */
export function tone(dur, fFn, aFn, harm = [1]) {
  const a = buf(dur), n = a.length; let ph = 0, f = 0, g0 = 0, g1 = aFn(0, 0);
  const H = harm.length;
  for (let i = 0; i < n; i++) {
    const j = i & 15;
    if (j === 0) { f = fFn(i / SR, i / n); g0 = g1; const e = Math.min(n, i + 16); g1 = aFn(e / SR, e / n); }
    ph += (TAU * f) / SR; if (ph > TAU) ph -= TAU;
    let s = Math.sin(ph) * harm[0];
    for (let k = 1; k < H; k++) if (harm[k] && f * (k + 1) < SR * 0.45) s += Math.sin(ph * (k + 1)) * harm[k];
    a[i] = s * (g0 + ((g1 - g0) * j) / 16);
  }
  return a;
}

/** Stick-slip friction (creaks, groans): impulse train through resonators. */
export function creak(dur, R, rateFn, ampFn, modes, jitter = 0.15) {
  const ex = buf(dur); let ph = 0;
  for (let i = 0; i < ex.length; i++) {
    const t = i / SR, u = i / ex.length; ph += (rateFn(t, u) * (1 + jitter * R.n())) / SR;
    if (ph >= 1) { ph -= 1 + R.n() * jitter * 0.5; const a = ampFn(t, u) * (0.6 + 0.4 * R()); ex[i] += a; if (i + 1 < ex.length) ex[i + 1] -= a * 0.6; }
  }
  const out = buf(dur);
  for (const [f, q, g] of modes) { const F = new Biquad('bp', f, q); for (let i = 0; i < ex.length; i++) out[i] += F.run(ex[i]) * g; }
  return out;
}

/** Karplus-Strong plucked string. */
export function pluck(f, dur, R, { bright = 0.5, damp = 0.996, pos = 0.2 } = {}) {
  const a = buf(dur), N = SR / f, L = Math.max(2, Math.floor(N - 0.5)), frac = N - 0.5 - L;
  const line = new Float32Array(L);
  let lp = 0; const c = 0.15 + bright * 0.8;
  for (let i = 0; i < L; i++) { lp += (R.n() - lp) * c; line[i] = lp; }
  const P = Math.max(1, Math.floor(L * pos)), cp = line.slice();
  for (let i = 0; i < L; i++) line[i] = cp[i] - cp[(i + P) % L] * 0.7;
  let mean = 0; for (let i = 0; i < L; i++) mean += line[i]; mean /= L; for (let i = 0; i < L; i++) line[i] -= mean;
  const ap = (1 - frac) / (1 + frac); let idx = 0, prev = 0, apx = 0, apy = 0;
  for (let i = 0; i < a.length; i++) {
    const x = line[idx];
    const y = (x + prev) * 0.5 * damp; prev = x;
    const o = ap * y + apx - ap * apy; apx = y; apy = o;
    line[idx] = o; a[i] = x; idx = (idx + 1) % L;
  }
  return fade(a, 0.002, 0.05);
}

/** Make a seamless loop by crossfading the tail into the head. */
export function loopify(a, xf = 0.5) {
  const n = Math.floor(xf * SR), out = a.slice(0, a.length - n);
  for (let i = 0; i < n; i++) { const t = i / n; out[i] = a[i] * Math.sin(t * Math.PI / 2) + a[out.length + i] * Math.cos(t * Math.PI / 2); }
  return out;
}

/** Formant voice: glottal pulse train through vowel resonators. */
export const VOWELS = { a: [800, 1200, 2500], e: [500, 1800, 2550], i: [300, 2200, 2950], o: [500, 900, 2450], u: [330, 800, 2300], ae: [680, 1650, 2450], uh: [600, 1150, 2400] };
export function voice(dur, R, f0Fn, ampFn, vowelFn, { breath = 0.08, scale = 1, tilt = 0.5 } = {}) {
  const n = Math.ceil(dur * SR), out = new Float32Array(n);
  const F = [new Biquad('bp', 500, 6), new Biquad('bp', 1500, 9), new Biquad('bp', 2500, 12)], G = [1, 0.55, 0.25];
  let ph = 0, lp = 0; const jit = wander(n, 12, R);
  let inc = 0, amp = 0;
  for (let i = 0; i < n; i++) {
    if ((i & 31) === 0) {
      const t = i / SR, u = i / n;
      if ((i & 127) === 0) { const v = vowelFn(t, u); for (let k = 0; k < 3; k++) F[k].set(v[k] * scale); }
      inc = (f0Fn(t, u) * (1 + (jit[i] - 0.5) * 0.02)) / SR; amp = ampFn(t, u);
    }
    ph += inc; if (ph >= 1) ph -= 1;
    // Rosenberg-like glottal flow derivative
    const g = ph < 0.6 ? Math.sin((ph / 0.6) * Math.PI) * (ph / 0.6) - (ph > 0.4 ? (ph - 0.4) * 6 : 0) : 0;
    lp += (g - lp) * tilt;
    const src = lp + R.n() * breath;
    let s = 0; for (let k = 0; k < 3; k++) s += F[k].run(src) * G[k];
    out[i] = s * amp;
  }
  return out;
}
export const vmix = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

/** 16-bit PCM WAV. channels: array of Float32Array. */
export function encodeWav(channels, sr) {
  const nc = channels.length, n = channels[0].length, ab = new ArrayBuffer(44 + n * nc * 2), v = new DataView(ab);
  const str = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  str(0, 'RIFF'); v.setUint32(4, 36 + n * nc * 2, true); str(8, 'WAVE'); str(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, nc, true);
  v.setUint32(24, sr, true); v.setUint32(28, sr * nc * 2, true); v.setUint16(32, nc * 2, true); v.setUint16(34, 16, true); str(36, 'data'); v.setUint32(40, n * nc * 2, true);
  let o = 44;
  for (let i = 0; i < n; i++) for (let c = 0; c < nc; c++, o += 2) { const s = clamp(channels[c][i], -1, 1); v.setInt16(o, s < 0 ? s * 32768 : s * 32767, true); }
  return ab;
}
