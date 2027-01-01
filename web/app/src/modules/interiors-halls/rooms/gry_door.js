// The Fat Lady's portrait and the round passage behind it.
import { PROF, TURN, v3, m4, lerp, clamp, smoothstep, PI, TAU, spline, bez, wallM, rng } from '../kit.js';
import { doorGeom } from '../arch.js';
import { setDoor } from '../doors.js';
import * as P from '../props.js';
import { rectLoop, stud } from './gry_geo.js';

export const DOOR_ID = 'gryffindor_portrait';
const N = 40;

/** Circle clipped at the floor, clockwise from bottom-left. */
export function hoop(r, cy, cx = 0, n = N, sy = 1) {
  const a0 = Math.asin(clamp(-cy / (r * sy), -1, 1)), pts = [];
  for (let i = 0; i <= n; i++) { const a = PI - a0 - ((PI - 2 * a0) * i) / n; pts.push([cx + Math.cos(a) * r, Math.max(0, cy + Math.sin(a) * r * sy)]); }
  return pts;
}

// mouth sizes
const MOUTH = { r: 0.88, cy: 0.86, cx: 0.12 };   // corridor side, inside the 2.35 x 1.78 cut
export const EXIT = { r: 1.08, cy: 0.98 };       // common room side

function geom(plan) {
  const d = plan.door(DOOR_ID); if (!d) return null;
  const G = doorGeom(plan, d);
  const corr = G.A.shape === 'round' ? G.b : G.a, rnd = G.A.shape === 'round' ? G.a : G.b, croom = G.A.shape === 'round' ? G.B : G.A;
  const n = [-corr.n[0], -corr.n[1]]; // into the corridor
  const X = [n[1], -n[0]];
  const toW = (x, y, z) => [corr.p[0] + X[0] * x + n[0] * z, G.y + y, corr.p[1] + X[1] * x + n[1] * z];
  const toL = (wx, wz) => { const dx = wx - corr.p[0], dz = wz - corr.p[1]; return [dx * X[0] + dz * X[1], dx * n[0] + dz * n[1]]; };
  // extent of the corridor wall either side of the origin
  const l = plan.geom.toLocal(croom, corr.p[0], corr.p[1]);
  const alongX = Math.abs(Math.abs(l[0]) - croom.size[0] / 2) < 0.05;
  const halfLen = (alongX ? croom.size[1] : croom.size[0]) / 2, u = alongX ? l[1] : l[0];
  const probe = toW(1, 0, 0), l2 = plan.geom.toLocal(croom, probe[0], probe[2]), sg = Math.sign((alongX ? l2[1] : l2[0]) - u) || 1;
  const left = halfLen + u * sg, right = halfLen - u * sg;
  const depth = (alongX ? croom.size[0] : croom.size[1]);
  return { d, G, corr, rnd, croom, n, X, toW, toL, left, right, depth, M: wallM([corr.p[0], G.y, corr.p[1]], n[0], n[1]) };
}

// panel layout in the corridor frame
function layout(g) {
  const cutHalf = 1.2;
  const x0 = Math.max(-cutHalf - 0.05, -g.left + 0.06);
  const w = 2.24, x1 = x0 + w;
  return { x0, x1, w, cx: (x0 + x1) / 2, y0: 0.06, h: 2.62, z: 0.17, t: 0.1, cutHalf };
}

