// Signature fittings: chandeliers, ladders, balustrades, flying books, armillary.
import { flameAt, CANDLE } from '../../lib.js';
import { TAU, PI, clamp, lerp, curve, rng, v3, m4, OAK, OAK2, GILT, BRASS, AMBER, SPINES, tmpl, put, q4, fz, fy, fyn, fx, fxn, fbox, rail, stile, bar2, ring2, foil, circle2, disc2, archPts, shift, scaleProf, ease, approach, sfx, starPts, finial, chain } from './common.js';
import { tome, openBook, globeBall } from './props.js';

// ------------------------------------------------------------------ chandelier
function chandGeo(r, tiers) {
  return tmpl(`chand:${r}:${tiers}`, (g) => {
    g.m(BRASS).c(0.9);
    const top = r * 1.5;
    // baluster stem
    g.lathe([[0, -0.75 * r], [0.05 * r, -0.62 * r], [0.04 * r, -0.5 * r], [0.16 * r, -0.36 * r], [0.2 * r, -0.22 * r], [0.15 * r, -0.08 * r], [0.07 * r, 0], [0.1 * r, 0.08 * r], [0.05 * r, 0.16 * r], [0.06 * r, 0.4 * r], [0.13 * r, 0.55 * r], [0.1 * r, 0.68 * r], [0.04 * r, 0.78 * r], [0.05 * r, 1.0 * r], [0.09 * r, 1.1 * r], [0.04 * r, 1.2 * r], [0.03 * r, top], [0.06 * r, top + 0.05], [0, top + 0.12]], { seg: 12 });
    for (let t = 0; t < tiers; t++) {
      const { rr, yy, n } = tier(r, t);
      // crown hoop
      const sg = r < 1.1 ? 28 : 40;
      g.lathe([[rr - 0.02, -0.07], [rr + 0.02, -0.07], [rr + 0.025, 0], [rr + 0.02, 0.07], [rr - 0.02, 0.07], [rr - 0.02, -0.07]], { y: yy, seg: sg });
      g.torus(0, yy + 0.09, 0, rr, 0.015, sg, 3); g.torus(0, yy - 0.09, 0, rr, 0.015, sg, 3);
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU;
        g.in(0, yy, 0, -a, () => {
          // S-scroll arm
          if (i % 2 === 0 || n < 10) g.tube(curve(10, (u) => [lerp(0.08 * r, rr, u), -0.28 * r * Math.sin(u * PI) * (1 - t * 0.3) + 0.0, 0]), 0.022, { seg: 5 });
          if (i % 2 === 0) g.tube(curve(8, (u) => { const b = u * 5; const k = 0.12 * r * (1 - u * 0.7); return [rr * 0.55 + Math.cos(b) * k, -0.12 * r + Math.sin(b) * k, 0]; }), 0.012, { seg: 4 });
          // drip pan + candle
          g.m(BRASS).c(0.9);
          g.lathe([[0.015, 0.07], [0.075, 0.12], [0.03, 0.125], [0.035, 0.17]], { x: rr, seg: 6 });
          // fleur between candles
          g.in(0, 0, 0, -PI / n, () => {
            g.in(rr, 0.1, 0, PI / 2, () => g.prism([[-0.05, 0], [0.05, 0], [0.07, 0.08], [0.02, 0.1], [0, 0.2], [-0.02, 0.1], [-0.07, 0.08]], -0.008, 0.008));
            g.lathe([[0, -0.26], [0.03, -0.18], [0.012, -0.09]], { x: rr, seg: 5 });
          });
          g.m('wax').c(1).cyl(rr, 0.16, 0, 0.026, 0.024, 0.2, 6);
          g.m(BRASS).c(0.9);
        });
      }
      // suspension rods
      for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU + 0.3; g.rod([Math.cos(a) * rr, yy + 0.08, Math.sin(a) * rr], [0, top, 0], 0.012, 0.012, 4, false); }
    }
    // swags under the main hoop
    const { rr, n } = tier(r, 0);
    g.m(GILT);
    for (let i = 0; i < n; i += 2) { const a = (i / n) * TAU, b = ((i + 2) / n) * TAU; g.sag([Math.cos(a) * rr, -0.08, Math.sin(a) * rr], [Math.cos(b) * rr, -0.08, Math.sin(b) * rr], 0.22, 0.012, 6, 3); }
    g.c(1);
  });
}
const tier = (r, t) => { const rr = r * (1 - t * (r > 1.5 ? 0.3 : 0.42)); return { rr, yy: t * r * (r > 1.5 ? 0.5 : 0.62), n: r < 1.1 ? (t ? 6 : 10) : [16, 12, 8][t] }; };

