// Architecture of the Ravenclaw common room: drum wall, window embrasures, lunette dome, carpet.
import { Kit, TURN, v3, clamp, lerp, smoothstep as ss, PI, TAU, wallM, rng, noise2 } from '../kit.js';
import { bendToCircle, ringCourse } from '../arch.js';
import { grid, star3, wrapA } from './rav_geo.js';
import { atlasUV } from './rav_art.js';

export const RW = 11.38;      // inner wall face
export const YS = 7.9;        // dome springing on the piers
export const YA = 11.55;      // apex
const LC = 10.62, LW = 2.6;   // lunette crown and half width at the wall

export const domeY = (r) => YS + (YA - YS) * Math.pow(Math.max(0, 1 - Math.pow(Math.min(r, RW) / RW, 2.3)), 0.6);

/** Layout derived from the plan. */
export function makeLayout(room) {
  const wins = room.windows.slice().sort((a, b) => ((a.ang + TAU) % TAU) - ((b.ang + TAU) % TAU)).map((w) => ({ ...w, a: (w.ang + TAU) % TAU }));
  const n = wins.length || 11, step = TAU / n;
  const st = room.stairs.find((s) => s.kind === 'spiral') || { x: 6.47, z: 6.47, r: 2.1, a: -2.356, up: true, down: true, live: false, flights: [] };
  const sa = Math.atan2(st.z, st.x);
  // pier nearest the point opposite the stair
  let best = 0, bd = 9;
  wins.forEach((w, i) => { const d = Math.abs(wrapA(w.a + step / 2 - (sa + PI))); if (d < bd) { bd = d; best = i; } });
  const axis = wins.length ? wins[best].a + step / 2 : sa + PI;
  // re-index so that pier 0 holds the statue; bay i is the window at axis + (i - 0.5) * step ... keep simple lists
  const bays = [], piers = [];
  for (let i = 0; i < n; i++) {
    const w = wins[(best + 1 + i) % n];
    bays.push({ i, a: w.a, w, rel: (i + 0.5) * step });
    piers.push({ i, a: axis + i * step, rel: i * step });
  }
  const stairBay = bays.reduce((b, q) => (Math.abs(wrapA(q.a - sa)) < Math.abs(wrapA(b.a - sa)) ? q : b));
  stairBay.stair = true;
  const ca = Math.cos(axis), sn = Math.sin(axis);
  const L = {
    wins, bays, piers, n, step, st, sa, axis, stairBay,
    /** layout coords: u toward the statue, v to the right when facing the statue */
    P: (u, v) => [ca * u - sn * v, sn * u + ca * v],
    /** yaw facing layout direction (du,dv) */
    yaw: (du, dv) => Math.atan2(ca * du - sn * dv, sn * du + ca * dv),
    polar: (rel, r) => [Math.cos(axis + rel) * r, Math.sin(axis + rel) * r],
    at: (a, r) => [Math.cos(a) * r, Math.sin(a) * r],
    inward: (a) => Math.atan2(-Math.cos(a), -Math.sin(a)),
    outward: (a) => Math.atan2(Math.cos(a), Math.sin(a)),
  };
  return L;
}
// Facing +u = (ca, sn); screen right = forward x up = (-fz, fx) = (-sn, ca). Matches P.

/** Run fn in a frame on the wall at angle a (x along increasing angle, +z inward), optionally bent. */
export function onWall(k, room, a, y, fn, o = {}) {
  const R = o.r ?? RW, c = Math.cos(a), s = Math.sin(a), from = k.vcount, n0 = k.anchors.length;
  k.tm(wallM([c * R, y, s * R], -c, -s), () => fn(k));
  if (o.bend) {
    bendToCircle(k, from, room, a, R);
    for (let i = n0; i < k.anchors.length; i++) {
      const A = k.anchors[i], l = room.L(A.p), rad = l[0] * c + l[2] * s, t = -l[0] * s + l[2] * c, na = a + t / R;
      A.p = room.W(Math.cos(na) * rad, l[1], Math.sin(na) * rad); A.yaw -= t / R;
    }
  }
}

