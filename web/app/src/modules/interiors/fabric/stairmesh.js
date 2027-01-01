// Visible geometry for every staircase outside the great well.
import * as G from '../layout/poly.js';
import { helixY } from '../layout/stairs.js';
import { channelWalls } from '../layout/collide.js';
import { clamp, lerp, TAU, curve, v3, rng, hashString, archFn } from '../core/geo.js';
import { steps, balustrade, opening, shift, corbel } from './arch.js';

const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

/** Which flights of a helix get a vanishing trick step: returns parameter t or null. */
export function trickAt(core, h) {
  const st = h.flight?.stair || core.flight?.stair;
  if (!st?.trick || core.flights[0] !== h) return null;
  return 0.5;
}

/** Build one stair core in world coordinates. `only` limits tower helices to flights starting in [y0,y1). */
export function buildCore(W, core, g, range) {
  g.R = rng(hashString(core.id));
  if (core.type === 'helix') helix(W, core, g, range);
  else if (core.type === 'dogleg') dogleg(W, core, g);
  else if (core.type === 'inline') inline(W, core, g);
  else if (core.type === 'channel') channel(W, core, g);
  if (core.extra) for (const f of core.extra) { g.resetTransform(); g.reset(); try { f(g, core, range); } catch (e) { W.fail('core extra ' + core.id, e); } }
  g.resetTransform(); g.reset();
}

export function helixSteps(h) {
  const sw = Math.abs(h.sweep), n = Math.max(4, h.steps), span = 1 - h.f0 - h.f1;
  return { n, dt: span / n, rise: (h.y1 - h.y0) / n, sw };
}
/** Height of the walking surface drawn for tread i. */
export const treadTop = (h, i, S) => h.y0 + (i + 1) * S.rise - S.rise * 0.4;

/** Geometry of step i of a helix (used for trick steps too). o: {side, ext, closed, riser, inset} */
export function helixTread(g, h, i, S, wood, o = {}) {
  const t0 = h.f0 + i * S.dt, t1 = t0 + S.dt, y = h.y0 + (i + 1) * S.rise - S.rise * 0.4;
  const a0 = h.a0 + h.sweep * t0, a1 = h.a0 + h.sweep * t1, dir = Math.sign(h.sweep);
  const P = (a, r, yy) => [h.c[0] + Math.cos(a) * r, yy, h.c[1] + Math.sin(a) * r];
  const r0 = h.r0 - 0.05 + (o.inset || 0), r1 = h.r1 + (o.ext ?? 0.02), th = o.th ?? (wood ? 0.06 : S.rise + 0.12);
  const am = (a0 + a1) / 2;
  g.face(P(a0, r0, y), P(a0, r1, y), P(am, r1, y), P(am, r0, y), [0, 1, 0]);
  g.face(P(am, r0, y), P(am, r1, y), P(a1, r1, y), P(a1, r0, y), [0, 1, 0]);
  const back = [Math.sin(a0) * dir, 0, -Math.cos(a0) * dir];
  if (!wood) { const k = g.vcount; g.face(P(a0, r0, y - th), P(a0, r1, y - th), P(a0, r1, y), P(a0, r0, y), back); g.vao(k, 0.55); g.vao(k + 1, 0.55); }
  else {
    g.face(P(a0, r0, y - th), P(a0, r1, y - th), P(a0, r1, y), P(a0, r0, y), back); g.face(P(a0, r0, y - th), P(a0, r1, y - th), P(a1, r1, y - th), P(a1, r0, y - th), [0, -1, 0]); g.face(P(a1, r0, y - th), P(a1, r1, y - th), P(a1, r1, y), P(a1, r0, y), [-Math.sin(a1) * dir, 0, Math.cos(a1) * dir]);
    if (o.riser) { const ar = a0 + dir * 0.012, k = g.vcount; g.ao(0.8); g.face(P(ar, r0, y - S.rise - 0.02), P(ar, r1, y - S.rise - 0.02), P(ar, r1, y - th), P(ar, r0, y - th), back); g.vao(k, 0.5); g.vao(k + 1, 0.5); g.ao(1); g.face(P(ar, r0, y - S.rise - 0.02), P(ar, r1, y - S.rise - 0.02), P(ar, r1, y - th), P(ar, r0, y - th), [-back[0], 0, -back[2]]); }
  }
  if (o.closed && !wood) { g.face(P(a0, r0, y - th), P(a0, r1, y - th), P(a1, r1, y - th), P(a1, r0, y - th), [0, -1, 0]); g.face(P(a1, r0, y - th), P(a1, r1, y - th), P(a1, r1, y), P(a1, r0, y), [-Math.sin(a1) * dir, 0, Math.cos(a1) * dir]); }
  if (o.side) { const lo = wood ? y - th : o.th ? y - th : y - th - 0.25; for (const [p, q] of [[a0, am], [am, a1]]) { const m = (p + q) / 2; g.face(P(p, r1, lo), P(q, r1, lo), P(q, r1, y), P(p, r1, y), [Math.cos(m), 0, Math.sin(m)]); } }
}

export function sector(g, c, r0, r1, a0, a1, y, th, n = 6) {
  const P = (a, r, yy) => [c[0] + Math.cos(a) * r, yy, c[1] + Math.sin(a) * r];
  for (let i = 0; i < n; i++) {
    const p = lerp(a0, a1, i / n), q = lerp(a0, a1, (i + 1) / n), m = (p + q) / 2;
    g.face(P(p, r0, y), P(p, r1, y), P(q, r1, y), P(q, r0, y), [0, 1, 0]);
    if (th) { g.face(P(p, r0, y - th), P(p, r1, y - th), P(q, r1, y - th), P(q, r0, y - th), [0, -1, 0]); g.face(P(p, r1, y - th), P(q, r1, y - th), P(q, r1, y), P(p, r1, y), [Math.cos(m), 0, Math.sin(m)]); }
  }
  if (th) for (const [a, s] of [[a0, -Math.sign(a1 - a0)], [a1, Math.sign(a1 - a0)]]) g.face(P(a, r0, y - th), P(a, r1, y - th), P(a, r1, y), P(a, r0, y), [-Math.sin(a) * s, 0, Math.cos(a) * s]);
}


