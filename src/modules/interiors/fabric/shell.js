// Generates floors, walls, openings and ceilings for one space.
import * as G from '../layout/poly.js';
import { portalSpan, cutIntervals } from '../layout/collide.js';
import { archPts, archFn, offset2, clamp, lerp, TAU, curve, frameM, m4, rng, hashString, scaleProf } from '../core/geo.js';
import { opening, shift, vaultBay, barrelVault, dome, beamCeiling, cofferCeiling, wallShaft, corbel, column, tracery, steps, vaultFn } from './arch.js';

const isRound = (s) => s === 'circle' || s === 'oculus' || s === 'rose';

/** Shared description of a doorway so that both sides and the leaf agree. */
export function doorSpec(W, P) {
  const l = P.link;
  const key = l;
  if (P.spec) return P.spec;
  const twin = P.twin && P.twin.space.kind !== 'passage' ? P.twin : null;
  const lead = twin && !P.lead ? twin : P;
  const st = W.styleOf(lead.space);
  let w = P.width, h = P.height;
  if (twin) { w = Math.min(P.width, twin.width); h = Math.min(P.height, twin.height); }
  let shape = st.doorArch, kind = P.kind, maxRise;
  const ov = W.doorOverride(l, P) || {};
  if (kind === 'door') { shape = st.arch === 'round' || st.arch === 'segmental' ? st.arch : 'pointed'; maxRise = 0.75; }
  else if (kind === 'heavy') { shape = 'round'; maxRise = 0.7; }
  else if (kind === 'double' || kind === 'side_door') { shape = st.arch === 'round' ? 'round' : 'gothic'; maxRise = 1.5; }
  else if (kind === 'secret' || kind === 'painting' || kind === 'hidden_wall') shape = 'flat';
  else if (kind === 'barrels' || kind === 'round' || kind === 'portrait') shape = 'hoop';
  else if (kind === 'open') shape = 'open';
  else if (kind === 'rope') { shape = 'gothic'; maxRise = 1.6; }
  else { shape = st.arch; maxRise = Math.min(h * 0.42, w * 0.75); }
  if (P.gate && P.other?.core?.type === 'dogleg') { shape = 'segmental'; maxRise = 0.7; }
  if (P.wellSide) { shape = 'pointed'; maxRise = 1.9; w = P.width; h = P.height; }
  if (P.foreign) {
    const d = l.door;
    if (d) { const k = d.kind; if (k === 'round' || k === 'portrait') shape = 'hoop'; else if (k === 'hidden_wall') shape = 'flat'; else { shape = 'gothic'; w = d.width; h = d.height; maxRise = k === 'great_door' || k === 'double' ? Math.min(w * 0.75, h * 0.5) : k === 'arch' || k === 'open' || k === 'passage' ? Math.min(w * 0.6, h * 0.45) : Math.min(w * 0.62, h * 0.4); } }
    else { shape = 'segmental'; maxRise = 1.2; }
  }
  if (l.facade && l.door && W_CASTLE.on && P.tunnel && P.tunnel.openEnd && !ov.shape) {
    const T = P.tunnel.path, fs = facadeSpec(l);
    if (T.length === 2 && Math.hypot(T[1][0] - T[0][0], T[1][1] - T[0][1]) < fs.back + 0.6) { const spec = { w: fs.w - 0.16, h: fs.h - 0.06, shape: 'gothic', kind, pts: fs.pts.map(([x, y]) => [x * ((fs.w - 0.16) / fs.w), y * ((fs.h - 0.06) / fs.h)]), ...ov }; P.spec = spec; return spec; }
  }
  if (ov.shape) shape = ov.shape; if (ov.w) w = ov.w; if (ov.h) h = ov.h; if (ov.maxRise) maxRise = ov.maxRise;
  let pts;
  if (shape === 'hoop') { const d = l.door || { width: w, height: h }, r = Math.max(d.width, d.height) / 2 + 0.05, cy = r - 0.12, a0 = Math.asin(-cy / r); pts = []; for (let i = 0; i <= 24; i++) { const a = Math.PI - a0 - ((Math.PI - 2 * a0) * i) / 24; pts.push([Math.cos(a) * r, Math.max(0, cy + Math.sin(a) * r)]); } w = r * 2; h = cy + r; }
  else if (shape === 'open') pts = [[-w / 2, 0], [-w / 2, h], [w / 2, h], [w / 2, 0]];
  else if (P.foreign && shape === 'gothic') pts = archPts('gothic', w, h, 8, { rise: maxRise });
  else pts = opening(shape, w, h, 8, maxRise);
  const spec = { w, h, shape, kind, pts, ...ov };
  P.spec = spec; if (twin) twin.spec = spec;
  void key;
  return spec;
}

/** Outline of an exterior doorway as the castle cuts it through the facade. */
export function facadeSpec(l) {
  if (l.fspec) return l.fspec;
  const d = l.door || l, w = d.width + 0.1, h = d.height + 0.05;
  const back = Math.max(1.4, l.A.bld?.wall || 1.5) + 0.1;
  return (l.fspec = { w, h, shape: 'gothic', kind: l.kind, pts: archPts('gothic', w, h, 8, { rise: Math.min(d.width * 0.62, d.height * 0.4) }), back, leaf: true });
}

