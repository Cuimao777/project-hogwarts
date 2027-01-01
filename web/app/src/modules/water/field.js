// Baked lake bathymetry, shore distance, harbour mask and dry (enclosed) volumes.
import { clamp, smoothstep, saturate } from '../../engine/math.js';
import { halfArray, tex } from './util.js';

export const FIELD = { x0: -1900, z0: -220, w: 3500, h: 1820, nx: 560, nz: 291 };

export function createHarbour(plan) {
  const H = plan.harbour;
  const path = H.tunnel.path.map((p) => [p[0], p[2]]);
  // extend the mouth outward so it always joins open water
  const m = H.mouth, dl = Math.hypot(m.dir[0], m.dir[2]) || 1, md = [m.dir[0] / dl, m.dir[2] / dl];
  path.unshift([path[0][0] - md[0] * 20, path[0][1] - md[1] * 20]);
  const hw = H.tunnel.width / 2;
  const B = H.basin, c = Math.cos(B.yaw || 0), s = Math.sin(B.yaw || 0);
  const bx = B.size[0] / 2, bz = B.size[1] / 2;
  let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9;
  for (const p of [...path, [B.center[0] - 40, B.center[1] - 40], [B.center[0] + 40, B.center[1] + 40]]) { x0 = Math.min(x0, p[0]); z0 = Math.min(z0, p[1]); x1 = Math.max(x1, p[0]); z1 = Math.max(z1, p[1]); }
  const bb = [x0 - 20, z0 - 20, x1 + 20, z1 + 20];
  const segs = [];
  for (let i = 0; i < path.length - 1; i++) { const a = path[i], b = path[i + 1]; const dx = b[0] - a[0], dz = b[1] - a[1]; segs.push([a[0], a[1], dx, dz, 1 / (dx * dx + dz * dz)]); }
  const depth = H.tunnel.depth || 5;
  /** Signed distance (negative inside) to the navigable harbour water. */
  function sdf(x, z) {
    if (x < bb[0] || z < bb[1] || x > bb[2] || z > bb[3]) return 1e3;
    let d = 1e9;
    for (const g of segs) { const rx = x - g[0], rz = z - g[1]; const t = clamp((rx * g[2] + rz * g[3]) * g[4], 0, 1); d = Math.min(d, Math.hypot(rx - g[2] * t, rz - g[3] * t)); }
    d -= hw;
    const rx = x - B.center[0], rz = z - B.center[1];
    const lx = Math.abs(rx * c - rz * s) - bx, lz = Math.abs(rx * s + rz * c) - bz;
    const db = Math.min(Math.hypot(Math.max(lx, 0), Math.max(lz, 0)) + Math.min(Math.max(lx, lz), 0), Math.hypot(rx, rz) - (B.radius || 0) * 0.8);
    return Math.min(d, db);
  }
  /** 0 outside the mouth .. 1 deep inside. */
  function shelter(x, z) {
    if (sdf(x, z) > 12) return 0;
    const along = (x - m.pos[0]) * md[0] + (z - m.pos[2]) * md[1];
    return smoothstep(-6, 30, along);
  }
  const f = (v) => v.toFixed(4);
  const wgsl = /* wgsl */`
fn lkHarbourSDF(p: vec2f) -> f32 {
  if (p.x < ${f(bb[0])} || p.y < ${f(bb[1])} || p.x > ${f(bb[2])} || p.y > ${f(bb[3])}) { return 1000.0; }
  var d = 1e9;
  ${segs.map((g) => `{ let r = p - vec2f(${f(g[0])}, ${f(g[1])}); let e = vec2f(${f(g[2])}, ${f(g[3])}); let t = clamp(dot(r, e) * ${g[4].toFixed(8)}, 0.0, 1.0); d = min(d, length(r - e * t)); }`).join('\n  ')}
  d -= ${f(hw)};
  let r = p - vec2f(${f(B.center[0])}, ${f(B.center[1])});
  let l = abs(vec2f(r.x * ${f(c)} - r.y * ${f(s)}, r.x * ${f(s)} + r.y * ${f(c)})) - vec2f(${f(bx)}, ${f(bz)});
  let db = min(length(max(l, vec2f(0.0))) + min(max(l.x, l.y), 0.0), length(r) - ${f((B.radius || 0) * 0.8)});
  return min(d, db);
}
fn lkHarbourShelter(p: vec2f) -> f32 {
  let d = lkHarbourSDF(p);
  if (d > 12.0) { return 0.0; }
  let along = dot(p - vec2f(${f(m.pos[0])}, ${f(m.pos[2])}), vec2f(${f(md[0])}, ${f(md[1])}));
  return smoothstep(-6.0, 30.0, along);
}`;
  return { sdf, shelter, wgsl, depth, path, bb, ceil: B.ceilY || 16, mouthDir: md };
}

