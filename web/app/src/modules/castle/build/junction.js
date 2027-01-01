// Where the castle meets the crag: rock outcrops biting up into the footings, stepped masonry
// teeth running down into the rock, and vegetation trailing over the seam.
import { TAU, clamp, lerp, hash } from '../core/geo.js';
import { castRays } from '../life/probe.js';
import { M as HM, landSkin } from './harbour/util.js';
import { shapeSDF, segDist } from './site.js';

const grpOf = (x) => (x < -60 ? 'w' : x < 140 ? 'c' : 'e');

/** Faceted, bedded rock mass standing in the current frame (wall behind at -Z). */
export function outcrop(g, w, d, h, seed, o = {}) {
  const n = g.L(9, 7, 5), beds = g.L(clamp(Math.round(h / 3.5), 2, 8), clamp(Math.round(h / 6), 1, 5), clamp(Math.round(h / 12), 1, 3));
  const H = (a, b = 0) => hash(seed * 91.7 + a, b, 4.2);
  const bury = o.bury ?? 8, taper = o.taper ?? 0.45, lean = o.lean ?? d * 0.35;
  const ang = [], rad = [];
  for (let i = 0; i < n; i++) { ang.push(((i + (H(i, 1) - 0.5) * 0.6) / n) * TAU); rad.push(0.75 + H(i, 2) * 0.4); }
  const ring = (y, k, b, jit) => ang.map((a, i) => {
    const r = rad[i] * k * (0.88 + H(i + b * 13, 3) * 0.24);
    return [Math.sin(a) * w * r, y + (H(i + b * 7, 4) - 0.5) * jit + Math.sin(a) * w * 0.12 * (H(0, 9) - 0.5), Math.cos(a) * d * r - lean * clamp(y / h, 0, 1)];
  });
  const v0 = g.nv;
  g.mat(HM('crag'));
  let prev = ring(-bury, 1.15, 0, 0);
  const face = (A, B, tone) => {
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n; g.tint(tone * (0.9 + H(i, tone * 10) * 0.2));
      g.quad(A[i], A[j], B[j], B[i]);
    }
  };
  for (let b = 0; b < beds; b++) {
    const y1 = (h * (b + 1)) / beds, k1 = lerp(1, taper, Math.pow((b + 1) / beds, 1.3));
    const top = ring(y1, k1 + 0.06, b + 1, h / beds * 0.35);
    const tone = 0.85 + H(b, 5) * 0.3;
    g.ao(b ? 0.95 : 0.8); face(prev, top, tone); g.ao(1);
    if (b < beds - 1) { const nx = ring(y1 + 0.25, k1 * 0.86, b + 1, h / beds * 0.35); g.damp(0.5); face(top, nx, tone * 1.05); g.damp(0); prev = nx; }
    else prev = top;
  }
  const apex = [(H(1, 8) - 0.5) * w * 0.5, h + Math.min(w, d) * 0.35, -lean - d * 0.1];
  for (let i = 0; i < n; i++) g.triangle(prev[i], prev[(i + 1) % n], apex);
  g.tint(1);
  landSkin(g, v0, 0.35 + H(2, 8) * 0.3, 0.55);
}

/** A ragged flight of great footing blocks stepping down and out into the rock. */
function teeth(g, w, d, h, seed, off = () => 0, bury = 10) {
  const n = clamp(Math.round(h / (g.lod === 2 ? 6 : 3)), 2, 9), ch = h / n;
  for (let i = 0; i < n; i++) {
    const t = i / n, H = (k) => hash(seed * 57.3, i, k);
    const y0 = i ? i * ch : -bury, y1 = (i + 1) * ch, o = off(y1);
    const ww = w * (1.5 - t * 0.8) * (0.85 + H(1) * 0.3), dd = o + d * (1 - t * 0.75) * (0.8 + H(2) * 0.4), x = (H(3) - 0.5) * w * 0.6, bk = Math.min(o, off(Math.max(0, y0))) - 5;
    g.mat(H(4) < 0.6 ? 'footing' : 'footing2').tint(0.85 + H(5) * 0.25).damp(0.45 * (1 - t));
    if (g.lod === 2) { g.box(x - ww / 2, y0, bk, x + ww / 2, y1, dd, 'zy'); continue; }
    const c = 0.35 + H(6) * 0.5;
    g.prism([[x - ww / 2, bk], [x - ww / 2, dd - c], [x - ww / 2 + c, dd], [x + ww / 2 - c * 1.3, dd], [x + ww / 2, dd - c * 1.3], [x + ww / 2, bk]], y0, y1);
    if (g.lod === 0 && ww > 3) g.box(x - ww * 0.1, y0 + 0.1, dd - 0.2, x + ww * 0.25, y1 - 0.15, dd + 0.12, 'zy');
  }
  g.tint(1).damp(0);
}

