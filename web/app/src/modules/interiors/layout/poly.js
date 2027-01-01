// 2D convex polygon helpers. Points are [x, z]. Polygons are kept counter-clockwise in (x,z) (positive shoelace area).

export const area = (p) => { let a = 0; for (let i = 0, n = p.length; i < n; i++) { const u = p[i], v = p[(i + 1) % n]; a += u[0] * v[1] - v[0] * u[1]; } return a / 2; };
export const ccw = (p) => (area(p) < 0 ? p.slice().reverse() : p);
export const centroid = (p) => { let x = 0, z = 0; for (const q of p) { x += q[0]; z += q[1]; } return [x / p.length, z / p.length]; };
export const bounds = (p) => { let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity; for (const q of p) { if (q[0] < a) a = q[0]; if (q[1] < b) b = q[1]; if (q[0] > c) c = q[0]; if (q[1] > d) d = q[1]; } return [a, b, c, d]; };
export const overlapB = (a, b, m = 0) => a[0] < b[2] + m && b[0] < a[2] + m && a[1] < b[3] + m && b[1] < a[3] + m;

export function makeFrame(x, z, yaw = 0) {
  const c = Math.cos(yaw), s = Math.sin(yaw);
  return { x, z, yaw, c, s,
    w(lx, lz) { return [x + lx * c + lz * s, z - lx * s + lz * c]; },
    l(wx, wz) { const dx = wx - x, dz = wz - z; return [dx * c - dz * s, dx * s + dz * c]; },
    wd(lx, lz) { return [lx * c + lz * s, -lx * s + lz * c]; },
    ld(wx, wz) { return [wx * c - wz * s, wx * s + wz * c]; },
  };
}
export const rectPoly = (F, x0, z0, x1, z1) => ccw([F.w(x0, z0), F.w(x1, z0), F.w(x1, z1), F.w(x0, z1)]);
export const circlePoly = (cx, cz, r, n = 24, ph = 0) => ccw(Array.from({ length: n }, (_, i) => { const a = ph + (i / n) * Math.PI * 2; return [cx + Math.cos(a) * r, cz + Math.sin(a) * r]; }));
/** Oriented box polygon along segment a->b with half width hw, extended by e0/e1. */
export function segPoly(a, b, hw, e0 = 0, e1 = e0) {
  let dx = b[0] - a[0], dz = b[1] - a[1]; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
  const nx = -dz * hw, nz = dx * hw, ax = a[0] - dx * e0, az = a[1] - dz * e0, bx = b[0] + dx * e1, bz = b[1] + dz * e1;
  return ccw([[ax + nx, az + nz], [bx + nx, bz + nz], [bx - nx, bz - nz], [ax - nx, az - nz]]);
}

/** Keep the part of poly where nx*x+nz*z <= d. */
export function clipHalf(p, nx, nz, d) {
  const out = [], n = p.length;
  for (let i = 0; i < n; i++) {
    const a = p[i], b = p[(i + 1) % n], da = nx * a[0] + nz * a[1] - d, db = nx * b[0] + nz * b[1] - d;
    if (da <= 0) out.push(a);
    if ((da < 0 && db > 0) || (da > 0 && db < 0)) { const t = da / (da - db); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); }
  }
  return out.length >= 3 ? out : null;
}
const edgeN = (a, b) => { const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1; const nx = dz / l, nz = -dx / l; return [nx, nz, nx * a[0] + nz * a[1]]; }; // outward for ccw

