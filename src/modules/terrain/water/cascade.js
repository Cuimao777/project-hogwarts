// Great falls broken into strands that tumble over the ledges of their gully.
import { pack4, sat, sstep, mix, clamp } from '../util.js';
import { n2 } from '../gen/noise.js';

/** Outermost rock per (across, height) cell in chute coordinates. */
function frontMap(ch, chunks, height) {
  const A0 = -40, NA = 80, NY = Math.ceil(ch.H) + 4, M = new Float32Array(NA * NY).fill(-1e9);
  for (const c of chunks || []) {
    const F = new Float32Array(c.vertices);
    if (Math.abs(F[0] - ch.L.x) > 300 || Math.abs(F[2] - ch.L.z) > 300) continue;
    for (let i = 0; i < c.vertexCount; i++) {
      const [al, ac] = ch.toLocal(F[i * 16], F[i * 16 + 2]), y = F[i * 16 + 1];
      if (al < -10 || al > 60 || y < 0 || y >= NY) continue;
      const a = Math.floor(ac - A0); if (a < 0 || a >= NA) continue;
      const k = (y | 0) * NA + a; if (al > M[k]) M[k] = al;
    }
  }
  for (let a = 0; a < NA; a++) {
    let top = NY - 1;
    for (let al = -4; al < 40; al += 0.5) {
      const [x, z] = ch.toWorld(al, a + A0 + 0.5), h = Math.max(0, Math.floor(height(x, z)));
      for (let y = Math.min(top, NY - 1); y > h; y--) { const k = y * NA + a; if (al > M[k]) M[k] = al; }
      top = Math.min(top, h);
    }
  }
  return (ac, y, hw = 1) => {
    let m = -1e9; const yi = clamp(y | 0, 2, NY - 3);
    for (let a = Math.floor(ac - hw - A0); a <= Math.floor(ac + hw - A0); a++) {
      if (a < 0 || a >= NA) continue;
      for (let j = -2; j <= 2; j++) m = Math.max(m, M[(yi + j) * NA + a]);
    }
    return m;
  };
}

/**
 * Path of one strand: free fall from lip to lip, a short run across each shelf it lands on.
 * Returns points {al, ac, y, t, hit, w} and the impacts.
 */
function trace(ch, front, top, ac0, v0, hw, drift, R, route) {
  const pts = [], hits = [];
  let al = 0, y = top, ac = ac0, t = 0, vh = v0, vy = 0, hit = 0, wide = 1, vac = drift;
  pts.push({ al: -4, ac, y: y + 0.05, t: -0.8, hit: 0, w: 1 });
  pts.push({ al, ac, y, t, hit: 0, w: 1 });
  const dt = 0.05;
  const stops = [...ch.ledges, { y: -1.5, end: true }];
  for (let gi = 0; gi < stops.length; gi++) {
    const g = stops[gi];
    const on = !g.end && ac > g.a0 + 1 && ac < g.a1 - 1;
    if (!g.end && !on) continue;
    const mid = g.end ? 0 : (g.a0 + g.a1) / 2;
    // shelf height under the strand (mirrors the tilt in chute.js)
    const shelf = (a, c) => (g.end ? g.y : g.y - 0.12 * (a - (g.out - 4)) - g.push * 0.3 * (c - mid));
    while (y > shelf(al, ac) && t < 20) {
      t += dt; vy = Math.min(vy + 9.81 * dt, 24); vh *= 1 - 0.5 * dt;
      let na = al + vh * dt; const ny = y - vy * dt;
      ac += vac * dt; vac *= 1 - 0.8 * dt;
      if (route) ac += (route[gi] - ac) * dt * 0.25;
      const need = front(ac, ny - 1, hw) + 0.9;
      // ignore the shelf we are about to land on
      if (need > na && (g.end || ny > shelf(al, ac) + 4)) na = Math.min(need, na + 1.0);
      hit *= 1 - dt * 2.2; wide = mix(wide, 1, dt * 1.3);
      al = na; y = ny;
      pts.push({ al, ac, y, t, hit, w: wide });
    }
    if (g.end) break;
    // across the shelf
    let lip = g.out;
    const probe = front(ac, g.y - 4, hw);
    if (probe > g.out - 6 && probe < g.out + 6) lip = probe;
    if (al > lip + 0.5) continue;
    hits.push({ al, ac, y, v: vy });
    const run = Math.max(1.5, lip + 0.6 - al), n = Math.max(3, Math.ceil(run / 0.8));
    // water is shed sideways across the shelf
    let throwC = route ? route[gi + 1] - ac : g.push * Math.max(run, 4) * 1.1 + R.range(-1, 1) * ch.k;
    const T = ch.tooth;
    if (Math.abs(g.y - T.y) < 1 && Math.abs(ac + throwC - T.ac) < T.r + hw + 1) {
      const sd = ac < T.ac ? -1 : 1; throwC = T.ac + sd * (T.r + hw + 1.2) - ac;
    }
    throwC = clamp(ac + throwC, g.a0 + hw, g.a1 - hw) - ac;
    const a1 = al, c1 = ac, y1 = y;
    for (let i = 1; i <= n; i++) {
      const u = i / n; t += run / n / 7;
      al = a1 + run * u; ac = c1 + throwC * u;
      y = mix(y1, shelf(al, ac), Math.min(1, u * 3)) + 0.7 + Math.sin(u * Math.PI) * 0.5;
      hit = 1; wide = 1.9;
      pts.push({ al, ac, y, t, hit, w: wide });
    }
    vy = 2; vh = R.range(2.4, 3.6); vac = route ? 0 : g.push * 2.5 + R.range(-0.6, 0.6);
  }
  for (let p = 0; p < 2; p++) {
    const o = pts.map((q) => [q.al, q.ac, q.y]);
    for (let i = 2; i < pts.length - 1; i++) { pts[i].al = (o[i - 1][0] + o[i][0] * 2 + o[i + 1][0]) / 4; pts[i].ac = (o[i - 1][1] + o[i][1] * 2 + o[i + 1][1]) / 4; pts[i].y = (o[i - 1][2] + o[i][2] * 2 + o[i + 1][2]) / 4; }
  }
  return { pts, hits };
}

