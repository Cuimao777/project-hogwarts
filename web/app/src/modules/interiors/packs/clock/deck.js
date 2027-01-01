// Summit of the Astronomy Tower: telescopes and low instruments under the open sky.
import { TAU, lerp, curve, BOOK_COLS, candles, W_CASTLE } from '../../lib.js';
import { PI, HP, AMBER, MOON, pol, yawOut, yawIn, coreOf, xAxis, zAxis, hoop, ringY, annulus, annulusY, stroke, strokeY, starZ, finial, gear, roman } from './common.js';
import { starChart, glyph, moonPhase, scopeTube, pier, greatScope, armillaryCage, armillaryStand, astrolabe, band } from './astro.js';

const D2R = PI / 180;
const EMBER = [1.0, 0.45, 0.2];

function stonePedestal(g, h, r = 0.22) {
  g.m('trim').c(0.62, 0.6, 0.58);
  g.lathe([[r * 1.7, 0], [r * 1.7, 0.1], [r * 1.4, 0.16], [r * 1.15, 0.22], [r, 0.3], [r * 0.85, h * 0.6], [r * 1.05, h * 0.72], [r * 0.85, h * 0.78], [r * 1.3, h - 0.08], [r * 1.5, h - 0.06], [r * 1.5, h], [0, h]], { seg: 8, flat: true, phase: PI / 8 });
  g.c(1).m('clock_brass_old'); ringY(g, r * 0.95, r * 1.1, h * 0.7, h * 0.74, 8, { phase: PI / 8, flat: true });
}

/** Low chart table with a sloped top; the reader stands at +Z. */
const TT = 0.14, TY = 0.86;
function chartTable(g, w = 1.5) {
  g.m('oak_dark');
  g.in(0, TY, 0, [TT, 0, 0], () => {
    g.bb(0, 0, 0, w, 0.05, 0.8, 0.012); g.bb(0, 0.045, 0.39, w, 0.05, 0.03, 0.008);
    g.m('clock_brass_old');
    for (const s of [-1, 1]) for (const t of [-1, 1]) { const x = s * (w / 2 - 0.05), z = t * 0.35; g.bx(x - 0.055, 0.02, z - 0.055, x + 0.055, 0.029, z + 0.055, 'y'); }
  });
  g.m('oak_dark');
  for (const s of [-1, 1]) {
    const x = s * (w / 2 - 0.15);
    g.bb(x, 0.04, -0.05, 0.1, 0.08, 0.9, 0.015);
    g.in(x, 0, 0, -HP, () => g.prism([[-0.4, 0.07], [0.32, 0.07], [0.1, 0.25], [0.08, 0.6], [0.32, 0.76], [0.32, 0.8], [-0.55, 0.93], [-0.55, 0.86], [-0.12, 0.6], [-0.12, 0.25]], -0.04, 0.04, { bevel: 0.01 }));
  }
  g.bb(0, 0.3, 0, w - 0.3, 0.08, 0.06, 0.01);
  g.bb(0, 0.95, -0.5, w, 0.04, 0.22, 0.01);
  g.m('clock_brass_old').rod([-w / 2, 1.05, -0.6], [w / 2, 1.05, -0.6], 0.008, 0.008, 4);
  for (const x of [-w / 2 + 0.02, 0, w / 2 - 0.02]) g.rod([x, 0.96, -0.6], [x, 1.05, -0.6], 0.008, 0.008, 4, false);
}

