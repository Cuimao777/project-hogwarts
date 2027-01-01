// Procedural tree generator: grows a branch skeleton, then meshes it at several levels of detail.
import { rng, n3, n2 } from '../gen/noise.js';
import { Geo, pack4, spack4, clamp, sat, mix, sstep } from '../util.js';
import { LEAF, FAR } from './leafTex.js';

const add = (a, b, s = 1) => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const len = (a) => Math.hypot(a[0], a[1], a[2]);
const nrm = (a) => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const perp = (a) => nrm(cross(a, Math.abs(a[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]));
const rv = (R) => nrm([R.gauss(), R.gauss(), R.gauss()]);

function sample(br, t) {
  const f = clamp(t, 0, 1) * (br.pts.length - 1), i = Math.min(br.pts.length - 2, Math.floor(f)), u = f - i;
  const a = br.pts[i], b = br.pts[i + 1];
  return { p: [mix(a[0], b[0], u), mix(a[1], b[1], u), mix(a[2], b[2], u)], d: nrm(sub(b, a)), r: mix(br.rad[i], br.rad[i + 1], u), w: mix(br.w[i], br.w[i + 1], u) };
}

/** Grow a skeleton: { branches:[{pts,rad,w,level,phase}], cards:[{p,dir,size,layer,w,phase,id,kind}] } */
export function growTree(S, seed, over = {}) {
  S = { ...S, ...over };
  const R = rng(seed);
  const H = S.H * R.range(0.88, 1.12), crown = S.crown * R.range(0.88, 1.12);
  const branches = [], cards = [];
  const lean = [R.range(-1, 1) * (S.lean ?? 0.05), R.range(-1, 1) * (S.lean ?? 0.05)];

  const grow = (p0, d0, L, r0, r1, level, o = {}) => {
    const segs = o.segs || Math.max(3, Math.min(10, Math.round(L / (o.step || 1.2))));
    const pts = [p0], rad = [r0], w = [o.w0 || 0];
    let p = p0, d = nrm(d0); const ph = R() * 50;
    const sk = o.curve ? 6 / segs : 1, sweep = o.curve ? (R() - 0.5) * 0.5 : 0, arc = o.curve ? R.range(0.1, 0.5) : 0;
    for (let i = 1; i <= segs; i++) {
      const t = i / segs, g = o.gnarl || 0;
      if (o.curve) {
        // continuous curvature: a sweep to one side, sagging out of the fork and lifting toward the light
        const jx = (R() - 0.5) * g * 0.25, jz = (R() - 0.5) * g * 0.25;
        const lift = (o.up || 0) + arc * (t - 0.45) * 0.6 - (o.droop || 0) * t * 1.5;
        d = nrm([d[0] + (n3(ph + t * 2.2, 1.3, level) * g * 1.7 + jx - d[2] * sweep * 0.4) * sk, d[1] + (lift + n3(ph, t * 2.2 + 7, 2) * g) * sk, d[2] + (n3(3.1, ph, t * 2.2) * g * 1.7 + jz + d[0] * sweep * 0.4) * sk]);
      } else
      d = nrm([d[0] + n3(ph + t * 3, 1.3, level) * g * 1.6 + (R() - 0.5) * g * 0.5, d[1] + (o.up || 0) + n3(ph, t * 3 + 7, 2) * g - (o.droop || 0) * t * 1.5, d[2] + n3(3.1, ph, t * 3) * g * 1.6 + (R() - 0.5) * g * 0.5]);
      if (o.attract) d = nrm(add(d, o.attract(p, t), 1));
      p = add(p, d, L / segs);
      pts.push(p); rad.push(o.curve ? (r1 + (r0 - r1) * Math.pow(1 - t, 1.25)) * (1 + 0.25 * Math.exp(-t * 12)) : mix(r0, r1, Math.pow(t, o.taper || 0.8))); w.push(mix(o.w0 || 0, o.w1 ?? 1, t));
    }
    const br = { pts, rad, w, level, phase: o.phase ?? R(), L, flare: o.flare || 0 };
    branches.push(br); return br;
  };
  const card = (p, dir, size, br, w, o = {}) => cards.push({ p, dir: nrm(dir), size: size * R.range(0.8, 1.2), w, phase: br.phase, id: o.id ?? R(), layer: o.layer ?? S.leaf, spray: o.spray ?? true, roll: R() * 6.283, flat: o.flat || 0, clump: o.clump });

  if (S.kind === 'conifer') {
    const trunk = grow([0, -0.6, 0], [lean[0] * 0.4, 1, lean[1] * 0.4], H + 0.6, S.r, 0.03, 0, { segs: 10, gnarl: S.ragged ? 0.05 : 0.015, w1: 0, taper: 1, flare: 0.5 });
    const whorls = Math.round((H * (1 - S.base)) / (S.shrub ? 0.3 : 0.8));
    for (let i = 0; i < whorls; i++) {
      const t = i / whorls, at = mix(S.base, 0.95, t), s = sample(trunk, at);
      const prof = S.shrub ? Math.sin(Math.PI * (0.25 + t * 0.75)) : Math.pow(1 - t, 0.85) * (0.75 + 0.25 * sstep(0, 0.15, t));
      const nb = S.shrub ? 5 : Math.round(mix(7, 4, t));
      const a0 = R() * 6.283;
      for (let k = 0; k < nb; k++) {
        if (R() > (S.sparse ?? 1) * (S.ragged ? 0.6 + 0.4 * n2(i * 0.3, k + seed) + 0.3 : 1)) continue;
        const a = a0 + (k / nb) * 6.283 + R.range(-0.3, 0.3);
        const L = Math.max(0.5, crown * prof * R.range(0.8, 1.15) * (S.ragged ? R.range(0.6, 1.3) : 1));
        const d = [Math.cos(a), mix(-0.15, 0.55, t) + (S.droop < 0 ? 0.6 : 0), Math.sin(a)];
        const br = grow(s.p, d, L, Math.max(0.02, s.r * 0.28), 0.01, 1, { segs: 3, droop: S.droop * 0.5, up: 0.1 + (S.droop > 0 ? 0.06 : 0), w0: 0.1, w1: 0.5 + t * 0.5, gnarl: 0.08 });
        const nc = Math.max(1, Math.round(L / (S.card * 0.4)));
        const id = R();
        for (let c = 0; c < nc; c++) {
          const u = nc === 1 ? 0.1 : (c / nc) * 0.75, q = sample(br, u);
          const size = Math.min(S.card * 1.3, Math.max(S.card * 0.6, L * (1 - u) * 1.15));
          card(q.p, add(q.d, [0, -S.droop * 0.3, 0]), size, br, q.w, { spray: true, flat: 1, id: sat(id + R.range(-0.1, 0.1)) });
          card(q.p, add(add(q.d, rv(R), 0.45), [0, -0.25 - S.droop * 0.5, 0]), size * 0.85, br, q.w, { spray: true, flat: 0.3, id });
        }
        if (S.hang && R() < S.hang * 0.3) { const q = sample(br, 0.6); card(q.p, [0, -1, 0], R.range(1.5, 3), br, q.w, { layer: LEAF.hanging, spray: 'hang' }); }
      }
    }
    const tip = sample(trunk, 0.9); card(tip.p, [0, 1, 0], S.card * 0.9, trunk, 0.6, { spray: true });
    card(add(tip.p, [0, -S.card * 0.2, 0]), [0.2, 1, 0.1], S.card * 0.8, trunk, 0.6, { spray: true });
    card(add(tip.p, [0, S.card * 0.1, 0]), [-0.15, 1, -0.2], S.card * 0.7, trunk, 0.6, { spray: true });
    trunk.trim = 0.88;
    if (S.ragged) for (let i = 0; i < 8; i++) { const s = sample(trunk, R.range(0.1, S.base)); const a = R() * 6.28; grow(s.p, [Math.cos(a), -0.2, Math.sin(a)], R.range(0.8, 2.5), 0.07, 0.01, 2, { segs: 2, gnarl: 0.3 }); }
  } else if (S.kind === 'pine') {
    // Scots pine: tall clear bole, irregular upswept limbs, flat-topped clumps
    const old = R();
    const trunk = grow([0, -0.6, 0], [lean[0] * 1.5, 1, lean[1] * 1.5], H * mix(0.97, 0.85, old), S.r, 0.08, 0, { segs: 10, gnarl: 0.06 + old * 0.08, w1: 0.1, taper: 0.9, flare: 0.4 });
    const start = mix(0.5, 0.62, old), nl = Math.round(mix(13, 9, old));
    for (let i = 0; i < nl; i++) {
      const t = i / (nl - 1), s = sample(trunk, mix(start, 0.98, t) + R.range(-0.02, 0.02));
      const a = i * 2.4 + R.range(-0.5, 0.5);
      const L = crown * mix(1.0, 0.45, t * t) * R.range(0.7, 1.25) * (1 + old * 0.2);
      const br = grow(s.p, [Math.cos(a), mix(0.15, 0.9, t) + R.range(-0.1, 0.2), Math.sin(a)], L, Math.max(0.05, s.r * 0.6), 0.03, 1, { segs: 5, gnarl: 0.22, up: 0.12, w0: 0.1, w1: 0.8 });
      const id = R();
      const tuft = (q, b, n, sc = 1) => { const cl = add(q.p, [0, -0.4, 0]); for (let k = 0; k < n; k++) { const off = rv(R), a = (k / n) * 6.283 + R(); const dir = [Math.cos(a) + q.d[0] * 0.5, R.range(-0.15, 0.6), Math.sin(a) + q.d[2] * 0.5]; card(add(q.p, [off[0] * 0.7 * sc, off[1] * 0.3 - 0.2, off[2] * 0.7 * sc]), dir, S.card * sc, b, q.w, { spray: true, clump: cl, id: sat(id + R.range(-0.15, 0.15)) }); } };
      tuft(sample(br, 0.9), br, 11);
      tuft(sample(br, 0.62), br, 4, 0.9);
      for (let k = 0; k < 4; k++) {
        const q = sample(br, R.range(0.35, 0.8)), sd = perp(q.d);
        const c = grow(q.p, add(add(q.d, sd, (k % 2 ? 1 : -1) * 0.9), [0, 0.4, 0]), L * R.range(0.35, 0.55), q.r * 0.6, 0.02, 2, { segs: 3, gnarl: 0.25, up: 0.15, w0: q.w, w1: 1, phase: br.phase });
        tuft(sample(c, 0.9), c, 7, 0.9);
      }
    }
    for (let i = 0; i < 5; i++) { const s = sample(trunk, R.range(0.25, start)); const a = R() * 6.28; grow(s.p, [Math.cos(a), R.range(-0.3, 0.2), Math.sin(a)], R.range(0.5, 1.8), 0.06, 0.015, 2, { segs: 2, gnarl: 0.3 }); }
  } else {
    // broadleaf
    const nst = S.stems || (S.multi && R() < S.multi ? R.int(2, 3) : 1);
    const levels = S.levels;
    const crownC = [lean[0] * H, H * (S.dome ? S.dome[0] : S.leader ? 0.62 : S.shrub ? 0.5 : 0.5 + S.trunk * 0.4), lean[1] * H];
    const crownR = [crown, H * (S.dome ? S.dome[1] : S.leader ? 0.36 : S.shrub ? 0.5 : 0.5 - S.trunk * 0.4), crown];
    const asym = R() * 6.283, asymK = R.range(0.05, 0.2);
    const skirt = S.skirt ?? Math.min(H * 0.3, Math.max(1.8, H * S.trunk * 0.9));
    const env = (p) => { const q = [(p[0] - crownC[0]) / crownR[0], (p[1] - crownC[1]) / crownR[1], (p[2] - crownC[2]) / crownR[2]]; return len(q); };

    const sites = [];
    const foliage = (br, id, from, clump) => {
      if (S.dead) { if (R() < 0.5) { const q = sample(br, 1); card(q.p, q.d, S.card * 0.8, br, q.w, { layer: LEAF.twig, spray: true }); } return; }
      if (S.hero && sample(br, 1).p[1] < skirt && sample(br, from).p[1] < skirt) return;
      sites.push({ br, id, from, clump, len: br.L * (1 - from) + 0.3 });
      if (S.hang && R() < S.hang) { const q = sample(br, R.range(0.3, 0.8)); card(q.p, [0, -1, 0], R.range(1.5, 3.5), br, q.w, { layer: LEAF.hanging, spray: 'hang' }); }
    };
    const fill = () => {
      if (!sites.length) return;
      const area = 4 * Math.PI * ((crownR[0] * crownR[1] + crownR[1] * crownR[2] + crownR[0] * crownR[2]) / 3);
      const total = Math.min(S.maxCards || 800, (area / (S.card * S.card)) * 5.5 * S.density);
      const tl = sites.reduce((a, s) => a + s.len, 0);
      let acc = 0;
      for (const s of sites) { acc += (total * s.len) / tl; const n = Math.floor(acc); acc -= n; place(s.br, s.id, s.from, n, s.clump); }
    };
    const place = (br, id, from, n, clump) => {
      for (let i = 0; i < n; i++) {
        const q = sample(br, mix(from, 1, Math.pow((i + R()) / n, 0.45)));
        if (!S.shrub && q.p[1] < skirt * (S.hero ? 1 : 0.8) + R() * 1.5) continue;
        const out = nrm(sub(q.p, crownC));
        const dir = nrm(add(add(q.d, out, 0.7), rv(R), 0.85));
        dir[1] += 0.1 - (S.droop || 0) * 2.2;
        if (S.hero && q.p[1] < skirt + S.card) dir[1] = Math.max(dir[1], 0.15);
        if (S.hero && env(q.p) > 1.2) continue;
        const d2 = nrm(dir);
        card(add(add(q.p, rv(R), S.card * 0.3), d2, -S.card * 0.3), d2, S.card, br, Math.max(q.w, 0.5), { clump, id: sat(id * 0.7 + R() * 0.3) });
      }
    };
    const limb = (p, d, L, r, level, w0, phase, id, clump) => {
      const br = grow(p, d, L, r, Math.max(0.008, r * (level >= levels ? 0.08 : S.dead ? 0.3 : 0.12)), level, {
        curve: true,
        segs: level === 1 ? (S.hero ? 14 : S.shrub || S.leader ? 7 : 9) : level === 2 ? (S.hero ? 7 : S.shrub || levels === 2 ? 4 : 5) : 3, gnarl: S.gnarl * (level === 1 ? 0.7 : 1) * (S.hero && level <= 2 ? 0.65 : 1), up: S.up * (level === 1 ? (S.leader || S.shrub ? 0.8 : 0.35) : 0.4) * (S.hero ? 0.6 : 1), droop: (S.droop || 0) * (level > 1 ? 0.8 : 0.3),
        w0, w1: Math.min(1, w0 + 0.45), phase, taper: 0.9,
        attract: (q) => { const e = env(q), e0 = S.hero ? 0.95 : 1.1; return e > e0 ? add([0, 0, 0], nrm(sub(crownC, q)), Math.min(S.hero ? 0.2 : 0.1, (e - e0) * 0.8)) : [0, 0, 0]; },
      });
      if (level === (levels >= 3 ? 2 : 1) || (S.hero && level === 3)) clump = add(sample(br, 0.6).p, [0, -S.card * 0.3, 0]);
      if (level < levels) {
        const nc = level === 1 ? Math.round(clamp(L / (levels === 2 ? 0.7 : 1.2), 4, S.hero ? 10 : 8)) : level === 2 ? (S.hero ? 4 : 3) : 3;
        for (let i = 0; i < nc; i++) {
          const t = mix(level === 1 ? 0.3 : 0.35, 0.95, (i + R() * 0.7) / nc), q = sample(br, t);
          const sd = perp(q.d), bn = cross(q.d, sd), a = i * 2.4 + R();
          const off = add(add([0, 0, 0], sd, Math.cos(a)), bn, Math.sin(a));
          const outward = nrm([(q.p[0] - crownC[0]) / crownR[0], ((q.p[1] - crownC[1]) / crownR[1]) * 0.6, (q.p[2] - crownC[2]) / crownR[2]]);
          let cd = nrm(add(add(add(q.d, off, 0.9), [0, 0.15, 0]), outward, 0.45));
          if (cd[1] < -0.3) cd = nrm([cd[0], -0.2, cd[2]]);
          let cl = Math.max(S.card * 0.5, L * mix(0.62, 0.35, t) * R.range(0.8, 1.2));
          // shorten shoots that would run out of the crown
          if (!S.dead) { const lim = S.hero ? 1.12 : 1.2; for (let it = 0; it < 4 && cl > S.card * 0.5 && env(add(q.p, cd, cl)) > lim; it++) cl *= 0.8; }
          if (S.dead && R() < 0.3) continue;
          if (S.hero && level >= 2 && env(add(q.p, cd, cl)) > 1.25) continue;
          limb(q.p, cd, cl, q.r * 0.62, level + 1, q.w, phase, sat(id + R.range(-0.2, 0.2)), clump);
        }
        if (level > 1 || levels === 2) foliage(br, id, level === 1 ? 0.5 : 0.4, clump);
        else if (!S.leader && !S.shrub) foliage(br, id, 0.75, add(sample(br, 0.8).p, [0, -S.card * 0.3, 0]));
      } else foliage(br, id, 0.2, clump);
      return br;
    };

    for (let s = 0; s < nst; s++) {
      const sa = (s / nst) * 6.283 + R(), spread = nst > 1 ? (S.shrub ? 0.45 : 0.18) : 0;
      const base = [Math.cos(sa) * spread * S.r * 3, -0.5 - S.r * 0.5, Math.sin(sa) * spread * S.r * 3];
      const r0 = (S.r * (nst > 1 && !S.shrub ? 0.7 : 1)) * R.range(0.9, 1.1);
      const d0 = [lean[0] + Math.cos(sa) * spread, 1, lean[1] + Math.sin(sa) * spread];
      if (S.shrub) { limb(base, nrm([d0[0] * 1.6, 1, d0[2] * 1.6]), H * R.range(0.7, 1.0), r0, 1, 0.1, R(), R()); continue; }
      const tl = S.leader ? H * 0.95 : H * S.trunk * R.range(0.85, 1.2) + H * 0.12;
      const trunk = grow(base, d0, tl + 0.5, r0, S.leader ? 0.03 : r0 * (S.dome ? 0.8 : 0.62), 0, { segs: S.leader ? 10 : S.hero ? 14 : 7, gnarl: S.gnarl * (S.leader ? 0.25 : S.hero ? 0.2 : 0.4), w1: S.leader ? 0.3 : 0.05, taper: 1, flare: S.roots ? 1.0 : 0.6, up: 0.05 });
      if (S.dome) { // ancient bole: a waist above the roots, swelling again into the fork
        const m = trunk.rad.length - 1;
        for (let i = 0; i <= m; i++) { const t = i / m; trunk.rad[i] = r0 * (0.95 - 0.12 * Math.sin(Math.PI * Math.min(1, t * 1.3)) + 0.1 * sstep(0.6, 0.85, t) - 0.45 * sstep(0.85, 1, t)); }
      }
      const nl = Math.max(3, Math.round((S.limbs / (nst > 1 ? 1.6 : 1)) * R.range(0.85, 1.15)));
      const a0 = R() * 6.283;
      for (let i = 0; i < nl; i++) {
        const t = i / nl, a = a0 + i * 2.4 + R.range(-0.4, 0.4);
        let at, L, ang, target = null;
        if (S.leader) {
          at = mix(S.start, 0.93, t);
          const prof = S.shape === 'cone' ? 1 - t * 0.8 : Math.sin(Math.PI * (0.2 + t * 0.75));
          L = (crown * 1.15 * prof + 0.6) * R.range(0.85, 1.15); ang = S.angle * mix(1.1, 0.7, t);
        } else {
          // aim each limb at a point on the crown dome
          at = mix(0.62, 1.0, Math.pow(t, 0.8));
          const el = mix((S.hero ? 0.0 : -0.15) + (1 - S.angle) * 0.8, 1.35, Math.pow((i + R() * 0.6) / nl, S.dome ? 1.25 : 0.9));
          const k = (1 + asymK * Math.cos(a - asym)) * (S.dome ? R.range(0.82, 0.95) : R.range(0.72, 0.9)) * (nst > 1 ? 0.85 : 1);
          target = [crownC[0] + Math.cos(a) * Math.cos(el) * crownR[0] * k, crownC[1] + Math.sin(el) * crownR[1] * k, crownC[2] + Math.sin(a) * Math.cos(el) * crownR[2] * k];
        }
        const q = sample(trunk, at);
        let d;
        if (target) { const v = sub(target, q.p); L = len(v) * 1.05; d = nrm(v); d = nrm([d[0], Math.max(d[1], 0.05) + 0.05, d[2]]); }
        else d = [Math.cos(a) * Math.sin(ang), Math.cos(ang), Math.sin(a) * Math.sin(ang)];
        if (nst > 1) d = nrm(add(d, [Math.cos(sa) * 0.5, 0, Math.sin(sa) * 0.5]));
        if (S.dead && R() < 0.25) L *= 0.4;
        limb(q.p, d, L, Math.min(q.r * (S.leader ? 0.55 : 0.75), r0 * (S.dome ? 0.5 : 0.7)) * (S.leader ? 1 : mix(1, 0.8, t)), 1, 0.1 + q.w, R(), R());
      }
      if (S.leader) foliage(trunk, R(), 0.8, sample(trunk, 0.85).p);
    }
    fill();
    if (S.hero) { // stragglers outside the mass read as floating scraps
      const all = cards.filter((c) => c.layer === S.leaf), rr = (S.card * 1.1) ** 2;
      const keep = cards.filter((c) => {
        if (c.layer !== S.leaf || env(c.p) < 0.8) return true;
        let n = 0;
        for (const d of all) { const x = c.p[0] - d.p[0], y = c.p[1] - d.p[1], z = c.p[2] - d.p[2]; if (x * x + y * y + z * z < rr && ++n > 9) return true; }
        return false;
      });
      cards.length = 0; for (const c of keep) cards.push(c);
      }
    if (!S.dead && !S.shrub && cards.length) { // cut back limbs left bare by the pruning
      const G = S.card * 0.75, grid = new Map(), key = (i, j, k) => (i + 128) * 65536 + (j + 128) * 256 + k + 128;
      for (const c of cards) if (c.layer === S.leaf) {
        const p = add(c.p, c.dir, c.size * 0.5), q = key(Math.floor(p[0] / G), Math.floor(p[1] / G), Math.floor(p[2] / G));
        let l = grid.get(q); if (!l) grid.set(q, (l = [])); l.push(p);
      }
      const need = S.hero ? 5 : 3;
      const leafy = (p) => {
        let n = 0; const i = Math.floor(p[0] / G), j = Math.floor(p[1] / G), k = Math.floor(p[2] / G);
        for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) {
          const l = grid.get(key(i + a, j + b, k + c)); if (!l) continue;
          for (const o of l) { const x = o[0] - p[0], y = o[1] - p[1], z = o[2] - p[2]; if (x * x + y * y + z * z < G * G && ++n >= need) return true; }
        }
        return false;
      };
      const kept = [];
      for (const b of branches) {
        if (b.level === 0) { if (S.leader) b.trim = 0.9; kept.push(b); continue; }
        let last = b.pts.length - 1;
        while (last > 0 && !leafy(b.pts[last])) last--;
        if (last === b.pts.length - 1) { b.trim = b.level >= 2 ? 0.8 : 0.9; kept.push(b); continue; }
        if (last === 0 && b.level > 1) continue;
        if (b.level === 1 && last < 2 && !S.hero) { kept.push(b); continue; }
        const m = Math.min(b.pts.length, Math.max(3, last + 1));
        b.pts.length = b.rad.length = b.w.length = m;
        for (let i = 1; i < m; i++) b.rad[i] *= mix(1, 0.2, Math.pow(i / (m - 1), 1.5));
        kept.push(b);
      }
      branches.length = 0; for (const b of kept) branches.push(b);
    }
  }
  // buttress roots
  if (S.roots) for (let i = 0; i < S.roots; i++) {
    let a = (i / S.roots) * 6.283 + R() * 0.5;
    const L = S.r * R.range(1.8, 3.4), y0 = S.r * R.range(0.9, 1.5), rr = S.r * R.range(0.32, 0.45), segs = 8;
    const pts = [], rad = [], w = [];
    const bend = R.range(-0.08, 0.08);
    for (let k = 0; k <= segs; k++) {
      const t = k / segs, d = S.r * 0.4 + L * Math.pow(t, 1.2);
      const y = y0 * Math.pow(1 - t, 2.6) - rr * 0.3 * t - (t > 0.8 ? (t - 0.8) * S.r * 1.5 : 0) + Math.sin(t * 9 + i) * rr * 0.12 * t;
      a += bend;
      pts.push([Math.cos(a) * d, y, Math.sin(a) * d]); rad.push(mix(rr, rr * 0.15, Math.pow(t, 0.8))); w.push(0);
    }
    branches.push({ pts, rad, w, level: 0, phase: 0, L, flare: 0, root: true });
  }

  // bounds of foliage
  let lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
  const acc = (p, e = 0) => { for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], p[k] - e); hi[k] = Math.max(hi[k], p[k] + e); } };
  for (const b of branches) for (const p of b.pts) acc(p);
  const flo = [1e9, 1e9, 1e9], fhi = [-1e9, -1e9, -1e9];
  for (const c of cards) { acc(c.p, c.size * 0.5); if (c.layer === S.leaf) for (let k = 0; k < 3; k++) { flo[k] = Math.min(flo[k], c.p[k]); fhi[k] = Math.max(fhi[k], c.p[k]); } }
  if (flo[0] > fhi[0]) { flo.splice(0, 3, ...lo); fhi.splice(0, 3, ...hi); }
  const center = [0, 1, 2].map((k) => (flo[k] + fhi[k]) / 2), ext = [0, 1, 2].map((k) => Math.max(0.5, (fhi[k] - flo[k]) / 2));
  // density of foliage around each card, for interior occlusion
  const dens = new Float32Array(cards.length);
  if (cards.length) {
    const G = Math.max(0.5, S.card * 0.9), grid = new Map(), key = (i, j, k) => ((i + 256) * 512 + j + 256) * 512 + k + 256;
    const cell = cards.map((c) => [Math.floor((c.p[0] + c.dir[0] * c.size * 0.5) / G), Math.floor((c.p[1] + c.dir[1] * c.size * 0.5) / G), Math.floor((c.p[2] + c.dir[2] * c.size * 0.5) / G)]);
    for (const c of cell) { const q = key(...c); grid.set(q, (grid.get(q) || 0) + 1); }
    const at = (i, j, k) => grid.get(key(i, j, k)) || 0;
    let mean = 0;
    cell.forEach(([i, j, k], n) => {
      let s = at(i, j, k) * 0.5;
      for (let a = 1; a <= 3; a++) s += at(i, j + a, k) * (1.2 - a * 0.25) + (at(i + a, j, k) + at(i - a, j, k) + at(i, j, k + a) + at(i, j, k - a)) * (0.45 - a * 0.1);
      dens[n] = s; mean += s;
    });
    mean = mean / cards.length || 1;
    cards.forEach((c, n) => { c.occ = sat(dens[n] / (mean * 2)); });
  }
  return { S, H, branches, cards, lo, hi, center, ext, radius: S.r };
}

