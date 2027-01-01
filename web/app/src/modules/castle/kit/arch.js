// Arch curves, moulding profiles and tracery bars.
// Openings live in local XY: centred on x=0, sill at y=0, +z outward.
// Paths run clockwise: bottom-left -> up -> apex -> bottom-right, so +d in Geo.sweep points outward.
import { TAU, clamp, lerp } from '../core/geo.js';

/** Rise of a two-centred arch of span w and radius r. */
export const riseOf = (w, r) => Math.sqrt(Math.max(0, r * r - (r - w / 2) ** 2));
export const radiusFor = (w, h) => ((w / 2) ** 2 + h * h) / w;

/** Left half of an arch head, from (-w/2, 0) to (0, rise). */
function halfHead(kind, w, seg, o = {}) {
  const hw = w / 2, P = [];
  switch (kind) {
    case 'round': case 'norman': {
      for (let i = 0; i <= seg; i++) { const a = Math.PI - (i / seg) * Math.PI / 2; P.push([Math.cos(a) * hw, Math.sin(a) * hw]); }
      P[seg] = [0, hw]; return P;
    }
    case 'segmental': {
      const rise = o.rise || w * 0.22, R = ((hw * hw) + rise * rise) / (2 * rise), cy = rise - R, a0 = Math.atan2(-cy, -hw);
      for (let i = 0; i <= seg; i++) { const a = lerp(a0, Math.PI / 2, i / seg); P.push([Math.cos(a) * R, cy + Math.sin(a) * R]); }
      P[seg] = [0, rise]; return P;
    }
    case 'tudor': case 'fourcentred': {
      const rise = o.rise || w * 0.32, r1 = Math.min(w * 0.2, rise * 0.75);
      // haunch centre
      const c1x = -hw + r1;
      // choose r2 so that the large arc passes through (0,rise) and is tangent to the haunch
      // Solve: centre c2 lies on line from c1 at angle th below horizontal; |c2-apex| = r2 = r1 + |c2-c1|
      let best = null;
      for (let k = 0; k < 40; k++) {
        const th = 0.5 + k * 0.02; // angle of the join from vertical-ish
        const dx = Math.cos(th), dy = -Math.sin(th); // direction from c1 to c2
        // c2 = c1 + t*(dx,dy); dist(c2, apex) = r1 + t
        const ax = -c1x, ay = rise;
        const num = ax * ax + ay * ay - r1 * r1, den = 2 * (r1 + ax * dx + ay * dy);
        if (den <= 1e-6) continue;
        const t = num / den; if (t <= 0) continue;
        best = { th, t, dx, dy }; if (th > 0.95) break;
      }
      if (!best) return halfHead('drop', w, seg, { rise });
      const { th, t, dx, dy } = best, c2x = c1x + dx * t, c2y = dy * t, r2 = r1 + t;
      const aj = Math.PI - th, n1 = Math.max(2, Math.round(seg * 0.45)), n2 = Math.max(2, seg - n1);
      for (let i = 0; i <= n1; i++) { const a = lerp(Math.PI, aj, i / n1); P.push([c1x + Math.cos(a) * r1, Math.sin(a) * r1]); }
      const ae = Math.atan2(rise - c2y, -c2x);
      for (let i = 1; i <= n2; i++) { const a = lerp(aj, ae, i / n2); P.push([c2x + Math.cos(a) * r2, c2y + Math.sin(a) * r2]); }
      P[P.length - 1] = [0, rise]; return P;
    }
    case 'ogee': {
      const rise = o.rise || w * 0.95;
      // cubic S: convex below, concave above, meeting in a vertical point
      const p0 = [-hw, 0], p1 = [-hw, rise * 0.75], p2 = [-hw * 0.02, rise * 0.35], p3 = [0, rise];
      for (let i = 0; i <= seg; i++) P.push(bez(p0, p1, p2, p3, i / seg));
      return P;
    }
    case 'flat': case 'rect': case 'mullion': return [[-hw, 0], [0, 0]];
    case 'shouldered': { const s = w * 0.12; return [[-hw, 0], [-hw + s * 0.3, s * 0.7], [-hw + s, s], [0, s]]; }
    case 'trefoil': {
      const rise = o.rise || w * 0.7;
      const n = Math.max(3, seg >> 1);
      // lower lobe
      for (let i = 0; i <= n; i++) { const a = lerp(Math.PI, Math.PI * 0.42, i / n); P.push([-hw * 0.45 + Math.cos(a) * hw * 0.55, Math.sin(a) * rise * 0.55]); }
      const c = P[P.length - 1];
      for (let i = 1; i <= n; i++) { const t = i / n, a = lerp(Math.PI * 1.05, Math.PI / 2, t); const rx = -c[0]; P.push([Math.cos(a) * rx * (1 + 0.25 * Math.sin(t * Math.PI)), c[1] + (Math.sin(a) + 0.156) / 1.156 * (rise - c[1])]); }
      P[P.length - 1] = [0, rise]; return P;
    }
    default: { // two-centred
      const k = { lancet: 1.5, gothic: 1.0, pointed: 1.0, equilateral: 1.0, drop: 0.72, needle: 2.0 }[kind] ?? 1.0;
      let R = o.rise ? radiusFor(w, o.rise) : w * k;
      R = Math.max(R, hw);
      const cx = -hw + R, ae = Math.acos(clamp(-cx / R, -1, 1));
      for (let i = 0; i <= seg; i++) { const a = lerp(Math.PI, ae, i / seg); P.push([cx + Math.cos(a) * R, Math.sin(a) * R]); }
      P[seg] = [0, riseOf(w, R)]; return P;
    }
  }
}