export function hangIvy(C, x, yTop, z, w, h, seed) {
  if (!C.rec || h < 1.5 || w < 1) return;
  const g = C.g, t = g.td(1, 0, 0), n = g.td(0, 0, 1);
  C.ivy.push({ o: g.tp(x - w / 2, yTop - h, z), t: [t[0], t[2]], n: [n[0], n[2]], w, h, seed, kind: 'hang', holes: [], species: 'ivy' });
}

function excluded(C, x, z, r, y0, y1, self) {
  const S = C.site;
  if (Math.hypot(x + 176, z - 42) < 30 + r) return true;
  if (x > -82 && x < -44 && z > 36 && z < 100) return true;
  if (S.kept(x, z, r + 1, y0, y1)) return true;
  // bridge piers stand in the gorge
  for (const br of C.plan.bridges) if (!br.ground && segDist(x, z, br.from[0], br.from[2], br.to[0], br.to[2]) < br.width / 2 + r + 6) return true;
  if (S.kept(x, z, r + 8, y0, y1, ['fall'])) return true;
  for (const c of C.plan.courtyards || []) if (Math.hypot(c.center[0] - x, c.center[1] - z) < c.radius * 1.5 + r && y1 > c.y - 3) return true;
  for (const e of S.extra) if (e !== self && y0 < e.y1 && y1 > e.y0 && shapeSDF(e, x, z) < r * 0.5) return true;
  for (const b of S.solids) {
    if (b === self || b.underground || y0 > b.topY || y1 < b.minY - 40) continue;
    if (Math.abs(x - b.center[0]) > 80 || Math.abs(z - b.center[1]) > 80) continue;
    if (shapeSDF(b, x, z) < r * 0.4) return true;
  }
  return !!S.coversWindow(x, z, r, y0, y1, { reach: 10, only: (w) => w.seeThrough });
}

/** Plan the seam dressing against the masonry actually built. */
function planSeams(C) {
  const S = C.site, cands = [], rays = [];
  const add = (o) => {
    // above the drowned vaults the seam stops short of the water before their windows
    o.vault = o.x > -14 && o.x < 92 && o.z > 50;
    o.gy = Math.max(o.gy, o.vault ? 8 : -2);
    const reach = o.reach || 20, k = clamp(Math.round((o.top - o.gy) / 4), 4, 14);
    if (o.top - o.gy < 9) return;
    o.r0 = rays.length; o.ys = [];
    for (let i = 0; i <= k; i++) {
      const y = lerp(o.gy + 1, o.top - 1, i / k); o.ys.push(y);
      rays.push({ o: [o.x + o.nx * reach, y, o.z + o.nz * reach], d: [-o.nx, -o.nz], max: reach + 2 });
    }
    o.reach = reach; cands.push(o);
  };
  for (const B of C.B.values()) {
    const b = B.b;
    if (!B.grounded || b.underground || !C.chunks.has(B.id)) continue;
    for (const F of B.F) {
      if (F.gmin > 56) continue;
      const n = Math.max(1, Math.round(F.len / 8)), p = F.len / n;
      for (let i = 0; i < n; i++) {
        const u = (i + 0.3 + hash(i, F.uoff, 61) * 0.4) * p;
        const q = F.P(u, 0, 0), nn = F.N(u);
        const gy = Math.min(F.gnd(u), S.ground(q[0] + nn[0] * 6, q[2] + nn[1] * 6), S.ground(q[0] + nn[0] * 12, q[2] + nn[1] * 12));
        // up to the lowest opening in this column
        let top = Math.min(b.topY - 2, Math.max(B.skirtTop, 64));
        // blind lights low on the crag may be swallowed; real openings never
        for (const h of F.holes) if (Math.abs(F.du(h.x, u)) < h.op.w / 2 + 3 && h.y + h.op.h > gy + 3 && (h.win?.seeThrough || h.door || h.y > gy + 16)) top = Math.min(top, h.y - 1);
        if (top - gy < 9 || !F.exposed(u, top - 3)) continue;
        add({ x: q[0], z: q[2], nx: nn[0], nz: nn[1], top, gy, self: b, w: p, seed: hash(q[0], q[2], 17) });
      }
    }
  }
  for (const R of C.runs || []) for (const i of R.segs) for (const t of [0.15, 0.65]) {
    const a = R.pts[i].e, b = R.pts[i + 1].e, x = lerp(a[0], b[0], t), z = lerp(a[1], b[1], t);
    let dx = b[0] - a[0], dz = b[1] - a[1]; const l = Math.hypot(dx, dz); dx /= l; dz /= l;
    let nx = -dz, nz = dx; if (nx * R.o[0] + nz * R.o[1] < 0) { nx = -nx; nz = -nz; }
    add({ x, z, nx, nz, top: R.y - (R.kind === 'wall' ? 2 : 14), gy: Math.min(S.ground(x + nx * 5, z + nz * 5), S.ground(x + nx * 12, z + nz * 12)), self: null, w: l * 0.8, seed: hash(x, z, 18), run: true });
  }
  for (const b of C.bastions || []) {
    const self = S.extra.find((e) => e.center[0] === b.x && e.center[1] === b.z);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU + 0.7, nx = Math.sin(a), nz = Math.cos(a), x = b.x + nx * b.r, z = b.z + nz * b.r;
      add({ x, z, nx, nz, top: Math.min(b.top - 9, 62), gy: Math.min(S.ground(x + nx * 6, z + nz * 6), S.ground(x + nx * 12, z + nz * 12)), self, w: b.r * 1.1, seed: hash(x, z, 19) });
    }
  }
  const hits = castRays(C, rays);
  if (!hits) return [];
  const out = [];
  for (const c of cands) {
    const d = c.ys.map((_, i) => (isFinite(hits[c.r0 + i]) ? c.reach - hits[c.r0 + i] : NaN));
    // walk down from the top while the face stays continuous
    let i1 = d.length - 1; while (i1 > 0 && !isFinite(d[i1])) i1--;
    if (!isFinite(d[i1]) || d[i1] > c.reach - 1) continue;
    let i0 = i1; while (i0 > 0 && isFinite(d[i0 - 1]) && Math.abs(d[i0 - 1] - d[i0]) < 9 && d[i0 - 1] < c.reach - 1) i0--;
    const top = c.ys[i1] + 1, bot = i0 === 0 ? c.gy : c.ys[i0];
    const drop = top - bot; if (drop < 8) continue;
    const f = d[i0], at = (y) => { let v = f; for (let i = i0; i <= i1; i++) if (c.ys[i] <= y + 0.01) v = d[i]; return v - f; };
    const px = c.x + c.nx * f, pz = c.z + c.nz * f;
    // sculpted rock swells well above the height field, so the seam is carried high up the face
    const h = clamp(drop * (0.45 + c.seed * 0.35), 5, 34);
    const qx = px + c.nx * (at(bot + h) + 2.5), qz = pz + c.nz * (at(bot + h) + 2.5);
    if (excluded(C, qx, qz, 3, bot, bot + h, c.self)) continue;
    if (out.some((o) => Math.hypot(o.px - px, o.pz - pz) < 6)) continue;
    // hanging growth from the head of the exposed face
    let lo = i1; while (lo > i0 && top - c.ys[lo - 1] < 16 && Math.abs(d[lo - 1] - d[i1]) < 2.2) lo--;
    let hd = -1e9; for (let i = lo; i <= i1; i++) hd = Math.max(hd, d[i]);
    out.push({ ...c, px, pz, gy: bot, top, drop, h, at, hang: { d: hd - f, len: top - c.ys[lo] } });
  }
  return out;
}

