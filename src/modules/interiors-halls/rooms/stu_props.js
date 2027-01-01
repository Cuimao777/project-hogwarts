// Bespoke furniture and architectural dressing for the Window Study.
import { PROF, TURN, opening, archHead, spline, bez, qbez, arc2, foil, offset2, outlineTop, v2, lerp, clamp, saturate, smoothstep, PI, TAU, rng, noise2 } from '../kit.js';
import { circleCW, capital, columnBase, pinnacle } from '../arch.js';
import * as P from '../props.js';

export const T = P.tint;
export const PAL = {
  oxblood: '#5e1c16', wine: '#4a1618', moss: '#2c3a26', ochre: '#8a6430', umber: '#4a3020', navy: '#232c40', cream: '#b8a888', rust: '#7a3a20', plum: '#3e2430',
};
const BOOKS = ['#5a1e16', '#24382a', '#252c44', '#5a3a22', '#3a281c', '#6e5228', '#3c2230', '#7a6044', '#2c2826', '#6a3020', '#34443e', '#4a1a14', '#8a7454'].map(T);
const DIM = new Map(BOOKS.map((c) => [c, c.map((v) => v * 0.7)]));
export const bcol = (R) => R.pick(BOOKS);
const mul = (c, k) => [Math.min(1, c[0] * k), Math.min(1, c[1] * k), Math.min(1, c[2] * k)];

// ------------------------------------------------------------------ geometry helpers
/** Rounded-rectangle outline in plan (x,z). */
export function rrect(w, d, r, n = 4) {
  const o = [], hx = w / 2 - r, hz = d / 2 - r;
  const C = [[hx, hz, 0], [-hx, hz, PI / 2], [-hx, -hz, PI], [hx, -hz, PI * 1.5]];
  for (const [cx, cz, a0] of C) for (let i = 0; i <= n; i++) { const a = a0 + (i / n) * PI / 2; o.push([cx + Math.cos(a) * r, cz + Math.sin(a) * r]); }
  return o;
}
/** Moulded slab: sweep a profile [[out, y],...] (bottom->top) around a plan outline and cap the top. */
export function mouldSlab(k, outline, prof, o = {}) {
  // determine orientation
  let area = 0; for (let i = 0; i < outline.length; i++) { const a = outline[i], b = outline[(i + 1) % outline.length]; area += a[0] * b[1] - b[0] * a[1]; }
  const path = outline.map(([x, z]) => [x, 0, z]); path.push(path[0]);
  // S = T x up. For travel +x, S = +z. area>0 in (x,z) means travelling +x then +z => S points inward.
  const sg = area > 0 ? -1 : 1;
  let y0 = Infinity, y1 = -Infinity; for (const p of prof) { y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); }
  k.sweep(prof.map(([a, b]) => [a * sg, b]), path, { ref: [0, 1, 0], loop: true, inside: [-0.5 * sg, (y0 + y1) / 2], crease: o.crease ?? 50 });
  const top = prof[prof.length - 1], bot = prof[0];
  const off = (d) => offsetPlan(outline, d);
  if (o.top !== false) k.polyXZ(off(top[0]), top[1], 1);
  if (o.bottom) k.polyXZ(off(bot[0]), bot[1], -1);
}
export function offsetPlan(pts, d) {
  let area = 0; const n = pts.length; for (let i = 0; i < n; i++) { const a = pts[i], b = pts[(i + 1) % n]; area += a[0] * b[1] - b[0] * a[1]; }
  // offset2 with clockwise (area<0) moves outward for +d
  return offset2(pts, area < 0 ? d : -d, true);
}
/** Vertical prism with softened edges from a plan outline. */
export function softPrism(k, outline, y0, y1, e = 0.015, o = {}) {
  mouldSlab(k, outline, [[-e * (o.bot ? 1 : 0), y0], ...(o.bot ? [[0, y0 + e]] : []), [0, y1 - e], [-e * 0.3, y1 - e * 0.3], [-e, y1]], o);
}
/** Raised & fielded panel in XY facing +z. */
export function panel(k, cx, cy, w, h, z = 0, d = 0.02) {
  const b = Math.min(0.05, Math.min(w, h) * 0.18);
  const x0 = cx - w / 2, x1 = cx + w / 2, y0 = cy - h / 2, y1 = cy + h / 2;
  const O = [[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]];
  const I = [[x0 + b, y0 + b, z + d], [x1 - b, y0 + b, z + d], [x1 - b, y1 - b, z + d], [x0 + b, y1 - b, z + d]];
  for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; k.face(O[i], O[j], I[j], I[i], [0, 0, 1]); }
  k.face(I[0], I[1], I[2], I[3], [0, 0, 1], [[I[0][0], I[0][1]], [I[1][0], I[1][1]], [I[2][0], I[2][1]], [I[3][0], I[3][1]]]);
}
/** Frame-and-panel run on a wall (XY, +z out). */
export function wainscot(k, x0, x1, y0, y1, o = {}) {
  const L = x1 - x0; if (L < 0.2) return;
  const wood = o.wood || 'stu_oak', rows = o.rows || (y1 - y0 > 1.6 ? 2 : 1);
  const n = Math.max(1, Math.round(L / (o.pitch || 0.55))), pw = L / n, st = 0.07, dz = o.d || 0.035;
  k.m(wood, 0.8); k.jitterUV();
  k.rectXY(x0, y0, x1, y1, 0.008);
  k.m(wood, 1);
  const yb = y0 + (o.skirt ?? 0.16), yt = y1 - 0.06;
  if (o.skirt !== 0) k.course(x0, x1, y0, [[0, dz + 0.02], [0.12, dz + 0.02], [0.14, dz + 0.008], [0.16, dz]], 0, { caps: !!o.caps });
  for (let i = 0; i <= n; i++) { const x = clamp(x0 + i * pw, x0 + st / 2, x1 - st / 2); k.rb(x, (yb + yt) / 2, dz / 2 + 0.005, st, yt - yb, dz, 0.008, 1, 'z'); }
  const rh = (yt - yb) / rows;
  for (let r = 0; r <= rows; r++) k.rb((x0 + x1) / 2, clamp(yb + r * rh, yb + st / 2, yt - st / 2), dz / 2 + 0.004, L, st, dz, 0.008, 1, 'z');
  for (let r = 0; r < rows; r++) for (let i = 0; i < n; i++) {
    k.c(0.85 + k.R() * 0.15); k.jitterUV();
    panel(k, x0 + (i + 0.5) * pw, yb + (r + 0.5) * rh, pw - st - 0.03, rh - st - 0.03, 0.01, 0.016);
  }
  k.c(1);
  if (o.rail !== false) k.course(x0, x1, y1 - 0.07, [[0, dz], [0.015, dz + 0.015], [0.035, dz + 0.02], [0.05, dz + 0.035], [0.075, dz + 0.035], [0.085, dz + 0.02], [0.085, 0]], 0, { caps: !!o.caps });
  k.uvOff = [0, 0];
}

