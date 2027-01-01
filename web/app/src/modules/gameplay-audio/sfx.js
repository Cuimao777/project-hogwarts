// One-shot sound recipes. Each gen(R, variant) returns a mono Float32Array at SR.
import { SR, TAU, buf, rng, Biquad, filt, white, pink, brown, wander, mix, gain, env, perc, swell, fade, norm, drive, partial, modal, burst, tone, creak, voice, VOWELS, vmix, mtof, smooth, lerp, clamp } from './dsp.js';

const V = Object.values(VOWELS);

// ---------------------------------------------------------------- building blocks
function thump(d, at, R, f = 110, amp = 1, dec = 0.06) { partial(d, at, f * 1.6, amp, dec, 0.002, f, 0.015); burst(d, at, R, { dur: dec * 4, type: 'lp', f: f * 5, amp: amp * 0.8, dec: dec * 0.5 }); }
const WOODBODY = (k = 1) => [[95 * k, 1, 0.09], [160 * k, 0.8, 0.07], [240 * k, 0.6, 0.05], [410 * k, 0.35, 0.035], [690 * k, 0.2, 0.02], [1150 * k, 0.1, 0.012]];
const IRON = (k = 1) => [[523 * k, 0.6, 0.12], [1187 * k, 0.8, 0.09], [1730 * k, 0.6, 0.08], [2410 * k, 0.5, 0.06], [3370 * k, 0.35, 0.05], [4620 * k, 0.2, 0.03]];
function knockWood(d, at, R, k = 1, amp = 1) { modal(d, at, WOODBODY(k), amp * 0.5, R, 0.04); burst(d, at, R, { dur: 0.04, f: 1800 * k, q: 0.8, amp: amp * 0.9, dec: 0.006 }); }
function clink(d, at, R, k = 1, amp = 0.4, len = 1) { modal(d, at, IRON(k).map(([f, a, t]) => [f, a, t * len]), amp * 0.4, R, 0.06); burst(d, at, R, { dur: 0.02, type: 'hp', f: 3000, amp: amp * 0.5, dec: 0.003 }); }
function bubble(d, at, R, f, amp = 0.3, dec) { dec = dec || clamp(18 / f, 0.008, 0.08); partial(d, at, f, amp, dec, 0.002, f * R.r(1.3, 2.2), dec * 1.5); }
function chime(d, at, f, amp = 0.3, dec = 1.2) { // glass / celesta-like
  partial(d, at, f, amp, dec, 0.003); partial(d, at, f * 2.0, amp * 0.25, dec * 0.6); partial(d, at, f * 2.76, amp * 0.18, dec * 0.35); partial(d, at, f * 5.4, amp * 0.07, dec * 0.12);
}
function shimmer(d, at, dur, R, base = 84, count = 14, amp = 0.12, rise = 1) {
  const sc = [0, 2, 4, 7, 9, 11, 14, 16, 19, 21];
  for (let i = 0; i < count; i++) {
    const u = i / count, idx = clamp(Math.floor((rise > 0 ? u : 1 - u) * 7 + R.r(0, 3)), 0, sc.length - 1);
    chime(d, at + u * dur + R.r(0, 0.04), mtof(base + sc[idx]), amp * (0.5 + 0.5 * Math.sin(u * Math.PI)), R.r(0.25, 0.7));
  }
}
function air(d, at, dur, R, f0, f1, amp = 1, q = 1.2, peakAt = 0.4) {
  burst(d, at, R, { dur, f: f0, f2: f1, q, amp, color: 'pink', shape: (t, u) => (u < peakAt ? smooth(0, peakAt, u) : 1 - smooth(peakAt, 1, u)) });
}
function grains(d, at, dur, R, count, { f = [1500, 5000], amp = 0.3, len = [0.004, 0.02], q = 1.5, shape = (u) => Math.sin(u * Math.PI) } = {}) {
  for (let i = 0; i < count; i++) { const u = R(), l = R.r(len[0], len[1]); burst(d, at + u * dur, R, { dur: l * 3, f: R.r(f[0], f[1]), q, att: l * 0.3, dec: l * 0.6, amp: amp * shape(u) * R.r(0.3, 1) }); }
}
function crackle(d, at, dur, R, rate, amp = 0.5) {
  const n = Math.floor(dur * rate);
  for (let i = 0; i < n; i++) {
    const t = at + R() * dur, big = R() < 0.08, a = amp * (big ? 1.6 : Math.pow(R(), 2.5));
    burst(d, t, R, { dur: big ? 0.05 : 0.012, type: big ? 'bp' : 'hp', f: big ? R.r(700, 2000) : R.r(1500, 6000), q: 1, att: 0.0003, dec: big ? 0.008 : R.r(0.0008, 0.003), amp: a });
    if (big) for (let k = 0; k < 4; k++) burst(d, t + R.r(0.005, 0.06), R, { dur: 0.01, type: 'hp', f: 2500, att: 0.0003, dec: 0.0015, amp: a * 0.4 });
  }
}
/** A phrase of unintelligible speech. */
export function babble(dur, R, f0 = 180, { rate = 4.5, excite = 1 } = {}) {
  const syl = []; let t = 0;
  while (t < dur) { const l = R.r(0.6, 1.4) / rate; syl.push({ t, l, v: R.pick(V), p: R.r(0.9, 1.15), a: R() < 0.12 ? 0 : R.r(0.5, 1) }); t += l; }
  let si = 0;
  const cur = (tt) => { while (si < syl.length - 1 && tt >= syl[si].t + syl[si].l) si++; return syl[si]; };
  const contour = R.r(-0.15, 0.1);
  const out = voice(dur, R, (tt, u) => { const s = cur(tt); return f0 * (1 + contour * u) * lerp(1, s.p, 0.6 * excite); },
    (tt, u) => { const s = cur(tt), k = (tt - s.t) / s.l; return s.a * Math.pow(Math.sin(clamp(k, 0, 1) * Math.PI), 0.6) * smooth(0, 0.05, u) * (1 - smooth(0.9, 1, u)); },
    (tt) => { const s = cur(tt), nx = syl[Math.min(si + 1, syl.length - 1)]; return vmix(s.v, nx.v, smooth(0.5, 1, (tt - s.t) / s.l)); },
    { scale: f0 > 170 ? 1.15 : 1, breath: 0.06 });
  for (const s of syl) if (s.a && R() < 0.35) burst(out, s.t, R, { dur: 0.05, type: 'hp', f: R.r(3000, 6000), amp: 0.03, att: 0.01, dec: 0.015 });
  return out;
}
function stoneGrind(dur, R, heavy = 1) {
  const d = buf(dur), w = wander(d.length, 9, R), w2 = wander(d.length, 31, R);
  const shape = (u) => smooth(0, 0.12, u) * (1 - smooth(0.8, 1, u));
  const lo = filt(brown(dur, R), 'lp', 160 / heavy + 40); const mid = filt(pink(dur, R), 'bp', 420, 0.9); const hi = filt(white(dur, R), 'bp', 1900, 1.2);
  for (let i = 0; i < d.length; i++) { const u = i / d.length, s = shape(u); d[i] = (lo[i] * 2.2 * heavy * (0.6 + w[i] * 0.6) + mid[i] * 1.6 * (0.3 + w[i]) + hi[i] * 0.12 * w2[i] * w2[i]) * s; }
  mix(d, creak(dur, R, (t, u) => 22 + 14 * Math.sin(u * 5), (t, u) => shape(u), [[70, 4, 3], [130, 5, 2], [260, 6, 1]], 0.5), 0, 1.5);
  grains(d, 0, dur, R, Math.floor(dur * 40), { f: [600, 3000], amp: 0.12, len: [0.005, 0.03] });
  return d;
}