function helix(W, c, g, range) {
  const wood = c.style === 'wooden', inR = (y) => !range || (y >= range[0] - 0.01 && y < range[1] - 0.01);
  const open = !c.enclosed, look = c.look || {};
  const tread = open ? (wood ? 'oak' : look.tread || 'trim') : look.tread || (wood ? 'oak' : 'trim'), [cx, cz] = c.c;
  const gapA = Math.max(0.62, 0.95 / c.R);
  for (const h of c.flights) {
    if (!inR(h.y0)) continue;
    const S = helixSteps(h), dir = Math.sign(h.sweep), trick = trickAt(c, h) !== null ? Math.floor(S.n / 2) : -1;
    const moving = h.flight?.escalator && W.escalators;
    const gaps = h.gaps || (trick >= 0 ? [{ i0: trick, i1: trick + 2 }] : []);
    const inGap = (i) => gaps.some((q) => i >= q.i0 && i < q.i1);
    const first = !c.flights.some((k) => Math.abs(k.y1 - h.y0) < 0.1);
    const last = !c.flights.some((k) => Math.abs(k.y0 - h.y1) < 0.1);
    const A = (t) => h.a0 + h.sweep * t;
    const topY = last ? h.y1 + (open ? 1.1 : c.space.h - (c.y1 - c.y0)) : h.y1;
    if (h.skip) { // drawn by a controller; keep only the newel
      g.m(open ? (wood ? 'oak_dark' : look.newel || 'trim') : look.newel || (wood ? 'oak_dark' : 'trim'));
      g.cyl(cx, h.y0 - (first ? 0 : 0.01), cz, c.r0, c.r0, topY - h.y0, 14, last && open ? 1 : 0);
      continue;
    }
    g.m(tread);
    const to = open ? { side: true, ext: 0.02 } : { side: false, ext: 0.15, riser: wood && !look.openTreads };
    if (!moving) for (let i = 0; i < S.n; i++) { if (inGap(i)) continue; g.jit(look.jit ?? 0.14); helixTread(g, h, i, S, wood, to); }
    g.c(1);
    // landings
    g.m(open ? (wood ? 'boards' : 'flags') : look.land || (wood ? 'boards' : tread));
    if (!(first && open)) sector(g, c.c, c.r0 - 0.05, c.R + 0.12, A(0) - (first ? dir * 0.5 : 0), A(h.f0), h.y0, 0.3);
    sector(g, c.c, c.r0 - 0.05, c.R + 0.12, A(1 - h.f1), A(1) + (last ? dir * (h.ext || 0.5) : 0), h.y1, 0.3);
    // soffit
    const N = Math.max(8, Math.ceil((S.sw * (1 - h.f0 - h.f1)) / 0.25));
    const pt = (u, r, dy) => { const t = lerp(h.f0, 1 - h.f1, u), a = A(t); return [cx + Math.cos(a) * r, helixY(h, t) + dy, cz + Math.sin(a) * r]; };
    if (!wood) {
      g.m(look.soffit || 'stone').ao(0.75);
      const spans = []; let u = 0; for (const q of gaps) if (q.depth) { spans.push([u, q.i0 / S.n]); u = q.i1 / S.n; } spans.push([u, 1]);
      for (const [u0, u1] of spans) g.surf(Math.max(2, Math.ceil(N * (u1 - u0))), 1, (p, v) => pt(lerp(u0, u1, p), lerp(c.r0 - 0.05, c.R + (open ? 0.02 : 0.15), v), -0.42), { facing: [0, -1, 0] });
      g.ao(1);
    } else { g.m('oak_dark'); g.sweep(curve(N, (u) => pt(u, c.R - 0.05, -0.12)), [[-0.05, -0.16], [0.05, -0.16], [0.05, 0.16], [-0.05, 0.16]], { closed: true }); }
    for (const q of gaps) if (q.depth) pocket(g, c, h, S, q, wood, look);
    // newel
    g.m(open ? (wood ? 'oak_dark' : look.newel || 'trim') : look.newel || (wood ? 'oak_dark' : 'trim'));
    g.cyl(cx, h.y0 - (first ? 0 : 0.01), cz, c.r0, c.r0, topY - h.y0, 14, last && open ? 1 : 0);
    if (last && open) g.ball(cx, topY + c.r0 * 0.5, cz, c.r0 * 0.8, 12);
    if (open) {
      balustrade(g, curve(Math.ceil(N / 2), (u) => pt(u, c.R - 0.06, 0.05)), { style: look.rail || (wood ? 'wood' : 'iron'), h: 0.95, posts: false, mat: look.railMat });
      continue;
    }
    // base and capital of the newel
    if (first) g.lathe([[c.r0 + 0.1, 0], [c.r0 + 0.1, 0.22], [c.r0 + 0.04, 0.3], [c.r0 + 0.05, 0.36], [c.r0, 0.42]], { x: cx, y: h.y0, z: cz, seg: 14 });
    if (last) g.lathe([[c.r0, -0.5], [c.r0 + 0.05, -0.46], [c.r0 + 0.03, -0.4], [c.r0 + 0.22, -0.12], [c.r0 + 0.26, -0.1], [c.r0 + 0.26, 0]], { x: cx, y: topY, z: cz, seg: 14 });
    // guard across the free end of the top landing
    if (last && !h.noGuard) {
      const a = A(1) + dir * ((h.ext || 0.5) - 0.08), P = (r) => [cx + Math.cos(a) * r, h.y1, cz + Math.sin(a) * r];
      balustrade(g, [P(c.r0 - 0.02), P(c.R + 0.1)], { style: wood ? 'wood' : 'iron', h: 1.0, posts: false, mat: look.railMat });
    }
    // wall rail on brackets, interrupted at doorways
    const len = S.sw * (1 - h.f0 - h.f1) * c.R, n = Math.max(8, Math.ceil(len / 0.3));
    const blocked = (u) => { const t = lerp(h.f0, 1 - h.f1, u), a = A(t), y = helixY(h, t) + 0.95; return c.stops.some((s) => y > s.y - 0.2 && y < s.y + 3.1 && Math.abs(wrap(a - s.a)) < Math.asin(Math.min(0.95, (s.w || 1.6) / 2 / c.R)) + 0.12); };
    g.m(look.railMat || (wood ? 'oak' : 'iron'));
    let run = [];
    const flush = () => {
      if (run.length > 3) {
        const rr = c.R - 0.0;
        g.tube(run.map((u) => pt(u, rr, 0.95)), wood ? 0.035 : 0.025, { seg: 6 });
        const every = Math.max(3, Math.round(run.length / Math.max(1, Math.round((run.length * 0.3) / 1.6))));
        for (let i = 1; i < run.length; i += every) { const u = run[Math.min(run.length - 1, i)]; g.tube([pt(u, c.R + 0.12, 0.8), pt(u, rr + 0.02, 0.84), pt(u, rr, 0.94)], 0.014, { seg: 4 }); }
        if (!g.lod) for (const u of [run[0], run[run.length - 1]]) { const p = pt(u, rr, 0.95); g.ball(p[0], p[1], p[2], 0.04, 6); }
      }
      run = [];
    };
    for (let i = 0; i <= n; i++) { const u = i / n; if (blocked(u)) flush(); else run.push(u); }
    flush();
  }
  // guard rings and bridges at stops
  for (const s of c.stops) {
    if (!inR(s.y) && !(range && range[2] && Math.abs(s.y - range[1]) < 0.01)) continue;
    const d = [Math.cos(s.a), Math.sin(s.a)];
    const below = c.flights.some((h) => Math.abs(h.y1 - s.y) < 0.1);
    if (open && below) {
      g.m('flags'); g.in(cx + d[0] * (c.R - 0.2), s.y, cz + d[1] * (c.R - 0.2), Math.atan2(d[0], d[1]), () => g.bx(-0.75, -0.3, 0, 0.75, 0.004, 0.75, 'y'));
      const a0 = s.a + gapA + 0.1, a1 = s.a + TAU - gapA - 0.1;
      const host = s.S, pts = [];
      const flush = () => { if (pts.length > 1) balustrade(g, pts.slice(), { style: c.look?.rail || 'iron', mat: c.look?.railMat, h: 1.0, posts: false }); pts.length = 0; };
      for (let i = 0; i <= 28; i++) { const a = lerp(a0, a1, i / 28), x = cx + Math.cos(a) * (c.R + 0.12), z = cz + Math.sin(a) * (c.R + 0.12); if (host.dist(x, z) < -0.25) pts.push([x, s.y, z]); else flush(); }
      flush();
      // slab edge
      g.m('trim'); g.surf(24, 1, (u, v) => { const a = u * TAU; return [cx + Math.cos(a) * (c.R + 0.04), s.y - v * 0.6, cz + Math.sin(a) * (c.R + 0.04)]; }, { toward: [cx, s.y, cz] });
    }
  }
  if (c.enclosed) enclosure(W, c, g, wood);
}