/** Decide ceiling layout once per cell (pure data). */
export function planShell(W, cell) {
  const S = cell.S, st = cell.style;
  // windows clashing with doors are dropped
  cell.windows = S.windows.filter((w) => !S.portals.some((P) => !P.link.off && Math.hypot(P.p[0] - w.p[0], P.p[1] - w.p[1]) < (P.width + w.width) / 2 + 0.15 && w.sill < P.height + 0.2));
  // overlapping windows
  cell.windows = cell.windows.filter((w, i, a) => !a.some((q, j) => j < i && Math.hypot(q.p[0] - w.p[0], q.p[1] - w.p[1]) < (q.width + w.width) / 2 + 0.1));
  const r = S.inner, w = r[2] - r[0], d = r[3] - r[1], span = Math.min(w, d);
  let type = st.ceiling;
  const simple = !S.clipped && S.shape === 'rect';
  if (S.outdoor) type = 'none';
  else if (S.kind === 'passage') type = 'flat';
  else if (type === 'custom') { /* builder draws its own */ }
  else if (S.ceilHoles.length && type !== 'none' && !st.forceCeil) type = S.shape === 'round' ? 'radial' : type === 'roof' ? 'roof' : 'beams';
  if (!simple && S.shape !== 'round' && !['none', 'custom'].includes(type)) type = 'flatbeams';
  if (S.clipped && S.shape === 'round') type = 'flatbeams';
  let topOpen = 0;
  for (const q of cell.windows) topOpen = Math.max(topOpen, q.sill + q.height);
  for (const P of S.portals) if (P.kind !== 'open') topOpen = Math.max(topOpen, P.height);
  for (const s of cell.slots) topOpen = Math.max(topOpen, (s.anchor === 'base' ? s.pos[1] + s.height : s.pos[1] + s.height / 2) - S.y);
  const C = (cell.ceil = { type, ys: S.h, rise: 0 });
  cell.ceilAt = () => S.h;
  const H = S.h;
  if (type === 'rib' || type === 'groin') {
    const target = st.baySize || (span > 9 ? clamp(span / Math.round(span / 7), 5, 9) : span);
    const nx = st.nx || Math.max(1, Math.round(w / (w > d ? Math.max(target, st.bay || 5) : target))), nz = st.nz || Math.max(1, Math.round(d / (d >= w ? Math.max(target, st.bay || 5) : target)));
    const bx = w / nx, bz = d / nz;
    let rise = st.rise || clamp(Math.min(bx, bz) * 0.42, 1.0, H > 8 ? 4.5 : 2.3);
    rise = Math.min(rise, H - 2.6);
    if (rise < 0.8) { C.type = 'beams'; }
    else {
      Object.assign(C, { nx, nz, bx, bz, rise, ys: H - rise, pointed: st.pointed ?? (type === 'groin' ? 0.15 : 0.8) });
      const f = vaultFn(C.pointed);
      cell.ceilAt = (x, z) => { const u = (((x - r[0]) / bx) % 1) * 2 - 1, v = (((z - r[1]) / bz) % 1) * 2 - 1; return C.ys + rise * f(clamp(u, -1, 1), clamp(v, -1, 1)); };
      C.cols = [];
      if (st.columns !== false) for (let i = 1; i < nx; i++) for (let j = 1; j < nz; j++) C.cols.push([r[0] + i * bx, r[1] + j * bz]);
    }
  } else if (type === 'barrel') {
    let rise = Math.min(st.rise || clamp(span * 0.36, 0.8, 3.5), H - 2.5);
    if (!st.rise) rise = Math.min(rise, Math.max(H - topOpen - 0.1, 0));
    if (!st.rise && rise < 1.0 && span <= 14 && H > 4) { // openings too tall for a barrel: use cross vaults instead
      st.ceiling = 'groin'; const keep = st.baySize; if (span < 7) st.baySize = span; planShell(W, cell); st.baySize = keep; return;
    }
    if (rise < 0.6 || (span > 14 && !st.rise)) C.type = span > 14 ? 'beams' : 'flat';
    else { const alongX = w >= d, f = archFn(st.pointed ?? 0.2); Object.assign(C, { rise, ys: H - rise, alongX, pointed: st.pointed ?? 0.2 }); cell.ceilAt = (x, z) => C.ys + rise * f(clamp(alongX ? (z - (r[1] + r[3]) / 2) / (d / 2) : (x - (r[0] + r[2]) / 2) / (w / 2), -1, 1)); }
  } else if (type === 'dome' || type === 'cone') {
    let rise = st.rise || clamp(S.r * 0.4, 1.2, 6);
    rise = Math.min(rise, Math.max(0.8, H - Math.max(3, topOpen + 0.2)));
    const pt = st.pointed ?? 0.3, f = archFn(pt); Object.assign(C, { rise, ys: H - rise, pointed: pt });
    cell.ceilAt = type === 'cone' ? (x, z) => C.ys + rise * (1 - Math.min(1, Math.hypot(x, z) / S.r)) : (x, z) => C.ys + rise * f(Math.min(1, Math.hypot(x, z) / S.r));
  } else if (type === 'roof') {
    const alongX = w >= d; Object.assign(C, { ys: 1.6, rise: H - 1.6, alongX });
    cell.ceilAt = (x, z) => 1.6 + (H - 1.6) * (1 - Math.min(1, Math.abs(alongX ? (z - (r[1] + r[3]) / 2) / (d / 2) : (x - (r[0] + r[2]) / 2) / (w / 2))));
  }
  if (type === 'custom') { C.ys = st.wallTop ?? H; if (st.ceilAt) cell.ceilAt = st.ceilAt; }
  if (C.type === 'beams') cell.ceilAt = () => H - 0.3;
  if (C.type === 'coffer') cell.ceilAt = () => H - 0.3;
  if (C.type === 'radial') cell.ceilAt = () => H - 0.3;
}

// ------------------------------------------------------------------ helpers
function floorPieces(S, holes) { let ps = S.pieces; for (const h of holes) ps = G.subtractAll(ps, h); return ps; }
function fillPieces(g, S, ps, y, up) {
  for (const p of ps) {
    const q = p.map((v) => S.F.l(v[0], v[1])), b = g.vcount;
    for (const v of q) g.vertex(v[0], y, v[1], 0, up ? 1 : -1, 0, v[0], v[1]);
    for (let i = 1; i < q.length - 1; i++) up ? g.tri(b, b + i + 1, b + i) : g.tri(b, b + i, b + i + 1); // pieces are ccw in (x,z) => clockwise seen from above
  }
}

/** Wall panel with several openings. holes: [{x0,x1,pts,y0,round}] in wall coords. */
function wallPanel(g, x0, x1, y0, y1, holes, ao) {
  const hs = holes.filter((h) => h.x1 > x0 && h.x0 < x1).sort((a, b) => a.x0 - b.x0);
  const rect = (a, b, c, d) => {
    if (c - a < 1e-3 || d - b < 1e-3) return;
    if (ao && g.lod === 0 && d - b > 1.2) {
      // split near floor and ceiling for baked occlusion gradients
      const rows = [b]; for (const y of [0.7, y1 - 0.8]) if (y > b + 0.2 && y < d - 0.2) rows.push(y); rows.push(d);
      const nu = Math.max(1, Math.ceil((c - a) / 3));
      const base = g.vcount, W = nu + 1;
      for (const y of rows) for (let i = 0; i <= nu; i++) { const x = lerp(a, c, i / nu); g.ao(ao(x, y)); g.vertex(x, y, 0, 0, 0, 1, x, y); }
      g.ao(1);
      for (let j = 0; j < rows.length - 1; j++) for (let i = 0; i < nu; i++) { const k = base + j * W + i; g.quadIdx(k, k + 1, k + W + 1, k + W); }
    } else g.vrect(a, b, c, d, 0);
  };
  let x = x0;
  for (let i = 0; i < hs.length; i++) {
    const h = hs[i]; if (h.x0 < x - 0.01 && i > 0) { /* overlap: skip drawing over */ }
    const a = Math.max(h.x0, x), b = Math.min(h.x1, x1); if (b <= a) continue;
    rect(x, y0, a, y1);
    if (h.full || h.x0 < x0 - 0.01 || h.x1 > x1 + 0.01 || h.x0 < x - 0.01) { rect(a, y0, b, h.y0); rect(a, Math.min(h.y1, y1), b, y1); if (h.y1 < y1 || true) h.boxed = true; }
    else if (h.round) {
      rect(a, y0, b, h.y0); rect(a, h.y1, b, y1);
      const cx = (h.x0 + h.x1) / 2, cy = (h.y0 + h.y1) / 2, hw = (h.x1 - h.x0) / 2, hh = (h.y1 - h.y0) / 2;
      for (let k = 0; k < h.pts.length - 1; k++) {
        const p = h.pts[k], q = h.pts[k + 1], pr = (v) => { const dx = (v[0] - cx) / hw, dy = (v[1] - cy) / hh, m = Math.max(Math.abs(dx), Math.abs(dy)) || 1; return [cx + (dx / m) * hw, cy + (dy / m) * hh, 0]; };
        g.face([p[0], p[1], 0], [q[0], q[1], 0], pr(q), pr(p), [0, 0, 1]);
      }
    } else {
      if (ao) g.ao(0.92);
      g.wallHole(a, b, y0, y1, h.pts.map((p) => [p[0], Math.min(p[1], y1)]), 0);
      g.ao(1);
    }
    x = b;
  }
  rect(x, y0, x1, y1);
}

