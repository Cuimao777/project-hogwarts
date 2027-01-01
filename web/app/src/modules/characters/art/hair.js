// Hair styles and beards built from a scalp shell and sculpted clumps.
import { sstep, gauss, mix, sat, clamp, curve, norm, sub, cross, dot, add, mad, mul, len, lerp3, PI, TAU, noise3, makeRng, spline } from './util.js';
import { B, S, K } from './rig.js';
import { F_HEAD, F_HATCLIP } from './mesher.js';
import { HC, skull, headPoint, faceMorph, MOUTH_Y } from './head.js';

const W = (p) => [HC[0] + p[0], HC[1] + p[1], HC[2] + p[2]];
const wrapA = (a) => { a = (a + PI) % TAU; if (a < 0) a += TAU; return a - PI; };

const SC = [0, 0.012, -0.008];

// Ellipsoidal proxy fitted to the skull, much more robust for hair flow.
function ell(th, el, off, out = [0, 0, 0]) {
  const ce = Math.cos(el), se = Math.sin(el);
  const dx = Math.sin(th) * ce, dz = Math.cos(th) * ce;
  const rx = 0.0745, ry = se > 0 ? 0.108 : 0.125, rzF = 0.097, rzB = 0.101;
  const rz = mix(rzB, rzF, sstep(-0.3, 0.3, dz));
  // squarer toward the face
  out[0] = dx * (rx + off); out[1] = SC[1] + se * (ry + off); out[2] = SC[2] + dz * (rz + off);
  return out;
}
/** scalp point that never sinks inside the true skull */
function sp(th, el, off, fem = 0) {
  const p = ell(th, el, off);
  if (p[1] < 0.116 && p[1] > -0.11) {
    const q = skull(Math.atan2(p[0], p[2] - 0.0), p[1], fem);
    const rq = Math.hypot(q[0], q[2] - SC[2]), rp = Math.hypot(p[0], p[2] - SC[2]);
    const need = rq + off;
    if (rp < need && rp > 1e-5) { const k = need / rp; p[0] *= k; p[2] = SC[2] + (p[2] - SC[2]) * k; }
  }
  return p;
}
const outward = (p) => norm([p[0] / 0.075, (p[1] - SC[1]) / 0.11, (p[2] - SC[2]) / 0.1]);

// default hairline elevation by |azimuth|
const hairlineM = curve([[0, 0.47], [0.4, 0.47], [0.75, 0.36], [1.1, 0.14], [1.28, -0.14], [1.40, -0.12], [1.52, 0.08], [1.8, 0.04], [2.1, -0.35], [2.5, -0.62], [PI, -0.68]]);
const hairlineF = curve([[0, 0.46], [0.4, 0.44], [0.75, 0.32], [1.1, 0.10], [1.28, -0.12], [1.42, -0.06], [1.55, 0.06], [1.85, -0.03], [2.15, -0.42], [2.5, -0.66], [PI, -0.72]]);

class Hair {
  constructor(P, fem, seed) {
    this.P = P; this.fem = fem; this.lod = P.lod; this.R = makeRng(seed); this.W = makeRng(seed + 101); this.wisps = P.lod === 0 ? 1 : 0; this.nWisp = 0;
    this.line = fem ? hairlineF : hairlineM;
    this.hang = 0; // >0 enables secondary bones below the head
    P.mat(S.hair, K.hair, -1, 0).flag(F_HATCLIP);
    P.bind((w, x, y, z, o) => this.weights(w, x - HC[0], y - HC[1], z - HC[2], o));
  }
  weights(w, x, y, z, o) {
    if (!this.hang) { w.add(B.head, 1); return; }
    const a = sstep(this.hangStart ?? -0.06, (this.hangStart ?? -0.06) - 0.12, y) * (o.hw ?? 1);
    const b = sstep(-0.17, -0.30, y);
    // long hair resting on the back partly follows the chest
    const ch = (this.chestFollow ?? 0.5) * sstep(-0.10, -0.24, y) * a;
    w.add(B.head, 1 - a).add(B.hairA, a * (1 - b) * (1 - ch)).add(B.hairB, a * b * (1 - ch)).add(B.chest, ch);
  }
  /** Base shell over the scalp. vol(th, el, t) -> thickness */
  cap(vol, o = {}) {
    const P = this.P, nu = P.r(36, 12, 8, 5), nv = P.r(14, 5, 3, 2);
    this.capVol = typeof vol === 'function' ? vol : () => vol; this.capLine = o.line || this.line; this.curly = o.curl || 0;
    const line = o.line || this.line;
    const R = this.R, ph = R() * 9;
    P.patch(nu, nv, (s, t, v) => {
      const th = s * TAU + PI, a = Math.abs(wrapA(th));
      let e0 = line(a) + (o.drop ? o.drop(wrapA(th)) : 0);
      if (this.lod === 0) e0 += (noise3(Math.cos(th) * 3 + ph, Math.sin(th) * 3, 0) - 0.5) * 0.03 - (o.hard ? 0 : 0.03);
      const el = mix(e0, PI / 2, Math.pow(t, this.lod === 0 ? 1.15 : 0.9));
      let th_ = typeof vol === 'function' ? vol(wrapA(th), el, t) : vol;
      th_ *= mix(this.lod === 0 ? Math.min(o.edge ?? 0.1, 0.15) : o.edge ?? 0.1, 1, sstep(0, 0.35, t));
      let bump = 0;
      if (o.bump && this.lod < 2) bump = o.bump(th, el, t);
      if (this.lod === 0 && !o.curl && !o.flow) bump += 0.0016 * Math.sin(th * 11 + ph) * sstep(0.05, 0.4, t) * sstep(1, 0.7, t);
      const p = t >= 1 ? [0, SC[1] + 0.108 + th_ + bump, SC[2]] : sp(th, el, th_ + bump - (t === 0 ? 0.004 : 0), this.fem);
      v.p = W(p);
      // strands flow from the crown (or a parting) downward
      const fl = o.flow ? o.flow(wrapA(th), el, p) : [wrapA(th) * 0.09, (PI / 2 - el) * 0.11];
      v.u = fl[0]; v.v = fl[1];
      if (o.flow && this.lod === 0 && t < 1) {
        // the sheen follows the combed direction
        const e = 0.06, A1 = sp(th + e, el, th_, this.fem), A2 = sp(th, el + e, th_, this.fem);
        const g1 = o.flow(wrapA(th + e), el, A1)[1] - fl[1], g2 = o.flow(wrapA(th), el + e, A2)[1] - fl[1];
        const d1 = sub(A1, p), d2 = sub(A2, p);
        const g = add(mul(d1, g1 / Math.max(dot(d1, d1), 1e-8)), mul(d2, g2 / Math.max(dot(d2, d2), 1e-8)));
        // one consistent direction across a parting, or the shifted highlight breaks along it
        if (len(g) > 1e-3) v.t = norm((o.side ? g[0] : -g[2]) < 0 ? mul(g, -1) : g);
      }
      v.cav = sat(0.40 + bump * 30 + (o.cav || 0)); v.ao = mix(this.lod === 0 ? 0.92 : 0.8, 1, sstep(0, 0.5, t)) * (o.ao ?? 1);
      v.a = o.hard ? 0 : this.lod === 0 ? 1 - sat(t / 0.17) : 1 - sstep(0.0, 0.12, t); // soft hairline
      v.hw = 0; v.b = o.curl || 0;
    }, { wrap: true, autoUV: false, tanV: true, poles: [1] });
  }
  /**
   * A clump along points (head-local). w = half width, th = half thickness.
   * o.taper, o.up reference, o.wav
   */
  lock(pts, w, th, o = {}) {
    const P = this.P;
    const n = o.n ?? P.r(7, 4, 3, 2), seg = o.seg ?? P.r(5, 4, 3, 3);
    const R = o.wisp ? this.W : this.R, uo = R(), shade = o.shade ?? R.range(0.88, 1.1);
    // slimmer, more pointed clumps up close
    if (this.lod === 0 && !o.solid && !o.wisp && (o.soft ?? 0.6) > 0.25) { th *= 0.8; w *= 0.92; }
    let L = 0; for (let i = 1; i < pts.length; i++) L += len(sub(pts[i], pts[i - 1]));
    const path = (t) => spline(pts, t);
    const taper = this.lod === 0 && !o.solid ? Math.max(o.taper ?? 0.75, 0.8) : o.taper ?? 0.75, root = o.root ?? 0.6;
    const prof = (t) => mix(root, 1, sstep(0, 0.25, t)) * (1 - taper * Math.pow(sstep(o.taperStart ?? 0.45, 1, t), 1.3)) * (t >= 1 ? (o.blunt ? 0.7 : 0.08) : 1);
    const flat = (this.lod >= 2 && !o.solid) || !!o.wisp;
    const segs = flat ? 1 : seg;
    const C = [], N = [], T = [], Bn = [];
    for (let j = 0; j <= n; j++) C.push(path(j / n));
    for (let j = 0; j <= n; j++) {
      const tg = norm(sub(C[Math.min(n, j + 1)], C[Math.max(0, j - 1)]));
      let up = o.up ? o.up(C[j], j / n) : (C[j][1] < -0.08 ? norm([C[j][0], 0, C[j][2] - SC[2] + 1e-4]) : outward(C[j]));
      let b = cross(tg, up); if (len(b) < 1e-4) b = j ? Bn[j - 1] : [1, 0, 0];
      b = norm(b);
      if (j && dot(b, Bn[j - 1]) < 0) b = mul(b, -1);
      T.push(tg); Bn.push(b); N.push(cross(b, tg));
    }
    // winding: s along b then n. pos = b*cos + n*sin ; d/ds at 0 = +n ; cross(n, tg) =?= b
    const flip = dot(cross(N[0], T[0]), Bn[0]) < 0;
    P.patch(segs, n, (s, t, v) => {
      const j = v.j, k = prof(t) * (o.prof ? o.prof(t) : 1);
      let cx, cy;
      if (flat) { cx = (s * 2 - 1) * w * k * 1.1; cy = 0; }
      else { const a = s * TAU + (seg === 4 ? PI / 4 : PI / 2 / seg * 0); cx = Math.cos(a) * w * k; cy = Math.sin(a) * th * k * (Math.sin(a) < 0 ? 0.6 : 1); }
      const p = [C[j][0] + Bn[j][0] * cx + N[j][0] * cy, C[j][1] + Bn[j][1] * cx + N[j][1] * cy, C[j][2] + Bn[j][2] * cx + N[j][2] * cy];
      v.p = W(p); v.t = T[j];
      v.u = uo + cx; v.v = t * L + uo;
      const outer = flat ? 1 : Math.sin(s * TAU);
      v.cav = o.wisp ? mix(0.5, 0.75, t) : sat(mix(0.34, 0.7, t) + outer * 0.14 - 0.08);
      v.ao = mix(o.ao0 ?? 0.75, 1, sstep(0, 0.5, t)) * (outer < -0.1 ? 0.75 : 1);
      v.shade = shade; v.hw = o.hw ?? 1;
      // soften normals toward the scalp normal for a cohesive mass
      if (flat || o.soft !== 0) v.n = norm(lerp3(N[j], outward(C[j]), C[j][1] < -0.1 ? 0 : 0.5));
    }, { wrap: !flat, autoUV: false, flip: flat ? dot(cross(Bn[0], T[0]), N[0]) < 0 : flip, nBlend: flat ? 1 : (o.soft ?? 0.55) });
    // loose strands peel away from the clump and run past its tip
    if (this.wisps && !o.wisp && !o.solid && !o.nowisp && L > 0.08 && this.nWisp < 40 && (o.soft ?? 0.6) > 0.25) {
      const Q = this.W, cnt = (o.soft ?? 0.6) > 0.8 ? (Q() < 0.25 ? 1 : 0) : Q() < 0.8 ? 1 : 0;
      for (let i = 0; i < cnt; i++) {
        this.nWisp++;
        const sd = Q.sym(), t0 = Q.range(0.25, 0.55), ext = Q.range(0.03, 0.10) * Math.min(1, 0.15 / L + 0.3), lift = Q.range(0.001, 0.004) * (this.fly ?? 1), drift = Q.sym() * 0.5;
        const q = [];
        for (let j = 0; j <= 4; j++) {
          const u = j / 4, t = mix(t0, 1 + ext, u), tc = Math.min(t, 1), jj = Math.min(n, Math.round(tc * n));
          let c = path(tc);
          if (t > 1) { c = mad(c, T[n], (t - 1) * L); c[1] -= (t - 1) * L * 0.5; }
          c = mad(c, Bn[jj], (sd * 0.7 + drift * u * u) * w);
          c = mad(c, N[jj], th * 0.9 + lift * Math.sin(u * PI * 0.8));
          q.push(c);
        }
        this.lock(q, Q.range(0.004, 0.007) * Math.min(1.5, 0.6 + w * 25), 0.001, { wisp: true, n: 5, taper: 0.95, taperStart: 0.3, root: 0.8, hw: o.hw, up: (c) => (o.up ? o.up(c, 0.7) : N[Math.min(n, Math.round(n * 0.7))]), shade: shade * Q.range(0.95, 1.1), ao0: 0.9 });
      }
    }
  }
  /** lock following the scalp through [th, el, off] keys, optionally continuing with free points */
  flow(keys, w, th, o = {}) {
    const pts = keys.map((k) => (k.free ? k.free : sp(k[0], k[1], k[2], this.fem)));
    this.lock(pts, w, th, o);
  }
  count(a, b, c = 0, d = 0) { return [Math.round(a * 0.82), Math.round(b * 0.6), c, d][this.lod]; }
}

