// Sea stacks off Raven Head. Each is one fused mass of shafts cut by the headland's shared bedding
// and joint sets, notched at the waterline and skirted with fallen blocks.
import { rng, sat, mix, clamp, n2, n3, smin, smax } from './noise.js';
import { Crags, planes } from './crags.js';
import { panelFace, breaks, findIn, h01, facets, GRAIN } from './geology.js';
import { simplify } from './simplify.js';
import { surfaceNets, vertexNormals, creaseSplit, dropIslands } from './mesher.js';

// The opening cinematic's boat course past the stacks; the camera rides up to 4 m to starboard.
const COURSE = [[528, 950], [517, 928], [506, 906], [495, 885], [484, 867], [472, 854], [459, 844], [447, 835], [438, 825], [432, 812], [428, 797], [424, 780], [419, 760], [412, 732]];
export function courseDist(x, z) {
  let m = 1e9;
  for (let i = 1; i < COURSE.length; i++) {
    const [ax, az] = COURSE[i - 1], [bx, bz] = COURSE[i], dx = bx - ax, dz = bz - az;
    const t = sat(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz));
    m = Math.min(m, Math.hypot(x - ax - dx * t, z - az - dz * t));
  }
  return m;
}

/** A fallen block: a chipped, tilted slab whose underside runs down out of sight. */
export function talusBlock(R, x, y, z, r, flat = 0.7) {
  const P = planes(), yaw = R() * 6.283, tx = R.range(-0.4, 0.4), tz = R.range(-0.4, 0.4);
  const add = (a, b, c, d) => { const l = Math.hypot(a, b, c); P(a, b, c, x + (a / l) * d, y + (b / l) * d, z + (c / l) * d); };
  add(tx, 1, tz, r * flat);
  const sides = R.int(5, 6), el = R.range(0.7, 1);
  for (let i = 0; i < sides; i++) {
    const a = yaw + (i / sides) * 6.283 + R.range(-0.35, 0.35);
    const k = 1 / Math.hypot(Math.cos(a - yaw), Math.sin(a - yaw) / el);
    add(Math.cos(a), R.range(0.15, 0.5), Math.sin(a), r * k * R.range(0.8, 1.05));
  }
  for (let i = 0; i < 4; i++) { const a = R() * 6.283; add(Math.cos(a), R.range(0.6, 1.5), Math.sin(a), r * R.range(0.68, 0.88) * mix(1, flat, 0.5)); }
  P(0, -1, 0, x, y - r * 2 - 14, z);
  return { x, z, r: r * 2.2 + 8, y1: y + r * 1.4, y0: y - r * 2 - 14, p: P.done(), id: R(), bed: R(), open: true };
}

