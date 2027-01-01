// The basin cavern: rock dome, quay, landing stairs, jetties and the great stair portal.
import { TAU, clamp, lerp, sat, sstep, hash, rng, n2, fbm3, fbm2, ridge3, strata, RK, Surf, boulder, Frame, M, light, xz, TAG, GROUP } from './util.js';
import * as K from './kit.js';
import * as L from '../kitlib.js';
import { crag, beddedFace, emitFace } from './crag.js';

const { bx, blockF, stone, archCurve, archPath, ring, jamb, rib, soffit, spandrel, archWall, wallStrip, wetRows } = K;

export function planBasin(C, H) {
  const B = H.basin, F = Frame.yaw(B.center[0], B.center[1], B.yaw || 0);
  const P = H.passage.path, L = F.l(H.landing[0], H.landing[2]), N = F.l(P[1][0], P[1][2]);
  let dx = N[0] - L[0], dz = N[1] - L[1]; const dl = Math.hypot(dx, dz); dx /= dl; dz /= dl;
  // Q: quay frame inside basin space, origin on the landing, +z out over the water, +x to the south-east
  const Q = new Frame(L[0], L[1], -dx, -dz);
  const q = (x, z) => xz(Q.w(x, 0, z));
  const ax = B.size[0] / 2, az = B.size[1] / 2;
  const Ba = { F, Q, q, L, ax, az, y: H.landing[1], floor: B.floorY - 0.6, ceil: B.ceilY, dir: [dx, dz] };
  Ba.gateX = -ax + 3; Ba.gateZ = 0.5;
  Ba.gate = archCurve(6.0, 5.0, 4.0);
  Ba.stair0 = 2.6;           // distance from the landing to the first step
  Ba.pz = -4.4;              // portal face in Q
  Ba.portal = archCurve(2.5, 3.1, 3.9, 'point');
  Ba.edge = 4.4;
  // water edge of the quay, land on the left of travel (north arm -> head -> south arm)
  const cN = q(-6.4, Ba.edge), nz = cN[1], sz = 11.6;
  Ba.E = [[-15.5, nz], cN, q(8.6, Ba.edge), [18.6, 6.4], [15, sz], [-1, sz]];
  Ba.nz = nz; Ba.sz = sz;
  // back of the paved area, buried in rock
  Ba.back = [[-1, 21], [18, 21], [29, 9], [29, -15], [16, -22], [-15.5, -22]];
  Ba.arcades = [[[-13, -15.6], [11, -15.6], 5], [[13.5, 15.8], [1, 15.8], 3]];
  return Ba;
}

// ------------------------------------------------------------------ dome
function domeR(Ba, a) {
  // radius of the plan outline at angle a
  const c = Math.cos(a), s = Math.sin(a), n = 3.2;
  const r = 1 / Math.pow(Math.pow(Math.abs(c) / (Ba.ax + 0.6), n) + Math.pow(Math.abs(s) / (Ba.az + 0.4), n), 1 / n);
  return r;
}
function dome(Ba) {
  const NU = 176, NV = 56, S = new Surf(NU, NV, true);
  const { Q } = Ba;
  // great ribs of rock running down the vault, and bays scooped between them
  const bays = [[0.9, 0.35, 1.6], [2.0, 0.4, 2.2], [2.6, 0.25, -2.4], [3.7, 0.3, 1.8], [4.3, 0.22, -2.2], [5.2, 0.4, 1.5], [0.25, 0.3, 1.4], [1.45, 0.18, -2.6]];
  for (let i = 0; i <= NU; i++) {
    const a = ((i % NU) / NU) * TAU, c = Math.cos(a), s = Math.sin(a);
    const R = domeR(Ba, a) * (1 + 0.04 * n2(c * 1.5, s * 1.5, 3));
    let bay = 0; for (const [ba, bw, bd] of bays) { const d = Math.atan2(Math.sin(a - ba), Math.cos(a - ba)); bay += bd * Math.exp(-(d * d) / (bw * bw)); }
    const spring = 5.5 + 1.8 * n2(c * 2, s * 2, 8);
    for (let j = 0; j <= NV; j++) {
      const v = j / NV;
      // profile: 0..0.3 wall, 0.3..1 vault
      let rr, y, nr, ny;
      if (v < 0.32) { const t = v / 0.32; y = lerp(Ba.floor, spring, t); rr = 1 + 0.02 * (1 - t); nr = -1; ny = 0; }
      else {
        const t = (v - 0.32) / 0.68, th = t * Math.PI / 2;
        rr = Math.pow(Math.cos(th), 0.8); y = spring + (Ba.ceil - 0.4 - spring) * Math.pow(Math.sin(th), 0.85);
        nr = -Math.cos(th); ny = -Math.sin(th);
      }
      if (j === NV) rr = 0.0005;
      let x = c * R * rr, z = s * R * rr;
      // shift the crown off-centre for asymmetry
      x += -3 * (1 - rr); z += 1.5 * (1 - rr);
      const big = fbm3(x / 14 + 3, y / 10, z / 14, 3);
      const rel = strata(x, y, z, 3.4, 11, 0.16, false);
      const cav = RK[0], rnd = RK[1];
      const cr = ridge3(x / 9, y / 7, z / 9, 3);
      const vault = sstep(0.4, 0.75, v);
      // hanging pendants and clefts in the vault
      const pend = vault * Math.max(0, n2(x / 6, z / 6, 21)) * 3.0;
      const cleft = vault * (1 - sstep(0, 0.12, Math.abs(n2(x / 16 + 4, z / 9, 31)))) * 1.8;
      let d = big * 3.2 + rel * 1.25 * (1 - 0.55 * vault) + (cr - 0.45) * 2.6 + pend - cleft - bay * sstep(0.95, 0.45, v);
      d *= sstep(1.0, 0.85, v);
      // restrain outward excursions (keeps the shell inside the lit volume)
      if (d < 0) d *= 0.5;
      // keep clear of the quay and portals
      const [qx, qz] = Q.l(x, z);
      const nearPortal = sstep(13, 9, Math.abs(qx)) * sstep(2, -2, qz);
      if (nearPortal > 0 && y < 13) d = lerp(d, Math.min(d, -0.5), nearPortal * sstep(13, 10, y));
      const onQuay = Math.max(sstep(Ba.nz + 3, Ba.nz, z) * sstep(-19, -16, x), sstep(Ba.sz - 3, Ba.sz, z) * sstep(-5, -2, x), sstep(11, 15, x));
      if (onQuay > 0 && y < 11) d = lerp(d, d > 0 ? d * 0.4 : d, onQuay * sstep(11, 5, y));
      const nearGate = sstep(-12, -18, x) * sstep(14, 9, Math.abs(z - Ba.gateZ)) * sstep(15, 10, y);
      d = lerp(d, Math.min(d, 0), nearGate);
      x += c * nr * d; z += s * nr * d; y += ny * d;
      y = Math.min(y, Ba.ceil + 1.0);
      const k = S.set(i, j, x, y, z);
      const wet = sstep(2.0, 0.2, y), flow = sat(n2(a * 9, y / 12, 4) * 1.6);
      S.attr(k, clamp(0.95 - cav * 0.45 - Math.max(0, -d) * 0.2 - cleft * 0.3 - sstep(0, -5, y) * 0.4, 0.25, 1), (0.9 + rnd * 0.3 + big * 0.5) * lerp(1, 0.7, wet) * lerp(1, 0.7, sstep(8, 15, y)), Math.max(wet * 0.5, flow * 0.4), n2(x / 12, z / 12 + y / 8, 6) * 0.16);
    }
  }
  // u around (c,s): at a=0 du=+z, dv=+y. cross(+z,+y) = -x = inward. No flip.
  S.cavity(1, 1.2, 0.3);
  return S;
}