/** Lined hollow under missing treads [i0,i1). */
function pocket(g, c, h, S, q, wood, look) {
  const dir = Math.sign(h.sweep), A = (i) => h.a0 + h.sweep * (h.f0 + i * S.dt);
  const a0 = A(q.i0), a1 = A(q.i1), r0 = c.r0 - 0.05, r1 = c.R + 0.12;
  const P = (a, r, y) => [c.c[0] + Math.cos(a) * r, y, c.c[1] + Math.sin(a) * r];
  const yLo = treadTop(h, q.i0 - 1, S), yHi = treadTop(h, q.i1, S), yb = q.floor;
  const fwd = (a, s) => [-Math.sin(a) * dir * s, 0, Math.cos(a) * dir * s];
  const mat = wood ? 'planks_dark' : look.soffit || 'stone_dark';
  g.m(mat).c(0.7).ao(0.55);
  const k0 = g.vcount; g.face(P(a0, r0, yb), P(a0, r1, yb), P(a0, r1, yLo), P(a0, r0, yLo), fwd(a0, 1)); g.vao(k0, 0.2); g.vao(k0 + 1, 0.2);
  const k1 = g.vcount; g.face(P(a1, r0, yb), P(a1, r1, yb), P(a1, r1, yHi), P(a1, r0, yHi), fwd(a1, -1)); g.vao(k1, 0.2); g.vao(k1 + 1, 0.2);
  g.m(wood ? 'planks_dark' : 'flags_dark').c(0.5).ao(0.35); sector(g, c.c, r0, r1, a0, a1, yb, 0, 4);
  g.ao(1).c(1);
  // outer shell of the box, seen from the turn below
  g.m(wood ? 'planks_dark' : look.soffit || 'stone').ao(0.7);
  const e = dir * 0.03, b0 = a0 - e, b1 = a1 + e, yo = yb - 0.12;
  g.face(P(b0, r0, yo), P(b0, r1, yo), P(b0, r1, yLo - 0.1), P(b0, r0, yLo - 0.1), fwd(b0, -1));
  g.face(P(b1, r0, yo), P(b1, r1, yo), P(b1, r1, yHi - 0.15), P(b1, r0, yHi - 0.15), fwd(b1, 1));
  for (let i = 0; i < 4; i++) { const p = lerp(b0, b1, i / 4), r = lerp(b0, b1, (i + 1) / 4); g.face(P(p, r0, yo), P(p, r1, yo), P(r, r1, yo), P(r, r0, yo), [0, -1, 0]); }
  g.ao(1);
}

/** Doorway through the drum of an enclosed shaft. */
export function shaftDoor(W, c, s, levels) {
  const R = c.R + 0.1, i = levels.indexOf(s.y), y1 = c.space.y + c.space.h;
  const link = (c.access || []).find((l) => l.A === s.S && Math.abs(l.A.y - s.y) < 0.1);
  const gate = link?.portals.find((P) => P.space === s.S);
  const d = [Math.cos(s.a), Math.sin(s.a)];
  let hw = (s.w || 1.6) / 2, dh = Math.min(2.9, (levels[i + 1] ?? y1) - s.y - 0.2, s.S.h - 0.3), pts = null, reach = R + 0.25, back = 0;
  const direct = gate && !gate.tunnel;
  if (direct) {
    const spec = W.doorSpec(gate);
    reach = (gate.p[0] - c.c[0]) * d[0] + (gate.p[1] - c.c[1]) * d[1];
    if (spec.shape !== 'open' && spec.shape !== 'hoop' && spec.w / 2 < R * 0.9) { hw = spec.w / 2; dh = spec.h; pts = spec.pts; }
  } else if (gate?.tunnel) { const T = link.tunnels[link.tunnels.length - 1]; back = Math.max(0, T.h - dh); hw = Math.min(hw, T.width / 2); }
  else if (s.inside) reach = R + 0.3;
  if (s.door) { dh = s.door.h ?? dh; hw = s.door.hw ?? hw; pts = s.door.pts || null; }
  pts ||= opening('round', hw * 2, dh, 8, Math.min(hw, 0.8));
  return { s, d, hw, dh, pts, reach, back, direct, gate, half: Math.asin(Math.min(0.97, hw / R)) };
}

