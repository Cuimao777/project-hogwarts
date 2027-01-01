// Parametric architectural kit. All functions draw into a Geo `g` in its current frame and honour g.lod.
// Materials: pass names, or use the '$wall' '$trim' '$roof' '$accent' slots for instanced parts.
import { TAU, lerp, clamp, hash, Geo } from '../core/geo.js';
import { leafCrocket, leafFinial, leafBoss, leafCapital, corbelFoot, blindPanel } from './ornament.js';
export { corbelFoot, blindPanel };
import { opening, PROF, surroundProfile, hoodProfile, spandrels, bar, arc, circle, curve, foil, offsetPath } from './arch.js';

const seg = (g, a, b, c) => (g.lod === 0 ? a : g.lod === 1 ? b : c);

// ------------------------------------------------------------------ small ornaments
/** Hooked leaf crocket at origin, growing toward +Z and up. */
export function crocket(g, s = 0.25) {
  if (g.lod >= 2) return;
  if (g.lod === 1) { g.taper(0, s * 0.2, -s * 0.1, s * 0.75, s * 0.3, s * 0.4, s * 0.25, s * 0.2, s * 0.45); return; }
  leafCrocket(g, s, s > 0.24);
}
/** Crockets spaced along a 3D edge a->b, leaning outward along `out` (horizontal dir). */
export function crocketRun(g, a, b, out, spacing = 0.6, s = 0.25) {
  if (g.lod >= 2) return;
  const L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), n = Math.max(1, Math.floor(L / (spacing * (g.lod ? 1.8 : 1))));
  const yaw = Math.atan2(out[0], out[2] ?? out[1]);
  // lean with the edge so leaves grow out of the slope
  const up = b[1] >= a[1] ? 1 : -1, e = [(b[0] - a[0]) * up / (L || 1), Math.abs(b[1] - a[1]) / (L || 1), (b[2] - a[2]) * up / (L || 1)];
  const o = [Math.sin(yaw), 0, Math.cos(yaw)];
  let Y = [e[0] * 0.6, e[1] * 0.6 + 0.4, e[2] * 0.6]; let l = Math.hypot(...Y); Y = Y.map((v) => v / l);
  const dd = o[0] * Y[0] + o[2] * Y[2]; let Z = [o[0] - Y[0] * dd, -Y[1] * dd, o[2] - Y[2] * dd]; l = Math.hypot(...Z) || 1; Z = Z.map((v) => v / l);
  const X = [Y[1] * Z[2] - Y[2] * Z[1], Y[2] * Z[0] - Y[0] * Z[2], Y[0] * Z[1] - Y[1] * Z[0]];
  const fine = s > 0.3 && n <= 12;
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n, k = s * (g.lod ? 1.3 : 1) * (1 - 0.25 * (up > 0 ? t : 1 - t));
    g.frame([lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)], X, Y, Z);
    if (g.lod === 0) leafCrocket(g, k, fine); else crocket(g, k);
    g.pop();
  }
}
/** Carved stone finial (bunch of leaves). */
export function stoneFinial(g, x, y, z, s = 0.5) {
  if (g.lod >= 2) { g.cone(x, y, z, s * 0.3, s * 1.6, 4); return; }
  if (g.lod === 0) { leafFinial(g, x, y, z, s); return; }
  g.lathe([[s * 0.22, 0], [s * 0.16, s * 0.6], [s * 0.45, s * 1.0], [s * 0.14, s * 1.2], [0, s * 1.9]], { x, y, z, seg: 4 });
}
/** Metal finial: spike with knops. */
export function finial(g, x, y, z, s = 1, mat = 'leadwork', knob = 'gilt') {
  const n = seg(g, 8, 6, 4);
  g.mat(mat);
  if (g.lod >= 2) { g.cone(x, y - 0.3 * s, z, 0.16 * s, 3.4 * s, 4); return; }
  g.lathe([[0.22 * s, -0.4 * s], [0.2 * s, 0], [0.1 * s, 0.5 * s], [0.07 * s, 1.0 * s], [0.16 * s, 1.1 * s], [0.06 * s, 1.25 * s], [0.04 * s, 2.6 * s], [0, 3.4 * s]], { x, y, z, seg: n });
  g.mat(knob).ball(x, y + 1.7 * s, z, 0.2 * s, n);
  if (g.lod === 0) { g.ball(x, y + 2.4 * s, z, 0.1 * s, 6); for (let i = 0; i < 4; i++) { const a = i * TAU / 4; g.beam([x, y + 2.1 * s, z], [x + Math.cos(a) * 0.35 * s, y + 2.25 * s, z + Math.sin(a) * 0.35 * s], 0.03 * s); } }
}
/** Carved boss / label stop. */
export function boss(g, x, y, z, s = 0.15) {
  if (g.lod >= 1) { if (g.lod === 1) g.box(x - s * 0.7, y - s * 0.7, z - 0.05, x + s * 0.7, y + s * 0.7, z + s * 0.8, 'z'); return; }
  leafBoss(g, x, y, z, s);
}
/** Engaged shaft with base and capital. */
export function shaft(g, x, y0, y1, z, r = 0.1, cap = 'leaf', capMat) {
  const n = seg(g, 8, 6, 4), m = g.m;
  if (g.lod >= 2) return;
  g.cyl(x, y0, z, r, r, y1 - y0, n, { top: false });
  if (capMat) g.mat(capMat);
  const c = r * 2.2;
  if (g.lod === 0) {
    g.lathe([[r * 1.6, 0], [r * 1.6, r * 0.5], [r * 1.3, r * 0.8], [r * 1.4, r * 1.1], [r, r * 1.6]], { x, y: y0, z, seg: n });
    if (cap === 'cushion') { g.lathe([[r, -c], [r * 1.25, -c * 0.95], [r * 1.1, -c * 0.85], [r * 1.7, -c * 0.3]], { x, y: y1, z, seg: n }); g.block(x, y1 - c * 0.35, z, r * 3.6, c * 0.35, r * 3.6); }
    else if (cap === 'leaf' && r >= 0.1) leafCapital(g, x, y1, z, r);
    else g.lathe([[r, -c], [r * 1.3, -c * 0.95], [r * 1.05, -c * 0.85], [r * 1.5, -c * 0.3], [r * 1.9, -c * 0.2], [r * 1.9, 0], [0, 0]], { x, y: y1, z, seg: n });
  } else g.cyl(x, y1 - c, z, r, r * 1.8, c, n);
  g.mat(m);
}

// ------------------------------------------------------------------ pinnacles
/** Gothic pinnacle with base at origin. w = shaft width, h = total height. */
export function pinnacle(g, w, h, kind = 'crocketed', mat = '$trim') {
  g.mat(mat);
  const hw = w / 2;
  if (kind === 'stout') {
    const sh = h * 0.55;
    g.cyl(0, 0, 0, hw, hw, sh, 8, { flat: true, top: false, a0: TAU / 16 });
    g.cyl(0, sh - w * 0.15, 0, hw * 1.05, hw * 1.2, w * 0.2, 8, { flat: true, a0: TAU / 16, top: false });
    g.lathe([[hw * 1.2, sh], [hw * 1.15, sh + w * 0.1], [0, h]], { seg: 8, flat: true, a0: TAU / 16 });
    if (g.lod < 2) g.ball(0, h, 0, w * 0.14, 6);
    return;
  }
  const needle = kind === 'needle', sh = h * (needle ? 0.36 : 0.4), sp = h - sh;
  if (g.lod >= 2) { g.box(-hw, 0, -hw, hw, sh, hw, 'yY'); g.taper(0, 0, sh, h, w * 1.1, w * 1.1, 0, 0); return; }
  g.cbox(-hw * 1.12, 0, -hw * 1.12, hw * 1.12, w * 0.25, hw * 1.12, w * 0.04, 'yY');
  g.taper(0, 0, w * 0.25, w * 0.4, w * 1.12, w * 1.12, w, w, 0, 0, '');
  g.box(-hw, w * 0.4, -hw, hw, sh, hw, 'yY');
  // gablets on four faces
  const gh = w * (needle ? 1.3 : 1.15);
  for (let i = 0; i < 4; i++) {
    g.at(0, 0, 0, (i * TAU) / 4);
    const y0 = sh - w * 0.5, zf = hw;
    g.slab([[-hw, y0], [hw, y0], [hw, sh], [0, sh + gh], [-hw, sh]], hw * 0.6, zf, { back: true, front: false }); g.triangle([-hw, sh, zf], [hw, sh, zf], [0, sh + gh, zf]);
    if (g.lod === 0) {
      // raking coping
      g.sweep([[-hw, sh], [0, sh + gh], [hw, sh]], [[-w * 0.05, zf - w * 0.02, 0.7], [-w * 0.04, zf + w * 0.06], [w * 0.03, zf + w * 0.06], [w * 0.05, hw * 0.6]]);
      const top = sh + gh * 0.42, ph = Math.min(top - w * 0.6, w * 2.4);
      if (needle) { const op = opening('lancet', w * 0.42, ph, 3); g.at(0, top - ph, zf); blindPanel(g, op, { k: w * 0.05, cusp: true }); g.pop(); }
      else {
        for (const s of [-1, 1]) { const op = opening('lancet', w * 0.26, ph - w * 0.3, 3); g.at(s * w * 0.18, top - ph, zf); blindPanel(g, op, { k: w * 0.035, cusp: true }); g.pop(); }
        g.at(0, top - w * 0.12, zf); g.ao(0.7).disc(0, 0, 0.004, w * 0.11, 12).ao(1); g.sweep(circle(0, 0, w * 0.11, 12), [[0, 0, 0.7], [w * 0.02, w * 0.04], [w * 0.05, 0]], { closed: true }); g.pop();
        for (const s of [-1, 1]) crocketRun(g, [s * hw * 0.7, sh + gh * 0.35, hw * 0.85], [s * hw * 0.4, sh + gh * 0.65, hw * 0.85], [s, 0, 0.35], w * 0.6, w * 0.18);
      }
    }
    g.pop();
  }
  // angle shafts
  if (g.lod === 0) for (const sx of [-1, 1]) for (const sz of [-1, 1]) { g.cyl(sx * hw, w * 0.3, sz * hw, w * 0.08, w * 0.08, sh - w * 0.3, 6, { top: false }); if (!needle) g.cone(sx * hw, sh, sz * hw, w * 0.1, w * 0.5, 6); }
  // spirelet
  const r = hw * 1.0;
  g.lathe([[r, sh], [r * 0.92, sh + sp * 0.08], [r * 0.12, h - sp * 0.12], [0, h - sp * 0.06]], { seg: 8, flat: true, a0: TAU / 16 });
  if (!needle) for (let i = 0; i < 8; i += 2) { const a = TAU / 16 + (i * TAU) / 8, dx = Math.sin(a), dz = Math.cos(a), R = (t) => r * lerp(0.92, 0.12, (t - 0.08) / 0.8) * 0.95; crocketRun(g, [dx * R(0.3), sh + sp * 0.3, dz * R(0.3)], [dx * R(0.82), sh + sp * 0.82, dz * R(0.82)], [dx, 0, dz], Math.max(0.3, w * 0.45), w * 0.24); }
  stoneFinial(g, 0, h - sp * 0.14, 0, w * 0.4);
}

