// Tower crowns beyond the plain cone: Rhenish helms, timber hoardings, crow-stepped cap houses,
// pepperpots, bell-cast roofs and clustered stacks. Drawn in the current frame with the eave or deck at y=0.
import { TAU, clamp, hash } from '../core/geo.js';
import * as K from '../kit/parts.js';
import * as L from './kitlib.js';
import { PROF } from '../kit/arch.js';
import { gableRoof, greatSpire } from './roofs.js';
import { isStoneRoof } from './styles.js';

const roofMat = (m, alt = 'slate') => (!m || isStoneRoof(m) ? alt : m);
const ring = (r, prof) => prof.map((p) => [Math.max(0.01, r + p[0]), p[1], p[2]]);
const sq = (a, b = a) => [[-a, b], [a, b], [a, -b], [-a, -b]];

function topper(C, y, fs, o) {
  if (o.flag !== undefined) L.flagAt(C, 0, y - 0.3, 0, 3 + fs * 2, 3 + fs * 1.8, o.flag, o.keepFlag);
  else if (o.vane !== undefined) { C.g.mat('leadwork').cone(0, y - fs, 0, fs * 0.3, fs * 1.6, 6); C.addVane(0, y + fs * 0.3, 0, clamp(fs * 1.1, 0.8, 2.5), o.vane); }
  else L.fin(C, 0, y - fs * 0.6, 0, fs);
}

/** Rhenish helm: four gables over a square of half width hw, folded into a rhombic spire. */
export function helmRoof(C, hw, h, o = {}) {
  const g = C.g, mat = roofMat(o.mat, 'slate_blue'), wall = o.wall || 'rubble', trim = o.trim || 'trim', gh = Math.min(h * 0.45, hw * 2.1);
  const apex = [0, h, 0], e = hw + 0.12;
  for (let i = 0; i < 4; i++) {
    g.at(0, 0, 0, (i * TAU) / 4);
    g.at(0, 0, hw); K.gable(g, hw, gh, o.gable || 'coped', { wall, trim, t: 0.5, up: 0.2, finial: false });
    if (hw > 2.2) L.xlight(C, o.win || (hw > 3.5 ? 'xwin_p' : 'xwin_o'), 0, gh * 0.1, 0.14, { s: clamp(hw / 3.4, 0.8, 1.7), lit: 0.8 });
    g.pop();
    // rhombus from this corner up between two gable peaks to the apex
    const c = [e, -0.15, e], a = [0, gh + 0.15, hw - 0.2], b = [hw - 0.2, gh + 0.15, 0];
    g.mat(mat); g.triangle(c, b, apex); g.triangle(c, apex, a);
    if (g.lod < 2) g.mat(mat.startsWith('copper') ? 'bronze' : 'leadwork').beam(c, apex, clamp(hw * 0.05, 0.12, 0.3));
    g.pop();
  }
  C.count('spires');
  topper(C, h, o.fs ?? clamp(hw * 0.3, 0.6, 2.5), o);
}

/** Square drum carrying a helm, for round towers. */
export function helmCrown(C, r, h, o = {}) {
  const g = C.g, hw = o.hw ?? r * 0.72, dh = o.drum ?? clamp(r * 0.55, 2, 6), wall = o.wall || 'rubble';
  g.at(0, 0, 0, o.yaw || 0);
  g.mat(wall).box(-hw, -0.3, -hw, hw, dh, hw, 'yY');
  g.mat(o.trim || 'trim').run(sq(hw), PROF.string(dh - 0.3, 0.22, g.lod), { closed: true });
  if (dh > 3) for (let i = 0; i < 4; i++) { g.at(0, 0, 0, (i * TAU) / 4); L.xlight(C, o.win || 'xwin_r', 0, 0.7, hw, { s: clamp((dh - 1.4) / 2.4, 0.7, 1.5) }); g.pop(); }
  g.move(0, dh, 0); helmRoof(C, hw, Math.max(h - dh * 0.5, hw * 3.4), o); g.pop();
}

