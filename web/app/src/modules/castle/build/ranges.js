// Generic rectangular ranges and square towers.
import { TAU, clamp, hash, lerp } from '../core/geo.js';
import * as K from '../kit/parts.js';
import * as L from './kitlib.js';
import { opening, PROF } from '../kit/arch.js';
import * as W from './walls.js';
import { foundation, BURY } from './found.js';
import { gableRoof, hipRoof, shedRoof, greatSpire, lanternStage, fleche, broachSpire, slope } from './roofs.js';
import { turret } from './towers.js';
import { isStoneRoof, STYLES } from './styles.js';
import { composeFacade, dressFacade, columns } from './articulate.js';
import { gapLines, composeOrders } from './orders.js';
import { accrete, accreteLate, brokenCourse } from './accrete.js';
import { stackCluster } from './caps.js';

const SPACING = { round: 7.5, lancet: 6.5, gothic: 7.5, tudor: 7, mullion: 7.5 };

/** Push the roof frame (X along ridge). Returns {len, span, long:[F,F], ends:[F,F]}. */
export function roofFrame(C, B, y = B.b.topY) {
  const b = B.b, alongZ = b.roof.axis === 'z';
  C.g.at(b.center[0], y, b.center[1], b.yaw + (alongZ ? Math.PI / 2 : 0));
  return roofInfo(b, B.F);
}
export function roofInfo(b, F) {
  const alongZ = b.roof.axis === 'z';
  // F order: s e n w. With +90deg, local +Z = building +X (e), local +X = building -Z (n)
  return alongZ ? { len: b.size[1], span: b.size[0], long: [F[1], F[3]], ends: [F[0], F[2]] } : { len: b.size[0], span: b.size[1], long: [F[0], F[2]], ends: [F[3], F[1]] };
}

export function blockBody(C, B, o = {}) {
  const b = B.b, st = B.st, top = o.top ?? b.topY, y0 = B.grounded ? B.skirtTop : b.baseY;
  for (const F of B.F) W.weather(C, B, F, Math.max(B.foot, Math.min(F.gmin, y0) - 4), top + (o.wxUp || 0));
  foundation(C, B, o.found || {});
  for (const F of B.F) {
    const zones = (o.zones && (typeof o.zones === 'function' ? o.zones(F) : o.zones)) || [[y0, top, st.wall]];
    for (const z of zones) W.skin(C, B, F, z[0], z[1], z[2], { tint: z[3], u0: z[4], u1: z[5] });
    W.openings(C, B, F);
  }
}

/** Flat cap over the footprint. */
export function deck(C, B, y, mat = 'flags', inset = 0) {
  const g = C.g, b = B.b; g.at(b.center[0], y, b.center[1], b.yaw);
  g.mat(mat).floor(-b.size[0] / 2 + inset, -b.size[1] / 2 + inset, b.size[0] / 2 - inset, b.size[1] / 2 - inset, 0); g.pop();
}

/** Standard eave treatment for one facade. Returns roof inset. */
export function eave(C, B, F, kind, y = B.b.topY) {
  const g = C.g, st = B.st;
  switch (kind) {
    case 'machicolation': W.machicolate(C, B, F, y, { out: 0.9, h: 2.2, pitch: 1.2 }); W.parapet(C, B, F, y, { out: 0.9 }); capStrip(C, F, y, 0.9, 2.5); return 1.5;
    case 'corbelled': {
      g.mat(st.trim);
      for (const [a, b] of F.spans(0, F.len, y - 1.5, y, { holes: false })) F.mould(g, a - (a < 0.01 ? 0.5 : 0), b + (b > F.len - 0.01 ? 0.5 : 0), [...PROF.corbelCourses(y - 0.3, 0.5, 3, g.lod), [0.5, y], [-0.4, y]]);
      return 0;
    }
    case 'battlement': {
      g.mat(st.trim);
      for (const [a, b] of F.spans(0, F.len, y - 1, y, { holes: false })) { F.mould(g, a - (a < 0.01 ? 0.3 : 0), b + (b > F.len - 0.01 ? 0.3 : 0), PROF.cornice(y, 0.35, g.lod, -0.5)); C.ice(F.P(a, y - 0.25, 0.36), F.P(b, y - 0.25, 0.36), 0.7); }
      W.parapet(C, B, F, y, { out: 0.25 }); capStrip(C, F, y, 0.25, 2.5); return 1.2;
    }
    case 'parapet': {
      g.mat(st.trim);
      for (const [a, b] of F.spans(0, F.len, y - 1, y, { holes: false })) {
        F.mould(g, a, b, PROF.cornice(y, 0.45, g.lod, -0.5)); C.ice(F.P(a, y - 0.3, 0.46), F.P(b, y - 0.3, 0.46), 0.8);
        F.at(g, 0, y, 0); K.balustrade(g, a, b, 0, 0.3, { trim: st.trim, h: 1.3 }); g.pop();
      }
      capStrip(C, F, y, 0.3, 2.5); return 1.3;
    }
    default: W.corbelTable(C, B, F, y, { heads: st.ornament > 0.25 }); return 0;
  }
}
export function capStrip(C, F, y, out, inn) { const g = C.g; g.mat('lead'); for (const [a, b] of F.spans(0, F.len, y - 0.5, y + 1, { holes: false })) F.mould(g, a, b, [[out - 0.2, y - 0.02], [-inn, y - 0.02]], { caps: false }); }

