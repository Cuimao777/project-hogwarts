// Heraldic guardian beasts seated on their haunches. Canonical height 1.5, base at y=0, facing +Z.
import { Piece } from './piece.js';
import { TAU, PI, lerp, ss, add, sub, mad, norm, mix, rng, spline } from './util.js';
import { horn, featherWing, shieldPts, starPts } from './parts.js';
import { XM, fitter, tuft, plinth } from './critters.js';
import { sMaw, sEye, sPaw, sHoof, sEar } from './snout.js';

const Y0 = 0.11, G = (x, w) => Math.exp(-(x * x) / (w * w));
// zc: centre of the plinth in authoring space; the finished piece is centred on the origin.
function newPiece(seed, zc = 0) {
  return new Piece({ ground: 0, seed, grime: 0.5, wear: 0.7, budget: [5900, 1200, 300], post: fitter({ fit: (mn, mx) => { const k = 1.5 / mx[1]; return [k, [0, 0, -zc * k]]; } }) });
}
const P3 = (x, y, z, ...r) => [x, Y0 + y, z, ...r];
const bodyLayer = (pc, tris = 2300, o = {}) => pc.layer({ h: 0.026, tris, k: 0.06, rough: 0.25, skip: (x, y) => y < Y0 - 0.015, ...o });
const headLayer = (pc, c, r, tris = 1500, h = 0.0145) => pc.layer({ h, tris, k: 0.05, rough: 0.15, focus: [[c, r, 2]] });

/** Seated quadruped body as one fused SDF mass. */
function seated(s, o = {}) {
  const w = o.w ?? 1, ch = o.chest ?? 1, wa = o.waist ?? 1, ln = o.lean ?? 0, hk = o.haunch ?? 1, up = o.up ?? 1;
  const Q = (x, y, z, ...r) => P3(x, y * up, z, ...r);
  s.k = 0.06;
  const neck = (o.neck || [Q(0, 1.0, 0.1 + ln, 0.125 * w)]).map((k) => [...k.slice(0, 4), 1, 1]);
  s.tube([Q(0, 0.13, -0.26, 0.15 * w, 1.05, 0.9), Q(0, 0.24, -0.2, 0.2 * w, 1.05, 1.0), Q(0, 0.4, -0.1, 0.175 * w * wa, 1.0, 1.08), Q(0, 0.58, -0.02 + ln * 0.5, 0.2 * w * ch, 0.98, 1.18), Q(0, 0.74, 0.04 + ln, 0.2 * w * ch, 1.02, 1.12), Q(0, 0.87, 0.07 + ln, 0.155 * w, 1, 1.05), ...neck], { side: [1, 0, 0], n: 10 });
  s.ell(Q(0, 0.16, -0.12), [0.15 * w, 0.16, 0.2], { k: 0.08 }); // monolithic belly
  s.both((m) => {
    s.ell(Q(m * 0.08 * w, 0.64, 0.16 + ln), [0.09 * w * ch, 0.14, 0.1], { k: 0.035 }); // pectoral
    s.ell(Q(m * 0.14 * w * ch, 0.76, 0.0 + ln), [0.085, 0.15, 0.12], { rot: [0.5, 0, m * 0.15], k: 0.035 }); // scapula
    const hx = m * 0.175 * w;
    s.group({ k: 0.03, ik: 0.04 }, () => {
      s.ell(P3(hx * 0.95, 0.2, -0.2), [0.115 * hk, 0.165 * hk, 0.16 * hk]);
      s.limb(P3(hx * 0.9, 0.15, -0.3), P3(hx * 1.15, 0.39, 0.08), 0.11 * hk, 0.145 * hk);
      s.cone(P3(hx * 1.15, 0.36, 0.05), P3(hx * 1.18, 0.1, -0.19), 0.078 * hk, 0.058, { k: 0.03 });
      s.cone(P3(hx * 1.18, 0.07, -0.22), P3(hx * 1.22, 0.065, 0.06), 0.056, 0.056, { k: 0.025 });
      // muscle split on the thigh
      s.tube([P3(hx + m * 0.13 * hk, 0.19, -0.26, 0.008), P3(hx + m * 0.15 * hk, 0.26, -0.13, 0.016), P3(hx + m * 0.14 * hk, 0.34, -0.02, 0.008)], { sub: 1, k: 0.025, n: 4 });
    });
    (o.foot || sPaw)(s, P3(hx * 1.22, 0, 0.09), [m * 0.12, 0, 1], 0.072 * (o.pawK ?? 1));
  });
  s.tube([Q(0, 0.32, -0.41, 0.015), Q(0, 0.55, -0.26, 0.02), Q(0, 0.8, -0.18 + ln, 0.015)], { sub: 1, k: 0.03, n: 5 });
  if (o.ribs) s.disp((x, y, z) => { const k = G(y - Y0 - 0.47 * up, 0.09) * ss(0.1, 0.16, Math.abs(x)); return k * 0.006 * o.ribs * Math.sin((y * 0.8 + z * 0.6) * 100); }, [-0.3, Y0 + 0.3, -0.3], [0.3, Y0 + 0.68, 0.3], 0.01);
}
function foreleg(s, K, r) {
  const [a, e, w] = K;
  s.group({ k: 0.04, ik: 0.03 }, () => {
    s.tube([[...add(a, [-a[0] * 0.3, r, -r * 0.3]), r * 1.3], [...a, r * 1.45], [...mix(a, e, 0.55), r * 1.28], [...e, r * 1.08], [...mix(e, w, 0.3), r * 1.05], [...mix(e, w, 0.75), r * 0.84], [...w, r * 0.86]], { n: 8 });
    s.limb(mix(a, e, -0.1), mix(a, e, 1.0), r * 1.15, r * 1.6, { up: [0, 0, 1] });
    s.ball(add(e, [0, 0.01, -r * 0.7]), r * 0.62);
  });
}
function finish(s) { s.clip([0, Y0 - 0.03, 0], [0, -1, 0]); }