// ------------------------------------------------------------------ buttresses
/**
 * Wall buttress in wall frame at x=0, base y=0, projecting +Z.
 * o: {w, d, h, stages, kind, wall, trim, top:'slope'|'flat'|'gable', drop}
 * Returns {y, z} of the top (for a pinnacle).
 */
export function buttress(g, o) {
  const { w = 1.2, d = 1.6, h = 20, kind = 'stepped', wall = '$wall', trim = '$trim', drop = 0 } = o;
  const n = o.stages || clamp(Math.round(h / 9), 1, 4);
  if (kind === 'pilaster') {
    const dd = Math.min(d, 0.4);
    g.mat(wall).box(-w / 2, -drop, -0.3, w / 2, h - 0.6, dd, 'zyY');
    g.mat(trim).slabX([[-0.1, h - 0.6], [dd, h - 0.6], [-0.1, h]], -w / 2, w / 2);
    if (g.lod < 2) g.mould(-w / 2 - 0.0, w / 2, [[dd + 0.2, -drop], [dd + 0.2, 0.8], [dd - 0.02, 1.1]]);
    return { y: h, z: 0 };
  }
  if (kind === 'raking') {
    g.mat(wall);
    const yb = Math.min(0, -drop), knee = Math.min(3, h * 0.15), mid = h * 0.55, dm = lerp(d, 0.3, 0.5);
    const S = (ya, yc, wa, da, wc, dc) => g.taper(0, (da - 0.6) / 2, ya, yc, wa, da + 0.6, wc, dc + 0.6, (dc - da) / 2, 0, '');
    S(yb, knee, w * 1.4, d, w * 1.35, d * 0.95);
    S(knee, knee + 1.2, w * 1.35, d * 0.95, w * 1.3, d * 0.85);
    S(knee + 1.2, mid, w * 1.3, d * 0.85, w * 1.15, dm + 0.5);
    g.mat(trim); S(mid, mid + 0.9, w * 1.15 + 0.1, dm + 0.6, w * 1.12, dm);
    g.mat(wall); S(mid + 0.9, h - 1.5, w * 1.12, dm, w, Math.min(1.4, dm * 0.6));
    g.mat(trim); S(h - 1.5, h, w, Math.min(1.4, dm * 0.6), w, 0.2);
    return { y: h, z: 0.3 };
  }
  let y = -drop, dd = d, ww = w;
  const fr = n === 1 ? [1] : n === 2 ? [0.55, 1] : n === 3 ? [0.42, 0.74, 1] : [0.34, 0.6, 0.82, 1];
  for (let i = 0; i < n; i++) {
    const y1 = h * fr[i], last = i === n - 1;
    const nd = last ? (o.top === 'flat' ? dd : Math.max(0.25, dd * 0.35)) : dd * 0.68;
    const off = Math.min((dd - nd) * 1.3 + 0.1, (y1 - y) * 0.4);
    const yb = y1 - (last && o.top === 'flat' ? 0 : off);
    g.mat(wall).box(-ww / 2, y, -0.4, ww / 2, yb, dd, 'zyY');
    if (i === 0 && g.lod < 2) {
      const gy = o.ground ?? 0, path = [[-ww / 2, -0.1], [-ww / 2, dd], [ww / 2, dd], [ww / 2, -0.1]];
      if (drop > 0.5) g.run(path, [[0.18, -drop], [0.18, gy + 0.6]], { caps: true });
      g.mat(trim).run(path, PROF.plinth(Math.max(Math.min(-0.5, -drop), gy + 0.4), gy + 1.0, 0.18, g.lod));
    }
    if (kind === 'panelled' && g.lod === 0 && yb - Math.max(y, 0) > 3) {
      g.mat(trim); const ph = Math.min(yb - Math.max(y, 0) - 1.2, 5), op = opening('pointed', ww * 0.55, ph, 4);
      g.at(0, yb - ph - 0.5, dd); blindPanel(g, op, { k: 0.07, cusp: true }); g.pop();
    }
    if (kind === 'gabled' && !last && g.lod < 2) {
      g.mat(trim); const gh = ww * 0.8;
      g.slab([[-ww / 2 - 0.04, yb - 0.3], [ww / 2 + 0.04, yb - 0.3], [ww / 2 + 0.04, yb], [0, yb + gh], [-ww / 2 - 0.04, yb]], nd - 0.1, dd + 0.04);
    }
    g.mat(trim);
    if (last && o.top === 'flat') { g.run([[-ww / 2, -0.2], [-ww / 2, dd], [ww / 2, dd], [ww / 2, -0.2]], PROF.cornice(y1, 0.14, g.lod, -0.1)); g.floor(-ww / 2, -0.4, ww / 2, dd, y1); return { y: y1, z: dd / 2, w: ww }; }
    if (last && o.top === 'gable') {
      const gh = ww * 0.9; g.slab([[-ww / 2 - 0.05, yb], [ww / 2 + 0.05, yb], [0, yb + gh]], -0.3, dd + 0.05);
      return { y: yb + gh * 0.5, z: dd * 0.5, w: ww };
    }
    // weathered offset
    const e = g.lod < 2 ? 0.05 : 0;
    if (e) g.box(-ww / 2 - e, yb - 0.12, -0.3, ww / 2 + e, yb, dd + e, 'zY');
    g.slabX([[-0.3, yb], [dd + e, yb], [last ? -0.1 : nd, y1], [-0.3, y1]], -ww / 2 - e, ww / 2 + e);
    y = y1 - 0.05; dd = nd; ww *= 0.92;
  }
  return { y: h, z: 0.2, w: ww };
}

/**
 * Flying buttress in wall frame: flyer springs from a pier at z=span, y=y0 up to the wall at y=y1.
 * o: {span, y0, y1, t (thickness), pierW, pierD, base, tiers, wall, trim, pierced}
 * Returns pier top {y,z,w}.
 */
