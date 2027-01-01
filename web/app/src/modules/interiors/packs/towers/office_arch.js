// Headmaster's office: shell dressing, star dome and stair embellishment.
import { archFn, corbel, flameAt, CANDLE, WARM } from '../../lib.js';
import { TAU, PI, clamp, lerp, curve, opening, shift, archPts, offset2, p3, yawIn, yawOut, arcMould, arcWall, arcSlab, annulus, onRing, turned, finial, limb, starPts, stampOf, put } from './util.js';

export const DOME = { r: 9, ys: 8.25, rise: 3.05 };
const dfn = archFn(0.25);
export const domeY = (r) => DOME.ys + DOME.rise * dfn(clamp(r / DOME.r, 0, 1));
export const officeCeil = (x, z) => domeY(Math.hypot(x, z));

const TRIM = 'towers_trim', WOOD = 'towers_walnut', GILT = 'towers_gilt';

// ------------------------------------------------------------------ dome
export function buildDome(R, C, map) {
  R.geo((g, rnd) => {
    const { r, ys } = DOME, H = R.h;
    const holeR = C ? C.R + 0.22 : 0;
    const inHole = (x, z, m = 0) => C && Math.hypot(x - C.x, z - C.z) < holeR + m;
    // web: 14 gores aligned to the window rhythm
    const N = 14, ph = (map.wins[0]?.a ?? 0) + PI / 14;
    const NA = 112, NR = 16;
    const rad = (v) => r * Math.cos(v * PI * 0.5) ;
    g.m('towers_stars').c(0.9, 0.95, 1);
    g.surf(NA, NR, (u, v) => { const a = u * TAU, q = Math.max(0.02, rad(v)); return [Math.cos(a) * (q + (v === 0 ? 0.05 : 0)), domeY(q), Math.sin(a) * (q + (v === 0 ? 0.05 : 0))]; },
      { facing: [0, -1, 0], uv: (u, v, p) => [p[0], p[2]], ao: (u, v) => 0.75 + 0.25 * v,
        skip: (u, v) => { const a = u * TAU, q = rad(v); return inHole(Math.cos(a) * q, Math.sin(a) * q, -0.05); } });
    g.c(1);

    // cornice
    g.m(TRIM);
    const corn = [[0, 0], [0.06, 0.02], [0.08, 0.08], [0.14, 0.1], [0.16, 0.2], [0.26, 0.3], [0.34, 0.33], [0.36, 0.42], [0.3, 0.46], [0, 0.5]];
    arcMould(g, r + 0.01, 0, TAU, ys - 0.42, corn, 0.36, 0.5, { step: 0.7 });
    g.m(GILT).c(0.8); arcMould(g, r - 0.07, 0, TAU, ys - 0.36, 'torus', 0.035, 0.05, { step: 0.8 }); g.c(1);
    // dentils
    g.m(TRIM).c(0.92);
    for (let i = 0; i < 168; i++) { const a = (i / 168) * TAU; g.in(Math.cos(a) * (r - 0.14), ys - 0.3, Math.sin(a) * (r - 0.14), yawIn(a), () => g.bx(-0.05, 0, -0.05, 0.05, 0.1, 0.07, 'zY')); }
    g.c(1);

    // ribs
    const ribPath = (fa, r0, r1, n, dy = 0.03) => {
      const segs = [];
      let cur = [];
      for (let i = 0; i <= n; i++) { const t = i / n, q = lerp(r0, r1, t), a = fa(t, q), p = p3(a, q, domeY(q) + dy); if (inHole(p[0], p[2], 0.05)) { if (cur.length > 1) segs.push(cur); cur = []; } else cur.push(p); }
      if (cur.length > 1) segs.push(cur);
      return segs;
    };
    const boss = stampOf('domeboss', (q) => { q.m(GILT); q.lathe([[0, -0.2], [0.08, -0.17], [0.2, -0.08], [0.24, 0], [0.2, 0.12]], { seg: 12, rmod: (t) => 1 + 0.18 * Math.cos(t * TAU * 6) }); });
    const rIn = 1.5, rMid = 5.2, rOut = 7.3;
    for (let i = 0; i < N; i++) {
      const a = ph + (i / N) * TAU, da = TAU / N;
      g.m(TRIM);
      for (const s of ribPath(() => a, r - 0.05, rIn, 14)) g.rib(s, 0.26, 0.26);
      // slender gilt secondary rib and a single lierne lozenge per gore
      g.m(GILT).c(0.7);
      for (const s of ribPath((t) => a + da * 0.5 * Math.sin(t * PI * 0.5), rOut, rMid, 6)) g.rib(s, 0.07, 0.07, 'ribS');
      for (const s of ribPath((t) => a + da - da * 0.5 * Math.sin(t * PI * 0.5), rOut, rMid, 6)) g.rib(s, 0.07, 0.07, 'ribS');
      g.c(1);
      for (const [aa, q, s] of [[a + da / 2, rMid, 0.7], [a, rOut, 1], [a, 3.1, 0.8]]) { const p = p3(aa, q, domeY(q) - 0.16); if (!inHole(p[0], p[2], 0.3)) put(g, boss, p[0], p[1], p[2], aa, s); }
      // gilded stars scattered in the gores
      g.m(GILT).c(0.9);
      for (let k = 0; k < 2; k++) {
        const q = k ? 4.1 : 6.2, aa = a + da / 2, p = p3(aa, q, domeY(q) - 0.02);
        if (inHole(p[0], p[2], 0.5)) continue;
        const e = 0.05, slope = (domeY(q - e) - domeY(q + e)) / (2 * e);
        g.in(p[0], p[1], p[2], [PI / 2 - Math.atan(slope), yawIn(aa), 0], () => g.fill(starPts(8, 0.06, k ? 0.26 : 0.2), 0.01));
      }
      g.c(1);
      // corbel under each rib
      const cp = p3(a, r, 0);
      if (!inHole(cp[0], cp[2], 0.4)) onRing(g, a, r, ys - 0.42, () => { g.m(TRIM); corbel(g, 0, 0, 0.34, 0.5, 0.3); });
    }
    g.m(TRIM);
    for (const [q, w] of [[rOut, 0.16], [3.1, 0.16]]) for (const s of ribPath((t) => t * TAU, q, q, 84)) g.rib(s, w, w, 'ribS');
    // crown: gilded sun boss
    const cy = domeY(rIn);
    g.m(TRIM); g.lathe([[rIn + 0.2, domeY(rIn + 0.2) + 0.05], [rIn + 0.15, cy - 0.2], [rIn - 0.05, cy - 0.28], [rIn - 0.2, cy - 0.15], [rIn - 0.2, cy + 0.1]], { seg: 40, inward: false });
    g.lathe([[rIn - 0.2, cy + 0.1], [rIn - 0.2, cy - 0.15], [rIn - 0.05, cy - 0.28], [rIn + 0.15, cy - 0.2], [rIn + 0.2, domeY(rIn + 0.2) + 0.05]], { seg: 40 });
    g.m('towers_vault'); g.disc(0, cy - 0.05, 0, rIn, 32, -1);
    g.m(GILT);
    for (let i = 0; i < 24; i++) g.in(0, cy - 0.07, 0, (i / 24) * TAU, () => { const L = i % 2 ? 0.95 : 1.28; g.face([-0.09, 0, 0.3], [0.09, 0, 0.3], [0, -0.01, L], null, [0, -1, 0]); });
    g.lathe([[0, -0.75], [0.06, -0.6], [0.14, -0.5], [0.1, -0.4], [0.3, -0.25], [0.42, -0.08], [0.4, 0]], { y: cy - 0.06, seg: 16 });

    // collar around the stair opening
    if (C) {
      const n = 48, rc = holeR + 0.12, ro = holeR + 0.5;
      const inside = (p) => Math.hypot(p[0], p[2]) < r + 0.3;
      g.m(TRIM);
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU, b = ((i + 1) / n) * TAU;
        const A = C.P(a, rc, 0), B = C.P(b, rc, 0), A2 = C.P(a, ro, 0), B2 = C.P(b, ro, 0);
        if (!inside(A) && !inside(B)) continue;
        const ya = Math.min(domeY(Math.hypot(A[0], A[2])), domeY(Math.hypot(A2[0], A2[2]))) - 0.3, yb = Math.min(domeY(Math.hypot(B[0], B[2])), domeY(Math.hypot(B2[0], B2[2]))) - 0.3;
        const m = (a + b) / 2, nx = Math.cos(m), nz = Math.sin(m);
        g.face([A[0], ya, A[2]], [B[0], yb, B[2]], [B[0], H + 0.6, B[2]], [A[0], H + 0.6, A[2]], [-nx, 0, -nz]);
        g.face([A2[0], ya, A2[2]], [B2[0], yb, B2[2]], [B2[0], domeY(Math.hypot(B2[0], B2[2])) + 0.3, B2[2]], [A2[0], domeY(Math.hypot(A2[0], A2[2])) + 0.3, A2[2]], [nx, 0, nz]);
        g.face([A[0], ya, A[2]], [B[0], yb, B[2]], [B2[0], yb, B2[2]], [A2[0], ya, A2[2]], [0, -1, 0]);
      }
      // moulded lip following the dome
      const lip = [];
      for (let i = 0; i <= 64; i++) { const a = C.mouth + PI + (i / 64) * TAU, p = C.P(a, ro - 0.05, 0), q = C.P(a, rc, 0); if (Math.hypot(p[0], p[2]) > r) continue; p[1] = Math.min(domeY(Math.hypot(p[0], p[2])), domeY(Math.hypot(q[0], q[2]))) - 0.3; lip.push(p); }
      if (lip.length > 2) { g.m(GILT).c(0.85); g.tube(lip, 0.07, { seg: 6 }); g.c(1); g.m(TRIM); g.tube(lip.map((p) => [p[0], p[1] + 0.16, p[2]]), 0.1, { seg: 6 }); }
    }
  }, 'dome');
}

