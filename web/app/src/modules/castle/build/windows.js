// Window assembly: dressing per style, shared instanced templates, unique hero windows.
import { clamp, hash, lerp, Geo } from '../core/geo.js';
import { opening, surroundProfile, hoodProfile, PROF, bar, circle, offsetPath, voussoirs, arc } from '../kit/arch.js';
import { tracery, emitTracery, roseTracery } from '../kit/tracery.js';
import { boss, shaft, crocketRun, stoneFinial } from '../kit/parts.js';
import { ART } from '../mat/art.js';
import { addBacking } from '../core/backing.js';
import { windowLight, spill, warmRGB } from '../core/night.js';
import { roomOwner } from '../../../world/ownership.js';

export const WF = { open: 1, stained: 2, thick: 4, always: 8, clear: 16, hero: 32, rose: 64, traced: 128, flat: 256, focal: 512 };
const SHAPE = { round: 'round', lancet: 'lancet', gothic: 'gothic', tudor: 'tudor', mullion: 'flat', rose: 'rose', oculus: 'oculus' };
export const archKind = (shape) => SHAPE[shape] || shape;
export const segsFor = (w, lod) => { const b = w > 8 ? 14 : w > 4 ? 10 : w > 2 ? 8 : 6; return lod === 0 ? b : lod === 1 ? Math.max(3, b >> 1) : Math.max(2, b >> 2); };

/** An opening grown outward by e (sides and head), keeping the sill. Used for the wall cut. */
export function grow(op, e) {
  if (e <= 1e-4) return op;
  if (op.round) {
    const r = op.r + e, path = op.path.map((p) => [(p[0] * r) / op.r, op.h / 2 + ((p[1] - op.h / 2) * r) / op.r + e]);
    const h = op.h + 2 * e;
    return { kind: 'circle', w: op.w + 2 * e, h, r, spring: h / 2, rise: r, path, head: path, closed: true, round: true, dy: -e,
      topAt: (x) => h / 2 + Math.sqrt(Math.max(0, r * r - x * x)), halfAt: (y) => Math.sqrt(Math.max(0, r * r - (y - h / 2) ** 2)), outline: () => path };
  }
  const head = offsetPath(op.head, e);
  head[0] = [-op.w / 2 - e, op.spring]; head[head.length - 1] = [op.w / 2 + e, op.spring];
  const mid = head.length >> 1; head[mid] = [0, head[mid][1]];
  const top = head[mid][1], left = head.slice(0, mid + 1).map((p) => [p[0], p[1] - op.spring]);
  const w = op.w + 2 * e, path = op.spring > 1e-4 ? [[-w / 2, 0], ...head, [w / 2, 0]] : head;
  return { kind: op.kind, w, h: top, spring: op.spring, rise: top - op.spring, path, head, left, closed: false, round: false, dy: 0,
    topAt: (x) => op.topAt(clamp(x * (op.w / w), -op.w / 2, op.w / 2)) + e, halfAt: (y) => op.halfAt(Math.max(0, y - e)) + e, outline: () => path };
}
/** Scaled view of an opening (for instanced templates). */
function scaled(op, sx, sy) {
  if (Math.abs(sx - 1) < 1e-3 && Math.abs(sy - 1) < 1e-3) return op;
  const S = (p) => [p[0] * sx, p[1] * sy];
  const path = op.path.map(S), head = op.head.map(S);
  return { ...op, w: op.w * sx, h: op.h * sy, r: op.r && op.r * sx, spring: op.spring * sy, rise: op.rise * sy, path, head, left: op.left && op.left.map(S), dy: (op.dy || 0) * sy,
    topAt: (x) => op.topAt(x / sx) * sy, halfAt: (y) => op.halfAt(y / sy) * sx, outline: () => path };
}

const ALT = { decorated: ['flowing', 'geometric', 'reticulated'], perpendicular: ['perpendicular', 'perpendicular', 'y'], earlyEnglish: ['y', 'lancet', 'geometric'], baronial: ['y', 'geometric', 'y'] };

