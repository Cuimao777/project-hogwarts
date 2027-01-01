// Turrets and generic round towers.
import { TAU, clamp, hash, lerp } from '../core/geo.js';
import * as K from '../kit/parts.js';
import * as L from './kitlib.js';
import { opening, PROF } from '../kit/arch.js';
import { greatSpire, lanternStage, gableRoof, hipRoof, beacon } from './roofs.js';
import { isStoneRoof, styleOf, STYLES } from './styles.js';
import * as W from './walls.js';
import { foundation, BURY } from './found.js';
import { shapeSDF } from './site.js';
import { dressFacade } from './articulate.js';
import { crown as capCrown } from './caps.js';
import { accreteRound, accreteLate, brokenCourse } from './accrete.js';

const segs = (g, r) => (g.lod === 0 ? clamp(Math.round(r * 5), 10, 48) : g.lod === 1 ? clamp(Math.round(r * 2.5), 8, 24) : clamp(Math.round(r * 1.2), 6, 14));
export const ringProf = (r, prof) => prof.map((p) => [Math.max(0.01, r + p[0]), p[1], p[2]]);

/** Corbelled inverted cone under a turret, top at y=0. */
export function corbelCone(g, r, o = {}) {
  const H = o.h ?? r * 1.8, n = o.sides || segs(g, r), flat = !!o.sides, a0 = flat ? Math.PI / n : 0, r0 = o.r0 ?? r * 0.15;
  if (g.lod >= 2) { g.lathe([[r0, -H], [r, 0]], { seg: n, flat, a0 }); return H; }
  if (H > r * 2.2) { // long tapering pendant with a few moulded rings
    const p = [[0, -H - r * 0.6], [r * 0.12, -H - r * 0.3], [r * 0.1, -H]];
    const k = g.lod ? 3 : 5;
    for (let i = 1; i <= k; i++) { const t = i / k, rr = lerp(r * 0.25, r, Math.pow(t, 0.75)), y = -H + H * t; p.push([rr * 0.97, y - 0.5, 0.8], [rr + 0.12, y - 0.3], [rr + 0.12, y - 0.1], [rr, y]); }
    g.lathe(p, { seg: n, flat, a0, crease: 30, uv: 'y' }); return H;
  }
  const k = clamp(Math.round(H / 0.45), 3, g.lod ? 4 : 8), p = [[0, -H - r * 0.2], [r0, -H, 0.6]];
  for (let i = 0; i < k; i++) {
    const t0 = i / k, t1 = (i + 1) / k, f = (t) => lerp(r0, r, Math.pow(t, 0.8)), y0 = -H + H * t0, y1 = -H + H * t1;
    if (g.lod) p.push([f(t1), y1 - (y1 - y0) * 0.4, 0.8], [f(t1), y1]);
    else p.push([f(t0), y0, 0.6], [lerp(f(t0), f(t1), 0.7), y0 + (y1 - y0) * 0.2, 0.75], [f(t1), y0 + (y1 - y0) * 0.55], [f(t1), y1]);
  }
  g.lathe(p, { seg: n, flat, a0, onRing: (q, i, pt) => q.ao(pt[2] ?? 1), crease: 30 }); g.ao(1);
  return H;
}

/** Register a decorative turret during planning; attached to building B (emitted in its chunk) or free (B=null). */
export function addTurret(C, B, t) {
  t.st ||= B ? B.st : STYLES.earlyEnglish;
  if (B) { (B.turrets ||= []).push(t); t.pal ||= t.wall || t.mat ? undefined : B.pal; } else (C.freeTurrets ||= []).push(t);
  C.turrets.push(t);
  t.occ = C.site.occupy({ center: [t.x, t.z], radius: t.r, y0: t.y0 - (t.base === 'corbel' ? t.r * 1.8 : 0), y1: t.y1 + (t.roofH ?? t.r * 4) * 0.7 });
  return t;
}

/**
 * Free-standing or attached turret in world space.
 * t: {x,z,r,y0,y1,roofH,base:'corbel'|'ground'|'none',sides,kind,st,mat,wall,face (yaw of outward dir),wins,crown}
 */
