// Scans generated castle geometry (before commit) for things relief must respect:
//  - shallow applied geometry in front of walls (applied windows, quoins, surrounds, panels)
//  - the vertex attributes of the underlying base surface
//  - interior volumes from which base geometry was clipped away
import { Geo, matId } from '../core/geo.js';
import { toLocal, toWorld } from './surfaces.js';

const CELL = 4;
const MAXD = 0.11;   // deepest occluder considered
const MIND = 0.004;
// dense XZ grid over the castle bounds
class Index {
  constructor(surfaces) {
    let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9;
    for (const s of surfaces) { x0 = Math.min(x0, s.min[0]); z0 = Math.min(z0, s.min[2]); x1 = Math.max(x1, s.max[0]); z1 = Math.max(z1, s.max[2]); }
    this.x0 = x0 - 1; this.z0 = z0 - 1;
    this.W = Math.max(1, Math.min(2048, Math.ceil((x1 - x0 + 2) / CELL))); this.H = Math.max(1, Math.min(2048, Math.ceil((z1 - z0 + 2) / CELL)));
    this.cells = new Array(this.W * this.H);
    const p = 0.25;
    for (const s of surfaces) {
      const i0 = this.ci(s.min[0] - p), i1 = this.ci(s.max[0] + p), j0 = this.cj(s.min[2] - p), j1 = this.cj(s.max[2] + p);
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const cx = this.x0 + (i + 0.5) * CELL, cz = this.z0 + (j + 0.5) * CELL;
        // skip cells the surface plane does not pass near
        if (s.round) { const d = Math.hypot(cx - s.c[0], cz - s.c[1]) - s.R; if (Math.abs(d) > CELL * 0.75 + 0.8) continue; }
        else if (Math.abs(s.N[1]) < 0.05) { const d = (cx - s.O[0]) * s.N[0] + (cz - s.O[2]) * s.N[2]; if (Math.abs(d) > CELL * 0.75 + 0.8) continue; }
        const k = j * this.W + i; (this.cells[k] ||= []).push(s);
      }
    }
  }
  ci(x) { return Math.max(0, Math.min(this.W - 1, Math.floor((x - this.x0) / CELL))); }
  cj(z) { return Math.max(0, Math.min(this.H - 1, Math.floor((z - this.z0) / CELL))); }
  at(x, z) {
    const i = Math.floor((x - this.x0) / CELL), j = Math.floor((z - this.z0) / CELL);
    if (i < 0 || j < 0 || i >= this.W || j >= this.H) return undefined;
    return this.cells[j * this.W + i];
  }
}

// signed distance of a point from the surface plane (fast)
function depthOf(s, x, y, z) {
  if (s.round) { const dx = x - s.c[0], dz = z - s.c[1]; return Math.sqrt(dx * dx + dz * dz) - s.R; }
  return (x - s.O[0]) * s.N[0] + (y - s.O[1]) * s.N[1] + (z - s.O[2]) * s.N[2];
}
function facing(s, x, z, nx, ny, nz) {
  if (s.round) { const dx = x - s.c[0], dz = z - s.c[1], l = Math.sqrt(dx * dx + dz * dz) || 1; return (nx * dx + nz * dz) / l; }
  return nx * s.N[0] + ny * s.N[1] + nz * s.N[2];
}

