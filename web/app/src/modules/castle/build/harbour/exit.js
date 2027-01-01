// Where the passage breaks ground. The terrain is opened only within 3 m of the exit, so the last
// climb is a winding stair in a round well, crowned by a small gatehouse with doors onto the paths.
import { TAU, clamp, lerp, sstep, hash, rng, boulder, M, wallCol, xz, TAG, addGround } from './util.js';
import * as K from './kit.js';
import * as L from '../kitlib.js';
import * as KP from '../../kit/parts.js';
import { opening } from '../../kit/arch.js';
import { WELL } from './passage.js';

const { bx, archCurve, ring, jamb, soffit } = K;
const wrapA = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const modA = (a) => ((a % TAU) + TAU) % TAU;
const P = (a, r, h) => [Math.sin(a) * r, h, Math.cos(a) * r];

/** Quad facing along hint n. */
function face(g, a, b, c, d, n) {
  const ux = c[0] - a[0], uy = c[1] - a[1], uz = c[2] - a[2], vx = d[0] - b[0], vy = d[1] - b[1], vz = d[2] - b[2];
  const k = (uy * vz - uz * vy) * n[0] + (uz * vx - ux * vz) * n[1] + (ux * vy - uy * vx) * n[2];
  if (k >= 0) g.quad(a, b, c, d); else g.quad(d, c, b, a);
}
const UP = [0, 1, 0], DN = [0, -1, 0];
const tang = (a, s = 1) => [Math.cos(a) * s, 0, -Math.sin(a) * s];

export function planExit(C, H, Pa) {
  const s = Pa.segs[Pa.segs.length - 1], e = H.exit, nav = C.nav;
  const back = Math.atan2(-s.F.fx, -s.F.fz);
  const outs = [];
  if (nav?.edges) {
    const seen = new Set();
    const visit = (id, depth) => {
      seen.add(id);
      for (const ed of nav.adj?.get(id) || []) {
        if (ed.kind !== 'outdoor') continue;
        const oid = ed.a === id ? ed.b : ed.a; if (seen.has(oid)) continue;
        const o = nav.getNode(oid); if (!o) continue;
        let pts = [nav.getNode(ed.a).pos, ...(ed.points || []), nav.getNode(ed.b).pos]; if (ed.a !== id) pts = pts.reverse();
        const far = pts.find((p) => Math.hypot(p[0] - e[0], p[2] - e[2]) > 3);
        if (!far) { if (depth < 2) visit(oid, depth + 1); continue; }
        outs.push({ a: Math.atan2(far[0] - e[0], far[2] - e[2]), main: oid.startsWith('harbour_walk'), to: far, edge: ed.id });
      }
    };
    visit('ext:harbour_exit', 0);
  }
  if (!outs.some((o) => o.main)) { const w = C.plan.pathById?.harbour_walk?.points?.[1] || [e[0] + 22, e[2] + 20]; outs.push({ a: Math.atan2(w[0] - e[0], w[1] - e[2]), main: true }); }
  outs.sort((p, q) => q.main - p.main);

  const hole = C.plan.terrainHoles?.find((h) => h.id === 'harbour_exit');
  const Rw = Math.min(WELL.r, (hole?.radius || 3) - 0.1), Rc = WELL.core, R = 4.3, t = 0.9;
  const doors = [];
  for (const o of outs) {
    const hw = o.main ? 1.5 : 1.1;
    if (doors.some((d) => Math.abs(wrapA(d.a - o.a)) < Math.asin((d.hw + 1.0) / (R + t)) + Math.asin((hw + 0.8) / (R + t)))) continue;
    doors.push({ a: o.a, hw, head: o.main ? 3.5 : 2.9, main: o.main, edge: o.edge });
  }
  const y = s.top, D = y - s.foot;
  // winding stair: choose the hand that lands nearest the main door
  const rw = (Rw + Rc) / 2 + 0.1, inHalf = Math.asin(WELL.inHw / Rw);
  const sweep = clamp(D / 0.6 / rw, 2.5, TAU - 2 * inHalf - 0.9);
  const p0 = inHalf + 0.25, p1 = p0 + sweep;
  const clear = 2.6; // headroom kept under the landing slab
  const po = p0 + sweep * clamp(1 - clear / D, 0, 1); // the well is open from here to p1
  const score = (sg) => { const q = modA(sg * (doors[0].a - back) - p1); return q < TAU - (p1 - po) - 0.4 ? q : 10 + q; };
  const sg = score(1) <= score(-1) ? 1 : -1;
  const X = { s, e, y, D, Rw, Rc, R, t, doors, back, sg, p0, p1, po, sweep, rw, inHalf, wallH: 6.0, domeH: 1.8, slab: 0.45 };
  X.ang = (p) => back + sg * p;
  X.prog = (a) => modA(sg * (a - back));
  X.hAt = (p) => -D + D * clamp((p - p0) / sweep, 0, 1);
  X.w = (p, r, h) => { const q = P(X.ang(p), r, h); return [e[0] + q[0], y + h, e[2] + q[2]]; };
  // nav: up the winding and out to a landing point inside the main door
  X.line = [];
  for (let k = 0; k <= 10; k++) { const p = lerp(p0 - 0.2, p1 + 0.25, k / 10); X.line.push(X.w(p, rw, X.hAt(p))); }
  const md = doors[0].a;
  X.stand = [e[0] + Math.sin(md) * (R - 0.9), y, e[2] + Math.cos(md) * (R - 0.9)];
  // walk round the gallery from the stair head to the door
  const a1 = X.ang(p1 + 0.25), da = wrapA(md - a1), n = Math.ceil(Math.abs(da) / 0.5);
  for (let k = 1; k < n; k++) { const a = a1 + (da * k) / n, r = lerp(rw, (Rw + R) / 2, sstep(0, 0.4, k / n)); X.line.push([e[0] + Math.sin(a) * r, y, e[2] + Math.cos(a) * r]); }
  return X;
}

