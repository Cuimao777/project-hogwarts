// Small furnishings shared across the civic rooms. Most are stamped straight into room geometry.
import { M, PI, HP, TAU, lerp, clamp, curve, smooth, memo, put, latheZ, latheX, ringZ, ringX, discZ, gem, blob, dome, pipe, turned, finial, knob, panel, drawer, pillow, cover, folded, roll, hung, curtain, art, artH, artDisc, artFill, label, mulc, beamSweep, mouldBox, frame, scroll, rosette } from './common.js';

export const REMEDY = [[0.62, 0.27, 0.05], [0.46, 0.08, 0.06], [0.14, 0.34, 0.15], [0.1, 0.22, 0.48], [0.66, 0.5, 0.16], [0.13, 0.38, 0.36], [0.32, 0.16, 0.07], [0.62, 0.6, 0.52]];
export const CROCKS = [[0.85, 0.82, 0.75], [0.6, 0.66, 0.75], [0.62, 0.5, 0.36], [0.58, 0.64, 0.56], [0.78, 0.72, 0.6]];
export const BOOKS = [[0.28, 0.08, 0.06], [0.1, 0.16, 0.1], [0.1, 0.12, 0.2], [0.26, 0.16, 0.08], [0.34, 0.25, 0.13], [0.15, 0.1, 0.08], [0.22, 0.1, 0.12], [0.12, 0.18, 0.18]];
export const CLOTHS = [[0.3, 0.07, 0.06], [0.1, 0.18, 0.12], [0.1, 0.12, 0.22], [0.42, 0.3, 0.13], [0.26, 0.16, 0.1], [0.12, 0.2, 0.21], [0.26, 0.12, 0.14]];
export const PASTEL = [[1, 0.82, 0.86], [0.82, 0.9, 1], [0.86, 1, 0.9], [1, 0.94, 0.8], [0.92, 0.88, 1]];

// ------------------------------------------------------------------ vessels (white, tinted on stamp)
const VESSELS = [
  // tall bottle
  { w: 0.085, h: 0.27, fill: 0.14, p: [[0.036, 0], [0.04, 0.01], [0.04, 0.16], [0.03, 0.19], [0.016, 0.21], [0.015, 0.25], [0.019, 0.255]], cap: [0.013, 0.25, 0.03], lab: [0.04, 0.08] },
  // squat flask
  { w: 0.125, h: 0.2, fill: 0.08, p: [[0.035, 0], [0.058, 0.03], [0.063, 0.065], [0.052, 0.105], [0.022, 0.14], [0.017, 0.18], [0.022, 0.185]], cap: [0.015, 0.18, 0.03] },
  // jar
  { w: 0.115, h: 0.17, fill: 0.11, p: [[0.05, 0], [0.056, 0.01], [0.056, 0.13], [0.045, 0.145], [0.047, 0.155]], cap: [0.042, 0.15, 0.025], lab: [0.056, 0.07] },
  // vial
  { w: 0.055, h: 0.15, fill: 0.085, p: [[0.022, 0], [0.025, 0.01], [0.025, 0.1], [0.013, 0.12], [0.015, 0.135]], cap: [0.011, 0.13, 0.025], lab: [0.025, 0.055] },
  // conical
  { w: 0.115, h: 0.22, fill: 0.08, p: [[0.055, 0], [0.058, 0.012], [0.018, 0.15], [0.016, 0.2], [0.02, 0.205]], cap: [0.014, 0.2, 0.03] },
  // shouldered decanter
  { w: 0.105, h: 0.3, fill: 0.13, p: [[0.04, 0], [0.05, 0.03], [0.052, 0.14], [0.03, 0.18], [0.014, 0.2], [0.014, 0.26], [0.022, 0.27]], cap: [0.016, 0.265, 0.04], lab: [0.051, 0.085] },
  // square-shouldered medicine bottle
  { w: 0.08, h: 0.2, fill: 0.11, seg: 4, p: [[0.044, 0], [0.048, 0.01], [0.048, 0.13], [0.02, 0.155], [0.018, 0.18], [0.022, 0.185]], cap: [0.015, 0.18, 0.025], lab: [0.034, 0.07], flat: true },
];
const radAt = (p, y) => { for (let i = 0; i < p.length - 1; i++) if (y <= p[i + 1][1]) return lerp(p[i][0], p[i + 1][0], clamp((y - p[i][1]) / Math.max(1e-5, p[i + 1][1] - p[i][1]), 0, 1)); return p[p.length - 1][0]; };
const vesselGeo = (k, glow, lab) => memo(`ves${k}${glow}${lab}`, (g) => {
  const V = VESSELS[k], o = { seg: V.seg || 10, crease: V.seg ? 20 : 70, phase: V.seg ? PI / 4 : 0, minSeg: 4 };
  const lo = [...V.p.filter((p) => p[1] < V.fill - 0.004), [radAt(V.p, V.fill), V.fill]], hi = [[radAt(V.p, V.fill), V.fill], ...V.p.filter((p) => p[1] > V.fill + 0.004)];
  M(g, glow ? 'potion' : 'vial'); g.lathe(lo, o);
  g.extra(1, 0, 0, 1); g.lathe(hi, o); g.extra(1, 0, 0, 0);
});
const capGeo = (k, lab) => memo(`cap${k}${lab}`, (g) => {
  const V = VESSELS[k], [r, y, h] = V.cap;
  if (k === 5 || k === 1) { M(g, 'vial', [0.5, 0.55, 0.55]); g.extra(1, 0, 0, 1); g.lathe([[r * 0.8, y - 0.005], [r * 0.8, y + 0.012], [r * 1.6, y + 0.025], [r * 1.2, y + h], [0, y + h + 0.006]], { seg: 6 }); g.extra(1, 0, 0, 0); }
  else if (k === 2) { g.m('parchment').c(0.8, 0.72, 0.6); g.lathe([[r * 1.35, y - 0.02], [r * 1.18, y - 0.004], [r * 1.25, y + 0.015], [0, y + 0.02]], { seg: 10 }); g.m('rope').c(1); g.cyl(0, y - 0.006, 0, r * 1.22, r * 1.22, 0.006, 10, 0); }
  else { M(g, 'cork'); g.cyl(0, y - 0.005, 0, r, r * 1.1, h, 6); }
  if (V.lab && lab >= 0) { const [lr, ly] = V.lab, w = Math.min(lr * 1.5, 0.07); label(g, lab, 0, ly, w, w * 0.85, lr + 0.0025, V.flat ? 0 : lr + 0.0025); }
});
/** A remedy bottle. */
export function bottle(g, x, y, z, k = 0, col = REMEDY[0], s = 1, o = {}) {
  k %= VESSELS.length; const yaw = o.yaw || 0;
  put(g, vesselGeo(k, o.glow ? 1 : 0, 0), x, y, z, yaw, s, col);
  put(g, capGeo(k, o.lab ?? -1), x, y, z, yaw, s);
  return VESSELS[k].w * s;
}
export const vesselW = (k) => VESSELS[k % VESSELS.length].w;

