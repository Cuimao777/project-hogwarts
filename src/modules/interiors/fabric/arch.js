// Reusable architectural elements. Everything draws into a Geo in its current frame.
import { archPts, archHalf, archFn, offset2, PROFILES, scaleProf, curve, clamp, lerp, TAU, v3, m4 } from '../core/geo.js';

/** Outline for a doorway/window, tolerant of wide openings. */
export function opening(shape, w, h, seg = 8, maxRise) {
  if (shape === 'flat' || shape === 'mullion' || shape === 'rect' || shape === 'shouldered') return archPts(shape, w, h, seg);
  if (shape === 'circle' || shape === 'oculus' || shape === 'rose') return archPts('circle', w, h, seg);
  const lim = maxRise ?? h * (shape === 'lancet' ? 0.6 : 0.5);
  const nat = archHalf(shape, w, null, 2)[2][1];
  if (nat <= lim) return archPts(shape, w, h, seg);
  if (lim >= w / 2 && shape !== 'tudor' && shape !== 'segmental') return archPts(shape, w, h, seg, { rise: lim });
  if (shape === 'tudor' || shape === 'segmental') return archPts(shape, w, h, seg, { rise: lim });
  return archPts(shape === 'round' ? 'segmental' : 'tudor', w, h, seg, { rise: lim });
}
export const shift = (pts, x, y) => pts.map((p) => [p[0] + x, p[1] + y]);

/** Moulded column base + shaft + carved capital. */
export function column(g, x, y, z, r, h, o = {}) {
  const seg = o.seg || (r > 0.3 ? 16 : 12), bh = o.base ?? Math.min(0.5, r * 1.6 + 0.1), ch = o.cap ?? Math.min(0.6, r * 1.8 + 0.12);
  const mat = o.mat || g.matName;
  if (o.plinth !== false) g.blk(x, y, z, r * 2.9, bh * 0.45, r * 2.9, 0.02, { skip: 'y' });
  const y0 = o.plinth !== false ? bh * 0.45 : 0;
  const clustered = o.cluster;
  const prof = [[r * 1.4, y0], [r * 1.42, y0 + bh * 0.15], [r * 1.25, y0 + bh * 0.28], [r * 1.12, y0 + bh * 0.32], [r * 1.18, y0 + bh * 0.42], [r, bh + 0.02]];
  const top = h - ch;
  const capP = [[r, top], [r * 1.12, top + ch * 0.04], [r * 1.12, top + ch * 0.1], [r * 1.02, top + ch * 0.14], [r * 1.08, top + ch * 0.4], [r * 1.3, top + ch * 0.62], [r * 1.5, top + ch * 0.72], [r * 1.5, top + ch * 0.78]];
  if (g.lod > 1) { g.cyl(x, y, z, r, r, h, 8, 0); return; }
  if (clustered) {
    g.lathe([...prof, [r * 0.8, bh + 0.05], [r * 0.8, top - 0.02], ...capP], { x, y, z, seg, ao: (t) => 0.8 + 0.2 * Math.sin(t * 3.1) });
    const n = clustered === true ? 4 : clustered;
    for (let i = 0; i < n; i++) { const a = (i / n) * TAU + (o.phase || 0); g.cyl(x + Math.cos(a) * r * 0.85, y + bh, z + Math.sin(a) * r * 0.85, r * 0.32, r * 0.32, top - bh, 8, 0); }
    if (h > 4) g.torus(x, y + (bh + top) / 2, z, r * 0.95, r * 0.25, seg, 4);
  } else g.lathe([...prof, [r * 0.97, (bh + top) / 2], ...capP], { x, y, z, seg, ao: (t, rr, yy) => (yy > top && yy < top + ch * 0.5 ? 0.8 : 1) });
  if (o.leaves !== false && g.lod === 0 && r > 0.12) { // stiff-leaf crockets
    const n = 8; for (let i = 0; i < n; i++) { const a = (i / n) * TAU; g.ball(x + Math.cos(a) * r * 1.2, y + top + ch * 0.5, z + Math.sin(a) * r * 1.2, r * 0.2, 6, 1.3); }
  }
  g.blk(x, y + top + ch * 0.76, z, r * 3.3, ch * 0.24, r * 3.3, 0.02);
  if (mat) g.m(mat);
}

