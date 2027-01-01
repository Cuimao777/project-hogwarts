// Gryffindor common room: shell, timber roof, window bays, great hearth and stair turret.
import { PROF, TURN, v3, lerp, smoothstep, PI, TAU, qbez, arc2, opening, archHead, archRise, offset2, foil, noise2, wallM, windowOutline, rng } from '../kit.js';
import { buildRoundShell, bendToCircle, capital, columnBase, circleCW, discFloor } from '../arch.js';
import * as P from '../props.js';
import { D2R, pol, wrapA, PAL, cached, timber, bracePath, pad, artQuad, rectLoop, cylPatch, cylCourse, tassel, curtain, quad } from './gry_geo.js';
import * as G from './gry_props.js';

export const R0 = 11.5;
export const DECK = 5.0;      // ceiling boards at the wall
export const SOFFIT = 4.3;    // underside of principal beams at the wall
export const HEARTH = 9;      // degrees
// principal beam angles (degrees)
export const BEAMS = [-10, 28, 46, 65, 98.5, 118, 138, 164.5, 196.3, 229, 253, 277, 301, 325];

const at3 = (deg, r, y) => [Math.cos(deg * D2R) * r, y, Math.sin(deg * D2R) * r];
const yawIn = (deg) => Math.atan2(-Math.cos(deg * D2R), -Math.sin(deg * D2R));

/** Run fn in a wall frame at angle deg, radius r, facing the centre. */
export function onWall(k, deg, r, y, fn) { const a = deg * D2R, c = Math.cos(a), s = Math.sin(a); k.tm(wallM([c * r, y, s * r], -c, -s), () => fn(k)); }
/** Same, bending the result onto the cylinder. */
export function onCurve(room, k, deg, r, y, fn) { const from = k.vcount; onWall(k, deg, r, y, fn); bendToCircle(k, from, room, deg * D2R, r); }

// ------------------------------------------------------------------ shell
export function buildShell(room) {
  const st = room.stairs[0];
  const S = buildRoundShell(room, {
    wall: 'gry_wall', floor: 'gry_floor', ceil: false, h: 5.5, trim: 'gry_trim', revealMat: 'gry_wall',
    reveal: { sx: 0.3, st: 0.2, reach: 1.3 }, surround: false, doorSurround: false, step: 0.9, vstep: 1.3,
    skipWin: (w) => st && Math.hypot(w.inner[0] - st.x, w.inner[2] - st.z) < 3.5,
  });
  // light-tight lid above the timber ceiling
  room.k.m('gry_boards', 0.6);
  discFloor(room.k, R0 + 0.6, 5.45, -1, st ? [{ x: st.x, z: st.z, r: st.r + 0.1 }] : [], { seg: 32 });
  return S;
}

/** Spans of the wall (degrees) free of openings, between given cuts [[c, half],...]. */
export function freeArcs(cuts) {
  const c = cuts.map(([a, h]) => [((a - h) % 360 + 360) % 360, 2 * h]).sort((p, q) => p[0] - q[0]);
  const out = [];
  for (let i = 0; i < c.length; i++) { const a = c[i][0] + c[i][1], b = i + 1 < c.length ? c[i + 1][0] : c[0][0] + 360; if (b - a > 0.5) out.push([a, b]); }
  return out;
}

export function wainscot(room, arcs, h = 1.25) {
  const k = room.k, r = R0 - 0.06;
  for (const [d0, d1] of arcs) {
    const a0 = d0 * D2R, a1 = d1 * D2R, L = (a1 - a0) * r;
    k.m('gry_panel'); k.uvOff = [0, -0.2];
    cylPatch(k, 0, 0, r, a0, a1, 0, h, -1, { m: 2, step: 0.7, pen: (u, v) => k.occ(0.7 + 0.3 * v) });
    k.uvOff = [0, 0];
    k.m('gry_beam', 1.0);
    cylCourse(k, 0, 0, r + 0.01, h - 0.04, [[0, 0], [0.02, 0.04], [0.05, 0.05], [0.07, 0.09], [0.11, 0.09], [0.12, -0.07]], a0, a1, -1, { step: 0.9, caps: true });
    cylCourse(k, 0, 0, r + 0.01, 0, [[0, 0.05], [0.16, 0.05], [0.2, 0.02], [0.22, 0]], a0, a1, -1, { step: 0.9 });
    const n = Math.max(1, Math.round(L / 0.8));
    for (let i = 0; i <= n; i++) { const d = lerp(d0 + 0.3, d1 - 0.3, i / n); onWall(k, d, r, 0, () => k.bx(0, (h + 0.2) / 2 - 0.02, 0.012, 0.07, h - 0.24, 0.025, 'zyY')); }
  }
}

// ------------------------------------------------------------------ roof
function rosette(k) {
  k.m('gry_beam'); k.lathe2(0, 0, 0, [[0.14, 0], [0.27, 0.08], [0.3, 0.2], [0.3, 0.4]], { seg: 8, flat: true, fixed: true });
  k.m('gry_boss');
  k.lathe2(0, -0.1, 0, [[0, 0], [0.08, 0.02], [0.16, 0.07], [0.15, 0.11]], { seg: 12, crease: 80, mod: (a, t) => 1 + 0.18 * Math.cos(a * 6) * t });
}

