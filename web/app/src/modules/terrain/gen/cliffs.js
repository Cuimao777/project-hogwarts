// Sculpted cliff shells: fracture blocks seated over steep heightfield and meshed with surface nets.
import { n2, n3, sstep, mix, sat, clamp, smax, smin, ihash2, rng } from './noise.js';
import { Crags, faceBlock, fracture } from './crags.js';
import { headlandRock, packCrevices } from './headland.js';
import { simplify } from './simplify.js';
import { GRAIN } from './geology.js';
import { edt, surfaceNets, vertexNormals, dropIslands, creaseSplit } from './mesher.js';


// ---------- constraints ----------
function buildConstraints(plan, T) {
  const { shapeSDF, polyBounds } = plan.geom;
  const B = [];
  for (const b of plan.buildings) {
    if (b.underground) continue;
    const corbel = b.features.includes('corbel');
    if (b.baseY > plan.G + 12) continue;
    let lo = T.heightAt(b.center[0], b.center[1]);
    for (const p of b.footprint) lo = Math.min(lo, T.heightAt(p[0], p[1]));
    const bb = polyBounds(b.footprint);
    // lowest level that must remain visibly masonry
    const keep = corbel ? b.baseY - (b.radius || 2) * 2.5 : Math.min(b.minY, b.baseY);
    B.push({ b, bb, keep, lo, top: b.topY });
  }
  const rooms = plan.rooms.filter((r) => !r.virtual && r.y < plan.G + 2);
  const wins = plan.windows.filter((w) => w.sill < plan.G + 1);
  return { B, rooms, wins, shapeSDF };
}

/**
 * Generate one cliff region.
 * R: { x0,z0,x1,z1, y0,y1, s, S, amp, mask(x,z)->0..1, ... }
 */