export function flyingButtress(g, o) {
  const { span = 6, y0 = 14, y1 = 22, t = 0.7, pierW = 1.6, pierD = 2.6, base = -2, wall = '$wall', trim = '$trim', tiers = 1, gap = 7 } = o;
  const pz = span, top = y0 + (o.rise ?? 2.5);
  // pier
  g.at(0, 0, pz - pierD / 2);
  g.mat(wall).box(-pierW / 2, base, 0, pierW / 2, top, pierD, 'yY');
  g.mat(trim);
  if (g.lod < 2) {
    const ring = [[-pierW / 2, pierD], [pierW / 2, pierD], [pierW / 2, 0], [-pierW / 2, 0]], py = Math.max(base + 1, (o.ground ?? 0) + 1.2);
    if (py - base > 2) { g.mat(wall).run(ring, [[0.25, base], [0.25, py - 0.5]], { closed: true }); g.mat(trim); }
    g.run(ring, PROF.plinth(Math.max(base, py - 0.7), py, 0.25, g.lod), { closed: true });
    g.run([[-pierW / 2, pierD], [pierW / 2, pierD], [pierW / 2, 0], [-pierW / 2, 0]], PROF.string(y0 - 3.2, 0.14, g.lod), { closed: true });
  }
  // outer stepped set-off
  g.mat(wall).box(-pierW * 0.42, base, pierD - 0.1, pierW * 0.42, y0 * 0.55, pierD + 1.0, 'zyY');
  g.mat(trim).slabX([[pierD - 0.1, y0 * 0.55], [pierD + 1.05, y0 * 0.55], [pierD - 0.1, y0 * 0.55 + 1.6]], -pierW * 0.42 - 0.04, pierW * 0.42 + 0.04);
  if (g.lod === 0 && o.niche !== false) {
    const op = opening('pointed', pierW * 0.55, 3.2, 4); g.at(0, y0 * 0.55 + 2.2, pierD);
    if (y0 * 0.55 + 5.6 < y0 - 3.4) blindPanel(g, op, { k: 0.08, cusp: true });
    g.pop();
  }
  g.mat(trim).run([[-pierW / 2, pierD], [pierW / 2, pierD], [pierW / 2, 0], [-pierW / 2, 0]], PROF.cornice(top, 0.16, g.lod, -0.1), { closed: true });
  g.floor(-pierW / 2, 0, pierW / 2, pierD, top);
  g.pop();
  for (let k = 0; k < tiers; k++) flyer(g, pz - pierD / 2 + 0.1, y0 - k * gap, 0, y1 - k * gap * 1.05, t, o);
  return { y: top, z: pz, w: Math.min(pierW, pierD) };
}
/** Single flyer from (zA,yA) low/outer to (zB,yB) high/inner. yA,yB are top-of-coping heights. */
export function flyer(g, zA, yA, zB, yB, t = 0.7, o = {}) {
  const { wall = '$wall', trim = '$trim' } = o, n = seg(g, 12, 7, 4);
  const L = zA - zB, depthTop = o.depth ?? 0.7, springDrop = o.drop ?? Math.min(L * 0.55, 4);
  // intrados: quarter ellipse from (zA, yA-depthTop-springDrop) to (zB, yB-depthTop-0.5)
  const ya = yA - depthTop - springDrop, yb = yB - depthTop - 0.4;
  const intr = [];
  for (let i = 0; i <= n; i++) { const a = (i / n) * Math.PI / 2; intr.push([zA - L * (1 - Math.cos(a)), ya + (yb - ya) * Math.sin(a)]); }
  const topAt = (z) => lerp(yA, yB, (zA - z) / L);
  if (o.pierced && g.lod < 2 && L > 4) {
    // separate arch rib and raking strut with open tracery between
    const rib = intr.map((p, i) => [p[0], p[1] + 0.55]);
    g.mat(wall).slabX([...intr, ...rib.reverse()], -t / 2, t / 2);
    g.slabX([[zA, yA - depthTop], [zB - 0.3, yB - depthTop], [zB - 0.3, yB], [zA, yA]], -t / 2, t / 2);
    g.mat(trim);
    const k = Math.floor(L / 1.1);
    for (let i = 1; i < k; i++) { const f = i / k, a = Math.acos(1 - f), z = zA - L * f, lo = ya + (yb - ya) * Math.sin(a) + 0.5, hi = topAt(z) - depthTop; if (hi - lo > 0.3) g.box(-t * 0.25, lo - 0.1, z - 0.09, t * 0.25, hi + 0.1, z + 0.09, 'yY'); }
  } else {
    g.mat(wall).slabX([...intr, [zB - 0.3, yb], [zB - 0.3, yB], [zA + 0.2, yA], [zA + 0.2, ya]], -t / 2, t / 2);
  }
  g.mat(trim);
  // coping
  const c = t / 2 + 0.08;
  g.slabX([[zA + 0.2, yA - 0.05], [zB - 0.3, yB - 0.05], [zB - 0.3, yB + 0.18], [zA + 0.2, yA + 0.18]], -c, c);
  if (g.lod === 0) {
    // moulded rib under the intrados
    g.frame([0, 0, 0], [0, 0, -1], [0, 1, 0], [1, 0, 0]);
    const path = intr.map((p) => [-p[0], p[1]]);
    g.sweep(path, [[0.02, t / 2 + 0.04], [-0.12, t * 0.3], [-0.16, 0], [-0.12, -t * 0.3], [0.02, -t / 2 - 0.04]]);
    g.pop();
    if (o.crockets) crocketRun(g, [0, yA + 0.2, zA - 0.5], [0, yB + 0.2, zB + 0.8], [0, 0, 1], 1.0, 0.4);
  }
}

// ------------------------------------------------------------------ parapets, corbels
/** Corbel projecting +Z with its top at y=0. */
export function corbel(g, w = 0.35, out = 0.5, h = 0.9, steps = 3) {
  if (g.lod >= 2) return;
  if (g.lod === 1) { g.slabX([[-0.1, -h], [0.05, -h], [out, -h * 0.25], [out, 0], [-0.1, 0]], -w / 2, w / 2); return; }
  const p = [[-0.1, -h]];
  for (let i = 0; i < steps; i++) {
    const y0 = -h + (h * i) / steps, y1 = -h + (h * (i + 1)) / steps, o0 = (out * i) / steps, o1 = (out * (i + 1)) / steps;
    p.push([o0 + 0.02, y0], [lerp(o0, o1, 0.7), y0 + (y1 - y0) * 0.12], [o1, y0 + (y1 - y0) * 0.45], [o1, y1]);
  }
  p.push([-0.1, 0]);
  g.slabX(p, -w / 2, w / 2);
}

/** One merlon centred at x=0, base y=0, occupying z in [-t,0]. */
export function merlon(g, w = 1.6, h = 1.1, t = 0.55, kind = 'plain', wall = '$wall', trim = '$trim') {
  g.mat(wall);
  if (g.lod >= 2) { g.box(-w / 2, 0, -t, w / 2, h + 0.1, 0, 'y'); return; }
  if (kind === 'pierced' && g.lod === 0) {
    g.box(-w / 2, 0, -t, w / 2, h, 0, 'yY');
    const op = opening('pointed', w * 0.42, h * 0.72, 3); g.at(0, h * 0.12, 0);
    g.ao(0.7).fill(op.path, 0.005).ao(1); g.mat(trim).sweep(op.path, [[0, 0, 0.7], [0.04, 0.05], [0.09, 0]]); g.pop();
  } else {
    g.box(-w / 2, 0, -t, w / 2, h, 0, 'yY');
    if (kind === 'rough' && g.lod === 0 && w > 1.3) { g.mat('dark').rect(-0.05, h * 0.2, 0.05, h * 0.75, 0.006); }
  }
  g.mat(kind === 'rough' ? wall : trim);
  const e = 0.05;
  if (g.lod === 0) { g.box(-w / 2 - e, h, -t - e, w / 2 + e, h + 0.1, e); g.taper(0, -t / 2, h + 0.1, h + 0.2, w + 2 * e, t + 2 * e, w - 0.2, Math.max(0.05, t - 0.3)); }
  else g.box(-w / 2 - e, h, -t - e, w / 2 + e, h + 0.16, e, 'y');
}

/**
 * Crenellated parapet along local X from x0 to x1, outer face at z, walk level y.
 * put(fn) optional instancer for merlons: o.merlon(x,y,z,w)
 */
export function battlement(g, x0, x1, y, z, o = {}) {
  const { t = 0.55, sill = 1.0, mh = 1.1, mw = 1.7, gap = 0.9, wall = '$wall', trim = '$trim', kind = 'plain' } = o;
  const L = x1 - x0; if (L < 0.5) return;
  g.mat(wall).box(x0, y - (o.below ?? 0.3), z - t, x1, y + sill, z, g.lod ? 'y' : 'yY');
  if (g.lod === 0) { g.mat(trim).mould(x0, x1, PROF.coping(y + sill, t, 1), { z }); }
  const n = Math.max(1, Math.round((L + gap) / (mw + gap))), pitch = (L + gap) / n, w = pitch - gap;
  for (let i = 0; i < n; i++) {
    const x = x0 + w / 2 + i * pitch;
    if (o.skip && o.skip(x)) continue;
    if (o.put) o.put(x, y + sill + (g.lod === 0 ? 0.1 : 0.1), z, w);
    else { g.at(x, y + sill + 0.05, z); merlon(g, w, mh, t, kind, wall, trim); g.pop(); }
  }
}

