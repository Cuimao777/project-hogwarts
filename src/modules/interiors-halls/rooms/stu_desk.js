// The hero writing desk: quill, inkwell, parchment and candle built for a 10 cm close-up.
// Desk space: origin on the desktop at the study_desk anchor, +z away from the writer, -x to the writer's right.
import { Kit, PROF, TURN, spline, qbez, foil, m4, v3, lerp, clamp, saturate, smoothstep, PI, TAU, rng, noise2, hexLin } from '../kit.js';
import * as P from '../props.js';
import * as S from './stu_props.js';
import { createDeskArt, ATLAS, MAXOCC } from './stu_art.js';

const sm = (pts, n = 4) => spline(pts, n).map(([r, y]) => [Math.max(0, r), y]);

// ------------------------------------------------------------------ desk carcass (stock materials)
export const TOP = { x0: -0.68, x1: 0.92, z0: -0.38, z1: 0.46 };

function carcass(k, H) {
  const { x0, x1, z0, z1 } = TOP, w = x1 - x0, d = z1 - z0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
  const wood = 'stu_walnut';
  k.m(wood); k.jitterUV();
  // moulded edge; the flat top itself is drawn by the hero batch
  k.tf(cx, H - 0.045, cz, 0, () => S.mouldSlab(k, S.rrect(w, d, 0.03, 5), [[-0.035, 0], [-0.03, 0.008], [-0.012, 0.012], [-0.002, 0.02], [0, 0.028], [-0.002, 0.036], [-0.008, 0.042], [-0.016, 0.045]], { top: false, bottom: true }));
  k.rb(cx, H - 0.055, cz, w - 0.1, 0.022, d - 0.1, 0.006);
  // pedestals
  const pw = 0.44, pd = d - 0.12, ph = H - 0.065;
  for (const s of [-1, 1]) {
    const px = cx + s * (w / 2 - pw / 2 - 0.06);
    k.m(wood, 0.92); k.jitterUV();
    k.rb(px, 0.1 + (ph - 0.1) / 2, cz, pw, ph - 0.1, pd, 0.01);
    k.rb(px, 0.07, cz, pw + 0.03, 0.07, pd + 0.03, 0.012);
    for (const a of [-1, 1]) for (const b of [-1, 1]) k.lathe2(px + a * (pw / 2 - 0.05), 0, cz + b * (pd / 2 - 0.05), [[0.03, 0], [0.045, 0.015], [0.045, 0.03], [0.035, 0.04]], { seg: 10, crease: 70 });
    // drawers face the writer (-z)
    k.tf(px, 0, cz - pd / 2, PI, () => {
      const rows = [[0.12, 0.34], [0.35, 0.53], [0.54, ph - 0.015]];
      for (const [a, b] of rows) {
        k.m(wood); k.jitterUV();
        k.rb(0, (a + b) / 2, 0.008, pw - 0.05, b - a - 0.008, 0.022, 0.006);
        S.panel(k, 0, (a + b) / 2, pw - 0.11, b - a - 0.06, 0.019, 0.008);
        k.m('brass');
        for (const e of [-1, 1]) { k.tf(e * 0.1, (a + b) / 2, 0.027, [PI / 2, 0, 0], () => k.lathe2(0, 0, 0, [[0.014, 0], [0.012, 0.004], [0.005, 0.008], [0.011, 0.016], [0.008, 0.022], [0, 0.023]], { seg: 10, crease: 60 })); }
      }
    });
    // panelled outer side and back
    k.m(wood);
    k.tf(px + s * pw / 2, 0, cz, s * PI / 2, () => { for (const e of [-1, 1]) S.panel(k, e * pd * 0.23, 0.1 + (ph - 0.1) / 2, pd * 0.38, ph - 0.24, 0.001, 0.012); });
    k.tf(px, 0, cz + pd / 2, 0, () => S.panel(k, 0, 0.1 + (ph - 0.1) / 2, pw - 0.1, ph - 0.24, 0.001, 0.012));
    // fluted pilaster strips on the front corners
    for (const e of [-1, 1]) k.cyl(px + e * (pw / 2 - 0.008), 0.11, cz - pd / 2 + 0.004, 0.014, 0.014, ph - 0.12, 8, 0);
  }
  const kw = w - 0.12 - pw * 2;
  k.m(wood);
  k.rb(cx, ph - 0.05, cz, kw, 0.1, pd - 0.02, 0.006);
  k.tf(cx, ph - 0.05, cz - pd / 2 + 0.01, PI, () => { k.rb(0, 0, 0.006, kw - 0.06, 0.08, 0.016, 0.005); k.m('brass'); k.rb(0, 0, 0.016, 0.025, 0.035, 0.006, 0.002); for (const e of [-1, 1]) k.ball(e * 0.2, 0, 0.025, 0.011, 1, 8); });
  k.m(wood, 0.85);
  k.rb(cx, 0.42, cz + pd / 2 - 0.04, kw, 0.5, 0.025, 0.006);
  k.tf(cx, 0, cz + pd / 2 - 0.027, 0, () => S.panel(k, 0, 0.42, kw - 0.12, 0.38, 0, 0.012));
  k.uvOff = [0, 0];
}

/** Writing chair with a curved, low-ish back. Front +z. */
export function deskChair(k) {
  const wood = 'stu_walnut';
  k.m(wood); k.jitterUV();
  const leg = sm([[0.55, 0], [0.8, 0.05], [0.6, 0.12], [0.75, 0.5], [1.1, 0.72], [0.7, 0.86], [1, 0.92], [0.9, 1]], 2);
  for (const s of [-1, 1]) {
    k.turn(s * 0.21, 0, 0.19, 0.026, 0.42, leg, 10);
    k.sweep(PROF.rect(0.04, 0.045, 0.25), spline([[s * 0.2, 0, -0.25], [s * 0.2, 0.25, -0.2], [s * 0.2, 0.45, -0.2], [s * 0.21, 0.75, -0.25], [s * 0.22, 0.98, -0.3]], 4), { closed: true, caps: true, ref: [1, 0, 0] });
    k.sweep(PROF.rect(0.022, 0.03, 0.3), [[s * 0.21, 0.16, 0.19], [s * 0.2, 0.16, -0.21]], { closed: true });
    // arm
    k.turn(s * 0.225, 0.44, 0.14, 0.016, 0.2, TURN.baluster, 8);
    k.sweep(PROF.rect(0.05, 0.025, 0.35), spline([[s * 0.21, 0.66, -0.23], [s * 0.25, 0.65, -0.05], [s * 0.235, 0.645, 0.12], [s * 0.225, 0.63, 0.19]], 4), { closed: true, caps: true, crease: 70 });
  }
  k.bar([-0.2, 0.2, 0], [0.2, 0.2, 0], 0.025, 0.025);
  k.tf(0, 0.4, 0, 0, () => S.mouldSlab(k, S.rrect(0.5, 0.46, 0.06, 4), [[-0.01, 0], [0, 0.01], [0, 0.035], [-0.01, 0.045]], { bottom: true }));
  // crest rail and splat
  const arc = (y, z, sag = 0.05) => Array.from({ length: 11 }, (_, i) => { const t = i / 5 - 1; return [t * 0.23, y + 0.03 * (1 - t * t), z - sag * (1 - t * t)]; });
  k.sweep(PROF.rect(0.025, 0.09, 0.3), arc(0.93, -0.29), { closed: true, caps: true, crease: 70 });
  k.sweep(PROF.rect(0.022, 0.035, 0.3), arc(0.56, -0.215, 0.03), { closed: true, caps: true });
  for (let i = -2; i <= 2; i++) { const t = i / 3, x = t * 0.23; k.sweep(PROF.rect(i ? 0.025 : 0.08, 0.014, 0.3), [[x, 0.56, -0.215 - 0.03 * (1 - t * t)], [x, 0.93, -0.29 - 0.05 * (1 - t * t)]], { closed: true, ref: [0, 0, 1] }); }
  k.m('stu_leather');
  k.soft(0, 0.465, 0.01, 0.45, 0.06, 0.42, 0.028, 0.015);
  k.uvOff = [0, 0];
}

// ------------------------------------------------------------------ hero geometry
function heroTop(k, M) {
  const { x0, x1, z0, z1 } = TOP, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
  k.m(M.wood);
  const o = S.rrect(x1 - x0 - 0.032, z1 - z0 - 0.032, 0.014, 5).map(([x, z]) => [x + cx, z + cz]);
  k.polyXZ(o, 0, 1);
}

/**
 * A sheet of parchment. Lies in XZ centred at origin; text up = +z, text right = -x.
 * o.lift(u,v,x,y) -> height or displaced point. Returns the position function in sheet space.
 */
