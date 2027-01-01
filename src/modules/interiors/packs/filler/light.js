// Lighting within an eight-light budget, interactable top-up and camera choice.
import { TAU, clamp, lerp, flameAt, curve } from '../../lib.js';
import { bdist, PI, HP, yawTo, angDiff } from './space.js';
import { WARM, CANDLE, FIRE, MOON, BOOKS, GLAZES, GLASSWARE, mul } from './mats.js';
import { canHang, hangTop, candles } from './decor.js';
import { X, cached } from './model.js';

const MAXL = 8;

// ------------------------------------------------------------------ fixtures
function chandelier(C, x, y, z, r, kind, o) {
  const R = C.R, top = hangTop(C, x, z), n = kind === 'wheel' ? 8 : r > 0.9 ? 10 : 8;
  const q = Math.round(r * 10) / 10;
  const col = o.color || CANDLE;
  C.hangs.push([x, z, r + 0.3]);
  C.raw((g) => {
    const src = cached(`ch_${kind}_${q}`, (m) => buildChandelier(m, kind, q, n));
    g.in(x, y, z, 0, () => g.stamp(src));
    g.m('filler_iron').c(1);
    const hook = y + (kind === 'lanterns' ? 0.9 : kind === 'drum' ? 0.7 : q * 1.1);
    g.rod([x, hook, z], [x, Math.max(top, hook + 0.1) + 0.05, z], 0.018, 0.018, 4, false);
  }, 700);
  if (kind === 'drum') for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; flameAt(R, x + Math.cos(a) * q * 0.8, y + 0.26, z + Math.sin(a) * q * 0.8, { w: 0.03, h: 0.09 }); }
  if (kind === 'ring' || kind === 'wheel' || kind === 'tier') {
    for (let i = 0; i < n; i++) { const a = (i / n) * TAU; flameAt(R, x + Math.cos(a) * q, y + 0.26, z + Math.sin(a) * q, { w: 0.03, h: 0.09 }); }
    if (kind === 'tier') for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU; flameAt(R, x + Math.cos(a) * q * 0.55, y + q * 0.6 + 0.24, z + Math.sin(a) * q * 0.55, { w: 0.03, h: 0.09 }); }
  }
  R.sprite('halo', x, y + 0.3, z, r * 1.5, r, { i: 0.1, color: col });
  return R.light(x, y - 0.9, z, { i: o.i, r: o.r, color: col, flicker: 0.04, size: r * 0.6 });
}
function buildChandelier(g, kind, r, n) {
  const cand = (x, y, z) => { g.m('wax').c(1); g.cyl(x, y + 0.06, z, 0.024, 0.022, 0.2, 5); };
  if (kind === 'wheel') {
    g.m('oak_dark').c(0.6); g.lathe([[r - 0.05, -0.05], [r + 0.05, -0.05], [r + 0.05, 0.05], [r - 0.05, 0.05], [r - 0.05, -0.05]], { seg: 20 });
    for (let i = 0; i < 4; i++) g.in(0, 0, 0, (i * PI) / 4, () => X(g, 0, 0, 0, r * 2, 0.06, 0.06));
    g.cyl(0, -0.12, 0, 0.12, 0.12, 0.24, 8, 3);
    g.m('filler_iron').c(1); for (let i = 0; i < 3; i++) { const a = i * 2.094; g.rod([Math.cos(a) * r, 0.05, Math.sin(a) * r], [0, r * 1.1, 0], 0.014, 0.014, 3, false); }
    for (let i = 0; i < n; i++) cand(Math.cos((i / n) * TAU) * r, 0, Math.sin((i / n) * TAU) * r);
  } else if (kind === 'lanterns') {
    g.m('filler_iron').c(1); g.rod([0, 0.2, 0], [0, 0.9, 0], 0.02, 0.02, 4, false);
    for (let i = 0; i < 3; i++) {
      const a = i * 2.094, x = Math.cos(a) * r * 0.7, z = Math.sin(a) * r * 0.7, y = -0.1 - (i % 2) * 0.25 + i * 0.08;
      g.m('filler_iron').c(1); g.rod([0, 0.8, 0], [x, 0.6, z], 0.015, 0.015, 3, false); g.rod([x, 0.6, z], [x, y + 0.35, z], 0.01, 0.01, 3, false);
      g.cyl(x, y - 0.05, z, 0.13, 0.13, 0.04, 6, 3); g.lathe([[0.16, 0], [0.03, 0.12], [0, 0.14]], { x, y: y + 0.28, z, seg: 6 });
      for (let k = 0; k < 6; k++) X(g, x + Math.cos(k * 1.047) * 0.125, y + 0.13, z - Math.sin(k * 1.047) * 0.125, 0.015, 0.3, 0.015, 'yY');
      g.m('filler_lamp').c(1, 0.62, 0.28); g.cyl(x, y, z, 0.09, 0.09, 0.26, 6);
    }
  } else if (kind === 'drum') { // branched brass candelabrum
    g.m('filler_brass').c(0.8); g.lathe([[0, -0.5], [0.07, -0.38], [0.04, -0.25], [0.1, -0.1], [0.04, 0.05], [0.06, 0.3], [0.02, 0.7]], { seg: 8 });
    for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU, c = Math.cos(a), s = Math.sin(a), L = r * 0.8; g.m('filler_brass').c(0.8); g.tube(curve(5, (t) => [c * L * t, -0.15 - 0.15 * Math.sin(t * PI) + 0.2 * t, s * L * t]), 0.015, { seg: 4 }); g.lathe([[0.01, 0.03], [0.06, 0.07], [0, 0.07]], { x: c * L, z: s * L, seg: 6 }); cand(c * L, 0.0, s * L); }
  } else if (kind === 'orbs') {
    g.m('filler_brass').c(0.9); g.rod([0, -0.3, 0], [0, r * 1.1, 0], 0.02, 0.02, 5, false); g.torus(0, 0.2, 0, r * 0.8, 0.015, 20, 3);
    for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU, x = Math.cos(a) * r * 0.8, z = Math.sin(a) * r * 0.8; g.m('filler_brass').c(0.9); g.rod([0, 0.2, 0], [x, 0.2, z], 0.012, 0.012, 3, false); g.m('filler_shade').c(1, 0.72, 0.45); g.ball(x, 0.05, z, 0.1, 10); }
    g.ball(0, -0.35, 0, 0.14, 10);
  } else {
    const mat = kind === 'tier' ? 'filler_brass' : 'filler_iron';
    const tier = (rr, y, m) => {
      g.m(mat).c(0.5); g.lathe([[rr - 0.015, -0.035], [rr + 0.015, -0.035], [rr + 0.015, 0.035], [rr - 0.015, 0.035], [rr - 0.015, -0.035]], { y, seg: 22 });
      for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU + 0.4; g.rod([Math.cos(a) * rr, y, Math.sin(a) * rr], [0, Math.max(r * 1.1, y + 0.3), 0], 0.012, 0.012, 3, false); g.rod([Math.cos(a) * rr, y, Math.sin(a) * rr], [0, y - 0.12, 0], 0.014, 0.014, 3, false); }
      for (let i = 0; i < m; i++) { const a = (i / m) * TAU; cand(Math.cos(a) * rr, y - 0.01, Math.sin(a) * rr); }
    };
    tier(r, 0, n); if (kind === 'tier') tier(r * 0.55, r * 0.6 - 0.02, 5);
    g.m(mat).c(1); g.lathe([[0, -0.45], [0.06, -0.3], [0.03, -0.15], [0.08, 0], [0.03, 0.1], [0.02, r * 1.1]], { seg: 6 });
  }
}
function floaters(C, x, y, z, r, o) {
  const n = 11; C.hangs.push([x, z, r]);
  const list = [];
  for (let i = 0; i < n; i++) {
    const a = i * 2.4, d = r * 1.1 * Math.sqrt((i + 0.5) / n), px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d, py = y - 0.2 + C.jit(0.4), v = i % 3, h = FLOAT_H[v];
    list.push([px, py, pz, v]);
    flameAt(C.R, px, py + h, pz, { w: 0.045, h: 0.15, i: 1.3 });
    if (i % 2 === 0) C.R.sprite('halo', px, py + h + 0.06, pz, 0.32, 0.32, { i: 0.22, color: CANDLE });
  }
  C.raw((g) => { for (const [px, py, pz, v] of list) g.in(px, py, pz, px * 3, () => g.stamp(cached('float' + v, (m) => floatCandle(m, FLOAT_H[v], v)))); }, 900);
  C.R.sprite('halo', x, y + 0.2, z, r * 1.6, r, { i: 0.14, color: CANDLE });
  return C.R.light(x, y - 0.7, z, { i: o.i, r: o.r, color: o.color || CANDLE, flicker: 0.06, size: r * 0.6 });
}
const FLOAT_H = [0.2, 0.26, 0.16];
/** Stout floating candle: warm wax that glows toward the flame, with a few drips. */
function floatCandle(g, h, v) {
  const r = 0.034 + v * 0.004;
  g.m('filler_wax');
  const band = (y0, y1, r0, r1, k) => { g.c(k, k * 0.62, k * 0.3); g.lathe([[r0, y0], [r1, y1]], { seg: 8 }); };
  g.c(0.12, 0.07, 0.03); g.lathe([[0, -0.012], [r * 0.7, -0.01], [r, 0.005]], { seg: 8 });
  for (let i = 0; i < 6; i++) { const t = i / 6; band(h * t, h * (t + 1 / 6) * 0.98 + 0.002, r, r * 0.99, 0.22 + 0.7 * t * t); }
  g.c(1, 0.66, 0.32); g.lathe([[r * 0.96, h * 0.9], [r * 0.9, h], [r * 0.5, h - 0.008], [0, h - 0.012]], { seg: 8 });
  g.c(0.5, 0.3, 0.14);
  for (let i = 0; i < 3; i++) { const a = i * 2.2 + v, l = 0.04 + ((i + v) % 3) * 0.025; g.cyl(Math.cos(a) * r, h - l - 0.01, Math.sin(a) * r, 0.008, 0.006, l, 4); }
  g.m('black').c(1); g.bx(-0.003, h - 0.01, -0.003, 0.003, h + 0.02, 0.003);
}
function pendant(C, x, y, z, o) {
  const top = hangTop(C, x, z), s = o.s || 1.5;
  C.hangs.push([x, z, 0.5]);
  C.item('lantern', x, y, z, 0, { s });
  C.raw((g) => { g.m('filler_iron').c(1); g.rod([x, y + 0.38 * s, z], [x, top + 0.05, z], 0.012, 0.012, 3, false); }, 8);
  C.R.sprite('halo', x, y + 0.15 * s, z, 0.7 * s, 0.7, { i: 0.22, color: o.color || WARM, min: o.min });
  return o.i ? C.R.light(x, y - 0.1, z, { i: o.i, r: o.r, color: o.color || WARM, flicker: 0.06, min: o.min }) : null;
}
/** Wall fixture near (x,z). */
export function wallLight(C, x, z, kind, o = {}) {
  const y = Math.min(o.y || 2.3, C.h - 1.1, Math.max(1.9, (C.ceil.ys || C.h) - 0.7));
  const F = C.wall(0.5, 0.1, { flat: true, y0: y - 0.4, h: y + 0.8, near: [x, z], max: o.max ?? 6, jit: 0.2, tries: 6, pad: 0.2, check: (G) => { const px = G.X(0, 0.4), pz = G.Z(0, 0.4); if (C.obs.length && C.obsD(px, pz) < 0.5) return false; for (const b of C.occ) if (b.h > y - 0.4 && bdist(b, px, pz) < 0.4) return false; return true; } });
  if (!F) return null;
  const R = C.R, col = o.color || (kind === 'torch' ? WARM : CANDLE);
  (C.wlights ||= []).push([F.X(0, 0.4), F.Z(0, 0.4)]);
  let fs = [];
  C.det(F, (g) => g.stamp(cached('wl_' + kind, (m) => buildWall(m, kind))), 150, y);
  const P = (lx, ly, lz) => [F.X(lx, lz), y + ly, F.Z(lx, lz)];
  if (kind === 'torch') { fs = [R.sprite('torch', ...P(0, 0.3, 0.36), 0.13, 0.42, { i: 1, min: o.min }), R.sprite('halo', ...P(0, 0.5, 0.4), 0.9, 0.9, { i: 0.2, color: o.color || FIRE, min: o.min })]; }
  else if (kind === 'sconce') fs = [-0.16, 0.16].map((a) => flameAt(R, ...P(a, 0.23, 0.23), { min: o.min }));
  else if (kind === 'sconce3') fs = [-0.22, 0, 0.22].map((a) => flameAt(R, ...P(a, a ? 0.23 : 0.33, 0.23), { min: o.min }));
  else { C.item('lantern', ...(([a, b, c]) => [a, b, c])(P(0, 0.0, 0.42)), F.yaw, { s: 1.15 }); R.sprite('halo', ...P(0, 0.18, 0.42), 0.6, 0.6, { i: 0.22, color: col, min: o.min }); }
  const l = o.i === 0 ? null : R.light(...P(0, 0.45, 0.8), { i: o.i || 14, r: o.r || 9, color: col, flicker: kind === 'torch' ? 0.15 : 0.08, min: o.min });
  if (!C.dry) { const p = P(0, 0.45, 0.03); R.glow(p[0], p[1], p[2], 1.3, [F.s, 0, F.c], col, 0.1); if (kind === 'torch') C.fx(F, (f) => f.wallStain(0, y + 1.0, 0.015, 0.7, 1.4, 0.45)); }
  if (fs.length && C.nFlame < 8) { R.flame(fs, { light: l, kind: kind === 'torch' ? 'torch' : 'candle' }); C.nFlame++; }
  return l || F;
}
function buildWall(g, kind) {
  if (kind === 'torch') {
    g.m('filler_iron'); g.bb(0, 0, 0.015, 0.12, 0.32, 0.03, 0.01); g.bar([0, -0.08, 0.02], [0, 0.02, 0.26], 0.025, 0.025, 0); g.torus(0, 0.04, 0.28, 0.045, 0.012, 8, 3);
    g.in(0, -0.2, 0.22, [0.25, 0, 0], () => { g.m('oak_dark').cyl(0, 0, 0, 0.022, 0.035, 0.5, 6, 3); g.m('cloth_black').cyl(0, 0.42, 0, 0.045, 0.05, 0.14, 6); g.m('filler_iron').lathe([[0.03, 0.4], [0.07, 0.5], [0.075, 0.56]], { seg: 6 }); });
  } else if (kind === 'sconce' || kind === 'sconce3') {
    g.m('filler_brass'); g.in(0, 0, 0, [HP, 0, 0], () => g.lathe([[0.09, 0], [0.07, 0.02], [0, 0.04]], { seg: 8 }), [0.8, 1, 1.7]);
    const xs = kind === 'sconce' ? [-0.16, 0.16] : [-0.22, 0, 0.22];
    for (const a of xs) { const dy = a ? 0 : 0.1; g.m('filler_brass'); g.tube(curve(4, (t) => [a * t, -0.08 * Math.sin(t * PI) + (0.05 + dy) * t, 0.03 + 0.2 * Math.sin(t * 1.57)]), 0.012, { seg: 4 }); g.lathe([[0.01, 0.04], [0.045, 0.07], [0, 0.07]], { x: a, y: dy, z: 0.23, seg: 6 }); g.m('wax'); g.cyl(a, 0.07 + dy, 0.23, 0.018, 0.017, 0.16, 5); }
  } else { g.m('filler_iron'); g.bb(0, 0.3, 0.015, 0.1, 0.4, 0.03, 0.01); g.bar([0, 0.48, 0], [0, 0.48, 0.45], 0.025, 0.025, 0); g.bar([0, 0.15, 0], [0, 0.48, 0.3], 0.02, 0.02, 0); }
}

