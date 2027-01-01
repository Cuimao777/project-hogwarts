// Gryffindor common room: bespoke seating, tables, fittings and clutter. Origin on the floor, front +Z.
import { PROF, TURN, v3, lerp, clamp, smoothstep, PI, TAU, bez, qbez, opening, archHead, foil } from '../kit.js';
import * as P from '../props.js';
import { tint, mul, PAL, cached, putTinted, quad, pad, tuft, loft, ringSE, ribbon, fringe, artQuad, artDisc, rectLoop, stud } from './gry_geo.js';

const BUN = [[0.55, 0], [1, 0.45], [0.85, 0.8], [0.6, 1]];
const LEG = [[0.6, 0], [0.75, 0.05], [0.58, 0.12], [0.68, 0.4], [1, 0.62], [0.85, 0.74], [0.58, 0.82], [0.8, 0.88], [0.9, 1]];
const BULB = [[0.7, 0], [0.8, 0.06], [0.6, 0.1], [0.65, 0.3], [1.25, 0.5], [1.3, 0.6], [1.0, 0.72], [0.6, 0.8], [0.85, 0.85], [0.6, 0.9], [0.9, 1]];

export function cloth(k, mat, col) { k.m(mat, col ? tint(col) : 1); k.jitterUV(); }

// ------------------------------------------------------------------ cushions
export function cushion(k, x, y, z, s, mat, col, rot = [1.2, 0, 0], o = {}) {
  const d = (o.d || s) / s, t = (o.t || s * 0.4) / s;
  const key = 'cush' + Math.round(d * 10) + '_' + Math.round(t * 20) + (o.v ?? (Math.abs(x * 7 + z * 3) | 0) % 2);
  const c = cached(key, (q) => { q.m('velvet'); q.jitterUV(); q.pillow(0, 0, 0, 0.5, t * 0.5, d * 0.5, { n: 6, pinch: 0.1 }); });
  k.tf(x, y, z, rot, () => {
    putTinted(k, c, 'velvet', mat, col ? tint(col) : [1, 1, 1], 0, 0, 0, 0, s * 2);
    if (o.tassels) { cloth(k, 'cloth', o.tassels); for (const a of [-1, 1]) for (const b of [-1, 1]) k.ball(a * s * 0.49, 0, b * s * d * 0.49, 0.022, 1, 5, { rings: 3 }); }
  });
}

function seatCushion(k, x, y, z, w, h, d, o = {}) {
  const seed = o.seed ?? k.R() * 10, sag = o.sag ?? 0.035;
  pad(k, x, y, z, w, h, d, {
    r: h * 0.45, crown: [0.015, 0.035, 0.022], crownF: { y: 0 }, skip: 'y', n: [o.n || 5, 1, o.n || 5],
    disp: (q, f) => {
      if (f === 'Y' || q[1] > 0.3) {
        const g = Math.exp(-((q[0] * 1.5) ** 2 + ((q[2] + 0.15) * 1.4) ** 2));
        const wr = Math.sin(q[0] * 7 + seed) * Math.sin(q[2] * 6 + seed * 2) * 0.006;
        return [-sag * g + wr, 1 - g * 0.12, g * 0.6];
      }
      return [0, 0.75 + 0.25 * (q[1] * 0.5 + 0.5), 0];
    },
  });
  if (o.pipe) {
    k.keep(() => {
      cloth(k, 'cloth', o.pipe);
      const yy = y + h * 0.28, hw = w / 2 - 0.012, hd = d / 2 - 0.012, rr = h * 0.4, pts = [];
      for (const [sx, sz, a0] of [[1, 1, 0], [-1, 1, 1], [-1, -1, 2], [1, -1, 3]]) for (let i = 0; i <= 2; i++) { const a = (a0 + i / 2) * PI / 2; pts.push([x + sx * (hw - rr) + Math.cos(a) * rr, yy, z + sz * (hd - rr) + Math.sin(a) * rr]); }
      pts.push(pts[0]);
      k.pipe(pts, 0.007, 4, { loop: true });
    });
  }
}

/** Rolled arm running along z. side = +1 for the right arm. */
function rollArm(k, x, side, y0, yTop, z0, z1, w = 0.22, o = {}) {
  // cross-section in (out, up)
  const hw = w / 2, H = yTop - y0, rr = o.roll || hw * 1.15;
  const sec = [];
  sec.push([-hw * 0.9, 0], [-hw, H * 0.4], [-hw * 1.02, H - rr * 1.1]);
  const cx = hw * 0.15, cy = H - rr;
  for (let i = 0; i <= 7; i++) { const a = PI * 1.05 - (i / 7) * PI * 1.45; sec.push([cx + Math.cos(a) * rr, cy + Math.sin(a) * rr * 0.95]); }
  sec.push([hw * 0.95, H - rr * 2.1], [hw * 0.85, H * 0.3], [hw * 0.8, 0]);
  const L = z1 - z0, st = [[0, 0.92, 0.02], [0.08, 1, 0], [0.5, 1.02, 0], [0.85, 1.04, 0.01], [0.95, 1.0, 0.01], [1, 0.82, 0]];
  const rings = st.map(([t, s, lift]) => sec.map(([u, v]) => {
    const kk = v / H, sc = lerp(1, s, kk);
    return [x + side * (u * sc + (o.flare || 0) * kk * kk), y0 + v * lerp(1, s, 0.5) + lift * kk + (o.rise || 0) * (1 - t) * kk, z0 + L * t - (t > 0.99 ? 0 : 0)];
  }));
  loft(k, rings, { cap0: true, cap1: true, capBulge: 0.03, pen: (u, v) => { k.occ(0.7 + 0.3 * Math.sin(u * PI)); k.edge(smoothstep(0.6, 1, v) * Math.sin(u * PI) * 0.7); } });
  // scroll on the front face
  if (o.scroll !== false) {
    const fx = x + side * (cx + (o.flare || 0)), fy = y0 + cy * 0.93 + 0.0, pts = [];
    for (let i = 0; i <= 12; i++) { const a = (i / 12) * PI * 2.6, r = rr * 0.62 * (1 - i / 15); pts.push([fx + side * Math.cos(a) * r, fy + Math.sin(a) * r, z1 + 0.012 + (i / 12) * 0.016]); }
    k.keep(() => { k.c(mul(k.tint, 0.7)); k.pipe(pts, 0.008, 4); });
  }
  if (o.nails) k.keep(() => { k.m('brass'); for (let i = 0; i < 9; i++) { const a = PI * 1.1 - (i / 8) * PI * 1.5; stud(k, x + side * (cx + Math.cos(a) * rr * 0.72 + (o.flare || 0)), y0 + cy * 0.92 + Math.sin(a) * rr * 0.7, z1 + 0.008, 0.009); } for (let i = 0; i < 6; i++) stud(k, x - side * hw * 0.6, y0 + 0.05 + i * ((H - rr * 2) / 6), z1 + 0.006, 0.009); });
}

function feet(k, W, D, h = 0.1, wood = 'walnut', inset = 0.1) {
  k.m(wood);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.turn(sx * (W / 2 - inset), 0, sz * (D / 2 - inset), 0.05, h + 0.01, BUN, 7);
  if (W > 1.8) for (const sz of [-1, 1]) k.turn(0, 0, sz * (D / 2 - inset), 0.05, h + 0.01, BUN, 7);
}

function skirt(k, W, D, y0, y1) {
  const per = 2 * (W + D), n = Math.round(per / 0.09);
  const at = (t) => { let s = t * per; const hw = W / 2, hd = D / 2; if (s < W) return [-hw + s, hd, 0, 1]; s -= W; if (s < D) return [hw, hd - s, 1, 0]; s -= D; if (s < W) return [hw - s, -hd, 0, -1]; s -= W; return [-hw, -hd + s, -1, 0]; };
  k.surf(n, 2, (u, v) => { const [x, z, nx, nz] = at(u); const f = 0.005 + (0.012 + 0.01 * Math.sin(u * per * 22)) * v; return [x + nx * f, lerp(y1, y0, v), z + nz * f]; }, { wrap: true, face: (p) => [p[0], 0, p[2]], uv: [per, y1 - y0], pen: (u, v) => k.occ(0.9 - v * 0.3) });
}

/**
 * Squashy armchair or sofa. o: { seats, mat, col, style: 'club'|'wing'|'granny', back, pillows:[[mat,col]], throw:[mat,col], pipe }
 */
export function easy(k, o = {}) {
  const n = o.seats || 1, style = o.style || 'club', mat = o.mat || 'gry_velvet', col = o.col === undefined ? PAL.crimson : o.col;
  const key = ['easy', n, style, o.skirt ? 1 : 0, o.pipe || '', o.tuft ?? '', o.back || ''].join(':');
  let dims; const body = cached(key, (q) => { q.dims = easyBody(q, { ...o, mat: 'velvet', col: null }); });
  dims = body.dims;
  putTinted(k, body, 'velvet', mat, col ? tint(col) : [1, 1, 1]);
  dress(k, o, dims.iw, dims.D, dims.W, dims.ah, dims.bh, dims.aw);
  k.uvOff = [0, 0];
  return dims;
}
function easyBody(k, o) {
  const n = o.seats || 1, style = o.style || 'club', mat = o.mat, col = o.col;
  const cw = o.cw || (n > 1 ? 0.66 : 0.62), aw = o.aw || 0.24, iw = cw * n, W = iw + aw * 2, D = o.d || 0.95;
  const bh = o.back || (style === 'wing' ? 1.22 : style === 'granny' ? 1.12 : 0.98), ah = o.arm || 0.66;
  const seed = k.R() * 20, R = k.R;
  if (!o.skirt) feet(k, W, D, 0.1, o.wood || 'walnut');
  cloth(k, mat, col);
  const y0 = o.skirt ? 0.12 : 0.1;
  // base
  pad(k, 0, (y0 + 0.33) / 2, 0, W - 0.06, 0.33 - y0, D - 0.06, { r: 0.05, crown: [0.005, 0, 0.012], skip: 'yY', n: [3, 1, 2], seg: 1, ao: (q) => 0.65 + 0.2 * (q[1] + 1) * 0.5 });
  if (o.skirt) { skirt(k, W - 0.05, D - 0.05, 0.03, 0.3); if (o.pipe) k.keep(() => { cloth(k, 'cloth', o.pipe); k.bx(0, 0.3, D / 2 - 0.02, W - 0.04, 0.018, 0.018); }); }
  // arms
  for (const s of [-1, 1]) rollArm(k, s * (iw / 2 + aw / 2 - 0.01), s, y0, ah, -D / 2 + 0.04, D / 2 - 0.02, aw, { flare: style === 'club' ? 0.03 : 0.015, nails: o.nails, rise: style === 'granny' ? 0.06 : 0 });
  // back shell
  const zb = -D / 2 + 0.12, bw = style === 'wing' ? W - 0.04 : W - aw * 0.9;
  k.tf(0, 0.2, zb, [-0.13, 0, 0], () => {
    const H = bh - 0.2;
    const camel = style === 'granny' ? 0.1 : style === 'wing' ? 0.07 : 0.03;
    pad(k, 0, H / 2, 0, bw, H, 0.2, {
      r: 0.09, crown: [0.01, 0.02, 0.03], skip: 'y', n: [Math.max(4, n * 4), 4, 1],
      warp: (x, y, z, q) => [x * (1 - 0.04 * Math.max(0, q[1])), y + (q[1] > 0 ? camel * q[1] * (Math.cos(q[0] * PI * 0.5) - 0.5) : 0), z - 0.05 * (1 - q[0] * q[0])],
      ao: (q, f) => (f === 'z' ? 0.8 + 0.2 * (q[1] * 0.5 + 0.5) : 0.85),
    });
    // plump back cushions
    for (let i = 0; i < n; i++) {
      const x = -iw / 2 + cw * (i + 0.5), ch = H - 0.3, tufted = o.tuft ?? style !== 'granny';
      k.tf(x, 0.24 + ch / 2, 0.13, [0.04 + R() * 0.04, 0, (R() - 0.5) * 0.03], () => {
        const cols = 2, rows = 3;
        pad(k, 0, 0, 0, cw - 0.005, ch, 0.17, {
          r: 0.075, crown: [0.015, 0.02, 0.05], crownF: { z: 0 }, skip: 'z', n: tufted ? [8, 10, 1] : [4, 4, 1],
          disp: (q, f) => {
            if (q[2] < 0) return null;
            const wr = Math.sin(q[0] * 6 + seed + i) * Math.sin(q[1] * 5 + seed) * 0.008;
            if (!tufted) return [wr - 0.02 * Math.exp(-(q[0] ** 2 * 3 + (q[1] + 0.3) ** 2 * 3)), 0.8 + 0.2 * (q[1] * 0.5 + 0.5), 0];
            const [pf, bt] = tuft(q[0] * cw * 0.5 + 0.0, q[1] * ch * 0.5, cw / cols * 0.8, ch / rows * 0.9);
            const e = smoothstep(1, 0.6, Math.max(Math.abs(q[0]), Math.abs(q[1])));
            return [(pf * 0.03 - bt * 0.03 - 0.012) * e + wr, lerp(1, 0.6 + 0.4 * pf, e), pf * 0.4 * e];
          },
        });
        if (tufted) k.keep(() => {
          k.c(mul(k.tint, 0.5));
          const px = cw / cols * 0.8, py = ch / rows * 0.9;
          for (let a = -4; a <= 4; a++) for (let b = -4; b <= 4; b++) {
            const bx = ((a + b) / 2) * px, by = ((a - b) / 2) * py, qx = bx / (cw / 2), qy = by / (ch / 2);
            if (Math.max(Math.abs(qx), Math.abs(qy)) > 0.72) continue;
            const fu = 1 - qx * qx, fv = 1 - qy * qy, cr = 0.05 * fu * fv * (1.6 - 0.6 * fu * fv), e = smoothstep(1, 0.6, Math.max(Math.abs(qx), Math.abs(qy)));
            stud(k, bx, by, 0.085 + cr - 0.042 * e + 0.004, 0.014);
          }
        });
      });
    }
  });
  if (style === 'wing') for (const s of [-1, 1]) {
    // wing: curved panel from arm up to back top
    const rings = [];
    for (let j = 0; j <= 6; j++) {
      const t = j / 6, y = lerp(ah - 0.08, bh - 0.06, t);
      const reach = lerp(0.5, 0.2, t ** 1.3) * (t > 0.85 ? lerp(1, 0.5, (t - 0.85) / 0.15) : 1) + 0.08 * Math.sin(t * PI);
      const z0 = -D / 2 + 0.06 - t * 0.1, th = 0.065 * (t > 0.9 ? 0.6 : 1);
      const c = [s * (iw / 2 + aw / 2 - 0.02 + t * 0.03), y, z0 + reach / 2];
      const ang = s * 0.22, U = [Math.cos(ang), 0, -Math.sin(ang)], V = [Math.sin(ang), 0, Math.cos(ang)];
      rings.push(ringSE([c[0] + V[0] * reach * 0.3, c[1], c[2]], U, V, th, reach / 2 + 0.04, 10, 2.6));
    }
    loft(k, rings, { cap1: true, capBulge: 0.03, pen: (u, v) => k.occ(0.8 + 0.2 * v) });
  }
  // seat cushions
  for (let i = 0; i < n; i++) seatCushion(k, -iw / 2 + cw * (i + 0.5), 0.39, 0.1, cw - 0.008, 0.17, D - 0.3, { pipe: o.pipe, sag: 0.03 + R() * 0.02 });
  for (let i = 0; i < n; i++) k.mark('seat', -iw / 2 + cw * (i + 0.5), 0, 0.1, { seat: n > 1 ? 'sofa' : 'chair', h: 0.46 });
  k.mark('col', 0, 0, 0, { sx: W, sy: 0.85, sz: D });
  k.uvOff = [0, 0];
  return { W, D, iw, ah, bh, aw };
}

