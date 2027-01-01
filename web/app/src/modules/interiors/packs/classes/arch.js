// Architecture, joinery and light fittings shared by the four rooms.
import { flameAt, vaultBay, wallShaft, corbel, tracery } from '../../lib.js';
import * as C from './common.js';
const { PI, HP, TAU, clamp, lerp, curve, v3, rng, archFn, archPts, opening, shift, offset2, scaleProf, tmpl, put, stampAt, fz, fy, fyn, fxp, fxn, rail, stile, field, panelling, gothicPanel, ell, limb, ringV, discV, cylV, hoop, turned, finial, pinnacle, rosette, bracket, sidePrism, frameRect, wrap, chain, hang, tripod, bookRun, booksTex, bookStack, mul, jit, halfAt, topAt, IRON, BRASS, GILT, AMBER, CANDLE, FIREC, SPINES, DSPINES } = C;

// ------------------------------------------------------------------ vaults
/** A run of cross-vaulted bays along x. */
export function vaultRun(xs, z0, z1, ys, rise, pointed = 0.8) {
  const f = archFn(pointed), cz = (z0 + z1) / 2, hz = (z1 - z0) / 2;
  const bay = (x) => { let i = 0; while (i < xs.length - 2 && x > xs[i + 1]) i++; return i; };
  const u = (x) => { const i = bay(x); return clamp(((x - xs[i]) / (xs[i + 1] - xs[i])) * 2 - 1, -1, 1); };
  const v = (z) => clamp((z - cz) / hz, -1, 1);
  return { xs, z0, z1, ys, rise, pointed, cz, f, bay,
    at: (x, z) => ys + rise * 0.94 * Math.max(f(u(x)), f(v(z))),
    alongX: (x) => ys + rise * 0.94 * f(u(x)),
    alongZ: (z) => ys + rise * 0.94 * f(v(z)) };
}
export function buildVault(g, V, o = {}) {
  const rw = o.rw || 0.26;
  for (let i = 0; i < V.xs.length - 1; i++) {
    const x0 = V.xs[i], x1 = V.xs[i + 1], cx = (x0 + x1) / 2, hx = (x1 - x0) / 2, hz = (V.z1 - V.z0) / 2;
    const H = vaultBay(g, x0, V.z0, x1, V.z1, V.ys, V.rise, { web: o.web, rib: o.rib, tint: o.tint, pointed: V.pointed, edges: (i ? 'x' : 'x') + (i === V.xs.length - 2 ? 'X' : '') + 'zZ', tierceron: o.tierceron ?? true, ridge: true, bossMat: o.boss, n: 7, rw });
    if (o.lierne) {
      g.m(o.rib);
      const P = (a, b) => [cx + a * hx, H(a, b) + 0.02, V.cz + b * hz];
      const seg = (a, b, c, d) => g.rib(curve(4, (t) => P(lerp(a, c, t), lerp(b, d, t))), rw * 0.6, rw * 0.65, 'ribS');
      for (const [su, sv] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { seg(su * 0.5, 0, su * 0.3, sv * 0.3); seg(0, sv * 0.5, su * 0.3, sv * 0.3); }
      if (o.boss) { g.m(o.boss); for (const [a, b] of [[0.5, 0], [-0.5, 0], [0, 0.5], [0, -0.5], [0.3, 0.3], [-0.3, 0.3], [0.3, -0.3], [-0.3, -0.3]]) { const p = P(a, b); g.lathe([[0, -0.16], [0.1, -0.1], [0.14, 0], [0.1, 0.2]], { x: p[0], y: p[1] - rw * 0.7, z: p[2], seg: 8, rmod: (t) => 1 + 0.2 * Math.cos(t * TAU * 4) }); } }
    }
    if (o.stars) {
      const r = rng(i * 31 + 7); g.m(o.stars).c(0.8);
      for (let k = 0; k < (o.nStars || 40); k++) {
        const a = jit(r, 0.85), b = jit(r, 0.85); if (Math.abs(Math.abs(a) - Math.abs(b)) < 0.08 || Math.abs(a) < 0.06 || Math.abs(b) < 0.06) continue;
        const y = H(a, b) - 0.03; g.hfill(C.starPts(6, 0.03, 0.07 + r() * 0.06, r() * 3, cx + a * hx, V.cz + b * hz), y, false);
      }
      g.c(1);
    }
  }
}

/** Clustered wall respond in a wall frame. */
export function respond(g, x, y0, y1, o = {}) {
  const r = o.r || 0.16, mat = o.mat || 'trim';
  g.m(mat);
  if (o.corbel) {
    g.lathe([[0.01, -0.9], [0.08, -0.8], [0.1, -0.65], [0.2, -0.5], [0.22, -0.35], [0.3, -0.2], [0.36, -0.08], [0.36, 0.05], [0, 0.05]], { x, y: y1, z: 0.02, seg: 10, arc: PI, phase: PI });
    for (let i = 0; i < 5; i++) { const a = (i / 4) * PI; ell(g, x + Math.cos(a) * 0.22, y1 - 0.42, 0.02 + Math.sin(a) * 0.22, 0.07, 0.1, 0.07, 6); }
    return;
  }
  const d = o.d || 0.14;
  g.bmm(x - r * 2.2, y0, 0, x + r * 2.2, y1, d, 0.02, { skip: 'y' });
  g.bmm(x - r * 2.6, y0, 0, x + r * 2.6, y0 + 0.5, d + 0.22, 0.03, { skip: 'y' });
  g.bmm(x - r * 2.4, y0 + 0.5, 0, x + r * 2.4, y0 + 0.62, d + 0.16, 0.03);
  wallShaft(g, x, y0 + 0.6, y1, r, { triple: true, z: d });
  for (let y = y0 + 2.4; y < y1 - 1; y += 2.2) g.lathe([[r * 1.0, -0.06], [r * 1.25, -0.03], [r * 1.25, 0.03], [r, 0.06]], { x, y, z: d, seg: 8, arc: PI, phase: PI });
  for (let i = 0; i < 5; i++) { const a = 0.3 + (i / 4) * (PI - 0.6); ell(g, x + Math.cos(a) * r * 1.35, y1 - 0.2, d + Math.sin(a) * r * 1.35, 0.05, 0.08, 0.05, 6); }
  g.bmm(x - r * 2.6, y1 - 0.06, 0, x + r * 2.6, y1 + 0.08, d + r * 1.8, 0.02);
}

/** Timber ceiling with moulded beams, braces and joists. Beams run along z at xs. */
export function timberCeil(g, x0, z0, x1, z1, y, xs, o = {}) {
  const mat = o.mat || 'oak_dark', bw = o.bw || 0.3, bd = o.bd || 0.4;
  g.m(o.boards || 'planks_dark').c(o.tint || [1, 1, 1]).ao(0.75); g.hrect(x0, z0, x1, z1, y, false); g.ao(1).c(1);
  g.m(mat);
  for (const x of xs) {
    g.jit(0.12);
    g.rib([[x, y, z0], [x, y, z1]], bw, bd, [[-0.5, 0], [-0.5, 0.6], [-0.42, 0.68], [-0.42, 0.85], [-0.3, 1], [0.3, 1], [0.42, 0.85], [0.42, 0.68], [0.5, 0.6], [0.5, 0]]);
    if (o.brace !== false) for (const s of [-1, 1]) {
      const zw = s < 0 ? z0 : z1, k = o.brace || 1.0;
      if (o.noBrace && o.noBrace(x, s)) { g.m(o.corbel || 'trim'); g.in(x, 0, zw, s < 0 ? 0 : PI, () => corbel(g, 0, y - bd, 0.32, 0.36, 0.3)); g.m(mat); continue; }
      g.sweep(curve(6, (t) => [x, y - bd - k + k * Math.sin(t * HP) + 0.03, zw - s * (0.08 + k * (1 - Math.cos(t * HP)))]), [[-0.08, -0.1], [0.08, -0.1], [0.08, 0.1], [-0.08, 0.1]], { closed: true, side: [1, 0, 0] });
      g.bmm(x - 0.11, y - bd - k - 0.3, Math.min(zw, zw - s * 0.16), x + 0.11, y - bd + 0.05, Math.max(zw, zw - s * 0.16), 0.02);
      g.m(o.corbel || 'trim'); g.in(x, 0, zw, s < 0 ? 0 : PI, () => corbel(g, 0, y - bd - k - 0.3, 0.3, 0.4, 0.26)); g.m(mat);
    }
    if (o.boss) { g.m(o.boss); for (let z = z0 + 1.5; z < z1 - 1; z += (z1 - z0 - 3) / 3) g.lathe([[0, -0.12], [0.07, -0.08], [0.11, 0]], { x, y: y - bd, z, seg: 8 }); g.m(mat); }
  }
  const m = Math.floor((z1 - z0) / (o.joist || 0.7));
  for (let j = 1; j < m; j++) { const z = z0 + ((z1 - z0) * j) / m; g.jit(0.2, 0.9); g.bx(x0, y - 0.16, z - 0.06, x1, y, z + 0.06, 'YxX'); }
  g.c(1);
  for (const [x, z, yaw, L] of [[(x0 + x1) / 2, z0, 0, x1 - x0], [(x0 + x1) / 2, z1, PI, x1 - x0], [x0, (z0 + z1) / 2, HP, z1 - z0], [x1, (z0 + z1) / 2, -HP, z1 - z0]]) g.in(x, 0, z, yaw, () => g.mould(-L / 2, L / 2, y - 0.4, 'cornice', 0.18, 0.4, 0, false));
}

/** Wall frames for a rectangular room. */
export function sides(R) {
  return {
    S: { x: 0, z: R.z0, yaw: 0, u: (x) => x, a: R.x0, b: R.x1 },          // -z wall, local x = +x
    N: { x: 0, z: R.z1, yaw: PI, u: (x) => -x, a: -R.x1, b: -R.x0 },      // +z wall, local x = -x
    W: { x: R.x0, z: 0, yaw: HP, u: (z) => -z, a: -R.z1, b: -R.z0 },      // -x wall, local x = -z
    E: { x: R.x1, z: 0, yaw: -HP, u: (z) => z, a: R.z0, b: R.z1 },        // +x wall, local x = +z
  };
}
/** Run fn in a wall frame at room coordinate t along that wall. */
export function onSide(R, side, t, fn, d = 0) {
  const W = sides(R)[side];
  if (side === 'S') return R.at(t, 0, R.z0 + d, 0, fn);
  if (side === 'N') return R.at(t, 0, R.z1 - d, PI, fn);
  if (side === 'W') return R.at(R.x0 + d, 0, t, HP, fn);
  return R.at(R.x1 - d, 0, t, W.yaw, fn);
}
export function gSide(g, R, side, t, fn, d = 0) {
  if (side === 'S') return g.in(t, 0, R.z0 + d, 0, fn);
  if (side === 'N') return g.in(t, 0, R.z1 - d, PI, fn);
  if (side === 'W') return g.in(R.x0 + d, 0, t, HP, fn);
  return g.in(R.x1 - d, 0, t, -HP, fn);
}
/** Free spans [t0,t1] in room coords along a side, avoiding doors and windows below h. */
export function freeSpans(R, side, h, pad = 0.3, extra = []) {
  const alongX = side === 'S' || side === 'N', a = alongX ? R.x0 : R.z0, b = alongX ? R.x1 : R.z1;
  const on = (o) => (side === 'S' ? o.nz > 0.7 : side === 'N' ? o.nz < -0.7 : side === 'W' ? o.nx > 0.7 : o.nx < -0.7);
  const cuts = extra.slice();
  for (const o of [...R.doors, ...R.windows.filter((w) => w.sill < h + 0.1)]) if (on(o)) { const t = alongX ? o.x : o.z; cuts.push([t - o.w / 2 - pad, t + o.w / 2 + pad]); }
  cuts.sort((p, q) => p[0] - q[0]);
  const out = []; let t = a;
  for (const [c, d] of cuts) { if (c > t + 0.2) out.push([t, Math.min(c, b)]); t = Math.max(t, d); }
  if (b > t + 0.2) out.push([t, b]);
  return out;
}
/** Wainscot around the room, skipping openings. */
export function wainscotAll(R, g, h, o = {}) {
  for (const s of o.sides || ['S', 'N', 'W', 'E']) for (const [a, b] of freeSpans(R, s, h, o.pad ?? 0.28, o.skip?.[s] || [])) {
    gSide(g, R, s, (a + b) / 2, () => wainscot(g, -(b - a) / 2, (b - a) / 2, h, o));
  }
}
export function wainscot(g, x0, x1, h, o = {}) {
  const y0 = o.y0 || 0; g.m(o.mat || 'oak_dark');
  if (o.gothic) gothicPanel(g, x0, x1, y0 + 0.2, y0 + h - 0.06, 0.01, { pitch: o.pitch || 0.45 });
  else panelling(g, x0, x1, y0 + 0.2, y0 + h - 0.06, 0.01, { pitch: o.pitch || 0.65, row: o.row || 1.1 });
  g.mould(x0, x1, y0 + h - 0.08, 'dado', 0.1, 0.12); g.mould(x0, x1, y0, 'plinth', 0.08, 0.22);
}
/** String course around the room. */
export function course(R, g, y, o = {}) {
  g.m(o.mat || 'trim');
  for (const s of o.sides || ['S', 'N', 'W', 'E']) {
    const alongX = s === 'S' || s === 'N', ex = [];
    for (const w of R.windows) { const on = s === 'S' ? w.nz > 0.7 : s === 'N' ? w.nz < -0.7 : s === 'W' ? w.nx > 0.7 : w.nx < -0.7; if (on && w.sill < y + 0.3 && w.top > y - 0.2) { const t = alongX ? w.x : w.z; ex.push([t - w.w / 2 - 0.3, t + w.w / 2 + 0.3]); } }
    for (const [a, b] of freeSpans(R, s, y > 3.2 ? -5 : y + 0.2, 0.3, [...ex, ...(o.skip?.[s] || [])])) gSide(g, R, s, (a + b) / 2, () => g.mould(-(b - a) / 2, (b - a) / 2, y, o.prof || 'string', o.d || 0.1, o.h || 0.16));
  }
}

/** Richer surround for a window. */
export function windowDress(R, g, w, o = {}) {
  g.in(w.x, 0, w.z, w.yaw, () => {
    const shape = w.shape === 'lancet' && w.h / w.w < 2 ? 'gothic' : w.shape === 'gothic' && w.h / w.w < 1.35 ? 'drop' : w.shape;
    const grow = 0.2, pts = shift(opening(shape, w.w + grow * 2, w.h + grow, 8, (w.h + grow) * (shape === 'lancet' ? 0.6 : 0.55)), 0, w.sill);
    g.m(o.mat || 'trim');
    g.archMould(pts, 'archivolt', o.mw || 0.26, 0.14, 0);
    const spring = pts[1][1];
    for (const s of [-1, 1]) {
      const x = s * (w.w / 2 + grow + (o.mw || 0.26) + 0.06);
      g.lathe([[0.09, 0], [0.09, 0.1], [0.06, 0.16], [0.06, spring - w.sill - 0.2], [0.1, spring - w.sill - 0.05], [0.11, spring - w.sill], [0, spring - w.sill]], { x, y: w.sill, z: 0.06, seg: 8 });
    }
    const hw = w.w / 2 + grow + (o.mw || 0.26) + 0.2;
    g.bmm(-hw, w.sill - 0.16, -0.02, hw, w.sill, 0.24, 0.025);
    g.mould(-hw + 0.05, hw - 0.05, w.sill - 0.34, 'cavetto', 0.16, 0.18);
  });
}
export function doorDress(R, g, d, o = {}) {
  g.in(d.x, 0, d.z, d.yaw, () => {
    const w = d.w + 0.5, h = d.h + 0.25;
    g.m(o.mat || 'trim');
    g.archMould(opening('pointed', w, h, 8, 0.9), 'archivolt', 0.3, 0.16, 0);
    for (const s of [-1, 1]) { g.blk(s * (w / 2 + 0.15), 0, 0.1, 0.38, 0.45, 0.26, 0.03); g.blk(s * (w / 2 + 0.15), h - 0.98, 0.1, 0.4, 0.14, 0.26, 0.02); }
    g.prism([[-0.14, h - 0.02], [0.14, h - 0.02], [0.2, h + 0.42], [-0.2, h + 0.42]], 0, 0.22, { bevel: 0.02 });
    if (o.hood) { g.archMould(shift(archPts('ogee', w + 0.7, 2.2, 8, { rise: 2.2 }), 0, h - 0.9), 'archivoltS', 0.12, 0.2, 0); finial(g, 0, h + 1.35, 0.12, 0.5, 0.09); }
  });
}

// ------------------------------------------------------------------ joinery
/**
 * Built-in bookcase, back at z=0. o: {d, mat, mat2, base, cup, shelf, bay, dark, near, mid, crown, crest, arch, fill(g,xa,xb,y,h,z,i,j)}
 */
export function bookcase(g, x0, x1, h, R, o = {}) {
  const d = o.d || 0.42, mat = o.mat || C.COAK, mat2 = o.mat2 || C.COAK2, y0 = o.y0 || 0, W = x1 - x0;
  const nb = o.nb || Math.max(1, Math.round(W / (o.bay || 1.3))), bw = W / nb, pw = o.pw || 0.12;
  const base = o.cup ?? o.base ?? 0.18, top = y0 + h, dark = o.dark;
  const near = o.near ?? 2.6, mid = o.mid ?? 4.2;
  g.m(mat).ao(0.55); fz(g, x0, y0, x1, top, 0.03); g.ao(1);
  for (const [x, s] of [[x0, -1], [x1, 1]]) g.bx(s < 0 ? x - 0.04 : x, y0, 0, s < 0 ? x : x + 0.04, top, d, 'yz');
  if (o.cup) {
    const cd = d + 0.12;
    g.m(mat); g.bx(x0 - 0.04, y0, 0, x1 + 0.04, y0 + base - 0.05, cd, 'yz');
    g.m(mat2); g.bmm(x0 - 0.07, y0 + base - 0.05, 0, x1 + 0.07, y0 + base, cd + 0.04, 0.015);
    g.m(mat); wrap(g, x0 - 0.04, x1 + 0.04, 0, cd, y0, 'plinth', 0.04, 0.14);
    const nd = Math.max(1, Math.round(W / 0.65)), dw = W / nd;
    for (let i = 0; i < nd; i++) {
      const a = x0 + i * dw + 0.03, b = a + dw - 0.06;
      g.m(mat); panelling(g, a, b, y0 + 0.17, y0 + base - 0.1, cd, { nx: 1, ny: 1, f: 0.07 });
      g.m(BRASS); g.ball(i % 2 ? a + 0.06 : b - 0.06, y0 + base * 0.58, cd + 0.045, 0.02, 6);
    }
  } else { g.m(mat); g.bx(x0, y0, 0, x1, y0 + base, d, 'yz'); wrap(g, x0 - 0.04, x1 + 0.04, 0, d, y0, 'plinth', 0.04, Math.min(0.16, base)); }
  const archH = o.arch ? Math.min(bw * 0.6, 0.7) : 0, inner = h - base - archH - 0.06;
  const ns = Math.max(1, Math.round(inner / (o.shelf || 0.42))), sh = inner / ns;
  for (let i = 0; i <= nb; i++) {
    const x = clamp(x0 + i * bw, x0 + pw / 2 - 0.04, x1 - pw / 2 + 0.04);
    g.m(mat); stile(g, x - pw / 2, x + pw / 2, y0 + base, top, 0.03, d + 0.03, 0.015);
    if (o.pil !== false) {
      g.m(mat2); g.lathe([[0.045, 0], [0.045, 0.08], [0.032, 0.12], [0.03, h - base - 0.3], [0.05, h - base - 0.2], [0.05, h - base - 0.12]], { x, y: y0 + base, z: d + 0.03, seg: 6, arc: PI, phase: PI });
    }
  }
  for (let i = 0; i < nb; i++) {
    const xa = x0 + i * bw + pw / 2 + (i ? 0 : pw / 2 - 0.04), xb = x0 + (i + 1) * bw - pw / 2 - (i === nb - 1 ? pw / 2 - 0.04 : 0);
    for (let j = 0; j < ns; j++) {
      const y = y0 + base + j * sh;
      g.m(mat); if (j) rail(g, xa, xb, y - 0.035, y, 0.03, d - 0.01);
      if (o.fill && o.fill(g, xa, xb, y, sh - 0.04, d - 0.06, i, j) !== false) continue;
      const hh = Math.min(sh - 0.06, 0.38), zf = d - 0.06;
      if (y < near) bookRun(g, xa, xb, y, zf, hh, R, (dark ? 'hd' : 'h') + (y < 1.5 ? 't' : ''));
      else if (y < mid) bookRun(g, xa, xb, y, zf, hh, R, dark ? 'ld' : 'l');
      else booksTex(g, xa, xb, y, zf, hh + 0.03, R, dark ? 'classes_oldbooks' : 'classes_books');
    }
    const yt = y0 + base + ns * sh;
    g.m(mat); rail(g, xa, xb, yt - 0.035, yt, 0.03, d - 0.01);
    if (archH) {
      const cx = (xa + xb) / 2, aw = xb - xa, pts = shift(opening(o.arch === true ? 'gothic' : o.arch, aw, archH, 6, archH), cx, yt);
      g.m(mat); g.wallHole(xa, xb, yt, top, pts, d, { depth: 0.08, aoIn: 0.6 });
      g.m(mat2); g.archMould(pts, 'archivoltS', 0.05, 0.03, d);
      if (o.archFill) o.archFill(g, cx, yt, aw, archH, d);
      else { booksTex(g, cx - aw * 0.3, cx + aw * 0.3, yt, d - 0.14, Math.min(0.3, archH * 0.5), R, dark ? 'classes_oldbooks' : 'classes_books', 0.8); }
    } else { g.m(mat); fz(g, xa, yt, xb, top, d - 0.01); }
  }
  if (o.crown !== false) {
    g.m(mat); g.bx(x0 - 0.04, top, 0, x1 + 0.04, top + 0.34, d + 0.03, 'z');
    g.m(o.frieze || mat2); fz(g, x0, top + 0.02, x1, top + 0.14, d + 0.035);
    g.m(mat2); wrap(g, x0 - 0.04, x1 + 0.04, 0, d + 0.03, top + 0.14, 'cornice', 0.14, 0.22);
    g.hrect(x0 - 0.18, 0, x1 + 0.18, d + 0.17, top + 0.36);
    if (o.crest) for (let i = 0; i <= nb; i++) { const x = clamp(x0 + i * bw, x0 + 0.05, x1 - 0.05); g.m(mat2); if (o.crest === 'urn') finial(g, x, top + 0.36, d - 0.05, 0.45, 0.08); else pinnacle(g, x, top + 0.36, d - 0.05, 0.8, 0.14); }
    if (o.gilt) for (let i = 0; i < nb; i++) rosette(g, x0 + (i + 0.5) * bw, top + 0.08, d + 0.035, 0.05);
  }
  return { top: top + 0.36, nb, bw };
}

/** Rolling library ladder leaning on a case. */
export function ladder(g, x, h, d, mat = C.COAK2, out = 0.9) {
  const a = Math.atan2(out, h), L = Math.hypot(out, h);
  g.in(x, 0, d + out, [-a, 0, 0], () => {
    g.m(mat); for (const s of [-1, 1]) g.bb(s * 0.23, L / 2, 0, 0.05, L, 0.09, 0.01);
    for (let y = 0.3; y < L - 0.1; y += 0.3) g.bb(0, y, 0, 0.44, 0.03, 0.08, 0.006);
    g.m(BRASS); for (const s of [-1, 1]) { g.in(s * 0.26, 0.06, 0, [0, 0, HP], () => g.cyl(0, -0.015, 0, 0.06, 0.06, 0.03, 10, 3)); limb(g, [[s * 0.23, L, 0], [s * 0.23, L + 0.1, -0.06], [s * 0.23, L + 0.02, -0.14]], 0.012, 0.012, 4, 2); }
  });
}

/** Platform with panelled fascia. Faces listed in o.faces ('xXzZ'). */
export function platform(R, x0, z0, x1, z1, h, o = {}) {
  R.floor(x0, z0, x1, z1, h, { th: h });
  const steps = o.steps || [];
  for (const s of steps) R.ramp(s.a, s.b, s.w);
  R.geo((g) => {
    const side = o.side || C.COAK, top = o.top || 'classes_cboards';
    g.m(top); g.hrect(x0, z0, x1, z1, h);
    const F = { x: [x0, (z0 + z1) / 2, -HP, z1 - z0], X: [x1, (z0 + z1) / 2, HP, z1 - z0], z: [(x0 + x1) / 2, z0, PI, x1 - x0], Z: [(x0 + x1) / 2, z1, 0, x1 - x0] };
    for (const k of o.faces || 'xXzZ') {
      const [x, z, yaw, L] = F[k];
      g.in(x, 0, z, yaw, () => {
        g.m(side);
        if (h > 0.3) { if (o.gothic) gothicPanel(g, -L / 2, L / 2, 0, h - 0.06, 0, { pitch: 0.5 }); else panelling(g, -L / 2, L / 2, 0.02, h - 0.06, 0, { pitch: 0.9, ny: 1 }); }
        else fz(g, -L / 2, 0, L / 2, h, 0);
        g.m(o.nose || side); g.bmm(-L / 2 - 0.03, h - 0.07, -0.12, L / 2 + 0.03, h + 0.004, 0.05, 0.018);
      });
    }
    for (const s of steps) flight(g, s.a, s.b, s.w, { mat: o.nose || side, top, n: s.n });
  });
}
/** Solid steps from a (low) to b (high). */
export function flight(g, a, b, w, o = {}) {
  const dx = b[0] - a[0], dz = b[2] - a[2], L = Math.hypot(dx, dz), H = b[1] - a[1], n = o.n || Math.max(1, Math.round(H / 0.18)), run = L / n, rise = H / n;
  g.in(a[0], a[1], a[2], Math.atan2(dx, dz), () => {
    for (let i = 0; i < n; i++) {
      const y = (i + 1) * rise - (i === n - 1 ? 0 : rise * 0.3), z = i * run;
      g.m(o.mat || 'oak'); g.jit(0.1); g.bx(-w / 2, 0, z, w / 2, y - 0.04, L + 0.02, 'yYZ');
      g.m(o.top || o.mat || 'oak'); g.wear(0.3); g.bmm(-w / 2 - 0.02, y - 0.045, z - 0.03, w / 2 + 0.02, y, z + run + 0.02, 0.015); g.wear(0);
    }
    g.c(1);
  });
}

const RUGS = {
  red: [[0.17, 0.04, 0.03], [0.04, 0.045, 0.075], [0.28, 0.19, 0.09], [0.3, 0.25, 0.18]],
  blue: [[0.045, 0.06, 0.11], [0.14, 0.045, 0.035], [0.28, 0.2, 0.1], [0.28, 0.24, 0.19]],
  dark: [[0.1, 0.022, 0.02], [0.03, 0.03, 0.03], [0.2, 0.14, 0.06], [0.16, 0.13, 0.1]],
  green: [[0.035, 0.07, 0.05], [0.09, 0.025, 0.02], [0.2, 0.15, 0.07], [0.15, 0.14, 0.11]],
};
/** Woven rug with guard stripes, a figured border, lattice field and lobed medallion. Centred, long axis x. */
export function carpet(g, x, z, w, d, o = {}) {
  if (g.dry) return;
  const kind = o.kind || (o.mat === 'classes_drape' ? 'dark' : o.mat === 'classes_drape2' ? 'green' : o.mat === 'classes_damask2' ? 'red' : 'blue');
  const [F, B, Gd, Iv] = RUGS[kind];
  const long = Math.max(w, d), short = Math.min(w, d), hw = long / 2, hd = short / 2;
  let y = (o.y || 0) + 0.012;
  g.in(x, 0, z, (o.yaw || 0) + (w >= d ? 0 : HP), () => {
    const up = () => (y += 0.0012);
    const rect = (i, col, mat = 'classes_weave2') => { g.m(mat).c(col); fy(g, -hw + i, -hd + i, hw - i, hd - i, up()); };
    const loz = (cx, cz, a, c) => g.hfill([[cx - a, cz], [cx, cz + c], [cx + a, cz], [cx, cz - c]], y);
    const lobe = (cx, cz, a, c, n = 12, amp = 0.08, pt = 0.3) => g.hfill(curve(n * 4, (t) => { const an = t * TAU, co = Math.cos(an), si = Math.sin(an), k = (1 + amp * Math.cos(an * n)) / (1 + pt * Math.abs(co * si) * 2); return [cx + co * a * k, cz + si * c * k]; }).slice(0, n * 4), y);
    g.m('classes_weave2').c(mul(F, 0.6)); g.bx(-hw, y - 0.012, -hd, hw, y, hd, 'yY');
    const b = clamp(short * 0.13, 0.18, 0.45);
    rect(0, mul(F, 0.8)); rect(b * 0.1, Gd); rect(b * 0.16, B); rect(b * 0.84, Gd); rect(b * 0.9, mul(F, 0.8)); rect(b, F, 'classes_weave');
    // border figures
    up(); const m = b * 0.5, step = b * 0.75, nx = Math.max(2, Math.round((long - 2 * m) / step)), nz = Math.max(2, Math.round((short - 2 * m) / step));
    const figs = [];
    for (let i = 0; i <= nx; i++) for (const s of [-1, 1]) figs.push([lerp(-hw + m, hw - m, i / nx), s * (hd - m), i]);
    for (let i = 1; i < nz; i++) for (const s of [-1, 1]) figs.push([s * (hw - m), lerp(-hd + m, hd - m, i / nz), i]);
    g.m('classes_weave2').c(mul(F, 1.1)); for (const [px, pz, i] of figs) if (i % 2) g.hfill(C.starPts(8, b * 0.16, b * 0.3, 0, px, pz), y);
    g.c(mul(Iv, 0.7)); for (const [px, pz, i] of figs) if (!(i % 2)) loz(px, pz, b * 0.2, b * 0.2);
    up(); g.c(Gd); for (const [px, pz] of figs) loz(px, pz, b * 0.09, b * 0.09);
    // lattice of small blossoms in the field
    const fw = hw - b, fd = hd - b, n = Math.max(1, Math.round(long / short / 1.25)), cell = (fw * 2) / n;
    const ma = Math.min(cell * 0.36, fd * 0.95), mc = fd * 0.68;
    const inMed = (px, pz, k = 1.1) => { for (let i = 0; i < n; i++) { const cx = -fw + (i + 0.5) * cell; if (Math.hypot((px - cx) / ma, pz / mc) < k) return true; } return Math.hypot((fw - Math.abs(px)) / (fd * 0.7), (fd - Math.abs(pz)) / (fd * 0.7)) < 1.05; };
    const sp = 0.32, pts = [];
    for (let i = -Math.floor(fw / sp); i <= Math.floor(fw / sp); i++) for (let j = -Math.floor(fd / (sp / 2)); j <= Math.floor(fd / (sp / 2)); j++) { const px = (i + (j & 1) * 0.5) * sp, pz = j * sp / 2; if (Math.abs(px) < fw - 0.08 && Math.abs(pz) < fd - 0.08 && !inMed(px, pz)) pts.push([px, pz, (i + j) & 1]); }
    g.c(B); for (const [px, pz] of pts) loz(px, pz, 0.075, 0.06);
    up(); g.c(mul(Gd, 0.85)); for (const [px, pz] of pts) loz(px, pz, 0.03, 0.025);
    // corner spandrels
    for (const [k, col] of [[1, Gd], [0.93, B], [0.5, F]]) { up(); g.c(col); for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const cx = sx * fw, cz = sz * fd, R0 = fd * 0.62 * k; g.hfill([[cx, cz], ...curve(10, (t) => { const an = t * HP, rr = R0 * (1 + 0.06 * Math.sin(t * PI * 6)); return [cx - sx * Math.cos(an) * rr, cz - sz * Math.sin(an) * rr]; })], y); } }
    // medallions
    for (const [k, col, mat] of [[1.06, mul(Iv, 0.8), 'classes_weave2'], [1, B, 'classes_weave'], [0.66, Gd, 'classes_weave2'], [0.62, F, 'classes_weave'], [0.34, Gd, 'classes_weave2'], [0.16, B, 'classes_weave2']]) {
      up(); g.m(mat).c(col);
      for (let i = 0; i < n; i++) { const cx = -fw + (i + 0.5) * cell; if (k === 0.34) g.hfill(C.starPts(12, 0.6, 1).map(([p, q]) => [cx + p * ma * k, q * mc * k]), y); else lobe(cx, 0, ma * k, mc * k);
        if (k >= 1 && ma * 1.45 < cell / 2) for (const s of [-1, 1]) loz(cx + s * ma * 1.22, 0, ma * 0.16 * k, mc * 0.2 * k); }
    }
    g.m('canvas').c(0.5);
    for (const s of [-1, 1]) for (let q = -hd + 0.02; q < hd - 0.02; q += 0.04) g.face([s * hw, 0.008 + (o.y || 0), q], [s * hw, 0.008 + (o.y || 0), q + 0.018], [s * (hw + 0.07), 0.005 + (o.y || 0), q + 0.016], [s * (hw + 0.07), 0.005 + (o.y || 0), q + 0.003], [0, 1, 0]);
    g.c(1);
  });
}

