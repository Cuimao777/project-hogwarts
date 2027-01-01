// Accretions: the later additions that break up regular window grids. Bays framing one or two columns,
// paired lights under a shared hood, external stacks, corbelled turrets, lean-tos, broken courses and ivy.
// See-through openings always stay clear; only blind (non see-through) windows may be blocked or covered.
import { clamp, hash, lerp } from '../core/geo.js';
import * as K from '../kit/parts.js';
import * as L from './kitlib.js';
import { opening, PROF, hoodProfile } from '../kit/arch.js';
import * as W from './walls.js';
import { BURY } from './found.js';
import { gableRoof, shedRoof } from './roofs.js';
import { turret } from './towers.js';
import { varyTurret } from './caps.js';
import { isStoneRoof } from './styles.js';
import { paint } from '../mat/materials.js';

const fake = (h) => h.win && !h.win.seeThrough && !h.win.hero && !h.win.open && h.win.width < 4.5;
const stoneOf = (st) => (st.wall === 'harl' ? 'rubble' : st.wall);
const ALT = { founders: 'rubble', romanesque: 'sand', earlyEnglish: 'romanesque', decorated: 'earlyEnglish', perpendicular: 'decorated', towerhouse: 'rubble', baronial: 'towerhouse' };
const altOf = (st) => { const a = ALT[st.id] || 'rubble'; return a === st.wall ? 'granite' : a; };

// ------------------------------------------------------------------ planning
/** Block up or drop some blind windows, in runs, so the grid loosens. Runs after all other planning. */
export function thinWindows(C) {
  for (const B of C.B.values()) {
    if (B.H.build || B.b.underground) continue;
    for (const F of B.F) {
      const ws = F.holes.filter((h) => h.win), fk = ws.filter(fake);
      F.sealed = [];
      if (fk.length < 5) continue;
      const share = fk.length / ws.length, rate = 0.12 + 0.2 * share;
      const gone = new Set();
      for (const h of fk) {
        if (h.y < B.b.baseY + 11) continue; // courts and cloisters were laid out around the low ones
        const col = Math.round(h.x / 4), row = Math.round((h.y - B.b.baseY) / 6);
        // runs of two or three cells
        const run = hash(F.uoff, Math.floor((col + (row % 2)) / 2), Math.floor(row / 2) + 70), one = hash(h.x, h.y, F.uoff + 5);
        if (run * 0.65 + one * 0.35 < rate + 0.1) {
          gone.add(h);
          F.sealed.push({ x: h.x, y: h.y, w: h.win.width, h: h.win.height, kind: h.P.t.kind, how: one < 0.45 ? 'block' : one < 0.75 ? 'none' : 'small' });
        }
      }
      if (gone.size) { F.holes = F.holes.filter((h) => !gone.has(h)); C.counts.sealed = (C.counts.sealed || 0) + gone.size; }
    }
  }
}
/** Remove blind windows hidden behind a mass planned for this facade. */
function cover(C, F, u0, y0, u1, y1) {
  F.holes = F.holes.filter((h) => !(fake(h) && Math.abs(F.du(h.x, (u0 + u1) / 2)) < (u1 - u0) / 2 + h.op.w / 2 + 0.3 && h.y < y1 + 0.3 && h.y + h.op.h > y0 - 0.3));
}
const hitsReal = (F, u0, y0, u1, y1, pad = 0.4) => F.holes.some((h) => !fake(h) && Math.abs(F.du(h.x, (u0 + u1) / 2)) < (u1 - u0) / 2 + h.op.w / 2 + pad && h.y < y1 + pad && h.y + h.op.h > y0 - pad);
const hitsAny = (F, u0, y0, u1, y1, pad = 0.3) => F.holes.some((h) => Math.abs(F.du(h.x, (u0 + u1) / 2)) < (u1 - u0) / 2 + h.op.w / 2 + pad && h.y < y1 + pad && h.y + h.op.h > y0 - pad);
const hitsUsed = (F, u0, y0, u1, y1) => F.used.some((q) => q[1] < y1 && q[3] > y0 && Math.abs(F.du((q[0] + q[2]) / 2, (u0 + u1) / 2)) < (q[2] - q[0] + u1 - u0) / 2);

function frontClear(C, B, F, u0, u1, d, y0, y1, roofs = false) {
  if (!F.round && (u0 < 0.8 || u1 > F.len - 0.8)) return false;
  if (!F.exposedRect(u0, Math.max(y0, F.gnd((u0 + u1) / 2)), u1, y1)) return false;
  const n = Math.max(2, Math.ceil((u1 - u0) / 2.5));
  for (let i = 0; i <= n; i++) {
    const p = F.P(lerp(u0, u1, i / n), 0, d + 0.3);
    if (C.site.kept(p[0], p[2], 0.5, y0, y1) || C.site.blocked(p[0], p[2], 0.7, y0, y1, B.b, roofs)) return false;
    if (C.site.coversWindow(p[0], p[2], d * 0.6 + 0.8, y0, y1, { reach: 4, only: (w) => w.seeThrough && w.building !== B.id })) return false;
  }
  return true;
}

// ------------------------------------------------------------------ elements
const archOf = (h, st) => (h.op.round ? 'round' : h.P?.t.kind === 'flat' ? 'flat' : st.id === 'perpendicular' || h.op.kind === 'tudor' ? 'tudor' : h.op.kind === 'round' ? 'round' : 'drop');

/**
 * Projecting bay framing every opening inside [u-hw, u+hw] x [y0, y1]. Works on curved walls.
 * o: {d, wall, roof, crown:'gable'|'crow'|'battle'|'shed'|'none', ground, merge (one recess per row), tall (one recess for the column), reach}
 */
