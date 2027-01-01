// Safety net for the intrusion contract: subtracts interior volumes from generated exterior meshes.
// Volumes are convex polyhedra given as half-spaces (inside when n.p <= d for all planes).

const CELL = 12;
const key = (i, j) => (i + 1024) * 4096 + (j + 1024);

export class Volumes {
  constructor() { this.list = []; this.grid = new Map(); this.stamp = 0; }
  add(planes, min, max, tag) {
    const v = { p: Float64Array.from(planes), n: planes.length / 4, min, max, tag, s: 0 };
    this.list.push(v);
    for (let i = Math.floor(min[0] / CELL); i <= Math.floor(max[0] / CELL); i++) for (let j = Math.floor(min[2] / CELL); j <= Math.floor(max[2] / CELL); j++) {
      const k = key(i, j); let l = this.grid.get(k); if (!l) this.grid.set(k, (l = [])); l.push(v);
    }
    return v;
  }
  /** Oriented box. yaw as in the plan: local +X -> (cos, -sin). */
  box(cx, cz, hx, hz, yaw, y0, y1, tag, extra) {
    const c = Math.cos(yaw), s = Math.sin(yaw), ax = c, az = -s, bx = s, bz = c;
    const da = ax * cx + az * cz, db = bx * cx + bz * cz;
    const P = [ax, 0, az, da + hx, -ax, 0, -az, -da + hx, bx, 0, bz, db + hz, -bx, 0, -bz, -db + hz, 0, 1, 0, y1, 0, -1, 0, -y0];
    if (extra) P.push(...extra);
    const ex = Math.abs(ax) * hx + Math.abs(bx) * hz, ez = Math.abs(az) * hx + Math.abs(bz) * hz;
    return this.add(P, [cx - ex, y0, cz - ez], [cx + ex, y1, cz + ez], tag);
  }
  cyl(cx, cz, r, y0, y1, tag, n = 20) {
    const P = [0, 1, 0, y1, 0, -1, 0, -y0];
    for (let i = 0; i < n; i++) { const a = ((i + 0.5) / n) * Math.PI * 2, x = Math.cos(a), z = Math.sin(a); P.push(x, 0, z, x * cx + z * cz + r); }
    const R = r / Math.cos(Math.PI / n);
    return this.add(P, [cx - R, y0, cz - R], [cx + R, y1, cz + R], tag);
  }
  /** Box along a segment a->b ([x,y,z] at floor level). */
  seg(a, b, hw, h, tag, ext = 0, below = 0) {
    const dx = b[0] - a[0], dz = b[2] - a[2], L = Math.hypot(dx, dz); if (L < 0.05) return null;
    const yaw = Math.atan2(-dz, dx), cx = (a[0] + b[0]) / 2, cz = (a[2] + b[2]) / 2;
    const y0 = Math.min(a[1], b[1]) - below, y1 = Math.max(a[1], b[1]) + h;
    let extra = null;
    const dy = b[1] - a[1];
    if (Math.abs(dy) > 0.2) {
      const ux = dx / L, uz = dz / L, k = dy / L, l = Math.hypot(k, 1), nx = (-k * ux) / l, ny = 1 / l, nz = (-k * uz) / l;
      const d = nx * a[0] + ny * a[1] + nz * a[2];
      extra = [nx, ny, nz, d + h / l, -nx, -ny, -nz, -d + below / l];
    }
    return this.box(cx, cz, L / 2 + ext, hw, yaw, y0, y1, tag, extra);
  }
  inside(x, y, z) {
    const l = this.grid.get(key(Math.floor(x / CELL), Math.floor(z / CELL))); if (!l) return null;
    outer: for (const v of l) {
      if (y < v.min[1] || y > v.max[1] || x < v.min[0] || x > v.max[0] || z < v.min[2] || z > v.max[2]) continue;
      const P = v.p; for (let i = 0; i < P.length; i += 4) if (P[i] * x + P[i + 1] * y + P[i + 2] * z > P[i + 3]) continue outer;
      return v;
    }
    return null;
  }
  query(x0, y0, z0, x1, y1, z1, out) {
    out.length = 0; const st = ++this.stamp;
    const i0 = Math.floor(x0 / CELL), i1 = Math.floor(x1 / CELL), j0 = Math.floor(z0 / CELL), j1 = Math.floor(z1 / CELL);
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
      const l = this.grid.get(key(i, j)); if (!l) continue;
      for (let k = 0; k < l.length; k++) {
        const v = l[k]; if (v.s === st) continue; v.s = st;
        if (v.min[0] > x1 || v.max[0] < x0 || v.min[1] > y1 || v.max[1] < y0 || v.min[2] > z1 || v.max[2] < z0) continue;
        out.push(v);
      }
    }
    return out;
  }
}