/** Open pierced parapet / balustrade along X. */
export function balustrade(g, x0, x1, y, z, o = {}) {
  const { h = 1.1, t = 0.3, trim = '$trim', kind = 'gothic' } = o, L = x1 - x0; if (L < 0.4) return;
  g.mat(trim);
  g.box(x0, y, z - t - 0.04, x1, y + 0.18, z + 0.04, 'y');
  if (g.lod === 0) g.mould(x0, x1, [[-t - 0.05, y + h - 0.16, 0.7], [0.05, y + h - 0.16, 0.7], [0.07, y + h - 0.08], [0, y + h], [-t, y + h], [-t - 0.07, y + h - 0.08], [-t - 0.05, y + h - 0.16]], { z });
  else g.box(x0, y + h - 0.16, z - t - 0.05, x1, y + h, z + 0.05);
  if (g.lod >= 2) { g.ao(0.8).box(x0, y + 0.18, z - t * 0.6, x1, y + h - 0.16, z - t * 0.4, 'yYxX').ao(1); return; }
  const bay = kind === 'gothic' ? 0.75 : 0.4, n = Math.max(1, Math.round(L / bay)), bw = L / n, ih = h - 0.34;
  for (let i = 0; i <= n; i++) {
    const x = x0 + i * bw, post = i % 4 === 0 || i === n;
    if (kind === 'gothic' || post) g.box(x - (post ? 0.14 : 0.05), y + 0.18, z - t + (post ? -0.03 : 0.04), x + (post ? 0.14 : 0.05), y + h - 0.16 + (post ? 0.3 : 0), z - (post ? -0.03 : 0.04), 'y');
    else if (g.lod === 0) g.lathe([[0.09, 0], [0.1, 0.1], [0.06, 0.18], [0.11, 0.4], [0.05, 0.8], [0.09, 0.9], [0.09, 1]].map((p) => [p[0], p[1] * ih]), { x, y: y + 0.18, z: z - t / 2, seg: 6 });
    else g.box(x - 0.06, y + 0.18, z - t / 2 - 0.06, x + 0.06, y + h - 0.16, z - t / 2 + 0.06, 'yY');
    if (kind === 'gothic' && i < n && g.lod === 0) {
      const op = opening('pointed', bw - 0.1, ih, 3);
      g.at(x + bw / 2, y + 0.18, z - t / 2);
      bar(g, op.head, 0.07, 0.16, 0.08, { lod: 1 });
      g.fill([...op.head.slice(0, 4), [-op.w / 2, ih]], 0.08); g.fill([...op.head.slice(3), [op.w / 2, ih]], 0.08);
      g.fill([...op.head.slice(0, 4), [-op.w / 2, ih]], -0.08, true); g.fill([...op.head.slice(3), [op.w / 2, ih]], -0.08, true);
      g.pop();
    }
  }
}

/** Wrought iron railing along X. */
export function railing(g, x0, x1, y, z, h = 1.1, o = {}) {
  const L = x1 - x0; if (L < 0.2) return;
  g.mat(o.mat || 'iron');
  g.box(x0, y + h - 0.05, z - 0.03, x1, y + h, z + 0.03); g.box(x0, y + 0.1, z - 0.02, x1, y + 0.14, z + 0.02, 'y');
  if (g.lod >= 2) return;
  const sp = g.lod ? 0.45 : 0.15, n = Math.max(1, Math.round(L / sp));
  for (let i = 0; i <= n; i++) {
    const x = x0 + (i / n) * L, post = i % (g.lod ? 4 : 12) === 0, r = post ? 0.04 : g.lod ? 0.03 : 0.012;
    g.box(x - r, y, z - r, x + r, y + h + (post ? 0.15 : o.spikes ? 0.12 : 0), z + r, 'yY');
    if (!g.lod && (post || o.spikes)) g.taper(x, z, y + h + (post ? 0.15 : 0.12), y + h + (post ? 0.35 : 0.24), r * 3, r * 3, 0, 0);
    if (!g.lod && o.ornate && i < n && i % 2 === 0) { g.at(x + L / n, y + h - 0.2, z); g.sweep(circle(0, 0, 0.11, 8), [[-0.01, 0.01], [0.01, 0.01], [0.01, -0.01]], { closed: true }); g.pop(); }
  }
}

/** Machicolation / corbel table under a parapet line. Returns projection. */
export function machicolation(g, x0, x1, y, o = {}) {
  const { out = 0.7, h = 1.6, pitch = 1.0, wall = '$wall', trim = '$trim' } = o, L = x1 - x0;
  if (g.lod >= 2) { g.mat(wall).mould(x0, x1, [[-0.05, y - h, 0.6], [out, y - h * 0.3, 0.8], [out, y]], { caps: true }); return out; }
  const n = Math.max(1, Math.round(L / pitch)), p = L / n;
  g.mat(trim);
  for (let i = 0; i <= n; i++) {
    const x = clamp(x0 + i * p, x0 + 0.2, x1 - 0.2);
    if (o.put) o.put(x, y - 0.35, 0); else { g.at(x, y - 0.35, 0); corbel(g, 0.38, out, h - 0.35, 3); g.pop(); }
  }
  g.mat(wall);
  if (g.lod === 0) {
    for (let i = 0; i < n; i++) {
      const xa = x0 + i * p, op = opening('round', p - 0.38, 0.5, 3, { maxRise: 0.4 });
      g.at(xa + p / 2, y - 0.75, out);
      // arch between corbels
      const pts = [[-p / 2, 0.75], [-p / 2, 0.4], ...op.head.map((q) => [q[0], q[1] + 0.25]), [p / 2, 0.4], [p / 2, 0.75]];
      g.fill(pts, 0); g.sweep(op.head.map((q) => [q[0], q[1] + 0.25]), [[0, -out, 0.4], [0, 0, 0.8]]);
      g.pop();
    }
    g.mat('dark').ao(0.5).rect(x0, y - 0.8, x1, y, 0.02).ao(1);
  } else g.box(x0, y - 0.4, -0.1, x1, y, out, 'zY');
  return out;
}

// ------------------------------------------------------------------ chimneys
/** Chimney stack with base at origin (embed `below` metres). Returns top y. */
export function chimney(g, o = {}) {
  const { kind = 'stack', h = 6, w = 2.2, d = 1.0, pots = 3, wall = '$wall', trim = '$trim', below = 4 } = o;
  const sootTop = () => g.soot(0.0);
  if (kind === 'twin') { // paired octagonal flues on a shared plinth, joined by a web
    const baseH = h * 0.4, r = 0.55;
    g.mat(wall).box(-w / 2, -below, -d / 2, w / 2, baseH, d / 2, 'yY');
    g.mat(trim).taper(0, 0, baseH, baseH + 0.6, w + 0.1, d + 0.1, w - 0.3, d - 0.3);
    g.mat(wall).box(-0.9, baseH, -0.25, 0.9, h * 0.8, 0.25, 'y');
    for (const s of [-1, 1]) {
      const x = s * 0.95, top = h + (s > 0 ? 0.5 : 0);
      g.mat(wall).cyl(x, baseH + 0.3, 0, r, r * 0.92, top - baseH - 0.3, g.lod > 1 ? 5 : 8, { flat: true, top: false });
      g.mat(trim).soot(0.5).cyl(x, top - 0.6, 0, r * 1.05, r * 1.35, 0.6, g.lod > 1 ? 5 : 8, { flat: true }); g.soot(0);
      if (g.lod < 2) g.mat('soot').cyl(x, top - 0.02, 0, r * 0.75, r * 0.75, 0.05, 6);
    }
    return h + 0.5;
  }
  if (kind === 'octagonal' || kind === 'round' || kind === 'cluster') {
    const n = kind === 'cluster' ? Math.max(2, pots) : 1, r = kind === 'cluster' ? 0.4 : w * 0.32, sides = kind === 'round' ? seg(g, 12, 8, 6) : 8;
    const baseH = kind === 'cluster' ? h * 0.45 : h * 0.3, bw = kind === 'cluster' ? n * 0.95 + 0.3 : w;
    g.mat(wall).box(-bw / 2, -below, -d / 2, bw / 2, baseH, d / 2, 'yY');
    g.mat(trim).taper(0, 0, baseH, baseH + 0.5, bw + 0.1, d + 0.1, bw - 0.3, d - 0.3);
    for (let i = 0; i < n; i++) {
      const x = (i - (n - 1) / 2) * 0.95, y0 = baseH + 0.3, hh = h - y0 + (n > 3 ? ((i * 7) % 3) * 0.35 : 0);
      g.mat(kind === 'cluster' ? trim : wall);
      g.cyl(x, y0, 0, r, r * 0.92, hh, g.lod > 1 ? 5 : sides, { flat: kind !== 'round', top: false });
      g.mat(trim);
      if (g.lod < 2) {
        g.lathe([[r * 0.92, -0.9], [r * 1.2, -0.7], [r * 1.2, -0.55], [r * 1.4, -0.3], [r * 1.4, 0], [r * 0.7, 0]], { x, y: y0 + hh, seg: sides, flat: kind !== 'round', onRing: (q, k) => q.soot(k / 6) });
        g.soot(0);
        if (g.lod === 0) { g.lathe([[r, 0], [r * 1.15, 0.08], [r, 0.18]], { x, y: y0 + hh * 0.4, seg: sides, flat: kind !== 'round' }); }
        g.mat('soot').cyl(x, y0 + hh - 0.05, 0, r * 0.72, r * 0.72, 0.07, 6);
      } else g.cyl(x, y0 + hh - 0.6, 0, r * 1.3, r * 1.3, 0.6, 5);
      if (kind === 'octagonal' && g.lod < 2) { // vented cap
        for (let k = 0; k < 4; k++) { const a = k * TAU / 4 + 0.78; g.mat(trim).block(x + Math.cos(a) * r, h, r * Math.sin(a), 0.14, 0.6, 0.14, 'yY'); }
        g.soot(0.5).cone(x, h + 0.6, 0, r * 1.45, r * 2.6, 8, { flat: true }); g.soot(0);
      }
    }
    sootTop(); return h + (kind === 'octagonal' ? 1.5 : 0);
  }
  // rectangular stack
  const sq = kind === 'square';
  g.mat(wall);
  g.box(-w / 2, -below, -d / 2, w / 2, h - 1.6, d / 2, 'yY');
  // sooted upper zone
  { const y0 = h - 1.6, y1 = h - 0.4; const F = (a, b, c, e, n) => { g.soot(0); const i = g.v(...a, ...n); g.v(...b, ...n); g.soot(0.75); g.v(...c, ...n); g.v(...e, ...n); g.qi(i, i + 1, i + 2, i + 3); };
    const X = w / 2, Z = d / 2;
    F([-X, y0, Z], [X, y0, Z], [X, y1, Z], [-X, y1, Z], [0, 0, 1]); F([X, y0, -Z], [-X, y0, -Z], [-X, y1, -Z], [X, y1, -Z], [0, 0, -1]);
    F([X, y0, Z], [X, y0, -Z], [X, y1, -Z], [X, y1, Z], [1, 0, 0]); F([-X, y0, -Z], [-X, y0, Z], [-X, y1, Z], [-X, y1, -Z], [-1, 0, 0]); }
  g.soot(0.6).mat(trim);
  if (g.lod < 2) { g.run([[-w / 2, d / 2], [w / 2, d / 2], [w / 2, -d / 2], [-w / 2, -d / 2]], [[-0.02, h - 0.45, 0.7], [0.08, h - 0.4], [0.08, h - 0.25], [0.16, h - 0.2], [0.16, h], [0.0, h + 0.08]], { closed: true }); g.floor(-w / 2, -d / 2, w / 2, d / 2, h + 0.08); }
  else g.box(-w / 2 - 0.15, h - 0.4, -d / 2 - 0.15, w / 2 + 0.15, h + 0.08, d / 2 + 0.15, 'y');
  g.soot(0);
  if (g.lod === 0) { g.mat('leadwork').box(-w / 2 - 0.03, -below, -d / 2 - 0.03, w / 2 + 0.03, 0.25, d / 2 + 0.03, 'yY'); }
  if (sq) { g.mat('soot').floor(-w / 2 + 0.25, -d / 2 + 0.25, w / 2 - 0.25, d / 2 - 0.25, h + 0.09); return h + 0.1; }
  for (let i = 0; i < pots; i++) {
    const x = (i - (pots - 1) / 2) * (w / pots), ph = 0.7 + hash(i, w, h) * 0.35;
    g.mat('clay').tint(0.8 + hash(i, h) * 0.3);
    if (g.lod === 0) g.lathe([[0.24, 0], [0.2, ph * 0.5], [0.17, ph * 0.85], [0.22, ph * 0.9], [0.21, ph], [0.14, ph], [0.13, ph - 0.3]], { x, y: h + 0.05, seg: 10, onRing: (q, k) => q.soot(k / 7) });
    else g.cyl(x, h + 0.05, 0, 0.23, 0.18, ph, g.lod > 1 ? 4 : 6);
    g.soot(0);
  }
  g.tint(1);
  return h + 1;
}