/** Describe how a plan window is dressed. */
export function dressWindow(w, st, b) {
  const W = w.width, H = w.height, kind = archKind(w.shape);
  const bh = hash(b ? b.center[0] : 0, b ? b.center[1] : 0, 1.7);
  const tier = W < 1.7 ? 0 : W < 3 ? 1 : 2;
  let tr = st.tracery[tier], surround = st.surround;
  const pointed = kind === 'gothic' || kind === 'lancet';
  if (kind === 'flat') { const v = hash(b ? b.center[0] : 0, Math.floor((w.floor || 0) / 3), 4.4); tr = W < 1.15 ? 'none' : v < 0.4 ? 'mullion' : v < 0.75 ? 'lights' : 'cross'; surround = 'scots'; }
  else if (kind === 'round') { tr = W < 1.5 ? 'none' : 'norman'; if (surround !== 'heavy') surround = 'norman'; }
  else if (kind === 'tudor') { tr = 'perpendicular'; surround = 'perp'; }
  else if (pointed) {
    if (surround === 'heavy' || surround === 'norman') surround = 'gothic';
    const alt = ALT[st.id] || ALT.earlyEnglish;
    if (tier === 0) tr = 'single';
    else if (tier === 1) tr = W < 1.95 ? (kind === 'lancet' ? 'single' : 'y') : alt[Math.floor(bh * 3)];
    else if (!st.gothic) tr = 'geometric';
    if (st.id === 'founders' && tier > 0) tr = kind === 'lancet' ? 'lancet' : 'geometric';
  }
  const through = !!w.seeThrough;
  // each campaign of a building dressed its windows a little differently
  const camp = hash(b ? b.center[0] : 0, Math.floor(((w.floor || 0) + 30) / 3), Math.floor((w.pos[0] + w.pos[2]) / 24));
  let vary = null;
  if (pointed && W < 4) {
    const alt = ALT[st.id] || ALT.earlyEnglish;
    if (tier === 1 && W >= 1.95) tr = alt[Math.floor(camp * 3)];
    else if (tier === 2 && st.gothic && camp > 0.55) tr = alt[Math.floor(camp * 17) % 3];
    if (camp < 0.25) vary = { surround: st.id === 'perpendicular' ? 'perp' : 'rich', hood: true };
    else if (camp > 0.75) vary = { surround: 'plain', hood: false, splay: 0.22, depth: 0.75 };
  } else if (kind === 'round' && W < 4) {
    if (camp < 0.3) vary = { surround: 'heavy' }; else if (camp > 0.7) vary = { surround: 'plain', hood: true, splay: 0.25, depth: 0.8 };
  } else if (kind === 'tudor' && W < 4) {
    if (camp < 0.3) vary = { surround: 'gothic', lights: W > 2.4 ? 4 : 3 }; else if (camp > 0.7) vary = { surround: 'rich', lights: 2 };
  } else if (kind === 'flat') {
    if (camp < 0.35) vary = { hood: true }; else if (camp > 0.7) vary = { surround: 'plain', splay: 0.24, depth: 0.85 };
  }
  const spec = { kind, w: W, h: H, tr, surround, through, open: !!w.open || w.glass === 'none', wall: w.depth, lights: 0, halls: through && roomOwner(w.room) === 'halls' };
  if (vary && !w.hero && !spec.halls) Object.assign(spec, vary);
  else if (vary && spec.halls && !w.hero && /dorm/.test(w.room || '')) { const { depth, splay, ...v } = vary; Object.assign(spec, v); if (splay) spec.splay = Math.min(splay, 0.26); }
  if (w.id === 'w_hero') Object.assign(spec, { tr: 'clear', surround: 'rich', splay: 0.32, depth: 0.55, unique: true, shafts: true, hood: false });
  else if (w.id === 'w_stair_exit') Object.assign(spec, { tr: 'none', surround: 'rich', splay: 0.8, depth: 1.0, unique: true, shafts: true, noSill: false });
  else if (w.id === 'w_hall_north') Object.assign(spec, { tr: 'geometric', lights: 6, surround: 'rich', splay: 0.75, depth: 1.1, unique: true, shafts: true });
  else if (w.id === 'w_hall_south') Object.assign(spec, { tr: 'flowing', lights: 6, surround: 'rich', splay: 1.0, depth: 1.2, unique: true, shafts: true, gablet: 0.35 });
  else if (w.id === 'w_hall_rose') Object.assign(spec, { rose: 'rayonnant', surround: 'rich', splay: 0.7, depth: 0.9, unique: true });
  else if (w.id === 'w_hall_low') Object.assign(spec, { tr: 'y', surround: 'rich', splay: 0.3, depth: 0.6, unique: true });
  else if (b?.id === 'great_hall' && w.tags.includes('tall')) Object.assign(spec, { tr: 'geometric', lights: 4, surround: 'rich', splay: 0.55, depth: 1.0, gablet: 0.55, shafts: true });
  else if (b?.id === 'stair_tower') Object.assign(spec, { tr: w.floor >= 13 ? 'flowing' : 'geometric', lights: w.floor >= 13 ? 3 : 2, splay: 0.45, depth: 0.9, shafts: true });
  else if (w.room === 'library' || w.room === 'restricted_section') Object.assign(spec, { tr: 'flowing', lights: 3, splay: 0.4, depth: 0.75, gablet: 0.5, shafts: true });
  else if (w.room === 'ravenclaw_common') Object.assign(spec, { tr: 'norman', surround: 'rich', splay: 0.4, depth: 0.7, shafts: true });
  else if (w.room === 'headmaster_office') Object.assign(spec, { tr: 'flowing', lights: 2, splay: 0.35, gablet: 0.5 });
  else if (w.room === 'belfry') Object.assign(spec, { tr: 'y', splay: 0.4, depth: 0.8, louvre: true });
  else if (w.room === 'clock_room') Object.assign(spec, { tr: 'perpendicular', lights: 3, splay: 0.35 });
  else if (w.room === 'gryffindor_common') Object.assign(spec, { tr: 'y', surround: 'gothic', pediment: false });
  if (spec.open && !spec.louvre) spec.tr = 'none';
  if (w.glass === 'thick') Object.assign(spec, { tr: 'none', surround: 'heavy', grille: true });
  if (kind === 'oculus') Object.assign(spec, { rose: 'cross', surround: 'plain', splay: 0.12, depth: 0.4 });
  if (W > 6) spec.unique = true;
  return spec;
}

