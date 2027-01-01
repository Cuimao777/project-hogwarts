// Architectural components: pierced walls, windows, doors, roofs, chimneys, stairs.
import { Geo, TAU, add, sub, mul, mad, cross, norm, dot, dist, lerp, clamp, smoothstep, noise2, rng, AN, M } from './geo.js';

/** Enter a facade frame: local x along the wall from a to b (XZ), +z outward (to the right of a->b seen from above... see below). */
export function facade(g, ax, az, bx, bz, fn, y = 0) {
  const dx = bx - ax, dz = bz - az, L = Math.hypot(dx, dz), X = [dx / L, 0, dz / L];
  // Z = X x Y  => outward when walking counter-clockwise seen from above? walking +x on the south side gives +z.
  const Z = [-X[2], 0, X[0]];
  g.frame([ax, y, az], X, [0, 1, 0], Z); fn(L, g); g.pop();
}
/** four facades of a centred rectangle; fn(side, L) side 0 = +z front, 1 = +x, 2 = -z, 3 = -x. Origin at centre of each side. */
export function sides(g, w, d, fn, cx = 0, cz = 0) {
  const hw = w / 2, hd = d / 2;
    const S = [[0, hd, 0, w], [hw, 0, Math.PI / 2, d], [0, -hd, Math.PI, w], [-hw, 0, -Math.PI / 2, d]];
  S.forEach(([x, z, yaw, L], i) => { g.push(); g.transform([cx + x, 0, cz + z], yaw); fn(i, L); g.pop(); });
}

/**
 * Wall face in local XY at z=0 spanning x0..x1, y0..y1 with rectangular holes [{x0,x1,y0,y1}].
 * depth: reveal depth. top: optional fn(x)->y for gables (holes must lie below).
 */
export function wall(g, x0, x1, y0, y1, holes = [], depth = 0.25, o = {}) {
  const xs = [x0, x1];
  const H = holes.filter((h) => h.x1 > x0 && h.x0 < x1);
  for (const h of H) xs.push(clamp(h.x0, x0, x1), clamp(h.x1, x0, x1));
  if (o.top) { const n = o.n || 8; for (let i = 1; i < n; i++) xs.push(lerp(x0, x1, i / n)); for (const k of o.kx || []) xs.push(k); }
  xs.sort((a, b) => a - b);
  const top = o.top || (() => y1);
  const z = o.z || 0;
  const ao = g._ao;
  const quad = (a, b, ya, yb0, yb1) => {
    if (yb0 - ya < 1e-4 && yb1 - ya < 1e-4) return;
    if (o.ao) {
      // split vertically near the ground for baked occlusion
      const i = g.vcount, P = [[a, ya], [b, ya], [b, yb1], [a, yb0]];
      for (const [px, py] of P) { g.ao(ao * o.ao(px, py)); g.vertex(px, py, z, 0, 0, 1, px + g.uo, py + g.vo); }
      g.quadIdx(i, i + 1, i + 2, i + 3); g.ao(ao); return;
    }
    g.quv([a, ya, z], [b, ya, z], [b, yb1, z], [a, yb0, z], [a + g.uo, ya + g.vo, b + g.uo, ya + g.vo, b + g.uo, yb1 + g.vo, a + g.uo, yb0 + g.vo], [0, 0, 1]);
  };
  for (let i = 0; i < xs.length - 1; i++) {
    const a = xs[i], b = xs[i + 1]; if (b - a < 1e-4) continue;
    const mid = (a + b) / 2, col = H.filter((h) => h.x0 <= mid && h.x1 >= mid).sort((p, q) => p.y0 - q.y0);
    let y = y0;
    for (const h of col) { if (h.y0 > y) quad(a, b, y, h.y0, h.y0); y = Math.max(y, h.y1); }
    const ta = Math.max(y, top(a)), tb = Math.max(y, top(b));
    if (o.ao && o.split && y < o.split && Math.min(ta, tb) > o.split) { quad(a, b, y, o.split, o.split); y = o.split; }
    quad(a, b, y, ta, tb);
  }
  if (depth > 0) for (const h of H) {
    const rm = g.mat; if (o.reveal !== undefined) g.m(o.reveal);
    g.ao(ao * 0.7);
    const zb = z - depth;
    g.q([h.x0, h.y0, z], [h.x0, h.y0, zb], [h.x0, h.y1, zb], [h.x0, h.y1, z]);
    g.q([h.x1, h.y0, zb], [h.x1, h.y0, z], [h.x1, h.y1, z], [h.x1, h.y1, zb]);
    g.ao(ao * 0.5); g.q([h.x0, h.y1, z], [h.x0, h.y1, zb], [h.x1, h.y1, zb], [h.x1, h.y1, z]);
    g.ao(ao); if (!h.door) g.q([h.x0, h.y0, zb], [h.x0, h.y0, z], [h.x1, h.y0, z], [h.x1, h.y0, zb]);
    g.mat = rm;
  }
}
export const hole = (cx, y0, w, h, o = {}) => ({ x0: cx - w / 2, x1: cx + w / 2, y0, y1: y0 + h, cx, w, h, ...o });