const F = (x, y, z) => ({ free: [x, y, z] });

/** Curtain of hair falling from the head: underlayer for bobs and long hair. */
function curtain(H, o) {
  const P = H.P, nu = P.r(40, 14, 8, 5), nv = P.r(11, 6, 3, 2);
  const a0 = o.a0 ?? 0.9, lenY = o.len, vol = o.vol ?? 0.018;
  const R = makeRng(o.seed || 3), ph = R() * 6;
  const nCl = o.clumps ?? 16;
  P.patch(nu, nv, (s, t, v) => {
    const th = mix(a0, TAU - a0, s), wa = wrapA(th);
    const L = typeof lenY === 'function' ? lenY(Math.abs(wa), wa) : lenY;
    const top = sp(th, 0.25, vol, H.fem);
    let rag = (H.lod < 2 ? (Math.sin(th * nCl + ph) * 0.5 + Math.sin(th * nCl * 2.3 + ph * 2) * 0.3) * (o.rag ?? 0.015) : 0);
    // up close the underlayer ends in separate points, tucked behind the outer locks
    if (H.lod === 0) rag = rag * 1.3 + 0.012 + (v.i % 2 ? 0.012 + 0.008 * Math.max(0, o.rag ?? 0.015) * 40 : -0.002) * (0.6 + 0.4 * Math.sin(v.i * 2.7 + ph));
    const yEnd = L + rag;
    const y = mix(top[1], yEnd, t);
    let p;
    const eq = sp(th, -0.05, vol, H.fem);
    if (y > eq[1]) { const el = Math.asin(clamp((y - SC[1]) / (0.108 + vol), -1, 1)); p = sp(th, el, vol, H.fem); }
    else {
      const d = eq[1] - y;
      const k = 1 + ((o.flare ?? 0.05) * sstep(0, 0.25, d)) - (o.tuck ?? 0) * sstep(Math.max(0, eq[1] - yEnd - 0.06), eq[1] - yEnd, d);
      let x = eq[0] * k, z = SC[2] + (eq[2] - SC[2]) * k;
      // fall behind / onto the shoulders
      const backW = sstep(1.3, 2.2, Math.abs(wa));
      const sh = sstep(-0.10, -0.20, y);
      z -= sh * backW * (o.back ?? 0.045);
      z -= sh * (1 - backW) * (o.sideBack ?? 0.0);
      x *= 1 + sh * (o.spread ?? 0.25) * (1 - backW * 0.5);
      if (o.wave) { const wv = Math.sin(d * 38 + th * 3 + ph) * o.wave * sstep(0, 0.08, d); x += Math.sin(th) * wv; z += Math.cos(th) * wv; }
      p = [x, y, z];
    }
    let cl = 0;
    if (H.lod < 3) { cl = Math.sin(th * nCl * 1.0 + ph + Math.sin(t * 4 + th) * 0.6) ; if (H.lod === 0) cl = cl * 0.8 + 0.35 * Math.sin(th * nCl * 1.7 + ph * 3); const amp = (o.clumpAmp ?? 0.006) * (H.lod === 0 ? 1.4 : 1) * sstep(0.05, 0.4, t) * (H.lod === 2 ? 0.5 : 1); p[0] += Math.sin(th) * cl * amp; p[2] += Math.cos(th) * cl * amp; }
    // round off the front edges inward
    const edge = sstep(0.08, 0, Math.min(s, 1 - s)) * sstep(0.2, 0.6, t);
    p[0] -= Math.sin(th) * edge * 0.012; p[2] -= Math.cos(th) * edge * 0.012;
    v.p = W(p); v.u = th * 0.09; v.v = t * (top[1] - yEnd) + 0.1;
    v.cav = sat((H.lod === 0 ? 0.38 : 0.45) + cl * 0.3); v.ao = mix(0.95, 0.8, t) * (1 - edge * 0.2); v.hw = 1;
    v.sway = 0;
  }, { autoUV: false, tanV: true, flip: true });
}

