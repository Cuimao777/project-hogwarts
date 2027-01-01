// Large-scale facade orders: projecting screens that gather several storeys of windows into tall
// recessed arches, and corbelled galleries that cut across the grid. No plan window is covered.
import { clamp, hash, lerp } from '../core/geo.js';
import * as K from '../kit/parts.js';
import * as L from './kitlib.js';
import { opening, PROF, hoodProfile } from '../kit/arch.js';
import * as W from './walls.js';
import { BURY } from './found.js';
import { gableRoof } from './roofs.js';

/** Buttress lines placed in the real gaps between window columns. */
export function gapLines(F, spacing = 7.5, margin = 3) {
  if (F.round) return [];
  const hs = F.holes.filter((h) => h.win).map((h) => [h.x - h.op.w / 2, h.x + h.op.w / 2]).sort((a, b) => a[0] - b[0]);
  if (hs.length < 3) return W.bayLines(F, spacing, margin);
  const cols = [hs[0].slice()];
  for (const h of hs.slice(1)) { const c = cols[cols.length - 1]; if (h[0] < c[1] + 0.8) c[1] = Math.max(c[1], h[1]); else cols.push(h.slice()); }
  if (cols.length < 2) return W.bayLines(F, spacing, margin);
  const out = [], fill = (a, b) => { const n = Math.max(1, Math.round((b - a) / spacing)); for (let i = 0; i <= n; i++) out.push(a + ((b - a) * i) / n); };
  const mids = []; for (let i = 0; i < cols.length - 1; i++) mids.push((cols[i][1] + cols[i + 1][0]) / 2);
  const pitch = (mids[mids.length - 1] - mids[0]) / Math.max(1, mids.length - 1) || spacing;
  const first = cols[0][0] - Math.max(1.2, (pitch - (cols[0][1] - cols[0][0])) / 2), lastC = cols[cols.length - 1], last = lastC[1] + Math.max(1.2, (pitch - (lastC[1] - lastC[0])) / 2);
  if (first > margin + spacing * 0.8) fill(margin, first); else if (first > 1.2) out.push(Math.max(first, Math.min(margin, first)));
  for (let i = 0; i < mids.length; i++) {
    const a = cols[i][1], b = cols[i + 1][0];
    if (b - a > spacing * 1.6) fill(a + 1.8, b - 1.8); else out.push(mids[i]);
  }
  if (last < F.len - margin - spacing * 0.8) fill(last, F.len - margin); else if (last < F.len - 1.2) out.push(last);
  return out;
}

/** Opening tall enough to contain every hole in `hs` (relative to origin x,y). */
function enclose(hs, x, y, w, kind, seg, maxTop) {
  let top = 0; for (const h of hs) top = Math.max(top, h.y + h.op.h - y);
  const rise = kind === 'flat' ? 0 : kind === 'round' ? w / 2 : kind === 'tudor' ? w * 0.32 : kind === 'segmental' ? w * 0.22 : w * 0.62;
  let H = top + 0.3 + rise * 0.2;
  for (let k = 0; k < 12; k++) {
    if (y + H > maxTop) return null;
    const op = opening(kind, w, H, seg, kind === 'gothic' ? { rise } : {});
    let ok = true;
    for (const h of hs) {
      for (const f of [-0.5, -0.3, 0, 0.3, 0.5]) {
        const lx = f * h.op.w * 0.98, need = h.y - y + h.op.topAt(lx) + 0.15, ax = h.x - x + lx;
        if (Math.abs(ax) > w / 2 || op.topAt(ax) < need) { ok = false; break; }
      }
      if (!ok) break;
    }
    if (ok) return y + H <= maxTop ? op : null;
    H += 0.25;
  }
  return null;
}

const archFor = (st) => (st.id === 'perpendicular' ? 'tudor' : st.gothic ? 'gothic' : st.scots ? 'segmental' : 'round');