function keep(g, fn) { const m = g.mat, c = g._color, e = g._extra, a = g._ao, gr = g.group, cr = [g.cr, g.cg, g.cb, g.expo]; fn(); g.mat = m; g._color = c; g._extra = e; g._ao = a; g.group = gr; [g.cr, g.cg, g.cb, g.expo] = cr; }
export { keep };

/** Fill a window hole. o: {mat, group, depth, trim, sill, lintel, shutters, shutterMat, box, flat} */
export function windowIn(g, h, o = {}) {
  keep(g, () => {
    const d = o.flat ? -0.03 : (o.depth ?? 0.22);
    g.c(1); g.ao(1); g.m(o.mat || 'window'); g.group = o.group ?? g.group;
    g.pane(h.x0, h.y0, h.x1, h.y1, -d);
    g.group = 0;
    if (g.lo) return;
    const trim = o.trim === undefined ? 'trim' : o.trim;
    if (trim) {
      g.m(trim); g.jit(0.08, 0.92);
      const t = o.tw ?? 0.16, p = o.proud ?? 0.04;
      g.b(h.x0 - t - 0.04, h.y0 - 0.12, -d, h.x1 + t + 0.04, h.y0 + 0.01, p + 0.07, { ch: 0.02, skip: 'z' }); // sill
      if (o.surround !== false) {
        g.b(h.x0 - t, h.y1, -0.05, h.x1 + t, h.y1 + t * 1.3, p, { ch: 0.02, skip: 'z' });
        if (g.hi) { g.b(h.x0 - t, h.y0, -0.05, h.x0 + 0.005, h.y1, p, { ch: 0.015, skip: 'zyY' }); g.b(h.x1 - 0.005, h.y0, -0.05, h.x1 + t, h.y1, p, { ch: 0.015, skip: 'zyY' }); }
        else { g.q([h.x0 - t, h.y0, p], [h.x0, h.y0, p], [h.x0, h.y1, p], [h.x0 - t, h.y1, p]); g.q([h.x1, h.y0, p], [h.x1 + t, h.y0, p], [h.x1 + t, h.y1, p], [h.x1, h.y1, p]); }
      } else g.b(h.x0 - 0.2, h.y1, -0.05, h.x1 + 0.2, h.y1 + 0.24, p, { ch: 0.02, skip: 'z' });
    }
    if (o.mullion && g.hi) { g.m(o.mullion); g.b(h.cx - 0.04, h.y0, -d, h.cx + 0.04, h.y1, -d + 0.1, 0.01); if (h.h > 1.5) g.b(h.x0, h.y0 + h.h * 0.62, -d, h.x1, h.y0 + h.h * 0.62 + 0.07, -d + 0.1, 0.01); }
    if (o.shutters) {
      g.m(o.shutterMat || 'paint'); const sw = h.w / 2, off = (o.tw ?? 0.16) * (trim && o.surround !== false ? 1 : 0.2);
      for (const s of [-1, 1]) {
        const hx = s < 0 ? h.x0 - off : h.x1 + off;
        g.push(); g.translate(hx, 0, 0.07); g.rotateY(-s * (o.open ?? 0.15));
        g.b(s * 0.02, h.y0, -0.02, s * sw, h.y1, 0.02, { ch: 0.01 });
        if (g.hi) for (const yy of [h.y0 + 0.2, h.y1 - 0.2]) g.b(s * 0.05, yy - 0.05, 0.02, s * (sw - 0.03), yy + 0.05, 0.045, 0);
        g.pop();
      }
    }
    if (o.box && g.hi) {
      g.m('planks'); g.c(0.8); g.b(h.x0 - 0.05, h.y0 - 0.36, 0.02, h.x1 + 0.05, h.y0 - 0.12, 0.3, 0.01);
      const R = g.R, tintc = o.box === true ? [1, 0.5, 0.4] : o.box;
      g.m('flowers'); g.c(...tintc);
      for (let x = h.x0 + 0.1; x < h.x1; x += 0.3) { g.anim(AN.SWAY, R() * 10, 0.5); g.card('flowers', [x, h.y0 + 0.05, 0.18], [0.25, 0, R.range(-0.1, 0.1)], [0, 0.2, 0.06], [0, 0.8, 0.6], 0, 1); }
      g.still();
    }
  });
}

