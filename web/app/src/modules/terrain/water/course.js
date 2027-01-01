// Fits stream courses and waterfall trajectories to the actual terrain.
import { n2, sstep, mix, clamp } from '../gen/noise.js';

function catmull(P, step) {
  const out = [];
  for (let i = 0; i < P.length - 1; i++) {
    const p0 = P[Math.max(0, i - 1)], p1 = P[i], p2 = P[i + 1], p3 = P[Math.min(P.length - 1, i + 2)];
    const n = Math.max(1, Math.ceil(Math.hypot(p2[0] - p1[0], p2[2] - p1[2]) / step));
    for (let k = 0; k < n; k++) {
      const t = k / n, t2 = t * t, t3 = t2 * t;
      out.push([0, 1, 2].map((c) => 0.5 * (2 * p1[c] + (-p0[c] + p2[c]) * t + (2 * p0[c] - 5 * p1[c] + 4 * p2[c] - p3[c]) * t2 + (-p0[c] + 3 * p1[c] - 3 * p2[c] + p3[c]) * t3)));
    }
  }
  out.push([...P[P.length - 1]]);
  return out;
}
function smooth(a, r, passes = 2) {
  let s = a.slice();
  for (let p = 0; p < passes; p++) { const o = s.slice(); for (let i = 0; i < s.length; i++) { let acc = 0, n = 0; for (let k = -r; k <= r; k++) { const j = i + k; if (j >= 0 && j < s.length) { acc += s[j]; n++; } } o[i] = acc / n; } s = o; }
  return s;
}
const dirs = (pts) => pts.map((p, i) => { const a = pts[Math.max(0, i - 2)], b = pts[Math.min(pts.length - 1, i + 2)]; const dx = b[0] - a[0], dz = b[2] - a[2], l = Math.hypot(dx, dz) || 1; return [dx / l, dz / l]; });

/**
 * Returns { id, width, pts:[{x,y,z,dx,dz,wl,wr,bed,grad,s,t}], end } for a plan stream.
 * height(x,z) is the rendered terrain.
 */
