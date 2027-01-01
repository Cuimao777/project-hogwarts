// Parametric carved drapery: garments, mantles, sleeves and applied fold ridges.
import { TAU, PI, clamp, sat, lerp, ss, sub, mul, mad, cross, len, norm, mix, ortho, rng, resample, table } from './util.js';

export const wrapA = (a) => { a = (a + PI) % TAU; return (a < 0 ? a + TAU : a) - PI; };
const G = (x, w) => Math.exp(-(x * x) / (w * w));

/** One carved fold across x in [-1,1]: broad rounded crest, pinched valleys. Returns 0..1. */
export const ridge = (x) => { const a = Math.abs(x); return a >= 1 ? 0 : Math.pow(1 - a * a, 0.75) * (1 - 0.15 * a); };

/**
 * A garment surface around the Y axis.
 * spec: { y0, y1, prof:[[y,cx,cz,rx,rz]], folds:{n,amp,seed,top,lean,stagger,from,to}, extra(th,y,r)->d,
 *         hem(th)->y, top(th)->y, a0, a1 (open arc, or fn(y)), thick, sq }
 */
export class Garment {
  constructor(o) {
    this.o = o; this.y0 = o.y0; this.y1 = o.y1;
    // bake profile
    const N = 128; this.N = N; this.T = new Float32Array((N + 1) * 4);
    for (let j = 0; j <= N; j++) this.T.set(table(o.prof, lerp(o.y0, o.y1, j / N)), j * 4);
    const f = o.folds || {};
    const R = rng(f.seed || 1);
    this.f = f; this.folds = [];
    const n = f.n ?? 12, a0 = f.from ?? -PI, a1 = f.to ?? PI;
    // irregular partition of the arc into folds
    const ws = []; let sum = 0; for (let i = 0; i < n; i++) { const w = R.r(0.6, 1.5); ws.push(w); sum += w; }
    let acc = a0;
    for (let i = 0; i < n; i++) {
      const w = (ws[i] / sum) * (a1 - a0);
      this.folds.push({ c: acc + w / 2, w: w / 2, a: R.r(f.amin ?? 0.55, 1.2), st: R.r(0, f.stagger ?? 0.3), ph: R.r(0, 6), sk: R.r(-0.35, 0.35) });
      acc += w;
    }
    this.closed = f.from === undefined;
    this.lod = 0;
  }
  sec(y) {
    const fy = clamp(((y - this.y0) / (this.y1 - this.y0)) * this.N, 0, this.N - 1e-4), j = fy | 0, v = fy - j, T = this.T, c = j * 4;
    return [T[c] + (T[c + 4] - T[c]) * v, T[c + 1] + (T[c + 5] - T[c + 1]) * v, T[c + 2] + (T[c + 6] - T[c + 2]) * v, T[c + 3] + (T[c + 7] - T[c + 3]) * v];
  }
  base(th, y) {
    const [cx, cz, rx, rz] = this.sec(y), s = Math.sin(th), c = Math.cos(th);
    let r = 1 / Math.sqrt((s / rx) ** 2 + (c / rz) ** 2);
    const sq = this.o.sq || 0; if (sq) r = lerp(r, 1 / Math.sqrt(Math.sqrt((s / rx) ** 4 + (c / rz) ** 4)), sq);
    return r;
  }
  /** Angular warp: where fold coordinate th0 ends up at height y. */
  warp(th, y) { const f = this.f, top = f.top ?? this.y1, t = sat((top - y) / (top - this.y0)); return (f.lean ? (typeof f.lean === 'function' ? f.lean(th, t) : f.lean * t) : 0) + (f.wob ?? 0.03) * Math.sin(t * 5 + th * 2 + (f.seed || 0)); }
  /** Fold displacement at unwarped angle th. Returns [d, cavity 0..1]. */
  foldAt(th, y) {
    const f = this.f; if (!f.amp) return [0, 0];
    const top = f.top ?? this.y1, bot = f.bot ?? this.y0, t = (top - y) / (top - bot);
    if (t <= 0) return [0, 0];
    const tt = Math.min(t, 1.2);
    let a = this.closed ? wrapA(th) : th;
    for (const F of this.folds) {
      let x = (a - F.c) / F.w;
      if (this.closed && Math.abs(x) > 1) x = wrapA(a - F.c) / F.w;
      if (x < -1 || x > 1) continue;
      const g = ss(F.st, F.st + (f.rise ?? 0.35), tt) * lerp(f.g0 ?? 0.35, 1, Math.pow(sat(tt), 0.9));
      let k = F.a * g * f.amp;
      if (f.mask) k *= f.mask(th, y, tt);
      const xs = clamp(x + F.sk * (1 - x * x), -1, 1);
      const r = ridge(xs);
      return [(r - 0.45) * k, (1 - r) * sat(k / (f.amp * 0.8))];
    }
    return [0, 0];
  }
  /** Radius and cavity at final angle th. */
  eval(th, y) {
    const w = this.warp(th, y), [d, cav] = this.foldAt(th - w, y);
    let r = this.base(th, y) + d, c = cav;
    if (this.o.extra) { const e = this.o.extra(th, y, r); if (typeof e === 'number') r += e; else { r += e[0]; c = Math.max(c * (e[2] ?? 1), e[1]); } }
    return [r, c];
  }
  pt(th, y, off = 0) { const [cx, cz] = this.sec(y), r = this.eval(th, y)[0] + off; return [cx + Math.sin(th) * r, y, cz + Math.cos(th) * r]; }
  pt0(th, y, off = 0) { const [cx, cz] = this.sec(y), r = this.base(th, y) + off; return [cx + Math.sin(th) * r, y, cz + Math.cos(th) * r]; }