export function bay(C, B, F, u, hw, y0, y1, o = {}) {
  const g = C.g, st = B.st, d = o.d ?? 1.1, wall = o.wall || stoneOf(st), trim = o.trim || st.trim, H = y1 - y0;
  const back = d + F.sag(hw) + 0.3, foot = o.ground ? 0 : Math.min(2.4, d * 1.6);
  let crown = o.crown || 'gable';
  // a gable or battlement must not rise across a real opening above
  const rise = crown === 'battle' ? 2.2 : crown === 'gable' || crown === 'crow' ? hw * 2 * (o.pitch ?? 0.75) : 0;
  if (rise && hitsReal(F, u - hw, y1, u + hw, y1 + rise, 0.2)) crown = 'shed';
  const hs = F.holes.filter((h) => Math.abs(F.du(h.x, u)) < hw + h.op.w / 2 + 0.1 && h.y < y1 + (crown === 'shed' ? 0.7 : crown === 'battle' ? 1.6 : 0) && h.y + h.op.h > y0 - Math.min(foot * 0.5, 0.8))
    .map((h) => ({ h, x: F.du(h.x, u), y: h.y - y0 })).sort((a, b) => a.y - b.y || a.x - b.x);
  if (!hs.length || hs.some((q) => !q.h.win || q.h.win.hero || q.y < 0.3 || q.y + q.h.op.h > H - 0.2 || Math.abs(q.x) + q.h.op.w / 2 > hw - 0.4)) return false;
  // gather into recesses
  const seg = g.L(6, 3, 2), groups = [];
  if (o.tall) groups.push(hs);
  else for (const q of hs) { const last = groups[groups.length - 1]; if (o.merge !== false && last && Math.abs(last[0].y - q.y) < 1.5) last.push(q); else groups.push([q]); }
  const rec = [];
  for (const G of groups) {
    const l = Math.min(...G.map((q) => q.x - q.h.op.w / 2)) - 0.25, r = Math.max(...G.map((q) => q.x + q.h.op.w / 2)) + 0.25;
    const b = Math.min(...G.map((q) => q.y)) - 0.2, t = Math.max(...G.map((q) => q.y + q.h.op.h)) + 0.15;
    const w = r - l, cx = (l + r) / 2;
    let kind = o.arch || archOf(G[0].h, st);
    if (G.length > 1 && !o.tall && kind !== 'flat') kind = 'segmental';
    let op = null;
    for (const k of [kind, 'segmental', 'flat']) {
      for (let e = 0; e < 2.2; e += 0.3) {
        const c = opening(k, w, t - b + e, seg, { maxRise: Math.min(w * 0.5, o.tall ? 4 : 1.6) });
        if (b + c.h > H - 0.04) break;
        if (G.every((q) => [-0.5, -0.25, 0, 0.25, 0.5].every((f) => { const lx = f * q.h.op.w * 0.98; return c.topAt(q.x - cx + lx) >= q.y - b + q.h.op.topAt(lx) + 0.05; }))) { op = c; break; }
        if (k === 'flat') break;
      }
      if (op) break;
    }
    if (!op) return false;
    if (rec.some((q) => Math.abs(q.x - cx) < (q.op.w + w) / 2 + 0.2 && b < q.y + q.op.h + 0.15)) return false;
    rec.push({ x: cx, y: b, op, G });
  }
  F.at(g, u, y0, d);
  g.mat(wall); K.wallWithHoles(g, -hw, 0, hw, H, rec);
  g.quad([hw, 0, 0], [hw, 0, -back], [hw, H, -back], [hw, H, 0]); g.quad([-hw, 0, -back], [-hw, 0, 0], [-hw, H, 0], [-hw, H, -back]);
  for (const q of rec) {
    g.at(q.x, q.y, 0);
    const rw = q.op.w / 2;
    g.mat(wall).sweep(q.op.path, [[0, -back, 0.5], [0, -0.18, 0.8]]);
    g.mat(trim).sweep(q.op.path, g.lod ? [[0, -0.18, 0.8], [0.2, 0.05]] : [[0, -0.2, 0.75], [0.08, -0.1, 0.85], [0.16, 0.02], [0.22, 0.1], [0.34, 0.1], [0.38, 0]]);
    g.ao(0.85).quad([-rw, -0.1, 0.05], [rw, -0.1, 0.05], [rw, 0.12, -back], [-rw, 0.12, -back]); g.ao(1);
    if (g.lod < 2) {
      g.box(-rw - 0.3, -0.3, -0.1, rw + 0.3, -0.08, 0.18, 'z');
      if (o.hood !== false) {
        if (q.op.rise < 0.1) g.box(-rw - 0.45, q.op.h + 0.3, -0.1, rw + 0.45, q.op.h + 0.5, 0.2, 'z');
        else g.sweep([[-rw, q.op.spring - 0.3], ...q.op.head, [rw, q.op.spring - 0.3]], hoodProfile(0.36, 0.16, 1));
      }
      if (o.tall) for (let i = 1; i < q.G.length; i++) { const a = q.G[i - 1].y + q.G[i - 1].h.op.h - q.y, b = q.G[i].y - q.y; if (b - a > 1) g.box(-rw, (a + b) / 2 - 0.2, -back, rw, (a + b) / 2 + 0.2, -d + 0.35, 'z'); }
    }
    g.pop();
  }
  const run = [[-hw, -back], [-hw, 0], [hw, 0], [hw, -back]];
  if (o.ground) { g.mat(wall).box(-hw, -BURY, -back, hw, 0, 0, 'zyY'); g.mat('footing2').run(run, PROF.plinth(-3, 0.8, 0.35, g.lod)); C.solid(-hw, -2, -d, hw, 8, 0); }
  else { g.at(0, 0, -d); g.mat(trim); K.corbelFoot(g, hw * 2, d, Math.min(foot, 0.9), { taper: 0.9, back: -(back - d) }); if (foot > 1.2 && !o.short) for (const s of [-1, 1]) { g.at(s * (hw - 0.5), -0.6, 0); K.corbelFoot(g, 0.9, d * 0.6, foot, { taper: 0.6, back: -(back - d) }); g.pop(); } g.pop(); C.ice([-hw, -0.1, 0.05], [hw, -0.1, 0.05], 0.8); }
  g.mat(trim);
  if (g.lod < 2) for (let i = 1; i < rec.length; i++) { const a = rec[i - 1].y + rec[i - 1].op.h, b = rec[i].y; if (b - a > 1.1) g.run(run, PROF.string(b - 0.6, 0.16, 1)); }
  // angle strips
  if (o.piers !== false) for (const s of [-1, 1]) g.mat(wall).box(s * hw - 0.35, 0, -0.1, s * hw + 0.05 * s, H, 0.3, 'zy');
  const roof = o.roof || (st.roof === 'lead' || !st.gothic ? st.roof : 'lead');
  let up = 0;
  g.mat(trim);
  if (crown === 'shed') {
    up = Math.min(d * 0.7, 0.8);
    g.run(run, PROF.string(H - 0.15, 0.18, g.lod));
    g.mat(roof).quad([-hw - 0.15, H, 0.2], [hw + 0.15, H, 0.2], [hw + 0.15, H + up, -back], [-hw - 0.15, H + up, -back]);
    g.mat(wall); g.triangle([hw, H, 0], [hw, H, -back], [hw, H + up, -back]); g.triangle([-hw, H, -back], [-hw, H, 0], [-hw, H + up, -back]);
  } else if (crown === 'battle') {
    up = 2;
    g.run(run, PROF.cornice(H, 0.3, g.lod, -0.4));
    g.mat('flags').floor(-hw, -back, hw, 0, H);
    K.battlement(g, -hw, hw, H, 0.15, { wall, trim, sill: 0.7, mw: 1.3, put: (x, y, z, w) => L.merl(C, x, y, z, w, st.merlon, 0.8) });
    for (const s of [-1, 1]) { g.mat(wall).box(s * hw, H, -back, s * (hw - 0.5), H + 0.7, -0.3, 'y'); if (st.pinnacle) L.pin(C, s * (hw - 0.2), H + 0.6, -0.2, o.pin || 4.5, st.pinnacle); }
  } else if (crown === 'gable' || crown === 'crow') {
    g.run(run, PROF.string(H - 0.2, 0.22, g.lod));
    const gh = hw * 2 * (o.pitch ?? 0.75), depth = back + (o.reach ?? 1.5); up = gh;
    g.at(0, H, -depth / 2, Math.PI / 2);
    gableRoof(C, { len: depth, span: hw * 2, h: gh, mat: o.roof || st.roof, wall, trim, gable: crown === 'crow' ? 'crow' : st.gable === 'plain' ? 'coped' : st.gable, eave: 0.25, ends: [true, !!o.closed], kick: 0 });
    g.pop();
    if (crown === 'crow' && o.chimney) L.chimneyAt(C, 0, H + gh - 1.2, -0.4, 4, 'stack', { shallow: true, s: 1.2 });
    else L.xlight(C, hw > 3 ? L.pairFor(st) : 'xwin_o', 0, H + gh * 0.12, 0.12, { s: clamp((gh * 0.45) / (hw > 3 ? 2.4 : 1.4), 0.6, 1.3), lit: 0.85 });
    if (st.pinnacle && crown !== 'crow') for (const s of [-1, 1]) L.pin(C, s * hw, H, -0.2, 4, st.pinnacle);
  } else g.mat(wall).floor(-hw, -back, hw, 0, H);
  g.pop();
  F.take(u - hw - 0.3, y0 - foot, u + hw + 0.3, y1 + up);
  W.occlude(F, u - hw, y0, u + hw, y1, 1.5 + d, 0.85, 0.55);
  W.streak(F, u - hw, u + hw, y0 - foot * 0.5, 7, 0.7);
  C.count('bays');
  return true;
}