export function grandChandelier(R, x, y, z, top, o = {}) {
  const r = o.r || 1.3, tiers = o.tiers || 2;
  R.geo((g) => {
    put(g, chandGeo(r, tiers), x, y, z);
    g.m('library_iron');
    const y0 = y + r * 1.5 + 0.1;
    if (top - y0 > 0.2) { g.rod([x, y0, z], [x, top + 0.2, z], 0.02, 0.02, 5, false); for (let k = y0 + 0.5; k < top - 0.3; k += 0.9) g.lathe([[0.02, -0.08], [0.05, 0], [0.02, 0.08]], { x, y: k, z, seg: 6 }); }
  });
  for (let t = 0; t < tiers; t++) { const { rr, yy, n } = tier(r, t); for (let i = 0; i < n; i++) { const a = (i / n) * TAU; flameAt(R, x + Math.cos(a) * rr, y + yy + 0.36, z + Math.sin(a) * rr, { w: 0.04, h: 0.13 }); } }
  R.sprite('halo', x, y + 0.5, z, r * 1.8, r * 1.8, { i: 0.11, color: CANDLE });
  if (o.i === 0) return null;
  return R.light(x, y - 0.2, z, { i: o.i || 45, r: o.range || 17, color: o.color || [1.0, 0.64, 0.34], flicker: 0.04, size: 1.0, vol: o.vol ?? 0.08 });
}

// ------------------------------------------------------------------ lantern
export function lanternGeo(g, s = 1, col = [1, 0.66, 0.32], mat = 'library_lampglass', frame = BRASS) {
  g.in(0, 0, 0, 0, () => {
    g.m(frame).c(0.85);
    g.lathe([[0, -0.08], [0.04, -0.05], [0.1, 0], [0.11, 0.03], [0, 0.03]], { seg: 6, flat: true });
    g.lathe([[0.15, 0.3], [0.16, 0.32], [0.08, 0.4], [0.04, 0.44], [0.05, 0.47], [0, 0.54]], { seg: 6, flat: true });
    for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; g.rod([Math.cos(a) * 0.1, 0.02, -Math.sin(a) * 0.1], [Math.cos(a) * 0.14, 0.31, -Math.sin(a) * 0.14], 0.01, 0.01, 4, false); }
    g.m(mat).c(col); g.lathe([[0.095, 0.03], [0.132, 0.3]], { seg: 6, flat: true }); g.c(1);
  }, s);
}

