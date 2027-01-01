// Gorge bridges and enclosed links between buildings.
import * as H from './heroes/common.js';
import { shapeSDF } from './site.js';
const { K, L, opening, PROF, TAU, lerp, clamp, hash } = H;

/** Arch spandrel wall in local XY between x0..x1, from intrados up to yTop, extruded z0..z1. */
export function archSpan(g, x0, x1, ySpring, rise, yTop, z0, z1, o = {}) {
  const w = x1 - x0, cx = (x0 + x1) / 2, op = opening(o.kind || 'round', w, rise + 0.001, g.L(12, 7, 4), { rise });
  const head = op.head.map((p) => [p[0] + cx, p[1] - op.spring + ySpring]);
  const drop = o.drop ?? 0;
  const path = drop ? [[x0, ySpring - drop], ...head, [x1, ySpring - drop]] : head;
  const poly = [...path, [x1, yTop], [x0, yTop]];
  g.fill(poly, z1); g.fill(poly, z0, true);
  g.sweep(path, [[0, z0, 0.7], [0, (z0 + z1) / 2, 0.55], [0, z1, 0.7]]);
  if (o.ring && g.lod < 2) {
    const m = g.m; g.mat(o.ring);
    for (const [z, s] of [[z1, 1], [z0, -1]]) {
      g.at(cx, ySpring - op.spring, z, s > 0 ? 0 : Math.PI);
      if (g.lod === 0 && o.vous) H.voussoirs(g, op, o.th || 0.9, -0.1, 0.15, Math.round(w * 1.6) | 1, true);
      else g.sweep(op.head, [[0, 0, 0.7], [0, 0.2], [o.th || 0.8, 0.2], [(o.th || 0.8) + 0.1, 0]]);
      g.pop();
    }
    g.mat(m);
  }
  return head;
}

function frame(C, br) {
  const dx = br.to[0] - br.from[0], dz = br.to[2] - br.from[2], len = Math.hypot(dx, dz);
  const at = (u, v = 0) => [br.from[0] + (dx / len) * u - (dz / len) * v, br.from[2] + (dz / len) * u + (dx / len) * v];
  return { len, yaw: Math.atan2(-dz, dx), at, gnd: (u, v = 0) => { const p = at(u, v); return C.site.ground(p[0], p[1]); } };
}

export function plan(C) {
  // group exposed inter-building passages into link masses
  const S = C.site, groups = new Map();
  const inside = (x, y, z) => S.solids.some((b) => !b.underground && y > b.minY - 1 && y < b.topY && shapeSDF(b, x, z) < 0);
  for (const l of S.links) {
    if (l.a[1] < 60) continue;
    const len = Math.hypot(l.b[0] - l.a[0], l.b[2] - l.a[2]); if (len < 1) continue;
    let t0 = -1, t1 = -1; const n = Math.ceil(len * 2);
    for (let i = 0; i <= n; i++) { const t = i / n; if (!inside(lerp(l.a[0], l.b[0], t), l.a[1] + 1.5, lerp(l.a[2], l.b[2], t))) { if (t0 < 0) t0 = t; t1 = t; } }
    if (t0 < 0 || (t1 - t0) * len < 0.8) continue;
    const pair = [l.A, l.B].sort().join('|'); let key = pair + groups.size, G = null;
    const mx = (l.a[0] + l.b[0]) / 2, mz = (l.a[2] + l.b[2]) / 2;
    for (const q of groups.values()) if (q.pair === pair && Math.hypot(q.mx - mx, q.mz - mz) < 8) { G = q; break; }
    if (G && G.A !== l.A) continue;
    if (!G) groups.set(key, (G = { pair, mx, mz, a: l.a, b: l.b, t0, t1, y0: l.a[1], y1: l.a[1], A: l.A, B: l.B, len, ys: [] }));
    G.t0 = Math.min(G.t0, t0); G.t1 = Math.max(G.t1, t1); G.y0 = Math.min(G.y0, l.a[1]); G.y1 = Math.max(G.y1, l.a[1]); G.ys.push(l.a[1]);
  }
  C.links = [...groups.values()].map((G) => {
    const ux = (G.b[0] - G.a[0]) / G.len, uz = (G.b[2] - G.a[2]) / G.len, s0 = G.t0 * G.len - 1.6, s1 = G.t1 * G.len + 1.6, m = (s0 + s1) / 2;
    const o = { ...G, c: [G.a[0] + ux * m, G.a[2] + uz * m], L: s1 - s0, yaw: Math.atan2(-uz, ux), w: 5.6 };
    o.occ = S.occupy({ center: o.c, size: [o.L, o.w], yaw: o.yaw, y0: G.y0 - 2, y1: G.y1 + 8 });
    return o;
  });
}