// ------------------------------------------------------------------ books
/** One upright book, spine toward +z. */
export function spineBook(k, x, y, z, t, h, d, o = {}) {
  const R = k.R, si = o.si ?? R.int(0, 15), c = o.c || bcol(R);
  const bulge = Math.min(0.012, t * 0.22), xa = x, xb = x + t, xm = x + t / 2;
  const u0 = si / 16 + 0.002, u1 = (si + 1) / 16 - 0.002, um = (u0 + u1) / 2;
  const tone = o.tone ?? 0.75 + R() * 0.25;
  k.m('stu_spines', tone, tone * 0.96, tone * 0.9);
  const ao0 = o.ao ?? 1;
  const a = k.vcount;
  const col = (px, pz, nx, u) => { k.occ(0.75 * ao0); k.vertex(px, y, pz, nx, 0, 0.9, u, 0.01); k.occ(0.6 * ao0); k.vertex(px, y + h, pz, nx, 0, 0.9, u, 0.99); };
  col(xa, z - bulge, -0.6, u0); col(xm, z, 0, um); col(xb, z - bulge, 0.6, u1);
  k.quadIdx(a, a + 2, a + 3, a + 1); k.quadIdx(a + 2, a + 4, a + 5, a + 3);
  k.m('leather', DIM.get(c) || c); k.occ(0.55 * ao0);
  const zf = z - bulge, zb = z - d, yt = y + h;
  let q = k.vertex(xa, yt, zf, 0, 1, 0, 0, 0); k.vertex(xb, yt, zf, 0, 1, 0, t, 0); k.vertex(xb, yt, zb, 0, 1, 0, t, d); k.vertex(xa, yt, zb, 0, 1, 0, 0, d);
  k.quadIdx(q, q + 1, q + 2, q + 3);
  if (o.l !== false) { q = k.vertex(xa, y, zb, -1, 0, 0, 0, 0); k.vertex(xa, y, zf, -1, 0, 0, d, 0); k.vertex(xa, yt, zf, -1, 0, 0, d, h); k.vertex(xa, yt, zb, -1, 0, 0, 0, h); k.quadIdx(q, q + 1, q + 2, q + 3); }
  if (o.r !== false) { q = k.vertex(xb, y, zf, 1, 0, 0, 0, 0); k.vertex(xb, y, zb, 1, 0, 0, d, 0); k.vertex(xb, yt, zb, 1, 0, 0, d, h); k.vertex(xb, yt, zf, 1, 0, 0, 0, h); k.quadIdx(q, q + 1, q + 2, q + 3); }
  k.occ(1);
}
/** Shelf run of books with leaning volumes, flat stacks and gaps. */
export function shelfBooks(k, x0, x1, y, z, maxH, d = 0.22, o = {}) {
  const R = k.R; let x = x0 + 0.005;
  const fill = o.fill ?? 0.93;
  while (x < x1 - 0.03) {
    const left = x1 - x, roll = R();
    if (roll < 1 - fill && left > 0.3) { x += R.range(0.06, 0.2); continue; }
    if (roll < 1 - fill + 0.07 && left > 0.34) { // flat stack
      const w = R.range(0.2, 0.28); let yy = y; const n = R.int(2, 5);
      for (let i = 0; i < n && yy - y < maxH - 0.08; i++) {
        const t = R.range(0.03, 0.055), ww = w * R.range(0.85, 1), cx = x + w / 2 + 0.01 + R.range(-0.01, 0.01), zz = z - R.range(0, 0.03);
        k.tf(cx - ww / 2 + ww, yy, zz, [0, 0, PI / 2], () => spineBook(k, 0, 0, 0, t, ww, d * 0.8, { ao: o.ao }));
        yy += t;
      }
      x += w + 0.03; continue;
    }
    if (roll < 1 - fill + 0.11 && left > 0.3) { // leaning books
      const h = maxH * R.range(0.75, 0.95), ang = R.range(0.2, 0.35), n = R.int(1, 3), lean = Math.sin(ang) * h;
      let xx = x + lean;
      for (let i = 0; i < n; i++) { const t = R.range(0.03, 0.05); if (xx + t > x1) break; k.tf(xx, y, z - 0.01, [0, 0, ang], () => spineBook(k, 0, 0, 0, t, h * R.range(0.95, 1), d * 0.85, { ao: o.ao })); xx += t / Math.cos(ang); }
      x = xx + 0.005; continue;
    }
    const run = R.int(3, 11), bh = maxH * R.range(0.68, 0.98), same = R() < 0.35, si = R.int(0, 15), c = bcol(R), st = R.range(0.03, 0.055), zz0 = z - R.range(0, 0.02);
    for (let i = 0; i < run; i++) {
      const t = same ? st : R.range(0.024, 0.065); if (x + t > x1) return;
      const h = same ? bh : Math.min(maxH, bh * R.range(0.86, 1.08));
      spineBook(k, x, y, same ? zz0 : z - R.range(0, 0.03), t - 0.0015, h, d * R.range(0.8, 1), { si: same ? si : undefined, c: same ? c : undefined, ao: o.ao, l: i === 0 || !same, r: i === run - 1 || !same });
      x += t;
    }
  }
}
/** Better closed book lying flat. w along x, h along z, spine at -x. */
export function tome(k, x, y, z, w = 0.18, t = 0.045, h = 0.26, o = {}) {
  const R = k.R, c = o.color ? T(o.color) : bcol(R), b = clamp(t * 0.09, 0.0025, 0.005), fine = o.fine;
  k.tf(x, y, z, o.rot || 0, () => {
    k.m(o.mat || 'leather', c); k.jitterUV();
    const seg = fine ? 2 : 1;
    k.rb(0, b / 2 + 0.0005, 0, w, b * 1.2, h, b * 0.5, seg);
    k.rb(0, t - b / 2 - 0.0005, 0, w, b * 1.2, h, b * 0.5, seg);
    // rounded spine
    const sx = -w / 2 + 0.002, bul = t * 0.28;
    const sp = (v, e = 0) => { const a = (v - 0.5) * PI; return [sx - Math.cos(a) * (bul + e) + 0.004, t / 2 + Math.sin(a) * (t / 2 + e)]; };
    k.surf(1, fine ? 10 : 5, (u, v) => { const p = sp(v); return [p[0], p[1], (u - 0.5) * h]; }, { face: [-1, 0, 0], uv: [h, t] });
    // page block, slightly concave fore-edge
    k.m('pages', o.pageTint || [0.92, 0.88, 0.8]);
    const ins = 0.005, px0 = sx + 0.004, px1 = w / 2 - ins, pz = h / 2 - ins, py0 = b * 1.1, py1 = t - b * 1.1;
    const fe = (v) => px1 - Math.sin(v * PI) * bul * 0.5;
    k.surf(1, 4, (u, v) => [fe(v), lerp(py0, py1, v), (u - 0.5) * 2 * pz], { face: [1, 0, 0], uv: (u, v) => [v * t, u * h] });
    for (const s of [-1, 1]) k.surf(1, 4, (u, v) => [lerp(px0, fe(v), u), lerp(py0, py1, v), s * pz], { face: [0, 0, s], uv: (u, v) => [v * t, u * w] });
    if (o.bands !== false) {
      k.m(o.mat || 'leather', mul(c, 1.15));
      const nb = t > 0.03 ? 4 : 2;
      for (let i = 0; i < nb; i++) {
        const zz = lerp(-h * 0.36, h * 0.36, i / (nb - 1));
        k.surf(2, 5, (u, v) => { const p = sp(v, u === 0.5 ? 0.0025 : 0); return [p[0], p[1], zz + (u - 0.5) * 0.008]; }, { face: [-1, 0, 0], uv: [0.01, t] });
      }
    }
    if (o.gilt !== false) {
      k.m('gold_old');
      const m = w * 0.1, yy = t + 0.0003, lw = 0.0025;
      const X0 = -w / 2 + m + 0.01, X1 = w / 2 - m, Z0 = -h / 2 + m, Z1 = h / 2 - m;
      k.rectXZ(X0, Z0, X1, Z0 + lw, yy); k.rectXZ(X0, Z1 - lw, X1, Z1, yy); k.rectXZ(X0, Z0, X0 + lw, Z1, yy); k.rectXZ(X1 - lw, Z0, X1, Z1, yy);
      if (o.clasp) for (const s of [-1, 1]) { k.rb(w / 2 - 0.01, t / 2, s * h * 0.25, 0.03, t + 0.004, 0.018, 0.002); }
      const r = w * 0.12; k.face([0.005, yy, -r * 1.3], [0.005 + r, yy, 0], [0.005, yy, r * 1.3], [0.005 - r, yy, 0], [0, 1, 0]);
    }
    if (o.ribbon) { k.m('cloth', T(o.ribbon)); k.surf(1, 4, (u, v) => [0.02 + (u - 0.5) * 0.012 + v * 0.01, Math.max(0.001, t * 0.5 * (1 - v * 1.3)), pz + v * 0.06], { face: [0, 1, 0.3], uv: [0.01, 0.06] }); }
  });
  k.uvOff = [0, 0];
  return y + t;
}
export function stack(k, x, y, z, n = 4, o = {}) {
  const R = k.R; let yy = y; const s0 = o.s || 1;
  for (let i = 0; i < n; i++) {
    const s = s0 * (1.2 - (i / Math.max(n, 3)) * 0.35) * R.range(0.92, 1.06), t = R.range(0.03, 0.07) * s0;
    yy = tome(k, x + R.range(-0.015, 0.015), yy, z + R.range(-0.015, 0.015), 0.18 * s, t, 0.26 * s, { rot: (o.rot || 0) + R.range(-0.35, 0.35) + (R() < 0.3 ? PI : 0), gilt: i === n - 1 || R() < 0.3, bands: o.bands, fine: o.fine });
  }
  return yy;
}
/** Open book with curved pages. Reader sits at +z. */
export function openTome(k, x, y, z, o = {}) {
  const w = o.w || 0.2, h = o.h || 0.28, c = o.color ? T(o.color) : bcol(k.R);
  k.tf(x, y, z, o.rot || 0, () => {
    const th = o.t || 0.035;
    const prof = (u) => 0.01 + th * (0.35 + 0.65 * Math.sin(Math.min(1, u * 2.2) * PI / 2)) * (1 - 0.35 * u) + th * 0.25 * Math.sin(u * PI);
    k.m('leather', c);
    for (const s of [-1, 1]) k.rb(s * (w / 2 + 0.004), 0.004, 0, w + 0.008, 0.008, h + 0.014, 0.003);
    k.m(o.mat || 'art_pages', o.tint || 1);
    const n = o.fine ? 20 : 10;
    for (const s of [-1, 1]) {
      k.surf(n, o.fine ? 6 : 1, (u, v) => [s * u * w, prof(u) + (o.fine ? 0.002 * Math.sin(v * 3 + s) * u : 0), (0.5 - v) * h], { face: [0, 1, 0], raw: true, uv: (u, v) => [0.5 + s * u * 0.5, v], pen: (u) => k.occ(0.55 + 0.45 * smoothstep(0, 0.15, u)) });
    }
    if (o.turn) { // a page lifting
      for (const f of [1, -1]) k.surf(10, 2, (u, v) => { const a = u * 1.3; return [Math.sin(a * 0.9 + 0.3) * u * w * 0.9 + 0.01, prof(0.1) + u * w * 0.75 * Math.cos(a * 0.8), (0.5 - v) * h * 0.98]; }, { face: [-f, 0.5 * f, 0], raw: true, uv: (u, v) => [0.5 + u * 0.5, v] });
    }
    k.m('pages', 0.9);
    for (const s of [-1, 1]) {
      for (const e of [-1, 1]) k.surf(n, 1, (u, v) => [s * u * w, lerp(0.008, prof(u), v), (e * h) / 2], { face: [0, 0, e], uv: (u, v) => [v * th, u * w] });
      k.face([s * w, 0.008, -h / 2], [s * w, 0.008, h / 2], [s * w, prof(1), h / 2], [s * w, prof(1), -h / 2], [s, 0, 0], [[0, 0], [0, h], [th, h], [th, 0]]);
    }
  });
}
export function scrollRoll(k, x, y, z, o = {}) {
  const L = o.l || 0.3, r = o.r || 0.024;
  k.tf(x, y + r, z, [0, o.rot || 0, PI / 2], () => {
    k.m('paper', o.tint || [0.95, 0.9, 0.8]);
    // spiral sheet
    const turns = 2.2;
    for (const f of [1, -1]) k.surf(22, 1, (u, v) => { const a = u * turns * TAU, rr = r * (0.55 + 0.45 * u) + (u > 0.93 ? (u - 0.93) * 0.05 : 0); return [Math.cos(a) * rr, (v - 0.5) * L, Math.sin(a) * rr]; }, { face: (p) => [p[0] * f, 0, p[2] * f], uv: [0.3, L], pen: (u) => k.occ(0.5 + 0.5 * u) });
    if (o.ribbon !== false) { k.m('cloth', T(o.ribbon || '#6a1c16')); k.cyl(0, -0.008, 0, r * 1.08, r * 1.08, 0.016, 10, 0); }
    if (o.knobs) { k.m('walnut'); for (const s of [-1, 1]) k.ball(0, s * (L / 2 + 0.012), 0, r * 0.6, 1, 6); }
  });
}

// ------------------------------------------------------------------ candles
/** Cluster of pillar candles of varied heights on a dish, with pooled wax. */
export function pillars(k, x, y, z, n = 3, o = {}) {
  const R = k.R, s = o.s || 1, spread = (o.spread || 0.06) * s;
  if (o.dish !== false) { k.m(o.mat || 'brass'); const r = spread + 0.06 * s; k.lathe2(x, y, z, [[0, 0], [r * 0.8, 0], [r, 0.014], [r * 0.97, 0.018], [r * 0.8, 0.006], [0, 0.006]], { seg: 16 }); }
  const a0 = R() * TAU;
  for (let i = 0; i < n; i++) {
    const a = a0 + (i / n) * TAU + R() * 0.4, d = n === 1 ? 0 : spread * R.range(0.8, 1.1);
    const h = (o.h || 0.2) * s * (i === 0 ? 1.15 : R.range(0.4, 0.95)), r = R.range(0.022, 0.034) * s;
    P.candle(k, x + Math.cos(a) * d, y + 0.006, z + Math.sin(a) * d, h, r, { pool: true, drips: 3, seg: 8, flame: o.flame || 1.5, lit: o.lit });
  }
}
/** Brass pricket / baluster candlestick. */
export function stick(k, x, y, z, o = {}) {
  const h = o.h || 0.2, s = h / 0.2;
  k.m(o.mat || 'brass');
  const pr = [[0, 0], [0.058, 0], [0.06, 0.006], [0.052, 0.012], [0.05, 0.018], [0.03, 0.03], [0.016, 0.05], [0.013, 0.07], [0.022, 0.085], [0.024, 0.095], [0.014, 0.11], [0.011, 0.15], [0.016, 0.165], [0.012, 0.175], [0.036, 0.188], [0.038, 0.194], [0.018, 0.192], [0.017, 0.205]];
  k.lathe2(x, y, z, pr.map(([r, v]) => [r * Math.sqrt(s), v * s]), { seg: 12, crease: 55 });
  P.candle(k, x, y + h, z, o.ch || 0.2, 0.012, { drips: 2, seg: 7, flame: o.flame || 1.2 });
}
/** Two-tier wrought iron corona. Origin at lower ring. */
export function corona(k, o = {}) {
  const r = o.r || 0.7, n = o.n || 12, drop = o.drop || 1.8, r2 = r * 0.52, y2 = 0.4;
  const ring = (R, y, hh) => k.lathe2(0, y, 0, [[R - 0.01, 0], [R + 0.01, 0], [R + 0.01, hh], [R - 0.01, hh], [R - 0.01, 0]], { seg: 40, crease: 30 });
  k.m('stu_iron');
  ring(r, 0, 0.055); ring(r2, y2, 0.04);
  k.m('bronze'); k.torus(0, 0.058, 0, r, 0.009, 40, 4); k.torus(0, -0.003, 0, r, 0.009, 40, 4); k.torus(0, y2 + 0.043, 0, r2, 0.008, 28, 4);
  k.m('stu_iron');
  k.lathe2(0, -0.42, 0, [[0, 0], [0.025, 0.07], [0.05, 0.14], [0.025, 0.22], [0.018, 0.36], [0.06, 0.44], [0.022, 0.54], [0.018, 0.8], [0.045, 0.84], [0.018, 0.9], [0.015, 1.45], [0.035, 1.5], [0.012, 1.56]], { seg: 10, crease: 60 });
  k.m('bronze'); k.ball(0, -0.28, 0, 0.06, 1.1, 12);
  k.m('stu_iron');
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU, c = Math.cos(a), s = Math.sin(a), Q = (u, v) => [c * u, v, s * u];
    k.pipe(bez(Q(0.03, -0.2), Q(r * 0.5, -0.3), Q(r * 0.9, -0.15), Q(r, 0.02), 8), 0.01, 4);
    k.pipe(bez(Q(r, 0.05), Q(r * 0.9, 0.33), Q(r * 0.6, 0.24), Q(r2, y2 + 0.02), 8), 0.008, 4);
    k.pipe(bez(Q(r2, y2 + 0.04), Q(r2 * 0.9, 0.78), Q(0.1, 0.78), Q(0.02, 1.05), 8), 0.008, 4);
    k.pipe(bez(Q(r * 0.3, -0.2), Q(r * 0.5, -0.05), Q(r * 0.75, -0.12), Q(r * 0.62, -0.02), 6), 0.006, 3);
    k.rod(Q(0.03, y2 + 0.02), Q(r2, y2 + 0.02), 0.007, 4);
  }
  k.m('bronze');
  for (let i = 0; i < n; i++) { const a = ((i + 0.5) / n) * TAU; k.tf(Math.cos(a) * (r + 0.01), 0.028, Math.sin(a) * (r + 0.01), Math.atan2(Math.cos(a), Math.sin(a)), () => star3(k, 0.026, 4, 0.012, 0.5)); }
  k.m('stu_iron');
  P.chain(k, [0, 1.1, 0], [0, drop, 0], 0.07); k.rod([0, 1.1, 0], [0, drop, 0], 0.008, 4);
  k.lathe2(0, drop - 0.08, 0, [[0.02, 0], [0.1, 0.06], [0.12, 0.1]], { seg: 12 });
  const cup = (x, y, z, ch) => { k.m('brass'); k.lathe2(x, y, z, [[0.01, 0], [0.045, 0.022], [0.045, 0.027], [0.02, 0.02], [0.02, 0.045]], { seg: 8 }); P.candle(k, x, y + 0.035, z, ch, 0.017, { drips: 1, seg: 6, flame: 1.6 }); };
  for (let i = 0; i < n; i++) { const a = (i / n) * TAU; cup(Math.cos(a) * r, 0.06, Math.sin(a) * r, k.R.range(0.13, 0.22)); }
  for (let i = 0; i < 6; i++) { const a = ((i + 0.5) / 6) * TAU; cup(Math.cos(a) * r2, y2 + 0.045, Math.sin(a) * r2, k.R.range(0.11, 0.18)); }
}
/** Wall sconce with two or three arms. */
export function wallSconce(k, o = {}) {
  const n = o.n || 2;
  k.m('brass');
  k.slab([[0, -0.16], [0.05, -0.06], [0.055, 0.05], [0, 0.16], [-0.055, 0.05], [-0.05, -0.06]], 0, 0.02, { bevel: 0.008 });
  k.ball(0, 0, 0.03, 0.025, 1, 8);
  for (let i = 0; i < n; i++) {
    const dx = n === 1 ? 0 : (i / (n - 1) - 0.5) * 0.17 * (n - 1), dy = n === 3 && i === 1 ? 0.08 : 0;
    k.m('brass');
    const L = o.reach || 0.24;
    k.pipe(bez([0, 0, 0.03], [dx * 0.4, -0.14, L * 0.8], [dx, -0.08, L], [dx, 0.04 + dy, L], 8), 0.009, 5);
    k.lathe2(dx, 0.03 + dy, L, [[0.01, 0], [0.045, 0.02], [0.045, 0.026], [0.018, 0.02], [0.018, 0.045]], { seg: 10 });
    P.candle(k, dx, 0.065 + dy, L, k.R.range(0.13, 0.2), 0.014, { drips: 2, seg: 6, flame: 1.4 });
  }
}

