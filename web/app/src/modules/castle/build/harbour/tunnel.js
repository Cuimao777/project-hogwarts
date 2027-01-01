// The boat tunnel: a winding rock vault shored up here and there with masonry ribs.
import { clamp, lerp, sat, sstep, rng, n2, fbm3, ridge3, strata, RK, Surf, boulder, spline, M, wallCol, xz, TAG } from './util.js';
import { bx, archCurve, archPath, ring, jamb, moorRing, torch, lantern, wallLantern, drip } from './kit.js';

export function planTunnel(C, H, Mo, Ba) {
  const P = H.tunnel.path, F = Mo.F;
  const a = xz(F.w(0, 0, Mo.zBack + 0.5)), b = xz(F.w(0, 0, Mo.zBack - 8));
  const e1 = xz(Ba.F.w(Ba.gateX - 9, 0, Ba.gateZ)), e2 = xz(Ba.F.w(Ba.gateX + 0.5, 0, Ba.gateZ));
  const pts = [a, b, ...P.slice(2, -1).map(xz), e1, e2];
  const path = spline(pts, 0.5);
  const L = path.len;
  // rib stations, grouped irregularly
  const ribs = [];
  const groups = [[0.16, 2], [0.40, 3], [0.66, 1], [0.84, 2]];
  for (const [t, n] of groups) for (let i = 0; i < n; i++) ribs.push(L * t + (i - (n - 1) / 2) * 4.2);
  const T = { path, L, ribs, hw: H.tunnel.width / 2, h: H.tunnel.height, floor: -H.tunnel.depth - 0.6 };
  T.rib = archCurve(5.6, 4.6, 3.6);
  T.near = (s) => { let d = 1e9; for (const r of ribs) d = Math.min(d, Math.abs(r - s)); return d; };
  /** Section at s: half width, crown, springing. */
  T.sec = (s) => {
    const open = sstep(0, 10, s) * sstep(L, L - 9, s);
    const pinch = sstep(5, 0.5, T.near(s));
    let hw = T.hw + 0.5 + n2(s / 17, 0.5, 1) * 1.6 + 0.6 * n2(s / 6, 3, 2);
    let top = T.h + 0.6 + n2(s / 21, 7.5, 3) * 2.6;
    hw = lerp(hw, 6.3, pinch * 0.85); top = lerp(top, 8.9, pinch * 0.85);
    const e0 = sstep(0, 10, s), e1 = sstep(L, L - 9, s);
    hw = lerp(Mo.inner.hw + 0.15, hw, e0); top = lerp(Mo.inner.spring + Mo.inner.rise + 0.15, top, e0);
    hw = lerp(Ba.gate.hw + 0.15, hw, e1); top = lerp(Ba.gate.spring + Ba.gate.rise + 0.15, top, e1);
    return { hw, top, spring: lerp(4.2, 3.4 + n2(s / 13, 2, 8), open), amp: open * (1 - pinch * 0.8), lean: n2(s / 25, 9, 4) * 1.2 * open };
  };
  return T;
}

/** Point on the section. u 0..1 from left floor, over the crown, to right floor. Returns [off, y, nx, ny] (n inward). */
function section(q, u, floor) {
  // arc-length-ish parametrisation
  const wall = q.spring - floor, arc = (Math.PI * (q.hw + q.top - q.spring)) / 2, tot = 2 * wall + arc;
  const d = u * tot;
  if (d < wall) return [-q.hw, floor + d, 1, 0];
  if (d > wall + arc) return [q.hw, q.spring - (d - wall - arc), -1, 0];
  const a = Math.PI * (1 - (d - wall) / arc), c = Math.cos(a), s = Math.sin(a), rise = q.top - q.spring;
  // slightly squared shoulders
  const cc = Math.sign(c) * Math.pow(Math.abs(c), 0.85), ss = Math.pow(s, 0.9);
  let nx = -c / q.hw, ny = -s / rise; const l = Math.hypot(nx, ny);
  return [cc * q.hw + q.lean * ss, q.spring + ss * rise, nx / l, ny / l];
}

