// Carved and gilded picture frames.
import { Geo, archPts, archRise, bezier } from '../kit/geo.js';
import { m4 } from '../../../engine/math.js';

const TAU = Math.PI * 2;
export const CANVAS_Z = 0.025;
export const canvasOffset = (f) => -f.crest / 2;

/** Inner outline of a frame, CCW, centred on the canvas. */
export function outline(f, lod = 0) {
  const hw = f.w / 2, hh = f.h / 2;
  const n = lod === 0 ? 48 : lod === 1 ? 24 : 12;
  switch (f.shape) {
    case 'oval': { const o = []; for (let i = 0; i < n; i++) { const a = (i / n) * TAU; o.push([Math.cos(a) * hw, Math.sin(a) * hh]); } return o; }
    case 'octagon': { const c = f.w * 0.27; return [[-hw + c, -hh], [hw - c, -hh], [hw, -hh + c], [hw, hh - c], [hw - c, hh], [-hw + c, hh], [-hw, hh - c], [-hw, -hh + c]]; }
    case 'arch': case 'gothic': {
      const pt = f.shape === 'arch' ? 0 : 0.9;
      const rise = archRise(f.w, pt);
      const a = archPts(f.w, hh - rise, pt, lod === 0 ? 14 : lod === 1 ? 7 : 4, -hh);
      return a.reverse();
    }
    default: return [[-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh]];
  }
}

// Profiles in units of border width: [out, z, ao, wear, grime]. Bands marked carved.
const PROFILES = {
  gilt: {
    p: [[-0.04, 0.12, 0.5, 0, 0.5], [-0.04, 0.26, 0.7, 0, 0.3], [0.0, 0.32, 1, 0.7, 0], [0.08, 0.33, 1, 0.6, 0], [0.12, 0.28, 0.7, 0, 0.4], [0.2, 0.27, 0.6, 0, 0.5],
      [0.36, 0.31, 0.8, 0, 0.2], [0.52, 0.42, 0.9, 0.1, 0.1], [0.64, 0.56, 1, 0.3, 0], [0.72, 0.64, 1, 0.8, 0], [0.82, 0.66, 1, 0.8, 0], [0.92, 0.6, 1, 0.5, 0], [0.98, 0.48, 0.9, 0.2, 0], [1.0, 0.4, 0.8, 0, 0.2], [1.0, 0, 0.5, 0, 0.5]],
    carve: [5, 8], lo: [[0, 0.12], [0, 0.3], [0.2, 0.28], [0.75, 0.65], [1, 0.5], [1, 0]],
  },
  baroque: {
    p: [[-0.04, 0.12, 0.5, 0, 0.5], [-0.04, 0.24, 0.7, 0, 0.3], [0.0, 0.3, 1, 0.7, 0], [0.07, 0.32, 1, 0.6, 0], [0.11, 0.27, 0.65, 0, 0.5], [0.16, 0.27, 0.6, 0, 0.5],
      [0.3, 0.36, 0.85, 0, 0.15], [0.45, 0.52, 0.95, 0.2, 0], [0.6, 0.66, 1, 0.4, 0], [0.7, 0.72, 1, 0.8, 0], [0.8, 0.72, 1, 0.8, 0], [0.88, 0.66, 0.95, 0.4, 0], [0.92, 0.56, 0.7, 0, 0.4], [0.97, 0.54, 0.9, 0.5, 0], [1.0, 0.46, 0.8, 0, 0.2], [1.0, 0, 0.5, 0, 0.5]],
    carve: [5, 9], lo: [[0, 0.12], [0, 0.3], [0.16, 0.28], [0.75, 0.72], [1, 0.5], [1, 0]],
  },
  oak: {
    p: [[-0.04, 0.12, 0.5, 0, 0.5], [-0.04, 0.24, 0.7, 0, 0.3], [0.0, 0.3, 1, 0.7, 0], [0.1, 0.3, 1, 0.6, 0], [0.13, 0.36, 0.7, 0, 0.4], [0.18, 0.44, 1, 0.5, 0], [0.24, 0.44, 0.9, 0.2, 0.1],
      [0.28, 0.4, 0.7, 0, 0.4], [0.7, 0.4, 0.7, 0, 0.4], [0.74, 0.46, 0.9, 0.2, 0.1], [0.8, 0.56, 1, 0.8, 0], [0.92, 0.56, 1, 0.8, 0], [1.0, 0.48, 0.9, 0.3, 0], [1.0, 0, 0.5, 0, 0.5]],
    carve: [7, 8], accent: [0, 3], lo: [[0, 0.12], [0, 0.3], [0.15, 0.42], [0.7, 0.42], [0.85, 0.56], [1, 0.48], [1, 0]],
  },
  ebony: {
    p: [[-0.04, 0.12, 0.5, 0, 0.5], [-0.04, 0.22, 0.7, 0, 0.3], [0.0, 0.27, 1, 0.7, 0], [0.09, 0.27, 1, 0.6, 0], [0.12, 0.33, 0.7, 0, 0.4], [0.2, 0.42, 1, 0.5, 0], [0.3, 0.45, 1, 0.4, 0],
      [0.36, 0.42, 0.7, 0, 0.4], [0.62, 0.5, 0.9, 0.2, 0.1], [0.68, 0.6, 1, 0.6, 0], [0.78, 0.66, 1, 0.8, 0], [0.88, 0.62, 1, 0.6, 0], [0.95, 0.5, 0.8, 0, 0.2], [1.0, 0.46, 0.8, 0.2, 0], [1.0, 0, 0.5, 0, 0.5]],
    carve: [7, 8], accent: [0, 3], lo: [[0, 0.12], [0, 0.27], [0.3, 0.45], [0.78, 0.66], [1, 0.46], [1, 0]],
  },
};
const STYLE = {
  gilt: { base: 'gilt', carve: 'giltCarve', acc: 'gilt' },
  baroque: { base: 'gilt', carve: 'giltCarve', acc: 'gilt' },
  oak: { base: 'woodH', carve: 'oakCarve', acc: 'gilt', tint: [0.55, 0.55, 0.6] },
  ebony: { base: 'ebony', carve: 'ebonyCarve', acc: 'gilt' },
};