/** Plank door in a hole. */
export function doorIn(g, h, o = {}) {
  keep(g, () => {
    const d = o.flat ? -0.03 : (o.depth ?? 0.25);
    g.m(o.mat || 'planks_dark'); g.c(o.tint ?? 0.9); g.ao(0.8);
    if (o.double && !g.lo) { g.b(h.x0, h.y0, -d - 0.06, h.cx - 0.01, h.y1, -d, { ch: 0.01, skip: 'z' }); g.b(h.cx + 0.01, h.y0, -d - 0.06, h.x1, h.y1, -d, { ch: 0.01, skip: 'z' }); }
    else g.q([h.x0, h.y0, -d], [h.x1, h.y0, -d], [h.x1, h.y1, -d], [h.x0, h.y1, -d]);
    g.ao(1);
    if (g.lo) return;
    const trim = o.trim === undefined ? 'trim' : o.trim;
    if (trim) {
      g.m(trim); g.jit(0.06, 0.9); const t = o.tw ?? 0.2;
      g.b(h.x0 - t, h.y1, -0.05, h.x1 + t, h.y1 + t * 1.4, 0.06, { ch: 0.025, skip: 'z' });
      g.b(h.x0 - t, h.y0 - 0.3, -0.05, h.x0 + 0.005, h.y1, 0.05, { ch: 0.02, skip: 'zyY' }); g.b(h.x1 - 0.005, h.y0 - 0.3, -0.05, h.x1 + t, h.y1, 0.05, { ch: 0.02, skip: 'zyY' });
    }
    if (o.step !== false) { g.m(o.stepMat || 'trim'); g.c(0.85); g.b(h.x0 - 0.25, h.y0 - (o.stepDown ?? 0.6), -d, h.x1 + 0.25, h.y0, 0.45, { ch: 0.03, skip: 'y' }); }
    if (g.hi) {
      g.m('iron'); g.c(1);
      const leaves = o.double ? [[h.x0, 1, h.w / 2], [h.x1, -1, h.w / 2]] : [[h.x0, 1, h.w]];
      for (const [x, s, w] of leaves) {
        for (const y of [h.y0 + h.h * 0.2, h.y0 + h.h * 0.8]) g.b(x, y - 0.035, -d, x + s * w * 0.7, y + 0.035, -d + 0.015, 0);
        g.push(); g.translate(x + s * (w - 0.14), h.y0 + Math.min(1.1, h.h * 0.48), -d + 0.03); g.rotateX(Math.PI / 2); g.torus(0, 0, 0.05, 0.06, 0.012, 10, 4); g.pop();
      }
    }
  });
}

