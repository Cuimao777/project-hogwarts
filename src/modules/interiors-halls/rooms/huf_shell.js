// Hufflepuff common room: burrow shell, ribbed dome, round windows and round doors.
import { doorOutline } from '../arch.js';
import { arc2, circle2, bez } from '../kit.js';
import { v3, lerp, clamp, saturate, smoothstep, PI, TAU, D2R, wrapA, pol, yawIn, timber, timberMould, arcMould, arcBand, bent, latheZ, spline, rng, wallM, ringFrame } from './huf_util.js';

export const RW = 8.0;      // inner wall radius
export const SPRING = 2.62; // ceiling springing between bays
export const CROWN = 4.32;
export const HUB = 1.25;    // radius of the central ring

const smax = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.max(a, b) + h * h * k * 0.25; };

/** Lay out bays around the room from the plan windows and door. */
export function makeLayout(room) {
  const wins = room.windows.slice().sort((p, q) => p.ang - q.ang);
  const D = room.doorways[0];
  const doorA = D ? Math.atan2(D.l[2], D.l[0]) : -76.6 * D2R;
  const step = wins.length > 1 ? (wins[wins.length - 1].ang - wins[0].ang) / (wins.length - 1) : 27 * D2R;
  const ribs = [];
  const w0 = wins[0].ang - step / 2, w1 = wins[wins.length - 1].ang + step / 2;
  for (let i = 0; i <= wins.length; i++) ribs.push(w0 + i * step);
  let dA = doorA; while (dA < w1) dA += TAU;
  const dh = 14 * D2R;
  const fill = (a, b, n) => { for (let i = 1; i < n; i++) ribs.push(lerp(a, b, i / n)); };
  fill(w1, dA - dh, 4); ribs.push(dA - dh, dA + dh); fill(dA + dh, w0 + TAU, 3);
  const bays = ribs.map((a0, i) => { const a1 = i + 1 < ribs.length ? ribs[i + 1] : ribs[0] + TAU; return { i, a0, a1, a: (a0 + a1) / 2, half: (a1 - a0) / 2, w: (a1 - a0) * RW, top: 3.15, reach: 2.2, kind: 'plain' }; });
  wins.forEach((w, i) => Object.assign(bays[i], { kind: 'window', win: w, top: 3.98, reach: 3.4 }));
  const kinds = ['cacti', 'tapestry', 'books', 'dorm', 'entry', 'hall', 'dorm', 'hearth'];
  kinds.forEach((kd, j) => { const b = bays[wins.length + j]; if (b) b.kind = kd; });
  for (const b of bays) {
    if (b.kind === 'hearth') Object.assign(b, { top: 3.95, reach: 3.4 });
    if (b.kind === 'entry') Object.assign(b, { top: 3.45, D });
    if (b.kind === 'dorm') Object.assign(b, { top: 3.2 });
    if (b.kind === 'cacti' || b.kind === 'books' || b.kind === 'tapestry') Object.assign(b, { top: 3.35 });
  }
  const bayAt = (a) => { let q = a; while (q < ribs[0]) q += TAU; while (q >= ribs[0] + TAU) q -= TAU; return bays.find((b) => q >= b.a0 && q < b.a1) || bays[0]; };
  const base = (r) => { const u = saturate((RW - r) / RW); return SPRING + (CROWN - SPRING) * (1 - Math.pow(1 - u, 3.0)) * 1.0; };
  const arch = (b, a) => { const q = clamp(Math.abs(wrapA(a - b.a)) / b.half, 0, 1); return Math.pow(Math.max(0, 1 - q * q), 0.62); };
  const ceil = (r, a) => {
    const b = bayAt(a), d = Math.max(0, RW - r), h0 = base(r);
    const lift = (b.top - SPRING) * arch(b, a);
    if (lift <= 1e-4) return h0;
    const fall = 1 - smoothstep(0, b.reach, d);
    // vault runs inward and melts into the dome
    const v = SPRING + lift * (0.25 + 0.75 * fall) + (h0 - SPRING) * (1 - 0.55 * fall) * 1.0;
    return -smax(-(CROWN + 0.04), -smax(h0, v, 0.3 * Math.min(1, lift * 4) + 1e-3), 0.2);
  };
  const ceilXZ = (x, z) => ceil(Math.hypot(x, z), Math.atan2(z, x));
  return { wins, D, doorA: dA, ribs, bays, bayAt, ceil, ceilXZ, base, find: (k) => bays.filter((b) => b.kind === k) };
}

// ------------------------------------------------------------------ openings
const WIN = { throatR: 8.3, r0: 0.735, rx: 1.06, up: 0.84, dn: 0.96 };
function winMouth(t, grow = 0) { // t angle around the window, returns [x, y] relative to centre
  const c = Math.cos(t), s = Math.sin(t);
  return [c * (WIN.rx + grow), s * ((s > 0 ? WIN.up : WIN.dn) + grow)];
}