/** Build the set of protected interior volumes from the plan. */
export function interiorVolumes(plan, o = {}) {
  const V = new Volumes(), inset = o.inset ?? 0.12;
  // merge stacked rooms sharing a footprint
  const stacks = new Map();
  for (const r of plan.rooms) {
    if (r.virtual || r.outdoor || r.runtime) continue;
    if (r.kind === 'attic') {
      // gabled attic: knee walls of ~1.6 m rising to the ridge
      const hx = r.size[0] / 2 - inset, hz = r.size[1] / 2 - inset, yaw = r.yaw || 0, c = Math.cos(yaw), s = Math.sin(yaw);
      const alongX = hx >= hz, half = alongX ? hz : hx, bx = alongX ? s : c, bz = alongX ? c : -s;
      const knee = 1.8, k = (r.height - knee) / half, l = Math.hypot(k, 1), extra = [];
      for (const sg of [1, -1]) { const nx = (sg * bx * k) / l, ny = 1 / l, nz = (sg * bz * k) / l; extra.push(nx, ny, nz, nx * r.center[0] + ny * (r.y + r.height) + nz * r.center[1]); }
      V.box(r.center[0], r.center[1], hx, hz, yaw, r.y + 0.05, r.y + r.height, r.id, extra);
      continue;
    }
    const k = r.shape + r.center.map((v) => v.toFixed(1)) + r.size.map((v) => v.toFixed(1)) + (r.yaw || 0).toFixed(2);
    if (!stacks.has(k)) stacks.set(k, []); stacks.get(k).push(r);
  }
  for (const list of stacks.values()) {
    list.sort((a, b) => a.y - b.y);
    let cur = null;
    const flush = () => { if (!cur) return; const r = cur.r; if (r.shape === 'round') V.cyl(r.center[0], r.center[1], r.radius - inset - 0.1, cur.y0, cur.y1, r.id); else V.box(r.center[0], r.center[1], r.size[0] / 2 - inset, r.size[1] / 2 - inset, r.yaw || 0, cur.y0, cur.y1, r.id); };
    for (const r of list) {
      if (cur && r.y - cur.y1 < 1.2) cur.y1 = Math.max(cur.y1, r.y + r.height - 0.05);
      else { flush(); cur = { r, y0: r.y + 0.05, y1: r.y + r.height - 0.05 }; }
    }
    flush();
  }
  return V;
}

/** Harbour tunnel, basin and passage as protected volumes. */
export function harbourVolumes(plan, V = new Volumes()) {
  const H = plan.harbour; if (!H) return V;
  const T = H.tunnel.path;
  for (let i = 1; i < T.length; i++) V.seg(T[i - 1], T[i], H.tunnel.width / 2 + 2.5, H.tunnel.height + 4, 'harbour', 6, 8);
  const B = H.basin; V.box(B.center[0], B.center[1], B.size[0] / 2 + 6, B.size[1] / 2 + 6, B.yaw, B.floorY - 4, B.ceilY + 8, 'harbour');
  const P = H.passage.path;
  for (let i = 1; i < P.length; i++) V.seg(P[i - 1], P[i], H.passage.width / 2 + 1.2, H.passage.height + 1.5, 'harbour', 3, 1.5);
  return V;
}

// ---------------------------------------------------------------- clipping
const mix8 = (a, b, t) => {
  let o = 0;
  for (let s = 0; s < 32; s += 8) { const x = (a >>> s) & 255, y = (b >>> s) & 255; o |= Math.round(x + (y - x) * t) << s; }
  return o >>> 0;
};

let pool = [], used = 0;
function scratch() { let s = pool[used]; if (!s) { const buf = new ArrayBuffer(64); s = pool[used] = { F: new Float32Array(buf), U: new Uint32Array(buf), i: -1 }; } used++; s.i = -1; return s; }
function lerpV(A, B, t) {
  const { F, U } = scratch(), a = A.F, b = B.F;
  for (let i = 0; i < 3; i++) F[i] = a[i] + (b[i] - a[i]) * t;
  U[3] = A.U[3];
  let nx = a[4] + (b[4] - a[4]) * t, ny = a[5] + (b[5] - a[5]) * t, nz = a[6] + (b[6] - a[6]) * t; const l = Math.hypot(nx, ny, nz) || 1;
  F[4] = nx / l; F[5] = ny / l; F[6] = nz / l;
  U[7] = A.U[7] === B.U[7] ? A.U[7] : mix8(A.U[7], B.U[7], t);
  F[8] = a[8] + (b[8] - a[8]) * t; F[9] = a[9] + (b[9] - a[9]) * t;
  U[10] = A.U[10] === B.U[10] ? A.U[10] : mix8(A.U[10], B.U[10], t);
  U[11] = A.U[11]; U[12] = A.U[12]; U[13] = A.U[13];
  F[14] = a[14] === b[14] ? a[14] : a[14] + (b[14] - a[14]) * t; F[15] = a[15] === b[15] ? a[15] : a[15] + (b[15] - a[15]) * t;
  return pool[used - 1];
}

