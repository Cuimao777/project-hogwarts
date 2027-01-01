// Slytherin common room: geometry helpers, masonry, serpents and sculpted skulls.
import BAKED from './sly_baked.js';
import { Kit, v3, v2, basis, spline, qbez, lerp, clamp, saturate, smoothstep, PI, TAU, rng, noise2 } from '../kit.js';

export const M = {
  stone: 'sly_stone', block: 'sly_block', mortar: 'sly_mortar', vault: 'sly_vault', trim: 'sly_trim', trimL: 'sly_trimL', carve: 'sly_carve',
  floor: 'sly_floor', marble: 'sly_marble', marbleK: 'sly_marbleK', wood: 'sly_wood', woodC: 'sly_woodC', leather: 'sly_leather', leatherK: 'sly_leatherK',
  silver: 'sly_silver', silverD: 'sly_silverD', iron: 'sly_iron', velvet: 'sly_velvet', damask: 'sly_damask', bone: 'sly_bone', lamp: 'sly_lamp',
  gem: 'sly_gem', damp: 'sly_damp', dampB: 'sly_dampB', scale: 'sly_scale', brew: 'sly_brew', silk: 'sly_silk',
  hearth: 'sly_hearth', hearthD: 'sly_hearthD', hearthC: 'sly_hearthC', soot: 'sly_soot', ashlar: 'sly_ashlar',
};

export function defineMats(W) {
  const D = (n, ...a) => { if (!W.mats.ids.has(n)) W.mats.define(n, ...a); };
  D(M.stone, 'rubble', 4.6, '#66645c', '#484a45', 0.8, { mac: 0.3, x: 0.2, bump: 1.3 });
  D(M.block, 'rock', 5.0, '#6e6c65', '#4a4c48', 0.8, { mac: 0.32, x: 0.15, bump: 0.7, val: 0.8, wear: 0.6, grime: 0.6 });
  D(M.ashlar, 'rubble', 4.0, '#62615b', '#4a4b47', 0.8, { mac: 0.25, x: 0.15, bump: 1.0, val: 0.8 });
  D(M.hearth, 'trim', 1.6, '#5c6064', '#4a4e53', 0.62, { mac: 0.14, wear: 0.9, grime: 1.1 });
  D(M.hearthD, 'trim', 1.8, '#4e4f4b', '#3f403d', 0.65, { mac: 0.14, wear: 0.9, grime: 0.9 });
  D(M.hearthC, 'carved', 0.7, '#565a5e', '#464a4e', 0.62, { mac: 0.1, grime: 1.0 });
  D(M.soot, 'brick', 1.6, '#1c1815', '#110f0d', 0.95, { spec: 0.1 });
  D(M.mortar, 'trim', 2.0, '#3a3b38', '#2c2e2b', 0.95, { mac: 0.2 });
  D(M.vault, 'rubble', 3.8, '#66655e', '#4b4d48', 0.84, { mac: 0.3, x: 0.1, bump: 1.2 });
  D(M.trim, 'trim', 2.0, '#6a6961', '#56574f', 0.7, { mac: 0.2, wear: 0.9, grime: 0.7 });
  D(M.trimL, 'trim', 1.6, '#85837a', '#6e6d64', 0.62, { mac: 0.16, wear: 1.0, grime: 0.9 });
  D(M.carve, 'carved', 0.8, '#7a796f', '#62625a', 0.65, { mac: 0.12, grime: 0.8 });
  D(M.floor, 'flag', 7.0, '#52514c', '#3c3d3a', 0.5, { mac: 0.35, rv: 1.2, x: 0.1, bump: 0.9 });
  D(M.marble, 'marble', 2.2, '#102c20', '#5f7a6a', 0.24, { mac: 0.08 });
  D(M.marbleK, 'marble', 2.4, '#262827', '#5c5e58', 0.26, { mac: 0.08 });
  D(M.wood, 'wood', 1.4, '#45301f', '#2a1d14', 0.42, { mac: 0.1, wear: 1.0 });
  D(M.woodC, 'carved', 0.5, '#483224', '#30221a', 0.45, { wear: 1.0 });
  D(M.leather, 'leather', 0.8, '#12402a', '#0a2619', 0.42, { wear: 0.8, bump: 1.0 });
  D(M.leatherK, 'leather', 0.8, '#2a2c29', '#1a1b1a', 0.4, { wear: 1.3, bump: 1.1 });
  D(M.silver, 'metal', 0.5, [0.86, 0.88, 0.88], [0.3, 0.32, 0.31], 0.26, { mode: 'metal', x: 0.45 });
  D(M.silverD, 'hammered', 0.5, [0.55, 0.57, 0.57], [0.2, 0.22, 0.21], 0.36, { mode: 'metal', x: 0.6, bump: 0.5 });
  D(M.iron, 'hammered', 0.6, [0.2, 0.21, 0.21], [0.09, 0.1, 0.09], 0.48, { mode: 'metal', x: 0.5, metal: 0.85 });
  D(M.velvet, 'velvet', 0.8, '#0e442c', '#082a1b', 0.85, { mode: 'cloth', sheen: 1.0, spec: 0.2, bump: 0.5 });
  D(M.damask, 'damask', 0.9, '#0c3622', '#6f7a74', 0.72, { mode: 'cloth', sheen: 0.7, x: 0.45 });
  D(M.silk, 'linen', 0.5, '#8c918e', '#6e7471', 0.45, { mode: 'cloth', sheen: 0.8, spec: 0.5, bump: 0.5 });
  D(M.bone, 'organic', 0.35, '#b0a48c', '#85785f', 0.55, { bump: 0.5, grime: 1.2 });
  D(M.lamp, 'flat', 1, [0.03, 0.06, 0.04], null, 0.3, { mode: 'glow', em: [0.1, 1.0, 0.38], ei: 0.6, grp: 0.7, fl: 0.03, rim: 1.0 });
  D(M.gem, 'flat', 1, [0.05, 0.6, 0.25], null, 0.12, { mode: 'gem', x: 0.5, spec: 1.0, metal: 0.3 });
  D(M.brew, 'flat', 1, [0.02, 0.05, 0.03], null, 0.2, { mode: 'glow', em: [0.2, 0.9, 0.45], ei: 0.9, grp: 0.5, fl: 0.08, rim: 0.3 });
  D(M.damp, 'ashlar', 4.0, [0.13, 0.14, 0.15], [0.1, 0.108, 0.115], 0.7, { mac: 0.3, x: 0.55 });
  D(M.dampB, 'rock', 6.0, [0.12, 0.135, 0.145], [0.08, 0.092, 0.1], 0.6, { mac: 0.45, x: 0.7, bump: 0.6, val: 0.7 });
  D('sly_dampV', 'rubble', 4.0, [0.11, 0.12, 0.125], [0.08, 0.088, 0.092], 0.7, { mac: 0.35, x: 0.5 });
  D('sly_wetfloor', 'flag', 4.5, [0.1, 0.1, 0.098], [0.07, 0.072, 0.07], 0.5, { mac: 0.35, x: 0.6 });
  D(M.scale, 'hammered', 0.22, [0.6, 0.63, 0.62], [0.14, 0.18, 0.16], 0.36, { mode: 'metal', x: 0.65, bump: 1.2 });
}

