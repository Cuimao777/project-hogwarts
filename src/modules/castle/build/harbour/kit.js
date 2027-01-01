// Masonry, ironwork and harbour fittings.
import { TAU, clamp, lerp, sstep, hash, M, GROUP, light, WARM, FIRE, TAG, n3, Surf } from './util.js';
import { Geo, matId } from '../../core/geo.js';

let OUT = false;
/** Switch fittings between interior and outdoor iron. */
export function outdoor(v) { OUT = !!v; }
const iron = () => (OUT ? matId('iron') : M('iron'));
const ik = (k) => (OUT ? k + '_o' : k);

// ------------------------------------------------------------------ basic solids
/** Bevelled prism from a convex 2D polygon in XY, extruded z0..z1. Cheaper than cbox. o:{back, sides, front} */
export function stone(g, pts, z0, z1, bev = 0.05, o = {}) {
  let P = pts, a = 0; const n = P.length;
  for (let i = 0; i < n; i++) { const p = P[i], q = P[(i + 1) % n]; a += p[0] * q[1] - q[0] * p[1]; }
  if (a < 0) P = P.slice().reverse();
  let cx = 0, cy = 0; for (const p of P) { cx += p[0]; cy += p[1]; } cx /= n; cy /= n;
  const w0 = g._wear, ao0 = g._ao;
  if (g.lod > 0 || bev <= 0) {
    if (o.front !== false) { const b = g.nv; for (const p of P) g.v(p[0], p[1], z1, 0, 0, 1); for (let i = 1; i < n - 1; i++) g.tri(b, b + i, b + i + 1); }
    if (o.sides !== false) for (let i = 0; i < n; i++) { const p = P[i], q = P[(i + 1) % n]; g.quad([p[0], p[1], z0], [q[0], q[1], z0], [q[0], q[1], z1], [p[0], p[1], z1]); }
    if (o.back) { const b = g.nv; for (const p of P) g.v(p[0], p[1], z0, 0, 0, -1); for (let i = 1; i < n - 1; i++) g.tri(b, b + i + 1, b + i); }
    return;
  }
  const Q = P.map((p, i) => {
    const A = P[(i + n - 1) % n], B = P[(i + 1) % n];
    let ax = p[0] - A[0], ay = p[1] - A[1], bx = B[0] - p[0], by = B[1] - p[1];
    const la = Math.hypot(ax, ay) || 1, lb = Math.hypot(bx, by) || 1; ax /= la; ay /= la; bx /= lb; by /= lb;
    let mx = -(ay + by), my = ax + bx; const l = Math.hypot(mx, my) || 1; mx /= l; my /= l;
    const k = bev / Math.max(0.5, -ay * mx + ax * my);
    return [p[0] + mx * k, p[1] + my * k];
  });
  const zb = z1 - bev, bulge = o.bulge || 0;
  const b = g.nv;
  for (const p of Q) { const dx = p[0] - cx, dy = p[1] - cy, l = Math.hypot(dx, dy) || 1, s = bulge ? 0.18 : 0; g.v(p[0], p[1], z1, (dx / l) * s, (dy / l) * s, 1); }
  if (bulge) { const c = g.v(cx, cy, z1 + bulge, 0, 0, 1); for (let i = 0; i < n; i++) g.tri(b + i, b + ((i + 1) % n), c); }
  else for (let i = 1; i < n - 1; i++) g.tri(b, b + i, b + i + 1);
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, p = P[i], q = P[j], r = Q[j], s = Q[i];
    const dx = q[0] - p[0], dy = q[1] - p[1], l = Math.hypot(dx, dy) || 1, nx = dy / l, ny = -dx / l;
    g.wear(Math.min(1, w0 + 0.5));
    let v = g.v(p[0], p[1], zb, nx * 0.7, ny * 0.7, 0.7); g.v(q[0], q[1], zb, nx * 0.7, ny * 0.7, 0.7); g.v(r[0], r[1], z1, nx * 0.7, ny * 0.7, 0.7); g.v(s[0], s[1], z1, nx * 0.7, ny * 0.7, 0.7);
    g.qi(v, v + 1, v + 2, v + 3);
    g.wear(w0);
    if (o.sides !== false) {
      g.ao(ao0 * 0.6); v = g.v(p[0], p[1], z0, nx, ny, 0); g.v(q[0], q[1], z0, nx, ny, 0);
      g.ao(ao0 * 0.95); g.v(q[0], q[1], zb, nx, ny, 0); g.v(p[0], p[1], zb, nx, ny, 0);
      g.qi(v, v + 1, v + 2, v + 3); g.ao(ao0);
    }
  }
  if (o.back) { const c = g.nv; for (const p of P) g.v(p[0], p[1], z0, 0, 0, -1); for (let i = 1; i < n - 1; i++) g.tri(c, c + i + 1, c + i); }
}
export function blockF(g, x0, y0, x1, y1, z0, z1, bev = 0.05, o) { stone(g, [[x0, y0], [x1, y0], [x1, y1], [x0, y1]], z0, z1, bev, o); }

/** Cheap chamfered box: chamfer on the four top edges and optionally vertical edges. */
export function bx(g, x0, y0, z0, x1, y1, z1, c = 0.03, skip = 'y') {
  if (x1 < x0) [x0, x1] = [x1, x0]; if (z1 < z0) [z0, z1] = [z1, z0]; if (y1 < y0) [y0, y1] = [y1, y0];
  c = Math.min(c, (x1 - x0) * 0.3, (y1 - y0) * 0.3, (z1 - z0) * 0.3);
  if (g.lod > 0 || c < 0.005) return g.box(x0, y0, z0, x1, y1, z1, skip);
  const yt = y1 - c, a = x0 + c, b = x1 - c, d = z0 + c, e = z1 - c;
  g.box(x0, y0, z0, x1, yt, z1, skip + 'Y');
  const w = g._wear; g.wear(Math.min(1, w + 0.5));
  g.quad([x0, yt, z1], [x1, yt, z1], [b, y1, e], [a, y1, e]);
  g.quad([x1, yt, z1], [x1, yt, z0], [b, y1, d], [b, y1, e]);
  g.quad([x1, yt, z0], [x0, yt, z0], [a, y1, d], [b, y1, d]);
  g.quad([x0, yt, z0], [x0, yt, z1], [a, y1, e], [a, y1, d]);
  g.wear(w);
  return g.floor(a, d, b, e, y1);
}

