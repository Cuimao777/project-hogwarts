// Facade preparation (cover, ground, openings) and generic wall dressing.
import { TAU, clamp, hash, lerp } from '../core/geo.js';
import { Facade, rectFacades, polyFacades } from './facade.js';
import { shapeSDF } from './site.js';
import { dressWindow, grow } from './windows.js';
import { opening, PROF, surroundProfile, hoodProfile, voussoirs, spandrels } from '../kit/arch.js';
import * as K from '../kit/parts.js';
import * as L from './kitlib.js';
import { paint } from '../mat/materials.js';

// ------------------------------------------------------------------ preparation
export function makeFacades(b) {
  if (b.shape === 'round') return b.facets ? polyFacades(b.center, b.radius, b.facets, Math.PI / b.facets) : [new Facade({ c: b.center, r: b.radius, side: 'ring', i: 0 })];
  return rectFacades(b.center, b.size, b.yaw);
}

export function findFacade(Fs, x, z, nx, nz) {
  if (Fs[0].round) return Fs[0];
  let best = null, bs = 1e9;
  for (const F of Fs) {
    const [u, d] = F.locate(x, z), dot = nx === undefined ? 1 : F.n[0] * nx + F.n[1] * nz;
    const s = Math.abs(d) + Math.max(0, -u, u - F.len) * 2 + (1 - dot) * 4;
    if (s < bs) { bs = s; best = F; }
  }
  return best;
}

/** Compute neighbour cover and ground profile along a facade. */
export function survey(C, B, F) {
  const S = C.site, b = B.b, n = Math.max(2, Math.ceil(F.len / 1.5));
  F.coverStep = F.len / n; F.cover = []; F.ground = [];
  const near = S.solids.filter((o) => o !== b && !o.underground && Math.hypot(o.center[0] - b.center[0], o.center[1] - b.center[1]) < (o.size[0] + o.size[1] + b.size[0] + b.size[1]) / 2 + 4);
  let gmin = 1e9, gmax = -1e9;
  for (let i = 0; i < n; i++) {
    const u = (i + 0.5) * F.coverStep, p = F.P(u, 0, 0.4), q = F.P(u, 0, 2.5);
    const g = Math.min(S.ground(p[0], p[2]), S.ground(q[0], q[2]));
    F.ground.push(g); gmin = Math.min(gmin, g); gmax = Math.max(gmax, g);
    let lo = 1e9, hi = -1e9;
    for (const o of near) {
      if (shapeSDF(o, p[0], p[2]) > -0.05) continue;
      const olo = o.foundationY < o.baseY ? -1e9 : o.baseY;
      // a neighbour's pitched roof only partly hides the wall
      const ohi = o.topY;
      if (olo < lo) lo = olo; if (ohi > hi) hi = ohi;
    }
    F.cover.push(hi > lo ? [lo, hi] : [1e9, -1e9]);
  }
  F.gmin = gmin; F.gmax = gmax;
  // merged spans for cutting, shrunk to stay safely inside the neighbour
  F.coverSpans = [];
  for (let i = 0; i < n;) {
    let j = i; while (j + 1 < n && F.cover[j + 1][1] === F.cover[i][1] && F.cover[j + 1][0] === F.cover[i][0]) j++;
    const c = F.cover[i];
    if (c[1] > c[0] && (j - i + 1) * F.coverStep > 4) {
      const a = i === 0 && !F.round ? -1 : (i + 1) * F.coverStep, e = j === n - 1 && !F.round ? F.len + 1 : j * F.coverStep;
      if (e > a) F.coverSpans.push([a, e, Math.max(c[0], -500), c[1] - 0.5]);
    }
    i = j + 1;
  }
}

