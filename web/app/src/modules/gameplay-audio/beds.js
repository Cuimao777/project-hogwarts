// Seamless loops for the ambience bed and generated reverb impulse responses.
import { SR, TAU, buf, rng, Biquad, filt, white, pink, brown, wander, mix, loopify, normRms, partial, burst, mtof, smooth } from './dsp.js';
import { babble } from './sfx.js';

const XF = 1.0;
const stereo = (sec, level, fn, seed) => [0, 1].map((c) => normRms(loopify(fn(sec + XF, rng(seed + c), c), XF), level));
/** Add with wrap-around so sparse events survive looping. */
function wrapAdd(dst, fn) { const tmp = new Float32Array(dst.length + SR * 2); fn(tmp, dst.length / SR); for (let i = 0; i < tmp.length; i++) dst[i % dst.length] += tmp[i]; return dst; }
const sparse = (sec, level, fn, seed) => [0, 1].map((c) => normRms(wrapAdd(buf(sec), (t, d) => fn(t, d, rng(seed + c * 7), c)), level));

export const BEDS = {
  noise: () => stereo(6, 0.2, (d, R) => pink(d, R), 'noise'),
  rumble: () => stereo(6, 0.2, (d, R) => filt(brown(d, R), 'hp', 25), 'rumble'),
  hiss: () => stereo(4, 0.2, (d, R) => white(d, R), 'hiss'),

  leaves: () => stereo(8, 0.15, (d, R) => {
    const a = filt(filt(white(d, R), 'bp', 3200, 0.5), 'hp', 900), w = wander(a.length, 1.2, R), g = wander(a.length, 40, R);
    for (let i = 0; i < a.length; i++) a[i] *= (0.25 + w[i]) * (0.4 + g[i] * g[i] * 1.5);
    return a;
  }, 'leaves'),

  rain: () => {
    const bed = stereo(7, 0.12, (d, R) => { const a = filt(filt(pink(d, R), 'hp', 500), 'lp', 7000); const w = wander(a.length, 0.8, R); for (let i = 0; i < a.length; i++) a[i] *= 0.8 + 0.4 * w[i]; return a; }, 'rain');
    const drops = sparse(7, 0.08, (t, d, R) => {
      for (let i = 0; i < d * 260; i++) { const at = R() * d, a = Math.pow(R(), 3); burst(t, at, R, { dur: 0.02, f: R.r(1500, 7000), q: R.r(1, 4), att: 0.0005, dec: R.r(0.001, 0.004), amp: a }); }
      for (let i = 0; i < d * 12; i++) { const f = R.r(900, 2500); partial(t, R() * d, f, R.r(0.05, 0.2), 0.012, 0.001, f * 1.5, 0.02); }
    }, 'drops');
    return bed.map((b, c) => { for (let i = 0; i < b.length; i++) b[i] += drops[c][i]; return b; });
  },
  downpour: () => stereo(6, 0.18, (d, R) => {
    const a = filt(pink(d, R), 'lp', 2500), b = filt(brown(d, R), 'lp', 300), w = wander(a.length, 0.7, R);
    for (let i = 0; i < a.length; i++) a[i] = (a[i] + b[i] * 0.5) * (0.75 + 0.5 * w[i]);
    return a;
  }, 'pour'),

  lap: () => sparse(11, 0.12, (t, d, R) => {
    for (let at = R() * 0.5; at < d; at += R.r(0.9, 2.1)) {
      const len = R.r(0.7, 1.4), a = R.r(0.5, 1);
      burst(t, at, R, { dur: len, f: R.r(350, 600), f2: R.r(900, 1500), q: 0.8, amp: a * 2, color: 'pink', shape: (tt, u) => smooth(0, 0.3, u) * (1 - smooth(0.3, 1, u)) });
      burst(t, at + len * 0.3, R, { dur: len, f: 2500, f2: 1200, q: 0.7, amp: a * 0.12, shape: (tt, u) => Math.sin(u * Math.PI) ** 2 });
      for (let i = 0; i < 9; i++) { const f = R.r(250, 1100); partial(t, at + R.r(0.1, len), f, R.r(0.03, 0.12) * a, R.r(0.015, 0.05), 0.003, f * R.r(1.3, 1.9), 0.04); }
    }
  }, 'lap'),
  stream: () => {
    const b = sparse(6, 0.1, (t, d, R) => { for (let i = 0; i < d * 160; i++) { const f = R.r(400, 2600); partial(t, R() * d, f, R.r(0.05, 0.3), R.r(0.006, 0.025), 0.002, f * R.r(1.2, 1.8), 0.02); } }, 'stream');
    const n = stereo(6, 0.06, (d, R) => filt(pink(d, R), 'bp', 1400, 0.5), 'streamn');
    return b.map((x, c) => { for (let i = 0; i < x.length; i++) x[i] += n[c][i]; return x; });
  },
  falls: () => stereo(6, 0.2, (d, R) => { const a = filt(pink(d, R), 'lp', 3000), b = brown(d, R), w = wander(a.length, 3, R); for (let i = 0; i < a.length; i++) a[i] = (a[i] + b[i]) * (0.85 + 0.3 * w[i]); return a; }, 'falls'),

  crickets: () => sparse(8, 0.08, (t, d, R) => {
    for (let k = 0; k < 5; k++) {
      const f = R.r(3900, 5200), per = d / Math.round(d / R.r(0.45, 0.9)), pulses = R.i(3, 5), a = R.r(0.2, 1), off = R() * per, pr = R.r(0.028, 0.04);
      for (let at = off; at < d + off - 0.01; at += per) { if (R() < 0.15) continue; for (let p = 0; p < pulses; p++) partial(t, at + p * pr, f, a * (0.6 + 0.4 * Math.sin(((p + 0.5) / pulses) * Math.PI)), 0.008, 0.006); }
    }
    // continuous trilling chorus far away
    const n = Math.floor(d * SR), f2 = 4600 + R() * 300;
    for (let i = 0; i < n; i++) { const tt = i / SR; t[i] += Math.sin(tt * TAU * Math.round(f2 * d) / d) * 0.08 * (0.5 + 0.5 * Math.sin(tt * TAU * 45)) * (0.6 + 0.4 * Math.sin((tt / d) * TAU * 2)); }
  }, 'crickets'),

  fire: () => {
    const roar = stereo(6, 0.1, (d, R) => { const a = filt(brown(d, R), 'lp', 350), w = wander(a.length, 4, R), w2 = wander(a.length, 13, R); const h = filt(pink(d, R), 'bp', 900, 0.7); for (let i = 0; i < a.length; i++) a[i] = a[i] * (0.4 + w[i]) * (0.7 + 0.6 * w2[i]) + h[i] * 0.25 * w[i]; return a; }, 'fireroar');
    const cr = sparse(6, 0.07, (t, d, R) => {
      for (let i = 0; i < d * 22; i++) {
        const at = R() * d, big = R() < 0.07, a = big ? 1.5 : Math.pow(R(), 3) + 0.05;
        burst(t, at, R, { dur: big ? 0.06 : 0.015, type: big ? 'bp' : 'hp', f: big ? R.r(600, 1800) : R.r(1200, 5000), att: 0.0003, dec: big ? 0.01 : R.r(0.001, 0.004), amp: a });
        if (big) for (let k = 0; k < 6; k++) burst(t, at + R.r(0, 0.12), R, { dur: 0.01, type: 'hp', f: 2000, att: 0.0003, dec: 0.002, amp: 0.5 * R() });
      }
    }, 'firecr');
    return roar.map((x, c) => { for (let i = 0; i < x.length; i++) x[i] = Math.tanh((x[i] + cr[c][i] * 1.3) * 1.2); return x; });
  },

  crowd: () => {
    const ch = sparse(9, 0.15, (t, d, R) => {
      for (let v = 0; v < 9; v++) {
        const f0 = R.r(115, 280), g = R.r(0.4, 1);
        for (let at = R() * 2; at < d; ) { const l = R.r(1, 2.8); mix(t, babble(l, R, f0 * R.r(0.95, 1.08), { rate: R.r(3.5, 5.5) }), at, g); at += l + R.r(0.3, 2.5); }
      }
    }, 'crowd');
    return ch.map((x) => { const y = new Float32Array(x.length * 2); y.set(x); y.set(x, x.length); filt(y, 'lp', 2200); filt(y, 'hp', 140); return y.slice(x.length); });
  },

  under: () => stereo(8, 0.2, (d, R) => {
    const a = filt(filt(brown(d, R), 'lp', 260), 'hp', 30), w = wander(a.length, 0.6, R), b = filt(pink(d, R), 'bp', 420, 3);
    for (let i = 0; i < a.length; i++) a[i] = a[i] * (0.6 + 0.6 * w[i]) + b[i] * 0.3 * w[i];
    return a;
  }, 'under'),

  // ---- room tones ----
  room_stone: () => stereo(8, 0.15, (d, R) => { const a = filt(pink(d, R), 'bp', 180, 0.8), b = filt(pink(d, R), 'bp', 620, 2), w = wander(a.length, 0.4, R); for (let i = 0; i < a.length; i++) a[i] = a[i] + b[i] * 0.25 * w[i]; return a; }, 'stone'),
  room_hall: () => stereo(8, 0.15, (d, R) => { const a = filt(brown(d, R), 'bp', 110, 1.2), b = filt(pink(d, R), 'bp', 340, 3), c = filt(pink(d, R), 'bp', 1150, 4), w = wander(a.length, 0.3, R); for (let i = 0; i < a.length; i++) a[i] = a[i] * 1.5 + b[i] * 0.6 + c[i] * 0.12 * w[i]; return a; }, 'hall'),
  // Gryffindor: warm, woody, a low hum of comfort
  room_gryffindor: () => stereo(8, 0.15, (d, R) => { const a = filt(brown(d, R), 'bp', 160, 0.9), b = filt(pink(d, R), 'bp', 480, 1.5), w = wander(a.length, 0.5, R); for (let i = 0; i < a.length; i++) a[i] = a[i] * 1.4 + b[i] * (0.3 + 0.3 * w[i]); return a; }, 'gryf'),
  // Slytherin: pressure of deep water, slow glassy beating partials
  room_slytherin: () => [0, 1].map((c) => {
    const d = 12, n = d * SR, a = new Float32Array(n), R = rng('sly' + c);
    const q = (f) => Math.round(f * d) / d; // whole cycles per loop
    for (const [f, g, l] of [[55, 1, 1], [82.5, 0.5, 2], [110.3, 0.35, 3], [164.8, 0.12, 2], [659, 0.025, 3], [987.5, 0.015, 1]]) { const ff = q(f + c * 0.25), ph = R() * 6; for (let i = 0; i < n; i++) { const t = i / SR; a[i] += Math.sin(TAU * ff * t + ph) * g * (0.55 + 0.45 * Math.sin((TAU * l * t) / d + ph)); } }
    const nz = loopify(filt(brown(d + XF, R), 'lp', 200), XF);
    for (let i = 0; i < n; i++) a[i] = a[i] * 0.25 + nz[i] * 1.2;
    return normRms(a, 0.15);
  }),
  // Ravenclaw: airy height, a breath through tall windows and faint aeolian harmonics
  room_ravenclaw: () => stereo(10, 0.13, (d, R, c) => {
    const src = pink(d, R), out = buf(d);
    [587.3, 880, 1318.5, 1760].forEach((f, k) => { const F = new Biquad('bp', f * (c ? 1.003 : 1), 60), w = wander(out.length, 0.35, R); for (let i = 0; i < out.length; i++) out[i] += F.run(src[i]) * 6 * w[i] * w[i] * (1 - k * 0.15); });
    const air = filt(pink(d, R), 'bp', 700, 0.6), w = wander(out.length, 0.3, R);
    for (let i = 0; i < out.length; i++) out[i] += air[i] * (0.25 + 0.35 * w[i]);
    return out;
  }, 'rav'),
  // Hufflepuff: snug earthen hush with a soft kettle-warm middle
  room_hufflepuff: () => stereo(8, 0.15, (d, R) => {
    const a = filt(filt(brown(d, R), 'lp', 240), 'hp', 50), b = filt(pink(d, R), 'bp', 300, 2.5), w = wander(a.length, 0.5, R);
    for (let i = 0; i < a.length; i++) { const t = i / SR; a[i] = a[i] + b[i] * 0.5 * (0.5 + w[i]) + Math.sin(TAU * 98 * t) * 0.02 * w[i] + Math.sin(TAU * 147 * t) * 0.012; }
    return a;
  }, 'huff'),
  room_dungeon: () => stereo(8, 0.15, (d, R) => { const a = filt(brown(d, R), 'bp', 90, 2), b = filt(pink(d, R), 'bp', 260, 8), w = wander(a.length, 0.3, R); for (let i = 0; i < a.length; i++) a[i] = a[i] * 1.5 + b[i] * w[i] * 1.5; return a; }, 'dung'),
};