/** Projecting gabled bay (cross wing) on a facade, rising from y0 through the eaves. */
export function crossGable(C, B, F, u, w, y0, o = {}) {
  const g = C.g, b = B.b, st = o.st || B.st, d = o.d ?? 1.6, top = (o.top ?? b.topY) + (o.up ?? 2), H = top - y0, gh = w * (o.pitch ?? 0.75);
  F.at(g, u, y0, d);
  const wall = o.wall || st.wall;
  // openings
  const holes = [], rows = Math.max(1, Math.floor((H - 1) / 6)), per = w > 7 ? 2 : 1;
  const ww = Math.min(per === 2 ? w * 0.24 : w * 0.36, 2.6), wh = Math.min(3.8, H / rows - 1.6);
  const op = opening(st.arch === 'flat' ? 'flat' : st.arch, ww, st.arch === 'flat' ? Math.min(wh, 2.8) : wh, g.L(5, 3, 2));
  for (let i = 0; i < rows; i++) for (let k = 0; k < per; k++) holes.push({ x: per === 1 ? 0 : (k ? 1 : -1) * w * 0.2, y: H - (rows - i) * 6 + 1.2 + (rows * 6 > H ? 0 : 0), op });
  const hs = holes.filter((h) => h.y > 0.3);
  g.mat(wall); K.wallWithHoles(g, -w / 2, 0, w / 2, H, hs);
  const back = d + 1;
  g.quad([w / 2, 0, 0], [w / 2, 0, -back], [w / 2, H, -back], [w / 2, H, 0]); g.quad([-w / 2, 0, -back], [-w / 2, 0, 0], [-w / 2, H, 0], [-w / 2, H, -back]);
  for (const h of hs) {
    g.at(h.x, h.y, 0); g.mat(st.trim); const v0 = g.nv;
    g.sweep(op.path, g.lod ? [[0, -0.4, 0.6], [0.15, 0.03]] : [[0, -0.4, 0.55], [0, -0.12, 0.75], [0.1, 0.03], [0.25, 0.05], [0.28, 0]]);
    g.floor(-ww / 2, -0.4, ww / 2, 0, 0);
    L.glaze(C, op, -0.38, { lit: 0.7, glow: 1, v0, flags: 128 });
    if (g.lod < 2) { g.mat(st.trim).box(-0.1, 0, -0.4, 0.1, op.h, -0.18, 'zyY'); g.box(-ww / 2 - 0.3, -0.2, -0.1, ww / 2 + 0.3, 0, 0.15, 'z'); }
    g.pop();
  }
  // base
  g.mat(st.trim);
  if (o.ground) { g.mat(wall).box(-w / 2, -BURY, -back, w / 2, 0, 0, 'zyY'); g.mat(st.trim).run([[-w / 2, -d], [-w / 2, 0], [w / 2, 0], [w / 2, -d]], PROF.plinth(-2, 0.8, 0.3, g.lod)); C.solid(-w / 2, -2, -d, w / 2, H, 0); }
  else {
    g.at(0, 0, -d); K.corbelFoot(g, w, d, d * 1.5, { taper: 0.6 }); g.pop();
  }
  if (g.lod < 2) g.run([[-w / 2, -d], [-w / 2, 0], [w / 2, 0], [w / 2, -d]], PROF.string(H - 0.2, 0.15, g.lod));
  if (!o.ground) C.ice([-w / 2, -0.25, 0.1], [w / 2, -0.25, 0.1], 1);
  // roof running back into the main roof
  const depth = d + (o.reach ?? 9);
  g.at(0, H, -depth / 2, Math.PI / 2);
  gableRoof(C, { len: depth, span: w, h: gh, mat: o.roof || st.roof, wall, trim: st.trim, gable: st.gable === 'plain' ? 'coped' : st.gable, eave: 0.3, ends: [true, false], kick: 0 });
  g.pop();
  if (st.pinnacle) for (const s of [-1, 1]) L.pin(C, s * w / 2, H, -0.2, 4.5, st.pinnacle);
  if (st.scots) L.chimneyAt(C, 0, H + gh - 1, -0.4, 3.5, 'stack');
  else L.xlight(C, 'xwin_o', 0, H + gh * 0.18, 0.12, { s: Math.min(w / 6, 1.2) });
  g.pop();
  F.take(u - w / 2 - 0.3, y0 - 3, u + w / 2 + 0.3, top + gh);
}