export function buildRoof(room, o = {}) {
  const k = room.k, st = room.stairs[0], R = rng('gryroof');
  const inStair = (x, z, pd = 0) => st && Math.hypot(x - st.x, z - st.z) < st.r + 0.3 + pd;
  const B = BEAMS, n = B.length;
  const hub = 1.5, ring1 = 4.6, ring2 = 8.0;
  const deckAt = (r) => (r < ring1 ? 5.36 : r < ring2 ? 5.18 : DECK);
  const sofAt = (r) => lerp(4.6, SOFFIT, smoothstep(hub, 10.5, r));
  const reach = (deg) => { if (!st) return R0 + 0.1; for (let r = 5; r < R0 + 0.1; r += 0.1) { const [x, z] = pol(deg, r); if (inStair(x, z, -0.1)) return r; } return R0 + 0.1; };
  const clip = (d0, d1, r, pd, m = 10) => { const pts = []; for (let q = 0; q <= m; q++) { const d = lerp(d0, d1, q / m), [x, z] = pol(d, r); if (!inStair(x, z, pd)) pts.push(d); } return pts; };
  const star = []; for (let q = 0; q < 16; q++) { const a = (q / 16) * TAU, rr = q % 2 ? 0.06 : 0.17; star.push([Math.cos(a) * rr, Math.sin(a) * rr]); }
  const starT = cached('star', (q) => { q.m('gold_old'); q.polyXZ(star, 0, -1); });

  for (let i = 0; i < n; i++) {
    const d0 = B[i], d1 = i + 1 < n ? B[i + 1] : B[0] + 360, span = d1 - d0, mid = (d0 + d1) / 2;
    const nearStair = st && Math.abs(wrapA(mid * D2R - Math.atan2(st.z, st.x))) < 0.75;
    const zones = [[0, ring1], [ring1, ring2], [ring2, R0 + 0.25]];
    zones.forEach(([ra, rb], zi) => {
      const y = deckAt((ra + rb) / 2);
      k.m(zi === 0 ? 'gry_ceilpaint' : 'gry_boards', zi === 0 ? 1 : 0.85 + R() * 0.15);
      const cut = zi > 0 && nearStair, nu = cut ? 16 : 4, nv = cut ? 14 : 3;
      const ca = Math.cos(mid * D2R), sa = Math.sin(mid * D2R);
      k.surf(nu, nv, (u, v) => { const a = lerp(d0, d1, u) * D2R, r = lerp(Math.max(ra, 0.01), rb, v); return [Math.cos(a) * r, y, Math.sin(a) * r]; }, {
        face: [0, -1, 0], uv: (u, v, p) => [-p[0] * sa + p[2] * ca, p[0] * ca + p[2] * sa],
        pen: (u, v) => k.occ(0.55 + 0.4 * Math.sqrt(Math.sin(u * PI)) * (0.5 + 0.5 * Math.sin(v * PI))),
        skip: cut ? (ii, jj) => { const [x, z] = pol(lerp(d0, d1, (ii + 0.5) / nu), lerp(ra, rb, (jj + 0.5) / nv)); return inStair(x, z, -0.25); } : undefined,
      });
      if (zi > 0) {
        for (let j = 1; j <= 5; j++) {
          const r = lerp(ra, rb - (zi === 2 ? 0.25 : 0), j / 6);
          const pts = nearStair ? clip(d0, d1, r, -0.15, 8) : [d0, d1];
          if (pts.length < 2) continue;
          k.m('gry_beam', 0.8 + R() * 0.2);
          timber(k, [at3(pts[0], r, y), at3(pts[pts.length - 1], r, y)], 0.14, 0.18, { hang: true, open: true, hewn: false });
        }
      } else {
        k.m('gry_beam', 0.9);
        timber(k, [at3(mid, hub, y), at3(mid, ring1, y)], 0.12, 0.14, { hang: true, open: true, hewn: false });
        for (const f of [0.25, 0.75]) { const [x, z] = pol(d0 + span * f, 3.6); k.put(starT, x, y - 0.01, z); }
      }
    });
    for (const [r, w, dep] of [[ring1, 0.38, 0.7], [ring2, 0.4, 0.7]]) {
      const yTop = deckAt(r - 0.1), yb = sofAt(r) + 0.06, D = Math.min(dep + 0.2, yTop - yb);
      const pts = nearStair ? clip(d0, d1, r, -0.15) : [d0, d1];
      if (pts.length < 2) continue;
      k.m('gry_beam', 0.9 + R() * 0.1);
      timber(k, [at3(pts[0], r, yTop), at3(pts[pts.length - 1], r, yTop)], w, D, { hang: true, moulded: true, hewn: false });
      if (!nearStair || pts.length === 11) {
        const A = at3(d0, r, 0), Bp = at3(d1, r, 0), mx = (A[0] + Bp[0]) / 2, mz = (A[2] + Bp[2]) / 2, L = Math.hypot(Bp[0] - A[0], Bp[2] - A[2]);
        for (const sg of [1, -1]) k.tm(wallM([mx, 0, mz], -mx * sg, -mz * sg), () => {
          const yy = yTop - D + 0.2, z = w / 2 + 0.006, x0 = -L / 2 + 0.28, x1 = L / 2 - 0.28;
          k.m('gry_paint_red'); k.rectXY(x0, yy, x1, yy + 0.15, z);
          k.m('gry_paint_gold'); const m = Math.floor((x1 - x0) / 0.3);
          for (let q = 0; q < m; q++) { const x = x0 + ((q + 0.5) * (x1 - x0)) / m; quad(k, [x - 0.08, yy + 0.075, z + 0.004], [x, yy + 0.02, z + 0.004], [x + 0.08, yy + 0.075, z + 0.004], [x, yy + 0.13, z + 0.004], 0, 0, 1); }
        });
      }
    }
    // wall plate
    const pts = clip(d0, d1, R0 - 0.15, -0.2, 6).map((d) => at3(d, R0 - 0.12, DECK));
    if (pts.length > 1) { k.m('gry_beam', 0.85); timber(k, pts, 0.32, 0.32, { hang: true, open: true, hewn: false }); }
  }

  const ros = cached('rosette', rosette);
  const post = cached('post', (q) => {
    const yb = SOFFIT + 0.05, spring = 2.75;
    q.m('gry_beam', 0.95);
    timber(q, [[0, 0, 0.14], [0, yb + 0.1, 0.14]], 0.38, 0.3, { ref: [0, 0, 1], amp: 0.02 });
    q.m('gry_trim', 0.62); q.rb(0, 0.14, 0.16, 0.5, 0.28, 0.38, 0.03, 1, 'yz'); q.rb(0, 0.32, 0.15, 0.44, 0.1, 0.34, 0.03, 1, 'yz');
    q.m('gry_beam', 0.95);
    timber(q, bracePath([0, spring, 0.2], [0, yb + 0.08, 2.9], 10, 0.85), 0.26, 0.3, { ref: [1, 0, 0], hewn: false });
    timber(q, [[0, yb - 0.55, 0.7], [0, yb + 0.05, 0.7]], 0.15, 0.15, { ref: [1, 0, 0], hewn: false });
    timber(q, [[0, yb - 0.2, 1.35], [0, yb + 0.05, 1.35]], 0.12, 0.12, { ref: [1, 0, 0], hewn: false });
    q.m('gry_beam', 0.85); q.rb(0, spring - 0.12, 0.33, 0.42, 0.16, 0.14, 0.03);
  });
  const drop = cached('drop', (q) => { q.m('gry_beam'); q.turn(0, 0, 0, 0.1, 0.55, [[0, 0], [0.5, 0.15], [0.9, 0.35], [0.5, 0.55], [0.6, 0.8], [1.2, 1]], 8); });

  for (let i = 0; i < n; i++) {
    const d = B[i], rEnd = reach(d);
    k.m('gry_beam', 0.88 + R() * 0.12);
    for (const [ra, rb0] of [[hub - 0.1, ring1], [ring1, ring2], [ring2, rEnd]]) {
      const rb = Math.min(rb0, rEnd); if (rb - ra < 0.3) continue;
      const y = deckAt((ra + rb0) / 2) + 0.02, dep = y - sofAt((ra + rb) / 2);
      timber(k, [at3(d, ra, y), at3(d, (ra + rb) / 2, y), at3(d, rb, y)], 0.44, dep, { hang: true, moulded: true, amp: 0.02 });
    }
    for (const r of [ring1, ring2]) if (r < rEnd - 0.3) { const [x, z] = pol(d, r); k.put(ros, x, sofAt(r) - 0.14, z); }
    if (ring2 < rEnd - 0.3 && i % 2 === 0 && !o.noDrop?.(d)) { const [x, z] = pol(d, ring2); k.put(drop, x, sofAt(ring2) - 0.72, z); }
    if (rEnd < R0) continue;
    const [x, z] = pol(d, R0);
    k.put(post, x, 0, z, yawIn(d));
    const [cx, cz] = pol(d, R0 - 0.15); room.col(cx, 0, cz, 0.45, 3, 0.35, yawIn(d));
  }

  // central hub
  k.m('gry_beam');
  k.lathe2(0, 4.52, 0, [[0, 0.1], [1.2, 0.1], [1.3, 0], [1.62, 0], [1.72, 0.1], [1.72, 0.9]], { seg: 28, crease: 40 });
  k.m('gry_ceilpaint'); k.disc(0, 4.61, 0, 1.2, 28, -1);
  k.m('gold_old'); k.torus(0, 4.52, 0, 1.46, 0.04, 28, 4);
  for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU, l = i % 2 ? 0.75 : 1.1; k.face([Math.cos(a - 0.12) * 0.3, 4.6, Math.sin(a - 0.12) * 0.3], [Math.cos(a) * l, 4.6, Math.sin(a) * l], [Math.cos(a + 0.12) * 0.3, 4.6, Math.sin(a + 0.12) * 0.3], null, [0, -1, 0]); }
  k.lathe2(0, 4.3, 0, [[0, 0], [0.08, 0.08], [0.18, 0.15], [0.13, 0.22], [0.32, 0.3], [0.34, 0.33]], { seg: 12, crease: 60 });
  return { sofAt, deckAt, ring1, ring2, hub: 4.32 };
}

