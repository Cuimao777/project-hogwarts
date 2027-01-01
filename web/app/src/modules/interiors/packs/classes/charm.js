// Bespoke pieces for Charms: floating candles and feathers, flying books, the master's lectern and cosy furniture.
import { flameAt } from '../../lib.js';
import * as C from './common.js';
import { waxCandle } from './arch.js';
import { teapotG, musicSheet } from './props.js';
const { PI, HP, TAU, lerp, clamp, curve, smooth, v3, m4, rng, opening, shift, archPts, stampAt, fz, fzn, fy, fyn, rail, stile, field, panelling, gothicPanel, ell, limb, spindle, spike, loft, keys, ringV, discV, cylV, hoop, annulus, glowDisc, gradPanel, stroke, circ, starPts, glyph, scribble, turned, finial, pinnacle, rosette, bracket, sidePrism, frameRect, wrap, gear, tripod, scrollLeg, flatBook, bookStack, openBook, feather, sheet, mul, mix, jit, ease, cue, follow, drifter, spriteOn, spriteI, BRASS, GILT, COAK, COAK2, CANDLE, SPINES, CLOTHS } = C;

// ------------------------------------------------------------------ floating things
function floatCandleG(g, list) {
  for (const [x, y, z, h, r] of list) {
    g.m('classes_waxglow'); g.surf(12, 4, (u, v) => { const a = u * TAU, rr = v === 0 ? r * 0.4 : r * (1.02 - v * 0.08); return [x + Math.cos(a) * rr, y + (v === 0 ? -r * 0.5 : (v - 0.25) / 0.75 * h), z - Math.sin(a) * rr]; }, { wrap: true, onVertex: (q, u, v) => q.c(mul([1, 0.7, 0.4], 0.1 + 0.7 * v * v)) });
    g.c(1, 0.75, 0.45); g.disc(x, y + h, z, r * 0.94, 12); g.c(0.45, 0.32, 0.18);
    for (let i = 0; i < 3; i++) { const a = i * 2.3 + x * 7, l = h * (0.2 + 0.12 * i); g.rod([x + Math.cos(a) * r * 0.95, y + h, z + Math.sin(a) * r * 0.95], [x + Math.cos(a) * r, y + h - l, z + Math.sin(a) * r], r * 0.28, r * 0.36, 4, false); }
  }
}
/**
 * A loose constellation of drifting candles. Each cluster is one mover; flames ride along.
 * o: {n, per, spread:[x,y,z], light, amp}
 */
export function floatCandles(R, cx, cy, cz, o = {}) {
  const r = R.sub(o.key || `fc${cx}${cz}`), per = o.per || 5, sp = o.spread || [1.2, 0.5, 1.0], amp = o.amp || [0.5, 0.18, 0.4], list = [];
  const v = o.v ?? r.int(0, 3), tr = rng(100 + v * 7 + per);
  const S = o.s || 1;
  for (let i = 0; i < per; i++) { const a = i * 2.4 + tr(), d = 0.35 + 0.65 * Math.sqrt((i + 0.5) / per); list.push([Math.cos(a) * d * sp[0], jit(tr, sp[1]), Math.sin(a) * d * sp[2], (0.22 + tr() * 0.25) * S, (0.03 + tr() * 0.018) * S]); }
  const ph = r() * 20, sp1 = 0.12 + r() * 0.08;
  const off = (t) => [Math.sin(t * sp1 + ph) * amp[0], Math.sin(t * 0.5 + ph) * amp[1] + (o.lift ? o.lift() : 0), Math.cos(t * sp1 * 0.8 + ph * 1.3) * amp[2]];
  const fs = list.map(([x, y, z, h]) => flameAt(R, cx + x, cy + y + h, cz + z, { w: 0.03 * S, h: 0.09 * S }));
  const halo = R.sprite('halo', cx, cy + 0.4, cz, Math.max(sp[0], sp[2]) * 1.5, 1, { i: 0.1, color: CANDLE });
  const L = o.light ? R.light(cx, cy - 0.2, cz, { i: o.light, r: o.r || 11, color: o.color || CANDLE, flicker: 0.05, size: 1.0 }) : null;
  const mv = [...fs, halo].map((s) => drifter(R, s)); if (L) mv.push(drifter(R, L));
  if (o.interact) R.flame([...fs, halo], { light: L });
  R.mover(cx, cy, cz, 0, (g) => floatCandleG(g, list), (t) => { const d = off(t); for (const m of mv) m(d[0], d[1], d[2]); return { x: d[0], y: d[1], z: d[2] }; }, { key: `cl_fc${v}_${per}_${sp.join()}_${S}`, pad: 3 });
  return L;
}

