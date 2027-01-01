// Software-rasterized foliage atlas.
// Channels: r = shading, g = per-leaf random, b = kind (0 leaf, 0.5 twig, 0.75 flower eye, 1 flower/fruit), a = coverage.
import { rng, n2 } from '../gen/noise.js';

const NAMES = ['oak', 'birch', 'beech', 'rowan', 'pine', 'spruce', 'larch', 'dark', 'twig', 'twigFine', 'fern', 'bracken', 'grass', 'reed', 'flower', 'heather', 'ivy', 'blossom', 'bush', 'yew', 'hanging', 'bluebell', 'foxglove', 'rush',
  'oakB', 'birchB', 'beechB', 'rowanB', 'darkB', 'blossomB', 'bushB', 'larchB',
  'farBroad', 'farFine', 'farPine', 'farSpruce', 'farTwig',
  'umbel', 'thistle', 'cotton', 'meadow', 'gorse', 'litter', 'clover', 'bramble',
  'giant', 'giantB', 'giant2', 'giant2B', 'sorrel', 'weed', 'posy', 'posy2', 'sticks', 'nettle'];
export const LEAF = Object.fromEntries(NAMES.map((k, i) => [k, i]));
for (const k of NAMES) Object.defineProperty(LEAF, k.toUpperCase(), { value: LEAF[k], enumerable: false });
export const LEAF_VERSION = 10;
/** Deciduous spray -> matching bare twig layer. */
export const BARE = { oak: 'oakB', birch: 'birchB', beech: 'beechB', rowan: 'rowanB', dark: 'darkB', blossom: 'blossomB', bush: 'bushB', larch: 'larchB', farBroad: 'farTwig', farFine: 'farTwig', giant: 'giantB', giant2: 'giant2B' };
/** Close spray -> coarse cluster used by distant LODs. */
export const FAR = { oak: 'farBroad', beech: 'farBroad', dark: 'farBroad', bush: 'farBroad', blossom: 'farBroad', rowan: 'farFine', birch: 'farFine', pine: 'farPine', yew: 'farPine', larch: 'farFine', giant: 'farBroad', giant2: 'farBroad' };

class Tile {
  constructor(n) { this.n = n; this.d = new Float32Array(n * n * 4); this.k = n / 512; }
  put(x, y, r, g, b, a) {
    if (x < 0 || y < 0 || x >= this.n || y >= this.n || a <= 0) return;
    const o = (y * this.n + x) * 4, d = this.d;
    if (a >= 0.5 || d[o + 3] < 0.5) { const k = d[o + 3] > 0 ? Math.min(1, a * 1.5) : 1; d[o] += (r - d[o]) * k; if (k > 0.5) { d[o + 1] = g; d[o + 2] = b; } }
    d[o + 3] = Math.max(d[o + 3], Math.min(1, a));
  }
  /** Tapered segment. */
  line(x0, y0, x1, y1, w0, w1, sh, id, kind = 0.5) {
    const W = Math.max(w0, w1) + 1, minx = Math.floor(Math.min(x0, x1) - W), maxx = Math.ceil(Math.max(x0, x1) + W), miny = Math.floor(Math.min(y0, y1) - W), maxy = Math.ceil(Math.max(y0, y1) + W);
    const dx = x1 - x0, dy = y1 - y0, l2 = dx * dx + dy * dy || 1e-6;
    for (let y = Math.max(0, miny); y <= Math.min(this.n - 1, maxy); y++) for (let x = Math.max(0, minx); x <= Math.min(this.n - 1, maxx); x++) {
      let t = ((x - x0) * dx + (y - y0) * dy) / l2; t = t < 0 ? 0 : t > 1 ? 1 : t;
      const ex = x - x0 - dx * t, ey = y - y0 - dy * t, dist = Math.sqrt(ex * ex + ey * ey), w = Math.max(0.6, w0 + (w1 - w0) * t);
      const a = w + 0.5 - dist; if (a > 0) this.put(x, y, sh * (0.75 + 0.35 * (1 - dist / (w + 0.01))), id, kind, a);
    }
  }
  /** Leaf from base (x,y) along angle, length L, half width W. shape(t)->width factor */
  leaf(x, y, ang, L, W, sh, id, shape = ovate, kind = 0, bend = 0) {
    const c = Math.cos(ang), s = Math.sin(ang);
    const side = (id * 7.3) % 1 > 0.5 ? 1 : -1;
    const ex = x + c * L, ey = y + s * L;
    const x0 = Math.max(0, Math.floor(Math.min(x, ex) - W - Math.abs(bend) * L - 1)), x1 = Math.min(this.n - 1, Math.ceil(Math.max(x, ex) + W + Math.abs(bend) * L + 1));
    const y0 = Math.max(0, Math.floor(Math.min(y, ey) - W - Math.abs(bend) * L - 1)), y1 = Math.min(this.n - 1, Math.ceil(Math.max(y, ey) + W + Math.abs(bend) * L + 1));
    for (let py = y0; py <= y1; py++) for (let px = x0; px <= x1; px++) {
      const rx = px - x, ry = py - y, t = (rx * c + ry * s) / L; if (t <= 0 || t >= 1) continue;
      const v = (-rx * s + ry * c) - bend * L * t * t, w = W * shape(t);
      const a = w - Math.abs(v) + 0.5; if (a <= 0) continue;
      const e = v / (w + 0.01);
      let l = sh * (0.78 + 0.36 * t) * (1 + 0.24 * e * side);
      if (Math.abs(v) < 0.7 && W > 3) l *= 1.15; // midrib
      else if (W > 5) l *= 0.95 + 0.07 * Math.sin((t * 8 - Math.abs(e) * 1.5) * 6.28);
      l *= 1 - 0.15 * Math.max(0, Math.abs(e) - 0.7) * 3;
      this.put(px, py, l, id, kind, a);
    }
  }
  /** Soft contact shadow cast onto whatever lies beneath. */
  shade(x, y, r, k) {
    const d = this.d, n = this.n;
    for (let py = Math.max(0, Math.floor(y - r)); py <= Math.min(n - 1, y + r); py++) for (let px = Math.max(0, Math.floor(x - r)); px <= Math.min(n - 1, x + r); px++) {
      const q = ((px - x) ** 2 + (py - y) ** 2) / (r * r); if (q < 1) d[(py * n + px) * 4] *= 1 - k * (1 - q);
    }
  }
  disc(x, y, r, sh, id, kind = 1) {
    for (let py = Math.floor(y - r - 1); py <= y + r + 1; py++) for (let px = Math.floor(x - r - 1); px <= x + r + 1; px++) {
      const d = Math.hypot(px - x, py - y), a = r - d + 0.5; if (a > 0) this.put(px, py, sh * (1.1 - 0.4 * (d / r) - 0.15 * ((py - y) / r)), id, kind, a);
    }
  }
  inside(x, y, m = 3) { return x > m && y > m && x < this.n - m && y < this.n - m; }
  bytes() {
    const n = this.n, d = this.d, out = new Uint8Array(n * n * 4);
    // average shading for the background so bilinear filtering has no dark fringe
    let sr = 0, cnt = 0; for (let i = 0; i < n * n; i++) if (d[i * 4 + 3] > 0.5) { sr += d[i * 4]; cnt++; }
    const avg = cnt ? Math.min(255, (sr / cnt) * 255) : 128;
    for (let i = 0; i < n * n; i++) {
      const o = i * 4, a = d[o + 3], x = i % n, y = (i / n) | 0;
      if (a <= 0 || x === 0 || y === 0 || x === n - 1 || y === n - 1) { out[o] = avg; out[o + 1] = 128; out[o + 2] = 0; out[o + 3] = 0; continue; }
      out[o] = Math.max(0, Math.min(255, d[o] * 255)); out[o + 1] = Math.max(0, Math.min(255, d[o + 1] * 255)); out[o + 2] = d[o + 2] * 255; out[o + 3] = a * 255;
    }
    return out;
  }
}
const ovate = (t) => Math.sin(Math.PI * Math.pow(t, 0.8)) ** 0.8;
const lance = (t) => Math.sin(Math.PI * t) ** 1.1;
const birchS = (t) => (t < 0.3 ? Math.sin((t / 0.3) * 1.5708) : (1 - (t - 0.3) / 0.7) ** 0.9) * (0.93 + 0.07 * Math.sin(t * 60));
const oakS = (t) => Math.sin(Math.PI * Math.pow(t, 1.25)) ** 0.7 * (0.66 + 0.34 * Math.abs(Math.sin(t * Math.PI * 4.5)));
const heart = (t) => Math.sin(Math.PI * Math.pow(t, 0.65)) ** 0.75;

