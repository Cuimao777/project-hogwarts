// Architectural joinery of the library: gallery, stair, piers, surrounds.
import { TAU, PI, clamp, lerp, curve, rng, v3, OAK, OAK2, GILT, BRASS, tmpl, put, q4, fz, fzn, fy, fyn, fx, fxn, fbox, rail, stile, fieldPanel, panelling, bar2, ring2, foil, circle2, disc2, archPts, archHalf, shift, opening, offset2, finial, pinnacle, rosette, bracket, colonette, books3d, bookRun, booksTex, press, crown, stack, archHead, scaleProf, starPts, bez } from './common.js';
import { balustrade, newel, lanternGeo } from './fittings.js';
import { X0, X1, Z0, Z1, H, G, SLAB, UNDER } from './layout.js';
import { ceilAt, YS } from './ceiling.js';

/** Run fn in a frame on the segment a->b ([x,z]) with +z to the left... local +x along a->b, +z = right-hand normal (-dz, dx). */
export function edgeFrame(a, b) {
  const dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz);
  // local +x = (dx,dz)/L ; yaw such that (cos, -sin) = dir
  const yaw = Math.atan2(-dz, dx);
  return { L, yaw, nx: -dz / L, nz: dx / L };
}

/** Gallery deck slab. */
export function deck(g, x0, z0, x1, z1) {
  g.m('boards'); g.face([x0, G, z1], [x1, G, z1], [x1, G, z0], [x0, G, z0], [0, 1, 0], [[z1, x0], [z1, x1], [z0, x1], [z0, x0]]);
  g.m('library_coffer').ao(0.75); fyn(g, x0, z0, x1, z1, UNDER); g.ao(1);
}

/** Moulded fascia on an exposed deck edge. Outward normal is to the +z of edgeFrame(a,b). */
export function fascia(g, a, b) {
  const { L, yaw } = edgeFrame(a, b);
  g.in(a[0], 0, a[1], yaw, () => {
    g.m(OAK); fz(g, 0, UNDER - 0.12, L, G, 0); fzn(g, 0, UNDER - 0.12, L, UNDER, -0.2); fyn(g, 0, -0.2, L, 0, UNDER - 0.12);
    g.m('library_carve'); g.face([0, UNDER - 0.04, 0.004], [L, UNDER - 0.04, 0.004], [L, G - 0.1, 0.004], [0, G - 0.1, 0.004], [0, 0, 1], [[0, 0], [L * 1.25, 0], [L * 1.25, 0.3], [0, 0.3]]);
    g.m(OAK2); g.mould(-0.02, L + 0.02, G - 0.1, 'ovolo', 0.07, 0.1, 0); g.mould(0, L, UNDER - 0.14, 'torus', 0.05, 0.1, 0);
    g.m(GILT).c(0.75); fz(g, 0, UNDER - 0.045, L, UNDER - 0.03, 0.008); g.c(1);
    // dentils
    g.m(OAK2); const n = Math.floor(L / 0.16); for (let i = 0; i < n; i++) { const x = (i + 0.5) * (L / n); g.bx(x - 0.035, G - 0.15, 0, x + 0.035, G - 0.1, 0.035, 'zY'); }
  });
}

/** Carved oak pier carrying the gallery. */
export function pier(g, x, z, h = UNDER, s = 1) {
  const t = tmpl(`pier:${h}:${s}`, (q) => {
    const w = 0.3 * s;
    q.m(OAK); q.blk(0, 0, 0, w + 0.14, 0.3, w + 0.14, 0.02, { skip: 'y' });
    q.m(OAK2); q.blk(0, 0.3, 0, w + 0.07, 0.12, w + 0.07, 0.03, { skip: 'y' });
    q.m(OAK); q.blk(0, 0.42, 0, w * 0.8, h - 0.42 - 0.4, w * 0.8, 0.03);
    for (const i of [-1, 1]) for (const j of [-1, 1]) q.m(OAK2).cyl(i * w * 0.36, 0.42, j * w * 0.36, w * 0.16, w * 0.15, h - 0.82, 8, 0);
    q.m(GILT).c(0.8); for (const y of [0.5, h * 0.5, h - 0.5]) q.blk(0, y, 0, w + 0.06, 0.05, w + 0.06, 0.015); q.c(1);
    q.m(OAK2); q.lathe([[w * 0.6, h - 0.42], [w * 0.62, h - 0.36], [w * 0.85, h - 0.14], [w * 0.9, h - 0.12]], { seg: 8, phase: PI / 8 });
    q.blk(0, h - 0.13, 0, w + 0.2, 0.13, w + 0.2, 0.02);
  });
  put(g, t, x, 0, z);
}