export function bez(a, b, c, d, t) { const u = 1 - t, A = u * u * u, B = 3 * u * u * t, C = 3 * u * t * t, D = t * t * t; return [A * a[0] + B * b[0] + C * c[0] + D * d[0], A * a[1] + B * b[1] + C * c[1] + D * d[1]]; }
export function curve(a, b, c, d, n = 8) { const o = []; for (let i = 0; i <= n; i++) o.push(bez(a, b, c, d, i / n)); return o; }
export function arc(cx, cy, r, a0, a1, n = 8) { const o = []; for (let i = 0; i <= n; i++) { const a = lerp(a0, a1, i / n); o.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]); } return o; }
export function circle(cx, cy, r, n = 16, cw = true) { const o = []; for (let i = 0; i < n; i++) { const a = (cw ? -1 : 1) * (i / n) * TAU + Math.PI / 2; o.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]); } return o; }
export const mirror = (pts) => pts.map((p) => [-p[0], p[1]]);
export const shift = (pts, x, y) => pts.map((p) => [p[0] + x, p[1] + y]);

/** Foiled (cusped) closed loop. lobes around centre; cusp depth k. Clockwise. */
export function foil(cx, cy, r, lobes = 4, seg = 6, k = 0.62, rot = 0) {
  const o = [], step = TAU / lobes;
  const rc = r * 0.5, rl = r * 0.5;
  for (let i = 0; i < lobes; i++) {
    const a = rot - i * step + Math.PI / 2;
    const lx = cx + Math.cos(a) * rc, ly = cy + Math.sin(a) * rc;
    // cusp point between lobes
    const span = Math.PI - step / 2 + 0.0;
    const half = Math.min(Math.PI * 0.75, Math.acos(clamp(((r * k) * Math.cos(step / 2) - rc) / rl, -0.95, 0.95)) || span);
    for (let j = 0; j < seg; j++) { const b = a + half - (2 * half * j) / seg; o.push([lx + Math.cos(b) * rl, ly + Math.sin(b) * rl]); }
  }
  return o;
}

/**
 * Build an opening description.
 * kind: round|lancet|gothic|drop|needle|tudor|ogee|segmental|flat|mullion|shouldered|trefoil|circle
 * Returns {kind,w,h,spring,rise,path,head,closed,topAt(x),halfAt(y),outline()}
 */