// ------------------------------------------------------------------ balustrade
function balusterT(h) {
  return tmpl('bal:' + h, (g) => {
    g.m(OAK2);
    const r = 0.03;
    g.bx(-0.035, 0, -0.035, 0.035, 0.08, 0.035, 'y');
    g.lathe([[r * 1.1, 0.08], [r * 0.8, 0.12], [r * 1.5, h * 0.36], [r * 0.7, h * 0.72], [r * 1.05, h * 0.8], [r * 0.75, h * 0.86], [r * 1.1, h]], { seg: 6, crease: 70 });
  });
}
export function newel(g, x, y, z, h = 1.15, o = {}) {
  const w = o.w || 0.18;
  g.m(OAK); g.blk(x, y - (o.drop || 0), z, w, h + (o.drop || 0), w, 0.015);
  g.m(OAK2); g.blk(x, y, z, w + 0.05, 0.2, w + 0.05, 0.015, { skip: 'y' }); g.blk(x, y + h - 0.02, z, w + 0.06, 0.07, w + 0.06, 0.015);
  for (let i = 0; i < 4; i++) g.in(x, y, z, (i * PI) / 2, () => { g.m(OAK2); fbox(g, -w * 0.28, 0.3, w / 2 - 0.005, w * 0.28, h - 0.12, w / 2 + 0.012, 0.008); });
  if (o.lamp) {
    g.m(BRASS).lathe([[0.06, 0], [0.03, 0.06], [0.02, 0.2], [0.05, 0.24]], { x, y: y + h + 0.05, z, seg: 8 });
    g.in(x, y + h + 0.36, z, 0, () => lanternGeo(g, 1.0));
  } else if (o.finial !== false) finial(g, x, y + h + 0.05, z, 0.75, o.gilt ? GILT : OAK2);
}

/** Gothic oak balustrade from a to b ([x,y,z] on the walking line). */
export function balustrade(g, a, b, o = {}) {
  const h = o.h || 1.05, L = Math.hypot(b[0] - a[0], b[2] - a[2]);
  if (L < 0.15) return;
  const up = (p, d) => [p[0], p[1] + d, p[2]];
  const sloped = Math.abs(a[1] - b[1]) > 0.01;
  g.m(OAK2);
  g.sweep([up(a, h - 0.08), up(b, h - 0.08)], [[-0.05, 0], [0.05, 0], [0.065, 0.03], [0.06, 0.07], [0.03, 0.1], [-0.03, 0.1], [-0.06, 0.07], [-0.065, 0.03]], { closed: true, caps: true });
  g.m(OAK);
  g.sweep([up(a, sloped ? 0.02 : 0), up(b, sloped ? 0.02 : 0)], [[-0.05, -0.02], [0.05, -0.02], [0.05, 0.1], [0.035, 0.13], [-0.035, 0.13], [-0.05, 0.1]], { closed: true, caps: true });
  const bh = +(h - 0.08 - 0.12 - (sloped ? 0.02 : 0.12)).toFixed(2);
  const n = Math.max(2, Math.round(L / 0.17)), t = balusterT(bh);
  const yaw = Math.atan2(b[0] - a[0], b[2] - a[2]) - PI / 2;
  const y0 = sloped ? 0.14 : 0.12;
  for (let i = 0; i < n; i++) { const p = v3.lerp(a, b, (i + 0.5) / n); put(g, t, p[0], p[1] + y0 - (sloped ? 0.03 : 0), p[2], yaw, sloped ? [1, 1.08, 1] : 1); }
  // arcade under the handrail
  g.m(OAK);
  g.sweep([up(a, h - 0.08 - 0.12 - 0.03), up(b, h - 0.08 - 0.12 - 0.03)], [[-0.03, 0], [0.03, 0], [0.03, 0.04], [-0.03, 0.04]], { closed: true });
  const pw = +(L / n).toFixed(3);
  const arc = tmpl('balarc' + pw, (q) => { q.m(OAK2); const hw = pw / 2; for (const s of [-1, 1]) { const P = [[s * hw, 0.06], [s * hw, -0.06], [s * hw * 0.75, 0.0], [s * hw * 0.4, 0.04], [0, 0.055]]; q.prism(P, -0.018, 0.018); } });
  for (let i = 0; i < n; i++) { const p = v3.lerp(a, b, (i + 0.5) / n); put(g, arc, p[0], p[1] + h - 0.08 - 0.06, p[2], yaw); }
  if (o.posts) { const k = Math.max(1, Math.round(L / o.posts)); for (let i = 1; i < k; i++) { const p = v3.lerp(a, b, i / k); newel(g, p[0], p[1], p[2]); } }
}