function shield(b, c, rot, w, h, charge) {
  b.at(c, { rot }, () => {
    const n = b.L(8, 4, 2), P = shieldPts(w, h, n);
    const v0 = b.nv, F = b.F;
    b.prism(P, -0.025, 0.025, { bevel: b.lod ? 0 : 0.014, inset: 0.92, dome: 0.02, smooth: false });
    if (b.lod === 0) { const A = shieldPts(w * 0.9, h * 0.9, 8), B = shieldPts(w * 0.8, h * 0.8, 8), C = shieldPts(w * 0.85, h * 0.85, 8); b.grid(A.length, 2, (u, v, i, j) => { const p = [A, C, B][j][i % A.length]; return [p[0], p[1] + 0.004, j === 1 ? 0.05 : 0.03, j === 1 ? 1 : 0.7]; }, { wrap: true, face: [0, 0, 1] }); }
    if (b.lod < 2 && charge) charge(b);
    const [ax, , az] = F.A; // bow the shield
    for (let i = v0 * 3; i < b.P.length; i += 3) { const x = (b.P[i] - F.o[0]) * ax[0] + (b.P[i + 1] - F.o[1]) * ax[1] + (b.P[i + 2] - F.o[2]) * ax[2], k = -x * x * 1.2; b.P[i] += az[0] * k; b.P[i + 1] += az[1] * k; b.P[i + 2] += az[2] * k; }
  });
}