/** Height lookup over the dome for placing stalactites. */
function roofMap(S) {
  const G = 0.5, X0 = -32, Z0 = -26, W = 129, H = 105, A = new Float32Array(W * H).fill(-99);
  const P = S.P, w = S.W;
  const tri = (a, b, c) => {
    const ax = P[a], ay = P[a + 1], az = P[a + 2], bx = P[b] - ax, by = P[b + 1] - ay, bz = P[b + 2] - az, cx = P[c] - ax, cy = P[c + 1] - ay, cz = P[c + 2] - az;
    const det = bx * cz - cx * bz; if (Math.abs(det) < 1e-6) return;
    const i0 = Math.max(0, Math.ceil((ax + Math.min(0, bx, cx) - X0) / G)), i1 = Math.min(W - 1, Math.floor((ax + Math.max(0, bx, cx) - X0) / G));
    const j0 = Math.max(0, Math.ceil((az + Math.min(0, bz, cz) - Z0) / G)), j1 = Math.min(H - 1, Math.floor((az + Math.max(0, bz, cz) - Z0) / G));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const px = X0 + i * G - ax, pz = Z0 + j * G - az, u = (px * cz - cx * pz) / det, v = (bx * pz - px * bz) / det;
      if (u < -0.01 || v < -0.01 || u + v > 1.01) continue;
      const y = ay + by * u + cy * v, k = j * W + i; if (A[k] < -90 || y < A[k]) A[k] = y;
    }
  };
  for (let j = Math.floor(S.nv * 0.32); j < S.nv; j++) for (let i = 0; i < S.nu; i++) { const a = (j * w + i) * 3, c = a + (w + 1) * 3; tri(a, a + 3, c); tri(a, c, a + w * 3); }
  return (x, z) => {
    const a = clamp(Math.round((x - X0) / G), 1, W - 2), b = clamp(Math.round((z - Z0) / G), 1, H - 2), v = A[b * W + a];
    if (v > -90) return v;
    for (const o of [1, -1, W, -W, 2, -2, 2 * W, -2 * W]) if (A[b * W + a + o] > -90) return A[b * W + a + o];
    return -99;
  };
}

// shingle beach on the south-west shore
function beachH(Ba, x, z) {
  const e = Math.hypot((x + 13) / 13, (z - 17) / 8.5);
  const n = fbm2(x / 5, z / 5, 2, 3);
  return lerp(1.6, -5.8, sstep(0.25, 1.25, e + n * 0.25)) + n * 0.3 + Math.max(0, z - 15) * 0.8;
}