export function fitCourse(st, height, fall, fine = () => false) {
  let src = st.lip ? st.points.slice(0, st.lip.k + 1) : st.points;
  let P = catmull(src, 2.5);
  // cut where the bed falls away into the lake
  let cut = P.length;
  for (let i = 10; i < P.length; i++) { const h = height(P[i][0], P[i][2]); if (h < -0.6 || (fall && h < P[i][1] - 5)) { cut = i; break; } }
  P = P.slice(0, cut);
  let D = dirs(P);
  const W = st.width;

  // snap to the thalweg
  const off = P.map((p, i) => {
    const [dx, dz] = D[i]; let best = 0, bh = height(p[0], p[2]) - 0.05;
    for (let o = -4; o <= 4; o += 0.5) { const h = height(p[0] - dz * o, p[2] + dx * o) + Math.abs(o) * 0.08; if (h < bh) { bh = h; best = o; } }
    return best;
  });
  const so = smooth(off, 6, 2);
  P = P.map((p, i) => { const k = so[i] * sstep(0, 10, P.length - 1 - i) ; return [p[0] - D[i][1] * k, p[1], p[2] + D[i][0] * k]; });
  D = dirs(P);

  const bed = P.map((p) => height(p[0], p[2]));
  const bedS = smooth(bed, 3, 2);
  let s = 0; const S = P.map((p, i) => (i ? (s += Math.hypot(p[0] - P[i - 1][0], p[2] - P[i - 1][2])) : 0));
  const grad = smooth(P.map((_, i) => { const a = Math.max(0, i - 4), b = Math.min(P.length - 1, i + 4); return Math.max(0, (bedS[a] - bedS[b]) / Math.max(1, S[b] - S[a])); }), 4);
  const total = S[S.length - 1];

  // water level
  let lvl = P.map((p, i) => {
    const grow = mix(0.45, 1, sstep(0, 300, S[i]));
    const depth = (0.3 + W * 0.06) * grow * mix(1.15, 0.6, sstep(0.05, 0.5, grad[i])) * (1 + 0.3 * n2(S[i] / 50, W));
    return bedS[i] + depth;
  });
  // contain within banks where banks exist
  lvl = lvl.map((y, i) => {
    const [dx, dz] = D[i], p = P[i]; let cap = 1e9;
    for (const sd of [-1, 1]) { let m = -1e9; for (let o = W * 0.4; o <= W * 1.6; o += 1) m = Math.max(m, height(p[0] - dz * o * sd, p[2] + dx * o * sd)); cap = Math.min(cap, m); }
    return cap > bed[i] + 0.3 ? Math.min(y, Math.max(bed[i] + 0.25, cap - 0.1)) : y;
  });
  lvl = smooth(lvl, 3, 2);
  for (let i = 1; i < lvl.length; i++) lvl[i] = Math.min(lvl[i], lvl[i - 1]);
  // never sink far below the bed after the monotonic pass
  for (let i = 0; i < lvl.length; i++) lvl[i] = Math.max(lvl[i], bed[i] + 0.2, 0.02);
  lvl = smooth(lvl, 2, 1);

  // broad flat floors (the gorge) are filled wall to wall by a shallower river
  const wide = smooth(P.map((p, i) => {
    if (st.fixedFrom === undefined || bed[i] < 2) return 0;
    const [dx, dz] = D[i]; let flat = 0, walls = 0;
    for (const sd of [-1, 1]) {
      let o = 1; for (; o < 26; o += 1) if (height(p[0] - dz * o * sd, p[2] + dx * o * sd) > bed[i] + 0.5) break; flat += o;
      if (height(p[0] - dz * (o + 10) * sd, p[2] + dx * (o + 10) * sd) > bed[i] + 8) walls++;
    }
    return walls === 2 ? sstep(W * 1.6, W * 2.4, flat) * (1 - sstep(0.15, 0.3, grad[i])) : 0;
  }), 6, 2);
  // carry the widening through to the lip
  { let m = 0; for (let i = Math.max(0, wide.length - 60); i < wide.length; i++) { m = Math.max(m, wide[i]); wide[i] = m; } }
  for (let i = 0; i < lvl.length; i++) lvl[i] = mix(lvl[i], Math.max(0.02, bedS[i] + 0.45), wide[i]);
  for (let i = 1; i < lvl.length; i++) lvl[i] = Math.min(lvl[i], Math.max(lvl[i - 1], bed[i] + 0.15));
  lvl = smooth(lvl, 3, 1);
  // step-pool structure on steeper reaches: short drops between flatter pools
  {
    const src = lvl.slice(); let acc = 0, a = 0;
    const steps = [];
    for (let i = 1; i < lvl.length; i++) {
      acc += src[i - 1] - src[i];
      const rise = 0.5 + 0.7 * (n2(S[i] / 60, W * 3.1) * 0.5 + 0.5) + grad[i] * 1.5;
      if (acc > rise || S[i] - S[a] > 40 || i === lvl.length - 1) { steps.push([a, i]); a = i; acc = 0; }
    }
    for (const [i0, i1] of steps) {
      const L = S[i1] - S[i0] || 1, drop = src[i0] - src[i1];
      for (let i = i0; i < i1; i++) {
        const u = (S[i] - S[i0]) / L, k = sstep(0.04, 0.12, grad[i]) * (1 - sstep(0.3, 0.5, grad[i])) * (1 - wide[i]) * sstep(20, 60, total - S[i]);
        const stepped = src[i0] - drop * (0.3 * u + 0.7 * sstep(0.3, 0.7, u));
        lvl[i] = src[i] + clamp((stepped - src[i]) * k, -0.3, 0.3);
      }
    }
  }

  // half widths out to the banks
  const half = (i, sd) => {
    const [dx, dz] = D[i], p = P[i], grow = mix(0.5, 1, sstep(0, 300, S[i]));
    const nom = W * 0.55 * grow * (1 + 0.35 * n2(S[i] / 40, sd * 3 + W) + 0.15 * n2(S[i] / 11, sd * 7)) * mix(1.15, 0.8, sstep(0.05, 0.5, grad[i]));
    const maxW = mix(nom * 1.9, 22, wide[i]);
    for (let o = 0.5; o <= maxW; o += 0.5) if (height(p[0] - dz * o * sd, p[2] + dx * o * sd) > lvl[i] + 0.05) return Math.max(o, nom * 0.5);
    return mix(nom * 1.25, 12, wide[i]);
  };
  let wl = smooth(P.map((_, i) => half(i, -1)), 3, 2), wr = smooth(P.map((_, i) => half(i, 1)), 3, 2);
  // alternating bars: the channel swings from side to side and breathes between pools and narrows
  const swing = P.map((_, i) => {
    const k = (1 - wide[i]) * sstep(10, 50, total - S[i]) * (1 - 0.6 * sstep(0.2, 0.5, grad[i])) * (fine(P[i][0], P[i][2]) ? 1 : 0.4);
    return { sw: clamp(n2(S[i] / 38, W + 11.3) * 1.8, -1, 1) * k, br: n2(S[i] / 23, W + 5.7) * k };
  });
  wl = wl.map((w, i) => w * (1 + swing[i].sw * 0.3 + Math.min(swing[i].br, 0.3) * 0.4));
  wr = wr.map((w, i) => w * (1 - swing[i].sw * 0.3 + Math.min(swing[i].br, 0.3) * 0.4));
  let t = 0;
  const pts = P.map((p, i) => {
    const speed = 0.8 + Math.sqrt(grad[i]) * 9;
    if (i) t += (S[i] - S[i - 1]) / (1.6 + Math.sqrt(grad[i]) * 4.5);
    return { swing: swing[i].sw, wide: wide[i], x: p[0], y: lvl[i], z: p[2], dx: D[i][0], dz: D[i][1], wl: wl[i], wr: wr[i], bed: bed[i], grad: grad[i], s: S[i], t, speed };
  });
  return { id: st.id, name: st.name, width: W, pts, length: total, fall };
}