// ------------------------------------------------------------------ lion
function lion() {
  const zc = 0.02, pc = newPiece(21, zc), s = bodyLayer(pc, 1900);
  seated(s, { w: 1.05, chest: 1.1, waist: 0.92, ribs: 0.8, neck: [P3(0, 1.02, 0.1, 0.13)] });
  foreleg(s, [P3(0.14, 0.72, 0.07), P3(0.16, 0.44, 0.07), P3(0.15, 0.1, 0.2)], 0.08);
  sPaw(s, P3(0.15, 0, 0.24), [0, 0, 1], 0.085);
  foreleg(s, [P3(-0.15, 0.72, 0.07), P3(-0.25, 0.5, 0.11), P3(-0.2, 0.62, 0.3)], 0.075);
  sPaw(s, P3(-0.2, 0.585, 0.33), [0.25, -0.2, 1], 0.078, { curl: 0.6, up: [0, 1, 0.2] });
  s.tube([P3(0, 0.14, -0.34, 0.05), P3(0.12, 0.05, -0.42, 0.038), P3(0.3, 0.04, -0.33, 0.034), P3(0.36, 0.04, -0.12, 0.032), P3(0.35, 0.05, 0.06, 0.03)], { k: 0.03, n: 12 });
  // mane core
  s.ell(P3(0, 1.06, 0.06), [0.25, 0.25, 0.2], { k: 0.06 });
  s.ell(P3(0, 0.84, 0.13), [0.2, 0.2, 0.16], { k: 0.08 });
  s.cone(P3(0, 0.8, 0.16), P3(0, 0.62, 0.2), 0.13, 0.05, { k: 0.06 });
  finish(s);
  const hc = P3(0, 1.1, 0.15), hs = 0.34, h = headLayer(pc, add(hc, [0, 0, 0.15]), 0.15, 1400);
  h.at(hc, { rot: [0.06, 0, 0], s: hs }, () => {
    sMaw(h, { len: 0.98, mw: 0.3, mh: 0.25, taper: 1.0, jowl: 1, gape: 0.36, stop: 0.6, gaze: 0.85, sq: 0.7, chin: 0.3, snarl: 0.8, angry: 0.35, eyeR: 0.1, brow: 1.15, drop: 0.08 });
    h.both((m) => sEar(h, [m * 0.36, 0.28, -0.05], [m * 0.52, 0.52, -0.08], 0.14, [m * 0.3, 0, 1], { round: true, th: 0.5 }));
  });
  pc.mesh((b) => {
    plinth(b, 0.86, 0.98, Y0, { z: zc });
    if (b.lod < 2) tuft(b, P3(0.35, 0.05, 0.04), [-0.1, 0.35, 1], [0.3, 1, 0], 0.17, 0.1, { th: 0.7, curve: 0.2 });
    mane(b, P3(0, 1.1, 0.16));
    shield(b, P3(-0.13, 0.3, 0.4), [-0.1, -0.3, 0.05], 0.46, 0.58, (q) => {
      for (const m of [-1, 1]) q.box([m * 0.08, -0.03, 0.045], [0.115, 0.026, 0.016], { rot: [0, 0, -m * 0.72], c: 0 });
      if (q.lod === 0) for (const [x, y] of [[-0.115, 0.16], [0.115, 0.16], [0, -0.14]]) q.at([x, y, 0], () => q.prism(starPts(0.052, 5, 0.45), 0.02, 0.058, { back: false, dome: 0.014 }));
    });
  });
  return pc;
}
function mane(b, c) {
  const R = rng(5);
  if (b.lod === 2) { b.at(add(c, [0, -0.03, -0.06]), { rot: [PI / 2, 0, 0] }, () => b.lathe([[0.2, -0.22], [0.33, -0.05], [0.3, 0.08], [0.14, 0.14]], 7)); return; }
  const rows = b.lod ? [[0.17, 0.03, 9, 0.2, 0.16, 0], [0.22, -0.1, 9, 0.25, 0.18, 2]] : [[0.165, 0.07, 11, 0.17, 0.115, 0], [0.205, 0.0, 12, 0.22, 0.135, 1], [0.235, -0.09, 12, 0.25, 0.15, 2], [0.21, -0.18, 10, 0.25, 0.16, 3]];
  for (const [r, dz, n, L, w, j] of rows) for (let i = 0; i < n; i++) {
    const a = ((i + (j % 2) * 0.5 + R.r(-0.15, 0.15)) / n) * TAU, ca = Math.cos(a), sa = Math.sin(a);
    if (j === 3 && ca < -0.6) continue;
    if (j === 0 && ca < -0.8) continue;
    const rad = [sa, ca, 0], p = [c[0] + sa * r, c[1] + ca * r * 1.02 - j * 0.025, c[2] + dz];
    const fall = 0.25 + j * 0.3;
    const dir = norm([sa * (1 - j * 0.15), ca * (0.8 - j * 0.15) - fall - (ca < 0 ? 0.5 : 0), -0.55 - j * 0.3 + (ca < -0.5 ? 0.6 : 0)]);
    const nrm = norm([sa * (0.4 + j * 0.3), ca * (0.4 + j * 0.3) + 0.2, 1 - j * 0.3]);
    tuft(b, mad(p, rad, -0.03), dir, nrm, L * R.r(0.9, 1.15) * (ca < -0.4 ? 1.2 : ca > 0.7 ? 0.85 : 1), w, { curve: (sa >= 0 ? -1 : 1) * R.r(0.25, 0.4) * (j % 2 ? -0.8 : 1), lift: 0.13, th: 0.4, rows: b.L(4, 2, 1), droop: 0.12 * j, sink: 0.2 });
  }
  if (b.lod === 0) for (let j = 0; j < 3; j++) for (let i = 0; i < 5 - j; i++) {
    const x = (i - (4 - j) / 2) * 0.08;
    tuft(b, [c[0] + x, c[1] - 0.24 - j * 0.1, c[2] + 0.13 - Math.abs(x) * 0.35 - j * 0.01], [x * 1.5, -1, 0.05], [x * 3, 0.3, 1], 0.2 - j * 0.02, 0.12, { curve: (i % 2 ? 1 : -1) * 0.25, lift: 0.14, th: 0.42, rows: 3, sink: 0.2 });
  }
}