/** Hanging banner with a simple heraldic device. (x,y) bottom centre in wall frame. */
export function banner(g, x, y, z, w, h, col, col2, kind = 0) {
  g.in(x, y, z, 0, () => {
    g.m(IRON); g.rod([-w / 2 - 0.15, h + 0.04, 0.12], [w / 2 + 0.15, h + 0.04, 0.12], 0.02, 0.02, 6);
    for (const s of [-1, 1]) { g.ball(s * (w / 2 + 0.17), h + 0.04, 0.12, 0.04, 6); g.rod([s * w * 0.4, h + 0.04, 0], [s * w * 0.4, h + 0.04, 0.12], 0.012, 0.012, 4, false); }
    const Z = (u, v) => 0.12 + Math.sin(u * 14) * 0.015 * (1.1 - v), Y = (u, v) => v * h + (1 - v) * (1 - v) * Math.abs(u - 0.5) * w * 0.7;
    g.m('cloth').c(col); g.surf(10, 8, (u, v) => [(u - 0.5) * w, Y(u, v), Z(u, v)], { facing: [0, 0, 1], su: w, sv: h });
    g.c(col2);
    const strip = (u0, u1, v0, v1) => g.surf(u1 - u0 > 0.2 ? 10 : 1, 4, (a, b) => { const u = lerp(u0, u1, a), v = lerp(v0, v1, b); return [(u - 0.5) * w, Y(u, v), Z(u, v) + 0.006]; }, { facing: [0, 0, 1] });
    strip(0.05, 0.09, 0.06, 0.97); strip(0.91, 0.95, 0.06, 0.97); strip(0.05, 0.95, 0.05, 0.07); strip(0.05, 0.95, 0.95, 0.97);
    const cy = h * 0.58, r = w * 0.28, zz = 0.145;
    g.m(GILT).c(0.8);
    if (kind === 0) { g.fill(C.starPts(8, r * 0.4, r, HP, 0, cy), zz); C.stroke(g, C.circ(0, cy, r * 1.15, 28), 0.025, zz); }
    else if (kind === 1) { for (const s of [-1, 1]) C.stroke(g, [[-s * r, cy - r], [s * r, cy + r]], 0.05, zz); C.stroke(g, C.circ(0, cy, r * 1.2, 28), 0.03, zz); g.fill([[-r * 0.4, cy + r * 0.4], [r * 0.4, cy + r * 0.4], [r * 0.35, cy - r * 0.1], [0, cy - r * 0.5], [-r * 0.35, cy - r * 0.1]], zz + 0.005); }
    else if (kind === 2) { // feather
      g.in(0, cy, zz, [0, 0, -0.5], () => { g.fill(curve(16, (t) => { const a = t * TAU; return [Math.sin(a) * r * 0.35 * (Math.cos(a) > 0 ? 1 : 0.8), Math.cos(a) * r * 1.3]; }).slice(0, 16), 0); C.stroke(g, [[0, -r * 1.8], [0, r * 1.2]], 0.03, 0.004); });
      for (let i = 0; i < 3; i++) g.fill(C.starPts(5, r * 0.1, r * 0.25, HP, (i - 1) * r * 0.9, cy + r * 1.7 + (i === 1 ? r * 0.3 : 0)), zz);
    } else { C.stroke(g, [[0, cy + r], [r, cy - r * 0.7], [-r, cy - r * 0.7], [0, cy + r]], 0.04, zz); C.stroke(g, C.circ(0, cy - r * 0.15, r * 0.45, 20), 0.04, zz); }
    g.c(1);
  });
}

