// Assembles all static geometry, lights and sprites of the well (no GPU needed).
import * as G from '../../layout/poly.js';
import * as M from './geom.js';
import './mats.js';
import { Geo, m4, rng, clamp, lerp, TAU, curve } from '../../core/geo.js';
import { FxGeo, SPRITE } from '../../core/fx.js';
import { buildWalls, buildCorners, buildFloor, buildVault, buildLevel, buildArcades, BANDS, bandOf, onSide, freeSpans, banner, openings } from './shell.js';
import { buildFlight, flightStyle } from './flightmesh.js';
import { lanternGeo, MAT, loft, segSt } from './kit.js';
import { SIDES, sideP, sideU } from './setup.js';
import { edgeP } from './decor.js';

const { E, HALF } = M;
const WARM = [1.0, 0.56, 0.26], FIRE = [1.0, 0.48, 0.2];

/** Allowed extra soffit depth along a static flight, shaped into a raking arch. */
export function haunch(well, f) {
  if (f._haunch !== undefined) return f._haunch;
  if (f.moving || f.a === 0) return (f._haunch = null);
  const sh = f.sh, P = f.poses[0], model = well.model;
  const others = model.flights.filter((q) => q !== f).map((q) => q.swept || q.poses[0].occ);
  for (const Lv of model.levels) for (const d of Lv.docks) if (d.own?.length && d.flight !== f && Lv.y < P.y + sh.rise && Lv.y > P.y - 8) others.push(M.group(d.own.map((p) => M.flatSlice(p, Lv.y, 0.5, 2.6))));
  const N = Math.ceil(sh.len), free = [];
  for (let i = 0; i <= N; i++) {
    const s = (sh.len * i) / N, q = M.sample(sh, P, s), poly = M.sliceQuad(sh, P, Math.max(0, s - 0.5), Math.min(sh.len, s + 0.5), 0.1);
    let d = 0;
    for (const t of [0.5, 1, 1.5, 2, 2.6, 3.2]) {
      const y0 = q[1] - 0.5 - t;
      if (y0 < 0.2) break;
      const g = M.group([M.flatSlice(poly, y0, 0, t + 0.3)]);
      if (others.some((o) => M.clash(g, o)) || M.hitsChannel(poly, y0, q[1])) break;
      d = t;
    }
    free.push(d);
  }
  // a raking arch; each haunch springs only where its end bears on the gallery, otherwise it rounds off
  const amp = Math.min(1.6, sh.len * 0.12);
  const bear = [0, 1].map((e) => { const q = M.sample(sh, P, e ? sh.len : 0); return Math.max(Math.abs(q[0]), Math.abs(q[2])) > E - 1.6; });
  const k0 = clamp(free[0] / amp, 0, 1) * (bear[0] ? 1 : 0.55), k1 = clamp(free[N] / amp, 0, 1) * (bear[1] ? 1 : 0.55);
  const want = (s) => {
    const u = (s / sh.len) * 2 - 1, x = Math.abs(u), e = u < 0 ? 0 : 1;
    let d = amp * (e ? k1 : k0) * (1 - Math.sqrt(Math.max(0, 1 - x * x * 0.97))) * 1.2;
    if (!bear[e]) { const r = (e ? sh.len - s : s) / 1.2; if (r < 1) d *= Math.sqrt(Math.max(0, 1 - (1 - r) ** 2)); }
    return d;
  };
  const val = free.map((d, i) => Math.min(d, want((sh.len * i) / N)));
  for (let i = 1; i <= N; i++) val[i] = Math.min(val[i], val[i - 1] + 0.7);
  for (let i = N - 1; i >= 0; i--) val[i] = Math.min(val[i], val[i + 1] + 0.7);
  if (Math.max(...val) < 0.5) return (f._haunch = null);
  return (f._haunch = (s) => { const x = clamp(s / sh.len, 0, 1) * N, i = Math.min(N - 1, Math.floor(x)); return lerp(val[i], val[i + 1], x - i); });
}