const crockGeo = (k) => memo('crock' + k, (g) => {
  M(g, 'glaze');
  if (k === 0) { g.lathe([[0.05, 0], [0.058, 0.015], [0.05, 0.08], [0.058, 0.15], [0.05, 0.165], [0.055, 0.175], [0.03, 0.2], [0.012, 0.205], [0.016, 0.22], [0, 0.23]], { seg: 12, crease: 60 }); }
  else if (k === 1) { g.lathe([[0.06, 0], [0.075, 0.04], [0.078, 0.12], [0.06, 0.16], [0.062, 0.17], [0.04, 0.19], [0.015, 0.2], [0.018, 0.215], [0, 0.222]], { seg: 12, crease: 60 }); }
  else { g.lathe([[0.045, 0], [0.05, 0.01], [0.05, 0.08], [0.054, 0.085], [0.05, 0.1], [0, 0.11]], { seg: 12 }); }
});
const crockBand = (k) => memo('crockb' + k, (g) => {
  M(g, 'glaze', [0.14, 0.2, 0.38]);
  if (k === 0) { g.lathe([[0.058, 0.025], [0.057, 0.035]], { seg: 12 }); g.lathe([[0.058, 0.135], [0.0595, 0.145]], { seg: 12 }); label(g, 3, 0, 0.085, 0.06, 0.05, 0.056, 0.056); }
  else if (k === 1) { g.lathe([[0.0795, 0.1], [0.0797, 0.115]], { seg: 12 }); label(g, 9, 0, 0.07, 0.075, 0.055, 0.079, 0.079); }
  else label(g, 8, 0, 0.045, 0.055, 0.042, 0.052, 0.052);
});
export function crock(g, x, y, z, k = 0, col = CROCKS[0], s = 1, yaw = 0) { put(g, crockGeo(k % 3), x, y, z, yaw, s, col); put(g, crockBand(k % 3), x, y, z, yaw, s); }

/** Fill a shelf run with remedies. */
export function remedyRow(g, x0, x1, y, z, hMax, R, o = {}) {
  let x = x0 + 0.015; const dens = o.dens ?? 0.85, cr = o.crocks ?? 0.22;
  while (x < x1 - 0.06) {
    const kind = R();
    if (R() > dens) { x += 0.06 + R() * 0.06; continue; }
    if (kind < cr) {
      const k = R.int(0, 2), s = Math.min(1.05, (hMax - 0.03) / 0.23) * (0.75 + R() * 0.25), w = 0.16 * s;
      if (x + w > x1) break;
      const n = R.int(1, 2), col = R.pick(CROCKS);
      for (let i = 0; i < n && x + w <= x1; i++) { crock(g, x + w / 2, y, z + (R() - 0.5) * 0.03, k, col, s, (R() - 0.5) * 0.6); x += w + 0.01; }
    } else if (kind < cr + 0.1 && hMax > 0.2) {
      const w = 0.16 + R() * 0.08; if (x + w > x1) break;
      M(g, R.pick(['oak', 'walnut', 'oak2'])); const h = 0.07 + R() * 0.06; g.bb(x + w / 2, y + h / 2, z, w - 0.02, h, 0.14, 0.008, { skip: 'y' });
      label(g, R.int(0, 15), x + w / 2, y + h / 2, 0.06, 0.042, z + 0.072);
      if (R() < 0.5) { M(g, 'oak2'); g.in(x + w / 2, y + h, z, (R() - 0.5) * 0.4, () => g.bb(0, 0.03, 0, 0.12, 0.06, 0.1, 0.006, { skip: 'y' })); }
      x += w + 0.01;
    } else if (kind < cr + 0.15) {
      if (x + 0.18 > x1) break;
      M(g, 'linen', 0.9); for (let i = 0; i < 3; i++) g.in(x + 0.04 + (i === 2 ? 0.04 : i * 0.078), y + (i === 2 ? 0.105 : 0.038), z, HP, () => roll(g, 0, -0.038, 0, 0.038, 0.1));
      g.c(1); x += 0.18;
    } else if (kind < cr + 0.18 && hMax > 0.26) {
      if (x + 0.16 > x1) break;
      for (let i = 0; i < 4; i++) { const t = 0.03 + R() * 0.012, h = 0.18 + R() * 0.06; M(g, 'leather', R.pick(BOOKS)); g.bx(x, y, z - 0.08, x + t - 0.003, y + h, z + 0.07, 'yz'); x += t; }
      g.c(1); x += 0.01;
    } else {
      const k = R.pick([0, 0, 1, 2, 2, 3, 3, 4, 5, 6, 6]), V = VESSELS[k], s = Math.min(1.2, (hMax - 0.03) / V.h) * (0.82 + R() * 0.2), w = V.w * s;
      if (x + w > x1) break;
      const n = R.int(2, 4), col = R.pick(o.cols || REMEDY), glow = R() < (o.glow ?? 0.3) * 0.7, lab = R.int(0, 15);
      for (let i = 0; i < n && x + w <= x1; i++) {
        const si = s * (0.94 + R() * 0.08);
        bottle(g, x + w / 2, y, z + (R() - 0.5) * 0.05, k, mulc(col, 0.8 + R() * 0.3), si, { glow, lab: o.labels === false ? -1 : lab, yaw: (R() - 0.5) * 0.6 });
        if (o.back && R() < 0.6) bottle(g, x + w, y, z - 0.1, (k + 3) % 7, mulc(R.pick(REMEDY), 0.7), Math.min(1, (hMax - 0.03) / 0.3) * 0.95, {});
        x += w + 0.01;
      }
    }
    x += R() * 0.015;
  }
  g.c(1);
}