/** One or two small companion lights beside a window, tied to it by a shared sill and hood. */
export function companions(C, B, F, h, side, o = {}) {
  const g = C.g, st = B.st, hw = h.op.w / 2, gap = o.gap ?? 0.75, s = o.s ?? clamp(h.op.h / 2.6, 0.8, 1.4);
  const name = o.name || L.xwinFor(st), cw = 1.0 * s, ch = (name === 'xwin_f' ? 1.6 : name === 'xwin_r' ? 2 : 2.2) * s;
  const sides = side === 0 ? [-1, 1] : [side];
  let l = h.x - hw, r = h.x + hw;
  for (const k of sides) {
    const x = h.x + k * (hw + gap + cw / 2);
    if (!F.clear(x - cw / 2 - 0.2, h.y - 0.2, x + cw / 2 + 0.2, h.y + ch + 0.4, 0.05) || !F.exposed(x, h.y + 1)) return false;
    if (k < 0) l = x - cw / 2; else r = x + cw / 2;
  }
  for (const k of sides) { F.at(g, h.x + k * (hw + gap + cw / 2), h.y + 0.1, 0); L.xlight(C, name, 0, 0, 0, { s, lit: 0.7 }); g.pop(); }
  g.mat(o.trim || st.trim);
  F.mould(g, l - 0.5, r + 0.5, [[-0.05, h.y - 0.5, 0.6], [0.32, h.y - 0.35], [0.32, h.y - 0.18], [-0.05, h.y - 0.12]]);
  const top = h.y + Math.max(h.op.h, ch) + (o.lift ?? 0.55);
  if (F.clear(l, top - 0.1, r, top + 0.5, 0, true)) {
    F.mould(g, l - 0.6, r + 0.6, [[-0.05, top, 0.55], [0.35, top + 0.12], [0.35, top + 0.35], [-0.05, top + 0.55]]);
    if (g.lod < 2) for (const x of [l - 0.5, r + 0.5]) { F.at(g, x, top - 1.1, 0); g.box(-0.12, 0, -0.2, 0.12, 1.15, 0.3, 'zY'); g.pop(); }
  }
  F.take(l - 0.6, h.y - 0.5, r + 0.6, top + 0.6);
  W.streak(F, l, r, h.y - 0.5, 6, 0.7);
  return true;
}