/** Vertical wall quad with per-height shading. rows: [[y, ao, damp, tint]] bottom->top. */
export function wallStrip(g, x0, x1, z, rows, nx = 1) {
  const t0 = g._t.slice(), ao0 = g._ao, d0 = g._damp, b = g.nv;
  for (const r of rows) {
    g.ao(ao0 * (r[1] ?? 1)).damp(Math.max(d0, r[2] ?? 0)); const k = r[3] ?? 1; g.tint(t0[0] * k, t0[1] * k, t0[2] * k);
    for (let i = 0; i <= nx; i++) g.v(lerp(x0, x1, i / nx), r[0], z + (r[4] || 0), 0, 0, 1);
  }
  for (let j = 0; j < rows.length - 1; j++) for (let i = 0; i < nx; i++) { const a = b + j * (nx + 1) + i; g.qi(a, a + 1, a + nx + 2, a + nx + 1); }
  g.tint(t0).ao(ao0).damp(d0);
}
/** Shading rows for a wall standing in water. */
export const wetRows = (y0, y1, top = 0.8) => {
  const R = [[y0, 0.5, 1, 0.6], [-0.6, 0.7, 1, 0.7], [0.25, 0.85, 1, 0.75], [1.3, 1, 0.35, 1], [y1, top, 0, 1]];
  const out = R.filter((r, i) => i === 0 || i === R.length - 1 || (r[0] > y0 + 0.1 && r[0] < y1 - 0.1));
  if (y1 < 1.4) out[out.length - 1] = [y1, top, 0.5, 0.95];
  return out;
};

// ------------------------------------------------------------------ arches
/** Arch curve. Returns fn(t 0..1 from left springer to right) -> [x,y,nx,ny] with outward normal. kind 'round' (elliptical) or 'point'. */
export function archCurve(hw, rise, spring, kind = 'round') {
  if (kind === 'point' && rise > hw * 1.02) {
    const R = (hw * hw + rise * rise) / (2 * hw), cx = R - hw, ae = Math.acos(clamp(cx / R, -1, 1));
    const f = (t) => {
      const s = t < 0.5 ? -1 : 1, u = t < 0.5 ? t * 2 : (1 - t) * 2, a = u * ae;
      const c = Math.cos(a), n = Math.sin(a);
      return [s * (R * c - cx), spring + R * n, s * c, n];
    };
    f.len = 2 * R * ae; f.top = (x) => { const q = Math.abs(x) + cx; return spring + Math.sqrt(Math.max(0, R * R - q * q)); };
    f.half = (y) => (y <= spring ? hw : Math.max(0, Math.sqrt(Math.max(0, R * R - (y - spring) ** 2)) - cx));
    return Object.assign(f, { hw, rise, spring, kind });
  }
  const f = (t) => {
    const a = Math.PI * (1 - t), c = Math.cos(a), s = Math.sin(a);
    let nx = c / hw, ny = s / rise; const l = Math.hypot(nx, ny); return [c * hw, spring + s * rise, nx / l, ny / l];
  };
  f.len = (Math.PI * (3 * (hw + rise) - Math.sqrt((3 * hw + rise) * (hw + 3 * rise)))) / 2;
  f.top = (x) => spring + rise * Math.sqrt(Math.max(0, 1 - (x / hw) ** 2));
  f.half = (y) => (y <= spring ? hw : hw * Math.sqrt(Math.max(0, 1 - ((y - spring) / rise) ** 2)));
  return Object.assign(f, { hw, rise, spring, kind: 'round' });
}
/** Clockwise path for g.sweep. */
export function archPath(f, n = 16, y0 = null, off = 0) {
  const P = [];
  if (y0 !== null && y0 < f.spring) P.push([-f.hw - off, y0]);
  for (let i = 0; i <= n; i++) { const p = f(i / n); P.push(f.kind === 'point' && i === n / 2 ? [0, p[1] + off / Math.max(0.5, p[3])] : [p[0] + p[2] * off, p[1] + p[3] * off]); }
  if (y0 !== null && y0 < f.spring) P.push([f.hw + off, y0]);
  return P;
}

