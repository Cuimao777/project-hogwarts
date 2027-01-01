// The stepped passage from the landing up to the grounds.
import { TAU, clamp, lerp, sat, sstep, hash, n2, fbm3, strata, RK, Surf, Frame, M, wallCol, xz, TAG, addGround } from './util.js';
import * as K from './kit.js';

const { bx, archCurve, ring, jamb, rib } = K;

/** Dimensions of the stair well under the exit. The terrain is only opened within r=3 of the exit. */
export const WELL = { r: 2.9, core: 0.8, depth: 4.4, inHw: 1.4, inHead: 3.2 };

const riseOf = (hw, head) => Math.min(1.9, head * 0.45, hw * 0.95);

export function planPassage(C, H, Ba) {
  const P = H.passage.path.map((p) => p.slice()), hw = H.passage.width / 2, Hh = H.passage.height;
  const T = C.terrain;
  const segs = [];
  for (let i = 0; i < P.length - 1; i++) {
    const a = P[i], b = P[i + 1], dx = b[0] - a[0], dz = b[2] - a[2], L = Math.hypot(dx, dz);
    // frame: origin at a, +z runs uphill (toward b)
    segs.push({ i, a, b, L, F: new Frame(a[0], a[2], dx, dz), y0: a[1], y1: b[1], last: i === P.length - 2 });
  }
  // turning chambers
  const nodes = [];
  for (let i = 1; i < P.length - 1; i++) {
    const A = segs[i - 1], B = segs[i];
    const turn = Math.acos(clamp(A.F.fx * B.F.fx + A.F.fz * B.F.fz, -1, 1));
    const cut = clamp(hw / Math.tan(Math.max(0.3, (Math.PI - turn) / 2)) + 0.35, 2.4, 4.2);
    nodes.push({ i, p: P[i], cut, R: Math.hypot(cut, hw), turn });
    A.c1 = cut; B.c0 = cut;
  }
  segs[0].c0 = -Ba.pz + 0.4; // start inside the portal reveal
  const Pa = { P, segs, nodes, hw, H: Hh };

  for (const s of segs) {
    s.kind = s.i < 2 ? 'rock' : s.i < 4 ? 'mixed' : 'vault';
    const parts = []; // {s0,s1,y0,y1}
    s.hwAt = () => hw;
    if (!s.last) {
      const st = s.i === 0 ? Ba.stair0 : s.c0, en = s.L - s.c1, run = en - st, rise = s.y1 - s.y0;
      let nf = Math.max(1, Math.round(rise / 3.4)), land = 1.8;
      while (nf > 2 && rise / (run - land * (nf - 1)) > 0.6) { if (land > 1.4) land = 1.4; else nf--; }
      const fr = (run - land * (nf - 1)) / nf;
      let c = st, y = s.y0;
      if (s.i === 0) parts.push({ s0: 0, s1: st, y0: y, y1: y });
      for (let k = 0; k < nf; k++) {
        parts.push({ s0: c, s1: c + fr, y0: y, y1: y + rise / nf }); c += fr; y += rise / nf;
        if (k < nf - 1) { parts.push({ s0: c, s1: c + land, y0: y, y1: y }); c += land; }
      }
      s.v0 = s.c0; s.v1 = s.L - s.c1;
    } else {
      // The last leg stays under the turf and ends at the foot of the stair well.
      const gnd = (d, x = 0) => { const p = s.F.w(x, 0, d); return T.heightAt(p[0], p[2]); };
      s.gnd = gnd;
      s.top = s.y1 + 0.12;
      const foot = clamp(s.top - WELL.depth, s.y0, s.y0 + 3);
      s.c1 = Math.sqrt(WELL.r ** 2 - WELL.inHw ** 2);
      s.v0 = s.c0; s.v1 = s.L - s.c1; s.foot = foot;
      const rise = foot - s.y0, run = Math.max(0, rise) / 0.4, st = s.c0 + 1.0;
      if (rise > 0.3) parts.push({ s0: s.c0, s1: st, y0: s.y0, y1: s.y0 }, { s0: st, s1: st + run, y0: s.y0, y1: foot }, { s0: st + run, s1: s.v1, y0: foot, y1: foot });
      else { s.foot = s.y0; parts.push({ s0: s.c0, s1: s.v1, y0: s.y0, y1: s.y0 }); }
      s.y1 = s.foot;
      s.hwAt = (d) => lerp(hw, WELL.inHw, sstep(s.v1 - 9, s.v1 - 2, d));
    }
    s.parts = parts.filter((p) => p.s1 - p.s0 > 0.05);
    s.floor = (d) => { for (const p of s.parts) if (d <= p.s1) return d <= p.s0 ? p.y0 : lerp(p.y0, p.y1, (d - p.s0) / (p.s1 - p.s0)); return s.parts[s.parts.length - 1].y1; };
    // smoothed line for the vault, tabulated
    const n = Math.ceil(s.L / 0.5) + 1, tab = new Float32Array(n + 1);
    const f0 = s.parts[0].s0, f1 = s.parts[s.parts.length - 1].s1;
    for (let k = 0; k <= n; k++) { const d = k * 0.5; let a = 0; for (let q = -4; q <= 4; q++) a += s.floor(clamp(d + q * 0.7, Math.min(f0, s.v0) - 3, f1 + 3)); tab[k] = a / 9; }
    s.line = (d) => { const f = clamp(d / 0.5, 0, n - 0.001), k = f | 0; return lerp(tab[k], tab[k + 1], f - k); };
    if (s.last) {
      // keep the crown below the turf
      const cap = new Float32Array(n + 1);
      for (let k = 0; k <= n; k++) { const d = k * 0.5; cap[k] = Math.min(s.gnd(d), s.gnd(d, -2.5), s.gnd(d, 2.5)) - 0.7 - s.line(d); }
      const sm = cap.map((_, k) => { let m = 1e9; for (let q = -6; q <= 6; q++) m = Math.min(m, cap[clamp(k + q, 0, n)]); return m; });
      s.head = (d) => { const k = clamp(Math.round(d / 0.5), 0, n); return lerp(clamp(sm[k], WELL.inHead, 4.2), WELL.inHead, sstep(s.v1 - 9, s.v1 - 2, d)); };
    } else s.head = () => Hh;
    // mixed legs change from rock to masonry at one rib
    const len = s.v1 - s.v0;
    s.nr = Math.max(1, Math.round(len / (s.kind === 'rock' ? 9 : 5.2)));
    s.ribAt = (r) => s.v0 + 0.35 + ((len - 0.7) * r) / s.nr;
    s.split = s.kind === 'mixed' ? s.ribAt(Math.max(1, Math.round(s.nr * (s.i === 2 ? 0.6 : 0.3)))) : s.kind === 'rock' ? 1e9 : -1e9;
  }
  for (const n of nodes) n.h = segs[n.i].last ? 4.6 : 5.4;
  return Pa;
}

