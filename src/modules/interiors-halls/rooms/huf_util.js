// Hufflepuff common room: palette, custom materials and geometry helpers.
import { Kit, PROF, v3, m4, basis, wallM, lerp, clamp, saturate, smoothstep, PI, TAU, noise2, hexLin, spline, rng } from '../kit.js';

export const D2R = PI / 180;
export const wrapA = (a) => Math.atan2(Math.sin(a), Math.cos(a));
export const pol = (a, r, y = 0) => [Math.cos(a) * r, y, Math.sin(a) * r];
export const yawIn = (a) => Math.atan2(-Math.cos(a), -Math.sin(a));
export const faceTo = (x, z, tx, tz) => Math.atan2(tx - x, tz - z);
export const T = (c, k = 1) => (typeof c === 'string' ? hexLin(c).map((v) => Math.min(1, v * 1.25 * k)) : c.map((v) => Math.min(1, v * k)));
export const mulc = (c, k) => [Math.min(1, c[0] * k), Math.min(1, c[1] * k), Math.min(1, c[2] * k)];

// earthy palette (sRGB)
export const C = {
  mustard: '#9c7a32', ochre: '#8e662e', gold: '#aa8a40', straw: '#b49c6c', cream: '#c4b89c', black: '#2c2824', charcoal: '#38332e',
  umber: '#5a4232', rust: '#84502f', olive: '#62603a', moss: '#555a3c', tan: '#92704c', brown: '#46342a',
};