// ------------------------------------------------------------------ generic helpers
const cache = new Map();
/** Build geometry once into a private kit and reuse it. */
export function cached(key, fn) {
  let k = cache.get(key);
  if (!k) { k = new Kit(1024); k.R = rng(key); fn(k); cache.set(key, k); }
  return k;
}
export const clearCache = () => cache.clear();

/** Frame with +Z along dir and +Y as close as possible to up. */
export function frame(p, dir, up = [0, 1, 0], s = 1) {
  const Z = v3.norm(dir);
  let X = v3.cross(up, Z);
  if (v3.len(X) < 1e-4) X = v3.cross([1, 0, 0], Z);
  X = v3.norm(X); const Y = v3.cross(Z, X);
  return basis(v3.scale(X, s), v3.scale(Y, s), v3.scale(Z, s), p);
}

/** Resample a polyline to n+1 evenly spaced points. */
export function resample(pts, n) {
  const acc = [0]; for (let i = 1; i < pts.length; i++) acc.push(acc[i - 1] + Math.hypot(...pts[i].map((v, j) => v - pts[i - 1][j])));
  const L = acc[acc.length - 1], out = []; let j = 0;
  for (let i = 0; i <= n; i++) {
    const s = (L * i) / n; while (j < pts.length - 2 && acc[j + 1] < s) j++;
    const t = clamp((s - acc[j]) / Math.max(1e-9, acc[j + 1] - acc[j]), 0, 1);
    out.push(pts[j].map((v, q) => lerp(v, pts[j + 1][q], t)));
  }
  return out;
}
export const plen = (pts) => { let L = 0; for (let i = 1; i < pts.length; i++) L += v3.dist(pts[i], pts[i - 1]); return L; };

/**
 * Organic tube with parallel-transport frames. r(t) -> radius or [rx, ry].
 * o: { seg, up, caps, pen(t, a), mod(t, a) -> multiplier, uv }
 */
export function tube(k, path, r, o = {}) {
  const n = path.length, seg = o.seg || 8;
  const acc = [0]; for (let i = 1; i < n; i++) acc.push(acc[i - 1] + v3.dist(path[i], path[i - 1]));
  const L = acc[n - 1] || 1;
  const rf = typeof r === 'function' ? r : () => r, rx0 = (t) => { const q = rf(t); return typeof q === 'number' ? q : q[0]; };
  let T = v3.norm(v3.sub(path[1], path[0]));
  let up = o.up || (Math.abs(T[1]) > 0.9 ? [0, 0, 1] : [0, 1, 0]);
  let N = v3.norm(v3.mad(up, T, -v3.dot(up, T)));
  const base = k.vcount, saved = o.pen ? k.save() : null;
  const r0 = rx0(0.5), cs = [], sn = [];
  for (let s = 0; s <= seg; s++) { cs.push(Math.cos((s / seg) * TAU)); sn.push(Math.sin((s / seg) * TAU)); }
  const frames = [];
  for (let i = 0; i < n; i++) {
    const a = path[Math.max(0, i - 1)], b = path[Math.min(n - 1, i + 1)];
    T = v3.norm(v3.sub(b, a));
    const ref = o.refFn ? o.refFn(i / (n - 1), path[i]) : o.up ? o.up : N;
    let N2 = v3.mad(ref, T, -v3.dot(ref, T));
    if (v3.len(N2) > 1e-4) N = v3.norm(N2);
    const S = v3.cross(T, N), t = acc[i] / L;
    let rr = rf(t, i); const rx = Array.isArray(rr) ? rr[0] : rr, ry = Array.isArray(rr) ? rr[1] : rr;
    // slope correction for taper
    const t2 = Math.min(1, t + 0.02), t1 = Math.max(0, t - 0.02);
    const ra = rx0(t1), rb = rx0(t2);
    const sl = clamp(-(rb - ra) / Math.max(1e-6, (t2 - t1) * L), -2, 2);
    const P = path[i];
    frames.push([P, S, N, T, rx, ry]);
    for (let s = 0; s <= seg; s++) {
      const an = (s / seg) * TAU, c = cs[s], d = sn[s];
      const m = o.mod ? o.mod(t, an, i) : 1;
      if (o.pen) o.pen(t, an, i);
      const ox = S[0] * c * rx + N[0] * d * ry, oy = S[1] * c * rx + N[1] * d * ry, oz = S[2] * c * rx + N[2] * d * ry;
      const cx = c / Math.max(rx, 1e-5), cy = d / Math.max(ry, 1e-5), cl = Math.hypot(cx, cy) || 1;
      let nx = (S[0] * cx + N[0] * cy) / cl + T[0] * sl, ny = (S[1] * cx + N[1] * cy) / cl + T[1] * sl, nz = (S[2] * cx + N[2] * cy) / cl + T[2] * sl;
      const nl = Math.hypot(nx, ny, nz) || 1;
      k.v(P[0] + ox * m, P[1] + oy * m, P[2] + oz * m, nx / nl, ny / nl, nz / nl, (s / seg) * TAU * r0 * (o.uv || 1), acc[i] * (o.uv || 1));
    }
  }
  for (let i = 0; i < n - 1; i++) for (let s = 0; s < seg; s++) { const a = base + i * (seg + 1) + s; k.q(a, a + 1, a + seg + 2, a + seg + 1); }
  if (o.caps) for (const [fi, sg] of [[0, -1], [n - 1, 1]]) {
    if ((o.caps === 'end' && sg < 0) || (o.caps === 'start' && sg > 0)) continue;
    const [P, S, N, T, rx, ry] = frames[fi];
    if (o.pen) o.pen(fi ? 1 : 0, 0, fi);
    const c = k.v(P[0] + T[0] * sg * rx * 0.3, P[1] + T[1] * sg * rx * 0.3, P[2] + T[2] * sg * rx * 0.3, T[0] * sg, T[1] * sg, T[2] * sg, 0, 0);
    for (let s = 0; s <= seg; s++) { const an = (s / seg) * TAU, cc = Math.cos(an), d = Math.sin(an); k.v(P[0] + S[0] * cc * rx + N[0] * d * ry, P[1] + S[1] * cc * rx + N[1] * d * ry, P[2] + S[2] * cc * rx + N[2] * d * ry, T[0] * sg, T[1] * sg, T[2] * sg, cc * rx, d * ry); }
    for (let s = 0; s < seg; s++) k.t(c, c + 1 + s, c + 2 + s);
  }
  if (saved) k.load(saved);
  return frames;
}