// ------------------------------------------------------------------ main
export function buildShell(W, cell, g, fx) {
  const S = cell.S, st = cell.style, C = cell.ceil, F = S.F;
  g.R = rng(hashString(S.id) + 3);
  const r = S.inner, H = S.h;

  // ---- floor
  if (st.floor !== 'none') {
    g.m(st.floor).c(st.floorTint || [1, 1, 1]);
    if (st.floorRot) g.uvOff = [3.1, 1.7];
    fillPieces(g, S, floorPieces(S, S.holes), 0, true);
    g.c(1); g.uvOff = [0, 0];
  }
  if (S.outdoor) return;
  const extras = () => { if (cell.shellExtra) for (const f of cell.shellExtra) { g.resetTransform(); g._setM(m4.compose([S.cx, S.y, S.cz], S.yaw)); g.reset(); try { f(g, fx, cell); } catch (e) { W.fail('shell extra ' + S.id, e); } } g.reset(); };
  if (S.kind === 'passage') { buildPassage(W, cell, g, fx); return extras(); }

  // ---- ceiling
  const wallTop = st.wallTop ?? (C.type === 'barrel' || C.type === 'dome' || C.type === 'cone' ? C.ys : C.type === 'roof' ? C.ys : H);
  buildCeiling(W, cell, g);

  // ---- walls
  if (st.walls === 'none') return extras();
  const ao = (x, y) => 0.62 + 0.38 * Math.min(1, y / 0.7) * (0.75 + 0.25 * Math.min(1, Math.max(0, (wallTop - y) / 0.8)));
  const portals = S.portals.filter((P) => !P.link.off);
  if (S.shape === 'round' && !S.clipped && !S.facets) buildRoundWall(W, cell, g, fx, wallTop, portals);
  else for (const e of S.edges) {
    if (e.len < 0.03) continue;
    const mid = F.l((e.a[0] + e.b[0]) / 2, (e.a[1] + e.b[1]) / 2), n = F.ld(e.n[0], e.n[1]);
    const tx = n[1], tz = -n[0], sgn = (e.d[0] * F.c - e.d[1] * F.s) * tx + (e.d[0] * F.s + e.d[1] * F.c) * tz > 0 ? 1 : -1;
    const U = (t) => (t - e.len / 2) * sgn, hl = e.len / 2;
    let top = wallTop;
    const holes = [];
    for (const P of portals) {
      const sp = portalSpan(P, e); if (!sp) continue;
      const spec = doorSpec(W, P), tc = (sp[0] + sp[1]) / 2, u = U(tc), y0 = (P.y ?? S.y) - S.y;
      const sw = sp[1] - sp[0];
      const fitsE = sp[0] > -0.02 && sp[1] < e.len + 0.02;
      if (spec.shape === 'open' || (!fitsE && !(P.tunnel && Math.abs(sw - spec.w) < 0.3 && fitsE))) {
        const a = U(Math.max(0, sp[0])), b = U(Math.min(e.len, sp[1]));
        const hh = spec.shape === 'open' ? Math.min(H, (P.other?.h ?? H) + (P.other ? P.other.y - S.y : 0)) : Math.min(H, y0 + spec.h);
        holes.push({ x0: Math.min(a, b), x1: Math.max(a, b), y0, y1: spec.shape === 'open' && hh > H - 0.4 ? H + 1 : hh, full: true, P, spec, door: true, u });
      } else {
        let pts = spec.pts, w = spec.w;
        if (Math.abs(sw - spec.w) > 0.25 && (P.tunnel || P.fwidth)) { w = Math.min(sw, e.len); pts = spec.shape === 'hoop' ? pts : opening(spec.shape === 'flat' ? 'flat' : 'segmental', w, spec.h, 6, 0.8); if (spec.shape !== 'hoop') { /* widened */ } else w = spec.w; }
        const uc = clamp(u, -hl + w / 2, hl - w / 2);
        holes.push({ x0: uc - w / 2, x1: uc + w / 2, y0, y1: y0 + spec.h, pts: shift(pts, uc, y0), P, spec, door: true, u: uc, w });
      }
    }
    for (const w of cell.windows) {
      const rx = w.p[0] - e.a[0], rz = w.p[1] - e.a[1], off = rx * e.n[0] + rz * e.n[1], t = rx * e.d[0] + rz * e.d[1];
      if (Math.abs(off) > 0.3 || t < 0 || t > e.len || w.n[0] * e.n[0] + w.n[1] * e.n[1] < 0.8) continue;
      holes.push(winHole(cell, w, U(t), hl));
    }
    // gable / lunette handling for barrel and roof
    let endWall = false;
    if (C.type === 'barrel' || C.type === 'roof') { endWall = C.alongX ? Math.abs(n[0]) > 0.7 : Math.abs(n[1]) > 0.7; if (endWall) top = C.type === 'roof' ? C.ys : C.ys; }
    for (const h of holes) if (h.y1 > top - 0.05 && (C.type === 'barrel')) { if (!endWall) h.over = true; }
    g.push(frameM(mid[0], 0, mid[1], n[0], n[1]));
    g.m(st.wall).c(st.tint);
    if (C.type === 'barrel' && holes.some((h) => h.over)) {
      // side wall under a barrel: keep full rectangles; vault is cut visually by raising this wall locally
      for (const h of holes) if (h.over && h.pts) squash(h, top - 0.08);
    }
    if (endWall && C.type === 'barrel') {
      wallPanel(g, -hl, hl, 0, top, holes.map((h) => (h.y1 > top ? { ...h, full: true, y1: top + 1 } : h)), ao);
      // lunette with holes approximated by strips
      lunette(g, hl, C, holes.filter((h) => h.y1 > top));
    } else if (C.type === 'roof') {
      wallPanel(g, -hl, hl, 0, top, holes.map((h) => (h.y1 > top ? { ...h, full: true, y1: top + 1 } : h)), null);
      if (endWall) g.fill([[-hl, top], [hl, top], [0, H]], 0);
    } else wallPanel(g, -hl, hl, 0, top, holes, ao);
    g.c(1);

    for (const h of holes) { if (h.door) dressDoor(W, cell, g, h, hl); else dressWindow(W, cell, g, fx, h); }
    dressWall(W, cell, g, hl, top, holes, mid, n, e);
    if (st.onWall) { g.reset(); st.onWall(g, { hl, top, holes, mid, n, cell, fx }); g.reset(); }
    g.pop();
  }
  // steps inside the room for split-level links
  for (const l of S.links) if (l.steps && l.steps.space === S && !l.off) {
    const s = l.steps, a = F.l(...s.lo), b = F.l(...s.hi), c = F.l(...s.landing[1]);
    steps(g, [a[0], 0, a[1]], [b[0], s.y1 - s.y0, b[1]], s.width + 0.6, { solid: true, mat: st.floor });
    const len = Math.hypot(c[0] - b[0], c[1] - b[1]); g.in(b[0], 0, b[1], Math.atan2(c[0] - b[0], c[1] - b[1]), () => g.m(st.floor).bx(-2.4, 0, 0, 2.4, s.y1 - s.y0, len + 0.3, 'y'));
  }
  extras();
}