/**
 * Blanket draped over a 2D envelope. prof: [[u, y], ...] running from the inside over the top to the outside.
 * map(u, y, w) -> [x,y,z]. Folds only ever push away from the upholstery.
 */
function drapeOver(k, prof, width, map, o = {}) {
  // resample and round the corners
  let P = prof;
  for (let it = 0; it < 2; it++) {
    const Q = [P[0]];
    for (let i = 0; i < P.length - 1; i++) { const a = P[i], b = P[i + 1]; Q.push([lerp(a[0], b[0], 0.25), lerp(a[1], b[1], 0.25)], [lerp(a[0], b[0], 0.75), lerp(a[1], b[1], 0.75)]); }
    Q.push(P[P.length - 1]); P = Q;
  }
  const acc = [0]; for (let i = 1; i < P.length; i++) acc.push(acc[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
  const L = acc[acc.length - 1], nv = 26, nu = 12, seed = k.R() * 10;
  const S = [];
  for (let j = 0, i = 0; j <= nv; j++) {
    const s = (j / nv) * L; while (i < P.length - 2 && acc[i + 1] < s) i++;
    const t = (s - acc[i]) / Math.max(1e-6, acc[i + 1] - acc[i]);
    S.push([lerp(P[i][0], P[i + 1][0], t), lerp(P[i][1], P[i + 1][1], t)]);
  }
  // outward normal of a path travelling toward +u over the top
  const N = S.map((p, j) => { const a = S[Math.max(0, j - 1)], b = S[Math.min(nv, j + 1)]; const du = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(du, dy) || 1; return [-dy / l, du / l]; });
  let top = 0; S.forEach((p, j) => { if (p[1] > S[top][1]) top = j; });
  const G = [], F = [];
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
    const t = j / nv, u = i / nu, loose = Math.min(1, Math.abs(j - top) / nv * 2.2);
    const ph = u * 3.2 * TAU + seed + t * 2.5;
    const f = 0.5 + 0.5 * Math.sin(ph) * 0.75 + 0.12 * Math.sin(ph * 2.1 + 1);
    const off = 0.012 + f * (0.006 + 0.03 * loose * loose);
    const w = (u - 0.5) * width * (1 - 0.12 * loose) + (o.skew || 0) * (t - 0.5);
    const hang = j > top ? (u - 0.5) * (o.slant || 0) * loose : 0;
    G.push(map(S[j][0] + N[j][0] * off, S[j][1] + N[j][1] * off + hang, w)); F.push(f);
  }
  const at = (i, j) => G[j * (nu + 1) + i];
  const o0 = map(0, 0, 0), nrm = (j) => v3.sub(map(N[j][0], N[j][1], 0), o0);
  const flip = v3.dot(v3.cross(v3.sub(at(1, top), at(0, top)), v3.sub(at(0, top + 1), at(0, top))), nrm(top)) < 0;
  const opts = (fl) => ({ flip: fl, uv: [width, L], pen: (u, v) => k.occ(0.72 + 0.28 * F[Math.round(v * nv) * (nu + 1) + Math.round(u * nu)]) });
  k.surf(nu, nv, (u, v, i, j) => at(i, j), opts(flip));
  k.surf(nu, nv, (u, v, i, j) => at(i, j), opts(!flip));
  k.keep(() => {
    cloth(k, 'cloth', o.fringe || PAL.cream);
    for (const j of [0, nv]) {
      const d = v3.norm(v3.sub(at(nu >> 1, j), at(nu >> 1, j ? j - 1 : 1)));
      if (!j) { d[1] = Math.min(d[1], -0.15); }
      for (let i = 0; i < nu; i += 2) fringe(k, at(i, j), at(i + 2, j), d, 3, 0.05);
    }
  });
}

function dress(k, o, iw, D, W, ah, bh, aw, ch) {
  const R = k.R, pl = o.pillows || [];
  pl.forEach(([m, c, t], i) => {
    const n = pl.length, s = n === 1 ? (R() < 0.5 ? -1 : 1) : i % 2 ? 1 : -1;
    const x = n === 1 ? s * Math.min(0.08, iw * 0.1) : s * (iw / 2 - 0.24 - Math.floor(i / 2) * 0.36);
    cushion(k, x, 0.66, -D / 2 + 0.47 + (i > 1 ? 0.06 : 0), 0.42 + R() * 0.06, m === 'velvet' ? 'gry_velvet' : m, c, [1.15 + R() * 0.15, -s * (0.25 + R() * 0.3), s * (R() * 0.2)], { tassels: t });
  });
  if (o.throw) {
    const [m, c] = o.throw, s = o.throwSide || 1;
    cloth(k, m, c);
    const fr = o.throwFringe || PAL.cream;
    if (o.throwBack && ch) {
      // over the back of a chesterfield; u grows toward the back
      const x = s * iw * 0.04, zb = -D / 2 + 0.13, cu = -zb + 0.03, cy = bh - 0.12, rr = 0.15;
      const prof = [[-0.12, 0.545], [cu - 0.26, 0.55], [cu - 0.2, 0.6]];
      for (let i = 0; i <= 6; i++) { const a = PI - (i / 6) * PI; prof.push([cu + Math.cos(a) * rr * 1.12, cy + Math.sin(a) * rr]); }
      prof.push([cu + rr * 1.1, bh - 0.35], [cu + rr * 1.08, bh - 0.52]);
      drapeOver(k, prof, 0.56, (u, y, w) => [x + w, y, -u], { fringe: fr, slant: 0.08, skew: 0.06 });
    } else {
      const z = 0.1 + (R() - 0.5) * 0.06;
      let cu, cy, ru, rv, seat;
      if (ch) { cu = iw / 2 + aw / 2 + 0.0; cy = ah - 0.12; ru = 0.19; rv = 0.15; seat = 0.55; }
      else { cu = iw / 2 + aw / 2 + 0.025; cy = ah - 0.12 + (o.style === 'granny' ? 0.03 : 0); ru = 0.165; rv = 0.15; seat = 0.535; }
      const prof = [[cu - ru - 0.3, seat], [cu - ru - 0.08, seat + 0.005], [cu - ru - 0.01, seat + 0.05]];
      for (let i = 0; i <= 6; i++) { const a = PI - (i / 6) * PI; prof.push([cu + Math.cos(a) * ru, cy + Math.sin(a) * rv]); }
      prof.push([cu + ru * 0.98, cy - 0.2], [cu + ru * 0.96, 0.24]);
      drapeOver(k, prof, 0.46, (u, y, w) => [s * u, y, z + w], { fringe: fr, slant: 0.1, skew: 0.05 });
    }
  }
  if (o.scarf) scarf(k, [[-iw / 2 + 0.15, 0.535, 0.3], [-iw / 2 + 0.07, 0.56, 0.14], [-iw / 2 + 0.04, ah - 0.04, 0.06], [-iw / 2 - 0.04, ah + 0.03, 0.02], [-iw / 2 - 0.15, ah + 0.05, 0.0], [-iw / 2 - aw - 0.1, ah - 0.06, -0.04], [-iw / 2 - aw - 0.1, 0.25, -0.08]]);
}

/** Worn leather chesterfield. */
export function chester(k, o = {}) {
  const n = o.seats || 3, mat = o.mat || 'gry_leather', top = o.top || 0.86;
  const body = cached('chester' + n + ':' + top, (q) => { q.dims = chesterBody(q, { seats: n, top }); });
  const d = body.dims;
  putTinted(k, body, 'leather', mat, o.col ? tint(o.col) : [1, 1, 1]);
  dress(k, o, d.iw, d.D, d.W, top, top, d.aw, true);
  k.uvOff = [0, 0];
  return d;
}
function chesterBody(k, o) {
  const n = o.seats, mat = 'leather', col = null;
  const cw = 0.64, iw = cw * n, aw = 0.24, W = iw + aw * 2, D = 0.98, top = o.top || 0.86;
  feet(k, W, D, 0.11, 'mahogany');
  cloth(k, mat, col);
  pad(k, 0, 0.22, 0.02, W - 0.08, 0.22, D - 0.1, { r: 0.04, crown: [0, 0, 0.01], skip: 'yY', n: [4, 1, 1], seg: 1, ao: () => 0.75 });
  // U-shaped path for the continuous back and arms
  const hx = iw / 2 + aw / 2 - 0.02, zb = -D / 2 + 0.13, zf = D / 2 - 0.04, cr = 0.16;
  const path = [];
  const add = (x, z) => path.push([x, z]);
  for (let i = 0; i <= 6; i++) add(-hx, lerp(zf, zb + cr, i / 6));
  for (let i = 1; i < 4; i++) { const a = PI + (i / 4) * PI / 2; add(-hx + cr + Math.cos(a) * cr, zb + cr + Math.sin(a) * cr); }
  const nb = Math.round((hx - cr) * 2 / 0.06);
  for (let i = 0; i <= nb; i++) add(lerp(-hx + cr, hx - cr, i / nb), zb);
  for (let i = 1; i < 4; i++) { const a = -PI / 2 + (i / 4) * PI / 2; add(hx - cr + Math.cos(a) * cr, zb + cr + Math.sin(a) * cr); }
  for (let i = 0; i <= 6; i++) add(hx, lerp(zb + cr, zf, i / 6));
  // densify arms for tufting
  const dense = [];
  for (let i = 0; i < path.length - 1; i++) { const a = path[i], b = path[i + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]), m = Math.max(1, Math.round(L / 0.06)); for (let j = 0; j < m; j++) dense.push([lerp(a[0], b[0], j / m), lerp(a[1], b[1], j / m)]); }
  dense.push(path[path.length - 1]);
  const acc = [0]; for (let i = 1; i < dense.length; i++) acc.push(acc[i - 1] + Math.hypot(dense[i][0] - dense[i - 1][0], dense[i][1] - dense[i - 1][1]));
  const total = acc[acc.length - 1];
  // section: (outward, y). outward positive = away from sitter
  const sec = [];
  const yb = 0.11, rr = 0.12;
  const inner = 8;
  for (let i = 0; i <= inner; i++) { const t = i / inner; sec.push([-0.1 - 0.03 * Math.sin(t * PI) + 0.02 * t, lerp(0.3, top - rr, t), 1]); }
  for (let i = 1; i <= 7; i++) { const a = PI - (i / 8) * PI * 1.25; sec.push([0.03 + Math.cos(a) * rr * 1.05, top - rr + Math.sin(a) * rr, i < 5 ? 0.6 : 0]); }
  sec.push([0.115, top - rr * 2.2, 0], [0.125, (top + yb) * 0.45, 0], [0.115, 0.3, 0], [0.09, yb, 0], [-0.08, yb, 0]);
  const ns = sec.length, info = [];
  const rings = dense.map((p, i) => {
    const a = dense[Math.max(0, i - 1)], b = dense[Math.min(dense.length - 1, i + 1)];
    let tx = b[0] - a[0], tz = b[1] - a[1]; const l = Math.hypot(tx, tz); tx /= l; tz /= l;
    const ox = tz, oz = -tx; // left of travel going (-z on left side): t=(0,-1) -> (-1,0) outward
    const end = Math.min(acc[i], total - acc[i]), e = smoothstep(0, 0.06, end);
    const row = [];
    const R = sec.map(([u, y, tf], j) => {
      let d = 0, pf = 1;
      if (tf) { const [q, bt] = tuft(acc[i], j * 0.065, 0.24, 0.24); pf = q; d = (q * 0.03 - bt * 0.02) * tf * e; }
      else if (j < ns - 2) { const q = Math.abs(Math.sin((acc[i] / 0.32) * PI)); pf = q; d = -(q - 0.5) * 0.03; }
      row.push(tf ? lerp(1, pf, tf) : 0.45 + 0.4 * pf - (j > ns - 4 ? 0.25 : 0));
      const sc = 0.9 + 0.1 * e;
      const uu = (u - d * (j <= inner || !tf ? 1 : 0.5)) * sc;
      return [p[0] + ox * uu, y + (j > inner && tf ? d : 0) - (1 - e) * 0.02 * (y / top), p[1] + oz * uu];
    });
    info.push(row); return R;
  });
  loft(k, rings, { cap0: true, cap1: true, capBulge: 0.035, pen: (u, v) => { const i = Math.round(v * (dense.length - 1)), j = Math.round(u * ns) % ns, q = info[i][j]; k.occ(0.6 + 0.4 * q); k.edge(j > inner && j < inner + 8 ? 0.25 + 0.3 * q : j > inner ? 0 : q * 0.25); } });
  // nailheads on the front scrolls and base rail
  k.keep(() => {
    k.m('brass');
    for (const s of [-1, 1]) {
      for (let i = 0; i < 12; i++) { const a = PI - (i / 11) * PI * 1.3; stud(k, s * (hx + 0.03 + Math.cos(a) * -rr * 0.75), top - rr - 0.02 + Math.sin(a) * rr * 0.75, zf + 0.014, 0.01); }
      for (let i = 0; i < 8; i++) stud(k, s * (hx - 0.06), 0.16 + i * 0.065, zf + 0.012, 0.01);
    }
    const m = Math.round(iw / 0.07); for (let i = 0; i <= m; i++) stud(k, lerp(-iw / 2 + 0.03, iw / 2 - 0.03, i / m), 0.16, D / 2 - 0.025, 0.01);
    const mb = Math.round((hx * 2) / 0.1); for (let i = 0; i <= mb; i++) stud(k, lerp(-hx + 0.1, hx - 0.1, i / mb), 0.17, zb - 0.105, 0.011, [0, 0, -1]);
  });
  for (let i = 0; i < n; i++) {
    const x = -iw / 2 + cw * (i + 0.5);
    seatCushion(k, x, 0.4, 0.1, cw - 0.01, 0.17, D - 0.3, { sag: 0.035 + k.R() * 0.025 });
    k.mark('seat', x, 0, 0.1, { seat: n > 1 ? 'sofa' : 'chair', h: 0.47 });
  }
  k.mark('col', 0, 0, 0, { sx: W, sy: 0.85, sz: D });
  k.uvOff = [0, 0];
  return { W, D, iw, aw };
}