// ------------------------------------------------------------------ passage
export function buildPassage(room, W) {
  const g = geom(room.ctx.plan); if (!g) return null;
  const k = room.k, Lo = layout(g);
  const A = g.corr.p, B = g.rnd.p;
  const len = Math.hypot(B[0] - A[0], B[1] - A[1]), ax = [(B[0] - A[0]) / len, (B[1] - A[1]) / len];
  const inA = [-g.n[0], -g.n[1]], inB = [-g.rnd.n[0], -g.rnd.n[1]];
  const start = g.toW(MOUTH.cx, 0, 0.04);
  const S0 = [start[0], start[2]];
  const c1 = [S0[0] + inA[0] * 0.5 + ax[0] * 0.6, S0[1] + inA[1] * 0.5 + ax[1] * 0.6];
  const c2 = [B[0] - ax[0] * 1.1 - inB[0] * 0.2, B[1] - ax[1] * 1.1 - inB[1] * 0.2];
  const path = bez(S0, c1, c2, B, 16);
  const toL = (p) => room.L(p);
  const M = path.length - 1;
  // sections: centre, across vector, radius
  const secs = path.map((p, i) => {
    const t = i / M;
    const a = path[Math.max(0, i - 1)], b = path[Math.min(M, i + 1)];
    let tx = b[0] - a[0], tz = b[1] - a[1]; const l = Math.hypot(tx, tz); tx /= l; tz /= l;
    // blend section normal from the wall normals to the path tangent
    const wa = 1 - smoothstep(0, 0.3, t), wb = smoothstep(0.75, 1, t);
    let nx = tx * (1 - wa - wb) + inA[0] * wa + inB[0] * wb, nz = tz * (1 - wa - wb) + inA[1] * wa + inB[1] * wb; const nl = Math.hypot(nx, nz); nx /= nl; nz /= nl;
    const swell = Math.sin(t * PI);
    const r = lerp(MOUTH.r, EXIT.r, smoothstep(0, 1, t)) + 0.1 * swell, cy = lerp(MOUTH.cy, EXIT.cy, smoothstep(0, 1, t)) + 0.15 * swell;
    return { p, n: [nx, nz], X: [nz, -nx], r, cy, t };
  });
  const ring = (s, grow = 0) => hoop(s.r + grow, s.cy).map(([x, y]) => toL([s.p[0] + s.X[0] * x, g.G.y + y, s.p[1] + s.X[1] * x]));
  const rings = secs.map((s) => ring(s));
  const acc = [0]; for (let i = 1; i <= M; i++) acc.push(acc[i - 1] + Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]));
  // texture runs along the passage axis so the courses stay square through the bend
  const o0 = toL([A[0], g.G.y, A[1]]), o1 = toL([B[0], g.G.y, B[1]]), ux = (o1[0] - o0[0]) / len, uz = (o1[2] - o0[2]) / len;
  const UV = rings.map((r) => { let s = 0; return r.map((p, i) => { if (i) s += v3.dist(p, r[i - 1]); return [(p[0] - o0[0]) * ux + (p[2] - o0[2]) * uz, s]; }); });
  k.m('gry_tunnel', 0.9);
  const cen = secs.map((s) => toL([s.p[0], g.G.y + s.cy, s.p[1]]));
  k.surf(N, M, (u, v, i, j) => rings[j][i], {
    face: (p) => { let b = 0, bd = 1e9; cen.forEach((c, i) => { const d = v3.dist(c, p); if (d < bd) { bd = d; b = i; } }); return v3.sub(cen[b], p); },
    uv: (u, v) => UV[Math.round(v * M)][Math.round(u * N)], pen: (u, v) => k.occ(0.75 + 0.2 * Math.abs(v * 2 - 1)),
  });
  // floor
  k.m('gry_flag', 0.9);
  k.surf(4, M, (u, v, i, j) => {
    const s = secs[j], x = (u * 2 - 1) * (s.r + 0.1), p = toL([s.p[0] + s.X[0] * x, g.G.y + 0.006, s.p[1] + s.X[1] * x]);
    const rr = Math.hypot(p[0], p[2]), lim = room.r - 0.05; if (rr < lim) { p[0] *= lim / rr; p[2] *= lim / rr; }
    return p;
  }, { face: [0, 1, 0], uv: (u, v, p) => [p[0], p[2]] });
  // stone ribs, kept perpendicular to the tunnel axis
  k.m('gry_trim', 0.9);
  for (const j of [6, 10]) {
    const s = secs[j], a = path[j - 1], b = path[j + 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]), tn = [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
    const o = (dz, gr) => ring({ ...s, p: [s.p[0] + tn[0] * dz, s.p[1] + tn[1] * dz] }, gr);
    const R4 = [o(-0.13, 0.05), o(-0.1, -0.06), o(0.1, -0.06), o(0.13, 0.05)];
    for (let q = 0; q < 3; q++) k.surf(N, 1, (u, v, i, jj) => R4[q + jj][i], { face: (p) => v3.sub(cen[j], p), uv: [5.5, 0.2] });
  }
  // a lantern niche light halfway along
  {
    const s = secs[8], c = cen[8];
    k.tf(c[0], s.cy + s.r - 0.3, c[2], 0, () => {
      k.m('gry_iron'); k.rod([0, 0.12, 0], [0, 0.45, 0], 0.01, 4);
      k.lathe2(0, 0.08, 0, [[0.1, 0], [0.03, 0.07], [0, 0.08]], { seg: 6, flat: true, fixed: true });
      k.lathe2(0, -0.14, 0, [[0, 0], [0.07, 0.04], [0.07, 0.05]], { seg: 6, flat: true, fixed: true });
      for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; k.rod([Math.cos(a) * 0.065, -0.1, Math.sin(a) * 0.065], [Math.cos(a) * 0.085, 0.08, Math.sin(a) * 0.085], 0.006, 3); }
      k.m('glow_always', [0.8, 0.38, 0.14]); k.lathe2(0, -0.1, 0, [[0.06, 0], [0.08, 0.18]], { seg: 6, flat: true, fixed: true });
    }, 0.75);
  }
  // runner through the passage
  k.m('art_runner', 0.8);
  k.surf(1, M, (u, v, i, j) => { const s = secs[j], x = (i ? 0.4 : -0.4); return toL([s.p[0] + s.X[0] * x, g.G.y + 0.016, s.p[1] + s.X[1] * x]); }, { face: [0, 1, 0], raw: true, uv: (u, v) => [u, acc[Math.round(v * M)] / 0.8] });

  // colliders
  const C = room.ctx.collision;
  for (let j = 0; j < M; j += 2) {
    const a = secs[j], b = secs[Math.min(M, j + 2)];
    for (const e of [-1, 1]) {
      const pa = [a.p[0] + a.X[0] * e * (a.r + 0.05), a.p[1] + a.X[1] * e * (a.r + 0.05)], pb = [b.p[0] + b.X[0] * e * (b.r + 0.05), b.p[1] + b.X[1] * e * (b.r + 0.05)];
      room.colliders.push(C.addWall(pa, pb, g.G.y, g.G.y + 2.4, 0.3, { tag: 'halls:' + room.id }));
    }
  }
  room.colliders.push(C.addBox([(A[0] + B[0]) / 2, g.G.y - 0.25, (A[1] + B[1]) / 2], [1.6, 0.25, len / 2 + 0.8], { yaw: Math.atan2(ax[0], ax[1]), tag: 'halls:' + room.id }));

  // ---- fixed surround on the corridor wall
  const LM = m4.multiply(m4.invert(room.M), g.M);
  const mouth = hoop(MOUTH.r, MOUTH.cy, MOUTH.cx);
  k.tm(LM, () => {
    // square-headed stone surround that masks the rectangular cut down to a round hole
    const fx0 = Math.max(-Lo.cutHalf - 0.06, -g.left), fx1 = Math.min(Lo.cutHalf + 0.06, Lo.x1 - 0.14), fy1 = 1.96, bw = 0.07;
    const ix0 = fx0 > -g.left + 0.01 ? fx0 + bw : fx0, ix1 = fx1 - bw, iy1 = fy1 - bw;
    k.m('trim_dark', 0.8);
    k.wall(fx0, 0, fx1, fy1, [{ pts: mouth.map(([x, y]) => [x, y || -0.01]) }], { z: 0.03, step: 0.6 });
    k.m('gry_trim', 0.85);
    const edge = [[ix1, 0], [ix1, iy1], [ix0, iy1], ...(ix0 > fx0 ? [[ix0, 0]] : [])].reverse();
    k.archMould(edge, [[0, -0.02], [0, 0.07], [0.015, 0.085], [bw - 0.015, 0.085], [bw, 0.07], [bw, -0.02]], 0);
    // voussoirs radiating out to the frame
    const R = rng('vous');
    const nv = 17, a0 = Math.asin(-MOUTH.cy / MOUTH.r);
    const q = (a, r) => [MOUTH.cx + Math.cos(a) * r, Math.max(0, MOUTH.cy + Math.sin(a) * r)];
    const reach = (a) => {
      const c = Math.cos(a), s = Math.sin(a);
      let r = 9;
      if (c > 1e-6) r = Math.min(r, (ix1 - MOUTH.cx) / c); if (c < -1e-6) r = Math.min(r, (ix0 - MOUTH.cx) / c);
      if (s > 1e-6) r = Math.min(r, (iy1 - MOUTH.cy) / s); if (s < -1e-6) r = Math.min(r, -MOUTH.cy / s);
      return Math.max(r, MOUTH.r + 0.03);
    };
    const corners = [[ix0, iy1], [ix1, iy1], [ix1, 0], [ix0, 0]].map(([x, y]) => { let a = Math.atan2(y - MOUTH.cy, x - MOUTH.cx); if (a < a0 - 1e-6) a += TAU; return a; });
    const stone = (b0, b1, rin, rout, z, bev) => {
      const pts = [q(b0, rin), q(b0, rout(b0))];
      for (const c of corners.filter((c) => c < b0 - 0.01 && c > b1 + 0.01).sort((m, n) => n - m)) if (rout(c) > rin + 0.02) pts.push(q(c, rout(c)));
      pts.push(q(b1, rout(b1)), q(b1, rin), q((b0 + b1) / 2, rin));
      k.slab(pts, 0.02, z, { bevel: bev });
    };
    for (let i = 0; i < nv; i++) {
      const b0 = PI - a0 - ((PI - 2 * a0) * i) / nv, b1 = PI - a0 - ((PI - 2 * a0) * (i + 1)) / nv, e = 0.012, key = i === 8;
      const ring = MOUTH.r + (key ? 0.2 : i % 2 ? 0.17 : 0.13);
      k.m('gry_trim', 0.8 + R() * 0.2);
      stone(b0 - e, b1 + e, MOUTH.r - 0.005, (a) => Math.min(ring, reach(a) - 0.005), key ? 0.1 : 0.075, 0.012);
      const far = Math.max(reach(b0 - e), reach(b1 + e), ...corners.filter((c) => c < b0 && c > b1).map(reach));
      if (far > ring + 0.06) {
        k.m('gry_trim', 0.68 + R() * 0.16);
        stone(b0 - e, b1 + e, ring + 0.012, (a) => Math.max(ring + 0.03, reach(a) - 0.008), 0.05, 0.008);
      }
    }
    k.m('gry_flag'); k.rb(MOUTH.cx, 0.012, 0.0, 0.8, 0.024, 0.4, 0.01);
    // hinge post
    k.m('iron');
    for (const y of [0.55, 2.1]) { k.cyl(Lo.x0 + 0.0, y - 0.1, Lo.z + Lo.t, 0.028, 0.028, 0.2, 8, 3); k.bx(Lo.x0 + 0.02, y, Lo.z / 2 + 0.04, 0.05, 0.08, Lo.z + 0.1); }
  });

  // ---- lights
  const mid = cen[M >> 1];
  const lp = room.light(mid[0], 1.45, mid[2], { i: 1.8, r: 4.5, color: [1, 0.55, 0.25], mode: 'always', flicker: 0.08, size: 0.3, vol: 0.2 });
  const spill = g.toW(0.1, 1.2, 0.7);
  const ls = room.lightW(spill, { i: 3, r: 5, color: [1, 0.52, 0.22], mode: 'always', flicker: 0.1, size: 0.5, vol: 0.3 });
  ls.k = 0;
  // a soft key on the painting so the Fat Lady always reads
  const key = room.lightW(g.toW(Lo.cx + 0.6, 2.8, 2.6), { i: 5, r: 6.5, color: [1, 0.7, 0.45], mode: 'always', flicker: 0.04, size: 0.8, vol: 0 });
  room.gryDoor = { spill: ls, key, lp };

  // stand-in corridor while the core interiors are absent
  const core = room.ctx.services.get('interiors');
  let live = false; try { live = !!core && !core.placeholder && !!core.isBuilt?.(g.croom.id); } catch (e) { live = false; }
  if (!live) k.tm(LM, () => standIn(k, g, Lo));
  else key.i = 3;
  return { g, Lo, mouth };
}