  /** Emit mesh. o: {rows, per (samples per fold), ys:[...], capTop, capBot, lip} */
  emit(b, o = {}) {
    const S = this.o, lod = b.lod;
    const open = S.a0 !== undefined;
    const hem = S.hem || (() => this.y0), top = S.top || (() => this.y1);
    const A0 = (y) => (typeof S.a0 === 'function' ? S.a0(y) : S.a0), A1 = (y) => (typeof S.a1 === 'function' ? S.a1(y) : S.a1);
    // columns in unwarped fold space
    let cols = [];
    const per = o.per ?? b.L(5, 3, 1);
    const aligned = this.folds.length && this.f.amp && !o.cols;
    if (open && aligned) {
      // columns follow fold boundaries, expressed as fraction of the arc at mid height
      const ym = lerp(this.y0, this.y1, 0.4), a0 = A0(ym), a1 = A1(ym);
      const pat = per >= 5 ? [-1, -0.6, -0.15, 0.3, 0.7] : per === 4 ? [-1, -0.55, 0, 0.55] : per === 3 ? [-1, -0.3, 0.4] : per === 2 ? [-1, 0] : [0];
      cols.push(0);
      for (const F of this.folds) for (const x of pat) { const u = (F.c + x * F.w - a0) / (a1 - a0); if (u > 0.012 && u < 0.988) cols.push(u); }
      cols.push(1);
    } else if (!open && aligned) {
      const pat = per >= 6 ? [-1, -0.72, -0.4, 0, 0.4, 0.72] : per === 5 ? [-1, -0.62, -0.22, 0.22, 0.62] : per === 4 ? [-1, -0.55, 0, 0.55] : per === 3 ? [-1, -0.3, 0.35] : per === 2 ? [-1, 0] : [0];
      this.folds.forEach((F, i) => {
        const backSide = Math.abs(F.c) > 2.0 && o.sparseBack !== false;
        const P = backSide && per >= 4 ? [-1, -0.3, 0.4] : backSide && per === 3 ? [-1, 0] : pat;
        if (lod === 2 && i % 2 && this.folds.length > 8) return;
        for (const x of P) cols.push(F.c + x * F.w);
      });
    } else {
      const n = o.cols ?? b.L(48, 20, 8);
      for (let i = 0; i < (open ? n + 1 : n); i++) cols.push(i / n);
    }
    const rows = o.rows ?? b.L(16, 8, 4);
    const vs = o.vs && lod === 0 ? o.vs : Array.from({ length: rows + 1 }, (_, j) => { const t = j / rows; return o.vmap ? o.vmap(t) : t; });
    const nc = cols.length, nr = vs.length;
    const v0 = b.nv, i0 = b.I.length;
    const grid = [];
    const cavK = o.cav ?? 0.55;
    for (let j = 0; j < nr; j++) for (let i = 0; i < nc; i++) {
      let th, y, d, cav;
      if (!open && aligned) {
        const c0 = cols[i]; y = lerp(hem(c0), top(c0), vs[j]);
        th = c0 + this.warp(c0, y);
        [d, cav] = lod === 2 ? [0, 0] : this.foldAt(c0 + 1e-6, y);
        if (lod === 2) d = 0;
      } else if (open) {
        const u = cols[i], ym = lerp(this.y0, this.y1, vs[j]);
        const thm = lerp(A0(ym), A1(ym), u); y = lerp(hem(thm, u), top(thm, u), vs[j]);
        th = lerp(A0(y), A1(y), u);
        let fc = th - this.warp(th, y);
        if (aligned) { const ymid = lerp(this.y0, this.y1, 0.4); fc = lerp(A0(ymid), A1(ymid), u) + 1e-6; }
        [d, cav] = lod === 2 ? [0, 0] : this.foldAt(fc, y);
        if (S.edgeFade !== 0) { const e = ss(0, S.edgeFade ?? 0.06, Math.min(u, 1 - u)); d *= 0.35 + 0.65 * e; }
      } else { th = cols[i] * TAU - PI; y = lerp(hem(th), top(th), vs[j]); if (lod < 2) [d, cav] = this.foldAt(th - this.warp(th, y), y); else [d, cav] = [0, 0]; }
      const [cx, cz] = this.sec(y);
      let r = this.base(th, y) + d * (lod === 1 ? 1.1 : 1);
      if (S.extra) { const e = S.extra(th, y, r); if (typeof e === 'number') r += e; else { r += lod === 2 ? e[0] * 0.5 : e[0]; cav = Math.max(cav * (e[2] ?? 1), e[1]); } }
      const p = [cx + Math.sin(th) * r, y, cz + Math.cos(th) * r];
      const ao = (1 - cav * cavK) * (o.ao ? o.ao(th, y, vs[j]) : 1);
      grid.push([p[0], p[1], p[2], ao, th, cx, cz, r]);
      const vi = b.v(p[0], p[1], p[2], ao);
      b.A[vi * 4 + 2] = (1 - cav) * 0.25; b.A[vi * 4 + 1] = cav * 0.35;
    }
    const ncol = open ? nc - 1 : nc;
    for (let j = 0; j < nr - 1; j++) for (let i = 0; i < ncol; i++) {
      const a = v0 + j * nc + i, c = v0 + j * nc + ((i + 1) % nc);
      if (o.hide) { const p = grid[j * nc + i], q = grid[(j + 1) * nc + ((i + 1) % nc)]; if (o.hide(wrapA(p[4]), p[1]) && o.hide(wrapA(q[4]), q[1])) continue; }
      b.q(a, c, c + nc, a + nc);
    }
    b.smooth(i0, v0);
    const at = (i, j) => grid[j * nc + i];
    const inset = (p, k, dy = 0) => [p[5] + Math.sin(p[4]) * (p[7] - k), p[1] + dy, p[6] + Math.cos(p[4]) * (p[7] - k)];
    // caps / lips
    const lip = (j, up, depth, inward) => {
      const w0 = b.nv, k0 = b.I.length;
      for (let i = 0; i < nc; i++) { const p = at(i, j); b.v(p[0], p[1], p[2], 0.8); const q = inset(p, inward, up ? -depth : depth); b.v(q[0], q[1], q[2], 0.45); }
      for (let i = 0; i < ncol; i++) { const a = w0 + i * 2, c = w0 + ((i + 1) % nc) * 2; if (o.hide && !up) { const p = at(i, j), q = at((i + 1) % nc, j); if (o.hide(wrapA(p[4]), p[1]) && o.hide(wrapA(q[4]), q[1])) continue; } if (up) b.q(a, c, c + 1, a + 1); else b.q(c, a, a + 1, c + 1); }
      b.smooth(k0, w0);
    };
    const cap = (j, up) => {
      const w0 = b.nv, k0 = b.I.length; let cx = 0, cy = 0, cz = 0;
      for (let i = 0; i < nc; i++) { const p = at(i, j); cx += p[0] / nc; cy += p[1] / nc; cz += p[2] / nc; b.v(p[0], p[1], p[2], p[3]); }
      const c = b.v(cx, cy + (up ? o.dome || 0 : 0), cz, up ? 1 : 0.5);
      for (let i = 0; i < ncol; i++) { const a = w0 + i, d = w0 + ((i + 1) % nc); if (up) b.t(a, d, c); else b.t(d, a, c); }
      b.smooth(k0, w0);
    };
    if (o.capTop) cap(nr - 1, true); else if (o.lipTop) lip(nr - 1, true, 0.04, o.lipTop);
    if (o.capBot) cap(0, false); else if (o.lipBot !== 0) lip(0, false, lod ? 0.0 : 0.05, o.lipBot ?? 0.05);
    if (open && o.lining && lod < 2) {
      const w0 = b.nv, k0 = b.I.length, st = lod ? 2 : 3, ci = [], rj = [];
      for (let i = 0; i < nc; i += st) ci.push(i); if (ci[ci.length - 1] !== nc - 1) ci.push(nc - 1);
      for (let j = 0; j < nr; j += 2) { if (vs[j] > o.lining) break; rj.push(j); }
      for (const j of rj) for (const i of ci) { const p = at(i, j), r0 = Math.min(p[7] - 0.01, this.base(p[4], p[1]) - (o.edge ?? 0.03)); b.v(p[5] + Math.sin(p[4]) * r0, p[1] + 0.005, p[6] + Math.cos(p[4]) * r0, 0.5); }
      const W = ci.length;
      for (let j = 0; j < rj.length - 1; j++) for (let i = 0; i < W - 1; i++) { const a = w0 + j * W + i; b.q(a, a + W, a + W + 1, a + 1); }
      b.smooth(k0, w0);
    }
    if (open && o.edge !== 0) {
      const e = o.edge ?? 0.03;
      for (const i of [0, nc - 1]) {
        const w0 = b.nv, k0 = b.I.length;
        for (let j = 0; j < nr; j++) { const p = at(i, j); b.v(p[0], p[1], p[2], 0.85); const q = inset(p, e); b.v(q[0], q[1], q[2], 0.5); }
        for (let j = 0; j < nr - 1; j++) { const a = w0 + j * 2; if (i === 0) b.q(a, a + 2, a + 3, a + 1); else b.q(a + 2, a, a + 1, a + 3); }
        b.smooth(k0, w0);
      }
    }
    return this;
  }
}