const DEFS = {
  huf_wood: ['wood', 1.3, '#a87a40', '#86592c', 0.28, { mac: 0.08, wear: 0.5, bump: 0.5 }],
  huf_wood2: ['wood', 1.3, '#8e6234', '#6e4824', 0.34, { mac: 0.1, wear: 0.6, bump: 0.7 }],
  huf_pale: ['wood', 1.0, '#c49a62', '#a87a44', 0.38, { wear: 0.5, bump: 0.6 }],
  huf_face: ['wood', 0.6, '#c8b08a', '#b49a74', 0.4, { wear: 0.3, bump: 0.4 }],
  huf_beam: ['wood', 2.2, '#74523a', '#52382a', 0.5, { mac: 0.14, wear: 0.8, bump: 1.1 }],
  huf_dark: ['wood', 1.2, '#4a3220', '#33220f', 0.4, { wear: 0.6 }],
  huf_ebony: ['wood', 1.2, '#2c2520', '#1c1714', 0.38, { wear: 0.8 }],
  huf_floor: ['wood', 2.0, '#86603e', '#6a4a2e', 0.36, { mac: 0.16, wear: 0.8, rv: 1.2, bump: 0.6, val: 0.8 }],
  huf_boards: ['planks', 2.0, '#a07a50', '#80603e', 0.6, { mac: 0.14, bump: 0.7, val: 0.8 }],
  huf_ceil: ['planks', 2.8, '#8e6c4a', '#7a5c40', 0.6, { mac: 0.2, bump: 0.45, val: 0.5 }],
  huf_top: ['planks', 2.6, '#a47848', '#86603a', 0.26, { mac: 0.1, wear: 0.8, bump: 0.4, val: 0.7 }],
  huf_carved: ['carved', 0.5, '#a8743c', '#86582a', 0.4, {}],
  huf_plaster: ['plaster', 3.6, '#bcae94', '#a89880', 0.92, { mac: 0.16, bump: 1.0, val: 0.7 }],
  huf_cob: ['rock', 2.6, '#a88a62', '#8e7048', 0.95, { mac: 0.16, bump: 0.45, val: 0.6 }],
  huf_stone: ['rubble', 2.2, '#8e7c66', '#6e5e4c', 0.9, { mac: 0.2 }],
  huf_hearth: ['flag', 2.6, '#8a7a66', '#6e6050', 0.6, { mac: 0.15 }],
  huf_brick: ['brick', 1.6, '#6a4a34', '#4a3426', 0.9, { mac: 0.15 }],
  huf_tile: ['tiles', 0.9, '#4a3c2c', '#8a7040', 0.3, { mac: 0.1 }],
  huf_root: ['bark', 1.0, '#6e5844', '#54422f', 0.9, { bump: 0.6 }],
  huf_copper: ['hammered', 0.35, [0.8, 0.36, 0.18], [0.36, 0.16, 0.08], 0.3, { mode: 'metal', metal: 1, x: 0.4, bump: 0.45 }],
  huf_copper2: ['metal', 0.5, [0.82, 0.4, 0.2], [0.4, 0.19, 0.1], 0.26, { mode: 'metal', metal: 1, x: 0.35 }],
  huf_leaf: ['organic', 0.3, '#34501e', '#6e8a34', 0.48, { mode: 'leaf', trans: 0.6, ds: true, bump: 0.3 }],
  huf_ivy: ['organic', 0.3, '#22381a', '#4a6a2a', 0.4, { mode: 'leaf', trans: 0.5, ds: true, bump: 0.3 }],
  huf_petal: ['organic', 0.2, [0.85, 0.85, 0.85], [0.75, 0.75, 0.75], 0.6, { mode: 'leaf', trans: 0.6, ds: true, bump: 0.2 }],
  huf_cactus: ['organic', 0.25, '#4a6a3a', '#6a8450', 0.55, { bump: 0.4, val: 0.6 }],
  huf_succ: ['organic', 0.25, [0.8, 0.8, 0.8], [0.66, 0.66, 0.66], 0.5, { bump: 0.3, val: 0.5 }],
  huf_velvet: ['velvet', 0.9, [0.8, 0.8, 0.8], [0.62, 0.62, 0.62], 0.85, { mode: 'cloth', sheen: 0.8, spec: 0.2, bump: 0.5 }],
  huf_weave: ['cloth', 0.5, [0.8, 0.8, 0.8], [0.68, 0.68, 0.68], 0.92, { mode: 'cloth', sheen: 0.4, spec: 0.25 }],
  huf_damask: ['damask', 0.6, '#8e6e30', '#a08040', 0.8, { mode: 'cloth', sheen: 0.6, spec: 0.3 }],
  huf_damask2: ['damask', 0.45, '#2e2a26', '#5e4c2c', 0.8, { mode: 'cloth', sheen: 0.6, spec: 0.3 }],
  huf_quilt: ['quilt', 1.0, '#a88438', '#5a4634', 0.92, { mode: 'cloth', sheen: 0.3 }],
  huf_tartan: ['tartan', 0.7, '#9c7c38', '#3c342c', 0.92, { mode: 'cloth', sheen: 0.3 }],
  huf_stripe: ['stripe', 0.8, '#a88840', '#3a342e', 0.92, { mode: 'cloth', sheen: 0.3 }],
  huf_throw: ['cloth', 0.4, [0.8, 0.8, 0.8], [0.68, 0.68, 0.68], 0.92, { mode: 'cloth', sheen: 0.4, spec: 0.25, ds: true }],
  huf_knit: ['knit', 0.3, [0.8, 0.8, 0.8], [0.7, 0.7, 0.7], 0.95, { mode: 'cloth', sheen: 0.4, spec: 0.2, ds: true }],
  huf_rug: ['knit', 0.22, [0.8, 0.8, 0.8], [0.7, 0.7, 0.7], 0.95, { mode: 'cloth', sheen: 0.3, spec: 0.2, bump: 0.6 }],
  huf_glaze: ['organic', 0.4, [0.8, 0.8, 0.8], [0.66, 0.66, 0.66], 0.25, { val: 0.5, bump: 0.3, spec: 0.6 }],
  huf_lamp: ['flat', 1, [0.16, 0.1, 0.05], null, 0.3, { mode: 'glow', em: [1, 0.52, 0.2], ei: 3.2, grp: 1, fl: 0.05, rim: 0.9 }],
  huf_shade: ['flat', 1, [0.2, 0.13, 0.06], null, 0.7, { mode: 'glow', em: [1, 0.46, 0.15], ei: 0.8, grp: 1, fl: 0.02, rim: 0.8, ds: true }],
  huf_moss: ['fur', 0.5, '#4a5a24', '#34401c', 0.95, { bump: 0.8 }],
};