/** Sparse occupancy raster of shallow occluders over one surface (pages of 16x16 cells). */
const RES = 0.1;
function raster(s) {
  if (s.occ) return s.occ;
  const W = Math.ceil((s.u1 - s.u0) / RES) + 1, H = Math.ceil((s.v1 - s.v0) / RES) + 1;
  const PW = (W >> 4) + 1, PH = (H >> 4) + 1;
  s.occ = { res: RES, W, H, PW, pages: new Array(PW * PH), n: 0 };
  return s.occ;
}
function put(O, i, j, val) {
  const pk = (j >> 4) * O.PW + (i >> 4);
  let pg = O.pages[pk]; if (!pg) { pg = O.pages[pk] = new Uint8Array(256); O.n++; }
  const k = ((j & 15) << 4) | (i & 15);
  if (!pg[k] || val < pg[k]) pg[k] = val;
}
function fillTri(s, ax, ay, bx, by, cx, cy, depth) {
  const minx = Math.min(ax, bx, cx), maxx = Math.max(ax, bx, cx), miny = Math.min(ay, by, cy), maxy = Math.max(ay, by, cy);
  if (maxx < s.u0 || minx > s.u1 || maxy < s.v0 || miny > s.v1) return;
  const area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
  if (Math.abs(area) < 2e-5) return;
  const O = raster(s), r = O.res, inv = 1 / r;
  const i0 = Math.max(0, Math.floor((minx - s.u0) * inv)), i1 = Math.min(O.W - 1, Math.floor((maxx - s.u0) * inv));
  const j0 = Math.max(0, Math.floor((miny - s.v0) * inv)), j1 = Math.min(O.H - 1, Math.floor((maxy - s.v0) * inv));
  const val = Math.max(1, Math.min(255, Math.round(depth * 1000)));
  const sg = area > 0 ? 1 : -1;
  let e0x = -(by - ay) * sg, e0y = (bx - ax) * sg, l = 1 / (Math.hypot(e0x, e0y) || 1); e0x *= l; e0y *= l; const e0c = -(e0x * ax + e0y * ay);
  let e1x = -(cy - by) * sg, e1y = (cx - bx) * sg; l = 1 / (Math.hypot(e1x, e1y) || 1); e1x *= l; e1y *= l; const e1c = -(e1x * bx + e1y * by);
  let e2x = -(ay - cy) * sg, e2y = (ax - cx) * sg; l = 1 / (Math.hypot(e2x, e2y) || 1); e2x *= l; e2y *= l; const e2c = -(e2x * cx + e2y * cy);
  const tol = -r * 0.3;
  for (let j = j0; j <= j1; j++) {
    const y = s.v0 + (j + 0.5) * r;
    for (let i = i0; i <= i1; i++) {
      const x = s.u0 + (i + 0.5) * r;
      if (e0x * x + e0y * y + e0c < tol || e1x * x + e1y * y + e1c < tol || e2x * x + e2y * y + e2c < tol) continue;
      put(O, i, j, val);
    }
  }
}

const L0 = [0, 0, 0], L1 = [0, 0, 0], L2 = [0, 0, 0];
let exempt = false;

function addTri(s, P, depth) {
  toLocal(s, P[0], P[1], P[2], L0); toLocal(s, P[3], P[4], P[5], L1); toLocal(s, P[6], P[7], P[8], L2);
  if (s.round) {
    for (const L of [L1, L2]) L[0] += Math.round((L0[0] - L[0]) / s.circ) * s.circ;
    fillTri(s, L0[0], L0[1], L1[0], L1[1], L2[0], L2[1], depth);
    if (Math.max(L0[0], L1[0], L2[0]) > s.u1) fillTri(s, L0[0] - s.circ, L0[1], L1[0] - s.circ, L1[1], L2[0] - s.circ, L2[1], depth);
    if (Math.min(L0[0], L1[0], L2[0]) < s.u0) fillTri(s, L0[0] + s.circ, L0[1], L1[0] + s.circ, L1[1], L2[0] + s.circ, L2[1], depth);
    return;
  }
  fillTri(s, L0[0], L0[1], L1[0], L1[1], L2[0], L2[1], depth);
}