function standIn(k, g, Lo) {
  const x0 = -g.left, x1 = g.right, D = g.depth, H = 4.6;
  k.m('stone');
  k.wall(x0, 0, x1, H, [{ pts: [[Math.max(x0, -1.18), -0.01], [Math.max(x0, -1.18), 1.78], [1.18, 1.78], [1.18, -0.01]] }], { z: 0, step: 1 });
  k.gridXY(x0, 0, x1, H, D, 6, 3, null, -1);
  k.rectZY(0, 0, D, H, x0, 1); k.rectZY(0, 0, D, H, x1, -1);
  k.m('flag'); k.rectXZ(x0, 0, x1, D, 0);
  k.m('planks_dark', 0.8); k.rectXZ(x0, 0, x1, D, H, -1);
  k.m('trim'); k.course(Lo.cutHalf + 0.06, x1, 0, PROF.plinth(0.8), 0);
  k.m('oak_dark'); for (let x = x0 + 1.5; x < x1; x += 2.6) k.rb(x, H - 0.15, D / 2, 0.3, 0.3, D, 0.03);
  k.m('art_runner', 0.8); k.surf(1, 1, (u, v) => [lerp(x0 + 0.6, x1, v), 0.01, D / 2 + (u - 0.5) * 1.6], { face: [0, 1, 0], raw: true, uv: (u, v) => [u, v * 6] });
  // a sconce on the end wall
  k.tf(x0, 2.3, 3.4, PI / 2, () => { P.torch(k, { light: 5, r: 8, interact: false }); });
}