// ------------------------------------------------------------------ spires & turret roofs
/** Radius profile for a spire. Returns fn(t)->r and samples. */
export function spireShape(kind, r, h) {
  switch (kind) {
    case 'witch': return (t) => r * (Math.pow(1 - t, 1.25) + 0.16 * Math.pow(1 - t, 9));
    case 'cone': return (t) => r * (Math.pow(1 - t, 1.08) + 0.07 * Math.pow(1 - t, 10));
    case 'needle': return (t) => r * Math.pow(1 - t, 1.04) * (1 + 0.03 * Math.sin(t * Math.PI));
    case 'ogee': return (t) => { if (t < 0.4) { const u = t / 0.4; return r * (1 + 0.12 * Math.sin(u * Math.PI) - 0.62 * u * u * (3 - 2 * u) * 1.0) ; } const u = (t - 0.4) / 0.6; return r * 0.38 * Math.pow(1 - u, 1.5); };
    // bell-cast: a broad swept skirt, a full shoulder, then a drawn-out point
    case 'bell': return (t) => { const skirt = 0.3 * Math.pow(Math.max(0, 1 - t / 0.22), 2.2); const body = t < 0.55 ? 1 - 0.62 * Math.pow(t / 0.55, 1.7) : 0.38 * Math.pow(1 - (t - 0.55) / 0.45, 1.3); return r * (0.92 * body + skirt * 0.9); };
    case 'flare': return (t) => r * (0.86 * Math.pow(1 - t, 1.15) + 0.42 * Math.pow(1 - t, 5));
    case 'dome': return (t) => { if (t < 0.5) { const u = t / 0.5; return r * (0.3 + 0.7 * Math.sqrt(Math.max(0, 1 - u * u * 0.96)) * (1 - 0.2 * u) + 0.08 * Math.pow(1 - u, 6)) * (u > 0.8 ? 1 - (u - 0.8) * 1.6 : 1); } const u = (t - 0.5) / 0.5; const r0 = (0.3 + 0.7 * 0.2 * 0.8) * 0.68; return r * r0 * Math.pow(1 - u, 1.6); };
    case 'helm': return (t) => r * (1 - t);
    default: return (t) => r * (1 - t) * (1 + 0.04 * Math.sin(Math.PI * Math.min(1, t * 1.2)));
  }
}
/**
 * Spire / conical roof with eave at y=0. o:{kind, sides (0=round), mat, rib, crockets, phase, flare}
 * Returns shape fn r(t).
 */
export function spire(g, r, h, o = {}) {
  const { kind = 'spire', sides = 8, mat = '$roof', rib = null, phase } = o;
  const f = spireShape(kind, r, h), round = !sides;
  const n = round ? seg(g, clamp(Math.round(r * 5), 12, 40), clamp(Math.round(r * 2.5), 8, 20), clamp(Math.round(r * 1.2), 6, 12)) : sides;
  const rows = kind === 'helm' ? 1 : seg(g, kind === 'spire' || kind === 'needle' ? 6 : kind === 'dome' || kind === 'bell' ? 16 : 12, kind === 'dome' || kind === 'bell' ? 9 : 6, kind === 'dome' || kind === 'bell' || kind === 'flare' ? 5 : 3);
  const ph = phase ?? (round ? 0 : Math.PI / sides);
  const prof = [];
  for (let i = 0; i <= rows; i++) { let t = i / rows; if (kind === 'witch' || kind === 'cone' || kind === 'flare' || kind === 'bell') t = Math.pow(t, 1.5); prof.push([i === rows ? 0 : f(t), t * h]); }
  g.mat(mat);
  // soffit
  if (o.soffit !== false && g.lod < 2) { g.ao(0.5); g.lathe([[r * 0.7, -0.05], [prof[0][0], 0]], { seg: n, a0: ph, flat: !round }); g.ao(1); }
  const stone = o.stone;
  if (round) g.lathe(prof, { seg: n, a0: ph, crease: 60, uvR: r * 0.75 });
  else g.lathe(prof, { seg: n, a0: ph, flat: true, faceUV: !stone });
  if (o.bands && g.lod < 2) for (const t of o.bands) { g.mat(rib || '$trim'); const rr = f(t), rr2 = f(t + 0.5 / h); g.lathe([[rr - 0.05, t * h - 0.1], [rr + 0.12, t * h], [rr2 + 0.1, t * h + 0.35], [rr2 - 0.05, t * h + 0.6]], { seg: n, a0: ph, flat: !round }); }
  if (rib && !round && g.lod < 2) {
    g.mat(rib); const rw = clamp(r * 0.035, 0.05, 0.3);
    for (let i = 0; i < n; i++) { const a = ph + (i / n) * TAU, sx = Math.sin(a), cz = Math.cos(a); g.tube(prof.slice(0, -1).map((p) => [sx * p[0], p[1], cz * p[0]]).concat([[sx * 0.05, h * 0.97, cz * 0.05]]), (t) => rw * (1 - t * 0.6), g.lod ? 3 : 5); }
  }
  if (o.crockets && !round && g.lod < 2) {
    g.mat(o.crocketMat || rib || '$trim'); const s = clamp(r * 0.1, 0.2, 0.8);
    for (let i = 0; i < n; i++) { const a = ph + (i / n) * TAU, sx = Math.sin(a), cz = Math.cos(a); crocketRun(g, [sx * f(0.08), h * 0.08, cz * f(0.08)], [sx * f(0.85), h * 0.85, cz * f(0.85)], [sx, 0, cz], s * 2.8, s); }
  }
  return f;
}

