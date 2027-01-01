// Foundations: plinths, battered skirts, raking buttresses, and substructure arcades.
import { clamp, hash, lerp } from '../core/geo.js';
import { opening, PROF, voussoirs } from '../kit/arch.js';
import * as K from '../kit/parts.js';
import * as L from './kitlib.js';

export const BURY = 20;

/** Decide foundation extents for a building. */
export function planFound(C, B) {
  const b = B.b;
  if (!B.grounded) { B.foot = b.baseY; B.skirtTop = b.baseY; return; }
  B.foot = Math.min(B.gmin, b.minY) - BURY;
  // top of the foundation zone: below the lowest opening
  let low = b.baseY + 0.9;
  for (const F of B.F) for (const h of F.holes) low = Math.min(low, h.y - (h.door ? 0.05 : 0.45));
  B.skirtTop = low;
  B.drop = B.skirtTop - B.gmin;
}

/** Loft between two open plan sections [[x,z],...] ordered left to right seen from outside. */
function loft(g, A, y0, B, y1, cap = false) {
  for (let i = 0; i < A.length - 1; i++) g.quad([A[i][0], y0, A[i][1]], [A[i + 1][0], y0, A[i + 1][1]], [B[i + 1][0], y1, B[i + 1][1]], [B[i][0], y1, B[i][1]]);
  if (cap) g.poly(B.map((p) => [p[0], y1, p[1]]));
}

/**
 * Massive raking pier in the current frame (wall at z=0, +Z outward).
 * Rises from yb (buried) through yg (ground) to yt, projecting `out` at ground level.
 * o.form: 'spur' (cutwater nose) | 'chamfer' | 'square'
 */
export function pier(g, o) {
  const { w, out, yb, yg, yt, mat = 'footing', top = 1.0, seed = 0, back = -1.2 } = o;
  const form = o.form || (seed < 0.4 ? 'spur' : seed < 0.8 ? 'chamfer' : 'square');
  const H = Math.max(2, yt - yg), n = clamp(Math.round(H / 13), 1, 4);
  const sec = (ww, d, e = 0) => {
    const hw = ww / 2 + e, D = d + e, c = Math.min(hw * 0.9, Math.max(0.1, D - back) * 0.6);
    if (form === 'spur') { const k = Math.min(c * 1.3, (D - back) * 0.7); return [[-hw * 1.08, back], [-hw, D - k], [-hw * 0.18, D - k * 0.12], [hw * 0.18, D - k * 0.12], [hw, D - k], [hw * 1.08, back]]; }
    if (form === 'chamfer') { const k = c * 0.55; return [[-hw * 1.05, back], [-hw, D - k], [-hw + k, D], [hw - k, D], [hw, D - k], [hw * 1.05, back]]; }
    const k = g.lod ? 0.02 : 0.12; return [[-hw, back], [-hw, D - k], [-hw + k, D], [hw - k, D], [hw, D - k], [hw, back]];
  };
  let d = out, ww = w * 1.5;
  const first = Math.min(H * 0.2, 1.5 + seed * 4);
  g.mat(mat).damp(0.4);
  loft(g, sec(ww * 1.15, d + 0.8), yb, sec(ww, d), yg + first);
  g.damp(0);
  let y = yg + first;
  for (let i = 0; i < n; i++) {
    const last = i === n - 1, t = (i + 1) / n;
    const y1 = last ? yt : lerp(yg + first, yt, t + (hash(seed, i) - 0.5) * 0.1);
    const nd = last ? top : lerp(out, top, Math.pow(t, 0.8)), nw = last ? w : lerp(w * 1.5, w, t);
    const step = (d - nd) * 0.4, dm = d - step, wm = lerp(ww, nw, 0.5), off = Math.min(step * 1.6 + 0.4, (y1 - y) * 0.4);
    g.mat(i % 2 && seed > 0.5 ? 'footing2' : mat);
    if (g.lod < 2) loft(g, sec(ww, d, 0.14), y - 0.4, sec(ww, d, 0.14), y);
    loft(g, sec(ww, d, g.lod < 2 ? 0.14 : 0), y, sec(wm, dm), y + off);
    g.mat(mat);
    if (last && !o.flat) {
      // die back into the wall on a steep weathering
      const rake = Math.min((y1 - y - off) * 0.6, nd * 1.5 + 1);
      loft(g, sec(wm, dm), y + off, sec(nw, nd), y1 - rake);
      loft(g, sec(nw, nd), y1 - rake, sec(nw * 0.9, Math.max(back + 0.3, 0.05)), y1);
    } else loft(g, sec(wm, dm), y + off, sec(nw, nd), y1, last);
    y = y1; d = nd; ww = nw;
  }
  return { y, d, w: ww };
}