/** Arcade between piers under a deck edge, in the edge frame. pts along the edge. */
export function arcade(g, a, b, n, o = {}) {
  const { L, yaw } = edgeFrame(a, b), w = L / n, rise = o.rise || Math.min(0.9, w * 0.3), top = UNDER - 0.12;
  g.in(a[0], 0, a[1], yaw, () => {
    for (let i = 0; i < n; i++) {
      const cx = (i + 0.5) * w, span = w - 0.3;
      const pts = shift(archPts('tudor', span, rise, 6, { rise, sill: false }), cx, top - rise - 0.08);
      g.m(OAK);
      g.wallHole(cx - w / 2, cx + w / 2, top - rise - 0.08, top, pts, -0.04, { depth: 0.14 });
      g.wallHole(cx - w / 2, cx + w / 2, top - rise - 0.08, top, pts, -0.18, { dir: -1 });
      g.m(OAK2); g.archMould(pts, 'archivoltS', 0.07, 0.05, -0.04);
      // cusping
      if (span > 2) { g.m(OAK2); const inner = offset2(pts, -0.0); void inner; for (const s of [-1, 1]) { const qx = cx + s * (w / 2 - 0.42), qy = top - 0.2; if (rise > 0.6) { g.m(GILT).c(0.75); bar2(g, foil(qx, qy, 0.11, 3, 15, 0.3, PI / 2), 0.02, 0.03, -0.03, true); g.c(1); } } }
      rosette(g, cx, top - 0.1, -0.02, 0.07);
    }
  });
}