// ------------------------------------------------------------------ bookcase
/**
 * Built-in gothic bookcase. Back at z=0, front at z=d, centred on x.
 * o: {d, base (cupboard height), bays, arch, wood, fill}
 */
export function library(k, w, h, o = {}) {
  const d = o.d || 0.4, wood = o.wood || 'stu_oak', base = o.base ?? 0.8, R = k.R;
  const bays = o.bays || Math.max(1, Math.round(w / 1.05)), bw = w / bays, post = 0.09;
  const crown = o.crown ?? 0.22, top = h - crown;
  const bd = d + (base > 0 ? 0.1 : 0);
  k.m(wood); k.jitterUV();
  // back
  k.keep(() => { k.c(0.45); k.occ(0.5); k.rectXY(-w / 2, 0, w / 2, h, 0.01); });
  // lower cupboards
  if (base > 0) {
    k.m(wood, 0.9); k.bx(0, base / 2, bd / 2 - 0.02, w, base, bd - 0.04, 'zy');
    k.m(wood); k.rb(0, 0.06, bd / 2, w + 0.02, 0.12, bd + 0.01, 0.012, 1, 'yz');
    k.rb(0, base + 0.02, bd / 2 + 0.015, w + 0.04, 0.045, bd + 0.05, 0.014, 2, 'z');
    for (let b = 0; b < bays; b++) {
      const nd = bw > 0.8 ? 2 : 1, dw = (bw - 0.06) / nd;
      for (let i = 0; i < nd; i++) {
        const cx = -w / 2 + b * bw + 0.03 + dw * (i + 0.5), cy = (base + 0.12) / 2, dh = base - 0.18;
        k.m(wood, 0.9 + R() * 0.1); k.jitterUV();
        k.rb(cx, cy, bd - 0.035, dw - 0.015, dh, 0.03, 0.006, 1, 'z');
        panel(k, cx, cy, dw - 0.13, dh - 0.13, bd - 0.02, 0.018);
        k.m('brass'); k.ball(cx + (nd === 2 ? (i ? -1 : 1) : 1) * (dw / 2 - 0.05), cy + 0.05, bd - 0.005, 0.016, 1, 6);
      }
    }
  } else { k.rb(0, 0.06, d / 2, w, 0.12, d, 0.012, 1, 'yz'); }
  const y0 = base > 0 ? base + 0.042 : 0.12;
  // uprights with engaged shafts
  for (let b = 0; b <= bays; b++) {
    const x = clamp(-w / 2 + b * bw, -w / 2 + post / 2, w / 2 - post / 2);
    k.m(wood); k.jitterUV();
    k.rb(x, (y0 + top) / 2, d / 2, post, top - y0, d, 0.012, 1, 'zy');
    if (o.shafts !== false) {
      k.cyl(x, y0 + 0.1, d + 0.012, 0.024, 0.022, top - y0 - 0.55, 8, 0);
      k.rb(x, y0 + 0.05, d + 0.01, 0.08, 0.1, 0.06, 0.01);
      k.lathe2(x, top - 0.46, d + 0.012, [[0.022, 0], [0.032, 0.02], [0.026, 0.04], [0.045, 0.1], [0.045, 0.13], [0, 0.13]], { seg: 8 });
    }
  }
  // shelves per bay
  const inner = top - y0, archH = o.arch === false ? 0 : Math.min(0.42, bw * 0.4);
  const usable = inner - (archH ? archH * 0.55 : 0.02);
  const n = Math.max(1, Math.round(usable / (o.pitch || 0.4))), sh = usable / n;
  const shelves = [];
  for (let b = 0; b < bays; b++) {
    const xa = -w / 2 + b * bw + (b ? post / 2 : post), xb = -w / 2 + (b + 1) * bw - (b < bays - 1 ? post / 2 : post);
    for (let i = 0; i < n; i++) {
      const y = y0 + i * sh;
      if (i) { k.m(wood, 0.95); k.rb((xa + xb) / 2, y - 0.016, d / 2 - 0.01, xb - xa, 0.032, d - 0.03, 0.006, 1, 'zxX'); }
      const maxH = Math.min(0.34, sh - 0.06 - (i === n - 1 && archH ? 0.04 : 0));
      shelves.push({ xa, xb, y, i, b, maxH });
      if (o.skip && o.skip(b, i)) continue;
      if (o.curios !== false && i > 0 && i < 4 && xb - xa > 0.7 && R() < 0.13) {
        // a gap in the run holding a curio
        const gw = 0.3, gx = R() < 0.5 ? xa + 0.005 : xb - gw - 0.005;
        shelfBooks(k, gx < (xa + xb) / 2 ? gx + gw : xa + 0.005, gx < (xa + xb) / 2 ? xb - 0.005 : gx, y, d - 0.06, maxH, Math.min(0.25, d - 0.1), { fill: 1 });
        curio(k, gx + gw / 2, y, d - 0.17, Math.min(0.3, maxH));
        continue;
      }
      shelfBooks(k, xa + 0.005, xb - 0.005, y, d - 0.06, maxH, Math.min(0.25, d - 0.1), { ao: i === n - 1 ? 0.8 : 1, fill: o.fill });
    }
    // arched head spandrel
    if (archH) {
      const aw = xb - xa, acx = (xa + xb) / 2, spring = top - archH - 0.03;
      const head = archHead(aw, 'tudor', archH, 6).map(([x, y]) => [x + acx, y + spring]);
      k.m(wood); k.jitterUV();
      k.wall(xa, spring, xb, top, [{ pts: [[xa, spring - 0.01], ...head, [xb, spring - 0.01]] }], { z: d - 0.005 });
      k.reveal(head, d - 0.005, head, d - 0.05, { aoA: 0.9, aoB: 0.6 });
      k.archMould(head, [[0, -0.01], [0, 0.012], [0.015, 0.025], [0.035, 0.02], [0.045, 0]], d - 0.005);
      if (aw > 0.6) { k.keep(() => { k.m('gold_old'); for (const s of [-1, 1]) k.tf(acx + s * (aw / 2 - 0.09), top - 0.09, d - 0.005, [PI / 2, 0, 0], () => k.lathe2(0, 0, 0, [[0.035, 0], [0.03, 0.012], [0.012, 0.02], [0, 0.025]], { seg: 8 })); }); }
    }
  }
  // cornice
  k.m(wood); k.jitterUV();
  k.bx(0, top + crown / 2, d / 2 - 0.01, w, crown, d - 0.02, 'zy');
  if (o.frieze !== false) { k.course(-w / 2, w / 2, top + 0.005, [[0, 0], [0.012, 0.014], [0.026, 0.014], [0.036, 0]], d - 0.02); k.keep(() => { k.m('gold_old', 0.8); k.rectXY(-w / 2 + 0.02, top + 0.062, w / 2 - 0.02, top + 0.07, d - 0.018); }); }
  k.course(-w / 2 - 0.02, w / 2 + 0.02, top + 0.11, [[0, 0], [0.02, 0.03], [0.05, 0.04], [0.08, 0.09], [0.11, 0.1], [0.11, -0.05]].map(([a, b]) => [a * (crown - 0.11) / 0.11, b]), d - 0.01, { caps: true });
  if (o.crest) for (let b = 0; b <= bays; b++) { const x = clamp(-w / 2 + b * bw, -w / 2 + 0.05, w / 2 - 0.05); k.turn(x, h, d - 0.02, 0.04, 0.25, TURN.finial, 8); }
  k.uvOff = [0, 0];
  if (o.col !== false) k.mark('col', 0, 0, bd / 2, { sx: w, sy: h, sz: bd });
  return { shelves, ledge: y0, d, bd };
}

// ------------------------------------------------------------------ fireplace
/**
 * Grand gothic chimneypiece. Origin on the floor at the centre of the front face; +z into the room.
 * The body runs back to z = -back.
 */