export function ottoman(k, o = {}) {
  const w = o.w || 0.7, d = o.d || 0.5, h = o.h || 0.42;
  feet(k, w, d, 0.1, 'walnut', 0.08);
  cloth(k, o.mat || 'leather_red', o.col || null);
  pad(k, 0, 0.1 + (h - 0.1) / 2 - 0.01, 0, w, h - 0.12, d, {
    r: 0.07, crown: [0.015, 0.03, 0.015], skip: 'y', n: [8, 1, 6],
    disp: (q) => { if (q[1] < 0.5) return [0, 0.8, 0]; const [pf, bt] = tuft(q[0] * w / 2, q[2] * d / 2, 0.22, 0.22); return [pf * 0.02 - bt * 0.025, 0.65 + 0.35 * pf, pf * 0.6]; },
  });
  k.m('brass'); const m = Math.round(w / 0.08); for (let i = 0; i <= m; i++) for (const s of [-1, 1]) stud(k, lerp(-w / 2 + 0.08, w / 2 - 0.08, i / m), 0.17, s * (d / 2 + 0.008), 0.009, [0, 0, s]);
  if (o.mark !== false) k.mark('seat', 0, 0, 0, { seat: 'stool', h });
  k.uvOff = [0, 0];
}

export function pouf(k, o = {}) {
  const r = o.r || 0.32, h = o.h || 0.4;
  cloth(k, o.mat || 'gry_velvet', o.col === undefined ? PAL.ochre : o.col);
  k.lathe2(0, 0, 0, [[r * 0.8, 0], [r * 0.97, h * 0.15], [r * 1.03, h * 0.45], [r * 0.98, h * 0.78], [r * 0.82, h * 0.97], [r * 0.45, h * 1.02], [r * 0.1, h * 0.95], [0, h * 0.94]], { seg: 24, crease: 85, mod: (a, t) => 1 + 0.035 * Math.cos(a * 12) * Math.sin(Math.min(1, t * 1.2) * PI), pen: (i, t, a) => k.occ(0.65 + 0.35 * t * (0.8 + 0.2 * Math.cos(a * 12))) });
  cloth(k, 'cloth', o.trim || PAL.gold);
  k.torus(0, h * 0.86, 0, r * 0.93, 0.012, 20, 4);
  k.ball(0, h * 0.96, 0, 0.03, 0.6, 6);
  k.mark('seat', 0, 0, 0, { seat: 'stool', h });
  k.uvOff = [0, 0];
}

/** Striped house scarf along a path. */
export function scarf(k, path, o = {}) {
  const A = tint(o.a || '#8a1c14'), B = tint(o.b || '#b88a30');
  k.m('wool');
  const r = ribbon(k, path, o.w || 0.17, { side: o.side || [0, 0, 1], twist: !o.side, amp: 0.008, folds: 1.5, nu: 3, smooth: 5, bands: o.bands || 10, band: (b) => k.c(b % 2 ? B : A), lift: 0.01 });
  for (const [i, s] of [[0, -1], [r.P.length - 1, 1]]) {
    const p = r.P[i], q = r.P[i - s], d = v3.norm(v3.sub(p, q));
    k.c(B); fringe(k, v3.mad(p, r.S[i], -0.08), v3.mad(p, r.S[i], 0.08), d, 7, 0.06, 0.014);
  }
}

// ------------------------------------------------------------------ wooden furniture
/** Ladder-back / spindle chair, cheaper than stock and chunkier. */
export function woodChair(k, o = {}) {
  const wood = o.wood || 'oak', w = 0.46, d = 0.44, h = 0.45, bh = o.back || 1.02, kind = o.kind || 0;
  k.m(wood, o.t ?? 1); k.jitterUV();
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const x = sx * (w / 2 - 0.03), z = sz * (d / 2 - 0.03);
    k.turn(x, 0, z, 0.024, h - 0.03, LEG, 5);
    if (sz < 0) { k.bar([x, h - 0.02, z], [x, bh, z - 0.06], 0.04, 0.04, { ref: [0, 0, 1] }); k.ball(x, bh + 0.02, z - 0.062, 0.026, 1.2, 6, { rings: 3 }); }
  }
  k.rb(0, h - 0.02, 0, w, 0.04, d, 0.012);
  for (const s of [-1, 1]) k.bx(s * (w / 2 - 0.03), 0.17, 0, 0.024, 0.03, d - 0.06, 'zZ');
  k.bx(0, 0.2, d / 2 - 0.03, w - 0.06, 0.03, 0.024, 'xX'); k.bx(0, 0.24, -d / 2 + 0.03, w - 0.06, 0.03, 0.024, 'xX');
  const zb = (y) => -(d / 2 - 0.03) - ((y - h) / (bh - h)) * 0.06;
  k.tf(0, h, zb(h), [-0.1, 0, 0], () => {
    const H = bh - h;
    k.rb(0, H - 0.06, 0, w - 0.04, 0.09, 0.03, 0.01);
    if (kind === 0) { for (let i = 0; i < 3; i++) k.rb(0, 0.16 + i * 0.11, 0, w - 0.06, 0.055, 0.02, 0.008); }
    else if (kind === 1) { k.bx(0, 0.1, 0, w - 0.06, 0.035, 0.025, 'xX'); for (let i = -2; i <= 2; i++) k.cyl(i * 0.075, 0.1, 0, 0.011, 0.011, H - 0.2, 5, 0); }
    else { k.bx(0, 0.1, 0, w - 0.06, 0.035, 0.025, 'xX'); k.slab([[-0.05, 0.11], [-0.08, 0.25], [-0.04, 0.36], [-0.06, H - 0.1], [0.06, H - 0.1], [0.04, 0.36], [0.08, 0.25], [0.05, 0.11]], -0.01, 0.01, { back: true }); }
  });
  if (o.seat) { cloth(k, o.seatMat || 'gry_velvet', o.seat); pad(k, 0, h + 0.02, 0.01, w - 0.05, 0.05, d - 0.05, { r: 0.022, crown: [0, 0.012, 0], skip: 'y', n: [2, 1, 2], seg: 1 }); }
  if (o.mark !== false) k.mark('seat', 0, 0, 0.02, { seat: 'chair', h: h + (o.seat ? 0.04 : 0) });
  k.uvOff = [0, 0];
}

/** Carved carver chair with arms for the head of a table. */
export function carver(k, o = {}) {
  const wood = o.wood || 'oak_dark', w = 0.56, d = 0.52, h = 0.44, bh = 1.25;
  k.m(wood); k.jitterUV();
  for (const sx of [-1, 1]) {
    const x = sx * w / 2;
    k.rb(x, bh / 2, -d / 2, 0.055, bh, 0.055, 0.01); k.turn(x, bh, -d / 2, 0.035, 0.14, TURN.finial, 6);
    k.turn(x, 0, d / 2 - 0.03, 0.03, 0.68, LEG, 7); k.ball(x, 0.71, d / 2 - 0.03, 0.035, 1, 7);
    k.sweep(PROF.rect(0.06, 0.035, 0.3), [[x, 0.7, -d / 2], [x, 0.67, 0], [x, 0.68, d / 2]], { closed: true, caps: true });
    k.bx(x, 0.14, 0, 0.03, 0.04, d, 'zZ');
  }
  k.rb(0, h - 0.03, 0, w, 0.06, d, 0.012); k.bx(0, 0.16, d / 2 - 0.03, w, 0.04, 0.03, 'xX');
  k.tf(0, h, -d / 2, 0, () => {
    k.rb(0, bh - h - 0.08, 0, w, 0.12, 0.04, 0.01);
    k.slab([[-w / 2, bh - h - 0.03], ...archHead(w * 0.8, 'ogee', 0.16, 5).map(([x, y]) => [x, y + bh - h - 0.03]), [w / 2, bh - h - 0.03]], -0.015, 0.015, { back: true });
    cloth(k, o.mat || 'leather_red', o.col || null);
    pad(k, 0, 0.4, 0, w - 0.06, 0.56, 0.05, { r: 0.02, crown: [0, 0, 0.015], n: [3, 3, 1], seg: 1 });
    k.m('brass'); for (let i = 0; i < 7; i++) for (const s of [-1, 1]) stud(k, s * (w / 2 - 0.06), 0.16 + i * 0.08, 0.03, 0.008);
  });
  cloth(k, o.mat || 'leather_red', o.col || null);
  pad(k, 0, h + 0.03, 0.01, w - 0.04, 0.07, d - 0.03, { r: 0.03, crown: [0, 0.015, 0], skip: 'y', n: [3, 1, 3], seg: 1 });
  k.mark('seat', 0, 0, 0.03, { seat: 'chair', h: h + 0.07 });
  k.uvOff = [0, 0];
}

/** Long refectory table with bulbous legs. */
export function refectory(k, L = 3.2, D = 1.1, o = {}) {
  const h = o.h || 0.77, wood = o.wood || 'oak';
  k.m(o.top || 'tabletop'); k.jitterUV();
  k.rb(0, h - 0.035, 0, L, 0.07, D, 0.02, 2, { wear: 0.9 });
  k.m(wood, 0.9);
  const ix = L / 2 - 0.22, iz = D / 2 - 0.14;
  for (const s of [-1, 1]) { k.rb(0, h - 0.13, s * iz, L - 0.4, 0.12, 0.04, 0.01); k.rb(s * ix, h - 0.13, 0, 0.04, 0.12, D - 0.26, 0.01); }
  const xs = L > 2.8 ? [-ix, 0, ix] : [-ix, ix];
  for (const x of xs) {
    for (const s of [-1, 1]) {
      k.rb(x, h - 0.13, s * iz, 0.12, 0.13, 0.12, 0.01);
      k.turn(x, 0.12, s * iz, 0.06, h - 0.31, BULB, 10);
      k.rb(x, 0.065, s * iz, 0.12, 0.13, 0.12, 0.012, 1, 'y');
    }
    k.rb(x, 0.12, 0, 0.06, 0.07, D - 0.28, 0.01);
  }
  for (const s of [-1, 1]) k.rb(0, 0.12, s * iz, ix * 2, 0.07, 0.06, 0.012);
  k.mark('col', 0, 0, 0, { sx: L, sy: h, sz: D });
  k.uvOff = [0, 0];
  return h;
}

export function lowTable(k, w = 1.3, d = 0.75, o = {}) {
  const h = o.h || 0.44, wood = o.wood || 'walnut';
  k.m(o.top || wood); k.jitterUV();
  k.rb(0, h - 0.025, 0, w, 0.05, d, 0.018, 2, { wear: 1 });
  k.m(wood, 0.85);
  k.rb(0, h - 0.09, 0, w - 0.12, 0.08, d - 0.12, 0.01, 1, 'Y');
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.turn(sx * (w / 2 - 0.1), 0, sz * (d / 2 - 0.1), 0.045, h - 0.05, BULB, 8);
  k.rb(0, 0.1, 0, w - 0.2, 0.025, d - 0.2, 0.008);
  k.mark('col', 0, 0, 0, { sx: w, sy: h, sz: d });
  k.uvOff = [0, 0];
  return h;
}