export function prepare(C, B) {
  const { b, st } = B, S = C.site, plan = C.plan;
  B.F = makeFacades(b);
  B.F.forEach((F, i) => { F.B = B; F.uoff = Math.floor(hash(b.center[0], b.center[1], i) * 400); F.key = b.id + i; survey(C, B, F); });
  B.gmin = Math.min(...B.F.map((F) => F.gmin)); B.gmax = Math.max(...B.F.map((F) => F.gmax));
  B.grounded = b.foundationY < b.baseY;

  // doors first so they win over fake windows
  for (const d of B.doors) {
    const F = findFacade(B.F, d.pos[0], d.pos[2], d.normal[0], d.normal[1]);
    let [u] = F.locate(d.pos[0], d.pos[2]);
    const great = d.kind === 'great_door', gate = d.kind === 'bridge';
    const w = gate ? Math.min(d.width, 4.4) : d.width + 0.1, h = gate ? 4.6 : d.height + 0.05;
    if (!F.round) u = clamp(u, w / 2 + 0.4, F.len - w / 2 - 0.4);
    const rise = great ? Math.min(d.width * 0.75, d.height * 0.5) : gate ? w * 0.5 : Math.min(d.width * 0.62, d.height * 0.4);
    const kind = gate && !st.gothic ? 'round' : 'gothic';
    const op = opening(kind, w, h, great ? 12 : 7, { rise: kind === 'round' ? undefined : rise });
    const E = great ? 0 : gate ? 0.4 : 0.3;
    F.addHole(u, d.pos[1], grow(op, E), { door: d, dop: op, E, great, gate, margin: great ? 4 : 0.6 });
  }
  for (const w of S.winsBy.get(b.id) || []) {
    const F = findFacade(B.F, w.pos[0], w.pos[2], w.normal[0], w.normal[2]);
    const [u] = F.locate(w.pos[0], w.pos[2]);
    if (!w.seeThrough) {
      if (F.gnd(u) > w.sill + w.height * 0.5 && !b.underground) { C.skipped++; continue; }
      if (F.holes.some((h) => h.door && Math.abs(F.du(h.x, u)) < (h.op.w + w.width) / 2 + 0.3 && h.y < w.sill + w.height && h.y + h.op.h + 0.5 > w.sill)) { C.skipped++; continue; }
    } else if (!w.hero && F.holes.some((h) => h.door && !h.gate && Math.abs(F.du(h.x, u)) < (h.door.width + w.width) / 2 + 0.15 && w.sill < h.y + h.door.height + 0.2 && w.sill + w.height > h.y)) {
      // plan conflict: interiors drop windows that clash with a doorway
      C.skipped++; (C.clashes ||= []).push(w.id); continue;
    }
    const spec = dressWindow(w, st, b); B.dress?.(w, spec);
    const P = C.W8.resolve(spec);
    const room = w.room ? plan.roomById[w.room] : null;
    const rec = C.W8.record(w, P, room);
    F.addHole(u, w.sill + P.dy, P.cut, { P, win: w, rec, pal: B.pal, trim: st.trim, margin: 0.2 });
  }
  // bay grid
  for (const F of B.F) {
    const xs = F.holes.filter((h) => h.win).map((h) => h.x).sort((a, c) => a - c), cols = [];
    for (const x of xs) if (!cols.length || x - cols[cols.length - 1] > 1.5) cols.push(x);
    F.cols = cols;
    F.maxTop = Math.max(-1e9, ...F.holes.map((h) => h.y + h.op.h));
    F.minSill = Math.min(1e9, ...F.holes.filter((h) => h.win).map((h) => h.y));
  }
}