export function buildBasin(C, Ba) {
  const S = dome(Ba), R = rng('harbour_basin');
  const { Q, F } = Ba;
  // push the shell behind every piece of masonry that stands against it
  const push = (k, w, nx, nz) => { S.P[k] = lerp(S.P[k], nx, w); S.P[k + 2] = lerp(S.P[k + 2], nz, w); };
  for (let k = 0; k < S.P.length; k += 3) {
    const x = S.P[k], y = S.P[k + 1], z = S.P[k + 2];
    const gz = Math.abs(z - Ba.gateZ), jit = 0.8 * n2(z / 3 + x / 4, y / 3, 44);
    if (x < -12 && gz < 15 && y < 16) push(k, sstep(15, 11.5, gz) * sstep(16, 13, y), Math.min(x, Ba.gateX - 1.0 - Math.abs(jit)), z);
    const [qx, qz] = Q.l(x, z);
    if (Math.abs(qx) < 14 && qz < 4 && y < 16) { const p = Ba.q(qx, Math.min(qz, Ba.pz - 1.8 - Math.abs(jit))); push(k, sstep(14, 10.5, Math.abs(qx)) * sstep(16, 12.5, y), p[0], p[1]); }
    for (const [a, b] of Ba.arcades) {
      const x0 = Math.min(a[0], b[0]) - 1, x1 = Math.max(a[0], b[0]) + 1, sd = Math.sign(a[1]);
      if (z * sd < 10 || y > 11) continue;
      const w = sstep(x0 - 4, x0, x) * sstep(x1 + 4, x1, x) * sstep(11, 7.5, y);
      if (w > 0) push(k, w, S.P[k], sd * Math.max(Math.abs(S.P[k + 2]), Math.abs(a[1]) + 2.0 + Math.abs(jit)));
    }
  }
  const roof0 = roofMap(S), roof = (x, z) => { const v = roof0(x, z); return v < -90 ? 10 : v; };
  Ba.roof = roof;
  S.cut((x, y, z) => {
    if (x < Ba.gateX + 0.5 && Math.abs(z - Ba.gateZ) < Ba.gate.hw + 0.6 && y < Ba.gate.top(clamp(z - Ba.gateZ, -Ba.gate.hw, Ba.gate.hw)) + 0.6) return true;
    const [qx, qz] = Q.l(x, z);
    return qz < Ba.pz + 0.5 && Math.abs(qx) < 3.4 && y < 9;
  });

  // beach
  const BS = new Surf(40, 26);
  for (let j = 0; j <= 26; j++) for (let i = 0; i <= 40; i++) {
    const x = lerp(-27, 3, i / 40), z = lerp(5, 21, j / 26), y = beachH(Ba, x, z);
    const k = BS.set(i, j, x, y, z);
    BS.attr(k, 0.9, 0.9 + 0.2 * n2(x, z, 1), 0.3 * sstep(0.8, 0, y), 0.02);
  }

  // stalactites in clusters along fracture lines
  const drips = [];
  const clearOf = (x, z) => { const [qx, qz] = Q.l(x, z); return !(Math.abs(qx) < 10 && qz < 1) && Math.hypot(x - 3, z + 1.5) > 4.2 && x > -18; };
  const centres = [[-10, -6, 1.2], [-12, 5, 1.0], [-4, 8.5, 1.1], [-6, -9, 0.8], [7, 8, 1.0], [9, -11, 0.7], [-2, -5, 0.9], [14, 7, 0.8], [-15, -1, 0.8], [-1, 3, 0.7], [-9, 11, 0.9], [9, 1.5, 0.6], [-14, 9, 0.8], [-7, 0, 0.9], [2, 5, 0.8]];
  centres.forEach(([cx, cz, kk], c) => {
    const dir = 0.6 + (R() - 0.5) * 1.6, n = R.int(10, 16), big = R.range(3.4, 5.0) * (0.5 + kk * 0.55);
    for (let i = 0; i < n; i++) {
      const t = i ? (R() + R() - 1) * 5 : 0, o = i ? (R() + R() - 1) * 2.0 : 0;
      const x = cx + Math.cos(dir) * t - Math.sin(dir) * o, z = cz + Math.sin(dir) * t + Math.cos(dir) * o;
      const y = roof0(x, z); if (y < 8 || !clearOf(x, z)) continue;
      const len = Math.min(i ? big * (0.25 + 0.75 * Math.pow(R(), 1.5)) * (1 - Math.abs(t) / 8) : big * 1.1, y - 6.8);
      if (len < 0.6) continue;
      const rad = 0.12 + len * R.range(0.16, 0.24), v = hash(c, i, 77), fam = [0, 1, 2, 1, 3, 4, 1, 2, 0, 4, 3, 1, 2, 0, 1][c];
      // each cluster has its own habit; some are thinned out to leave bare vault
      if (i && v < (c % 3 === 0 ? 0.15 : 0.45)) continue;
      drips.push([x, y + 0.25, z, Math.min(len * (fam === 1 ? 1.15 : 0.6 + v * 0.6), y - 6.8) + 0.25, rad * (0.7 + hash(i, c, 5) * 0.7), c * 31 + i, false, { form: !i ? (c % 2 ? 2 : 4) : hash(c, i, 3) < 0.7 ? fam : undefined, rot: fam === 3 ? dir : undefined }]);
    }
  });
  const rocks0 = [];
  const cols = [[-18.6, -13.0, 1.4], [-8, 15.2, 1.5], [20.5, 11.5, 1.6]];
  // buttresses of bedded rock swallowing the free ends of the arcades
  const butts = [
    { x: -16.0, z: -16.3, y0: -6, y1: 12, rx: 3.3, rz: 3.3, seed: 21, taper: 0.85, lean: [-0.5, -1], bed: 1.7, deep: true, yaw: 0.4 },
    { x: -1.8, z: 17.0, y0: -6, y1: 12, rx: 3.0, rz: 3.4, seed: 22, taper: 0.85, lean: [-0.5, 1], bed: 1.7, deep: true, yaw: 1.3 },
    { x: 16.3, z: 17.2, y0: 0, y1: 12, rx: 3.2, rz: 3.0, seed: 23, taper: 0.85, lean: [0.5, 1], bed: 1.7, deep: true, yaw: 2.2 },
  ];
  // bedded faces lining the bare stretches of wall behind the quay
  const lining = (a, b, seed, depth, h = 11) => {
    const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz), ux = dx / l, uz = dz / l;
    const F = beddedFace({ x0: 0, x1: l, y0: 0, y1: h, step: 0.6, bed: 2.2, joint: 2.8, amp: 0.85, dip: 0.22, seed,
      base: (x, y) => depth * sstep(0, 4, Math.min(x, l - x)) * sstep(h, h - 5, y) - 2.5 * (1 - sstep(0, 3, Math.min(x, l - x))) - 2.5 * sstep(h - 4, h, y) + (1.2 * n2(x / 4, y / 7, seed) - Math.max(0, y - 4) * 0.15) * sstep(0, 3, Math.min(x, l - x)),
      shade: (x, y, z, o) => { o[0] *= lerp(0.7, 1, sstep(1, 3, y)) * lerp(1, 0.8, sstep(6, h, y)); } });
    return { F, a, n: [-uz, ux] };
  };
  const linings = [lining([25.5, -1.5], [19.5, 16.5], 31, 2.6), lining([-24, -9], [-14, -19.5], 32, 2.2)];
  for (let i = 0; i < 16; i++) { const t = R.range(0.15, 0.8), s = R.range(0.3, 1.1); rocks0.push([lerp(23.2, 18.5, t) + R.range(-0.6, 0.6), Ba.y + s * 0.2, lerp(1, 13, t), s, 200 + i]); }
  const mites = [];
  for (let i = 0; i < 26; i++) { const x = R.range(-22, -3), z = R.range(12.5, 17.5), y = beachH(Ba, x, z); if (y < 0.1) continue; const l = R.range(0.4, 2.2) * (R() < 0.2 ? 1.6 : 1); mites.push([x, y - 0.1, z, l, 0.15 + l * 0.22, i]); }
  const rocks = rocks0;
  for (let i = 0; i < 70; i++) {
    const x = R.range(-24, 1), z = R.range(9, 18), y = beachH(Ba, x, z); if (y < -1.5) continue;
    const s = R() < 0.15 ? R.range(1.0, 2.0) : R.range(0.15, 0.6);
    rocks.push([x, y, z, s, i]);
  }
  // talus along the bare north-west and west walls
  for (let i = 0; i < 22; i++) {
    const a = R.range(2.2, 4.0), r = domeR(Ba, a) * R.range(0.86, 0.97), x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (Math.abs(z - Ba.gateZ) < 9.5 && x < -12) continue;
    if (x > -16 && z < -9) continue;
    rocks.push([x, R.range(-0.8, 0.2), z, R.range(1.0, 2.6), 100 + i]);
  }

  const lay = layout(Ba);
  Ba.lay = lay;

  // shell: stays in the reflection so the water mirrors rock instead of sky
  C.each('harbour_cavern', (g, lod) => {
    F.push(g);
    g.mat(M('vaultrock'));
    S.emit(g, { step: [1, 2, 4][lod], facet: lod ? 0 : 0.6 });
    for (const b of butts) crag(g, b);
    for (const l of linings) { g.wall(l.a[0], 0, l.a[1], l.n[0], l.n[1]); emitFace(g, l.F, { facet: 0.6 }); g.pop(); }
    g.tint(0.7).ao(0.6).floor(-32, -26, 32, 26, Ba.floor); g.reset();
    g.mat(M('shingle')); BS.emit(g, { flip: true, step: [1, 2, 4][lod] });
    g.mat(M('drip'));
    for (const d of drips) { if (lod === 1 && d[3] < 1.5) continue; if (lod === 2 && d[3] < 3) continue; K.drip(g, ...d); }
    for (const d of mites) if (lod < 2 && (!lod || d[3] > 1)) K.drip(g, d[0], d[1], d[2], d[3], d[4], d[5] + 900, true);
    cols.forEach(([x, z, r], i) => K.column(g, x, z, -3, Math.max(roof(x, z), roof(x * 0.9, z * 0.9)) + 2, r, i + 1));
    g.damp(0); g.mat(M('vaultrock'));
    if (lod < 2) for (const r of rocks) { if (lod && r[3] < 0.8) continue; boulder(g, r[0], r[1], r[2], r[3], r[4] + 500, { damp: r[1] < 0.6 ? 0.3 : 0.1, sub: r[3] > 1.5 ? 2 : r[3] > 0.4 ? 1 : 0 }); }
    for (const [x, z, r] of cols) C.pillar(x, -3, z, r * 0.9, 12, TAG);
    for (const b of butts) C.pillar(b.x, -3, b.z, Math.min(b.rx, b.rz) * 0.8, 12, TAG);
    waterGate(C, g, Ba, lod);
    quay(C, g, Ba, lay, lod);
    facade(C, g, Ba, lod);
    g.pop();
  }, { dists: [70, 200], layers: 'interior', max: 400, castShadow: false });

  // dark backing on the default layer: seen from the lake, the reflection pass skips interior geometry
  const BK = new Surf(S.nu, S.nv, true); BK.skip = S.skip;
  for (let k = 0; k < S.P.length; k += 3) { BK.P[k] = S.P[k] * 1.12; BK.P[k + 1] = S.P[k + 1] + 1.5 * sstep(4, 12, S.P[k + 1]); BK.P[k + 2] = S.P[k + 2] * 1.15; }
  BK.cut((x, y, z) => { const [qx, qz] = Q.l(x, z); return qz < Ba.pz + 2 && Math.abs(qx) < 6 && y < 12; });
  C.each('harbour_backing', (g) => {
    F.push(g); g.mat(M('vaultrock'));
    BK.emit(g, { step: 6, stepV: 4, tint: [0.6, 0.6, 0.6], ao: 0.5 });
    g.pop();
  }, { lods: 1, max: 1600, castShadow: false, shelter: false });

  C.each('harbour_quay', (g, lod) => {
    F.push(g);
    jetties(C, g, Ba, lay, lod);
    furnish(C, g, Ba, lay, lod);
    g.pop();
  }, { dists: [50, 150], layers: 'interior', max: 300, castShadow: false });
}