export function intersect(p, q) {
  let r = p;
  for (let i = 0; i < q.length && r; i++) { const [nx, nz, d] = edgeN(q[i], q[(i + 1) % q.length]); r = clipHalf(r, nx, nz, d); }
  return r && area(r) > 1e-6 ? r : null;
}
/** p minus convex q -> list of convex pieces. */
export function subtract(p, q) {
  const I = intersect(p, q);
  if (!I || area(I) < 1e-4) return [p];
  const out = []; let rest = p;
  // process longest edges of q first for cleaner pieces
  const E = q.map((a, i) => { const b = q[(i + 1) % q.length]; return [...edgeN(a, b), Math.hypot(b[0] - a[0], b[1] - a[1])]; });
  if (q.length === 4) E.sort((a, b) => b[3] - a[3]);
  for (const [nx, nz, d] of E) {
    if (!rest) break;
    const o = clipHalf(rest, -nx, -nz, -d);
    if (o && area(o) > 1e-3) out.push(o);
    rest = clipHalf(rest, nx, nz, d);
  }
  return out;
}
export const subtractAll = (pieces, q) => { const qb = bounds(q); const out = []; for (const p of pieces) { if (!overlapB(bounds(p), qb)) out.push(p); else out.push(...subtract(p, q)); } return out; };
export const totalArea = (ps) => ps.reduce((s, p) => s + area(p), 0);

/** Signed distance to convex polygon (negative inside). */
export function sdf(p, x, z) {
  let m = -Infinity, out = 0;
  for (let i = 0, n = p.length; i < n; i++) {
    const a = p[i], b = p[(i + 1) % n], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1;
    const d = ((x - a[0]) * dz - (z - a[1]) * dx) / l;
    if (d > m) m = d;
  }
  if (m <= 0) return m;
  let best = Infinity;
  for (let i = 0, n = p.length; i < n; i++) best = Math.min(best, segDist(x, z, p[i], p[(i + 1) % n]));
  return best;
}
export function inside(p, x, z, eps = 0) {
  for (let i = 0, n = p.length; i < n; i++) { const a = p[i], b = p[(i + 1) % n], dx = b[0] - a[0], dz = b[1] - a[1]; const c = (x - a[0]) * dz - (z - a[1]) * dx; if (c > 0 && c > eps * Math.hypot(dx, dz)) return false; }
  return true;
}
export function segDist(x, z, a, b) {
  const dx = b[0] - a[0], dz = b[1] - a[1], l = dx * dx + dz * dz;
  let t = l > 0 ? ((x - a[0]) * dx + (z - a[1]) * dz) / l : 0; t = t < 0 ? 0 : t > 1 ? 1 : t;
  return Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t);
}
export function closestOnSeg(x, z, a, b) {
  const dx = b[0] - a[0], dz = b[1] - a[1], l = dx * dx + dz * dz;
  let t = l > 0 ? ((x - a[0]) * dx + (z - a[1]) * dz) / l : 0; t = t < 0 ? 0 : t > 1 ? 1 : t;
  return [a[0] + dx * t, a[1] + dz * t, t];
}
/** Expand convex polygon by d (mitred). */
export function expand(p, d) {
  if (!d) return p;
  const n = p.length, E = p.map((a, i) => edgeN(a, p[(i + 1) % n])), out = [];
  for (let i = 0; i < n; i++) {
    const A = E[(i + n - 1) % n], B = E[i], da = A[2] + d, db = B[2] + d, det = A[0] * B[1] - A[1] * B[0];
    if (Math.abs(det) < 1e-9) { out.push([p[i][0] + B[0] * d, p[i][1] + B[1] * d]); continue; }
    out.push([(da * B[1] - db * A[1]) / det, (A[0] * db - B[0] * da) / det]);
  }
  return out;
}
export const piecesInside = (ps, x, z, eps = 0) => { for (const p of ps) if (inside(p, x, z, eps)) return true; return false; };