function squash(h, top) {
  const k = (top - h.y0) / (h.y1 - h.y0); if (k >= 1 || k < 0.3) return;
  if (h.door && h.spec.leaf) return;
  h.pts = h.pts.map((p) => [p[0], h.y0 + (p[1] - h.y0) * k]); h.y1 = top; h.squashed = k;
}
function lunette(g, hl, C, holes) {
  const f = archFn(C.pointed), n = 16;
  for (let i = 0; i < n; i++) {
    const a = -hl + (2 * hl * i) / n, b = -hl + (2 * hl * (i + 1)) / n, ya = C.ys + C.rise * f(a / hl), yb = C.ys + C.rise * f(b / hl);
    let lo = C.ys; for (const h of holes) if (b > h.x0 && a < h.x1) lo = Math.max(lo, h.y1);
    if (lo >= Math.max(ya, yb)) continue;
    g.face([a, lo, 0], [b, lo, 0], [b, Math.max(lo, yb), 0], [a, Math.max(lo, ya), 0], [0, 0, 1]);
  }
}

function winHole(cell, w, u, hl) {
  const st = cell.style;
  let shape = st.winShape || w.shape; if (shape === 'gothic' && w.height / w.width < 1.35) shape = 'drop'; if (shape === 'lancet' && w.height / w.width < 2) shape = 'gothic';
  const round = isRound(shape);
  const grow = w.see && W_CASTLE.on ? 0.12 : 0;
  let ww = Math.min(w.width + grow * 2, hl * 2 - 0.1), hh = Math.min(w.height + grow, cell.S.h - w.sill - 0.05);
  const pts = round ? archPts('circle', ww, hh, 8) : opening(shape, ww, hh, 7, hh * (shape === 'lancet' ? 0.6 : 0.55));
  const uc = clamp(u, -hl + ww / 2, hl - ww / 2);
  return { x0: uc - ww / 2, x1: uc + ww / 2, y0: w.sill, y1: w.sill + hh, pts: shift(pts, uc, w.sill), round, win: w, u: uc, w: ww, h: hh, shape, base: pts };
}
export const W_CASTLE = { on: false };

function dressDoor(W, cell, g, h, hl) {
  const { P, spec } = h, st = cell.style, S = cell.S;
  if (spec.shape === 'open') {
    if (h.y1 < S.h - 0.3) { g.m(st.wall); }
    return;
  }
  // reveal depth
  let depth = P.depth || 0.2;
  if (P.twin && P.twin.space.kind !== 'passage') depth = Math.hypot(P.twin.p[0] - P.p[0], P.twin.p[1] - P.p[1]) / 2 + 0.01;
  if (P.tunnel) depth = 0.25;
  if (P.wellSide) depth = 0.02;
  if (P.gate && !P.tunnel) depth = P.channel ? 0.3 : 0.05;
  if (spec.depth !== undefined) depth = spec.depth;
  if (P.foreign) depth = W_CASTLE.halls ? 0.05 : Math.max(0.3, Math.min(P.link.gap || P.depth || 0.5, 6));
  if (P.recess) { // blind recess: the owner lines it
    if (P.recess.draw && !h.full) { g.in(h.u, h.y0, 0, 0, () => P.recess.draw(g, spec, cell)); g.reset(); }
    return;
  }
  if (h.full || h.boxed) {
    g.m(st.trim);
    if (h.y1 < S.h - 0.05 && depth > 0.03) g.hrect(h.x0, -depth, h.x1, 0, h.y1, false);
    return;
  }
  const secret = spec.kind === 'secret' || spec.kind === 'hidden_wall';
  g.m(secret ? st.wall : st.surround || st.trim);
  if (depth > 0.03) {
    g.reveal(h.pts, 0, -depth, { aoIn: 0.8 });
    if (P.tunnel) { // close the spandrels between arch and the boxy tunnel behind
      const back = h.pts; const T = P.tunnel, tw = Math.max(h.w, T.width) / 2 + 0.3;
      for (let i = 0; i < back.length - 1; i++) { const a = back[i], b = back[i + 1]; if (Math.abs(b[0] - a[0]) < 1e-4) continue; g.face([a[0], a[1], -depth], [b[0], b[1], -depth], [b[0], Math.max(T.h, b[1]) + 0.2, -depth], [a[0], Math.max(T.h, a[1]) + 0.2, -depth], [0, 0, -1]); }
      for (const s of [-1, 1]) g.face([h.u + (s * h.w) / 2, 0, -depth], [h.u + s * tw, 0, -depth], [h.u + s * tw, T.h + 0.2, -depth], [h.u + (s * h.w) / 2, T.h + 0.2, -depth], [0, 0, -1]);
    }
  }
  if (depth > 0.03 || P.wellSide) { g.m(st.floor === 'none' ? 'flags' : /boards|parquet/.test(st.floor) ? 'flags' : st.floor); g.hrect(h.x0, -Math.max(depth, 0.3) - 0.05, h.x1, 0.02, 0.003); }
  if (P.foreign && !W_CASTLE.halls && depth > 0.2) { g.m('void'); g.fill(h.pts, -depth); }
  if (secret || spec.plain || st.plainDoors) return;
  g.m(st.surround || st.trim);
  const room = Math.min(h.x0 + hl, hl - h.x1, S.h - h.y1);
  const mw = Math.min(spec.mw || (h.w > 3 ? 0.4 : h.w > 2 ? 0.3 : 0.22), Math.max(0.06, room));
  if (spec.shape === 'hoop') { g.archMould(h.pts, 'archivoltS', Math.min(0.2, mw), 0.1); return; }
  if (room < 0.08) return;
  g.archMould(h.pts, g.lod || mw < 0.25 ? 'archivoltS' : 'archivolt', mw, mw * 0.5);
  if (g.lod === 0 && h.y0 < 0.1) for (const s of [-1, 1]) g.blk(h.u + s * (h.w / 2 + mw / 2), 0, mw * 0.25, mw * 1.08, 0.3, mw * 0.62, 0.02, { skip: 'y' });
}