/** Lucarne: small gabled spire light. In a frame on the spire surface, +Z out. */
export function lucarne(g, w, h, depth, o = {}) {
  const { wall = '$trim', roof = '$roof', win = 0, group } = o;
  const op = opening(o.arch || 'lancet', w * 0.55, h * 0.8, seg(g, 5, 3, 2));
  const gh = w * 0.9;
  g.mat(wall);
  const face = [[-w / 2, -h * 0.3], [w / 2, -h * 0.3], [w / 2, h], [0, h + gh], [-w / 2, h]];
  if (g.lod >= 2) { g.slab(face, -depth, 0); }
  else {
    g.at(0, h * 0.12, 0);
    const hw = op.w / 2;
    g.rect(-w / 2, -h * 0.42, -hw, h * 0.88); g.rect(hw, -h * 0.42, w / 2, h * 0.88); g.rect(-hw, -h * 0.42, hw, 0); g.rect(-hw, op.h, hw, h * 0.88); spandrels(g, op);
    g.triangle([-w / 2, h * 0.88, 0], [w / 2, h * 0.88, 0], [0, h * 0.88 + gh, 0]);
    g.sweep(op.path, [[0, -0.25, 0.6], [0.06, 0, 0.9]]);
    if (win) { g.mat('window').user(win, 0).group(group).fill(op.path, -0.22, false, (a, b) => [a, b]); g.user(0, 0).group(null); } else g.mat('dark').fill(op.path, -0.22);
    g.pop();
    g.mat(wall);
    g.quad([w / 2, -h * 0.3, 0], [w / 2, -h * 0.3, -depth], [w / 2, h, -depth], [w / 2, h, 0]);
    g.quad([-w / 2, -h * 0.3, -depth], [-w / 2, -h * 0.3, 0], [-w / 2, h, 0], [-w / 2, h, -depth]);
  }
  g.mat(roof); const e = w * 0.1;
  g.quad([w / 2 + e, h - e, e], [w / 2 + e, h - e, -depth], [0, h + gh + 0.05, -depth], [0, h + gh + 0.05, e]);
  g.quad([-w / 2 - e, h - e, -depth], [-w / 2 - e, h - e, e], [0, h + gh + 0.05, e], [0, h + gh + 0.05, -depth]);
  if (g.lod === 0) { g.mat(wall); for (const s of [-1, 1]) g.beam([s * (w / 2 + e), h - e, e], [0, h + gh + 0.08, e], 0.14, 0.2); stoneFinial(g, 0, h + gh, 0, w * 0.25); if (o.crockets) for (const s of [-1, 1]) crocketRun(g, [s * w / 2, h + 0.1, 0], [0, h + gh, 0], [s, 0, 0.5], 0.5, 0.2); }
}

// ------------------------------------------------------------------ steps
/** Flight of steps rising toward -Z from (0,0,0) front-bottom centre. Returns run length. */
export function steps(g, w, rise, o = {}) {
  const n = Math.max(1, Math.round(rise / (o.riser || 0.17))), r = rise / n, t = o.tread || 0.36, run = n * t;
  g.mat(o.mat || 'steps');
  if (g.lod >= 2) { g.quad([-w / 2, 0, 0], [w / 2, 0, 0], [w / 2, rise, -run], [-w / 2, rise, -run]); for (const s of [-1, 1]) g.poly(s > 0 ? [[w / 2, -1, 0], [w / 2, -1, -run], [w / 2, rise, -run], [w / 2, 0, 0]] : [[-w / 2, 0, 0], [-w / 2, rise, -run], [-w / 2, -1, -run], [-w / 2, -1, 0]]); return run; }
  for (let i = 0; i < n; i++) {
    const y = (i + 1) * r, z = -i * t, ww = w / 2 + (o.flare ? (n - i) * o.flare : 0);
    if (g.lod === 0) {
      // dished tread: worn in the middle
      const k = Math.max(2, Math.round(w / 0.8)), wear = Math.min(0.035, o.wear ?? 0.025);
      g.ao(0.75); g.rect(-ww, y - r - (i ? 0 : 1), ww, y - 0.03, z); g.ao(1);
      g.wear(0.6); g.quad([-ww, y - 0.03, z], [ww, y - 0.03, z], [ww, y, z - 0.03], [-ww, y, z - 0.03]); g.wear(0);
      for (let j = 0; j < k; j++) {
        const xa = -ww + (2 * ww * j) / k, xb = -ww + (2 * ww * (j + 1)) / k, da = wear * Math.exp(-((xa / (w * 0.25)) ** 2)), db = wear * Math.exp(-((xb / (w * 0.25)) ** 2));
        g.quad([xa, y, z - 0.03], [xb, y, z - 0.03], [xb, y - db, z - t * 0.55], [xa, y - da, z - t * 0.55]);
        g.quad([xa, y - da, z - t * 0.55], [xb, y - db, z - t * 0.55], [xb, y, z - t], [xa, y, z - t]);
      }
    } else { g.rect(-ww, y - r - (i ? 0 : 1), ww, y, z); g.floor(-ww, z - t, ww, z, y); }
    if (o.sides !== false) { g.quad([ww, -1, z], [ww, -1, z - t], [ww, y, z - t], [ww, y, z]); g.quad([-ww, -1, z - t], [-ww, -1, z], [-ww, y, z], [-ww, y, z - t]); }
  }
  return run;
}

// ------------------------------------------------------------------ gables
/**
 * Gable end in wall frame: wall face z=0, spanning x in [-hw,hw], eaves at y=0, apex at y=h.
 * kind: plain|coped|crocketed|crow. Draws the triangle wall (unless o.noWall) and its dressing.
 */
export function gable(g, hw, h, kind = 'coped', o = {}) {
  const { wall = '$wall', trim = '$trim', t = 0.6 } = o;
  g.mat(wall);
  if (kind === 'crow') {
    const n = clamp(Math.round(h / 0.75), 4, 16), sh = h / n, sw = hw / n, up = 0.45;
    // stepped outline
    const outline = [[-hw - 0.1, -0.3]];
    for (let i = 0; i < n; i++) { const x = -hw - 0.1 + i * sw; outline.push([x, (i + 1) * sh + up * 0.6]); if (i < n - 1) outline.push([x + sw, (i + 1) * sh + up * 0.6]); }
    const right = outline.slice().reverse().map((p) => [-p[0], p[1]]);
    const full = [...outline, ...right];
    g.slab(full, -t, 0.05, { back: true, skipSide: (a, b) => a[1] < 0 && b[1] < 0 });
    if (g.lod < 2) {
      g.mat(trim);
      for (let i = 0; i < n - 1; i++) for (const s of [-1, 1]) { const xa = s * (hw + 0.1 - i * sw), xb = s * (hw + 0.1 - (i + 1) * sw), y = (i + 1) * sh + up * 0.6; g.cbox(Math.min(xa, xb) - 0.04, y, -t - 0.04, Math.max(xa, xb) + 0.04, y + 0.12, 0.1, 0.025, 'y'); }
      const xa = hw + 0.1 - (n - 1) * sw; g.cbox(-xa - 0.04, h + up * 0.6, -t - 0.04, xa + 0.04, h + up * 0.6 + 0.12, 0.1, 0.025, 'y');
      for (const s of [-1, 1]) g.cbox(s * (hw + 0.1) - 0.35, -0.6, -t - 0.1, s * (hw + 0.1) + 0.35, 0.1, 0.2, 0.04); // skewputts
    }
    return h + up * 0.6 + 0.12;
  }
  if (!o.noWall) { g.triangle([-hw, 0, 0], [hw, 0, 0], [0, h, 0]); }
  if (kind === 'plain') return h;
  // raking parapet with coping
  const up = o.up ?? 0.5, sl = h / hw;
  g.mat(wall);
  const outer = [[-hw - 0.15, -0.2], [-hw - 0.15, up], [0, h + up + 0.1], [hw + 0.15, up], [hw + 0.15, -0.2]];
  if (o.noWall) g.slab([[-hw - 0.15, -0.4], [0, h - 0.4], [hw + 0.15, -0.4], [hw + 0.15, up], [0, h + up + 0.1], [-hw - 0.15, up]], -t, 0.12, { back: true });
  else { g.slab(outer, -t, 0.12, { back: true }); }
  g.mat(trim);
  for (const s of [-1, 1]) {
    const a = [s * (hw + 0.2), up - 0.02], b = [0, h + up + 0.1];
    const path = s < 0 ? [a, b] : [b, a];
    if (g.lod < 2) g.sweep(path, [[-0.12, 0.1, 0.7], [-0.1, 0.24], [0.05, 0.26], [0.22, -t / 2 + 0.06], [0.05, -t - 0.14], [-0.1, -t - 0.12], [-0.12, -t + 0.02, 0.7]]);
    else g.sweep(path, [[-0.1, 0.2], [0.2, 0.2], [0.2, -t - 0.1]]);
    g.cbox(s * (hw + 0.1) - 0.4, -0.7, -t - 0.1, s * (hw + 0.1) + 0.4, up, 0.3, 0.05);
    if (kind === 'crocketed') crocketRun(g, [a[0] * 0.95, a[1] + 0.3 + sl * hw * 0.05, -t / 2], [s * 0.6, b[1] - 0.6 * sl + 0.2, -t / 2], [s, 0, 0.01], clamp(hw / 10, 0.6, 1.5), clamp(hw / 18, 0.28, 0.75));
  }
  if (o.finial !== false) { g.block(0, h + up - 0.3, -t / 2, 0.6, 0.9, 0.6); stoneFinial(g, 0, h + up + 0.6, -t / 2, clamp(hw / 12, 0.5, 1.4)); }
  return h + up;
}