// ------------------------------------------------------------------ windows
/** Deep embrasure projecting into the room. Frame: origin on the wall at floor level, +z inward. */
export function windowBay(room, h, o = {}) {
  const k = room.k, f = room.f, win = h.win, deg = h.a / D2R;
  const sill = win.sill, W = win.width, H = win.height;
  const proj = 0.42, sp = 0.36, iw = W + sp * 2, seatY = 0.5, bw = iw + 0.64;
  const key = `${W}_${H}_${sill.toFixed(2)}_${win.shape}`;
  const stoneT = cached('bay' + key, (q) => bayStone(q, win, proj, sp, seatY));
  const c = Math.cos(h.a), s = Math.sin(h.a), yaw = Math.atan2(-c, -s);
  k.put(stoneT, c * R0, 0, s * R0, yaw);
  const curt = cached('curt' + key, (q) => bayCurtains(q, bw, proj));
  f.put(curt, c * R0, 0, s * R0, yaw);
  onWall(f, deg, R0, 0, () => {
    const sw = iw + 0.1, sd = 0.62;
    G.cloth(f, 'gry_velvet', o.col || PAL.crimson);
    pad(f, 0, seatY + 0.04, 0.12 + sd / 2, sw - 0.06, 0.11, sd - 0.04, { r: 0.05, crown: [0.01, 0.02, 0.01], skip: 'y', n: [8, 1, 2] });
    (o.pillows || []).forEach(([m, col], i) => { const x = [-0.95, 0.9, 0.45, -0.5][i]; G.cushion(f, x, seatY + 0.3, 0.3 + (i > 1 ? 0.08 : 0), 0.46 - (i > 1 ? 0.06 : 0), m === 'velvet' ? 'gry_velvet' : m, col, [1.25, -Math.sign(x) * 0.35 + (i - 1) * 0.1, 0.1 * (i - 1)], { tassels: i === 0 ? PAL.gold : null }); });
  });
  const L = (x, z) => [c * (R0 - z) - s * x, s * (R0 - z) + c * x];
  const [qx, qz] = L(0, 0.4); room.col(qx, 0, qz, bw, 1.0, 0.8, yaw);
  for (const x of [-0.6, 0.6]) { const [a, b] = L(x, 0.48); room.seat(a, 0, b, yaw, 'bench', seatY + 0.1); }
  return { L, yaw, deg, n: [c, s], half: ((bw / 2 + 0.6) / R0) / D2R };
}

function bayStone(k, win, proj, sp, seatY) {
  const sill = win.sill, W = win.width, H = win.height;
  const outer = windowOutline(win.shape, W + 0.04, H + 0.02, 8);
  const iw = W + sp * 2, ih = H + 0.1 + sill - seatY;
  const inner = opening(iw, ih, 'rise', Math.min(archRise(W, 'pointed', 1) + 0.05, 1.62), 8).map(([x, y]) => [x, y + seatY]);
  const out2 = outer.map(([x, y]) => [x, y + sill]);
  const cheek = 0.32, bw = iw + cheek * 2, top = seatY + ih + 0.22;
  k.m('gry_trim');
  const mid = out2.map(([x, y], i) => [x * 1.12, i === 0 || i === out2.length - 1 ? y - 0.02 : y + 0.06]);
  k.reveal(inner, proj, mid, -0.05, { aoA: 1, aoB: 0.85 });
  const hwO = Math.abs(mid[0][0]), hwI = iw / 2;
  k.face([-hwI, sill - 0.02, 0.12], [hwI, sill - 0.02, 0.12], [hwO, sill - 0.02, -0.05], [-hwO, sill - 0.02, -0.05], [0, 1, 0]);
  k.face([-hwI, seatY, 0.12], [hwI, seatY, 0.12], [hwI, sill - 0.02, 0.12], [-hwI, sill - 0.02, 0.12], [0, 0, 1]);
  // splayed lining out to the castle glazing
  const reachZ = -Math.max(0.6, win.depth - 0.62);
  const lin = windowOutline(win.shape, W + 0.01, H + 0.005, 8).map(([x, y]) => [x, y + sill]);
  k.m('gry_wall', 0.95);
  k.reveal(mid, -0.05, lin, reachZ, { closed: true, aoA: 0.9, aoB: 0.85 });
  k.m('gry_trim');
  const face = opening(bw, top, 'rise', 1.62 + cheek * 0.6, 8);
  const fo = [[-bw / 2, 0], ...face.slice(1, -1), [bw / 2, 0]];
  k.wall(-bw / 2, 0, bw / 2, top, [{ pts: inner }, ...spandrels(fo, top)], { z: proj });
  k.reveal(fo, proj, fo, -0.3, { out: true });
  k.archMould(inner, PROF.archSimple(0.75), proj);
  const hood = offset2(inner.slice(1, -1), 0.28);
  k.archMould([[hood[0][0], hood[0][1] - 0.25], ...hood, [hood[hood.length - 1][0], hood[hood.length - 1][1] - 0.25]], [[0, 0], [0.02, 0.08], [0.08, 0.1], [0.1, 0]], proj);
  for (const s of [-1, 1]) {
    const x = s * (hwI - 0.02), spring = inner[1][1];
    k.cyl(x, seatY + 0.1, proj - 0.02, 0.05, 0.05, spring - seatY - 0.2, 8, 0);
    k.lathe2(x, spring - 0.14, proj - 0.02, [[0.05, 0], [0.08, 0.08], [0.085, 0.14], [0, 0.14]], { seg: 8 });
    k.lathe2(x, seatY, proj - 0.02, [[0.08, 0], [0.08, 0.06], [0.05, 0.12]], { seg: 8 });
  }
  k.rectXZ(-hwI, -0.1, hwI, proj, seatY - 0.01);
}
function bayCurtains(k, bw, proj) {
  const f = k, seatY = 0.5, sw = bw - 0.64 + 0.1, sd = 0.62;
  f.m('oak_dark'); f.rb(0, seatY / 2 - 0.03, 0.12 + sd / 2, sw, seatY - 0.06, sd, 0.015, 1, 'yz');
  f.rb(0, seatY - 0.04, 0.12 + sd / 2 + 0.02, sw + 0.08, 0.06, sd + 0.05, 0.015);
  for (let i = 0; i < 4; i++) f.rb(-sw / 2 + (sw * (i + 0.5)) / 4, seatY / 2 - 0.04, 0.12 + sd + 0.005, sw / 4 - 0.12, seatY - 0.22, 0.02, 0.01, 1, 'z');
  const ch = 4.5, cw = 0.7, cx = bw / 2 + 0.08, cz = proj + 0.2;
  for (const s of [-1, 1]) {
    f.tf(s * cx, 0.02, cz, 0, () => {
      G.cloth(f, 'gry_velvet', '#641614');
      const g = (v) => (v > 0.3 ? 0.42 + 0.58 * ((v - 0.3) / 0.7) ** 0.8 : 0.42 + 0.3 * ((0.3 - v) / 0.3));
      curtain(f, cw * 1.25, ch, { folds: 6, amp: 0.055, nv: 10, gather: g, shift: (v) => s * cw * 0.62 * (1 - g(v)), sway: 0.15 });
      G.cloth(f, 'cloth', PAL.gold);
      const tx = s * cw * 0.62 * 0.58;
      f.torus(tx, ch * 0.3, 0, 0.19, 0.022, 12, 4, { sz: 0.6 });
      tassel(f, tx - s * 0.12, ch * 0.3 - 0.02, 0.12, 1.3);
    });
  }
  const pw = (cx + cw * 0.7) * 2;
  f.m('oak_dark'); f.rb(0, ch + 0.12, cz - 0.12, pw + 0.1, 0.08, 0.62, 0.015);
  f.tf(0, ch - 0.32, cz + 0.17, 0, () => {
    G.cloth(f, 'gry_velvet', '#641614');
    const hem = (u) => 0.16 * Math.abs(Math.sin(u * PI * 3));
    curtain(f, pw, 0.42, { folds: 14, amp: 0.015, nv: 2, res: 3, hem });
    G.cloth(f, 'cloth', PAL.gold);
    const pts = []; for (let i = 0; i <= 30; i++) { const u = i / 30; pts.push([(u - 0.5) * pw, hem(u) + 0.03, 0.03]); }
    f.pipe(pts, 0.018, 4);
    for (let i = 0; i <= 3; i++) tassel(f, (i / 3 - 0.5) * pw * 0.98, 0.02, 0.03, 1.1);
  });
}
/** Holes that cut away the corners above an arched outline inside a rectangle. */
function spandrels(out, top) {
  const head = out.slice(1, -1), res = [];
  for (let i = 0; i < head.length - 1; i++) { const a = head[i], b = head[i + 1]; if (Math.abs(b[0] - a[0]) < 1e-4) continue; res.push({ pts: [[a[0], a[1]], [b[0], b[1]], [b[0], top + 1], [a[0], top + 1]] }); }
  return res;
}

// ------------------------------------------------------------------ great hearth
export const HEARTH_R = 11.2; // back plane of the hearth
export const HEARTH_D = 1.5;  // depth to the front face

