// Head shape, shared by the face mesh, hair and hats.
import { sstep, gauss, mix, sat, clamp, curve, profile, norm, PI, TAU } from './util.js';
import { B, S, K } from './rig.js';
import { F_HEAD } from './mesher.js';

export const HC = [0, 1.603, 0.012]; // head centre (eye height)
// Face texture window in head-local metres
export const FACE = { x0: -0.08, x1: 0.08, y0: -0.13, y1: 0.09 };
export const EYE_X = 0.0315, EYE_Y = 0.0, MOUTH_Y = -0.0665, NOSE_Y = -0.041;

// Vertical profile of the skull: y -> [halfWidth, front, back]
const skullM = profile([
  [-0.122, 0.000, 0.070, -0.070],
  [-0.118, 0.0170, 0.079, -0.050],
  [-0.11, 0.0300, 0.085, -0.010],
  [-0.098, 0.0420, 0.087, 0.030],
  [-0.082, 0.0510, 0.089, 0.052],
  [-0.062, 0.0580, 0.092, 0.068],
  [-0.04, 0.0645, 0.093, 0.082],
  [-0.018, 0.0695, 0.092, 0.092],
  [0.005, 0.071, 0.090, 0.099],
  [0.030, 0.073, 0.091, 0.103],
  [0.055, 0.072, 0.086, 0.102],
  [0.080, 0.065, 0.074, 0.093],
  [0.100, 0.051, 0.056, 0.074],
  [0.113, 0.030, 0.032, 0.046],
  [0.119, 0.000, -0.006, 0.006],
]);
const skullF = profile([
  [-0.117, 0.000, 0.068, -0.068],
  [-0.113, 0.0145, 0.077, -0.050],
  [-0.106, 0.0260, 0.082, -0.012],
  [-0.095, 0.0385, 0.085, 0.028],
  [-0.08, 0.0480, 0.087, 0.050],
  [-0.061, 0.0560, 0.090, 0.066],
  [-0.04, 0.0630, 0.091, 0.080],
  [-0.018, 0.0685, 0.091, 0.091],
  [0.005, 0.070, 0.089, 0.098],
  [0.030, 0.072, 0.090, 0.102],
  [0.055, 0.071, 0.085, 0.101],
  [0.080, 0.064, 0.073, 0.092],
  [0.100, 0.050, 0.055, 0.073],
  [0.112, 0.030, 0.032, 0.046],
  [0.118, 0.000, -0.006, 0.006],
]);

const tmp = [0, 0, 0];
export function headRange(fem) { return fem ? [-0.117, 0.118] : [-0.122, 0.119]; }

/** Base skull point (no features) in head-local space. th: 0 front, +PI/2 left. */
export function skull(th, y, fem, out = [0, 0, 0]) {
  const [w, f, b] = (fem ? skullF : skullM)(y, tmp);
  const c = Math.cos(th), s = Math.sin(th);
  const zc = (f - b) * 0.5, zr = (f + b) * 0.5;
  // squarer cross-section in the face region
  const sq = mix(2.0, fem ? 2.05 : 2.2, sstep(0.06, -0.02, y) * (c > 0 ? 1 : 0.3));
  const e = 2 / sq;
  const sx = Math.sign(s) * Math.pow(Math.abs(s), e), sz = Math.sign(c) * Math.pow(Math.abs(c), c > 0 ? e : 1);
  out[0] = sx * w; out[1] = y; out[2] = zc + sz * zr;
  return out;
}

/** Upper and lower lid heights at u (-1 inner .. 1 outer), matching the painted eyes. */
export function lidUp(u) { const q = clamp(u, -1, 1); return 0.0066 * Math.pow(Math.max(1 - q * q, 0), 0.75) * (1 - 0.18 * q) - 0.0006; }
export function lidDn(u) { const q = clamp(u, -1, 1); return -0.0045 * Math.pow(Math.max(1 - q * q, 0), 0.9) * (1 + 0.2 * q) - 0.0006 + 0.0004 * q; }