// ------------------------------------------------------------------ the portrait
function scrollOrn(k, x, y, z, r, sx, sy, rot = 0) {
  const pts = [];
  for (let i = 0; i <= 14; i++) { const t = i / 14, a = rot + t * PI * 2.4, rr = r * (1 - t * 0.8); pts.push([x + sx * Math.cos(a) * rr, y + sy * Math.sin(a) * rr, z + t * r * 0.15]); }
  k.pipe(pts, (t) => r * 0.26 * (1 - t * 0.6), 5, { caps: true });
}
function leafOrn(k, x, y, z, a, len, w, lift = 0.03) {
  const c = Math.cos(a), s = Math.sin(a);
  k.surf(2, 5, (u, v) => { const q = u * 2 - 1, ww = w * Math.sin(Math.min(1, v * 0.95 + 0.05) * PI) * (1 + 0.2 * Math.sin(v * 16)); return [x + c * len * v - s * q * ww, y + s * len * v + c * q * ww, z + lift * Math.sin(v * PI * 0.8) + (1 - Math.abs(q)) * w * 0.4]; }, { face: [0, 0, 1], uv: [w * 2, len], pen: (u, v) => k.occ(0.6 + 0.4 * v) });
}
function cartouche(k, x, y, z, s) {
  k.tf(x, y, z, 0, () => {
    for (let i = 0; i < 8; i++) leafOrn(k, 0, 0, 0, (i / 8) * TAU + PI / 8, i % 2 ? 0.16 : 0.12, 0.04, 0.04);
    k.ell(0, 0, 0.04, 0.06, 0.06, 0.04, 10);
    k.ball(0, 0, 0.075, 0.025, 1, 8);
  }, s);
}