/** Emit foundation for all facades. */
export function foundation(C, B, o = {}) {
  const g = C.g, st = B.st; if (!B.grounded) return;
  const top = o.top ?? B.skirtTop, mat = o.mat || (st.id === 'founders' || B.drop > 12 ? 'footing' : st.wall === 'harl' ? 'rubble' : st.wall);
  const deep = B.drop > 6;
  for (const F of B.F) {
    const fdrop = top - F.gmin;
    // buried + exposed skirt wall
    const bot = Math.max(B.foot, F.gmin - BURY);
    g.mat(fdrop > 6 ? (o.mat || 'footing') : mat);
    if (F.wx) g.user(F.wx.id, 0);
    F.mesh(g, 0, bot, F.len, top, { cutCover: true });
    g.user(0, 0);
    if (o.bare) continue;
    // plinth
    const ps = o.plinth ?? (deep ? 0.6 : 0.35);
    const gothicPlinth = st.gothic && st.trim !== 'trim_dark' && fdrop <= 6;
    const k = o.batter ?? 0.1, d2 = Math.min(fdrop + 6, 70), maxOut = o.maxOut ?? 7;
    const outAt = (dd) => Math.min(maxOut, ps + dd * k);
    const fs = hash(F.uoff, 77);
    for (const [a, c] of F.spans(0, F.len, top - 1.2, top, { cuts: F.baseCuts })) {
      const e0 = !F.round && a < 0.01 ? ps : 0, e1 = !F.round && c > F.len - 0.01 ? ps : 0;
      if (fdrop > 6 && !o.noBatter) {
        g.mat('footing');
        // battered skirt in stages with set-offs
        const stages = clamp(Math.round(d2 / (11 + fs * 6)), 1, 5), prof = [];
        prof.push([outAt(d2) + 0.4, bot], [outAt(d2) + 0.4, top - d2]);
        for (let i = stages - 1; i >= 1; i--) {
          const dd = (d2 * i) / stages, oo = outAt(dd);
          prof.push([oo + 0.9, top - dd - 1.6], [oo + 0.9, top - dd - 1.2], [oo + 0.2, top - dd]);
        }
        prof.push([ps, top - ps * 1.2], [-0.05, top]);
        if (F.round) F.mould(g, a, c, prof);
        else batterRun(g, F, a, c, prof, !!e0, !!e1);
        // a broad faceted talus spreads the load of very tall foundations
        if (fdrop > 28 && c - a > 8) {
          const yt = top - Math.min(d2 * 0.45, 16 + fs * 8), o0 = outAt(top - yt) + 0.5, o1 = Math.min(maxOut + 4, o0 + 3 + fs * 2.5);
          const tp = [[o1 + 1, bot], [o1 + 1, top - d2], [o1, top - d2 + 3], [o0 + 1.0, yt - 2.5], [o0 + 1.0, yt - 1.6], [o0 - 0.4, yt]];
          g.mat('footing2').damp(0.25);
          if (F.round) { const full = c - a > F.len - 0.1; g.lathe(tp.map((p) => [F.r + p[0], p[1]]), { x: F.c[0], z: F.c[1], seg: full ? 10 : Math.max(2, Math.round(((c - a) / F.len) * 10)), a0: F.a0 + a / F.r, a1: F.a0 + c / F.r, flat: true }); }
          else batterRun(g, F, a, c, tp, !!e0, !!e1);
          g.damp(0);
        }
      } else {
        const yb = Math.max(bot, F.gmin - 3);
        g.damp(0.22);
        if (gothicPlinth) {
          // coursed base under a moulded weathering
          g.mat(st.wall === 'harl' ? 'rubble' : 'footing2'); F.mould(g, a - e0, c + e1, [[ps, yb], [ps, top - ps * 1.4]]);
          g.damp(0.1).mat(st.trim); F.mould(g, a - e0, c + e1, PROF.plinth(top - ps * 1.6, top, ps + 0.03, g.lod));
        } else {
          g.mat(st.wall === 'harl' ? 'rubble' : mat === 'footing' ? 'footing2' : st.wall);
          F.mould(g, a - e0, c + e1, PROF.plinth(yb, top, ps, g.lod));
        }
        g.damp(0);
      }
    }
    if (fdrop > 9 && !o.noRoots) roots(C, B, F, top, fdrop, o);
  }
}

/** Battered profile along a planar span; corners are mitred by extending with the offset. */
function batterRun(g, F, a, c, prof, e0, e1) {
  const n = prof.length;
  for (let i = 0; i < n - 1; i++) {
    const [o0, y0] = prof[i], [o1, y1] = prof[i + 1];
    g.quad(F.P(a - (e0 ? o0 : 0), y0, o0), F.P(c + (e1 ? o0 : 0), y0, o0), F.P(c + (e1 ? o1 : 0), y1, o1), F.P(a - (e0 ? o1 : 0), y1, o1));
  }
  for (const [u, e, s] of [[a, e0, -1], [c, e1, 1]]) if (!e) {
    const pts = [F.P(u, prof[0][1], -0.1), ...prof.map((p) => F.P(u, p[1], p[0]))];
    g.poly(s > 0 ? pts.reverse() : pts);
  }
}