/** Feature displacement (mostly +z) at frontal coords. fine adds eyelids and nostril detail. */
export function features(x, y, fem, fine = 0) {
  const ax = Math.abs(x);
  let d = 0;
  // brow ridge, arching over each eye
  const browY = 0.020 + 0.003 * gauss(ax, 0.036, 0.014);
  d += (fem ? 0.0042 : 0.0068) * gauss(y, browY, 0.0105) * gauss(ax, 0.029, 0.024);
  d += (fem ? 0.0015 : 0.0028) * gauss(y, 0.015, 0.011) * gauss(ax, 0, 0.011);
  // eye sockets
  d -= 0.0095 * gauss(ax, EYE_X, 0.0175) * gauss(y, EYE_Y + 0.002, 0.0115);
  d -= 0.0025 * gauss(ax, 0.016, 0.006) * gauss(y, 0.003, 0.009);
  // eyeball inside the socket
  d += 0.0042 * gauss(ax, EYE_X, 0.0125) * gauss(y, EYE_Y - 0.001, 0.0085);
  if (fine > 0) {
    const u = (ax - EYE_X) / 0.0155, ey = y - EYE_Y;
    if (u > -1.6 && u < 1.6 && ey > -0.02 && ey < 0.025) {
      const span = sstep(1.35, 0.7, Math.abs(u));
      const du = ey - lidUp(u), dd = lidDn(u) - ey;
      // upper lid fold, the crease above it, and a softer lower lid
      d += fine * span * (0.0026 * gauss(du, 0.0022, 0.0024) - 0.0016 * gauss(du, 0.0062, 0.0022));
      d += fine * span * (0.0014 * gauss(dd, 0.0022, 0.0026) - 0.0008 * gauss(dd, 0.0075, 0.003));
    }
  }
  // nose: a defined bridge running to a rounded tip
  const nl = fem ? 0.8 : 0.95;
  const nt = sat((0.012 - y) / (0.012 - NOSE_Y)); // 0 at root, 1 at tip
  const nw = mix(0.0085, fem ? 0.0125 : 0.0145, nt * nt);
  let nose = (0.0022 + Math.pow(nt, 1.3) * 0.0175) * nl;
  nose *= sstep(0.028, 0.006, y);
  const under = sstep(NOSE_Y - 0.012, NOSE_Y - 0.001, y);
  d += nose * under * Math.exp(-Math.pow(ax / nw, 2) * 1.15);
  d += 0.0022 * nl * gauss(ax, 0, 0.008) * gauss(y, NOSE_Y - 0.001, 0.0065); // tip
  // alae and the crease around them
  const alx = fem ? 0.0125 : 0.0145;
  d += 0.0085 * nl * gauss(ax, alx, 0.0065) * gauss(y, NOSE_Y - 0.0025, 0.0065);
  if (fine > 0) {
    d -= fine * 0.0018 * gauss(Math.hypot(ax - alx + 0.001, y - NOSE_Y + 0.002), 0.0085, 0.0025) * sstep(alx - 0.002, alx + 0.004, ax);
    d -= fine * 0.0015 * gauss(ax, 0.0075, 0.003) * gauss(y, NOSE_Y - 0.0085, 0.0025);
  }
  // cheekbones and the soft apple of the cheek
  d += (fem ? 0.0065 : 0.0062) * gauss(ax, 0.044, 0.019) * gauss(y, -0.022, 0.015);
  d += (fem ? 0.004 : 0.0022) * gauss(ax, 0.034, 0.017) * gauss(y, -0.037, 0.017);
  d -= (fem ? 0.0004 : 0.002) * gauss(ax, 0.043, 0.015) * gauss(y, -0.064, 0.017);
  // muzzle
  d += 0.005 * gauss(ax, 0, 0.028) * gauss(y, MOUTH_Y + 0.002, 0.02);
  // lips
  const lw = fem ? 0.0205 : 0.0215;
  const lipm = Math.exp(-Math.pow(ax / lw, 3));
  d += (fem ? 0.0042 : 0.0032) * lipm * gauss(y, MOUTH_Y + 0.0045, 0.0045);
  d += (fem ? 0.0048 : 0.0035) * Math.exp(-Math.pow(ax / (lw * 0.85), 3)) * gauss(y, MOUTH_Y - 0.0058, 0.005);
  d -= 0.0016 * lipm * gauss(y, MOUTH_Y, 0.0024);
  d -= 0.0018 * gauss(ax, lw + 0.002, 0.005) * gauss(y, MOUTH_Y + 0.001, 0.005);
  if (fine > 0) d -= fine * 0.0008 * gauss(ax, 0, 0.003) * gauss(y, MOUTH_Y + 0.013, 0.005);
  // under-lip crease and chin
  d -= 0.0022 * gauss(ax, 0, 0.018) * gauss(y, MOUTH_Y - 0.017, 0.007);
  d += (fem ? 0.0038 : 0.0058) * gauss(ax, 0, fem ? 0.015 : 0.020) * gauss(y, -0.100, 0.012);
  // temples
  d -= 0.002 * gauss(ax, 0.062, 0.01) * gauss(y, 0.02, 0.02);
  return d;
}