/** Arched head filler above a rectangular hole: fills the spandrels of the top `rise` of the hole. */
export function archFill(g, h, rise, depth = 0.25, o = {}) {
  const n = g.seg(10, 4), ys = h.y1 - rise, hw = h.w / 2;
  const pt = (i) => { const a = Math.PI * (i / n); if (o.pointed) { const t = i / n, s = t < 0.5 ? -1 : 1, u = t < 0.5 ? t * 2 : (1 - t) * 2; const ang = u * Math.PI / 3; return [h.cx + s * (hw * 2 * Math.cos(ang) - hw) , ys + (Math.sin(ang) / 0.866) * rise]; } return [h.cx - Math.cos(a) * hw, ys + Math.sin(a) * rise]; };
  for (let i = 0; i < n; i++) {
    const a = pt(i), b = pt(i + 1);
    g.qo([a[0], a[1], 0], [b[0], b[1], 0], [b[0], h.y1, 0], [a[0], h.y1, 0], [0, 0, 1]);
    g.qo([a[0], a[1], 0], [b[0], b[1], 0], [b[0], b[1], -depth], [a[0], a[1], -depth], [h.cx - (a[0] + b[0]) / 2, ys - (a[1] + b[1]) / 2 - 0.01, 0]);
  }
  if (o.ring && !g.lo) keep(g, () => {
    g.m(o.ring); const t = o.rt ?? 0.25, m = g.hi ? Math.max(7, Math.round((hw * 3.2) / 0.3)) | 1 : n;
    const P = (u, e) => { if (o.pointed) { const s = u < 0.5 ? -1 : 1, v = u < 0.5 ? u * 2 : (1 - u) * 2, ang = v * Math.PI / 3, r = hw * 2 + e; return [h.cx + s * (r * Math.cos(ang) - hw), ys + (Math.sin(ang) / 0.866) * (rise + e * (rise / (hw * 1.7)))]; } const a = Math.PI * u; return [h.cx - Math.cos(a) * (hw + e), ys + Math.sin(a) * (rise + e)]; };
    for (let i = 0; i < m; i++) {
      const gap = g.hi ? 0.004 : 0, u0 = i / m + gap, u1 = (i + 1) / m - gap, key = i === (m >> 1) && g.hi;
      g.jit(0.1, 0.9);
      g.slab([P(u0, 0), P(u1, 0), P(u1, t + (key ? 0.08 : 0)), P(u0, t + (key ? 0.08 : 0))], -0.05, key ? 0.09 : 0.05, { back: false, sides: g.hi });
    }
  });
}

/**
 * Gable roof, ridge along X, centred at origin. w = length (x), d = span (z), y = eave height at wall line, h = rise.
 * o: {over, verge, sag, thick, mat, under, flare, gable (material) , courses}
 * returns profile fn
 */