export function sideTable(k, o = {}) {
  const h = o.h || 0.62, r = o.r || 0.28;
  k.m(o.wood || 'mahogany');
  k.lathe2(0, h - 0.035, 0, [[0, 0], [r - 0.015, 0], [r, 0.012], [r, 0.025], [r - 0.01, 0.035], [0, 0.035]], { seg: 20 });
  if (o.gallery) k.lathe2(0, h, 0, [[r, 0], [r, 0.025], [r - 0.012, 0.025], [r - 0.012, 0]], { seg: 20 });
  k.turn(0, 0.14, 0, 0.04, h - 0.17, TURN.baluster, 8);
  for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU + 0.3, c = Math.cos(a), s = Math.sin(a); k.pipe(bez([0, 0.2, 0], [c * 0.1, 0.2, s * 0.1], [c * 0.16, 0.03, s * 0.16], [c * 0.24, 0.015, s * 0.24], 5), (t) => 0.025 - t * 0.01, 5, { caps: 'end' }); }
  k.mark('cyl', 0, 0, 0, { r, h });
  return h;
}

export function roundTable(k, r = 0.75, o = {}) {
  const h = o.h || 0.76, wood = o.wood || 'oak';
  k.m(o.top || wood); k.jitterUV();
  k.lathe2(0, h - 0.05, 0, [[0, 0], [r - 0.03, 0], [r, 0.015], [r, 0.035], [r - 0.015, 0.05], [0, 0.05]], { seg: 32, crease: 50 });
  k.m(wood, 0.85);
  k.lathe2(0, h - 0.15, 0, [[r * 0.82, 0], [r * 0.84, 0.02], [r * 0.84, 0.1]], { seg: 24 });
  k.turn(0, 0.1, 0, r * 0.14, h - 0.2, BULB, 12);
  for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU + 0.78, c = Math.cos(a), s = Math.sin(a); k.sweep(PROF.rect(0.08, 0.08, 0.3), bez([0, 0.24, 0], [c * r * 0.3, 0.24, s * r * 0.3], [c * r * 0.5, 0.04, s * r * 0.5], [c * r * 0.78, 0.035, s * r * 0.78], 6), { closed: true, caps: true, crease: 70, scale: (t) => 1.3 - t * 0.5 }); }
  k.mark('cyl', 0, 0, 0, { r, h });
  k.uvOff = [0, 0];
  return h;
}

/** Oak settle with panelled back. */
export function settle(k, L = 1.8, o = {}) {
  const wood = o.wood || 'oak_dark', d = 0.5, h = 0.44, bh = o.back || 1.25;
  k.m(wood); k.jitterUV();
  for (const s of [-1, 1]) k.tf(s * L / 2, 0, 0, -PI / 2, () => k.slab([[-d / 2, 0], [-d / 2, bh], [-d / 2 + 0.08, bh], [-d / 2 + 0.12, 0.95], [-0.05, 0.72], [d / 2 - 0.05, 0.7], [d / 2, 0.64], [d / 2, 0]], -0.03, 0.03, { back: true, bevel: 0.01 }));
  k.rb(0, h - 0.03, 0, L, 0.06, d, 0.012);
  k.rb(0, 0.2, d / 2 - 0.04, L - 0.04, 0.4, 0.04, 0.01, 1, 'y');
  k.bx(0, bh / 2 + 0.1, -d / 2 + 0.03, L, bh - 0.2, 0.04);
  const n = Math.max(2, Math.round(L / 0.45)), pw = (L - 0.1) / n;
  for (let i = 0; i < n; i++) {
    const x = -L / 2 + 0.05 + pw * (i + 0.5);
    k.archMould(opening(pw - 0.1, bh - h - 0.22, 'rise', pw * 0.5, 4).map(([a, b]) => [a + x, b + h + 0.12]), [[0, 0], [0, 0.015], [0.02, 0.02], [0.03, 0]], -d / 2 + 0.05);
    k.rb(x, 0.2, d / 2 - 0.015, pw - 0.1, 0.24, 0.02, 0.01, 1, 'z');
  }
  k.rb(0, bh, -d / 2 + 0.04, L + 0.12, 0.07, 0.1, 0.015);
  if (o.seat !== false) { cloth(k, o.mat || 'gry_velvet', o.col === undefined ? PAL.crimson : o.col); pad(k, 0, h + 0.04, 0.03, L - 0.1, 0.09, d - 0.08, { r: 0.04, crown: [0, 0.015, 0.01], skip: 'y', n: [6, 1, 2] }); }
  (o.pillows || []).forEach(([m, c], i) => cushion(k, (i ? 1 : -1) * (L / 2 - 0.3), h + 0.27, -0.08, 0.4, m, c, [1.2, (i ? -1 : 1) * 0.3, 0.1]));
  const m = Math.max(1, Math.floor(L / 0.62));
  for (let i = 0; i < m; i++) k.mark('seat', -L / 2 + (L * (i + 0.5)) / m, 0, 0.04, { seat: 'bench', h: h + 0.08 });
  k.mark('col', 0, 0, 0, { sx: L, sy: 1, sz: d });
  k.uvOff = [0, 0];
}

/** Bookcase with gothic cresting, back at z=0. */
export function shelves(k, w = 2, h = 2.7, o = {}) {
  const d = 0.38, wood = o.wood || 'oak_dark', R = k.R;
  k.m(wood); k.jitterUV();
  const base = 0.75;
  // cupboard base
  k.rb(0, base / 2, d / 2 + 0.04, w, base, d + 0.08, 0.012, 1, 'yz');
  k.rb(0, base, d / 2 + 0.05, w + 0.06, 0.05, d + 0.12, 0.015);
  const nd = Math.max(2, Math.round(w / 0.55)), dw = (w - 0.08) / nd;
  for (let i = 0; i < nd; i++) {
    const x = -w / 2 + 0.04 + dw * (i + 0.5);
    k.m(wood); k.rb(x, base / 2 + 0.02, d + 0.085, dw - 0.04, base - 0.2, 0.02, 0.008, 1, 'z');
    k.rb(x, base / 2 + 0.02, d + 0.1, dw - 0.18, base - 0.36, 0.02, 0.01, 1, 'z');
    k.m('brass'); k.ball(x + (i % 2 ? -1 : 1) * (dw / 2 - 0.07), base / 2 + 0.1, d + 0.11, 0.016, 1, 6);
  }
  k.m(wood);
  for (const s of [-1, 1]) { k.rb(s * (w / 2 - 0.03), (base + h) / 2, d / 2, 0.06, h - base, d, 0.01, 1, 'yz'); k.cyl(s * (w / 2 - 0.03), base, d + 0.01, 0.025, 0.025, h - base, 6, 0); }
  k.keep(() => { k.occ(0.55); k.rectXY(-w / 2, base, w / 2, h, 0.02); });
  const bays = Math.max(1, Math.round(w / 1.0)), bw = (w - 0.1) / bays;
  for (let b = 1; b < bays; b++) k.rb(-w / 2 + 0.05 + b * bw, (base + h) / 2, d / 2, 0.04, h - base, d - 0.02, 0.008, 1, 'yYz');
  const n = Math.round((h - base) / 0.38), sh = (h - base) / n;
  for (let i = 0; i < n; i++) {
    const y = base + 0.02 + i * sh;
    k.m(wood); if (i) k.rb(0, y, d / 2, w - 0.1, 0.03, d - 0.03, 0.006, 1, 'z');
    for (let b = 0; b < bays; b++) {
      const x0 = -w / 2 + 0.05 + b * bw + 0.03, x1 = x0 + bw - 0.06, yy = y + 0.015;
      k.keep(() => {
        k.aoK = 0.85; k.occ(1);
        const r = R();
        if (r < 0.12) { // curios
          P.bookRow(k, x0, x0 + (x1 - x0) * 0.5, yy, d - 0.06, { h: sh - 0.08 });
          const cx = x0 + (x1 - x0) * 0.76;
          const q = R.int(0, 3);
          if (q === 0) P.bottle(k, cx, yy, 0.2, { flask: true, color: R.pick(['#6a2a1a', '#3a4a2a', '#7a5a2a']), s: 0.9 });
          else if (q === 1) trophy(k, cx, yy, 0.2, 0.5);
          else if (q === 2) P.bookStack(k, cx, yy, 0.2, 3, { cheap: true });
          else P.hourglass(k, cx, yy, 0.2, 0.22);
        } else if (r < 0.2) { for (let j = 0; j < 6; j++) P.scroll(k, x0 + 0.1 + (j % 3) * 0.055 + (j > 2 ? 0.03 : 0), yy + (j > 2 ? 0.045 : 0), 0.2, { rot: PI / 2, l: 0.26 }); P.bookRow(k, x0 + 0.3, x1, yy, d - 0.06, { h: sh - 0.08 }); }
        else P.bookRow(k, x0, x1, yy, d - 0.06, { h: sh - 0.07, gaps: 0.08 });
      });
    }
  }
  k.m(wood);
  k.rb(0, h + 0.04, d / 2 + 0.02, w + 0.08, 0.08, d + 0.05, 0.015);
  k.rb(0, h + 0.11, d / 2 + 0.04, w + 0.16, 0.06, d + 0.1, 0.02);
  k.keep(() => { k.m('carved_wood'); k.rectXY(-w / 2, h + 0.005, w / 2, h + 0.08, d + 0.047); });
  for (const s of [-1, 1]) k.turn(s * (w / 2 - 0.02), h + 0.14, d - 0.02, 0.04, 0.22, TURN.finial, 6);
  k.tf(0, h + 0.14, d - 0.04, 0, () => { const cw = Math.min(1.2, w * 0.6); k.slab(archHead(cw, 'ogee', 0.3, 6), -0.03, 0.02, { bevel: 0.01 }); k.m('gilt'); k.tf(0, 0.1, 0.02, 0, () => k.tbar(foil(0, 0, 0.07, 4, 0.35, 4), 0.02, 0.02, 0, { loop: true })); });
  k.mark('col', 0, 0, d / 2 + 0.05, { sx: w, sy: h, sz: d + 0.1 });
  k.uvOff = [0, 0];
}

export function trophy(k, x, y, z, s = 1, mat = 'gold') { k.put(cached('tro' + mat, (q) => trophyBody(q, mat)), x, y, z, 0, s); }
function trophyBody(k, mat) {
  k.tf(0, 0, 0, 0, () => {
    k.m('ebony'); k.rb(0, 0.04, 0, 0.2, 0.08, 0.2, 0.01); k.rb(0, 0.1, 0, 0.15, 0.05, 0.15, 0.01);
    k.m(mat);
    k.lathe2(0, 0.12, 0, [[0.07, 0], [0.07, 0.015], [0.025, 0.05], [0.02, 0.1], [0.04, 0.12], [0.02, 0.14], [0.06, 0.18], [0.11, 0.26], [0.12, 0.36], [0.13, 0.38], [0.115, 0.38], [0.1, 0.3]], { seg: 14, crease: 60 });
    for (const e of [-1, 1]) k.pipe(bez([e * 0.11, 0.46, 0], [e * 0.24, 0.52, 0], [e * 0.2, 0.34, 0], [e * 0.07, 0.31, 0], 7), 0.01, 5);
  });
}