function sheet(k, M, key, w, h, o = {}) {
  const A = ATLAS[key], R = rng(o.seed || key), seed = R() * 50;
  const nu = o.nu || 48, nv = o.nv || 64, deckle = o.deckle ?? 0.004, th = o.th ?? 0.0005;
  const lift = o.lift || (() => 0);
  // deckled boundary: inward displacement along each edge
  const edgeN = (t, e) => {
    const a = noise2(t * 9 + e * 7.1, seed, 1) * 0.5 + 0.5, b = noise2(t * 45 + e * 3.3, seed, 2) * 0.5 + 0.5, c = noise2(t * 160 + e, seed, 3) * 0.5 + 0.5;
    let dd = deckle * (a * 0.7 + b * 0.5 + c * 0.6);
    for (const n of o.nicks || []) if (n[0] === e) dd += n[2] * Math.max(0, 1 - Math.abs(t - n[1]) / n[3]);
    return dd;
  };
  const corner = o.corner ?? 0.006;
  // map grid (u right, v up) -> sheet plane coords (sx right, sy up)
  const map = (u, v) => {
    let x = (u - 0.5) * w, y = (v - 0.5) * h;
    // distribute edge displacement to the outer band only
    const wl = 1 - smoothstep(0, 0.06, u), wr = 1 - smoothstep(0, 0.06, 1 - u), wb = 1 - smoothstep(0, 0.05, v), wt = 1 - smoothstep(0, 0.05, 1 - v);
    if (wl > 0) x += edgeN(v * h * 3, 0) * wl; if (wr > 0) x -= edgeN(v * h * 3, 1) * wr;
    if (wb > 0) y += edgeN(u * w * 3, 2) * wb; if (wt > 0) y -= edgeN(u * w * 3, 3) * wt;
    // worn corners
    const cu = Math.min(u, 1 - u) * w, cv = Math.min(v, 1 - v) * h;
    if (cu + cv < corner * 1.6) { const push = (corner * 1.6 - cu - cv) * 0.45; x -= Math.sign(x) * push; y -= Math.sign(y) * push; }
    return [x, y];
  };
  // nonuniform grid, denser at borders
  const warp = (t) => { const s = t * 2 - 1; return 0.5 + 0.5 * Math.sign(s) * (1 - Math.pow(1 - Math.abs(s), 1.6)); };
  const base = o.base ?? 0.0006;
  const pos = (u, v) => { const [x, y] = map(u, v); const r = lift(x / w + 0.5, y / h + 0.5, x, y); return Array.isArray(r) ? [-r[0], base + r[1], r[2]] : [-x, base + r, y]; };
  const W1 = nu + 1, pts = [], uvs = [];
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
    const [x, y] = map(warp(i / nu), warp(j / nv)), r = lift(x / w + 0.5, y / h + 0.5, x, y);
    pts.push(Array.isArray(r) ? [-r[0], base + r[1], r[2]] : [-x, base + r, y]); uvs.push([x, y]);
  }
  const at = (i, j) => pts[clamp(j, 0, nv) * W1 + clamp(i, 0, nu)];
  const nrm = [];
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
    const du = v3.sub(at(i + 1, j), at(i - 1, j)), dv = v3.sub(at(i, j + 1), at(i, j - 1));
    nrm.push(v3.norm(v3.cross(du, dv))); // du = -x, dv = +z => du x dv = +y
  }
  k.m(o.mat || M.paper[A.layer], o.tint || 1);
  const ew = o.edgeW || 0.03;
  for (const side of [1, -1]) {
    if (side < 0 && o.single) break;
    const b0 = k.vcount;
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const q = j * W1 + i, p = pts[q], n = nrm[q], [x, y] = uvs[q];
      const u = x / w + 0.5, v = y / h + 0.5;
      const e = Math.min(u * w, (1 - u) * w, v * h, (1 - v) * h);
      k.extra(o.ao ? o.ao(u, v, p) : 1, 0, 1 - smoothstep(0, ew, e), side < 0 ? 1 : 0);
      k.user(x + (o.seedOff || 0), y);
      const off = side < 0 ? -th : 0;
      k.vertex(p[0] + n[0] * off, p[1] + n[1] * off, p[2] + n[2] * off, n[0] * side, n[1] * side, n[2] * side, lerp(A.r[0], A.r[2], u), lerp(A.r[3], A.r[1], v));
    }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = b0 + j * W1 + i; if (side > 0) k.quadIdx(a, a + 1, a + W1 + 1, a + W1); else k.quadIdx(a, a + W1, a + W1 + 1, a + 1); }
  }
  // rim
  if (!o.single) {
    const loop = [];
    for (let i = 0; i < nu; i++) loop.push(i); for (let j = 0; j < nv; j++) loop.push(j * W1 + nu);
    for (let i = nu; i > 0; i--) loop.push(nv * W1 + i); for (let j = nv; j > 0; j--) loop.push(j * W1);
    k.extra(0.9, 0, 1, 1);
    const b0 = k.vcount;
    for (let i = 0; i <= loop.length; i++) {
      const q = loop[i % loop.length], p = pts[q], n = nrm[q], t = v3.sub(pts[loop[(i + 1) % loop.length]], pts[loop[(i - 1 + loop.length) % loop.length]]);
      const on = v3.norm(v3.cross(t, n));
      k.vertex(p[0], p[1], p[2], on[0], on[1], on[2], A.r[0], A.r[1]);
      k.vertex(p[0] - n[0] * th, p[1] - n[1] * th, p[2] - n[2] * th, on[0], on[1], on[2], A.r[0], A.r[1]);
    }
    for (let i = 0; i < loop.length; i++) k.q(b0 + i * 2, b0 + i * 2 + 1, b0 + i * 2 + 3, b0 + i * 2 + 2);
  }
  k.pen();
  return pos;
}

/** Curl helper: beyond distance s0 along a direction, roll the sheet around a cylinder of radius r. */
function curl(x, y, dirx, diry, s0, r, tight = 0) {
  const s = x * dirx + y * diry - s0;
  if (s <= 0) return [x, 0, y];
  // integrate with shrinking radius
  let a = 0, ds = 0, up = 0; const n = 8, st = s / n;
  for (let i = 0; i < n; i++) { const rr = r * (1 - tight * Math.min(1, (i * st) / (r * 4))); a += st / rr; ds += Math.cos(a) * st; up += Math.sin(a) * st; }
  const back = s - ds;
  return [x - dirx * back, up, y - diry * back];
}

