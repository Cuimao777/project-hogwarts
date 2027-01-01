// 2D helpers for the master plan. Points are [x, z]. Yaw follows m4.compose: local +X -> (cos, -sin), local +Z -> (sin, cos).

export const rot = (x, z, yaw) => { const c = Math.cos(yaw), s = Math.sin(yaw); return [x * c + z * s, -x * s + z * c]; };
export const toWorld = (o, lx, lz) => { const r = rot(lx, lz, o.yaw || 0); return [o.center[0] + r[0], o.center[1] + r[1]]; };
export const toLocal = (o, x, z) => rot(x - o.center[0], z - o.center[1], -(o.yaw || 0));
/** Yaw that turns local +Z toward direction (dx,dz). */
export const yawTo = (dx, dz) => Math.atan2(dx, dz);
/** Yaw that turns local +X along direction (dx,dz). */
export const yawAlongX = (dx, dz) => Math.atan2(-dz, dx);

export function rectPoly(center, size, yaw = 0) {
  const o = { center, yaw }, hx = size[0] / 2, hz = size[1] / 2;
  return [[-hx, -hz], [hx, -hz], [hx, hz], [-hx, hz]].map(([x, z]) => toWorld(o, x, z));
}
export function circlePoly(center, r, n = 16, phase = 0) {
  return Array.from({ length: n }, (_, i) => { const a = phase + (i / n) * Math.PI * 2; return [center[0] + Math.cos(a) * r, center[1] + Math.sin(a) * r]; });
}

export function pointInPoly(x, z, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j];
    if ((a[1] > z) !== (b[1] > z) && x < ((b[0] - a[0]) * (z - a[1])) / (b[1] - a[1]) + a[0]) inside = !inside;
  }
  return inside;
}

export function segDist(x, z, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az, l = dx * dx + dz * dz;
  let t = l > 0 ? ((x - ax) * dx + (z - az) * dz) / l : 0; t = t < 0 ? 0 : t > 1 ? 1 : t;
  return Math.hypot(x - ax - dx * t, z - az - dz * t);
}

/** Signed distance to polygon: negative inside. */
export function polySDF(x, z, poly) {
  let d = Infinity, inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[j], b = poly[i];
    const dx = b[0] - a[0], dz = b[1] - a[1], l = dx * dx + dz * dz;
    let t = l > 0 ? ((x - a[0]) * dx + (z - a[1]) * dz) / l : 0; t = t < 0 ? 0 : t > 1 ? 1 : t;
    const ex = x - a[0] - dx * t, ez = z - a[1] - dz * t, q = ex * ex + ez * ez;
    if (q < d) d = q;
    if ((a[1] > z) !== (b[1] > z) && x < ((b[0] - a[0]) * (z - a[1])) / (b[1] - a[1]) + a[0]) inside = !inside;
  }
  d = Math.sqrt(d);
  return inside ? -d : d;
}

/** polySDF for many queries on one fixed polygon: same arithmetic and result, skipping runs of edges that cannot be nearest. */
export function polySDFIndex(poly, K = 8) {
  const n = poly.length, E = new Float64Array(n * 6), G = Math.ceil(n / K), B = new Float64Array(G * 4);
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const a = poly[j], b = poly[i], o = i * 6, dx = b[0] - a[0], dz = b[1] - a[1];
    E[o] = a[0]; E[o + 1] = a[1]; E[o + 2] = b[0]; E[o + 3] = b[1]; E[o + 4] = dx; E[o + 5] = dz;
  }
  for (let g = 0; g < G; g++) {
    let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
    for (let i = g * K; i < Math.min(n, g * K + K); i++) for (let s = 0; s < 4; s += 2) {
      const x = E[i * 6 + s], z = E[i * 6 + s + 1];
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (z < z0) z0 = z; if (z > z1) z1 = z;
    }
    B[g * 4] = x0; B[g * 4 + 1] = z0; B[g * 4 + 2] = x1; B[g * 4 + 3] = z1;
  }
  let hint = 0;
  return (x, z) => {
    let d = Infinity, inside = false, best = hint;
    for (let c = -1; c < G; c++) {
      const g = c < 0 ? hint : c;
      if (c === hint) continue;
      const o4 = g * 4, x0 = B[o4], z0 = B[o4 + 1], x1 = B[o4 + 2], z1 = B[o4 + 3];
      const bx = x < x0 ? x0 - x : x > x1 ? x - x1 : 0, bz = z < z0 ? z0 - z : z > z1 ? z - z1 : 0;
      const near = (bx * bx + bz * bz) * 0.999999 - 1e-9 < d, cross = z >= z0 && z <= z1 && x <= x1;
      if (!near && !cross) continue;
      for (let i = g * K, e = Math.min(n, i + K); i < e; i++) {
        const o = i * 6, ax = E[o], az = E[o + 1], cx = E[o + 2], cz = E[o + 3], dx = E[o + 4], dz = E[o + 5];
        if (near) {
          const l = dx * dx + dz * dz;
          let t = l > 0 ? ((x - ax) * dx + (z - az) * dz) / l : 0; t = t < 0 ? 0 : t > 1 ? 1 : t;
          const ex = x - ax - dx * t, ez = z - az - dz * t, q = ex * ex + ez * ez;
          if (q < d) { d = q; best = g; }
        }
        if (cross && (az > z) !== (cz > z) && x < ((cx - ax) * (z - az)) / (cz - az) + ax) inside = !inside;
      }
    }
    hint = best;
    d = Math.sqrt(d);
    return inside ? -d : d;
  };
}