/** Enclosed volumes below the waterline that must stay dry. */
export function collectDry(plan) {
  const out = [];
  const lvl = plan.waterLevel;
  const wet = (r) => r.outdoor || r.virtual || (r.tags || []).some((t) => t === 'flooded' || t === 'harbour_water' || t === 'water');
  const covered = new Set();
  for (const b of plan.buildings) {
    if (!(b.underground || b.submerged) || b.minY > lvl + 1) continue;
    const hx = b.size[0] / 2, hz = b.size[1] / 2;
    out.push({ id: b.id, c: [b.center[0], (b.minY - 1 + b.topY) / 2, b.center[1]], h: [hx, (b.topY - b.minY + 1) / 2, hz], yaw: b.yaw || 0, round: b.shape === 'round' });
    covered.add(b.id);
  }
  for (const r of plan.rooms) {
    if (wet(r) || r.y > lvl + 1.5 || covered.has(r.building)) continue;
    const m = 1.0;
    out.push({ id: r.id, c: [r.center[0], r.y + r.height / 2, r.center[1]], h: [r.size[0] / 2 + m, r.height / 2 + m, r.size[1] / 2 + m], yaw: r.yaw || 0, round: r.shape === 'round' });
  }
  for (const s of plan.stairs || []) for (const fl of s.flights || []) {
    const pts = [fl.from, ...(fl.via || []), fl.to].filter((p) => Array.isArray(p) && p.length === 3);
    if (!pts.some((p) => p[1] < lvl + 1)) continue;
    let a = [1e9, 1e9, 1e9], b = [-1e9, -1e9, -1e9];
    for (const p of pts) for (let k = 0; k < 3; k++) { a[k] = Math.min(a[k], p[k]); b[k] = Math.max(b[k], p[k]); }
    const m = (s.width || 2) + 3;
    a = [a[0] - m, a[1] - 1, a[2] - m]; b = [b[0] + m, Math.min(b[1] + 4, lvl + 6), b[2] + m];
    out.push({ id: s.id, c: a.map((v, k) => (v + b[k]) / 2), h: a.map((v, k) => (b[k] - v) / 2), yaw: 0, round: false, stair: true });
  }
  for (const v of out) { v.cos = Math.cos(v.yaw); v.sin = Math.sin(v.yaw); v.crosses = v.c[1] - v.h[1] < lvl + 1.5 && v.c[1] + v.h[1] > lvl - 1.5; }
  return out;
}
export function inDry(v, x, y, z, m = 0) {
  if (Math.abs(y - v.c[1]) > v.h[1] + m) return false;
  const rx = x - v.c[0], rz = z - v.c[2];
  if (v.round) return Math.hypot(rx, rz) < v.h[0] + m;
  return Math.abs(rx * v.cos - rz * v.sin) < v.h[0] + m && Math.abs(rx * v.sin + rz * v.cos) < v.h[2] + m;
}

