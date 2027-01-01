// Geometry helpers specific to the well: lofts along paths, cheap gothic balustrades, piers, lanterns.
import { Geo, v3, m4, clamp, lerp, TAU, archHalf, archPts, curve } from '../../core/geo.js';

export const MAT = { wall: 'well_wall', wall2: 'well_wall2', trim: 'well_trim', trim2: 'well_trim2', tread: 'well_tread', floor: 'well_floor', soffit: 'well_soffit', dark: 'trim_dark' };

/**
 * Loft a cross-section along stations. st: [{x,y,z,rx,rz,s}] (r = unit right vector).
 * prof: [[o, dy], ...] offset along r and vertical offset. Faces point away from `ctr` (in profile space).
 * o.dy(i, j) optional per-vertex extra; o.skip.
 */
export function loft(g, st, prof, o = {}) {
  const n = st.length, m = prof.length; if (n < 2) return;
  let cx = 0, cy = 0; for (const p of prof) { cx += p[0]; cy += p[1]; } cx /= m; cy /= m;
  if (o.ctr) [cx, cy] = o.ctr;
  let acc = 0;
  const P = (i, j) => { const s = st[i], q = prof[j]; const dy = o.fy ? o.fy(q[1], s, i, j) : q[1]; return [s.x + s.rx * q[0], s.y + dy, s.z + s.rz * q[0]]; };
  const segs = o.closed ? m : m - 1;
  for (let j = 0; j < segs; j++) {
    const j1 = (j + 1) % m, a = prof[j], b = prof[j1];
    const ex = b[0] - a[0], ey = b[1] - a[1], l = Math.hypot(ex, ey); if (l < 1e-6) continue;
    let nx = ey / l, ny = -ex / l;
    if (nx * ((a[0] + b[0]) / 2 - cx) + ny * ((a[1] + b[1]) / 2 - cy) < 0) { nx = -nx; ny = -ny; }
    const base = g.vcount;
    if (o.ao) g.ao(o.ao[j] ?? 1);
    for (let i = 0; i < n; i++) {
      const s = st[i], p = P(i, j), q = P(i, j1);
      // tilt normal with slope
      const sl = s.slope || 0, fx = -s.rz, fz = s.rx; // forward = (-rz, rx)
      let NX = s.rx * nx - fx * ny * sl, NY = ny, NZ = s.rz * nx - fz * ny * sl; const k = 1 / Math.hypot(NX, NY, NZ);
      NX *= k; NY *= k; NZ *= k;
      g.vertex(p[0], p[1], p[2], NX, NY, NZ, s.s, acc + (o.vAbs ? p[1] : 0));
      g.vertex(q[0], q[1], q[2], NX, NY, NZ, s.s, acc + l + (o.vAbs ? p[1] : 0));
    }
    // winding
    const p0 = P(0, j), p1 = P(1, j), p2 = P(0, j1), s0 = st[0];
    const c = v3.cross(v3.sub(p1, p0), v3.sub(p2, p0)), want = [s0.rx * nx, ny, s0.rz * nx];
    const flip = v3.dot(c, want) < 0;
    for (let i = 0; i < n - 1; i++) { const A = base + i * 2, B = A + 2; if (flip) g.quadIdx(A, A + 1, B + 1, B); else g.quadIdx(A, B, B + 1, A + 1); }
    acc += l;
  }
  if (o.ao) g.ao(1);
  if (o.caps) for (const [i, d] of [[0, -1], [n - 1, 1]]) {
    const s = st[i], nn = [-s.rz * d, 0, s.rx * d];
    for (let j = 1; j < m - 1; j++) g.face(P(i, 0), P(i, j), P(i, j + 1), null, nn);
  }
}

/** Stations along a flight shape. */
export function stationsOf(sh, s0 = 0, s1 = sh.len, step = 1, off = 0) {
  const S = [s0];
  for (const p of sh.parts) {
    const a = Math.max(s0, p.s0), b = Math.min(s1, p.s0 + p.len); if (b - a < 1e-4) continue;
    const n = Math.max(1, Math.ceil((b - a) / (p.k === 'a' ? step : Math.max(step, 3)) - 1e-6));
    for (let i = 1; i <= n; i++) S.push(a + ((b - a) * i) / n);
  }
  return S.map((s) => stAt(sh, s, off));
}
export function stAt(sh, s, off = 0) {
  const q = sh.at(clamp(s, 0, sh.len)), rx = q[4], rz = -q[3];
  let p = sh.parts[sh.parts.length - 1]; for (const k of sh.parts) if (s <= k.s0 + k.len) { p = k; break; }
  return { x: q[0] + rx * off, y: q[1], z: q[2] + rz * off, rx, rz, s, slope: p.dy / p.len, dx: q[3], dz: q[4] };
}
/** Stations along a straight 3D segment. */
export function segSt(a, b, n = 1, s0 = 0) {
  const dx = b[0] - a[0], dz = b[2] - a[2], L = Math.hypot(dx, dz) || 1e-6, out = [];
  for (let i = 0; i <= n; i++) { const t = i / n; out.push({ x: a[0] + dx * t, y: lerp(a[1], b[1], t), z: a[2] + dz * t, rx: dz / L, rz: -dx / L, s: s0 + L * t, slope: (b[1] - a[1]) / L, dx: dx / L, dz: dz / L }); }
  return out;
}

