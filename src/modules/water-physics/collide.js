// Narrow-phase collision for the rigid-body world.
// Every generator pushes contacts { px,py,pz, nx,ny,nz, d } where n points from B toward A (A is pushed along +n).

export const SPHERE = 0, BOX = 1, CAPSULE = 2, CYL = 3, RAMP = 4;

// Shape record used by the narrow phase:
// { type, x,y,z, R: Float64Array(9) row-major (world = R * local), hx,hy,hz, r, hh }

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

function push(out, px, py, pz, nx, ny, nz, d) { out.push({ px, py, pz, nx, ny, nz, d }); }

// ---- helpers on R ----
const wx = (R, x, y, z) => R[0] * x + R[1] * y + R[2] * z;
const wy = (R, x, y, z) => R[3] * x + R[4] * y + R[5] * z;
const wz = (R, x, y, z) => R[6] * x + R[7] * y + R[8] * z;
const lx = (R, x, y, z) => R[0] * x + R[3] * y + R[6] * z;
const ly = (R, x, y, z) => R[1] * x + R[4] * y + R[7] * z;
const lz = (R, x, y, z) => R[2] * x + R[5] * y + R[8] * z;

function flip(out, from) { for (let i = from; i < out.length; i++) { const c = out[i]; c.nx = -c.nx; c.ny = -c.ny; c.nz = -c.nz; } }

export function sphereSphere(ax, ay, az, ar, bx, by, bz, br, out, margin = 0) {
  let dx = ax - bx, dy = ay - by, dz = az - bz;
  const rr = ar + br, d2 = dx * dx + dy * dy + dz * dz;
  if (d2 > (rr + margin) * (rr + margin)) return;
  let d = Math.sqrt(d2);
  if (d < 1e-8) { dx = 0; dy = 1; dz = 0; d = 0; } else { dx /= d; dy /= d; dz /= d; }
  const pen = rr - d, k = br - pen * 0.5;
  push(out, bx + dx * k, by + dy * k, bz + dz * k, dx, dy, dz, pen);
}

/** Sphere (A) against box (B). */
export function sphereBox(sx, sy, sz, r, B, out, margin = 0) {
  const R = B.R, ox = sx - B.x, oy = sy - B.y, oz = sz - B.z;
  const x = lx(R, ox, oy, oz), y = ly(R, ox, oy, oz), z = lz(R, ox, oy, oz);
  const qx = clamp(x, -B.hx, B.hx), qy = clamp(y, -B.hy, B.hy), qz = clamp(z, -B.hz, B.hz);
  let nx = x - qx, ny = y - qy, nz = z - qz;
  const d2 = nx * nx + ny * ny + nz * nz;
  let pen, cx = qx, cy = qy, cz = qz;
  if (d2 > 1e-12) {
    const m = r + margin; if (d2 > m * m) return;
    const d = Math.sqrt(d2); nx /= d; ny /= d; nz /= d; pen = r - d;
  } else {
    const ex = B.hx - Math.abs(x), ey = B.hy - Math.abs(y), ez = B.hz - Math.abs(z);
    nx = ny = nz = 0;
    if (ex < ey && ex < ez) { nx = x < 0 ? -1 : 1; pen = ex + r; cx = nx * B.hx; }
    else if (ey < ez) { ny = y < 0 ? -1 : 1; pen = ey + r; cy = ny * B.hy; }
    else { nz = z < 0 ? -1 : 1; pen = ez + r; cz = nz * B.hz; }
  }
  const Nx = wx(R, nx, ny, nz), Ny = wy(R, nx, ny, nz), Nz = wz(R, nx, ny, nz);
  push(out, B.x + wx(R, cx, cy, cz) - Nx * pen * 0.5, B.y + wy(R, cx, cy, cz) - Ny * pen * 0.5, B.z + wz(R, cx, cy, cz) - Nz * pen * 0.5, Nx, Ny, Nz, pen);
}

