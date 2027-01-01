// Grotesque corbels and label stops. Modelled in a unit box (height ~1) centred on y=0, back on the wall at z=0.
import { Piece } from './piece.js';
import { TAU, PI, sat, lerp, ss, rng, mix } from './util.js';
import { horn, leaf } from './parts.js';
import { fitter, tuft, teeth } from './critters.js';
import { sMaw, sEye, sEar } from './snout.js';
import { head, hair, beard } from './heads.js';

function wallPiece(seed, size, budget, o = {}) {
  return new Piece({ wall: 0, seed, grime: 0.55, wear: 0.8, budget, ao: 1.1, ...o,
    post: fitter({ fit: (mn, mx) => { const k = size / Math.max(mx[1] - mn[1], (mx[0] - mn[0]) * 0.95); return [k, [0, -(mn[1] + mx[1]) * 0.5 * k, 0]]; } }) });
}
const GB = [1480, 300, 80];
const layer = (pc, tris, o = {}) => pc.layer({ h: 0.03, tris, k: 0.05, rough: 0.3, skip: (x, y, z) => z < -0.06, ...o });
const cut = (s) => s.clip([0, 0, -0.1], [0, 0, -1]);

/** Tapered corbel block behind / beneath a carving. */
function bracket(s, w = 0.36, top = 0.42, bot = -0.5, out = 0.3, o = {}) {
  // half-round tapering console, optionally moulded
  const sq = o.sq ?? 0.5, lo = o.lo ?? 0.35;
  s.fn((x, y, z) => {
    const t = sat((y - bot) / (top - bot)), k = lerp(lo, 1, Math.pow(t, 0.6)), hw = w * k, d = out * k;
    const u = Math.abs(x) / hw, v = Math.max(z, 0) / d, l2 = Math.sqrt(u * u + v * v), l4 = Math.sqrt(Math.sqrt(u * u * u * u + v * v * v * v));
    let e = (l2 + (l4 - l2) * sq - 1) * Math.min(hw, d);
    if (o.rings) e += 0.012 * Math.sin(t * o.rings * TAU);
    return Math.max(e, bot - y, y - top);
  }, [-w - 0.02, bot, -0.15], [w + 0.02, top, out + 0.02], { k: o.k ?? 0.05, size: 0.2 });
}