/** Remove the part of convex polygon `poly` inside volume v. Returns list of outside polygons, or null if untouched. */
function subtract(poly, v) {
  const P = v.p, n = poly.length;
  let any = false;
  for (let i = 0; i < P.length; i += 4) {
    let out = 0;
    for (let k = 0; k < n; k++) { const F = poly[k].F; if (P[i] * F[0] + P[i + 1] * F[1] + P[i + 2] * F[2] - P[i + 3] > -1e-4) out++; }
    if (out === n) return null;
    if (out) any = true;
  }
  if (!any) return [];
  const res = []; let cur = poly;
  for (let i = 0; i < P.length && cur.length >= 3; i += 4) {
    const m = cur.length, D = new Array(m); let out = 0;
    for (let k = 0; k < m; k++) { const F = cur[k].F; D[k] = P[i] * F[0] + P[i + 1] * F[1] + P[i + 2] * F[2] - P[i + 3]; if (D[k] > 1e-4) out++; }
    if (!out) continue;
    const O = [], I = [];
    for (let k = 0; k < m; k++) {
      const k2 = (k + 1) % m, a = cur[k], b = cur[k2], da = D[k], db = D[k2];
      if (da > 1e-4) O.push(a); else I.push(a);
      if ((da > 1e-4) !== (db > 1e-4)) { const q = lerpV(a, b, Math.min(1, Math.max(0, da / (da - db)))); O.push(q); I.push(q); }
    }
    if (O.length >= 3) res.push(O);
    cur = I;
  }
  return res;
}