/** Oriel window projecting from a wall. */
export function oriel(C, B, F, u, y, o = {}) {
  const g = C.g, st = B.st, w = o.w ?? 3.6, d = o.d ?? 1.5, h = o.h ?? 4.2;
  F.at(g, u, y, 0);
  const P = [[-w / 2, -0.2], [-w / 2 + 0.2, d * 0.45], [-w * 0.28, d], [w * 0.28, d], [w / 2 - 0.2, d * 0.45], [w / 2, -0.2]];
  g.mat(st.trim);
  g.prism(P, 0, 1.0); g.prism(P, h - 0.6, h);
  // corbelled underside
  for (let i = 0; i < 4; i++) { const k = 1 - i * 0.22, k2 = k - 0.2; g.prism(P.map((p) => [p[0] * k, p[1] * k]), -0.45 * (i + 1), -0.45 * i, { bottom: true }); }
  g.run(P, PROF.string(0.95, 0.1, 1)); g.run(P, PROF.cornice(h + 0.1, 0.2, Math.max(1, g.lod), -0.3));
  for (let i = 1; i < 4; i++) {
    const a = P[i], b = P[i + 1], len = Math.hypot(b[0] - a[0], b[1] - a[1]), nx = -(b[1] - a[1]) / len, nz = (b[0] - a[0]) / len;
    g.wall((a[0] + b[0]) / 2, 1.0, (a[1] + b[1]) / 2, nx, nz);
    const op = opening(st.scots ? 'flat' : 'tudor', len - 0.3, h - 1.7, 3);
    L.glaze(C, op, -0.08, { lit: 0.9, glow: i === 2 ? 1.2 : 0, group: o.group });
    g.mat(st.trim).box(-len / 2 - 0.05, 0, -0.25, -len / 2 + 0.15, h - 1.6, 0.02, 'yY'); g.box(len / 2 - 0.15, 0, -0.25, len / 2 + 0.05, h - 1.6, 0.02, 'yY');
    if (i === 2 && g.lod < 2) { g.box(-0.09, 0, -0.1, 0.09, h - 1.6, 0.02, 'yY'); g.box(-len / 2, 1.6, -0.1, len / 2, 1.75, 0.02); }
    g.rect(-len / 2, h - 1.75, len / 2, h - 1.6, 0);
    g.pop();
  }
  g.mat(st.roof === 'lead' || !st.scots ? 'lead' : st.roof);
  const apex = [0, h + 2.2, -0.1];
  for (let i = 0; i < 5; i++) g.triangle([P[i][0] * 1.08, h + 0.1, P[i][1] * 1.1], [P[i + 1][0] * 1.08, h + 0.1, P[i + 1][1] * 1.1], apex);
  C.ice([-w * 0.28, h, d + 0.2], [w * 0.28, h, d + 0.2], 0.8);
  g.pop();
  F.take(u - w / 2, y - 2, u + w / 2, y + h + 2);
}

/** External chimney breast climbing a blank bay. */
export function breast(C, B, F, u, y0, o = {}) {
  const g = C.g, st = B.st, top = B.b.topY, w = o.w ?? 3.2, d = 1.1, H = top - y0;
  F.at(g, u, y0, 0);
  g.mat(o.wall || (st.wall === 'harl' ? 'rubble' : st.wall));
  const ym = H * 0.6;
  g.box(-w / 2, o.ground ? -BURY : 0, -0.3, w / 2, ym, d, 'zyY');
  g.taper(0, d / 2 - 0.15, ym, ym + 2, w, d + 0.3, w * 0.65, d + 0.1, -0.1, 0, '');
  g.box(-w * 0.325, ym + 2, -0.3, w * 0.325, H + 1, d - 0.2, 'zyY');
  if (!o.ground) { g.mat(st.trim); K.corbelFoot(g, w, d, 2.2, { taper: 0.5 }); }
  else C.solid(-w / 2, -1, 0, w / 2, 6, d);
  L.chimneyAt(C, 0, H + 1, d / 2 - 0.2, o.up ?? 8, st.chimney === 'cluster' ? 'cluster' : st.chimney === 'square' ? 'square' : 'stack', { s: 1.25, smoke: true, shallow: true });
  if (F.wx?.fresh) { W.streak(F, u - w * 0.8, u + w * 0.8, top, 6, 0.3, 2); }
  g.pop(); F.take(u - w / 2, y0 - 2, u + w / 2, top);
}

