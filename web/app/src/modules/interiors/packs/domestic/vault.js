// Small groin-vault builder on an arbitrary grid, for the passages and cellars.
import { clamp, lerp, curve, rev, tmpl, put } from './common.js';

const prof = (t) => { const a = Math.min(1, Math.abs(t)); return Math.pow(Math.max(0, 1 - Math.pow(a, 2.2)), 0.6); };
const find = (a, v) => { let i = 0; while (i < a.length - 2 && v > a[i + 1]) i++; return i; };
const warp = (s) => { const t = s * 2 - 1; return Math.sign(t) * (1 - Math.pow(1 - Math.abs(t), 1.3)); };
const ARCH = [[-0.5, 0], [-0.5, 0.6], [-0.34, 0.66], [-0.28, 1], [0.28, 1], [0.34, 0.66], [0.5, 0.6], [0.5, 0]];
const RIB = [[-0.5, 0], [-0.3, 0.8], [0, 1], [0.3, 0.8], [0.5, 0]];

/** o: {xs, zs, ys, rise, dome} */
export function vaultGrid(key, o) {
  const { xs, zs, ys, rise } = o, dome = o.dome ?? 0.08, E = rise - dome;
  const bayH = (u, v) => ys + E * Math.max(prof(u), prof(v)) + dome * (1 - Math.abs(u)) * (1 - Math.abs(v));
  const U = (a, i, v) => clamp(((v - a[i]) / (a[i + 1] - a[i])) * 2 - 1, -1, 1);
  const at = (x, z) => bayH(U(xs, find(xs, x), x), U(zs, find(zs, z), z));
  const edge = (a, v) => ys + E * prof(U(a, find(a, v), v));
  function build(g, m) {
    const aw = m.aw || 0.5, ad = m.ad || 0.3, n = m.n || 5;
    for (let i = 0; i < xs.length - 1; i++) for (let j = 0; j < zs.length - 1; j++) {
      const hx = (xs[i + 1] - xs[i]) / 2, hz = (zs[j + 1] - zs[j]) / 2, cx = xs[i] + hx, cz = zs[j] + hz, id = `${key}_${hx.toFixed(2)}_${hz.toFixed(2)}`;
      put(g, tmpl(id, (q) => {
        q.m(m.web);
        for (let s4 = 0; s4 < 4; s4++) {
          const map = (a, b) => (s4 === 0 ? [a, -b] : s4 === 1 ? [b, a] : s4 === 2 ? [-a, b] : [-b, -a]);
          q.surf(n * 2, n, (s, t) => { const b = Math.max(1 - Math.pow(1 - t, 1.3), 0.002), [u, v] = map(warp(s) * b, b); return [u * hx, bayH(u, v), v * hz]; },
            { facing: [0, -1, 0], uv: (s, t, p) => (s4 % 2 ? [p[2], Math.abs(p[0]) + (p[1] - ys) * 0.7] : [p[0], Math.abs(p[2]) + (p[1] - ys) * 0.7]), ao: (s, t) => 0.55 + 0.45 * Math.min(1, (1 - Math.abs(s * 2 - 1) * t) * 1.6) });
        }
        if (m.ribs !== false) {
          q.m(m.rib);
          const path = (u0, v0, u1, v1) => curve(10, (t) => { const w = (warp(t) + 1) / 2, u = lerp(u0, u1, w), v = lerp(v0, v1, w); return [u * hx, bayH(u, v) + 0.03, v * hz]; });
          const rw = m.rw || 0.18;
          q.rib(path(-0.995, -0.995, 0.995, 0.995), rw, rw, RIB); q.rib(path(-0.995, 0.995, 0.995, -0.995), rw, rw, RIB);
          q.m(m.boss || m.rib); rev(q, [[0, -0.22], [0.1, -0.18], [0.16, -0.08], [0.26, 0], [0.2, 0.25]], { y: bayH(0, 0) - 0.12, seg: 10, mod: (a) => 1 + 0.12 * Math.cos(a * 5) });
        }
      }), cx, 0, cz);
      const arc = (h, alongX, w, d, p) => tmpl(`${key}a${h.toFixed(2)}${alongX}${w}`, (q) => { q.m(m.rib); q.rib(curve(12, (t) => { const u = warp(t) * 0.998, y = ys + E * prof(u) + 0.04; return alongX ? [u * h, y, 0] : [0, y, u * h]; }), w, d, p); });
      if (j > 0) put(g, arc(hx, true, aw, ad, ARCH), cx, 0, zs[j]);
      if (i > 0) put(g, arc(hz, false, aw, ad, ARCH), xs[i], 0, cz);
      if (m.wallRibs !== false) {
        const skip = m.skip || (() => false), W = (side, k) => !skip(side, k);
        if (i === 0 && W('x0', j)) put(g, arc(hz, false, 0.3, 0.18, 'beam'), xs[0] + 0.05, 0, cz);
        if (i === xs.length - 2 && W('x1', j)) put(g, arc(hz, false, 0.3, 0.18, 'beam'), xs[i + 1] - 0.05, 0, cz);
        if (j === 0 && W('z0', i)) put(g, arc(hx, true, 0.3, 0.18, 'beam'), cx, 0, zs[0] + 0.05);
        if (j === zs.length - 2 && W('z1', i)) put(g, arc(hx, true, 0.3, 0.18, 'beam'), cx, 0, zs[j + 1] - 0.05);
      }
    }
  }
  return { ...o, at, build, topX: (x) => edge(xs, x), topZ: (z) => edge(zs, z) };
}