// Tiles are drawn with the stem base at bottom centre (n/2, n) growing toward -y.

/** Grow a branching twig skeleton inside an elliptical envelope. */
function skeleton(n, R, o) {
  const segs = [], tips = [], sites = [];
  const cx = n / 2, cy = n * (o.cy ?? 0.5), rx = n * (o.rx ?? 0.45), ry = n * (o.ry ?? 0.44);
  const ph = R() * 50;
  const env = (x, y) => { const dx = (x - cx) / rx, dy = (y - cy) / ry, l = Math.hypot(dx, dy) || 1e-3; return l / (0.9 + (o.ragged ?? 0.28) * n2(dx / l * 1.6 + ph, dy / l * 1.6)); };
  const maxD = o.depth ?? 3;
  const grow = (x, y, a, L, w, d, gid) => {
    const steps = Math.max(3, Math.round(L / (n * 0.035)));
    let px = x, py = y, side = R() < 0.5 ? 1 : -1, since = R() * 2;
    const every = Math.max(1, (o.spacing ?? 0.07) * n / (L / steps));
    for (let i = 0; i < steps; i++) {
      const t = i / steps;
      a += R.range(-1, 1) * (o.wiggle ?? 0.12);
      if (o.droop && d > 0) { // bend toward +y (down the tile) or outward
        const target = Math.cos(a) > 0 ? Math.PI / 2 : Math.PI / 2;
        let da = target - a; da = Math.atan2(Math.sin(da), Math.cos(da));
        a += da * o.droop * (0.5 + d * 0.5) * t;
      }
      if (o.up) { let da = -Math.PI / 2 - a; da = Math.atan2(Math.sin(da), Math.cos(da)); a += da * o.up; }
      const nx = px + (Math.cos(a) * L) / steps, ny = py + (Math.sin(a) * L) / steps;
      if ((env(nx, ny) > 1 && (d > 0 || ny < cy)) || nx < n * 0.04 || nx > n * 0.96 || ny < n * 0.04 || (d > 0 && ny > n * 0.93)) break;
      const w0 = w * (1 - t * 0.6), w1 = w * (1 - ((i + 1) / steps) * 0.6);
      segs.push([px, py, nx, ny, w0, w1, d]);
      since++;
      if (d < maxD && since >= every && (d > 0 || t > (o.start ?? 0.08))) {
        since = R() * every * 0.4; side = -side;
        const ang = (o.angle ?? 0.75) * R.range(0.75, 1.25);
        const cl = (d === 0 ? n * (o.reach ?? 0.42) * (1 - t * 0.55) : L * (o.ratio ?? 0.55) * (1 - t * 0.4)) * R.range(0.75, 1.2);
        grow(nx, ny, a + side * ang, cl, Math.max(0.8, w1 * 0.7), d + 1, d === 0 ? R() : gid);
        if (o.opposite) grow(nx, ny, a - side * ang, cl * 0.9, Math.max(0.8, w1 * 0.7), d + 1, gid);
      }
      if (d >= (o.leafFrom ?? 1) || t > 0.5) sites.push([nx, ny, a, t, d, gid, side]);
      px = nx; py = ny;
    }
    tips.push([px, py, a, d, gid]);
  };
  const w0 = n * (o.w ?? 0.009);
  grow(n / 2, n - 2, -Math.PI / 2 + R.range(-0.12, 0.12), n * 0.95, w0, 0, R());
  // low side shoots fill the lower corners
  for (const s of [-1, 1]) if (R() < (o.low ?? 0.85)) grow(n / 2, n * 0.93, -Math.PI / 2 + s * R.range(0.8, 1.15), n * R.range(0.3, 0.42), w0 * 0.7, 1, R());
  return { segs, tips, sites };
}

function drawTwigs(T, sk, thick = 1, maxD = 9) {
  for (const s of sk.segs) if (s[6] <= maxD) T.line(s[0], s[1], s[2], s[3], s[4] * thick, s[5] * thick, 0.32 + s[6] * 0.05, 0.5, 0.5);
}