// ------------------------------------------------------------------ tableware & desk things
export function book(g, x, y, z, yaw, w = 0.17, t = 0.045, d = 0.24, col = BOOKS[0]) {
  g.in(x, y, z, yaw, () => {
    M(g, 'leather', col); g.bx(-w / 2, 0, -d / 2, w / 2, 0.006, d / 2, 'y'); g.bx(-w / 2, t - 0.006, -d / 2, w / 2, t, d / 2); g.bx(-w / 2, 0, -d / 2, -w / 2 + 0.012, t, d / 2, 'yY');
    g.m('pages'); g.bx(-w / 2 + 0.012, 0.006, -d / 2 + 0.006, w / 2 - 0.006, t - 0.006, d / 2 - 0.006, 'yYx');
    if (!g.lod) { M(g, 'gilt'); for (const q of [-0.3, 0.3]) g.bx(-w / 2 - 0.002, 0.004, q * d - 0.004, -w / 2 + 0.002, t - 0.004, q * d + 0.004, 'X'); }
  });
}
export function bookStack(g, x, y, z, n, R, s = 1) { let yy = y; for (let i = 0; i < n; i++) { const t = (0.03 + R() * 0.035) * s, w = (0.15 + R() * 0.07) * s; book(g, x + (R() - 0.5) * 0.03, yy, z + (R() - 0.5) * 0.03, R() * 3, w, t, w * 1.4, R.pick(BOOKS)); yy += t; } return yy; }
export function openBook(g, x, y, z, yaw, s = 1, col = BOOKS[3]) {
  g.in(x, y, z, yaw, () => {
    M(g, 'leather', col); g.bx(-0.2, 0, -0.14, 0.2, 0.008, 0.14, 'y');
    for (const sd of [-1, 1]) {
      g.m('paper').c(0.82, 0.78, 0.7); g.surf(5, 1, (u, v) => [sd * u * 0.19, 0.012 + 0.022 * Math.sin(Math.min(1, u * 1.3 + 0.1) * PI * 0.8), (0.5 - v) * 0.26], { facing: [0, 1, 0], uv: (u, v) => [u * 0.25 + (sd > 0 ? 0.25 : 0), v * 0.3] });
      g.m('pages'); g.bx(Math.min(sd * 0.02, sd * 0.19), 0.008, -0.13, Math.max(sd * 0.02, sd * 0.19), 0.02, 0.13, 'yY');
    }
  }, s);
}
export function sheet(g, x, y, z, yaw, w = 0.21, d = 0.29, m = 'paper') { g.in(x, y, z, yaw, () => { g.m(m).c(0.8, 0.76, 0.68); g.face([-w / 2, 0.002, d / 2], [w / 2, 0.002, d / 2], [w / 2, 0.002, -d / 2], [-w / 2, 0.002, -d / 2], [0, 1, 0], [[0, 0], [w, 0], [w, d], [0, d]]); }); }
export function papers(g, x, y, z, n, R, yaw = 0) { for (let i = 0; i < n; i++) sheet(g, x + (R() - 0.5) * 0.08, y + i * 0.0025, z + (R() - 0.5) * 0.08, yaw + (R() - 0.5) * 0.6); }
export function scrollRoll(g, x, y, z, yaw, len = 0.28) { g.in(x, y, z, yaw, () => { g.m('parchment').c(0.85); g.rod([-len / 2, 0.025, 0], [len / 2, 0.025, 0], 0.025, 0.025, 7); M(g, 'wool', [0.5, 0.06, 0.05]); g.rod([-0.01, 0.025, 0], [0.01, 0.025, 0], 0.027, 0.027, 7, false); g.c(1); }); }
export function inkwell(g, x, y, z, yaw = 0) {
  put(g, memo('inkwell', (g) => {
    g.m('glass_dark'); g.lathe([[0.035, 0], [0.04, 0.01], [0.04, 0.035], [0.018, 0.05], [0.018, 0.062], [0.012, 0.062]], { seg: 8 });
    M(g, 'brass'); g.torus(0, 0.06, 0, 0.019, 0.004, 8, 3);
    g.in(0, 0.05, 0, [0, 0, -0.45], () => { g.m('feather').c(0.9, 0.88, 0.8); g.rod([0, 0, 0], [0, 0.26, 0], 0.003, 0.002, 3, false); g.surf(1, 5, (u, v) => [(u - 0.3) * 0.045 * Math.sin(v * PI * 0.95 + 0.1), 0.08 + v * 0.19, 0.01 * v * v], { twoSided: true, facing: [0, 0, 1] }); });
  }), x, y, z, yaw);
}
export function cup(g, x, y, z, yaw = 0, col = [1, 1, 1]) {
  put(g, memo('cup', (g) => {
    M(g, 'china'); g.lathe([[0, 0.004], [0.045, 0.003], [0.07, 0.012], [0.068, 0.015], [0.04, 0.008], [0, 0.008]], { seg: 12 });
    g.lathe([[0.02, 0.008], [0.024, 0.012], [0.038, 0.035], [0.043, 0.065], [0.04, 0.065], [0.034, 0.035]], { seg: 10, smooth: true });
    g.tube(curve(6, (t) => [0.04 + Math.sin(t * PI) * 0.022, 0.058 - t * 0.035, 0]), 0.004, { seg: 4 });
    M(g, 'gold'); g.torus(0, 0.065, 0, 0.042, 0.002, 10, 3);
    M(g, 'glaze', [0.25, 0.1, 0.03]); g.disc(0, 0.055, 0, 0.039, 10);
  }), x, y, z, yaw, 1, col);
}
export function teapot(g, x, y, z, yaw = 0, m = 'china', col = [1, 1, 1]) {
  put(g, memo('teapot' + m, (g) => {
    M(g, m); g.lathe([[0, 0], [0.05, 0], [0.055, 0.01], [0.09, 0.05], [0.095, 0.09], [0.075, 0.13], [0.05, 0.145], [0.052, 0.15], [0.035, 0.165], [0.01, 0.172], [0.016, 0.185], [0, 0.195]], { seg: 14, crease: 60 });
    g.tube(smooth([[0.08, 0.06, 0], [0.12, 0.08, 0], [0.14, 0.13, 0], [0.165, 0.15, 0]], 3), (t) => 0.02 - t * 0.011, { seg: 6 });
    g.tube(smooth([[-0.07, 0.125, 0], [-0.13, 0.13, 0], [-0.135, 0.08, 0], [-0.085, 0.045, 0]], 3), 0.008, { seg: 5 });
    if (m === 'china') { M(g, 'glaze', [0.15, 0.25, 0.55]); g.lathe([[0.0965, 0.08], [0.0965, 0.095]], { seg: 14 }); }
  }), x, y, z, yaw, 1, col);
}
export function plate(g, x, y, z, r = 0.12, m = 'china') { put(g, memo('plate' + m, (g) => { M(g, m); g.lathe([[0, 0.004], [0.08, 0.004], [0.12, 0.018], [0.118, 0.021], [0.078, 0.009], [0, 0.009]], { seg: 14 }); }), x, y, z, 0, r / 0.12); }
export function goblet(g, x, y, z, m = 'pewter') { put(g, memo('gob' + m, (g) => { M(g, m); g.lathe([[0.038, 0], [0.038, 0.006], [0.01, 0.025], [0.008, 0.06], [0.014, 0.07], [0.008, 0.08], [0.032, 0.11], [0.04, 0.17], [0.036, 0.17], [0.028, 0.12], [0, 0.11]], { seg: 10, crease: 60 }); }), x, y, z); }
export function bowl(g, x, y, z, r = 0.12, m = 'china', col = 1, fill) {
  put(g, memo('bowl' + m, (g) => { M(g, m); g.lathe([[0, 0], [0.05, 0], [0.055, 0.01], [0.1, 0.04], [0.12, 0.075], [0.114, 0.077], [0.095, 0.045], [0.05, 0.018], [0, 0.015]], { seg: 14, smooth: true }); }), x, y, z, 0, r / 0.12, typeof col === 'number' ? [col, col, col] : col);
  if (fill) { M(g, fill[0], fill[1] || 1); g.disc(x, y + r * 0.45, z, r * 0.86, 14); g.c(1); }
}
export function ewer(g, x, y, z, yaw = 0, s = 1, m = 'china', col = [1, 1, 1]) {
  put(g, memo('ewer' + m, (g) => {
    M(g, m); g.lathe([[0, 0], [0.055, 0], [0.06, 0.012], [0.085, 0.08], [0.088, 0.13], [0.06, 0.21], [0.05, 0.25], [0.065, 0.3], [0.06, 0.3], [0.045, 0.25], [0, 0.2]], { seg: 14, smooth: true, rmod: (t, v) => (v > 0.55 && v < 0.8 ? 1 + 0.35 * Math.pow(Math.max(0, Math.cos(t * TAU)), 8) : 1) });
    g.tube(smooth([[-0.055, 0.27, 0], [-0.12, 0.28, 0], [-0.13, 0.2, 0], [-0.085, 0.12, 0]], 3), 0.01, { seg: 5 });
    if (m === 'china') { M(g, 'glaze', [0.2, 0.3, 0.55]); g.lathe([[0.0895, 0.11], [0.0895, 0.125]], { seg: 14 }); }
  }), x, y, z, yaw, s, col);
}
export function tumbler(g, x, y, z, col = [0.7, 0.8, 0.8]) { M(g, 'vial', col); g.lathe([[0.028, 0], [0.036, 0.11], [0.033, 0.11], [0.03, 0.08], [0, 0.08]], { x, y, z, seg: 8 }); g.c(1); }
export function tray(g, x, y, z, w, d, yaw = 0, m = 'silver') { g.in(x, y, z, yaw, () => { M(g, m); g.bx(-w / 2, 0, -d / 2, w / 2, 0.01, d / 2, 'y'); for (const s of [-1, 1]) { g.bx(-w / 2, 0.01, s * d / 2 - 0.006, w / 2, 0.03, s * d / 2 + 0.006, 'y'); g.bx(s * w / 2 - 0.006, 0.01, -d / 2, s * w / 2 + 0.006, 0.03, d / 2, 'y'); } }); }
export function mortar(g, x, y, z) { put(g, memo('mortar', (g) => { M(g, 'marble'); g.lathe([[0, 0], [0.05, 0], [0.055, 0.015], [0.08, 0.09], [0.068, 0.092], [0.04, 0.03], [0, 0.025]], { seg: 12 }); g.rod([0, 0.03, 0], [0.09, 0.17, 0.03], 0.022, 0.014, 6); }), x, y, z, x * 3); }
export function bell(g, x, y, z) { put(g, memo('bell', (g) => { M(g, 'brass'); g.lathe([[0.05, 0], [0.048, 0.008], [0.032, 0.03], [0.026, 0.07], [0.01, 0.085], [0, 0.086]], { seg: 12, smooth: true }); M(g, 'ebony'); turned(g, 0, 0.08, 0, 0.09, 0.012, 2, 6); blob(g, 0, 0.175, 0, 0.014); }), x, y, z); }
export function bandage(g, x, y, z, yaw = 0) { g.in(x, y, z, yaw, () => { M(g, 'linen'); roll(g, 0, 0, 0, 0.035, 0.09); }); }
export function chocolate(g, x, y, z, yaw = 0) { g.in(x, y, z, yaw, () => { M(g, 'glaze', [0.5, 0.1, 0.08]); g.bx(-0.04, 0, -0.08, 0.04, 0.014, 0.02, 'y'); M(g, 'gilt'); g.bx(-0.041, 0, 0.0, 0.041, 0.015, 0.03, 'y'); M(g, 'choc'); for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) g.bx(-0.038 + i * 0.026, 0, 0.03 + j * 0.026, -0.015 + i * 0.026, 0.012, 0.053 + j * 0.026, 'y'); }); }
export function scales(g, x, y, z, yaw = 0) {
  put(g, memo('scales', (g) => {
    M(g, 'walnut'); g.bb(0, 0.02, 0, 0.3, 0.04, 0.14, 0.008, { skip: 'y' });
    M(g, 'brass'); turned(g, 0, 0.04, 0, 0.32, 0.012, 1, 6); g.rod([-0.16, 0.34, 0], [0.16, 0.35, 0], 0.006, 0.006, 4); blob(g, 0, 0.37, 0, 0.014);
    for (const s of [-1, 1]) { g.lathe([[0, 0], [0.04, 0.005], [0.065, 0.02], [0.06, 0.022], [0, 0.008]], { x: s * 0.15, y: 0.14, seg: 10 }); for (let i = 0; i < 3; i++) { const a = i * 2.09; g.rod([s * 0.15 + Math.cos(a) * 0.06, 0.16, Math.sin(a) * 0.06], [s * 0.15, 0.345, 0], 0.002, 0.002, 3, false); } }
    for (let i = 0; i < 3; i++) g.cyl(-0.06 + i * 0.04, 0.04, 0.045, 0.012 - i * 0.002, 0.01 - i * 0.002, 0.025, 6);
  }), x, y, z, yaw);
}
export function hourglass(g, x, y, z) { put(g, memo('hg', (g) => { M(g, 'walnut'); g.cyl(0, 0, 0, 0.06, 0.06, 0.015, 10); g.cyl(0, 0.2, 0, 0.06, 0.06, 0.015, 10, 3); for (let i = 0; i < 3; i++) g.cyl(Math.cos(i * 2.09) * 0.05, 0.015, Math.sin(i * 2.09) * 0.05, 0.005, 0.005, 0.185, 4, 0); M(g, 'vial', [0.8, 0.65, 0.4]); g.lathe([[0.02, 0.015], [0.04, 0.04], [0.035, 0.07], [0.005, 0.107], [0.035, 0.145], [0.04, 0.175], [0.02, 0.2]], { seg: 8, smooth: true }); }), x, y, z); }

