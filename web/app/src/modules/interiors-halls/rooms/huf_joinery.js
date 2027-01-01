// Hufflepuff common room: curved built-in joinery.
import * as P from '../props.js';
import { arc2, bez } from '../kit.js';
import { lerp, clamp, PI, TAU, C, fab, pol, yawIn, arcSlab, cushion } from './huf_util.js';
import { RW } from './huf_shell.js';

/** Curved cushion following an arc. */
function arcCushion(k, a0, a1, r0, r1, y0, y1, o = {}) {
  const len = (a1 - a0) * ((r0 + r1) / 2), nu = Math.max(6, Math.round(len / 0.08)), nv = 14, seed = k.R() * 9;
  const rm = (r0 + r1) / 2, hr = (r1 - r0) / 2, ym = (y0 + y1) / 2, hy = (y1 - y0) / 2;
  const sp = (v, e) => Math.sign(v) * Math.pow(Math.abs(v), e);
  k.surf(nu, nv, (u, v) => {
    const uu = 0.5 - 0.5 * Math.cos(u * PI), d = Math.min(uu, 1 - uu) * len, end = d < 1e-6 ? 0.02 : Math.sqrt(Math.min(1, 0.3 + d / 0.08));
    const q = v * TAU, cr = sp(Math.cos(q), 0.5), cy = sp(Math.sin(q), 0.55);
    const tuft = o.tuft ? 1 - 0.12 * Math.pow(Math.abs(Math.cos((u * len) / o.tuft * PI)), 12) : 1;
    const wob = 1 + 0.02 * Math.sin(u * len * 7 + seed);
    let rr = rm + cr * hr * end * tuft * wob, y = ym + cy * hy * end * tuft;
    if (o.lean) rr += (y - y0) * o.lean;
    return pol(lerp(a0, a1, 0.5 - 0.5 * Math.cos(u * PI)), rr, y);
  }, { face: (p) => { const a = lerp(a0, a1, 0.5), c = pol(a, rm, ym); return [p[0] - c[0], p[1] - c[1], p[2] - c[2]]; }, uv: [len, 1.2], pen: (u, v) => k.occ(0.7 + 0.3 * Math.max(0, Math.sin(v * TAU) * 0.5 + 0.5)) });
}

/** Built-in window seat. */
export function banquette(room, k, a, width, o = {}) {
  const half = width / 2 / RW, a0 = a - half, a1 = a + half, r1 = RW - 0.04, r0 = RW - 0.68, y = 0.32;
  k.m('huf_wood2'); k.jitterUV();
  arcSlab(k, a0, a1, r0 + 0.05, r1, 0, y - 0.04);
  k.m('huf_wood'); arcSlab(k, a0 - 0.004, a1 + 0.004, r0, r1, y - 0.05, y, { c: 0.015 });
  const n = Math.max(2, Math.round(width / 0.75));
  for (let i = 0; i < n; i++) {
    const q = lerp(a0, a1, (i + 0.5) / n), p = pol(q, r0 + 0.05);
    k.tf(p[0], 0, p[2], yawIn(q), () => { k.m('huf_wood'); k.rb(0, 0.15, 0.005, (width / n) * 0.8, 0.17, 0.025, 0.01); k.m('huf_copper2'); k.ell(0, 0.15, 0.03, 0.02, 0.02, 0.015, 6); });
  }
  // end cheeks with scrolled tops
  for (const [q, s] of [[a0, 1], [a1, -1]]) {
    const p = pol(q, r1);
    k.tf(p[0], 0, p[2], yawIn(q), () => k.tf(s * 0.03, 0, 0, -PI / 2, () => {
      k.m('huf_wood');
      k.slab([[0, 0], [0.66, 0], [0.66, 0.5], ...bez([0.66, 0.5], [0.7, 0.72], [0.5, 0.66], [0.4, 0.64], 5).slice(1), ...bez([0.4, 0.64], [0.2, 0.62], [0.15, 0.95], [0, 1.0], 6).slice(1)], -0.03, 0.03, { back: true, bevel: 0.012 });
      k.m('huf_copper2'); k.ell(0.6, 0.58, 0, 0.03, 0.03, 0.04, 6);
    }));
  }
  const e = 0.07 / RW, m = n;
  for (let i = 0; i < m; i++) {
    const b0 = lerp(a0 + e, a1 - e, i / m), b1 = lerp(a0 + e, a1 - e, (i + 1) / m);
    fab(k, o.seat || C.mustard); k.jitterUV();
    arcCushion(k, b0, b1, r0 + 0.01, r1 - 0.02, y, y + 0.17);
    fab(k, o.back || o.seat || C.mustard, 0.95);
    arcCushion(k, b0 + 0.002, b1 - 0.002, r1 - 0.2, r1 - 0.03, y + 0.15, y + 0.66, { lean: 0.12 });
    const q = (b0 + b1) / 2, p = pol(q, r0 + 0.3);
    room.seat(p[0], 0, p[2], yawIn(q), 'sofa', 0.47);
  }
  (o.pillows || []).forEach((spec, i, arr) => {
    const f = arr.length === 1 ? 0.5 : [0.1, 0.9, 0.27, 0.72][i % 4], q = lerp(a0 + e, a1 - e, f), p = pol(q, r1 - 0.3 - (i > 1 ? 0.05 : 0));
    fab(k, spec); k.jitterUV();
    const s = i > 1 ? 0.36 : 0.44;
    k.tf(p[0], y + 0.15 + s * 0.45, p[2], [-0.3, yawIn(q) + (f < 0.5 ? 0.35 : -0.35), (f < 0.5 ? -1 : 1) * 0.12], () => cushion(k, s, s, 0.16, { pipe: ['huf_weave', C.black], button: i > 1 }));
  });
  k.uvOff = [0, 0];
  for (let i = 0; i < 3; i++) { const p = pol(lerp(a0, a1, i / 3), r0 + 0.3), q = pol(lerp(a0, a1, (i + 1) / 3), r0 + 0.3); room.colWall(p[0], p[2], q[0], q[2], 0, 0.6, 0.6); }
}