// ------------------------------------------------------------------ rolling ladder
/** Ladder in local frame: rail at (y=h, z=0), foot at z=lean. Runs along x. */
export function ladderGeo(g, h, lean) {
  const w = 0.24, len = Math.hypot(h, lean), ang = Math.atan2(lean, h);
  const at = (t, x) => [x, 0.1 + (h - 0.1) * t + 0.0, lean * (1 - t) + 0.06];
  g.m(OAK2);
  for (const s of [-1, 1]) {
    const a = at(0, s * w), b = at(1.04, s * w);
    g.bar(a, b, 0.045, 0.11, 0.012, [0, Math.sin(ang), Math.cos(ang)]);
  }
  const n = Math.round(len / 0.3);
  for (let i = 1; i < n; i++) { const p = at(i / n, 0); g.m(i % 4 ? OAK2 : OAK); g.bb(0, p[1], p[2], w * 2, 0.03, 0.12, 0.008); }
  // handholds
  g.m(BRASS);
  for (const s of [-1, 1]) {
    const p0 = at(0.25, s * (w + 0.03)), p1 = at(0.75, s * (w + 0.03));
    g.tube([p0, [p0[0], p0[1] + 0.1, p0[2] + 0.1], [p1[0], p1[1] - 0.05, p1[2] + 0.1], p1], 0.014, { seg: 6 });
    // top hook and roller
    const t = at(1, s * w);
    g.tube([t, [t[0], h + 0.1, 0.05], [t[0], h + 0.1, -0.03], [t[0], h + 0.0, -0.05]], 0.014, { seg: 5 });
    g.in(s * w, h + 0.055, 0, [0, 0, PI / 2], () => g.cyl(0, -0.015, 0, 0.04, 0.04, 0.03, 10, 3));
    // foot wheel
    const f = at(0, s * w);
    g.bx(f[0] - 0.03, 0.06, f[2] - 0.04, f[0] + 0.03, 0.2, f[2] + 0.04);
    g.in(s * w, 0.065, f[2], [PI / 2, 0, 0], () => { g.m('iron').cyl(0, -0.02, 0, 0.065, 0.065, 0.04, 12, 3); g.m(BRASS).cyl(0, -0.025, 0, 0.025, 0.025, 0.05, 8, 3); });
  }
}
/** Brass rail along x at height h, standing off the press face (z=0 is the press face). */
export function ladderRail(g, x0, x1, h, off = 0.14) {
  g.m(BRASS);
  g.rod([x0, h, off], [x1, h, off], 0.02, 0.02, 8);
  const n = Math.max(1, Math.round((x1 - x0) / 1.3));
  for (let i = 0; i <= n; i++) { const x = lerp(x0 + 0.08, x1 - 0.08, i / n); g.tube([[x, h - 0.12, -0.02], [x, h - 0.1, off * 0.7], [x, h - 0.01, off]], 0.013, { seg: 5 }); g.bx(x - 0.03, h - 0.17, -0.02, x + 0.03, h - 0.07, 0.01); }
  for (const x of [x0, x1]) g.ball(x, h, off, 0.035, 8);
}

/**
 * Rail + ladder in the current R frame (press face at z=0, +z out).
 * o.mode 'static' | 'auto' | 'use'
 */