export function buildShell(room, L) {
  const k = room.k, R = rng('huf_shell');
  const holes = [];
  const seam = L.ribs[0];
  const U = (a) => { let q = a; while (q < seam) q += TAU; while (q >= seam + TAU) q -= TAU; return q * RW; };

  for (const b of L.bays) {
    if (b.kind === 'window') {
      const cy = b.win.sill + b.win.height / 2; b.cy = cy;
      const pts = []; for (let i = 0; i < 40; i++) { const [x, y] = winMouth((i / 40) * TAU, 0.04); pts.push([U(b.a) + x, cy + y]); }
      holes.push({ pts });
    } else if (b.kind === 'entry' || b.kind === 'dorm') {
      const g = b.kind === 'entry' ? { ...ENTRY } : { r: 0.98, cy: 0.92, flare: 0.2, depth: 0.42 };
      b.door = g;
      const out = doorOutline({ shape: 'circle', r: g.r + g.flare + 0.05, cy: g.cy, w: 1, h: 1 });
      holes.push({ pts: out.map(([x, y]) => [U(b.a) + x, y < 1e-3 ? -0.05 : y]) });
    }
  }

  // ---- wall
  k.m('huf_plaster');
  const top = 4.3;
  for (const b of L.bays) {
    const u0 = U(b.a) - b.half * RW, u1 = U(b.a) + b.half * RW;
    k.wall(u0, 0, u1, Math.min(top, b.top + 0.12), holes, {
      step: 0.35, vstep: 0.45,
      map: (u, y) => { const a = u / RW, c = Math.cos(a), s = Math.sin(a); return [c * RW, y, s * RW, -c, 0, -s]; },
      pen: (u, y) => { const e = L.ceil(RW, u / RW); k.occ(lerp(0.62, 1, smoothstep(0, 0.9, Math.min(y, e - y + 0.1))) * lerp(0.8, 1, smoothstep(0, 0.6, Math.min(u - u0, u1 - u)))); k.dirt(0.25 * (1 - smoothstep(0.8, 1.8, y))); },
    });
  }
  k.pen();

  buildCeiling(k, L, R);
  buildRibs(room, k, L, R);
  buildWainscot(k, L);
  for (const b of L.bays) {
    if (b.kind === 'window') buildWindow(room, k, b, L);
    if (b.door) buildPortal(room, k, b, L);
  }

  // colliders
  room.floorCol();
  const N = 48, cut = L.doorA, ch = 1.05 / RW;
  for (let i = 0; i < N; i++) {
    let a0 = cut + ch + ((TAU - 2 * ch) * i) / N, a1 = cut + ch + ((TAU - 2 * ch) * (i + 1)) / N;
    const p = pol(a0, RW + 0.15), q = pol(a1, RW + 0.15);
    room.colWall(p[0], p[2], q[0], q[2], 0, 3, 0.4);
  }
}

// ------------------------------------------------------------------ floor
/** Concentric boards with baked contact occlusion. occ(x,z) -> 0..1 */
export function buildFloor(k, occ) {
  const R = rng('huf_floor');
  const ring = (ra, rb, mat, segLen) => {
    const rm = (ra + rb) / 2, n = Math.max(3, Math.round((TAU * rm) / segLen));
    let a = R() * TAU; const end = a + TAU;
    while (a < end - 1e-4) {
      let len = (TAU / n) * R.range(0.7, 1.3); if (end - (a + len) < (TAU / n) * 0.5) len = end - a;
      const a1 = Math.min(end, a + len), m = Math.max(1, Math.ceil(((a1 - a) * rm) / 0.5));
      const t = R.range(0.84, 1.0), warm = R.range(0.96, 1);
      k.m(mat, t, t * warm, t * warm); k.jitterUV();
      const g = 0.0025, ga = g / rm, base = k.vcount;
      for (let i = 0; i <= m; i++) {
        const q = lerp(a + ga, a1 - ga, i / m), c = Math.cos(q), s = Math.sin(q);
        for (let j = 0; j < 4; j++) {
          const e = j === 1 || j === 2, rr = j === 0 ? ra + g : j === 1 ? ra + g + 0.006 : j === 2 ? rb - g - 0.006 : rb - g, sg = j ? 0.35 : -0.35;
          const x = c * rr, z = s * rr; k.occ(occ(x, z) * (e ? 1 : 0.85));
          k.v(x, e ? 0 : -0.003, z, e ? 0 : c * sg, e ? 1 : 0.94, e ? 0 : s * sg, rr, q * rm);
        }
      }
      for (let i = 0; i < m; i++) for (let j = 0; j < 3; j++) { const v = base + i * 4 + j; k.q(v, v + 1, v + 5, v + 4); }
      a = a1;
    }
  };
  k.m('huf_dark', 0.8); k.disc(0, -0.004, 0, RW + 0.8, 48);
  k.m('huf_wood2'); k.disc(0, 0, 0, 0.3, 20);
  let r0 = 0.3, i = 0;
  while (r0 < RW + 0.6) {
    const inlay = i === 13 || i === 29, w = inlay ? 0.06 : 0.2;
    ring(r0, r0 + w, inlay ? 'huf_dark' : 'huf_floor', inlay ? 2.5 : 1.7);
    r0 += w; i++;
  }
  k.uvOff = [0, 0]; k.pen();
}