function vault(T) {
  const NU = 44, NV = Math.round(T.L / 0.6), S = new Surf(NU, NV);
  for (let j = 0; j <= NV; j++) {
    const s = (j / NV) * T.L, q = T.sec(s), p = T.path.at(s);
    for (let i = 0; i <= NU; i++) {
      // denser above water
      let u = i / NU; u = 0.5 + Math.sign(u - 0.5) * 0.5 * Math.pow(Math.abs(u - 0.5) * 2, 1.25);
      const [o, y, nx, ny] = section(q, u, T.floor);
      const x = p.x + p.rx * o, z = p.z + p.rz * o;
      const big = fbm3(x / 9, y / 7, z / 9, 3) * 2.2;
      const rel = strata(x, y, z, 2.4, 3, 0.2);
      const cav = RK[0], rnd = RK[1];
      const cr = ridge3(x / 5, y / 5, z / 5, 2);
      let d = (big + rel * 1.1 + (cr - 0.4) * 1.2) * q.amp; // + into the tunnel
      // undercut at the waterline
      d -= 0.7 * Math.exp(-(((y - 0.6) / 1.0) ** 2)) * q.amp;
      // keep the fairway clear: 9 m wide, 6 m high
      let oo = o + nx * d, yy = y + ny * d;
      if (d > 0 && q.amp > 0) {
        // soft limit: never closer than an envelope 10 m wide and 6.6 m high
        const env = (x, h) => Math.max(Math.abs(x) / 5.0, 0) ** 4 + (Math.max(0, h) / 6.8) ** 4;
        if (yy > -3 && env(oo, yy) < 1.15) {
          let k = 1; for (let it = 0; it < 6 && env(o + nx * d * k, y + ny * d * k) < 1.1; it++) k *= 0.6;
          if (env(o + nx * d * k, y + ny * d * k) < 1.05) k = 0;
          oo = o + nx * d * k; yy = y + ny * d * k;
        }
      }
      if (i === 0 || i === NU) yy = T.floor - 0.3;
      const k = S.set(i, j, p.x + p.rx * oo, yy, p.z + p.rz * oo);
      const wet = sstep(2.2, 0.2, yy);
      const streak = sat(n2(s / 2.5, 1, 12) * 1.5);
      S.attr(k, clamp(0.95 - cav * 0.3 - Math.max(0, -d) * 0.12 - sstep(0, -5, yy) * 0.4, 0.4, 1), (0.95 + rnd * 0.2) * lerp(1, 0.8, wet), Math.max(wet * 0.3, streak * 0.15), n2(s / 20, yy / 6, 6) * 0.06);
    }
  }
  // u: left->right over the top, v: forward. At the left wall du=+y, dv=forward. Inward normal = right.
  // cross(up, forward) = ? forward f=(fx,0,fz), right r=(-fz,0,fx). cross((0,1,0),(fx,0,fz)) = (fz,0,-fx) = -r. So flip.
  S.cavity(-1, 1.0, 0.35);
  return S;
}