// ------------------------------------------------------------------ plants
export function leafBlade(g, len, wid, lift = 0.6, droop = 0.5, n = 4) {
  g.surf(2, n, (u, v) => { const w = wid * Math.sin(Math.min(1, v * 0.95 + 0.05) * PI) * (1 - v * 0.3); return [(u - 0.5) * w, len * (lift * v - droop * v * v) + Math.abs(u - 0.5) * w * 0.3, len * v * (1 - lift * 0.4)]; }, { twoSided: true, facing: [0, 1, 0], ao: (u, v) => 0.6 + 0.4 * v });
}
/** One cupped bloom facing +Y. */
const bloomGeo = (k) => memo('bloom' + k, (g) => {
  M(g, 'petal');
  const rm = (n, a) => (t, v) => 1 - a * v * Math.abs(Math.sin(t * PI * n));
  if (k === 0) g.lathe([[0.01, -0.02], [0.034, -0.008], [0.04, 0.01], [0.024, 0.014], [0.018, 0.028], [0, 0.026]], { seg: 10, smooth: true, rmod: rm(5, 0.15) });
  else g.lathe([[0.008, -0.012], [0.045, 0.012], [0.01, 0.002]], { seg: 12, smooth: true, rmod: rm(6, 0.4) });
});
/** Bunch of flowers in a vase. */
export function flowers(g, x, y, z, R, o = {}) {
  const s = o.s || 1, cols = o.cols || [[0.9, 0.84, 0.74], [0.85, 0.62, 0.3], [0.7, 0.36, 0.36]];
  g.in(x, y, z, R() * 6, () => {
    M(g, o.vase || 'glaze', o.vc || [0.6, 0.68, 0.8]); g.lathe([[0.035, 0], [0.06, 0.06], [0.055, 0.11], [0.03, 0.16], [0.04, 0.19], [0.035, 0.19], [0, 0.15]], { seg: 10, smooth: true });
    const n = Math.round((o.n || 7) * 1.2), rad = 0.1 + n * 0.004, cy = 0.25;
    // foliage collar
    for (let i = 0; i < n; i++) {
      const a = i * 2.4 + 0.7;
      M(g, 'leaf', mulc([0.13, 0.25, 0.07], 0.7 + R() * 0.5));
      g.in(Math.sin(a) * 0.02, 0.17 + (i % 3) * 0.02, Math.cos(a) * 0.02, a, () => leafBlade(g, rad * (1.1 + R() * 0.5), 0.05, 0.5 + R() * 0.8, 0.6, 3));
    }
    M(g, 'leaf', [0.08, 0.15, 0.05]); blob(g, 0, cy + 0.01, 0, rad * 0.7, 0.8, 1, 1, 8);
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n, el = lerp(1.45, 0.15, Math.sqrt(t)), a = i * 2.4, rr = rad * (0.85 + R() * 0.3);
      const px = Math.sin(a) * Math.cos(el) * rr, py = cy + Math.sin(el) * rr * 0.9, pz = Math.cos(a) * Math.cos(el) * rr;
      if (i % 3 === 0) { M(g, 'leaf', [0.15, 0.28, 0.08]); g.rod([px * 0.2, 0.17, pz * 0.2], [px, py, pz], 0.004, 0.003, 3, false); }
      const k = R() < 0.6 ? 0 : 1, c = mulc(R.pick(cols), 0.8 + R() * 0.2), bs = 0.85 + R() * 0.35;
      g.in(px, py, pz, a, () => {
        put(g, bloomGeo(k), 0, 0, 0, [HP - el, 0, 0], bs, c);
        if (k) { M(g, 'petal', [0.7, 0.45, 0.08]); g.in(0, 0, 0, [HP - el, 0, 0], () => g.lathe([[0.011, 0], [0.008, 0.008], [0, 0.01]], { seg: 5 }), bs); }
      });
    }
  }, s);
  g.c(1);
}
/** Dried herb bundle hanging from (x,y,z). */
export function herbs(g, x, y, z, R, len = 0.4) {
  const k = R.int(0, 3);
  put(g, memo('herb' + k, (g, r) => {
    const col = [[0.26, 0.3, 0.14], [0.38, 0.31, 0.16], [0.28, 0.3, 0.22], [0.22, 0.27, 0.17]][k];
    g.m('rope'); g.rod([0, 0.05, 0], [0, -0.08, 0], 0.004, 0.004, 3, false); g.cyl(0, -0.1, 0, 0.02, 0.02, 0.03, 6, 0);
    for (let i = 0; i < 12; i++) {
      const a = i * 2.4, sp = 0.02 + r() * 0.07, L = 0.22 + r() * 0.14, ca = Math.sin(a), sa = Math.cos(a);
      const at = (t) => [ca * (0.012 + t * sp), -0.06 - t * L, sa * (0.012 + t * sp)];
      M(g, 'herb', mulc(col, 0.7 + r() * 0.5));
      g.rod(at(0), at(1), 0.003, 0.002, 3, false);
      if (k === 2) { M(g, 'petal', mulc([0.36, 0.3, 0.5], 0.8 + r() * 0.3)); const p = at(0.75); g.rod(p, at(1.05), 0.008, 0.006, 4, false); continue; }
      for (let j = 0; j < 4; j++) {
        const p = at(0.35 + j * 0.2), b = a + (j % 2 ? 0.9 : -0.9), l = 0.07 + r() * 0.04, w = 0.016;
        const dx = Math.sin(b), dz = Math.cos(b), tip = [p[0] + dx * l * 0.5, p[1] - l, p[2] + dz * l * 0.5], m = [p[0] + dx * l * 0.3, p[1] - l * 0.5, p[2] + dz * l * 0.3];
        g.card(p, [m[0] + dz * w, m[1], m[2] - dx * w], tip, [m[0] - dz * w, m[1], m[2] + dx * w]);
      }
      if (k === 1) { M(g, 'petal', [0.65, 0.5, 0.22]); const p = at(1); gem(g, p[0], p[1], p[2], 0.014, 1.2); }
    }
  }), x, y, z, R() * 6, len / 0.4);
}
/** Potted fern or palm. */
export function potted(g, x, y, z, s, R, o = {}) {
  const k = o.k ?? R.int(0, 2);
  put(g, memo('pot' + k + (o.pot || ''), (g, r) => {
    M(g, o.pot || 'terracotta', o.pc || 1);
    g.lathe([[0.13, 0], [0.15, 0.02], [0.2, 0.3], [0.225, 0.31], [0.225, 0.37], [0.2, 0.37], [0.195, 0.33]], { seg: 14 });
    g.m('earth').c(1); g.disc(0, 0.33, 0, 0.2, 10);
    const n = k === 1 ? 9 : 16;
    for (let i = 0; i < n; i++) {
      const a = i * 2.4, t = i / n;
      M(g, 'leaf', mulc([0.13, 0.27, 0.07], 0.7 + r() * 0.6));
      g.in(0, 0.33, 0, a, () => {
        if (k === 0) leafBlade(g, 0.55 + r() * 0.3, 0.16, 1.5 - t * 0.7, 0.9, 5);
        else if (k === 1) { const L = 0.7 + r() * 0.5; g.tube(curve(4, (v) => [0, v * L, v * v * 0.35]), 0.008, { seg: 3 }); g.in(0, L * 0.95, 0.33, () => { for (let j = -2; j <= 2; j++) g.in(0, 0, 0, j * 0.45, () => leafBlade(g, 0.4, 0.09, 0.3, 0.7, 3)); }); }
        else leafBlade(g, 0.4 + r() * 0.25, 0.24, 1.3 - t * 0.6, 0.8, 4);
      });
    }
  }), x, y, z, R() * 6, s);
}