/** Leafy spray on a skeleton. Leaves gather in distinct tufts along the shoots, with air between them. */
function spray(T, R, sk, o) {
  const n = T.n, items = [];
  const ph = R() * 40;
  const tuftZ = (gid) => (gid * 7.31 + ph) % 1;
  const add = (x, y, a, gid, z, cx = x, cy = y, cr = 0) => items.push([x, y, a, gid, o.tuft ? tuftZ(gid) * 0.6 + z * 0.4 : z, cx, cy, cr]);
  if (o.clumps) {
    // tufts sit at shoot tips and at intervals along the outer shoots
    const centres = [];
    for (const [x, y, a, d, gid] of sk.tips) if (d > 0 || y < n * 0.5) centres.push([x, y, a, gid, 1]);
    for (const [x, y, a, t, d, gid] of sk.sites) if (d > 0 && t > (o.from ?? 0.3) && R() < (o.mid ?? 0.12)) centres.push([x, y, a, gid, 0.8]);
    const kept = [];
    for (const c of centres) {
      const cr = n * o.clumps * c[4] * R.range(0.75, 1.25);
      if (kept.some((k) => Math.hypot(k[0] - c[0], k[1] - c[1]) < cr * (o.gap ?? 1.1))) continue;
      if (R() < (o.skip ?? 0.1)) continue;
      kept.push(c);
      const gid = Math.min(0.999, c[3] * 0.6 + R() * 0.4), zc = R();
      const m = Math.round((o.count ?? 14) * R.range(0.7, 1.3));
      for (let k = 0; k < m; k++) {
        const a = R() * 6.283, rr = cr * Math.sqrt(R()) * (0.8 + 0.5 * n2(Math.cos(a) + zc * 30, Math.sin(a)));
        const x = c[0] + Math.cos(a) * rr, y = c[1] + Math.sin(a) * rr * (o.flat ?? 0.9);
        items.push([x, y, a + R.range(-0.7, 0.7), gid, zc * 0.7 + (k / m) * 0.3, c[0], c[1], cr]);
      }
    }
  } else {
    for (const [x, y, a, t, d, gid] of sk.sites) {
      if (t < (o.from ?? 0.15)) continue;
      let cnt = (o.per ?? 1.5) * (d === 0 ? 0.5 : 1);
      if (o.tuft) { const g = n2(x / (n * 0.11) + ph, y / (n * 0.11)); cnt *= Math.max(0, Math.min(1.8, 1.05 + g * o.tuft * 2.2)); }
      const m = Math.floor(cnt) + (R() < cnt % 1 ? 1 : 0);
      for (let k = 0; k < m; k++) add(x, y, a + (k % 2 ? 1 : -1) * R.range(0.35, 1.25) * (R() < 0.5 ? 1 : -1), gid, R());
    }
    for (const [x, y, a, , gid] of sk.tips) for (let k = 0; k < (o.rosette ?? 4); k++) add(x, y, a + R.range(-1.6, 1.6), gid, 0.3 + R() * 0.7);
  }
  items.sort((p, q) => p[4] - q[4]);
  drawTwigs(T, sk, o.twig ?? 0.75);
  const out = [];
  const seen = new Set();
  items.forEach(([x, y, a, gid, z, cx, cy, cr]) => {
    if (cr && !seen.has(gid)) { T.shade(cx + cr * 0.15, cy + cr * 0.35, cr * 1.4, 0.25); seen.add(gid); }
    const L = n * o.L * R.range(0.7, 1.25);
    let ang = a + R.range(-0.3, 0.3);
    if (o.hang) ang = Math.PI / 2 + R.range(-0.9, 0.9);
    const off = R() * L * (o.scatter ?? (cr ? 0.2 : 0.5)), oa = R() * 6.283;
    const sx = x + Math.cos(oa) * off - (cr ? Math.cos(ang) * L * 0.4 : 0), sy = y + Math.sin(oa) * off - (cr ? Math.sin(ang) * L * 0.4 : 0);
    const ex = sx + Math.cos(ang) * L, ey = sy + Math.sin(ang) * L;
    if (!T.inside(ex, ey, 5) || !T.inside(sx, sy, 5)) return;
    const id = Math.min(0.999, gid * 0.55 + R() * 0.45);
    let sh = o.tuft ? 0.22 + z * 0.62 + R() * 0.14 + (0.5 - y / n) * 0.15 : 0.3 + z * 0.5 + R() * 0.15 + (0.5 - y / n) * 0.15;
    if (cr) sh = 0.34 + z * 0.42 + ((cy - y) / cr) * 0.16 + ((cx - x) / cr) * 0.05 + R() * 0.16 + (0.5 - y / n) * 0.12;
    if (o.draw) o.draw(T, R, sx, sy, ang, L, sh, id);
    else {
      if (L > 9) T.shade(sx + Math.cos(ang) * L * 0.5 + L * 0.08, sy + Math.sin(ang) * L * 0.5 + L * 0.16, L * 0.45, 0.12);
      T.leaf(sx, sy, ang, L, L * o.W * R.range(0.5, 1.1), sh, id, o.shape || ovate, 0, R.range(-0.12, 0.12));
    }
    out.push([sx, sy, id]);
  });
  return out;
}

const pinnate = (pairs, lw) => (T, R, x, y, a, L, sh, id) => {
  const c = Math.cos(a), s = Math.sin(a);
  T.line(x, y, x + c * L, y + s * L, 1, 0.6, sh * 0.7, id, 0);
  for (let i = 1; i <= pairs; i++) { const t = i / (pairs + 1); for (const sd of [-1, 1]) T.leaf(x + c * L * t, y + s * L * t, a + sd * 1.0, L * 0.32 * (1 - t * 0.4), L * lw, sh * R.range(0.85, 1.1), Math.min(1, id + R() * 0.1), lance); }
  T.leaf(x + c * L * 0.9, y + s * L * 0.9, a, L * 0.25, L * lw, sh, id, lance);
};

function needles(T, R, x, y, a, L, count, spread, sh, id, w = 0.9) {
  for (let i = 0; i < count; i++) {
    const b = a + R.range(-spread, spread), l = L * R.range(0.6, 1.1);
    T.line(x, y, x + Math.cos(b) * l, y + Math.sin(b) * l, w, w * 0.6, sh * R.range(0.7, 1.25), Math.min(1, Math.max(0, id + R.range(-0.15, 0.15))), 0);
  }
}

/** Scots pine: bottle-brush tufts at the ends of a forking shoot. */
function pineSpray(T, R) {
  const n = T.n, k = T.k;
  const sk = skeleton(n, R, { depth: 3, spacing: 0.08, angle: 0.75, reach: 0.45, ratio: 0.6, wiggle: 0.12, up: 0.03, w: 0.011, rx: 0.42, ry: 0.4, cy: 0.5 });
  drawTwigs(T, sk);
  const tufts = sk.sites.filter((s) => s[4] > 0 && s[3] > 0.2).map((s) => [...s, R()]).sort((a, b) => a[7] - b[7]);
  for (const [x, y, a, t, , gid, , z] of tufts) needles(T, R, x, y, a, n * 0.065 * (0.7 + t * 0.5), 12, 1.35, 0.3 + z * 0.45 + t * 0.15, gid, 1.4 * k);
  for (const [x, y, a, , gid] of sk.tips) needles(T, R, x, y, a, n * 0.07, 30, 1.7, 0.75, gid, 1.2 * k);
}

function coniferSpray(T, R, kind, bare) {
  const n = T.n, k = T.k;
  const ops = [];
  const shoot = (x, y, a, L, depth, w, gid) => {
    const segs = Math.max(2, Math.ceil(L / (n * 0.025))); let px = x, py = y;
    const id = depth <= 1 ? R() : gid;
    for (let i = 0; i < segs; i++) {
      const t = i / segs; a += R.range(-0.05, 0.05);
      if (depth > 0) a += (Math.cos(a) > 0 ? -1 : 1) * (kind === 'larch' ? -0.02 : 0.025);
      const nx = px + (Math.cos(a) * L) / segs, ny = py + (Math.sin(a) * L) / segs;
      if (nx < 10 || ny < 10 || nx > n - 10 || ny > n - 1) break;
      ops.push([px, py, nx, ny, a, w * (1 - t * 0.6), t, depth, id]);
      const every = depth === 0 ? 2 : 2;
      if (depth < 2 && i >= (depth ? 1 : 2) && i % every === 0) for (const s of [-1, 1]) if (R() < (kind === 'larch' ? 0.75 : 0.92)) {
        const cl = depth === 0 ? n * 0.46 * Math.sin(Math.PI * (0.3 + t * 0.7)) * R.range(0.75, 1.05) : L * 0.32 * (1 - t * 0.6) * R.range(0.7, 1.2);
        if (cl > n * 0.03) shoot(nx, ny, a + s * R.range(0.75, 1.05), cl, depth + 1, w * 0.6, id);
      }
      px = nx; py = ny;
    }
  };
  shoot(n / 2, n - 2, -Math.PI / 2, n * 0.94, 0, n * 0.01, 0.5);
  for (const [px, py, nx, ny, , w] of ops) T.line(px, py, nx, ny, w * (bare ? 1.3 : 1), w * (bare ? 1.3 : 1), 0.32, 0.5);
  if (bare) return;
  for (const [px, py, nx, ny, a, , t, depth, id] of ops) {
    const sh = 0.38 + 0.3 * t + depth * 0.1;
    if (kind === 'spruce') { for (let q = 0; q < 3; q++) for (const s of [-1, 1]) { const u = q / 3; needles(T, R, px + (nx - px) * u, py + (ny - py) * u, a + s * 0.85, n * 0.03, 1, 0.3, sh, id, 1.4 * k); } }
    else if (kind === 'larch') { if (R() < 0.8) needles(T, R, nx, ny, a + (R() < 0.5 ? 1 : -1), n * 0.04, 8, 1.5, sh + 0.1, id, 1.25 * k); }
    else for (let q = 0; q < 3; q++) for (const s of [-1, 1]) T.leaf(px + ((nx - px) * q) / 3, py + ((ny - py) * q) / 3, a + s * 1.0, n * 0.032, n * 0.0065, sh, id, lance);
  }
}

