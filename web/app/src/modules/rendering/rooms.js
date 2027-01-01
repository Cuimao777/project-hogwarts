// Interior volume index built from the master plan. Gives every shader an O(1)-ish room lookup,
// per-room ambient (window daylight + bounce from the lights inside) and light-leak masking.
import { ROOM_BASE, ROOM_STRIDE, MAX_ROOMS, LIGHT_BASE } from './common.js';
import { lum, saturate, clamp } from './util.js';

export const ROOMS_WGSL = /* wgsl */`
fn rxRoom(id: u32, k: u32) -> vec4f { return rxBuf[RX_ROOM_BASE + id * RX_ROOM_STRIDE + k]; }
// signed distance to a room volume (negative inside)
fn rxRoomSDF(id: u32, p: vec3f) -> f32 {
  let a = rxRoom(id, 0u); let b = rxRoom(id, 1u);
  let d = p.xz - a.xz;
  var dx: f32;
  if (b.x < 0.0) { dx = length(d) - a.w; }
  else {
    let l = abs(vec2f(d.x * b.z - d.y * b.w, d.x * b.w + d.y * b.z)) - vec2f(a.w, b.x);
    dx = length(max(l, vec2f(0.0))) + min(max(l.x, l.y), 0.0);
  }
  let dy = abs(p.y - (a.y + b.y * 0.5)) - b.y * 0.5;
  return max(dx, dy);
}
fn rxRoomCell(p: vec3f) -> u32 {
  var G = rxP(RX_GRID); var G2 = rxP(RX_GRID2); var base = 0u;
  if (G.w < 0.5) { return 0u; }
  if (p.z < -5000.0) { G = rxP(RX_GRID3); G2 = rxP(RX_GRID4); base = u32(G.w); }
  let c = floor((p - G.xyz) * G2.w);
  let dim = G2.xyz;
  if (any(c < vec3f(0.0)) || any(c >= dim)) { return 0u; }
  let i = vec3u(c); let n = vec3u(dim);
  return rxGrid[base + (i.z * n.y + i.y) * n.x + i.x];
}
// Room containing p (0 = none). margin expands volumes; the deepest containing room wins.
fn rxRoomAt(p: vec3f, margin: f32) -> u32 {
  let cell = rxRoomCell(p);
  if (cell == 0u) { return 0u; }
  let off = cell & 0xffffffu; let cnt = cell >> 24u;
  var best = 0u; var bd = margin;
  for (var i = 0u; i < cnt; i++) {
    let id = rxGrid[off + i];
    let d = rxRoomSDF(id, p);
    if (d < bd) { bd = d; best = id; }
  }
  return best;
}
fn rxRoomOpen(id: u32) -> f32 { return rxRoom(id, 5u).w; }
// 0 for plan rooms that nothing encloses (castle shell absent and room not built)
fn rxRoomEnclosed(id: u32) -> f32 { return select(1.0, 0.0, abs(rxRoom(id, 7u).w - 0.25) < 0.1); }
// How much light from a source in room lr reaches a receiver in room rr.
fn rxLeak(lr: u32, rr: u32) -> f32 {
  if (lr == rr) { return 1.0; }
  let k = rxP(RX_GI4).z;
  if (k <= 0.0) { return 1.0; }
  var v: f32;
  if (lr == 0u || rr == 0u) {
    let o = rxRoomOpen(max(lr, rr));
    v = mix(0.05, 0.8, o);
  } else {
    let a = rxRoom(lr, 7u); let b = rxRoom(rr, 7u);
    if (a.x == b.x) { v = 1.0; }                       // same merged zone
    else if (abs(rxRoom(lr, 0u).y - rxRoom(rr, 0u).y) > 2.5 && a.y != b.y) { v = 0.0; } // different storey
    else if (a.z == b.z) { v = 0.18; }                 // same building & storey
    else { v = 0.06; }
  }
  return mix(1.0, v, k);
}
`;

const CELL = 4;
const warm = [1.0, 0.62, 0.32], floor = [0.006, 0.0065, 0.008], FLC = [0.7, 0.8, 1], SUNC = [1.0, 0.85, 0.7], BC = [1.0, 0.9, 0.8];