// ------------------------------------------------------------------ lights
const WAX = 'classes_wax';
export function waxCandle(g, x, y, z, h, r = 0.022, drip = true) {
  g.m(WAX); g.lathe([[r, 0], [r * 0.96, h], [r * 0.7, h + 0.004], [0, h - 0.01]], { x, y, z, seg: 7 });
  if (drip && !g.lod) { g.cyl(x, y, z, r * 1.5, r, 0.012, 7, 0); g.rod([x + r * 0.9, y + h, z], [x + r, y + h * 0.55, z + 0.004], r * 0.3, r * 0.35, 4, false); }
}
/** Cluster of pillar candles on a dish. */
export function candleGroup(R, x, y, z, o = {}) {
  const r = R.sub(`cg${x.toFixed(2)}${y.toFixed(2)}${z.toFixed(2)}`), n = o.n || 4, s = o.s || 1, list = [];
  for (let i = 0; i < n; i++) { const a = i * 2.4 + r(), d = i ? (0.07 + r() * 0.04) * s : 0; list.push([x + Math.cos(a) * d, z + Math.sin(a) * d, (i ? 0.08 + r() * 0.16 : 0.28) * s, (0.025 + r() * 0.015) * s]); }
  R.geo(() => { const g = R.d; if (o.dish !== false) { g.m(o.mat || BRASS); g.lathe([[0, 0], [0.15 * s, 0], [0.17 * s, 0.02], [0.16 * s, 0.02], [0.14 * s, 0.008], [0, 0.008]], { x, y, z, seg: 14 }); } for (const [a, b, h, rr] of list) waxCandle(g, a, y + 0.008, b, h, rr); });
  const fs = list.map(([a, b, h]) => flameAt(R, a, y + h + 0.005, b, { w: 0.022 * Math.max(1, s), h: 0.065 * Math.max(1, s) }));
  const l = o.light ? R.light(x, y + 0.5 * s, z, { i: o.light, r: o.r || 5.5, color: o.color || CANDLE, flicker: 0.12 }) : null;
  if (o.interact !== false) R.flame(fs, { light: l, lit: o.lit });
  return fs;
}
/** Branched candelabrum. */
export function candelabrum(R, x, y, z, yaw = 0, o = {}) {
  const s = o.s || 1, mat = o.mat || BRASS, arms = [[0, 0.62], [-0.14, 0.56], [0.14, 0.56], [-0.27, 0.5], [0.27, 0.5]];
  R.at(x, y, z, yaw, () => {
    R.geo(() => stampAt(R.d, 'candel' + mat, (g) => {
      g.m(mat); g.lathe([[0.1, 0], [0.1, 0.015], [0.05, 0.04], [0.02, 0.08], [0.015, 0.2], [0.035, 0.24], [0.015, 0.28], [0.012, 0.46], [0.03, 0.48], [0, 0.48]], { seg: 10 });
      for (const [a, h] of arms.slice(1)) { limb(g, [[0, 0.26, 0], [a * 0.5, 0.22, 0], [a * 0.9, 0.27, 0], [a, h - 0.16, 0]], 0.009, 0.008, 4, 3); g.lathe([[0.008, h - 0.17], [0.03, h - 0.14], [0, h - 0.14]], { x: a, seg: 8 }); }
      for (const [a, h] of arms) waxCandle(g, a, h - 0.14, 0, 0.14, 0.014, false);
    }, 0, 0, 0, 0, s));
    const fs = arms.map(([a, h]) => flameAt(R, a * s, h * s, 0));
    const l = o.light ? R.light(0, 0.85 * s, 0.1, { i: o.light, r: o.r || 6.5, color: CANDLE, flicker: 0.1 }) : null;
    R.flame(fs, { light: l, lit: o.lit });
  });
}
/** Tall floor candelabrum. */
export function torchere(R, x, z, o = {}) {
  const h = o.h || 1.7, mat = o.mat || IRON, n = o.n || 5, rr = 0.26;
  R.post(x, z, 0.2, h, { walk: false, shadow: 0.35 });
  const P = (i) => (i === n ? [x, h + 0.3, z] : [x + Math.cos((i / n) * TAU) * rr, h + 0.12, z + Math.sin((i / n) * TAU) * rr]);
  R.geo(() => stampAt(R.g, `torch${mat}${h}${n}`, (g) => {
    g.m(mat); tripod(g, 0, 0, 0, 0.4, 0.3, 0.02);
    g.lathe([[0.03, 0.3], [0.05, 0.4], [0.02, 0.5], [0.018, h * 0.6], [0.045, h * 0.63], [0.018, h * 0.66], [0.018, h - 0.1], [0.05, h - 0.05], [0.015, h], [0.012, h + 0.28], [0.05, h + 0.3], [0, h + 0.3]], { seg: 8 });
    for (let i = 0; i < n; i++) g.in(0, 0, 0, HP - (i / n) * TAU, () => { g.m(mat); limb(g, [[0, h - 0.08, 0], [0, h - 0.12, rr * 0.6], [0, h, rr], [0, h + 0.1, rr]], 0.012, 0.01, 4, 3); g.lathe([[0.01, h + 0.09], [0.05, h + 0.12], [0, h + 0.12]], { z: rr, seg: 8 }); waxCandle(g, 0, h + 0.12, rr, 0.2, 0.022); });
    waxCandle(g, 0, h + 0.3, 0, 0.22, 0.028);
  }, x, 0, z));
  const fs = []; for (let i = 0; i <= n; i++) { const p = P(i); fs.push(flameAt(R, p[0], p[1] + (i === n ? 0.22 : 0.2), p[2], { w: 0.026, h: 0.08 })); }
  fs.push(R.sprite('halo', x, h + 0.4, z, 0.7, 0.7, { i: 0.16, color: CANDLE }));
  const l = o.light ? R.light(x, h + 0.6, z, { i: o.light, r: o.r || 8, color: o.color || CANDLE, flicker: 0.08 }) : null;
  R.flame(fs, { light: l });
}
/** Wall bracket with candles or a cresset. Wall frame at (x,y,z). */
export function wallLight(R, x, y, z = 0, o = {}) {
  const iron = o.kind === 'iron';
  if (iron) {
    R.geo(() => {
      stampAt(R.d, 'cresset', (g) => {
        g.m(IRON); g.prism([[0, -0.4], [0.08, -0.25], [0.06, 0.2], [0, 0.35], [-0.06, 0.2], [-0.08, -0.25]], 0, 0.03, { bevel: 0.01 });
        limb(g, [[0, -0.25, 0.02], [0, -0.15, 0.2], [0, 0, 0.32], [0, 0.1, 0.34]], 0.02, 0.018, 5, 3);
        limb(g, [[0, 0.15, 0.02], [0, 0.12, 0.15], [0, 0.02, 0.2], [0, 0.0, 0.14]], 0.012, 0.01, 4, 3);
        g.lathe([[0, 0.05], [0.06, 0.08], [0.14, 0.22], [0.15, 0.25], [0.13, 0.25], [0.05, 0.12], [0, 0.12]], { z: 0.34, seg: 10 });
        for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; limb(g, [[Math.cos(a) * 0.08, 0.1, 0.34 + Math.sin(a) * 0.08], [Math.cos(a) * 0.17, 0.25, 0.34 + Math.sin(a) * 0.17], [Math.cos(a) * 0.15, 0.4, 0.34 + Math.sin(a) * 0.15]], 0.01, 0.004, 3, 2); }
        g.m('classes_coals').ball(0, 0.22, 0.34, 0.12, 8, 0.5);
      }, x, y, z);
      if (o.stain !== false) R.fx.wallStain(x, y + 1.2, z + 0.015, 0.9, 1.8, 0.45);
    });
    const f = R.sprite('torch', x, y + 0.22, z + 0.34, 0.15, 0.45, { i: 1 }), hl = R.sprite('halo', x, y + 0.45, z + 0.4, 1.0, 1, { i: 0.2, color: FIREC });
    const l = o.light ? R.light(x, y + 0.6, z + 0.9, { i: o.light, r: o.r || 10, color: o.color || [1, 0.55, 0.26], flicker: 0.15 }) : null;
    R.flame([f, hl], { light: l, kind: 'torch' });
    return l;
  }
  const xs = [-0.2, 0, 0.2], mat = o.mat || BRASS;
  R.geo(() => stampAt(R.d, 'sconce' + mat, (g) => {
    g.m(mat); g.in(0, 0, 0, [HP, 0, 0], () => g.lathe([[0.1, 0], [0.08, 0.02], [0, 0.045]], { seg: 10 }), [0.7, 1, 1.8]);
    for (const a of xs) { const hy = a ? 0.05 : 0.14; limb(g, [[0, -0.05, 0.03], [a * 0.5, -0.14, 0.14], [a, -0.06, 0.22], [a, hy, 0.24]], 0.012, 0.01, 4, 3); g.lathe([[0.01, hy - 0.01], [0.045, hy + 0.02], [0, hy + 0.02]], { x: a, z: 0.24, seg: 8 }); }
    for (const a of xs) waxCandle(g, a, (a ? 0.05 : 0.14) + 0.02, 0.24, 0.17, 0.018, false);
  }, x, y, z));
  const fs = xs.map((a) => flameAt(R, x + a, y + (a ? 0.05 : 0.14) + 0.19, z + 0.24, { w: 0.025, h: 0.075 }));
  const l = o.light ? R.light(x, y + 0.45, z + 0.7, { i: o.light, r: o.r || 8, color: o.color || CANDLE, flicker: 0.1 }) : null;
  if (o.glow !== false) R.glow(x, y + 0.4, z + 0.02, 1.1, [0, 0, 1], CANDLE, 0.08);
  R.flame(fs, { light: l });
  return l;
}

