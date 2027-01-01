// Clinker-built lantern boat: geometry.
// Vertex channels: user.x = surface kind (+32 outside the hull, +64 strake), user.y = per-part seed,
// extra = (ao, across-plank 0..1, wear, 0), uv in metres with u along the grain.
import { v3, rng, clamp, lerp, smoothstep } from '../../engine/math.js';
import { HULL, hullPoint, sheerY, keelY, breadthAt, tToZ, zToT, rake } from './hull.js';
import { sweep, circle, rrect, spline, bevelBox, beam, blob, n3 } from './geo.js';

export const K = { hull: 0, paint: 1, inner: 2, trim: 3, floor: 4, iron: 5, brass: 6, rope: 7, cloth: 8, leather: 9, flame: 10, oar: 11, gilt: 12, wax: 13, glass: 14, seat: 15 };
const OUT = 32, STRAKE = 64;

// ---------------- girth tables ----------------
const NT = 96, NG = 48;
const table = [];
for (let i = 0; i <= NT; i++) {
  const t = Math.min(i / NT, 0.9995), M = 160, acc = [0]; let prev = hullPoint(t, 0);
  for (let j = 1; j <= M; j++) { const h = (j / M) ** 1.6, p = hullPoint(t, h); acc.push(acc[j - 1] + Math.hypot(p[0] - prev[0], p[1] - prev[1])); prev = p; }
  const G = acc[M], map = new Float32Array(NG + 1); let j = 0;
  for (let g = 0; g <= NG; g++) {
    const s = (g / NG) * G; while (j < M - 1 && acc[j + 1] < s) j++;
    const u = clamp((s - acc[j]) / Math.max(acc[j + 1] - acc[j], 1e-9), 0, 1);
    map[g] = ((j + u) / M) ** 1.6;
  }
  map[NG] = 1; table.push({ map, G });
}
function hOf(t, g) {
  const ft = clamp(t, 0, 1) * NT, i = Math.min(NT - 1, Math.floor(ft)), a = ft - i;
  const fg = clamp(g, 0, 1) * NG, j = Math.min(NG - 1, Math.floor(fg)), c = fg - j;
  const A = table[i].map, B = table[i + 1].map;
  return lerp(lerp(A[j], A[j + 1], c), lerp(B[j], B[j + 1], c), a);
}
/** Surface point by girth fraction on side sd. */
function S(t, g, sd = 1) { const p = hullPoint(clamp(t, 0, 1), hOf(t, g)); p[0] *= sd; return p; }
/** Outward normal. */
function N(t, g, sd = 1) {
  const e = 0.004, t0 = clamp(t - e, 0, 0.99), t1 = clamp(t + e, 0.01, 0.998);
  const a = v3.sub(S(t1, g), S(t0, g)), b = v3.sub(S(t, clamp(g + 0.01, 0.02, 1)), S(t, clamp(g - 0.01, 0, 0.98)));
  const n = v3.norm(v3.cross(b, a));
  return [n[0] * sd, n[1], n[2]];
}
const off = (t, g, sd, d) => v3.mad(S(t, g, sd), N(t, g, sd), d);

// ---------------- layout ----------------
const SKIN = 0.014, LAP = 0.013, RIB = 0.016;
export const SEAT_Y = 0.2; const FLOOR_Y = -0.13;
export const THWARTS = [0.95, 0.12, -0.72];
const innerX = (z, y) => { const t = zToT(z); return Math.max(0, breadthAt(t, y) - SKIN - RIB); };
const stemTop = hullPoint(1, 1);
const LOCK_Z = -0.2;
const lockT = zToT(LOCK_Z);
const lockP = S(lockT, 1);

// prow post centreline in (z, y)
// The post rises in a long S and the crook swings out to starboard so the lantern clears the stem from the stern seat.
const SWING = -0.62;
const crook = (f, y) => { const a = SWING * smoothstep(0.0, 0.5, f - 0.08); return [Math.sin(a) * Math.max(0, f - 0.08), y, stemTop[2] + Math.min(f, 0.08) + Math.cos(a) * Math.max(0, f - 0.08)]; };
const POST = [[-0.03, stemTop[1] - 0.14], [0.06, 1.05], [0.07, 1.3], [0.08, 1.52], [0.16, 1.76], [0.32, 1.93], [0.52, 1.97], [0.68, 1.88], [0.73, 1.76]];
const HOOK = crook(0.73, 1.72);
const LAMP_DROP = 0.36, LAMP_S = 1.2;

export const LAYOUT = {
  seat: [0, SEAT_Y + 0.02, -1.72],
  seats: [[0, SEAT_Y + 0.02, -1.72], [0.3, SEAT_Y + 0.02, THWARTS[2]], [-0.3, SEAT_Y + 0.02, THWARTS[1]], [0, SEAT_Y + 0.02, THWARTS[0]]],
  bow: [0, stemTop[1] + 0.03, stemTop[2] - 0.22],
  hook: HOOK,
  lamp: [HOOK[0], HOOK[1] - LAMP_DROP, HOOK[2]],
  lock: [lockP[0] - 0.01, lockP[1] + 0.085, LOCK_Z],
  cleat: [0, hullPoint(0.93, 1)[1] - 0.02, hullPoint(0.93, 1)[2]],
  oarOut: 1.75,
  painter: [0, stemTop[1] - 0.1, stemTop[2] + 0.08],
  floor: FLOOR_Y,
  bones: 5,
};