// ------------------------------------------------------------------ layout of berths and fittings
function layout(Ba) {
  const { q, Q, nz, sz, edge } = Ba;
  const berths = [], piers = [], posts = [];
  // yaw in basin space for a heading (dx,dz)
  const B = (x, z, dx, dz, tie) => berths.push({ x, z, yaw: Math.atan2(dx, dz), tie });
  const qd = (dx, dz) => Q.d(dx, dz);
  // head: two bow-in berths either side of the water stairs
  for (const o of [-5.0, 4.9, 7.6]) {
    const p = q(o, edge + 3.3), d = qd(0, -1), t = q(o, edge - 0.45);
    B(p[0], p[1], d[0], d[1], [t[0], Ba.y + 0.5, t[1]]);
  }
  // north arm: finger piers with paired berths
  const fx = [-12.5, -5.3, 1.9];
  for (const x of fx) piers.push({ x, z0: nz, z1: nz + 6.2, w: 1.5, dir: 1 });
  const nb = (x, tx) => B(x, nz + 3.3, 0, -1, [tx, 0.95, nz + 1.6]);
  const sb = (x, tx, tz = sz - 1.6, ty = 0.95) => B(x, sz - 3.3, 0, 1, [tx, ty, tz]);
  nb(-14.9, -13.2); nb(-10.1, -11.8); nb(-7.7, -6.0); nb(-2.9, -4.6); nb(-0.5, 1.2); nb(4.3, 2.6);
  sb(-2.3, -0.6, sz + 0.5, Ba.y + 0.55);
  // south arm
  piers.push({ x: 5.5, z0: sz, z1: sz - 6.0, w: 1.5, dir: -1 });

  sb(3.1, 4.8); sb(7.9, 6.2); sb(10.6, 10.6, sz + 0.5, Ba.y + 0.55); sb(0.5, 0.5, sz + 0.5, Ba.y + 0.55);
  // mooring dolphins off the pier heads
  for (const p of piers) posts.push([p.x, p.z1 + p.dir * 0.2]);
  return { berths, piers, posts };
}

// ------------------------------------------------------------------ tunnel gate
function waterGate(C, g, Ba, lod) {
  const f = Ba.gate, n = g.L(20, 12, 8);
  g.wall(Ba.gateX, 0, Ba.gateZ, 1, 0); // +z faces into the basin
  const W = 12.5, top = (x) => 13.4 - Math.max(0, Math.abs(x) - 6) * 0.7;
  g.mat(M('block')).grime(0.25);
  spandrel(g, f, top, 0, n, 0.8);
  for (const s of [-1, 1]) {
    const x0 = s > 0 ? f.hw + 0.5 : -W, x1 = s > 0 ? W : -f.hw - 0.5;
    wallStrip(g, x0, x1, 0, wetRows(-6, 5));
    for (let i = 0; i < 4; i++) { const a = lerp(x0, x1, i / 4), b = lerp(x0, x1, (i + 1) / 4); g.quad([a, 5, 0], [b, 5, 0], [b, Math.max(5, top(b)), 0], [a, Math.max(5, top(a)), 0]); }
  }
  // returns and cap so the wall reads as a solid mass keyed into the rock
  for (let i = 0; i < 10; i++) { const a = lerp(-W, W, i / 10), b = lerp(-W, W, (i + 1) / 10); g.quad([a, top(a), 0], [b, top(b), 0], [b, top(b) + 1.5, -8], [a, top(a) + 1.5, -8]); }
  g.quad([W, -6, 0], [W, -6, -8], [W, top(W) + 1.5, -8], [W, top(W), 0]); g.quad([-W, -6, -8], [-W, -6, 0], [-W, top(-W), 0], [-W, top(-W) + 1.5, -8]);
  g.grime(0); soffit(g, f, -3, 0, n, -6, 0.7);
  if (lod < 2) { g.mat(M('dressed')); g.mould(-6, 6, [[-0.1, 12.2, 0.6], [0.3, 12.4], [0.35, 12.8], [-0.1, 13.0]]); }
  g.mat(M('dressed'));
  ring(g, f, 1.3, -0.8, 0.45, { n: 21, bev: 0.09, seed: 31, key: true, keyOut: 0.2, alt: 0.85, rough: 0.04, bulge: 0.04, grime: 0.5 });
  ring(g, archCurve(f.hw + 1.3, f.rise + 1.3, f.spring), 0.6, -0.3, 0.25, { n: 25, bev: 0.06, seed: 32, cheap: true });
  for (const s of [-1, 1]) {
    jamb(g, s, f.hw, 1.3, -3, f.spring, -0.8, 0.45, { course: 0.9, seed: 33, wet: true, alt: 0.85 });
    bx(g, s * (f.hw - 0.25), f.spring - 0.4, -1, s * (f.hw + 2.2), f.spring, 0.7, 0.07, '');
    // flanking pier carrying a fire basket
    const x = s * (f.hw + 2.6);
    g.mat(M('course')).damp(0.3); bx(g, x - 1.3, -6, -1, x + 1.3, 1.2, 2.6, 0.12, 'yz'); g.damp(0.05).grime(0.3);
    g.box(x - 1.0, 1.2, -1, x + 1.0, 3.0, 2.3, 'yzY'); g.damp(0).grime(0);
    g.mat(M('dressed')); bx(g, x - 1.2, 3.0, -1, x + 1.2, 3.35, 2.5, 0.08, 'z');
    K.brazier(C, x, 3.35, 1.3, { s: 1.3, i: 65, r: 22, col: false, k: 1.1, dz: 1.0 });
    K.moorRing(g, x, 1.9, 2.3, 1.6);
    C.solid(x - 1.3, -3, -1, x + 1.3, 3, 2.6, TAG);
    C.solid(s * f.hw, -3, -4, s * (W + 2), 5, 0.4, TAG);
  }
  // a raised portcullis, its teeth showing under the crown
  if (lod < 2) {
    g.mat(M('iron')); const y0 = 7.0;
    for (let x = -4.4; x <= 4.41; x += 0.55) { const t = f.top(x); if (t < y0 + 0.3) continue; g.box(x - 0.05, y0, -1.6, x + 0.05, t + 0.2, -1.5, 'Y'); if (!lod) { g.push().move(x, y0, -1.55).rotX(Math.PI); g.taper(0, 0, 0, 0.3, 0.1, 0.1, 0, 0); g.pop(); } }
    for (let y = y0 + 0.35; y < 9; y += 0.6) { const h = f.half(y); g.box(-h, y - 0.05, -1.62, h, y + 0.05, -1.48); }
  }
  g.pop();
}