function dressWindow(W, cell, g, fx, h) {
  const w = h.win, st = cell.style, S = cell.S;
  const real = w.see && (W_CASTLE.on || !W_CASTLE.any);
  const through = w.see && W_CASTLE.on;
  let depth = through ? Math.max(0.3, w.depth - (w.win.depth || 1.5) + 0.25) : clamp(w.depth * 0.5, 0.35, st.winDepth || 0.7);
  if (through) depth = Math.max(depth, Math.min(w.depth - 0.9, 0.6));
  if (w.open && !W_CASTLE.on) depth = Math.min(w.depth, 1.6);
  g.m(st.reveal || (st.wall.startsWith('plaster') ? st.wall : st.trim)).c(st.reveal ? [1, 1, 1] : st.wall.startsWith('plaster') ? st.tint : [1, 1, 1]);
  if (through) {
    // run out to meet the castle's own tunnel
    const far = Math.max(depth, w.depth - Math.min(w.win.depth, 1.2));
    g.reveal(h.pts, 0, -far, { bottom: !h.round, aoIn: 0.9 });
  } else {
    const inner = h.round ? h.pts : shift(h.base.map((p) => [p[0] * 0.9, p[1] * 0.97]), h.u, h.y0 + 0.03);
    g.reveal(h.pts, 0, -depth, { inner, bottom: !h.round, aoIn: 0.85 });
    g.c(1);
    if (!(w.open && real) && !(w.open)) {
      const stained = st.stained || w.glass === 'stained';
      g.m(stained ? 'stained' : 'window').c(st.glassTint || [1, 1, 1]);
      g.fill(inner, -depth);
      g.c(1);
      if (!st.noTracery) { g.m(h.shape === 'mullion' ? st.wood || 'oak' : st.trim); g.in(h.u, h.y0 + 0.03, 0, 0, () => tracery(g, h.shape, h.w * 0.9, h.h * 0.97, -depth + 0.06, { pts: h.round ? null : h.base.map((p) => [p[0] * 0.9, p[1] * 0.97]) })); }
    }
  }
  g.c(1);
  if (st.plainWindows) return;
  g.m(st.surround || st.trim);
  if (!h.round) {
    g.bmm(h.x0 - 0.12, h.y0 - 0.1, -0.05, h.x1 + 0.12, h.y0 + 0.01, 0.1, 0.02);
    if (h.y1 < S.h - 0.3 || cell.ceil.type !== 'flat') g.archMould(h.pts, 'archivoltS', Math.min(0.2, 0.1 + h.w * 0.04), 0.08);
  } else g.archMould(h.pts, 'archivoltS', 0.15, 0.08);
  // light shaft
  if (fx && !S.underground && st.shafts !== undefined && cell.shafts !== false && (cell.hero || (h.w * h.h > 4 && g.R() < 0.5)) && !st.noShafts) {
    const len = Math.min(9, Math.max(4, (h.y0 + h.h) * 1.5)), M = g._m;
    fx._stack.push([fx._m, fx._ident, fx._flip]); fx._setM(M);
    const drop = h.y0 + h.h * 0.5, run = len * 0.8;
    fx.shaft([h.u, h.y0 + h.h * 0.5, 0], [h.w * 0.42, 0, 0], [0, h.h * 0.42, 0], [run * 0.25, -drop, run], { out: [0, -1], a: (cell.hero ? 0.5 : 0.35) * (st.shaftK ?? 1), layers: cell.hero ? 5 : 3 });
    fx.pop();
  }
}

function dressWall(W, cell, g, hl, top, holes, mid, n, e) {
  const st = cell.style, C = cell.ceil, S = cell.S;
  if (hl < 0.4) return;
  const spans = (y0, y1, pad = 0.2) => cutIntervals(hl * 2, holes.filter((h) => h.y0 < y1 && h.y1 > y0 - 0.1).map((h) => [h.x0 + hl - pad, h.x1 + hl + pad])).map(([a, b]) => [a - hl, b - hl]);
  const slotCut = (y0, y1) => cell.slots.filter((s) => { const q = S.F.l(s.pos[0], s.pos[2]), d = (q[0] - mid[0]) * n[0] + (q[1] - mid[1]) * n[1]; const sy = s.pos[1] - S.y, a = s.anchor === 'base' ? sy : sy - s.height / 2; return Math.abs(d) < 1 && a < y1 && a + s.height > y0; }).map((s) => { const q = S.F.l(s.pos[0], s.pos[2]), u = (q[0] - mid[0]) * n[1] - (q[1] - mid[1]) * n[0]; return [u - s.width / 2 - 0.1, u + s.width / 2 + 0.1]; });
  if (st.dado) {
    const dh = st.dadoH;
    const cuts = [...holes.filter((h) => h.y0 < dh + 0.1).map((h) => [h.x0 + hl - 0.22, h.x1 + hl + 0.22]), ...cell.slots.filter((s) => s.kind === 'door').flatMap(() => slotCut(0, dh).map(([a, b]) => [a + hl, b + hl]))];
    for (const [a0, b0] of cutIntervals(hl * 2, cuts)) {
      const a = a0 - hl, b = b0 - hl; if (b - a < 0.2) continue;
      g.m(st.dado).c(1); g.vrect(a, 0, b, dh, 0.03);
      g.m(st.dado === 'panel' ? 'oak' : 'oak_dark'); g.mould(a, b, dh - 0.04, 'dado', 0.08, 0.12, 0); g.mould(a, b, 0, 'plinth', 0.07, 0.22, 0);
    }
  } else if (st.plinth) { g.m(st.trim); for (const [a, b] of spans(0, 0.4, 0.25)) if (b - a > 0.3) g.mould(a, b, 0, 'plinth', 0.08, 0.35, 0); }
  if (st.cornice && C.type !== 'rib' && C.type !== 'groin' && C.type !== 'roof') {
    const y = (C.type === 'barrel' ? C.ys : top - (C.type === 'beams' || C.type === 'coffer' ? 0.05 : 0)) - 0.3;
    g.m(/beams|coffer/.test(C.type) ? st.beams : st.trim);
    for (const [a, b] of spans(y, y + 0.3, 0.25)) if (b - a > 0.3) g.mould(a, b, y, 'cornice', 0.16, 0.3, 0);
  }
  // bay divisions
  if ((C.type === 'rib' || C.type === 'groin') && st.shafts !== false) {
    const r = S.inner, alongX = Math.abs(n[1]) > 0.7, cnt = alongX ? C.nx : C.nz, bay = alongX ? C.bx : C.bz;
    const blocked = [...holes.map((h) => [h.x0 - 0.35, h.x1 + 0.35]), ...slotCut(0, C.ys)];
    for (let i = 1; i < cnt; i++) {
      const u = alongX ? (r[0] + i * bay - mid[0]) * n[1] : -(r[1] + i * bay - mid[1]) * n[0];
      if (Math.abs(u) > hl - 0.2) continue;
      g.m(st.trim);
      if (blocked.some(([a, b]) => u > a && u < b)) { if (!holes.some((h) => u > h.x0 - 0.3 && u < h.x1 + 0.3 && h.y1 > C.ys - 0.6)) corbel(g, u, C.ys, 0.4, 0.5, 0.3); continue; }
      if (C.type === 'groin') { g.bmm(u - 0.25, 0, 0, u + 0.25, C.ys, 0.18, 0.03, { skip: 'y' }); g.bmm(u - 0.32, C.ys - 0.2, 0, u + 0.32, C.ys, 0.26, 0.03); }
      else wallShaft(g, u, 0, C.ys, cell.hero ? 0.16 : 0.13, { triple: cell.hero || S.h > 7 });
    }
  }
}

