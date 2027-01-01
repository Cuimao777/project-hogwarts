// The belfry: a heavy oak bell cage whose bronze bells swing when `bell:ring` fires.
import { TAU, clamp, lerp, curve, v3, smoothstep, opening, shift, offset2, corbel, wallShaft, candles, candle, cobwebs, table, steps, archPts } from '../../lib.js';
import { PI, HP, AMBER, MOON, tpl, put, coreOf, winOutline, zAxis, xAxis, hoop, ringY, discZ, stroke, starZ, timber, brace, knee, coil, finial, bell, clapper, roman, hangLamp, bracketLamp, standLamp, woodRail, railCol, flight, deck, ease } from './common.js';

// ---------------------------------------------------------------- ringing state (shared by the event hook and the movers)
export const RING = { t0: -1e3, dur: 0, kind: 'hour', amp: 1, now: 0, pending: null, count: 0 };
export function ring(e = {}, now = RING.now) {
  const kind = e.kind || 'hour';
  const n = { hour: clamp((((e.hour ?? 3) | 0) + 11) % 12 + 1, 1, 6), lesson_start: 3, lesson_end: 3, curfew: 4, alarm: 8 }[kind] || 3;
  const gap = kind === 'alarm' ? 0.9 : kind.startsWith?.('lesson') ? 1.5 : 2.6;
  const dur = e.duration || Math.max(8, n * gap + 4);
  const live = envelope(now);
  // keep phase continuous if already swinging
  if (live > 0.05) { RING.dur = now - RING.t0 + dur; RING.kind = kind; }
  else { RING.t0 = now; RING.dur = dur; RING.kind = kind; }
  RING.amp = kind === 'alarm' ? 1.15 : 1; RING.count++;
}
function envelope(t, delay = 0) {
  const e = t - RING.t0 - delay; if (e < 0) return 0;
  const up = ease(e / 2.5), down = e > RING.dur ? Math.exp(-(e - RING.dur) / 2.6) : 1;
  const v = up * down; return v < 0.004 ? 0 : v;
}
export function hookBells(W, ctx, extra) {
  RING.now = ctx.clock.time;
  ctx.events.on('bell:ring', (e) => { RING.now = ctx.clock.time; ring(e || {}, ctx.clock.time); extra?.(W, e || {}); });
  W.api.ringBells = (kind = 'hour', duration) => ctx.events.emit('bell:ring', { kind, duration, hour: Math.floor(ctx.world.hour), source: 'interiors' });
}

// ---------------------------------------------------------------- bell assembly
/** Swinging bell. Pivot at origin, axle along X, bell hangs down -Y. */
function bellAssembly(g, r, span, o = {}) {
  const drop = r * 0.42 + (o.hang || 0); // crown below the pivot
  g.in(0, -drop, 0, 0, () => {
    bell(g, r, { mat: o.mat || 'clock_bronze' });
    // canons
    g.m(o.mat || 'clock_bronze');
    for (let i = 0; i < 4; i++) g.in(0, 0, 0, (i / 4) * TAU + PI / 4, () => g.tube([[r * 0.08, r * 0.16, 0], [r * 0.26, r * 0.17, 0], [r * 0.3, r * 0.08, 0], [r * 0.26, -0.02, 0]], r * 0.035, { seg: 6 }));
    g.cyl(0, -0.02, 0, r * 0.1, r * 0.1, r * 0.25, 8);
  });
  // headstock
  const hw = span / 2 - 0.12, hh = r * 0.5, hd = r * 0.42;
  g.m('clock_timber');
  g.prism([[-hw, -hh * 0.25], [-r * 0.75, -hh * 0.3], [-r * 0.5, -drop + r * 0.12], [r * 0.5, -drop + r * 0.12], [r * 0.75, -hh * 0.3], [hw, -hh * 0.25], [hw, hh * 0.3], [r * 0.6, hh * 0.75], [-r * 0.6, hh * 0.75], [-hw, hh * 0.3]], -hd / 2, hd / 2, { bevel: 0.02 });
  g.m('clock_iron');
  for (const s of [-1, 1]) {
    for (const x of [0.22, 0.42]) { g.bb(s * r * x, (hh * 0.75 - drop) / 2 + r * 0.05, 0, r * 0.06, hh * 0.75 + drop, hd + 0.04, 0.008); g.cyl(s * r * x, hh * 0.75, 0, r * 0.04, r * 0.04, r * 0.08, 6); }
    g.bb(s * (hw - 0.14), 0.01, 0, 0.08, hh * 0.6, hd + 0.04, 0.008);
    xAxis(g, s * hw, 0, 0, () => g.cyl(0, -0.25, 0, 0.06 + r * 0.02, 0.06 + r * 0.02, 0.5, 10, 3));
  }
  const wr = o.wheel || r * 1.25, wx = (o.side || 1) * (o.wx || hw - 0.1);
  if (o.lever) {
    // chiming lever: an iron-shod arm reaching toward local -Z (world +X)
    const L = o.lever, d = o.ldir || -1;
    g.m('clock_timber'); timber(g, [wx, 0.05, -d * 0.3], [wx, 0.05 + L * 0.12, d * L], 0.1, 0.14);
    g.m('clock_iron'); g.bb(wx, 0.05, 0, 0.14, hh * 0.5, hd + 0.06, 0.01);
    g.rod([wx, hh * 0.7, 0], [wx, 0.1 + L * 0.1, d * L * 0.8], 0.018, 0.018, 5, false);
    g.rod([wx, hh * 0.3, 0], [wx, hh * 0.75, 0], 0.03, 0.03, 6);
    g.in(wx, 0.05 + L * 0.12, d * L, [0, 0, HP], () => g.torus(0, 0, 0, 0.06, 0.015, 10, 4));
    return drop;
  }
  // wheel
  g.in(wx, 0, 0, HP, () => {
    g.m('clock_timber');
    for (const z of [-0.05, 0.05]) hoop(g, wr - 0.1, wr, z - 0.015, z + 0.015, 40);
    g.m('clock_timber_dark'); hoop(g, wr - 0.12, wr - 0.06, -0.05, 0.05, 40);
    g.m('clock_timber');
    for (let i = 0; i < 6; i++) g.in(0, 0, 0, [0, 0, (i / 6) * TAU + 0.3], () => g.bb(wr / 2, 0, 0, wr - 0.1, 0.07 + r * 0.03, 0.06, 0.01));
    g.m('clock_rope'); hoop(g, wr - 0.07, wr - 0.035, -0.02, 0.02, 24, 0, PI * 1.1, (o.side || 1) > 0 ? -0.2 : PI - PI * 1.1 + 0.2);
    g.m('clock_iron'); zAxis(g, 0, 0, 0, () => g.cyl(0, -0.08, 0, 0.14, 0.14, 0.16, 10, 3));
  });
  return drop;
}