/**
 * Swagged over-drape whose rows follow the catenaries, so every fold stays crisp.
 * o: {a0,a1 (angles), top(u)->y, bot(u)->y, n folds, amp, off, sag, lift}
 * u runs 0..1 from a0 to a1.
 */
export function swagDrape(b, g, o) {
  const n = b.lod === 2 ? 1 : b.lod === 1 ? Math.max(2, Math.round(o.n * 0.6)) : o.n;
  const per = b.L(o.per || 5, 3, 2), nu = b.L(o.nu || 14, 8, 5);
  // each fold: tucked crease at the top, swelling belly, rolling under at the bottom
  const prof = per === 5 ? [[0, 0], [0.18, 0.5], [0.45, 0.85], [0.72, 1], [0.9, 0.7]] : per === 4 ? [[0, 0], [0.3, 0.7], [0.68, 1], [0.9, 0.7]] : per === 3 ? [[0, 0], [0.6, 1], [0.88, 0.7]] : [[0, 0.3], [0.5, 0.6]];
  const R = rng(o.seed || 2), F = Array.from({ length: n }, (_, i) => ({ a: R.r(0.6, 1.3), g: R.r(0.7, 1.4) * (0.8 + (0.5 * i) / n), s0: i === 0 ? -1 : R.r(-0.3, 0.25), s1: i === n - 1 ? 2 : R.r(0.75, 1.3), ph: R.r(0, 6), dr: R.r(-1, 1) }));
  const gaps = [0]; for (let i = 0; i < n; i++) gaps.push(gaps[i] + F[i].g);
  const rows = [];
  for (let i = 0; i < n; i++) for (const [f, h] of prof) rows.push([(gaps[i] + f * (gaps[i + 1] - gaps[i])) / gaps[n], h, i]);
  rows.push([1, 0.75, n - 1]);
  const P = (u, v, h, i = n - 1) => {
    const f = F[i];
    const vv = clamp(v + 0.05 * f.dr * Math.sin(PI * v) * Math.sin(PI * u + f.ph) + 0.04 * Math.sin(PI * v) * (u - 0.5) * (o.skew || 0), 0, 1);
    const th = lerp(typeof o.a0 === 'function' ? o.a0(vv) : o.a0, typeof o.a1 === 'function' ? o.a1(vv) : o.a1, u);
    const y = lerp(o.top(u), o.bot(u), vv);
    const env = (o.env ? o.env(u, vv) : 0.35 + 0.65 * Math.pow(Math.sin(PI * clamp(u, 0, 1)), 0.6));
    const life = v >= 1 ? 1 : ss(f.s0, f.s0 + 0.3, u) * ss(f.s1, f.s1 - 0.3, u);
    const hh = lerp(0.45, h * f.a, 0.25 + 0.75 * life);
    const off = (o.off ?? 0.02) + (o.lift ? o.lift(u, vv) : 0) + hh * o.amp * env;
    const p = g.pt0(th, y, off);
    return [p[0], p[1], p[2], 1 - 0.55 * (1 - Math.min(1, hh * 1.2)) * env, th];
  };
  const v0 = b.grid(nu, rows.length - 1, (u, v, i, j) => P(u, rows[j][0], rows[j][1], rows[j][2]), { flip: true });
  for (let j = 0; j < rows.length; j++) for (let i = 0; i <= nu; i++) b.A[(v0 + j * (nu + 1) + i) * 4 + 1] = (1 - Math.min(1, rows[j][1])) * 0.3;
  // thickness at the free edges
  const edge = (pts, inward) => {
    const w0 = b.nv, k0 = b.I.length;
    for (const p of pts) { b.v(p[0], p[1], p[2], 0.8); b.v(p[0] - Math.sin(p[4]) * inward, p[1], p[2] - Math.cos(p[4]) * inward, 0.5); }
    for (let i = 0; i < pts.length - 1; i++) { const a = w0 + i * 2; b.q(a, a + 2, a + 3, a + 1); }
    return [w0, k0];
  };
  const fin = ([w0, k0], dir) => { b.face(k0, b.F.d(dir)); b.smooth(k0, w0); };
  const dep = (o.off ?? 0.02) + 0.03;
  const botE = [], topE = [], lE = [], rE = [];
  for (let i = 0; i <= nu; i++) { botE.push(P(i / nu, 1, 0.75)); topE.push(P(i / nu, 0, 0, 0)); }
  for (const [v, h, i] of rows) { lE.push(P(0, v, h, i)); rE.push(P(1, v, h, i)); }
  fin(edge(botE, dep), [0, -1, 0]);
  if (o.topEdge !== false) fin(edge(topE, dep), [0, 1, 0]);
  const tl = lE[0][4], tr = rE[0][4];
  fin(edge(lE, dep), [-Math.cos(tl), 0, Math.sin(tl)]);
  fin(edge(rE, dep), [Math.cos(tr), 0, -Math.sin(tr)]);
}