// ---- inkwell
function inkwell(k, M) {
  const seg = 64;
  k.m(M.brass);
  // foot
  k.lathe2(0, 0, 0, [[0, 0.002], [0.03, 0.0], [0.0345, 0.0], [0.036, 0.0015], [0.036, 0.004], [0.0345, 0.0055], [0.031, 0.006], [0.0305, 0.008], [0.027, 0.0095], [0.0258, 0.0105]], { seg: 96, fixed: true, crease: 50, pen: (i) => { const cav = i >= 6 ? 1 : 0; k.extra(1 - cav * 0.3, 0, i >= 3 && i <= 5 ? 0.8 : 0.1, cav * 0.6); } });
  // gadrooned belly, built as a surface so the lobes carry true normals
  const belly = sm([[0.026, 0.010], [0.027, 0.013], [0.032, 0.019], [0.0345, 0.026], [0.0335, 0.033], [0.029, 0.039], [0.022, 0.043], [0.0185, 0.045]], 4);
  const lobe = (a, y) => { const g = smoothstep(0.010, 0.015, y) * (1 - smoothstep(0.027, 0.0325, y)); const c = Math.pow(Math.abs(Math.cos(a * 10 + (y - 0.02) * 25)), 0.6); return [g, c]; };
  k.surf(120, belly.length - 1, (u, v, i, j) => { const a = u * TAU, [r, y] = belly[j], [g, c] = lobe(a, y), rr = r * (1 + g * 0.075 * (c - 0.65)); return [Math.cos(a) * rr, y, Math.sin(a) * rr]; },
    { wrap: true, face: (q) => [q[0], 0, q[2]], uv: [0.2, 0.045], pen: (u, v, q) => { const [g, c] = lobe(u * TAU, q[1]); const cav = g * (1 - c) + (q[1] < 0.012 || q[1] > 0.043 ? 0.6 : 0); k.extra(1 - 0.45 * saturate(cav), 0, 0.1 + 0.5 * g * c * c, 0.8 * saturate(cav)); } });
  // neck and lip
  const neck = [[0.0185, 0.0448], [0.0185, 0.0465], [0.0205, 0.047], [0.021, 0.0485], [0.0205, 0.05], [0.018, 0.0505], [0.0175, 0.054], [0.0195, 0.0555], [0.0215, 0.0575], [0.0218, 0.059], [0.0205, 0.0598], [0.0175, 0.0592], [0.0162, 0.057], [0.0158, 0.05], [0.0158, 0.04]];
  k.lathe2(0, 0, 0, neck, { seg: 96, fixed: true, crease: 50, pen: (i) => { const cav = i <= 1 || i === 5 || i === 6 ? 1 : 0; k.extra(i > 11 ? 0.5 : 1 - cav * 0.3, 0, i >= 8 && i <= 10 ? 0.8 : i === 3 ? 0.6 : 0.1, cav * 0.6); } });
  k.pen();
  // beaded band
  k.edge(0.7);
  for (let i = 0; i < 44; i++) { const a = (i / 44) * TAU; k.ball(Math.cos(a) * 0.0308, 0.0078, Math.sin(a) * 0.0308, 0.0017, 1, 7, { rings: 4 }); }
  k.torus(0, 0.0335, 0, 0.0334, 0.0009, 64, 6);
  k.pen();
  // engraved-looking raised fillets on the shoulder
  k.torus(0, 0.0405, 0, 0.0268, 0.0007, seg, 5);
  // ink surface with meniscus
  return { inkY: 0.0525, inkR: 0.0159 };
}
function inkPool(k, M, y, r, qx, qz) {
  k.m(M.ink);
  const rings = 14, seg = 64, b0 = k.vcount;
  for (let j = 0; j <= rings; j++) for (let i = 0; i <= seg; i++) {
    const t = j / rings, a = (i / seg) * TAU, rr = r * (1 - (1 - t) ** 1.5);
    const x = Math.cos(a) * rr, z = Math.sin(a) * rr;
    const men = 0.0016 * Math.pow(smoothstep(r - 0.004, r, rr), 2);
    const dq = Math.hypot(x - qx, z - qz), mq = 0.0012 * Math.exp(-Math.max(0, dq - 0.003) / 0.0015);
    const slope = 0.0016 * 2 * smoothstep(r - 0.004, r, rr) / 0.004 * 1.2;
    let nx = -Math.cos(a) * slope, nz = -Math.sin(a) * slope;
    const sq = (mq / 0.0015) * 0.8; nx += ((x - qx) / (dq || 1)) * sq; nz += ((z - qz) / (dq || 1)) * sq;
    k.user(x - qx, z - qz);
    k.vertex(x, y + men + mq, z, nx, 1, nz, x, z);
  }
  for (let j = 0; j < rings; j++) for (let i = 0; i < seg; i++) { const a = b0 + j * (seg + 1) + i; k.q(a, a + 1, a + seg + 2, a + seg + 1); }
  k.user(0, 0);
}

// ---- quill
/** Returns the centreline function. base at p, rising along dir, vane facing `face`. */
function quill(k, M, p, dir, face, L = 0.3, o = {}) {
  const R = rng(o.seed || 'quill');
  const D = v3.norm(dir);
  const Nf = v3.norm(v3.mad(face, D, -v3.dot(face, D)));
  const Sd = v3.norm(v3.cross(D, Nf));
  const bend = o.bend ?? 0.1, side = o.side ?? 0.05;
  const C = (t) => v3.mad(v3.mad(v3.mad(p, D, L * t), Nf, -bend * L * t * t), Sd, side * L * t * t);
  const frame = (t) => {
    const T = v3.norm(v3.sub(C(t + 0.005), C(t - 0.005)));
    const Sx = v3.norm(v3.cross(T, Nf)), Nz = v3.cross(Sx, T);
    const tw = (o.twist ?? 0.5) * t, c = Math.cos(tw), s = Math.sin(tw);
    return { T, S: v3.add(v3.scale(Sx, c), v3.scale(Nz, s)), N: v3.add(v3.scale(Nz, c), v3.scale(Sx, -s)) };
  };
  const rad = (t) => (t < 0.2 ? lerp(0.0026, 0.0034, smoothstep(0, 0.2, t)) : lerp(0.0034, 0.00025, Math.pow((t - 0.2) / 0.8, 0.8))) * (L / 0.3);
  // shaft
  k.m(M.shaft);
  const n = 60, sg = 12, b0 = k.vcount;
  for (let j = 0; j <= n; j++) {
    const t = j / n, c = C(t), F = frame(t), r = rad(t);
    const ink = o.ink === false ? 0 : 1 - smoothstep(0.13, 0.19, t);
    for (let i = 0; i <= sg; i++) {
      const a = (i / sg) * TAU, ca = Math.cos(a), sa = Math.sin(a);
      const flat = t > 0.25 ? 0.8 : 1;
      const groove = t > 0.25 && sa < -0.8 ? 0.85 : 1;
      const nn = v3.norm(v3.add(v3.scale(F.S, ca), v3.scale(F.N, sa)));
      const q = v3.mad(v3.mad(c, F.S, ca * r), F.N, sa * r * flat * groove);
      const ik = o.ink === false ? 0 : saturate(ink + 0.5 * noise2(ca * 2 + 3, sa * 2 + t * 20, 5) * (1 - smoothstep(0.15, 0.25, t)) * smoothstep(0.05, 0.1, t));
      const tone = t < 0.25 ? [0.95, 0.88, 0.75] : [0.72, 0.64, 0.52].map((v) => v * lerp(1, 0.6, smoothstep(0.35, 1, t)));
      k.c(tone); k.extra(1, 0, 0, ik);
      k.vertex(q[0], q[1], q[2], nn[0], nn[1], nn[2], i / sg, t * L);
    }
  }
  for (let j = 0; j < n; j++) for (let i = 0; i < sg; i++) { const a = b0 + j * (sg + 1) + i; k.q(a, a + 1, a + sg + 2, a + sg + 1); }
  k.pen();

  // vane
  k.m(M.feather);
  const t0 = o.t0 ?? 0.3, nb = o.barbs || 260, segs = o.segs || 5;
  const pal = o.pal || { a: hexLin('#c4b49a'), b: hexLin('#6a5040'), c: hexLin('#3a2c24') };
  const sc = L / 0.3;
  const width = (v, s) => {
    const mx = (s > 0 ? 0.034 : 0.017) * sc * (o.wide || 1);
    const rise = Math.pow(smoothstep(-0.05, 0.3, v), 0.8);
    const tip = v > 0.55 ? Math.pow(Math.max(0, 1 - ((v - 0.55) / 0.45) ** 1.8), 0.65) : 1;
    return mx * (0.3 + 0.7 * rise) * tip * (1 - 0.2 * v);
  };
  const colour = (v, u, s) => {
    const ph = v * 5.2 - u * (s > 0 ? 0.32 : 0.2) + (s > 0 ? 0 : 0.2) + noise2(v * 4, u * 1.2 + s, 7) * 0.35;
    const bar = Math.sin(ph * TAU) + noise2(v * 25, u * 4 + s, 8) * 0.5;
    let m = smoothstep(-0.1, 0.8, bar) * smoothstep(0.05, 0.4, v) * 0.85;
    m = Math.max(m, smoothstep(0.8, 0.97, v + u * 0.06));
    const edge = smoothstep(0.55, 1, u) * 0.25;
    const root = (1 - smoothstep(0, 0.12, u)) * 0.3;
    return [0, 1, 2].map((i) => { const c = lerp(pal.a[i], pal.b[i], saturate(m + edge)); return lerp(lerp(c, pal.c[i], saturate((m - 0.55) * 1.6) * smoothstep(0.2, 0.9, v)), pal.a[i], root); });
  };
  const barb = (root, F, s, len, ang, wdt, v, lift, curlA, colFn, nseg, hsh, droop = 0) => {
    const b = k.vcount; let q = root;
    const step = len / nseg;
    for (let j = 0; j <= nseg; j++) {
      const u = j / nseg, a = ang + curlA * u;
      const dirv = v3.norm(v3.add(v3.add(v3.scale(F.T, Math.cos(a)), v3.scale(F.S, s * Math.sin(a))), v3.scale(F.N, lift * u * 1.5 - droop * u)));
      if (j > 0) q = v3.mad(q, dirv, step);
      const across = v3.norm(v3.cross(dirv, F.N));
      const w = wdt * (u > 0.85 ? lerp(1, 0.25, (u - 0.85) / 0.15) : 1) * 0.5;
      k.c(colFn(u)); k.user(v, hsh); k.occ(0.8 + 0.2 * smoothstep(0, 0.25, u));
      for (const e of [-1, 1]) {
        const nn = v3.norm(v3.mad(F.N, across, e * 0.35));
        const pp = v3.mad(v3.mad(q, across, e * w), F.N, e * w * 0.25);
        k.vertex(pp[0], pp[1], pp[2], nn[0], nn[1], nn[2], e, u);
      }
    }
    for (let j = 0; j < nseg; j++) { const a = b + j * 2; k.quadIdx(a, a + 1, a + 3, a + 2); }
  };
  for (const s of [1, -1]) {
    const ns = s > 0 ? (o.splits ?? 4) : 2;
    const splits = Array.from({ length: ns }, (_, i) => ({ v: 0.18 + ((i + R.range(0.2, 0.8)) / ns) * 0.68, g: R.range(0.05, 0.1), d: R.range(0.03, 0.06) }));
    const spacing = ((1 - t0) * L) / nb;
    for (let i = 0; i < nb; i++) {
      const v = (i + R() * 0.4) / nb, t = lerp(t0, 0.985, v), F = frame(t);
      const ang = lerp(1.0, 0.78, smoothstep(0, 0.35, v)) - 0.35 * smoothstep(0.7, 1, v) - (s < 0 ? 0.15 : 0);
      let lift = -0.16 + 0.05 * Math.sin(v * 8 + s) + (R() - 0.5) * 0.015, ca = -0.22;
      for (const sp of splits) { const dd = v - sp.v; const f = Math.exp(-Math.abs(dd) / sp.d); ca -= Math.sign(dd) * sp.g * f; lift += (dd > 0 ? 0.08 : -0.04) * f; }
      const wv = width(v, s) * (1 + 0.03 * noise2(v * 10, s, 4) + (R() - 0.5) * 0.025);
      if (wv < 0.0008) continue;
      const len = Math.min(wv / Math.sin(ang - 0.1), 0.06 * sc);
      const root = v3.mad(C(t), F.S, s * rad(t) * 0.5);
      const grp = noise2(v * 30, s * 3, 9) * 0.5 + 0.5;
      barb(root, F, s, len, ang, spacing * Math.sin(ang) * 2.3, v, lift, ca, (u) => colour(v, u, s), segs, saturate(grp * 0.7 + R() * 0.3));
    }
    // soft down at the base of the vane
    const nd = o.down ?? 70;
    for (let i = 0; i < nd; i++) {
      const t = lerp(t0 - 0.035, t0 + 0.07, Math.pow(R(), 0.8)), F0 = frame(t);
      const roll = (R() - 0.5) * 1.8, c = Math.cos(roll), sn = Math.sin(roll);
      const F = { T: F0.T, S: v3.add(v3.scale(F0.S, c), v3.scale(F0.N, sn)), N: v3.add(v3.scale(F0.N, c), v3.scale(F0.S, -sn)) };
      const len = R.range(0.006, 0.015) * sc, hsh = R();
      const col = pal.a.map((x) => x * (0.62 + 0.2 * hsh));
      barb(C(t), F, s, len, R.range(0.5, 1.1), 0.00028, 0, R.range(-0.5, 0.5), R.range(-1.4, 1.0), () => col, 6, hsh, R.range(-0.3, 0.4));
    }
  }
  k.pen();
  return { C, frame };
}