const FAM = { // depth, splay, hood
  heavy: [0.7, 0.3, 0], norman: [0.6, 0.3, 1], gothic: [0.55, 0.26, 1], rich: [0.6, 0.3, 1], perp: [0.6, 0.26, 1], scots: [0.7, 0.2, 0], plain: [0.6, 0.16, 0],
};
function finish(s) {
  const f = FAM[s.surround] || FAM.gothic;
  s.depth ??= clamp(f[0] + s.w * 0.04, 0.3, 1.0);
  s.splay ??= f[1] + (s.surround === 'scots' || s.surround === 'plain' ? 0 : s.w * 0.03);
  s.hood ??= !!f[2];
  // halls lines its windows with a splayed reveal reaching close to the outer face
  if (s.halls) s.depth = Math.min(s.depth, s.unique ? 0.8 : 0.6);
  return s;
}

/** Emit frame + tracery + glazing. Origin bottom centre on the outer wall face. */
export function emitWindow(g, s, o = {}) {
  const lod = g.lod, op = opening(s.kind, s.w, s.h, segsFor(s.w, lod));
  const trim = o.trim || '$trim', D = s.depth, E = s.splay, big = s.w > 3 || s.h > 6;
  const back = s.through ? (s.halls ? D + 0.25 : Math.max(s.wall, D + 0.2)) : D;
  const hw = s.w / 2, skirt = 0.35;
  // glazing (open windows carry an impostor that vanishes when a real interior is near)
  g.mat(s.through && (lod < 2 || o.keepGlass) ? 'glass' : 'window');
  if (o.rec) g.user(o.rec, 0); if (o.group) g.group(o.group);
  g.fill(op.outline(), s.open ? -back + 0.05 : -D, false, (a, b) => [a, b]);
  g.user(0, 0).group(null);
  const v0 = g.nv, sq = s.kind === 'flat';

  g.mat(trim);
  let outer = E + 0.1;
  if (lod >= 2) {
    g.sweep(op.path, [[0, s.open ? -back : -D, 0.5], [E + 0.12, 0.03, 0.9]], { closed: op.closed });
    if (!op.round) g.ao(0.7).quad([-hw - E, 0, 0.03], [hw + E, 0, 0.03], [hw, 0, s.open ? -back : -D], [-hw, 0, s.open ? -back : -D]);
    g.ao(1);
  } else {
    let prof = surroundProfile(s.surround, D, E, lod, 0.06).map((p) => p.slice());
    if (lod === 1) prof = sq ? [[0, -D, 0.45], [0, -0.3, 0.65], [E * 0.8, 0.0, 0.9], [E + 0.2, 0.06]] : [[0, -D, 0.5], [0, -D * 0.75, 0.6], [E * 0.5, -D * 0.35, 0.8], [E * 0.8, 0.02], [E + 0.1, 0.04]];
    else if (s.surround === 'plain') prof = [[0, -D, 0.45], [0, -D * 0.6, 0.55], [E * 0.85, -0.04, 0.85], [E, 0.04], [E + 0.16, 0.06]];
    else if (s.surround === 'scots') prof = [[0, -D, 0.45], [0, -0.34, 0.6], [0.03, -0.32, 0.65], [0.05, -0.27, 0.8], [0.09, -0.25, 0.85], [0.11, -0.27, 0.7], [E, -0.03, 0.9], [E + 0.22, 0.07]];
    else if (s.surround === 'heavy') prof = [[0, -D, 0.45], [0, -D * 0.85, 0.5], [E, -0.0, 0.9], [E + 0.05, 0.08], [E + 0.2, 0.08]];
    else if (prof[prof.length - 1][1] < 0.05) { const l = prof[prof.length - 1]; prof[prof.length - 1] = [l[0], 0.05, l[2]]; }
    outer = prof[prof.length - 1][0];
    prof.push([outer + 0.03, -skirt, 0.8]);
    g.sweep(op.path, prof, { closed: op.closed, crease: 50 });
    if (!op.round) {
      // sill: sloped weathering inside the reveal plus a projecting nosing
      const X = hw + outer + 0.06, n = s.surround === 'scots' ? 0.1 : 0.14;
      g.ao(0.8).quad([-hw - E, -0.02, 0.02], [hw + E, -0.02, 0.02], [hw + E, 0.05, -D], [-hw - E, 0.05, -D]); g.ao(1);
      if (sq) g.mould(-X - 0.04, X + 0.04, [[-skirt, -0.3, 0.55], [n + 0.06, -0.2, 0.8], [n + 0.08, -0.08], [0, 0.0]]);
      else if (s.surround === 'scots' || s.surround === 'heavy' || s.surround === 'plain') g.cbox(-X, -0.22, -skirt, X, -0.01, n, 0.025, 'z');
      else g.mould(-X, X, lod ? [[-skirt, -0.24, 0.6], [n, -0.14], [n, -0.03], [-0.02, 0]] : [[-skirt, -0.26, 0.55], [n * 0.5, -0.22, 0.65], [n * 0.8, -0.16, 0.7], [n, -0.15], [n, -0.05], [n * 0.9, -0.02], [-0.05, 0.0]]);
      if (lod === 0 && s.surround === 'heavy' && op.rise > 0.2) { g.at(0, 0, 0); voussoirs(g, grow(op, E), 0.32, -0.2, 0.12, 0, true); g.pop(); }
      if (lod === 0 && s.surround === 'scots') { // long-and-short jamb stones
        for (let y = 0, i = 0; y < op.spring - 0.2; y += 0.42, i++) for (const sx of [-1, 1]) { const L = i % 2 ? 0.28 : 0.5; g.cbox(sx * (hw + E), y + 0.008, -0.2, sx * (hw + E + L), Math.min(op.spring, y + 0.412), 0.07 + ((i * 7) % 3) * 0.006, 0.015, 'z'); }
        if (op.rise < 0.01) { g.cbox(-X - 0.15, s.h + E, -0.2, X + 0.15, s.h + E + 0.4, 0.1, 0.02, 'z'); }
      }
      // square hood mould with returned ends
      if (sq && s.hood) {
        const X2 = hw + outer + 0.12, Y2 = s.h + outer + (s.surround === 'scots' ? 0.22 : 0.05);
        const hp = hoodProfile(0, 0.13, lod); hp[0] = [hp[0][0], -0.1, 0.5]; hp[hp.length - 1] = [hp[hp.length - 1][0], -skirt];
        g.sweep([[-X2 - 0.3, Y2 - 0.75], [-X2, Y2 - 0.75], [-X2, Y2], [X2, Y2], [X2, Y2 - 0.75], [X2 + 0.3, Y2 - 0.75]], hp, { caps: lod === 0 });
      }
      // hood mould
      if (s.hood && op.rise > 0.2) {
        const hs = clamp(0.1 + s.w * 0.022, 0.1, 0.36);
        let path;
        if (s.kind === 'tudor') path = [[-hw, op.spring - 0.5], [-hw, s.h], [hw, s.h], [hw, op.spring - 0.5]];
        else path = [[-hw, op.spring - 0.3], ...op.head, [hw, op.spring - 0.3]];
        const hp = hoodProfile(outer - 0.03, hs, lod); hp[0] = [hp[0][0], -0.1, 0.5]; hp[hp.length - 1] = [hp[hp.length - 1][0], -skirt];
        g.sweep(path, hp, { caps: lod === 0 });
        if (lod === 0) for (const sx of [-1, 1]) boss(g, sx * (hw + outer + hs * 0.5), path[0][1] - 0.04, -0.02, hs * 0.9);
      }
      if (lod === 0 && (s.shafts || (s.w > 2.4 && s.surround === 'rich')) && op.spring > 1.5) {
        const r = clamp(E * 0.17, 0.045, 0.14);
        for (const sx of [-1, 1]) { g.mat(s.surround === 'gothic' ? 'shaft' : trim); shaft(g, sx * (hw + E * 0.45), 0.02, op.spring, -D * 0.42, r, s.surround === 'norman' ? 'cushion' : 'leaf', trim); }
        g.mat(trim);
      }
      if (s.gablet) {
        const gw = hw + outer + 0.3, y0 = op.spring + op.rise * 0.3, y1 = s.h + outer + s.w * s.gablet;
        for (const sx of [-1, 1]) {
          const a = [sx * gw, y0], b = [0, y1];
          g.sweep(sx < 0 ? [a, b] : [b, a], [[-0.12, -skirt, 0.7], [-0.12, 0.2], [0.0, 0.3], [0.14, 0.22], [0.2, -skirt, 0.7]]);
          crocketRun(g, [a[0] * 0.9, lerp(y0, y1, 0.1) + 0.2, 0.12], [sx * 0.3, y1 - 0.1, 0.12], [sx, 0, 0.25], 0.65, 0.3);
        }
        stoneFinial(g, 0, y1, 0.15, 0.45);
      }
    }
  }
  if (s.through && (lod < 2 || (s.open && o.keepGlass))) {
    const z0 = lod >= 2 ? -back + 0.01 : -D + 0.01, z1 = -back - 0.04;
    if (lod < 2) {
      g.sweep(op.path, [[0.0, z1, 0.75], [0, z0, 0.6]], { closed: op.closed });
      if (!op.round) { g.ao(0.75).floor(-hw, z1, hw, z0, 0.005).ao(1); }
    }
  }
  if (lod < 2) spill(g, v0, o.rec, o.group, -D, Math.min(1.6, D + E * 0.8 + 0.25), s.w, s.h);
  // tracery
  const bw = clamp(0.075 + s.w * 0.022, 0.1, 0.36) * (sq ? 1.55 : 1), bd = clamp(bw * 1.9, 0.18, 0.6), zf = -D + bd * 0.6;
  if (op.round) {
    if (s.rose === 'cross') { g.mat('oak'); emitTracery(g, [{ p: [[0, 0], [0, s.h]], w: 1 }, { p: [[-hw, s.h / 2], [hw, s.h / 2]], w: 1 }], 0.08, 0.1, -D + 0.06, { back: true }); g.mat(trim); }
    else emitTracery(g, roseTracery(hw, s.h / 2, s.rose || 'rayonnant', { lod }), clamp(s.w * 0.026, 0.1, 0.28), 0.45, -D + 0.3, { back: s.through && lod === 0 });
  } else if (s.tr !== 'none' && (lod < 2 || big || sq)) {
    const T = tracery(op, s.tr, { lod, lights: s.lights || undefined, plate: true });
    if (lod === 0 && T.bars.length && s.tr !== 'clear') g.sweep(op.path, [[-bw * 0.45, -D, 0.7], [-bw * 0.45, -D + bd * 0.3, 0.8], [-bw * 0.15, -D + bd * 0.45], [0.01, -D + bd * 0.45]], { crease: 30 });
    emitTracery(g, T.bars, bw, bd, zf, { back: s.through && lod === 0 });
    // iron stanchions in the larger square lights
    if (sq && lod === 0 && T.lightW > 0.8) { g.mat('iron'); for (let i = 0; i < T.lights; i++) { const x = -hw + (i + 0.5) * T.lightW; g.box(x - 0.012, 0, -D + 0.03, x + 0.012, s.h, -D + 0.055, 'yY'); } g.mat(trim); }
    if (s.louvre && lod < 2) { g.mat('timber_h'); for (let y = 0.2; y < op.spring * 0.4; y += 0.45) g.quad([-hw, y, -D - 0.1], [hw, y, -D - 0.1], [hw, y + 0.32, -D - 0.5], [-hw, y + 0.32, -D - 0.5]); g.mat(trim); }
  }
  if (s.grille && lod < 2) { g.mat('iron'); const n = s.w > 2.5 ? 3 : 2; for (let i = 1; i < n; i++) { const x = -hw + (i * s.w) / n; g.box(x - 0.03, 0, -D + 0.06, x + 0.03, op.topAt(x), -D + 0.12, 'yY'); } g.box(-hw, op.spring - 0.03, -D + 0.06, hw, op.spring + 0.03, -D + 0.12); g.mat(trim); }
  return op;
}

