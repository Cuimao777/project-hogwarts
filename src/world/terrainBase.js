// Base terrain generator derived from the master plan. Pure functions over plan data.
// The terrain workstream may refine this through terrain.setRefinement() (see terrain.js); the locked
// regions (castle foundations, pads, paths, water courses) are protected by `lock`.
import { fbm2, ridged2, noise2, smoothstep, lerp, clamp, saturate } from '../engine/math.js';
import { G } from './plan/constants.js';
import { polySDF, polySDFIndex, polylineNearest, polyBounds, shapeSDF, smoothPath } from './plan/geom.js';

/** Precomputed signed-distance grid with bilinear lookup. */
export class FieldGrid {
  constructor(x0, z0, size, n, fn) {
    Object.assign(this, { x0, z0, size, n }); this.cell = size / (n - 1);
    this.data = new Float32Array(n * n);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) this.data[j * n + i] = fn(x0 + i * this.cell, z0 + j * this.cell);
  }
  sample(x, z) {
    let fx = (x - this.x0) / this.cell, fz = (z - this.z0) / this.cell; const n = this.n;
    fx = fx < 0 ? 0 : fx > n - 1.001 ? n - 1.001 : fx; fz = fz < 0 ? 0 : fz > n - 1.001 ? n - 1.001 : fz;
    const i = fx | 0, j = fz | 0, u = fx - i, v = fz - j, d = this.data, k = j * n + i;
    return (d[k] * (1 - u) + d[k + 1] * u) * (1 - v) + (d[k + n] * (1 - u) + d[k + n + 1] * u) * v;
  }
}

/** Spatial index of polyline segments for fast nearest queries. */
class SegIndex {
  constructor(cell = 64) { this.cell = cell; this.map = new Map(); this.segs = []; }
  addLine(pts, reach, data) {
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1], k = a.length === 3 ? 2 : 1;
      const s = { ax: a[0], az: a[k], bx: b[0], bz: b[k], ay: k === 2 ? a[1] : 0, by: k === 2 ? b[1] : 0, data, i, reach };
      s.dx = s.bx - s.ax; s.dz = s.bz - s.az; s.l2 = s.dx * s.dx + s.dz * s.dz || 1e-9;
      this.segs.push(s);
      const c = this.cell;
      for (let x = Math.floor((Math.min(s.ax, s.bx) - reach) / c); x <= Math.floor((Math.max(s.ax, s.bx) + reach) / c); x++)
        for (let z = Math.floor((Math.min(s.az, s.bz) - reach) / c); z <= Math.floor((Math.max(s.az, s.bz) + reach) / c); z++) {
          const key = x * 100003 + z; let l = this.map.get(key); if (!l) this.map.set(key, (l = [])); l.push(s);
        }
    }
  }
  /** nearest per owner; calls fn(seg, d, t) for the nearest segment of each distinct data owner */
  query(x, z, fn) {
    const l = this.map.get(Math.floor(x / this.cell) * 100003 + Math.floor(z / this.cell));
    if (!l) return;
    const best = this._best || (this._best = new Map()); best.clear();
    for (let i = 0; i < l.length; i++) {
      const s = l[i];
      let t = ((x - s.ax) * s.dx + (z - s.az) * s.dz) / s.l2; t = t < 0 ? 0 : t > 1 ? 1 : t;
      const ex = x - s.ax - s.dx * t, ez = z - s.az - s.dz * t, d = Math.sqrt(ex * ex + ez * ez);
      if (d > s.reach) continue;
      const b = best.get(s.data);
      if (!b) best.set(s.data, { s, d, t }); else if (d < b.d) { b.s = s; b.d = d; b.t = t; }
    }
    for (const b of best.values()) fn(b.s, b.d, b.t);
  }
}

const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
const smax = (a, b, k) => -smin(-a, -b, k);

