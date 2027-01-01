// The grand marble staircase, its landing galleries and the passage to the keep.
import { PROF, qbez, offset2, lerp, clamp, smoothstep, PI } from '../kit.js';
import { corbel, shiftP } from '../arch.js';
import * as P from '../props.js';
import { archN, headOf, springOf, voussoirs, chevron, billets, shaft, rosette, band, balustrade, pedestal, brazier, flame, cresset } from './ent_kit.js';
import { buildLeaf } from '../doors.js';

export function stairPlan(room) {
  const S = room.ctx.plan.stair('marble_stair');
  const a = S ? room.L(S.from) : [0, 0, 4], b = S ? room.L(S.to) : [0, 6, 18];
  const W = S?.width || 8;
  const dest = S && room.ctx.plan.room(S.b);
  const zEnd = dest ? room.L([S.to[0], S.to[1], dest.bounds.min[2]])[2] : room.hz + 5;
  // top of the flight: early enough to leave a landing that opens onto the galleries
  const z1 = Math.min(b[2], room.hz - 1.4);
  const H = b[1] - a[1];
  return { S, x: a[0], z0: a[2], z1, H, hw: W / 2, zEnd, zg: z1 - 0.7, n: Math.round(H / 0.18) };
}

export const PASS = { h0: 6.4, h1: 4.8 };
export const passMouth = (st, e = 0) => archN(st.hw * 2 + 2 * e, PASS.h0 + e, 'ell', 3.0 + e, 32);
export const PORTAL_E = 1.0;

function step(k, x0, x1, z, y, run, rise, R) {
  const n = Math.max(1, Math.round((x1 - x0) / 2.0));
  const cuts = [x0]; for (let i = 1; i < n; i++) cuts.push(lerp(x0, x1, (i + (R() - 0.5) * 0.4) / n)); cuts.push(x1);
  const nose = 0.035, th = 0.06, top = y + rise;
  const wear = (x) => 0.01 * Math.exp(-((x / 2.2) ** 2));
  const pr = [[z, y, 0.5, 0, -1], [z, top - th - 0.01, 0.62, 0, -1], [z - nose * 0.7, top - th, 0.8, -0.6, -0.8], [z - nose, top - th * 0.5, 1, 0, -1], [z - nose * 0.7, top - 0.008, 1, 0.7, -0.7], [z, top, 1, 1, 0], [z + run, top, 0.75, 1, 0]];
  for (let i = 0; i < n; i++) {
    const a = cuts[i] + 0.003, b = cuts[i + 1] - 0.003, v = 0.9 + R() * 0.1;
    k.m('ent_marble', v, v, v * 0.99); k.jitterUV();
    for (let s = 0; s < pr.length - 1; s++) {
      const base = k.vcount, m = 3;
      k.edge(s >= 2 && s <= 4 ? 0.5 : 0);
      for (let e = 0; e < 2; e++) {
        const [pz, py, ao, ny, nz] = pr[s + e];
        for (let j = 0; j <= m; j++) {
          const x = lerp(a, b, j / m), q = s + e, dy = q >= 3 ? -wear(x) * (q === 6 ? 0.3 : 1) : 0;
          k.occ(ao); k.v(x, py + dy, pz, 0, ny, nz, x, pz + py);
        }
      }
      for (let j = 0; j < m; j++) k.q(base + j, base + j + 1, base + m + 2 + j, base + m + 1 + j);
    }
    k.edge(0); k.occ(1);
  }
  k.uvOff = [0, 0];
}

export function urn(k, x, y, z, s = 1) {
  k.tf(x, y, z, 0, () => {
    k.rb(0, 0.05, 0, 0.4, 0.1, 0.4, 0.02);
    k.lathe2(0, 0.1, 0, [[0.16, 0], [0.16, 0.04], [0.08, 0.1], [0.07, 0.18], [0.12, 0.22], [0.26, 0.34], [0.3, 0.48], [0.27, 0.56], [0.29, 0.6], [0.29, 0.64], [0.22, 0.66], [0.16, 0.76], [0.06, 0.84], [0.08, 0.9], [0, 1.02]], { seg: 20, crease: 55, mod: (a, t, i) => (i === 5 || i === 6 ? 1 + 0.05 * Math.cos(a * 10) : 1) });
  }, s);
}