export function defineMats(W) {
  for (const [n, d] of Object.entries(DEFS)) if (!W.mats.ids.has(n)) W.mats.define(n, ...d);
  if (!W.mats.ids.has('huf_helga')) {
    const d = W.mats.def('art_helga');
    W.mats.variant('huf_helga', 'art_helga', { params2: [d.params2[0], d.params2[1], d.params2[2], 0.04], roughness: 0.5 });
  }
}

/** Set a fabric: spec is '#hex' (velvet) or [mat, '#hex'|null]. */
export function fab(k, spec, k2 = 1) {
  if (typeof spec === 'string' && spec[0] === '#') return k.m('huf_velvet', T(spec, k2));
  if (typeof spec === 'string') return k.m(spec, Math.min(1, k2));
  const [m, c] = spec;
  return k.m(m, c ? T(c, k2) : Math.min(1, k2));
}

// ------------------------------------------------------------------ frames
/** Local frame helper: maps prop-local coords to room coords. */
export function frame(x, z, yaw, y = 0) {
  const c = Math.cos(yaw), s = Math.sin(yaw);
  return {
    x, y, z, yaw,
    p: (lx, ly, lz) => [x + lx * c + lz * s, y + ly, z - lx * s + lz * c],
    g: (lx, lz) => [x + lx * c + lz * s, z - lx * s + lz * c],
  };
}
/** Frame on the circle at angle a, radius r, +Z toward the centre. */
export const ringFrame = (a, r, y = 0) => frame(Math.cos(a) * r, Math.sin(a) * r, yawIn(a), y);

/** Build fn into a scratch kit, warp its vertices, then append to k. */
export function warped(k, fn, warp, cap = 4096) {
  const s = new Kit(cap); s.R = k.R; s.detail = k.detail;
  fn(s);
  const f = s.f32, p = [0, 0, 0], n = [0, 0, 0];
  for (let i = 0; i < s.vcount; i++) {
    const o = i * 16; p[0] = f[o]; p[1] = f[o + 1]; p[2] = f[o + 2]; n[0] = f[o + 4]; n[1] = f[o + 5]; n[2] = f[o + 6];
    warp(p, n);
    f[o] = p[0]; f[o + 1] = p[1]; f[o + 2] = p[2]; f[o + 4] = n[0]; f[o + 5] = n[1]; f[o + 6] = n[2];
  }
  for (const a of s.anchors) { const q = [...a.p], d = [Math.sin(a.yaw), 0, Math.cos(a.yaw)]; warp(q, d); a.p = q; a.yaw = Math.atan2(d[0], d[2]); }
  k.put(s);
  return s;
}
/** Warp from a tangent frame (x along wall, z inward) onto the circle of radius R around angle a. */
export function bendWarp(a, R) {
  return (p, n) => {
    const na = a + p[0] / R, c = Math.cos(na), s = Math.sin(na), rad = R - p[2];
    p[0] = c * rad; p[2] = s * rad;
    // local +x -> (-s, c); local +z -> (-c, -s)
    const nx = -s * n[0] - c * n[2], nz = c * n[0] - s * n[2];
    n[0] = nx; n[2] = nz;
  };
}
export const bent = (k, a, R, fn) => warped(k, fn, bendWarp(a, R));

// ------------------------------------------------------------------ soft forms
const spow = (v, e) => Math.sign(v) * Math.pow(Math.abs(v), e);

/**
 * Plump superellipsoid cushion centred at origin. e1 vertical squareness, e2 plan squareness (1 round, 0.2 boxy).
 * o: { nu, nv, sag (dent on top), wrinkle, seed, taper, ao, deform(p) }
 */
