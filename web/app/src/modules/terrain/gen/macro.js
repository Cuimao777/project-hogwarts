// Macro landform: authored massifs, glacial troughs and corries ringing the loch basin.
import { n2, n2d, fbm, ridged, efbm, sstep, mix, sat, clamp, smin, smax, rng } from './noise.js';

// Glacial troughs: [x, z, floorY, halfFloorWidth]. `wall` = wall gradient.
export const GLENS = [
  // Linn glen: follows the Linn Burn, then swings north into the distance
  { wall: 0.85, pts: [[300, -650, 60, 120], [320, -900, 130, 90], [310, -1100, 230, 70], [370, -1300, 350, 70], [430, -1520, 370, 90], [520, -2100, 360, 150], [450, -2900, 350, 200], [700, -3900, 360, 240], [1300, -5200, 400, 280], [1500, -7000, 450, 320], [2600, -10000, 520, 380], [3500, -17000, 600, 450]] },
  // Forest burn glen
  { wall: 0.85, pts: [[-800, -350, 60, 90], [-900, -600, 180, 60], [-1040, -820, 350, 60], [-1150, -1030, 390, 80], [-1300, -1350, 470, 80], [-1250, -1900, 480, 130], [-1500, -2700, 470, 180], [-2100, -3700, 480, 220], [-2600, -5200, 500, 260], [-4200, -8000, 560, 320], [-7000, -17000, 650, 400]] },
  // Great Glen WSW from the loch
  { wall: 0.8, pts: [[-1600, 500, 8, 200], [-2300, 420, 40, 180], [-3100, 650, 80, 200], [-4200, 1300, 130, 240], [-5800, 1800, 190, 280], [-8000, 3000, 260, 320], [-12000, 4300, 330, 380], [-17000, 6500, 400, 420]] },
  // Western forest glen
  { wall: 0.75, pts: [[-900, -200, 55, 130], [-1300, -280, 90, 130], [-1900, -550, 160, 140], [-2700, -800, 240, 170], [-3700, -1500, 320, 200], [-5200, -2000, 400, 250], [-8000, -3200, 480, 300], [-17000, -5500, 600, 400]] },
  // Glen beyond the gates (NE)
  { wall: 0.8, pts: [[850, -750, 110, 90], [1300, -1100, 220, 100], [1900, -1350, 300, 140], [2800, -1900, 350, 180], [4000, -2500, 400, 220], [6000, -3900, 460, 280], [10000, -5500, 540, 340], [17000, -9000, 620, 400]] },
  // Railway glens
  { wall: 0.7, pts: [[1000, 1500, 25, 150], [850, 1900, 45, 150], [650, 2450, 98, 160], [560, 2900, 128, 170], [500, 3400, 158, 190], [250, 4600, 230, 230], [-300, 6500, 320, 280], [-600, 10000, 420, 340], [-2000, 17000, 520, 400]] },
  { wall: 0.7, pts: [[1750, 1230, 40, 150], [2050, 1110, 66, 150], [2400, 900, 88, 160], [2900, 720, 118, 170], [3500, 640, 148, 190], [4800, 450, 230, 230], [7000, -200, 330, 280], [11000, -600, 430, 340], [17000, -2000, 520, 400]] },
  // White Mare and Silver Thread hanging glens
  { wall: 0.8, pts: [[-520, 1600, 105, 70], [-570, 1850, 210, 60], [-630, 2060, 370, 70], [-760, 2500, 400, 110], [-1100, 3300, 420, 170], [-1900, 4500, 450, 220], [-3500, 7000, 520, 280], [-8000, 17000, 620, 400]] },
  { wall: 0.8, pts: [[-1550, 1130, 95, 60], [-1800, 1250, 140, 60], [-2050, 1380, 240, 70], [-2300, 1500, 300, 100], [-2900, 2100, 360, 160], [-4000, 3000, 420, 220], [-6500, 4800, 500, 280], [-17000, 11000, 620, 400]] },
  // A few transverse glens separating distant ranges
  { wall: 0.7, soft: 1, pts: [[-8000, -5200, 560, 150], [-5000, -6000, 520, 200], [-2600, -5300, 500, 200], [-600, -6200, 560, 160], [1500, -6800, 460, 220]] },
  { wall: 0.7, soft: 1, pts: [[-400, 7000, 360, 200], [3000, 6600, 480, 180], [6000, 7600, 560, 160]] },
  { wall: 0.7, soft: 1, pts: [[-9000, -10500, 620, 200], [-4000, -10000, 600, 240], [1000, -11000, 640, 200], [5000, -10200, 620, 200]] },
];