export function build(C) {
  for (const br of C.plan.bridges) {
    if (br.ground) continue;
    C.pal = C.T.palette('romanesque', 'trim', 'slate', 'trim');
    C.each(br.id, (g) => { if (br.id === 'gorge_bridge') gorgeBridge(C, br); else if (br.id === 'high_bridge') highBridge(C, br); else linkBridge(C, br); }, { dists: [90, 320] });
  }
  C.each('links', (g) => { for (const l of C.links) link(C, l); }, { dists: [60, 220] });
}

function link(C, l) {
  const g = C.g, B = C.B.get(l.B) || C.B.get(l.A), st = B.st, wall = st.wall === 'harl' ? 'rubble' : st.wall;
  C.pal = B.pal;
  const grounded = l.y0 < 66, y0 = grounded ? l.y0 - 20 : l.y0 - 1.2, y1 = l.y1 + 5.2, hw = l.w / 2, hl = l.L / 2;
  g.at(l.c[0], 0, l.c[1], l.yaw);
  g.mat(wall).box(-hl, y0, -hw, hl, y1, hw, grounded ? 'yxXY' : 'xXY');
  g.mat(st.trim);
  if (g.lod < 2) for (const s of [-1, 1]) { g.at(0, 0, s * hw, s > 0 ? 0 : Math.PI); g.mould(-hl, hl, PROF.cornice(y1, 0.3, g.lod)); for (const y of l.ys) if (y > l.y0) g.mould(-hl, hl, PROF.string(y - 0.3, 0.15, 1)); g.pop(); }
  if (!grounded) { g.mat(wall).taper(0, 0, y0 - 3, y0, l.L, 1.5, l.L, l.w, 0, 0, ''); }
  const open = l.L - 3.2;
  if (open > 2.5) for (const y of l.ys) for (const s of [-1, 1]) L.xlight(C, L.xwinFor(st), 0, y + 1.3, s * hw, { yaw: s > 0 ? 0 : Math.PI, s: 1.1 });
  g.at(0, y1, 0); H.gableRoof(C, { len: l.L, span: l.w, h: 3.2, mat: st.roof, wall, trim: st.trim, eave: 0.4, ends: [false, false], kick: 0 }); g.pop();
  g.pop();
}