/**
 * Projecting screen over [u0,u1] x [y0,y1] with one tall recess per bay.
 * bays: [{u, w}] ; o: {d, wall, crown:'gable'|'battle'|'slope'|'none', ground, arch, tiers}
 * Returns true when built.
 */
export function screen(C, B, F, u0, u1, y0, y1, bays, o = {}) {
  const g = C.g, st = B.st, d = o.d ?? 1.2, wall = o.wall || (st.wall === 'harl' ? 'rubble' : st.wall), trim = st.trim;
  const uc = (u0 + u1) / 2, hw = (u1 - u0) / 2, H = y1 - y0, kind = o.arch || archFor(st);
  const inside = F.holes.filter((h) => h.x + h.op.w / 2 > u0 - 0.3 && h.x - h.op.w / 2 < u1 + 0.3 && h.y < y1 + (o.crown === 'slope' || !o.crown ? 0.8 : 0.3) && h.y + h.op.h > y0 - (o.ground ? 0 : 0.3));
  if (inside.some((h) => h.door || h.win?.hero || (h.deco && !o.deco))) return false;
  const tiers = o.tiers || [[y0, y1]], rec = [];
  for (const [ta, tb] of tiers) {
  const inT = inside.filter((h) => h.y >= ta - 0.1 && h.y < tb), tb0 = inT.length ? Math.min(...inT.map((h) => h.y)) - 0.35 : ta + 1;
  const tierRec = [];
  for (const bay of bays) {
    const hs = inT.filter((h) => Math.abs(h.x - bay.u) < bay.w / 2);
    if (!hs.length) { if (o.skipEmpty) continue; }
    const base = tb0;
    if (base < y0 + (o.ground ? -0.3 : 0.1)) return false;
    let op;
    if (hs.length) op = enclose(hs, bay.u, base, bay.w, kind, g.L(8, 4, 3), tb - 0.35) || (kind !== 'segmental' ? enclose(hs, bay.u, base, bay.w, 'segmental', g.L(8, 4, 3), tb - 0.3) : null) || enclose(hs, bay.u, base, bay.w, 'flat', 2, tb - 0.25);
    else { const hh = tb - base - 1.2; if (hh < 4) continue; op = opening(kind, bay.w, hh, g.L(8, 4, 3), kind === 'gothic' ? { rise: bay.w * 0.62 } : {}); }
    if (!op) return false;
    tierRec.push({ x: bay.u - uc, y: base - y0, op, hs, bay });
  }
  // one shared head for the whole tier
  const tall = tierRec.reduce((a, r) => (!a || r.op.h > a.op.h ? r : a), null);
  for (const r of tierRec) { if (r !== tall && r.op.h < tall.op.h && r.op.w <= tall.op.w + 0.05) { const k = tall.op.kind; r.op = opening(k, r.op.w, tall.op.h, g.L(8, 4, 3), k === 'gothic' ? { rise: r.op.w * 0.62 } : {}); } rec.push(r); }
  }
  // every opening behind the screen must fall inside a recess
  for (const h of inside) if (!rec.some((r) => r.hs.includes(h))) return false;
  if (!rec.length) return false;

  F.at(g, uc, y0, d);
  g.mat(wall); K.wallWithHoles(g, -hw, 0, hw, H, rec);
  g.quad([hw, 0, 0], [hw, 0, -d - 0.1], [hw, H, -d - 0.1], [hw, H, 0]); g.quad([-hw, 0, -d - 0.1], [-hw, 0, 0], [-hw, H, 0], [-hw, H, -d - 0.1]);
  for (const r of rec) {
    g.at(r.x, r.y, 0);
    const rw = r.op.w / 2;
    g.mat(wall); g.sweep(r.op.path, [[0, -d - 0.05, 0.6], [0, -0.2, 0.85]]);
    g.mat(trim);
    g.sweep(r.op.path, g.lod ? [[0, -0.2, 0.8], [0.2, 0.04]] : [[0, -0.22, 0.75], [0.06, -0.16, 0.8], [0.1, -0.06], [0.18, 0.0], [0.24, 0.08], [0.36, 0.08], [0.4, 0]]);
    g.ao(0.85).quad([-rw, -0.12, 0.05], [rw, -0.12, 0.05], [rw, 0.1, -d], [-rw, 0.1, -d]); g.ao(1);
    if (g.lod < 2) {
      g.mould(-rw - 0.3, rw + 0.3, PROF.string(-0.25, 0.16, 1));
      if (r.op.rise > 0.5 && st.hood !== false) g.sweep([[-rw, r.op.spring - 0.4], ...r.op.head, [rw, r.op.spring - 0.4]], hoodProfile(0.4, 0.16, 1));
      // transom bands in the gaps between storeys
      const hs = r.hs.slice().sort((a, b) => a.y - b.y);
      for (let i = 1; i < hs.length; i++) {
        const a = hs[i - 1].y + hs[i - 1].op.h - y0 - r.y, b = hs[i].y - y0 - r.y;
        if (b - a > 1.0 && b < r.op.spring) g.mould(-rw, rw, PROF.string((a + b) / 2 - 0.1, 0.2, 1), { z: -d, caps: false });
        if (b - a > 5 && C.rec) L.xlight(C, st.gothic ? 'xwin_o' : L.xwinFor(st), 0, (a + b) / 2 - 0.8, -d, { s: 1.4, lit: 0.7 });
      }
      if (!hs.length && C.rec) for (let y = 1.5; y < r.op.h - 4; y += 6) { if (st.gothic && L.hasSculpt() && y < 2) L.nicheAt(C, 0, y, -d, 1); else C.put(st.gothic ? 'blind' : 'blind_r', 0, y, -d, { s: [1.3, 1.1, 1.5] }); }
      if (g.lod === 0 && st.shafts && r.op.spring > 3) for (const s of [-1, 1]) K.shaft(g, s * (rw - 0.02), 0.1, r.op.spring, -0.15, 0.11, st.gothic ? 'leaf' : 'cushion');
    }
    g.pop();
  }
  const run = [[-hw, -d], [-hw, 0], [hw, 0], [hw, -d]];
  if (o.ground) {
    g.mat(wall).box(-hw, -BURY, -d - 0.1, hw, 0, 0, 'zyY');
    g.mat(wall === 'harl' ? 'rubble' : 'footing2').run(run, PROF.plinth(-3, 0.9, 0.4, g.lod));
    C.solid(-hw, -2, -d, hw, 8, 0);
  } else {
    g.at(0, 0, -d); g.mat(trim); K.corbelFoot(g, hw * 2, d, 0.9, { taper: 0.98 });
    // deeper brackets only on the solid piers between recesses
    const edges = [-hw, ...bays.flatMap((q) => [q.u - uc - q.w / 2, q.u - uc + q.w / 2]), hw];
    if (!o.noBrackets) for (let i = 0; i < edges.length; i += 2) { const pw = edges[i + 1] - edges[i]; if (pw < 0.6) continue; g.at((edges[i] + edges[i + 1]) / 2, -0.5, 0); K.corbelFoot(g, Math.min(pw, 1.6), d * 0.6, 2.2, { taper: 0.6 }); g.pop(); }
    g.pop();
    C.ice([-hw, -0.1, 0.05], [hw, -0.1, 0.05], 0.8);
  }
  g.mat(trim);
  for (const t of tiers.slice(1)) g.run(run, PROF.band(t[0] - y0 - 0.3, 0.35, 0.2, Math.max(1, g.lod)));
  // angle piers
  const crown = o.crown || 'slope';
  if (o.piers !== false) for (const s of [-1, 1]) {
    g.at(s * (hw - 0.45), 0, 0);
    g.mat(wall).box(-0.45, o.ground ? -BURY : 0, -0.1, 0.45, H * 0.55, 0.6, 'zyY');
    g.mat(trim).slabX([[-0.1, H * 0.55], [0.65, H * 0.55], [0.25, H * 0.55 + 0.7], [-0.1, H * 0.55 + 0.7]], -0.48, 0.48);
    g.mat(wall).box(-0.4, H * 0.55 + 0.6, -0.1, 0.4, H, 0.3, 'zy');
    if (crown !== 'slope' && crown !== 'flat' && crown !== 'none' && st.pinnacle) L.pin(C, 0, H, -0.2, o.pin || 6, st.pinnacle, { w: 1.0 });
    g.pop();
  }
  g.mat(trim);
  if (crown === 'slope') {
    g.mould(-hw - 0.05, hw + 0.05, PROF.string(H - 0.1, 0.18, g.lod));
    g.mat(o.roof || (st.roof === 'stoneslate' ? 'stoneslate' : 'lead'));
    const rh = Math.min(d * 1.1, 0.8);
    g.quad([-hw - 0.1, H, 0.1], [hw + 0.1, H, 0.1], [hw + 0.1, H + rh, -d], [-hw - 0.1, H + rh, -d]);
    g.mat(wall); g.triangle([hw, H, 0], [hw, H, -d], [hw, H + rh, -d]); g.triangle([-hw, H, -d], [-hw, H, 0], [-hw, H + rh, -d]);
  } else if (crown === 'flat') {
    g.run(run, PROF.cornice(H, 0.3, g.lod, -0.5));
    g.mat('lead').floor(-hw, -d, hw, 0, H);
  } else if (crown === 'battle') {
    g.run(run, PROF.cornice(H, 0.4, g.lod, -0.5));
    g.mat('flags').floor(-hw, -d - (o.reach || 2), hw, 0, H + 0.02);
    K.battlement(g, -hw + 1, hw - 1, H, 0.2, { wall, trim, kind: st.merlon, put: C.rec ? (x, y, z, w) => L.merl(C, x, y, z, w, st.merlon) : () => {} });
    if (o.fire) L.brazierAt(C, 0, H, -0.8, { s: 1.1, col: false });
    L.perch(C, hw * 0.4, H + 1.1, -0.1, ['roof']);
  } else if (crown === 'none') {
    g.mat(wall).floor(-hw, -d, hw, 0, H);
  } else if (crown === 'gable') {
    g.run(run, PROF.string(H - 0.2, 0.25, g.lod));
    const n = o.gables || 1, gw = (hw * 2) / n, gh = gw * (o.pitch ?? 0.8), depth = d + (o.reach ?? 8);
    for (let i = 0; i < n; i++) {
      const x = -hw + (i + 0.5) * gw;
      g.at(x, H, -depth / 2, Math.PI / 2);
      gableRoof(C, { len: depth, span: gw, h: gh, mat: o.roof || st.roof, wall, trim, gable: st.gable === 'plain' ? 'coped' : st.gable, eave: 0.25, ends: [true, false], kick: 0, crest: st.gothic ? 1 : 0 });
      g.pop();
      if (st.scots) L.chimneyAt(C, x, H + gh - 1.2, -0.4, 4, 'stack', { shallow: true, s: 1.2 });
      else if (gw > 8) L.xlight(C, 'xwin_b', x, H + gh * 0.12, 0.12, { s: clamp((gh * 0.55) / 4.2, 0.8, 1.3), lit: 0.9 });
      else L.xlight(C, 'xwin_o', x, H + gh * 0.18, 0.12, { s: clamp(gw / 5, 1, 1.5), lit: 0.9 });
      if (i && st.pinnacle) L.pin(C, x - gw / 2, H, -0.2, 5, st.pinnacle);
    }
  }
  g.pop();
  C.count('screens');
  F.take(u0 - 0.3, y0 - (o.ground ? 0 : 0.5), u1 + 0.3, y1 + (crown === 'slope' ? d * 1.2 : crown === 'flat' || crown === 'none' ? 0.2 : 12));
  W.streak(F, u0, u1, y0 - 1, 5, 0.5);
  return true;
}