// Massifs: crest polylines [x, height, z].
const M = (kind, w, seed, pts) => ({ kind, w, seed, pts });
export const MASSIFS = [
  // Central horn between the two burns, set back so it towers left of the keep
  M('ridge', 1000, 11, [[-250, 560, -1900], [-330, 860, -2350], [-180, 1130, -2800], [-250, 1080, -3300], [-500, 960, -3700], [-700, 760, -4100]]),
  M('ridge', 700, 12, [[-180, 1100, -2800], [-600, 1020, -2900], [-1000, 800, -3200]]),
  M('broad', 600, 13, [[-200, 1080, -2750], [150, 980, -2700], [300, 800, -3000]]),
  // Great western massif "Beinn Mhor"
  M('ridge', 1250, 21, [[-1900, 700, -1350], [-2250, 1000, -1700], [-2550, 1260, -2150], [-2900, 1180, -2650], [-3350, 1300, -3100], [-3900, 1050, -3500], [-4500, 900, -3700]]),
  M('horn', 800, 22, [[-2550, 1200, -2150], [-2150, 1040, -2500], [-2050, 860, -2900]]),
  M('ridge', 650, 24, [[-2300, 1000, -1750], [-2700, 960, -1500], [-3100, 820, -1550]]),
  M('broad', 900, 23, [[-2900, 1100, -2650], [-3500, 950, -2500], [-4100, 800, -2700]]),
  // North-eastern arête "Sgurr nan Creag"
  M('horn', 1100, 31, [[1050, 650, -1750], [1350, 980, -2150], [1650, 1240, -2600], [1750, 1100, -3100], [2150, 1280, -3550], [2700, 1100, -3950], [3300, 950, -4500]]),
  M('ridge', 800, 32, [[1650, 1180, -2600], [2200, 1060, -2650], [2700, 880, -2900]]),
  M('broad', 650, 33, [[1600, 1150, -2550], [1250, 1060, -2900], [1100, 900, -3400]]),
  // Eastern massif
  M('table', 1150, 41, [[2500, 600, 150], [2900, 900, -250], [3300, 1080, -650], [3700, 1080, -950], [4400, 1180, -1300], [5300, 1000, -1900]]),
  M('broad', 700, 42, [[1900, 450, -650], [2300, 600, -700], [2700, 750, -550]]),
  // Western table mountain
  M('table', 1100, 51, [[-2700, 600, -150], [-3300, 900, -250], [-4000, 1080, -450], [-4800, 1050, -800], [-5800, 1150, -1300]]),
  // South-east
  M('horn', 1200, 61, [[2200, 650, 2050], [2700, 1000, 1950], [3300, 1250, 2150], [4000, 1120, 2500], [4800, 1250, 2700], [5800, 1050, 3200]]),
  M('broad', 1000, 62, [[1500, 640, 2700], [1900, 900, 3200], [2400, 1020, 3900], [2700, 950, 4800]]),
  M('ridge', 700, 63, [[1900, 880, 3200], [1300, 820, 3500], [1000, 700, 3900]]),
  // South
  M('broad', 1000, 71, [[-150, 620, 2700], [-250, 900, 3200], [-450, 1100, 3800], [-800, 1080, 4600], [-1300, 1180, 5600]]),
  M('ridge', 700, 72, [[-300, 950, 3300], [-800, 980, 3150], [-1200, 800, 3300]]),
  // South-west
  M('table', 1100, 81, [[-1700, 650, 2300], [-2100, 950, 2800], [-2600, 1150, 3300], [-3300, 1100, 4000], [-4200, 1200, 4900]]),
  M('broad', 1000, 82, [[-3300, 700, 1500], [-4000, 950, 2000], [-5000, 1100, 2500]]),
  // Mid-distance shoulders
  M('broad', 520, 91, [[-150, 330, -1400], [-450, 430, -1550], [-750, 450, -1750]]),
  M('broad', 560, 92, [[750, 380, -1500], [1000, 480, -1500], [1300, 440, -1650]]),
  M('broad', 650, 93, [[-1750, 420, -950], [-2100, 540, -1050], [-2300, 520, -1300]]),
  M('broad', 650, 94, [[-2300, 380, -100], [-2600, 470, 50], [-2800, 440, 250]]),
  M('broad', 650, 95, [[250, 420, 2250], [-100, 520, 2400], [-500, 480, 2350]]),
  // Back ranges
  M('horn', 1500, 101, [[-1900, 1000, -4500], [-1100, 1400, -4700], [-400, 1520, -4600], [200, 1250, -5000]]),
  M('ridge', 1800, 102, [[-6000, 1200, -7200], [-4500, 1500, -7000], [-3200, 1650, -7600], [-1800, 1500, -7400], [-600, 1700, -8200], [500, 1400, -8600]]),
  M('horn', 1700, 103, [[2600, 1300, -7800], [3600, 1650, -8300], [4800, 1500, -8000], [6200, 1600, -8800]]),
  M('broad', 1500, 104, [[4200, 1100, -4200], [5200, 1350, -4800], [6500, 1300, -5600]]),
  M('ridge', 1800, 105, [[-9000, 1400, -13000], [-5000, 1700, -12500], [-1500, 1800, -13200], [2000, 1650, -12600], [6000, 1750, -13500]]),
  M('ridge', 1700, 106, [[-7000, 1300, 6000], [-5500, 1500, 6500], [-3000, 1450, 9800]]),
  M('horn', 1700, 107, [[1500, 1300, 9000], [3500, 1600, 9500], [6000, 1450, 9000]]),
  M('ridge', 1700, 108, [[8500, 1300, -3000], [9500, 1550, -2500], [9000, 1400, 2000]]),
  M('ridge', 1700, 109, [[-10000, 1400, -1500], [-9800, 1550, 1000]]),
];