export function gableRoof(g, w, d, y, h, o = {}) {
  const over = o.over ?? 0.35, verge = o.verge ?? 0.25, th = o.thick ?? 0.14, sag = o.sag ?? 0.12, flare = o.flare ?? 0;
  const hw = w / 2 + verge, hd = d / 2, slope = h / hd, seed = o.seed ?? g.R() * 100;
  const ext = hd + over;
  // height of roof surface at (x, zz) where zz = |z|
  const Y = (x, zz) => {
    const u = x / hw, t = zz / ext;
    let yy = y + h - zz * slope;
    yy -= sag * (1 - u * u) * (1 - t * 0.6);
    if (flare) yy += flare * smoothstep(0.6, 1.0, t) ** 2;
    if (o.wave !== 0 && !g.lo) yy += noise2(x * 0.35 + seed, zz * 0.4) * (o.wave ?? 0.04);
    return yy;
  };
  keep(g, () => {
    if (o.mat) g.m(o.mat);
    const nu = g.lo ? 1 : g.hi ? clamp(Math.round(w / 1.2), 2, 16) : clamp(Math.round(w / 4), 1, 4), nv = g.lo ? 1 : g.hi ? (flare ? 6 : 4) : flare ? 3 : 1;
    const tint = o.tint ?? 1; g.c(tint);
    for (const s of [1, -1]) {
      if (o.only && o.only !== s) continue;
      // surface: u along x, v up the slope
      const P = (u, v) => { const x = lerp(-hw, hw, s > 0 ? u : 1 - u), zz = ext * (1 - v); return [x, Y(x, zz), s * zz]; };
      if (o.courses && g.hi) {
        // real stepped courses
        const L = Math.hypot(ext, ext * slope), n = Math.max(3, Math.round(L / o.courses));
        for (let c = 0; c < n; c++) {
          const v0 = c / n, v1 = (c + 1) / n, lift = 0.035;
          g.uo = c * 1.7;
          g.surf(nu, 1, (u, v) => { const p = P(u, lerp(v0, v1, v)); p[1] += lift * (1 - v) + 0.005; return p; }, { uv: (u, v, p) => [p[0] * s + g.uo, lerp(v0, v1, v) * L] });
          g.ao(0.6); g.surf(nu, 1, (u, v) => { const p = P(u, v0); p[1] += lift * v + 0.005 - 0.01; return p; }); g.ao(1);
        }
        g.uo = 0;
      } else {
        const L = Math.hypot(ext, ext * slope);
        g.surf(nu, nv, P, { uv: (u, v, p) => [p[0] * s + seed, v * L], pv: o.mossy ? (u, v) => g.moss(o.mossy * (1 - v)) : undefined });
        g.moss(0);
      }
      const rm = g.mat;
      if (!g.lo) {
        // underside + fascia
        g.m(o.under || 'planks_dark'); g.ao(0.55);
        const Q = (u, v) => { const p = P(u, v); return [p[0], p[1] - th, p[2]]; };
        g.surf(nu, Math.min(nv, 3), (u, v) => Q(u, v * (o.fullUnder ? 1 : Math.min(1, (over + 0.3) / ext))), { flip: true });
        g.ao(0.9);
        g.surf(nu, 1, (u, v) => (v ? P(u, 0) : Q(u, 0)));
        for (const e of [0, 1]) g.surf(nv, 1, (u, v) => (v ? P(e, u) : Q(e, u)), { flip: e === 0 });
        g.ao(1);
        if (o.barge && g.hi) { g.m(o.barge); for (const e of [-1, 1]) { const x = e * hw; g.beam([x, Y(x, ext) - th - 0.05, s * ext], [x, Y(x, 0) - th - 0.05, 0], 0.06, 0.24); } }
        if (o.rafters && g.hi) { g.m('timber_dark'); for (let x = -w / 2 + 0.3; x < w / 2; x += 0.7) g.beam([x, Y(x, hd - 0.1) - th - 0.06, s * (hd - 0.1)], [x, Y(x, ext - 0.05) - th - 0.06, s * (ext - 0.05)], 0.08, 0.12, { ch: 0 }); }
      }
      g.mat = rm;
      // icicles
      if (g.hi && o.ice !== false && w > 2) icicles(g, (t) => { const x = lerp(-hw, hw, t); return [x, Y(x, ext) - th, s * (ext - 0.03)]; }, w);
    }
    // ridge
    if (!g.lo && o.ridge !== false && !o.only) {
      g.m(o.ridge || 'trim_dark'); g.c(0.8);
      const n = g.hi ? nu : 1, path = []; for (let i = 0; i <= n; i++) { const x = lerp(-hw, hw, i / n); path.push([x, Y(x, 0), 0]); }
      const r = o.ridgeR ?? 0.13;
      g.sweep(path, [[r * 1.2, -r * slope * 1.1], [r * 0.5, r * 0.6], [-r * 0.5, r * 0.6], [-r * 1.2, -r * slope * 1.1]]);
    }
  });
  // gable walls
  if (o.gable) keep(g, () => {
    g.m(o.gable); if (o.gableTint) g.c(o.gableTint);
    for (const s of [1, -1]) {
      if (o.gableSide && o.gableSide !== s) continue;
      g.push(); g.transform([s * w / 2, 0, 0], s * Math.PI / 2);
      const holes = (o.gableHoles && o.gableHoles(s)) || [];
      const topf = (x) => Y(s * w / 2, Math.abs(x)) - th * 0.5;
      if (g.lo) { g.t3([-hd, y, 0], [hd, y, 0], [0, y + h, 0]); for (const hh of holes) windowIn(g, hh, { flat: true, group: o.group, mat: hh.mat }); }
      else {
        wall(g, -hd, hd, y - 0.01, y + h, holes, 0.2, { top: topf, n: flare ? 8 : 2, kx: [0] });
        for (const hh of holes) (hh.door ? doorIn : windowIn)(g, hh, { group: o.group, depth: 0.2, ...(o.win || {}), ...hh });
      }
      g.pop();
    }
  });
  return { Y, ext, hw, at: (x, z) => Y(x, Math.abs(z)) };
}

