// Architectural pieces. Walls are authored in a local XY plane facing +Z.
import { m4, v3, lerp, clamp } from '../../../engine/math.js';
import { archPts, archRise } from '../kit/geo.js';

const PI = Math.PI, TAU = PI * 2;

/** Run fn with a frame whose origin is at (x,y,z) on a wall and whose +Z faces direction (nx,nz). */
export function onWall(g, x, y, z, nx, nz, fn) { g.push(m4.compose([x, y, z], Math.atan2(nx, nz))); fn(g); g.pop(); }

/** Subdivided quad in XY (facing +Z) so that vertex AO and lighting vary smoothly. */
export function panel(g, x0, y0, x1, y1, z = 0, o = {}) {
  const w = x1 - x0, h = y1 - y0; if (w <= 1e-4 || h <= 1e-4) return;
  const st = o.step || 4, nu = clamp(Math.ceil(w / st), 1, 24), nv = clamp(Math.ceil(h / st), 1, 16);
  const base = g.vcount, ao0 = g._ao;
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
    const x = x0 + (w * i) / nu, y = y0 + (h * j) / nv;
    if (o.ao) g.extra(o.ao(x, y) * ao0, 0, 0, o.grime ? o.grime(x, y) : 0);
    g.vertex(x, y, z, 0, 0, 1, x + (o.u || 0), y);
  }
  if (o.ao) g.extra(ao0, 0, 0, 0);
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = base + j * (nu + 1) + i; g.quadIdx(a, a + 1, a + nu + 2, a + nu + 1); }
}

/**
 * Wall of width w (centred on x=0) and height h with arched openings.
 * holes: [{x, y, w, h, pointed, depth, fill(g, hole, outline)}]
 */