// ------------------------------------------------------------------ quay
function quay(C, g, Ba, lay, lod) {
  const { E, y, Q } = Ba;
  const poly = [...E, ...Ba.back];
  // paving
  g.mat(M('flags'));
  g.frame([0, 0, 0], [1, 0, 0], [0, 0, -1], [0, 1, 0]);
  g.fill(poly.map((p) => [p[0], -p[1]]), y);
  g.pop();
  // closing returns at the two free ends
  const edges = [[[-15.5, -22], E[0]], ...E.slice(0, -1).map((p, i) => [p, E[i + 1]]), [E[E.length - 1], [-1, 21]]];
  edges.forEach(([a, b], i) => {
    const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz), ux = dx / l, uz = dz / l;
    // water on the right of travel: normal (-uz, ux)
    g.wall(a[0], 0, a[1], -uz, ux); // local +x = travel direction
    g.mat(M('block'));
    wallStrip(g, -0.05, l + 0.05, 0, [[-6, 0.5, 0.4, 0.6, 0.5], [-1.5, 0.7, 0.4, 0.7, 0.15], [0.1, 0.85, 0.4, 0.75, 0], [y - 0.3, 0.9, 0.1, 0.95, 0]]);
    // coping stones
    g.mat(M('slab'));
    if (lod === 0) {
      let s = -0.1, k = 0;
      while (s < l) { const w = Math.min(l + 0.1 - s, 1.0 + hash(k, i, 3) * 0.9), t = 0.88 + hash(k, i, 5) * 0.22; g.tint(t); g.uvOff(k * 1.7, 0); bx(g, s + 0.008, y - 0.32, -0.75, s + w - 0.008, y + 0.03 + hash(k, i) * 0.012, 0.1, 0.04, 'yz'); s += w; k++; }
      g.tint(1).uvOff(0, 0);
    } else g.box(-0.1, y - 0.32, -0.75, l + 0.1, y + 0.03, 0.1, 'yz');
    // fenders and rings
    if (lod < 2 && i > 0 && i < edges.length - 1 && i !== 2) {
      const m = Math.floor(l / 3.6);
      for (let k = 0; k < m; k++) {
        const s = ((k + 0.5) / m) * l;
        g.mat(M('timber')).tint(0.8).damp(0.6); bx(g, s - 0.14, -1.5, 0, s + 0.14, y - 0.36, 0.22, 0.03, 'yz'); g.tint(1).damp(0);
        if (k % 2 === 0) K.moorRing(g, s + 0.9, y - 0.5, 0.02, 0.9);
      }
    }
    g.pop();
  });

  // water stairs in front of the landing
  Q.push(g);
  const e = Ba.edge, sw = 5.0, rise = 2.6, run = 5.0;
  g.at(0, y - rise, e + run);
  g.mat(M('steps'));
  K.flight(g, sw, rise, run, { riser: 0.2, seed: 4, k: 6, wear: 0.04, damp: (h) => 0.4 * sstep(0.7, 0, h - rise + y), base: -3 });
  g.pop();
  // the top tread meets the coping
  for (const s of [-1, 1]) {
    // cheek walls stepping down with the flight
    const x0 = s * sw / 2, x1 = s * (sw / 2 + 0.9);
    g.mat(M('course')).damp(0.2).grime(0.3);
    g.slabX([[e - 0.2, -5], [e + run + 0.3, -5], [e + run + 0.3, -0.4], [e + 1.0, y + 0.25], [e - 0.2, y + 0.25]], Math.min(x0, x1), Math.max(x0, x1));
    g.damp(0);
    g.mat(M('dressed'));
    g.slabX([[e - 0.25, y + 0.2], [e + 1.0, y + 0.2], [e + run - 0.4, -0.25], [e + run - 0.4, -0.05], [e + 1.05, y + 0.42], [e - 0.25, y + 0.42]], Math.min(x0, x1) - 0.07, Math.max(x0, x1) + 0.07);
    g.mat(M('course')); bx(g, x0 - s * 0.1, -5, e + run - 0.6, x1 + s * 0.1, 1.1, e + run + 0.4, 0.08); g.grime(0);
    g.mat(M('dressed'));
    bx(g, x0 - s * 0.16, 1.1, e + run - 0.66, x1 + s * 0.16, 1.3, e + run + 0.46, 0.05, '');
    bx(g, x0 + s * 0.05, 1.3, e + run - 0.45, x1 - s * 0.05, 1.6, e + run + 0.25, 0.04);
    bx(g, x0 - s * 0.12, 1.6, e + run - 0.62, x1 + s * 0.12, 1.75, e + run + 0.42, 0.04, '');
    K.brazier(C, s * (sw / 2 + 0.45), 1.75, e + run - 0.1, { s: 0.8, i: 45, r: 18, col: false, k: 0.75 });
    C.solid(x0, -4, e, x1, 1.0, e + run + 0.4, TAG);
  }
  C.ramp([0, y - rise, e + run], [0, y, e], sw, TAG);
  g.pop();

  // colliders for the paved area
  if (C.rec) {
    const yb = -4;
    C.solid(-15.5, yb, -22, 29, y, Ba.nz, TAG);
    C.solid(-1, yb, Ba.sz, 29, y, 21, TAG);
    Q.push(g); C.solid(-6.4, yb, -9, 8.6, y, e, TAG); g.pop();
    // fill the wedge behind the head with strips
    const xAt = (zz) => { for (let i = 1; i < E.length - 2; i++) { const a = E[i], b = E[i + 1]; if (zz >= a[1] && zz <= b[1]) return lerp(a[0], b[0], (zz - a[1]) / (b[1] - a[1])); } return 15; };
    for (let z = Ba.nz; z < Ba.sz - 0.01; z += 1.0) { const z1 = Math.min(Ba.sz, z + 1.0); C.solid(Math.max(xAt(z), xAt(z1)), yb, z, 27, y, z1, TAG); }
  }
}