/** Ring of individual voussoirs around an arch curve. o:{n, bev, vary, key, seed, back, rough, bulge} */
export function ring(g, f, thick, z0, z1, o = {}) {
  const n = (o.n || Math.max(7, Math.round(f.len / (o.size || 0.6)))) | 1, seed = o.seed || 1, vary = o.vary ?? 0.12;
  if (g.lod >= 2 || (g.lod === 1 && o.cheap)) {
    const m = g.lod >= 2 ? 8 : 12;
    g.sweep(archPath(f, m), o.back ? [[thick, z0], [0, z0], [0, z1], [thick, z1], [thick, z0]] : [[0, z0, 0.7], [0, z1], [thick, z1], [thick, z0]]);
    return;
  }
  const t0 = g._t.slice(), gap = (o.gap ?? 0.012) / f.len, rough = o.rough ?? 0.03;
  // irregular widths
  const cuts = [0]; let acc = 0; const ws = [];
  for (let i = 0; i < n; i++) { const w = i === n >> 1 && o.key ? 1.25 : 0.85 + hash(i, seed, 3) * 0.3; ws.push(w); acc += w; }
  let s = 0; for (let i = 0; i < n; i++) { s += ws[i] / acc; cuts.push(s); } cuts[n] = 1;
  for (let i = 0; i < n; i++) {
    const key = o.key && i === n >> 1, r = hash(i, seed, 7), r2 = hash(i, seed, 11);
    const A = f(cuts[i] + gap), B = f(cuts[i + 1] - gap);
    const th = key ? thick * (o.keyK || 1.25) : thick * (o.alt ? (i % 2 ? 1 : o.alt) : 1) * (1 + (r2 - 0.5) * (o.jag || 0));
    const zz = z1 + (key ? (o.keyOut ?? 0.08) : (r - 0.5) * rough * 2);
    const k = 1 + (hash(i, seed, 5) - 0.5) * 2 * vary;
    g.tint(t0[0] * k, t0[1] * k, t0[2] * k);
    if (o.grime) g.grime(o.grime * hash(i, seed, 13)).damp(o.grime * 0.4 * Math.max(0, hash(i, seed, 17) - 0.5));
    const inn = key ? -0.04 * thick : 0;
    const pts = [[A[0] + A[2] * inn, A[1] + A[3] * inn], [B[0] + B[2] * inn, B[1] + B[3] * inn], [B[0] + B[2] * th, B[1] + B[3] * th], [A[0] + A[2] * th, A[1] + A[3] * th]];
    if (o.mid && g.lod === 0) { const C = f((cuts[i] + cuts[i + 1]) / 2); pts.splice(1, 0, [C[0] + C[2] * inn, C[1] + C[3] * inn]); pts.splice(4, 0, [C[0] + C[2] * th, C[1] + C[3] * th]); }
    stone(g, pts, z0, zz, o.bev ?? Math.min(0.08, thick * 0.1), { back: o.back, bulge: o.bulge });
  }
  if (o.grime) g.grime(0).damp(0);
  g.tint(t0);
}
/** Stack of jamb stones on side s (-1 left, +1 right) of an opening of half width hw. */
export function jamb(g, s, hw, w, y0, y1, z0, z1, o = {}) {
  const h = o.course || 0.6, n = Math.max(1, Math.round((y1 - y0) / h)), ch = (y1 - y0) / n, seed = (o.seed || 1) + s * 3;
  if (g.lod >= 1 && !o.keep || g.lod >= 2) { g.box(s * hw, y0, z0, s * (hw + w), y1, z1, o.back ? 'yY' : 'yYz'); return; }
  const t0 = g._t.slice();
  for (let i = 0; i < n; i++) {
    const r = hash(i, seed, 1), ww = w * (o.alt ? (i % 2 ? 1 : o.alt) : 1) * (1 + (hash(i, seed, 2) - 0.5) * (o.jag || 0)), k = 1 + (hash(i, seed, 4) - 0.5) * 0.24;
    g.tint(t0[0] * k, t0[1] * k, t0[2] * k);
    const a = s * hw, b = s * (hw + ww), ya = y0 + i * ch + 0.006, yb = ya + ch - 0.012;
    if (o.wet) g.damp(sstep(1.6, 0, ya) * (OUT ? 1 : 0.4));
    blockF(g, Math.min(a, b), ya, Math.max(a, b), yb, z0, z1 + (r - 0.5) * (o.rough ?? 0.03) * 2, o.bev ?? 0.05, { back: o.back, bulge: o.bulge });
  }
  if (o.wet) g.damp(0);
  g.tint(t0);
}
/** Fill wall above an arch curve up to yTop (or fn(x)), between -hw..hw (or x0..x1 outside handled by caller). */
export function spandrel(g, f, yTop, z = 0, n = 16, off = 0, back = false) {
  const T = typeof yTop === 'function' ? yTop : () => yTop;
  const P = archPath(f, n, null, off);
  for (let i = 0; i < P.length - 1; i++) {
    const a = P[i], b = P[i + 1], ta = Math.max(T(a[0]), a[1]), tb = Math.max(T(b[0]), b[1]);
    if (ta - a[1] < 1e-3 && tb - b[1] < 1e-3) continue;
    if (back) g.quad([b[0], b[1], z], [a[0], a[1], z], [a[0], ta, z], [b[0], tb, z]);
    else g.quad([a[0], a[1], z], [b[0], b[1], z], [b[0], tb, z], [a[0], ta, z]);
  }
}
/** Wall in XY from x0..x1, y0..y1 with arched holes [{x, y0, f}] (holes reach down to y0). */
export function archWall(g, x0, x1, y0, y1, holes, z = 0, n = 12) {
  let x = x0;
  for (const h of holes.slice().sort((a, b) => a.x - b.x)) {
    const l = h.x - h.f.hw, r = h.x + h.f.hw;
    g.rect(x, y0, l, y1, z);
    if (h.y0 > y0) g.rect(l, y0, r, h.y0, z);
    g.push().move(h.x, h.dy || 0, 0); spandrel(g, h.f, y1 - (h.dy || 0), z, n); g.pop();
    x = r;
  }
  g.rect(x, y0, x1, y1, z);
}
/** Intrados (soffit) of an arch between z0 and z1. */
export function soffit(g, f, z0, z1, n = 16, y0 = null, ao = 0.8) {
  const v0 = g.nv;
  g.sweep(archPath(f, n, y0), [[0, Math.min(z0, z1), ao], [0, Math.max(z0, z1), ao]], { crease: 60 });
  // courses run along the barrel
  const F = g.F, off = g.M[10];
  for (let i = v0; i < g.nv; i++) { const o = i * 16 + 8, u = F[o]; F[o] = F[o + 1]; F[o + 1] = u + off; }
}
/** Transverse rib: chamfered band hanging inside curve f, centred at z=0. */
export function rib(g, f, w, d, n = 14, y0 = null, out = 0.4) {
  const h = w / 2, c = Math.min(0.08, d * 0.4);
  const prof = g.lod ? [[out, -h, 0.7], [-d, -h, 0.9], [-d, h, 0.9], [out, h, 0.7]] : [[out, -h, 0.6], [-d + c, -h, 0.9], [-d, -h + c], [-d, h - c], [-d + c, h, 0.9], [out, h, 0.6]];
  g.sweep(archPath(f, n, y0), prof, { crease: 40 });
}
/** Rib of separate voussoirs and jamb stones, projecting d inside curve f. */
export function stoneRib(g, f, w, d, o = {}) {
  const h = w / 2, out = o.out ?? 0.4, y0 = o.y0 ?? -1;
  if (g.lod > 0) { rib(g, f, w, d, g.L(12, 8, 6), y0, out); return; }
  const inner = archCurve(f.hw - d, f.rise - d, f.spring, f.kind);
  ring(g, inner, d + out, -h, h, { n: o.n || 13, bev: 0.04, seed: o.seed || 1, key: true, keyK: 1, keyOut: 0.03, back: true, rough: 0.012, vary: 0.1, gap: 0.008 });
  for (const s of [-1, 1]) jamb(g, s, f.hw - d, d + out, y0, f.spring, -h, h, { course: 0.75, seed: (o.seed || 1) + 3, back: true, bev: 0.04, rough: 0.01 });
  // dark core so joints never show daylight
  g.ao(0.5); g.sweep(archPath(f, 10, y0), [[-d + 0.03, -h + 0.03], [-d + 0.03, h - 0.03]]); g.ao(1);
}