// ---------------- emit helpers ----------------
/** Grid patch P[i][j]; orientation chosen so the face looks along `hint(p)` or `hint`. */
function patch(b, P, { hint, uv, attr, closedJ = false } = {}) {
  const ni = P.length, nj = P[0].length;
  const nrm = [];
  let score = 0;
  for (let i = 0; i < ni; i++) {
    const row = [];
    for (let j = 0; j < nj; j++) {
      const a = v3.sub(P[Math.min(ni - 1, i + 1)][j], P[Math.max(0, i - 1)][j]);
      const c = v3.sub(P[i][Math.min(nj - 1, j + 1)], P[i][Math.max(0, j - 1)]);
      let n = v3.cross(a, c);
      if (v3.len(n) < 1e-12) n = [0, 1, 0];
      n = v3.norm(n); row.push(n);
      if (hint) score += v3.dot(n, typeof hint === 'function' ? hint(P[i][j], i, j) : hint);
    }
    nrm.push(row);
  }
  void closedJ;
  const sg = score < 0 ? -1 : 1, base = b.vcount;
  for (let i = 0; i < ni; i++) for (let j = 0; j < nj; j++) {
    const p = P[i][j], n = nrm[i][j], q = uv ? uv(i, j, p) : [p[2], p[0] + p[1]];
    if (attr) attr(i, j, p);
    b.vertex(p[0], p[1], p[2], n[0] * sg, n[1] * sg, n[2] * sg, q[0], q[1]);
  }
  for (let i = 0; i < ni - 1; i++) for (let j = 0; j < nj - 1; j++) {
    const a = base + i * nj + j;
    if (sg > 0) b.quadIdx(a, a + nj, a + nj + 1, a + 1); else b.quadIdx(a, a + 1, a + nj + 1, a + nj);
  }
}
function face(b, pts, hint, uvf) {
  const n = v3.cross(v3.sub(pts[1], pts[0]), v3.sub(pts[2], pts[0]));
  if (v3.dot(n, hint) < 0) pts = pts.slice().reverse();
  const nn = v3.norm(v3.cross(v3.sub(pts[1], pts[0]), v3.sub(pts[pts.length - 1], pts[0])));
  const base = b.vcount;
  for (const p of pts) { const q = uvf ? uvf(p) : [p[0] + p[2], p[1]]; b.vertex(p[0], p[1], p[2], nn[0], nn[1], nn[2], q[0], q[1]); }
  for (let i = 1; i < pts.length - 1; i++) b.tri(base, base + i, base + i + 1);
}
/** Horizontal slab from an outline [[x,z],...] with chamfered top edge. Grain along axis g (0 x, 2 z). */
function slab(b, poly, y0, y1, bev = 0.006, g = 0) {
  let area = 0, cx = 0, cz = 0;
  for (let i = 0; i < poly.length; i++) { const a = poly[i], c = poly[(i + 1) % poly.length]; area += a[0] * c[1] - c[0] * a[1]; cx += a[0]; cz += a[1]; }
  cx /= poly.length; cz /= poly.length;
  const P = area > 0 ? poly : poly.slice().reverse(), n = P.length;
  const uvf = (p) => (g === 0 ? [p[0], p[2] + p[1] * 0.3] : [p[2], p[0] + p[1] * 0.3]);
  const en = P.map((a, i) => { const c = P[(i + 1) % n], dx = c[0] - a[0], dz = c[1] - a[1], l = Math.hypot(dx, dz) || 1; return [dz / l, -dx / l]; });
  const inset = P.map((a, i) => { const e0 = en[(i + n - 1) % n], e1 = en[i]; let mx = e0[0] + e1[0], mz = e0[1] + e1[1]; const d = Math.max(0.5, 1 + e0[0] * e1[0] + e0[1] * e1[1]); return [a[0] - (mx / d) * bev, a[1] - (mz / d) * bev]; });
  const yt = y1 - bev;
  for (let i = 0; i < n; i++) {
    const k = (i + 1) % n, a = P[i], c = P[k], e = [en[i][0], 0, en[i][1]];
    face(b, [[a[0], y0, a[1]], [c[0], y0, c[1]], [c[0], yt, c[1]], [a[0], yt, a[1]]], e, uvf);
    if (bev > 0) face(b, [[a[0], yt, a[1]], [c[0], yt, c[1]], [inset[k][0], y1, inset[k][1]], [inset[i][0], y1, inset[i][1]]], [e[0], 1, e[2]], uvf);
  }
  face(b, (bev > 0 ? inset : P).map((p) => [p[0], y1, p[1]]), [0, 1, 0], uvf);
  face(b, P.map((p) => [p[0], y0, p[1]]), [0, -1, 0], uvf);
}
const ring = (c, r, ax = 'x', n = 12) => Array.from({ length: n + 1 }, (_, i) => { const a = (i / n) * Math.PI * 2, u = Math.cos(a) * r, v = Math.sin(a) * r; return ax === 'x' ? [c[0], c[1] + u, c[2] + v] : ax === 'y' ? [c[0] + u, c[1], c[2] + v] : [c[0] + u, c[1] + v, c[2]]; });

