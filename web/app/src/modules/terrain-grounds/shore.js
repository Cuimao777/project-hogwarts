// The white tomb, the shore walk, a jetty and boatshed, and the small furniture of inhabited grounds.
import { Geo, TAU, add, sub, mul, mad, cross, norm, lerp, clamp, smoothstep, noise2, rng, spline, dist, mix3, AN } from './geo.js';
import { sides, wall, hole, windowIn, gableRoof, archFill, keep } from './arch.js';
import { lantern, woodLamp, signpost, fence, fieldGate, drystone, track, patch, rock, placeLamp, placeBench, crate, barrel, bench, ivy } from './props.js';
import { broom } from './pitch.js';

/** Find the waterline walking from (x,z) along (dx,dz). */
export function waterline(S, x, z, dx, dz, max = 120) {
  let t = 0; const lvl = S.plan.waterLevel || 0;
  if (S.H(x, z) < lvl) { while (t > -max && S.H(x + dx * t, z + dz * t) < lvl) t -= 0.5; }
  else while (t < max && S.H(x + dx * t, z + dz * t) > lvl) t += 0.5;
  return [x + dx * t, z + dz * t];
}

/** Timber jetty running from the shore at (x,z) toward yaw. Returns info. */
export function jetty(S, name, x, z, yaw, o = {}) {
  const lvl = S.plan.waterLevel || 0, F = S.frame(x, z, yaw, lvl); F.tag = 'grounds:jetty';
  const w = o.w || 2.4, hw = w / 2, deck = o.deck || 0.9;
  let z0 = 0; while (z0 > -20 && F.g(0, z0) < deck - 0.05) z0 -= 0.5; z0 -= 1;
  let z1 = 4; while (z1 < (o.max || 30) && (F.g(0, z1) > -(o.depth || 1.6) || z1 < (o.min || 14))) z1 += 0.5;
  const head = o.head ?? 3.5, hz0 = z1 - 4;
  const grp = o.group || S.lampGroup, lamps = [];
  const bents = []; for (let zz = z0 + 1; zz < z1; zz += 2.6) bents.push(zz); bents.push(z1 - 0.2);
  const halfAt = (zz) => (zz > hz0 ? hw + head : hw);
  S.build(name, F, (g) => {
    const R = rng(name);
    // piles and bearers
    for (const zz of bents) {
      if (g.lo && bents.indexOf(zz) % 2 && zz < z1 - 1) continue;
      const h = halfAt(zz), xs = h > hw ? [-h, -hw, hw, h] : [-hw, hw];
      for (const px of xs) {
        const bed = Math.max(F.g(px, zz), -12) - 1, tall = (Math.round(zz) + (px > 0 ? 1 : 0)) % 2 === 0 || zz > z1 - 1;
        const top = deck + (tall ? 0.75 + R() * 0.2 : -0.05);
        g.m('timber_grey'); g.jit(0.15, 0.7);
        const lean = [R.range(-0.05, 0.05), R.range(-0.05, 0.05)];
        g.tube(g.hi ? [[px, bed, zz], [px, -0.3, zz], [px, 0.35, zz], [px + lean[0], top, zz + lean[1]]] : [[px, bed, zz], [px, top, zz]], (t) => 0.15 - t * 0.02, { seg: g.seg(8, 4), cap: true, ring: (t, i) => { const k = i < 2 ? 0.45 : i === 2 ? 0.6 : 0.9; g.c(k * 0.95, k, k * 0.9); } });
      }
      g.m('timber_dark'); g.c(1); if (!g.lo) g.beam([-h - 0.25, deck - 0.4, zz], [h + 0.25, deck - 0.4, zz], 0.16, 0.24, { ch: 0 });
      if (g.hi && F.g(0, zz) < -0.5) { g.beam([-hw, deck - 0.5, zz + 0.17], [hw, -0.6, zz + 0.17], 0.06, 0.16, { ch: 0 }); }
    }
    // stringers
    g.m('timber_dark');
    if (!g.lo) for (const px of [-hw + 0.3, 0, hw - 0.3]) g.beam([px, deck - 0.17, z0], [px, deck - 0.17, z1], 0.1, 0.22, { ch: 0 });
    if (head > 0 && !g.lo) for (const s of [-1, 1]) for (const f of [0.5, 0.95]) g.beam([s * (hw + head * f), deck - 0.17, hz0], [s * (hw + head * f), deck - 0.17, z1], 0.1, 0.22, { ch: 0 });
    // planking
    g.m('planks_grey');
    if (g.hi) for (let zz = z0; zz < z1 - 0.1; zz += 0.24) { const h = halfAt(zz + 0.12); g.jit(0.18, 0.78); g.shift(); const e = R.range(-0.04, 0.05), y = deck + R.range(-0.008, 0.008); g.b(-h - 0.1 - e, y - 0.06, zz, h + 0.1 + e * 0.5, y, zz + 0.215, { ch: 0, grain: true, skip: 'y' }); }
    else { g.c(0.8); g.b(-hw - 0.1, deck - 0.08, z0, hw + 0.1, deck, z1, 0); if (head > 0) g.b(-hw - head, deck - 0.08, hz0, hw + head, deck, z1, 0); }
    // handrail on one side of the walkway
    if (o.rail !== false && !g.lo) {
      g.m('timber_grey'); g.c(0.75);
      const rx = -hw + 0.05; let prev = null;
      for (let zz = z0 + 0.5; zz <= hz0; zz += 2.4) { g.beam([rx, deck - 0.3, zz], [rx, deck + 1.0, zz], 0.1, 0.1); if (prev !== null) { g.beam([rx, deck + 1.0, prev], [rx, deck + 1.0, zz], 0.08, 0.08, { ch: 0 }); if (!g.lo) { g.m('rope'); g.tube([0, 0.25, 0.5, 0.75, 1].map((t) => [rx, deck + 0.55 - Math.sin(t * Math.PI) * 0.12, lerp(prev, zz, t)]), 0.018, { seg: 3 }); g.m('timber_grey'); } } prev = zz; }
    }
    // steps down to the water
    if (!g.lo) { g.m('timber_grey'); for (let i = 0; i < 4; i++) g.b(hw + head + 0.05, deck - 0.3 - i * 0.3, z1 - 1.6, hw + head + 0.4, deck - 0.25 - i * 0.3, z1 - 0.8, 0); for (const zz of [z1 - 1.65, z1 - 0.75]) g.beam([hw + head + 0.2, -1, zz], [hw + head + 0.2, deck + 0.9, zz], 0.08); }
    // lamps and clutter
    for (const [lx, lz, a] of [[-hw - head + 0.3, z1 - 0.3, 0.8], [hw + head - 0.3, hz0 + 0.3, -1.57], [hw - 0.2, z0 + 2, -1.57]].slice(0, o.lamps ?? 2)) {
      let lp; g.in(lx, deck, lz, a, () => { lp = g.tp(...woodLamp(g, grp, 2.7)); });
      if (g.first) lamps.push(lp);
    }
    if (!g.lo) {
      g.in(-hw - head + 1.2, deck, hz0 + 0.9, 0.3, () => crate(g, 0.6)); g.in(-hw - head + 1.9, deck, hz0 + 0.7, 1, () => barrel(g, 0.28, 0.75));
      if (g.hi) { g.m('rope'); g.c(0.9); for (let i = 0; i < 4; i++) g.torus(hw + 1, deck + 0.03 + i * 0.035, z1 - 1.2, 0.28 - i * 0.02, 0.022, 14, 4); }
    }
  }, { lods: [70, 300, 2500], ground: false, shadow: 300 });
  F.solid(-hw, deck - 1.6, z0, hw, deck, z1);
  if (head > 0) F.solid(-hw - head, deck - 1.6, hz0, hw + head, deck, z1);
  if (o.rail !== false) F.wall(-hw, z0 + 0.5, -hw, hz0, deck, deck + 1, 0.15);
  const g0 = F.g(0, z0 - 3); if (deck - g0 > 0.3) F.ramp([0, g0, z0 - 3], [0, deck, z0], w);
  for (const l of lamps) S.light(F.w(...l), { i: 14, r: 14, group: grp, glow: 1.3, far: 700 });
  // berths alongside
  const nb = o.berths ?? 2;
  for (let i = 0; i < nb; i++) {
    const s = i % 2 ? 1 : -1, row = i >> 1;
    let bx = s * (hw + head + 1.9), bz = z1 - 2.2 - row * 5.5;
    if (row > 0) { bx = s * (hw + 1.9); bz = hz0 - 3.2 - (row - 1) * 5.5; }
    if (F.g(bx, bz) > -0.8 || F.g(bx, bz - 2) > -0.6) { bx = (i - (nb - 1) / 2) * 3.2; bz = z1 + 3.4; S.berth(F.w(bx, 0, bz), yaw + Math.PI, F.w(clamp(bx, -hw - head, hw + head), deck + 0.6, z1 - 0.2)); continue; }
    S.berth(F.w(bx, 0, bz), yaw + Math.PI, F.w(s * halfAt(bz), deck + 0.6, bz));
  }
  return { F, z0, z1, deck, start: F.w(0, deck, z0), end: F.w(0, deck, z1 - 1) };
}