// ------------------------------------------------------------------ ceiling field
// lunette in bay coords: x across, z inward from RW along the bay axis
const lunC = (z) => LC - 0.13 * z - 0.02 * z * z;
const lunW = (z) => LW * (1 - 0.06 * z);
const lunS = (z) => YS - 0.4 - 0.5 * z; // springing sinks so the lunette closes cleanly
function lunY(x, z) {
  const w = lunW(z), q = x / w; if (q <= -1 || q >= 1) return -1e9;
  const s = lunS(z), c = lunC(z);
  return s + (c - s) * Math.sqrt(1 - q * q);
}
// point on the lunette section for parameter s in [-1,1]
function lunPt(s, z) {
  const ang = s * PI / 2, w = lunW(z), sp = lunS(z), c = lunC(z);
  return [Math.sin(ang) * w, sp + (c - sp) * Math.cos(ang)];
}
const zWall = (x) => RW - Math.sqrt(RW * RW - x * x);

let CEIL = null;
function ceilGeom() {
  if (CEIL) return CEIL;
  const NS = 28, NZ = 10;
  // find the s range visible at the wall
  const above = (s, z) => { const [x, y] = lunPt(s, z); return y - domeY(Math.hypot(x, RW - z)); };
  const wallZ = (s) => zWall(lunPt(s, 0)[0]);
  let lo = 0, hi = 1; for (let i = 0; i < 30; i++) { const m = (lo + hi) / 2; if (above(m, wallZ(m)) > 0) lo = m; else hi = m; }
  const sMax = lo;
  const cols = [];
  for (let i = 0; i <= NS; i++) {
    const s = lerp(-sMax, sMax, i / NS) * 0.9999;
    const z0 = wallZ(s);
    let a = z0, b = z0;
    if (above(s, z0) > 0) { while (above(s, b) > 0 && b < 8) b += 0.1; a = Math.max(z0, b - 0.1); for (let j = 0; j < 24; j++) { const m = (a + b) / 2; if (above(s, m) > 0) a = m; else b = m; } }
    cols.push({ s, z0, z1: a });
  }
  const tipR = RW - cols[NS / 2].z1;
  CEIL = { NS, NZ, cols, sMax, tipR, ringR: tipR - 0.35 };
  return CEIL;
}

export function ceilingY(L, x, z) {
  const r = Math.hypot(x, z); let y = domeY(r);
  if (r > 7) {
    const a = Math.atan2(z, x), rel = wrapA(a - L.bays[0].a), i = Math.round(rel / L.step), ba = L.bays[0].a + i * L.step;
    const c = Math.cos(ba), s = Math.sin(ba), d = x * c + z * s, t = -x * s + z * c;
    y = Math.max(y, lunY(t, RW - d));
  }
  return y;
}