// ------------------------------------------------------------------ emission
export function weather(C, B, F, y0, y1) {
  const f = C.facade(F.key, F.uoff, y0, F.len, y1 - y0);
  F.wx = f;
  if (f.fresh) {
    const U = F.uoff, top = B.b.topY, H = Math.max(8, top - Math.max(y0, F.gmin));
    const old = { founders: 1.3, romanesque: 1.2, earlyEnglish: 1.05, decorated: 0.95, towerhouse: 1.05, perpendicular: 0.85, baronial: 0.8 }[B.st.id] || 1;
    for (const h of F.holes) {
      if (!h.win) { if (h.door) paint.halo(f, U + h.x - h.op.w / 2, h.y, U + h.x + h.op.w / 2, h.y + h.op.h, 1.2, 0.5); continue; }
      const r = hash(h.x, h.y, U), r2 = hash(h.y, h.x, U + 3), hw = h.op.w / 2;
      const len = (2.5 + r * 6 + h.op.h * 0.7) * old;
      paint.streak(f, U + h.x - hw - 0.1, U + h.x + hw + 0.1, h.y - 0.2, len, 0.55 + r * 0.45);
      // run-off concentrates at the ends of the sill
      for (const s of [-1, 1]) paint.streak(f, U + h.x + s * (hw + 0.1) - 0.3, U + h.x + s * (hw + 0.1) + 0.3, h.y - 0.1, len * (1.1 + r2 * 0.6), 0.95);
      if (r2 > 0.72) paint.streak(f, U + h.x - hw * 0.8, U + h.x + hw * 0.8, h.y - 0.2, len * 0.7, 0.3 * old, 2);
      if (r2 < 0.18) paint.plume(f, U + h.x, h.y + h.op.h * 0.8, hw * 1.6, 3 + r * 4, 0.45 * old);
      paint.halo(f, U + h.x - hw, h.y, U + h.x + hw, h.y + h.op.h, 0.7, 0.45);
      if (h.win.room === 'owlery') paint.streak(f, U + h.x - hw, U + h.x + hw, h.y, 9, 1, 1);
    }
    // under copings and eaves
    paint.streak(f, U, U + F.len, top - 0.4, Math.min(14, 6 + H * 0.15) * old, 0.8);
    paint.streak(f, U, U + F.len, top - 0.3, Math.min(9, 4 + H * 0.08) * old, 0.32, 2);
    paint.shade(f, U, U + F.len, top + 0.2, 3.2, 0.85);
    if (B.grounded) {
      paint.rise(f, (u) => F.gnd(u - U), (4.5 + (B.st.id === 'founders' ? 3 : 0)) * old, 1);
      paint.rise(f, (u) => F.gnd(u - U), 2.5, 0.7, 3);
    }
    // where a neighbouring mass meets this wall
    if (F.cover) for (let i = 0; i < F.cover.length; i++) {
      const c = F.cover[i]; if (c[1] <= c[0]) continue;
      const a = U + i * F.coverStep;
      paint.halo(f, a, Math.max(c[0], y0 - 5), a + F.coverStep, c[1], 4.5, 0.9);
    }
    const n = Math.floor(F.len / 10);
    for (let i = 0; i < n * 3; i++) { const u = U + hash(i, U, 8) * F.len, r = hash(i, U, 11); paint.streak(f, u, u + 0.8 + hash(i, U, 9) * 2.6, top - 0.5, (8 + hash(i, U, 10) * Math.min(30, H * 0.6)) * old, 0.7 + r * 0.3, r > 0.8 ? 2 : 0); }
    // damp blooms where water gets in
    for (let i = 0; i < n; i++) { const r = hash(i, U, 5); if (r < 0.5) paint.blob(f, U + r * 2 * F.len, lerp(Math.max(y0, F.gmin), y1, hash(i, U, 6) * 0.6), 3 + r * 8, 5 + r * 12, 0.45 * old, 1); }
  }
  return f;
}
export function streak(F, u0, u1, y, len = 3, k = 0.5, ch = 0) { if (F.wx?.fresh) paint.streak(F.wx, F.uoff + u0, F.uoff + u1, y, len, k, ch); }
/** Baked occlusion around an applied mass. */
export function occlude(F, u0, y0, u1, y1, r = 2.5, k = 0.8, inner = 0) { if (F.wx?.fresh) paint.halo(F.wx, F.uoff + u0, y0, F.uoff + u1, y1, r, k, 3, inner); }

/** Emit the wall skin between y0 and y1. */
export function skin(C, B, F, y0, y1, mat, o = {}) {
  const g = C.g; if (y1 - y0 < 0.01) return;
  g.mat(mat || B.st.wall); if (F.wx) g.user(F.wx.id, 0);
  if (o.tint) g.tint(o.tint);
  F.mesh(g, o.u0 ?? 0, y0, o.u1 ?? F.len, y1, { cutCover: true, d: o.d });
  g.user(0, 0); if (o.tint) g.tint(1);
  if (C.rec && (mat || B.st.wall) !== 'harl') wallRelief(C, F, o.u0 ?? 0, y0, o.u1 ?? F.len, y1, mat || B.st.wall, o);
}
function wallRelief(C, F, u0, y0, u1, y1, mat, o) {
  const holes = [];
  for (const h of F.holes) { if (h.noCut || h.y > y1 || h.y + h.op.h < y0) continue; for (const x of F.round ? [h.x, h.x - F.len, h.x + F.len] : [h.x]) if (x + h.op.w / 2 > u0 && x - h.op.w / 2 < u1) { const t = h.P?.t, op = h.op, e = t ? (t.surround === 'scots' ? 0.5 : t.surround === 'heavy' ? 0.45 : 0.16) : 0.2;
    const r = [x - op.w / 2 - e, h.y - 0.22, x + op.w / 2 + e, h.y + op.h + e];
    // follow the curve of arched heads so no flat rectangle is left in the spandrels
    if (op.rise > 0.4 && op.topAt && op.kind !== 'tudor' && !h.custom) {
      const ea = t ? (t.surround === 'heavy' ? 0.5 : t.surround === 'scots' ? 0.25 : t.hood ? 0.12 + clamp(0.1 + t.w * 0.022, 0.1, 0.36) : 0.14) : 0.3;
      const N = 12, hw = op.w / 2, prof = [];
      for (let i = 0; i <= N; i++) { const lx = -hw + (op.w * i) / N; let m = -1e9; for (let k = -2; k <= 2; k++) { const q = lx + (k * ea) / 2; if (Math.abs(q) <= hw) m = Math.max(m, op.topAt(q) + Math.sqrt(Math.max(0, ea * ea - (q - lx) ** 2))); } prof.push(h.y + Math.max(m, op.spring + ea * 0.5)); }
      r[4] = { x0: x - hw, w: op.w, prof, spring: h.y + op.spring + ea * 0.5, e: ea };
    }
    holes.push(r); } }
  for (const c of F.coverSpans || []) if (c[3] > y0 && c[2] < y1) holes.push([c[0], c[2], c[1], c[3]]);
  const r = { kind: 'wall', mat, u0, u1, y0, y1, uoff: F.uoff, voff: F.voff || 0, d: o.d || 0, holes, facade: F.wx ? F.wx.id : 0, hero: !!F.B?.hero, tint: o.tint };
  if (F.round) Object.assign(r, { round: true, c: F.c, r: F.r, a0: F.a0 }); else Object.assign(r, { o: F.o, t: F.t, n: F.n });
  C.relief.push(r);
}

