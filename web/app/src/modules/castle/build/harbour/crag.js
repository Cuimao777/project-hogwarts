// Stratified rock: bedded cliff faces and free-standing crag masses with crisp ledges and fracture planes.
import { TAU, clamp, lerp, sstep, sat, rng, ih, n3, Surf } from './util.js';

/**
 * A bedded rock face in the XY plane facing +Z. Rows follow the bedding so ledges stay crisp.
 * o: {x0,x1,y0,y1, step, bed, joint, amp, dip, seed,
 *     base(x,y) -> z of the smooth body, ampAt(x,y) -> 0..1 relief weight,
 *     fix(x,y,z,rel) -> final z, shade(x,y,z,out[ao,tint,damp,warm]), skip(x,y,z)}
 */
export function beddedFace(o) {
  const { x0, x1, y0, y1, step = 0.6, bed = 2.2, joint = 4, amp = 1, dip = 0.1, seed = 1 } = o;
  const R = rng(seed * 131 + 7);
  const warp = (x, w) => x * dip + n3(x / 14, w / 20, seed * 1.7) * bed * 0.9 + n3(x / 5, w / 9, seed) * bed * 0.15;
  const lo = y0 - Math.abs(dip) * Math.max(Math.abs(x0), Math.abs(x1)) - bed, hi = y1 + Math.abs(dip) * Math.max(Math.abs(x0), Math.abs(x1)) + bed;
  const beds = []; let w = lo, grp = 0;
  while (w < hi) {
    const h = bed * (R() < 0.3 ? R.range(0.35, 0.6) : R.range(0.8, 2.0));
    if (R() < 0.55) grp++;
    const kind = R();
    beds.push({ w0: w, w1: w + h, grp, off: (R() - 0.5) * 0.7, // lean: + = overhanging, - = receding
      lean: kind < 0.55 ? -R.range(0.2, 0.8) : kind < 0.8 ? R.range(0.2, 0.7) : 0, tone: 0.92 + R() * 0.15 });
    w += h;
  }
  const rows = [];
  const fr = o.rows || [0.03, 0.3, 0.62, 0.95];
  beds.forEach((b, i) => { for (const f of fr) rows.push([i, f]); });
  const nu = Math.max(2, Math.round((x1 - x0) / step)), nv = rows.length - 1, S = new Surf(nu, nv);
  const out = [1, 1, 0, 0];
  const gsh = new Map();
  for (let j = 0; j <= nv; j++) {
    const [bi, f] = rows[j], b = beds[bi], ww = lerp(b.w0, b.w1, f);
    if (!gsh.has(b.grp)) gsh.set(b.grp, [ih(b.grp, seed, 5) * 30, joint * (0.8 + ih(b.grp, seed, 6) * 0.8)]);
    const [sh, jw] = gsh.get(b.grp);
    for (let i = 0; i <= nu; i++) {
      const x = lerp(x0, x1, i / nu), y = ww + warp(x, ww);
      // joints lean a little and wander
      const tu = (x + ww * 0.18 + n3(ww / 5, b.grp, 3.3) * 0.6) / jw + sh, wu = tu + 0.25 * Math.sin(tu * 1.3 + seed);
      const ji = Math.floor(wu), jf = wu - ji;
      const r1 = ih(ji, b.grp, seed), r2 = ih(ji, b.grp, seed + 11) - 0.5, r3 = ih(ji, bi, seed + 23) - 0.5;
      const edge = Math.min(jf, 1 - jf) * jw;
      const crack = 1 - sstep(0, step * 1.1, edge);
      // bedding comes and goes along the face
      const bk = 0.35 + 0.9 * sat(n3(x / 9, bi * 1.7, seed) + 0.5);
      let rel = (b.off + b.lean * (f - 0.5) * 1.2) * bk + (r1 - 0.5) * 1.6 + (jf - 0.5) * r2 * 2.4 + (f - 0.5) * r3 * 0.9 + r3 * 0.5;
      rel -= crack * 0.5;
      rel += n3(x / 1.7, y / 1.3, seed + 9) * 0.14;
      // broad buttresses and gullies running through several beds
      rel += n3(x / 6, y / 18, seed + 4) * 2.2;
      const k = (o.ampAt ? o.ampAt(x, y) : 1) * amp;
      let z = o.base(x, y, lerp(b.w0, b.w1, 0.5) + warp(x, ww)) + rel * k;
      if (o.fix) z = o.fix(x, y, z, rel * k);
      const idx = S.set(i, j, x, y, z);
      const seam = f < 0.1 || f > 0.9 ? 0.14 * bk : 0;
      out[0] = clamp(1 - seam - crack * 0.3 - Math.max(0, -rel) * 0.12 * Math.min(1, k), 0.35, 1);
      out[1] = b.tone * (0.93 + r1 * 0.14); out[2] = 0; out[3] = (r1 - 0.5) * 0.04;
      if (o.shade) o.shade(x, y, z, out);
      S.attr(idx, out[0], out[1], out[2], out[3]);
    }
  }
  if (o.skip) S.cut(o.skip);
  S.rowsPerBed = fr.length;
  return S;
}