/** A lobed acanthus leaf lying in XY, growing along +Y from the origin. */
function leaf(g, len, wid, lift, curl = 0, lobes = 4, z0 = 0) {
  const nu = g.lod ? 2 : 6, nv = g.lod ? 4 : 10;
  g.surf(nu, nv, (u, v) => {
    const s = u * 2 - 1;
    const env = Math.sin(Math.PI * Math.min(1, v * 0.92 + 0.08)) ** 0.8;
    const lob = g.lod ? 1 : 0.78 + 0.22 * Math.abs(Math.cos(v * Math.PI * lobes));
    const w = wid * env * lob;
    const cx = curl * len * v * v;
    const z = z0 + lift * (Math.sin(Math.PI * v * 0.85) * (1 - s * s * 0.8) + 0.25 * (1 - Math.abs(s)) * env + (g.lod ? 0 : 0.12 * Math.cos(v * Math.PI * lobes * 2) * Math.abs(s)));
    return [cx + s * w, v * len, Math.max(0, z)];
  }, { dir: [0, 0, 1], pen: (u, v) => { const s = Math.abs(u * 2 - 1); return [1 - s * 0.45 - (1 - v) * 0.2, (1 - s) * 0.8, s * 0.5]; } });
}
function scroll(g, x, y, z, r, dir, turns = 1.3, thick = 0.2, a0 = 0) {
  const pts = [], n = g.lod ? 8 : 18;
  for (let i = 0; i <= n; i++) { const t = i / n, a = a0 + dir * t * turns * TAU, rr = r * (1 - t * 0.75); pts.push([x + Math.cos(a) * rr, y + Math.sin(a) * rr, z]); }
  g.pipe(pts, (t) => r * thick * (1 - t * 0.55), 6);
}
function shell(g, r, lift) {
  const nu = g.lod ? 8 : 24, nv = g.lod ? 2 : 5;
  g.surf(nu, nv, (u, v) => {
    const a = Math.PI * (0.08 + 0.84 * u), rib = g.lod ? 0 : Math.cos(u * Math.PI * 16);
    const rr = r * v * (1 + rib * 0.04);
    return [Math.cos(a) * rr * 1.25, Math.sin(a) * rr, lift * Math.sin(Math.PI * Math.min(1, v * 0.8 + 0.1)) + rib * lift * 0.18 * v];
  }, { dir: [0, 0, 1], pen: (u, v) => { const rib = Math.cos(u * Math.PI * 16) * 0.5 + 0.5; return [0.6 + 0.4 * rib * v + 0.1, rib * 0.7, (1 - rib) * 0.5]; } });
}

