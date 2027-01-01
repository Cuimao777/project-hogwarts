// The clock room of the Bell Tower: a great working movement behind four backlit dials.
import { TAU, clamp, lerp, curve, v3, m4, opening, shift, offset2, corbel, wallShaft, candles, candle, cobwebs, table, steps, archPts } from '../../lib.js';
import { PI, HP, AMBER, MOON, tpl, put, coreOf, winOutline, holedFill, zAxis, xAxis, hoop, ringY, annulus, annulusY, discZ, stroke, strokeY, starZ, timber, brace, knee, coil, finial, gear, Train, roman, hand, hourOf, bell, hangLamp, bracketLamp, standLamp, ironRail, railCol, flight, deck, ease } from './common.js';

const DIAL_R = 2.75, DIAL_Y = 6.75;

// ---------------------------------------------------------------- helpers
/** Emit a gear train built in the current R frame. drive(t) -> phase in radians of the root. */
function emitTrain(R, T, drive, o = {}) {
  for (const q of T.list) {
    if (q.host) continue;
    const th = q.o.t ?? clamp(q.m * 2.2, 0.05, 0.16);
    const out = { rz: 0 };
    R.mover(q.x, q.y, q.z, 0, (g) => {
      const one = (w, dz) => g.in(0, 0, dz, [0, 0, w.ph], () => gear(g, w.N, w.m, w.o.t ?? clamp(w.m * 2.2, 0.05, 0.16), { curve: w.r > 0.6 ? 0.25 : 0, ...w.o }));
      one(q, 0);
      for (const k of q.kids || []) one(k, k.z - q.z);
      if (q.o.extra) q.o.extra(g, q);
      const ax = q.o.ax || o.ax;
      if (ax) {
        const ar = clamp(q.r * 0.07, 0.025, 0.09);
        const end = o.cocks && !q.o.front ? Math.max(q.z, ...(q.kids || []).map((k) => k.z)) + 0.16 : ax[1];
        g.m('clock_steel'); zAxis(g, 0, 0, 0, () => g.cyl(0, ax[0] - q.z, 0, ar, ar, end - ax[0], 10, 3));
        if (o.cocks && !q.o.front) { g.m('clock_brass_old'); zAxis(g, 0, 0, end - q.z, () => g.cyl(0, -0.02, 0, ar * 1.5, ar * 1.3, 0.06, 6, 3)); }
      }
    }, (t) => { out.rz = drive(t) * q.k; return out; }, { shadow: !!o.shadow && q.r > 0.8 });
    void th;
  }
}
/** Bearing boss on a frame plate. */
function bearing(g, x, y, z, s = 0.12) {
  g.m('clock_iron'); g.bb(x, y, z, s * 2.6, s * 2.6, 0.08, 0.02);
  g.m('clock_brass'); zAxis(g, x, y, z, () => g.lathe([[s, 0.03], [s, 0.08], [s * 0.8, 0.11], [s * 0.45, 0.11], [s * 0.4, 0.06]], { seg: 12 }));
  g.m('clock_steel'); for (const i of [-1, 1]) for (const j of [-1, 1]) zAxis(g, x + i * s, y + j * s, z + 0.04, () => g.cyl(0, 0, 0, s * 0.16, s * 0.14, 0.04, 6));
}
/** Cast-iron frame member in XY. */
function member(g, a, b, w, z, d = 0.1) {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]), ang = Math.atan2(b[1] - a[1], b[0] - a[0]);
  g.in((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, z, [0, 0, ang], () => {
    g.bb(0, 0, 0, L + w * 0.6, w, d * 0.5, 0.01);
    for (const s of [-1, 1]) g.bb(0, s * (w / 2 - w * 0.1), 0, L + w * 0.6, w * 0.2, d, 0.01);
  });
}

// ---------------------------------------------------------------- dial
function dialFace(g, r) {
  // opal glazing: brighter over the window behind, panelled
  g.m('clock_dial');
  const rings = 10, seg = 72;
  const col = (x, y) => {
    const win = 1 - clamp((Math.abs(x) - 1.2) / 1.3, 0, 1), rr = Math.hypot(x, y) / r;
    const k = (0.5 + 0.5 * win) * (1 - 0.3 * rr * rr) * (rr > 0.68 && rr < 0.93 ? 1.0 : 0.5);
    return [k * 1.0, k * 0.6, k * 0.26];
  };
  for (let j = 0; j < rings; j++) {
    const r0 = (j / rings) * r, r1 = ((j + 1) / rings) * r, base = g.vcount;
    for (let i = 0; i <= seg; i++) {
      const a = (i / seg) * TAU, c = Math.cos(a), s = Math.sin(a);
      for (const rr of [r0, r1]) { g.c(col(c * rr, s * rr)); g.vertex(c * rr, s * rr, 0, 0, 0, 1, c * rr, s * rr); }
    }
    for (let i = 0; i < seg; i++) { const k = base + i * 2; g.quadIdx(k, k + 1, k + 3, k + 2); }
  }
  g.c(1);
}
function dialFrame(g, r) {
  const z = 0.03;
  // glazing bars
  g.m('clock_black');
  for (const [a, w] of [[0.3, 0.05], [0.5, 0.035], [0.69, 0.06], [0.9, 0.05], [0.965, 0.03]]) hoop(g, r * a - w / 2, r * a + w / 2, 0, z + 0.02, 72);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU + PI / 12;
    g.in(0, 0, z, [0, 0, a], () => g.bx(r * 0.3, -0.018, -0.03, r * 0.69, 0.018, 0.01, 'zxX'));
    g.in(0, 0, z, [0, 0, a - PI / 12], () => g.bx(r * 0.08, -0.022, -0.03, r * 0.3, 0.022, 0.01, 'zxX'));
    // tracery petals in the inner field
    g.in(0, 0, z, [0, 0, a - PI / 12], () => g.bx(r * 0.5, -0.014, -0.03, r * 0.69, 0.014, 0.005, 'zxX'));
  }
  // minute track
  for (let i = 0; i < 60; i++) { const a = (i / 60) * TAU, big = i % 5 === 0; g.in(0, 0, 0, [0, 0, a], () => stroke(g, r * (big ? 0.9 : 0.925), 0, r * 0.965, 0, big ? 0.07 : 0.025, 0.012)); }
  // numerals
  for (let i = 0; i < 12; i++) {
    const a = HP - (i / 12) * TAU;
    g.in(Math.cos(a) * r * 0.795, Math.sin(a) * r * 0.795, 0, [0, 0, a - HP], () => roman(i, r * 0.135, (x0, y0, x1, y1, w) => {
      const L = Math.hypot(x1 - x0, y1 - y0); g.in((x0 + x1) / 2, (y0 + y1) / 2, 0.02, [0, 0, Math.atan2(y1 - y0, x1 - x0)], () => g.bx(-L / 2, -w / 2, -0.02, L / 2, w / 2, 0.015, 'z'));
    }));
  }
  // bezel
  g.m('clock_iron');
  zAxis(g, 0, 0, 0, () => g.lathe([[r + 0.32, -0.25], [r + 0.32, 0.06], [r + 0.26, 0.14], [r + 0.12, 0.16], [r + 0.04, 0.1], [r - 0.02, 0.06], [r - 0.02, -0.25]], { seg: 72 }));
  g.m('clock_gilt').c(0.85); hoop(g, r + 0.13, r + 0.22, 0.14, 0.2, 72, 0.02); g.c(1);
  for (let i = 0; i < 48; i++) { const a = (i / 48) * TAU; g.m(i % 4 ? 'clock_brass_old' : 'clock_gilt'); zAxis(g, Math.cos(a) * (r + 0.29), Math.sin(a) * (r + 0.29), 0.1, () => g.cyl(0, -0.02, 0, 0.035, 0.02, 0.06, 6)); }
  // hub
  g.m('clock_iron'); zAxis(g, 0, 0, 0, () => g.lathe([[r * 0.12, 0], [r * 0.12, 0.06], [r * 0.08, 0.12], [0, 0.12]], { seg: 20 }));
  g.m('clock_gilt').c(0.8); starZ(g, 0, 0, r * 0.27, 0.015, 12, 0.55); g.c(1);
}