const PLUMES = [[[0.95, 0.92, 0.86], [0.6, 0.55, 0.5]], [[0.9, 0.82, 0.7], [0.4, 0.28, 0.18]], [[0.85, 0.88, 0.95], [0.25, 0.32, 0.55]], [[0.95, 0.88, 0.75], [0.65, 0.4, 0.15]]];
/** A single hovering feather (or a small flock sharing one mover). */
export function floatFeathers(R, x, y, z, o = {}) {
  const n = o.n || 1, v = o.v ?? 0, s = o.s || 1.3, rad = o.rad || 0.8, ph = x * 1.7 + z * 2.3 + y, st = o.st;
  const build = (g) => {
    const tr = rng(31 + v * 5 + n);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + tr(), d = n > 1 ? rad * (0.5 + tr() * 0.5) : 0, P = PLUMES[(v + (n > 1 ? i % 2 : 0)) % PLUMES.length];
      g.in(Math.cos(a) * d, n > 1 ? jit(tr, o.hy || 0.5) : 0, Math.sin(a) * d, [-0.6 - tr() * 0.8, tr() * 6, jit(tr, 0.5)], () => feather(g, 0.32, P[0], P[1]), s);
    }
  };
  let tt = ph;
  R.mover(x, y, z, 0, build, (t, dt) => {
    const k = st ? st.k || 0 : 0; tt += dt * (1 + k * 5);
    const lift = (st ? st.lift || 0 : 0) * (0.6 + 0.4 * Math.sin(ph));
    if (n > 1) return { y: Math.sin(t * 0.6 + ph) * 0.2 + lift, ry: tt * 0.18, rx: Math.sin(t * 0.4 + ph) * 0.12, rz: Math.cos(t * 0.33 + ph) * 0.12 };
    return { x: Math.sin(tt * 0.7) * 0.12, y: Math.sin(tt * 1.3) * 0.08 + lift, z: Math.cos(tt * 0.5) * 0.1, ry: tt * 0.5, rz: Math.sin(tt * 1.4) * 0.35 };
  }, { key: `cl_ff${n}_${v}_${s}_${rad}_${o.hy || 0.5}`, pad: 3 });
}

/** Book flapping along a path. path(t)->[x,y,z] in the current frame. */
export function flyingBook(R, home, path, o = {}) {
  const v = o.v || 0, s = o.s || 1.3, col = SPINES[(v * 3) % SPINES.length], M = new Float32Array(16), A = new Float32Array(16), B = new Float32Array(16);
  let tt = o.ph || 0;
  const half = (g, side) => g.in(0, 0, 0, 0, () => {
    g.m('classes_spine').c(mul(col, 1.3)); g.bx(side < 0 ? -0.2 : 0, -0.012, -0.14, side < 0 ? 0 : 0.2, 0, 0.14);
    g.m('pages').c(0.95); g.bx(side < 0 ? -0.19 : 0, -0.035, -0.13, side < 0 ? 0 : 0.19, -0.012, 0.13);
    g.m(GILT).c(0.9); g.hrect(side * 0.1 - 0.05, -0.08, side * 0.1 + 0.05, 0.08, 0.002); g.c(1);
  }, s);
  const state = { p: home, yaw: 0, bank: 0, flap: 0 };
  for (const side of [-1, 1]) {
    const m2 = new Float32Array(16);
    R.mover(home[0], home[1], home[2], 0, (g) => half(g, side), (t, dt) => {
      if (side < 0) {
        tt += dt * (o.speed || 1);
        const p = path(tt), q = path(tt + 0.3), w = path(tt + 0.8);
        const y0 = Math.atan2(q[0] - p[0], q[2] - p[2]), y1 = Math.atan2(w[0] - q[0], w[2] - q[2]);
        let d = y1 - y0; d = Math.atan2(Math.sin(d), Math.cos(d));
        state.p = p; state.yaw = y0; state.bank = clamp(-d * 1.5, -0.5, 0.5); state.flap = 0.35 + Math.sin(t * 9 + v) * 0.55 * (0.6 + 0.4 * Math.sin(t * 0.8 + v));
        state.pitch = -Math.atan2(q[1] - p[1], Math.hypot(q[0] - p[0], q[2] - p[2]) + 1e-3) * 0.6;
      }
      m4.compose([state.p[0] - home[0], state.p[1] - home[1], state.p[2] - home[2]], [state.pitch || 0, state.yaw, state.bank], 1, A);
      m4.multiply(A, m4.compose([0, 0, 0], [0, 0, side * state.flap], 1, B), m2); void M;
      return { matrix: m2 };
    }, { key: `cl_fb${v}_${side}_${s}`, pad: o.pad || 12 });
  }
}