/** Lofted solid along Z from cross-sections [{z, w, t, b, y, x}] (half width, top, bottom). */
export function loft(k, secs, o = {}) {
  const seg = o.seg || 12, ex = o.ex || 2;
  const sp = (v) => Math.sign(v) * Math.pow(Math.abs(v), 2 / ex);
  return k.surf(seg, secs.length - 1, (u, v, i, j) => {
    const s = secs[j], a = u * TAU - PI / 2, c = sp(Math.cos(a)), d = sp(Math.sin(a));
    let x = c * s.w, y = (s.y || 0) + (d > 0 ? d * s.t : d * s.b);
    if (o.mod) [x, y] = o.mod(x, y, c, d, s, j);
    return [x + (s.x || 0), y, s.z];
  }, { wrap: true, face: (p) => [p[0] - (secs[secs.length >> 1].x || 0), p[1] - (secs[secs.length >> 1].y || 0), 0], uv: o.uv || [0.3, 0.4], pen: o.pen });
}

// ------------------------------------------------------------------ serpents
/** Serpent head. Origin at the neck, snout toward +Z, length ~ L. */
export function serpentHead(k, L, o = {}) {
  const s = L, seg = o.seg || 12, open = o.open ?? 0.35;
  const sec = (z, w, t, b, y = 0) => ({ z: z * s, w: w * s, t: t * s, b: b * s, y: y * s });
  const hi = seg >= 10;
  // upper skull
  const U = [sec(-0.08, 0.17, 0.15, 0.13), sec(0.05, 0.2, 0.16, 0.1), sec(0.2, 0.3, 0.17, 0.07, 0.02), sec(0.36, 0.31, 0.17, 0.06, 0.03), sec(0.52, 0.25, 0.15, 0.05, 0.03), sec(0.7, 0.19, 0.12, 0.05, 0.02), sec(0.86, 0.15, 0.1, 0.05, 0.0), sec(0.96, 0.1, 0.07, 0.04, -0.01), sec(1.0, 0.03, 0.02, 0.02, -0.02)];
  k.tf(0, 0, 0, [-open * 0.45, 0, 0], () => {
    loft(k, hi ? U : U.filter((_, i) => i % 2 === 0 || i === U.length - 1), { seg, ex: 2.6, uv: [s, s], mod: (x, y, c, d, q, j) => {
      // brow ridges and a slight central keel
      const zz = q.z / s;
      if (d > 0) { y += s * 0.035 * Math.exp(-((zz - 0.5) ** 2) / 0.01) * smoothstep(0.4, 0.9, Math.abs(c)); y += s * 0.015 * Math.exp(-c * c * 20); }
      return [x, y];
    }, pen: (u) => { const d = Math.sin(u * TAU - PI / 2); k.occ(d < -0.2 ? 0.55 : 1); } });
    k.keep(() => {
      for (const e of [-1, 1]) {
        k.m(o.eye || M.gem, o.eyeTint || 1); k.ell(e * 0.235 * s, 0.085 * s, 0.55 * s, 0.045 * s, 0.04 * s, 0.06 * s, hi ? 8 : 5);
        if (hi) { k.m('black'); k.ell(e * 0.276 * s, 0.085 * s, 0.555 * s, 0.008 * s, 0.03 * s, 0.012 * s, 5); k.ell(e * 0.06 * s, 0.085 * s, 0.9 * s, 0.015 * s, 0.01 * s, 0.02 * s, 4); }
      }
      if (open > 0.15) {
        k.m(o.fang || M.bone);
        for (const e of [-1, 1]) tube(k, qbez([e * 0.1 * s, 0, 0.8 * s], [e * 0.1 * s, -0.12 * s, 0.82 * s], [e * 0.09 * s, -0.2 * s, 0.74 * s], 4), (t) => 0.022 * s * (1 - t) + 0.002 * s, { seg: 5 });
      }
    });
    if (o.horns) for (const e of [-1, 1]) tube(k, qbez([e * 0.16 * s, 0.15 * s, 0.35 * s], [e * 0.3 * s, 0.32 * s, 0.1 * s], [e * 0.3 * s, 0.36 * s, -0.25 * s], 6), (t) => 0.06 * s * (1 - t) + 0.004 * s, { seg: 6 });
  });
  // lower jaw
  k.tf(0, -0.04 * s, 0.1 * s, [open * 0.6, 0, 0], () => {
    const J = [sec(-0.1, 0.15, 0.05, 0.1), sec(0.12, 0.27, 0.04, 0.09), sec(0.3, 0.26, 0.03, 0.08), sec(0.5, 0.19, 0.03, 0.07), sec(0.7, 0.13, 0.03, 0.06), sec(0.82, 0.08, 0.02, 0.04), sec(0.86, 0.02, 0.01, 0.01)];
    loft(k, hi ? J : J.filter((_, i) => i % 2 === 0), { seg: Math.max(6, seg - 4), ex: 2.4, uv: [s, s], pen: (u) => { const d = Math.sin(u * TAU - PI / 2); k.occ(d > 0.2 ? 0.5 : 0.9); } });
    if (open > 0.15 && hi && o.tongue !== false) k.keep(() => {
      k.m(o.tongue || 'gloss', o.tongue ? 1 : [0.25, 0.03, 0.03]);
      const p = [[0, 0.04 * s, 0.4 * s], [0, 0.06 * s, 0.8 * s], [0, 0.1 * s, 1.0 * s]];
      tube(k, p, 0.014 * s, { seg: 4 });
      for (const e of [-1, 1]) tube(k, [p[2], [e * 0.04 * s, 0.13 * s, 1.1 * s], [e * 0.07 * s, 0.12 * s, 1.18 * s]], (t) => 0.011 * s * (1 - t * 0.8), { seg: 3 });
    });
  });
}

/**
 * Serpent along a path from tail to neck. r = body radius.
 * o: { seg, flat (vertical squash), up, head (scale), open, eye, scales, n }
 */