export function chimneypiece(k, o = {}) {
  const w = o.w || 1.7, h = o.h || 1.35, jamb = o.jamb || 0.42, H = o.H || 5.4, back = o.back || 1.2, fd = o.fd || 0.62;
  const W = w + jamb * 2, hy = o.hearth ?? 0.14, top = hy + h + (o.lintel || 0.62);
  const st = o.stone || 'stu_trim', rise = w * 0.3;
  const out = opening(w, h, 'tudor', rise, 10).map(([x, y]) => [x, y + hy]);
  // hearth platform
  const hd = o.hd ?? 0.55;
  k.m('stu_hearth');
  const hp = [[-W / 2 - 0.15, -back], [W / 2 + 0.15, -back], [W / 2 + 0.15, hd - 0.15], [W / 2, hd], [-W / 2, hd], [-W / 2 - 0.15, hd - 0.15]];
  softPrism(k, hp, 0, hy, 0.025);
  // body
  k.m(o.body || 'stu_stone');
  for (const s of [-1, 1]) k.rectZY(-back, 0, 0, top, s * W / 2, s);
  k.m(st);
  k.wall(-W / 2, hy, W / 2, top, [{ pts: out.map(([x, y]) => [x, y <= hy + 1e-4 ? hy - 0.01 : y]) }], { z: 0, step: 0.4, pen: (x, y) => { const dd = Math.max(Math.abs(x) - w / 2, 0); k.dirt(saturate(1 - dd / 0.25) * 0.35 * smoothstep(hy, hy + h, y) + (y > hy + h ? saturate(1 - Math.abs(x) / (w * 0.6)) * 0.3 : 0)); } });
  // firebox
  k.keep(() => {
    const bk = out.map(([x, y]) => [x * 0.72, hy + (y - hy) * 1.05]);
    k.m('stu_firebrick', 0.8);
    const mid = out.map(([x, y], i) => [lerp(x, bk[i][0], 0.3), lerp(y, bk[i][1], 0.3)]);
    k.reveal(out, 0, mid, -fd * 0.3, { aoA: 1, aoB: 0.9 });
    k.reveal(mid, -fd * 0.3, bk, -fd, { aoA: 0.9, aoB: 0.7 });
    const bw = w * 0.36;
    k.gridXY(-bw, hy, bw, hy + h * 1.05, -fd, 6, 6, (x, y) => { k.dirt(0.3 + 0.7 * smoothstep(hy + 0.2, hy + h * 0.8, y)); k.occ(0.7); });
    k.pen(); k.m('soot'); k.rectXZ(-w / 2, -fd, w / 2, 0.01, hy + 0.003);
    // cast iron fireback
    k.m('iron', 0.8);
    const fw = w * 0.5, fh = h * 0.62, fb = opening(fw, fh, 'seg', fh * 0.25, 6).map(([x, y]) => [x, y + hy]);
    k.slab(fb, -fd, -fd + 0.025, { bevel: 0.01 });
    k.archMould(offset2(fb, -0.05), [[0, 0], [0.01, 0.012], [0.025, 0]], -fd + 0.025);
    k.tf(0, hy + fh * 0.5, -fd + 0.025, 0, () => { k.tbar(foil(0, 0, fw * 0.2, 6, 0.35, 5), 0.025, 0.015, 0, { loop: true }); k.tbar(circleCW(0, 0, fw * 0.26, 20), 0.02, 0.012, 0, { loop: true }); });
  });
  // moulded orders around the opening
  k.m(st);
  const mw = Math.min(0.2, jamb * 0.48);
  k.archMould(out, PROF.arch(mw / 0.58).map(([a, b]) => [a, b * 0.8]), 0);
  // hood mould with label stops
  const hood = offset2(out, mw + 0.01).filter((p) => p[1] > hy + h - rise - 0.05);
  k.archMould(hood, [[0, 0], [0.01, 0.06], [0.04, 0.09], [0.07, 0.07], [0.08, 0]], 0, { caps: true });
  for (const p of [hood[0], hood[hood.length - 1]]) k.blob(p[0] + Math.sign(p[0]) * 0.04, p[1] - 0.04, 0.05, 0.06, 0.07, 0.05, 0.2, p[0] * 3, 8);
  // spandrel roundels
  for (const s of [-1, 1]) {
    const cx = s * (w / 2 - 0.02), cy = hy + h + 0.1;
    k.tf(cx, cy, 0, 0, () => { k.tbar(circleCW(0, 0, 0.1, 18), 0.03, 0.03, 0, { loop: true }); k.tbar(foil(0, 0, 0.085, 3, 0.35, 6, PI / 2), 0.02, 0.025, 0, { loop: true }); });
  }
  // jamb piers with clustered shafts
  for (const s of [-1, 1]) {
    const x = s * (W / 2 - (jamb - mw) / 2 - 0.01), pw = jamb - mw - 0.02;
    k.m(st);
    k.rb(x, hy + 0.14, 0.07, pw + 0.04, 0.28, 0.2, 0.02);
    k.rb(x, hy + 0.3, 0.06, pw, 0.05, 0.17, 0.015);
    const y0 = hy + 0.32, y1 = top - 0.42;
    k.m('purbeck', 1);
    for (const [dx, dz, r] of [[0, 0.1, 0.045], [-0.075, 0.04, 0.032], [0.075, 0.04, 0.032]]) {
      if (Math.abs(dx) > pw / 2) continue;
      k.cyl(x + dx * Math.min(1, pw / 0.24), y0 + 0.06, dz, r, r, y1 - y0 - 0.2, 10, 0);
    }
    k.m(st);
    columnBase(k, x, y0, 0.08, 0.075, { seg: 12, h: 0.08 });
    capital(k, x, y1 - 0.18, 0.08, 0.08, 0.18, { seg: 12, leaves: 6 });
    k.torus(x, (y0 + y1) / 2, 0.08, 0.1, 0.018, 14, 4, { sz: 0.8 });
    k.rb(x, top - 0.33, 0.1, pw + 0.08, 0.18, 0.26, 0.025);
    k.rb(x, top - 0.2, 0.13, pw + 0.12, 0.1, 0.32, 0.02);
  }
  // frieze
  const fy0 = hy + h + mw + 0.1, fy1 = top - 0.2;
  if (fy1 - fy0 > 0.1) {
    k.m('stu_carved'); k.rb(0, (fy0 + fy1) / 2, 0.015, w + 0.1, fy1 - fy0, 0.04, 0.01, 1, 'z');
  }
  // mantel shelf
  k.m(o.mantel || st);
  const mp = [[-W / 2, -back], [-W / 2, 0.12], [W / 2, 0.12], [W / 2, -back]];
  // travelling -x side toward +z: S = T x up = (0,0,1)x(0,1,0) = -x => outward for side +1
  k.courseAlong(mp.map(([x, z]) => [x, top - 0.2, z]), [[0, 0], [0.03, 0.04], [0.06, 0.05], [0.1, 0.1], [0.15, 0.14], [0.17, 0.17], [0.25, 0.17], [0.27, 0.15]], { side: 1 });
  k.rectXZ(-W / 2 - 0.15, -back, W / 2 + 0.15, 0.27, top + 0.07);
  k.rectXZ(-W / 2, 0, W / 2, 0.13, top - 0.2, -1);
  const shelf = top + 0.07;

  // overmantel: panelled breast with a recess holding a gilded celestial relief
  const ow = W - 0.24, od = -0.1;
  if (o.over !== false) {
    k.m(o.body || 'stu_stone');
    k.bx(0, (shelf + H) / 2, (od - back) / 2, ow, H - shelf, od + back, 'zyY');
    const ph = Math.min(H - shelf - 0.75, o.overH || 2.15), pw = ow - 0.62, py = shelf + 0.3;
    const pr = Math.min(pw * 0.5, ph * 0.42);
    const po = opening(pw, ph, 'rise', pr, 12).map(([x, y]) => [x, y + py]);
    // projecting frame around the recess
    const fz0 = od + 0.09;
    k.m(st);
    k.wall(-ow / 2, shelf, ow / 2, py + ph + 0.28, [{ pts: po }], { z: fz0 });
    for (const s of [-1, 1]) k.rectZY(od, shelf, fz0, py + ph + 0.28, s * ow / 2, s);
    k.reveal(po, fz0, po, od + 0.005, { closed: true, aoA: 0.9, aoB: 0.6 });
    k.keep(() => {
      k.m('stu_night');
      k.poly(po, od + 0.006, 1);
      const cr = Math.min(pw * 0.44, ph * 0.37);
      k.occ(1);
      const cy = py + Math.max(ph * 0.5, cr + 0.2);
      k.tf(0, cy, od + 0.008, 0, () => celestial(k, cr));
      // scattered gilt stars in the field
      const RR = rng('field'); k.m('stu_gilt');
      for (let i = 0; i < 40; i++) {
        const x = RR.range(-pw / 2 + 0.1, pw / 2 - 0.1), y = RR.range(py + 0.1, py + ph - 0.1);
        if (Math.hypot(x, y - cy) < cr + 0.1 || y > outlineTop(po, x) - 0.1) continue;
        k.tf(x, y, od + 0.008, [0, 0, RR() * 3], () => star3(k, RR.range(0.015, 0.035), 4, 0.012, 0.35));
      }
    });
    k.m(st);
    k.archMould(po, PROF.arch(0.26), fz0);
    // gilt inner order
    k.keep(() => { k.m(o.inner || 'gilt'); k.archMould(offset2(po, -0.035), [[0, 0], [0.012, 0.02], [0.035, 0.02], [0.035, 0]], od + 0.008, { loop: true }); });
    // flanking shafts and pinnacles
    for (const s of [-1, 1]) {
      const x = s * (ow / 2 - 0.11);
      k.m(st);
      k.rb(x, shelf + 0.12, fz0 + 0.05, 0.2, 0.24, 0.14, 0.02, 1, 'z');
      k.m('purbeck'); k.cyl(x, shelf + 0.24, fz0 + 0.06, 0.045, 0.045, ph - 0.25, 10, 0);
      k.m(st); capital(k, x, shelf + ph - 0.01, fz0 + 0.06, 0.05, 0.16, { seg: 10, leaves: 5 });
      k.rb(x, shelf + ph + 0.2, fz0 + 0.06, 0.18, 0.1, 0.16, 0.015);
      pinnacle(k, x, shelf + ph + 0.25, fz0 + 0.06, 0.13, Math.min(0.75, H - shelf - ph - 0.7));
      k.tf(s * (pw / 2 - 0.16), py + ph - 0.12, fz0, 0, () => { k.tbar(circleCW(0, 0, 0.15, 20), 0.035, 0.035, 0, { loop: true }); k.tbar(foil(0, 0, 0.13, 4, 0.35, 6, PI / 4), 0.022, 0.03, 0, { loop: true }); k.ball(0, 0, 0.02, 0.03, 1, 6); });
    }
    // hood over the recess
    const hoodO = offset2(po, 0.17).filter((q) => q[1] > py + ph - pr - 0.02);
    k.archMould(hoodO, [[0, 0], [0.015, 0.07], [0.05, 0.1], [0.09, 0.07], [0.1, 0]], fz0, { caps: true });
    k.course(-ow / 2 - 0.02, ow / 2 + 0.02, py + ph + 0.28, [[0, 0.1], [0.04, 0.14], [0.1, 0.16], [0.14, 0.16], [0.2, 0]], od, { caps: true });
    // base course of the overmantel
    k.course(-ow / 2, ow / 2, shelf, [[0, 0.05], [0.1, 0.05], [0.14, 0.02], [0.16, 0]], fz0);
  }

  // fire basket, logs, embers
  const fz = -fd * 0.45, fw = w * 0.62;
  fireBed(k, 0, hy, fz, fw, o);
  k.mark('fire', 0, hy + 0.16, fz + 0.03, { w: fw * (o.fireW || 1.15), h: o.fireH || h * 0.82, d: fd * 0.45, light: o.light ?? 26, r: o.r || 11, off: fd * 0.45 + (o.off ?? 0.75), i: o.fi ?? 1.0, lc: o.lc, color: o.fireColor });
  // fender
  if (o.fender !== false) {
    k.m('brass');
    const fx = w / 2 + 0.12, fzz = Math.min(hd - 0.08, 0.36);
    const path = spline([[-fx, 0, 0.02], [-fx, 0, fzz * 0.7], [-fx + 0.12, 0, fzz], [0, 0, fzz + 0.03], [fx - 0.12, 0, fzz], [fx, 0, fzz * 0.7], [fx, 0, 0.02]], 5);
    k.sweep([[-0.008, 0], [-0.008, 0.1], [0.008, 0.1], [0.008, 0]], path.map((p) => [p[0], hy, p[2]]), { ref: [0, 1, 0], closed: true });
    k.pipe(path.map((p) => [p[0], hy + 0.2, p[2]]), 0.014, 6);
    for (let i = 2; i < path.length - 1; i += 4) k.rod([path[i][0], hy + 0.1, path[i][2]], [path[i][0], hy + 0.2, path[i][2]], 0.007, 4);
  }
  k.mark('col', 0, 0, -back / 2 + 0.05, { sx: W, sy: 3, sz: back + 0.1 });
  return { W, shelf, top, hy, shelfZ: 0.08, fz, hd };
}