function yewSpray(T, R) {
  const n = T.n;
  const sk = skeleton(n, R, { depth: 3, spacing: 0.05, angle: 0.8, reach: 0.45, ratio: 0.5, wiggle: 0.08, w: 0.009 });
  drawTwigs(T, sk);
  const s2 = sk.sites.map((s) => [...s, R()]).sort((a, b) => a[7] - b[7]);
  for (const [x, y, a, t, d, gid, , z] of s2) {
    if (d === 0 && t < 0.3) continue;
    for (let q = 0; q < 4; q++) for (const s of [-1, 1]) T.leaf(x - Math.cos(a) * q * n * 0.009, y - Math.sin(a) * q * n * 0.009, a + s * 1.0 + R.range(-0.2, 0.2), n * 0.035, n * 0.007, 0.3 + z * 0.5, gid, lance);
  }
}

/** Coarse cluster for distant cards: several sub-masses of tiny leaves with sky gaps. */
function farCluster(T, R, kind) {
  const n = T.n, k = T.k, lobes = [];
  const nl = kind === 'twig' ? 16 : 32;
  for (let i = 0; i < nl; i++) {
    const a = i * 2.4 + R() * 0.6, d = n * (kind === 'twig' ? 0.33 : 0.37) * Math.sqrt((i + 0.3) / nl);
    lobes.push([n / 2 + Math.cos(a) * d, n * 0.5 + Math.sin(a) * d * 0.95, n * (kind === 'twig' ? R.range(0.12, 0.17) : R.range(0.065, 0.12)) * (kind === 'fine' ? 0.92 : 1), R(), R()]);
  }
  const bx = n / 2, by = n * 0.8;
  const tw = (x, y, a, L, w, d) => {
    for (let i = 0; i < 4; i++) {
      a += R.range(-0.3, 0.3); const nx = x + (Math.cos(a) * L) / 4, ny = y + (Math.sin(a) * L) / 4;
      if (!T.inside(nx, ny, 4) && ny < n * 0.9) return;
      T.line(x, y, nx, ny, w, w * 0.9, 0.4, 0.5); w *= 0.9;
      if (d < 3 && i > 0 && R() < 0.8) tw(nx, ny, a + (R() < 0.5 ? -1 : 1) * 0.7, L * 0.6, w * 0.65, d + 1);
      x = nx; y = ny;
    }
  };
  if (kind === 'twig') {
    for (const [lx, ly, lr] of lobes) { const a = Math.atan2(ly - by, lx - bx); T.line(bx, by, lx, ly, n * 0.009, n * 0.005, 0.35, 0.5); for (let q = 0; q < 3; q++) tw(lx, ly, a + R.range(-1.5, 1.5), lr * 0.8, n * 0.005, 1); }
    return;
  }
  lobes.sort((p, q) => p[4] - q[4]);
  lobes.forEach(([lx, ly, lr, gid], li) => {
    T.shade(lx + lr * 0.1, ly + lr * 0.3, lr * 1.3, 0.2);
    const cnt = kind === 'pine' ? 110 : kind === 'fine' ? 320 : 200;
    for (let i = 0; i < cnt; i++) {
      const a = R() * 6.283, wob = 0.75 + 0.6 * n2(Math.cos(a) * 1.5 + li * 7, Math.sin(a) * 1.5);
      const d = Math.sqrt(R()) * lr * wob;
      const x = lx + Math.cos(a) * d, y = ly + Math.sin(a) * d * (kind === 'pine' ? 0.7 : 0.9);
      if (!T.inside(x, y, 14)) continue;
      if (n2(x / (n * 0.08), y / (n * 0.08) + 3) < -0.27) continue;
      const z = i / cnt;
      const sh = 0.2 + z * 0.28 + (li / nl) * 0.3 + (-(y - ly) / lr) * 0.22 + R() * 0.12;
      const id = Math.min(0.999, gid * 0.6 + R() * 0.4);
      if (kind === 'pine') needles(T, R, x, y, -Math.PI / 2 + R.range(-1, 1), n * 0.03, 8, 1.3, sh, id, 1.5 * k);
      else { const L = n * (kind === 'fine' ? 0.022 : 0.03) * R.range(0.7, 1.3); T.leaf(x, y, R() * 6.283, L, L * 0.38, sh, id, ovate); }
    }
  });
}

function twigs(T, R, fine) {
  const sk = skeleton(T.n, R, { depth: fine ? 4 : 3, spacing: fine ? 0.05 : 0.08, angle: 0.65, reach: 0.45, ratio: 0.6, wiggle: fine ? 0.1 : 0.22, w: fine ? 0.009 : 0.014 });
  drawTwigs(T, sk, 1.2);
}

function frond(T, R, broad) {
  const n = T.n, pairs = broad ? 12 : 22;
  let x = n / 2, y = n - 2, a = -Math.PI / 2; const L = n * 0.95;
  for (let i = 0; i <= pairs; i++) {
    const t = i / pairs, nx = x + (Math.cos(a) * L) / pairs, ny = y + (Math.sin(a) * L) / pairs;
    T.line(x, y, nx, ny, n * 0.008 * (1 - t * 0.8), n * 0.007 * (1 - t * 0.8), 0.5, 0.5, 0);
    if (t > (broad ? 0.1 : 0.12)) for (const s of [-1, 1]) {
      const pl = n * (broad ? 0.46 : 0.22) * Math.sin(Math.PI * Math.min(1, (t - 0.05) * (broad ? 0.9 : 1) + (broad ? 0.35 : 0.1))) * (broad ? 1 - t * 0.6 : 1);
      const pa = a + s * (broad ? 1.15 : 1.2) + R.range(-0.05, 0.05), id = R();
      if (broad) {
        const m = 10; for (let k = 0; k < m; k++) { const u = k / m, qx = nx + Math.cos(pa) * pl * u, qy = ny + Math.sin(pa) * pl * u; for (const s2 of [-1, 1]) T.leaf(qx, qy, pa + s2 * 1.1, n * 0.055 * (1 - u * 0.7), n * 0.013, 0.5 + R() * 0.3, (id * 0.7 + R() * 0.3), lance); }
        T.line(nx, ny, nx + Math.cos(pa) * pl, ny + Math.sin(pa) * pl, 1.2, 0.6, 0.45, id, 0);
      } else T.leaf(nx, ny, pa, pl, n * 0.022, 0.5 + R() * 0.3, id, (u) => (1 - u) ** 0.6 * (0.72 + 0.28 * Math.abs(Math.sin(u * 30))), 0, s * -0.1);
    }
    x = nx; y = ny;
  }
}

