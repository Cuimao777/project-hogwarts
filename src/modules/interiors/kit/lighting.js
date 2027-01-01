// Default light fixtures for every space.
import { torch, sconce, wallLantern, chandelier, hangingLantern, candleStand, WARM, CANDLE } from './fixtures.js';
import { clamp, rng, hashString, TAU } from '../core/geo.js';
import { SPRITE } from '../core/fx.js';
import { helixY } from '../layout/stairs.js';

const COSY = new Set(['office', 'study', 'quarters', 'staff', 'gallery', 'antechamber', 'library', 'hospital', 'bathroom']);

function wallFixture(R, kind, x, y, z, yaw, o = {}) {
  if (kind === 'sconce') return sconce(R, x, y, z, yaw, { n: 2, light: 10, r: 10, ...o });
  if (kind === 'lantern') return wallLantern(R, x, y - 0.1, z, yaw, { light: 11, r: 10, ...o });
  return torch(R, x, y, z, yaw, { light: 15, r: 11, ...o });
}

/** Find a free wall spot for a fixture near (x,z). */
export function mountNear(R, x, z, y, o = {}) {
  if (R.round && !R.S.facets) {
    const a = R.ringSpot(0.3, Math.atan2(z, x), y + 0.8, { y0: y - 0.4 });
    if (a === null) return null; const f = R.ring(a); return { x: f.x, z: f.z, yaw: f.yaw, nx: f.nx, nz: f.nz };
  }
  let best = null, bd = o.max ?? 5;
  for (const w of R.walls) {
    const u = (x - w.x) * w.tx + (z - w.z) * w.tz, d = (x - w.x) * w.nx + (z - w.z) * w.nz;
    if (d < -0.5 || d > bd + 3) continue;
    for (const [a, b] of w.free({ h: y + 0.9, y0: y - 0.5, margin: 0.35, edge: 0.5 })) {
      if (b - a < 0.4) continue;
      const uu = clamp(u, a + 0.2, b - 0.2), p = w.pt(uu), k = Math.hypot(p[0] - x, p[1] - z);
      if (k < bd) { bd = k; best = { x: p[0], z: p[1], yaw: w.yaw, nx: w.nx, nz: w.nz, w, u: uu }; }
    }
  }
  if (best) best.w.used.push([best.u - 0.3, best.u + 0.3]);
  return best;
}