export function scanOccluders(C, surfaces, MATS, KIND, M) {
  const t0 = performance.now();
  const stats = { tris: 0, kitTris: 0, matched: 0, uvBad: 0, ms: 0 };
  const idx = new Index(surfaces);
  const idOf = (n) => { try { return M?.id ? M.id(n) : matId(n); } catch { return -1; } };
  for (const s of surfaces) { s.baseId = idOf(s.mat); s.samples = 0; s.attr = null; s.lim = Math.min(MAXD, s.st.cap + 0.012); }
  const baseIds = new Set(surfaces.map((s) => s.baseId));
  // materials that never count as occluders
  const ignore = new Set();
  for (const [n, m] of Object.entries(MATS)) { const k = (m.userId || 0) & 255; if (k === KIND.lamp || k === KIND.water || k === KIND.ice || m.renderClass === 'transparent' && k !== KIND.window) ignore.add(idOf(n)); }

  const P = new Float64Array(9);
  // ---------------- static chunks
  const NS = surfaces.length;
  // per surface: nx,ny,nz,d | cx,cz,R,round | -,-,lim,quad
  const SD = new Float64Array(NS * 12);
  surfaces.forEach((s, i) => {
    const o = i * 12;
    if (s.round) { SD[o + 4] = s.c[0]; SD[o + 5] = s.c[1]; SD[o + 6] = s.R; SD[o + 7] = 1; }
    else { SD[o] = s.N[0]; SD[o + 1] = s.N[1]; SD[o + 2] = s.N[2]; SD[o + 3] = s.N[0] * s.O[0] + s.N[1] * s.O[1] + s.N[2] * s.O[2]; }
    SD[o + 10] = s.lim; SD[o + 11] = s.quad ? 1 : 0;
  });
  const gx0 = idx.x0, gz0 = idx.z0, GW = idx.W, GH = idx.H, ic = 1 / CELL;
  // CSR cell lists
  const start = new Int32Array(GW * GH + 1); let tot = 0;
  for (let k = 0; k < GW * GH; k++) { start[k] = tot; if (idx.cells[k]) tot += idx.cells[k].length; }
  start[GW * GH] = tot;
  const items = new Int32Array(tot); tot = 0;
  for (let k = 0; k < GW * GH; k++) if (idx.cells[k]) for (const s of idx.cells[k]) items[tot++] = s.index;
  const cls = new Uint8Array(65536); // 1 = candidate occluder, 2 = base material
  cls.fill(1);
  for (const [n, m] of Object.entries(MATS)) {
    const k = (m.userId || 0) & 255, id = idOf(n);
    if (id == null || id < 0) continue;
    if (ignore.has(id) || k === KIND.rock || k === KIND.turf || k === KIND.slate || k === KIND.sheet) cls[id] = baseIds.has(id) ? 2 : 0;
    else if (baseIds.has(id)) cls[id] = 3;
  }
  const need = new Uint8Array(NS).fill(1);
  if (C.chunks) for (const c of C.chunks.values()) {
    const g = c.geos && c.geos[0];
    if (!g || !g.ni || !g.F || !g.I) continue;
    exempt = !!(c.opts?.noClip || String(c.name).startsWith('harbour'));
    scanChunk(g, SD, start, items, cls, need, surfaces, gx0, gz0, GW, GH, ic, P, stats);
  }

  // ---------------- instanced kit: observe geometry as commit generates it
  const hooks = [];
  const pendingKits = [];
  if (C.kits) for (const k of C.kits.values()) {
    if (!k.inst || !k.inst.length || typeof k.gen !== 'function') continue;
    // sculpture is costly and may be generated off-thread; it also stands well proud of relief
    if (k.o?.sculpt || /^(pin|sfinial|finial|merlon|crest|ch_|chs_|dorm|lucarne|lamppost|brazier|lhead|garg|grot|stat|beast|relief)/.test(k.name)) continue;
    const near = [];
    for (const it of k.inst) {
      const m = it.matrix; if (!m) continue;
      const list = idx.at(m[12], m[14]); if (!list) continue;
      for (const s of list) {
        if (s.quad) continue;
        if (m[13] < s.min[1] - 6 || m[13] > s.max[1] + 2) continue;
        const d = depthOf(s, m[12], m[13], m[14]);
        if (d < -0.6 || d > 0.4) continue;
        const zl = Math.hypot(m[8], m[9], m[10]) || 1;
        if (facing(s, m[12], m[14], m[8] / zl, m[9] / zl, m[10] / zl) < 0.9) continue;
        near.push([s, m]);
      }
    }
    if (!near.length) continue;
    const rec = { k, near, done: false, gen: k.gen };
    pendingKits.push(rec);
    const wrapped = function (g, lod) {
      const r = rec.gen.call(this, g, lod);
      if (!rec.done && g && g.ni) { rec.done = true; try { stats.kitTris += kitFootprint(g, near, ignore, P); } catch (e) { /* ignore */ } }
      return r;
    };
    if (k.geos?.[0]?.ni) { rec.done = true; try { stats.kitTris += kitFootprint(k.geos[0], near, ignore, P); } catch (e) { /* ignore */ } continue; }
    k.gen = wrapped; hooks.push([k, rec.gen, wrapped]);
  }

  // ---------------- interior volumes
  const vols = [];
  if (C.volumes && typeof C.volumes.query === 'function') vols.push(C.volumes);

  stats.ms = Math.round(performance.now() - t0);
  return {
    stats, vols,
    /** Call after commit. */
    finish() {
      const t1 = performance.now();
      for (const [k, gen, w] of hooks) if (k.gen === w) k.gen = gen;
      // kits commit did not generate: sample a coarse version within a small budget
      for (const rec of pendingKits) {
        if (rec.done) continue;
        if (performance.now() - t1 > 60) break;
        try { const g = new Geo(1024, 1); rec.gen(g, 1); if (g.ni) stats.kitTris += kitFootprint(g, rec.near, ignore, P); } catch (e) { /* ignore */ }
        rec.done = true;
      }
      for (const s of surfaces) finishSurface(s, vols);
      stats.ms += Math.round(performance.now() - t1);
      return stats;
    },
  };
}