// ------------------------------------------------------------------ clutter
export function cheapBook(k, x, y, z, w, t, h, rot = 0, col) {
  const c = Math.cos(rot), s = Math.sin(rot), hw = w / 2, hh = h / 2;
  const P3 = (a, b, yy) => [x + a * c + b * s, y + yy, z - a * s + b * c];
  const side = (a0, b0, a1, b1, y0, y1, na, nb) => quad(k, P3(a0, b0, y0), P3(a1, b1, y0), P3(a1, b1, y1), P3(a0, b0, y1), na * c + nb * s, 0, -na * s + nb * c);
  k.m('leather', col ? tint(col) : P.bookColor(k.R));
  quad(k, P3(-hw, hh, t), P3(hw, hh, t), P3(hw, -hh, t), P3(-hw, -hh, t), 0, 1, 0);
  side(-hw, -hh, -hw, hh, 0, t, -1, 0);
  const e = 0.006;
  for (const [y0, y1] of [[0, e], [t - e, t]]) { side(hw, -hh, hw, hh, y0, y1, 1, 0); side(-hw, hh, hw, hh, y0, y1, 0, 1); side(-hw, -hh, hw, -hh, y0, y1, 0, -1); }
  k.m('gold_old'); side(-hw - 0.001, -hh * 0.6, -hw - 0.001, -hh * 0.5, t * 0.15, t * 0.85, -1, 0); side(-hw - 0.001, hh * 0.5, -hw - 0.001, hh * 0.6, t * 0.15, t * 0.85, -1, 0);
  k.m('pages', 0.85);
  side(hw - 0.006, -hh + 0.006, hw - 0.006, hh - 0.006, e, t - e, 1, 0); side(-hw, hh - 0.006, hw - 0.006, hh - 0.006, e, t - e, 0, 1); side(-hw, -hh + 0.006, hw - 0.006, -hh + 0.006, e, t - e, 0, -1);
}
export function openBook(k, x, y, z, o = {}) {
  const v = (Math.abs(x * 13 + z * 7) | 0) % 3;
  const c = cached('ob' + v, (q) => P.openBook(q, 0, 0, 0, { w: 0.19, h: 0.26 }));
  k.put(c, x, y, z, o.rot || 0, o.w ? o.w / 0.19 : 1);
}
export function stack(k, x, y, z, n = 4, o = {}) {
  const R = k.R; let yy = y; const r0 = o.rot ?? R() * 3;
  for (let i = 0; i < n; i++) { const s = (o.s || 1) * R.range(0.85, 1.3) * (1 - i * 0.03), t = R.range(0.03, 0.07); cheapBook(k, x + R.range(-0.02, 0.02), yy, z + R.range(-0.02, 0.02), 0.17 * s, t, 0.24 * s, r0 + R.range(-0.35, 0.35)); yy += t; }
  return yy;
}
export function paper(k, x, y, z, rot, o = {}) {
  const w = o.w || 0.2, h = o.h || 0.27, c = o.curl ?? 0.008;
  k.tf(x, y + 0.003, z, rot ?? k.R() * 6, () => {
    k.m(o.mat || 'art_manuscript', o.t ?? 0.9);
    const cr = o.crop || (k.R() < 0.5 ? [0.05, 0.1, 0.95, 1] : [0.1, 0.3, 0.9, 0.8]);
    k.surf(3, 3, (u, v) => [(u - 0.5) * w, c * (Math.abs(u - 0.5) * 2) ** 2 + c * 0.6 * (Math.abs(v - 0.5) * 2) ** 3, (0.5 - v) * h], { face: [0, 1, 0], raw: true, uv: (u, v) => [lerp(cr[0], cr[2], u), lerp(cr[1], cr[3], v)] });
  });
}
/** Long essay scroll unrolled, optionally hanging over an edge at local z = edge. */
export function essay(k, x, y, z, rot, L = 0.6, edge = 9, drop = 0.4) {
  k.tf(x, y, z, rot, () => {
    const w = 0.2, tot = L + (edge < L ? drop : 0);
    const at = (s) => { if (s <= edge) return [0.004, s]; const e = s - edge, r = 0.03; if (e < r * 1.57) { const a = e / r; return [0.004 - r + Math.cos(a) * r, edge + Math.sin(a) * r]; } return [0.004 - r - (e - r * 1.57), edge + r + Math.sin(e * 9) * 0.006]; };
    k.m('art_manuscript', 0.9);
    const n = edge < L ? 12 : 4;
    for (const f of edge < L ? [1, -1] : [1]) k.surf(1, n, (u, v) => { const [yy, zz] = at(v * tot); return [(u - 0.5) * w, yy, zz]; }, { flip: f > 0, raw: true, uv: (u, v) => [lerp(0.12, 0.88, u), 0.95 - v * 0.6] });
    P.scroll(k, 0, 0, 0, { l: w, r: 0.022, ribbon: false });
    if (edge >= L) P.scroll(k, 0, 0, L, { l: w, r: 0.018, ribbon: false });
  });
}
export function crumple(k, x, y, z) { k.m('paper', 0.85); k.blob(x, y + 0.03, z, 0.035, 0.03, 0.035, 0.35, k.R() * 9, 6); }
export function ink(k, x, y, z) {
  const v = k.R.int(0, 3);
  k.put(cached('ink' + v, (q) => P.inkwell(q, 0, 0, 0, { seg: 7, feather: ['#d0c8b8', '#b8a890', '#8a6a50', '#983a2a'][v], dir: [0.35, 1, -0.2] })), x, y, z, k.R() * 6);
}
export function mug(k, x, y, z) {
  const v = k.R.int(0, 3);
  k.put(cached('mug' + v, (q) => {
    if (v < 2) { P.tankard(q, 0, 0, 0, { mat: v ? 'pewter' : 'brass' }); return; }
    q.m('ceramic', tint(v === 2 ? '#8a3a2a' : '#a89878'));
    q.lathe2(0, 0, 0, [[0.035, 0], [0.042, 0.02], [0.04, 0.1], [0.036, 0.1], [0.036, 0.08]], { seg: 10 });
    q.pipe(bez([0.04, 0.085, 0], [0.08, 0.09, 0], [0.08, 0.03, 0], [0.04, 0.03, 0], 5), 0.007, 4);
    q.m('gloss', [0.15, 0.06, 0.02]); q.disc(0, 0.085, 0, 0.037, 10);
  }), x, y, z, k.R() * 6);
}
export function wand(k, x, y, z, rot = k.R() * 6) { k.tf(x, y + 0.008, z, rot, () => { k.m('walnut'); k.rod([-0.17, 0, 0], [0.17, -0.003, 0], 0.008, 5, 0.004); k.ball(-0.17, 0, 0, 0.011, 1, 5); }); }
export function sweets(k, x, y, z) {
  const R = k.R;
  P.bowl(k, x, y, z, 0.11, { mat: 'ceramic', tint: tint('#7a2a20') });
  for (let i = 0; i < 9; i++) { const a = R() * TAU, d = R() * 0.07; k.m('gloss', tint(R.pick(['#a83a2a', '#c8a040', '#5a7a3a', '#6a3a6a', '#c87a3a', '#4a2a1a']))); k.ell(x + Math.cos(a) * d, y + 0.05 + R() * 0.02, z + Math.sin(a) * d, 0.018, 0.013, 0.014, 5); }
}
export function fruit(k, x, y, z) {
  const R = k.R; P.bowl(k, x, y, z, 0.16, { mat: 'oak' });
  for (let i = 0; i < 6; i++) { const a = (i / 5) * TAU, d = i === 5 ? 0 : 0.075; k.m('food', tint(R.pick(['#8a2a1a', '#9a3a20', '#7a8a30', '#b06a20']))); k.ball(x + Math.cos(a) * d, y + (i === 5 ? 0.14 : 0.09), z + Math.sin(a) * d, 0.042, 0.92, 8); }
}
export function satchel(k, x, y, z, rot = 0, o = {}) {
  const v = k.R.int(0, 2);
  k.put(cached('sat' + v, (q) => satchelBody(q, { col: ['#5a3a22', '#6a4428', '#5a2a1c'][v] })), x, y, z, rot);
}
function satchelBody(k, o) {
  k.tf(0, 0, 0, 0, () => {
    const c = o.col;
    cloth(k, 'leather', c);
    pad(k, 0, 0.14, 0, 0.38, 0.28, 0.13, { r: 0.04, crown: [0.01, 0.01, 0.025], skip: 'y', n: [3, 2, 1], seg: 1 });
    k.c(mul(tint(c), 0.8));
    pad(k, 0, 0.2, 0.075, 0.39, 0.18, 0.03, { r: 0.012, crown: [0, 0, 0.012], skip: 'z', n: [3, 2, 1], seg: 1 });
    k.m('brass'); for (const s of [-1, 1]) k.bx(s * 0.1, 0.13, 0.1, 0.03, 0.035, 0.01);
    cloth(k, 'leather', c); k.c(mul(tint(c), 0.7));
    ribbon(k, [[-0.19, 0.24, 0], [-0.26, 0.1, 0.08], [-0.15, 0.012, 0.25], [0.1, 0.012, 0.28], [0.25, 0.08, 0.1], [0.19, 0.24, 0]], 0.035, { twist: true, nu: 1, amp: 0, smooth: 3, both: false });
    if (k.R() < 0.6) P.scroll(k, 0.05, 0.27, -0.02, { rot: 0.2 });
  });
  k.uvOff = [0, 0];
}
export function teaSet(k, x, y, z, rot = 0) { k.put(cached('tea', teaBody), x, y, z, rot); }
function teaBody(k) {
  k.tf(0, 0, 0, 0, () => {
    k.m('brass'); k.lathe2(0, 0, 0, [[0, 0], [0.2, 0], [0.22, 0.02], [0.215, 0.022], [0.2, 0.008], [0, 0.008]], { seg: 18, sx: 1.3 });
    P.teapot(k, -0.06, 0.008, 0, { color: '#8a2a20' });
    P.cup(k, 0.14, 0.008, 0.06, { color: '#c8b898' }); P.cup(k, 0.1, 0.008, -0.1, { color: '#c8b898' });
  });
}
/** One student's homework spread, centred at origin on a table top; the student sits at +z. */
export function homework(k, x, y, z, rot = 0, o = {}) {
  const R = k.R;
  k.tf(x, y, z, rot, () => {
    const v = o.v ?? R.int(0, 3);
    if (v === 0) { openBook(k, -0.02, 0, 0.02, { rot: R.range(-0.2, 0.2) }); paper(k, 0.3, 0, 0.08, 0.3); ink(k, 0.28, 0, -0.14); }
    else if (v === 1) { paper(k, 0, 0, 0.05, R.range(-0.2, 0.2)); paper(k, -0.12, 0.004, -0.05, 0.5); ink(k, 0.2, 0, -0.08); stack(k, -0.3, 0, -0.12, R.int(2, 4)); wand(k, 0.22, 0, 0.14); }
    else if (v === 2) { essay(k, -0.05, 0, -0.2, R.range(-0.15, 0.15), 0.42, o.edge ? o.edge + 0.2 : 9, 0.35); ink(k, 0.18, 0, -0.1); cheapBook(k, -0.3, 0, 0, 0.18, 0.05, 0.25, 0.4); crumple(k, 0.3, 0, 0.1); }
    else { openBook(k, 0.05, 0, -0.08, { rot: 0.15, w: 0.17, h: 0.23 }); paper(k, -0.05, 0, 0.16, -0.1, { w: 0.18, h: 0.2 }); mug(k, 0.32, 0, 0.08); stack(k, -0.32, 0, -0.1, 2); }
    if (R() < 0.4) crumple(k, R.range(-0.3, 0.3), 0, -0.28);
  });
}

// ------------------------------------------------------------------ games
function piece(k, x, y, z, kind, s = 1, yaw = 0) {
  const m = k.mname;
  putTinted(k, cached('pc' + kind, (q) => { q.m('marble'); pieceBody(q, 0, 0, 0, kind, 1); }), 'marble', m, [1, 1, 1], x, y, z, yaw, s);
}
function pieceBody(k, x, y, z, kind, s = 1) {
  const H = { p: 0.05, r: 0.062, n: 0.068, b: 0.075, q: 0.088, k: 0.098 }[kind] * s, r = 0.017 * s;
  const pr = { p: [[1, 0], [1, 0.12], [0.45, 0.35], [0.4, 0.6], [0.7, 0.75], [0.55, 0.92], [0, 1]], r: [[1, 0], [1, 0.12], [0.6, 0.3], [0.55, 0.75], [0.85, 0.8], [0.85, 1], [0, 1]], n: [[1, 0], [1, 0.12], [0.6, 0.3], [0.6, 0.5], [0, 0.55]], b: [[1, 0], [1, 0.1], [0.4, 0.35], [0.35, 0.62], [0.65, 0.66], [0.5, 0.72], [0.6, 0.82], [0, 1]], q: [[1.1, 0], [1.1, 0.1], [0.45, 0.35], [0.38, 0.68], [0.7, 0.72], [0.5, 0.78], [0.8, 0.93], [0.3, 0.95], [0, 1]], k: [[1.1, 0], [1.1, 0.1], [0.45, 0.35], [0.4, 0.66], [0.7, 0.7], [0.5, 0.75], [0.75, 0.9], [0, 0.93]] }[kind];
  k.turn(x, y, z, r, H, pr, 6);
  if (kind === 'n') { k.tf(x, y + H * 0.45, z, 0, () => { k.ell(0, H * 0.22, 0, r * 0.5, H * 0.3, r * 0.7, 6); k.ell(0, H * 0.4, r * 0.6, r * 0.42, r * 0.45, r * 0.8, 6); }); }
  if (kind === 'k') { k.bx(x, y + H * 0.98, z, r * 0.25, H * 0.16, r * 0.25); k.bx(x, y + H, z, r * 0.8, r * 0.25, r * 0.25); }
}
/** Wizard chess mid-game. Players sit at ±z. */
export function chess(k, x, y, z, rot = 0, s = 1.25) {
  const R = k.R;
  k.tf(x, y, z, rot, () => {
    k.m('mahogany'); k.rb(0, 0.018, 0, 0.5, 0.036, 0.5, 0.008);
    k.m('brass'); for (const e of [-1, 1]) { k.bx(0, 0.0365, e * 0.215, 0.44, 0.002, 0.008, 'y'); k.bx(e * 0.215, 0.0365, 0, 0.008, 0.002, 0.44, 'y'); }
    k.m('art_chess', 0.9); const q = 0.2, a = k.vertex(-q, 0.0375, q, 0, 1, 0, 0, 0); k.vertex(q, 0.0375, q, 0, 1, 0, 1, 0); k.vertex(q, 0.0375, -q, 0, 1, 0, 1, 1); k.vertex(-q, 0.0375, -q, 0, 1, 0, 0, 1); k.q(a, a + 1, a + 2, a + 3);
    const used = new Set();
    const pos = (f, r) => [-0.175 + f * 0.05, 0.175 - r * 0.05];
    const back = 'rnbqkbnr';
    for (const side of [0, 1]) {
      const setM = () => (side ? k.m('gry_chess_dark') : k.m('gry_chess_light'));
      setM();
      const put = (f, r, kind) => { const rr = side ? 7 - r : r; const key = f * 8 + rr; if (used.has(key)) return false; used.add(key); const [px, pz] = pos(f, rr); piece(k, px, 0.0375, pz, kind, 1, side ? 0 : PI); return true; };
      let lost = 0;
      for (let f = 0; f < 8; f++) {
        if (R() < 0.25) { lost++; continue; }
        put(f, 1 + (R() < 0.55 ? R.int(1, 3) : 0), 'p');
      }
      for (let f = 0; f < 8; f++) {
        const kind = back[f];
        if (kind !== 'k' && R() < 0.2) { lost++; continue; }
        if (kind === 'k' || R() < 0.4) { if (!put(f, 0, kind)) put(f, 2, kind); }
        else for (let t = 0; t < 5; t++) if (put(clamp(f + R.int(-2, 2), 0, 7), R.int(1, 4), kind)) break;
      }
      for (let i = 0; i < Math.min(lost, 5); i++) piece(k, (side ? -1 : 1) * 0.29, 0, (side ? 1 : -1) * (0.18 - i * 0.045), i % 3 ? 'p' : 'n');
    }
    // shattered remains of a captured piece
    k.m('gry_chess_dark'); for (let i = 0; i < 6; i++) k.bx(0.3 + R() * 0.08, 0.006, 0.05 + R() * 0.12, 0.012 + R() * 0.01, 0.012, 0.012, 'y');
  }, s);
}
export function chessTable(k, o = {}) {
  const h = 0.72;
  k.m('gry_polished');
  k.rb(0, h - 0.03, 0, 0.86, 0.06, 0.86, 0.015, 2);
  k.m('mahogany');
  k.rb(0, h - 0.11, 0, 0.7, 0.1, 0.7, 0.01, 1, 'Y');
  k.turn(0, 0.12, 0, 0.07, h - 0.27, BULB, 10);
  for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU + PI / 4, c = Math.cos(a), s = Math.sin(a); k.sweep(PROF.rect(0.06, 0.07, 0.3), bez([0, 0.2, 0], [c * 0.15, 0.2, s * 0.15], [c * 0.25, 0.04, s * 0.25], [c * 0.38, 0.03, s * 0.38], 5), { closed: true, caps: true, crease: 70, scale: (t) => 1.2 - t * 0.5 }); }
  k.m('brass'); k.ball(0, h - 0.11, 0.36, 0.015, 1, 6);
  chess(k, 0, h, 0, 0, 1.2);
  k.mark('col', 0, 0, 0, { sx: 0.86, sy: h, sz: 0.86 });
  return h;
}
export function gobstones(k, x, y, z) {
  const R = k.R;
  cloth(k, 'cloth', '#4a4434'); k.disc(x, y + 0.004, z, 0.3, 20);
  cloth(k, 'cloth', PAL.gold); k.disc(x, y + 0.006, z, 0.22, 20, 1, 0.205);
  for (let i = 0; i < 12; i++) { const a = R() * TAU, d = R() * 0.26; k.m('gloss', tint(R.pick(['#7a2a20', '#2a4a6a', '#b08a30', '#3a6a4a', '#c8c0b0']))); k.ball(x + Math.cos(a) * d, y + 0.024, z + Math.sin(a) * d, 0.02, 1, 6, { rings: 3 }); }
}
export function cards(k, x, y, z) {
  const R = k.R;
  for (let i = 0; i < 10; i++) k.tf(x + R.range(-0.2, 0.2), y + 0.003 + i * 0.0012, z + R.range(-0.15, 0.15), R() * 6, () => { k.m('matte', tint(i % 3 ? '#8a2a20' : '#c8b088')); k.rectXZ(-0.03, -0.045, 0.03, 0.045, 0); });
  k.m('matte', tint('#8a2a20')); k.bx(x + 0.1, y + 0.012, z - 0.05, 0.06, 0.024, 0.09, 'y');
}