/** Exaggerated humanoid mask. c = centre, u = half height. */
function mask(s, c, u, o = {}) {
  s.push(c, { s: u, rot: o.rot || [0, 0, 0] });
  const k0 = s.k; s.k = 0.1;
  const W = o.w ?? 0.72, an = o.angry ?? 0.3;
  s.ell([0, 0.15, 0], [W, 0.85, 0.75], { sq: 0.35 });
  s.ell([0, -0.4, 0.2], [W * (o.jaw ?? 0.85), 0.55, 0.6], { sq: 0.4 });
  s.both((m) => {
    const ck = o.cheek ?? 1;
    s.ell([m * W * 0.58, -0.14, 0.5], [0.23 * ck, 0.18 * ck, 0.2], { k: 0.08, rot: [0, m * 0.4, m * 0.3] });
    s.tube([[m * 0.05, 0.3 - an * 0.25, 0.75, 0.1], [m * 0.3, 0.39, 0.72, 0.125 * (o.brow ?? 1)], [m * 0.56, 0.36 + an * 0.25, 0.5, 0.09]], { k: 0.06, n: 5 });
  });
  if (o.furrow !== false) {
    s.cone([0, 0.55, 0.74], [0, 0.3, 0.84], 0.04, 0.035, { sub: 1, k: 0.05 });
    if (an < 0) for (let i = 0; i < 2; i++) s.tube([[-0.35, 0.6 + i * 0.13, 0.62 - i * 0.1, 0.03], [0, 0.66 + i * 0.13, 0.7 - i * 0.1, 0.04], [0.35, 0.6 + i * 0.13, 0.62 - i * 0.1, 0.03]], { sub: 1, k: 0.04, n: 5 });
  }
  const nl = o.nose ?? 1, nw = o.nw ?? 1;
  s.cone([0, 0.25, 0.72], [0, -0.14, 0.8 + 0.25 * nl], 0.085 * nw, 0.15 * nw, { k: 0.06 });
  s.both((m) => { s.ball([m * 0.15 * nw, -0.2, 0.74 + 0.12 * nl], 0.11 * nw, { k: 0.04 }); s.paint([m * 0.08 * nw, -0.3, 0.8 + 0.2 * nl], 0.1, { ao: 0.4 }); });
  // mouth
  const mw = o.mw ?? 0.36, mo = o.open ?? 0.15, my = -0.52, sm = o.smile ?? 0;
  s.ell([0, my, 0.6], [mw + 0.12, mo + 0.14, 0.22], { k: 0.08 });
  const mc = (t, dy = 0, dz = 0) => [t * mw, my + sm * 0.22 * t * t + dy * (1 - 0.6 * t * t), 0.8 - 0.18 * t * t * (mw / 0.4) + dz];
  const arc = (dy, dz, r) => [-1, -0.5, 0, 0.5, 1].map((t) => [...mc(t, dy, dz), r * (1 - 0.45 * t * t)]);
  s.tube(arc(mo + 0.05, -0.02, 0.08), { k: 0.04, n: 6 }); s.tube(arc(-mo - 0.05, -0.03, 0.085), { k: 0.04, n: 6 });
  s.tube(arc(0, 0.02, mo + 0.03), { sub: 1, k: 0.03, n: 8, flat: [1.8, 1], side: [0, 0, 1] });
  s.paint([0, my, 0.72], mw * 1.1, { ao: 0.3 });
  // nasolabial creases
  s.both((m) => s.tube([[m * 0.24 * nw, -0.12, 0.8, 0.03], [m * (mw * 0.9 + 0.08), -0.3, 0.74, 0.04], [...mc(m * 1.15, 0.02, 0.0), 0.03]], { sub: 1, k: 0.04, n: 5 }));
  s.ell([0, -0.9 - mo * 0.4, 0.52], [0.26, 0.17, 0.22], { k: 0.08, sq: 0.3 });
  if (o.tongue) {
    s.sweepE([[0, my - mo * 0.4, 0.6, mw * 0.42, 0.07], [0, my - mo * 0.6, 0.9, mw * 0.42, 0.075], [0, my - mo - 0.22 * o.tongue, 1.0, mw * 0.34, 0.065], [0, my - mo - 0.32 * o.tongue, 0.99, mw * 0.2, 0.05]], { k: 0.04, n: 6 });
    s.cone([0, my - mo * 0.2, 0.95], [0, my - mo - 0.25 * o.tongue, 1.08], 0.03, 0.025, { sub: 1, k: 0.03 });
  }
  s.both((m) => sEye(s, [m * 0.29, 0.14, 0.66], (o.eye ?? 0.14) * 0.9, [m * 0.3, 0.05, 1], { roll: m * an * 0.8, w: 1.3, open: (o.lid ?? 0.95) * 0.85 }));
  if (o.ears !== false) s.both((m) => sEar(s, [m * W * 0.9, 0.05, 0.05], [m * (W + (o.earL ?? 0.45)), 0.3 + (o.earUp ?? 0.2), -0.1], 0.24, [m * 0.4, 0, 1], { round: o.roundEar, th: 0.4 }));
  if (o.teeth) s.mesh((b) => teeth(b, [[-mw * 0.7, my + mo * 0.8 + sm * 0.1, 0.72], [0, my + mo, 0.8], [mw * 0.7, my + mo * 0.8 + sm * 0.1, 0.72]], o.teeth, [0, -1, 0], Math.min(0.13, mo * 0.9), 0.065), 0);
  if (o.extra) o.extra(s, mc);
  s.k = k0; s.pop();
}

// 0 — mouth puller: a grimacing head hauling its mouth wide with both hands
function puller() {
  const pc = wallPiece(41, 0.5, GB), s = layer(pc, 1250, { h: 0.028 });
  bracket(s, 0.3, 0.25, -0.56, 0.32, { sq: 0.8 });
  s.ell([0, -0.28, 0.12], [0.24, 0.14, 0.16], { k: 0.06 }); // shoulders
  mask(s, [0, 0.1, 0.2], 0.35, { w: 0.86, mw: 0.56, open: 0.13, smile: 0.6, tongue: 1, cheek: 1.3, nw: 1.3, nose: 0.8, angry: -0.35, eye: 0.165, roundEar: true, earL: 0.3, earUp: 0, jaw: 1.05, teeth: 4 });
  s.both((m) => {
    // upper arm out to a raised elbow, forearm back in to the cheek
    const sh = [m * 0.16, -0.3, 0.16], el = [m * 0.38, -0.33, 0.3], wr = [m * 0.285, -0.12, 0.41];
    s.group({ k: 0.03, ik: 0.03 }, () => {
      s.tube([[...sh, 0.075], [...mix(sh, el, 0.5), 0.068], [...el, 0.062], [...mix(el, wr, 0.4), 0.064], [...wr, 0.048]], { n: 8 });
      s.ball(el, 0.064);
      s.ell([m * 0.27, -0.075, 0.43], [0.055, 0.075, 0.05], { rot: [0, 0, -m * 0.3] });
    });
  });
  cut(s);
  pc.mesh((b) => { // fingers hooked into the mouth corners
    if (b.lod > 0) return;
    for (const m of [-1, 1]) for (let i = 0; i < 3; i++) { const y = -0.03 - i * 0.038; b.sweep([[m * 0.28, y, 0.45, 0.022], [m * 0.225, y - 0.005, 0.47, 0.021], [m * 0.18, y - 0.012, 0.43, 0.017]], { linear: true, seg: 5 }); }
  });
  return pc;
}