export function turret(C, t) {
  const g = C.g, st = t.st, r = t.r, H = t.y1 - t.y0, sides = t.sides || 0, n = sides || segs(g, r), a0 = sides ? Math.PI / sides : 0;
  const wall = t.wall || st.wall, trim = t.trim || st.trim, mat = t.mat || st.spire;
  const kind = t.kind || (sides ? 'spire' : st.turretRoof === 'spire' ? 'cone' : st.turretRoof);
  const lo = { seg: n, flat: !!sides, a0, uv: 'y' };
  const seed = hash(t.x, t.z, t.y0);
  g.at(t.x, t.y0, t.z);
  const prevPal = C.pal; C.pal = t.pal || C.T.palette(wall, trim, isStoneRoof(mat) ? st.roof : mat, trim);
  g.mat(wall);
  let yb = 0;
  if (t.base === 'corbel') { g.mat(t.corbelH > r * 2.2 ? wall : trim); corbelCone(g, r, { sides, h: t.corbelH }); g.mat(wall); }
  else if (t.base === 'ground') {
    const gy = t.gy ?? C.site.ground(t.x, t.z); yb = Math.min(0, gy - t.y0) - BURY;
    const fl = clamp((t.y0 - gy) * 0.12, 0.3, r * 0.6);
    g.mat(t.y0 - gy > 6 ? 'footing' : wall).lathe([[r + fl, yb], [r + fl, Math.min(-0.5, gy - t.y0)], [r + 0.25, 0.6], [r, 1.2]], lo); g.mat(wall);
    C.pillar(0, yb, 0, r, H - yb);
  }
  const top = H, over = t.over ?? (kind === 'witch' || t.crown === 'battle' || t.crown === 'open' || t.crown === 'caphouse' ? clamp(r * 0.18, 0.25, 0.7) : 0);
  g.lathe([[r, 0], [r, top - (over ? 1.5 : 0.3)]], lo);
  if (over) { g.mat(trim).lathe(ringProf(r, PROF.corbelCourses(top - 0.6, over, 3, g.lod)), lo); g.mat(wall).lathe([[r + over, top - 0.6], [r + over, top]], lo); }
  else g.lathe([[r, top - 0.3], [r, top]], lo);
  g.mat(trim);
  if (g.lod < 2) {
    g.lathe(ringProf(r + over, PROF.cornice(top, clamp(r * 0.12, 0.15, 0.4), Math.max(1, g.lod), -0.5)), lo);
    for (let y = top - 7; y > 3; y -= t.every || 9) g.lathe(ringProf(r, PROF.string(y, 0.14, 1)), lo);
    if (t.base === 'corbel') g.lathe(ringProf(r, PROF.roll(0.1, 0.14, 1)), lo);
  }
  // lights
  if (C.rec && t.wins !== false) {
    const face = t.face ?? seed * TAU, spread = t.spread ?? (t.face === undefined ? TAU : 3.6);
    const apo = sides ? r * Math.cos(Math.PI / sides) : r;
    const name = r < 2.2 ? 'slit' : L.xwinFor(st);
    if (t.planWins?.length) for (const w of t.planWins) {
      const a = Math.atan2(w.normal[0], w.normal[2]); if (w.sill < t.y0 + 0.5 || w.sill + 2 > t.y1) continue;
      g.at(Math.sin(a) * (apo - 0.05), w.sill - t.y0, Math.cos(a) * (apo - 0.05), a); L.xlight(C, name === 'slit' ? 'xwin' : name, 0, 0, 0, { s: 0.9, group: w.lightGroup }); g.pop();
    }
    else {
      let i = 0;
      for (let y = top - 4.2; y > Math.max(1, (t.winFrom ?? t.y0) - t.y0); y -= t.winEvery || 6.5, i++) {
        const cnt = spread > 6 ? (r > 3 ? 3 : 2) : 1;
        for (let k = 0; k < cnt; k++) {
          let a = spread > 6 ? face + ((k + (i % 2) * 0.5) / cnt) * TAU : face + ((i % 3) - 1) * spread * 0.3;
          if (sides) a = a0 + (Math.round((a - a0) / (TAU / sides) - 0.5) + 0.5) * (TAU / sides);
          const wx = t.x + Math.sin(a) * (r + 1), wz = t.z + Math.cos(a) * (r + 1);
          if (C.site.solidAt(wx, t.y0 + y + 1, wz)) continue;
          g.at(Math.sin(a) * (apo - 0.06), y, Math.cos(a) * (apo - 0.06), a);
          L.xlight(C, r > 4 && i === 0 ? 'xwin_b' : name, 0, r > 4 && i === 0 ? -1.5 : 0.5, 0, { s: r > 4 && i === 0 ? 0.9 : clamp(r / 2.6, 0.8, 1.3), lit: t.lit ?? 0.6 });
          g.pop();
        }
      }
    }
  }
  // crown
  const rh = t.roofH ?? r * 4;
  g.at(0, top, 0);
  const so = { kind, sides: sides || (kind === 'spire' || kind === 'needle' ? 8 : 0), mat, trim, crockets: t.crockets ?? (st.id === 'decorated' && isStoneRoof(mat) && r > 2), tiers: t.tiers ?? (r > 3.2 ? 1 : 0), flag: t.flag, vane: t.vane, fs: t.fs, keepFlag: t.keepFlag };
  if (t.crown === 'battle' || t.crown === 'open') {
    const R = r + over;
    g.mat(wall).lathe([[R, 0], [R, 1.0], [R - 0.45, 1.0], [R - 0.45, 0]], lo);
    g.mat('flags').lathe([[R - 0.45, 0.02], [0, 0.02]], lo);
    if (C.rec) { const m = Math.max(5, Math.round((TAU * R) / 2.2)); for (let i = 0; i < m; i++) { const a = (i / m) * TAU; g.at(Math.sin(a) * R, 1.0, Math.cos(a) * R, a); L.merl(C, 0, 0, 0, (TAU * R) / m * 0.62, st.merlon, 0.9); g.pop(); } }
    if (t.perch !== false) L.perch(C, 0, 1.0, R - 0.22, ['roof']);
    if (t.crown === 'battle') { g.mat(wall).lathe([[r * 0.72, 0], [r * 0.72, r * 0.8]], lo); g.move(0, r * 0.8, 0); greatSpire(C, r * 0.8, rh, so); }
    else if (t.flag !== undefined) L.flagAt(C, 0, 0, 0, 8, 5, t.flag, t.keepFlag);
    else if (t.fire) L.brazierAt(C, 0, 0, 0, { s: 1.3 });
  } else if (t.crown === 'lantern') {
    const lr = r * 0.8, lh = r * 1.6;
    g.mat(trim).lathe([[r + over, 0], [0, 0]], lo);
    lanternStage(C, lr, lh, { wall, trim, open: !!t.open, pins: r * 1.6, lit: 1, gain: t.group || seed < 0.3 ? 1.6 : undefined, glow: 1.5, group: t.group });
    if (t.open) { beacon(C, lr * 0.4, lh * 0.6, { group: t.group }); L.lamp(C, 0, lh * 0.45, 0, { i: 60, r: 30, max: 1500, glow: 3 }); }
    g.move(0, lh, 0); greatSpire(C, lr * 1.12, rh, so);
  } else if (t.crown === 'helm' || t.crown === 'hoard' || t.crown === 'pepper' || t.crown === 'caphouse') {
    const R = r + over, cw = wall === 'harl' ? 'towerhouse' : wall;
    g.mat(t.crown === 'hoard' ? 'timber' : 'flags').lathe([[R, 0.02], [0, 0.02]], lo);
    if (t.crown === 'caphouse') {
      g.mat(wall).lathe([[R, 0], [R, 1.0], [R - 0.45, 1.0], [R - 0.45, 0]], lo);
      if (C.rec) { const m = Math.max(5, Math.round((TAU * R) / 2.2)); for (let i = 0; i < m; i++) { const a = (i / m) * TAU; g.at(Math.sin(a) * R, 1.0, Math.cos(a) * R, a); L.merl(C, 0, 0, 0, (TAU * R) / m * 0.62, st.merlon, 0.9); g.pop(); } }
    }
    capCrown(C, t.crown, R, rh, { wall: cw, trim, mat: t.crown === 'hoard' && !t.mat ? 'shingle' : isStoneRoof(mat) ? st.roof : mat, sides, flag: t.flag, vane: t.vane, keepFlag: t.keepFlag, yaw: t.face ?? seed * 3, win: t.crown === 'caphouse' ? L.pairFor(st) : r > 3.5 ? L.pairFor(st) : 'xwin_o', chimney: st.scots ? 'stack' : st.chimney, drop: t.drop });
  } else {
    greatSpire(C, r + over + (sides ? 0.12 : 0.3), rh, so);
    if (C.rec && !sides && r > 2.4) for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU, b = a + TAU / 8, R = r + over + 0.3; C.ice([Math.sin(a) * R, -0.05, Math.cos(a) * R], [Math.sin(b) * R, -0.05, Math.cos(b) * R], 0.7); }
    if (t.pins && sides) for (let i = 0; i < sides; i += 2) { const a = a0 + (i / sides) * TAU; L.pin(C, Math.sin(a) * r, -0.5, Math.cos(a) * r, t.pins, st.pinnacle || 'needle'); }
  }
  g.pop();
  g.pop();
  C.pal = prevPal; C.count('turrets');
}