function enclosure(W, c, g, wood) {
  const S = c.space, R = c.R + 0.1, [cx, cz] = c.c, y0 = c.y0, y1 = S.y + S.h, look = c.look || {};
  const wall = look.wall || (wood ? 'plaster' : S.underground && y0 < 50 ? 'rubble_dark' : 'stone');
  const trim = look.doorTrim || (wood ? 'oak' : 'trim');
  const stops = c.stops.slice().sort((a, b) => a.y - b.y);
  const levels = [...new Set(stops.map((s) => s.y))];
  const doors = stops.map((s) => shaftDoor(W, c, s, levels));
  const P = (a, r, y) => [cx + Math.cos(a) * r, y, cz + Math.sin(a) * r];
  // curved wall strip between angles a0<a1; lo/hi may be functions of angle
  const strip = (a0, a1, lo, hi, r = R, inward = true, n) => {
    if (a1 - a0 < 1e-4) return;
    n ||= Math.max(1, Math.ceil((a1 - a0) / (TAU / 32)));
    const L = typeof lo === 'function' ? lo : () => lo, H = typeof hi === 'function' ? hi : () => hi, sg = inward ? -1 : 1, k = g.vcount;
    for (let i = 0; i <= n; i++) {
      const a = lerp(a0, a1, i / n), ca = Math.cos(a), sa = Math.sin(a), ya = L(a), yb = Math.max(ya, H(a));
      g.vertex(cx + ca * r, ya, cz + sa * r, sg * ca, 0, sg * sa, a * r, ya);
      g.vertex(cx + ca * r, yb, cz + sa * r, sg * ca, 0, sg * sa, a * r, yb);
    }
    for (let i = 0; i < n; i++) { const q = k + i * 2; inward ? g.quadIdx(q, q + 2, q + 3, q + 1) : g.quadIdx(q, q + 1, q + 3, q + 2); }
  };
  const topAt = (pts, x) => { let y = 0; for (let i = 0; i < pts.length - 1; i++) { const a = pts[i], b = pts[i + 1]; if ((a[0] - x) * (b[0] - x) <= 0 && Math.abs(b[0] - a[0]) > 1e-6) y = Math.max(y, lerp(a[1], b[1], (x - a[0]) / (b[0] - a[0]))); } return y; };
  // local frame of a doorway: +Z outward, +X = (cos, -sin) of the yaw
  const ring = (ya, yb, list, r, inward) => {
    if (yb - ya < 0.01) return;
    if (!list.length) { strip(0, TAU, ya, yb, r, inward, 32); return; }
    const cuts = list.map((D) => { const half = Math.asin(Math.min(0.97, D.hw / r)); return { D, half, a: ((D.s.a % TAU) + TAU) % TAU }; }).sort((p, q) => p.a - q.a);
    cuts.forEach((q, i) => {
      const nx = cuts[(i + 1) % cuts.length], end = nx.a - nx.half + (i === cuts.length - 1 ? TAU : 0);
      strip(q.a + q.half, end, ya, yb, r, inward);
      // spandrel over the arch, following the curve of the drum
      const D = q.D, yaw = Math.atan2(D.d[0], D.d[1]), ex = Math.cos(yaw), ez = -Math.sin(yaw);
      const head = (a) => { const x = (Math.cos(a) * ex + Math.sin(a) * ez) * r; return D.s.y + topAt(D.pts, clamp(x, -D.hw + 1e-3, D.hw - 1e-3)); };
      strip(q.a - q.half, q.a + q.half, head, yb, r, inward, 16);
    });
  };
  g.m(wall);
  let y = y0;
  for (const ly of levels) {
    const here = doors.filter((D) => D.s.y === ly), top = Math.min(y1, ly + Math.max(...here.map((D) => D.dh)) + 0.05);
    g.m(wall); ring(y, ly, [], R, true); ring(ly, top, here, R, true);
    for (const D of here) {
      const yaw = Math.atan2(D.d[0], D.d[1]);
      g.in(cx, ly, cz, yaw, () => {
        const zc = (x, r = R) => Math.sqrt(Math.max(0, r * r - x * x));
        const outR = D.s.inside ? R + 0.3 : 0;
        const zEnd = (x) => (outR ? zc(x, outR) : Math.max(D.reach, zc(x) + 0.05));
        g.m(D.direct && D.gate.kind === 'secret' ? wall : trim);
        let u = 0;
        for (let i = 0; i < D.pts.length - 1; i++) {
          const a = D.pts[i], b = D.pts[i + 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < 1e-5) continue;
          const n = [(b[1] - a[1]) / l, -(b[0] - a[0]) / l, 0];
          g.face([a[0], a[1], zc(a[0]) - 0.01], [b[0], b[1], zc(b[0]) - 0.01], [b[0], b[1], zEnd(b[0])], [a[0], a[1], zEnd(a[0])], n, [[zc(a[0]), u], [zc(b[0]), u + l], [zEnd(b[0]), u + l], [zEnd(a[0]), u]]);
          u += l;
        }
        if (D.back > 0.01 || (!D.direct && !D.s.inside)) {
          // close the face toward the access tunnel
          const z = R + 0.25, T = D.dh + D.back + 0.3, w = D.hw + 0.8;
          g.m(D.gate?.tunnel ? W.styleOf(D.gate.tunnel).wall : wall); g.wallHole(-w, w, 0, T, D.pts, z); g.m(wall);
          g.wallHole(-w, w, 0, T, D.pts, z - 0.01, { dir: -1 });
        }
        g.m(look.land || (wood ? 'boards' : 'flags'));
        g.hrect(-D.hw - 0.05, zc(D.hw) - 0.5, D.hw + 0.05, outR ? R + 0.32 : Math.max(D.reach, R) + 0.1, 0.004);
        if (!D.direct && !(D.s.door?.plain)) {
          // moulded surround on the drum side
          g.m(trim);
          const path = D.pts.map((p) => [p[0], p[1], zc(p[0]) - 0.02]);
          g.sweep(path, [[-0.07, 0], [-0.07, 0.1], [-0.03, 0.16], [0.08, 0.16], [0.08, 0]], { side: [0, 0, 1], center: [0.05, 0.06], closed: true });
        }
      });
    }
    y = top;
  }
  g.m(wall); ring(y, y1, [], R, true);
  g.m(look.floor || (wood ? 'boards' : 'flags_dark')).disc(cx, y0, cz, R + 0.1, 24);
  g.m(look.ceil || wall).ao(0.8).disc(cx, y1, cz, R + 0.1, 24, -1); g.ao(1);
  // cornice under the cap
  g.m(trim); g.lathe([[R + 0.01, -0.3], [R - 0.06, -0.26], [R - 0.08, -0.18], [R - 0.18, -0.08], [R - 0.2, 0]], { x: cx, y: y1, z: cz, seg: 32, inward: true });
  for (const T of c.insideOf || []) {
    const here = doors.filter((D) => D.s.S === T), ro = R + 0.3, host = W.styleOf(T);
    const skin = /plaster/.test(host.wall) ? host.wall : host.wall || wall, cap = Math.min(T.y + T.h, Math.max(y1 + 0.3, T.y + 3.4));
    const top = Math.min(cap, T.y + Math.max(0, ...here.map((D) => D.dh)) + 0.05);
    g.m(skin); ring(T.y, top, here, ro, false); ring(top, cap, [], ro, false);
    g.disc(cx, cap, cz, ro, 32);
    g.m(wood ? 'oak_dark' : host.trim || 'trim');
    for (const D of here) {
      const half = Math.asin(Math.min(0.97, D.hw / ro));
      g.lathe([[ro + 0.08, 0], [ro + 0.08, 0.25], [ro, 0.32]], { x: cx, y: T.y, z: cz, seg: 28, arc: TAU - 2 * half, phase: -(D.s.a - half) });
      g.lathe([[ro, 0], [ro + 0.1, 0.12], [ro + 0.12, 0.25], [ro, 0.25]], { x: cx, y: cap - 0.25, z: cz, seg: 32 });
      g.in(cx, T.y, cz, Math.atan2(D.d[0], D.d[1]), () => {
        const zc = (x) => Math.sqrt(Math.max(0, ro * ro - x * x));
        g.sweep(D.pts.map((p) => [p[0], p[1], zc(p[0])]), [[-0.1, 0], [0.08, 0], [0.08, 0.12], [0.03, 0.2], [-0.1, 0.2]], { side: [0, 0, 1], closed: true });
      });
    }
  }
  void P;
}