export function openings(C, B, F) {
  for (const h of F.holes) {
    if (h.win && C.rec && !h.op.round && hash(h.x, h.y, F.uoff) < 0.3) { const hw = h.op.w / 2; C.ice(F.P(h.x - hw, h.y - 0.22, 0.13), F.P(h.x + hw, h.y - 0.22, 0.13), 0.45); }
    if (h.win) C.W8.place(F, h);
    else if (h.door && !h.custom) doorSurround(C, B, F, h);
  }
}

export function doorSurround(C, B, F, h) {
  const g = C.g, st = B.st, op = h.dop, E = h.E, D = 0.4, back = Math.max(1.4, B.b.wall) + 0.1, hw = op.w / 2;
  F.at(g, h.x, h.y, 0);
  const fam = st.gothic ? (st.id === 'decorated' ? 'rich' : st.id === 'perpendicular' ? 'perp' : 'gothic') : st.scots ? 'scots' : 'norman';
  g.mat(st.trim);
  const prof = surroundProfile(fam === 'scots' ? 'gothic' : fam, D, E, g.lod, 0.05).map((p) => p.slice());
  const outer = prof[prof.length - 1][0]; prof.push([outer + 0.04, -0.4, 0.8]);
  g.sweep(op.path, prof);
  g.sweep(op.path, [[0, -back, 0.6], [0, -D + 0.01, 0.7]]);
  g.mat('steps').floor(-hw - E, -back, hw + E, 0.3, 0.01);
  // fallback leaf, hidden once interiors supply the real one
  if (C.rec) C.leaves.push({ m: g.mat4(), w: op.w, h: op.h, rise: op.rise, room: h.door.a, door: h.door, gate: !!h.gate, round: op.kind === 'round' });
  g.mat(st.trim);
  if (g.lod < 2) {
    g.sweep([[-hw, op.spring - 0.3], ...op.head, [hw, op.spring - 0.3]], hoodProfile(outer, h.gate ? 0.25 : 0.16, g.lod).map((p, i, a) => (i === a.length - 1 ? [p[0], -0.4] : p)), { caps: true });
    if (g.lod === 0 && !st.scots) for (const s of [-1, 1]) K.shaft(g, s * (hw + E * 0.5), 0, op.spring, -D * 0.4, 0.07, st.gothic ? 'leaf' : 'cushion');
  }
  if (h.gate) { if (g.lod < 2) K.portcullis(g, op, -0.9, 0.3); }
  else {
    // steps down to the ground
    const gy = F.gnd(h.x), rise = h.y - gy;
    if (rise > 0.1 && rise < 3) {
      const n = Math.max(1, Math.round(rise / 0.17)), run = Math.max(1.5, rise / 0.4), land = 0.9;
      g.mat('steps').box(-hw - 0.5, -rise - 1, -0.3, hw + 0.5, 0.0, land, 'yz');
      g.at(0, -rise, land + run); K.steps(g, op.w + 1.0, rise, { riser: rise / n, tread: run / n }); g.pop();
      C.solid(-hw - 0.5, -1, -0.5, hw + 0.5, 0, land, 'castle.steps'); C.ramp([0, -rise, land + run + 0.1], [0, 0, land], op.w + 1.0, 'castle.steps');
    }
    if (F.clear(h.x - 1.3, h.y + op.h + 0.9, h.x + 1.3, h.y + op.h + 3, 0.1)) { L.reliefAt(C, 0, op.h + 1.0, 0, 2.2, Math.floor(hash(h.x, 2) * 3)); if (C.rec) F.take(h.x - 1.3, h.y + op.h + 0.9, h.x + 1.3, h.y + op.h + 3); }
  }
  for (const s of [-1, 1]) {
    const x = s * (hw + outer + 0.9);
    const lp = F.P(h.x + x, 0, 1); if (F.clear(h.x + x - 0.3, h.y + 2, h.x + x + 0.3, h.y + 3.6, 0.05, true) && F.exposed(h.x + x, h.y + 3) && !C.site.solidAt(lp[0], h.y + 3, lp[2], B.b, 0.4)) { if (st.id === 'founders' || st.id === 'romanesque') L.torchAt(C, x, 2.6, 0); else L.lanternAt(C, x, 3.1, 0, { light: s > 0 || h.gate }); }
  }
  g.pop();
}