// ------------------------------------------------------------------ grand stair
export function grandStair(g, S) {
  const { z, w, x0, xm0, xm1, x1, ym } = S, hw = w / 2;
  // local frame: origin at foot, +x' runs up the stair (toward -x world). yaw = PI => local +x = -x, local +z = -z
  const flight = (xa, xb, ya, yb) => {
    const L = xa - xb, rise = yb - ya, n = Math.round(rise / 0.18), r = rise / n, run = L / n;
    g.in(xa, ya, z, PI, () => {
      for (let i = 0; i < n; i++) {
        const y = (i + 1) * r, a = i * run;
        g.in(a, 0, 0, -PI / 2, () => { // local +z = -x' (downhill), local x across
          g.m(OAK2).jit(0.1).wear(0.25);
          rail(g, -hw, hw, y - 0.045, y, -run - 0.01, 0.035, 0.015);
          g.wear(0).c(1).m(OAK).ao(0.75); fz(g, -hw, y - r - 0.01, hw, y - 0.045, 0); g.ao(1);
          // runner
          const rw = hw - 0.28;
          g.m('library_runner2'); fy(g, -rw, -run, rw, 0.04, y + 0.006); g.ao(0.8); fz(g, -rw, y - r, rw, y + 0.006, 0.04); g.ao(1);
          g.m('wool_gold').c(0.7); for (const s of [-1, 1]) { const e = s * (rw - 0.07); fy(g, e - 0.02, -run, e + 0.02, 0.04, y + 0.009); fz(g, e - 0.02, y - r, e + 0.02, y, 0.043); } g.c(1);
          g.m(BRASS); g.bx(-rw - 0.04, y - r + 0.01, 0.04, rw + 0.04, y - r + 0.03, 0.06, 'zy');
        });
      }
      const open = ya > 0.5, R = rng(xa * 100 | 0);
      if (open) { // soffit
        g.m('library_coffer').ao(0.7); g.face([0, -0.3, -hw], [L, rise - 0.3, -hw], [L, rise - 0.3, hw], [0, -0.3, hw], v3.norm([rise, -L, 0])); g.ao(1);
      } else { g.m(OAK); g.face([L, 0, -hw], [L, 0, hw], [L, rise, hw], [L, rise, -hw], [1, 0, 0]); }
      for (const s of [-1, 1]) {
        g.in(0, 0, s * hw, s > 0 ? 0 : PI, () => {
          const X = (u) => (s > 0 ? u : -u), Y = (u) => (rise * u) / L;
          const ord = (a, b) => (a < b ? [a, b] : [b, a]);
          // moulded string
          g.m(OAK); g.prism([[X(0), open ? -0.36 : -0.0], [X(L), rise - 0.36], [X(L), rise + 0.14], [X(0), 0.22]], -0.03, 0.09);
          g.m(OAK2); g.bar([X(-0.02), 0.2, 0.04], [X(L), rise + 0.14, 0.04], 0.17, 0.07, 0.015);
          g.bar([X(open ? 0 : 0.5), Y(open ? 0 : 0.5) - 0.33, 0.1], [X(L), rise - 0.33, 0.1], 0.05, 0.06, 0.012);
          g.m(GILT).c(0.7); g.bar([X(0.3), Y(0.3) - 0.08, 0.095], [X(L - 0.1), Y(L - 0.1) - 0.08, 0.095], 0.012, 0.025, 0); g.c(1);
          if (!open) {
            // stepped bookshelves built into the flank
            g.m(OAK).c(0.5).ao(0.5); g.fill([[X(0.9), 0], [X(L), 0], [X(L), rise - 0.3], [X(0.9), Y(0.9) - 0.3]], -0.3); g.c(1).ao(1);
            g.m(OAK); g.prism([[X(0), 0], [X(1.0), 0], [X(1.0), Y(1.0) - 0.3], [X(0.45), 0]], -0.03, 0.07);
            const k = 4, u0 = 1.0, bw = (L - u0) / k;
            for (let i = 0; i < k; i++) {
              const ua = u0 + i * bw, ub = ua + bw, [a, b] = ord(X(ua), X(ub));
              g.m(OAK2); const [pa, pb] = ord(X(ua), X(ua + 0.07)); stile(g, pa, pb, 0, Y(ua + 0.07) - 0.3, -0.3, 0.07, 0.01);
              g.m(OAK); rail(g, a, b, 0, 0.16, -0.3, 0.08, 0.012, 'y');
              const lim = Y(ua) - 0.36;
              let y = 0.16;
              for (; y + 0.36 <= lim + 0.001; y += 0.38) { bookRun(g, a + 0.07, b - 0.07, y, 0.0, 0.32, R, 'ht'); g.m(OAK); rail(g, a, b, y + 0.345, y + 0.38, -0.3, 0.05, 0.008); }
              g.m(OAK); g.prism([[X(ua), y], [X(ub), y], [X(ub), Y(ub) - 0.3], [X(ua), Math.max(y + 0.01, Y(ua) - 0.3)]], -0.05, 0.05);
            }
            const [pa, pb] = ord(X(L - 0.07), X(L)); g.m(OAK2); stile(g, pa, pb, 0, rise - 0.3, -0.3, 0.07, 0.01);
          } else {
            // open raking arcade beneath the upper flight
            const k = 2;
            for (let i = 0; i < k; i++) {
              const ua = (i * L) / k + 0.14, ub = ((i + 1) * L) / k - 0.14, n = 12;
              const inner = [], outer = [];
              for (let j = 0; j <= n; j++) {
                const t = j / n, u = lerp(ua, ub, t), top = Y(u) - 0.36;
                const drop = 0.12 + 1.0 * Math.pow(Math.abs(t * 2 - 1), 2.2);
                inner.push([X(u), top - drop]); outer.push([X(u), top + 0.02]);
              }
              if (s < 0) { inner.reverse(); outer.reverse(); }
              g.m(OAK); g.band(inner, outer, -0.02, 0.07, { outer: false });
              g.m(OAK2); bar2(g, inner, 0.06, 0.13, 0.03);
              const um = (ua + ub) / 2; rosette(g, X(um), Y(um) - 0.43, 0.07, 0.06);
            }
          }
        });
      }
      if (open) for (const u of [L / 2, L - 0.16]) for (const s of [-1, 1]) post(g, u, -ya, s * (hw + 0.03), ya + (rise * u) / L - 0.2);
    });
  };
  const post = (g, x, y, zz, h) => {
    g.m(OAK); g.blk(x, y, zz, 0.2, h, 0.2, 0.02, { skip: 'y' });
    g.m(OAK2); g.blk(x, y, zz, 0.28, 0.3, 0.28, 0.02, { skip: 'y' }); g.blk(x, y + 0.3, zz, 0.24, 0.06, 0.24, 0.015);
    g.m(GILT).c(0.75); g.blk(x, y + h - 1.25, zz, 0.23, 0.05, 0.23, 0.01); g.c(1);
  };
  flight(x0, xm0, 0, ym);
  flight(xm1, x1, ym, G);
  // landing on four posts
  g.m(OAK); g.bx(xm1 - 0.05, ym - 0.32, z - hw - 0.09, xm0, ym - 0.05, z + hw + 0.09, 'Y');
  g.m(OAK2); g.bmm(xm1, ym - 0.06, z - hw - 0.12, xm0 + 0.03, ym, z + hw + 0.12, 0.015);
  g.m('library_runner2'); fy(g, xm1, z - hw + 0.28, xm0 + 0.03, z + hw - 0.28, ym + 0.006);
  for (const s of [-1, 1]) {
    for (const x of [xm0 - 0.1, xm1 + 0.1]) post(g, x, 0, z + s * (hw + 0.03), ym - 0.3);
    g.in((xm0 + xm1) / 2, 0, z + s * (hw + 0.03), s > 0 ? 0 : PI, () => {
      const w = xm0 - xm1 - 0.4, pts = shift(archPts('tudor', w, 0.6, 6, { rise: 0.6, sill: false }), 0, ym - 0.32 - 0.68);
      g.m(OAK); g.wallHole(-w / 2, w / 2, ym - 1.0, ym - 0.32, pts, 0.05, { depth: 0.1 }); g.wallHole(-w / 2, w / 2, ym - 1.0, ym - 0.32, pts, -0.05, { dir: -1 });
      g.m('library_carve'); g.face([-w / 2 - 0.2, ym - 0.3, 0.065], [w / 2 + 0.2, ym - 0.3, 0.065], [w / 2 + 0.2, ym - 0.08, 0.065], [-w / 2 - 0.2, ym - 0.08, 0.065], [0, 0, 1], [[0, 0], [2.4, 0], [2.4, 0.3], [0, 0.3]]);
    });
  }
  // curtail step at the foot
  g.m(OAK2);
  for (const s of [-1, 1]) g.lathe([[0.3, 0], [0.3, 0.14], [0.33, 0.15], [0.33, 0.18], [0, 0.18]], { x: x0 - 0.12, z: z + s * (hw + 0.04), seg: 16 });
  // balustrades and newels
  for (const s of [-1, 1]) {
    const zz = z + s * (hw + 0.03);
    balustrade(g, [x0 - 0.12, 0.2, zz], [xm0, ym + 0.12, zz]);
    balustrade(g, [xm0, ym, zz], [xm1, ym, zz]);
    balustrade(g, [xm1, ym + 0.2, zz], [x1, G + 0.12, zz]);
    newel(g, x0 - 0.12, 0.18, zz, 1.25, { w: 0.24, lamp: true });
    newel(g, xm0, ym, zz, 1.2, { w: 0.2, drop: 0.3, gilt: true });
    newel(g, xm1, ym, zz, 1.25, { w: 0.2, drop: 0.3, lamp: true });
    newel(g, x1 - 0.05, G, zz, 1.2, { w: 0.2, gilt: true });
  }
}