export function buildCliffRegion(R, env) {
  const { height, plan, T, log = () => {} } = env;
  const s = R.s, nx = Math.ceil((R.x1 - R.x0) / s) + 1, nz = Math.ceil((R.z1 - R.z0) / s) + 1, ny = Math.ceil((R.y1 - R.y0) / s) + 1;
  const X = (i) => R.x0 + i * s, Z = (k) => R.z0 + k * s;

  // ---- 2D fields on a coarser lattice ----
  const g = R.g || Math.max(s, 1), gw = Math.ceil((R.x1 - R.x0) / g) + 1, gh = Math.ceil((R.z1 - R.z0) / g) + 1, GN = gw * gh;
  const Hf = new Float32Array(GN);
  for (let k = 0; k < gh; k++) for (let i = 0; i < gw; i++) Hf[k * gw + i] = height(R.x0 + i * g, R.z0 + k * g);
  const at = (A, x, z) => { let fx = (x - R.x0) / g, fz = (z - R.z0) / g; fx = clamp(fx, 0, gw - 1.001); fz = clamp(fz, 0, gh - 1.001); const i = fx | 0, k = fz | 0, u = fx - i, v = fz - k, q = k * gw + i; return (A[q] * (1 - u) + A[q + 1] * u) * (1 - v) + (A[q + gw] * (1 - u) + A[q + gw + 1] * u) * v; };
  const blur2 = (A, r) => {
    r = Math.max(1, Math.round(r)); let a = A.slice(), b = new Float32Array(GN);
    for (let p = 0; p < 2; p++) {
      for (let k = 0; k < gh; k++) { let acc = 0; for (let i = -r; i <= r; i++) acc += a[k * gw + clamp(i, 0, gw - 1)]; for (let i = 0; i < gw; i++) { b[k * gw + i] = acc / (2 * r + 1); acc += a[k * gw + Math.min(gw - 1, i + r + 1)] - a[k * gw + Math.max(0, i - r)]; } }
      for (let i = 0; i < gw; i++) { let acc = 0; for (let k = -r; k <= r; k++) acc += b[clamp(k, 0, gh - 1) * gw + i]; for (let k = 0; k < gh; k++) { a[k * gw + i] = acc / (2 * r + 1); acc += b[Math.min(gh - 1, k + r + 1) * gw + i] - b[Math.max(0, k - r) * gw + i]; } }
    }
    return a;
  };
  const minmax = (A, r, isMax) => {
    r = Math.max(1, Math.round(r)); const b = new Float32Array(GN), c = new Float32Array(GN), f = isMax ? Math.max : Math.min;
    for (let k = 0; k < gh; k++) for (let i = 0; i < gw; i++) { let m = A[k * gw + i]; for (let d = -r; d <= r; d++) m = f(m, A[k * gw + clamp(i + d, 0, gw - 1)]); b[k * gw + i] = m; }
    for (let k = 0; k < gh; k++) for (let i = 0; i < gw; i++) { let m = b[k * gw + i]; for (let d = -r; d <= r; d++) m = f(m, b[clamp(k + d, 0, gh - 1) * gw + i]); c[k * gw + i] = m; }
    return c;
  };

  // steepness mask
  const Hc = Hf.map((h) => Math.max(h, R.y0));
  const steep = new Float32Array(GN);
  const e = Math.max(1, Math.round(2 / g));
  for (let k = e; k < gh - e; k++) for (let i = e; i < gw - e; i++) {
    const q = k * gw + i, sl = Math.hypot(Hc[q + e] - Hc[q - e], Hc[q + e * gw] - Hc[q - e * gw]) / (2 * e * g);
    steep[q] = sstep(R.slope0 ?? 0.7, R.slope1 ?? 1.1, sl) * (R.mask ? R.mask(R.x0 + i * g, R.z0 + k * g) : 1);
  }
  const reach = R.amp * 3 + R.S * 2;
  let M = blur2(minmax(steep, (R.grow ?? 3) / g, true), (R.grow ?? 3) / g);
  const relief = (() => { const r = (R.reliefR ?? 12) / g, hi = minmax(Hc, r, true), lo = minmax(Hc, r, false); return { hi: blur2(hi, r / 2), lo: blur2(lo, r / 2) }; })();
  for (let q = 0; q < GN; q++) M[q] *= sstep(R.minRelief ?? 6, (R.minRelief ?? 6) * 2, relief.hi[q] - relief.lo[q]);
  if (R.force) for (let q = 0; q < GN; q++) M[q] = Math.max(M[q], R.force(R.x0 + (q % gw) * g, R.z0 + ((q / gw) | 0) * g));
  // fade at region border
  for (let k = 0; k < gh; k++) for (let i = 0; i < gw; i++) M[k * gw + i] *= sstep(2, 20, Math.min(i, k, gw - 1 - i, gh - 1 - k) * g);
  const Mact = minmax(M, reach / g, true);

  // ---- stacked horizontal distance fields ----
  const dy = R.dy || Math.max(1, s * 1.5), nl = Math.ceil((R.y1 - R.y0) / dy) + 2;
  const slices = [];
  const Hsrc = R.shape ? Hc.map((h, q) => R.shape(R.x0 + (q % gw) * g, R.z0 + ((q / gw) | 0) * g, h)) : Hc;
  for (let l = 0; l < nl; l++) {
    const y = R.y0 + l * dy, m = new Uint8Array(GN); let any = 0;
    for (let q = 0; q < GN; q++) if (Hsrc[q] > y) { m[q] = 1; any++; }
    if (any === 0) { slices.push(new Float32Array(GN).fill(1e3)); continue; }
    if (any === GN) { slices.push(new Float32Array(GN).fill(-1e3)); continue; }
    const d = edt(m, gw, gh);
    for (let q = 0; q < GN; q++) {
      // sub-cell refinement close to the contour using the local gradient
      let v = d[q] * g;
      if (Math.abs(d[q]) < 2.5) { const i = q % gw, k = (q / gw) | 0; if (i > 0 && k > 0 && i < gw - 1 && k < gh - 1) { const gr = Math.hypot(Hsrc[q + 1] - Hsrc[q - 1], Hsrc[q + gw] - Hsrc[q - gw]) / (2 * g); v = mix(v, clamp((y - Hsrc[q]) / Math.max(gr, 0.3), -3 * g, 3 * g), 0.7); } }
      d[q] = clamp(v, -200, 200);
    }
    slices.push(d);
  }
  log(`${R.name}: slices ${nl}`);
  const hd = (x, y, z) => {
    const f = clamp((y - R.y0) / dy, 0, nl - 1.001), l = f | 0, t = f - l;
    return mix(at(slices[l], x, z), at(slices[l + 1], x, z), t);
  };

  // ---- constraints raster ----
  let K = null;
  if (R.constrain) {
    const C = buildConstraints(plan, T);
    // per column: list of nearby buildings is costly; store nearest distance and its keep level, plus a ceiling for added rock
    const bd = new Float32Array(GN).fill(1e3), ceil = new Float32Array(GN).fill(1e3), inner = new Float32Array(GN).fill(1e3);
    const near = C.B.filter((o) => o.bb[2] > R.x0 - 30 && o.bb[0] < R.x1 + 30 && o.bb[3] > R.z0 - 30 && o.bb[1] < R.z1 + 30);
    for (const o of near) {
      const pad = 24;
      const i0 = Math.max(0, Math.floor((o.bb[0] - pad - R.x0) / g)), i1 = Math.min(gw - 1, Math.ceil((o.bb[2] + pad - R.x0) / g));
      const k0 = Math.max(0, Math.floor((o.bb[1] - pad - R.z0) / g)), k1 = Math.min(gh - 1, Math.ceil((o.bb[3] + pad - R.z0) / g));
      for (let k = k0; k <= k1; k++) for (let i = i0; i <= i1; i++) {
        const q = k * gw + i, x = R.x0 + i * g, z = R.z0 + k * g, d = C.shapeSDF(o.b, x, z);
        if (d < bd[q]) bd[q] = d;
        // Added rock may not rise above this ceiling. At the wall it hugs just below the masonry line
        // (or the existing ground where that is already higher); allowance grows outward.
        const ground = Hf[q];
        // hug the foundation: allow rock to climb part of the exposed plinth, never onto the wall above
        const plinth = Math.max(0, o.keep - ground);
        const nz = 0.5 + 0.5 * n2(x / 9, z / 9);
        const base = plinth > 0 ? ground + Math.min(plinth - 0.8, plinth * (0.25 + 0.4 * nz)) - (plinth < 1.5 ? 1 : 0) : ground - 0.5;
        const c = base + Math.max(0, d - 1) * (1.2 + nz);
        if (c < ceil[q]) ceil[q] = c;
        if (d < 0.3) inner[q] = Math.min(inner[q], o.keep);
      }
    }
    // windows: keep a clear cone in front
    for (const w of C.wins) {
      if (w.building === 'slytherin_vault') continue;
      const [wx, , wz] = w.pos, nxw = w.normal[0], nzw = w.normal[2];
      if (T.heightAt(wx + nxw * 3, wz + nzw * 3) > w.sill + 0.5) continue; // already buried by the base terrain
      const L = w.building === 'slytherin_vault' ? 40 : 10;
      for (let k = Math.max(0, Math.floor((wz - L - 4 - R.z0) / g)); k <= Math.min(gh - 1, (wz + L + 4 - R.z0) / g); k++)
        for (let i = Math.max(0, Math.floor((wx - L - 4 - R.x0) / g)); i <= Math.min(gw - 1, (wx + L + 4 - R.x0) / g); i++) {
          const rx = R.x0 + i * g - wx, rz = R.z0 + k * g - wz, al = rx * nxw + rz * nzw, ac = Math.abs(rx * nzw - rz * nxw);
          if (al < -0.5 || al > L) continue;
          const half = w.width / 2 + 1.2 + al * 0.35;
          if (ac > half + 6) continue;
          const q = k * gw + i, c = Math.max(Hf[q], w.sill - 0.8 - al * 0.25) + Math.max(0, ac - half) * 2.5 + Math.max(0, al - L * 0.7) * 2;
          if (c < ceil[q]) ceil[q] = c;
        }
    }
    K = { bd, ceil: blur2(ceil.map((c) => Math.min(c, 400)), 1), inner, C };
    // restore exactness inside footprints after blur
    for (let q = 0; q < GN; q++) K.ceil[q] = Math.min(K.ceil[q], ceil[q] + 0.5);
  }

  const o = { dip: R.dip ?? 0.16, block: R.block ?? 1.3, seed: R.seed ?? 1, ...(R.rock || {}) };
  const S = R.S, A = R.amp;

  // buttress field (2D): broad ribs and gullies
  const butt = new Float32Array(GN);
  for (let k = 0; k < gh; k++) for (let i = 0; i < gw; i++) {
    const q = k * gw + i; if (Mact[q] < 0.01) continue;
    const x = R.x0 + i * g, z = R.z0 + k * g, f = 1 / (S * 5);
    const a = n2(x * f + 17, z * f), b = n2(x * f * 2.1 + 3, z * f * 2.1 + 5);
    // linear ramps keep the cross-section angular
    const gully = sat(Math.abs(n2(x * f * 1.3 - 40, z * f * 1.3 + 11)) / 0.3);
    butt[q] = sat(0.5 + a * 0.9 + b * 0.35) * (0.3 + 0.7 * gully);
  }
  const Hb = blur2(blur2(Hsrc, (S * 1.5) / g), (S * 1.5) / g);
  const DX = new Float32Array(GN), DZ = new Float32Array(GN);
  for (let k = 1; k < gh - 1; k++) for (let i = 1; i < gw - 1; i++) {
    const q = k * gw + i; if (Mact[q] < 0.01) continue;
    const gx = Hb[q - 1] - Hb[q + 1], gz = Hb[q - gw] - Hb[q + gw], l = Math.hypot(gx, gz) + 1e-6;
    DX[q] = gx / l; DZ[q] = gz / l;
  }

  // ---- broad envelope: the mass the rock occupies, before any fracture ----
  const envK = (x, y, z, rel) => (R.disp ? R.disp(x, y, z, 1, rel) : 1);
  const envD = (x, y, z, m, h) => {
    const top = at(relief.hi, x, z), bot = at(relief.lo, x, z);
    const rel = sat((y - bot) / Math.max(8, top - bot)), b = at(butt, x, z);
    let disp = A * (0.45 + b * (1.9 - rel * 1.0)) + A * 0.6 * (1 - rel) * (1 - rel);
    disp *= mix(R.crestK ?? 0.3, 1, sstep(top + 0.5, top - (R.crest ?? 6), y));
    disp = Math.max(disp * envK(x, y, z, rel), 0.4);
    return Math.max(hd(x, y, z) - disp * m, y - h - (disp * m * (R.up ?? 1.2) + 0.5));
  };
  // top of the envelope per column
  const E = new Float32Array(GN);
  for (let k = 0; k < gh; k++) for (let i = 0; i < gw; i++) {
    const q = k * gw + i, h = Hsrc[q], m = M[q];
    E[q] = h;
    if (m < 0.05) continue;
    const x = R.x0 + i * g, z = R.z0 + k * g;
    let lo = h, hi = Math.min(R.y1, h + A * 3.5 * (R.up ?? 1.2) + 1);
    if (envD(x, lo + 0.01, z, m, h) > 0) continue;
    for (let it = 0; it < 12; it++) { const mid = (lo + hi) / 2; if (envD(x, mid, z, m, h) < 0) lo = mid; else hi = mid; }
    E[q] = K ? Math.max(h, Math.min(lo, K.ceil[q])) : lo;
  }

  // ---- fracture blocks shingled down the envelope ----
  const B = { size: 1.1, tall: 1.2, out: 0.22, core: 0.6, dens: 1, lay: 0.09, fill: 0.15, rough: 0.06, ...(R.blocks || {}) };
  const G = S * o.block * B.size, V = G * 1.15 * B.tall;
  const crags = new Crags(R.x0, R.z0, R.x1, R.z1, G, S * 1.7);
  const dipA = o.dip * 1.3, dip = [(o.ca ?? 0.906) * dipA, (o.sa ?? 0.423) * dipA];
  const ceilAt = (x, z) => (K ? at(K.ceil, x, z) : 1e3);
  const Eat = (x, z) => at(E, x, z);
  // slide along (fx,fz) to where the envelope passes through height y
  const seek = (x, z, fx, fz, y, lim) => {
    let a = 0, inside = Eat(x, z) > y; const st = (inside ? 1 : -1) * Math.max(g * 0.7, G * 0.12);
    let b = a;
    while (Math.abs(b) < lim) { b += st; if ((Eat(x + fx * b, z + fz * b) > y) !== inside) break; a = b; }
    if (Math.abs(b) >= lim) return null;
    for (let it = 0; it < 7; it++) { const mid = (a + b) / 2; if ((Eat(x + fx * mid, z + fz * mid) > y) === inside) a = mid; else b = mid; }
    return a;
  };
  // candidates on a 3D lattice
  const cands = [], cs = G * 0.62 / B.dens, vs = V * 0.62 / B.dens;
  for (let k = Math.floor(R.z0 / cs); k * cs < R.z1; k++) for (let i = Math.floor(R.x0 / cs); i * cs < R.x1; i++) {
    const Rn = rng(ihash2(i, k, o.seed));
    const cx = (i + 0.5) * cs, cz = (k + 0.5) * cs;
    let lo = 1e9, hi = -1e9, mm = 0;
    for (let q = 0; q < 5; q++) { const ox = q ? ((q & 1) ? 0.5 : -0.5) * cs : 0, oz = q ? (q > 2 ? 0.5 : -0.5) * cs : 0; const e = Eat(cx + ox, cz + oz); lo = Math.min(lo, e); hi = Math.max(hi, e); mm = Math.max(mm, at(M, cx + ox, cz + oz)); }
    if (mm < 0.25 || hi - lo < cs * 0.6) continue;
    for (let j = Math.floor((lo - vs * 0.5) / vs); j * vs < hi; j++) {
      const y = (j + Rn()) * vs, x = cx + (Rn() - 0.5) * cs, z = cz + (Rn() - 0.5) * cs, hs = (Rn() * 4294967296) >>> 0;
      if (y < lo - vs * 0.3 || y > hi || y < R.y0 + 3) continue;
      let fx = at(DX, x, z), fz = at(DZ, x, z); const fl = Math.hypot(fx, fz); if (fl < 0.2) continue; fx /= fl; fz /= fl;
      const a = seek(x, z, fx, fz, y, cs * 1.5); if (a === null) continue;
      const px = x + fx * a, pz = z + fz * a;
      if (Math.abs(px - cx) > cs * 0.75 || Math.abs(pz - cz) > cs * 0.75) continue;
      cands.push({ x: px, y, z: pz, fx, fz, hs });
    }
  }
  const heroW = (x, z) => (R.hero ? R.hero.weight(x, z) : 0);
  for (const c of cands) {
    const Rn = rng(c.hs), { x, y, z, fx, fz } = c;
    const hero1 = heroW(x, z) > 0.5, dp = hero1 ? GRAIN.dip : dip;
    const m = at(M, x, z); if (m < 0.2) continue;
    if (R.skip && R.skip(x, y, z)) continue;
    const top0 = at(relief.hi, x, z), bot0 = at(relief.lo, x, z), rel = sat((y - bot0) / Math.max(8, top0 - bot0));
    const kk = envK(x, y, z, rel) * sstep(0.2, 0.75, m);
    if (kk < 0.12) continue;
    const crest = mix(0.55, 1, sstep(top0 + 1, top0 - (R.crest ?? 6) * 1.5, y));
    const big = Rn() < 0.2;
    const w = G * (big ? Rn.range(0.8, 1.05) : Rn.range(0.5, 0.8)) * mix(0.7, 1, kk);
    const vis = V * (big ? Rn.range(1.3, 2.2) : Rn.range(0.7, 1.4));
    // tops tend to gather on shared bedding planes
    let h = vis * 0.5;
    const snapTop = Rn() < 0.4;
    if (snapTop || (hero1 && (c.hs & 3) === 0)) { const bedH = hero1 ? V * 0.6 : V * 0.9, ph = (x * dp[0] + z * dp[1]), t = (y + h + ph) / bedH; h = Math.round(t) * bedH - ph - y; if (h < 0) h += bedH; }
    h = Math.min(h, Math.max(top0, y) + S * 0.1 - y, Eat(x - fx * G, z - fz * G) + S * 0.15 - y);
    const cl = Math.min(ceilAt(x, z), ceilAt(x - fx * w * 0.7, z - fz * w * 0.7));
    if (cl < 390) h = Math.min(h, cl - 0.3 - y);
    if (h < -vis * 0.1) continue;
    const amp = S * B.out * kk * crest;
    // broad masses of blocks advance or retreat together; each block adds its own offset
    const mass = n3(x / (S * 4), y / (S * 5), z / (S * 4) + o.seed);
    const out = (mass * 1.2 + (Rn() - 0.5) * 1.1 + (0.45 - rel) * 1.2) * amp + (big ? amp * 0.15 : 0);
    let deep = w; while (deep < G * 2 && at(Hsrc, x - fx * deep, z - fz * deep) < y + h) deep += G * 0.4;
    const ab = seek(x, z, fx, fz, y - vis * 0.5, G * 2) ?? 0;
    let joint = n2(x / (S * 7) + 3, z / (S * 7)) * 0.5 + Rn.range(-0.12, 0.12);
    let out2 = out;
    if (hero1) {
      // turn faces toward the nearest shared joint bearing; whole columns advance or retreat together
      const fa = Math.atan2(fz, fx), q8 = Math.PI / 4, rel8 = (fa - GRAIN.yaw) / q8;
      joint = mix(joint, (Math.round(rel8) - rel8) * q8, 0.6);
      out2 = out + n2(x / 22 + 5, z / 22) * amp * 0.7;
    }
    const lay = B.lay + clamp((Math.max(0, ab) / (vis * 0.5)) * 0.45, 0, 0.35);
    crags.add(faceBlock(Rn, x, y, z, fx, fz, hero1 ? { w: w * 1.05, h, down: vis * 0.7, out: out2, deep: deep + w * 0.5, dip: dp, joint, lay, tilt: 0.1 } : { w, h, down: vis * 0.7, out, deep: deep + w * 0.5, dip, joint, lay }));
  }
  if (R.crags) R.crags(crags, { E: Eat, H: (x, z) => at(Hsrc, x, z), dip, G, V });
  log(`${R.name}: ${crags.blocks.length} blocks`);
  const core = B.core, rough = S * B.rough, rf = 1 / Math.max(G * 0.6, S * 0.9);
  const hero = R.hero ? headlandRock({ E: Eat, H: (x, z) => at(Hsrc, x, z), x0: R.x0, z0: R.z0, x1: Math.min(R.x1, R.hero.x1 + 40), z1: R.z1 }, R.hero) : null;
  const heroFine = R.fine !== false;
  const heroRel = (x, y, z, fine) => hero.relief(x, y, z, at(DX, x, z), at(DZ, x, z), fine);
  const blocks = (x, y, z) => {
    const hw = heroW(x, z);
    if (hw <= 0) { const d = crags.sdf(x, y, z); return d > S * 1.5 || d < -S ? d : d + fracture(x, y, z, rf) * rough; }
    let d = crags.smooth(x, y, z, 0.2 + 1.0 * hw);
    if (d < 10 && d > -10) d -= heroRel(x, y, z, heroFine) * hw * sstep(10, 6, Math.abs(d));
    else if (hw < 1 && d < S * 1.5) d += fracture(x, y, z, rf) * rough * (1 - hw);
    return d;
  };

  const limit = (x, y, z, d) => {
    if (K) {
      const c = at(K.ceil, x, z);
      if (c < 390 && y > c - 2) {
        const capped = smax(d, y - c, 0.8), vert = y - at(Hsrc, x, z), d0 = hd(x, y, z);
        const solid = vert < 0 ? Math.min(-0.05, Math.max(vert, Math.min(d0, -0.05))) : Math.max(0.05, Math.min(vert, Math.max(d0, 0.05)));
        d = Math.max(d, Math.min(capped, solid + 0.8));
      }
    }
    if (R.cut) d = R.cut(x, y, z, d);
    return d;
  };
  let packed = null;
  const sdf = (x, y, z) => {
    const m = at(M, x, z);
    const h = at(Hsrc, x, z), vert = y - h;
    const d0 = hd(x, y, z);
    // signed distance estimate of the undisplaced solid
    const solid = vert < 0 ? Math.min(-0.05, Math.max(vert, Math.min(d0, -0.05))) : Math.max(0.05, Math.min(vert, Math.max(d0, 0.05)));
    const sink = (R.sink ?? 1.2) * (1 - m) + 0.4;
    if (d0 > A * 3.4 + S * 2.5 + (R.extraReach || 0)) return Math.max(solid, d0 - A * 3);
    if (d0 < -S * 2 - 2) return solid;

    // recessed core fills the gaps between blocks
    const e = at(E, x, z), th = e - h;
    const bare = R.hero?.bare && x < R.hero.x1 ? R.hero.bare(x, z) : 0;
    let grow = th > 0.05 ? Math.max(d0 - A * 3, (y - (h + th * core * (1 - bare))) * 0.4) + bare * 4 : solid + 1;
    let d = Math.min(grow, solid + sink * 0.5 + (1 - m));
    d = mix(solid + sink + 1.0, d, sstep(0.02, 0.3, m));
    const hw = heroW(x, z);
    if (hw <= 0) return limit(x, y, z, Math.min(d, blocks(x, y, z)));
    d = smin(d, blocks(x, y, z), 0.2 + 1.2 * hw);
    if (packed && bare < 1) { const p = packed(x, y, z); if (p < d + 2) d = smin(d, p + (1 - hw) * 6 + bare * 8, 1.0); }
    if (y < 40) {
      // undercut only rock standing clear of the terrain
      const nt = hero.notch(x, y, z) * hw;
      if (nt > 0.01) d = Math.max(d, Math.min(d + nt, solid + 0.5));
      const t = hero.talus(x, y, z); if (t < 8) d = smin(d, t, 1.5);
    }
    return limit(x, y, z, d);
  };

  const Mact2 = R.extraReach ? minmax(M, (reach + R.extraReach) / g, true) : Mact;
  const relLo = R.extraReach ? minmax(relief.lo, R.extraReach / g, false) : relief.lo, relHi = R.extraReach ? minmax(relief.hi, R.extraReach / g, true) : relief.hi;
  const vol = {
    nx, ny, nz, x0: R.x0, y0: R.y0, z0: R.z0, s, sdf, fill: B.fill, fillMax: S * 1.2, post: limit,
    lateral: (x, y, z) => {
      const l = crags.lateral(x, y, z); if (l >= s * 2) return l;
      const hw = heroW(x, z);
      if (hw > 0) return limit(x, y, z, l - heroRel(x, y, z, heroFine) * hw + hero.notch(x, y, z) * hw);
      return limit(x, y, z, l + fracture(x, y, z, rf) * rough);
    },
    sharp: (x, y, z, out) => Math.abs(crags.normal(x, y, z, out)) < s * 0.6 + rough + heroW(x, z) * 1.5 && out[1] > -0.9,
    has: (x, z) => crags.has(x, z),
    active(i, k) {
      const x = X(i), z = Z(k);
      if (R.clip && !R.clip(x, z)) return null;
      if (at(Mact2, x, z) < 0.05) return null;
      const lo = at(relLo, x, z) - 4 - s * 2, hi = at(relHi, x, z) + 4 + s * 2 + (R.extraUp || 0);
      return [Math.floor((lo - R.y0) / s), Math.ceil((hi - R.y0) / s)];
    },
  };
  if (hero) {
    const hx1 = Math.min(R.x1, R.hero.x1 + 10);
    packed = packCrevices(sdf, (x, z) => (at(Mact2, x, z) < 0.05 ? null : [at(relLo, x, z) - 6, at(relHi, x, z) + 8]), [R.x0, R.y0, R.z0, hx1, R.y1, R.z1], 2, 2, 1.2);
    log(`${R.name}: crevices packed`);
  }
  let chunks;
  if (R.detail) {
    // finer mesh over the part of the region that matters most; the coarse remainder tucks in behind it
    const { x0 = R.x0, z0 = R.z0, x1 = R.x1, z1 = R.z1, s: s2, ov = 10 } = R.detail;
    const outside = (x, z) => Math.max(x0 > R.x0 ? x0 - x : -1e9, z0 > R.z0 ? z0 - z : -1e9, x1 < R.x1 ? x - x1 : -1e9, z1 < R.z1 ? z - z1 : -1e9);
    const fx0 = Math.max(R.x0, x0 - ov), fz0 = Math.max(R.z0, z0 - ov);
    const fineVol = { ...vol, x0: fx0, z0: fz0, s: s2, nx: Math.ceil((Math.min(R.x1, x1 + ov) - fx0) / s2) + 1, nz: Math.ceil((Math.min(R.z1, z1 + ov) - fz0) / s2) + 1, ny: Math.ceil((R.y1 - R.y0) / s2) + 1,
      active(i, k) { const r = vol.active((fx0 - R.x0 + i * s2) / s, (fz0 - R.z0 + k * s2) / s); return r && [Math.floor((r[0] * s) / s2), Math.ceil((r[1] * s) / s2)]; },
      sdf: (x, y, z) => sdf(x, y, z) + Math.max(0, outside(x, z)) * 0.5,
      post: (x, y, z, d) => limit(x, y, z, d) + Math.max(0, outside(x, z)) * 0.5 };
    const coarse = { ...vol, active: (i, k) => (outside(X(i), Z(k)) < -ov ? null : vol.active(i, k)),
      sdf: (x, y, z) => sdf(x, y, z) + Math.max(0, ov * 0.5 - outside(x, z)) * 0.4,
      post: (x, y, z, d) => limit(x, y, z, d) + Math.max(0, ov * 0.5 - outside(x, z)) * 0.4 };
    chunks = [...surfaceNets(fineVol, 64).map((c) => ({ ...c, key: 'f' + c.key, s: s2 })), ...surfaceNets(coarse, R.tile || 64)];
  } else chunks = surfaceNets(vol, R.tile || 64);
  log(`${R.name}: meshed ${chunks.reduce((a, c) => a + c.idx.length / 3, 0)} tris`);

  // post: drop faces buried under terrain, compute attributes
  const out = [];
  for (const ch of chunks) {
    const P = ch.pos, nv = P.length / 3, vis = new Uint8Array(nv), s = ch.s || R.s;
    for (let i = 0; i < nv; i++) {
      const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2], h = height(x, z);
      vis[i] = (y > h - 1.2 - s || hd(x, y, z) > -2 * s - 0.8) && y > R.y0 + s * 1.5 ? 1 : 0;
      if (R.clip && !R.clip(x, z, true)) vis[i] = 0;
      if (R.keep && !R.keep(x, y, z)) vis[i] = 0;
    }
    const I = [];
    for (let t = 0; t < ch.idx.length; t += 3) { const a = ch.idx[t], b = ch.idx[t + 1], c = ch.idx[t + 2]; if (vis[a] + vis[b] + vis[c] >= (R.keep ? 3 : 1)) I.push(a, b, c); }
    if (I.length < 30) continue;
    let idx = dropIslands(P, I, 60);
    if (!idx.length) continue;
    // compact
    const remap = new Int32Array(nv).fill(-1); let n2v = 0;
    for (const i of idx) if (remap[i] < 0) remap[i] = n2v++;
    let pos = new Float32Array(n2v * 3); for (let i = 0; i < nv; i++) if (remap[i] >= 0) pos.set(P.subarray(i * 3, i * 3 + 3), remap[i] * 3);
    idx = idx.map((i) => remap[i]);
    if (R.hero?.keep && ch.s && heroW(pos[0], pos[2]) > 0.5) { ({ pos, idx } = simplify(pos, idx, R.hero.keep)); n2v = pos.length / 3; }
    const fn = vertexNormals(pos, idx), attr = new Uint8Array(n2v * 4), attr2 = new Uint8Array(n2v * 4);
    for (let i = 0; i < n2v; i++) {
      const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2];
      const gx = fn[i * 3], gy = fn[i * 3 + 1], gz = fn[i * 3 + 2];
      // ambient occlusion from the field: tight crevices and broad recesses
      let occ = 0, wsum = 0;
      for (let t = 0; t < 5; t++) { const r = s + S * [0.1, 0.25, 0.5, 0.9, 1.6][t]; const dd = sdf(x + gx * r, y + gy * r, z + gz * r); const w = 1 / (1 + t * 0.5); occ += sat((r - dd) / r) * w; wsum += w; }
      const up = sdf(x + gx * S * 0.4, y + S * 1.2, z + gz * S * 0.4);
      const ao = sat(1.08 - (occ / wsum) * (R.aoK ?? 2.2) - (1 - sat(up / (S * 0.8))) * 0.15);
      const top = at(relief.hi, x, z), bot = at(relief.lo, x, z);
      const d0 = hd(x, y, z);
      crags.sdf(x - gx * s * 0.5, y - gy * s * 0.5, z - gz * s * 0.5);
      const blk = crags.last;
      // how far the shell stands off the terrain: the seam is dressed with turf
      const above = Math.max(0, y - height(x, z)), off = Math.max(d0, above * 0.6);
      const seam = Math.max(1 - sstep(0.0, 0.8 + S * 0.15, off), 1 - sstep(0.15, 0.6, at(M, x, z)), R.seam ? R.seam(x, y, z) : 0);
      attr[i * 4] = ao * 255; attr[i * 4 + 1] = sat((y - bot) / Math.max(8, top - bot)) * 255; attr[i * 4 + 2] = (R.tint ?? 0.5) * 255; attr[i * 4 + 3] = sat(seam) * 255;
      attr2[i * 4] = (blk ? blk.id : 0.4) * 255; attr2[i * 4 + 1] = (blk ? blk.bed : 0.5) * 255;
    }
    const sp = creaseSplit(pos, idx, R.crease ?? 0.8);
    const A1 = new Uint8Array(sp.n * 4), A2 = new Uint8Array(sp.n * 4), P2 = new Float32Array(sp.n * 3);
    for (let i = 0; i < sp.n; i++) { const j = sp.src[i]; for (let c = 0; c < 3; c++) P2[i * 3 + c] = pos[j * 3 + c]; for (let c = 0; c < 4; c++) { A1[i * 4 + c] = attr[j * 4 + c]; A2[i * 4 + c] = attr2[j * 4 + c]; } }
    out.push({ pos: P2, nrm: sp.nrm, attr: A1, attr2: A2, idx: sp.idx, key: ch.key });
  }
  log(`${R.name}: final ${out.reduce((a, c) => a + c.idx.length / 3, 0)} tris`);
  return { chunks: out, sdf, mask: (x, z) => at(M, x, z) };
}