function buildCeiling(room, L, hole) {
  const k = room.k, Gm = ceilGeom(), { NS, NZ, cols, ringR } = Gm;
  const toW = (a, x, y, z) => { const c = Math.cos(a), s = Math.sin(a), d = RW - z; return [c * d - s * x, y, s * d + c * x]; };
  const inHole = (p, m = 0) => hole && Math.hypot(p[0] - hole.x, p[2] - hole.z) < hole.r + m;
  const lunCol = (a, col, t) => { const z = lerp(col.z0, col.z1, t); const [x, y] = lunPt(col.s, z); return toW(a, x, t >= 1 ? domeY(Math.hypot(x, RW - z)) : y, z); };
  const emit = (nu, nv, fn, opt) => {
    const pts = []; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) pts.push(fn(i, j));
    const W = nu + 1;
    grid(k, nu, nv, (u, v, o, i, j) => { const p = pts[j * W + i]; o.x = p[0]; o.y = p[1]; o.z = p[2]; o.ao = p[3] ?? 1; o.s = p[4] ?? p[0]; o.t = p[5] ?? p[2]; },
      { face: [0, -1, 0], ...opt, skip: hole ? (i, j) => inHole(pts[j * W + i], -0.1) && inHole(pts[j * W + i + 1], -0.1) && inHole(pts[(j + 1) * W + i], -0.1) && inHole(pts[(j + 1) * W + i + 1], -0.1) : null });
  };
  const half = NS / 2;
  const ribProf = [[-0.11, -0.06], [-0.11, 0.03], [-0.07, 0.08], [-0.03, 0.1], [0, 0.13], [0.03, 0.1], [0.07, 0.08], [0.11, 0.03], [0.11, -0.06]];

  for (const b of L.bays) {
    // lunette vault
    k.m('rav_vault');
    emit(NS, NZ, (i, j) => {
      const t = j / NZ, p = lunCol(b.a, cols[i], t);
      const e = Math.min(t * (cols[i].z1 - cols[i].z0), (1 - t) * (cols[i].z1 - cols[i].z0));
      return [p[0], p[1], p[2], 0.7 + 0.3 * ss(0, 0.8, e), cols[i].s * 3.5 + b.i * 1.7, lerp(cols[i].z0, cols[i].z1, t)];
    });
    // web over the following pier: from this bay's centreline to the next
    const side = (a, sg) => { // boundary from springing -> tip -> ring, as [ang, r]
      const out = [];
      for (let m = 0; m <= half; m++) { const col = cols[half + sg * (half - m)]; const [x] = lunPt(col.s, col.z1); const d = RW - col.z1; out.push([a + Math.atan2(x, d), Math.hypot(x, d)]); }
      return out;
    };
    const A = side(b.a, 1), B = side(b.a + L.step, -1);
    const NU = 16, NV1 = 10, NV2 = 2;
    // rows: for m in 0..NV1 interpolate between groin points; then up to the ring
    const pick = (S, m) => { const f = (m / NV1) * half, i = Math.min(half - 1, f | 0), t = f - i; return [lerp(S[i][0], S[i + 1][0], t), lerp(S[i][1], S[i + 1][1], t)]; };
    k.m('rav_vault', [0.92, 0.95, 1]);
    emit(NU, NV1 + NV2, (i, j) => {
      const u = i / NU; let l, r;
      if (j <= NV1) { l = pick(A, j); r = pick(B, j); } else { const t = (j - NV1) / NV2; l = [b.a, lerp(A[half][1], ringR, t)]; r = [b.a + L.step, lerp(B[half][1], ringR, t)]; }
      const ang = lerp(l[0], r[0], u);
      const rad = lerp(l[1], r[1], u);
      const e = Math.min(u, 1 - u) * (r[0] - l[0]) * rad;
      return [Math.cos(ang) * rad, domeY(rad), Math.sin(ang) * rad, 0.72 + 0.28 * ss(0, 0.9, j > NV1 ? 9 : e + 0.1)];
    });

    // groin rib
    const groin = [];
    for (let i = 0; i <= NS; i++) groin.push(lunCol(b.a, cols[i], 1));
    const segs = splitOut(groin, (p) => inHole(p, 0.1));
    k.m('rav_trim');
    for (const sg of segs) k.sweep(ribProf, sg, { refFn: (i, p) => v3.norm([-p[0] * 0.06, -1, -p[2] * 0.06]), inside: [0, 0], crease: 50 });
    // wall rib over the lunette
    const wr = cols.map((c) => { const p = lunCol(b.a, c, 0); return [p[0] * 0.998, p[1], p[2] * 0.998]; });
    for (const sg of splitOut(wr, (p) => inHole(p, 0.1))) k.sweep(ribProf, sg, { refFn: (i, p) => v3.norm([-p[0], -4, -p[2]]), inside: [0, 0], crease: 50, scale: 1.2 });
    // meridian rib from the pier to the ring, and from the tip to the ring
    k.m('rav_gilt');
    const mer = (a, r0, r1, n = 10) => { const o = []; for (let i = 0; i <= n; i++) { const r = lerp(r0, r1, i / n); o.push([Math.cos(a) * r, domeY(r), Math.sin(a) * r]); } return o; };
    const thin = [[-0.06, -0.03], [-0.05, 0.03], [0, 0.06], [0.05, 0.03], [0.06, -0.03]];
    for (const sg of splitOut(mer(b.a + L.step / 2, RW, ringR, 12), (p) => inHole(p, 0.1))) k.sweep(thin, sg, { ref: [0, -1, 0], inside: [0, 0] });
    for (const sg of splitOut(mer(b.a, Gm.tipR, ringR, 2), (p) => inHole(p, 0.1))) k.sweep(thin, sg, { ref: [0, -1, 0], inside: [0, 0] });
    // boss at the lunette tip and a star on the web
    const tip = lunCol(b.a, cols[half], 1);
    if (!inHole(tip, 0.4)) { k.m('rav_bronze'); k.ball(tip[0], tip[1] - 0.1, tip[2], 0.16, 0.6, 10); k.turn(tip[0], tip[1] - 0.42, tip[2], 0.07, 0.3, TURN.finial.slice().reverse().map(([r, y]) => [r, 1 - y]), 8); }
    for (const off of [-0.32, 0.32]) {
      const r = ringR + 0.75, a = b.a + L.step * (0.5 + off * 0.75), p = [Math.cos(a) * r, domeY(r), Math.sin(a) * r];
      if (inHole(p, 0.5) || ceilingY(L, p[0], p[2]) > p[1] + 0.01) continue;
      const sl = (domeY(r - 0.1) - domeY(r + 0.1)) / 0.2, nrm = v3.norm([-Math.cos(a) * sl, -1, -Math.sin(a) * sl]);
      k.m('rav_gilt');
      k.along(v3.mad(p, nrm, -0.01), nrm, () => k.tf(0, 0, 0, [-PI / 2, 0, 0], () => star3(k, 8, 0.26, 0.06, 0.4, 0, 0.65)));
    }
  }

  // inner cap with the painted heavens
  const capR = ringR + 0.02, rot = L.axis;
  const cr = Math.cos(rot), sr = Math.sin(rot);
  k.m('rav_dome');
  const NR = 18, NA = 88;
  emit(NA, NR, (i, j) => {
    const a = (i / NA) * TAU, r = capR * Math.sin(((j / NR) * PI) / 2) ;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    // slight equalisation so the rim is not over-stretched
    const q = (r / capR) * 0.985, u = (Math.cos(a) * cr + Math.sin(a) * sr) * q, v = (-Math.cos(a) * sr + Math.sin(a) * cr) * q;
    return [x, domeY(r), z, 0.8 + 0.2 * ss(1, 0.9, j / NR), 0.5 + v * 0.5, 0.5 + u * 0.5];
  }, { raw: true, wrap: true });

  // moulded ring
  const y = domeY(ringR);
  k.m('rav_trim');
  const ringProf = [[ringR + 0.32, domeY(ringR + 0.32) + 0.05], [ringR + 0.3, y - 0.12], [ringR + 0.22, y - 0.2], [ringR + 0.12, y - 0.22], [ringR + 0.08, y - 0.3], [ringR - 0.08, y - 0.3], [ringR - 0.12, y - 0.2], [ringR - 0.22, y - 0.16], [ringR - 0.28, y - 0.06], [ringR - 0.3, domeY(ringR - 0.3) + 0.05]];
  const arcs = hole ? arcsOutside(ringR, hole, 0.2) : [[0, TAU]];
  for (const [a0, a1] of arcs) {
    const seg = Math.max(8, Math.round(((a1 - a0) / TAU) * 132));
    // profile runs from outside to inside underneath: outward normals of a bottom->top lathe... going inward along the underside faces down when reversed
    k.m('rav_trim'); k.lathe2(0, 0, 0, ringProf.slice().reverse(), { seg, fixed: true, arc: a1 - a0, phase: a0, crease: 40 });
    k.m('rav_gilt'); k.lathe2(0, 0, 0, [[ringR - 0.05, y - 0.295], [ringR, y - 0.33], [ringR + 0.05, y - 0.295]], { seg, fixed: true, arc: a1 - a0, phase: a0, crease: 80 });
    k.m('rav_bronze');
    k.lathe2(0, 0, 0, [[ringR + 0.14, y - 0.215], [ringR + 0.17, y - 0.24], [ringR + 0.2, y - 0.205]], { seg, fixed: true, arc: a1 - a0, phase: a0, crease: 80 });
  }
  // crown rose
  k.m('rav_bronze');
  k.lathe2(0, YA - 0.5, 0, [[0, 0], [0.08, 0.06], [0.12, 0.16], [0.08, 0.24], [0.2, 0.32], [0.45, 0.4], [0.7, 0.46], [0.75, 0.52]], { seg: 24, crease: 50, mod: (a, t, i) => (i > 4 ? 1 + 0.08 * Math.cos(a * 12) : 1) });
  k.m('rav_gilt');
  k.tf(0, YA - 0.06, 0, [PI / 2, 0, 0], () => star3(k, 16, 1.5, 0.12, 0.45, 0, 0.7));
  return Gm;
}