function buildGrid(list, cell) {
  if (!list.length) return null;
  const mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9], M = 2.5;
  for (const e of list) for (let i = 0; i < 3; i++) { mn[i] = Math.min(mn[i], e.min[i] - M); mx[i] = Math.max(mx[i], e.max[i] + M); }
  const n = mn.map((v, i) => Math.ceil((mx[i] - v) / cell));
  const cells = new Map();
  for (const e of list) {
    const a = mn.map((v, i) => Math.max(0, Math.floor((e.min[i] - M - v) / cell))), b = mn.map((v, i) => Math.min(n[i] - 1, Math.floor((e.max[i] + M - v) / cell)));
    for (let z = a[2]; z <= b[2]; z++) for (let y = a[1]; y <= b[1]; y++) for (let x = a[0]; x <= b[0]; x++) {
      const k = (z * n[1] + y) * n[0] + x; let c = cells.get(k); if (!c) cells.set(k, (c = [])); if (c.length < 24) c.push(e.id);
    }
  }
  return { mn, n, cells, cell, count: n[0] * n[1] * n[2] };
}

export function createRooms(kit, params) {
  const { ctx, gpu, r } = kit, plan = ctx.plan;
  if (!plan) return null;
  const D = params.data;
  const list = [null];
  const byId = new Map();
  const zones = new Map(); let zoneN = 1;
  const zoneOf = (k) => { if (!zones.has(k)) zones.set(k, zoneN++); return zones.get(k); };

  const addEntry = (e) => { if (list.length >= MAX_ROOMS) return null; e.id = list.length; list.push(e); e.acc = [0, 0, 0]; e.sm = [0, 0, 0]; return e; };

  function addRoom(rm) {
    if (rm.virtual || rm.outdoor || !rm.bounds) return;
    const tags = rm.tags || [];
    const round = rm.shape === 'round';
    const hx = round ? rm.radius : rm.size[0] / 2, hz = round ? rm.radius : rm.size[1] / 2;
    let area = 0; const wc = [0, 0, 0], wn = [0, 0, 0]; const wins = [];
    for (const wid of rm.windows || []) {
      const w = plan.windowById[wid]; if (!w) continue;
      const glass = w.glass === 'none' || w.open ? 1 : w.glass === 'stained' ? 0.45 : w.glass === 'thick' ? 0.6 : 0.8;
      const a = w.width * w.height * glass * (w.seeThrough === false ? 0.7 : 1);
      area += a; wins.push({ n: w.normal, a });
      for (let i = 0; i < 3; i++) { wc[i] += w.pos[i] * a; wn[i] += w.normal[i] * a; }
    }
    const floorA = Math.max(rm.area || hx * hz * 4, 4);
    const surf = 2 * floorA + 4 * (hx + hz) * rm.height;
    let sky = 0;
    if (tags.includes('enchanted_ceiling')) { sky = floorA * 0.5; }
    const open = tags.includes('open_windows') || tags.includes('open_air') ? 1 : 0;
    const under = tags.includes('underwater_windows');
    const pocket = tags.includes('pocket') || rm.center[1] < -5000;
    let dayF = clamp(((area + sky) / surf) * 3.2, 0, 0.6);
    if (tags.includes('windowless')) dayF = 0;
    if (tags.includes('dark')) dayF *= 0.4;
    if (tags.includes('daylight') || tags.includes('bright')) dayF = Math.max(dayF, 0.12);
    if (open) dayF = Math.max(dayF, 0.35);
    const wl = Math.hypot(...wn);
    let wdir = wl > 1e-3 ? wn.map((v) => v / wl) : [0, 1, 0];
    const dirK = area > 0 ? wl / area : 0;
    if (sky) wdir = [wdir[0] * 0.3, 1, wdir[2] * 0.3];
    const filler = !rm.named;
    const storey = `${rm.building}|${Math.round(rm.y / 3)}`;
    const e = addEntry({
      rm, name: rm.id, cx: rm.center[0], y0: rm.y, cz: rm.center[1], hx, hz, h: rm.height, round, yaw: rm.yaw || 0,
      min: rm.bounds.min, max: rm.bounds.max, dayF, wins, wdir, dirK: sky ? 0.6 : dirK, sky: sky > 0, open, under, pocket,
      wc: area > 0 ? wc.map((v) => v / area) : [rm.center[0], rm.y + rm.height, rm.center[1]],
      surf, group: rm.lightGroup, vol: floorA * rm.height,
      // filler rooms on one storey of a building may be merged by the interiors team: treat them as one zone
      zone: zoneOf(filler ? 'f:' + storey : 'r:' + rm.id), vzone: zoneOf('v:' + rm.id), szone: zoneOf('s:' + storey),
      tint: under ? [0.35, 0.9, 0.75] : [1, 1, 1],
    });
    if (e) byId.set(rm.id, e);
  }
  for (const rm of plan.rooms) addRoom(rm);
  // connecting passages inherit their source room's zone
  for (const d of plan.doors || []) {
    if (!d.via || d.via.length < 2) continue;
    const src = byId.get(d.a) || byId.get(d.b); if (!src) continue;
    for (let i = 0; i + 1 < d.via.length; i++) {
      const A = d.via[i], B = d.via[i + 1], dx = B[0] - A[0], dz = B[2] - A[2], L = Math.hypot(dx, dz);
      if (L < 1) continue;
      const hw = (d.width || 2.5) / 2, y0 = Math.min(A[1], B[1]), h = (d.height || 3.5) + Math.abs(A[1] - B[1]);
      addEntry({ link: src, cx: (A[0] + B[0]) / 2, cz: (A[2] + B[2]) / 2, y0, hx: hw, hz: L / 2, h, yaw: Math.atan2(dx, dz), round: false,
        min: [Math.min(A[0], B[0]) - hw, y0, Math.min(A[2], B[2]) - hw], max: [Math.max(A[0], B[0]) + hw, y0 + h, Math.max(A[2], B[2]) + hw],
        zone: src.zone, vzone: src.vzone, szone: src.szone, open: 0, pocket: false });
    }
  }
  // underground harbour: enclosed but not a plan room
  const H = plan.harbour;
  if (H?.basin) {
    const b = H.basin;
    addEntry({ cave: true, cx: b.center[0], cz: b.center[1], y0: b.floorY - 2, hx: b.size[0] / 2, hz: b.size[1] / 2, h: b.ceilY - b.floorY + 2, yaw: b.yaw || 0, round: false,
      min: [b.center[0] - 30, b.floorY - 2, b.center[1] - 30], max: [b.center[0] + 30, b.ceilY, b.center[1] + 30], zone: zoneOf('cave'), vzone: zoneOf('cave'), szone: zoneOf('cave'), open: 0.5, dayF: 0.08, wins: [], wdir: [0, 1, 0], dirK: 0, wc: [b.center[0], 5, b.center[1]], surf: 4000, tint: [0.8, 1, 1] });
  }

  for (const e of list) if (e) { e.c = Math.cos(e.yaw); e.s = Math.sin(e.yaw); }
  const sdf = (e, x, y, z) => {
    const dx = x - e.cx, dz = z - e.cz; let d;
    if (e.round) d = Math.hypot(dx, dz) - e.hx;
    else { const lx = Math.abs(dx * e.c - dz * e.s) - e.hx, lz = Math.abs(dx * e.s + dz * e.c) - e.hz; d = Math.hypot(Math.max(lx, 0), Math.max(lz, 0)) + Math.min(Math.max(lx, lz), 0); }
    return Math.max(d, Math.abs(y - (e.y0 + e.h * 0.5)) - e.h * 0.5);
  };

  let grid = null, gbuf = null, G1, G2, built = 0;
  function build() {
    const ents = list.filter(Boolean);
    G1 = buildGrid(ents.filter((e) => !e.pocket), CELL); G2 = buildGrid(ents.filter((e) => e.pocket), 16);
    let total = 1; for (const g of [G1, G2]) if (g) { total += g.count; for (const c of g.cells.values()) total += c.length; }
    grid = new Uint32Array(total);
    let base = 0; const bases = [];
    for (const g of [G1, G2]) { bases.push(base); if (g) { g.base = base; base += g.count; } }
    let off = base;
    for (const g of [G1, G2]) if (g) for (const [k, c] of g.cells) { grid[g.base + k] = (off | (c.length << 24)) >>> 0; grid.set(c, off); off += c.length; }
    gbuf?.destroy();
    gbuf = gpu.createBuffer({ label: 'rxGrid', data: grid, usage: GPUBufferUsage.STORAGE, tag: 'rendering' });
    r.setExtResource('rxGrid', gbuf);
    if (G1) { params.set('GRID', ...G1.mn, 1); params.set('GRID2', ...G1.n, 1 / CELL); }
    if (G2) { params.set('GRID3', ...G2.mn, G2.base); params.set('GRID4', ...G2.n, 1 / 16); }
    for (const e of ents) {
      const o = (ROOM_BASE + e.id * ROOM_STRIDE) * 4;
      D.set([e.cx, e.y0, e.cz, e.hx, e.round ? -1 : e.hz, e.h, e.c, e.s], o);
      D.set([e.zone, e.vzone, e.szone, e.cave ? 1 : e.bare ? 0.25 : 0], o + 28);
    }
    built = plan.rooms.length;
  }
  build();

  function roomAt(x, y, z, margin = 0) {
    const g = z < -5000 ? G2 : G1; if (!g) return 0;
    const i = Math.floor((x - g.mn[0]) / g.cell), j = Math.floor((y - g.mn[1]) / g.cell), k = Math.floor((z - g.mn[2]) / g.cell);
    if (i < 0 || j < 0 || k < 0 || i >= g.n[0] || j >= g.n[1] || k >= g.n[2]) return 0;
    const c = grid[g.base + (k * g.n[1] + j) * g.n[0] + i]; if (!c) return 0;
    const off = c & 0xffffff, cnt = c >>> 24; let best = 0, bd = margin;
    for (let q = 0; q < cnt; q++) { const id = grid[off + q], d = sdf(list[id], x, y, z); if (d < bd) { bd = d; best = id; } }
    return best;
  }

  // cache of light -> room by position hash, since most lights are static
  let prevN = 0; const prevKey = new Float32Array(16384 * 3); const prevRoom = new Uint16Array(16384);
  const touched = new Set();
  let tick = 0;

  const api = {
    list, byId, roomAt, sdf, scale: 1, bounce: 1, shape: 0,
    get(id) { return list[id]; },
    idOf(name) { return byId.get(name)?.id || 0; },
    /** Assign lights to rooms and accumulate their energy. */
    gatherLights(lights, splitFn) {
      for (const e of touched) { e.acc[0] = e.acc[1] = e.acc[2] = 0; }
      touched.clear();
      const L = lights.data, n = lights.count; let dirtyL = false;
      for (let i = 0; i < n; i++) {
        const o = i * 16, x = L[o], y = L[o + 1], z = L[o + 2], k = i * 3;
        let id;
        if (i < prevN && Math.abs(prevKey[k] - x) + Math.abs(prevKey[k + 1] - y) + Math.abs(prevKey[k + 2] - z) < 0.4) id = prevRoom[i];
        else { id = roomAt(x, y, z, 0.3); prevKey[k] = x; prevKey[k + 1] = y; prevKey[k + 2] = z; prevRoom[i] = id; }
        const q = (LIGHT_BASE + i) * 4;
        if (D[q] !== id) { D[q] = id; dirtyL = true; }
        if (splitFn) splitFn(i, o, q, id);
        if (id) {
          let e = list[id]; if (e.link) e = e.link;
          // very large fill lights are already "ambient"; count them less
          const w = Math.min(1, (L[o + 3] * L[o + 3]) / 100) * (L[o + 7] > 5 ? 0.3 : 1);
          e.acc[0] += L[o + 4] * w; e.acc[1] += L[o + 5] * w; e.acc[2] += L[o + 6] * w; touched.add(e);
        }
      }
      prevN = n;
      if (n && (dirtyL || splitFn)) params.upload(LIGHT_BASE, n);
    },
    /** Without a castle shell, only rooms an interiors team actually built count as enclosed. */
    refreshEnclosure() {
      const S = ctx.services, shell = !!S.get('castle'), owners = ['interiors', 'halls'].map((n) => S.get(n)).filter(Boolean);
      let changed = false;
      for (const e of list) {
        if (!e || e.cave || e.pocket) continue;
        const s = e.link || e; let bare = false;
        if (!shell) { bare = true; for (const o of owners) { try { if (o.isBuilt?.(s.name)) { bare = false; break; } } catch {} } }
        if (!!e.bare !== bare) { e.bare = bare; changed = true; D[(ROOM_BASE + e.id * ROOM_STRIDE) * 4 + 31] = bare ? 0.25 : 0; }
      }
      if (changed) params.upload(ROOM_BASE, list.length * ROOM_STRIDE);
    },
    update(W, E, dt, force) {
      if (!api._enc || force || tick % 240 === 0) { api._enc = true; api.refreshEnclosure(); }
      if (plan.rooms.length !== built) { for (let i = built; i < plan.rooms.length; i++) addRoom(plan.rooms[i]); for (const e of list) if (e) { e.c = Math.cos(e.yaw); e.s = Math.sin(e.yaw); } build(); prevN = 0; }
      if (!force && (tick++ % 10) !== 0) return;
      const X = E.rx, Ld = E.lightDir, Lc = E.lightColor;
      const skyIn = [0, 1, 2].map((i) => X.ambUp[i] * 0.5 + X.ambSide[i] * 0.5);
      const k = force ? 1 : 1 - Math.exp(-Math.max(dt, 0.016) * 10 * 3);
      const flash = W.lightning.flash;
      const groups = ctx.lights;
      for (let i = 1; i < list.length; i++) {
        const e = list[i], s = e.link || e, o = (ROOM_BASE + i * ROOM_STRIDE) * 4;
        if (!e.link) {
          // sunlight entering through windows, spread over the room as bounce
          let sun = 0;
          for (const w of e.wins) { const c = w.n[0] * Ld[0] + w.n[2] * Ld[2]; if (c > 0) sun += c * w.a; }
          const sunK = Math.min((sun / e.surf) * 1.6, 0.25) * (e.under ? 0.1 : 1);
          // interreflection: flux ~ 4*pi*I, mean irradiance = flux * rho/(1-rho) / surface
          const sk = e.pocket ? 0 : api.shape;
          const bk = ((4 * Math.PI * 0.45) / e.surf / Math.PI) * 1.6 * api.bounce * (1 - 0.3 * sk);
          const dirS = 0.55 + 0.2 * sk * Math.min(1, e.dirK * 3);
          let g = 0;
          if (e.group) { const G = groups.groupByName.get(e.group); g = G ? G.intensity : 0; }
          for (let c = 0; c < 3; c++) {
            const target = e.acc[c] * bk;
            // soft limit keeps rooms with extreme light totals sane
            e.sm[c] += (target / (1 + target * 1.5) - e.sm[c]) * k;
          }
          const hasL = lum(e.sm) > 0.002;
                    const fallback = (hasL ? 0.004 : 0.03) * g;
                    const dF = e.dayF * api.scale * (e.pocket ? 0 : 1);
          const fl = flash * (e.sky ? 0.5 : dF * 1.5);
          for (let c = 0; c < 3; c++) {
            const day = skyIn[c] * dF * e.tint[c];
            const bounceSun = Lc[c] * sunK * SUNC[c] * 0.5;
            const uni = day * (1 - dirS * e.dirK) + bounceSun * (1 - 0.25 * sk) + floor[c] * (1 - 0.4 * sk) + warm[c] * fallback + fl * FLC[c] * 0.3;
            D[o + 8 + c] = uni;
            D[o + 12 + c] = day * dirS * e.dirK * 2.2 + Lc[c] * sunK * 0.3;
            D[o + 20 + c] = e.sm[c] * BC[c];
          }
          D[o + 11] = dF; D[o + 15] = e.sky ? 1 : 0;
          D[o + 16] = e.wdir[0]; D[o + 17] = e.wdir[1]; D[o + 18] = e.wdir[2]; D[o + 19] = e.zone;
          D[o + 23] = e.open;
          D[o + 24] = e.wc[0]; D[o + 25] = e.wc[1]; D[o + 26] = e.wc[2]; D[o + 27] = Math.max(e.hx, e.hz, e.h * 0.5);
        } else D.copyWithin(o + 8, (ROOM_BASE + s.id * ROOM_STRIDE) * 4 + 8, (ROOM_BASE + s.id * ROOM_STRIDE) * 4 + 28);
      }
      params.upload(ROOM_BASE, list.length * ROOM_STRIDE);
    },
  };
  void saturate;
  return api;
}