/** Subtract all volumes from Geo g in place. Returns number of affected triangles. */
export function clipGeo(g, V, o = {}) {
  if (!g.ni) return 0;
  let F = g.F;
  let x0 = 1e9, y0 = 1e9, z0 = 1e9, x1 = -1e9, y1 = -1e9, z1 = -1e9;
  for (let i = 0; i < g.nv; i++) { const q = i << 4, x = F[q], y = F[q + 1], z = F[q + 2]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; if (z < z0) z0 = z; if (z > z1) z1 = z; }
  const all = V.query(x0, y0, z0, x1, y1, z1, []); if (!all.length) return 0;
  // local broad-phase grid restricted to the overlap region
  let gx0 = 1e9, gy0 = 1e9, gz0 = 1e9, gx1 = -1e9, gy1 = -1e9, gz1 = -1e9;
  for (const v of all) { gx0 = Math.min(gx0, v.min[0]); gy0 = Math.min(gy0, v.min[1]); gz0 = Math.min(gz0, v.min[2]); gx1 = Math.max(gx1, v.max[0]); gy1 = Math.max(gy1, v.max[1]); gz1 = Math.max(gz1, v.max[2]); }
  if (!(x1 >= x0) || !isFinite(x1 - x0 + (y1 - y0) + (z1 - z0))) return 0;
  gx0 = Math.max(gx0, x0); gy0 = Math.max(gy0, y0); gz0 = Math.max(gz0, z0); gx1 = Math.min(gx1, x1); gy1 = Math.min(gy1, y1); gz1 = Math.min(gz1, z1);
  const cs = Math.max(4, (gx1 - gx0) / 64, (gz1 - gz0) / 64, (gy1 - gy0) / 64), inv = 1 / cs;
  const nx = Math.floor((gx1 - gx0) * inv) + 1, ny = Math.floor((gy1 - gy0) * inv) + 1, nz = Math.floor((gz1 - gz0) * inv) + 1;
  const grid = new Array(nx * ny * nz);
  const cl = (v, n) => (v < 0 ? 0 : v >= n ? n - 1 : v);
  for (const v of all) {
    const i0 = cl(Math.floor((v.min[0] - gx0) * inv), nx), i1 = cl(Math.floor((v.max[0] - gx0) * inv), nx), j0 = cl(Math.floor((v.min[1] - gy0) * inv), ny), j1 = cl(Math.floor((v.max[1] - gy0) * inv), ny), k0 = cl(Math.floor((v.min[2] - gz0) * inv), nz), k1 = cl(Math.floor((v.max[2] - gz0) * inv), nz);
    for (let j = j0; j <= j1; j++) for (let k = k0; k <= k1; k++) for (let i = i0; i <= i1; i++) { const q = (j * nz + k) * nx + i; (grid[q] || (grid[q] = [])).push(v); }
  }
  const I = g.I, ni = g.ni, out = new Uint32Array(ni); let no = 0;
  const extra = [], cand = []; let hit = 0, stamp = V.stamp + 1;
  const getV = (i) => { const s = scratch(); s.U.set(g.U.subarray(i * 16, i * 16 + 16)); s.i = i; return s; };
  const coarse = !!o.coarse;
  const emit = (q) => { if (q.i >= 0) return q.i; if (g.nv >= g.cap) g._alloc(g.cap * 2); g.U.set(q.U, g.nv * 16); return (q.i = g.nv++); };
  const skip = o.skip;
  for (let t = 0; t < ni; t += 3) {
    const ia = I[t], ib = I[t + 1], ic = I[t + 2], a = ia << 4, b = ib << 4, c = ic << 4;
    F = g.F;
    const ax = F[a], ay = F[a + 1], az = F[a + 2], bx = F[b], by = F[b + 1], bz = F[b + 2], cx = F[c], cy = F[c + 1], cz = F[c + 2];
    const ty0 = Math.min(ay, by, cy), ty1 = Math.max(ay, by, cy);
    let polys = null;
    if (ty1 > gy0 && ty0 < gy1 && ty1 - ty0 < 1e4) {
      const tx0 = Math.min(ax, bx, cx), tx1 = Math.max(ax, bx, cx), tz0 = Math.min(az, bz, cz), tz1 = Math.max(az, bz, cz);
      if (tx1 > gx0 && tx0 < gx1 && tz1 > gz0 && tz0 < gz1) {
        const i0 = cl(Math.floor((tx0 - gx0) * inv), nx), i1 = cl(Math.floor((tx1 - gx0) * inv), nx), j0 = cl(Math.floor((ty0 - gy0) * inv), ny), j1 = cl(Math.floor((ty1 - gy0) * inv), ny), k0 = cl(Math.floor((tz0 - gz0) * inv), nz), k1 = cl(Math.floor((tz1 - gz0) * inv), nz);
        cand.length = 0; stamp++;
        for (let j = j0; j <= j1; j++) for (let k = k0; k <= k1; k++) for (let i = i0; i <= i1; i++) {
          const l = grid[(j * nz + k) * nx + i]; if (!l) continue;
          for (let m = 0; m < l.length; m++) {
            const v = l[m]; if (v.s === stamp) continue; v.s = stamp;
            if (v.min[0] > tx1 || v.max[0] < tx0 || v.min[1] > ty1 || v.max[1] < ty0 || v.min[2] > tz1 || v.max[2] < tz0) continue;
            const P = v.p; let rej = false;
            for (let e = 0; e < P.length; e += 4) { const px = P[e], py = P[e + 1], pz = P[e + 2], d = P[e + 3] - 1e-4; if (px * ax + py * ay + pz * az > d && px * bx + py * by + pz * bz > d && px * cx + py * cy + pz * cz > d) { rej = true; break; } }
            if (!rej) cand.push(v);
          }
        }
        if (cand.length && coarse) { if (V.inside((ax + bx + cx) / 3, (ay + by + cy) / 3, (az + bz + cz) / 3)) { hit++; continue; } }
        else if (cand.length && !(skip && skip(g.U[a + 3] & 0xffff))) {
          used = 0;
          for (const v of cand) {
            if (!polys) { const r = subtract([getV(ia), getV(ib), getV(ic)], v); if (r) { polys = r; if (o.onHit) o.onHit(v, g.U[a + 3] & 0xffff); } }
            else { const next = []; for (const p of polys) { const r = subtract(p, v); if (r) next.push(...r); else next.push(p); } polys = next; }
            if (polys && (!polys.length || polys.length > 48)) break;
          }
        }
      }
    }
    if (polys) { hit++; for (const p of polys) { const q0 = emit(p[0]); for (let k = 1; k < p.length - 1; k++) extra.push(q0, emit(p[k]), emit(p[k + 1])); } }
    else { out[no++] = ia; out[no++] = ib; out[no++] = ic; }
  }
  V.stamp = stamp + 1;
  if (!hit) return 0;
  const N = new Uint32Array(no + extra.length + 1024);
  N.set(out.subarray(0, no)); N.set(extra, no);
  g.I = N; g.ni = no + extra.length;
  return hit;
}