// ------------------------------------------------------------------ ceiling
function buildCeiling(k, L, R) {
  // one patch per bay; boards run radially
  const radii = []; const NV = 22;
  for (let j = 0; j <= NV; j++) { const t = j / NV; radii.push(lerp(RW + 0.05, HUB - 0.1, 1 - Math.pow(1 - t, 1.5))); }
  for (const b of L.bays) {
    const NU = 20, base = k.vcount;
    k.m('huf_ceil', 0.9 + R() * 0.1); k.jitterUV();
    let acc = 0, prev = null;
    const G = new Float32Array((NU + 1) * (NV + 1) * 3);
    for (let j = 0; j <= NV; j++) for (let i = 0; i <= NU; i++) { const r = radii[j], a = lerp(b.a0, b.a1, i / NU), q = (j * (NU + 1) + i) * 3; G[q] = Math.cos(a) * r; G[q + 1] = L.ceil(r, a); G[q + 2] = Math.sin(a) * r; }
    for (let j = 0; j <= NV; j++) {
      const r = radii[j], mq = (j * (NU + 1) + NU / 2) * 3;
      const mid = [r, G[mq + 1]]; if (prev) acc += Math.hypot(mid[0] - prev[0], mid[1] - prev[1]); prev = mid;
      for (let i = 0; i <= NU; i++) {
        const f = i / NU, q = (j * (NU + 1) + i) * 3, W1 = NU + 1;
        const l = q - (i > 0 ? 3 : 0), rr = q + (i < NU ? 3 : 0), d = q - (j > 0 ? W1 * 3 : 0), u = q + (j < NV ? W1 * 3 : 0);
        const ax = G[rr] - G[l], ay = G[rr + 1] - G[l + 1], az = G[rr + 2] - G[l + 2], bx = G[u] - G[d], by = G[u + 1] - G[d + 1], bz = G[u + 2] - G[d + 2];
        let nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx; const nl = (Math.hypot(nx, ny, nz) || 1) * (ny > 0 ? -1 : 1);
        const edge = Math.min(f, 1 - f) * b.w * (r / RW);
        k.occ(lerp(0.6, 1, smoothstep(0, 0.7, edge)) * lerp(0.7, 1, smoothstep(0, 0.8, RW - r)));
        k.v(G[q], G[q + 1], G[q + 2], nx / nl, ny / nl, nz / nl, (f - 0.5) * b.w * lerp(1, 0.55, j / NV), acc);
      }
    }
    for (let j = 0; j < NV; j++) for (let i = 0; i < NU; i++) { const v = base + j * (NU + 1) + i; k.q(v, v + 1, v + NU + 2, v + NU + 1); }
  }
  k.uvOff = [0, 0]; k.pen();
  // hub
  const hy = L.base(HUB);
  k.m('huf_wood2');
  k.lathe2(0, hy, 0, [[0, 0.12], [HUB * 0.5, 0.1], [HUB, 0.0]], { seg: 40, inward: false });
}

function buildRibs(room, k, L, R) {
  const prof = timberMould(0.3, 0.26);
  for (const a of L.ribs) {
    const c = Math.cos(a), s = Math.sin(a);
    k.m('huf_beam', 0.85 + R() * 0.15); k.jitterUV();
    // path: up the wall, round the corner, along the dome
    const pts2 = [[RW, 0], [RW, 1.2], [RW, SPRING - 0.5]];
    const r1 = RW - 0.75;
    const corner = bez([RW, SPRING - 0.5], [RW, SPRING - 0.05], [RW - 0.3, L.base(RW - 0.3) - 0.08], [r1, L.base(r1)], 6);
    pts2.push(...corner.slice(1));
    for (let i = 1; i <= 16; i++) { const r = lerp(r1, HUB, 1 - Math.pow(1 - i / 16, 1.3)); pts2.push([r, L.base(r)]); }
    const path = pts2.map(([r, y]) => [c * r, y, s * r]);
    const side = [-s, 0, c];
    k.sweep(prof, path, { refFn: (i, p, t) => v3.cross(side, t), inside: [0, 0.05], crease: 50, scale: (t) => [lerp(1.05, 0.7, smoothstep(0.4, 1, t)), lerp(1, 0.85, t)] });
    // plinth block and collar
    k.tf(c * RW, 0, s * RW, yawIn(a), () => {
      k.m('huf_beam', 0.8); k.rb(0, 0.2, 0.14, 0.42, 0.4, 0.36, 0.03); k.rb(0, 0.43, 0.13, 0.37, 0.07, 0.32, 0.02);
      k.m('huf_wood2'); k.rb(0, SPRING - 0.62, 0.14, 0.4, 0.1, 0.34, 0.025); k.rb(0, SPRING - 0.72, 0.13, 0.36, 0.1, 0.31, 0.02);
    });
  }
  // purlin rings
  for (const [r, w, d] of [[5.6, 0.2, 0.17], [3.4, 0.18, 0.15]]) {
    k.m('huf_beam', 0.9);
    const n = 96, path = []; for (let i = 0; i <= n; i++) { const a = (i / n) * TAU; path.push(pol(a, r, L.ceil(r, a) + 0.01)); }
    k.sweep(timber(w, d, 0.035), path, { ref: [0, -1, 0], loop: true, inside: [0, 0.05], crease: 50 });
    // bosses where ribs cross
    for (const a of L.ribs) {
      const p = pol(a, r, L.base(r) - 0.22);
      k.m('huf_wood2'); k.lathe2(p[0], p[1] + 0.02, p[2], [[0, -0.07], [0.04, -0.065], [0.06, -0.04], [0.11, -0.03], [0.13, 0.0], [0.12, 0.1]], { seg: 12, crease: 60, mod: (q) => 1 + 0.1 * Math.cos(q * 6) });
    }
  }
  // secondary rafters in the outer zone of each bay
  for (const b of L.bays) {
    k.m('huf_beam', 0.95);
    for (const f of b.kind === 'window' || b.kind === 'hearth' ? [-0.5, 0.5] : [-0.5, 0, 0.5]) {
      const a = b.a + f * b.half, c = Math.cos(a), s = Math.sin(a), path = [];
      const rs = b.kind === 'window' || b.kind === 'hearth' ? 5.6 : RW;
      const re = rs === RW ? 5.6 : 3.4;
      for (let i = 0; i <= 10; i++) { const r = lerp(rs, re, i / 10); path.push([c * r, L.ceil(r, a) + 0.02, s * r]); }
      k.sweep(timber(0.1, 0.1, 0.02), path, { refFn: (i, p, t) => v3.cross([-s, 0, c], t), inside: [0, 0.03] });
    }
    // wall plate following the scalloped edge
    const path = []; for (let i = 0; i <= 20; i++) { const a = lerp(b.a0, b.a1, i / 20); path.push(pol(a, RW - 0.01, L.ceil(RW, a) - 0.03)); }
    k.m('huf_beam', 0.85);
    k.sweep([[-0.1, -0.16], [0.08, -0.16], [0.12, -0.11], [0.12, 0.3], [-0.1, 0.3]], path, { ref: [0, 1, 0], inside: [0.03, -0.05], crease: 50 });
  }
  // hub ring and pendant
  const hy = L.base(HUB);
  k.m('huf_beam');
  k.lathe2(0, hy, 0, [[HUB - 0.16, 0.1], [HUB - 0.16, -0.18], [HUB - 0.1, -0.26], [HUB + 0.1, -0.26], [HUB + 0.16, -0.18], [HUB + 0.16, 0.05]], { seg: 48, crease: 50 });
  k.m('huf_copper'); k.torus(0, hy - 0.265, 0, HUB, 0.025, 48, 5);
  k.m('huf_wood');
  for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU; k.tf(Math.cos(a) * 0.6, hy + 0.06, Math.sin(a) * 0.6, -a, () => k.ell(0, 0, 0, 0.42, 0.05, 0.09, 8)); }
  k.lathe2(0, hy, 0, spline([[0, -0.5], [0.06, -0.44], [0.05, -0.36], [0.16, -0.24], [0.2, -0.12], [0.3, 0.0], [0.34, 0.12]], 3).map(([r, y]) => [Math.max(0, r), y]), { seg: 20, crease: 70, mod: (a) => 1 + 0.06 * Math.cos(a * 10) });
  k.uvOff = [0, 0];
}