// ------------------------------------------------------------------ lamps
/** Brass oil / table lamp with a silk shade. Returns the light height. */
export function tableLamp(g, x, y, z, o = {}) {
  const s = o.s || 1;
  g.in(x, y, z, 0, () => {
    M(g, o.base || 'brass', o.bc || 1);
    g.lathe([[0.08, 0], [0.08, 0.015], [0.03, 0.04], [0.02, 0.1], [0.06, 0.16], [0.065, 0.2], [0.03, 0.25], [0.015, 0.27], [0.015, 0.36]], { seg: 12, crease: 60 });
    M(g, 'silk', o.col || [1, 0.72, 0.42]);
    const P = [[0.17, 0.3], [0.15, 0.36], [0.11, 0.46], [0.09, 0.52]];
    g.lathe(P, { seg: 16, smooth: true }); g.lathe(P, { seg: 16, smooth: true, inward: true });
    M(g, 'fringe'); g.cyl(0, 0.285, 0, 0.172, 0.172, 0.02, 16, 0); g.torus(0, 0.52, 0, 0.09, 0.006, 16, 3);
  }, s);
  return y + 0.4 * s;
}
/** Green-shaded banker's lamp. */
export function deskLamp(g, x, y, z, yaw = 0) {
  g.in(x, y, z, yaw, () => {
    M(g, 'brass'); g.lathe([[0.08, 0], [0.08, 0.015], [0.05, 0.03], [0.012, 0.04], [0.012, 0.3]], { seg: 12 });
    pipe(g, [[0, 0.28, 0], [0, 0.36, 0.02], [0, 0.37, 0.08]], 0.01, 5);
    g.in(0, 0.33, 0.1, [0, 0, HP], () => { M(g, 'glaze', [0.04, 0.16, 0.09]); g.lathe([[0.07, -0.13], [0.075, -0.12], [0.075, 0.12], [0.07, 0.13]], { seg: 8, arc: PI, phase: -HP }); M(g, 'lamp', [1, 0.75, 0.45]); g.lathe([[0.065, -0.12], [0.065, 0.12]], { seg: 6, arc: PI, phase: -HP, inward: true }); });
  });
}
export function floorLamp(g, x, z, o = {}) {
  M(g, 'brass'); g.lathe([[0.16, 0], [0.16, 0.02], [0.08, 0.05], [0.03, 0.1], [0.018, 0.2], [0.015, 1.3]], { x, z, seg: 12 });
  blob(g, x, 0.7, z, 0.03, 1.5);
  M(g, 'silk', o.col || [1, 0.7, 0.4]);
  const P = [[0.26, 1.25], [0.22, 1.35], [0.15, 1.52], [0.13, 1.58]];
  g.lathe(P, { x, z, seg: 18, smooth: true }); g.lathe(P, { x, z, seg: 18, smooth: true, inward: true });
  M(g, 'fringe'); g.lathe([[0.262, 1.19], [0.262, 1.255]], { x, z, seg: 18 }); g.lathe([[0.26, 1.19], [0.26, 1.255]], { x, z, seg: 18, inward: true });
  return 1.4;
}
/** Hurricane / oil lantern standing on y. */
export function lantern(g, x, y, z, s = 1, m = 'brass') {
  put(g, memo('lantern' + m, (g) => {
    M(g, m); g.lathe([[0, 0], [0.07, 0], [0.075, 0.02], [0.06, 0.06], [0.05, 0.07]], { seg: 10 });
    g.lathe([[0.05, 0.24], [0.07, 0.25], [0.04, 0.29], [0.02, 0.31], [0, 0.32]], { seg: 10 });
    for (let i = 0; i < 4; i++) { const a = i * HP + 0.78; g.tube(curve(4, (t) => { const r = 0.055 + Math.sin(t * PI) * 0.03; return [Math.cos(a) * r, 0.06 + t * 0.19, Math.sin(a) * r]; }), 0.005, { seg: 3 }); }
    ringZ(g, 0, 0.35, 0, 0.035, 0.005, 10, 3);
    M(g, 'lamp', [1, 0.7, 0.38]); g.lathe([[0.04, 0.07], [0.065, 0.13], [0.06, 0.19], [0.035, 0.24]], { seg: 10, smooth: true });
  }), x, y, z, 0, s);
}
export function candlestick(g, x, y, z, h = 0.2, m = 'brass') {
  M(g, m); g.lathe([[0.055, 0], [0.055, 0.01], [0.015, 0.04], [0.012, h * 0.5], [0.022, h * 0.6], [0.012, h * 0.7], [0.012, h - 0.02], [0.035, h], [0, h]], { x, y, z, seg: 8 });
  M(g, 'wax'); g.cyl(x, y + h, z, 0.014, 0.013, 0.16, 6);
  return y + h + 0.16;
}