/** Tie two neighbouring windows on one floor into a pair with a shared sill and a hood or relieving arch. */
export function couple(C, B, F, a, b, o = {}) {
  const g = C.g, st = B.st, l = a.x - a.op.w / 2, r = b.x + b.op.w / 2, y = Math.min(a.y, b.y), top = Math.max(a.y + a.op.h, b.y + b.op.h) + 0.5;
  if (hitsUsed(F, l, y - 0.5, r, top + 0.5)) return false;
  const mid0 = a.x + a.op.w / 2, mid1 = b.x - b.op.w / 2;
  if (F.holes.some((h) => h !== a && h !== b && h.x > mid0 && h.x < mid1 && h.y < top && h.y + h.op.h > y)) return false;
  const free = F.clear(l, top, r, top + 0.6, 0.02, true);
  g.mat(o.trim || st.trim);
  F.mould(g, l - 0.5, r + 0.5, [[-0.05, y - 0.55, 0.55], [0.35, y - 0.38], [0.35, y - 0.22], [-0.05, y - 0.15]]);
  if (free) {
    F.mould(g, l - 0.6, r + 0.6, [[-0.05, top, 0.55], [0.38, top + 0.12], [0.38, top + 0.38], [-0.05, top + 0.6]]);
    for (const x of [l - 0.5, r + 0.5]) { F.at(g, x, top - 1.4, 0); g.box(-0.14, 0, -0.1, 0.14, 1.45, 0.32, 'zY'); g.pop(); }
    if (F.wx?.fresh) paint.shade(F.wx, F.uoff + l, F.uoff + r, top, 2.5, 0.7);
  }
  // darker panel between the pair reads as one wide opening from afar
  if (mid1 - mid0 > 1.2 && mid1 - mid0 < 5) {
    g.mat(o.panel || stoneOf(st)).ao(0.55).tint(0.7);
    F.quad(g, mid0 + 0.35, y, mid1 - 0.35, top - 0.5, 0.09); g.reset();
    if (C.rec && mid1 - mid0 > 2.6) { F.at(g, (mid0 + mid1) / 2, y + 0.5, 0.09); L.xlight(C, o.name || L.xwinFor(st), 0, 0, 0, { s: clamp((top - y - 1.4) / 2.4, 0.7, 1.2), lit: 0.7 }); g.pop(); }
  }
  F.take(l - 0.6, y - 0.6, r + 0.6, top + 0.6);
  W.streak(F, l, r, y - 0.5, 7, 0.75);
  return true;
}

/** Heavy external chimney stack with stepped shoulders. */
export function stack(C, B, F, u, y0, y1, o = {}) {
  const g = C.g, st = B.st, w = o.w ?? 3.4, d = o.d ?? 1.6, H = y1 - y0, wall = o.wall || stoneOf(st), trim = o.trim || st.trim, back = -(F.sag(w / 2) + 0.4);
  F.at(g, u, y0, 0);
  const ym = H * (o.knee ?? 0.5), w2 = w * 0.68, d2 = d * 0.8;
  g.mat(wall).box(-w / 2, o.ground ? -BURY : 0, back, w / 2, ym, d, 'zyY');
  g.mat(trim).taper(0, (d + back) / 2, ym, ym + 0.5, w + 0.15, d - back + 0.15, w, d - back, 0, 0, '');
  g.mat(wall).taper(0, (d + back) / 2, ym + 0.5, ym + 2.6, w, d - back, w2, d2 - back, (d2 - d) / 2, 0, '');
  g.box(-w2 / 2, ym + 2.6, back, w2 / 2, H, d2, 'zyY');
  g.mat(trim).box(-w2 / 2 - 0.12, H - 0.5, back, w2 / 2 + 0.12, H, d2 + 0.12, 'z');
  if (g.lod < 2) for (let y = 9; y < ym - 2; y += 12) g.run([[-w / 2, back], [-w / 2, d], [w / 2, d], [w / 2, back]], PROF.string(y, 0.15, 1));
  if (o.ground) C.solid(-w / 2, -1, 0, w / 2, 8, d);
  else K.corbelFoot(g, w, d, Math.min(4, d * 2), { back, taper: 0.45 });
  const kind = o.kind || (st.gothic || st.id === 'baronial' ? 'cluster' : st.scots ? 'stack' : 'twin');
  L.chimneyAt(C, 0, H, d2 / 2 - 0.3, o.up ?? 8, kind, { s: clamp(w2 / 2.1, 1.0, 1.7), smoke: true, shallow: true });
  g.pop();
  F.take(u - w / 2 - 0.2, y0 - 3, u + w / 2 + 0.2, y1);
  W.occlude(F, u - w / 2, y0, u + w / 2, y1, 1.5 + d, 0.85);
  W.streak(F, u - w, u + w, Math.min(y1, B.b.topY), 14, 0.7, 2);
  C.count('stacks');
}

/** Corbelled turret hung on a wall. */
export function wallTurret(C, B, F, u, y0, y1, r, o = {}) {
  const st = B.st, p = F.P(u, 0, o.out ?? r * 0.35), n = F.N(u), seed = hash(p[0], p[2], 3.3);
  const t = { x: p[0], z: p[2], r, y0, y1, roofH: o.roofH ?? r * 4, base: 'corbel', corbelH: o.corbelH ?? r * 1.8, st, sides: st.gothic ? 8 : 0, kind: st.gothic ? 'spire' : 'witch', mat: isStoneRoof(st.spire) ? st.roof : st.spire, face: Math.atan2(n[0], n[1]), spread: 3, ...o.t };
  if (!o.t?.crown && !o.t?.kind) varyTurret(t, seed);
  turret(C, t);
  F.take(u - r - 0.3, y0 - r * 1.8, u + r + 0.3, y1 + r * 3);
  W.occlude(F, u - r, y0 - r, u + r, y1, 2.5, 0.8);
  W.streak(F, u - r * 0.7, u + r * 0.7, y0 - r, 8, 0.7);
}