// ------------------------------------------------------------------ winged boar
function boar() {
  const zc = 0.02, pc = newPiece(22, zc), s = bodyLayer(pc, 1900);
  seated(s, { w: 1.18, chest: 1.18, waist: 1.08, haunch: 1.08, lean: 0.02, foot: sHoof, pawK: 1.0, neck: [P3(0, 0.97, 0.16, 0.17)] });
  for (const m of [-1, 1]) {
    foreleg(s, [P3(m * 0.16, 0.7, 0.09), P3(m * 0.18, 0.43, 0.1), P3(m * 0.165, 0.12, 0.23)], 0.082);
    sHoof(s, P3(m * 0.165, 0, 0.25), [0, 0, 1], 0.082);
  }
  s.tube([P3(0, 0.6, -0.12, 0.15), P3(0, 0.86, -0.01, 0.22), P3(0, 0.99, 0.14, 0.195), P3(0, 0.97, 0.26, 0.15)], { k: 0.07, n: 8 });
  s.disp((x, y, z) => 0.006 * Math.sin(Math.atan2(x, y - Y0 - 0.8) * 22 + z * 20 + Math.sin(z * 13)), [-0.5, Y0, -0.6], [0.5, Y0 + 1.3, 0.6], 0.01);
  s.tube([P3(0, 0.16, -0.36, 0.035), P3(0.05, 0.1, -0.44, 0.028), P3(0.14, 0.04, -0.43, 0.026), P3(0.2, 0.03, -0.36, 0.024)], { k: 0.03, n: 6 });
  finish(s);
  const hc = P3(0, 1.0, 0.21), hs = 0.37, h = headLayer(pc, add(hc, [0, -0.05, 0.2]), 0.18, 1400, 0.015);
  h.at(hc, { rot: [0.25, 0, 0], s: hs }, () => {
    const M = sMaw(h, { W: 0.5, H: 0.5, len: 1.22, mw: 0.31, mh: 0.29, taper: 0.7, drop: 0.08, stop: 0.0, my: -0.1, gape: 0.22, jowl: 0, cheek: 1.35, nose: 0, eyeR: 0.075, eyeX: 0.33, eyeY: 0.14, eyeZ: 0.36, gaze: 0.35, angry: 0.45, teeth: 3, fangs: false, toothL: 0.08, jawL: 0.85, snarl: 0.8 });
    const y = M.my(1);
    h.cyl([0, y, M.L - 0.16], 0.19, 0.2, 0.14, { rot: [PI / 2, 0, 0], r: 0.04, k: 0.05 });
    h.both((m) => { h.ell([m * 0.08, y, M.L - 0.01], [0.042, 0.06, 0.07], { sub: 1, k: 0.015 }); h.paint([m * 0.08, y, M.L - 0.03], 0.09, { ao: 0.25 }); });
    h.both((m) => sEar(h, [m * 0.28, 0.32, -0.05], [m * 0.55, 0.78, 0.05], 0.17, [m * 0.4, 0.1, 1]));
    h.mesh((b) => {
      for (const m of [-1, 1]) {
        const z = M.mz(0.7), y0 = M.lipY(0.7);
        horn(b, [[m * 0.1, y0 - 0.12, z], [m * 0.28, y0 - 0.1, z + 0.07], [m * 0.42, y0 + 0.06, z + 0.1], [m * 0.44, y0 + 0.28, z + 0.03], [m * 0.38, y0 + 0.4, z - 0.08]], 0.09, { n: b.L(9, 4, 2), seg: b.L(7, 5, 3) });
        if (b.lod === 0) horn(b, [[m * 0.16, y0 + 0.02, z - 0.14], [m * 0.32, y0 + 0.04, z - 0.12], [m * 0.4, y0 + 0.2, z - 0.18]], 0.055, { n: 4, seg: 5 });
        if (b.lod === 0) for (let i = 0; i < 4; i++) tuft(b, [m * 0.5, 0.0 - i * 0.13, 0.15 - i * 0.04], [m * 0.5, -0.6, -1], [m, 0, 0.3], 0.45, 0.22, { curve: 0.2 * m, th: 0.4, rows: 3 });
      }
    });
  });
  pc.mesh((b) => {
    plinth(b, 0.9, 1.0, Y0, { z: zc });
    if (b.lod < 2) { // bristle crest: a shingled ridge of swept locks
      const K = [P3(0, 1.13, 0.32), P3(0, 1.16, 0.16), P3(0, 1.08, -0.02), P3(0, 0.91, -0.16), P3(0, 0.7, -0.24), P3(0, 0.48, -0.3)];
      const n = b.L(12, 6, 0), C = b.lod ? [0, 0.85] : [0, 0.55, 0.92], nc = C.length, W = n * nc;
      const rows = [0, 0.6, 1];
      const pt = (i, j, sg) => {
        const f = Math.floor(i / nc), c = C[i % nc], u = (f + c) / n, v = rows[j];
        const p = spline(K, u), T = norm(sub(spline(K, Math.min(1, u + 0.05)), spline(K, Math.max(0, u - 0.05)))), N = [0, -T[2], T[1]];
        const L = (0.07 + 0.1 * Math.sin(PI * Math.min(1, u * 1.1 + 0.25))) * (0.55 + 0.6 * c) * (f % 2 ? 0.88 : 1);
        const q = mad(mad(p, N, -0.05 + (L + 0.05) * v), T, 0.07 * v * v);
        const th = (0.05 * (1 - v) + 0.008) * (0.6 + 0.6 * c);
        return [q[0] + sg * th + (f % 2 ? 0.01 : -0.01) * v, q[1], q[2], lerp(0.6, 1, v) * lerp(0.7, 1, c)];
      };
      for (const sg of [1, -1]) b.grid(W - 1, 2, (u, v, i, j) => pt(i, j, sg), { face: [sg, 0, 0] });
      b.grid(W - 1, 1, (u, v, i, j) => pt(i, 2, j ? 1 : -1), { face: [0, 1, -0.5] });
    }
    for (const m of [-1, 1]) {
      const arm = XM(m, [P3(0.15, 0.8, -0.03), P3(0.33, 0.93, -0.12), P3(0.46, 1.15, -0.12), P3(0.55, 1.34, -0.2)]);
      featherWing(b, arm, (t) => [m * lerp(0.35, 0.6, t), lerp(-0.8, 0.5, ss(0.1, 1, t)), -1 + t * 0.35], (t) => lerp(0.4, 0.52, Math.sin(t * PI * 0.7)), [m * 0.8, 0.1, 0.6], { n: 9, r: 0.055, cov: 0.42 });
    }
  });
  return pc;
}