function splitOut(pts, bad) {
  const out = []; let cur = [];
  for (const p of pts) { if (bad(p)) { if (cur.length > 1) out.push(cur); cur = []; } else cur.push(p); }
  if (cur.length > 1) out.push(cur);
  return out;
}
export function arcsOutside(R, hole, m = 0) {
  const d = Math.hypot(hole.x, hole.z), hr = hole.r + m;
  if (d + hr < R || d - hr > R) return [[0, TAU]];
  const a = Math.atan2(hole.z, hole.x), h = Math.acos(clamp((d * d + R * R - hr * hr) / (2 * d * R), -1, 1));
  return [[a + h, a + TAU - h]];
}

// ------------------------------------------------------------------ windows
export const WIN = { hw: 1.7, h: 8.5, sill: 1.5, spring: 6.8, sx: 0.16, st: 0.12, depth: 0.26 };

function roundOutline(hw, spring, rise, n = 12, y0 = 0) {
  const o = [[-hw, y0]];
  for (let i = 0; i <= n * 2; i++) { const a = PI - (PI * i) / (n * 2); o.push([Math.cos(a) * hw, spring + Math.sin(a) * rise]); }
  o.push([hw, y0]);
  return o;
}

function windowKit(withSill = true) {
  const k = new Kit(6000); k.R = rng('ravwin');
  const { hw, spring, sx, st, depth } = WIN;
  const inner = roundOutline(hw + sx, spring, hw + st, 12, -0.02);
  // archivolt
  k.m('rav_trim');
  const head = inner.slice(1, -1);
  const prof = [[0, -0.05], [0, 0.03], [0.025, 0.065], [0.06, 0.075], [0.085, 0.05], [0.1, 0.03], [0.16, 0.03], [0.18, 0.08], [0.22, 0.11], [0.26, 0.11], [0.29, 0.07], [0.3, 0.0], [0.3, -depth]];
  // subdivide jambs for bending
  const jamb = (x) => [[x, -0.02], [x, spring]];
  const full = [...jamb(-hw - sx).slice(0, -1), ...head, ...jamb(hw + sx).reverse().slice(1)];
  k.archMould(full, prof, depth);
  // gilt bead in the hollow
  k.m('rav_gilt');
  k.mould(full, [[0.115, 0.03], [0.122, 0.055], [0.138, 0.055], [0.145, 0.03]], depth, { inside: [0.13, 0] });
  // hood mould over the head only
  k.m('rav_trim');
  const hood = [[-hw - sx, spring - 0.25], ...head, [hw + sx, spring - 0.25]];
  k.mould(hood, [[0.29, -0.1], [0.3, 0.1], [0.34, 0.16], [0.39, 0.17], [0.43, 0.1], [0.43, -depth]], depth, { inside: [0.36, -0.2] });
  // keystone
  const ky = spring + hw + st;
  k.slab([[-0.16, ky - 0.04], [-0.24, ky + 0.56], [0.24, ky + 0.56], [0.16, ky - 0.04]], 0.1, depth + 0.2, { bevel: 0.03 });
  k.m('rav_bronze'); k.tf(0, ky + 0.27, depth + 0.2, 0, () => star3(k, 8, 0.15, 0.05, 0.42, PI / 2, 0.7));
  // imposts and colonnettes
  for (const s of [-1, 1]) {
    const x = s * (hw + sx + 0.17);
    k.m('rav_trim');
    k.rb(x, spring, depth * 0.5 + 0.08, 0.54, 0.16, depth + 0.2, 0.03);
    k.rb(x, spring - 0.13, depth * 0.5 + 0.05, 0.44, 0.1, depth + 0.12, 0.02);
    // slender shaft in the splay
    const cx = s * (hw + 0.09), cz = depth * 0.6;
    k.m('rav_slate');
    k.cyl(cx, 0.16, cz, 0.055, 0.05, spring - 0.5, 10, 0);
    k.m('rav_bronze');
    k.lathe2(cx, -0.02, cz, [[0.09, 0], [0.09, 0.06], [0.07, 0.1], [0.075, 0.13], [0.055, 0.18]], { seg: 10 });
    k.lathe2(cx, spring - 0.36, cz, [[0.05, 0], [0.065, 0.03], [0.055, 0.06], [0.07, 0.14], [0.1, 0.2], [0.1, 0.26], [0, 0.26]], { seg: 10 });
    for (const yy of [2.2, 4.4]) k.lathe2(cx, yy, cz, [[0.05, 0], [0.07, 0.03], [0.07, 0.06], [0.05, 0.09]], { seg: 10 });
  }
  if (withSill) {
    k.m('rav_trim');
    const w = hw + sx + 0.36;
    // sill slab, subdivided for bending
    const path = []; for (let i = 0; i <= 8; i++) path.push([lerp(-w, w, i / 8), 0, 0]);
    k.sweep([[-0.16, -0.1], [-0.14, depth + 0.05], [-0.1, depth + 0.16], [-0.03, depth + 0.18], [0.0, depth + 0.15], [0.0, -0.1]], path, { ref: [0, 0, 1], inside: [-0.08, 0], caps: true });
    k.m('rav_gilt');
    k.sweep([[-0.2, depth - 0.25], [-0.19, depth - 0.2], [-0.16, depth - 0.2]], path.slice(1, -1), { ref: [0, 0, 1], inside: [-0.18, 0] });
  }
  return k;
}