function gorgeBridge(C, br) {
  const g = C.g, F = frame(C, br), len = F.len, hw = br.width / 2 + 0.6, wall = 'romanesque', trim = 'trim';
  g.at(br.from[0], br.from[1], br.from[2], F.yaw);
  // deck
  g.mat('flags').floor(-1, -hw + 0.6, len + 1, hw - 0.6, 0);
  C.solid(-2, -1.5, -hw, len + 2, 0, hw, br.id);
  const n = br.arches || 3, pier = 5, x0 = 3, x1 = len - 3, span = (x1 - x0 - pier * (n - 1)) / n, rise = span * 0.55, ys = -3 - rise;
  const T = hw - 0.3;
  g.mat(wall);
  // abutments
  for (const [a, b] of [[-1, x0], [x1, len + 1]]) { const gy = F.gnd((a + b) / 2) - br.from[1] - 20; g.box(a, Math.min(gy, ys - 6), -T - 0.4, b, -0.05, T + 0.4, 'y'); }
  for (let i = 0; i < n; i++) {
    const a = x0 + i * (span + pier), b = a + span;
    g.mat(wall); archSpan(g, a, b, ys, rise, -0.05, -T, T, { kind: 'drop', ring: trim, th: 1.1, vous: true });
    // second recessed order
    if (g.lod < 2) { g.mat('footing'); archSpan(g, a + 0.5, b - 0.5, ys, rise - 0.5, -2.9, -T + 1.2, T - 1.2, { kind: 'drop' }); }
    if (i < n - 1) {
      const px = b + pier / 2, gy = Math.min(F.gnd(px - 3), F.gnd(px + 3)) - br.from[1] - 20;
      g.mat(wall).box(b, ys - 8, -T, b + pier, -0.05, T, 'yY');
      g.mat('footing').taper(px, 0, gy, ys - 8, pier + 5, T * 2 + 7, pier + 0.6, T * 2 + 0.8);
      g.mat(trim).box(b - 0.3, ys - 0.8, -T - 0.3, b + pier + 0.3, ys, T + 0.3);
      // cutwaters rising into refuges
      for (const s of [-1, 1]) {
        const P = (k, o) => [[px - pier / 2 - k, s * (T - 0.2)], [px - pier / 2 - k, s * (T + 1.5 * o)], [px, s * (T + 4.2 * o)], [px + pier / 2 + k, s * (T + 1.5 * o)], [px + pier / 2 + k, s * (T - 0.2)]];
        g.mat('footing').prism(P(1.5, 1.5), gy, ys - 14);
        g.mat(wall).prism(P(0.2, 1), ys - 14, -0.05);
        g.mat(trim).prism(P(1.7, 1.55), ys - 14.6, ys - 14);
        g.mat('flags').prism(P(0.2, 1), -0.05, 0);
        // refuge parapet and a shrine turret on alternating sides
        const R = P(0.2, 1);
        g.mat(wall).run(s > 0 ? R : R.slice().reverse(), [[0, 0], [0, 1.1], [-0.5, 1.1], [-0.5, 0]], { caps: true });
        C.solid(px - pier / 2, -1, s > 0 ? T - 0.5 : -T - 2, px + pier / 2, 0, s > 0 ? T + 2 : -T + 0.5, br.id);
        C.pillar(px, 0, s * (T + 1.3), 1.0, 3, br.id);
        g.at(px, 0, s * (T + 1.3));
        if ((i + (s > 0 ? 1 : 0)) % 2) {
          // wayside shrine: a gabled stone tabernacle facing the roadway
          g.rotY(s > 0 ? Math.PI : 0);
          g.mat(wall).cbox(-1.1, 0, -0.9, 1.1, 1.3, 0.7, 0.05, 'y');
          g.mat(trim).cbox(-1.2, 1.3, -1.0, 1.2, 1.5, 0.8, 0.04);
          const op = opening('gothic', 1.4, 3.0, g.L(6, 3, 2));
          g.at(0, 1.5, 0.6); g.mat(wall); K.wallWithHoles(g, -1.05, 0, 1.05, 3.4, [{ x: 0, y: 0, op }]);
          g.box(-1.05, 0, -1.4, 1.05, 3.4, 0, 'yYZ');
          H.recess(C, op, 0, 0, { trim, d: 0.9, fill: 'blind', back: wall });
          L.statueAt(C, 0, 0, -0.45, 2.3, i * 2 + 2);
          g.at(0, 3.4, 0); K.gable(g, 1.05, 2.2, 'coped', { wall, trim, t: 0.4, up: 0.2 }); g.pop();
          g.mat('stoneslate'); g.quad([1.15, 3.3, 0.2], [1.15, 3.3, -1.5], [0, 5.6, -1.5], [0, 5.6, 0.2]); g.quad([-1.15, 3.3, -1.5], [-1.15, 3.3, 0.2], [0, 5.6, 0.2], [0, 5.6, -1.5]);
          g.mat(wall).triangle([1.05, 3.4, -1.4], [-1.05, 3.4, -1.4], [0, 5.6, -1.4]);
          for (const q of [-1, 1]) L.pin(C, q * 1.0, 3.3, -0.1, 2.2, 'needle');
          g.mat('lamp_soft').group('castle:lamps').cyl(0.5, 0, -0.15, 0.05, 0.05, 0.2, 6); g.group(null);
          g.pop();
        } else { g.mat(trim).cyl(0, 0, 0, 0.9, 0.8, 1.3, 8, { flat: true }); L.brazierAt(C, 0, 1.3, 0, { s: 1.1, max: 1500, col: false }); }
        g.pop();
      }
    }
  }
  // lower bracing tier across the gorge floor
  const pa = x0 + span + pier, pb = pa + span;
  g.mat('footing'); archSpan(g, pa - 1, pb + 1, -44, 9, -31, -T + 1, T - 1, { kind: 'round', ring: 'trim_dark', th: 1 });
  g.floor(pa - 1, -T + 1, pb + 1, T - 1, -31);
  // spandrel oculi and string
  for (const s of [-1, 1]) {
    g.at(len / 2, 0, s * T, s > 0 ? 0 : Math.PI);
    g.mat(trim).mould(-len / 2 - 1, len / 2 + 1, PROF.cornice(0, 0.45, g.lod, -0.6));
    for (let i = 0; i < n - 1; i++) { const px = x0 + (i + 1) * span + i * pier + pier / 2 - len / 2; L.xlight(C, 'xwin_o', s * px, -6.5, 0, { s: 1.8, lit: 1 }); }
    if (C.rec) for (let x = -len / 2 + 1; x < len / 2; x += 1.2) C.put('corbel_s', x, -0.6, 0, { s: 1.5 });
    C.ice([-len / 2, -0.4, 0.45], [len / 2, -0.4, 0.45], 1.3);
    g.pop();
    // parapet with gaps at refuges
    const cuts = []; for (let i = 0; i < n - 1; i++) { const px = x0 + (i + 1) * span + i * pier + pier / 2; cuts.push([px - pier / 2 + 0.3, px + pier / 2 - 0.3]); }
    let a = 0;
    for (const [c0, c1] of [...cuts, [len, len]]) {
      g.at(0, 0, s * hw, 0); if (s < 0) { g.rotY(Math.PI); }
      const A = s > 0 ? a : -c0, Bq = s > 0 ? c0 : -a;
      K.battlement(g, A, Bq, 0, 0, { wall, trim, t: 0.6, sill: 1.0, put: (x, y, z, w) => L.merl(C, x, y, z, w) });
      g.pop();
      C.solid(a, 0, s > 0 ? hw - 0.6 : -hw, c0, 1.6, s > 0 ? hw : -hw + 0.6, br.id);
      a = c1;
    }
    for (let i = 0; i < n; i++) { const x = x0 + i * (span + pier) + span / 2; g.at(x, 0, s * (hw - 0.3)); g.mat(trim).block(0, 0, 0, 1.1, 2.6, 1.1); C.put('lhead', 0, 3.1, 0, { group: 'castle:lamps', s: 1.4 }); L.lamp(C, 0, 3.2, -s * 0.8, { i: 25, r: 18, max: 1200, light: s > 0 || i === 1 }); L.perch(C, 0.4, 2.6, 0.4, ['crow']); g.pop(); }
  }
  g.pop();
}

