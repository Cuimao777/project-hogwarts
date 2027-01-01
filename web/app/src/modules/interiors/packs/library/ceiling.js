// Stellar lierne vault over the library: one wide bay per window bay.
import { TAU, PI, clamp, lerp, curve, rng, v3, OAK, OAK2, GILT, tmpl, put, starPts, q4 } from './common.js';
import { X0, X1, Z0, Z1, H, BAYS } from './layout.js';

export const YS = 8.3, CROWN = 11.32, RISE = CROWN - YS;

// transverse profile: steep haunch, broad crown. t in 0..1 (0 centre, 1 springing)
const prof = (t, p = 2.6, q = 0.62) => { t = Math.min(1, Math.abs(t)); return Math.pow(Math.max(0, 1 - Math.pow(t, p)), q); };
const HZ = (Z1 - Z0) / 2;

function bayOf(x) { for (let i = 0; i < BAYS.length - 1; i++) if (x <= BAYS[i + 1]) return i; return BAYS.length - 2; }
const crossK = (i) => (i === 0 ? 0.5 : 0.8);
function bayH(i, u, v) {
  const a = prof(v, 2.5, 0.6), b = prof(u, 2.0, 0.62) * crossK(i) * (1 + 0.0 * v);
  // slight doming toward the bay centre
  const dome = 0.1 * (1 - Math.min(1, Math.abs(u))) * (1 - v * v * 0.5);
  return YS + (RISE - 0.1) * Math.max(a, b) + dome * Math.max(a, b);
}
export function ceilAt(x, z) {
  const i = bayOf(x), a = BAYS[i], b = BAYS[i + 1];
  return bayH(i, ((x - a) / (b - a)) * 2 - 1, clamp(z / HZ, -1, 1));
}

function boss(g, x, y, z, s, pendant = false) {
  const t = tmpl('boss' + pendant, (q) => {
    q.m(GILT);
    if (pendant) {
      q.lathe([[0, -1.5], [0.08, -1.35], [0.05, -1.2], [0.16, -1.0], [0.2, -0.85], [0.1, -0.7], [0.14, -0.5], [0.3, -0.3], [0.42, -0.1], [0.4, 0.15]], { seg: 12, rmod: (u, v) => 1 + 0.12 * Math.cos(u * TAU * 6) });
    } else q.lathe([[0, -0.32], [0.14, -0.28], [0.2, -0.18], [0.36, -0.12], [0.42, 0], [0.36, 0.2]], { seg: 12, rmod: (u) => 1 + 0.16 * Math.cos(u * TAU * 6) });
  });
  put(g, t, x, y, z, 0, s);
}

const RIB = [[-0.5, 0], [-0.5, 0.4], [-0.32, 0.55], [-0.3, 0.8], [-0.12, 1], [0.12, 1], [0.3, 0.8], [0.32, 0.55], [0.5, 0.4], [0.5, 0]];
const RIBS = [[-0.5, 0], [-0.4, 0.65], [-0.15, 1], [0.15, 1], [0.4, 0.65], [0.5, 0]];