export function build(C) {
  const seams = planSeams(C);
  C.counts.seams = seams.length; C.seams = seams;
  for (const k of ['w', 'c', 'e']) {
    const mine = seams.filter((s) => grpOf(s.px) === k); if (!mine.length) continue;
    C.each('cliff_' + k, (g) => {
      for (const s of mine) {
        const r = hash(s.seed, 3.1), r2 = hash(s.seed, 7.7), w = clamp(s.w * 0.5, 3, 5.5);
        g.wall(s.px, s.gy, s.pz, s.nx, s.nz);
        const lean = -s.at(s.gy + s.h), bury = s.vault ? 6 : 12;
        if (r < 0.5) {
          // a buttress of living rock climbing the masonry
          outcrop(g, w * 1.2, 4 + r2 * 2, s.h, s.seed, { bury, taper: 0.35, lean: lean + 2.5 });
          g.at((r2 < 0.5 ? -1 : 1) * w, 0, 1.5); outcrop(g, w * 0.8, 3.5, s.h * 0.6, r2, { bury, lean: -s.at(s.gy + s.h * 0.6) + 2 }); g.pop();
          if (r2 > 0.3) hangIvy(C, 0, s.h * 0.8, -lean * 0.8 + 2.2 + r2, w * 1.4, Math.min(s.h * 0.7, 12), s.seed + 3);
        } else if (r < 0.85) {
          // courses of masonry toothing down into the rock
          teeth(g, w * 1.3, 4 + r2 * 2.5, s.h, s.seed, (y) => s.at(s.gy + y), bury);
          g.at((r2 < 0.5 ? -1 : 1) * w * 0.9, 0, 2.5); outcrop(g, w, 4, s.h * 0.55, r2 + 0.3, { bury, lean: -s.at(s.gy + s.h * 0.55) + 2 }); g.pop();
        } else {
          g.at(0, 0, 1); outcrop(g, w * 1.6, 4.5, s.h * 0.7, s.seed, { bury, taper: 0.5, lean: -s.at(s.gy + s.h * 0.7) + 2.5 }); g.pop();
        }
        if (r2 > (s.run ? 0.6 : 0.35) && s.hang.len > 5) hangIvy(C, (r - 0.5) * 3, s.drop - 0.5, s.hang.d + 0.2, 4 + r * 5, s.hang.len, s.seed + 11);
        g.pop();
      }
      g.reset();
    }, { dists: [80, 300] });
  }
}