/** Raking buttresses and blind substructure arches on tall exposed foundations. */
function roots(C, B, F, top, fdrop, o) {
  const g = C.g, S = C.site, fs = hash(F.uoff, 77);
  const pitch = o.pitch ?? (F.round ? 13 + fs * 5 : 11 + fs * 5), n = Math.max(1, Math.round(F.len / pitch)), p = F.len / n;
  const ph = o.phase ?? (F.round ? 0.5 : 0);
  const form = fs < 0.4 ? 'spur' : fs < 0.8 ? 'chamfer' : 'square';
  const arched = !o.noArches && (F.round ? fs > 0.45 : fs > 0.25);
  for (let i = 0; i <= (F.round ? n - 1 : n); i++) {
    const u = clamp((i + ph) * p, F.round ? -1e9 : 1.8, F.round ? 1e9 : F.len - 1.8);
    const gy = F.gnd(u), drop = top - gy;
    if (drop < 8 || !F.exposed(u, top - 3)) continue;
    const r = hash(u, F.uoff, 21), major = (i % 2 === 0) !== (fs > 0.6);
    const out = clamp(drop * 0.2, 3.5, o.maxRoot ?? 9) * (major ? 1.05 : 0.8) * (0.9 + r * 0.2), w = (major ? 3.4 : 2.6) + r * 1.0;
    const q = F.P(u, 0, out * 0.6);
    const gq = Math.min(gy, S.ground(q[0], q[2]));
    if (S.kept(q[0], q[2], w, gq, top) || S.blocked(q[0], q[2], 1, top - 6, top, B.b, false)) continue;
    if (S.coversWindow(q[0], q[2], w, gq, top + 1)) continue;
    const yb = gq - BURY, yt = top + (o.rootUp ?? 0) - (major ? r * 1.5 : 3 + r * 6);
    const pinned = major && r > 0.6 && B.st.pinnacle && drop > 20;
    F.at(g, u, 0, 0);
    const T = pier(g, { w, out, yb, yg: gq, yt, seed: r, top: 1.6, form, flat: pinned });
    if (pinned) L.pin(C, 0, T.y, 0.6, 5, B.st.pinnacle, { w: 1.2 });
    g.pop();
    // substructure arch in the bay to the right
    if (arched && i < n && p > 7) {
      const um = u + p / 2; if (!F.round && um > F.len - p / 2 + 0.1) continue;
      const gm = Math.max(F.gnd(um - p * 0.3), F.gnd(um + p * 0.3)), dm = top - gm;
      if (dm < 12 || !F.exposedRect(um - p / 3, top - 8, um + p / 3, top - 1)) continue;
      const qm = F.P(um, 0, 2); if (S.kept(qm[0], qm[2], 2, gm, top)) continue;
      const aw = Math.min(p - 5.2, 8), ah = Math.min(dm - 3, 11 + fs * 5), proj = 2.6 + Math.min(dm, 30) * 0.03;
      F.at(g, um, top - 1.5 - ah, proj);
      const op = opening(B.st.gothic ? 'drop' : 'round', aw, ah, g.L(8, 5, 3), { maxRise: ah * 0.6 });
      g.mat('footing');
      K.wallWithHoles(g, -p / 2, -1, p / 2, ah + 1.5, [{ x: 0, y: 0, op }]);
      g.sweep(op.path, [[0, -1.8, 0.35], [0, 0, 0.8]]);
      g.ao(0.5).damp(0.4).fill(op.path, -1.8).reset();
      g.floor(-aw / 2, -1.8, aw / 2, 0, 0);
      g.quad([-p / 2, ah + 1.5, 0], [p / 2, ah + 1.5, 0], [p / 2, ah + 1.5, -proj - 1.5], [-p / 2, ah + 1.5, -proj - 1.5]);
      // battered foot below the arcade
      const fd = dm - ah + BURY, sp = Math.min(6, fd * 0.15);
      g.taper(0, -2, -1 - fd, -1, p + 0.6, 4 + sp, p + 0.2, 4.4, -sp / 2 + 0.2, 0, 'Y');
      if (g.lod === 0) { g.mat('trim_dark'); voussoirs(g, op, 0.8, -0.2, 0.12, 0, true); }
      if (hash(um, F.uoff, 5) < 0.45) L.xlight(C, 'slit', 0, Math.max(1, ah - op.rise - 3.5), -1.8, { s: 1.6, lit: 0.8 });
      g.pop();
    } else if (!arched && i < n && drop > 16 && r < 0.5) {
      const um = u + p / 2; if (!F.round && um > F.len - 3) continue;
      const y = top - 7 - r * 6, d = Math.min(7, 0.6 + (top - y) * 0.1) + 0.5;
      if (F.exposed(um, y) && y > F.gnd(um) + 3) { F.at(g, um, y, d); L.xlight(C, r < 0.2 ? 'xwin_r' : 'slit', 0, 0, 0, { s: 1.5, lit: 0.75 }); g.pop(); }
    }
  }
}