// ------------------------------------------------------------------ arcades & niches
/** Blind or open arcade panel. Fills wall between x0..x1, y0..y1 around openings [{x,y,op}] in local XY at z. */
export function wallWithHoles(g, x0, y0, x1, y1, holes, z = 0, vf = null) {
  const R = (a, b, c, d) => { if (c - a < 1e-4 || d - b < 1e-4) return; if (vf) vf.rect(a, b, c, d); else g.rect(a, b, c, d, z); };
  const H = holes.filter((h) => h.x + h.op.w / 2 > x0 && h.x - h.op.w / 2 < x1 && h.y + h.op.h > y0 && h.y < y1);
  if (!H.length) { R(x0, y0, x1, y1); return; }
  // vertical slab decomposition
  const ys = new Set([y0, y1]);
  for (const h of H) { ys.add(clamp(h.y, y0, y1)); ys.add(clamp(h.y + h.op.h, y0, y1)); }
  const Y = [...ys].sort((a, b) => a - b);
  let open = []; // merge vertically identical spans
  const flush = (list) => { for (const s of list) R(s[0], s[2], s[1], s[3]); };
  for (let j = 0; j < Y.length - 1; j++) {
    const a = Y[j], b = Y[j + 1]; if (b - a < 1e-5) continue;
    const mid = (a + b) / 2, row = H.filter((h) => h.y < mid && h.y + h.op.h > mid).sort((p, q) => p.x - q.x);
    const spans = []; let x = x0;
    for (const h of row) { const l = h.x - h.op.w / 2, r = h.x + h.op.w / 2; if (l > x) spans.push([x, l]); x = Math.max(x, r); }
    if (x < x1) spans.push([x, x1]);
    const next = [];
    for (const s of spans) { const k = open.findIndex((q) => Math.abs(q[0] - s[0]) < 1e-5 && Math.abs(q[1] - s[1]) < 1e-5); if (k >= 0) { const q = open.splice(k, 1)[0]; q[3] = b; next.push(q); } else next.push([s[0], s[1], a, b]); }
    flush(open); open = next;
  }
  flush(open);
  for (const h of H) if (h.y >= y0 - 1e-4 && h.y + h.op.h <= y1 + 1e-4 && h.x - h.op.w / 2 >= x0 - 1e-4 && h.x + h.op.w / 2 <= x1 + 1e-4) spandrels(g, h.op, z, h.x, h.y, vf ? vf.v : null);
}

/** Free-standing arcade wall of thickness t along X, n bays. Front at z=0, back at -t. */
export function arcade(g, x0, x1, y0, h, n, o = {}) {
  const { t = 0.6, pier = 0.6, sill = 0, arch = 'pointed', wall = '$wall', trim = '$trim', top = 0.6 } = o;
  const bw = (x1 - x0) / n, w = bw - pier, oh = h - sill - top;
  const op = opening(arch, w, oh, seg(g, 7, 4, 2), { maxRise: oh * 0.6 });
  const holes = []; for (let i = 0; i < n; i++) holes.push({ x: x0 + (i + 0.5) * bw, y: y0 + sill, op });
  g.mat(wall); wallWithHoles(g, x0, y0, x1, y0 + h, holes, 0);
  if (o.back !== false) { g.at(0, 0, -t, Math.PI); wallWithHoles(g, -x1, y0, -x0, y0 + h, holes.map((q) => ({ x: -q.x, y: q.y, op })), 0); g.pop(); }
  g.mat(trim);
  for (const q of holes) {
    g.at(q.x, q.y, 0);
    const c = Math.min(0.12, pier * 0.2);
    if (g.lod === 0) g.sweep(op.path, [[c, -t, 0.9], [0, -t + c, 0.75], [0, -t / 2 - 0.05, 0.7], [-0.04, -t / 2, 0.8], [0, -t / 2 + 0.05, 0.7], [0, -c, 0.8], [c, 0.0, 1]].map((p, i) => p), {});
    else g.sweep(op.path, [[0, -t, 0.8], [0, 0, 0.9]]);
    if (g.lod === 0) { // cover the chamfer gap
      g.sweep(op.path, [[c, 0], [c + 0.1, 0.05], [c + 0.16, 0]]);
    }
    if (sill > 0) g.floor(-w / 2, -t, w / 2, 0, 0);
    g.pop();
  }
  if (o.capTop !== false) g.floor(x0, -t, x1, 0, y0 + h);
  return { op, holes, bw };
}

/** Statue niche applied on (or cut into) a wall. cut=true expects a hole of op size in the wall. */
export function niche(g, w = 1.2, h = 3, o = {}) {
  const d = o.depth ?? 0.5, op = opening(o.arch || 'pointed', w, h, seg(g, 6, 3, 2));
  g.mat(o.trim || '$trim');
  if (g.lod >= 2) return op;
  if (o.cut) {
    g.sweep(op.path, surroundProfile('gothic', d * 0.5, 0.2, g.lod));
    g.sweep(op.path, [[0, -d - 0.3, 0.4], [0, -d * 0.5, 0.6]]);
    g.ao(0.45).fill(op.path, -d - 0.3).ao(1); g.ao(0.7).floor(-w / 2, -d - 0.3, w / 2, 0, 0).ao(1);
  } else {
    // projecting aedicule
    const p = o.proj ?? 0.45;
    g.ao(0.6).fill(op.path, 0.02).ao(1);
    g.sweep(op.path, g.lod ? [[0, 0, 0.6], [0, p, 0.9], [0.08, p + 0.05], [0.18, p], [0.2, 0, 0.8]] : [[0, 0, 0.6], [0, p - 0.12, 0.85], [0.05, p - 0.06, 0.9], [0.07, p + 0.02], [0.12, p + 0.04], [0.16, p], [0.2, p - 0.06, 0.85], [0.2, 0, 0.8]], { crease: 40 });
    g.at(0, -0.05, 0); g.cbox(-w / 2 - 0.25, -0.2, -0.1, w / 2 + 0.25, 0.05, p + 0.12, 0.03, 'z'); g.at(0, -0.2, 0); corbelFoot(g, w + 0.4, p + 0.05, 0.8, { back: -0.1, taper: 0.3 }); g.pop(); g.pop();
    // canopy gablet
    const cw = w / 2 + 0.2, ch = w * 1.15, yb = op.spring + op.rise * 0.35, apex = h + ch * 0.75;
    // solid gablet filling the spandrels over the arch
    const edge = (x) => yb + (apex - yb) * (1 - Math.abs(x) / cw);
    const inner = op.head.map((q) => [q[0] * 1.02, Math.min(q[1], edge(q[0]) - 0.05)]);
    const outl = [[-cw, op.spring], [-cw, Math.max(yb, op.spring + 0.01)], [0, apex], [cw, Math.max(yb, op.spring + 0.01)], [cw, op.spring], ...inner.slice().reverse()];
    g.slab(outl, 0, p - 0.02);
    g.sweep([[-cw - 0.03, yb], [0, apex + 0.02], [cw + 0.03, yb]], [[-0.08, p - 0.03, 0.7], [-0.06, p + 0.08], [0.04, p + 0.08], [0.08, 0]]);
    for (const s of [-1, 1]) { g.box(s * (cw - 0.05) - 0.1, 0, p - 0.25, s * (cw - 0.05) + 0.1, yb + 0.3, p + 0.02, 'zy'); g.taper(s * (cw - 0.05), p - 0.11, yb + 0.3, yb + 1.2, 0.22, 0.28, 0, 0); }
    if (g.lod === 0) {
      g.at(0, h + 0.38, p - 0.02); g.ao(0.7).disc(0, 0, 0.004, 0.16, 12).ao(1); g.sweep(circle(0, 0, 0.16, 12), [[0, 0, 0.7], [0.03, 0.05], [0.07, 0]], { closed: true }); g.pop();
      for (const s of [-1, 1]) crocketRun(g, [s * cw * 0.8, edge(cw * 0.8) + 0.05, p - 0.1], [s * 0.15, apex, p - 0.1], [s, 0, 0.2], 0.45, 0.17);
      stoneFinial(g, 0, apex - 0.05, p - 0.15, 0.25);
    }
  }
  return op;
}