/** Boundary segments of a union of convex pieces: [{a,b,n(inward),len}]. */
export function boundary(pieces) {
  const segs = [];
  const B = pieces.map(bounds);
  pieces.forEach((p, pi) => {
    for (let i = 0; i < p.length; i++) {
      const a = p[i], b = p[(i + 1) % p.length], dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz);
      if (L < 1e-4) continue;
      const ux = dx / L, uz = dz / L, ox = uz, oz = -ux;
      // collect split parameters from other pieces' vertices near this edge
      let ts = [0, L];
      if (pieces.length > 1) {
        const eb = [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1])];
        pieces.forEach((q, qi) => {
          if (qi === pi || !overlapB(eb, B[qi], 0.05)) return;
          for (let k = 0; k < q.length; k++) {
            const v = q[k], w = q[(k + 1) % q.length];
            const t = (v[0] - a[0]) * ux + (v[1] - a[1]) * uz;
            if (t > 1e-3 && t < L - 1e-3 && Math.abs((v[0] - a[0]) * ox + (v[1] - a[1]) * oz) < 0.05) ts.push(t);
            const ex = w[0] - v[0], ez = w[1] - v[1], den = ux * ez - uz * ex;
            if (Math.abs(den) > 1e-9) { const tt = ((v[0] - a[0]) * ez - (v[1] - a[1]) * ex) / den, s = ((v[0] - a[0]) * uz - (v[1] - a[1]) * ux) / den; if (tt > 1e-3 && tt < L - 1e-3 && s > -1e-6 && s < 1 + 1e-6) ts.push(tt); }
          }
        });
        ts.sort((m, n) => m - n);
      }
      let run = null;
      for (let k = 0; k < ts.length - 1; k++) {
        const t0 = ts[k], t1 = ts[k + 1]; if (t1 - t0 < 1e-4) continue;
        const tm = (t0 + t1) / 2, mx = a[0] + ux * tm + ox * 0.02, mz = a[1] + uz * tm + oz * 0.02;
        let covered = false;
        for (let qi = 0; qi < pieces.length; qi++) if (qi !== pi && mx > B[qi][0] - 0.01 && mx < B[qi][2] + 0.01 && mz > B[qi][1] - 0.01 && mz < B[qi][3] + 0.01 && inside(pieces[qi], mx, mz)) { covered = true; break; }
        if (!covered) { if (run && Math.abs(run[1] - t0) < 1e-3) run[1] = t1; else { if (run) segs.push(mk(run)); run = [t0, t1]; } }
      }
      if (run) segs.push(mk(run));
      function mk([t0, t1]) { return { a: [a[0] + ux * t0, a[1] + uz * t0], b: [a[0] + ux * t1, a[1] + uz * t1], d: [ux, uz], n: [-ox, -oz], len: t1 - t0 }; }
    }
  });
  // merge collinear consecutive segments
  let merged = true;
  while (merged && segs.length > 1) {
    merged = false;
    outer: for (let i = 0; i < segs.length; i++) for (let j = 0; j < segs.length; j++) {
      if (i === j) continue; const s = segs[i], t = segs[j];
      if (Math.abs(s.b[0] - t.a[0]) < 2e-3 && Math.abs(s.b[1] - t.a[1]) < 2e-3 && s.d[0] * t.d[0] + s.d[1] * t.d[1] > 0.9999) { s.b = t.b; s.len += t.len; segs.splice(j, 1); merged = true; break outer; }
    }
  }
  return segs;
}

/** Group pieces into connected components. */
export function components(pieces) {
  const n = pieces.length, seen = new Array(n).fill(false), out = [];
  const touch = (p, q) => {
    for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 0.05) continue;
      const ox = (b[1] - a[1]) / L, oz = -(b[0] - a[0]) / L;
      for (let k = 1; k < 8; k++) { const t = k / 8; if (inside(q, a[0] + (b[0] - a[0]) * t + ox * 0.03, a[1] + (b[1] - a[1]) * t + oz * 0.03)) return true; } }
    const c = centroid(p); return inside(q, c[0], c[1]);
  };
  const B = pieces.map(bounds);
  for (let i = 0; i < n; i++) {
    if (seen[i]) continue; seen[i] = true; const comp = [pieces[i]], st = [i];
    while (st.length) { const k = st.pop(); for (let j = 0; j < n; j++) if (!seen[j] && overlapB(B[k], B[j], 0.05) && (touch(pieces[k], pieces[j]) || touch(pieces[j], pieces[k]))) { seen[j] = true; comp.push(pieces[j]); st.push(j); } }
    out.push(comp);
  }
  return out.sort((a, b) => totalArea(b) - totalArea(a));
}