export function serpent(k, ctrl, r, o = {}) {
  let path = o.raw ? ctrl : spline(ctrl, o.sub || 6);
  const L = plen(path);
  const n = o.n || clamp(Math.round(L / (r * (o.step || 0.9))), 12, o.maxN || 160);
  path = resample(path, n);
  const flat = o.flat ?? 0.9, seg = o.seg || 8;
  const prof = (t) => r * (0.08 + 0.92 * Math.pow(smoothstep(0, 0.45, t), 0.7) * (1 - 0.28 * smoothstep(0.75, 1, t)) ) ;
  const sc = o.scales ?? (seg >= 8 ? 1 : 0), t0 = k.tint.slice();
  tube(k, path, (t) => { const q = prof(t); return [q, q * flat]; }, {
    seg, up: o.up, refFn: o.refFn, caps: 'start',
    mod: sc ? (t, a, i) => { const d = Math.sin(a); return 1 + 0.04 * sc * ((i + (Math.round((a / TAU) * seg) % 2)) % 2) - 0.02 + (d > 0.8 ? 0.05 : 0); } : null,
    pen: (t, a, i) => {
      const d = Math.sin(a); k.occ((o.ao ?? 1) * (0.7 + 0.3 * saturate(d * 0.8 + 0.6)) * (sc ? 0.92 + 0.08 * (i % 2) : 1));
      if (sc) { const band = 0.5 + 0.5 * Math.sin((t * L) / (r * 2.2) + Math.abs(Math.cos(a)) * 2.5); const g = d > 0 ? 1 - 0.4 * smoothstep(0.4, 0.8, band) * d : 1; k.c(t0[0] * g, t0[1] * g, t0[2] * g); }
    },
  });
  if (o.head !== false) {
    const e = path[n], d = o.dir || v3.norm(v3.sub(e, path[Math.max(0, n - 3)]));
    const up = o.headUp || (o.refFn ? o.refFn(1, e) : o.up) || [0, 1, 0];
    const hs = Math.max(6, seg + 2), L = r * 4.2 * (o.head || 1), open = o.open ?? 0.35;
    const key = ['head', k.mname, t0.join(), k.aoK, hs, open, o.eye, o.fang, o.tongue, o.horns].join('|');
    const H = cached(key, (q) => { q.m(k.mname, t0[0], t0[1], t0[2]); q.aoK = k.aoK; q.occ(1); serpentHead(q, 1, { seg: hs, open, eye: o.eye, eyeTint: o.eyeTint, fang: o.fang, tongue: o.tongue, horns: o.horns }); });
    k.tm(frame(e, d, up, L), () => k.put(H));
  }
  return path;
}

/** Heraldic S-serpent in relief on the XY plane, centred at origin, size ~ h. */
export function serpentRelief(k, h, o = {}) {
  const P = [[640, 930], [520, 900], [430, 930], [360, 880], [420, 800], [600, 800], [720, 720], [680, 610], [500, 590], [330, 540], [300, 420], [420, 350], [580, 360], [660, 280], [600, 190], [500, 185]];
  const r = h * 0.048 * (o.thick || 1), f = o.flip ? -1 : 1;
  const pts = P.map(([x, y], i) => [((x - 510) / 800) * h * f, ((560 - y) / 800) * h, r * 0.35 + (i > 13 ? r * 0.5 * (i - 13) : 0)]);
  return serpent(k, pts, r, { up: [0, 0, 1], flat: 0.7, headUp: [0, 0.25, 1], seg: o.seg || 8, open: 0.4, ...o });
}

/** Coiled serpent resting on the ground, head raised. */
export function coiledSerpent(k, R, o = {}) {
  const r = R * 0.16, pts = [], turns = 2.1, n = 40;
  for (let i = 0; i <= n; i++) {
    const t = i / n, a = t * turns * TAU, rr = R * (1 - t * 0.62);
    pts.push([Math.cos(a) * rr, r * (0.5 + 0.5 * smoothstep(0, 0.3, t)) + t * r * 1.6, Math.sin(a) * rr]);
  }
  const e = pts[n];
  const up = spline([e, [e[0] * 0.5, R * 0.7, e[2] * 0.3 - R * 0.1], [0, R * 1.15, -R * 0.15], [0, R * 1.45, R * 0.05], [0, R * 1.5, R * 0.3]], 5);
  return serpent(k, [...pts, ...up.slice(1)], r, { raw: true, dir: [0, -0.1, 1], headUp: [0, 1, 0], ...o });
}

// ------------------------------------------------------------------ SDF sculpting
const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
const smax = (a, b, k) => -smin(-a, -b, k);
const sdE = (x, y, z, cx, cy, cz, rx, ry, rz) => { const a = (x - cx) / rx, b = (y - cy) / ry, c = (z - cz) / rz; const l = Math.sqrt(a * a + b * b + c * c); return (l - 1) * Math.min(rx, ry, rz); };
const sdC = (x, y, z, ax, ay, az, bx, by, bz, r0, r1 = r0) => {
  const px = x - ax, py = y - ay, pz = z - az, dx = bx - ax, dy = by - ay, dz = bz - az;
  const t = clamp((px * dx + py * dy + pz * dz) / (dx * dx + dy * dy + dz * dz), 0, 1);
  const qx = px - dx * t, qy = py - dy * t, qz = pz - dz * t; return Math.sqrt(qx * qx + qy * qy + qz * qz) - lerp(r0, r1, t);
};