export function defaultFixtures(R, custom) {
  const S = R.S, st = R.style;
  if (st.fixtures === 'none') return;
  const B = rng(hashString('fix:' + S.building));
  let kind = st.fixtures && st.fixtures !== 'auto' ? st.fixtures : null;
  if (!kind) {
    if (/hufflepuff/.test(R.id)) kind = 'lantern';
    else if (R.under) kind = 'torch';
    else if (COSY.has(R.kind)) kind = 'sconce';
    else if (R.kind === 'corridor') kind = B.pick(['torch', 'torch', 'torch', 'sconce', 'lantern']);
    else kind = B.pick(['torch', 'sconce', 'torch']);
  }
  const y = Math.min(2.25, R.h - 1.0, Math.max(1.9, (R.cell.ceil.ys || R.h) - 0.9));
  const color = /slytherin/.test(R.id) ? [0.75, 0.85, 0.55] : undefined;

  if (R.kind === 'passage') {
    const path = S.path.map((p) => S.F.l(p[0], p[1])); let acc = 2;
    for (let i = 0; i < path.length - 1; i++) {
      const a = path[i], b = path[i + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
      acc += L; if (acc < 7 || L < 1) continue; acc = 0;
      const mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2;
      const m = L > 4 ? mountNear(R, mx - ((b[1] - a[1]) / L) * S.width / 2, mz + ((b[0] - a[0]) / L) * S.width / 2, y, { max: 1.5 }) : null;
      if (m) wallFixture(R, kind === 'sconce' ? 'lantern' : kind, m.x, y, m.z, m.yaw, { light: 9, r: 9, interact: false, color });
      else R.light(mx, Math.min(2.6, R.h - 0.4), mz, { i: 7, r: 9, color: WARM });
    }
    if (!R.rec.lights.length && S.area > 12) R.light(R.cx, Math.min(2.6, R.h - 0.4), R.cz, { i: 5, r: 7, color: WARM });
    return;
  }

  // daylight spilling in through the largest windows
  if (!R.under && R.windows.length && !custom) {
    const ws = R.windows.slice().sort((a, b) => b.w * b.h - a.w * a.h).slice(0, R.kind === 'corridor' ? 3 : 2);
    for (const w of ws) R.light(w.x + w.nx * 1.6, w.sill + w.h * 0.55, w.z + w.nz * 1.6, { mode: 'day', i: clamp(w.w * w.h * 2.2, 5, 30), r: 10, size: 1.5, flicker: 0 });
  }

  if (R.kind === 'corridor') {
    const long = R.w >= R.dp, L = long ? R.w : R.dp, D = long ? R.dp : R.w;
    const n = Math.max(1, Math.round(L / 10));
    let side = R.rng.sign();
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n, u = (long ? R.x0 : R.z0) + t * L;
      let m = null;
      for (const s of [side, -side]) { const v = s * (D / 2); m = mountNear(R, long ? u : R.cx + v, long ? R.cz + v : u, y, { max: 4 }); if (m) break; }
      side = -side;
      if (m) { wallFixture(R, kind, m.x, y, m.z, m.yaw, { light: kind === 'torch' ? 16 : 13, r: 10, color }); R.glow(m.x + m.nx * 1.2, 0.03, m.z + m.nz * 1.2, 2.4, [0, 1, 0], WARM, 0.07); }
      else R.light(long ? u : R.cx, 3, long ? R.cz : u, { i: 10, r: 10, color: color || WARM });
    }
    return;
  }

  const have = R.rec.lights.filter((l) => l.mode !== 'day').reduce((s, l) => s + l.i, 0);
  const dim = ['disused', 'attic', 'store', 'secret', 'cellar'].includes(R.kind);
  const want = clamp(R.area * (dim ? 0.12 : 0.26), 10, 160);
  if (have >= want) return;
  const span = Math.min(R.w, R.dp), L = Math.max(R.w, R.dp);
  const ceil = R.ceilAt(R.cx, R.cz);
  const hang = !dim && !R.under && span > 5 && ceil > 4.2 && (COSY.has(R.kind) || R.kind === 'classroom' || (R.kind === 'tower_room' && R.r > 5)) && !S.ceilHoles.length;
  let got = have;
  if (hang) {
    const n = clamp(Math.round(L / 10), 1, 4), r = clamp(span * 0.08, 0.5, 1.1);
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n - 0.5, x = R.cx + (R.w >= R.dp ? t * R.w : 0), z = R.cz + (R.w < R.dp ? t * R.dp : 0);
      const hy = Math.min(R.ceilAt(x, z) - 1.5, 3.4 + (R.h > 8 ? 1.5 : 0));
      const l = chandelier(R, x, Math.max(2.9, hy), z, { r, light: clamp((want - have) / n, 14, 45), range: clamp(span * 1.3, 10, 18), mat: COSY.has(R.kind) ? 'brass' : 'iron' });
      got += l.i;
    }
    if (got >= want * 0.8 && R.area < 150) return;
  } else if ((dim || R.under) && R.kind !== 'attic' && R.area > 60 && ceil > 3.8 && !S.ceilHoles.length && R.rng() < 0.6) {
    hangingLantern(R, R.cx, Math.min(ceil - 1.2, 3.2), R.cz, { light: 14, r: 12 }); got += 14;
  }
  const n = clamp(Math.round((want - got) / 13), 1, 8);
  const per = R.round ? TAU * R.r : 2 * (R.w + R.dp), a0 = R.rng();
  for (let i = 0; i < n; i++) {
    let x, z;
    if (R.round) { const a = (a0 + i / n) * TAU; x = Math.cos(a) * R.r; z = Math.sin(a) * R.r; }
    else { let s = ((a0 + i / n) % 1) * per; if (s < R.w) { x = R.x0 + s; z = R.z0; } else if ((s -= R.w) < R.dp) { x = R.x1; z = R.z0 + s; } else if ((s -= R.dp) < R.w) { x = R.x1 - s; z = R.z1; } else { x = R.x0; z = R.z1 - (s - R.w); } }
    const m = mountNear(R, x, z, y, { max: 6 });
    if (m) wallFixture(R, kind, m.x, y, m.z, m.yaw, { color, light: dim ? 11 : 14 });
    else if (!R.rec.lights.some((l) => l.mode !== 'day')) R.light(R.cx, Math.min(3, R.h - 0.5), R.cz, { i: 12, r: 12 });
  }
}