/** Runner carpet following the steps. */
function runner(k, st, zs, run, rise, w) {
  const { n, z1, H } = st;
  const path = []; // [z, y, ny, nz]
  for (let i = 0; i < n; i++) {
    const z = zs + i * run, y = i * rise, t = y + rise, o = 0.012;
    path.push([z - 0.045, y + o, 0, -1], [z - 0.045, t - 0.03, 0, -1], [z - 0.03, t + o * 0.5, 0.7, -0.7], [z, t + o, 1, 0]);
    if (i === n - 1) path.push([z1 + 0.2, H + o, 1, 0]);
  }
  k.m('art_runner', 0.7);
  let acc = 0; const base = k.vcount;
  path.forEach(([z, y, ny, nz], i) => {
    if (i) acc += Math.hypot(z - path[i - 1][0], y - path[i - 1][1]);
    k.occ(i % 4 === 0 ? 0.6 : i % 4 === 1 ? 0.75 : 1);
    k.vertex(-w / 2, y, z, 0, ny, nz, 0, acc / w); k.vertex(w / 2, y, z, 0, ny, nz, 1, acc / w);
    if (i) { const a = base + (i - 1) * 2; k.q(a, a + 1, a + 3, a + 2); }
  });
  k.occ(1);
  k.m('brass');
  for (let i = 0; i < n; i++) {
    const z = zs + i * run - 0.065, y = i * rise + 0.03;
    k.rod([-w / 2 - 0.06, y, z], [w / 2 + 0.06, y, z], 0.014, 5);
    for (const s of [-1, 1]) k.ball(s * (w / 2 + 0.08), y, z, 0.028, 1, 6);
  }
}