/** Oriented vertical prism (4 sides + optional top) at station, half sizes along (hl) and across (hw). */
export function post(g, s, y0, y1, hl, hw, top = false, o = 0) {
  const cx = s.x + s.rx * o, cz = s.z + s.rz * o, fx = -s.rz, fz = s.rx;
  const C = (a, b, y) => [cx + fx * a * hl + s.rx * b * hw, y, cz + fz * a * hl + s.rz * b * hw];
  const q = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  for (let i = 0; i < 4; i++) {
    const A = q[i], B = q[(i + 1) % 4], ma = (A[0] + B[0]) / 2, mb = (A[1] + B[1]) / 2;
    g.face(C(A[0], A[1], y0), C(B[0], B[1], y0), C(B[0], B[1], y1), C(A[0], A[1], y1), [fx * ma + s.rx * mb, 0, fz * ma + s.rz * mb]);
  }
  if (top) g.face(C(-1, -1, y1), C(1, -1, y1), C(1, 1, y1), C(-1, 1, y1), [0, 1, 0]);
}

const RAILP = [[-0.09, 0], [0.09, 0], [0.13, 0.05], [0.13, 0.11], [0.08, 0.15], [-0.08, 0.15], [-0.13, 0.11], [-0.13, 0.05]];
const RAILP_LO = [[-0.12, 0], [0.12, 0], [0.12, 0.14], [-0.12, 0.14]];

/**
 * Gothic balustrade following stations. at(s) -> station; len total; st coarse stations for the rails.
 * style 0: pierced lancets, 1: turned balusters (cheap), 2: solid panelled parapet.
 */
export function balustrade(g, st, at, len, o = {}) {
  const h = o.h || 1.05, lod = g.lod, style = o.style || 0, base = o.base ?? 0.16;
  g.m(o.mat || MAT.trim);
  const up = (P, dy) => P.map(([a, b]) => [a, b + dy]);
  const rh = h - 0.15;
  loft(g, st, up(lod ? RAILP_LO : RAILP, rh), { closed: true, caps: o.caps !== false });
  if (base > 0) loft(g, st, [[-0.12, -0.02], [-0.12, base - 0.04], [-0.08, base], [0.08, base], [0.12, base - 0.04], [0.12, -0.02]], { ctr: [0, 0.05], caps: false });
  const inner = rh - base;
  if (style === 2) {
    loft(g, st, [[-0.07, base], [-0.07, rh], [0.07, rh], [0.07, base]], { ctr: [0, base + inner / 2], ao: [0.85, 1, 0.85] });
    if (!lod) { const n = Math.max(1, Math.round(len / 1.2)); for (let i = 0; i <= n; i++) { const s = at((len * i) / n); post(g, s, s.y + base, s.y + rh, 0.07, 0.1); } }
    return;
  }
  const pitch = (style === 1 ? 0.36 : 0.62) * (lod ? 1.8 : 1);
  const n = Math.max(1, Math.round(len / pitch)), w = len / n;
  for (let i = 0; i < n; i++) {
    const s = at((i + (style === 1 ? 0.5 : 0)) * w);
    if (style === 1) {
      if (lod) post(g, s, s.y + base - 0.05, s.y + rh + 0.05, 0.05, 0.05);
      else {
        const y = s.y + base - 0.03, H = inner + 0.06;
        g.lathe([[0.07, 0], [0.075, H * 0.3], [0.035, H * 0.75], [0.06, H]], { x: s.x, y, z: s.z, seg: 5, minSeg: 5, phase: Math.atan2(-s.rz, s.rx) });
      }
      continue;
    }
    if (i > 0 || o.endPosts) post(g, s, s.y + base - 0.08, s.y + rh + 0.08, 0.045, 0.06);
    if (lod) continue;
    // lancet head between posts: spandrel panel following the slope
    const a = at(i * w), b = at((i + 1) * w);
    lancet(g, a, b, rh, 0.05, Math.min(0.34, inner * 0.45));
  }
}
/** Spandrel of a small pointed arch between stations a and b under height rh. */
function lancet(g, a, b, rh, th, drop) {
  const N = 3, pts = [];
  for (let i = 0; i <= N * 2; i++) {
    const t = i / (N * 2), u = Math.abs(t * 2 - 1);
    const k = 1 - Math.sqrt(Math.max(0, 1 - ((u + 0.6) / 1.6) ** 2)) / Math.sqrt(1 - (0.6 / 1.6) ** 2);
    pts.push([lerp(a.x, b.x, t), lerp(a.y, b.y, t) + rh, lerp(a.z, b.z, t), 0.03 + drop * k]);
  }
  for (const sg of [-1, 1]) {
    const ox = a.rx * th * sg, oz = a.rz * th * sg, nn = [a.rx * sg, 0, a.rz * sg];
    for (let i = 0; i < pts.length - 1; i++) {
      const p = pts[i], q = pts[i + 1];
      g.face([p[0] + ox, p[1] - p[3], p[2] + oz], [q[0] + ox, q[1] - q[3], q[2] + oz], [q[0] + ox, q[1] + 0.01, q[2] + oz], [p[0] + ox, p[1] + 0.01, p[2] + oz], nn);
    }
  }
  for (let i = 0; i < pts.length - 1; i++) {
    const p = pts[i], q = pts[i + 1];
    g.face([p[0] - a.rx * th, p[1] - p[3], p[2] - a.rz * th], [q[0] - a.rx * th, q[1] - q[3], q[2] - a.rz * th], [q[0] + a.rx * th, q[1] - q[3], q[2] + a.rz * th], [p[0] + a.rx * th, p[1] - p[3], p[2] + a.rz * th], [0, -1, 0]);
  }
}