// ------------------------------------------------------------------ dressing helpers
/** Horizontal course along exposed, unobstructed spans. */
export function course(C, B, F, y, o = {}) {
  const g = C.g, st = B.st, kind = o.kind || st.course, s = o.s || (kind === 'roll' ? 0.14 : 0.18);
  if (g.lod >= 2 && !o.far) { return; }
  const prof = o.prof || (kind === 'roll' ? PROF.roll(y, s, g.lod) : kind === 'band' ? PROF.band(y - 0.2, o.h || 0.45, s, g.lod) : PROF.string(y, s, g.lod));
  g.mat(o.mat || st.trim);
  for (const [a, b] of F.spans(o.u0 ?? 0, o.u1 ?? F.len, y - 0.25, y + 0.3, { cuts: o.cuts, holes: o.holes })) {
    const ext = !F.round && !o.noExt ? 0.02 : 0;
    F.mould(g, a - (a < 0.01 ? ext : 0), b + (b > F.len - 0.01 ? ext : 0), prof, { d: o.d });
    streak(F, a, b, y - 0.3, 3.5, 0.5); if (F.wx?.fresh) paint.shade(F.wx, F.uoff + a, F.uoff + b, y - 0.2, 0.9, 0.45);
    if (C.rec && !F.round && s >= 0.25 && b - a > 3) C.ice(F.P(a, y - 0.2, s), F.P(b, y - 0.2, s), 0.5);
  }
}

/** Continuous moulding around all facades of a rect/poly building, mitred at corners where exposed. */
export function ringMould(C, B, y, prof, o = {}) {
  const g = C.g; g.mat(o.mat || B.st.trim);
  const Fs = B.F, h = o.h ?? 1;
  if (Fs[0].round) { const F = Fs[0]; for (const [a, b] of F.spans(0, F.len, y - h, y, { holes: o.holes ?? false, cuts: o.cuts })) F.mould(g, a, b, prof, { d: o.d }); return; }
  // gather exposed spans; join across corners
  let runs = [], cur = null;
  const all = Fs.map((F) => F.spans(0, F.len, y - h, y, { holes: o.holes ?? false, cuts: F.topCuts }));
  if (all.every((s, i) => s.length === 1 && s[0][0] < 0.01 && s[0][1] > Fs[i].len - 0.01)) {
    g.run(loop(Fs, o.d || 0), prof, { closed: true }); return;
  }
  Fs.forEach((F, i) => {
    for (const [a, b] of all[i]) {
      const A = F.P(a, 0, o.d || 0), Bp = F.P(b, 0, o.d || 0);
      if (cur && a < 0.01 && cur.open) cur.pts.push([Bp[0], Bp[2]]); else { cur = { pts: [[A[0], A[2]], [Bp[0], Bp[2]]], start: i === 0 && a < 0.01 }; runs.push(cur); }
      cur.open = b > F.len - 0.01;
    }
    if (!all[i].length && cur) cur.open = false;
  });
  if (runs.length > 1 && runs[0].start && runs[runs.length - 1].open) { const l = runs.pop(); runs[0].pts = [...l.pts, ...runs[0].pts.slice(1)]; }
  for (const r of runs) g.run(r.pts, prof, { caps: true });
}
/** Plan loop of a polygonal building in the winding Geo.run expects. */
export function loop(Fs, d = 0) {
  const pts = Fs.map((F, i) => {
    const P = Fs[(i + Fs.length - 1) % Fs.length];
    const bx = F.n[0] + P.n[0], bz = F.n[1] + P.n[1], k = d / (1 + F.n[0] * P.n[0] + F.n[1] * P.n[1]);
    return [F.o[0] + bx * k, F.o[1] + bz * k];
  });
  // ensure travel direction has outward on the right
  const F = Fs[0], e = F.P(F.len, 0), n1 = Fs[1].o;
  return Math.hypot(e[0] - n1[0], e[2] - n1[1]) < 0.1 ? pts : pts.reverse();
}