/** Bracket under a shelf at angle a. */
function bracket(k, a, y, d, h = d) {
  const p = pol(a, RW - 0.02);
  k.tf(p[0], y, p[2], yawIn(a), () => k.tf(0, 0, 0, -PI / 2, () => k.slab([[0, 0], [d, 0], [d, -0.03], ...bez([d, -0.03], [d * 0.4, -0.05], [d * 0.3, -h * 0.6], [0, -h], 6).slice(1)], -0.02, 0.02, { back: true, bevel: 0.006 })));
}

/** A single curved wall shelf; returns a placer. */
export function shelf(k, a0, a1, y, d = 0.28, o = {}) {
  k.m(o.mat || 'huf_wood'); k.jitterUV();
  arcSlab(k, a0, a1, RW - d, RW + 0.02, y - 0.04, y, { c: 0.012 });
  if (o.rail !== false) { k.m('huf_copper2'); const pts = []; const n = Math.max(4, Math.round(((a1 - a0) * RW) / 0.2)); for (let i = 0; i <= n; i++) pts.push(pol(lerp(a0, a1, i / n), RW - d + 0.015, y + 0.05)); k.pipe(pts, 0.006, 4); for (let i = 0; i <= n; i += Math.max(1, Math.round(n / 5))) k.rod([pts[i][0], y, pts[i][2]], pts[i], 0.006, 4); }
  k.m('huf_wood2');
  const nb = Math.max(2, Math.round(((a1 - a0) * RW) / 1.1) + 1);
  if (o.brackets !== false) for (let i = 0; i < nb; i++) bracket(k, lerp(a0, a1, (i + 0.5) / nb), y - 0.04, d * 0.85, Math.min(0.25, d * 0.8));
  k.uvOff = [0, 0];
  return (f, inset = 0.5) => { const q = lerp(a0, a1, f), p = pol(q, RW - d * inset, y); return { x: p[0], y, z: p[2], a: q, yaw: yawIn(q) }; };
}