// ---- candle in a chamberstick
function chamberstick(k, M, o = {}) {
  const R = rng('candle');
  k.m(M.dish);
  const dish = [[0, 0.004], [0.03, 0.004], [0.032, 0], [0.038, 0], [0.04, 0.004], ...sm([[0.045, 0.006], [0.06, 0.011], [0.07, 0.019], [0.074, 0.024]], 4), [0.0765, 0.0245], [0.0775, 0.026], [0.0765, 0.0275], [0.0745, 0.027],
    ...sm([[0.072, 0.025], [0.066, 0.019], [0.056, 0.0125], [0.04, 0.0095], [0.026, 0.0095]], 4),
    [0.022, 0.011], [0.021, 0.014], [0.017, 0.017], [0.0155, 0.022], [0.019, 0.026], [0.0195, 0.029], [0.016, 0.032], [0.0165, 0.04], [0.019, 0.05], [0.024, 0.054], [0.0265, 0.0555], [0.0265, 0.057], [0.024, 0.0575], [0.0175, 0.056], [0.0165, 0.05]];
  k.lathe2(0, 0, 0, dish, { seg: 96, fixed: true, crease: 50, mod: (a, t, i) => (i > 6 && i < 34 ? 1 + 0.006 * Math.cos(a * 24) * smoothstep(0.05, 0.07, dish[i][0]) : 1),
    pen: (i) => { const r = dish[i][0], y = dish[i][1]; const cav = (i > 30 && i < 42) || (y > 0.016 && y < 0.023 && r < 0.02) ? 1 : 0; k.extra(1 - cav * 0.3, 0, r > 0.073 || (y > 0.054 && r > 0.024) ? 0.9 : 0.15, cav * 0.6); } });
  k.pen();
  // ring handle with thumb rest
  k.tf(0, 0, 0, o.handle ?? 0.6, () => {
    const hp = []; for (let i = 0; i <= 28; i++) { const a = -PI * 0.75 + (i / 28) * PI * 1.6; hp.push([0, 0.03 + Math.sin(a) * 0.017, 0.094 + Math.cos(a) * 0.017]); }
    k.sweep(PROF.rect(0.009, 0.003, 0.4), hp, { closed: true, caps: true, ref: [1, 0, 0], refFn: null, crease: 70 });
    k.pipe(qbez([0, 0.016, 0.066], [0, 0.012, 0.08], hp[0], 6), 0.0025, 8);
    k.pipe(qbez(hp[28], [0, 0.04, 0.078], [0, 0.026, 0.075], 6), 0.0025, 8);
    k.tf(0, 0.048, 0.09, [0.25, 0, 0], () => k.ell(0, 0, 0, 0.009, 0.0018, 0.011, 14));
  });

  // candle body as a displaced cylinder with drips sculpted in
  const r0 = 0.0145, y0 = 0.05, H = o.h || 0.15, ytop = y0 + H;
  const spill = o.spill ?? 3.6;
  const drips = [
    [0, 1.02, 0.004, 0.003], [0.5, 0.55, 0.0032, 0.0026], [-0.5, 0.34, 0.003, 0.0024], [1.1, 0.2, 0.0026, 0.002],
    [1.7, 0.48, 0.0032, 0.0024], [2.5, 0.28, 0.0028, 0.002], [3.3, 0.7, 0.0034, 0.0026], [-1.3, 0.16, 0.0024, 0.0018], [-2.0, 0.42, 0.003, 0.0022], [0.22, 0.78, 0.0028, 0.0024], [-0.22, 0.2, 0.0032, 0.0024],
  ].map(([da, l, w, th]) => ({ a: spill + da, len: l * H, w, th, ph: R() * 9 }));
  const adiff = (a, b) => { let d = (a - b) % TAU; if (d > PI) d -= TAU; else if (d < -PI) d += TAU; return d; };
  const rimH = (a) => { const da = adiff(a, spill); return 0.0018 * Math.sin(a * 2 + 1) + 0.001 * Math.sin(a * 3 + 2) - 0.005 * Math.exp(-(da * da) / 0.2); };
  const disp = (a, y) => {
    let acc = 0;
    for (const d of drips) {
      const top = ytop + rimH(d.a), s = top - y; if (s < -0.003 || s > d.len + d.w * 2) continue;
      if (Math.abs(adiff(a, d.a)) * r0 > d.w * 2.5 + 0.001) continue;
      const ac = d.a + 0.05 * Math.sin(s * 60 + d.ph) * smoothstep(0, 0.03, s);
      const da = adiff(a, ac) * r0;
      const bulb = Math.exp(-(((s - d.len + d.w * 0.5) / (d.w * (s > d.len - d.w * 0.5 ? 1.2 : 2.6))) ** 2));
      const w = d.w * (0.72 + 0.08 * Math.sin(s * 90 + d.ph) + 0.4 * bulb + 0.6 * Math.exp(-Math.max(s, 0) / 0.006));
      const x = da / w; if (Math.abs(x) >= 1) continue;
      const along = s > d.len ? Math.sqrt(Math.max(0, 1 - ((s - d.len) / (d.w * 1.3)) ** 2)) : 1;
      const hgt = d.th * (0.6 + 0.9 * bulb) * Math.pow(1 - x * x, 0.5) * along;
      acc = Math.max(acc, hgt) + Math.min(acc, hgt) * 0.3;
    }
    return acc;
  };
  const glowAt = (y) => saturate(1 - (ytop - y) / 0.085);
  k.m(M.wax);
  const na = 144, ny = 90, pool = ytop - 0.008;
  const body = (u, v) => {
    const a = u * TAU, rh = rimH(a), rr = r0 * 0.97, lip = 0.002;
    if (v <= 0.85) {
      const t = v / 0.85, y = lerp(y0, ytop + rh - lip, 1 - (1 - t) ** 1.2);
      const r = r0 * (1.04 - 0.07 * t) + disp(a, y);
      return [Math.cos(a) * r, y, Math.sin(a) * r];
    }
    const t = (v - 0.85) / 0.15;
    let r, y;
    if (t < 0.5) { const q = (t / 0.5) * PI; r = rr - lip + Math.cos(q) * lip + disp(a, ytop + rh - lip) * (1 - t * 2); y = ytop + rh - lip + Math.sin(q) * lip; }
    else { const q = (t - 0.5) / 0.5; r = (rr - 2 * lip) * (1 - q * 0.2); y = lerp(ytop + rh - lip, pool - 0.0005, q); }
    return [Math.cos(a) * r, y, Math.sin(a) * r];
  };
  k.surf(na, ny, body, { wrap: true, face: (p) => [p[0], 0.003, p[2]], uv: [0.1, H], pen: (u, v, p) => { const dd = v > 0.85 ? 0 : disp(u * TAU, p[1]); k.user(saturate(glowAt(p[1]) + (v > 0.85 ? 0.08 : 0)), v > 0.93 ? 0.7 : 0); k.dirt(v > 0.85 ? 0.5 : saturate(dd / 0.0025)); k.occ(dd > 0.0001 && dd < 0.0008 ? 0.75 : 1); } });
  k.user(0.93, 1);
  k.lathe2(0, pool, 0, [[r0 * 0.82, 0.001], [r0 * 0.68, 0.0001], [r0 * 0.4, 0], [0.0025, 0], [0.001, 0.0006]], { seg: 40, fixed: true, crease: 80 });
  k.user(0, 0); k.dirt(0.8);

  // wax gathered in the socket
  k.surf(72, 8, (u, v) => {
    const a = u * TAU, da = adiff(a, spill), big = Math.exp(-(da * da) / 0.4), lump = 0.5 + 0.5 * noise2(Math.cos(a) * 1.5, Math.sin(a) * 1.5, 4);
    const out = r0 + 0.004 + 0.0065 * big + 0.0015 * lump;
    const r = lerp(r0 * 0.97, out, Math.sin(v * PI / 2));
    const y = 0.0555 + (0.0025 + 0.0035 * big + 0.0012 * lump) * Math.cos(v * PI / 2);
    return [Math.cos(a) * r, y, Math.sin(a) * r];
  }, { wrap: true, face: (p) => [p[0], 0.02, p[2]] });
  const puddle = (x, y, z, r, hgt, sd) => k.surf(32, 6, (u, v) => { const a = u * TAU, rr = r * (1 + 0.35 * noise2(Math.cos(a) * 1.1 + sd, Math.sin(a) * 1.1, 6)) * v; return [x + Math.cos(a) * rr, y + hgt * Math.sqrt(Math.max(0, 1 - v ** 6)) - (v > 0.99 ? 0.0008 : 0), z + Math.sin(a) * rr]; }, { wrap: true, face: [0, 1, 0] });
  puddle(Math.cos(spill) * 0.034, 0.0096, Math.sin(spill) * 0.034, 0.012, 0.0028, 1);
  puddle(Math.cos(spill + 0.7) * 0.04, 0.0098, Math.sin(spill + 0.7) * 0.04, 0.006, 0.0018, 5);
  for (let i = 0; i < 4; i++) { const a = spill + (R() - 0.5) * 2.5, r = R.range(0.045, 0.054), y = 0.0095 + Math.max(0, r - 0.04) * 0.2, q = R.range(0.0015, 0.0028); k.ell(Math.cos(a) * r, y + 0.0004, Math.sin(a) * r, q, 0.001, q, 10); }

  // wick
  k.pen(); k.m(M.wick);
  const wa = o.wickA ?? 0.8, wc = Math.cos(wa), ws = Math.sin(wa);
  const wp = spline([[0, pool - 0.001, 0], [0, pool + 0.005, 0], [wc * 0.0005, pool + 0.01, ws * 0.0005], [wc * 0.0016, pool + 0.0135, ws * 0.0016], [wc * 0.0032, pool + 0.0158, ws * 0.0032]], 5);
  for (let sI = 0; sI < 3; sI++) {
    const strand = wp.map((p, i) => { const t = i / (wp.length - 1), a = t * 14 + (sI * TAU) / 3, rr = 0.0004 * (1 - t * 0.3); return [p[0] + Math.cos(a) * rr, p[1], p[2] + Math.sin(a) * rr]; });
    const b = k.vcount;
    k.sweep(PROF.circ(0.00048, 6), strand, { closed: true, crease: 100, caps: 'end', scale: (t) => 1 - 0.3 * t + (t > 0.85 ? 0.4 * Math.sin(((t - 0.85) / 0.15) * PI) : 0), pen: (t) => { k.user(smoothstep(0.7, 1, t), 0); const c = lerp(0.8, 0.06, smoothstep(0.1, 0.35, t)); k.c(c, c * 0.9, c * 0.8); } });
    for (let i = b; i < k.vcount; i++) k.f32[i * 16 + 8] /= 0.00048 * TAU;
  }
  k.pen();
  return { flame: [wc * 0.0008, pool + 0.0065, ws * 0.0008], top: ytop };
}