export function buildHearth(room, art) {
  const k = room.k, f = room.f, R = rng('hearth');
  const D = HEARTH_D, ow = 3.0, oh = 1.62, W = 5.3, top = 2.2, H = DECK + 0.3;
  const out = opening(ow, oh, 'tudor', 0.7, 8);
  const hy = 0.12;
  const outH = out.map(([x, y]) => [x, y + hy]);
  const stone = 'gry_hearthstone';
  const my = top + 0.34, mz = D + 0.16;

  onWall(k, HEARTH, HEARTH_R, 0, () => {
    k.m('gry_flag', 0.8);
    const plat = [[-W / 2 - 0.3, -0.7], [W / 2 + 0.3, -0.7], [W / 2 + 0.3, D + 0.55], [W / 2 - 0.1, D + 0.95], [-W / 2 + 0.1, D + 0.95], [-W / 2 - 0.3, D + 0.55]];
    k.prism(plat, 0, hy, { bevel: 0.03 });
    k.m(stone);
    k.wall(-W / 2, 0, W / 2, top, [{ pts: outH.map(([x, y]) => [x, y <= hy + 1e-4 ? -0.01 : y]) }], { z: D, step: 0.5, vstep: 0.5, pen: (x, y) => {
      const dx = Math.max(0, Math.abs(x) - ow * 0.35), dy = y - (hy + oh);
      k.dirt(dy > -0.6 ? (1 - smoothstep(0, 0.9, dx)) * smoothstep(-0.7, 0.1, dy) * 0.8 : 0); k.occ(0.75 + 0.25 * smoothstep(0, 0.8, y));
    } });
    for (const s of [-1, 1]) k.face([s * W / 2, 0, -0.8], [s * W / 2, 0, D], [s * W / 2, top, D], [s * W / 2, top, -0.8], [s, 0, 0]);
    // firebox
    const fb = 0.35, back = outH.map(([x, y]) => [x * 0.78, hy + (y - hy) * 1.1]);
    k.m('gry_firebrick', 0.8);
    k.reveal(outH, D, outH, D - 0.2, { aoA: 0.9, aoB: 0.7 });
    k.reveal(outH, D - 0.2, back, fb, { aoA: 0.7, aoB: 0.5 });
    k.gridXY(-ow * 0.42, hy, ow * 0.42, hy + oh * 1.15, fb, 6, 5, (x, y) => { k.occ(0.5 + 0.4 * (1 - Math.abs(x) / (ow * 0.42)) * (1 - (y - hy) / (oh * 1.3))); k.dirt(smoothstep(0.3, 1.6, y) * 0.8); });
    k.pen();
    k.m('gry_iron', 0.6);
    k.tf(0, hy + 0.1, fb + 0.01, 0, () => {
      const fbk = opening(1.6, 1.15, 'seg', 0.3, 6);
      k.slab(fbk, 0, 0.04, { bevel: 0.02 });
      k.archMould(offset2(fbk, -0.1), PROF.roll(0.5), 0.04);
      k.tbar(circleCW(0, 0.6, 0.26, 16), 0.05, 0.04, 0.04, { loop: true });
    });
    k.m('gry_trim');
    k.archMould(outH, PROF.arch(0.5), D);
    // keystone
    k.m('gry_trim', 0.85);
    k.slab([[-0.11, hy + oh + 0.01], [-0.16, top - 0.1], [0.16, top - 0.1], [0.11, hy + oh + 0.01]], D, D + 0.14, { bevel: 0.03 });
    k.m('gry_boss'); k.tf(0, hy + oh + 0.18, D + 0.14, 0, () => k.tbar(foil(0, 0, 0.08, 4, 0.4, 4, PI / 4), 0.025, 0.03, 0, { loop: true }));
    for (const s of [-1, 1]) {
      const x = s * (W / 2 - 0.4);
      k.m('gry_trim');
      k.rb(x, hy + 0.2, D + 0.1, 0.8, 0.4, 0.38, 0.03);
      k.rb(x, hy + 0.45, D + 0.08, 0.7, 0.1, 0.32, 0.03);
      for (const [dx, dz, r] of [[0, 0.17, 0.12], [-0.22, 0.07, 0.08], [0.22, 0.07, 0.08]]) {
        columnBase(k, x + dx, hy + 0.5, D + dz, r, { seg: 10, h: 0.14 });
        k.cyl(x + dx, hy + 0.62, D + dz, r, r * 0.95, top - hy - 1.2, 10, 0);
        k.torus(x + dx, hy + 1.15, D + dz, r * 1.05, 0.025, 10, 4);
        capital(k, x + dx, top - 0.6, D + dz, r * 0.95, 0.3, { seg: 10, leaves: dx === 0 ? 5 : false });
      }
      k.rb(x, top - 0.24, D + 0.12, 0.86, 0.14, 0.44, 0.03);
      k.tf(s * 1.5, hy + oh + 0.1, D, 0, () => { k.tbar(circleCW(0, 0, 0.14, 16), 0.045, 0.05, 0, { loop: true }); k.tbar(foil(0, 0, 0.11, 4, 0.4, 4, PI / 4), 0.03, 0.04, 0, { loop: true }); });
    }
    // massive oak mantel
    k.m('gry_beam', 1.0);
    timber(k, [[-W / 2 - 0.3, top + 0.12, D + 0.12], [W / 2 + 0.3, top + 0.12, D + 0.12]], 0.62, 0.3, { c: 0.05, amp: 0.02 });
    k.rb(0, top + 0.3, D / 2 + 0.2, W + 0.75, 0.08, D + 0.62, 0.025, 2);
    k.m('gry_beam', 0.85); k.rb(0, top - 0.06, D + 0.1, W + 0.3, 0.08, 0.4, 0.02);
    k.m('carved_wood', 0.8); k.rectXY(-W / 2, top + 0.04, W / 2, top + 0.2, D + 0.44);

    // chimney breast
    const y0 = my, bw0 = W - 0.4, bw1 = W - 1.0, bd0 = D - 0.4, bd1 = D - 0.55;
    k.m(stone);
    const bwid = (y) => lerp(bw0, bw1, smoothstep(y0, y0 + 1.4, y)), bdep = (y) => lerp(bd0, bd1, smoothstep(y0, y0 + 1.4, y));
    k.surf(8, 6, (u, v) => { const y = lerp(y0, H, v); return [(u - 0.5) * bwid(y), y, bdep(y)]; }, { face: [0, 0, 1], uv: (u, v, p) => [p[0], p[1]], pen: (u, v) => k.occ(0.75 + 0.25 * Math.sin(v * PI)) });
    for (const s of [-1, 1]) k.surf(2, 6, (u, v) => { const y = lerp(y0, H, v); return [(s * bwid(y)) / 2, y, lerp(-0.8, bdep(y), u)]; }, { face: [s, 0, 0], uv: (u, v, p) => [p[2], p[1]], pen: (u) => k.occ(0.6 + 0.35 * u) });
    k.m('gry_trim');
    for (let i = 0; i < 7; i++) { const y = y0 + 0.2 + i * 0.36; if (y > H - 0.4) break; for (const s of [-1, 1]) { const q = i % 2 ? 0.42 : 0.28; k.rb(s * (bwid(y) / 2 - q / 2 + 0.03), y, bdep(y) - (i % 2 ? 0.12 : 0.18), q, 0.33, i % 2 ? 0.3 : 0.42, 0.025); } }
    // cornice under the ceiling
    k.rb(0, DECK - 0.2, bd1 / 2 - 0.2, bw1 + 0.3, 0.22, bd1 + 0.7, 0.04);

    // overmantel: carved oak surround holding the lion panel
    const pw = 1.9, ph = 1.52, py = y0 + 0.26 + ph / 2, pz = bd0 + 0.03;
    k.m('gry_beam');
    k.rb(0, py, pz - 0.15, pw + 0.4, ph + 0.4, 0.34, 0.03, 1, 'z');
    k.mould(rectLoop(-pw / 2, py - ph / 2, pw / 2, py + ph / 2), [[0, 0.02], [0, 0.08], [0.04, 0.12], [0.07, 0.09], [0.1, 0.14], [0.15, 0.15], [0.18, 0.1], [0.2, 0]], pz, { loop: true, inside: [0.12, -0.1] });
    k.m('gilt'); k.mould(rectLoop(-pw / 2 + 0.02, py - ph / 2 + 0.02, pw / 2 - 0.02, py + ph / 2 - 0.02), [[0, 0.02], [0.01, 0.07], [0.05, 0.07], [0.06, 0.03]], pz, { loop: true, inside: [0.02, -0.1] });
    art(k, 'mantle', (a, m, live) => { a.m(m); artQuad(a, -pw / 2, py - ph / 2, pw / 2, py + ph / 2, pz + 0.03, live ? [0, 0, 1, 1] : [0, 0.1, 1, 0.9]); });
    // flanking pilasters and cornice of the overmantel
    k.m('gry_beam');
    for (const s of [-1, 1]) {
      const x = s * (pw / 2 + 0.32);
      k.rb(x, y0 + 0.15, pz - 0.05, 0.3, 0.3, 0.36, 0.02);
      k.turn(x, y0 + 0.3, pz + 0.02, 0.08, ph - 0.04, TURN.post, 8);
      k.rb(x, py + ph / 2 + 0.1, pz - 0.05, 0.28, 0.22, 0.36, 0.02);
    }
    k.rb(0, py + ph / 2 + 0.27, pz - 0.05, pw + 1.1, 0.12, 0.5, 0.03);
    k.rb(0, y0 + 0.05, pz - 0.05, pw + 0.9, 0.1, 0.4, 0.02);
    k.m('gilt'); for (const s of [-1, 1]) k.turn(s * (pw / 2 + 0.32), py + ph / 2 + 0.33, pz, 0.06, 0.2, TURN.finial, 8);
  });

  const fz = 0.92;
  onWall(f, HEARTH, HEARTH_R, 0, () => {
    // andirons
    for (const s of [-1, 1]) {
      const x = s * 1.0;
      f.m('gry_iron');
      f.rb(x, hy + 0.16, fz, 0.06, 0.06, 0.8, 0.01);
      f.rb(x, hy + 0.4, fz + 0.4, 0.07, 0.8, 0.07, 0.015);
      for (const e of [-1, 1]) f.pipe(qbez([x, hy + 0.25, fz + 0.4], [x + e * 0.15, hy + 0.2, fz + 0.45], [x + e * 0.18, hy, fz + 0.5], 5), 0.025, 5);
      f.m('gry_brass', 0.75);
      f.turn(x, hy + 0.78, fz + 0.4, 0.07, 0.3, [[0.6, 0], [1, 0.15], [0.5, 0.3], [1.3, 0.55], [1.1, 0.75], [0.3, 0.9], [0, 1]], 10);
      f.torus(x, hy + 0.5, fz + 0.4, 0.06, 0.02, 10, 4);
    }
    f.m('gry_iron');
    for (let i = 0; i < 10; i++) { const x = -0.9 + i * 0.2; f.pipe([[x, hy + 0.18, fz - 0.35], [x, hy + 0.16, fz + 0.25], [x, hy + 0.26, fz + 0.34], [x, hy + 0.38, fz + 0.36]], 0.014, 4); }
    for (const y of [0.26, 0.37]) f.rod([-0.95, hy + y, fz + 0.35], [0.95, hy + y, fz + 0.35], 0.018, 5);
    f.m('coal');
    f.surf(12, 6, (u, v) => { const q = Math.sin(u * PI) * Math.sin(v * PI); return [(u - 0.5) * 2.3, hy + 0.01 + Math.sqrt(q) * 0.24 + noise2(u * 8, v * 5, 2) * 0.04 * q, fz + (v - 0.5) * 0.8]; }, { face: [0, 1, 0], uv: [2, 1], pen: (u, v) => f.dirt(0.08 + 0.8 * Math.sin(u * PI) * Math.sin(v * PI)) });
    for (let i = 0; i < 12; i++) { f.dirt(0.3 + R() * 0.6); f.ball(R.range(-0.9, 0.9), hy + 0.2 + R() * 0.06, fz + R.range(-0.25, 0.25), 0.06, 0.7, 5, { rings: 3 }); }
    f.pen();
    const logs = [[-0.95, 0.32, 0.14, 0.9, 0.34, 0.08, 0.11], [-0.9, 0.33, -0.18, 0.95, 0.32, -0.12, 0.12], [-0.8, 0.5, 0.0, 0.75, 0.53, -0.1, 0.1], [-0.6, 0.45, 0.2, 0.4, 0.72, -0.2, 0.09], [0.65, 0.47, 0.18, -0.35, 0.74, -0.22, 0.09], [-0.25, 0.66, 0.05, 0.35, 0.68, -0.15, 0.08]];
    logs.forEach(([x0, y0, z0, x1, y1, z1, r], i) => {
      const a = [x0, hy + y0, fz + z0], b = [x1, hy + y1, fz + z1];
      f.m('ember'); f.jitterUV();
      f.pipe([a, v3.lerp(a, b, 0.33), v3.lerp(a, b, 0.66), b], (t) => r * (1 - 0.15 * t + 0.05 * Math.sin(t * 9 + i)), 7, { caps: true, pen: (t) => f.dirt(0.05 + 0.5 * Math.sin(t * PI) ** 2) });
    });
    f.uvOff = [0, 0];
    // fender
    f.m('gry_brass', 0.7);
    const fen = [[-1.85, D + 0.3], [-1.85, D + 0.62], [-1.7, D + 0.75], [1.7, D + 0.75], [1.85, D + 0.62], [1.85, D + 0.3]];
    const fp = (y) => fen.map(([x, z]) => [x, hy + y, z]);
    f.pipe(fp(0.24), 0.022, 6, { caps: true }); f.pipe(fp(0.05), 0.015, 4);
    f.sweep([[0, 0], [0, 0.1]], fp(0.0), { ref: [0, 1, 0], inside: [0.1, 0.05] });
    f.sweep([[0.005, 0], [0.005, 0.1]], fp(0.0), { ref: [0, 1, 0], inside: [-0.1, 0.05] });
    for (let i = 0; i <= 17; i++) f.cyl(-1.7 + i * 0.2, hy + 0.05, D + 0.75, 0.01, 0.01, 0.19, 4, 0);
    for (const s of [-1, 1]) f.ball(s * 1.7, hy + 0.29, D + 0.75, 0.045, 1, 8);
    // kettle on a trivet
    f.tf(1.4, hy, D + 0.45, 0.4, () => {
      f.m('gry_iron'); f.torus(0, 0.2, 0, 0.13, 0.012, 12, 4); for (let i = 0; i < 3; i++) { const a = i * 2.1; f.rod([Math.cos(a) * 0.13, 0.2, Math.sin(a) * 0.13], [Math.cos(a) * 0.16, 0, Math.sin(a) * 0.16], 0.01, 4); }
      f.m('copper', 0.7); f.lathe2(0, 0.2, 0, [[0, 0], [0.12, 0], [0.15, 0.07], [0.13, 0.15], [0.07, 0.2], [0.02, 0.22], [0.02, 0.25], [0, 0.26]], { seg: 12, crease: 70 });
      f.pipe(qbez([0.12, 0.27, 0], [0.22, 0.3, 0], [0.24, 0.4, 0], 5), (t) => 0.03 - t * 0.015, 6);
      f.m('gry_iron'); f.pipe(arc2(0, 0.38, 0.11, 0, PI, 8).map(([x, y]) => [0, y + 0.02, x]), 0.008, 4);
    });
    f.tf(-2.45, hy, D + 0.55, 0.3, () => G.fireTools(f));
    // mantel dressing
    G.trophy(f, -1.75, my, mz + 0.05, 1.2);
    G.trophy(f, 1.75, my, mz + 0.05, 1.0, 'silver');
    P.hourglass(f, 0.95, my, mz + 0.18, 0.26);
  });
  const c = Math.cos(HEARTH * D2R), s = Math.sin(HEARTH * D2R), yaw = Math.atan2(-c, -s);
  const L = (x, z) => [c * (HEARTH_R - z) - s * x, s * (HEARTH_R - z) + c * x];
  const W3 = (x, y, z) => { const [a, b] = L(x, z); return [a, y, b]; };
  let [qx, qz] = L(0, D / 2); room.col(qx, 0, qz, W, 3, D + 0.3, yaw);
  [qx, qz] = L(0, D + 0.45); room.col(qx, 0, qz, W + 0.4, hy, 0.9, yaw);
  [qx, qz] = L(0, D + 0.5); room.col(qx, 0, qz, 3.7, 0.6, 0.55, yaw);
  const fc = [1, 0.58, 0.32], fxs = [];
  const fx = (...a) => { const e = room.fx(...a); fxs.push(e); return e; };
  const fire = fx('fire', ...W3(0, hy + 0.3, fz + 0.04), 1.5, 1.75, { d: 0.45, yaw, flag: 3, i: 0.36, color: fc });
  fx('fire', ...W3(-0.62, hy + 0.28, fz + 0.1), 1.1, 1.4, { d: 0.35, yaw, flag: 3, i: 0.32, color: fc });
  fx('fire', ...W3(0.64, hy + 0.28, fz + 0.08), 1.05, 1.3, { d: 0.35, yaw, flag: 3, i: 0.32, color: fc });
  fx('embers', ...W3(0, hy + 0.4, fz), 1.7, 1.0, { d: 0.4, yaw, flag: 3 });
  fx('shimmer', ...W3(0, hy + 0.8, fz + 0.3), 2.2, 1.2, { flag: 3 });
  fx('halo', ...W3(0, hy + 0.9, D + 0.3), 4.4, 3.4, { color: [0.06, 0.022, 0.006], flag: 3 });
  const l1 = room.light(...W3(0, 1.3, D + 1.7), { i: 28, r: 14, color: [1.0, 0.45, 0.15], flicker: 0.13, size: 1.6, mode: 'fire', vol: 0.4 });
  const l2 = room.light(...W3(0, hy + 0.8, fz + 0.3), { i: 1.2, r: 3.0, color: [1.0, 0.45, 0.15], flicker: 0.2, size: 0.6, mode: 'fire', vol: 0 });
  const lights = [l1, l2], state = { lit: true };
  const set = (on) => {
    if (state.lit === on) return false; state.lit = on;
    for (const e of fxs) room.setFx(e, on); for (const l of lights) l.on = on ? 1 : 0;
    room.ctx.events.emit('audio:play', { name: on ? 'ignite' : 'whoosh', position: fire.p, volume: 0.8 });
    it.prompt = on ? '熄灭炉火 Extinguish fire' : '点燃炉火 Light fire';
  };
  const it = room.item({ kind: 'torch', position: room.W(...W3(0, 1.0, D + 0.6)), radius: 1.2, state, prompt: '熄灭炉火 Extinguish fire', tags: ['light', 'fire', 'fireplace'], actions: { ignite: () => set(true), extinguish: () => set(false), use: () => set(!state.lit) } });
  (room.fires ||= []).push({ p: room.W(...W3(0, hy + 0.3, fz)), e: fire, l: l1 });
  return { L, W3, yaw, D, W, mantel: my, mz, hy, lights };
}