// ------------------------------------------------------------------ doors & ironwork
/** Oak door leaf pair with wrought strapwork, filling an opening (for decorative / fallback doors). */
export function oakDoor(g, op, z = 0, o = {}) {
  const w = op.w, hw = w / 2;
  g.mat(o.mat || 'oak').fill(op.path, z);
  if (g.lod >= 2) return;
  g.mat('iron');
  const leaves = w > 1.8 ? 2 : 1, lw = w / leaves;
  if (leaves === 2) g.box(-0.04, 0, z, 0.04, op.h - 0.05, z + 0.05, 'z');
  const rows = Math.max(2, Math.round(op.spring / 1.6));
  for (let l = 0; l < leaves; l++) {
    const s = l === 0 ? 1 : -1, hx = l === 0 ? -hw : hw;
    for (let i = 0; i < rows; i++) {
      const y = 0.5 + (i * (Math.max(op.spring, op.h * 0.6) - 0.8)) / (rows - 1), L = lw * 0.82, th = clamp(w * 0.025, 0.05, 0.16);
      g.box(Math.min(hx, hx + s * L), y - th / 2, z, Math.max(hx, hx + s * L), y + th / 2, z + 0.03, 'z');
      if (g.lod === 0) {
        const ex = hx + s * L;
        g.slab([[ex, y - th * 1.3], [ex + s * th * 2.5, y], [ex, y + th * 1.3]], z, z + 0.03);
        for (const d of [-1, 1]) for (const f of [0.35, 0.7]) {
          const cx = hx + s * L * f, R = Math.min(lw * 0.16, 0.4), pts = [];
          for (let k = 0; k <= 10; k++) { const a = (k / 10) * 4.5, rr = R * (1 - k / 14); pts.push([cx + s * Math.sin(a) * rr, y + d * (R - Math.cos(a) * rr)]); }
          g.sweep(pts, [[-th * 0.25, z], [-th * 0.2, z + 0.025], [th * 0.2, z + 0.025], [th * 0.25, z]]);
        }
        for (let k = 0; k < L / 0.3; k++) g.box(hx + s * (0.15 + k * 0.3) - 0.02, y - 0.02, z + 0.03, hx + s * (0.15 + k * 0.3) + 0.02, y + 0.02, z + 0.05, 'z');
      }
    }
    if (g.lod === 0) { const rx = leaves === 2 ? -s * 0.3 : hw * 0.6, ry = Math.min(1.3, op.h * 0.4); g.box(rx - 0.1, ry - 0.02, z, rx + 0.1, ry + 0.18, z + 0.03, 'z'); g.tube(circle(rx, ry - 0.08, 0.13, 10).concat([[rx, ry + 0.05]]).map((p) => [p[0], p[1], z + 0.07]), 0.02, 5); }
  }
}
/** Portcullis grid filling the top part of an opening. */
export function portcullis(g, op, z, drop = 0.35) {
  g.mat('iron'); const y0 = op.h * (1 - drop), n = Math.max(3, Math.round(op.w / 0.4));
  for (let i = 1; i < n; i++) { const x = -op.w / 2 + (i / n) * op.w; g.box(x - 0.04, y0, z - 0.04, x + 0.04, op.topAt(x), z + 0.04, 'Y'); if (g.lod === 0) { g.push().move(x, y0, z).rotX(Math.PI); g.taper(0, 0, 0, 0.25, 0.08, 0.08, 0, 0); g.pop(); } }
  for (let y = y0 + 0.2; y < op.h - 0.2; y += 0.45) { const hw = op.halfAt(y); g.box(-hw, y - 0.04, z - 0.05, hw, y + 0.04, z + 0.05); }
}

// ------------------------------------------------------------------ lamps
/** Wall lantern on a scrolled bracket; origin on the wall, projecting +Z. Returns lamp centre. */
export function wallLantern(g, s = 1) {
  const c = [0, -0.15 * s, 0.75 * s];
  g.mat('iron');
  if (g.lod < 2) {
    g.box(-0.06 * s, -0.5 * s, 0, 0.06 * s, 0.45 * s, 0.04 * s, 'z');
    g.box(-0.025 * s, 0.35 * s, 0, 0.025 * s, 0.4 * s, 0.85 * s);
    if (g.lod === 0) { g.tube(curve([0, -0.4], [0.1, 0.1], [0.3, 0.3], [0.6, 0.37], 6).map((p) => [0, p[1] * s, p[0] * s]), 0.018 * s, 4); g.tube(arc(0.22, 0.2, 0.11, 0, 5.5, 8).map((p) => [0, p[1] * s, p[0] * s]), 0.014 * s, 4); }
    g.box(-0.012, c[1] + 0.3 * s, c[2] - 0.012, 0.012, 0.36 * s, c[2] + 0.012, 'yY');
  }
  lanternHead(g, c[0], c[1], c[2], s);
  return c;
}
export function lanternHead(g, x, y, z, s = 1, glow = 'lamp') {
  const n = 6;
  g.mat(glow).cyl(x, y - 0.2 * s, z, 0.11 * s, 0.15 * s, 0.36 * s, g.lod > 1 ? 4 : n, { flat: true, top: g.lod > 1 });
  if (g.lod >= 2) return;
  g.mat('iron');
  g.lathe([[0, -0.36 * s], [0.05 * s, -0.28 * s], [0.14 * s, -0.2 * s], [0.12 * s, -0.18 * s]], { x, y, z, seg: n, flat: true });
  g.lathe([[0.15 * s, 0.15 * s], [0.21 * s, 0.17 * s], [0.08 * s, 0.3 * s], [0.03 * s, 0.36 * s], [0, 0.42 * s]], { x, y, z, seg: n, flat: true });
  if (g.lod === 0) for (let i = 0; i < n; i++) { const a = (i / n) * TAU; g.beam([x + Math.sin(a) * 0.115 * s, y - 0.2 * s, z + Math.cos(a) * 0.115 * s], [x + Math.sin(a) * 0.155 * s, y + 0.16 * s, z + Math.cos(a) * 0.155 * s], 0.02 * s); }
}
export function lampPost(g, h = 3.4, s = 1.3) {
  g.mat('$trim').cyl(0, -0.3, 0, 0.3, 0.24, 0.9, 8, { flat: true });
  g.mat('iron');
  if (g.lod < 2) g.lathe([[0.12, 0.6], [0.08, 0.9], [0.1, 1.0], [0.05, 1.2], [0.04, h - 0.6], [0.09, h - 0.5], [0.05, h - 0.4]], { seg: seg(g, 8, 5) });
  else g.cyl(0, 0.6, 0, 0.07, 0.05, h - 1, 4, { top: false });
  if (g.lod === 0) g.box(-0.35, h - 0.75, -0.02, 0.35, h - 0.71, 0.02);
  lanternHead(g, 0, h - 0.4 + 0.3 * s, 0, s);
  return [0, h, 0];
}
/** Iron fire basket on legs (or on a wall bracket). */
export function brazier(g, s = 1) {
  g.mat('iron'); const n = seg(g, 10, 6, 5);
  for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU; g.beam([Math.sin(a) * 0.45 * s, 0, Math.cos(a) * 0.45 * s], [Math.sin(a) * 0.15 * s, 0.9 * s, Math.cos(a) * 0.15 * s], 0.06 * s); }
  g.lathe([[0, 0.8 * s], [0.25 * s, 0.85 * s], [0.45 * s, 1.1 * s], [0.5 * s, 1.3 * s]], { seg: n });
  g.lathe([[0.47 * s, 1.3 * s], [0.42 * s, 1.12 * s], [0, 1.0 * s]], { seg: n });
  if (g.lod === 0) for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU; g.beam([Math.sin(a) * 0.48 * s, 1.25 * s, Math.cos(a) * 0.48 * s], [Math.sin(a) * 0.58 * s, 1.6 * s, Math.cos(a) * 0.58 * s], 0.035 * s); }
  g.mat('ember').lathe([[0.44 * s, 1.2 * s], [0.25 * s, 1.36 * s], [0, 1.4 * s]], { seg: n });
  return [0, 1.4 * s, 0];
}
/** Cresset torch on a wall. */
export function torch(g, s = 1) {
  g.mat('iron');
  g.box(-0.07, -0.3, 0, 0.07, 0.2, 0.04, 'z');
  g.beam([0, -0.2, 0], [0, 0.1, 0.4 * s], 0.04);
  g.lathe([[0.03, -0.1], [0.06, 0.1], [0.16 * s, 0.3 * s], [0.18 * s, 0.42 * s]], { y: 0, z: 0.42 * s, seg: seg(g, 8, 5, 4) });
  g.mat('ember').cyl(0, 0.36 * s, 0.42 * s, 0.15 * s, 0.05, 0.12, 6);
  return [0, 0.5 * s, 0.42 * s];
}

/** Arrow slit / small light applied on a wall surface. */
export function slit(g, w = 0.22, h = 1.6, win = 0, group = null, o = {}) {
  const op = opening(o.arch || 'pointed', w, h, 2);
  if (win) { g.mat('window').user(win, 0).group(group); } else g.mat('dark');
  g.fill(op.path, 0.015, false, (a, b) => [a, b]); g.user(0, 0).group(null);
  if (g.lod >= 2) return;
  g.mat(o.trim || '$trim');
  const f = o.frame ?? 0.22;
  g.sweep(op.path, g.lod ? [[0, 0.01, 0.6], [f, 0.1], [f + 0.05, 0]] : [[0, 0.01, 0.5], [f * 0.5, 0.1, 0.8], [f, 0.12], [f + 0.12, 0.12], [f + 0.14, -0.05]]);
  g.box(-w / 2 - f - 0.1, -0.14, -0.05, w / 2 + f + 0.1, 0, 0.16, 'z');
  if (o.cross && g.lod === 0) { g.mat('dark').rect(-w * 1.8, h * 0.55, w * 1.8, h * 0.55 + w * 0.6, 0.125); }
}

export { opening, PROF, surroundProfile, hoodProfile, spandrels, offsetPath, Geo };
