// Permanent way, the Glen Viaduct, tunnel portals and lineside furniture.
import { Geo, TAU, add, sub, mul, mad, cross, norm, lerp, clamp, smoothstep, noise2, rng, spline, dist, mix3, m4 } from './geo.js';
import { Line } from './track.js';
import { archBody } from './bridges.js';
import { fence, rock, ivy, fieldGate } from './props.js';
import { buildStation } from './station.js';

const GAUGE = 0.7525;

/** Strip following the line. prof: [[o,h],...] left->right (increasing o) for an upward/outward surface. */
export function strip(g, L, s0, s1, step, prof, O, o = {}) {
  const n = Math.max(1, Math.ceil((s1 - s0) / step)), W = prof.length, base = g.vcount, p = [0, 0, 0];
  const acc = [0]; for (let k = 1; k < W; k++) acc.push(acc[k - 1] + Math.hypot(prof[k][0] - prof[k - 1][0], prof[k][1] - prof[k - 1][1]));
  const N = prof.map((q, k) => { const a = prof[Math.max(0, k - 1)], b = prof[Math.min(W - 1, k + 1)], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1; return [-dy / l, dx / l]; });
  for (let i = 0; i <= n; i++) {
    const s = lerp(s0, s1, i / n), [dx, dz] = L.dir(s);
    for (let k = 0; k < W; k++) {
      let [oo, h] = prof[k];
      if (o.mod) [oo, h] = o.mod(oo, h, s, k);
      L.at(s, oo, h, p);
      if (o.pv) o.pv(k, s);
      g.vertex(p[0] - O[0], p[1] - O[1], p[2] - O[2], -dz * N[k][0], N[k][1], dx * N[k][0], o.across ? oo : acc[k], s % 1000);
    }
  }
  // increasing o is to the right of travel; (s, o) -> (s, o+1) -> (s+1, o+1)
  for (let i = 0; i < n; i++) for (let k = 0; k < W - 1; k++) { const a = base + i * W + k; g.quadIdx(a, a + 1, a + W + 1, a + W); }
}