function buildCeiling(W, cell, g) {
  const S = cell.S, st = cell.style, C = cell.ceil, r = S.inner, H = S.h;
  const flat = (mat, y = H) => { g.m(mat).c(st.ceilTint || [1, 1, 1]).ao(0.8); fillPieces(g, S, floorPieces(S, S.ceilHoles), y, false); g.ao(1).c(1); };
  const ceilMat = st.ceil === 'vault' && /plaster/.test(st.wall) ? 'plaster' : st.ceil;
  switch (C.type) {
    case 'none': case 'custom': return;
    case 'rib': case 'groin': {
      for (let i = 0; i < C.nx; i++) for (let j = 0; j < C.nz; j++) {
        const x0 = r[0] + i * C.bx, z0 = r[1] + j * C.bz;
        vaultBay(g, x0, z0, x0 + C.bx, z0 + C.bz, C.ys, C.rise, { web: ceilMat, rib: st.ribMat || st.trim, pointed: C.pointed, tint: st.ceilTint, edges: (i ? 'x' : '') + (j ? 'z' : ''), ribs: C.type === 'rib' || st.groinRibs, tierceron: st.tierceron, ridge: st.ridge, bossMat: st.bossMat, n: cell.hero ? 7 : 4, rw: st.rw });
        if (C.type === 'groin' && !st.groinRibs) { // plain transverse bands
          g.m(st.trim); const f = archFn(C.pointed);
          if (i) g.rib(curve(10, (t) => [x0, C.ys + C.rise * 0.94 * f(t * 2 - 1) + 0.02, z0 + t * C.bz]), 0.45, 0.16, 'beam');
          if (j) g.rib(curve(10, (t) => [x0 + t * C.bx, C.ys + C.rise * 0.94 * f(t * 2 - 1) + 0.02, z0]), 0.45, 0.16, 'beam');
        }
      }
      g.m(st.colMat || st.trim);
      for (const [x, z] of C.cols || []) column(g, x, 0, z, C.colR || 0.3, C.ys, { cluster: C.type === 'rib' && (cell.hero || H > 7), leaves: cell.hero });
      return;
    }
    case 'barrel': barrelVault(g, r[0], r[1], r[2], r[3], C.ys, C.rise, { web: ceilMat, rib: st.ribMat || (st.trim === 'oak' ? 'oak' : st.trim), pointed: C.pointed, caps: false, bay: st.bay || 4, tint: st.ceilTint, axis: C.alongX ? 'x' : 'z' }); return;
    case 'dome': dome(g, 0, 0, S.r + 0.05, C.ys, C.rise, { web: ceilMat, rib: st.ribMat || st.trim, pointed: C.pointed, n: st.ribs || (S.r > 7 ? 12 : 8), ring: cell.hero, tint: st.ceilTint }); return;
    case 'cone': {
      g.m(st.ceil === 'vault' ? 'planks_dark' : st.ceil); g.lathe([[S.r + 0.05, C.ys], [0, H]], { seg: 24, inward: true });
      g.m(st.beams); const n = 16; for (let i = 0; i < n; i++) { const a = (i / n) * TAU; g.bar([Math.cos(a) * S.r, C.ys - 0.1, Math.sin(a) * S.r], [Math.cos(a) * 0.4, H - 0.3, Math.sin(a) * 0.4], 0.18, 0.24); }
      g.torus(0, C.ys + C.rise * 0.4 - 0.2, 0, S.r * 0.6, 0.14, 24, 4); return;
    }
    case 'radial': {
      flat(st.ceil === 'vault' ? 'planks_dark' : st.ceil);
      g.m(st.beams); const n = S.r > 7 ? 12 : 8;
      const holeAt = (x, z) => { const w = S.F.w(x, z); return S.ceilHoles.some((h) => G.sdf(h, w[0], w[1]) < 0.3); };
      for (let i = 0; i < n; i++) { const a = (i / n) * TAU + 0.2; let e = S.r; for (let t = 1; t < S.r; t += 0.4) if (holeAt(Math.cos(a) * t, Math.sin(a) * t)) { e = t - 0.3; break; } if (e > 1.2) g.in(0, H - 0.3, 0, -a, () => g.bmm(0.5, 0, -0.13, e, 0.3, 0.13, 0.02)); }
      g.bcyl(0, H - 0.45, 0, 0.7, 0.45, 0.05, 12, true); g.lathe([[0, -0.4], [0.2, -0.25], [0.3, 0]], { y: H - 0.45, seg: 8 });
      return;
    }
    case 'beams': {
      if (S.ceilHoles.length) {
        flat('planks_dark'); g.m(st.beams);
        const alongX = r[2] - r[0] >= r[3] - r[1], L = alongX ? r[2] - r[0] : r[3] - r[1], n = Math.round(L / 3.5);
        for (let i = 1; i < n; i++) { const a = (alongX ? r[0] : r[1]) + (L * i) / n; let bad = false; for (let t = 0; t <= 1; t += 0.1) { const w = alongX ? S.F.w(a, lerp(r[1], r[3], t)) : S.F.w(lerp(r[0], r[2], t), a); if (S.ceilHoles.some((h) => G.sdf(h, w[0], w[1]) < 0.4)) bad = true; } if (bad) continue; alongX ? g.bmm(a - 0.15, H - 0.35, r[1], a + 0.15, H, r[3], 0.02) : g.bmm(r[0], H - 0.35, a - 0.15, r[2], H, a + 0.15, 0.02); }
        return;
      }
      beamCeiling(g, r[0], r[1], r[2], r[3], H, { mat: st.beams, boards: st.boards || (/plaster/.test(st.wall) ? 'plaster' : 'planks_dark'), bay: st.beamBay, braces: st.braces });
      return;
    }
    case 'coffer': cofferCeiling(g, r[0], r[1], r[2], r[3], H, { mat: st.beams, panel: st.cofferPanel, cell: st.cell }); return;
    case 'roof': {
      const alongX = C.alongX, L = alongX ? r[2] - r[0] : r[3] - r[1], hw = (alongX ? r[3] - r[1] : r[2] - r[0]) / 2;
      g.in((r[0] + r[2]) / 2, 0, (r[1] + r[3]) / 2, alongX ? 0 : Math.PI / 2, () => {
        g.m('planks_grey').c(0.7);
        for (const s of [-1, 1]) g.face([-L / 2, C.ys, s * hw], [L / 2, C.ys, s * hw], [L / 2, H, 0], [-L / 2, H, 0], [0, -0.7, -s * 0.7]);
        g.c(1).m(st.beams);
        const n = Math.max(2, Math.round(L / 3.2));
        for (let i = 0; i <= n; i++) { const x = -L / 2 + 0.2 + ((L - 0.4) * i) / n; for (const s of [-1, 1]) g.bar([x, C.ys - 0.1, s * hw], [x, H - 0.15, 0], 0.2, 0.26); const cy = C.ys + C.rise * 0.55; g.bar([x, cy, -hw * 0.45], [x, cy, hw * 0.45], 0.18, 0.24); g.bar([x, cy, 0], [x, H - 0.1, 0], 0.16, 0.16); }
        for (const s of [-1, 1]) for (const t of [0.3, 0.65]) g.bar([-L / 2, C.ys + C.rise * t - 0.1, s * hw * (1 - t)], [L / 2, C.ys + C.rise * t - 0.1, s * hw * (1 - t)], 0.16, 0.2);
        g.bar([-L / 2, H - 0.2, 0], [L / 2, H - 0.2, 0], 0.2, 0.3);
      });
      return;
    }
    case 'flatbeams': {
      flat(S.underground ? ceilMat : 'planks_dark');
      if (r[2] - r[0] > 2 && r[3] - r[1] > 2) {
        const mat = S.underground ? st.trim : st.beams;
        if (!S.ceilHoles.length) beamCeiling(g, r[0], r[1], r[2], r[3], H, { mat, boards: false, braces: false });
        else {
          // keep joists out of stair openings
          const alongX = r[2] - r[0] >= r[3] - r[1], L = alongX ? r[2] - r[0] : r[3] - r[1], Sp = alongX ? r[3] - r[1] : r[2] - r[0];
          const W2 = (a, c) => (alongX ? [r[0] + a, r[1] + c] : [r[0] + c, r[1] + a]);
          const hit = (a, c) => { const q = W2(a, c), w = S.F.w(q[0], q[1]); return S.ceilHoles.some((h) => G.sdf(h, w[0], w[1]) < 0.25); };
          const run = (fixed, len, across, bw, bd) => {
            const N = Math.ceil(len / 0.25); let s0 = null;
            for (let i = 0; i <= N; i++) {
              const t = (len * i) / N, ok = i < N && !(across ? hit(t + len / N / 2, fixed) : hit(fixed, t + len / N / 2));
              if (ok && s0 === null) s0 = t;
              if (!ok && s0 !== null) { if (t - s0 > 0.5) { const p = across ? W2(s0, fixed - bw / 2) : W2(fixed - bw / 2, s0), q = across ? W2(t, fixed + bw / 2) : W2(fixed + bw / 2, t); g.bx(p[0], H - bd, p[1], q[0], H, q[1], 'Y'); } s0 = null; }
            }
          };
          g.m(mat);
          const n = Math.max(1, Math.round(L / 3.6)), bw = clamp(Sp * 0.035, 0.22, 0.45);
          for (let i = 1; i < n; i++) { g.jit(0.15); run((L * i) / n, Sp, false, bw, bw * 1.25); }
          const m = Math.floor(Sp / 0.9); for (let j = 1; j < m; j++) { g.jit(0.2, 0.85); run((Sp * j) / m, L, true, 0.14, 0.16); }
          g.c(1);
        }
      }
      return;
    }
    default: flat(ceilMat === 'vault' && !S.underground && S.kind !== 'corridor' ? 'plaster' : ceilMat);
  }
}

