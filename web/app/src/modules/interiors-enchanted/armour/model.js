// Articulated plate harness. Model space: feet at origin, facing +Z, the wearer's left is +X.
import { Geo, alignY } from '../kit/geo.js';
import { m4, v3, lerp, clamp, smoothstep } from '../../../engine/math.js';

const TAU = Math.PI * 2, PI = Math.PI;

export const B = { pelvis: 0, chest: 1, head: 2, visor: 3, uarmL: 4, farmL: 5, handL: 6, uarmR: 7, farmR: 8, handR: 9, thighL: 10, shinL: 11, footL: 12, thighR: 13, shinR: 14, footR: 15, weapon: 16, paulL: 17, paulR: 18, tasL: 19, tasR: 20 };
export const NB = 21;
export const PARENT = [-1, 0, 1, 2, 1, 4, 5, 1, 7, 8, 0, 10, 11, 0, 13, 14, -1, 1, 1, 0, 0];
const mir = (p) => [-p[0], p[1], p[2]];
const SH = [0.215, 1.47, -0.01], EL = [0.275, 1.19, -0.02], WR = [0.30, 0.94, 0.03], HIP = [0.105, 0.97, 0], KN = [0.125, 0.53, 0.02], AN = [0.14, 0.10, -0.01];
export const GRIP = [0.36, 1.16, 0.17]; // weapon grip point in bind pose (mirrored to -X in use)
export const JOINT = [[0, 1.0, 0], [0, 1.14, 0], [0, 1.60, 0], [0, 1.735, 0.0], SH, EL, WR, mir(SH), mir(EL), mir(WR), HIP, KN, AN, mir(HIP), mir(KN), mir(AN), [-GRIP[0], GRIP[1], GRIP[2]], SH, mir(SH), [0.11, 0.98, 0.08], [-0.11, 0.98, 0.08]];

export const VARIANTS = [
  { name: 'gothic', metal: 'plate', trim: 'brass', helm: 'sallet', flute: 1, weapon: 'halberd', cloth: [0.30, 0.04, 0.03] },
  { name: 'milanese', metal: 'plate', trim: 'gold', helm: 'armet', flute: 0, weapon: 'halberd', cloth: [0.05, 0.10, 0.22], plume: true },
  { name: 'black', metal: 'plateDark', trim: 'brass', helm: 'close', flute: 0.5, weapon: 'glaive', cloth: [0.06, 0.14, 0.08] },
  { name: 'parade', metal: 'plate', trim: 'gold', helm: 'burgonet', flute: 0.7, weapon: 'partisan', cloth: [0.36, 0.22, 0.04], plume: true, gilt: true },
];

const spow = (x, e) => Math.sign(x) * Math.pow(Math.abs(x), e);
/** piecewise smooth interpolation over [[t, ...vals]] */
function prof(keys) {
  return (t) => {
    let i = 0; while (i < keys.length - 2 && t > keys[i + 1][0]) i++;
    const a = keys[i], b = keys[i + 1], u = clamp((t - a[0]) / (b[0] - a[0]), 0, 1);
    const p0 = keys[Math.max(0, i - 1)], p3 = keys[Math.min(keys.length - 1, i + 2)];
    const out = [];
    for (let k = 1; k < a.length; k++) {
      const m0 = (b[k] - p0[k]) * 0.5, m1 = (p3[k] - a[k]) * 0.5, u2 = u * u, u3 = u2 * u;
      out.push((2 * u3 - 3 * u2 + 1) * a[k] + (u3 - 2 * u2 + u) * m0 + (-2 * u3 + 3 * u2) * b[k] + (u3 - u2) * m1);
    }
    return out;
  };
}