/** Closest parameters between segments p1+s*d1 and p2+t*d2. */
const _st = [0, 0];
function segSeg(p1x, p1y, p1z, d1x, d1y, d1z, p2x, p2y, p2z, d2x, d2y, d2z) {
  const rx = p1x - p2x, ry = p1y - p2y, rz = p1z - p2z;
  const a = d1x * d1x + d1y * d1y + d1z * d1z, e = d2x * d2x + d2y * d2y + d2z * d2z, f = d2x * rx + d2y * ry + d2z * rz;
  let s = 0, t = 0;
  if (a <= 1e-10 && e <= 1e-10) { _st[0] = _st[1] = 0; return _st; }
  if (a <= 1e-10) t = clamp(f / e, 0, 1);
  else {
    const c = d1x * rx + d1y * ry + d1z * rz;
    if (e <= 1e-10) s = clamp(-c / a, 0, 1);
    else {
      const b = d1x * d2x + d1y * d2y + d1z * d2z, den = a * e - b * b;
      s = den > 1e-10 ? clamp((b * f - c * e) / den, 0, 1) : 0;
      t = (b * s + f) / e;
      if (t < 0) { t = 0; s = clamp(-c / a, 0, 1); } else if (t > 1) { t = 1; s = clamp((b - c) / a, 0, 1); }
    }
  }
  _st[0] = s; _st[1] = t; return _st;
}

function sphereCapsule(sx, sy, sz, r, C, out, margin) {
  const ax = C.R[1], ay = C.R[4], az = C.R[7];
  const t = clamp((sx - C.x) * ax + (sy - C.y) * ay + (sz - C.z) * az, -C.hh, C.hh);
  sphereSphere(sx, sy, sz, r, C.x + ax * t, C.y + ay * t, C.z + az * t, C.r, out, margin);
}

function capsuleCapsule(A, B, out, margin) {
  const ax = A.R[1], ay = A.R[4], az = A.R[7], bx = B.R[1], by = B.R[4], bz = B.R[7];
  const p1x = A.x - ax * A.hh, p1y = A.y - ay * A.hh, p1z = A.z - az * A.hh, la = 2 * A.hh, lb = 2 * B.hh;
  const p2x = B.x - bx * B.hh, p2y = B.y - by * B.hh, p2z = B.z - bz * B.hh, lb2 = lb;
  const dot = ax * bx + ay * by + az * bz;
  if (Math.abs(dot) > 0.995 && la > 1e-4 && lb2 > 1e-4) {
    // parallel: two contacts over the overlap interval
    const c = (B.x - A.x) * ax + (B.y - A.y) * ay + (B.z - A.z) * az, ext = B.hh * Math.abs(dot);
    const lo = Math.max(-A.hh, c - ext), hi = Math.min(A.hh, c + ext);
    if (hi - lo > 1e-3) {
      const n0 = out.length;
      for (const t of [lo, hi]) sphereCapsule(A.x + ax * t, A.y + ay * t, A.z + az * t, A.r, B, out, margin);
      if (out.length > n0) return;
    }
  }
  const st = segSeg(p1x, p1y, p1z, ax * la, ay * la, az * la, p2x, p2y, p2z, bx * lb, by * lb, bz * lb);
  const s = st[0] * la, t = st[1] * lb;
  sphereSphere(p1x + ax * s, p1y + ay * s, p1z + az * s, A.r, p2x + bx * t, p2y + by * t, p2z + bz * t, B.r, out, margin);
}

/** Capsule (A) against box (B). */
function capsuleBox(A, B, out, margin) {
  const R = B.R, ox = A.x - B.x, oy = A.y - B.y, oz = A.z - B.z;
  const cx = lx(R, ox, oy, oz), cy = ly(R, ox, oy, oz), cz = lz(R, ox, oy, oz);
  const wax = A.R[1], way = A.R[4], waz = A.R[7];
  const ax = lx(R, wax, way, waz), ay = ly(R, wax, way, waz), az = lz(R, wax, way, waz);
  const c = [cx, cy, cz], a = [ax, ay, az], h = [B.hx, B.hy, B.hz], hh = A.hh;
  // Find the dominant separating axis to decide whether this is a face contact.
  let best = -1, bestSep = -Infinity;
  for (let i = 0; i < 3; i++) {
    const sep = Math.abs(c[i]) - Math.abs(a[i]) * hh - h[i];
    if (sep > A.r + margin) return;
    if (sep > bestSep) { bestSep = sep; best = i; }
  }
  const i1 = (best + 1) % 3, i2 = (best + 2) % 3;
  // Clip the segment to the face rectangle.
  let t0 = -hh, t1 = hh, ok = true;
  for (const i of [i1, i2]) {
    if (Math.abs(a[i]) < 1e-8) { if (Math.abs(c[i]) > h[i]) { ok = false; break; } continue; }
    let u = (-h[i] - c[i]) / a[i], v = (h[i] - c[i]) / a[i];
    if (u > v) { const w = u; u = v; v = w; }
    if (u > t0) t0 = u; if (v < t1) t1 = v;
    if (t0 > t1) { ok = false; break; }
  }
  const n0 = out.length;
  if (ok && hh > 1e-5) {
    const sg = c[best] < 0 ? -1 : 1;
    const emit = (t) => {
      const q = [cx + ax * t, cy + ay * t, cz + az * t];
      const pen = A.r - (q[best] * sg - h[best]);
      if (pen < -margin) return;
      const n = [0, 0, 0]; n[best] = sg;
      q[best] = sg * h[best] - sg * pen * 0.5;
      push(out, B.x + wx(R, q[0], q[1], q[2]), B.y + wy(R, q[0], q[1], q[2]), B.z + wz(R, q[0], q[1], q[2]), wx(R, n[0], n[1], n[2]), wy(R, n[0], n[1], n[2]), wz(R, n[0], n[1], n[2]), pen);
    };
    emit(t0); if (t1 - t0 > 1e-3) emit(t1);
    if (out.length > n0) return;
  }
  // Edge / corner case: minimise distance from segment to box by golden-section-ish refinement.
  const dist2 = (t) => {
    const x = cx + ax * t, y = cy + ay * t, z = cz + az * t;
    const dx = Math.max(Math.abs(x) - h[0], 0), dy = Math.max(Math.abs(y) - h[1], 0), dz = Math.max(Math.abs(z) - h[2], 0);
    return dx * dx + dy * dy + dz * dz;
  };
  let lo = -hh, hi = hh;
  for (let k = 0; k < 24; k++) { const m1 = lo + (hi - lo) / 3, m2 = hi - (hi - lo) / 3; if (dist2(m1) < dist2(m2)) hi = m2; else lo = m1; }
  const t = (lo + hi) / 2;
  sphereBox(A.x + wax * t, A.y + way * t, A.z + waz * t, A.r, B, out, margin);
}