// ------------------------------------------------------------------ upper presses following the vault
/** Tall press whose top is a gothic gable / follows maxTop(x) . Built in wall frame; toWorld maps local x -> [X,Z]. */
export function tallPress(g, x0, x1, y0, h, R, o = {}) {
  const d = o.d || 0.45;
  // lower stage with a projecting plinth cupboard
  const lower = o.lower ?? 0;
  let y = y0;
  if (lower > 0) {
    const ld = d + 0.18;
    g.m(OAK); g.bx(x0, y, 0, x1, y + lower - 0.05, ld - 0.03, 'yz');
    g.m(OAK2); g.mould(x0 - 0.02, x1 + 0.02, y, 'plinth', 0.05, 0.16, ld - 0.03);
    const n = Math.max(1, Math.round((x1 - x0) / 0.62)), w = (x1 - x0) / n;
    for (let i = 0; i < n; i++) {
      const a = x0 + i * w; g.m(OAK2).jit(0.1);
      fbox(g, a + 0.02, y + 0.18, ld - 0.03, a + w - 0.02, y + lower - 0.1, ld, 0.01);
      fieldPanel(g, a + 0.1, y + 0.26, a + w - 0.1, y + lower - 0.18, ld, 0.02, 0.05);
      g.c(1).m(BRASS); const kx = i % 2 ? a + 0.08 : a + w - 0.08; g.bx(kx - 0.015, y + lower * 0.55, ld, kx + 0.015, y + lower * 0.55 + 0.03, ld + 0.03, 'z');
    }
    g.m(OAK2).wear(0.2); g.bmm(x0 - 0.04, y + lower - 0.06, 0, x1 + 0.04, y + lower, ld + 0.06, 0.018); g.wear(0);
    y += lower;
  }
  const res = press(g, x0, x1, y, h - lower, R, { base: 0.22, ...o, d, eye: (o.eye ?? 1.6) - lower, near: (o.near ?? 2.6) - lower, mid: (o.mid ?? 3.8) - lower, ...(lower > 0 ? { base: 0.06 } : {}) });
  return res;
}