export function puff(k, cx, cy, cz, sx, sy, sz, o = {}) {
  const e1 = o.e1 ?? 0.45, e2 = o.e2 ?? 0.4, nu = o.nu || 20, nv = o.nv || 10;
  const hx = sx / 2, hy = sy / 2, hz = sz / 2, seed = o.seed ?? k.R() * 50, wr = o.wrinkle ?? 0.006, sag = o.sag || 0;
  const ao0 = o.ao ?? 0.72;
  k.surf(nu, nv, (u, v) => {
    const th = u * TAU + PI / 4, ph = -PI / 2 + v * PI;
    const cp = spow(Math.cos(ph), e1), sp = spow(Math.sin(ph), e1);
    let x = hx * cp * spow(Math.cos(th), e2), y = hy * sp, z = hz * cp * spow(Math.sin(th), e2);
    if (sag && y > 0) { const q = Math.max(0, 1 - (x / hx) ** 2 - (z / hz) ** 2); y -= sag * q * (y / hy); }
    if (o.bulge) { const q = Math.max(0, (1 - (x / hx) ** 2) * (1 - (z / hz) ** 2)); y += Math.sign(y) * o.bulge * q; }
    if (o.bulgeZ) { const q = Math.max(0, (1 - (x / hx) ** 2) * (1 - (y / hy) ** 2)); z += Math.sign(z) * o.bulgeZ * q; }
    if (wr) { const n = noise2(x * 5 + seed, z * 5 + y * 4, 3) * wr; x += n * 0.5; y += n; z += n * 0.5; }
    const p = [x, y, z];
    if (o.deform) o.deform(p, hx, hy, hz);
    return [cx + p[0], cy + p[1], cz + p[2]];
  }, {
    wrap: true, face: (p) => [p[0] - cx, p[1] - cy, p[2] - cz], uv: o.uv || [(sx + sz) * 2, sy + sz],
    pen: (u, v) => k.occ(lerp(ao0, 1, smoothstep(0.1, 0.6, v))),
  });
}
/** Piping loop around a puff at relative height h (-1..1). */
export function piping(k, cx, cy, cz, sx, sz, e2 = 0.4, r = 0.008, n = 28) {
  const pts = [];
  for (let i = 0; i <= n; i++) { const th = (i / n) * TAU; pts.push([cx + (sx / 2) * spow(Math.cos(th), e2), cy, cz + (sz / 2) * spow(Math.sin(th), e2)]); }
  k.pipe(pts, r, 4, { loop: true });
}

/** Throw pillow standing in XY (thickness along Z), with optional piping. */
export function cushion(k, w, h, t, o = {}) {
  const n = o.n || 8, seed = o.seed ?? k.R() * 20, pinch = o.pinch ?? 0.1;
  const P = (a, b, s) => {
    const q = Math.pow(Math.max(0, (1 - a * a) * (1 - b * b)), 0.5);
    const wr = 1 + 0.1 * Math.sin(a * 8 + seed) * Math.sin(b * 6 + seed * 2) * (1 - q);
    const dent = o.button ? 1 - 0.45 * Math.exp(-(a * a + b * b) * 14) : 1;
    return [a * w * 0.5 * (1 - pinch * (1 - b * b)), b * h * 0.5 * (1 - pinch * (1 - a * a)), s * t * 0.5 * q * wr * dent];
  };
  for (const s of [1, -1]) k.surf(n, n, (u, v) => P(u * 2 - 1, v * 2 - 1, s), { face: [0, 0, s], uv: o.uv || [w, h], pen: (u, v) => k.occ(0.7 + 0.3 * Math.sin(u * PI) * Math.sin(v * PI)) });
  if (o.pipe) k.keep(() => {
    fab(k, o.pipe);
    const pts = [];
    for (let i = 0; i < 6; i++) pts.push(P(-1 + i / 3, -1, 0));
    for (let i = 0; i < 6; i++) pts.push(P(1, -1 + i / 3, 0));
    for (let i = 0; i < 6; i++) pts.push(P(1 - i / 3, 1, 0));
    for (let i = 0; i < 6; i++) pts.push(P(-1, 1 - i / 3, 0));
    pts.push(pts[0]);
    k.pipe(pts, 0.007, 3, { loop: true });
    if (o.tassel) for (const a of [-1, 1]) for (const b of [-1, 1]) k.along([a * w * 0.5, b * h * 0.5, 0], [a, b, 0], () => k.lathe2(0, 0, 0, [[0.008, 0], [0.014, 0.015], [0.01, 0.025], [0.02, 0.06], [0, 0.06]], { seg: 5 }));
  });
  if (o.button) k.keep(() => { if (o.pipe) fab(k, o.pipe); k.ell(0, 0, t * 0.28, 0.018, 0.018, 0.01, 6); });
}