// locks layered over a curtain
function curtainLocks(H, n, o) {
  const R = H.R, a0 = o.a0 ?? 0.9, vol = o.vol ?? 0.018;
  for (let i = 0; i < n; i++) {
    const th = mix(a0 + 0.05, TAU - a0 - 0.05, (i + R.range(0.2, 0.8)) / n), wa = Math.abs(wrapA(th));
    const L = (typeof o.len === 'function' ? o.len(wa, wrapA(th)) : o.len) + (H.lod === 0 ? R.range(-0.03, 0.025) : R.range(-0.02, 0.015));
    const eq = sp(th, -0.05, vol, H.fem);
    const pts = [sp(th + (o.sweep || 0) * 0.3, 0.9, vol * 0.7, H.fem), sp(th, 0.4, vol + 0.002, H.fem), sp(th, -0.05, vol + 0.004, H.fem)];
    const steps = 4, ph = R() * 6;
    for (let j = 1; j <= steps; j++) {
      const d = ((eq[1] - L) * j) / steps, y = eq[1] - d;
      const k = 1 + (o.flare ?? 0.05) * sstep(0, 0.25, d) - (o.tuck ?? 0) * sstep(Math.max(0, eq[1] - L - 0.06), eq[1] - L, d);
      let x = eq[0] * k, z = SC[2] + (eq[2] - SC[2]) * k;
      const backW = sstep(1.3, 2.2, wa), sh = sstep(-0.10, -0.20, y);
      z -= sh * backW * (o.back ?? 0.045) + sh * (1 - backW) * (o.sideBack ?? 0);
      x *= 1 + sh * (o.spread ?? 0.25) * (1 - backW * 0.5);
      const out = 0.006 + (o.wave ? Math.sin(d * 38 + ph) * o.wave * 1.3 : 0) + ((o.flick || 0) + (H.lod === 0 ? 0.006 * Math.sin(ph * 3) : 0)) * sstep(0.6, 1, j / steps);
      const side = (o.wave ? Math.cos(d * 30 + ph) * o.wave : 0) + (H.lod === 0 ? Math.sin(ph * 5) * 0.012 * (j / steps) : 0);
      pts.push([x + Math.sin(th) * out + Math.cos(th) * side, y, z + Math.cos(th) * out - Math.sin(th) * side]);
    }
    H.lock(pts, (o.w ?? 0.02) * R.range(H.lod ? 0.8 : 0.65, 1.25), o.th ?? 0.008, { n: H.P.r(10, 6, 4), taper: o.taper ?? 0.8, taperStart: H.lod ? 0.6 : 0.55, root: 0.5 });
  }
}

function fringe(H, n, o = {}) {
  const R = H.R;
  for (let i = 0; i < n; i++) {
    const f = n === 1 ? 0.5 : i / (n - 1);
    const th1 = mix(-(o.span ?? 0.75), o.span ?? 0.75, f) + R.sym() * 0.06;
    const sweep = o.sweep ?? 0;
    const th0 = (o.from ?? 0) + (th1 - (o.from ?? 0)) * 0.3;
    const end = (o.end ?? 0.2) + R.sym() * (o.jit ?? 0.05) * (H.lod ? 1 : 1.5) + (o.endFn ? o.endFn(th1) : 0);
    const vol = o.vol ?? 0.016;
    H.flow([[th0 - sweep * 0.5 + (o.back || 0), 1.25, vol * 0.8], [mix(th0, th1, 0.5) - sweep * 0.4, 0.85, vol + 0.006], [th1 - sweep * 0.1, 0.52, vol + (o.lift ?? 0.008)], [th1 + sweep * 0.25, end, vol * 0.8 + (o.out ?? 0.004)]],
      (o.w ?? 0.017) * R.range(0.8, 1.2), o.th ?? 0.007, { n: H.P.r(7, 4, 3), taper: o.taper ?? 0.85, hw: 0 });
  }
}

/** generic short-hair locks radiating from the crown whorl */
function crownLocks(H, n, o = {}) {
  const R = H.R, vol = o.vol ?? 0.012;
  for (let i = 0; i < n; i++) {
    const th = (i / n) * TAU + R.sym() * 0.2, a = Math.abs(wrapA(th));
    if (o.skipFront && a < o.skipFront) continue;
    const end = H.line(a) + (o.over ?? 0.0) + R.sym() * (H.lod ? 0.06 : 0.09) + (a < 0.9 ? (o.frontLift ?? 0) : 0);
    const sw = (o.swirl ?? 0.3) + R.sym() * (o.mess ?? 0.1);
    const st = o.start ?? 1.35;
    const lift = (o.lift ?? 0.004) * R.range(0.5, 1.5) + (H.lod ? 0 : 0.002);
    const e1 = mix(st, end, 0.4), e2 = mix(st, end, 0.75);
    const v = typeof vol === 'function' ? vol : () => vol;
    H.flow([[th - sw, st, v(th, st) * 0.8], [th - sw * 0.5, e1, v(th, e1) + lift], [th - sw * 0.15, e2, v(th, e2) + lift], [th + sw * 0.1, end, v(th, end) * 0.7 + (o.out ?? 0.003) * R.range(0.3, 1.6)]],
      (o.w ?? 0.018) * R.range(0.75, 1.25), o.th ?? 0.007, { n: H.P.r(6, 4, 3), taper: o.taper ?? 0.85, hw: 0 });
  }
}

function curls(H, n, o = {}) {
  const R = H.R, vol = o.vol ?? 0.03;
  for (let i = 0; i < n; i++) {
    // fibonacci-ish distribution over the cap
    const u = (i + 0.5) / n, th = i * 2.39996 + R() * 0.3, a = Math.abs(wrapA(th));
    const lo = (o.line ? o.line(a) : H.line(a)) + (o.over ?? 0);
    const el = mix(1.45, lo, Math.sqrt(u) * 0.98 + 0.02);
    const vv = typeof vol === 'function' ? vol(wrapA(th), el) : vol;
    const c = sp(th, el, vv, H.fem), nr = outward(c);
    const r = (o.r ?? 0.02) * R.range(0.7, 1.25);
    let t1 = norm(cross(nr, [R.sym(), R.sym(), R.sym()])); const t2 = cross(t1, nr);
    const shade = R.range(0.9, 1.08), uo = R();
    const cc = mad(c, nr, -r * 0.3);
    H.P.blob(W(cc), [r * 1.15, r * 0.8, r], { seg: H.P.r(6, 5, 4), rings: H.P.r(4, 3, 3), ax: [t1, nr, t2],
      shape: (d) => 1 + 0.22 * Math.sin(d[0] * 5 + d[2] * 4 + i),
      attr: (d, v) => { v.u = uo + d[0] * 0.02 + d[2] * 0.02; v.v = d[1] * 0.02 + d[2] * 0.03; v.cav = sat(0.5 + d[1] * 0.25); v.ao = mix(0.72, 1, sat(d[1] * 0.5 + 0.6)); v.shade = shade; v.hw = o.hw ?? 0; v.t = norm(add(t1, mul(t2, d[0]))); v.n = nr; v.b = 1; },
      popt: { autoUV: false, nBlend: 0.5 } });
  }
}

// ------------------------------------------------------------------ styles
const capVol = (top, side, front = top, back = side) => (th, el, t) => {
  const a = Math.abs(th);
  const low = a < 1.2 ? mix(front, side, sstep(0.5, 1.2, a)) : mix(side, back, sstep(1.6, 2.6, a));
  return mix(low, top, sstep(0.2, 1.1, el));
};
const bumpN = (f, a, s = 0) => (th, el) => (noise3(Math.cos(th) * f + s, el * f, Math.sin(th) * f) - 0.5) * a;