// ---------------- box vs box ----------------
const _clipA = new Float64Array(3 * 16), _clipB = new Float64Array(3 * 16);

function clipPoly(src, n, dst, nx, ny, nz, off) {
  let m = 0;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const ax = src[i * 3], ay = src[i * 3 + 1], az = src[i * 3 + 2], bx = src[j * 3], by = src[j * 3 + 1], bz = src[j * 3 + 2];
    const da = ax * nx + ay * ny + az * nz - off, db = bx * nx + by * ny + bz * nz - off;
    if (da <= 0 && m < 15) { dst[m * 3] = ax; dst[m * 3 + 1] = ay; dst[m * 3 + 2] = az; m++; }
    if ((da < 0 && db > 0) || (da > 0 && db < 0)) {
      if (m < 15) { const t = da / (da - db); dst[m * 3] = ax + (bx - ax) * t; dst[m * 3 + 1] = ay + (by - ay) * t; dst[m * 3 + 2] = az + (bz - az) * t; m++; }
    }
  }
  return m;
}

const _cand = [];
export function boxBox(A, B, out, margin = 0) {
  const RA = A.R, RB = B.R;
  const ha = [A.hx, A.hy, A.hz], hb = [B.hx, B.hy, B.hz];
  const tx = A.x - B.x, ty = A.y - B.y, tz = A.z - B.z; // B -> A
  const projA = (x, y, z) => Math.abs(lx(RA, x, y, z)) * ha[0] + Math.abs(ly(RA, x, y, z)) * ha[1] + Math.abs(lz(RA, x, y, z)) * ha[2];
  const projB = (x, y, z) => Math.abs(lx(RB, x, y, z)) * hb[0] + Math.abs(ly(RB, x, y, z)) * hb[1] + Math.abs(lz(RB, x, y, z)) * hb[2];

  let bestB = -Infinity, iB = 0, bestA = -Infinity, iA = 0;
  for (let i = 0; i < 3; i++) {
    const x = RB[i], y = RB[i + 3], z = RB[i + 6];
    const s = Math.abs(tx * x + ty * y + tz * z) - hb[i] - projA(x, y, z);
    if (s > margin) return;
    if (s > bestB) { bestB = s; iB = i; }
  }
  for (let i = 0; i < 3; i++) {
    const x = RA[i], y = RA[i + 3], z = RA[i + 6];
    const s = Math.abs(tx * x + ty * y + tz * z) - ha[i] - projB(x, y, z);
    if (s > margin) return;
    if (s > bestA) { bestA = s; iA = i; }
  }
  let bestE = -Infinity, eA = -1, eB = -1, ex = 0, ey = 0, ez = 0;
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) {
    const ux = RA[i], uy = RA[i + 3], uz = RA[i + 6], vx = RB[j], vy = RB[j + 3], vz = RB[j + 6];
    let x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
    const l = Math.sqrt(x * x + y * y + z * z);
    if (l < 1e-4) continue;
    x /= l; y /= l; z /= l;
    const dt = tx * x + ty * y + tz * z;
    const s = Math.abs(dt) - projA(x, y, z) - projB(x, y, z);
    if (s > margin) return;
    if (s > bestE) { bestE = s; eA = i; eB = j; const sg = dt < 0 ? -1 : 1; ex = x * sg; ey = y * sg; ez = z * sg; }
  }
  const tol = 0.004 + 0.01 * Math.min(ha[0], ha[1], ha[2], hb[0], hb[1], hb[2]);
  const useA = bestA > bestB + tol;
  const bestF = useA ? bestA : bestB;

  if (eA >= 0 && bestE > bestF + tol * 2) {
    // edge-edge
    let pax = A.x, pay = A.y, paz = A.z, pbx = B.x, pby = B.y, pbz = B.z;
    for (let i = 0; i < 3; i++) {
      if (i !== eA) { const x = RA[i], y = RA[i + 3], z = RA[i + 6], s = (x * ex + y * ey + z * ez > 0 ? -1 : 1) * ha[i]; pax += x * s; pay += y * s; paz += z * s; }
      if (i !== eB) { const x = RB[i], y = RB[i + 3], z = RB[i + 6], s = (x * ex + y * ey + z * ez > 0 ? 1 : -1) * hb[i]; pbx += x * s; pby += y * s; pbz += z * s; }
    }
    const dax = RA[eA] * ha[eA], day = RA[eA + 3] * ha[eA], daz = RA[eA + 6] * ha[eA];
    const dbx = RB[eB] * hb[eB], dby = RB[eB + 3] * hb[eB], dbz = RB[eB + 6] * hb[eB];
    const st = segSeg(pax - dax, pay - day, paz - daz, dax * 2, day * 2, daz * 2, pbx - dbx, pby - dby, pbz - dbz, dbx * 2, dby * 2, dbz * 2);
    const s = st[0] * 2 - 1, t = st[1] * 2 - 1;
    push(out, (pax + dax * s + pbx + dbx * t) / 2, (pay + day * s + pby + dby * t) / 2, (paz + daz * s + pbz + dbz * t) / 2, ex, ey, ez, -bestE);
    return;
  }

  // face contact
  const Rf = useA ? A : B, In = useA ? B : A, hr = useA ? ha : hb, hi = useA ? hb : ha, fi = useA ? iA : iB;
  const RR = Rf.R, RI = In.R;
  let nx = RR[fi], ny = RR[fi + 3], nz = RR[fi + 6];
  const sgn = ((In.x - Rf.x) * nx + (In.y - Rf.y) * ny + (In.z - Rf.z) * nz) < 0 ? -1 : 1;
  nx *= sgn; ny *= sgn; nz *= sgn; // from reference to incident
  // incident face
  let ii = 0, md = Infinity;
  for (let i = 0; i < 3; i++) { const d = -Math.abs(RI[i] * nx + RI[i + 3] * ny + RI[i + 6] * nz); if (d < md) { md = d; ii = i; } }
  const isg = (RI[ii] * nx + RI[ii + 3] * ny + RI[ii + 6] * nz) > 0 ? -1 : 1;
  const j1 = (ii + 1) % 3, j2 = (ii + 2) % 3;
  const fcx = In.x + RI[ii] * hi[ii] * isg, fcy = In.y + RI[ii + 3] * hi[ii] * isg, fcz = In.z + RI[ii + 6] * hi[ii] * isg;
  const u1x = RI[j1] * hi[j1], u1y = RI[j1 + 3] * hi[j1], u1z = RI[j1 + 6] * hi[j1];
  const u2x = RI[j2] * hi[j2], u2y = RI[j2 + 3] * hi[j2], u2z = RI[j2 + 6] * hi[j2];
  const S = [[1, 1], [-1, 1], [-1, -1], [1, -1]];
  for (let k = 0; k < 4; k++) {
    const a = S[k][0], b = S[k][1];
    _clipA[k * 3] = fcx + u1x * a + u2x * b; _clipA[k * 3 + 1] = fcy + u1y * a + u2y * b; _clipA[k * 3 + 2] = fcz + u1z * a + u2z * b;
  }
  let n = 4;
  for (const k of [(fi + 1) % 3, (fi + 2) % 3]) {
    const x = RR[k], y = RR[k + 3], z = RR[k + 6], o = Rf.x * x + Rf.y * y + Rf.z * z;
    n = clipPoly(_clipA, n, _clipB, x, y, z, o + hr[k]);
    n = clipPoly(_clipB, n, _clipA, -x, -y, -z, -o + hr[k]);
    if (!n) return;
  }
  const face = Rf.x * nx + Rf.y * ny + Rf.z * nz + hr[fi];
  _cand.length = 0;
  for (let k = 0; k < n; k++) {
    const x = _clipA[k * 3], y = _clipA[k * 3 + 1], z = _clipA[k * 3 + 2];
    const pen = face - (x * nx + y * ny + z * nz);
    if (pen >= -margin) _cand.push([x + nx * pen * 0.5, y + ny * pen * 0.5, z + nz * pen * 0.5, pen]);
  }
  const pts = reduce(_cand);
  const f = useA ? -1 : 1;
  for (const p of pts) push(out, p[0], p[1], p[2], nx * f, ny * f, nz * f, p[3]);
}