// ------------------------------------------------------------------ wainscot
export const DADO = 0.98;
function buildWainscot(k, L) {
  for (const b of L.bays) {
    if (b.kind === 'hearth') continue;
    let spans = [[b.a0, b.a1]];
    if (b.door) { const g = (b.door.r + b.door.flare + 0.2) / RW; spans = [[b.a0, b.a - g], [b.a + g, b.a1]]; }
    if (b.kind === 'cacti') { const g = 1.5 / RW; spans = [[b.a0, b.a - g], [b.a + g, b.a1]]; }
    for (const [a0, a1] of spans) {
      if ((a1 - a0) * RW < 0.3) continue;
      k.m('huf_wood2', 0.9);
      arcBand(k, a0, a1, RW - 0.03, 0, DADO, { nv: 2, pen: (a, y, u, v) => k.occ(0.7 + 0.3 * v) });
      k.pen();
      k.m('huf_wood');
      arcMould(k, a0, a1, RW, 0, [[0, 0.08], [0.16, 0.08], [0.19, 0.05], [0.2, 0.0]], { caps: !!b.door });
      arcMould(k, a0, a1, RW, DADO - 0.06, [[0, 0.02], [0.02, 0.07], [0.05, 0.1], [0.09, 0.11], [0.11, 0.09], [0.11, 0]], { caps: !!b.door });
      // raised panels with arched heads
      const len = (a1 - a0) * RW, n = Math.max(1, Math.round(len / 0.62)), pw = len / n;
      bent(k, (a0 + a1) / 2, RW - 0.03, (s) => {
        for (let i = 0; i < n; i++) {
          const x = -len / 2 + pw * (i + 0.5), hw = pw / 2 - 0.07, y0 = 0.28, y1 = DADO - 0.16;
          if (hw < 0.08) continue;
          const out = [[x - hw, y0], [x - hw, y1 - hw * 0.6], ...arc2(x, y1 - hw * 0.6, hw, PI, 0, 8, hw * 0.6).slice(1, -1), [x + hw, y1 - hw * 0.6], [x + hw, y0]];
          s.m('huf_wood', 0.95); s.jitterUV();
          s.slab(out, 0, 0.025, { bevel: 0.02 });
        }
      });
    }
  }
}

