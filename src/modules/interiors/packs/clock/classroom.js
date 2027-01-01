// Astronomy classroom beneath the summit: a starry vault over a great working orrery.
import { TAU, clamp, lerp, curve, v3, smoothstep, opening, shift, wallShaft, column, candles, candle, candelabra, sconce, shelving, table, leg, bookRow, curtains, BOOK_COLS, flameAt } from '../../lib.js';
import { PI, HP, AMBER, MOON, wrap, pol, yawOut, yawIn, tpl, put, coreOf, winOutline, zAxis, xAxis, hoop, ringY, annulus, annulusY, discZ, stroke, strokeY, starZ, finial, gear, roman, brace, ease, hangLamp, lampLight } from './common.js';
import { CONST, constellation, starChart, glyph, moonPhase, PLANETS, planet, scopeTube, tripod, pier, greatScope, band, armillaryCage, armillaryStand, celestialGlobe, astrolabe, deskOrrery } from './astro.js';

const RAD = 10.3, SPRING = 4.62, CROWN = 5.38;
const domeY = (x, z) => { const t = Math.min(1, Math.hypot(x, z) / RAD); return SPRING + (CROWN - SPRING) * Math.sqrt(Math.max(0, 1 - t * t)) ; };
const D2R = PI / 180;

// ---------------------------------------------------------------- furniture templates
/** Two-seat charting desk, sitters on the -Z side facing +Z. */
function deskGeo(g) {
  g.m('walnut');
  g.in(0, 0.78, 0, [0.1, 0, 0], () => { g.bb(0, 0, 0, 1.7, 0.04, 0.62, 0.012); g.m('leather').c(0.05, 0.08, 0.2); g.hrect(-0.78, -0.25, 0.78, 0.25, 0.022); g.c(1).m('walnut'); g.bb(0, 0.035, -0.3, 1.7, 0.03, 0.025, 0.006); });
  g.bb(0, 0.83, 0.38, 1.74, 0.035, 0.16, 0.01);
  g.m('clock_brass_old').rod([-0.85, 0.93, 0.45], [0.85, 0.93, 0.45], 0.008, 0.008, 4);
  for (const x of [-0.85, 0, 0.85]) g.rod([x, 0.84, 0.45], [x, 0.93, 0.45], 0.008, 0.008, 4, false);
  g.m('walnut');
  g.bx(-0.8, 0.62, -0.2, 0.8, 0.74, 0.3, 'Y');
  for (const s of [-1, 1]) {
    g.in(s * 0.78, 0, 0.05, HP, () => g.prism([[-0.36, 0], [-0.2, 0], [-0.08, 0.12], [0.08, 0.12], [0.2, 0], [0.36, 0], [0.36, 0.05], [0.12, 0.2], [0.08, 0.45], [0.3, 0.72], [0.3, 0.76], [-0.4, 0.82], [-0.4, 0.76], [-0.1, 0.45], [-0.12, 0.2], [-0.36, 0.05]], -0.03, 0.03, { bevel: 0.008 }));
    g.m('clock_gilt'); g.in(s * 0.815, 0.36, 0.05, s * HP, () => starZ(g, 0, 0, 0.06, 0, 8, 0.45)); g.m('walnut');
  }
  g.bb(0, 0.3, 0.05, 1.56, 0.07, 0.04, 0.01);
  g.m('clock_brass'); for (const x of [-0.42, 0.42]) g.ball(x, 0.68, -0.21, 0.018, 6);
}
function chairGeo(g) {
  g.m('walnut');
  g.bcyl(0, 0.42, 0, 0.21, 0.04, 0.012, 14, true);
  for (let i = 0; i < 4; i++) { const a = PI / 4 + i * HP, c = Math.cos(a), s = Math.sin(a); g.rod([c * 0.22, 0, s * 0.22], [c * 0.14, 0.43, s * 0.14], 0.016, 0.024, 6, false); }
  g.torus(0, 0.18, 0, 0.185, 0.01, 12, 3);
  for (const s of [-1, 1]) g.rod([s * 0.13, 0.44, -0.15], [s * 0.17, 0.9, -0.2], 0.017, 0.015, 6);
  for (const x of [-0.07, 0.07]) g.rod([x, 0.45, -0.19], [x, 0.8, -0.235], 0.01, 0.01, 5, false);
  g.sweep(curve(6, (t) => { const a = lerp(-0.95, 0.95, t); return [Math.sin(a) * 0.22, 0.84, -Math.cos(a) * 0.25]; }), [[-0.014, -0.07], [0.014, -0.07], [0.014, 0.07], [-0.014, 0.07]], { closed: true, caps: true });
  g.m('velvet_blue').c(1); g.lathe([[0.19, 0.46], [0.2, 0.48], [0.17, 0.5], [0, 0.505]], { seg: 14, smooth: true });
  g.m('clock_gilt'); g.in(0, 0.84, -0.233, 0, () => starZ(g, 0, 0, 0.035, 0, 4, 0.4));
}
export function registerClass(K) {
  K.def('clock_desk', deskGeo, { size: [1.74, 0.93, 0.8], solid: { w: 1.7, d: 0.7, h: 0.82, z: 0.08 } });
  K.def('clock_easel', (g) => {
    g.m('walnut'); for (const s of [-1, 1]) g.bar([s * 0.42, 0, 0.2], [s * 0.05, 2.0, -0.08], 0.045); g.bar([0, 0, -0.55], [0, 1.8, -0.08], 0.04); g.bb(0, 0.85, 0.13, 1.0, 0.04, 0.1);
    g.in(0, 1.37, 0.08, [-0.14, 0, 0], () => { g.m('walnut').bb(0, 0, 0, 1.0, 1.0, 0.03, 0.008); g.m('clock_navy').vrect(-0.47, -0.47, 0.47, 0.47, 0.017); starChart(g, 0.44, 8, 'night', 0.02); });
  }, { size: [1, 2, 0.8], solid: { r: 0.4, h: 1.8 } });
  K.def('clock_chair', chairGeo, { size: [0.45, 0.9, 0.45], seat: { kind: 'chair', h: 0.48 }, kind: 'seat' });
}

/** Curved run helper: calls fn for n segments along an arc. */
function arcRun(a0, a1, r, step, fn) { const n = Math.max(1, Math.round(((a1 - a0) * r) / step)); for (let i = 0; i < n; i++) { const a = lerp(a0, a1, (i + 0.5) / n); fn(a, ((a1 - a0) * r) / n, i, n); } }