// ------------------------------------------------------------------ generic round tower
/** Round battlement crown on facade F. */
export function roundCrown(C, B, F, y, o = {}) {
  const g = C.g, st = B.st, out = o.out ?? 0.9;
  if (out > 0.3) {
    if (o.courses) { g.mat(st.trim); F.mould(g, 0, F.len, PROF.corbelCourses(y - 0.8, out, o.courses, g.lod)); g.mat(st.wall); F.mould(g, 0, F.len, [[out, y - 0.8], [out, y]]); }
    else W.machicolate(C, B, F, y, { out, h: o.h ?? 2.4, pitch: o.pitch ?? 1.3, spans: [[0, F.len]] });
  } else { g.mat(st.trim); F.mould(g, 0, F.len, PROF.cornice(y, 0.5, g.lod)); }
  if (o.rail === 'balustrade') roundRail(C, B, F.c[0], y, F.c[1], F.r + out, o);
  else if (o.rail !== 'none') W.parapet(C, B, F, y, { out, spans: [[0, F.len]], mw: o.mw ?? 1.8, mh: o.mh ?? 1.2, kind: o.kind, skip: o.skip });
  if (out > 0.3) iceRing(C, F, y - (o.courses ? 0.8 : 0.55), out, 0.8);
  g.mat(o.floor || 'flags').lathe([[F.r + out - 0.3, y + 0.02], [0, y + 0.02]], { x: F.c[0], z: F.c[1], seg: segs(g, F.r) });
  return F.r + out;
}
export function roundRail(C, B, x, y, z, R, o = {}) {
  const g = C.g, n = Math.max(8, Math.round((TAU * R) / 4)), w = 2 * R * Math.sin(Math.PI / n), ap = R * Math.cos(Math.PI / n);
  for (let i = 0; i < n; i++) {
    const a = ((i + 0.5) / n) * TAU;
    if (o.skipA && o.skipA(a)) continue;
    g.at(x + Math.sin(a) * ap, y, z + Math.cos(a) * ap, a);
    if (o.rail === 'iron') K.railing(g, -w / 2, w / 2, 0, -0.15, 1.2, { spikes: true, ornate: true });
    else K.balustrade(g, -w / 2, w / 2, 0, 0, { trim: B.st.trim, h: o.rh ?? 1.3, kind: o.rk || 'gothic' });
    g.pop();
  }
}