// ------------------------------------------------------------------ the master's place
/** Oversized folio lying flat, w along x, d along z, spine toward +z. */
export function folio(g, w, t, d, col) {
  g.in(0, 0, 0, HP, () => { // local -x (spine) -> +z
    const c = t * 0.13, hw = d / 2, hd = w / 2;
    g.m('classes_spine').c(col);
    g.bb(0, c / 2, 0, d, c, w, c * 0.4); g.bb(0, t - c / 2, 0, d, c, w, c * 0.4);
    g.bb(-hw + c, t / 2, 0, c * 2.6, t, w, c);
    g.m('pages').c(0.85); g.bx(-hw + c * 2, c, -hd + c, hw - c, t - c, hd - c, 'yYx');
    g.c(0.6); for (let i = 1; i < 4; i++) { const yy = c + ((t - 2 * c) * i) / 4; g.bx(-hw + c * 2, yy, -hd + c - 0.001, hw - c + 0.001, yy + 0.003, hd - c + 0.001, 'yYx'); }
    g.m('wool_red').c(1); g.bx(hw - c, t * 0.45, w * 0.08, hw + 0.06, t * 0.45 + 0.004, w * 0.08 + 0.025);
    g.m(GILT).c(0.7); for (const k of [0.06]) { const y2 = t + 0.002; fy(g, -hw + k, -hd + k, hw - k, -hd + k + 0.012, y2); fy(g, -hw + k, hd - k - 0.012, hw - k, hd - k, y2); fy(g, -hw + k, -hd + k, -hw + k + 0.012, hd - k, y2); fy(g, hw - k - 0.012, -hd + k, hw - k, hd - k, y2); }
    g.hfill(starPts(8, Math.min(d, w) * 0.1, Math.min(d, w) * 0.22), t + 0.002);
    g.m(GILT).c(0.85);
    for (const k of [-0.38, -0.2, 0.2, 0.38]) g.bx(-hw - c * 0.6, 0.004, k * w - 0.012, -hw + 0.01, t - 0.004, k * w + 0.012);
    g.bx(-hw - c * 0.4, t * 0.35, -w * 0.12, -hw, t * 0.65, w * 0.12);
    for (const s of [-1, 1]) { g.bx(hw - 0.09, t - c - 0.002, s > 0 ? hd - 0.09 : -hd - 0.003, hw + 0.003, t + 0.003, s > 0 ? hd + 0.003 : -hd + 0.09); g.bx(hw - 0.01, t * 0.25, s * w * 0.25 - 0.025, hw + 0.012, t * 0.75, s * w * 0.25 + 0.025); }
    g.c(1);
  });
}
/** A great heap of folios for the small professor to stand on. */
export function folioStack(g, r, h = 0.6, w = 1.0, d = 0.78, n = 6) {
  const ws = Array.from({ length: n }, () => 0.8 + r() * 0.4), sum = ws.reduce((a, b) => a + b, 0);
  let y = 0;
  for (let i = 0; i < n; i++) {
    const last = i === n - 1, t = (ws[i] / sum) * h, k = 1.08 - (i / n) * 0.2 + (last ? 0 : jit(r, 0.04));
    const col = mul(SPINES[[0, 3, 4, 2, 6, 10, 11, 1][i % 8]], 1.0);
    g.in(last ? 0 : jit(r, 0.06), y, last ? 0 : jit(r, 0.05), last ? 0 : jit(r, 0.12) + [0, 0.22, -0.15, 0.1, -0.25, 0.18][i % 6], () => folio(g, w * k, t, d * k, col));
    y += t;
  }
  return y;
}