export function wall(g, w, h, holes = [], o = {}) {
  const hs = holes.slice().sort((a, b) => a.x - b.x);
  // group into columns
  const cols = [];
  for (const q of hs) { const c = cols[cols.length - 1]; if (c && q.x - q.w / 2 < c.x1 - 1e-3) { c.list.push(q); c.x1 = Math.max(c.x1, q.x + q.w / 2); c.x0 = Math.min(c.x0, q.x - q.w / 2); } else cols.push({ x0: q.x - q.w / 2, x1: q.x + q.w / 2, list: [q] }); }
  let x = -w / 2;
  const mat = g.mat, col = g._color;
  for (const c of cols) {
    panel(g, x, 0, c.x0, h, 0, o);
    let y = 0;
    for (const q of c.list.sort((a, b) => a.y - b.y)) {
      const pt = q.pointed ?? 0.8, rise = q.flat ? 0 : Math.min(archRise(q.w, pt), q.h), spring = q.h - rise;
      const seg = o.seg || 8;
      let top;
      if (q.flat) top = [[-q.w / 2, q.h], [q.w / 2, q.h]];
      else { const full = archRise(q.w, pt); top = archPts(q.w, 0, pt, seg).map(([ax, ay]) => [ax, spring + (ay / full) * rise]); }
      q.spring = spring; q.top = top;
      panel(g, c.x0, y, c.x1, q.y, 0, o);
      panel(g, c.x0, q.y, q.x - q.w / 2, q.y + q.h, 0, o); panel(g, q.x + q.w / 2, q.y, c.x1, q.y + q.h, 0, o);
      // spandrel
      if (!q.flat) for (let i = 0; i < top.length - 1; i++) {
        const a = top[i], b = top[i + 1], X0 = q.x + a[0], X1 = q.x + b[0], Y0 = q.y + a[1], Y1 = q.y + b[1], YT = q.y + q.h;
        if (o.ao) g.extra(o.ao(X0, Y0), 0, 0, 0);
        const k = g.vcount;
        g.vertex(X0, Y0, 0, 0, 0, 1, X0, Y0); g.vertex(X1, Y1, 0, 0, 0, 1, X1, Y1); g.vertex(X1, YT, 0, 0, 0, 1, X1, YT); g.vertex(X0, YT, 0, 0, 0, 1, X0, YT);
        g.quadIdx(k, k + 1, k + 2, k + 3);
        if (o.ao) g.extra(1, 0, 0, 0);
      }
      y = q.y + q.h;
      // reveal
      const out = [[-q.w / 2, 0], ...top, [q.w / 2, 0]].map(([a, b]) => [q.x + a, q.y + b]);
      q.outline = out;
      const d = q.depth ?? 0.6, sp = q.splay || 0;
      if (d > 0) {
        if (q.revealMat) g.m(q.revealMat);
        const inner = out.map(([a, b]) => [q.x + (a - q.x) * (1 - sp), q.y + (b - q.y) * (1 - sp * 0.3) + (q.y > 0.01 ? sp * q.w * 0.5 : 0)]);
        q.inner = inner;
        let acc = 0;
        const ring = q.y > 0.01 ? [...out, out[0]] : out, ring2 = q.y > 0.01 ? [...inner, inner[0]] : inner;
        for (let i = 0; i < ring.length - 1; i++) {
          const a = ring[i], b = ring[i + 1], a2 = ring2[i], b2 = ring2[i + 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
          if (l < 1e-5) continue;
          g.extra(0.8, 0, 0, 0.2);
          g.quad([b[0], b[1], 0], [a[0], a[1], 0], [a2[0], a2[1], -d], [b2[0], b2[1], -d], [[acc + l, 0], [acc, 0], [acc, d], [acc + l, d]]);
          acc += l;
        }
        g.extra(1, 0, 0, 0);
        g.mat = mat; g._color = col;
      } else q.inner = out;
      if (q.fill) { q.fill(g, q); g.mat = mat; g._color = col; g.extra(1, 0, 0, 0); }
    }
    panel(g, c.x0, y, c.x1, h, 0, o);
    x = c.x1;
  }
  panel(g, x, 0, w / 2, h, 0, o);
  return hs;
}

/** Moulded surround for an opening made by wall(). */
export function surround(g, q, s = 0.3, o = {}) {
  const path = q.outline;
  const prof = o.simple ? [[0, -0.05], [0, s * 0.3], [s * 0.5, s * 0.5], [s, s * 0.3], [s, 0]]
    : [[-0.02, -0.1, 0.6, 0, 0.4], [0, s * 0.15, 0.8, 0.2, 0.2], [s * 0.12, s * 0.3, 1, 0.6, 0], [s * 0.3, s * 0.32, 1, 0.5, 0], [s * 0.4, s * 0.2, 0.7, 0, 0.5], [s * 0.55, s * 0.25, 0.8, 0, 0.3], [s * 0.7, s * 0.5, 1, 0.6, 0], [s * 0.88, s * 0.5, 1, 0.6, 0], [s, s * 0.3, 0.9, 0.2, 0], [s, 0, 0.6, 0, 0.4]];
  g.sweep(path, prof, { closed: !!o.closed, side: -1 });
}

/** Glazed gothic window filling an opening. */
export function glazing(g, q, col = [0.6, 0.7, 1], o = {}) {
  const d = q.depth ?? 0.6, z = -d + 0.02;
  g.m(o.mat || 'glazing', col);
  const pts = q.inner;
  if (o.grad !== false) {
    // vertical gradient via strips
    const cx = q.x, y0 = pts[0][1], y1 = Math.max(...pts.map((p) => p[1]));
    const base = g.vcount, cy = (y0 + y1) / 2;
    g.extra(1, 0, 0, 0); g.vertex(cx, cy, z, 0, 0, 1, cx, cy);
    for (const p of pts) { g.extra(0.35 + 0.5 * ((p[1] - y0) / (y1 - y0)), 0, 0, 0); g.vertex(p[0], p[1], z, 0, 0, 1, p[0], p[1]); }
    for (let i = 0; i < pts.length; i++) g.tri(base, base + 1 + ((i + 1) % pts.length), base + 1 + i);
    g.extra(1, 0, 0, 0);
  } else g.slab(pts, z, z, { sides: false });
  if (o.bars === 0) return;
  g.m(o.barMat || 'trimDark');
  const x0 = pts[0][0], x1 = pts[pts.length - 1][0], W = x1 - x0, y0 = pts[0][1], yS = q.y + q.spring;
  const n = o.bars || Math.max(1, Math.round(W / 0.9)), t = o.t || Math.max(0.05, W * 0.035);
  for (let i = 1; i < n; i++) g.box(x0 + (W * i) / n, (y0 + yS) / 2, z + 0.05, t, yS - y0, t * 1.4);
  const rows = Math.max(1, Math.round((yS - y0) / (o.rowH || 2.2)));
  for (let j = 1; j < rows; j++) g.box((x0 + x1) / 2, y0 + ((yS - y0) * j) / rows, z + 0.05, W, t * 0.7, t);
  if (n > 1 && !q.flat) {
    const lw = W / n;
    for (let i = 0; i < n; i++) { g.push(m4.compose([x0 + lw * (i + 0.5), yS, z + 0.05])); g.sweep(archPts(lw - t, 0, 1, 5), [[0, -t / 2], [0, t / 2], [t, t / 2], [t, -t / 2]], { closed: false, side: -1 }); g.pop(); }
    const top = Math.max(...pts.map((p) => p[1])), r = Math.min(W * 0.22, (top - yS) * 0.3);
    if (r > 0.15) { g.push(m4.compose([(x0 + x1) / 2, yS + (top - yS) * 0.55, z + 0.05], [PI / 2, 0, 0])); g.ring(0, 0, 0, r, t * 0.6, 16, 4); g.pop(); }
  }
}

/** Clustered gothic pier. */
export function pier(g, x, y, z, r, h, o = {}) {
  const n = o.shafts ?? 8, seg = o.seg || 12;
  g.push(m4.compose([x, y, z]));
  const m0 = g.mat;
  // plinth & base
  g.lathe([[r * 1.45, 0], [r * 1.45, r * 0.9], [r * 1.3, r * 1.05]], { seg: 8, flat: true, phase: PI / 8 });
  g.extra(0.8, 0, 0.3, 0.2);
  g.rev([[r * 1.3, r * 1.0], [r * 1.32, r * 1.15], [r * 1.15, r * 1.3], [r * 1.2, r * 1.42], [r * 1.0, r * 1.6]], { seg });
  g.extra(1, 0, 0, 0);
  const y0 = r * 1.5, y1 = h - r * 1.1;
  const core = n ? r * 0.72 : r;
  // shaft with vertical subdivisions for AO
  g.surf(g.seg(seg, 6), Math.max(1, Math.round(h / 6)), (u, v) => [Math.cos(u * TAU) * core, lerp(y0, y1, v), Math.sin(u * TAU) * core], { wrap: true, inside: (p) => [0, p[1], 0], pen: (u, v) => [n ? 0.7 : 1 - 0.3 * (1 - Math.min(1, v * 6)), 0, 0] });
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU, sr = (i % 2 ? 0.2 : 0.3) * r, d = r * 0.78;
    g.cylinder(Math.cos(a) * d, y0, Math.sin(a) * d, sr, sr, y1 - y0, g.seg(8, 5), { caps: false });
    if (o.bands) for (let b = 1; b <= o.bands; b++) g.cylinder(Math.cos(a) * d, lerp(y0, y1, b / (o.bands + 1)), Math.sin(a) * d, sr * 1.3, sr * 1.3, sr * 0.8, 8);
  }
  // capital
  g.extra(0.85, 0, 0.3, 0.2);
  g.rev([[r * 0.95, y1 - 0.01], [r * 1.12, y1 + r * 0.05], [r * 1.12, y1 + r * 0.15], [r * 1.0, y1 + r * 0.22], [r * 1.08, y1 + r * 0.5], [r * 1.35, y1 + r * 0.85]], { seg });
  g.extra(1, 0, 0.4, 0);
  g.lathe([[r * 1.3, y1 + r * 0.85], [r * 1.45, y1 + r * 0.9], [r * 1.45, h], [0, h]], { seg: 8, flat: true, phase: PI / 8 });
  g.extra(1, 0, 0, 0);
  if (o.leaves && !g.lod) for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; g.ell(Math.cos(a) * r * 1.12, y1 + r * 0.55, Math.sin(a) * r * 1.12, r * 0.2, r * 0.26, r * 0.2, 6); }
  g.mat = m0; g.pop();
}