// ---------------- the boat ----------------
export function buildBoat(ctx, lod = 0) {
  const b = ctx.mesh(lod ? 4000 : 24000);
  const R = rng('boat-model');
  b.material('water_boat');
  const kind = (k, flags = 0, seed = R()) => { b.user(k + flags, seed); b.extra(1, 0, 0, 0); b.color(1, 1, 1); return b; };
  const hi = lod === 0, lo = lod === 2;
  const tint = (a = 0.85) => { const v = R.range(a, 1); b.color(v, v * R.range(0.96, 1), v * R.range(0.92, 1)); };

  const nS = [8, 6, 3][lod], nL = [44, 18, 8][lod], nA = [3, 1, 1][lod];
  // strake boundaries in girth; slightly narrower toward the sheer
  const gb = [0]; for (let i = 1; i <= nS; i++) gb.push(gb[i - 1] + (1.15 - 0.3 * (i / nS))); for (let i = 0; i <= nS; i++) gb[i] /= gb[nS];
  const ts = []; for (let i = 0; i <= nL; i++) { const u = i / nL; ts.push(lo ? u * 0.995 : (u + 0.06 * Math.sin(u * Math.PI * 2) * 0.5) * 0.996); }
  const lapAt = (t) => LAP * smoothstep(0.995, 0.86, t) * (0.6 + 0.4 * smoothstep(0, 0.08, t));

  for (const sd of [1, -1]) {
    for (let s = 0; s < nS; s++) {
      const g0 = gb[s], g1 = gb[s + 1], seed = R();
      const top = s === nS - 1;
      const lap = (t) => (s === 0 || lo ? 0 : lapAt(t));
      // outer face
      kind(top && !lo ? K.paint : K.hull, OUT | (lo ? 0 : STRAKE), seed); tint(0.86);
      const P = ts.map((t) => { const row = []; for (let j = 0; j <= nA; j++) { const u = j / nA; row.push(off(t, lerp(g0, g1, u), sd, lap(t) * (1 - u) + (hi ? 0.0025 * Math.sin(u * Math.PI) : 0))); } return row; });
      const hint = (p, i, j) => N(ts[i], lerp(g0, g1, j / nA), sd);
      patch(b, P, { hint, uv: (i, j, p) => [p[2] + seed * 7, (j / nA) * 0.14 + seed * 3], attr: (i, j) => { const u = j / nA; b.extra(lerp(1, 0.62, smoothstep(0.55, 1, u)), u, u === 0 ? 0.8 : 0, 0); } });
      if (s > 0 && !lo) {
        // lap edge
        const E = ts.map((t) => [off(t, g0, sd, -0.002), off(t, g0, sd, lap(t))]);
        patch(b, E, { hint: (p, i) => v3.sub(S(ts[i], g0, sd), S(ts[i], g1, sd)), uv: (i, j, p) => [p[2], j * 0.01], attr: () => b.extra(0.6, 0, 0.5, 0) });
      }
      // inner face
      kind(K.inner, lo ? 0 : STRAKE, seed + 0.37); tint(0.85);
      const inA = hi ? 2 : 1;
      const Q = ts.map((t) => { const row = []; for (let j = 0; j <= inA; j++) { const u = j / inA; const d = -SKIN - (lo || top ? 0 : 0.008 * u * smoothstep(0.99, 0.86, t)); const p = off(t, lerp(g0, g1, u), sd, d); if (p[0] * sd < 0.005) p[0] = 0.005 * sd; row.push(p); } return row; });
      patch(b, Q, { hint: (p, i, j) => v3.scale(N(ts[i], lerp(g0, g1, j / inA), sd), -1), uv: (i, j, p) => [p[2] + seed * 5, (j / inA) * 0.14 + seed * 2], attr: (i, j, p) => { const u = j / inA; const depth = smoothstep(-0.25, 0.45, p[1]); const ends = smoothstep(0, 0.12, ts[i]) * smoothstep(1, 0.8, ts[i]); b.extra(lerp(0.45, 0.95, depth) * lerp(0.6, 1, ends) * lerp(0.7, 1, smoothstep(0, 0.5, u)), u, 0, 0); } });
      if (!lo && !top) {
        const E = ts.map((t) => [off(t, g1, sd, -SKIN), off(t, g1, sd, -SKIN - 0.008 * smoothstep(0.99, 0.86, t))]);
        patch(b, E, { hint: (p, i) => v3.sub(S(ts[i], g1, sd), S(ts[i], g0, sd)), attr: () => b.extra(0.6, 1, 0.3, 0) });
      }
    }
  }

  // ---- transom ----
  {
    const m = lo ? 3 : 10, outl = [];
    for (let i = m; i >= 0; i--) outl.push(off(0, i / m, 1, 0.006));
    for (let i = 1; i <= m; i++) outl.push(off(0, i / m, -1, 0.006));
    const crown = (p) => [p[0], p[1] + 0.03, p[2] - 0.008];
    const L = outl[0], Rr = outl[outl.length - 1];
    const top = [[L[0] * 0.5, L[1] + 0.035, L[2] - 0.01], [0, L[1] + 0.045, L[2] - 0.012], [Rr[0] * 0.5, Rr[1] + 0.035, Rr[2] - 0.01]];
    const poly = [crown(L), ...outl.slice(1, -1), crown(Rr), ...top.reverse()];
    const nrm = v3.norm([0, -0.16 / 0.6, -1]);
    const uvf = (p) => [p[0], p[1]];
    // fan from centre keeps it robust
    const c = [0, (L[1] + keelY(0)) / 2, (L[2] + tToZ(0)) / 2];
    const fan = (d, hint) => { for (let i = 0; i < poly.length; i++) face(b, [v3.mad(c, nrm, d), v3.mad(poly[i], nrm, d), v3.mad(poly[(i + 1) % poly.length], nrm, d)], hint, uvf); };
    kind(K.hull, OUT); fan(0.012, nrm);
    kind(K.inner); b.ao(0.7); fan(-0.02, v3.scale(nrm, -1));
    kind(K.trim); b.wear(0.6);
    for (let i = 0; i < poly.length; i++) { const a = poly[i], q = poly[(i + 1) % poly.length]; face(b, [v3.mad(a, nrm, 0.012), v3.mad(q, nrm, 0.012), v3.mad(q, nrm, -0.02), v3.mad(a, nrm, -0.02)], v3.sub(a, c), uvf); }
    if (hi) { // brass name band and stern ring
      kind(K.gilt, OUT);
      const y = L[1] - 0.1, w = breadthAt(0, y) * 0.7, z = tToZ(0) + rake(0) * ((y - keelY(0)) / (sheerY(0) - keelY(0))) - 0.016;
      face(b, [[-w, y, z + 0.004], [w, y, z + 0.004], [w, y + 0.018, z - 0.001], [-w, y + 0.018, z - 0.001]], nrm);
      kind(K.iron, OUT);
      sweep(b, ring([0, y - 0.1, z + 0.012], 0.035, 'z', 10), circle(0.006, 5), { smooth: true, caps: false });
    }
  }

  // ---- keel, stem and prow post ----
  {
    const path = [];
    const n = [26, 12, 6][lod];
    for (let i = 0; i <= n; i++) { const t = (i / n) * 0.999; const p = hullPoint(t, 0); path.push([0, p[1] - 0.012, p[2]]); }
    // up the stem
    const m = lo ? 2 : 6;
    for (let i = 1; i <= m; i++) { const p = hullPoint(1, i / m); path.push([0, p[1], p[2] + 0.012]); }
    const frame = (i, T) => [[1, 0, 0], v3.norm(v3.cross(T, [1, 0, 0]))];
    kind(K.trim, OUT); b.color(0.8, 0.78, 0.76);
    sweep(b, path, lo ? [[0.03, -0.05], [0.03, 0.05], [-0.03, 0.05], [-0.03, -0.05]] : rrect(0.062, 0.11, 0.014), { frame });
    // skeg
    if (!lo) {
      const z0 = tToZ(0.02), z1 = tToZ(0.3);
      const prof = [[z0, keelY(0.02)], [z0 + 0.05, HULL.keel - 0.06], [z1, HULL.keel - 0.04], [z1, keelY(0.3)]];
      for (const sx of [0.022, -0.022]) face(b, prof.map(([z, y]) => [sx, y, z]), [sx, 0, 0], (p) => [p[2], p[1]]);
      face(b, [[0.022, prof[0][1], prof[0][0]], [-0.022, prof[0][1], prof[0][0]], [-0.022, prof[1][1], prof[1][0]], [0.022, prof[1][1], prof[1][0]]], [0, 0, -1]);
      face(b, [[0.022, prof[1][1], prof[1][0]], [-0.022, prof[1][1], prof[1][0]], [-0.022, prof[2][1], prof[2][0]], [0.022, prof[2][1], prof[2][0]]], [0, -1, 0]);
    }
    // brass stem band
    if (hi) {
      kind(K.brass, OUT);
      const band = [];
      for (let i = 0; i <= 8; i++) { const t = 0.72 + (i / 8) * 0.279, p = hullPoint(t, 0); band.push([0, p[1] - 0.012, p[2]]); }
      for (let i = 1; i <= 6; i++) { const p = hullPoint(1, i / 6); band.push([0, p[1], p[2] + 0.012]); }
      const outer = band.map((p, i) => { const T = v3.norm(v3.sub(band[Math.min(i + 1, band.length - 1)], band[Math.max(i - 1, 0)])); return v3.mad(p, [0, -T[2], T[1]], 0.056); });
      sweep(b, outer, rrect(0.03, 0.008, 0.003), { frame });
    }
    // curved prow post
    const post = spline(POST.map(([f, y]) => crook(f, y)), [44, 16, 7][lod]);
    kind(K.trim, OUT); b.wear(0.3);
    const prof = lo ? [[0.03, -0.04], [0.03, 0.04], [-0.03, 0.04], [-0.03, -0.04]] : rrect(0.058, 0.12, 0.02);
    const psc = (t) => [lerp(1.05, 0.62, t), lerp(1.15, 0.36, Math.pow(t, 0.7))];
    sweep(b, post, prof, { up: [0, 0, 1], scale: psc });
    if (!lo) {
      // wrought scroll bracing the crook
      const sc = [], k = hi ? 30 : 10;
      for (let i = 0; i <= k; i++) { const u = i / k, a = Math.PI * 1.15 - u * Math.PI * 3.1, r = 0.16 * (1 - u * 0.8); sc.push(crook(0.36 + Math.cos(a) * r - (1 - u) * 0.1, 1.76 + Math.sin(a) * r * 1.05 - (1 - u) * 0.12)); }
      kind(K.iron, OUT);
      sweep(b, sc, circle(0.011, hi ? 6 : 4), { smooth: true, scale: (t) => 1.25 - t * 0.6 });
      sweep(b, spline([crook(0.1, 1.45), crook(0.17, 1.58), crook(0.3, 1.62), crook(0.42, 1.7)], 8), circle(0.009, 5), { smooth: true });
      for (const u of [0.14, 0.3]) {
        const i = Math.round(u * (post.length - 1)), s = psc(u);
        const T = v3.norm(v3.sub(post[i + 1], post[i]));
        sweep(b, [post[i], v3.mad(post[i], T, 0.035)], rrect(0.058 * s[0] * 1.14, 0.12 * s[1] * 1.1, 0.012), { up: [0, 0, 1] });
      }
      kind(K.brass, OUT);
      const tip = post[post.length - 1];
      b.sphere(tip[0], tip[1] - 0.005, tip[2], 0.03, hi ? 10 : 6, hi ? 6 : 4);
      sweep(b, ring([HOOK[0], HOOK[1] + 0.012, HOOK[2]], 0.018, 'z', 10), circle(0.005, 5), { smooth: true, caps: false });
    }
  }

  // ---- gunwales ----
  for (const sd of [1, -1]) {
    const n = [40, 16, 8][lod], path = [], fr = [];
    for (let i = 0; i <= n; i++) {
      const t = (i / n) * 0.985, p = S(t, 1, sd), nn = N(t, 0.98, sd);
      const o = v3.norm([nn[0], 0, nn[2]]);
      path.push(v3.add(v3.mad(p, o, -0.018), [0, 0.008, 0])); fr.push(o);
    }
    const frame = (i, T) => { const a = v3.norm(v3.mad(fr[i], T, -v3.dot(fr[i], T))); let u = v3.cross(T, a); if (u[1] < 0) u = v3.scale(u, -1); return [a, u]; };
    kind(K.trim); b.wear(0.5);
    sweep(b, path, lo ? [[0.04, -0.02], [0.04, 0.02], [-0.04, 0.02], [-0.04, -0.02]] : rrect(0.085, 0.036, 0.012), { frame, scale: (t) => [lerp(1, 0.7, smoothstep(0.8, 1, t)), 1] });
    if (!lo) {
      // rubbing strake
      kind(K.trim, OUT); b.wear(0.7); b.color(0.85, 0.85, 0.85);
      const rub = path.map((p, i) => v3.add(v3.mad(p, fr[i], 0.03), [0, -0.035, 0]));
      sweep(b, rub, hi ? [[-0.01, -0.022], [0.012, -0.016], [0.02, 0], [0.012, 0.016], [-0.01, 0.022]] : rrect(0.03, 0.04, 0.01), { frame, smooth: hi });
      // inwale
      kind(K.inner); b.ao(0.8);
      sweep(b, path.slice(0, n - 1).map((p, i) => v3.add(v3.mad(p, fr[i], -0.022), [0, -0.045, 0])), rrect(0.026, 0.06, 0.006), { frame });
      // gilt sheer line under the painted strake
      if (hi) {
        kind(K.gilt, OUT);
        const g = gb[nS - 1] + 0.018;
        const L = ts.slice(0, -3).map((t) => [off(t, g - 0.006, sd, lapAt(t) * 0.9 + 0.004), off(t, g + 0.008, sd, lapAt(t) * 0.8 + 0.004)]);
        patch(b, L, { hint: (p, i) => N(ts[i], g, sd) });
      }
    }
  }

  // ---- ribs ----
  if (!lo) {
    const step = hi ? 0.24 : 0.48, m = hi ? 9 : 4;
    for (let z = -1.95; z < 1.75; z += step) {
      const t = zToT(z); kind(K.inner); tint(0.8);
      for (const sd of [1, -1]) {
        const path = [], nr = [];
        for (let i = 0; i <= m; i++) { const g = lerp(0.04, 0.95, i / m); path.push(off(t, g, sd, -SKIN - 0.014)); nr.push(v3.scale(N(t, g, sd), -1)); }
        sweep(b, path, hi ? rrect(0.034, 0.02, 0.006) : [[0.017, -0.01], [0.017, 0.01], [-0.017, 0.01], [-0.017, -0.01]], { frame: (i, T) => { const a = v3.norm(v3.cross(T, nr[i])); return [a, v3.cross(a, T)]; }, caps: false, onRing: (u) => b.ao(lerp(0.5, 0.9, u)) });
      }
    }
  }

  // ---- floorboards ----
  {
    const nb = lo ? 1 : 7, w = 0.105, gap = 0.012;
    const reach = (x, dir) => { let z = -0.3; while (Math.abs(z) < 2.2 && innerX(z, FLOOR_Y) > Math.abs(x) + 0.01) z += dir * 0.03; return z; };
    for (let i = 0; i < nb; i++) {
      const x = lo ? 0 : (i - (nb - 1) / 2) * (w + gap), hw = lo ? 0.3 : w / 2;
      const z0 = reach(Math.abs(x) + hw, -1), z1 = reach(Math.abs(x) + hw, 1);
      if (z1 - z0 < 0.3) continue;
      kind(K.floor); tint(0.8); b.extra(0.75, 0, 0.3, 0);
      if (lo) slab(b, [[-0.2, -1.6], [0.2, -1.6], [0.38, -0.3], [0.1, 1.2], [-0.1, 1.2], [-0.38, -0.3]], FLOOR_Y - 0.02, FLOOR_Y, 0, 2);
      else bevelBox(b, x, FLOOR_Y - 0.01, (z0 + z1) / 2, w, 0.02, z1 - z0, hi ? 0.005 : 0, 2);
    }
    if (hi) { // bilge stringers
      for (const sd of [1, -1]) { kind(K.inner); b.ao(0.6); const path = []; for (let i = 0; i <= 14; i++) path.push(off(lerp(0.12, 0.8, i / 14), 0.5, sd, -SKIN - 0.03)); sweep(b, path, rrect(0.02, 0.05, 0.005)); }
    }
  }

  // ---- risers, thwarts, knees ----
  if (!lo) for (const sd of [1, -1]) {
    kind(K.inner); b.ao(0.7);
    const path = []; for (let i = 0; i <= 16; i++) { const z = lerp(-2.15, 1.5, i / 16); path.push([sd * (innerX(z, SEAT_Y - 0.05) - 0.012), SEAT_Y - 0.05, z]); }
    sweep(b, path, rrect(0.024, 0.06, 0.006));
  }
  const knee = (x, z, sd, y) => {
    // hanging/lodging knee: curved bracket from thwart up the side
    const top = [sd * (innerX(z, y + 0.12) + 0.005), y + 0.12], t2 = [top[0] - sd * 0.035, y + 0.12], e2 = [x - sd * 0.2, y + 0.025];
    const pts = [[x - sd * 0.2, y - 0.005], [x + sd * 0.01, y - 0.005], top, t2];
    const curve = []; for (let i = 1; i <= 6; i++) { const u = i / 6; const c = [x - sd * 0.05, y + 0.04]; curve.push([lerp(lerp(t2[0], c[0], u), lerp(c[0], e2[0], u), u), lerp(lerp(t2[1], c[1], u), lerp(c[1], e2[1], u), u)]); }
    const poly = [...pts, ...curve];
    const th = 0.018, uvf = (p) => [p[0] + p[1], p[1] - p[0]];
    const ctr = [x - sd * 0.01, y + 0.02];
    for (const s of [1, -1]) for (let i = 0; i < poly.length; i++) { const a = poly[i], c = poly[(i + 1) % poly.length]; face(b, [[ctr[0], ctr[1], z + s * th], [a[0], a[1], z + s * th], [c[0], c[1], z + s * th]], [0, 0, s], uvf); }
    for (let i = 2; i < poly.length; i++) { const a = poly[i], c = poly[(i + 1) % poly.length]; face(b, [[a[0], a[1], z - th], [c[0], c[1], z - th], [c[0], c[1], z + th], [a[0], a[1], z + th]], [a[0] - ctr[0], a[1] - ctr[1], 0], uvf); }
  };
  for (const z of THWARTS) {
    const d = 0.12, x0 = innerX(z - d, SEAT_Y) + 0.01, x1 = innerX(z + d, SEAT_Y) + 0.01;
    kind(K.seat); tint(0.88); b.extra(0.95, 0, 0.5, 0);
    slab(b, [[-x0, z - d], [x0, z - d], [x1, z + d], [-x1, z + d]], SEAT_Y - 0.035, SEAT_Y, lo ? 0 : 0.008, 0);
    if (!lo) for (const sd of [1, -1]) { kind(K.trim); b.ao(0.85); knee(sd * innerX(z, SEAT_Y), z, sd, SEAT_Y); }
    if (hi && z === THWARTS[1]) { kind(K.trim); b.ao(0.7); b.lathe([[0.03, FLOOR_Y], [0.03, FLOOR_Y + 0.04], [0.018, FLOOR_Y + 0.07], [0.024, 0.03], [0.018, SEAT_Y - 0.08], [0.03, SEAT_Y - 0.06], [0.03, SEAT_Y - 0.03]], { seg: 8, z }); }
  }
  // stern sheets
  {
    const zf = -1.52, zb = tToZ(0) + rake(0) * 0.45 + 0.03;
    const poly = []; const m = lo ? 2 : 6;
    for (let i = 0; i <= m; i++) { const z = lerp(zb, zf, i / m); poly.push([innerX(z, SEAT_Y) + 0.01, z]); }
    for (let i = m; i >= 0; i--) { const z = lerp(zb, zf, i / m); poly.push([-innerX(z, SEAT_Y) - 0.01, z]); }
    kind(K.seat); b.extra(0.9, 0, 0.4, 0);
    if (hi) { // separate boards
      const nbd = 5;
      for (let i = 0; i < nbd; i++) { const a = lerp(zb, zf, i / nbd) + 0.003, c = lerp(zb, zf, (i + 1) / nbd) - 0.003; const xa = innerX(a, SEAT_Y) + 0.01, xc = innerX(c, SEAT_Y) + 0.01; kind(K.seat); tint(0.85); b.extra(0.9, 0, 0.4, 0); slab(b, [[-xa, a], [xa, a], [xc, c], [-xc, c]], SEAT_Y - 0.035, SEAT_Y, 0.006, 0); }
    } else slab(b, poly, SEAT_Y - 0.035, SEAT_Y, lo ? 0 : 0.008, 0);
    if (!lo) for (const sd of [1, -1]) { kind(K.trim); b.ao(0.85); knee(sd * innerX(zf - 0.1, SEAT_Y), zf - 0.1, sd, SEAT_Y); }
    // backrest board
    if (!lo) {
      kind(K.trim); b.extra(0.9, 0, 0.4, 0);
      const z = -2.02, w = innerX(z, SEAT_Y + 0.1) - 0.03;
      b.at([0, SEAT_Y + 0.2, z], [-0.25, 0, 0], () => bevelBox(b, 0, 0, 0, w * 2, 0.16, 0.025, 0.008, 0));
      for (const sx of [-0.2, 0.2]) beam(b, [sx, SEAT_Y, z + 0.03], [sx, SEAT_Y + 0.2, z - 0.02], 0.03, 0.03);
    }
  }
  // breasthook & foredeck
  {
    const t0 = 0.86, m = lo ? 2 : 6, poly = [];
    const yAt = (t) => sheerY(t) - 0.05;
    const P = [];
    for (let i = 0; i <= m; i++) { const t = lerp(t0, 0.985, i / m), p = S(t, 1); P.push([[-p[0] + 0.02, yAt(t), p[2]], [0, yAt(t) + 0.012, p[2] + (i === 0 ? 0.08 : 0)], [p[0] - 0.02, yAt(t), p[2]]]); }
    void poly;
    kind(K.trim); b.extra(0.95, 0, 0.4, 0);
    patch(b, P, { hint: [0, 1, 0], uv: (i, j, p) => [p[2], p[0]] });
    if (!lo) {
      patch(b, P.map((r) => r.map((p) => [p[0], p[1] - 0.03, p[2]])), { hint: [0, -1, 0], attr: () => b.ao(0.4) });
      patch(b, [P[0], P[0].map((p) => [p[0], p[1] - 0.03, p[2]])], { hint: [0, 0, -1], attr: () => b.extra(0.8, 0, 0.6, 0) });
      // samson post
      const c = LAYOUT.cleat; kind(K.trim);
      b.lathe([[0.035, -0.05], [0.035, 0.08], [0.026, 0.1], [0.026, 0.13], [0.036, 0.15], [0.03, 0.17], [0, 0.18]], { seg: hi ? 10 : 6, y: c[1] - 0.02, z: c[2] });
      if (hi) { kind(K.brass); b.cylinder(0, c[1] + 0.05, c[2], 0.038, 0.038, 0.015, 10, { caps: false }); }
    }
  }

  // ---- rowlocks ----
  if (!lo) for (const sd of [1, -1]) {
    const [x, y, z] = LAYOUT.lock;
    kind(K.trim); bevelBox(b, sd * (x - 0.005), y - 0.055, z, 0.07, 0.03, 0.26, 0.008, 2);
    kind(K.brass);
    b.cylinder(sd * x, y - 0.045, z, 0.012, 0.012, 0.02, 6);
    const u = []; for (let i = 0; i <= 8; i++) { const a = Math.PI * (1.0 + (i / 8)); u.push([sd * x, y + 0.01 + Math.sin(a) * 0.036, z + Math.cos(a) * 0.036]); }
    u.unshift([sd * x, y + 0.035, z - 0.04]); u.push([sd * x, y + 0.035, z + 0.04]);
    sweep(b, u, circle(0.007, 5), { smooth: true });
  }

  // ---- rope coil on the floor ----
  if (hi) {
    kind(K.rope); b.ao(0.8);
    const c = [0.08, FLOOR_Y + 0.014, 1.25], path = [];
    for (let i = 0; i <= 110; i++) { const u = i / 110, a = u * Math.PI * 2 * 6, r = 0.06 + (u * 6 % 3.5) * 0.024 + 0.004 * Math.sin(a * 3); path.push([c[0] + Math.cos(a) * r, c[1] + Math.floor((u * 6) / 3.5) * 0.02, c[2] + Math.sin(a) * r * 1.1]); }
    sweep(b, path, circle(0.012, 5), { smooth: true });
    sweep(b, spline([path[110], [path[110][0] - 0.1, FLOOR_Y + 0.013, 1.1], [-0.12, FLOOR_Y + 0.013, 1.0], [-0.15, FLOOR_Y + 0.013, 0.8]], 10), circle(0.012, 5), { smooth: true });
  }

  // ---- optional cargo (bone 4): a folded blanket and a satchel ----
  if (!lo) {
    b.bone(4);
    kind(K.cloth);
    const z = THWARTS[2];
    for (let i = 0; i < 3; i++) {
      const w = 0.19 - i * 0.012, y = SEAT_Y + 0.018 + i * 0.03;
      blob(b, hi ? 3 : 1, (d) => { const e = (v) => Math.sign(v) * Math.pow(Math.abs(v), 0.35); const wob = n3(d[0] * 3 + i, d[1] * 3, d[2] * 3) * 0.008; return [-0.06 + e(d[0]) * w + i * 0.01, y + e(d[1]) * 0.018 + wob, z + e(d[2]) * 0.13 + wob]; }, (p, n) => b.ao(0.6 + 0.4 * clamp(n[1] + 0.5, 0, 1)));
    }
    kind(K.leather);
    blob(b, hi ? 3 : 1, (d) => { const e = (v) => Math.sign(v) * Math.pow(Math.abs(v), 0.5); const sag = 1 - 0.15 * Math.max(0, d[1]); return [0.15 + e(d[0]) * 0.2 * sag, FLOOR_Y + 0.12 + e(d[1]) * 0.12 + n3(d[0] * 4, d[1] * 4, d[2] * 4) * 0.01, -0.3 + e(d[2]) * 0.1 * sag]; }, (p, n) => b.ao(0.55 + 0.45 * clamp(n[1] + 0.6, 0, 1)));
    if (hi) { kind(K.brass); for (const sx of [-0.09, 0.09]) bevelBox(b, 0.15 + sx, FLOOR_Y + 0.14, -0.3 + 0.1, 0.03, 0.03, 0.012, 0.003); kind(K.leather); b.color(0.6); sweep(b, spline([[0.05, FLOOR_Y + 0.22, -0.3], [0.15, FLOOR_Y + 0.3, -0.3], [0.25, FLOOR_Y + 0.22, -0.3]], 6), circle(0.01, 5), { smooth: true }); }
    b.bone(null);
  }

  // ---- lantern (bone 1) ----
  b.bone(1);
  lantern(b, kind, lod);
  // ---- oars (bones 2, 3), modelled along +X from the pivot ----
  if (!lo) { b.bone(2); oar(b, kind, lod); b.bone(3); oar(b, kind, lod); }
  b.bone(null);
  return b;
}