function viaduct(S, L, V, s0, s1) {
  const mid = L.at((s0 + s1) / 2), F = S.frame(mid[0], mid[2], 0, 0); F.tag = 'grounds:viaduct';
  const map = (x, y, z) => { const p = L.at(x, z); return [p[0] - F.x, y, p[2] - F.z]; };
  const nmap = (x, n) => { const [dx, dz] = L.dir(x); return [dx * n[0] - dz * n[2], n[1], dz * n[0] + dx * n[2]]; };
  const deck = (s) => L.y(s) - 0.45;
  const gcache = new Map();
  const gnd = (s) => { const k = Math.round(s); let v = gcache.get(k); if (v === undefined) { v = Infinity; for (const o of [-5, 0, 5]) { const p = L.at(k, o); v = Math.min(v, S.H(p[0], p[2])); } gcache.set(k, v); } return v; };
  const gtop = (s) => { let v = -Infinity; for (const o of [-4, 0, 4]) { const p = L.at(s, o); v = Math.max(v, S.H(p[0], p[2])); } return v; };
  // find where real clearance begins
  let a = s0, b = s1; while (a < b && deck(a) - gtop(a) < 7) a += 2; while (b > a && deck(b) - gtop(b) < 7) b -= 2;
  const n = V.arches || 16, pitch = (b - a) / n, pier = clamp(pitch * 0.2, 2.6, 4.2), span = pitch - pier, ring = 1.1, hw = 3.6;
  const arches = [];
  for (let i = 0; i < n; i++) {
    const x0 = a + i * pitch + pier / 2, x1 = x0 + span, m = (x0 + x1) / 2, top = deck(m) - ring - 1.3;
    const floor = Math.max(gtop(x0), gtop(x1));
    const rise = clamp(top - floor - 0.5, span * 0.25, span / 2);
    arches.push({ x0, x1, mid: m, s: span, rise, spring: top - rise, top });
  }
  const xa = Math.max(s0 - 10, a - 14), xb = Math.min(s1 + 10, b + 14);
  const bottom = (s) => gnd(s) - 4;

  // split into a few chunks for culling
  const per = 4;
  for (let c = 0; c * per < n; c++) {
    const A = arches.slice(c * per, c * per + per), first = c === 0, last = (c + 1) * per >= n;
    const ca = first ? xa : A[0].x0 - pier / 2, cb = last ? xb : A[A.length - 1].x1 + pier / 2;
    S.build(`viaduct${c}`, F, (g) => {
      g.R = rng(c + 11);
      archBody(g, { xa: ca, xb: cb, deck, arches: A, hw, ring, bottom, map, nmap, mat: 'viaduct', soffit: 'ashlar_big', ringMat: 'trim', ringTint: 0.72, seg: 20, vsize: 0.9, proud: 1.6 });
      const O = [F.x, 0, F.z], st = g.lo ? 16 : g.hi ? 4 : 8;
      // battered piers with plinths and imposts
      const piers = A.map((q, i) => q.x1 + pier / 2); if (first) piers.unshift(A[0].x0 - pier / 2);
      for (const px of piers) {
        const q = A.find((r) => Math.abs(r.x1 + pier / 2 - px) < 0.1) || A[0], yb = bottom(px), yt = q.spring, H = yt - yb;
        if (H < 3) continue;
        const p = map(px, 0, 0);
        g.in(p[0], 0, p[2], L.yawX(px), () => {
          const hx = pier / 2, bat = (y) => (yt - y) * 0.035;
          g.m('viaduct'); g.c(0.95);
          const fr = (y0, y1, e0, e1, f0, f1) => { const C = (y, e, f) => [[-hx - e, y, hw + f], [hx + e, y, hw + f], [hx + e, y, -hw - f], [-hx - e, y, -hw - f]]; const P = C(y0, e0, f0), Q = C(y1, e1, f1); for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; g.q(P[i], P[j], Q[j], Q[i]); } };
          fr(yb, yt - 0.6, bat(yb) * 0.5 + 0.02, 0.02, bat(yb) * 1.6 + 0.05, 0.05);
          if (!g.lo) {
            g.m('trim'); g.c(0.7); g.b(-hx - 0.25, yt - 0.7, -hw - 0.3, hx + 0.25, yt - 0.1, hw + 0.3, 0.08);
            // pilaster carried up to a refuge in the parapet
            g.m('viaduct'); g.c(1); const yd = deck(px);
            for (const sd of [-1, 1]) { g.b(-hx * 0.55, yt - 0.1, sd * (hw - 0.1), hx * 0.55, yd + 1.5, sd * (hw + 0.7), { ch: 0.06, skip: 'y' }); g.m('trim'); g.c(0.7); g.b(-hx * 0.55 - 0.1, yd + 1.5, sd * (hw - 0.6), hx * 0.55 + 0.1, yd + 1.75, sd * (hw + 0.82), 0.06); g.m('viaduct'); g.c(1); }
            if (H > 16) { g.m('trim_dark'); g.c(0.9); const y = yt - H * 0.45; g.b(-hx - bat(y) * 0.5 - 0.15, y, -hw - bat(y) * 1.6 - 0.2, hx + bat(y) * 0.5 + 0.15, y + 0.6, hw + bat(y) * 1.6 + 0.2, 0.08); }
          }
        });
      }
      // string course, parapets, coping
      for (const sd of [1, -1]) {
        // profiles authored for the +o side, running from the inside over the top to the outside
        const S2 = (pr, mat, tint = 1) => { g.m(mat); g.c(tint); strip(g, L, ca, cb, st, sd > 0 ? pr : pr.slice().reverse().map(([o, h]) => [-o, h]), O); };
        S2([[hw - 0.55, -0.5], [hw - 0.55, 0.75]], 'viaduct');
        S2([[hw, 0.75], [hw, -0.5]], 'viaduct');
        S2(g.lo ? [[hw - 0.6, 0.75], [hw - 0.6, 0.95], [hw + 0.1, 0.95], [hw + 0.1, 0.75]] : [[hw - 0.65, 0.72], [hw - 0.65, 0.92], [hw - 0.4, 1.02], [hw - 0.15, 1.02], [hw + 0.12, 0.92], [hw + 0.12, 0.72]], 'trim', 0.72);
        if (!g.lo) S2([[hw, -0.55], [hw + 0.3, -0.65], [hw + 0.3, -0.95], [hw, -1.15]], 'trim', 0.65);
      }
      // deck slab under ballast
      g.m('ballast'); g.c(0.8); strip(g, L, ca, cb, st, [[-hw + 0.5, -0.42], [hw - 0.5, -0.42]], O);
      // abutment wing walls
      for (const [on, x, dir] of [[first, xa, -1], [last, xb, 1]]) if (on) {
        const p = map(x, 0, 0);
        g.in(p[0], deck(x), p[2], L.yawX(x) + (dir > 0 ? Math.PI : 0), () => {
          for (const sd of [-1, 1]) {
            g.m('viaduct'); g.c(0.95); g.b(-1.5, -8, sd * hw - 1.2, 1.5, 2.2, sd * hw + 1.2, { ch: 0.1, skip: 'y' });
            g.m('trim'); g.c(0.7); g.b(-1.7, 2.2, sd * hw - 1.4, 1.7, 2.6, sd * hw + 1.4, 0.1); g.rev([[1.6, 2.6], [0, 4.2]], 4, { z: sd * hw, flat: true, ph: Math.PI / 4 });
            g.m('viaduct'); g.c(0.9); g.push(); g.transform([-1, 0, sd * hw], sd * 0.5); g.slab([[-16, -8], [0, -8], [0, 0.8], [-16, -2.5]], -0.5, 0.5); g.pop();
          }
        });
      }
      if (g.hi) for (const q of A) if (g.R() < 0.5) { const sd = g.R.sign(), x = q.x0 - pier / 2, p = map(x, 0, sd * (hw + 0.75)), [dx, dz] = L.dir(x); const y0 = gnd(x) + 3; g.in(p[0], 0, p[2], Math.atan2(-dz * sd, dx * sd), () => ivy(g, 0, Math.max(y0, q.spring - 14), 4, Math.min(12, q.spring - y0))); }
    }, { lods: [250, 900, 8000], ground: false, shadow: 2000 });
  }
  // collision
  for (let s = xa; s < xb; s += 8) { const e = Math.min(xb, s + 8); S.col(S.ctx.collision.addRamp(L.at(s, 0, -0.2), L.at(e, 0, -0.2), hw * 2, { tag: F.tag }));
    for (const sd of [-1, 1]) { const p = L.at(s, sd * (hw - 0.3)), q = L.at(e, sd * (hw - 0.3)); S.col(S.ctx.collision.addWall([p[0], p[2]], [q[0], q[2]], Math.min(p[1], q[1]) - 2.5, Math.max(p[1], q[1]) + 1, 0.6, { tag: F.tag })); } }
  arches.forEach((q, i) => { const px = q.x1 + pier / 2, yb = bottom(px), p = L.at(px); S.col(S.ctx.collision.addBox([p[0], (yb + q.spring) / 2, p[2]], [pier / 2, Math.max(0.5, (q.spring - yb) / 2), hw], { yaw: L.yawX(px), tag: F.tag }));
    S.col(S.ctx.collision.addBox([...L.at(q.mid)].map((v, k) => (k === 1 ? q.top - 0.5 : v)), [pitch / 2, 1.8, hw], { yaw: L.yawX(q.mid), tag: F.tag, walkable: false })); });
  S.place(V.id, V.name, mid, { kind: 'viaduct', from: L.at(xa), to: L.at(xb), radius: (xb - xa) / 2, s: (s0 + s1) / 2 });
  // best side view
  const cm = L.at((a + b) / 2), cands = [];
  for (const sd of [-1, 1]) for (const along of [-160, -110, -60, 0, 60, 110, 160]) for (const d of [100, 130, 160, 200]) for (const up of [-10, 5, 20, 35, 50]) {
    const p = L.at((a + b) / 2 + along, sd * d); const gy = S.H(p[0], p[2]);
    const y = Math.max(gy + 8, cm[1] + up); let blocked = 0;
    for (const e of [0.15, 0.3, 0.45, 0.6, 0.75, 0.9]) { const q = L.at(lerp(a, b, e), 0, -20); for (let t = 0.1; t < 0.97; t += 0.07) if (S.H(lerp(p[0], q[0], t), lerp(p[2], q[2], t)) > lerp(y, q[1], t)) { blocked++; break; } }
    const sc = blocked * 10 + Math.max(0, y - cm[1]) * 0.3 + Math.abs(Math.abs(along) - 90) * 0.05 + Math.abs(d - 130) * 0.08;
    cands.push({ sc, p: [p[0], y, p[2]], sd });
  }
  cands.sort((p, q) => p.sc - q.sc);
  let best = cands[0];
  if (S.ctx.services?.get?.('landscape')?.treesNear) {
    let bs = 1e9; const seen = new Set(); let n = 0;
    for (const c of cands) {
      const key = Math.round(c.p[0]) + ',' + Math.round(c.p[2]) + ',' + (c.p[1] > cm[1] + 25); if (seen.has(key)) continue; seen.add(key); if (n++ > 40) break;
      const sc = c.sc + (S.treesBetween(c.p, L.at((a + b) / 2, 0, -6)) + S.treesBetween(c.p, L.at(lerp(a, b, 0.3), 0, -6)) + S.treesBetween(c.p, L.at(lerp(a, b, 0.7), 0, -6))) * 3;
      if (sc < bs) { bs = sc; best = c; }
    }
  }
  S.view('viaduct', best.p, [cm[0], cm[1] - 10, cm[2]], 62);
  { const p = L.at(lerp(a, b, 0.7), best.sd * 80), q = L.at(lerp(a, b, 0.45), 0, -6); let y = Math.max(S.H(p[0], p[2]) + 6, q[1] + 4); for (let k = 0; k < 5 && S.treesBetween([p[0], y, p[2]], q) > 2; k++) y += 8; S.view('viaduct_near', [p[0], y, p[2]], q, 62); }
  return { a: xa, b: xb, mid: (a + b) / 2, side: best.sd };
}