/** Carved lectern-desk; the reader stands at -z. */
export function lecternDesk(g, w = 1.7, h = 1.25, d = 0.6) {
  const hw = w / 2, hd = d / 2;
  g.m(COAK);
  g.bmm(-hw - 0.06, 0, -hd - 0.04, hw + 0.06, 0.14, hd + 0.08, 0.02);
  g.bx(-hw, 0.14, -hd, hw, h - 0.1, hd, 'y');
  gothicPanel(g, -hw + 0.08, hw - 0.08, 0.2, h - 0.2, hd, { n: 3, d: 0.035 });
  for (const s of [-1, 1]) {
    g.in(s * hw, 0, 0, s * HP, () => gothicPanel(g, -hd + 0.05, hd - 0.05, 0.2, h - 0.2, 0, { n: 1, d: 0.03 }));
    g.m(COAK2); turned(g, s * hw, 0.14, hd, h - 0.3, 0.045, 'col', 8); g.m(COAK);
  }
  g.m('classes_blue'); g.fill(shift(opening('gothic', (w - 0.16) / 3 - 0.12, h - 0.55, 5, 0.3), 0, 0.27), hd + 0.004);
  g.m(GILT); g.fill(starPts(8, 0.06, 0.15, HP, 0, h * 0.52), hd + 0.04);
  for (const s of [-1, 1]) rosette(g, s * (w - 0.16) / 3, h * 0.52, hd + 0.01, 0.08);
  g.m(COAK2); wrap(g, -hw, hw, -hd, hd, h - 0.2, 'cornice', 0.08, 0.12, true);
  // sloped top, high side toward the class
  g.in(0, h - 0.02, 0, [-0.22, 0, 0], () => {
    g.m(COAK2); g.bb(0, 0, 0, w + 0.2, 0.05, d + 0.2, 0.015); g.bb(0, 0.05, -hd - 0.08, w + 0.2, 0.06, 0.04, 0.01);
    g.m('classes_blue'); g.bx(-hw + 0.1, 0.025, -hd + 0.02, hw - 0.1, 0.03, hd - 0.02, 'y');
  });
  g.m(COAK); sidePrism(g, 0, [[-hd, h - 0.12], [hd, h - 0.12], [hd, h + 0.03], [-hd, h - 0.1]], w);
}

/** Slender reading stand; the reader stands at -z. */
export function slimLectern(g, h = 1.3) {
  g.m(COAK); tripod(g, 0, 0, 0, 0.35, 0.32, 0.03, 4);
  g.m(COAK2); turned(g, 0, 0.25, 0, h - 0.35, 0.045, 'vase', 10);
  g.m(GILT); g.torus(0, h * 0.55, 0, 0.06, 0.015, 12, 4); g.ball(0, h - 0.1, 0, 0.07, 10);
  g.in(0, h, 0, [-0.35, 0, 0], () => {
    g.m(COAK2); g.bb(0, 0, 0, 0.72, 0.035, 0.5, 0.012); g.bb(0, 0.035, -0.24, 0.72, 0.05, 0.03, 0.008);
    g.in(0, 0.02, 0, PI, () => openBook(g, 0.6, 0.4, SPINES[3], 0.05));
  });
  // hanging fall of cloth on the class side
  g.m('classes_blue'); g.surf(6, 6, (u, v) => [(u - 0.5) * 0.4, h + 0.07 - (1 - v) * (0.55 - Math.abs(u - 0.5) * 0.3), 0.25 + Math.sin(u * 12) * 0.01 + (1 - v) * 0.03], { twoSided: true, facing: [0, 0, 1] });
  g.m(GILT); g.fill(starPts(8, 0.04, 0.1, HP, 0, h - 0.18), 0.285);
}