/** Clinker rowing boat, bow toward +z, keel at y=0. */
export function rowboat(g, L = 3.8, B = 1.35, paint = 'paint_green') {
  const n = g.seg(12, 5), m = g.seg(6, 3);
  const P = (t, v, inset = 0) => { // t stern->bow, v keel->gunwale
    const half = (B / 2) * (t < 0.45 ? lerp(0.62, 1, Math.sin((t / 0.45) * 1.5708)) : Math.max(0, Math.cos(((t - 0.45) / 0.55) * 1.5708)) ** 0.8);
    const sheer = 0.5 + 0.18 * t * t * t + 0.06 * (1 - t) ** 3, keel = 0.25 * smoothstep(0.7, 1, t);
    const a = v * 1.5708, x = half * Math.sin(a) ** 0.8, y = lerp(keel, sheer, 1 - Math.max(0, Math.cos(a)) ** 1.3);
    return [Math.max(0, x - inset), y + inset, (t - 0.5) * L];
  };
  for (const s of [1, -1]) {
    g.m(paint); g.c(0.9);
    g.surf(n, m, (u, v) => { const p = P(u, v); p[0] *= s; return p; }, { flip: s > 0, uv: (u, v) => [v * 0.8, u * L] });
    if (!g.lo) { g.m('planks'); g.c(0.8); g.surf(n, m, (u, v) => { const p = P(u, v, 0.04); p[0] *= s; return p; }, { flip: s < 0 }); }
    g.m('timber'); g.c(0.8); const rail = []; for (let i = 0; i <= n; i++) { const p = P(i / n, 1); p[0] *= s; rail.push(p); } if (!g.lo) g.tube(rail, 0.035, { seg: 4 });
  }
  g.m(paint); const tr = []; for (let i = 0; i <= 6; i++) { const p = P(0, i / 6); tr.push([p[0], p[1]]); } for (let i = 6; i >= 1; i--) tr.push([-tr[i][0], tr[i][1]]);
  g.slab(tr, -L / 2 - 0.03, -L / 2 + 0.02);
  if (!g.lo) { g.m('timber'); g.c(0.85); for (const t of [0.12, 0.42, 0.68]) { const p = P(t, 0.75); g.b(-p[0] + 0.03, p[1], p[2] - 0.13, p[0] - 0.03, p[1] + 0.04, p[2] + 0.13, { ch: 0, grain: true }); } g.beam([0, -0.02, -L / 2], [0, 0.0, L * 0.25], 0.06, 0.08); }
}