/** Find a clear vertical strip on F. */
export function findStrip(C, B, F, w, y0, y1, d, seed, tries = 14) {
  for (let i = 0; i < tries; i++) {
    const u = w / 2 + 2 + hash(seed, i, F.uoff) * (F.len - w - 4);
    if (F.len < w + 5) return null;
    if (W.frontFree(C, B, F, u, w, d, y0, y1, { pad: 0.3 })) {
      const p = F.P(u, 0, d + 1); if (C.site.blocked(p[0], p[2], w / 2, y0, y1 + 6, B.b)) continue;
      return u;
    }
  }
  return null;
}

// ------------------------------------------------------------------ generic range
export function buildRange(C, B) {
  const g = C.g, b = B.b, st = B.st, f = new Set(b.features), top = b.topY, y0 = B.skirtTop;
  const R = roofInfo(b, B.F), seed = hash(b.center[0], b.center[1], 7);
  const attic = C.plan.roomsIn(b.id).find((r) => r.kind === 'attic');
  // later addition: some ranges carry an upper storey in different stone
  const raised = !B.noRaise && b.floors.length >= 5 && seed < 0.55 && st.wall !== 'harl';
  const raiseY = b.floors[b.floors.length - (seed < 0.25 ? 2 : 1)].y;
  const raiseMat = { founders: 'romanesque', romanesque: 'earlyEnglish', earlyEnglish: 'decorated', decorated: 'perpendicular', perpendicular: 'baronial', towerhouse: 'baronial', baronial: 'towerhouse' }[st.id];
  // long ranges read as several campaigns built end to end
  const split = R.len > 55 && st.wall !== 'harl' && seed > 0.2 ? { founders: 'romanesque', romanesque: 'founders', earlyEnglish: 'romanesque', decorated: 'earlyEnglish', perpendicular: 'decorated', towerhouse: 'rubble', baronial: 'towerhouse' }[st.id] : null;
  const zones = (F) => {
    const base = raised ? [[y0, raiseY, st.wall], [raiseY, top, raiseMat]] : [[y0, top, st.wall]];
    if (!split || !R.long.includes(F)) return base;
    const lines = gapLines(F, 7.5, 3).filter((u) => u > F.len * 0.25 && u < F.len * 0.7); if (!lines.length) return base;
    const cut = lines[Math.floor(hash(seed, 91) * lines.length)], left = hash(seed, 92) < 0.5;
    const [a, c] = base[0];
    return [[a, c, left ? split : st.wall, null, 0, cut], [a, c, left ? st.wall : split, null, cut, F.len], ...base.slice(1)];
  };
  blockBody(C, B, { zones });
  if (raised) for (const F of B.F) W.course(C, B, F, raiseY, { kind: 'band', s: 0.25, h: 0.5, far: true });

  const form = b.roof.form;
  let eaveKind = f.has('north_battlements') ? 'battlement' : f.has('machicolations') ? 'machicolation' : st.eave;
  if (form === 'battlement' && eaveKind !== 'machicolation') eaveKind = st.id === 'founders' ? 'machicolation' : 'battlement';
  if (form === 'shed') eaveKind = 'corbel';
  if (eaveKind === 'corbelled') eaveKind = f.has('north_battlements') ? 'battlement' : 'corbelled';

  // ---- secondary masses on long faces
  const sp = b.id === 'keep' ? 9 : SPACING[b.windowStyle] || 7.5;
  const strips = new Map();
  const composed = (form === 'gable' || form === 'battlement') && R.len > 24;
  const co = form === 'gable' ? { reach: attic ? Math.max(3, R.span / 2 - Math.min(...attic.size) / 2 + 0.5) : R.span / 2, up: attic ? 2.5 : 1.5, up2: b.roof.height * 0.8 + 3, alt: raiseMat, oriel: f.has('oriel') || st.id === 'perpendicular' || st.id === 'baronial' || st.scots || seed > 0.5 }
    : { reach: 8, up: 2.5, up2: 9, alt: raiseMat, oriel: true };
  for (const F of B.F) {
    const isL = R.long.includes(F), pre = [];
    if (form === 'shed' && !isL) continue;
    if (composed && isL) composeOrders(C, B, F, columns(F), co, pre);
    const s = accrete(C, B, F, { strips: pre, reach: isL && form !== 'shed' ? (attic ? 3 : R.span / 2) : 0, up: 2, up2: form === 'gable' ? b.roof.height * 0.8 + 3 : 8, more: b.id === 'east_range' || b.id.startsWith('lower') || b.id === 'southwest_range' || b.id === 'east_south_range' ? 1 : 0, low: b.id === 'east_range' || b.id === 'east_south_range' });
    strips.set(F, composed && isL ? s.concat(composeFacade(C, B, F, { ...co, pre: s }, { crossGable, breast, oriel })) : s);
  }

  // ---- buttresses & courses
  for (const F of B.F) {
    const isLong = R.long.includes(F);
    b.floors.forEach((fl, i) => { if (!i || fl.y <= y0 + 2 || (raised && fl.y === raiseY)) return; if (F.len > 24) { if (i % Math.max(2, st.courseEvery) === 0 || hash(F.uoff, i, 77) < 0.25) brokenCourse(C, B, F, fl.y - 0.15, F.uoff, { kind: st.course }); } else if (i % st.courseEvery === 0) W.course(C, B, F, fl.y - 0.15, { far: i % 4 === 0 }); });
    if (st.quoins) W.quoins(C, B, F, Math.max(y0, F.gnd(0.5)), top - 1.5);
    if (st.buttress && (isLong || f.has('buttresses')) && F.len > 14 && form !== 'shed') {
      const lines = gapLines(F, sp, 3), H = top - y0;
      const every = f.has('buttresses') || st.id === 'decorated' ? 1 : 2;
      lines.forEach((u, i) => {
        if (i % every || u < 2 || u > F.len - 2) return;
        // buttresses gather in uneven groups
        if (hash(F.uoff, Math.floor(i / 3), 61) < 0.3 && hash(F.uoff, i, 62) < 0.7) return;
        let ya = y0; while (ya < top - 8 && !F.exposed(u, ya + 1)) ya += 3;
        const full = f.has('pinnacles') || (st.pinnacle && (eaveKind === 'parapet' || eaveKind === 'battlement'));
        const h = (full ? top : top - (st.gothic ? 3 : 1.5) - (f.has('buttresses') ? 0 : H * 0.25)) - ya;
        if (h < 6) return;
        const w = st.buttress === 'pilaster' ? 1.8 : st.buttress === 'raking' ? 2.2 : 1.4, d = st.buttress === 'raking' ? 3 : clamp(H * 0.06, 1.2, 2.4);
        if (!W.frontFree(C, B, F, u, w + 0.2, d, ya, ya + h, { pad: 0.1 })) return;
        const vr = hash(seed, i, F.uoff), major = f.has('buttresses') && i % 2 === 0;
        { const big = major || (hash(F.uoff, Math.floor(i / 2), 63) < 0.3 && W.frontFree(C, B, F, u, w * 1.35 + 0.6, d * 1.5 + 0.6, ya, ya + h, { pad: 0.3 })), tallB = big || (!full ? vr > 0.4 : vr > 0.6); W.buttressAt(C, B, F, u, ya, tallB ? h : h * (0.45 + vr * 0.4), { w: big ? w * 1.35 : w, d: big ? d * 1.5 : d, drop: ya === y0 ? Math.max(4, y0 - F.gnd(u) + 6) : 0, top: full && tallB ? 'flat' : 'slope', pin: full && tallB ? 5.5 + vr * 2 : 0 }); }
        if (full && st.ornament >= 0.5 && i % 2 === 0) { F.at(g, u, top - 0.6, d * (major ? 0.6 : 0.45)); L.gargoyleAt(C, 0, 0, 0, 0.85); g.pop(); W.streak(F, u - 0.5, u + 0.5, top - 1, 8, 0.8); }
      });
    }
  }

  // ---- roof
  let inset = 0;
  const roofFaces = form === 'gable' || form === 'shed' ? R.long : B.F;
  for (const F of roofFaces) inset = Math.max(inset, eave(C, B, F, eaveKind));
  if (form === 'gable') for (const F of R.ends) W.course(C, B, F, top - 0.3, { s: 0.2, far: true });
  roofFrame(C, B);
  const rh = b.roof.height;
  let len = R.len, span = R.span - inset * 2, h = rh;
  if (attic) { // keep the roof clear of the attic volume (knee walls rising to the ridge)
    const half = Math.min(...attic.size) / 2 + 0.3;
    if (inset) span = R.span - 1.2;
    h = Math.max(h, attic.height + 2.5, 2.6 / (1 - half / (span / 2)));
  }
  const gk = f.has('crowsteps') ? 'crow' : st.gable;
  if (form === 'gable') {
    const ends = R.ends.map((F) => F.exposed(F.len / 2, top + 1) || F.exposed(F.len * 0.25, top + 1) || F.exposed(F.len * 0.75, top + 1));
    gableRoof(C, { len, span, h, mat: st.roof, wall: raised ? raiseMat : st.wall, trim: st.trim, gable: gk, eave: inset ? 0.1 : 0.7, ends, crest: st.id === 'decorated' || st.id === 'baronial' ? 1 : 0 });
    ends.forEach((e, i) => {
      if (!e) return; const s = i ? 1 : -1;
      g.at(s * len / 2, 0, 0, (s * Math.PI) / 2);
      if (gk === 'crow') L.chimneyAt(C, 0, h - 1.5, -0.4, 5, 'stack', { s: 1.3, shallow: !!attic });
      else {
        L.xlight(C, st.gothic ? 'xwin_b' : 'xwin_o', 0, h * 0.22, gk === 'plain' ? 0 : 0.12, { s: clamp(h / 9, 0.8, 1.5) });
        if (st.pinnacle) for (const q of [-1, 1]) L.pin(C, q * (span / 2), 0.3, -0.3, 6, st.pinnacle);
        if (gk !== 'plain' && hash(seed, i) < 0.5) C.addVane(0, h + 2.5, -0.35, 1.2, i);
      }
      if (gk !== 'plain' && gk !== 'crow') L.perch(C, span / 2 + 0.1, clamp(span / 30, 0.4, 1.0), 0.1, ['roof']);
      g.pop();
    });
    dressRoof(C, B, R, len, span, h, inset, strips, seed, attic);
  } else if (form === 'hip' || form === 'pyramid') {
    hipRoof(C, { len: len - (inset ? inset * 2 : 0), span, h, mat: st.roof, trim: st.trim, eave: inset ? 0.1 : 0.8, pyramid: form === 'pyramid', fs: 1.5 });
    if (form === 'hip') dressRoof(C, B, R, len - span, span, h, inset, strips, seed, attic);
  } else if (form === 'shed') shedRoof(C, { len, span, h, mat: st.roof, wall: st.wall });
  else if (form === 'battlement') {
    g.mat(st.id === 'perpendicular' ? 'lead' : 'flags').floor(-len / 2, -R.span / 2, len / 2, R.span / 2, 0.01);
    if (b.roof.inner) {
      const il = len - 10, is = R.span - 6, ih = is * 0.55;
      gableRoof(C, { len: il, span: is, h: ih, mat: 'lead', wall: st.wall, trim: st.trim, gable: 'coped', eave: 0.2, crest: 1.2, kick: 0 });
      dressRoof(C, B, R, il, is, ih, 3, strips, seed, null);
      flecheAt(C, 0, ih - 1.5, 0, 1.8, 20, { mat: 'lead', vane: 1 });
    } else if (!B.noDeckProps) {
      for (let i = 0; i < Math.floor(len / 16); i++) L.brazierAt(C, -len / 2 + 8 + i * 16, 0, R.span / 2 - 2.5, { s: 1.2 });
      if (len > 20) { // rooftop guard house
        g.at(len * 0.15, 0, -1); g.mat(st.wall).box(-4, 0, -2.5, 4, 4, 2.5, 'yY'); L.xlight(C, L.xwinFor(st), -1.5, 1.2, 2.5); L.xlight(C, L.xwinFor(st), 1.5, 1.2, 2.5);
        g.move(0, 4, 0); gableRoof(C, { len: 8, span: 5, h: 3.5, mat: st.roof, wall: st.wall, trim: st.trim, gable: 'coped', eave: 0.4 }); L.chimneyAt(C, 2.5, 1, -1, 5, 'square'); g.pop();
      }
    }
  }
  g.pop();

  // ---- life on the walls
  for (const F of B.F) {
    if (C.rec) {
      const wantIvy = f.has('ivy') ? 1 : hash(F.uoff, 3) < 0.15 ? 1 : 0;
      for (let i = 0; i < wantIvy; i++) {
        const w = 8 + hash(F.uoff, i, 4) * 10, u = hash(F.uoff, i, 5) * Math.max(0, F.len - w);
        if (F.len < 10 || !F.exposedRect(u, y0, u + w, y0 + 6)) continue;
        const gy = F.gnd(u + w / 2); if (gy < y0 - 3) continue;
        W.ivy(C, F, u, Math.min(w, F.len), gy, Math.min(top - gy - 2, 10 + hash(F.uoff, i, 6) * 16));
      }
      if (R.long.includes(F) && hash(F.uoff, 8) < 0.35) { const hs = Math.floor(hash(seed, 2) * 4); W.anyBanner(C, F, top - 3, hs, 1); }
    }
    accreteLate(C, B, F, { ivy: b.id === 'east_range' && R.long.includes(F) ? 2 : undefined });
    dressFacade(C, B, F, { strips: !st.buttress || !R.long.includes(F) });
    W.scatter(C, B, F, Math.max(b.baseY, Math.ceil((y0 - b.baseY) / 6) * 6 + b.baseY), top - 2, { density: 320 });
  }
}
export function flecheAt(C, x, y, z, r, h, o) { C.g.at(x, y, z); fleche(C, r, h, o); C.g.pop(); }