/** Crenellated parapet on a facade. out = projection of outer face. */
export function parapet(C, B, F, y, o = {}) {
  const g = C.g, st = B.st, out = o.out ?? 0, t = o.t ?? 0.55, sill = o.sill ?? 1.0, kind = o.kind || st.merlon, mw = o.mw ?? 1.7, gap = o.gap ?? 0.9, mh = o.mh ?? 1.1;
  const spans = o.spans || F.spans(o.u0 ?? 0, o.u1 ?? F.len, y - 0.2, y + 1.5, { holes: false, cuts: F.topCuts });
  for (let [a, b] of spans) {
    const full = F.round && b - a > F.len - 0.01;
    if (!F.round && o.extend !== false) { if (a < 0.01) a -= out; if (b > F.len - 0.01) b += out; }
    g.mat(o.wall || st.wall);
    F.mould(g, a, b, [[out, y - (o.below ?? 0.4)], [out, y + sill], [out - t, y + sill], [out - t, y - 0.2, 0.8]]);
    if (g.lod === 0 && kind !== 'rough') { g.mat(st.trim); F.mould(g, a, b, PROF.coping(y + sill, t, 1), { d: out }); }
    if (o.plain || !C.rec) continue;
    const len = b - a, n = Math.max(1, Math.round((len + (full ? 0 : gap)) / (mw + gap))), pitch = (len + (full ? 0 : gap)) / n;
    for (let i = 0; i < n; i++) {
      const u = a + (pitch - gap) / 2 + i * pitch;
      if (o.skip && o.skip(u)) continue;
      F.at(g, u, y + sill + 0.05, out); L.merl(C, 0, 0, 0, (pitch - gap) * (F.round ? (F.r + out) / F.r : 1), kind, mh); g.pop();
      if (i % 9 === 4 && o.perch !== false) { const p = F.P(u, y + sill + mh + 0.2, out - t / 2); L.perch(C, p[0], p[1], p[2]); }
    }
  }
}

/** Machicolated / corbelled oversailing under y. Returns projection. */
export function machicolate(C, B, F, y, o = {}) {
  const g = C.g, st = B.st, out = o.out ?? 0.8, h = o.h ?? 1.8, pitch = o.pitch ?? 1.1;
  const spans = o.spans || F.spans(o.u0 ?? 0, o.u1 ?? F.len, y - h, y, { holes: false });
  for (let [a, b] of spans) {
    let a2 = a, b2 = b; if (!F.round) { if (a < 0.01) a2 -= out; if (b > F.len - 0.01) b2 += out; }
    g.mat(o.wall || st.wall);
    if (g.lod >= 2) { F.mould(g, a2, b2, [[-0.05, y - h, 0.6], [out, y - h * 0.3, 0.8], [out, y]]); continue; }
    F.mould(g, a2, b2, [[-0.05, y - 0.55, 0.4], [out, y - 0.55, 0.6], [out, y]]);
    if (g.lod === 0) { g.mat(st.trim); F.mould(g, a2, b2, PROF.roll(y - 0.5, 0.1, 1), { d: out }); }
    if (C.rec) {
      const n = Math.max(1, Math.round((b - a) / pitch));
      for (let i = 0; i < n; i++) { F.at(g, a + ((i + 0.5) * (b - a)) / n, y - 0.5, 0); C.put('corbel', 0, 0, 0, { s: [1.1, (h - 0.5) / 1.4, out / 0.8] }); g.pop(); }
    }
    streak(F, a, b, y - h, 7, 0.7); if (F.wx?.fresh) paint.shade(F.wx, F.uoff + a, F.uoff + b, y - 0.5, h + 3, 1);
    if (!F.round) C.ice(F.P(a, y - 0.55, out), F.P(b, y - 0.55, out), 0.8);
  }
  return out;
}