export function fireBed(k, x, y, z, w, o = {}) {
  const R = rng(o.seed || 'firebed'), s = w / 1.0;
  k.keep(() => {
    // andirons
    for (const e of [-1, 1]) {
      const ax = x + e * w * 0.46;
      k.m('iron');
      k.rb(ax, y + 0.1, z - 0.02, 0.035, 0.04, 0.46, 0.008);
      k.pipe(spline([[ax - 0.1, y, z + 0.24], [ax - 0.05, y + 0.08, z + 0.22], [ax, y + 0.12, z + 0.21], [ax + 0.05, y + 0.08, z + 0.22], [ax + 0.1, y, z + 0.24]], 3), 0.016, 5);
      k.lathe2(ax, y + 0.1, z + 0.21, [[0.02, 0], [0.018, 0.1], [0.03, 0.13], [0.016, 0.17], [0.016, 0.3]], { seg: 8 });
      k.m('brass'); k.lathe2(ax, y + 0.38, z + 0.21, [[0.02, 0], [0.04, 0.02], [0.02, 0.04], [0.05, 0.08], [0.045, 0.12], [0.015, 0.15], [0.02, 0.17], [0, 0.22]], { seg: 10, crease: 60 });
    }
    k.m('iron');
    for (let i = 0; i < 7; i++) { const bx = x + (i / 6 - 0.5) * w * 0.8; k.pipe([[bx, y + 0.2, z - 0.2], [bx, y + 0.1, z - 0.14], [bx, y + 0.09, z + 0.12], [bx, y + 0.2, z + 0.17]], 0.01, 4); }
    k.rod([x - w * 0.46, y + 0.2, z + 0.17], [x + w * 0.46, y + 0.2, z + 0.17], 0.013, 5);
    // ember bed
    k.m('coal');
    k.surf(14, 8, (u, v) => { const q = Math.sin(u * PI) * Math.sin(v * PI); return [x + (u - 0.5) * w * 1.05, y + 0.01 + q * 0.14 + noise2(u * 8, v * 5, 2) * 0.025 * q, z + (v - 0.5) * 0.44]; }, { face: [0, 1, 0], uv: [w, 0.45], pen: (u, v) => k.dirt(0.08 + 0.85 * Math.pow(Math.sin(u * PI) * Math.sin(v * PI), 0.7)) });
    for (let i = 0; i < 16; i++) { const a = R() * TAU, r = Math.sqrt(R()); k.dirt(0.3 + 0.7 * (1 - r)); k.blob(x + Math.cos(a) * r * w * 0.45, y + 0.04 + (1 - r) * 0.1, z + Math.sin(a) * r * 0.18, 0.04, 0.03, 0.035, 0.3, i, 6); }
    // logs
    const logs = [[0, 0.19, 0.08, 0.05, 0.95, 0.07], [0.03, 0.2, -0.1, -0.06, 0.9, 0.075], [-0.05, 0.31, -0.02, 0.25, 0.75, 0.06], [0.1, 0.3, 0.03, -0.4, 0.65, 0.055], [-0.12, 0.4, -0.03, 0.1, 0.5, 0.05]];
    logs.forEach(([lx, ly, lz, a, L, r], i) => {
      const c = Math.cos(a) * L * w * 0.5, d = Math.sin(a) * L * w * 0.35, tilt = (R() - 0.5) * 0.08;
      const pts = []; for (let j = 0; j <= 5; j++) { const t = j / 5 * 2 - 1; pts.push([x + lx * s + c * t, y + ly + tilt * t + 0.01 * Math.sin(j * 2 + i), z + lz + d * t]); }
      k.m('ember');
      k.sweep(PROF.circ(r, 9).map(([p, q], j) => [p * (1 + 0.12 * Math.sin(j * 2.3 + i)), q * (j === 3 ? 0.7 : 1)]), pts, { closed: true, caps: true, crease: 70, scale: (t) => 1 - 0.15 * t + 0.06 * Math.sin(t * 9 + i), pen: (t) => k.dirt(0.12 + 0.75 * Math.sin(t * PI) * (i > 2 ? 0.7 : 1)) });
    });
  });
}
/** Log basket and fire irons. */
export function logPile(k) {
  const R = k.R;
  k.m('iron');
  k.torus(0, 0.25, 0, 0.3, 0.015, 20, 4, { sz: 0.75 });
  for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; k.pipe([[Math.cos(a) * 0.2, 0, Math.sin(a) * 0.15], [Math.cos(a) * 0.28, 0.1, Math.sin(a) * 0.21], [Math.cos(a) * 0.3, 0.25, Math.sin(a) * 0.225]], 0.01, 4); }
  const rows = [[4, 0.1], [3, 0.2], [2, 0.29]];
  for (const [n, y] of rows) for (let i = 0; i < n; i++) {
    const z = (i - (n - 1) / 2) * 0.1, L = R.range(0.2, 0.26), r = R.range(0.045, 0.055), dx = R.range(-0.03, 0.03);
    k.m('bark', 0.8 + R() * 0.2); k.pipe([[dx - L, y, z], [dx + L, y + R.range(-0.01, 0.01), z]], r, 7);
    k.m('pine', 0.8); for (const s of [-1, 1]) k.along([dx + s * L, y, z], [s, 0, 0], () => k.disc(0, 0, 0, r * 0.95, 7));
  }
}
export function fireIrons(k) {
  k.m('iron'); k.lathe2(0, 0, 0, [[0.12, 0], [0.12, 0.02], [0.03, 0.05], [0.012, 0.08], [0.012, 0.7]], { seg: 10 });
  k.torus(0, 0.66, 0, 0.07, 0.008, 12, 4);
  k.m('brass'); k.ball(0, 0.73, 0, 0.03, 1, 8);
  for (let i = 0; i < 3; i++) { const a = i * 2.1, x = Math.cos(a) * 0.07, z = Math.sin(a) * 0.07; k.m('iron'); k.rod([x, 0.08, z], [x, 0.66, z], 0.007, 4); k.m('brass'); k.turn(x, 0.6, z, 0.014, 0.12, TURN.baluster, 6); if (i === 0) { k.m('iron'); k.rb(x, 0.12, z, 0.09, 0.1, 0.01, 0.004); } }
}

// ------------------------------------------------------------------ soft furnishings
/** Plump cushion with piping. Lies in XZ. */
export function cushion(k, sx, sy, sz, o = {}) {
  const n = o.n || 10, seed = o.seed ?? k.R() * 10, pinch = o.pinch ?? 0.1;
  const F = (u, v, s) => {
    const a = u * 2 - 1, b = v * 2 - 1;
    const q = Math.max(0, (1 - a * a) * (1 - b * b)), kk = Math.pow(q, 0.5);
    const wr = (Math.sin(a * 11 + seed) * Math.sin(b * 9 + seed * 1.3)) * 0.06 * (1 - kk) + noise2(a * 2 + seed, b * 2, 4) * 0.06;
    const dent = o.button ? -0.25 * Math.exp(-(a * a + b * b) * 18) : 0;
    return [a * sx * 0.5 * (1 - pinch * (1 - b * b)), s * sy * 0.5 * Math.max(0, kk * (1 + wr) + dent * kk), b * sz * 0.5 * (1 - pinch * (1 - a * a))];
  };
  for (const s of [1, -1]) k.surf(n, n, (u, v) => F(u, v, s), { face: [0, s, 0], uv: [sx, sz], pen: (u, v) => k.occ(0.7 + 0.3 * Math.sin(u * PI) * Math.sin(v * PI)) });
  if (o.pipe) k.keep(() => {
    k.m(o.pipeMat || 'cloth', T(o.pipe));
    const pts = []; const m = 6;
    for (let i = 0; i < m; i++) pts.push(F(i / m, 0, 1)); for (let i = 0; i < m; i++) pts.push(F(1, i / m, 1));
    for (let i = 0; i < m; i++) pts.push(F(1 - i / m, 1, 1)); for (let i = 0; i <= m; i++) pts.push(F(0, 1 - i / m, 1));
    k.pipe(pts, 0.007, 4, { loop: true });
    if (o.tassel) for (const [u, v] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { const p = F(u, v, 1); k.ball(p[0], p[1], p[2], 0.018, 1, 6); }
  });
}
export function bolster(k, L, r, o = {}) {
  k.tf(0, 0, 0, [0, 0, PI / 2], () => {
    k.lathe2(0, -L / 2, 0, [[0, 0.03], [r * 0.5, 0.01], [r * 0.85, 0], [r, 0.05], [r * 1.03, L / 2], [r, L - 0.05], [r * 0.85, L], [r * 0.5, L - 0.01], [0, L - 0.03]], { seg: 14, crease: 80 });
    if (o.pipe) k.keep(() => { k.m('cloth', T(o.pipe)); for (const y of [-L / 2 + 0.03, L / 2 - 0.03]) k.torus(0, y, 0, r * 0.97, 0.008, 14, 4); for (const y of [-L / 2 + 0.03, L / 2 - 0.03]) k.ball(0, y, 0, 0.02, 1, 6); });
  });
}
/** Draped throw following a cross-section path [[x,y],...] extruded along z with folds. */
export function throwCloth(k, sect, width, o = {}) {
  const path = spline(sect, 5), n = path.length - 1, seed = o.seed ?? k.R() * 9, amp = o.amp ?? 0.02;
  const F = (u, v) => {
    const f = v * n, i = Math.min(n - 1, Math.floor(f)), t = f - i;
    const p = v2.lerp(path[i], path[i + 1], t), tg = v2.norm(v2.sub(path[i + 1], path[i])), nr = [-tg[1], tg[0]];
    const hang = Math.abs(tg[1]);
    const fold = (Math.sin(u * 14 + seed + v * 3) * 0.6 + Math.sin(u * 23 + seed * 2) * 0.4) * amp * (0.4 + hang * 1.4);
    const sg = o.flip ? -1 : 1;
    const off = (Math.abs(fold) * 0.8 + 0.008) * sg;
    return [p[0] + nr[0] * off, Math.max(0.01, p[1] + nr[1] * off), (u - 0.5) * width * (1 - 0.12 * hang) + Math.sin(v * 5 + seed) * 0.02];
  };
  let L = 0; for (let i = 0; i < n; i++) L += v2.len(v2.sub(path[i + 1], path[i]));
  for (const s of [1, -1]) k.surf(14, n, F, { flip: s < 0, uv: [width, L], pen: (u, v) => k.occ(0.8 + 0.2 * Math.sin(u * 14 + seed + v * 3)) });
}

/** Upholstered slab from a 2D outline in XY, thickness along z, puffed. */
export function pad(k, outline, th, o = {}) {
  let cx = 0, cy = 0; for (const q of outline) { cx += q[0]; cy += q[1]; } cx /= outline.length; cy /= outline.length;
  const n = outline.length, rings = o.rings || 6, puff = o.puff ?? 0.5;
  for (const s of [1, -1]) {
    k.surf(n, rings, (u, v, i) => {
      const q = outline[i % n], t = 1 - v; // 1 at rim
      const e = Math.sqrt(Math.max(0, 1 - t ** (o.sq || 5)));
      const bend = o.bend ? o.bend(lerp(cx, q[0], t), lerp(cy, q[1], t)) : 0;
      return [lerp(cx, q[0], t), lerp(cy, q[1], t), bend + s * th * 0.5 * (e * (1 - puff * 0.3) + puff * 0.3 * (1 - t * t))];
    }, { wrap: true, face: [0, 0, s], uv: (u, v, q) => [q[0], q[1]], pen: (u, v) => k.occ(0.78 + 0.22 * v) });
  }
}
const roundPoly = (pts, n = 4) => spline(pts, n, true).slice(0, -1);

/** Wingback or club armchair. Front +z. */
export function easyChair(k, o = {}) {
  const mat = o.mat || 'leather', c = o.color ? T(o.color) : [1, 1, 1], W = o.w || 0.9, D = 0.86, wing = o.wing !== false;
  k.m('walnut');
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.turn(sx * (W / 2 - 0.09), 0, sz * (D / 2 - 0.1), 0.034, 0.15, TURN.leg, 8);
  k.m(mat, c); k.jitterUV();
  k.keep(() => { k.aoK = 0.85; k.occ(1); k.soft(0, 0.25, 0, W - 0.08, 0.22, D - 0.06, 0.04, 0.008, { sub: 3 }); });
  const bh = o.back || (wing ? 1.18 : 0.92);
  k.tf(0, 0.28, -D / 2 + 0.13, [-0.17, 0, 0], () => {
    const hb = bh - 0.28, hw = W / 2 - 0.1;
    const out = roundPoly([[-hw, 0], [0, -0.02], [hw, 0], [hw, hb * 0.5], [hw * 0.97, hb * 0.86], [hw * 0.6, hb * 0.98], [0, hb * 1.02], [-hw * 0.6, hb * 0.98], [-hw * 0.97, hb * 0.86], [-hw, hb * 0.5]], 4);
    pad(k, out, 0.17, { rings: 7, bend: (x) => 0.05 * (x / hw) ** 2 });
    if (o.tuft !== false) k.keep(() => { k.c(mul(c, 0.55)); for (let r = 0; r < 3; r++) for (let i = 0; i < (r % 2 ? 2 : 3); i++) { const x = (i - (r % 2 ? 0.5 : 1)) * 0.17, y = hb * (0.42 + r * 0.17); if (y < hb - 0.12) k.ell(x, y, 0.088 + 0.05 * (x / hw) ** 2 - 0.012 * ((x / hw) ** 2 + ((y - hb / 2) / hb) ** 2 * 2), 0.013, 0.013, 0.008, 6); } });
  });
  for (const s of [-1, 1]) {
    const x = s * (W / 2 - 0.1);
    k.soft(x, 0.4, 0.01, 0.17, 0.4, D - 0.08, 0.05, 0.01, { sub: 3 });
    k.tf(x + s * 0.03, 0.6, 0, [PI / 2, 0, 0], () => k.lathe2(0, -D / 2 + 0.12, 0, [[0, 0], [0.08, 0.02], [0.105, 0.1], [0.105, D - 0.2], [0.112, D - 0.16], [0.1, D - 0.135], [0.07, D - 0.13], [0, D - 0.14]], { seg: 16, crease: 80 }));
    if (o.studs !== false) k.keep(() => { k.m('brass'); for (let i = 0; i < 14; i++) { const a = (i / 14) * TAU; k.ball(x + s * 0.03 + Math.cos(a) * 0.078, 0.6 + Math.sin(a) * 0.078, D / 2 - 0.012, 0.006, 1, 4); } });
    if (wing) k.tf(x - s * 0.01, 0.58, -0.33, [0, -PI / 2 + s * 0.22, 0], () => {
      const out = roundPoly([[-0.08, -0.1], [0.15, -0.05], [0.3, 0.04], [0.36, 0.16], [0.32, 0.3], [0.2, 0.42], [0.05, 0.5], [-0.08, 0.48], [-0.1, 0.2]], 4);
      pad(k, out, 0.11, { rings: 5, sq: 4 });
    });
  }
  k.soft(0, 0.41, 0.08, W - 0.37, 0.14, D - 0.24, 0.055, 0.022, { sub: 4 });
  if (o.piping) k.keep(() => { k.m(mat, mul(c, 0.8)); const pts = rrect(W - 0.39, D - 0.26, 0.05, 3).map(([a, b]) => [a, 0.455, b + 0.08]); pts.push(pts[0]); k.pipe(pts, 0.006, 4, { loop: true }); });
  if (o.pillow) { k.m(o.pillowMat || 'brocade', T(o.pillow)); k.tf(0.03, 0.67, -0.12, [1.22, 0.22, 0.1], () => cushion(k, 0.42, 0.15, 0.4, { pipe: o.pipe || PAL.ochre, button: true })); }
  if (o.throw) {
    k.m(o.throw, o.throwTint ? T(o.throwTint) : 1);
    k.tf(-W / 2 + 0.07, 0, 0.12, PI, () => throwCloth(k, [[-0.2, 0.5], [-0.13, 0.6], [-0.09, 0.69], [0, 0.715], [0.09, 0.69], [0.125, 0.6], [0.12, 0.42], [0.13, 0.26]], 0.36, { amp: 0.012 }));
  }
  k.uvOff = [0, 0];
  if (o.mark !== false) k.mark('seat', 0, 0, 0.08, { seat: 'chair', h: 0.48 });
  k.mark('col', 0, 0, 0, { sx: W, sy: 0.8, sz: D });
}

/** Low round occasional table. */
export function sideTable(k, r = 0.32, h = 0.6, o = {}) {
  k.m(o.wood || 'walnut'); k.jitterUV();
  k.lathe2(0, h - 0.035, 0, [[0, 0], [r - 0.01, 0], [r, 0.012], [r, 0.025], [r - 0.01, 0.035], [0, 0.035]], { seg: 28, crease: 50 });
  k.lathe2(0, h - 0.1, 0, [[r * 0.7, 0], [r * 0.72, 0.07]], { seg: 20 });
  k.lathe2(0, h - 0.1, 0, [[0, 0], [r * 0.7, 0]], { seg: 20 });
  k.turn(0, 0.16, 0, 0.05, h - 0.26, spline(TURN.baluster, 2), 12);
  for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU + 0.5, c = Math.cos(a), s = Math.sin(a), L = r * 0.85; k.sweep(PROF.rect(0.045, 0.05, 0.3), bez([0, 0.22, 0], [c * L * 0.4, 0.24, s * L * 0.4], [c * L * 0.6, 0.03, s * L * 0.6], [c * L, 0.025, s * L], 7), { closed: true, caps: true, crease: 70, scale: (t) => 1.2 - 0.5 * t }); }
  k.uvOff = [0, 0];
  k.mark('cyl', 0, 0, 0, { r, h });
  return h;
}