// ---------------------------------------------------------------------------------------------
// Vertex encoding (see treeShader.js):
//  extra = (ao, trunkWeight, branchWeight, branchPhase)
//  color = (clusterId, flutter, heightFrac, 1) for bark; (clusterId, flutter, faceNormal octahedral xy) for cards
//  user  = (layer, cardSize)   layer < 0 => bark (-1 - barkType); negative fraction of cardSize marks LOD 0 cards
//  tangent = offset from the vertex to the card centre, divided by card size
// ---------------------------------------------------------------------------------------------

function tube(g, br, S, T, { sides, stride, minR, trim = 1 }) {
  if (trim < 1) {
    // stop short of the tip so wood stays inside the foliage
    const m = br.pts.length - 1, f = trim * m, i = Math.max(1, Math.floor(f)), e = sample(br, trim);
    br = { ...br, pts: [...br.pts.slice(0, i + (f - i > 0.2 ? 1 : 0)), e.p], rad: [...br.rad.slice(0, i + (f - i > 0.2 ? 1 : 0)), e.r * 0.4], w: [...br.w.slice(0, i + (f - i > 0.2 ? 1 : 0)), e.w] };
  }
  const n = br.pts.length;
  const idx = []; for (let i = 0; i < n; i += stride) idx.push(i); if (idx[idx.length - 1] !== n - 1) idx.push(n - 1);
  let T0 = nrm(sub(br.pts[1], br.pts[0])), N = perp(T0), v = 0;
  const tile = S.hero ? 2.4 : S.r > 0.8 ? 2.0 : 1.5;
  const base = g.n, circ = Math.max(1, Math.round((br.rad[0] * 6.283) / tile));
  g.u0 = -1 - S.bark; g.u1 = 0; g.tan = 0;
  for (let ii = 0; ii < idx.length; ii++) {
    const i = idx[ii], p = br.pts[i];
    if (ii) v += len(sub(p, br.pts[idx[ii - 1]]));
    const d = nrm(sub(br.pts[Math.min(n - 1, i + 1)], br.pts[Math.max(0, i - 1)]));
    N = nrm(add(N, d, -dot(N, d))); const B = cross(d, N);
    const r = Math.max(br.rad[i], minR);
    const hf = sat(p[1] / T.H);
    const inside = len([(p[0] - T.center[0]) / T.ext[0], (p[1] - T.center[1]) / T.ext[1], (p[2] - T.center[2]) / T.ext[2]]);
    const ao = S.dead ? 0.9 : mix(0.7, 1.0, sstep(0.5, 1.3, inside)) * mix(0.7, 1, sstep(0, 1.5, p[1]));
    g.ext = pack4(ao, hf, br.level ? br.w[i] : 0, br.phase);
    g.col = pack4(0.5, 0, hf, 1);
    for (let s = 0; s <= sides; s++) {
      const a = (s / sides) * 6.2832 + (S.twist ? p[1] * 0.25 : 0), c = Math.cos(a), sn = Math.sin(a);
      let rr = r;
      if (br.flare && sides >= 6) {
        const fl = Math.exp(-Math.max(0, p[1]) / (S.r * (S.dome ? 0.8 : 1.6))) * br.flare * (S.dome ? 0.7 : 1);
        rr *= 1 + fl * (0.5 + 0.5 * Math.sin(a * 5 + 1)) * 0.9 + fl * 0.3;
        if (S.twist) rr *= 1 + 0.13 * Math.sin(a * 3 + p[1] * 0.7) + 0.08 * n3(c * 2 + p[1] * 0.8, sn * 2, 0);
      }
      const nx = N[0] * c + B[0] * sn, ny = N[1] * c + B[1] * sn, nz = N[2] * c + B[2] * sn;
      g.v(p[0] + nx * rr, p[1] + ny * rr, p[2] + nz * rr, nx, ny, nz, (s / sides) * circ, v / tile);
    }
  }
  const W = sides + 1;
  for (let i = 0; i < idx.length - 1; i++) for (let s = 0; s < sides; s++) { const a = base + i * W + s; g.quad(a, a + 1, a + W + 1, a + W); }
}