/** Engaged half shaft on a wall (local frame: wall at z=0, +Z out). */
export function wallShaft(g, x, y0, y1, r = 0.12, o = {}) {
  const h = y1 - y0; if (h < 0.6) return;
  const ch = Math.min(0.4, r * 2.6), seg = 8;
  const arc = { seg, x, y: y0, z: o.z || 0, arc: Math.PI, phase: Math.PI };
  if (g.lod > 0) { g.lathe([[r * 1.3, 0], [r, 0.2], [r, h - ch], [r * 1.6, h]], arc); return; }
  const b = o.corbel ? [[0.01, -0.35], [r * 0.6, -0.25], [r * 0.8, -0.12], [r * 1.35, -0.05], [r * 1.35, 0.04], [r, 0.1]] : [[r * 1.5, 0], [r * 1.5, 0.18], [r * 1.25, 0.24], [r * 1.3, 0.3], [r, 0.38]];
  g.lathe([...b, [r, h - ch], [r * 1.2, h - ch + 0.03], [r * 1.05, h - ch + 0.08], [r * 1.2, h - ch * 0.5], [r * 1.7, h - ch * 0.2], [r * 1.7, h], [0.01, h]], arc);
  if (o.triple) for (const s of [-1, 1]) g.lathe([[r * 0.7, 0.3], [r * 0.5, 0.4], [r * 0.5, h - ch], [r * 0.8, h - ch * 0.3], [r * 0.8, h]], { ...arc, x: x + s * r * 1.5, seg: 6 });
}

/** Corbel bracket on a wall, top at y. */
export function corbel(g, x, y, w = 0.3, h = 0.4, d = 0.25) {
  g.in(x, y, 0, -Math.PI / 2, () => g.prism([[0, -h], [d * 0.25, -h], [d * 0.35, -h * 0.75], [d * 0.6, -h * 0.6], [d * 0.7, -h * 0.4], [d, -h * 0.28], [d, 0], [0, 0]], -w / 2, w / 2, { bevel: 0.015 }));
}

/** Height function of a groin/rib vault over a bay. u,v in -1..1 -> 0..1 */
export function vaultFn(pointed = 0.8) { const f = archFn(pointed); return (u, v) => Math.max(f(u), f(v)); }

/**
 * One bay of ribbed or groin vaulting over [x0,x1]x[z0,z1], springing at ys, crown at ys+rise.
 * o: {web, rib, ribs:bool, pointed, boss, tierceron, edges:'xXzZ' which transverse ribs to draw, n}
 */