/** Timber hoarding jettied around a round (sides=0) or polygonal tower top, under a broad flared roof. */
export function hoarding(C, r, h, o = {}) {
  const g = C.g, out = o.out ?? clamp(r * 0.2, 0.6, 1.8), R = r + out, hh = o.hh ?? clamp(r * 0.55, 2.6, 4.8), n = o.sides || clamp(Math.round(R * 2.2), 10, 20);
  const mat = roofMat(o.mat, 'shingle'), a0 = o.sides ? Math.PI / n : 0, ap = R * Math.cos(Math.PI / n);
  const lo = { seg: n, flat: true, a0 };
  g.mat('timber').ao(0.5).lathe([[r - 0.4, 0], [R, 0]], lo); g.ao(1);
  g.lathe([[R, 0], [R, hh]], { ...lo, faceUV: true });
  g.mat('dark').lathe([[R + 0.04, hh * 0.6], [R + 0.04, hh * 0.8]], lo);
  g.mat('timber_h').lathe([[R + 0.12, -0.3], [R + 0.12, 0.2], [R - 0.1, 0.2]], lo);
  g.lathe([[R + 0.1, hh * 0.52], [R + 0.1, hh * 0.6], [R - 0.05, hh * 0.6]], lo);
  g.lathe([[R + 0.1, hh * 0.8], [R + 0.1, hh * 0.86]], lo);
  const t = clamp(r * 0.05, 0.18, 0.36), drop = o.drop ?? out * 1.9;
  g.mat('timber');
  if (g.lod < 2) for (let i = 0; i < n; i++) {
    const a = a0 + (i / n) * TAU, sx = Math.sin(a), cz = Math.cos(a);
    g.beam([sx * R, -0.25, cz * R], [sx * R, hh, cz * R], t, t, { skip: 'yY' });
    if (i % 2 === 0 || n <= 12) { g.beam([sx * (r - 0.3), -drop, cz * (r - 0.3)], [sx * (R - 0.1), -0.15, cz * (R - 0.1)], t * 1.1, t * 1.1, { skip: 'yY' }); g.beam([sx * (r - 0.3), -0.2, cz * (r - 0.3)], [sx * (R + 0.2), -0.2, cz * (R + 0.2)], t * 1.2); }
  } else g.lathe([[r - 0.2, -drop], [R, 0]], lo);
  if (C.rec) for (let i = 0; i < n; i += Math.max(2, Math.round(n / 5))) {
    const a = a0 + ((i + 0.5) / n) * TAU;
    g.at(Math.sin(a) * ap, hh * 0.12, Math.cos(a) * ap, a); L.xlight(C, 'slit', 0, 0, 0, { s: [1.4, hh * 0.2, 1], lit: 0.8 }); g.pop();
  }
  g.at(0, hh, 0);
  greatSpire(C, R + 0.45, h, { mat, kind: o.kind || 'flare', sides: o.sides || 0, tiers: r > 5 ? 1 : 0, t0: 0.22, lucarnes: 4, flag: o.flag, vane: o.vane, keepFlag: o.keepFlag, trim: 'timber' });
  g.pop();
}

/** Square timber hoarding over a square tower of half width hw. */
export function squareHoarding(C, hw, h, o = {}) {
  const g = C.g, out = o.out ?? 1.2, R = hw + out, hh = o.hh ?? 4;
  g.mat('timber').ao(0.5).floor(-R, -R, R, R, 0, true); g.ao(1);
  g.box(-R, 0, -R, R, hh, R, 'yY');
  g.mat('dark').box(-R - 0.04, hh * 0.6, -R - 0.04, R + 0.04, hh * 0.8, R + 0.04, 'yY');
  g.mat('timber_h').box(-R - 0.12, -0.3, -R - 0.12, R + 0.12, 0.2, R + 0.12, 'yY');
  g.box(-R - 0.1, hh * 0.52, -R - 0.1, R + 0.1, hh * 0.6, R + 0.1, 'yY');
  const n = Math.max(3, Math.round((R * 2) / 1.8));
  for (let i = 0; i < 4; i++) {
    g.at(0, 0, 0, (i * TAU) / 4); g.mat('timber');
    if (g.lod < 2) for (let k = 0; k < n; k++) {
      const x = -R + (k * 2 * R) / n;
      g.box(x - 0.15, -0.25, R - 0.15, x + 0.15, hh, R + 0.15, 'yY');
      if (Math.abs(x) < hw - 0.3 && k % 2 === 0) g.beam([x, -out * 2, hw - 0.2], [x, -0.2, R - 0.1], 0.3, 0.3, { skip: 'yY' });
    }
    L.xlight(C, 'slit', R * 0.4, hh * 0.12, R, { s: [1.4, hh * 0.2, 1], lit: 0.8 });
    g.pop();
  }
  g.at(0, hh, 0);
  greatSpire(C, (R + 0.5) * Math.SQRT2, h, { mat: roofMat(o.mat, 'shingle'), kind: 'flare', sides: 4, tiers: 1, t0: 0.22, lucarnes: 4, flag: o.flag, vane: o.vane, keepFlag: o.keepFlag });
  g.pop();
}