export function buildStair(room, st, o = {}) {
  const k = room.k, f = room.f, R = k.R, ctx = room.ctx;
  const { z0, z1, H, hw, n, zg } = st;
  const run = (z1 - z0) / n, rise = H / n;
  const yAt = (z) => clamp((z - z0) / (z1 - z0), 0, 1) * H;
  const bx = hw + 0.22, ox = hw + 0.45;
  const zs = z0 - run / 2;
  for (let i = 0; i < n; i++) step(k, -hw - 0.02, hw + 0.02, zs + i * run, i * rise, run + 0.01, rise, R);
  if (o.runner) runner(f, st, zs, run, rise, 3.0);

  const nz = z0 + 0.55, zA = nz + 0.4, zB = zg;
  const lift = 0.14;
  for (const s of [-1, 1]) {
    // curtail steps sweeping round the newel
    for (let i = 0; i < 3; i++) {
      const e = 0.35 + (2 - i) * 0.38, zf = zs + i * run, top = (i + 1) * rise, cx = s * (bx + 0.1), cz = nz;
      const pts = [[s * (hw - 0.02), zf]];
      const rz = cz - zf;
      for (let j = 0; j <= 14; j++) { const a = -PI / 2 + (j / 14) * PI; pts.push([cx + s * Math.cos(a) * (e + 0.3), cz + Math.sin(a) * (a < 0 ? rz : e + 0.3)]); }
      pts.push([s * (hw - 0.02), cz + e + 0.3]);
      k.m('ent_marble', 0.95); k.jitterUV();
      k.prism(pts, i * rise, top, { bevel: 0.025 });
    }
    k.uvOff = [0, 0];

    // flank
    const X = s * ox, yaw = s > 0 ? PI / 2 : -PI / 2, dir = s > 0 ? -1 : 1;
    const L = (z) => (z - zA) * dir;
    k.tf(X, 0, zA, yaw, () => {
      const top = (z) => yAt(z) + lift;
      const holes = [], cuts = [];
      const bays = [[zA + 3.0, 1.4], [zA + 4.9, 1.6], [zA + 6.9, 1.6]].filter(([z, w]) => z + w / 2 < zB - 0.25);
      const cup = s > 0 ? bays.length - 1 : -1;
      bays.forEach(([z, w], i) => {
        const h = Math.min(yAt(z - w / 2) - 0.5, 3.0), y0 = i === cup ? 0 : 0.45;
        if (h - y0 < 1.0) return;
        const op = archN(w, h - y0, 'round', 0, 16), u = L(z);
        holes.push({ pts: shiftP(op, u, y0).map(([x, y]) => [x, y || -0.01]) });
        if (!y0) cuts.push([u - w / 2 - 0.18, u + w / 2 + 0.18]);
        k.tf(u, y0, 0, 0, () => {
          const hh = h - y0, d = i === cup ? 0.28 : 0.14;
          k.m('ent_marble', 0.85); k.reveal(op, 0, op, -d, { aoA: 0.85, aoB: 0.6, closed: !!y0 });
          if (i === cup) {
            const leaf = op.map(([x, y]) => [x * 0.98 + w * 0.49, Math.max(0.01, y * 0.99)]);
            k.tf(-w * 0.49, 0, -d + 0.06, 0, () => buildLeaf(k, leaf, { wood: 'oak_old', t: 0.06, straps: 2, dir: 1 }));
          } else {
            k.m('ent_marble_g'); k.occ(0.85); k.poly(op, -d); k.occ(1);
            k.m('ent_gilt'); rosette(k, 0, hh - w / 2, -d, w * 0.24, 10);
            k.m('ent_marble'); k.rb(0, -0.04, 0.03, w + 0.4, 0.08, 0.12, 0.02);
          }
          k.m('ent_marble'); k.archMould(op, PROF.archSimple(0.55), 0);
          k.slab([[-0.09, hh - 0.04], [0.09, hh - 0.04], [0.13, hh + 0.22], [-0.13, hh + 0.22]], 0, 0.11, { bevel: 0.02 });
        });
      });
      const ua = Math.min(L(zA), L(zB)), ub = Math.max(L(zA), L(zB)), zOf = (u) => zA + u * dir;
      const above = { pts: [[ua - 0.01, top(zOf(ua - 0.01))], [ub + 0.01, top(zOf(ub + 0.01))], [ub + 0.01, H + 2], [ua - 0.01, H + 2]] };
      k.m('ent_marble', 0.93);
      k.wall(ua, 0, ub, H + 1, [above, ...holes], { step: 1.0, pen: (x, y) => k.occ(lerp(0.7, 1, smoothstep(0, 1, y))) });
      k.m('marble_dark');
      let c = ua; for (const [p, q] of [...cuts, [ub, ub]]) { if (p > c + 0.05) k.course(c, p, 0, PROF.plinth(0.8), 0, { caps: true }); c = q; }
      k.m('ent_marble');
      const rake = [[ua, top(zOf(ua)) - 0.3, 0], [ub, top(zOf(ub)) - 0.3, 0]];
      k.sweep(PROF.cornice(0.72), rake, { ref: [0, 0, 1], inside: [0.15, -0.2] });
    });
    // stringer
    k.m('ent_marble');
    const tA = yAt(zA) + lift, tB = yAt(zB) + lift, xi = s * (hw - 0.02);
    k.face([xi, tA, zA], [X, tA, zA], [X, tB, zB], [xi, tB, zB], [0, 1, 0]);
    k.face([xi, tA - 0.5, zA], [xi, tB - 0.5, zB], [xi, tB, zB], [xi, tA, zA], [-s, 0, 0]);
    // between gallery front and top riser the gallery edge closes the side
    k.face([xi, tB - 0.5, zB], [xi, H - 0.5, z1], [xi, H, z1], [xi, H, zB], [-s, 0, 0]);
    k.face([xi, H, zB], [X, H, zB], [X, H, z1 + 0.01], [xi, H, z1 + 0.01], [0, 1, 0]);

    // newels
    const nxp = s * (bx + 0.1);
    pedestal(k, nxp, 0, nz, 0.8, 1.8, { boss: 'ent_gilt', inlay: 'ent_marble_g' });
    f.tf(nxp, 1.8, nz, 0, () => brazier(f, 1.2, 'ent_gilt'));
    flame(room, [nxp, 1.8 + 0.78, nz], { s: 1.7, wide: true, i: 32, r: 14, dir: [0, -1], off: 0.6, up: 1.4, embers: true, size: 0.7, vol: 0.3 });
    room.col(nxp, 0, nz, 1.0, 2.4, 1.0);

    const zm = lerp(zA, zB, 0.5), ym = yAt(zm) + lift;
    pedestal(k, s * bx, ym - 0.4, zm, 0.52, 1.65, { inlay: 'ent_marble_r' });
    k.m('ent_marble'); urn(k, s * bx, ym + 1.25, zm, 0.75);

    const tz = zB + 0.25;
    pedestal(k, s * bx, H, tz, 0.62, 1.4, { boss: 'ent_gilt' });
    k.m('ent_marble', 0.9); k.rb(s * bx, (tB + H) / 2 - 0.1, tz, 0.5, H - tB + 0.3, 0.7, 0.02);
    f.tf(s * bx, H + 1.4, tz, 0, () => brazier(f, 1.0, 'ent_gilt'));
    flame(room, [s * bx, H + 1.4 + 0.66, tz], { s: 1.45, wide: true, i: 24, r: 13, dir: [-s * 0.5, -1], off: 1.0, up: 1.6, embers: true, size: 0.7, vol: 0.3 });

    const bo = { h: 1.05, w: 0.34, pitch: 0.3, r: 0.085, seg: 10, skirt: 0.05 };
    const seg = (za, zb) => balustrade(k, [[s * bx, yAt(za) + lift, za], [s * bx, yAt(zb) + lift, zb]], bo);
    seg(zA - 0.05, zm - 0.25); seg(zm + 0.25, tz - 0.28);

    // colliders
    const segs = 6;
    for (let i = 0; i < segs; i++) {
      const za = lerp(zA - 0.2, zB, i / segs), zb = lerp(zA - 0.2, zB, (i + 1) / segs);
      room.colWall(s * bx, za, s * bx, zb, 0, yAt(zb) + 1.25, 0.44);
    }
    room.colWall(s * bx, zB, s * bx, z1 - 0.05, H - 1, H + 1.2, 0.44);
  }
  // ramp and landing
  const tag = 'halls:' + room.id;
  room.colliders.push(ctx.collision.addRamp(room.W(0, 0, z0), room.W(0, H, z1), hw * 2, { tag }));
  room.col(0, H - 0.5, (z1 + st.zEnd) / 2, hw * 2 + 0.4, 0.5, st.zEnd - z1 + 0.02);
  for (let z = z0; z < room.hz; z += 2) for (const x of [-3, 0, 3]) room.reserve(x, z + 1, 2);
  return { yAt, ox, bx, run, rise };
}