export function rollingLadder(R, x0, x1, h, at, o = {}) {
  const lean = o.lean || h * 0.24, off = 0.14;
  R.geo((g) => ladderRail(g, x0, x1, h, off));
  const key = `library_ladder_${h.toFixed(2)}_${lean.toFixed(2)}`;
  const build = (g) => ladderGeo(g, h, lean);
  if (!o.mode || o.mode === 'static') {
    R.geo((g) => g.in(at, 0, off, 0, () => put(g, tmpl(key, build), 0, 0, 0)));
    if (o.solid !== false) R.solid(at, off + lean * 0.75, 0.55, lean * 0.5, 1.6, 0, { shadow: 0.25 });
    return;
  }
  const lo = x0 + 0.4 - at, hi = x1 - 0.4 - at;
  if (o.mode === 'auto') {
    const ph = o.phase || 0, per = o.period || 38;
    R.mover(at, 0, off, 0, build, (t) => {
      // glide, pause, glide back in eased hops
      const u = ((t + ph) / per) % 1, k = u * 6, i = Math.floor(k), f = ease((k - i) * 1.8);
      const stops = [0, 0.35, 0.6, 1, 0.7, 0.25, 0];
      return { x: lerp(lo, hi, lerp(stops[i], stops[i + 1], f)) };
    }, { key, pad: Math.max(-lo, hi) + 1 });
    return;
  }
  // interactive: each use sends it to the other end
  const st = R.state('ladder:' + o.id, { target: 0, pos: 0 });
  const span = o.travel || Math.min(hi, 3);
  const wp = R.W3(at, 1.2, off + lean);
  const go = () => { st.target = st.target ? 0 : 1; R.W.ctx?.events.emit('audio:play', { name: 'creak', position: wp, volume: 0.5 }); };
  R.mover(at, 0, off, 0, build, (t, dt) => {
    const goal = st.target ? span : 0;
    if (dt > 0) { const d = goal - st.pos; st.v = approach(st.v || 0, clamp(d * 1.5, -1.4, 1.4), dt * 2.5); st.pos += st.v * dt; if (Math.abs(d) < 0.005) { st.pos = goal; st.v = 0; } }
    return { x: st.pos, rz: (st.v || 0) * 0.004 };
  }, { key, pad: span + 1, id: o.id, state: st, use: go, useY: 1.3, r: 0.9, prompt: '推动梯子 Slide the ladder', tags: ['ladder'] });
  // the fixed use point stays at the home end; add a second at the far end
  R.use(at + span, 1.3, off + lean * 0.6, '推动梯子 Slide the ladder', go, { state: st, r: 0.9, tags: ['ladder'] });
  const it = R.rec.items[R.rec.items.length - 2]; const p = R.W3(at, 1.3, off + lean * 0.6), q = R.P(at, 1.3, off + lean * 0.6); it.x = q[0]; it.z = q[2]; void p;
}

// ------------------------------------------------------------------ flying books
function wing(g, s, col, w = 0.24, d = 0.32) {
  // half of an open book hinged on the z axis, extending to s*x; pages face down (-y) like a bird? pages up.
  g.m('library_spine').c(col);
  const x0 = Math.min(0, s * w), x1 = Math.max(0, s * w);
  g.bx(x0, -0.012, -d / 2 - 0.01, x1, 0, d / 2 + 0.01);
  g.c(1).m(GILT).c(0.8); fyn(g, x0 + 0.03, -d / 2 + 0.03, x1 - 0.03, -d / 2 + 0.04, -0.013); fyn(g, x0 + 0.03, d / 2 - 0.04, x1 - 0.03, d / 2 - 0.03, -0.013);
  const H = (u) => 0.008 + 0.022 * Math.sin(Math.min(1, u * 2.2) * PI / 2) * (1 - 0.4 * u);
  g.c(1).m('pages').c(0.7, 0.64, 0.55);
  for (const e of [-1, 1]) for (let i = 0; i < 5; i++) { const u0 = i / 5, u1 = (i + 1) / 5, W = w - 0.01; g.face([s * u0 * W, 0, (e * d) / 2], [s * u1 * W, 0, (e * d) / 2], [s * u1 * W, H(u1), (e * d) / 2], [s * u0 * W, H(u0), (e * d) / 2], [0, 0, e]); }
  g.face([s * (w - 0.01), 0, -d / 2], [s * (w - 0.01), 0, d / 2], [s * (w - 0.01), H(1), d / 2], [s * (w - 0.01), H(1), -d / 2], [s, 0, 0]);
  g.m('paper').c(0.72, 0.64, 0.52);
  g.surf(5, 1, (u, v) => [s * u * (w - 0.01), H(u), d / 2 - v * d], { facing: [0, 1, 0], uv: (u, v) => [u, v] });
  // loose curled leaves
  for (const [a, k] of [[0.3, 0.05], [0.62, 0.08]]) g.in(0, 0.02, 0, [0, 0, s * a], () => g.surf(5, 1, (u, v) => [s * u * w * 0.93, Math.sin(u * PI * 0.8) * k - u * u * 0.03, d / 2 - v * d], { facing: [0, 1, 0], twoSided: true, uv: (u, v) => [u, v] }));
  g.c(1);
}