/** Keep at most 4 well-spread points. */
export function reduce(c) {
  if (c.length <= 4) return c;
  let i0 = 0; for (let i = 1; i < c.length; i++) if (c[i][3] > c[i0][3]) i0 = i;
  const d2 = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;
  const p0 = c[i0]; let p1 = p0, m = -1;
  for (const p of c) { const d = d2(p, p0); if (d > m) { m = d; p1 = p; } }
  const ex = p1[0] - p0[0], ey = p1[1] - p0[1], ez = p1[2] - p0[2];
  let p2 = p0, cr = null; m = -1;
  for (const p of c) {
    const fx = p[0] - p0[0], fy = p[1] - p0[1], fz = p[2] - p0[2];
    const x = ey * fz - ez * fy, y = ez * fx - ex * fz, z = ex * fy - ey * fx, d = x * x + y * y + z * z;
    if (d > m) { m = d; p2 = p; cr = [x, y, z]; }
  }
  let p3 = null; m = 0;
  for (const p of c) { const d = (p[0] - p0[0]) * cr[0] + (p[1] - p0[1]) * cr[1] + (p[2] - p0[2]) * cr[2]; if (d < m) { m = d; p3 = p; } }
  return p3 ? [p0, p1, p2, p3] : [p0, p1, p2];
}

