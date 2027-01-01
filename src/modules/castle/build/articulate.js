// Breaks up the regular window grids of generic facades with framing, applied masses and per-bay dressing.
// Nothing here covers a plan window: masses sit in the gaps between columns or frame them.
import { clamp, hash, lerp } from '../core/geo.js';
import * as K from '../kit/parts.js';
import * as L from './kitlib.js';
import { opening, PROF } from '../kit/arch.js';
import * as W from './walls.js';
import { BURY } from './found.js';
import { gableRoof } from './roofs.js';
import { composeOrders } from './orders.js';

/** Window columns of a facade: [{u, hw, holes}] sorted by u. */
export function columns(F) {
  const hs = F.holes.filter((h) => h.win).sort((a, b) => a.x - b.x), cols = [];
  for (const h of hs) {
    const c = cols[cols.length - 1];
    if (c && h.x - c.u < 2.2) { c.holes.push(h); c.l = Math.min(c.l, h.x - h.op.w / 2); c.r = Math.max(c.r, h.x + h.op.w / 2); }
    else cols.push({ u: h.x, l: h.x - h.op.w / 2, r: h.x + h.op.w / 2, holes: [h] });
  }
  for (const c of cols) { c.u = (c.l + c.r) / 2; c.hw = (c.r - c.l) / 2; c.holes.sort((a, b) => a.y - b.y); }
  return cols;
}
/** Clear intervals between columns over [y0,y1]. */
export function intervals(F, y0, y1, minW = 1.5) {
  const hs = F.holes.filter((h) => h.y < y1 && h.y + h.op.h > y0).map((h) => [h.x - h.op.w / 2 - (h.door ? 1.5 : 0.45), h.x + h.op.w / 2 + (h.door ? 1.5 : 0.45)]).sort((a, b) => a[0] - b[0]);
  const out = []; let x = F.round ? (hs.length ? hs[hs.length - 1][1] - F.len : 0) : 0.8;
  for (const h of hs) { if (h[0] - x >= minW) out.push([x, h[0]]); x = Math.max(x, h[1]); }
  if (!F.round && F.len - 0.8 - x >= minW) out.push([x, F.len - 0.8]);
  return out;
}