/** Lights inside stair cores (records in the cell's local frame). */
export function coreLights(W, cell, rec, g) {
  const c = cell.core, S = cell.S;
  const put = (p, n, i = 12) => {
    // p: world point on the wall, n: inward world normal
    const l = S.F.l(p[0], p[2]), d = S.F.ld(n[0], n[1]);
    const at = (k, dy) => ({ x: l[0] + d[0] * k, y: p[1] - S.y + dy, z: l[1] + d[1] * k });
    const seed = (rec.sprites.length * 0.618) % 1;
    rec.sprites.push({ k: SPRITE.torch, ...at(0.3, 0.25), w: 0.12, h: 0.4, i: 1, c: [1, 1, 1], a: 1, min: 0.6, seed, on: 1 });
    rec.sprites.push({ k: SPRITE.halo, ...at(0.35, 0.45), w: 0.8, h: 0.8, i: 0.2, c: WARM, a: 1, min: 0.6, seed, on: 1 });
    rec.lights.push({ ...at(0.7, 0.5), c: WARM, i, r: 11, fl: 0.15, mode: 'room', min: 0.6, size: 0.3, on: 1, seed: seed * 50 });
    g.resetTransform(); g.onWall(p[0], p[1], p[2], n[0], n[1], () => { g.m('iron'); g.bx(-0.05, -0.15, 0, 0.05, 0.15, 0.03); g.bar([0, -0.05, 0], [0, 0.05, 0.26], 0.03); g.lathe([[0.02, -0.15], [0.03, 0.1], [0.07, 0.22], [0.07, 0.27]], { z: 0.3, seg: 6 }); });
  };
  if (c.type === 'dogleg') {
    const ym = (c.y0 + c.y1) / 2, q = (x, y, z, nx, nz) => { const p = c.F.w(x, z); put([p[0], y, p[1]], c.F.wd(nx, nz)); };
    q(-1.4, ym + 2.0, c.D, 0, -1); q(1.4, ym + 2.0, c.D, 0, -1);
    q(c.W / 2, c.y1 + 2.1, c.entry + 1.5, -1, 0);
  } else if (c.type === 'helix') {
    for (const h of c.flights) {
      const n = Math.max(1, Math.round((h.y1 - h.y0) / 4.5));
      for (let i = 0; i < n; i++) {
        const t = h.f0 + ((i + 0.5) / n) * (1 - h.f0 - h.f1), a = h.a0 + h.sweep * t, y = helixY(h, t) + 1.9;
        if (c.stops.some((s) => Math.abs(s.y + 1.5 - y) < 2 && Math.abs(Math.atan2(Math.sin(a - s.a), Math.cos(a - s.a))) < 0.8)) continue;
        put([c.c[0] + Math.cos(a) * (c.R + 0.08), y, c.c[1] + Math.sin(a) * (c.R + 0.08)], [-Math.cos(a), -Math.sin(a)], 10);
      }
    }
  } else if (c.type === 'channel') {
    for (const s of c.segs) {
      const dx = s.b[0] - s.a[0], dz = s.b[2] - s.a[2], L = Math.hypot(dx, dz); if (L < 3) continue;
      const n = [-dz / L, dx / L], k = Math.max(1, Math.round(L / 6));
      for (let i = 0; i < k; i++) { const t = (i + 0.5) / k, m = [s.a[0] + dx * t, s.a[1] + (s.b[1] - s.a[1]) * t, s.a[2] + dz * t]; if (c.lo.has(m[0], m[2]) || c.hi.has(m[0], m[2])) continue; put([m[0] + n[0] * c.w / 2, m[1] + Math.min(1.9, c.H - 1.1), m[2] + n[1] * c.w / 2], [-n[0], -n[1]], 10); }
    }
  }
}
void CANDLE; void candleStand;