const oct = (n) => {
  const l = Math.abs(n[0]) + Math.abs(n[1]) + Math.abs(n[2]) || 1; let x = n[0] / l, y = n[2] / l;
  if (n[1] < 0) { const ox = (1 - Math.abs(y)) * (x >= 0 ? 1 : -1), oy = (1 - Math.abs(x)) * (y >= 0 ? 1 : -1); x = ox; y = oy; }
  return [x * 0.5 + 0.5, y * 0.5 + 0.5];
};
const farLayer = (l) => { for (const k in FAR) if (LEAF[k] === l) return LEAF[FAR[k]]; return l; };

function emitCard(g, c, T, scale, lod, fold) {
  const S = T.S, size = c.size * scale;
  const hang = c.spray === 'hang';
  const layer = lod > 0 && !hang ? farLayer(c.layer) : c.layer;
  const centred = layer !== c.layer;
  const rel = [(c.p[0] - T.center[0]) / T.ext[0], (c.p[1] - T.center[1]) / T.ext[1], (c.p[2] - T.center[2]) / T.ext[2]];
  const depth = len(rel);
  const outN = nrm([rel[0], rel[1] * 0.8 + 0.25, rel[2]]);
  const conifer = S.kind === 'conifer' && !S.shrub;
  let ao = mix(0.5, 1.0, sstep(0.3, 1.0, depth)) * mix(0.82, 1.0, sat(rel[1] * 0.5 + 0.6));
  if (c.occ !== undefined) ao = mix(ao, mix(1.05, 0.5, c.occ), 0.6);
  if (conifer) { const rr = Math.hypot(c.p[0], c.p[2]) / Math.max(0.5, S.crown * (1.05 - sat(c.p[1] / T.H)) + 0.4); ao = mix(0.65, 1, sat(rr + 0.3)); }
  const hf = sat(c.p[1] / T.H);
  g.u0 = layer; g.u1 = lod === 0 && !S.hero ? -size : size;

  let X, Y, O; // X across, Y along (toward top of texture), O = bottom centre
  if (hang) {
    Y = [0, 1, 0]; X = [Math.cos(c.roll), 0, Math.sin(c.roll)]; O = add(c.p, [0, -size, 0]);
  } else if (c.flat) {
    Y = c.dir;
    let side = cross(Y, [0, 1, 0]); side = len(side) < 0.1 ? perp(Y) : nrm(side);
    const bn = cross(Y, side), roll = (c.roll / 6.283 - 0.5) * (c.flat > 0.5 ? 1.1 : 3.2);
    X = nrm(add(add([0, 0, 0], side, Math.cos(roll)), bn, Math.sin(roll)));
    O = add(c.p, Y, -size * (centred ? 0.1 : 0.05));
  } else {
    Y = c.dir;
    // card plane roughly tangent to the crown, rolled widely so every view sees faces
    let side = cross(Y, outN); side = len(side) < 0.15 ? perp(Y) : nrm(side);
    const bn = cross(Y, side), roll = (c.roll / 6.283 - 0.5) * 3.1;
    X = nrm(add(add([0, 0, 0], side, Math.cos(roll)), bn, Math.sin(roll)));
    O = add(c.p, Y, -size * 0.08);
  }
  if (centred) {
    // coarse clusters sit on the centre of the spray they replace
    const mid = add(c.p, c.dir, c.size * 0.45);
    O = add(mid, Y, -size * 0.5);
  }
  const wdt = hang ? size * 0.6 : size;
  const fnN = nrm(cross(X, Y));
  const [ox, oy] = oct(fnN);
  const ctr = add(O, Y, size * 0.5);
  const flip = (c.roll * 13.7) % 1 > 0.5;
  const clump = c.clump;
  const vert = (u, v, bulge) => {
    let p = add(add(O, X, (u - 0.5) * wdt), Y, v * size);
    if (bulge) p = add(p, fnN, bulge * size);
    if (c.flat && !centred) p = add(p, [0, 1, 0], -v * v * size * (S.droop || 0) * 0.35);
    let N;
    if (conifer) N = nrm([p[0], 0.35 * S.crown + 0.4, p[2]]);
    else {
      N = nrm([(p[0] - T.center[0]) / T.ext[0], (p[1] - T.center[1]) / T.ext[1] + 0.3, (p[2] - T.center[2]) / T.ext[2]]);
      // each bough is its own rounded mass inside the crown, and each spray bulges a little
      if (clump) N = nrm(add(N, nrm(add(sub(p, clump), [0, 0.3, 0])), 1.0));
      else N = nrm(add(N, outN, 0.4));
      N = nrm(add(N, sub(p, ctr), 0.7 / size));
    }
    const tipw = hang ? 1 - v : v;
    const a2 = ao * (0.8 + 0.25 * tipw) * (clump ? mix(0.82, 1.08, sat((p[1] - clump[1]) / (size * 1.5) + 0.5)) : 1);
    g.ext = pack4(sat(a2), hf, sat(c.w * (0.7 + 0.3 * tipw) + 0.1), c.phase);
    g.col = pack4(c.id, 0.2 + 0.8 * tipw, ox, oy);
    g.tan = spack4((ctr[0] - p[0]) / size, (ctr[1] - p[1]) / size, (ctr[2] - p[2]) / size, 1);
    return g.v(p[0], p[1], p[2], N[0], N[1], N[2], flip ? 1 - u : u, 1 - v);
  };
  if (fold && !hang) {
    // shallow pyramid: breaks up the flat card silhouette
    const a = vert(0, 0, 0), b = vert(1, 0, 0), d = vert(1, 1, 0), e = vert(0, 1, 0), m = vert(0.5, 0.5, dot(fnN, outN) > 0 ? 0.18 : -0.18);
    g.tri(a, b, m); g.tri(b, d, m); g.tri(d, e, m); g.tri(e, a, m);
  } else {
    const a = vert(0, 0, 0), b = vert(1, 0, 0), d = vert(1, 1, 0), e = vert(0, 1, 0);
    g.quad(a, b, d, e);
  }
}