function tiedBack(H, vol = 0.010, part = 0) {
  // sleek hair combed back toward a tie point
  H.cap(capVol(vol * 1.15, vol, vol, vol * 1.1), { flow: (th, el, p) => [Math.atan2(p[0], p[1] + 0.03) * 0.09, -p[2] + 0.2], bump: (th, el) => 0.0012 * Math.sin(th * 14), edge: 0.25 });
  const n = H.count(16, 6);
  const tgt = H.tieAt || [PI, 0.1];
  const tdir = [0, Math.sin(tgt[1]), -Math.cos(tgt[1])];
  for (let i = 0; i < n; i++) {
    const s = i % 2 ? 1 : -1, f = (i >> 1) / Math.max(1, Math.ceil(n / 2) - 1);
    const a0 = mix(0.12, 1.9, f), e0 = H.line(a0) + (H.lod ? 0.12 : 0.07);
    const d0 = [s * Math.sin(a0) * Math.cos(e0), Math.sin(e0), Math.cos(a0) * Math.cos(e0)];
    const d1 = norm([s * 0.12, tdir[1], tdir[2]]);
    const pts = [];
    for (let j = 0; j <= 6; j++) {
      const u = j / 6, d = lerp3(d0, d1, u);
      const lift = Math.sin(u * PI);
      d[1] += lift * mix(1.4, 0.35, f); d[0] += s * lift * mix(0.2, 0.7, f);
      pts.push(dirPt(H, d, H.lod ? vol * mix(0.5, 1.25, sstep(0, 0.35, u)) + 0.001 : vol * mix(0.1, 1.25, sstep(0, 0.4, u)) + 0.001));
    }
    H.lock(pts, 0.02, 0.0035, { taper: 0.5, taperStart: 0.7, n: H.P.r(8, 5), hw: 0, root: H.lod ? 0.7 : 0.45, shade: H.R.range(0.95, 1.05), soft: 0.85, ao0: 0.85, fade: H.lod ? 0 : 0.6 });
  }
}
function faceFramers(H, n = 2, l = -0.07) {
  if (H.lod > 1) return;
  for (const s of [1, -1]) for (let i = 0; i < (H.lod ? 1 : n); i++) {
    const th = s * (1.12 + i * 0.12);
    const e = sp(th, 0.0, 0.010, H.fem);
    H.lock([sp(th * 0.75, 0.6, 0.008, H.fem), sp(th, 0.22, 0.014, H.fem), [e[0] * 1.03, -0.025, e[2] + 0.002], [e[0] * 0.98, l * 0.8 - i * 0.015, e[2] - 0.008 + i * 0.004]], 0.011, 0.004, { n: 6, seg: H.P.r(4, 3), hw: 0.3, taper: 0.95, taperStart: 0.3 });
  }
}
function hairTie(H, c, axis, r) {
  if (H.lod > 1) return;
  const P = H.P; P.mat(S.scarfA, K.cloth, -1, 0);
  const t1 = norm(cross(axis, Math.abs(axis[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0])), t2 = cross(axis, t1);
  P.tube((s) => { const a = s * TAU; return W(add(c, add(mul(t1, Math.cos(a) * r), mul(t2, Math.sin(a) * r)))); }, 0.006, { seg: 5, rings: P.r(10, 6), attr: (s, a, v) => { v.hw = 0; } });
  P.mat(S.hair, K.hair, -1, 0);
}
function tail(H, pts, r, o = {}) {
  // a gathered tail made of a core plus locks
  const n = H.count(9, 5, 0, 0);
  const R = H.R;
  H.lock(pts, r, r * 0.85, { n: H.P.r(10, 7, 5, 3), seg: H.P.r(8, 6, 5, 4), solid: true, taper: 0.8, taperStart: 0.5, root: 0.55, soft: 0.15, prof: (t) => 1 + 0.25 * Math.sin(t * PI) - (n ? 0.2 : 0) });
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU + R(), ph = R() * 6, ext = R.range(0.85, 1.08);
    const q = [];
    for (let j = 0; j <= 6; j++) {
      const t = (j / 6) * ext, c = spline(pts, Math.min(t, 1));
      if (t > 1) { const d = sub(spline(pts, 1), spline(pts, 0.95)); c[0] += d[0] * (t - 1) * 20; c[1] += d[1] * (t - 1) * 20; c[2] += d[2] * (t - 1) * 20; }
      const rr = r * (0.45 + 0.6 * Math.sin(Math.min(1, t * 1.1) * PI * 0.9 + 0.2)) ;
      const wv = (o.wave || 0.004) * Math.sin(t * 12 + ph);
      q.push([c[0] + Math.cos(a + t) * rr + wv, c[1], c[2] + Math.sin(a + t) * rr * 0.9]);
    }
    H.lock(q, r * 0.42, r * 0.3, { n: H.P.r(9, 6), seg: H.P.r(5, 4), taper: 0.9, taperStart: 0.5, up: (p, t) => { const c = spline(pts, Math.min(1, t * ext)); return norm([p[0] - c[0], 0.01, p[2] - c[2]]); }, soft: 0.2 });
  }
}
function braid(H, pts, r) {
  const P = H.P;
  let L = 0; for (let i = 1; i < pts.length; i++) L += len(sub(pts[i], pts[i - 1]));
  if (H.lod >= 2) { H.lock(pts, r, r, { n: P.r(0, 0, 6, 3), seg: P.r(0, 0, 5, 3), solid: true, taper: 0.5, taperStart: 0.7, root: 0.9, soft: 0.1 }); return; }
  const n = Math.round((L / (r * 0.85)) * (H.lod ? 0.65 : 1));
  H.lock(pts.slice(0, -1).concat([spline(pts, 0.9)]), r * 0.8, r * 0.6, { n: 8, seg: 5, taper: 0.4, root: 1, soft: 0, shade: 0.75 });
  for (let i = 0; i < n; i++) {
    const t = ((i + 0.5) / n) * 0.88, c = spline(pts, t), tg = norm(sub(spline(pts, Math.min(1, t + 0.02)), spline(pts, Math.max(0, t - 0.02))));
    let sd = cross(tg, [c[0] * 4, 0.2, c[2] * 4 + 0.01]); sd = norm(sd);
    const fw = norm(cross(sd, tg)), s = i % 2 ? 1 : -1, rr = r * mix(1, 0.65, t);
    const out = dot(fw, [c[0], 0, c[2]]) < 0 ? mul(fw, -1) : fw;
    const a = mad(mad(mad(c, sd, s * rr * 0.85), tg, -rr * 1.5), out, -rr * 0.15), b = mad(mad(c, sd, -s * rr * 0.35), tg, rr * 1.5), m = mad(lerp3(a, b, 0.45), out, rr * 0.45);
    H.lock([a, m, b], rr * 0.72, rr * 0.55, { n: P.r(4, 2), seg: P.r(6, 4), taper: 0.6, taperStart: 0.55, root: 0.55, up: () => out, soft: 0.2, ao0: 0.75 });
  }
  const e = spline(pts, 0.9), e2 = spline(pts, 1.0), tg = norm(sub(e2, e));
  hairTie(H, e, tg, r * 0.5);
  H.lock([e, lerp3(e, e2, 0.5), mad(e2, tg, r)], r * 0.7, r * 0.6, { n: 4, taper: 0.9, root: 0.6, soft: 0 });
}
const o_sign = () => 1;
function bun(H, c, r, axis) {
  const P = H.P, t1 = norm(cross(axis, [1, 0, 0])), t2 = cross(axis, t1);
  // right-handed check for blob frame [t1, axis, t2]: cross(t1,axis) should equal t2
  const ax = dot(cross(t1, axis), t2) > 0 ? [t1, axis, t2] : [t2, axis, t1];
  P.blob(W(c), [r, r * 0.8, r], { seg: P.r(14, 8, 6, 4), rings: P.r(9, 6, 4, 3), ax, shape: (d) => 1 + 0.06 * Math.sin(Math.atan2(d[2], d[0]) * 5 + d[1] * 4),
    attr: (d, v) => { const a = Math.atan2(d[2], d[0]); v.u = d[1] * 0.05; v.v = a * 0.04; v.cav = 0.5 + 0.3 * Math.sin(a * 5 + d[1] * 4); v.ao = mix(0.65, 1, sat(d[1] + 0.6)); v.hw = 0; v.t = norm(add(mul(ax[0], -d[2]), mul(ax[2], d[0] + 1e-3))); }, popt: { autoUV: false } });
  const n = H.count(7, 3);
  for (let i = 0; i < n; i++) {
    const pts = [];
    for (let j = 0; j <= 6; j++) { const u = j / 6, a = i * (TAU / n) + u * 3.2, e = mix(-0.5, 1.2, u); const rr = r * 1.02; pts.push(add(c, add(add(mul(t1, Math.cos(a) * Math.cos(e) * rr), mul(t2, Math.sin(a) * Math.cos(e) * rr)), mul(axis, Math.sin(e) * rr * 0.8)))); }
    H.lock(pts, r * 0.33, r * 0.16, { n: P.r(8, 5), seg: P.r(5, 4), up: (p) => norm(sub(p, c)), hw: 0, taper: 0.6, soft: 0.3 });
  }
}