export const combine = (...fs) => (th, y, r) => {
  let d = 0, c = 0, k = 1;
  for (const f of fs) { if (!f) continue; const e = f(th, y, r + d); if (typeof e === 'number') d += e; else { d += e[0]; c = Math.max(c, e[1]); k = Math.min(k, e[2] ?? 1); } }
  return [d, c, k];
};
export const bump = (th0, y0, wt, wy, amp) => (th, y) => amp * G(wrapA(th - th0), wt) * G(y - y0, wy);

/**
 * Sleeve / limb sweep. keys [[x,y,z,r]]. o:{folds, famp, twist, cuff}
 */
export function sleeve(b, keys, o = {}) {
  const n = o.n || b.L(10, 5, 3), seg = o.seg || b.L(12, 7, 5);
  const pts = resample(keys, n);
  const nf = o.folds ?? 4, fa = o.famp ?? 0.1, seed = o.seed || 0;
  const v0 = b.nv, i0 = b.I.length;
  let S = null; const frames = [];
  for (let j = 0; j <= n; j++) {
    const T = norm(sub(pts[Math.min(n, j + 1)], pts[Math.max(0, j - 1)]));
    if (!S) { const h = Math.abs(T[1]) < 0.9 ? [0, 1, 0] : [0, 0, 1]; S = norm(cross(h, T)); } else S = ortho(S, T);
    frames.push([T, S, cross(T, S)]);
  }
  const ring = (j, scale, push, dark) => {
    const t = j / n, p = pts[j], [T, Sx, U] = frames[j], r = p[3] * scale;
    for (let i = 0; i < seg; i++) {
      const a = (i / seg) * TAU, c = Math.cos(a), s = Math.sin(a);
      // spiral drag folds plus compression wrinkles near the elbow
      const fl = b.lod === 2 || dark ? 0.6 : Math.sqrt(0.5 + 0.5 * Math.sin(a * nf + t * (o.twist ?? 6) + seed + Math.sin(t * 9 + a) * 0.8));
      const rr = r * (1 + fa * (fl - 0.6) * 2);
      const sag = (o.sag || 0) * t * t;
      const dx = Sx[0] * c + U[0] * s, dy = Sx[1] * c + U[1] * s, dz = Sx[2] * c + U[2] * s;
      b.v(p[0] + dx * rr + T[0] * push, p[1] + dy * rr + T[1] * push - sag * Math.max(0, -dy), p[2] + dz * rr + T[2] * push, dark ? dark : (0.72 + 0.28 * fl) * (o.ao ? o.ao(t) : 1));
    }
  };
  for (let j = 0; j <= n; j++) ring(j, 1, 0);
  let rows = n;
  if (o.cuff !== false && b.lod < 2) { ring(n, 0.8, -0.004, 0.6); ring(n, 0.55, -pts[n][3] * 0.8, 0.35); rows += 2; }
  for (let j = 0; j < rows; j++) for (let i = 0; i < seg; i++) { const a = v0 + j * seg + i, c = v0 + j * seg + ((i + 1) % seg); b.q(a, c, c + seg, a + seg); }
  if (o.cap !== false) { const last = v0 + rows * seg; const [T] = frames[n]; const p = mad(pts[n], T, rows > n ? -pts[n][3] * 0.8 : 0); const c = b.v(p[0], p[1] - (o.sag || 0) * 0.3, p[2], 0.35); for (let i = 0; i < seg; i++) b.t(last + i, last + ((i + 1) % seg), c); }
  b.smooth(i0, v0);
}