/** Crow-stepped cap house standing on a deck, with gable stacks. Ridge along X. */
export function capHouse(C, len, span, h, o = {}) {
  const g = C.g, wall = o.wall || 'towerhouse', trim = o.trim || 'trim_warm', mat = roofMat(o.mat), wh = o.wh ?? clamp(span * 0.5, 3, 8);
  const gh = o.gh ?? clamp(h - wh, span * 0.8, span * 1.1);
  g.mat(wall).box(-len / 2, -0.3, -span / 2, len / 2, wh, span / 2, 'yY');
  const win = o.win || 'xwin_pf', n = Math.max(1, Math.floor(len / 5));
  for (const s of [1, -1]) {
    g.at(0, 0, (s * span) / 2, s > 0 ? 0 : Math.PI);
    for (let i = 0; i < n; i++) L.xlight(C, win, -len / 2 + ((i + 0.5) * len) / n, wh * 0.3, 0, { s: clamp(wh / 4.5, 0.8, 1.4), lit: 0.75 });
    g.mat(trim).mould(-len / 2, len / 2, PROF.string(wh - 0.25, 0.2, g.lod));
    g.pop();
  }
  g.at(0, wh, 0);
  gableRoof(C, { len, span, h: gh, mat, wall, trim, gable: o.gable || 'crow', eave: 0.35 });
  for (const s of [-1, 1]) {
    L.chimneyAt(C, s * (len / 2 - 0.4), gh - 1.5, 0, 4 + span * 0.3, o.chimney || 'stack', { yaw: Math.PI / 2, s: clamp(span / 7, 1, 1.7), shallow: true, smoke: s > 0 });
    g.at((s * len) / 2, 0, 0, (s * Math.PI) / 2); L.xlight(C, o.endWin || 'xwin_f', 0, gh * 0.15, 0.08, { s: clamp(span / 7, 0.8, 1.5) }); g.pop();
  }
  if (span > 6.5) for (const s of [1, -1]) L.xlight(C, 'dorms_crow', s * len * 0.15, gh * 0.1, s * (span / 2) * 0.9, { s: clamp(span / 9, 0.9, 1.5), yaw: s > 0 ? 0 : Math.PI });
  if (o.flag !== undefined || o.vane !== undefined) topper(C, gh, 1.4, o);
  g.pop();
  C.count('spires');
}

/** Pepperpot: oversailing drum pierced by a ring of lights under a domed, pointed cap. */
export function pepperpot(C, r, h, o = {}) {
  const g = C.g, wall = o.wall || 'towerhouse', trim = o.trim || 'trim', n = o.sides || g.L(clamp(Math.round(r * 5), 12, 32), 12, 8), lo = { seg: n, flat: !!o.sides, a0: o.sides ? Math.PI / n : 0 };
  const R = r * 1.14, dh = o.dh ?? clamp(r * 1.0, 1.8, 6);
  g.mat(trim).lathe(ring(r, PROF.corbelCourses(0, R - r, 3, g.lod)), lo);
  g.mat(wall).lathe([[R, 0], [R, dh]], { ...lo, uv: 'y' });
  g.mat(trim).lathe(ring(R, PROF.cornice(dh, clamp(r * 0.1, 0.15, 0.4), Math.max(1, g.lod))), lo);
  if (C.rec) {
    const k = o.sides ? o.sides / 2 : clamp(Math.round(R * 1.5), 4, 8), ap = o.sides ? R * Math.cos(Math.PI / n) : R;
    for (let i = 0; i < k; i++) { const a = (i / k) * TAU; g.at(Math.sin(a) * (ap - 0.05), dh * 0.25, Math.cos(a) * (ap - 0.05), a); L.xlight(C, R > 2.6 ? 'xwin_o' : 'slit', 0, 0, 0, { s: clamp(dh / 3.2, 0.6, 1.5), lit: 0.8 }); g.pop(); }
  }
  g.at(0, dh, 0);
  greatSpire(C, R + 0.2, h, { mat: roofMat(o.mat, 'lead'), kind: 'dome', sides: o.sides || 0, tiers: 0, flag: o.flag, vane: o.vane, keepFlag: o.keepFlag, trim });
  g.pop();
}