/** Naive surface nets. Returns {pos, nrm, idx, ao}. */
export function surfaceNets(sdf, min, max, n) {
  const size = [max[0] - min[0], max[1] - min[1], max[2] - min[2]], h = Math.max(...size) / n;
  const nx = Math.ceil(size[0] / h) + 1, ny = Math.ceil(size[1] / h) + 1, nz = Math.ceil(size[2] / h) + 1;
  const F = new Float32Array(nx * ny * nz), id = (i, j, k) => i + nx * (j + ny * k);
  // coarse pass, then refine only near the surface
  const st = 3, far = h * st * 1.8;
  for (let k0 = 0; k0 < nz; k0 += st) for (let j0 = 0; j0 < ny; j0 += st) for (let i0 = 0; i0 < nx; i0 += st) {
    const c = sdf(min[0] + (i0 + 1) * h, min[1] + (j0 + 1) * h, min[2] + (k0 + 1) * h), skip = Math.abs(c) > far;
    for (let k = k0; k < Math.min(nz, k0 + st); k++) for (let j = j0; j < Math.min(ny, j0 + st); j++) for (let i = i0; i < Math.min(nx, i0 + st); i++) F[id(i, j, k)] = skip ? c : sdf(min[0] + i * h, min[1] + j * h, min[2] + k * h);
  }
  const cell = new Int32Array(nx * ny * nz).fill(-1), pos = [], idx = [];
  const C = [[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0], [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1]];
  const E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  const val = new Float32Array(8);
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let mask = 0;
    for (let c = 0; c < 8; c++) { val[c] = F[id(i + C[c][0], j + C[c][1], k + C[c][2])]; if (val[c] < 0) mask |= 1 << c; }
    if (mask === 0 || mask === 255) continue;
    let sx = 0, sy = 0, sz = 0, cnt = 0;
    for (const [a, b] of E) {
      if ((val[a] < 0) === (val[b] < 0)) continue;
      const t = val[a] / (val[a] - val[b]);
      sx += C[a][0] + (C[b][0] - C[a][0]) * t; sy += C[a][1] + (C[b][1] - C[a][1]) * t; sz += C[a][2] + (C[b][2] - C[a][2]) * t; cnt++;
    }
    cell[id(i, j, k)] = pos.length / 3;
    pos.push(min[0] + (i + sx / cnt) * h, min[1] + (j + sy / cnt) * h, min[2] + (k + sz / cnt) * h);
  }
  const quad = (a, b, c, d, flip) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; if (flip) idx.push(a, c, b, a, d, c); else idx.push(a, b, c, a, c, d); };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const s0 = F[id(i, j, k)] < 0;
    if (s0 !== (F[id(i + 1, j, k)] < 0)) quad(cell[id(i, j - 1, k - 1)], cell[id(i, j, k - 1)], cell[id(i, j, k)], cell[id(i, j - 1, k)], !s0);
    if (s0 !== (F[id(i, j + 1, k)] < 0)) quad(cell[id(i - 1, j, k - 1)], cell[id(i - 1, j, k)], cell[id(i, j, k)], cell[id(i, j, k - 1)], !s0);
    if (s0 !== (F[id(i, j, k + 1)] < 0)) quad(cell[id(i - 1, j - 1, k)], cell[id(i, j - 1, k)], cell[id(i, j, k)], cell[id(i - 1, j, k)], !s0);
  }
  const nv = pos.length / 3, nrm = new Float32Array(nv * 3), ao = new Float32Array(nv), e = h * 0.5, R = h * n * 0.06;
  for (let v = 0; v < nv; v++) {
    const x = pos[v * 3], y = pos[v * 3 + 1], z = pos[v * 3 + 2];
    let a = sdf(x + e, y, z) - sdf(x - e, y, z), b = sdf(x, y + e, z) - sdf(x, y - e, z), c = sdf(x, y, z + e) - sdf(x, y, z - e);
    const l = Math.hypot(a, b, c) || 1; a /= l; b /= l; c /= l;
    nrm[v * 3] = a; nrm[v * 3 + 1] = b; nrm[v * 3 + 2] = c;
    let o = 0; for (let s = 1; s <= 2; s++) { const d = R * s * 1.4; o += saturate(sdf(x + a * d, y + b * d, z + c * d) / d); }
    ao[v] = o / 2;
  }
  return { pos, nrm, idx, ao };
}
export function emitNets(k, S, o = {}) {
  const base = k.vcount, sc = o.s || 1, saved = k.save(), t = k.tint.slice(), aoMin = o.aoMin ?? 0.25;
  for (let v = 0; v < S.ao.length; v++) {
    const x = S.pos[v * 3], y = S.pos[v * 3 + 1], z = S.pos[v * 3 + 2], a = S.ao[v];
    const d = lerp(o.dark ?? 0.35, 1, smoothstep(0.2, 0.85, a));
    k.c(t[0] * d, t[1] * d, t[2] * d); k.occ(lerp(aoMin, 1, a));
    k.v(x * sc, y * sc, z * sc, S.nrm[v * 3], S.nrm[v * 3 + 1], S.nrm[v * 3 + 2], (x + z * 0.7) * sc * 2, (y + z * 0.3) * sc * 2);
  }
  for (let i = 0; i < S.idx.length; i += 3) k.t(base + S.idx[i], base + S.idx[i + 1], base + S.idx[i + 2]);
  k.load(saved);
}

// Human skull in metres, base at y=0, facing +Z.
function skullSDF(x, y, z) {
  const ax = Math.abs(x);
  let d = sdE(x, y, z, 0, 0.118, -0.012, 0.07, 0.068, 0.088);            // cranium
  d = smin(d, sdE(x, y, z, 0, 0.125, 0.03, 0.058, 0.05, 0.05), 0.02);     // frontal
  d = smin(d, sdE(x, y, z, 0, 0.078, 0.045, 0.05, 0.035, 0.04), 0.015);   // midface
  d = smin(d, sdE(ax, y, z, 0.047, 0.08, 0.05, 0.016, 0.013, 0.022), 0.01); // cheekbone
  d = smin(d, sdC(ax, y, z, 0.052, 0.08, 0.045, 0.06, 0.082, -0.005, 0.007), 0.008); // zygomatic arch
  d = smin(d, sdE(x, y, z, 0, 0.05, 0.062, 0.03, 0.022, 0.026), 0.012);   // maxilla
  d = smax(d, -sdE(ax, y, z, 0.082, 0.095, 0.03, 0.025, 0.03, 0.03), 0.012); // temple
  d = smax(d, -sdE(ax, y, z, 0.05, 0.055, 0.035, 0.018, 0.018, 0.025), 0.01); // under cheek
  d = smax(d, -sdE(ax, y, z, 0.027, 0.1, 0.075, 0.0185, 0.017, 0.035), 0.006); // orbit
  d = smax(d, -sdE(x, y, z, 0, 0.073, 0.088, 0.0095, 0.015, 0.03), 0.004);  // nasal
  // mandible
  let j = sdC(ax, y, z, 0.008, 0.012, 0.074, 0.042, 0.02, 0.02, 0.011, 0.009);
  j = smin(j, sdC(ax, y, z, 0.042, 0.02, 0.02, 0.05, 0.07, 0.005, 0.009, 0.008), 0.008);
  j = smin(j, sdE(x, y, z, 0, 0.012, 0.076, 0.018, 0.012, 0.012), 0.008);
  // teeth rows
  const ang = Math.atan2(x, z - 0.05), tr = 0.0015 * Math.cos(ang * 22);
  const teeth = sdE(x, y, z, 0, 0.031, 0.06, 0.027, 0.012, 0.026) + tr;
  d = Math.min(d, smin(j, teeth, 0.004));
  d = smax(d, -(Math.abs(y - 0.031) - 0.0012 + (z < 0.05 ? 0.01 : 0)), 0.001);
  return d;
}
// Beast skull (dragon-like), length ~1 along z, base y=0.
function beastSDF(x, y, z) {
  const ax = Math.abs(x);
  let d = sdE(x, y, z, 0, 0.2, -0.25, 0.17, 0.14, 0.2);
  d = smin(d, sdC(x, y, z, 0, 0.19, -0.15, 0, 0.13, 0.45, 0.13, 0.06), 0.06);
  d = smin(d, sdE(x, y, z, 0, 0.14, 0.42, 0.085, 0.06, 0.09), 0.04);
  d = smin(d, sdC(ax, y, z, 0.08, 0.31, -0.12, 0.17, 0.27, -0.3, 0.045, 0.04), 0.04); // brow
  d = smin(d, sdC(ax, y, z, 0.15, 0.14, -0.05, 0.2, 0.13, -0.35, 0.035, 0.04), 0.04); // cheek
  d = smin(d, sdC(x, y, z, 0, 0.33, -0.2, 0, 0.36, -0.42, 0.03, 0.02), 0.04); // crest
  d = smax(d, -sdE(ax, y, z, 0.15, 0.22, -0.14, 0.08, 0.06, 0.075), 0.015); // orbit
  d = smax(d, -sdE(ax, y, z, 0.11, 0.19, 0.08, 0.06, 0.035, 0.09), 0.012); // fenestra
  d = smax(d, -sdE(ax, y, z, 0.045, 0.19, 0.42, 0.025, 0.03, 0.05), 0.01); // nostril
  d = smax(d, -sdE(ax, y, z, 0.17, 0.25, -0.36, 0.06, 0.06, 0.06), 0.015);
  d = smax(d, 0.095 - y, 0.01);
  d = smin(d, sdC(ax, y, z, 0.18, 0.13, -0.3, 0.17, 0.08, -0.32, 0.035), 0.02);
  let j = sdC(ax, y, z, 0.17, 0.07, -0.33, 0.05, 0.035, 0.4, 0.035, 0.025);
  j = smin(j, sdC(ax, y, z, 0.17, 0.07, -0.32, 0.18, 0.13, -0.3, 0.035, 0.035), 0.02);
  j = smin(j, sdE(x, y, z, 0, 0.035, 0.4, 0.06, 0.03, 0.05), 0.02);
  return Math.min(d, j);
}
const NETS = {};
export const SKULL_BOX = [[-0.09, -0.008, -0.115], [0.09, 0.2, 0.11]], BEAST_BOX = [[-0.27, -0.01, -0.5], [0.27, 0.42, 0.55]];
export const sculpt = (key, res) => (key === 'beast' ? surfaceNets(beastSDF, ...BEAST_BOX, res) : surfaceNets(skullSDF, ...SKULL_BOX, res));
function unpack(B, box) {
  const bin = atob(B.d), u8 = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
  const nv = B.nv, ni = B.ni, pos = new Float32Array(nv * 3), nrm = new Float32Array(nv * 3), ao = new Float32Array(nv), idx = new Uint16Array(ni);
  const q = new Uint16Array(u8.buffer, 0, nv * 3), n8 = new Int8Array(u8.buffer, nv * 6, nv * 3), a8 = new Uint8Array(u8.buffer, nv * 9, nv);
  const off = (nv * 10 + 1) & ~1, i16 = new Uint16Array(u8.buffer, off, ni);
  for (let i = 0; i < nv * 3; i++) { const c = i % 3; pos[i] = box[0][c] + (q[i] / 65535) * (box[1][c] - box[0][c]); nrm[i] = n8[i] / 127; }
  for (let i = 0; i < nv; i++) ao[i] = a8[i] / 255;
  idx.set(i16);
  return { pos, nrm, idx, ao };
}
const nets = (key, kind, res) => (NETS[key] ||= BAKED[key] ? unpack(BAKED[key], kind === 'beast' ? BEAST_BOX : SKULL_BOX) : sculpt(kind, res));