/** Arch rib spanning between two points a,b (at springing height) rising `rise`. */
export function rib(g, a, b, rise, w = 0.3, d = 0.4, o = {}) {
  const dx = b[0] - a[0], dz = b[2] - a[2], L = Math.hypot(dx, dz);
  const pt = o.pointed ?? 0.8, full = archRise(L, pt), seg = o.seg || 8;
  const pts = archPts(L, 0, pt, seg).map(([x, y]) => [x, (y / full) * rise]);
  g.push(m4.compose([(a[0] + b[0]) / 2, a[1], (a[2] + b[2]) / 2], Math.atan2(-dz, dx)));
  // path runs left->right over the top (clockwise) so outward is up; build the rib hanging inward
  const hw = w / 2;
  const prof = o.simple ? [[0.05, -hw], [-d, -hw * 0.6], [-d, hw * 0.6], [0.05, hw]] : [[0.05, -hw, 0.6, 0, 0.4], [-d * 0.4, -hw, 0.8, 0, 0.2], [-d * 0.55, -hw * 0.6, 0.8, 0, 0.3], [-d * 0.8, -hw * 0.6, 1, 0.4, 0], [-d, -hw * 0.25, 1, 0.6, 0], [-d, hw * 0.25, 1, 0.6, 0], [-d * 0.8, hw * 0.6, 1, 0.4, 0], [-d * 0.55, hw * 0.6, 0.8, 0, 0.3], [-d * 0.4, hw, 0.8, 0, 0.2], [0.05, hw, 0.6, 0, 0.4]];
  sweepIn(g, pts, prof);
  g.pop();
}
function sweepIn(g, pts, prof) {
  // hanging section: `out` <= 0 goes toward the arch centre. Map onto the standard sweep by mirroring.
  const n = pts.length, len = [0];
  const N = pts.map((p, i) => { if (i) len.push(len[i - 1] + Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1])); const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)]; const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1; return [-dy / l, dx / l]; });
  for (let s = 0; s < prof.length - 1; s++) {
    const A = prof[s], B = prof[s + 1], dO = B[0] - A[0], dZ = B[1] - A[1], l = Math.hypot(dO, dZ) || 1;
    const no = -dZ / l, nz = dO / l, base = g.vcount;
    for (let i = 0; i < n; i++) for (let e = 0; e < 2; e++) {
      const f = e ? B : A;
      g.extra(f[2] ?? 1, 0, f[3] ?? 0, f[4] ?? 0);
      g.vertex(pts[i][0] + N[i][0] * f[0], pts[i][1] + N[i][1] * f[0], f[1], N[i][0] * no, N[i][1] * no, nz, len[i], (s + e) * l);
    }
    for (let i = 0; i < n - 1; i++) { const a = base + i * 2; g.quadIdx(a, a + 2, a + 3, a + 1); }
  }
  g.extra(1, 0, 0, 0);
}