// ------------------------------------------------------------------ furniture bits
export function basket(g, x, y, z, r = 0.25, h = 0.32, fill) {
  g.m('wicker').c(1); g.lathe([[0, 0.01], [r * 0.75, 0], [r, h], [r * 0.94, h], [r * 0.72, 0.03], [0, 0.03]], { x, y, z, seg: 14 });
  g.torus(x, y + h, z, r * 0.98, 0.015, 14, 4);
  for (const s of [-1, 1]) g.tube(curve(6, (t) => [x + s * r, y + h + Math.sin(t * PI) * 0.07, z + (t - 0.5) * 0.14]), 0.01, { seg: 4 });
  if (fill) { M(g, fill, 1); for (let i = 0; i < 4; i++) blob(g, x + Math.cos(i * 1.7) * r * 0.4, y + h - 0.02 + (i % 2) * 0.04, z + Math.sin(i * 1.7) * r * 0.4, r * 0.5, 0.6, 1, 1, 8); }
}
export function sideTable(g, x, z, r = 0.3, h = 0.65, m = 'walnut') {
  M(g, m); g.lathe([[0, h - 0.03], [r - 0.01, h - 0.03], [r, h - 0.015], [r - 0.01, h], [0, h]], { x, z, seg: 20 });
  turned(g, x, 0.15, z, h - 0.18, 0.035, 0, 8);
  for (let i = 0; i < 3; i++) g.in(x, 0, z, i * 2.094, () => pipe(g, [[0, 0.22, 0], [0, 0.16, r * 0.4], [0, 0.05, r * 0.7], [0, 0.01, r * 0.85]], (t) => 0.025 - t * 0.01, 5, 3));
  return h;
}
/** Four-legged table with apron. */
export function tableG(g, x, z, w, d, h = 0.78, m = 'oak', o = {}) {
  M(g, m); const t = o.t || 0.045, ins = o.ins ?? 0.08;
  g.bb(x, h - t / 2, z, w, t, d, 0.012);
  g.bx(x - w / 2 + ins, h - t - 0.1, z - d / 2 + ins, x + w / 2 - ins, h - t, z + d / 2 - ins, 'Y');
  const lx = w / 2 - ins - 0.03, lz = d / 2 - ins - 0.03;
  for (const i of [-1, 1]) for (const j of [-1, 1]) { if (o.square) g.bar([x + i * lx, 0, z + j * lz], [x + i * lx, h - t, z + j * lz], 0.05, 0.05, 0.008); else turned(g, x + i * lx, 0, z + j * lz, h - t, o.lr || 0.032, o.kind ?? 2); }
  if (o.shelf) g.bb(x, 0.2, z, lx * 2, 0.025, lz * 2, 0.006);
  if (o.drawers) for (let i = 0; i < o.drawers; i++) { const dw = (lx * 2 - 0.1) / o.drawers; drawer(g, x - lx + 0.05 + dw * (i + 0.5), h - t - 0.05, dw - 0.03, 0.08, z + d / 2 - ins); }
  return h;
}
/** Cloth over a round table. */
export function roundCloth(g, x, y, z, r, drop, m = 'linen', tint = 1) {
  M(g, m, tint);
  g.surf(32, 6, (u, v) => { const a = u * TAU, L = r + drop, s = v * L; let rr, yy; if (s <= r) { rr = s; yy = 0.008; } else { const f = s - r; rr = r + 0.015 + f * 0.12 + Math.sin(a * 9) * 0.03 * (f / drop); yy = 0.008 - f; } return [x + Math.cos(a) * Math.max(rr, 0.001), y + yy, z + Math.sin(a) * rr]; }, { wrap: true, flip: false, su: r * 6, sv: r + drop });
  g.c(1);
}
export function stoolG(g, x, z, h = 0.46, m = 'oak', seat) {
  M(g, m); g.bcyl(x, h - 0.04, z, 0.17, 0.04, 0.012, 14, true);
  for (let i = 0; i < 3; i++) { const a = i * 2.094; g.rod([x + Math.cos(a) * 0.17, 0, z + Math.sin(a) * 0.17], [x + Math.cos(a) * 0.1, h - 0.03, z + Math.sin(a) * 0.1], 0.018, 0.022, 6, false); }
  g.torus(x, h * 0.4, z, 0.142, 0.01, 12, 3);
  if (seat) { M(g, 'velvet', seat); g.lathe([[0.16, h], [0.165, h + 0.03], [0.12, h + 0.055], [0, h + 0.06]], { x, z, seg: 14, smooth: true }); g.c(1); }
}
/** Mantel clock. */
export function mantelClock(g, x, y, z, s = 1) {
  put(g, memo('mclock', (g) => {
    M(g, 'mahog'); g.bb(0, 0.02, 0, 0.36, 0.04, 0.14, 0.008);
    g.prism([[-0.15, 0.04], [0.15, 0.04], [0.13, 0.16], ...curve(8, (t) => [Math.cos(t * PI) * 0.11, 0.2 + Math.sin(t * PI) * 0.11]), [-0.13, 0.16]], -0.05, 0.05, { bevel: 0.01 });
    M(g, 'brass'); ringZ(g, 0, 0.2, 0.055, 0.085, 0.01, 16, 4); finial(g, 0, 0.305, 0, 0.015, 6);
    artDisc(g, 'dial', 0, 0.2, 0.056, 0.08);
    M(g, 'ink'); g.bar([0, 0.2, 0.06], [0.03, 0.25, 0.06], 0.006, 0.003, 0); g.bar([0, 0.2, 0.06], [-0.04, 0.19, 0.06], 0.008, 0.003, 0);
  }), x, y, z, 0, s);
}
/** Longcase clock, back at z=0. Returns nothing; pendulum may be a mover. */
export function longcase(g, m = 'walnut', o = {}) {
  M(g, m);
  g.bmm(-0.27, 0, 0, 0.27, 0.12, 0.32, 0.015, { skip: 'y' }); g.bmm(-0.24, 0.12, 0, 0.24, 0.62, 0.29, 0.01); panel(g, 0, 0.37, 0.36, 0.38, 0.29);
  mouldBox(g, -0.24, 0, 0.24, 0.29, 0.6, 'ovolo', 0.03, 0.06, false); g.bx(-0.24, 0.6, 0, 0.24, 0.66, 0.29, 'zy');
  // trunk with an open glazed door
  g.bx(-0.19, 0.66, 0, -0.15, 1.6, 0.24, 'zyY'); g.bx(0.15, 0.66, 0, 0.19, 1.6, 0.24, 'zyY');
  g.bx(-0.15, 0.66, 0.21, 0.15, 0.85, 0.24); g.bx(-0.15, 1.45, 0.21, 0.15, 1.6, 0.24);
  for (const s of [-1, 1]) { g.bx(s * 0.15 - (s > 0 ? 0.05 : 0), 0.85, 0.21, s * 0.15 + (s < 0 ? 0.05 : 0), 1.45, 0.24); turned(g, s * 0.19, 0.66, 0.23, 0.94, 0.018, 1, 6); }
  g.c(0.4); g.vrect(-0.15, 0.66, 0.15, 1.6, 0.04); g.c(1);
  if (!o.noPend) { M(g, 'brass'); g.rod([0, 1.5, 0.14], [0, 1.0, 0.14], 0.005, 0.005, 4, false); latheZ(g, 0, 0.98, 0.13, [[0.07, 0], [0.06, 0.015], [0, 0.02]], { seg: 14 }); }
  M(g, m);
  mouldBox(g, -0.19, 0, 0.19, 0.24, 1.56, 'cavetto', 0.05, 0.08, false);
  g.bmm(-0.25, 1.64, 0, 0.25, 2.12, 0.28, 0.01);
  for (const s of [-1, 1]) { turned(g, s * 0.22, 1.66, 0.3, 0.44, 0.016, 1, 6); }
  g.prism(curve(10, (t) => [Math.cos(t * PI) * 0.25, 2.12 + Math.sin(t * PI) * 0.16]), 0, 0.28);
  g.archMould(curve(10, (t) => [-Math.cos(t * PI) * 0.25, 2.12 + Math.sin(t * PI) * 0.16]), 'archivoltS', 0.05, 0.06, 0.27);
  M(g, 'brass'); for (const s of [-1, 0, 1]) finial(g, s * 0.25, s ? 2.14 : 2.31, 0.28, 0.022, 6);
  g.vrect(-0.18, 1.68, 0.18, 2.06, 0.283);
  artDisc(g, 'dial', 0, 1.87, 0.287, 0.165);
  artFillHalf(g);
  M(g, 'ink'); g.bar([0, 1.87, 0.292], [0.02, 1.99, 0.292], 0.01, 0.004, 0); g.bar([0, 1.87, 0.293], [0.08, 1.84, 0.293], 0.012, 0.004, 0);
}
function artFillHalf(g) { artFill(g, 'moon', curve(10, (t) => [Math.cos(t * PI) * 0.14, 2.08 + Math.sin(t * PI) * 0.13]), [-0.14, 1.95, 0.14, 2.23], 0.284, 'art'); }