// ------------------------------------------------------------------ steps
/** Flight rising toward -Z from z=0,y=0. Centred on x=0. */
export function flight(g, w, rise, run, o = {}) {
  const n = Math.max(1, Math.round(rise / (o.riser || 0.18))), r = rise / n, t = run / n, hw = w / 2, seed = o.seed || 0;
  const t0 = g._t.slice(), ao0 = g._ao;
  if (g.lod >= 2) {
    g.quad([-hw, r * 0.5, 0], [hw, r * 0.5, 0], [hw, rise, -run], [-hw, rise, -run]);
    if (o.sides) for (const s of [-1, 1]) { const yb = o.base ?? -0.5; g.poly(s > 0 ? [[hw, yb, 0], [hw, yb, -run], [hw, rise, -run], [hw, r, 0]] : [[-hw, r, 0], [-hw, rise, -run], [-hw, yb, -run], [-hw, yb, 0]]); }
    return n;
  }
  const K = g.lod ? 1 : (o.k || 4), c = 0.025;
  for (let i = 0; i < n; i++) {
    const y = (i + 1) * r, z = -i * t, yb = i ? y - r - 0.08 : (o.base ?? y - r - 0.3);
    const k = 0.9 + hash(i, seed, 1) * 0.18; g.tint(t0[0] * k, t0[1] * k, t0[2] * k);
    if (o.damp) g.damp(o.damp(y));
    g.uvOff(hash(i, seed, 2) * 7, 0);
    if (g.lod) { g.ao(ao0 * 0.8).rect(-hw, yb, hw, y, z); g.ao(ao0).floor(-hw, z - t, hw, z, y); }
    else {
      const wear = (o.wear ?? 0.03) * (0.6 + hash(i, seed, 3) * 0.8), wc = (hash(i, seed, 4) - 0.5) * 0.5;
      const D = (x) => wear * Math.exp(-(((x - wc) / (w * 0.28)) ** 2));
      let prev = null;
      for (let j = 0; j <= K; j++) {
        const x = -hw + (w * j) / K, d = D(x), e = Math.abs(x) / hw, edge = o.sides ? 1 : lerp(1, 0.65, sstep(0.6, 1, e));
        g.ao(ao0 * 0.55 * edge); const v = g.v(x, yb, z, 0, 0, 1);
        g.ao(ao0 * 0.9 * edge); g.v(x, y - c - d, z, 0, 0, 1);
        g.wear(0.7); g.v(x, y - c - d, z, 0, 0.7, 0.7); g.v(x, y - d, z - c, 0, 0.7, 0.7); g.wear(0);
        g.ao(ao0 * edge); g.v(x, y - d, z - c, 0, 1, 0);
        // the last tread meets the landing flush
        if (i === n - 1) { g.ao(ao0 * edge); g.v(x, y, z - t - 0.02, 0, 1, 0); } else { g.ao(ao0 * 0.7 * edge); g.v(x, y - d * 0.6, z - t, 0, 1, 0); }
        if (prev !== null) for (const q of [0, 2, 4]) g.qi(prev + q, v + q, v + q + 1, prev + q + 1);
        prev = v;
      }
      g.ao(ao0);
    }
    if (i === n - 1) { g.ao(ao0 * 0.6); g.rect(-hw, y - 0.5, hw, y - 0.004, z - t - 0.03); g.floor(-hw, z - t - 0.4, hw, z - t + 0.1, y - 0.012); g.ao(ao0); }
    if (o.sides) { const b = o.base ?? -0.5; g.quad([hw, b, z], [hw, b, z - t], [hw, y, z - t], [hw, y, z]); g.quad([-hw, b, z - t], [-hw, b, z], [-hw, y, z], [-hw, y, z - t]); }
  }
  g.uvOff(0, 0).tint(t0); if (o.damp) g.damp(0);
  return n;
}

// ------------------------------------------------------------------ ironwork
const cache = new Map();
function cached(key, lod, fn) { const k = key + lod; let c = cache.get(k); if (!c) { c = new Geo(512, lod); fn(c); cache.set(k, c); } return c; }
export function clearCache() { cache.clear(); }
function stamp(g, c, x, y, z, yaw = 0, s = 1) { g.push().move(x, y, z); if (yaw) g.rotY(yaw); if (s !== 1) g.scale(s); g.append(c); g.pop(); }

/** Torus in local XY. */
export function torus(g, cx, cy, cz, R, r, n = 12, m = 5, sy = 1) {
  const b = g.nv;
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * TAU, ca = Math.cos(a), sa = Math.sin(a);
    for (let j = 0; j <= m; j++) { const q = (j / m) * TAU, cq = Math.cos(q), sq = Math.sin(q); g.v(cx + ca * (R + r * cq), cy + sa * (R * sy + r * cq), cz + r * sq, ca * cq, sa * cq, sq, a * R, q * r); }
  }
  for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const a = b + i * (m + 1) + j, c = a + m + 1; g.qi(a, c, c + 1, a + 1); }
}
/** Mooring ring hanging on a wall (wall at z=0). */
export function moorRing(g, x, y, z, s = 1) {
  if (g.lod >= 2) return;
  const c = cached(ik('ring'), g.lod, (q) => {
    q.mat(iron());
    q.slab([[0, 0.16], [0.13, 0], [0, -0.16], [-0.13, 0]], -0.05, 0.04);
    q.box(-0.035, -0.05, 0, 0.035, 0.05, 0.13);
    q.push().move(0, 0, 0.09).rotX(-0.25); torus(q, 0, -0.2, 0, 0.2, 0.032, q.lod ? 8 : 14, q.lod ? 3 : 5); q.pop();
  });
  stamp(g, c, x, y, z, 0, s);
}
/** Catenary chain between a and b. link ~ link length. */
export function chain(g, a, b, sag = 0.5, link = 0.16, o = {}) {
  if (g.lod >= 2) return;
  const L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  const P = (t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t) - sag * 4 * t * (1 - t), lerp(a[2], b[2], t)];
  g.mat(iron());
  if (g.lod === 1 || o.cheap) { const pts = []; for (let i = 0; i <= 8; i++) pts.push(P(i / 8)); g.tube(pts, link * 0.16, 3); return; }
  const n = Math.max(2, Math.round((L + sag * 0.8) / (link * 0.72)));
  const r = link * 0.1, hw = link * 0.24, hl = link * 0.5;
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n, p = P(t), q = P(Math.min(1, t + 0.01)), q0 = P(Math.max(0, t - 0.01));
    let T = [q[0] - q0[0], q[1] - q0[1], q[2] - q0[2]]; const l = Math.hypot(...T) || 1; T = T.map((v) => v / l);
    let S = Math.abs(T[1]) > 0.95 ? [1, 0, 0] : [-T[2], 0, T[0]]; const sl = Math.hypot(...S); S = S.map((v) => v / sl);
    let U = [T[1] * S[2] - T[2] * S[1], T[2] * S[0] - T[0] * S[2], T[0] * S[1] - T[1] * S[0]];
    if (i & 1) [S, U] = [U, S];
    // hexagonal loop, 3-sided section
    const base = g.nv, N = 6;
    for (let k = 0; k < N; k++) {
      const an = (k / N) * TAU + 0.52, ca = Math.cos(an), sa = Math.sin(an);
      const ox = ca * hl, oy = sa * hw;
      for (let m = 0; m < 3; m++) {
        const bm = (m / 3) * TAU, cb = Math.cos(bm), sb = Math.sin(bm);
        const dx = (T[0] * ca + S[0] * sa) * cb + U[0] * sb, dy = (T[1] * ca + S[1] * sa) * cb + U[1] * sb, dz = (T[2] * ca + S[2] * sa) * cb + U[2] * sb;
        g.v(p[0] + T[0] * ox + S[0] * oy + dx * r, p[1] + T[1] * ox + S[1] * oy + dy * r, p[2] + T[2] * ox + S[2] * oy + dz * r, dx, dy, dz, k * 0.05, m * 0.02);
      }
    }
    // winding: T x S = U ; loop goes T->S, section goes radial->U. cross(dLoop, dSec) should point outward
    for (let k = 0; k < N; k++) for (let m = 0; m < 3; m++) {
      const a0 = base + k * 3 + m, a1 = base + k * 3 + ((m + 1) % 3), b0 = base + ((k + 1) % N) * 3 + m, b1 = base + ((k + 1) % N) * 3 + ((m + 1) % 3);
      if (i & 1) g.qi(a0, a1, b1, b0); else g.qi(a0, b0, b1, a1);
    }
  }
}
export function rope(g, a, b, sag = 0.3, r = 0.025) {
  if (g.lod >= 2) return;
  const pts = []; for (let i = 0; i <= 8; i++) { const t = i / 8; pts.push([lerp(a[0], b[0], t), lerp(a[1], b[1], t) - sag * 4 * t * (1 - t), lerp(a[2], b[2], t)]); }
  g.mat(M('rope')).tube(pts, r, 4);
}
export function coil(g, x, y, z, s = 1) {
  if (g.lod >= 1) return;
  const c = cached('coil', 0, (q) => {
    q.mat(M('rope')); const pts = [];
    for (let i = 0; i <= 60; i++) { const t = i / 60, a = t * TAU * 5, r = 0.16 + 0.14 * ((t * 2.5) % 1) + 0.02; pts.push([Math.cos(a) * r, 0.03 + t * 0.1, Math.sin(a) * r]); }
    q.tube(pts, 0.03, 4);
  });
  stamp(g, c, x, y, z, x, s);
}

