// Baked instrument samples (celesta, harp, timpani, soft piano-less colours) and live ensemble voices.
import { SR, TAU, buf, rng, Biquad, filt, pink, white, mix, partial, burst, pluck, mtof, fade, norm, env, smooth, clamp } from './dsp.js';

// One sample every 4 semitones; playback resamples between them.
export const ZONES = { celesta: [60, 100], harp: [40, 88], pizz: [36, 72] };
export const zoneOf = (inst, m) => { const [lo, hi] = ZONES[inst]; return clamp(lo + Math.round((m - lo) / 4) * 4, lo, hi); };

export const SAMPLES = {
  celesta(m) {
    const f = mtof(m), dur = clamp(3.2 - (m - 60) * 0.04, 1.4, 3.2), d = buf(dur), R = rng('cel' + m), dec = dur / 4.5;
    partial(d, 0, f, 1, dec, 0.002);
    partial(d, 0, f * 1.0015, 0.3, dec * 0.9, 0.004);
    partial(d, 0, f * 2, 0.12, dec * 0.4, 0.002);
    partial(d, 0, f * 4, 0.22, dec * 0.12, 0.001);   // the bar's characteristic bright partial
    partial(d, 0, f * 6.8, 0.05, 0.02, 0.001);
    burst(d, 0, R, { dur: 0.03, f: Math.min(6000, f * 3), q: 1, amp: 0.25, dec: 0.004 });
    return fade(norm(d, 0.8), 0.001, 0.3);
  },
  harp(m) {
    const f = mtof(m), dur = clamp(4.5 - (m - 40) * 0.06, 1.6, 4.5), R = rng('harp' + m);
    // additive-modal string keeps tuning exact and tone round
    const d = buf(dur), dec = dur / 4.2;
    for (let k = 1; k <= 10; k++) {
      const fk = f * k * (1 + 0.0004 * k * k); if (fk > 9000) break;
      const a = (Math.abs(Math.sin(k * Math.PI * 0.42)) + 0.1) / Math.pow(k, 1.5);
      partial(d, 0, fk, a, dec / (1 + (k - 1) * 0.55), 0.003 + 0.001 * (k === 1));
    }
    burst(d, 0, R, { dur: 0.05, type: 'lp', f: 1200, amp: 0.25, dec: 0.008 });
    return fade(norm(d, 0.8), 0.001, 0.3);
  },
  pizz(m) {
    const f = mtof(m), R = rng('pizz' + m);
    const d = pluck(f, 0.9, R, { bright: 0.35, damp: 0.992, pos: 0.3 });
    partial(d, 0, f, 0.5, 0.16, 0.004);
    filt(d, 'lp', 1800);
    return fade(norm(env(d, (t) => Math.exp(-t / 0.25)), 0.8), 0.002, 0.1);
  },
  timp(m) {
    const f = mtof(m), d = buf(3), R = rng('timp' + m);
    [[1, 1, 0.7], [1.5, 0.5, 0.5], [1.99, 0.35, 0.35], [2.44, 0.2, 0.25], [2.9, 0.1, 0.15]].forEach(([r, a, t]) => partial(d, 0, f * r * 1.03, a, t, 0.004, f * r, 0.05));
    burst(d, 0, R, { dur: 0.3, type: 'lp', f: 500, amp: 1.5, dec: 0.04, color: 'pink' });
    return fade(norm(d, 0.9), 0.001, 0.4);
  },
  swell(m) { // reversed cymbal-like breath
    const R = rng('swell'), dur = 3, d = filt(filt(white(dur, R), 'hp', 3000), 'lp', 9000);
    env(d, (t, u) => Math.pow(u, 3.2) * (1 - smooth(0.97, 1, u)));
    return norm(d, 0.6);
  },
  boom() {
    const d = buf(4), R = rng('boom');
    partial(d, 0, 70, 1, 0.9, 0.005, 38, 0.25); partial(d, 0, 110, 0.3, 0.3, 0.003, 60, 0.1);
    burst(d, 0, R, { dur: 2.5, type: 'lp', f: 400, f2: 80, amp: 2, dec: 0.5, color: 'pink' });
    return fade(norm(d, 0.9), 0.001, 0.5);
  },
};
export function sampleFor(key) { const [inst, m] = key.split(':'); return SAMPLES[inst](+m || 0); }