function profAt(hw, head, u) {
  // u 0..1 left foot -> crown -> right foot. returns [x,y,nx,ny] inward normal
  const rise = riseOf(hw, head), sp = head - rise, arc = Math.PI * (hw + rise) / 2, tot = 2 * sp + arc, d = u * tot;
  if (d < sp) return [-hw, d, 1, 0];
  if (d > sp + arc) return [hw, sp - (d - sp - arc), -1, 0];
  const a = Math.PI * (1 - (d - sp) / arc), c = Math.cos(a), s = Math.sin(a);
  const nx = -c / hw, ny = -s / rise, l = Math.hypot(nx, ny);
  return [c * hw, sp + s * rise, nx / l, ny / l];
}
const curveAt = (s, d) => { const hw = s.hwAt(d), head = s.head(d), r = riseOf(hw, head); return archCurve(hw, r, head - r); };

function segSurf(Pa, s, a, b, rock, mounts = []) {
  const len = b - a;
  // masonry: explicit rows so the springing is always a vertex line
  let prof = null, NU = 26;
  if (!rock) {
    const nw = 4, na = 16; prof = [];
    for (let i = 0; i < nw; i++) prof.push([-1, i / nw]);
    for (let i = 0; i <= na; i++) prof.push([0, i / na]);
    for (let i = nw - 1; i >= 0; i--) prof.push([1, i / nw]);
    NU = prof.length - 1;
  }
  const NV = Math.max(2, Math.round(len / (rock ? 0.45 : 1.0)));
  const S = new Surf(NU, NV), UV = rock ? null : new Float32Array((NU + 1) * (NV + 1) * 2), TN = rock ? null : [0, 0, 1];
  const slope = (s.line(b) - s.line(a)) / Math.max(1, len), sl = Math.hypot(1, slope);
  if (TN) { TN[1] = slope / sl; TN[2] = 1 / sl; }
  let run = 0, prev = s.line(a);
  for (let j = 0; j <= NV; j++) {
    const d = a + (j / NV) * len, base = s.line(d), head = s.head(d), fl = s.floor(d), hw = s.hwAt(d);
    const ends = sstep(0, 2.2, d - a) * sstep(0, 2.2, b - d);
    if (j) { run += Math.hypot(len / NV, base - prev); prev = base; }
    const rise = riseOf(hw, head), sp = head - rise;
    let arc = 0, px = -hw, py = sp;
    for (let i = 0; i <= NU; i++) {
      let x, y, nx, ny;
      if (rock) [x, y, nx, ny] = profAt(hw, head, i / NU);
      else {
        const [sd, t] = prof[i];
        if (sd) { x = sd * hw; y = t * sp; nx = -sd; ny = 0; }
        else { const an = Math.PI * (1 - t), c = Math.cos(an), sn = Math.sin(an); x = c * hw; y = sp + sn * rise; nx = -c / hw; ny = -sn / rise; const l = Math.hypot(nx, ny); nx /= l; ny /= l; arc += Math.hypot(x - px, y - py); px = x; py = y; }
      }
      let Y = base + y;
      if (i === 0 || i === NU) Y = Math.min(fl, base) - 0.5;
      let disp = 0, cav = 0, rnd = 0.5;
      if (rock && ends > 0) {
        const w = s.F.w(x, Y, d);
        const rel = strata(w[0], w[1], w[2], 1.5, 5, 0.25); cav = RK[0] * ends; rnd = lerp(0.5, RK[1], ends);
        disp = Math.max((0.45 + fbm3(w[0] / 4, w[1] / 3, w[2] / 4, 2) * 1.1 + rel * 0.6) * ends, -0.1 * ends); // outward
        // flatten the wall where a torch is fixed
        for (const m of mounts) if (Math.sign(x) === m.sd) disp = lerp(disp, 0.12, sstep(1.6, 0.6, Math.hypot(d - m.d, (Y - m.y) * 0.8)));
      }
      const k = S.set(i, j, x - nx * disp, Y - ny * disp, d);
      if (UV) {
        const [sd] = prof[i];
        // courses rake with the stair; u is measured along the slope so joints stay square
        const v = sd < 0 ? Y - base : sd > 0 ? 2 * sp + arc - (Y - base) : sp + arc;
        UV[k * 2] = run + s.i * 31; UV[k * 2 + 1] = v;
      }
      const foot = sstep(1.2, -0.2, y), crown = sstep(head - 1.5, head, y);
      S.attr(k, clamp(1 - foot * 0.35 - crown * 0.15 - cav * 0.3, 0.4, 1), (rock ? 1.0 + rnd * 0.2 : 1) * (1 - crown * 0.12), s.i < 3 ? 0.15 * sat(n2(d / 3, s.i, 2) + 0.3) + foot * 0.1 : foot * 0.1, 0);
    }
  }
  // In this frame +z is uphill; u goes -x -> +x over the top. At the left wall du=+y, dv=+z: cross = +x (inward).
  if (rock) S.cavity(1, 0.8, 0.4);
  S.rock = rock; S.a = a; S.b = b; S.UV = UV; S.TN = TN;
  return S;
}