export function buildCascade(ch, F, g, chunks, height, R, emit) {
  const front = frontMap(ch, chunks, height);
  const [dx, dz] = [ch.L.dx, ch.L.dz], sx = -dz, sz = dx;
  const W = F.width, H = F.drop, big = sat(H / 80);

  const ribbon = (pts, { w0, w1, push = 0, off = 0, op = 0.9, layer = 0, bulge = 1, from = 0, to = 2, twist = 0, NU = 6 }) => {
    const seed = R(), base = g.n; let rows = 0;
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i], d = sat((F.top[1] - p.y) / H);
      if (d < from || d > to) continue;
      if (i > 12 && i % 2 && p.hit < 0.5 && i < pts.length - 1) continue;
      const q = pts[Math.min(pts.length - 1, i + 2)], o = pts[Math.max(0, i - 2)];
      const ta = q.al - o.al, ty = q.y - o.y, tl = Math.hypot(ta, ty) || 1, na = -ty / tl, ny = ta / tl;
      const w = mix(w0, w1, Math.pow(d, 0.8)) * p.w;
      g.u0 = i === 0 ? -0.05 : d; g.u1 = seed;
      const fade = (from > 0 ? sstep(from, from + 0.08, d) : 1) * (to < 1.5 ? 1 - sstep(to - 0.12, to, d) : 1);
      const ct = Math.cos(twist), st = Math.sin(twist);
      for (let k = 0; k <= NU; k++) {
        const u = (k / NU) * 2 - 1, l = u * w * 0.5;
        const lat = p.ac + off * (0.6 + d) + l * ct;
        const out = push * (0.3 + d) + l * st + bulge * (1 - u * u) * w * 0.18 + n2(lat * 0.4 + seed * 10, d * 3) * w * 0.08;
        const [x, z] = ch.toWorld(p.al + na * out, lat);
        // rounded normal across the strand gives it body
        const nx = dx * na * ct + sx * (u * 0.9 - st * 0.6), nz = dz * na * ct + sz * (u * 0.9 - st * 0.6), nl = Math.hypot(nx, ny, nz) || 1;
        g.col = pack4(u * 0.5 + 0.5, op * fade, layer, p.hit);
        g.v(x, p.y + ny * out, z, nx / nl, ny / nl, nz / nl, lat, p.t);
      }
      rows++;
    }
    for (let i = 0; i < rows - 1; i++) for (let k = 0; k < NU; k++) { const q = base + i * (NU + 1) + k; g.quad(q, q + 1, q + NU + 2, q + NU + 1); }
  };

  // strands of unequal weight with gaps of bare rock between them. Each route gives the lateral
  // position (in fall widths) on arriving at each shelf and at the pool.
  const plan = W > 11
    ? [[0.17, [-0.38, -0.38, -0.6, -0.6, -0.85]], [0.3, [-0.13, -0.13, -0.25, -0.3, -0.5]], [0.22, [0.17, 0.17, 0.2, 0.15, 0.25]], [0.14, [0.41, 0.41, 0.45, 0.6, 0.68]]]
    : [[0.22, [-0.34, -0.34, -0.6, -0.6, -0.85]], [0.34, [-0.04, -0.04, -0.2, -0.25, -0.5]], [0.2, [0.33, 0.33, 0.36, 0.4, 0.5]]];
  const strands = plan.map(([w, rt]) => {
    const route = rt.slice(1).map((c) => c * ch.W), cc = rt[0] * Math.min(W, ch.W), ww = w * W;
    return { ...trace(ch, front, F.top[1], cc, R.range(2.0, 3.0) * ch.k + 0.3, ww * 0.4, 0, R, route), w: ww, c: cc };
  });
  const world = (p, out = 0) => { const [x, z] = ch.toWorld(p.al + out, p.ac); return [x, p.y, z]; };

  // a thin shared sheet over the lip ties the strands to the stream
  const lipPts = strands[1].pts;
  ribbon(lipPts.map((p) => ({ ...p, ac: 0, w: 1 })), { w0: W, w1: W, push: -0.2, op: 0.7, layer: 0.2, bulge: 0.2, to: 0.14, NU: 10 });

  // back to front: dim core, body, crossed fins for volume, loose ropes, outer veil
  for (const s of strands) ribbon(s.pts, { w0: s.w * 1.15, w1: s.w * 1.6, push: -0.2, op: 0.85, layer: 0, bulge: 1 });
  for (const s of strands) ribbon(s.pts, { w0: s.w * 0.9, w1: s.w * 1.4, push: 0.5, op: 0.9, layer: 0.35, bulge: 1.8 });
  for (const s of strands) for (const sg of [-1, 1]) ribbon(s.pts, { w0: s.w * 0.6, w1: s.w * 1.2, push: 0.8 + big * 0.6, op: 0.55, layer: 0.6, bulge: 0.5, twist: sg * 0.9, from: 0.04, NU: 4 });
  for (const s of strands) for (let k = 0; k < 2; k++) ribbon(s.pts, { w0: s.w * 0.3, w1: s.w * R.range(0.45, 0.7), off: R.range(-0.45, 0.45) * s.w, push: R.range(1, 2) + big * R.range(0.3, 1.5), op: 0.75, layer: 0.8, bulge: 2, from: R() < 0.5 ? 0 : R.range(0.1, 0.4), NU: 4 });
  for (const s of strands) ribbon(s.pts, { w0: s.w, w1: s.w * 2.0, push: 2 + big * 2, op: 0.18, layer: 1, bulge: 1.5, from: 0.35 });

  // spray bursting off each ledge
  const sc = clamp(Math.sqrt(W * H) / 3, 2.5, 14);
  for (const s of strands) {
    for (const h of s.hits) {
      const side = [sx * s.w * 1.6, sz * s.w * 1.6], d0 = sat((F.top[1] - h.y) / H);
      emit(1, 8, world(h, 2.5), [dx * sc * 0.5, dz * sc * 0.5], 3 + sc * 0.35, side, sc * 0.3);
      emit(2, 3, world(h, 4), [dx * sc * 0.7, dz * sc * 0.7], H * 0.18, side, sc * 0.45);
      ribbon(s.pts, { w0: s.w * 1.4, w1: s.w * 2.0, push: 1.8, op: 0.55, layer: 0.9, bulge: 2, from: Math.max(0.01, d0 - 0.07), to: d0 + 0.16, NU: 4 });
    }
  }
  // thin side trickles
  for (const sg of [-1, 1]) {
    const tr = trace(ch, front, F.top[1] - 1, sg * W * R.range(0.56, 0.64), 2, 0.6, sg * 0.5, R);
    ribbon(tr.pts, { w0: 0.9, w1: 2.2, push: 0.3, op: 0.6, layer: 0.8, NU: 3, from: 0.02 });
  }
  const ends = strands.map((s) => s.pts[s.pts.length - 1]), n = ends.length;
  const mid = { al: ends.reduce((a, p) => a + p.al, 0) / n, ac: ends.reduce((a, p) => a + p.ac, 0) / n, y: 0 };
  const main = strands.reduce((a, b) => (b.w > a.w ? b : a));
  F.anchor = F.bottom;
  F.bottom = world(mid);
  F.path = main.pts.map((p) => { const [x, , z] = world(p); return { x, y: p.y, z, a: p.al, t: p.t }; });
  F.spread = Math.max(W, Math.max(...ends.map((p) => p.ac)) - Math.min(...ends.map((p) => p.ac)) + W * 0.4);
  F.hits = strands.reduce((a, s) => a + s.hits.length, 0);
  return g;
}