function portal(S, L, s, dir) {
  // dir = +1 when the tunnel continues toward increasing s
  const p = L.at(s), [dx, dz] = L.dir(s), F = S.frame(p[0], p[2], Math.atan2(-dx * dir, -dz * dir), p[1]); F.tag = 'grounds:tunnel';
  const depth = 150;
  S.build('tunnel' + (dir > 0 ? 'E' : 'W'), F, (g) => {
    const r = 3.4, spring = 3.2, W = 11, H = 11;
    g.m('viaduct'); g.c(0.95);
    const A = { x0: -r, x1: r, mid: 0, s: r * 2, rise: r, spring };
    archBody(g, { xa: -W, xb: W, deck: () => H, arches: [A], hw: 1.5, ring: 1.2, bottom: () => -4, mat: 'viaduct', ringMat: 'trim', ringTint: 0.7, proud: 2 });
    g.m('trim'); g.c(0.7); g.b(-W - 0.3, H, -1.8, W + 0.3, H + 0.5, 1.8, 0.1);
    g.m('viaduct'); g.c(0.9); g.b(-W, H + 0.5, -0.6, W, H + 1.6, 1.2, 0.05);
    for (const sd of [-1, 1]) { g.m('viaduct'); g.b(sd * (r + 1.6), -4, 1.4, sd * (r + 3.4), H, 2.4, 0.1); g.push(); g.transform([sd * W, 0, 0], -sd * 0.6); g.scale(sd, 1, 1); g.slab([[0, -5], [18, -5], [18, 1], [0, H]], -0.7, 0.7); g.pop(); }
    // bore
    g.m('rubble_dark'); g.ao(0.3);
    const n = g.lo ? 6 : 14;
    g.surf(n, 6, (u, v) => { const a = u * Math.PI; return [Math.cos(a) * r, spring + Math.sin(a) * r, -1.5 - v * depth]; }, { pv: (u, v) => g.c(Math.max(0.02, 0.6 - v * 4)) });
    for (const sd of [-1, 1]) g.surf(1, 6, (u, v) => [sd * r, lerp(-1, spring, sd > 0 ? u : 1 - u), -1.5 - v * depth], { pv: (u, v) => g.c(Math.max(0.02, 0.6 - v * 4)) });
    g.ao(1); g.c(1); g.m('dark'); g.q([-r, -1, -depth], [r, -1, -depth], [r, spring + r, -depth], [-r, spring + r, -depth]);
    // earth and rock mound swallowing the bore
    g.m('turf'); g.c(0.8, 0.8, 0.75);
    g.surf(g.seg(20, 8), g.seg(24, 8), (u, v) => { const x = lerp(-45, 45, u), z = lerp(-1.5, -depth - 40, v), gy = F.g(x, z); const k = Math.max(0, 1 - (x / 45) ** 2) * (1 - smoothstep(0.8, 1, v)); const top = 10.5 + 6 * smoothstep(0, 0.3, v) + noise2(x * 0.08, z * 0.05) * 2.5; return [x, Math.max(gy - 1, lerp(gy - 1.5, top, smoothstep(0, 0.75, k))), z]; });
    if (!g.lo) { const R = rng(5); for (let i = 0; i < 16; i++) { const x = R.sign() * R.range(9, 30), z = R.range(-12, 2); rock(g, x, Math.max(F.g(x, z), 2), z, R.range(2, 5)); } }
  }, { lods: [200, 700, 4000], ground: false, shadow: 500 });
  for (const sd of [-1, 1]) F.solid(sd * 3.4, -3, -2, sd * 11, 11, 2);
}