/**
 * Open arcaded gallery carried on corbels across one storey, its arches centred on the windows behind.
 * xs: arch centres. fy: floor level.
 */
export function loggia(C, B, F, xs, fy, pitch, o = {}) {
  const g = C.g, st = B.st, d = o.d ?? 2.0, wall = o.wall || (st.wall === 'harl' ? 'rubble' : st.wall), trim = st.trim;
  const u0 = xs[0] - pitch / 2, u1 = xs[xs.length - 1] + pitch / 2, uc = (u0 + u1) / 2, hw = (u1 - u0) / 2;
  const hs = F.holes.filter((h) => h.x + h.op.w / 2 > u0 && h.x - h.op.w / 2 < u1 && h.y < fy + 6.6 && h.y + h.op.h > fy - 0.2);
  let top = 4.4, wmax = 0, ceil = 7;
  for (const h of hs) {
    if (h.y > fy + 5.8) { ceil = Math.min(ceil, h.y - fy - 0.3); continue; }
    if (h.door || h.win?.hero || h.deco) return false;
    if (h.y < fy + 0.2) return false;
    if (!xs.some((x) => Math.abs(x - h.x) < 0.8)) return false;
    top = Math.max(top, h.y + h.op.h - fy); wmax = Math.max(wmax, h.op.w);
  }
  const aw = Math.min(pitch - 0.8, Math.max(wmax + 1.8, pitch * 0.7)), ah = Math.min(top + 0.4, ceil - 1.0), H = ah + 0.4;
  if (ah < top - 0.3) return false;
  const kind = st.gothic ? (st.id === 'perpendicular' ? 'tudor' : 'drop') : 'round';
  const op = opening(kind, aw, ah, g.L(7, 4, 2), { maxRise: Math.min(aw * 0.35, 1.3) });
  F.at(g, uc, fy, d);
  // floor slab on brackets
  g.mat(trim).box(-hw, -0.45, -d - 0.1, hw, 0, 0.1, 'zY');
  g.mat('flags').floor(-hw, -d, hw, 0.1, 0);
  if (C.rec) for (let i = 0; i <= xs.length; i++) C.put('corbel', -hw + clamp(i * pitch, 0.3, hw * 2 - 0.3), -0.45, -d, { s: [1.6, 1.6, d / 0.8] });
  // arcade
  const holes = xs.map((x) => ({ x: x - uc, y: 0, op }));
  g.mat(wall); K.wallWithHoles(g, -hw, 0, hw, H, holes);
  g.at(0, 0, -0.5, Math.PI); K.wallWithHoles(g, -hw, 0, hw, H, holes.map((h) => ({ ...h, x: -h.x }))); g.pop();
  for (const h of holes) {
    g.at(h.x, 0, 0); g.mat(trim);
    g.sweep(op.path, g.lod ? [[0, -0.5, 0.7], [0, 0, 0.9]] : [[0, -0.5, 0.75], [0, -0.12, 0.8], [0.1, 0], [0.2, 0.06], [0.3, 0]]);
    g.pop();
  }
  // parapet
  if (st.gothic && g.lod < 2) for (const h of holes) K.balustrade(g, h.x - aw / 2, h.x + aw / 2, 0, -0.1, { trim, h: 1.05 });
  else { g.mat(wall).box(-hw, 0, -0.4, hw, 0.95, -0.08, 'yY'); g.mat(trim).box(-hw, 0.95, -0.45, hw, 1.08, -0.03); }
  if (g.lod < 2) { g.mat(trim).mould(-hw, hw, PROF.string(-0.2, 0.12, 1), { z: 0.1 }); for (let i = 0; i <= xs.length; i++) { const x = clamp(-hw + i * pitch, -hw + 0.3, hw - 0.3); g.box(x - 0.25, 0, -0.1, x + 0.25, H - 0.4, 0.15, 'zy'); } }
  for (const s of [-1, 1]) { g.mat(wall).box(s * hw - 0.25, 0, -d, s * hw + 0.25, H, -0.5, 'yYz'); }
  // lean-to roof
  g.mat(trim).mould(-hw, hw, PROF.cornice(H, 0.25, Math.max(1, g.lod), -0.5));
  g.mat('timber').ao(0.5).floor(-hw, -d, hw, -0.5, H - 0.05, true); g.ao(1);
  const rh = o.rh ?? clamp(ceil - H, 0.5, 1.2);
  g.mat(o.roof || (st.scots || !st.gothic ? st.roof : 'lead')).quad([-hw - 0.2, H, 0.3], [hw + 0.2, H, 0.3], [hw + 0.2, H + rh, -d], [-hw - 0.2, H + rh, -d]);
  g.mat(wall); g.triangle([hw + 0.2, H, 0.3], [hw + 0.2, H, -d], [hw + 0.2, H + rh, -d]); g.triangle([-hw - 0.2, H, -d], [-hw - 0.2, H, 0.3], [-hw - 0.2, H + rh, -d]);
  C.ice([-hw, H - 0.1, 0.3], [hw, H - 0.1, 0.3], 1);
  if (C.rec) xs.forEach((x, i) => {
    if (i % 2) return;
    g.mat('iron').box(x - uc - 0.02, H - 1.0, -d / 2 - 0.02, x - uc + 0.02, H, -d / 2 + 0.02, 'yY');
    C.put('lhead', x - uc, H - 1.5, -d / 2, { group: 'castle:lamps', s: 1.2 });
    L.lamp(C, x - uc, H - 1.6, -d / 2, { light: i === 0 || i === 4, i: 22, r: 14, max: 700, glow: 1.5 });
  });
  L.perch(C, xs[0] - uc, 1.08, -0.25);
  g.pop();
  C.count('loggias');
  F.take(u0 - 0.3, fy - 0.5, u1 + 0.3, fy + H + rh);
  W.streak(F, u0, u1, fy - 0.5, 6, 0.6);
  return true;
}

