// Architecture for the `minor` pack: vaults, ceilings, wall dressing, surrounds and floors.
import { corbel } from '../../lib.js';
import { PI, HP, TAU, clamp, lerp, curve, archFn, archPts, opening, shift, offset2, scaleProf, wallMap, winOutline, cut, uOf, stampAt, leaf, rosette, boss, ringV, circ, starRelief, turned, finial, pinnacle, fbox, frameRect, timber, brace, bar2, topAt, halfAt, annulusY, fanY, zAxis, MOON } from './common.js';
import { art, carved, aspect } from './shader.js';

/** Shell style with all default dressing switched off. */
export const shell = (o) => ({ plinth: false, cornice: false, dado: null, shafts: false, noShafts: true, plainWindows: true, plainDoors: true, tint: [1, 1, 1], reveal: o.trim, ...o });

// ------------------------------------------------------------------ rib vaults
/**
 * Plan a ribbed vault over a rectangle. xs, zs: bay boundaries. Returns a description with a height function.
 */
export function vaultPlan(xs, zs, ys, rise, o = {}) {
  const f = archFn(o.pointed ?? 0.7), dome = o.dome ?? 0.05;
  const H = (u, v) => ys + rise * (Math.max(f(u), f(v)) * (1 - dome) + dome * (1 - Math.min(1, Math.max(Math.abs(u), Math.abs(v)))));
  const find = (a, x) => { let i = 0; while (i < a.length - 2 && x > a[i + 1]) i++; return i; };
  const at = (x, z) => { const i = find(xs, x), j = find(zs, z); return H(clamp(((x - xs[i]) / (xs[i + 1] - xs[i])) * 2 - 1, -1, 1), clamp(((z - zs[j]) / (zs[j + 1] - zs[j])) * 2 - 1, -1, 1)); };
  /** Height of the wall arch at u along a wall. */
  const wallAt = (w, u) => { const p = w.pt(u, 0); const alongX = Math.abs(w.nz) > 0.7, a = alongX ? xs : zs, x = alongX ? p[0] : p[1], i = find(a, x); return ys + rise * (1 - dome) * f(clamp(((x - a[i]) / (a[i + 1] - a[i])) * 2 - 1, -1, 1)); };
  /** Bay divisions and centres along a wall, in wall u. */
  const bays = (w) => {
    const alongX = Math.abs(w.nz) > 0.7, a = alongX ? xs : zs;
    const U = (x) => (alongX ? uOf(w, x, w.z) : uOf(w, w.x, x));
    const div = a.map(U).sort((p, q) => p - q), mid = [];
    for (let i = 0; i < div.length - 1; i++) mid.push({ u: (div[i] + div[i + 1]) / 2, w: div[i + 1] - div[i], i });
    return { div: div.slice(1, -1), all: div, mid };
  };
  const centres = [];
  for (let i = 0; i < xs.length - 1; i++) for (let j = 0; j < zs.length - 1; j++) centres.push([(xs[i] + xs[i + 1]) / 2, (zs[j] + zs[j + 1]) / 2]);
  return { xs, zs, ys, rise, f, dome, H, at, wallAt, bays, centres };
}
export const even = (a, b, n) => Array.from({ length: n + 1 }, (_, i) => lerp(a, b, i / n));

const RIB = [[-0.5, 0], [-0.5, 0.3], [-0.36, 0.42], [-0.4, 0.55], [-0.26, 0.66], [-0.2, 0.86], [-0.08, 1], [0.08, 1], [0.2, 0.86], [0.26, 0.66], [0.4, 0.55], [0.36, 0.42], [0.5, 0.3], [0.5, 0]];
const RIB_S = [[-0.5, 0], [-0.45, 0.5], [-0.2, 0.75], [-0.1, 1], [0.1, 1], [0.2, 0.75], [0.45, 0.5], [0.5, 0]];

export function vaultBoss(g, x, y, z, r, mat) {
  stampAt(g, 'vboss' + mat + r.toFixed(2), (q) => {
    q.m(mat);
    q.lathe([[0, -r * 0.55], [r * 0.3, -r * 0.5], [r * 0.55, -r * 0.3], [r * 0.9, -r * 0.18], [r, 0], [r * 0.8, r * 0.9]], { seg: 16, rmod: (t, v) => (v < 0.7 ? 1 + 0.14 * Math.cos(t * TAU * 8) : 1) });
    q.in(0, -r * 0.22, 0, [HP, 0, 0], () => { for (let i = 0; i < 8; i++) leaf(q, 0, 0, 0, (i / 8) * TAU, r * 1.15, r * 0.3, r * 0.25, 3); });
  }, x, y, z);
}