export function opening(kind, w, h, seg = 8, o = {}) {
  if (kind === 'rose' || kind === 'oculus' || kind === 'circle') {
    const n = Math.max(12, seg * 4), r = w / 2, path = circle(0, h / 2, r, n);
    return { kind: 'circle', w, h, r, spring: h / 2, rise: r, path, head: path, closed: true, round: true,
      topAt: (x) => h / 2 + Math.sqrt(Math.max(0, r * r - x * x)), botAt: (x) => h / 2 - Math.sqrt(Math.max(0, r * r - x * x)),
      halfAt: (y) => Math.sqrt(Math.max(0, r * r - (y - h / 2) ** 2)), outline: () => path };
  }
  let L = halfHead(kind, w, seg, o);
  let rise = L[L.length - 1][1];
  const maxRise = o.maxRise ?? h * (kind === 'lancet' || kind === 'needle' ? 0.6 : 0.55);
  if (rise > maxRise && !o.rise) {
    if (['lancet', 'gothic', 'pointed', 'equilateral', 'drop', 'needle'].includes(kind) && maxRise >= w / 2) L = halfHead(kind, w, seg, { rise: maxRise });
    else if (kind === 'tudor' || kind === 'ogee' || kind === 'segmental' || kind === 'trefoil') L = halfHead(kind, w, seg, { rise: maxRise });
    else L = L.map((p) => [p[0], (p[1] * maxRise) / rise]);
    rise = L[L.length - 1][1];
  }
  const spring = Math.max(0, h - rise);
  const head = L.map((p) => [p[0], p[1] + spring]);
  for (let i = L.length - 2; i >= 0; i--) head.push([-L[i][0], L[i][1] + spring]);
  const path = spring > 1e-4 ? [[-w / 2, 0], ...head, [w / 2, 0]] : head.slice();
  const topAt = (x) => {
    const ax = -Math.abs(x);
    if (ax < -w / 2) return spring;
    if (rise < 1e-5) return h;
    let best = spring;
    for (let i = 0; i < L.length - 1; i++) { const a = L[i], b = L[i + 1]; if ((ax >= a[0] && ax <= b[0]) || (ax <= a[0] && ax >= b[0])) { const t = Math.abs(b[0] - a[0]) < 1e-9 ? 1 : (ax - a[0]) / (b[0] - a[0]); best = Math.max(best, spring + lerp(a[1], b[1], t)); } }
    return best;
  };
  const halfAt = (y) => {
    if (y <= spring) return w / 2; const yy = y - spring; if (yy >= rise) return 0;
    for (let i = 0; i < L.length - 1; i++) { const a = L[i], b = L[i + 1]; if (yy >= a[1] && yy <= b[1]) return -lerp(a[0], b[0], (yy - a[1]) / ((b[1] - a[1]) || 1)); }
    return 0;
  };
  return { kind, w, h, spring, rise, path, head, left: L, closed: false, round: false, topAt, botAt: () => 0, halfAt, outline: () => path };
}

/** Offset a clockwise path outward by d. */
export function offsetPath(path, d, closed = false) {
  const n = path.length, out = [];
  for (let i = 0; i < n; i++) {
    const a = path[i > 0 ? i - 1 : closed ? n - 1 : 0], b = path[i < n - 1 ? i + 1 : closed ? 0 : n - 1], p = path[i];
    let ax = p[0] - a[0], ay = p[1] - a[1], bx = b[0] - p[0], by = b[1] - p[1];
    let la = Math.hypot(ax, ay), lb = Math.hypot(bx, by);
    if (la < 1e-9) { ax = bx; ay = by; la = lb; } if (lb < 1e-9) { bx = ax; by = ay; lb = la; }
    ax /= la || 1; ay /= la || 1; bx /= lb || 1; by /= lb || 1;
    let tx = ax + bx, ty = ay + by; const l = Math.hypot(tx, ty) || 1; tx /= l; ty /= l;
    const k = 1 / Math.max(0.4, tx * ax + ty * ay);
    out.push([p[0] - ty * d * k, p[1] + tx * d * k]);
  }
  return out;
}

// ---------------------------------------------------------------------------------------------
// Profiles for Geo.sweep: [d, z, ao?], listed from deep/inner to outer/front.
// ---------------------------------------------------------------------------------------------