function scanChunk(g, SD, start, items, cls, need, surfaces, gx0, gz0, GW, GH, ic, P, stats) {
  const F = g.F, U = g.U, I = g.I, ni = g.ni;
  for (let t = 0; t < ni; t += 3) {
    const ia = I[t];
    const a = ia << 4;
    const mid = U[a + 3] & 0xffff, cl = cls[mid];
    if (cl === 0) continue;
    const ny = F[a + 5];
    if (cl === 1 && (ny > 0.6 || ny < -0.6)) continue;
    const ax = F[a], az = F[a + 2];
    const fx = (ax - gx0) * ic, fz = (az - gz0) * ic;
    if (fx < 0 || fz < 0 || fx >= GW || fz >= GH) continue;
    const key = (fz | 0) * GW + (fx | 0), e0 = start[key], e1 = start[key + 1];
    // quads emitted as (a,b,c)(a,c,d) are handled as one
    const pair = t + 5 < ni && I[t + 3] === ia && I[t + 4] === I[t + 2];
    const tq = t; if (pair) t += 3;
    if (e0 === e1) continue;
    const ay = F[a + 1], nx = F[a + 4], nz = F[a + 6];
    for (let e = e0; e < e1; e++) {
      const si = items[e], o = si * 12;
      let d0;
      if (SD[o + 7] === 0) {
        d0 = SD[o] * ax + SD[o + 1] * ay + SD[o + 2] * az - SD[o + 3];
        if (d0 < -0.02 || d0 > MAXD) continue;
        if (nx * SD[o] + ny * SD[o + 1] + nz * SD[o + 2] < 0.8) continue;
      } else {
        const dx = ax - SD[o + 4], dz = az - SD[o + 5], l = Math.sqrt(dx * dx + dz * dz);
        d0 = l - SD[o + 6];
        if (d0 < -0.02 || d0 > MAXD) continue;
        if (nx * dx + nz * dz < 0.8 * l) continue;
      }
      const s = surfaces[si];
      const onBase = d0 < MIND;
      if (onBase) { if (!need[si] || mid !== s.baseId) continue; }
      else if (cl === 2 || SD[o + 11] === 1 || d0 > SD[o + 10] + 0.03) continue;
      const ib = I[tq + 1], ic2 = I[tq + 2], b = ib << 4, cc = ic2 << 4;
      const my = (ay + F[b + 1] + F[cc + 1]) / 3;
      const mx = (ax + F[b] + F[cc]) / 3, mz = (az + F[b + 2] + F[cc + 2]) / 3;
      const d1 = depthOf(s, F[b], F[b + 1], F[b + 2]), d2 = depthOf(s, F[cc], F[cc + 1], F[cc + 2]);
      const dmin = Math.min(d0, d1, d2), dmax = Math.max(d0, d1, d2);
      if (dmax < MIND) {
        if (dmin > -0.01 && mid === s.baseId && need[si]) { sampleBase(s, F, U, a, mx, my, mz, stats); if (s.samples > 6 || s.uvBad > 12) need[si] = 0; }
        continue;
      }
      if (cl === 2 || s.quad || dmin < MIND || dmax > s.lim + 0.03 || dmin > s.lim) continue;
      if (mx < s.min[0] - 0.2 || mx > s.max[0] + 0.2 || mz < s.min[2] - 0.2 || mz > s.max[2] + 0.2 || my < s.min[1] - 0.3 || my > s.max[1] + 0.3) continue;
      P[0] = ax; P[1] = ay; P[2] = az; P[3] = F[b]; P[4] = F[b + 1]; P[5] = F[b + 2]; P[6] = F[cc]; P[7] = F[cc + 1]; P[8] = F[cc + 2];
      const dm = (d0 + d1 + d2) / 3;
      addTri(s, P, dm); stats.tris++;
      if (pair) {
        const d = I[tq + 5] << 4;
        P[3] = F[cc]; P[4] = F[cc + 1]; P[5] = F[cc + 2]; P[6] = F[d]; P[7] = F[d + 1]; P[8] = F[d + 2];
        addTri(s, P, dm); stats.tris++;
      }
    }
  }
}