/** Upholstered wing armchair facing +z. */
export function wingChair(g, col, o = {}) {
  const s = o.s || 1;
  g.in(0, 0, 0, 0, () => {
    g.m(COAK); for (const i of [-1, 1]) for (const j of [-1, 1]) turned(g, i * 0.33, 0, j * 0.3, 0.16, 0.035, 'vase', 8);
    g.m(o.mat || 'classes_velvet').c(col);
    g.soft(0, 0.27, 0, 0.84, 0.24, 0.78, 0.06, 0, 2);
    g.soft(0, 0.44, 0.06, 0.56, 0.13, 0.66, 0.06, 0.03, 2);
    g.in(0, 0.78, -0.32, [-0.14, 0, 0], () => { g.soft(0, 0, 0, 0.8, 0.95, 0.18, 0.08, 0.03, 2); g.m(GILT); for (let i = 0; i < 6; i++) g.ball(((i % 3) - 1) * 0.18, 0.05 + ((i / 3) | 0) * 0.2 - (i % 2) * 0.08, 0.115, 0.014, 5); g.m(o.mat || 'classes_velvet').c(col); });
    for (const i of [-1, 1]) {
      g.soft(i * 0.36, 0.48, 0.02, 0.16, 0.34, 0.76, 0.07, 0, 2);
      g.rod([i * 0.37, 0.65, -0.3], [i * 0.37, 0.65, 0.4], 0.095, 0.095, 10);
      g.in(i * 0.38, 0.92, -0.2, i * 0.25, () => g.soft(0, 0, 0, 0.1, 0.5, 0.36, 0.05, 0, 1));
    }
    g.c(1);
    if (o.throw) g.in(0.08, 0.68, -0.14, [-0.3, 0.35, 0.1], () => { g.m('classes_velvet').c(o.throw); g.soft(0, 0, 0, 0.36, 0.34, 0.12, 0.06, 0.04, 2); g.c(1); });
  }, s);
}
export function footstool(g, col) {
  g.m(COAK); for (const i of [-1, 1]) for (const j of [-1, 1]) turned(g, i * 0.22, 0, j * 0.16, 0.2, 0.03, 'vase', 6);
  g.bb(0, 0.22, 0, 0.54, 0.06, 0.42, 0.01);
  g.m('velvet').c(col); g.soft(0, 0.31, 0, 0.56, 0.14, 0.44, 0.06, 0.03, 2); g.c(1);
}
export function roundTable(g, r = 0.5, h = 0.72, cloth) {
  g.m(COAK2); g.lathe([[0, h - 0.04], [r - 0.02, h - 0.04], [r, h - 0.02], [r - 0.01, h], [0, h]], { seg: 24 });
  g.m(COAK); turned(g, 0, 0.15, 0, h - 0.19, 0.06, 'vase', 10); tripod(g, 0, 0, 0, 0.25, r * 0.75, 0.03);
  if (cloth) { g.m('cloth').c(cloth); C.roundCloth(g, r, h, 0.3); g.c(1); }
}
/** Tall case clock, back at z=0. Returns nothing; pendulum is separate. */
export function longcase(R, x, z) {
  R.solid(x, z + 0.22, 0.6, 0.45, 2.4);
  R.geo((g) => g.in(x, 0, z, 0, () => {
    g.m('walnut'); g.bmm(-0.3, 0, 0, 0.3, 0.6, 0.4, 0.015); g.bmm(-0.22, 0.6, 0, 0.22, 1.75, 0.3, 0.01); g.bmm(-0.3, 1.75, 0, 0.3, 2.35, 0.4, 0.015);
    wrap(g, -0.3, 0.3, 0, 0.4, 2.33, 'cornice', 0.06, 0.1); wrap(g, -0.3, 0.3, 0, 0.4, 0.56, 'ovolo', 0.04, 0.06);
    g.prism(shift(archPts('round', 0.5, 0.25, 8), 0, 2.42), 0.3, 0.38);
    field(g, -0.2, 0.12, 0.2, 0.5, 0.4);
    g.m('black'); fz(g, -0.14, 0.8, 0.14, 1.6, 0.302);
    g.m(BRASS); for (const s of [-1, 1]) { turned(g, s * 0.26, 1.8, 0.42, 0.5, 0.02, 'col', 6); finial(g, s * 0.28, 2.43, 0.38, 0.16, 0.03); } finial(g, 0, 2.66, 0.34, 0.2, 0.035);
    frameRect(g, -0.14, 0.8, 0.14, 1.6, 0.3, 0.025, 0.015);
    discV(g, 0, 2.05, 0.402, 0.23, 24); g.m('parchment').c(1); discV(g, 0, 2.05, 0.405, 0.19, 24);
    g.m('classes_ink'); for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; stroke(g, [[Math.cos(a) * 0.15, 2.05 + Math.sin(a) * 0.15], [Math.cos(a) * 0.18, 2.05 + Math.sin(a) * 0.18]], 0.012, 0.408); }
    stroke(g, [[0, 2.05], [0.07, 2.12]], 0.016, 0.41); stroke(g, [[0, 2.05], [-0.03, 2.19]], 0.01, 0.41);
    g.m('classes_glass'); fz(g, -0.14, 0.8, 0.14, 1.6, 0.33);
  }));
  R.mover(x, 1.58, z + 0.315, 0, (g) => { g.m(BRASS); g.bx(-0.006, -0.6, -0.003, 0.006, 0, 0.003); cylV(g, 0, -0.62, -0.006, 0.07, 0.012, 14); }, (t) => ({ rz: Math.sin(t * PI) * 0.09 }), { key: 'cl_pend' });
}