// ------------------------------------------------------------------ round rooms
function buildRoundWall(W, cell, g, fx, top, portals) {
  const S = cell.S, st = cell.style, R = S.r, F = S.F;
  const holes = [];
  const ang = (p) => { const l = F.l(p[0], p[1]); return Math.atan2(l[1], l[0]); };
  for (const P of portals) {
    const spec = doorSpec(W, P), a = ang(P.p), y0 = (P.y ?? S.y) - S.y;
    let w = Math.min(spec.w, R * 1.2), pts = spec.pts;
    if (w < spec.w - 0.01 || spec.shape === 'open') pts = opening(spec.shape === 'open' ? 'segmental' : spec.shape === 'hoop' ? 'round' : spec.shape, w, spec.h, 6, 1);
    holes.push({ a, x0: -w / 2, x1: w / 2, y0, y1: y0 + spec.h, pts: shift(pts, 0, y0), P, spec, door: true, u: 0, w });
  }
  for (const w of cell.windows) { const h = winHole(cell, w, 0, R); h.a = ang(w.p); if (h.y1 > top - 0.1 && cell.ceil.type !== 'radial') squash(h, top - 0.1); holes.push(h); }
  for (const h of holes) if (h.door && h.y1 > top - 0.05) squash(h, top - 0.05);
  holes.sort((p, q) => p.a - q.a);
  // each opening sits on a flat chord; curved strips fill between
  const kept = [];
  for (const h of holes) { h.half = Math.asin(Math.min(0.95, (h.w / 2 + 0.02) / R)); const prev = kept[kept.length - 1]; if (prev && h.a - h.half < prev.a + prev.half) { if (h.door && !prev.door) kept.pop(); else continue; } kept.push(h); }
  if (kept.length > 1 && kept[0].a + TAU - kept[0].half < kept[kept.length - 1].a + kept[kept.length - 1].half) { if (kept[0].door) kept.pop(); else kept.shift(); }
  const strip = (a0, a1) => {
    const n = Math.max(1, Math.ceil(((a1 - a0) * R) / 1.0)); if (a1 - a0 < 1e-3) return;
    const rows = [0, 0.8, Math.max(1, top - 0.8), top], base = g.vcount;
    for (let j = 0; j < 4; j++) for (let i = 0; i <= n; i++) { const a = lerp(a0, a1, i / n), c = Math.cos(a), s = Math.sin(a); g.ao(j === 0 ? 0.65 : j === 3 ? 0.8 : 1); g.vertex(c * R, rows[j], s * R, -c, 0, -s, a * R, rows[j]); }
    g.ao(1);
    for (let j = 0; j < 3; j++) for (let i = 0; i < n; i++) { const k = base + j * (n + 1) + i; g.quadIdx(k, k + 1, k + n + 2, k + n + 1); }
  };
  g.m(st.wall).c(st.tint);
  if (!kept.length) strip(0, TAU);
  kept.forEach((h, i) => { const nx = kept[(i + 1) % kept.length]; strip(h.a + h.half, nx.a - nx.half + (i === kept.length - 1 ? TAU : 0)); });
  for (const h of kept) {
    const cd = R * Math.cos(h.half), hw = R * Math.sin(h.half), c = Math.cos(h.a), s = Math.sin(h.a);
    g.push(frameM(c * cd, 0, s * cd, -c, -s));
    g.m(st.wall).c(st.tint);
    wallPanel(g, -hw, hw, 0, top, [h], null);
    // filler above/below between chord and circle is hidden by floor/ceiling overlap; add skirts
    g.face([-hw, 0.001, 0], [hw, 0.001, 0], [hw, 0.001, -(R - cd) - 0.05], [-hw, 0.001, -(R - cd) - 0.05], [0, 1, 0]);
    g.c(1);
    if (h.door) dressDoor(W, cell, g, { ...h }, hw + 0.3); else dressWindow(W, cell, g, fx, h);
    g.pop();
  }
  const ring = (y, prof, d, hh, gaps) => {
    const arcs = []; if (!gaps || !kept.length) arcs.push([0, TAU]); else kept.forEach((h, i) => { const nx = kept[(i + 1) % kept.length]; arcs.push([h.a + h.half + 0.25 / R, nx.a - nx.half - 0.25 / R + (i === kept.length - 1 ? TAU : 0)]); });
    for (const [a0, a1] of arcs) { if (a1 - a0 < 0.05) continue; const n = Math.max(2, Math.ceil(((a1 - a0) * R) / 0.8)); g.sweep(curve(n, (t) => { const a = lerp(a1, a0, t); return [Math.cos(a) * R, y, Math.sin(a) * R]; }), scaleProf(prof, d, hh), { up: [0, 1, 0], center: [-d, hh / 2] }); }
  };
  // sweep side = cross(t, up). Travelling with decreasing angle: t = (sin a, 0, -cos a); side = cross(t, Y) = (cos a, 0, sin a) -> outward. Reverse.
  const ringIn = (y, prof, d, hh, test) => {
    const cuts = kept.filter(test);
    const arcs = cuts.length ? cuts.map((h, i) => { const nx = cuts[(i + 1) % cuts.length]; return [h.a + h.half + 0.2 / R, nx.a - nx.half - 0.2 / R + (i === cuts.length - 1 ? TAU : 0)]; }) : [[0, TAU]];
    for (const [a0, a1] of arcs) { if (a1 - a0 < 0.05) continue; const n = Math.max(2, Math.ceil(((a1 - a0) * R) / 0.9)); g.sweep(curve(n, (t) => { const a = lerp(a0, a1, t); return [Math.cos(a) * (R + 0.01), y, Math.sin(a) * (R + 0.01)]; }), scaleProf(prof, d, hh), { up: [0, 1, 0], center: [-d, hh / 2] }); }
  };
  void ring;
  if (st.plinth) { g.m(st.trim); ringIn(0, 'plinth', 0.1, 0.35, (h) => h.y0 < 0.4); }
  if (st.cornice) { g.m(st.trim); ringIn(top - 0.3, 'cornice', 0.2, 0.3, (h) => h.y1 > top - 0.5); }
}