/** Choose and build large orders on a long facade. `cols` from articulate.columns. */
export function composeOrders(C, B, F, cols, o, strips) {
  const b = B.b, st = B.st, top = b.topY, y0 = B.skirtTop, seed = F.uoff + 0.71;
  if (F.round || cols.length < 4 || top - y0 < 22 || F.len < 30) return;
  const floors = b.floors.map((f) => f.y).filter((y) => y >= y0 - 1 && y < top - 3);
  if (floors.length < 4) return;
  const taken = (a, c, m = 5) => strips.some((s) => a < s[1] + m && c > s[0] - m);
  const free = (a, c, d, ya, yb) => {
    if (a < 1 || c > F.len - 1 || !F.exposedRect(a, ya, c, yb)) return false;
    if (F.used.some((q) => q[0] < c && q[2] > a && q[1] < yb && q[3] > ya)) return false;
    for (let u = a; u <= c + 0.01; u += Math.max(1.5, (c - a) / 6)) {
      const p = F.P(u, 0, d + 0.4);
      if (C.site.kept(p[0], p[2], 0.6, ya, yb) || C.site.blocked(p[0], p[2], 0.9, ya, yb, b, true)) return false;
      if (C.site.coversWindow(p[0], p[2], 1.8, ya, yb, { reach: 4, only: (w) => w.seeThrough && w.building !== b.id })) return false;
    }
    return true;
  };
  const gapL = (i) => (i ? cols[i].l - cols[i - 1].r : Math.min(cols[i].l, 6)), gapR = (i) => (i < cols.length - 1 ? cols[i + 1].l - cols[i].r : Math.min(F.len - cols[i].r, 6));
  // ---- screens
  const want = F.len > 70 ? 2 : hash(seed, 50) < 0.8 ? 1 : 0;
  let made = 0;
  const order = cols.map((c, i) => [hash(seed, i, 51), i]).sort((a, c) => a[0] - c[0]);
  for (const [r, i] of order) {
    if (made >= want) break;
    const n = r < 0.4 ? 2 : r < 0.7 ? 1 : 3;
    if (i + n > cols.length) continue;
    const grp = cols.slice(i, i + n);
    if (grp.some((c, k) => k && c.u - grp[k - 1].u > 10)) continue;
    const bays = grp.map((c, k) => ({ u: c.u, w: Math.min(c.hw * 2 + 1.3, c.hw * 2 + Math.min(gapL(i + k), gapR(i + k)) - 1.1) }));
    if (bays.some((q, k) => q.w < grp[k].hw * 2 + 0.5)) continue;
    const edge = Math.min(1.6, Math.min(gapL(i), gapR(i + n - 1)) - 0.9);
    if (edge < 0.9) continue;
    const a = bays[0].u - bays[0].w / 2 - edge, c = bays[n - 1].u + bays[n - 1].w / 2 + edge;
    if (taken(a, c, 8)) continue;
    const r2 = hash(seed, i, 52), wall = r2 < 0.5 && o.alt ? o.alt : undefined;
    const k0 = 1 + Math.floor(r2 * Math.max(1, floors.length - 4));
    const full = r2 > 0.35;
    const tiersOf = (ya, yb) => { if (yb - ya < 26) return [[ya, yb]]; const m = floors.reduce((p, q) => (Math.abs(q - (ya + yb) / 2) < Math.abs(p - (ya + yb) / 2) ? q : p)); return [[ya, m], [m, yb]]; };
    const tries = full ? ['full', 'high', 'low'] : r2 < 0.2 ? ['low', 'high', 'full'] : ['high', 'full', 'low'];
    for (const t of tries) {
      let ya, yb, crown, ground = false;
      if (t === 'full') { ya = floors[Math.min(k0, floors.length - 3)] + 0.1; yb = top + (o.up ?? 1.5); crown = st.gothic && r > 0.6 || !st.gothic && !st.scots ? 'battle' : 'gable'; }
      else if (t === 'low') { ya = y0; yb = floors[Math.min(floors.length - 1, 2 + (r > 0.5 ? 1 : 0))] - 0.2; crown = 'slope'; ground = true; if (F.gnd((a + c) / 2) < y0 - 3) continue; }
      else { ya = floors[Math.max(1, floors.length - 3)] + 0.1; yb = top + (o.up ?? 1.5); crown = 'gable'; }
      const d = crown === 'battle' ? 1.6 : 1.3;
      if (!free(a, c, d + 0.6, ya - (ground ? 0 : 2.5), yb + 3)) continue;
      if (screen(C, B, F, a, c, ya, yb, bays, { d, wall, crown, ground, tiers: tiersOf(ya, yb), reach: o.reach, gables: n === 3 && c - a > 18 ? 3 : 1, pitch: n === 1 ? 0.9 : n === 2 ? 0.7 : 0.75, fire: r > 0.75 })) { strips.push([a - 0.6, c + 0.6]); made++; break; }
    }
  }
  // ---- gallery
  if (hash(seed, 60) < 0.8) {
    outer: for (const [r, i] of order.slice().reverse()) {
      const n = 2 + Math.floor(r * 2.5); if (i + n > cols.length) continue;
      const grp = cols.slice(i, i + n), pitch = (grp[n - 1].u - grp[0].u) / (n - 1);
      if (pitch < 4.5 || pitch > 9.5 || grp.some((c, k) => Math.abs(c.u - (grp[0].u + k * pitch)) > 0.5)) continue;
      const xs = grp.map((_, k) => grp[0].u + k * pitch), a = xs[0] - pitch / 2, c = xs[n - 1] + pitch / 2;
      const k0 = Math.floor(hash(seed, i, 61) * 7);
      for (let k = 0; k < floors.length - 2; k++) {
        const fy = floors[1 + ((k + k0) % (floors.length - 2))];
        if (fy + 6.5 > top || !free(a - 0.5, c + 0.5, 2.2, fy - 2.5, fy + 6.5)) continue;
        if (loggia(C, B, F, xs, fy, pitch)) break outer;
      }
    }
  }
}