/** Self-pouring tea service hovering over a table. */
export function teaService(R, x, y, z, o = {}) {
  const st = R.state('tea' + (o.id || ''), { k: 0 }), q = cue(R, x, y + 0.4, z), n = o.n || 3, rad = o.rad || 0.32;
  let tt = 0;
  const go = () => { st.k = 1; q.sound('clink', 0.6); q.sound('magic_chime', 0.35); q.burst('sparkle', [1, 0.8, 0.5], 0.5); };
  R.mover(x, y + 0.42, z, 0, (g) => g.in(0, -0.1, 0, 0, () => teapotG(g), 1.3), (t, dt) => {
    st.k = Math.max(0, st.k - dt * 0.2); tt += dt * (0.5 + st.k * 2.5);
    const pour = Math.max(0, Math.sin(t * 0.8)) ;
    return { y: Math.sin(t * 1.3) * 0.04 + st.k * 0.15, ry: -tt, rz: -0.45 * Math.pow(pour, 3) - st.k * 0.2 };
  }, { key: 'cl_teapot', state: st, use: go, useY: 0, r: 0.5, prompt: '让茶具起舞 Make the tea things dance' });
  R.mover(x, y + 0.25, z, 0, (g) => {
    for (let i = 0; i < n; i++) g.in(0, (i % 2) * 0.08, 0, (i / n) * TAU, () => g.in(rad, 0, 0, [0.15, i, 0.1], () => {
      g.m('porcelain'); g.lathe([[0, 0.004], [0.05, 0.004], [0.075, 0.016], [0.07, 0.018], [0, 0.01]], { seg: 12 });
      g.lathe([[0.022, 0.01], [0.04, 0.035], [0.048, 0.07], [0.044, 0.07], [0, 0.025]], { seg: 12, smooth: true });
      limb(g, [[0.045, 0.06, 0], [0.07, 0.055, 0], [0.065, 0.035, 0], [0.038, 0.03, 0]], 0.005, 0.005, 4, 2);
      g.m(GILT).torus(0, 0.07, 0, 0.047, 0.003, 12, 3); g.m('gloss').c(0.25, 0.1, 0.03).disc(0, 0.06, 0, 0.042, 10); g.c(1);
    }, 1.2));
  }, (t) => ({ ry: tt, y: Math.sin(t * 1.1 + 1) * 0.04 + st.k * 0.1 }), { key: `cl_cups${n}${rad}` });
  R.sprite('steam', x, y + 0.55, z, 0.08, 0.35, { i: 0.5, a: 0.25, always: true });
}