export function buildFrame(f, mats, lod = 0) {
  const g = new Geo(mats, 4096); g.lod = lod;
  const S = STYLE[f.style], P = PROFILES[f.style], b = f.border;
  const path = outline(f, lod);
  g.translate(0, canvasOffset(f), 0);
  const zs = Math.min(b, 0.2) * 0.95 + 0.02;
  const prof = (lod === 2 ? P.lo : P.p).map((q) => [q[0] * b, CANVAS_Z * 0.6 + q[1] * zs - (q[1] === 0 ? CANVAS_Z * 0.6 : 0), q[2] ?? 1, q[3] ?? 0.3, q[4] ?? 0]);
  if (lod === 2) prof[0][1] = CANVAS_Z - 0.005;
  else prof[0][1] = CANVAS_Z - 0.005;
  g.m(S.base, S.tint);
  const [c0, c1] = P.carve;
  let band = 0; for (let i = c0; i < c1; i++) band += Math.hypot(prof[Math.min(i + 1, prof.length - 1)][0] - prof[Math.min(i, prof.length - 1)][0], prof[Math.min(i + 1, prof.length - 1)][1] - prof[Math.min(i, prof.length - 1)][1]);
  const acc = [0]; for (let i = c0; i < c1 && lod < 2; i++) acc.push(acc[acc.length - 1] + Math.hypot(prof[i + 1][0] - prof[i][0], prof[i + 1][1] - prof[i][1]) / band);
  g.sweep(path, prof, {
    seg: (s) => {
      if (lod === 2) return null;
      if (s >= c0 && s < c1) return { mat: S.carve, col: 1, fit: band * 4, v0: acc[s - c0], v1: acc[s - c0 + 1] };
      if (P.accent && s >= P.accent[0] && s < P.accent[1]) return { mat: S.acc, col: 1 };
      return null;
    },
  });
  const topZ = CANVAS_Z * 0.6 + 0.66 * zs;
  const hw = f.w / 2, hh = f.h / 2;
  if (lod < 2) {
    // bead course
    if (lod === 0 && (f.style === 'gilt' || f.style === 'baroque' || f.style === 'ebony')) {
      g.m(S.acc);
      const per = perimeter(path), cnt = Math.min(140, Math.round(per / (b * 0.16)));
      const off = f.style === 'ebony' ? 0.33 : f.style === 'gilt' ? 0.15 : 0.135, zz = CANVAS_Z * 0.6 + (f.style === 'ebony' ? 0.44 : 0.29) * zs;
      for (let i = 0; i < cnt; i++) {
        const q = along(path, (i + 0.5) / cnt * per);
        const r = b * 0.045;
        g.ell(q[0] + q[2] * off * b, q[1] + q[3] * off * b, zz, r, r, r * 0.8, 5);
      }
    }
    g.m(f.style === 'oak' ? 'wood' : S.base, S.tint);
    if (f.style === 'baroque') {
      if (f.shape === 'rect') {
        for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
          const cx = sx * (hw + b * 0.62), cy = sy * (hh + b * 0.62);
          g.push(m4.compose([cx, cy, 0], [0, 0, Math.atan2(sy, sx) - Math.PI / 2]));
          g.ell(0, 0, topZ * 0.95, b * 0.26, b * 0.26, b * 0.2, 10);
          for (const k of [-1, 1]) {
            g.push(m4.compose([0, -b * 0.05, 0], [0, 0, k * 2.36]));
            leaf(g, b * 1.9, b * 0.34, b * 0.24, 0, 4, topZ * 0.8);
            g.pop();
            g.push(m4.compose([0, 0, 0], [0, 0, k * 2.75]));
            leaf(g, b * 1.1, b * 0.26, b * 0.26, 0, 3, topZ * 0.7);
            g.pop();
          }
          leaf(g, b * 0.55, b * 0.26, b * 0.26, 0, 2, topZ * 0.8);
          g.pop();
        }
        // mid-rail cartouches
        for (const [x, y, a, L] of [[0, -hh - b * 0.6, Math.PI, f.w], [0, hh + b * 0.6, 0, f.w], [-hw - b * 0.6, 0, Math.PI / 2, f.h], [hw + b * 0.6, 0, -Math.PI / 2, f.h]]) {
          g.push(m4.compose([x, y, 0], [0, 0, a]));
          g.ell(0, 0, topZ, b * 0.24, b * 0.2, b * 0.16, 10);
          for (const k of [-1, 1]) { g.push(m4.compose([0, 0, 0], [0, 0, k * 1.62])); leaf(g, Math.min(L * 0.2, b * 2.0), b * 0.26, b * 0.2, 0, 4, topZ * 0.8); g.pop(); }
          g.pop();
        }
      } else {
        const per = perimeter(path), k = f.shape === 'oval' ? 4 : 5;
        for (let i = 0; i < k; i++) {
          const q = along(path, f.shape === 'oval' ? (i / k) * per : per * (0.08 + (i / (k - 1)) * 0.84));
          g.push(m4.compose([q[0] + q[2] * b * 0.62, q[1] + q[3] * b * 0.62, 0], [0, 0, Math.atan2(q[3], q[2]) - Math.PI / 2]));
          g.ell(0, 0, topZ, b * 0.24, b * 0.2, b * 0.16, 10);
          for (const s of [-1, 1]) { g.push(m4.compose([0, 0, 0], [0, 0, s * 1.72])); leaf(g, b * 1.5, b * 0.26, b * 0.2, -s * 0.12, 4, topZ * 0.8); g.pop(); }
          g.pop();
        }
      }
    } else if (f.style === 'gilt' && f.shape === 'rect') {
      for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
        const cx = sx * (hw + b * 0.72), cy = sy * (hh + b * 0.72);
        for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; g.ell(cx + Math.cos(a) * b * 0.14, cy + Math.sin(a) * b * 0.14, topZ, b * 0.1, b * 0.1, b * 0.08, 6); }
        g.ell(cx, cy, topZ + b * 0.04, b * 0.1, b * 0.1, b * 0.1, 6);
      }
    } else if (f.style === 'gilt' && f.shape === 'arch') {
      // keystone
      g.cbox(0, hh + b * 0.5, topZ * 0.6, b * 0.9, b * 1.3, topZ * 1.2, b * 0.08);
      for (const s of [-1, 1]) g.cbox(s * (hw + b * 0.5), hh - hw, topZ * 0.55, b * 1.25, b * 0.5, topZ * 1.1, b * 0.06);
    } else if (f.style === 'oak') {
      if (f.shape === 'rect') for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
        g.cbox(sx * (hw + b * 0.5), sy * (hh + b * 0.5), topZ * 0.5, b * 1.08, b * 1.08, topZ, b * 0.07);
        g.m('gilt'); g.ell(sx * (hw + b * 0.5), sy * (hh + b * 0.5), topZ, b * 0.25, b * 0.25, b * 0.12, 10); g.m('wood', S.tint);
      }
      if (f.shape === 'gothic' || f.shape === 'arch') {
        const spring = hh - archRise(f.w, f.shape === 'arch' ? 0 : 0.9);
        for (const s of [-1, 1]) {
          const x = s * (hw + b * 0.5);
          g.cbox(x, spring, topZ * 0.55, b * 1.3, b * 0.45, topZ * 1.1, b * 0.06);
          g.cbox(x, -hh - b * 0.5, topZ * 0.55, b * 1.3, b * 1.1, topZ * 1.1, b * 0.06);
          if (f.shape === 'gothic') {
            // pinnacles
            const ph = (hh - spring) * 0.55;
            g.cbox(x, spring + ph / 2, topZ * 0.45, b * 0.7, ph, topZ * 0.9, b * 0.05);
            g.m('wood', [0.5, 0.48, 0.5]); g.slab([[s * (hw + b * 0.3), spring], [x, spring], [x, spring + ph], [s * hw * 0.55, spring + ph]], 0, topZ * 0.3); g.m('wood', S.tint);
            g.rev([[b * 0.5, 0], [b * 0.5, 0.02], [0, b * 2.4]], { seg: 4, fixed: true, flat: true, phase: Math.PI / 4, x, y: spring + ph, z: topZ * 0.45 });
          }
        }
        // sill
        g.cbox(0, -hh - b * 1.05, topZ * 0.6, f.w + b * 2.8, b * 0.3, topZ * 1.2, b * 0.06);
      }
    } else if (f.style === 'ebony') {
      g.m('gilt');
      for (let i = 0; i < path.length; i++) {
        const p = path[i], l = Math.hypot(p[0], p[1]);
        g.ell(p[0] + (p[0] / l) * b * 0.85, p[1] + (p[1] / l) * b * 0.85, topZ, b * 0.14, b * 0.14, b * 0.1, 8);
      }
    }
  }
  // crest
  if (f.crest > 0) {
    const y0 = hh + b * 0.75, H = f.crest + b * 0.25, W = Math.min(f.w * 0.42, H * 2.6);
    if (f.shape === 'gothic') {
      g.m('wood', S.tint);
      g.rev([[b * 0.45, -b * 0.3], [b * 0.3, 0], [b * 0.4, H * 0.3], [b * 0.15, H * 0.5], [0, H]], { seg: 8, y: hh + b * 1.1, z: topZ * 0.5 });
    } else if (f.style === 'oak') {
      g.m('woodH', S.tint);
      g.cbox(0, hh + b * 1.1, topZ * 0.6, f.w + b * 2.6, b * 0.35, topZ * 1.2, b * 0.06);
      g.slab([[-W, y0], [W, y0], [0, y0 + H]], 0, topZ * 0.8);
      g.m('gilt'); g.ell(0, y0 + H * 0.38, topZ * 0.8, H * 0.2, H * 0.2, H * 0.08, 10);
    } else {
      g.m('gilt');
      if (lod === 2) { g.slab([[-W, y0], [W, y0], [W * 0.3, y0 + H * 0.8], [0, y0 + H], [-W * 0.3, y0 + H * 0.8]], 0, topZ * 0.6); }
      else {
        g.push(m4.compose([0, y0, 0]));
        shell(g, H, H * 0.35);
        g.ell(0, H * 0.12, H * 0.3, H * 0.28, H * 0.24, H * 0.16, 10);
        for (const s of [-1, 1]) {
          scroll(g, s * H * 1.25, H * 0.3, H * 0.18, H * 0.3, s, 1.25, 0.28, s > 0 ? Math.PI : 0);
          g.push(m4.compose([s * H * 0.8, H * 0.12, 0], [0, 0, -s * 1.45]));
          leaf(g, Math.max(H * 0.6, W - H * 0.7), H * 0.24, H * 0.25, s * 0.08, 4, 0.01);
          g.pop();
        }
        g.pop();
      }
    }
  }
  // brass name plate
  if (lod === 0 && f.shape !== 'oval' && f.h > 1.0) {
    if (f.style !== 'baroque') { g.m('brass', 0.8); g.cbox(0, -hh - b * 0.5, topZ * 0.8, Math.min(0.2, f.w * 0.18), b * 0.26, topZ * 0.3, 0.003); }
  }
  return g;
}

function perimeter(p) { let L = 0; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; L += Math.hypot(b[0] - a[0], b[1] - a[1]); } return L; }
function along(p, s) {
  for (let i = 0; i < p.length; i++) {
    const a = p[i], b = p[(i + 1) % p.length], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy);
    if (s <= l || i === p.length - 1) { const t = Math.min(1, s / l); return [a[0] + dx * t, a[1] + dy * t, dy / l, -dx / l]; }
    s -= l;
  }
}

/** Canvas polygon. uv in metres from canvas centre. */
export function buildCanvas(f, g, user = 0, grow = 0.01) {
  const path = outline(f, 1), oy = canvasOffset(f);
  const base = g.vcount;
  g.user(user, 0);
  g.vertex(0, oy, CANVAS_Z, 0, 0, 1, 0, 0);
  for (const p of path) {
    const l = Math.hypot(p[0], p[1]);
    const x = p[0] + (p[0] / l) * grow, y = p[1] + (p[1] / l) * grow;
    g.vertex(x, y + oy, CANVAS_Z, 0, 0, 1, x, y);
  }
  for (let i = 0; i < path.length; i++) g.tri(base, base + 1 + i, base + 1 + ((i + 1) % path.length));
  return g;
}
export { bezier };