// ------------------------------------------------------------------ stair portal and arcades
function facade(C, g, Ba, lod) {
  const { Q, y, pz, portal: f } = Ba, n = g.L(16, 10, 6);
  Q.push(g); g.move(0, y, pz);
  const W = 10.5, H = 11;
  const top = (x) => H + 3.4 * Math.max(0, 1 - Math.abs(x) / 6.5) - Math.max(0, Math.abs(x) - 8) * 0.8;
  const side = archCurve(1.1, 1.4, 2.8, 'point'), NX = 7.1;
  // main wall
  g.mat(M('block')).tint(1.05);
  const holes = [{ x: 0, y0: 0, f }, { x: -NX, y0: 0.9, f: side, dy: 0.9 }, { x: NX, y0: 0.9, f: side, dy: 0.9 }];
  archWall(g, -W, W, -0.5, 8, holes, 0, n);
  for (let i = 0; i < 14; i++) { const a = lerp(-W, W, i / 14), b = lerp(-W, W, (i + 1) / 14); g.quad([a, 8, 0], [b, 8, 0], [b, top(b), 0], [a, top(a), 0]); g.quad([a, top(a), 0], [b, top(b), 0], [b, top(b) + 1.5, -10], [a, top(a) + 1.5, -10]); }
  for (const s of [-1, 1]) { const x = s * W; if (s > 0) g.quad([x, -0.5, 0], [x, -0.5, -10], [x, top(x) + 1.5, -10], [x, top(x), 0]); else g.quad([x, -0.5, -10], [x, -0.5, 0], [x, top(x), 0], [x, top(x) + 1.5, -10]); }
  g.tint(1);
  // deep reveal of the portal
  g.mat(M('course')); soffit(g, f, -2.2, 0, n, -0.2, 0.75);
  // three receding orders
  g.mat(M('dressed'));
  ring(g, f, 0.55, -0.6, 0.15, { n: 17, bev: 0.05, seed: 41, cheap: true });
  const f2 = archCurve(f.hw + 0.55, f.rise + 0.6, f.spring, 'point'), f3 = archCurve(f.hw + 1.15, f.rise + 1.25, f.spring, 'point');
  g.tint(0.95); ring(g, f2, 0.6, -0.2, 0.6, { n: 19, bev: 0.06, seed: 42, cheap: true });
  g.tint(1.05); ring(g, f3, 0.75, -0.2, 1.05, { n: 21, bev: 0.08, seed: 43, key: true, keyOut: 0.15, alt: 0.88, grime: 0.4 });
  g.tint(1);
  if (lod < 2) g.sweep(archPath(f3, n, null, 0.78), [[0, 0.9, 0.6], [0.08, 1.3], [0.3, 1.3], [0.4, 0.0, 0.8]]);
  for (const s of [-1, 1]) {
    // clustered jamb shafts
    g.mat(M('course')); g.box(s * f.hw, -0.2, -0.2, s * (f.hw + 1.9), f.spring, 0.5, 'yzY');
    g.mat(M('dressed'));
    g.box(s * (f.hw + 1.15), -0.2, 0.4, s * (f.hw + 1.9), f.spring, 0.95, 'yzY');
    bx(g, s * (f.hw - 0.1), -0.2, -0.3, s * (f.hw + 2.1), 0.6, 1.2, 0.06);
    bx(g, s * (f.hw - 0.15), f.spring - 0.35, -0.3, s * (f.hw + 2.15), f.spring, 1.25, 0.06, '');
    if (lod < 2) for (const [o, z, r] of [[0.3, 0.55, 0.2], [0.85, 0.75, 0.22], [1.5, 1.05, 0.2]]) {
      g.cyl(s * (f.hw + o), 0.6, z, r, r, f.spring - 0.95, g.L(10, 6), { top: false });
      if (!lod) { g.lathe([[r * 1.5, 0.6], [r * 1.4, 0.75], [r, 0.9]], { x: s * (f.hw + o), z, seg: 10 }); g.lathe([[r, f.spring - 0.8], [r * 1.2, f.spring - 0.7], [r * 1.6, f.spring - 0.35]], { x: s * (f.hw + o), z, seg: 10 }); }
    }
    // side niches
    g.at(s * NX, 0.9, 0);
    g.mat('cave_stone').ao(0.6); soffit(g, side, -1.2, 0, 10, 0, 0.7); g.fill(archPath(side, 10, 0), -1.2); g.ao(1);
    g.mat(M('dressed')); ring(g, side, 0.4, -0.3, 0.2, { n: 11, bev: 0.04, seed: 50 + s, cheap: true, key: true });
    for (const k of [-1, 1]) jamb(g, k, side.hw, 0.4, 0, side.spring, -0.3, 0.2, { course: 0.65, seed: 52 + k });
    bx(g, -1.6, -0.3, -1.2, 1.6, 0, 0.45, 0.05, '');
    g.mat(M('dressed')); bx(g, -0.6, 0, -1.1, 0.6, 0.5, -0.1, 0.05);
    if (!statue(C, g, 0, 0.5, -0.6, 2.9, s < 0 ? 2 : 3)) g.mat(M('dressed')).lathe([[0.45, 0.5], [0.45, 0.8], [0.28, 1.0], [0.24, 2.0], [0.55, 2.4], [0.6, 2.6], [0, 2.6]], { z: -0.6, seg: 10 });
    g.pop();
    // outer buttress
    g.at(s * 9.8, 0, 0);
    g.mat(M('block')); g.taper(0, 0.6, -0.5, 6, 1.8, 2.4, 1.4, 1.6, -0.3, 0, '');
    g.mat(M('dressed')); g.slabX([[-0.6, 6], [1.15, 6], [-0.6, 8.2]], -0.75, 0.75);
    g.pop();
    // brazier on a pedestal flanking the way in
    g.mat(M('dressed')); bx(g, s * 3.9 - 0.6, -0.1, 2.0, s * 3.9 + 0.6, 0.5, 3.2, 0.06);
    K.brazier(C, s * 3.9, 0.5, 2.6, { s: 1.05, i: 60, r: 20, k: 0.95, dz: 0.8 });
    C.solid(s * f.hw, -0.5, -6, s * (W + 1), 8, 1.1, TAG);
  }
  // gable hood over the portal, carried on pinnacled shafts, with a roundel
  g.mat(M('dressed'));
  const gy = 7.4, gw = 5.0, gh = 6.0;
  for (const s of [-1, 1]) {
    g.sweep(s < 0 ? [[-gw, gy], [0, gy + gh]] : [[0, gy + gh], [gw, gy]], [[-0.2, 0, 0.6], [-0.2, 0.5], [0.25, 0.55], [0.35, 0]]);
    bx(g, s * gw - 0.4, -0.2, -0.1, s * gw + 0.4, gy + 0.6, 0.7, 0.06, 'yz');
    bx(g, s * gw - 0.5, -0.2, -0.1, s * gw + 0.5, 0.7, 0.82, 0.06, 'yz');
    bx(g, s * gw - 0.5, gy + 0.6, -0.1, s * gw + 0.5, gy + 0.85, 0.82, 0.05, 'z');
    g.taper(s * gw, 0.35, gy + 0.85, gy + 3.2, 0.8, 0.8, 0, 0);
    C.solid(s * gw - 0.5, 0, -0.1, s * gw + 0.5, 3, 0.8, TAG);
  }
  if (lod < 2) {
    g.at(0, 10.75, 0);
    const c = []; for (let i = 0; i < 20; i++) { const a = -(i / 20) * TAU; c.push([Math.cos(a) * 0.8, Math.sin(a) * 0.8]); }
    g.sweep(c, [[0, 0, 0.6], [0.05, 0.3], [0.28, 0.3], [0.38, 0]], { closed: true });
    g.mat(M('glow_soft')).group(GROUP).disc(0, 0, 0.05, 0.8, 16); g.group(null);
    g.mat(M('iron')); for (let i = 0; i < 4; i++) { g.push().rotZ((i * Math.PI) / 4); g.box(-0.8, -0.04, 0.05, 0.8, 0.04, 0.14, 'z'); g.pop(); }
    g.pop();
  }
  // string course
  if (lod < 2) for (const s of [-1, 1]) { g.mat(M('dressed')); g.mould(Math.min(s * 5.4, s * W), Math.max(s * 5.4, s * W), [[-0.1, 6.6, 0.6], [0.25, 6.75], [0.3, 7.0], [-0.1, 7.2]]); }
  // hanging lantern before the portal
  g.mat(M('iron')); if (lod < 2) { g.beam([0, 8.3, 0.8], [0, 8.3, 3.2], 0.1); g.beam([0, 7.6, 1.2], [0, 8.3, 2.4], 0.07); }
  K.lantern(C, 0, 6.6, 3.0, { s: 2.2, hang: 0.6, i: 55, r: 20, dz: 1.0 });
  g.pop();

  // blind arcade retaining the rock behind the north quay
  Ba.arcades.forEach(([a, b, n], i) => arcadeRun(C, g, a, b, y, n, lod, i + 1));
}