function lantern(b, kind, lod) {
  const [cx, cy, cz] = LAYOUT.lamp, hi = lod === 0, lo = lod === 2;
  b.push(); b.translate(cx, cy, cz); b.scale(LAMP_S); b.translate(-cx, -cy, -cz);
  const seg = 6, ph = Math.PI / 6;
  const r0 = 0.075, r1 = 0.1, y0 = -0.13, y1 = 0.12;
  const at = { x: cx, y: cy, z: cz, seg, phase: ph, flat: true };
  // glass
  b.material('water_boat_glass'); kind(K.glass);
  for (let i = 0; i < seg; i++) {
    const a0 = ph + (i / seg) * Math.PI * 2, a1 = ph + ((i + 1) / seg) * Math.PI * 2;
    const P = (r, y, a) => [cx + Math.cos(a) * r, cy + y, cz - Math.sin(a) * r];
    b.quad(P(r0, y0, a0), P(r0, y0, a1), P(r1, y1, a1), P(r1, y1, a0), [[0, 0], [1, 0], [1, 1], [0, 1]]);
  }
  b.material('water_boat');
  // flame & candle
  kind(K.flame);
  b.lathe([[0, -0.05], [0.016, -0.04], [0.02, -0.015], [0.012, 0.02], [0, 0.06]], { x: cx, y: cy, z: cz, seg: lo ? 4 : 8, smooth: true });
  if (lo) { kind(K.iron); b.lathe([[r1 * 1.1, y1], [0, y1 + 0.12]], at); b.pop(); return; }
  kind(K.wax); b.cylinder(cx, cy + y0, cz, 0.022, 0.022, 0.085, 8);
  // base
  kind(K.iron);
  b.lathe([[0, y0 - 0.07], [0.015, y0 - 0.06], [0.02, y0 - 0.04], [r0 + 0.012, y0 - 0.02], [r0 + 0.014, y0 + 0.012], [r0 - 0.005, y0 + 0.012], [r0 - 0.01, y0], [0, y0]], at);
  // roof
  b.lathe([[0, y1], [r1 - 0.005, y1], [r1 + 0.022, y1 - 0.012], [r1 + 0.024, y1 + 0.004], [r1 * 0.75, y1 + 0.04], [0.04, y1 + 0.085], [0.036, y1 + 0.11], [0.05, y1 + 0.115], [0.012, y1 + 0.15], [0, y1 + 0.17]], at);
  kind(K.brass);
  b.lathe([[r1 + 0.004, y1 - 0.02], [r1 + 0.008, y1 - 0.005]], at);
  // frame bars
  kind(K.iron);
  for (let i = 0; i < seg; i++) {
    const a = ph + (i / seg) * Math.PI * 2, c = Math.cos(a), s = -Math.sin(a);
    beam(b, [cx + c * (r0 + 0.003), cy + y0, cz + s * (r0 + 0.003)], [cx + c * (r1 + 0.003), cy + y1, cz + s * (r1 + 0.003)], 0.012, 0.012, hi ? 0.003 : 0);
    if (hi) { // gothic tracery in each pane
      const a1 = a + (Math.PI * 2) / seg;
      const Q = (u, v) => { const r = lerp(r0, r1, v) + 0.002; const p0 = [Math.cos(a) * r, -Math.sin(a) * r], p1 = [Math.cos(a1) * r, -Math.sin(a1) * r]; return [cx + lerp(p0[0], p1[0], u), cy + lerp(y0, y1, v), cz + lerp(p0[1], p1[1], u)]; };
      sweep(b, [Q(0.02, 0.62), Q(0.12, 0.78), Q(0.3, 0.9), Q(0.5, 0.98), Q(0.7, 0.9), Q(0.88, 0.78), Q(0.98, 0.62)], circle(0.0035, 4), { smooth: true, caps: false });
    }
  }
  b.pop();
  // chain
  const top = cy + (y1 + 0.16) * LAMP_S, n = hi ? 3 : 1;
  if (hi) for (let i = 0; i < n; i++) {
    const y = lerp(top + 0.005, HOOK[1] - 0.01, i / (n - 1));
    const pts = ring([cx, y, cz], 0.011, i % 2 ? 'x' : 'z', 8).map((p) => [p[0], y + (p[1] - y) * 1.5, p[2]]);
    sweep(b, pts, circle(0.0035, 4), { smooth: true, caps: false });
  } else beam(b, [cx, top - 0.02, cz], HOOK, 0.012, 0.012, 0);
}