// ---------------------------------------------------------------- footsteps
function step(R, kind) {
  const d = buf(0.4), gap = R.r(0.05, 0.09);
  const heel = (at, a) => {
    switch (kind) {
      case 'stone':
        burst(d, at, R, { dur: 0.08, f: R.r(900, 1500), q: 1.1, amp: a, dec: 0.012 });
        burst(d, at, R, { dur: 0.03, type: 'hp', f: 3000, amp: a * 0.6, dec: 0.005 });
        partial(d, at, R.r(140, 190), a * 0.22, 0.015, 0.001, 110, 0.01);
        grains(d, at + 0.01, 0.08, R, 5, { f: [2500, 6000], amp: a * 0.12 });
        break;
      case 'wood':
        modal(d, at, [[R.r(105, 130), 1, 0.05], [R.r(190, 230), 0.7, 0.04], [R.r(320, 380), 0.4, 0.025], [R.r(620, 760), 0.2, 0.012]], a * 0.6);
        burst(d, at, R, { dur: 0.05, f: R.r(700, 1100), q: 1, amp: a * 0.7, dec: 0.008 });
        break;
      case 'grass':
        burst(d, at, R, { dur: 0.2, f: R.r(2500, 4000), f2: 1800, q: 0.6, amp: a * 0.5, att: 0.025, dec: 0.05 });
        grains(d, at, 0.16, R, 22, { f: [2000, 7000], amp: a * 0.25, len: [0.003, 0.012] });
        burst(d, at, R, { dur: 0.1, type: 'lp', f: 300, amp: a * 1.2, att: 0.01, dec: 0.025 });
        break;
      case 'snow':
        grains(d, at, 0.2, R, 70, { f: [700, 2600], amp: a * 0.5, len: [0.004, 0.014], q: 2.5, shape: (u) => Math.sin(Math.pow(u, 0.7) * Math.PI) });
        mix(d, creak(0.16, R, (t, u) => 300 + 500 * u, (t, u) => Math.sin(u * Math.PI), [[1100, 3, 1], [1900, 4, 0.6]], 0.8), at + 0.02, a * 0.5);
        burst(d, at, R, { dur: 0.15, type: 'lp', f: 400, amp: a, att: 0.02, dec: 0.04 });
        break;
      case 'gravel':
        grains(d, at, 0.14, R, 45, { f: [1200, 5500], amp: a * 0.5, len: [0.002, 0.008], q: 2 });
        burst(d, at, R, { dur: 0.08, type: 'lp', f: 500, amp: a, att: 0.005, dec: 0.02 });
        break;
      case 'carpet':
        burst(d, at, R, { dur: 0.12, type: 'lp', f: 420, amp: a * 1.5, att: 0.008, dec: 0.03 });
        burst(d, at, R, { dur: 0.1, f: 1200, q: 0.7, amp: a * 0.12, att: 0.015, dec: 0.03 });
        break;
      case 'water':
        burst(d, at, R, { dur: 0.25, f: R.r(900, 1400), f2: 2600, q: 0.8, amp: a * 0.8, att: 0.015, dec: 0.06 });
        for (let i = 0; i < 7; i++) bubble(d, at + R.r(0.01, 0.2), R, R.r(500, 1800), a * 0.25);
        break;
    }
  };
  heel(0.005, 1);
  if (kind !== 'snow') heel(0.005 + gap, R.r(0.35, 0.6));
  if (kind === 'wood' && R() < 0.3) mix(d, creak(0.18, R, (t, u) => 90 + 60 * u, (t, u) => Math.sin(u * Math.PI), [[420, 8, 1], [900, 10, 0.5]]), 0.08, 0.5);
  return d;
}