/** Skull resting at (x,y,z). s=1 is life size (0.19 m tall). */
export function skull(k, x, y, z, s = 1, yaw = 0, o = {}) {
  const r0 = o.res || (s > 1.6 ? 30 : 20), res = r0 <= 17 ? 16 : r0 <= 23 ? 22 : 32;
  const S = nets('skull' + res, 'skull', res);
  k.keep(() => {
    k.m(o.mat || M.bone, o.tint ?? 1);
    k.tf(x, y, z, yaw, () => emitNets(k, S, { s, dark: o.dark ?? 0.18, aoMin: 0.2 }));
  });
}
export function beastSkull(k, x, y, z, s = 1, yaw = 0, o = {}) {
  const S = nets('beast', 'beast', 40);
  k.keep(() => {
    k.m(o.mat || M.bone, o.tint ?? 1);
    k.tf(x, y, z, yaw, () => {
      emitNets(k, S, { dark: 0.2 });
      for (const e of [-1, 1]) {
        tube(k, spline([[e * 0.13, 0.28, -0.3], [e * 0.26, 0.36, -0.45], [e * 0.34, 0.5, -0.62], [e * 0.33, 0.66, -0.7], [e * 0.28, 0.74, -0.68]], 5), (t) => 0.05 * (1 - t) + 0.004, { seg: 8, mod: (t) => 1 + 0.08 * Math.sin(t * 40) });
        tube(k, qbez([e * 0.19, 0.14, -0.33], [e * 0.3, 0.12, -0.42], [e * 0.34, 0.16, -0.52], 5), (t) => 0.03 * (1 - t) + 0.003, { seg: 6 });
        for (let i = 0; i < 7; i++) {
          const t = i / 6, zz = lerp(-0.02, 0.44, t), xx = lerp(0.115, 0.06, t), L = i === 5 ? 0.09 : 0.045 + 0.015 * ((i * 7) % 3) / 2;
          tube(k, [[e * xx, 0.115, zz], [e * xx * 1.02, 0.1 - L * 0.5, zz + 0.005], [e * xx * 0.97, 0.1 - L, zz - 0.01]], (q) => 0.014 * (1 - q) + 0.002, { seg: 5 });
        }
      }
    }, s);
  });
}

// ------------------------------------------------------------------ masonry
/**
 * One rough-hewn block on the XY plane facing +Z. Polygon-free quad block from (x0,y0) to (x1,y1).
 * Corners may be given explicitly via o.q = [bl, br, tr, tl].
 */