/** Marble paving for the landing and passage. */
function paving(k, x0, x1, z0, z1, y) {
  k.m('ent_checker', 0.9);
  k.gridXZ(x0, z0, x1, z1, y, 6, Math.max(2, Math.round((z1 - z0) / 1.2)), (x, z) => k.occ(lerp(0.7, 1, smoothstep(0, 1.2, Math.min(x - x0, x1 - x)))));
  k.occ(1);
}

export function buildPassage(room, st, live) {
  const k = room.k, f = room.f, { z1, H, hw, zEnd } = st, zw = room.hz;
  paving(k, -hw - 0.5, hw + 0.5, z1 - 0.1, zw, H);
  k.m('ent_marble_g'); k.rectXZ(-hw, zw - 0.35, hw, zw - 0.05, H + 0.004);
  // frame at the wall, +z pointing back into the room; passage runs toward -z
  const len = zEnd - zw;
  const A = passMouth(st), B = archN(hw * 2, PASS.h1, 'ell', 1.2, 32); // matches the keep's segmental opening
  const mix = (t) => A.map((p, i) => [lerp(p[0], B[i][0], t), lerp(p[1], B[i][1], t)]);
  k.tf(0, H, zw, PI, () => {
    paving(k, -hw - 1.2, hw + 1.2, -1.0, 0, 0);
    paving(k, -hw - 0.1, hw + 0.1, -len - 0.05, -1.0, 0);
    k.m('ent_stone', 0.95);
    const d0 = 1.3, d1 = len - 1.0;
    const secs = [[0.9, 0], [d0, 0], [d1, 1], [len + 0.04, 1]];
    for (let i = 0; i < secs.length - 1; i++) {
      const [da, ta] = secs[i], [db, tb] = secs[i + 1], m = Math.max(1, Math.ceil((db - da) / 1.0));
      for (let j = 0; j < m; j++) k.reveal(mix(lerp(ta, tb, j / m)), -lerp(da, db, j / m), mix(lerp(ta, tb, (j + 1) / m)), -lerp(da, db, (j + 1) / m), { aoA: 0.85, aoB: 0.85 });
    }
    k.m('ent_trim');
    for (const d of [d0, (d0 + d1) / 2, d1, len - 0.25]) {
      const t = clamp((d - d0) / (d1 - d0), 0, 1), O = mix(t), I = offset2(O, -0.16);
      k.reveal(O, -d + 0.22, I, -d + 0.16); k.reveal(I, -d + 0.16, I, -d - 0.16); k.reveal(I, -d - 0.16, O, -d - 0.22);
    }
    // collar hiding any mismatch with the keep's own opening
    k.m('ent_stone', 0.8);
    k.wall(-hw - 0.6, 0, hw + 0.6, 5.6, [{ pts: offset2(B, 0.0).map(([x, y]) => [x, y || -0.01]) }], { z: -len + 0.06 });
    k.tf(0, 0, -len + 0.04, PI, () => k.wall(-hw - 0.6, 0, hw + 0.6, 5.6, [{ pts: B.map(([x, y]) => [x, y || -0.01]) }]));
    k.m('ent_trim', 0.85); band(k, offset2(B, -0.06), offset2(B, 0.1), -len + 0.07, 1); band(k, offset2(B, -0.06), offset2(B, 0.1), -len + 0.03, -1);
    // dado
    const dl = (len - 1) / 2;
    for (const s of [-1, 1]) k.tf(s * hw, 0, -1 - dl, -s * PI / 2, () => {
      k.m('ent_marble', 0.9); k.gridXY(-dl, 0, dl, 1.2, 0.03, 4, 1);
      k.m('ent_marble_g'); k.course(-dl, dl, 1.2, PROF.string(0.8), 0.02);
    });
  });
  for (const s of [-1, 1]) {
    room.colWall(s * (hw + 0.2), zw, s * (hw + 0.2), zEnd, H, H + 6, 0.4);
    let p; f.tf(s * hw, H + 2.2, zw + 2.0, -s * PI / 2, () => { p = cresset(f, 0.9); });
    flame(room, [s * (hw - p[2]), H + 2.2 + p[1], zw + 2.0], { s: 1.2, interact: false });
  }
  // light kept at the threshold so that it belongs to this room's volume; a second one inside the passage
  room.light(0, H + 3.6, zw + 0.2, { i: 22, r: 11, color: [1, 0.55, 0.25], flicker: 0.08, size: 0.8, mode: 'torch' });
  if (!live) room.light(0, H + 3.0, zEnd - 1.2, { i: 18, r: 10, color: [1, 0.55, 0.25], flicker: 0.08, size: 0.8, mode: 'torch' });

  if (!live) { // stand-in vestibule for isolated viewing
    const x0 = -9, x1 = 9, za = zEnd, zb = zEnd + 8, hh = 5.4;
    k.m('flag', 0.9); k.gridXZ(x0, za, x1, zb, H, 6, 4);
    k.m('ent_ceil'); k.rectXZ(x0, za, x1, zb, H + hh, -1);
    k.m('ent_stone', 0.9);
    k.rectXY(x0, H, x1, H + hh, zb, -1); k.rectZY(za, H, zb, H + hh, x0, 1); k.rectZY(za, H, zb, H + hh, x1, -1);
    k.tf(0, H, za, 0, () => k.wall(x0, 0, x1, hh, [{ pts: B.map(([x, y]) => [x, y || -0.01]) }]));
    f.tf(0, H + 0.8, zb, PI, () => P.tapestry(f, 4.2, 3.8, 'art_tap_blue'));
    for (const s of [-1, 1]) {
      let p; f.tf(s * 3.6, H + 2.4, zb, PI, () => { p = cresset(f, 1); });
      flame(room, [s * 3.6, H + 2.4 + p[1], zb - p[2]], { s: 1.3, i: s > 0 ? 40 : 0, r: 14, dir: [0, -1], off: 1.5, interact: false });
    }
    room.col(0, H - 0.5, (za + zb) / 2, 18, 0.5, 8);
    room.colWall(x0, zb, x1, zb, H, H + hh); room.colWall(x0, za, x0, zb, H, H + hh); room.colWall(x1, za, x1, zb, H, H + hh);
    room.colWall(x0, za, -hw, za, H, H + hh); room.colWall(hw, za, x1, za, H, H + hh);
  }
}