/**
 * Shape the bed under each course so the water sits in a channel. grids: Grid[] (finest first).
 * avoid(x,z) -> true keeps the ground untouched (bridges, paths).
 */
export function carveBeds(courses, grids, avoid = () => false) {
  for (const c of courses) {
    const P = c.pts;
    for (const g of grids) {
      if (g.cell > 8) continue;
      const fine = g.cell < 2;
      const near = new Map(); // cell -> [along distance, target, cut limit, fill limit]
      for (let i = 0; i < P.length; i++) {
        const p = P[i], ext = fine ? 7 : g.cell * 1.5, R = Math.max(p.wl, p.wr) + ext;
        if (!g.inside(p.x, p.z, -R)) continue;
        const depth = Math.min(0.9, 0.35 + c.width * 0.06) * (1 - 0.45 * sstep(0.15, 0.5, p.grad));
        let shape = fine ? (1 - p.wide) * sstep(15, 45, c.length - p.s) * sstep(0, 30, p.s) : 0;
        if (shape > 0 && g.inside(p.x, p.z, -R) && avoid(p.x, p.z)) shape = 0;
        const i0 = Math.max(0, Math.floor((p.x - R - g.x0) / g.cell)), i1 = Math.min(g.n - 1, Math.ceil((p.x + R - g.x0) / g.cell));
        const j0 = Math.max(0, Math.floor((p.z - R - g.z0) / g.cell)), j1 = Math.min(g.n - 1, Math.ceil((p.z + R - g.z0) / g.cell));
        for (let j = j0; j <= j1; j++) for (let q = i0; q <= i1; q++) {
          const x = g.X(q), z = g.Z(j), rx = x - p.x, rz = z - p.z, al = rx * p.dx + rz * p.dz;
          if (Math.abs(al) > Math.max(2, g.cell)) continue;
          if (i === P.length - 1 && al > 0) continue;
          const k = j * g.n + q, prev = near.get(k);
          if (prev && prev[0] <= Math.abs(al)) continue;
          const ac = -rx * p.dz + rz * p.dx, hw = ac < 0 ? p.wl : p.wr;
          const w = (hw + g.cell * 0.3) * (1 + 0.3 * n2(x / 7, z / 7));
          const u = Math.abs(ac) / w;
          const y = p.y - al * p.grad;
          if (u > 1.3 && (shape <= 0 || Math.abs(ac) > hw + ext)) continue;
          let want = y - depth * (1 - Math.min(u, 1) ** 2) + Math.max(0, u - 1) * 2;
          let cut = fine ? 1.6 : 1.0, fill = 0;
          if (shape > 0) {
            // the narrow side is a gravel bar shelving gently out of the water; the wide side a cut bank
            const bar = clamp((ac < 0 ? -p.swing : p.swing) * 1.2 + 0.2, 0, 1);
            const e = Math.abs(ac) - w;
            if (e > 0) {
              const slope = mix(0.9, 0.16, bar);
              want = y + e * slope + n2(x / 5, z / 5) * 0.15;
              const fade = shape * (1 - sstep(ext * 0.5, ext, e));
              cut = mix(0.6, 1.8, bar) * fade;
              if (e < 2.5 && bar > 0.3) fill = 0.5 * fade;
            } else if (bar > 0.2) fill = 0.7 * shape * sstep(0.3, 0.9, u);
          }
          near.set(k, [Math.abs(al), want, cut, fill]);
        }
      }
      for (const [k, [, want, cut, fill]] of near) {
        const h = g.data[k];
        if (want < h && cut > 0) g.data[k] = Math.max(want, h - cut);
        else if (want > h && fill > 0 && !avoid(g.X(k % g.n), g.Z((k / g.n) | 0))) g.data[k] = Math.min(want, h + fill);
      }
    }
  }
}