export function defineDress(C) {
  // pediment / gablet over a window head, 2.4 m wide
  C.def('head_ped', (g) => {
    g.mat('$trim'); g.slab([[-1.3, 0], [1.3, 0], [0, 0.95]], -0.2, 0.22);
    if (g.lod < 2) { g.mould(-1.4, 1.4, [[-0.2, -0.14, 0.6], [0.3, -0.06], [0.3, 0.04], [-0.2, 0.06]]); g.sweep([[-1.35, 0], [0, 1.0], [1.35, 0]], [[-0.1, 0.2], [-0.05, 0.32], [0.08, 0.3], [0.1, -0.2]]); }
    if (g.lod === 0) { g.ao(0.7).triangle([-0.8, 0.14, 0.225], [0.8, 0.14, 0.225], [0, 0.72, 0.225]); g.ao(1); g.ball(0, 1.15, 0.05, 0.13, 6); }
  }, { dist: [40, 130, 450], shadow: false });
  C.def('head_seg', (g) => { // segmental pediment
    g.mat('$trim'); const p = []; for (let i = 0; i <= 8; i++) { const a = Math.PI * (1 - i / 8); p.push([Math.cos(a) * 1.3, Math.sin(a) * 0.6]); }
    g.slab(p, -0.2, 0.2);
    if (g.lod < 2) { g.sweep(p, [[-0.08, 0.18], [0, 0.3], [0.1, -0.2]]); g.box(-1.4, -0.12, -0.2, 1.4, 0.03, 0.3, 'z'); }
  }, { dist: [40, 130], shadow: false });
  C.def('head_gab', (g) => { // crocketed gablet
    g.mat('$trim');
    g.ao(0.8).fill([[-1.2, -0.6], [1.2, -0.6], [0, 1.5]], 0.01); g.ao(1);
    for (const s of [-1, 1]) { const a = [s * 1.25, -0.5], b = [0, 1.6]; g.sweep(s < 0 ? [a, b] : [b, a], [[-0.08, -0.2, 0.7], [-0.08, 0.16], [0.04, 0.22], [0.12, -0.2]]); if (g.lod === 0) K.crocketRun(g, [a[0], a[1] + 0.2, 0.12], [s * 0.2, 1.4, 0.12], [s, 0, 0.5], 0.5, 0.18); }
    if (g.lod < 2) g.cone(0, 1.5, 0.1, 0.14, 0.7, 5);
  }, { dist: [40, 140], shadow: false });
  C.def('head_cor', (g) => { // bracketed cornice
    g.mat('$trim'); g.mould(-1.4, 1.4, PROF.cornice(0.45, 0.3, Math.min(g.lod, 1), -0.2));
    g.box(-1.25, -0.1, -0.2, 1.25, 0.1, 0.08, 'z');
    for (const s of [-1, 1]) g.taper(s * 1.2, 0.08, -0.7, 0.1, 0.14, 0.1, 0.2, 0.4, 0.05, 0, '');
  }, { dist: [40, 130], shadow: false });
  // shutters folded back either side of a 2 m opening
  C.def('shutters', (g) => {
    for (const s of [-1, 1]) {
      const x0 = s * 1.35, x1 = s * 2.3;
      g.mat('oak').tint(0.8, 0.85, 0.85).box(Math.min(x0, x1), 0, 0.03, Math.max(x0, x1), 2.6, 0.09, 'z'); g.tint(1);
      if (g.lod === 0) { g.mat('iron'); for (const y of [0.4, 2.2]) g.box(Math.min(x0, x0 + s * 0.7), y, 0.09, Math.max(x0, x0 + s * 0.7), y + 0.06, 0.11, 'z'); }
    }
  }, { dist: [40, 120], shadow: false });
  // iron balconette under a window
  C.def('balcony', (g) => {
    g.mat('$trim').box(-1.6, -0.3, -0.2, 1.6, -0.05, 1.0, 'z');
    for (const s of [-1.1, 0, 1.1]) { g.at(s, -0.3, 0); K.corbel(g, 0.3, 0.9, 0.9, 2); g.pop(); }
    K.railing(g, -1.55, 1.55, -0.05, 0.95, 1.0, { ornate: true });
    for (const s of [-1, 1]) { g.at(s * 1.55, 0, 0.95, (s * Math.PI) / 2); K.railing(g, s > 0 ? 0 : -0.95, s > 0 ? 0.95 : 0, -0.05, 0, 1.0); g.pop(); }
  }, { dist: [40, 140], shadowDist: 50 });
  // apron panel below a sill
  C.def('apron', (g) => {
    g.mat('$trim'); g.ao(0.75).rect(-1.0, -1.1, 1.0, -0.3, 0.01); g.ao(1);
    g.box(-1.1, -1.2, -0.1, 1.1, -1.1, 0.08, 'z'); for (const s of [-1, 1]) g.box(s * 1.05 - 0.06, -1.1, -0.1, s * 1.05 + 0.06, -0.25, 0.08, 'z');
    if (g.lod === 0) g.slab([[0, -1.0], [0.5, -0.7], [0, -0.4], [-0.5, -0.7]], 0, 0.07);
  }, { dist: [40, 110], shadow: false });
}