// ------------------------------------------------------------------ eagle
function eagle() {
  const zc = -0.03, pc = newPiece(23, zc), s = bodyLayer(pc, 1700, { h: 0.022 });
  s.sweepE([P3(0, 0.2, -0.2, 0.1, 0.08), P3(0, 0.36, -0.11, 0.19, 0.17), P3(0, 0.56, -0.01, 0.235, 0.22), P3(0, 0.75, 0.05, 0.22, 0.205), P3(0, 0.9, 0.06, 0.155, 0.155), P3(0.0, 1.03, 0.07, 0.128, 0.13)], { n: 10 });
  s.ell(P3(0, 0.66, 0.12), [0.19, 0.21, 0.155], { k: 0.08 });
  s.both((m) => {
    s.ell(P3(m * 0.16, 0.8, -0.02), [0.1, 0.11, 0.12], { k: 0.06 });
    s.tube([P3(m * 0.1, 0.48, -0.02, 0.125), P3(m * 0.135, 0.33, 0.05, 0.11), P3(m * 0.14, 0.18, 0.09, 0.07)], { k: 0.07, n: 6 });
  });
  // scalloped breast feathers
  s.disp((x, y, z) => {
    const a = Math.atan2(x, z - (y - Y0 - 0.5) * 0.4), yy = -y * 9, row = Math.floor(yy), xx = a * 2.0 + (row & 1) * 0.5, fx = xx - Math.floor(xx) - 0.5, fy = yy - row;
    const e = fy * 0.9 + fx * fx * 1.8; return e > 1 ? 0.008 : 0.008 - 0.017 * e * e;
  }, [-0.4, Y0 + 0.15, -0.4], [0.4, Y0 + 1.0, 0.4], 0.014);
  finish(s);
  const hc = P3(0.01, 1.08, 0.1), hs = 0.4, yaw = 0.75, h = headLayer(pc, add(hc, [Math.sin(yaw) * 0.12, 0, Math.cos(yaw) * 0.12]), 0.15, 1100, 0.013);
  h.at(hc, { rot: [0.05, yaw, 0], s: hs }, () => eagleHead(h));
  pc.mesh((b) => {
    plinth(b, 0.84, 0.9, Y0, { z: zc });
    for (const m of [-1, 1]) {
      const o = P3(m * 0.14, 0.06, 0.12);
      b.sweep([[...P3(m * 0.14, 0.24, 0.09), 0.058], [...P3(m * 0.14, 0.13, 0.1), 0.048], [...o, 0.054]], { n: b.L(3, 2, 1), seg: b.L(8, 5, 4) });
      for (let i = -1; i <= 2; i++) {
        if (b.lod === 2 && i !== 0) continue;
        const back = i === 2, a = back ? PI + m * 0.3 : i * 0.55, dx = Math.sin(a), dz = Math.cos(a), L = back ? 0.12 : i ? 0.15 : 0.18, k = b.lod ? 1.3 : 1;
        const at = (l, y, r) => [o[0] + dx * l, Y0 + y, o[2] + dz * l, r * k];
        b.sweep([[...o, 0.036 * k], at(L * 0.5, 0.058, 0.033), at(L, 0.042, 0.027), at(L + 0.05, 0.048, 0.02), at(L + 0.075, 0.0, 0.004)], { n: b.L(5, 3, 1), seg: b.L(5, 4, 3) });
      }
      if (b.lod === 0) for (let i = 0; i < 5; i++) { // feathered breeches
        const a = (i / 5) * TAU, c = Math.cos(a), sn = Math.sin(a);
        tuft(b, P3(m * 0.14 + sn * 0.07, 0.27, 0.07 + c * 0.07), [sn * 0.15, -1, c * 0.15 + 0.1], [sn, 0, c], 0.15, 0.1, { curve: 0.1, lift: 0.1, th: 0.35, rows: 3 });
      }
    }
    // tail fan braced on the plinth
    featherWing(b, [P3(-0.07, 0.32, -0.15), P3(0, 0.3, -0.17), P3(0.07, 0.32, -0.15)], (t) => [(t - 0.5) * 1.1, -0.85, -0.8], () => 0.4, [0, 0.6, -1], { n: 5, r: 0.04, cov: 0.35, bend: 0, bow: 0.04, split: 0.14, lead: false });
    for (const m of [-1, 1]) {
      // wings raised in a heraldic display, kept compact enough for a pier
      const arm = XM(m, [P3(0.14, 0.82, -0.03), P3(0.32, 0.9, -0.12), P3(0.45, 1.12, -0.13), P3(0.55, 1.33, -0.18)]);
      const down = (t) => { const a = lerp(-1.35, 0.7, Math.pow(t, 1.1)); return [m * Math.cos(a) * 0.8, Math.sin(a), -0.4]; };
      featherWing(b, arm, down, (t) => lerp(0.54, 0.52, t) * (t < 0.25 ? lerp(0.6, 1, t / 0.25) : 1) * (t > 0.85 ? lerp(1, 0.85, (t - 0.85) / 0.15) : 1), [m * 0.4, 0, 1], { n: 10, r: 0.06, cov: 0.42, split: 0.22 });
    }
  });
  return pc;
}
function eagleHead(h) {
  h.k = 0.06;
  h.ell([0, 0, 0], [0.36, 0.36, 0.46], { sq: 0.3 });
  h.cone([0, -0.1, -0.1], [0, -0.55, -0.22], 0.32, 0.26, { k: 0.1 });
  h.both((m) => {
    h.ell([m * 0.2, -0.14, 0.08], [0.16, 0.18, 0.26], { k: 0.06 });
    h.tube([[m * 0.08, 0.14, 0.46, 0.06], [m * 0.25, 0.2, 0.3, 0.085], [m * 0.34, 0.24, 0.02, 0.06]], { k: 0.05, n: 5 }); // fierce brow shelf
  });
  // deep hooked beak, closed
  h.sweepE([[0, 0.0, 0.28, 0.22, 0.24], [0, 0.03, 0.55, 0.17, 0.21], [0, 0.01, 0.78, 0.12, 0.16], [0, -0.1, 0.93, 0.075, 0.1], [0, -0.28, 0.93, 0.035, 0.04]], { k: 0.05, n: 10, sq: 0.3 });
  h.sweepE([[0, -0.16, 0.25, 0.18, 0.12], [0, -0.17, 0.55, 0.13, 0.1], [0, -0.15, 0.78, 0.08, 0.07]], { k: 0.04, n: 5 });
  h.both((m) => {
    h.tube([[m * 0.26, -0.13, 0.22, 0.03], [m * 0.17, -0.12, 0.5, 0.03], [m * 0.1, -0.13, 0.78, 0.025]], { sub: 1, k: 0.02, n: 5 });
    h.paint([m * 0.17, -0.12, 0.5], 0.12, { ao: 0.5 });
    h.ball([m * 0.16, 0.08, 0.52], 0.035, { sub: 1, k: 0.01 });
    sEye(h, [m * 0.27, 0.07, 0.24], 0.085, [m, 0.05, 0.55], { roll: m * 0.3, round: true, w: 1.15, open: 0.95 });
  });
  h.disp((x, y, z) => (z < 0.1 ? 0.012 * Math.sin(Math.atan2(x, y) * 14 + z * 12) * Math.min(1, (0.1 - z) * 5) : 0), [-0.5, -0.9, -0.7], [0.5, 0.5, 0.1], 0.015);
}