/** Cloth sheet draped over a path in the (across) plane. path: [[s,y],...]; width along the perpendicular. */
export function drapeOver(k, path, width, o = {}) {
  const pts = spline(path, o.sub || 3), n = pts.length, nu = o.nu || 10, seed = o.seed ?? k.R() * 10, amp = o.amp ?? 0.012;
  const acc = [0]; for (let i = 1; i < n; i++) acc.push(acc[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const L = acc[n - 1];
  const at = (v) => { const f = v * (n - 1), i = Math.min(n - 2, Math.floor(f)), t = f - i; const a = pts[i], b = pts[i + 1]; const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1; return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), -dy / l, dx / l, lerp(acc[i], acc[i + 1], t)]; };
  const sg = o.flip ? -1 : 1;
  const F = (u, v) => {
    const [s, y, ns, ny, d] = at(v);
    const hang = 1 - Math.abs(ny);
    const f = (Math.sin(u * (o.folds || 4) * TAU + seed + d * 2) * 0.7 + Math.sin(u * 17 + seed) * 0.3) * amp * (0.4 + hang * 1.6);
    const w = (u - 0.5) * width * (o.taper ? o.taper(v) : 1) + (o.shift ? o.shift(v) : 0);
    const off = Math.abs(f) * 0.6 + f * 0.4;
    return [s + ns * off * sg, y + ny * off * sg, w];
  };
  const vAt = (d) => { let i = 0; while (i < n - 2 && acc[i + 1] < d) i++; return (i + saturate((d - acc[i]) / (acc[i + 1] - acc[i] || 1))) / (n - 1); };
  const nb = o.stripes ? Math.max(1, Math.round(L / (o.band || 0.1))) : 1;
  for (let b = 0; b < nb; b++) {
    if (o.stripes) k.c(o.stripes[b % o.stripes.length]);
    const d0 = (b / nb) * L, d1 = ((b + 1) / nb) * L, mid = at(vAt((d0 + d1) / 2));
    k.surf(nu, o.stripes ? 3 : n - 1, (u, v) => F(u, vAt(lerp(d0, d1, v))), { face: [mid[2] * sg, mid[3] * sg, 0], uv: (u, v) => [u * width, lerp(d0, d1, v)], pen: (u) => k.occ(0.85 + 0.15 * Math.sin(u * (o.folds || 4) * TAU + seed)) });
  }
  if (o.fringe) k.keep(() => {
    fab(k, o.fringe);
    for (const v of [0, 1]) for (let i = 0; i <= 14; i++) {
      const p = F(i / 14, v), q = F(i / 14, v ? 0.97 : 0.03), d = v3.norm(v3.sub(p, q));
      const e = v3.mad(p, v3.norm([d[0] * 0.4, d[1] - 1, 0]), 0.05);
      k.face([p[0], p[1], p[2] - 0.006], [p[0], p[1], p[2] + 0.006], [e[0], e[1], e[2] + 0.004], [e[0], e[1], e[2] - 0.004], [0, 1, 0.3]);
    }
  });
}