export function buildCeiling(g) {
  const R = rng(99);
  // non-uniform sampling, denser near the springing
  const warp = (s) => { const t = s * 2 - 1; return Math.sign(t) * (1 - Math.pow(1 - Math.abs(t), 1.5)); };
  for (let i = 0; i < BAYS.length - 1; i++) {
    const a = BAYS[i], b = BAYS[i + 1], cx = (a + b) / 2, hx = (b - a) / 2;
    const P = (u, v, dy = 0) => [cx + u * hx, bayH(i, u, v) + dy, v * HZ];
    // web in four quadrants split on the axes; sample densely enough for the groin
    g.m('library_vault').c(1);
    const nu = i === 0 ? 10 : 20, nv = 40;
    for (const su of [-1, 1]) for (const sv of [-1, 1]) {
      g.surf(nu / 2, nv / 2, (s, t) => { const u = su * (1 - Math.pow(1 - s, 1.4)), v = sv * (1 - Math.pow(1 - t, 1.6)); return P(u, v); },
        { facing: [0, -1, 0], uv: (s, t, p) => [p[0], p[2]], ao: (s, t) => 1 - 0.6 * Math.pow(Math.max(s * 0.8, t), 4) - 0.25 * s * t,
          onVertex: (q, s, t) => { const k = 0.75 + 0.25 * (1 - Math.max(s, t)); q.color(k, k, k); } });
    }
    g.c(1);
    const path = (u0, v0, u1, v1, n = 10) => curve(n, (t) => P(lerp(u0, u1, t), lerp(v0, v1, t), 0.04));
    const rib = (u0, v0, u1, v1, w = 0.16, n = 10, gilt = true) => {
      const p = path(u0, v0, u1, v1, n); w *= 1.25;
      g.m(OAK2).rib(p, w, w * 1.2, RIBS);
      if (gilt) g.m(GILT).c(0.7).rib(p.map((q) => [q[0], q[1] - w * 1.17, q[2]]), w * 0.28, 0.025, [[-0.5, 0], [0, 1], [0.5, 0]]);
      g.c(1);
    };
    // ridge ribs
    rib(-1, 0, 1, 0, 0.22, 8);
    rib(0, -0.995, 0, 0.995, 0.2, 28);
    // wall ribs along the long walls
    for (const sv of [-1, 1]) { g.m(OAK2).rib(curve(16, (t) => P(warp(t) * 0.999, sv * 0.99, 0.03)), 0.2, 0.22, RIBS); }

    if (i === 0) {
      boss(g, cx, bayH(i, 0, 0) - 0.15, 0, 0.7);
      for (let k = -4; k < 4; k++) { const v0 = k * 0.24, v1 = v0 + 0.24; rib(-0.97, v0, 0.97, v1, 0.13, 6, false); rib(0.97, v0, -0.97, v1, 0.13, 6, false); rib(-0.97, v0, 0.97, v0, 0.13, 4, false); const p = P(0, v0 + 0.12); boss(g, p[0], p[1] - 0.12, p[2], 0.4); }
      continue;
    }

    // lierne star: nodes in (u,v)
    const nodes = new Map();
    const node = (u, v, s = 0.45) => { const k = u.toFixed(2) + ',' + v.toFixed(2); if (!nodes.has(k)) nodes.set(k, [u, v, s]); };
    // Because the bay is 2.6x deeper than wide, lay out three linked stars along z.
    const cells = [[-0.62, 0.3], [0, 0.32], [0.62, 0.3]];
    for (const sv of [-1, 1]) for (const su of [-1, 1]) {
      // diagonal from the corner to the first star centre, tiercerons
      rib(su * 0.995, sv * 0.995, 0, sv * 0.62, 0.2, 12);
      rib(su * 0.995, sv * 0.995, su * 0.55, sv * 0.62, 0.16, 10);
      rib(su * 0.995, sv * 0.995, su * 0.5, sv * 0.86, 0.14, 8, false);
      rib(su * 0.5, sv * 0.86, 0, sv * 0.8, 0.13, 5, false);
      rib(su * 0.5, sv * 0.86, su * 0.55, sv * 0.62, 0.13, 5, false);
      rib(su * 0.55, sv * 0.62, su, sv * 0.62, 0.15, 5);
      node(su * 0.5, sv * 0.86, 0.35); node(su * 0.55, sv * 0.62); node(0, sv * 0.8, 0.4);
      // liernes toward the centre
      rib(su * 0.55, sv * 0.62, 0, sv * 0.4, 0.14, 6);
      rib(su * 0.55, sv * 0.62, su * 0.62, sv * 0.3, 0.14, 6);
      rib(0, sv * 0.4, su * 0.62, sv * 0.3, 0.14, 6);
      rib(su * 0.62, sv * 0.3, su, sv * 0.3, 0.14, 4, false);
      rib(su * 0.62, sv * 0.3, su * 0.3, sv * 0.14, 0.14, 5);
      rib(su * 0.62, sv * 0.3, su * 0.7, 0, 0.14, 5);
      rib(su * 0.3, sv * 0.14, 0, sv * 0.4, 0.13, 5, false);
      rib(su * 0.3, sv * 0.14, 0, 0, 0.15, 4);
      rib(su * 0.3, sv * 0.14, su * 0.7, 0, 0.13, 5, false);
      rib(su * 0.3, sv * 0.14, 0, sv * 0.2, 0.12, 3, false);
      node(0, sv * 0.4, 0.5); node(su * 0.62, sv * 0.3); node(su * 0.3, sv * 0.14, 0.4); node(su * 0.7, 0, 0.45);
      node(0, sv * 0.62, 0.6);
    }
    void cells;
    for (const [u, v, s] of nodes.values()) { const p = P(u, v); boss(g, p[0], p[1] - 0.12, p[2], s); }
    boss(g, cx, bayH(i, 0, 0) - 0.15, 0, 1.0, true);

    // scattered gilt stars on the webs
    g.m(GILT).c(1);
    for (let k = 0; k < 110; k++) {
      const u = R.range(-0.92, 0.92), v = R.range(-0.95, 0.95), r = k % 9 === 0 ? 0.17 : R.range(0.06, 0.12);
      const c = P(u, v, -0.012), e = 0.02;
      const du = v3.norm(v3.sub(P(u + e, v), P(u - e, v))), dv = v3.norm(v3.sub(P(u, v + e), P(u, v - e)));
      let n = v3.norm(v3.cross(du, dv)); if (n[1] > 0) n = v3.scale(n, -1);
      const pts = starPts(0, 0, r * 0.4, r, 6, R() * 3).map(([s, t]) => v3.mad(v3.mad(c, du, s), dv, t));
      const base = g.vertex(c[0], c[1], c[2], n[0], n[1], n[2]);
      for (const p of pts) g.vertex(p[0], p[1], p[2], n[0], n[1], n[2]);
      const flip = v3.dot(v3.cross(v3.sub(pts[0], c), v3.sub(pts[1], c)), n) < 0;
      for (let j = 0; j < 12; j++) { const p0 = base + 1 + j, p1 = base + 1 + ((j + 1) % 12); flip ? g.tri(base, p1, p0) : g.tri(base, p0, p1); }
    }
    g.c(1);
  }
  // transverse arches
  for (let i = 0; i <= BAYS.length - 1; i++) {
    const end = i === 0 || i === BAYS.length - 1;
    const x = end ? (i === 0 ? X0 + 0.12 : X1 - 0.12) : BAYS[i];
    const p = curve(40, (t) => { const v = warp(t) * 0.999; return [x, YS + (RISE - 0.1) * prof(v, 2.5, 0.6) + 0.04, v * HZ]; });
    const w = end ? 0.3 : 0.62, d = end ? 0.3 : 0.62;
    g.m(OAK).rib(p, w, d, RIB);
    if (!end) {
      g.m(GILT).c(0.85).rib(p.map((q) => [q[0], q[1] - d + 0.01, q[2]]), 0.1, 0.04, [[-0.5, 0], [-0.3, 1], [0.3, 1], [0.5, 0]]);
      g.c(1);
      for (const v of [-0.62, -0.3, 0.3, 0.62]) boss(g, x, YS + (RISE - 0.1) * prof(v, 2.5, 0.6) - d + 0.05, v * HZ, 0.5);
      boss(g, x, CROWN - 0.1 - d + 0.05, 0, 0.9);
    }
  }
  // close any gap above the walls: backing plane is unnecessary since walls run to H
  void q4; void H;
}