/** Corbel table under eaves. */
export function corbelTable(C, B, F, y, o = {}) {
  const g = C.g;
  ringless(C, B, F, y, PROF.cornice(y, o.s ?? 0.4, g.lod, o.back ?? -0.4));
  if (!C.rec) return;
  for (const [a, b] of F.spans(0, F.len, y - 1.5, y, { holes: false })) {
    const n = Math.floor((b - a) / (o.pitch ?? 0.9));
    for (let i = 0; i < n; i++) { const u = a + ((i + 0.5) * (b - a)) / n; if (!F.clear(u - 0.2, y - 1.4, u + 0.2, y - 0.6, 0.05, true)) continue; F.at(g, u, y - 0.55, 0); if (o.heads && i % 5 === 2 && L.hasSculpt()) L.grotesqueAt(C, 0, -0.3, 0, 0.8); else C.put('corbel_s', 0, 0, 0, { s: o.k ?? 1.2 }); g.pop(); }
  }
}
function ringless(C, B, F, y, prof) {
  const g = C.g; g.mat(B.st.trim);
  for (const [a, b] of F.spans(0, F.len, y - 0.8, y, { holes: false })) F.mould(g, a - (!F.round && a < 0.01 ? 0.2 : 0), b + (!F.round && b > F.len - 0.01 ? 0.2 : 0), prof);
}

/** Positions between window columns suitable for buttresses. */
export function bayLines(F, spacing = 7.5, margin = 3) {
  if (F.round) return [];
  const k = Math.max(1, Math.floor((F.len - margin * 2) / spacing)), pitch = (F.len - margin * 2) / k, out = [];
  for (let i = 0; i <= k; i++) out.push(margin + i * pitch);
  return out;
}

/** Is the space in front of the facade free for an applied mass? */
export function frontFree(C, B, F, u, w, d, y0, y1, o = {}) {
  if (!F.clear(u - w / 2, y0, u + w / 2, y1, o.pad ?? 0.15)) return false;
  if (!F.exposedRect(u - w / 2, Math.max(y0, F.gnd(u)), u + w / 2, y1)) return false;
  const p = F.P(u, 0, d / 2 + 0.2), r = Math.max(w, d) / 2;
  if (C.site.kept(p[0], p[2], r * 0.8, y0, y1, o.kinds)) return false;
  if (C.site.blocked(p[0], p[2], r * 0.6, y0, y1, B.b, false)) return false;
  if (C.site.coversWindow(p[0], p[2], r, y0, y1, { reach: 3.2, pad: 0, only: (q) => q.seeThrough && q.building !== B.id })) return false;
  return true;
}

export function buttressAt(C, B, F, u, y0, h, o = {}) {
  const g = C.g, st = B.st, w = o.w ?? 1.3, d = o.d ?? 1.6;
  F.at(g, u, y0, 0);
  const top = K.buttress(g, { w, d, h, kind: o.kind || st.buttress || 'stepped', wall: o.wall || st.wall, trim: st.trim, drop: o.drop ?? 0, ground: o.drop > 0 ? clamp(F.gnd(u) - y0, -o.drop, 0) : 0, top: o.top, stages: o.stages });
  if (o.pin) L.pin(C, 0, top.y, Math.max(top.z, 0.3), o.pin, st.pinnacle || 'needle', { w: Math.min(top.w || w, 1.4) * 0.9 });
  if (o.drop > 0 && h > 3) C.solid(-w / 2, -2, 0, w / 2, Math.min(h, 8), d);
  g.pop();
  F.take(u - w / 2, y0, u + w / 2, y0 + h);
  occlude(F, u - w / 2, y0, u + w / 2, y0 + h, 1 + d, 0.75);
  streak(F, u - w / 2 - 0.4, u + w / 2 + 0.4, y0 + h, 6, 0.6);
  return top;
}

/** Quoins on the left corner of a planar facade. */
export function quoins(C, B, F, y0, y1) {
  const g = C.g; if (g.lod > 0 || F.round || F.poly) return;
  g.mat(B.st.trim); F.at(g, 0, 0, 0);
  for (let y = y0, i = 0; y < y1 - 0.4; y += 0.45, i++) {
    if (!F.exposed(0.3, y)) continue;
    const L1 = i % 2 ? 0.45 : 0.8, L2 = i % 2 ? 0.8 : 0.45;
    const e = 0.06 + ((i * 5) % 3) * 0.008; g.box(-e, y + 0.01, -L2, L1, y + 0.44, e, 'zX');
  }
  g.pop();
}