// ------------------------------------------------------------------ passages
function buildPassage(W, cell, g) {
  const S = cell.S, st = cell.style, F = S.F, H = S.h;
  g.m(st.ceil === 'vault' ? (S.underground ? st.wall : 'vault') : st.ceil).ao(0.75); fillPieces(g, S, S.pieces, H, false); g.ao(1);
  const others = W.L.index.query([S.bb[0] - 0.5, S.bb[1] - 0.5, S.bb[2] + 0.5, S.bb[3] + 0.5], S.y + 0.5, S.y + 2).filter((o) => o !== S && o.kind === 'passage');
  for (const e of S.edges) {
    const cuts = [];
    for (const P of S.portals) {
      const sp = portalSpan(P, e); if (!sp) continue;
      // only edges that actually border the opening (not the little jogs at a nearby bend)
      const mx = (e.a[0] + e.b[0]) / 2, mz = (e.a[1] + e.b[1]) / 2, O = P.other;
      if (O?.dist && !P.end && O.dist(mx, mz) > 0.3 && O.dist(e.a[0], e.a[1]) > 0.3 && O.dist(e.b[0], e.b[1]) > 0.3) continue;
      cuts.push(sp);
    }
    // open where the edge borders a host or another passage
    const N = Math.max(1, Math.ceil(e.len / 0.4));
    for (let i = 0; i < N; i++) {
      const t = ((i + 0.5) / N) * e.len, x = e.a[0] + e.d[0] * t - e.n[0] * 0.12, z = e.a[1] + e.d[1] * t - e.n[1] * 0.12;
      if (S.portals.some((P) => P.other && P.other.has && P.other.has(x, z)) || others.some((o) => o.has(x, z))) cuts.push([(i / N) * e.len, ((i + 1) / N) * e.len]);
    }
    for (const [t0, t1] of cutIntervals(e.len, cuts)) {
      const a = F.l(e.a[0] + e.d[0] * t0, e.a[1] + e.d[1] * t0), b = F.l(e.a[0] + e.d[0] * t1, e.a[1] + e.d[1] * t1), n = F.ld(e.n[0], e.n[1]);
      g.m(st.wall).c(st.tint);
      const k = g.vcount; g.face([a[0], 0, a[1]], [b[0], 0, b[1]], [b[0], H, b[1]], [a[0], H, a[1]], [n[0], 0, n[1]], [[t0, 0], [t1, 0], [t1, H], [t0, H]]);
      g.vao(k, 0.7); g.vao(k + 1, 0.7); g.vao(k + 2, 0.8); g.vao(k + 3, 0.8); g.c(1);
      if (S.exposed) { // outer skin for links that cross open air
        const o = 0.4, L0 = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, ux = (b[0] - a[0]) / L0, uz = (b[1] - a[1]) / L0;
        const e0 = t0 < 0.01 ? o : 0, e1 = t1 > e.len - 0.01 ? o : 0;
        const A = [a[0] - n[0] * o - ux * e0, a[1] - n[1] * o - uz * e0], B = [b[0] - n[0] * o + ux * e1, b[1] - n[1] * o + uz * e1];
        g.m('stone'); g.face([A[0], -0.5, A[1]], [B[0], -0.5, B[1]], [B[0], H + 0.4, B[1]], [A[0], H + 0.4, A[1]], [-n[0], 0, -n[1]]);
      }
    }
  }
  if (S.exposed) { g.m('stone'); const ps = S.pieces.map((p) => G.expand(p, 0.4)); fillPieces(g, S, ps, H + 0.4, true); fillPieces(g, S, ps, -0.5, false); }
  const fl = S.link?.facade && S.openEnd && W_CASTLE.on ? S.link : null;
  let lining = 0;
  if (fl) {
    // arched lining just inside the castle's own reveal, so that leaf, floor and walls meet cleanly
    const spec = facadeSpec(fl), { p, dir } = fl.facade, a = S.path[S.path.length - 2], b = S.path[S.path.length - 1];
    lining = Math.min(spec.back + 0.1, Math.hypot(b[0] - a[0], b[1] - a[1]));
    const q = F.l(p[0], p[1]), n = F.ld(-dir[0], -dir[1]); // +Z points indoors
    const inner = spec.pts.map(([x, y]) => [x * ((spec.w - 0.16) / spec.w), y * ((spec.h - 0.06) / spec.h)]);
    g.push(frameM(q[0], 0, q[1], n[0], n[1]));
    g.m(st.surround || st.trim);
    g.reveal(inner, lining, 0.42, { aoIn: 0.9 });
    const X = Math.max(S.width, spec.w) / 2 + 0.3;
    g.wallHole(-X, X, 0, Math.max(H, spec.h) + 0.1, inner, lining);
    g.wallHole(-X, X, 0, Math.max(H, spec.h) + 0.1, inner, 0.42, { dir: -1 });
    g.m(st.floor === 'none' ? 'flags' : st.floor); g.hrect(-spec.w / 2, 0.3, spec.w / 2, lining + 0.3, 0.02);
    g.vrect(-spec.w / 2, 0, spec.w / 2, 0.02, lining + 0.3);
    g.pop();
  }
  // coving and transverse ribs along straight runs give the box a vaulted feel
  const path = S.path.map((p) => F.l(p[0], p[1])), hw = S.width / 2;
  for (let i = 0; i < path.length - 1; i++) {
    const a = path[i], b = path[i + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 1.5) continue;
    const yaw = Math.atan2(b[0] - a[0], b[1] - a[1]);
    g.in(a[0], 0, a[1], yaw, () => {
      const inside = (x, z) => { const c = Math.cos(yaw), s = Math.sin(yaw), w = F.w(a[0] + x * c + z * s, a[1] - x * s + z * c); return S.dist(w[0], w[1]); };
      const z0 = i ? hw : 0.3, z1 = L - (i < path.length - 2 ? hw : Math.max(0.3, lining)); if (z1 - z0 < 0.8) return;
      const cove = Math.min(0.7, hw * 0.6);
      for (const s of [-1, 1]) {
        if (inside(s * (hw + 0.2), (z0 + z1) / 2) < 0 || inside(s * (hw - 0.1), (z0 + z1) / 2) > 0) continue;
        g.m(st.wall).c(st.tint);
        g.surf(4, 1, (u, v) => { const t = u * Math.PI / 2; return [s * (hw - cove + Math.cos(t) * cove), H - cove + Math.sin(t) * cove, lerp(z0, z1, v)]; }, { facing: [-s, -1, 0] });
        g.c(1);
      }
      g.m(st.trim);
      const n = Math.floor((z1 - z0) / 3);
      for (let k = 0; k < n; k++) { const z = z0 + ((k + 0.5) / n) * (z1 - z0); if (inside(hw + 0.2, z) < 0 || inside(-hw - 0.2, z) < 0) continue; g.sweep([[-hw + 0.02, 0, z], [-hw + 0.02, H - cove, z], ...curve(6, (t) => [-Math.cos(t * Math.PI) * (hw - 0.02) , H - cove + Math.sin(t * Math.PI) * (cove - 0.03), z]).slice(1, -1), [hw - 0.02, H - cove, z], [hw - 0.02, 0, z]], [[-0.15, -0.1], [0.15, -0.1], [0.12, 0.1], [-0.12, 0.1]], { closed: true, side: [0, 0, 1] }); }
    });
  }
}