function sampleBase(s, F, U, a, mx, my, mz, stats) {
  toLocal(s, mx, my, mz, L0);
  if (L0[0] < s.u0 || L0[0] > s.u1 || L0[1] < s.v0 || L0[1] > s.v1) return;
  toLocal(s, F[a], F[a + 1], F[a + 2], L1);
  let du = F[a + 8] - L1[0]; const dv = F[a + 9] - L1[1];
  if (s.round) du -= Math.round(du / s.circ) * s.circ;
  if (Math.abs(du) > 0.02 || Math.abs(dv) > 0.02) { s.uvBad = (s.uvBad || 0) + 1; stats.uvBad++; return; }
  s.samples++;
  if (!s.attr) { s.attr = { col: U[a + 10], ext: U[a + 7], user: F[a + 14], user2: F[a + 15], exempt }; stats.matched++; }
}

function kitFootprint(g, near, ignore, P) {
  const F = g.F, U = g.U, I = g.I;
  // gather front-facing shallow triangles in kit space
  const T = [];
  for (let t = 0; t < g.ni; t += 3) {
    const a = I[t] << 4, b = I[t + 1] << 4, c = I[t + 2] << 4;
    if (F[a + 6] < 0.8) continue;
    const z0 = Math.min(F[a + 2], F[b + 2], F[c + 2]), z1 = Math.max(F[a + 2], F[b + 2], F[c + 2]);
    if (z1 < -0.3 || z0 > 0.6) continue;
    if (ignore.has(U[a + 3] & 0xffff)) continue;
    T.push(a, b, c);
  }
  if (!T.length) return 0;
  // compress into a local raster once, then stamp per instance
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  for (const a of T) { x0 = Math.min(x0, F[a]); x1 = Math.max(x1, F[a]); y0 = Math.min(y0, F[a + 1]); y1 = Math.max(y1, F[a + 1]); }
  let n = 0;
  const direct = T.length / 3 * near.length < 6000;
  let cells = null, res = 0.08, W = 0, H = 0;
  if (!direct) {
    while (((x1 - x0) / res) * ((y1 - y0) / res) > 40000) res *= 1.5;
    W = Math.ceil((x1 - x0) / res) + 1; H = Math.ceil((y1 - y0) / res) + 1;
    const PW = (W >> 4) + 1;
    const loc = { u0: x0, v0: y0, u1: x1, v1: y1, occ: { res, W, H, PW, pages: new Array(PW * ((H >> 4) + 1)), n: 0 } };
    const get = (i, j) => { const pg = loc.occ.pages[(j >> 4) * PW + (i >> 4)]; return pg ? pg[((j & 15) << 4) | (i & 15)] : 0; };
    for (let i = 0; i < T.length; i += 3) {
      const a = T[i], b = T[i + 1], c = T[i + 2], z = (F[a + 2] + F[b + 2] + F[c + 2]) / 3;
      if (z < 0.003 || z > 0.2) continue;
      fillTri(loc, F[a], F[a + 1], F[b], F[b + 1], F[c], F[c + 1], z);
    }
    cells = [];
    // run-length merge rows
    for (let j = 0; j < H; j++) for (let i = 0; i < W;) {
      const v = get(i, j); if (!v) { i++; continue; }
      let e = i + 1; while (e < W) { const w = get(e, j); if (!w || Math.abs(w - v) >= 6) break; e++; }
      cells.push(x0 + i * res, y0 + j * res, x0 + e * res, y0 + (j + 1) * res, v / 1000); i = e;
    }
  }
  const tf = (m, x, y, z, o) => { P[o] = m[0] * x + m[4] * y + m[8] * z + m[12]; P[o + 1] = m[1] * x + m[5] * y + m[9] * z + m[13]; P[o + 2] = m[2] * x + m[6] * y + m[10] * z + m[14]; };
  for (const [s, m] of near) {
    if (direct) {
      for (let i = 0; i < T.length; i += 3) {
        const a = T[i], b = T[i + 1], c = T[i + 2];
        tf(m, F[a], F[a + 1], F[a + 2], 0);
        const d0 = depthOf(s, P[0], P[1], P[2]);
        if (d0 < -0.05 || d0 > s.lim + 0.05) continue;
        tf(m, F[b], F[b + 1], F[b + 2], 3); tf(m, F[c], F[c + 1], F[c + 2], 6);
        const d = (d0 + depthOf(s, P[3], P[4], P[5]) + depthOf(s, P[6], P[7], P[8])) / 3;
        if (d < MIND || d > s.lim) continue;
        addTri(s, P, d); n++;
      }
    } else {
      for (let i = 0; i < cells.length; i += 5) {
        const z = cells[i + 4];
        tf(m, cells[i], cells[i + 1], z, 0); tf(m, cells[i + 2], cells[i + 3], z, 3);
        const d = depthOf(s, P[0], P[1], P[2]);
        if (d < MIND || d > s.lim) continue;
        toLocal(s, P[0], P[1], P[2], L0); toLocal(s, P[3], P[4], P[5], L1);
        if (s.round) L1[0] += Math.round((L0[0] - L1[0]) / s.circ) * s.circ;
        fillRect(s, Math.min(L0[0], L1[0]), Math.min(L0[1], L1[1]), Math.max(L0[0], L1[0]), Math.max(L0[1], L1[1]), d); n++;
      }
    }
  }
  return n;
}