/** Great recessed portal framing the head of the stair. */
export function buildPortal(room, st) {
  const k = room.k, { H, hw } = st, zw = room.hz;
  k.tf(0, H, zw, PI, () => {
    const orders = [[0, 0.34, -0.9, -0.62], [0.34, 0.68, -0.62, -0.32], [0.68, PORTAL_E, -0.32, 0]];
    orders.forEach(([e0, e1, za, zb], i) => {
      const A = passMouth(st, e0), B = passMouth(st, e1), s = springOf(A), hA = headOf(A), hB = headOf(B);
      k.m('ent_trim');
      k.reveal(A, za - 0.02, A, zb, { aoA: 0.75, aoB: 0.9 });
      if (i === 0) voussoirs(k, hA, e1 - e0, zb - 0.12, zb, { alt: 'ent_trim2', key: true, size: 0.4 });
      else {
        k.keep(() => { k.m('ent_trim', 0.75); k.occ(0.8); band(k, hA, hB, zb - 0.1); });
        if (i === 1) { chevron(k, hA, 0.05, 0.22, zb - 0.08, 0.045, 0.34); chevron(k, hA, 0.1, 0.2, zb - 0.04, 0.03, 0.34); }
        else { k.archMould(offset2(hA, 0.04), PROF.roll(2.2), zb - 0.12); billets(k, hA, 0.3, zb - 0.1, 0.05, 0.22); }
        k.reveal(hB, zb - 0.1, hB, zb);
      }
      for (const sg of [-1, 1]) {
        const x = sg * (hw + (e0 + e1) / 2), w = e1 - e0;
        k.m('ent_trim', 0.9);
        k.rb(x, s / 2, (za + zb) / 2 - 0.06, w, s, zb - za - 0.1, 0.02, 1, 'zy');
        k.m('ent_trim');
        k.rb(x, 0.25, (za + zb) / 2, w + 0.02, 0.5, zb - za + 0.04, 0.03, 1, 'zy');
        if (i > 0) shaft(k, x, 0.5, s - 0.08, zb - 0.1, 0.12, { shaftMat: i === 1 ? 'ent_marble_g' : 'ent_marble_r', rings: [0.5], seg: 12 });
        k.rb(x, s, (za + zb) / 2 + 0.03, w + 0.08, 0.16, zb - za + 0.1, 0.03, 1, 'z');
      }
    });
    const O = passMouth(st, PORTAL_E), hO = headOf(O), s = springOf(O);
    // close the recess behind the orders
    k.m('ent_stone2', 0.7);
    for (const sg of [-1, 1]) k.rectZY(-1.0, 0, 0.01, s + 0.5, sg * (hw + PORTAL_E + 0.02), -sg);
    k.reveal(offset2(hO, 0.02), 0.01, offset2(hO, 0.02), -1.0);
    k.wall(-hw - PORTAL_E - 0.1, 0, hw + PORTAL_E + 0.1, PASS.h0 + PORTAL_E + 0.1, [{ pts: passMouth(st, 0.02).map(([x, y]) => [x, y || -0.01]) }], { z: -0.95 });
    k.m('ent_trim');
    k.archMould(hO, PROF.arch(1.0), 0);
    for (const sg of [-1, 1]) { k.tf(sg * (hw + PORTAL_E + 0.3), s - 0.05, 0, 0, () => corbel(k, 0.6, 0.6, 0.3)); }
    // keystone cartouche
    k.slab([[-0.35, PASS.h0 + 0.5], [0.35, PASS.h0 + 0.5], [0.5, PASS.h0 + 1.7], [-0.5, PASS.h0 + 1.7]], 0, 0.3, { bevel: 0.05 });
    k.m('ent_gilt'); rosette(k, 0, PASS.h0 + 1.15, 0.3, 0.3, 10);
  });
  return H + PASS.h0 + 1.7;
}