function blades(T, R, count, { h = 0.9, w = 0.012, spread = 0.35, lean = 0.5, heads = 0, headKind = 1, flat = false } = {}) {
  const n = T.n;
  for (let i = 0; i < count; i++) {
    let x = flat ? n * (0.06 + 0.88 * R()) : n / 2 + R.gauss() * n * spread * 0.5, y = n - 1; const L = n * h * R.range(0.45, 1), id = R(), sh = 0.35 + 0.5 * (i / count);
    let a = -Math.PI / 2 + ((x - n / 2) / n) * (flat ? 0.3 : 1.2) + R.range(-0.2, 0.2); const bend = R.range(-1, 1) * lean * 0.12 + ((x - n / 2) / n) * (flat ? 0.02 : 0.1);
    const segs = 8, W = n * w * R.range(0.7, 1.3);
    for (let k = 0; k < segs; k++) {
      const nx = x + (Math.cos(a) * L) / segs, ny = y + (Math.sin(a) * L) / segs;
      if (nx < 3 || nx > n - 3 || ny < 3) break;
      T.line(x, y, nx, ny, W * (1 - (k / segs) * 0.85), W * (1 - ((k + 1) / segs) * 0.85), sh * (0.6 + 0.5 * (k / segs)), id, 0);
      x = nx; y = ny; a += bend;
    }
    if (heads && R() < heads) for (let k = 0; k < 7; k++) T.leaf(x - Math.cos(a) * k * n * 0.012, y - Math.sin(a) * k * n * 0.012, a + 0.5 + R.range(-0.6, 0.9), n * 0.06, n * 0.012, 0.6 + R() * 0.3, id, lance, headKind);
  }
}

function stem(T, R, x0, x1, y1, w, id) {
  const n = T.n, pts = []; let px = x0, py = n - 1; const bend = R.range(-0.04, 0.04) * n;
  for (let i = 1; i <= 6; i++) { const t = i / 6, x = x0 + (x1 - x0) * t + Math.sin(t * 3.14) * bend, y = n - 1 + (y1 - n + 1) * t; T.line(px, py, x, y, w * (1.1 - t * 0.4), w * (1.05 - t * 0.4), 0.4 + t * 0.3, id, 0); pts.push([x, y]); px = x; py = y; }
  return pts;
}

// Deciduous sprays: skeleton options + foliage options.
const SPRAYS = {
  oak: [{ depth: 3, spacing: 0.07, angle: 0.85, reach: 0.46, ratio: 0.62, wiggle: 0.25, w: 0.01, ragged: 0.5 }, { L: 0.052, W: 0.32, shape: oakS, clumps: 0.075, count: 30, mid: 0.3, gap: 0.9, skip: 0.05 }],
  birch: [{ depth: 3, spacing: 0.055, angle: 0.6, reach: 0.5, ratio: 0.7, wiggle: 0.08, droop: 0.07, w: 0.007, cy: 0.45, ragged: 0.45 }, { L: 0.04, W: 0.36, shape: birchS, per: 2.0, rosette: 4, hang: true, scatter: 0.7, tuft: 1.1 }],
  beech: [{ depth: 3, spacing: 0.06, angle: 0.8, reach: 0.48, ratio: 0.58, wiggle: 0.12, w: 0.009, ry: 0.4, ragged: 0.45 }, { L: 0.05, W: 0.33, shape: ovate, clumps: 0.08, count: 30, mid: 0.35, gap: 0.85, flat: 0.8, skip: 0.05 }],
  rowan: [{ depth: 2, spacing: 0.08, angle: 0.7, reach: 0.4, ratio: 0.6, wiggle: 0.1, w: 0.01, rx: 0.38, ry: 0.38 }, { L: 0.11, draw: pinnate(5, 0.065), per: 0.75, rosette: 5, from: 0.3 }],
  dark: [{ depth: 3, spacing: 0.065, angle: 0.9, reach: 0.48, ratio: 0.62, wiggle: 0.3, w: 0.012, ragged: 0.55 }, { L: 0.05, W: 0.3, shape: lance, clumps: 0.078, count: 36, mid: 0.3, gap: 0.9, skip: 0.05 }],
  blossom: [{ depth: 3, spacing: 0.07, angle: 0.75, reach: 0.46, ratio: 0.6, wiggle: 0.12, w: 0.01, ragged: 0.45 }, { L: 0.046, W: 0.3, shape: ovate, clumps: 0.06, count: 12, mid: 0.15 }],
  bush: [{ depth: 3, spacing: 0.06, angle: 0.8, reach: 0.48, ratio: 0.6, wiggle: 0.12, w: 0.01, ragged: 0.5 }, { L: 0.052, W: 0.4, shape: heart, clumps: 0.07, count: 16, mid: 0.25, gap: 1.0 }],
  // many small leaves for the largest trees
  giant: [{ depth: 4, spacing: 0.05, angle: 0.85, reach: 0.48, ratio: 0.62, wiggle: 0.22, w: 0.008, ragged: 0.5 }, { L: 0.024, W: 0.32, shape: ovate, clumps: 0.062, count: 110, mid: 0.2, gap: 1.0, twig: 0.7, skip: 0.05 }],
  giant2: [{ depth: 4, spacing: 0.05, angle: 0.8, reach: 0.48, ratio: 0.6, wiggle: 0.12, w: 0.008, ry: 0.4, ragged: 0.45 }, { L: 0.027, W: 0.33, shape: ovate, clumps: 0.068, count: 100, mid: 0.2, gap: 0.95, flat: 0.8, twig: 0.7, skip: 0.05 }],
};