let _t = 0;
function segD(x, z, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az; let t = ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1); t = t < 0 ? 0 : t > 1 ? 1 : t;
  _t = t; const ex = x - ax - dx * t, ez = z - az - dz * t; return Math.sqrt(ex * ex + ez * ez);
}
class Buckets {
  constructor(s) { this.s = s; this.m = new Map(); }
  add(o, x0, z0, x1, z1) { for (let i = Math.floor(x0 / this.s); i <= Math.floor(x1 / this.s); i++) for (let j = Math.floor(z0 / this.s); j <= Math.floor(z1 / this.s); j++) { const k = (i + 500) * 1000 + j + 500; let l = this.m.get(k); if (!l) this.m.set(k, (l = [])); l.push(o); } }
  get(x, z) { return this.m.get((Math.floor(x / this.s) + 500) * 1000 + Math.floor(z / this.s) + 500); }
}
const RB = new Buckets(1000), GB = new Buckets(2000);
export const CORRIES = [];
const KIND = { horn: 0, ridge: 1, broad: 2, table: 3 };
function addRidge(a, b, w0, w1, kind, asym = 0) {
  const w = Math.max(w0, w1) * (1 + Math.abs(asym));
  RB.add({ ax: a[0], ay: a[1], az: a[2], bx: b[0], by: b[1], bz: b[2], w0, w1, kind: KIND[kind], asym }, Math.min(a[0], b[0]) - w, Math.min(a[2], b[2]) - w, Math.max(a[0], b[0]) + w, Math.max(a[2], b[2]) + w);
}
for (const m of MASSIFS) {
  const r = rng(m.seed * 7919), P = m.pts, hmax = Math.max(...P.map((p) => p[1]));
  const W = m.w * 2.0, wf = (h) => W * (0.65 + 0.35 * (h / hmax));
  const asym = r.range(-0.3, 0.3);
  let nc = 0;
  for (let i = 0; i < P.length - 1; i++) {
    const a = P[i], b = P[i + 1];
    addRidge(a, b, wf(a[1]), wf(b[1]), m.kind, asym);
    const len = Math.hypot(b[0] - a[0], b[2] - a[2]), ux = (b[0] - a[0]) / len, uz = (b[2] - a[2]) / len;
    const nsp = Math.max(2, Math.round(len / 350));
    for (let rep = 0; rep < nsp; rep++) if (r() < 0.8) {
      // spurs: a gently falling shoulder that steepens toward its truncated end
      const s = rep % 2 ? -1 : 1, t = r.range(0.1, 0.9), p = [mix(a[0], b[0], t), mix(a[1], b[1], t) * 0.96, mix(a[2], b[2], t)];
      let ang = Math.atan2(ux * s, -uz * s) + r.range(-0.6, 0.6); const L = W * r.range(0.45, 0.8);
      const q = [p[0] + Math.cos(ang) * L * 0.5, p[1] * r.range(0.78, 0.9), p[2] + Math.sin(ang) * L * 0.5];
      ang += r.range(-0.5, 0.5);
      const e = [q[0] + Math.cos(ang) * L * 0.5, p[1] * r.range(0.45, 0.6), q[2] + Math.sin(ang) * L * 0.5];
      addRidge(p, q, W * 0.5, W * 0.42, m.kind); addRidge(q, e, W * 0.42, W * 0.32, m.kind);
    }
    // corries bite into the NE and loch-facing flanks of sizeable massifs
    const top = a[1] > b[1] ? a : b;
    if (hmax > 950 && m.kind !== 'table' && nc < 3 && (top[1] === hmax || (top[1] > hmax * 0.85 && r() < 0.45))) {
      let fx = -uz, fz = ux;
      const toC = -(fx * top[0] + fz * top[2]) / (Math.hypot(top[0], top[2]) || 1);
      const pref = nc === 0 ? fx * 0.6 - fz * 0.8 : toC;
      if (pref < 0) { fx = -fx; fz = -fz; }
      const rad = m.w * (nc ? 0.3 : 0.4), cx = mix(a[0], b[0], 0.5) * 0.5 + top[0] * 0.5, cz = mix(a[2], b[2], 0.5) * 0.5 + top[2] * 0.5;
      CORRIES.push({ x: cx + fx * rad * 1.2, z: cz + fz * rad * 1.2, r: rad, fx, fz, y: top[1] * 0.6 });
      nc++;
    }
  }
}
for (const g of GLENS) {
  const pts = []; let along = g.pts[0][0] * 0.37;
  for (let i = 0; i < g.pts.length - 1; i++) {
    const a = g.pts[i], b = g.pts[i + 1], len = Math.hypot(b[0] - a[0], b[1] - a[1]), s = Math.max(1, Math.ceil(len / 300));
    for (let k = 0; k < s; k++) {
      const t = k / s, q = a.map((v, c) => mix(v, b[c], t));
      const amp = g.soft ? 900 : sstep(3600, 7000, Math.hypot(q[0], q[1])) * 1100;
      const ox = fbm(q[0] / 4000 + 50, q[1] / 4000, 2) * amp * 1.5, oz = fbm(q[0] / 4000, q[1] / 4000 + 80, 2) * amp * 1.5;
      q[0] += ox; q[1] += oz; q[3] *= 1 + n2(q[0] / 1500, q[1] / 1500) * 0.5 * sat(amp / 500);
      pts.push(q);
    }
  }
  pts.push([...g.pts[g.pts.length - 1]]);
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1], R = Math.max(a[3], b[3]) + 2600, len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    GB.add({ a, b, wall: g.wall, s0: along, len }, Math.min(a[0], b[0]) - R, Math.min(a[1], b[1]) - R, Math.max(a[0], b[0]) + R, Math.max(a[1], b[1]) + R);
    along += len;
  }
}