export const STYLES = {
  crop(H) {
    const v = capVol(0.014, 0.006, 0.012, 0.007);
    H.cap(v, { bump: bumpN(9, 0.004) });
    crownLocks(H, H.count(34, 12), { vol: (th, el) => v(wrapA(th), el), w: 0.016, th: 0.006, lift: 0.004, over: 0.02, frontLift: -0.10, start: 1.3 });
  },
  sidepart(H) {
    const v = (th, el) => capVol(0.018, 0.007, 0.018, 0.009)(th, el) + 0.008 * gauss(th, -0.2, 0.7) * sstep(0.4, 0.9, el);
    H.cap(v, { side: true, flow: (th, el, p) => [p[2] + 0.1, Math.abs(p[0] - 0.035)] });
    const n = H.count(16, 7), R = H.R;
    for (let i = 0; i < n; i++) {
      const f = i / n, ang = mix(0.6, 2.2, f);
      const root = norm([0.42, Math.sin(ang), Math.cos(ang)]);
      const thE = -mix(0.45, 2.7, Math.pow(f, 1.1)) + R.sym() * 0.06, eE = f < 0.3 ? mix(0.36, 0.2, f / 0.3) : H.line(-thE) + 0.08;
      const dE = [Math.sin(thE) * Math.cos(eE), Math.sin(eE), Math.cos(thE) * Math.cos(eE)];
      const pts = [];
      for (let j = 0; j <= 5; j++) { const u = j / 5, d = lerp3(root, dE, u); d[1] += 0.5 * Math.sin(u * PI); d[2] += 0.12 * Math.sin(u * PI) * (1 - f); pts.push(dirPt(H, d, 0.008 + (0.02 - f * 0.008) * Math.sin(Math.min(1, u * 1.1 + 0.1) * PI * 0.85))); }
      H.lock(pts, 0.02, 0.008, { hw: 0, taper: 0.7 });
    }
    const m = H.count(7, 3);
    for (let i = 0; i < m; i++) {
      const f = i / m, ang = mix(0.65, 2.0, f), root = norm([0.5, Math.sin(ang), Math.cos(ang)]);
      const thE = mix(1.25, 2.6, f), eE = H.line(thE) + 0.1, dE = [Math.sin(thE) * Math.cos(eE), Math.sin(eE), Math.cos(thE) * Math.cos(eE)];
      H.lock([0, 0.33, 0.66, 1].map((u) => dirPt(H, lerp3(root, dE, u), 0.008 + 0.008 * Math.sin(u * PI))), 0.018, 0.006, { hw: 0, n: H.P.r(5, 3) });
    }
  },
  messy(H) {
    const v = capVol(0.026, 0.013, 0.022, 0.016);
    H.cap(v, { bump: bumpN(7, 0.012, 3) });
    const vf = (th, el) => v(wrapA(th), el);
    crownLocks(H, H.count(30, 12, 5), { vol: vf, w: 0.02, th: 0.009, lift: 0.010, out: 0.012, mess: 0.45, swirl: 0.2, over: -0.04, frontLift: -0.2, start: 1.35 });
    crownLocks(H, H.count(14, 5), { vol: (th, el) => vf(th, el) + 0.006, w: 0.016, th: 0.008, lift: 0.014, out: 0.02, mess: 0.7, swirl: -0.3, over: 0.25, start: 1.45 });
  },
  curly(H) {
    const v = capVol(0.028, 0.014, 0.022, 0.018);
    H.cap(v, { bump: bumpN(11, 0.014, 1), edge: 0.3, curl: 1 });
    curls(H, H.count(64, 22, 6), { vol: (th, el) => v(th, el) * mix(0.5, 1, sstep(H.line(Math.abs(th)), H.line(Math.abs(th)) + 0.4, el)), r: H.P.r(0.016, 0.022, 0.028), over: 0.06 });
  },
  quiff(H) {
    // swept-up front with shorter, tighter sides
    const v = (th, el) => capVol(0.012, 0.006, 0.011, 0.008)(th, el) + 0.008 * gauss(th, 0.15, 0.7) * gauss(el, 0.75, 0.25);
    H.cap(v, { flow: (th, el, p) => [p[0], -p[2] + p[1] * 0.3], bump: bumpN(8, 0.003) });
    const n = H.count(18, 7), R = H.R;
    for (let i = 0; i < n; i++) {
      const f = (i / (n - 1)) * 2 - 1, af = Math.abs(f), lift = (0.010 - af * 0.006) * R.range(0.8, 1.25);
      // roots grow out of the cap just above the hairline and rise smoothly into the sweep
      const a0 = 0.55 - af * 0.14 + R.sym() * 0.025;
      const grow = (u) => -0.001 + (lift + 0.013) * Math.sin(Math.min(1, u * 1.3) * PI * 0.8) * sstep(0, 0.35, u);
      H.lock(overTop(H, f * 0.05, a0, 2.1 + R() * 0.5, (u) => grow(u) + 0.006 * Math.sin(u * PI), 0.018 + R.sym() * 0.008), 0.015 * R.range(0.85, 1.2), 0.006, { n: H.P.r(10, 5), hw: 0, taper: 0.85, taperStart: 0.5, root: H.lod ? 0.5 : 0.3, soft: H.lod ? 0.55 : 0.75, nowisp: true, ao0: 0.9, fade: H.lod ? 0 : 0.5 });
    }
    H.wisps = 0; crownLocks(H, H.count(14, 5), { vol: 0.007, skipFront: 1.1, start: 1.0, swirl: 0.9, lift: 0.002, th: 0.005, over: 0.06 });
  },
  slick(H) {
    H.tieAt = [PI, -0.3];
    const v = capVol(0.016, 0.009, 0.018, 0.012);
    H.cap(v, { flow: (th, el, p) => [Math.atan2(p[0], p[1] + 0.02) * 0.08, -p[2] - (p[1] < 0 ? -p[1] : 0)] });
    const n = H.count(18, 8);
    for (let i = 0; i < n; i++) {
      const f = (i / (n - 1)) * 2 - 1, s = f < 0 ? -1 : 1, af = Math.abs(f), th = f * 1.3;
      const e0 = H.line(Math.abs(th));
      // path over the top: go through x offsets
      const x = f * 0.07, pts = [];
      for (let j = 0; j <= 6; j++) {
        const u = j / 6, ang = mix(0.55 - af * 0.45, PI + 0.55 - af * 0.3, u); // angle in the YZ plane from front over top to back
        const rr = Math.sqrt(Math.max(0.05, 1 - (x / 0.085) ** 2));
        const d = norm([(x / 0.08) * (0.8 + 0.3 * Math.sin(u * PI)), Math.sin(ang) * rr, Math.cos(ang) * rr]);
        pts.push(sp(Math.atan2(d[0], d[2]), Math.asin(d[1]), H.lod ? 0.006 + v(0, 1) * Math.sin(Math.min(1, u * 1.3 + 0.05) * PI) + 0.003 : 0.002 + (v(0, 1) + 0.004) * Math.sin(Math.min(1, u * 1.3) * PI * 0.9), H.fem));
      }
      void s; void e0;
      H.lock(pts, 0.016, 0.006, { n: H.P.r(10, 6), hw: 0, taper: 0.6, taperStart: 0.7, root: H.lod ? 0.6 : 0.45, fade: H.lod ? 0 : 0.5 });
    }
  },
  curtains(H) { // middle-parted 90s fringe
    const v = capVol(0.022, 0.016, 0.02, 0.016);
    H.cap(v, { side: true, flow: (th, el, p) => [p[2], Math.abs(p[0]) + (0.1 - p[1]) * 0.5] });
    partedLocks(H, H.count(10, 5), 0, (f) => mix(0.12, -0.2, f) - (f > 0.55 ? (f - 0.55) * 0.9 : 0), 0.026);
  },
  shaggy(H) {
    H.hang = 1; H.hangStart = -0.08;
    const v = capVol(0.024, 0.02, 0.02, 0.02);
    H.cap(v, { bump: bumpN(7, 0.008) });
    const o = { a0: 1.15, len: (a) => mix(-0.07, -0.15, sstep(1.2, 2.6, a)), vol: 0.02, flare: 0.12, wave: 0.005, rag: 0.02, clumps: 14 };
    curtain(H, o); curtainLocks(H, H.count(20, 8), { ...o, w: 0.02, flick: 0.012 });
    fringe(H, H.count(9, 5), { from: 0.3, sweep: -0.5, end: 0.2, vol: 0.022, span: 0.95, endFn: (th) => -Math.abs(th) * 0.2 });
  },
  buzz(H) { H.cap(capVol(0.006, 0.003, 0.005, 0.004), { edge: 0.3, bump: bumpN(14, 0.0015) }); },
  afro(H) {
    const v = (th, el) => 0.03 + 0.035 * sstep(-0.3, 0.8, el) - 0.012 * gauss(th, 0, 0.6) * sstep(0.9, 0.5, el);
    H.cap(v, { bump: bumpN(6, 0.02, 5), edge: 0.3, line: (a) => hairlineM(a) - 0.05 });
    curls(H, H.count(80, 30, 10), { vol: (th, el) => v(th, el) + 0.004, r: H.P.r(0.026, 0.034, 0.04), over: 0.08 });
  },
  // ---------------- longer styles
  bob(H) {
    H.hang = 1; H.hangStart = -0.05; H.chestFollow = 0;
    H.cap(capVol(0.018, 0.018), {});
    const o = { a0: 0.95, len: (a) => -0.105 + 0.0 * a - 0.012 * sstep(1.8, 1.0, a), vol: 0.02, flare: 0.10, tuck: 0.16, rag: 0.006, clumps: 18, clumpAmp: 0.004 };
    curtain(H, o); curtainLocks(H, H.count(22, 8), { ...o, w: 0.02, taper: 0.5 });
    fringe(H, H.count(11, 6), { end: 0.24, vol: 0.02, span: 0.9, jit: 0.015, taper: 0.5, w: 0.016 });
  },
  long(H) {
    H.hang = 1;
    H.cap(capVol(0.016, 0.016, 0.018), { side: true, flow: (th, el, p) => [p[2], Math.abs(p[0])], edge: 0.4 });
    const o = { a0: 1.0, len: (a) => mix(-0.30, -0.40, sstep(1.0, 2.6, a)), vol: 0.018, flare: 0.06, rag: 0.02, clumps: 20, clumpAmp: 0.005, sideBack: 0.03, spread: 0.3 };
    curtain(H, o); curtainLocks(H, H.count(24, 9), { ...o, w: 0.021 });
    partFront(H, 0, -0.27);
  },
  wavy(H) {
    H.hang = 1;
    H.cap(capVol(0.022, 0.022), { bump: bumpN(5, 0.006) });
    const o = { a0: 1.0, len: (a) => mix(-0.24, -0.32, sstep(1.0, 2.6, a)), vol: 0.024, flare: 0.22, wave: 0.009, rag: 0.025, clumps: 13, clumpAmp: 0.009, sideBack: 0.02, spread: 0.35 };
    curtain(H, o); curtainLocks(H, H.count(24, 10), { ...o, w: 0.022, th: 0.011, wave: 0.012 });
    partFront(H, 0.4, -0.22, 0.026);
  },
  curlylong(H) {
    H.hang = 1;
    const v = capVol(0.034, 0.034, 0.026, 0.036);
    H.cap(v, { bump: bumpN(9, 0.018), edge: 0.3, curl: 1 });
    const o = { a0: 1.15, len: (a) => mix(-0.16, -0.24, sstep(1.0, 2.6, a)), vol: 0.032, flare: 0.32, wave: 0.010, rag: 0.03, clumps: 13, clumpAmp: 0.012, spread: 0.35, back: 0.05 };
    curtain(H, o);
    curls(H, H.count(44, 16, 6), { vol: (th, el) => v(th, el), r: H.P.r(0.02, 0.028, 0.036), over: 0.08 });
    // curls scattered down the falling mass
    const n = H.count(56, 18), R = H.R;
    for (let i = 0; i < n; i++) {
      const th = mix(1.15, TAU - 1.15, ((i * 0.618034) % 1)), a = Math.abs(wrapA(th)), t = (i + R()) / n;
      const e = sp(th, -0.05, 0.034, H.fem), y = mix(0.0, o.len(a) + 0.01, t), d = Math.max(0, e[1] - y);
      const k = 1 + 0.32 * sstep(0, 0.25, d), backW = sstep(1.3, 2.2, a), sh = sstep(-0.10, -0.20, y);
      const c = [e[0] * k * (1 + sh * 0.35 * (1 - backW * 0.5)), y, SC[2] + (e[2] - SC[2]) * k - sh * backW * 0.05];
      const nr = norm([Math.sin(th), 0.25, Math.cos(th)]), r = (H.lod ? 0.028 : 0.02) * R.range(0.8, 1.25);
c[0] -= nr[0] * 0.006; c[2] -= nr[2] * 0.006;
      const t1 = norm(cross(nr, [R.sym(), 1, R.sym()])), t2 = cross(t1, nr), shade = R.range(0.9, 1.08), uo = R();
      H.P.blob(W(c), [r, r * 0.7, r * 1.3], { seg: H.P.r(6, 5), rings: H.P.r(4, 3), ax: [t1, nr, t2], shape: (q) => 1 + 0.2 * Math.sin(q[0] * 5 + q[2] * 4 + i),
        attr: (q, v) => { v.u = uo + q[0] * 0.02 + q[2] * 0.02; v.v = q[1] * 0.02 + q[2] * 0.03; v.cav = sat(0.5 + q[1] * 0.25); v.ao = mix(0.7, 1, sat(q[1] * 0.5 + 0.6)); v.shade = shade; v.hw = 1; v.t = norm(add(t1, mul(t2, q[0]))); v.n = nr; v.b = 1; },
        popt: { autoUV: false, nBlend: 0.5 } });
    }
  },
  ponytail(H) {
    H.hang = 1; H.hangStart = 0.0; H.chestFollow = 0.25; H.tieAt = [PI, 0.25];
    tiedBack(H, 0.010);
    const c = sp(PI, 0.25, 0.014, H.fem);
    hairTie(H, mad(c, [0, 0, -1], 0.008), norm([0, 0.3, -1]), 0.017);
    tail(H, [c, [0, c[1] + 0.005, c[2] - 0.045], [0, c[1] - 0.06, c[2] - 0.075], [0.005, c[1] - 0.16, c[2] - 0.07], [0.01, c[1] - 0.27, c[2] - 0.06]], 0.03, { wave: 0.006 });
    faceFramers(H, 1, -0.06);
  },
  braid(H) {
    H.hang = 1; H.hangStart = -0.10; H.chestFollow = 0.8; H.tieAt = [PI, -0.45];
    tiedBack(H, 0.012);
    const c = sp(PI, -0.5, 0.012, H.fem);
    // over the left shoulder
    braid(H, [c, [0.03, -0.105, -0.10], [0.075, -0.15, -0.05], [0.10, -0.18, 0.02], [0.105, -0.25, 0.09], [0.10, -0.36, 0.125], [0.095, -0.43, 0.13]], 0.023);
  },
  braids2(H) {
    H.hang = 1; H.hangStart = -0.10; H.chestFollow = 0.8;
    H.cap(() => 0.012, { side: true, flow: (th, el, p) => [p[2], Math.abs(p[0])] });
    for (const s of [1, -1]) {
      for (let i = 0; i < H.count(6, 3); i++) { const f = i / 6; H.flow([[s * (f < 0.5 ? 0.08 : 3.05), 0.7 + (f < 0.5 ? f : 1 - f) * 1.4, 0.01], [s * mix(0.8, 2.4, f), 0.75, 0.016], [s * mix(1.5, 2.2, f), 0.2, 0.017], [s * 2.0, -0.4, 0.016]], 0.018, 0.006, { hw: 0, taper: 0.4 }); }
      const c = sp(s * 2.0, -0.42, 0.014, H.fem);
      braid(H, [c, [s * 0.085, -0.11, -0.05], [s * 0.105, -0.17, 0.0], [s * 0.108, -0.24, 0.075], [s * 0.10, -0.36, 0.115]], 0.019);
    }
  },
  bun(H) {
    H.tieAt = [PI, 0.55];
    tiedBack(H, 0.010);
    const c = sp(PI, 0.6, 0.035, H.fem);
    bun(H, c, 0.042, norm([0, 0.55, -0.85]));
  },
  lowbun(H) {
    H.tieAt = [PI, -0.3];
    tiedBack(H, 0.013);
    bun(H, sp(PI, -0.35, 0.035, H.fem), 0.045, norm([0, -0.1, -1]));
  },
  halfup(H) {
    H.hang = 1;
    H.cap(capVol(0.016, 0.016), { flow: (th, el, p) => [Math.atan2(p[0] - 0.01, p[1] + 0.06) * 0.09, -p[2] + 0.2] });
    const o = { a0: 1.25, len: (a) => mix(-0.22, -0.31, sstep(1.2, 2.6, a)), vol: 0.018, flare: 0.1, wave: 0.005, rag: 0.02, clumps: 16, sideBack: 0.04 };
    curtain(H, o); curtainLocks(H, H.count(18, 8), o);
    // front sections combed back toward the knot
    const nS = H.count(12, 5);
    for (let i = 0; i < nS; i++) {
      const s = i % 2 ? 1 : -1, f = (i >> 1) / Math.max(1, Math.ceil(nS / 2) - 1);
      const a0 = mix(0.15, 1.3, f), e0 = H.line(a0) + 0.08;
      const d0 = [s * Math.sin(a0) * Math.cos(e0), Math.sin(e0), Math.cos(a0) * Math.cos(e0)], d1 = norm([s * 0.15, 0.43, -0.9]);
      const pts = [];
      for (let j = 0; j <= 6; j++) {
        const u = j / 6, d = lerp3(d0, d1, u), lift = Math.sin(u * PI);
        d[1] += lift * mix(1.3, 0.4, f); d[0] += s * lift * mix(0.3, 0.7, f);
        pts.push(dirPt(H, d, 0.016 * mix(0.2, 1.15, sstep(0, 0.4, u)) + 0.001));
      }
      H.lock(pts, 0.02, 0.004, { taper: 0.5, taperStart: 0.7, n: H.P.r(8, 5), hw: 0, root: 0.45, shade: H.R.range(0.95, 1.05), soft: 0.85, ao0: 0.9, nowisp: true });
    }
    bun(H, sp(PI, 0.45, 0.035, H.fem), 0.03, norm([0, 0.4, -1]));
    faceFramers(H, 2, -0.11);
  },
  reader(H) { // soft waves gathered loosely at the back, face left clear
    H.hang = 1; H.hangStart = -0.08; H.chestFollow = 0.6;
    H.cap(capVol(0.017, 0.016, 0.018), { side: true, flow: (th, el, p) => [p[2], Math.abs(p[0])], edge: 0.3 });
    const o = { a0: 1.45, len: (a) => mix(-0.24, -0.34, sstep(1.4, 2.8, a)), vol: 0.02, flare: 0.14, wave: 0.008, rag: 0.025, clumps: 14, clumpAmp: 0.008, sideBack: 0.06, spread: 0.2 };
    curtain(H, o); curtainLocks(H, H.count(26, 10), { ...o, w: 0.02, th: 0.01, wave: 0.011 });
    partedLocks(H, H.count(8, 4), 0.3, (f) => mix(-0.1, -0.5, f), 0.021, { front: 1.6 });
    bun(H, sp(PI, 0.15, 0.028, H.fem), 0.026, norm([0, 0.15, -1]));
    if (H.lod < 2) for (const s of [1, -1]) for (let i = 0; i < 1; i++) {
      const th = s * (1.32 + i * 0.1), e = sp(th, 0.0, 0.016, H.fem);
      H.lock([sp(th * 0.6, 0.75, 0.014, H.fem), sp(th, 0.3, 0.022, H.fem), [e[0] * 1.04, -0.03, e[2]], [e[0] * 1.0, -0.08 - i * 0.03, e[2] - 0.012], [e[0] * 1.05, -0.10 - i * 0.04, e[2] - 0.01]], 0.007, 0.0035, { n: 8, seg: 4, hw: 0.3, taper: 0.95, taperStart: 0.3 });
    }
  },
  pixie(H) {
    const v = capVol(0.022, 0.010, 0.02, 0.012);
    H.cap(v, { bump: bumpN(8, 0.006) });
    crownLocks(H, H.count(26, 10), { vol: (th, el) => v(wrapA(th), el), w: 0.018, th: 0.007, lift: 0.006, skipFront: 0.9, swirl: 0.5, mess: 0.2 });
    fringe(H, H.count(9, 5), { from: 0.6, sweep: -0.7, end: 0.24, vol: 0.02, span: 0.85, endFn: (th) => th * 0.12 });
  },
  lob(H) {
    H.hang = 1; H.hangStart = -0.07; H.chestFollow = 0.3;
    H.cap(capVol(0.018, 0.018), {});
    const o = { a0: 1.0, len: (a) => mix(-0.19, -0.16, sstep(1, 3, a)), vol: 0.02, flare: 0.12, wave: 0.004, rag: 0.012, clumps: 16, spread: 0.3, sideBack: 0.0 };
    curtain(H, o); curtainLocks(H, H.count(20, 8), { ...o, flick: 0.01 });
    partFront(H, -0.45, -0.17, 0.022);
  },
  // ---------------- staff
  mane(H) { // wild gamekeeper mane
    H.hang = 1; H.hangStart = -0.08; H.chestFollow = 0.6;
    const v = capVol(0.05, 0.055, 0.035, 0.055);
    H.cap(v, { bump: bumpN(6, 0.03), edge: 0.5, drop: (th) => (Math.abs(th) < 1 ? -0.08 : 0) });
    const o = { a0: 1.1, len: (a) => mix(-0.19, -0.28, sstep(1.1, 2.6, a)), vol: 0.052, flare: 0.5, wave: 0.016, rag: 0.05, clumps: 10, clumpAmp: 0.022, spread: 0.45, back: 0.07 };
    curtain(H, o); curtainLocks(H, H.count(32, 12, 5), { ...o, w: 0.036, th: 0.02, wave: 0.018, flick: 0.008 });
    crownLocks(H, H.count(20, 8), { vol: 0.058, w: 0.032, th: 0.016, lift: 0.018, out: 0.025, mess: 0.6, frontLift: -0.12 });
  },
  elder(H) { // long venerable hair
    H.hang = 1;
    H.cap(capVol(0.014, 0.016), { line: (a) => hairlineM(a) + 0.12 * sstep(1.2, 0.3, a) });
    const o = { a0: 1.3, len: (a) => mix(-0.30, -0.45, sstep(1.3, 2.8, a)), vol: 0.018, flare: 0.15, wave: 0.006, rag: 0.03, clumps: 16, sideBack: 0.05 };
    curtain(H, o); curtainLocks(H, H.count(20, 8), { ...o, w: 0.02 });
  },
  lank(H) { // greasy shoulder-length curtains
    H.hang = 1; H.hangStart = -0.08; H.chestFollow = 0.3;
    H.cap(capVol(0.014, 0.014), { side: true, flow: (th, el, p) => [p[2], Math.abs(p[0])] });
    const o = { a0: 0.95, len: (a) => -0.15 - 0.02 * sstep(1, 3, a), vol: 0.016, flare: 0.08, rag: 0.02, clumps: 22, clumpAmp: 0.006, spread: 0.2 };
    curtain(H, o); curtainLocks(H, H.count(24, 10), { ...o, w: 0.014, th: 0.007 });
    partFront(H, 0, -0.15, 0.018);
  },
  balding(H) {
    const line = (a) => hairlineM(a);
    // horseshoe of hair around the back
    const P = H.P;
    P.patch(P.r(20, 12, 8, 4), P.r(6, 4, 2, 1), (s, t, v) => {
      const th = mix(1.25, TAU - 1.25, s), a = Math.abs(wrapA(th));
      const e0 = line(a), e1 = mix(e0 + 0.05, 0.45, sstep(1.25, 1.9, a));
      const el = mix(e0, Math.max(e0 + 0.02, e1), t);
      const p = sp(th, el, 0.002 + 0.010 * Math.sin(t * PI), H.fem);
      v.p = W(p); v.u = th * 0.09; v.v = -el * 0.1; v.ao = 0.85; v.hw = 0; v.cav = 0.5;
    }, { autoUV: false, tanV: true });
    for (let i = 0; i < H.count(16, 6); i++) { const th = mix(1.5, TAU - 1.5, (i + 0.5) / H.count(16, 6)); const a = Math.abs(wrapA(th)); H.flow([[th, 0.42, 0.006], [th + 0.05, 0.1, 0.016], [th + 0.1, line(a) - 0.05 - H.R() * 0.1, 0.014]], 0.018, 0.007, { hw: 0, n: 5 }); }
  },
  wild(H) { // eccentric frizzy halo
    H.hang = 1; H.hangStart = -0.1;
    const v = (th, el) => 0.035 + 0.02 * sstep(0, 1, el);
    H.cap(v, { bump: bumpN(6, 0.03), edge: 0.4 });
    const o = { a0: 1.1, len: -0.2, vol: 0.04, flare: 0.6, wave: 0.015, rag: 0.05, clumps: 9, clumpAmp: 0.02, spread: 0.5 };
    curtain(H, o); curtainLocks(H, H.count(26, 10), { ...o, w: 0.022, th: 0.014, wave: 0.02, flick: 0.04 });
    curls(H, H.count(30, 12), { vol: 0.05, r: 0.028 });
  },
  spiky(H) {
    const v = capVol(0.016, 0.007, 0.014, 0.009);
    H.cap(v, { bump: bumpN(9, 0.006) });
    const n = H.count(40, 16, 6), R = H.R;
    for (let i = 0; i < n; i++) {
      const th = i * 2.39996, a = Math.abs(wrapA(th)), el = mix(1.45, Math.max(H.line(a) + 0.15, 0.1), Math.sqrt((i + 0.5) / n));
      const c = sp(th, el, 0.008, H.fem), d = norm(add(outward(c), [R.sym() * 0.3, 0.5, 0.35]));
      const l = R.range(0.03, 0.05) * (el > 0.5 ? 1 : 0.6);
      H.lock([c, mad(c, d, l * 0.5), mad(mad(c, d, l), [0, 0, 1], 0.008)], 0.014, 0.011, { n: P_n(H), seg: H.P.r(5, 4, 3), taper: 1, taperStart: 0.1, root: 1, hw: 0, solid: true, soft: 0.3 });
    }
  },
};
const P_n = (H) => H.P.r(3, 2, 2);