const DRAW = {
  pine: (T, R) => pineSpray(T, R),
  spruce: (T, R) => coniferSpray(T, R, 'spruce'),
  larch: (T, R) => coniferSpray(T, R, 'larch'),
  larchB: (T) => coniferSpray(T, rng(1000 + LEAF.larch * 17), 'larch', true),
  yew: (T, R) => yewSpray(T, R),
  twig: (T, R) => twigs(T, R, false),
  twigFine: (T, R) => twigs(T, R, true),
  farBroad: (T, R) => farCluster(T, R, 'broad'),
  farFine: (T, R) => farCluster(T, R, 'fine'),
  farPine: (T, R) => farCluster(T, R, 'pine'),
  farSpruce: (T, R) => coniferSpray(T, R, 'spruce'),
  farTwig: (T, R) => farCluster(T, R, 'twig'),
  ivy: (T, R) => spray(T, R, skeleton(T.n, R, { depth: 3, spacing: 0.06, angle: 1.0, reach: 0.5, ratio: 0.7, wiggle: 0.3, w: 0.006 }), { L: 0.07, W: 0.5, shape: (t) => Math.sin(Math.PI * Math.pow(t, 0.6)) * (0.8 + 0.2 * Math.cos(t * 15)), per: 0.9 }),
  fern: (T, R) => frond(T, R, false),
  bracken: (T, R) => frond(T, R, true),
  grass: (T, R) => blades(T, R, 90, { h: 0.95, w: 0.008, spread: 0.45, lean: 1.0 }),
  meadow: (T, R) => blades(T, R, 110, { h: 0.95, w: 0.009, flat: true, lean: 0.6, heads: 0.12, headKind: 1 }),
  rush: (T, R) => blades(T, R, 70, { h: 0.97, w: 0.008, spread: 0.25, lean: 0.25 }),
  reed: (T, R) => {
    const n = T.n, k = T.k;
    for (let i = 0; i < 26; i++) {
      const x0 = n * (0.12 + 0.76 * R()), x1 = Math.min(n - 30, Math.max(30, x0 + R.range(-0.07, 0.07) * n)), y1 = n * R.range(0.06, 0.4), id = R();
      const pts = stem(T, R, x0, x1, y1, 1.7 * k, id);
      for (let q = 0; q < 5; q++) if (R() < 0.75) { const s = R() < 0.5 ? -1 : 1; T.leaf(pts[q][0], pts[q][1] + R.range(-20, 20) * k, -Math.PI / 2 + s * R.range(0.25, 0.6), n * R.range(0.12, 0.22), n * 0.0075, 0.4 + R() * 0.4, id, lance, 0, s * 0.3); }
      const [hx, hy] = pts[5];
      if (R() < 0.8) for (let q = 0; q < 30; q++) { const t = R(), bx = hx + t * 3 * k, by = hy + t * n * 0.09; T.line(bx, by, bx + R.range(-3, 11) * k * (1 - t * 0.5), by + R.range(-8, 10) * k, 1.1 * k, 0.6, 0.45 + R() * 0.45, id, 1); }
    }
  },
  heather: (T, R) => {
    const n = T.n, k = T.k;
    for (let i = 0; i < 170; i++) {
      const u = R() * 2 - 1;
      let x = n / 2 + u * n * 0.2, y = n - 2, a = -Math.PI / 2 + u * 1.0 + R.range(-0.3, 0.3);
      const L = n * R.range(0.45, 0.8) * (1 - Math.abs(u) * 0.35), id = R(), z = i / 150;
      for (let s = 0; s < 12; s++) {
        const nx = x + (Math.cos(a) * L) / 12, ny = y + (Math.sin(a) * L) / 12; if (!T.inside(nx, ny, 8) && ny < n - 10) break;
        T.line(x, y, nx, ny, 1.8 * k, 1.4 * k, 0.3, id, 0);
        for (let m = 0; m < 5; m++) { const fl = s > 7 && R() < 0.6; T.disc(nx + R.range(-7, 7) * k, ny + R.range(-7, 7) * k, (fl ? 3.0 : 3.0) * k, 0.25 + s * 0.035 + z * 0.25 + R() * 0.12, Math.min(1, id * 0.7 + R() * 0.3), fl ? 1 : 0); }
        x = nx; y = ny; a += R.range(-0.25, 0.25) + (-Math.PI / 2 - a) * 0.06;
      }
    }
  },
  flower: (T, R) => {
    const n = T.n, k = T.k; blades(T, R, 26, { h: 0.5, w: 0.011, spread: 0.5 });
    for (let i = 0; i < 11; i++) {
      const x0 = n / 2 + R.gauss() * n * 0.1, x1 = n / 2 + (i / 10 - 0.5) * n * 0.8 + R.range(-10, 10), y1 = n * R.range(0.1, 0.5), id = R();
      const pts = stem(T, R, x0, x1, y1, 1.8 * k, id);
      T.leaf(pts[2][0], pts[2][1], -Math.PI / 2 + R.range(-1, 1), n * 0.1, n * 0.018, 0.6, id, lance);
      const r = n * R.range(0.028, 0.042); for (let q = 0; q < 7; q++) T.leaf(x1, y1, (q / 7) * 6.283 + id, r, r * 0.4, 0.8 + R() * 0.2, id, ovate, 1);
      T.disc(x1, y1, r * 0.3, 0.6, id, 0.75);
    }
  },
  umbel: (T, R) => {
    const n = T.n, k = T.k; blades(T, R, 20, { h: 0.45, w: 0.011, spread: 0.5 });
    for (let i = 0; i < 5; i++) {
      const x1 = n * (0.18 + i * 0.16) + R.range(-10, 10), y1 = n * R.range(0.1, 0.4), id = R();
      const pts = stem(T, R, n / 2 + R.gauss() * 30, x1, y1, 2.4 * k, id);
      pinnate(4, 0.08)(T, R, pts[1][0], pts[1][1], -Math.PI / 2 + R.range(-1.2, 1.2), n * 0.18, 0.55, id);
      for (let q = 0; q < 9; q++) { const a = -Math.PI / 2 + (q - 4) * 0.28, ex = x1 + Math.cos(a) * n * 0.07, ey = y1 + Math.sin(a) * n * 0.04; T.line(x1, y1, ex, ey, 1, 0.8, 0.6, id, 0); for (let m = 0; m < 7; m++) T.disc(ex + R.range(-8, 8) * k, ey + R.range(-4, 4) * k, 3.2 * k, 0.75 + R() * 0.25, id, 1); }
    }
  },
  thistle: (T, R) => {
    const n = T.n, k = T.k;
    for (let i = 0; i < 5; i++) {
      const x1 = n * (0.2 + i * 0.15), y1 = n * R.range(0.1, 0.45), id = R();
      const pts = stem(T, R, n / 2 + R.gauss() * 25, x1, y1, 3 * k, id);
      for (let q = 0; q < 5; q++) T.leaf(pts[q][0], pts[q][1], -Math.PI / 2 + (q % 2 ? 1 : -1) * 1.0, n * 0.13, n * 0.025, 0.5 + R() * 0.3, id, (t) => Math.sin(Math.PI * t) * (0.5 + 0.5 * Math.abs(Math.sin(t * 14))));
      T.disc(x1, y1, n * 0.022, 0.5, id, 0);
      for (let q = 0; q < 24; q++) { const a = -Math.PI / 2 + R.range(-1.1, 1.1); T.line(x1, y1 - 4 * k, x1 + Math.cos(a) * n * 0.05, y1 - 4 * k + Math.sin(a) * n * 0.05, 2.2 * k, 1.2 * k, 0.7 + R() * 0.3, id, 1); }
    }
  },
  cotton: (T, R) => {
    const n = T.n, k = T.k; blades(T, R, 40, { h: 0.6, w: 0.007, spread: 0.4, lean: 0.5 });
    for (let i = 0; i < 12; i++) { const x1 = n * R.range(0.12, 0.88), y1 = n * R.range(0.08, 0.4), id = R(); stem(T, R, n / 2 + R.gauss() * 40, x1, y1, 1.5 * k, id); for (let q = 0; q < 8; q++) T.disc(x1 + R.range(-6, 6) * k, y1 + R.range(-8, 6) * k, 6 * k, 0.8 + R() * 0.2, id, 1); }
  },
  clover: (T, R) => {
    const n = T.n, k = T.k;
    for (let i = 0; i < 70; i++) { const x = n * R.range(0.08, 0.92), y = n * R.range(0.45, 0.95), id = R(); T.line(x, n - 1, x, y, 1.2 * k, 1, 0.4, id, 0); for (let q = 0; q < 3; q++) T.leaf(x, y, -Math.PI / 2 + (q - 1) * 1.3, n * 0.05, n * 0.025, 0.4 + R() * 0.4, id, heart); }
    for (let i = 0; i < 12; i++) { const x = n * R.range(0.1, 0.9), y = n * R.range(0.25, 0.5), id = R(); stem(T, R, x, x, y, 1.5 * k, id); for (let q = 0; q < 10; q++) T.disc(x + R.range(-7, 7) * k, y + R.range(-7, 7) * k, 4 * k, 0.7 + R() * 0.3, id, 1); }
  },
  gorse: (T, R) => {
    const n = T.n, k = T.k;
    const sk = skeleton(n, R, { depth: 3, spacing: 0.045, angle: 0.6, reach: 0.5, ratio: 0.6, wiggle: 0.15, w: 0.012, up: 0.03 });
    drawTwigs(T, sk);
    for (const [x, y, a, t, , gid] of sk.sites) { needles(T, R, x, y, a, n * 0.04, 7, 1.2, 0.3 + R() * 0.4, gid, 1.8 * k); if (t > 0.3 && R() < 0.4) T.disc(x + R.range(-6, 6), y + R.range(-6, 6), 5 * k, 0.7 + R() * 0.3, gid, 1); }
  },
  bramble: (T, R) => {
    const n = T.n, k = T.k, items = [];
    for (let i = 0; i < 11; i++) {
      let x = n / 2 + R.range(-60, 60) * k, y = n - 2, a = -Math.PI / 2 + (i - 5) * 0.16; const s = Math.sign(i - 5) || 1, id = R();
      for (let q = 0; q < 20; q++) { const nx = x + Math.cos(a) * n * 0.06, ny = y + Math.sin(a) * n * 0.06; if (!T.inside(nx, ny, 20) && q > 2) break; T.line(x, y, nx, ny, 2.5 * k, 2.2 * k, 0.35, id); items.push([nx, ny, a, id, R()]); x = nx; y = ny; a += s * 0.1; }
    }
    items.sort((p, q) => p[4] - q[4]);
    for (const [x, y, a, id, z] of items) for (let q = -1; q <= 1; q++) T.leaf(x, y, a + q * 0.9 + R.range(-0.5, 0.5), n * 0.07, n * 0.026, 0.3 + z * 0.55, Math.min(1, id * 0.6 + R() * 0.4), ovate);
  },
  litter: (T, R) => {
    const n = T.n;
    for (let i = 0; i < 260; i++) { const a = R() * 6.283, d = Math.pow(R(), 0.8) * n * 0.42 * (0.8 + 0.4 * n2(Math.cos(a) * 1.5, Math.sin(a) * 1.5)); const x = n / 2 + Math.cos(a) * d, y = n / 2 + Math.sin(a) * d; T.shade(x, y, n * 0.04, 0.25); T.leaf(x, y, R() * 6.283, n * R.range(0.05, 0.075), n * 0.022, 0.35 + (i / 260) * 0.5, R(), i % 2 ? oakS : ovate); }
  },
  sticks: (T, R) => {
    const n = T.n, k = T.k;
    for (let i = 0; i < 90; i++) { const a = R() * 6.283, d = Math.pow(R(), 0.7) * n * 0.4; T.leaf(n / 2 + Math.cos(a) * d, n / 2 + Math.sin(a) * d, R() * 6.283, n * 0.06, n * 0.02, 0.3 + R() * 0.4, R(), ovate); }
    for (let i = 0; i < 16; i++) {
      let x = n / 2 + R.gauss() * n * 0.15, y = n / 2 + R.gauss() * n * 0.15, a = R() * 6.283; const w = R.range(2, 5) * k;
      for (let q = 0; q < 8; q++) { const nx = x + Math.cos(a) * n * 0.04, ny = y + Math.sin(a) * n * 0.04; if (!T.inside(nx, ny, 20)) break; T.shade(nx, ny + 3, w * 3, 0.3); T.line(x, y, nx, ny, w * (1 - q / 10), w * (0.9 - q / 10), 0.5 + R() * 0.2, 0.5, 0.5); if (R() < 0.3) { const b = a + R.range(-1, 1); T.line(nx, ny, nx + Math.cos(b) * n * 0.1, ny + Math.sin(b) * n * 0.1, w * 0.6, 0.8, 0.5, 0.5, 0.5); } x = nx; y = ny; a += R.range(-0.3, 0.3); }
    }
  },
  // low woodland carpet: wood sorrel and ground ivy
  sorrel: (T, R) => {
    const n = T.n, k = T.k;
    for (let i = 0; i < 150; i++) {
      const u = R.range(-1, 1), x = n / 2 + u * n * 0.44, y = n - 8 - Math.pow(R(), 1.3) * n * 0.6 * (1 - u * u * 0.7), id = R(), z = i / 150;
      T.line(x, n - 1, x, y, 1.3 * k, 1, 0.3, id, 0);
      T.shade(x, y + 6 * k, n * 0.05, 0.3);
      const a0 = R() * 6.28; for (let q = 0; q < 3; q++) T.leaf(x, y, a0 + q * 2.09, n * 0.045, n * 0.026, 0.3 + z * 0.5 + R() * 0.1, id, heart);
      if (R() < 0.08) for (let q = 0; q < 5; q++) T.leaf(x, y - 10 * k, q * 1.2566, n * 0.022, n * 0.01, 0.9, id, ovate, 1);
    }
  },
  // broad-leaved woodland herbs
  weed: (T, R) => {
    const n = T.n, k = T.k;
    for (let i = 0; i < 60; i++) { const a = -Math.PI / 2 + R.range(-0.9, 0.9), L = n * R.range(0.3, 0.7), x = n / 2 + R.gauss() * 70 * k; T.shade(x + Math.cos(a) * L * 0.5, n + Math.sin(a) * L * 0.5, n * 0.08, 0.2); T.leaf(x, n - 3, a, L, n * R.range(0.018, 0.035), 0.3 + (i / 60) * 0.5, R(), lance, 0, R.range(-0.2, 0.2)); }
  },
  nettle: (T, R) => {
    const n = T.n, k = T.k;
    for (let i = 0; i < 9; i++) {
      const x0 = n / 2 + R.gauss() * n * 0.12, x1 = Math.min(n * 0.85, Math.max(n * 0.15, x0 + R.range(-0.2, 0.2) * n)), y1 = n * R.range(0.08, 0.45), id = R();
      const pts = stem(T, R, x0, x1, y1, 2.2 * k, id);
      pts.forEach(([x, y], q) => { if (q < 1) return; for (const s of [-1, 1]) { const L = n * (0.13 - q * 0.012); T.shade(x + s * L * 0.4, y + 8, L * 0.5, 0.25); T.leaf(x, y, s > 0 ? 0.25 + R.range(-0.3, 0.3) : Math.PI - 0.25 + R.range(-0.3, 0.3), L, L * 0.3, 0.35 + q * 0.07 + R() * 0.15, Math.min(1, id * 0.6 + R() * 0.4), (t) => Math.sin(Math.PI * Math.pow(t, 0.7)) * (0.9 + 0.1 * Math.sin(t * 50))); } });
    }
  },
  // dense drifts of meadow flowers
  posy: (T, R) => {
    const n = T.n, k = T.k; blades(T, R, 60, { h: 0.7, w: 0.008, flat: true, lean: 0.6 });
    for (let i = 0; i < 34; i++) {
      const x1 = n * R.range(0.06, 0.94), y1 = n * R.range(0.12, 0.62), id = R();
      stem(T, R, x1 + R.range(-15, 15), x1, y1, 1.5 * k, id);
      const r = n * R.range(0.026, 0.04); for (let q = 0; q < 6; q++) T.leaf(x1, y1, (q / 6) * 6.283 + id, r, r * 0.5, 0.8 + R() * 0.2, id, ovate, 1);
      T.disc(x1, y1, r * 0.32, 0.6, id, 0.75);
    }
  },
  posy2: (T, R) => {
    const n = T.n, k = T.k; blades(T, R, 60, { h: 0.7, w: 0.008, flat: true, lean: 0.6 });
    for (let i = 0; i < 26; i++) {
      const x1 = n * R.range(0.06, 0.94), y1 = n * R.range(0.08, 0.5), id = R();
      stem(T, R, x1 + R.range(-15, 15), x1, y1, 1.7 * k, id);
      for (let q = 0; q < 12; q++) T.disc(x1 + R.gauss() * 7 * k * (0.4 + q / 12), y1 + q * 5 * k, 5.5 * k, 0.7 + R() * 0.3, id, 1);
    }
  },
  bluebell: (T, R) => {
    const n = T.n, k = T.k; blades(T, R, 26, { h: 0.6, w: 0.015, spread: 0.5, lean: 1 });
    for (let i = 0; i < 10; i++) {
      let x = n / 2 + R.gauss() * n * 0.18, y = n - 1, a = -Math.PI / 2 + R.range(-0.3, 0.3); const s = R() < 0.5 ? -1 : 1, L = n * R.range(0.6, 0.9), id = R();
      for (let q = 0; q < 12; q++) { const nx = x + (Math.cos(a) * L) / 12, ny = y + (Math.sin(a) * L) / 12; T.line(x, y, nx, ny, 1.8 * k, 1.4 * k, 0.55, id, 0); x = nx; y = ny; if (q > 5) { a += s * 0.22; T.leaf(x, y, Math.PI / 2 + R.range(-0.4, 0.4), n * 0.06, n * 0.018, 0.7 + R() * 0.3, id, (t) => 0.6 + 0.4 * t - (t > 0.9 ? 3 * (t - 0.9) : 0), 1); } }
    }
  },
  foxglove: (T, R) => {
    const n = T.n, k = T.k;
    for (let i = 0; i < 9; i++) T.leaf(n / 2, n - 4, -Math.PI / 2 + (i - 4) * 0.33, n * 0.25, n * 0.05, 0.5 + R() * 0.3, R(), lance);
    for (const [ox, h] of [[0, 0.95], [-0.18, 0.7], [0.2, 0.6]]) {
      const x = n / 2 + ox * n, id = R(); T.line(n / 2 + ox * n * 0.3, n - 1, x, n * (1 - h), 3 * k, 1.5 * k, 0.5, id, 0);
      for (let q = 0; q < 16; q++) { const t = q / 16, y = n * (1 - h) + t * n * h * 0.55 + 6, xx = x + (n / 2 + ox * n * 0.3 - x) * ((y - n * (1 - h)) / (n * h)); T.leaf(xx, y, (q % 2 ? 0.5 : 2.64) + R.range(-0.2, 0.2), n * (0.03 + t * 0.05), n * (0.012 + t * 0.012), 0.7 + R() * 0.3, id, (u) => Math.min(1, 0.5 + u) * (u > 0.92 ? 0.6 : 1), 1); }
    }
  },
  hanging: (T, R) => {
    // strands of old man's beard / trailing moss, hanging from the top
    const n = T.n, k = T.k;
    for (let i = 0; i < 46; i++) { let x = n * (0.15 + 0.7 * R()), y = 2; const L = n * R.range(0.3, 0.95) * (1 - Math.abs(x / n - 0.5)), id = R(); for (let q = 0; q < 12; q++) { const nx = x + R.range(-4, 4), ny = y + L / 12; T.line(x, y, nx, ny, 2.4 * k * (1 - q / 14), 2.2 * k * (1 - q / 14), 0.4 + R() * 0.4, id, 0); if (R() < 0.4) T.line(nx, ny, nx + R.range(-12, 12), ny + 14, 1.2 * k, 0.6, 0.5, id, 0); x = nx; y = ny; } }
  },
};
for (const [name, [so, fo]] of Object.entries(SPRAYS)) {
  const seed = 500 + LEAF[name] * 31;
  DRAW[name] = (T, R) => {
    const n = T.n, sk = skeleton(n, rng(seed), so), it = spray(T, R, sk, fo);
    if (name === 'rowan') for (let c = 0; c < 7; c++) { const p = it[Math.floor(R() * it.length)], id = R(); for (let k = 0; k < 16; k++) T.disc(p[0] + R.gauss() * n * 0.022, p[1] + R.gauss() * n * 0.016, n * 0.009, 0.8, id); }
    if (name === 'blossom') for (const s of sk.sites) if (s[4] > 0 && R() < 0.45) for (let b = 0; b < 2; b++) { const id = R(), r = n * 0.016, x = s[0] + R.range(-16, 16), y = s[1] + R.range(-16, 16); for (let k = 0; k < 5; k++) T.leaf(x, y, k * 1.2566 + id * 6, r * 1.5, r * 0.65, 0.7 + R() * 0.3, id, ovate, 1); }
  };
  DRAW[name + 'B'] = (T) => drawTwigs(T, skeleton(T.n, rng(seed), so), 1.6);
}