// ------------------------------------------------------------------ registry
export class Windows {
  constructor(C) { this.C = C; this.fams = new Map(); this.n = 0; this.pending = []; }

  /** Returns a placement {t (template), sx, sy, cut (wall cut opening), dy, margin}. */
  resolve(s) {
    finish(s);
    let t = null;
    if (!s.unique) {
      const wall = s.through ? (s.halls ? -1 : s.wall > 2.3 ? 3 : 2.2) : 0;
      const key = [s.kind, s.tr, s.lights, s.surround, wall, s.open ? 'o' : '', s.gablet || '', s.hood ? 'h' : '', s.louvre ? 'l' : '', s.grille ? 'g' : '', s.shafts ? 's' : ''].join('|');
      let fam = this.fams.get(key); if (!fam) this.fams.set(key, (fam = []));
      const tol = s.halls ? 0.05 : s.through ? 0.12 : 0.24;
      for (const c of fam) { const sx = s.w / c.w, sy = s.h / c.h; if (Math.abs(sx - 1) < (s.through ? 0.24 : 0.3) && Math.abs(sy / sx - 1) < tol) { t = c; break; } }
      if (!t) { t = { ...s, wall: wall || s.wall, name: 'win' + this.n++, count: 0 }; t.op = opening(t.kind, t.w, t.h, segsFor(t.w, 0)); t.cut = grow(t.op, t.splay); fam.push(t); }
      t.count++;
    } else { t = { ...s }; t.op = opening(t.kind, t.w, t.h, segsFor(t.w, 0)); t.cut = grow(t.op, t.splay); }
    const sx = s.w / t.w, sy = s.h / t.h, cut = scaled(t.cut, sx, sy);
    return { t, sx, sy, cut, dy: cut.dy || 0, margin: 0.25 };
  }