// ------------------------------------------------------------------ hound
function hound() {
  const zc = 0.02, pc = newPiece(24, zc), s = bodyLayer(pc, 3000);
  seated(s, { w: 1.0, chest: 1.12, waist: 0.82, haunch: 1.0, ribs: 1.2, up: 1.05, neck: [P3(0, 1.04, 0.1, 0.13), P3(0, 1.15, 0.12, 0.115)] });
  s.both((m) => s.cone(P3(m * 0.07, 1.12, 0.14), P3(m * 0.05, 0.85, 0.22), 0.04, 0.05, { k: 0.04 }));
  for (const m of [-1, 1]) {
    foreleg(s, [P3(m * 0.13, 0.75, 0.08), P3(m * 0.145, 0.46, 0.08), P3(m * 0.135, 0.1, 0.22)], 0.074);
    sPaw(s, P3(m * 0.13, 0, 0.26), [0, 0, 1], 0.08);
  }
  s.tube([P3(0, 0.14, -0.33, 0.05), P3(-0.12, 0.05, -0.42, 0.042), P3(-0.29, 0.04, -0.32, 0.038), P3(-0.34, 0.04, -0.1, 0.034), P3(-0.32, 0.04, 0.12, 0.026)], { k: 0.03, n: 12 });
  finish(s);
  const hc = P3(0, 1.21, 0.13), hs = 0.34, rot = [0.1, -0.3, 0], h = headLayer(pc, add(hc, [-0.05, 0, 0.18]), 0.17, 1800, 0.014);
  h.at(hc, { rot, s: hs }, () => {
    sMaw(h, { W: 0.47, H: 0.44, D: 0.56, len: 1.28, mw: 0.25, mh: 0.24, taper: 0.95, drop: 0.07, stop: 0.8, gape: 0, jowl: 0.8, jaw: 1.15, cheek: 1.05, my: -0.14, eyeR: 0.09, eyeX: 0.25, eyeY: 0.14, eyeZ: 0.42, gaze: 0.7, angry: 0.25, brow: 1.2, teeth: 0, nose: 1.25, sq: 0.55 });
    h.cone([0, -0.15, -0.2], [0, -0.55, -0.3], 0.32, 0.3, { k: 0.1 });
    h.ell([0, 0.36, -0.25], [0.16, 0.12, 0.25], { k: 0.1 }); // occiput
    // long pendant ears, folded over at the root
    h.both((m) => {
      h.group({ k: 0.04, ik: 0.06 }, () => {
        h.sweepE([[m * 0.28, 0.3, -0.1, 0.14, 0.08], [m * 0.47, 0.24, -0.08, 0.2, 0.08], [m * 0.57, 0.02, -0.04, 0.22, 0.07], [m * 0.6, -0.28, 0.03, 0.25, 0.065], [m * 0.59, -0.52, 0.08, 0.21, 0.06], [m * 0.57, -0.68, 0.1, 0.1, 0.05]], { side: [m * 0.6, 0, 1], n: 10 });
        h.tube([[m * 0.63, 0.05, 0.0, 0.02], [m * 0.67, -0.25, 0.06, 0.035], [m * 0.65, -0.5, 0.11, 0.02]], { sub: 1, k: 0.04, n: 5 });
      });
      h.paint([m * 0.5, -0.35, 0.08], 0.32, { ao: 0.55 });
    });
  });
  pc.mesh((b) => {
    plinth(b, 0.84, 0.98, Y0, { z: zc });
    // studded collar with a pendant medallion
    b.at(P3(0, 0.97, 0.1), { rot: [0.4, 0, 0] }, () => {
      const r = 0.158, seg = b.L(16, 8, 6);
      b.lathe(b.lod ? [[r - 0.03, -0.04, 0.7], [r + 0.015, 0], [r - 0.03, 0.04, 0.7]] : [[r - 0.03, -0.045, 0.6], [r + 0.012, -0.04], [r + 0.016, -0.028], [r + 0.006, -0.02, 0.8], [r + 0.006, 0.02, 0.8], [r + 0.016, 0.028], [r + 0.012, 0.04], [r - 0.03, 0.045, 0.6]], seg, { sz: 1.08 });
      if (b.lod === 0) for (let i = 0; i < 10; i++) { const a = ((i + 0.5) / 10) * TAU; b.ball([Math.sin(a) * (r + 0.008), 0, Math.cos(a) * (r + 0.008) * 1.08], 0.017, 5); }
    });
    if (b.lod < 2) b.at(P3(0, 0.86, 0.285), { rot: [PI / 2 - 0.3, 0, 0] }, () => b.lathe([[0, -0.02], [0.055, -0.015], [0.058, 0.01], [0.04, 0.012, 0.7], [0.025, 0.025], [0, 0.03]], b.L(10, 6, 4)));
  });
  return pc;
}

export const BEASTS = [boar, lion, eagle, hound];