/** Cresting above a press crown: gablets and pinnacles per bay. */
export function cresting(g, res, x0, y, d, o = {}) {
  const { nb, bw } = res; if (!nb) return;
  const gh = o.gh || Math.min(0.9, bw * 0.6);
  for (let i = 0; i <= nb; i++) {
    const x = clamp(x0 + i * bw, x0 + 0.1, x0 + nb * bw - 0.1);
    if (o.maxY && o.maxY(x) < y + 1.0) continue;
    pinnacle(g, x, y, d - 0.05, o.ps || 1.05, OAK2);
  }
  for (let i = 0; i < nb; i++) {
    const cx = x0 + (i + 0.5) * bw, w = bw - 0.3;
    if (o.maxY && o.maxY(cx) < y + gh + 0.3) continue;
    const t = tmpl(`gable:${w.toFixed(2)}:${gh.toFixed(2)}`, (q) => {
      const outer = [[-w / 2, 0], [w / 2, 0], [0, gh]];
      q.m(OAK); q.prism(outer, -0.06, 0.04);
      q.m(OAK2); bar2(q, [[-w / 2 - 0.04, -0.02], [0, gh + 0.04], [w / 2 + 0.04, -0.02]], 0.07, 0.16, 0.02);
      const r = Math.min(w * 0.2, gh * 0.3);
      q.m('black'); disc2(q, 0, gh * 0.36, r, 0.045, 14);
      q.m(GILT).c(0.8); ring2(q, 0, gh * 0.36, r, 0.03, 0.03, 0.055, 16); bar2(q, foil(0, gh * 0.36, r * 0.85, 4, 20, 0.3, PI / 4), 0.02, 0.025, 0.055, true); q.c(1);
      finial(q, 0, gh, 0.02, 0.6, GILT);
      // crockets
      q.m(OAK2); for (const s of [-1, 1]) for (let k = 1; k < 4; k++) { const u = k / 4; q.in(s * (w / 2) * (1 - u), gh * u + 0.05, 0.02, [0, 0, -s * 0.6], () => q.bx(-0.03, 0, -0.03, 0.03, 0.09, 0.03, 'y')); }
    });
    put(g, t, cx, y, d - 0.08);
  }
}