/** Gallery wings either side of the landing, carried on deep stone brackets. */
export function buildGallery(room, st, G) {
  const k = room.k, { H, zg } = st, zw = room.hz, hx = room.hx;
  const T = 0.55, yU = H - T, dep = zw - zg;
  for (const s of [-1, 1]) {
    const xa = G.ox - 0.05, xb = hx;
    const x0 = Math.min(s * xa, s * xb), x1 = Math.max(s * xa, s * xb);
    k.m('flag', 0.85); k.gridXZ(x0, zg, x1, zw, H, 8, 3, (x, z) => k.occ(lerp(0.65, 1, smoothstep(0, 1, zw - z))));
    k.occ(1);
    k.m('ent_stone2', 0.7); k.occ(0.6); k.rectXZ(x0, zg, x1, zw, yU, -1); k.occ(1);
    room.col((x0 + x1) / 2, yU, (zg + zw) / 2, x1 - x0, T, dep);

    k.tf(0, 0, zg, PI, () => {
      const ua = Math.min(-s * xa, -s * xb), ub = Math.max(-s * xa, -s * xb);
      k.m('ent_trim', 0.95);
      k.course(ua, ub, yU, [[0, -0.1], [0, 0.02], [0.06, 0.08], [0.14, 0.08], [0.18, 0.04], [0.4, 0.04], [0.44, 0.12], [0.5, 0.16], [0.55, 0.14], [0.56, -0.05]], 0);
      k.m('ent_carved'); k.rectXY(ua, yU + 0.18, ub, yU + 0.4, 0.05);
      for (let u = ua + 0.3; u < ub - 0.2; u += 0.45) k.rb(u, yU - 0.06, -0.2, 0.2, 0.14, 0.3, 0.02, 1, 'Y');
    });
    // brackets
    for (const [bx, drop] of G.brackets[s < 0 ? 0 : 1]) {
      k.tf(s * bx, yU, zw, PI / 2, () => { // local +x -> world -z
        const L = dep - 0.15, curve = qbez([0, -drop], [L * 0.15, -0.25], [L, -0.12], 10);
        k.m('ent_trim', 0.92);
        k.slab([[0, 0.02], [L, 0.02], ...curve.slice().reverse()], -0.2, 0.2, { back: true, bevel: 0.03 });
        k.rb(0.12, -drop - 0.1, 0, 0.3, 0.3, 0.5, 0.04);
      });
    }
    // respond against the stair
    k.m('ent_stone2'); k.rb(s * (xa + 0.3), yU / 2, zg + 0.4, 0.6, yU, 0.7, 0.04, 1, 'yY');
    k.m('ent_trim'); k.rb(s * (xa + 0.3), 0.25, zg + 0.4, 0.75, 0.5, 0.85, 0.03, 1, 'y'); k.rb(s * (xa + 0.3), yU - 0.15, zg + 0.4, 0.8, 0.3, 0.9, 0.03);
    room.col(s * (xa + 0.3), 0, zg + 0.4, 0.7, yU, 0.8);

    const zb = zg + 0.22, stops = [G.bx, lerp(G.bx, hx - 0.3, 1 / 3), lerp(G.bx, hx - 0.3, 2 / 3), hx - 0.3];
    for (let i = 1; i < stops.length; i++) {
      const x = s * stops[i];
      pedestal(k, x, H, zb, 0.46, 1.25, { inlay: 'ent_marble_g' });
      k.m('ent_marble'); urn(k, x, H + 1.25, zb, 0.7);
      balustrade(k, [[s * (stops[i - 1] + (i === 1 ? 0.3 : 0.22)), H, zb], [s * (stops[i] - 0.22), H, zb]], { h: 1.05, w: 0.32, pitch: 0.32, r: 0.08, seg: 8 });
    }
    room.colWall(s * G.bx, zb, s * hx, zb, H, H + 1.2, 0.35);
  }
}