/** Instanced kit statue overridden with interior stone. */
function statue(C, g, x, y, z, h, v) {
  const name = C.has('stat' + v) ? 'stat' + v : C.has('stat0') ? 'stat0' : null;
  if (!name || !L.hasSculpt()) return false;
  C.put(name, x, y, z, { s: h / 2.4, mat: M('dressed') }); C.count('statues');
  return true;
}

/** Retaining arcade from a to b; faces right of travel. */
function arcadeRun(C, g, a, b, y, n, lod, seed) {
  const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz), ux = dx / l, uz = dz / l, bw = l / n;
  g.wall(a[0], y, a[1], -uz, ux);
  const f = archCurve(bw / 2 - 0.7, 1.7, 2.6), H = 5.6, seg = g.L(10, 6, 4);
  const holes = []; for (let i = 0; i < n; i++) holes.push({ x: (i + 0.5) * bw, y0: 0, f });
  g.mat('cave_stone'); archWall(g, -1, l + 1, -0.5, H, holes, 0, seg);
  g.quad([-1, H, 0], [l + 1, H, 0], [l + 1, H + 2.5, -7], [-1, H + 2.5, -7]);
  g.quad([-1, -0.5, -7], [-1, -0.5, 0], [-1, H, 0], [-1, H + 2.5, -7]); g.quad([l + 1, -0.5, 0], [l + 1, -0.5, -7], [l + 1, H + 2.5, -7], [l + 1, H, 0]);
  holes.forEach((h, i) => {
    g.at(h.x, 0, 0);
    g.mat(M('block')).ao(0.65); soffit(g, f, -1.6, 0, seg, 0, 0.8); g.ao(0.5).fill(archPath(f, seg, 0), -1.6); g.ao(1);
    g.mat(M('flags')).ao(0.7).floor(-f.hw, -1.6, f.hw, 0.01, 0.005); g.ao(1);
    g.mat(M('dressed')).tint(0.95); ring(g, f, 0.45, -0.3, 0.15, { n: 11, bev: 0.04, seed: seed * 10 + i, cheap: true, key: true }); g.tint(1);
    const r = hash(i, seed, 9);
    if (r < 0.3 && lod < 2) { // plank door
      g.mat(M('oak')).tint(0.8).fill(archPath(archCurve(0.9, 0.9, 1.8), 8, 0), -1.55); g.tint(1);
      g.mat(M('iron')); for (const yy of [0.5, 1.6]) g.box(-0.85, yy, -1.55, 0.6, yy + 0.1, -1.5, 'z');
    } else if (r < 0.7) { K.barrel(C, -0.8, 0, -0.9); K.barrel(C, 0.0, 0, -1.1, 0.95); K.crate(C, 0.9, 0, -0.8, 1, 0.3); }
    else { K.crate(C, -0.6, 0, -0.9, 1.2, 0.1); K.crate(C, -0.5, 0.96, -0.9, 0.9, 0.5); K.sack(g, 0.7, 0, -0.8, 1.2); K.sack(g, 0.9, 0, -0.3); }
    g.pop();
  });
  g.mat(M('dressed'));
  if (lod < 2) g.mould(-1, l + 1, [[-0.1, H - 0.5, 0.6], [0.3, H - 0.3], [0.35, H], [-0.2, H + 0.1]]);
  for (let i = 0; i <= n; i++) {
    const x = i * bw;
    g.mat(M('course')); bx(g, x - 0.45, -0.3, -0.1, x + 0.45, H - 0.5, 0.5, 0.05, 'yz');
    g.mat(M('dressed')); bx(g, x - 0.55, -0.3, -0.1, x + 0.55, 0.5, 0.62, 0.05, 'yz');
    if (i > 0 && i < n && (i % 2 === 1)) K.torch(C, x, 2.4, 0.5, { s: 1.4, k: 0.6, i: 34, r: 15, out: 1.6 });
  }
  C.solid(-1, -0.5, -5, l + 1, H, -0.6, TAG);
  for (let i = 0; i <= n; i++) C.solid(i * bw - 0.7, -0.5, -1, i * bw + 0.7, H, 0.5, TAG);
  g.pop();
}

// ------------------------------------------------------------------ jetties
function jetties(C, g, Ba, lay, lod) {
  const deck = 0.62;
  lay.piers.forEach((p, pi) => {
    const len = Math.abs(p.z1 - p.z0), hw = p.w / 2;
    g.at(p.x, 0, p.z0, p.dir > 0 ? 0 : Math.PI); // +z runs out along the pier
    // planks
    g.mat(M('timber_h'));
    if (lod === 0) {
      let z = 0.15, k = 0;
      while (z < len) {
        const w = 0.24 + hash(k, pi) * 0.08, t = 0.8 + hash(k, pi, 2) * 0.35, j = (hash(k, pi, 3) - 0.5) * 0.1, dy = (hash(k, pi, 4) - 0.5) * 0.015;
        g.tint(t, t * 0.97, t * 0.92).uvOff(hash(k, pi, 5) * 4, 0.05);
        g.box(-hw - j, deck - 0.06 + dy, z, hw + j * 0.5, deck + dy, z + w - 0.015, 'y');
        z += w; k++;
      }
      g.tint(1).uvOff(0, 0);
    } else g.box(-hw, deck - 0.08, 0, hw, deck, len, '');
    // step down from the quay
    g.mat(M('timber_h')).box(-hw, deck, 0.1, hw, deck + 0.2, 0.5, 'y');
    g.mat(M('timber')).tint(0.75);
    for (const s of [-1, 1]) g.box(s * (hw - 0.2) - 0.08, deck - 0.3, 0, s * (hw - 0.2) + 0.08, deck - 0.06, len, 'Y');
    g.tint(1);
    const nb = 3;
    for (let i = 0; i <= nb; i++) {
      const z = lerp(0.9, len - 0.15, i / nb);
      if (lod < 2) { g.mat(M('timber')).tint(0.7).box(-hw - 0.15, deck - 0.45, z - 0.09, hw + 0.15, deck - 0.3, z + 0.09); g.tint(1); }
      for (const s of [-1, 1]) K.pile(g, s * (hw + 0.12), z, -5.5, deck + (i === nb ? 1.3 : i === 1 ? 0.75 : 0.35), 0.13, pi * 10 + i * 2 + s, { band: i === nb, rope: i === 1 });
    }
    if (pi % 2 === 0 || pi === 3) K.lampPost(C, 0, deck, len - 0.5, { h: 2.6, yaw: Math.PI, i: 30, r: 15 });
    C.solid(-hw, -3, 0, hw, deck, len, TAG);
    C.solid(-hw, deck, 0, hw, deck + 0.2, 0.5, TAG);
    g.pop();
  });
  // a few lone mooring posts out in the basin, clear of the fairway
  [[-11, 7.0], [-5.5, 9.8]].forEach(([x, z], i) => {
    for (let k = 0; k < 3; k++) { const a = k * 2.1 + i; K.pile(g, x + Math.cos(a) * 0.2, z + Math.sin(a) * 0.2, -5.5, 1.5 + k * 0.25, 0.15, 70 + i * 3 + k, { lean: 0.08, band: true, rope: k === 0 }); }
    C.pillar(x, -3, z, 0.4, 5, TAG);
  });
}