/** Projecting gallery ring around a round facade at walk level y. */
export function gallery(C, B, F, y, o = {}) {
  const g = C.g, st = B.st, out = o.out ?? 1.8, drop = o.drop ?? 3;
  g.mat(st.trim);
  F.mould(g, 0, F.len, g.lod < 2 ? [[-0.05, y - drop, 0.6], [out * 0.3, y - drop * 0.7, 0.7], [out * 0.35, y - drop * 0.6], [out * 0.7, y - drop * 0.35, 0.8], [out, y - 0.6], [out + 0.1, y - 0.4], [out + 0.1, y]] : [[-0.05, y - drop, 0.6], [out, y - 0.5], [out, y]]);
  g.mat('flags'); F.mould(g, 0, F.len, [[out + 0.1, y], [-0.05, y]]);
  if (o.rail === 'battle') W.parapet(C, B, F, y, { out, spans: [[0, F.len]], sill: 0.9, mh: 0.9 });
  else roundRail(C, B, F.c[0], y, F.c[1], F.r + out, o);
  if (C.rec) {
    const n = Math.round((TAU * F.r) / (o.pitch ?? 2.2));
    for (let i = 0; i < n; i++) { const u = (i / n) * F.len; if (!F.clear(u - 0.3, y - drop - 1.5, u + 0.3, y, 0)) continue; F.at(g, u, y - drop * 0.45, 0); C.put('corbel', 0, 0, 0, { s: [1.3, (drop * 0.9) / 1.4, (out * 0.8) / 0.8] }); g.pop(); }
    if (o.lamps) for (let i = 0; i < o.lamps; i++) { F.at(g, ((i + 0.5) / o.lamps) * F.len, y, out - 0.15); C.put('lhead', 0, 1.75, 0, { group: 'castle:lamps' }); L.lamp(C, 0, 1.9, 0.3, { light: i % 2 === 0, i: 20, r: 16, max: 900 }); g.pop(); }
  }
  W.streak(F, 0, F.len, y - drop, 6, 0.6);
  iceRing(C, F, y - 0.5, out);
}
/** Icicle runs around a round facade. */
export function iceRing(C, F, y, out, k = 1) {
  if (!C.rec || !F.round) return; const n = Math.max(8, Math.round(F.len / 5));
  for (let i = 0; i < n; i++) C.ice(F.P((i / n) * F.len, y, out), F.P(((i + 1) / n) * F.len, y, out), k);
}