function dial(R, w, idx, st) {
  const o = winOutline(R, w), r = DIAL_R, cy = DIAL_Y, zf = 0.28;
  R.onWall(w, () => {
    R.geo((g) => {
      // infill of the gothic opening around the dial: dark glazed spandrels with leading
      g.in(0, w.sill, 0, 0, () => {
        g.m('clock_dial_day').c(0.55, 0.45, 0.32); g.fill(o.pts, -0.25); g.c(1);
        g.m('clock_iron');
        for (let x = -o.w / 2 + 0.44; x < o.w / 2 - 0.1; x += 0.44) { let top = o.h; for (let y = o.spring; y < o.h; y += 0.1) if (o.half(y) < Math.abs(x)) { top = y; break; } g.bx(x - 0.025, 0, -0.25, x + 0.025, top, -0.18, 'zyY'); }
        for (let y = 0.6; y < o.h - 0.3; y += 0.75) { const hw = o.half(y); g.bx(-hw, y - 0.025, -0.25, hw, y + 0.025, -0.19, 'zxX'); }
        // stone-and-iron surround tying the dial to the wall
        g.m('trim'); g.archMould(o.pts, 'archivolt', 0.34, 0.16);
      });
      put(g, tpl('dialframe', (q) => dialFrame(q, r)), 0, cy, zf);
      // corbel brackets carrying the bezel
      g.m('clock_iron');
      for (const s of [-1, 1]) {
        const x = s * (r * 0.78);
        g.bb(x, cy - r * 0.95, 0.12, 0.16, 1.6, 0.2, 0.02);
        g.bar([x, cy - r * 0.95 - 0.7, 0.05], [s * r * 0.5, cy - r * 0.9, 0.3], 0.1, 0.1, 0.02);
        g.bb(s * (r + 0.45), cy, 0.1, 0.5, 0.3, 0.2, 0.03);
      }
      // motion work box in front? keep the arbor only
      g.m('clock_steel'); zAxis(g, 0, cy, zf, () => g.cyl(0, 0, 0, 0.06, 0.06, 0.42, 10));
    });
    // glowing face (static mover so its glow can follow daylight)
    let last = -1;
    R.mover(0, cy, zf, 0, (g) => dialFace(g, r), (t, dt, m) => {
      if (m.batch) { const day = R.W.ctx?.world?.daylight ?? 1, k = 0.9 + 0.6 * day + (st.boost || 0) * 0.3; if (Math.abs(k - last) > 0.01) { last = k; m.batch.setParams(0, m.cell.slot, 1, k, 0); } }
      return null;
    }, { key: 'clock_dialface' });
    const oh = { rz: 0 }, om = { rz: 0 };
    R.mover(0, cy, zf + 0.2, 0, (g) => { g.m('clock_black').c(0.6); hand(g, r * 0.58, 0.17, 0.06, 'hour'); g.c(1).m('clock_gilt'); zAxis(g, 0, 0, 0, () => g.cyl(0, -0.03, 0, 0.2, 0.18, 0.08, 16, 3)); }, () => { oh.rz = -((hourOf(R.W) + (st.adv || 0)) / 12) * TAU; return oh; }, { key: 'clock_hh' });
    R.mover(0, cy, zf + 0.3, 0, (g) => { g.m('clock_black').c(0.6); hand(g, r * 0.88, 0.14, 0.06, 'min'); g.c(1).m('clock_gilt'); zAxis(g, 0, 0, 0, () => g.lathe([[0.14, -0.03], [0.14, 0.05], [0.08, 0.1], [0, 0.14]], { seg: 14 })); }, () => { om.rz = -((hourOf(R.W) + (st.adv || 0)) % 1) * TAU; return om; }, { key: 'clock_mh' });
    // light spilling from the dial
    R.light(0, cy, 1.8, { mode: 'day', keep: true, color: [1, 0.78, 0.52], i: 18, r: 10, size: 2.2, flicker: 0 });
    R.light(0, cy - 0.5, 1.6, { mode: 'night', color: [1, 0.68, 0.38], i: 12, r: 9, size: 2.2, flicker: 0 });
  });
}

// ---------------------------------------------------------------- small props
function smallClock(g, r, v) {
  // wall regulator / mantel clock face in XY
  g.m(v % 2 ? 'mahogany' : 'walnut');
  if (v % 3 === 0) { g.prism([[-r * 0.7, -r * 3.2], [r * 0.7, -r * 3.2], [r * 0.7, -r * 0.5], [-r * 0.7, -r * 0.5]], 0, 0.12, { bevel: 0.01 }); g.m('black').vrect(-r * 0.45, -r * 2.9, r * 0.45, -r * 1.1, 0.122); g.m('clock_brass').vrect(-0.006, -r * 2.4, 0.006, -r * 1.1, 0.125); discZ(g, 0, -r * 2.4, 0.126, r * 0.25, 12); g.m(v % 2 ? 'mahogany' : 'walnut'); }
  zAxis(g, 0, 0, 0, () => g.lathe([[r * 1.18, 0], [r * 1.18, 0.12], [r * 1.05, 0.16], [r, 0.13]], { seg: v % 3 === 1 ? 8 : 20, flat: v % 3 === 1 }));
  g.m('clock_enamel'); discZ(g, 0, 0, 0.135, r, 20);
  g.m('clock_brass'); hoop(g, r * 0.97, r * 1.06, 0.12, 0.165, 20);
  g.m('black');
  for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; stroke(g, Math.cos(a) * r * 0.75, Math.sin(a) * r * 0.75, Math.cos(a) * r * 0.92, Math.sin(a) * r * 0.92, r * 0.07, 0.138); }
  const a1 = v * 1.7, a2 = v * 2.9 + 1; stroke(g, 0, 0, Math.cos(a1) * r * 0.5, Math.sin(a1) * r * 0.5, r * 0.08, 0.14); stroke(g, 0, 0, Math.cos(a2) * r * 0.78, Math.sin(a2) * r * 0.78, r * 0.05, 0.141);
}
function oilCan(g) {
  g.m('clock_copper').lathe([[0, 0], [0.06, 0], [0.065, 0.02], [0.06, 0.08], [0.02, 0.13], [0.012, 0.15], [0, 0.15]], { seg: 10 });
  g.m('clock_brass').tube([[0, 0.14, 0], [0.03, 0.25, 0], [0.12, 0.32, 0]], (t) => 0.01 - t * 0.006, { seg: 4 });
  g.tube([[-0.06, 0.08, 0], [-0.11, 0.09, 0], [-0.1, 0.03, 0], [-0.06, 0.02, 0]], 0.007, { seg: 4 });
}
function weightGeo(g, r, h) {
  g.m('clock_iron');
  const n = Math.round(h / 0.12);
  for (let i = 0; i < n; i++) { g.jit(0.25); g.lathe([[0, 0], [r * 0.95, 0], [r, 0.015], [r, h / n - 0.015], [r * 0.95, h / n], [0, h / n]], { y: -h + (i * h) / n, seg: 16 }); }
  g.c(1).m('clock_steel').cyl(0, -h - 0.08, 0, 0.03, 0.03, h + 0.3, 8, 3);
  g.in(0, 0.28, 0, [HP, 0, 0], () => g.torus(0, 0, 0, 0.08, 0.02, 12, 5));
  g.m('clock_brass_old').cyl(0, -h * 0.5, 0, r + 0.005, r + 0.005, 0.08, 16, 0);
}