/** Height of a pointed arch of span L and rise R at offset x from centre. */
export function archY(x, L, R, pt = 0.8) {
  const hw = L / 2, rad = hw * (1 + pt), cx = rad - hw, full = Math.sqrt(rad * rad - cx * cx);
  const q = Math.abs(x) + cx;
  return (Math.sqrt(Math.max(0, rad * rad - q * q)) / full) * R;
}

/** Quadripartite rib vault over the rectangle, springing at y. */
export function vault(g, x0, z0, x1, z1, y, rise, o = {}) {
  const W = x1 - x0, D = z1 - z0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, n = o.n || 8, pt = o.pointed ?? 0.8;
  const web = g.mat;
  // four webs, each a grid; slight doming
  for (let k = 0; k < 4; k++) {
    g.surf(n, n, (s, t) => {
      // s across the web edge, t from edge (0) to centre (1)
      const a = (s * 2 - 1) * (1 - t), b = 1 - t;
      let u, v; if (k === 0) { u = a; v = -b; } else if (k === 1) { u = a; v = b; } else if (k === 2) { u = -b; v = a; } else { u = b; v = a; }
      const along = k < 2 ? archY(u * W / 2, W, rise, pt) : archY(v * D / 2, D, rise, pt);
      return [cx + (u * W) / 2, y + Math.max(along, t > 0.999 ? rise : 0) + (o.dome || 0) * t, cz + (v * D) / 2];
    }, { dir: [0, -1, 0], uvs: [k < 2 ? W : D, (k < 2 ? D : W) / 2], pen: (s, t) => [0.55 + 0.45 * Math.min(1, Math.sin(s * PI) * 1.5 + t * 0.5), 0, 0.2 * (1 - t)] });
  }
  if (o.ribMat) g.m(o.ribMat);
  const rw = o.rw || Math.max(0.18, W * 0.03), ro = { seg: o.seg || 7, simple: o.simple, pointed: pt };
  const dm = o.dome || 0;
  rib(g, [x0, y, z0], [x1, y, z1], rise + dm, rw, rw * 1.3, ro);
  rib(g, [x1, y, z0], [x0, y, z1], rise + dm, rw, rw * 1.3, ro);
  if (o.edges !== false) {
    rib(g, [x0, y, z0], [x1, y, z0], rise, rw * 1.3, rw * 1.6, ro);
    rib(g, [x0, y, z0], [x0, y, z1], rise, rw * 1.3, rw * 1.6, ro);
  }
  if (o.boss !== false) { if (o.bossMat) g.m(o.bossMat); g.ell(cx, y + rise + dm - rw * 1.1, cz, rw * 1.5, rw * 0.9, rw * 1.5, 8); }
  g.mat = web;
}