// ------------------------------------------------------------------ room lighting
export function lightRoom(C) {
  const R = C.R, P = C.plan, used = () => R.rec.lights.length;
  const col = P.lightCol || C.pal.light || CANDLE;
  const mood = P.mood || 'lit'; // lit | dim | dark | cold
  const gain = mood === 'dark' ? 0.6 : mood === 'dim' ? 0.8 : 1;

  // daylight and moonlight through windows
  if (!R.under && C.wins.length) {
    const ws = C.wins.slice().sort((a, b) => b.w * b.h - a.w * a.h);
    const nd = mood === 'dark' || mood === 'dim' ? 1 : C.area > 140 && ws.length > 1 ? 2 : 1;
    const chosen = [];
    for (const w of ws) { if (chosen.length >= nd) break; if (chosen.some((q) => Math.hypot(q.x - w.x, q.z - w.z) < 5)) continue; chosen.push(w); }
    for (const w of chosen) R.light(w.x + w.nx * 1.8, Math.min(w.sill + w.h * 0.55, 3.6), w.z + w.nz * 1.8, { mode: 'day', i: clamp(w.w * w.h * 3, 8, 30), r: 11, size: 1.5, flicker: 0 });
    if (mood !== 'lit' || P.moon) { const w = chosen[0]; if (w) R.light(w.x + w.nx * 0.8, Math.min(w.sill + w.h * 0.7, 3.8), w.z + w.nz * 0.8, { mode: 'night', i: mood === 'lit' ? 10 : 22, r: 12, color: MOON, size: 1, flicker: 0, dir: [w.nx, -0.6, w.nz], angle: 55 }); }
  }

  const budget = Math.min(MAXL - used(), P.maxLights ?? (mood === 'dark' ? 3 : mood === 'dim' ? clamp(Math.round(C.area / 60) + 1, 2, 5) : clamp(Math.round(C.area / 40) + 2, 3, 7)));
  let left = budget - (C.fixed || 0);
  left = Math.max(Math.min(left, MAXL - used()), Math.min(1, MAXL - used()));
  const placed = R.rec.lights.filter((l) => l.mode !== 'day' && l.mode !== 'night').map((l) => [l.x, l.z]);
  const far = (x, z, d) => placed.every((p) => Math.hypot(p[0] - x, p[1] - z) > d);

  // practicals first (the important ones)
  const lamps = C.lamps.slice().sort((a, b) => b.pri - a.pri);
  const nPr = Math.min(lamps.length, Math.max(1, Math.ceil(left * (P.practical ?? (C.kind === 'quarters' ? 0.65 : 0.5)))));
  let np = 0;
  const emit = (l) => { const L = R.light(l.x, l.y, l.z, { i: l.i * (mood === 'lit' ? (C.kind === 'quarters' ? 1.6 : 1.25) : 1.1), r: l.r, color: l.color, flicker: l.fl, mode: l.mode, min: l.min ?? (mood === 'dark' || mood === 'dim' ? 0.5 : 0) }); if (l.item) l.item.light = L; placed.push([l.x, l.z]); left--; l.done = true; };
  for (const l of lamps) { if (np >= nPr || left <= 0) break; if (l.pri < 2 && !far(l.x, l.z, 2.5)) continue; emit(l); np++; }

  // overhead and wall fill
  const kind = P.light || 'ring';
  const span = C.circ ? C.rad * 1.6 : C.D;
  const spacing = clamp(Math.sqrt(C.area) * 0.55, 4.5, 9);
  const targets = [];
  if (C.focus) targets.push([lerp(C.focus[0], C.cx, 0.35), lerp(C.focus[2], C.cz, 0.35)]);
  for (const g of C.groups.slice().sort((a, b) => b.w * b.r - a.w * a.r)) targets.push([g.x, g.z]);
  const grid = C.grid();
  for (let i = 0; i < 12 && grid.length; i++) { const q = grid[(C.r() * grid.length) | 0]; if (q.ins > 1.5) targets.push([q.x, q.z]); }
  targets.push([C.cx, C.cz]);
  const overhead = !['torch', 'sconce', 'sconce3', 'wall', 'none'].includes(kind);
  const wallKind = P.wallLight || (kind === 'torch' || kind === 'sconce' || kind === 'sconce3' ? kind : mood === 'lit' ? 'sconce' : 'wall');
  const maxOver = overhead ? (P.over ?? clamp(Math.round(C.area / 90), 1, 3)) : 0;
  let no = 0;
  const over = [];
  const home = C.kind === 'quarters' || C.kind === 'office' || C.kind === 'study';
  const I = clamp(14 + C.area * 0.12, 16, 40) * gain, rad = clamp(7 + span * 0.45, 8, 14) * (home ? 0.85 : 1);
  for (const pass of [spacing, spacing * 0.7]) {
    for (const [tx, tz] of targets) {
      if (left <= 0 || no >= maxOver) break;
      let x = tx, z = tz;
      if (C.inside(x, z) < 1.8) { x = lerp(x, C.cx, 0.4); z = lerp(z, C.cz, 0.4); }
      if (over.some((p) => Math.hypot(p[0] - x, p[1] - z) < pass)) continue;
      const r = kind === 'pendant' ? 0.4 : clamp(span * 0.075, 0.55, 1.1);
      if (!canHang(C, x, z, r)) continue;
      const ceil = C.ceilAt(x, z); if (ceil < 3.3) continue;
      const y = clamp(ceil - 1.5 - r * 0.4, 2.9, C.h > 8 ? 4.8 : 3.7);
      if (kind === 'pendant') pendant(C, x, y - 0.2, z, { i: I * 0.75, r: rad, color: col, min: mood === 'lit' ? 0 : 0.4 });
      else if (kind === 'float') floaters(C, x, y, z, 1.6, { i: I, r: rad, color: col });
      else chandelier(C, x, y, z, r, kind, { i: I, r: rad, color: col });
      over.push([x, z]); placed.push([x, z]); no++; left--;
    }
  }
  // remaining practicals
  for (const l of lamps) { if (left <= (overhead ? 0 : 1)) break; if (l.done || !far(l.x, l.z, 3)) continue; emit(l); }
  // wall fixtures spread around the perimeter
  if (left > 0 && kind !== 'none') {
    const wk = wallKind === 'wall' ? 'lantern' : wallKind;
    let tries = 0;
    const cands = C.shuffle(grid.filter((q) => q.ins < 2.5));
    for (const q of cands) {
      if (left <= 0 || tries > 10) break;
      if (!far(q.x, q.z, Math.min(spacing, 6) * (tries > 5 ? 0.5 : 0.8))) continue;
      tries++;
      const l = wallLight(C, q.x, q.z, wk, { i: (wk === 'torch' ? 16 : 13) * gain, r: 9, color: P.lightCol, max: 4, min: mood === 'lit' ? 0 : 0.35 });
      if (l && l.i) { placed.push([l.x, l.z]); left--; }
    }
  }
  if (!placed.length && used() < MAXL) R.light(C.cx, Math.min(3, C.h - 0.6), C.cz, { i: 14 * gain, r: 11, color: col, min: 0.3 });
}