function fillRect(s, x0, y0, x1, y1, depth) {
  const O = raster(s), inv = 1 / O.res;
  const i0 = Math.max(0, Math.floor((x0 - s.u0) * inv + 0.3)), i1 = Math.min(O.W - 1, Math.floor((x1 - s.u0) * inv - 0.3));
  const j0 = Math.max(0, Math.floor((y0 - s.v0) * inv + 0.3)), j1 = Math.min(O.H - 1, Math.floor((y1 - s.v0) * inv - 0.3));
  const val = Math.max(1, Math.min(255, Math.round(depth * 1000)));
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) put(O, i, j, val);
}

function finishSurface(s, vols) {
  // base texture does not follow the expected projection: relief could not line up
  if (!s.attr && s.uvBad > 2) { s.skip = true; return; }
  if (s.attr) {
    const c = s.attr.col, e = s.attr.ext, ch = (v, i) => ((v >>> (i * 8)) & 255) / 255;
    s.col = [ch(c, 0), ch(c, 1), ch(c, 2), ch(c, 3)];
    s.extra = [ch(e, 0), ch(e, 1), ch(e, 2), ch(e, 3)];
    if (!s.facade && s.attr.user > 0.5) s.facade = s.attr.user;
    s.user2 = s.attr.user2 || 0;
  }
  if (vols.length && !s.attr?.exempt) {
    const list = [];
    for (const V of vols) {
      if (typeof V.query === 'function') { const out = []; V.query(s.min[0] - 0.2, s.min[1] - 0.2, s.min[2] - 0.2, s.max[0] + 0.2, s.max[1] + 0.2, s.max[2] + 0.2, out); for (const v of out) if (touches(s, v)) list.push(v); }
    }
    if (list.length) s.vols = list;
  }
  if (s.occ && !s.occ.n) s.occ = null;
}

function touches(s, v) {
  if (!v.p || !v.min || !v.max) return false;
  if (!s.round) {
    // does the volume's box straddle the plane?
    let lo = 1e9, hi = -1e9;
    for (let i = 0; i < 8; i++) { const d = depthOf(s, i & 1 ? v.max[0] : v.min[0], i & 2 ? v.max[1] : v.min[1], i & 4 ? v.max[2] : v.min[2]); lo = Math.min(lo, d); hi = Math.max(hi, d); }
    if (lo > 0 || hi < 0) return false;
    // separating axis against the surface polygon
    const P = v.p, pts = s.poly.map((q) => toWorld(s, q[0], q[1], 0, [0, 0, 0]));
    for (let i = 0; i < P.length; i += 4) if (pts.every((p) => P[i] * p[0] + P[i + 1] * p[1] + P[i + 2] * p[2] > P[i + 3] - 1e-3)) return false;
    return true;
  }
  return true;
}