export function drawLeafTiles(n = 512) {
  return NAMES.map((k, i) => { const T = new Tile(n); DRAW[k](T, rng(1000 + i * 17)); return T.bytes(); });
}

/**
 * Coverage-preserving mip chain (Castaño). Shading is alpha weighted; id and kind come from the
 * dominant child so that per-leaf variation and categories survive minification.
 * gain > 1 keeps distant foliage slightly fuller.
 */
export function leafMips(src, n, gain = 1.0) {
  const chain = [src];
  let cov = 0; for (let i = 3; i < src.length; i += 4) if (src[i] >= 128) cov++;
  cov /= n * n;
  let prevA = new Float32Array(n * n); for (let i = 0; i < n * n; i++) prevA[i] = src[i * 4 + 3] / 255;
  let prev = src, m = n, level = 0;
  while (m > 1) {
    const h = m >> 1, out = new Uint8Array(h * h * 4), A = new Float32Array(h * h); level++;
    for (let y = 0; y < h; y++) for (let x = 0; x < h; x++) {
      let r = 0, a = 0, best = -1, bo = 0, rs = 0;
      const wl = [0, 0, 0, 0], wo = [0, 0, 0, 0];
      for (let k = 0; k < 4; k++) {
        const i = (y * 2 + (k >> 1)) * m + x * 2 + (k & 1), o = i * 4, w = prevA[i];
        r += prev[o] * w; a += w; rs += prev[o];
        const cat = prev[o + 2] > 220 ? 2 : prev[o + 2] > 170 ? 3 : prev[o + 2] > 80 ? 1 : 0;
        wl[cat] += w; if (w > 0 && (!wo[cat] || w >= prevA[wo[cat] >> 2])) wo[cat] = o + 4;
        if (w > best) { best = w; bo = o; }
      }
      const q = (y * h + x) * 4;
      A[y * h + x] = a / 4;
      if (a > 1e-4) {
        let cat = 0; for (let c = 1; c < 4; c++) if (wl[c] * (c === 1 ? 0.7 : 1.2) > wl[cat]) cat = c;
        const so = wo[cat] - 4;
        out[q] = r / a; out[q + 1] = prev[so + 1]; out[q + 2] = prev[so + 2];
      } else { out[q] = rs / 4; out[q + 1] = prev[bo + 1]; out[q + 2] = 0; }
    }
    // find the threshold that preserves coverage
    const target = Math.min(0.95, cov * Math.pow(gain, level));
    const hist = new Uint32Array(1024); for (let i = 0; i < A.length; i++) hist[Math.min(1023, (A[i] * 1023) | 0)]++;
    let acc = 0, th = 0.5; const want = target * A.length;
    for (let b = 1023; b > 0; b--) { acc += hist[b]; if (acc >= want) { th = b / 1023; break; } }
    th = Math.max(0.08, Math.min(0.6, th));
    // remap so that th -> 0.5
    for (let i = 0; i < A.length; i++) { const v = A[i]; const o = v < th ? (0.5 * v) / th : 0.5 + (0.5 * (v - th)) / (1 - th); out[i * 4 + 3] = Math.min(255, Math.round(o * 255)); }
    chain.push(out); prev = out; prevA = A; m = h;
  }
  return chain;
}