export function buildTunnel(C, T, Mo, Ba) {
  const S = vault(T), R = rng('harbour_tunnel');
  // find the wall offset at height y on side sd
  const wallAt = (s, sd, y) => {
    const j = clamp(Math.round((s / T.L) * S.nv), 0, S.nv), p = T.path.at(s); let best = null, bd = 1e9;
    for (let i = 0; i <= S.nu / 2; i++) { const q = S.get(sd < 0 ? i : S.nu - i, j), d = Math.abs(q[1] - y); if (d < bd) { bd = d; best = q; } }
    return Math.abs((best[0] - p.x) * p.rx + (best[2] - p.z) * p.rz);
  };
  const roofAt = (s, off) => {
    const j = clamp(Math.round((s / T.L) * S.nv), 0, S.nv), p = T.path.at(s); let best = 10, bd = 1e9;
    for (let i = 8; i <= S.nu - 8; i++) { const q = S.get(i, j), o = (q[0] - p.x) * p.rx + (q[2] - p.z) * p.rz, d = Math.abs(o - off); if (d < bd) { bd = d; best = q[1]; } }
    return best;
  };
  // wall offsets at the waterline, for the sheet that backs the reflection
  T.walls = [];
  for (let s = 0; s <= T.L + 0.01; s += 2) { const q = Math.min(s, T.L); T.walls.push({ s: q, w: [-1, 1].map((sd) => Math.min(wallAt(q, sd, -0.3), wallAt(q, sd, 0.4)) - 0.2) }); }
  const drips = [];
  for (let c = 0; c < 9; c++) {
    const s0 = R.range(12, T.L - 10); if (T.near(s0) < 4) continue;
    const o0 = R.range(-4, 4), n = R.int(4, 10);
    for (let i = 0; i < n; i++) { const s = s0 + R.range(-2.5, 2.5), o = clamp(o0 + R.range(-1.8, 1.8), -5, 5), y = roofAt(s, o), len = Math.min(R.range(0.5, 2.6) * (i ? 0.8 : 1.3), y - 6.4); if (len > 0.4) drips.push([...T.path.p(s, o, y + 0.1), len, 0.12 + len * 0.18, c * 20 + i]); }
  }
  const rocks = [];
  for (let i = 0; i < 40; i++) {
    const s = R.range(8, T.L - 8), sd = R() < 0.5 ? -1 : 1, sz = R.range(0.6, 1.6);
    if (T.near(s) < 2.5) continue;
    const w = wallAt(s, sd, 0.3), off = Math.max(w - sz * 0.2, 5.0 + sz * 0.9);
    if (off > w + 0.3) continue;
    rocks.push([...T.path.p(s, sd * off, R.range(-0.6, 0.1)), sz, i]);
  }
  // torch stations between rib groups, on stone corbel piers
  const posts = [];
  const free = [0.28, 0.53, 0.75];
  free.forEach((t, i) => { const s = T.L * t, sd = i % 2 ? 1 : -1; posts.push({ s, sd, w: Math.min(wallAt(s, sd, 1), wallAt(s, sd, 3), wallAt(s, sd, 4.5)) }); });

  C.each('harbour_tunnel', (g, lod) => {
    g.mat(M('tunnelrock'));
    S.emit(g, { flip: true, step: [1, 2, 4][lod], facet: lod ? 0 : 0.55 });
    // bed
    g.tint(0.7).ao(0.6);
    const nf = g.L(Math.round(T.L / 3), 16, 10);
    for (let i = 0; i < nf; i++) {
      const s0 = (i / nf) * T.L - (i ? 0 : 6), s1 = ((i + 1) / nf) * T.L, w = i ? 11 : 7;
      g.quad(T.path.p(s0, -w, T.floor), T.path.p(s0, w, T.floor), T.path.p(s1, w, T.floor), T.path.p(s1, -w, T.floor));
    }
    g.reset();
    if (lod < 2) { g.mat(M('drip')); for (const d of drips) if (!lod || d[3] > 1.2) drip(g, d[0], d[1], d[2], d[3], d[4], d[5]); g.damp(0); }
    g.mat(M('tunnelrock')); if (lod < 2) for (const r of rocks) boulder(g, r[0], r[1], r[2], r[3], r[4] + 300, { sy: 0.9, damp: 0.3, sub: 2 });

    // masonry ribs
    T.ribs.forEach((s, i) => {
      const p = T.path.at(s);
      g.wall(p.x, 0, p.z, -p.tx, -p.tz);
      const f = T.rib;
      g.mat(M('dressed')).tint(0.95);
      ring(g, f, 1.6, -0.55, 0.55, { n: 17, bev: 0.07, seed: i * 7 + 1, key: true, back: true, rough: 0.03, cheap: true });
      for (const sd of [-1, 1]) {
        jamb(g, sd, f.hw, 1.8, -3, f.spring, -0.55, 0.55, { course: 0.8, seed: i * 3, wet: true, back: true, alt: 0.8 });
        g.mat(M('dressed')); bx(g, sd * (f.hw - 0.2), f.spring - 0.35, -0.7, sd * (f.hw + 1.5), f.spring, 0.7, 0.06, '');
        g.mat(M('course')).damp(0.2); bx(g, sd * (f.hw - 0.25), -5.5, -0.8, sd * (f.hw + 2), 0.7, 0.8, 0.1); g.damp(0);
        g.mat(M('dressed'));
        if (lod < 2 && i % 2 === 0) { g.wall(sd * f.hw, 1.5, 0, -sd, 0); moorRing(g, 0, 0, 0.02, 1.3); g.pop(); }
      }
      // fill behind the ring into the rock
      g.mat(M('block')).ao(0.7);
      g.sweep(archPath(f, g.L(12, 8, 6), -5, 1.2), [[2.5, -0.4], [0, -0.4], [0, 0.4], [2.5, 0.4]]);
      g.ao(1).tint(1);
      const first = i === 0 || s - T.ribs[i - 1] > 6;
      if (first) {
        const sd = i % 4 < 2 ? 1 : -1;
        for (const q of [-1, 1]) { g.wall(q * f.hw, 2.5, 0, -q, 0); torch(C, 0, 0, 0.02, { s: 1.5, k: 0.7, i: q === sd ? 45 : 0, r: 20, out: 3.2 }); g.pop(); }
      }
      for (const sd of [-1, 1]) C.solid(sd * (f.hw - 0.2), -3, -0.8, sd * (f.hw + 3), 4, 0.8, TAG);
      g.pop();
    });
    // lanterns hung between paired ribs
    T.ribs.forEach((s, i) => {
      if (i + 1 < T.ribs.length && T.ribs[i + 1] - s < 6 && (i === 0 || s - T.ribs[i - 1] > 6)) {
        const sm = s + 2.1, top = roofAt(sm, 0), p = T.path.p(sm, 0, 6.9);
        lantern(C, p[0], p[1], p[2], { s: 2.0, hang: top - p[1] - 0.8, i: 0 });
      }
    });
    // free-standing light piers
    posts.forEach((q, i) => {
      const p = T.path.at(q.s), off = Math.max(5.6, q.w - 0.5);
      const c = T.path.p(q.s, q.sd * off, 0);
      g.wall(c[0], 0, c[2], -p.rx * q.sd, -p.rz * q.sd);
      g.mat(M('course')).damp(0.2); bx(g, -0.9, -5.5, -4, 0.9, 1.0, 0.25, 0.1, 'yz'); g.damp(0);
      g.box(-0.65, 1.0, -4, 0.65, 4.2, 0, 'yzY');
      g.mat(M('dressed')); bx(g, -0.8, 4.2, -4, 0.8, 4.5, 0.15, 0.06, 'z');
      g.slabX([[-4, 4.5], [0.1, 4.5], [-1.4, 5.8], [-4, 5.8]], -0.7, 0.7);
      if (i % 2) wallLantern(C, 0, 3.0, 0, { s: 1.8, out: 0.7, i: 45, r: 22, dz: 1.5 });
      else torch(C, 0, 2.7, 0.02, { s: 1.6, k: 0.75, i: 48, r: 22, out: 2.2 });
      moorRing(g, 0, 1.5, 0.02, 1.3);
      C.solid(-0.9, -3, -3, 0.9, 4, 0.25, TAG);
      g.pop();
    });
    // wall colliders
    if (C.rec) for (let s = 0; s < T.L; s += 4) for (const sd of [-1, 1]) {
      const w0 = Math.max(5.2, wallAt(s, sd, 0.5)), w1 = Math.max(5.2, wallAt(Math.min(T.L, s + 4), sd, 0.5));
      wallCol(C, xz(T.path.p(s - 0.3, sd * (w0 + 1), 0)), xz(T.path.p(s + 4.3, sd * (w1 + 1), 0)), -3, 5, 2);
    }
    if (C.rec) { const p = T.path.at(T.L * 0.5); C.anchor('harbour_tunnel_mid', p.x, 0, p.z, ['harbour', 'tunnel'], { yaw: Math.atan2(p.tx, p.tz) }); }
  }, { dists: [60, 200], max: 1600, shadowDistance: 120 });
}