/** Lean-to addition: on the ground, or hung on brackets higher up. */
export function leanTo(C, B, F, u, w, y0, h, d, o = {}) {
  const g = C.g, st = B.st, wall = o.wall || (o.timber ? 'timber' : altOf(st)), roof = o.roof || (hash(u, y0) < 0.5 ? 'shingle' : st.roof === 'lead' ? 'slate_moss' : st.roof), rh = o.rh ?? d * 0.75, hw = w / 2;
  const back = d + F.sag(hw) + 0.4;
  F.at(g, u, y0, d);
  const n = Math.max(1, Math.floor(w / 3.2)), ww = Math.min(1.5, (w / n) * 0.45), wh = Math.min(2.2, h - 2);
  const op = opening(o.timber || st.scots ? 'flat' : st.gothic ? 'tudor' : 'round', ww, wh, g.L(4, 2, 2));
  const hs = []; for (let i = 0; i < n; i++) hs.push({ x: -hw + ((i + 0.5) * w) / n + (hash(u, i) - 0.5) * 0.5, y: Math.max(0.9, h - wh - 0.9), op });
  g.mat(wall); K.wallWithHoles(g, -hw, o.ground ? -BURY : 0, hw, h, hs);
  g.quad([hw, o.ground ? -BURY : 0, 0], [hw, o.ground ? -BURY : 0, -back], [hw, h, -back], [hw, h, 0]); g.quad([-hw, o.ground ? -BURY : 0, -back], [-hw, o.ground ? -BURY : 0, 0], [-hw, h, 0], [-hw, h, -back]);
  for (const q of hs) {
    g.at(q.x, q.y, 0); g.mat(o.timber ? 'timber' : st.trim); const v0 = g.nv;
    g.sweep(op.path, [[0, -0.35, 0.5], [0, -0.1, 0.75], [0.15, 0.04]]); g.floor(-ww / 2, -0.35, ww / 2, 0, 0);
    L.glaze(C, op, -0.33, { lit: 0.75, glow: 1, v0, flags: 128 });
    if (g.lod < 2) g.mat(o.timber ? 'timber' : st.trim).box(-0.08, 0, -0.35, 0.08, wh, -0.15, 'zyY');
    g.pop();
  }
  if (o.timber && g.lod < 2) { g.mat('timber_h').box(-hw - 0.1, -0.2, -0.1, hw + 0.1, 0.25, 0.15, 'z'); g.box(-hw - 0.1, h - 0.3, -0.1, hw + 0.1, h, 0.12, 'z'); g.mat('timber'); for (let i = 0; i <= n; i++) { const x = -hw + (i * w) / n; g.box(x - 0.15, 0, -0.1, x + 0.15, h, 0.12, 'zyY'); } }
  if (o.ground) C.solid(-hw, -1, -d, hw, h, 0);
  else {
    g.mat('timber').ao(0.5).floor(-hw, -back, hw, 0, 0, true); g.ao(1);
    const k = Math.max(2, Math.round(w / 2.5));
    for (let i = 0; i <= k; i++) { const x = -hw + 0.3 + (i * (w - 0.6)) / k; if (o.timber) { if (g.lod < 2) g.mat('timber').beam([x, -d * 1.1, -d - 0.2], [x, -0.1, -0.3], 0.3, 0.3, { skip: 'yY' }); } else { g.at(x, 0, -d); g.mat(st.trim); K.corbelFoot(g, 0.6, d * 0.95, d * 1.1, { taper: 0.8, back: -0.6 }); g.pop(); } }
    if (g.lod >= 2 && o.timber) g.mat('timber').taper(0, -d, -d, 0, w, 0.2, w, d, d / 2, 0, '');
  }
  g.at(0, h, -back / 2); shedRoof(C, { len: w, span: back, h: rh * (back / d), mat: roof, wall, eave: 0.45 }); g.pop();
  if (o.chimney) L.chimneyAt(C, hw * 0.5, h + rh * 0.5, -d * 0.6, rh + 3, 'stack', { shallow: true });
  g.pop();
  F.take(u - hw - 0.4, y0 - (o.ground ? 0 : d), u + hw + 0.4, y1of(y0, h, rh));
  W.occlude(F, u - hw, y0, u + hw, y0 + h + rh, 2.5, 0.85);
  W.streak(F, u - hw, u + hw, y0, 6, 0.7);
  C.count('leantos');
}
const y1of = (y0, h, rh) => y0 + h + rh * 1.3;

/** A course that runs for a stretch and stops. */
export function brokenCourse(C, B, F, y, seed, o = {}) {
  const len = F.len; let u = hash(seed, y, 1) * 8 - 4, i = 0;
  while (u < len) {
    const run = 8 + hash(seed, y, i + 10) * 22, gap = 4 + hash(seed, y, i + 40) * 14;
    const a = F.round ? u : Math.max(0, u), b = F.round ? u + run : Math.min(len, u + run);
    if (b - a > 3 && hash(seed, y, i + 80) < (o.k ?? 0.8)) {
      const heavy = hash(seed, y, i + 120) < 0.35, jog = hash(seed, y, i + 160) < 0.3 ? -0.5 : 0;
      W.course(C, B, F, y + jog, { u0: a, u1: b, s: heavy ? 0.32 : 0.22, kind: heavy ? 'band' : o.kind || 'string', h: 0.45, far: true, mat: o.mat });
    }
    u += run + gap; i++;
  }
}

/** Large ivy mass. Blind windows may be overgrown; real openings keep a margin. */
export function ivyMass(C, F, u0, w, y0, h, o = {}) {
  if (!C.rec) return;
  const holes = [];
  for (const q of F.holes) {
    const du = F.du(q.x, u0); if (du + q.op.w / 2 < -1 || du - q.op.w / 2 > w + 1 || q.y > y0 + h || q.y + q.op.h < y0) continue;
    if (fake(q) && o.overgrow !== false && hash(q.x, q.y, 8) < 0.6) continue;
    const m = q.win?.seeThrough ? 0.35 : 0.2;
    holes.push([du - q.op.w / 2 - m, q.y - y0 - m, du + q.op.w / 2 + m, q.y + q.op.h - y0 + m]);
  }
  const seed = hash(u0, y0, F.uoff + 3), d = o.d || 0, kind = o.kind || 'climb', species = o.species || 'ivy';
  if (F.round) { const n = F.N(u0); C.ivy.push({ o: [F.c[0], y0, F.c[1]], t: [n[1], -n[0]], n, w, h, seed, kind, radius: F.r + d, holes, lush: o.lush ?? 1, species }); }
  else C.ivy.push({ o: F.P(u0, y0, d), t: F.t, n: F.n, w, h, seed, kind, holes, lush: o.lush ?? 1, species });
}