function buildPanel(k, Lo) {
  const w = Lo.w, h = Lo.h, t = Lo.t, y0 = Lo.y0, y1 = y0 + h, f = 0.24;
  // body: x from 0 (hinge) to w, back at z = -t, front at z = 0
  k.m('oak_dark'); k.rb(w / 2, y0 + h / 2, -t / 2 - 0.01, w - 0.02, h - 0.02, t - 0.02, 0.01);
  // back: stretcher and canvas
  k.m('linen', [0.5, 0.44, 0.36]); k.rectXY(0.12, y0 + 0.12, w - 0.12, y1 - 0.12, -t - 0.002, -1);
  k.m('oak', 0.8);
  for (const x of [0.1, w / 2, w - 0.1]) k.rb(x, y0 + h / 2, -t - 0.012, 0.09, h - 0.12, 0.03, 0.008);
  for (const y of [y0 + 0.1, y0 + h / 2, y1 - 0.1]) k.rb(w / 2, y, -t - 0.012, w - 0.12, 0.09, 0.03, 0.008);
  for (const [sx, sy] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) { const cx = sx > 0 ? 0.14 : w - 0.14, cy = sy > 0 ? y0 + 0.14 : y1 - 0.14; k.bar([cx + sx * 0.3, cy, -t - 0.01], [cx, cy + sy * 0.3, -t - 0.01], 0.05, 0.025, { ref: [0, 0, 1] }); }
  k.m('iron');
  for (const y of [0.55, 2.1]) { k.rb(0.35, y, -t - 0.032, 0.7, 0.07, 0.015, 0.005); for (let i = 0; i < 4; i++) stud(k, 0.15 + i * 0.16, y, -t - 0.04, 0.014, [0, 0, -1]); }
  k.m('brass'); k.tf(w - 0.3, 1.15, -t - 0.03, [PI / 2, 0, 0], () => k.torus(0, 0, 0, 0.06, 0.01, 12, 5));

  // canvas
  const cx0 = f, cx1 = w - f, cy0 = y0 + f, cy1 = y1 - f, cw = cx1 - cx0, ch = cy1 - cy0;
  const crop = (1 - cw / ch) / 2;
  k.m('art_fatlady');
  k.surf(4, 4, (u, v) => [lerp(cx0, cx1, u), lerp(cy0, cy1, v), -0.012], { face: [0, 0, 1], raw: true, uv: (u, v) => [lerp(crop * 0.8, 1 - crop * 0.8, u), v] });

  // gilt frame
  k.m('gry_gilt');
  const prof = [[-0.01, -0.02], [0, 0.02], [0.015, 0.035], [0.03, 0.03], [0.04, 0.015], [0.07, 0.02], [0.11, 0.05], [0.15, 0.1], [0.18, 0.115], [0.21, 0.105], [0.225, 0.08], [f, 0.07], [f, -t]];
  k.mould(rectLoop(cx0, cy0, cx1, cy1), prof, 0, { loop: true, inside: [f * 0.6, -0.08], crease: 55 });
  k.m('gold_old');
  k.mould(rectLoop(cx0, cy0, cx1, cy1), [[0.045, 0.018], [0.055, 0.03], [0.065, 0.022]], 0, { loop: true, inside: [0.05, -0.1] });
  // beading and egg-and-dart along the rails
  k.m('gry_gilt');
  const edge = (ax, ay, bx, by, nx, ny) => {
    const L = Math.hypot(bx - ax, by - ay), n = Math.floor((L - 0.3) / 0.075), ang = Math.atan2(by - ay, bx - ax);
    for (let i = 0; i <= n; i++) {
      const s = 0.15 + ((L - 0.3) * i) / n, x = ax + ((bx - ax) * s) / L, y = ay + ((by - ay) * s) / L;
      stud(k, x + nx * 0.022, y + ny * 0.022, 0.034, 0.011);
      if (i < n) k.tf(x + nx * 0.1, y + ny * 0.1, 0.045, [0, 0, ang], () => k.ell(0, 0, 0, 0.024, 0.032, 0.018, 6, { rings: 4 }));
    }
  };
  edge(cx0, cy0, cx1, cy0, 0, -1); edge(cx0, cy1, cx1, cy1, 0, 1); edge(cx0, cy0, cx0, cy1, -1, 0); edge(cx1, cy0, cx1, cy1, 1, 0);
  // corner cartouches
  for (const [sx, sy] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) {
    const x = sx > 0 ? 0.11 : w - 0.11, y = sy > 0 ? y0 + 0.11 : y1 - 0.11;
    k.m('gry_gilt'); cartouche(k, x, y, 0.1, 0.7);
    scrollOrn(k, x + sx * 0.2, y + sy * 0.0, 0.11, 0.05, sx, sy, PI); scrollOrn(k, x, y + sy * 0.2, 0.11, 0.05, sx, sy, -PI / 2);
  }
  // mid-rail shells
  for (const sx of [-1, 1]) { const x = sx < 0 ? 0.08 : w - 0.08; for (let i = -2; i <= 2; i++) leafOrn(k, x, y0 + h / 2, 0.11, (sx < 0 ? 0 : PI) + i * 0.5, 0.11, 0.03, 0.03); }
  // cresting
  const mx = w / 2;
  k.m('gry_gilt');
  k.tf(mx, y1 - 0.03, 0.0, 0, () => {
    const sh = [[-0.2, 0.05], [-0.22, 0.25], [-0.12, 0.4], [0, 0.46], [0.12, 0.4], [0.22, 0.25], [0.2, 0.05], [0, -0.06]];
    const shp = spline(sh, 3, true).slice(0, -1);
    k.slab(shp, -0.06, 0.08, { bevel: 0.02 });
    k.keep(() => { k.m('oak_dark'); k.poly(shp, -0.06, -1); });
    for (let i = 0; i <= 10; i++) { const a = PI * (0.08 + (0.84 * i) / 10); leafOrn(k, 0, 0.16, 0.07, a, 0.3 + (i % 2) * 0.05, 0.045, 0.05); }
    k.ell(0, 0.17, 0.12, 0.1, 0.12, 0.05, 12);
    k.keep(() => { k.m('gem', [0.7, 0.06, 0.08]); k.ell(0, 0.17, 0.165, 0.045, 0.06, 0.025, 8); });
    for (const s of [-1, 1]) {
      k.pipe(bez([s * 0.15, 0.1, 0.02], [s * 0.4, 0.42, 0.02], [s * 0.55, -0.02, 0.02], [s * 0.85, 0.08, 0.02], 12), (t) => 0.04 - t * 0.02, 6, { caps: true });
      scrollOrn(k, s * 0.86, 0.14, 0.02, 0.08, s, 1, -PI / 2);
      scrollOrn(k, s * 0.36, 0.12, 0.06, 0.08, -s, 1, 0);
      for (let i = 0; i < 4; i++) leafOrn(k, s * (0.3 + i * 0.13), 0.2 - i * 0.035, 0.05, s > 0 ? 0.9 - i * 0.15 : PI - 0.9 + i * 0.15, 0.16, 0.04, 0.03);
    }
    k.turn(0, 0.44, 0, 0.05, 0.2, TURN.finial, 8);
  });
  // name plate
  k.m('brass'); k.rb(mx, y0 + 0.1, 0.12, 0.42, 0.09, 0.02, 0.008);
}