export function buildArmour(vi, mats, lod = 0) {
  const V = VARIANTS[vi];
  const g = new Geo(mats, 16384); g.lod = lod;
  const Q = (n, min = 3) => (lod === 0 ? n : lod === 1 ? Math.max(min, Math.round(n * 0.5)) : Math.max(min, Math.round(n * 0.28)));
  const hi = lod === 0, mid = lod < 2;
  const metal = () => g.m(V.metal), trim = () => g.m(V.trim);

  /**
   * Shell around a vertical-ish axis. fn(a, v) -> [x,y,z]; a in radians, 0 = front (+Z), +a toward +X.
   */
  const shell = (a0, a1, nu, nv, fn, o = {}) => {
    const full = Math.abs(a1 - a0) >= TAU - 1e-3;
    g.surf(Q(nu, full ? 6 : 3), Q(nv, 1), (u, v) => fn(lerp(a0, a1, u), v), {
      wrap: full, inside: o.inside || ((p) => [o.cx || 0, p[1], o.cz || 0]),
      pen: (u, v) => {
        const e = Math.min(v, 1 - v), s = full ? 1 : Math.min(u, 1 - u);
        const edge = 1 - smoothstep(0, 0.12, Math.min(e, s * 1.5));
        return [(o.ao ?? 1) * (v > 0.8 && o.tuck !== false ? lerp(1, 0.6, (v - 0.8) / 0.2) : 1), edge * 0.9, (o.grime || 0) + (v > 0.75 ? (v - 0.75) * 2 : 0)];
      }, skip: o.skip,
    });
  };
  const rim = (a0, a1, n, fn, v, r = 0.006, mat = V.gilt ? V.trim : V.metal) => {
    if (!mid) return;
    g.m(mat); g.pen(1, 0.6, 0);
    const pts = []; const k = Q(n, 4);
    for (let i = 0; i <= k; i++) pts.push(fn(lerp(a0, a1, i / k), v));
    g.tube(pts, r, { seg: hi ? 5 : 3 }); g.pen(); metal();
  };
  const rivet = (p, r = 0.007) => { if (!hi) return; const m = g.mat; g.m(V.trim); g.sphere(p[0], p[1], p[2], r, 6, 3); g.mat = m; };
  const rivets = (a0, a1, n, fn, v) => { if (hi) for (let i = 0; i < n; i++) rivet(fn(lerp(a0, a1, (i + 0.5) / n), v)); };

  /** Limb shell between joints A (top) and B (bottom). rad(v) -> [rx, rz]; v 0 at B .. 1 at A */
  const limb = (A, Bp, rad, o = {}) => {
    const d = v3.sub(A, Bp), L = v3.len(d), y = v3.scale(d, 1 / L);
    const x = v3.norm(v3.cross(y, [0, 0, 1])), z = v3.cross(x, y);
    const t0 = o.t0 ?? 0, t1 = o.t1 ?? 1;
    const fn = (a, v) => {
      const t = lerp(t0, t1, v), r = rad(t, a);
      let k = 1 + (o.grow || 0);
      if (o.ridge) k += o.ridge * Math.exp(-Math.pow(Math.sin(a) * 5, 2)) * (Math.cos(a) > 0 ? 1 : 0);
      if (o.flute && hi) k += 0.025 * o.flute * Math.cos(a * 14);
      const ext = o.ext ? o.ext(a, v) : 0;
      const cx = Math.sin(a) * r[0] * k, cz = Math.cos(a) * r[1] * k + (r[2] || 0);
      const s = t * L + ext;
      return [Bp[0] + y[0] * s + x[0] * cx + z[0] * cz, Bp[1] + y[1] * s + x[1] * cx + z[1] * cz, Bp[2] + y[2] * s + x[2] * cx + z[2] * cz];
    };
    const inside = (p) => { const s = v3.dot(v3.sub(p, Bp), y); return v3.mad(Bp, y, s); };
    return { fn, inside };
  };
  const limbShell = (A, Bp, rad, o = {}) => {
    const l = limb(A, Bp, rad, o), a0 = o.a0 ?? -PI, a1 = o.a1 ?? PI;
    shell(a0, a1, o.nu || 20, o.nv || 6, l.fn, { inside: l.inside, tuck: o.tuck, ao: o.ao, grime: o.grime });
    if (o.rim0) rim(a0, a1, 20, l.fn, 0, o.rr || 0.005, o.rimMat);
    if (o.rim1) rim(a0, a1, 20, l.fn, 1, o.rr || 0.005, o.rimMat);
    return l;
  };

  // ================================================================ torso
  // y, half width, front depth, back depth
  const torso = prof([[1.08, 0.150, 0.115, 0.105], [1.16, 0.148, 0.122, 0.105], [1.26, 0.168, 0.150, 0.115], [1.36, 0.190, 0.165, 0.125], [1.44, 0.195, 0.150, 0.125], [1.50, 0.175, 0.115, 0.11], [1.55, 0.11, 0.08, 0.085]]);
  const tpt = (a, y, grow = 0, fl = 1) => {
    const [w, f, b] = torso(y), c = Math.cos(a), s = Math.sin(a);
    let k = 1 + grow;
    const front = Math.max(c, 0);
    // medial ridge
    k += 0.07 * Math.exp(-(s * s) / 0.012) * front * smoothstep(1.1, 1.25, y) * (1 - smoothstep(1.42, 1.52, y));
    if (V.flute && mid) { const fan = Math.atan2(s, (y - 1.05) * 3); k += 0.018 * V.flute * fl * Math.pow(Math.abs(Math.cos(fan * 16)), 3) * smoothstep(1.12, 1.3, y) * (1 - smoothstep(1.40, 1.47, y)) * front; }
    const e = 0.85;
    return [spow(s, e) * w * k, y, spow(c, e) * (c > 0 ? f : b) * k];
  };
  g.bone(B.chest); metal();
  // arm holes: top edge dips at the sides
  const topY = (a) => { const s = Math.abs(Math.sin(a)); return 1.535 - 0.13 * smoothstep(0.55, 0.98, s) - (Math.cos(a) > 0 ? 0.035 * (1 - s) : 0.01); };
  const cuirass = (a, v) => tpt(a, lerp(1.10, topY(a), v));
  shell(-PI, PI, 72, 18, cuirass, { tuck: false });
  rim(-PI, PI, 48, cuirass, 1, 0.007, V.trim);
  // plackart
  const plk = (a, v) => { const top = 1.17 + (V.flute ? 0.2 : 0.1) * Math.pow(Math.max(0, Math.cos(a * 1.1)), V.flute ? 4 : 1.5); return tpt(a, lerp(1.10, top, v), 0.035, 0.6); };
  if (mid) { shell(-1.45, 1.45, 32, 8, plk, { tuck: false }); rim(-1.45, 1.45, 28, plk, 1, 0.005, V.name === 'gothic' ? V.metal : V.trim); rivet(plk(0, 0.93), 0.011); }
  if (V.gilt && mid) for (const s of [-1, 1]) { g.m(V.trim); shell(s * 0.25, s * 0.42, 3, 8, (a, v) => tpt(a, lerp(1.25, topY(a) - 0.01, v), 0.012, 0), { tuck: false }); metal(); }
  // waist lame
  const waist = (a, v) => tpt(a, lerp(1.075, 1.125, v), 0.07 - v * 0.02, 0);
  shell(-PI, PI, 40, 2, waist); rim(-PI, PI, 40, waist, 0, 0.006);
  // mail under-suit at shoulders and neck
  g.m('mail', 0.8);
  shell(-PI, PI, 20, 5, (a, v) => { const y = lerp(1.36, 1.60, v), k = v < 0.6 ? 1 : lerp(1, 0.42, (v - 0.6) / 0.4); const w = 0.185 * k, d = 0.115 * Math.max(k, 0.6); return [Math.sin(a) * w, y, Math.cos(a) * d - 0.01]; }, { ao: 0.7, grime: 0.5 });
  // gorget
  metal();
  for (let i = 0; i < 3; i++) {
    const y0 = 1.50 + i * 0.035, r0 = 0.135 - i * 0.022;
    const fn = (a, v) => { const r = r0 - v * 0.022 + 0.004; const c = Math.cos(a); return [Math.sin(a) * r * 1.08, y0 + v * 0.045 - (i === 0 ? 0.04 * Math.max(c, 0) * (1 - v) : 0), c * r * 1.05]; };
    shell(-PI, PI, 28, 2, fn); if (i === 0) rim(-PI, PI, 28, fn, 0, 0.006);
  }

  // ================================================================ fauld & tassets
  g.bone(B.pelvis);
  const fauld = (a, y, grow = 0) => { const t = (1.09 - y) / 0.16; const w = 0.158 + t * 0.05 + grow, d = (Math.cos(a) > 0 ? 0.125 : 0.115) + t * 0.035 + grow; return [spow(Math.sin(a), 0.85) * w, y, spow(Math.cos(a), 0.85) * d]; };
  const nl = mid ? 4 : 1;
  for (let i = 0; i < nl; i++) {
    const h = 0.16 / nl, y1 = 1.09 - i * h + 0.008, y0 = y1 - h - 0.012;
    const fn = (a, v) => fauld(a, lerp(y0, y1, v) - 0.012 * Math.max(0, Math.cos(a * 2)) * (1 - v) * (Math.cos(a) > 0 ? 1 : 0), 0.008 * (1 - v) + i * 0.002);
    shell(-PI, PI, 40, 2, fn);
    if (i === nl - 1 || V.gilt) rim(-PI, PI, 40, fn, 0, 0.005);
    rivets(-1.3, 1.3, 6, fn, 0.6);
  }
  g.m('mail', 0.8);
  shell(-PI, PI, 24, 4, (a, v) => { const y = lerp(0.80 + 0.02 * Math.cos(a * 8), 1.0, v); const p = fauld(a, 0.93, -0.012 + (1 - v) * 0.01); return [p[0], y, p[2]]; }, { ao: 0.75 });
  metal();
  for (const s of [1, -1]) {
    g.bone(s > 0 ? B.tasL : B.tasR);
    const n = mid ? 3 : 1;
    for (let i = 0; i < n; i++) {
      const h = 0.21 / n;
      const fn = (u, v) => {
        const t = (i + 1 - v) / n, a = s * lerp(0.18 + t * 0.12, 1.45 - t * 0.2, u);
        const y = 0.965 - t * 0.22 - 0.03 * Math.sin(u * PI) * t;
        const p = fauld(a, 0.93, 0.012 + t * 0.035 + 0.006 * (1 - v) + (V.flute && hi ? 0.004 * Math.cos(u * 25) : 0));
        return [p[0], y, p[2]];
      };
      shell(0, 1, 14, 2, fn);
      if (i === n - 1) { rim(0, 1, 14, fn, 0, 0.006); }
      rivets(0.1, 0.9, 3, fn, 0.6);
    }
    if (hi) { g.m('leather', [0.25, 0.12, 0.06]); for (const a of [0.5, 1.1]) { const p = fauld(s * a, 0.95, 0.022); g.at(p, s * a, () => g.cbox(0, 0, 0, 0.025, 0.07, 0.008, 0.002)); } metal(); }
  }

  // ================================================================ legs
  for (const s of [1, -1]) {
    const M = (p) => [p[0] * s, p[1], p[2]];
    const H = M(HIP), K = M(KN), A = M(AN), o = s > 0 ? 0 : 3;
    g.bone(B.thighL + o);
    g.m('mail', 0.7); limbShell(H, K, (t) => [lerp(0.058, 0.085, t), lerp(0.062, 0.09, t)], { nu: 12, nv: 3, ao: 0.7 }); metal();
    const cr = (t) => [lerp(0.066, 0.098, t) + 0.006 * Math.sin(t * PI), lerp(0.072, 0.105, t) + 0.008 * Math.sin(t * PI)];
    const a0 = s > 0 ? -1.3 : -2.3, a1 = s > 0 ? 2.3 : 1.3;
    limbShell(H, K, cr, { t0: 0.16, t1: 0.82, a0, a1, ridge: 0.06, flute: V.flute, nu: 24, nv: 8, rim0: true });
    if (mid) limbShell(H, K, cr, { t0: 0.08, t1: 0.2, a0: a0 * 0.8, a1: a1 * 0.8, grow: -0.03, nu: 16, nv: 2 });
    // poleyn
    g.bone(B.shinL + o, B.thighL + o, 0.5);
    const kc = [K[0], K[1], K[2] + 0.012];
    const cop = (a, v) => { const e = lerp(-1.1, 1.1, v), r = 0.074 * (1 + 0.12 * Math.exp(-a * a * 8)); return [kc[0] + Math.sin(a) * Math.cos(e) * r, kc[1] + Math.sin(e) * r * 1.1, kc[2] + Math.cos(a) * Math.cos(e) * r * 1.05]; };
    shell(-1.7, 1.7, 20, 10, cop, { inside: kc, tuck: false });
    if (mid) {
      // side wing
      const wc = [kc[0] + s * 0.07, kc[1], kc[2] - 0.01];
      g.surf(Q(14, 6), Q(4, 1), (u, v) => { const a = u * TAU, r = v * (0.062 + 0.012 * Math.cos(a * 2) - 0.01 * Math.cos(a * 4) * (V.flute ? 1 : 0)); return [wc[0] + s * (0.012 * (1 - v * v) - 0.01 * Math.cos(a)), wc[1] + Math.sin(a) * r * 1.15, wc[2] + Math.cos(a) * r * 0.9 - 0.02]; }, { dir: [s, 0, 0], wrap: true, pen: (u, v) => [1, v > 0.8 ? 0.8 : 0, 0] });
      g.surf(Q(14, 6), 1, (u, v) => { const a = u * TAU, r = v * (0.062 + 0.012 * Math.cos(a * 2) - 0.01 * Math.cos(a * 4) * (V.flute ? 1 : 0)); return [wc[0] - s * (0.004 + 0.01 * Math.cos(a) * v), wc[1] + Math.sin(a) * r * 1.15, wc[2] + Math.cos(a) * r * 0.9 - 0.02]; }, { dir: [-s, 0, 0], wrap: true });
      rivet([wc[0] + s * 0.013, wc[1], wc[2] - 0.02], 0.01);
    }
    g.bone(B.shinL + o);
    const gr = prof([[0, 0.046, 0.052, 0], [0.2, 0.047, 0.054, -0.004], [0.55, 0.064, 0.074, -0.014], [0.72, 0.066, 0.074, -0.012], [1, 0.058, 0.062, 0]]);
    limbShell(K, A, gr, { t0: -0.02, t1: 0.93, ridge: 0.1, nu: 24, nv: 10, rim0: true, ext: (a, v) => (v < 0.01 ? -0.03 * Math.max(0, Math.cos(a)) : 0) });
    if (mid) limbShell(K, A, gr, { t0: 0.84, t1: 0.97, a0: -1.4, a1: 1.4, grow: 0.08, nu: 12, nv: 2 });
    // sabaton
    g.bone(B.footL + o);
    const len = V.flute > 0.8 ? 0.27 : 0.22;
    const foot = (t, a, grow = 0) => { // t 0 heel .. 1 toe
      const z = lerp(-0.085, len, t);
      const w = (t < 0.6 ? lerp(0.045, 0.058, t / 0.6) : lerp(0.058, V.flute > 0.8 ? 0.008 : 0.04, Math.pow((t - 0.6) / 0.4, 1.3))) + grow;
      const h = (t < 0.35 ? lerp(0.10, 0.125, t / 0.35) : lerp(0.125, 0.03, Math.pow((t - 0.35) / 0.65, 0.8))) + grow;
      return [A[0] + Math.sin(a) * w + s * t * 0.02, Math.max(0, Math.cos(a)) * h * (0.9 + 0.1 * Math.cos(a)) + 0.004, A[2] + z];
    };
    const nf = mid ? 6 : 1;
    for (let i = 0; i < nf; i++) {
      const t0 = i / nf, t1 = Math.min(1, (i + 1) / nf + 0.03);
      shell(-1.75, 1.75, 12, 3, (a, v) => foot(lerp(t1, t0, v), a, 0.006 * (1 - v) + (nf - i) * 0.0008), { inside: (p) => [A[0], 0.0, p[2]] });
    }
    shell(-1.75, 1.75, 10, 1, (a, v) => { const p = foot(0, a); return [lerp(A[0], p[0], v), lerp(0.03, p[1], v), p[2] - 0.01 * (1 - v)]; }, { inside: [A[0], 0.04, A[2]] });
    shell(-1.75, 1.75, 10, 1, (a, v) => { const p = foot(1, a, 0.006); return [lerp(A[0] + s * 0.02, p[0], v), lerp(0.01, p[1], v), p[2] + 0.01 * (1 - v)]; }, { inside: [A[0], 0.02, A[2]] });
    g.m('leather', [0.15, 0.1, 0.07]); g.box(A[0] + s * 0.008, 0.008, A[2] + 0.05, 0.09, 0.016, 0.25); metal();
  }

  // ================================================================ arms
  for (const s of [1, -1]) {
    const M = (p) => [p[0] * s, p[1], p[2]];
    const S0 = M(SH), E = M(EL), W = M(WR), o = s > 0 ? 0 : 3;
    g.bone(B.uarmL + o);
    g.m('mail', 0.7); limbShell(S0, E, (t) => [lerp(0.045, 0.055, t), lerp(0.047, 0.058, t)], { nu: 12, nv: 3, t0: -0.05, ao: 0.7 }); metal();
    limbShell(S0, E, (t) => [lerp(0.052, 0.06, t), lerp(0.054, 0.062, t)], { t0: 0.18, t1: 0.62, ridge: 0.04, flute: V.flute, nu: 20, nv: 4, rim0: true, rim1: true });
    // pauldron
    g.bone(s > 0 ? B.paulL : B.paulR);
    const big = V.name === 'milanese' ? (s > 0 ? 1.15 : 1.02) : V.name === 'parade' ? 1.06 : 0.95;
    const pc = [S0[0] + s * 0.0, S0[1] - 0.012, S0[2]];
    const paul = (a, v, grow = 0) => { // a around the outward axis: 0 = outward, +-PI/2 front/back ; v 0 bottom .. 1 top
      const e = lerp(-0.45, 1.5, v);
      const rx = 0.098 * big + grow, ry = 0.092 * big + grow, rz = 0.118 * big + grow;
      const ce = Math.cos(e);
      let fl = V.flute && hi ? 0.004 * V.flute * Math.cos(a * 12) : 0;
      const out = Math.cos(a) * ce;
      const ridge = 0.008 * Math.exp(-a * a * 20) * (V.flute ? 1 : 0.3);
      return [pc[0] + s * (out * (rx + fl + ridge) * (out < 0 ? 1.5 : 1) - 0.035 * v * v), pc[1] + Math.sin(e) * ry - 0.01 + Math.max(0, -out) * 0.03, pc[2] + Math.sin(a) * ce * (rz + fl) * (1 + 0.25 * (1 - v) * big * (Math.sin(a) > 0 ? 0.6 : 1))];
    };
    shell(-2.3, 2.3, 28, 10, (a, v) => paul(a, v), { inside: pc, tuck: false });
    rim(-2.3, 2.3, 28, (a, v) => paul(a, v), 0, 0.006, V.trim);
    rivets(-1.8, 1.8, 7, (a, v) => paul(a, v, 0.002), 0.12);
    if (V.name !== 'gothic' && mid) { // haute-piece
      const hp = (u, v) => { const z = lerp(-0.09, 0.09, u); return [pc[0] - s * 0.07 - s * v * 0.015, pc[1] + 0.05 + v * 0.06 * Math.sin(u * PI) ** 0.6, pc[2] + z * 0.8]; };
      g.surf(Q(10), 2, hp, { dir: [s, 0, 0] }); g.surf(Q(10), 2, (u, v) => { const p = hp(u, v); p[0] -= s * 0.006; return p; }, { dir: [-s, 0, 0] });
      rim(0, 1, 10, hp, 1, 0.005);
    }
    g.bone(B.uarmL + o, s > 0 ? B.paulL : B.paulR, 0.5);
    for (let i = 0; i < (mid ? 3 : 1); i++) {
      const t1 = 0.95 - i * 0.13;
      const aa = s > 0 ? [-0.6, 3.6] : [-3.6, 0.6];
      limbShell(S0, E, (t, a) => { const k = (t1 - t) / 0.16; const r = 0.088 - i * 0.008 + k * 0.008; return [r * (0.9 + 0.1 * big), r * 1.12]; }, { t0: t1 - 0.16, t1, a0: aa[0], a1: aa[1], nu: 18, nv: 2, rim0: i === 2 });
    }
    // couter
    g.bone(B.farmL + o, B.uarmL + o, 0.5);
    const ec = [E[0] + s * 0.005, E[1], E[2] - 0.012];
    const cou = (a, v) => { const e = lerp(-1.15, 1.15, v), r = 0.062 * (1 + 0.25 * Math.exp(-a * a * 3 - e * e * 3) * (V.flute ? 1 : 0.4)); const aa = a + PI - s * 0.7; return [ec[0] + Math.sin(aa) * Math.cos(e) * r, ec[1] + Math.sin(e) * r * 1.15, ec[2] + Math.cos(aa) * Math.cos(e) * r]; };
    shell(-1.9, 1.9, 18, 8, cou, { inside: ec, tuck: false });
    rim(-1.9, 1.9, 18, cou, 0, 0.004); rim(-1.9, 1.9, 18, cou, 1, 0.004);
    // vambrace
    g.bone(B.farmL + o);
    const vr = prof([[0, 0.038, 0.042], [0.4, 0.046, 0.05], [0.75, 0.054, 0.057], [1, 0.05, 0.052]]);
    limbShell(E, W, vr, { t0: 0.05, t1: 0.9, ridge: 0.04, flute: V.flute * 0.7, nu: 20, nv: 6 });
    // gauntlet
    g.bone(B.handL + o);
    const d = v3.norm(v3.sub(W, E));
    const cuffEnd = v3.mad(W, d, 0.03), cuffTop = v3.mad(W, d, -0.10);
    g.m('leather', [0.15, 0.1, 0.07]); g.ell(W[0], W[1], W[2], 0.04, 0.04, 0.04, 8); metal();
    limbShell(cuffTop, cuffEnd, (t) => [lerp(0.044, 0.06, t * t), lerp(0.048, 0.064, t * t)], { nu: 18, nv: 4, rim1: true, tuck: false, ext: (a, v) => v * 0.03 * Math.max(0, Math.sin(a) * s) });
    g.push(alignY(W, v3.scale(d, -1)));
    // local +Y points down the hand; figure out which local axis is outward
    const Mx = alignY(W, v3.scale(d, -1));
    const lx = [Mx[0], Mx[1], Mx[2]], lz = [Mx[8], Mx[9], Mx[10]];
    const toL = (w) => [v3.dot(w, lx), v3.dot(w, lz)];
    const [ox, oz] = toL([s, 0, 0]), [fx, fz] = toL([0, 0, 1]);
    const P = (out, fw, dn) => [ox * out + fx * fw, dn, oz * out + fz * fw];
    const grip = s < 0;
    // back of hand
    g.surf(Q(14, 6), Q(6, 2), (u, v) => { const a = lerp(-2.0, 2.0, u), w = lerp(0.042, 0.054, v); return P(Math.cos(a) * 0.034 + 0.003 * Math.sin(v * 12) * (hi ? 1 : 0), Math.sin(a) * w, lerp(0.0, 0.10, v)); }, { inside: (p) => [0, p[1], 0], pen: (u, v) => [1, v > 0.9 ? 0.8 : 0, 0] });
    g.m('leather', [0.2, 0.12, 0.08]);
    g.surf(Q(10, 6), 3, (u, v) => { const a = u * TAU; return P(Math.cos(a) * 0.028 - 0.004, Math.sin(a) * lerp(0.036, 0.048, v), lerp(-0.01, 0.105, v)); }, { wrap: true, inside: (p) => [0, p[1], 0] });
    metal();
    for (let f = 0; f < 4; f++) {
      const fw = 0.037 - f * 0.0245, L = [0.09, 0.10, 0.095, 0.08][f];
      const pts = [];
      if (grip) { for (let k = 0; k <= 5; k++) { const a = lerp(0.2, 4.3, k / 5); pts.push(P(-0.022 + Math.cos(a) * 0.036, fw, 0.105 + Math.sin(a) * 0.036)); } }
      else { let out = 0.012, dn = 0.095, ang = 0.1; pts.push(P(out, fw, dn)); for (let k = 0; k < 3; k++) { ang += k === 0 ? 0.25 : 0.4; out -= Math.sin(ang) * L / 3; dn += Math.cos(ang) * L / 3; pts.push(P(out, fw, dn)); } }
      if (mid) { for (let k = 0; k < pts.length - 1; k++) g.tube([pts[k], v3.lerp(pts[k], pts[k + 1], 1.1)], (t) => 0.0135 * (1 - t * 0.1) * (1 - k * 0.03), { seg: hi ? 6 : 4 }); }
      else if (f % 2 === 0) g.tube(pts, 0.02, { seg: 3 });
    }
    if (mid) g.tube(grip ? [P(-0.01, 0.04, 0.04), P(-0.045, 0.05, 0.07), P(-0.06, 0.035, 0.105)] : [P(-0.005, 0.04, 0.04), P(-0.02, 0.064, 0.075), P(-0.035, 0.058, 0.108)], (t) => 0.016 - t * 0.004, { seg: 6 });
    g.pop();
  }

  // ================================================================ helmet
  buildHelm(g, V, { shell, rim, rivet, rivets, metal, trim, Q, hi, mid });

  // ================================================================ weapon (built around the grip, shaft along +Y)
  g.bone(B.weapon);
  g.push(m4.compose(JOINT[B.weapon]));
  buildWeapon(g, V, Q, hi, mid);
  g.pop();
  g.bone(null);
  return g;
}