/** Splayed reveal + moulded surround. depth: how far back the glass sits. w: surround width. */
export function surroundProfile(style, depth, w, lod = 0, proud = 0.04) {
  const D = -depth;
  if (lod >= 2) return [[0, D, 0.6], [w * 0.6, 0, 0.9]];
  if (lod === 1) {
    if (style === 'plain' || style === 'scots') return [[0, D, 0.55], [0, -0.08, 0.85], [0.08, 0], [w, 0]];
    return [[0, D, 0.5], [0, D * 0.7, 0.6], [w * 0.45, D * 0.3, 0.8], [w * 0.7, proud], [w, 0]];
  }
  switch (style) {
    case 'plain': return [[0, D, 0.55], [0, -0.1, 0.85], [0.1, 0.0], [w, 0.0]];
    case 'scots': // roll-moulded chamfer with flat dressed margin
      return [[0, D, 0.55], [0, -0.14, 0.8], [0.03, -0.12, 0.8], [0.05, -0.08], [0.09, -0.06], [0.12, -0.07, 0.8], [0.15, 0], [w, 0.012], [w + 0.01, 0]];
    case 'heavy': // founders: deep plain splay
      return [[0, D, 0.45], [0, D * 0.8, 0.5], [w * 0.8, -0.06, 0.85], [w * 0.9, 0], [w + 0.15, 0.03], [w + 0.18, 0]];
    case 'norman': { // stepped orders with nook rolls
      const s = w / 3, q = depth / 3.4;
      return [[0, D, 0.45], [0, -3 * q, 0.5], [s * 0.5, -3 * q, 0.6], [s * 0.62, -2.75 * q, 0.8], [s * 0.85, -2.6 * q], [s, -2.75 * q, 0.7], [s, -2 * q, 0.7],
        [s * 1.5, -2 * q, 0.7], [s * 1.62, -1.75 * q, 0.9], [s * 1.85, -1.6 * q], [s * 2, -1.75 * q, 0.75], [s * 2, -q, 0.8], [s * 2.6, -q, 0.85], [s * 2.8, -0.4 * q], [w, 0], [w + 0.12, proud], [w + 0.14, 0]];
    }
    case 'perp': // broad hollow chamfer
      return [[0, D, 0.55], [0, D + 0.08, 0.6], [w * 0.15, D + 0.14, 0.7], [w * 0.2, D + 0.2, 0.7], [w * 0.28, D + 0.22, 0.9], [w * 0.3, D + 0.3, 0.7],
        [w * 0.55, D * 0.55, 0.75], [w * 0.8, D * 0.25, 0.85], [w * 0.92, -0.03], [w, proud], [w + 0.08, proud], [w + 0.1, 0]];
    case 'rich': { // decorated: filleted rolls and deep hollows
      const q = depth;
      return [[0, D, 0.5], [0, -0.86 * q, 0.55], [w * 0.1, -0.8 * q, 0.7], [w * 0.12, -0.7 * q], [w * 0.2, -0.66 * q], [w * 0.24, -0.72 * q, 0.6], [w * 0.36, -0.7 * q, 0.55],
        [w * 0.42, -0.55 * q, 0.7], [w * 0.44, -0.42 * q], [w * 0.52, -0.36 * q], [w * 0.6, -0.4 * q, 0.7], [w * 0.64, -0.46 * q, 0.6], [w * 0.76, -0.4 * q, 0.65],
        [w * 0.82, -0.22 * q, 0.8], [w * 0.86, -0.08 * q], [w * 0.94, 0.0], [w, proud], [w + 0.1, proud], [w + 0.13, 0]];
    }
    default: { // gothic: chamfer, roll, hollow, roll
      const q = depth;
      return [[0, D, 0.5], [0, -0.85 * q, 0.55], [w * 0.18, -0.72 * q, 0.7], [w * 0.22, -0.6 * q], [w * 0.32, -0.55 * q], [w * 0.38, -0.6 * q, 0.65],
        [w * 0.52, -0.56 * q, 0.6], [w * 0.62, -0.38 * q, 0.75], [w * 0.68, -0.22 * q], [w * 0.8, -0.14 * q], [w * 0.88, -0.16 * q, 0.8], [w, 0], [w + 0.08, proud], [w + 0.1, 0]];
    }
  }
}