/** Draw what is left of the sealed windows. */
export function sealMarks(C, B, F) {
  if (!C.rec || !F.sealed) return;
  const g = C.g, st = B.st;
  for (const s of F.sealed) {
    if (s.how === 'none' || !F.clear(s.x - s.w / 2, s.y, s.x + s.w / 2, s.y + s.h, 0.1) || !F.exposed(s.x, s.y + 1)) continue;
    const p = F.P(s.x, s.y, 1.2); if (C.site.blocked(p[0], p[2], 0.8, s.y, s.y + s.h, B.b, false)) continue;
    F.at(g, s.x, s.y, 0);
    if (s.how === 'block') { const [n, bw, bh] = s.kind === 'flat' ? ['blocked_f', 1.7, 2.5] : s.kind === 'round' ? ['blocked', 1.6, 3.2] : ['blocked_g', 1.5, 3.4]; C.put(n, 0, 0, 0, { s: [clamp(s.w / bw, 0.7, 1.8), clamp(s.h / bh, 0.7, 1.4), 1] }); }
    else L.xlight(C, hash(s.x, s.y) < 0.5 ? L.pairFor(st) : 'xwin_o', (hash(s.y, s.x) - 0.5) * 1.2, 0.9, 0, { s: 1.0 });
    g.pop(); F.take(s.x - s.w / 2, s.y, s.x + s.w / 2, s.y + s.h);
  }
}

// ------------------------------------------------------------------ composition for generic facades
function cols(F) {
  const hs = F.holes.filter((h) => h.win).sort((a, b) => a.x - b.x), out = [];
  for (const h of hs) { const c = out[out.length - 1]; if (c && h.x - c.u < 2.2) { c.holes.push(h); c.l = Math.min(c.l, h.x - h.op.w / 2); c.r = Math.max(c.r, h.x + h.op.w / 2); } else out.push({ u: h.x, l: h.x - h.op.w / 2, r: h.x + h.op.w / 2, holes: [h] }); }
  for (const c of out) { c.u = (c.l + c.r) / 2; c.hw = (c.r - c.l) / 2; c.holes.sort((a, b) => a.y - b.y); }
  return out;
}
/** Memoised decisions so every LOD builds the same thing. */
function decide(C, key, fn) { C._acc ||= new Map(); if (!C._acc.has(key)) C._acc.set(key, fn()); return C._acc.get(key); }