function dressRoof(C, B, R, len, span, h, inset, strips, seed, attic) {
  if (!C.rec) return;
  const g = C.g, st = B.st, f = B.f, sl = h / (span / 2);
  const toX = (F, u) => { const i = R.long.indexOf(F); return (i === 0 ? u - F.len / 2 : F.len / 2 - u); };
  const busy = (i, x, m) => (strips.get(R.long[i]) || []).some(([a, b]) => { const xa = toX(R.long[i], a), xb = toX(R.long[i], b); return x > Math.min(xa, xb) - m && x < Math.max(xa, xb) + m; });
  const free = (x, y, z, r = 2) => { const p = g.tp(x, y, z); return !C.site.blocked(p[0], p[2], r, p[1], p[1] + 6, B.b); };
  // dormers
  const dk = (attic ? 'dorms_' : 'dorm_') + st.dormer, n = Math.floor((len - 6) / (f.has('dormers') ? 7 : 10));
  const dens = f.has('dormers') ? 0.85 : 0.55;
  for (let i = 0; i < 2; i++) for (let k = 0; k < n; k++) {
    const x = -len / 2 + 3 + ((k + 0.5) * (len - 6)) / n, r = hash(seed * 7, k, i);
    const grp = hash(seed * 3, Math.floor(k / 3), i + 9); if (r > dens * (grp < 0.35 ? 0.3 : 1.25) || busy(i, x, 2)) continue;
    const s = i ? -1 : 1, sc = clamp(h / 10, 0.9, 1.5) * (grp > 0.75 ? 1.35 : 1);
    let zin = 1.2; if (attic) zin = 0.5;
    const z = s * (span / 2 - zin), y = zin * sl + 0.2;
    if (!free(x, y, z)) continue;
    L.xlight(C, dk, x, y, z, { s: sc, yaw: s > 0 ? 0 : Math.PI, lit: 0.65 });
    if (h > 11 && r < 0.25 && k % 2) { const z2 = span / 2 - (h * 0.5) / sl; L.xlight(C, attic ? 'lucarne_s' : 'lucarne', x + 3, h * 0.5, s * z2, { s: 0.9, yaw: s > 0 ? 0 : Math.PI }); }
  }
  // chimneys
  const nc = Math.max(1, Math.round(len / (f.has('chimneys') ? 14 : 22)));
  for (let k = 0; k < nc; k++) {
    const x = -len / 2 + ((k + 0.2 + hash(seed, k, 1) * 0.6) * len) / nc, r = hash(seed, k, 2);
    let z = (r < 0.5 ? 0 : (r - 0.75) * span * 0.9);
    if (Math.abs(z) > span / 2 - 1.5) z = 0;
    const y = h - Math.abs(z) * sl;
    if (!free(x, y, z)) continue;
    L.chimneyAt(C, x, y, z, (h - y) + 3 + r * 4, st.chimney, { shallow: !!attic, yaw: r < 0.5 ? 0 : Math.PI / 2 * (r > 0.8 ? 1 : 0) });
  }
  if (len > 36) for (let k = 0; k < (len > 65 ? 2 : 1); k++) {
    const x = (k ? -1 : 1) * (0.15 + hash(seed, k, 44) * 0.25) * len * (seed < 0.5 ? 1 : -1);
    if (!free(x, h, 0, 4)) continue;
    const p = g.tp(x, h - 2.5, 0), yaw = g.yaw();
    B.deferred.push(() => stackCluster(C, p[0], p[1], p[2], 9 + hash(seed, k, 45) * 4, { yaw, wall: st.wall === 'harl' ? 'rubble' : st.wall, trim: st.trim, s: 1.25, below: attic ? 1.5 : 5, kinds: st.gothic ? ['cluster', 'twin', 'octagonal'] : ['stack', 'twin', 'cluster'] }));
  }
  if ((st.gothic || st.id === 'baronial') && len > 40 && seed > 0.55) {
    const x = (hash(seed, 5) - 0.5) * len * 0.5;
    if (free(x, h, 0, 3)) { const p = g.tp(x, h - 1, 0); B.deferred.push(() => flecheAt(C, ...p, 1.3 + h * 0.05, 14 + h * 0.6, { mat: st.id === 'decorated' ? 'copper_dark' : 'lead', vane: Math.floor(seed * 4) % 4, below: attic ? 1.5 : 4 })); }
  }
}