function build(R) {
  const core = coreOf(R), rnd = R.sub('deck');
  const A = (deg) => deg * D2R; // absolute compass: the tower frame is unrotated
  // Keep clear of the summit viewpoint, the centre anchor and instruments the exterior builders leave here.
  const avoid = [[-7, -7, 1.5], [0, 0, 2.6]];
  const foreign = [];
  if (W_CASTLE.on) {
    avoid.push([-5.5, 5, 2.3]);
    for (const d of [110, 170, 290, 340]) { const p = pol(A(d), 9.5); avoid.push([p[0], p[2], 1.1]); foreign.push([p[0], p[2], A(d)]); }
  } else if (W_CASTLE.any) {
    avoid.push([0, 0, 3.2]);
    for (let i = 0; i < 5; i++) { const a = i * 1.3 + 2, p = pol(a, 7.5); avoid.push([p[0], p[2], 1.0]); foreign.push([p[0], p[2], a]); }
  }
  const taken = [];
  const segD = (x, z) => { const L = Math.hypot(core.mx, core.mz) || 1, t = Math.max(0, Math.min(1, (x * core.mx + z * core.mz) / (L * L))); return Math.hypot(x - core.mx * t, z - core.mz * t); };
  const free = (x, z, r, skip) => Math.hypot(x, z) + r < R.r - 0.45 && core.d(x, z) > r + 0.9 && Math.hypot(x - core.mx, z - core.mz) > r + 1.8 && segD(x, z) > r + 1.0
    && !avoid.some((q) => Math.hypot(x - q[0], z - q[1]) < q[2] + r) && !taken.some((q) => q !== skip && Math.hypot(x - q[0], z - q[1]) < q[2] + r);
  /** Find a free spot near polar (deg, r). */
  const spot = (deg, r, rad, gap = 0.8, reach = 25) => {
    for (const dr of [0, -0.6, 0.5, -1.2]) for (let k = 0; k < reach; k++) {
      const a = A(deg + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 4), rr = r + dr, x = Math.cos(a) * rr, z = Math.sin(a) * rr;
      if (free(x, z, rad)) { const q = [x, z, rad + gap]; taken.push(q); return { x, z, a, q }; }
    }
    return null;
  };
  const st = R.state('deck', { turn: 0, goal: 0 });
  const glows = [];
  const stands = [];
  const stand = (x, z, yaw, o) => { if (!o && (Math.hypot(x, z) > R.r - 0.5 || stands.some((s) => Math.hypot(s[0] - x, s[1] - z) < 0.9))) return; stands.push([x, z]); R.seat(x, z, yaw, 'stand', o); };
  const lamp = (x, y, z, i = 6, s = 1.2, r = 6) => {
    R.prop('clock_hoodlamp', x, y, z, 0, { s });
    const fy = y + 0.23 * s;
    const f = R.sprite('candle', x, fy - 0.04, z, 0.02, 0.06, { i: 0.8, color: EMBER });
    const h = R.sprite('halo', x, fy, z, 0.45, 1, { i: 0.3, color: EMBER });
    const l = R.light(x, fy + 0.35, z + 0.25, { i, r, color: [1, 0.55, 0.28], flicker: 0.05, mode: 'night' });
    glows.push(R.flame([f, h], { light: l }));
  };

  // ---- flush brass azimuth ring and compass inlay
  R.geo((g) => {
    const y = W_CASTLE.any ? 0.012 : 0.01;
    const ok = (x, z) => core.d(x, z) > 0.35;
    const arc = (r0, r1, yy = y) => { const n = 144; for (let i = 0; i < n; i++) { const a = (i / n) * TAU, b = ((i + 1) / n) * TAU; if (ok(Math.cos(a) * r0, Math.sin(a) * r0) && ok(Math.cos(b) * r1, Math.sin(b) * r1) && ok(Math.cos(a) * r1, Math.sin(a) * r1) && ok(Math.cos(b) * r0, Math.sin(b) * r0)) annulusY(g, r0, r1, yy, 1, a, b); } };
    if (!W_CASTLE.any) {
      g.m('flags_dark').disc(0, y - 0.004, 0, 2.7, 64);
      g.m('clock_brass_old').c(0.8); arc(2.62, 2.7); arc(2.05, 2.08); arc(4.42, 4.47);
      g.in(0, y, 0, [-HP, 0, 0], () => {
        g.m('clock_bronze_dark').c(0.9); starZ(g, 0, 0, 1.45, 0, 4, 0.3, PI / 4);
        g.m('clock_brass_old').c(0.9); starZ(g, 0, 0, 2.0, 0.004, 4, 0.2);
        g.m('clock_bronze_dark').c(1); starZ(g, 0, 0, 1.2, 0.008, 4, 0.16);
        g.m('clock_gilt').c(0.8); starZ(g, 0, 0, 0.4, 0.012, 8, 0.5);
      });
      g.m('clock_brass').c(0.8);
      for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; g.in(Math.cos(a) * 2.35, y, Math.sin(a) * 2.35, [-HP, yawIn(a), 0], () => glyph(g, i * 3 + 1, 0.3, 0.035)); }
      g.m('clock_brass_old').c(0.8);
      for (let i = 0; i < 48; i++) { const a = (i / 48) * TAU, l = i % 12 ? 0.15 : 0.4; strokeY(g, Math.cos(a) * 4.48, Math.sin(a) * 4.48, Math.cos(a) * (4.48 + l), Math.sin(a) * (4.48 + l), 0.035, y); }
    }
    g.m('clock_brass_old').c(0.8);
    arc(10.55, 10.63); arc(10.2, 10.23);
    for (let i = 0; i < 120; i++) { const a = (i / 120) * TAU, l = i % 10 === 0 ? 0.7 : i % 5 === 0 ? 0.35 : 0.15, c = Math.cos(a), s = Math.sin(a); if (ok(c * 10.5, s * 10.5) && ok(c * 9.9, s * 9.9)) strokeY(g, c * 10.55, s * 10.55, c * (10.55 - l), s * (10.55 - l), i % 5 ? 0.025 : 0.05, y); }
    // meridian line north-south
    for (const s of [-1, 1]) strokeY(g, 0, s * 4.7, 0, s * 9.85, 0.05, y);
    g.c(1);
  });

  // ---- the great refractor
  const G = spot(258, 6.4, 1.4, 1.1);
  if (G) {
    R.post(G.x, G.z, 0.75, 2.4);
    R.geo((g) => g.in(G.x, 0, G.z, 0, () => {
      g.m('trim').c(0.6, 0.58, 0.56); g.lathe([[1.3, 0], [1.3, 0.1], [1.24, 0.14], [0, 0.14]], { seg: 32 }); g.c(1);
      g.m('clock_brass_old'); annulusY(g, 1.08, 1.16, 0.145, 48);
      for (let i = 0; i < 48; i++) { const a = (i / 48) * TAU; strokeY(g, Math.cos(a) * 1.08, Math.sin(a) * 1.08, Math.cos(a) * (i % 4 ? 1.0 : 0.92), Math.sin(a) * (i % 4 ? 1.0 : 0.92), 0.02, 0.146); }
      g.in(0, 0.14, 0, 0, () => pier(g, 1.3, 0.36));
    }));
    const o = { ry: 0 };
    R.mover(G.x, 1.44, G.z, yawOut(G.a) - 0.55, (g) => greatScope(g, 3.8, 0.22, 0.62, { body: 'mahogany' }), (t, dt) => { st.turn += (st.goal - st.turn) * Math.min(1, dt * 1.4); o.ry = st.turn + Math.sin(t * 0.07) * 0.1; return o; }, { pad: 2.5, shadow: true });
    const c = Math.cos(G.a), s = Math.sin(G.a);
    R.use(G.x - c * 0.9, 1.3, G.z - s * 0.9, '转动望远镜 Turn the telescope', (ctx, state, W) => { st.goal += PI / 3; W.ctx?.events.emit('audio:play', { name: 'stair_move', position: R.toWorld(G.x, 1.5, G.z), volume: 0.25 }); }, { id: 'scope', r: 1.0 });
    stand(G.x - c * 1.9, G.z - s * 1.9, yawIn(G.a) + 0.5, { teacher: true });
    taken.push([G.x - c * 1.9, G.z - s * 1.9, 0.9]);
    // observer's steps beside the pier
    for (const side of [-1, 1]) {
      const b = G.a + side * 1.9, sx = G.x + Math.cos(b) * 1.85, sz = G.z + Math.sin(b) * 1.85;
      if (!free(sx, sz, 0.5, G.q)) continue;
      taken.push([sx, sz, 1.0]);
      R.at(sx, 0, sz, R.face(sx, sz, G.x, G.z), () => {
        R.solid(0, 0, 0.6, 0.84, 0.62);
        R.geo((g) => {
          g.m('oak_dark');
          for (let i = 0; i < 3; i++) g.bb(0, 0.2 + i * 0.2, -0.28 + i * 0.28, 0.6, 0.04, 0.3, 0.01);
          for (const k of [-1, 1]) g.in(k * 0.3, 0, 0, -HP, () => g.prism([[-0.43, 0], [-0.3, 0], [0.3, 0.42], [0.3, 0], [0.42, 0], [0.42, 0.58], [0.14, 0.58], [0.14, 0.38], [-0.14, 0.38], [-0.14, 0.18], [-0.43, 0.18]], -0.025, 0.025));
          g.m('clock_brass_old'); g.rod([0.32, 0.5, 0.3], [0.32, 1.3, 0.3], 0.015, 0.015, 6); g.rod([0.32, 1.3, 0.3], [0.32, 0.9, -0.3], 0.015, 0.015, 6); g.rod([0.32, 0.9, -0.3], [0.32, 0.15, -0.3], 0.015, 0.015, 6);
        });
      });
      break;
    }
  } else stand(1.5, 1.0, yawOut(Math.atan2(core.z, core.x)), { teacher: true });

  // camera stations are chosen now and kept clear of later instruments
  const cams = [];
  if (G) {
    const dir = G.a + 0.55; // polar direction the tube points (yawOut - 0.55)
    const side = (s, d, back) => { const b = dir + s * 1.9; return [G.x + Math.cos(b) * d - Math.cos(dir) * back, G.z + Math.sin(b) * d - Math.sin(dir) * back]; };
    const pick = (cands) => cands.find(([x, z]) => Math.hypot(x, z) < R.r - 1 && core.d(x, z) > 1 && !avoid.slice(2).some((q) => Math.hypot(x - q[0], z - q[1]) < q[2] + 0.5)) || cands[0];
    const c0 = pick([side(1, 7.5, 1.5), side(-1, 7.5, 1.5), side(1, 6.5, 2.5), [2.5, 0.5]]);
    const c1 = pick([side(-1, 4.6, 0.8), side(1, 4.6, 0.8), side(-1, 4.2, 1.5)]);
    cams.push([c0[0], 2.1, c0[1]], [c1[0], 1.6, c1[1]]);
    for (const [c, w] of [[c0, 1.5], [c1, 1.4]]) for (let t = 0; t <= 0.6; t += 0.2) taken.push([lerp(c[0], G.x, t), lerp(c[1], G.z, t), w * (1 - t * 0.6)]);
    // soft light on the great refractor after dark
    R.light(lerp(G.x, c0[0], 0.35), 3.0, lerp(G.z, c0[1], 0.35), { mode: 'night', i: 10, r: 8, color: [1, 0.7, 0.45], flicker: 0.02, size: 1, vol: 0.1 });
  }

  const kinds = ['clock_scope', 'clock_scope_b', 'clock_scope_c'];
  let n = 0;
  const scope = (x, z, yaw) => {
    R.prop(kinds[n % 3], x, 0, z, yaw, { s: 1.0 + rnd() * 0.15 });
    const fx = Math.sin(yaw), fz = Math.cos(yaw), rx = fz, rz = -fx;
    stand(x - fx * 1.05, z - fz * 1.05, yaw);
    if (n % 3 === 1) {
      const px = x + rx * 0.85 - fx * 0.35, pz = z + rz * 0.85 - fz * 0.35;
      if (n % 2) R.movable('stool', px, 0, pz, rnd() * 3); else R.prop('stool', px, 0, pz, rnd() * 3, { seat: false });
    } else if (n % 3 === 2) {
      const px = x - rx * 0.8 - fx * 0.2, pz = z - rz * 0.8 - fz * 0.2;
      R.geo((g) => g.in(px, 0, pz, yaw + 0.2, () => {
        g.m('leather_brown').bb(0, 0.09, 0, 0.26, 0.18, 0.95, 0.02); g.m('clock_brass');
        for (const q of [-0.3, 0.3]) g.bx(-0.135, 0, q - 0.02, 0.135, 0.185, q + 0.02, 'y');
        g.bb(0.135, 0.12, 0, 0.02, 0.05, 0.06, 0.005);
      }));
    }
    n++;
  };

  // ---- observing groups: a chart table with a hooded lamp and telescopes fanned out beyond it
  const groups = [];
  [100, 192, 318, 150, 355, 230].forEach((deg, i) => {
    if (groups.length >= 4) return;
    const s = spot(deg, 6.4, 0.95, 0.9, 13); if (!s) return;
    groups.push(s);
    const yaw = yawIn(s.a) + (rnd() - 0.5) * 0.2;
    R.at(s.x, 0, s.z, yaw, () => {
      R.solid(0, -0.08, 1.5, 1.0, 0.95);
      R.geo((g) => {
        chartTable(g);
        g.in(0, TY, 0, [TT, 0, 0], () => {
          g.m('parchment').c(0.85, 0.8, 0.72).hrect(-0.62, -0.32, 0.12, 0.32, 0.029); g.c(1);
          g.in(-0.25, 0.032, 0, [-HP, 0, 0], () => starChart(g, 0.3, 11 + i, i % 2 ? 'night' : 'paper'));
          g.m('paper').in(0.42, 0.03, 0.08, 0.2, () => g.fit([-0.13, 0, 0.17], [0.13, 0, 0.17], [0.13, 0, -0.17], [-0.13, 0, -0.17], [0, 1, 0], 0.5));
          g.m('clock_brass'); for (const [x, z] of [[-0.58, -0.28], [0.08, 0.28], [-0.58, 0.28], [0.08, -0.28]]) g.bcyl(x, 0.028, z, 0.025, 0.03, 0.008, 8);
          g.in(0.3, 0.035, -0.22, 0.4, () => { g.bar([0, 0, 0], [0.22, 0, 0.04], 0.012); g.bar([0, 0, 0], [0.22, 0, -0.04], 0.012); g.ball(0, 0, 0, 0.015, 6); });
          g.m('walnut').in(0.2, 0.032, 0.05, 0.25, () => g.bb(0, 0, 0, 0.04, 0.01, 0.45, 0.003));
        });
      });
      lamp(-0.55, 0.97, -0.5, 9, 1.3, 7);
      R.prop('inkwell', 0.28, 0.97, -0.5, 1);
      if (i === 1) R.prop('clock_armillary', -0.1, 0.97, -0.5, 0, { s: 0.6 });
      else if (i === 2) R.prop('hourglass', -0.1, 0.97, -0.5);
      else R.prop('scroll', -0.1, 0.97, -0.5, 0.1);
      R.movable('book', 0.55, 0.97, -0.5, HP, { tint: BOOK_COLS[(i * 3) % 8], s: 0.8 });
      R.seat(0.3, 0.95, PI, 'stand');
      const p = R.P(0.3, 0, 0.95); stands.push([p[0], p[2]]); taken.push([p[0], p[2], 0.6]);
    });
    for (const d of [-14, 0, 14]) {
      const a = s.a + A(d), rr = d ? 9.0 : 9.6, x = Math.cos(a) * rr, z = Math.sin(a) * rr;
      if (!free(x, z, 0.5, s.q)) continue;
      taken.push([x, z, 1.25]);
      scope(x, z, yawOut(a) + (rnd() - 0.5) * 0.5);
    }
  });

  // ---- low instruments on stone pedestals
  const inst = (deg, r, h, fn, rad = 0.42) => {
    const s = spot(deg, r, rad, 1.1, 17); if (!s) return null;
    R.post(s.x, s.z, rad * 0.9, h + 0.4, { walk: false });
    R.geo((g) => g.in(s.x, 0, s.z, yawIn(s.a), () => { stonePedestal(g, h); g.in(0, h, 0, 0, () => fn(g)); }));
    return s;
  };
  // sundial
  inst(225, 5.6, 0.95, (g) => {
    g.m('clock_bronze').bcyl(0, 0, 0, 0.38, 0.03, 0.01, 32);
    g.in(0, 0.033, 0, [-HP, 0, 0], () => {
      g.m('clock_verdigris'); annulus(g, 0.25, 0.26, 0, 32); annulus(g, 0.35, 0.36, 0, 32);
      for (let i = 0; i < 24; i++) { const a = (i / 24) * TAU; stroke(g, Math.cos(a) * 0.08, Math.sin(a) * 0.08, Math.cos(a) * 0.25, Math.sin(a) * 0.25, 0.008); }
      for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; g.in(Math.cos(a) * 0.305, Math.sin(a) * 0.305, 0, [0, 0, a - HP], () => roman(i, 0.05, (p, q, u, v, w) => stroke(g, p, q, u, v, w * 1.4))); }
    });
    g.m('clock_brass').in(0, 0.03, 0, HP, () => g.prism([[-0.2, 0], [0.16, 0], [0.16, 0.32]], -0.008, 0.008));
  });
  // small turning armillary
  {
    const s = spot(290, 5.4, 0.5, 1.0);
    if (s) {
      R.post(s.x, s.z, 0.45, 1.6);
      const r = 0.4, h = 0.65;
      R.geo((g) => g.in(s.x, 0, s.z, 0, () => { stonePedestal(g, h, 0.24); g.in(0, h, 0, 0, () => armillaryStand(g, 0.12, r)); }));
      const o = { ry: 0 };
      R.mover(s.x, h + 0.12 + r * 1.05, s.z, 0, (g) => armillaryCage(g, r), (t) => { o.ry = t * 0.12; return o; }, { shadow: true });
    }
  }
  // quadrant
  inst(350, 6.0, 0.9, (g) => {
    g.m('clock_iron_green').lathe([[0.12, 0], [0.12, 0.03], [0.05, 0.08], [0.04, 0.4], [0.06, 0.45], [0, 0.45]], { seg: 10 });
    g.in(0, 0.72, 0, 0.4, () => {
      g.m('clock_brass'); g.bb(0, -0.14, -0.05, 0.05, 0.34, 0.04, 0.01);
      const a0 = -HP - 0.75, arc = 1.5;
      hoop(g, 0.46, 0.53, -0.012, 0.012, 18, 0, arc, a0); hoop(g, 0.24, 0.27, -0.01, 0.01, 10, 0, arc, a0);
      for (const a of [a0, -HP, a0 + arc]) g.bar([0, 0, 0], [Math.cos(a) * 0.5, Math.sin(a) * 0.5, 0], 0.03, 0.022, 0.005);
      g.m('clock_ink'); for (let i = 0; i <= 18; i++) { const a = a0 + (i / 18) * arc; stroke(g, Math.cos(a) * 0.47, Math.sin(a) * 0.47, Math.cos(a) * (i % 3 ? 0.5 : 0.525), Math.sin(a) * (i % 3 ? 0.5 : 0.525), 0.006, 0.014); }
      g.m('clock_gilt'); g.bar([0, 0, 0.03], [Math.cos(-1.2) * 0.52, Math.sin(-1.2) * 0.52, 0.03], 0.025, 0.012, 0.004);
      zAxis(g, 0, 0, 0, () => g.cyl(0, -0.07, 0, 0.04, 0.04, 0.12, 10, 3));
      g.in(-0.25, 0.06, 0.06, [0, 0, -HP + 0.15], () => scopeTube(g, 0.6, 0.03, { finder: false, seg: 10 }));
    });
  });
  // astrolabe hung on a stand
  inst(122, 5.6, 0.95, (g) => {
    g.m('clock_brass_old'); g.bcyl(0, 0, -0.08, 0.12, 0.03, 0.01, 10);
    g.tube(curve(10, (t) => [0, t < 0.7 ? (t / 0.7) * 0.55 : 0.55 + Math.sin(((t - 0.7) / 0.3) * PI) * 0.07, t < 0.7 ? -0.08 : -0.08 + ((t - 0.7) / 0.3) * 0.12]), 0.014, { seg: 6 });
    g.in(0, 0.27, 0.04, 0, () => astrolabe(g, 0.22));
  });
  // equatorial ring dial
  inst(215, 8.6, 0.95, (g) => {
    g.m('clock_bronze'); g.cyl(0, 0, 0, 0.1, 0.03, 0.14, 10);
    g.in(0, 0.46, 0, 0, () => {
      band(g, 0.34, 0.05, 0.018, 32);
      g.in(0, 0, 0, [0, 0, 0.6], () => { g.in(0, 0, 0, [HP, 0, 0], () => band(g, 0.325, 0.08, 0.012, 32)); g.m('clock_brass').bb(0, 0, 0, 0.035, 0.66, 0.012, 0); g.bb(0, 0.08, 0, 0.06, 0.05, 0.03, 0.005); });
      g.m('clock_brass'); finial(g, 0, 0.33, 0, 0.05);
    });
  });
  // moon-phase dial
  inst(165, 5.6, 0.9, (g) => {
    g.m('clock_iron_green').cyl(0, 0, 0, 0.08, 0.04, 0.2, 8);
    g.in(0, 0.22, 0, [-0.9, 0, 0], () => {
      g.m('clock_brass'); zAxis(g, 0, 0, 0, () => g.cyl(0, -0.04, 0, 0.36, 0.36, 0.04, 28, 3));
      g.m('clock_navy'); annulus(g, 0, 0.33, 0.003, 28);
      for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; moonPhase(g, Math.cos(a) * 0.23, Math.sin(a) * 0.23, 0.055, 0.06 + i * 0.125, 0.006, 'clock_enamel', 'black'); }
      g.m('clock_gilt'); starZ(g, 0, 0, 0.1, 0.007, 8, 0.45);
    });
  });

  // ---- transit instrument between twin stone piers
  {
    const s = spot(235, 9.2, 0.8, 1.0);
    if (s) R.at(s.x, 0, s.z, 0, () => {
      R.solid(0, 0, 1.35, 0.6, 1.4);
      R.geo((g) => {
        g.m('trim').c(0.62, 0.6, 0.58); for (const k of [-1, 1]) { g.blk(k * 0.5, 0, 0, 0.38, 0.15, 0.62, 0.02); g.blk(k * 0.5, 0.15, 0, 0.26, 0.95, 0.42, 0.02); g.blk(k * 0.5, 1.1, 0, 0.32, 0.08, 0.48, 0.015); }
        g.c(1).m('clock_iron_green'); for (const k of [-1, 1]) g.blk(k * 0.5, 1.18, 0, 0.14, 0.1, 0.2, 0.01);
        g.m('clock_brass'); xAxis(g, 0, 1.3, 0, () => g.lathe([[0, -0.6], [0.04, -0.6], [0.05, -0.42], [0.1, -0.1], [0.1, 0.1], [0.05, 0.42], [0.04, 0.6], [0, 0.6]], { seg: 12 }));
        g.bb(0, 1.3, 0, 0.22, 0.22, 0.22, 0.03);
        g.in(0, 1.3, 0, [0.55, 0, 0], () => g.in(0, -0.6, 0, 0, () => scopeTube(g, 1.3, 0.075, { finder: false })));
        g.in(0.28, 1.3, 0, HP, () => { g.m('clock_brass'); hoop(g, 0.24, 0.28, -0.01, 0.01, 28); for (let i = 0; i < 6; i++) g.in(0, 0, 0, [0, 0, i * 1.047], () => g.bb(0.13, 0, 0, 0.24, 0.02, 0.015, 0)); });
      });
    });
  }
  // low tabletop orrery on a drum
  {
    const s = spot(285, 8.6, 0.6, 1.0);
    if (s) {
      R.post(s.x, s.z, 0.55, 1.4);
      R.geo((g) => g.in(s.x, 0, s.z, 0, () => {
        g.m('trim').c(0.62, 0.6, 0.58).lathe([[0.55, 0], [0.55, 0.12], [0.45, 0.2], [0.4, 0.6], [0.52, 0.72], [0.52, 0.8], [0, 0.8]], { seg: 12, flat: true }); g.c(1);
        g.in(0, 0.81, 0, [-HP, 0, 0], () => gear(g, 30, 0.02, 0.02, { cheap: true, mat: 'clock_brass_old' }));
      }));
      R.prop('clock_orrery', s.x, 0.82, s.z, 0.7, { s: 1.5 });
    }
  }
  { const s = spot(5, 8.5, 0.5, 1.0); if (s) R.prop('clock_globe', s.x, 0, s.z, 1); }

  // ---- instrument chest by the stair
  {
    const s = spot(80, 8.4, 1.0, 0.8) || spot(0, 8.4, 1.0, 0.8);
    if (s) R.at(s.x, 0, s.z, yawIn(s.a), () => {
      R.prop('chest', -0.35, 0, 0, 0);
      R.prop('crate', 0.7, 0, -0.05, 0.2, { s: 0.7 });
      R.breakable('bottle', 0.62, 0.56, 0.02, 0, { tint: [0.3, 0.4, 0.6] }); R.breakable('jar', 0.8, 0.56, -0.15, 0, { tint: [0.6, 0.45, 0.2], s: 0.8 });
      R.movable('tome', -0.5, 0.55, 0, 0.3, { tint: [0.1, 0.13, 0.35] });
      const fs = candles(R, -0.1, 0.55, 0.02, { light: false, interact: false });
      const l = R.light(-0.1, 1.1, 0.3, { i: 5, r: 6, color: AMBER, mode: 'night', flicker: 0.1 });
      glows.push(R.flame(fs, { light: l }));
    });
  }

  // ---- further telescopes filling the rim
  for (const [x, z, a] of foreign) stand(x - Math.cos(a) * 1.3, z - Math.sin(a) * 1.3, yawOut(a));
  for (let i = 0; i < 24 && n < 14; i++) {
    const s = spot(80 + i * 12.3, 9.8, 0.5, 1.0, 5); if (!s) continue;
    scope(s.x, s.z, yawOut(s.a) + (rnd() - 0.5) * 0.6);
  }
  // a low lantern post beside the great refractor
  if (G) for (const d of [24, -24, 32, -32, 40, -40, 16, -16]) {
    const p = pol(G.a + A(d), 5.4);
    if (!free(p[0], p[2], 0.2)) continue;
    taken.push([p[0], p[2], 0.8]); R.post(p[0], p[2], 0.15, 1.2);
    R.geo((g) => { g.m('clock_iron_green').lathe([[0.16, 0], [0.16, 0.06], [0.06, 0.15], [0.035, 0.3], [0.03, 0.9], [0.1, 0.95], [0.1, 0.98], [0, 0.98]], { x: p[0], z: p[2], seg: 10 }); });
    lamp(p[0], 0.98, p[2], 10, 1.6, 8);
    break;
  }
  // overflow standing places for a full class
  for (let i = 0; i < 40 && stands.length < 26; i++) {
    const a = A(70 + i * 37), p = pol(a, 3.2 + (i % 5) * 1.3);
    if (free(p[0], p[2], -0.3) && core.d(p[0], p[2]) > 1) stand(p[0], p[2], yawOut(a));
  }

  // gentle moonlight fill so brass reads after dark
  for (const d of [120, 210, 300]) { const p = pol(A(d), 6, 4.5); R.light(p[0], p[1], p[2], { mode: 'night', i: 8, r: 13, color: MOON, flicker: 0, size: 3 }); }
  // lamps only show after dusk
  R.update((dt, t, W) => {
    const k = Math.round((W.ctx?.world?.night ?? 1) * 10) / 10;
    for (const it of glows) { const v = it.manual != null ? 1 : k; for (const s of it.flames) if (s.on !== v) { s.on = v; W.R?.writeSprite(s); } }
  });

  R.cell.dbg = `deck scopes ${n} stands ${stands.length} great ${G ? [G.x, G.z].map((v) => v.toFixed(1)) : 'none'}`;
  if (G) {
    R.view(cams[0], [G.x, 1.9, G.z], 66);
    R.view([1.8, 4.2, 2.2], [-4, 0.6, -3.5], 76);
    R.view(cams[1], [G.x, 2.3, G.z], 64);
  } else { R.view(pol(A(75), 4.2, 2.3), pol(A(260), 6, 1.3), 72); R.view(pol(A(200), 7.5, 3.2), pol(A(330), 4, 0.8), 72); }
}

export default {
  style: () => ({ floor: W_CASTLE.on ? 'none' : 'flags_small' }),
  look: { min: 0.6, base: [0.02, 0.024, 0.035] },
  reroute: true, fixtures: false, build,
};