/** Path in a sagittal-ish plane at lateral offset x, from front angle a0 over the top to a1. */
function dirPt(H, d, off) { d = norm(d); return sp(Math.atan2(d[0], d[2]), Math.asin(clamp(d[1], -1, 1)), off, H.fem); }
function overTop(H, x, a0, a1, off, drift = 0) {
  const pts = [];
  for (let j = 0; j <= 6; j++) {
    const u = j / 6, ang = mix(a0, a1, u), xx = (x + drift * u) / 0.08;
    const rr = Math.sqrt(Math.max(0.1, 1 - xx * xx * 0.8));
    pts.push(dirPt(H, [xx, Math.sin(ang) * rr, Math.cos(ang) * rr], off(u)));
  }
  return pts;
}
/** Locks falling sideways from a parting line running front to back. */
function partedLocks(H, n, part, endEl, vol, o = {}) {
  const R = H.R;
  for (const s of [1, -1]) for (let i = 0; i < n; i++) {
    const f = (i + 0.3) / n;
    const ang = mix(0.62, 2.3, f); // along the parting
    const root = [part * 0.6 + s * 0.04, Math.sin(ang), Math.cos(ang)];
    const thE = s * mix(o.front ?? 0.8, 2.9, Math.pow(f, 0.9)) + R.sym() * 0.05;
    const eE = endEl(f) + R.sym() * 0.04;
    const dE = [Math.sin(thE) * Math.cos(eE), Math.sin(eE), Math.cos(thE) * Math.cos(eE)];
    const pts = [];
    for (let j = 0; j <= 5; j++) {
      const u = j / 5;
      const d = lerp3(norm(root), dE, u); d[1] += 0.25 * Math.sin(u * PI) * (1 - f * 0.5);
      // sweep sideways before dropping
      if (f < 0.4) d[0] += s * 0.25 * Math.sin(u * PI);
      pts.push(dirPt(H, d, vol * (H.lod ? mix(0.55, 1.1, Math.sin(Math.min(1, u * 1.2) * PI * 0.75)) : mix(0.45, 1.08, sstep(0, 0.4, u)))));
    }
    H.lock(pts, (o.w ?? 0.02) * R.range(0.85, 1.2), H.lod ? 0.008 : 0.006, { n: H.P.r(8, 4), hw: 0, taper: 0.8, root: H.lod ? 0.6 : 0.35, soft: H.lod ? 0.55 : 0.75, nowisp: !H.lod && f > 0.3 });
  }
}