function oar(b, kind, lod) {
  const hi = lod === 0, seg = hi ? 12 : 6;
  // pivot at origin, blade toward +X, blade flat in XZ
  const shape = (x) => {
    if (x < -0.595) return [0.012, 0.012];
    if (x < -0.48) return [0.019, 0.019];
    if (x < 1.0) { const r = lerp(0.027, 0.023, clamp(x / 1.0, 0, 1)); return [r, r]; }
    const u = smoothstep(1.0, 1.28, x), tip = x > 1.77 ? 0.75 : 1;
    return [lerp(0.023, 0.068, u) * tip, lerp(0.023, 0.006, smoothstep(1.0, 1.4, x))];
  };
  const prof = circle(1, seg).map(([a, c]) => [a, Math.sign(c) * Math.pow(Math.abs(c), 1.3)]);
  const part = (xs) => sweep(b, xs.map((x) => [x, 0, 0]), prof, { smooth: true, frame: () => [[0, 0, 1], [0, 1, 0]], scale: (t, i) => shape(xs[i]) });
  kind(K.oar, OUT);
  part(hi ? [-0.6, -0.59, -0.49, -0.47, -0.1, 0.1, 1.0, 1.07, 1.14, 1.21, 1.28, 1.4, 1.55] : [-0.6, -0.47, 1.0, 1.25, 1.55]);
  kind(K.paint, OUT);
  part(hi ? [1.55, 1.7, 1.76, 1.78] : [1.55, 1.78]);
  if (hi) { kind(K.leather, OUT); sweep(b, [[-0.1, 0, 0], [0.1, 0, 0]], circle(0.03, 10), { smooth: true }); sweep(b, [[-0.12, 0, 0], [-0.09, 0, 0]], circle(0.038, 10), { smooth: true }); }
}