/** Angles (as u) midway between window columns of a round facade. */
export function gaps(F, y0, y1, minW = 1.5) {
  const hs = F.holes.filter((h) => h.y < y1 && h.y + h.op.h > y0).map((h) => [h.x - h.op.w / 2, h.x + h.op.w / 2]).sort((a, b) => a[0] - b[0]);
  if (!hs.length) return [[0, F.len]];
  const m = [hs[0].slice()];
  for (const h of hs.slice(1)) { const l = m[m.length - 1]; if (h[0] <= l[1]) l[1] = Math.max(l[1], h[1]); else m.push(h.slice()); }
  const out = [];
  for (let i = 0; i < m.length; i++) { const a = m[i][1], b = i + 1 < m.length ? m[i + 1][0] : m[0][0] + F.len; if (b - a >= minW) out.push([a, b]); }
  return out;
}

/** Vertical ribs / buttresses in the gaps of a round tower over [y0,y1]. */
export function ribs(C, B, F, y0, y1, o = {}) {
  const g = C.g, st = B.st, w = o.w ?? 1.2, d = o.d ?? 1.0, max = o.max ?? 12;
  let G = gaps(F, y0, y1, w + 0.8);
  let us = [];
  for (const [a, b] of G) { const k = Math.max(1, Math.floor((b - a) / (o.every ?? 9))); for (let i = 0; i < k; i++) us.push(a + ((i + 0.5) * (b - a)) / k); }
  if (us.length > max) { const s = us.length / max; us = Array.from({ length: max }, (_, i) => us[Math.floor(i * s)]); }
  const placed = [];
  for (const u of us) {
    let ya = y0; while (ya < y1 - 4 && !F.exposed(u, ya + 0.5)) ya += 2;
    if (y1 - ya < 5 || !F.exposed(u, y1 - 1)) continue;
    const p = F.P(u, 0, d); if (C.site.kept(p[0], p[2], w, ya, y1)) continue;
    F.at(g, u, ya, 0);
    const fall = ya - F.gnd(u), grounded = B.grounded && ya <= y0 + 0.1 && fall < Math.max(3, d * 1.8 + 4);
    const top = K.buttress(g, { w, d, h: y1 - ya, kind: o.kind || st.buttress || 'stepped', wall: o.wall || st.wall, trim: st.trim, drop: grounded ? Math.max(6, fall + 4) : 0, ground: grounded ? Math.min(0, -fall) : 0, top: o.top || (o.pin ? 'flat' : 'slope'), stages: o.stages });
    if (!grounded && o.corbel !== false) { g.mat(st.trim); K.corbelFoot(g, w, d, Math.min(d * 1.6 + 0.5, 6), { back: -0.4, taper: 0.6 }); }
    if (o.pin) L.pin(C, 0, top.y, top.z, o.pin, st.pinnacle || 'needle', { w: Math.min(w, top.w || w) });
    g.pop(); F.take(u - w / 2, ya, u + w / 2, y1); placed.push(u);
  }
  return placed;
}

export function towerBody(C, B, o = {}) {
  const b = B.b, st = B.st, F = B.F[0], top = o.top ?? b.topY;
  const y0 = B.grounded ? B.skirtTop : b.baseY;
  for (const f of B.F) {
    W.weather(C, B, f, Math.max(B.foot, f.gmin - 4), top);
  }
  foundation(C, B, o.found || {});
  for (const f of B.F) {
    const zones = o.zones || [[y0, top, st.wall]];
    for (const z of zones) W.skin(C, B, f, z[0], z[1], z[2], { tint: z[3] });
    W.openings(C, B, f);
  }
  return F;
}