// ------------------------------------------------------------------ walls
export function buildWalls(R, C, map, skipLow) {
  R.geo((g, rnd) => {
    const r = R.r;
    const nearCore = (a, rr = r) => C && C.dist(Math.cos(a) * rr, Math.sin(a) * rr) < C.R + 0.35;
    // low dado all round, under the sills
    const dh = 1.12;
    g.m('panel_dark'); arcWall(g, r - 0.13, 0, TAU, 0, dh, { step: 0.8, rows: [0, 0.5, dh], ao: [0.6, 0.9, 1] });
    g.m(WOOD);
    arcMould(g, r - 0.12, 0, TAU, 0, 'plinth', 0.07, 0.22, { step: 0.8 });
    arcMould(g, r - 0.12, 0, TAU, dh - 0.06, 'dado', 0.08, 0.1, { step: 0.8 });
    annulus(g, r - 0.14, r + 0.02, dh + 0.03, { n: 72 });

    for (const w of map.wins) {
      onRing(g, w.a, w.chord, 0, () => {
        const hw = w.ww / 2;
        const pts = shift(opening('gothic', w.ww, w.hh, 8, w.hh * 0.55), 0, w.y0);
        // outer hood mould with label stops
        g.m(TRIM);
        const spring = pts[1][1];
        const head = offset2(pts.filter((p) => p[1] >= spring - 1e-3), 0.24);
        g.archMould(head, 'archivoltS', 0.12, 0.14, -0.02);
        for (const s of [-1, 1]) {
          g.m(TRIM);
          // engaged colonnettes flanking the window
          const x = s * (hw + 0.3);
          g.lathe([[0.1, 0], [0.1, 0.08], [0.065, 0.14], [0.06, spring - w.y0 - 0.2], [0.08, spring - w.y0 - 0.16], [0.065, spring - w.y0 - 0.12], [0.11, spring - w.y0], [0.12, spring - w.y0 + 0.06], [0, spring - w.y0 + 0.06]], { x, y: w.y0, z: 0.06, seg: 8 });
          g.blk(x, w.y0 - 0.14, 0.06, 0.24, 0.14, 0.24, 0.02);
          g.torus(x, (w.y0 + spring) / 2, 0.06, 0.07, 0.025, 8, 4);
          g.m(GILT).c(0.8); g.ball(x, spring + 0.12, 0.08, 0.06, 8); g.c(1);
        }
        // keystone
        g.m(TRIM); g.prism([[-0.1, w.y1 + 0.12], [0.1, w.y1 + 0.12], [0.15, w.y1 + 0.42], [-0.15, w.y1 + 0.42]], -0.02, 0.16, { bevel: 0.02 });
        // deeper sill shelf
        g.bmm(-hw - 0.2, w.y0 - 0.16, -0.1, hw + 0.2, w.y0 - 0.02, 0.2, 0.025);
        g.mould(-hw - 0.1, hw + 0.1, w.y0 - 0.3, 'cavetto', 0.12, 0.14, 0.02);
      });
    }

    // string course above the portrait zone is the cornice; add a slim frieze band between rows only where free
    for (const b of map.bays) {
      // upper blind tracery lunette above each bay, over the portraits
      const top = Math.max(7.0, ...b.slots.map((s) => s.y1 + 0.15));
      if (top < 7.3 && !nearCore(b.a)) {
        g.m(TRIM);
        arcMould(g, r + 0.01, b.a0 + 0.06, b.a1 - 0.06, 7.12, 'string', 0.08, 0.12, { caps: true });
        const n = 7;
        for (let i = 0; i < n; i++) {
          const a = lerp(b.a0 + 0.07, b.a1 - 0.07, (i + 0.5) / n), w = ((b.a1 - b.a0 - 0.14) * r) / n;
          onRing(g, a, r - 0.01, 7.26, () => {
            const pts = archPts('gothic', w - 0.14, 0.5, 4, { rise: 0.3 });
            g.m('towers_vault').c(1); g.fill(pts, 0.012);
            g.m(TRIM); g.archMould(pts, 'archivoltS', 0.06, 0.05, 0);
            g.m(GILT).c(0.8); g.fill(starPts(4, 0.03, 0.09).map((p) => [p[0], p[1] + 0.2]), 0.025); g.c(1);
          });
        }
      }
    }
    // floor border
    const skip = (x, z) => (C && C.dist(x, z) < C.R + 0.25) || (skipLow && skipLow(x, z));
    g.m('towers_inlay'); annulus(g, r - 0.75, r - 0.1, 0.004, { n: 96, skip });
    g.m(GILT).c(0.7); annulus(g, r - 0.8, r - 0.75, 0.005, { n: 96, skip }); annulus(g, 6.2, 6.25, 0.005, { n: 96, skip }); g.c(1);
    g.m('towers_inlay'); annulus(g, 6.25, 6.45, 0.004, { n: 96, skip });
  }, 'walls');
}