/** Pendant of cloth hanging beneath a forearm from a (elbow side) to c (wrist side). */
export function pendant(b, a, c, drop, o = {}) {
  const D = sub(c, a); D[1] = 0; const L = len(D) || 0.1, T = mul(D, 1 / L), S = [-T[2], 0, T[0]];
  const nf = o.n || 3, w = o.w ?? 0.045, seg = b.L(nf * 4, 8, 4), rows = b.L(4, 3, 1), seed = o.seed || 0;
  const ext = o.ext ?? 0.03;
  b.grid(seg, rows, (u, v) => {
    const an = u * TAU, cu = Math.cos(an), su = Math.sin(an); // cu along forearm (+1 at wrist)
    const along = 0.5 + 0.5 * cu;
    const lenAt = drop * lerp(o.back ?? 0.3, 1, Math.pow(Math.sin(along * PI * 0.62) / 0.93, 1.2));
    const top = mix(a, c, along);
    const g = b.lod === 2 ? 0.6 : Math.sqrt(0.5 + 0.5 * Math.cos(along * nf * TAU + seed + v));
    const half = lerp(w, w * 0.8, v) * (0.7 + 0.7 * (g - 0.3) * (0.3 + 0.7 * v) + 0.15);
    const stretch = (L / 2 + ext * v) * (1 - 0.3 * v * v * (o.taper ?? 1));
    const mid = mad(mix(a, c, 0.5), T, (o.shift ?? 0.02) * v);
    const fall = v * lenAt + (v > 0.99 ? 0.02 * g : 0);
    const y = top[1] - fall;
    const bulge = 1 + 0.25 * Math.sin(PI * Math.min(1, v * 1.2));
    return [mid[0] + T[0] * cu * stretch + S[0] * su * half * bulge, y, mid[2] + T[2] * cu * stretch + S[2] * su * half * bulge, (0.6 + 0.4 * g) * lerp(0.8, 1, v)];
  }, { wrap: true, inside: [lerp(a[0], c[0], 0.5), lerp(a[1], c[1], 0.5) - drop * 0.4, lerp(a[2], c[2], 0.5)] });
  // close the bottom
  const v0 = b.nv - seg, i0 = b.I.length, w0 = b.nv; let cx = 0, cy = 0, cz = 0;
  for (let i = 0; i < seg; i++) { cx += b.P[(v0 + i) * 3] / seg; cy += b.P[(v0 + i) * 3 + 1] / seg; cz += b.P[(v0 + i) * 3 + 2] / seg; }
  for (let i = 0; i < seg; i++) { b.P.push(b.P[(v0 + i) * 3], b.P[(v0 + i) * 3 + 1], b.P[(v0 + i) * 3 + 2]); b.N.push(0, 0, 0); b.A.push(0.6, 0, 0, 0); }
  b.P.push(cx, cy + 0.03, cz); b.N.push(0, 0, 0); b.A.push(0.4, 0, 0, 0);
  for (let i = 0; i < seg; i++) b.t(w0 + i, w0 + ((i + 1) % seg), w0 + seg);
  b.face(i0, [0, -1, 0]); b.smooth(i0, w0);
}