// ---------------------------------------------------------------- recipes
// vol: mix level. ref: metres within which the sound is at full level. max: cull distance. verb: reverb send. n: variants.
export const SFX = {
  bell: { n: 1, vol: 0.9, ref: 120, max: 4000, verb: 0.5, gap: 0.4, prio: 3, gen(R) {
    const d = buf(9), f = 146.8; // D3 nominal; church-bell partial series
    const P = [[0.5, 0.55, 4.5], [1, 0.6, 3.2], [1.2, 0.5, 2.6], [1.5, 0.22, 1.8], [2, 0.7, 2.2], [2.52, 0.25, 1.2], [2.67, 0.2, 1.1], [3.01, 0.28, 0.9], [4.07, 0.2, 0.6], [5.38, 0.12, 0.4], [6.8, 0.08, 0.25], [8.2, 0.05, 0.15]];
    for (const [r, a, t] of P) { partial(d, 0.01, f * r, a, t * 0.55, 0.002); partial(d, 0.01, f * r * 1.0021 + 0.3, a * 0.5, t * 0.5, 0.002); }
    burst(d, 0.01, R, { dur: 0.1, f: 2200, q: 0.7, amp: 0.8, dec: 0.012 });
    thump(d, 0.01, R, 90, 0.4, 0.05);
    return fade(d, 0.001, 1.5);
  } },
  door_open: { n: 3, vol: 0.6, ref: 3, max: 45, verb: 0.3, gen(R) {
    const d = buf(1.5);
    clink(d, 0.01, R, 1.3, 0.35, 0.5); clink(d, 0.07, R, 1.1, 0.25, 0.4); knockWood(d, 0.08, R, 1.2, 0.35);
    const r0 = R.r(70, 130), r1 = R.r(160, 320), len = R.r(0.6, 1.0), w = wander(Math.ceil(len * SR) + 10, 6, R);
    mix(d, creak(len, R, (t, u) => lerp(r0, r1, smooth(0, 0.7, u)) * (0.85 + 0.3 * w[Math.floor(t * SR)]), (t, u) => swell(0.1, len * 0.5, len * 0.4)(t) * (0.5 + w[Math.floor(t * SR)]), [[R.r(450, 600), 9, 1], [R.r(1000, 1300), 12, 0.8], [R.r(2100, 2600), 14, 0.4], [230, 5, 0.6]], 0.06), 0.15, 1.6);
    air(d, 0.15, 0.8, R, 200, 500, 0.5, 0.7);
    return d;
  } },
  door_close: { n: 3, vol: 0.7, ref: 3, max: 50, verb: 0.35, gen(R) {
    const d = buf(1.1);
    air(d, 0, 0.3, R, 250, 600, 0.5, 0.8, 0.85);
    thump(d, 0.28, R, R.r(70, 90), 1, 0.09); knockWood(d, 0.28, R, R.r(0.8, 1), 1);
    burst(d, 0.28, R, { dur: 0.3, type: 'lp', f: 900, amp: 0.6, dec: 0.05 });
    clink(d, 0.3, R, 1.2, 0.3, 0.5); clink(d, 0.36, R, 1.4, 0.15, 0.4);
    return d;
  } },
  door_locked: { n: 2, vol: 0.6, ref: 3, max: 30, verb: 0.25, gap: 0.3, gen(R) {
    const d = buf(0.8);
    for (let i = 0; i < 4; i++) { const t = 0.01 + i * R.r(0.09, 0.13); clink(d, t, R, R.r(0.9, 1.3), 0.5, 0.45); knockWood(d, t + 0.01, R, 1.1, 0.5); }
    return d;
  } },
  thunder: { n: 3, vol: 1.0, ref: 1500, max: 20000, verb: 0.3, gap: 0.5, prio: 3, gen(R, v) {
    // v0 close crack, v1 mid, v2 distant roll
    const dur = 7 + v, d = buf(dur), n = d.length;
    const near = 1 - v / 2;
    const rolls = Array.from({ length: 9 }, (_, i) => ({ t: i === 0 ? 0.05 : R.r(0.2, dur * 0.6), a: R.r(0.4, 1) * (i === 0 ? 1.3 : 1), att: R.r(0.05, 0.5) + v * 0.2, dec: R.r(0.6, 1.8) }));
    const E = new Float32Array(n);
    for (const r of rolls) for (let i = Math.floor(r.t * SR); i < n; i++) { const t = i / SR - r.t; E[i] += r.a * (t < r.att ? t / r.att : Math.exp(-(t - r.att) / r.dec)); }
    const lo = filt(filt(brown(dur, R), 'lp', 220 - v * 50), 'hp', 28), mid = filt(pink(dur, R), 'bp', 500 - v * 120, 0.6), fl = wander(n, 14, R);
    for (let i = 0; i < n; i++) { const e = E[i] * (0.55 + 0.9 * fl[i]); d[i] = lo[i] * 3 * e + mid[i] * (0.5 + near) * e * e * 0.8; }
    if (v < 2) {
      for (let i = 0; i < (v ? 6 : 16); i++) burst(d, R.r(0, 0.5) * (i ? 1 : 0), R, { dur: 0.4, type: 'lp', f: R.r(2500, 7000) * (v ? 0.4 : 1), amp: (v ? 0.5 : 1.4) * R.r(0.4, 1), att: 0.001, dec: R.r(0.02, 0.09) });
      thump(d, 0.02, R, 55, 1.2, 0.3);
    }
    return fade(drive(norm(d, 1), 1.6), 0.005, 1.5);
  } },
  stair_move: { n: 2, vol: 0.6, ref: 10, max: 120, verb: 0.4, gap: 0.8, prio: 2, gen(R) {
    const dur = 4.5, d = buf(dur + 1);
    thump(d, 0.02, R, 60, 1, 0.15); clink(d, 0.02, R, 0.4, 0.6, 2);
    mix(d, stoneGrind(dur, R, 1.3), 0.1, 0.9);
    for (let t = 0.4; t < dur - 0.3; t += R.r(0.28, 0.4)) { clink(d, t, R, R.r(0.45, 0.55), 0.22, 1.2); thump(d, t, R, 80, 0.25, 0.05); }
    mix(d, creak(dur * 0.8, R, (t, u) => 40 + 25 * Math.sin(u * 3), (t, u) => Math.sin(u * Math.PI), [[180, 8, 1], [370, 10, 0.7], [820, 12, 0.3]], 0.2), 0.4, 1.2);
    thump(d, dur, R, 55, 1.3, 0.2); burst(d, dur, R, { dur: 0.8, type: 'lp', f: 700, amp: 0.8, dec: 0.15 });
    return d;
  } },
  stair_grind: { n: 2, vol: 0.5, ref: 8, max: 90, verb: 0.35, gap: 0.6, gen(R) { return stoneGrind(2.6, R, 1); } },
  owl: { n: 4, vol: 0.4, ref: 12, max: 220, verb: 0.45, gap: 0.7, gen(R, v) {
    const d = buf(3.2), f = R.r(360, 430);
    const hoot = (at, len, k = 1, trem = 0, a = 1) => {
      const s = tone(len, (t, u) => f * k * (0.9 + 0.12 * Math.sin(Math.min(1, u * 1.3) * Math.PI) - 0.06 * u), (t, u) => smooth(0, 0.18, u) * (1 - smooth(0.55, 1, u)) * (1 - trem * (0.5 + 0.5 * Math.sin(t * TAU * 13))), [1, 0.12, 0.04]);
      mix(d, s, at, a);
      burst(d, at, R, { dur: len, f: f * k * 1.5, q: 2, amp: a * 0.25, shape: (t, u) => Math.sin(u * Math.PI) });
    };
    if (v === 3) { // tawny "ke-wick"
      for (let i = 0; i < 2; i++) mix(d, voice(0.28, R, (t, u) => 900 + 500 * Math.sin(u * Math.PI), (t, u) => Math.sin(u * Math.PI) ** 0.7, (t, u) => vmix(VOWELS.e, VOWELS.i, u), { breath: 0.5, scale: 1.6 }), 0.05 + i * 0.7, 2);
    } else {
      hoot(0.05, 0.55, 1);
      if (v !== 1) { hoot(1.1, 0.12, 0.95, 0, 0.5); hoot(1.35, 1.3, 1.02, 0.7); } else { hoot(0.9, 0.3, 1.05); hoot(1.3, 0.3, 1.05); hoot(1.75, 0.6, 0.97); }
    }
    return d;
  } },
  wings: { n: 3, vol: 0.45, ref: 3, max: 40, verb: 0.15, gap: 0.25, gen(R) {
    const d = buf(1.1), n = R.i(3, 5), per = R.r(0.16, 0.22);
    for (let i = 0; i < n; i++) {
      const t = 0.02 + i * per, a = 1 - i / (n + 2);
      burst(d, t, R, { dur: per, f: R.r(350, 500), f2: 900, q: 0.9, amp: a * 1.4, color: 'pink', shape: (tt, u) => Math.sin(u * Math.PI) ** 2 });
      burst(d, t + 0.02, R, { dur: per * 0.7, f: 2600, q: 0.8, amp: a * 0.12, shape: (tt, u) => Math.sin(u * Math.PI) ** 2 });
    }
    return d;
  } },
  splash: { n: 3, vol: 0.7, ref: 5, max: 90, verb: 0.2, gap: 0.15, gen(R) {
    const d = buf(1.8);
    thump(d, 0.01, R, 90, 0.5, 0.06);
    burst(d, 0.01, R, { dur: 1.2, f: 3200, f2: 700, q: 0.5, amp: 1.2, att: 0.008, dec: 0.18 });
    burst(d, 0.03, R, { dur: 0.6, type: 'lp', f: 900, amp: 1.2, att: 0.02, dec: 0.12, color: 'pink' });
    for (let i = 0; i < 45; i++) { const t = 0.03 + Math.pow(R(), 1.8) * 1.2; bubble(d, t, R, R.r(350, 2400), R.r(0.05, 0.25) * (1 - t / 1.4)); }
    grains(d, 0.25, 1.1, R, 40, { f: [2000, 6000], amp: 0.15, shape: (u) => 1 - u });
    return d;
  } },
  oars: { n: 3, vol: 0.5, ref: 4, max: 50, verb: 0.15, gap: 0.5, gen(R) {
    const d = buf(1.7);
    burst(d, 0.02, R, { dur: 0.3, f: 1200, f2: 2200, q: 0.8, amp: 0.6, att: 0.01, dec: 0.06 });
    for (let i = 0; i < 8; i++) bubble(d, R.r(0.03, 0.25), R, R.r(300, 900), 0.2);
    air(d, 0.15, 0.8, R, 500, 1100, 0.9, 1.0, 0.5);
    for (let i = 0; i < 10; i++) bubble(d, R.r(0.2, 0.9), R, R.r(250, 700), 0.12);
    mix(d, creak(0.35, R, (t, u) => 60 + 50 * u, (t, u) => Math.sin(u * Math.PI), [[520, 8, 1], [1100, 10, 0.5]], 0.1), 0.3, 0.5);
    knockWood(d, 0.95, R, 1.6, 0.12);
    for (let i = 0; i < 9; i++) bubble(d, R.r(1.0, 1.6), R, R.r(900, 2600), 0.12);
    return d;
  } },
  fire: { n: 2, vol: 0.45, ref: 3, max: 35, verb: 0.15, gap: 0.5, gen(R) {
    const d = buf(2.5), w = wander(d.length, 5, R), lo = filt(brown(2.5, R), 'lp', 400);
    for (let i = 0; i < d.length; i++) d[i] = lo[i] * (0.4 + w[i]) * 0.8;
    env(d, swell(0.3, 1.6, 0.6));
    crackle(d, 0.05, 2.3, R, 28, 0.9);
    return d;
  } },
  magic_cast: { n: 3, vol: 0.55, ref: 5, max: 70, verb: 0.4, gap: 0.08, gen(R, v) {
    const d = buf(1.6), base = [76, 79, 74][v];
    air(d, 0, 0.45, R, 500, 5000, 1.3, 1.5, 0.6);
    mix(d, tone(0.5, (t, u) => mtof(base - 12) * (1 + u * 1.0), (t, u) => Math.sin(u * Math.PI) ** 2, [1, 0.4, 0.2]), 0.05, 0.18);
    partial(d, 0.25, 180, 0.4, 0.08, 0.005, 90, 0.05);
    shimmer(d, 0.22, 0.35, R, base + 5, 9, 0.13);
    chime(d, 0.26, mtof(base + 12), 0.2, 0.5);
    return d;
  } },
  magic_chime: { n: 3, vol: 0.5, ref: 6, max: 80, verb: 0.6, gap: 0.2, gen(R, v) {
    const d = buf(3.5), ch = [[74, 81, 86, 90], [76, 83, 88, 91], [79, 86, 90, 95]][v];
    ch.forEach((m, i) => chime(d, 0.01 + i * 0.09, mtof(m), 0.25, 0.9));
    shimmer(d, 0.3, 0.8, R, 91, 8, 0.05, -1);
    return d;
  } },
  lumos: { n: 1, vol: 0.5, ref: 5, max: 50, verb: 0.6, gap: 0.2, gen(R) {
    const d = buf(3);
    air(d, 0, 0.7, R, 800, 6000, 0.6, 2, 0.8);
    [69, 76, 81, 85, 88].forEach((m, i) => { const f = mtof(m); mix(d, tone(2.4, (t) => f * (1 + 0.002 * Math.sin(t * 5 + i)), (t) => smooth(0, 0.35 + i * 0.05, t) * Math.exp(-Math.max(0, t - 0.4) / 0.6), [1, 0.15]), 0.3 + i * 0.03, 0.16); });
    chime(d, 0.55, mtof(93), 0.15, 0.8);
    return fade(d, 0.01, 0.4);
  } },
  ignite: { n: 2, vol: 0.6, ref: 4, max: 50, verb: 0.25, gap: 0.08, gen(R) {
    const d = buf(1.5);
    burst(d, 0, R, { dur: 0.05, type: 'hp', f: 3000, amp: 0.4, dec: 0.01 });
    burst(d, 0.03, R, { dur: 1.3, type: 'lp', f: 300, f2: 2400, q: 1, amp: 2.2, color: 'pink', shape: (t) => smooth(0, 0.12, t) * Math.exp(-Math.max(0, t - 0.12) / 0.3) });
    partial(d, 0.05, 70, 0.6, 0.15, 0.04, 120, 0.1);
    crackle(d, 0.1, 1.2, R, 30, 0.5);
    return d;
  } },
  page: { n: 4, vol: 0.4, ref: 2, max: 20, verb: 0.15, gap: 0.1, gen(R) {
    const d = buf(0.7), len = R.r(0.25, 0.4);
    const w = wander(Math.ceil(0.7 * SR), 60, R);
    burst(d, 0.01, R, { dur: len, f: R.r(2000, 3000), f2: 5000, q: 0.7, amp: 0.8, shape: (t, u) => Math.sin(u * Math.PI) * (0.3 + w[Math.floor(t * SR)]) });
    grains(d, 0.01, len, R, 30, { f: [2500, 8000], amp: 0.4, len: [0.002, 0.008] });
    burst(d, len, R, { dur: 0.12, f: 900, q: 0.8, amp: 0.7, att: 0.005, dec: 0.025 });
    return d;
  } },
  book_fly: { n: 3, vol: 0.5, ref: 4, max: 45, verb: 0.3, gap: 0.12, gen(R) {
    const d = buf(1.4), rate = R.r(9, 14);
    for (let t = 0.02; t < 1.0; t += 1 / rate) { const a = Math.sin((t / 1.05) * Math.PI); burst(d, t, R, { dur: 0.07, f: R.r(1200, 2600), q: 0.9, amp: a, att: 0.01, dec: 0.018 }); burst(d, t, R, { dur: 0.06, type: 'lp', f: 500, amp: a * 0.8, att: 0.01, dec: 0.015 }); }
    air(d, 0, 1.1, R, 400, 1400, 0.8, 1, 0.5);
    shimmer(d, 0.2, 0.6, R, 86, 5, 0.05);
    return d;
  } },
  shatter: { n: 3, vol: 0.7, ref: 5, max: 70, verb: 0.35, gap: 0.1, prio: 2, gen(R) {
    const d = buf(1.8);
    thump(d, 0.005, R, 140, 0.6, 0.04);
    burst(d, 0.005, R, { dur: 0.5, type: 'hp', f: 2500, amp: 1, att: 0.001, dec: 0.07 });
    for (let i = 0; i < 70; i++) {
      const t = 0.005 + Math.pow(R(), 2.6) * 1.1, f = R.r(2200, 7500), a = R.r(0.05, 0.22) * (1 - t / 1.3), dc = R.r(0.02, 0.12);
      partial(d, t, f, a, dc, 0.0005); partial(d, t, f * R.r(1.4, 1.7), a * 0.6, dc * 0.7, 0.0005); partial(d, t, f * 2.31, a * 0.3, dc * 0.5, 0.0005);
    }
    return d;
  } },
  repair: { n: 2, vol: 0.6, ref: 5, max: 60, verb: 0.45, gap: 0.2, gen(R) {
    const s = buf(1.3);
    burst(s, 0.005, R, { dur: 0.6, type: 'hp', f: 2500, amp: 0.5, dec: 0.12 });
    for (let i = 0; i < 50; i++) { const t = Math.pow(R(), 2) * 1.0, f = R.r(2000, 6500); partial(s, t, f, R.r(0.05, 0.2) * (1 - t / 1.2), R.r(0.03, 0.1), 0.0005); }
    s.reverse();
    const d = buf(2.8); mix(d, s, 0, 1);
    knockWood(d, 1.3, R, 2.2, 0.4); chime(d, 1.3, mtof(86), 0.25, 0.5); chime(d, 1.36, mtof(93), 0.18, 0.45);
    return d;
  } },
  secret_open: { n: 2, vol: 0.6, ref: 6, max: 70, verb: 0.45, gap: 1, prio: 2, gen(R) {
    const d = buf(4.6);
    clink(d, 0.01, R, 0.6, 0.7, 1.5); thump(d, 0.01, R, 70, 0.8, 0.1); clink(d, 0.18, R, 0.5, 0.5, 1.5);
    mix(d, stoneGrind(2.8, R, 1.4), 0.35, 1);
    air(d, 0.6, 2.6, R, 300, 900, 0.8, 0.8, 0.5);
    thump(d, 3.1, R, 50, 1.2, 0.25);
    [62, 69, 74].forEach((m, i) => chime(d, 3.1 + i * 0.05, mtof(m + 12), 0.06, 0.5));
    return d;
  } },
  armour: { n: 3, vol: 0.6, ref: 4, max: 50, verb: 0.35, gap: 0.3, gen(R) {
    const d = buf(1.5);
    let t = 0.01;
    for (let i = 0; i < R.i(5, 9); i++) { clink(d, t, R, R.r(0.55, 1.1), R.r(0.3, 0.8), R.r(0.8, 1.8)); burst(d, t, R, { dur: 0.08, f: R.r(2500, 4500), q: 2, amp: 0.3, dec: 0.02 }); t += R.r(0.04, 0.16); }
    mix(d, creak(0.4, R, (tt, u) => 500 + 300 * u, (tt, u) => Math.sin(u * Math.PI), [[1800, 15, 1], [2900, 15, 0.6]], 0.05), 0.1, 0.25);
    thump(d, 0.02, R, 120, 0.4, 0.05);
    return d;
  } },
  ghost: { n: 3, vol: 0.35, ref: 5, max: 50, verb: 0.8, gap: 1.5, gen(R) {
    const dur = 3.6, d = buf(dur), f = R.r(260, 340), w = wander(d.length + 10, 1.5, R);
    const W = (t) => w[Math.floor(t * SR)];
    mix(d, voice(dur, R, (t, u) => f * (1 + 0.25 * Math.sin(u * 3.5) + 0.012 * Math.sin(t * 31)), (t, u) => Math.sin(u * Math.PI) ** 1.5 * (0.5 + W(t)), (t, u) => vmix(VOWELS.u, VOWELS.o, W(t)), { breath: 0.5, scale: 1.1, tilt: 0.25 }), 0, 1.5);
    mix(d, tone(dur, (t, u) => f * 1.5 * (1 + 0.2 * Math.sin(u * 3.5 + 1)), (t, u) => Math.sin(u * Math.PI) ** 2 * W(t), [1, 0.2]), 0, 0.05);
    const nz = white(dur, R), F = new Biquad('bp', 800, 6);
    for (let i = 0; i < nz.length; i++) { if ((i & 63) === 0) F.set(500 + w[i] * 1200, 6); d[i] += F.run(nz[i]) * 0.5 * Math.sin((i / nz.length) * Math.PI); }
    return d;
  } },
  crowd: { n: 2, vol: 0.45, ref: 10, max: 120, verb: 0.4, gap: 1.5, gen(R) {
    const dur = 4, d = buf(dur);
    for (let i = 0; i < 14; i++) { const l = R.r(1.2, 2.6); mix(d, babble(l, R, R.r(120, 290), { rate: R.r(3.5, 5.5) }), R.r(0, dur - l), R.r(0.3, 1)); }
    filt(d, 'lp', 2800);
    return env(d, swell(0.6, 2.4, 1));
  } },
  chatter: { n: 4, vol: 0.45, ref: 4, max: 40, verb: 0.3, gap: 0.6, gen(R, v) {
    const d = buf(2.6), f = [210, 135, 250, 160][v];
    mix(d, babble(1.3, R, f), 0.02, 1); mix(d, babble(1.1, R, f > 180 ? 140 : 230), 1.4, 0.8);
    if (v === 2) for (let i = 0; i < 5; i++) mix(d, voice(0.11, R, () => 300 - i * 12, (t, u) => Math.sin(u * Math.PI), () => VOWELS.a, { breath: 0.4, scale: 1.15 }), 1.5 + i * 0.16, 0.8);
    return filt(d, 'lp', 3500);
  } },
  footstep_stone: { n: 6, vol: 0.45, ref: 2.5, max: 30, verb: 0.3, gap: 0.05, prio: 0, gen: (R) => step(R, 'stone') },
  footstep_wood: { n: 6, vol: 0.42, ref: 2.5, max: 30, verb: 0.25, gap: 0.05, prio: 0, gen: (R) => step(R, 'wood') },
  footstep_grass: { n: 5, vol: 0.4, ref: 2.5, max: 25, verb: 0.05, gap: 0.05, prio: 0, gen: (R) => step(R, 'grass') },
  footstep_snow: { n: 5, vol: 0.42, ref: 2.5, max: 25, verb: 0.05, gap: 0.05, prio: 0, gen: (R) => step(R, 'snow') },
  train_whistle: { n: 1, vol: 0.45, ref: 250, max: 6000, verb: 0.6, gap: 3, prio: 3, gen(R) {
    const d = buf(4.6);
    const blow = (at, len) => {
      const ch = [311, 392, 466, 587]; // steam chime chord
      const e = (t) => smooth(0, 0.12, t) * (1 - smooth(len - 0.25, len, t));
      const bend = (t) => 0.94 + 0.06 * smooth(0, 0.25, t) - 0.03 * smooth(len - 0.3, len, t);
      const w = wander(Math.ceil(len * SR) + 10, 18, R);
      ch.forEach((f, i) => {
        mix(d, tone(len, (t) => f * bend(t) * (1 + 0.004 * (w[Math.floor(t * SR)] - 0.5)), (t) => e(t) * (0.8 + 0.3 * w[Math.floor(t * SR)]), [1, 0.35, 0.18, 0.08]), at, 0.2 - i * 0.02);
        burst(d, at, R, { dur: len, f: f * 2, q: 8, amp: 0.5, shape: e });
      });
      burst(d, at, R, { dur: len, type: 'hp', f: 2500, amp: 0.06, shape: e });
    };
    blow(0.02, 0.7); blow(0.95, 2.6);
    // slap back off the hills
    const echo = filt(d.slice(), 'lp', 1200); mix(d, echo, 0.45, 0.25); mix(d, echo, 0.9, 0.12);
    return fade(d, 0.01, 0.5);
  } },
  knock: { n: 3, vol: 0.65, ref: 3, max: 40, verb: 0.3, gap: 0.4, gen(R, v) {
    const d = buf(1.0), n = v === 2 ? 2 : 3;
    for (let i = 0; i < n; i++) knockWood(d, 0.01 + i * R.r(0.17, 0.21), R, R.r(1.25, 1.4), R.r(0.8, 1));
    return d;
  } },
  whoosh: { n: 3, vol: 0.55, ref: 5, max: 60, verb: 0.2, gap: 0.15, gen(R) {
    const dur = R.r(0.7, 1.1), d = buf(dur + 0.05), nz = pink(dur, R), F = new Biquad('bp', 400, 1.4), F2 = new Biquad('lp', 300, 0.7), top = R.r(1400, 2400);
    for (let i = 0; i < nz.length; i++) { const u = i / nz.length, e = Math.sin(Math.pow(u, 0.8) * Math.PI) ** 2; if ((i & 31) === 0) F.set(250 + top * e, 1.4); d[i] = (F.run(nz[i]) * 1.5 + F2.run(nz[i]) * 0.8) * e; }
    return d;
  } },
  cat: { n: 3, vol: 0.45, ref: 3, max: 35, verb: 0.25, gap: 0.8, gen(R, v) {
    const len = [0.75, 0.5, 0.95][v], f = R.r(480, 600), d = buf(len + 0.05);
    mix(d, voice(len, R, (t, u) => f * (0.85 + 0.4 * Math.sin(Math.min(1, u * 1.2) * Math.PI * 0.85) - 0.15 * u), (t, u) => smooth(0, 0.12, u) * (1 - smooth(0.6, 1, u)),
      (t, u) => (u < 0.35 ? vmix(VOWELS.i, VOWELS.ae, smooth(0, 0.35, u)) : vmix(VOWELS.ae, VOWELS.u, smooth(0.35, 1, u))), { breath: 0.12, scale: 1.45, tilt: 0.8 }), 0.01, 1);
    return d;
  } },
  squid: { n: 2, vol: 0.55, ref: 40, max: 700, verb: 0.6, gap: 2, prio: 3, gen(R) {
    const dur = 5, d = buf(dur), w = wander(d.length + 10, 3, R), W = (t) => w[Math.floor(t * SR)];
    const g = tone(dur, (t, u) => 48 + 30 * Math.sin(u * Math.PI) + 8 * W(t), (t, u) => Math.sin(u * Math.PI) ** 1.2, [1, 0.8, 0.6, 0.45, 0.3, 0.2, 0.12]);
    const F = new Biquad('lp', 200, 4);
    for (let i = 0; i < g.length; i++) { if ((i & 63) === 0) F.set(120 + 380 * w[i] * Math.sin((i / g.length) * Math.PI), 4); d[i] += F.run(g[i]) * 0.5; }
    mix(d, env(filt(brown(dur, R), 'lp', 300), (t, u) => Math.sin(u * Math.PI)), 0, 1.2);
    for (let i = 0; i < 60; i++) bubble(d, R.r(0.3, 4.3), R, R.r(90, 400), R.r(0.05, 0.2), R.r(0.04, 0.12));
    air(d, 1, 3.5, R, 300, 1200, 1.2, 0.6, 0.4);
    return drive(norm(d, 1), 1.5);
  } },

  // ---- extras used by gameplay itself ----
  footstep_gravel: { n: 4, vol: 0.4, ref: 2.5, max: 25, verb: 0.05, gap: 0.05, prio: 0, gen: (R) => step(R, 'gravel') },
  footstep_carpet: { n: 4, vol: 0.3, ref: 2.5, max: 20, verb: 0.1, gap: 0.05, prio: 0, gen: (R) => step(R, 'carpet') },
  footstep_water: { n: 4, vol: 0.32, ref: 2.5, max: 30, verb: 0.1, gap: 0.05, prio: 0, gen: (R) => step(R, 'water') },
  land: { n: 2, vol: 0.5, ref: 3, max: 30, verb: 0.2, gap: 0.2, gen(R) { const d = buf(0.5); thump(d, 0.005, R, 75, 1, 0.08); burst(d, 0.005, R, { dur: 0.25, f: 700, q: 0.6, amp: 0.5, dec: 0.05 }); return d; } },
  swim: { n: 3, vol: 0.4, ref: 3, max: 30, verb: 0.1, gap: 0.3, gen(R) { const d = buf(1.1); air(d, 0, 0.9, R, 600, 1600, 1.2, 0.8, 0.35); for (let i = 0; i < 12; i++) bubble(d, R.r(0.05, 0.8), R, R.r(400, 1600), 0.15); return d; } },
  swim_under: { n: 2, vol: 0.45, ref: 3, max: 30, verb: 0.3, gap: 0.4, under: true, gen(R) { const d = buf(1.3); air(d, 0, 1.1, R, 200, 500, 1.5, 1, 0.4); for (let i = 0; i < 14; i++) bubble(d, R.r(0.1, 1.1), R, R.r(250, 900), 0.25); return d; } },
  freeze: { n: 1, vol: 0.35, ref: 5, max: 50, verb: 0.7, gap: 0.3, ui: true, gen(R) { const d = buf(2.2); mix(d, tone(1.2, (t, u) => 900 * Math.pow(0.25, u), (t, u) => (1 - u) ** 2 * smooth(0, 0.02, u), [1, 0.3, 0.1]), 0, 0.3); [96, 91, 88].forEach((m, i) => chime(d, i * 0.05, mtof(m), 0.12, 0.5)); air(d, 0, 0.8, R, 5000, 400, 0.6, 2, 0.1); return d; } },
  unfreeze: { n: 1, vol: 0.3, ref: 5, max: 50, verb: 0.6, gap: 0.3, ui: true, gen(R) { const d = buf(1.6); mix(d, tone(0.7, (t, u) => 220 * Math.pow(4, u), (t, u) => u * u * (1 - smooth(0.9, 1, u)), [1, 0.3]), 0, 0.3); air(d, 0, 0.75, R, 400, 5000, 0.7, 2, 0.9); chime(d, 0.68, mtof(91), 0.14, 0.3); return d; } },
  // ambient critters & details
  drip: { n: 4, vol: 0.25, ref: 3, max: 30, verb: 0.7, gap: 0.1, prio: 0, gen(R) { const d = buf(0.3); bubble(d, 0.005, R, R.r(700, 1500), 0.6, 0.03); return d; } },
  tick: { n: 2, vol: 0.16, ref: 4, max: 40, verb: 0.4, gap: 0.2, prio: 0, gen(R, v) { const d = buf(0.2); clink(d, 0.005, R, v ? 1.5 : 1.8, 0.5, 0.25); knockWood(d, 0.005, R, 3, 0.3); return d; } },
  clink: { n: 4, vol: 0.14, ref: 4, max: 40, verb: 0.4, gap: 0.1, prio: 0, gen(R) { const d = buf(0.6), f = R.r(2500, 4200); for (let i = 0; i < R.i(1, 3); i++) { const t = 0.005 + i * R.r(0.06, 0.15); partial(d, t, f, 0.5, 0.06); partial(d, t, f * 1.52, 0.3, 0.04); partial(d, t, f * 2.4, 0.15, 0.03); } return d; } },
  creak: { n: 3, vol: 0.2, ref: 4, max: 30, verb: 0.4, gap: 1, prio: 0, gen(R) { const l = R.r(0.3, 0.6); return creak(l, R, (t, u) => 50 + 70 * Math.sin(u * 2.5), (t, u) => Math.sin(u * Math.PI), [[R.r(300, 500), 8, 1], [R.r(800, 1200), 10, 0.5]], 0.12); } },
  bubbles: { n: 3, vol: 0.3, ref: 4, max: 40, verb: 0.4, gap: 0.5, prio: 0, under: true, gen(R) { const d = buf(1.5); for (let i = 0; i < 16; i++) bubble(d, R() * 1.2, R, R.r(200, 800), R.r(0.1, 0.4)); return d; } },
  cheer: { n: 1, vol: 0.6, ref: 12, max: 150, verb: 0.45, gap: 2, gen(R) {
    const d = buf(3.2);
    for (let i = 0; i < 16; i++) { const f = R.r(180, 380), l = R.r(1.2, 2.2), vw = R.pick([VOWELS.a, VOWELS.e, VOWELS.o]); mix(d, voice(l, R, (t, u) => f * (1 + 0.3 * Math.sin(u * 2.5)), (t, u) => smooth(0, 0.1, u) * (1 - smooth(0.5, 1, u)), () => vw, { breath: 0.3, scale: f > 250 ? 1.15 : 1 }), R.r(0, 0.5), 0.5); }
    grains(d, 0.1, 2.8, R, 260, { f: [900, 2500], amp: 0.25, len: [0.004, 0.01], shape: (u) => 1 - u * 0.8 });
    return d;
  } },
};