// ------------------------------------------------------------------ quidditch
export function broomstick(k, a, b) {
  const d = v3.sub(b, a), L = v3.len(d);
  k.along(a, d, () => {
    k.m('mahogany'); k.lathe2(0, 0.45, 0, [[0.022, 0], [0.018, 0.3], [0.016, L - 0.5], [0.012, L - 0.46], [0, L - 0.45]], { seg: 7 });
    k.m('gry_twig'); k.lathe2(0, 0, 0, [[0.03, 0], [0.075, 0.08], [0.085, 0.2], [0.06, 0.38], [0.028, 0.52]], { seg: 10, crease: 80, mod: (t) => 1 + 0.07 * Math.sin(t * 5) });
    k.m('brass'); k.cyl(0, 0.44, 0, 0.045, 0.036, 0.04, 8, 0); k.cyl(0, 0.36, 0, 0.066, 0.06, 0.02, 8, 0);
    for (const s of [-1, 1]) k.rod([0, 0.56, 0], [s * 0.12, 0.54, 0.03], 0.008, 4);
  });
}
export function quaffle(k, x, y, z) {
  k.m('leather_red'); k.ball(x, y + 0.14, z, 0.14, 1, 14);
  k.m('leather_black'); for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU; k.ell(x + Math.cos(a) * 0.125, y + 0.17, z + Math.sin(a) * 0.125, 0.03, 0.04, 0.03, 6); }
}
/** Wall rack with brooms; back at z=0. */
export function broomRack(k) {
  k.m('oak_dark');
  k.rb(0, 0.06, 0.2, 1.5, 0.12, 0.4, 0.015, 1, 'y');
  k.rb(0, 1.25, 0.03, 1.5, 0.14, 0.06, 0.012);
  for (const s of [-1, 1]) k.rb(s * 0.72, 0.7, 0.03, 0.08, 1.4, 0.06, 0.012);
  for (let i = 0; i < 4; i++) {
    const x = -0.5 + i * 0.33;
    k.m('oak_dark'); for (const s of [-1, 1]) k.rod([x + s * 0.05, 1.25, 0.05], [x + s * 0.05, 1.27, 0.2], 0.012, 5);
    if (i !== 2) broomstick(k, [x + 0.02, 0.12, 0.24], [x, 1.75 + (i % 2) * 0.08, 0.13]);
  }
  k.mark('col', 0, 0, 0.2, { sx: 1.5, sy: 1.5, sz: 0.4 });
}
export function quidditchCrate(k) {
  k.m('oak_old'); k.rb(0, 0.2, 0, 0.9, 0.4, 0.5, 0.015, 1, 'y');
  k.m('iron'); for (const s of [-1, 1]) k.bx(s * 0.3, 0.2, 0, 0.04, 0.405, 0.51, 'y');
  k.m('black'); k.rectXZ(-0.42, -0.22, 0.42, 0.22, 0.402);
  k.m('oak_old'); k.tf(0, 0.4, -0.25, [-1.75, 0, 0], () => k.rb(0, 0.02, 0.25, 0.9, 0.04, 0.5, 0.01));
  quaffle(k, 0, 0.3, 0);
  k.m('iron'); for (const s of [-1, 1]) k.ball(s * 0.28, 0.42, 0, 0.11, 1, 10);
  k.m('gold'); k.ball(0.14, 0.42, 0.16, 0.02, 1, 6);
  k.mark('col', 0, 0, 0, { sx: 0.9, sy: 0.5, sz: 0.5 });
}

// ------------------------------------------------------------------ lights
/** Cheap candle for fixtures seen from a distance. */
export function taper(k, x, y, z, h = 0.16, r = 0.018, flame = 1.5) {
  k.m('wax', 0.85);
  k.lathe2(x, y, z, [[r, 0], [r, h * 0.7], [r, h], [0, h]], { seg: 7, crease: 60, pen: (i) => k.user([0, 0.1, 0.8, 0.8][i], 0) });
  k.mark('flame', x, y + h + 0.004, z, { size: flame });
}
function chainTo(k, y0, y1, s = 0.05) {
  if (y1 - y0 < 0.05) return;
  k.m('gry_iron');
  if (y1 - y0 > 1.2) { P.chain(k, [0, y0, 0], [0, y0 + 0.6, 0], s); k.rod([0, y0 + 0.6, 0], [0, y1, 0], s * 0.28, 5); }
  else P.chain(k, [0, y0, 0], [0, y1, 0], s);
}

/** Wrought iron and brass corona. Origin at ring centre. */
export function corona(k, o = {}) {
  const r = o.r || 1.1, n = o.n || 12, drop = o.drop || 1.5, top = Math.min(r * 0.8, drop - 0.15);
  k.m('gry_iron');
  k.lathe2(0, -0.06, 0, [[r - 0.02, 0], [r + 0.02, 0], [r + 0.02, 0.12], [r - 0.02, 0.12], [r - 0.02, 0]], { seg: 36, crease: 30 });
  k.m('gry_brass');
  k.torus(0, 0.06, 0, r + 0.02, 0.012, 36, 4); k.torus(0, -0.06, 0, r + 0.02, 0.012, 36, 4);
  for (let i = 0; i < n; i++) {
    const a = ((i + 0.5) / n) * TAU;
    k.tf(Math.cos(a) * (r + 0.024), 0, Math.sin(a) * (r + 0.024), Math.atan2(Math.cos(a), Math.sin(a)), () => { stud(k, 0, 0, 0, 0.03); k.slab([[-0.025, 0.06], [0, 0.14], [0.025, 0.06]], -0.03, -0.015, { back: true }); });
  }
  const r2 = r * 0.5, y2 = top * 0.45;
  k.m('gry_iron'); k.torus(0, y2, 0, r2, 0.02, 24, 4);
  k.turn(0, -0.45, 0, 0.065, 0.45 + top + 0.05, [[0, 0], [0.5, 0.08], [1, 0.16], [0.4, 0.24], [0.5, 0.4], [1.3, 0.5], [0.5, 0.6], [0.4, 0.9], [0.8, 0.96], [0.3, 1]], 8);
  const arms = 6;
  for (let i = 0; i < arms; i++) {
    const a = (i / arms) * TAU, c = Math.cos(a), s = Math.sin(a), Q = (u, v) => [c * u, v, s * u];
    k.pipe(bez(Q(0.03, -0.2), Q(r * 0.5, -0.3), Q(r * 0.7, 0), Q(r, 0), 7), 0.016, 4);
    k.pipe(bez(Q(0.03, y2 - 0.15), Q(r2 * 0.6, y2 - 0.2), Q(r2, y2 - 0.1), Q(r2, y2), 4), 0.012, 4);
    k.rod(Q(r, 0.06), Q(0, top), 0.01, 4);
    const pts = []; for (let j = 0; j <= 9; j++) { const t = j / 9, b = t * 5, rr = 0.12 * r * (1 - t * 0.7); pts.push(Q(r * 0.62 + Math.cos(b) * rr, 0.12 * r + Math.sin(b) * rr)); }
    k.pipe(pts, 0.009, 3);
  }
  chainTo(k, top, drop, 0.07);
  const cand = (x, y, z, i) => { k.m('gry_brass'); k.lathe2(x, y, z, [[0.012, 0], [0.05, 0.03], [0.025, 0.035]], { seg: 8 }); taper(k, x, y + 0.03, z, 0.15 + ((i * 7) % 5) * 0.02, 0.022, 1.8); };
  for (let i = 0; i < n; i++) { const a = (i / n) * TAU; cand(Math.cos(a) * r, 0.06, Math.sin(a) * r, i); }
  const n2 = Math.round(n / 2); for (let i = 0; i < n2; i++) { const a = ((i + 0.5) / n2) * TAU; cand(Math.cos(a) * r2, y2, Math.sin(a) * r2, i + 3); }
  k.mark('halo', 0, 0.25, 0, { size: r * 3.2, color: [0.045, 0.022, 0.008] });
}

/** Hanging brass lantern with warm glass. Origin at centre. */
export function hangLamp(k, o = {}) {
  const s = o.s || 1;
  k.tf(0, 0, 0, 0, () => {
    k.m('gry_lamp');
    k.lathe2(0, -0.16, 0, [[0.08, 0], [0.13, 0.1], [0.14, 0.2], [0.11, 0.32]], { seg: 8, flat: true, fixed: true, pen: (i) => k.c([0.75, 1, 0.7][i] ?? 1) });
    k.m(o.mat || 'gry_brass');
    k.lathe2(0, 0.16, 0, [[0.15, 0], [0.16, 0.02], [0.1, 0.06], [0.07, 0.14], [0.02, 0.2], [0.015, 0.26], [0, 0.27]], { seg: 8, flat: true, fixed: true });
    k.lathe2(0, -0.32, 0, [[0, 0], [0.02, 0.06], [0.015, 0.09], [0.1, 0.15], [0.1, 0.17]], { seg: 8, flat: true, fixed: true });
    for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU, c = Math.cos(a), d = Math.sin(a); k.pipe([[c * 0.085, -0.16, d * 0.085], [c * 0.135, -0.06, d * 0.135], [c * 0.145, 0.04, d * 0.145], [c * 0.115, 0.16, d * 0.115]], 0.009, 3); }
    k.torus(0, 0.0, 0, 0.145, 0.008, 8, 3);
  }, s);
  if (o.drop) chainTo(k, 0.26 * s, o.drop, 0.045);
  k.mark('halo', 0, 0, 0, { size: 1.4 * s, color: [0.06, 0.03, 0.01] });
}

