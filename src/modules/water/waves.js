// Shared displacement model. The same sum of directional wave components, impact rings and
// swells is evaluated on the CPU (buoyancy, heightAt) and in WGSL (rendered surface).
import { rng, clamp, smoothstep, lerp, saturate } from '../../engine/math.js';
import { NWAVES, NRINGS, NSWELLS } from './util.js';

const G = 9.81, TAU = Math.PI * 2;

/** Significant wave height (m) for a wind strength. Fetch-limited highland loch. */
export function hsForWind(w) {
  w = Math.max(0, w);
  return 0.006 + 0.62 * Math.pow(w, 2.1) / (1 + 0.18 * w * w);
}
export function peakLength(w) { return lerp(2.6, 19, smoothstep(0.05, 1.3, w)) + Math.max(0, w - 1.3) * 6; }

export const WARP = { a: 2.2, f1: 0.071, f2: 0.023, f3: 0.059, f4: -0.031 };

export class WaveModel {
  constructor(field) {
    this.field = field;
    const R = rng('black-lake-waves');
    this.comps = [];
    for (let i = 0; i < NWAVES; i++) {
      const u = (i + R() * 0.8) / NWAVES;
      const L = 1.3 * Math.pow(26 / 1.3, u);           // 1.3 .. 26 m
      const k = TAU / L;
      // golden-angle spread of direction offsets, wider for short waves
      const g = ((i * 0.618034) % 1) * 2 - 1;
      const spread = lerp(1.5, 0.75, u);
      this.comps.push({ L, k, w: Math.sqrt(G * k), off: g * spread + R.range(-0.1, 0.1), ph: R() * TAU, jit: R.range(0.75, 1.25), dx: 1, dz: 0, A: 0, phase: 0 });
    }
    this.anchor = 0.6; this.wind = 0.3; this.windAngle = 0.6; this.scale = 1; this.sharp = 0; this.hs = 0.05;
    this.time = 0; this.fade = 1;
    this.rings = []; this.swells = [];
    this.kx = new Float64Array(NWAVES); this.kz = new Float64Array(NWAVES); this.A = new Float64Array(NWAVES); this.P = new Float64Array(NWAVES);
    this.n = 0;
    this.setAnchor(0.6);
  }
  setAnchor(a) { this.anchor = a; for (const c of this.comps) { c.ang = a + c.off; c.dx = Math.cos(c.ang); c.dz = Math.sin(c.ang); } }

  /** Advance. targetWind = world wind strength. */
  update(dt, time, targetWind, windAngle, snap) {
    this.time = time;
    let dA = Math.atan2(Math.sin(windAngle - this.anchor), Math.cos(windAngle - this.anchor));
    if (snap) { this.wind = targetWind; this.windAngle = windAngle; this.fade = 1; if (Math.abs(dA) > 0.3) this.setAnchor(windAngle); }
    else if (dt > 0) {
      // seas build over ~10 s and settle over ~25 s
      const rate = targetWind > this.wind ? 0.12 : 0.06;
      this.wind += (targetWind - this.wind) * (1 - Math.exp(-rate * dt));
      const d = Math.atan2(Math.sin(windAngle - this.windAngle), Math.cos(windAngle - this.windAngle));
      this.windAngle += d * (1 - Math.exp(-0.1 * dt));
      if (Math.abs(dA) > 1.3 || this.reseating) {
        this.reseating = true; this.fade -= dt * 0.25;
        if (this.fade <= 0) { this.fade = 0; this.setAnchor(windAngle); this.reseating = false; }
      } else if (this.fade < 1) this.fade = Math.min(1, this.fade + dt * 0.25);
    }
    this.evaluate();
    this.rings = this.rings.filter((r) => time - r.t0 < r.life);
  }