function tomb(S, T) {
  const F = S.frame(T.center[0], T.center[1], T.yaw || 0); F.tag = 'grounds:tomb';
  const tw = 5.2, td = 4.2; // terrace half extents
  const [lo, hi] = F.range(tw, td, 0, 0, 6);
  const lift = Math.max(lerp(lo, hi, 0.7), hi - 0.5, F.range(3.4, 2.5, 0, 0, 4)[1] + 0.1); F.y += lift; const foot = lo - lift - 2;
  const grp = S.group('tomb', 'lamp');
  const lamps = [];
  S.build('white_tomb', F, (g) => {
    // terrace of pale stone let into the slope
    g.m('rubble_old'); g.c(1);
    g.b(-tw, foot, -td, tw, -0.15, td, { ch: 0.05, skip: 'yY' });
    g.b(-tw - 0.5, foot, td - 0.5, tw + 0.5, -0.75, td + 0.6, { ch: 0.06, skip: 'y' });
    for (const s of [-1, 1]) ivy(g, s * 3, Math.min(-0.8, F.g(s * 3, td + 0.7)), 4, Math.max(0.8, -F.g(s * 3, td + 0.7)), { z: td + 0.02 });
    g.m('flags'); g.c(1); g.q([-tw, 0, td], [tw, 0, td], [tw, 0, -td], [-tw, 0, -td]);
    g.m('trim'); g.c(1);
    for (const s of [-1, 1]) { g.b(-tw - 0.12, -0.2, s * td - 0.25, tw + 0.12, 0.06, s * td + 0.25, 0.03); g.b(s * tw - 0.25, -0.2, -td, s * tw + 0.25, 0.06, td, 0.03); }
    // low retaining kerb wherever the bank rises above the paving
    g.m('trim'); g.c(0.95);
    { const kerb = (x0, z0, x1, z1) => { const L = Math.hypot(x1 - x0, z1 - z0), n = Math.ceil(L / 1.3); for (let i = 0; i < n; i++) { const ax = lerp(x0, x1, i / n), az = lerp(z0, z1, i / n), bx = lerp(x0, x1, (i + 1) / n), bz = lerp(z0, z1, (i + 1) / n); const top = Math.max(F.g(ax * 1.08, az * 1.1), F.g(bx * 1.08, bz * 1.1), F.g(ax, az)); if (top < -0.05) continue; const y = top + 0.3; g.b(Math.min(ax, bx) - 0.22, -0.2, Math.min(az, bz) - 0.22, Math.max(ax, bx) + 0.22, y, Math.max(az, bz) + 0.22, { ch: 0.03, skip: 'y' }); g.b(Math.min(ax, bx) - 0.28, y, Math.min(az, bz) - 0.28, Math.max(ax, bx) + 0.28, y + 0.1, Math.max(az, bz) + 0.28, 0.03); } };
      kerb(-tw, -td, -2.2, -td); kerb(2.2, -td, tw, -td); for (const s of [-1, 1]) kerb(s * tw, -1.3, s * tw, -0.8); }
    // low balustrade on the lake side
    const bal = (x0, z0, x1, z1) => {
      g.m('marble'); g.c(0.92);
      const L = Math.hypot(x1 - x0, z1 - z0);
      g.beam([x0, 0.12, z0], [x1, 0.12, z1], 0.4, 0.16, { ch: 0.03 }); g.beam([x0, 0.85, z0], [x1, 0.85, z1], 0.42, 0.14, { ch: 0.04 });
      if (g.lo) { g.beam([x0, 0.5, z0], [x1, 0.5, z1], 0.2, 0.6); return; }
      const n = Math.floor(L / (g.hi ? 0.36 : 0.7));
      for (let i = 1; i < n; i++) g.rev(g.hi ? [[0.1, 0], [0.1, 0.06], [0.06, 0.1], [0.11, 0.25], [0.05, 0.45], [0.09, 0.52], [0.09, 0.6]] : [[0.1, 0], [0.08, 0.6]], g.hi ? 8 : 4, { x: lerp(x0, x1, i / n), y: 0.2, z: lerp(z0, z1, i / n) });
    };
    bal(-tw + 0.1, td - 0.1, -1.6, td - 0.1); bal(1.6, td - 0.1, tw - 0.1, td - 0.1);
    g.m('marble'); g.c(0.95); for (const s of [-1, 1]) { g.bc(s * 1.6, 0, td - 0.1, 0.5, 1.0, 0.5, 0.04); g.ball(s * 1.6, 1.18, td - 0.1, 0.2, 10); }
    for (const s of [-1, 1]) bal(s * (tw - 0.1), td - 0.1, s * (tw - 0.1), -0.5);
    for (const [x, z] of [[-tw + 0.1, td - 0.1], [tw - 0.1, td - 0.1], [-tw + 0.1, -0.5], [tw - 0.1, -0.5]]) {
      g.m('marble'); g.c(0.95); g.bc(x, 0, z, 0.6, 1.1, 0.6, 0.04); g.bc(x, 1.1, z, 0.72, 0.12, 0.72, 0.03);
      if (z > 0) { g.m('brass'); g.c(1); g.rev([[0.12, 0], [0.06, 0.15], [0.05, 0.5], [0.1, 0.55]], 8, { x, y: 1.22, z }); const l = lantern(g, x, 1.77, z, 1.1, grp, { metal: 'brass', ring: false, n: 6, glow: 'lamp_soft' }); if (g.first) lamps.push(l); }
      else { g.rev([[0.15, 0], [0.1, 0.12], [0.25, 0.35], [0.22, 0.5], [0.1, 0.6], [0, 0.75]], g.seg(12, 6), { x, y: 1.22, z, crease: 60 }); }
    }
    // approach steps on the uphill side and both flanks
    g.m('trim'); g.c(1);
    const stair = (x, z, yaw, w) => { g.in(x, 0, z, yaw, () => { const dx = Math.sin(yaw), dz = Math.cos(yaw); let gy = F.g(x + dx * 1, z + dz * 1); gy = F.g(x + dx * Math.max(1, -gy * 2.1), z + dz * Math.max(1, -gy * 2.1)); if (gy > 0.1) { const n = Math.ceil(gy / 0.17); for (let i = 0; i < n; i++) g.b(-w / 2, -0.5, i * 0.4, w / 2, (i + 1) * 0.17, (i + 1) * 0.4 + (i === n - 1 ? 1.2 : 0.4), { ch: 0.02, skip: 'y' }); return; } if (gy > -0.1) return; const n = Math.ceil(-gy / 0.17) + 1; for (let i = 0; i < n; i++) g.b(-w / 2, foot, i * 0.36 - 0.1, w / 2, -i * 0.17 - 0.02, (i + 1) * 0.36, { ch: 0.02, skip: 'y' }); }); };
    stair(0, -td, Math.PI, 4); for (const s of [-1, 1]) stair(s * tw, -2.8, s * Math.PI / 2, 2.6);

    // ---- the tomb itself ----
    const L = 1.75, W = 0.85;
    g.m('marble'); g.c(1);
    for (let i = 0; i < 3; i++) { const e = (3 - i) * 0.45; g.b(-L - e, i * 0.18, -W - e, L + e, (i + 1) * 0.18, W + e, { ch: 0.03, skip: 'y' }); }
    const y0 = 0.54;
    g.b(-L - 0.12, y0, -W - 0.12, L + 0.12, y0 + 0.16, W + 0.12, 0.04);
    g.b(-L - 0.05, y0 + 0.16, -W - 0.05, L + 0.05, y0 + 0.26, W + 0.05, 0.04);
    g.c(0.93); g.b(-L + 0.06, y0 + 0.26, -W + 0.06, L - 0.06, y0 + 1.15, W - 0.06, 0.02);
    g.c(1);
    if (!g.lo) sides(g, L * 2 - 0.12, W * 2 - 0.12, (i, len) => {
      const n = i % 2 ? 2 : 5, bw = len / n;
      for (let k = 0; k < n; k++) {
        const cx = -len / 2 + (k + 0.5) * bw, h = hole(cx, y0 + 0.36, bw - 0.2, 0.68);
        g.push(); g.translate(0, 0, 0.07);
        g.b(cx - bw / 2, y0 + 0.26, -0.07, h.x0, y0 + 1.15, 0, 0); g.b(h.x1, y0 + 0.26, -0.07, cx + bw / 2, y0 + 1.15, 0, 0);
        g.b(h.x0, y0 + 0.26, -0.07, h.x1, h.y0, 0, 0); g.b(h.x0, h.y1, -0.07, h.x1, y0 + 1.15, 0, 0);
        archFill(g, h, 0.3, 0.07, { pointed: true });
        if (g.hi) { g.rev([[0.035, 0], [0.025, 0.04], [0.025, 0.36], [0.04, 0.4]], 6, { x: h.x0 + 0.02, y: h.y0, z: -0.02 }); g.rev([[0.035, 0], [0.025, 0.04], [0.025, 0.36], [0.04, 0.4]], 6, { x: h.x1 - 0.02, y: h.y0, z: -0.02 });
          g.push(); g.translate(cx, h.y0 + 0.3, -0.05); g.rotateX(Math.PI / 2); g.torus(0, 0, 0, 0.11, 0.02, 12, 4); g.pop(); }
        g.pop();
      }
    });
    g.b(-L - 0.06, y0 + 1.15, -W - 0.06, L + 0.06, y0 + 1.24, W + 0.06, 0.03);
    g.b(-L - 0.16, y0 + 1.24, -W - 0.16, L + 0.16, y0 + 1.4, W + 0.16, 0.05);
    // gently hipped lid
    const a = L - 0.05, b = W - 0.05, y1 = y0 + 1.4, r = a - b * 0.8;
    const C = [[-a, y1, b], [a, y1, b], [a, y1, -b], [-a, y1, -b]], R0 = [-r, y1 + 0.22, 0], R1 = [r, y1 + 0.22, 0];
    g.q(C[0], C[1], R1, R0); g.t3(C[1], C[2], R1); g.q(C[2], C[3], R0, R1); g.t3(C[3], C[0], R0);
    // a carved phoenix feather along the ridge
    if (g.hi) { g.c(0.97); g.tube(spline([[-1.0, y1 + 0.2, 0], [0, y1 + 0.26, 0.03], [1.0, y1 + 0.21, -0.02]], 8), (t) => 0.03 * (1 - t * 0.7), { seg: 5 });
      for (let i = 0; i < 14; i++) for (const s of [-1, 1]) { const x = -0.7 + i * 0.11, l = 0.32 * Math.sin(((i + 2) / 17) * Math.PI); g.beam([x, y1 + 0.22, 0], [x + 0.22, y1 + 0.22 - l * 0.27, s * l], 0.07, 0.025, { ch: 0 }); } }
    // offerings of white flowers
    if (g.hi) { const R = rng(3); for (const [x, z] of [[-0.8, W + 0.7], [0.6, W + 1.15], [1.2, -W - 0.7], [-L - 0.7, 0.2]]) for (let i = 0; i < 9; i++) { const px = x + R.range(-0.25, 0.25), pz = z + R.range(-0.12, 0.12), py = Math.abs(x) > L + 0.9 || Math.abs(z) > W + 0.9 ? 0.2 : 0.38; g.m('vc'); g.c(0.1, 0.16, 0.06); g.rod([px - 0.3, py, pz], [px, py + 0.04, pz + 0.03], 0.008, 0.008, 3); g.c(0.85, 0.85, 0.8); g.ball(px, py + 0.05, pz + 0.03, 0.045, 6, 0.7); } g.c(1); }
  }, { lods: [60, 250, 2500], ground: false });
  F.solid(-tw, foot, -td, tw, 0, td); F.solid(-3.1, 0, -2.2, 3.1, 0.36, 2.2); F.solid(-1.9, 0, -1, 1.9, 2.1, 1);
  F.wall(-tw, td, tw, td, 0, 1, 0.4); for (const s of [-1, 1]) { F.wall(s * tw, td, s * tw, -0.5, 0, 1, 0.4); let gy = F.g(s * (tw + 1), -2.8); gy = F.g(s * (tw + Math.max(1, -gy * 2.1)), -2.8); if (gy < -0.1) F.ramp([s * (tw - gy * 2.1), gy, -2.8], [s * tw, 0, -2.8], 2.6); }
  { let gy = F.g(0, -td - 1); gy = F.g(0, -td - Math.max(1, -gy * 2.1)); if (gy > 0.1) F.ramp([0, 0, -td], [0, gy, -td - Math.ceil(gy / 0.17) * 0.4], 4); if (gy < -0.1) F.ramp([0, gy, -td + gy * 2.1], [0, 0, -td], 4); }
  for (const l of lamps) S.light(F.w(...l), { i: 3.5, r: 9, group: grp, glow: 0.8, color: [1, 0.7, 0.42], flicker: 0.03 });
  // clipped yews and a gravel walk from the path
  for (const s of [-1, 1]) { S.fput(F, 'yewbush', s * (tw + 2.0), 1.5, 0, [1.0, 1.7, 1.0]); S.fput(F, 'yewbush', s * (tw + 3.5), -td - 2.5, 1, [0.9, 1.4, 0.9]); S.fput(F, 'bush1', s * (tw + 0.8), td + 0.6, 2, 0.8); S.fput(F, 'tuft', s * 2.5, td + 1.2, 1, 1.3); S.fput(F, 'bush1', s * 1.2, td + 1.3, 3, 0.6); S.fput(F, 'bush2', s * 3.6, td + 1.3, 1, 0.7); }
  const path = S.plan.pathById.to_lake;
  if (path) { const q = S.plan.geom.polylineNearest(F.x, F.z, path.samples); S.build('tomb_walk', null, (g) => track(g, S, [[q.x, q.z], F.w2(0, -td + 0.5)], 2.6, { mat: 'gravel', step: 1.5 }), { lods: [300], ground: false, opts: { castShadow: false } }); }
  S.occupy(F.x, F.z, 11);
  S.place('white_tomb', T.name, F.w(0, 0, -3.5), { radius: 8, yaw: F.yaw });
  S.view('tomb', F.w(8, 3.2, 12), F.w(0, 0.8, 0), 50);
  S.view('tomb_near', F.w(-4.3, 1.8, -3.4), F.w(0.3, 1.1, 0.5), 58);
}