function build(R) {
  const core = coreOf(R), rnd = R.sub('astro');
  const coreA = Math.atan2(core.z, core.x);
  const wins = R.windows.map((w) => ({ w, a: Math.atan2(w.z, w.x) })).sort((p, q) => p.a - q.a);
  const nW = wins.length || 10, wstep = TAU / nW, wa0 = wins[0]?.a ?? 18 * D2R;
  // gaps between windows, indexed from the one nearest the stair
  let g0 = 0; const gapRaw = (k) => wa0 + (k + 0.5) * wstep;
  for (let k = 0; k < nW; k++) if (Math.abs(wrap(gapRaw(k) - coreA)) < Math.abs(wrap(gapRaw(g0) - coreA))) g0 = k;
  const gapA = (k) => gapRaw(g0 + k), winA = (k) => wa0 + (g0 + k) * wstep; // win k lies just before gap k
  const gapW = wstep * RAD - 1.9;
  const chord = (w) => RAD - Math.sqrt(RAD * RAD - (w / 2) ** 2);
  const onGap = (k, w, fn, extra = 0.02) => { const f = R.ring(gapA(k), chord(w) + extra); R.at(f.x, 0, f.z, f.yaw, fn); };

  const st = R.state('orrery', { ph: 0, boost: 0, last: null, spin: 1 });
  const tick = (t) => { if (st.last === null || t < st.last || t - st.last > 5) { if (st.last === null) st.ph = t; st.last = t; } const dt = t - st.last; st.last = t; st.boost = Math.max(0, st.boost - dt * 0.12); st.ph += dt * (1 + st.boost * 9); return st.ph; };
  const spinY = (k, ph = 0) => { const o = { ry: 0 }; return (t) => { o.ry = ph + tick(t) * k; return o; }; };

  // ================================================================ vault of stars
  const holeR = core.R + 0.12;
  const inHole = (x, z, m = 0) => Math.hypot(x - core.x, z - core.z) < holeR + m;
  R.geo((g, r) => {
    const NA = 120, NR = 30;
    const P = (i, j) => { const a = (i / NA) * TAU, rr = (RAD + 0.05) * Math.sin((j / NR) * HP); const x = Math.cos(a) * rr, z = Math.sin(a) * rr; return [x, domeY(x, z), z]; };
    g.m('clock_sky');
    const base = g.vcount;
    for (let j = 0; j <= NR; j++) for (let i = 0; i <= NA; i++) {
      const p = P(i, j), off = p[0] * 0.6 + p[2] * 0.8, band = Math.exp(-(off * off) / 5), edge = 1 - 0.5 * smoothstep(7, 10.3, Math.hypot(p[0], p[2]));
      const k = (0.3 + 0.7 * band) * edge;
      g.c(k * (0.75 + 0.25 * band), k * 0.85, k);
      g.vertex(p[0], p[1], p[2], -p[0] * 0.02, -1, -p[2] * 0.02, p[0] * 1.0, p[2] * 1.0);
    }
    g.c(1);
    for (let j = 0; j < NR; j++) for (let i = 0; i < NA; i++) {
      const c = [P(i, j), P(i + 1, j), P(i + 1, j + 1), P(i, j + 1)];
      if (c.some((p) => inHole(p[0], p[2], -0.05))) continue;
      const a = base + j * (NA + 1) + i; g.quadIdx(a, a + NA + 1, a + NA + 2, a + 1);
    }
    // moulded collar following the vault around the stairwell
    const ring = (rr, d) => (u) => { const a = u * TAU; let x = core.x + Math.cos(a) * rr, z = core.z + Math.sin(a) * rr; const q = Math.hypot(x, z); if (q > RAD) { x *= RAD / q; z *= RAD / q; } return [x, domeY(x, z) - d, z]; };
    const bandS = (r0, d0, r1, d1) => { const A0 = ring(r0, d0), A1 = ring(r1, d1); g.surf(64, 1, (u, v) => (v ? A1(u) : A0(u)), { facing: [0, -1, 0], wrap: true }); };
    g.m('walnut');
    bandS(holeR - 0.03, 0.16, holeR + 0.1, 0.18); bandS(holeR + 0.1, 0.18, holeR + 0.16, 0.08); bandS(holeR + 0.16, 0.08, holeR + 0.5, 0.05); bandS(holeR + 0.5, 0.05, holeR + 0.56, -0.02);
    g.m('clock_gilt').c(0.7); bandS(holeR + 0.3, 0.075, holeR + 0.36, 0.07); g.c(1);
    g.m('walnut');
    { const A0 = ring(holeR - 0.03, 0.16); g.surf(64, 1, (u, v) => { const p = A0(u); return v ? [p[0], 6.0, p[2]] : p; }, { toward: [core.x, 5.2, core.z], wrap: true }); }

    // gilded meridians and parallels
    const onDome = (x, z, d = 0.03) => [x, domeY(x, z) - d, z];
    const line = (pts, w, mat = 'clock_gilt', k = 0.7) => {
      g.m(mat).c(k);
      for (let i = 0; i < pts.length - 1; i++) {
        const a = pts[i], b = pts[i + 1]; if (inHole(a[0], a[1], 0.55) || inHole(b[0], b[1], 0.55)) continue;
        const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1, nx = (-dz / l) * w / 2, nz = (dx / l) * w / 2;
        g.face(onDome(a[0] - nx, a[1] - nz), onDome(b[0] - nx, b[1] - nz), onDome(b[0] + nx, b[1] + nz), onDome(a[0] + nx, a[1] + nz), [0, -1, 0]);
      }
      g.c(1);
    };
    const circ = (cx, cz, rr, n = 72) => curve(n, (t) => [cx + Math.cos(t * TAU) * rr, cz + Math.sin(t * TAU) * rr]);
    for (const rr of [1.3, 3.4, 6.3, 8.9, 9.5]) line(circ(0, 0, rr), rr > 8 ? 0.06 : 0.025, 'clock_gilt', 0.6);
    line(circ(1.6, -1.2, 6.6, 96), 0.06, 'clock_gilt', 0.75); line(circ(1.6, -1.2, 6.1, 96), 0.025, 'clock_gilt', 0.6);
    for (let i = 0; i < 60; i++) { const a = (i / 60) * TAU, c = Math.cos(a), s = Math.sin(a), l = i % 5 ? 0.15 : 0.5; line([[1.6 + c * 6.6, -1.2 + s * 6.6], [1.6 + c * (6.6 - l), -1.2 + s * (6.6 - l)]], 0.02, 'clock_gilt', 0.6); }
    for (let i = 0; i < 10; i++) { const a = wa0 + i * wstep; line(curve(12, (t) => { const rr = lerp(1.3, 8.9, t); return [Math.cos(a) * rr, Math.sin(a) * rr]; }), 0.018, 'clock_gilt', 0.45); }
    for (let i = 0; i < 120; i++) { const a = (i / 120) * TAU, l = i % 10 ? 0.25 : 0.6; line([[Math.cos(a) * 8.9, Math.sin(a) * 8.9], [Math.cos(a) * (8.9 + l), Math.sin(a) * (8.9 + l)]], 0.03); }
    // moulded ribs over each gap
    g.m('walnut');
    for (let k = 0; k < nW; k++) {
      const a = gapA(k); let e = RAD; for (let t = 1.2; t < RAD; t += 0.2) if (inHole(Math.cos(a) * t, Math.sin(a) * t, 0.5)) { e = t; break; }
      if (e > 2) g.rib(curve(14, (t) => { const rr = lerp(1.25, e, t); return onDome(Math.cos(a) * rr, Math.sin(a) * rr, -0.02); }), 0.12, 0.1, 'ribS');
    }
    // constellations
    const starAt = (x, z, s, c, i, n) => { if (inHole(x, z, 0.7)) return; g.m('clock_star').c(c); g.in(x, domeY(x, z) - 0.05, z, [HP, 0, 0], () => starZ(g, 0, 0, s, 0, n || (i % 3 ? 4 : 6), 0.28, i)); };
    // one constellation in each gore between ribs, alternating inner and outer fields
    for (let i = 0; i < 20; i++) {
      const k = i % 10, outer = i >= 10, a = winA(k) + (outer ? 0.08 : -0.06), rr = outer ? 7.6 : 4.85, cx = Math.cos(a) * rr, cz = Math.sin(a) * rr;
      const C = CONST[(i * 4 + (outer ? 1 : 0)) % CONST.length], sz = outer ? 1.9 : 1.6, rot = r() * 6;
      if (inHole(cx, cz, 1.6) || (outer && k % 2)) continue;
      const pts = C.s.map(([u, v]) => { u = (u - 0.5) * sz; v = (v - 0.5) * sz; return [cx + u * Math.cos(rot) - v * Math.sin(rot), cz + u * Math.sin(rot) + v * Math.cos(rot)]; });
      for (const [p, q] of C.l) line([pts[p], [lerp(pts[p][0], pts[q][0], 0.5), lerp(pts[p][1], pts[q][1], 0.5)], pts[q]], 0.018, 'clock_dim', [0.8, 0.65, 0.4]);
      pts.forEach((p, j) => starAt(p[0], p[1], 0.09 + ((j * 5 + i) % 4) * 0.035, j % 4 === 0 ? [1, 0.62, 0.35] : j % 4 === 1 ? [0.6, 0.75, 1] : [1, 0.92, 0.8], j, 4));
    }
    for (let i = 0; i < 160; i++) {
      // a loose milky way band plus scatter
      let x, z; if (i < 100) { const t = (r() * 2 - 1) * 10, o = r.gauss() * 1.2; x = t * 0.8 + o * 0.6; z = -t * 0.6 + o * 0.8; } else { const a = r() * TAU, rr = Math.sqrt(r()) * 9.8; x = Math.cos(a) * rr; z = Math.sin(a) * rr; }
      if (Math.hypot(x, z) > 9.9 || Math.hypot(x, z) < 1.4) continue;
      const k = 0.3 + r() * 0.5; starAt(x, z, 0.03 + r() * r() * 0.06, [k, k * 0.92, Math.min(1, k * (0.8 + r() * 0.3))], i);
    }
    g.c(1);
    // crown boss: a gilded sun
    g.m('walnut').lathe([[0, CROWN - 0.12], [1.2, CROWN - 0.12], [1.35, CROWN - 0.05], [1.35, CROWN + 0.05]], { seg: 40 });
    g.in(0, CROWN - 0.125, 0, [HP, 0, 0], () => { g.m('clock_navy'); discZ(g, 0, 0, 0.002, 1.15, 40); g.m('clock_brass_old').c(0.8); starZ(g, 0, 0, 1.1, 0.006, 16, 0.42); g.m('clock_gilt').c(0.8); starZ(g, 0, 0, 0.8, 0.01, 16, 0.5, 0.2); g.c(0.8); annulus(g, 1.12, 1.2, 0.004, 40); });
    g.m('clock_polished').c(0.8).lathe([[0, CROWN - 0.36], [0.12, CROWN - 0.33], [0.26, CROWN - 0.23], [0.34, CROWN - 0.13]], { seg: 24, smooth: true }); g.c(1);

    // zodiac frieze and cornice
    g.m('clock_navy'); g.lathe([[RAD - 0.03, 4.3], [RAD - 0.03, SPRING + 0.02]], { seg: 96, inward: true });
    g.m('trim'); g.lathe([[RAD + 0.02, SPRING - 0.06], [RAD - 0.12, SPRING - 0.02], [RAD - 0.2, SPRING + 0.04], [RAD - 0.22, SPRING + 0.1], [RAD - 0.1, SPRING + 0.14]], { seg: 96 });
    g.lathe([[RAD + 0.02, 4.24], [RAD - 0.08, 4.27], [RAD - 0.1, 4.31], [RAD + 0.02, 4.34]], { seg: 96 });
    for (let i = 0; i < 90; i++) { const a = (i / 90) * TAU; g.in(Math.cos(a) * (RAD - 0.05), 4.46, Math.sin(a) * (RAD - 0.05), yawIn(a), () => { g.m('clock_gilt').c(0.85); if (i % 3 === 0) glyph(g, i, 0.16, 0.018); else starZ(g, 0, 0, i % 3 === 1 ? 0.07 : 0.04, 0, 4, 0.35); }); }
    g.c(1);
    // wainscot following the curve
    g.m('panel_dark'); g.lathe([[RAD - 0.06, 0], [RAD - 0.06, 1.15]], { seg: 96, inward: true });
    g.m('walnut'); g.lathe([[RAD - 0.04, 1.12], [RAD - 0.13, 1.15], [RAD - 0.14, 1.2], [RAD - 0.1, 1.24], [RAD + 0.02, 1.25]], { seg: 96 });
    g.lathe([[RAD - 0.12, 0], [RAD - 0.12, 0.16], [RAD - 0.05, 0.2]], { seg: 96 });
  });

  // ================================================================ floor inlay
  const OX = 0, OZ = 0;
  R.geo((g) => {
    g.m('marble_dark').disc(OX, 0.008, OZ, 3.3, 64);
    g.m('clock_brass');
    for (const [a, b] of [[3.22, 3.34], [2.7, 2.74], [2.62, 2.64]]) annulusY(g, a, b, 0.014, 72);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU; strokeY(g, Math.cos(a) * 2.74, Math.sin(a) * 2.74, Math.cos(a) * 3.22, Math.sin(a) * 3.22, 0.03, 0.014);
      const m = a + TAU / 24; g.in(Math.cos(m) * 2.98, 0.014, Math.sin(m) * 2.98, [-HP, yawIn(m), 0], () => { g.m('clock_gilt').c(0.8); glyph(g, i * 3 + 1, 0.3, 0.03); });
      g.m('clock_brass');
    }
    for (let i = 0; i < 72; i++) { const a = (i / 72) * TAU; strokeY(g, Math.cos(a) * 3.4, Math.sin(a) * 3.4, Math.cos(a) * (i % 6 ? 3.5 : 3.7), Math.sin(a) * (i % 6 ? 3.5 : 3.7), 0.025, 0.012); }
    // compass rays reaching out across the boards
    g.m('clock_brass_old');
    for (let k = 0; k < nW; k++) { const a = winA(k); let e = 9.6; for (let t = 3.8; t < 9.6; t += 0.3) if (core.d(Math.cos(a) * t, Math.sin(a) * t) < 0.4) { e = t - 0.3; break; } if (e > 4.2) strokeY(g, Math.cos(a) * 3.8, Math.sin(a) * 3.8, Math.cos(a) * e, Math.sin(a) * e, 0.04, 0.01); }
  });

  // ================================================================ great orrery
  {
    const top = 1.0, sunY = 2.25, maxR = 2.15;
    // forced: the original nav node sits under the pedestal and is moved aside below
    R.post(OX, OZ, 2.4, 1.3, { walk: false, shadow: false, force: true }); // keeps walkers out from under the arms
    R.geo((g) => {
      // lapis floor under the orbits, inlaid with their circles
      g.m('clock_lapis').disc(0, 0.016, 0, 2.6, 48);
      g.m('clock_gilt').c(0.7);
      for (let i = 0; i < 8; i++) { const rr = 0.62 + i * 0.215; if (rr > 1.3) annulusY(g, rr, rr + 0.018, 0.02, 64); }
      for (let i = 0; i < 24; i++) { const a = (i / 24) * TAU; strokeY(g, Math.cos(a) * 1.35, Math.sin(a) * 1.35, Math.cos(a) * 2.28, Math.sin(a) * 2.28, 0.01, 0.02); }
      g.c(1);
      // low brass kerb
      g.m('walnut'); ringY(g, 2.3, 2.42, 0, 0.12, 64, { bev: 0.02 });
      // pedestal
      g.m('marble_dark').lathe([[1.3, 0], [1.3, 0.12], [1.2, 0.16], [1.2, 0.26], [1.05, 0.3], [0, 0.3]], { seg: 12, flat: true });
      g.m('walnut').lathe([[0.95, 0.3], [0.95, 0.36], [0.7, 0.45], [0.55, 0.6], [0.6, 0.8], [0.9, 0.9], [1.0, 0.94], [1.0, top], [0, top]], { seg: 12, flat: true });
      g.m('clock_brass'); ringY(g, 0.98, 1.04, top - 0.07, top + 0.01, 48, { bev: 0.01 });
      for (let i = 0; i < 12; i++) { const a = ((i + 0.5) / 12) * TAU; g.in(Math.cos(a) * 0.585, 0.68, -Math.sin(a) * 0.585, yawOut(-a), () => starZ(g, 0, 0, 0.07, 0.01, 8, 0.4)); }
      // horizon ring on scrolled brackets
      g.m('walnut'); ringY(g, maxR + 0.12, maxR + 0.3, 1.25, 1.31, 72, { bev: 0.015 });
      g.m('clock_brass_old').c(0.9); annulusY(g, maxR + 0.15, maxR + 0.27, 1.312, 72); g.c(1).m('clock_ink');
      for (let i = 0; i < 120; i++) { const a = (i / 120) * TAU, l = i % 10 ? 0.04 : 0.12; strokeY(g, Math.cos(a) * (maxR + 0.15), Math.sin(a) * (maxR + 0.15), Math.cos(a) * (maxR + 0.15 + l), Math.sin(a) * (maxR + 0.15 + l), 0.012, 1.315); }
      for (let i = 0; i < 6; i++) g.in(0, 0, 0, (i / 6) * TAU, () => {
        g.m('clock_brass'); g.tube(curve(10, (t) => [lerp(0.9, maxR + 0.2, t), lerp(0.95, 1.26, t) - Math.sin(t * PI) * 0.35, 0]), 0.025, { seg: 6 });
        g.lathe([[0.07, 0], [0.07, 0.05], [0.03, 0.12], [0.025, 0.6], [0.045, 0.7], [0.025, 0.8], [0.03, 1.2], [0.06, 1.25]], { x: maxR + 0.21, seg: 8 });
      });
      // meridian arch
      g.in(0, 1.3, 0, yawIn(coreA) + 0.75, () => { g.m('clock_brass'); hoop(g, maxR + 0.18, maxR + 0.26, -0.04, 0.04, 48, 0.01, PI, 0); g.m('clock_gilt'); finial(g, 0, maxR + 0.25, 0, 0.14, 10); });
      // central column
      g.m('clock_brass').lathe([[0.3, top], [0.3, top + 0.06], [0.16, top + 0.14], [0.1, top + 0.3], [0.06, sunY - 0.2], [0.12, sunY - 0.3], [0, sunY - 0.28]], { seg: 16 });
      // sun
      g.m('clock_sun').c(0.9, 0.36, 0.07).ball(0, sunY, 0, 0.27, 24); g.c(1);
      g.m('clock_gilt'); for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU; g.rod([Math.cos(a) * 0.12, sunY - 0.3, Math.sin(a) * 0.12], [Math.cos(a) * (i % 2 ? 0.3 : 0.4), sunY - 0.36, Math.sin(a) * (i % 2 ? 0.3 : 0.4)], 0.02, 0.002, 4, false); }
    });
    PLANETS.forEach((P, i) => {
      const rr = 0.62 + i * 0.215, ay = top + 0.75 - i * 0.065, pr = 0.05 + P.r * 0.07, speed = 0.5 / Math.pow(1 + i * 0.75, 1.3);
      R.mover(OX, 0, OZ, 0, (g) => {
        g.m('clock_brass'); g.cyl(0, ay - 0.025, 0, 0.1 + i * 0.012, 0.1 + i * 0.012, 0.05, 12, 3);
        g.bar([0.08, ay, 0], [rr, ay, 0], 0.018, 0.03, 0.004);
        g.cyl(rr, ay, 0, 0.01, 0.008, sunY - ay - pr * 0.8, 5, 0);
        g.ball(-0.25, ay, 0, 0.03, 6); g.rod([0, ay, 0], [-0.25, ay, 0], 0.01, 0.01, 4, false);
        planet(g, P, rr, sunY, 0, pr, 'clock_planet', 0.9);
        if (P.moon) { g.m('clock_brass').rod([rr, sunY - pr - 0.03, 0], [rr, sunY - pr - 0.03, 0.16], 0.005, 0.005, 3, false); g.rod([rr, sunY - pr - 0.03, 0.16], [rr, sunY, 0.16], 0.005, 0.005, 3, false); planet(g, { c: [0.8, 0.8, 0.78] }, rr, sunY, 0.16, 0.03); }
      }, spinY(speed, i * 2.4 + 0.5));
    });
    // gearwork visible on the pedestal top
    [[0.45, 0.3, 30, 1], [-0.4, -0.35, 24, -1.25], [-0.45, 0.4, 20, 1.5]].forEach(([x, z, n, k]) => R.mover(x, top + 0.04, z, 0, (g) => g.in(0, 0, 0, [-HP, 0, 0], () => gear(g, n, 0.022, 0.04, { mat: 'clock_brass_old', cheap: true })), spinY(k * 0.6)));
    R.sprite('halo', 0, sunY, 0, 0.9, 1, { i: 0.3, color: [1, 0.55, 0.2], always: true });
    const L = R.light(0, sunY + 0.7, 0, { i: 22, r: 10, color: [1, 0.66, 0.36], mode: 'always', flicker: 0.02, size: 0.5 });
    R.update(() => { L.i = 22 + st.boost * 14; });
    const up = pol(coreA, 2.45, 1.3);
    R.use(up[0], up[1], up[2], '转动太阳系仪 Spin the orrery', (c, s, W) => {
      st.boost = 1; const ctx = W.ctx; if (!ctx) return; const p = R.toWorld(0, sunY, 0);
      ctx.events.emit('audio:play', { name: 'magic_chime', position: p, volume: 0.6 });
      ctx.particles?.emit({ position: p, count: 80, radius: 1.5, speed: 0.6, velocity: [0, 0.5, 0], life: 2.5, size: 0.03, sizeEnd: 0, color: [1, 0.85, 0.55], intensity: 3, shape: 'spark', drag: 1 });
    }, { id: 'orrery', r: 1.2 });
  }

  // ================================================================ seating: arcs around the orrery
  // The teaching station sits in the wedge opposite-left of the entrance; desks fill the remaining arc.
  const teachK = 5; // gap opposite the stair
  const teachA = gapA(teachK);
  const rows = [{ r: 4.6, n: 0 }, { r: 7.0, n: 0 }];
  let seats = 0;
  const deskAt = (a, r, i) => {
    const x = Math.cos(a) * r, z = Math.sin(a) * r, yaw = yawIn(a) + (rnd() - 0.5) * 0.04;
    R.at(x, 0, z, yaw, () => {
      R.prop('clock_desk', 0, 0, 0, 0);
      for (const s of [-0.42, 0.42]) {
        R.prop('clock_chair', s + (rnd() - 0.5) * 0.08, 0, -0.62 - rnd() * 0.12, (rnd() - 0.5) * 0.35);
        seats++;
        const q = rnd();
        if (q < 0.75) R.prop('clock_chart' + ((i + (s > 0 ? 1 : 0)) % 3), s, 0.805, -0.02, 0, { rot: [0.1, (rnd() - 0.5) * 0.4, 0] });
        else R.prop('book_open', s, 0.805, -0.02, (rnd() - 0.5) * 0.4, { rot: [0.1, 0, 0] });
        if (rnd() < 0.5) R.prop('inkwell', s + 0.3, 0.848, 0.38, rnd() * 6);
        else if (rnd() < 0.5) R.prop('scroll', s + 0.1, 0.848, 0.38, 0.1);
      }
      if (i % 3 === 0) { R.prop('clock_hoodlamp', 0, 0.848, 0.38, 0); R.sprite('halo', 0, 1.08, 0.38, 0.3, 1, { i: 0.25, color: [1, 0.5, 0.25] }); }
      else if (i % 3 === 1) R.prop('books', 0.72, 0.848, 0.38, 1.4, { s: 0.6 });
      else R.prop('clock_armillary', 0.0, 0.848, 0.38, rnd() * 6, { s: 0.55 });
      if (i % 4 === 1) R.movable('book', -0.7, 0.848, 0.38, 1.5, { tint: rnd.pick(BOOK_COLS), s: 0.8 });
    });
  };
  // arcs: leave the entrance sector and a central aisle toward the teaching wall open? The teacher works beside the orrery.
  let di = 0;
  const place = (r, from, to, count) => { for (let i = 0; i < count; i++) deskAt(lerp(from, to, count === 1 ? 0.5 : i / (count - 1)), r, di++); };
  // angles relative to the stair direction
  const A = (deg) => coreA + deg * D2R;
  place(rows[0].r, A(58), A(160), 4); place(rows[0].r, A(200), A(302), 4);
  place(rows[1].r, A(80), A(132), 3); place(rows[1].r, A(228), A(280), 3);

  // ================================================================ teaching station (opposite the stair)
  onGap(teachK, 4.2, () => {
    // great planisphere in a carved surround, flanked by chalk boards
    R.solid(0, 0.25, 4.3, 0.5, 3.5);
    R.geo((g) => {
      g.m('walnut');
      g.bmm(-2.15, 0, -0.3, 2.15, 0.95, 0.5, 0.02, { skip: 'y' }); g.bmm(-2.22, 0.95, -0.3, 2.22, 1.02, 0.58, 0.02);
      for (let i = 0; i < 5; i++) { const x = -1.68 + i * 0.84; g.bb(x, 0.5, 0.51, 0.72, 0.66, 0.03, 0.012); g.m('clock_navy_wood').bb(x, 0.5, 0.525, 0.56, 0.5, 0.02, 0.008); g.m('clock_gilt'); g.in(x, 0.5, 0.537, 0, () => starZ(g, 0, 0, 0.12, 0, 8, 0.4)); g.m('walnut'); }
      g.bmm(-2.15, 1.0, -0.3, 2.15, 4.05, 0.12, 0.02);
      g.mould(-2.25, 2.25, 4.0, 'cornice', 0.2, 0.22, 0.1); g.bx(-2.25, 4.0, -0.3, 2.25, 4.22, 0.12, 'y');
      for (const s of [-1, 1]) { g.m('walnut'); column(g, s * 2.05, 1.02, 0.2, 0.07, 3.0, { seg: 10, leaves: false }); g.m('clock_gilt'); finial(g, s * 2.05, 4.22, 0.15, 0.1); }
      g.m('clock_navy').vrect(-1.95, 1.1, 1.95, 3.95, 0.125);
      g.in(0, 2.52, 0.13, 0, () => {
        g.m('clock_brass'); hoop(g, 1.36, 1.46, 0, 0.1, 64, 0.02);
        g.m('clock_gilt').c(0.8); for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { starZ(g, sx * 1.6, sy * 1.08, 0.2, 0.005, 8, 0.35); g.in(sx * 1.6, sy * 1.08, 0, 0, () => annulus(g, 0.24, 0.26, 0.005, 24)); }
        for (const s of [-1, 1]) for (let i = 0; i < 3; i++) moonPhase(g, s * 1.68, -0.45 + i * 0.45, 0.13, s < 0 ? 0.12 + i * 0.13 : 0.62 + i * 0.13, 0.005, 'clock_gilt', 'black');
        g.c(1);
      });
    });
    const o = { rz: 0 };
    R.mover(0, 2.52, 0.16, 0, (g) => { starChart(g, 1.34, 4, 'night'); g.m('clock_gilt'); zAxis(g, 0, 0, 0, () => g.lathe([[0.08, 0], [0.06, 0.05], [0, 0.08]], { seg: 12 })); }, (t) => { o.rz = -tick(t) * 0.02; return o; });
    R.prop('clock_orrery', -1.5, 1.02, 0.36, 0.3, { s: 0.8 });
    R.prop('clock_armillary', 1.55, 1.02, 0.36, 1, { s: 0.9 });
    R.prop('hourglass', 0.9, 1.02, 0.4); R.breakable('flask', -0.85, 1.02, 0.4, 0, { tint: [0.2, 0.3, 0.7] });
    candelabra(R, 0.0, 1.02, 0.42, 0, { light: 8, r: 9 });
    R.light(0, 3.2, 2.2, { i: 8, r: 6, color: [1, 0.75, 0.5], flicker: 0.03 });
  });
  // teacher's desk and lectern in front
  {
    const p = pol(teachA, 7.3);
    R.at(p[0], 0, p[2], yawIn(teachA), () => {
      R.rug(0, 0.2, 4.2, 3.0, 0, [0.45, 0.55, 0.9]);
      R.solid(-0.5, 0.3, 2.2, 1.0, 0.82);
      R.geo((g) => {
        g.m('mahogany'); g.bb(-0.5, 0.79, 0.3, 2.3, 0.06, 1.05, 0.02);
        for (const s of [-1, 1]) { g.blk(-0.5 + s * 0.8, 0, 0.3, 0.55, 0.76, 0.95, 0.015); for (let j = 0; j < 3; j++) { g.m('mahogany').bb(-0.5 + s * 0.8, 0.16 + j * 0.23, -0.18, 0.46, 0.19, 0.02, 0.008); g.m('clock_brass').ball(-0.5 + s * 0.8, 0.16 + j * 0.23, -0.2, 0.02, 6); } g.m('mahogany'); }
        g.bmm(-1.05, 0.15, 0.72, 0.05, 0.76, 0.77, 0.01);
        g.m('clock_navy_wood').bb(-0.5, 0.45, 0.78, 0.9, 0.45, 0.02, 0.01);
        g.in(-0.5, 0.45, 0.795, 0, () => { g.m('clock_gilt'); starZ(g, 0, 0, 0.18, 0, 12, 0.45); annulus(g, 0.2, 0.215, 0, 24); });
        g.m('leather').c(0.12, 0.16, 0.35).bx(-1.2, 0.82, 0.0, 0.2, 0.824, 0.6, 'y'); g.c(1);
        g.in(-1.35, 0.82, 0.55, 0.4, () => deskOrrery(g, 0.9));
      });
      R.prop('chair_tall', -0.5, 0, -0.6, 0, { tint: [0.1, 0.14, 0.4], seatOpts: { teacher: true } });
      R.prop('book_open', -0.5, 0.824, 0.2, PI + 0.1); R.prop('clock_chart2', 0.0, 0.826, 0.35, 0.3);
      R.prop('inkwell', -0.1, 0.82, 0.0); R.prop('books', 0.35, 0.82, 0.6, 0.5);
      candles(R, 0.4, 0.82, 0.15, { light: 5, r: 7 });
      R.movable('tome', -1.0, 0.824, 0.1, 0.3, { tint: [0.1, 0.13, 0.35] });
      R.breakable('vase', -0.9, 0.82, 0.68, 0, { s: 0.6, tint: [0.2, 0.28, 0.6] });
      // lectern
      R.prop('lectern', 1.6, 0, 0.9, PI);
      R.spawn(1.6, 0.25, 0, { teacher: true });
      R.prop('clock_globe', -2.6, 0, 0.6, 0.5);
    });
  }

  // ================================================================ wall bays
  const chartBay = (k, seed) => onGap(k, 3.6, () => {
    // hanging star charts over a low map chest
    R.solid(0, 0.35, 3.0, 0.7, 0.95);
    R.geo((g) => {
      g.m('walnut'); g.blk(0, 0, 0.35, 3.0, 0.9, 0.7, 0.015, { skip: 'y' }); g.blk(0, 0.9, 0.36, 3.08, 0.05, 0.76, 0.015);
      for (let i = 0; i < 3; i++) for (let j = 0; j < 5; j++) { const x = -1 + i, y = 0.14 + j * 0.16; g.m('walnut').jit(0.15); g.bb(x, y, 0.705, 0.94, 0.14, 0.02, 0.006); g.c(1).m('clock_brass').bx(x - 0.08, y - 0.012, 0.71, x + 0.08, y + 0.012, 0.73); }
      // big hanging chart
      const hang = (x, y, w, h, s, style) => {
        g.m('walnut'); for (const yy of [y, y + h]) g.rod([x - w / 2 - 0.08, yy, 0.12], [x + w / 2 + 0.08, yy, 0.12], 0.03, 0.03, 8);
        g.m('clock_brass'); for (const sx of [-1, 1]) g.ball(x + sx * (w / 2 + 0.1), y, 0.12, 0.04, 6);
        g.m('clock_rope').tube([[x - w * 0.3, y + h, 0.12], [x, y + h + 0.3, 0.05], [x + w * 0.3, y + h, 0.12]], 0.008, { seg: 3 });
        g.m(style === 'night' ? 'clock_navy' : 'parchment'); if (style !== 'night') g.c(0.8, 0.75, 0.68); g.vrect(x - w / 2, y, x + w / 2, y + h, 0.115); g.c(1);
        g.in(x, y + h / 2, 0.12, 0, () => {
          if (h > w * 1.3) { starChart(g, w * 0.45, s, style, 0.002); }
          else starChart(g, Math.min(w, h) * 0.47, s, style, 0.002);
          g.m(style === 'night' ? 'clock_gilt' : 'clock_ink').c(0.8);
          const e = 0.04; stroke(g, -w / 2 + e, -h / 2 + e, w / 2 - e, -h / 2 + e, 0.012, 0.003); stroke(g, -w / 2 + e, h / 2 - e, w / 2 - e, h / 2 - e, 0.012, 0.003); stroke(g, -w / 2 + e, -h / 2 + e, -w / 2 + e, h / 2 - e, 0.012, 0.003); stroke(g, w / 2 - e, -h / 2 + e, w / 2 - e, h / 2 - e, 0.012, 0.003);
          g.c(1);
        });
      };
      hang(0, 1.55, 1.9, 1.9, seed, seed % 2 ? 'night' : 'paper');
      for (const s of [-1, 1]) {
        // narrow side charts: single constellations
        const x = s * 1.5; g.m('walnut'); g.bb(x, 2.9, 0.06, 0.8, 1.0, 0.06, 0.015); g.bb(x, 1.85, 0.06, 0.8, 0.8, 0.06, 0.015);
        g.m('parchment').vrect(x - 0.34, 2.46, x + 0.34, 3.34, 0.092); g.m('clock_navy').vrect(x - 0.34, 1.51, x + 0.34, 2.19, 0.092);
        constellation(g, CONST[(seed + s + 4) % 9], x, 2.92, 0.5, s, 0.095, { line: 'clock_ink', star: 'clock_ink', lc: [1, 1, 1], lw: 0.008, sr: 0.03 });
        g.in(x, 1.85, 0.095, 0, () => { g.m('clock_gilt').c(0.7); for (let i = 1; i < 4; i++) annulus(g, i * 0.08, i * 0.08 + 0.006, 0, 24); g.c(1); starZ(g, 0, 0, 0.05, 0.002, 8, 0.5); for (let i = 1; i < 4; i++) discZ(g, Math.cos(i * 2 + s) * i * 0.08, Math.sin(i * 2 + s) * i * 0.08, 0.002, 0.018, 8); });
      }
      // rolled charts in a basket and on top
      g.m('wicker').lathe([[0.2, 0], [0.24, 0.5], [0.22, 0.5], [0.18, 0.03], [0, 0.03]], { x: 1.85, z: 0.4, seg: 12 });
      for (let i = 0; i < 7; i++) { const a = i * 2.4; g.m(i % 3 ? 'parchment' : 'clock_navy').rod([1.85 + Math.cos(a) * 0.08, 0.1, 0.4 + Math.sin(a) * 0.08], [1.85 + Math.cos(a) * 0.2, 0.85 + (i % 3) * 0.1, 0.4 + Math.sin(a) * 0.2], 0.035, 0.035, 7); }
      for (let i = 0; i < 4; i++) g.m('parchment').jit(0.15).rod([-1.3, 0.99 + (i === 3 ? 0.07 : 0), 0.2 + (i % 3) * 0.09 + (i === 3 ? 0.05 : 0)], [-0.6, 0.99 + (i === 3 ? 0.07 : 0), 0.22 + (i % 3) * 0.09], 0.04, 0.04, 8);
      g.c(1);
    });
    R.prop('clock_chart' + (seed % 3), 0.1, 0.952, 0.38, 0.2, { s: 1.3 });
    if (seed % 2) R.prop('clock_armillary', 1.0, 0.95, 0.36, 0.7); else R.prop('clock_orrery', 1.0, 0.95, 0.36, 0.2, { s: 0.9 });
    R.movable('book', -0.4, 0.95, 0.5, 0.6, { tint: BOOK_COLS[seed % 8] });
    candle(R, 0.55, 0.95, 0.2, { light: 4, r: 6 });
  });

  const shelfBay = (k, seed) => onGap(k, 3.8, () => {
    R.solid(0, 0.22, 3.8, 0.45, 3.2);
    R.geo((g) => {
      g.m('walnut').bx(-1.9, 0, -0.25, 1.9, 3.2, 0.01, 'yZ');
      shelving(g, -1.9, 1.9, 3.2, { mat: 'walnut', d: 0.42, bay: 1.27, shelf: 0.44, pilaster: true, onShelf: (g, xa, xb, y, h, z) => {
        const q = g.R();
        if (y > 1.0 && y < 2.4 && q < 0.3) {
          g.m('clock_navy').vrect(xa, y, xb, y + h, 0.03);
          const n = 3; for (let i = 0; i < n; i++) { const x = lerp(xa, xb, (i + 0.5) / n); if ((i + seed) % 3 === 0) g.in(x, y + 0.17, z, 0.3, () => astrolabe(g, 0.13)); else if ((i + seed) % 3 === 1) { g.m('clock_brass').cyl(x, y, z, 0.06, 0.02, 0.1, 8); planet(g, PLANETS[(i + seed * 3) % 8], x, y + 0.2, z, 0.1, 'gloss', 0.7); } else g.in(x - 0.15, y + 0.05, z, [0, 0, -HP + 0.05], () => scopeTube(g, 0.32, 0.04, { finder: false, seg: 8 })); }
        } else if (y < 1.0 && q < 0.35) { for (let i = 0; i < 12; i++) { const row = i < 6 ? 0 : i < 10 ? 1 : 2, c = i < 6 ? i : i < 10 ? i - 6 + 1 : i - 10 + 2; g.m('parchment').jit(0.2).rod([xa + 0.25 + c * 0.1, y + 0.05 + row * 0.085, 0.08], [xa + 0.25 + c * 0.1, y + 0.05 + row * 0.085, 0.38], 0.048, 0.048, 7); } g.c(1); }
        else if (y < 2.0) bookRow(g, xa + 0.01, xb - 0.01, y, z + 0.05, 0.34, { cheap: y < 1.0 });
        else { g.m('books').ao(0.85).jit(0.2); g.shelfRow(xa, xb, y, Math.min(0.4, h - 0.02), 0.32, (g.R() * 4) | 0, g.R() * 5); g.ao(1).c(1); }
      } });
      g.m('clock_gilt'); for (const x of [-1.9, 1.9]) finial(g, x, 3.36, 0.3, 0.12);
      g.in(0, 3.36, 0.3, 0, () => { g.m('walnut').prism([[-1.0, 0], [1.0, 0], [0, 0.5]], -0.05, 0.05, { bevel: 0.01 }); g.m('clock_gilt'); starZ(g, 0, 0.18, 0.14, 0.055, 8, 0.4); });
    });
  });

  const boardBay = (k) => onGap(k, 3.8, () => {
    // slate covered in chalked orbits and lunar phases
    R.geo((g) => {
      g.m('oak_dark').bmm(-1.9, 1.0, -0.2, 1.9, 3.3, 0.08, 0.02); g.bmm(-1.95, 0.95, 0, 1.95, 1.02, 0.22, 0.01);
      g.m('slate').vrect(-1.8, 1.1, 1.8, 3.2, 0.085);
      g.in(0, 0, 0.088, 0, () => {
        g.in(-0.85, 2.15, 0, 0, () => starChart(g, 0.85, 7, 'chalk'));
        g.m('clock_chalk').c(0.8);
        for (let i = 0; i < 8; i++) moonPhase(g, 0.35 + (i % 4) * 0.4, 2.85 - ((i / 4) | 0) * 0.42, 0.14, 0.06 + i * 0.125, 0, 'clock_chalk', 'black');
        g.m('clock_chalk').c(0.7);
        // orbit ellipse and scribbled sums
        const E = curve(32, (t) => [0.75 + Math.cos(t * TAU) * 0.5, 1.75 + Math.sin(t * TAU) * 0.28]);
        for (let i = 0; i < 32; i++) stroke(g, E[i][0], E[i][1], E[i + 1][0], E[i + 1][1], 0.012);
        discZ(g, 0.5, 1.75, 0.001, 0.06, 12); discZ(g, 1.1, 1.95, 0.001, 0.035, 8); stroke(g, 0.5, 1.75, 1.1, 1.95, 0.008);
        for (let j = 0; j < 7; j++) { let x = 1.35; const y = 2.1 - j * 0.12; while (x < 1.7) { const l = 0.03 + g.R() * 0.08; stroke(g, x, y, x + l, y + (g.R() - 0.5) * 0.02, 0.014); x += l + 0.03; } }
        g.c(1);
      });
      g.m('clock_chalk'); for (let i = 0; i < 5; i++) g.rod([-1 + i * 0.4, 1.03, 0.15], [-0.93 + i * 0.4, 1.03, 0.17], 0.008, 0.008, 5);
      g.m('oak').bb(1.2, 1.045, 0.15, 0.14, 0.05, 0.06, 0.01);
    });
    R.prop('clock_easel', 1.2, 0, 1.0, -0.4);
    R.movable('stool', -0.8, 0, 1.0, 0.3);
  });

  const scopeBay = (k) => onGap(k, 3.6, () => {
    // rack of stored telescopes and instrument cases
    R.solid(0, 0.3, 3.4, 0.6, 1.0);
    R.geo((g) => {
      g.m('walnut'); g.blk(0, 0, 0.3, 3.4, 0.5, 0.6, 0.015, { skip: 'y' });
      g.bmm(-1.7, 0.5, -0.2, 1.7, 2.6, 0.06, 0.01);
      for (const y of [1.2, 2.0]) g.bb(0, y, 0.15, 3.4, 0.06, 0.24, 0.01);
      for (let i = 0; i < 7; i++) {
        const x = -1.4 + i * 0.4, L = 1.0 + ((i * 7) % 4) * 0.15;
        if (i === 6) continue;
        g.in(x, 0.62, 0.3, [-0.06, 0, 0], () => scopeTube(g, L, 0.05 + (i % 3) * 0.008, { body: ['clock_brass', 'mahogany', 'leather_brown'][i % 3], seg: 10, finder: i % 2 === 0 }));
      }
      for (let i = 0; i < 4; i++) { const x = -1.25 + i * 0.83; g.m(i % 2 ? 'leather_brown' : 'mahogany').bb(x, 0.25, 0.61, 0.7, 0.36, 0.03, 0.01); g.m('clock_brass').bb(x, 0.3, 0.63, 0.08, 0.06, 0.02, 0.005); }
      // astrolabes hung above
      g.m('walnut').bb(0, 3.55, 0.05, 3.2, 0.08, 0.1, 0.01);
      for (let i = 0; i < 5; i++) { const x = -1.2 + i * 0.6, r = 0.16 + (i % 2) * 0.06; g.in(x, 3.45 - r * 1.3, 0.1, 0, () => astrolabe(g, r)); }
      // folded tripods
      for (let i = 0; i < 3; i++) g.m('walnut').rod([1.15 + i * 0.12, 0.5, 0.4], [1.1 + i * 0.14, 1.9, 0.12], 0.025, 0.02, 6);
    });
    R.breakable('jar', 0.9, 0.5, 0.45, 0, { tint: [0.3, 0.35, 0.6] });
  });

  const armillaryBay = (k) => {
    const p = pol(gapA(k), 8.9);
    R.post(p[0], p[2], 0.6, 2.2);
    let cy = 0;
    const h = 0.75, r = 0.62; cy = h + r * 1.05;
    R.geo((g) => g.in(p[0], 0, p[2], 0, () => { g.m('marble_dark').lathe([[0.6, 0], [0.6, 0.1], [0.5, 0.15], [0, 0.15]], { seg: 8, flat: true }); g.in(0, 0.15, 0, 0, () => armillaryStand(g, h, r)); }));
    R.mover(p[0], cy + 0.15, p[2], 0, (g) => armillaryCage(g, r), spinY(0.15, k));
    onGap(k, 3.0, () => R.geo((g) => {
      // tapestry-like hanging of the zodiac wheel
      g.in(0, 2.6, 0.05, 0, () => { g.m('velvet_blue').vrect(-1.3, -1.3, 1.3, 1.3, 0); g.m('clock_gilt').c(0.7); for (const s of [-1, 1]) { stroke(g, -1.25, s * 1.25, 1.25, s * 1.25, 0.04, 0.004); stroke(g, s * 1.25, -1.25, s * 1.25, 1.25, 0.04, 0.004); } starZ(g, 0, 0, 1.1, 0.004, 16, 0.55); g.m('velvet_blue').c(1); discZ(g, 0, 0, 0.008, 0.6, 32); g.m('clock_gilt'); annulus(g, 0.6, 0.64, 0.01, 40); moonPhase(g, 0, 0, 0.4, 0.2, 0.012, 'clock_gilt', 'velvet_blue'); });
      g.m('clock_brass').rod([-1.5, 3.95, 0.08], [1.5, 3.95, 0.08], 0.025, 0.025, 6);
    }));
  };

  // assign bays (0 is behind the stair)
  const bays = { 1: (k) => scopeBay(k), 2: (k) => chartBay(k, 1), 3: (k) => shelfBay(k, 1), 4: (k) => boardBay(k), 6: (k) => chartBay(k, 2), 7: (k) => shelfBay(k, 2), 8: (k) => armillaryBay(k), 9: (k) => chartBay(k, 5) };
  for (let k = 1; k < nW; k++) { const p = pol(gapA(k), RAD - 1); if (core.d(p[0], p[2]) < 1.5) continue; bays[k]?.(k); }

  // ================================================================ windows: curtains, seats, telescopes
  wins.forEach(({ w, a }, i) => {
    const p = pol(a, RAD - 1.6);
    const o = winOutline(R, w), cd = Math.sqrt(RAD * RAD - (o.w / 2) ** 2);
    R.geo((g) => g.in(Math.cos(a) * cd, 0, Math.sin(a) * cd, yawIn(a), () => {
      g.m('trim'); g.archMould(shift(o.pts, 0, w.sill), 'archivolt', 0.2, 0.1, -0.01);
      // velvet hangings
      const hw = o.w / 2 + 0.3;
      g.m('clock_brass').rod([-hw - 0.45, 4.12, 0.22], [hw + 0.45, 4.12, 0.22], 0.022, 0.022, 6);
      for (const s of [-1, 1]) g.ball(s * (hw + 0.47), 4.12, 0.22, 0.05, 6);
      g.m('velvet').c(0.07, 0.1, 0.28);
      for (const s of [-1, 1]) { const x0 = s < 0 ? -hw - 0.4 : hw - 0.12; g.drape(x0, x0 + 0.52, 0.05, 4.1, 0.24, { amp: 0.05, folds: 4, gather: (v) => 0.5 + 0.5 * Math.min(1, Math.abs(v - 0.3) * 2.4), anchor: s < 0 ? 0.2 : 0.8 }); }
      g.drape(-hw - 0.45, hw + 0.45, 3.85, 4.2, 0.32, { amp: 0.03, nv: 1, hem: (u) => -0.12 * Math.abs(Math.sin(u * PI * 3)) });
      g.c(1).m('clock_gilt'); for (const s of [-1, 1]) g.torus(s * (hw + 0.28), 1.25, 0.24, 0.13, 0.018, 10, 4);
    }));
    if (core.d(p[0], p[2]) < 1.3) return;
    const rel = ((a - coreA) / D2R + 360) % 360;
    if (Math.abs(rel - 180) < 25) { // behind the teacher: a pair of globes is enough
      return;
    }
    if (i % 3 === 0 || (rel > 60 && rel < 300 && i % 2 === 0)) {
      const q = pol(a, RAD - 1.25);
      R.prop(['clock_scope', 'clock_scope_b', 'clock_scope_c'][i % 3], q[0], 0, q[2], yawOut(a) + (rnd() - 0.5) * 0.5);
    } else {
      // window seat
      R.at(Math.cos(a) * (cd - 0.05), 0, Math.sin(a) * (cd - 0.05), yawIn(a), () => {
        R.solid(0, 0.3, 1.9, 0.55, 0.45);
        R.geo((g) => { g.m('walnut').blk(0, 0, 0.28, 1.9, 0.4, 0.55, 0.015, { skip: 'y' }); for (let j = -1; j <= 1; j++) g.bb(j * 0.6, 0.2, 0.56, 0.5, 0.26, 0.02, 0.008); g.m('velvet_blue').soft(0, 0.45, 0.3, 1.86, 0.1, 0.52, 0.04, 0.01, 1); });
        R.prop('cushion', -0.6, 0.5, 0.2, 0.3, { tint: [0.6, 0.45, 0.15], s: 0.8, rot: [-1.1, 0, 0] });
        R.prop('books', 0.55, 0.5, 0.3, 0.4);
      });
    }
  });

  // great refractor near the entrance side, on its own pier
  {
    const a = A(-44), p = pol(a, 6.8);
    R.post(p[0], p[2], 0.6, 2);
    R.geo((g) => g.in(p[0], 0, p[2], 0, () => pier(g, 1.25, 0.28)));
    const o = { ry: 0 };
    R.mover(p[0], 1.25, p[2], yawOut(a), (g) => greatScope(g, 2.8, 0.15, 0.62), (t) => { o.ry = Math.sin(tick(t) * 0.05) * 0.5; return o; }, { pad: 2 });
    const q = pol(a + 0.17, 6.6); R.prop('table_side', q[0], 0, q[2], 0); R.prop('clock_chart1', q[0], 0.622, q[2], 0.5, { s: 0.8 });
  }
  {
    const a = A(44), p = pol(a, 6.9);
    R.prop('table_round', p[0], 0, p[2], 0);
    R.prop('clock_orrery', p[0], 0.76, p[2], 1, { s: 1.3 });
    R.breakable('bottle', p[0] + 0.4, 0.76, p[2] + 0.1, 0, { tint: [0.5, 0.4, 0.15] });

  }

  // ================================================================ lighting: suspended star lanterns
  const starLamp = (a, r, y, i) => {
    const [x, , z] = pol(a, r), top = domeY(x, z);
    R.geo((g) => {
      g.m('clock_brass').rod([x, y + 0.3, z], [x, top, z], 0.01, 0.01, 4, false);
      g.in(x, y, z, 0, () => {
        g.m('clock_lampglow').c(1, 0.6, 0.28).ball(0, 0, 0, 0.11, 10); g.c(1).m('clock_brass');
        for (let k = 0; k < 3; k++) g.in(0, 0, 0, [k === 0 ? 0 : HP, k * 1.57, 0], () => g.torus(0, 0, 0, 0.26, 0.012, 20, 4));
        for (let k = 0; k < 8; k++) { const b = (k / 8) * TAU; g.rod([Math.cos(b) * 0.26, 0, Math.sin(b) * 0.26], [Math.cos(b) * 0.4, 0, Math.sin(b) * 0.4], 0.02, 0.002, 4, false); }
        g.lathe([[0, -0.45], [0.03, -0.35], [0.015, -0.26]], { seg: 6 }); g.cyl(0, 0.25, 0, 0.03, 0.01, 0.08, 6);
      });
    });
    R.sprite('halo', x, y, z, 0.6, 1, { i: 0.22, color: AMBER });
    R.light(x, y - 0.25, z, { i, r: 8, color: [1, 0.64, 0.36], flicker: 0.03, size: 0.4 });
  };
  for (const d of [95, 135, 225, 265]) starLamp(A(d), 6.2, 3.3, 13);
  starLamp(A(-44), 5.2, 3.6, 10); starLamp(A(58), 7.6, 3.4, 10);
  // faint cool wash so the gilding on the vault catches
  R.light(-3, 3.4, -3, { i: 4, r: 11, color: [0.45, 0.55, 1], mode: 'always', flicker: 0, size: 2, vol: 0 });
  R.light(3, 3.4, -5, { i: 3, r: 9, color: [0.45, 0.55, 1], mode: 'always', flicker: 0, size: 2, vol: 0 });
  for (let k = 0; k < nW; k += 3) { const p = pol(winA(k + 1), RAD - 1.5, 2.8); R.light(p[0], p[1], p[2], { mode: 'day', i: 8, r: 8, size: 1.2, flicker: 0 }); }

  R.cell.dbg = 'student seats ' + seats;
  R.view(pol(A(30), 6.6, 2.3), pol(A(196), 4, 2.4), 76);
  R.view(pol(A(146), 8.6, 2.8), pol(A(-25), 3, 1.9), 74);
  R.view(pol(A(-100), 3.4, 1.8), pol(A(150), 6, 2.8), 76);
  const n = pol(A(0), 3.9); R.node(n[0] * 0.95, n[2] * 0.95);
  void gapW; void arcRun; void smoothstep; void wallShaft; void sconce; void table; void leg; void curtains; void flameAt; void tpl; void put; void xAxis; void brace; void ease; void hangLamp; void lampLight; void tripod; void band; void celestialGlobe; void roman; void MOON; void clamp;
}

export default {
  style: { wall: 'plaster_tint', tint: [0.1, 0.13, 0.24], trim: 'trim', reveal: 'trim', floor: 'parquet', floorTint: [0.62, 0.6, 0.62], ceiling: 'custom', wallTop: 4.75, ceilAt: domeY, dado: null, cornice: false, plinth: false, glassTint: [0.8, 0.88, 1.0] },
  look: { min: 0.8, bounce: [0.05, 0.036, 0.028], day: 0.12, base: [0.006, 0.008, 0.016], fill: [0.004, 0.006, 0.014], grime: 0.3, haze: 0.003, topFall: 0.5 },
  reroute: true, fixtures: false, build,
};