/** Balustrade along a horizontal polyline [[x,z]] at y. */
export function flatRail(g, pts, y, o = {}) {
  for (let i = 0; i < pts.length - 1; i++) {
    const a = [pts[i][0], y, pts[i][1]], b = [pts[i + 1][0], y, pts[i + 1][1]], L = Math.hypot(b[0] - a[0], b[2] - a[2]);
    if (L < 0.15) continue;
    const st = segSt(a, b, 1);
    balustrade(g, st, (s) => { const t = s / L; return { ...st[0], x: lerp(a[0], b[0], t), z: lerp(a[2], b[2], t), s }; }, L, o);
  }
}

/** Square newel pier with a gothic pinnacle. */
export function newel(g, x, y, z, yaw = 0, o = {}) {
  const w = o.w || 0.36, h = o.h || 1.3, lod = g.lod;
  g.m(o.mat || MAT.trim);
  g.in(x, y, z, yaw, () => {
    const hw = w / 2;
    g.bx(-hw - 0.04, -0.3, -hw - 0.04, hw + 0.04, 0.25, hw + 0.04, 'y');
    g.bx(-hw, 0.25, -hw, hw, h, hw, 'yY');
    if (lod) g.bx(-hw - 0.05, h, -hw - 0.05, hw + 0.05, h + 0.1, hw + 0.05);
    else { g.bb(0, h + 0.05, 0, w + 0.1, 0.1, w + 0.1, 0.025); g.bx(-hw - 0.02, h - 0.12, -hw - 0.02, hw + 0.02, h - 0.06, hw + 0.02, 'yY'); }
    const t = h + 0.1;
    if (o.cap === 'none') return;
    if (o.cap === 'ball') { g.lathe([[hw * 0.6, 0], [hw * 0.4, 0.08], [hw * 0.8, 0.22], [hw * 0.7, 0.36], [0, 0.46]], { y: t, seg: 8, smooth: true }); return; }
    // pinnacle
    const ph = o.ph || 0.75;
    g.lathe([[hw * 1.05, 0], [hw * 0.8, 0.12], [hw * 0.75, ph * 0.35], [hw * 0.95, ph * 0.4], [0.02, ph]], { y: t, seg: 4, minSeg: 4, phase: Math.PI / 4, flat: true });
    if (!lod) g.lathe([[0, 0], [0.06, 0.06], [0, 0.16]], { y: t + ph - 0.06, seg: 4, minSeg: 4 });
  });
}

/** Clustered pier, cheap. */
export function pier(g, x, y, z, r, h, o = {}) {
  const lod = g.lod, seg = lod ? 6 : 10;
  g.m(o.mat || MAT.trim);
  const bh = 0.4, ch = 0.45;
  g.lathe([[r * 1.45, 0], [r * 1.45, bh * 0.5], [r * 1.2, bh * 0.7], [r * 1.25, bh * 0.85], [r, bh]], { x, y, z, seg, minSeg: 6 });
  g.lathe([[r, 0], [r * 1.15, 0.05], [r * 1.02, 0.1], [r * 1.5, ch * 0.75], [r * 1.55, ch], [0, ch]], { x, y: y + h - ch, z, seg, minSeg: 6 });
  if (lod || o.plain) { g.cyl(x, y + bh, z, r, r, h - bh - ch, seg, 0); return; }
  g.cyl(x, y + bh, z, r * 0.78, r * 0.78, h - bh - ch, 8, 0);
  for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU + (o.phase ?? Math.PI / 4); g.cyl(x + Math.cos(a) * r * 0.72, y + bh, z + Math.sin(a) * r * 0.72, r * 0.36, r * 0.36, h - bh - ch, 6, 0); }
}