/** Full head surface point in head-local space. */
export function headPoint(th, y, fem, out = [0, 0, 0], detail = 1, fine = 0) {
  skull(th, y, fem, out);
  const c = Math.cos(th), sn = Math.sin(th);
  if (c > 0 && detail > 0) {
    const k = sstep(0.15, 0.6, c) * detail;
    const d = features(out[0], y, fem, fine) * k;
    out[2] += d;
    out[0] += d * 0.25 * sn;
  }
  const s = Math.abs(sn);
  // cheekbone width
  if (detail > 0) out[0] += Math.sign(sn) * (fem ? 0.0016 : 0.0022) * detail * gauss(y, -0.022, 0.018) * gauss(c, 0.55, 0.35);
  // jaw angle emphasis
  out[0] *= 1 + (fem ? 0.0 : 0.03) * gauss(y, -0.085, 0.02) * s * sstep(0.6, -0.2, c);
  return out;
}

export function faceMorph(o, x, y, z) {
  const ax = Math.abs(x);
  const front = sstep(-0.02, 0.05, z);
  o.m[0] = sat(sstep(-0.01, -0.07, y) * sstep(0.005, 0.04, ax) * sstep(-0.06, 0.0, z)); // jaw width
  o.m[1] = sat(sstep(-0.035, -0.11, y) * sstep(-0.03, 0.05, z)); // chin length
  o.m[2] = sat(gauss(ax, 0, 0.016) * sstep(0.015, -0.03, y) * sstep(-0.056, -0.044, y) * sstep(0.06, 0.085, z)); // nose
  o.m[3] = sat(gauss(ax, 0.045, 0.022) * gauss(y, -0.04, 0.03) * front); // cheeks
}

