// The courier: a rain-soaked tawny owl.
// Model space: origin between the feet, +Y up, +Z forward (facing), +X = the owl's left.
import { Geo, curve } from './geo.js';
import { rng, PI, TAU, lerp, clamp, sat, smooth, add, sub, mul, mad, dot, cross, norm, mix3, len, M, gauss, col, noise2, m4 } from './util.js';
import { OWL_SHADER } from './owlShader.js';

export const OK = { coat: 0, feather: 1, flight: 2, eye: 3, beak: 4, lid: 5, claw: 6, disc: 7, down: 8, wingbase: 9, drop: 10 };

const P = {
  back: col('#8c5a34'), back2: col('#6a4228'), buff: col('#cfa77a'), cream: col('#e6d4b6'), dark: col('#33241a'),
  disc: col('#c8ab88'), disc2: col('#a88868'), rim: col('#4a3020'), rust: col('#b06a38'),
};

// ---- body profile: [y, zc, rx, rzFront, rzBack]. Compact and upright, the head flowing straight into the shoulders.
const PROF = [
  [0.014, -0.026, 0.010, 0.010, 0.012],
  [0.020, -0.020, 0.050, 0.056, 0.058],
  [0.040, -0.014, 0.072, 0.082, 0.080],
  [0.078, -0.008, 0.082, 0.096, 0.088],
  [0.125, 0.000, 0.086, 0.104, 0.090],
  [0.172, 0.006, 0.086, 0.102, 0.090],
  [0.212, 0.010, 0.086, 0.096, 0.088],
  [0.245, 0.013, 0.088, 0.092, 0.087],
  [0.275, 0.016, 0.096, 0.094, 0.088],
  [0.305, 0.017, 0.102, 0.096, 0.090],
  [0.335, 0.016, 0.102, 0.094, 0.089],
  [0.360, 0.014, 0.094, 0.086, 0.083],
  [0.380, 0.012, 0.078, 0.071, 0.070],
  [0.395, 0.010, 0.052, 0.048, 0.048],
  [0.403, 0.009, 0.024, 0.022, 0.022],
  [0.405, 0.009, 0.003, 0.003, 0.003],
];
export const HC = [0, 0.318, 0.017];
const EYE = [0.0355, 0.324, 0.074], ER = 0.0172;
// facial disc, in units of 0.1 m about DC. Mirrored in owlShader.js.
const DU = 0.1, DCY = 0.316, DA = 0.84, DB = 0.66, HEART = 0.45;
const prof = curve(PROF, 400);
function profAt(t) { const f = clamp(t) * 400, i = Math.min(399, Math.floor(f)), u = f - i, a = prof[i], b = prof[i + 1]; return [lerp(a[0], b[0], u), lerp(a[1], b[1], u), lerp(a[2], b[2], u), lerp(a[3], b[3], u), lerp(a[4], b[4], u)]; }
const tOfY = (y) => { let lo = 0, hi = 400; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (prof[m][0] < y) lo = m; else hi = m; } return (lo + sat((y - prof[lo][0]) / Math.max(prof[hi][0] - prof[lo][0], 1e-6))) / 400; };

function discOutline(c, s) {
  const ac = Math.abs(c), top = Math.max(s, 0), bot = Math.max(-s, 0);
  let r = 1 / Math.hypot(c / DA, s / DB);
  r *= 1 - Math.exp(-((c / 0.3) ** 2)) * top * (0.07 + 0.2 * HEART);
  r *= 1 + (0.03 + 0.07 * HEART) * gauss(ac, 0.6, 0.3) * top;
  r *= 1 - HEART * 0.3 * bot * ac;
  r *= 1 + HEART * 0.16 * bot ** 3;
  return r;
}
function discR(x, y) {
  const qx = x / DU, qy = (y - DCY) / DU, l = Math.hypot(qx, qy) || 1e-5;
  return l / discOutline(qx / l, qy / l);
}
const discPt = (a, k) => { const c = Math.cos(a), s = Math.sin(a), r = discOutline(c, s) * k * DU; return [c * r, DCY + s * r]; };

function bodyRaw(t, a) {
  const [y, zc, rx, rf, rb] = profAt(t);
  const s = Math.sin(a), c = Math.cos(a);
  const rz = lerp(rb, rf, smooth(-0.3, 0.3, c));
  const e = lerp(1, 0.88, smooth(0.25, 0.3, y));
  return [Math.sign(s) * Math.abs(s) ** e * rx, y, zc + Math.sign(c) * Math.abs(c) ** e * rz];
}
function sculpt(p, socket = true) {
  let [x, y, z] = p;
  const front = smooth(0.0, 0.05, z - HC[2]) * smooth(0.225, 0.255, y);
  if (front > 0) {
    const ax = Math.abs(x), r = discR(x, y);
    const inside = smooth(1.25, 0.85, r);
    // a broad, gently curved facial plane
    const plane = 0.098 - ax * ax * 4.6 - Math.max(0, y - 0.345) ** 2 * 14 - Math.max(0, 0.29 - y) ** 2 * 8;
    let zz = lerp(z, plane, inside);
    const de = Math.hypot(ax - EYE[0], y - EYE[1]);
    zz -= 0.014 * Math.exp(-((de / 0.034) ** 2)) * inside;                       // dished face
    zz += 0.007 * gauss(r, 1.02, 0.075) * lerp(1, 0.6, smooth(0.34, 0.38, y));    // raised ruff
    const bw = 0.009 + 0.009 * smooth(0.33, 0.285, y);
    zz += 0.019 * Math.exp(-((x / bw) ** 2)) * smooth(0.385, 0.345, y) * smooth(0.25, 0.295, y); // bridge
    zz += 0.005 * gauss(y, EYE[1] + 0.023 + (ax - EYE[0]) * 0.5, 0.010) * gauss(ax, EYE[0] - 0.004, 0.028);
    if (socket) zz -= 0.017 * smooth(ER * 1.25, ER * 0.85, de);
    z = lerp(z, zz, front);
  }
  return [x, y, z];
}
const bodyP = (t, a) => sculpt(bodyRaw(t, a));
function bodyN(t, a) {
  const e = 0.004, du = sub(bodyP(t, a + 0.02), bodyP(t, a - 0.02)), dv = sub(bodyP(Math.min(1, t + e), a), bodyP(Math.max(0, t - e), a));
  return norm(cross(du, dv));
}
function faceZ(x, y, socket = true) {
  const t = tOfY(y);
  let a0 = 0, a1 = PI / 2; const ax = Math.abs(x);
  for (let i = 0; i < 24; i++) { const m = (a0 + a1) / 2; if (bodyRaw(t, m)[0] < ax) a0 = m; else a1 = m; }
  return { t, a: (x < 0 ? -1 : 1) * a0, z: sculpt(bodyRaw(t, a0), socket)[2] };
}
EYE[2] = faceZ(EYE[0], EYE[1], false).z - ER * 0.62;