// ---------------- static world shapes: vertical cylinder and ramp ----------------
// Cylinders and ramps are described as convex hulls: { planes:[[nx,ny,nz,d]...] in world space, verts:[[x,y,z]...] }.

export function makeHull(c) {
  const [cx, cy, cz] = c.center, co = c.cos ?? Math.cos(c.yaw || 0), si = c.sin ?? Math.sin(c.yaw || 0);
  const W = (x, y, z) => [cx + x * co + z * si, cy + y, cz - x * si + z * co];
  const N = (x, y, z) => [x * co + z * si, y, -x * si + z * co];
  const planes = [], verts = [];
  const plane = (n, p) => planes.push([n[0], n[1], n[2], n[0] * p[0] + n[1] * p[1] + n[2] * p[2]]);
  if (c.type === 'ramp') {
    const [hx, hy, hz] = c.half;
    const a = W(-hx, -hy, -hz), b = W(-hx, -hy, hz), d = W(hx, -hy, -hz), e = W(hx, -hy, hz), f = W(hx, hy, -hz), g = W(hx, hy, hz);
    verts.push(a, b, d, e, f, g);
    const l = Math.hypot(hx, hy);
    plane(N(-hy / l, hx / l, 0), a); plane([0, -1, 0], a); plane(N(1, 0, 0), d); plane(N(0, 0, 1), b); plane(N(0, 0, -1), a);
    return { planes, verts, edges: [N(hx / l, hy / l, 0), N(1, 0, 0), [0, 1, 0], N(0, 0, 1)] };
  }
  const r = c.radius, hh = c.halfHeight, K = 16;
  plane([0, 1, 0], [cx, cy + hh, cz]); plane([0, -1, 0], [cx, cy - hh, cz]);
  for (let i = 0; i < K; i++) {
    const a = (i / K) * Math.PI * 2, x = Math.cos(a), z = Math.sin(a);
    verts.push([cx + x * r, cy + hh, cz + z * r], [cx + x * r, cy - hh, cz + z * r]);
    const m = a + Math.PI / K, rr = r * Math.cos(Math.PI / K);
    plane([Math.cos(m), 0, Math.sin(m)], [cx + Math.cos(m) * rr, cy, cz + Math.sin(m) * rr]);
  }
  return { planes, verts, edges: [[0, 1, 0]] };
}