// 1 — foliate head (green man) disgorging leaves
function greenMan() {
  const pc = wallPiece(42, 0.5, GB), s = layer(pc, 640, { h: 0.028 });
  s.ell([0, 0, -0.02], [0.36, 0.4, 0.2]);
  mask(s, [0, 0.04, 0.17], 0.32, { w: 0.74, mw: 0.3, open: 0.12, smile: -0.2, ears: false, angry: 0.25, nose: 1.15, brow: 1.35, eye: 0.135, lid: 0.85, cheek: 1.1, jaw: 0.8 });
  // stems issuing from the mouth corners
  s.both((m) => s.tube([[m * 0.04, -0.13, 0.38, 0.035], [m * 0.14, -0.17, 0.42, 0.035], [m * 0.25, -0.14, 0.36, 0.032], [m * 0.31, -0.04, 0.28, 0.028]], { k: 0.02, n: 6 }));
  cut(s);
  pc.mesh((b) => {
    const R = rng(4), n = b.L(7, 6, 5);
    for (let i = 0; i < n; i++) {
      const a = lerp(-2.5, 2.5, i / (n - 1)), d = [Math.sin(a), Math.cos(a), 0], sg = a < 0 ? -1 : 1;
      const p = [d[0] * 0.16, d[1] * 0.2 + 0.03, 0.17 + (i % 2) * 0.04];
      leaf(b, p, [d[0], d[1], 0.25], [d[0] * 0.5, d[1] * 0.5, 1], 0.36 * R.r(0.92, 1.08), b.L(0.32, 0.36, 0.42), { lobes: 2, curl: -0.35, bend: -sg * 0.15, cup: 0.25, th: 0.05 });
    }
    if (b.lod < 2) for (const m of [-1, 1]) {
      leaf(b, [m * 0.3, -0.06, 0.29], [m * 0.45, 1, 0.1], [m * 0.3, 0, 1], 0.27, 0.22, { lobes: 2, curl: -0.2, bend: m * 0.2, th: 0.04 });
      leaf(b, [m * 0.2, -0.16, 0.39], [m * 0.5, -1, -0.1], [m * 0.2, -0.2, 1], 0.28, 0.22, { lobes: 2, curl: -0.3, bend: -m * 0.15, th: 0.04 });
    }
    if (b.lod < 2) leaf(b, [0, -0.24, 0.3], [0, -1, 0.1], [0, -0.3, 1], 0.26, 0.24, { lobes: 2, curl: -0.3, th: 0.04 });
  });
  return pc;
}