/** Emit a bedded face at the given LOD. */
export function emitFace(g, S, o = {}) {
  const lod = g.lod;
  S.emit(g, { step: [1, 2, 4][lod] || 1, stepV: lod === 0 ? 1 : lod === 1 ? 2 : S.rowsPerBed || 4, ...o, facet: lod ? 0 : (o.facet ?? 0.75) });
}

/** Lookup of the face depth at (x,y), for seating things on it. */
export function faceDepth(S, cell = 0.5) {
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; const P = S.P;
  for (let k = 0; k < P.length; k += 3) { x0 = Math.min(x0, P[k]); x1 = Math.max(x1, P[k]); y0 = Math.min(y0, P[k + 1]); y1 = Math.max(y1, P[k + 1]); }
  const W = Math.ceil((x1 - x0) / cell) + 1, H = Math.ceil((y1 - y0) / cell) + 1, A = new Float32Array(W * H).fill(-1e9);
  const tri = (a, b, c) => {
    const ax = P[a], ay = P[a + 1], az = P[a + 2], bx = P[b] - ax, by = P[b + 1] - ay, bz = P[b + 2] - az, cx = P[c] - ax, cy = P[c + 1] - ay, cz = P[c + 2] - az;
    const det = bx * cy - cx * by; if (Math.abs(det) < 1e-8) return;
    const i0 = Math.max(0, Math.floor((ax + Math.min(0, bx, cx) - x0) / cell)), i1 = Math.min(W - 1, Math.ceil((ax + Math.max(0, bx, cx) - x0) / cell));
    const j0 = Math.max(0, Math.floor((ay + Math.min(0, by, cy) - y0) / cell)), j1 = Math.min(H - 1, Math.ceil((ay + Math.max(0, by, cy) - y0) / cell));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const px = x0 + i * cell - ax, py = y0 + j * cell - ay, u = (px * cy - cx * py) / det, v = (bx * py - px * by) / det;
      if (u < -0.05 || v < -0.05 || u + v > 1.05) continue;
      const z = az + bz * u + cz * v, k = j * W + i; if (z > A[k]) A[k] = z;
    }
  };
  for (let j = 0; j < S.nv; j++) for (let i = 0; i < S.nu; i++) { if (S.skip && S.skip[j * S.nu + i]) continue; const a = (j * S.W + i) * 3, c = a + (S.W + 1) * 3; tri(a, a + 3, c); tri(a, c, a + S.W * 3); }
  return (x, y) => A[clamp(Math.round((y - y0) / cell), 0, H - 1) * W + clamp(Math.round((x - x0) / cell), 0, W - 1)];
}

/**
 * Free-standing crag. o: {x, z, y0, y1, rx, rz, yaw, seed, taper (top scale), lean:[dx,dz] at top, bed, dip, sides, rough, cap, wet}
 */
export function crag(g, o) {
  const S = o._s || (o._s = cragSurf(o));
  const st = [1, 2, 3][g.lod] || 1;
  S.emit(g, { flip: true, step: st, stepV: g.lod === 2 ? 4 : g.lod === 1 ? 2 : 1, facet: g.lod ? 0 : 0.9, tint: o.tint, pen: o.pen });
}