/** Nearest point on polyline. pts may be [x,z] or [x,y,z] (pass stride3=true). Returns {d, t (0..1 along), i, u, s (arc length)}. */
export function polylineNearest(x, z, pts, out = {}) {
  const k = pts[0].length === 3 ? 2 : 1;
  let best = Infinity, acc = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const ax = pts[i][0], az = pts[i][k], dx = pts[i + 1][0] - ax, dz = pts[i + 1][k] - az, l2 = dx * dx + dz * dz, l = Math.sqrt(l2);
    let t = l2 > 0 ? ((x - ax) * dx + (z - az) * dz) / l2 : 0; t = t < 0 ? 0 : t > 1 ? 1 : t;
    const ex = x - ax - dx * t, ez = z - az - dz * t;
    if (ex * ex + ez * ez > best * best * 1.000001 + 1e-12) { acc += l; continue; }
    const d = Math.hypot(ex, ez);
    if (d < best) { best = d; out.d = d; out.i = i; out.u = t; out.s = acc + l * t; out.x = ax + dx * t; out.z = az + dz * t; out.side = Math.sign(dx * (z - az) - dz * (x - ax)); }
    acc += l;
  }
  out.total = acc; out.t = acc ? out.s / acc : 0;
  return out;
}

export function polyBounds(poly) {
  let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
  for (const p of poly) { const x = p[0], z = p[p.length - 1]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (z < z0) z0 = z; if (z > z1) z1 = z; }
  return [x0, z0, x1, z1];
}
export function centroid(poly) { let x = 0, z = 0; for (const p of poly) { x += p[0]; z += p[1]; } return [x / poly.length, z / poly.length]; }

/** Signed distance to a shape {shape, center, size, radius, yaw}. */
export function shapeSDF(o, x, z) {
  const dx = x - o.center[0], dz = z - o.center[1];
  if (o.shape === 'round') return Math.hypot(dx, dz) - o.radius;
  if (o.shape === 'poly') return polySDF(x, z, o.footprint);
  const c = o._c ?? Math.cos(o.yaw || 0), s = o._s ?? Math.sin(o.yaw || 0);
  const lx = Math.abs(dx * c - dz * s) - o.size[0] / 2, lz = Math.abs(dx * s + dz * c) - o.size[1] / 2;
  const ox = Math.max(lx, 0), oz = Math.max(lz, 0);
  return Math.hypot(ox, oz) + Math.min(Math.max(lx, lz), 0);
}

/** Resample a polyline with Catmull-Rom smoothing. */
export function smoothPath(pts, step = 10, closed = false) {
  const n = pts.length, out = [];
  const P = (i) => pts[closed ? ((i % n) + n) % n : Math.max(0, Math.min(n - 1, i))];
  const segs = closed ? n : n - 1;
  for (let i = 0; i < segs; i++) {
    const p0 = P(i - 1), p1 = P(i), p2 = P(i + 1), p3 = P(i + 2);
    const len = Math.hypot(p2[0] - p1[0], p2[p2.length - 1] - p1[p1.length - 1]);
    const m = Math.max(1, Math.ceil(len / step));
    for (let j = 0; j < m; j++) {
      const u = j / m;
      out.push(p1.map((_, k) => 0.5 * (2 * p1[k] + (p2[k] - p0[k]) * u + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * u * u + (3 * p1[k] - p0[k] - 3 * p2[k] + p3[k]) * u * u * u)));
    }
  }
  if (!closed) out.push(pts[n - 1].slice());
  return out;
}