/** First pass on a planar facade, before buttresses: masses that may cover blind windows. */
export function accrete(C, B, F, o = {}) {
  const b = B.b, st = B.st, top = b.topY, y0 = B.skirtTop, seed = F.uoff + 0.53, strips = o.strips || [];
  if (F.round || F.len < 16 || top - y0 < 14) return strips;
  const floors = b.floors.map((f) => f.y).filter((y) => y >= y0 - 1 && y < top - 3);
  const plan = decide(C, F.key + 'a', () => {
    const out = [], cs = cols(F), taken = (a, c, m = 3) => strips.concat(out.map((q) => q.s)).some((s) => a < s[1] + m && c > s[0] - m);
    const order = cs.map((c, i) => [hash(seed, i, 1), i]).sort((a, c) => a[0] - c[0]);
    const lowAt = (u) => { let y = Math.max(y0, F.foot(u)); for (const q of F.used) if (q[0] < u + 2 && q[2] > u - 2 && q[1] < y0 + 3) y = Math.max(y, q[3] + 1); return y; };
    const nFake = F.holes.filter(fake).length + (F.sealed?.length || 0), nAll = F.holes.filter((h) => h.win).length + (F.sealed?.length || 0);
    const loose = nAll ? nFake / nAll : 1;
    // two-column bays and mid-height oriel bays
    let want = Math.max(F.len > 30 ? 1 : 0, (F.len > 60 ? 2 : F.len > 30 ? 1 : 0) + (o.more || 0) - strips.length);
    for (const [r, i] of order) {
      if (want <= 0) break;
      const two = r < 0.55 && cs[i + 1] && cs[i + 1].u - cs[i].u < 9.5, A = cs[i], Z = two ? cs[i + 1] : A;
      const gl = i ? A.l - cs[i - 1].r : A.l, gi = two ? i + 1 : i, gr = gi < cs.length - 1 ? cs[gi + 1].l - Z.r : F.len - Z.r;
      const edge = Math.min(1.5, Math.min(gl, gr) - 0.5); if (edge < 0.75) continue;
      const u = (A.l + Z.r) / 2, hw = (Z.r - A.l) / 2 + edge;
      if (taken(u - hw, u + hw, 2)) continue;
      const r2 = hash(seed, i, 2), nf = 2 + Math.floor(r2 * 2), lo = lowAt(u);
      const opts = floors.filter((y) => y > lo + 0.5 && y + 6 * nf <= top + 0.5);
      if (!opts.length) continue;
      for (let k = 0; k < 6; k++) {
        const toTop = !o.low && k % 3 === 1 && o.reach, ya = toTop ? Math.max(opts[opts.length - 1], top - 6 * nf) : o.low ? opts[k % Math.min(3, opts.length)] : opts[Math.floor(hash(seed, i, 10 + k) * opts.length)];
        const yb = toTop ? top + (o.up ?? 1.5) : Math.min(top - 0.3, ya + 6 * nf + 0.2), d = toTop ? 1.3 : 1.0 + r * 0.5;
        const crown = toTop ? (st.scots || r2 < 0.4 ? 'crow' : st.gothic && r2 > 0.7 ? 'battle' : 'gable') : r2 < 0.75 ? 'shed' : 'battle';
        if (!frontClear(C, B, F, u - hw, u + hw, d, ya - 1, yb + (toTop ? 5 : 1)) || hitsUsed(F, u - hw, ya - 1, u + hw, yb + 0.8)) continue;
        const spec = { d, crown, reach: o.reach, wall: r2 < 0.5 ? altOf(st) : undefined, tall: !two && r > 0.75, chimney: r > 0.6, pitch: two ? 0.6 : 0.85, merge: r2 < 0.7 };
        if (!bay(dry(C), B, F, u, hw, ya + 0.5, yb, spec)) continue;
        out.push({ t: 'bay', a: [u, hw, ya + 0.5, yb, spec], s: [u - hw - 0.5, u + hw + 0.5] }); want--; break;
      }
    }
    // stacks and turrets over blind columns or in gaps
    let more = (F.len > 50 ? 2 : 1) + (o.more || 0);
    const cands = [];
    cs.forEach((c, i) => { if (loose > 0.3) cands.push([hash(seed, i, 20), c.u, 4.2]); const nx = cs[i + 1] ? cs[i + 1].l : F.len; if (nx - c.r > 3.2) cands.push([hash(seed, i, 21) * 0.8, (c.r + nx) / 2, Math.min(5, nx - c.r - 0.6)]); if (i === 0 && c.l > 4) cands.push([hash(seed, i, 23), c.l / 2, Math.min(4.5, c.l - 1.5)]); });
    if (!cs.length) cands.push([0.5, F.len * (0.3 + hash(seed, 3) * 0.4), 4]);
    cands.sort((a, c) => a[0] - c[0]);
    for (const [r, u, w] of cands) {
      if (more <= 0) break;
      if (taken(u - w / 2, u + w / 2, 4)) continue;
      const lo = lowAt(u), r2 = hash(seed, u, 22);
      if (r2 < 0.45 && w >= 3.4) {
        const rr = clamp(w / 2 - 0.2, 1.6, 2.6), ya = Math.max(lo + rr * 2 + 1, o.low ? lo : top - 10 - r * 14), yb = o.low ? ya + 14 + r * 6 : top + 3 + r * 5;
        if (yb - ya < 8 || hitsReal(F, u - rr, ya - rr * 1.8, u + rr, yb + (o.low ? rr * 3 : 0), 0.25) || hitsUsed(F, u - rr, ya - rr, u + rr, yb) || !frontClear(C, B, F, u - rr, u + rr, rr * 1.4, ya - rr, yb + 4)) continue;
        cover(C, F, u - rr, ya - rr * 1.5, u + rr, yb + (o.low ? rr * 2.5 : 0));
        out.push({ t: 'turret', a: [u, ya, yb, rr], s: [u - rr - 0.5, u + rr + 0.5] }); more--;
      } else {
        const sw = clamp(w - 0.4, 2.4, 3.8), ground = lo <= y0 + 0.5 && F.gnd(u) > y0 - 4;
        for (const [ya, gr] of ground ? [[y0, true], [top - 18, false], [top - 12, false]] : [[Math.max(lo + 3, top - 24), false], [Math.max(lo + 3, top - 12), false]]) {
          if (top - ya < 10 || hitsReal(F, u - sw / 2, ya - (gr ? 0 : 3), u + sw / 2, top, 0.25) || hitsUsed(F, u - sw / 2, ya - 2, u + sw / 2, top) || !frontClear(C, B, F, u - sw / 2, u + sw / 2, 1.8, ya, top + 6)) continue;
          cover(C, F, u - sw / 2, ya - 2, u + sw / 2, top);
          out.push({ t: 'stack', a: [u, sw, ya, { w: sw, d: 1.5 + r * 0.6, ground: gr, up: (o.up2 ?? 6) * (0.8 + r * 0.4), knee: 0.35 + r2 * 0.3, wall: r < 0.4 ? altOf(st) : undefined }], s: [u - sw / 2 - 0.6, u + sw / 2 + 0.6] }); more--; break;
        }
      }
    }
    // lean-to
    if (hash(seed, 30) < 0.85 || o.more) for (let k = 0; k < 24; k++) {
      const w = 5 + hash(seed, k, 31) * 6, u = w / 2 + 1.5 + hash(seed, k, 32) * Math.max(0, F.len - w - 3), d = 2.2 + hash(seed, k, 33) * 1.2, h = 4.4;
      if (F.len < w + 4 || taken(u - w / 2, u + w / 2, 0.5)) continue;
      const lo = lowAt(u), ground = k < 8 && lo <= y0 + 0.5 && Math.abs(F.gnd(u) - y0) < 2.5;
      const ya = ground ? y0 : o.low ? floors.find((y) => y > lo + d + 0.5 + (k % 2) * 5) : floors[1 + Math.floor(hash(seed, k, 34) * Math.max(1, floors.length - 2))];
      if (ya === undefined || ya < lo + (ground ? -1 : d + 0.5) || ya + h + d > top) continue;
      if (hitsReal(F, u - w / 2, ya - (ground ? 0 : d), u + w / 2, ya + h + d, 0.3) || hitsUsed(F, u - w / 2, ya - 1, u + w / 2, ya + h + d) || !frontClear(C, B, F, u - w / 2, u + w / 2, d + 0.6, ya - 1, ya + h + d)) continue;
      if (ground) { const p = F.P(u, 0, d); if (C.site.navDist(p[0], p[2]) < 2 || (C.plan.courtyards || []).some((c) => Math.hypot(c.center[0] - p[0], c.center[1] - p[2]) < c.radius * 1.6)) continue; }
      cover(C, F, u - w / 2, ya - 1, u + w / 2, ya + h + d);
      out.push({ t: 'lean', a: [u, w, ya, h, d, { ground, timber: !ground && hash(seed, k, 35) < 0.6, chimney: hash(seed, k, 36) < 0.5 }], s: [u - w / 2, u + w / 2] }); break;
    }
    return out;
  });
  // later LODs must see the same reduced set of holes
  F.kept ||= F.holes.slice();
  for (const q of plan) {
    if (q.t === 'bay') bay(C, B, F, ...q.a);
    else if (q.t === 'turret') wallTurret(C, B, F, ...q.a);
    else if (q.t === 'stack') stack(C, B, F, q.a[0], q.a[2], top + 1, q.a[3]);
    else leanTo(C, B, F, ...q.a);
    if (q.t !== 'lean') strips.push(q.s);
  }
  return strips;
}
// a context that accepts and discards geometry, for testing whether a bay fits
let DRY = null;
function dry(C) {
  if (!DRY || DRY.src !== C) {
    const g = new C.g.constructor(256, 1);
    DRY = { src: C, g, rec: false, lod: 1, site: C.site, plan: C.plan, T: C.T, count() {}, put() {}, ice() {}, solid() {}, glows: [], counts: {} };
  }
  DRY.g.nv = 0; DRY.g.ni = 0; DRY.g.resetM();
  return DRY;
}