// ------------------------------------------------------------------ solids
/** Chamfered timber profile for sweeps: x across, y out from the surface. */
export const timber = (w, d, c = 0.03) => [[-w / 2, -0.05], [-w / 2, d - c], [-w / 2 + c, d], [w / 2 - c, d], [w / 2, d - c], [w / 2, -0.05]];
export const timberMould = (w, d) => [[-w / 2, -0.05], [-w / 2, d * 0.45], [-w * 0.4, d * 0.55], [-w * 0.4, d * 0.8], [-w * 0.3, d * 0.97], [-w * 0.15, d], [w * 0.15, d], [w * 0.3, d * 0.97], [w * 0.4, d * 0.8], [w * 0.4, d * 0.55], [w / 2, d * 0.45], [w / 2, -0.05]];

/** Annular sector slab (curved shelf / bench) in room space. */
export function arcSlab(k, a0, a1, r0, r1, y0, y1, o = {}) {
  // sweep along the arc; profile x = radial, y = up
  const n = o.n || Math.max(3, Math.ceil(((a1 - a0) * r1) / 0.3)), rm = (r0 + r1) / 2, hw = (r1 - r0) / 2, h = y1 - y0, c = Math.min(o.c ?? 0.012, h * 0.4, hw * 0.4);
  const path = []; for (let i = 0; i <= n; i++) path.push(pol(lerp(a0, a1, i / n), rm, y0));
  // T = (-sin, 0, cos), N = up => S = T x N = (-cos, 0, -sin) => +x inward
  const prof = o.prof || [[-hw, 0], [hw - c, 0], [hw, c], [hw, h - c], [hw - c, h], [-hw, h]];
  k.sweep(prof, path, { ref: [0, 1, 0], closed: true, caps: o.caps ?? true, crease: o.crease ?? 50, inside: [0, h / 2] });
}
/** Moulding on the inside of a cylinder. prof: [up, inward]. */
export function arcMould(k, a0, a1, R, y, prof, o = {}) {
  const n = o.n || Math.max(3, Math.ceil(((a1 - a0) * R) / 0.35));
  const path = []; for (let i = 0; i <= n; i++) path.push(pol(lerp(a0, a1, i / n), R, y));
  let my = 0; for (const p of prof) my = Math.max(my, p[0]);
  k.sweep(prof.map(([u, d]) => [d, u]), path, { ref: [0, 1, 0], inside: [-0.1, my / 2], caps: o.caps, crease: o.crease ?? 50 });
}
/** Cylindrical band facing inward. */
export function arcBand(k, a0, a1, R, y0, y1, o = {}) {
  const n = o.n || Math.max(2, Math.ceil(((a1 - a0) * R) / 0.4)), nv = o.nv || 1, base = k.vcount;
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= n; i++) {
    const a = lerp(a0, a1, i / n), y = lerp(y0, y1, j / nv), c = Math.cos(a), s = Math.sin(a);
    if (o.pen) o.pen(a, y, i / n, j / nv);
    const u = a * R + (o.u0 || 0), v = y + (o.v0 || 0);
    k.v(c * R, y, s * R, -c, 0, -s, o.swap ? v : u, o.swap ? u : v);
  }
  for (let j = 0; j < nv; j++) for (let i = 0; i < n; i++) { const q = base + j * (n + 1) + i; k.q(q, q + 1, q + n + 2, q + n + 1); }
}

/** Lathe facing +Z (axis along Z) at (x,y,z). */
export const latheZ = (k, x, y, z, prof, o) => k.tf(x, y, z, [PI / 2, 0, 0], () => k.lathe2(0, 0, 0, prof, o));
export const latheX = (k, x, y, z, prof, o) => k.tf(x, y, z, [0, 0, -PI / 2], () => k.lathe2(0, 0, 0, prof, o));

/** Closed clockwise circle in XY. */
export const ringCW = (cx, cy, rx, ry = rx, n = 32) => Array.from({ length: n }, (_, i) => { const a = PI / 2 - (i / n) * TAU; return [cx + Math.cos(a) * rx, cy + Math.sin(a) * ry]; });

/** Art quad / polygon mapped without distortion. */
export function artPoly(k, mat, pts, z, map) {
  k.m(mat); k.uvOff = [0, 0];
  k.poly(pts, z, 1, map);
}