/** Torch stations of a leg. */
function stations(s) {
  const len = s.v1 - s.v0, bays = [], out = [];
  for (let r = 0; r < s.nr; r++) bays.push((s.ribAt(r) + s.ribAt(r + 1)) / 2);
  const want = len > 15 && !s.last ? 2 : 1;
  for (let t = 0; t < want; t++) {
    let d = s.v0 + (len * (t + 0.5 + (want === 1 ? 0.1 : 0))) / want;
    if (bays.length) d = bays.reduce((b, q) => (Math.abs(q - d) < Math.abs(b - d) ? q : b), bays[0]);
    out.push({ d, sd: (t + s.i) % 2 ? 1 : -1, y: s.floor(d) + 1.9 });
  }
  return out;
}

export function buildPassage(C, Pa, Ba) {
  const surfs = Pa.segs.map((s) => {
    const out = [];
    const m = clamp(s.split, s.v0, s.v1);
    s.st = stations(s);
    if (m > s.v0 + 0.5) out.push(segSurf(Pa, s, s.v0, m, true, s.st));
    if (m < s.v1 - 0.5) out.push(segSurf(Pa, s, m, s.v1, false));
    return out;
  });
  const groups = [[0, 1, 2], [3, 4], [5, 6]];
  for (let i = 7; i < Pa.segs.length; i++) groups[2].push(i);
  groups.forEach((G, gi) => {
    C.each('harbour_passage' + gi, (g, lod) => {
      for (const i of G) {
        if (i >= Pa.segs.length) continue;
        buildSeg(C, g, Pa, Pa.segs[i], surfs[i], lod);
        const n = Pa.nodes.find((q) => q.i === i + 1); if (n) chamber(C, g, Pa, n, lod);
      }
    }, { dists: [40, 120], layers: 'interior', max: gi === 2 ? 260 : 200, castShadow: gi === 2, shadowDistance: 80 });
  });
}