export function createBaseTerrain(plan) {
  const { lake, crags, headland, gorge, grounds, forest, village, station, railway } = plan;

  const lakeOutline = smoothPath(lake.outline, 60, true);
  const lakeField = new FieldGrid(-4096, -4096, 8192, 257, polySDFIndex(lakeOutline));
  const forestOutline = smoothPath(forest.outline, 50, true);
  const forestField = new FieldGrid(-4096, -4096, 8192, 257, polySDFIndex(forestOutline));

  const cragList = crags.map((c) => { const o = smoothPath(c.outline, 8, true); const bb = polyBounds(o); return { ...c, o, bb }; });
  const mainCrag = cragList[0];
  // local high-res SDF for crags
  const CR = { x0: -320, z0: -320, size: 768 };
  for (const c of cragList) c.field = new FieldGrid(CR.x0, CR.z0, CR.size, 257, polySDFIndex(c.o));

  // ---------- headland ----------
  const hl = headland.spine.map((p, i) => ({ x: p[0], z: p[1], w: headland.widths[i], h: headland.heights[i] }));
  function headlandAt(x, z) {
    if (x < 330 || z < -50 || z > 1250 || x > 2300) return -1e9;
    let best = -1e9, bw = 1, bH = 0;
    const wx = x + noise2(x * 0.006, z * 0.006, 70) * 28, wz = z + noise2(x * 0.006 + 9, z * 0.006, 74) * 28;
    for (let i = 0; i < hl.length - 1; i++) {
      const a = hl[i], b = hl[i + 1], dx = b.x - a.x, dz = b.z - a.z;
      const t = clamp(((wx - a.x) * dx + (wz - a.z) * dz) / (dx * dx + dz * dz), 0, 1);
      const w = lerp(a.w, b.w, t), e = w - Math.hypot(wx - a.x - dx * t, wz - a.z - dz * t);
      if (e > best) { best = e; bw = w; bH = lerp(a.h, b.h, t); }
    }
    let out = -1e9;
    if (best > -200) {
      const n = fbm2(x * 0.02, z * 0.02, 3, 71) * 22 + noise2(x * 0.07, z * 0.07, 72) * 4;
      const e = best + n; // >0 inside
      const soft = smoothstep(1150, 1650, x); // sheer at the prow, softer at the root
      const run = lerp(24, 150, soft);
      let face = smoothstep(-run * (0.4 + soft * 0.6), run, e);
      face = saturate(face + Math.sin(face * 9 + n * 0.2) * 0.05 * (1 - soft) * face);
      const crown = smoothstep(0, bw, e);
      const ridge = ridged2(x * 0.008, z * 0.008, 5, 73);
      const top = bH * (0.8 + 0.2 * crown) + (ridge - 0.45) * 70 + crown * 20;
      const body = lerp(-90, top, Math.pow(face, 0.6)) ;
      const talus = lerp(-90, 8, smoothstep(-110, 0, e)) - soft * 40;
      out = Math.max(body, talus);
    }
    for (const s of headland.stacks) {
      const d = Math.hypot(x - s.center[0], z - s.center[1]) + noise2(x * 0.08, z * 0.08, 5) * 3;
      if (d < s.radius + 20) out = Math.max(out, lerp(-25, s.height * (0.8 + 0.2 * smoothstep(s.radius, 0, d) + 0.08 * noise2(x * 0.1, z * 0.1, 9)), smoothstep(s.radius + 7, s.radius - 4, d)));
    }
    return out;
  }

  // ---------- macro shape ----------
  const massifs = plan.massifs || [];
  function mountainMask(x, z, ld) {
    let m = smoothstep(120, 1100, ld);
    m *= smoothstep(520, 1250, Math.hypot((x - 80) / 1.35, z + 260));
    m *= smoothstep(220, 700, Math.hypot(x - village.center[0], z - village.center[1]));
    return m;
  }
  const corridors = new SegIndex(256);
  corridors.addLine(railway.route, 380, { w: 110 });
  const road = plan.paths.find((p) => p.id === 'coach_road');
  if (road) corridors.addLine(road.points, 320, { w: 70 });
  let roadCut = 1;

  function macro(x, z) {
    const ld = lakeField.sample(x, z); // >0 on land
    const near = smoothstep(250, 600, Math.hypot(x - 40, z));
    const d = ld + fbm2(x * 0.004, z * 0.004, 3, 11) * 45 * near + noise2(x * 0.02, z * 0.02, 15) * 6;
    if (d < 0) {
      const t = saturate(-d / 520);
      const depth = 2 + lake.maxDepth * Math.pow(t, 0.75) * (0.8 + 0.3 * fbm2(x * 0.003, z * 0.003, 3, 12));
      return -(lerp(0, depth, smoothstep(0, 40, -d)) + Math.min(-d, 40) * 0.05);
    }
    let h = d * 0.05 + 34 * smoothstep(0, 700, d);
    h += (fbm2(x * 0.003, z * 0.003, 4, 13) * 26 + 6) * smoothstep(20, 300, d);
    h += fbm2(x * 0.012, z * 0.012, 3, 14) * 2.5 * smoothstep(5, 80, d);
    h = Math.max(h, Math.min(d * 0.05, 3));
    // shoulder of land the castle backs onto
    const sh = Math.exp(-(((x - 10) / 400) ** 2 + ((z + 170) / 320) ** 2));
    if (sh > 0.01) {
      const shoulder = G - 4 - Math.max(0, -z - 160) * 0.03 - Math.max(0, Math.abs(x - 10) - 130) * 0.08 + fbm2(x * 0.01, z * 0.01, 2, 16) * 3;
      h = lerp(h, smax(h, shoulder, 8), saturate(sh * 1.8) * smoothstep(0, 140, d));
    }
    let corr = 1;
    corridors.query(x, z, (s, dist) => { corr = Math.min(corr, lerp(0.1, 1, smoothstep(s.data.w * 0.5, s.reach, dist))); });
    roadCut = corr;
    let mass = 0;
    for (const M of massifs) {
      const q = Math.hypot(x - M[0], z - M[1]) / M[2];
      if (q < 1) { const f = 1 - q; mass = Math.max(mass, M[3] * f * f * (3 - 2 * f)); }
    }
    mass *= smoothstep(0, 260, d) * lerp(0.3, 1, corr);
    const m = mountainMask(x, z, ld) * corr;
    if (m > 0.001 || mass > 0.5) {
      const r = ridged2(x * 0.00055 + 3.1, z * 0.00055 + 1.7, 6, 21);
      const big = fbm2(x * 0.0003, z * 0.0003, 3, 22) * 0.5 + 0.5;
      const far = smoothstep(1500, 5000, Math.hypot(x, z - 300));
      const gen = m * (80 + r * 560 * (0.55 + big * 0.8) + far * 420 * big);
      h += Math.max(gen, mass * (0.5 + r * 1.0)) + Math.min(gen, mass) * 0.25;
    }
    return h;
  }

  // ---------- pads ----------
  const pads = [];
  const avg = (c, r) => { let s = macro(c[0], c[1]); for (let i = 0; i < 6; i++) s += macro(c[0] + Math.cos(i) * r, c[1] + Math.sin(i) * r); return +(s / 7).toFixed(1); };
  const glist = Object.values(grounds);
  for (const g of glist) if (g.center && g.y == null && !g.follow && (g.flatten || g.clearing)) g.y = avg(g.center, g.size ? Math.min(...g.size) * 0.4 : 10);
  for (const g of glist) {
    if (g.follow) g.y = grounds[g.follow].y;
    if (!(g.flatten || g.follow || g.clearing)) continue;
    const pad = g.pad || 6, yaw = g.yaw || 0;
    if (g.size) pads.push({ shape: 'rect', center: g.center, size: [g.size[0] + pad * 2, g.size[1] + pad * 2], yaw, y: g.y, blend: g.kind === 'pitch' ? 80 : 30, _c: Math.cos(yaw), _s: Math.sin(yaw) });
    else pads.push({ shape: 'round', center: g.center, radius: 18, y: g.y, blend: 40 });
  }
  pads.push({ shape: 'round', center: village.center, radius: village.radius, y: village.y, blend: 220, tilt: true });
  pads.push({ shape: 'rect', center: station.center, size: [station.length + 30, 44], yaw: station.yaw, y: station.y - 1.2, blend: 50, _c: Math.cos(station.yaw), _s: Math.sin(station.yaw) });

  const gorgeIdx = new SegIndex(128);
  const gp = smoothPath(gorge.path, 15), gp2 = gp.map((p) => [p[0], p[2]]);
  gorgeIdx.addLine(gp.map((p) => [p[0], p[1], p[2]]), 110, gorge);
  const nearestIdx = (arr, r) => { let bi = 0, bd = Infinity; arr.forEach((p, i) => { const d = Math.hypot(p[0] - r[0], p[1] - r[1]); if (d < bd) { bd = d; bi = i; } }); return bi; };
  const boxAvg = (a, R) => a.map((_, i) => { let s = 0; for (let k = -R; k <= R; k++) s += a[clamp(i + k, 0, a.length - 1)]; return s / (2 * R + 1); });

  // ---------- streams: derive a monotonically descending profile ----------
  const streamIdx = new SegIndex(128);
  for (const s of plan.streams) {
    const dense = smoothPath(s.route, 20);
    let ys = boxAvg(dense.map((p) => macro(p[0], p[1])), 3).map((y) => y - 2);
    for (let i = 1; i < ys.length; i++) ys[i] = Math.min(ys[i], ys[i - 1] - 0.15);
    ys = ys.map((y) => Math.max(0, y));
    if (s.fixedFrom !== undefined) {
      const k0 = nearestIdx(dense, s.route[s.fixedFrom]);
      for (let i = k0; i < ys.length; i++) { const q = polylineNearest(dense[i][0], dense[i][1], gp2); ys[i] = Math.max(0, lerp(gp[q.i][1], gp[q.i + 1][1], q.u) + 0.8); }
      for (let i = k0 - 1; i >= 0; i--) ys[i] = Math.max(ys[i], ys[i + 1] + 0.5);
    }
    const pts = dense.map((p, i) => [p[0], ys[i], p[1]]);
    for (const f of s.falls || []) {
      const k = nearestIdx(dense, s.route[f.at]), lipY = Math.max(ys[k], f.drop);
      for (let i = k; i >= 0; i--) pts[i][1] = Math.max(pts[i][1], lipY + (k - i) * 1.2);
      for (let i = k + 1; i < pts.length; i++) pts[i][1] = 0;
      const a = pts[k], b = pts[k + 1], l = Math.hypot(b[0] - a[0], b[2] - a[2]);
      const dx = (b[0] - a[0]) / l, dz = (b[2] - a[2]) / l;
      s.lip = { x: a[0], z: a[2], y: lipY, dx, dz, k };
      plan.waterfalls.push({ id: s.id + '_falls', name: f.name || s.name + ' Falls', stream: s.id, top: [a[0], lipY, a[2]], bottom: [a[0] + dx * 22, 0, a[2] + dz * 22], width: s.width * 1.5 });
    }
    s.points = pts;
    streamIdx.addLine(pts, s.lip ? 300 : 140, s);
  }

  // ---------- railway profile ----------
  const railIdx = new SegIndex(128);
  {
    const rp = smoothPath(railway.route, 25), si = nearestIdx(rp, railway.route[railway.stationIndex]);
    const ys = boxAvg(boxAvg(rp.map((p) => Math.max(6, macro(p[0], p[1]))), 10), 10);
    const st = 25 * 0.06;
    ys[si] = station.y;
    for (const dir of [1, -1]) for (let i = si + dir, n = 1; i >= 0 && i < ys.length; i += dir, n++) ys[i] = n < 4 ? station.y : clamp(ys[i], ys[i - dir] - st, ys[i - dir] + st);
    railway.points = rp.map((p, i) => [p[0], +ys[i].toFixed(2), p[1]]);
    for (const v of railway.viaducts) { v.a = nearestIdx(rp, railway.route[v.from]); v.b = nearestIdx(rp, railway.route[v.to]); v.start = railway.points[v.a]; v.end = railway.points[v.b]; }
  }
  railIdx.addLine(railway.points, 130, railway);

  const carves = [];
  const vault = plan.buildingById?.slytherin_vault, sett = plan.buildingById?.badger_sett;
  if (vault) { const zf = vault.center[1] + vault.size[1] / 2; carves.push({ shape: 'rect', center: [vault.center[0], zf + 14], size: [vault.size[0] + 4, 44], yaw: 0, y: vault.baseY - 8, blend: 10 }); }
  if (sett) carves.push({ shape: 'rect', center: [sett.center[0], sett.center[1] + sett.radius + 8], size: [26, 22], yaw: 0, y: sett.baseY - 1, blend: 7 });

  const inCragBox = (x, z) => x > CR.x0 && z > CR.z0 && x < CR.x0 + CR.size && z < CR.z0 + CR.size;

  /** Height before paths. */
  function shaped(x, z, info) {
    roadCut = 1;
    let h = macro(x, z), lock = 0, rock = 0;
    const cut = roadCut;

    // headland (lowered where the coach road crosses its root)
    let hh = headlandAt(x, z);
    if (hh > h) {
      if (cut < 1) hh = lerp(h + Math.min(hh - h, 30), hh, smoothstep(0.1, 1, cut));
      rock = Math.max(rock, smoothstep(0, 20, hh - h)); h = smax(h, hh, 6);
    }

    for (const p of pads) {
      const dx = x - p.center[0], dz = z - p.center[1];
      if (dx * dx + dz * dz > 250000) continue;
      const d = shapeSDF(p, x, z);
      if (d < p.blend) {
        const w = smoothstep(p.blend, 0, d);
        const y = p.tilt ? p.y + dx * 0.04 + noise2(x * 0.01, z * 0.01, 3) * 2 : p.y;
        h = lerp(h, y, w); lock = Math.max(lock, w);
      }
    }

    railIdx.query(x, z, (s, d, t) => {
      const y = lerp(s.ay, s.by, t) - 1.2;
      for (const v of railway.viaducts) if (s.i >= v.a && s.i < v.b) {
        const k = Math.sin(saturate((s.i - v.a + t) / (v.b - v.a)) * Math.PI);
        const target = lerp(y, Math.max(3, y - v.clearance), smoothstep(0.05, 0.6, k));
        h = lerp(h, Math.min(h, target) * 0.5 + target * 0.5, smoothstep(s.reach, 10 + 50 * k, d));
        lock = Math.max(lock, smoothstep(30, 8, d)); return;
      }
      h = lerp(h, y, smoothstep(Math.min(s.reach, 30 + Math.abs(h - y) * 2.5), 6, d));
      lock = Math.max(lock, smoothstep(14, 6, d));
    });

    streamIdx.query(x, z, (s, d, t) => {
      const st = s.data, hw = st.width * 0.5;
      let y = lerp(s.ay, s.by, t);
      if (st.lip) {
        // hanging valley ending in a cliff at the lip
        const L = st.lip, along = (x - L.x) * L.dx + (z - L.z) * L.dz, across = Math.abs((x - L.x) * L.dz - (z - L.z) * L.dx);
        if (along > -700 && along < 60) {
          const edge = along + 4 + (noise2(across * 0.03, L.x, 81) * 14 + across * 0.25) * smoothstep(8, 60, across) * (along > -100 ? 1 : 0);
          const w = smoothstep(300, 90, d) * (1 - smoothstep(-2, 16, edge)) * smoothstep(-700, -450, along);
          const shelf = Math.max(y, L.y) + 1.5 + Math.max(0, d - 12) * 0.3 + noise2(x * 0.02, z * 0.02, 82) * 6 * smoothstep(10, 50, d);
          if (shelf > h && w > 0) { h = lerp(h, shelf, w); rock = Math.max(rock, w); lock = Math.max(lock, w); }
        }
        if (s.i >= L.k) {
          if (along > 2) { h = Math.min(h, lerp(h, -4, smoothstep(40, 10, d) * smoothstep(8, 24, along))); return; }
          y = L.y;
        }
      }
      if (y > 0.3) {
        const out = Math.max(0, d - hw);
        const bed = y - 1.4 * (1 - smoothstep(hw * 0.4, hw + 1, d)) + smoothstep(hw, hw + 5, d) * 1.0;
        const ceil = y + 1.0 + out * 0.45 + out * out * 0.006, flr = y + 0.8 - out * 0.2;
        const t2 = lerp(bed, clamp(h, Math.min(flr, ceil), ceil), smoothstep(hw, hw + 8, d));
        h = lerp(h, t2, smoothstep(140, 50, d));
        lock = Math.max(lock, smoothstep(hw + 12, hw + 2, d));
      }
    });

    if (inCragBox(x, z)) {
      const dm = mainCrag.field.sample(x, z);
      // land ramps up to the crag on its northern and north-western side
      const north = (x < 0 ? smoothstep(40, -60, z) : smoothstep(-30, -120, z)) * smoothstep(300, 190, Math.abs(x - 10) + (x > 150 ? 60 : 0));
      if (north > 0 && dm < 125) {
        const ramp = G - 1.2 - Math.max(0, dm) * 0.1 - Math.max(0, dm - 40) * 0.1;
        h = Math.max(h, lerp(h, ramp, north * smoothstep(125, 60, dm)));
      }
      // deep water under the lake-facing cliffs
      const south = smoothstep(0, 50, z);
      if (dm > 0 && south > 0) h = Math.min(h, lerp(h, -28 - Math.min(dm, 100) * 0.1, south * smoothstep(200, 90, dm) * smoothstep(-260, -190, x)));
      let n1 = 0, n2 = 0, nn = false;
      for (const c of cragList) {
        if (x < c.bb[0] - 50 || x > c.bb[2] + 50 || z < c.bb[1] - 50 || z > c.bb[3] + 50) continue;
        if (!nn) { n1 = noise2(x * 0.045, z * 0.045, 31); n2 = noise2(x * 0.16, z * 0.16, 32); nn = true; }
        let d = c.field.sample(x, z);
        const rough = c === mainCrag ? 1 - north * 0.9 : 1;
        if (d < -8) { if (c.top > h) h = c.top; lock = 1; continue; }
        // buttresses and gullies: the face only ever grows outward from the plateau edge
        const spur = Math.pow(1 - Math.abs(noise2(x * 0.022, z * 0.022, 33)), 3), spur2 = 1 - Math.abs(noise2(x * 0.07 + 5, z * 0.07, 34));
        const big = c.top > 50 ? 1 : 0.4;
        const run = c.skirt * (0.7 + (spur * 1.5 + spur2 * 0.5) * big * rough);
        d += (n1 * 3 + n2 * 1.5) * rough * smoothstep(-4, 4, d);
        const t = saturate(1 - (d + 1) / run);
        // steep upper wall over a talus ramp, broken into ledges
        let prof = t < 0.55 ? (t / 0.55) * 0.38 : 0.38 + 0.62 * Math.pow((t - 0.55) / 0.45, 0.75);
        prof = lerp(t, prof, rough * (0.55 + 0.45 * n1));
        const q = prof * 5 + n1, fl = Math.floor(q), fr = q - fl;
        prof = lerp(prof, saturate((fl + smoothstep(0.25, 0.75, fr) - n1) / 5), 0.45 * rough);
        const foot = Math.min(h, c.top);
        const v = lerp(foot, c.top, saturate(prof));
        if (v > h) { rock = Math.max(rock, d > -1 ? rough : 0); h = v; }
        lock = Math.max(lock, d < 4 ? 1 : smoothstep(c.skirt + 20, c.skirt, d));
      }
      // sunken apron before the front doors
      if (z < -88 && z > -220 && Math.abs(x) < 90) {
        const apron = smoothstep(64, 44, Math.abs(x + 10)) * smoothstep(-89.5, -92, z);
        if (apron > 0) h = lerp(h, Math.min(h, G - 3 - Math.max(0, -z - 104) * 0.06 + smoothstep(-160, -220, z) * 12), apron);
      }
    }

    gorgeIdx.query(x, z, (s, d, t) => {
      const y = lerp(s.ay, s.by, t), w = lerp(gp[s.i][3], gp[s.i + 1][3], t);
      const e = d + noise2(x * 0.06, z * 0.06, 41) * 3 - w * 0.55;
      const wall = smoothstep(0, w * 0.75, e), fade = smoothstep(-540, -400, z);
      const nh = lerp(h, Math.min(h, lerp(y - 1.5, Math.max(h, y), wall)), fade);
      if (nh < h - 1) rock = Math.max(rock, 1.3 - Math.abs(wall - 0.5) * 2);
      if (e < w) lock = Math.max(lock, fade);
      h = nh;
    });

    // keep water/air clear in front of exposed subterranean facades
    if (inCragBox(x, z)) for (const c of carves) {
      const d = shapeSDF(c, x, z);
      if (d < c.blend) { const w = smoothstep(c.blend, 0, d); if (h > c.y) { h = lerp(h, c.y, w); rock = Math.max(rock, w); } lock = Math.max(lock, w); }
    }

    if (info) { info.lock = lock; info.rock = saturate(rock); }
    return h;
  }

  // ---------- paths & ground bridges ----------
  const pathIdx = new SegIndex(48);
  const groundBridges = [];
  for (const b of plan.bridges) {
    if (!b.ground) continue;
    const p = plan.paths.find((q) => q.id === b.onPath), s = plan.streams.find((q) => q.id === b.over);
    if (!p || !s) continue;
    // locate the crossing
    const pp = smoothPath(p.points, 2); let bi = 0, bd = Infinity, sq = null;
    pp.forEach((q, i) => { const r = polylineNearest(q[0], q[1], s.points); if (r.d < bd) { bd = r.d; bi = i; sq = r; } });
    const c = pp[bi], a = pp[Math.max(0, bi - 5)], e = pp[Math.min(pp.length - 1, bi + 5)];
    const l = Math.hypot(e[0] - a[0], e[1] - a[1]), ux = (e[0] - a[0]) / l, uz = (e[1] - a[1]) / l, half = b.span / 2;
    const A = [c[0] - ux * half, c[1] - uz * half], B = [c[0] + ux * half, c[1] + uz * half];
    const wy = lerp(s.points[sq.i][1], s.points[sq.i + 1][1], sq.u);
    const y = +(Math.max(shaped(A[0], A[1]), shaped(B[0], B[1]), wy + 5) + 0.3).toFixed(2);
    b.from = [A[0], y, A[1]]; b.to = [B[0], y, B[1]]; b.waterY = wy;
    groundBridges.push(b);
  }
  for (const p of plan.paths) {
    const pts = smoothPath(p.points, 6);
    const mine = groundBridges.filter((b) => b.onPath === p.id);
    const onBridge = pts.map(([x, z]) => mine.find((b) => { const q = polylineNearest(x, z, [b.from, b.to]); return q.d < 10 && q.t > 0 && q.t < 1; }));
    let ys = pts.map(([x, z], i) => (onBridge[i] ? onBridge[i].from[1] : Math.max(shaped(x, z), 0.8)));
    const R = p.kind === 'drive' || p.kind === 'road' ? 10 : 4;
    for (let pass = 0; pass < 3; pass++) ys = boxAvg(ys, R).map((y, i) => (onBridge[i] ? onBridge[i].from[1] : y));
    p.samples = pts.map(([x, z], i) => [x, ys[i], z]);
    let run = [];
    const flush = () => { if (run.length > 1) pathIdx.addLine(run, p.width * 0.5 + 16, p); run = []; };
    p.samples.forEach((q, i) => { if (onBridge[i]) flush(); else run.push(q); });
    flush();
  }
  for (const g of glist) if (g.center && g.y == null) g.y = +shaped(g.center[0], g.center[1]).toFixed(2);

  function height(x, z, info) {
    let h = shaped(x, z, info);
    let bw = 0, by = 0, pm = 0;
    pathIdx.query(x, z, (s, d, t) => {
      const hw = s.data.width * 0.5, w = smoothstep(hw + 14, hw, d);
      pm = Math.max(pm, smoothstep(hw + 0.8, hw - 0.4, d));
      if (w > bw) { bw = w; by = lerp(s.ay, s.by, t); }
    });
    if (bw > 0) { h = lerp(h, by - 0.05, bw * 0.9); if (info) info.lock = Math.max(info.lock, bw); }
    if (info) info.path = pm;
    return h;
  }

  function forestDensity(x, z) {
    const f0 = forestField.sample(x, z);
    if (f0 > 60) return 0;
    let f = smoothstep(10, -70, f0 + noise2(x * 0.01, z * 0.01, 51) * 30);
    if (f > 0) for (const c of forest.clearings) { const d = Math.hypot(x - c.center[0], z - c.center[1]); if (d < c.radius * 1.3) f *= smoothstep(c.radius * 0.7, c.radius * 1.3, d); }
    return f;
  }
  /** General woodland outside the Forbidden Forest. */
  function woodland(x, z, h) {
    if (h < 3) return 0;
    let w = smoothstep(0.02, 0.28, fbm2(x * 0.004, z * 0.004, 3, 61)) * smoothstep(4, 14, h) * smoothstep(360, 220, h);
    w *= smoothstep(220, 360, Math.hypot(x - 40, z + 80));
    const ds = Math.hypot(x - stationPathMid[0], z - stationPathMid[1]);
    if (ds < 110) w = Math.max(w, smoothstep(110, 50, ds));
    return w;
  }
  const sp = plan.paths.find((p) => p.id === 'station_path');
  const stationPathMid = sp ? sp.points[sp.points.length >> 1] : [1e9, 1e9];

  return {
    height, shaped, macro, forestDensity, woodland, headlandAt,
    lakeSDF: (x, z) => lakeField.sample(x, z),
    cragSDF: (x, z) => (inCragBox(x, z) ? mainCrag.field.sample(x, z) : 500),
  };
}