// 2 — crouching imp bearing an abacus on its head and hands
function imp() {
  const pc = wallPiece(43, 0.5, GB), s = layer(pc, 1200, { h: 0.028 });
  bracket(s, 0.3, -0.35, -0.56, 0.46, { sq: 0.9, lo: 0.45, k: 0.02 });
  s.ell([0, -0.12, 0.12], [0.2, 0.24, 0.18], { k: 0.05 });
  s.ell([0, -0.2, 0.22], [0.16, 0.14, 0.13], { k: 0.05 }); // pot belly
  s.both((m) => {
    s.group({ k: 0.025, ik: 0.03 }, () => { // splayed squatting legs
      s.cone([m * 0.1, -0.27, 0.14], [m * 0.25, -0.14, 0.34], 0.105, 0.078);
      s.ball([m * 0.25, -0.14, 0.34], 0.08);
      s.cone([m * 0.25, -0.15, 0.34], [m * 0.17, -0.31, 0.33], 0.068, 0.052);
      s.ell([m * 0.17, -0.325, 0.38], [0.065, 0.04, 0.09]);
    });
    s.group({ k: 0.03, ik: 0.03 }, () => { // arms up, palms under the slab
      s.tube([[m * 0.15, 0.0, 0.16, 0.075], [m * 0.32, 0.06, 0.24, 0.06], [m * 0.33, 0.2, 0.26, 0.058], [m * 0.3, 0.34, 0.26, 0.048]], { n: 8 });
      s.ell([m * 0.3, 0.37, 0.27], [0.065, 0.035, 0.07]);
    });
  });
  mask(s, [0, 0.15, 0.26], 0.25, { w: 0.86, mw: 0.44, open: 0.12, smile: 0.9, angry: 0.5, eye: 0.17, nw: 1.25, earL: 0.45, earUp: -0.1, teeth: 4, furrow: false });
  cut(s);
  pc.mesh((b) => {
    // moulded abacus
    const P = b.lod ? [[0.3, 0.39, 0.36, 0.6], [0.38, 0.46, 0.44, 1], [0.38, 0.53, 0.44, 1]] : [[0.28, 0.385, 0.34, 0.6], [0.33, 0.4, 0.39, 0.8], [0.38, 0.46, 0.44, 1], [0.38, 0.515, 0.44, 1], [0.365, 0.53, 0.425, 1]];
    const C = (q, i) => [[-q[0], q[1], -0.02], [-q[0], q[1], q[2]], [q[0], q[1], q[2]], [q[0], q[1], -0.02]][i].concat(q[3]);
    for (let j = 0; j < P.length - 1; j++) for (let i = 0; i < 3; i++) b.grid(1, 1, (u, v) => C(P[j + v], i + u));
    const A = P[0], Z = P[P.length - 1];
    b.quad(C(A, 0), C(A, 3), C(A, 2), C(A, 1), 0.6); b.quad(C(Z, 0), C(Z, 1), C(Z, 2), C(Z, 3));
    if (b.lod < 2) for (const m of [-1, 1]) horn(b, [[m * 0.1, 0.29, 0.36], [m * 0.15, 0.31, 0.45], [m * 0.19, 0.35, 0.53]], 0.04, { n: b.L(4, 2, 1), seg: b.L(6, 4, 3) });
  });
  return pc;
}

// 3 — ram-horned beast head
function ram() {
  const pc = wallPiece(44, 0.5, GB), s = layer(pc, 950, { h: 0.027 });
  bracket(s, 0.26, 0.2, -0.52, 0.3, { sq: 0.8 });
  s.cone([0, 0.05, 0.0], [0, 0.1, 0.2], 0.24, 0.2, { k: 0.06 });
  s.at([0, 0.14, 0.24], { rot: [0.55, 0, 0], s: 0.4 }, () => {
    sMaw(s, { len: 1.1, mw: 0.27, mh: 0.27, taper: 0.8, drop: 0.1, stop: 0.0, gape: 0.2, jaw: 1.1, jowl: 0.2, gaze: 0.45, angry: 0.45, brow: 1.3, eyeR: 0.12, eyeX: 0.36, eyeZ: 0.32, teeth: 3, toothL: 0.12, nose: 1.1, sq: 0.6,
      onJaw: (q, jl, jh) => q.mesh((b) => { for (const i of b.lod ? [0] : [-1, 0, 1]) tuft(b, [i * 0.1, -jh * 1.3, jl * 0.75], [i * 0.3, -1, 0.2], [0, 0.3, 1], 0.6 - Math.abs(i) * 0.15, 0.26, { curve: 0.15, th: 0.6, rows: b.L(4, 2, 1) }); }, 1) });
    s.ell([0, 0.4, 0.1], [0.3, 0.14, 0.3], { k: 0.08 }); // poll
  });
  cut(s);
  pc.mesh((b) => {
    for (const m of [-1, 1]) {
      const K = [[m * 0.05, 0.27, 0.26, 0.09]];
      for (let i = 0; i <= 10; i++) { const t = i / 10, a = lerp(0.3, 6.0, t), r = lerp(0.19, 0.07, t); K.push([m * (0.15 + t * 0.2 + Math.sin(a) * r * 0.6), 0.1 + Math.cos(a) * r, 0.2 - Math.sin(a) * r * 0.8, lerp(0.105, 0.022, t)]); }
      horn(b, K, 0.1, { n: b.L(18, 7, 4), seg: b.L(6, 4, 3), rings: 9, cap0: true });
    }
  });
  return pc;
}
export const GROTESQUES = [puller, greenMan, imp, ram];