/** A forebuilding: a shallow projecting bay framing one window column, crowned by its own gable. */
export function forebay(C, B, F, col, y0, o = {}) {
  const g = C.g, st = B.st, top = B.b.topY, hw = o.hw, d = o.d ?? 0.7, wall = o.wall || st.wall, H = top - y0 + (o.up ?? 1.5);
  const holes = col.holes.filter((h) => h.y > y0 && h.y < top).map((h) => {
    const w = h.op.w + (h.P.t.surround === 'scots' ? 1.0 : 0.7), hh = h.op.h + 0.7;
    const kind = h.op.round ? 'round' : h.P.t.kind === 'flat' ? 'flat' : st.id === 'perpendicular' ? 'tudor' : h.op.kind;
    return { x: h.x - col.u, y: h.y - y0 - 0.3, op: opening(kind, w, hh, g.L(6, 3, 2), { maxRise: hh * 0.4 }) };
  });
  // drop overlapping frames
  const hs = holes;
  if (hs.some((h, i) => h.y < 0.1 || h.y + h.op.h > H - 0.2 || (hs[i + 1] && hs[i + 1].y < h.y + h.op.h + 0.1))) return false;
  F.at(g, col.u, y0, d);
  g.mat(wall); K.wallWithHoles(g, -hw, 0, hw, H, hs);
  g.quad([hw, 0, 0], [hw, 0, -d - 0.1], [hw, H, -d - 0.1], [hw, H, 0]); g.quad([-hw, 0, -d - 0.1], [-hw, 0, 0], [-hw, H, 0], [-hw, H, -d - 0.1]);
  for (const h of hs) {
    g.at(h.x, h.y, 0); g.mat(st.trim);
    g.sweep(h.op.path, g.lod ? [[0, -d, 0.6], [0.12, 0.03]] : [[0, -d, 0.55], [0, -0.15, 0.75], [0.1, 0.02], [0.24, 0.05], [0.28, 0]]);
    g.ao(0.8).floor(-h.op.w / 2, -d, h.op.w / 2, 0, 0); g.ao(1);
    if (g.lod < 2) g.box(-h.op.w / 2 - 0.3, -0.2, -0.1, h.op.w / 2 + 0.3, 0, 0.14, 'z');
    g.pop();
  }
  const run = [[-hw, -d], [-hw, 0], [hw, 0], [hw, -d]];
  if (o.ground) {
    g.mat(wall === 'harl' ? 'rubble' : wall).box(-hw, -BURY, -d - 0.1, hw, 0, 0, 'zyY');
    g.mat(st.trim).run(run, PROF.plinth(-2, 0.6, 0.25, g.lod));
    C.solid(-hw, -2, -d, hw, 6, 0);
  } else {
    g.at(0, 0, -d); g.mat(st.trim); K.corbelFoot(g, hw * 2, d, 1.6, { taper: 0.7 }); g.pop();
  }
  g.mat(st.trim);
  if (g.lod < 2) for (const h of hs.slice(1)) g.run(run, PROF.string(h.y - 0.7, 0.14, 1));
  g.run(run, PROF.string(H - 0.2, 0.2, g.lod));
  // quoin strips
  if (g.lod === 0 && st.quoins) for (let y = 0.8, i = 0; y < H - 0.8; y += 0.5, i++) for (const s of [-1, 1]) { const l = i % 2 ? 0.4 : 0.7; g.box(s * hw - (s > 0 ? l : 0.03), y, -0.4, s * hw + (s > 0 ? 0.03 : l), y + 0.48, 0.03, 'z'); }
  const gh = hw * 2 * (o.pitch ?? 0.7), depth = d + (o.reach ?? 8);
  g.at(0, H, -depth / 2, Math.PI / 2);
  gableRoof(C, { len: depth, span: hw * 2, h: gh, mat: o.roof || st.roof, wall, trim: st.trim, gable: o.chimney || st.gable === 'crow' ? 'crow' : st.gable === 'plain' ? 'coped' : st.gable, eave: 0.3, ends: [true, false], kick: 0 });
  g.pop();
  if (st.pinnacle) for (const s of [-1, 1]) L.pin(C, s * hw, H, -0.2, 4.5, st.pinnacle);
  if (o.chimney) L.chimneyAt(C, 0, H + gh - 1, -0.4, 3.5, 'stack', { shallow: true });
  else L.xlight(C, st.gothic ? 'xwin' : 'xwin_o', 0, H + gh * 0.15, 0.12, { s: clamp(Math.min(hw / 3, (gh * 0.5) / (st.gothic ? 2.2 : 1.3)), 0.6, 1.1), lit: 0.8 });
  g.pop();
  F.take(col.u - hw - 0.3, y0 - 2, col.u + hw + 0.3, top + 10);
  return true;
}