export function icicles(g, fn, length, density = 1.2) {
  keep(g, () => {
    g.m('ice'); g.c(1); const R = rng(Math.floor(length * 1000) + g.vcount);
    const n = Math.floor(length * density);
    for (let i = 0; i < n; i++) {
      const t = R(); if (noise2(t * 6, length) < -0.1) continue;
      const p = fn(t), L = R.range(0.12, 0.6) * (R() < 0.1 ? 1.6 : 1), r = 0.02 + L * 0.05;
      const b = g.vcount;
      for (let k = 0; k < 3; k++) { const a = k * 2.094; g.anim(AN.SNOW, 0, 0, 0); g.vertex(p[0] + Math.cos(a) * r, p[1] + 0.02, p[2] + Math.sin(a) * r, Math.cos(a), 0, Math.sin(a), 0, 0); }
      g.anim(AN.SNOW, 0, L, 0); g.vertex(p[0], p[1] - L, p[2], 0, -1, 0, 0, 1);
      g.tri(b, b + 3, b + 1); g.tri(b + 1, b + 3, b + 2); g.tri(b + 2, b + 3, b);
    }
    g.still();
  });
}

/** Hipped / pyramid roof. */
export function hipRoof(g, w, d, y, h, o = {}) {
  const over = o.over ?? 0.35, hw = w / 2 + over, hd = d / 2 + over, flare = o.flare ?? 0;
  const rx = o.rx ?? Math.max(0, hw - hd), rz = o.rz ?? Math.max(0, hd - hw);
  const ye = y - over * (h / (Math.min(w, d) / 2)) * 0.8;
  const nv = g.lo ? 1 : flare ? g.seg(6, 3) : g.hi ? 3 : 1, nu = g.hi ? 4 : 1;
  const prof = (v) => (flare ? Math.pow(v, 1 + flare) : v);
  const C = [[-hw, hd], [hw, hd], [hw, -hd], [-hw, -hd]], T = [[-rx, rz], [rx, rz], [rx, -rz], [-rx, -rz]];
  keep(g, () => {
    if (o.mat) g.m(o.mat);
    for (let i = 0; i < 4; i++) {
      const a = C[i], b = C[(i + 1) % 4], ta = T[i], tb = T[(i + 1) % 4];
      const L = Math.hypot(b[0] - a[0], b[1] - a[1]), run = Math.hypot((a[0] + b[0] - ta[0] - tb[0]) / 2, (a[1] + b[1] - ta[1] - tb[1]) / 2), S = Math.hypot(run, y + h - ye);
      g.surf(nu, nv, (u, v) => { const k = v * 0.999; const ex = lerp(a[0], b[0], u), ez = lerp(a[1], b[1], u), tx = lerp(ta[0], tb[0], u), tz = lerp(ta[1], tb[1], u); return [lerp(ex, tx, k), lerp(ye, y + h, prof(k)) - (o.sag || 0) * Math.sin(u * Math.PI) * Math.sin(v * Math.PI), lerp(ez, tz, k)]; },
        { uv: (u, v) => { const tl = Math.hypot(tb[0] - ta[0], tb[1] - ta[1]); return [(u - 0.5) * lerp(L, tl, v) + i * 3.1, v * S]; } });
      if (!g.lo && o.hips !== false) { const rm = g.mat; g.m(o.hips || 'lead'); const pts = []; for (let k = 0; k <= nv; k++) { const v = k / nv; pts.push([lerp(a[0], b[0] * 0 + a[0], 0) + (ta[0] - a[0]) * v, lerp(ye, y + h, prof(v)) + 0.02, lerp(a[1], ta[1], v)]); } g.tube(pts, 0.07, { seg: 4 }); g.mat = rm; }
    }
    if (!g.lo) { g.m(o.under || 'planks_dark'); g.ao(0.5); g.q([-hw, ye, -hd], [hw, ye, -hd], [hw, ye, hd], [-hw, ye, hd]); }
  });
  return ye;
}