/**
 * Ceiling carved by glacial troughs. The wall leaves a flat floor through a concave toe, climbs steeply,
 * then rolls over a shoulder. Spurs and side hollows alternate along each wall.
 */
export function glenCeil(x, z, kmul = 1, rough = 0, shape = 1) {
  const l = GB.get(x, z); if (!l) return 1e5;
  let c = 1e5;
  for (let i = 0; i < l.length; i++) {
    const g = l[i], d = segD(x, z, g.a[0], g.a[1], g.b[0], g.b[1]);
    const fy = g.a[2] + (g.b[2] - g.a[2]) * _t, w = g.a[3] + (g.b[3] - g.a[3]) * _t;
    let e = d - w;
    let v;
    if (e <= 0) { const q = d / w; v = fy + q * q * 12; }
    else {
      const toe = 300, k = g.wall * kmul;
      const old = e < toe ? (k * e * e) / (2 * toe) : k * (e - toe / 2);
      let rise = old;
      if (shape > 0) {
        const side = (g.b[0] - g.a[0]) * (z - g.a[1]) - (g.b[1] - g.a[1]) * (x - g.a[0]) > 0 ? 1 : -1;
        const s = g.s0 + _t * g.len;
        // spurs push into the trough; hollows between them recede
        const sp = n2(s / 520 + side * 31.7, 4.1) + 0.5 * n2(s / 190 + side * 7.3, 9.7);
        const sh = n2(s / 1300 + side * 13.1, 21.3);
        const ee = Math.max(0, e + sp * 260 * sstep(0, 350, e));
        const kk = k * (0.95 + 0.3 * sp), t2 = 280;
        const wall = ee < t2 ? (kk * ee * ee) / (2 * t2) : kk * (ee - t2 / 2);
        // shoulder: above this the slope eases onto the upland
        const S = 480 + sh * 240;
        const rolled = wall < S ? wall : S + (wall - S) * 0.5;
        rise = mix(old, rolled, shape);
      }
      v = fy + 12 + rise + rough * sstep(0, 400, e);
      if (e > 1300) v += (e - 1300) * 1.5;
    }
    c = c > 9e4 ? v : smin(c, v, 120);
  }
  return c;
}