/** Simple carved hand (parametric). */
export function pHand(b, a, dir, palm, u, o = {}) {
  const D = norm(dir), N = ortho(palm, D), S = cross(D, N), curl = o.curl ?? 0.25, th = o.thumb ?? 1;
  const P = (f, sd, n) => [0, 1, 2].map((i) => a[i] + (D[i] * f + S[i] * sd + N[i] * n) * u);
  const c1 = curl, c2 = curl * 2.2;
  const k1 = [0.55 + Math.cos(c1) * 0.25, Math.sin(c1) * 0.25], k2 = [k1[0] + Math.cos(c2) * 0.22, k1[1] + Math.sin(c2) * 0.22];
  const K = [[...P(-0.3, 0, 0), 0.15 * u, 0.12 * u], [...P(0.05, 0, 0), 0.17 * u, 0.11 * u], [...P(0.3, 0, 0), 0.24 * u, 0.1 * u], [...P(0.55, 0, 0), 0.24 * u, 0.085 * u], [...P(k1[0], 0, k1[1]), 0.21 * u, 0.07 * u], [...P(k2[0], 0, k2[1]), 0.14 * u, 0.05 * u]];
  const seg = b.L(10, 5, 4);
  b.sweep(b.lod ? [K[0], K[2], K[4], K[5]] : K, { n: b.L(6, 3, 2), seg, side: S, fixed: true, capK: 0.4,
    sec: b.lod ? undefined : (ang, t) => { const c = Math.cos(ang), s = Math.sin(ang); const g = t > 0.5 ? 0.5 + 0.5 * Math.cos(c * PI * 4) : 1; const sq = Math.sign(s) * Math.pow(Math.abs(s), 0.7); return [c, sq * (0.8 + 0.25 * g), 0.7 + 0.3 * g]; } });
  if (b.lod < 2) b.sweep([[...P(0.12, th * 0.16, 0.03), 0.09 * u], [...P(0.35, th * 0.3, 0.1), 0.075 * u], [...P(0.55, th * 0.3, 0.14 + curl * 0.12), 0.055 * u]], { n: b.L(3, 1, 1), seg: b.L(6, 4, 3) });
}
/** Fist around a rod at c with axis A; `from` is the wrist side point. */
export function pFist(b, c, A, from, u, rod = 0.02) {
  A = norm(A); const D = ortho(sub(c, from), A), S = cross(A, D);
  const P = (f, h, s) => [0, 1, 2].map((i) => c[i] + D[i] * f + A[i] * h + S[i] * s);
  const R = rod + 0.07 * u;
  // wrist + back of hand
  b.sweep([[...from, 0.15 * u, 0.13 * u], [...P(-R - 0.12 * u, 0, 0.06 * u), 0.2 * u, 0.13 * u], [...P(-R * 0.3, 0, R), 0.25 * u, 0.11 * u], [...P(R * 0.8, 0, R * 0.6), 0.24 * u, 0.09 * u]], { n: b.L(5, 2, 1), seg: b.L(8, 5, 4), side: A, fixed: true });
  if (b.lod === 2) { b.ball(c, 0.25 * u, 5); return; }
  // curled fingers as one grooved band
  const K = [];
  for (let i = 0; i <= 6; i++) { const a = lerp(1.9, -2.3, i / 6); K.push([...P(Math.cos(a) * R, 0, Math.sin(a) * R), 0.24 * u, 0.085 * u]); }
  b.sweep(K, { n: b.L(5, 3, 2), seg: b.L(10, 5, 4), side: A, fixed: true, capK: 0.2,
    sec: b.lod ? undefined : (ang) => { const c = Math.cos(ang), s = Math.sin(ang), g = 0.5 + 0.5 * Math.cos(c * PI * 4 + PI); return [c, Math.sign(s) * Math.pow(Math.abs(s), 0.6) * (0.75 + 0.3 * g), 0.65 + 0.35 * g]; } });
  if (b.lod === 0) b.sweep([[...P(-R - 0.1 * u, 0.15 * u, 0), 0.09 * u], [...P(-R * 0.9, 0.27 * u, -R * 0.7), 0.08 * u], [...P(R * 0.3, 0.27 * u, -R), 0.06 * u]], { n: 3, seg: 6 });
}