function boatshed(S, x, z, yaw) {
  const F = S.frame(x, z, yaw); F.tag = 'grounds:boatshed';
  const w = 5.5, d = 8, H = 3.0, [lo, hi] = F.range(w / 2, d / 2); F.y += lerp(lo, hi, 0.6);
  let lamp;
  S.build('boatshed', F, (g) => {
    g.m('rubble_old'); g.c(0.9); g.b(-w / 2 - 0.15, lo - 3, -d / 2 - 0.15, w / 2 + 0.15, 0.25, d / 2 + 0.15, { ch: 0.06, skip: 'y' });
    // slipway
    const drop = Math.max(0.4, 0.25 - F.g(0, d / 2 + 7));
    g.m('flags'); g.qo([-1.6, 0.25, d / 2], [1.6, 0.25, d / 2], [1.6, 0.25 - drop, d / 2 + 8], [-1.6, 0.25 - drop, d / 2 + 8], [0, 1, 0]);
    g.m('rubble_old'); for (const s of [-1, 1]) g.qo([s * 1.6, -3, d / 2], [s * 1.6, -3, d / 2 + 8], [s * 1.6, 0.25 - drop, d / 2 + 8], [s * 1.6, 0.25, d / 2], [s, 0, 0]);
    g.in(0, 0, 0, -Math.PI / 2, () => { // ridge runs toward the water; side 1 faces the lake
      sides(g, d, w, (i, L) => {
        const hs = i === 1 ? [hole(0, 0.25, 3.4, 2.6, { door: true })] : i % 2 === 0 ? [hole(-1.5, 1.4, 1.0, 0.8), hole(1.5, 1.4, 1.0, 0.8)] : [];
        g.m('boards_tar'); g.c(1); g.shift();
        wall(g, -L / 2, L / 2, 0.25, H, g.lo ? hs.filter((h) => h.door) : hs, 0.1);
        g.push(); g.rotateY(Math.PI); g.m('planks_dark'); g.ao(0.5); wall(g, -L / 2, L / 2, 0.25, H, hs.map((h) => ({ ...h, x0: -h.x1, x1: -h.x0 })), 0, { z: -0.1 }); g.ao(1); g.pop();
        for (const h of hs) if (!h.door && !g.lo) windowIn(g, h, { depth: 0.08, trim: 'paint_cream', tw: 0.08, mat: 'window_dark' });
        if (i === 1) {
          g.m('paint_cream'); g.c(0.8); g.beam([-1.8, 2.95, 0.05], [1.8, 2.95, 0.05], 0.15, 0.25); for (const s of [-1, 1]) g.beam([s * 1.78, 0.25, 0.05], [s * 1.78, 2.9, 0.05], 0.16, 0.14);
          for (const s of [-1, 1]) { g.push(); g.translate(s * 1.75, 0.3, 0.12); g.rotateY(-s * 2.6); g.m('paint_green'); g.c(0.9); g.b(0, 0, -0.03, -s * 1.65, 2.5, 0.03, 0.01); if (g.hi) { g.m('timber_dark'); for (const y of [0.4, 2.0]) g.b(0, y, 0.03, -s * 1.6, y + 0.14, 0.06, 0); g.beam([-s * 0.1, 0.5, 0.05], [-s * 1.5, 2.0, 0.05], 0.03, 0.12); } g.pop(); }
          g.m('iron'); g.c(1); g.rod([0, 4.3, 0], [0, 4.3, 0.9], 0.03, 0.03, 5); const l = lantern(g, 0, 3.5, 0.85, 1.0, S.lampGroup); lamp = g.tp(...l);
        }
        if (!g.lo) { g.m('timber_dark'); for (const e of [-1, 1]) g.beam([e * L / 2, 0.25, 0.03], [e * L / 2, H, 0.03], 0.18, 0.18); }
      });
      gableRoof(g, d, w, H, 2.6, { mat: 'shingle', gable: 'boards_tar', over: 0.5, verge: 0.6, barge: 'paint_cream', fullUnder: true, mossy: 0.6, sag: 0.12 });
    });
    if (!g.lo) {
      g.in(0.6, 0.55, 0.3, 0, () => rowboat(g, 4, 1.4, 'paint_red'));
      g.m('timber'); for (const zz of [-0.8, 1.2]) g.b(-0.2, 0.25, zz - 0.08, 1.4, 0.6, zz + 0.08, 0.01);
      for (let i = 0; i < 4; i++) { const zz = -2.5 + i * 0.5; g.m('timber_fresh'); g.c(0.7); g.rod([-w / 2 + 0.6, 0.3, zz], [-w / 2 + 0.2, 2.7, zz + 0.1], 0.025, 0.025, 5); g.beam([-w / 2 + 0.58, 0.4, zz], [-w / 2 + 0.48, 1.0, zz + 0.02], 0.02, 0.15, { ch: 0 }); }
      // upturned boat on trestles outside
      const bx = w / 2 + 2.2, by = F.g(bx, 0);
      g.m('timber_grey'); g.c(0.8); for (const zz of [-1, 1]) { g.beam([bx - 0.8, by + 0.6, zz], [bx + 0.8, by + 0.6, zz], 0.12); for (const s of [-1, 1]) g.beam([bx + s * 0.7, by - 0.5, zz], [bx + s * 0.5, by + 0.6, zz], 0.1); }
      g.push(); g.transform([bx, by + 1.2, 0], [0, 0.05, Math.PI]); rowboat(g, 3.8, 1.35, 'paint_blue'); g.pop();
    }
  }, { lods: [70, 300, 2000] });
  F.solid(-w / 2, -2, -d / 2, w / 2, 0.25, d / 2); F.solid(-w / 2, 0, -d / 2, w / 2, H, -d / 2 + 0.2); for (const s of [-1, 1]) { F.solid(s * w / 2 - 0.1, 0, -d / 2, s * w / 2 + 0.1, H, d / 2); F.solid(s * 1.7, 0, d / 2 - 0.1, s * w / 2, H, d / 2 + 0.1); }
  F.solid(-w / 2, H, -d / 2, w / 2, H + 1.5, d / 2); F.solid(w / 2 + 1.4, -1, -2, w / 2 + 3, F.g(w / 2 + 2.2, 0) + 1.2, 2);
  S.light(F.w(...lamp), { i: 12, r: 12 }); S.buildings++; S.occupy(x, z, 9);
  return F;
}