// ---------------------------------------------------------------- build
function build(R) {
  const core = coreOf(R), H = R.h, X0 = R.x0, X1 = R.x1, Z0 = R.z0, Z1 = R.z1;
  const st = R.state('clock', { phase: 0, speed: 1, target: 1, boost: 0, adv: 0, advT: 0, last: null, lever: 0, strike: 0 });
  const PERIOD = 3.0, BEAT = PERIOD / 2;
  const tick = (t) => {
    if (st.last === null || t < st.last || t - st.last > 5) { if (st.last === null) st.phase = t; st.last = t; }
    const dt = t - st.last; st.last = t;
    if (dt > 0) {
      st.speed += (st.target - st.speed) * Math.min(1, dt * 1.2);
      st.boost = Math.max(0, st.boost - dt * 0.1);
      st.strike = Math.max(0, st.strike - dt * 0.1);
      st.phase += dt * st.speed * (1 + st.boost * 4);
      st.sphase = (st.sphase || 0) + dt * (0.35 * st.speed + Math.min(1, st.strike * 3 + st.boost * 2) * 1.6);
      st.adv += (st.advT - st.adv) * Math.min(1, dt * 1.0);
      st.lever += ((st.target > 0.5 ? 0 : 1) - st.lever) * Math.min(1, dt * 6);
    }
    return st.phase;
  };
  R.update((dt, t) => tick(t));
  const beats = (p) => p / BEAT;
  const stepped = (p) => { const b = beats(p) + 0.08, i = Math.floor(b); return i + ease((b - i) / 0.2); };
  const swing = (p) => Math.cos(beats(p) * PI + PI / 2) * -1; // sin: zero at integer beats
  const anim = (fn) => { const o = {}; return (t, dt, m) => fn(tick(t), o, m, t); };

  // ================================================================ shell dressing
  const CW = 3.1, CD = 1.15; // catwalk height and depth
  const trainFlanks = [[0, 1, -1], [0, -1, 1], [1, 0, 1]];
  R.geo((g) => {
    g.m('planks_dark').ao(0.75); holedFill(R, g, H, false, R.S.ceilHoles); g.ao(1);
    g.m('clock_timber_dark');
    const cx0 = core.x - core.r - 0.2, cz0 = core.z - core.r - 0.2;
    for (const x of [-4.3, -2.6, 2.6, 4.3]) {
      const zEnd = x > cx0 ? cz0 : Z1;
      g.jit(0.15); timber(g, [x, H - 0.25, Z0], [x, H - 0.25, zEnd], 0.34, 0.5);
      for (const [z, s] of [[Z0, 1], [Z1, -1]]) if (z <= zEnd + 0.01) {
        knee(g, [x, H - 1.7, z + s * 0.12], [x, H - 0.45, z + s * 1.3], 0.2, 0.24);
        g.m('trim').c(1); g.in(x, 0, z, s > 0 ? 0 : PI, () => corbel(g, 0, H - 1.65, 0.45, 0.6, 0.35)); g.m('clock_timber_dark');
      }
    }
    g.c(1);
    for (const z of [-3.4, 3.4]) timber(g, [X0, H - 0.2, z], [z > 0 ? cx0 : X1, H - 0.2, z], 0.28, 0.38);
    timber(g, [cx0, H - 0.22, cz0 - 0.15], [cx0, H - 0.22, Z1], 0.3, 0.44); timber(g, [cx0, H - 0.22, cz0], [X1, H - 0.22, cz0], 0.3, 0.44);
    for (let z = Z0 + 0.5; z < Z1; z += 0.75) { const xe = z > cz0 - 0.1 ? cx0 : X1; g.jit(0.2, 0.9); g.bx(X0, H - 0.14, z - 0.06, xe, H, z + 0.06, 'YxX'); }
    g.c(0.65).m('trim');
    for (const [x, z] of [[X0, Z0], [X1, Z0], [X0, Z1], [X1, Z1]]) g.lathe([[0.6, 0], [0.6, 0.5], [0.46, 0.65], [0.42, 0.8], [0.42, H - 1.3], [0.52, H - 1.0], [0.66, H - 0.7], [0.66, H]], { x, z, seg: 12 });
    // blind perpendicular panelling high on the wall flanks (skipped where wall trains hang)
    for (const w of R.windows) g.in(w.x, 0, w.z, w.yaw, () => {
      for (const s of [-1, 1]) {
        if (trainFlanks.some(([nx, nz, f]) => w.nx * nx + w.nz * nz > 0.9 && f === s)) continue;
        const xa = s * 4.45;
        for (const dx of [-0.55, 0.55]) {
          const pts = shift(opening('tudor', 0.9, 3.6, 5), xa + dx, 5.6);
          g.m('trim').c(0.6); g.wallHole(xa + dx - 0.55, xa + dx + 0.55, 5.5, 9.4, pts, 0.1, { depth: 0.1, aoIn: 0.6, bottom: true });
          g.m('stone_warm').c(0.45).ao(0.8); g.fill(pts, 0.01); g.ao(1);
        }
        g.m('trim').c(0.65); g.mould(xa - 1.15, xa + 1.15, 9.4, 'string', 0.18, 0.2); g.mould(xa - 1.15, xa + 1.15, 5.35, 'string', 0.16, 0.16);
      }
      g.m('trim').c(0.65); g.mould(-6.2, 6.2, 2.55, 'string', 0.1, 0.18);
    });
    g.c(1);
  });

  // floor inlay
  R.geo((g) => {
    const fx = 1.3, fz = -2.0, k = 0.85;
    g.in(fx, 0, fz, 0, () => {
      g.m('marble_dark').disc(0, 0.006, 0, 2.3, 48);
      g.m('clock_brass_old'); annulusY(g, 2.2, 2.34, 0.012, 64); annulusY(g, 1.62, 1.67, 0.012, 64); annulusY(g, 1.0, 1.03, 0.016, 48);
      g.in(0, 0.012, 0, [-HP, 0, 0], () => {
        for (let i = 0; i < 12; i++) { const a = HP - (i / 12) * TAU; g.in(Math.cos(a) * 1.93, Math.sin(a) * 1.93, 0, [0, 0, a - HP], () => roman(i, 0.3, (a0, b0, a1, b1, w) => stroke(g, a0, b0, a1, b1, w))); }
        g.m('clock_gilt').c(0.6); starZ(g, 0, 0, 1.55, 0.002, 8, 0.28); g.m('marble_dark').c(1); discZ(g, 0, 0, 0.006, 0.4, 24); g.m('clock_gilt').c(0.8); starZ(g, 0, 0, 0.38, 0.008, 8, 0.5, 0.4); g.c(1);
      });
    }, [k, 1, k]);
  });

  // ================================================================ dials
  R.windows.forEach((w, i) => dial(R, w, i, st));

  // ================================================================ the great movement
  const MX = -3.2, MZ = -0.2; // local +Z -> world +X ; local +X -> world -Z
  const zb = -0.72, zf = 0.62, half = 3.75;
  let crownY = 0;
  R.at(MX, 0, MZ, HP, () => {
    R.solid(0, -0.05, half * 2 + 0.4, 2.0, 4, 0);
    const F = 0.34, M = 0.0, B = -0.36;
    const brass = { mat: 'clock_brass' }, iron = { mat: 'clock_iron', hubMat: 'clock_brass_old' }, old = { mat: 'clock_brass_old' }, cop = { mat: 'clock_copper' };
    const T = new Train();
    const G = T.root(-1.9, 2.75, 44, 0.072, M, { ...brass, inner: true, spokes: 8, curve: 0.22, t: 0.18, hubMat: 'clock_iron' });
    const a = T.mesh(G, 26, 35, { ...iron });
    const a2 = T.coax(a, 36, 0.058, F, { ...old, curve: 0.3, spokes: 6 });
    const b = T.mesh(a2, 22, -28, { ...cop, spokes: 5 });
    const b2 = T.coax(b, 38, 0.052, B, { ...brass, curve: -0.3 });
    const c = T.mesh(b2, 22, 70, { ...iron });
    const c2 = T.coax(c, 34, 0.046, F, { ...brass, curve: 0.35, spokes: 5 });
    T.mesh(c2, 18, 118, { ...cop, spokes: 4 });
    const e = T.mesh(a2, 22, 128, { ...iron });
    const e2 = T.coax(e, 36, 0.048, B, { ...old, curve: 0.3 });
    const f = T.mesh(e2, 20, 175, { ...cop });
    T.coax(f, 28, 0.042, F, { ...brass, spokes: 5, curve: 0.4 });
    T.mesh(e2, 18, 100, { ...iron });
    G.o.extra = (g) => zAxis(g, 0, 0, -0.62, () => { // winding barrel
      g.m('clock_timber').cyl(0, 0, 0, 0.4, 0.4, 0.5, 20, 3);
      g.m('clock_rope'); for (let i = 0; i < 8; i++) g.torus(0, 0.06 + i * 0.055, 0, 0.42, 0.028, 20, 4);
      g.m('clock_iron'); g.cyl(0, -0.02, 0, 0.5, 0.5, 0.04, 20, 3); g.cyl(0, 0.5, 0, 0.5, 0.5, 0.04, 20, 3);
    });
    const RATE = 0.11;
    G.o.front = [0, 0.9]; c.o.front = [9, c.y + 0.3]; f.o.front = [-9, f.y];
    emitTrain(R, T, (t) => { const p = tick(t); return (beats(p) * 0.8 + stepped(p) * 0.2) * BEAT * RATE; }, { ax: [zb - 0.06, zf + 0.1], cocks: true });

    // striking train, lower right
    const S = new Train();
    const s0 = S.root(2.3, 2.1, 36, 0.056, M, { ...iron, spokes: 6, inner: true, t: 0.14 });
    const s1 = S.mesh(s0, 20, 192, { ...brass, spokes: 5 });
    const s2 = S.coax(s1, 30, 0.04, F, { ...cop, curve: 0.3, spokes: 5 });
    S.mesh(s2, 14, 60, { ...iron });
    const s4 = S.mesh(s0, 14, 62, { ...brass });
    void s4;
    s0.o.extra = (g) => { g.m('clock_steel'); for (let i = 0; i < 8; i++) { const q = (i / 8) * TAU; zAxis(g, Math.cos(q) * 0.8, Math.sin(q) * 0.8, 0.05, () => g.cyl(0, 0, 0, 0.03, 0.03, 0.16, 6)); } };
    s0.o.front = [0, 0.9];
    emitTrain(R, S, (t) => { tick(t); return (st.sphase || 0) * 0.25; }, { ax: [zb - 0.06, zf + 0.1], cocks: true });

    // escapement
    // the escapement is carried out in front of the pendulum so that nothing hides it
    const pz = zf + 0.45;
    const EN = 30, em = 0.05, er = (em * EN) / 2, ey = 7.05, ez = pz + 0.4;
    const E = new Train(); const esc = E.root(0, ey, EN, em, ez, { mat: 'clock_gilt', escape: true, spokes: 5, curve: 0.55, t: 0.07, rim: 0.08 });
    E.coax(esc, 16, 0.04, B, { ...iron });
    emitTrain(R, E, (t) => -stepped(tick(t)) * (TAU / EN / 2), { ax: [zb - 0.06, ez + 0.12] });
    const ay = ey + er * 1.42, top = ay + 0.55; crownY = top;

    // anchor
    R.mover(0, ay, ez, 0, (g) => {
      g.m('clock_steel');
      for (const s of [-1, 1]) {
        const tipA = HP + s * -0.95, tx = Math.cos(tipA) * (er + 0.1), ty = ey - ay + Math.sin(tipA) * (er + 0.1);
        const path = curve(8, (t) => { const u = 1 - t; const cx = s * 0.75, cy = 0.05; return [2 * u * t * cx + t * t * tx, 2 * u * t * cy + t * t * ty, 0]; });
        g.sweep(path, [[-0.04, -0.055], [0.04, -0.055], [0.04, 0.055], [-0.04, 0.055]], { closed: true, side: [0, 0, 1], caps: true, scale: (u) => 1.35 - 0.6 * u });
        g.m('clock_gilt'); g.in(tx, ty, 0, [0, 0, tipA - HP], () => g.prism([[-0.06, 0.06], [0.06, 0.06], [0.02, -0.13], [-0.05, -0.08]], -0.045, 0.045, { bevel: 0.01 })); g.m('clock_steel');
      }
      zAxis(g, 0, 0, 0, () => { g.cyl(0, -0.08, 0, 0.12, 0.12, 0.16, 14, 3); g.cyl(0, zb - ez, 0, 0.04, 0.04, ez - zb + 0.1, 8, 3); });
      const cz = pz - 0.16 - ez;
      g.bar([0, 0, cz], [0, -1.7, cz], 0.05, 0.03, 0.008);
      for (const s of [-1, 1]) g.bb(s * 0.2, -1.7, cz + 0.1, 0.03, 0.05, 0.24, 0.005);
      g.bb(0, -1.7, cz, 0.44, 0.05, 0.04, 0.005);
    }, anim((p, o) => { o.rz = swing(p) * 0.12; return o; }));

    // pendulum
    const PL = 6.0, AMP = 0.17;
    R.mover(0, ay, pz, 0, (g) => {
      g.m('clock_steel');
      // forked upper rod clears the escape arbor
      for (const s of [-1, 1]) { g.rod([0, -0.3, 0], [s * 0.3, -0.6, 0], 0.025, 0.025, 6); g.rod([s * 0.3, -0.6, 0], [s * 0.3, -1.6, 0], 0.025, 0.025, 6); g.rod([s * 0.3, -1.6, 0], [s * 0.15, -2.0, 0], 0.025, 0.025, 6); }
      g.cyl(0, -PL - 0.9, 0, 0.032, 0.032, PL - 1.1, 8, 0);
      for (const i of [-2, -1, 1, 2]) { g.m(Math.abs(i) === 1 ? 'clock_brass' : 'clock_steel'); g.cyl(i * 0.075, -4.6, 0, 0.018, 0.018, 2.6, 6, 0); }
      g.m('clock_brass'); g.bb(0, -0.3, 0, 0.16, 0.1, 0.08, 0.015); for (const y of [-2.0, -3.3, -4.6]) g.bb(0, y, 0, 0.44, 0.09, 0.1, 0.015);
      const by = -PL, br = 0.68;
      g.m('clock_polished');
      zAxis(g, 0, by, 0, () => g.lathe(curve(10, (t) => { const q = lerp(-HP, HP, t); return [Math.max(0, Math.cos(q)) * br, Math.sin(q) * 0.19]; }), { seg: 40, smooth: true }));
      g.m('clock_gilt'); g.in(0, by, 0, 0, () => hoop(g, br * 0.96, br * 1.05, -0.035, 0.035, 40, 0.012));
      for (const d of [1, -1]) g.in(0, by, 0, d > 0 ? 0 : PI, () => {
        g.m('clock_brass_old'); hoop(g, br * 0.62, br * 0.68, 0.1, 0.165, 36);
        g.m('clock_iron'); for (let i = 0; i < 24; i++) g.in(0, 0, 0, [0, 0, (i / 24) * TAU], () => g.in(br * 0.8, 0, 0.118, [0, 0.42, 0], () => stroke(g, -0.05, 0, 0.05, 0, 0.02)));
        g.m('clock_gilt'); zAxis(g, 0, 0, 0.17, () => g.lathe([[0.16, 0], [0.14, 0.04], [0.06, 0.07], [0, 0.09]], { seg: 16, rmod: (u) => 1 + 0.15 * Math.cos(u * TAU * 8) }));
      });
      g.m('clock_brass_old'); g.lathe([[0, -PL - 1.05], [0.025, -PL - 0.9], [0.09, -PL - 0.84], [0.09, -PL - 0.76], [0.03, -PL - 0.74]], { seg: 10 });
    }, anim((p, o) => { o.rz = swing(p) * AMP * Math.min(1, 0.15 + st.speed); return o; }), { shadow: true, pad: 2 });

    const sw = 1.9, gz = pz + 0.55;
    R.solid(0, (zf + 0.4 + gz) / 2, sw * 2, gz - zf - 0.4, 2.6, 0, { shadow: false });

    // fly governor on top right, driven by the striking train
    const gx = 2.6, gy = 6.55;
    R.mover(gx, gy, 0, 0, (g) => {
      g.m('clock_steel').cyl(0, -0.5, 0, 0.03, 0.03, 1.5, 8, 3);
      g.m('clock_brass'); g.ball(0, 1.02, 0, 0.07, 10); g.cyl(0, 0.1, 0, 0.07, 0.07, 0.1, 10, 3);
      for (const s of [-1, 1]) {
        g.rod([0, 0.9, 0], [s * 0.42, 0.45, 0], 0.015, 0.015, 5); g.rod([0, 0.15, 0], [s * 0.25, 0.63, 0], 0.012, 0.012, 5);
        g.ball(s * 0.45, 0.42, 0, 0.11, 12);
        g.m('clock_copper'); g.in(0, 0, 0, HP, () => { g.rod([0, -0.25, 0], [s * 0.3, -0.25, 0], 0.015, 0.015, 5); g.in(s * 0.5, -0.25, 0, [0.3 * s, 0, 0], () => g.bb(0, 0, 0, 0.45, 0.36, 0.015, 0.005)); }); g.m('clock_brass');
      }
    }, anim((p, o) => { o.ry = (st.sphase || 0) * 3; return o; }));

    // frame
    const all = [...T.list, ...S.list, esc];
    const arbors = all.filter((q, i) => all.findIndex((w) => Math.abs(w.x - q.x) < 1e-6 && Math.abs(w.y - q.y) < 1e-6) === i);
    R.geo((g) => {
      g.m('trim_dark'); g.bmm(-half - 0.2, 0, zb - 0.3, half + 0.2, 0.42, zf + 0.3, 0.04, { skip: 'y' });
      g.m('trim'); g.bmm(-half - 0.27, 0.42, zb - 0.37, half + 0.27, 0.55, zf + 0.37, 0.03);
      g.m('clock_iron_green'); g.bmm(-half - 0.1, 0.55, zb - 0.2, half + 0.1, 0.78, zf + 0.2, 0.03);
      g.m('clock_brass_old'); for (let x = -half; x <= half; x += 0.5) for (const z of [zb - 0.12, zf + 0.12]) g.cyl(x, 0.78, z, 0.04, 0.035, 0.04, 6);
      const sh = 5.3, outline = [[-half, 0.9], [-half, sh], [-1.5, 7.3], [-0.9, top], [0.9, top], [1.5, 7.3], [half, sh], [half, 0.9]];
      const edgeX = (y) => (y <= sh ? half : y <= 7.3 ? lerp(half, 1.5, (y - sh) / (7.3 - sh)) : lerp(1.5, 0.9, clamp((y - 7.3) / (top - 7.3), 0, 1)));
      for (const z of [zb, zf]) {
        const front = z === zf, w = front ? 0.2 : 0.26;
        g.m('clock_iron_green');
        member(g, [-half, 0.92], [half, 0.92], 0.26, z, 0.16);
        for (let i = 0; i < outline.length - 1; i++) member(g, outline[i], outline[i + 1], w, z, 0.15);
        for (const [x, y] of outline.slice(1, -1)) { g.m('clock_iron_green'); zAxis(g, x, y, z, () => g.cyl(0, -0.09, 0, 0.2, 0.2, 0.18, 14, 3)); g.m('clock_brass_old'); zAxis(g, x, y, z + 0.09, () => g.lathe([[0.12, 0], [0.1, 0.04], [0, 0.07]], { seg: 12 })); g.m('clock_iron_green'); }
        g.m('clock_brass_old'); for (const s of [-1, 1]) { finial(g, s * half, sh + 0.15, z, 0.2, 10); finial(g, s * 0.9, top + 0.15, z, 0.16, 8); }
        g.m('clock_iron_green');
        if (!front) {
          const rows = [2.75, 4.2, 5.55, 7.05];
          for (const y of rows) member(g, [-edgeX(y), y], [edgeX(y), y], 0.15, z, 0.12);
          for (const x of [-1.9, 0, 2.3]) member(g, [x, 0.92], [x, x === 0 ? top : 5.55], 0.14, z, 0.12);
          for (const s of [-1, 1]) { const pts = shift(archPts('gothic', 1.6, 1.5, 6, { sill: false }), s * 2.85 - (s > 0 ? -0.15 : -0.05), 1.05); if (s) g.band(pts, offset2(pts, 0.08), z - 0.04, z + 0.04); }
          for (const q of arbors) { const y = [0.92, ...rows].reduce((m, v) => (Math.abs(v - q.y) < Math.abs(m - q.y) ? v : m)); g.m('clock_iron_green'); if (Math.abs(y - q.y) > 0.05) member(g, [q.x, q.y], [q.x, y], 0.13, z, 0.1); bearing(g, q.x, q.y, z, clamp(q.r * 0.13, 0.08, 0.17)); }
        } else {
          // front cocks: only the principal arbors are carried in front, so the wheels stay readable
          for (const q of arbors) {
            if (!q.o.front) continue;
            g.m('clock_iron_green');
            const [tx, ty] = q.o.front;
            if (ty < 1) { member(g, [q.x, q.y], [q.x - 0.8, 0.92], 0.12, z, 0.1); member(g, [q.x, q.y], [q.x + 0.8, 0.92], 0.12, z, 0.1); }
            else member(g, [q.x, q.y], [tx === 9 ? edgeX(ty) : tx === -9 ? -edgeX(ty) : tx, ty === 9 ? top : ty], 0.1, z, 0.09);
            bearing(g, q.x, q.y, z, clamp(q.r * 0.11, 0.07, 0.15));
          }
        }
        g.m('clock_iron_green'); member(g, [-edgeX(ay), ay], [edgeX(ay), ay], 0.12, z, 0.1); bearing(g, 0, ay, z, 0.1);
      }
      g.m('clock_iron');
      for (const [x, y] of [...outline, [-half, 3.1], [half, 3.1]]) zAxis(g, x, y, 0, () => { g.cyl(0, zb - 0.14, 0, 0.055, 0.055, zf - zb + 0.28, 8, 3); g.cyl(0, zf + 0.1, 0, 0.09, 0.09, 0.06, 6, 3); });
      // governor bracket
      g.m('clock_iron_green'); g.bb(gx, gy - 0.55, 0, 0.3, 0.12, zf - zb, 0.02); g.bar([gx, gy - 0.55, zb], [gx, 6.2, zb], 0.1);
      member(g, [gx, gy - 0.55], [edgeX(gy - 0.9) , gy - 0.9], 0.1, zb, 0.1); member(g, [gx, gy - 0.55], [gx, 5.55], 0.1, zb, 0.1);
      // pendulum suspension and the cock carrying the escape arbor
      g.bb(0, ay + 0.14, (zf + pz) / 2, 0.3, 0.2, pz - zf + 0.2, 0.02);
      for (const s of [-1, 1]) g.bar([s * 0.6, top, zf], [s * 0.1, ay + 0.2, pz], 0.08, 0.08, 0.01);
      member(g, [0, ey], [-1.3, ey - 1.0], 0.1, zf, 0.09); member(g, [0, ey], [1.3, ey - 1.0], 0.1, zf, 0.09);
      member(g, [-1.3, ey - 1.0], [-edgeX(ey - 1.0), ey - 1.0], 0.1, zf, 0.09); member(g, [1.3, ey - 1.0], [edgeX(ey - 1.0), ey - 1.0], 0.1, zf, 0.09);
      bearing(g, 0, ey, zf, 0.1);
      // beat scale
      const rr = PL + 1.12;
      g.in(0, ay, pz - 0.12, 0, () => {
        g.m('clock_brass'); hoop(g, rr, rr + 0.2, -0.02, 0.02, 20, 0, 0.44, -HP - 0.22);
        g.m('clock_iron'); for (let i = -10; i <= 10; i++) { const q = -HP + i * 0.02, l = i % 5 ? 0.07 : 0.14; stroke(g, Math.cos(q) * rr, Math.sin(q) * rr, Math.cos(q) * (rr + l), Math.sin(q) * (rr + l), 0.015, 0.025); }
      });
      g.m('clock_iron'); for (const s of [-1, 1]) { const x = Math.sin(0.18) * rr * s, y = ay - Math.cos(0.18) * (rr + 0.15); g.cyl(x, 0, pz - 0.12, 0.04, 0.03, y, 8); g.cyl(x, 0, pz - 0.12, 0.14, 0.1, 0.06, 10); }
      g.m('marble_dark').hrect(-sw, zf + 0.37, sw, gz, 0.012);
      g.m('clock_brass_old').hrect(-sw, gz - 0.06, sw, gz, 0.016);
      ironRail(g, [[-sw, 0, zf + 0.4], [-sw, 0, gz], [sw, 0, gz], [sw, 0, zf + 0.4]], { h: 0.9, every: 1.3 });
      // maker's plate
      g.m('clock_brass').bb(2.8, 0.22, zf + 0.31, 1.1, 0.24, 0.03, 0.01);
      g.m('clock_iron'); for (let i = 0; i < 13; i++) if (i !== 5) g.vrect(2.35 + i * 0.07, 0.18, 2.39 + i * 0.07, 0.27, zf + 0.327);
      // oil stains
      R.fx.stain(-2.6, 0.01, zf + 0.9, 0.7, 0.5); R.fx.stain(2.9, 0.01, zf + 0.8, 0.5, 0.45);
    });

    // control pedestal: stop / start lever
    R.at(2.75, 0, zf + 1.05, 0, () => {
      R.post(0, 0, 0.28, 1.2);
      R.geo((g) => {
        g.m('clock_iron_green').lathe([[0.28, 0], [0.28, 0.08], [0.16, 0.16], [0.1, 0.3], [0.09, 0.85], [0.16, 0.95], [0.16, 1.0], [0, 1.0]], { seg: 12 });
        g.m('clock_brass'); g.in(0, 1.0, 0, HP, () => { hoop(g, 0.3, 0.36, -0.03, 0.03, 12, 0, 1.6, HP - 0.8); for (const q of [-0.8, 0.8]) g.bar([0, 0, 0], [-Math.sin(q) * 0.33, Math.cos(q) * 0.33, 0], 0.04); });
        g.in(0, 0.7, 0.1, 0, () => smallDial(g, 0.1));
      });
      const wp = R.W3(0, 1.2, 0);
      R.mover(0, 1.02, 0, 0, (g) => { g.m('clock_steel').cyl(0, 0, 0, 0.025, 0.02, 0.6, 8); g.m('clock_brass').ball(0, 0, 0, 0.06, 10); g.m('walnut').lathe([[0.02, 0.5], [0.04, 0.55], [0.04, 0.68], [0, 0.72]], { seg: 10 }); },
        anim((p, o) => { o.rx = lerp(0.5, -0.5, ease(st.lever)); return o; }),
        { id: 'lever', prompt: '停止 / 启动钟机 Stop / start the clock', useY: 0.4, use: (m, c, W) => { st.target = st.target > 0.5 ? 0 : 1; W.ctx?.events.emit('audio:play', { name: 'door_locked', position: wp, volume: 0.8 }); } });
    });
    // winding crank on the left: speeds the works up for a while
    R.at(-2.75, 0, zf + 1.05, 0, () => {
      R.post(0, 0, 0.28, 1.2);
      R.geo((g) => {
        g.m('clock_iron_green').lathe([[0.28, 0], [0.28, 0.08], [0.16, 0.16], [0.1, 0.3], [0.09, 0.9], [0.14, 1.0], [0, 1.02]], { seg: 12 });
        g.bb(0, 1.1, 0, 0.3, 0.3, 0.26, 0.03);
        g.in(0, 1.1, -0.16, 0, () => gear(g, 18, 0.022, 0.04, { mat: 'clock_brass_old', cheap: true }));
      });
      const wp = R.W3(0, 1.2, 0);
      let spin = 0;
      R.mover(0, 1.1, 0.16, 0, (g) => { g.m('clock_brass'); hoop(g, 0.24, 0.28, -0.02, 0.02, 24, 0.008); for (let i = 0; i < 5; i++) g.in(0, 0, 0, [0, 0, (i / 5) * TAU], () => g.bb(0.13, 0, 0, 0.26, 0.03, 0.025, 0.005)); zAxis(g, 0, 0, 0, () => g.cyl(0, -0.05, 0, 0.05, 0.05, 0.1, 10, 3)); g.m('walnut'); zAxis(g, 0.26, 0, 0, () => g.cyl(0, 0, 0, 0.025, 0.03, 0.16, 8, 3)); },
        (t, dt) => { tick(t); spin += dt * st.boost * 8; return { rz: -spin }; },
        { id: 'wind', prompt: '给钟上弦 Wind the clock', useY: 0.1, use: (m, c, W) => { st.target = 1; st.boost = 1; st.advT += 1; W.ctx?.events.emit('audio:play', { name: 'stair_move', position: wp, volume: 0.5 }); } });
    });
  });

  // ================================================================ leading-off work to the dials
  const hubY = 9.9, hx = -0.6, hz = 0;
  R.geo((g) => {
    // vertical shaft housing from the crown, horizontal run to the central box
    g.m('clock_iron_green');
    g.bb(hx, hubY, hz, 0.7, 0.5, 0.7, 0.05); g.bb(MX, hubY, MZ, 0.5, 0.45, 0.5, 0.04);
    for (const [x, z] of [[hx, hz], [MX, MZ]]) for (const s of [-1, 1]) g.rod([x + s * 0.25, hubY + 0.2, z], [x + s * 0.25, H, z], 0.03, 0.03, 6);
    g.m('clock_brass_old'); g.bb(hx, hubY - 0.28, hz, 0.8, 0.06, 0.8, 0.01); g.bb(hx, hubY + 0.28, hz, 0.8, 0.06, 0.8, 0.01);
  });
  const shaft = (A, B, key) => {
    // rotating line shaft between two points, with visible couplings
    const mid = v3.lerp(A, B, 0.5), d = v3.sub(B, A), L = v3.len(d), n = v3.scale(d, 1 / L);
    const yaw = Math.atan2(n[0], n[2]), pitch = Math.acos(clamp(n[1], -1, 1));
    const base = m4.compose([0, 0, 0], [pitch, 0, 0]), M4 = new Float32Array(16), S4 = new Float32Array(16), o = { matrix: M4 };
    R.mover(mid[0], mid[1], mid[2], yaw, (g) => {
      g.m('clock_steel').cyl(0, -L / 2, 0, 0.04, 0.04, L, 8, 0);
      const k = Math.max(1, Math.round(L / 1.6));
      for (let i = 0; i <= k; i++) { const y = -L / 2 + 0.3 + ((L - 0.6) * i) / k; g.m('clock_brass').cyl(0, y - 0.06, 0, 0.09, 0.09, 0.12, 10, 3); g.m('clock_iron').bb(0.09, y, 0, 0.06, 0.16, 0.05, 0.01); g.bb(-0.09, y, 0, 0.06, 0.16, 0.05, 0.01); }
      g.m('clock_copper'); for (let i = 0; i < k; i++) g.bx(0.03, -L / 2 + 0.5 + ((L - 0.6) * i) / k, -0.012, 0.05, -L / 2 + ((L - 0.6) * (i + 1)) / k, 0.012);
    }, anim((p) => { m4.compose([0, 0, 0], p * 1.5, 1, S4); m4.multiply(base, S4, M4); return o; }), { key });
  };
  shaft([MX, crownY + 0.1, MZ], [MX, hubY - 0.2, MZ]);
  shaft([MX + 0.25, hubY, MZ], [hx - 0.35, hubY, hz]);
  // bevel wheel under the hub
  R.mover(hx, hubY - 0.4, hz, 0, (g) => g.in(0, 0, 0, [-HP, 0, 0], () => gear(g, 32, 0.04, 0.08, { mat: 'clock_brass', spokes: 6, curve: 0.3 })), anim((p, o) => { o.ry = p * 0.8; return o; }));
  for (const w of R.windows) {
    // run out above the dial, drop through a gearbox at the dial head, then down the face? Feed from the top via a raking shaft to a box beside the bezel.
    const tx = w.nz, tz = -w.nx; // along wall
    const side = w.nx < -0.5 ? 1 : w.nz < -0.5 ? -1 : 1;
    const off = DIAL_R + 0.75;
    let P = [w.x + w.nx * 0.75 + tx * off * side, hubY - 0.6, w.z + w.nz * 0.75 + tz * off * side];
    if (core.d(P[0], P[2]) < 0.6) P = [w.x + w.nx * 0.75 - tx * off * side, hubY - 0.6, w.z + w.nz * 0.75 - tz * off * side];
    if (w.nx > 0.5) continue; // the west dial is fed straight from the movement
    const A = [hx, hubY, hz], dir = v3.norm(v3.sub(P, A));
    shaft(v3.mad(A, dir, 0.4), v3.mad(P, dir, -0.2));
    const Q = [P[0], DIAL_Y, P[2]];
    shaft([P[0], P[1] - 0.2, P[2]], [Q[0], Q[1] + 0.2, Q[2]], 'clock_drop');
    R.geo((g) => {
      g.m('clock_iron_green');
      for (const q of [P, Q]) { g.in(q[0], q[1], q[2], w.yaw, () => { g.m('clock_iron_green').bb(0, 0, 0, 0.42, 0.42, 0.42, 0.04); g.bb(0, 0, -0.45, 0.14, 0.14, 0.6, 0.02); g.bb(0, 0, -0.72, 0.4, 0.5, 0.06, 0.01); g.m('clock_brass_old').bb(0, 0, 0.22, 0.3, 0.3, 0.03, 0.01); }); }
      const C = [w.x + w.nx * 0.2, DIAL_Y, w.z + w.nz * 0.2], E2 = v3.lerp(Q, [w.x + w.nx * 0.75, DIAL_Y, w.z + w.nz * 0.75], 0.2);
      g.m('clock_steel').rod(Q, [E2[0], E2[1], E2[2]], 0.05, 0.05, 8); void C;
    });
  }

  // ================================================================ driving weights in a cage
  {
    const wx = 4.75, wz = -2.6;
    R.solid(wx, wz, 1.5, 2.3, 3, 0);
    R.geo((g) => {
      g.m('trim_dark').bmm(wx - 0.8, 0, wz - 1.2, wx + 0.8, 0.25, wz + 1.2, 0.03, { skip: 'y' });
      g.m('clock_straw_old').soft(wx, 0.35, wz, 1.2, 0.25, 2.0, 0.1, 0.03, 1); // buffer sack
      g.m('clock_iron_green');
      for (const i of [-1, 1]) for (const j of [-1, 1]) { g.bb(wx + i * 0.7, H / 2, wz + j * 1.1, 0.12, H, 0.12, 0.02); }
      for (let y = 1.2; y < H - 0.5; y += 2.4) { for (const i of [-1, 1]) g.bb(wx + i * 0.7, y, wz, 0.07, 0.1, 2.2, 0.01); for (const j of [-1, 1]) g.bb(wx, y, wz + j * 1.1, 1.4, 0.1, 0.07, 0.01); }
      g.m('clock_iron');
      for (let k = 1; k < 10; k++) for (const i of [-1, 1]) g.bx(wx + i * 0.7 - 0.012, 0.25, wz - 1.1 + k * 0.22 - 0.012, wx + i * 0.7 + 0.012, 3.6, wz - 1.1 + k * 0.22 + 0.012, 'yY');
      for (let k = 1; k < 6; k++) for (const j of [-1, 1]) g.bx(wx - 0.7 + k * 0.233 - 0.012, 0.25, wz + j * 1.1 - 0.012, wx - 0.7 + k * 0.233 + 0.012, 3.6, wz + j * 1.1 + 0.012, 'yY');
      // head pulleys and rope run back toward the movement
      for (const j of [-0.5, 0.5]) {
        g.in(wx, H - 1.0, wz + j, 0, () => { g.m('clock_iron'); hoop(g, 0.3, 0.38, -0.05, 0.05, 20, 0.01); for (let i = 0; i < 4; i++) g.in(0, 0, 0, [0, 0, (i / 4) * PI], () => g.bb(0, 0, 0, 0.64, 0.05, 0.04, 0)); });
        g.m('clock_rope').rod([wx, H - 0.63, wz + j], [MX, H - 0.63, MZ + j * 0.3 - 0], 0.025, 0.025, 5, false);
      }
      g.m('clock_iron').rod([wx, H - 1.0, wz - 1.15], [wx, H - 1.0, wz + 1.15], 0.05, 0.05, 8);
    });
    [[-0.5, 6.5, 0.36, 1.5], [0.5, 4.2, 0.3, 1.2]].forEach(([j, y, r, h], i) => {
      const x = wx + 0.36, z = wz + j, topY = H - 1.0;
      R.mover(x, y, z, 0, (g) => { weightGeo(g, r, h); g.m('clock_rope').cyl(0, 0.3, 0, 0.025, 0.025, topY - y + 1.5, 6, 0); },
        anim((p, o) => { const u = ((p / 240 + i * 0.4) % 1); o.y = 1.2 - 2.4 * (u < 0.97 ? u / 0.97 : 1 - (u - 0.97) / 0.03); o.ry = p * 0.05; return o; }), { pad: 3 });
    });
  }

  // ================================================================ catwalks
  const cat = (x0, z0, x1, z1, alongX) => {
    R.floor(x0, z0, x1, z1, CW, { th: 0.25 });
    R.geo((g) => {
      deck(g, x0, z0, x1, z1, CW, { alongX, mat: 'oak', beam: 'clock_iron_green', tint: 1 });
    });
  };
  const guard = (pts) => { for (let i = 0; i < pts.length - 1; i++) railCol(R, pts[i], pts[i + 1]); R.geo((g) => ironRail(g, pts)); };
  const xw = X0 + CD, zn = Z0 + CD, zs = Z1 - CD, nEnd = 0.4, sEnd = 1.0, foot = 5.0;
  cat(X0, Z0, xw, Z1, false); cat(xw, Z0, nEnd, zn, true); cat(xw, zs, sEnd, Z1, true);
  guard([[nEnd, CW, zn], [xw, CW, zn], [xw, CW, zs], [sEnd, CW, zs], [sEnd, CW, Z1 - 0.05]]);
  const fa = [foot, 0, Z0 + CD / 2 + 0.03], fb = [nEnd, CW, Z0 + CD / 2 + 0.03];
  const side = flight(R, fa, fb, CD - 0.1, { sides: [] });
  const inner = side(1)[0][2] > fa[2] ? side(1) : side(-1);
  { const n = 6; for (let i = 1; i < n; i++) { const u = v3.lerp(inner[0], inner[1], i / n), v = v3.lerp(inner[0], inner[1], (i + 1) / n); railCol(R, u, v, 1.1 + v[1] - u[1]); } }
  R.geo((g) => {
    // iron stair
    const n = 15, run = (foot - nEnd) / n, rise = CW / n;
    for (let i = 0; i < n; i++) { const x = foot - (i + 0.5) * run, y = (i + 0.8) * rise; g.m('oak').jit(0.2); g.bb(x, Math.min(CW, y) - 0.025, fa[2], run + 0.04, 0.05, CD - 0.16, 0.01); }
    g.c(1).m('clock_iron_green');
    for (const s of [-1, 1]) g.bar([foot + 0.1, 0.0, fa[2] + s * (CD / 2 - 0.06)], [nEnd, CW - 0.12, fa[2] + s * (CD / 2 - 0.06)], 0.06, 0.3, 0.01);
    ironRail(g, [[inner[0][0] - 0.2, 0.15, inner[0][2]], [inner[1][0], CW, inner[1][2]]], { bars: true });
    // edge girders and brackets
    g.m('clock_iron_green');
    g.bb(xw, CW - 0.16, 0, 0.08, 0.3, zs - zn, 0.01); g.bb((xw + nEnd) / 2, CW - 0.16, zn, nEnd - xw, 0.3, 0.08, 0.01); g.bb((xw + sEnd) / 2, CW - 0.16, zs, sEnd - xw, 0.3, 0.08, 0.01); g.bb(sEnd, CW - 0.16, (zs + Z1) / 2, 0.08, 0.3, CD, 0.01);
    const brk = (x, z, yaw) => g.in(x, CW - 0.25, z, yaw, () => { g.bb(0, -0.5, 0.04, 0.1, 1.0, 0.08, 0.01); g.bb(0, -0.04, CD / 2, 0.08, 0.08, CD, 0.01); g.tube(curve(6, (t) => [0, -0.95 + 0.9 * Math.sin(t * HP), 0.05 + (CD - 0.15) * (1 - Math.cos(t * HP))]), 0.03, { seg: 5 }); g.in(0, -0.28, 0.25, [0, 0, HP], () => g.torus(0, 0, 0, 0.16, 0.018, 12, 4)); });
    for (let z = -4.5; z <= 4.6; z += 1.8) brk(X0, z, HP);
    for (let x = -4.6; x <= nEnd; x += 1.65) brk(x, Z0, 0);
    for (let x = -4.6; x <= sEnd; x += 1.8) brk(x, Z1, PI);
  });
  // slender columns under the catwalk edge
  for (const [x, z] of [[xw - 0.08, zn - 0.08], [xw - 0.08, zs + 0.08], [xw - 0.08, -2.6], [xw - 0.08, 2.6], [nEnd - 0.08, zn - 0.08], [sEnd - 0.08, zs + 0.08], [-2.4, zn - 0.08]]) {
    R.post(x, z, 0.1, CW, { shadow: 0.3 });
    R.geo((g) => { g.m('clock_iron_green').lathe([[0.14, 0], [0.14, 0.1], [0.09, 0.18], [0.07, 0.4], [0.06, CW - 0.7], [0.09, CW - 0.6], [0.07, CW - 0.55], [0.16, CW - 0.3], [0.16, CW - 0.25]], { x, z, seg: 10 }); });
  }

  // ================================================================ wall-mounted auxiliary train (south-west flank & north flank)
  // Each train is laid out in a narrow column on one flank, clear of the dial bezel and the corner shaft.
  const wallTrain = (w, u, y, s, sc = 1) => R.onWall(w, () => R.at(u, y, 0.3, 0, () => {
    const T = new Train();
    const m = 0.036 * sc, A = (d) => (s > 0 ? d : 180 - d);
    const g0 = T.root(0, 0, 40, m, 0, { mat: 'clock_brass_old', curve: 0.3 * s, spokes: 6, k: s, cheap: false });
    const g1 = T.mesh(g0, 18, A(70), { mat: 'clock_iron' });
    const g2 = T.coax(g1, 30, m * 0.85, 0.16, { mat: 'clock_brass', spokes: 5, curve: 0.3 });
    if (sc > 1.05) T.mesh(g2, 16, A(115), { mat: 'clock_copper' });
    T.mesh(g0, 22, A(-75), { mat: 'clock_copper', spokes: 5 });
    emitTrain(R, T, (t) => tick(t) * 0.3, { ax: [-0.28, 0.26] });
    R.geo((g) => {
      const ar = T.list.filter((q) => !q.host);
      g.m('clock_iron_green');
      for (let i = 1; i < ar.length; i++) { const p = ar[i].parent.host || ar[i].parent; member(g, [p.x, p.y], [ar[i].x, ar[i].y], 0.12, -0.2, 0.08); }
      for (const q of ar) { bearing(g, q.x, q.y, -0.16, 0.08); g.m('clock_iron'); zAxis(g, q.x, q.y, -0.32, () => g.cyl(0, 0, 0, 0.1, 0.08, 0.14, 8)); }
    });
  }));
  const W_ = (nx, nz) => R.windows.find((w) => w.nx * nx + w.nz * nz > 0.9);
  const wN = W_(0, 1), wS = W_(0, -1), wW = W_(1, 0), wE = W_(-1, 0);
  // north wall: local +x = world +x ; south wall: local +x = world -x ; east wall: local +x = world +z ; west: local +x = -z
  if (wN) wallTrain(wN, -4.5, 6.4, 1, 1.1);
  if (wS) wallTrain(wS, 4.5, 6.4, -1, 1.1);
  if (wW) wallTrain(wW, 4.5, 7.0, -1, 1.0);

  // ================================================================ clockmaker's corner
  // workbench under the south catwalk
  if (wS) R.onWall(wS, () => R.at(2.2, 0, 0, 0, () => {
    R.prop('workbench', 0, 0, 0.55, 0);
    R.geo((g) => {
      const d = R.d, y = 0.92;
      // tool board
      g.m('planks').bmm(-1.2, 1.2, 0.02, 1.2, 2.3, 0.07, 0.01);
      for (let i = 0; i < 11; i++) {
        const x = -1.05 + i * 0.21, k = i % 4; d.m('clock_steel');
        if (k === 0) { d.bx(x - 0.012, 1.75, 0.08, x + 0.012, 2.05, 0.095); d.m('walnut').cyl(x, 2.05, 0.1, 0.022, 0.018, 0.12, 6, 3); }
        else if (k === 1) { d.m('oak_light').bx(x - 0.015, 1.7, 0.08, x + 0.015, 2.05, 0.11); d.m('clock_iron').bb(x, 2.07, 0.1, 0.14, 0.05, 0.05, 0.01); }
        else if (k === 2) d.in(x, 1.95, 0.09, 0, () => gear(d, 14 + i, 0.012, 0.015, { cheap: true, mat: 'clock_brass' }));
        else { d.bar([x - 0.04, 1.75, 0.09], [x + 0.02, 2.1, 0.09], 0.015); d.bar([x + 0.04, 1.75, 0.09], [x - 0.02, 2.1, 0.09], 0.015); }
      }
      for (let i = 0; i < 5; i++) d.in(-0.9 + i * 0.45, 1.45, 0.09, 0, () => gear(d, 16 + ((i * 7) % 12), 0.014, 0.02, { cheap: true, mat: i % 2 ? 'clock_copper' : 'clock_brass_old' }));
      // vice
      d.m('clock_iron_green').bb(0.9, y + 0.08, 0.85, 0.16, 0.16, 0.22, 0.02); d.m('clock_steel').rod([0.75, y + 0.1, 1.0], [1.05, y + 0.1, 1.0], 0.01, 0.01, 5);
      // works in progress
      d.m('velvet_green').bx(-0.5, y, 0.4, 0.4, y + 0.01, 0.85, 'y');
      for (let i = 0; i < 6; i++) d.in(-0.4 + (i % 3) * 0.3 + g.R() * 0.05, y + 0.02, 0.52 + ((i / 3) | 0) * 0.2, [-HP, 0, i], () => gear(d, 12 + i * 3, 0.008, 0.012, { cheap: true, mat: i % 2 ? 'clock_brass' : 'clock_gilt' }));
      put(d, tpl('oilcan', oilCan), 0.6, y, 0.4, 2.5); put(d, tpl('oilcan', oilCan), -1.0, 0.24, 0.5, 1, 1.5);
      // drawers of parts under the bench
      for (let i = 0; i < 3; i++) { g.m('oak').jit(0.2); g.blk(-0.4 + i * 0.5, 0.24, 0.55, 0.44, 0.3, 0.5, 0.01); g.m('clock_brass').bb(-0.4 + i * 0.5, 0.4, 0.81, 0.1, 0.03, 0.02, 0.005); }
      g.c(1);
      // spare wheels leaning on the wall
      for (let i = 0; i < 3; i++) g.in(1.75 + i * 0.25, 0.62 - i * 0.12, 0.18 + i * 0.12, [-0.15, 0, i], () => gear(g, 30 - i * 5, 0.04, 0.06, { mat: ['clock_iron', 'clock_brass_old', 'clock_copper'][i], spokes: 5 }));
    });
    R.solid(2.0, 0.3, 1.4, 0.5, 1.2, 0);
    standLamp(R, -0.95, 0.92, 0.4, { i: 9, r: 8, s: 1.1 });
    candles(R, 0.55, 0.92, 0.75, { light: false });
    R.movable('book', -0.7, 0.92, 0.75, 0.3, { tint: [0.3, 0.12, 0.08] });
    R.breakable('bottle', 1.0, 0.92, 0.35, 0, { tint: [0.6, 0.4, 0.1] }); R.breakable('jar', 0.2, 0.92, 0.25, 0, { tint: [0.3, 0.4, 0.3], s: 0.8 });
    R.prop('stool', -0.2, 0, 1.5, 0.4, { seatOpts: { staff: true } });
    R.movable('stool', 0.9, 0, 1.75, 1.2);
  }));
  // regulator clocks collected on the north wall under the catwalk, and the warden's desk
  if (wN) R.onWall(wN, () => {
    R.geo((g) => { [[-4.3, 2.0, 0.26, 0], [-3.5, 1.7, 0.2, 1], [-1.6, 2.05, 0.24, 3], [-0.9, 1.75, 0.18, 2], [-4.0, 1.2, 0.14, 4]].forEach(([x, y, r, v]) => g.in(x, y, 0.02, 0, () => smallClock(g, r, v))); });
    R.at(-1.2, 0, 0, 0, () => {
      R.solid(0, 0.4, 1.5, 0.7, 0.8);
      R.geo((g) => { table(g, 0, 0.42, 1.5, 0.7, 0.8, { mat: 'walnut' }); g.in(0.45, 0.8, 0.3, 0, () => { g.m('mahogany').prism([[-0.2, 0], [0.2, 0], [0.2, 0.25], [0.1, 0.42], [-0.1, 0.42], [-0.2, 0.25]], -0.08, 0.06, { bevel: 0.01 }); g.in(0, 0.24, 0.06, 0, () => smallDial(g, 0.12)); }); });
      R.prop('book_open', -0.15, 0.8, 0.5, 0.1); R.prop('inkwell', 0.15, 0.8, 0.3); R.prop('hourglass', -0.6, 0.8, 0.25);
      candle(R, -0.55, 0.8, 0.55, { light: 5, r: 6 });
      R.movable('tome', 0.4, 0.8, 0.58, -0.3, { tint: [0.1, 0.2, 0.12], s: 0.8 });
    });
    R.prop('chest', -3.6, 0, 0.45, 0.05);
    R.breakable('vase', -3.4, 0.55, 0.45, 0, { s: 0.7, tint: [0.5, 0.4, 0.25] });
    R.prop('barrel', 0.0 + 1.2, 0, 0.5, 0, { s: 0.8 });
  });
  // a longcase regulator and a spare great wheel on trestles in the south corner
  R.at(1.75, 0, Z1 - 0.3, PI, () => {
    R.solid(0, 0, 0.7, 0.45, 2.6);
    R.geo((g) => {
      g.m('mahogany'); g.blk(0, 0, 0, 0.72, 0.7, 0.44, 0.02); g.blk(0, 0.7, -0.02, 0.56, 1.3, 0.36, 0.015); g.blk(0, 2.0, 0, 0.7, 0.7, 0.42, 0.02);
      g.bmm(-0.4, 2.7, -0.24, 0.4, 2.8, 0.26, 0.02); g.bmm(-0.34, 1.96, -0.22, 0.34, 2.02, 0.22, 0.01);
      g.m('black').vrect(-0.17, 0.9, 0.17, 1.85, 0.163);
      g.m('clock_brass').vrect(-0.008, 1.2, 0.008, 1.85, 0.166); discZ(g, 0, 1.2, 0.168, 0.1, 16);
      for (const s of [-1, 1]) { g.cyl(s * 0.3, 2.02, 0.22, 0.02, 0.02, 0.66, 6); finial(g, s * 0.32, 2.8, 0.15, 0.07); }
      finial(g, 0, 2.8, 0.05, 0.09);
      g.in(0, 2.35, 0.215, 0, () => smallDial(g, 0.24));
    });
  });
  // spare wheels racked against the east wall between the weight cage and the stair
  R.at(X1, 0, -0.35, -HP, () => {
    R.solid(0, 0.25, 1.5, 0.5, 1.3);
    R.geo((g) => {
      g.m('oak_dark').blk(0, 0, 0.3, 1.5, 0.12, 0.5, 0.015);
      for (let i = 0; i < 3; i++) g.in(-0.15 + i * 0.2, 0.78 - i * 0.13, 0.14 + i * 0.12, [-0.12, 0, i * 0.7], () => gear(g, 32 - i * 6, 0.04, 0.07, { mat: ['clock_iron', 'clock_brass_old', 'clock_copper'][i], spokes: 5 }));
      put(g, tpl('oilcan', oilCan), 0.62, 0.12, 0.45, 2, 1.3);
    });
  });
  R.prop('crate', 2.7, 0, 5.6, 0.2, { s: 0.8 });

  // ================================================================ lighting
  // key lights on the face of the movement
  hangLamp(R, -0.2, 6.4, -4.4, H, { s: 1.6, i: 16, r: 9 });
  hangLamp(R, -0.2, 6.4, 4.3, H, { s: 1.6, i: 14, r: 9 });
  hangLamp(R, 2.8, 5.6, -3.6, H, { s: 1.6, i: 10, r: 8 });
  R.light(0.0, 4.2, 2.2, { i: 26, r: 8, color: [1, 0.74, 0.48], flicker: 0.02, size: 0.6, vol: 0.1 }); // key on the great wheel
  R.light(0.4, 8.4, -1.4, { i: 22, r: 7, color: [1, 0.74, 0.48], flicker: 0.02, size: 0.6, vol: 0.1 }); // lifts the escapement
  R.light(-4.7, 5.5, -0.2, { i: 8, r: 6, color: [1, 0.7, 0.4], flicker: 0, size: 1 });
  if (wE) bracketLamp(R, X1, 2.3, -4.6, -HP, { i: 12, r: 10 });
  if (wN) bracketLamp(R, -3.0 + 5.6, CW + 1.6, Z0, 0, { i: 10, r: 9 });
  bracketLamp(R, X0, CW + 1.3, 3.4, HP, { i: 8, r: 7 });
  bracketLamp(R, X0, CW + 1.3, -3.4, HP, { i: 0 });
  R.light(core.x - 1.5, 7.5, core.z - 1.2, { i: 8, r: 9, color: AMBER, flicker: 0.05 });

  R.geo(() => {
    cobwebs(R, 4, 1.2);
    for (const [x, z, r] of [[-1, -3, 1.2], [3.5, -4.8, 1], [-4.6, 2, 0.9], [0, 3.5, 1.1]]) R.fx.stain(x, 0.005, z, r, 0.35);
  });
  R.emit(-0.5, 5, -0.5, { rate: 8, box: [4.5, 3.5, 4.5], velocity: [0.03, 0.02, 0.02], speed: 0.05, life: 9, size: 0.012, color: [1, 0.85, 0.6], alpha: 0.5, intensity: 0.7, turbulence: 0.2, shape: 'glow', fadeIn: 2 });

  // strike along with the bells
  R.cell.clockState = st;

  R.view([3.3, 1.75, -0.6], [-3.2, 4.6, -0.6], 74);
  R.view([0.6, 1.7, 4.3], [-3.0, 5.0, -2.5], 76);
  R.view([0.2, CW + 1.65, -5.6], [-2.8, 4.6, 1.5], 76);
  R.node(0.6, -0.6);
}