export const ALIASES = { bells: 'bell', bell_ring: 'bell', door: 'door_open', open: 'door_open', close: 'door_close', locked: 'door_locked', lightning: 'thunder', stairs: 'stair_move', hoot: 'owl', flap: 'wings', wing: 'wings', row: 'oars', oar: 'oars',
  cast: 'magic_cast', spell: 'magic_cast', magic: 'magic_cast', chime: 'magic_chime', sparkle: 'magic_chime', nox: 'whoosh', flame: 'ignite', incendio: 'ignite', pages: 'page', book: 'page', glass: 'shatter', break: 'shatter', armor: 'armour',
  footsteps: 'footstep_stone', footstep: 'footstep_stone', step: 'footstep_stone', train: 'train_whistle', whistle: 'train_whistle', meow: 'cat', wind: 'whoosh', swoosh: 'whoosh', apparate: 'whoosh', poof: 'whoosh', talk: 'chatter', footsteps_stone: 'footstep_stone',
  impact: 'knock', thud: 'land', thump: 'land', creak_door: 'door_open', unlock: 'door_locked', click: 'tick', lever: 'knock', switch: 'knock', coin: 'clink', glass_clink: 'clink', bubbles_pop: 'bubbles', drip_water: 'drip', gust: 'whoosh', ventus: 'whoosh', patronus: 'magic_chime', alohomora: 'magic_chime', reparo: 'repair', accio: 'book_fly', levioso: 'whoosh', crow: 'bird_caw', caw: 'bird_caw', bird: 'bird_chirp', birdsong: 'bird_fluting', purr: 'cat', laughter: 'chatter', whisper: 'ghost', roar: 'squid', explosion: 'thunder', rumble: 'stair_grind', steam: 'whoosh', clock: 'tick', applause: 'cheer', cheering: 'cheer', gasp: 'crowd', rowing: 'oars', paddle: 'oars', wing_flap: 'wings', wingflap: 'wings', owl_hoot: 'owl', door_creak: 'door_open', door_slam: 'door_close', page_turn: 'page', fire_crackle: 'fire', crackle: 'fire', armor_clank: 'armour', clank: 'armour' };