export function buildHead(P, fem) {
  const lod = P.lod;
  const [y0, y1] = headRange(fem);
  P.mat(S.skin, K.face).flag(F_HEAD);
  P.bind((w, x, y, z) => {
    const ly = y - HC[1], lz = z - HC[2];
    // underside near the neck blends a little
    const nk = sstep(-0.07, -0.115, ly) * sstep(0.03, -0.03, lz) * 0.5;
    w.add(B.head, 1 - nk).add(B.neck, nk);
  });
  let us, vs;
  const nu = P.r(48, 16, 8, 5), nv = P.r(48, 13, 7, 4);
  us = []; vs = [];
  if (lod === 0) {
    // samples placed by importance: dense over the nose, eyes and mouth
    const warp = (n, dens) => {
      const M = 400, cdf = [0]; for (let i = 0; i < M; i++) cdf.push(cdf[i] + dens((i + 0.5) / M));
      const out = []; let j = 0;
      for (let i = 0; i <= n; i++) { const t = (i / n) * cdf[M]; while (j < M - 1 && cdf[j + 1] < t) j++; out.push((j + sat((t - cdf[j]) / (cdf[j + 1] - cdf[j]))) / M); }
      out[0] = 0; out[n] = 1; return out;
    };
    const half = warp(nu / 2, (a) => { const th = a * PI; return 0.3 + 2.2 * sstep(1.5, 0.9, th) + 1.6 * gauss(th, 0.1, 0.25) + 0.8 * gauss(th, 0.45, 0.2); });
    for (let i = nu / 2; i > 0; i--) us.push(-half[i] * PI);
    for (let i = 0; i <= nu / 2; i++) us.push(half[i] * PI);
    vs = warp(nv, (t) => { const y = y0 + (y1 - y0) * t; return 0.4 + 1.0 * sstep(0.05, 0.03, y) * sstep(y0, y0 + 0.01, y) + 2.6 * gauss(y, 0.003, 0.011) + 1.6 * gauss(y, NOSE_Y - 0.004, 0.009) + 1.8 * gauss(y, MOUTH_Y, 0.009); }).map((t) => y0 + (y1 - y0) * t);
  } else {
    for (let i = 0; i <= nu; i++) {
      const s = (i / nu) * 2 - 1; // -1..1, seam at back
      const a = Math.abs(s);
      const ww = lod === 1 ? 0.75 * a + 0.25 * a * a : a;
      us.push(Math.sign(s) * ww * PI);
    }
    for (let j = 0; j <= nv; j++) {
      const t = j / nv;
      let m = t;
      if (lod < 2) { m = t < 0.72 ? 0.66 * (t / 0.72) : 0.66 + 0.34 * ((t - 0.72) / 0.28); m = mix(t, m, 0.7); }
      vs.push(y0 + (y1 - y0) * m);
    }
  }
  if (lod >= 2) { vs = vs.map((v, j) => y0 + (y1 - y0) * (0.5 - 0.5 * Math.cos((j / nv) * PI)) * 0.5 + (v - y0) * 0.5); }
  const detail = P.r(1, 0.8, 0.5, 0);
  P.patch(nu, nv, (th, y, o) => {
    const p = headPoint(th, y, fem, [0, 0, 0], detail, lod === 0 ? 1 : 0);
    faceMorph(o, p[0], p[1], p[2]);
    o.u = (p[0] - FACE.x0) / (FACE.x1 - FACE.x0);
    o.v = (FACE.y1 - p[1]) / (FACE.y1 - FACE.y0);
    const c = Math.cos(th);
    o.a = sstep(0.2, 0.6, c); // face texture weight
    // baked occlusion
    const ax = Math.abs(p[0]);
    let ao = 1;
    ao -= 0.3 * sstep(-0.085, -0.12, y) * sstep(0.09, 0.03, p[2]);
    ao -= 0.08 * gauss(ax, EYE_X, 0.018) * gauss(y, 0.004, 0.012) * o.a;
    ao -= 0.25 * sstep(0.03, 0.09, y); // under hair
    ao -= 0.2 * sstep(0.0, -0.6, c) * sstep(-0.02, 0.04, y);
    if (lod === 0) {
      ao -= 0.10 * gauss(ax, 0.004, 0.012) * gauss(y, NOSE_Y - 0.010, 0.004) * o.a;
      ao -= 0.08 * gauss(ax, 0.016, 0.006) * gauss(y, 0.004, 0.008) * o.a;
      ao -= 0.06 * gauss(ax, 0, 0.016) * gauss(y, MOUTH_Y - 0.016, 0.006) * o.a;
      ao -= 0.12 * gauss(y, -0.014, 0.03) * gauss(p[2], -0.02, 0.02) * (1 - o.a); // around the ear
    }
    o.ao = ao;
    o.b = sat(gauss(ax, 0.04, 0.02) * gauss(y, -0.03, 0.02) + gauss(ax, 0, 0.012) * gauss(y, NOSE_Y, 0.01) * 0.6) * o.a;
    o.p = [HC[0] + p[0], HC[1] + p[1], HC[2] + p[2]];
    if (lod === 0) {
      // lean the shading normals toward a smooth ovoid so light rolls softly round the cheeks
      const nx = p[0] / 0.0052, ny = (p[1] + 0.005) / 0.016, nz = (p[2] + 0.01) / 0.009, l = Math.hypot(nx, ny, nz) || 1;
      o.n = [nx / l, ny / l, nz / l];
    }
  }, { us, vs, wrap: true, autoUV: false, poles: [0, 1], nBlend: lod === 0 ? 0.32 : undefined });

  // ears
  if (lod === 0) {
    P.mat(S.skin, K.skin).flag(F_HEAD).bind(B.head);
    for (const s of [1, -1]) buildEar(P, s, fem);
  } else if (lod < 2) {
    P.mat(S.skin, K.skin).flag(F_HEAD).bind(B.head);
    for (const s of [1, -1]) {
      const c = [s * 0.068, HC[1] - 0.014, HC[2] - 0.014];
      P.blob(c, [0.008, 0.028, 0.016], {
        seg: P.r(10, 6), rings: P.r(7, 4),
        shape: (d) => 1 - 0.3 * sstep(0, -1, d[1]) * (0.5 + 0.5 * d[2]),
        attr: (d, o) => {
          const out = d[0] * s;
          o.p[0] += s * (0.007 * sat(0.4 - d[2]) );
          o.p[2] -= d[1] * 0.005; // tilt back
          const bowl = gauss(d[1], -0.05, 0.45) * gauss(d[2], 0.15, 0.5);
          if (out > 0) o.p[0] -= s * 0.005 * bowl * out;
          o.ao = (0.7 + 0.3 * sat(out + 0.3)) * (1 - 0.3 * bowl * sat(out)); o.b = 0.8;
        },
      });
    }
  }
  buildNeck(P, fem);
}