/** Second pass, after buttresses: pair up windows and grow ivy. */
export function accreteLate(C, B, F, o = {}) {
  const b = B.b, st = B.st, top = b.topY, seed = F.uoff + 0.91;
  const ws = F.holes.filter((h) => h.win && !h.win.hero && !h.op.round && h.op.h < 6).sort((a, c) => a.y - c.y || a.x - c.x);
  const used = new Set();
  for (const a of ws) {
    if (used.has(a)) continue;
    const row = Math.round((a.y - b.baseY) / 6), zone = Math.floor(a.x / 16);
    const mode = hash(seed, zone, Math.floor(row / 2));
    if (mode < 0.4) {
      const c = ws.find((q) => q !== a && !used.has(q) && Math.abs(q.y - a.y) < 0.6 && q.x > a.x && q.x - a.x < 9);
      if (c && !F.round && couple(C, B, F, a, c)) { used.add(a); used.add(c); continue; }
    }
    if (mode > 0.5 && mode < 0.85) { const side = mode < 0.65 ? -1 : mode < 0.75 ? 1 : 0; if (companions(C, B, F, a, side) || (side === 0 && companions(C, B, F, a, 1))) used.add(a); }
  }
  sealMarks(C, B, F);
  if (C.rec && o.ivy !== false) {
    const n = o.ivy ?? (B.f.has('ivy') ? 1 : hash(seed, 5) < (F.round ? 0.7 : F.len > 30 ? 0.5 : 0.2) ? 1 : 0);
    for (let i = 0, k = 0; i < 12 && k < n; i++) {
      const w = Math.min(F.len - 2, 12 + hash(seed, i, 6) * 14), u = F.round ? hash(seed, i, 7) * F.len : 1 + hash(seed, i, 7) * Math.max(0, F.len - w - 2);
      if (w < 8) break;
      let base = Math.max(B.skirtTop, F.foot(u + w / 2));
      for (const q of F.used) if (q[2] - q[0] > 12 && q[1] < base + 3 && q[3] < base + 14 && Math.abs(F.du((q[0] + q[2]) / 2, u + w / 2)) < (q[2] - q[0]) / 2) base = Math.max(base, q[3] - 1);
      const h = Math.min(top - base - 1.5, 16 + hash(seed, i, 8) * 20);
      if (h < 8 || !F.exposedRect(u + 2, base + 1, u + w - 2, base + h * 0.7)) continue;
      const p = F.P(u + w / 2, base + 4, 2.5); if (C.site.blocked(p[0], p[2], 1, base + 2, base + 8, b, false)) continue;
      ivyMass(C, F, u, w, base - 0.3, h, { species: hash(seed, i, 9) < 0.2 ? 'creeper' : 'ivy' }); k++;
    }
  }
}

/** Round towers: bays, stacks and turrets between or over the window columns. */
export function accreteRound(C, B, F) {
  const b = B.b, st = B.st, top = b.topY, y0 = B.skirtTop, seed = F.uoff + 0.27;
  if (top - y0 < 24 || F.r < 6) return;
  const floors = b.floors.map((f) => f.y).filter((y) => y >= y0 + 5 && y < top - 10);
  const plan = decide(C, F.key + 'r', () => {
    const out = [], cs = cols(F), near = (u, m) => out.some((q) => Math.abs(F.du(q.u, u)) < m);
    const order = cs.map((c, i) => [hash(seed, i, 1), c]).sort((a, c) => a[0] - c[0]);
    let nb = 2;
    for (const [r, c] of order) {
      if (!nb || !floors.length) break; if (near(c.u, 10)) continue;
      const hw = c.hw + 1.2, nf = 2 + (r < 0.5 ? 1 : 0), ya = floors[Math.floor(hash(seed, c.u, 2) * floors.length)], yb = Math.min(top - 1, ya + nf * 6);
      if (yb - ya < 10 || !frontClear(C, B, F, c.u - hw, c.u + hw, 1.2, ya - 2, yb + 2) || hitsUsed(F, c.u - hw, ya - 2, c.u + hw, yb + 2)) continue;
      const spec = { d: 1.1, crown: r < 0.7 ? 'shed' : 'battle', wall: r < 0.6 ? altOf(st) : undefined, tall: r > 0.7 };
      if (!bay(dry(C), B, F, c.u, hw, ya + 0.4, yb, spec)) continue;
      out.push({ t: 'bay', u: c.u, a: [c.u, hw, ya + 0.4, yb, spec] }); nb--;
    }
    let nt = 2;
    for (let i = 0; i < 16 && nt; i++) {
      const u = hash(seed, i, 3) * F.len, rr = 1.8 + hash(seed, i, 4) * 0.8, ya = top - 12 - hash(seed, i, 5) * 16, yb = ya + 12 + hash(seed, i, 6) * 10;
      if (ya < y0 + 8 || near(u, 12) || hitsReal(F, u - rr, ya - rr * 1.8, u + rr, yb + rr * 2, 0.6) || hitsUsed(F, u - rr, ya - rr, u + rr, yb)) continue;
      const p = F.P(u, 0, rr); if (C.site.blocked(p[0], p[2], rr + 0.5, ya - rr * 2, yb + rr * 3, b) || C.site.kept(p[0], p[2], rr, ya, yb) || C.site.coversWindow(p[0], p[2], rr + 0.5, ya - rr * 2, yb + rr * 3, { reach: 4, only: (w) => w.seeThrough && w.building !== B.id }) || !F.exposedRect(u - rr, ya - rr, u + rr, Math.min(yb, top))) continue;
      cover(C, F, u - rr, ya - rr * 1.6, u + rr, yb + rr * 2);
      out.push({ t: 'turret', u, a: [u, ya, yb, rr] }); nt--;
    }
    return out;
  });
  F.kept ||= F.holes.slice();
  for (const q of plan) { if (q.t === 'bay') bay(C, B, F, ...q.a); else wallTurret(C, B, F, ...q.a); }
}
export { hitsReal, hitsAny, cover, frontClear };