const PASSWORDS = [['龙首', 'Caput Draconis'], ['吉星高照', 'Fortuna Major'], ['胡言乱语', 'Flibbertigibbet'], ['废话', 'Balderdash'], ['香蕉煎饼', 'Banana Fritters'], ['猪鼻子', 'Pig Snout']];
let said = 0;

export function doorOverride(W) {
  const g = geom(W.ctx.plan); if (!g) return {};
  const Lo = layout(g);
  const prompt = '说出口令 Give the password';
  return {
    [DOOR_ID]: {
      noPassage: true, noSurround: true, leafAt: 0, speed: 0.7, prompt, r: EXIT.r, cy: EXIT.cy,
      itemPos: g.toW(Lo.cx, 1.3, 0.3),
      custom({ D, rec, addLeaf, F }) {
        const inv = m4.multiply(m4.invert(F), g.M);
        const hinge = [Lo.x0, 0, Lo.z + Lo.t];
        addLeaf((k) => buildPanel(k, Lo), hinge, { fn: (e) => m4.multiply(inv, m4.compose(hinge, -1.5 * e)) });
        rec.pos = g.toW(Lo.cx, 0, 0);
        W.after.push(() => {
          const C = W.ctx.collision;
          C.remove(rec.col);
          rec.col = C.addBox(g.toW(Lo.cx, 1.2, 0.1), [Lo.w / 2, 1.2, 0.15], { yaw: Math.atan2(g.n[0], g.n[1]), tag: 'halls:door:' + D.id });
          rec.col.enabled = !rec.open;
          // a second handle on the common room side
          const room = rec.room, b = g.rnd;
          const inner = room.item({
            id: 'halls.door.' + D.id + '.inner', kind: 'door', position: [b.p[0] - b.n[0] * 0.3, g.G.y + 1.2, b.p[1] - b.n[1] * 0.3], radius: 1.1,
            state: rec.state, tags: ['portrait'], doorId: D.id, prompt: '推开画像 Push the portrait open',
            actions: { open: () => setDoor(W, D.id, true, 'inside'), close: () => setDoor(W, D.id, false, 'inside'), unlock: () => setDoor(W, D.id, true, 'inside'), use: () => setDoor(W, D.id, !rec.open, 'inside') },
          });
          rec.gryInner = inner;
          const upd = () => { const s = room.gryDoor; if (s) s.spill.k = rec.t; };
          const place = rec.place; rec.place = (t) => { place(t); upd(); };
          upd();
        });
      },
      onChange(rec, open, src) {
        if (rec.gryInner) rec.gryInner.prompt = open ? '关上画像 Close the portrait' : '推开画像 Push the portrait open';
        if (open) {
          W.ctx.events.emit('fx:burst', { kind: 'sparkle', position: g.toW(Lo.cx, 1.4, 0.5), color: [1, 0.75, 0.5] });
          if (src === 'player') {
            const [zh, en] = PASSWORDS[said++ % PASSWORDS.length];
            W.ctx.events.emit('portrait:say', { name: 'The Fat Lady', zh: `“${zh}”……进去吧。`, en: `"${en}"... in you go.`, text: `"${en}"... in you go.`, position: rec.pos });
          }
        }
      },
    },
  };
}