export function vaultBay(g, x0, z0, x1, z1, ys, rise, o = {}) {
  const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, hx = (x1 - x0) / 2, hz = (z1 - z0) / 2;
  const f = archFn(o.pointed ?? 0.8), dome = o.dome ?? 0.06;
  const H = (u, v) => ys + rise * (Math.max(f(u), f(v)) * (1 - dome) + dome * (1 - Math.min(1, Math.max(Math.abs(u), Math.abs(v)))));
  const n = g.seg(o.n || 6, 3);
  g.m(o.web || 'vault'); if (o.tint) g.c(o.tint);
  // four webs, each split along the diagonal so groins stay crisp
  for (let q = 0; q < 4; q++) {
    const map = (a, b) => (q === 0 ? [a, -b] : q === 1 ? [b, a] : q === 2 ? [-a, b] : [-b, -a]); // a across, b outward 0..1
    g.surf(n * 2, n, (s, t) => { const b = Math.max(t, 0.002), a = (s * 2 - 1) * b; const [u, v] = map(a, b); return [cx + u * hx, H(u, v), cz + v * hz]; },
      { facing: [0, -1, 0], uv: (s, t, p) => (q % 2 ? [p[2], p[0] + p[1] * 0.5] : [p[0], p[2] + p[1] * 0.5]), ao: (s, t) => 0.55 + 0.45 * Math.min(1, (1 - Math.abs(s * 2 - 1) * t) * 1.6) });
  }
  g.c(1);
  if (o.ribs === false) return H;
  g.m(o.rib || 'trim');
  const rw = o.rw || clamp(Math.min(hx, hz) * 0.09, 0.14, 0.4), rd = rw * 1.15, m = g.seg(10, 4);
  const path = (u0, v0, u1, v1, k = m) => curve(k, (t) => { const u = lerp(u0, u1, t), v = lerp(v0, v1, t); return [cx + u * hx, H(u, v) + 0.02, cz + v * hz]; });
  g.rib(path(-1, -1, 1, 1, m * 2 > 16 ? 16 : m * 2), rw, rd); g.rib(path(-1, 1, 1, -1, m * 2 > 16 ? 16 : m * 2), rw, rd);
  const E = o.edges ?? 'xz';
  const e = (u0, v0, u1, v1) => g.rib(curve(m, (t) => { const u = lerp(u0, u1, t), v = lerp(v0, v1, t); return [cx + u * hx, ys + rise * f(u0 === u1 ? v : u) * (1 - dome) + 0.02, cz + v * hz]; }), rw * 1.3, rd * 1.2);
  if (E.includes('x')) e(-1, -1, -1, 1); if (E.includes('X')) e(1, -1, 1, 1); if (E.includes('z')) e(-1, -1, 1, -1); if (E.includes('Z')) e(-1, 1, 1, 1);
  if (o.ridge) { g.rib(path(-1, 0, 1, 0, 4), rw * 0.8, rd * 0.8); g.rib(path(0, -1, 0, 1, 4), rw * 0.8, rd * 0.8); }
  if (o.tierceron && g.lod === 0) for (const [su, sv] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { g.rib(path(su, sv, su * 0.5, 0, 6), rw * 0.75, rd * 0.75); g.rib(path(su, sv, 0, sv * 0.5, 6), rw * 0.75, rd * 0.75); }
  if (o.boss !== false && g.lod < 2) { const y = H(0, 0) - rd; if (o.bossMat) g.m(o.bossMat); g.lathe([[0, -rw * 0.9], [rw * 0.7, -rw * 0.7], [rw * 1.3, -rw * 0.1], [rw * 1.1, rd]], { x: cx, y, z: cz, seg: 8, rmod: (t) => 1 + 0.15 * Math.cos(t * TAU * 4) }); }
  return H;
}

/** Barrel vault along local X (axis 'x') or Z over the rectangle. */
export function barrelVault(g, x0, z0, x1, z1, ys, rise, o = {}) {
  const alongX = o.axis ? o.axis === 'x' : x1 - x0 >= z1 - z0;
  const L = alongX ? x1 - x0 : z1 - z0, S = alongX ? z1 - z0 : x1 - x0;
  const f = archFn(o.pointed ?? 0);
  const P = (a, c, y) => (alongX ? [x0 + a, y, (z0 + z1) / 2 + c * S / 2] : [(x0 + x1) / 2 + c * S / 2, y, z0 + a]);
  const n = g.seg(o.n || 12, 6);
  g.m(o.web || 'vault'); if (o.tint) g.c(o.tint);
  g.surf(n, Math.max(1, Math.ceil(L / 6)), (u, v) => { const c = Math.sin((u - 0.5) * Math.PI) * 0.999; return P(v * L, c, ys + rise * f(c)); }, { facing: [0, -1, 0], ao: (u) => 0.7 + 0.3 * Math.sin(u * Math.PI) });
  g.c(1);
  if (o.ribs !== false) {
    g.m(o.rib || 'trim');
    const k = Math.max(1, Math.round(L / (o.bay || 4))), rw = o.rw || 0.3;
    for (let i = o.ends ? 0 : 1; i <= (o.ends ? k : k - 1); i++) { const a = clamp((L * i) / k, rw / 2, L - rw / 2); g.rib(curve(n, (t) => { const c = (t * 2 - 1) * 0.995; return P(a, c, ys + rise * f(c) + 0.02); }), rw, rw * 0.8, o.prof || 'rib'); }
  }
  if (o.caps !== false) { // lunettes
    g.m(o.capMat || o.web || 'vault');
    for (const [a, s] of [[0, 1], [L, -1]]) {
      const nrm = alongX ? [s, 0, 0] : [0, 0, s], c0 = P(a, 0, ys);
      for (let i = 0; i < n; i++) { const c1 = (i / n) * 2 - 1, c2 = ((i + 1) / n) * 2 - 1; g.face(c0, P(a, c1, ys + rise * f(c1)), P(a, c2, ys + rise * f(c2)), null, nrm); }
    }
  }
  return (x, z) => { const c = alongX ? (z - (z0 + z1) / 2) / (S / 2) : (x - (x0 + x1) / 2) / (S / 2); return ys + rise * f(clamp(c, -1, 1)); };
}

/** Ribbed dome over a circle. */
export function dome(g, cx, cz, r, ys, rise, o = {}) {
  const f = archFn(o.pointed ?? 0.3), n = o.n || 12, seg = g.seg(o.seg || 32, 12), k = g.seg(8, 4);
  const H = (t) => ys + rise * f(t);
  g.m(o.web || 'vault'); if (o.tint) g.c(o.tint);
  const prof = curve(k, (t) => { const q = 1 - t; return [Math.max(0, r * q), H(q)]; });
  g.lathe(prof, { x: cx, z: cz, seg, inward: true, smooth: true, ao: (t) => 0.7 + 0.3 * t });
  g.c(1);
  if (o.ribs !== false) {
    g.m(o.rib || 'trim'); const rw = o.rw || clamp(r * 0.035, 0.14, 0.4);
    for (let i = 0; i < n; i++) { const a = (i / n) * TAU + (o.phase || 0); g.rib(curve(k, (t) => { const q = 1 - t * 0.94; return [cx + Math.cos(a) * r * q, H(q) + 0.02, cz + Math.sin(a) * r * q]; }), rw, rw); }
    if (o.ring) g.torus(cx, H(0.55) - rw * 0.4, cz, r * 0.55, rw * 0.45, seg, 5);
    g.lathe([[0, -rw * 2], [rw, -rw * 1.5], [rw * 2.2, -rw * 0.3], [rw * 2, 0.1]], { x: cx, y: H(0) - rw * 0.3, z: cz, seg: 10 });
  }
  return (x, z) => H(Math.min(1, Math.hypot(x - cx, z - cz) / r));
}

/** Timber ceiling: main beams across the short span, joists between. */
export function beamCeiling(g, x0, z0, x1, z1, y, o = {}) {
  const alongX = x1 - x0 >= z1 - z0, L = alongX ? x1 - x0 : z1 - z0, S = alongX ? z1 - z0 : x1 - x0;
  const B = (a0, c0, a1, c1, ya, yb, r) => (alongX ? g.bmm(x0 + a0, ya, z0 + c0, x0 + a1, yb, z0 + c1, r) : g.bmm(x0 + c0, ya, z0 + a0, x0 + c1, yb, z0 + a1, r));
  if (o.boards !== false) { g.m(o.boards || 'planks_dark'); g.ao(0.7); g.hrect(x0, z0, x1, z1, y, false); g.ao(1); }
  g.m(o.mat || 'oak_dark');
  const n = Math.max(1, Math.round(L / (o.bay || 3.6))), bw = o.bw || clamp(S * 0.035, 0.22, 0.45), bd = bw * 1.25;
  const pos = [];
  for (let i = 1; i < n; i++) {
    const a = (L * i) / n; pos.push(a);
    g.jit(0.15); B(a - bw / 2, 0, a + bw / 2, S, y - bd, y, 0.03);
    if (o.braces !== false && g.lod === 0 && S > 4) for (const s of [0, 1]) {
      const P = (c, yy) => (alongX ? [x0 + a, yy, s ? z1 - c : z0 + c] : [s ? x1 - c : x0 + c, yy, z0 + a]);
      const k = Math.min(1.3, S * 0.14);
      g.sweep(curve(5, (t) => P(0.05 + k * (1 - Math.cos(t * 1.57)), y - bd - k + k * Math.sin(t * 1.57) + 0.02)), [[-bw * 0.35, -0.09], [bw * 0.35, -0.09], [bw * 0.35, 0.09], [-bw * 0.35, 0.09]], { closed: true, side: alongX ? [1, 0, 0] : [0, 0, 1] });
    }
  }
  if (g.lod < 2) { const m = Math.floor(S / (o.joist || 0.9)); for (let j = 1; j < m; j++) { const c = (S * j) / m; g.jit(0.2, 0.85); if (alongX) g.bx(x0, y - 0.16, z0 + c - 0.07, x1, y, z0 + c + 0.07, 'YxX'); else g.bx(x0 + c - 0.07, y - 0.16, z0, x0 + c + 0.07, y, z1, 'YzZ'); } }
  g.c(1);
  return pos.map((a) => (alongX ? x0 + a : z0 + a));
}

/** Coffered ceiling. */
export function cofferCeiling(g, x0, z0, x1, z1, y, o = {}) {
  const w = x1 - x0, d = z1 - z0, nx = Math.max(1, Math.round(w / (o.cell || 2.2))), nz = Math.max(1, Math.round(d / (o.cell || 2.2))), dep = o.depth || 0.3, bw = 0.14;
  g.m(o.panel || 'panel_dark').ao(0.65); g.hrect(x0, z0, x1, z1, y, false); g.ao(1);
  g.m(o.mat || 'oak_dark');
  for (let i = 0; i <= nx; i++) { const x = x0 + (w * i) / nx; g.bmm(Math.max(x0, x - bw), y - dep, z0, Math.min(x1, x + bw), y, z1, 0.025); }
  for (let j = 0; j <= nz; j++) { const z = z0 + (d * j) / nz; g.bmm(x0, y - dep + 0.01, Math.max(z0, z - bw), x1, y, Math.min(z1, z + bw), 0.025); }
  if (g.lod === 0) { g.m(o.boss || 'gold').c(0.7); for (let i = 1; i < nx; i++) for (let j = 1; j < nz; j++) g.lathe([[0, -0.1], [0.08, -0.06], [0.11, 0]], { x: x0 + (w * i) / nx, y: y - dep, z: z0 + (d * j) / nz, seg: 6 }); g.c(1); }
}

/** Balustrade along a 3D polyline (points on the walking surface). style: stone|gothic|wood|iron */
export function balustrade(g, path, o = {}) {
  const h = o.h || 1.0, style = o.style || 'stone';
  let total = 0; const acc = [0]; for (let i = 1; i < path.length; i++) { total += v3.dist(path[i - 1], path[i]); acc.push(total); }
  if (total < 0.2) return;
  const at = (s) => { let i = 1; while (i < path.length - 1 && acc[i] < s) i++; const t = clamp((s - acc[i - 1]) / Math.max(1e-6, acc[i] - acc[i - 1]), 0, 1); return v3.lerp(path[i - 1], path[i], t); };
  const up = (dy) => path.map((p) => [p[0], p[1] + dy, p[2]]);
  const mat = o.mat || (style === 'wood' ? 'oak_dark' : style === 'iron' ? 'iron' : 'trim');
  g.m(mat);
  if (style === 'iron') {
    g.sweep(up(h), scaleProf('rail', 0.07, 0.05, 0, -0.03), { closed: true, caps: true });
    g.sweep(up(0.12), scaleProf('rail', 0.04, 0.04), { closed: true });
    const n = Math.max(1, Math.round(total / (g.lod ? 0.4 : 0.16)));
    for (let i = 0; i <= n; i++) { const p = at((total * i) / n); g.bx(p[0] - 0.012, p[1], p[2] - 0.012, p[0] + 0.012, p[1] + h, p[2] + 0.012, 'yY'); }
    return;
  }
  const wood = style === 'wood', rw = wood ? 0.1 : o.rw || 0.24, sp = o.spacing || (wood ? 0.16 : 0.34);
  g.sweep(up(h - rw * 0.6), scaleProf('rail', rw, rw * 0.65), { closed: true, caps: true });
  if (!wood) g.sweep(up(0), [[-rw * 0.5, 0], [rw * 0.5, 0], [rw * 0.5, 0.14], [rw * 0.35, 0.18], [-rw * 0.35, 0.18], [-rw * 0.5, 0.14]], { closed: true, caps: true });
  else g.sweep(up(0.06), scaleProf('rail', 0.08, 0.08), { closed: true });
  const n = Math.max(1, Math.round(total / (g.lod ? sp * 2 : sp))), b0 = wood ? 0.12 : 0.18, bh = h - rw * 0.6 - b0, r = wood ? 0.022 : rw * 0.3;
  const prof = wood ? [[r * 1.3, 0], [r * 1.3, bh * 0.15], [r * 0.8, bh * 0.2], [r * 1.4, bh * 0.4], [r * 0.7, bh * 0.8], [r * 1.2, bh]] : [[r * 1.3, 0], [r * 1.3, bh * 0.1], [r * 0.9, bh * 0.16], [r * 1.35, bh * 0.38], [r * 0.6, bh * 0.78], [r * 0.9, bh * 0.86], [r * 1.3, bh * 0.92], [r * 1.3, bh]];
  for (let i = 0; i < n; i++) {
    const p = at((total * (i + 0.5)) / n);
    if (g.lod > 0 || o.cheap) g.bx(p[0] - r, p[1] + b0 - 0.05, p[2] - r, p[0] + r, p[1] + b0 + bh + 0.03, p[2] + r, 'yY');
    else g.lathe(prof, { x: p[0], y: p[1] + b0 - 0.02, z: p[2], seg: wood ? 6 : 8 });
  }
  if (o.posts !== false) {
    const k = Math.max(1, Math.round(total / (o.postEvery || 3.5))), pw = wood ? 0.14 : rw * 1.5;
    for (let i = 0; i <= k; i++) { const p = at((total * i) / k); g.blk(p[0], p[1] - 0.1, p[2], pw, h + 0.2, pw, 0.02); g.blk(p[0], p[1] + h + 0.1, p[2], pw * 1.25, 0.07, pw * 1.25, 0.015); if (o.finial !== false) g.ball(p[0], p[1] + h + 0.17 + pw * 0.4, p[2], pw * 0.45, 8); }
  }
}

/**
 * Straight flight of steps from a (bottom centre) to b (top centre). o: {mat, solid (fill to floor), thick, wood, worn, sides}
 * Returns {n, rise, run}.
 */
export function steps(g, a, b, w, o = {}) {
  const dx = b[0] - a[0], dz = b[2] - a[2], L = Math.hypot(dx, dz), H = b[1] - a[1];
  const n = Math.max(1, Math.round(H / (o.rise || 0.18))), rise = H / n, run = L / n, yaw = Math.atan2(dx, dz);
  const wood = !!o.wood, hw = w / 2;
  g.m(o.mat || (wood ? 'oak' : 'trim'));
  g.in(a[0], a[1], a[2], yaw, () => {
    for (let i = 0; i < n; i++) {
      const y = (i + 1) * rise, z0 = i * run, z1 = z0 + run;
      // the walking ramp passes through mid-tread; shift treads half a riser down visually? keep nosing on the ramp line
      const top = y - rise * 0.5 + rise * 0.5 * (i === n - 1 ? 1 : 0.6);
      g.jit(o.jit ?? 0.12);
      if (wood) {
        g.bmm(-hw, top - 0.05, z0 - 0.03, hw, top, z1 + 0.01, 0.012);
        if (!o.open) { g.ao(0.7); g.vrect(-hw, top - rise, hw, top - 0.05, z0 + 0.01, -1); g.ao(1); }
      } else if (g.lod > 0) {
        g.bx(-hw, top - rise - (o.solid ? top : 0.1), z0, hw, top, z1, 'yZ');
      } else {
        const nose = 0.025, sag = o.worn === false ? 0 : 0.018;
        // tread with a worn dip in the middle
        const xs = [-hw, -hw * 0.45, 0, hw * 0.45, hw], dip = (x) => -sag * Math.max(0, 1 - (x / (hw * 0.7)) ** 2);
        for (let k = 0; k < 4; k++) {
          const xa = xs[k], xb = xs[k + 1], ya = top + dip(xa), yb = top + dip(xb);
          g.wear(k === 1 || k === 2 ? 0.5 : 0.15);
          g.face([xa, ya, z0 + nose], [xb, yb, z0 + nose], [xb, top, z1 + 0.02], [xa, top, z1 + 0.02], [0, 1, 0]);
          g.face([xa, ya - nose, z0], [xb, yb - nose, z0], [xb, yb, z0 + nose], [xa, ya, z0 + nose], [0, 0.707, -0.707]);
          g.wear(0);
          const q = g.vcount; g.face([xa, top - rise - 0.08, z0 + 0.012], [xb, top - rise - 0.08, z0 + 0.012], [xb, yb - nose, z0], [xa, ya - nose, z0], [0, 0, -1]);
          g.vao(q, 0.6); g.vao(q + 1, 0.6);
        }
        if (o.sides !== false) for (const s of [-1, 1]) { const lo = o.solid ? 0 : top - rise - 0.1; g.face([s * hw, lo, z0], [s * hw, lo, z1], [s * hw, top, z1], [s * hw, top, z0], [s, 0, 0]); }
      }
    }
    g.c(1);
    if (wood) { for (const s of [-1, 1]) g.bar([s * (hw + 0.03), -0.05, 0], [s * (hw + 0.03), H - 0.05, L], 0.07, 0.32, 0.01); }
    else if (!o.solid) {
      const th = o.thick || 0.35; if (o.soffit) g.m(o.soffit);
      g.face([-hw, -th, 0], [hw, -th, 0], [hw, H - th, L], [-hw, H - th, L], v3.norm([0, -L, H]));
      for (const s of [-1, 1]) g.face([s * hw, -th, 0], [s * hw, H - th, L], [s * hw, H - 0.05, L], [s * hw, -0.05, 0], [s, 0, 0]);
    } else g.face([-hw, 0, L], [hw, 0, L], [hw, H, L], [-hw, H, L], [0, 0, 1]);
  });
  return { n, rise, run };
}

/** Simple tracery inside an opening in local XY (origin bottom centre). */
export function tracery(g, shape, w, h, z, o = {}) {
  const t = o.t || clamp(w * 0.035, 0.05, 0.14), d = t * 1.6;
  if (shape === 'circle' || shape === 'oculus' || shape === 'rose') { g.bb(0, h / 2, z, t, h, d, 0.01); g.bb(0, h / 2, z, w, t, d, 0.01); return; }
  const pts = o.pts || opening(shape, w, h, 8);
  const topAt = (x) => { let y = 0; for (let i = 0; i < pts.length - 1; i++) { const a = pts[i], b = pts[i + 1]; if ((a[0] - x) * (b[0] - x) <= 0 && a[0] !== b[0]) y = Math.max(y, lerp(a[1], b[1], (x - a[0]) / (b[0] - a[0]))); } return y; };
  const spring = pts.length > 4 ? pts[1][1] : h;
  const n = o.lights || (w < 1.5 ? 1 : w < 2.8 ? 2 : w < 4.2 ? 3 : 4);
  if (shape === 'mullion' || shape === 'flat' || shape === 'rect') {
    const m = Math.max(1, Math.round(w / 0.8));
    for (let i = 1; i < m; i++) g.bb(-w / 2 + (w * i) / m, h / 2, z, t, h, d, 0.01);
    g.bb(0, h * 0.62, z, w, t, d, 0.01); return;
  }
  for (let i = 1; i < n; i++) { const x = -w / 2 + (w * i) / n, top = n > 1 && shape !== 'tudor' ? spring + 0.05 : topAt(x); g.bb(x, top / 2, z, t, top, d, 0.012); }
  if (n > 1 && shape !== 'tudor') {
    const lw = w / n;
    for (let i = 0; i < n; i++) { const sub = shift(archPts(shape === 'round' ? 'round' : 'gothic', lw, lw * 0.9, 5, { sill: false }), -w / 2 + lw * (i + 0.5), spring - lw * 0.1); g.sweep(sub.map((p) => [p[0], Math.min(p[1], topAt(clamp(p[0], -w / 2 + 0.01, w / 2 - 0.01))), z]), [[-d / 2, -t / 2], [d / 2, -t / 2], [d / 2, t / 2], [-d / 2, t / 2]], { closed: true, side: [0, 0, 1] }); }
    const ry = spring + lw * 0.75, rr = Math.min((h - ry) * 0.42, w * 0.2);
    if (rr > 0.15) g.in(0, ry + rr * 0.9, z, [Math.PI / 2, 0, 0], () => g.torus(0, 0, 0, rr, t * 0.55, 16, 4));
  } else if (n > 1) for (let i = 0; i < n; i++) { const lw = w / n, sub = shift(archPts('tudor', lw, lw * 0.5, 4, { sill: false }), -w / 2 + lw * (i + 0.5), spring - lw * 0.3); g.sweep(sub.map((p) => [p[0], p[1], z]), [[-d / 2, -t / 2], [d / 2, -t / 2], [d / 2, t / 2], [-d / 2, t / 2]], { closed: true, side: [0, 0, 1] }); }
  const tr = o.transoms ?? (h > 5 ? Math.floor(spring / 2.6) : 0);
  for (let i = 1; i <= tr; i++) g.bb(0, (spring * i) / (tr + 1), z, w, t, d, 0.01);
}

/** Blind arcade on a wall between x0 and x1. */
export function blindArcade(g, x0, x1, y0, h, o = {}) {
  const n = Math.max(1, Math.round((x1 - x0) / (o.pitch || 1.1))), w = (x1 - x0) / n, d = o.depth || 0.12;
  for (let i = 0; i < n; i++) {
    const cx = x0 + w * (i + 0.5), pts = shift(opening(o.shape || 'gothic', w - 0.16, h, 5), cx, y0);
    g.m(o.mat || 'trim'); g.wallHole(cx - w / 2, cx + w / 2, y0, y0 + h + 0.12, pts, d, { depth: d, aoIn: 0.6 });
    if (g.lod === 0) g.archMould(pts, 'archivoltS', 0.07, 0.05, d);
    if (o.back) { g.m(o.back).ao(0.75); g.fill(pts, 0.01); g.ao(1); }
  }
  g.m(o.mat || 'trim'); g.mould(x0, x1, y0 + h + 0.12, 'string', d + 0.06, 0.14);
}
export { archPts, archHalf, archFn, offset2, PROFILES, scaleProf };