/** Sphere against an exact vertical cylinder. */
export function sphereCyl(sx, sy, sz, r, c, out, margin = 0) {
  const ox = sx - c.center[0], oy = sy - c.center[1], oz = sz - c.center[2];
  const rad = Math.hypot(ox, oz), R = c.radius, H = c.halfHeight;
  let nx, ny, nz, pen, qx, qy, qz;
  if (rad <= R && Math.abs(oy) <= H) {
    const er = R - rad, ey = H - Math.abs(oy);
    if (er < ey) { nx = rad > 1e-8 ? ox / rad : 1; nz = rad > 1e-8 ? oz / rad : 0; ny = 0; pen = er + r; qx = nx * R; qz = nz * R; qy = oy; }
    else { nx = nz = 0; ny = oy < 0 ? -1 : 1; pen = ey + r; qx = ox; qz = oz; qy = ny * H; }
  } else {
    const k = rad > R ? R / rad : 1; qx = ox * k; qz = oz * k; qy = clamp(oy, -H, H);
    nx = ox - qx; ny = oy - qy; nz = oz - qz; const d = Math.hypot(nx, ny, nz);
    if (d > r + margin || d < 1e-9) return;
    nx /= d; ny /= d; nz /= d; pen = r - d;
  }
  push(out, c.center[0] + qx - nx * pen * 0.5, c.center[1] + qy - ny * pen * 0.5, c.center[2] + qz - nz * pen * 0.5, nx, ny, nz, pen);
}

/** Sphere against convex hull (planes). */
export function sphereHull(sx, sy, sz, r, H, out, margin = 0) {
  let best = -Infinity, bp = null, cnt = 0;
  for (const p of H.planes) {
    const s = p[0] * sx + p[1] * sy + p[2] * sz - p[3];
    if (s > r + margin) return;
    if (s > 0) cnt++;
    if (s > best) { best = s; bp = p; }
  }
  let nx = bp[0], ny = bp[1], nz = bp[2], dist = best;
  if (cnt > 1) {
    // project iteratively onto the hull to find the closest point
    let qx = sx, qy = sy, qz = sz;
    for (let it = 0; it < 6; it++) for (const p of H.planes) { const s = p[0] * qx + p[1] * qy + p[2] * qz - p[3]; if (s > 0) { qx -= p[0] * s; qy -= p[1] * s; qz -= p[2] * s; } }
    const dx = sx - qx, dy = sy - qy, dz = sz - qz, d = Math.hypot(dx, dy, dz);
    if (d > r + margin) return;
    if (d > 1e-8) { nx = dx / d; ny = dy / d; nz = dz / d; dist = d; }
  }
  const pen = r - dist;
  push(out, sx - nx * (r - pen * 0.5), sy - ny * (r - pen * 0.5), sz - nz * (r - pen * 0.5), nx, ny, nz, pen);
}