/** Ear with a rolled helix, antihelix ridge, concha bowl and lobe. Built as a radial shell. */
function buildEar(P, s, fem) {
  const k = fem ? 0.86 : 0.93;
  const cy = HC[1] - 0.014, cz = HC[2] - 0.016;
  const base = skull(s * 1.72, -0.014, fem);
  const x0 = Math.abs(base[0]) - 0.006;
  // outline radius in (up, back) by angle; 0 = up, PI/2 = back
  const outline = (a) => {
    const up = Math.cos(a), bk = Math.sin(a);
    let r = 1 / Math.hypot(up / 0.030, bk / 0.0175);
    r *= 1 + 0.10 * gauss(a, 0.9, 0.6) - 0.12 * gauss(a, 2.5, 0.5) + 0.06 * gauss(a, PI, 0.35) - 0.35 * sstep(3.6, 4.7, a) * sstep(6.1, 5.2, a);
    return r * k;
  };
  // rows run from the centre of the bowl out over the rim and back in behind the ear
  const rows = [0, 0.2, 0.36, 0.5, 0.62, 0.72, 0.82, 0.92, 1.0, 1.04, 1.0, 0.85, 0.6];
  const n = 14;
  P.patch(n, rows.length - 1, (u, _t, o) => {
    const j = o.j, r = rows[j], a = u * TAU;
    const up = Math.cos(a), bk = Math.sin(a);
    const R = outline(a) * r;
    const ly = up * R - 0.002 * (1 - r), lz = -bk * R + 0.003 * (1 - Math.min(r, 1));
    // stand-off from the head grows toward the back
    const flare = 0.004 + 0.010 * sat(0.45 + bk * 0.6) * (0.75 + 0.25 * up);
    const lobe = sstep(2.5, 3.0, a) * sstep(3.9, 3.4, a);
    const rimK = 1 - lobe * 0.8;
    let h, ao = 1;
    if (j <= 8) {
      const bowl = sstep(0.55, 0.15, r);
      const anti = gauss(r, 0.6, 0.1) * rimK * sstep(3.4, 2.6, a) ;
      const helix = gauss(r, 0.9, 0.09) * rimK;
      h = flare * (0.35 + 0.65 * r) - 0.004 * bowl + 0.0028 * anti + 0.0035 * helix - 0.0015 * gauss(r, 0.75, 0.06) * rimK;
      ao = 1 - 0.45 * bowl - 0.15 * gauss(r, 0.75, 0.07) * rimK;
    } else {
      h = flare * (j === 9 ? 0.85 : j === 10 ? 0.6 : j === 11 ? 0.3 : -0.4) - 0.002;
      ao = 0.7;
    }
    const tilt = ly * 0.22;
    // follow the taper of the head so the lobe stays attached
    o.p = [s * (x0 + h + Math.min(0, ly) * 0.22), cy + ly, cz + lz - tilt];
    o.ao = ao; o.b = 0.9;
  }, { wrap: true, flip: s < 0, poles: [0] });
}

export function buildNeck(P, fem) {
  P.mat(S.skin, K.skin).flag(0);
  P.bind((w, x, y) => {
    const h = sstep(1.50, 1.56, y), c = sstep(1.47, 1.41, y);
    w.add(B.head, h).add(B.chest, c).add(B.neck, Math.max(0, 1 - h - c));
  });
  const r = fem ? 0.045 : 0.052;
  const prof = profile([[1.38, r * 1.9, r * 1.5, -0.012], [1.43, r * 1.25, r * 1.12, -0.012], [1.47, r, r * 1.02, -0.008], [1.52, r * 0.97, r * 1.0, -0.004], [1.57, r * 1.02, r * 1.1, -0.004]]);
  P.morph = (o) => { o.m[3] = 1; };
  if (P.lod === 3) { P.morph = null; return; }
  P.patch(P.r(14, 8, 5, 4), P.r(6, 3, 1, 1), (s, t, o) => {
    const y = mix(1.39, 1.565, t), a = s * TAU;
    const [rx, rz, zc] = prof(y);
    let k = 1;
    if (!fem) k += 0.05 * gauss(y, 1.49, 0.012) * gauss(Math.sin(a), 0, 0.3) * (Math.cos(a) > 0 ? 1 : 0);
    o.p = [Math.sin(a) * rx * k, y, zc + Math.cos(a) * rz * k];
    o.ao = mix(0.85, 0.45, sstep(1.46, 1.53, y)) * mix(0.8, 1, sstep(1.40, 1.45, y));
    o.b = 0.15;
  }, { wrap: true });
  P.morph = null;
}