// ---- small desk objects
function seal(k, M, x, y, z, r = 0.016, sd = 1) {
  k.m(M.seal);
  const R = rng(sd);
  const ph = R() * 9;
  k.surf(72, 22, (u, v) => {
    const a = u * TAU, edge = r * (1 + 0.12 * noise2(Math.cos(a) * 1.3 + ph, Math.sin(a) * 1.3, 3) + 0.05 * Math.sin(a * 7 + ph));
    const q = 1 - v; // 1 edge .. 0 centre
    const rr = q * edge, rn = rr / r;
    let h;
    if (rn > 0.72) { const t = saturate((rr - 0.72 * r) / (edge - 0.72 * r)); h = 0.0012 + 0.0032 * Math.sin(Math.min(1, t * 1.15 + 0.12) * PI) * (1 - t * 0.3); if (t > 0.97) h = 0; }
    else {
      // impressed device: ring, star, dots
      const ringm = Math.exp(-(((rn - 0.6) / 0.04) ** 2));
      const star = 0.22 + 0.2 * Math.pow(Math.abs(Math.cos(a * 4)), 3);
      const stm = 1 - smoothstep(star - 0.04, star + 0.04, rn);
      const dots = Math.exp(-(((rn - 0.5) / 0.035) ** 2)) * (Math.cos(a * 16) > 0.3 ? 1 : 0);
      h = 0.0016 + 0.0009 * Math.max(ringm, stm, dots * 0.7) + 0.0012 * smoothstep(0.64, 0.72, rn);
    }
    return [x + Math.cos(a) * rr, y + Math.max(0, h), z + Math.sin(a) * rr];
  }, { wrap: true, face: [0, 1, 0] });
}
function stamp(k, M) { // seal matrix standing upright
  k.m(M.brass);
  k.lathe2(0, 0, 0, [[0, 0], [0.012, 0], [0.0125, 0.002], [0.0125, 0.006], [0.011, 0.008], [0.007, 0.011], [0.005, 0.016], [0.0065, 0.018], [0.0065, 0.021], [0.005, 0.022]], { seg: 32, fixed: true });
  k.m(M.ebony);
  k.lathe2(0, 0.022, 0, sm([[0.005, 0], [0.0055, 0.01], [0.0045, 0.025], [0.008, 0.04], [0.0105, 0.052], [0.008, 0.062], [0.001, 0.066]], 4).concat([[0, 0.066]]), { seg: 32, fixed: true, crease: 70 });
}
function heroBook(k, M, w, t, h, tint, o = {}) {
  const b = 0.0035, bul = t * 0.25, sx = -w / 2;
  k.m(M.leather, tint);
  for (const y of [b / 2, t - b / 2]) k.rb(0.002, y, 0, w, b, h, 0.0014, 2, { wear: 0.7 });
  const sp = (v, e = 0) => { const a = (v - 0.5) * PI * 0.95; return [sx + 0.004 - Math.cos(a) * (bul + e), t / 2 + Math.sin(a) * (t / 2 + e * 0.5)]; };
  k.surf(8, 14, (u, v) => { const p = sp(v); return [p[0], p[1], (u - 0.5) * h]; }, { face: [-1, 0, 0], uv: [h, t * 1.5], pen: (u) => k.edge(Math.max(0, 1 - Math.min(u, 1 - u) * 12)) });
  const nb = 5;
  for (let i = 0; i < nb; i++) {
    const z = lerp(-h * 0.38, h * 0.38, i / (nb - 1));
    k.surf(4, 14, (u, v) => { const p = sp(v, 0.0022 * Math.sin(u * PI)); return [p[0], p[1], z + (u - 0.5) * 0.007]; }, { face: [-1, 0, 0], uv: [0.01, t], pen: (u) => k.edge(Math.sin(u * PI) * 0.8) });
    k.keep(() => { k.dirt(1); for (const e of [-1, 1]) k.surf(1, 14, (u, v) => { const p = sp(lerp(0.08, 0.92, v), 0.0002); return [p[0], p[1], z + e * 0.008 + u * 0.0012]; }, { face: [-1, 0, 0] }); });
  }
  // gilt on the cover
  k.keep(() => {
    k.dirt(1); const y = t + 0.0004;
    for (const [m, lw] of [[0.014, 0.0018], [0.019, 0.0007]]) {
      const X0 = -w / 2 + m + 0.006, X1 = w / 2 - m + 0.004, Z0 = -h / 2 + m, Z1 = h / 2 - m;
      k.rectXZ(X0, Z0, X1, Z0 + lw, y); k.rectXZ(X0, Z1 - lw, X1, Z1, y); k.rectXZ(X0, Z0, X0 + lw, Z1, y); k.rectXZ(X1 - lw, Z0, X1, Z1, y);
    }
    if (o.device !== false) {
      const f = foil(0.006, 0, w * 0.16, 8, 0.3, 6), g = foil(0.006, 0, w * 0.16 - 0.002, 8, 0.3, 6);
      for (let i = 0; i < f.length; i++) { const j = (i + 1) % f.length; k.face([f[i][0], y, f[i][1]], [f[j][0], y, f[j][1]], [g[j][0], y, g[j][1]], [g[i][0], y, g[i][1]], [0, 1, 0]); }
      k.disc(0.006, y, 0, w * 0.03, 16);
    }
  });
  // pages
  k.m(M.edges, o.pageTint || 1);
  const ins = 0.004, X1 = w / 2 - ins + 0.002, Z = h / 2 - ins, Y0 = b, Y1 = t - b;
  const fe = (v) => X1 - Math.sin(v * PI) * bul * 0.6;
  const emit = (nu, nv, fn, n) => { const b0 = k.vcount; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const [p, s] = fn(i / nu, j / nv); k.user(p[1] + (o.seed || 0), s); k.occ(0.7 + 0.3 * Math.sin((j / nv) * PI)); k.vertex(p[0], p[1], p[2], n[0], n[1], n[2], s, p[1]); } for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = b0 + j * (nu + 1) + i; k.q(a, a + 1, a + nu + 2, a + nu + 1); } };
  emit(4, 8, (u, v) => [[fe(v), lerp(Y0, Y1, v), lerp(-Z, Z, u)], u * h], [1, 0, 0]);
  for (const s of [-1, 1]) emit(4, 8, (u, v) => [[lerp(sx + 0.004 - Math.cos((v - 0.5) * PI * 0.95) * bul * 0.8, fe(v), u), lerp(Y0, Y1, v), s * Z], u * w], [0, 0, s]);
  k.pen();
}
function heroOpenBook(k, M, w, h) {
  const A = ATLAS.spread, th = 0.022;
  // reader at -z: text right = -x. page u (0..1 across spread) maps to x from +w to -w
  const prof = (q) => 0.008 + th * (1 - Math.exp(-q * 9)) * (1 - 0.3 * q) + 0.006 * Math.sin(q * PI);
  k.m(M.leather, [0.1, 0.18, 0.12]);
  for (const s of [-1, 1]) k.rb(s * (w / 2 + 0.004), 0.003, 0, w + 0.008, 0.006, h + 0.012, 0.002, 2, { wear: 1 });
  k.m(M.paper[1]);
  const nu = 40, nv = 16;
  for (const s of [-1, 1]) {
    const b0 = k.vcount;
    const P3 = (q, v) => [s * q * w, prof(q) + 0.0015 * Math.sin(v * 4 + s * 2) * q, (v - 0.5) * h];
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const q = (i / nu) ** 1.3, v = j / nv, p = P3(q, v), dy = (prof(Math.min(1, q + 0.01)) - prof(Math.max(0, q - 0.01))) / (0.02 * w);
      const n = v3.norm([-s * dy, 1, 0]);
      const u = 0.5 - s * q * 0.5;
      k.extra(0.45 + 0.55 * smoothstep(0, 0.12, q), 0, (1 - smoothstep(0, 0.08, Math.min(1 - q, v * 1.3, (1 - v) * 1.3))) * 0.7, 0);
      k.user(u * w * 2 + 3, v * h);
      k.vertex(p[0], p[1], p[2], n[0], n[1], n[2], lerp(A.r[0], A.r[2], u), lerp(A.r[3], A.r[1], v));
    }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = b0 + j * (nu + 1) + i; k.q(a, a + 1, a + nu + 2, a + nu + 1); }
  }
  k.pen();
  k.m(M.edges);
  for (const s of [-1, 1]) {
    for (const e of [-1, 1]) { const b0 = k.vcount; for (let i = 0; i <= 20; i++) { const q = i / 20; for (const y of [0.006, prof(q)]) { k.user(y, q * w); k.vertex(s * (q * w + (y < 0.007 ? 0.004 * q : 0)), y, e * h / 2, 0, 0, e, 0, 0); } } for (let i = 0; i < 20; i++) { const a = b0 + i * 2; k.q(a, a + 1, a + 3, a + 2); } }
    const b0 = k.vcount; for (const [y, z] of [[0.006, -h / 2], [0.006, h / 2], [prof(1), h / 2], [prof(1), -h / 2]]) { k.user(y, z); k.vertex(s * (w + (y < 0.007 ? 0.004 : 0)), y, z, s, 0.2, 0, 0, 0); } k.q(b0, b0 + 1, b0 + 2, b0 + 3);
  }
  k.pen();
  // ribbon marker
  k.m(M.ribbon);
  k.surf(2, 20, (u, v) => { const z = lerp(h * 0.3, -h / 2 - 0.07, v), x = -0.03 - v * 0.03 + (u - 0.5) * 0.008; const inside = z > -h / 2; const y = inside ? prof(Math.abs(x) / w) + 0.0008 : Math.max(0.0006, prof(0.25) * (1 - (-h / 2 - z) / 0.03)); return [x, y, z]; }, { face: [0, 1, -0.2] });
}
function packet(k, w, h) {
  // folded letter: a soft slab with an overlapping triangular flap
  const A = ATLAS.letter;
  const emit = (nu, nv, fn, edge) => {
    const b0 = k.vcount;
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const u = i / nu, v = j / nv, p = fn(u, v); k.extra(1, 0, edge(u, v), 1); k.user(p[0] + 7, p[2]); k.vertex(p[0], p[1], p[2], 0, 1, 0, A.r[0] + 0.01, A.r[1] + 0.01); }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = b0 + j * (nu + 1) + i; k.q(a, a + 1, a + nu + 2, a + nu + 1); }
  };
  const E = (u, v) => 0.8 * (1 - smoothstep(0, 0.15, Math.min(u, 1 - u, v, 1 - v)));
  const top = (u, v) => 0.0022 + 0.0015 * Math.sin(u * PI) * Math.sin(v * PI);
  emit(12, 8, (u, v) => [(u - 0.5) * w, top(u, v), (v - 0.5) * h], E);
  emit(12, 8, (u, v) => { const hw = (1 - v) * 0.5 + 0.02; const uu = 0.5 + (u - 0.5) * 2 * Math.min(0.5, hw), vv = 1 - v * 0.58; return [(uu - 0.5) * w, top(uu, vv) + 0.0007, (vv - 0.5) * h]; }, (u, v) => 0.9 * (1 - smoothstep(0, 0.12, Math.min(u, 1 - u))));
  k.extra(0.6, 0, 0.8, 1);
  const c = [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]];
  for (let i = 0; i < 4; i++) { const a = c[i], b = c[(i + 1) % 4]; k.face([a[0], 0.0012, a[1]], [b[0], 0.0012, b[1]], [b[0], 0.0022, b[1]], [a[0], 0.0022, a[1]], [(a[0] + b[0]), 0, (a[1] + b[1])], [[0.01, 0.63], [0.01, 0.63], [0.01, 0.63], [0.01, 0.63]]); }
  k.pen();
}
function inkBottle(k, M) {
  // faceted apothecary bottle
  k.m(M.glass);
  k.lathe2(0, 0, 0, [[0, 0], [0.02, 0], [0.024, 0.004], [0.024, 0.045], [0.021, 0.052], [0.011, 0.06]], { seg: 8, flat: true, fixed: true });
  k.lathe2(0, 0.058, 0, [[0.0105, 0], [0.0095, 0.004], [0.0095, 0.014], [0.012, 0.016], [0.012, 0.019], [0.008, 0.019]], { seg: 24, crease: 60 });
  k.m(M.cork); k.lathe2(0, 0.074, 0, [[0.0078, 0], [0.0095, 0.014], [0.0085, 0.016], [0, 0.0165]], { seg: 16, crease: 50 });
  k.m(M.seal); k.torus(0, 0.066, 0, 0.0102, 0.0012, 20, 5);
}