// ------------------------------------------------------------------ dog-leg
function newelPost(g, x, y, z, h, w, wood) {
  g.blk(x, y, z, w, h, w, 0.025, { skip: 'y' });
  g.blk(x, y, z, w + 0.08, 0.22, w + 0.08, 0.02, { skip: 'y' });
  g.blk(x, y + h - 0.02, z, w + 0.1, 0.1, w + 0.1, 0.025);
  g.lathe([[w * 0.36, 0], [w * 0.22, 0.06], [w * 0.2, 0.1]], { x, y: y + h + 0.08, z, seg: 10 });
  g.ball(x, y + h + 0.16 + w * 0.36, z, w * 0.42, 12, wood ? 1.15 : 1);
}

function wallRail(g, a, b, n, mat, r = 0.025) {
  // a,b on the wall line at rail height; n points off the wall
  const o = (p, k, dy = 0) => [p[0] + n[0] * k, p[1] + dy, p[2] + n[1] * k];
  g.m(mat); g.rod(o(a, 0.09), o(b, 0.09), r, r, 6);
  const L = v3.dist(a, b), k = Math.max(1, Math.round(L / 1.6));
  for (let i = 0; i <= k; i++) { const p = v3.lerp(a, b, 0.06 + (0.88 * i) / k); g.tube([o(p, -0.02, -0.14), o(p, 0.07, -0.1), o(p, 0.09, 0)], 0.013, { seg: 4 }); }
  for (const p of [a, b]) { const q = o(p, 0.09); g.ball(q[0], q[1], q[2], r * 1.5, 6); }
}