// ------------------------------------------------------------------ square towers
export function buildSquareTower(C, B) {
  const g = C.g, b = B.b, st = B.st, f = B.f, top = b.topY, y0 = B.skirtTop, seed = hash(b.center[0], b.center[1], 7);
  blockBody(C, B);
  for (const F of B.F) {
    b.floors.forEach((fl, i) => { if (i && i % 3 === 0) W.course(C, B, F, fl.y - 0.1, { kind: 'band', s: 0.25, far: true }); });
    if (st.quoins) W.quoins(C, B, F, y0, top - 2);
    if (st.buttress && !st.scots) for (const u of [1.2, F.len - 1.2]) {
      let ya = y0; while (ya < top - 10 && !F.exposed(u, ya + 1)) ya += 3;
      if (W.frontFree(C, B, F, u, 1.8, 1.5, ya, top - 12)) W.buttressAt(C, B, F, u, ya, (top - ya) * 0.7, { w: 1.8, d: st.buttress === 'pilaster' ? 0.4 : 1.6, drop: ya === y0 ? 20 : 0 });
    }
  }
  const kind = f.has('machicolations') ? 'machicolation' : st.scots ? 'battlement' : 'battlement';
  for (const F of B.F) eave(C, B, F, kind);
  deck(C, B, top);
  const [sx, sz] = b.size;
  g.at(b.center[0], top, b.center[1], b.yaw);
  if (b.roof.form === 'battlement') {
    // cap house
    g.at(sx * 0.15, 0, 0, Math.PI / 2); g.mat(st.wall).box(-3.5, 0, -3, 3.5, 5, 3, 'yY');
    for (const s of [1, -1]) { g.at(0, 0, s * 3, s > 0 ? 0 : Math.PI); L.xlight(C, L.xwinFor(st), 0, 1.5, 0, { s: 1.3 }); g.pop(); }
    g.move(0, 5, 0); gableRoof(C, { len: 7, span: 6, h: 5, mat: st.roof, wall: st.wall, trim: st.trim, gable: 'coped', eave: 0.4 }); g.pop();
    L.flagAt(C, -sx * 0.25, 0, 0, 14, 7, 4); L.brazierAt(C, -sx * 0.3, 0, sz * 0.3, { s: 1.4 }); L.brazierAt(C, -sx * 0.3, 0, -sz * 0.3, { s: 1.4 });
  } else if (st.scots) {
    // crow-stepped cap house
    const w = sx - 3.5, d = sz - 3.5;
    g.mat(st.wall).box(-w / 2, 0, -d / 2, w / 2, 5, d / 2, 'yY');
    for (let i = 0; i < 4; i++) { g.at(0, 0, 0, (i * TAU) / 4); for (const s of [-1, 1]) L.xlight(C, 'xwin_f', s * 2, 1.6, d / 2, { s: 1.4 }); g.pop(); }
    g.at(0, 5, 0); gableRoof(C, { len: w, span: d, h: d * 0.85, mat: st.roof, wall: st.wall, trim: st.trim, gable: 'crow', eave: 0.4 });
    for (const s of [-1, 1]) L.chimneyAt(C, s * (w / 2 - 0.4), d * 0.85 - 1.5, 0, 5, 'stack', { yaw: Math.PI / 2, s: 1.3 });
    g.move(0, d * 0.6, 0); greatSpire(C, 1.8, 11, { mat: 'lead', kind: 'bell', sides: 0, flag: 4 }); g.pop();
  } else {
    const w = Math.min(sx, sz) - 3;
    g.mat(st.wall).box(-w / 2, 0, -w / 2, w / 2, 4, w / 2, 'yY');
    for (let i = 0; i < 4; i++) { g.at(0, 0, 0, (i * TAU) / 4); for (const s of [-1, 1]) L.xlight(C, L.xwinFor(st), s * 2.2, 1, w / 2, { s: 1.1 }); g.pop(); }
    g.at(0, 4, 0); hipRoof(C, { len: w, span: w, h: b.roof.height, mat: st.roof, trim: st.trim, pyramid: true, eave: 0.7, finials: false });
    L.flagAt(C, 0, b.roof.height - 0.5, 0, 6, 6, Math.floor(seed * 4)); C.count('spires');
    if (C.rec) for (let i = 0; i < 4; i++) { g.at(0, 0, 0, (i * TAU) / 4); L.xlight(C, 'lucarne', 0, 1.5, w / 2 - 1.6, { s: 1.3 }); g.pop(); }
    g.pop();
  }
  g.pop();
  for (const F of B.F) { if (F.i % 2 === 0) W.anyBanner(C, F, top - 5, 4, 3); accreteLate(C, B, F); dressFacade(C, B, F); W.scatter(C, B, F, b.baseY, top - 3, { density: 200 }); }
}