/** Organic tapered tube (roots, branches). */
export function root(k, pts, r0, r1, o = {}) {
  const path = spline(pts, o.sub || 4), seed = o.seed ?? k.R() * 10;
  k.pipe(path, (t) => lerp(r0, r1, Math.pow(t, 0.8)) * (1 + 0.12 * Math.sin(t * 23 + seed) + 0.08 * Math.sin(t * 9 + seed * 2)), o.seg || 7, { caps: o.caps ?? 'end', pen: o.pen });
  return path;
}

/** Lofted organic limb through [x,y,z,r] or [x,y,z,rx,ry] control points. */
export function limb(k, ctrl, o = {}) {
  const pts = spline(ctrl.map((c) => [c[0], c[1], c[2], c[3], c[4] ?? c[3]]), o.sub || 3);
  const seg = o.seg || 8, n = pts.length, base = k.vcount;
  let ref = o.ref || [0, 0, 1];
  const frames = [];
  for (let i = 0; i < n; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)];
    const t = v3.norm([b[0] - a[0], b[1] - a[1], b[2] - a[2]]);
    let S = v3.cross(t, ref); if (v3.len(S) < 1e-4) S = v3.cross(t, [1, 0, 0]); S = v3.norm(S);
    const N = v3.cross(S, t); frames.push([S, N, t]);
  }
  for (let i = 0; i < n; i++) {
    const p = pts[i], [S, N] = frames[i], rx = Math.max(0.0005, p[3]), ry = Math.max(0.0005, p[4]);
    for (let j = 0; j <= seg; j++) {
      const a = (j / seg) * TAU, c = Math.cos(a), s = Math.sin(a);
      if (o.pen) o.pen(i / (n - 1), a, c, s);
      const nx = (S[0] * c) / rx + (N[0] * s) / ry, ny = (S[1] * c) / rx + (N[1] * s) / ry, nz = (S[2] * c) / rx + (N[2] * s) / ry, l = Math.hypot(nx, ny, nz);
      k.v(p[0] + S[0] * c * rx + N[0] * s * ry, p[1] + S[1] * c * rx + N[1] * s * ry, p[2] + S[2] * c * rx + N[2] * s * ry, nx / l, ny / l, nz / l, (j / seg) * 0.3, (i / n) * 0.5);
    }
  }
  for (let i = 0; i < n - 1; i++) for (let j = 0; j < seg; j++) { const q = base + i * (seg + 1) + j; k.q(q, q + 1, q + seg + 2, q + seg + 1); }
  for (const [i, sg] of [[0, -1], [n - 1, 1]]) {
    if (o.open && ((sg < 0 && o.open & 1) || (sg > 0 && o.open & 2))) continue;
    const p = pts[i], t = frames[i][2], e = Math.min(p[3], p[4]) * 0.5;
    if (o.pen) o.pen(i / (n - 1), 0, 1, 0);
    const c = k.v(p[0] + t[0] * e * sg, p[1] + t[1] * e * sg, p[2] + t[2] * e * sg, t[0] * sg, t[1] * sg, t[2] * sg, 0, 0);
    for (let j = 0; j < seg; j++) k.t(c, base + i * (seg + 1) + j, base + i * (seg + 1) + j + 1);
  }
}

/** Multiply AO of vertices added since `from` by height above floor (room kits). */
export function groundAO(k, from, y0, h = 0.5, lo = 0.6) {
  k.edit(from, (p, n, io) => { io.ao *= lerp(lo, 1, smoothstep(0, h, p[1] - y0)); });
}

/** Cached scratch kit for repeated pieces. */
const CACHE = new Map();
export function cached(key, fn, cap = 2048) { let k = CACHE.get(key); if (!k) { k = new Kit(cap); k.R = rng(key); fn(k); CACHE.set(key, k); } return k; }
export const clearCache = () => CACHE.clear();

export { Kit, PROF, v3, m4, basis, wallM, lerp, clamp, saturate, smoothstep, PI, TAU, noise2, spline, rng };