/** Corridor lighting: spaced pools along the run. */
export function lightCorridor(C) {
  const R = C.R, P = C.plan, alongX = C.bw >= C.bd, L = Math.max(C.bw, C.bd), D = Math.min(C.bw, C.bd);
  const kind = P.wallLight || 'torch', col = P.lightCol;
  if (!R.under && C.wins.length) { const ws = C.wins.slice().sort((a, b) => b.w * b.h - a.w * a.h); const w = ws[0]; R.light(w.x + w.nx * 1.5, w.sill + w.h * 0.55, w.z + w.nz * 1.5, { mode: 'day', i: clamp(w.w * w.h * 2.5, 6, 24), r: 10, size: 1.5, flicker: 0 }); }
  for (const l of C.lamps.slice(0, 1)) { const q = R.light(l.x, l.y, l.z, { i: l.i, r: l.r, color: l.color, flicker: l.fl, mode: l.mode }); if (l.item) l.item.light = q; }
  const n = clamp(Math.round(L / 8), 1, MAXL - R.rec.lights.length);
  let side = C.r.sign();
  const c0 = alongX ? C.bx0 : C.bz0, mid = alongX ? (C.bz0 + C.bz1) / 2 : (C.bx0 + C.bx1) / 2;
  for (let i = 0; i < n; i++) {
    const u = c0 + ((i + 0.5) / n) * L;
    let done = null;
    if (P.light === 'pendant' && D > 3.4) {
      const x = alongX ? u : C.cx, z = alongX ? C.cz : u;
      if (canHang(C, x, z, 0.4) && C.ceilAt(x, z) > 3.6) done = pendant(C, x, Math.min(C.ceilAt(x, z) - 1.1, 3.3), z, { i: 15, r: 10, color: col });
    }
    for (const s of [side, -side]) {
      if (done) break;
      const v = mid + (s * D) / 2;
      done = wallLight(C, alongX ? u : v, alongX ? v : u, kind === 'wall' ? 'lantern' : kind, { i: kind === 'torch' ? 18 : 16, r: 9, color: col, max: 5 });
      if (done && done.i && !C.dry) R.glow(done.x, 0.03, done.z, 2.6, [0, 1, 0], col || WARM, 0.09);
    }
    side = -side;
    if (!done) {
      const x = alongX ? u : C.cx, z = alongX ? C.cz : u;
      if (canHang(C, x, z, 0.4) && C.ceilAt(x, z) > 3.4) pendant(C, x, Math.min(C.ceilAt(x, z) - 1.0, 3.2), z, { i: 13, r: 9, color: col, s: 1.3 });
      else if (C.inside(x, z) > 0.3) R.light(x, Math.min(3, C.h - 0.6), z, { i: 10, r: 10, color: col || WARM });
    }
  }
}