/** Fill blank wall areas with history and secondary detail. */
export function scatter(C, B, F, y0, y1, o = {}) {
  if (!C.rec) return;
  const g = C.g, st = B.st, area = F.len * (y1 - y0), n = Math.floor(area / (o.density ?? 160));
  for (let i = 0; i < n; i++) {
    const r = hash(F.uoff, i, 11), r2 = hash(F.uoff, i, 12), r3 = hash(F.uoff, i, 13);
    let u = 1.5 + r * (F.len - 3);
    const fl = Math.floor((r2 * (y1 - y0)) / 6), y = y0 + fl * 6 + 1.3;
    if (y + 4 > y1 || y < F.gnd(u) + 1) continue;
    // prefer alignment with an existing column
    if (F.cols.length && r3 < 0.3) { const c = F.cols[Math.floor(r * F.cols.length)]; u = c; }
    if (!F.clear(u - 1.3, y - 0.4, u + 1.3, y + 3.8, 0.5) || !F.exposedRect(u - 1.5, y, u + 1.5, y + 4)) continue;
    const p = F.P(u, y, 1.5); if (C.site.blocked(p[0], p[2], 1, y, y + 4, B.b)) continue;
    F.at(g, u, y, 0);
    const k = hash(F.uoff, i, 14);
    if (k < 0.3) C.put(st.gothic ? 'blocked_g' : 'blocked', 0, 0, 0);
    else if (k < 0.55) { if (st.gothic || st.id === 'romanesque') { C.put(st.gothic ? 'blind' : 'blind_r', 0, 0, 0); } else L.xlight(C, 'slit', 0, 0.5, 0, { s: 1.2 }); }
    else if (k < 0.85) L.xlight(C, k < 0.68 ? L.pairFor(st) : st.id === 'founders' || st.scots ? 'slit' : L.xwinFor(st), 0, 0.6, 0, { s: 1.1, lit: 0.7 });
    else C.put('tie', 0, 1, 0, { s: 1.1 });
    g.pop();
    F.take(u - 1.3, y - 0.4, u + 1.3, y + 3.8);
  }
}

/** Record an ivy site on a facade. */
export function ivy(C, F, u0, w, y0, h, kind = 'climb') {
  if (!C.rec) return;
  const holes = [];
  for (const q of F.holes) { const du = F.du(q.x, u0); if (du + q.op.w / 2 < 0 || du - q.op.w / 2 > w || q.y > y0 + h || q.y + q.op.h < y0) continue; holes.push([du - q.op.w / 2 - 0.2, q.y - y0 - 0.2, du + q.op.w / 2 + 0.2, q.y + q.op.h - y0 + 0.2]); }
  const seed = hash(u0, y0, F.uoff);
  if (F.round) { const n = F.N(u0); C.ivy.push({ o: [F.c[0], y0, F.c[1]], t: [n[1], -n[0]], n, w, h, seed, kind, radius: F.r, holes }); }
  else C.ivy.push({ o: F.P(u0, y0, 0), t: F.t, n: F.n, w, h, seed, kind, holes });
}
/** Try to hang a banner somewhere along F, shrinking it to fit between openings. */
export function anyBanner(C, F, y, house, seed, o = {}) {
  if (!C.rec) return false;
  for (const [w, h] of o.sizes || [[2.6, 9], [2.0, 7], [1.5, 5.5]]) for (let i = 0; i < 12; i++) {
    const u = 2 + w / 2 + hash(seed, i, F.uoff) * Math.max(0, F.len - 4 - w), p = F.P(u, y, 2);
    if (C.site.blocked(p[0], p[2], w / 2, y - h, y, F.B?.b, false) || C.site.kept(p[0], p[2], 1, y - h, y)) continue;
    if (banner(C, F, u, y, w, h, house, o.d ?? 0.45)) return true;
  }
  return false;
}
export function banner(C, F, u, y, w, h, house, d = 0.5) {
  if (!C.rec) return false;
  if (!F.clear(u - w / 2, y - h, u + w / 2, y + 0.5, 0.2) || !F.exposedRect(u - w / 2, y - h, u + w / 2, y)) return false;
  F.at(C.g, u, y, d); C.addBanner(0, 0, 0, w, h, house); C.g.pop(); F.take(u - w / 2, y - h, u + w / 2, y); return true;
}