// ------------------------------------------------------------------ lights & fittings
/** Wall cresset. Origin on the wall, +Z out. */
export function torch(C, x, y, z, o = {}) {
  const g = C.g, s = o.s || 1.2;
  if (g.lod < 2) {
    const c = cached('torch', g.lod, (q) => {
      q.mat(M('iron'));
      q.box(-0.08, -0.35, -0.3, 0.08, 0.2, 0.04, 'z');
      q.beam([0, -0.25, 0], [0, 0.05, 0.42], 0.045);
      if (!q.lod) q.beam([0, 0.12, 0], [0, 0.08, 0.42], 0.03);
      q.lathe([[0.02, -0.2], [0.05, 0.0], [0.14, 0.22], [0.16, 0.36]], { z: 0.42, seg: q.lod ? 5 : 8 });
      if (!q.lod) for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; q.beam([Math.sin(a) * 0.15, 0.3, 0.42 + Math.cos(a) * 0.15], [Math.sin(a) * 0.19, 0.5, 0.42 + Math.cos(a) * 0.19], 0.025, 0.025, { skip: 'yY' }); }
      q.mat(M('coal')).group(GROUP).lathe([[0.15, 0.34], [0.08, 0.42], [0, 0.44]], { z: 0.42, seg: 6 });
    });
    stamp(g, c, x, y, z, 0, s);
  }
  C.addFire(x, y + 0.46 * s, z + 0.42 * s, o.k || 0.5);
  if (o.i !== 0) light(C, x, y + 0.8 * s, z + (o.out ?? 0.9), o.i ?? 22, o.r ?? 13, { color: o.color || FIRE, flicker: 0.12, vol: o.vol, size: o.size });
}
/** Standing iron brazier. */
export function brazier(C, x, y, z, o = {}) {
  const g = C.g, s = o.s || 1.1;
  const c = cached(ik('brazier'), g.lod, (q) => {
    const n = q.L(12, 8, 5); q.mat(iron());
    for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU + 0.5, ca = Math.sin(a), sa = Math.cos(a); q.tube([[ca * 0.5, 0, sa * 0.5], [ca * 0.36, 0.25, sa * 0.36], [ca * 0.16, 0.7, sa * 0.16], [ca * 0.3, 1.0, sa * 0.3]], 0.04, q.lod ? 3 : 5); }
    if (!q.lod) { q.push().move(0, 0.3, 0).rotX(Math.PI / 2); torus(q, 0, 0, 0, 0.33, 0.025, 12, 4); q.pop(); }
    q.lathe([[0, 0.85], [0.2, 0.88], [0.42, 1.05], [0.52, 1.28], [0.56, 1.3], [0.5, 1.3]], { seg: n });
    if (!q.lod) for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; q.tube([[Math.sin(a) * 0.5, 1.25, Math.cos(a) * 0.5], [Math.sin(a) * 0.6, 1.45, Math.cos(a) * 0.6], [Math.sin(a) * 0.56, 1.62, Math.cos(a) * 0.56]], (t) => 0.03 - t * 0.02, 3); }
    q.mat(M('coal')).group(GROUP).lathe([[0.5, 1.27], [0.3, 1.4], [0, 1.46]], { seg: n });
    if (!q.lod) { q.group(null).mat(OUT ? 'soot' : M('soot')); for (let i = 0; i < 5; i++) { const a = i * 1.3; q.beam([Math.cos(a) * 0.4, 1.33, Math.sin(a) * 0.4], [Math.cos(a + 2.6) * 0.3, 1.5, Math.sin(a + 2.6) * 0.3], 0.08); } }
  });
  stamp(g, c, x, y, z, hash(x, z) * 6, s);
  C.addFire(x, y + 1.5 * s, z, o.k || s);
  if (o.i !== 0) light(C, x + (o.dx || 0), y + (o.up ?? 2.3) * s, z + (o.dz || 0), o.i ?? 60, o.r ?? 20, { color: o.color || FIRE, flicker: 0.12, max: o.max, vol: o.vol, size: o.size });
  if (o.col !== false) C.pillar(x, y, z, 0.5 * s, 1.5 * s, TAG);
}
/** Lantern body centred at origin. */
function lanternGeo(lod) {
  return cached('lantern', lod, (q) => {
    const n = 6;
    q.mat(M('glow')).group(GROUP).lathe([[0.1, -0.2], [0.15, -0.05], [0.15, 0.16]], { seg: n, flat: true });
    q.group(null).mat(M('iron'));
    if (lod >= 2) return;
    q.lathe([[0, -0.4], [0.04, -0.3], [0.14, -0.22], [0.13, -0.18]], { seg: n, flat: true });
    q.lathe([[0.15, 0.15], [0.23, 0.17], [0.1, 0.32], [0.04, 0.36], [0.03, 0.44], [0, 0.46]], { seg: n, flat: true });
    if (!lod) { for (let i = 0; i < n; i++) { const a = (i / n) * TAU; q.beam([Math.sin(a) * 0.12, -0.2, Math.cos(a) * 0.12], [Math.sin(a) * 0.165, 0.17, Math.cos(a) * 0.165], 0.025, 0.025, { skip: 'yY' }); } torus(q, 0, 0.5, 0, 0.05, 0.012, 8, 3); }
  });
}
export function lantern(C, x, y, z, o = {}) {
  const g = C.g, s = o.s || 1.5;
  stamp(g, lanternGeo(g.lod), x, y, z, 0.3, s);
  if (o.hang) { g.mat(M('iron')); if (g.lod === 0 && o.hang < 6) chain(g, [x, y + 0.52 * s, z], [x, y + 0.52 * s + o.hang, z], 0, 0.14 * Math.max(1, s * 0.7)); else if (g.lod < 2) g.box(x - 0.02, y + 0.5 * s, z - 0.02, x + 0.02, y + 0.52 * s + o.hang, z + 0.02, 'yY'); }
  if (o.i !== 0) light(C, x + (o.dx || 0), y + (o.dy || 0), z + (o.dz || 0), o.i ?? 30, o.r ?? 15, { color: o.color || WARM, flicker: 0.06, max: o.max, vol: o.vol, size: o.size });
}
/** Lantern on a wall bracket. */
export function wallLantern(C, x, y, z, o = {}) {
  const g = C.g, s = o.s || 1.4, out = o.out || 0.8;
  if (g.lod < 2) {
    g.mat(M('iron'));
    g.box(x - 0.07, y - 0.1, z - 0.3, x + 0.07, y + 0.75 * s + 0.1, z + 0.04, 'z');
    const ty = y + 0.62 * s;
    g.box(x - 0.025, ty, z, x + 0.025, ty + 0.05, z + out + 0.08);
    g.beam([x, y, z], [x, ty, z + out * 0.7], 0.035);
    g.box(x - 0.012, y + 0.5 * s, z + out - 0.012, x + 0.012, ty, z + out + 0.012, 'yY');
  }
  lantern(C, x, y, z + out, { dz: 0.3, ...o, s });
}
/** Timber lamp post with a crook arm toward +Z. */
export function lampPost(C, x, y, z, o = {}) {
  const g = C.g, h = o.h || 3.0, yaw = o.yaw || 0;
  g.at(x, y, z, yaw);
  g.mat(M('timber')).tint(0.9);
  bx(g, -0.1, -0.2, -0.1, 0.1, h + 0.5, 0.1, 0.025);
  if (g.lod < 2) { g.box(-0.06, h + 0.25, 0, 0.06, h + 0.37, 0.85); g.beam([0, h - 0.3, 0.05], [0, h + 0.27, 0.55], 0.07); g.mat(M('iron')).tint(1).box(-0.115, h + 0.2, -0.115, 0.115, h + 0.26, 0.115, 'yY'); }
  g.tint(1);
  lantern(C, 0, h - 0.45, 0.72, { s: 1.25, hang: 0.08, ...o });
  C.pillar(0, 0, 0, 0.15, h, TAG);
  g.pop();
}
/** Great hanging corona of candles. */
export function corona(C, x, y, z, R, top, o = {}) {
  const g = C.g, n = o.n || 10;
  g.at(x, y, z);
  if (g.lod < 2) {
    g.mat(M('iron'));
    g.lathe([[R, -0.13], [R + 0.07, -0.13], [R + 0.07, 0.1], [R, 0.1], [R, -0.13]], { seg: g.L(28, 12), crease: 30 });
    g.lathe([[R * 0.55, 0.5], [R * 0.55 + 0.04, 0.5], [R * 0.55 + 0.04, 0.6], [R * 0.55, 0.6], [R * 0.55, 0.5]], { seg: g.L(16, 8), crease: 30 });
    for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU + 0.4; chain(g, [Math.sin(a) * R, 0.05, Math.cos(a) * R], [0, 2.2, 0], 0.05, 0.3); g.beam([Math.sin(a) * R, 0, Math.cos(a) * R], [Math.sin(a) * R * 0.55, 0.55, Math.cos(a) * R * 0.55], 0.04); }
    chain(g, [0, 2.2, 0], [0, Math.max(2.6, top - y), 0], 0, 0.36);
    g.lathe([[0, -0.7], [0.08, -0.4], [0.05, 0], [0.04, 2.2], [0, 2.3]], { seg: 6 });
    for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU + 0.4; g.beam([0, -0.1, 0], [Math.sin(a) * R, 0, Math.cos(a) * R], 0.04); }
  }
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU, cx = Math.sin(a) * (R + 0.03), cz = Math.cos(a) * (R + 0.03);
    const ch = 0.25 + hash(i, 3) * 0.2;
    if (g.lod < 2) { g.mat(M('iron')).cyl(cx, 0.08, cz, 0.06, 0.13, 0.06, 6); g.mat(M('wax')).cyl(cx, 0.12, cz, 0.065, 0.06, ch, 6); if (!g.lod && i % 2) { g.mat(M('iron')); g.push().move(cx, -0.12, cz).rotX(Math.PI); g.cone(0, 0, 0, 0.05, 0.35, 4); g.pop(); } }
    g.mat(M('glow')).group(GROUP).lathe([[0, 0], [0.06, 0.08], [0, 0.28]], { x: cx, y: 0.12 + ch, z: cz, seg: 5 }); g.group(null);
  }
  light(C, 0, -0.8, 0, o.i ?? 120, o.r ?? 26, { color: WARM, flicker: 0.04, size: 2.5, vol: 0.25 });
  g.pop();
}