const _d = [0, 0, 0];
/** Ridged multifractal with slope damping, roughly [0,1]. */
function alpine(x, y, oct, sharp = 1) {
  let s = 0, a = 0.5, n = 0, w = 1;
  for (let i = 0; i < oct; i++) {
    const v = n2(x, y);
    let r = 1 - Math.min(1, Math.abs(v) * 1.15);
    r = sharp === 1 ? r * r : mix(v * 0.5 + 0.5, r * r, sharp);
    s += a * r * w; n += a;
    w = sat(0.25 + r * 1.6); a *= 0.52;
    const t = (x * 0.8 - y * 0.6) * 2.03 + 13.1; y = (x * 0.6 + y * 0.8) * 2.03 + 7.9; x = t;
  }
  return s / n;
}

export function macroHeight(x, z, detail = 1) {
  const rad = Math.hypot(x + 100, z - 300);
  const wa = 300 + sstep(2000, 9000, rad) * 900;
  const wx = x + fbm(x / 2400 + 3.3, z / 2400, 3) * wa, wz = z + fbm(x / 2400 - 7.1, z / 2400 + 5, 3) * wa;
  const oct = detail > 0.5 ? 6 : 4;

  const u = wx * 0.82 - wz * 0.57, v = wx * 0.57 + wz * 0.82;
  // province: varies character and bulk across the vista
  const prov = sat(fbm(u / 11000 + 1.7, v / 8000, 3) * 1.3 + 0.5);
  const prov2 = sat(fbm(x / 7000 - 4, z / 7000 + 2, 2) * 1.4 + 0.5);
  const far = sstep(2000, 7500, rad);
  const al = alpine(u / 6000 + 11, v / 4200 + 3, oct, mix(0.45, 1, prov2));
  const alN = sat((al - 0.12) * 1.7);
  let gen = mix(120, 300, far) + mix(430, 380 + 750 * prov, far) * (0.3 + 0.9 * Math.pow(alN, 1.15));

  // authored uplift
  let m = 0; const kw = [0, 0, 0, 0];
  const list = RB.get(wx, wz);
  if (list) for (let i = 0; i < list.length; i++) {
    const s = list[i], d = segD(wx, wz, s.ax, s.az, s.bx, s.bz); let w = s.w0 + (s.w1 - s.w0) * _t;
    if (s.asym) { const cr = ((s.bx - s.ax) * (wz - s.az) - (s.bz - s.az) * (wx - s.ax)) / (Math.hypot(s.bx - s.ax, s.bz - s.az) * (d + 1)); w *= 1 + s.asym * cr; }
    if (d >= w) continue;
    const t = 1 - d / w;
    const sm = t * t * (3 - 2 * t);
    // Highland masses are full-shouldered: convex above, concave only at the foot
    const full = sstep(0.05, 0.95, t * 1.12);
    const p = s.kind === 0 ? mix(Math.pow(t, 1.25), sm, 0.45) : s.kind === 1 ? mix(t, full, 0.6) : s.kind === 2 ? mix(sm, full, 0.6) : mix(sstep(0, 0.8, t), t, 0.25);
    const h = (s.ay + (s.by - s.ay) * _t) * p;
    m = smax(m, h, 200);
    if (p > kw[s.kind]) kw[s.kind] = p;
  }
  const a2 = sat((alpine(wx / 2300 + 5, wz / 2300 - 2, oct) - 0.1) * 1.6);
  if (m > 0) {
    const tot = kw[0] + kw[1] + kw[2] + kw[3] + 1e-4;
    const rough = (kw[0] * 0.75 + kw[1] * 0.65 + kw[2] * 0.45 + kw[3] * 0.4) / tot;
    m *= 1.0 - rough * 0.45 + rough * a2 * 1.0;
    // secondary tops and cols along the crests
    const top = Math.max(kw[0], kw[1], kw[2], kw[3]);
    m += (n2(wx / 650 + 70, wz / 650) * 70 + (1 - Math.abs(n2(wx / 420 - 30, wz / 420 + 8)) * 2) * 35) * sstep(0.5, 1, top) * (1 - kw[3] / tot * 0.6);
  }
  gen *= mix(0.55, 1, sstep(1000, 2600, rad));
  let h = smax(gen, m * 0.86, 260);

  for (let i = 0; i < CORRIES.length; i++) {
    const c = CORRIES[i], dx = wx - c.x, dz = wz - c.z;
    if (dx > 2000 || dx < -2000 || dz > 2000 || dz < -2000) continue;
    const along = dx * c.fx + dz * c.fz, across = dx * c.fz - dz * c.fx;
    const q = Math.hypot(across, along > 0 ? along * 0.55 : along) / c.r + (a2 - 0.5) * 0.3;
    if (q > 2.5) continue;
    const e = Math.max(0, q - 0.4) * c.r;
    h = smin(h, c.y - Math.max(0, along) * 0.3 + q * q * 30 + (e * e) / (e + 150) * 1.15, 140);
  }
  if (kw[3] > 0) {
    const off = n2(x / 900, z / 900) * 40 + x * 0.03, st = 90, q = (h + off) / st, f = q - Math.floor(q);
    h = mix(h, (Math.floor(q) + sstep(0.3, 0.9, f)) * st - off, sat(kw[3] * 1.5) * 0.45);
  }

  const gw = sstep(1400, 3200, rad);
  const kmul = mix(0.8, 0.55 + 0.7 * sat(fbm(x / 1600 + 5, z / 1600, 2) * 1.2 + 0.5), 0.5 + 0.5 * gw);
  const gx = x + fbm(x / 1400 + 20, z / 1400, 2) * 380 * gw, gz = z + fbm(x / 1400, z / 1400 + 40, 2) * 380 * gw;
  const a3 = sat((alpine(x / 1200 + 40, z / 1200, 4) - 0.1) * 1.6);
  const ceil = glenCeil(gx, gz, kmul, (a2 * 0.6 + a3 * 0.6 - 0.5) * 360, sstep(900, 1800, rad));
  if (ceil < h + 300) {
    // beyond the inner ring let some of the original relief survive inside the cut
    const cut = smin(h, ceil, 160);
    h = cut + (h - cut) * 0.12 * gw * sstep(0, 400, h - cut);
  }
  h += fbm(x / 350, z / 350, 3) * 12;
  // knolls and rock steps on the uplands
  h += efbm(x / 800 + 9, z / 800, 4, 1.2) * 55 * sstep(150, 500, h);
  if (h > 850) h = 850 + (h - 850) * 0.75;
  return h;
}