/** Long library table with turned legs and stretchers. */
export function libraryTable(k, w = 2.2, d = 1.0, h = 0.78, o = {}) {
  const wood = o.wood || 'stu_oak';
  k.m(wood); k.jitterUV();
  k.tf(0, h - 0.05, 0, 0, () => mouldSlab(k, rrect(w, d, 0.04, 3), [[-0.03, 0], [-0.01, 0.008], [0, 0.02], [0, 0.035], [-0.008, 0.05]], { bottom: true }));
  const ix = w / 2 - 0.14, iz = d / 2 - 0.12;
  for (const s of [-1, 1]) { k.rb(0, h - 0.11, s * iz, ix * 2, 0.12, 0.035, 0.006); k.rb(s * ix, h - 0.11, 0, 0.035, 0.12, iz * 2, 0.006); }
  for (const s of [-1, 1]) for (const f of [-0.5, 0.5]) { k.m(wood); k.rb(f * ix, h - 0.11, s * (iz + 0.02), ix * 0.7, 0.085, 0.015, 0.005); k.m('brass'); k.ball(f * ix, h - 0.11, s * (iz + 0.04), 0.015, 1, 6); }
  k.m(wood);
  const leg = spline([[0.6, 0], [0.9, 0.04], [0.6, 0.1], [0.55, 0.2], [0.8, 0.3], [1.25, 0.48], [1.1, 0.62], [0.6, 0.78], [0.9, 0.84], [0.6, 0.9], [1, 1]], 2);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const x = sx * ix, z = sz * iz;
    k.rb(x, h - 0.12, z, 0.1, 0.14, 0.1, 0.01);
    k.turn(x, 0.2, z, 0.05, h - 0.39, leg, 12);
    k.rb(x, 0.15, z, 0.1, 0.1, 0.1, 0.01);
    k.lathe2(x, 0, z, [[0.03, 0], [0.05, 0.04], [0.045, 0.08], [0.035, 0.1]], { seg: 10 });
  }
  for (const s of [-1, 1]) k.rb(s * ix, 0.15, 0, 0.05, 0.06, iz * 2, 0.01);
  k.rb(0, 0.15, 0, ix * 2, 0.06, 0.06, 0.012);
  k.uvOff = [0, 0];
  k.mark('col', 0, 0, 0, { sx: w, sy: h, sz: d });
  return h;
}

/** Rug with thickness, slight waviness and fringe. */
export function carpet(k, x, z, w, d, mat, rot = 0, o = {}) {
  k.tf(x, 0, z, rot, () => {
    const y = o.y || 0.014;
    k.m(mat, o.tint || 1);
    const n = 10;
    k.surf(n, n, (u, v) => { const e = Math.min(u, 1 - u, v, 1 - v); return [(u - 0.5) * w, y * (0.4 + 0.6 * smoothstep(0, 0.03, e)) + 0.003 * noise2(u * 5, v * 5, 3) * smoothstep(0, 0.1, e), (0.5 - v) * d]; }, { face: [0, 1, 0], raw: true, uv: o.swap ? (u, v) => [v, 1 - u] : [1, 1] });
    k.m('cloth', T(o.edge || '#2e1c18')); k.bx(0, y * 0.2, 0, w, y * 0.4, d, 'yY');
    if (o.fringe !== false) {
      k.m('linen', 0.6);
      const along = o.swap ? d : w;
      for (const s of [-1, 1]) for (let f = -along / 2 + 0.02; f < along / 2 - 0.02; f += 0.025) {
        const L = 0.06 + k.R() * 0.02, j = (k.R() - 0.5) * 0.015;
        if (o.swap) k.face([s * w / 2, 0.005, f], [s * w / 2, 0.005, f + 0.014], [s * (w / 2 + L), 0.003, f + 0.014 + j], [s * (w / 2 + L), 0.003, f + j], [0, 1, 0]);
        else k.face([f, 0.005, s * d / 2], [f + 0.014, 0.005, s * d / 2], [f + 0.014 + j, 0.003, s * (d / 2 + L)], [f + j, 0.003, s * (d / 2 + L)], [0, 1, 0]);
      }
    }
  });
}

/** Heavy tied-back curtain. Origin at floor below the outer edge side; hangs in XY. s=+1 means gathered toward +x. */
export function curtain(k, w, h, s, o = {}) {
  const tie = o.tie ?? 0.3, folds = o.folds || 7, seed = k.R() * 10;
  const g = (v) => v > tie ? lerp(0.32, 1, Math.pow((v - tie) / (1 - tie), 0.75)) : lerp(0.55, 0.32, Math.pow(v / tie, 0.7));
  const F = (u, v) => {
    const gg = g(v), x = s * (w / 2) - s * u * w * gg; // u=0 at outer edge
    const ph = u * folds * TAU + seed;
    const amp = 0.045 + 0.05 * (1 - gg) + 0.02 * (1 - v);
    const f = Math.sin(ph + Math.sin(v * 4 + seed) * 0.5) + 0.3 * Math.sin(ph * 2.1 + 1);
    const pool = v < 0.03 ? (0.03 - v) * 2 : 0;
    return [x - s * pool * u, v * h, f * amp + pool + 0.03 * Math.sin(v * PI)];
  };
  for (const f of [1, -1]) k.surf(folds * 6, 18, F, { face: [0, 0, f], uv: [w * 1.5, h], pen: (u, v) => { const q = Math.sin(u * folds * TAU + seed + Math.sin(v * 4 + seed) * 0.5) * f; k.occ(0.55 + 0.45 * saturate(0.5 + 0.5 * q)); k.sway(0.15 * (1 - v) * (v < tie ? 1 : 0.3)); } });
  k.keep(() => {
    k.m('cloth', T(o.tieCol || PAL.ochre));
    const gw = w * g(tie), cx = s * (w / 2) - s * gw / 2, y = tie * h;
    const pts = []; for (let i = 0; i <= 20; i++) { const a = (i / 20) * TAU; pts.push([cx + Math.cos(a) * (gw / 2 + 0.02), y - 0.04 * Math.max(0, -s * Math.cos(a)) + 0.03, 0.03 + Math.sin(a) * 0.115]); }
    k.pipe(pts, 0.016, 6, { loop: true });
    const tx = cx - s * (gw / 2);
    k.pipe([[tx, y, 0.06], [tx - s * 0.02, y - 0.14, 0.1]], 0.01, 4);
    k.lathe2(tx - s * 0.02, y - 0.3, 0.1, [[0.035, 0], [0.03, 0.08], [0.015, 0.12], [0.025, 0.14], [0, 0.17]], { seg: 8 });
  });
}

/** Framed picture with a deeper moulded frame. */
export function framed(k, w, h, mat, o = {}) {
  k.m(mat, o.tint || 1);
  const a = k.vertex(-w / 2, -h / 2, 0.025, 0, 0, 1, 0, 0); k.vertex(w / 2, -h / 2, 0.025, 0, 0, 1, 1, 0); k.vertex(w / 2, h / 2, 0.025, 0, 0, 1, 1, 1); k.vertex(-w / 2, h / 2, 0.025, 0, 0, 1, 0, 1); k.q(a, a + 1, a + 2, a + 3);
  const f = o.frame || Math.max(0.05, Math.min(w, h) * 0.1);
  k.m(o.frameMat || 'gilt');
  k.mould([[0, -h / 2], [-w / 2, -h / 2], [-w / 2, h / 2], [w / 2, h / 2], [w / 2, -h / 2]], [[-0.005, 0.02], [0, 0.045], [f * 0.2, 0.05], [f * 0.35, 0.04], [f * 0.7, 0.075], [f * 0.9, 0.07], [f, 0.05], [f, 0]], 0, { loop: true, inside: [f * 0.5, -0.05], crease: 50 });
}

/** Rolling library ladder leaning toward -z. */
export function libLadder(k, h, lean = 0.22) {
  k.m('stu_oak'); k.jitterUV();
  k.tf(0, 0, 0, [-lean, 0, 0], () => {
    for (const s of [-1, 1]) { k.rb(s * 0.22, h / 2, 0, 0.035, h, 0.08, 0.008); k.m('brass'); k.tf(s * 0.22, 0.04, 0.03, [0, 0, PI / 2], () => k.cyl(0, -0.01, 0, 0.04, 0.04, 0.02, 10, 3)); k.m('stu_oak'); }
    for (let y = 0.3; y < h - 0.1; y += 0.28) k.rb(0, y, 0, 0.42, 0.025, 0.09, 0.006);
  });
  k.uvOff = [0, 0];
}