function buildSeg(C, g, Pa, s, surfs, lod) {
  const hw = Pa.hw, rocky = s.kind !== 'vault';
  s.F.push(g);
  // ---- floor
  s.parts.forEach((p, k) => {
    const run = p.s1 - p.s0, rise = p.y1 - p.y0, e = rocky ? 0.9 : 0.1;
    if (rise > 0.05) {
      g.at(0, p.y0, p.s0, Math.PI);
      g.mat(M('steps')).tint(s.i < 2 ? 0.88 : 0.95);
      K.flight(g, (hw + e) * 2, rise, run, { riser: 0.185, seed: s.i * 10 + k, k: 4, wear: 0.03 });
      g.tint(1); g.pop();
      C.ramp([0, p.y0, p.s0], [0, p.y1, p.s1], hw * 2, TAG);
    } else {
      g.mat(M('flags')).floor(-hw - e, p.s0, hw + e, p.s1, p.y0);
      C.solid(-hw, p.y0 - 1, p.s0, hw, p.y0, p.s1, TAG);
    }
  });
  // ---- vault
  const cave = M('tunnelrock'), wall = s.kind === 'vault' ? M('ashlar') : M('course');
  for (const S of surfs) {
    g.mat(S.rock ? cave : wall);
    if (S.rock) S.emit(g, { step: [1, 2, 3][lod], stepV: [1, 2, 4][lod], facet: lod ? 0 : 0.4 });
    else S.emit(g, { step: lod === 2 ? 2 : 1, stepV: [1, 2, 4][lod], uv: (i, j) => { const k = (j * S.W + i) * 2; return [S.UV[k], S.UV[k + 1]]; }, tan: () => [0, S.TN[1], S.TN[2], -1] });
  }

  if (s.i === 0) {
    // bulkhead closing the back of the tall portal reveal
    const base = s.line(s.v0), f = curveAt(s, s.v0);
    g.at(0, base, s.v0 + 0.3, Math.PI);
    g.mat(M('course')).ao(0.8);
    K.archWall(g, -3.4, 3.4, -1.5, 8, [{ x: 0, y0: -1.5, f }], 0, 12);
    g.ao(1); g.mat(M('dressed')); ring(g, f, 0.5, -0.3, 0.2, { n: 13, seed: 61, key: true, cheap: true });
    for (const sd of [-1, 1]) jamb(g, sd, hw, 0.5, -1, f.spring, -0.3, 0.2, { course: 0.7 });
    g.pop();
  }
  // ---- ribs
  const nr = s.nr;
  for (let r = 0; r <= nr; r++) {
    const d = s.ribAt(r), end = r === 0 || r === nr, split = Math.abs(d - s.split) < 0.01;
    if (s.kind === 'rock' && !end && r % 2 === 0) continue;
    if ((s.i === 0 && r === 0) || (s.last && r === nr)) continue;
    const base = s.line(d), f = curveAt(s, d), rk = d <= s.split + 0.01;
    g.at(0, base, d);
    g.mat(M('dressed')).tint(0.9 + hash(r, s.i) * 0.12);
    K.stoneRib(g, f, split ? 0.9 : end ? 0.7 : 0.55, end || split ? 0.3 : 0.22, { y0: -1.2, out: rk ? 0.9 : 0.3, seed: s.i * 20 + r, n: 13 });
    if (rk) { g.mat(M('block')).ao(0.8); g.sweep(K.archPath(f, g.L(12, 8, 6), -1.2, 0.7), [[1.6, -0.25], [0, -0.25], [0, 0.25], [1.6, 0.25]]); g.ao(1); }
    if (lod === 0 && !rk) for (const sd of [-1, 1]) { const pr = (end ? 0.3 : 0.22) + 0.07, hw2 = (end ? 0.35 : 0.275) + 0.06; bx(g, sd * (f.hw - pr), f.spring - 0.22, -hw2, sd * (f.hw + 0.1), f.spring, hw2, 0.04, ''); }
    g.tint(1); g.pop();
  }
  // raking plinth in the built stretches
  if (lod < 2) for (const S of surfs) {
    if (S.rock) continue;
    g.mat(M('dressed')).tint(0.85);
    const n = Math.ceil((S.b - S.a) / 1.0);
    for (let k = 0; k < n; k++) {
      const a = lerp(S.a, S.b, k / n), b = lerp(S.a, S.b, (k + 1) / n), ya = s.line(a), yb = s.line(b), wa = s.hwAt(a), wb = s.hwAt(b), h = 0.75;
      for (const sd of [-1, 1]) {
        const A = [sd * (wa - 0.1), ya - 1, a], B = [sd * (wb - 0.1), yb - 1, b], Cc = [sd * (wb - 0.1), yb + h, b], D = [sd * (wa - 0.1), ya + h, a];
        const E = [sd * wb, yb + h + 0.1, b], Fq = [sd * wa, ya + h + 0.1, a];
        if (sd > 0) { g.quad(A, B, Cc, D); g.quad(D, Cc, E, Fq); } else { g.quad(B, A, D, Cc); g.quad(Cc, D, Fq, E); }
      }
    }
    g.tint(1);
  }
  // torches: one or two per leg
  for (const { d, sd, y } of s.st) {
    g.wall(sd * s.hwAt(d), y, d, -sd, 0);
    if (d < s.split) { g.move(0, 0, -0.1); g.mat(M('iron')).box(-0.03, -0.15, -1.2, 0.03, -0.09, 0); }
    K.torch(C, 0, 0, 0, { s: 1.05, k: 0.45, i: 26, r: 16, out: 1.6, size: 0.8 });
    g.pop();
  }
  // ---- wall colliders
  if (C.rec) for (const p of s.parts) {
    const a = Math.max(p.s0, s.i === 0 ? 4.4 : s.v0 - 0.3), b = Math.min(p.s1, s.v1 + (s.last ? 0 : 0.3)); if (b <= a) continue;
    const n = s.last ? Math.ceil((b - a) / 3) : 1;
    for (let k = 0; k < n; k++) {
      const q0 = lerp(a, b, k / n), q1 = lerp(a, b, (k + 1) / n), w = Math.min(s.hwAt(q0), s.hwAt(q1));
      for (const sd of [-1, 1]) C.solid(sd * (w - 0.05), p.y0 - 1, q0, sd * (w + 1.2), p.y1 + 4, q1, TAG);
    }
  }
  g.pop();
}