export function buildExit(C, X, Pa) {
  C.each('harbour_exit', (g, lod) => {
    g.at(X.e[0], X.y, X.e[2]);
    well(C, g, X, lod);
    hall(C, g, X, lod);
    g.pop();
  }, { dists: [70, 260] });
  ground(C, X);
}

/** Walkable surfaces of the well and hall. */
function ground(C, X) {
  const col = C.collision; if (!col) return;
  const cw = col.world || col, { e, y, D, Rw, Rc, R, p0, p1, po } = X, lim = R + 0.6;
  const fn = (x, z, maxY) => {
    const dx = x - e[0], dz = z - e[2];
    if (dx > lim || dx < -lim || dz > lim || dz < -lim) return -Infinity;
    const r = Math.hypot(dx, dz); if (r > lim) return -Infinity;
    const p = X.prog(Math.atan2(dx, dz));
    const open = r > Rc && r < Rw && p > po && p < p1;
    if (!open && y <= maxY) return y;
    if (r > Rw + 0.3) return -Infinity;
    const h = y + (p >= p0 && p <= p1 ? X.hAt(p) : p > p1 && p < p1 + 0.5 ? 0 : -D);
    return h <= maxY ? h : -Infinity;
  };
  addGround(C, 'exit', [e[0] - lim, e[2] - lim, e[0] + lim, e[2] + lim], fn);
  // sink terrain collision inside the well so walkers can descend
  if (typeof cw.heightFn === 'function') {
    const base = cw.heightFn.harbourBase || cw.heightFn, rr = Rw + 0.25;
    const hf = (x, z) => { const dx = x - e[0], dz = z - e[2]; return dx * dx + dz * dz < rr * rr ? y - D - 3 : base(x, z); };
    hf.harbourBase = base; cw.heightFn = hf;
  }
}