// ------------------------------------------------------------------ windows
function buildWindow(room, k, b, L) {
  const a = b.a, cy = b.cy, c = Math.cos(a), s = Math.sin(a), N = 48;
  const onWall = (x, y, inset = 0) => pol(a + x / RW, RW - inset, cy + y);
  const flat = (x, y, r) => [c * r - s * x, cy + y, s * r + c * x];
  // flared reveal: rings from throat to mouth
  const rings = 7, base = k.vcount;
  k.m('huf_plaster', 1, 0.98, 0.94);
  const P = (i, j) => {
    const t = (i / N) * TAU, f = j / rings, e = f * f * (0.6 + 0.4 * f) ;
    const [mx, my] = winMouth(t), tx = Math.cos(t) * WIN.r0, ty = Math.sin(t) * WIN.r0;
    const q = lerp(f, e, 0.7);
    const rad = lerp(WIN.throatR, RW, f), X = lerp(tx, mx, q), Y = lerp(ty, my, q);
    return v3.lerp(flat(X, Y, rad), onWall(X, Y, RW - rad), f * f);
  };
  for (let j = 0; j <= rings; j++) for (let i = 0; i <= N; i++) {
    const p = P(i, j), pu = P(i + 1, j), pv = P(i, Math.min(rings, j + 1)), pw = P(i, Math.max(0, j - 1));
    let n = v3.norm(v3.cross(v3.sub(pu, p), v3.sub(pv, pw)));
    const ctr = flat(0, 0, RW - 0.5); if (v3.dot(n, v3.sub(ctr, p)) < 0) n = v3.scale(n, -1);
    k.occ(lerp(0.85, 1, j / rings));
    k.v(p[0], p[1], p[2], n[0], n[1], n[2], (i / N) * 6, (j / rings) * 0.6);
  }
  for (let j = 0; j < rings; j++) for (let i = 0; i < N; i++) { const v = base + j * (N + 1) + i; k.q(v, v + 1, v + N + 2, v + N + 1); }
  k.pen();

  // straight lining out to the glazing, just inside the castle tunnel
  const depth = Math.hypot(b.win.outer[0], b.win.outer[2]);
  k.tm(wallM([c * WIN.throatR, cy, s * WIN.throatR], -c, -s), () => {
    const len = depth - WIN.throatR - 0.45;
    k.m('huf_wood2', 0.9);
    latheZ(k, 0, 0, -len, [[WIN.r0, 0], [WIN.r0, len]], { seg: 40, inward: true });
    // timber sash ring at the throat
    k.m('huf_wood');
    latheZ(k, 0, 0, -0.06, [[WIN.r0 + 0.03, 0], [WIN.r0 - 0.05, 0.0], [WIN.r0 - 0.06, 0.03], [WIN.r0 - 0.05, 0.08], [WIN.r0 + 0.03, 0.1]], { seg: 40, crease: 60 });
    k.m('huf_copper2'); latheZ(k, 0, 0, 0.0, [[WIN.r0 - 0.058, -0.01], [WIN.r0 - 0.066, 0], [WIN.r0 - 0.058, 0.01]], { seg: 40 });
    b.sash = { r: WIN.throatR + len, rad: WIN.r0 };
  });

  // a grassy bank rising to the foot of the glazing, as if the window sat at ground level
  {
    const len = depth - WIN.throatR - 0.45;
    k.tm(wallM([c * WIN.throatR, cy, s * WIN.throatR], -c, -s), () => {
      const yb = -WIN.r0 + 0.2, hw = Math.sqrt(WIN.r0 ** 2 - yb ** 2) + 0.06;
      k.m('huf_moss');
      k.surf(10, 6, (u, v) => { const x = (u - 0.5) * 2 * hw, z = lerp(-len + 0.02, -len + 0.75, v); return [x, yb + 0.06 * (1 - v) - 0.2 * v * v + 0.025 * Math.sin(u * 11 + a * 7) + 0.015 * Math.sin(v * 9 + u * 5), z]; }, { face: [0, 1, 0], uv: [1, 0.7] });
      b.moss = flat(0, yb + 0.02, WIN.throatR + len - 0.3);
    });
  }

  // chunky moulded surround bent onto the wall
  bent(k, a, RW, (q) => {
    q.tf(0, cy, 0, 0, () => {
      const out = []; for (let i = 0; i < N; i++) out.push(winMouth(PI / 2 - (i / N) * TAU, -0.01));
      q.m('huf_wood');
      q.mould(out, [[-0.01, -0.06], [0.0, 0.03], [0.03, 0.07], [0.07, 0.075], [0.09, 0.05], [0.12, 0.06], [0.15, 0.11], [0.2, 0.12], [0.24, 0.09], [0.25, 0.0], [0.25, -0.05]], 0, { loop: true, inside: [0.12, -0.1], crease: 55 });
      q.m('huf_ebony');
      q.mould(out, [[0.085, 0.05], [0.1, 0.068], [0.115, 0.055]], 0, { loop: true, inside: [0.1, 0] });
      // keystone and side blocks
      q.m('huf_wood2');
      for (const [t, sc] of [[PI / 2, 1.15], [0, 0.9], [PI, 0.9]]) {
        const [x, y] = winMouth(t, 0.12);
        q.tf(x, y, 0, [0, 0, t - PI / 2], () => {
          q.m('huf_wood2'); q.slab([[-0.09, -0.16], [-0.13, 0.16], [0.13, 0.16], [0.09, -0.16]], -0.02, 0.15, { bevel: 0.025 });
          q.m('huf_copper'); latheZ(q, 0, 0, 0.15, [[0.06, 0], [0.05, 0.02], [0.02, 0.035], [0, 0.04]], { seg: 12 });
        }, sc);
      }
      // sill shelf grown out of the foot of the surround
      const sy = -WIN.dn - 0.2;
      q.m('huf_wood2');
      const ap = [[-0.95, sy - 0.02]];
      for (let i = 0; i <= 12; i++) { const t = lerp(-PI / 2 - 0.95, -PI / 2 + 0.95, i / 12); const [x, y] = winMouth(t, 0.16); ap.push([x, Math.max(sy, y)]); }
      ap.push([0.95, sy - 0.02]);
      q.slab(ap, -0.03, 0.07, { bevel: 0.01 });
      const sk = [[-0.8, sy - 0.02], [0.8, sy - 0.02], ...bez([0.7, sy - 0.06], [0.4, sy - 0.08], [0.3, sy - 0.2], [0, sy - 0.2], 6), ...bez([0, sy - 0.2], [-0.3, -0.2 + sy], [-0.4, sy - 0.08], [-0.7, sy - 0.06], 6).slice(1)];
      q.slab(sk, -0.03, 0.05, { bevel: 0.012 });
      q.m('huf_wood');
      const sh = []; for (let i = 0; i <= 8; i++) sh.push([lerp(-1.0, 1.0, i / 8), sy, 0]);
      q.sweep([[-0.035, -0.05], [-0.035, 0.27], [-0.015, 0.3], [0.02, 0.3], [0.035, 0.28], [0.035, -0.05]], sh, { ref: [0, 0, 1], inside: [0, 0.1], caps: true, closed: true });
      q.m('huf_wood2');
      for (const e of [-0.62, 0.62]) q.tf(e, sy - 0.03, 0, -PI / 2, () => q.slab([[0, 0], [0.25, 0], ...bez([0.25, -0.04], [0.1, -0.06], [0.1, -0.16], [0, -0.24], 6)], -0.03, 0.03, { back: true, bevel: 0.01 }));
    });
  });
  b.sillY = cy - WIN.dn - 0.2 + 0.035;
}