export function resolveName(name) {
  if (typeof name !== 'string') return null;
  const k = name.toLowerCase().trim().replace(/[\s\-:.]+/g, '_');
  if (SFX[k]) return k;
  if (ALIASES[k]) return ALIASES[k];
  if (k.startsWith('footstep') || k.startsWith('step_')) return /wood/.test(k) ? 'footstep_wood' : /grass|leaf|leaves|dirt|earth|mud/.test(k) ? 'footstep_grass' : /snow/.test(k) ? 'footstep_snow' : /water|puddle/.test(k) ? 'footstep_water' : /gravel|sand/.test(k) ? 'footstep_gravel' : /carpet|rug/.test(k) ? 'footstep_carpet' : 'footstep_stone';
  return null;
}

// ---------------------------------------------------------------- birdsong
export const BIRDS = {
  // blackbird-like fluting phrases
  fluting(R) {
    const d = buf(2.4); let t = 0.02, f = R.r(1500, 2300);
    for (let i = 0; i < R.i(4, 8) && t < 1.9; i++) {
      const l = R.r(0.08, 0.24), f1 = f, f2 = clamp(f * R.r(0.75, 1.35), 1300, 3200), vib = R.r(0, 0.03);
      mix(d, tone(l, (tt, u) => lerp(f1, f2, smooth(0, 1, u)) * (1 + vib * Math.sin(tt * 180)), (tt, u) => Math.sin(u * Math.PI) ** 0.8, [1, 0.08]), t, R.r(0.6, 1));
      t += l + R.r(0.02, 0.09); f = clamp(f2 * R.r(0.85, 1.2), 1400, 3000);
    }
    for (let i = 0; i < 4; i++) mix(d, tone(0.03, (tt, u) => 4500 + 1500 * u, (tt, u) => Math.sin(u * Math.PI)), t + i * 0.045, 0.25);
    return d;
  },
  // chaffinch-like descending trill with flourish
  trill(R) {
    const d = buf(2.2); let t = 0.02, f = R.r(4200, 5200);
    for (let g = 0; g < 3; g++) { const n = R.i(4, 7), per = R.r(0.06, 0.1); for (let i = 0; i < n; i++) { const ff = f; mix(d, tone(per * 0.7, (tt, u) => ff * (1.15 - 0.35 * u), (tt, u) => Math.sin(u * Math.PI)), t, 0.5 + g * 0.2); t += per; } f *= 0.82; }
    mix(d, tone(0.25, (tt, u) => 2200 + 2500 * Math.sin(u * 3), (tt, u) => Math.sin(u * Math.PI)), t, 0.9);
    return d;
  },
  // two-note "tea-cher" or chiffchaff
  twonote(R) {
    const d = buf(2.2), a = R.r(3600, 4600), b = a * R.r(0.78, 0.88); let t = 0.02;
    for (let i = 0; i < R.i(5, 8); i++) { const f = i % 2 ? b : a; mix(d, tone(0.11, (tt, u) => f * (1.08 - 0.12 * u), (tt, u) => Math.sin(u * Math.PI) ** 0.7, [1, 0.05]), t, 0.8); t += R.r(0.2, 0.27); }
    return d;
  },
  // robin-like wistful tinkling
  warble(R) {
    const d = buf(2); let t = 0.02;
    for (let i = 0; i < 12 && t < 1.7; i++) { const l = R.r(0.04, 0.16), f = R.r(2800, 6500), k = R.r(0.7, 1.4), fm = R.r(20, 70); mix(d, tone(l, (tt, u) => f * lerp(1, k, u) * (1 + 0.05 * Math.sin(tt * fm * 6.28)), (tt, u) => Math.sin(u * Math.PI)), t, R.r(0.3, 0.9)); t += l + R.r(0.01, 0.06); }
    return d;
  },
  // wood pigeon
  coo(R) {
    const d = buf(3); const pat = [[0, 0.35, 1], [0.5, 0.6, 1.08], [1.25, 0.3, 1], [1.65, 0.3, 1], [2.1, 0.5, 0.95]], f = R.r(420, 500);
    for (const [t, l, k] of pat) mix(d, tone(l, (tt, u) => f * k * (0.92 + 0.1 * Math.sin(u * Math.PI)), (tt, u) => Math.sin(u * Math.PI), [1, 0.25, 0.05]), t + 0.02, 1);
    return d;
  },
  cuckoo(R) {
    const d = buf(2.6), f = R.r(640, 700);
    for (let i = 0; i < 3; i++) for (const [o, k, l] of [[0, 1, 0.2], [0.3, 0.8, 0.32]]) mix(d, tone(l, (tt, u) => f * k * (1.02 - 0.04 * u), (tt, u) => Math.sin(u * Math.PI) ** 0.6, [1, 0.1]), 0.02 + i * 0.85 + o, 1);
    return d;
  },
  // distant crow / raven
  caw(R) {
    const d = buf(1.8), f = R.r(380, 520);
    for (let i = 0; i < R.i(2, 3); i++) mix(d, voice(0.32, R, (t, u) => f * (1.1 - 0.25 * u), (t, u) => smooth(0, 0.1, u) * (1 - smooth(0.5, 1, u)), () => [1100, 1700, 2600], { breath: 0.9, tilt: 0.95 }), 0.02 + i * 0.5, 1);
    return drive(norm(d, 1), 2);
  },
  chirp(R) {
    const d = buf(1); let t = 0.02;
    for (let i = 0; i < R.i(2, 5); i++) { const f = R.r(3000, 4500); mix(d, tone(0.06, (tt, u) => f * (1 + 0.5 * Math.sin(u * Math.PI)), (tt, u) => Math.sin(u * Math.PI)), t, 0.8); t += R.r(0.1, 0.18); }
    return d;
  },
};
for (const k in BIRDS) SFX['bird_' + k] = { n: 3, vol: k === 'coo' || k === 'cuckoo' ? 0.16 : k === 'caw' ? 0.14 : 0.13, ref: 15, max: 160, verb: 0.35, gap: 0.1, prio: 0, outdoor: true, gen: BIRDS[k] };