  evaluate() {
    const w = this.wind, Lp = peakLength(w), hs = hsForWind(w) * this.scale * this.fade;
    let e = 0;
    const rel = this.windAngle - this.anchor;
    for (const c of this.comps) {
      const r = Lp / c.L; // f/fp^2 ~ Lp/L
      // JONSWAP-ish shape in k space: energy ~ k^-3 beyond the peak, sharp cutoff for longer waves
      const s = Math.exp(-1.25 * r * r) * Math.pow(r, 1.5) * (1 + 1.5 * Math.exp(-((Math.sqrt(r) - 1) ** 2) / 0.02));
      const da = c.off - rel;
      const dir = 0.12 + Math.pow(Math.max(0, Math.cos(da * 0.8)), 2);
      c.e = s * dir * c.jit; e += c.e;
    }
    // Hs = 4 sigma; variance of a sine = A^2/2
    const sigma = hs / 4, norm = e > 0 ? Math.sqrt((2 * sigma * sigma) / e) : 0;
    this.hs = hs;
    this.sharp = 0.04 + 0.16 * smoothstep(0.3, 1.2, w);
    let n = 0;
    for (const c of this.comps) {
      c.A = Math.sqrt(c.e) * norm;
      c.phase = (((c.ph - c.w * this.time) % TAU) + TAU) % TAU;
      if (c.A < hs * 0.004) continue;
      this.kx[n] = c.dx * c.k; this.kz[n] = c.dz * c.k; this.A[n] = c.A; this.P[n] = c.phase; n++;
    }
    this.n = n;
    this.env1 = (this.time * 0.21) % TAU; this.env2 = (this.time * 0.13) % TAU;
  }

  attenuation(x, z) {
    const F = this.field;
    return smoothstep(-0.3, 3.5, -F.bedAt(x, z)) * F.expoAt(x, z);
  }

  base(x, z) {
    const qx = x + WARP.a * Math.sin(WARP.f1 * z + WARP.f2 * x), qz = z + WARP.a * Math.sin(WARP.f3 * x + WARP.f4 * z);
    const q = this.sharp; let h0 = 0, h1 = 0;
    const { kx, kz, A, P, n } = this;
    for (let i = 0; i < n; i++) {
      const s = Math.sin(kx[i] * qx + kz[i] * qz + P[i]);
      const v = A[i] * (s + q * (2 * s * s - 1));
      if (i & 1) h1 += v; else h0 += v;
    }
    const e0 = 0.8 + 0.35 * Math.sin(0.043 * x + 0.021 * z - this.env1);
    const e1 = 0.8 + 0.35 * Math.sin(-0.017 * x + 0.052 * z - this.env2);
    return (h0 * e0 + h1 * e1) * 1.2;
  }

  extra(x, z) {
    let h = 0;
    for (const r of this.rings) {
      const age = this.time - r.t0; if (age < 0) continue;
      const dx = x - r.x, dz = z - r.z, d = Math.hypot(dx, dz), front = r.r0 + r.speed * age, wd = r.lam * 1.3, wob = r.lam * 0.35 + front * 0.06;
      if (Math.abs(d - front) > wd * 3 + wob) continue;
      const an = Math.atan2(dz, dx), sd = r.seed;
      const o = d - front - wob * (0.6 * Math.sin(2 * an + sd) + 0.4 * Math.sin(3 * an + sd * 2.3));
      const lobe = 0.65 + 0.35 * Math.sin(an + sd * 1.7) * 0.6 + 0.25 * Math.sin(4 * an + sd * 3.1);
      const dec = Math.exp(-age * 3 / r.life) * Math.min(1, age * 4) * Math.sqrt(r.r0 / Math.max(front, r.r0));
      h += r.amp * dec * lobe * Math.exp(-(o * o) / (wd * wd)) * Math.cos((o / r.lam) * TAU);
    }
    for (const s of this.swells) {
      if (s.amp < 1e-3) continue;
      const rx = x - s.x, rz = z - s.z;
      const a = rx * s.dx + rz * s.dz, b = -rx * s.dz + rz * s.dx;
      if (Math.abs(a) > s.len * 5 || Math.abs(b) > s.wid * 6) continue;
      const ua = a / s.len, ub = b / s.wid;
      const bulge = Math.exp(-(ua * ua + ub * ub));
      const ta = (a + s.len * 1.5) / (s.len * 0.9), tb = b / (s.wid * 1.3);
      const trough = Math.exp(-(ta * ta + tb * tb));
      const rr = Math.sqrt(ua * ua * 0.6 + ub * ub);
      const rip = Math.sin(rr * 5.0 - s.phase) * Math.exp(-rr * 0.7) * smoothstep(0.6, 1.6, rr) * (1 - smoothstep(3.5, 5, rr));
      h += s.amp * (bulge - 0.45 * trough + 0.3 * rip);
    }
    return h;
  }