export function block(k, x0, y0, x1, y1, depth, o = {}) {
  const R = k.R, q = o.q || [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
  const w = Math.hypot(q[1][0] - q[0][0], q[1][1] - q[0][1]), h = Math.hypot(q[3][0] - q[0][0], q[3][1] - q[0][1]);
  const bev = Math.min(o.bev ?? 0.035, w * 0.2, h * 0.2), z0 = o.z || 0, bulge = o.bulge ?? 0.015;
  const nu = o.nu || (w > 0.9 ? 2 : 1), nv = o.nv || (h > 0.55 ? 2 : 1);
  const tone = o.tone ?? R.range(0.78, 1), hue = R.range(-0.03, 0.03);
  const ao = o.ao ?? 1, seed = R() * 50, uo = R() * 5, vo = R() * 5;
  const tilt = [R.range(-1, 1) * (o.tilt ?? 0.012), R.range(-1, 1) * (o.tilt ?? 0.012)];
  const bil = (u, v) => [lerp(lerp(q[0][0], q[1][0], u), lerp(q[3][0], q[2][0], u), v), lerp(lerp(q[0][1], q[1][1], u), lerp(q[3][1], q[2][1], u), v)];
  // grid with an outer ring at the base and an inner face
  const us = [0], vs = [0], bu = bev / w, bv = bev / h;
  for (let i = 0; i <= nu; i++) us.push(bu + ((1 - 2 * bu) * i) / nu); us.push(1);
  for (let j = 0; j <= nv; j++) vs.push(bv + ((1 - 2 * bv) * j) / nv); vs.push(1);
  const W = us.length, H = vs.length, base = k.vcount;
  const ex = [(q[1][0] - q[0][0]) / (w || 1), (q[1][1] - q[0][1]) / (w || 1)], ey = [(q[3][0] - q[0][0]) / (h || 1), (q[3][1] - q[0][1]) / (h || 1)];
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const u = us[i], v = vs[j], [px, py] = bil(u, v);
    const ou = i === 0 ? -1 : i === W - 1 ? 1 : 0, ov = j === 0 ? -1 : j === H - 1 ? 1 : 0;
    const edge = ou || ov;
    const fu = (u - 0.5) * 2, fv = (v - 0.5) * 2;
    let z = z0 + depth + tilt[0] * fu + tilt[1] * fv, nx, ny, nz;
    if (edge) {
      z = z0; nx = ex[0] * ou + ey[0] * ov; ny = ex[1] * ou + ey[1] * ov; nz = 0.55;
      k.c(tone * 0.8, tone * 0.8, tone * 0.8); k.occ(ao * 0.55); k.edge(0);
    } else {
      const rim = i === 1 || i === W - 2 || j === 1 || j === H - 2;
      const nz1 = noise2(px * 3 + seed, py * 3, 3);
      z += bulge * (1 - fu * fu * 0.8) * (1 - fv * fv * 0.8) + nz1 * bulge * 0.8;
      const ru = i === 1 ? -0.45 : i === W - 2 ? 0.45 : fu * 0.25, rv = j === 1 ? -0.45 : j === H - 2 ? 0.45 : fv * 0.25;
      nx = ex[0] * ru + ey[0] * rv + nz1 * 0.15; ny = ex[1] * ru + ey[1] * rv; nz = 1;
      k.c(Math.min(1, tone * (1 + hue)), tone, Math.min(1, tone * (1 - hue))); k.occ(ao * (rim ? 0.92 : 1)); k.edge(rim ? 0.5 : 0.1);
    }
    const l = Math.hypot(nx, ny, nz);
    k.v(px, py, z, nx / l, ny / l, nz / l, px + uo + (edge ? ou * 0.03 : 0), py + vo + (edge ? ov * 0.03 : 0));
  }
  for (let j = 0; j < H - 1; j++) for (let i = 0; i < W - 1; i++) { const a = base + j * W + i; k.quadIdx(a, a + 1, a + W + 1, a + W); }
}

/**
 * Coursed rough masonry over [x0,x1] x [y0,y1] on the XY plane.
 * o.cut(xa,ya,xb,yb) -> list of [xa,xb,ya,yb] pieces to keep.
 */
export function masonry(k, x0, x1, y0, y1, o = {}) {
  const R = o.R || k.R, gap = o.gap ?? 0.018, saved = k.save();
  let y = y0, row = 0;
  const ch = o.course || [0.26, 0.46], bw = o.len || [0.4, 0.95];
  while (y < y1 - 0.08) {
    let h = R.range(ch[0], ch[1]); if (y + h > y1 - 0.15) h = y1 - y;
    let x = x0 - (row % 2 ? R.range(0.1, 0.4) : 0);
    while (x < x1 - 0.05) {
      let w = R.range(bw[0], bw[1]) * (0.7 + h);
      let a = Math.max(x, x0), b = Math.min(x + w, x1);
      if (x1 - b < 0.25) b = x1;
      x = b;
      let spans = [[a, b, y, y + h]];
      if (o.cut) spans = o.cut(a, y, b, y + h);
      for (let [sa, sb, sy0, sy1] of spans) {
        if (sb - sa < 0.1 || sy1 - sy0 < 0.08) continue;
        const ao = o.ao ? o.ao((sa + sb) / 2, (sy0 + sy1) / 2) : 1;
        const d = (o.depth ?? 0.04) * R.range(0.5, 1.4);
        if (o.dirt) k.dirt(o.dirt((sa + sb) / 2, (sy0 + sy1) / 2));
        const j = () => R.range(-0.012, 0.012);
        const A = sa + gap / 2, B = sb - gap / 2, C = sy0 + gap / 2, D = sy1 - gap / 2;
        if (R() < 0.08 && D - C > 0.3 && B - A > 0.4) {
          const m = lerp(C, D, R.range(0.4, 0.6));
          block(k, A, C, B, m - gap / 2, d, { ao, z: o.z }); block(k, A, m + gap / 2, B, D, d * 0.8, { ao, z: o.z });
        } else block(k, A, C, B, D, d, { ao, z: o.z, q: [[A + j(), C + j() * 0.5], [B + j(), C + j() * 0.5], [B + j(), D + j() * 0.5], [A + j(), D + j() * 0.5]] });
      }
    }
    y += h; row++;
  }
  k.load(saved);
}

/** Voussoir ring around a semicircular or arbitrary arch head. head: points left->right. */
export function voussoirs(k, head, thick, depth, o = {}) {
  const n = o.n || 13, P = resample(head, n * 2), c = o.c;
  const saved = k.save();
  for (let i = 0; i < n; i++) {
    const a = P[i * 2], b = P[i * 2 + 2], m = P[i * 2 + 1];
    const nrm = (p, q, r) => { if (c) return v2.norm([p[0] - c[0], p[1] - c[1]]); const t = v2.norm([r[0] - q[0], r[1] - q[1]]); return [-t[1], t[0]]; };
    const na = nrm(a, P[Math.max(0, i * 2 - 1)], P[i * 2 + 1]), nb = nrm(b, m, P[Math.min(n * 2, i * 2 + 3)]);
    const key = i === n >> 1 && o.key !== false, th = thick * (key ? 1.25 : i % 2 ? 0.92 : 1.05);
    const g = 0.012, t = v2.norm([b[0] - a[0], b[1] - a[1]]);
    const A = [a[0] + t[0] * g, a[1] + t[1] * g], B = [b[0] - t[0] * g, b[1] - t[1] * g];
    // quad bl, br, tr, tl with "up" = outward
    block(k, 0, 0, 1, 1, depth * (key ? 1.5 : k.R.range(0.85, 1.15)), { q: [A, B, [B[0] + nb[0] * th, B[1] + nb[1] * th], [A[0] + na[0] * th, A[1] + na[1] * th]], z: o.z, nu: 1, nv: 2, bev: 0.025, bulge: 0.008, tone: o.tone ?? k.R.range(0.8, 1) });
  }
  k.load(saved);
}