// ---------------------------------------------------------------- bank
const bank = new Map();
export function render(name, v = 0) {
  const def = SFX[name]; if (!def) return null;
  v = ((v % def.n) + def.n) % def.n;
  const key = name + '#' + v;
  let a = bank.get(key);
  if (!a) {
    a = def.gen(rng(key), v);
    // level by loudness with a peak ceiling, so recipes sit together predictably
    let pk = 0; for (let i = 0; i < a.length; i++) { if (!isFinite(a[i])) a[i] = 0; else if (Math.abs(a[i]) > pk) pk = Math.abs(a[i]); }
    // trim trailing silence
    let end = a.length; while (end > SR * 0.05 && Math.abs(a[end - 1]) < pk * 0.0008) end--;
    if (end < a.length) a = a.slice(0, Math.min(a.length, end + 200));
    // loudest 100 ms window drives normalisation
    const win = Math.floor(SR * 0.1); let best = 0, acc = 0;
    for (let i = 0; i < a.length; i++) { acc += a[i] * a[i]; if (i >= win) acc -= a[i - win] * a[i - win]; if (acc > best) best = acc; }
    const loud = Math.sqrt(best / Math.min(win, a.length)) || 1e-6;
    gain(a, Math.min(0.25 / loud, 0.97 / (pk || 1)));
    fade(a, 0.001, 0.015);
    bank.set(key, a);
  }
  return a;
}
export const isRendered = (name, v = 0) => bank.has(name + '#' + v);