// ------------------------------------------------------------------ harbour furniture
export function bollard(C, x, y, z, s = 1, kind = 0) {
  const g = C.g; if (g.lod >= 2) return;
  const c = cached('bollard' + kind, g.lod, (q) => {
    const n = q.lod ? 6 : 12;
    if (kind === 0) { q.mat(M('iron')).lathe([[0.24, -0.05], [0.24, 0.06], [0.16, 0.12], [0.14, 0.42], [0.2, 0.5], [0.21, 0.58], [0.14, 0.66], [0, 0.68]], { seg: n }); }
    else { q.mat(M('dressed')).lathe([[0.3, -0.05], [0.28, 0.15], [0.22, 0.25], [0.2, 0.6], [0.26, 0.68], [0.26, 0.78], [0.18, 0.9], [0, 0.95]], { seg: n }); }
  });
  stamp(g, c, x, y, z, 0, s);
  C.pillar(x, y, z, 0.22 * s, 0.7 * s, TAG);
}
/** Timber mooring pile from y0 to y1. */
export function pile(g, x, z, y0, y1, r = 0.16, seed = 0, o = {}) {
  const n = g.L(8, 6, 4), k = 0.8 + hash(seed, x, z) * 0.3;
  g.mat(M('timber')).tint(k, k * 0.97, k * 0.93);
  const lx = (hash(seed, 1, x) - 0.5) * (o.lean ?? 0.06), lz = (hash(seed, 2, z) - 0.5) * (o.lean ?? 0.06);
  g.push().move(x, 0, z).rotX(lx).rotZ(lz);
  if (g.lod === 0) g.lathe([[r * 1.1, y0], [r * 1.05, 0.3], [r, 1.0], [r * 0.95, y1 - 0.06], [r * 0.7, y1], [0, y1 + 0.02]], { seg: n, crease: 50, onRing: (q, i) => q.damp(i < 2 ? 1 : 0.2).ao(i < 1 ? 0.6 : 1) });
  else g.lathe([[r, y0], [r * 0.95, y1], [0, y1]], { seg: n });
  g.damp(0).ao(1).tint(1);
  if (o.band && g.lod === 0) g.mat(M('iron')).lathe([[r + 0.015, y1 - 0.3], [r + 0.015, y1 - 0.2]], { seg: n });
  if (o.rope && g.lod === 0) g.mat(M('rope')).lathe([[r, y1 - 0.62], [r + 0.04, y1 - 0.58], [r + 0.02, y1 - 0.54], [r + 0.04, y1 - 0.5], [r, y1 - 0.46]], { seg: n });
  g.pop();
}
export function barrel(C, x, y, z, s = 1, lying = false) {
  const g = C.g; if (g.lod >= 2) return;
  const c = cached('barrel', g.lod, (q) => {
    const n = q.lod ? 7 : 12;
    q.mat(M('oak')).lathe([[0, 0.02], [0.27, 0], [0.34, 0.25], [0.36, 0.48], [0.34, 0.71], [0.27, 0.96], [0.24, 0.96], [0.24, 0.92], [0, 0.92]], { seg: n, crease: 50 });
    if (!q.lod) { q.mat(M('iron')); for (const [yy, r] of [[0.1, 0.305], [0.3, 0.35], [0.62, 0.355], [0.82, 0.315]]) q.lathe([[r + 0.008, yy], [r + (yy < 0.4 ? 0.022 : -0.004), yy + 0.05]], { seg: n }); }
  });
  if (lying) { g.push().move(x, y + 0.34 * s, z).rotY(hash(x, z) * 6).rotZ(Math.PI / 2).move(0, -0.48 * s, 0).scale(s); g.append(c); g.pop(); }
  else stamp(g, c, x, y, z, hash(x, z) * 6, s);
  C.pillar(x, y, z, 0.36 * s, 0.95 * s, TAG);
}
export function crate(C, x, y, z, s = 1, yaw = 0) {
  const g = C.g; if (g.lod >= 2) return;
  const c = cached('crate', g.lod, (q) => {
    const h = 0.4;
    q.mat(M('oak')).tint(0.85).box(-h + 0.03, 0.02, -h + 0.03, h - 0.03, 2 * h - 0.03, h - 0.03, 'y');
    q.tint(1.05);
    if (q.lod) { q.box(-h, 0, -h, h, 2 * h, h, 'y'); return; }
    const e = 0.08;
    for (const a of [-1, 1]) for (const b of [-1, 1]) {
      q.box(a * h - (a > 0 ? e : 0), 0, b * h - (b > 0 ? e : 0), a * h + (a < 0 ? e : 0), 2 * h, b * h + (b < 0 ? e : 0), 'y');
      const y0 = b > 0 ? 2 * h - e : 0;
      q.box(-h, y0, a * h - (a > 0 ? e : 0), h, y0 + e, a * h + (a < 0 ? e : 0));
      q.box(a * h - (a > 0 ? e : 0), y0, -h, a * h + (a < 0 ? e : 0), y0 + e, h);
    }
    for (let i = 0; i < 4; i++) { q.at(0, 0, 0, i * Math.PI / 2); q.beam([-0.32, 0.08, h - 0.02], [0.32, 0.72, h - 0.02], 0.07, 0.03, { hint: [0, 0, 1] }); q.pop(); }
  });
  stamp(g, c, x, y, z, yaw, s);
  if (C.rec) { g.at(x, y, z, yaw); C.solid(-0.4 * s, 0, -0.4 * s, 0.4 * s, 0.8 * s, 0.4 * s, TAG); g.pop(); }
}
export function sack(g, x, y, z, s = 1) {
  if (g.lod >= 1) return;
  const c = cached('sack', 0, (q) => { q.mat(M('sack')); q.push().scale(1, 0.6, 0.7); q.lathe([[0, -0.3], [0.3, -0.28], [0.42, 0], [0.36, 0.3], [0.15, 0.45], [0.08, 0.5], [0.12, 0.6], [0, 0.62]], { seg: 8, crease: 80 }); q.pop(); });
  stamp(g, c, x, y + 0.16 * s, z, hash(x, z) * 6, s);
}
export function trunk(C, x, y, z, yaw = 0, s = 1) {
  const g = C.g; if (g.lod >= 2) return;
  g.at(x, y, z, yaw).scale(s);
  g.mat(M('oak')).tint(0.75, 0.6, 0.55); bx(g, -0.45, 0, -0.27, 0.45, 0.5, 0.27, 0.03); g.tint(1);
  if (!g.lod) { g.mat(M('brass')); for (const a of [-0.28, 0.28]) g.box(a - 0.03, 0, -0.28, a + 0.03, 0.51, 0.28, 'y'); g.box(-0.05, 0.28, 0.27, 0.05, 0.38, 0.29); }
  g.pop();
  if (C.rec) { g.at(x, y, z, yaw); C.solid(-0.45 * s, 0, -0.27 * s, 0.45 * s, 0.5 * s, 0.27 * s, TAG); g.pop(); }
}