// ------------------------------------------------------------------ small ornament
/** Chain of oval links between a and b. */
export function chain(k, a, b, s = 0.05, o = {}) {
  const L = v3.dist(a, b), pitch = s * 1.25, n = Math.max(1, Math.round(L / pitch)), d = v3.norm(v3.sub(b, a));
  let S = v3.cross(d, Math.abs(d[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0]); S = v3.norm(S); const S2 = v3.cross(d, S);
  const seg = o.seg || 6, rs = o.rs || 3, wr = s * 0.14;
  for (let i = 0; i < n; i++) {
    const c = v3.lerp(a, b, (i + 0.5) / n), side = i % 2 ? S : S2, nn = i % 2 ? S2 : S;
    const base = k.vcount, hl = (L / n) * 0.5 + wr * 1.2, hw = s * 0.36;
    for (let u = 0; u <= seg; u++) {
      const an = (u / seg) * TAU, ca = Math.cos(an), sa = Math.sin(an);
      const px = Math.sign(sa) * Math.pow(Math.abs(sa), 0.8) * hw, py = ca * hl;
      const ox = sa, oy = ca * 0.6, ol = Math.hypot(ox, oy);
      for (let v = 0; v <= rs; v++) {
        const bn = (v / rs) * TAU, cb = Math.cos(bn), sb = Math.sin(bn);
        const nx = (side[0] * ox + d[0] * oy) / ol * cb + nn[0] * sb, ny = (side[1] * ox + d[1] * oy) / ol * cb + nn[1] * sb, nz = (side[2] * ox + d[2] * oy) / ol * cb + nn[2] * sb;
        k.v(c[0] + side[0] * px + d[0] * py + nx * wr, c[1] + side[1] * px + d[1] * py + ny * wr, c[2] + side[2] * px + d[2] * py + nz * wr, nx, ny, nz, u / seg * 0.1, v / rs * 0.03);
      }
    }
    for (let u = 0; u < seg; u++) for (let v = 0; v < rs; v++) { const q = base + u * (rs + 1) + v; k.q(q, q + 1, q + rs + 2, q + rs + 1); }
  }
}

/** Tiny stud facing n. */
export function stud(k, x, y, z, r = 0.007, n = [0, 0, 1]) {
  const N = n, A = Math.abs(N[1]) > 0.9 ? [1, 0, 0] : v3.norm(v3.cross([0, 1, 0], N)), B = v3.cross(N, A);
  const c = k.v(x + N[0] * r * 0.7, y + N[1] * r * 0.7, z + N[2] * r * 0.7, N[0], N[1], N[2], 0, 0);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU + 0.78, ca = Math.cos(a), sa = Math.sin(a);
    const dx = A[0] * ca + B[0] * sa, dy = A[1] * ca + B[1] * sa, dz = A[2] * ca + B[2] * sa;
    k.v(x + dx * r * 1.2, y + dy * r * 1.2, z + dz * r * 1.2, dx * 0.8 + N[0] * 0.6, dy * 0.8 + N[1] * 0.6, dz * 0.8 + N[2] * 0.6, ca * r, sa * r);
  }
  for (let i = 0; i < 4; i++) k.t(c, c + 1 + i, c + 1 + ((i + 1) % 4));
}

/** Carved rosette / boss facing +Z. */
export function rosette(k, x, y, z, r, o = {}) {
  const n = o.n || 8, d = o.d || r * 0.35;
  k.surf(n * 3, 3, (u, v) => {
    const a = u * TAU, pet = 0.75 + 0.25 * Math.cos(a * n), rr = r * v * (v > 0.34 ? pet : 1);
    return [x + Math.cos(a) * rr, y + Math.sin(a) * rr, z + d * (1 - v * v) * (0.7 + 0.3 * Math.cos(a * n)) + (v < 0.34 ? d * 0.3 : 0)];
  }, { wrap: true, face: [0, 0, 1], uv: [r * 4, r], pen: (u, v) => k.occ(0.6 + 0.4 * (0.5 + 0.5 * Math.cos(u * TAU * n)) * (1 - v * 0.3)) });
}

/** Scroll (volute) in the XY plane. */
export function volute(k, x, y, z, r, dir = 1, o = {}) {
  const pts = [], n = 18, a0 = o.a0 ?? 0;
  for (let i = 0; i <= n; i++) { const t = i / n, a = a0 + dir * t * 9, rr = r * (1 - t * 0.8); pts.push([x + Math.cos(a) * rr, y + Math.sin(a) * rr, z]); }
  tube(k, pts, (t) => [r * 0.22 * (1 - t * 0.5), r * (o.d || 0.3)], { seg: 6, up: [0, 0, 1], caps: true });
}

/** Diamond-tufted upholstery panel in XY facing +Z, centred. Each diamond is its own little pillow. */
export function tufted(k, w, h, depth, o = {}) {
  const p = (o.pitch || 0.16) * 1.3, nx = Math.max(1, Math.round(w / p)), cw = w / nx, ny = Math.max(1, Math.round(h / (cw * 0.85))), ch = h / ny;
  const n = (o.res || 4) >= 4 ? 4 : 3, saved = k.save();
  // diamond centres on a staggered lattice in half-cell units
  for (let j = 0; j <= ny * 2; j++) for (let i = (j + 1) % 2; i <= nx * 2; i += 2) {
    const cx = (i / 2 / nx - 0.5) * w, cy = (j / 2 / ny - 0.5) * h;
    const base = k.vcount;
    for (let b = 0; b <= n; b++) for (let a = 0; a <= n; a++) {
      const s = (a / n) * 2 - 1, t = (b / n) * 2 - 1;
      // map square to diamond
      let dx = ((s + t) / 2) * cw * 0.5, dy = ((s - t) / 2) * ch * 0.5;
      const m = Math.max(Math.abs(s), Math.abs(t));
      const pf = Math.sqrt(Math.max(0, 1 - Math.pow(Math.abs(s), 2.5)) * Math.max(0, 1 - Math.pow(Math.abs(t), 2.5)));
      let x = clamp(cx + dx, -w / 2, w / 2), y = clamp(cy + dy, -h / 2, h / 2);
      const e = smoothstep(0, 0.04, Math.min(w / 2 - Math.abs(x), h / 2 - Math.abs(y)));
      const z = depth * (0.35 + 0.65 * pf) * (0.3 + 0.7 * e);
      const gs = s * 0.8, gt = t * 0.8, gx = (gs + gt) * 0.6, gy = (gs - gt) * 0.6, l = Math.hypot(gx, gy, 1);
      k.occ(0.65 + 0.35 * pf - (m > 0.99 ? 0.05 : 0)); k.edge(pf * 0.2);
      k.v(x, y, z, gx / l, gy / l, 1 / l, x, y);
    }
    for (let b = 0; b < n; b++) for (let a = 0; a < n; a++) { const q = base + b * (n + 1) + a; k.q(q, q + 1, q + n + 2, q + n + 1); }
  }
  k.load(saved);
  if (o.buttons !== false) k.keep(() => {
    k.m(o.buttonMat || M.silverD);
    for (let j = 1; j < ny * 2; j++) for (let i = 1; i < nx * 2; i++) if ((i + j) % 2 === 0) stud(k, (i / 2 / nx - 0.5) * w, (j / 2 / ny - 0.5) * h, depth * 0.36, 0.009);
  });
}