function cragSurf(o) {
  const { x, z, y0, y1, rx, rz = rx, yaw = 0, seed = 1, taper = 0.7, lean = [0, 0], bed = 2.2, dip = 0.1, rough = 1, cap = 0.6 } = o;
  const R = rng(seed * 977 + 13), H = y1 - y0;
  // footprint: a handful of fracture planes shared through the whole stack
  const nf = o.faces || 6, planes = [];
  for (let i = 0; i < nf; i++) planes.push([(i + R.range(-0.3, 0.3)) / nf * TAU, R.range(0.7, 1.0)]);
  const shape = (a, g2) => { let r = 1.3; for (let i = 0; i < nf; i++) { const [pa, d] = planes[i]; const c = Math.cos(a - pa - (ih(i, g2, seed) - 0.5) * 0.2); if (c > 0.1) r = Math.min(r, (d * (0.9 + ih(i, g2, seed + 3) * 0.18)) / c); } return r; };
  const per = Math.PI * (rx + rz), nu = o.sides || clamp(Math.round(per / 0.8), 14, 44);
  const beds = []; let y = y0;
  if (y0 < -6 && !o.deep) { beds.push([y0, -3]); y = -3; }
  while (y < y1 - 0.3) { const h = Math.min(y1 - y, bed * R.range(0.55, 1.7)); beds.push([y, y + (y1 - y - h < bed * 0.5 ? y1 - y : h)]); y = beds[beds.length - 1][1]; }
  const nj = Math.max(3, Math.round(per / 3.5));
  const rows = [];
  let grp = 0;
  beds.forEach(([a, b], i) => {
    if (R() < 0.5) grp++;
    const off = (R() - 0.5) * 0.14 * rough, over = (R() < 0.4 ? 0.07 : -0.09) * rough, e = Math.min(0.08, (b - a) * 0.1);
    rows.push({ y: a + e * 0.5, k: 1 + off - over * 0.5 - 0.03, grp, ao: 0.6, i }, { y: a + e * 2, k: 1 + off - over * 0.5, grp, ao: 0.9, i }, { y: b - e * 2, k: 1 + off + over * 0.5, grp, ao: 1, i }, { y: b - e * 0.3, k: 1 + off + over * 0.5 - 0.04, grp, ao: 0.95, i });
  });
  if (o.under) rows.unshift({ ...rows[0], y: y0 - 0.8, k: 0.05, ao: 0.5, under: 1 }, { ...rows[0], y: y0 - 0.5, k: 0.7, ao: 0.55, under: 1 });
  const nv = rows.length + 2, S = new Surf(nu, nv, true);
  const cy = Math.cos(yaw), sy = Math.sin(yaw);
  const tone = beds.map(() => 0.9 + R() * 0.18);
  // sloping, broken crown
  const ta = R() * TAU, tcx = Math.cos(ta), tcz = Math.sin(ta), tilt = (o.tilt ?? 0.25) * R.range(0.5, 1.3);
  for (let j = 0; j <= nv; j++) {
    const top = j >= rows.length, q = rows[Math.min(j, rows.length - 1)];
    for (let i = 0; i <= nu; i++) {
      const a = ((i % nu) / nu) * TAU, t = clamp((q.y - y0) / H, 0, 1);
      const jf = ((i % nu) / nu) * nj + ih(q.grp, seed) * 3, ji = Math.floor(jf) % nj, fr = jf - Math.floor(jf);
      const jr = ih(ji, q.grp, seed), jt = ih(ji, q.grp, seed + 50) - 0.5;
      let r = shape(a, q.grp) * lerp(1, taper, t) * (q.k + ((jr - 0.5) * 0.14 + (fr - 0.5) * jt * 0.2) * rough);
      const edge = Math.min(fr, 1 - fr); r -= (1 - sstep(0, 0.1, edge)) * 0.06 * rough;
      let lx = Math.cos(a) * r * rx, lz = Math.sin(a) * r * rz;
      let yy = q.y + lx * dip + n3(lx / 6 + seed, q.y / 8, lz / 6) * 0.3 + (lx * tcx + lz * tcz) * tilt * t * t;
      const c = j - rows.length;
      if (c >= 0) {
        const s = [0.72, 0.38, 0.03][c]; lx *= s; lz *= s;
        yy += cap * [0.55, 0.9, 1.0][c] + n3(lx / 2.5, seed, lz / 2.5) * cap * 0.8;
      }
      if (j === 0 && !o.under) yy = y0 - 1;
      const px = x + lx * cy + lz * sy + lean[0] * t, pz = z - lx * sy + lz * cy + lean[1] * t;
      const k = S.set(i, j, px, yy, pz);
      const wet = o.dry ? 0 : sstep(2.5, 0, yy);
      S.attr(k, (top ? 1 : q.ao * (0.75 + 0.25 * sstep(0, 0.12, edge))) * (o.ao ?? 1), (tone[q.i] * (0.94 + jr * 0.12)) * lerp(1, 0.72, wet), Math.max(wet * 0.8, o.damp ?? 0.1), (jr - 0.5) * 0.05);
    }
  }
  return S;
}