function buildHelm(g, V, { shell, rim, rivet, rivets, metal, trim, Q, hi, mid }) {
  const C = [0, 1.735, 0.005];
  g.bone(B.head);
  // dark interior
  g.m('black'); g.ell(C[0], C[1] - 0.01, C[2] + 0.01, 0.095, 0.12, 0.118, 12);
  metal();
  const skull = (a, e, grow = 0, o = {}) => {
    const rx = 0.108 + grow, ry = 0.135 + grow, rz = (Math.cos(a) > 0 ? 0.135 : 0.14) + grow;
    const ce = Math.cos(e);
    let comb = (o.comb ?? 0.012) * Math.exp(-Math.pow(Math.sin(a) * ce * 9, 2)) * smoothstep(0.1, 0.6, e);
    if (V.flute && hi && o.fl !== false) comb += 0.003 * V.flute * Math.cos(a * 18) * smoothstep(0.2, 0.6, e);
    return [C[0] + Math.sin(a) * ce * (rx + comb), C[1] + Math.sin(e) * (ry + comb), C[2] + Math.cos(a) * ce * (rz + comb)];
  };
  const type = V.helm;
  if (type === 'sallet') {
    const fn = (a, v) => {
      const back = Math.max(0, -Math.cos(a)), e = lerp(-0.25, 1.55, v);
      const p = skull(a, e);
      const tail = Math.pow(back, 1.5) * Math.pow(1 - v, 2.2);
      p[2] -= tail * 0.17; p[1] -= tail * 0.09 + (1 - v) * 0.03 * (1 - Math.max(0, Math.cos(a))); p[0] *= 1 + (1 - v) * 0.12;
      return p;
    };
    shell(-PI, PI, 40, 14, fn, { inside: C, tuck: false, skip: (u, v) => Math.abs(lerp(-PI, PI, u)) < 0.95 && v > 0.14 && v < 0.24 });
    rim(-PI, PI, 40, fn, 0, 0.006); rivets(-PI, PI, 14, fn, 0.08);
    // bevor
    g.bone(B.chest, B.head, 0.5);
    const bv = (a, v) => { const y = lerp(1.56, 1.715, v), r = lerp(0.15, 0.128, Math.sin(v * 1.9)) ; const k = 1 + 0.12 * Math.exp(-a * a * 6); return [Math.sin(a) * r * 0.88, y - 0.02 * (1 - v) * Math.cos(a), Math.cos(a) * r * k + 0.01]; };
    shell(-1.5, 1.5, 24, 8, bv, { tuck: false }); rim(-1.5, 1.5, 24, bv, 1, 0.005);
    g.bone(B.visor);
    const vz = (a, v) => skull(a, lerp(0.02, 0.5, v) , 0.008);
    shell(-1.3, 1.3, 20, 4, (a, v) => { const p = vz(a, v); p[1] += 0.0; return p; }, { inside: C, tuck: false });
    rim(-1.3, 1.3, 20, vz, 0, 0.005);
  } else if (type === 'burgonet') {
    const fn = (a, v) => { const front = Math.max(0, Math.cos(a)); const e0 = lerp(-0.75, 0.32, smoothstep(0.3, 0.75, front)); const p = skull(a, lerp(e0, 1.55, v), 0, { comb: 0 }); const fl = Math.pow(1 - v, 3) * (1 - front); p[0] *= 1 + fl * 0.3; p[2] -= fl * 0.04; return p; };
    shell(-PI, PI, 40, 14, fn, { inside: C, tuck: false }); rim(-PI, PI, 40, fn, 0, 0.006);
    // tall comb
    const cb = (u, v, sx) => { const e = lerp(0.45, PI - 0.1, u); const h = 0.07 * Math.sin(u * PI) ** 0.7; const r = 1 + (v * h) / 0.135; return [sx * 0.006 * (1 - v * 0.7), C[1] + Math.sin(e) * 0.135 * r, C[2] + Math.cos(e) * 0.138 * r]; };
    for (const sx of [1, -1]) g.surf(Q(16, 6), 3, (u, v) => cb(u, v, sx), { dir: [sx, 0, 0], pen: (u, v) => [0.7 + 0.3 * v, v, 0] });
    rim(0, 1, 16, (u, v) => cb(u, v, 0), 1, 0.005);
    // peak
    g.bone(B.visor);
    const pk = (a, v) => { const p = skull(a, 0.36, 0.004); const ext = v * 0.09 * Math.pow(Math.max(0, Math.cos(a)), 1.5); return [p[0] * (1 + v * 0.05), p[1] - ext * 0.35, p[2] + ext]; };
    shell(-1.3, 1.3, 20, 3, pk, { inside: [0, C[1] - 0.3, 0], tuck: false });
    g.surf(Q(20, 4), 1, (u, v) => pk(lerp(-1.3, 1.3, u), v), { dir: [0, -1, 0] });
    rim(-1.3, 1.3, 20, pk, 1, 0.005);
    // face bars
    g.bone(B.head);
    if (mid) { trim(); for (let i = -2; i <= 2; i++) { const a = i * 0.28; g.tube([skull(a, 0.33, -0.004), [Math.sin(a) * 0.115, C[1] - 0.04, C[2] + Math.cos(a) * 0.15], [Math.sin(a) * 0.09, C[1] - 0.13, C[2] + Math.cos(a) * 0.12]], 0.005, { seg: 5 }); } metal(); }
    const ch = (a, v) => [Math.sin(a) * 0.1, lerp(C[1] - 0.15, C[1] - 0.115, v), C[2] + Math.cos(a) * 0.128];
    shell(-1.2, 1.2, 14, 1, ch, { tuck: false });
  } else {
    const close = type === 'close';
    const fn = (a, v) => {
      const front = Math.max(0, Math.cos(a));
      const e = lerp(-0.95, 1.55, v);
      const p = skull(a, Math.max(e, -0.2), 0, { comb: close ? 0.03 : 0.014 });
      if (e < -0.2) { const t = (-0.2 - e) / 0.75; const k = 1 - 0.28 * Math.sin(t * 2.2) + (t > 0.8 ? (t - 0.8) * 0.8 : 0); p[0] *= k; p[2] = C[2] + (p[2] - C[2]) * k; p[1] -= t * 0.12; }
      return p;
    };
    shell(-PI, PI, 40, 16, fn, { inside: C, tuck: false, skip: (u, v) => { const a = Math.abs(lerp(-PI, PI, u)); return a < 1.05 && v < 0.47; } });
    rim(-PI, PI, 40, fn, 0, 0.006);
    // bevor / chin
    const chin = (a, v) => { const y = lerp(C[1] - 0.15, C[1] - 0.035, v); const r = lerp(0.105, 0.142, Math.sin(v * 1.6)); const k = 1 + 0.15 * Math.exp(-a * a * 5) * v; return [Math.sin(a) * r * 0.8, y, C[2] + Math.cos(a) * r * k]; };
    shell(-1.5, 1.5, 24, 6, chin, { tuck: false }); rim(-1.5, 1.5, 24, chin, 0, 0.005);
    // visor
    g.bone(B.visor);
    const vz = (a, v) => {
      const e = lerp(-0.62, 0.62, v), side = Math.pow(Math.max(0, Math.cos(a * 1.05)), 0.8);
      const ee = e * (0.25 + 0.75 * side);
      const prow = (close ? 0.05 : 0.075) * Math.exp(-Math.pow((e + 0.12) * 2.6, 2)) * Math.pow(Math.max(0, Math.cos(a)), close ? 2 : 5);
      let bellows = close && hi && e < 0 ? 0.006 * Math.cos(e * 40) * side : 0;
      const r = 0.152 + prow + bellows;
      return [Math.sin(a) * 0.122 * Math.cos(ee * 0.6), C[1] + Math.sin(ee) * 0.15 - 0.005, C[2] + Math.cos(a) * r * Math.cos(ee * 0.8)];
    };
    shell(-1.5, 1.5, 32, 20, vz, { inside: C, tuck: false, skip: mid ? (u, v) => { const a = Math.abs(lerp(-1.5, 1.5, u)); if (v > 0.6 && v < (hi ? 0.7 : 0.7) && a > 0.1 && a < 1.0) return true; return false; } : undefined });
    rim(-1.5, 1.5, 28, vz, 0, 0.005); rim(-1.5, 1.5, 28, vz, 1, 0.004, V.metal);
    if (mid) rim(-1.0, 1.0, 20, vz, 0.6, 0.005, V.metal);
    if (hi) { g.m('black'); for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) { const p = vz(0.35 + i * 0.16, 0.3 + j * 0.12); g.ell(p[0], p[1], p[2], 0.007, 0.007, 0.007, 6); } metal(); }
    for (const s of [1, -1]) { trim(); g.ell(s * 0.122, C[1] - 0.005, C[2] + 0.008, 0.008, 0.018, 0.018, 8); metal(); }
  }
  g.bone(B.head);
  if (V.plume && mid) {
    trim(); g.cyl(0, C[1] + 0.125, C[2] - 0.03, 0.014, 0.02, 0.04, 8);
    const n = hi ? 14 : 6;
    for (let i = 0; i < n; i++) {
      const sp = ((i * 0.618) % 1 - 0.5) * 2, L = 0.26 + 0.12 * ((i * 0.377) % 1), up = 0.10 + 0.07 * ((i * 0.71) % 1);
      const pale = i % 4 === 0;
      g.m('cloth', pale ? [0.75, 0.7, 0.6] : V.cloth.map((c) => Math.min(1, c * (1.1 + (i % 3) * 0.25))));
      const at = (t) => [sp * 0.09 * t, C[1] + 0.15 + Math.sin(t * 2.4) * up - t * t * t * 0.16, C[2] - 0.03 - t * L + 0.05 * Math.sin(t * 3)];
      const tw = sp * 1.2 + i;
      const fnp = (u, v) => { const p = at(v), w = (u - 0.5) * 0.075 * Math.sin(Math.min(1, v * 1.05 + 0.05) * PI) ** 0.6 * (hi ? 0.85 + 0.15 * Math.sin(v * 60 + i) : 1); return [p[0] + Math.cos(tw) * w, p[1] + Math.sin(tw) * w - Math.abs(w) * 0.5, p[2]]; };
      g.surf(2, Q(12, 5), fnp, { dir: [-Math.sin(tw), Math.cos(tw), 0], pen: (u, v) => [0.6 + 0.4 * v, 0, 0] });
      g.surf(2, Q(12, 5), fnp, { dir: [Math.sin(tw), -Math.cos(tw), 0], pen: (u, v) => [0.5 + 0.4 * v, 0, 0] });
    }
  } else if (V.plume) { g.m('cloth', V.cloth); g.ell(0, C[1] + 0.2, C[2] - 0.15, 0.05, 0.07, 0.16, 6); }
  metal();
}