function dogleg(W, c, g) {
  const { F, W: Wd, D, w, div, entry, run, y0, y1, H } = c, hw = Wd / 2, wood = c.style === 'wooden';
  const host = W.styleOf(c.lo), wall = host.wall.startsWith('plaster') ? 'plaster' : host.wall, trim = host.trim;
  const ym = (y0 + y1) / 2, z1 = entry + run, top = y1 + H;
  g.in(F.x, 0, F.z, F.yaw, () => {
    const wt = c.stackedAbove ? y1 : top;
    g.m(wall);
    const side = (s) => { for (const [a, b] of [[y0, ym], [ym, y1], [y1, wt]]) if (b > a) g.face([s * hw, a, 0], [s * hw, a, D], [s * hw, b, D], [s * hw, b, 0], [-s, 0, 0]); };
    side(-1); side(1);
    g.vrect(-hw, y0, hw, wt, D, -1);
    // front returns above the gates, following the arch cut in the host wall
    const g0 = c.gates[0], g1 = c.gates[1];
    const front = (P, ya, yb) => {
      const spec = W.doorSpec(P), pts = shift(spec.pts, 0, ya);
      g.m(wall); g.wallHole(-hw, hw, ya, yb, pts, 0.12);
      g.m(host.surround || trim); g.reveal(pts, 0.12, -0.01);
      if (!g.lod && yb - (ya + spec.h) > 0.3) g.archMould(pts.filter((p) => p[1] > ya + 0.01), 'archivoltS', 0.16, 0.07, 0.12);
    };
    front(g0, y0, y1);
    if (!c.stackedAbove) {
      front(g1, y1, top);
      g.m(wood ? 'planks_dark' : 'vault').ao(0.8).hrect(-hw, 0, hw, D, top, false); g.ao(1);
      if (wood) { g.m('oak_dark'); for (let z = 1; z < D; z += 1.6) g.bmm(-hw, top - 0.25, z - 0.1, hw, top, z + 0.1, 0.02); }
      else { g.m(trim); for (let z = 1.5; z < D; z += 2.5) { g.rib([[-hw, top, z], [0, top, z], [hw, top, z]], 0.34, 0.26, 'beam'); for (const s of [-1, 1]) g.in(s * hw, 0, z, -s * Math.PI / 2, () => corbel(g, 0, top - 0.24, 0.3, 0.45, 0.28)); } }
    }
    const hostFloor = host.floor && host.floor !== 'none' ? host.floor : 'flags';
    const fl = wood ? 'boards' : 'flags';
    g.m(wood ? fl : hostFloor);
    if (!c.stackedBelow) g.hrect(-hw, -0.1, hw, z1, y0);
    else g.bx(-hw, y0 - 0.3, -0.1, 0, y0, entry);
    g.m(fl); g.bx(-hw, ym - 0.35, z1, hw, ym, D, 'ZxX');
    g.m(wood ? fl : hostFloor); g.bx(0, y1 - 0.35, -0.1, hw, y1, entry);
    if (!c.stackedAbove) { g.bx(-hw, y1 - 0.35, -0.1, 0, y1, 0.32); g.m(wood ? 'oak_dark' : trim); g.bmm(-hw, y1 - 0.42, 0.1, 0, y1 - 0.3, 0.36, 0.03); }
    const xa = -(w + div) / 2;
    const o = { wood, mat: wood ? 'oak' : trim, thick: 0.4, soffit: wall };
    steps(g, [xa, y0, entry], [xa, ym, z1], w, { ...o, solid: !c.stackedBelow && !wood });
    steps(g, [-xa, ym, z1], [-xa, y1, entry], w, o);
    if (wood) { // boarded soffits
      g.m('planks_dark').ao(0.75);
      const soff = (x, ya, za, yb, zb) => { const n = v3.norm([0, -Math.abs(zb - za), (yb - ya) * Math.sign(zb - za)]); g.face([x - w / 2, ya - 0.16, za], [x + w / 2, ya - 0.16, za], [x + w / 2, yb - 0.16, zb], [x - w / 2, yb - 0.16, zb], n); };
      soff(xa, y0, entry, ym, z1); soff(-xa, ym, z1, y1, entry); g.ao(1);
      g.m('oak_dark'); g.bmm(-hw, ym - 0.5, z1 - 0.05, hw, ym - 0.3, z1 + 0.2, 0.02);
    } else {
      g.m(trim); g.bmm(-hw, ym - 0.45, z1 - 0.02, 0, ym - 0.33, z1 + 0.12, 0.02);
    }
    // spine
    if (wood) {
      balustrade(g, [[-div / 2 + 0.05, y0, entry], [-div / 2 + 0.05, ym, z1]], { style: 'wood', posts: false });
      balustrade(g, [[div / 2 - 0.05, ym, z1], [div / 2 - 0.05, y1, entry]], { style: 'wood', posts: false });
      g.m('oak_dark');
      newelPost(g, 0, y0, z1, ym - y0 + 1.15, 0.26, true);
      newelPost(g, 0, y0, entry, y1 - y0 + 1.15, 0.26, true);
      for (const y of [y0 + 1.1, ym, y1 - 0.4]) g.blk(0, y, entry, 0.32, 0.1, 0.32, 0.02);
      g.blk(0, ym - 0.1, z1, 0.32, 0.1, 0.32, 0.02);
    } else if (c.style === 'narrow') {
      g.m(wall); g.bx(-div / 2, y0, entry, div / 2, wt, z1, 'y');
      g.m(trim); g.cyl(0, y0, entry, div / 2 + 0.03, div / 2 + 0.03, wt - y0, 12, 0); g.cyl(0, ym, z1, div / 2 + 0.03, div / 2 + 0.03, wt - ym, 12, 0);
      for (const [z, y] of [[entry, y0], [z1, ym]]) { g.lathe([[div / 2 + 0.1, 0], [div / 2 + 0.1, 0.25], [div / 2 + 0.03, 0.35]], { x: 0, y, z, seg: 12 }); if (!c.stackedAbove) g.lathe([[div / 2 + 0.03, -0.4], [div / 2 + 0.12, -0.15], [div / 2 + 0.12, 0]], { x: 0, y: wt, z, seg: 12 }); }
    } else {
      g.m(wall); g.bx(-div / 2, y0, entry, div / 2, ym, z1, 'y');
      g.face([-div / 2, ym, z1], [-div / 2, ym, entry], [-div / 2, y1 - 0.3, entry], null, [-1, 0, 0]); g.face([div / 2, ym, z1], [div / 2, ym, entry], [div / 2, y1 - 0.3, entry], null, [1, 0, 0]);
      g.m(trim);
      // raking string course under the balustrade
      g.sweep([[0, ym - 0.2, z1], [0, y1 - 0.2, entry]], [[-0.19, -0.12], [0.19, -0.12], [0.19, 0.2], [-0.19, 0.2]], { closed: true, caps: true });
      newelPost(g, 0, y0, entry, y1 - y0 + 1.1, 0.36, false);
      for (const y of [y0 + 1.2, ym - 0.1, y1 - 0.45]) g.blk(0, y, entry, 0.44, 0.14, 0.44, 0.03);
      balustrade(g, [[0, ym, z1], [0, y1, entry + 0.1]], { style: 'stone', rw: 0.2, cheap: g.lod > 0, posts: false, mat: trim });
      g.m(trim); newelPost(g, 0, ym, z1, 1.1, 0.36, false);
    }
    if (!c.stackedAbove) balustrade(g, [[-hw, y1, 0.2], [-0.15, y1, 0.2]], { style: wood ? 'wood' : 'stone', mat: wood ? 'oak_dark' : trim, posts: false });
    // handrail on the outer walls
    const rm = wood ? 'oak' : 'iron';
    wallRail(g, [-hw, y0 + 0.95, entry], [-hw, ym + 0.95, z1], [1, 0, 0], rm); wallRail(g, [hw, ym + 0.95, z1], [hw, y1 + 0.95, entry], [-1, 0, 0], rm);
    // blind niche on the back wall
    g.in(0, ym, D - 0.01, Math.PI, () => {
      const nw = Math.min(1.4, Wd - 2.2), pts = shift(opening(host.arch, nw, 2.4, 8), 0, 1.0);
      g.m(wood ? 'panel_dark' : 'carving').c(wood ? 1 : 0.8).ao(0.8); g.fill(pts, 0.012); g.ao(1).c(1);
      g.m(wood ? 'oak_dark' : trim); g.archMould(pts, 'archivolt', 0.2, 0.12);
      g.bmm(-nw / 2 - 0.28, 0.86, 0, nw / 2 + 0.28, 1.0, 0.2, 0.025);
    });
  });
}