// ------------------------------------------------------------------ more pieces
/** Cushioned slab following an arbitrary plan outline (top at y1). */
export function padSlab(k, outline, y0, y1, e = 0.05, o = {}) {
  const h = y1 - y0, prof = [];
  const n = 5;
  prof.push([-e * 0.6, y0]);
  for (let i = 0; i <= n; i++) { const a = -PI / 2 + (i / n) * PI / 2; prof.push([-e * 0.6 + Math.cos(a) * e * 0.6, y0 + e * 0.6 + Math.sin(a) * e * 0.6]); }
  for (let i = 0; i <= n; i++) { const a = (i / n) * PI / 2; prof.push([-e + Math.cos(a) * e, y1 - Math.min(e, h * 0.6) + Math.sin(a) * Math.min(e, h * 0.6)]); }
  mouldSlab(k, outline, prof.filter((p, i) => i === 0 || Math.hypot(p[0] - prof[i - 1][0], p[1] - prof[i - 1][1]) > 1e-5), { crease: 80, ...o });
}
/** Round the corners of a plan polygon. */
export function fillet(pts, r, n = 4) {
  const out = [], N = pts.length;
  for (let i = 0; i < N; i++) {
    const a = pts[(i - 1 + N) % N], b = pts[i], c = pts[(i + 1) % N];
    const rr = Array.isArray(r) ? r[i] : r;
    if (rr <= 0) { out.push(b); continue; }
    const la = v2.len(v2.sub(a, b)), lc = v2.len(v2.sub(c, b)), d = Math.min(rr, la * 0.45, lc * 0.45);
    const p = v2.lerp(b, a, d / la), q = v2.lerp(b, c, d / lc);
    out.push(...qbez(p, b, q, n));
  }
  return out;
}
export function footstool(k, o = {}) {
  const w = o.w || 0.6, d = o.d || 0.45, h = o.h || 0.4;
  k.m('walnut');
  for (const a of [-1, 1]) for (const b of [-1, 1]) k.turn(a * (w / 2 - 0.06), 0, b * (d / 2 - 0.06), 0.028, h - 0.14, TURN.leg, 8);
  k.rb(0, h - 0.14, 0, w - 0.04, 0.05, d - 0.04, 0.01);
  k.m(o.mat || 'stu_leather', o.color ? T(o.color) : 1);
  k.soft(0, h - 0.06, 0, w, 0.13, d, 0.05, 0.02);
}
/** Upholstered settee, front +z. */
export function settee(k, o = {}) {
  const n = o.n || 2, W = 0.68 * n + 0.36, D = 0.85, mat = o.mat || 'stu_green', c = o.color ? T(o.color) : [1, 1, 1];
  k.m('walnut');
  for (const sx of [-1, 0, 1]) for (const sz of [-1, 1]) k.turn(sx * (W / 2 - 0.1), 0, sz * (D / 2 - 0.1), 0.035, 0.15, TURN.leg, 8);
  k.m(mat, c); k.jitterUV();
  k.keep(() => { k.aoK = 0.85; k.occ(1); k.soft(0, 0.25, 0, W - 0.06, 0.22, D - 0.06, 0.04, 0.008, { sub: 3 }); });
  const hb = (o.back || 0.95) - 0.28, hw = W / 2 - 0.08;
  k.tf(0, 0.28, -D / 2 + 0.12, [-0.14, 0, 0], () => pad(k, roundPoly([[-hw, 0], [0, -0.02], [hw, 0], [hw, hb * 0.5], [hw * 0.96, hb * 0.85], [hw * 0.5, hb * 0.92], [0, hb * 1.05], [-hw * 0.5, hb * 0.92], [-hw * 0.96, hb * 0.85], [-hw, hb * 0.5]], 5), 0.18, { rings: 7, sq: 7 }));
  for (const s of [-1, 1]) {
    const x = s * (W / 2 - 0.1);
    k.soft(x, 0.4, 0.01, 0.17, 0.4, D - 0.08, 0.05, 0.01, { sub: 3 });
    k.tf(x + s * 0.03, 0.6, 0, [PI / 2, 0, 0], () => k.lathe2(0, -D / 2 + 0.1, 0, [[0, 0], [0.08, 0.02], [0.105, 0.1], [0.105, D - 0.18], [0.112, D - 0.14], [0.1, D - 0.115], [0.07, D - 0.11], [0, D - 0.12]], { seg: 14, crease: 80 }));
  }
  const iw = W - 0.38, cw = iw / n;
  for (let i = 0; i < n; i++) { const x = -iw / 2 + cw * (i + 0.5); k.soft(x, 0.41, 0.08, cw - 0.01, 0.14, D - 0.24, 0.055, 0.02, { sub: 3 }); if (o.mark !== false) k.mark('seat', x, 0, 0.08, { seat: 'sofa', h: 0.48 }); }
  (o.pillows || [PAL.ochre, PAL.oxblood]).forEach((pc, i) => { const s = i ? 1 : -1; k.m('brocade', T(pc)); k.tf(s * (iw / 2 - 0.24), 0.66, -0.12, [1.2, -s * 0.35, s * 0.1], () => cushion(k, 0.42, 0.15, 0.42, { pipe: PAL.cream })); });
  k.uvOff = [0, 0];
  k.mark('col', 0, 0, 0, { sx: W, sy: 0.8, sz: D });
}
/** Terrestrial globe on a tripod stand. */
export function globeStand(k, o = {}) {
  const r = o.r || 0.3, h = o.h || 0.95;
  k.m('walnut');
  k.lathe2(0, h - 0.015, 0, [[r * 1.08, 0], [r * 1.38, 0], [r * 1.4, 0.015], [r * 1.38, 0.03], [r * 1.08, 0.03], [r * 1.08, 0]], { seg: 40, crease: 40 });
  k.m('paper', 0.8); k.disc(0, h + 0.016, 0, r * 1.33, 40, 1, r * 1.13);
  k.m('walnut');
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * TAU + 0.3, x = Math.cos(a) * r * 1.24, z = Math.sin(a) * r * 1.24;
    k.turn(x, 0.12, z, 0.035, h - 0.13, spline(TURN.baluster, 2), 10);
    k.ball(x, 0.06, z, 0.05, 1.2, 8);
    k.sweep(PROF.rect(0.04, 0.04, 0.3), qbez([x, 0.25, z], [x * 0.5, 0.22, z * 0.5], [0, 0.3, 0], 6), { closed: true });
  }
  k.turn(0, 0.28, 0, 0.04, 0.2, TURN.finial, 8);
  k.tf(0, h, 0, [0, o.rot || 0.6, 0.41], () => {
    k.m(o.mat || 'stu_globe');
    k.surf(40, 24, (u, v) => { const a = u * TAU, b = (v - 0.5) * PI; return [Math.cos(a) * Math.cos(b) * r, Math.sin(b) * r, -Math.sin(a) * Math.cos(b) * r]; }, { wrap: true, raw: true, face: (p) => p });
    k.m('brass');
    k.tf(0, 0, 0, [PI / 2, 0, 0], () => k.lathe2(0, -0.006, 0, [[r * 1.04, 0], [r * 1.12, 0], [r * 1.12, 0.012], [r * 1.04, 0.012], [r * 1.04, 0]], { seg: 48, crease: 40 }));
    k.rod([0, -r * 1.15, 0], [0, r * 1.15, 0], 0.007, 6);
  });
  k.mark('cyl', 0, 0, 0, { r: r * 1.35, h: h + r });
}
/** Wicker basket of scrolls. */
export function scrollBasket(k) {
  const R = k.R;
  k.m('wicker'); k.lathe2(0, 0, 0, [[0, 0], [0.16, 0], [0.2, 0.36], [0.185, 0.36], [0.15, 0.03], [0, 0.03]], { seg: 18, crease: 50 });
  k.torus(0, 0.36, 0, 0.195, 0.018, 18, 5);
  for (let i = 0; i < 9; i++) {
    const a = i * 2.4, d = 0.04 + 0.1 * Math.sqrt(i / 9), L = R.range(0.45, 0.65);
    k.along([Math.cos(a) * d * 0.7, 0.05, Math.sin(a) * d * 0.7], [Math.cos(a) * d * 1.2, 1, Math.sin(a) * d * 1.2], () => {
      k.m('paper', [0.9, 0.85 - R() * 0.1, 0.75 - R() * 0.1]); k.cyl(0, 0, 0, 0.025, 0.025, L, 8, 0);
      k.lathe2(0, L - 0.03, 0, [[0.025, 0.03], [0.012, 0.0]], { seg: 8 });
      if (i % 2) { k.m('cloth', T(R.pick([PAL.oxblood, PAL.moss, PAL.navy]))); k.cyl(0, L - 0.15, 0, 0.027, 0.027, 0.015, 8, 0); }
    });
  }
}
/** Gilded celestial relief for the overmantel, in XY facing +z, centred at origin. */
export function celestial(k, r) {
  const disc = (rr, z, seg = 48) => { const c = k.vertex(0, 0, z, 0, 0, 1, 0, 0); for (let i = 0; i <= seg; i++) { const a = (i / seg) * TAU; k.vertex(Math.cos(a) * rr, Math.sin(a) * rr, z, 0, 0, 1, Math.cos(a) * rr, Math.sin(a) * rr); } for (let i = 0; i < seg; i++) k.t(c, c + 1 + i, c + 2 + i); };
  const ringB = (rr, w, d, z = 0, n = 48) => k.tbar(circleCW(0, 0, rr, n), w, d, z, { loop: true });
  k.m('stu_night'); disc(r, 0.004);
  k.m('stu_gilt'); ringB(r, r * 0.075, 0.05); ringB(r * 0.8, r * 0.03, 0.03); ringB(r * 1.08, r * 0.015, 0.015);
  k.m('stu_gilt');
  for (let i = 0; i < 60; i++) { const a = (i / 60) * TAU, l = i % 5 ? 0.05 : 0.17, c = Math.cos(a), s = Math.sin(a); k.tf(c * r * (0.965 - l / 2), s * r * (0.965 - l / 2), 0.01, [0, 0, a], () => k.bx(0, 0, 0, r * l, r * (i % 5 ? 0.01 : 0.02), 0.012, 'z')); }
  // zodiac roundels
  for (let i = 0; i < 12; i++) { const a = ((i + 0.5) / 12) * TAU; k.tf(Math.cos(a) * r * 0.875, Math.sin(a) * r * 0.875, 0.012, 0, () => star3(k, r * 0.045, 4 + (i % 3), 0.014)); }
  // orbits
  k.m('stu_gilt');
  for (const [q, rot] of [[0.62, 0.4], [0.45, -0.5], [0.3, 1.2]]) {
    const pts = arc2(0, 0, r * q, 0, TAU, 40, r * q * 0.42).map(([x, y]) => [x * Math.cos(rot) - y * Math.sin(rot), x * Math.sin(rot) + y * Math.cos(rot), 0.02]);
    k.pipe(pts, r * 0.011, 5, { loop: true });
    const p = pts[Math.floor(q * 50) % 40]; k.ball(p[0], p[1], 0.035, r * 0.04, 1, 10);
  }
  // sun
  k.m('stu_gilt');
  k.tf(0, 0, 0.02, 0, () => { star3(k, r * 0.3, 16, 0.035, 0.5); k.tf(0, 0, 0.02, [0, 0, 0.2], () => star3(k, r * 0.2, 8, 0.03, 0.55)); });
  k.ell(0, 0, 0.06, r * 0.09, r * 0.09, r * 0.05, 14);
  // crescent moon
  k.tf(r * 0.42, r * 0.45, 0.02, [0, 0, 0.6], () => {
    const m = r * 0.14, a0 = Math.acos(0.45), pts = [...arc2(0, 0, m, a0, TAU - a0, 16), ...arc2(m * 0.45, 0, Math.sin(a0) * m, PI * 1.5, PI * 0.5, 12).slice(1, -1)];
    k.m('silver', 0.9); k.slab(pts, 0, 0.02, { bevel: 0.006 });
  });
  const R = rng('celestial'); k.m('stu_gilt');
  for (let i = 0; i < 26; i++) { const a = R() * TAU, d = r * R.range(0.33, 0.74); k.tf(Math.cos(a) * d, Math.sin(a) * d, 0.006, [0, 0, R()], () => star3(k, r * R.range(0.012, 0.03), R() < 0.5 ? 4 : 5, 0.01)); }
}
export function star3(k, r, n = 5, d = 0.02, inner = 0.45) {
  const c = [0, 0, d];
  for (let i = 0; i < n * 2; i++) {
    const a0 = (i / (n * 2)) * TAU, a1 = ((i + 1) / (n * 2)) * TAU, r0 = i % 2 ? r * inner : r, r1 = i % 2 ? r : r * inner;
    k.face(c, [Math.cos(a0) * r0, Math.sin(a0) * r0, 0], [Math.cos(a1) * r1, Math.sin(a1) * r1, 0], null, [0, 0, 1]);
  }
}

/** Small object for a gap on a shelf. */
export function curio(k, x, y, z, h = 0.28) {
  const R = k.R, t = R.int(0, 5);
  k.keep(() => {
    k.pen();
    if (t === 0) P.hourglass(k, x, y, z, h * 0.8);
    else if (t === 1) P.vase(k, x, y, z, { h: h * 0.9, color: R.pick(['#3a4a5e', '#6a3a2a', '#a89c84', '#3a5040']), urn: R() < 0.5 });
    else if (t === 2) { const top = stack(k, x, y, z, 3, { s: 0.8, rot: PI / 2 }); P.skull(k, x, top, z, 0.85, R.range(-0.5, 0.5)); }
    else if (t === 3) { k.m('walnut'); k.turn(x, y, z, 0.04, 0.08, TURN.baluster, 8); P.armillary(k, x, y + 0.17, z, 0.09, { seg: 16 }); }
    else if (t === 4) { for (let i = 0; i < 5; i++) { const row = i < 3 ? 0 : 1, j = row ? i - 3 : i; scrollRoll(k, x + (j - (row ? 0.5 : 1)) * 0.06, y + row * 0.048, z, { rot: PI / 2 + R.range(-0.08, 0.08), l: 0.24, r: 0.028, ribbon: R.pick([PAL.oxblood, PAL.moss, PAL.navy]) }); } }
    else { P.bottle(k, x - 0.06, y, z, { color: '#2c4a3a', s: 0.8 }); P.bottle(k, x + 0.06, y, z + 0.02, { color: '#5a3a1a', flask: true, s: 1.1 }); }
  });
}