/** Compose secondary structure for one long facade of a range. Returns occupied [u0,u1] strips. */
export function composeFacade(C, B, F, o, helpers) {
  const g = C.g, b = B.b, st = B.st, top = b.topY, y0 = B.skirtTop, strips = (o.pre || []).slice(), pre = strips.length;
  const cols = columns(F), seed = F.uoff + 0.37;
  const taken = (a, c, m = 6) => strips.some((s) => a < s[1] + m && c > s[0] - m);
  const clearFront = (u, w, d, ya, yb) => {
    if (u - w / 2 < 1.5 || u + w / 2 > F.len - 1.5) return false;
    if (!F.exposedRect(u - w / 2, ya, u + w / 2, yb)) return false;
    if (pre && F.used.some((q) => q[0] < u + w / 2 && q[2] > u - w / 2 && q[1] < yb && q[3] > ya)) return false;
    for (const k of [-0.5, 0, 0.5]) { const p = F.P(u + k * w, 0, d + 0.5); if (C.site.kept(p[0], p[2], 0.5, ya, yb) || C.site.blocked(p[0], p[2], 0.8, ya, yb, b, false)) return false; if (C.site.coversWindow(p[0], p[2], 0.8, ya, yb, { reach: 3, pad: 0, only: (q) => q.seeThrough && q.building !== b.id })) return false; }
    return true;
  };
  if (!o.pre) composeOrders(C, B, F, cols, o, strips);
  // 1. forebays around selected columns
  const want = Math.max(1, (F.len > 80 ? 3 : F.len > 50 ? 2 : F.len > 26 ? 1 : 0) - strips.length);
  const order = cols.map((c, i) => [hash(seed, i, 1), i]).sort((a, c) => a[0] - c[0]);
  let made = 0;
  for (const [r, i] of order) {
    if (made >= want) break;
    const c = cols[i]; if (c.holes.length < 2) continue;
    const gl = i ? c.l - cols[i - 1].r : c.l, gr = i < cols.length - 1 ? cols[i + 1].l - c.r : F.len - c.r;
    const hw = Math.min(c.hw + 1.5, c.hw + Math.min(gl, gr) * 0.5 - 0.2, 3.6);
    if (hw < c.hw + 0.8 || taken(c.u - hw, c.u + hw, 10)) continue;
    const storeys = 2 + Math.floor(hash(seed, i, 2) * 3);
    const opts = [[top - 6 * storeys, false], [top - 12, false]];
    if (F.gnd(c.u) > y0 - 3) opts[hash(seed, i, 3) < 0.5 ? 'unshift' : 'push']([y0, true]);
    for (const [ya, ground] of opts) {
      if (F.holes.some((h) => !c.holes.includes(h) && Math.abs(h.x - c.u) < hw + h.op.w / 2 + 0.6 && h.y + h.op.h > ya - 2)) continue;
      if (!clearFront(c.u, hw * 2, 0.8, ya - (ground ? 0 : 2), top + 4)) continue;
      if (forebay(C, B, F, c, ya, { hw, ground, d: 0.9, reach: o.reach, up: o.up, wall: r < 0.35 && o.alt ? o.alt : st.wall, chimney: r > 0.6 })) { strips.push([c.u - hw - 0.5, c.u + hw + 0.5]); made++; break; }
    }
  }
  // 2. chimney breasts and cross gables in the wider gaps
  const gaps = intervals(F, top - 14, top, 3.0).map((q, i) => [hash(seed, i, 7), q]).sort((a, c) => a[0] - c[0]);
  let nb = 0; const wantB = (made ? 1 : 2) + (F.len > 70 ? 1 : 0);
  for (const [r, [a, c]] of gaps) {
    if (nb >= wantB) break;
    const gw = c - a, u = (a + c) / 2;
    if (gw > 8) {
      const w = Math.min(gw - 1.5, 7.5), ya = top - 6 * (1 + Math.floor(r * 2));
      if (!taken(u - w / 2, u + w / 2) && W.frontFree(C, B, F, u, w, 1.8, ya - 3, top, { pad: 0.2 }) && clearFront(u, w, 1.8, ya - 3, top + 4)) {
        helpers.crossGable(C, B, F, u, w, ya, { reach: o.reach, up: o.up, wall: r < 0.3 && o.alt ? o.alt : st.wall }); strips.push([u - w / 2 - 1, u + w / 2 + 1]); nb++; continue;
      }
    }
    const w = Math.min(3.2, gw - 0.3), uu = gw > 6 ? a + w / 2 + 0.5 : u;
    if (w < 2.2 || taken(uu - w / 2, uu + w / 2, 4)) continue;
    const full = W.frontFree(C, B, F, uu, w, 1.2, y0, top, { pad: 0.05 }) && F.gnd(uu) > y0 - 4;
    if (full) { helpers.breast(C, B, F, uu, y0, { ground: true, up: o.up2, w }); }
    else if (W.frontFree(C, B, F, uu, w, 1.2, top - 14, top, { pad: 0.05 })) helpers.breast(C, B, F, uu, top - 12, { up: o.up2, w });
    else continue;
    strips.push([uu - w / 2 - 0.8, uu + w / 2 + 0.8]); nb++;
  }
  // 3. oriels in empty cells of the grid
  if (o.oriel) {
    let done = false;
    for (const [, i] of order.slice().reverse()) {
      const c = cols[i]; if (done || taken(c.u - 2, c.u + 2, 2)) continue;
      for (const fl of b.floors.slice(1, -1)) {
        const ya = fl.y + 0.6; if (ya + 7 > top || hash(seed, i, fl.y) > 0.6) continue;
        if (W.frontFree(C, B, F, c.u, 4, 1.6, ya - 2, ya + 6.5, { pad: 0.2 })) { helpers.oriel(C, B, F, c.u, ya); done = true; break; }
      }
    }
  }
  return strips.slice(pre);
}