/** Hood mould profile sitting at offset d0. */
export function hoodProfile(d0, s = 0.14, lod = 0) {
  if (lod >= 1) return [[d0, 0, 0.6], [d0 + s * 0.3, s], [d0 + s, s * 0.8], [d0 + s * 1.3, 0]];
  return [[d0, -0.02, 0.5], [d0 + s * 0.1, s * 0.5, 0.6], [d0 + s * 0.25, s * 0.55, 0.7], [d0 + s * 0.3, s], [d0 + s * 0.55, s * 1.1], [d0 + s * 0.8, s], [d0 + s * 0.9, s * 0.7], [d0 + s * 1.35, -0.02]];
}

/** Tracery bar cross-section centred on the path. Front at z, back at z-depth. */
export function barProfile(w, depth, z, lod = 0, back = false) {
  const h = w / 2, zb = z - depth;
  if (lod >= 2) return [[-h, z], [h, z]];
  if (lod === 1) return back ? [[-h, zb, 0.8], [-h * 0.6, z], [h * 0.6, z], [h, zb, 0.8]] : [[-h, zb, 0.7], [-h * 0.5, z], [h * 0.5, z], [h, zb, 0.7]];
  // hollow chamfers running up to a flat fillet: reads as cut stone rather than tube
  const zm = z - depth * 0.5, f = Math.min(depth * 0.5, w * 0.9);
  const front = [[-h, z - f, 0.72], [-h * 0.62, z - f * 0.72, 0.85], [-h * 0.4, z - f * 0.3, 0.95], [-h * 0.32, z], [h * 0.32, z], [h * 0.4, z - f * 0.3, 0.95], [h * 0.62, z - f * 0.72, 0.85], [h, z - f, 0.72]];
  if (back) {
    const k = Math.min(depth * 0.45, w * 0.9), fr = [[-h, zm + depth * 0.05, 0.75], [-h * 0.55, z - k * 0.6, 0.88], [-h * 0.32, z], [h * 0.32, z], [h * 0.55, z - k * 0.6, 0.88], [h, zm + depth * 0.05, 0.75]];
    return [[-h * 0.32, zb], [-h * 0.55, zb + k * 0.6, 0.88], [-h, zm - depth * 0.05, 0.75], ...fr, [h, zm - depth * 0.05, 0.75], [h * 0.55, zb + k * 0.6, 0.88], [h * 0.32, zb], [-h * 0.32, zb]];
  }
  return [[-h, zb, 0.65], ...front, [h, zb, 0.65]];
}

export function bar(g, pts, w, depth, z, o = {}) {
  if (pts.length < 2) return;
  g.sweep(pts, barProfile(w, depth, z, o.lod ?? g.lod, o.back), { closed: !!o.closed, crease: 30 });
}