const B = { root: 0, hips: 1, chest: 2, neck: 3, head: 4, tail: 5, lidL: 6, lidR: 7, lowL: 8, lowR: 9, legL: 10, legR: 11, footL: 12, footR: 13, tuftL: 14, tuftR: 15, tailL: 16, tailR: 17, wingL: 18, wingR: 19 };
const NB = 20;
const PIV = { hips: [0, 0.11, -0.01], chest: [0, 0.18, 0], neck: [0, 0.225, 0.01], head: [0, 0.275, 0.014], tail: [0, 0.07, -0.08] };
const HIP = [0.036, 0.075, 0.01];

function skinAt(p) {
  // the chin travels with the head
  const y = p[1] + 0.025 * smooth(0.03, 0.08, p[2]);
  const hw = smooth(0.235, 0.28, y), nw = smooth(0.195, 0.24, y) * (1 - hw), cw = smooth(0.11, 0.19, y) * (1 - hw - nw), pw = Math.max(0, 1 - hw - nw - cw);
  return [[B.head, hw], [B.neck, nw], [B.chest, cw], [B.hips, pw]];
}

function plumage(p, n) {
  const front = smooth(-0.05, 0.55, n[2]) * (1 - smooth(0.25, 0.29, p[1]));
  const v = noise2(p[0] * 25 + p[1] * 11, p[1] * 25 + p[2] * 20, 3) * 0.5 + 0.5;
  const back = mix3(P.back, P.back2, v * 0.7);
  let belly = mix3(P.buff, P.cream, smooth(0.2, 0.06, p[1]) * 0.55 + v * 0.2);
  belly = mix3(belly, P.rust, 0.28 * gauss(p[1], 0.2, 0.05) + 0.25 * smooth(0.03, 0.08, Math.abs(p[0])));
  belly = mix3(belly, P.cream, 0.6 * gauss(p[1], 0.245, 0.012) * gauss(p[0], 0, 0.035));
  return { c: mix3(back, belly, front), front };
}

/** One feather card. Root at o, growing along d, facing n. */
function feather(g, o, d, n, L, W, opt = {}) {
  const segs = opt.segs || 3, bend = opt.bend ?? 0.15, cup = opt.cup ?? 0.2, cols = opt.cols || 2;
  d = norm(d); const s = norm(cross(d, n)); const nn = cross(s, d);
  const base = g.n, nb = opt.nb ?? 0.75;
  const sn0 = opt.sn || n;
  for (let j = 0; j <= segs; j++) {
    const v = j / segs;
    const c = mad(o, d, L * v), off = -bend * L * v * v;
    c[0] += nn[0] * off; c[1] += nn[1] * off; c[2] += nn[2] * off;
    const w = W * (opt.taper ? opt.taper(v) : 1);
    g.aux2(v, opt.flex ?? 1, opt.r2 ?? 0, opt.r3 ?? 0);
    for (let i = 0; i <= cols; i++) {
      const u = (i / cols) * 2 - 1;
      const asym = u < 0 ? (opt.asym || 1) : 1;
      const k = u * w * 0.5 * asym, q = -cup * w * u * u * 0.5;
      const sn = norm(mix3(norm(mad(nn, s, u * cup)), sn0, nb));
      g.v(c[0] + s[0] * k + nn[0] * q, c[1] + s[1] * k + nn[1] * q, c[2] + s[2] * k + nn[2] * q, sn[0], sn[1], sn[2], u, v);
    }
  }
  const W1 = cols + 1;
  for (let j = 0; j < segs; j++) for (let i = 0; i < cols; i++) { const a = base + j * W1 + i; g.qi(a, a + 1, a + W1 + 1, a + W1); }
}

/** Feather that follows a parametric surface. */
function conform(g, surf, u0, v0, u1, v1, wu, lift, opt = {}) {
  const segs = opt.segs || 5, cols = 2, base = g.n;
  const du = u1 - u0, dv = v1 - v0, asp = opt.asp || 1;
  const L = Math.hypot(du * asp, dv), pu = dv / L, pv = (-du * asp) / L;
  for (let j = 0; j <= segs; j++) {
    const v = j / segs;
    const w = wu * (opt.taper ? opt.taper(v) : 1);
    g.aux2(v, opt.flex ?? 0.5, opt.r2 ?? 0, opt.r3 ?? 1);
    for (let i = 0; i <= cols; i++) {
      const s = (i / cols) * 2 - 1;
      const q = surf(u0 + du * v + (pu * s * w * 0.5) / asp, v0 + dv * v + pv * s * w * 0.5);
      const h = lift + (opt.rise ?? 0.003) * (opt.ease ? smooth(0, 0.6, v) * 0.6 + v * 0.4 : v) - Math.abs(s) * (opt.cup ?? 0.0015);
      const p = mad(q.p, q.n, h);
      g.v(p[0], p[1], p[2], q.n[0], q.n[1], q.n[2], s, v);
    }
  }
  const W1 = cols + 1;
  for (let j = 0; j < segs; j++) for (let i = 0; i < cols; i++) { const a = base + j * W1 + i; if (opt.flip) g.qi(a, a + W1, a + W1 + 1, a + 1); else g.qi(a, a + 1, a + W1 + 1, a + W1); }
}

// Folded wing envelope. u: 0 leading edge (front) .. 1 trailing edge (back); v: 0 shoulder .. 1 tip.
// The wrist comes forward around the breast and the long primaries sweep back past the tail.
function wingAngle(u, v) {
  const vv = clamp(v, -0.1, 1.25);
  const open = smooth(-0.08, 0.2, vv), close = smooth(0.5, 1.25, vv);
  const mid = lerp(1.66, 2.6, smooth(0.05, 1.1, vv));
  const half = lerp(0.4, 0.95, open) * (1 - close * 0.62);
  return mid + (u - 0.5) * 2 * half;
}
function wingSurf(sd) {
  return (u, v) => {
    const vv = clamp(v, -0.1, 1.25);
    const y = lerp(0.258, 0.02, vv);
    const a = wingAngle(u, vv);
    const yb = Math.max(y, 0.11);
    const p = bodyRaw(tOfY(yb), a * sd);
    const n = norm([Math.sin(a) * sd, 0.1 + (0.45 - vv) * 0.6, Math.cos(a)]);
    const ext = Math.max(0, 0.11 - y);
    const uc = clamp(u);
    const across = Math.sin(Math.min(1, uc * 1.25) * PI * 0.5) ** 0.7 * (1 - smooth(0.6, 1.05, uc) * 0.6);
    const wrist = 1 + 0.35 * gauss(vv, 0.22, 0.16) * gauss(uc, 0.25, 0.3);
    const thick = (0.015 * across * wrist + 0.006) * smooth(-0.06, 0.2, vv) * (1 - smooth(0.6, 1.2, vv) * 0.6) - 0.012 * smooth(0.1, -0.08, vv) - 0.01 * smooth(0.05, -0.15, u);
    let q = mad(p, n, thick);
    if (ext > 0) q = [q[0] * (1 - ext * 3.2), q[1] - ext * 0.95, q[2] - ext * 1.2];
    return { p: q, n };
  };
}