export function buildTower(C, B) {
  const g = C.g, b = B.b, st = B.st, f = new Set(b.features), r = b.radius, top = b.topY, [x, z] = b.center;
  const seed = hash(x, z, 3);
  // taller towers show their building campaigns in the stone
  const H0 = top - B.skirtTop, fls = b.floors.map((q) => q.y).filter((y) => y > B.skirtTop + 10 && y < top - 10);
  let zones = null, camp = [];
  if (H0 > 40 && fls.length > 2) {
    const alt = { founders: 'romanesque', romanesque: 'founders', earlyEnglish: 'romanesque', decorated: 'earlyEnglish', perpendicular: 'decorated', towerhouse: 'rubble', baronial: 'towerhouse' }[st.id];
    const a = fls[Math.floor(fls.length * (0.2 + seed * 0.2))], c = fls[Math.min(fls.length - 1, Math.floor(fls.length * (0.65 + seed * 0.25)))];
    zones = [[B.skirtTop, a, alt], [a, c, st.wall], [c, top, st.wall, seed < 0.5 ? [1.1, 1.08, 1.04] : [0.9, 0.9, 0.92]]];
    camp = [a, c];
  }
  const F = towerBody(C, B, { zones });
  const y0 = B.skirtTop;
  if (F.round) {
    // oversailing girdles at campaign breaks
    for (const y of camp) {
      const free = F.holes.every((h) => h.y > y + 0.6 || h.y + h.op.h < y - 1.4);
      const o = free ? 0.6 : 0.3;
      g.mat(st.trim);
      for (const [a, c] of F.spans(0, F.len, y - 1.0, y + 0.3, { min: 3 })) { F.mould(g, a, c, free ? [...PROF.corbelCourses(y - 0.3, o, 3, g.lod), [o, y + 0.1], [-0.05, y + 0.5]] : PROF.band(y - 0.3, 0.5, o, g.lod)); W.streak(F, a, c, y - 1, 6, 0.55); }
    }
    // chimney breasts and applied stair shafts in the gaps
    if (H0 > 30 && !st.gothic) {
      const G = gaps(F, lerp(y0, top, 0.3), top - 2, 3.4).sort((p, q) => q[1] - q[0] - (p[1] - p[0]));
      let n = 0;
      for (const [a, c] of G) {
        if (n >= 2) break; const u = (a + c) / 2, ya = Math.max(lerp(y0, top, 0.3), F.foot(u) + 4), p = F.P(u, 0, 2);
        if (top - ya < 12 || C.site.blocked(p[0], p[2], 2, ya, top + 8, b) || C.site.kept(p[0], p[2], 2, ya, top)) continue;
        F.at(g, u, ya, 0); const hh = top - ya, wall = st.wall === 'harl' ? 'rubble' : st.wall;
        g.mat(wall).box(-1.4, 0, -0.6, 1.4, hh * 0.5, 1.1, 'zyY');
        g.taper(0, 0.25, hh * 0.5, hh * 0.5 + 2, 2.8, 1.7, 1.9, 1.5, -0.1, 0, '');
        g.box(-0.95, hh * 0.5 + 2, -0.6, 0.95, hh + 1.5, 0.9, 'zyY');
        g.mat(st.trim); K.corbelFoot(g, 2.8, 1.1, 3, { back: -0.6, taper: 0.5 });
        L.chimneyAt(C, 0, hh + 1.5, 0.2, 8 + seed * 5, st.scots ? 'stack' : 'square', { s: 1.3, shallow: true });
        g.pop(); F.take(u - 1.5, ya - 3, u + 1.5, top); n++;
      }
    }
    accreteRound(C, B, F);
    // courses
    const every = f.has('setbacks') ? 3 : st.courseEvery + 1;
    b.floors.forEach((fl, i) => { if (i && fl.y > y0 + 3 && fl.y < top - 4 && i % every === 0) brokenCourse(C, B, F, fl.y - 0.1, F.uoff, { kind: st.course }); });
    if (st.gothic || f.has('cliff_roots')) ribs(C, B, F, y0, lerp(y0, top, 0.55), { w: 1.4, d: 1.8, max: 6, pin: st.gothic ? 5 : 0, kind: st.buttress || 'raking' });
  } else {
    for (const q of B.F) {
      b.floors.forEach((fl, i) => { if (i && i % 2 === 0) W.course(C, B, q, fl.y - 0.1, { s: 0.22 }); });
      // corner buttress
      const p = q.P(0, 0, 0), dx = p[0] - x, dz = p[2] - z, l = Math.hypot(dx, dz);
      let ya = y0; while (ya < top - 6 && C.site.solidAt(p[0] + dx / l * 1.5, ya + 1, p[2] + dz / l * 1.5, b)) ya += 3;
      if (top - ya > 8) { g.wall(p[0], ya, p[2], dx / l, dz / l); const t = K.buttress(g, { w: 1.6, d: 2.6, h: top - ya, kind: 'gabled', wall: st.wall, trim: st.trim, drop: ya === y0 ? 20 : 0, top: 'flat' }); L.pin(C, 0, t.y, t.z, 9, 'crocketed', { w: 1.3 }); g.pop(); }
    }
  }
  towerRoof(C, B, seed);
  if (F.round && C.rec && top - y0 > 30) { let k = 0; for (const [a, c] of gaps(F, top - 16, top - 3, 3.2)) { if (k >= (seed < 0.5 ? 1 : 2)) break; const u = (a + c) / 2, p = F.P(u, top - 8, 3); if (C.site.blocked(p[0], p[2], 1.5, top - 16, top, b)) continue; if (W.banner(C, F, u, top - 4, 2.6, 10, Math.floor(seed * 4), 0.6)) k++; } }
  for (const q of B.F) { accreteLate(C, B, q); dressFacade(C, B, q); W.scatter(C, B, q, Math.max(b.baseY, y0), top - 3, { density: 320 }); }
}