// ------------------------------------------------------------------ interactables
export function interactables(C, o = {}) {
  const R = C.R, P = C.plan;
  const tops = C.shuffle(C.tops.filter((t) => t.y < 2.0));
  // prefer reachable heights
  tops.sort((a, b) => (a.y > 1.5) - (b.y > 1.5));
  let k = 0;
  const take = () => tops[k++];
  const floorSpot = () => {
    const g = C.grid(); if (!g.length) return null;
    for (let i = 0; i < 30; i++) { const q = g[(C.r() * g.length) | 0]; if (q.ins > 1.6 && i < 24) continue; const x = q.x + C.jit(0.3), z = q.z + C.jit(0.3); if (C.free(x, z, 0.35, { path: 0.7 })) { C.occupy(x, z, 0.5, 0.5, 0, 0.5); return { x, y: 0, z, floor: true }; } }
    return null;
  };
  const wantF = o.flames ?? 1, wantM = o.moves ?? (C.area > 120 ? 2 : 1), wantB = o.breaks ?? (C.area > 120 ? 2 : 1);
  while (C.nFlame < wantF) {
    const t = take() || floorSpot(); if (!t) break;
    candles(C, t.x, t.y, t.z, { kind: t.floor ? 'stubs' : 'three', force: true, light: false, min: P.mood === 'lit' ? undefined : 0.6 });
    if (R.rec.lights.length < MAXL && o.flameLight !== false) { const it = R.rec.items[R.rec.items.length - 1]; if (it && it.type === 'flame') it.light = R.light(t.x, t.y + 0.6, t.z, { i: 5, r: 6, color: CANDLE, flicker: 0.12, min: P.mood === 'lit' ? 0 : 0.5 }); }
  }
  const brk = o.breakSet || P.breakSet || ['vase', 'jar', 'bottle', 'jug'];
  while (C.nBreak < wantB) {
    const t = take() || floorSpot(); if (!t) break;
    let n = C.pick(brk); if (t.floor) n = C.chance(0.6) ? 'urn' : 'f_amphora';
    const tint = n === 'vase' || n === 'jug' || n === 'f_amphora' ? C.pick(GLAZES) : n === 'urn' ? undefined : mul(C.pick(GLASSWARE), 1.3);
    R.breakable(n, t.x, t.y, t.z, C.r() * 6, { tint, s: n === 'vase' ? 0.75 : n === 'f_amphora' ? (t.floor ? 1 : 0.5) : n === 'urn' ? 1.1 : 1.15 });
    C.tris += 250; C.nBreak++;
  }
  while (C.nMove < wantM) {
    const wantSeat = (o.seat ?? C.chance(0.4)) && C.nMove === wantM - 1;
    let t = wantSeat ? floorSpot() : take();
    if (!t) t = floorSpot(); if (!t) break;
    if (t.floor) {
      const n = C.pick(o.floorSet || P.floorSet || ['f_stool', 'f_chair', 'tome', 'f_stool_sq']);
      const isBook = n === 'tome' || n === 'book';
      R.movable(n, t.x, 0, t.z, C.r() * 6, { tint: isBook ? C.pick(BOOKS) : n.startsWith('f_') ? C.wood : undefined });
      if (!C.dry && !isBook) R.fx.blob(t.x, 0.006, t.z, 0.35, 0.35);
    } else R.movable(C.chance(0.3) ? 'tome' : 'book', t.x, t.y, t.z, C.r() * 6, { tint: C.pick(BOOKS) });
    C.tris += 150; C.nMove++;
  }
}