/** Generated stereo impulse response. */
export const VERBS = {
  hall: { dur: 3.6, pre: 0.03, damp: 0.55, er: 10, low: 1.1 },
  room: { dur: 1.1, pre: 0.008, damp: 0.5, er: 12, low: 1 },
  wood: { dur: 0.7, pre: 0.006, damp: 0.35, er: 10, low: 1.2 },
  outdoor: { dur: 1.6, pre: 0.06, damp: 0.3, er: 4, low: 0.7, sparse: true },
  music: { dur: 4.2, pre: 0.025, damp: 0.6, er: 8, low: 1 },
};
export function impulse(name, sr = SR) {
  const V = VERBS[name], n = Math.floor(V.dur * sr);
  return [0, 1].map((c) => {
    const R = rng(name + c), a = new Float32Array(n), pre = Math.floor(V.pre * sr);
    let lp = 0, lp2 = 0;
    for (let i = pre; i < n; i++) {
      const t = (i - pre) / sr, u = t / V.dur;
      const e = Math.pow(0.001, u) * Math.min(1, t / 0.04 + 0.2);
      const k = Math.max(0.03, V.damp * (1 - u * 0.85)) * Math.min(1, 48000 / sr * 0.9 + 0.1);
      lp += (R.n() - lp) * k; lp2 += (lp - lp2) * 0.08;
      a[i] = (lp + lp2 * (V.low - 0.7) * 2) * e * (V.sparse ? 0.5 : 1);
    }
    for (let j = 0; j < V.er; j++) { const at = pre + Math.floor(R.r(0.002, V.sparse ? 0.4 : 0.09) * sr); if (at < n) a[at] += R.n() * 1.5 * (1 - j / (V.er + 2)); }
    let s = 0; for (let i = 0; i < n; i++) s += a[i] * a[i];
    const g = 1 / Math.sqrt(s || 1); for (let i = 0; i < n; i++) a[i] *= g;
    return a;
  });
}