// ---------------------------------------------------------------------------------------------
// Horizontal moulding profiles for Geo.run / Geo.mould: [out, y, ao?] bottom to top.
// ---------------------------------------------------------------------------------------------
export const PROF = {
  string(y, s = 0.16, lod = 0) {
    if (lod >= 2) return [[-0.05, y - s * 0.6, 0.7], [s, y], [-0.05, y + s]];
    if (lod === 1) return [[-0.05, y - s * 0.8, 0.6], [s, y - s * 0.1], [s, y + s * 0.5], [-0.05, y + s * 1.1]];
    return [[-0.05, y - s, 0.55], [s * 0.3, y - s * 0.8, 0.6], [s * 0.45, y - s * 0.45, 0.7], [s * 0.8, y - s * 0.4, 0.8], [s, y - s * 0.15], [s * 1.05, y + s * 0.2], [s * 0.95, y + s * 0.5], [s * 0.7, y + s * 0.6], [-0.05, y + s * 1.2]];
  },
  roll(y, s = 0.12, lod = 0) {
    if (lod >= 1) return [[-0.05, y - s], [s, y - s * 0.4], [s, y + s * 0.4], [-0.05, y + s]];
    const p = [[-0.05, y - s * 1.1, 0.6]]; for (let i = 0; i <= 6; i++) { const a = -Math.PI / 2 + (i / 6) * Math.PI; p.push([s * 0.3 + Math.cos(a) * s * 0.8, y + Math.sin(a) * s, i < 2 ? 0.7 : 1]); } p.push([-0.05, y + s * 1.1]); return p;
  },
  band(y, h = 0.3, s = 0.1, lod = 0) {
    if (lod >= 2) return [[-0.05, y, 0.7], [s, y], [s, y + h], [-0.05, y + h + s * 0.5]];
    return [[-0.05, y - s * 0.5, 0.6], [s * 0.7, y, 0.8], [s, y + s * 0.3], [s, y + h], [-0.05, y + h + s * 0.8]];
  },
  plinth(y0, y1, s = 0.3, lod = 0) {
    if (lod >= 1) return [[s, y0], [s, y1 - s], [-0.05, y1]];
    return [[s, y0], [s, y1 - s * 1.5], [s * 0.92, y1 - s * 1.35], [s * 0.55, y1 - s * 0.95], [s * 0.55, y1 - s * 0.7, 0.85], [s * 0.62, y1 - s * 0.6], [s * 0.55, y1 - s * 0.48], [s * 0.4, y1 - s * 0.42, 0.85], [-0.05, y1]];
  },
  cornice(y, s = 0.4, lod = 0, back = -0.3) {
    // y = top of cornice
    if (lod >= 2) return [[-0.05, y - s * 1.6, 0.6], [s, y - s * 0.5], [s, y], [back, y]];
    if (lod === 1) return [[-0.05, y - s * 1.8, 0.55], [s * 0.3, y - s * 1.4, 0.65], [s * 0.5, y - s * 0.8, 0.7], [s, y - s * 0.6, 0.8], [s, y - s * 0.1], [s * 0.9, y], [back, y]];
    return [[-0.05, y - s * 1.9, 0.55], [s * 0.18, y - s * 1.85, 0.6], [s * 0.25, y - s * 1.7, 0.75], [s * 0.2, y - s * 1.55, 0.6], [s * 0.28, y - s * 1.3, 0.6], [s * 0.42, y - s * 1.05, 0.65], [s * 0.62, y - s * 0.85, 0.7],
      [s * 0.66, y - s * 0.72, 0.65], [s * 0.85, y - s * 0.7, 0.7], [s * 0.9, y - s * 0.78, 0.8], [s, y - s * 0.7], [s * 1.04, y - s * 0.45], [s, y - s * 0.2], [s * 0.9, y - s * 0.05], [s * 0.7, y], [back, y]];
  },
  coping(y, t = 0.5, lod = 0) { // centred coping for a wall whose outer face is at out=0, inner at -t
    const o = 0.06;
    if (lod >= 2) return [[o, y], [o, y + 0.12], [-t - o, y + 0.12], [-t - o, y]];
    return [[0, y - 0.02, 0.7], [o, y, 0.8], [o, y + 0.1], [-t / 2, y + 0.2], [-t - o, y + 0.1], [-t - o, y, 0.8], [-t, y - 0.02, 0.7]];
  },
  sill(y, s = 0.18, depth = 0.5, lod = 0) {
    if (lod >= 1) return [[-0.05, y - 0.2, 0.6], [s, y - 0.12], [s, y - 0.02], [-depth, y + 0.06]];
    return [[-0.05, y - 0.24, 0.55], [s * 0.5, y - 0.2, 0.65], [s * 0.8, y - 0.14, 0.7], [s, y - 0.13], [s, y - 0.03], [s * 0.9, y], [-depth, y + 0.08, 0.85]];
  },
  corbelCourses(y, s = 0.6, n = 4, lod = 0) { // oversailing courses ending at y
    const p = [], ch = s * 0.55;
    p.push([-0.05, y - n * ch, 0.6]);
    if (lod >= 2) return [[-0.05, y - n * ch, 0.6], [s, y - ch * 0.5], [s, y]];
    for (let i = 0; i < n; i++) {
      const o0 = (s * i) / n, o1 = (s * (i + 1)) / n, yy = y - (n - i) * ch;
      if (lod === 1) { p.push([o1, yy + ch * 0.4, 0.8], [o1, yy + ch]); }
      else p.push([o0 + 0.01, yy, 0.6], [lerp(o0, o1, 0.6), yy + ch * 0.15, 0.7], [o1, yy + ch * 0.45, 0.9], [o1, yy + ch]);
    }
    return p;
  },
};