/**
 * Trajectory of falling water. solid(x,z) gives terrain height; clear(along, y) optionally gives the
 * minimum outward distance needed to stay in front of rock at height y.
 */
export function fitFall(f, course, height, rockFront) {
  let dx = f.bottom[0] - f.top[0], dz = f.bottom[2] - f.top[2]; const l = Math.hypot(dx, dz); dx /= l; dz /= l;
  let top = [...f.top], width = f.width;
  if (course) { const e = course.pts[course.pts.length - 1]; top = [e.x, e.y, e.z]; width = clamp((e.wl + e.wr), f.width * 0.6, f.width * (e.wide > 0.5 ? 2.2 : 1.3)); }
  const drop = top[1] - f.bottom[1];
  const v0 = clamp(2.5 + drop * 0.06, 2.5, 7);
  const path = []; let a = 0, t = 0, y = top[1], vy = 0, vh = v0, len = 0;
  const dt = 0.04;
  const floorY = Math.max(f.bottom[1], 0);
  path.push({ a: -Math.min(6, width), y: top[1] + 0.05, t: -1, len: -Math.min(6, width) });
  path.push({ a: 0, y, t: 0, len: 0 });
  while (y > floorY - 1 && t < 12) {
    t += dt; vy += 9.81 * dt; vy = Math.min(vy, 32); vh *= 1 - 0.12 * dt;
    let na = a + vh * dt; const ny = y - vy * dt;
    // stay clear of the face
    let guard = 0;
    while (guard++ < 200 && height(top[0] + dx * na, top[2] + dz * na) > ny - 0.8) na += 0.25;
    if (rockFront) na = Math.max(na, rockFront(ny) + 0.8 + width * 0.05);
    if (na - a > vh * dt) vh = Math.max(vh * 0.98, 1.5);
    len += Math.hypot(na - a, ny - y); a = na; y = ny;
    path.push({ a, y, t, len });
  }
  // where the sheet clears the rock and begins to fall
  const lipA = path.length > 2 ? Math.max(0, path[2].a) : 0;
  const sa = smooth(path.map((p) => p.a), 4, 2);
  path.forEach((p, i) => { if (i > 1) p.a = Math.max(p.a * 0.5 + sa[i] * 0.5, sa[i]); p.x = top[0] + dx * p.a; p.z = top[2] + dz * p.a; });
  const e = path[path.length - 1];
  return { id: f.id, name: f.name, top, bottom: [e.x, floorY, e.z], dir: [dx, dz], width, drop, path, lip: [top[0] + dx * lipA, top[1], top[2] + dz * lipA], lipOffset: lipA };
}