// ------------------------------------------------------------------ inline
function inline(W, c, g) {
  const wood = c.style === 'wooden' || c.hi.kind === 'attic', r = c.runs[0];
  const host = W.styleOf(c.lo), trim = /trim/.test(host.trim) ? host.trim : 'trim';
  const dx = c.b[0] - c.a[0], dz = c.b[1] - c.a[1], L = Math.hypot(dx, dz), u = [dx / L, dz / L], n = [-u[1], u[0]];
  const at = (t, s, y) => [c.a[0] + dx * t + n[0] * s, y, c.a[1] + dz * t + n[1] * s];
  const Y = (t) => lerp(c.y0, c.y1, t), hw = c.w / 2, rise = c.y1 - c.y0;
  const style = wood ? 'wood' : 'stone', ceil = c.lo.y + c.lo.h, yaw = Math.atan2(u[0], u[1]);
  const free = (s, t, k = 0.4) => { const q = at(t, s * (hw + k), 0); return c.lo.dist(q[0], q[2]) < -0.1; };
  steps(g, r.a, r.b, c.w, { wood, solid: !wood, mat: wood ? 'oak' : trim });
  // frame: local +Z up the flight, local +X = (cos yaw, -sin yaw) = -n
  g.in(c.a[0], c.y0, c.a[1], yaw, () => {
    if (wood) {
      // boarded spandrel and props: the space beneath is solid to walkers
      g.m('planks_grey').c(0.8);
      for (const s of [-1, 1]) { const x = s * (hw - 0.02); g.face([x, 0, 0.4], [x, 0, L], [x, rise - 0.15, L], [x, (0.4 / L) * rise - 0.1, 0.4], [s, 0, 0]); }
      g.vrect(-hw, 0, hw, Math.min(rise, c.lo.h), L, 1); g.c(1);
      g.m('oak_dark');
      for (let z = 1.8; z < L + 0.01; z += (L - 1.8) / Math.max(1, Math.round((L - 1.8) / 2))) for (const s of [-1, 1]) g.blk(s * hw, 0, Math.min(z, L - 0.08), 0.14, Math.min((z / L) * rise - 0.1, c.lo.h), 0.14, 0.015, { skip: 'y' });
      for (const s of [-1, 1]) g.bx(s * hw - 0.05, 0, 0.3, s * hw + 0.05, 0.16, L, 'y');
    } else {
      g.m(host.wall.startsWith('plaster') ? 'stone' : host.wall);
      for (const s of [-1, 1]) { const x = s * (hw + 0.012); g.face([x, 0, 0.9], [x, 0, L + 0.012], [x, rise - 0.42, L + 0.012], [x, (0.9 / L) * rise - 0.42, 0.9], [s, 0, 0]); }
      g.vrect(-hw - 0.012, 0, hw + 0.012, Math.min(rise, c.lo.h), L + 0.012, 1);
      g.m(trim);
      for (const s of [-1, 1]) {
        const x = s * hw;
        g.sweep([[x, 0.9 / L * rise - 0.4, 0.9], [x, rise - 0.4, L]], [[-0.05, -0.06], [0.05, -0.06], [0.05, 0.06], [-0.05, 0.06]], { closed: true, caps: true });
        g.bmm(x - 0.07, 0, 0.5, x + 0.07, 0.28, L + 0.07, 0.02, { skip: 'y' });
      }
      g.bmm(-hw, 0, L - 0.05, hw, 0.28, L + 0.07, 0.02, { skip: 'y' });
    }
    // well lining and trimmer
    const z0 = c.tOpen * L, e = hw + 0.05, ch = c.lo.h;
    g.m(wood ? 'oak_dark' : trim);
    g.bx(-e - 0.12, ch - 0.12, z0, -e, rise, L); g.bx(e, ch - 0.12, z0, e + 0.12, rise, L);
    g.bx(-e - 0.12, ch - 0.12, z0 - 0.12, e + 0.12, rise, z0);
    g.bx(-e - 0.12, ch - 0.12, L, e + 0.12, rise - 0.002, L + 0.12);
    g.m(wood ? 'boards_worn' : trim); g.bx(-e, rise - 0.2, L - 0.06, e, rise + 0.003, L + 0.1, 'y');
  });
  for (const s of [-1, 1]) {
    if (free(s, 0.5)) {
      const k = s * (hw - (wood ? 0.02 : 0.1));
      balustrade(g, [at(0.04, k, Y(0.04)), at(1, k, c.y1)], { style, posts: false, mat: wood ? 'oak_dark' : trim, rw: 0.2 });
      const p = at(0.04, k, c.y0); g.m(wood ? 'oak_dark' : trim); g.in(p[0], c.y0, p[2], yaw, () => newelPost(g, 0, 0, 0, 1.3, wood ? 0.16 : 0.3, wood));
    }
    balustrade(g, [at(c.tOpen, s * (hw + 0.16), c.y1), at(1, s * (hw + 0.16), c.y1)], { style, mat: wood ? 'oak_dark' : trim, rw: 0.22 });
  }
  balustrade(g, [at(c.tOpen - 0.1 / L, -hw - 0.16, c.y1), at(c.tOpen - 0.1 / L, hw + 0.16, c.y1)], { style, posts: false, mat: wood ? 'oak_dark' : trim, rw: 0.22 });
  void ceil;
}