/** Per-window and per-cell dressing. */
export function dressFacade(C, B, F, o = {}) {
  const g = C.g, b = B.b, st = B.st, cols = columns(F), seed = F.uoff;
  const mode = Math.floor(hash(seed, 31) * 3); // 0 by column, 1 by floor, 2 scattered
  const head = st.scots ? (hash(seed, 32) < 0.5 ? 'head_ped' : 'head_seg') : st.gothic ? (st.id === 'perpendicular' ? 'head_cor' : 'head_gab') : 'head_cor';
  const floors = b.floors.map((f) => f.y).filter((y) => y >= B.skirtTop - 1 && y < b.topY - 3);
  const pickFloor = floors[Math.floor(hash(seed, 33) * floors.length)] ?? b.baseY;
  cols.forEach((c, i) => {
    const cr = hash(seed, i, 34);
    for (const h of c.holes) {
      const w = h.win, hw = h.op.w / 2, ty = h.y + h.op.h, r = hash(seed, h.x, h.y);
      if (h.op.round || w.hero || h.P.t.gablet) continue;
      if (F.used.some((q) => Math.abs(F.du((q[0] + q[2]) / 2, h.x)) < (q[2] - q[0]) / 2 && q[1] < ty && q[3] > h.y)) continue;
      const on = mode === 0 ? cr < 0.45 : mode === 1 ? Math.abs(h.y - pickFloor - 1.2) < 2.5 : r < 0.3;
      const flat = h.P.t.kind === 'flat';
      if (on && C.rec) {
        const k = flat ? (head === 'head_gab' ? 'head_cor' : head) : head === 'head_ped' || head === 'head_seg' ? 'head_gab' : head;
        const lift = k === 'head_gab' ? 0.1 : 0.55, need = k === 'head_gab' ? 1.9 : 1.6;
        if (ty + need < b.topY - 0.8 && F.clear(h.x - hw, ty + 0.5, h.x + hw, ty + need, 0.05)) {
          F.at(g, h.x, ty + lift, 0); C.put(k, 0, 0, 0, { s: [(h.op.w + 0.5) / 2.4, clamp(h.op.w / 2.2, 0.8, 1.3), 1] }); g.pop();
        }
      }
      if (!C.rec) continue;
      if (flat && !w.seeThrough && r > 0.72) {
        // shutters need clear wall either side
        if (F.clear(h.x - hw - 1.5, h.y, h.x - hw - 0.5, ty, 0.05) && F.clear(h.x + hw + 0.5, h.y, h.x + hw + 1.5, ty, 0.05)) { F.at(g, h.x, w.sill, 0); C.put('shutters', 0, 0, 0, { s: [(w.width / 2 + 0.55) / 1.35, w.height / 2.6, 1] }); g.pop(); }
      } else if (r > 0.93 && h.y > b.baseY + 5 && !w.seeThrough && w.width > 1.4 && F.clear(h.x - 1.6, h.y - 1.5, h.x + 1.6, h.y - 0.5, 0.05)) {
        const p = F.P(h.x, h.y, 1.2); if (!C.site.blocked(p[0], p[2], 1.5, h.y - 1, h.y + 2, b)) { F.at(g, h.x, w.sill - 0.1, 0); C.put('balcony', 0, 0, 0); g.pop(); }
      } else if ((st.id === 'perpendicular' || st.id === 'baronial' || cr > 0.8) && r < 0.6 && F.clear(h.x - 1, h.y - 1.6, h.x + 1, h.y - 0.5, 0.05) && h.y - 1.6 > F.gnd(h.x)) {
        F.at(g, h.x, h.y - 0.1, 0); C.put('apron', 0, 0, 0, { s: [clamp(h.op.w / 2.2, 0.7, 1.4), 1, 1] }); g.pop();
      }
    }
    // empty cells of the grid: blocked windows, small lights, niches
    if (C.rec && c.holes.length >= 2 && !F.round) for (const fy of floors) {
      if (c.holes.some((h) => h.y < fy + 5 && h.y + h.op.h > fy)) continue;
      const y = fy + 1.3, r = hash(seed, i, fy);
      if (r > 0.4 || y < F.gnd(c.u) + 0.8 || !F.clear(c.u - 1.2, y - 0.3, c.u + 1.2, y + 3.6, 0.3) || !F.exposedRect(c.u - 1.5, y, c.u + 1.5, y + 4)) continue;
      const p = F.P(c.u, y, 1.5); if (C.site.blocked(p[0], p[2], 1, y, y + 4, b)) continue;
      F.at(g, c.u, y, 0);
      if (r < 0.14) C.put(st.gothic ? 'blocked_g' : st.scots ? 'blocked_f' : 'blocked', 0, 0, 0);
      else if (r < 0.28) L.xlight(C, r < 0.22 ? L.pairFor(st) : 'xwin_o', 0, 0.8, 0, { s: 1.0 });
      else if (r < 0.33 && st.ornament >= 0.5 && L.hasSculpt()) L.nicheAt(C, 0, 0.3, 0, 0.9);
      else if (st.gothic || st.id === 'romanesque') C.put(st.gothic ? 'blind' : 'blind_r', 0, 0, 0, { s: [1, 0.9, 1] });
      else L.xlight(C, 'slit', 0, 0.6, 0, { s: 1.2 });
      g.pop(); F.take(c.u - 1.2, y - 0.3, c.u + 1.2, y + 3.6);
    }
  });
  // pilaster strips between columns on unbuttressed facades
  if (!F.round && o.strips && F.len > 16) {
    const iv = intervals(F, B.skirtTop, b.topY, 1.6);
    iv.forEach(([a, c], i) => {
      const u = (a + c) / 2; if (c - a > 9 || hash(seed, i, 40) > 0.4) return;
      const ya = Math.max(B.skirtTop, F.foot(u)), yb = b.topY - 1.5;
      if (yb - ya < 8 || !F.clear(u - 0.5, ya, u + 0.5, yb, 0.1) || !F.exposedRect(u - 0.5, ya, u + 0.5, yb)) return;
      F.at(g, u, ya, 0);
      g.mat(st.wall === 'harl' ? 'rubble' : o.mat || st.wall).box(-0.55, 0, -0.1, 0.55, yb - ya, 0.28, 'zyY');
      g.mat(st.trim).taper(0, 0.1, yb - ya, yb - ya + 0.5, 1.1, 0.4, 1.1, 0.05, -0.17, 0, '');
      g.pop(); F.take(u - 0.6, ya, u + 0.6, yb);
    });
  }
}