function highBridge(C, br) {
  const g = C.g, F = frame(C, br), len = F.len, hw = br.width / 2 + 0.5, wall = 'earlyEnglish', trim = 'trim';
  g.at(br.from[0], br.from[1], br.from[2], F.yaw);
  g.mat('flags').floor(-1, -hw, len + 1, hw, 0);
  C.solid(-2, -1.2, -hw, len + 2, 0, hw, br.id);
  // one great segmental arch with pierced spandrels
  const T = hw - 0.2;
  g.mat(wall).box(-1, -1.6, -T, len + 1, -0.02, T, 'Y');
  const n = g.L(24, 14, 8), depth = 20, rib = 1.8;
  const yAt = (t) => -1.6 - rib - depth * (1 - Math.sin(Math.PI * t)) ** 1.0 * 1 - 0.5 + 0.5 * Math.sin(Math.PI * t);
  const intr = [], extr = [];
  for (let i = 0; i <= n; i++) { const t = i / n, x = lerp(-1, len + 1, t), y = yAt(t); intr.push([x, y]); extr.push([x, Math.min(-1.5, y + rib + (1 - Math.sin(Math.PI * t)) * 1.5)]); }
  g.mat(wall).slab([...intr, ...extr.slice().reverse()], -T + 0.4, T - 0.4, { back: true });
  if (g.lod < 2) { g.mat(trim); const pr = [[0, -0.1], [0.1, 0.2], [0.5, 0.2], [0.6, -0.1]]; g.at(0, 0, T - 0.4); g.sweep(intr, pr); g.pop(); g.at(0, 0, -T + 0.4, Math.PI); g.sweep(intr.map((p) => [-p[0], p[1]]).reverse(), pr); g.pop(); }
  // spandrel colonnade
  const k = 14;
  for (let i = 1; i < k; i++) {
    const t = i / k, x = lerp(-1, len + 1, t), y = extr[Math.round(t * n)][1];
    if (y > -2.5) continue;
    g.mat(wall).box(x - 0.45, y - 0.5, -T + 0.6, x + 0.45, -1.5, T - 0.6, 'yY');
    if (i < k - 1 && g.lod < 2) {
      const x2 = lerp(-1, len + 1, (i + 1) / k), y2 = extr[Math.round(((i + 1) / k) * n)][1], w = x2 - x - 0.9;
      if (Math.max(y, y2) < -1.6 - w) archSpan(g, x + 0.45, x2 - 0.45, -1.6 - w * 0.9 - 0.3, w * 0.9, -1.5, -T + 0.6, T - 0.6, { kind: 'gothic' });
    }
  }
  for (const x of [0, len]) g.mat(wall).taper(x, 0, -34, -1, 3, T * 2 - 1, 7, T * 2 + 0.6);
  // covered gallery
  const bays = 13, bw = len / bays, hgt = 5;
  for (const s of [-1, 1]) {
    g.at(len / 2, 0, s * hw, s > 0 ? 0 : Math.PI);
    K.arcade(g, -len / 2, len / 2, 0, hgt, bays, { t: 0.5, pier: 0.9, sill: 1.1, arch: 'gothic', wall, trim, top: 0.7 });
    g.mat(trim).mould(-len / 2, len / 2, PROF.cornice(hgt + 0.1, 0.35, g.lod)); g.mould(-len / 2, len / 2, PROF.string(-0.3, 0.25, g.lod));
    for (let i = 0; i < bays; i++) {
      const x = -len / 2 + (i + 0.5) * bw;
      if (g.lod < 2) { g.at(x, 1.1, -0.25); const op = opening('gothic', bw - 0.9, hgt - 1.8, 4, { maxRise: (hgt - 1.8) * 0.6 }); H.emitTracery(g, H.tracery(op, 'y', { lod: 1 }).bars, 0.14, 0.25, 0.12, { back: true, lod: 1 }); g.pop(); }
      if (i % 2 === 0) { g.mat(wall).box(x - bw / 2 - 0.4, -1.6, -0.2, x - bw / 2 + 0.4, hgt, 0.5, 'z'); L.pin(C, x - bw / 2, hgt, 0.1, 4, 'needle'); }
      if (i % 3 === 1 && s > 0) { C.put('lhead', x, 3.6, -hw, { group: 'castle:lamps' }); L.lamp(C, x, 3.4, -hw, { i: 22, r: 14, max: 1200, glow: 1.8 }); }
      if (i % 3 === 1 && s < 0) L.glowAt(C, x, 3, 0.3, 1.5);
    }
    g.pop();
    C.solid(0, 0, s > 0 ? hw - 0.5 : -hw, len, hgt, s > 0 ? hw : -hw + 0.5, br.id);
  }
  g.mat('timber_h').floor(0, -hw, len, hw, hgt - 0.1, true);
  g.at(len / 2, hgt, 0);
  H.gableRoof(C, { len: len + 1, span: hw * 2, h: 4, mat: 'slate_blue', wall, trim, eave: 0.5, ends: [false, false], crest: 1 });
  // central lantern
  g.at(0, -hgt, 0);
  for (const s of [-1, 1]) {
    g.at(0, 0, s * (hw + 1.6), s > 0 ? 0 : Math.PI);
    const P = [[-2.6, -1.8], [-1.5, 0], [1.5, 0], [2.6, -1.8]];
    g.mat(wall).prism(P, -0.6, hgt + 1, { top: true });
    for (let k = 0; k < 5; k++) { const q = 1 - k * 0.18; g.mat(k % 2 ? wall : trim).prism(P.map((p) => [p[0] * q, -1.8 + (p[1] + 1.8) * q]), -1.2 - k * 0.6, -0.6 - k * 0.6, { bottom: true, top: false }); }
    g.mat(trim).run(P, PROF.string(-0.4, 0.2, g.lod)); g.run(P, PROF.cornice(hgt + 1.1, 0.3, g.lod));
    L.xlight(C, 'xwin_b', 0, 1.1, 0, { s: 0.9, group: 'castle:glow0' });
    for (const q of [-1, 1]) { L.xlight(C, 'xwin', q * 2.05, 1.4, -0.9, { yaw: q * 1.02, s: 1.2, group: 'castle:glow1' }); L.pin(C, q * 1.5, hgt + 1, -0.1, 4.5, 'needle'); }
    L.gargoyleAt(C, 0, -0.9, 0.1, 1.2, s > 0 ? 0 : 2);
    g.pop();
  }
  g.mat(wall).box(-3.4, hgt - 0.1, -hw, 3.4, hgt + 1, hw);
  g.at(0, hgt + 1, 0); H.lanternStage(C, 4.2, 6, { wall, trim, group: 'castle:glow1', pins: 6, gablets: true, gain: 1.5, glow: 1.5 });
  g.move(0, 6, 0); H.greatSpire(C, 4.5, 20, { mat: 'slate_blue', trim, tiers: 1, flag: 4 }); g.pop();
  g.pop(); g.pop(); g.pop();
}