/** Victorian oil lamp: brass font and a domed amber glass shade. */
export function shadeLamp(k, x, y, z, o = {}) {
  k.m('gry_brass');
  k.lathe2(x, y, z, [[0, 0], [0.085, 0], [0.085, 0.015], [0.04, 0.05], [0.022, 0.12], [0.075, 0.18], [0.08, 0.22], [0.03, 0.27], [0.03, 0.31]], { seg: 10, crease: 60 });
  const c = o.col || [1, 0.85, 0.7];
  k.m('gry_shade', c);
  const pr = [[0.05, 0], [0.12, 0.03], [0.155, 0.09], [0.15, 0.15], [0.11, 0.21], [0.05, 0.25], [0.04, 0.28]];
  k.lathe2(x, y + 0.29, z, pr, { seg: 16, crease: 85, mod: (a) => 1 + 0.025 * Math.cos(a * 8), pen: (i, t, a) => { const f = [0.55, 0.85, 1, 0.9, 0.65, 0.5, 0.45][i] * (0.9 + 0.1 * Math.cos(a * 8)); k.c(c[0] * f, c[1] * f, c[2] * f); } });
  k.m('gry_brass'); k.torus(x, y + 0.3, z, 0.07, 0.01, 10, 3); k.torus(x, y + 0.57, z, 0.042, 0.008, 10, 3);
  k.mark('halo', x, y + 0.42, z, { size: 0.9, color: [0.05, 0.024, 0.008] });
}
/** Tall wrought-iron candle stand. */
export function floorLamp(k, o = {}) {
  k.m('gry_iron');
  for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU, c = Math.cos(a), s = Math.sin(a); k.pipe(bez([0, 0.3, 0], [c * 0.1, 0.25, s * 0.1], [c * 0.15, 0.02, s * 0.15], [c * 0.26, 0.015, s * 0.26], 5), 0.016, 4); }
  k.turn(0, 0.25, 0, 0.02, 1.15, [[1.3, 0], [1, 0.1], [1.8, 0.3], [1, 0.34], [0.9, 0.7], [1.6, 0.73], [0.9, 0.76], [0.9, 1]], 6);
  k.lathe2(0, 1.38, 0, [[0.02, 0], [0.07, 0.03], [0.03, 0.035]], { seg: 12 });
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU + 0.4, c = Math.cos(a), s = Math.sin(a);
    k.m('gry_iron'); k.pipe(bez([0, 1.2, 0], [c * 0.15, 1.12, s * 0.15], [c * 0.22, 1.2, s * 0.22], [c * 0.22, 1.32, s * 0.22], 5), 0.01, 4);
    k.m('gry_brass'); k.lathe2(c * 0.22, 1.32, s * 0.22, [[0.01, 0], [0.045, 0.025], [0.02, 0.03]], { seg: 10 });
    taper(k, c * 0.22, 1.345, s * 0.22, 0.18 + (i % 2) * 0.04, 0.018, 1.5);
  }
  taper(k, 0, 1.41, 0, 0.24, 0.03, 1.8);
  k.mark('halo', 0, 1.6, 0, { size: 1.3, color: [0.05, 0.024, 0.008] });
  k.mark('cyl', 0, 0, 0, { r: 0.22, h: 1.6 });
}
/** Three-branch wall sconce. */
export function wallSconce(k, o = {}) {
  k.m('gry_brass');
  k.slab([[0, -0.2], [0.06, -0.08], [0.07, 0.05], [0, 0.2], [-0.07, 0.05], [-0.06, -0.08]], 0, 0.02, { bevel: 0.01 });
  const n = o.n || 3;
  for (let i = 0; i < n; i++) {
    const dx = (i - (n - 1) / 2) * 0.2, dz = 0.24 - Math.abs(dx) * 0.3, dy = Math.abs(dx) > 0.01 ? 0.02 : 0.1;
    k.m('gry_brass');
    k.pipe(bez([0, -0.05, 0.02], [dx * 0.4, -0.2, dz], [dx, -0.12, dz], [dx, dy, dz], 6), 0.011, 4);
    k.lathe2(dx, dy, dz, [[0.01, 0], [0.05, 0.025], [0.018, 0.03]], { seg: 6 });
    taper(k, dx, dy + 0.025, dz, 0.16, 0.016, 1.5);
  }
  k.mark('halo', 0, 0.3, 0.22, { size: 1.0, color: [0.04, 0.02, 0.007] });
}
export function pillarCandles(k, x, y, z, n = 3, s = 1) { k.put(cached('pil' + n, (q) => P.candleCluster(q, 0, 0, 0, n, { s: 1, mat: 'brass', drips: 1, seg: 7 })), x, y, z, x * 3 + z, s); }
export function candelabra(k, h = 0.4, arms = 4) { k.put(cached('cnd' + arms, (q) => P.candelabra(q, 0, 0, 0, { h: 0.4, arms, mat: 'gry_brass' })), 0, 0, 0, 0.3, h / 0.4); }
export function stick(k, h = 0.28) { k.put(cached('stick', (q) => P.candlestick(q, 0, 0, 0, { h: 0.28, drips: 1, mat: 'gry_brass' })), 0, 0, 0, 0, h / 0.28); }

// ------------------------------------------------------------------ wall fittings
/** Notice board, centre at origin on the wall. `art` is filled by caller via o.face(w,h,z). */
export function noticeBoard(k, w = 2.0, h = 1.3, o = {}) {
  const R = k.R;
  k.m('oak_dark'); k.jitterUV();
  k.rb(0, 0, 0.03, w + 0.1, h + 0.1, 0.06, 0.01, 1, 'z');
  k.mould(rectLoop(-w / 2, -h / 2, w / 2, h / 2), [[0, 0.05], [0, 0.09], [0.03, 0.11], [0.08, 0.1], [0.11, 0.06], [0.12, 0]], 0, { loop: true, inside: [0.06, 0] });
  // pediment
  k.tf(0, h / 2 + 0.1, 0, 0, () => {
    k.rb(0, 0.03, 0.07, w + 0.36, 0.06, 0.14, 0.015);
    k.slab([[-w * 0.4, 0.06], ...archHead(w * 0.8, 'seg', 0.28, 8).map(([x, y]) => [x, y + 0.06])], 0, 0.06, { bevel: 0.012 });
    for (const s of [-1, 1]) k.turn(s * (w / 2 + 0.08), 0.06, 0.07, 0.04, 0.2, TURN.finial, 6);
  });
  k.rb(0, -h / 2 - 0.14, 0.09, w + 0.2, 0.04, 0.18, 0.01);
  if (!o.custom) { k.m('art_notices'); artQuad(k, -w / 2, -h / 2, w / 2, h / 2, 0.062); }
  // loose pinned sheets with curled corners
  const n = o.custom ? 5 : 9;
  for (let i = 0; i < n; i++) {
    const sw = R.range(0.16, 0.24), sh = sw * 1.3, x = R.range(-w / 2 + 0.15, w / 2 - 0.15), y = o.custom ? -h / 2 + R.range(0.12, 0.3) : R.range(-h / 2 + 0.18, h / 2 - 0.18);
    k.tf(x, y, 0.068 + i * 0.002, [0, 0, R.range(-0.2, 0.2)], () => {
      k.m('art_manuscript', R.pick([1, [1, 0.9, 0.8], [0.95, 0.85, 0.85], [0.9, 0.95, 0.85]]));
      const c = R.range(0.01, 0.04), cr = R() < 0.5 ? [0.05, 0.3, 0.95, 0.95] : [0.1, 0.05, 0.9, 0.75];
      k.surf(3, 3, (u, v) => [(u - 0.5) * sw, (v - 0.5) * sh, c * (1 - v) ** 2 * (0.4 + u)], { face: [0, 0, 1], raw: true, uv: (u, v) => [lerp(cr[0], cr[2], u), lerp(cr[1], cr[3], v)] });
      k.m('gloss', tint(R.pick(['#a02018', '#c09030', '#2a4a8a']))); k.ball(0, sh / 2 - 0.02, 0.008, 0.01, 1, 5);
    });
  }

  k.uvOff = [0, 0];
}

/** Longcase clock. Returns pendulum pivot. */
export function longcase(k) {
  const wood = 'mahogany';
  k.m(wood); k.jitterUV();
  k.rb(0, 0.08, 0, 0.66, 0.16, 0.42, 0.02, 1, 'y');
  k.rb(0, 0.45, 0, 0.58, 0.6, 0.36, 0.015);
  k.rb(0, 0.45, 0.185, 0.4, 0.4, 0.02, 0.01);
  k.rb(0, 0.78, 0, 0.62, 0.07, 0.4, 0.02);
  // trunk with open window
  const y0 = 0.81, y1 = 1.85;
  k.bx(0, (y0 + y1) / 2, -0.13, 0.46, y1 - y0, 0.04);
  for (const s of [-1, 1]) { k.rb(s * 0.2, (y0 + y1) / 2, 0, 0.07, y1 - y0, 0.3, 0.01); k.turn(s * 0.25, y0, 0.13, 0.025, y1 - y0, TURN.post, 6); }
  k.rb(0, y0 + 0.06, 0.14, 0.36, 0.12, 0.03, 0.008); k.rb(0, y1 - 0.05, 0.14, 0.36, 0.1, 0.03, 0.008);
  k.keep(() => { k.m('velvet', tint('#3a1410')); k.rectXY(-0.17, y0, 0.17, y1, -0.105); });
  k.m('brass'); for (const s of [-1, 1]) { k.cyl(s * 0.12, 1.35 + s * 0.08, -0.05, 0.025, 0.025, 0.18, 8, 3); k.rod([s * 0.12, 1.5, -0.05], [s * 0.12, y1, -0.05], 0.003, 3); }
  k.m(wood);
  k.rb(0, y1 + 0.03, 0, 0.6, 0.07, 0.4, 0.02);
  const hy = y1 + 0.36;
  k.rb(0, hy, -0.02, 0.56, 0.6, 0.32, 0.012);
  for (const s of [-1, 1]) { k.turn(s * 0.29, y1 + 0.06, 0.16, 0.028, 0.6, TURN.post, 8); }
  k.tf(0, hy + 0.3, 0, 0, () => {
    k.slab(archHead(0.56, 'round', 0, 8).map(([x, y]) => [x, y * 0.6]), -0.18, 0.14);
    k.rb(0, 0.0, 0, 0.68, 0.06, 0.44, 0.015);
    k.archMould(archHead(0.6, 'ell', 0.2, 8), [[0, 0], [0, 0.05], [0.05, 0.06], [0.07, 0]], 0.14);
    k.m('brass'); for (const s of [-1, 1]) k.turn(s * 0.3, 0.03, 0.15, 0.035, 0.2, TURN.finial, 8); k.turn(0, 0.24, 0.1, 0.04, 0.24, TURN.finial, 8);
    k.m('gry_moon'); k.poly(archHead(0.36, 'ell', 0.12, 8).map(([x, y]) => [x, y + 0.03]), 0.145);
  });
  k.m('brass'); k.rectXY(-0.23, hy - 0.23, 0.23, hy + 0.23, 0.142);
  k.m('art_clock', [0.8, 0.72, 0.6]); artDisc(k, 0, hy, 0.146, 0.21, 32, 0.47);
  k.m('gilt'); k.tf(0, hy, 0.148, [PI / 2, 0, 0], () => k.torus(0, 0, 0, 0.215, 0.014, 28, 4));
  k.mark('col', 0, 0, 0, { sx: 0.66, sy: 2.6, sz: 0.42 });
  k.uvOff = [0, 0];
  return [0, y1 - 0.08, 0.03];
}
export function pendulum(k) {
  k.m('brass'); k.bx(0, -0.3, 0, 0.014, 0.6, 0.006);
  k.tf(0, -0.62, 0, [PI / 2, 0, 0], () => k.lathe2(0, -0.015, 0, [[0, 0], [0.08, 0.008], [0.09, 0.015], [0.08, 0.022], [0, 0.035]], { seg: 18, crease: 70 }));
}
/** Round wall clock. */
export function wallClock(k, r = 0.4) {
  k.tf(0, 0, 0, [PI / 2, 0, 0], () => {
    k.m('oak_dark'); k.lathe2(0, 0, 0, [[r * 1.22, 0], [r * 1.22, 0.06], [r * 1.15, 0.1], [r * 1.05, 0.1], [r, 0.07]], { seg: 32 });
    k.m('gilt'); k.torus(0, 0.09, 0, r * 1.03, 0.02, 32, 5);
  });
  k.m('art_clock', [0.62, 0.55, 0.45]); artDisc(k, 0, 0, 0.075, r, 36, 0.47);
  k.m('gilt'); for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; stud(k, Math.cos(a) * r * 1.12, Math.sin(a) * r * 1.12, 0.1, 0.014); }
  k.turn(0, r * 1.18, 0.05, 0.04, 0.16, TURN.finial, 8);
}

/** Heater shield with domed face. */
export function shieldOut(w, h) {
  return [[-w / 2, h / 2], [0, h / 2 + h * 0.02], [w / 2, h / 2], ...qbez([w / 2, h * 0.1], [w / 2, -h * 0.3], [0, -h / 2], 8), ...qbez([0, -h / 2], [-w / 2, -h * 0.3], [-w / 2, h * 0.1], 8).slice(1)];
}
export function crestShield(k, w, h, o = {}) { k.put(cached('shield' + (h / w).toFixed(2), (q) => shieldBody(q, 0.6, (0.6 * h) / w, o)), 0, 0, 0, 0, w / 0.6); }
function shieldBody(k, w, h, o) {
  const out = shieldOut(w, h), d = o.d || w * 0.06;
  k.m(o.rim || 'gilt'); k.slab(out, 0, d, { bevel: d * 0.3 });
  const inner = out.map(([x, y]) => [x * 0.9, y * 0.92]);
  k.mould(inner, [[-w * 0.01, 0], [0, d * 0.5], [w * 0.025, d * 0.6], [w * 0.04, 0]], d, { loop: true, inside: [w * 0.015, -0.05] });
  k.m(o.mat || 'gry_crest');
  // domed face: concentric rings
  const sc = o.zoom || 1.12, N = inner.length, rings = 4, b = k.vcount, bulge = o.bulge ?? w * 0.05;
  k.uvOff = [0, 0];
  for (let j = 0; j <= rings; j++) {
    const t = 1 - j / rings;
    for (let i = 0; i < N; i++) {
      const x = inner[i][0] * t, y = inner[i][1] * t + 0.03 * h * (1 - t);
      const z = d + 0.004 + bulge * (1 - t * t);
      const nn = v3.norm([(x / w) * 0.5 * t, (y / h) * 0.5 * t, 1]);
      k.vertex(x, y, z, nn[0], nn[1], nn[2], 0.5 + (x / w) * sc * 0.82, 0.5 + ((y - h * 0.04) / w) * sc * 0.82);
    }
  }
  for (let j = 0; j < rings; j++) for (let i = 0; i < N; i++) { const a = b + j * N + i, c = b + j * N + ((i + 1) % N); k.q(a, c, c + N, a + N); }
}
export function sword(k, L = 1.3) { // along +y, grip at origin
  k.m('steel');
  k.sweep([[-0.03, 0], [0, 0.008], [0.03, 0], [0, -0.008]], [[0, 0.12, 0], [0, L * 0.85, 0], [0, L, 0]], { closed: true, ref: [0, 0, 1], scale: (t) => (t > 0.99 ? 0.05 : 1 - t * 0.3), crease: 20 });
  k.m('gilt'); k.sweep(PROF.rect(0.035, 0.03, 0.3), [[-0.16, 0.15, 0], [-0.08, 0.12, 0], [0, 0.115, 0], [0.08, 0.12, 0], [0.16, 0.15, 0]], { closed: true, caps: true, ref: [0, 0, 1] });
  k.ball(0, -0.1, 0, 0.03, 1, 8);
  k.m('leather_red'); k.cyl(0, -0.08, 0, 0.017, 0.017, 0.19, 6, 0);
  k.m('gem', [0.8, 0.05, 0.04]); k.ball(0, 0.115, 0.018, 0.014, 1, 6); k.ball(0, -0.1, 0.026, 0.012, 1, 6);
}
export function armsTrophy(k, s = 1) {
  k.tf(0, 0, 0, 0, () => {
    for (const e of [-1, 1]) k.tf(e * 0.55, -0.55, 0.03 + e * 0.008, [0, 0, e * 0.78], () => sword(k, 1.6));
    k.tf(0, 0, 0.06, 0, () => crestShield(k, 0.75, 0.95));
  }, s);
}