/**
 * A book flapping along a path. path(t) -> [x,y,z]. Two movers share the trajectory.
 */
export function flyingBook(R, c, path, o = {}) {
  const ci = o.ci ?? 0, col = SPINES[[0, 2, 3, 6, 4][ci % 5]].map((v) => v * 0.8), s = o.s || 1.0, ph = o.ph || 0, rate = o.rate || 5;
  const M = new Float32Array(16), L = new Float32Array(16);
  let pad = 2; for (let i = 0; i < 40; i++) { const p = path(i * 1.7); pad = Math.max(pad, Math.hypot(p[0] - c[0], p[1] - c[1], p[2] - c[2]) + 1); }
  for (const side of [-1, 1]) {
    R.mover(c[0], c[1], c[2], 0, (g) => wing(g, side, col), (t) => {
      const p = path(t), q = path(t + 0.15);
      const dx = q[0] - p[0], dy = q[1] - p[1], dz = q[2] - p[2], hz = Math.hypot(dx, dz) || 1e-4;
      const yaw = Math.atan2(dx, dz), pitch = -Math.atan2(dy, hz) * 0.6;
      const burst = 0.55 + 0.45 * Math.sin(t * 0.7 + ph * 3);
      const f = Math.sin(t * rate + ph);
      const flap = 0.25 + f * 0.6 * burst;
      m4.compose([p[0] - c[0], p[1] - c[1] - f * 0.04 * burst, p[2] - c[2]], [pitch, yaw, PI + (o.bank || 0.25)], s, M);
      m4.compose([0, 0, 0], [0, 0, side * flap], 1, L);
      return { matrix: m4.multiply(M, L, side < 0 ? (o._a ||= new Float32Array(16)) : (o._b ||= new Float32Array(16))) };
    }, { key: `library_wing_${ci % 5}_${side}`, pad });
  }
}
/** Closed book drifting and slowly tumbling. */
export function driftBook(R, x, y, z, o = {}) {
  const ci = o.ci ?? 1, ph = o.ph || 0, A = o.amp || [0.6, 0.25, 0.6];
  R.mover(x, y, z, 0, (g) => g.in(0, -0.04, 0, 0, () => tome(g, 0.24, 0.07, 0.32, SPINES[[6, 3, 2, 0, 4][ci % 5]].map((v) => v * 0.8), { clasp: true, metal: BRASS, pageCol: [0.7, 0.64, 0.55] })), (t) => ({
    x: Math.sin(t * 0.21 + ph) * A[0], y: Math.sin(t * 0.6 + ph * 2) * A[1], z: Math.cos(t * 0.17 + ph) * A[2],
    ry: t * 0.25 + ph, rx: 0.5 + Math.sin(t * 0.5 + ph) * 0.3, rz: Math.sin(t * 0.4 + ph) * 0.35, s: o.s || 1.0,
  }), { key: 'library_drift_' + (ci % 5), pad: 2 });
}

// ------------------------------------------------------------------ armillary sphere
export function hoop(g, r, w, t, seg = 48) { g.lathe([[r - t, -w / 2], [r, -w / 2], [r, w / 2], [r - t, w / 2], [r - t, -w / 2]], { seg, crease: 30 }); }