/** Curved low cupboard. Returns top height. */
export function lowCupboard(k, room, a0, a1, h = 0.85, d = 0.45) {
  const r0 = RW - d;
  k.m('huf_wood2'); k.jitterUV();
  arcSlab(k, a0, a1, r0 + 0.03, RW, 0.08, h - 0.04);
  k.m('huf_dark'); arcSlab(k, a0 + 0.003, a1 - 0.003, r0 + 0.07, RW, 0, 0.08);
  k.m('huf_wood'); arcSlab(k, a0 - 0.004, a1 + 0.004, r0 - 0.02, RW, h - 0.045, h, { c: 0.015 });
  const len = (a1 - a0) * r0, n = Math.max(1, Math.round(len / 0.55)), w = len / n;
  for (let i = 0; i < n; i++) {
    const q = lerp(a0, a1, (i + 0.5) / n), p = pol(q, r0 + 0.03);
    k.tf(p[0], 0, p[2], yawIn(q), () => {
      k.m('huf_wood', 0.9 + k.R() * 0.1); k.jitterUV();
      const dh = h - 0.2, hw = w / 2 - 0.03;
      k.rb(0, 0.12 + dh / 2, 0.01, hw * 2, dh, 0.025, 0.008);
      k.m('huf_wood2');
      const iw = hw - 0.07, out = [[-iw, 0.2], ...arc2(0, 0.12 + dh - 0.08 - iw, iw, PI, 0, 8), [iw, 0.2]];
      k.slab(out, 0.02, 0.035, { bevel: 0.01 });
      k.m('huf_copper2'); k.ball((i % 2 ? -1 : 1) * (hw - 0.04), 0.12 + dh * 0.6, 0.04, 0.018, 1, 6);
    });
  }
  k.uvOff = [0, 0];
  const m = Math.max(1, Math.round(len / 1.2));
  for (let i = 0; i < m; i++) { const p = pol(lerp(a0, a1, i / m), RW - d / 2), q = pol(lerp(a0, a1, (i + 1) / m), RW - d / 2); room.colWall(p[0], p[2], q[0], q[2], 0, h, d); }
  return (f, inset = 0.5) => { const q = lerp(a0, a1, f), p = pol(q, RW - d * inset, h); return { x: p[0], y: h, z: p[2], a: q, yaw: yawIn(q) }; };
}

/** Arched curved shelving unit filling a bay. fill(kind, placer, i, len, clearance) */
export function archedUnit(room, k, L, b, o = {}) {
  const width = o.w || b.w - 0.9, half = width / 2 / RW, a0 = b.a - half, a1 = b.a + half, d = o.d || 0.34;
  const baseH = o.baseH ?? 0.8;
  const topAt = (q) => { const u = clamp((q - b.a) / half, -1, 1), mh = o.maxH || 2.8, rise = o.rise ?? 0.55; return Math.min(mh - rise + rise * Math.sqrt(Math.max(0, 1 - u * u * 0.98)), L.ceil(RW - d, q) - 0.28); };
  const counter = lowCupboard(k, room, a0, a1, baseH, d + 0.1);
  // back boards
  const N = 24;
  k.m('huf_boards', 0.6);
  for (let i = 0; i < N; i++) {
    const q0 = lerp(a0, a1, i / N), q1 = lerp(a0, a1, (i + 1) / N), r = RW - 0.02;
    k.occ(0.7); k.face(pol(q0, r, baseH), pol(q1, r, baseH), pol(q1, r, topAt(q1)), pol(q0, r, topAt(q0)), [-Math.cos(q0), 0, -Math.sin(q0)], [[q0 * r, baseH], [q1 * r, baseH], [q1 * r, topAt(q1)], [q0 * r, topAt(q0)]]);
  }
  k.pen();
  // crown following the arch
  k.m('huf_wood');
  const crown = []; for (let i = 0; i <= N; i++) { const q = lerp(a0 - 0.004, a1 + 0.004, i / N); crown.push(pol(q, RW, topAt(q))); }
  k.sweep([[-0.02, -0.02], [d + 0.02, -0.02], [d + 0.06, 0.03], [d + 0.07, 0.08], [d + 0.04, 0.1], [-0.02, 0.1]], crown, { ref: [0, 1, 0], inside: [0.1, 0.04], caps: true, closed: true, crease: 50 });
  // uprights
  const nb = o.bays || 3;
  for (let i = 0; i <= nb; i++) {
    const q = lerp(a0, a1, i / nb), p = pol(q, RW - d / 2), h = topAt(q) - baseH;
    k.tf(p[0], baseH, p[2], yawIn(q), () => { k.m('huf_wood2'); k.rb(0, h / 2, 0, 0.05, h, d, 0.01); k.m('huf_wood'); k.rb(0, h / 2, d / 2, 0.07, h, 0.03, 0.012); });
  }
  const pitch = o.pitch || 0.4, slots = [];
  for (let i = 0; i < nb; i++) {
    const q0 = lerp(a0, a1, i / nb) + 0.03 / RW, q1 = lerp(a0, a1, (i + 1) / nb) - 0.03 / RW, lim = Math.min(topAt(q0), topAt(q1));
    for (let y = baseH, j = 0; y + pitch * 0.85 < lim; y += pitch, j++) {
      if (j) { k.m('huf_wood'); arcSlab(k, q0, q1, RW - d + 0.01, RW, y - 0.03, y, { caps: false, c: 0.008 }); }
      const last = y + pitch * 1.85 >= lim;
      slots.push({ q0, q1, y, j, i, d, last, clear: (last ? lim - y : pitch) - 0.03, len: (q1 - q0) * (RW - d / 2) });
    }
  }
  return { slots, counter, a0, a1, topAt };
}