/** Chalk drawings for a charms lesson. */
export function charmChalk(g, r, w, h, z, kind = 0) {
  const x0 = -w / 2 + 0.15;
  // heading
  scribble(g, r, x0, x0 + w * 0.5, h - 0.22, 1, 0.2, z, 0.014); stroke(g, [[x0, h - 0.28], [x0 + w * 0.42, h - 0.27]], 0.01, z);
  scribble(g, r, x0, x0 + w * 0.4, h - 0.48, Math.floor((h - 0.6) / 0.13), 0.13, z, 0.008);
  const cx = w * 0.22, cy = h * 0.5, s = Math.min(h * 0.36, w * 0.2);
  const S = (p, k = 1) => stroke(g, p.map(([a, b]) => [cx + a * s, cy + b * s]), 0.014 * k, z);
  if (kind === 0) { // swish and flick
    S(smooth([[-1, 0.2], [-0.6, -0.25], [-0.1, -0.3], [0.3, 0.0], [0.55, 0.9]], 5), 1.6); S([[0.3, 0.75], [0.55, 0.92], [0.72, 0.65]], 1.6);
    g.in(cx + 0.1 * s, cy - 0.75 * s, 0, [0, 0, 0.3], () => { stroke(g, [[-0.5 * s, 0], [0.5 * s, 0.02]], 0.01, z); stroke(g, smooth([[-0.35 * s, 0], [0, 0.16 * s], [0.5 * s, 0.02], [0, -0.12 * s], [-0.35 * s, 0]], 3), 0.01, z); });
    for (let i = 0; i < 3; i++) S([[-0.9 + i * 0.25, -0.75], [-0.85 + i * 0.25, -0.55]], 0.8);
  } else if (kind === 1) {
    S(curve(50, (t) => [Math.cos(t * 13) * (0.1 + t * 0.8), Math.sin(t * 13) * (0.1 + t * 0.8)]), 1.2);
    for (let i = 0; i < 5; i++) { const a = i * 1.256; g.fill(starPts(4, 0.02, 0.06, 0, cx + Math.cos(a) * s * 1.1, cy + Math.sin(a) * s * 1.1), z); }
  } else {
    S(circ(0, 0, 0.9, 32)); S([[0, 0.9], [0.78, -0.45], [-0.78, -0.45], [0, 0.9]]); S([[0, -0.9], [0.78, 0.45], [-0.78, 0.45], [0, -0.9]], 0.8);
    for (let i = 0; i < 6; i++) { const a = HP + i * 1.047; glyph(g, cx + Math.cos(a) * s * 1.15, cy + Math.sin(a) * s * 1.15, 0.07, z, i + 20, 0.01); }
  }
}

/** Inlaid compass rose / practice circle on the floor. */
export function floorRose(g, x, z, R0, y = 0.006) {
  g.m('classes_inlayd'); g.disc(x, y, z, R0, 64);
  g.m('classes_inlay').c(0.8); g.disc(x, y + 0.002, z, R0 * 0.95, 64); g.c(1);
  g.m('classes_inlayd'); annulus(g, x, y + 0.004, z, R0 * 0.74, R0 * 0.78, 64);
  g.m('classes_cfloor').c(0.8); g.disc(x, y + 0.004, z, R0 * 0.74, 48); g.c(1);
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * TAU, L = i % 4 === 0 ? 0.72 : i % 2 === 0 ? 0.55 : 0.38, w = i % 2 ? 0.12 : 0.2, c = Math.cos(a), s = Math.sin(a);
    const tip = [x + c * R0 * L, z + s * R0 * L], b1 = [x + Math.cos(a - w) * R0 * 0.16, z + Math.sin(a - w) * R0 * 0.16], b2 = [x + Math.cos(a + w) * R0 * 0.16, z + Math.sin(a + w) * R0 * 0.16];
    const yy = y + 0.006 + (i % 4 === 0 ? 0.002 : i % 2 === 0 ? 0.001 : 0);
    g.m('classes_inlay'); g.hfill([[x, z], b1, tip], yy); g.m('classes_inlayd'); g.hfill([[x, z], tip, b2], yy);
  }
  g.m(BRASS).c(0.8); annulus(g, x, y + 0.01, z, R0 * 0.955, R0 * 0.97, 64); g.disc(x, y + 0.01, z, R0 * 0.07, 16);
  g.in(x, y + 0.007, z, [-HP, 0, 0], () => { for (let i = 0; i < 24; i++) { const a = (i / 24) * TAU; g.in(Math.cos(a) * R0 * 0.865, Math.sin(a) * R0 * 0.865, 0, [0, 0, a - HP], () => glyph(g, 0, 0, R0 * 0.045, 0, i + 40, R0 * 0.01)); } });
  g.c(1);
}