/** Stand-in glazing, used only when the castle module is not loaded. */
export function fallbackGlazing(k, b) {
  const c = Math.cos(b.a), s = Math.sin(b.a), r = b.sash.rad;
  k.tm(wallM([c * b.sash.r, b.cy, s * b.sash.r], -c, -s), () => {
    k.m('huf_wood2'); k.rb(0, 0, 0, 0.07, r * 2, 0.08, 0.01); k.rb(0, 0, 0, r * 2, 0.07, 0.08, 0.01);
    k.m('glass'); k.poly(circle2(0, 0, r, 32), -0.02);
  });
}

// ------------------------------------------------------------------ doors
/** Round plank door leaf centred on x=0, in XY, thickness along z. */
export function roundLeaf(k, r, cy, o = {}) {
  const R = k.R, t = o.t || 0.09, x0 = o.x0 ?? -r, x1 = o.x1 ?? r, sides = o.sides || [1];
  const yb = (x) => Math.max(0.015, cy - Math.sqrt(Math.max(0, r * r - x * x))), yt = (x) => cy + Math.sqrt(Math.max(0, r * r - x * x));
  const strip = (a, b, n = 4) => { const p = []; for (let i = 0; i <= n; i++) { const x = lerp(a, b, i / n); p.push([x, yb(x)]); } for (let i = n; i >= 0; i--) { const x = lerp(a, b, i / n); p.push([x, yt(x)]); } return p.filter((q, i) => { const w = p[(i + 1) % p.length]; return Math.hypot(q[0] - w[0], q[1] - w[1]) > 1e-4; }); };
  const lim = r * 0.995, A = Math.max(x0, -lim), B = Math.min(x1, lim);
  k.m('huf_dark'); k.slab(strip(A, B, 16), -t / 2 + 0.012, t / 2 - 0.012, { back: sides.length > 1 });
  const nb = Math.max(3, Math.round((B - A) / 0.2));
  for (const sd of sides) k.tf(0, 0, 0, sd > 0 ? 0 : PI, () => {
    const X = (x) => x * sd;
    for (let i = 0; i < nb; i++) {
      const a = lerp(A, B, i / nb) + 0.004, b = lerp(A, B, (i + 1) / nb) - 0.004;
      k.m(o.wood || 'huf_wood', R.range(0.82, 1)); k.jitterUV();
      k.slab(strip(a, b, 3).map(([x, y]) => [X(x), y]), 0, t / 2 + R() * 0.006, { bevel: 0.01 });
    }
    k.uvOff = [0, 0];
    const z = t / 2;
    // rim
    const rim = []; for (let i = 0; i <= 48; i++) { const q = (i / 48) * TAU, x = Math.cos(q) * (r - 0.05), y = cy + Math.sin(q) * (r - 0.05); if (x >= A - 1e-3 && x <= B + 1e-3 && y > 0.03) rim.push([X(x), y, z]); else if (rim.length) { rimBar(rim.splice(0)); } }
    rimBar(rim);
    function rimBar(p) { if (p.length > 2) { k.m('huf_wood2'); k.sweep([[-0.05, -0.01], [-0.05, 0.015], [-0.035, 0.03], [0.035, 0.03], [0.05, 0.015], [0.05, -0.01]], p, { ref: [0, 0, 1], inside: [0, 0], caps: true }); } }
    // strap hinges with curled ends
    const dir = o.dir || 1, hx = dir > 0 ? A : B;
    k.m(o.metal || 'iron', o.metal === 'huf_copper' ? 0.7 : 1);
    for (const f of [-0.48, 0.48]) {
      const y = cy + f * r, half = Math.sqrt(r * r - (f * r) ** 2), xa = clamp(hx, -half + 0.03, half - 0.03), len = (B - A) * (o.x0 !== undefined ? 0.75 : 0.62), xb = xa + dir * len;
      const w = 0.045 * (r / 1.1);
      const pts = [[xa, y - w], [lerp(xa, xb, 0.7), y - w * 0.6], [xb, y - w * 0.5], [xb + dir * w * 1.2, y - w * 1.5], [xb + dir * w * 3, y], [xb + dir * w * 1.2, y + w * 1.5], [xb, y + w * 0.5], [lerp(xa, xb, 0.7), y + w * 0.6], [xa, y + w]];
      k.slab(pts.map(([x, yy]) => [X(x), yy]), z, z + 0.035, { bevel: 0.006 });
      for (const e of [-1, 1]) {
        const cx = lerp(xa, xb, 0.45), sp = [];
        for (let i = 0; i <= 14; i++) { const q = i / 14, ang = -PI / 2 + q * 5.2, rr = w * 2.6 * (1 - q * 0.7); sp.push([X(cx + dir * (Math.cos(ang) * rr + q * 0.02)), y + e * (w * 2.6 + Math.sin(ang) * rr), z + 0.02]); }
        k.pipe(sp, (q) => w * 0.32 * (1 - q * 0.5), 4);
      }
      for (let i = 0; i < 5; i++) k.ell(X(lerp(xa, xb, 0.08 + i * 0.21)), y, z + 0.036, w * 0.35, w * 0.35, w * 0.25, 6, { rings: 3 });
    }
    // knob
    const kx = o.knobX ?? (o.x0 !== undefined ? (dir > 0 ? B - 0.16 : A + 0.16) : dir * r * 0.08), ky = cy - 0.02;
    k.m('huf_copper2');
    latheZ(k, X(kx), ky, z, [[0.1, 0], [0.1, 0.012], [0.07, 0.02], [0.03, 0.03], [0.025, 0.06], [0.05, 0.08], [0.052, 0.1], [0.03, 0.12], [0, 0.125]], { seg: 16, crease: 60 });
    if (o.plate) { // numbered roundel
      const px = X(dir * r * 0.42), py = cy + 0.02;
      k.m('brass', 0.8); latheZ(k, px, py, z, [[0.085, 0], [0.085, 0.012], [0.07, 0.02], [0, 0.02]], { seg: 18 });
      k.m('huf_ebony'); for (let i = 0; i < o.plate; i++) { const q = (i - (o.plate - 1) / 2) * 0.032; k.rb(px + q, py, z + 0.022, 0.014, 0.08, 0.008, 0.003); }
    }
  });
}