export function towerRoof(C, B, seed) {
  const g = C.g, b = B.b, st = B.st, f = new Set(b.features), r = b.radius, top = b.topY, [x, z] = b.center, F = B.F[0], rh = b.roof.height;
  const mat = st.spire, house = Math.floor(seed * 4);
  const deco = st.standard ? { flag: house, keepFlag: st.standard } : seed < 0.35 ? { flag: house } : seed < 0.7 ? { vane: Math.floor(seed * 40) % 4 } : {};
  if (!F.round) { // faceted
    W.ringMould(C, B, top, PROF.cornice(top, 0.6, g.lod, -1));
    for (const q of B.F) { q.at(g, 0, top, 0); K.balustrade(g, 0.5, q.len - 0.5, 0, 0.2, { trim: st.trim, h: 1.4 }); g.pop(); }
    g.at(x, top, z); g.mat('lead').lathe([[r, 0], [0, 0]], { seg: b.facets, a0: Math.PI / 2 - Math.PI / b.facets });
    // skirt roof
    g.mat(isStoneRoof(mat) ? st.roof : mat).lathe([[r * 0.95, 0], [r * 0.5, 8]], { seg: 8, a0: Math.PI / 8, flat: true, faceUV: true });
    for (let i = 0; i < 8; i += 2) { const a = Math.PI / 8 + ((i + 0.5) / 8) * TAU; L.xlight(C, 'lucarne_c', Math.sin(a) * r * 0.72, 2.2, Math.cos(a) * r * 0.72, { yaw: a, s: 1.3 }); }
    g.move(0, 7.5, 0); lanternStage(C, r * 0.4, 7, { wall: st.wall, trim: st.trim, pins: 5, pinKind: 'crocketed', gablets: true, lit: 0.9 });
    g.move(0, 7, 0); greatSpire(C, r * 0.43, rh - 10, { mat, trim: st.trim, tiers: 1, ...deco, fs: 1.6 });
    g.pop(); return;
  }
  const cap = st.cap, co = { wall: st.wall === 'harl' ? 'towerhouse' : st.wall, trim: st.trim, mat, yaw: seed * 3, win: L.pairFor(st), chimney: st.scots ? 'cluster' : 'twin', ...deco };
  if (cap === 'hoard' && !f.has('lantern')) {
    g.mat(st.trim); F.mould(g, 0, F.len, PROF.band(top - 0.6, 0.6, 0.3, g.lod));
    g.at(x, top, z); g.mat('timber').lathe([[r, 0], [0, 0]], { seg: 16 });
    capCrown(C, 'hoard', r, rh * 1.15, { ...co, mat: mat === 'stoneslate' ? 'shingle' : mat, hh: 5, out: 1.8, drop: Math.max(1.5, Math.min(3.4, top - F.maxTop - 0.5)) });
    g.pop(); return;
  }
  if (cap === 'helm' || cap === 'caphouse' || cap === 'pepper') {
    roundCrown(C, B, F, top, { out: 0.8, courses: st.scots ? 5 : 0, h: 2.4 });
    g.at(x, top, z);
    if (cap === 'caphouse') capCrown(C, cap, r, rh, { ...co, wh: r * 0.8, gh: r * 1.25 });
    else if (cap === 'helm') capCrown(C, cap, r, rh * 1.1, { ...co, drum: r * 0.7, hw: r * 0.74 });
    else capCrown(C, cap, r * 0.75, rh * 1.2, co);
    g.pop(); return;
  }
  if (b.roof.form === 'battlement') {
    roundCrown(C, B, F, top, { out: 1.1, h: 3, mw: 2.2, mh: 1.4 });
    g.at(x, top, z);
    L.brazierAt(C, r * 0.4, 0, r * 0.3, { s: 1.5 }); L.brazierAt(C, -r * 0.4, 0, r * 0.2, { s: 1.5 });
    L.flagAt(C, 0, 0, 0, 12, 7, b.id.includes('slytherin') ? 1 : 4, true);
    g.pop(); return;
  }
  const spire = b.roof.form === 'spire';
  if (f.has('lantern')) {
    if (cap === 'hoard') { // timber watch gallery carrying the beacon
      g.mat(st.trim); F.mould(g, 0, F.len, PROF.band(top - 0.6, 0.6, 0.3, g.lod));
      g.at(x, top, z); g.mat('timber').lathe([[r + 1.2, 0], [0, 0]], { seg: 12 });
      lanternStage(C, r * 0.8, 6, { sides: 10, wall: 'timber', trim: 'timber', open: true, fill: 0.6, arch: 'flat', base: false });
      beacon(C, 1.5, 4.2); L.lamp(C, 0, 3.2, 0, { i: 120, r: 45, max: 2500, glow: 5 });
      g.move(0, 6, 0); greatSpire(C, r * 0.95, rh * 0.9, { mat, kind: 'flare', sides: 0, tiers: 0 });
      g.pop(); return;
    }
    roundCrown(C, B, F, top, { out: 0.8 });
    g.at(x, top, z);
    const lr = r * 0.62, lh = 8;
    lanternStage(C, lr, lh, { wall: st.wall, trim: st.trim, open: true, pins: 6, fill: 0.62, arch: st.gothic ? 'gothic' : 'round' });
    beacon(C, Math.min(1.6, lr * 0.4), 5);
    L.lamp(C, 0, 3.6, 0, { i: 120, r: 45, max: 2500, glow: 5 });
    g.move(0, lh, 0); greatSpire(C, lr * 1.15, rh - 4, { mat, trim: st.trim, kind: st.gothic ? 'spire' : 'cone', sides: st.gothic ? 8 : 0, tiers: 0, crockets: false });
    g.pop(); return;
  }
  if (spire && st.gothic) {
    roundCrown(C, B, F, top, { out: 0.6, rail: st.id === 'earlyEnglish' ? undefined : 'balustrade', h: 1.8 });
    g.at(x, top, z);
    const lr = r * 0.74, lh = r * 1.1;
    lanternStage(C, lr, lh, { wall: st.wall, trim: st.trim, pins: r * 1.1, pinKind: st.pinnacle, gablets: st.id !== 'perpendicular', crockets: st.id === 'decorated', arch: st.id === 'perpendicular' ? 'tudor' : 'lancet' });
    for (let i = 0; i < 8; i++) { const a = Math.PI / 8 + (i / 8) * TAU; if (i % 2 === 0) L.pin(C, Math.sin(a) * (r + 0.3), top * 0 + 1, Math.cos(a) * (r + 0.3), 5, st.pinnacle); }
    g.move(0, lh, 0);
    greatSpire(C, lr * 1.05, rh, { mat, trim: st.trim, kind: st.id === 'perpendicular' ? 'ogee' : 'spire', crockets: st.id === 'decorated', bands: isStoneRoof(mat) ? [0.35, 0.65] : null, ...deco });
    g.pop(); return;
  }
  if (st.scots || f.has('bartizans') || f.has('corbelled_parapet')) {
    roundCrown(C, B, F, top, { out: 0.8, courses: st.scots ? 5 : 0, h: 2.4 });
    g.at(x, top, z);
    const ir = r * (b.roof.inset ? 1 - b.roof.inset / r : 0.78), ih = f.has('setbacks') ? r * 0.75 : 3;
    const n = segs(g, ir);
    g.mat(st.wall).lathe([[ir, 0], [ir, ih]], { seg: n, uv: 'y' });
    g.mat(st.trim).lathe(ringProf(ir, PROF.cornice(ih, 0.3, g.lod)), { seg: n });
    if (C.rec && ih > 4) for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU + seed; g.at(Math.sin(a) * (ir - 0.05), ih * 0.25, Math.cos(a) * (ir - 0.05), a); L.xlight(C, L.xwinFor(st), 0, 0, 0, { s: 1.4 }); g.pop(); }
    // chimney through the parapet
    if (st.scots || st.id === 'founders') L.chimneyAt(C, Math.sin(seed * 6) * (r - 0.6), 0, Math.cos(seed * 6) * (r - 0.6), ih + 7, st.scots ? 'stack' : 'square', { yaw: seed * 6, s: 1.3 });
    g.move(0, ih, 0);
    greatSpire(C, ir + 0.6, cap ? rh * 0.95 : rh, { mat, trim: st.trim, kind: cap || (st.scots ? 'witch' : 'cone'), sides: 0, tiers: r > 8 ? 2 : 1, lucarnes: r > 8 ? 6 : 4, ...deco });
    g.pop(); return;
  }
  // plain eaved cone
  g.mat(st.trim); F.mould(g, 0, F.len, PROF.cornice(top, 0.45, g.lod));
  if (C.rec) { const n = Math.round(F.len / 1.0); for (let i = 0; i < n; i++) { F.at(g, (i / n) * F.len, top - 0.7, 0); C.put('corbel_s', 0, 0, 0, { s: 1.3 }); g.pop(); } iceRing(C, F, top - 0.1, 0.7); }
  g.at(x, top, z); greatSpire(C, r + 0.7, rh, { mat, trim: st.trim, kind: cap || 'cone', sides: 0, tiers: 1, ...deco }); g.pop();
}