// ------------------------------------------------------------------ main shell
export function buildShell(room, L, o) {
  const k = room.k, Gm = ceilGeom();
  const { hw, spring, sx, st, depth, sill } = WIN;
  const hole = o.hole; // {x,z,r} drum footprint for the ceiling
  const half = L.step / 2, HB = half * RW;

  // wall top along a bay
  const topAt = (x) => { // x = arc offset from bay centre
    const ph = x / RW, r = RW, t = Math.sin(ph) * r, d = Math.cos(ph) * r;
    return Math.max(YS, lunY(t, RW - d));
  };
  const innerO = roundOutline(hw + sx, spring, hw + st, 12, -0.02);
  const outerO = roundOutline(hw - 0.03, spring, hw - 0.03, 12, 0.02);

  const wk = windowKit(true);
  for (const b of L.bays) {
    const c = Math.cos(b.a), s = Math.sin(b.a);
    const map = (u, y) => { const a = b.a + u / RW, cc = Math.cos(a), ss2 = Math.sin(a); return [cc * RW, y, ss2 * RW, -cc, 0, -ss2]; };
    const pen = (u, y) => { k.occ(lerp(0.6, 1, ss(0, 1.2, y)) * lerp(1, 0.8, ss(8.5, 10.6, y))); k.dirt((1 - ss(0, 0.6, y)) * 0.2); };
    k.m('rav_stone');
    const holes = [{ pts: innerO.map(([x, y]) => [x, y + sill]) }];
    for (const e of o.extraHoles || []) { const du = wrapA(e.a - b.a) * RW; if (Math.abs(du) < HB + 3) holes.push({ pts: e.pts.map(([x, y]) => [x + du, y]) }); }
    k.wall(-HB, 0, HB, YS, holes, { step: 0.55, vstep: 1.3, map, pen });
    // tympanum above the springing
    const xs = []; const N = 40; for (let i = 0; i <= N; i++) xs.push(lerp(-HB, HB, i / N));
    for (const [x] of innerO) xs.push(x);
    xs.sort((p, q) => p - q);
    const winTop = (x) => { const q = x / (hw + sx); return Math.abs(q) < 1 ? sill + spring + (hw + st) * Math.sqrt(1 - q * q) : 0; };
    for (let i = 0; i < xs.length - 1; i++) {
      const x0 = xs[i], x1 = xs[i + 1]; if (x1 - x0 < 1e-4) continue;
      const xm = (x0 + x1) / 2, inW = Math.abs(xm) < hw + sx;
      const b0 = inW ? Math.max(YS, winTop(clamp(x0, -hw - sx + 1e-5, hw + sx - 1e-5))) : YS, b1 = inW ? Math.max(YS, winTop(clamp(x1, -hw - sx + 1e-5, hw + sx - 1e-5))) : YS;
      const t0 = Math.max(b0, topAt(x0) + 0.03), t1 = Math.max(b1, topAt(x1) + 0.03);
      if (t0 - b0 < 0.035 && t1 - b1 < 0.035) continue;
      const V = (x, y) => { pen(x, y); const m = map(x, y); return k.v(m[0], m[1], m[2], m[3], 0, m[5], x + b.i * 7, y); };
      const A = V(x0, b0), B = V(x1, b1), Cc = V(x1, (b1 + t1) / 2), D = V(x0, (b0 + t0) / 2), E = V(x1, t1), F = V(x0, t0);
      k.q(A, B, Cc, D); k.q(D, Cc, E, F);
    }
    k.pen();

    // reveals: straight tunnel outside, splay inside
    const straight = (x, y, z) => [c * (RW - z) - s * x, y + sill, s * (RW - z) + c * x];
    const bent = (x, y, z) => { const a = b.a + x / RW, r = RW - z; return [Math.cos(a) * r, y + sill, Math.sin(a) * r]; };
    const n = innerO.length;
    const strip = (P0, P1, ao0, ao1, mat = 'rav_trim') => {
      k.m(mat);
      let acc = 0; const base = k.vcount;
      for (let i = 0; i <= n; i++) {
        const ii = i % n, p = P0[ii], q = P1[ii];
        if (i) acc += v3.dist(P0[i - 1], p);
        const pr = P0[(ii - 1 + n) % n], nx = P0[(ii + 1) % n];
        let N3 = v3.norm(v3.cross(v3.sub(nx, pr), v3.sub(q, p)));
        const ctr = straight(0, 4, 0);
        if (v3.dot(N3, v3.sub(ctr, p)) < 0) N3 = v3.scale(N3, -1);
        const len = v3.dist(p, q);
        k.occ(ao0); k.v(p[0], p[1], p[2], N3[0], N3[1], N3[2], acc, 0);
        k.occ(ao1); k.v(q[0], q[1], q[2], N3[0], N3[1], N3[2], acc, len);
      }
      for (let i = 0; i < n; i++) { const a = base + i * 2; k.q(a, a + 2, a + 3, a + 1); }
      k.pen();
    };
    const O1 = outerO.map(([x, y]) => straight(x, y, -0.85)), O0 = outerO.map(([x, y]) => straight(x, y, -0.16));
    const I0 = innerO.map(([x, y]) => bent(x, y, depth));
    strip(O0, O1, 0.9, 0.85);
    strip(I0, O0, 1, 0.92);
    // backing so the gap between bent wall and straight tunnel is closed
    if (!b.stair) onWall(k, room, b.a, sill, () => k.put(wk), { bend: true });
    else onWall(k, room, b.a, sill, () => { k.m('rav_trim'); k.reveal(innerO, depth, innerO, 0, { closed: true, out: true }); }, { bend: true });
  }

  // skirting and a dado rail under the sills
  for (const [a0, a1] of o.wallCut ? arcsOutside(RW, o.wallCut, -0.1) : [[0, TAU]]) {
    k.m('rav_trim');
    ringCourse(k, RW, 0, [[0, 0.08], [0.22, 0.08], [0.25, 0.05], [0.3, 0.05], [0.34, 0]], a0, a1);
    k.m('rav_dado');
    ringCourse(k, RW, 0.34, [[0, 0.012], [0.92, 0.012]], a0, a1);
    k.m('rav_trim');
    ringCourse(k, RW, 1.24, [[0, 0.01], [0.03, 0.06], [0.08, 0.07], [0.1, 0.01]], a0, a1);
    // stiles dividing the dado into panels
    const n = Math.round(((a1 - a0) * RW) / 1.08);
    for (let i = 0; i <= n; i++) { const a = lerp(a0, a1, i / n); k.tf(Math.cos(a) * (RW - 0.02), 0.79, Math.sin(a) * (RW - 0.02), L.inward(a), () => k.bx(0, 0, 0, 0.07, 0.92, 0.04, 'zyY')); }
  }
  buildCeiling(room, L, hole);
  room.floorCol([{ x: L.st.x, z: L.st.z, r: L.st.r + 0.05 }]);

  // colliders
  const N = 48;
  for (let i = 0; i < N; i++) { const a0 = (i / N) * TAU, a1 = ((i + 1) / N) * TAU, r = RW + 0.2; room.colWall(Math.cos(a0) * r, Math.sin(a0) * r, Math.cos(a1) * r, Math.sin(a1) * r, 0, 6, 0.4); }
  return Gm;
}