/** Fill the wall spandrels inside the bounding box of an opening (the box is x in [-w/2,w/2], y in [0,h]). */
export function spandrels(g, op, z = 0, cx = 0, cy = 0, vf = null) {
  const hw = op.w / 2, H = op.h;
  const V = (x, y) => (vf ? vf(cx + x, cy + y) : g.v(cx + x, cy + y, z, 0, 0, 1));
  const T = (a, b, c) => { const cr = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]); if (Math.abs(cr) < 1e-7) return; const i = V(a[0], a[1]), j = V(b[0], b[1]), k = V(c[0], c[1]); if (cr > 0) g.tri(i, j, k); else g.tri(i, k, j); };
  if (op.round) {
    const P = op.path, n = P.length;
    for (let i = 0; i < n; i++) {
      const a = P[i], b = P[(i + 1) % n], mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2 - H / 2;
      T(a, b, [mx < 0 ? -hw : hw, my < 0 ? 0 : H]);
    }
    return;
  }
  if (op.rise < 1e-4) return;
  const L = op.left, n = L.length;
  if (op.kind === 'ogee' || op.kind === 'trefoil' || op.kind === 'shouldered') {
    for (const s of [1, -1]) for (let i = 0; i < n - 1; i++) {
      const a = [L[i][0] * s, L[i][1] + op.spring], b = [L[i + 1][0] * s, L[i + 1][1] + op.spring];
      T(a, b, [b[0], H]); T(a, [b[0], H], [a[0], H]);
    }
    return;
  }
  for (const s of [1, -1]) {
    const c = [-hw * s, H];
    for (let i = 0; i < n - 1; i++) T([L[i][0] * s, L[i][1] + op.spring], [L[i + 1][0] * s, L[i + 1][1] + op.spring], c);
  }
}

/** Straight reveal tunnel along an opening path from z0 (outer) to z1 (inner). */
export function reveal(g, op, z0, z1, ao0 = 0.8, ao1 = 0.5, sill = true) {
  g.sweep(op.path, [[0, z1, ao1], [0, z0, ao0]], { closed: op.closed, crease: 50 });
  if (sill && !op.closed) { const a = g._ao; g.ao(a * ao1); g.floor(-op.w / 2, z1, op.w / 2, z0, 0); g.ao(a); }
}

/** Voussoir ring: individual wedge stones around an arch head. */
export function voussoirs(g, op, thick, z0, z1, count = 0, key = false) {
  const head = op.closed ? [...op.path, op.path[0]] : op.head;
  let total = 0; const S = [0];
  for (let i = 1; i < head.length; i++) { total += Math.hypot(head[i][0] - head[i - 1][0], head[i][1] - head[i - 1][1]); S.push(total); }
  const n = count || Math.max(5, Math.round(total / 0.38) | 1);
  const at = (s) => { let i = 1; while (i < S.length - 1 && S[i] < s) i++; const t = (s - S[i - 1]) / ((S[i] - S[i - 1]) || 1); const a = head[i - 1], b = head[i]; const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1; return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), -dy / l, dx / l]; };
  const t0 = g._t.slice();
  for (let k = 0; k < n; k++) {
    const gap = 0.008, A = at((k / n) * total + gap), B = at(((k + 1) / n) * total - gap);
    const isKey = key && k === (n >> 1), th = isKey ? thick * 1.25 : thick * (k % 2 ? 1 : 0.94), zz = z1 + (isKey ? 0.05 : ((k * 7919) % 13) / 13 * 0.012);
    const v = 0.92 + (((k * 104729) % 17) / 17) * 0.14; g.tint(t0[0] * v, t0[1] * v, t0[2] * v);
    const q = [[A[0], A[1]], [B[0], B[1]], [B[0] + B[2] * th, B[1] + B[3] * th], [A[0] + A[2] * th, A[1] + A[3] * th]];
    g.slab(q, z0, zz);
  }
  g.tint(t0);
}