/** Conical / spire roof with bell-cast flare. */
export function spire(g, x, y, z, r, h, o = {}) {
  const seg = o.seg || g.seg(16, 6), n = g.lo ? 2 : g.seg(8, 4), flare = o.flare ?? 0.5, p = [];
  if (!g.lo) p.push([r * 0.8, -0.05]);
  for (let i = 0; i <= n; i++) { const t = i / n; const rr = r * (1 - t) * (1 - flare * 0.28 * (1 - Math.exp(-t * 7))) ; p.push([i === n ? 0 : Math.max(rr, 0.02) , (o.bulge ? t : t) * h]); }
  keep(g, () => {
    if (o.mat) g.m(o.mat);
    g.rev(p, seg, { x, y, z, crease: o.flat ? 50 : 60, flat: o.flat, ph: o.ph });
    if (o.lean) { /* applied by caller */ }
    if (o.finial !== false && !g.lo) finial(g, x, y + h - 0.1, z, o.finial || Math.max(0.6, h * 0.18));
  });
}
export function finial(g, x, y, z, s = 1, mat = 'iron') {
  keep(g, () => {
    g.m(mat); g.c(1);
    if (g.hi) g.rev([[0.06 * s, 0], [0.05 * s, 0.2 * s], [0.11 * s, 0.3 * s], [0.05 * s, 0.42 * s], [0.03 * s, 0.5 * s], [0.025 * s, 1.1 * s], [0, 1.4 * s]], 6, { x, y, z });
    else g.rev([[0.07 * s, 0], [0, 1.3 * s]], 4, { x, y, z });
  });
}

/** Chimney stack from y0 to y1. Returns top centre (local). */
export function chimney(g, x, z, y0, y1, o = {}) {
  const w = o.w ?? 1.1, d = o.d ?? 0.7, pots = o.pots ?? Math.max(1, Math.round(w / 0.55));
  keep(g, () => {
    g.m(o.mat || 'rubble'); g.c(o.tint ?? 0.95); g.shift();
    if (g.lo) { g.bc(x, y0, z, w, y1 - y0 + 0.4, d, 'y'); return; }
    g.b(x - w / 2, y0, z - d / 2, x + w / 2, y1 - 0.3, z + d / 2, { ch: 0.03, skip: 'yY' });
    g.m(o.cap || 'trim'); g.c(0.7);
    g.b(x - w / 2 - 0.08, y1 - 0.32, z - d / 2 - 0.08, x + w / 2 + 0.08, y1 - 0.14, z + d / 2 + 0.08, 0.03);
    g.b(x - w / 2 + 0.02, y1 - 0.14, z - d / 2 + 0.02, x + w / 2 - 0.02, y1, z + d / 2 - 0.02, { ch: 0.03, skip: 'y' });
    if (g.hi) { g.m(o.mat || 'rubble'); g.c(0.8); g.b(x - w / 2 - 0.04, y1 - 0.75, z - d / 2 - 0.04, x + w / 2 + 0.04, y1 - 0.62, z + d / 2 + 0.04, 0.02); }
    for (let i = 0; i < pots; i++) {
      const px = x + (i - (pots - 1) / 2) * (w / pots) * 0.95, ph = (o.potH ?? 0.55) * (0.8 + 0.4 * (((i * 7 + Math.floor(x * 3)) % 3) / 2));
      g.m(o.potMat || 'terracotta'); g.c(0.75 + 0.2 * (i % 2));
      if (g.hi) g.rev([[0.17, 0], [0.13, ph * 0.7], [0.16, ph * 0.85], [0.15, ph], [0.1, ph], [0.1, ph - 0.2]], 8, { x: px, y: y1, z, ring: (k) => g.c(k > 2 ? 0.45 : 0.85) });
      else g.rev([[0.16, 0], [0.13, ph]], 5, { x: px, y: y1, z });
    }
  });
  return [x, y1 + 0.5, z];
}