/** Iron corona chandelier. */
export function corona(R, x, y, z, o = {}) {
  const r = o.r || 1, n = o.n || Math.round(r * 10), top = (o.top ?? C.ceilHere(R, x, z) + R.fr.y) - R.fr.y, tiers = o.tiers || 1;
  const T = []; for (let t = 0; t < tiers; t++) T.push([r * (1 - t * 0.42), y + t * r * 0.75, Math.max(5, Math.round(n * (1 - t * 0.4)))]);
  R.geo((g) => {
    g.m(IRON);
    const hub = y + r * 1.5 + (tiers - 1) * r * 0.5;
    for (const [rr, yy, m] of T) {
      hoop(g, x, yy, z, rr, 0.14, 0.03, 36); g.torus(x, yy + 0.08, z, rr, 0.02, 36, 4); g.torus(x, yy - 0.08, z, rr, 0.02, 36, 4);
      for (let i = 0; i < m; i++) {
        const a = (i / m) * TAU, cx = x + Math.cos(a) * rr, cz = z + Math.sin(a) * rr;
        g.m(IRON); g.lathe([[0.015, 0.07], [0.06, 0.12], [0, 0.12]], { x: cx, y: yy, z: cz, seg: 6 });
        const b = a + PI / m; g.rod([x + Math.cos(b) * rr, yy + 0.06, z + Math.sin(b) * rr], [x + Math.cos(b) * (rr + 0.04), yy + 0.24, z + Math.sin(b) * (rr + 0.04)], 0.015, 0.002, 4, false);
        g.rod([cx, yy - 0.07, cz], [cx, yy - 0.2, cz], 0.015, 0.002, 4, false);
        waxCandle(g, cx, yy + 0.12, cz, 0.2, 0.026, false);
      }
      g.m(IRON);
      for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU + 0.4; limb(g, [[x + Math.cos(a) * rr, yy, z + Math.sin(a) * rr], [x + Math.cos(a) * rr * 0.5, yy - 0.18, z + Math.sin(a) * rr * 0.5], [x, yy - 0.12, z]], 0.018, 0.018, 4, 3); if (rr === r) chain(g, [x + Math.cos(a) * rr, yy + 0.08, z + Math.sin(a) * rr], [x, hub, z], 0.09); }
    }
    g.lathe([[0, -0.6], [0.05, -0.45], [0.03, -0.3], [0.1, -0.15], [0.04, 0], [0.03, hub - y], [0.07, hub - y + 0.05], [0.02, hub - y + 0.15]], { x, y, z, seg: 8 });
    hang(g, x, hub + 0.1, z, top, 1.5, 0.12);
  });
  for (const [rr, yy, m] of T) for (let i = 0; i < m; i++) { const a = (i / m) * TAU; flameAt(R, x + Math.cos(a) * rr, yy + 0.32, z + Math.sin(a) * rr, { w: 0.032, h: 0.1 }); }
  R.sprite('halo', x, y + 0.35, z, r * 1.7, 1, { i: 0.14, color: CANDLE });
  return o.light ? R.light(x, y - (o.drop ?? 0.9), z, { i: o.light, r: o.range || 12, color: o.color || CANDLE, flicker: 0.05, size: r * 0.8 }) : null;
}
/** Brass branched chandelier. */
export function brassChandelier(R, x, y, z, o = {}) {
  const r = o.r || 0.8, n = o.n || 8, top = (o.top ?? C.ceilHere(R, x, z) + R.fr.y) - R.fr.y;
  const pts = []; for (let i = 0; i < n; i++) pts.push([(i / n) * TAU, r, 0.1]); for (let i = 0; i < n / 2; i++) pts.push([(i / (n / 2)) * TAU + 0.3, r * 0.55, 0.6]);
  R.geo((g) => {
    stampAt(g, `bch${r}${n}`, (q) => {
      q.m(BRASS); q.lathe([[0, -0.5], [0.04, -0.42], [0.14, -0.28], [0.16, -0.18], [0.06, -0.05], [0.04, 0.1], [0.09, 0.2], [0.04, 0.3], [0.03, 0.45], [0.07, 0.52], [0.025, 0.6], [0.02, 0.9], [0.05, 0.95], [0, 1.0]], { seg: 12, smooth: true });
      for (const [a, rr, h] of pts) q.in(0, 0, 0, HP - a, () => {
        q.m(BRASS); limb(q, [[0, h - 0.2, 0.05], [0, h - 0.32, rr * 0.5], [0, h - 0.15, rr * 0.9], [0, h, rr]], 0.016, 0.012, 5, 4);
        limb(q, [[0, h - 0.1, 0.05], [0, h + 0.05, rr * 0.35], [0, h - 0.05, rr * 0.5], [0, h - 0.1, rr * 0.4]], 0.008, 0.006, 3, 3);
        q.lathe([[0.012, h - 0.01], [0.06, h + 0.03], [0.02, h + 0.03], [0.025, h + 0.07]], { z: rr, seg: 8 });
        waxCandle(q, 0, h + 0.06, rr, 0.18, 0.02, false);
      });
    }, x, y, z);
    g.m(BRASS); hang(g, x, y + 1.0, z, top, 1.0, 0.08);
  });
  for (const [a, rr, h] of pts) flameAt(R, x + Math.cos(a) * rr, y + h + 0.24, z + Math.sin(a) * rr, { w: 0.028, h: 0.085 });
  R.sprite('halo', x, y + 0.4, z, r * 1.6, 1, { i: 0.14, color: CANDLE });
  return o.light ? R.light(x, y - (o.drop ?? 0.8), z, { i: o.light, r: o.range || 10, color: o.color || CANDLE, flicker: 0.05, size: r * 0.6 }) : null;
}
/** Hanging lantern. */
export function lantern(R, x, y, z, o = {}) {
  const s = o.s || 1, top = (o.top ?? C.ceilHere(R, x, z) + R.fr.y) - R.fr.y, col = o.glow || [1, 0.6, 0.28];
  R.geo((g) => {
    stampAt(g, 'lant' + col.join(), (q) => {
      q.m(IRON);
      q.lathe([[0, -0.15], [0.04, -0.08], [0.14, 0], [0.15, 0.04], [0, 0.04]], { seg: 6, flat: true });
      q.lathe([[0.19, 0.42], [0.2, 0.45], [0.08, 0.58], [0.05, 0.66], [0, 0.7]], { seg: 6, flat: true });
      for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; q.rod([Math.cos(a) * 0.14, 0.03, -Math.sin(a) * 0.14], [Math.cos(a) * 0.18, 0.43, -Math.sin(a) * 0.18], 0.012, 0.012, 4, false); }
      ringV(q, 0, 0.74, 0, 0.05, 0.01, 8, 3);
      q.m('classes_lamp').c(col).lathe([[0.12, 0.04], [0.16, 0.42]], { seg: 6, flat: true });
    }, x, y, z, 0, s);
    if (!o.stand) { g.m(IRON); hang(g, x, y + 0.78 * s, z, top, 0.8, 0.08); }
  });
  R.sprite('halo', x, y + 0.22 * s, z, 0.8 * s, 1, { i: 0.22, color: o.color || AMBER });
  return o.light ? R.light(x, y - 0.5, z, { i: o.light, r: o.r || 9, color: o.color || AMBER, flicker: 0.05 }) : null;
}
/** Shaded table lamp. */
export function tableLamp(R, x, y, z, o = {}) {
  const col = o.tint || [1, 0.55, 0.22];
  R.geo(() => stampAt(R.d, 'tlamp' + col.join(), (g) => {
    g.m(BRASS); g.lathe([[0.09, 0], [0.09, 0.02], [0.03, 0.06], [0.06, 0.14], [0.05, 0.2], [0.015, 0.26], [0.012, 0.4]], { seg: 10 });
    g.m('classes_shade').c(col); g.lathe([[0.19, 0.3], [0.1, 0.5], [0.095, 0.5], [0.185, 0.3]], { seg: 16, rmod: (t) => 1 + 0.03 * Math.cos(t * TAU * 8) });
    g.m('wool_gold').c(0.8); g.cyl(0, 0.27, 0, 0.192, 0.19, 0.035, 16, 0);
  }, x, y, z, 0, o.s || 1));
  const s = o.s || 1;
  R.sprite('halo', x, y + 0.38 * s, z, 0.5 * s, 1, { i: 0.18, color: CANDLE });
  return o.light ? R.light(x, y + 0.75 * s, z, { i: o.light, r: o.r || 6, color: o.color || CANDLE, flicker: 0.02, size: 0.4 }) : null;
}