/** The real doorway: leaves sit in a shallow rebate at the mouth of the portal. */
export const ENTRY = { r: 1.25, cy: 1.13, flare: 0.05, depth: 0.55, zf: 0.14, z: 0.15, hinge: 1.22, pivot: 0.06, swing: 1.5 };

/** Portal frame on the wall plane, aligned with the doorway axis; dist runs from D.b to that plane. */
export function entryFrame(D) {
  const c = D.B.center, lx = D.b.p[0] - c[0], lz = D.b.p[1] - c[1], [dx, dz] = D.axis;
  const bq = lx * dx + lz * dz, cq = lx * lx + lz * lz - RW * RW, dist = -bq - Math.sqrt(Math.max(0, bq * bq - cq));
  return { x: lx + dx * dist, z: lz + dz * dist, yaw: Math.atan2(dx, dz), dist };
}

function buildPortal(room, k, b, L) {
  const g = b.door, entry = b.kind === 'entry';
  // frame: for the real door align with the doorway axis
  let F;
  if (entry && b.D) {
    F = entryFrame(b.D); g.depth = F.dist + b.D.len - 0.1;
  } else F = { ...ringFrame(b.a, RW) };
  g.F = F;
  const N = 40;
  const outline = (grow, n = N) => { const r = g.r + grow, s0 = Math.asin(clamp(-g.cy / r, -1, 1)), p = []; for (let i = 0; i <= n; i++) { const q = PI - s0 - ((PI - 2 * s0) * i) / n; p.push([Math.cos(q) * r, Math.max(0, g.cy + Math.sin(q) * r)]); } return p; };
  k.tf(F.x, 0, F.z, F.yaw, () => {
    // how far forward the curved wall lies at the edge of the opening
    // reveal
    const inner = outline(0.0), outer = outline(g.flare);
    const zf = entry ? ENTRY.zf : 0.1;
    k.m('huf_wood2', 0.95);
    const strip = (steps, flat) => {
      const base = k.vcount;
      steps.forEach(([o, z, ao, nz], j) => o.forEach(([x, y], i) => {
        const nx = -x, ny = g.cy - y, l = Math.hypot(nx, ny) || 1, q = flat ? 0 : 1 / Math.hypot(1, nz);
        k.occ(ao); k.v(x, y, z, (nx / l) * q, (ny / l) * q, flat ? 1 : nz * q, (i / N) * 6, z + (flat ? j * 0.15 : 0));
      }));
      for (let j = 0; j < steps.length - 1; j++) for (let i = 0; i < N; i++) { const v = base + j * (N + 1) + i; k.q(v, v + 1, v + N + 2, v + N + 1); }
    };
    if (entry) {
      // round throat, a stop behind the leaves, then the rebate they swing out of
      const stop = outline(-0.07), zs = ENTRY.z - 0.08, mid = outline(0.015);
      strip([[inner, -g.depth - 0.2, 0.6, 0.1], [inner, zs - 0.12, 0.8, 0.1], [stop, zs - 0.08, 0.85, 0.1], [stop, zs, 0.9, 0.1]]);
      strip([[stop, zs, 0.75, 1], [mid, zs, 0.7, 1]], true);
      strip([[mid, zs, 0.75, 0.3], [outer, zf, 1, 0.3]]);
    } else strip([[inner, -g.depth - 0.02, 0.6, 0.1], [inner, -g.depth + 0.12, 0.73, 0.1], [outline(g.flare * 0.35), -g.depth * 0.45, 0.87, 0.5], [outer, zf, 1, 0.5]]);
    k.pen();
    // threshold
    k.m('huf_hearth'); k.rb(0, 0.0, (zf - g.depth) / 2, g.r * 1.6, 0.03, g.depth + zf + 0.3, 0.012);
    // heavy surround
    const sc = entry ? 1.0 : 0.95;
    k.m('huf_wood');
    const dz = entry ? 0.75 : sc;
    const prof = [[entry ? 0 : -0.02, -0.1], [0, 0.04], [0.04, 0.09], [0.09, 0.1], [0.11, 0.07], [0.14, 0.08], [0.17, 0.14], [0.23, 0.16], [0.29, 0.13], [0.32, 0.06], [0.33, -0.4]].map(([x, y]) => [x * sc, y < -0.2 ? y : y * dz]);
    k.mould(outer, prof, zf, { inside: [0.16 * sc, -0.2], crease: 55 });
    k.m('huf_ebony'); k.mould(outer, [[0.105 * sc, 0.07 * dz], [0.125 * sc, 0.095 * dz], [0.145 * sc, 0.08 * dz]], zf, { inside: [0.125 * sc, 0] });
    // keystone
    k.tf(0, g.cy + g.r + g.flare + 0.16 * sc, zf, 0, () => {
      const kd = entry ? 0.16 : 0.2;
      k.m('huf_wood2'); k.slab([[-0.13, entry ? -0.12 : -0.2], [-0.19, 0.2], [0.19, 0.2], [0.13, entry ? -0.12 : -0.2]], -0.1, kd, { bevel: 0.03 });
      k.m('huf_copper'); latheZ(k, 0, 0, kd, [[0.1, 0], [0.09, 0.02], [0.05, 0.04], [0, 0.05]], { seg: 16 });
    }, sc);
    // foot blocks
    if (entry) for (const e of [-1, 1]) {
      // kept outside the path of the swinging leaves
      const x = e * 1.1;
      k.m('huf_wood2'); k.rb(x, 0.09, zf - 0.11, 0.5, 0.18, 0.5, 0.03, 2);
      k.m('huf_wood'); k.rb(x, 0.2, zf - 0.11, 0.45, 0.05, 0.46, 0.02, 1);
    }
    for (const e of entry ? [] : [-1, 1]) {
      const p = outer[e < 0 ? 0 : N], x = p[0] + e * 0.3 * sc;
      k.m('huf_wood2'); k.rb(x, 0.1, zf - 0.08, 0.56 * sc, 0.2, 0.5, 0.03, 2);
      k.m('huf_wood'); k.rb(x, 0.22, zf - 0.08, 0.5 * sc, 0.05, 0.46, 0.02, 1);
    }
    if (!entry) {
      if (b.ajar) {
        // a glimpse of the dorm tunnel
        const len = 1.4;
        k.m('huf_cob', 0.9);
        const tun = outline(0.3, 24);
        k.reveal(outline(0, 24), -g.depth - 0.02, tun, -g.depth - 0.08, { aoA: 0.7, aoB: 0.7 });
        k.reveal(tun, -g.depth - 0.08, tun, -g.depth - len, { aoA: 0.8, aoB: 0.5 });
        k.m('huf_beam'); for (const z of [1.3]) k.mould(tun, [[0.02, -0.06], [-0.07, -0.05], [-0.07, 0.05], [0.02, 0.06]], -g.depth - z, { inside: [0.05, 0] });
        k.m('huf_floor', 0.8); k.rectXZ(-1.3, -g.depth - len, 1.3, -g.depth, 0.005);
        k.m('huf_cob', 0.6); k.occ(0.6); k.poly(tun, -g.depth - len); k.pen();
        // leaf swung back into the tunnel
        k.tf(-g.r, 0, -g.depth - 0.14, 0.62, () => k.tf(g.r, 0, 0, 0, () => roundLeaf(k, g.r * 0.98, g.cy, { sides: [1, -1], metal: 'huf_copper', plate: b.num })));
      } else {
        k.tf(0, 0, -g.depth + 0.05, 0, () => roundLeaf(k, g.r, g.cy, { metal: b.num % 2 ? 'iron' : 'huf_copper', plate: b.num, dir: b.num % 2 ? 1 : -1 }));
      }
    }
  });
}