/** Hanging gothic lantern; origin at its centre. Returns nothing. Size ~0.5 x 1.1 at s=1. */
export function lanternGeo(g, s = 1) {
  const lod = g.lod, R = 0.24 * s, H = 0.5 * s, seg = 6;
  // glazed body tapering to a glowing point below, so it reads as a light from underneath
  g.m('well_lamp').c(1, 0.55, 0.22);
  g.lathe([[0.03 * s, -H / 2 - 0.26 * s], [R * 0.78, -H / 2], [R, H / 2]], { seg, minSeg: 6, flat: true });
  g.c(1).m('iron');
  g.lathe([[0, -H / 2 - 0.46 * s], [0.035 * s, -H / 2 - 0.36 * s], [0.02 * s, -H / 2 - 0.3 * s], [0.05 * s, -H / 2 - 0.25 * s]], { seg, minSeg: 6, flat: true });
  g.lathe([[0, H / 2 - 0.02], [R * 1.18, H / 2 - 0.02], [R * 1.18, H / 2 + 0.05 * s], [R * 0.5, H / 2 + 0.25 * s], [0.04 * s, H / 2 + 0.5 * s], [0, H / 2 + 0.55 * s]], { seg, minSeg: 6, flat: true });
  g.lathe([[R * 0.8, -H / 2 - 0.025], [R * 0.86, -H / 2], [R * 0.82, -H / 2 + 0.025]], { seg, minSeg: 6 });
  if (!lod) for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU, c = Math.cos(a), z = -Math.sin(a);
    g.rod([c * R * 0.8, -H / 2, z * R * 0.8], [c * R * 1.02, H / 2, z * R * 1.02], 0.016 * s, 0.016 * s, 3, false);
    g.rod([c * R * 0.8, -H / 2, z * R * 0.8], [c * 0.04 * s, -H / 2 - 0.26 * s, z * 0.04 * s], 0.014 * s, 0.014 * s, 3, false);
  }
  if (!lod) g.lathe([[R * 0.92, -0.015], [R * 0.94, 0.015]], { seg, minSeg: 6 });
}

/** Two-faced arch spandrel wall in local XY between x0,x1 from springing, filling up to yTop. */
export function archBay(g, x0, x1, yS, rise, yTop, th, o = {}) {
  const w = x1 - x0, cx = (x0 + x1) / 2, n = o.n || (g.lod ? 4 : 7);
  const L = archHalf(o.shape ?? 1, w, rise, n);
  const pts = [...L.map((p) => [cx + p[0], yS + p[1]]), ...L.slice(0, -1).reverse().map((p) => [cx - p[0], yS + p[1]])];
  const z0 = -th / 2, z1 = th / 2;
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1];
    g.face([a[0], a[1], z1], [b[0], b[1], z1], [b[0], yTop, z1], [a[0], yTop, z1], [0, 0, 1]);
    g.face([a[0], a[1], z0], [b[0], b[1], z0], [b[0], yTop, z0], [a[0], yTop, z0], [0, 0, -1]);
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    g.face([a[0], a[1], z0], [b[0], b[1], z0], [b[0], b[1], z1], [a[0], a[1], z1], [(b[1] - a[1]) / l, -(b[0] - a[0]) / l, 0]);
  }
  return pts;
}

/** Moulded rib around an arch opening, both faces, in local XY. */
export function archRing(g, pts, th, w = 0.22, d = 0.08) {
  const prof = g.lod ? [[-th / 2 - d, 0], [-th / 2 - d, w], [th / 2 + d, w], [th / 2 + d, 0]] : [[-th / 2, w], [-th / 2 - d, w * 0.8], [-th / 2 - d, w * 0.3], [-th / 2 + 0.02, -0.04], [th / 2 - 0.02, -0.04], [th / 2 + d, w * 0.3], [th / 2 + d, w * 0.8], [th / 2, w]];
  g.sweep(pts.map((p) => [p[0], p[1], 0]), prof, { side: [0, 0, 1], center: [0, w * 1.5], crease: 50 });
}
export { Geo, m4, v3, clamp, lerp, TAU, archHalf, archPts, curve };