/** Draw a planned vault. o: {web, rib, rw, boss, lierne, ridge, tierceron, wallRibs(x,z)->bool, skip(x,z), tint, n} */
export function drawVault(g, V, o = {}) {
  const { xs, zs, H, f, ys, rise, dome } = V;
  const rw = o.rw || 0.2, rd = o.rd || rw * 1.1, n = g.seg(o.n || 6, 3), prof = g.lod ? 'ribS' : o.prof || RIB, small = g.lod ? 'ribS' : RIB_S;
  const ribM = o.rib || 'minor_trim', bossM = o.boss || ribM;
  for (let i = 0; i < xs.length - 1; i++) for (let j = 0; j < zs.length - 1; j++) {
    const cx = (xs[i] + xs[i + 1]) / 2, cz = (zs[j] + zs[j + 1]) / 2, hx = (xs[i + 1] - xs[i]) / 2, hz = (zs[j + 1] - zs[j]) / 2;
    g.m(o.web || 'minor_vault').c(o.tint || [1, 1, 1]);
    for (let q = 0; q < 4; q++) {
      const map = (a, b) => (q === 0 ? [a, -b] : q === 1 ? [b, a] : q === 2 ? [-a, b] : [-b, -a]);
      g.surf(n * 2, n, (s, t) => { const b = Math.max(t, 0.002), a = (s * 2 - 1) * b; const [u, v] = map(a, b); return [cx + u * hx, H(u, v), cz + v * hz]; },
        { facing: [0, -1, 0], uv: (s, t, p) => (q % 2 ? [p[2], p[0] + p[1] * 0.5] : [p[0], p[2] + p[1] * 0.5]), ao: (s, t) => 0.55 + 0.45 * Math.min(1, (1 - Math.abs(s * 2 - 1) * t) * 1.6) });
    }
    g.c(1).m(ribM);
    const m = g.seg(o.m || 8, 4);
    const P = (u, v) => [cx + u * hx, H(u, v) + 0.03, cz + v * hz];
    const path = (u0, v0, u1, v1, k = m) => curve(k, (t) => P(lerp(u0, u1, t), lerp(v0, v1, t)));
    for (const [su, sv] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) g.rib(path(su, sv, 0, 0), rw, rd, prof);
    const edge = (u0, v0, u1, v1, w, d, inset = 0) => {
      const ox = u0 === u1 ? -u0 * inset : 0, oz = v0 === v1 ? -v0 * inset : 0;
      g.rib(curve(m * 2, (t) => { const u = lerp(u0, u1, t), v = lerp(v0, v1, t); return [cx + u * hx + ox, ys + rise * f(u0 === u1 ? v : u) * (1 - dome) + 0.03, cz + v * hz + oz]; }), w, d, prof);
    };
    const tw = rw * (o.tw || 1.5), td = rd * (o.td || 1.35);
    const wr = (x, z) => (o.wallRibs ? o.wallRibs(x, z) : true);
    if (i > 0) edge(-1, -1, -1, 1, tw, td); else if (wr(xs[0], cz)) edge(-1, -1, -1, 1, rw, rd * 0.8, rw * 0.45);
    if (j > 0) edge(-1, -1, 1, -1, tw, td); else if (wr(cx, zs[0])) edge(-1, -1, 1, -1, rw, rd * 0.8, rw * 0.45);
    if (i === xs.length - 2 && wr(xs[i + 1], cz)) edge(1, -1, 1, 1, rw, rd * 0.8, rw * 0.45);
    if (j === zs.length - 2 && wr(cx, zs[j + 1])) edge(-1, 1, 1, 1, rw, rd * 0.8, rw * 0.45);
    if (o.ridge) { g.rib(path(-1, 0, 1, 0, 4), rw * 0.75, rd * 0.75, small); g.rib(path(0, -1, 0, 1, 4), rw * 0.75, rd * 0.75, small); }
    if (o.tierceron) for (const [su, sv] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { g.rib(path(su, sv, su * 0.55, 0, 5), rw * 0.7, rd * 0.7, small); g.rib(path(su, sv, 0, sv * 0.55, 5), rw * 0.7, rd * 0.7, small); }
    if (o.lierne) {
      const k = 0.55, d = 0.32;
      for (const [su, sv] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { g.rib(path(su * k, 0, su * d, sv * d, 3), rw * 0.6, rd * 0.6, small); g.rib(path(0, sv * k, su * d, sv * d, 3), rw * 0.6, rd * 0.6, small); }
      if (o.boss !== false) for (const [u, v] of [[k, 0], [-k, 0], [0, k], [0, -k]]) { const p = P(u, v); vaultBoss(g, p[0], p[1] - rd * 0.7, p[2], rw * 0.7, bossM); }
    }
    if (o.boss !== false) vaultBoss(g, cx, H(0, 0) - rd, cz, rw * 1.35, bossM);
    if (o.onBay) o.onBay(g, cx, cz, hx, hz, i, j);
  }
}

/** Clustered respond on a wall (frame: wall z=0). */
export function respond(g, x, y0, y1, o = {}) {
  const r = o.r || 0.11, mat = o.mat || 'minor_trim', ch = o.ch || 0.36;
  g.m(mat);
  const half = (xx, rr, prof, seg = 8) => g.lathe(prof.map(([a, b]) => [a * rr, b]), { x: xx, y: y0, z: 0, seg, arc: PI, phase: PI });
  const h = y1 - y0, top = h - ch;
  // backing pilaster
  if (o.back !== false) fbox(g, x - r * 2.6, y0, 0, x + r * 2.6, y1, r * 0.5, 0.015, 'yY');
  const base = o.corbel ? [[0.1, -0.5], [0.7, -0.36], [1.0, -0.22], [1.5, -0.1], [1.5, 0], [1, 0.08]] : [[1.6, 0], [1.6, 0.22], [1.35, 0.26], [1.45, 0.32], [1.15, 0.38], [1.22, 0.43], [1, 0.5]];
  const cap = [[1, top], [1.25, top + 0.03], [1.25, top + 0.07], [1.02, top + 0.1], [1.15, top + ch * 0.55], [1.6, top + ch * 0.78], [1.6, h]];
  if (o.shaftMat) {
    half(x, r, [...base, [1, base[base.length - 1][1] + 0.01]]); half(x, r, cap);
    g.m(o.shaftMat); half(x, r, [[1, base[base.length - 1][1]], [1, top]]); g.m(mat);
  } else half(x, r, [...base, ...cap]);
  if (!o.single) for (const s of [-1, 1]) {
    const b0 = o.corbel ? [[0.2, -0.2], [1.4, -0.05], [1, 0.08]] : [[1.6, 0], [1.6, 0.22], [1.4, 0.32], [1, 0.5]];
    half(x + s * r * 1.75, r * 0.55, [...b0, [1, top], [1.3, top + 0.05], [1.05, top + 0.1], [1.7, h]], 6);
  }
  if (o.band && h > 2.5) half(x, r, [[1, h * 0.5 - 0.06], [1.3, h * 0.5 - 0.03], [1.3, h * 0.5 + 0.03], [1, h * 0.5 + 0.06]]);
  // abacus
  const aw = o.single ? r * 1.9 : r * 3.0;
  fbox(g, x - aw, y1 - 0.08, 0, x + aw, y1 + 0.02, r * 1.9, 0.02);
  if (!g.lod && o.leaves !== false) {
    g.m(o.capMat || mat);
    for (let k = -2; k <= 2; k++) { const a = k * 0.6; g.in(x + Math.sin(a) * r * 1.05, y0 + top + 0.1, Math.cos(a) * r * 1.05, a, () => leaf(g, 0, 0, 0, HP, ch * 0.6, r * 0.45, r * 0.5, 3)); }
    g.m(mat);
  }
}
/** Carved corbel under a vault springing. */
export function vaultCorbel(g, x, y, o = {}) {
  const r = o.r || 0.24, h = o.h || 0.55;
  stampAt(g, `vcorb${o.mat}${r}${h}`, (q) => {
    q.m(o.mat || 'minor_trim');
    q.lathe([[0.01, -h], [r * 0.3, -h * 0.92], [r * 0.25, -h * 0.82], [r * 0.5, -h * 0.7], [r * 0.62, -h * 0.45], [r * 0.9, -h * 0.25], [r, -h * 0.18], [r * 1.1, -h * 0.12], [r * 1.1, 0], [0.01, 0]], { seg: 10, arc: PI, phase: PI });
    for (let k = -2; k <= 2; k++) { const a = k * 0.62; q.in(Math.sin(a) * r * 0.45, -h * 0.72, Math.cos(a) * r * 0.45, a, () => leaf(q, 0, 0, 0, HP, h * 0.5, r * 0.28, r * 0.45, 3)); }
  }, x, y, 0);
}

// ------------------------------------------------------------------ timber & coffered ceilings
/** Heavy timber ceiling with curved braces. Beams run across the short span unless o.axis given. Returns beam positions. */
export function timberCeiling(R, o = {}) {
  const alongX = o.axis ? o.axis === 'x' : R.w >= R.dp; // beams spaced along X
  const a0 = alongX ? R.x0 : R.z0, a1 = alongX ? R.x1 : R.z1, c0 = alongX ? R.z0 : R.x0, c1 = alongX ? R.z1 : R.x1;
  const L = a1 - a0, S = c1 - c0, y = o.y || R.h;
  const n = o.n || Math.max(1, Math.round(L / (o.bay || 3.4)));
  const pos = o.pos || even(a0, a1, n).slice(1, -1);
  const bw = o.bw || 0.28, bd = o.bd || 0.38, mat = o.mat || 'minor_timber';
  const P = (a, yy, c) => (alongX ? [a, yy, c] : [c, yy, a]);
  const side = alongX ? [1, 0, 0] : [0, 0, 1];
  R.geo((g) => {
    g.m(o.boards || 'planks_dark').c(o.tint || [1, 1, 1]).ao(0.7); g.hrect(R.x0, R.z0, R.x1, R.z1, y, false); g.ao(1).c(1);
    g.m(mat);
    // wall plates
    for (const [c, s] of [[c0, 1], [c1, -1]]) timber(g, P(a0, y - 0.14, c + s * 0.08), P(a1, y - 0.14, c + s * 0.08), 0.16, 0.28, { caps: false });
    for (const a of pos) {
      g.jit(0.15);
      timber(g, P(a, y - bd / 2, c0), P(a, y - bd / 2, c1), bw, bd, { caps: false });
      if (o.moulded) timber(g, P(a, y - bd - 0.03, c0 + 0.3), P(a, y - bd - 0.03, c1 - 0.3), bw * 0.6, 0.08, { caps: true });
      for (const [c, s] of [[c0, 1], [c1, -1]]) {
        const p = P(a, 0, c), k = o.brace ?? Math.min(1.2, S * 0.12);
        const free = !o.canBrace || o.canBrace(p[0], p[2], y - bd - k - 0.4);
        if (k > 0 && free) {
          brace(g, curve(7, (t) => P(a, y - bd - k + k * Math.sin(t * HP) + 0.04, c + s * (0.08 + k * (1 - Math.cos(t * HP))))), bw * 0.7, 0.16, side);
          timber(g, P(a, y - bd - k - 0.3, c + s * 0.08), P(a, y - bd, c + s * 0.08), bw * 0.9, 0.16, { up: alongX ? [0, 0, 1] : [1, 0, 0] });
          g.in(p[0], 0, p[2], alongX ? (s > 0 ? 0 : PI) : s * HP, () => { g.m(o.corbel || 'minor_trim').c(1); corbel(g, 0, y - bd - k - 0.3, bw * 1.15, 0.4, 0.24); });
          g.m(mat);
        } else if (k > 0 && o.stub) {
          g.in(p[0], 0, p[2], alongX ? (s > 0 ? 0 : PI) : s * HP, () => { g.m(o.corbel || 'minor_trim').c(1); corbel(g, 0, y - bd, bw * 1.15, 0.36, 0.3); });
          g.m(mat);
        }
      }
    }
    if (o.joist !== 0) {
      const m = Math.floor(S / (o.joist || 0.75));
      for (let j = 1; j < m; j++) { const c = c0 + (S * j) / m; g.jit(0.2, 0.85); const A = P(a0, y - 0.15, c - 0.06), B = P(a1, y, c + 0.06); g.bx(A[0], A[1], A[2], B[0], B[1], B[2], alongX ? 'YxX' : 'YzZ'); }
    }
    if (o.purlins) for (let j = 1; j <= o.purlins; j++) { const c = c0 + (S * j) / (o.purlins + 1); timber(g, P(a0, y - 0.14, c), P(a1, y - 0.14, c), 0.2, 0.28, { caps: false }); }
    g.c(1);
  });
  return pos;
}

/** Rich coffered ceiling. */
export function coffers(R, o = {}) {
  const y = o.y || R.h, dep = o.dep || 0.32, bw = o.bw || 0.13, mat = o.mat || 'minor_oakd';
  const xs = o.xs || even(R.x0, R.x1, Math.max(1, Math.round(R.w / (o.cell || 2.2)))), zs = o.zs || even(R.z0, R.z1, Math.max(1, Math.round(R.dp / (o.cell || 2.2))));
  R.geo((g) => {
    g.m(o.panel || 'minor_navy').c(o.tint || [1, 1, 1]).ao(0.75); g.hrect(R.x0, R.z0, R.x1, R.z1, y, false); g.ao(1).c(1);
    g.m(mat);
    const prof = [[-bw, 0], [-bw, dep * 0.6], [-bw * 0.8, dep * 0.7], [-bw * 0.8, dep * 0.92], [-bw * 0.65, dep], [bw * 0.65, dep], [bw * 0.8, dep * 0.92], [bw * 0.8, dep * 0.7], [bw, dep * 0.6], [bw, 0]].map(([a, b]) => [a, -b]);
    const beam = (a, b, k = 1) => g.sweep([a, b], prof.map(([p, q]) => [p * k, q * k]), { up: [0, 1, 0], center: [0, -dep * 0.4], crease: 40 });
    xs.forEach((x, i) => { const xx = clamp(x, R.x0 + 0.02, R.x1 - 0.02); beam([xx, y, R.z0], [xx, y, R.z1], o.major && o.major(i, 'x') ? 1.4 : 1); });
    zs.forEach((z, j) => { const zz = clamp(z, R.z0 + 0.02, R.z1 - 0.02); beam([R.x0, y + 0.008, zz], [R.x1, y + 0.008, zz], o.major && o.major(j, 'z') ? 1.4 : 1); });
    const orn = o.orn || 'minor_gilt';
    for (let i = 0; i < xs.length - 1; i++) for (let j = 0; j < zs.length - 1; j++) {
      const x0 = xs[i] + bw, x1 = xs[i + 1] - bw, z0 = zs[j] + bw, z1 = zs[j + 1] - bw, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, r = Math.min(x1 - x0, z1 - z0);
      // inner step
      g.m(mat).ao(0.85);
      const s = 0.12, d2 = 0.07;
      g.bx(x0, y - d2, z0, x1, y, z0 + s, 'YxXz'); g.bx(x0, y - d2, z1 - s, x1, y, z1, 'YxXZ'); g.bx(x0, y - d2, z0 + s, x0 + s, y, z1 - s, 'YxzZ'); g.bx(x1 - s, y - d2, z0 + s, x1, y, z1 - s, 'YXzZ');
      g.ao(1);
      if (o.fillet !== false) { g.m(orn).c(0.8); const f = 0.025, yy = y - d2 - 0.004; g.hrect(x0 + s - f, z0 + s - f, x1 - s + f, z0 + s, yy, false); g.hrect(x0 + s - f, z1 - s, x1 - s + f, z1 - s + f, yy, false); g.hrect(x0 + s - f, z0 + s, x0 + s, z1 - s, yy, false); g.hrect(x1 - s, z0 + s, x1 - s + f, z1 - s, yy, false); g.c(1); }
      if (o.rose !== false) stampAt(g, `crose${orn}${o.star ? 1 : 0}`, (q) => { q.m(orn).c(0.85); q.in(0, 0, 0, [HP, 0, 0], () => { if (o.star) { starRelief(q, 0, 0, 0, 1, 8, 0.4, 0.25); starRelief(q, 0, 0, 0.05, 0.6, 8, 0.5, 0.25, HP + PI / 8); } else rosette(q, 0, 0, 0, 1, 8); }); }, cx, y - 0.01, cz, 0, Math.min(0.32, r * 0.2));
    }
    if (o.boss !== false) for (let i = 1; i < xs.length - 1; i++) for (let j = 1; j < zs.length - 1; j++) stampAt(g, 'cboss' + orn, (q) => { q.m(orn).c(0.85); turned(q, 0, -0.16, 0, 0.16, 0.08, 'drop', 8); }, xs[i], y - dep + 0.01, zs[j]);
  });
  return { xs, zs, y: y - dep };
}

// ------------------------------------------------------------------ wall dressing
/** Run fn(g, map, w) in each wall's frame (geometry only). */
export function eachWall(R, fn) { R.geo((g) => { for (const w of R.walls) g.in(w.x, 0, w.z, w.yaw, () => R.fx.in(w.x, 0, w.z, w.yaw, () => fn(g, wallMap(R, w), w))); g.reset(); }); }

const OPEN = ['portrait', 'armour', 'used'];
/** Moulding along a wall, interrupted by openings. */
export function course(g, map, y, prof, d, h, o = {}) {
  for (const [a, b] of map.spans(y, y + h, { skip: o.skip || OPEN, m: o.m ?? 0.2, min: 0.25, from: o.from, to: o.to })) g.mould(a, b, y, prof, d, h, o.z || 0);
}
export function cornice(R, o = {}) {
  const h = o.h || 0.3, d = o.d || 0.18, y = (o.top || R.h) - h;
  eachWall(R, (g, map) => {
    g.m(o.mat || 'minor_trim');
    for (const [a, b] of map.spans(y - (o.frieze || 0), y + h, { skip: OPEN, m: o.m ?? 0.15, min: 0.3 })) {
      g.m(o.mat || 'minor_trim'); g.mould(a, b, y, 'cornice', d, h);
      if (o.frieze) { g.m(o.friezeMat || 'minor_carve').vrect(a, y - o.frieze, b, y, 0.012); g.m(o.mat || 'minor_trim').mould(a, b, y - o.frieze - 0.06, 'torus', 0.05, 0.07); }
      if (o.dentil && !g.lod) { const n = Math.floor((b - a) / 0.16); for (let i = 0; i < n; i++) { const x = a + ((i + 0.5) * (b - a)) / n; g.bx(x - 0.04, y + h * 0.12, 0.03, x + 0.04, y + h * 0.45, d * 0.75, 'zY'); } }
      if (o.gilt) { g.m(o.gilt).c(0.85).mould(a, b, y + h * 0.72, 'torus', 0.02, 0.035, d - 0.005); g.c(1); }
    }
  });
}
export function skirting(R, o = {}) { eachWall(R, (g, map) => { g.m(o.mat || 'minor_trim'); course(g, map, 0, 'plinth', o.d || 0.08, o.h || 0.3, { m: o.m ?? 0.2, skip: o.skip }); }); }

/** Panelled wainscot on one span. style: 'field' | 'gothic' | 'linen' */
export function wainscotRun(g, a, b, h, o = {}) {
  const mat = o.mat || 'minor_oakd', L = b - a; if (L < 0.3) return;
  const n = Math.max(1, Math.round(L / (o.pitch || 0.75))), w = L / n, st = 0.05, z = 0.03;
  g.m(mat).c(0.85); g.vrect(a, 0, b, h, 0.012); g.c(1);
  const y0 = 0.24, y1 = h - 0.1, rows = o.rows || (h > 2 ? 2 : 1), rh = (y1 - y0) / rows;
  // stiles and rails
  for (let i = 0; i <= n; i++) { const x = clamp(a + i * w, a + st, b - st); fbox(g, x - st, 0.15, 0.01, x + st, h - 0.04, z + 0.015, 0.008, 'yY'); }
  for (let j = 0; j <= rows; j++) { const y = y0 + j * rh; g.bx(a, y - st, 0.01, b, y + st, z + 0.012, 'z'); }
  for (let i = 0; i < n; i++) for (let j = 0; j < rows; j++) {
    const cx = a + (i + 0.5) * w, pw = w - st * 2 - 0.02, ph = rh - st * 2 - 0.02, py = y0 + j * rh + st + 0.01;
    if (pw < 0.15 || ph < 0.15) continue;
    if (o.style === 'gothic') {
      stampAt(g, `wg${mat}${pw.toFixed(2)}${ph.toFixed(2)}`, (q) => {
        q.m(mat);
        const k = pw > 0.5 ? 2 : 1, lw = pw / k;
        for (let t = 0; t < k; t++) { const pts = shift(opening('lancet', lw - 0.05, ph - 0.04, 4, Math.min(ph * 0.5, lw)), -pw / 2 + lw * (t + 0.5), 0.02); q.archMould(pts, [[0, 0], [0.012, 0.02], [0.03, 0.012], [0.035, 0]], 0.035, 0.02, 0); q.bx(pts[0][0], 0.02, 0, pts[pts.length - 1][0], 0.05, 0.015, 'z'); }
      }, cx, py, 0.012);
    } else if (o.style === 'linen') {
      stampAt(g, `wl${mat}${pw.toFixed(2)}${ph.toFixed(2)}`, (q) => {
        q.m(mat); const k = Math.max(2, Math.round(pw / 0.11));
        q.surf(k * 4, 3, (u, v) => { const f = Math.sin(u * k * TAU) * 0.5 + 0.5, e = v === 0 || v === 1 ? 0.2 : 1; return [(u - 0.5) * (pw - 0.08), 0.06 + v * (ph - 0.12), 0.004 + f * 0.018 * e]; }, { facing: [0, 0, 1], ao: (u) => 0.65 + 0.35 * (Math.sin(u * k * TAU) * 0.5 + 0.5) });
      }, cx, py, 0.012);
    } else {
      const m = Math.min(0.07, pw * 0.2, ph * 0.2);
      g.jit(0.12);
      fbox(g, cx - pw / 2 + m * 0.6, py + m * 0.6, 0.012, cx + pw / 2 - m * 0.6, py + ph - m * 0.6, z + 0.006, 0.022, 'xXyY');
      g.c(1);
    }
  }
  g.mould(a, b, 0, 'plinth', 0.075, 0.2);
  g.mould(a, b, h - 0.07, 'dado', 0.09, 0.11);
  if (o.gilt) { g.m(o.gilt).c(0.8).mould(a, b, h - 0.13, 'torus', 0.02, 0.025, z + 0.012); g.c(1); }
  // end caps
  for (const [x, s] of [[a, -1], [b, 1]]) g.face([x, 0, 0], [x, 0, z], [x, h, z], [x, h, 0], [s, 0, 0]);
}
/** Wainscot around the room, dropping under windows and portraits. */
export function wainscotAll(R, h, o = {}) {
  eachWall(R, (g, map, w) => {
    if (o.skipWall && o.skipWall(w)) return;
    const skip = o.skip || ['armour', 'used'];
    for (const [a, b] of map.spans(0, h, { skip, m: o.m, min: 0.4 })) wainscotRun(g, a, b, h, o);
    if (o.under !== false) for (const it of map.items) {
      if ((it.k === 'win' || it.k === 'portrait') && it.y0 < h + 0.05 && it.y0 > 0.6) {
        const m = o.m ?? it.m, hh = Math.min(h, it.y0 - (it.k === 'win' ? 0.08 : 0.12));
        for (const [a, b] of cut([[Math.max(-map.hl, it.u0 - m), Math.min(map.hl, it.u1 + m)]], map.items.filter((q) => q !== it && !skip.includes(q.k) && q.y0 < hh).map((q) => [q.u0 - q.m, q.u1 + q.m]))) wainscotRun(g, a, b, hh, { ...o, rows: 1, style: hh < 0.9 ? 'field' : o.style });
      }
    }
  });
}

/** Blind Gothic arcading as a dado. */
export function arcadeRun(g, a, b, h, o = {}) {
  const L = b - a; if (L < 0.5) return;
  const mat = o.mat || 'minor_trim', n = Math.max(1, Math.round(L / (o.pitch || 0.7))), w = L / n, d = o.d || 0.08, y0 = o.y0 ?? 0.3, ah = h - y0 - 0.14;
  g.m(mat); g.mould(a, b, 0, 'plinth', d + 0.05, y0 + 0.02);
  for (let i = 0; i < n; i++) stampAt(g, `arc${mat}${o.back}${w.toFixed(2)}${ah.toFixed(2)}${d}`, (q) => {
    const aw = w - 0.14, pts = opening(o.shape || 'lancet', aw, ah, 5, Math.min(ah * 0.6, aw * 1.1));
    q.m(mat); q.wallHole(-w / 2, w / 2, 0, ah + 0.14, pts, d, { depth: d, aoIn: 0.6 });
    q.archMould(pts, 'archivoltS', 0.05, 0.03, d);
    q.m(o.back || mat).c(o.backTint || [0.8, 0.8, 0.8]).ao(0.75); q.fill(pts, 0.008); q.ao(1).c(1);
    if (o.trefoil) { q.m(mat); const inner = offset2(pts, -0.045).map((p) => [p[0], Math.max(0, p[1])]); q.band(inner, pts, 0, d * 0.5, { back: false, outer: false }); }
  }, a + (i + 0.5) * w, y0, 0);
  g.m(mat); g.mould(a, b, h - 0.02, 'string', d + 0.06, 0.13);
  for (const [x, s] of [[a, -1], [b, 1]]) g.face([x, y0, 0], [x, y0, d], [x, h, d], [x, h, 0], [s, 0, 0]);
}

/** Flat pilaster with base and capital. */
export function pilaster(g, x, y0, y1, w = 0.4, d = 0.1, o = {}) {
  const mat = o.mat || 'minor_trim'; g.m(mat);
  fbox(g, x - w / 2 - 0.05, y0, 0, x + w / 2 + 0.05, y0 + 0.35, d + 0.05, 0.015, 'y');
  fbox(g, x - w / 2 - 0.025, y0 + 0.35, 0, x + w / 2 + 0.025, y0 + 0.43, d + 0.025, 0.02);
  fbox(g, x - w / 2, y0 + 0.43, 0, x + w / 2, y1 - 0.3, d, 0.012, 'yY');
  if (o.flute !== false && !g.lod) { const k = Math.max(2, Math.round(w / 0.1)); for (let i = 0; i < k; i++) { const fx = x - w / 2 + 0.06 + ((w - 0.12) * (i + 0.5)) / k; g.lathe([[0.022, 0], [0.022, y1 - y0 - 1.0]], { x: fx, y: y0 + 0.55, z: d - 0.008, seg: 4, arc: PI, phase: PI }); } }
  fbox(g, x - w / 2 - 0.02, y1 - 0.34, 0, x + w / 2 + 0.02, y1 - 0.29, d + 0.02, 0.01);
  if (o.capMat) g.m(o.capMat);
  fbox(g, x - w / 2 - 0.01, y1 - 0.29, 0, x + w / 2 + 0.01, y1 - 0.1, d + 0.01, 0.01);
  if (!g.lod) for (let i = -1; i <= 1; i++) leaf(g, x + i * w * 0.28, y1 - 0.29, d + 0.01, HP, 0.18, 0.05, 0.04, 3);
  g.m(mat); fbox(g, x - w / 2 - 0.07, y1 - 0.1, 0, x + w / 2 + 0.07, y1, d + 0.07, 0.015);
}

/** Applied blind arch / aedicule. */
export function blindArch(g, x, y, w, h, o = {}) {
  const pts = shift(opening(o.shape || 'gothic', w, h, 8, o.rise), x, y), d = o.d || 0.1, mat = o.mat || 'minor_trim';
  if (o.back) { g.m(o.back).c(o.backTint || [1, 1, 1]).ao(0.8); g.fill(pts, 0.01); g.ao(1).c(1); }
  g.m(mat);
  g.archMould(pts, o.simple ? 'archivoltS' : 'archivolt', o.mw || 0.18, d, 0);
  if (o.sill !== false && y > 0.1) { g.bmm(x - w / 2 - (o.mw || 0.18) - 0.05, y - 0.1, 0, x + w / 2 + (o.mw || 0.18) + 0.05, y + 0.01, d + 0.06, 0.02); g.mould(x - w / 2 - 0.1, x + w / 2 + 0.1, y - 0.22, 'ovolo', d, 0.12); }
  if (o.key) { g.prism([[x - 0.09, y + h - 0.03], [x + 0.09, y + h - 0.03], [x + 0.13, y + h + (o.mw || 0.18) + 0.06], [x - 0.13, y + h + (o.mw || 0.18) + 0.06]], 0, d + 0.04, { bevel: 0.015, back: false }); }
  return pts;
}

// ------------------------------------------------------------------ openings
/** Moulded surround for every ordinary doorway. */
export function doorSurrounds(R, o = {}) {
  R.geo((g) => {
    for (const d of R.doors) {
      const spec = R.W.doorSpec(d.P);
      if (spec.shape === 'open' || spec.shape === 'hoop' || d.foreign || (o.skip && o.skip(d))) continue;
      const w = d.wall; if (!w) continue;
      const room = Math.min(w.len / 2 - Math.abs(d.u) - spec.w / 2, (o.top || R.h) - spec.h);
      const mw = Math.min(o.mw || (spec.w > 2.5 ? 0.36 : 0.26), room - 0.02); if (mw < 0.06) continue;
      g.in(d.x, 0, d.z, d.yaw, () => {
        g.m(o.mat || R.style.trim);
        const dep = o.d || mw * 0.5;
        g.archMould(spec.pts, mw > 0.2 ? 'archivolt' : 'archivoltS', mw, dep);
        const sp = spec.pts.length > 4 ? spec.pts[1][1] : spec.h;
        for (const s of [-1, 1]) {
          const x = s * (spec.w / 2 + mw / 2);
          fbox(g, x - mw * 0.56, 0, 0, x + mw * 0.56, 0.32, dep * 1.25, 0.02, 'y');
          if (o.cols !== false && mw > 0.18) {
            g.m(o.colMat || o.mat || R.style.trim); g.cyl(x, 0.4, dep * 0.75, mw * 0.16, mw * 0.16, sp - 0.55, 8, 0);
            g.m(o.mat || R.style.trim);
            g.lathe([[mw * 0.26, 0.32], [mw * 0.26, 0.36], [mw * 0.17, 0.42]], { x, z: dep * 0.75, seg: 8 });
            g.lathe([[mw * 0.17, sp - 0.18], [mw * 0.3, sp - 0.06], [mw * 0.3, sp]], { x, z: dep * 0.75, seg: 8 });
            fbox(g, x - mw * 0.6, sp, 0, x + mw * 0.6, sp + 0.08, dep * 1.3, 0.015);
          }
        }
        if (o.hood && room > mw + 0.15) {
          const head = spec.pts.slice(1, -1);
          g.archMould(offset2(head, mw + 0.01), [[0, 0], [0.02, dep * 1.2], [0.08, dep * 1.3], [0.1, 0]], 0.1, dep * 1.3);
          for (const s of [-1, 1]) { const x = s * (spec.w / 2 + mw + 0.06); g.blk(x, sp - 0.16, dep * 0.6, 0.13, 0.18, dep * 1.3, 0.03); }
        }
        if (o.key) g.prism([[-0.1, spec.h - 0.02], [0.1, spec.h - 0.02], [0.14, spec.h + mw + 0.05], [-0.14, spec.h + mw + 0.05]], 0, dep + 0.04, { bevel: 0.015, back: false });
        if (o.over && room > mw + 0.8) o.over(g, spec, mw, d);
      });
    }
  });
}
/** Moulded surround, sill and optional tracery for every window. */
export function windowSurrounds(R, o = {}) {
  R.geo((g) => {
    for (const w of R.windows) {
      const O = winOutline(R, w), wall = w.wall;
      const room = Math.min(wall ? wall.len / 2 - Math.abs(w.u) - O.w / 2 : 1, (o.top || R.h) - w.sill - O.h);
      const mw = Math.max(0.05, Math.min(o.mw || 0.2, room - 0.02));
      g.in(w.x, 0, w.z, w.yaw, () => {
        g.m(o.mat || R.style.trim);
        const pts = shift(O.pts, 0, w.sill);
        g.archMould(pts, mw > 0.16 ? 'archivolt' : 'archivoltS', mw, o.d || mw * 0.5);
        g.bmm(-O.w / 2 - mw - 0.06, w.sill - 0.1, -0.1, O.w / 2 + mw + 0.06, w.sill + 0.015, 0.16, 0.02);
        g.mould(-O.w / 2 - mw, O.w / 2 + mw, w.sill - 0.24, 'ovolo', 0.1, 0.14);
        if (o.extra) o.extra(g, w, O, mw);
      });
    }
  });
}
/** Daylight and moonlight entering through the windows. */
export function windowLight(R, o = {}) {
  R.windows.forEach((w, i) => {
    if (o.every && i % o.every) return;
    const y = w.sill + w.h * 0.55, area = clamp((w.w * w.h) / 6, 0.7, 1.6);
    R.onWall(w, () => {
      if (o.day !== 0) R.light(0, y, o.off || 1.6, { mode: 'day', i: (o.day || 16) * area, r: o.r || 10, size: 1.4, flicker: 0, vol: o.vol ?? 0.3 });
      if (o.moon !== 0) R.light(0, w.sill + w.h * 0.75, 0.5, { mode: 'night', i: (o.moon || 18) * area, r: (o.r || 10) + 3, color: o.moonC || MOON, size: 1.0, flicker: 0, dir: [o.skew ?? 0.2, -0.65, 1], angle: o.angle || 40, vol: o.vol ?? 0.4, keepR: true });
      if (o.shaft !== false && !R.dry) {
        const len = o.len || Math.min(8, (w.sill + w.h) * 1.4);
        R.fx.shaft([0, w.sill + w.h * 0.5, 0], [w.w * 0.42, 0, 0], [0, w.h * 0.42, 0], [(o.skew ?? 0.2) * len * 0.8, -(w.sill + w.h * 0.5), len * 0.8], { out: [0, -1], a: o.shaft ?? 0.4, layers: 5 });
      }
    });
  });
}

// ------------------------------------------------------------------ floors
/** Inlaid border around the room. */
export function floorBorder(R, inset, w, mat, o = {}) {
  R.geo((g) => {
    const y = o.y || 0.006, x0 = R.x0 + inset, x1 = R.x1 - inset, z0 = R.z0 + inset, z1 = R.z1 - inset;
    g.m(mat).c(o.tint || [1, 1, 1]);
    g.hrect(x0, z0, x1, z0 + w, y); g.hrect(x0, z1 - w, x1, z1, y); g.hrect(x0, z0 + w, x0 + w, z1 - w, y); g.hrect(x1 - w, z0 + w, x1, z1 - w, y);
    g.c(1);
  });
}
/** Compass-star floor medallion. */
export function medallion(g, x, z, r, o = {}) {
  const y = o.y || 0.008, n = o.n || 8, A = o.a || 'minor_marbled', B = o.b || 'minor_marble', C = o.c || 'minor_marbler';
  g.m(o.ground || B).c(o.gt || [0.8, 0.8, 0.8]); g.disc(x, y, z, r, 48); g.c(1);
  g.m(A); annulusY(g, x, y + 0.003, z, r * 0.9, r, 48); annulusY(g, x, y + 0.003, z, r * 0.8, r * 0.83, 48);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU, L = i % 2 ? r * 0.55 : r * 0.78, k = r * 0.16, da = PI / n;
    const tip = [x + Math.cos(a) * L, y + 0.006, z + Math.sin(a) * L], c = [x, y + 0.006, z];
    const l = [x + Math.cos(a - da) * k, y + 0.006, z + Math.sin(a - da) * k], rr = [x + Math.cos(a + da) * k, y + 0.006, z + Math.sin(a + da) * k];
    g.m(i % 2 ? C : A); g.face(c, l, tip, null, [0, 1, 0]); g.m(i % 2 ? A : C); g.face(c, tip, rr, null, [0, 1, 0]);
  }
  g.m(o.mid || 'minor_inlay'); g.disc(x, y + 0.009, z, r * 0.08, 16);
  annulusY(g, x, y + 0.004, z, r * 0.86, r * 0.875, 48);
}
/** Carpet runner along a polyline [[x,z],...]. */
export function runner(g, pts, w = 1.6, mat = 'minor_runner', o = {}) {
  if (g.dry) return;
  const y = o.y ?? 0.016, hw = w / 2, acc = [0];
  for (let i = 1; i < pts.length; i++) acc.push(acc[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const side = pts.map((p, i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)]; const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1; let k = 1; if (i > 0 && i < pts.length - 1) { const ex = p[0] - a[0], ez = p[1] - a[1], el = Math.hypot(ex, ez) || 1; k = 1 / Math.max(0.6, (ex * dx + ez * dz) / (el * l)); } return [(-dz / l) * hw * k, (dx / l) * hw * k]; });
  g.m(mat).c(o.tint || [1, 1, 1]);
  const b = g.vcount;
  pts.forEach((p, i) => { const s = side[i], v = acc[i] / hw; g.vertex(p[0] - s[0], y, p[1] - s[1], 0, 1, 0, -1, v); g.vertex(p[0] + s[0], y, p[1] + s[1], 0, 1, 0, 1, v); });
  for (let i = 0; i < pts.length - 1; i++) { const k = b + i * 2; g.quadIdx(k, k + 1, k + 3, k + 2); }
  g.c(1).m('wool_brown').c(0.5);
  for (let i = 0; i < pts.length - 1; i++) for (const s of [-1, 1]) {
    const p = pts[i], q = pts[i + 1], A = side[i], B = side[i + 1], l = Math.hypot(A[0], A[1]);
    g.face([p[0] + A[0] * s, 0, p[1] + A[1] * s], [q[0] + B[0] * s, 0, q[1] + B[1] * s], [q[0] + B[0] * s, y, q[1] + B[1] * s], [p[0] + A[0] * s, y, p[1] + A[1] * s], [(A[0] / l) * s, 0, (A[1] / l) * s]);
  }
  g.c(1);
  if (o.fringe !== false) for (const [i, j] of [[0, 1], [pts.length - 1, pts.length - 2]]) {
    if (o.fringe === 'start' && i) continue; if (o.fringe === 'end' && !i) continue;
    const p = pts[i], q = pts[j], l = Math.hypot(p[0] - q[0], p[1] - q[1]), dx = ((p[0] - q[0]) / l) * 0.07, dz = ((p[1] - q[1]) / l) * 0.07, s = side[i];
    g.m('minor_fringe').c(0.6, 0.6, 0.55).face([p[0] - s[0], y * 0.6, p[1] - s[1]], [p[0] + s[0], y * 0.6, p[1] + s[1]], [p[0] + s[0] + dx, y * 0.6, p[1] + s[1] + dz], [p[0] - s[0] + dx, y * 0.6, p[1] - s[1] + dz], [0, 1, 0]); g.c(1);
  }
}
/** Woven rug; the long side follows the larger dimension. */
export function rug(g, x, z, w, d, yaw = 0, mat = 'minor_rug', o = {}) {
  if (g.dry) return;
  const y = (o.y || 0) + 0.016, sw = w > d, a = sw ? d / 2 : w / 2, b = sw ? w / 2 : d / 2;
  g.in(x, 0, z, yaw + (sw ? HP : 0), () => {
    g.m(mat).c(o.tint || [1, 1, 1]); g.fit([-a, y, b], [a, y, b], [a, y, -b], [-a, y, -b], [0, 1, 0]);
    g.m('wool_brown').c(0.5).bx(-a, y - 0.016, -b, a, y - 0.001, b, 'yY');
    g.m('minor_fringe').c(0.55, 0.55, 0.5); g.hrect(-a, b, a, b + 0.07, y - 0.006); g.hrect(-a, -b - 0.07, a, -b, y - 0.006); g.c(1);
  });
}

/** Inscribed band on a wall. */
export function inscription(g, name, x, y, w, o = {}) {
  const h = w / aspect(name), z = o.z || 0;
  g.m(o.mat || (o.stone ? 'minor_trim' : 'minor_gilt'));
  fbox(g, x - w / 2 - 0.06, y - h / 2 - 0.05, z, x + w / 2 + 0.06, y + h / 2 + 0.05, z + 0.04, 0.015);
  if (o.stone) carved(g, name); else art(g, name);
  g.c(o.tint || [1, 1, 1]).fitV(x - w / 2, y - h / 2, x + w / 2, y + h / 2, z + 0.043); g.c(1);
}

/** Quatrefoil / roundel tracery in XY. */
export function foil(g, x, y, z, r, n = 4, t = 0.03) {
  ringV(g, x, y, z, r, t, 20, 4);
  for (let i = 0; i < n; i++) { const a = (i / n) * TAU + PI / n, cx = x + Math.cos(a) * r * 0.45, cy = y + Math.sin(a) * r * 0.45; g.tube(circ(cx, cy, r * 0.5, 8, a - 2.1, a + 2.1).map((p) => [p[0], p[1], z]), t * 0.8, { seg: 4 }); }
}
/** Gabled Gothic canopy over a niche, in the wall frame. */
export function canopy(g, x, y, w, d, h, o = {}) {
  const mat = o.mat || 'minor_trim'; g.m(mat);
  const hw = w / 2;
  const pts = [[-hw, d * 0.5], [-hw * 0.6, d], [hw * 0.6, d], [hw, d * 0.5]];
  g.slab([[-hw, 0], ...pts, [hw, 0]], y + h * 0.45, y + h * 0.55, { bottom: true, bevel: 0.01 });
  const faces = [[[-hw, 0], pts[0]], [pts[0], pts[1]], [pts[1], pts[2]], [pts[2], pts[3]], [pts[3], [hw, 0]]];
  for (const [a, b] of faces) {
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]), mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2, yaw = Math.atan2(-(b[1] - a[1]), b[0] - a[0]);
    g.in(mx, y, mz, yaw, () => {
      const ap = opening('lancet', L - 0.06, h * 0.45, 4, Math.min(h * 0.4, L));
      g.wallHole(-L / 2, L / 2, 0, h * 0.46, ap, 0, { depth: 0.05 });
      g.prism([[-L / 2, h * 0.5], [L / 2, h * 0.5], [0, h * 0.5 + L * 0.9]], -0.04, 0.01);
      if (!g.lod) boss(g, 0, h * 0.5 + L * 0.3, 0.01, L * 0.14, L * 0.14, 0.03, 6);
    });
  }
  for (const p of pts) pinnacle(g, p[0], y + h * 0.3, p[1], h * 0.6, 0.07);
  g.in(0, y + h * 0.55, d * 0.45, 0, () => g.lathe([[hw * 0.8, 0], [hw * 0.1, h * 0.9], [0, h]], { seg: 6, flat: true }), [1, 1, d / w]);
}
export { corbel, bar2, topAt, halfAt, archPts, fanY, zAxis, finial, frameRect, scaleProf };