/** Box (A) against static convex hull (B): SAT over face normals, then clipped manifold. */
export function boxHull(A, H, out, margin = 0) {
  const R = A.R, ha = [A.hx, A.hy, A.hz];
  const projA = (x, y, z) => Math.abs(lx(R, x, y, z)) * ha[0] + Math.abs(ly(R, x, y, z)) * ha[1] + Math.abs(lz(R, x, y, z)) * ha[2];
  let bestH = -Infinity, hp = null;
  for (const p of H.planes) {
    const s = p[0] * A.x + p[1] * A.y + p[2] * A.z - p[3] - projA(p[0], p[1], p[2]);
    if (s > margin) return;
    if (s > bestH) { bestH = s; hp = p; }
  }
  let bestA = -Infinity, an = null;
  const testAxis = (x, y, z) => {
    let lo = Infinity, hi = -Infinity;
    for (const v of H.verts) { const d = v[0] * x + v[1] * y + v[2] * z; if (d < lo) lo = d; if (d > hi) hi = d; }
    const c = A.x * x + A.y * y + A.z * z, e = projA(x, y, z);
    const s1 = c - e - hi, s2 = lo - (c + e);
    const s = Math.max(s1, s2);
    if (s > margin) return false;
    if (s > bestA) { bestA = s; an = s1 > s2 ? [x, y, z, hi] : [-x, -y, -z, -lo]; }
    return true;
  };
  for (let i = 0; i < 3; i++) if (!testAxis(R[i], R[i + 3], R[i + 6])) return;
  const faceBest = Math.max(bestA, bestH);
  let saved = bestA, savedN = an; bestA = -Infinity;
  for (const e of H.edges) for (let i = 0; i < 3; i++) {
    const ux = R[i], uy = R[i + 3], uz = R[i + 6];
    let x = uy * e[2] - uz * e[1], y = uz * e[0] - ux * e[2], z = ux * e[1] - uy * e[0]; const l = Math.hypot(x, y, z);
    if (l < 1e-3) continue;
    if (!testAxis(x / l, y / l, z / l)) return;
  }
  let n;
  if (bestA > faceBest + 0.01) n = an;
  else n = saved > bestH + 0.005 ? savedN : hp;
  const [nx, ny, nz, off] = n;
  // incident box face clipped by hull side planes
  let ii = 0, md = Infinity;
  for (let i = 0; i < 3; i++) { const d = -Math.abs(R[i] * nx + R[i + 3] * ny + R[i + 6] * nz); if (d < md) { md = d; ii = i; } }
  const isg = (R[ii] * nx + R[ii + 3] * ny + R[ii + 6] * nz) > 0 ? -1 : 1;
  const j1 = (ii + 1) % 3, j2 = (ii + 2) % 3;
  const f = [0, 1, 2].map((k) => [A.x, A.y, A.z][k] + R[k * 3 + ii] * ha[ii] * isg);
  const u = [0, 1, 2].map((k) => R[k * 3 + j1] * ha[j1]), v = [0, 1, 2].map((k) => R[k * 3 + j2] * ha[j2]);
  [[1, 1], [-1, 1], [-1, -1], [1, -1]].forEach(([a, b], k) => { for (let q = 0; q < 3; q++) _clipA[k * 3 + q] = f[q] + u[q] * a + v[q] * b; });
  let cnt = 4;
  for (const p of H.planes) {
    if (Math.abs(p[0] * nx + p[1] * ny + p[2] * nz) > 0.7) continue;
    cnt = clipPoly(_clipA, cnt, _clipB, p[0], p[1], p[2], p[3] + 0.002);
    _clipA.set(_clipB.subarray(0, cnt * 3));
    if (!cnt) break;
  }
  _cand.length = 0;
  for (let k = 0; k < cnt; k++) {
    const x = _clipA[k * 3], y = _clipA[k * 3 + 1], z = _clipA[k * 3 + 2], pen = off - (x * nx + y * ny + z * nz);
    if (pen >= -margin) _cand.push([x + nx * pen * 0.5, y + ny * pen * 0.5, z + nz * pen * 0.5, Math.min(pen, -Math.max(faceBest, -1))]);
  }
  if (!_cand.length) {
    // fall back to hull vertices inside the box
    for (const q of H.verts) {
      const ox = q[0] - A.x, oy = q[1] - A.y, oz = q[2] - A.z;
      if (Math.abs(lx(R, ox, oy, oz)) <= ha[0] + margin && Math.abs(ly(R, ox, oy, oz)) <= ha[1] + margin && Math.abs(lz(R, ox, oy, oz)) <= ha[2] + margin) _cand.push([q[0], q[1], q[2], -faceBest]);
    }
    if (!_cand.length) { const e = projA(nx, ny, nz); _cand.push([A.x - nx * e, A.y - ny * e, A.z - nz * e, -faceBest]); }
  }
  for (const p of reduce(_cand)) push(out, p[0], p[1], p[2], nx, ny, nz, p[3]);
}

/** Dispatch between two body shapes. */
export function collide(A, B, out, margin = 0) {
  const n0 = out.length;
  if (A.type > B.type) { collide(B, A, out, margin); flip(out, n0); return; }
  if (A.type === SPHERE) {
    if (B.type === SPHERE) sphereSphere(A.x, A.y, A.z, A.r, B.x, B.y, B.z, B.r, out, margin);
    else if (B.type === BOX) sphereBox(A.x, A.y, A.z, A.r, B, out, margin);
    else sphereCapsule(A.x, A.y, A.z, A.r, B, out, margin);
  } else if (A.type === BOX) {
    if (B.type === BOX) boxBox(A, B, out, margin);
    else { capsuleBox(B, A, out, margin); flip(out, n0); }
  } else capsuleCapsule(A, B, out, margin);
}