/** Mesh a skeleton at lod 0..2. */
export function meshTree(T, lod, mats) {
  const S = T.S, g = new Geo(4096, 12000), R = rng(99 + lod);
  const big = S.r > 0.8 ? 1.4 : 1;
  const cfg = [
    { sides: [Math.round(10 * big), 6, 4, 3], stride: [1, 1, 1, 1], maxL: 3, minR: 0.01 },
    { sides: [6, 4, 3, 0], stride: [2, 2, 2, 3], maxL: S.dead || S.levels === 2 ? 2 : 1, minR: 0.03 },
    { sides: [4, 3, 0, 0], stride: [3, 3, 3, 3], maxL: S.dead ? 1 : S.leader || S.kind !== 'broad' ? 0 : 1, minR: 0.06 },
  ][lod];
  if (S.hero && lod === 0) { cfg.sides = [18, 9, 6, 4]; }
  if (S.dome && lod === 0) { cfg.sides = [20, 9, 6, 4]; cfg.minR = 0.03; }
  if (S.hero && lod === 1) { cfg.maxL = 2; }
  g.mat = mats.bark;
  for (const br of T.branches) {
    const l = Math.min(3, br.level);
    if (l > cfg.maxL || !cfg.sides[l]) continue;
    if (br.root && lod > 1) continue;
    if (S.dome && l === 3 && br.rad[0] < 0.07) continue;
    if (lod > 0 && l > 0 && br.rad[0] < (lod === 1 ? 0.035 : 0.12) * (S.shrub ? 0.3 : 1)) continue;
    if (S.kind === 'conifer' && l === 1 && (lod > 0 || R() < 0.6)) continue;
    let trim = br.trim || 1;
    if (lod > 0 && S.kind === 'broad' && !S.dead && l > 0) trim = Math.min(trim, lod === 1 ? 0.8 : 0.65);
    tube(g, br, S, T, { sides: br.root ? Math.max(4, cfg.sides[1]) : cfg.sides[l], stride: cfg.stride[l], minR: cfg.minR, trim });
  }
  g.mat = mats.leaf;
  // thin cards uniformly and enlarge the survivors to hold coverage
  const n = T.cards.length;
  const t0 = Math.min(n, S.maxCards || 800);
  const target = [t0, Math.min(t0 * 0.4, S.hero ? 1200 : 240), Math.min(t0 * 0.15, S.hero ? 360 : 80)][lod];
  const keep = Math.min(1, target / Math.max(1, n));
  const scale = lod === 0 ? Math.min(1.3, Math.pow(Math.max(1, n / t0), 0.4)) : Math.min(3.2, Math.pow(Math.max(1, n) / target, 0.45));
  let acc = R(), i = 0;
  for (const c of T.cards) {
    if (c.spray === 'hang' && lod > 0) continue;
    acc += keep; if (acc < 1) continue; acc -= 1;
    emitCard(g, c, T, c.spray === 'hang' ? 1 : scale, lod, lod === 0 && (i++ % 4 === 0));
  }
  return g;
}