/** Wicker hamper heaped with banishing cushions. */
export function cushionHamper(R, x, z, yaw, key) {
  const r = R.sub(key);
  R.at(x, 0, z, yaw, () => {
    R.solid(0, 0, 1.3, 0.8, 0.7);
    R.geo((g) => { g.m('wicker'); g.soft(0, 0.3, 0, 1.3, 0.6, 0.8, 0.06, 0, 1); g.m('leather_brown'); g.bb(0, 0.58, 0, 1.33, 0.05, 0.83, 0.02); for (const s of [-1, 1]) g.bx(s * 0.4 - 0.03, 0, -0.41, s * 0.4 + 0.03, 0.6, 0.41); });
    for (let i = 0; i < 5; i++) R.prop('cl_cushion', -0.4 + (i % 3) * 0.4 + jit(r, 0.05), 0.56 + (i > 2 ? 0.14 : 0), (i % 2 ? 0.12 : -0.12), r() * 3, { tint: r.pick(CLOTHS), rot: [jit(r, 0.25), 0, jit(r, 0.25)] });
    R.movable('cl_cushion', 0.2, 0.86, 0, 0.5, { tint: r.pick(CLOTHS) });
  });
}

/** Small upright chamber organ / spinet for the choirmaster. Back at z=0. */
export function spinet(g) {
  g.m('walnut');
  g.bmm(-0.75, 0.62, 0, 0.75, 1.25, 0.4, 0.015); g.bmm(-0.75, 0.62, 0.4, 0.75, 0.74, 0.68, 0.012);
  for (const s of [-1, 1]) { g.bmm(s * 0.75 - 0.05, 0.62, 0.4, s * 0.75 + 0.05, 0.84, 0.7, 0.012); turned(g, s * 0.68, 0, 0.6, 0.62, 0.035, 'leg'); turned(g, s * 0.68, 0, 0.1, 0.62, 0.035, 'leg'); }
  wrap(g, -0.75, 0.75, 0, 0.4, 1.22, 'cornice', 0.05, 0.08); g.hrect(-0.8, 0, 0.8, 0.45, 1.3);
  g.m('classes_damask2'); fz(g, -0.6, 0.88, 0.6, 1.16, 0.402); g.m(GILT).c(0.8); frameRect(g, -0.6, 0.88, 0.6, 1.16, 0.4, 0.03, 0.02); g.c(1);
  g.m('porcelain').c(0.9); g.bx(-0.68, 0.74, 0.42, 0.68, 0.765, 0.64);
  g.m('ebony').c(1); for (let i = 0; i < 40; i++) { if ([2, 6].includes(i % 7)) continue; const x = -0.68 + (i + 1) * 0.034; g.bx(x - 0.008, 0.765, 0.42, x + 0.008, 0.78, 0.55, 'y'); }
  g.in(0, 0.86, 0.44, [-0.2, 0, 0], () => musicSheet(g, -0.25, 0, 0.25, 0.3, 0.01));
  g.m(BRASS); for (const s of [-0.05, 0.05]) g.bb(s, 0.06, 0.3, 0.03, 0.02, 0.14, 0.005);
}