export function buildAll(well, slots) {
  const { model, ox, oy, oz } = well;
  const base = m4.compose([ox, oy, oz], 0);
  const out = { chunks: [], lights: [], sprites: [], fx: new FxGeo(4096), movers: [] };
  out.fx._setM(base.slice());
  const mk = (band, lod, cap = 32768) => { const g = new Geo(cap, { lod }); g.setRoom(slots[band] ?? slots[0]); g._setM(base.slice()); return g; };
  let seed = 1;
  const light = (x, y, z, o) => { const l = { wx: ox + x, wy: oy + y, wz: oz + z, c: o.c || WARM, i: o.i, r: o.r, fl: o.fl ?? 0.06, mode: o.mode || 'room', min: o.min ?? 0.75, size: o.size ?? 0.5, on: 1, seed: (seed += 1.37), far: o.far ?? 110, vol: o.vol ?? 0.12, wdir: o.dir, angle: o.angle || 50, keep: o.keep }; out.lights.push(l); return l; };
  const sprite = (k, x, y, z, w, h, o = {}) => { const s = { k: SPRITE[k], wx: ox + x, wy: oy + y, wz: oz + z, w, h, i: o.i ?? 1, c: o.c || [1, 1, 1], a: o.a ?? 1, min: o.min ?? 0.8, seed: ((seed += 0.618) % 1), on: 1 }; out.sprites.push(s); return s; };

  const lan = [0, 1].map((lod) => { const g = new Geo(512, { lod }); lanternGeo(g, 1); return g; });
  const nb = BANDS.length - 1;
  const shell = [], hi = [], lo = [];
  for (let b = 0; b < nb; b++) { shell.push(mk(b, 0)); hi.push(mk(b, 0, 65536)); lo.push(mk(b, 1)); }
  const both = (b, fn) => { fn(hi[b]); fn(lo[b]); };

  for (let b = 0; b < nb; b++) { buildWalls(shell[b], well, b); buildCorners(shell[b], b); }
  buildFloor(shell[0]);
  const vault = buildVault(shell[nb - 1], well);

  for (const Lv of model.levels) {
    const b = bandOf(Lv.y + 0.1);
    if (Lv.l) both(b, (g) => buildLevel(g, well, Lv));
    both(b, (g) => buildArcades(g, well, Lv.l));
  }
  // benches
  for (const B of well.benches) both(bandOf(B.y + 0.1), (g) => g.in(B.p[0], B.y, B.p[1], B.yaw, () => {
    g.m(MAT.trim); g.bmm(-1.1, 0.36, -0.28, 1.1, 0.46, 0.24, 0.025);
    for (const x of [-0.8, 0, 0.8]) g.bx(x - 0.1, 0, -0.28, x + 0.1, 0.36, 0.16, 'yYz');
  }));

  // ---- flights
  for (const f of model.flights) {
    const style = flightStyle(f), P = f.poses[0], b = bandOf(P.y + 3);
    const lamp = f.a === 0 ? 2 : f.moving || f.kind !== 'alt' || f.i % 2 ? 1 : 0;
    if (f.moving) {
      const lamps = [];
      const gs = [0, 1].map((lod) => { const g = new Geo(8192, { lod }); g.setRoom(slots[b] ?? slots[0]); buildFlight(g, f, { style, lamp, lamps: lod ? [] : lamps }); pivotTongue(g, f); return g; });
      const mv = { f, gs, lamps: lamps.map((p) => ({ p, s: sprite('halo', 0, 0, 0, 0.9, 0.9, { i: 0.3, c: WARM }) })) };
      const q = f.sh.at(f.sh.len / 2);
      mv.light = { p: [q[0], q[1] + 2.6, q[2]], l: light(0, 0, 0, { i: 16, r: 9, size: 0.8 }) };
      mv.glow = { p: [q[0], q[1] - 1.6, q[2]], l: light(0, 0, 0, { i: 22, r: 10, c: [1, 0.68, 0.36], mode: 'always', fl: 0.15, vol: 0.6 }) };
      mv.glow.l.on = 0;
      out.movers.push(mv);
      continue;
    }
    const lamps = [], depth = haunch(well, f);
    both(b, (g) => g.in(P.x, P.y, P.z, P.yaw, () => buildFlight(g, f, { style, lamp, depth, lamps: g.lod ? [] : lamps })));
    for (const p of lamps) { const w = M.xf3(P, p); sprite('halo', w[0], w[1], w[2], 0.9, 0.9, { i: 0.3, c: WARM }); }
    if (f.a === 0) for (const p of lamps.slice(0, 4)) { const w = M.xf3(P, p); if (p[1] < 3 && p[0] > 0) light(w[0], w[1] + 0.6, w[2], { i: 18, r: 10 }); }
  }

  // ---- hanging lanterns
  const hang = (x, y, z, top, s, lit) => {
    const b = bandOf(y);
    both(b, (g) => {
      g.in(x, y, z, (x * 3 + z) % 1, () => g.stamp(lan[g.lod ? 1 : 0]), s);
      g.m('iron').rod([x, y + 0.75 * s, z], [x, top, z], 0.018, 0.018, 4, false);
    });
    sprite('halo', x, y - 0.1 * s, z, 1.5 * s, 1.5 * s, { i: 0.4, c: WARM });
    if (lit) light(x, y - 0.3, z, lit);
    out.nLanterns = (out.nLanterns || 0) + 1;
  };
  const R = rng(77);
  // under galleries: two or three per storey
  for (const Lv of model.levels) {
    const Up = model.levels[Lv.l + 1]; if (!Up) continue;
    let n = 0;
    for (let j = 0; j < 4; j++) {
      const k = (j + Lv.l) % 4;
      for (const u of (Lv.l + j) % 2 ? [-6.2, 6.2] : [6.2, -6.2]) {
        const p = edgeP(k, u, E + 1.25);
        if (!well.onGallery(Up, p) || !well.onGallery(Lv, p)) continue;
        if ((j + Lv.l) % 2 && Lv.l > 0 && n >= 2) continue;
        const lit = n < (Lv.l < 10 ? 2 : 1) || Lv.l === 0 ? { i: Lv.l === 0 ? 26 : 22, r: 10, size: 0.6 } : null;
        if (Lv.l >= 10 && n >= 2) continue;
        hang(p[0], Lv.y + 3.7, p[1], Up.y - 0.6, 1.15, lit);
        n++; break;
      }
    }
  }
  // great lanterns in the void, hung from whatever is above
  const ceilingAt = (x, z, y) => {
    let best = vault.Y(x, z) - 0.2;
    for (const f of model.flights) {
      if (f.moving) continue;
      const P = f.poses[0], q = M.inv(P, x, z), h = f.sh.locate(q[0], q[1], -0.5);
      if (h) { const yy = P.y + h.y - 0.5 - (f._haunch ? f._haunch(h.s) : 0); if (yy > y + 1.5 && yy < best) best = yy; }
    }
    for (const Lv of model.levels) for (const d of Lv.docks) if (d.own?.length && Lv.y - 0.7 > y + 1.5 && Lv.y - 0.7 < best && G.piecesInside(d.own, x, z)) best = Lv.y - 0.7;
    return best;
  };
  const greats = [];
  SIGHTS = [sight([0, 3, -6], [0, 50, 6]), sight([3, 42, -3], [-3, 72, 5]), sight([-8, 2, -8], [4, 60, 4]), sight([-8, 32, -8], [4, 90, 4], 30),
    ...(well.views || []).map((v) => sight(well.toL(v.position), well.toL(v.target), 16))];
  for (let y = 9; y < 92; y += 5.5) {
    let got = 0;
    for (let t = 0; t < 80 && got < 1; t++) {
      const a = R() * TAU, r = R.range(4.5, 10.5), x = Math.cos(a) * r, z = Math.sin(a) * r, yy = y + R.range(-1.5, 1.5);
      if (Math.max(Math.abs(x), Math.abs(z)) > E - 1.5) continue;
      if (greats.some((q) => Math.hypot(q[0] - x, q[1] - yy, q[2] - z) < 7)) continue;
      const top = ceilingAt(x, z, yy);
      if (top - yy > 26 || top - yy < 2.5) continue;
      if (M.channelDist(x, yy, z) < 1.6 || sightDist(x, yy, z) < 4.5) continue;
      if (!model.clear(x, z, 1.1, yy - 1.6, yy + 1.6)) continue;
      if (!model.clear(x, z, 0.25, yy + 1, top - 1.2)) continue;
      let bad = false; for (let h = yy; h < top; h += 2) if (M.channelDist(x, h, z) < 0.8 || sightDist(x, h, z) < 3) { bad = true; break; }
      if (bad) continue;
      greats.push([x, yy, z]); got++;
      const s = y > 60 ? 2.1 : 1.7;
      hang(x, yy, z, top + 0.3, s, { i: 48, r: 14, size: 1.2, vol: 0.25 });
    }
  }
  out.greats = greats;

  // ---- torches flanking doors
  for (const d of well.doors) {
    const u = sideU(d.side, d.x, d.z);
    for (const s of [-1, 1]) {
      if ((d.level + d.side + (s > 0 ? 1 : 0)) % 2 && d.level > 0) continue;
      const uu = u + s * (d.w / 2 + 1.25), y = d.y + 2.5;
      if (well.slotHit(d.side, uu - 0.35, uu + 0.35, y - 0.5, y + 1.2)) continue;
      const b = bandOf(y);
      both(b, (g) => onSide(g, d.side, () => {
        g.m('iron'); g.bx(uu - 0.07, y - 0.3, 0, uu + 0.07, y + 0.15, 0.04, 'z');
        g.rod([uu, y - 0.2, 0.03], [uu, y, 0.35], 0.02, 0.02, 4, false);
        g.lathe([[0.03, -0.15], [0.1, 0.05], [0.13, 0.14]], { x: uu, y, z: 0.38, seg: 6 });
      }));
      const p = sideP(d.side, uu, 0.38), q = sideP(d.side, uu, 1.1);
      sprite('torch', p[0], y + 0.1, p[1], 0.17, 0.55);
      sprite('halo', p[0], y + 0.35, p[1], 1.1, 1.1, { i: 0.25, c: FIRE });
      if (s > 0 ? (d.level + d.side) % 4 === 1 || d.level === 0 : (d.level + d.side) % 4 === 2) light(q[0], y + 0.5, q[1], { i: 16, r: 9, fl: 0.15, c: FIRE });
    }
  }

  // ---- banners in the upper shaft
  let bi = 0;
  for (let side = 0; side < 4; side++) for (const [y0, h] of [[40, 7], [55.5, 8], [67.5, 8], [79.5, 8]]) {
    const spans = freeSpans(well, side, y0, y0 + h + 0.5, 0.4, 13).filter(([a, b]) => b - a > 2.6);
    // skip where a gallery crosses in front
    let blocked = false;
    for (const [a, b] of spans.sort((p, q) => q[1] - q[0] - (p[1] - p[0])).slice(0, 1)) {
      const u = (a + b) / 2; blocked = false;
      for (let l = Math.ceil(y0 / 6); l * 6 < y0 + h; l++) if (model.levels[l] && well.onGallery(model.levels[l], sideP(side, u, 1))) blocked = true;
      if (blocked) continue;
      const k = bi++;
      onSide(shell[bandOf(y0 + 1)], side, () => banner(shell[bandOf(y0 + 1)], u, y0 + h, 2.2, h, k + side, 0.35));
    }
  }

  // ---- daylight
  for (const w of well.windows) {
    const inward = [w.n[0], 0, w.n[1]], cy = w.sill + w.h * 0.55;
    const big = w.exit, alt = (Math.round(w.sill) + w.side + (sideU(w.side, w.x, w.z) > 0 ? 1 : 0)) % 2 === 0;
    if (big || alt) {
      light(w.x + w.n[0] * 2.5, cy, w.z + w.n[1] * 2.5, { mode: 'day', i: big ? 90 : 45, r: big ? 26 : 16, size: 2.5, fl: 0, vol: 0.15, far: 130 });
      if (big || w.sill < 75) light(w.x + w.n[0] * 3, cy, w.z + w.n[1] * 3, { mode: 'night', c: [0.42, 0.58, 1.0], i: big ? 40 : 22, r: big ? 24 : 15, size: 2.5, fl: 0, vol: 0.2, far: 130 });
    }
    if (!big && !alt) continue;
    const right = [w.n[1] * w.w * 0.4, 0, -w.n[0] * w.w * 0.4];
    const len = big ? 30 : 20;
    out.fx.shaft([w.x, cy, w.z], right, [0, w.h * 0.38, 0], [inward[0] * len * 0.7, -len * 0.8, inward[2] * len * 0.7], { out: [-w.n[0], -w.n[1]], a: big ? 0.25 : 0.12, layers: big ? 4 : 2, spread: 1.4 });
  }
  // daylight spilling down the open core of the shaft
  for (const [y, i, r] of [[52, 80, 24], [38, 60, 22], [24, 45, 20], [11, 30, 16]]) {
    const p = railAt(y);
    light(p[0], y, p[2], { mode: 'day', i, r, size: 5, fl: 0, vol: 0.1, far: 130, dir: [0, -1, 0], angle: 75 });
    if (y > 20) light(p[0], y, p[2], { mode: 'night', c: [0.4, 0.55, 1.0], i: i * 0.22, r, size: 5, fl: 0, vol: 0.1, far: 130, dir: [0, -1, 0], angle: 75 });
  }

  bakeOcclusion(well, [...shell, ...hi, ...lo]);
  for (let b = 0; b < nb; b++) out.chunks.push({ band: b, y0: BANDS[b], y1: BANDS[b + 1], shell: shell[b], hi: hi[b], lo: lo[b] });
  out.occ = buildOccluder(well, base);
  return out;
}