export default function buildRailway(S, ctx) {
  const RW = S.plan.railway; if (!RW?.points?.length) return;
  const L = new Line(RW.points);
  const sOf = (p) => L.nearest(p[0], p[2]).s;
  const rail = (S.rail = { L, viaducts: [], start: 190, end: L.length - 190 });

  for (const V of RW.viaducts || []) if (V.start) rail.viaducts.push(viaduct(S, L, V, sOf(V.start), sOf(V.end)));
  const onV = (s) => rail.viaducts.some((v) => s > v.a + 2 && s < v.b - 2);
  portal(S, L, rail.start, -1); portal(S, L, rail.end, 1);

  const ST = S.plan.station;
  rail.stationS = ST ? L.nearest(ST.center[0], ST.center[1]).s : L.length / 2;
  // level crossings
  rail.crossings = [];
  for (const p of S.plan.paths) { let best = null; for (const q of p.samples) { const r = L.nearest(q[0], q[2]); if (r.d < 4 && (!best || r.d < best.d)) best = { ...r, path: p }; } if (best) rail.crossings.push(best); }

  // ---- permanent way ----
  S.defProp('sleeper', (g) => { g.m('timber_dark'); g.c(0.75, 0.72, 0.7); g.b(-1.3, -0.16, -0.13, 1.3, 0, 0.13, { ch: 0, grain: true, skip: 'y' }); if (g.hi) { g.m('iron'); g.c(0.8); for (const s of [-1, 1]) g.b(s * GAUGE - 0.14, 0, -0.08, s * GAUGE + 0.14, 0.05, 0.08, { ch: 0, skip: 'y' }); } }, { lods: [45, 130], cast: false });
  const t0 = rail.start - 150, t1 = rail.end + 150, CH = 160;
  const ground = (s, o) => { const p = L.at(s, o); return S.H(p[0], p[2]) - p[1]; };
  for (let c0 = t0, ci = 0; c0 < t1; c0 += CH, ci++) {
    const c1 = Math.min(t1, c0 + CH), O = L.at((c0 + c1) / 2), F = S.frame(O[0], O[2], 0, O[1]);
    // split chunk at viaduct boundaries
    const cuts = [c0, c1]; for (const v of rail.viaducts) for (const e of [v.a + 2, v.b - 2]) if (e > c0 && e < c1) cuts.push(e); cuts.sort((x, y) => x - y);
    S.build('track' + ci, F, (g) => {
      const st = [4, 8, 20][g.lod];
      for (let k = 0; k < cuts.length - 1; k++) {
        const a = cuts[k], b = cuts[k + 1], via = onV((a + b) / 2);
        if (g.lod === 0) {
          g.m('track_bed'); g.c(1); strip(g, L, a, b, st, [[-1.7, -0.27], [0, -0.25], [1.7, -0.27]], O, { across: true });
          for (const sd of [-1, 1]) {
            const x = sd * GAUGE;
            g.m('rail'); g.c(1); strip(g, L, a, b, st, [[x - 0.07, -0.2], [x - 0.02, -0.14], [x - 0.036, -0.04]], O); strip(g, L, a, b, st, [[x + 0.036, -0.04], [x + 0.02, -0.14], [x + 0.07, -0.2]], O);
            g.m('steel'); g.c(0.8); strip(g, L, a, b, st, [[x - 0.036, -0.04], [x - 0.03, 0], [x + 0.03, 0], [x + 0.036, -0.04]], O);
          }
        } else {
          g.m('track_far'); g.c(1); strip(g, L, a, b, st, [[-1.7, g.lo ? -0.1 : -0.22], [1.7, g.lo ? -0.1 : -0.22]], O, { across: true });
          if (g.lod === 1) for (const sd of [-1, 1]) { g.m('rail'); strip(g, L, a, b, st, [[sd * GAUGE - 0.05, -0.22], [sd * GAUGE, 0], [sd * GAUGE + 0.05, -0.22]], O); }
        }
        if (via) continue;
        // shoulders and embankment down to the ground
        for (const sd of [-1, 1]) {
          const flipP = (pr) => (sd > 0 ? pr : pr.slice().reverse().map(([o, h, t]) => [-o, h, t]));
          const pr = flipP([[1.7, -0.27, 0], [2.3, -0.45, 0], [3.2, -0.9, 0.5], [4.6, -1.6, 1]]);
          const mod = (o, h, s, i) => { const t = pr[i][2]; if (!t) return [o, h]; const gy = ground(s, o); const drop = Math.max(0.6, -0.45 - gy); const oo = Math.sign(o) * (2.3 + drop * 1.7 * (t === 1 ? 1 : 0.45) + 0.2); const g2 = ground(s, oo); return [oo, t === 1 ? Math.min(g2, -0.6) - 0.5 : lerp(-0.45, Math.min(g2, -0.6), 0.5) + 0.05]; };
          g.m('ballast'); g.c(0.9); strip(g, L, a, b, st, pr.slice(sd > 0 ? 0 : 1, sd > 0 ? 3 : 4), O, { mod: (o, h, s, i) => mod(o, h, s, sd > 0 ? i : i + 1) });
          g.m('earth'); g.c(0.85, 0.9, 0.75); strip(g, L, a, b, st, pr.slice(sd > 0 ? 2 : 0, sd > 0 ? 4 : 2), O, { mod: (o, h, s, i) => mod(o, h, s, sd > 0 ? i + 2 : i) });
        }
      }
    }, { lods: [90, 450, 6000], ground: false, opts: { castShadow: false } });
  }
  for (let s = rail.start - 20; s < rail.end + 20; s += 0.72) {
    const p = L.at(s, 0, -0.2), [dx, dz] = L.dir(s), gr = (L.y(s + 1) - L.y(s - 1)) / 2, il = 1 / Math.hypot(1, gr);
    const Z = [dx * il, gr * il, dz * il], X = [dz, 0, -dx], Y = cross(Z, X);
    S.prop('sleeper', p[0], p[1], p[2], 0, 1, { matrix: new Float32Array([X[0], X[1], X[2], 0, Y[0], Y[1], Y[2], 0, Z[0], Z[1], Z[2], 0, p[0], p[1], p[2], 1]) });
  }

  // ---- level crossings ----
  for (const c of rail.crossings) {
    const p = L.at(c.s), F = S.frame(p[0], p[2], L.yawX(c.s), p[1]);
    S.build('crossing', F, (g) => {
      g.m('planks_grey'); g.c(0.7);
      for (const [z0, z1] of [[-0.66, 0.66], [0.82, 2.2], [-2.2, -0.82]]) g.b(-2, -0.3, z0, 2, -0.01, z1, { ch: 0, grain: true });
      for (const sd of [-1, 1]) { const gy = F.g(0, sd * 8); g.m('earth'); g.c(1); g.qo([-2.2, -0.02, sd * 2.2], [2.2, -0.02, sd * 2.2], [2.6, gy - 0.1, sd * 9], [-2.6, gy - 0.1, sd * 9], [0, 1, 0]);
        for (const e of [-1, 1]) g.qo([e * 2.2, -0.02, sd * 2.2], [e * 2.6, gy - 0.1, sd * 9], [e * 4, gy - 0.6, sd * 9], [e * 4, -2, sd * 2.2], [e, 1, 0]);
        fieldGate(g, [-1.8, F.g(-1.8, sd * 9), sd * 9], [1.8, F.g(1.8, sd * 9), sd * 9], sd * 1.5, 1.2); }
    }, { lods: [80, 400], ground: false });
    for (const sd of [-1, 1]) F.ramp([0, F.g(0, sd * 9), sd * 9], [0, 0, sd * 2.2], 4.4);
    F.solid(-2, -1, -2.2, 2, 0, 2.2);
  }

  // ---- lineside: telegraph poles, fences, signals ----
  S.defProp('telegraph', (g) => { g.m('timber_dark'); g.c(0.9); g.rod([0, -1, 0], [0, 7.5, 0], 0.14, 0.09, 7); for (const [y, w] of [[7, 0.9], [6.4, 0.7]]) { g.beam([-w, y, 0], [w, y, 0], 0.09, 0.1, { ch: 0 }); if (g.hi) { g.m('vc'); g.c(0.7); for (const x of [-0.8, -0.4, 0.4, 0.8]) g.cyl(x * w, y + 0.05, 0, 0.04, 0.12, 6); g.m('timber_dark'); g.c(0.9); } } }, { lods: [120, 700], col: [0.15, 7] });
  const nearSt = (s, r = 110) => Math.abs(s - rail.stationS) < r;
  let prev = null;
  for (let s = rail.start + 40; s < rail.end - 40; s += 55) {
    if (onV(s) || onV(s + 20) || onV(s - 20) || nearSt(s)) { prev = null; continue; }
    const p = L.at(s, 6.5); p[1] = S.H(p[0], p[2]);
    const [dx, dz] = L.dir(s); S.prop('telegraph', p[0], p[1], p[2], Math.atan2(dx, dz));
    if (prev) { const a = prev, b = p; S.chunk((a[0] + b[0]) / 2, (a[2] + b[2]) / 2, (g) => { g.m('iron'); for (const o of g.hi ? [-0.7, 0.7] : [0]) { const pts = []; for (let i = 0; i <= 6; i++) { const t = i / 6; pts.push([lerp(a[0], b[0], t) + dz * o, lerp(a[1], b[1], t) + 7.12 - Math.sin(t * Math.PI) * 0.9, lerp(a[2], b[2], t) - dx * o]); } g.tube(pts, 0.015, { seg: 3 }); } }, 'small'); }
    prev = p;
  }
  S.defProp('signal', (g) => {
    g.m('paint_white'); g.c(0.85); g.rod([0, -1, 0], [0, 8, 0], 0.16, 0.1, 8); g.rev([[0.14, 8], [0.05, 8.3], [0.1, 8.45], [0, 8.9]], 8);
    g.m('paint_red'); g.c(1); g.b(0, 6.9, 0.15, 1.5, 7.2, 0.19, 0); g.m('paint_white'); g.b(1.0, 6.89, 0.145, 1.2, 7.21, 0.195, 0);
    g.m('iron'); g.c(1); if (!g.lo) { for (const x of [-0.2, 0.2]) g.rod([x, 0, -0.3], [x, 6.6, -0.2], 0.02, 0.02, 4); if (g.hi) for (let y = 0.3; y < 6.5; y += 0.35) g.rod([-0.2, y, -0.29 + y * 0.015], [0.2, y, -0.29 + y * 0.015], 0.012, 0.012, 3); g.b(-0.4, 6.5, -0.5, 0.4, 6.55, 0.3, 0); }
    g.b(-0.12, 6.6, 0.1, 0.12, 6.9, 0.35, 0); g.m('glow_green'); g.ball(0, 6.75, 0.37, 0.08, 8);
  }, { lods: [100, 500, 1500], col: [0.2, 8] });
  for (const [ds, o, f] of [[-260, -3.6, 0], [260, 3.6, 1], [-95, 3.6, 1], [95, -3.6, 0]]) { const s = rail.stationS + ds; if (onV(s)) continue; const p = L.at(s, o), [dx, dz] = L.dir(s); S.prop('signal', p[0], Math.min(p[1] - 0.5, S.H(p[0], p[2])), p[2], Math.atan2(dx, dz) + (f ? 0 : Math.PI)); }
  // fencing beside the line near the village
  for (const sd of [-1, 1]) for (const [a, b] of [[rail.stationS - 500, rail.stationS - 100], [rail.stationS + 100, rail.stationS + 650]]) {
    const pts = []; for (let s = a; s <= b; s += 12) { const p = L.at(s, sd * 8.5); pts.push([p[0], p[2]]); }
    fence(S, pts, { h: 1.2, rails: 3, step: 3.5, gap: (x, z) => rail.crossings.some((c) => { const q = L.at(c.s); return Math.hypot(q[0] - x, q[2] - z) < 14; }) });
  }
  // keep the corridor clear of later building
  const corr = []; for (let s = rail.stationS - 400; s < rail.stationS + 1200; s += 20) corr.push(L.at(s)); S.addClear(corr, 9, 'rail');

  if (ST) buildStation(S, ctx, rail);
}