function chamber(C, g, Pa, n, lod) {
  const A = Pa.segs[n.i - 1], B = Pa.segs[n.i], hw = Pa.hw, R = n.R, y = n.p[1];
  const rocky = A.kind === 'rock';
  g.at(n.p[0], y, n.p[2]);
  const outs = [{ a: Math.atan2(-A.F.fx, -A.F.fz), f: curveAt(A, A.v1), dy: A.line(A.v1) - y }, { a: Math.atan2(B.F.fx, B.F.fz), f: curveAt(B, B.v0), dy: B.line(B.v0) - y }].sort((p, q) => p.a - q.a);
  const half = Math.asin(hw / R);
  const spring = Math.max(...outs.map((o) => o.f.spring + o.f.rise + o.dy)) - 0.9;
  const H = Math.max(n.h, spring + 1.6);
  const mat = rocky ? M('tunnelrock') : n.i > 4 ? M('ashlar') : M('course');
  {
    // floor disc clipped at the head of the arriving flight
    const poly = [], m = g.L(24, 14, 8), rr = R + 0.3;
    for (let k = 0; k < m; k++) {
      const a = (k / m) * TAU; let x = Math.sin(a) * rr, z = Math.cos(a) * rr;
      const back = -(x * A.F.fx + z * A.F.fz) - n.cut; if (back > 0) { x += A.F.fx * back; z += A.F.fz * back; }
      poly.push([x, -z]);
    }
    g.mat(M('flags')); g.frame([0, 0, 0], [1, 0, 0], [0, 0, -1], [0, 1, 0]); g.fill(poly, 0); g.pop();
  }
  if (C.rec) {
    // floor disc, stopping at the head of the arriving flight
    const [cx, , cz] = n.p, rr = R + 0.3;
    addGround(C, 'chamber' + n.i, [cx - rr, cz - rr, cx + rr, cz + rr], (x, z) => {
      const dx = x - cx, dz = z - cz;
      if (dx * dx + dz * dz > rr * rr || -(dx * A.F.fx + dz * A.F.fz) > n.cut - 0.02) return -Infinity;
      return y;
    });
  }
  const P = (a, r, h) => [Math.sin(a) * r, h, Math.cos(a) * r];
  g.mat(mat);
  const rows = g.L(6, 4, 3);
  const col = (a, y0, r0 = R) => { const c = [P(a, r0, y0)]; const y1 = Math.max(y0, spring); c.push(P(a, r0, y1)); for (let k = 1; k <= rows; k++) { const th = (k / rows) * Math.PI / 2, r = r0 * Math.cos(th); c.push(P(a, Math.max(r, 0.001), Math.max(y1, spring + (H - spring) * Math.sin(th)))); } return c; };
  const N = (p) => { const r = Math.hypot(p[0], p[2]) || 1, up = Math.min(1, Math.max(0, p[1] - spring) / (H - spring)); const h = Math.sqrt(Math.max(0, 1 - up * up)); return [(-p[0] / r) * h, -up, (-p[2] / r) * h]; };
  const strip = (c0, c1, u0, u1) => {
    let acc0 = c0[0][1] + y;
    for (let k = 0; k < c0.length - 1; k++) {
      const a = c0[k], b = c1[k], c = c1[k + 1], d = c0[k + 1];
      const l = Math.max(Math.hypot(d[0] - a[0], d[1] - a[1], d[2] - a[2]), Math.hypot(c[0] - b[0], c[1] - b[1], c[2] - b[2]));
      if (l < 1e-4) continue;
      const ao = (p) => (p[1] < 0.1 ? 0.65 : 1 - 0.2 * sat((p[1] - spring) / 2));
      g.ao(ao(a)); const i = g.v(...a, ...N(a), -u0, acc0); g.ao(ao(b)); g.v(...b, ...N(b), -u1, acc0); g.ao(ao(c)); g.v(...c, ...N(c), -u1, acc0 + l); g.ao(ao(d)); g.v(...d, ...N(d), -u0, acc0 + l);
      g.qi(i, i + 3, i + 2, i + 1);
      acc0 += l;
    }
    g.ao(1);
  };
  let widest = null;
  for (let o = 0; o < 2; o++) {
    const o0 = outs[o], o1 = outs[1 - o];
    const a0 = o0.a + half; let a1 = o1.a - half; while (a1 < a0) a1 += TAU;
    const span = a1 - a0, m = Math.max(1, Math.ceil((span * R) / g.L(0.7, 1.4, 2.5)));
    if (!widest || span > widest.span) widest = { span, mid: (a0 + a1) / 2 };
    for (let k = 0; k < m; k++) {
      const p = a0 + (span * k) / m, q = a0 + (span * (k + 1)) / m;
      strip(col(p, -0.6), col(q, -0.6), p * R, q * R);
    }
    if (C.rec) { const mc = Math.max(1, Math.ceil(span / 0.5)); for (let k = 0; k < mc; k++) { const p = P(a0 + (span * k) / mc, R + 0.4, 0), q = P(a0 + (span * (k + 1)) / mc, R + 0.4, 0); wallCol(C, xz(g.tp(...p)), xz(g.tp(...q)), y - 1, y + 4, 0.8); } }
    const mm = g.L(10, 6, 4);
    const ch = (t) => { const x = lerp(-hw, hw, t); return { ang: o0.a + Math.atan2(x, n.cut), r: Math.hypot(x, n.cut), y: o0.f.top(clamp(x, -hw + 1e-3, hw - 1e-3)) + o0.dy }; };
    for (let k = 0; k < mm; k++) {
      const p = ch(k / mm), q = ch((k + 1) / mm);
      const mk = (c) => { const cc = col(c.ang, c.y, R); cc[0] = P(c.ang, c.r, c.y - 0.05); cc[1] = P(c.ang, lerp(c.r, R, 0.5), Math.max(c.y, spring)); return cc; };
      strip(mk(p), mk(q), p.ang * R, q.ang * R);
    }
  }
  if (!rocky && lod < 2) {
    g.mat(M('dressed'));
    for (let k = 0; k < 6; k++) {
      const a = widest.mid + (k / 6) * TAU; if (outs.some((o) => Math.abs(Math.atan2(Math.sin(a - o.a), Math.cos(a - o.a))) < half + 0.12)) continue;
      const pts = []; for (let r = 0; r <= 6; r++) { const th = (r / 6) * 1.45; pts.push(P(a, R * Math.cos(th) - 0.05, spring + (H - spring) * Math.sin(th) - 0.05)); } g.tube(pts, 0.13, 5);
      const c = P(a, R, spring); g.at(c[0], c[1], c[2], a + Math.PI); g.taper(0, 0.05, -0.5, 0.05, 0.2, 0.2, 0.4, 0.45, 0.1, 0, 'Yy'); g.pop();
    }
    g.lathe([[0, H - 0.35], [0.35, H - 0.25], [0.45, H + 0.05]], { seg: 8 });
  }
  const w = P(widest.mid, R - 0.02, 0);
  g.wall(w[0], 2.0, w[2], -Math.sin(widest.mid), -Math.cos(widest.mid));
  if (n.i % 2) K.wallLantern(C, 0, 0.3, 0, { s: 1.3, out: 0.6, i: 24, r: 14, dz: 0.8 });
  else K.torch(C, 0, 0, 0, { s: 1.1, k: 0.45, i: 24, r: 14, out: 1.4 });
  g.pop();
  if (widest.span * R > 5 && lod < 2) {
    const b = P(widest.mid + 0.45, R - 0.45, 0);
    if (n.i % 2) { g.at(b[0], 0, b[2], widest.mid + 0.45 + Math.PI); g.mat(M('dressed')); bx(g, -0.9, 0.38, -0.25, 0.9, 0.5, 0.25, 0.03, ''); for (const s of [-0.6, 0.6]) g.box(s - 0.12, 0, -0.2, s + 0.12, 0.38, 0.2, 'yY'); C.solid(-0.9, 0, -0.25, 0.9, 0.5, 0.25, TAG); C.anchor('harbour_bench_' + n.i, 0, 0, 0.05, ['seat', 'harbour'], { extra: { kind: 'bench', height: 0.5 } }); g.pop(); }
    else {
      K.barrel(C, b[0], 0, b[2], 0.95);
      const c = P(widest.mid + 0.45 + 0.85 / R, R - 0.5, 0); K.crate(C, c[0], 0, c[2], 0.9, widest.mid + 0.9);
    }
    if (!rocky && n.i % 2 === 0 && widest.span * R > 7) {
      const a = widest.mid - 1.9 / R, c = P(a, R - 0.42, 0);
      g.at(c[0], 0, c[2], a + Math.PI); g.mat(M('dressed')); bx(g, -0.9, 0.38, -0.25, 0.9, 0.5, 0.25, 0.03, ''); for (const s of [-0.6, 0.6]) g.box(s - 0.12, 0, -0.2, s + 0.12, 0.38, 0.2, 'yY');
      C.solid(-0.9, 0, -0.25, 0.9, 0.5, 0.25, TAG); C.anchor('harbour_bench_' + n.i, 0, 0, 0.05, ['seat', 'harbour'], { extra: { kind: 'bench', height: 0.5 } }); g.pop();
    }
  }
  if (n.i === 3) C.anchor('harbour_passage_rest', 0, 0, 0, ['harbour', 'passage']);
  g.pop();
}

/** Walkable centre line of the built passage, for the nav edge. */
export function passageLine(Pa) {
  const pts = [];
  for (const s of Pa.segs) {
    if (s.i > 0) pts.push(s.a.slice());
    for (const p of s.parts) { if (p.s0 > 0.1) pts.push(s.F.w(0, p.y0, p.s0)); pts.push(s.F.w(0, p.y1, p.s1)); }
  }
  return pts;
}