/** Fill a slot with books, in short straight runs. */
export function bookSlot(k, s, o = {}) {
  const n = Math.max(1, Math.round(s.len / 0.5));
  for (let i = 0; i < n; i++) {
    const q = lerp(s.q0, s.q1, (i + 0.5) / n), p = pol(q, RW - s.d + 0.05), w = s.len / n;
    k.tf(p[0], s.y, p[2], yawIn(q), () => { k.keep(() => { k.aoK = 0.85; P.bookRow(k, -w / 2, w / 2, 0, 0, { h: Math.min(0.3, s.clear - 0.04), d: 0.22, gaps: o.gaps ?? 0.08 }); }); });
  }
}

/** Notice board on the wall. */
export function noticeBoard(k, w = 1.5, h = 1.0) {
  k.m('huf_wood'); k.rb(0, 0, 0.03, w + 0.14, h + 0.14, 0.06, 0.02);
  k.m('art_notices'); const c = (1 - h / w) / 2;
  const a = k.vertex(-w / 2, -h / 2, 0.062, 0, 0, 1, 0, c); k.vertex(w / 2, -h / 2, 0.062, 0, 0, 1, 1, c); k.vertex(w / 2, h / 2, 0.062, 0, 0, 1, 1, 1 - c); k.vertex(-w / 2, h / 2, 0.062, 0, 0, 1, 0, 1 - c); k.q(a, a + 1, a + 2, a + 3);
  k.m('huf_wood2');
  k.mould([[0, -h / 2], [-w / 2, -h / 2], [-w / 2, h / 2], [w / 2, h / 2], [w / 2, -h / 2]], [[0, 0.06], [0.01, 0.09], [0.05, 0.1], [0.08, 0.07], [0.08, 0]], 0, { loop: true, inside: [0.04, 0] });
}

/** Bowed board: plan outline with a curved front, following the wall. */
function bowBoard(k, a, hw, y, depthAt, th = 0.04, n = 18) {
  const rIn = (u) => RW - 0.02 - depthAt(u), A = (u) => lerp(a - hw, a + hw, u);
  for (const [yy, s] of [[y, 1], [y - th, -1]]) k.surf(n, 1, (u, v) => pol(A(u), lerp(rIn(u), RW, v), yy), { face: [0, s, 0], uv: (u, v) => [v * 0.4, u * 3] });
  const edge = []; for (let i = 0; i <= n; i++) edge.push(pol(A(i / n), rIn(i / n), y - th / 2));
  k.sweep([[-0.01, -th / 2], [0.008, -th / 2 + 0.008], [0.012, 0], [0.008, th / 2 - 0.008], [-0.01, th / 2]], edge, { ref: [0, 1, 0], inside: [-0.05, 0], crease: 70 });
  for (const u of [0, 1]) { const q = A(u), sg = u ? 1 : -1; k.face(pol(q, rIn(u), y), pol(q, RW, y), pol(q, RW, y - th), pol(q, rIn(u), y - th), [-Math.sin(q) * sg, 0, Math.cos(q) * sg]); }
  return edge;
}