/** Gilt-framed picture with carved corners. */
export function picture(k, w, h, mat, o = {}) {
  const f = o.frame || clamp(Math.min(w, h) * 0.12, 0.06, 0.16);
  k.m(mat, o.t ?? 0.9); artQuad(k, -w / 2, -h / 2, w / 2, h / 2, 0.03, o.crop);
  k.m(o.frameMat || 'gilt');
  k.mould(rectLoop(-w / 2, -h / 2, w / 2, h / 2), [[-0.005, 0.02], [0, 0.05], [f * 0.2, 0.06], [f * 0.3, 0.045], [f * 0.55, 0.06], [f * 0.8, 0.1], [f, 0.09], [f * 1.08, 0]], 0, { loop: true, inside: [f * 0.5, -0.05], crease: 50 });
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) k.ell(sx * (w / 2 + f * 0.7), sy * (h / 2 + f * 0.7), 0.09, f * 0.35, f * 0.35, f * 0.2, 6);
}

// ------------------------------------------------------------------ hearth tools
export function fireTools(k) {
  k.m('iron'); k.cyl(0, 0, 0, 0.14, 0.12, 0.03, 10); k.rod([0, 0, 0], [0, 0.8, 0], 0.012, 6); k.torus(0, 0.72, 0, 0.08, 0.01, 10, 4);
  k.m('brass'); k.ball(0, 0.83, 0, 0.03, 1.2, 8);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU + 0.4, x = Math.cos(a) * 0.09, z = Math.sin(a) * 0.09;
    k.m('iron'); k.rod([x, 0.12, z], [x, 0.74, z], 0.008, 4);
    if (i === 0) k.bx(x, 0.16, z, 0.1, 0.12, 0.01); if (i === 1) { k.m('gry_twig'); k.cyl(x, 0.08, z, 0.04, 0.02, 0.12, 6); }
    k.m('brass'); k.ball(x, 0.77, z, 0.02, 1, 6);
  }
}
export function log(k, a, b, r, seed = 0) {
  k.m('bark', 0.8 + ((seed * 0.37) % 0.3)); k.jitterUV();
  k.pipe([a, v3.lerp(a, b, 0.5), b], (t) => r * (1 + 0.06 * Math.sin(t * 5 + seed)), 7);
  k.m('pine', [0.75, 0.62, 0.5]);
  const d = v3.norm(v3.sub(b, a));
  k.along(a, v3.scale(d, -1), () => k.disc(0, 0.002, 0, r * 0.95, 7)); k.along(b, d, () => k.disc(0, 0.002, 0, r * 0.95, 7));
  k.uvOff = [0, 0];
}
export function logBasket(k) {
  k.m('wicker', 0.8);
  k.lathe2(0, 0, 0, [[0.26, 0], [0.32, 0.1], [0.36, 0.42], [0.34, 0.42], [0.3, 0.1]], { seg: 16 });
  k.torus(0, 0.42, 0, 0.35, 0.025, 16, 5);
  for (let i = 0; i < 7; i++) { const a = (i / 7) * TAU, d = i ? 0.17 : 0; log(k, [Math.cos(a) * d * 0.8, 0.1, Math.sin(a) * d * 0.8], [Math.cos(a) * d * 1.4, 0.62 + (i % 3) * 0.07, Math.sin(a) * d * 1.4], 0.065, i); }
  k.mark('cyl', 0, 0, 0, { r: 0.36, h: 0.6 });
}
export function logStack(k, w = 1.2, rows = 5, d = 0.5) {
  const R = k.R; let y = 0.08;
  for (let j = 0; j < rows; j++) {
    let x = -w / 2 + 0.08 + (j % 2) * 0.06;
    while (x < w / 2 - 0.06) { const r = R.range(0.06, 0.09); log(k, [x, y, -d / 2], [x + R.range(-0.02, 0.02), y + R.range(-0.01, 0.01), d / 2 + R.range(-0.05, 0.04)], r, R() * 9); x += r * 2 + 0.01; }
    y += 0.135;
  }
}

/** Knitting basket, slippers, odds and ends. */
export function knitting(k, x, y, z) {
  k.m('wicker'); k.lathe2(x, y, z, [[0.14, 0], [0.18, 0.2], [0.17, 0.2], [0.13, 0.03], [0, 0.03]], { seg: 12 });
  [[0.05, 0.03, PAL.crimson], [-0.06, 0.02, PAL.gold], [0, -0.07, PAL.cream]].forEach(([a, b, c]) => { k.m('wool', tint(c)); k.ball(x + a, y + 0.17, z + b, 0.07, 1, 8); });
  k.m('pine', 0.7); k.rod([x - 0.08, y + 0.17, z], [x + 0.1, y + 0.3, z + 0.05], 0.006, 4); k.rod([x - 0.05, y + 0.17, z + 0.05], [x + 0.12, y + 0.28, z - 0.03], 0.006, 4);
}
export function owlPerch(k) {
  k.m('oak_dark'); k.lathe2(0, 0, 0, [[0.22, 0], [0.22, 0.03], [0.08, 0.08], [0.03, 0.15]], { seg: 10 });
  k.turn(0, 0.14, 0, 0.03, 1.35, TURN.post, 8);
  k.rod([-0.3, 1.5, 0], [0.3, 1.5, 0], 0.022, 6);
  k.m('brass'); for (const s of [-1, 1]) k.ball(s * 0.31, 1.5, 0, 0.03, 1, 6);
  k.cyl(0, 1.2, 0, 0.16, 0.18, 0.02, 12, 3);
  k.mark('cyl', 0, 0, 0, { r: 0.22, h: 1.5 });
}
export function coatStand(k) {
  k.m('oak_dark'); k.turn(0, 0.1, 0, 0.035, 1.75, TURN.post, 8); k.turn(0, 1.85, 0, 0.04, 0.12, TURN.finial, 6);
  for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU + 0.5, c = Math.cos(a), s = Math.sin(a); k.pipe(bez([0, 0.25, 0], [c * 0.15, 0.25, s * 0.15], [c * 0.2, 0.02, s * 0.2], [c * 0.3, 0.02, s * 0.3], 5), 0.02, 5, { caps: 'end' }); k.pipe(bez([0, 1.6, 0], [c * 0.15, 1.55, s * 0.15], [c * 0.15, 1.7, s * 0.15], [c * 0.2, 1.75, s * 0.2], 5), 0.012, 4); }
  // hanging robe
  k.m('cloth', tint('#2c2826'));
  k.lathe2(0.15, 0.5, 0.08, [[0.17, 0], [0.16, 0.3], [0.13, 0.7], [0.1, 1.0], [0.06, 1.12], [0.02, 1.22]], { seg: 18, crease: 80, sx: 0.55, mod: (a, t) => 1 + 0.16 * Math.sin(a * 6) * (1 - t * 0.8), pen: (i, t, a) => k.occ(0.7 + 0.3 * Math.sin(a * 6)) });
  scarf(k, [[-0.1, 0.95, 0.12], [-0.12, 1.45, 0.1], [-0.14, 1.72, 0.06], [-0.2, 1.62, 0.1], [-0.22, 1.1, 0.16]], { side: [1, 0, 0.3] });
  // pointed hat
  k.m('cloth', tint('#2a2420')); k.tf(0.1, 1.74, -0.14, [0.3, 0, -0.3], () => k.lathe2(0, 0, 0, [[0.2, 0], [0.1, 0.02], [0.07, 0.15], [0, 0.36]], { seg: 12 }));
  k.mark('cyl', 0, 0, 0, { r: 0.3, h: 1.9 });
}
export function gramophone(k, x, y, z, rot) {
  k.tf(x, y, z, rot, () => {
    k.m('mahogany'); k.rb(0, 0.07, 0, 0.34, 0.14, 0.34, 0.012);
    k.m('black'); k.cyl(0, 0.14, 0, 0.13, 0.13, 0.008, 16);
    k.m('brass'); k.pipe(bez([0.12, 0.14, -0.12], [0.14, 0.35, -0.16], [0.05, 0.35, -0.1], [0.02, 0.36, -0.05], 6), 0.015, 6);
    k.along([0.02, 0.36, -0.05], [0, 0.6, 1], () => { const pr = [[0.015, 0], [0.025, 0.12], [0.05, 0.24], [0.11, 0.33], [0.22, 0.38]]; k.lathe2(0, 0, 0, pr, { seg: 16, crease: 80, mod: (a, t) => 1 + 0.06 * Math.cos(a * 8) * t }); k.lathe2(0, 0, 0, pr.map(([r, h]) => [r * 0.97, h + 0.002]), { seg: 16, crease: 80, inward: true }); });
  });
}

// ------------------------------------------------------------------ odds and ends
/** Low octagonal centre table with a pierced gallery. */
export function centreTable(k, r = 0.85, h = 0.62) {
  k.m('walnut');
  k.lathe2(0, h - 0.06, 0, [[0, 0], [r - 0.03, 0], [r, 0.02], [r, 0.045], [r - 0.015, 0.06], [0, 0.06]], { seg: 8, flat: true, fixed: true });
  k.m('oak_dark');
  k.lathe2(0, h - 0.2, 0, [[r * 0.86, 0], [r * 0.88, 0.02], [r * 0.88, 0.14]], { seg: 8, flat: true, fixed: true });
  k.lathe2(0, 0.12, 0, [[r * 0.7, 0], [r * 0.7, 0.04], [0, 0.04]], { seg: 8, flat: true, fixed: true });
  for (let i = 0; i < 8; i += 2) { const a = ((i + 0.5) / 8) * TAU; k.turn(Math.cos(a) * r * 0.72, 0, Math.sin(a) * r * 0.72, 0.05, h - 0.18, BULB, 8); }
  k.m('carved_wood', 0.8); k.lathe2(0, h - 0.17, 0, [[r * 0.885, 0], [r * 0.885, 0.09]], { seg: 8, flat: true, fixed: true });
  k.mark('cyl', 0, 0, 0, { r: r * 0.95, h });
  return h;
}
/** Pair of slippers. */
export function slippers(k, x, y, z, rot) {
  k.tf(x, y, z, rot, () => {
    for (const s of [-1, 1]) k.tf(s * 0.07, 0, s * 0.03, s * 0.15, () => { cloth(k, 'gry_velvet', PAL.wine); k.ell(0, 0.03, 0, 0.05, 0.035, 0.13, 8, { rings: 4 }); k.m('fur', 0.8); k.torus(0, 0.055, -0.04, 0.035, 0.012, 8, 3, { sz: 1.4 }); });
  });
}
/** Rolled blanket lying along x. */
export function bedroll(k, x, y, z, rot, mat = 'tartan', col = null) {
  k.tf(x, y + 0.11, z, [0, rot, PI / 2], () => {
    cloth(k, mat, col); k.lathe2(0, -0.3, 0, [[0, 0.02], [0.1, 0], [0.115, 0.03], [0.115, 0.57], [0.1, 0.6], [0, 0.58]], { seg: 10, crease: 70 });
    k.m('gry_leather'); for (const v of [-0.17, 0.17]) k.cyl(0, v, 0, 0.12, 0.12, 0.03, 10, 0);
  });
}
/** Robe slung over a chair back (chair frame). */
export function robeOnChair(k) {
  cloth(k, 'cloth', '#2a2624');
  ribbon(k, [[0, 0.7, -0.18], [0, 0.95, -0.21], [0.02, 1.06, -0.26], [0.03, 0.95, -0.31], [0.04, 0.45, -0.33]], (t) => 0.36 + 0.14 * t, { side: [1, 0, 0], amp: (t) => 0.01 + 0.02 * t, folds: 4, nu: 12, smooth: 3 });
}
/** Butterbeer crate. */
export function butterbeer(k, x, y, z, rot) {
  k.tf(x, y, z, rot, () => {
    k.m('oak_old'); k.rb(0, 0.1, 0, 0.5, 0.2, 0.34, 0.01, 1, 'y');
    k.m('black'); k.rectXZ(-0.22, -0.14, 0.22, 0.14, 0.202);
    const b = cached('bb', (q) => P.bottle(q, 0, 0, 0, { color: '#7a4a14', s: 0.8 }));
    for (let i = 0; i < 7; i++) k.put(b, -0.17 + (i % 4) * 0.11, 0.08, i < 4 ? -0.07 : 0.07);
  });
}