function partFront(H, part, lenY, vol = 0.02) {
  // front sections swept from a parting down beside the face
  const n = Math.max(2, H.count(6, 3)), R = H.R;
  if (H.lod > 1) return;
  for (const s of [1, -1]) for (let i = 0; i < n; i++) {
    const f = i / Math.max(1, n - 1);
    const big = part * s < 0 ? 1.25 : part === 0 ? 1 : 0.85;
    const ang = mix(0.56, 1.5, f);
    const root = norm([part * 0.6 + s * 0.02, Math.sin(ang), Math.cos(ang)]);
    const thE = s * (1.12 + f * 0.45);
    const dM = [Math.sin(thE - s * 0.25) * 0.9, 0.42 - (big > 1.1 ? 0.12 * (1 - f) : 0), Math.cos(thE - s * 0.25) * 0.9];
    const e = sp(thE, -0.1, vol + 0.008, H.fem);
    const L = lenY * R.range(0.85, 1.05) + f * 0.02;
    const sh = (y) => sstep(-0.10, -0.20, y);
    const mid = lerp3(root, norm(dM), 0.5); mid[1] += 0.3;
    const y2 = Math.min(-0.09, L), ym = mix(-0.04, y2, 0.55);
    const pts = [dirPt(H, root, vol * 0.75), dirPt(H, mid, vol + 0.008), dirPt(H, dM, vol + 0.011), [e[0] * 1.02, -0.03, e[2] + 0.004],
      [e[0] * (1.05 + sh(ym) * 0.3), ym, e[2] - 0.004 - sh(ym) * 0.02], [e[0] * (1.05 + sh(y2) * 0.35), y2, e[2] - 0.01 - sh(y2) * 0.03]];
    H.lock(pts, 0.021 * big, 0.008, { n: H.P.r(10, 6), taperStart: 0.65 });
  }
}