/** Fire irons and log basket. */
export function fireIrons(g, x, z) {
  put(g, memo('irons', (g) => {
    M(g, 'iron'); g.lathe([[0.12, 0], [0.12, 0.015], [0.02, 0.04], [0.012, 0.7]], { seg: 8 }); g.torus(0, 0.66, 0, 0.07, 0.008, 10, 3);
    for (let i = 0; i < 3; i++) { const a = i * 2.09, px = Math.cos(a) * 0.07, pz = Math.sin(a) * 0.07; M(g, 'iron'); g.rod([px, 0.1, pz], [px, 0.68, pz], 0.007, 0.007, 4, false); if (i === 0) g.bx(px - 0.05, 0.06, pz - 0.005, px + 0.05, 0.18, pz + 0.005); M(g, 'brass'); blob(g, px, 0.7, pz, 0.018, 1.4); }
    blob(g, 0, 0.73, 0, 0.025);
  }), x, 0, z, x);
}
export function logBasket(g, x, z, yaw = 0) {
  put(g, memo('logs', (g, r) => {
    M(g, 'iron'); g.in(0, 0.25, 0, [0, 0, 0], () => { for (const s of [-0.25, 0.25]) g.tube(curve(8, (t) => [s, -Math.sin(t * PI) * 0.24, Math.cos(t * PI) * 0.24]), 0.012, { seg: 4 }); for (const q of [-0.24, 0.24]) g.rod([-0.3, 0, q], [0.3, 0, q], 0.012, 0.012, 4); });
    for (const [yy, zz] of [[0.1, 0], [0.14, -0.12], [0.14, 0.12], [0.24, -0.06], [0.24, 0.07], [0.33, 0]]) { g.m('bark').c(0.8 + r() * 0.2); const o = (r() - 0.5) * 0.06; g.rod([-0.24 + o, yy, zz], [0.24 + o, yy + 0.01, zz], 0.06, 0.055, 7, false); g.m('wood_raw').c(0.8); for (const s of [-1, 1]) g.in(s * 0.24 + o, yy + (s > 0 ? 0.01 : 0), zz, [0, 0, -s * HP], () => g.disc(0, 0, 0, 0.056, 7)); }
  }), x, 0, z, yaw);
}
export function coalScuttle(g, x, z) { put(g, memo('scuttle', (g) => { M(g, 'copper'); g.lathe([[0.12, 0], [0.13, 0.03], [0.11, 0.06], [0.17, 0.25], [0.16, 0.36], [0.15, 0.36], [0.15, 0.28]], { seg: 12, smooth: true }); g.tube(curve(8, (t) => [Math.cos(t * PI) * 0.16, 0.34 + Math.sin(t * PI) * 0.16, 0]), 0.008, { seg: 4 }); g.m('black'); for (let i = 0; i < 7; i++) blob(g, Math.cos(i * 2.4) * 0.08 * (i ? 1 : 0), 0.31, Math.sin(i * 2.4) * 0.08 * (i ? 1 : 0), 0.05); }), x, 0, z); }