// Body surface in (angle, y) for conforming contour feathers.
const bodySurf = (a, y) => {
  const yy = clamp(y, 0.03, 0.40), t = tOfY(yy);
  const p = bodyP(t, a), n = bodyN(t, a);
  if (y < yy) { const e = yy - y; return { p: [p[0] * (1 - e * 3), p[1] - e * 0.8, p[2] * (1 - e * 3)], n: norm([n[0], n[1] * 0.5, n[2]]) }; }
  return { p, n };
};

export function buildOwlGeo() {
  const g = new Geo(120000), R = rng(1911);
  const setF = (kind, c, pat, ao = 1, w = 0) => { g.mat(kind, c, 0.7, 0, 0); g.ao(ao); g.aux(pat, R(), R(), w); };
  const drops = [];

  // ---------------- coat, with extra density over the face
  g.mat(OK.coat, P.back, 0.8);
  const amap = (u) => { const a = u * 2 - 1, m = Math.abs(a); return Math.sign(a) * PI * (0.5 * m + 0.5 * m * m); };
  const tN = tOfY(0.23);
  const vmap = (v) => (v < 0.35 ? (v / 0.35) * tN : tN + ((v - 0.35) / 0.65) * (1 - tN));
  g.patch(128, 120, (u, v) => bodyP(vmap(v), amap(u)), {
    wrap: true, uv: (u, v, p) => [amap(u) * 0.09, -p[1]],
    attr: (g, u, v, p, n) => {
      g.skin(skinAt(p));
      const pl = plumage(p, n);
      g.rgb(...mul(pl.c, lerp(0.86, 1.0, smooth(0.25, 0.3, p[1])))); g.aux(pl.front, 0, 0, 0); g.aux2(0, 0, 0, 0);
      // shade tucked in beside the folded wing
      const aa = Math.abs(amap(u)), lead = wingAngle(0, (0.258 - p[1]) / 0.238);
      const tuck = gauss(aa, lead + 0.1, 0.22) * smooth(0.26, 0.22, p[1]);
      g.ao(lerp(0.55, 1, smooth(0.03, 0.11, p[1])) * (1 - 0.35 * tuck));
    },
  });

  // ---------------- contour feathers: overlapping rows that hug the body.
  // Each clump gathers several feathers toward one shared tip, as rain does.
  const clumps = [];
  for (let y = 0.03; y < 0.41; y += y > 0.26 ? 0.022 : 0.036) {
    const rad = Math.max(0.03, profAt(tOfY(y))[2]), n = Math.max(5, Math.round((TAU * rad) / (y > 0.26 ? 0.017 : 0.026)));
    for (let i = 0; i < n; i++) clumps.push({ a: ((i + R() * 0.8) / n - 0.5) * TAU, y: y + R.range(-0.01, 0.01), k: R() });
  }
  const wrap = (d) => (d > PI ? d - TAU : d < -PI ? d + TAU : d);
  const clumpAt = (a, y) => { let best = clumps[0], bd = 1e9; for (const c of clumps) { const dy = c.y - y; if (Math.abs(dy) > 0.06) continue; const da = wrap(c.a - a); const d = (da * 0.09) ** 2 + (dy * 0.7) ** 2; if (d < bd) { bd = d; best = c; } } return best; };
  const o1 = { asp: 0.09, cup: 0.002, ease: true, r3: 0 };
  const rows = 26;
  for (let j = 0; j < rows; j++) {
    const y0 = lerp(0.05, 0.398, (j / (rows - 1)) ** 0.95);
    const head = smooth(0.23, 0.29, y0);
    const L0 = lerp(0.062, 0.032, head) * lerp(0.75, 1, smooth(0.04, 0.1, y0));
    const rad = Math.max(0.03, profAt(tOfY(y0))[2]);
    const n = Math.max(8, Math.round((TAU * rad) / (L0 * 0.34)));
    for (let i = 0; i < n; i++) {
      const a = (((i + (j % 2) * 0.5 + R.range(-0.35, 0.35)) / n) - 0.5) * TAU, y = y0 + R.range(-0.006, 0.006);
      const { p, n: nr } = bodySurf(a, y);
      const r = discR(p[0], p[1]);
      const onFace = p[2] > 0.035 && y > 0.235;
      if (onFace && r < (y < 0.3 ? 1.0 : 1.06)) continue;
      // hidden beneath the folded wing
      const aa = Math.abs(a), wv = (0.258 - y) / 0.238;
      if (wv > 0.12 && wv < 0.85 && aa > wingAngle(0.25, wv) && aa < wingAngle(0.8, wv)) continue;
      const pl = plumage(p, nr);
      const near = onFace ? smooth(1.45, 1.08, r) : 0;
      const L = L0 * R.range(0.85, 1.2) * lerp(1, 0.65, near);
      // on the crown feathers sweep back from the face
      const sweep = head * Math.sign(a || 1) * (0.35 + 0.7 * smooth(0.33, 0.39, y)) * (0.09 / rad) * 0.6;
      let a1 = a + sweep + R.range(-0.05, 0.05);
      let y1 = y - L * lerp(1, 0.7, head * smooth(0.33, 0.39, y));
      const c = clumpAt(a1, y1);
      const da = clamp(wrap(c.a - a1), -0.3, 0.3);
      a1 += da * 0.5; y1 += clamp(c.y - y1, -0.015, 0.015) * 0.35;
      // keep tips off the facial disc
      if (y > 0.27) { const q = bodySurf(a1, y1).p; if (q[2] > 0.04 && discR(q[0], q[1]) < 1.02) { a1 = a + Math.sign(a || 1) * 0.2; y1 = y - L * 0.7; const q2 = bodySurf(a1, y1).p; if (discR(q2[0], q2[1]) < 0.98) continue; } }
      if (y <= 0.27) a1 = a + da * 0.3;
      g.skin(skinAt(p));
      const lead = wingAngle(0, wv), tuck = wv > 0.1 ? gauss(aa, lead + 0.05, 0.2) : 0;
      setF(OK.feather, mul(pl.c, R.range(0.95, 1.04)), pl.front, lerp(0.62, 1, smooth(0.04, 0.11, y)) * (1 - 0.3 * tuck), c.k);
      const W = (L * lerp(0.72, 0.62, head)) * (0.09 / rad);
      const rise = lerp(0.0065, 0.0038, head) * R.range(0.8, 1.2) * (0.8 + 0.5 * c.k);
      conform(g, bodySurf, a, y, a1, y1, W, -0.002 + (j / rows) * 0.001, { ...o1, segs: 3, rise, flex: 1, r2: c.k, taper: (v) => 0.7 + 0.3 * smooth(0, 0.4, v) });
      if (R() < (head > 0.5 ? 0.08 : Math.abs(a) < 1 ? 0.16 : 0.08) && y > 0.08 && near < 0.5) {
        const k = R.range(0.5, 0.75), q = bodySurf(lerp(a, a1, k), lerp(y, y1, k));
        drops.push({ p: mad(q.p, q.n, 0.003 + rise), n: q.n, skin: skinAt(p) });
      }
    }
  }

  // crown: feathers combed back over the dome
  for (let i = 0; i < 420; i++) {
    const x = R.range(-0.09, 0.09), z = R.range(-0.07, 0.1);
    // drop onto the dome
    let lo = 0.33, hi = 0.405;
    const inside = (y) => { const [yy, zc, rx, rf, rb] = profAt(tOfY(y)); const dz = z - zc; return (x / rx) ** 2 + (dz / (dz > 0 ? rf : rb)) ** 2 < 1; };
    if (!inside(lo)) continue;
    for (let s = 0; s < 14; s++) { const m = (lo + hi) / 2; if (inside(m)) lo = m; else hi = m; }
    if (lo < 0.365) continue;
    const t = tOfY(lo), a = Math.atan2(x, z - profAt(t)[1]);
    const p = bodyP(t, a), nr = norm(add(bodyN(t, a), [0, 0.3, 0]));
    if (p[2] > 0.035 && discR(p[0], p[1]) < 1.08) continue;
    let d = [p[0] * 5 + R.range(-0.2, 0.2), -0.3, -1];
    d = norm(mad(d, nr, -dot(d, nr)));
    const pl = plumage(p, nr), k = R();
    g.skin(skinAt(p)); setF(OK.feather, mul(pl.c, R.range(0.92, 1.08)), 0, 1, k);
    const L = R.range(0.022, 0.03);
    feather(g, mad(p, nr, -0.0005), norm(mad(d, nr, 0.24)), nr, L, L * 0.6, { segs: 3, bend: 0.28, cup: 0.15, sn: nr, nb: 0.8, flex: 0.6, r2: k });
    if (R() < 0.07) drops.push({ p: mad(mad(p, d, L * 0.5), nr, 0.003), n: nr, skin: skinAt(p) });
  }

  // ---------------- facial discs: fine fibres laid flat over the painted face
  for (const sd of [1, -1]) {
    const ex = EYE[0] * sd, ey = EYE[1];
    g.bone(B.head);
    for (let i = 0; i < 160; i++) {
      const a = R() * TAU, r0 = ER * 0.95 + R() ** 0.8 * 0.04;
      const ca0 = Math.cos(a), sa = Math.sin(a), ca = ca0 * sd;
      const inward = sat(-ca0);
      const rr0 = r0 * (1 - inward * 0.35);
      const x = ex + ca * rr0, y = ey + sa * rr0;
      if (Math.abs(x) < 0.01 || x * sd < 0 || discR(x, y) > 0.82) continue;
      const L = (0.012 + R() * 0.008) * (1 - inward * 0.4);
      const sw = (R() - 0.5) * 0.25;
      const x2 = x + Math.cos(a + sw) * sd * L, y2 = y + Math.sin(a + sw) * L;
      const f = faceZ(x, y), f2 = faceZ(x2, y2);
      const o = [x, y, f.z - 0.0008], e = [x2, y2, f2.z + 0.0008];
      setF(OK.disc, [1, 1, 1], 0, 1);
      const nrm = norm(add(bodyN(f.t, f.a), [0, 0, 0.3]));
      feather(g, o, sub(e, o), [0, 0, 1], len(sub(e, o)), 0.005, { segs: 2, cols: 1, bend: -0.02, cup: 0, sn: nrm, nb: 1, flex: 0.05 });
    }
    // short, dense ruff feathers curling along the rim
    for (let i = 0; i < 360; i++) {
      const a = lerp(-PI / 2 + 0.05, PI / 2 - 0.05, R());
      const k = 0.93 + R() * 0.12;
      const [px, y] = discPt(a, k), x = px * sd;
      const [qx, qy] = discPt(a + (R() - 0.5) * 0.06, k + 0.13);
      const f = faceZ(x, y), f2 = faceZ(qx * sd, qy), n = bodyN(f.t, f.a);
      const o = mad([x, y, f.z], n, -0.001), e = mad([qx * sd, qy, f2.z], n, 0.0012);
      g.skin(skinAt([x, y, f.z])); setF(OK.disc, [1, 1, 1], 1, 0.97);
      feather(g, o, sub(e, o), n, len(sub(e, o)) * 1.1, 0.005, { segs: 2, cols: 1, bend: -0.08, cup: 0, sn: n, nb: 0.95, flex: 0.2 });
    }
    g.bone(B.head);
    // bristles veiling the base of the bill
    for (let i = 0; i < 90; i++) {
      const x = sd * R.range(0.004, 0.016), y = R.range(0.305, 0.336); const f = faceZ(x, y);
      setF(OK.disc, [1, 1, 1], 0.5, 0.95);
      const d = norm([-sd * 0.35 + (R() - 0.5) * 0.3, -0.85 + R() * 0.3, 0.5]);
      feather(g, [x, y, f.z - 0.001], d, norm([sd, 0.2, 0.6]), 0.010 + R() * 0.007, 0.0035, { segs: 2, cols: 1, bend: 0.15, cup: 0, sn: norm([sd * 0.5, 0, 1]), nb: 0.9, flex: 0.1 });
    }
  }

  // ---------------- eyes (lids are drawn in the shader)
  const eyeC = [];
  for (const sd of [1, -1]) {
    const c = [EYE[0] * sd, EYE[1], EYE[2]]; eyeC.push(c);
    const fw = norm([sd * 0.14, 0.03, 1]);
    const rt = norm(cross([0, 1, 0], fw)), up = cross(fw, rt);
    g.bone(B.head); g.mat(OK.eye, [1, 1, 1], 0.05); g.aux(sd > 0 ? 1 : 0, 0, 0, 0); g.aux2(0, 0, 0, 0); g.ao(1);
    g.patch(36, 16, (u, v) => { const a = u * TAU, th = v * 1.6; const d = add(mul(fw, Math.cos(th)), add(mul(rt, Math.cos(a) * Math.sin(th)), mul(up, Math.sin(a) * Math.sin(th)))); return mad(c, d, ER * (1 + 0.06 * Math.exp(-th * th * 3))); },
      { wrap: true, flip: true, uv: (u, v) => [Math.cos(u * TAU) * v * 1.6, Math.sin(u * TAU) * v * 1.6] });
    for (let i = 0; i < 140; i++) {
      const a = (i / 140) * TAU + R() * 0.05, rad = add(mul(rt, Math.cos(a)), mul(up, Math.sin(a)));
      const rr = ER * R.range(0.78, 0.86);
      const o = mad(mad(c, rad, rr), fw, ER * 0.58);
      setF(OK.disc, [1, 1, 1], 0, 0.95);
      feather(g, o, norm(mad(rad, fw, -0.4)), fw, 0.012 + R() * 0.006, 0.006, { segs: 1, cols: 1, bend: 0.1, cup: 0, sn: norm(mad(fw, rad, 0.4)), nb: 1, flex: 0 });
    }
  }

  // ---------------- bill: short, hooked, half buried in bristles
  let beakTip;
  {
    const by = 0.314, bz = faceZ(0.0005, by).z - 0.0135;
    g.bone(B.head); g.mat(OK.beak, col('#a8996f'), 0.35); g.aux(0, 0, 0, 0); g.aux2(0, 0, 0, 0); g.ao(1);
    const spine = curve([[0, by + 0.009, bz - 0.006], [0, by + 0.004, bz + 0.008], [0, by - 0.004, bz + 0.016], [0, by - 0.014, bz + 0.018], [0, by - 0.023, bz + 0.014]], 14);
    g.patch(16, 14, (u, v) => {
      const i = Math.min(13, Math.floor(v * 14)), q = mix3(spine[i], spine[i + 1], v * 14 - i);
      const T = norm(sub(spine[i + 1], spine[i])), N = cross([1, 0, 0], T);
      const a = u * TAU, w = 0.0085 * (1 - v) ** 0.75 + 0.0005, h = 0.011 * (1 - v) ** 0.75 + 0.0005;
      const ridge = Math.cos(a);
      return add(add(q, [Math.sin(a) * w * (1 - 0.35 * Math.max(0, ridge)), 0, 0]), mul(N, -ridge * h));
    }, { wrap: true, flip: true, uv: (u, v) => [u, v] });
    g.tube(curve([[0, by - 0.008, bz - 0.002], [0, by - 0.013, bz + 0.007], [0, by - 0.018, bz + 0.012]], 6), (t) => 0.0055 * (1 - t) + 0.001, 8, { uv01: true });
    beakTip = [0, by - 0.018, bz + 0.014];
  }

  // ---------------- tail
  for (let i = 0; i < 12; i++) {
    const u = (i / 11) * 2 - 1, sd = u < 0 ? -1 : 1;
    g.bone(B.tail, sd > 0 ? B.tailL : B.tailR, Math.abs(u));
    setF(OK.flight, mix3(P.back, P.buff, 0.15 + R() * 0.1), 0.5, 0.85);
    const o = [u * 0.018, 0.08 - Math.abs(u) * 0.004, -0.075 + Math.abs(u) * 0.004];
    feather(g, o, norm([u * 0.25, -0.58, -0.8]), norm([u * 0.3, 0.8, -0.58]), 0.115 - Math.abs(u) * 0.015, 0.04, { segs: 5, bend: 0.06, cup: 0.15, nb: 0.3, flex: 0.5, taper: (v) => 0.6 + 0.4 * Math.sin(Math.min(1, v * 1.3) * PI * 0.75) });
  }

  // ---------------- folded wings
  for (const sd of [1, -1]) {
    const S = wingSurf(sd), wb = sd > 0 ? B.wingL : B.wingR;
    g.bone(wb);
    const q0 = S(0.5, 0.5), q1 = S(0.55, 0.5), q2 = S(0.5, 0.55);
    const flip = dot(cross(sub(q1.p, q0.p), sub(q2.p, q0.p)), q0.n) < 0;
    g.mat(OK.wingbase, mul(P.back2, 0.85), 0.8); g.aux(0, 0, 0, 0); g.aux2(0, 0, 0, 0); g.ao(0.8);
    g.patch(16, 18, (u, v) => { const q = S(u, lerp(0.0, 0.85, v)); return mad(q.p, q.n, -0.003 - (1 - smooth(0, 0.15, Math.min(u, 1 - u))) * 0.016); }, { flip, uv: (u, v) => [u * 0.15, v * 0.2] });
    // inner face so a lifted wing has thickness
    g.patch(8, 10, (u, v) => { const q = S(u, lerp(0.0, 0.85, v)); return mad(q.p, q.n, -0.019); }, { flip: !flip, nrm: (u, v) => mul(S(u, lerp(0, 0.85, v)).n, -1), uv: (u, v) => [u * 0.15, v * 0.2] });
    const o = { asp: 0.65, flip };
    const fl = (k = 0) => mul(mix3(P.back, P.buff, 0.15 + k), R.range(0.93, 1.06));
    const taper = (v) => 0.7 + 0.3 * smooth(0, 0.3, v);
    for (let i = 0; i < 10; i++) { const k = i / 9; setF(OK.flight, fl(-0.05), 0.9, 0.9, k); conform(g, S, lerp(0.55, 0.08, k), 0.40 + k * 0.05, lerp(0.8, 0.25, k), 1.18 - k * 0.1, 0.17, 0.001 + (1 - k) * 0.004, { ...o, segs: 10, taper, rise: 0.002 }); }
    for (let i = 0; i < 11; i++) { const k = i / 10; setF(OK.flight, fl(0.05), 0.5, 0.95, k); conform(g, S, lerp(0.95, 0.18, k), 0.34 + k * 0.06, lerp(1.02, 0.42, k), 0.86 + k * 0.1, 0.17, 0.006 + (1 - k) * 0.004, { ...o, segs: 8, taper, rise: 0.002 }); }
    for (let i = 0; i < 13; i++) { const k = i / 12; setF(OK.flight, fl(0.0), 0.2, 1, k); conform(g, S, lerp(0.98, 0.05, k), 0.28 + k * 0.08, lerp(1.0, 0.14, k), 0.54 + k * 0.08, 0.14, 0.011 + (1 - k) * 0.002, { ...o, segs: 5, taper }); }
    for (let row = 0; row < 9; row++) {
      const v0 = 0.29 - row * 0.04, n = 15;
      for (let i = 0; i < n; i++) {
        const k = (i + (row % 2) * 0.5 + R() * 0.4) / n;
        let c = mix3(P.back, P.back2, R() * 0.8);
        if (row < 2 && R() < 0.2) c = mix3(c, P.cream, 0.5);
        setF(OK.feather, c, 0.1, 1, R());
        const vv = v0 + (1 - k) * 0.07;
        conform(g, S, k, vv, k + 0.05, vv + 0.17 - row * 0.006, 0.13, 0.014 + row * 0.0005 - smooth(4, 9, row) * 0.011, { ...o, segs: 3, taper, rise: 0.003, flex: 0.6 });
      }
    }
    // scapulars carrying the row of pale spots
    for (let i = 0; i < 60; i++) {
      const v = R.range(-0.02, 0.42), u = R.range(0.75, 1.12);
      g.skin([[wb, 0.5], [B.chest, 0.5]]);
      setF(OK.feather, R() < 0.22 && u < 0.95 && v > 0.1 ? mix3(P.cream, P.buff, 0.35) : mix3(P.back, P.back2, R()), 0.1, 1, R());
      conform(g, S, u, v, u - 0.08, v + 0.2, 0.14, 0.017, { ...o, segs: 3, taper, rise: 0.004, flex: 0.8 });
    }
    // a few flank feathers softening the leading edge
    for (let i = 0; i < 22; i++) {
      const v = R.range(0.15, 0.6), u = R.range(-0.16, -0.08);
      const q = S(u, v); const pl = plumage(q.p, q.n);
      g.skin(skinAt(q.p));
      setF(OK.feather, mul(mix3(pl.c, P.buff, 0.7), R.range(0.9, 1.0)), 0.8, 0.85, R());
      conform(g, S, u, v, u + 0.03, v + 0.18, 0.12, 0.012, { ...o, segs: 3, taper, rise: 0.003, flex: 0.8, r3: 0 });
    }
    for (let i = 0; i < 24; i++) {
      const v = R.range(0.1, 0.7), q = S(R.range(0.08, 0.85), v);
      drops.push({ p: mad(q.p, q.n, v < 0.4 ? 0.0195 : v < 0.55 ? 0.0155 : 0.0125), n: q.n, skin: [[wb, 1]] });
    }
  }

  // ---------------- short, heavily feathered legs, mostly hidden by the belly
  const feet = [];
  for (const sd of [1, -1]) {
    const hip = [sd * HIP[0], HIP[1], HIP[2]], ank = [sd * 0.036, 0.012, 0.05];
    feet.push(ank);
    const lb = sd > 0 ? B.legL : B.legR, fb = sd > 0 ? B.footL : B.footR;
    const legC = mix3(P.buff, P.cream, 0.5);
    g.mat(OK.coat, mul(legC, 0.85), 0.9); g.aux(1, 0, 1, 0); g.aux2(0, 0, 0, 0);
    const path = curve([add(hip, [0, 0.03, 0]), hip, mix3(hip, ank, 0.5), ank, add(ank, [0, -0.004, 0.004])], 10);
    const rad = (t) => lerp(0.034, 0.015, smooth(0.3, 1.0, t));
    g.tube(path, rad, 12, { onRing: (g, t) => { g.skin([[B.hips, 1 - smooth(0, 0.4, t)], [lb, smooth(0, 0.4, t) * (1 - smooth(0.8, 1, t))], [fb, smooth(0.8, 1, t)]]); g.ao(lerp(0.5, 0.8, t)); } });
    for (let i = 0; i < 160; i++) {
      const t = R.range(0.4, 0.97), a = R() * TAU, c = path[Math.round(t * 10)], r = rad(t);
      const n = [Math.cos(a), 0, Math.sin(a)];
      g.skin([[lb, 1 - smooth(0.8, 1, t)], [fb, smooth(0.8, 1, t)]]); setF(OK.down, mul(mix3(legC, P.buff, R() * 0.6), 0.9), 0, 0.75);
      feather(g, mad(c, n, r * 0.8), norm([n[0] * 0.25, -1, n[2] * 0.25]), n, Math.min(0.024, c[1] + 0.002), 0.014, { segs: 2, cols: 1, cup: 0, bend: 0.1, flex: 0.3, nb: 0.9 });
    }
    g.bone(fb);
    for (const [ang, k] of [[-0.4, 1], [0.3, 1], [1.2, 0.8], [PI - 0.3, 0.65]]) {
      const d = [Math.sin(ang) * sd, 0, Math.cos(ang)], L = 0.03 * k;
      const b0 = add(ank, [0, -0.003, 0.004]);
      const pts = curve([b0, mad(b0, d, L * 0.4), [b0[0] + d[0] * L * 0.8, 0.007, b0[2] + d[2] * L * 0.8], [b0[0] + d[0] * L, 0.006, b0[2] + d[2] * L]], 8);
      g.mat(OK.coat, mul(legC, 0.8), 0.9); g.aux(1, 0, 1, 0); g.aux2(0, 0, 0, 0); g.ao(0.85);
      g.tube(pts, (t) => 0.0085 * (1 - t * 0.4) * (1 + 0.08 * Math.sin(t * 18)), 8, { caps: true });
      for (let i = 0; i < 12; i++) { const c = pts[1 + (i % 6)]; setF(OK.down, mul(legC, 0.88), 0, 0.85); feather(g, add(c, [R.gauss() * 0.003, 0.0065, R.gauss() * 0.003]), norm(add(d, [0, -0.2, 0])), [0, 1, 0], 0.011, 0.009, { segs: 1, cols: 1, cup: 0, bend: 0.2, flex: 0 }); }
      const e = pts[8];
      g.mat(OK.claw, col('#2e2a26'), 0.3); g.ao(1); g.aux2(0, 0, 0, 0);
      g.tube(curve([add(e, [0, 0.001, 0]), add(mad(e, d, 0.007), [0, 0.001, 0]), add(mad(e, d, 0.012), [0, -0.003, 0]), add(mad(e, d, 0.013), [0, -0.007, 0])], 6), (t) => 0.0034 * (1 - t) + 0.0004, 6);
    }
  }

  // ---------------- beads of water clinging to the plumage
  for (const d of drops) {
    const r = R.range(0.0018, 0.0036) * (R() < 0.15 ? 1.3 : 1);
    g.skin(d.skin); g.mat(OK.drop, [1, 1, 1], 0.05); g.ao(1); g.aux(R(), r / 0.006, R(), 0); g.aux2(0, 0, 0, 0);
    const T = norm(cross(d.n, Math.abs(d.n[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0])), Bt = cross(d.n, T);
    const base = g.n, NS = 10, NRg = 5;
    for (let j = 0; j <= NRg; j++) for (let i = 0; i <= NS; i++) {
      const th = (j / NRg) * PI * 0.7, ph = (i / NS) * TAU;
      const dir = add(mul(d.n, Math.cos(th)), add(mul(T, Math.cos(ph) * Math.sin(th)), mul(Bt, Math.sin(ph) * Math.sin(th))));
      const q = mad(mad(d.p, dir, r), d.n, -r * 0.25 * Math.cos(th));
      g.v(q[0], q[1] - r * 0.25 * (1 - Math.cos(th)), q[2], dir[0], dir[1], dir[2], Math.cos(th), 0);
    }
    for (let j = 0; j < NRg; j++) for (let i = 0; i < NS; i++) { const a = base + j * (NS + 1) + i; g.qi(a, a + NS + 1, a + NS + 2, a + 1); }
  }
  return { g, eyeC, beakTip, feet };
}

// ====================================================================== spread wings
function buildWing(sd) {
  const g = new Geo(12000), R = rng(sd > 0 ? 77 : 78), F = [];
  const add1 = (o) => {
    const i = F.length; F.push(o);
    g.bone(i);
    g.mat(o.kind ?? OK.flight, o.c, 0.7); g.ao(o.ao ?? 1); g.aux(o.pat ?? 0.5, R(), R(), o.under ? 1 : 0);
    feather(g, [0, 0, 0], [0, 1, 0], [0, 0, 1], o.L, o.W, { segs: o.segs || 5, bend: o.bend ?? 0.06, cup: o.cup ?? 0.12, nb: 0.2, asym: o.asym, flex: 0.6, cols: 2,
      r3: 1, taper: o.taper || ((v) => (0.55 + 0.45 * smooth(0, 0.3, v)) * (1 - 0.25 * smooth(0.7, 1, v))) });
  };
  const fl = (k = 0) => mul(mix3(P.back, P.buff, 0.2 + k), R.range(0.92, 1.06));
  for (let i = 0; i < 14; i++) { const u = i / 13; add1({ grp: 'sec', u, s: lerp(0.06, 0.56, u), L: lerp(0.16, 0.2, smooth(0, 0.4, u)), W: 0.052, c: fl(0.05) }); }
  for (let i = 0; i < 10; i++) { const u = i / 9; add1({ grp: 'pri', u, s: lerp(0.58, 1.0, u), L: 0.21 + 0.09 * Math.sin(Math.min(1, u * 1.15) * PI * 0.62) - (u > 0.85 ? 0.03 : 0), W: 0.048, c: fl(-0.05), asym: 0.65, pat: 0.9 }); }
  for (let i = 0; i < 20; i++) { const u = i / 19; add1({ grp: 'cov', row: 0, u, s: lerp(0.05, 0.92, u), L: lerp(0.11, 0.09, u), W: 0.044, c: fl(-0.05), pat: 0.2, segs: 3 }); }
  const tp = (v) => 0.7 + 0.3 * v;
  for (let i = 0; i < 24; i++) { const u = i / 23; add1({ grp: 'cov', row: 1, u, s: lerp(0.03, 0.9, u), L: 0.08, W: 0.04, c: mix3(P.back, P.back2, R()), kind: OK.feather, pat: 0.1, segs: 3, taper: tp }); }
  for (let i = 0; i < 26; i++) { const u = i / 25; add1({ grp: 'cov', row: 2, u, s: lerp(0.0, 0.88, u), L: 0.06, W: 0.04, c: mix3(P.back, P.rust, R() * 0.3), kind: OK.feather, pat: 0.1, segs: 2, taper: tp }); }
  for (let i = 0; i < 26; i++) { const u = i / 25; add1({ grp: 'cov', row: 3, u, s: lerp(0.0, 0.85, u), L: 0.05, W: 0.04, c: mix3(P.back, P.back2, R()), kind: OK.feather, pat: 0.1, segs: 2, taper: tp }); }
  for (let i = 0; i < 36; i++) { const u = (i % 12) / 11, row = Math.floor(i / 12); add1({ grp: 'und', row, u, s: lerp(0.02, 0.9, u), L: [0.12, 0.08, 0.06][row], W: 0.06, c: mix3(P.cream, P.buff, 0.4 + R() * 0.6), kind: OK.down, pat: 0, segs: 2, under: true, taper: (v) => 0.8 + 0.2 * v }); }
  return { g, F, sd };
}

export const POSE0 = { yaw: 0, pitch: 0, roll: 0, lean: 0, twist: 0, crouch: 0, breath: 0, blink: 0, squint: 0, spread: 0, flap: 0, flapPh: 0, shake: 0, shakeT: 0, wet: 1, ruffle: 0, tail: 0, legs: 0, look: 0, bodyPitch: 0, sway: 0, puff: 0, reach: 0, tuft: 0, legsFwd: 0, glide: 0, wingLift: 0, glow: 0, alpha: 1, rig: 0 };

export class Owl {
  static async create(stage) {
    await stage.program('owl', OWL_SHADER, { shadowCut: true });
    return new Owl(stage);
  }
  constructor(stage) {
    this.st = stage;
    const G = buildOwlGeo(); this.G = G;
    this.base = stage.allocBones(NB);
    this.tris = G.g.ni / 3;
    this.obj = stage.add('owl', G.g, { prog: 'owl', bones: this.base });
    G.g = null;
    this.wings = [1, -1].map((sd) => { const w = buildWing(sd); w.base = stage.allocBones(w.F.length); w.obj = stage.add('owlWing' + sd, w.g, { prog: 'owl', bones: w.base }); w.g = null; this.prepWing(w); return w; });
    this.pose = { ...POSE0 };
    this.m = m4.create(); this.headM = m4.create();
    this.scale = 1;
  }
  set visible(v) { this.obj.visible = v; for (const w of this.wings) w.obj.visible = v && this.pose.spread > 0.02; }
  get visible() { return this.obj.visible; }
  reset() { Object.assign(this.pose, POSE0); return this.pose; }

  prepWing(w) {
    for (const f of w.F) {
      const sx = f.s * 0.40;
      const lead = 0.035 * Math.sin(f.s * PI * 0.9) - Math.max(0, f.s - 0.6) * 0.14;
      const ang = f.s > 0.58 ? lerp(0.3, 1.25, (f.s - 0.58) / 0.42) : lerp(-0.15, 0.25, f.s / 0.58);
      let o, d, n = [0, 1, 0];
      if (f.grp === 'sec') { o = [sx, -0.004 - f.u * 0.004, lead - 0.035]; d = [lerp(-0.15, 0.25, f.u), -0.03, -1]; }
      else if (f.grp === 'pri') { const a = lerp(0.3, 1.35, f.u ** 1.1); o = [sx, -0.008 - f.u * 0.004, lead - 0.03 + f.u * 0.02]; d = [Math.sin(a), -0.04, -Math.cos(a)]; }
      else if (f.grp === 'cov') { const back = [0.03, 0.016, 0.004, -0.008][f.row]; o = [sx, 0.004 + f.row * 0.004 + (1 - f.u) * 0.002, lead - back + 0.012]; d = [Math.sin(ang), -0.08 - f.row * 0.03, -Math.cos(ang)]; }
      else { o = [sx, -0.02 - f.row * 0.004, lead - [0.03, 0.015, 0.0][f.row]]; d = [Math.sin(ang), -0.06, -Math.cos(ang)]; n = [0, -1, 0]; }
      f.o = o; f.d = norm(d); f.n = n;
    }
  }

  update(m) {
    const p = this.pose, st = this.st; this.m = m;
    const set = (i, M_) => st.setBone(this.base + i, M_);
    const fly = p.spread;
    const sh = p.shake, shT = p.shakeT * 36;
    const tw = (k) => Math.sin(shT - k) * sh;
    const drop = -p.crouch * 0.025;
    const br = 1 + p.breath * 0.012 + p.puff * 0.05;
    const bp = p.lean + p.bodyPitch;
    const root = M.mul(M.t(p.sway * 0.01, drop + p.breath * 0.001, 0), M.about(PIV.hips, M.mul(M.rx(bp), M.rz(p.sway * 0.05 + tw(0) * 0.1), M.ry(p.twist + tw(0.5) * 0.22))));
    const hips = root;
    const cR = M.mul(M.ry(tw(1.2) * 0.28), M.rz(tw(1.0) * 0.1));
    const chest = M.mul(root, M.about(PIV.chest, M.mul(cR, M.s(br, 1, br))));
    const chestR = M.mul(root, M.about(PIV.chest, cR));
    const hp = p.pitch - bp * 0.85;
    const neck = M.mul(chestR, M.about(PIV.neck, M.mul(M.ry(p.yaw * 0.4 + tw(2) * 0.3), M.rx(hp * 0.4), M.rz(p.roll * 0.4))));
    const head = M.mul(neck, M.t(0, -p.crouch * 0.008 + p.reach * 0.004, p.reach * 0.02), M.about(PIV.head, M.mul(M.ry(p.yaw * 0.6 + tw(2.6) * 0.35), M.rx(hp * 0.6), M.rz(p.roll * 0.6 + tw(2.4) * 0.2))));
    this.headM = head; this.chestM = chestR;
    set(B.root, m4.create()); set(B.hips, hips); set(B.chest, chest); set(B.neck, neck); set(B.head, head);
    // rx(-) swings the tail down toward -Y, in line with the spine for flight
    const tail = M.mul(hips, M.about(PIV.tail, M.mul(M.rx(p.tail * 0.5 - fly * 0.6 + Math.sin(shT) * sh * 0.1), M.ry(tw(0) * 0.2))));
    set(B.tail, tail);
    set(B.tailL, M.mul(tail, M.about(PIV.tail, M.rz(fly * 0.4 + p.tail * 0.1)))); set(B.tailR, M.mul(tail, M.about(PIV.tail, M.rz(-fly * 0.4 - p.tail * 0.1))));
    const close = sat(Math.max(p.blink, p.squint * 0.6));
    const fold = 1 - smooth(0.05, 0.4, fly);
    [1, -1].forEach((sd, i) => {
      const piv = [sd * 0.075, 0.245, -0.01];
      const lift = p.wingLift * 0.35 + sh * (0.18 + 0.1 * Math.sin(shT + i)) + (1 - fold) * 0.8 + p.puff * 0.05;
      const k = Math.max(0.001, lerp(0.3, 1, fold)) * (fold < 0.05 ? 0.01 : 1);
      set(sd > 0 ? B.wingL : B.wingR, M.mul(chest, M.about(piv, M.mul(M.rz(sd * lift), M.rx(lift * 0.4), M.s(k)))));
      const ank = this.G.feet[i], hip = [sd * HIP[0], HIP[1], HIP[2]];
      const hipW = M.pt(hips, hip);
      const tuck = sat(p.legs);
      const tucked = M.pt(hips, [sd * 0.03, 0.06 - p.legsFwd * 0.07, -0.06 + p.legsFwd * 0.16]);
      const foot = mix3(ank, tucked, tuck);
      set(sd > 0 ? B.legL : B.legR, alignM(hip, sub(ank, hip), hipW, sub(foot, hipW)));
      set(sd > 0 ? B.footL : B.footR, M.mul(M.t(foot), M.rx(tuck * (1.2 - p.legsFwd * 1.6)), M.t(mul(ank, -1))));
    });
    for (const w of this.wings) { w.obj.visible = this.obj.visible && fly > 0.02; if (w.obj.visible) this.poseWing(w, chestR); }
    const c = [p.wet, p.ruffle + sh * 0.8 + p.puff * 0.5, p.shakeT, p.glow], d = [p.look, close, this.scale, p.rig];
    for (const o of [this.obj, this.wings[0].obj, this.wings[1].obj]) { o.m = m; o.c = c; o.d = d; o.alpha = p.alpha; o.b[2] = this.outK ?? -1; }
  }

  poseWing(w, body) {
    const p = this.pose, sd = w.sd, sp = smooth(0.02, 1, p.spread);
    const sh = [sd * 0.055, 0.235, -0.02];
    const ph = p.flapPh, amp = p.flap;
    const stroke = Math.sin(ph) * amp, lag = Math.sin(ph - 0.9) * amp, lag2 = Math.sin(ph - 1.6) * amp;
    const up = Math.max(0, Math.cos(ph)) * amp * (1 - 0.7 * p.legsFwd);
    const toModel = M.basis([sd, 0, 0], [0, 0, -1], [0, 1, 0], sh);
    const j1 = 0.13, j2 = 0.25, cl = 1 - sp;
    const a0 = 0.12 + p.glide + stroke * 0.75 - cl * 1.1;
    const J = [];
    let jm = M.mul(body, toModel, M.rz(a0), M.ry(-0.12 + stroke * 0.1 + up * 0.2 + cl * 0.6));
    J.push(jm);
    jm = M.mul(jm, M.about([j1, 0, 0], M.mul(M.rz((lag - stroke) * 0.5), M.ry(up * 0.3 - 0.1 - cl * 1.2))));
    J.push(jm);
    jm = M.mul(jm, M.about([j2, 0, 0], M.mul(M.rz((lag2 - lag) * 0.6 - 0.08), M.ry(up * 0.45 + 0.1 + cl * 1.6))));
    J.push(jm);
    const sc = lerp(0.55, 1, smooth(0, 0.6, sp));
    const tw = Math.cos(ph) * amp * -0.25;
    const D = this.st.boneData;
    for (let i = 0; i < w.F.length; i++) {
      const f = w.F[i], m = J[f.o[0] < j1 ? 0 : f.o[0] < j2 ? 1 : 2];
      const y = norm([f.d[0], f.d[1] + tw * (f.grp === 'pri' ? 1 : 0.5), f.d[2]]);
      const x = norm(cross(y, f.n)), z = cross(x, y);
      const o = M.pt(m, f.o), Y = M.dir(m, y), Z = M.dir(m, z), X = norm(cross(Y, Z));
      const q = (w.base + i) * 16;
      D[q] = X[0] * sc; D[q + 1] = X[1] * sc; D[q + 2] = X[2] * sc; D[q + 3] = 0;
      D[q + 4] = Y[0] * sc; D[q + 5] = Y[1] * sc; D[q + 6] = Y[2] * sc; D[q + 7] = 0;
      D[q + 8] = Z[0]; D[q + 9] = Z[1]; D[q + 10] = Z[2]; D[q + 11] = 0;
      D[q + 12] = o[0]; D[q + 13] = o[1]; D[q + 14] = o[2]; D[q + 15] = 1;
    }
  }
  beak() { return M.pt(this.m, M.pt(this.headM, this.G.beakTip)); }
  headPos() { return M.pt(this.m, M.pt(this.headM, HC)); }
  headMatrix() { return M.mul(this.m, this.headM); }
}

function alignM(p0, d0, p1, d1) {
  const a = norm(d0), b = norm(d1), ax = cross(a, b), s = len(ax), c = dot(a, b);
  const R = s < 1e-6 ? m4.create() : M.axis(ax, Math.atan2(s, c));
  return M.mul(M.t(p1), R, M.t(mul(p0, -1)));
}