/** Shelving that wraps around an arched doorway. Frame: door centre at x=0 on the wall, +z out. */
export function archShelves(k, x0, x1, top, out, o = {}) {
  const d = o.d || 0.36, pad = o.pad || 0.24, wood = 'stu_oak', pitch = o.pitch || 0.4, base = o.base ?? 0.8;
  const outer = offset2(out, pad), band = offset2(outer, 0.08);
  let apex = 0; for (const q of band) apex = Math.max(apex, q[1]);
  const block = (y) => { if (y >= apex) return 0; let m = 0; for (let i = 0; i < band.length - 1; i++) { const a = band[i], b = band[i + 1]; if ((a[1] - y) * (b[1] - y) <= 0 && a[1] !== b[1]) m = Math.max(m, Math.abs(lerp(a[0], b[0], (y - a[1]) / (b[1] - a[1])))); } return m; };
  const b0 = block(0.01);
  k.m(wood, 0.45); k.occ(0.5);
  k.wall(x0, 0, x1, top, [{ pts: outer.map(([x, y]) => [x, y < 1e-3 ? -0.01 : y]) }], { z: 0.01 });
  k.occ(1); k.m(wood); k.jitterUV();
  // lining that follows the arch
  k.reveal(outer, d, outer, 0, { aoA: 1, aoB: 0.75 });
  k.reveal(band, d, band, 0, { out: true });
  for (let i = 0; i < outer.length - 1; i++) k.face([...outer[i], d], [...outer[i + 1], d], [...band[i + 1], d], [...band[i], d], [0, 0, 1]);
  k.archMould(offset2(outer, 0.01), [[0, 0], [0.012, 0.022], [0.035, 0.03], [0.055, 0.018], [0.065, 0]], d);
  k.keep(() => { k.m('gold_old'); k.tf(0, apex + 0.0, d + 0.02, 0, () => star3(k, 0.07, 8, 0.03, 0.55)); });
  for (const x of [x0 + 0.045, x1 - 0.045]) k.rb(x, top / 2, d / 2, 0.09, top, d, 0.012, 1, 'zy');
  // cornice matching the library runs
  const crown = o.crown ?? 0.22;
  k.bx((x0 + x1) / 2, top + crown / 2, d / 2 - 0.01, x1 - x0, crown, d - 0.02, 'zy');
  k.course(x0, x1, top + 0.005, [[0, 0], [0.012, 0.014], [0.026, 0.014], [0.036, 0]], d - 0.02);
  k.keep(() => { k.m('gold_old', 0.8); k.rectXY(x0 + 0.02, top + 0.062, x1 - 0.02, top + 0.07, d - 0.018); });
  k.course(x0, x1, top + 0.11, [[0, 0], [0.02, 0.03], [0.05, 0.04], [0.08, 0.09], [0.11, 0.1], [0.11, -0.05]].map(([a, b]) => [a * (crown - 0.11) / 0.11, b]), d - 0.01, { caps: true });
  // cupboards either side
  for (const [a, c] of [[x0, -b0 + 0.06], [b0 - 0.06, x1]]) {
    const w = c - a; if (w < 0.25) continue;
    const cx = (a + c) / 2, bd = d + 0.1;
    k.m(wood, 0.9); k.bx(cx, base / 2, bd / 2 - 0.02, w, base, bd - 0.04, 'zy');
    k.m(wood); k.rb(cx, 0.06, bd / 2, w + 0.01, 0.12, bd + 0.01, 0.012, 1, 'yz');
    k.rb(cx, base + 0.02, bd / 2 + 0.015, w + 0.03, 0.045, bd + 0.05, 0.014, 2, 'z');
    const nd = Math.max(1, Math.round(w / 0.55)), dw = (w - 0.06) / nd, cy = (base + 0.12) / 2, dh = base - 0.18;
    for (let i = 0; i < nd; i++) {
      const dx = a + 0.03 + dw * (i + 0.5);
      k.m(wood, 0.95); k.jitterUV(); k.rb(dx, cy, bd - 0.035, dw - 0.015, dh, 0.03, 0.006, 1, 'z');
      panel(k, dx, cy, dw - 0.12, dh - 0.13, bd - 0.02, 0.018);
      k.m('brass'); k.ball(dx + (cx < 0 ? 1 : -1) * (dw / 2 - 0.05), cy + 0.05, bd - 0.005, 0.016, 1, 6);
    }
    k.mark('col', cx, 0, bd / 2, { sx: w, sy: top, sz: bd });
  }
  const y0 = base + 0.042, n = Math.max(1, Math.round((top - y0) / pitch)), sh = (top - y0) / n;
  for (let i = 0; i < n; i++) {
    const y = y0 + i * sh, b = block(y + 0.001);
    const spans = b > 0 ? [[x0 + 0.09, -b + 0.03], [b - 0.03, x1 - 0.09]] : [[x0 + 0.09, x1 - 0.09]];
    for (const [a, c] of spans) {
      if (c - a < 0.14) continue;
      if (i) { k.m(wood, 0.95); k.rb((a + c) / 2, y - 0.016, d / 2 - 0.01, c - a, 0.032, d - 0.03, 0.006, 1, 'z'); }
      const bays = Math.max(1, Math.round((c - a) / 1.05)), bw = (c - a) / bays;
      for (let j = 0; j < bays; j++) {
        if (j) { k.m(wood); k.rb(a + j * bw, y + sh / 2 - 0.01, d / 2 - 0.01, 0.05, sh, d - 0.04, 0.008, 1, 'zyY'); }
        let s0 = a + j * bw + 0.03, s1 = a + (j + 1) * bw - 0.03;
        if (b > 0) { if (c <= 0) s1 = Math.min(s1, -b - 0.01); else s0 = Math.max(s0, b + 0.01); }
        if (s1 - s0 > 0.08) shelfBooks(k, s0, s1, y, d - 0.06, Math.min(0.33, sh - 0.07), 0.24, { ao: i === n - 1 ? 0.85 : 1, fill: 0.96 });
      }
    }
  }
  k.uvOff = [0, 0];
}

/** Pair of panelled oak door leaves with traceried heads. Used as a doors.js `custom` builder. */
export function doorLeaves({ addLeaf, out, hw }) {
  const clip = (pts, inside, cut) => { const r = []; for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length], ia = inside(a), ib = inside(b); if (ia) r.push(a); if (ia !== ib) r.push(cut(a, b)); } return r; };
  const at = (x) => (a, b) => [x, a[1] + ((b[1] - a[1]) * (x - a[0])) / (b[0] - a[0])];
  const inner = out.map(([x, y]) => [x * 0.995, Math.max(0.01, y * 0.997)]);
  for (const sg of [1, -1]) {
    const hinge = -sg * hw;
    const poly = (sg > 0 ? clip(inner, (q) => q[0] <= -0.005, at(-0.005)) : clip(inner, (q) => q[0] >= 0.005, at(0.005))).map(([x, y]) => [x - hinge, y]);
    addLeaf((k) => {
      const t = 0.07, w = hw - 0.005;
      k.m('stu_door', 0.8); k.jitterUV();
      k.slab(poly, -t / 2, t / 2, { back: true, bevel: 0.01 });
      const topAt = (u) => outlineTop(out, -sg * (hw - u));
      for (const s of [1, -1]) k.tf(0, 0, 0, s > 0 ? 0 : PI, () => {
        const X = (u) => u * sg * s, z = t / 2;
        const cw = sg * s > 0;
        const ord = (pts) => (cw ? pts : pts.slice().reverse());
        // perimeter frame
        k.m('stu_door'); k.jitterUV();
        const fr = offset2(out, -0.1).filter(([x]) => x * sg < -0.1).map(([x, y]) => [hw - Math.abs(x), Math.max(0.12, y)]);
        const frame = [[X(0.1), 0.14], ...fr.map(([u, y]) => [X(u), y]).sort((a, b) => Math.abs(a[0]) - Math.abs(b[0])), [X(w - 0.1), topAt(w - 0.1) - 0.12], [X(w - 0.1), 0.14]];
        k.mould(ord(frame), [[-0.03, 0], [-0.02, 0.015], [0.02, 0.015], [0.03, 0]], z, { loop: true, inside: [0, 0] });
        // two lancet panels
        const pw = (w - 0.36) / 2;
        for (let i = 0; i < 2; i++) {
          const u0 = 0.16 + i * (pw + 0.04), uc = u0 + pw / 2;
          const hTop = Math.min(topAt(u0), topAt(u0 + pw)) - 0.2;
          const yb = 1.15, ph = hTop - yb;
          const lan = opening(pw, ph, 'rise', pw * 0.9, 6).map(([x, y]) => [X(uc) + x, y + yb]);
          k.m('stu_door', 0.7); k.occ(0.8); k.poly(lan, z + 0.002); k.occ(1);
          k.m('stu_door'); k.archMould(lan, [[0, 0], [0.008, 0.016], [0.025, 0.02], [0.035, 0]], z, { loop: true });
          // linenfold-like flutes
          for (let j = -1; j <= 1; j++) k.rb(X(uc) + j * pw * 0.24, yb + (ph - pw * 0.8) / 2 + 0.04, z + 0.006, pw * 0.14, ph - pw * 0.8 - 0.06, 0.014, 0.007, 1, 'z');
          k.tbar(foil(X(uc), yb + ph - pw * 0.55, pw * 0.2, 3, 0.35, 5, PI / 2), 0.016, 0.014, z, { loop: true });
          // lower panel
          k.m('stu_door', 0.7); k.rectXY(X(uc) - pw / 2, 0.24, X(uc) + pw / 2, 0.98, z + 0.002);
          k.m('stu_door'); panel(k, X(uc), 0.61, pw - 0.06, 0.66, z + 0.003, 0.018);
        }
        k.m('stu_door'); k.rb(X(w / 2), 1.065, z + 0.01, w - 0.2, 0.1, 0.02, 0.006, 1, 'z');
        // brass pull and escutcheon
        k.m('brass');
        const hx = X(w - 0.2), hy = 1.065;
        k.tf(hx, hy, z + 0.02, [PI / 2, 0, 0], () => k.lathe2(0, 0, 0, [[0.06, 0], [0.055, 0.01], [0.03, 0.018], [0.02, 0.03], [0, 0.035]], { seg: 14 }));
        k.tf(hx, hy - 0.06, z + 0.06, [PI / 2 - 0.1, 0, 0], () => k.torus(0, 0, 0, 0.065, 0.009, 18, 6));
        k.m('stu_iron');
        k.rb(X(0.22), 0.2, z + 0.022, 0.44, 0.05, 0.012, 0.004);
      });
      k.uvOff = [0, 0];
    }, [hinge, 0, 0], { type: 'swing', a: -sg * 1.6 });
  }
}

/** Sloped reading stand holding a great folio. Reader at +z. */
export function folioStand(k) {
  k.m('stu_oak'); k.jitterUV();
  for (let i = 0; i < 4; i++) k.tf(0, 0, 0, (i * PI) / 2 + PI / 4, () => k.sweep(PROF.rect(0.07, 0.07, 0.25), qbez([0, 0.16, 0], [0, 0.05, 0.15], [0, 0.035, 0.34], 5), { closed: true, caps: true }));
  k.turn(0, 0.1, 0, 0.06, 0.95, spline(TURN.baluster, 2), 12);
  k.tf(0, 1.08, 0, [0.5, 0, 0], () => {
    k.rb(0, 0, 0, 0.78, 0.035, 0.52, 0.01);
    k.rb(0, 0.035, 0.25, 0.78, 0.06, 0.03, 0.008);
    openTome(k, 0, 0.018, -0.01, { w: 0.33, h: 0.44, t: 0.05, color: '#4a1a14', fine: true });
  });
  k.uvOff = [0, 0];
  k.mark('cyl', 0, 0, 0, { r: 0.35, h: 1.2 });
}

/** Carpet runner along z. */
export function runner(k, x, z, w, L, mat, rot = 0) {
  k.tf(x, 0, z, rot, () => {
    k.m(mat);
    k.surf(4, 12, (u, v) => [(u - 0.5) * w, 0.012 + 0.002 * noise2(u * 3, v * 9, 5), (0.5 - v) * L], { face: [0, 1, 0], raw: true, uv: [1, L / w] });
    k.m('cloth', T('#2a1a18')); k.bx(0, 0.006, 0, w, 0.012, L, 'yY');
    k.m('linen', 0.55);
    for (const s of [-1, 1]) for (let f = -w / 2 + 0.02; f < w / 2 - 0.02; f += 0.025) { const l = 0.06 + k.R() * 0.02; k.face([f, 0.005, s * L / 2], [f + 0.014, 0.005, s * L / 2], [f + 0.014, 0.003, s * (L / 2 + l)], [f, 0.003, s * (L / 2 + l)], [0, 1, 0]); }
  });
}

/** A loose cluster of book stacks on the floor. */
export function floorBooks(k, n = 3, o = {}) {
  const R = k.R, s = o.s || 1.1;
  const tops = [];
  for (let i = 0; i < n; i++) {
    const a = i * 2.3 + 0.4, d = i ? 0.36 * s + 0.04 * i : 0;
    const x = Math.cos(a) * d, z = Math.sin(a) * d;
    tops.push([x, stack(k, x, 0, z, i ? R.int(2, 4) : R.int(5, 7), { s: i ? s * 0.95 : s * 1.1, rot: R() * 3 }), z]);
  }
  return tops;
}