export function stackMesh(st, seed, s, keep = 1) {
  const R = rng(seed), H = st.height * 1.02, r0 = st.radius;
  // same draws as the first version, so lean and elongation are unchanged
  const lean = [R.range(-0.12, 0.12), R.range(-0.12, 0.12)], ph = R() * 10, elong = R.range(0.75, 1.0), rot = R() * 3;
  const [cx, cz] = st.center, bot = -10;
  const cr = Math.cos(rot), sr = Math.sin(rot);
  const ell = (nx, nz) => { const u = nx * cr + nz * sr, v = -nx * sr + nz * cr; return 1 / Math.hypot(u, v / elong); };
  const unit = clamp(r0 / 12, 0.8, 1.3);
  // shared bedding for the whole stack
  const WB = breaks(-16, H + 14, 3.4 * unit, 0.6, seed * 13 + 1);
  const nW = WB.length - 1;
  // beds gather into packages; package boundaries are where the big steps happen
  const pkg = new Int32Array(nW), pkgStart = [];
  for (let j = 0, p = -1, left = 0; j < nW; j++) { if (left-- <= 0) { p++; left = R.int(1, 4); pkgStart.push(j); } pkg[j] = p; }
  const nP = pkgStart.length;
  const hard = Array.from({ length: nW }, () => R() - 0.5);
  const pkgHard = Array.from({ length: nP }, () => R() - 0.5);
  // the taper is taken up in a few decisive set-backs at package boundaries
  const vis = []; for (let p = 0; p < nP; p++) if (WB[pkgStart[p]] > 4 && WB[pkgStart[p]] < H * 0.92) vis.push(p);
  const setbacks = (total, n, jit = 0.3) => {
    const at = new Float32Array(nP + 1); let sum = 0; const pick = [];
    for (let i = 0; i < n && vis.length; i++) { const p = vis[Math.floor(R() * vis.length)], v = R.range(0.5, 1.5); pick.push([p, v]); sum += v; }
    for (const [p, v] of pick) at[p] += (v / sum) * total;
    const o = new Float32Array(nP); let acc = total * 0.45;
    for (let p = 0; p < nP; p++) { acc -= at[p]; o[p] = acc + (R() - 0.5) * jit * total * 0.3; }
    return o;
  };
  // master joint planes (positions along the two grain axes), shared by every lobe
  const JU = breaks(-r0 * 3, r0 * 3, 5.0 * unit, 0.55, seed * 13 + 2), JV = breaks(-r0 * 3, r0 * 3, 5.8 * unit, 0.55, seed * 13 + 3);
  const ca = Math.cos(GRAIN.yaw), sa = Math.sin(GRAIN.yaw);
  const wOf = (dx, y, dz) => y + dx * GRAIN.dip[0] + dz * GRAIN.dip[1];

  // ---- lobes: a main shaft and buttresses, all rising from the bed ----
  const lobes = [];
  const mkLobe = (ox, oz, rad, top, nf, taper) => {
    const L = { ox, oz, rad, top, faces: [], taper };
    const a0 = GRAIN.yaw + R.range(-0.15, 0.15);
    const lobeSet = setbacks(taper * H * 0.35, 3);
    for (let m = 0; m < nf; m++) {
      const a = a0 + (m / nf) * 6.2832 + R.range(-0.2, 0.2), nx = Math.cos(a), nz = Math.sin(a), tx = -nz, tz = nx;
      const rho = rad * ell(nx, nz) * R.range(0.84, 1.1);
      // joints crossing this face: use whichever master set cuts it more squarely
      const du = tx * ca + tz * sa, dv = -tx * sa + tz * ca;
      const useU = Math.abs(du) > Math.abs(dv), J = useU ? JU : JV, dd = useU ? du : dv;
      const px = ox + nx * rho, pz = oz + nz * rho, c0 = useU ? px * ca + pz * sa : -px * sa + pz * ca;
      const span = rad * 1.6;
      let S = J.map((b) => (b - c0) / dd).filter((t) => Math.abs(t) < span).sort((p, q) => p - q);
      S = S.filter((t, i, A) => i === 0 || t - A[i - 1] > 3.5 * unit);
      S = [-span * 3, ...S, span * 3];
      const ns = S.length - 1;
      // per segment and package, offsets accumulate downward so that lower rock carries upper rock
      const faceBias = (R() - 0.5) * 0.1 * rad;
      const segOff = [];
      const A = Math.max(rad, r0 * 0.75) * 0.14;
      const faceOff = setbacks(taper * H * R.range(0.25, 0.6), R.int(2, 3), 0.5);
      for (let i = 0; i < ns; i++) {
        const col = new Float32Array(nP), own = setbacks(A * R.range(0.4, 1.2), R.int(1, 3), 0.2);
        const segBias = (R() - 0.5) * A * 1.2; let walk = 0;
        for (let p = nP - 1; p >= 0; p--) {
          col[p] = segBias + own[p] + walk;
          const r = R(); walk = clamp(walk + (r < 0.55 ? 0 : r < 0.85 ? A * R.range(0.2, 0.6) : -A * R.range(0.15, 0.35)), -A * 0.5, A * 0.6);
        }
        segOff.push(col);
      }
      for (let p = 0; p < nP; p++) for (let i = 1; i < ns - 1; i++) { const lo = Math.min(segOff[i - 1][p], segOff[i + 1][p]) - A * 0.4; if (segOff[i][p] < lo) segOff[i][p] = lo; }
      const bat = taper * R.range(0.1, 0.4);
      const fs = seed * 1000 + lobes.length * 50 + m;
      // final stand-off per segment and package; walking down, no course juts far past the one beneath
      const stand = [];
      for (let i = 0; i < ns; i++) {
        const col = new Float32Array(nP);
        for (let p = nP - 1; p >= 0; p--) {
          const ii = h01(i >> 1, p, 8, fs) < 0.45 ? i & ~1 : i, y = clamp(WB[pkgStart[p]] + 3, 0, H) - H * 0.4;
          const nom = -taper * y, dev = lobeSet[p] + segOff[ii][p] + faceOff[p] - bat * y - nom + pkgHard[p] * 0.8 * unit;
          col[p] = nom + clamp(dev, -A * 1.3, A * 1.4);
          if (p < nP - 1) col[p] = Math.max(col[p], col[p + 1] - 0.5 * unit);
        }
        stand.push(col);
      }
      const F = panelFace(S, WB, (i, j, P) => {
        const p = pkg[j], y = P.cw;
        const segRun = h01(i, p, 0, fs), r1 = h01(i, j, 1, fs), r2 = h01(i >> 1, p, 2, fs), r3 = h01(i, p, 3, fs);
        const sub = h01(i >> 1, p, 4, fs) < 0.4 ? 0.9 : 0.2; // some packages are massive, others thinly bedded
        P.off = rho + faceBias + stand[i][p] + (hard[j] * 1.0 + (r1 - 0.5) * 0.8) * unit * sub;
        P.ts = h01(i >> 1, p, 8, fs) >= 0.45 ? (h01(i, p, 2, fs) - 0.5) * 0.36 : (r2 - 0.5) * 0.12; P.tw = -(r3 - 0.25) * 0.16 - (sub > 0.5 ? (r1 - 0.2) * 0.2 : 0);
        P.ch = (0.2 + 1.1 * h01(i, p, 5, fs) * h01(i, j, 7, fs)) * unit;
        P.tone = segRun * 0.5 + h01(i, 0, 6, fs) * 0.5;
      }, { reach: 5 * unit });
      L.faces.push({ nx, nz, tx, tz, F, rho });
    }
    // cap: tilted with the bedding, broken into a few steps along the master joints
    L.capT = [(R() - 0.5) * 0.6, (R() - 0.5) * 0.6];
    L.capSeed = seed * 31 + lobes.length;
    L.shoulder = R.range(0.8, 1.5);
    lobes.push(L);
    return L;
  };

  const taper = (0.3 * r0) / H;
  const sa0 = R() * 6.283;
  // a cluster of shafts on the same grain: the tallest off centre, the rest stepping down around it
  mkLobe(-Math.cos(sa0) * r0 * 0.2, -Math.sin(sa0) * r0 * 0.2, r0 * 0.92, H * 1.0, 6, taper);
  const nSide = r0 > 12 ? 5 : 4, hs = r0 > 12 ? [0.9, 0.8, 0.68, 0.55, 0.4] : [0.87, 0.74, 0.6, 0.44];
  for (let i = 0; i < nSide; i++) {
    const a = sa0 + i * 2.4 + R.range(-0.35, 0.35), dist = r0 * R.range(0.48, 0.6);
    mkLobe(Math.cos(a) * dist, Math.sin(a) * dist, r0 * R.range(0.5, 0.6), H * hs[i] * R.range(0.93, 1.07), R.int(5, 6), taper * 0.8);
  }

  const notchY = 1.5 + r0 * 0.1, notchD = r0 * 0.16;
  let mTone = 0.5, mBed = 0.5;
  const lobeD = (L, dx, y, dz, w, wear) => {
    const lx = dx - L.ox, lz = dz - L.oz;
    let d = -1e9, env = -1e9;
    const F = L.faces;
    for (let m = 0; m < F.length; m++) {
      const f = F[m], a = lx * f.nx + lz * f.nz;
      const rough = a - f.rho + L.taper * (Math.max(0, y) - H * 0.4);
      if (rough > env) env = rough;
      if (rough + L.rad * 0.4 < d) continue;
      let t;
      if (rough > L.rad * 0.4 + 6) t = rough - L.rad * 0.3;
      else if (rough < -L.rad * 0.4 - 6) t = rough + L.rad * 0.3;
      else t = f.F.sdf(a, lx * f.tx + lz * f.tz + y * 0.05, w, wear);
      if (t > d) { d = t; mTone = f.F.res.tone; mBed = hard[f.F.res.j] + 0.5; }
    }
    if (w < L.top - L.rad * 1.2) return d;
    // crown
    const u = dx * ca + dz * sa, v = -dx * sa + dz * ca;
    const iu = findIn(JU, u), iv = findIn(JV, v);
    const capAt = (i, k) => L.top + (h01(i, k, 0, L.capSeed) - 0.5) * L.rad * 0.3;
    const tiltc = lx * L.capT[0] + lz * L.capT[1];
    let cap = w - tiltc - capAt(iu, iv);
    // steps in the crown as a small union so they have real risers
    const eu = u - JU[iu] < JU[iu + 1] - u ? u - JU[iu] : JU[iu + 1] - u, du = u - JU[iu] < JU[iu + 1] - u ? -1 : 1;
    const ev = v - JV[iv] < JV[iv + 1] - v ? v - JV[iv] : JV[iv + 1] - v, dv = v - JV[iv] < JV[iv + 1] - v ? -1 : 1;
    const c1 = w - tiltc - capAt(iu + du, iv), c2 = w - tiltc - capAt(iu, iv + dv), c0 = cap, k = 0.6 * unit * wear;
    if (c1 > c0) cap = Math.max(cap, Math.min(-eu, c1), (c0 - eu + Math.min(k, c1 - c0)) * 0.7071); else cap = Math.min(cap, Math.max(c1, eu, (c1 + eu + Math.min(k, c0 - c1)) * 0.7071));
    if (c2 > c0) cap = Math.max(cap, Math.min(-ev, c2), (c0 - ev + Math.min(k, c2 - c0)) * 0.7071); else cap = Math.min(cap, Math.max(c2, ev, (c2 + ev + Math.min(k, c0 - c2)) * 0.7071));
    // broken shoulder
    const sh = (mix(env, d, 0.5) * L.shoulder + (w - tiltc - L.top) + L.rad * (0.1 + 0.3 * sat(0.5 + n2(lx / (L.rad * 0.7) + L.capSeed, lz / (L.rad * 0.7)) * 1.5))) / Math.hypot(L.shoulder, 1);
    return Math.max(d, cap, sh);
  };

  const fine = s < 1.0 ? 1 : 0;
  const mass = (x, y, z, detail) => {
    const yy = Math.max(y, 0), dx = x - cx - lean[0] * yy, dz = z - cz - lean[1] * yy;
    const rad = Math.hypot(dx, dz);
    if (rad > r0 * 2 + 4) return rad - r0 * 1.6;
    const w = wOf(dx, y, dz) + n3(dx / 20 + ph, y / 20, dz / 20) * 0.5;
    const wear = clamp(1 + n3(x / 2.5, y / 2.5, z / 2.5) * 1.7, 0.25, 2);
    // wander of joint traces
    const jx = dx + n3(dx / 9 + ph, y / 12, dz / 9) * 0.4 * unit, jz = dz + n3(dx / 9, y / 12 + 7, dz / 9 + ph) * 0.4 * unit;
    let d = 1e9, tn = 0.5, bt = 0.5;
    for (let i = 0; i < lobes.length; i++) {
      const L = lobes[i];
      if (y > L.top + L.rad) continue;
      const t = lobeD(L, jx, y, jz, w, wear);
      if (t < d) { tn = mTone; bt = mBed; }
      d = i ? smin(d, t, 2.2 * unit) : t;
    }
    // a hidden heart keeps the clefts between shafts shallow
    if (y < H * 0.9) d = smin(d, Math.max(rad - r0 * (0.78 - 0.4 * sat(y / H)) - n3(dx / 8, y / 10, dz / 8) * r0 * 0.05, (y - H * 0.75) * 1.5), 2.5 * unit);
    mTone = tn; mBed = bt;
    // wave-cut notch
    const ux = dx / (rad || 1), uz = dz / (rad || 1);
    if (y < 14) {
      const nz = 0.65 + 0.7 * sat(0.5 + n2(ux * 1.2 + ph, uz * 1.2) * 1.3);
      const q = (y - notchY) / (y < notchY ? 5 + r0 * 0.2 : 2.0 + r0 * 0.16);
      // cut back toward a core so thin buttress feet are trimmed rather than severed
      const cut = notchD * nz * Math.exp(-q * q * 1.3);
      d = Math.max(d, Math.min(d + cut, rad - r0 * 0.72)) - Math.max(0, -y - 4) * 0.3;
    }
    if (detail && d < 2.5 && d > -2.5) {
      const rough = 0.45 + 0.9 * sat(0.5 + n3(x / 11 + 3, y / 8, z / 11) * 1.6);
      d -= facets(x, y, z, 3.6 * unit, 5, 0.14) * 0.28 * unit * rough;
      if (fine) d -= facets(x, y, z, 1.5 * unit, 6, 0.25) * 0.12 * unit * rough;
    }
    return d;
  };

  // talus: clusters of fallen blocks around the foot
  const ext = r0 * 2 + 8;
  const T = new Crags(cx - ext, cz - ext, cx + ext, cz + ext, 6, 4);
  const clusters = 4 + Math.round(r0 / 8), a00 = 0.9 + R.range(-0.3, 0.3);
  for (let c = 0; c < clusters; c++) {
    const a0 = a00 + (c / clusters) * 6.283 + R.range(-0.4, 0.4), n = R.int(5, 8);
    for (let i = 0; i < n; i++) {
      const a = a0 + R.gauss() * 0.3, big = i === 0;
      const r = r0 * (big ? R.range(0.24, 0.3) : i < 3 ? R.range(0.15, 0.22) : R.range(0.1, 0.15)) + 0.6;
      let dist = r0 * 0.6; const ux = Math.cos(a), uz = Math.sin(a);
      while (dist < r0 * 1.8 && mass(cx + ux * dist, 0.5, cz + uz * dist, false) < 0) dist += 0.5;
      let d2 = dist; while (d2 < r0 * 1.8 && mass(cx + ux * d2, notchY + 4, cz + uz * d2, false) < 0) d2 += 0.5; dist = mix(dist, d2, 0.6);
      dist = Math.min(dist + r * (big ? 0.4 : R.range(0.3, 1.4)), r0 * 1.5);
      const x = cx + ux * dist, z = cz + uz * dist;
      const y = big ? r * R.range(0.3, 0.6) : r * R.range(0.0, 0.4);
      const b = talusBlock(R, x, y, z, r, R.range(0.6, 0.85));
      if (courseDist(x, z) < 9.5 + r * 1.2) continue;
      T.add(b);
    }
  }
  const talus = (x, y, z) => { const t = T.sdf(x, y, z); return t < 2.5 ? t + facets(x, y, z, 1.5, 9, 0.3) * 0.2 : t; };
  const tTop = r0 * 0.6 + 4;
  const sdf = (x, y, z) => {
    let d = mass(x, y, z, true);
    if (y < tTop) d = smin(d, talus(x, y, z), 0.4);
    const cd = courseDist(x, z);
    if (cd < 16) d = smax(d, 8.5 - cd - Math.max(0, y - 12) * 0.3, 2);
    return d;
  };

  const half = r0 * 1.8 + H * 0.12 + 2, n1 = Math.ceil((half * 2) / s) + 1, ny = Math.ceil((H * 1.1 + 6 - bot) / s) + 1;
  const chunks = surfaceNets({ nx: n1, ny, nz: n1, x0: cx - half, y0: bot, z0: cz - half, s, sdf, skip: 4,
    active: (i, k) => (Math.hypot(i * s - half, k * s - half) < half ? [0, ny - 1] : null) }, 4096);
  let ch = chunks[0];
  let idx = [];
  for (let t = 0; t < ch.idx.length; t += 3) { const a = ch.idx[t], b = ch.idx[t + 1], c = ch.idx[t + 2]; if (Math.max(ch.pos[a * 3 + 1], ch.pos[b * 3 + 1], ch.pos[c * 3 + 1]) > -6) idx.push(a, b, c); }
  idx = dropIslands(ch.pos, idx, Math.round(60 / (s * s)));
  if (keep < 1) { ch = simplify(ch.pos, idx, keep); idx = ch.idx; }
  const fn = vertexNormals(ch.pos, idx), nv = ch.pos.length / 3, ao = new Float32Array(nv), tone = new Float32Array(nv), bedT = new Float32Array(nv);
  const occF = (x, y, z) => { const d = mass(x, y, z, false); return y < tTop ? Math.min(d, T.sdf(x, y, z)) : d; };
  for (let i = 0; i < nv; i++) {
    const x = ch.pos[i * 3], yy = ch.pos[i * 3 + 1], z = ch.pos[i * 3 + 2], gx = fn[i * 3], gy = fn[i * 3 + 1], gz = fn[i * 3 + 2];
    if (!gx && !gy && !gz) continue;
    let occ = 0;
    for (let t = 0; t < 4; t++) { const r = [0.7, 1.8, 4, 8][t] * unit; const px = x + gx * r, py = yy + gy * r, pz = z + gz * r; occ += sat((r - (t < 2 ? sdf(px, py, pz) : occF(px, py, pz))) / r); }
    ao[i] = sat(1.12 - (occ / 4) * 1.8);
    mass(x, yy, z, false);
    tone[i] = mTone; bedT[i] = mBed;
  }
  const sp = creaseSplit(ch.pos, idx, 0.8);
  const pos = new Float32Array(sp.n * 3), attr = new Uint8Array(sp.n * 4), attr2 = new Uint8Array(sp.n * 4);
  for (let i = 0; i < sp.n; i++) {
    const j = sp.src[i];
    for (let c = 0; c < 3; c++) pos[i * 3 + c] = ch.pos[j * 3 + c];
    attr[i * 4] = ao[j] * 255; attr[i * 4 + 1] = sat(pos[i * 3 + 1] / H) * 255; attr[i * 4 + 2] = 0.25 * 255;
    attr2[i * 4] = tone[j] * 255; attr2[i * 4 + 1] = bedT[j] * 255;
  }
  return { pos, nrm: sp.nrm, attr, attr2, idx: sp.idx, key: 's' + seed };
}