// ------------------------------------------------------------------ hearth
export function hearth(R, o = {}) {
  const w = o.w || 2.8, h = o.h || 1.9, d = o.d || 0.75, ow = w * 0.6, oh = h * 0.68, top = o.top ?? R.h, mat = o.mat || 'trim';
  R.solid(0, d / 2, w + 0.2, d, 3);
  R.geo((g, r) => {
    const pts = opening(o.shape || 'tudor', ow, oh, 8, oh * 0.42);
    g.m(mat); g.wallHole(-w / 2, w / 2, 0, h, pts, d);
    for (const s of [-1, 1]) g.face([s * w / 2, 0, 0], [s * w / 2, 0, d], [s * w / 2, h, d], [s * w / 2, h, 0], [s, 0, 0]);
    g.archMould(pts, 'archivolt', 0.2, 0.1, d);
    for (const s of [-1, 1]) {
      const x = s * (w / 2 - 0.14);
      g.blk(x, 0, d + 0.06, 0.34, 0.3, 0.3, 0.03, { skip: 'y' });
      turned(g, x, 0.3, d + 0.1, h - 0.75, 0.09, 'col', 10);
      bracket(g, x, h - 0.12, d, 0.24, 0.36, 0.24);
      rosette(g, s * (ow / 2 - 0.05), h - 0.32, d, 0.1, mat);
    }
    wrap(g, -w / 2, w / 2, 0, d, h - 0.2, 'cavetto', 0.16, 0.2);
    g.bmm(-w / 2 - 0.22, h, 0, w / 2 + 0.22, h + 0.12, d + 0.26, 0.03);
    g.m('soot'); g.reveal(pts, d, 0.1, { aoIn: 0.5 }); g.fill(pts, 0.1);
    g.m(IRON); g.in(0, 0.2, 0.11, 0, () => { g.prism(opening('round', ow * 0.6, oh * 0.6, 6), 0, 0.03); });
    g.m(o.hearth || 'flags_dark'); g.bmm(-w / 2 - 0.2, 0, 0, w / 2 + 0.2, 0.05, d + 0.7, 0.015);
    // breast
    const bw = w / 2 - 0.15, bd = d - 0.25;
    if (top > h + 0.4) {
      g.m(o.breast || mat); g.bx(-bw, h + 0.12, 0, bw, top, bd, 'yYz');
      if (o.over !== false) {
        const oh2 = Math.min(top - h - 0.8, o.overH || 1.8), ow2 = bw * 1.5, y0 = h + 0.5;
        g.m(o.overMat || mat); frameRect(g, -ow2 / 2, y0, ow2 / 2, y0 + oh2, bd, 0.12, 0.08);
        if (o.overFill) o.overFill(g, ow2, y0, oh2, bd);
        else { g.m(o.carve || 'carving'); fz(g, -ow2 / 2, y0, ow2 / 2, y0 + oh2, bd + 0.01); }
        g.m(o.overMat || mat); wrap(g, -bw, bw, 0, bd, y0 + oh2 + 0.2, 'cornice', 0.12, 0.2);
      }
    }
    // fire basket
    g.m(IRON);
    for (const s of [-1, 1]) { g.bx(s * ow * 0.28 - 0.02, 0.05, 0.2, s * ow * 0.28 + 0.02, 0.2, d - 0.12); g.cyl(s * ow * 0.28, 0.05, d - 0.12, 0.025, 0.02, 0.45, 6); g.m(BRASS).ball(s * ow * 0.28, 0.53, d - 0.12, 0.045, 8); g.m(IRON); }
    for (let i = 0; i < 2; i++) g.bx(-ow * 0.28, 0.14 + i * 0.1, d - 0.2, ow * 0.28, 0.165 + i * 0.1, d - 0.18);
    g.m('classes_coals'); ell(g, 0, 0.1, d * 0.55, ow * 0.3, 0.1, 0.2, 10);
    g.m('bark').c(0.45);
    for (let i = 0; i < 4; i++) g.rod([-ow * 0.26 + r() * 0.1, 0.22 + i * 0.05, 0.3 + r() * 0.25], [ow * 0.26 - r() * 0.1, 0.22 + r() * 0.15, 0.3 + r() * 0.25], 0.065, 0.055, 7);
    g.c(1);
    // fender and irons
    g.m(BRASS); g.tube([[-w / 2, 0.2, d + 0.1], [-w / 2, 0.2, d + 0.6], [w / 2, 0.2, d + 0.6], [w / 2, 0.2, d + 0.1]], 0.018, { seg: 5 });
    g.m(IRON); for (let i = 0; i <= 12; i++) { const x = lerp(-w / 2, w / 2, i / 12); g.bx(x - 0.008, 0.05, d + 0.592, x + 0.008, 0.2, d + 0.608, 'yY'); }
    const fx = w / 2 + 0.45; g.cyl(fx, 0, 0.5, 0.12, 0.1, 0.03, 10); g.rod([fx, 0, 0.5], [fx, 0.8, 0.5], 0.012, 0.012, 5);
    for (let i = 0; i < 3; i++) { const a = i * 2.1; g.rod([fx + Math.cos(a) * 0.08, 0.1, 0.5 + Math.sin(a) * 0.08], [fx + Math.cos(a) * 0.06, 0.75, 0.5 + Math.sin(a) * 0.06], 0.008, 0.008, 4); g.m(BRASS).ball(fx + Math.cos(a) * 0.06, 0.77, 0.5 + Math.sin(a) * 0.06, 0.02, 5); g.m(IRON); }
  });
  const fs = [R.sprite('fire', 0, 0.2, d * 0.55, ow * 0.34, oh * 0.6, { i: 1.1, min: 0.7, color: o.tint }), R.sprite('fire', ow * 0.12, 0.2, d * 0.48, ow * 0.22, oh * 0.45, { i: 0.8, min: 0.7, color: o.tint })];
  const l = R.light(0, 1.1, d + 1.6, { i: (o.light || 22) * 0.6, r: o.r || 11, color: o.color || FIREC, flicker: 0.18, mode: 'fire', size: 0.8 });
  R.glow(0, 0.04, d + 1.2, 2.2, [0, 1, 0], FIREC, 0.1, { min: 0.7 });
  R.flame(fs, { light: l, kind: 'torch', tags: ['hearth', 'fire'] });
  R.emit(0, 0.4, d * 0.55, { rate: 4, velocity: [0, 0.8, 0.05], speed: 0.2, life: 1.2, size: 0.015, sizeEnd: 0.005, color: [1, 0.5, 0.15], alpha: 1, alphaEnd: 0, intensity: 3, radius: 0.3, turbulence: 0.4 });
  return { top: h + 0.12, d, w };
}