function sally(g, len, col) {
  // rope hanging from origin down `len`, with a woollen sally near the end
  g.m('clock_rope').cyl(0, -len, 0, 0.016, 0.016, len + 1.2, 6, 0);
  const y = -len + 0.75;
  const n = 9;
  for (let i = 0; i < n; i++) {
    g.m(i % 3 === 0 ? 'burlap' : i % 3 === 1 ? col : 'wool_brown');
    const a = i / n, b = (i + 1) / n, R_ = (t) => 0.018 + 0.03 * Math.sin(Math.min(1, t * 1.0) * PI) ** 0.5;
    g.lathe([[R_(a), y + a * 0.85], [R_((a + b) / 2) + 0.004, y + ((a + b) / 2) * 0.85], [R_(b), y + b * 0.85]], { seg: 8, smooth: true });
  }
  g.m('clock_rope'); g.tube(curve(10, (t) => [Math.sin(t * TAU) * 0.07, -len + 0.12 - Math.cos(t * TAU) * 0.12 + 0.0, 0]), 0.014, { seg: 5 });
}

// ---------------------------------------------------------------- build
function build(R) {
  const core = coreOf(R), H = R.h, X0 = R.x0, X1 = R.x1, Z0 = R.z0, Z1 = R.z1;
  const EAVE = 14.2;

  // ================================================================ roof & masonry
  R.geo((g) => {
    // boarded pyramidal roof
    const apex = [0, H, 0], C = [[X0, EAVE, Z0], [X1, EAVE, Z0], [X1, EAVE, Z1], [X0, EAVE, Z1]];
    g.m('planks_dark').ao(0.7);
    for (let i = 0; i < 4; i++) { const a = C[i], b = C[(i + 1) % 4]; let n = v3.norm(v3.cross(v3.sub(b, a), v3.sub(apex, a))); if (n[1] > 0) n = v3.scale(n, -1); g.face(a, b, apex, null, n, [[0, 0], [12.4, 0], [6.2, 7]]); }
    g.ao(1).m('clock_timber_dark');
    const dn = (p, d = 0.2) => [p[0], p[1] - d, p[2]];
    for (let i = 0; i < 4; i++) {
      const a = C[i], b = C[(i + 1) % 4];
      timber(g, dn(v3.lerp(a, b, 0.02), 0.1), dn(v3.lerp(a, b, 0.98), 0.1), 0.4, 0.4); // wall plate
      timber(g, dn(a), dn(apex, 0.3), 0.32, 0.4);
      for (let k = 1; k < 12; k++) { const p = v3.lerp(a, b, k / 12), q = v3.lerp(p, apex, 0.9); g.jit(0.2); timber(g, dn(p, 0.12), dn(q, 0.12), k === 6 ? 0.3 : 0.14, k === 6 ? 0.36 : 0.2, { caps: false }); }
      for (const t of [0.3, 0.6]) timber(g, dn(v3.lerp(a, apex, t), 0.3), dn(v3.lerp(b, apex, t), 0.3), 0.22, 0.26);
    }
    g.c(1);
    // tie beams with king post and raking struts
    const ty = EAVE - 0.1;
    for (const s of [-3.6, 3.6]) {
      timber(g, [X0, ty, s], [X1, ty, s], 0.4, 0.5); timber(g, [s, ty + 0.02, Z0], [s, ty + 0.02, Z1], 0.38, 0.46);
      const roofAt = (x, z) => EAVE + (H - EAVE) * (1 - Math.max(Math.abs(x), Math.abs(z)) / 6.2);
      for (const q of [-3.6, 3.6]) { timber(g, [s, ty, q], [s, roofAt(s, q), q], 0.3); for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const ex = s + dx * 1.6 * (Math.sign(s) === dx ? 0.8 : 1), ez = q + dz * 1.6 * (Math.sign(q) === dz ? 0.8 : 1); timber(g, [s, ty + 0.3, q], [ex, roofAt(ex, ez) - 0.25, ez], 0.16, 0.18); } }
      for (const e of [-1, 1]) {
        knee(g, [e * 6.05, ty - 1.8, s], [e * 4.4, ty - 0.2, s], 0.26, 0.3); knee(g, [s, ty - 1.8, e * 6.05], [s, ty - 0.2, e * 4.4], 0.26, 0.3);
        g.m('trim'); g.in(e * 6.2, 0, s, -e * HP, () => corbel(g, 0, ty - 1.75, 0.5, 0.7, 0.4)); g.in(s, 0, e * 6.2, e > 0 ? PI : 0, () => corbel(g, 0, ty - 1.75, 0.5, 0.7, 0.4)); g.m('clock_timber_dark');
      }
    }
    timber(g, [-3.6, ty + 1.2, -3.6], [3.6, ty + 1.2, 3.6], 0.25, 0.3); timber(g, [-3.6, ty + 1.25, 3.6], [3.6, ty + 1.25, -3.6], 0.25, 0.3);
    g.lathe([[0, ty + 0.2], [0.15, ty + 0.4], [0.3, ty + 0.7], [0.18, ty + 0.95], [0.24, ty + 1.0], [0.24, H]], { seg: 8, flat: true });

    // masonry: corner shafts, string courses, blind arcading
    g.m('trim');
    for (const [x, z] of [[X0, Z0], [X1, Z0], [X0, Z1], [X1, Z1]]) {
      g.lathe([[0.62, 0], [0.62, 0.6], [0.45, 0.8], [0.4, 1.0], [0.4, EAVE - 1.4], [0.55, EAVE - 1.0], [0.7, EAVE - 0.6], [0.7, EAVE]], { x, z, seg: 12 });
      for (const [dx, dz] of [[0.42, 0.12], [0.12, 0.42]]) g.cyl(x - Math.sign(x) * dx, 0.8, z - Math.sign(z) * dz, 0.1, 0.1, EAVE - 2, 8, 0);
    }
    for (const w of R.windows) g.in(w.x, 0, w.z, w.yaw, () => {
      g.m('trim');
      g.mould(-6.2, 6.2, 12.75, 'string', 0.16, 0.24); g.mould(-6.2, 6.2, 2.6, 'string', 0.12, 0.2);
      for (const s of [-1, 1]) {
        for (const dx of [-0.6, 0.6]) {
          const cx = s * 4.1 + dx, pts = shift(opening('lancet', 0.95, 5.2, 6), cx, 6.4);
          g.m('trim').c(0.95); g.wallHole(cx - 0.6, cx + 0.6, 6.3, 11.9, pts, 0.14, { depth: 0.14, aoIn: 0.55, bottom: true });
          g.archMould(pts, 'archivoltS', 0.08, 0.05, 0.14);
          g.m(R.style.wall).c(0.75).ao(0.75); g.fill(pts, 0.01); g.ao(1);
        }
        g.m('trim').c(1); g.mould(s * 4.1 - 1.25, s * 4.1 + 1.25, 6.12, 'slab', 0.22, 0.18); g.mould(s * 4.1 - 1.25, s * 4.1 + 1.25, 11.9, 'string', 0.22, 0.18);
        for (const e of [-1, 1]) g.bx(s * 4.1 + e * 1.2 - 0.01, 6.3, 0, s * 4.1 + e * 1.2 + 0.01, 11.9, 0.14);
      }
    });
  });

  // ================================================================ louvres
  for (const w of R.windows) R.onWall(w, () => R.geo((g) => g.in(0, w.sill, 0, 0, () => {
    const o = winOutline(R, w), hw = w.w / 2 - 0.02, zc = -0.32;
    g.m('trim'); g.archMould(o.pts, 'archivolt', 0.4, 0.2);
    g.bmm(-o.w / 2 - 0.3, -0.22, -0.1, o.w / 2 + 0.3, 0.02, 0.22, 0.03);
    // frame
    const inner = o.pts.map(([x, y]) => [x * (w.w / o.w) * 0.99, y * 0.995]);
    g.m('clock_timber_dark'); g.band(offset2(inner, -0.14), inner, zc - 0.25, zc + 0.22);
    const spring = o.spring;
    timber(g, [0, 0, zc], [0, o.h - 0.3, zc], 0.16, 0.4);
    for (const y of [0.08, 2.9, spring]) timber(g, [-hw, y, zc], [hw, y, zc], 0.4, 0.16);
    // slats: skip a clear light at walkway eye height
    for (let y = 0.5; y < o.h - 0.7; y += 0.72) {
      if (y > 2.9 && y < 4.9) continue;
      const half = Math.min(hw, o.half(y + 0.25) * (w.w / o.w)) - 0.08; if (half < 0.3) break;
      for (const s of [-1, 1]) {
        g.m('clock_timber_grey').jit(0.3, 0.8);
        const len = half - 0.08;
        g.in(s * (0.08 + len / 2), y, zc, [-0.55, 0, 0], () => g.bb(0, 0, 0, len, 0.04, 0.56, 0.012));
      }
    }
    g.c(1);
    // guard bars across the clear light
    g.m('clock_iron'); for (const y of [3.4, 4.0]) g.rod([-hw, y, zc + 0.15], [hw, y, zc + 0.15], 0.02, 0.02, 6);
  })));

  // ================================================================ bell frame
  // Two great trusses stand in YZ planes. Bells pivot about X and swing along Z, so that
  // anyone arriving from the stair sees every bell in profile through the open front truss.
  const KX = -4.2, FX = -0.7, BXC = (KX + FX) / 2, SPAN = FX - KX;
  const ZA = -4.5, ZM = 0.9, ZB = 4.3;           // post lines: wide bay ZA..ZM, narrow bay ZM..ZB
  const Y1 = 8.0, Y2 = 11.9, LOW = 3.4;
  const ZU = [-4.5, -1.8, 0.9, 4.3];             // upper studs
  const bells = [
    { z: (ZA + ZM) / 2, y: Y1, r: 1.25, amp: 0.36, col: 'wool_red', big: true, bay: [ZA, ZM] },
    { z: (ZM + ZB) / 2, y: Y1, r: 0.8, amp: 0.36, col: 'wool_blue', bay: [ZM, ZB] },
    { z: (ZU[0] + ZU[1]) / 2, y: Y2, r: 0.62, amp: 0.42, upper: true, bay: [ZU[0], ZU[1]] },
    { z: (ZU[1] + ZU[2]) / 2, y: Y2, r: 0.58, amp: 0.45, upper: true, bay: [ZU[1], ZU[2]] },
    { z: (ZU[2] + ZU[3]) / 2, y: Y2, r: 0.7, amp: 0.55, col: 'wool_green', bay: [ZU[2], ZU[3]] },
  ];
  // side -1 puts the wheel toward the back truss; ropes drop on the +Z side of each wheel
  bells.forEach((b, i) => { b.i = i; b.x = BXC; b.side = -1; b.wheel = b.r * (b.big ? 1.08 : 1.12); b.wx = SPAN / 2 - 0.3; b.hang = b.big ? 0.2 : b.y === Y1 ? 0.35 : 0.3; if (!b.big) b.amp *= 0.8; b.per = 1.6 + b.r * 1.5; b.delay = [0.9, 0.5, 0.2, 0, 0.35][i]; b.ph = i * 1.9; });
  const angle = (b, t) => { const e = envelope(t, b.delay); return e ? Math.sin(((t - RING.t0) / b.per) * TAU + b.ph) * b.amp * e * Math.min(1.1, RING.amp) : 0; };

  for (const x of [KX, FX]) for (const z of [ZA, ZM, ZB]) R.solid(x, z, 0.6, 0.6, 6, 0);

  R.geo((g) => {
    const D = 'clock_timber_dark', M = 'clock_timber';
    const T = (a, b, w, h = w, mat = M) => { g.m(mat).jit(0.2); timber(g, a, b, w, h); };
    const iron = (x, y, z, sx, sy, sz) => { g.m('clock_iron').c(1); g.bb(x, y, z, sx, sy, sz, 0.01); };
    const bearingAt = (x, y, z) => { iron(x, y - 0.17, z, 0.5, 0.08, 0.9); iron(x, y - 0.04, z, 0.3, 0.28, 0.42); g.m('clock_brass_old'); xAxis(g, x, y, z, () => g.cyl(0, -0.17, 0, 0.13, 0.13, 0.34, 10, 3)); };
    for (const x of [KX, FX]) {
      const front = x === FX;
      for (const z of [ZA, ZM, ZB]) {
        g.m('trim').c(0.65); g.blk(x, 0, z, 0.86, 0.45, 0.86, 0.04, { skip: 'y' }); g.blk(x, 0.45, z, 0.7, 0.14, 0.7, 0.03);
        T([x, 0.55, z], [x, Y2 + 0.1, z], 0.54, 0.54, D);
        for (const y of [0.9, LOW - 0.55, Y1 - 1.6, Y2 - 1.4]) iron(x, y, z, 0.58, 0.12, 0.58);
        g.m(D); finial(g, x, Y2 + 0.1, z, 0.34, 8);
      }
      T([x, Y1 - 0.2, ZU[1]], [x, Y2 - 0.3, ZU[1]], 0.4, 0.4, D);
      // sill girder and head girders
      T([x, LOW, front ? ZM - 0.4 : ZA - 0.5], [x, LOW, ZB + 0.5], 0.4, 0.46, D);
      for (const y of [Y1, Y2]) { T([x, y - 0.4, ZA - 0.55], [x, y - 0.4, ZB + 0.55], 0.4, 0.42, D); }
      if (!front) T([x, Y1 - 0.78, ZA], [x, Y1 - 0.78, ZB], 0.32, 0.3, M);
      // arched braces under the sill
      g.m(D);
      for (const [a, b] of front ? [[ZM, ZB]] : [[ZA, ZM], [ZM, ZB]]) { const m = Math.min(1.5, (b - a) * 0.35); knee(g, [x, LOW - 1.5, a + 0.25], [x, LOW - 0.22, a + m], 0.24, 0.28); knee(g, [x, LOW - 1.5, b - 0.25], [x, LOW - 0.22, b - m], 0.24, 0.28); }
      for (const b of bells) {
        const [a, c] = b.bay, hy = b.y - 0.4, lo = (b.y === Y1 ? LOW : Y1 - 0.4) + 0.2, under = hy - (b.y === Y1 && !front ? 0.5 : 0.2);
        bearingAt(x, b.y, b.z);
        for (const s of [-0.6, 0.6]) iron(x, hy - (front || b.y !== Y1 ? 0 : 0.15), b.z + s, 0.44, b.y === Y1 && !front ? 0.85 : 0.48, 0.09);
        if (front) {
          // short corner struts only, keeping the swing in full view
          const m = Math.min(0.9, (c - a) * 0.2);
          T([x, under - m * 1.3, a + 0.2], [x, under, a + 0.2 + m], 0.24, 0.28);
          T([x, under - m * 1.3, c - 0.2], [x, under, c - 0.2 - m], 0.24, 0.28);
        } else {
          for (const s of [-1, 1]) T([x, lo, s < 0 ? a + 0.35 : c - 0.35], [x, under, b.z + s * 0.3], 0.24, 0.28);
        }
      }
      if (!front) { T([x, 0.8, ZM + 0.3], [x, LOW - 0.25, ZB - 0.3], 0.2, 0.24); }
    }
    // cross ties between the trusses
    for (const z of [ZA, ZM, ZB]) {
      for (const y of [LOW, Y1 - 0.44, Y2 - 0.44]) T([KX - 0.5, y, z], [FX + 0.5, y, z], 0.38, 0.44, D);
      g.m(D);
      for (const [y, m] of [[LOW, 1.2], [Y1 - 0.44, 1.3], [Y2 - 0.44, 1.1]]) { knee(g, [KX + 0.25, y - m - 0.2, z], [KX + 0.25 + m, y - 0.2, z], 0.22, 0.26); knee(g, [FX - 0.25, y - m - 0.2, z], [FX - 0.25 - m, y - 0.2, z], 0.22, 0.26); }
      if (z !== ZM) { T([KX + 0.3, LOW + 0.25, z], [FX - 0.3, Y1 - 0.7, z], 0.2, 0.24); T([FX - 0.3, LOW + 0.25, z], [KX + 0.3, Y1 - 0.7, z], 0.2, 0.24); }
      // stays to the west wall and up to the roof
      if (z !== ZM) for (const y of [LOW, Y1 - 0.44]) { T([X0, y, z], [KX, y, z], 0.34, 0.4, D); g.m('trim').c(0.8); g.in(X0, 0, z, HP, () => corbel(g, 0, y - 0.2, 0.6, 0.8, 0.5)); }
      for (const x of [KX, FX]) T([x, Y2 + 0.3, z], [x, EAVE - 0.4, z], 0.3, 0.3, D);
    }
    T([KX, Y2 - 0.44, ZU[1]], [FX, Y2 - 0.44, ZU[1]], 0.3, 0.36, D);
    for (const x of [KX, FX]) T([x, EAVE - 0.45, Z0], [x, EAVE - 0.45, Z1], 0.32, 0.38, D);
    // crown over the frame
    for (const z of [ZA, ZB]) for (const x of [KX, FX]) T([x, Y2 - 0.2, z], [BXC, 13.3, z], 0.22, 0.26, D);
    T([BXC, 13.3, ZA - 0.4], [BXC, 13.3, ZB + 0.4], 0.28, 0.32, D);
    g.c(1);
  });

  // ================================================================ bells
  R.update((dt, t) => { RING.now = t; });
  const pull = (W, b) => {
    const ctx = W.ctx; if (!ctx) { ring({ kind: 'hour' }); return; }
    const pos = R.toWorld(b.x, b.y - 1, b.z);
    ctx.events.emit('bell:ring', { kind: b.big ? 'hour' : 'lesson_start', hour: 4, source: 'gameplay', position: pos });
    ctx.particles?.emit({ position: R.toWorld(BXC, 8, 0), count: 60, box: [2, 2, 4], speed: 0.3, velocity: [0, -0.4, 0], life: 6, size: 0.018, color: [0.9, 0.8, 0.65], alpha: 0.6, intensity: 0.6, gravity: 0.08, turbulence: 0.5 });
  };
  for (const b of bells) {
    const drop = b.r * 0.42 + b.hang, o1 = { rx: 0 }, o2 = { rx: 0 };
    R.mover(b.x, b.y, b.z, 0, (g) => bellAssembly(g, b.r, SPAN - 0.3, { wheel: b.wheel, side: b.side, wx: b.wx, hang: b.hang }), (t) => { RING.now = t; o1.rx = angle(b, t); return o1; }, { shadow: b.y === Y1, pad: 2.5 });
    R.mover(b.x, b.y, b.z, 0, (g) => g.in(0, -drop, 0, 0, () => clapper(g, b.r)), (t) => { const a = angle(b, t), a2 = angle(b, t - b.per * 0.2); o2.rx = a + clamp((a - a2) * 0.8, -0.4, 0.4); return o2; }, { pad: 2.5 });
    if (b.upper) continue;
    // rope leaves the wheel on the side away from its neighbour
    const dir = b.y === Y2 ? -1 : 1, rx = b.x - b.wx, rz = b.z + dir * (b.wheel - 0.05), gy = 3.2, endY = 0.6, len = gy - endY, o3 = { y: 0 };
    R.geo((g) => {
      g.m('clock_rope').rod([rx, b.y, rz], [rx, gy, rz], 0.018, 0.018, 5, false);
      g.m('clock_timber_dark'); timber(g, [KX, LOW, rz], [rx + 0.15, LOW, rz], 0.16, 0.2); g.bb(rx, gy + 0.12, rz, 0.22, 0.26, 0.22, 0.02);
      g.m('clock_brass_old').torus(rx, gy - 0.02, rz, 0.06, 0.025, 10, 4);
      g.m('wicker').c(0.7, 0.6, 0.48); g.lathe([[0.5, 0], [0.5, 0.03], [0.47, 0.04], [0, 0.04]], { x: rx + 0.5, z: rz, seg: 20 });
      g.m(b.col).c(1); ringY(g, 0.36, 0.42, 0.035, 0.046, 20, { x: rx + 0.5, z: rz });
    });
    R.mover(rx, gy, rz, b.i, (g) => sally(g, len, b.col), (t) => { o3.y = (1 - Math.cos(angle(b, t) * 1.6)) * b.wheel * 1.2; return o3; },
      { pad: 2, use: (m, c, W) => pull(W, b), useY: -len + 1.1, prompt: '敲钟 Ring the bells', r: 0.45, tags: ['bell'] });
    R.seat(rx + 0.55, rz, -HP, 'stand');
  }
  // chiming frame for the two upper bells, in the plane of the front truss
  {
    const cx = FX, cz = (ZM + ZB) / 2;
    R.solid(cx, cz, 0.4, 1.3, 1.8);
    R.geo((g) => g.in(cx, 0, cz, HP, () => {
      g.m('oak_dark');
      for (const s of [-0.55, 0.55]) { timber(g, [s, 0, 0], [s, 2.2, 0], 0.12, 0.12); timber(g, [s, 0.05, -0.25], [s, 0.05, 0.25], 0.1); finial(g, s, 2.2, 0, 0.1); }
      for (const y of [0.5, 1.95, 2.15]) timber(g, [-0.65, y, 0], [0.65, y, 0], 0.1, 0.12);
      [-0.2, 0.2].forEach((x, i) => {
        const px = cz - ZM - 0.33 - i * 0.04; // local +X runs toward -Z
        const path = [[x, 2.15, 0], [x, LOW - 0.3, 0], [px, LOW - 0.3 - i * 0.04, -0.1], [px, Y2 - 0.6, -0.1]];
        g.m('clock_rope'); for (let k = 0; k < path.length - 1; k++) g.rod(path[k], path[k + 1], 0.012, 0.012, 4, false);
        g.m('clock_iron'); for (const k of [1, 2]) g.ball(...path[k], 0.04, 6);
        g.m('clock_rope').rod([x, 1.95, 0], [x, 0.55, 0], 0.012, 0.012, 4, false);
        g.m('walnut').lathe([[0.015, 1.0], [0.035, 1.05], [0.035, 1.3], [0.015, 1.35]], { x, seg: 8 });
        g.m('clock_brass').bb(x, 1.95, 0.06, 0.16, 0.07, 0.02, 0.005);
      });
    }));
    R.use(cx + 0.1, 1.2, cz, '奏钟 Chime the bells', (c, s, W) => pull(W, bells[2]), { id: 'chime', r: 0.6, tags: ['bell'] });
  }
  // ================================================================ walkway: north and east galleries, stair up the south wall
  const WY = 4.7, WD = 1.2;
  const walk = (x0, z0, x1, z1, alongX) => { R.floor(x0, z0, x1, z1, WY, { th: 0.25 }); R.geo((g) => deck(g, x0, z0, x1, z1, WY, { alongX, mat: 'wood_raw', tint: 0.75 })); };
  const rail = (pts) => { for (let i = 0; i < pts.length - 1; i++) railCol(R, pts[i], pts[i + 1]); R.geo((g) => woodRail(g, pts, { cross: true, mat: 'clock_timber' })); };
  const xe = X1 - WD, zn = Z0 + WD, zs = Z1 - WD, nEnd = -5.2, sEnd = 3.4;
  walk(nEnd, Z0, X1, zn, true);
  walk(xe, zn, X1, Z1, false);
  walk(sEnd, zs, xe, Z1, true);
  rail([[nEnd, WY, Z0 + 0.05], [nEnd, WY, zn - 0.06], [xe + 0.06, WY, zn - 0.06], [xe + 0.06, WY, zs + 0.06], [sEnd, WY, zs + 0.06]]);
  const sa = [-3.2, 0, Z1 - WD / 2 - 0.02], sb = [sEnd, WY, Z1 - WD / 2 - 0.02];
  const sd = flight(R, sa, sb, WD - 0.12, { sides: [] });
  const inS = sd(1)[0][2] < sa[2] ? sd(1) : sd(-1);
  for (let i = 1; i < 8; i++) { const u = v3.lerp(inS[0], inS[1], i / 8), v = v3.lerp(inS[0], inS[1], (i + 1) / 8); railCol(R, u, v, 1.1 + v[1] - u[1]); }
  R.geo((g) => {
    steps(g, sa, sb, WD - 0.18, { wood: true, open: true, mat: 'oak', rise: 0.21 });
    woodRail(g, [[inS[0][0] + 0.4, 0.3, inS[0][2]], inS[1]], { every: 1.6 });
    g.m('clock_timber_dark');
    for (const t of [0.4, 0.7]) { const p = v3.lerp(inS[0], inS[1], t); timber(g, [p[0], 0, p[2] + 0.05], [p[0], p[1] - 0.15, p[2] + 0.05], 0.2); }
    timber(g, [nEnd, WY - 0.2, zn], [xe, WY - 0.2, zn], 0.16, 0.38); timber(g, [xe, WY - 0.2, zn], [xe, WY - 0.2, zs], 0.16, 0.38); timber(g, [sEnd, WY - 0.2, zs], [xe, WY - 0.2, zs], 0.16, 0.38); timber(g, [nEnd, WY - 0.2, Z0], [nEnd, WY - 0.2, zn], 0.16, 0.38);
    const br = (x, z, dx, dz) => { g.m('clock_timber_dark'); timber(g, [x + dx * 0.1, WY - 1.6, z + dz * 0.1], [x + dx * 0.1, WY - 0.25, z + dz * 0.1], 0.2); knee(g, [x + dx * 0.15, WY - 1.5, z + dz * 0.15], [x + dx * (WD - 0.1), WY - 0.36, z + dz * (WD - 0.1)], 0.15, 0.18); g.m('trim'); g.in(x, 0, z, Math.atan2(dx, dz), () => corbel(g, 0, WY - 1.6, 0.32, 0.45, 0.3)); };
    for (const x of [-5.0, -2.7, 2.7, 5.2]) br(x, Z0, 0, 1);
    for (const z of [-2.7, 5.4]) br(X1, z, -1, 0);
    br(3.6, Z1, 0, -1);
    // iron hangers from the roof carry the long spans
    g.m('clock_iron');
    for (const [x, z] of [[-2.4, zn - 0.06], [2.4, zn - 0.06], [xe + 0.06, zn - 0.06], [xe + 0.06, -2.6], [xe + 0.06, 3.4], [xe + 0.06, zs + 0.06]]) { g.rod([x, WY, z], [x, EAVE - 0.3, z], 0.02, 0.02, 5, false); g.cyl(x, WY + 1.25, z, 0.035, 0.035, 0.16, 6, 3); }
    g.m('clock_timber_dark');
    timber(g, [xe + 0.06, EAVE - 0.3, Z0], [xe + 0.06, EAVE - 0.3, Z1], 0.24, 0.3); timber(g, [X0, EAVE - 0.32, zn - 0.06], [X1, EAVE - 0.32, zn - 0.06], 0.24, 0.3);
  });
  for (const t of [0.4, 0.7]) { const p = v3.lerp(inS[0], inS[1], t); R.post(p[0], p[2] + 0.05, 0.12, 2, { shadow: false }); }

  // ================================================================ furnishings
  // a retired bell on chocks in the north-east corner
  {
    const x = 3.9, z = -2.6;
    R.post(x, z, 0.9, 1.6);
    R.geo((g) => g.in(x, 0, z, -0.9, () => {
      const r = 0.78, h = r * 1.62;
      g.m('clock_timber_dark'); for (const s of [-0.45, 0.45]) timber(g, [-0.9, 0.11, s], [0.9, 0.11, s], 0.24, 0.22);
      g.in(0, 0.22 + h, 0, 0, () => {
        bell(g, r, { mat: 'clock_bronze_dark', wire: 'clock_verdigris' });
        g.m('clock_bronze_dark'); for (let i = 0; i < 4; i++) g.in(0, 0, 0, i * HP + 0.4, () => g.tube([[0.05, 0.15, 0], [0.2, 0.15, 0], [0.24, 0.06, 0], [0.2, -0.02, 0]], 0.032, { seg: 6 }));
        g.m('black'); const prof = [[1.01, 0.03], [0.97, 0.12], [0.88, 0.22], [0.78, 0.36], [0.69, 0.52], [0.63, 0.7]];
        g.tube(prof.map(([a, y], i) => [(i % 2 ? 0.03 : -0.02), y * r - h, a * r + 0.004]), (t) => 0.016 - t * 0.01, { seg: 4 });
      });
    }));
    // spare clapper lying beside it
    R.geo((g) => g.in(x - 0.4, 0.09, z + 1.35, [0, 0.5, HP], () => g.in(0, 0.7, 0, 0, () => clapper(g, 0.75))));
  }
  // ringers' corner on the north wall
  R.at(-2.4, 0, Z0, 0, () => {
    R.prop('bench', -0.1, 0, 0.36, 0);
    R.geo((g) => {
      for (const [x, w, h, n] of [[-1.3, 1.0, 1.35, 8], [0.0, 0.9, 1.15, 6]]) {
        g.m('oak_dark'); const pts = shift(archPts('tudor', w, h, 5), x, 1.05); g.prism(pts, 0, 0.05, { bevel: 0.01 });
        g.m('clock_gilt').c(0.75); g.archMould(pts, 'archivoltS', 0.04, 0.03, 0.05);
        for (let j = 0; j < 8; j++) { const y = 1.18 + j * 0.1; if (y > 1.05 + h - 0.4) break; let xx = x - w / 2 + 0.12; while (xx < x + w / 2 - 0.25) { const l = 0.04 + g.R() * 0.12; g.vrect(xx, y, xx + l, y + 0.025, 0.053); xx += l + 0.04; } }
        g.in(x, 1.05 + h - 0.24, 0.053, 0, () => roman(n, 0.11, (a, b, c, d, t) => stroke(g, a, b, c, d, t * 1.3)));
        g.c(1);
      }
    });
  });
  R.at(1.75, 0, -5.55, 0, () => {
    R.solid(0, 0, 1.8, 0.8, 0.8);
    R.geo((g) => { table(g, 0, 0, 1.8, 0.8, 0.8, { mat: 'oak', trestle: true }); g.in(-0.1, 0.8 + 0.2, -0.22, 0, () => { bell(g, 0.1, { simple: true, mat: 'clock_brass' }); g.m('walnut').lathe([[0.02, -0.05], [0.015, 0.02], [0.025, 0.1], [0, 0.14]], { seg: 8 }); }); });
    candles(R, -0.6, 0.8, -0.15, { light: 6, r: 7, min: 0.8 });
    R.prop('book_open', 0.15, 0.8, 0.1, 0.2); R.prop('tankard', 0.62, 0.8, 0.15, 1); R.prop('jug', 0.68, 0.8, -0.18, 0, { tint: [0.6, 0.5, 0.4] });
    R.movable('tome', -0.55, 0.8, 0.18, 0.4, { tint: [0.4, 0.1, 0.07], s: 0.85 });
    R.breakable('bottle', 0.38, 0.8, -0.25, 0, { tint: [0.25, 0.35, 0.15] }); R.breakable('jar', -0.3, 0.8, -0.25, 0, { tint: [0.5, 0.35, 0.2], s: 0.8 });
    R.movable('stool', 0.3, 0, 0.85, 0.3);
  });
  R.at(4.2, 0, Z0, 0, () => {
    R.geo((g) => {
      g.m('oak').bb(0, 1.85, 0.04, 2.0, 0.14, 0.07, 0.01);
      for (let i = 0; i < 5; i++) {
        const x = -0.8 + i * 0.4; g.m('oak').rod([x, 1.85, 0.05], [x, 1.9, 0.2], 0.018, 0.018, 5);
        if (i === 1 || i === 4) g.in(x, 0, 0.16, 0, () => g.m(i === 1 ? 'wool_brown' : 'cloth_black').lathe([[0.22, 0.8], [0.21, 1.3], [0.18, 1.7], [0.05, 1.9]], { seg: 12, rmod: (t) => 1 + 0.1 * Math.sin(t * 31) }), [1, 1, 0.55]);
        else { g.m('clock_rope'); g.in(x, 1.62, 0.13, [HP, 0, 0], () => { for (let k = 0; k < 4; k++) g.torus(0, k * 0.03, 0, 0.22 - k * 0.012, 0.017, 14, 4); }, [0.7, 1, 1.25]); }
      }
      coil(g, 0.3, 0, 0.5, 0.3, 5, 0.022);
    });
    R.prop('chest', -0.6, 0, 0.45, 0);
  });
  // stores
  R.prop('barrel', -5.4, 0, 5.5, 0); R.prop('barrel', -4.65, 0, 5.7, 1, { s: 0.9 }); R.prop('crate', -4.9, 0, -5.6, 0.1, { s: 0.8 });
  R.breakable('urn', -4.9, 0.64, -5.6, 0, { s: 0.8 });
  R.prop('sack', 5.7, 0, -1.3, 0.5); R.prop('sack', 5.75, 0, -0.75, 2.0, { s: 0.8 });
  R.geo((g) => {
    g.m('clock_timber'); [[0, 0], [0.34, 0], [0.17, 0.3]].forEach(([dx, dy]) => { g.jit(0.2); timber(g, [5.95 - dx, 0.15 + dy, -4.6], [5.95 - dx, 0.15 + dy, -2.4], 0.3); });
    g.c(1); coil(g, -5.7, 0, -0.3, 0.3, 4, 0.022); coil(g, 5.6, 0, -5.6, 0.3, 5, 0.022);
  });
  R.solid(5.8, -3.5, 0.7, 2.2, 0.6);

  // ================================================================ light
  // a few lanterns; the bells themselves are picked out by concealed key lights
  hangLamp(R, BXC + 0.4, 2.35, ZM, LOW - 0.2, { s: 1.25, i: 12, r: 9, min: 0.7 });
  hangLamp(R, BXC + 0.4, 2.35, ZA, LOW - 0.2, { s: 1.25, i: 10, r: 8, min: 0.7 });
  const frameLamp = (x, y, z, yaw, i, r = 9) => bracketLamp(R, x, y, z, yaw, { i, r, min: 0.7, interact: false, s: 1.3, reach: 0.5 });
  frameLamp(FX + 0.27, 2.3, ZB, HP, 10, 8);
  frameLamp(FX + 0.27, 9.8, ZB, HP, 12, 10);
  R.light(1.8, 6.2, -3.0, { i: 30, r: 10, color: [1, 0.68, 0.4], flicker: 0.03, min: 0.7, size: 0.6, vol: 0.1 });
  R.light(1.6, 6.0, 3.4, { i: 16, r: 9, color: [1, 0.7, 0.45], flicker: 0.03, min: 0.7, size: 0.6, vol: 0.1 });
  R.light(1.5, 10.8, 0, { i: 20, r: 9, color: [1, 0.72, 0.48], flicker: 0.03, min: 0.7, size: 0.8, vol: 0.1 });
  bracketLamp(R, -5.3, 2.2, Z0, 0, { i: 8, r: 7, min: 0.7 });
  bracketLamp(R, X1, 2.3, -4.9, -HP, { i: 9, r: 8, min: 0.7 });
  standLamp(R, -5.4, R.W.kit.defs.get('barrel')?.size[1] ?? 0.95, 5.5, { i: 5, r: 6, min: 0.7 });
  for (const w of R.windows) {
    R.light(w.x + w.nx * 1.8, 7.0, w.z + w.nz * 1.8, { mode: 'day', i: 16, r: 10, size: 2, flicker: 0 });
    if (w.nx > 0.5 || w.nz > 0.5) R.light(w.x + w.nx * 2.0, 8, w.z + w.nz * 2.0, { mode: 'night', i: 14, r: 11, size: 2, flicker: 0, color: MOON });
  }
  R.geo(() => {
    cobwebs(R, 4, 1.4);
    for (const z of [ZA, ZB]) R.fx.web([KX + 0.27, Y1 - 0.66, z], [1, 0, 0], [0, -1, 0], 1.0, 0.7);
    for (const w of R.windows) { R.fx.in(w.x, 0, w.z, w.yaw, () => { R.fx.wallStain(0, 1.6, 0.02, 3.6, 2.6, 0.4); R.fx.pool(0, 0.01, 2.5, 3, 4, 0.5); }); }
    for (const [x, z, r] of [[-1, 0, 1.6], [3, -1, 1.2], [-2.5, 4, 1]]) R.fx.stain(x, 0.005, z, r, 0.3);
  });
  R.emit(-0.5, 6.5, 0, { rate: 8, box: [5, 4, 5], velocity: [0.12, 0.0, 0.05], speed: 0.06, life: 9, size: 0.013, color: [1, 0.9, 0.75], alpha: 0.5, intensity: 0.6, turbulence: 0.3, shape: 'glow', fadeIn: 2 });

  R.view([5.3, 2.2, -0.8], [-2.4, 7.2, -0.4], 80);
  R.view([2.2, 1.7, -4.2], [-2.6, 5.6, -0.6], 80);
  R.view([5.6, WY + 1.65, 0.6], [-2.4, 8.0, -0.6], 78);
  R.node(2.4, -0.6);
  void smoothstep; void discZ; void starZ; void brace; void finial; void tpl; void put; void candle;
}

export default {
  style: { wall: 'stone', trim: 'trim', floor: 'boards_worn', ceiling: 'custom', wallTop: 14.2, ceilAt: (x, z) => 14.2 + 3.2 * (1 - Math.min(1, Math.max(Math.abs(x), Math.abs(z)) / 6.2)), cornice: false, plinth: true, plainWindows: true, tint: [0.72, 0.72, 0.75] },
  look: { min: 0.6, bounce: [0.06, 0.04, 0.026], day: 0.32, base: [0.01, 0.012, 0.018], grime: 0.85, damp: 0.1, haze: 0.006, topFall: 0.55 },
  reroute: true, fixtures: false, build,
};