/** Horizontal moulding along local X at height y, projecting +Z. */
export function cornice(g, x0, x1, y, s = 0.3, o = {}) {
  const prof = o.simple ? [[0, 0], [s * 0.3, s * 0.6], [s, s * 0.7], [s, 0]] : [[0, 0, 0.6, 0, 0.4], [s * 0.1, s * 0.25, 0.8, 0, 0.2], [s * 0.25, s * 0.3, 0.9, 0.3, 0], [s * 0.5, s * 0.6, 0.9, 0, 0.1], [s * 0.6, s * 0.75, 1, 0.5, 0], [s * 0.9, s * 0.75, 1, 0.6, 0], [s, s * 0.65, 1, 0.5, 0], [s, 0, 0.9, 0, 0]];
  // travelling +X with `out` = up requires a clockwise-equivalent side
  g.sweep([[x1, y], [x0, y]], prof, { closed: false, side: 1 });
}

export function floor(g, x0, z0, x1, z1, y = 0, step = 6, down = false) {
  const nu = clamp(Math.ceil((x1 - x0) / step), 1, 40), nv = clamp(Math.ceil((z1 - z0) / step), 1, 40);
  g.surf(nu, nv, (u, v) => [lerp(x0, x1, u), y, lerp(z0, z1, v)], { dir: [0, down ? -1 : 1, 0], uv: (u, v) => [lerp(x0, x1, u), lerp(z0, z1, v)] });
}

/** Straight flight of steps rising along local +Z from the origin. */
export function steps(g, w, n, rise, run, o = {}) {
  for (let i = 0; i < n; i++) {
    const h = rise * (i + 1);
    if (o.solid !== false) g.cbox(0, h / 2, run * (i + 0.5), w, h, run, 0.015, { skipBottom: true });
    else g.cbox(0, h - 0.03, run * (i + 0.5), w, 0.06, run + 0.03, 0.01);
  }
}

/** Balustrade from a to b (points on the floor line). */
export function balustrade(g, a, b, h = 1.0, o = {}) {
  const L = v3.dist(a, b), gap = o.gap || 0.28, n = Math.max(1, Math.round(L / gap));
  const r = o.r || 0.035;
  g.bar([a[0], a[1] + h, a[2]], [b[0], b[1] + h, b[2]], o.rw || 0.12, 0.08, 0.02);
  g.bar([a[0], a[1] + 0.06, a[2]], [b[0], b[1] + 0.06, b[2]], (o.rw || 0.12) * 0.9, 0.1, 0.015);
  for (let i = 0; i <= n; i++) {
    const p = v3.lerp(a, b, i / n);
    if (i % (o.every || 8) === 0 || i === n) { g.cblock(p[0], p[1], p[2], 0.16, h + 0.08, 0.16, 0.02); if (o.finial !== false) g.ball(p[0], p[1] + h + 0.16, p[2], 0.08, 8); continue; }
    if (g.lod || o.plain) g.box(p[0], p[1] + h / 2, p[2], r * 1.6, h - 0.1, r * 1.6, 'yY');
    else g.lathe([[r * 1.3, 0.1], [r * 1.3, 0.16], [r * 0.8, 0.2], [r * 1.5, h * 0.38], [r * 0.7, h * 0.7], [r * 1.1, h * 0.78], [r * 0.8, h * 0.84], [r * 1.2, h - 0.04]], { seg: 6, x: p[0], y: p[1], z: p[2], crease: 60 });
  }
}