/** Straight flight of steps descending from (0,0,0) toward +z. */
export function steps(g, w, rise, n, run = 0.3, o = {}) {
  const r = rise / n;
  for (let i = 0; i < n; i++) g.b(-w / 2, -rise - (o.foot ?? 0.5), i * run - (i ? 0.02 : 0.3), w / 2, -i * r, (i + 1) * run, { ch: 0.025, skip: 'yz' });
}

/** Quoins on a vertical corner at (x,z); sx,sz = outward signs. */
export function quoins(g, x, z, y0, y1, sx, sz, mat = 'trim') {
  if (!g.hi) return;
  keep(g, () => {
    g.m(mat); let i = 0;
    for (let y = y0; y < y1 - 0.2; y += 0.36, i++) {
      const a = i % 2 ? 0.55 : 0.32, b = i % 2 ? 0.32 : 0.55; g.jit(0.1, 0.9);
      g.b(x - sx * a, y, z - sz * b, x + sx * 0.03, y + 0.33, z + sz * 0.03, { ch: 0.02 });
    }
  });
}

/** Lean-to / crooked warp for a building built around the origin. */
export function crook(g, { leanX = 0, leanZ = 0, twist = 0, h = 8, bulge = 0, from = 0 }) {
  g.warp((p) => {
    const t = Math.max(0, p[1]) / h, k = t * t * 0.6 + t * 0.4;
    const a = twist * t, c = Math.cos(a), s = Math.sin(a), x = p[0] * c - p[2] * s, z = p[0] * s + p[2] * c;
    const b = 1 + bulge * Math.sin(Math.min(1, t) * Math.PI);
    p[0] = x * b + leanX * k; p[2] = z * b + leanZ * k;
  }, from);
}
export function crookPt(p, { leanX = 0, leanZ = 0, twist = 0, h = 8, bulge = 0 }) {
  const t = Math.max(0, p[1]) / h, k = t * t * 0.6 + t * 0.4, a = twist * t, c = Math.cos(a), s = Math.sin(a), b = 1 + bulge * Math.sin(Math.min(1, t) * Math.PI);
  return [(p[0] * c - p[2] * s) * b + leanX * k, p[1], (p[0] * s + p[2] * c) * b + leanZ * k];
}

/** Hanging cloth banner in local XY, top edge at y1, facing +Z. */
export function banner(g, mat, cx, ytop, w, h, z = 0, o = {}) {
  keep(g, () => {
    g.m(mat); g.c(1); g.ao(1);
    const nu = g.lo ? 1 : g.hi ? 4 : 2, nv = g.lo ? 2 : g.hi ? 10 : 4, ph = (o.phase ?? g.R()) * 100;
    const A = o.cell;
    g.surf(nu, nv, (u, v) => [cx + (u - 0.5) * w, ytop - (1 - v) * h, z + (o.fold ?? 0.04) * Math.sin(u * 9 + ph)], {
      uv: (u, v) => (A ? [lerp(A.u0, A.u1, u), lerp(A.v0, A.v1, v)] : [u * w, v * h]),
      pv: (u, v) => g.anim(AN.BANNER, ph, u * w, (1 - v) * (o.amp ?? 1)), nfn: () => [0, 0, 1],
    });
    g.still();
  });
}