/** Mooring stake with a rope turn, origin at the waterline. */
export function buildStake(ctx) {
  const b = ctx.mesh(400); b.material('water_boat');
  b.user(K.trim + OUT, 0.4); b.color(0.7, 0.68, 0.65);
  const path = [[0, -1.5, 0], [0.01, -0.3, 0], [0.03, 0.5, 0.01], [0.05, 1.05, 0.02]];
  sweep(b, path, circle(0.075, 9), { smooth: true, scale: (t) => 1.1 - t * 0.25 });
  b.user(K.rope + OUT, 0.2);
  const h = []; for (let i = 0; i <= 30; i++) { const a = i * 0.6; h.push([0.04 + Math.cos(a) * 0.078, 0.72 + i * 0.003, 0.015 + Math.sin(a) * 0.078]); }
  sweep(b, h, circle(0.014, 5), { smooth: true });
  b.user(K.iron + OUT, 0.1); b.color(1);
  b.cylinder(0.047, 0.95, 0.019, 0.066, 0.064, 0.04, 9, { caps: false });
  return b;
}

/** Unit rope along +Z with a sag, stretched per instance. */
export function buildRope(ctx) {
  const b = ctx.mesh(200); b.material('water_boat'); b.user(K.rope + OUT, 0.6);
  const path = []; for (let i = 0; i <= 12; i++) { const u = i / 12; path.push([0, -Math.sin(u * Math.PI) * 0.12, u]); }
  sweep(b, path, circle(0.01, 5), { smooth: true, caps: false });
  return b;
}