function well(C, g, X, lod) {
  const { D, Rw, Rc, sg, p0, p1, po, slab, inHalf, e, y } = X;
  const A = X.ang, Q = (p, r, h) => P(A(p), r, h);
  const arc = (a, b, step = 0.16) => Math.max(1, Math.ceil(Math.abs(b - a) / (step * (lod ? 2 : 1))));
  // lathe helper over a progress range
  const band = (a, b, prof, o = {}) => { const a0 = sg > 0 ? A(a) : A(b), a1 = sg > 0 ? A(b) : A(a); g.lathe(prof, { seg: arc(a, b), a0, a1, ...o }); };
  const seg = g.L(36, 20, 12);
  const pEnd = TAU - inHalf - 0.2; // back wall of the lower landing

  // floor of the well
  g.mat(M('flags')).lathe([[Rw + 0.1, -D], [0, -D]], { seg });
  // well wall, open where the passage enters
  const rise = Math.min(1.9, WELL.inHead * 0.45, WELL.inHw * 0.95), fi = archCurve(WELL.inHw, rise, WELL.inHead - rise), ch = Math.sqrt(Rw * Rw - WELL.inHw ** 2);
  g.mat(M('ashlar'));
  band(inHalf, po, [[Rw, -D - 0.2], [Rw, -slab]], { inward: true, uv: 'y' });
  band(po, p1, [[Rw, -D - 0.2], [Rw, 0]], { inward: true, uv: 'y' });
  band(p1, pEnd, [[Rw, -D - 0.2], [Rw, -slab]], { inward: true, uv: 'y' });
  band(pEnd, TAU - inHalf, [[Rw, -D - 0.2], [Rw, -slab]], { inward: true, uv: 'y' });
  g.at(0, -D, 0, X.back);
  const m = g.L(10, 6, 4);
  for (let k = 0; k < m; k++) {
    const xa = lerp(-fi.hw, fi.hw, k / m), xb = lerp(-fi.hw, fi.hw, (k + 1) / m);
    const ya = fi.top(clamp(xa, -fi.hw + 1e-3, fi.hw - 1e-3)), yb = fi.top(clamp(xb, -fi.hw + 1e-3, fi.hw - 1e-3));
    g.quad([xb, yb, Math.sqrt(Rw * Rw - xb * xb)], [xa, ya, Math.sqrt(Rw * Rw - xa * xa)], [xa, D - slab, Math.sqrt(Rw * Rw - xa * xa)], [xb, D - slab, Math.sqrt(Rw * Rw - xb * xb)]);
  }
  soffit(g, fi, ch - 0.1, Rw + 0.05, m, -0.2, 0.85);
  g.at(0, 0, ch + 0.1, Math.PI);
  g.mat(M('dressed')); ring(g, fi, 0.35, -0.5, 0.12, { n: 11, seed: 81, key: true, cheap: true });
  for (const sd of [-1, 1]) jamb(g, sd, fi.hw, 0.35, 0, fi.spring, -0.5, 0.12, { course: 0.6, seed: 82 });
  g.pop(); g.pop();

  // core pier
  g.mat(M('ashlar')).lathe([[Rc, -D], [Rc, 0]], { seg: g.L(20, 12, 8), uv: 'y' });
  if (lod < 2) g.mat(M('dressed')).lathe([[Rc + 0.12, -D], [Rc + 0.12, -D + 0.3], [Rc, -D + 0.42]], { seg: 20 });
  C.pillar(0, -D - 1, 0, Rc, D + 1, TAG);

  // winding treads, solid beneath
  const n = Math.round(D / 0.19), dh = D / n, dp = (p1 - p0) / n;
  g.mat(M('steps'));
  for (let i = 0; i < n; i++) {
    const a = p0 + i * dp, b = a + dp, h = -D + (i + 1) * dh, k = 0.88 + hash(i, 7) * 0.2;
    g.tint(k);
    const sub = lod ? 1 : 2;
    for (let q = 0; q < sub; q++) { const u = lerp(a, b, q / sub), v = lerp(a, b, (q + 1) / sub); face(g, Q(u, Rc - 0.05, h), Q(u, Rw + 0.05, h), Q(v, Rw + 0.05, h), Q(v, Rc - 0.05, h), UP); }
    g.ao(0.75); face(g, Q(a, Rc - 0.05, h - dh - 0.05), Q(a, Rw + 0.05, h - dh - 0.05), Q(a, Rw + 0.05, h), Q(a, Rc - 0.05, h), tang(A(a), -sg)); g.ao(1);
  }
  g.tint(1);
  // close off the dead space under the stair head
  g.mat(M('ashlar'));
  face(g, Q(pEnd, Rc - 0.05, -D), Q(pEnd, Rw + 0.05, -D), Q(pEnd, Rw + 0.05, -slab), Q(pEnd, Rc - 0.05, -slab), tang(A(pEnd), sg));
  if (C.rec) {
    wallCol(C, xz(g.tp(...Q(pEnd - 0.15, Rc, 0))), xz(g.tp(...Q(pEnd - 0.15, Rw, 0))), y - D - 1, y - 0.1, 0.5);
    const mm = 20;
    for (let k = 0; k < mm; k++) {
      const a = inHalf + ((TAU - 2 * inHalf) * k) / mm, b = inHalf + ((TAU - 2 * inHalf) * (k + 1)) / mm;
      wallCol(C, xz(g.tp(...Q(a, Rw + 0.3, 0))), xz(g.tp(...Q(b, Rw + 0.3, 0))), y - D - 1, y - 0.05, 0.6);
    }
    wallCol(C, xz(g.tp(...Q(-inHalf, Rw + 0.3, 0))), xz(g.tp(...Q(inHalf, Rw + 0.3, 0))), y - D + WELL.inHead, y - 0.05, 0.6);
  }
  // hand rope on the well wall
  if (lod === 0) {
    const pts = []; for (let k = 0; k <= 24; k++) { const p = lerp(p0, p1, k / 24); pts.push(Q(p, Rw - 0.1, X.hAt(p) + 1.0 - 0.05 * Math.abs(Math.sin(k * 0.8)))); }
    g.mat(M('rope')).tube(pts, 0.03, 4);
    g.mat(M('iron')); for (let k = 0; k <= 24; k += 4) { const p = lerp(p0, p1, k / 24), h = X.hAt(p) + 1.0 - 0.05 * Math.abs(Math.sin(k * 0.8)); g.beam(Q(p, Rw + 0.05, h), Q(p, Rw - 0.12, h), 0.04); }
  }
  // torch on the lower landing
  { const t = tang(A(pEnd), sg), w = Q(pEnd, (Rc + Rw) / 2 + 0.2, -D + 1.9); g.wall(w[0], w[1], w[2], t[0], t[2]); K.torch(C, 0, 0, 0, { s: 1.0, k: 0.42, i: 18, r: 11, out: 1.2 }); g.pop(); }

  // ---- upper floor with the well opening
  const R = X.R + 0.1;
  g.mat(M('hallfloor'));
  band(p1, po + TAU, [[Rw + 0.05, 0], [Rc - 0.02, 0]]);
  g.lathe([[R, 0], [Rw, 0]], { seg });
  g.lathe([[Rc + 0.05, -0.002], [0, -0.002]], { seg: 16 });
  // underlay hides hairline cracks between the floor pieces
  g.lathe([[R, -0.02], [Rw - 0.3, -0.02]], { seg: 24 });
  g.mat(M('ashlar')).ao(0.7);
  band(p1, po + TAU, [[Rc, -slab], [Rw, -slab]]);
  g.ao(0.9);
  face(g, Q(po, Rc, -slab), Q(po, Rw, -slab), Q(po, Rw, 0), Q(po, Rc, 0), tang(A(po), sg));
  face(g, Q(p1, Rc, -slab), Q(p1, Rw, -slab), Q(p1, Rw, 0), Q(p1, Rc, 0), tang(A(p1), -sg));
  g.ao(1);

  // parapet round the opening: outer arc and radial return
  const ph = 1.0, pt = 0.26;
  const ro = Rw + pt / 2, dpo = pt / 2 / ((ro + Rc) / 2);
  const prof = [[pt / 2, -0.05, 0.7], [pt / 2, ph - 0.16], [pt / 2 + 0.05, ph - 0.13], [pt / 2 + 0.05, ph - 0.04], [pt / 2, ph], [-pt / 2, ph], [-pt / 2 - 0.05, ph - 0.04], [-pt / 2 - 0.05, ph - 0.13], [-pt / 2, ph - 0.16], [-pt / 2, -0.05, 0.7]];
  g.mat(M('halltrim'));
  {
    const k = arc(po, p1, 0.15), pts = [];
    for (let i = 0; i <= k; i++) pts.push(xz(Q(lerp(po - dpo, p1, i / k), ro, 0)));
    g.run(pts, prof, { smooth: true });
    g.run([xz(Q(po - dpo, Rc - 0.1, 0)), xz(Q(po - dpo, ro, 0))], prof);
    if (C.rec) {
      for (let i = 0; i < k; i += 2) wallCol(C, xz(g.tp(pts[i][0], 0, pts[i][1])), xz(g.tp(...Q(lerp(po - dpo, p1, Math.min(k, i + 2) / k), ro, 0))), y - 0.5, y + ph + 0.3, pt);
      wallCol(C, xz(g.tp(...Q(po - dpo, Rc - 0.1, 0))), xz(g.tp(...Q(po - dpo, ro, 0))), y - 0.5, y + ph + 0.3, pt);
    }
  }
  // the core rises as an octagonal pier carrying the crown of the dome
  const topY = X.wallH + X.domeH, oc = { seg: 8, flat: true, a0: TAU / 16 };
  g.mat(M('halltrim')).lathe([[Rc + 0.08, 0], [Rc + 0.08, 0.4], [Rc - 0.06, 0.52], [0.6, 0.52], [0.6, 0.7], [0.46, 0.85]], oc);
  g.mat(M('hall')).lathe([[0.46, 0.8], [0.44, topY - 1.7]], oc);
  g.mat(M('halltrim')).lathe([[0.44, topY - 1.8], [0.52, topY - 1.7], [0.52, topY - 1.6], [0.47, topY - 1.55], [0.75, topY - 0.95], [1.35, topY - 0.4], [2.0, topY - 0.1]], oc);
  if (lod < 2) g.lathe([[0.44, 3.4], [0.51, 3.45], [0.51, 3.58], [0.44, 3.63]], oc);
  C.pillar(0, 0, 0, Rc * 0.9, 1.0, TAG); C.pillar(0, 0, 0, 0.48, topY, TAG);
  // newel posts
  for (const [p, r] of [[p1, ro + 0.03], [po - dpo, ro + 0.03]]) {
    const q = Q(p, r, 0); g.at(q[0], 0, q[2], A(p));
    g.mat(M('halltrim')); bx(g, -0.2, 0, -0.2, 0.2, ph + 0.2, 0.2, 0.03); bx(g, -0.24, ph + 0.2, -0.24, 0.24, ph + 0.3, 0.24, 0.03, '');
    if (lod < 2) g.ball(0, ph + 0.45, 0, 0.16, 10);
    g.pop();
  }
}