/** A huddle of stacks of different heights on a shared base. */
export function stackCluster(C, x, y, z, h, o = {}) {
  const g = C.g, s = o.s ?? 1.3, seed = hash(x, z, y);
  g.at(x, y, z, o.yaw || 0);
  g.mat(o.wall || 'rubble').box(-2.6 * s, -(o.below ?? 6), -1.3 * s, 2.6 * s, h * 0.3, 1.3 * s, 'yY');
  g.mat(o.trim || 'trim').taper(0, 0, h * 0.3, h * 0.3 + 0.8, 5.3 * s, 2.7 * s, 4.6 * s, 2.0 * s);
  const kinds = o.kinds || ['cluster', 'twin', 'stack'];
  L.chimneyAt(C, -1.3 * s, h * 0.3, 0.2 * s, h * (0.8 + seed * 0.3), kinds[0], { s, shallow: true, smoke: true });
  L.chimneyAt(C, 1.4 * s, h * 0.3, -0.3 * s, h * (0.55 + seed * 0.3), kinds[1], { s: s * 0.9, shallow: true, yaw: Math.PI / 2 });
  if (seed > 0.3) L.chimneyAt(C, 0.2 * s, h * 0.3, 0.7 * s, h * 0.5, kinds[2], { s: s * 0.8, shallow: true });
  g.pop();
}

/** Dispatch for a round tower crown. Returns true when handled. */
export function crown(C, kind, r, h, o = {}) {
  switch (kind) {
    case 'helm': helmCrown(C, r, h, o); return true;
    case 'hoard': hoarding(C, r, h * 0.8, o); return true;
    case 'caphouse': C.g.at(0, 0, 0, o.yaw || 0); capHouse(C, r * 1.5, r * 1.15, h, o); C.g.pop(); return true;
    case 'pepper': pepperpot(C, r, h * 0.65, o); return true;
    default: return false;
  }
}

const ROOFS = ['slate', 'slate_blue', 'slate_purple', 'slate_green', 'slate_moss', 'lead'];
/** Choose a crown for a generic turret so neighbours differ. Mutates and returns the spec. */
export function varyTurret(t, seed, o = {}) {
  const st = t.st, r = t.r, k = hash(seed, 17.3), k2 = hash(seed, 4.1), own = roofMat(t.mat || st.spire, st.roof);
  const alt = k2 < 0.55 ? own : ROOFS[Math.floor(k2 * 97) % ROOFS.length];
  const rh = t.roofH ?? r * 4;
  if (t.crown === 'lantern') return t;
  if (st.gothic) {
    if (k < 0.14) Object.assign(t, { crown: 'helm', sides: 8, mat: alt === 'lead' ? 'lead' : own });
    else if (k < 0.3) Object.assign(t, { crown: 'pepper', mat: k2 < 0.6 ? 'lead' : k2 < 0.75 ? 'copper_dark' : own, roofH: rh * 0.9 });
    else if (k < 0.45) Object.assign(t, { crown: undefined, kind: 'bell', mat: alt, roofH: rh * 0.9, pins: 0 });
    else if (k < 0.55) Object.assign(t, { crown: undefined, kind: 'flare', sides: 8, mat: own, roofH: rh * 0.85 });
    else if (k < 0.62 && r > 2) Object.assign(t, { crown: 'open', fire: k2 < 0.4 });
    else if (k < 0.75) Object.assign(t, { mat: own, crockets: false });
    return t;
  }
  if (k < 0.18) Object.assign(t, { crown: undefined, kind: 'bell', mat: alt, roofH: rh * 0.85 });
  else if (k < 0.34) Object.assign(t, { crown: 'pepper', mat: k2 < 0.4 ? 'lead' : alt, roofH: rh });
  else if (k < 0.48) Object.assign(t, { crown: undefined, kind: 'flare', mat: alt, roofH: rh * 0.8 });
  else if (k < 0.62 && r > 1.9) Object.assign(t, { crown: 'open', fire: k2 < 0.35 });
  else if (k < 0.74 && r > 2.6) Object.assign(t, { crown: 'hoard', mat: k2 < 0.5 ? 'shingle' : own, roofH: rh * 0.85 });
  else if (k < 0.84 && r > 2.4) Object.assign(t, { crown: st.scots && r > 3.4 ? 'caphouse' : 'helm', mat: alt, roofH: rh * 0.95 });
  else if (k < 0.84) Object.assign(t, { crown: undefined, kind: 'dome', mat: alt, roofH: rh * 0.7 });
  return t;
}