// ------------------------------------------------------------------ label stops
const LB = [1300, 260, 70];
function stopPiece(seed, o, extra, more) {
  const pc = wallPiece(seed, 0.18, LB, { ao: 1.0 });
  const c = [0, 0.05, 0.36], rot = o.rot || [0.12, 0, 0];
  pc.solid({ lods: [more ? 1000 : 1250, more ? 200 : 250, 60], focus: [[[0, 0.0, 0.72], 0.28, 8]], aw: 2, eps: 1e-3 }, (b) => {
    b.at(c, { rot }, () => { head(b, { q: 1, k: 1.4, maxA: 1.9, neckLen: 0.75, ears: false, eye: 1.2, brow: 1.4, ...o }); extra(b); });
    // necking back into the wall
    b.sweep([[0, -0.75, 0.3, 0.12, 0.12], [0, -0.55, 0.25, 0.24, 0.26], [0, -0.2, 0.12, 0.3, 0.3], [0, 0.3, 0.1, 0.3, 0.3]], { n: 5, seg: 10, cap0: true, ao: () => 0.8 });
  });
  if (more) pc.mesh((b) => b.at(c, { rot }, () => more(b)));
  return pc;
}
export const LABEL_STOPS = [
  // crowned king
  () => stopPiece(51, { stern: 0.5, yMax: 0.36, nose: 1.2 }, (b) => { hair(b, { style: 'bob', len: 0.3, vol: 1.3, n: 10 }); beard(b, { len: 0.34, w: 1.1, tipW: 0.1 }); }, (b) => {
    b.at([0, 0.24, -0.05], () => {
      const n = b.L(24, 12, 6);
      b.grid(n, b.L(4, 2, 1), (u, v, i, j) => {
        const a = u * TAU, pk = b.lod === 2 ? 0 : (i % (n / 6 | 0 || 1) === 0 ? 1 : (n === 24 && i % 2 === 0 ? 0.45 : 0));
        const rows = b.L(4, 2, 1), q = rows === 4 ? j : [0, rows === 2 ? 1 : 2, 2][j];
        const r = [0.41, 0.45, 0.47, 0.42, 0.36][q], y = [0, 0.14, 0.22 + pk * 0.16, 0.22 + pk * 0.16, 0.14][q];
        return [Math.sin(a) * r, y, Math.cos(a) * r * 1.15, q === 0 || q === 4 ? 0.65 : 1];
      }, { wrap: true });
      b.lathe([[0.4, 0.15], [0.3, 0.3], [0, 0.36]], b.L(10, 6, 4), { sz: 1.15 });
    });
  }),
  // lady in a wimple and fillet
  () => stopPiece(52, { fem: 1, smile: 0.6, yMax: 0.36, maxA: 1.5 }, (b) => {
    const W = (u, v, inset) => {
      const y = lerp(-0.85, 0.6, v);
      const r = Math.max(0, (y > 0.1 ? 0.43 * Math.sqrt(Math.max(0, 1 - ((y - 0.1) / 0.5) ** 2)) : lerp(0.43, 0.36, ss(0.1, -0.5, y)) + 0.12 * ss(-0.5, -0.85, y)) - inset);
      const q = sat((y + 0.58) / 0.9), op = 0.95 * Math.sqrt(Math.sin(PI * q));
      const a = lerp(op, TAU - op, u), g = inset ? 0 : 0.025 * Math.sin(u * 44) * (1 - ss(0.2, 0.6, v));
      return [Math.sin(a) * (r + g), y, Math.cos(a) * (r + g) * 1.18 - 0.04, inset ? 0.55 : 0.85 + g * 6];
    };
    // one closed strip: outer surface, rolled edge, short lining
    b.grid(26, 14, (u, v, i) => (i === 0 ? W(0, v, 0.16) : i === 1 ? W(0, v, 0.06) : i === 26 ? W(1, v, 0.16) : i === 25 ? W(1, v, 0.06) : W((i - 2) / 22, v, 0)));
  }, (b) => b.at([0, 0.22, -0.04], { rot: [-0.1, 0, 0] }, () => b.lathe([[0.4, -0.01, 0.7], [0.465, 0.03], [0.46, 0.13], [0.38, 0.17]], b.L(14, 7, 5), { sz: 1.18 }))),
  // grinning bald knave with big ears — built in SDF
  () => {
    const pc = wallPiece(53, 0.18, LB), s = layer(pc, 1050, { h: 0.032 });
    s.cone([0, -0.1, -0.1], [0, 0.0, 0.25], 0.3, 0.3);
    bracket(s, 0.26, 0.0, -0.55, 0.3, { rings: 2, sq: 0.6 });
    mask(s, [0, 0.05, 0.3], 0.42, { w: 0.78, mw: 0.42, open: 0.07, smile: 1.1, cheek: 1.4, nw: 1.35, nose: 1.1, angry: -0.4, eye: 0.15, roundEar: true, earL: 0.4, earUp: 0.1, rot: [0.1, 0, 0] });
    cut(s);
    return pc;
  },
];