function blade(g, poly, th = 0.006) {
  // flat blade in the YZ plane (x thickness); poly in [z, y]
  g.push(m4.compose([0, 0, 0], PI / 2)); // local x -> -z
  const P = poly.map(([z, y]) => [-z, y]);
  g.pen(1, 0.5, 0);
  g.slab(P, -th / 2, th / 2, { back: true });
  g.pen(); g.pop();
}

function buildWeapon(g, V, Q, hi, mid) {
  const y0 = -GRIP[1], top = 1.05;
  g.m('woodDark'); g.cyl(0, y0 + 0.05, 0, 0.017, 0.016, top - y0 - 0.1, 8, { caps: false });
  g.m('steelDark'); g.rev([[0, y0], [0.012, y0 + 0.03], [0.02, y0 + 0.12], [0.018, y0 + 0.14]], { seg: 8 });
  if (mid) {
    g.m('leather', [0.22, 0.12, 0.07]); g.cyl(0, -0.12, 0, 0.019, 0.019, 0.26, 8);
    g.m(V.trim); for (const y of [-0.13, 0.14, 0.6]) g.cyl(0, y, 0, 0.022, 0.022, 0.02, 8);
    g.m('steel'); for (const s of [-1, 1]) g.box(s * 0.017, top - 0.3, 0, 0.004, 0.5, 0.014);
  }
  g.m(V.metal, 0.8);
  const spike = (y, L, w) => { g.push(m4.compose([0, y, 0], 0, [0.45, 1, 1])); g.lathe([[0.018, 0], [w, 0.05], [w * 0.6, L * 0.5], [0, L]], { seg: 4, flat: true }); g.pop(); };
  g.cyl(0, top - 0.12, 0, 0.021, 0.02, 0.16, 8);
  if (V.weapon === 'halberd') {
    spike(top + 0.03, 0.42, 0.035);
    const ax2 = [[0.015, top - 0.01], [0.09, top + 0.01], [0.165, top + 0.075]];
    for (let i = 1; i <= 8; i++) { const t = i / 8; ax2.push([0.165 + 0.05 * Math.sin(t * PI) - t * 0.01, top + 0.075 - t * 0.28]); }
    ax2.push([0.09, top - 0.13], [0.015, top - 0.10]);
    blade(g, ax2, 0.008);
    blade(g, [[-0.015, top - 0.02], [-0.10, top - 0.04], [-0.19, top - 0.11], [-0.09, top - 0.085], [-0.015, top - 0.09]], 0.01);
  } else if (V.weapon === 'glaive') {
    const b = [[-0.02, top]];
    for (let i = 0; i <= 10; i++) { const t = i / 10; b.push([0.03 + 0.075 * Math.sin(t * PI * 0.95) * (1 - t * 0.3) - (t === 1 ? 0.06 : 0), top + 0.02 + t * 0.5]); }
    b.push([-0.025, top + 0.36], [-0.03, top + 0.2], [-0.09, top + 0.2], [-0.03, top + 0.13]);
    blade(g, b, 0.008);
  } else {
    const b = [[0, top + 0.5]]; const R = [[0.02, top + 0.42], [0.045, top + 0.25], [0.05, top + 0.14], [0.11, top + 0.17], [0.12, top + 0.12], [0.06, top + 0.07], [0.02, top + 0.02]];
    blade(g, [...b, ...R, ...R.slice().reverse().map(([z, y]) => [-z, y])], 0.01);
    g.m(V.trim); g.ball(0, top, 0, 0.03, 8);
  }
  if (mid) { // tassel
    g.m('velvet', V.cloth.map((c) => Math.min(1, c * 1.3)));
    g.surf(Q(24, 8), 4, (u, v) => { const a = u * TAU, r = lerp(0.036, 0.02, Math.pow(v, 0.7)) * (1 + 0.12 * Math.sin(a * 12)); return [Math.cos(a) * r, top - 0.27 + v * 0.13, Math.sin(a) * r]; }, { wrap: true, inside: (p) => [0, p[1], 0] });
    g.m(V.trim); g.ball(0, top - 0.14, 0, 0.026, 8);
  }
}

export function buildPlinth(mats) {
  const g = new Geo(mats, 512);
  g.m('trimDark');
  g.cblock(0, 0, 0.03, 0.86, 0.07, 0.66, 0.015);
  g.cblock(0, 0.07, 0.03, 0.78, 0.05, 0.58, 0.012);
  return g;
}