// ------------------------------------------------------------------ assembly
export async function buildDesk(room, W, a, c) {
  if (!W.mats.ids.has('stu_walnut')) W.mats.define('stu_walnut', 'wood', 0.9, '#5a3822', '#3a2214', 0.4, { wear: 0.8 });
  const H = a.y, yaw = a.yaw;
  const cs = Math.cos(yaw), sn = Math.sin(yaw);
  const toRoom = (x, y, z) => [a.x + x * cs + z * sn, H + y, a.z - x * sn + z * cs];
  const toDesk = (x, z) => { const dx = x - a.x, dz = z - a.z; return [dx * cs - dz * sn, dx * sn + dz * cs]; };
  const [cx, cz] = toDesk(c.x, c.z);

  room.build(room.f, a.x, 0, a.z, yaw, (k) => carcass(k, H));
  const mx = (TOP.x0 + TOP.x1) / 2, mz = (TOP.z0 + TOP.z1) / 2;
  { const p = toRoom(mx, 0, mz); room.col(p[0], 0, p[2], TOP.x1 - TOP.x0, H, TOP.z1 - TOP.z0, yaw); room.reserve(p[0], p[2], 1.1); }

  // chair pushed aside, clear of the study_desk sight line
  {
    const p = toRoom(-0.72, 0, -0.78), cyaw = yaw + 0.75;
    const t = W.tpl('stu_deskchair', (k) => deskChair(k), { maxDist: 60 });
    room.seat(p[0], 0, p[2], cyaw, 'chair', 0.49);
    room.movable(t, p[0], 0, p[2], cyaw, { kind: 'prop', lift: 0.5, radius: 0.45, tags: ['chair'] });
  }

  let art = null;
  try { art = await createDeskArt(W); } catch (e) { console.warn('[stu] desk art failed', e); }
  if (!art || !art.ok) { fallback(room, toRoom, cx, cz, yaw); return; }

  const tpm = 2048 * 0.75 / 0.25;
  const M = {
    paper: [art.mat('paper0', 0, { color: [0.7, 0.58, 0.4], color2: [0.58, 0.45, 0.28], p: [0, tpm, 0] }), art.mat('paper1', 0, { color: [0.66, 0.55, 0.38], color2: [0.55, 0.43, 0.27], p: [1, 2048 / 0.42, 1] })],
    wood: art.mat('wood', 1, { color: [0.12, 0.062, 0.033], color2: [0.06, 0.03, 0.017], roughness: 0.4 }),
    leather: art.mat('leather', 2, { color: [0.5, 0.5, 0.5], color2: [0.32, 0.32, 0.32], roughness: 0.5 }),
    dish: art.mat('dish', 3, { color: [0.55, 0.39, 0.21], color2: [0.22, 0.15, 0.08], roughness: 0.38, metallic: 1, p: [0.6, 0.5] }),
    brass: art.mat('brass', 3, { color: [0.78, 0.58, 0.34], color2: [0.36, 0.25, 0.14], roughness: 0.33, metallic: 1, p: [0.8] }),
    ink: art.mat('ink', 4, { color: [0.004, 0.004, 0.008], roughness: 0.04, specular: 0.6 }),
    wax: art.mat('wax', 5, { color: [0.52, 0.39, 0.23], color2: [0.47, 0.34, 0.2], roughness: 0.42, p: [1.2] }),
    feather: art.mat('feather', 6, { color: [1, 1, 1], roughness: 0.55, specular: 0.35, doubleSided: true }),
    shaft: art.mat('shaft', 7, { color: [0.62, 0.55, 0.43], color2: [0.52, 0.45, 0.34], roughness: 0.32, p: [200, 0.5, 2] }),
    wick: art.mat('wick', 7, { color: [0.5, 0.45, 0.4], color2: [0.4, 0.35, 0.3], roughness: 0.9, p: [500, 0.5, 3] }),
    edges: art.mat('edges', 7, { color: [0.5, 0.41, 0.28], color2: [0.42, 0.33, 0.22], roughness: 0.85, p: [30, 0.6, 1] }),
    seal: art.mat('seal', 7, { color: [0.26, 0.03, 0.02], color2: [0.18, 0.02, 0.015], roughness: 0.32, p: [150, 0.6, 4] }),
    ebony: art.mat('ebony', 7, { color: [0.05, 0.028, 0.018], color2: [0.025, 0.015, 0.01], roughness: 0.3, p: [120, 0.8, 0] }),
    ribbon: art.mat('ribbon', 7, { color: [0.3, 0.03, 0.025], color2: [0.22, 0.02, 0.02], roughness: 0.5, p: [300, 0.5, 0] }),
    cork: art.mat('cork', 7, { color: [0.4, 0.26, 0.14], color2: [0.25, 0.15, 0.08], roughness: 0.9, p: [400, 1, 0] }),
    glass: art.mat('glass', 8, { color: [0.01, 0.018, 0.03], roughness: 0.06, specular: 0.6 }),
  };

  const k = new Kit(65536); k.lightGroup(room.gid); k.R = rng('studesk');
  const occ = [];
  const cyl = (x, z, r, h, y0 = 0) => occ.push([x, z, r, h, 0, 0, 0, y0]);
  const box = (x, z, hx, hz, h, rot) => occ.push([x, z, hx, h, hz, rot, 1, 0]);

  heroTop(k, M);

  // ---- layout
  const IW = [cx - 0.14, cz - 0.1];           // inkwell
  const SH = { x: 0.13, z: -0.075, w: 0.25, h: 0.3333, rot: -0.22 };

  k.tf(SH.x - 0.075, 0, SH.z + 0.04, 0.1, () => sheet(k, M, 'draft', 0.21, 0.25, { nu: 24, nv: 28, base: 0.0005, seedOff: 5, tint: [0.9, 0.88, 0.84], lift: (u, v, x, y) => 0.0012 * (noise2(x * 12, y * 12, 3) * 0.5 + 0.5) * smoothstep(0.6, 1, u) + 0.008 * smoothstep(0.8, 1, u) * smoothstep(0.5, 0, v) }));

  const heroLift = (u, v, x, y) => {
    let p = curl(x, y, 0.1, 0.995, SH.h / 2 - 0.042, 0.017, 0.45);
    const c2 = curl(p[0], p[2], 0.7071, -0.7071, (SH.w / 2 + SH.h / 2) * 0.7071 - 0.07, 0.05, 0.2);
    p = [c2[0], p[1] + c2[1], c2[2]];
    const c3 = curl(p[0], p[2], -0.8, -0.6, (SH.w / 2) * 0.8 + (SH.h / 2) * 0.6 - 0.045, 0.06, 0);
    p = [c3[0], p[1] + c3[1], c3[2]];
    const cock = (noise2(x * 14 + 3, y * 14, 11) * 0.5 + 0.5) * 0.002 + 0.0005 * (1 + Math.sin(y * 40 + x * 9));
    const fold = 0.001 * Math.exp(-(((y + 0.01) / 0.012) ** 2));
    return [p[0], p[1] + cock + fold + 0.001 * smoothstep(0.2, 0.6, u), p[2]];
  };
  k.tf(SH.x, 0, SH.z, SH.rot, () => sheet(k, M, 'hero', SH.w, SH.h, { nu: 72, nv: 110, base: 0.0014, lift: heroLift, deckle: 0.003, nicks: [[1, 0.55, 0.005, 0.012], [2, 0.3, 0.004, 0.01], [0, 0.7, 0.004, 0.015]] }));

  let iw; k.tf(IW[0], 0, IW[1], 0, () => { iw = inkwell(k, M); });
  cyl(IW[0], IW[1], 0.03, 0.05);
  const qdir = v3.norm([-0.36, 1, 0.12]);
  const qbase = [IW[0] - qdir[0] * 0.03 + 0.002, iw.inkY - 0.03, IW[1] - qdir[2] * 0.03];
  k.tf(IW[0], 0, IW[1], 0, () => inkPool(k, M, iw.inkY, iw.inkR, 0.002, 0));
  const Q = quill(k, M, qbase, qdir, [0.35, 0.3, -1], 0.3, { bend: 0.1, side: 0.07, twist: 0.35 });

  let cd; const spill = Math.atan2(-1, -0.7);
  k.tf(cx, 0, cz, 0, () => { cd = chamberstick(k, M, { h: 0.13, spill, handle: 0.5, wickA: 2.2 }); });
  const flame = [cx + cd.flame[0], cd.flame[1] + 0.012, cz + cd.flame[2]];
  cyl(cx, cz, 0.05, 0.012);

  const drop = (x, z, r, hk, sd) => k.lathe2(x, 0, z, [[r, 0], [r * 0.97, r * hk * 0.4], [r * 0.75, r * hk * 0.85], [r * 0.4, r * hk], [0, r * hk]], { seg: 18, crease: 80, mod: (an) => 1 + 0.12 * Math.sin(an * 3 + sd) + 0.06 * Math.sin(an * 5 + sd * 2) });
  k.m(M.wax); k.user(0, 0);
  k.dirt(0.6); drop(cx - 0.03, cz - 0.1, 0.005, 0.3, 1); drop(cx - 0.018, cz - 0.112, 0.0026, 0.35, 2); k.pen();
  k.m(M.ink);
  drop(IW[0] - 0.005, IW[1] - 0.05, 0.003, 0.25, 4); drop(IW[0] - 0.016, IW[1] - 0.058, 0.0013, 0.3, 5); drop(IW[0] + 0.012, IW[1] - 0.056, 0.0017, 0.3, 6);

  // writer's right
  k.tf(-0.27, 0, 0.0, 0.28, () => heroOpenBook(k, M, 0.17, 0.22));
  box(-0.27, 0.0, 0.17, 0.11, 0.028, 0.28);
  k.tf(-0.1, 0, -0.2, -0.5, () => sheet(k, M, 'note2', 0.1, 0.136, { nu: 20, nv: 26, base: 0.0006, seedOff: 9, lift: (u, v, x, y) => { const c = curl(x, y, 0.6, -0.8, 0.05, 0.05); return [c[0], c[1] + 0.0008 * (1 + Math.sin(x * 50 + y * 30)), c[2]]; } }));

  const LT = (h) => { const c = hexLin(h), g = (c[0] + c[1] + c[2]) / 3; return c.map((v) => Math.min(1, lerp(g, v, 0.8) * 1.5)); };
  let by = 0; const bstack = [[0.18, 0.052, 0.26, '#6a2a1e', 1.5], [0.165, 0.04, 0.235, '#34483a', 1.68], [0.15, 0.034, 0.21, '#5e4028', 1.42]];
  bstack.forEach(([w, t, h, col, r], i) => { k.tf(0.06 + i * 0.008, by, 0.255 - i * 0.004, r + PI, () => heroBook(k, M, w, t, h, LT(col), { seed: i * 0.37 })); by += t; });
  box(0.06, 0.255, 0.13, 0.09, by, 0.0);
  k.tf(-0.42, 0, 0.25, 1.35, () => heroBook(k, M, 0.16, 0.045, 0.23, LT('#34405e'), { seed: 2 }));
  k.tf(-0.42, 0.045, 0.25, 1.75, () => heroBook(k, M, 0.14, 0.03, 0.2, LT('#7a5a30'), { seed: 3 }));
  box(-0.42, 0.25, 0.115, 0.08, 0.075, -0.22);

  k.tf(-0.43, 0, -0.17, 0.35, () => sheet(k, M, 'note', 0.1, 0.144, { nu: 16, nv: 22, base: 0.0006, seedOff: 13, lift: (u, v, x, y) => { const c = curl(x, y, -0.7, 0.7, 0.05, 0.05); return [c[0], c[1] + 0.0007 * (1 + Math.sin(x * 45 - y * 30)), c[2]]; } }));

  // sealed correspondence
  k.tf(0.45, 0, -0.1, 0.25, () => sheet(k, M, 'letter', 0.15, 0.19, { nu: 20, nv: 24, base: 0.0006, seedOff: 2, deckle: 0.002, lift: (u, v, x, y) => 0.0006 * (1 + Math.sin(x * 40)) + 0.006 * smoothstep(0.75, 1, v) * smoothstep(0.3, 1, 1 - u) }));
  k.tf(0.5, 0, -0.17, -0.25, () => { k.m(M.paper[1], [0.95, 0.92, 0.88]); packet(k, 0.15, 0.1); seal(k, M, 0, 0.0042, -0.004, 0.014, 3); });
  k.tf(0.6, 0, -0.03, 0, () => stamp(k, M)); cyl(0.6, -0.03, 0.011, 0.085);
  k.m(M.seal); k.tf(0.63, 0.005, -0.14, 0.4, () => { k.rb(0, 0, 0, 0.01, 0.01, 0.085, 0.002, 2); k.ell(0, -0.0008, 0.043, 0.0055, 0.0042, 0.006, 10); });
  k.tf(0.27, 0, 0.25, 0.3, () => inkBottle(k, M)); cyl(0.27, 0.25, 0.023, 0.085);
  k.tf(0.68, 0, 0.2, 0.15, () => heroBook(k, M, 0.14, 0.04, 0.21, LT('#5a2a30'), { seed: 5 }));
  box(0.68, 0.2, 0.07, 0.105, 0.04, 0.15);

  // ---- upload
  const Mw = m4.compose(room.W(a.x, H, a.z), yaw + room.yaw);
  const batch = W.ctx.scene.add(k, { name: 'halls.hero_study.desk', matrix: Mw, layers: 'interior', castShadow: false, lightGroup: room.gid, maxDistance: 40 });
  room.addBatch(batch, 2);
  art.attach?.(batch);
  W.stats.tris += k.triangleCount; W.stats.verts += k.vcount;

  const ax = [Mw[0], 0, Mw[2]];
  const gain = 0.5, colr = [1.0, 0.62, 0.33];
  art.set(0, flame[0], flame[1], flame[2], 1);
  art.set(1, colr[0] * gain, colr[1] * gain, colr[2] * gain, 0.8);
  art.set(2, ax[0], ax[1], ax[2], 0.12);
  const wd = v3.norm([-0.75, 0.35, 0.55]);
  art.set(3, wd[0], wd[1], wd[2], 1.0);
  const n = Math.min(MAXOCC, occ.length);
  art.set(4, n, 1, 0, 0);
  const qa = Q.C(0.2), qb = Q.C(0.95);
  art.set(5, qa[0], qa[1], qa[2], 0.014); art.set(6, qb[0], qb[1], qb[2], 1);
  art.set(7, IW[0] - 0.01, IW[1] - 0.03, 0.05, 0.7);
  for (let i = 0; i < n; i++) { const o = occ[i]; art.set(8 + i * 2, o[0], o[1], o[2], o[3]); art.set(9 + i * 2, o[4], o[5], o[6], o[7]); }
  art.flush();

  // flame + the engine light that carries the same candle into the room
  const fw = room.W(toRoom(cd.flame[0] + cx, cd.flame[1], cd.flame[2] + cz));
  const fl = room.fxW('candle', fw, 0.0125, 0.04, { i: 0.8 });
  const lw = room.W(toRoom(...flame));
  const L1 = room.lightW(lw, { i: gain, r: 4.5, color: colr, size: 0.05, flicker: 0, vol: 0.2 });
  const fill = toRoom(cx - 0.2, 0.75, cz - 0.5);
  const L2 = room.light(fill[0], fill[1], fill[2], { i: 0.9, r: 4, color: [1, 0.62, 0.34], size: 0.5, flicker: 0.03, vol: 0 });
  room.candleItem(fw, [fl], [L1, L2]);
  let last = -1;
  room.updaters.push((dt, t) => {
    const on = L1.on > 0 ? room.level * W.gain : 0;
    const f = 1 + 0.05 * Math.sin(t * 11.3) * Math.sin(t * 7.1 + 1) + 0.03 * Math.sin(t * 23.0 + 2) + 0.03 * Math.sin(t * 3.1);
    L1.k = f;
    if (on === 0 && last === 0) return;
    last = on;
    art.data[3] = on; art.data[17] = f; art.flush();
  });
  room.stu = Object.assign(room.stu || {}, { desk: { IW, SH, flame, toRoom, tris: k.triangleCount } });
}

function fallback(room, toRoom, cx, cz, yaw) {
  const k = room.f, o = toRoom(0, 0, 0);
  room.build(k, o[0], o[1], o[2], yaw, (kk) => {
    kk.m('stu_walnut'); kk.rectXZ(TOP.x0 + 0.01, TOP.z0 + 0.01, TOP.x1 - 0.01, TOP.z1 - 0.01, 0);
    P.sheet(kk, 0.05, 0, -0.05, { rot: PI, w: 0.25, h: 0.33 });
    P.inkwell(kk, cx - 0.17, 0, cz - 0.07, { fine: true, dir: [-0.3, 1, 0.1] });
  });
  const p = toRoom(cx, 0, cz);
  room.candles(room.f, p[0], p[1], p[2], 0, (kk) => P.chamberstick(kk, 0, 0, 0), { light: 0.8, r: 4 });
}