// ------------------------------------------------------------------ stair turret
/** Does the core module draw this flight? */
function coreDrawsFlight(room, s) {
  if (!s.live) return false;
  try {
    const IW = room.ctx.services.get('interiors')?._world;
    if (!IW?.cells || !IW.L?.cores) return true;
    const core = IW.L.cores.find((c) => c.building === room.plan.building && c.type === 'helix');
    if (!core) return true;
    if (core.enclosed) return true;
    return IW.cells.some((c) => c.core === core || (c.cores || []).some((q) => q.core === core && (!q.range || (room.y >= q.range[0] - 0.01 && room.y < q.range[1] - 0.01))));
  } catch (e) { return true; }
}
/** Is the dormitory above drawing the same flight? */
function dormDrawsFlight(room, s) {
  const W = room.world, w = room.W(s.x, 0, s.z);
  for (const p of W.pools.values()) {
    if (!/helix/i.test(p.t.name) || p.t.name.startsWith('gry')) continue;
    if (p.list.some((it) => it.position && Math.hypot(it.position[0] - w[0], it.position[2] - w[2]) < 0.5 && Math.abs(it.position[1] - w[1]) < 0.3)) return true;
  }
  return false;
}

function helixSteps(k, r1, rise = 6) {
  // mirrors the core helix: two turns, 1 m landings, 32 treads. Starts at angle 0.
  const r0 = 0.3, rm = (r0 + r1) / 2, sw = TAU * 2, f0 = 1 / (sw * rm), n = 32, dt = (1 - 2 * f0) / n, st = rise / n;
  const A = (t) => sw * t, Pt = (a, r, y) => [Math.cos(a) * r, y, Math.sin(a) * r];
  const R = rng('grysteps');
  const wedge = (a0, a1, y, th, rr) => {
    const am = (a0 + a1) / 2;
    for (const [p, q] of [[a0, am], [am, a1]]) k.face(Pt(p, r0 - 0.05, y), Pt(p, rr, y), Pt(q, rr, y), Pt(q, r0 - 0.05, y), [0, 1, 0]);
    k.keep(() => { k.occ(0.75); k.face(Pt(a0, r0 - 0.05, y - th), Pt(a0, rr, y - th), Pt(a0, rr, y), Pt(a0, r0 - 0.05, y), [Math.sin(a0), 0, -Math.cos(a0)]); });
  };
  for (let i = 0; i < n; i++) {
    const t0 = f0 + i * dt, y = (i + 1) * st - st * 0.4;
    k.m('gry_trim', 0.8 + R() * 0.2);
    wedge(A(t0), A(t0 + dt) + 0.01, y, st + 0.2, r1 + 0.16);
    k.m('gry_runner');
    const a0 = A(t0), a1 = A(t0 + dt), q0 = 0.8, q1 = 1.8;
    k.face(Pt(a0, q0, y + 0.008), Pt(a0, q1, y + 0.008), Pt(a1, q1, y + 0.008), Pt(a1, q0, y + 0.008), [0, 1, 0]);
    k.face(Pt(a0 - 0.006, q0, y - st), Pt(a0 - 0.006, q1, y - st), Pt(a0 - 0.006, q1, y + 0.008), Pt(a0 - 0.006, q0, y + 0.008), [Math.sin(a0), 0, -Math.cos(a0)]);
    k.m('gry_brass'); k.face(Pt(a0 - 0.01, q0, y - st + 0.01), Pt(a0 - 0.01, q1, y - st + 0.01), Pt(a0 - 0.01, q1, y - st + 0.03), Pt(a0 - 0.01, q0, y - st + 0.03), [Math.sin(a0), 0, -Math.cos(a0)]);
  }
  k.m('gry_trim', 0.85);
  wedge(A(1 - f0), A(1) + 0.3, rise, 0.3, r1 + 0.16);
  k.m('gry_wall', 0.7);
  k.surf(48, 1, (u, v) => Pt(A(lerp(f0, 1 - f0, u)), lerp(r0 - 0.05, r1 + 0.16, v), u * rise - 0.4), { face: [0, -1, 0], uv: [14, 2] });
  k.m('gry_trim');
  k.cyl(0, -0.1, 0, r0, r0, rise + 0.2, 14, 0);
  for (let y = 0.4; y < rise; y += 1.5) k.torus(0, y, 0, r0, 0.04, 14, 4);
  k.m('oak_dark');
  const rail = []; for (let i = 0; i <= 48; i++) { const u = i / 48; rail.push(Pt(A(lerp(f0, 1 - f0, u)), r1 + 0.04, u * rise + 0.95)); }
  k.pipe(rail, 0.03, 5, { caps: true });
}