// ------------------------------------------------------------------ furnishing, lights, anchors
function furnish(C, g, Ba, lay, lod) {
  const { y, Q, nz, sz, F } = Ba;
  // bollards at every tie on the quay, and berth anchors
  lay.berths.forEach((b, i) => {
    if (b.tie[1] > y) K.bollard(C, b.tie[0], y, b.tie[2], 0.85);
    if (C.rec) { const t = g.tp(...b.tie).map((v) => +v.toFixed(2)); C.anchor('harbour_berth_' + (i + 1), b.x, 0, b.z, ['harbour', 'mooring', 'berth'], { yaw: b.yaw, extra: { tie: t } }); }
  });
  // chain-hung stone posts along the exposed south-east edge
  const run = (a, b, n) => {
    let prev = null;
    for (let i = 0; i <= n; i++) {
      const x = lerp(a[0], b[0], i / n), z = lerp(a[1], b[1], i / n);
      K.bollard(C, x, y, z, 1.0, 1);
      const p = [x, y + 0.72, z]; if (prev) K.chain(g, prev, p, 0.35, 0.13); prev = p;
    }
  };
  const inset = (i, t, d = 0.45) => { const a = Ba.E[i], b = Ba.E[i + 1], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz); return [lerp(a[0], b[0], t) + (dz / l) * d, lerp(a[1], b[1], t) - (dx / l) * d]; };
  run(inset(2, 0.25), inset(2, 0.95), 1); run(inset(3, 0.08), inset(3, 0.92), 2);
  run([-15, nz - 0.45], [-15, nz - 2.6], 1);

  // heavy mooring chains: swags between the gate piers and the wall, and a hoist chain over the north quay
  for (const s of [-1, 1]) {
    const z = Ba.gateZ + s * (Ba.gate.hw + 2.6);
    K.chain(g, [Ba.gateX + 2.4, 2.9, z + s * 1.0], [Ba.gateX + 0.1, 5.5, z + s * 3.2], 0.8, 0.24);
  }
  {
    const [a, b, n] = Ba.arcades[0], bw = (b[0] - a[0]) / n;
    for (const i of [1, 3]) { const x0 = a[0] + i * bw; K.chain(g, [x0, y + 4.9, a[1] + 0.6], [x0 + bw, y + 4.9, a[1] + 0.6], 1.1, 0.18); }
  }
  // great corona over the basin
  const R = Ba.roof;
  K.corona(C, 3, 8.2, -1.5, 2.6, R(3, -1.5) + 0.8, { n: 14, i: 95, r: 20 });
  // cool fill off the water so the vault reads against the firelight; no glint, as it has no visible source
  light(C, -10, 6, 4, 170, 28, { color: [0.4, 0.66, 1.0], flicker: 0, size: 6, vol: 0.15, spec: 0 });
  light(C, 6, 8, 9, 110, 22, { color: [0.4, 0.85, 0.85], flicker: 0, size: 6, vol: 0.15, spec: 0 });
  light(C, -6, 9, -9, 100, 20, { color: [0.5, 0.62, 1.0], flicker: 0, size: 6, vol: 0.1, spec: 0 });

  // lamp on the south quay and a brazier at the end of the north arm
  K.brazier(C, 13.0, y, 13.2, { s: 1.1, i: 48, r: 18, k: 0.95 });
  K.lampPost(C, -14.4, y, nz - 1.0, { h: 2.8, yaw: 0.6, i: 0 });

  // cargo
  K.barrel(C, -8.6, y, -14.2); K.barrel(C, -7.85, y, -14.4); K.barrel(C, -8.3, y, -13.5, 0.9); K.barrel(C, -6.6, y, -14.0, 1, true);
  K.crate(C, 4.5, y, -14.3, 1.3, 0.2); K.crate(C, 5.7, y, -14.4, 1.1, -0.1); K.crate(C, 4.6, y + 1.04, -14.3, 1.0, 0.6);
  K.trunk(C, ...tp(Ba, -6.2, -2.6), Q.yaw + 0.4); K.trunk(C, ...tp(Ba, -6.9, -1.6), Q.yaw - 0.3, 0.9);
  { const t = tp(Ba, -6.2, -2.6); K.trunk(C, t[0], y + 0.5, t[2], Q.yaw + 0.7, 0.8); }
  K.coil(g, -1.5, y, nz - 0.9); K.coil(g, 9.5, y, sz + 1.0, 1.1); K.coil(g, -9, y, nz - 1.1, 0.9);
  K.barrel(C, 3, y, 14.3); K.crate(C, 8.5, y, 14.4, 1.2, 0.4); K.sack(g, 9.6, y, 14.3, 1.2); K.sack(g, 10.2, y, 14.6);
  // oars leaning on the wall
  if (lod === 0) for (let i = 0; i < 4; i++) { const x = -3.6 + i * 0.3; g.mat(M('oak')).beam([x, y, -14.6], [x + 0.1, y + 2.6, -15.05], 0.05); g.beam([x, y + 0.05, -14.61], [x + 0.02, y + 0.7, -14.72], 0.16, 0.025); }
  // capstan
  if (lod < 2) {
    const [cx, , cz] = tp(Ba, 6.5, -0.8);
    g.at(cx, y, cz, 0.3);
    g.mat(M('oak')).lathe([[0.5, 0], [0.5, 0.1], [0.32, 0.25], [0.28, 0.6], [0.4, 0.8], [0.42, 1.0], [0, 1.05]], { seg: 10 });
    for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; g.beam([Math.cos(a) * 0.3, 0.9, Math.sin(a) * 0.3], [Math.cos(a) * 1.2, 0.95, Math.sin(a) * 1.2], 0.07); }
    g.mat(M('rope')).lathe([[0.3, 0.3], [0.36, 0.4], [0.34, 0.55], [0.29, 0.6]], { seg: 10 });
    C.pillar(0, 0, 0, 0.5, 1, TAG);
    g.pop();
  }
  if (C.rec) {
    C.anchor('harbour_quay', ...tp(Ba, 2.5, 2.5), ['harbour', 'landing'], { yaw: Q.yaw });
    C.anchor('harbour_quay_north', -4, y, nz - 2.2, ['harbour', 'landing']);
    C.anchor('harbour_bats', -8, R(-8, 6) - 1, 6, ['harbour', 'bats']);
    C.anchor('harbour_basin', 0, 0, 0, ['harbour', 'water']);
  }
}
function tp(Ba, x, z) { const p = Ba.q(x, z); return [p[0], Ba.y, p[1]]; }