const sight = (a, b, len = 60) => { const d = b.map((v, i) => v - a[i]), l = Math.hypot(...d); return { a, d: d.map((v) => v / l), len }; };
let SIGHTS = [];
/** Distance from the sight lines of the hero cameras (scaled so that near the camera counts as closer). */
function sightDist(x, y, z) {
  let best = 1e9;
  for (const { a, d, len } of SIGHTS) {
    const v = [x - a[0], y - a[1], z - a[2]], t = v[0] * d[0] + v[1] * d[1] + v[2] * d[2];
    if (t < -2 || t > len) continue;
    const r = Math.hypot(v[0] - d[0] * t, v[1] - d[1] * t, v[2] - d[2] * t);
    best = Math.min(best, r - Math.max(0, 12 - t) * 0.3);
  }
  return best;
}
function railAt(y) {
  for (let i = 0; i < 3; i++) { const a = M.RAIL[i], b = M.RAIL[i + 1]; if (y <= b[1]) { const t = clamp((y - a[1]) / (b[1] - a[1]), 0, 1); return a.map((v, k) => lerp(v, b[k], t)); } }
  return M.RAIL[3];
}

/** Large-scale occlusion: whatever has masonry close overhead receives less of the light falling down the shaft. */
function bakeOcclusion(well, geos) {
  const { model, ox, oy, oz } = well, N = 30, H = 52, C = 1, CY = 2;
  const occ = new Float32Array(N * N * H);
  const mark = (poly, y) => {
    const b = G.bounds(poly), k = clamp(Math.floor(y / CY), 0, H - 1);
    for (let i = Math.max(0, Math.floor((b[0] + HALF) / C)); i <= Math.min(N - 1, Math.floor((b[2] + HALF) / C)); i++)
      for (let j = Math.max(0, Math.floor((b[1] + HALF) / C)); j <= Math.min(N - 1, Math.floor((b[3] + HALF) / C)); j++)
        if (G.sdf(poly, i * C - HALF + 0.5, j * C - HALF + 0.5) < 0.3) occ[(k * N + j) * N + i] = 1;
  };
  for (const Lv of model.levels) if (Lv.l) for (const p of Lv.pieces) mark(p, Lv.y - 0.3);
  for (const f of model.flights) if (!f.moving) for (const s of f.poses[0].occ.sl) mark(s.poly, s.ya - 0.3);
  // cover[k] = how much is overhead within ~16 m
  const cover = new Float32Array(N * N * H);
  for (let c = 0; c < N * N; c++) {
    let acc = 0;
    for (let k = H - 1; k >= 0; k--) { const i = k * N * N + c; cover[i] = acc; acc = Math.max(acc * 0.86, occ[i]); }
  }
  // blur horizontally
  const tmp = new Float32Array(cover.length);
  for (let pass = 0; pass < 2; pass++) {
    for (let k = 0; k < H; k++) for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const o = (k * N + j) * N + i;
      tmp[o] = (cover[o] * 2 + cover[i > 0 ? o - 1 : o] + cover[i < N - 1 ? o + 1 : o] + cover[j > 0 ? o - N : o] + cover[j < N - 1 ? o + N : o]) / 6;
    }
    cover.set(tmp);
  }
  for (const g of geos) {
    const f = g.f32, w = g.u32;
    for (let v = 0; v < g.vcount; v++) {
      const o = v << 4, nx = f[o + 4], ny = f[o + 5], nz = f[o + 6];
      const x = f[o] - ox + nx * 0.8, y = f[o + 1] - oy + ny * 0.8, z = f[o + 2] - oz + nz * 0.8;
      const i = clamp(Math.floor(x + HALF), 0, N - 1), j = clamp(Math.floor(z + HALF), 0, N - 1), k = clamp(Math.floor((y + 0.6) / CY), 0, H - 1);
      const cv = cover[(k * N + j) * N + i];
      const m = 1 - 0.45 * cv * (ny < -0.5 ? 0.6 : 1);
      const e = w[o + 7];
      w[o + 7] = ((e & 0xffffff00) | (((e & 255) * m) | 0)) >>> 0;
    }
  }
}