/** A few stray hairs lifting off the crown break up the outline. */
function flyaways(H, style) {
  const Q = H.W, n = H.fly ? 2 : 5;
  for (let i = 0; i < n; i++) {
    const th = Q.range(-PI, PI), a = Math.abs(th);
    const e0 = Q.range(0.75, 1.35), e1 = Math.max(H.capLine(a) + 0.1, e0 - Q.range(0.4, 0.8)), sw = Q.sym() * 0.5;
    const lift = Q.range(0.002, 0.005) * (H.fly ?? 1) * (H.curly ? 1.6 : 1);
    const pts = [0, 0.33, 0.66, 1].map((u) => { const t2 = th + sw * u, el = mix(e0, e1, u); return sp(t2, el, H.capVol(wrapA(t2), el, 0.5) + 0.004 + lift * Math.sin(u * PI * 0.85), H.fem); });
    H.lock(pts, Q.range(0.0025, 0.004), 0.001, { wisp: true, n: 5, taper: 0.9, taperStart: 0.4, root: 0.6, hw: 0, shade: Q.range(1.0, 1.1), ao0: 1 });
  }
}

export function buildHair(P, style, fem) {
  let seed = 7; for (const ch of style) seed = (seed * 31 + ch.charCodeAt(0)) >>> 0;
  const H = new Hair(P, fem, seed);
  if (['slick', 'quiff', 'sidepart', 'crop', 'reader', 'lank', 'bun', 'lowbun', 'ponytail', 'braid', 'braids2', 'bob'].includes(style)) H.fly = 0.5;
  STYLES[style](H);
  if (P.lod === 0 && H.capVol && !['buzz', 'balding', 'slick'].includes(style)) flyaways(H, style);
  P.flag(0);
}

// ------------------------------------------------------------------ beards
export function buildBeard(P, kind) {
  const H = new Hair(P, 0, 99 + kind.length); H.wisps = 0;
  P.flag(F_HEAD * 0);
  const lod = P.lod;
  const cfg = {
    short: { th: 0.008, len: 0.0, locks: 0 },
    medium: { th: 0.016, len: 0.06, locks: 16, w: 0.02 },
    long: { th: 0.018, len: 0.36, locks: 22, w: 0.022, narrow: 1 },
    bushy: { th: 0.04, len: 0.25, locks: 38, w: 0.036, wide: 1 },
    moustache: { th: 0, len: 0, locks: 0 },
    goatee: { th: 0.010, len: 0.05, locks: 6, w: 0.014, goatee: 1 },
  }[kind];
  H.weights = (w, x, y, z) => { const b = sstep(-0.11, -0.2, y); w.add(B.head, 1 - b).add(B.beard, b); };
  P.flag(0);
  // shell over jaw
  const span = cfg.goatee ? 0.5 : 1.55;
  const topY = (a) => cfg.goatee ? -0.085 : cfg.wide ? mix(-0.075, -0.01, sstep(0.2, 1.3, a)) + 0.03 * sstep(1.2, 1.5, a) : mix(-0.088, -0.035, sstep(0.25, 1.2, a)) + 0.045 * sstep(1.25, 1.5, a);
  if (kind !== 'moustache') {
    P.patch(P.r(24, 12, 8, 4), P.r(8, 5, 3, 2), (s, t, v) => {
      const th = mix(-span, span, s), a = Math.abs(th);
      const y0 = topY(a), y = mix(y0, -0.121, t);
      const p = headPoint(th, Math.max(y, -0.118), 0, [0, 0, 0], 0.3);
      const k = cfg.th * sstep(0, 0.35, t) * mix(1.3, 0.6, sstep(0.3, 1.5, a)) * (1 - 0.7 * sstep(span * 0.8, span, a) * (cfg.goatee ? 1 : 0.3));
      const bump = lod < 2 ? (noise3(th * 8, y * 60, 1) - 0.5) * cfg.th * 0.8 : 0;
      const r = Math.hypot(p[0], p[2] - 0.0) || 1;
      const out = k + bump - (t === 0 ? 0.003 : 0);
      v.p = W([p[0] + (p[0] / r) * out, y - k * t * 0.8 - (cfg.len ? Math.min(cfg.len, 0.05) * t * t * (1 - sstep(0.3, 1.4, a)) : 0), p[2] + (p[2] / r) * out + (cfg.len ? 0.01 * t : 0)]);
      v.u = th * 0.08; v.v = t * 0.08; v.cav = 0.5 + bump * 30; v.ao = mix(0.95, 0.7, t);
    }, { autoUV: false, tanV: true, flip: true });
  }
  // moustache
  if (kind !== 'none') for (const s of [1, -1]) {
    const big = cfg.wide ? 1.8 : cfg.narrow ? 1.4 : kind === 'short' ? 0.8 : kind === 'moustache' ? 1.4 : 1.1;
    const droop = cfg.narrow ? 0.09 : cfg.wide ? 0.05 : kind === 'moustache' ? 0.012 : 0.022;
    const n = lod === 0 ? 3 : 1;
    for (let i = 0; i < n; i++) {
      const o = i * 0.004;
      const z = (x, y, d) => { const th = Math.asin(clamp(x / 0.075, -1, 1)) * 0.95; const p = headPoint(th, y, 0); return [x, y, Math.max(p[2], 0.06) + d]; };
      H.lock([z(s * 0.002, -0.052 - o * 0.3, 0.004), z(s * 0.016, -0.056 - o * 0.5, 0.008 * big), z(s * 0.029 * Math.min(big, 1.3), -0.064 - o, 0.010 * big), [s * (0.034 + 0.012 * big) , -0.064 - droop - o * 2, 0.083 + (cfg.len > 0.1 ? 0.03 : 0) - 0.01]], 0.008 * big * (n > 1 ? 0.8 : 1.1), 0.006 * big, { n: P.r(6, 4, 2, 2), seg: P.r(5, 4, 3, 3), up: () => [s * 0.3, 0.2, 1], taper: 0.8, root: 0.7, solid: lod < 3, soft: 0.2 });
    }
  }
  if (cfg.len > 0) {
    // core mass + locks
    const L = cfg.len, wdt = cfg.wide ? 0.095 : cfg.goatee ? 0.022 : cfg.narrow ? 0.058 : 0.062;
    const zc = 0.075;
    const core = (t) => [0, mix(-0.085, -0.11 - L, t), zc + (cfg.narrow ? 0.075 : cfg.wide ? 0.10 : 0.03) * sstep(0, 0.6, t) - 0.01];
    const rad = (t) => wdt * (cfg.narrow ? mix(1, 0.25, Math.pow(t, 1.2)) * (1 + 0.1 * Math.sin(t * 9)) : cfg.wide ? 1 + 0.18 * Math.sin(t * PI * 0.9) - 0.55 * t * t : mix(1, 0.45, t * t)) * mix(0.8, 1, sstep(0, 0.15, t));
    const pts = [0, 0.2, 0.4, 0.6, 0.8, 1].map(core);
    if (cfg.narrow) { pts[3][0] = 0.006; pts[4][0] = -0.004; }
    H.lock(pts, wdt, wdt * (cfg.wide ? 0.5 : 0.5), { n: P.r(10, 6, 4, 3), seg: P.r(10, 6, 5, 4), solid: true, up: () => [0, 0, 1], prof: (t) => (rad(t) / wdt) * (lod < 2 ? 0.85 : 1), taper: 0.3, taperStart: 0.8, root: 0.8, soft: 0.1 });
    const n = Math.round(cfg.locks * P.r(1, 0.45, 0.15, 0)), R = H.R;
    for (let i = 0; i < n; i++) {
      const a = mix(-1.5, 1.5, (i + R()) / n), ext = R.range(0.7, 1.05), ph = R() * 6;
      const q = [];
      const st = headPoint(a * (cfg.goatee ? 0.3 : 0.85), -0.085 + Math.abs(a) * 0.03, 0);
      q.push([st[0], st[1], st[2] + cfg.th * 0.5]);
      for (let j = 1; j <= 5; j++) {
        const t = Math.min(1, (j / 5) * ext), c = spline(pts, t), r = rad(t);
        const wv = Math.sin(t * 10 + ph) * (cfg.wide ? 0.012 : 0.005);
        q.push([c[0] + Math.sin(a) * r + wv, c[1] - (j === 5 && ext > 1 ? 0.02 : 0), c[2] + Math.cos(a) * r * (cfg.wide ? 0.55 : 0.52)]);
      }
      H.lock(q, cfg.w * R.range(0.8, 1.2), cfg.w * 0.5, { n: P.r(8, 5, 3), seg: P.r(5, 4, 3), up: (p, t) => { const c = spline(pts, t); return norm([p[0] - c[0], 0, p[2] - c[2] + 0.01]); }, taperStart: 0.55, soft: 0.2 });
    }
    if (cfg.narrow && lod < 2) { // beard band
      const c = spline(pts, 0.72); P.mat(S.metal, K.metal);
      P.tube((s) => W([c[0] + Math.cos(s * TAU) * rad(0.72) * 1.05, c[1], c[2] + Math.sin(s * TAU) * rad(0.72) * 0.62]), 0.006, { seg: 5, rings: 10 });
    }
  }
}