export function buildTurret(room, s, art) {
  const k = room.k, f = room.f, Wd = room.world;
  const Ri = s.r + 0.15, Ro = Ri + 0.2, H = DECK + 0.25;
  const gap = 1.8, dh = 2.6;
  const P2 = (a, r) => [s.x + Math.cos(a) * r, s.z + Math.sin(a) * r];
  const P3 = (a, r, y) => [s.x + Math.cos(a) * r, y, s.z + Math.sin(a) * r];
  const onT = (kit, a, r, y, fn) => { const c = Math.cos(a), d = Math.sin(a); kit.tm(wallM([s.x + c * r, y, s.z + d * r], c, d), () => fn(kit)); };
  const own = !coreDrawsFlight(room, s);
  if (own) {
    Wd.after.push(() => {
      if (dormDrawsFlight(room, s)) return;
      const t = Wd.tpl('gry_helix', (q) => helixSteps(q, s.r), { cap: 8192 });
      const b = room.ctx.scene.add(Wd.tplMesh(t), { name: 'halls.gry.helix', position: room.W(s.x, 0, s.z), rotation: room.yaw - s.a, layers: 'interior', castShadow: false, lightGroup: room.gid });
      room.addBatch(b, 0);
    });
    if (!s.live) {
      const C = room.ctx.collision, w = room.W(s.x, 0, s.z), a0 = s.a - room.yaw, sw = TAU * 2, f0 = 1 / (sw * ((0.3 + s.r) / 2));
      C.groundProviders?.push((x, z, maxY) => {
        const dx = x - w[0], dz = z - w[2], r = Math.hypot(dx, dz); if (r > s.r + 0.05) return -Infinity;
        let a = (Math.atan2(dz, dx) - a0) % TAU; if (a < 0) a += TAU; let best = -Infinity;
        for (let q = a; q <= sw; q += TAU) { const y = w[1] + Math.min(1, Math.max(0, (q / sw - f0) / (1 - 2 * f0))) * 6; if (y <= maxY && y > best) best = y; }
        return best;
      });
      room.colCyl(s.x, 0, s.z, 0.25, 6);
    }
  }
  k.m('gry_flag'); k.disc(s.x, 0.006, s.z, Ri + 0.05, 24);

  const pw = gap + 0.8, pz = Ro + 0.06;
  const portalHalf = Math.asin(pw / 2 / Ro);
  const visible = (a) => { const [x, z] = P2(a, Ro); return Math.hypot(x, z) < R0 + 0.2; };
  const a0 = s.a + portalHalf, a1 = s.a + TAU - portalHalf;
  const nb = 10, bs = (a1 - a0) / nb;
  const dado = 1.0, head = 3.8;

  const mapC = (rad, sg) => (u, y) => { const a = s.a - (u / Ro) * sg, c = Math.cos(a), d = Math.sin(a); return [s.x + c * rad, y, s.z + d * rad, c * sg, 0, d * sg]; };
  const C = TAU * Ro;
  const door = opening(gap, dh, 'rise', 1.0, 8);
  const open = [];
  for (let i = 0; i < nb; i++) { const am = a0 + (i + 0.5) * bs; open.push(visible(am) && Math.abs(wrapA(am - s.a)) < 2.2 && i !== 2 && i !== nb - 3); }
  const lw = bs * Ro - 0.3, lh = head - dado - 0.25, ly = dado + 0.12;
  const light = opening(lw, lh, 'rise', lw * 0.8, 5);
  const hole = (pts, x, y) => ({ pts: pts.map(([a, b]) => [a + x, (b || (y ? 0 : -0.01)) + y]) });
  const holesO = [hole(door, 0, 0)], holesI = [hole(door, 0, 0)];
  for (let i = 0; i < nb; i++) if (open[i]) { const rel = wrapA(a0 + (i + 0.5) * bs - s.a); holesO.push(hole(light, -rel * Ro, ly)); holesI.push(hole(light, rel * Ro, ly)); }
  k.m('gry_wall');
  k.wall(-C / 2, 0, C / 2, H, holesO, { step: 0.45, vstep: 1.4, map: mapC(Ro, 1), pen: (u, y) => k.occ(lerp(0.65, 1, smoothstep(0, 0.8, Math.min(y, DECK - y)))) });
  k.m('gry_wall', 0.9);
  const above = Wd.byId.has('gryffindor_dorm_1');
  k.wall(-C / 2, -0.2, C / 2, above ? 5.5 : 6.3, holesI, { step: 0.5, vstep: 2.5, map: mapC(Ri, -1), pen: () => k.occ(0.8) });
  const O = mapC(Ro, 1), I = mapC(Ri, 1);
  const thru = (pts, u0, y0, yc) => {
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i], q = pts[(i + 1) % pts.length]; if (y0 === 0 && p[1] === 0 && q[1] === 0) continue;
      const A = O(u0 + p[0], y0 + p[1]).slice(0, 3), B = O(u0 + q[0], y0 + q[1]).slice(0, 3), Cc = I(u0 + q[0], y0 + q[1]).slice(0, 3), Dd = I(u0 + p[0], y0 + p[1]).slice(0, 3), M = I(u0, y0 + yc);
      k.face(A, B, Cc, Dd, [M[0] - A[0], M[1] - A[1], M[2] - A[2]]);
    }
  };
  k.m('gry_trim'); thru(door, 0, 0, 1.2);
  if (!above) { k.m('black'); k.disc(s.x, 6.25, s.z, Ri + 0.05, 16, -1); }

  // oak dado, string courses, cornice
  k.m('gry_panel'); cylPatch(k, s.x, s.z, Ro + 0.03, a0 - 0.05, a1 + 0.05, 0, dado, 1, { step: 0.45, m: 1 });
  k.m('gry_beam');
  cylCourse(k, s.x, s.z, Ro + 0.03, 0, [[0, 0.05], [0.18, 0.05], [0.22, 0]], a0, a1, 1, { step: 0.5 });
  cylCourse(k, s.x, s.z, Ro + 0.03, dado - 0.06, [[0, 0], [0.04, 0.06], [0.1, 0.09], [0.16, 0.09], [0.18, -0.04]], a0 - 0.02, a1 + 0.02, 1, { step: 0.5, caps: true });
  k.m('gry_trim');
  cylCourse(k, s.x, s.z, Ro, head, [[0, 0], [0.05, 0.08], [0.12, 0.1], [0.18, 0.04], [0.2, 0]], 0, TAU, 1, { step: 0.5 });
  k.m('gry_carved', 0.9); cylPatch(k, s.x, s.z, Ro + 0.015, 0, TAU, head + 0.2, head + 0.5, 1, { step: 0.5 });
  k.m('gry_beam'); cylCourse(k, s.x, s.z, Ro, DECK - 0.62, [[0, 0], [0.06, 0.1], [0.14, 0.14], [0.22, 0.26], [0.3, 0.42], [0.34, 0.62], [0.9, 0.64]], 0, TAU, 1, { step: 0.45 });
  k.m('gry_boards', 0.7); k.disc(s.x, DECK - 0.005, s.z, Ro + 0.75, 32, -1, Ro);
  for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU; if (!visible(a) || Math.abs(wrapA(a - s.a)) < 0.5) continue; const [x, z] = P2(a, Ro); k.tf(x, DECK - 0.3, z, Math.atan2(Math.cos(a), Math.sin(a)), () => { k.m('gry_beam', 0.9); k.bar([0, -0.45, 0.02], [0, -0.02, 0.5], 0.14, 0.14, { ref: [1, 0, 0] }); }); }

  const spring = lh - Math.max(lw * 0.8, lw / 2);
  const tracT = cached('ttrac', (q) => {
    q.m('oak_dark');
    const bar = (pts, w = 0.05) => q.sweep(PROF.bar2(w, 0.08), pts.map(([x, y]) => [x, y, 0]), { closed: true, ref: [0, 0, 1] });
    bar([[0, 0], [0, spring + 0.1]], 0.06);
    for (const e of [-1, 1]) bar(archHead(lw / 2, 'rise', lw * 0.42, 4).map(([x, y]) => [x + (e * lw) / 4, y + spring - 0.12]));
    const cc = circleCW(0, spring + lw * 0.45, lw * 0.15, 12); bar([...cc, cc[0]], 0.045);
    bar([[-lw / 2 - 0.03, 0.8], [lw / 2 + 0.03, 0.8]], 0.05);
    q.m('gry_trim'); q.archMould(light, [[0, -0.08], [0, 0.04], [0.04, 0.08], [0.09, 0.07], [0.13, -0.06]], 0.08);
  });
  const blindT = cached('tblind', (q) => { q.m('gry_trim'); q.archMould(light, [[0, -0.1], [0, 0.06], [0.04, 0.1], [0.09, 0.09], [0.13, -0.08]], 0); });
  const shaftT = cached('tshaft', (q) => {
    q.m('gry_trim');
    q.cyl(0, dado + 0.1, 0, 0.075, 0.075, head - dado - 0.3, 8, 0);
    q.lathe2(0, head - 0.22, 0, [[0.075, 0], [0.095, 0.03], [0.085, 0.06], [0.125, 0.16], [0.135, 0.22], [0, 0.22]], { seg: 8 });
    q.lathe2(0, dado + 0.1, 0, [[0.11, 0], [0.11, 0.05], [0.075, 0.12]], { seg: 8 });
  });
  const yawT = (a) => Math.atan2(Math.cos(a), Math.sin(a));
  for (let i = 0; i <= nb; i++) {
    const a = a0 + i * bs; if (!visible(a)) continue;
    const [x, z] = P2(a, Ro + 0.03);
    if (i > 0 && i < nb) k.put(shaftT, x, 0, z);
    if (i === nb) break;
    const am = a + bs / 2; if (!visible(am)) continue;
    if (open[i]) {
      k.m('gry_trim'); thru(light, -wrapA(am - s.a) * Ro, ly, lh * 0.4);
      const [tx, tz] = P2(am, Ro - 0.1); k.put(tracT, tx, ly, tz, yawT(am));
    } else {
      const [tx, tz] = P2(am, Ro - 0.02); k.put(blindT, tx, ly, tz, yawT(am));
      onT(f, am, Ro + 0.1, ly + lh - 0.3, () => art(f, 'banner', (q, m) => P.banner(q, 0.74, art.live ? 1.48 : 1.9, m, { sway: 0.1, rodMat: 'brass', nu: 6, nv: 8 })));
    }
  }

  // curved settle on the open flank
  const bench = (b0, b1, seats) => {
    const r1 = Ro + 0.52, y = 0.42;
    k.m('oak_dark');
    const path = (r, yy) => { const o = [], m = 10; for (let i = 0; i <= m; i++) o.push(P3(lerp(b0, b1, i / m), r, yy)); return o; };
    k.sweep([[0, 0], [0, y - 0.06], [0.03, y - 0.04], [-0.03, y - 0.03], [-0.03, y], [0.56, y]], path(r1, 0), { ref: [0, 1, 0], inside: [0.3, 0.2] });
    for (const [a, sg] of [[b0, -1], [b1, 1]]) {
      const c = Math.cos(a), d = Math.sin(a);
      k.tm(wallM([s.x, 0, s.z], -d * sg, c * sg), () => {
        const X = (r) => r * sg;
        k.slab([[X(Ro - 0.05), 0], [X(r1 + 0.05), 0], [X(r1 + 0.05), 0.62], [X(r1 - 0.05), 0.7], [X(Ro + 0.2), 0.72], [X(Ro + 0.08), 1.0], [X(Ro - 0.05), 1.05]], -0.04, 0.04, { back: true, bevel: 0.012 });
      });
      const [ex, ez] = P2(a, r1); k.ball(ex, 0.72, ez, 0.05, 1, 8);
    }
    G.cloth(f, 'gry_velvet', PAL.crimson);
    f.sweep([[0.02, 0], [0, 0.05], [0.03, 0.1], [0.25, 0.115], [0.48, 0.1], [0.5, 0]], path(r1 - 0.02, y), { ref: [0, 1, 0], inside: [0.25, 0.03], crease: 80, caps: true });
    for (let i = 0; i < seats; i++) {
      const a = lerp(b0, b1, (i + 0.5) / seats), [x, z] = P2(a, Ro + 0.3);
      room.seat(x, 0, z, yawT(a), 'bench', 0.52);
      if (i % 2 === 0) { const [px, pz2] = P2(a + 0.06, Ro + 0.18); G.cushion(f, px, 0.72, pz2, 0.42, i ? 'tartan' : 'gry_damask', null, [1.25, yawT(a) + 0.2, 0.1]); }
    }
    for (let i = 0; i < 4; i++) { const p = P2(lerp(b0, b1, i / 4), Ro + 0.26), q = P2(lerp(b0, b1, (i + 1) / 4), Ro + 0.26); room.colWall(p[0], p[1], q[0], q[1], 0, 0.5, 0.5); }
  };
  const toHearth = (a) => { const [x, z] = P2(a, Ro + 0.5), [hx, hz] = pol(HEARTH, 8); return Math.hypot(x - hx, z - hz); };
  if (toHearth(a0 + bs) > toHearth(a1 - bs)) bench(a0 + 0.12, a0 + bs * 2.3, 3); else bench(a1 - bs * 2.3, a1 - 0.12, 3);

  // portal: coursed stone porch with an oak hood
  const ptop = 3.4, depth = pz - Math.sqrt(Ro * Ro - (pw / 2) ** 2) + 0.08;
  onT(k, s.a, pz, 0, () => {
    k.m('gry_hearthstone');
    k.wall(-pw / 2, 0, pw / 2, ptop, [{ pts: door.map(([x, y]) => [x, y || -0.01]) }], { z: 0, step: 0.6 });
    for (const e of [-1, 1]) k.rectZY(-depth, 0, 0, ptop, (e * pw) / 2, e);
    k.m('gry_trim');
    k.reveal(door, 0, door, -(pz - Ri) - 0.25, { aoA: 1, aoB: 0.75 });
    k.archMould(door, PROF.arch(0.55), 0);
    // quoins
    for (let i = 0; i < 9; i++) for (const e of [-1, 1]) { const q = i % 2 ? 0.34 : 0.22; k.rb(e * (pw / 2 - q / 2 + 0.02), 0.2 + i * 0.37, -0.1, q, 0.34, 0.26, 0.02, 1, 'z'); }
    // oak hood
    k.m('gry_beam');
    k.rb(0, ptop + 0.08, -depth / 2 + 0.12, pw + 0.4, 0.2, depth + 0.3, 0.03);
    for (const e of [-1, 1]) {
      timber(k, bracePath([e * (pw / 2 - 0.05), ptop - 0.7, 0.02], [e * (pw / 2 - 0.05), ptop, 0.3], 5, 0.8), 0.12, 0.12, { ref: [1, 0, 0], hewn: false });
      k.rb(e * (pw / 2 - 0.05), ptop - 0.4, 0.04, 0.14, 0.8, 0.1, 0.02);
    }
    const gy = ptop + 0.18, gr = 0.7, gw = pw / 2 + 0.25;
    k.m('gry_panel'); k.poly([[-gw + 0.15, gy], [0, gy + gr - 0.05], [gw - 0.15, gy]], 0.1);
    k.m('gry_beam');
    for (const e of [-1, 1]) timber(k, [[e * gw, gy - 0.02, 0.18], [0, gy + gr + 0.06, 0.18]], 0.16, 0.16, { ref: [0, 0, 1], hewn: false });
    k.m('gry_boards', 0.8);
    for (const e of [-1, 1]) { k.face([e * gw, gy + 0.04, 0.26], [0, gy + gr + 0.12, 0.26], [0, gy + gr + 0.12, -depth - 0.5], [e * gw, gy + 0.04, -depth - 0.5], [e, 1, 0]); k.face([e * gw, gy, 0.26], [0, gy + gr + 0.08, 0.26], [0, gy + gr + 0.08, -depth - 0.5], [e * gw, gy, -depth - 0.5], [-e, -1, 0]); }
    k.m('gold_old'); k.turn(0, gy + gr + 0.05, 0.18, 0.06, 0.25, TURN.finial, 8);
    k.m('gry_flag'); k.rectXZ(-gap / 2, -0.7, gap / 2, 0.3, 0.01);
  });
  onT(f, s.a, pz, 0, () => {
    f.tf(0, ptop + 0.5, 0.11, 0, () => G.crestShield(f, 0.44, 0.52));
    for (const e of [-1, 1]) {
      f.m('gry_iron'); const x = e * (pw / 2 - 0.12);
      f.pipe([[x, 2.55, 0.03], [x, 2.65, 0.3], [x, 2.6, 0.55]], 0.018, 5);
      f.pipe(qbez([x, 2.3, 0.03], [x, 2.55, 0.15], [x, 2.64, 0.38], 5), 0.012, 4);
      f.tf(x, 2.25, 0.53, 0, () => G.hangLamp(f, { s: 0.85, drop: 0.37 }));
    }
  });
  const half = gap / 2 / Ri, N = 20;
  for (let i = 0; i < N; i++) { const p = P2(s.a + half + ((TAU - 2 * half) * i) / N, Ri + 0.1), q = P2(s.a + half + ((TAU - 2 * half) * (i + 1)) / N, Ri + 0.1); room.colWall(p[0], p[1], q[0], q[1], 0, 5, 0.24); }
  for (const e of [-1, 1]) { const c = Math.cos(s.a), d = Math.sin(s.a), x = e * (gap / 2 + 0.2), z = pz - 0.2; room.col(s.x + c * z + d * x, 0, s.z + d * z - c * x, 0.4, 3, 0.5, Math.atan2(c, d)); }
  room.reserve(s.x, s.z, Ro + 0.6);
  return { Ro, Ri, P2, P3, onT, own, pz };
}