function hall(C, g, X, lod) {
  const { e, R, t, y, doors, wallH } = X, Ro = R + t, T = C.terrain;
  const D = doors.map((d) => ({ ...d, ch: Math.sqrt(R * R - d.hw * d.hw), half: Math.asin(d.hw / R), f: archCurve(d.hw, d.hw * 1.15, d.head - d.hw * 1.15, 'point') })).sort((p, q) => p.a - q.a);
  const seg = g.L(48, 28, 16);
  const WALL = 'romanesque', TRIM = 'trim_dark', ROOF = 'slate';
  const arcs = [];
  for (let i = 0; i < D.length; i++) {
    const a = D[i], b = D[(i + 1) % D.length]; let a0 = a.a + a.half, a1 = b.a - b.half; while (a1 <= a0) a1 += TAU;
    arcs.push([a0, a1]);
  }
  const nseg = (a0, a1) => Math.max(1, Math.ceil(((a1 - a0) / TAU) * seg));
  const gy = (x, z) => T.heightAt(e[0] + x, e[2] + z) - y;
  // foundations stop short of the crown of the passage running in beneath
  const crown = WELL.inHead - X.D + 0.25;
  const overWay = (a, r, m = 0.3) => { const al = Math.cos(a - X.back) * r, ac = Math.abs(Math.sin(a - X.back) * r); return al > 0 && ac < X.s.hwAt(X.s.L - al) + m; };
  const foot = (a, r, m) => (overWay(a, r, m) ? Math.min(-0.4, Math.max(-1.5, crown + Math.max(0, X.s.head(X.s.L - r) - WELL.inHead))) : -1.5);

  // gravel and paving skirt sinking into the turf
  {
    const n = g.L(40, 20, 12);
    g.mat('flags').tint(0.85);
    const ring2 = (i, k) => { const a = ((i % n) / n) * TAU, r = k ? Ro + 1.1 + 0.5 * hash(i % n, 3.1) : Ro - 0.1, p = P(a, r, 0); p[1] = k ? gy(p[0], p[2]) - 0.12 : -0.04; return p; };
    for (let i = 0; i < n; i++) g.quad(ring2(i, 1), ring2(i + 1, 1), ring2(i + 1, 0), ring2(i, 0));
    g.tint(1);
  }

  const butt = [];
  for (const [a0, a1] of arcs) {
    const n = nseg(a0, a1);
    g.mat(WALL).damp(0.35).lathe([[Ro, -0.4], [Ro, 1.2]], { seg: n, a0, a1, uv: 'y' }); g.damp(0).lathe([[Ro, 1.2], [Ro, wallH]], { seg: n, a0, a1, uv: 'y' });
    g.mat(M('hall')).lathe([[R, -0.2], [R, wallH]], { seg: n, a0, a1, inward: true, uv: 'y' });
    g.mat(TRIM).lathe([[Ro + 0.3, -0.4], [Ro + 0.3, 0.45], [Ro + 0.22, 0.55], [Ro + 0.22, 0.7], [Ro - 0.02, 0.95]], { seg: n, a0, a1 });
    for (let k = 0; k < n; k++) {
      const b0 = lerp(a0, a1, k / n), b1 = lerp(a0, a1, (k + 1) / n), yb = Math.max(foot(b0, Ro + 0.3), foot(b1, Ro + 0.3));
      if (yb < -0.45) g.lathe([[Ro + 0.3, yb], [Ro + 0.3, -0.4]], { seg: 1, a0: b0, a1: b1 });
    }
    if (lod < 2) g.lathe([[Ro - 0.02, 4.0], [Ro + 0.12, 4.1], [Ro + 0.12, 4.25], [Ro - 0.02, 4.4]], { seg: n, a0, a1 });
    if (C.rec) { const m = Math.max(1, Math.ceil((a1 - a0) / 0.4)); for (let k = 0; k < m; k++) wallCol(C, xz(g.tp(...P(lerp(a0, a1, k / m), R + t / 2, 0))), xz(g.tp(...P(lerp(a0, a1, (k + 1) / m), R + t / 2, 0))), y - 1, y + wallH, t); }
    // bays between buttresses
    const len = (a1 - a0) * Ro, nb = Math.max(1, Math.round((len - 2) / 4.2));
    if (len > 3.5) for (let k = 0; k <= nb; k++) {
      const pad = 1.5 / Ro, a = lerp(a0 + pad, a1 - pad, nb ? k / nb : 0.5);
      butt.push(a);
      if (k < nb) {
        const am = lerp(a0 + pad, a1 - pad, (k + 0.5) / nb);
        // lancet window outside, recess inside
        const lit = (k + Math.round(Math.abs(a0) * 3)) % 3 !== 2;
        let p = P(am, Ro, 1.7); g.at(p[0], p[1], p[2], am);
        const f = archCurve(0.38, 0.6, 1.1, 'point');
        if (lit) L.glaze(C, opening('gothic', 0.76, 1.7, 6, { rise: 0.6 }), 0.06, { lit: 1, gain: 1.6, group: 'castle:lamps' });
        else g.mat('dark').fill(K.archPath(f, 8, 0), 0.06);
        g.mat(TRIM).sweep(K.archPath(f, g.L(8, 4, 4), 0), [[0, 0, 0.6], [0.04, 0.2], [0.22, 0.2], [0.28, -0.2]]);
        bx(g, -0.75, -0.2, -0.2, 0.75, 0.02, 0.3, 0.04, '');
        g.pop();
        p = P(am, R, 1.7); g.at(p[0], p[1], p[2], am + Math.PI);
        if (lod < 2) { g.mat(M('halltrim')).tint(0.45).ao(0.5).fill(K.archPath(f, 8, 0), 0.05); g.tint(1).ao(1); g.mat(M('halltrim')).sweep(K.archPath(f, 8, 0), [[0, 0, 0.6], [0.03, 0.14], [0.18, 0.14], [0.22, -0.2]]); bx(g, -0.65, -0.15, -0.2, 0.65, 0.02, 0.22, 0.03, ''); }
        g.pop();
      }
    }
  }
  for (const a of butt) {
    const p = P(a, Ro - 0.25, 0);
    g.at(p[0], 0, p[2], a);
    g.mat(WALL); g.taper(0, 0.55, foot(a, Ro + 0.5, 0.9), 2.6, 1.1, 1.5, 0.95, 1.2, -0.15, 0, '');
    g.mat(TRIM); g.slabX([[-0.3, 2.6], [1.05, 2.6], [0.75, 3.0], [-0.3, 3.0]], -0.52, 0.52);
    g.mat(WALL); g.box(-0.42, 3.0, -0.3, 0.42, 4.5, 0.72, 'yYz');
    g.mat(TRIM); g.slabX([[-0.3, 4.5], [0.8, 4.5], [-0.3, 5.6]], -0.47, 0.47);
    C.solid(-0.55, -1, -0.3, 0.55, 3, 1.2, TAG);
    g.pop();
  }

  // doorways
  for (const d of D) {
    const n = g.L(12, 8, 6), f = d.f;
    g.at(0, 0, 0, d.a);
    const fill = (r, inward) => {
      for (let k = 0; k < n; k++) {
        const xa = lerp(-d.hw, d.hw, k / n), xb = lerp(-d.hw, d.hw, (k + 1) / n);
        const ya = f.top(clamp(xa, -d.hw + 1e-3, d.hw - 1e-3)), yb = f.top(clamp(xb, -d.hw + 1e-3, d.hw - 1e-3));
        const za = Math.sqrt(r * r - xa * xa), zb = Math.sqrt(r * r - xb * xb);
        face(g, [xa, ya, za], [xb, yb, zb], [xb, wallH, zb], [xa, wallH, za], [0, 0, inward ? -1 : 1]);
      }
    };
    g.mat(M('hall')); fill(R, true);
    g.mat(WALL); fill(Ro, false);
    const zf = Ro + (d.main ? 1.4 : 0.6), pw = d.hw + (d.main ? 1.25 : 0.6), ph = d.head + (d.main ? 0.75 : 0.55);
    const zb = Math.sqrt(Math.max(0, Ro * Ro - pw * pw)) - 0.3;
    const yb = Math.max(foot(d.a, zf, pw + 0.3), foot(d.a, zb, pw + 0.3));
    K.archWall(g, -pw, pw, yb, ph, [{ x: 0, y0: yb, f }], zf, n);
    face(g, [pw, yb, zf], [pw, yb, zb], [pw, ph, zb], [pw, ph, zf], [1, 0, 0]);
    face(g, [-pw, yb, zf], [-pw, yb, zb], [-pw, ph, zb], [-pw, ph, zf], [-1, 0, 0]);
    g.mat(M('hall')); soffit(g, f, d.ch - 0.05, zf, n, -0.1, 0.85);
    g.mat(TRIM);
    ring(g, f, d.main ? 0.45 : 0.35, zf - 0.3, zf + 0.14, { n: d.main ? 15 : 11, bev: 0.05, seed: d.main ? 71 : 72, key: true });
    const f2 = archCurve(d.hw + 0.45, f.rise + 0.5, f.spring, 'point');
    if (d.main) ring(g, f2, 0.35, zf - 0.3, zf + 0.32, { n: 17, bev: 0.05, seed: 74, cheap: true });
    for (const sd of [-1, 1]) {
      jamb(g, sd, d.hw, d.main ? 0.45 : 0.35, 0, f.spring, zf - 0.3, zf + 0.14, { course: 0.5, alt: 0.8, seed: 73 });
      if (d.main) { g.box(sd * (d.hw + 0.45), 0, zf - 0.2, sd * (d.hw + 0.8), f.spring, zf + 0.2, 'yzY'); if (lod < 2) KP.shaft(g, sd * (d.hw + 0.62), 0.3, f.spring - 0.15, zf + 0.3, 0.1, 'cushion'); bx(g, sd * (d.hw + 0.4), -0.2, zf - 0.2, sd * (d.hw + 0.9), 0.3, zf + 0.48, 0.04); }
      bx(g, sd * (d.hw - 0.04), f.spring - 0.16, d.ch, sd * (d.hw + (d.main ? 0.88 : 0.45)), f.spring, zf + (d.main ? 0.42 : 0.2), 0.03, '');
    }
    // inner order
    g.at(0, 0, d.ch + 0.02, Math.PI); g.mat(M('halltrim'));
    ring(g, f, 0.3, -0.4, 0.1, { n: 11, seed: 75, cheap: true, key: true });
    for (const sd of [-1, 1]) jamb(g, sd, d.hw, 0.3, 0, f.spring, -0.4, 0.1, { course: 0.6, seed: 76 });
    g.pop();
    // gable over the porch; its back is buried in the wall thickness
    const gh = d.main ? 1.55 : 1.2, zr = Math.sqrt(R * R - pw * pw) + 0.1, zc = R + 0.15;
    g.mat(WALL); g.triangle([-pw, ph, zf], [pw, ph, zf], [0, ph + gh, zf]);
    g.mat(ROOF);
    const ov = 0.25, back = (x) => Math.max(zr, Math.sqrt(Math.max(0, zc * zc - x * x)) - 0.05);
    for (const sd of [-1, 1]) {
      const xe = sd * (pw + ov), ye = ph - ov * (gh / pw) + 0.08, yr = ph + gh + 0.08;
      const A = [xe, ye, zf + 0.25], B = [xe, ye, back(xe)], Cc = [0, yr, back(0)], Dd = [0, yr, zf + 0.25];
      g.mat(ROOF); face(g, A, B, Cc, Dd, UP);
      g.mat('timber'); face(g, ...[A, B, Cc, Dd].map((p) => [p[0], p[1] - 0.06, p[2]]), DN);
    }
    g.mat(TRIM); for (const sd of [-1, 1]) g.sweep(sd < 0 ? [[-pw - ov, ph - 0.12], [0, ph + gh + 0.1]] : [[0, ph + gh + 0.1], [pw + ov, ph - 0.12]], [[-0.15, zf - 0.1, 0.6], [-0.15, zf + 0.33], [0.14, zf + 0.33], [0.14, zf - 0.1]]);
    if (d.main && lod < 2) {
      g.at(0, ph + 0.3, zf);
      L.glaze(C, opening('circle', 0.6, 0.6, 12), 0.03, { lit: 1, gain: 1.4, group: 'castle:lamps' });
      g.mat(TRIM);
      const c = []; for (let i = 0; i < 14; i++) c.push([Math.cos(-i / 14 * TAU) * 0.3, 0.3 + Math.sin(-i / 14 * TAU) * 0.3]);
      g.sweep(c, [[0, 0, 0.6], [0.04, 0.14], [0.16, 0.14], [0.2, 0]], { closed: true }); g.pop();
      KP.stoneFinial(g, 0, ph + gh + 0.1, zf + 0.15, 0.5);
    }
    // threshold and a paved way easing down into the path
    g.mat('flags').floor(-d.hw, d.ch - 0.4, d.hw, zf + 0.3, 0.004);
    const ap = 3.6, aw = d.hw + 0.5, z0 = zf + 0.3;
    const gAt = (x, z) => { const w = g.tp(x, 0, z); return T.heightAt(w[0], w[2]) - y; };
    const yB = Math.min(gAt(0, z0 + ap), -0.05);
    const na = g.L(6, 3, 2), ma = g.L(4, 2, 1);
    const ap3 = (i, j) => {
      const t = j / na, u = (i / ma) * 2 - 1, wdt = aw + 0.2 * t - 0.8 * t * t * t, x = u * wdt, z = z0 + ap * t - (j === na ? hash(i, d.a, 2) * 0.8 + Math.abs(u) * 0.6 : 0);
      const gr = gAt(x, z), yy = lerp(0, gr - 0.12, t * t * (3 - 2 * t));
      return [x, j === na ? gr - 0.14 : j === 0 ? 0 : Math.max(yy, gr + 0.04 - 0.16 * t * t), z];
    };
    for (let j = 0; j < na; j++) {
      for (let i = 0; i < ma; i++) g.quad(ap3(i, j + 1), ap3(i + 1, j + 1), ap3(i + 1, j), ap3(i, j));
      for (const i of [0, ma]) { const p = ap3(i, j), q = ap3(i, j + 1); face(g, [q[0], q[1] - 0.6, q[2]], [p[0], p[1] - 0.6, p[2]], p, q, [i ? 1 : -1, 0, 0]); }
    }
    g.floor(-aw, z0 - 1.2, aw, z0, -0.002);
    C.solid(-aw, -1, d.ch - 0.5, aw, 0, z0, TAG);
    C.ramp([0, yB, z0 + ap], [0, 0, z0], aw * 2, TAG);
    for (const sd of [-1, 1]) C.solid(sd * d.hw, -1, d.ch, sd * pw, ph, zf, TAG);
    if (d.main) {
      for (const sd of [-1, 1]) L.lanternAt(C, sd * (pw - 0.2), 3.3, zf + 0.02, { s: 0.85, light: false });
      L.lamp(C, 0, 3.6, zf + 2.2, { i: 22, r: 14, max: 400 });
      // oak leaves folded back against the reveal
      if (lod < 2) for (const sd of [-1, 1]) { g.at(sd * (d.hw - 0.07), 0, d.ch + 0.15); g.mat(M('oak')).box(-0.05, 0.04, 0, 0.05, f.spring + 0.5, 1.4); g.mat(M('iron')); for (const h of [0.5, 1.7]) g.box(-0.07, h, 0.05, 0.07, h + 0.1, 1.2); g.pop(); }
    }
    g.pop();
  }

  // inner dome with ribs springing from the central pier
  g.mat(M('hall')).ao(0.85);
  const dm = [], dh = X.domeH; for (let k = 0; k <= 7; k++) { const th = (k / 7) * Math.PI / 2; dm.push([Math.max(0, R * Math.cos(th)), wallH + dh * Math.sin(th)]); }
  g.lathe(dm, { seg, inward: true, crease: 80 }); g.ao(1);
  g.mat(M('halltrim'));
  g.lathe([[R + 0.02, wallH - 0.3], [R - 0.15, wallH - 0.15], [R - 0.15, wallH], [R, wallH + 0.05]], { seg, inward: true });
  if (lod < 2) for (let k = 0; k < 8; k++) { const a = (k / 8) * TAU + 0.2, pts = []; for (let r = 0; r <= 7; r++) { const th = (r / 7) * 1.3; pts.push(P(a, R * Math.cos(th) - 0.06, wallH + dh * Math.sin(th) - 0.06)); } g.tube(pts, 0.12, 5); }
  // lanterns on the pier
  for (const [o, i] of [[0.9, 24], [0.9 + Math.PI, 0]]) { const a = doors[0].a + o, p = P(a, 0.42, 2.6); g.at(p[0], p[1], p[2], a); K.wallLantern(C, 0, 0, 0, { s: 1.2, out: 0.6, i: i && 30, r: 12, dz: 1.2 }); g.pop(); }

  // cornice, drum and conical roof
  g.mat(TRIM);
  g.lathe([[Ro - 0.05, wallH - 0.1], [Ro + 0.15, wallH], [Ro + 0.2, wallH + 0.2], [Ro + 0.4, wallH + 0.35], [Ro + 0.4, wallH + 0.6], [Ro - 0.3, wallH + 0.6]], { seg, crease: 35 });
  g.mat(WALL).lathe([[Ro - 0.3, wallH + 0.6], [Ro - 0.3, wallH + 1.8]], { seg, uv: 'y' });
  if (lod < 2) for (let i = 0; i < 24; i++) { const a = (i / 24) * TAU, p = P(a, Ro, wallH); g.at(p[0], p[1], p[2], a); g.mat(TRIM).slabX([[-0.1, -0.6], [0.05, -0.6], [0.3, -0.1], [0.3, 0.3], [-0.1, 0.3]], -0.14, 0.14); g.pop(); }
  const rb = wallH + 1.4, rr = Ro + 0.5, rh = 9.5;
  g.mat('timber').ao(0.5).lathe([[Ro - 0.4, rb + 0.02], [rr * 1.06, rb + 0.02]], { seg }); g.ao(1);
  g.at(0, rb, 0); KP.spire(g, rr, rh, { kind: 'cone', sides: 0, mat: ROOF, soffit: false }); KP.finial(g, 0, rh, 0, 0.8);
  g.pop();
  C.anchor('harbour_perch_exit', 0, rb + rh + 2.6, 0, ['perch', 'harbour']);
  const main = doors[0];
  C.anchor('harbour_stairhead', X.stand[0] - e[0], 0, X.stand[2] - e[2], ['harbour', 'exit'], { yaw: main.a });

  // outcrops rooting the back of the gatehouse
  const big = arcs.slice().sort((p, q) => (q[1] - q[0]) - (p[1] - p[0]))[0];
  if (big && (big[1] - big[0]) * Ro > 6) {
    const Rn = rng('harbour_exit'); g.mat(M('crag'));
    for (let i = 0; i < 14; i++) {
      const a = lerp(big[0] + 0.5, big[1] - 0.5, Rn()), r = Ro + Rn.range(1.2, 3.4), sz = Rn() < 0.3 ? Rn.range(0.9, 1.5) : Rn.range(0.3, 0.7);
      const p = P(a, r, 0), h = gy(p[0], p[2]);
      if (lod && sz < 0.6) continue;
      boulder(g, p[0], h - sz * 0.12, p[2], sz, 800 + i, { sy: 0.8, damp: 0.3, sub: sz > 0.8 ? 2 : 1 });
      if (sz > 1) C.pillar(p[0], h - 1, p[2], sz * 0.8, 1 + sz * 0.4, TAG);
    }
  }
  if (C.rec) {
    if (big && (big[1] - big[0]) * Ro > 3) { const a = big[0] + 0.35; C.ivy.push({ o: [e[0], y, e[2]], t: [Math.cos(a), -Math.sin(a)], n: [Math.sin(a), Math.cos(a)], w: Math.min(9, (big[1] - big[0] - 0.7) * Ro), h: wallH, seed: 24, kind: 'climb', radius: Ro, holes: [], species: 'ivy' }); }
    for (let i = 0; i < 12; i++) C.ice(P((i / 12) * TAU, rr, rb), P(((i + 1) / 12) * TAU, rr, rb), 0.7);
  }
}