/** Coat or robe hanging from a peg at (x,y,z), falling against the wall behind (-z). */
export function hangingRobe(g, x, y, z, col, len = 1.2, m = 'wool') {
  const ph = x * 5.3 + len * 3;
  M(g, m, col);
  const fold = (u, t) => Math.sin(u * 34 + ph) * 0.65 + Math.sin(u * 57 + ph * 2 + t * 2) * 0.35;
  const body = (u, t, grow = 0) => {
    const a = (u - 0.5) * TAU * 0.92, drop = t * len;
    const sh = smoothstep01(drop / 0.22);
    const w = 0.035 + 0.15 * sh + 0.07 * t * t + grow, d = 0.02 + 0.065 * sh + 0.03 * t + grow * 0.6;
    const f = fold(u, t) * (0.004 + 0.03 * t);
    const hem = t * t * (0.03 * Math.sin(u * 11 + ph));
    return [x + Math.sin(a) * (w + f), y - drop + hem, z + 0.06 + d * 0.55 + Math.cos(a) * (d + f)];
  };
  g.surf(22, 8, (u, v) => body(u, Math.pow(1 - v, 1.3)), { facing: [0, 0, 1], twoSided: true, su: 1, sv: len, ao: (u, v) => 0.62 + 0.38 * (0.5 + 0.5 * fold(u, 1 - v)) });
  // hood or collar slumped over the shoulders
  g.surf(12, 3, (u, v) => { const t = (1 - v) * (0.16 + 0.14 * Math.cos((u - 0.5) * PI)) / len; return body(0.15 + u * 0.7, t, 0.012 + 0.012 * (1 - v)); }, { facing: [0, 0, 1], twoSided: true, su: 0.6, sv: 0.3, ao: (u, v) => 0.7 + 0.3 * v });
  // sleeves hanging close
  for (const s of [-1, 1]) {
    const L = Math.min(0.62, len * 0.55), sw = Math.sin(ph + s) * 0.03;
    g.surf(7, 4, (u, v) => {
      const t = 1 - v, a = u * TAU, r = (0.035 + 0.03 * t) * (1 + 0.12 * Math.sin(a * 3 + ph));
      return [x + s * (0.13 + 0.07 * smoothstep01(t * 3) + sw * t) + Math.cos(a) * r * 0.7, y - 0.14 - t * L, z + 0.11 + 0.03 * t + Math.sin(a) * r];
    }, { wrap: true, flip: true, su: 0.3, sv: L, ao: () => 0.85 });
  }
  g.c(1);
}
const smoothstep01 = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
export function wizardHat(g, x, y, z, col, s = 1, tilt = 0.2) {
  g.in(x, y, z, 0, () => { M(g, 'wool', col); g.lathe([[0.1, 0.02], [0.22, 0], [0.225, 0.01], [0.11, 0.04]], { seg: 16, smooth: true }); g.lathe([[0.1, 0.02], [0.22, 0]], { seg: 16, inward: true }); g.tube(curve(8, (t) => [tilt * t * t * t, 0.02 + t * 0.4 - t * t * t * 0.08, 0]), (t) => 0.11 * (1 - t) + 0.004, { seg: 10 }); M(g, 'leather', [0.3, 0.2, 0.1]); g.cyl(0, 0.04, 0, 0.108, 0.1, 0.03, 12, 0); }, s);
  g.c(1);
}

// ------------------------------------------------------------------ kit props (interactive)
export function registerProps(K) {
  const D = (n, size, f, o = {}) => K.def('civic_' + n, f, { size, ...o });
  D('remedy', [0.1, 0.28, 0.1], (g) => { g.tintable(true); g.stamp(vesselGeo(0, 0, 0)); g.tintable(false); g.stamp(capGeo(0, 2)); }, { color: [0.7, 0.4, 0.1], dist: 24 });
  D('flask', [0.13, 0.21, 0.13], (g) => { g.tintable(true); g.stamp(vesselGeo(1, 1, 0)); g.tintable(false); g.stamp(capGeo(1, -1)); }, { color: [0.3, 0.6, 0.3], dist: 24 });
  D('crock', [0.16, 0.23, 0.16], (g) => { g.tintable(true); g.stamp(crockGeo(1)); g.tintable(false); g.stamp(crockBand(1)); }, { color: [0.8, 0.8, 0.75], dist: 24 });
  D('ewer', [0.2, 0.3, 0.2], (g) => ewer(g, 0, 0, 0), { color: [0.85, 0.85, 0.8], dist: 28 });
  D('stool', [0.36, 0.46, 0.36], (g) => stoolG(g, 0, 0, 0.46, 'oak2'), { kind: 'seat', seat: { kind: 'stool', h: 0.46 } });
  D('bedpan', [0.3, 0.1, 0.4], (g) => { M(g, 'pewter'); g.in(0, 0, 0, 0, () => g.lathe([[0, 0], [0.12, 0], [0.15, 0.05], [0.14, 0.08], [0.09, 0.08], [0.08, 0.03], [0, 0.03]], { seg: 14, smooth: true }), [1, 1, 1.25]); g.rod([0, 0.05, 0.17], [0, 0.09, 0.32], 0.02, 0.018, 6); }, { kind: 'prop' });
}