function linkBridge(C, br) {
  const g = C.g, F = frame(C, br), len = F.len + 2.4, hw = br.width / 2 + 0.6, wall = 'romanesque', trim = 'trim';
  const levels = [br.level, ...(br.alsoLevels || [])].map((l) => C.plan.levelY(l)).sort((a, b) => a - b);
  g.at(br.from[0], 0, br.from[2], F.yaw); g.move(-1.2, 0, 0);
  const top = levels[levels.length - 1] + 5.5, base = levels[0];
  // stacked galleries: solid between levels, arcaded at each
  let y = base - 20;
  for (const ly of levels) {
    g.mat(wall).box(0, y, -hw, len, ly - 0.02, hw, y < base ? 'yxXY' : 'xXY');
    g.mat('flags').floor(0, -hw, len, hw, ly);
    C.solid(0, ly - 1, -hw, len, ly, hw, br.id);
    for (const s of [-1, 1]) {
      g.at(len / 2, ly, s * hw, s > 0 ? 0 : Math.PI);
      K.arcade(g, -len / 2, len / 2, 0, 5, 3, { t: 0.6, pier: 1.2, sill: 1, arch: 'round', wall, trim });
      g.mat(trim).mould(-len / 2, len / 2, PROF.band(-0.6, 0.5, 0.3, g.lod));
      g.pop(); C.solid(2.6, ly, s > 0 ? hw - 0.6 : -hw, len - 1.2, ly + 5, s > 0 ? hw : -hw + 0.6, br.id);
    }
    L.lamp(C, len / 2, ly + 3.5, 0, { i: 18, r: 12 }); C.put('lhead', len / 2, ly + 3.8, 0, { group: 'castle:lamps' });
    y = ly + 5;
  }
  g.mat(wall).box(0, y, -hw, len, top, hw, 'xX');
  for (const s of [-1, 1]) { g.at(len / 2, top, s * hw, s > 0 ? 0 : Math.PI); K.battlement(g, -len / 2, len / 2, 0, 0.3, { wall, trim, put: (x, yy, z, w) => L.merl(C, x, yy, z, w) }); for (let yy = -8; yy > -24; yy -= 7) L.xlight(C, 'slit', 0, yy, 0, { s: 1.5 }); g.pop(); }
  g.pop();
}