/** Open curved shelving: bowed boards in a bentwood arch, following the wall. */
export function bowShelves(room, k, a, width, o = {}) {
  const half = width / 2 / RW, levels = o.levels || [0.5, 1.0, 1.5, 2.0, 2.45], out = [], H = o.H || 3.0, spring = o.spring || 1.7;
  // half width of the arch at height y
  const span = (y) => (y < spring ? 1 : Math.sqrt(Math.max(0, 1 - ((y - spring) / (H - spring)) ** 2)));
  const depthAt = (u, dmax) => 0.2 + (dmax - 0.2) * Math.pow(Math.sin(clamp(u, 0, 1) * PI), 0.6);
  // arched back of dark boards
  k.m('huf_boards', 0.55);
  const N = 20, topAt = (s) => spring + (H - spring) * Math.sqrt(Math.max(0, 1 - s * s));
  for (let i = 0; i < N; i++) {
    const s0 = -1 + (2 * i) / N, s1 = -1 + (2 * (i + 1)) / N, q0 = a + s0 * half, q1 = a + s1 * half, r = RW - 0.04;
    k.occ(0.75); k.face(pol(q0, r, 0), pol(q1, r, 0), pol(q1, r, topAt(s1)), pol(q0, r, topAt(s0)), [-Math.cos(q0), 0, -Math.sin(q0)], [[q0 * r, 0], [q1 * r, 0], [q1 * r, topAt(s1)], [q0 * r, topAt(s0)]]);
  }
  k.pen();
  // bentwood frame
  const fr = [];
  const F = (s, y) => pol(a + s * half, RW - 0.12, y);
  fr.push(F(-1, 0), F(-1, spring * 0.5));
  for (let i = 0; i <= 24; i++) { const t = PI - (i / 24) * PI; fr.push(F(Math.cos(t), spring + (H - spring) * Math.sin(t))); }
  fr.push(F(1, spring * 0.5), F(1, 0));
  k.m('huf_wood');
  const nrm = [-Math.cos(a), 0, -Math.sin(a)];
  k.sweep([[-0.04, -0.12], [-0.04, 0.1], [-0.025, 0.12], [0.025, 0.12], [0.04, 0.1], [0.04, -0.12]], fr, { ref: nrm, inside: [0, 0], crease: 60 });
  levels.forEach((y, j) => {
    const hw = half * span(y) * 0.99, dmax = (o.d || 0.42) - j * 0.02, D = (u) => depthAt(u, dmax);
    k.m('huf_wood'); k.jitterUV();
    const edge = bowBoard(k, a, hw, y, D);
    k.m('huf_copper2', 0.9);
    const rail = edge.slice(1, -1).map((p) => [p[0] * 1.002, y + 0.045, p[2] * 1.002]); k.pipe(rail, 0.005, 4);
    for (let i = 0; i < rail.length; i += 5) k.rod([rail[i][0], y, rail[i][2]], rail[i], 0.005, 4);
    out.push({ y, j, len: hw * 2 * RW, at: (u, f = 0.5) => { const q = lerp(a - hw, a + hw, u), p = pol(q, RW - 0.04 - (D(u) - 0.02) * f, y); return { x: p[0], y, z: p[2], yaw: yawIn(q) }; } });
  });
  k.uvOff = [0, 0];
  // one turned centre post
  const p = pol(a, RW - 0.3);
  k.m('huf_wood2');
  let y0 = 0;
  for (const y of levels) { k.turn(p[0], y0, p[2], 0.03, y - y0 - 0.04, [[1, 0], [1.3, 0.08], [0.8, 0.2], [1.2, 0.5], [0.8, 0.8], [1.3, 0.92], [1, 1]], 8); y0 = y; }
  const e0 = pol(a - half, RW - 0.2), e1 = pol(a + half, RW - 0.2); room.colWall(e0[0], e0[2], e1[0], e1[2], 0, 2, 0.45);
  return out;
}

/** Tiered curved plant theatre on turned legs with shaped cheeks. */
export function plantTheatre(room, k, a, width, tiers = [[0.4, 1.0], [0.75, 0.68], [1.08, 0.36]]) {
  const out = [];
  tiers.forEach(([y, d], j) => {
    const hw = (width / 2 - j * 0.12) / RW, D = (u) => d * (0.72 + 0.28 * Math.pow(Math.sin(clamp(u, 0, 1) * PI), 0.7));
    k.m('huf_wood'); k.jitterUV();
    const edge = bowBoard(k, a, hw, y, D, 0.045);
    k.m('huf_wood2');
    k.sweep([[-0.06, -0.1], [-0.03, -0.1], [-0.03, -0.02], [-0.06, -0.02]], edge, { ref: [0, 1, 0], inside: [-0.045, -0.06], closed: true, caps: true });
    k.m('huf_wood');
    for (const u of [0.06, 0.35, 0.65, 0.94]) {
      const p = pol(lerp(a - hw, a + hw, u), RW - 0.02 - D(u) + 0.08), y0 = j ? tiers[j - 1][0] : 0;
      k.turn(p[0], y0, p[2], 0.035, y - y0 - 0.04, [[0.7, 0], [1, 0.1], [0.8, 0.25], [1.3, 0.5], [0.8, 0.8], [1.2, 0.92], [1.1, 1]], 8);
    }
    out.push({ y, j, len: hw * 2 * RW, at: (u, f = 0) => { const q = lerp(a - hw, a + hw, u), p = pol(q, RW - 0.02 - D(u) + 0.16 + f, y); return { x: p[0], y, z: p[2], yaw: yawIn(q) }; } });
  });
  k.uvOff = [0, 0];
  const hw = width / 2 / RW, p = pol(a - hw, RW - 0.5), q = pol(a + hw, RW - 0.5); room.colWall(p[0], p[2], q[0], q[2], 0, 1, 0.9);
  return out;
}