export default function buildShore(S, ctx) {
  const G = S.plan.grounds, P = S.plan.pathById, R = rng('shore');
  if (G.white_tomb) tomb(S, G.white_tomb);
  if (G.beech_tree) S.occupy(G.beech_tree.center[0], G.beech_tree.center[1], 5);
  const sw = G.shore_walk;
  if (sw) S.occupy(sw.center[0] - 2, sw.center[1] + 2, 8); // kept clear for other teams' dressing

  const along = (id, s) => { // point and direction at arc length s
    const sm = P[id].samples; let acc = 0;
    for (let i = 1; i < sm.length; i++) { const a = sm[i - 1], b = sm[i], l = Math.hypot(b[0] - a[0], b[2] - a[2]); if (acc + l >= s || i === sm.length - 1) { const t = clamp((s - acc) / (l || 1), 0, 1); return { x: lerp(a[0], b[0], t), z: lerp(a[2], b[2], t), dx: (b[0] - a[0]) / l, dz: (b[2] - a[2]) / l }; } acc += l; }
  };
  const plen = (id) => { const sm = P[id].samples; let acc = 0; for (let i = 1; i < sm.length; i++) acc += Math.hypot(sm[i][0] - sm[i - 1][0], sm[i][2] - sm[i - 1][2]); return acc; };
  const off = (p, o) => [p.x - p.dz * o, p.z + p.dx * o];
  const ok = (x, z, r = 1.5, c = 0.8) => S.clear(x, z) > c && S.free(x, z, r) && S.noTree(x, z, r + 0.5) && S.H(x, z) > 0.4 && S.T.slopeAt(x, z) < 0.12 && S.T.buildingDistance(x, z) > 6;

  // ---- jetty and boatshed on the western shore ----
  if (sw && P.to_lake) {
    let best = null;
    for (let x = sw.center[0] - 110; x <= sw.center[0] - 50; x += 6) {
      const [, wz] = waterline(S, x, sw.center[1] - 20, 0, 1); let d = 0; while (d < 40 && S.H(x, wz + d) > -1.5) d++;
      if (!best || d < best.d) best = { x, wz, d };
    }
    const J = jetty(S, 'shore_jetty', best.x, best.wz, 0.08, { w: 2.2, max: 26, min: 16, depth: 1.4, head: 2.5, berths: 2 });
    const bx = best.x - 13, [, bz] = waterline(S, bx, sw.center[1] - 20, 0, 1);
    const B = boatshed(S, bx, bz - 11, -0.1);
    const q = S.plan.geom.polylineNearest(J.start[0], J.start[2], P.to_lake.samples);
    S.build('jetty_track', null, (g) => { track(g, S, [[q.x, q.z], [lerp(q.x, J.start[0], 0.5) + 2, lerp(q.z, J.start[2], 0.5)], [J.start[0], J.start[2] + 0.5]], 1.8, { step: 2 }); track(g, S, [[lerp(q.x, J.start[0], 0.4) + 1, lerp(q.z, J.start[2], 0.4)], B.w2(4.5, -5), B.w2(5.5, 5)], 1.4, { step: 2, taper: true }); }, { lods: [400], ground: false, opts: { castShadow: false } });
    S.addClear([[q.x, q.z], [J.start[0], J.start[2]]], 1, 'jetty');
    S.fput(B, 'barrel', -3.6, 2.5); S.fput(B, 'crate', -3.7, 3.4, 0.4); S.fput(B, 'woodpile_s', -3.3, -1.5, -Math.PI / 2);
    S.place('shore_jetty', 'Lakeside Jetty', J.end, { kind: 'jetty', radius: 15, start: J.start });
    S.perch(J.F.w(1.1, J.deck + 0.85, J.z1 - 0.2), 0);
    S.view('jetty', J.F.w(16, 3.5, J.z1 + 8), J.F.w(-5, 1.5, 2), 55);
  }

  // ---- benches and lanterns on the shore walk ----
  if (P.to_lake) {
    const L = plen('to_lake'); let n = 0, firstB = null;
    for (let s = 150; s < L - 20; s += 9) {
      const p = along('to_lake', s); if (S.H(p.x, p.z) > 6) continue;
      // side toward the water
      const A = off(p, 4), Bq = off(p, -4), sd = S.H(...A) < S.H(...Bq) ? 1 : -1;
      const [x, z] = off(p, sd * 3.2);
      if (!ok(x, z, 6, 1)) continue;
      const yaw = Math.atan2(-p.dz * sd, p.dx * sd);
      placeBench(S, x, z, yaw, n % 3 === 2 ? 'bench_wood' : 'bench'); S.occupy(x, z, 22);
      if (n % 2 === 0) { const [lx, lz] = off(along('to_lake', s + 5), -sd * 2.4); if (S.noTree(lx, lz, 1)) placeLamp(S, lx, lz, yaw, 'woodlamp', { i: 10 }); }
      if (!firstB) firstB = { x, z, yaw };
      n++;
    }
    if (firstB) { const { x, z, yaw } = firstB, y = S.H(x, z), fx = Math.sin(yaw), fz = Math.cos(yaw); S.view('shore', [x - fx * 5 + fz * 4, y + 2.0, z - fz * 5 - fx * 4], [x + fx * 10, y + 0.5, z + fz * 10], 60); }
    S.place('shore_walk', sw?.name, [sw.center[0], S.H(...sw.center), sw.center[1]], { radius: 60 });
  }

  // ---- signposts at junctions ----
  const post = (from, arms) => {
    // find a free corner near `from`
    for (let k = 0; k < 40; k++) {
      const a = k * 2.4, r = 4 + k * 0.25, x = from[0] + Math.cos(a) * r, z = from[1] + Math.sin(a) * r;
      if (S.clear(x, z) < 0.9 || S.clear(x, z) > 4 || !S.free(x, z, 1) || !S.noTree(x, z, 1.5)) continue;
      const y = S.H(x, z), list = arms.filter((q) => q[1]).map(([n, t]) => [n, Math.atan2(-(t[1] - z), t[0] - x)]);
      S.chunk(x, z, (g) => g.in(x, y, z, 0, () => signpost(g, list)), 'small');
      S.col(ctx.collision.addCylinder([x, y - 0.5, z], 0.12, 3, { tag: 'grounds:signpost' })); S.occupy(x, z, 2);
      S.perch([x, y + 2.8, z], a);
      return;
    }
  };
  const pt = (id, s) => { if (!P[id]) return null; const p = along(id, s < 0 ? plen(id) + s : s); return [p.x, p.z]; };
  const near = (id, q) => { if (!P[id] || !q) return 0; return S.plan.geom.polylineNearest(q[0], q[1], P[id].samples).s; };
  const J1 = pt('to_pitch', 0); if (J1) post(J1, [['p_pitch', pt('to_pitch', 40)], ['p_castle', pt('drive', 60)], ['p_hogsmeade', pt('drive', near('drive', J1) + 50)]]);
  const J2 = pt('to_hut', 0); if (J2) post(J2, [['p_hut', pt('to_hut', 40)], ['p_castle', pt('drive', 0)], ['p_pitch', pt('drive', 120)]]);
  const J3 = pt('to_greenhouses', 0); if (J3) post(J3, [['p_green', pt('to_greenhouses', 30)], ['p_hut', pt('to_hut', near('to_hut', J3) + 40)], ['p_castle', pt('to_hut', near('to_hut', J3) - 40)]]);
  const J4 = pt('to_lake', 0); if (J4) post(J4, [['p_lake', pt('to_lake', 40)], ['p_green', pt('to_greenhouses', near('to_greenhouses', J4) + 40)]]);
  const J5 = pt('forest_path', 14); if (J5) post(J5, [['p_forest', pt('forest_path', 60)]]);
  const J6 = pt('to_paddock', 12); if (J6) post(J6, [['p_paddock', pt('to_paddock', 50)]]);
  const J7 = pt('station_road', 6); if (J7) post(J7, [['p_hogsmeade', pt('station_road', 50)], ['p_boats', pt('station_path', 10)]]);
  const J8 = pt('station_path', 4); if (J8) post(J8, [['p_boats', pt('station_path', 40)]]);
  const J9 = pt('high_street', 4); if (J9) post(J9, [['p_station', pt('station_road', -40)], ['p_hogsmeade', pt('high_street', 40)]]);
  const J10 = pt('coach_road', 30); if (J10) post(J10, [['p_castle', pt('drive', -40)], ['p_hogsmeade', pt('coach_road', 80)]]);

  // ---- walls and fences ----
  const beside = (id, s0, s1, o, step = 8, wob = 1.5) => { const out = []; for (let s = s0; s <= s1; s += step) out.push(off(along(id, s), o + noise2(s * 0.02, o) * wob)); return out; };
  const blocked = (x, z) => !S.free(x, z, 2) || S.T.buildingDistance(x, z) < 8 || S.T.slopeAt(x, z) > 0.3;
  const wallRun = (pts, o) => { if (pts.length > 1) drystone(S, pts, { gap: blocked, ...o }); };
  const fenceRun = (pts, o) => { if (pts.length > 1) fence(S, pts, { gap: blocked, far: true, ...o }); };
  if (P.drive) {
    const L = plen('drive');
    fenceRun(beside('drive', 175, 330, 9), { style: 'estate', h: 1.2, step: 3 });
    fenceRun(beside('drive', 190, 300, -9), { style: 'estate', h: 1.2, step: 3 });
    wallRun(beside('drive', 560, 760, 8, 8, 2), { h: 1.3 });
    wallRun(beside('drive', 600, 720, -8, 8, 2), { h: 1.2, ruin: 0.4 });
    wallRun(beside('drive', L - 260, L - 40, -7.5, 8, 1), { h: 1.4 });
    wallRun(beside('drive', L - 200, L - 40, 7.5, 8, 1), { h: 1.4 });
    for (let s = 250; s < L - 50; s += 260) { const p = along('drive', s), [x, z] = off(p, 5.2); if (ok(x, z, 1, 0.5)) S.put('milestone', x, z, Math.atan2(p.x - x, p.z - z)); }
  }
  if (P.coach_road) {
    const L = plen('coach_road');
    for (let s = 60, k = 0; s < L - 150; s += 420, k++) wallRun(beside('coach_road', s, s + 140, (k % 2 ? 1 : -1) * 6.5), { h: 1.2, ruin: 0.5, lite: s > 300 && s < L - 500 });
    for (let s = 300; s < L; s += 400) { const p = along('coach_road', s), [x, z] = off(p, -4.6); if (ok(x, z, 1, 0.5)) S.put('milestone', x, z, Math.atan2(p.x - x, p.z - z)); }
  }
  if (P.to_hut) { wallRun(beside('to_hut', 190, 290, 5), { h: 1.1, ruin: 0.3 }); fenceRun(beside('to_hut', 360, 450, -4.5), { h: 1.15, rails: 3, rough: 1.3, broken: 0.1 }); }
  if (P.to_pitch) { const L = plen('to_pitch'); fenceRun(beside('to_pitch', 40, 170, 5), { h: 1.2, rails: 3 }); wallRun(beside('to_pitch', L - 190, L - 90, -5.5), { h: 1.2 }); }
  if (P.to_lake) wallRun(beside('to_lake', 60, 170, 4.5), { h: 1.1, ruin: 0.4 });
  // an old sheepfold and field enclosures in the open ground west of the lawns
  const fold = (cx, cz, rx, rz, rot, o = {}) => {
    const c = Math.cos(rot), s = Math.sin(rot), pts = [];
    for (let i = 0; i <= 16; i++) { const a = (i / 16) * TAU, k = 1 / Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a))) * 0.85 + 0.15, x = Math.cos(a) * rx * k, z = Math.sin(a) * rz * k; pts.push([cx + x * c - z * s + noise2(i, cx) * 3, cz + x * s + z * c + noise2(i, cz) * 3]); }
    if (pts.filter(([x, z]) => S.T.slopeAt(x, z) > 0.2 || S.H(x, z) < 3 || !S.noTree(x, z, 3)).length > 5) return false;
    wallRun(pts, { h: 1.25, ruin: 0.45, lite: true, gap: (x, z) => blocked(x, z) || Math.hypot(x - pts[3][0], z - pts[3][1]) < 3, ...o });
    return true;
  };
  if (fold(-360, -110, 45, 32, 0.3)) for (let i = 0; i < 5; i++) { const x = -360 + R.range(-25, 25), z = -110 + R.range(-15, 15); if (ok(x, z, 3)) S.put(i < 2 ? 'haystack' : 'haybale', x, z, R() * 6); }
  fold(-150, -420, 50, 35, -0.2, { ruin: 0.6 });
  if (fold(160, -400, 40, 28, 0.6)) for (let i = 0; i < 6; i++) { const x = 160 + R.range(-22, 22), z = -400 + R.range(-14, 14); if (ok(x, z, 3)) S.put('haybale', x, z, R() * 6); }

  // ---- wayside clutter ----
  const cluster = (id, s, side, items) => {
    if (!P[id]) return; const L = plen(id); if (s < 0) s += L;
    for (let tries = 0; tries < 8; tries++) {
      const p = along(id, clamp(s + tries * 7, 0, L)), [x, z] = off(p, side * (P[id].width / 2 + 4));
      if (!ok(x, z, 4, 2.5)) continue;
      const yaw = Math.atan2(p.dx, p.dz);
      items.forEach(([n, a, b, r = 0, sc = 1]) => { const px = x + Math.cos(yaw) * a * side + Math.sin(yaw) * b, pz = z - Math.sin(yaw) * a * side + Math.cos(yaw) * b; S.put(n, px, pz, yaw + r, sc); });
      S.occupy(x, z, 5); return;
    }
  };
  cluster('to_hut', 250, -1, [['cart_sacks', 0, 0, 0.2], ['sacks', 0, 4.5, 1], ['barrel', -1.5, -2.5], ['barrel', -2.1, -2.0]]);
  cluster('to_hut', -60, 1, [['logpile', 0, 0, 0.1], ['logpile', -2.6, 0.5, 0], ['stump', 1.5, 3.5], ['cart_logs', 0, -6, 0.3]]);
  cluster('forest_path', 45, 1, [['logpile', 0, 0], ['woodpile', 0, 4, 1.57], ['stump', 1.8, 2.5]]);
  cluster('to_greenhouses', 25, 1, [['cart_barrels', 0, 0, -0.2], ['crate', 1, 4.2, 0.3], ['crate_l', -0.5, 5, 1.2]]);
  cluster('to_pitch', 120, -1, [['cart_none', 0, 0, 0.4], ['crate_l', 0, -3.5, 0.2], ['barrel', 1.2, -4.5], ['haybale', -1, 5]]);
  cluster('drive', 420, 1, [['cart_hay', 0, 0, 0.1], ['haybale', -1, 5, 0.5], ['haybale', 0.5, 6.2, 1.4]]);
  cluster('drive', -120, 1, [['woodpile', 0, 0, 1.57], ['woodpile', 0, 2.8, 1.57], ['cart_logs', -3, 1, 0.2]]);
  cluster('to_lake', 120, -1, [['bench_wood', 1.5, 0, 1.57]]);
  cluster('to_paddock', 70, 1, [['haybale', 0, 0], ['haybale', -1.4, 0.6, 0.7], ['trough', 0.5, 4, 1.57]]);
  cluster('coach_road', 500, 1, [['cart_barrels', 0, 0], ['barrel', 0, -3]]);
  // wayside lanterns on the busier footpaths
  for (const [id, every] of [['to_hut', 70], ['to_greenhouses', 60], ['to_pitch', 80], ['harbour_walk', 40]]) {
    if (!P[id]) continue; const L = plen(id);
    for (let s = 35, k = 0; s < L - 25; s += every, k++) { const p = along(id, s), sd = k % 2 ? 1 : -1, [x, z] = off(p, sd * (P[id].width / 2 + 1.1)); if (S.free(x, z, 6) && S.clear(x, z, id) > 1 && S.noTree(x, z, 1.2) && S.T.slopeAt(x, z) < 0.2 && Math.abs(S.H(x, z) - S.H(p.x, p.z)) < 1) placeLamp(S, x, z, Math.atan2(p.x - x, p.z - z), 'woodlamp', { i: 10 }); }
  }
  // benches on the lawn edges
  for (const [x, z, tx, tz] of [[-30, -150, 0, -100], [32, -165, 0, -100], [-95, -190, 0, -120], [24, -290, 0, -100]]) if (ok(x, z, 3, 2)) { placeBench(S, x, z, Math.atan2(tx - x, tz - z)); S.occupy(x, z, 3); }

  // ---- flying lawn: marker poles and a broom rack ----
  const FL = G.flying_lawn;
  if (FL) {
    const F = S.frame(FL.center[0], FL.center[1], FL.yaw || 0), hw = FL.size[0] / 2, hd = FL.size[1] / 2;
    S.defProp('marker', (g) => { for (let i = 0; i < 6; i++) { g.m(i % 2 ? 'paint_red' : 'paint_white'); g.c(0.85); g.rod([0, i * 0.8 - (i ? 0 : 0.5), 0], [0, i * 0.8 + 0.8, 0], 0.07, 0.07, 6); } g.m('cloth_gryffindor'); g.surf(6, 1, (u, v) => [0.05 + u * 1.6, 4.75 - (1 - v) * 0.6 * (1 - u * 0.9) - u * 0.27, 0], { pv: (u) => g.anim(AN.FLAG, 0, 1, u), nfn: () => [0, 0, 1] }); g.still(); }, { lods: [150, 800], pad: 2, col: [0.1, 4.8] });
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) S.fput(F, 'marker', sx * (hw + 2), sz * (hd + 2));
    for (const sx of [-0.5, 0, 0.5]) S.fput(F, 'marker', sx * hw * 1.2, hd + 3);
    const [rx, rz] = F.w2(-hw * 0.6, hd + 4), ry = S.H(rx, rz);
    S.chunk(rx, rz, (g) => g.in(rx, ry, rz, F.yaw, () => {
      g.m('timber'); for (const s of [-1.6, 1.6]) { g.beam([s, -0.3, -0.4], [s, 1.3, 0], 0.08); g.beam([s, -0.3, 0.4], [s, 1.3, 0], 0.08); } g.beam([-1.8, 1.25, 0], [1.8, 1.25, 0], 0.08);
      for (let i = 0; i < 9; i++) broom(g, [-1.4 + i * 0.35, 1.6, 0.02], [-1.4 + i * 0.35 + 0.05, 0.02, 0.55]);
      g.in(2.6, 0, 0, 0.3, () => crate(g, 1.0, 0.5, 0.6));
    }), 'small');
    S.col(ctx.collision.addBox([rx, ry + 0.6, rz], [1.8, 0.7, 0.5], { yaw: F.yaw, tag: 'grounds:rack' }));
    S.place('flying_lawn', FL.name, F.w(0, 0, 0), { radius: 50 });
  }
}