export function armillary(R, x, y, z, r, o = {}) {
  const st = R.state('armillary', { boost: 0, acc: 0 });
  const tilt = 0.42;
  // advance shared clock once per frame
  let last = -1;
  const clock = (t, dt) => { if (t !== last) { last = t; st.acc += dt * (1 + st.boost * 12); st.boost = Math.max(0, st.boost - dt * 0.12); } return st.acc + (o.t0 || 3); };
  const mk = (i, fn, spin, ax) => R.mover(x, y, z, 0, fn, (t, dt) => { const c = clock(t, dt); const A = m4.compose([0, 0, 0], [0, 0.5, tilt]); const B = m4.compose([0, 0, 0], ax === 'x' ? [c * spin, 0, 0] : [0, c * spin, 0]); return { matrix: m4.multiply(A, B) }; }, { key: 'library_arm_' + i, pad: r + 1 });
  mk(0, (g) => {
    g.m(BRASS);
    hoop(g, r, r * 0.07, r * 0.025, 64);
    g.in(0, 0, 0, [PI / 2, 0, 0], () => hoop(g, r * 0.99, r * 0.05, r * 0.025, 64));
    g.in(0, 0, 0, [0, 0, PI / 2], () => hoop(g, r * 0.99, r * 0.05, r * 0.025, 64));
    for (const s of [-1, 1]) g.in(0, s * r * 0.42, 0, 0, () => hoop(g, r * 0.905, r * 0.035, r * 0.02, 48));
    g.m(GILT); g.in(0, 0, 0, [0.41, 0, 0], () => { g.lathe([[r * 0.95, -r * 0.09], [r * 0.965, -r * 0.09], [r * 0.965, r * 0.09], [r * 0.95, r * 0.09], [r * 0.95, -r * 0.09]], { seg: 64, crease: 30 }); });
    g.rod([0, -r * 1.15, 0], [0, r * 1.15, 0], r * 0.015, r * 0.015, 6);
    for (const s of [-1, 1]) g.lathe(s > 0 ? [[0.03 * r, r * 1.1], [0.06 * r, r * 1.16], [0, r * 1.35]] : [[0, -r * 1.35], [0.06 * r, -r * 1.16], [0.03 * r, -r * 1.1]], { seg: 8 });
  }, 0.08, 'y');
  mk(1, (g) => {
    g.m(GILT);
    g.in(0, 0, 0, [1.1, 0, 0.3], () => hoop(g, r * 0.74, r * 0.05, r * 0.02, 48));
    g.in(0, 0, 0, [-0.9, 1, 0], () => hoop(g, r * 0.6, r * 0.04, r * 0.02, 40));
    const pl = [[0.74, 0.07, [0.7, 0.4, 0.25]], [0.6, 0.055, [0.4, 0.55, 0.7]], [0.45, 0.05, [0.8, 0.75, 0.6]]];
    pl.forEach(([d, s, c], i) => { const a = i * 2.3; g.m(BRASS).rod([0, 0, 0], [Math.cos(a) * d * r, 0, Math.sin(a) * d * r], 0.008 * r + 0.004, 0.008 * r + 0.004, 4, false); g.m('gloss').c(c).ball(Math.cos(a) * d * r, 0, Math.sin(a) * d * r, s * r, 12); g.c(1); });
    hoop(g, r * 0.45, r * 0.02, r * 0.015, 40);
  }, -0.2, 'y');
  mk(2, (g) => { g.m('glow').c(1, 0.62, 0.25).ball(0, 0, 0, r * 0.17, 16); g.c(1); g.m(GILT); for (let i = 0; i < 12; i++) g.in(0, 0, 0, [0, (i / 12) * TAU, (i % 2 ? 0.5 : -0.5)], () => g.in(r * 0.17, 0, 0, [0, 0, -PI / 2], () => g.cyl(0, 0, 0, r * 0.025, 0, r * 0.12, 4, 0))); }, 0.3, 'y');
  R.sprite('halo', x, y, z, r * 0.9, r * 0.9, { i: 0.25, color: [1, 0.65, 0.3], always: true });
  return st;
}