/** Floor and carpet; built after the furniture so contact occlusion can be baked in. */
export function buildFloor(room, L, o) {
  const k = room.k, st = L.st, art = o.art;
  const fh = { x: st.x, z: st.z, r: st.r + 0.05 };
  const CR = o.carpetR || 10.4, RR = o.medR || 4.4, BW = 0.6;
  const inStair = (x, z, m = 0) => Math.hypot(x - fh.x, z - fh.z) < fh.r + m;
  // pull stray corners back under the drum wall
  const tuck = (q) => { const dx = q.x - fh.x, dz = q.z - fh.z, l = Math.hypot(dx, dz), m = fh.r + 0.2; if (l < m) { q.x = fh.x + (dx / l) * m; q.z = fh.z + (dz / l) * m; } };
  const ringMesh = (kk, r0, r1, nr, na, y, f, raw) => {
    const P = (i, j) => { const a = (i / na) * TAU, r = lerp(r0, r1, j / nr); return [Math.cos(a) * r, Math.sin(a) * r]; };
    grid(kk, na, nr, (u, v, q) => { const a = u * TAU, r = lerp(r0, r1, v), x = Math.cos(a) * r, z = Math.sin(a) * r; q.x = x; q.y = y; q.z = z; q.s = x; q.t = z; f(q, x, z, a, r); if (r1 > 6.5) tuck(q); },
      { face: [0, 1, 0], raw: !!raw, skip: r1 < 6.5 ? null : (i, j) => { const p = P(i + 0.5, j + 0.5); return inStair(p[0], p[1], 0.0); } });
  };
  const occ = (x, z) => { let a = lerp(0.6, 1, ss(0, 1.4, RW - Math.hypot(x, z))); if (o.floorAO) a *= o.floorAO(x, z); return a; };
  k.m('rav_floor');
  ringMesh(k, CR - 0.1, RW + 0.3, 4, 144, 0, (q, x, z) => { q.ao = occ(x, z); });
  const y = 0.012, ca = Math.cos(L.axis), sa = Math.sin(L.axis);
  const live = art && art.live, ak = live ? art.kit : k;
  // carpet field
  ak.m(live ? art.mat('field') : 'rav_carpet');
  const tile = live ? 1 / 3.6 : 1;
  ringMesh(ak, RR - 0.05, CR - BW + 0.02, 18, 160, y, (q, x, z) => {
    const a = occ(x, z); q.ao = a; q.s = (x * ca + z * sa) * tile; q.t = (-x * sa + z * ca) * tile;
    q.c = (0.93 + 0.07 * noise2(x * 0.25, z * 0.25, 3)) * (live ? lerp(0.55, 1, a) : 1);
  }, live);
  // border
  if (live) {
    ak.m(art.mat('border'));
    const uv = atlasUV('border', 2), reps = Math.round((TAU * (CR - BW / 2)) / (BW * 8)), per = 12;
    for (let i = 0; i < reps; i++) {
      const A0 = (i / reps) * TAU, A1 = ((i + 1) / reps) * TAU;
      grid(ak, per, 2, (u, v, q) => {
        const a = lerp(A0, A1, u), r = lerp(CR - BW, CR, v); q.x = Math.cos(a) * r; q.z = Math.sin(a) * r; q.y = y;
        q.s = lerp(uv[0], uv[2], u); q.t = lerp(uv[1], uv[3], v); const c = occ(q.x, q.z); q.ao = c; q.c = lerp(0.55, 1, c); tuck(q);
      }, { face: [0, 1, 0], raw: true, skip: (ii) => { const a = lerp(A0, A1, (ii + 0.5) / per); return inStair(Math.cos(a) * (CR - BW / 2), Math.sin(a) * (CR - BW / 2), 0.1); } });
    }
  } else {
    k.m('rav_border');
    ringMesh(k, CR - BW, CR, 2, 160, y, (q, x, z, a, r) => { q.ao = occ(x, z); q.s = a * CR; q.t = r - CR; });
    k.m('cloth', [0.22, 0.13, 0.05]);
    for (const [r0, r1] of [[CR - BW - 0.04, CR - BW], [CR - 0.07, CR - 0.03], [RR - 0.02, RR + 0.04]]) ringMesh(k, r0, r1, 1, 160, y + 0.003, (q, x, z) => { q.ao = occ(x, z); });
  }
  k.m('cloth', [0.02, 0.03, 0.08]);
  for (const [a0, a1] of arcsOutside(CR, { x: fh.x, z: fh.z, r: fh.r + 0.25 })) k.lathe2(0, 0, 0, [[CR, 0], [CR, y]], { seg: 150, fixed: true, arc: a1 - a0, phase: a0 });
  // central medallion echoing the dome
  ak.m(live ? art.mat('medallion') : 'rav_rug');
  ringMesh(ak, 0, RR, 14, 96, y + 0.002, (q, x, z) => { const u = (x * ca + z * sa) / RR, v = (-x * sa + z * ca) / RR; q.s = 0.5 + v * 0.497; q.t = 0.5 + u * 0.497; const c = occ(x, z); q.ao = c; if (live) q.c = lerp(0.55, 1, c); }, true);}