/** Infill of shelving that follows an arched head (for lunettes / gables). rows shrink with the arch. */
export function archedFill(g, cx, y0, w, rise, d, R, o = {}) {
  const shape = o.shape || 'tudor';
  const half = archHalf(shape, w, rise, 10);
  const halfAt = (y) => { for (let i = 1; i < half.length; i++) if (half[i][1] >= y) { const a = half[i - 1], b = half[i]; return -lerp(a[0], b[0], (y - a[1]) / Math.max(1e-6, b[1] - a[1])); } return 0; };
  const pts = shift([...half, ...half.slice(0, -1).reverse().map(([x, y]) => [-x, y])], cx, y0);
  g.m(OAK).c(0.55).ao(0.45); g.fill(pts, 0.015); g.c(1).ao(1);
  const sh = 0.42;
  for (let y = 0; y + sh < rise; y += sh) {
    const hw = halfAt(y + sh) - 0.05; if (hw < 0.25) break;
    const hb = halfAt(y) - 0.02;
    booksTex(g, cx - hw, cx + hw, y0 + y, y0 * 0 + d - 0.08, sh - 0.05, R, {});
    g.m(OAK); rail(g, cx - hb, cx + hb, y0 + y + sh - 0.035, y0 + y + sh, 0.02, d - 0.01, 0.008);
    // fill the slivers beside with plain boards
    for (const s of [-1, 1]) { const a = cx + s * hw, b = cx + s * hb; fz(g, Math.min(a, b), y0 + y, Math.max(a, b), y0 + y + sh, d - 0.1); }
  }
  g.m(OAK2);
  const outer = offset2(pts, 0.16);
  g.band(pts, outer, 0, d + 0.02, { back: false });
  g.archMould(pts, 'archivoltS', 0.14, 0.08, d + 0.02);
  g.m(GILT).c(0.8); bar2(g, offset2(pts, 0.2), 0.03, 0.04, d * 0.5 + 0.2); g.c(1);
}

/** Shelving that climbs to follow the vault: top(x) is the highest allowed y at local x. */
export function vaultFill(g, x0, x1, y0, top, d, R, o = {}) {
  const W = x1 - x0, nb = o.nb || Math.max(1, Math.round(W / 1.3)), bw = W / nb, sh = o.shelf || 0.44;
  const mat = o.mat || OAK, mat2 = o.mat2 || OAK2, tex = o.tex || 'library_books';
  const T = (x) => Math.max(y0, top(x));
  let hi = 0; for (let i = 0; i <= 8; i++) hi = Math.max(hi, T(x0 + (W * i) / 8) - y0);
  if (hi < 0.5) return;
  const N = Math.max(4, Math.ceil(W / 0.5)), head = curve(N, (t) => { const x = x0 + W * t; return [x, T(x) + 0.0]; });
  g.m(mat).c(0.55).ao(0.45); g.fill([[x0, y0], [x1, y0], ...head.slice().reverse().map(([x, y]) => [x, y + 0.01])], 0.015); g.c(1).ao(1);
  for (let i = 0; i <= nb; i++) {
    const x = clamp(x0 + i * bw, x0 + 0.05, x1 - 0.05), h = T(x);
    if (h - y0 > 0.1) { g.m(mat); stile(g, x - 0.05, x + 0.05, y0, h, 0, d + 0.02, 0.012); }
  }
  for (let i = 0; i < nb; i++) {
    const a = x0 + i * bw + 0.05, b = x0 + (i + 1) * bw - 0.05, lim = Math.min(T(a), T(b)) - 0.08;
    let y = y0 + 0.02;
    for (; y + sh <= lim; y += sh) {
      booksTex(g, a, b, y, d - 0.07, sh - 0.05, R, { mat: tex });
      g.m(mat); rail(g, a, b, y + sh - 0.035, y + sh, 0.02, d - 0.005, 0.008);
    }
    // close the wedge above the last full shelf with a carved board
    const pts = [[a, y], [b, y]];
    for (let k = 4; k >= 0; k--) { const x = lerp(a, b, k / 4); pts.push([x, Math.max(y + 0.01, T(x))]); }
    g.m(o.tex ? mat : 'library_carve').c(0.85); g.fill(pts, d - 0.12); g.c(1);
    const gap = Math.min(T(a), T(b), T((a + b) / 2)) - y;
    if (gap > 0.3 && !o.tex) rosette(g, (a + b) / 2, y + gap / 2, d - 0.12, Math.min(0.12, gap * 0.3));
  }
  g.m(mat2);
  g.band(head.map(([x, y]) => [x, y - 0.1]), head.map(([x, y]) => [x, y + 0.08]), 0, d + 0.06, { back: false });
  if (!o.tex) { g.m(GILT).c(0.7); bar2(g, head.map(([x, y]) => [x, y - 0.02]), 0.025, 0.03, d + 0.07); g.c(1); }
}