  record(w, P, room) {
    const s = P.t, r = hash(w.pos[0], w.pos[1], w.pos[2]), r2 = hash(w.pos[2], w.pos[0], w.pos[1] + 3.1), r3 = hash(w.pos[1] * 1.7, w.pos[0], 9.2);
    let flags = 0;
    if (s.open) flags |= WF.open; if (w.glass === 'stained') flags |= WF.stained; if (w.glass === 'thick') flags |= WF.thick; if (w.glass === 'clear') flags |= WF.clear;
    const hero = room && room.tags.includes('hero');
    if (w.hero || hero) flags |= WF.hero;
    if (s.kind === 'rose') flags |= WF.rose;
    const kind = !room ? 0 : room.kind === 'library' || room.kind === 'study' || room.kind === 'office' ? 1 : room.kind === 'dorm' || room.kind === 'quarters' ? 2 : room.kind === 'corridor' ? 3 : 0;
    const tall = room && room.height > 9;
    const drop = room ? clamp(w.sill - room.y, 0.3, 12) : 1.1;
    const ceil = room ? clamp(room.y + room.height - (w.sill + w.height), 0.3, 10) : 0.8;
    let lightW = 1;
    const traced = !s.op.round && s.tr !== 'none' && s.tr !== 'clear' && s.tr !== 'single';
    if (traced) { s.lw ??= tracery(s.op, s.tr, { lod: 2, lights: s.lights || undefined }).lightW; lightW = s.lw; flags |= WF.traced; }
    if (s.kind === 'flat') flags |= WF.flat;
    const NL = windowLight(w, room, r, r2, r3);
    if (NL.focal) flags |= WF.focal;
    const temp = NL.temp;
    const plainGlass = !(flags & (WF.stained | WF.clear | WF.open | WF.thick));
    const i = this.C.T.addWindow({ w: s.w, h: s.h, seed: r * 10 + r2, kind, drop, depth: tall ? 16 : kind === 3 ? 4.5 : 5 + r2 * 4, halfW: Math.max(s.w * 0.5 + 0.8, kind === 3 ? 8 : tall ? 10 : 2.6 + r3 * 2), ceil,
      temp, gain: s.open && !w.hero ? (NL.focal ? NL.gain * 0.8 : Math.min(NL.gain, 1.6) * 0.7) : NL.gain, curtain: !tall && s.h < 7 && r2 < (kind === 2 ? 0.95 : kind === 3 ? 0.45 : 0.8) && plainGlass ? 0.3 + r * 0.45 : 0, flags,
      lead: s.kind === 'tudor' && r2 > 0.5 ? 1 : 0, lightW, art: s.kind === 'rose' ? ART.glassRose : [ART.glassA, ART.glassB, ART.glassC][Math.floor(r2 * 3)] });
    // distant glints gather on the bright clusters and landmarks
    if (NL.gain > 1.2 && !(flags & WF.thick) && (NL.focal ? r < 0.8 || s.w > 4 : r < 0.85)) {
      const big = clamp(Math.sqrt(s.w * s.h) / 2.5, 0.8, 3.5);
      this.C.glows.push({ p: [w.pos[0] + w.normal[0] * 1.0, w.sill + w.height * 0.45, w.pos[2] + w.normal[2] * 1.0], c: warmRGB(temp, clamp(NL.gain * 0.6, 0.4, 3.0)), s: big * (NL.focal ? 1.7 : 0.8 + NL.gain * 0.3), group: w.lightGroup, focal: NL.focal });
    } else if (!NL.focal && !(flags & WF.thick) && w.lightGroup && r < 0.5) {
      const big = clamp(Math.sqrt(s.w * s.h) / 2.5, 0.8, 2.2);
      this.C.glows.push({ p: [w.pos[0] + w.normal[0] * 1.0, w.sill + w.height * 0.45, w.pos[2] + w.normal[2] * 1.0], c: warmRGB(temp, 0.6 + r3 * r3 * 0.9), s: big * (0.8 + r3 * 0.5), group: w.lightGroup, reveal: true });
    }
    if (s.through) this.C.winRecs.push({ i, room: w.room, id: w.id, p: w.pos });
    return i;
  }

  /** Emit a placed window. hole: {x,y,P,win,rec,pal,trim,sill} */
  place(F, hole) {
    const C = this.C, g = C.g, P = hole.P, s = P.t, w = hole.win;
    if (s.name && !C.rec) return;
    F.at(g, hole.x, w.sill, 0);
    if (s.through && C.rec && hole.rec) {
      const back = s.halls ? s.depth + 0.25 : Math.max(s.wall, s.depth + 0.2);
      addBacking(C, g, s.op.outline(), (s.open ? -back + 0.05 : -s.depth) - 0.08, hole.rec, P.sx, P.sy, s.h);
    }
    if (s.name) {
      if (!C.has(s.name)) {
        const big = s.w > 3 || s.h > 6;
        C.def(s.name, (q) => emitWindow(q, s), { dist: big ? [60, 200, 5000] : [32, 120, 4000], shadowDist: 80, shadow: big });
      }
      C.put(s.name, 0, 0, 0, { win: hole.rec, group: w.lightGroup, pal: hole.pal, s: [P.sx, P.sy, 1] });
    } else emitWindow(g, s, { trim: hole.trim, rec: hole.rec, group: w.lightGroup, keepGlass: true });
    C.count('windows');
    g.pop();
  }
}