/** Fill the slivers between a turntable and the flight hinged on it. */
function pivotTongue(g, f) {
  const e = f.poses[0].docks.findIndex((d) => d.mode === 'p'); if (e < 0) return;
  const d = f.poses[0].docks[e], sh = f.sh, z0 = e ? sh.len : 0, y = e ? sh.rise : 0, dir = e ? 1 : -1, n = 8;
  g.m('well_tread2');
  const zc = z0 + dir * d.R;
  for (let i = 0; i < n; i++) {
    const x0 = lerp(-sh.hw, sh.hw, i / n), x1 = lerp(-sh.hw, sh.hw, (i + 1) / n);
    const zz = (x) => zc - dir * Math.sqrt(Math.max(0, d.R * d.R - x * x));
    g.face([x0, y, z0], [x1, y, z0], [x1, y, zz(x1)], [x0, y, zz(x0)], [0, 1, 0]);
    g.face([x0, y - 0.5, z0], [x1, y - 0.5, z0], [x1, y - 0.5, zz(x1)], [x0, y - 0.5, zz(x0)], [0, -1, 0]);
  }
  for (const s of [-1, 1]) { const x = s * sh.hw, z1 = zc - dir * Math.sqrt(d.R * d.R - x * x); g.face([x, y - 0.5, z0], [x, y - 0.5, z1], [x, y + 0.14, z1], [x, y + 0.14, z0], [s, 0, 0]); }
}

/** Shadow-only enclosure with window openings. */
function buildOccluder(well, base) {
  const g = new Geo(4096); g._setM(base.slice()); g.m('stone');
  const H = openings(well), O = 0.6;
  for (let side = 0; side < 4; side++) onSide(g, side, () => {
    const hs = H[side].filter((h) => h.win);
    const xs = [...new Set([-HALF - 1, HALF + 1, ...hs.flatMap((h) => [h.x0, h.x1])])].sort((a, b) => a - b);
    for (let i = 0; i < xs.length - 1; i++) {
      const a = xs[i], c = xs[i + 1], mid = (a + c) / 2; let y = -1;
      for (const h of hs.filter((q) => q.x0 < mid && q.x1 > mid).sort((p, q) => p.y0 - q.y0)) { g.wallHole(a, c, y, h.y1, h.pts, -O); y = h.y1; }
      g.vrect(a, y, c, M.TOP + 1, -O);
    }
  });
  g.hrect(-HALF - 1, -HALF - 1, HALF + 1, HALF + 1, M.TOP + 0.5);
  g.hrect(-HALF - 1, -HALF - 1, HALF + 1, HALF + 1, -0.5);
  // keep sun out of the surrounding keep when no castle encloses it
  return g;
}