function smallDial(g, r) {
  g.m('clock_enamel'); discZ(g, 0, 0, 0.01, r, 20);
  g.m('clock_brass'); hoop(g, r, r * 1.15, -0.02, 0.025, 20);
  g.m('black'); for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; stroke(g, Math.cos(a) * r * 0.75, Math.sin(a) * r * 0.75, Math.cos(a) * r * 0.95, Math.sin(a) * r * 0.95, r * 0.08, 0.013); }
  stroke(g, 0, 0, r * 0.3, r * 0.4, r * 0.09, 0.015); stroke(g, 0, 0, -r * 0.6, r * 0.45, r * 0.06, 0.016);
}

export function onBell(W) { const st = W.cell('clock_room')?.mem?.clock; if (st) st.strike = 1; }

export default {
  style: { wall: 'stone_warm', trim: 'trim_warm', floor: 'flags_warm', ceiling: 'custom', wallTop: 11.4, ceilAt: () => 11.0, cornice: false, plinth: true, plainWindows: true, noShafts: true, tint: [0.45, 0.43, 0.42], floorTint: [0.6, 0.58, 0.56] },
  look: { min: 0.75, bounce: [0.05, 0.032, 0.018], day: 0.06, base: [0.006, 0.007, 0.01], sun: 0, grime: 0.8, haze: 0.005, topFall: 0.45 },
  reroute: true, fixtures: false, build,
};