/** Body shape against a terrain height function. */
export function collideGround(A, heightAt, out, margin = 0) {
  const e = 0.25;
  const normalAt = (x, z) => { const dx = heightAt(x - e, z) - heightAt(x + e, z), dz = heightAt(x, z - e) - heightAt(x, z + e), l = Math.hypot(dx, 2 * e, dz); return [dx / l, (2 * e) / l, dz / l]; };
  const sph = (x, y, z, r) => {
    const h = heightAt(x, z); if (!(y - r * 1.6 - margin < h)) return;
    const n = normalAt(x, z), dist = (y - h) * n[1], pen = r - dist;
    if (pen < -margin) return;
    push(out, x - n[0] * (r - pen * 0.5), y - n[1] * (r - pen * 0.5), z - n[2] * (r - pen * 0.5), n[0], n[1], n[2], pen);
  };
  if (A.type === SPHERE) return sph(A.x, A.y, A.z, A.r);
  const R = A.R;
  if (A.type === CAPSULE) {
    const ax = R[1] * A.hh, ay = R[4] * A.hh, az = R[7] * A.hh;
    sph(A.x - ax, A.y - ay, A.z - az, A.r); sph(A.x + ax, A.y + ay, A.z + az, A.r); return;
  }
  let n = null; _cand.length = 0;
  for (let i = 0; i < 8; i++) {
    const x = i & 1 ? A.hx : -A.hx, y = i & 2 ? A.hy : -A.hy, z = i & 4 ? A.hz : -A.hz;
    const px = A.x + wx(R, x, y, z), py = A.y + wy(R, x, y, z), pz = A.z + wz(R, x, y, z);
    const h = heightAt(px, pz);
    if (!(py - margin * 1.5 < h)) continue;
    n ||= normalAt(A.x, A.z);
    const pen = (h - py) * n[1];
    if (pen >= -margin) _cand.push([px + n[0] * pen * 0.5, py + n[1] * pen * 0.5, pz + n[2] * pen * 0.5, pen]);
  }
  if (_cand.length) for (const p of reduce(_cand)) push(out, p[0], p[1], p[2], n[0], n[1], n[2], p[3]);
}

/** Ray against a body shape. Returns {t, n} or null. */
export function rayShape(S, o, d, maxT) {
  const ox = o[0] - S.x, oy = o[1] - S.y, oz = o[2] - S.z;
  const sph = (cx, cy, cz, r) => {
    const px = o[0] - cx, py = o[1] - cy, pz = o[2] - cz, b = px * d[0] + py * d[1] + pz * d[2], c = px * px + py * py + pz * pz - r * r, disc = b * b - c;
    if (disc < 0) return null; const t = Math.max(0, -b - Math.sqrt(disc)); if (t > maxT || (c > 0 && b > 0)) return null;
    return { t, n: [(px + d[0] * t) / r, (py + d[1] * t) / r, (pz + d[2] * t) / r] };
  };
  if (S.type === SPHERE) return sph(S.x, S.y, S.z, S.r);
  const R = S.R, lo = [lx(R, ox, oy, oz), ly(R, ox, oy, oz), lz(R, ox, oy, oz)], ld = [lx(R, d[0], d[1], d[2]), ly(R, d[0], d[1], d[2]), lz(R, d[0], d[1], d[2])];
  if (S.type === BOX) {
    const h = [S.hx, S.hy, S.hz]; let t0 = -Infinity, t1 = maxT, ax = 0, sg = 1;
    for (let i = 0; i < 3; i++) {
      if (Math.abs(ld[i]) < 1e-12) { if (Math.abs(lo[i]) > h[i]) return null; continue; }
      let a = (-h[i] - lo[i]) / ld[i], b = (h[i] - lo[i]) / ld[i], s = -1;
      if (a > b) { [a, b] = [b, a]; s = 1; }
      if (a > t0) { t0 = a; ax = i; sg = s; } if (b < t1) t1 = b;
      if (t0 > t1) return null;
    }
    const n = [0, 0, 0]; n[ax] = sg;
    return { t: Math.max(0, t0), n: [wx(R, ...n), wy(R, ...n), wz(R, ...n)] };
  }
  let best = null;
  const a = ld[0] ** 2 + ld[2] ** 2, b = lo[0] * ld[0] + lo[2] * ld[2], c = lo[0] ** 2 + lo[2] ** 2 - S.r ** 2;
  if (a > 1e-12) { const disc = b * b - a * c; if (disc >= 0) { const t = (-b - Math.sqrt(disc)) / a, y = lo[1] + ld[1] * t; if (t >= 0 && t <= maxT && Math.abs(y) <= S.hh) { const x = (lo[0] + ld[0] * t) / S.r, z = (lo[2] + ld[2] * t) / S.r; best = { t, n: [wx(R, x, 0, z), wy(R, x, 0, z), wz(R, x, 0, z)] }; } } }
  for (const s of [-1, 1]) { const h = sph(S.x + R[1] * S.hh * s, S.y + R[4] * S.hh * s, S.z + R[7] * S.hh * s, S.r); if (h && (!best || h.t < best.t)) best = h; }
  return best;
}