/** Segment intersection params: returns t along a->b where it crosses c->d, or -1. */
export function segX(a, b, c, d) {
  const rx = b[0] - a[0], rz = b[1] - a[1], sx = d[0] - c[0], sz = d[1] - c[1], den = rx * sz - rz * sx;
  if (Math.abs(den) < 1e-12) return -1;
  const t = ((c[0] - a[0]) * sz - (c[1] - a[1]) * sx) / den, u = ((c[0] - a[0]) * rz - (c[1] - a[1]) * rx) / den;
  return t >= -1e-9 && t <= 1 + 1e-9 && u >= -1e-9 && u <= 1 + 1e-9 ? t : -1;
}

/** Largest axis-aligned rectangle (in frame F) of free cells. free(lx,lz)->bool. Returns [x0,z0,x1,z1]. */
export function largestRect(x0, z0, x1, z1, cell, free) {
  const nx = Math.max(1, Math.round((x1 - x0) / cell)), nz = Math.max(1, Math.round((z1 - z0) / cell)), cx = (x1 - x0) / nx, cz = (z1 - z0) / nz;
  const H = new Int32Array(nx); let best = 0, R = [x0, z0, x0, z0];
  for (let j = 0; j < nz; j++) {
    for (let i = 0; i < nx; i++) H[i] = free(x0 + (i + 0.5) * cx, z0 + (j + 0.5) * cz) ? H[i] + 1 : 0;
    for (let i = 0; i < nx; i++) {
      if (!H[i]) continue; let h = H[i];
      for (let k = i; k < nx && H[k]; k++) { h = Math.min(h, H[k]); const A = h * (k - i + 1); if (A > best) { best = A; R = [x0 + i * cx, z0 + (j + 1 - h) * cz, x0 + (k + 1) * cx, z0 + (j + 1) * cz]; } }
    }
  }
  return R;
}

/** Decompose a set of convex pieces into oriented rectangles in frame F (greedy merge on a raster). */
export function rasterRects(F, pieces, holes, cell = 0.5) {
  const loc = pieces.map((p) => p.map((q) => F.l(q[0], q[1])));
  const hl = (holes || []).map((p) => p.map((q) => F.l(q[0], q[1])));
  let b = [Infinity, Infinity, -Infinity, -Infinity];
  for (const p of loc) { const q = bounds(p); b = [Math.min(b[0], q[0]), Math.min(b[1], q[1]), Math.max(b[2], q[0]), Math.max(b[3], q[1])]; }
  const nx = Math.max(1, Math.ceil((b[2] - b[0]) / cell)), nz = Math.max(1, Math.ceil((b[3] - b[1]) / cell)), cx = (b[2] - b[0]) / nx, cz = (b[3] - b[1]) / nz;
  const G = new Uint8Array(nx * nz);
  const pb = loc.map(bounds), hb = hl.map(bounds);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const x = b[0] + (i + 0.5) * cx, z = b[1] + (j + 0.5) * cz; let on = 0;
    for (let k = 0; k < loc.length; k++) { const q = pb[k]; if (x >= q[0] && x <= q[2] && z >= q[1] && z <= q[3] && inside(loc[k], x, z, 1e-6)) { on = 1; break; } }
    if (on) for (let k = 0; k < hl.length; k++) { const q = hb[k]; if (x >= q[0] && x <= q[2] && z >= q[1] && z <= q[3] && inside(hl[k], x, z)) { on = 0; break; } }
    G[j * nx + i] = on;
  }
  const out = [];
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    if (!G[j * nx + i]) continue;
    let w = 1; while (i + w < nx && G[j * nx + i + w]) w++;
    let h = 1; outer: while (j + h < nz) { for (let k = 0; k < w; k++) if (!G[(j + h) * nx + i + k]) break outer; h++; }
    for (let v = 0; v < h; v++) G.fill(0, (j + v) * nx + i, (j + v) * nx + i + w);
    out.push([b[0] + i * cx, b[1] + j * cz, b[0] + (i + w) * cx, b[1] + (j + h) * cz]);
  }
  return out;
}