// ------------------------------------------------------------------ vault springers
/** Clustered shafts and corbel under a transverse arch, in wall frame at x. */
export function springer(g, x, y0, o = {}) {
  const top = YS + 0.05, z = o.z || 0;
  g.in(x, 0, z, 0, () => {
    g.m(o.mat || 'trim_warm');
    const r = 0.16;
    if (y0 < top - 0.8) {
      for (const [dx, rr, dz] of [[0, r, 0.12], [-0.24, 0.1, 0.04], [0.24, 0.1, 0.04]]) {
        g.lathe([[rr * 1.3, 0], [rr * 1.3, 0.1], [rr, 0.18], [rr, top - y0 - 0.5]], { x: dx, y: y0, z: dz, seg: 8, arc: PI * 1.3, phase: PI * 0.85 });
      }
      g.bx(-0.36, y0, -0.3, 0.36, top - 0.3, 0.06, 'yz');
    }
    // capital / corbel
    const cy = top - 0.55;
    if (y0 >= top - 0.8) g.lathe([[0.05, -0.6], [0.15, -0.45], [0.2, -0.3], [0.3, -0.15], [0.32, 0]], { y: cy, z: 0.1, seg: 10 });
    g.lathe([[0.3, 0], [0.36, 0.05], [0.33, 0.1], [0.4, 0.3], [0.52, 0.42], [0.52, 0.5]], { y: cy, z: 0.1, seg: 12 });
    g.m(GILT).c(0.8); for (let i = 0; i < 7; i++) { const a = (i / 6) * PI; g.ball(Math.cos(a) * 0.4, cy + 0.25, 0.1 + Math.sin(a) * 0.4, 0.07, 6, 1.3); } g.c(1);
    g.m(o.mat || 'trim_warm'); g.blk(0, cy + 0.5, 0.2, 1.0, 0.14, 0.75, 0.03);
  });
}

// ------------------------------------------------------------------ window dressing
export function windowSurround(g, w, sill, h) {
  const pts = shift(opening('gothic', w, h, 8, h * 0.55), 0, sill);
  const off = (d) => offset2(pts, d).map(([x, y], i, a) => [x, i === 0 || i === a.length - 1 ? sill - 0.1 : y]);
  g.m('trim_warm');
  g.archMould(off(0.18), 'archivolt', 0.26, 0.14, 0);
  const spring = pts[1][1];
  const hood = offset2(pts.slice(1, -1), 0.47);
  g.archMould([[hood[0][0], spring - 0.25], ...hood, [hood[hood.length - 1][0], spring - 0.25]], 'archivoltS', 0.09, 0.2, 0);
  for (const s of [-1, 1]) { const x = s * (Math.abs(hood[0][0]) + 0.04); g.m('trim_warm').blk(x, spring - 0.5, 0.12, 0.2, 0.26, 0.26, 0.04); g.m(GILT).c(0.8); g.lathe([[0, -0.16], [0.07, -0.08], [0.09, 0]], { x, y: spring - 0.5, z: 0.13, seg: 8 }); g.c(1); }
  // keystone boss
  rosette(g, 0, sill + h + 0.36, 0.12, 0.16);
}