/** Framed chalkboard with drawn content. (x,y) bottom centre. */
export function chalkboard(g, r, x, y, w, h, z, draw, o = {}) {
  g.in(x, y, z, 0, () => {
    g.m(o.mat || C.COAK); g.bx(-w / 2 - 0.08, -0.08, 0, w / 2 + 0.08, h + 0.08, 0.05, o.back ? '' : 'z');
    frameRect(g, -w / 2, 0, w / 2, h, 0.05, 0.1, 0.05);
    g.bmm(-w / 2 - 0.1, -0.14, 0, w / 2 + 0.1, -0.1, 0.16, 0.01);
    g.m('classes_slate'); fz(g, -w / 2, 0, w / 2, h, 0.055);
    g.m('classes_chalk'); for (let i = 0; i < 4; i++) g.rod([-w * 0.3 + i * 0.37, -0.09, 0.11], [-w * 0.3 + i * 0.37 + 0.07, -0.09, 0.12], 0.008, 0.008, 5);
    g.m(C.COAK2); g.bb(w * 0.3, -0.075, 0.11, 0.14, 0.05, 0.06, 0.008);
    g.m('classes_chalk').c(0.75);
    if (draw) draw(g, r, w, h, 0.058); else C.scribble(g, r, -w / 2 + 0.15, w / 2 - 0.15, h - 0.25, Math.floor((h - 0.3) / 0.14), 0.14, 0.058);
    g.c(1);
  });
}
/** Free-standing easel board. */
export function easelBoard(R, x, z, yaw, w, h, draw, o = {}) {
  R.at(x, 0, z, yaw, () => {
    R.solid(0, 0, w + 0.3, 0.5, 2.2, 0, { walk: false });
    R.geo((g, r) => {
      const mat = o.mat || C.COAK; g.m(mat);
      for (const s of [-1, 1]) { const px = s * (w / 2 + 0.16); g.bb(px, 1.2, 0, 0.08, 2.4, 0.08, 0.012); g.bb(px, 0.05, 0, 0.1, 0.1, 0.7, 0.015); finial(g, px, 2.4, 0, 0.2, 0.04); for (const q of [-1, 1]) g.bar([px, 0.08, q * 0.28], [px, 0.5, 0], 0.04); }
      g.bb(0, 0.4, 0, w + 0.3, 0.06, 0.05, 0.01);
      chalkboard(g, r, 0, 2.2 - h, w, h, -0.03, draw, { mat, back: true });
    });
  });
}
/** Framed picture with custom drawing. Centre (x,y). */
export function framed(g, x, y, z, w, h, draw, o = {}) {
  g.in(x, y, z, o.tilt ? [0, 0, o.tilt] : 0, () => {
    g.m(o.frame || GILT).c(o.k ?? 0.8); frameRect(g, -w / 2, -h / 2, w / 2, h / 2, 0, o.fw || 0.08, 0.06);
    g.bx(-w / 2 - 0.04, -h / 2 - 0.04, 0, w / 2 + 0.04, h / 2 + 0.04, 0.015, 'zZ'); g.c(1);
    if (typeof draw === 'function') draw(g, w, h, 0.02); else { g.m(draw || 'chart').c(o.tint || [1, 1, 1]).fitV(-w / 2, -h / 2, w / 2, h / 2, 0.02); g.c(1); }
  });
}
void fyn; void fxp; void fxn; void field; void discV; void cylV; void sidePrism; void bookStack; void mul; void halfAt; void topAt; void archPts; void offset2; void scaleProf; void tmpl; void put; void v3; void SPINES; void DSPINES; void tracery;