export function createField(ctx, harbour) {
  const { terrain, gpu, plan } = ctx;
  const { x0, z0, w, h, nx, nz } = FIELD;
  const cx = w / nx, cz = h / nz;
  const bed = new Float32Array(nx * nz), shore = new Float32Array(nx * nz), expo = new Float32Array(nx * nz), trees = new Float32Array(nx * nz);
  const texture = tex(gpu, 'field', nx, nz, 'rgba16float', { usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST });
  const lvl = plan.waterLevel;

  // coarse visibility cells
  const VC = 100, vnx = Math.ceil(w / VC), vnz = Math.ceil(h / VC);
  const cells = [];

  function bake() {
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      const x = x0 + (i + 0.5) * cx, z = z0 + (j + 0.5) * cz, k = j * nx + i;
      const ld = terrain.lakeDistance(x, z);
      let y;
      if (ld > 260 && harbour.sdf(x, z) > 50) y = 40 + ld * 0.05;
      else y = terrain.heightFast(x, z) - lvl;
      if (harbour.sdf(x, z) < 3) y = Math.min(y, -harbour.depth);
      bed[k] = y;
    }
    // chamfer distance transform (distance from land, in water) and inverse
    const dist = (inside) => {
      const D = new Float32Array(nx * nz);
      for (let k = 0; k < D.length; k++) D[k] = inside(bed[k]) ? 1e6 : 0;
      const a = cx, b = Math.hypot(cx, cz);
      for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
        const k = j * nx + i; let d = D[k]; if (d === 0) continue;
        if (i > 0) d = Math.min(d, D[k - 1] + a);
        if (j > 0) { d = Math.min(d, D[k - nx] + a); if (i > 0) d = Math.min(d, D[k - nx - 1] + b); if (i < nx - 1) d = Math.min(d, D[k - nx + 1] + b); }
        D[k] = d;
      }
      for (let j = nz - 1; j >= 0; j--) for (let i = nx - 1; i >= 0; i--) {
        const k = j * nx + i; let d = D[k]; if (d === 0) continue;
        if (i < nx - 1) d = Math.min(d, D[k + 1] + a);
        if (j < nz - 1) { d = Math.min(d, D[k + nx] + a); if (i < nx - 1) d = Math.min(d, D[k + nx + 1] + b); if (i > 0) d = Math.min(d, D[k + nx - 1] + b); }
        D[k] = d;
      }
      return D;
    };
    const dw = dist((y) => y < 0), dland = dist((y) => y >= 0);
    for (let k = 0; k < shore.length; k++) shore[k] = bed[k] < 0 ? Math.min(dw[k] - cx * 0.5, 600) : -Math.min(dland[k] - cx * 0.5, 300);

    // tree proximity: blurred woodland/forest density on land near the shore
    const src = new Float32Array(nx * nz);
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      const k = j * nx + i; if (bed[k] < 0 || shore[k] < -160) continue;
      const x = x0 + (i + 0.5) * cx, z = z0 + (j + 0.5) * cz;
      let t = Math.max(terrain.forestAt(x, z), terrain.woodsAt(x, z, Math.max(bed[k], 16)));
      // scattered lakeside trees near the grounds
      if (x > -620 && x < -240 && z < 200) t = Math.max(t, 0.55);
      src[k] = t;
    }
    const beech = plan.grounds?.beech_tree?.center;
    const blur = (A, r) => {
      const T = new Float32Array(A.length), O = new Float32Array(A.length);
      for (let j = 0; j < nz; j++) { let s = 0; for (let i = -r; i <= r; i++) s += A[j * nx + clamp(i, 0, nx - 1)]; for (let i = 0; i < nx; i++) { T[j * nx + i] = s / (2 * r + 1); s += A[j * nx + Math.min(nx - 1, i + r + 1)] - A[j * nx + Math.max(0, i - r)]; } }
      for (let i = 0; i < nx; i++) { let s = 0; for (let j = -r; j <= r; j++) s += T[clamp(j, 0, nz - 1) * nx + i]; for (let j = 0; j < nz; j++) { O[j * nx + i] = s / (2 * r + 1); s += T[Math.min(nz - 1, j + r + 1) * nx + i] - T[Math.max(0, j - r) * nx + i]; } }
      return O;
    };
    const tb = blur(blur(src, 8), 8);
    // exposure: fraction of open water in a wide neighbourhood
    const open = new Float32Array(nx * nz); for (let k = 0; k < open.length; k++) open[k] = bed[k] < -1 ? 1 : 0;
    const ob = blur(blur(open, 14), 14);
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      const k = j * nx + i, x = x0 + (i + 0.5) * cx, z = z0 + (j + 0.5) * cz;
      let t = saturate(tb[k] * 2.6);
      if (beech) t = Math.max(t, 1 - smoothstep(10, 70, Math.hypot(x - beech[0], z - beech[1])));
      trees[k] = t;
      expo[k] = saturate(0.25 + ob[k] * 1.1) * (1 - harbour.shelter(x, z) * 0.92);
    }
    const data = new Float32Array(nx * nz * 4);
    for (let k = 0; k < nx * nz; k++) { data[k * 4] = clamp(bed[k], -200, 400); data[k * 4 + 1] = shore[k]; data[k * 4 + 2] = expo[k]; data[k * 4 + 3] = trees[k]; }
    gpu.device.queue.writeTexture({ texture }, halfArray(data), { bytesPerRow: nx * 8 }, [nx, nz]);

    cells.length = 0;
    for (let j = 0; j < vnz; j++) for (let i = 0; i < vnx; i++) {
      let wet = 0, n = 0;
      for (let b = 0; b < 8; b++) for (let a = 0; a < 8; a++) { n++; if (sample(bed, x0 + (i + (a + 0.5) / 8) * VC, z0 + (j + (b + 0.5) / 8) * VC) < 1) wet++; }
      if (wet) cells.push({ x: x0 + (i + 0.5) * VC, z: z0 + (j + 0.5) * VC, r: VC * 0.72, cover: wet / n });
    }
  }
  function sample(A, x, z) {
    let fx = (x - x0) / cx - 0.5, fz = (z - z0) / cz - 0.5;
    fx = fx < 0 ? 0 : fx > nx - 1.001 ? nx - 1.001 : fx; fz = fz < 0 ? 0 : fz > nz - 1.001 ? nz - 1.001 : fz;
    const i = fx | 0, j = fz | 0, u = fx - i, v = fz - j, k = j * nx + i;
    return (A[k] * (1 - u) + A[k + 1] * u) * (1 - v) + (A[k + nx] * (1 - u) + A[k + nx + 1] * u) * v;
  }
  bake();
  return {
    texture, view: texture.createView(), cells, bake, bed, shore, expo, trees, ...FIELD,
    bedAt: (x, z) => sample(bed, x, z),
    shoreAt: (x, z) => sample(shore, x, z),
    expoAt: (x, z) => sample(expo, x, z),
    treesAt: (x, z) => sample(trees, x, z),
    inside: (x, z) => x > x0 && z > z0 && x < x0 + w && z < z0 + h,
  };
}