  height(x, z) {
    const att = this.attenuation(x, z);
    let h = att > 0.001 ? this.base(x, z) * att : 0;
    if (this.rings.length || this.swells.length) h += this.extra(x, z) * smoothstep(-0.3, 2.0, -this.field.bedAt(x, z));
    return h;
  }

  addRing(x, z, radius, strength) {
    const r0 = clamp(radius, 0.3, 30);
    const lam = clamp(r0 * 0.9, 0.8, 14);
    const k = TAU / lam;
    const ring = { x, z, t0: this.time, r0: r0 * 0.6, speed: Math.sqrt(G / k) * 0.6, lam, amp: clamp(0.03 + r0 * 0.025, 0.02, 0.45) * clamp(strength, 0, 3), life: clamp(4 + r0 * 0.8, 4, 16), seed: (this.ringSeed = ((this.ringSeed || 0.7) + 2.399) % 60) };
    if (this.rings.length >= NRINGS) this.rings.shift();
    this.rings.push(ring);
    return ring;
  }

  write(U) {
    U.set('envp', this.env1, this.env2, 0, 0);
    for (let i = 0; i < NWAVES; i++) {
      if (i < this.n) U.setAt('waves', i, this.kx[i], this.kz[i], this.A[i], this.P[i]); else U.setAt('waves', i, 0, 0, 0, 0);
    }
    let n = 0;
    for (const r of this.rings) {
      const age = this.time - r.t0; if (age < 0 || n >= NRINGS) continue;
      const front = r.r0 + r.speed * age;
      const dec = Math.exp(-age * 3 / r.life) * Math.min(1, age * 4) * Math.sqrt(r.r0 / Math.max(front, r.r0));
      U.setAt('rings', n * 2, r.x, r.z, front, r.amp * dec);
      U.setAt('rings', n * 2 + 1, r.lam, age / r.life, r.strength ?? 1, r.seed);
      n++;
    }
    this.nRings = n;
    let m = 0;
    for (const s of this.swells) {
      if (s.amp < 1e-3 || m >= NSWELLS) continue;
      U.setAt('swells', m * 2, s.x, s.z, s.dx, s.dz);
      U.setAt('swells', m * 2 + 1, s.len, s.wid, s.amp, s.phase);
      m++;
    }
    this.nSwells = m;
  }
}