// ------------------------------------------------------------------ speleothems
/** Stalactite hanging from (x,y,z), or stalagmite if up. Each takes one of several growth habits. */
export function drip(g, x, y, z, len, r, seed, up = false, o = {}) {
  const H = (k) => hash(seed, k, 0.37);
  // 0 carrot, 1 slender straw, 2 tiered chandelier, 3 flattened drapery, 4 stubby fused mass
  const q = H(20), form = o.form ?? (up ? (q < 0.5 ? 2 : 4) : q < 0.28 ? 0 : q < 0.52 ? 1 : q < 0.72 ? 2 : q < 0.86 ? 3 : 4);
  if (form === 1) r *= 0.5; else if (form === 4) { r *= 1.25; len *= 0.7; } else if (form === 2) r *= 1.15;
  const big = len > 2.2 || form === 4;
  const n = o.n || g.L(big ? 12 : 7, big ? 7 : 5, 4), m = o.m || g.L(big ? (form === 2 ? 14 : 10) : 6, big ? 6 : 3, 2);
  const sg = up ? 1 : -1, b = g.nv, i0 = g.ni, t0 = g._t.slice(), ao0 = g._ao;
  const bendK = form === 1 ? 0.6 : 1.4, bend = [(H(1) - 0.5) * r * bendK, (H(2) - 0.5) * r * bendK], ph = H(3) * 20;
  const pw = 0.7 + H(4) * 1.1, sq = form === 3 ? 1.9 + H(5) * 0.6 : 0.8 + H(5) * 0.45, tone = 0.72 + H(6) * 0.45;
  const hue = H(21), hr = hue < 0.3 ? 1.12 : hue > 0.75 ? 0.9 : 1, hb = hue < 0.3 ? 0.86 : hue > 0.75 ? 1.12 : 1;
  const rot = o.rot ?? H(7) * TAU, cr = Math.cos(rot), sr = Math.sin(rot), tiers = 2 + Math.floor(H(8) * 3), flutes = 4 + Math.floor(H(9) * 5);
  const kink = (H(10) - 0.5) * r * 0.8, kinkAt = 0.3 + H(11) * 0.4;
  for (let j = 0; j <= m; j++) {
    const tt = Math.pow(j / m, 1.15);
    let rr, shade = 1;
    if (up) {
      rr = r * (0.3 + 0.7 * Math.pow(1 - tt, 0.8)) * (tt > 0.85 ? Math.sqrt(Math.max(0, 1 - ((tt - 0.85) / 0.15) ** 2)) : 1) * (1 + 0.5 * Math.exp(-tt * 6));
      if (form === 2) { const f = (tt * tiers) % 1; rr *= 0.8 + 0.35 * f; shade = f < 0.2 ? 0.8 : 1; }
    } else if (form === 0) rr = r * (Math.pow(1 - tt, pw) * 0.9 + 0.1 * (1 - tt)) * (1 + 0.7 * Math.exp(-tt * 8));
    else if (form === 1) rr = r * (0.55 * (1 - tt * 0.6) * (tt > 0.8 ? (1 - tt) / 0.2 : 1) + 0.9 * Math.exp(-tt * 7));
    else if (form === 2) { const f = (tt * tiers + 0.3) % 1; rr = r * Math.pow(1 - tt, 0.9) * (0.7 + 0.55 * f * f) * (1 + 0.6 * Math.exp(-tt * 8)) + r * 0.05 * (1 - tt); shade = f < 0.25 ? 0.75 : 1.05; }
    else if (form === 3) rr = r * 0.8 * Math.pow(1 - tt, 0.6) * (1 + 0.5 * Math.exp(-tt * 6));
    else rr = r * Math.sqrt(Math.max(0, 1 - tt * tt)) * (1 + 0.4 * Math.exp(-tt * 5));
    if (!g.lod) rr *= 1 + 0.12 * n3(ph, tt * 5, 1.3);
    if (j === m) rr = 0;
    const yy = y + sg * (tt * len - (j === 0 ? Math.max(r * 1.2, 0.7) : 0));
    const k = tone * shade * lerp(0.7, 1.15, tt);
    g.tint(t0[0] * k * hr, t0[1] * k, t0[2] * k * hb).ao(ao0 * lerp(0.55, 1, sstep(0, 0.4, tt)));
    const kk = kink * sstep(kinkAt - 0.1, kinkAt + 0.1, tt);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU, ca = Math.cos(a), sa = Math.sin(a);
      const w = 1 + (form === 1 ? 0.12 : 0.35) * n3(ca * 1.3 + ph, tt * 1.5, sa * 1.3) + (big ? 0.12 * Math.sin(a * flutes + ph) : 0);
      const ox = ca * rr * w * sq, oz = (sa * rr * w) / sq + (form === 3 ? Math.sin(ca * 3 + ph) * rr * 0.5 : 0);
      g.v(x + ox * cr - oz * sr + bend[0] * tt * tt + kk, yy, z + ox * sr + oz * cr + bend[1] * tt * tt, ca, 0, sa, a * r, tt * len);
    }
  }
  for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) {
    const a = b + j * n + i, a1 = b + j * n + ((i + 1) % n), c = a + n, c1 = a1 + n;
    if (up) { g.tri(a, c, a1); if (j < m - 1) g.tri(a1, c, c1); }
    else { g.tri(a, a1, c); if (j < m - 1) g.tri(a1, c1, c); }
  }
  g.smoothNormals(b, i0);
  g.tint(t0).ao(ao0);
  // side shoots fused to the larger formations
  if (!up && !o.child && big && g.lod < 2 && (form === 4 || form === 2 || form === 0)) {
    const c = form === 4 ? 3 : 1 + Math.floor(H(30) * 2);
    for (let i = 0; i < c; i++) {
      const a = H(31 + i) * TAU, d = r * (0.55 + H(40 + i) * 0.3), at = form === 4 ? 0.45 : 0.15 + H(50 + i) * 0.2;
      drip(g, x + Math.cos(a) * d, y - len * at, z + Math.sin(a) * d, len * (0.4 + H(60 + i) * 0.5), r * (form === 4 ? 0.28 : 0.4), seed * 7 + i + 0.5, false, { child: true, form: H(70 + i) < 0.6 ? 1 : 0, n: g.L(6, 5), m: g.L(5, 3) });
    }
  }
}
/** Fluted flowstone column between y0 and y1: fused drips with hanging skirts. */
export function column(g, x, z, y0, y1, r, seed) {
  const nu = g.L(28, 14, 7), nv = g.L(30, 14, 6), S = new Surf(nu, nv, true), ph = seed * 3.7;
  const waist = 0.45 + hash(seed, 1) * 0.2;
  const lobes = []; for (let i = 0; i < 5; i++) lobes.push([hash(seed, i, 2) * TAU, 0.25 + hash(seed, i, 3) * 0.35, 0.25 + hash(seed, i, 4) * 0.3]);
  for (let j = 0; j <= nv; j++) {
    const t = j / nv, y = lerp(y0, y1, t), q = t < waist ? (waist - t) / waist : (t - waist) / (1 - waist);
    const prof = 0.62 + (t < waist ? 1.3 : 1.7) * Math.pow(q, 2.6) + 0.12 * n3(ph, t * 5, 0.5);
    // tiered skirts of flowstone
    const sk = (y / 2.3 + n3(ph, y / 5, 2) * 0.8), sf = sk - Math.floor(sk), skirt = (t > waist ? 0.16 : 0.1) * (1 - sf) * sstep(0, 0.15, sf);
    for (let i = 0; i <= nu; i++) {
      const a = ((i % nu) / nu) * TAU, ca = Math.cos(a), sa = Math.sin(a);
      let lb = 0; for (const [la, lw, lh] of lobes) { const d = Math.atan2(Math.sin(a - la), Math.cos(a - la)); lb += lh * Math.exp(-(d * d) / (lw * lw)); }
      const fl = n3(ca * 2.2 + ph, t * 1.5, sa * 2.2), fl2 = Math.sin(a * 11 + fl * 4 + ph) * 0.5 + n3(ca * 5 + ph, t * 4, sa * 5) * 0.5;
      const rr = r * (prof + skirt * (0.6 + fl)) * (1 + lb * (0.5 + q) + fl * 0.25 + fl2 * 0.07);
      const k = S.set(i, j, x + ca * rr + Math.sin(t * 3 + ph) * r * 0.3, y, z + sa * rr * 0.9 + Math.cos(t * 2.3 + ph) * r * 0.2);
      S.attr(k, clamp(0.85 + fl * 0.4 + fl2 * 0.25 - (sf < 0.15 ? 0.15 : 0), 0.5, 1) * lerp(1, 0.65, sstep(0.8, 1, t)), 0.95 + fl * 0.15 + fl2 * 0.05, y < 1.5 ? 0.3 : 0.1, 0.02);
    }
  }
  S.emit(g, { flip: true, tint: [0.8, 0.79, 0.78] });
}