// ------------------------------------------------------------------ channel
function channel(W, c, g) {
  const hw = c.w / 2, H = c.H, f = archFn(0.3), rise = Math.min(0.9, hw * 0.7);
  const gates = (c.gates || []).filter((P) => !P.space.external);
  // distance of a point in front of a gate plane (positive inside the host room)
  const ahead = (P, x, z) => (x - P.p[0]) * P.n[0] + (z - P.p[1]) * P.n[1];
  const nearGate = (x, y, z) => gates.find((P) => Math.abs(y - P.y) < 1.2 && Math.hypot(x - P.p[0], z - P.p[1]) < hw + 1.5);
  c.segs.forEach((s, si) => {
    const a = s.a, b = s.b, L = Math.hypot(b[0] - a[0], b[2] - a[2]), u = [(b[0] - a[0]) / L, (b[2] - a[2]) / L], n = [-u[1], u[0]];
    const P = (t, k, dy) => [a[0] + u[0] * t + n[0] * k, lerp(a[1], b[1], clamp(t / L, 0, 1)) + dy, a[2] + u[1] * t + n[1] * k];
    if (s.flat) { g.m('flags'); g.face(P(-s.e0, -hw, 0.003), P(L + s.e1, -hw, 0.003), P(L + s.e1, hw, 0.003), P(-s.e0, hw, 0.003), [0, 1, 0]); }
    else steps(g, a, b, c.w, { mat: 'trim', thick: 0.5, sides: false });
    const roofed = (t) => {
      const m = P(t, 0, 0);
      if (c.lo.has(m[0], m[2]) && m[1] < c.lo.y + c.lo.h - 0.5) return false;
      if (c.hi.has(m[0], m[2]) && m[1] + H > c.hi.y) return false;
      return true;
    };
    // vaulted roof where enclosed
    const N = Math.max(1, Math.ceil(L / 1));
    const corner = (s.e0 || s.e1) && L < c.w * 1.6;
    for (let i = 0; i < N; i++) {
      let t0 = (i / N) * L - (i ? 0 : s.e0), t1 = ((i + 1) / N) * L + (i === N - 1 ? s.e1 : 0);
      const m = P((t0 + t1) / 2, 0, 0);
      if (!roofed((t0 + t1) / 2)) {
        // start exactly at the gate plane when the cell straddles it
        const G0 = nearGate(m[0], m[1], m[2]); if (!G0) continue;
        const k = u[0] * G0.n[0] + u[1] * G0.n[1]; if (Math.abs(k) < 0.5) continue;
        const tc = -ahead(G0, a[0], a[2]) / k;
        if (k < 0) t0 = Math.max(t0, tc); else t1 = Math.min(t1, tc);
        if (t1 - t0 < 0.02) continue;
      } else {
        const G0 = nearGate(m[0], m[1], m[2]);
        if (G0) { const k = u[0] * G0.n[0] + u[1] * G0.n[1]; if (Math.abs(k) > 0.5) { const tc = -ahead(G0, a[0], a[2]) / k; if (k < 0 && tc < t0 && t0 - tc < 1.1 && i > 0 && !roofed(t0 - L / N / 2)) t0 = tc; if (k > 0 && tc > t1 && tc - t1 < 1.1 && i < N - 1 && !roofed(t1 + L / N / 2)) t1 = tc; } }
      }
      g.m('stone').ao(0.8);
      if (corner || (s.e1 && i === N - 1) || (s.e0 && i === 0)) {
        // flat coffer over a turning bay
        g.face(P(t0, -hw, H), P(t1, -hw, H), P(t1, hw, H), P(t0, hw, H), [0, -1, 0]); g.ao(1);
        continue;
      }
      g.surf(10, 1, (p, q) => { const k = p * 2 - 1; return P(lerp(t0, t1, q), k * hw, H - rise + rise * f(k)); }, { facing: [0, -1, 0], uv: (p, q) => [p * c.w * 1.2, lerp(t0, t1, q)] }); g.ao(1);
      if (i % 3 === 1) { g.m('trim'); g.rib(curve(10, (p) => { const k = (p * 2 - 1) * 0.98; return P(t0, k * hw, H - rise + rise * f(k)); }), 0.25, 0.15); }
    }
    // tympana where a vaulted run meets a flat-roofed turning bay
    const cap = (t, sg) => { g.m('stone').ao(0.8); for (let i = 0; i < 10; i++) { const k0 = (i / 10) * 2 - 1, k1 = ((i + 1) / 10) * 2 - 1; g.face(P(t, k0 * hw, H - rise + rise * f(k0)), P(t, k1 * hw, H - rise + rise * f(k1)), P(t, k1 * hw, H), P(t, k0 * hw, H), [u[0] * sg, 0, u[1] * sg]); } g.ao(1); };
    const isCorner = (q) => q && (q.e0 || q.e1) && Math.hypot(q.b[0] - q.a[0], q.b[2] - q.a[2]) < c.w * 1.6;
    if (!corner) {
      if (s.e1 && N > 1) cap(((N - 1) / N) * L, 1); else if (isCorner(c.segs[si + 1])) cap(L, 1);
      if (s.e0 && N > 1) cap(L / N, -1); else if (isCorner(c.segs[si - 1])) cap(0, -1);
    }
  });
  // close the wall above each gate on the channel side
  for (const P of gates) {
    const spec = W.doorSpec(P); if (spec.shape === 'open') continue;
    g.onWall(P.p[0], P.y, P.p[1], -P.n[0], -P.n[1], () => {
      g.m('stone'); g.wallHole(-hw - 0.4, hw + 0.4, 0, H + 1.2, spec.pts, 0.3);
    });
  }
  for (const w of channelWalls(c)) {
    const n3 = [w.n[0], 0, w.n[1]];
    let A = w.a, B = w.b;
    for (const P of gates) {
      if (Math.abs(w.ya - P.y) > 1.2 && Math.abs(w.yb - P.y) > 1.2) continue;
      if (Math.min(Math.hypot(A[0] - P.p[0], A[1] - P.p[1]), Math.hypot(B[0] - P.p[0], B[1] - P.p[1])) > hw + 1.5) continue;
      const da = ahead(P, A[0], A[1]), db = ahead(P, B[0], B[1]), mix = (t) => [lerp(A[0], B[0], t), lerp(A[1], B[1], t)];
      if (da > -0.3 && db > -0.3) { A = null; break; }
      if (da > 0) A = mix(da / (da - db)); else if (db > 0) B = mix(da / (da - db));
      else if (da > -0.6 && da > db) A = mix(da / (da - db)); else if (db > -0.6 && db > da) B = mix(da / (da - db));
    }
    if (!A) continue;
    const L = Math.hypot(B[0] - A[0], B[1] - A[1]); if (L < 0.02) continue;
    const top = w.mode === 'pit' ? [c.hi.y, c.hi.y] : w.mode === 'open' ? [w.ya, w.yb] : [w.ya + H, w.yb + H];
    const ua = A[0] * -w.n[1] + A[1] * w.n[0], ub = B[0] * -w.n[1] + B[1] * w.n[0];
    g.m('stone'); g.face([A[0], w.ya - 0.5, A[1]], [B[0], w.yb - 0.5, B[1]], [B[0], top[1], B[1]], [A[0], top[0], A[1]], n3, [[ua, w.ya - 0.5], [ub, w.yb - 0.5], [ub, top[1]], [ua, top[0]]]);
    if (w.mode !== 'wall') balustrade(g, [[A[0], top[0], A[1]], [B[0], top[1], B[1]]], { style: 'stone', posts: false });
    else if (Math.abs(w.ya - w.yb) > 1) wallRail(g, [A[0], w.ya + 1, A[1]], [B[0], w.yb + 1, B[1]], w.n, 'iron');
  }
}