const f = (v) => v.toFixed(5);
// Requires lkU and lkField(p). Envelope phases live in lkU.envp.xy.
export const WAVES_WGSL = /* wgsl */`
fn lkAtt(fd: vec4f) -> f32 { return smoothstep(-0.3, 3.5, -fd.x) * fd.z; }

// returns (h, dh/dx, dh/dz). minL fades components shorter than the sampling footprint.
fn lkBase(p: vec2f, minL: f32) -> vec3f {
  let q = p + ${f(WARP.a)} * vec2f(sin(${f(WARP.f1)} * p.y + ${f(WARP.f2)} * p.x), sin(${f(WARP.f3)} * p.x + ${f(WARP.f4)} * p.y));
  let sh = lkU.misc.w;
  var a0 = vec3f(0.0); var a1 = vec3f(0.0);
  let n = i32(lkU.counts2.w);
  for (var i = 0; i < n; i++) {
    let w = lkU.waves[i];
    let th = dot(w.xy, q) + w.w;
    let s = sin(th); let c = cos(th);
    var A = w.z;
    if (minL > 0.0) { let L = 6.2831853 / length(w.xy); A *= smoothstep(minL, minL * 2.5, L); }
    let v = vec3f(A * (s + sh * (2.0 * s * s - 1.0)), w.xy * (A * (c + 4.0 * sh * s * c)));
    if ((i & 1) == 1) { a1 += v; } else { a0 += v; }
  }
  let e0 = 0.8 + 0.35 * sin(0.043 * p.x + 0.021 * p.y - lkU.envp.x);
  let e1 = 0.8 + 0.35 * sin(-0.017 * p.x + 0.052 * p.y - lkU.envp.y);
  return (a0 * e0 + a1 * e1) * 1.2;
}

// returns (h, dh/dx, dh/dz, disturbance energy)
fn lkExtra(p: vec2f) -> vec4f {
  var o = vec4f(0.0);
  let nr = i32(lkU.counts.x);
  for (var i = 0; i < nr; i++) {
    let r = lkU.rings[i * 2]; let r2 = lkU.rings[i * 2 + 1];
    let dv = p - r.xy; let d = length(dv) + 1e-4; let wd = r2.x * 1.3; let wob = r2.x * 0.35 + r.z * 0.06;
    if (abs(d - r.z) > wd * 3.0 + wob) { continue; }
    // the front is never a true circle: it bulges and weakens unevenly around the impact
    let an = atan2(dv.y, dv.x); let sd = r2.w;
    let x = d - r.z - wob * (0.6 * sin(2.0 * an + sd) + 0.4 * sin(3.0 * an + sd * 2.3));
    let lobe = 0.65 + 0.21 * sin(an + sd * 1.7) + 0.25 * sin(4 * an + sd * 3.1);
    let e = exp(-(x * x) / (wd * wd)); let k = 6.2831853 / r2.x;
    let A = r.w * e * lobe;
    let h = A * cos(x * k);
    let dh = -A * k * sin(x * k) - A * cos(x * k) * 2.0 * x / (wd * wd);
    o += vec4f(h, dv / d * dh, e * lobe * saturate(r.w * 8.0));
  }
  let ns = i32(lkU.counts.y);
  for (var i = 0; i < ns; i++) {
    let s = lkU.swells[i * 2]; let s2 = lkU.swells[i * 2 + 1];
    let rv = p - s.xy; let side = vec2f(-s.w, s.z);
    let a = dot(rv, s.zw); let b = dot(rv, side);
    if (abs(a) > s2.x * 5.0 || abs(b) > s2.y * 6.0) { continue; }
    let ua = a / s2.x; let ub = b / s2.y;
    let bu = exp(-(ua * ua + ub * ub));
    let ta = (a + s2.x * 1.5) / (s2.x * 0.9); let tb = b / (s2.y * 1.3);
    let tr = exp(-(ta * ta + tb * tb));
    let rr = sqrt(ua * ua * 0.6 + ub * ub) + 1e-4;
    let re = exp(-rr * 0.7) * smoothstep(0.6, 1.6, rr) * (1.0 - smoothstep(3.5, 5.0, rr));
    let rp = rr * 5.0 - s2.w;
    let h = s2.z * (bu - 0.45 * tr + 0.3 * sin(rp) * re);
    var ga = s2.z * (bu * (-2.0 * ua / s2.x) - 0.45 * tr * (-2.0 * ta / (s2.x * 0.9)));
    var gb = s2.z * (bu * (-2.0 * ub / s2.y) - 0.45 * tr * (-2.0 * tb / (s2.y * 1.3)));
    let gr = s2.z * 0.3 * 5.0 * cos(rp) * re;
    ga += gr * (ua * 0.6 / rr) / s2.x; gb += gr * (ub / rr) / s2.y;
    o += vec4f(h, s.zw * ga + side * gb, saturate((bu + tr * 0.8 + re * 0.6) * s2.z * 4.0));
  }
  return o;
}

fn lkHeight(p: vec2f, fd: vec4f, minL: f32) -> vec3f {
  var r = lkBase(p, minL) * lkAtt(fd);
  if (lkU.counts.x + lkU.counts.y > 0.5) { r += lkExtra(p).xyz * smoothstep(-0.3, 2.0, -fd.x); }
  return r;
}
`;