// ------------------------------------------------------------------ stair embellishment
export function dressStair(R, C) {
  if (!C) return;
  const { R: cr, r0 } = C, up = C.up;
  const inside = (p, m = 0.3) => Math.hypot(p[0], p[2]) < R.r - m;
  const a0 = C.mouth + C.gap, a1 = C.mouth + TAU - C.gap;
  // newel posts flanking the entrance
  const posts = [a0 + 0.02, a1 - 0.02].map((a) => ({ a, p: C.P(a, cr + 0.16, 0) }));
  for (const q of posts) {
    R.post(q.p[0], q.p[2], 0.2, 1.6);
    const f = flameAt(R, q.p[0], 1.98, q.p[2], { w: 0.035, h: 0.1 });
    R.sprite('halo', q.p[0], 1.95, q.p[2], 0.5, 0.5, { i: 0.2, color: CANDLE });
    const l = R.light(q.p[0] * 0.93, 2.4, q.p[2] * 0.93, { i: 5, r: 6, color: CANDLE, flicker: 0.1 });
    R.flame(f, { light: l });
  }
  // lights washing the upper turns
  if (up) {
    for (const y of [4.6, 8.2]) { const p = C.P(C.mouth + 0.3, cr + 1.4, y); R.light(p[0], y, p[2], { i: 9, r: 7, color: WARM, flicker: 0.04, keepR: true }); }
  }
  R.geo((g) => {
    // curb around the well
    g.m('towers_tread');
    arcSlab(g, cr + 0.02, cr + 0.3, a0, a1, 0, 0.1, { cx: C.x, cz: C.z, outer: true, bottom: false, step: 0.4 });
    arcMould(g, cr + 0.3, a0, a1, 0, 'ovolo', 0.05, 0.1, { cx: C.x, cz: C.z, inward: false, step: 0.4 });
    g.m('towers_inlay'); annulus(g, cr + 0.35, cr + 0.6, 0.006, { cx: C.x, cz: C.z, a0: a0 - 0.1, a1: a1 + 0.1, n: 48, skip: (x, z) => Math.hypot(x, z) > R.r - 0.2 });
    g.m(GILT).c(0.75); annulus(g, cr + 0.6, cr + 0.65, 0.007, { cx: C.x, cz: C.z, a0: a0 - 0.1, a1: a1 + 0.1, n: 48, skip: (x, z) => Math.hypot(x, z) > R.r - 0.2 }); g.c(1);
    // threshold inlay
    const th = C.P(C.mouth, cr + 0.95, 0);
    g.in(th[0], 0.006, th[2], yawOut(C.mouth), () => {
      g.m('towers_inlay').hrect(-1.0, -0.42, 1.0, 0.42, 0);
      g.m(GILT).c(0.8); g.hfill(starPts(8, 0.12, 0.36), 0.003); g.c(1);
    });
    // gilded handrail cap and finial posts on the guard ring
    const ring = []; for (let i = 0; i <= 40; i++) { const p = C.P(lerp(a0, a1, i / 40), cr + 0.12, 1.03); if (inside(p, 0.25)) ring.push(p); }
    if (ring.length > 2) { g.m(GILT).c(0.85); g.tube(ring, 0.035, { seg: 6 }); g.c(1); }
    for (let i = 1; i < 8; i++) {
      const a = lerp(a0, a1, i / 8), p = C.P(a, cr + 0.14, 0); if (!inside(p, 0.4)) continue;
      g.m('towers_tread'); g.in(p[0], 0, p[2], yawOut(a), () => { g.blk(0, 0, 0, 0.2, 0.22, 0.2, 0.02); turned(g, 0, 0.2, 0, 0.85, 0.06, 'bal', 8); g.blk(0, 1.04, 0, 0.2, 0.06, 0.2, 0.015); g.m(GILT); finial(g, 0, 1.1, 0, 0.26, 0.06); });
    }
    // entrance newels with griffin-ish lamp finials
    for (const q of posts) g.in(q.p[0], 0, q.p[2], yawOut(C.mouth), () => {
      g.m('towers_tread');
      g.blk(0, 0, 0, 0.42, 0.18, 0.42, 0.03, { skip: 'y' }); g.blk(0, 0.18, 0, 0.34, 0.1, 0.34, 0.02);
      g.lathe([[0.15, 0.28], [0.16, 0.34], [0.12, 0.4], [0.15, 0.6], [0.1, 0.95], [0.09, 1.2], [0.13, 1.25], [0.11, 1.3], [0.17, 1.4], [0.17, 1.45]], { seg: 12 });
      g.blk(0, 1.45, 0, 0.38, 0.08, 0.38, 0.02);
      g.m(GILT); g.torus(0, 0.42, 0, 0.125, 0.02, 12, 4); g.torus(0, 1.25, 0, 0.13, 0.02, 12, 4);
      g.lathe([[0.1, 1.53], [0.04, 1.6], [0.05, 1.68], [0.03, 1.74], [0.13, 1.8], [0.14, 1.83], [0, 1.82]], { seg: 12 });
      for (let i = 0; i < 4; i++) g.in(0, 1.8, 0, (i / 4) * TAU + 0.78, () => limb(g, [[0, 0, 0.12], [0, 0.1, 0.17], [0, 0.22, 0.12], [0, 0.26, 0.15]], 0.012, 0.006, 4, 3));
      g.m('wax').cyl(0, 1.82, 0, 0.045, 0.042, 0.16, 10);
    });

    if (!up) return;
    // moulded stringer following the helix, with a gilt fillet
    const n = 90, t0 = up.f0, t1 = 1 - up.f1;
    const hp = (rr, dy, ta = t0, tb = t1, k = n) => curve(k, (u) => { const t = lerp(ta, tb, u); return C.P(up.A(t), rr, up.Y(t) + dy); });
    const clipT = up.tAt(R.h - 0.2);
    const tb = Math.min(t1, clipT);
    g.m('towers_tread');
    const dir = Math.sign(up.sw);
    const prof = [[-0.04, -0.5], [0.04, -0.5], [0.08, -0.44], [0.08, -0.36], [0.05, -0.33], [0.05, -0.12], [0.09, -0.08], [0.09, 0.06], [0.05, 0.1], [-0.12, 0.1], [-0.12, -0.5]];
    // sweep side = cross(t, up): for increasing angle side points inward
    const P = prof.map(([s, y]) => [s * -dir, y]);
    g.sweep(hp(cr + 0.02, 0, t0 + 0.01, tb), P, { closed: true, up: [0, 1, 0], crease: 40 });
    g.m(GILT).c(0.85); g.tube(hp(cr + 0.085, -0.22, t0 + 0.01, tb), 0.022, { seg: 5 });
    // rosettes on the stringer
    const ros = stampOf('rosette', (q) => { q.m(GILT); q.in(0, 0, 0, [PI / 2, 0, 0], () => q.lathe([[0.08, 0], [0.07, 0.02], [0.03, 0.03], [0.02, 0.05], [0, 0.05]], { seg: 8, rmod: (t) => 1 + 0.2 * Math.cos(t * TAU * 4) })); });
    for (let i = 3; i < up.n; i += 3) { const t = up.f0 + i * up.dt; if (t > tb) break; const a = up.A(t), p = C.P(a, cr + 0.07, up.Y(t) - 0.22); put(g, ros, p[0], p[1], p[2], yawOut(a)); }
    g.c(1);
    // soffit ribs
    g.m(TRIM).c(0.9);
    for (let i = 6; i < up.n; i += 4) { const t = up.f0 + i * up.dt; if (t > tb) break; const a = up.A(t), y = up.Y(t) - 0.42; g.rib([C.P(a, r0, y), C.P(a, cr * 0.6, y), C.P(a, cr - 0.05, y)], 0.12, 0.08, 'ribS'); }
    g.c(1);
    // twisted gilt strands and collars on the newel
    g.m(GILT).c(0.8);
    for (let k = 0; k < 3; k++) g.tube(curve(80, (u) => { const t = lerp(t0, tb, u); return C.P(up.A(t) + (k / 3) * TAU, r0 + 0.012, up.Y(t) + 1.2); }), 0.025, { seg: 4 });
    g.c(1);
    g.m('towers_tread');
    for (let y = 0.0; y < R.h; y += 4.35) g.lathe([[r0, y], [r0 + 0.06, y + 0.04], [r0 + 0.06, y + 0.1], [r0, y + 0.14]], { x: C.x, z: C.z, seg: 14 });
    // gilded cap on the handrail
    g.m(GILT).c(0.85); g.tube(hp(cr - 0.06, 1.03, t0, tb), 0.03, { seg: 5 }); g.c(1);
    // pendant drops under the stringer
    const drop = stampOf('drop', (q) => { q.m(GILT); q.lathe([[0, -0.22], [0.03, -0.15], [0.05, -0.1], [0.03, -0.05], [0.05, 0]], { seg: 6 }); });
    for (let i = 12; i < up.n; i += 6) { const t = up.f0 + i * up.dt; if (t > tb) break; const p = C.P(up.A(t), cr + 0.02, up.Y(t) - 0.5); put(g, drop, p[0], p[1], p[2]); }
  }, 'stair');

}