// ------------------------------------------------------------------ cameras
/** Pick viewpoints with a clear foreground and an open line to the subject. */
export function views(C) {
  const R = C.R;
  if (R.cell.rec) return; // views are only read from the committed records
  const g = C.grid();
  if (!g.length) return;
  let f = C.focus;
  let sx = 0, sz = 0, sw = 0; for (const q of C.groups) { sx += q.x * q.w; sz += q.z * q.w; sw += q.w; }
  const mid = sw ? [lerp(sx / sw, C.cx, 0.5), lerp(sz / sw, C.cz, 0.5)] : [C.cx, C.cz];
  if (!f) f = [mid[0], 1.1, mid[1]];
  const size = Math.sqrt(C.area), want = clamp(size * 0.68 * (C.viewFar || 1), 4.5, 12);
  const eye = clamp(1.6 + size * 0.025, 1.7, 2.1);
  const solid = C.occ.filter((b) => b.h > 0.35), tall = solid.filter((b) => b.h > 1.15);
  const odd = !C.rect && !C.round;
  const stride = Math.max(1, Math.floor(g.length / 80));
  const hyp = (x, z) => Math.sqrt(x * x + z * z);
  // merge nearby hanging points
  const hangs = C.hangs.length > 12 ? C.hangs.filter((h, i) => h[2] > 0.5 || i % 4 === 0) : C.hangs;
  const pts = [];
  for (let i = 0; i < g.length; i += stride) {
    const q = g[i]; if (q.ins < 0.8) continue;
    let s = -Math.max(0, Math.min(q.ins, 3.5) - 1) * 0.6;
    for (const dr of C.doors) { const dd = hyp(dr.x - q.x, dr.z - q.z); if (dd < 3.5) s -= (3.5 - dd) * 2.5; }
    if (C.obs.length && q.ins < 2.5) { const od = C.obsD(q.x, q.z); if (od < 2.5) s -= (2.5 - od) * 2; }
    for (const h of hangs) { const dd = hyp(h[0] - q.x, h[1] - q.z) - h[2]; if (dd < 2.4) s -= (2.4 - Math.max(dd, 0)) * 1.6; }
    if (C.wlights) for (const l of C.wlights) { const dd = hyp(l[0] - q.x, l[1] - q.z); if (dd < 2) s -= (2 - dd) * 2; }
    pts.push({ q, s });
  }
  const pickView = (fx, fz, avoid, lim) => {
    const cand = [];
    for (const P of pts) {
      const q = P.q, d = hyp(q.x - fx, q.z - fz); if (d < 2.8) continue;
      const a = Math.atan2(q.x - fx, q.z - fz);
      if (avoid !== undefined && Math.abs(angDiff(a, avoid)) < 1.5) continue;
      let s = P.s - Math.abs(d - want) * 0.9;
      if (C.viewDir !== undefined && avoid === undefined) s -= Math.abs(angDiff(a, C.viewDir)) * 3.5;
      else if (!C.circ) s += Math.abs(Math.sin(2 * a)) * 1.2;
      cand.push([s, q, d]);
    }
    cand.sort((a, b) => b[0] - a[0]);
    let best = null, bs = -1e9, n = 0;
    for (let [s, q, d] of cand) {
      if (s + 3.6 <= bs || n >= lim) break;
      if (C.ceilAt(q.x, q.z) < eye + 0.4) continue;
      const ux = (fx - q.x) / d, uz = (fz - q.z) / d;
      let bad = false;
      for (const b of solid) {
        const ex = b.x - q.x, ez = b.z - q.z, rr = b.R + 3.7; if (ex * ex + ez * ez > rr * rr) continue;
        const dist = bdist(b, q.x, q.z);
        if (dist < 0.5) { bad = true; break; }
        const along = ex * ux + ez * uz, side = Math.abs(ex * uz - ez * ux);
        const reach = b.h > 2.2 ? 3.6 : 2.8;
        if (along > -0.3 && side < along + b.R + 0.3 && dist < reach) s -= (reach - dist) * (b.h > 2.2 ? 4 : b.h > 1.1 ? 3.2 : 1.6);
      }
      if (bad) continue;
      n++;
      let seen = 0; for (const G of C.groups) { const ex = G.x - q.x, ez = G.z - q.z, al = ex * ux + ez * uz; if (al > 2.5 && al < 16 && Math.abs(ex * uz - ez * ux) < al * 0.7) seen += Math.min(G.w, 2); }
      s += Math.min(seen, 6) * 0.6;
      if (s <= bs) continue;
      // walls crowding one side of the frame
      if (q.ins < 3.8) for (let k = -1; k <= 1; k += 2) { const c = 0.8253, sn = 0.5646 * k, vx = ux * c - uz * sn, vz = ux * sn + uz * c; for (let L = 2; L < 4; L += 1.5) { const px = q.x + vx * L, pz = q.z + vz * L; if (C.inside(px, pz) < 0.2) { s -= L < 3 ? 4 : 2; break; } if (C.obs.length && C.obsD(px, pz) < 0.3) { s -= 3; break; } } }
      const near = tall.filter((b) => { const ex = b.x - q.x, ez = b.z - q.z, al = ex * ux + ez * uz; return al > -b.R && al < d && Math.abs(ex * uz - ez * ux) < b.R + 0.2; });
      for (let i = 1; i < 9; i++) {
        const t = i / 11, x = lerp(q.x, fx, t), z = lerp(q.z, fz, t);
        if (odd && (i & 1) && C.inside(x, z) < 0.05) { s -= 50; break; }
        if (C.obs.length && C.obsD(x, z) < 0.6) s -= 6;
        for (const b of near) if (bdist(b, x, z) < 0.15) { s -= (t < 0.6 ? 4 : 1.5) * (b.h > 1.6 ? 1.3 : 0.6); break; }
      }
      if (s > bs) { bs = s; best = q; }
    }
    return best;
  };
  const tx = lerp(f[0], mid[0], 0.3), tz = lerp(f[2], mid[1], 0.3);
  const v = pickView(tx, tz, undefined, 12) || pickView(C.cx, C.cz, undefined, 6);
  if (v) {
    const d = Math.hypot(v.x - tx, v.z - tz);
    R.view([v.x, eye, v.z], [tx, clamp(f[1], 0.9, 1.5) + (d > 8 ? 0.25 : 0), tz], d < 6 ? 78 : 70);
    const w = pickView(mid[0], mid[1], yawTo(tx, tz, v.x, v.z), 5);
    if (w) R.view([w.x, eye, w.z], [mid[0], 1.2, mid[1]], 72);
  } else if (!R.rec.views.length) {
    const n = R.nodes[0] || { x: C.entry.x, z: C.entry.z };
    R.view([n.x, 1.7, n.z], [f[0] + 0.01, 1.2, f[2]], 78);
  }
}
