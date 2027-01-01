// CDLOD terrain: one instanced grid patch, quadtree selection on the CPU, geomorphing in the vertex shader.
import { Geo, f } from './util.js';
import { terrainCode, TERRAIN_SURFACE, TERRAIN_SHADE } from './terrainShader.js';

const Q = 32;            // quads per patch side
const LEAF = 16;         // meters per finest patch (0.5 m spacing)
const LEVELS = 12;       // 16 m .. 32768 m
const RANGE0 = 56;

export function holeVolumes(plan) {
  const out = [];
  for (const h of plan.terrainHoles) {
    if (h.kind === 'tunnel') {
      const [dx, , dz] = h.dir, c = h.center, hw = h.width / 2;
      const xs = [], zs = [];
      for (const a of [-25, 40]) for (const s of [-hw, hw]) { xs.push(c[0] + dx * a + dz * s); zs.push(c[2] + dz * a - dx * s); }
      out.push({ id: h.id, min: [Math.min(...xs), Math.min(...zs)], max: [Math.max(...xs), Math.max(...zs)],
        wgsl: `{ let r = p.xz - vec2f(${f(c[0])}, ${f(c[2])}); let al = dot(r, vec2f(${f(dx)}, ${f(dz)})); let ac = abs(r.x * ${f(dz)} - r.y * ${f(dx)}); if (al > -25.0 && al < 40.0 && ac < ${f(hw)} && p.y < ${f(h.height + 2)} && p.y > -8.0) { return true; } }` });
    } else if (h.kind === 'volume') {
      const b = plan.buildingById[h.building], bb = plan.geom.polyBounds(b.footprint);
      const inside = b.shape === 'round' ? `length(p.xz - vec2f(${f(b.center[0])}, ${f(b.center[1])})) - ${f(b.radius)} < 0.5`
        : `all(abs((rot2(${f(b.yaw || 0)}) * (p.xz - vec2f(${f(b.center[0])}, ${f(b.center[1])})))) < vec2f(${f(b.size[0] / 2 + 0.5)}, ${f(b.size[1] / 2 + 0.5)}))`;
      out.push({ id: h.id, min: [bb[0] - 1, bb[1] - 1], max: [bb[2] + 1, bb[3] + 1], wgsl: `if (p.y > ${f(b.baseY - 2)} && p.y < ${f(b.topY - 0.5)} && ${inside}) { return true; }` });
    } else if (h.kind === 'shaft') {
      const c = h.center, r = h.radius;
      out.push({ id: h.id, min: [c[0] - r, c[2] - r], max: [c[0] + r, c[2] + r], wgsl: `if (length(p.xz - vec2f(${f(c[0])}, ${f(c[2])})) < ${f(r)}) { return true; }` });
    }
  }
  return out;
}
export const holeWGSL = (vols) => `fn landHole(p: vec3f) -> bool {\n${vols.map((v) => v.wgsl).join('\n')}\nreturn false; }\n`;

function patchGeo(mat) {
  const g = new Geo((Q + 1) * (Q + 1), Q * Q * 6); g.mat = mat;
  for (let j = 0; j <= Q; j++) for (let i = 0; i <= Q; i++) g.v(i, 0, j, 0, 1, 0, i / Q, j / Q);
  for (let j = 0; j < Q; j++) for (let i = 0; i < Q; i++) {
    const a = j * (Q + 1) + i, b = a + 1, c = a + Q + 1, d = c + 1;
    if ((i + j) & 1) { g.tri(a, c, b); g.tri(b, c, d); } else { g.tri(a, c, d); g.tri(a, d, b); }
  }
  return g.build();
}

export async function createTerrainMesh(ctx, land) {
  const vols = holeVolumes(ctx.plan);
  const bindings = land.matBindings();
  const code = terrainCode(holeWGSL(vols));
  const [sh, shCut] = await Promise.all([
    ctx.renderer.createShader({ name: 'land.terrain', code, bindings, vertex: ' ', surface: TERRAIN_SURFACE, shade: TERRAIN_SHADE }),
    ctx.renderer.createShader({ name: 'land.terrainCut', code, bindings, vertex: ' ',
      surface: TERRAIN_SURFACE.replace('let P = si.worldPos; let dist = si.dist;', 'let P = si.worldPos; let dist = si.dist; if (landHole(P)) { (*s).alpha = 0.0; return; }'),
      alpha: 'fn customAlpha(uv: vec2f, color: vec4f, worldPos: vec3f, matId: u32, user: vec2f) -> f32 { return select(1.0, 0.0, landHole(worldPos)); }', shade: TERRAIN_SHADE }),
  ]);
  if (sh.failed || shCut.failed) throw new Error('terrain shader failed');
  const m0 = ctx.materials.register('terrain', { color: [0.1, 0.1, 0.08], roughness: 0.9, shader: sh, snow: 0, wet: 0 });
  const m1 = ctx.materials.register('terrain_cut', { color: [0.1, 0.1, 0.08], roughness: 0.9, shader: shCut, snow: 0, wet: 0, renderClass: 'cutout' });

  const CAP = 1500;
  // Instance matrices are non-uniform in y so that culling spheres cover the node's height range.
  const mkBatch = (m, cap, name) => ctx.scene.addInstances(ctx.scene.createMesh(patchGeo(m), { name }), { name, capacity: cap, count: 0, dynamic: true, bounds: [Q / 2, 0, Q / 2, Q * 0.75], shelter: false, castShadow: true });
  const main = mkBatch(m0, CAP, 'terrain_cdlod'), cut = mkBatch(m1, 256, 'terrain_cdlod_cut');

  // min/max pyramid for node bounds
  const root = LEAF * 2 ** (LEVELS - 1), org = -root / 2;
  const MINL = 3; // store bounds from 128 m nodes upward
  const pyr = [];
  {
    const cnt = 2 ** (LEVELS - 1 - MINL), sz = LEAF * 2 ** MINL, mm = new Float32Array(cnt * cnt * 2);
    for (let j = 0; j < cnt; j++) for (let i = 0; i < cnt; i++) {
      let lo = 1e9, hi = -1e9; const x0 = org + i * sz, z0 = org + j * sz, st = Math.abs(x0) < 4200 && Math.abs(z0) < 4200 ? 8 : 32;
      for (let b = 0; b <= sz; b += st) for (let a = 0; a <= sz; a += st) { const h = land.height(x0 + a, z0 + b); if (h < lo) lo = h; if (h > hi) hi = h; }
      mm[(j * cnt + i) * 2] = lo - 4; mm[(j * cnt + i) * 2 + 1] = hi + 4;
    }
    pyr[MINL] = { cnt, mm };
    for (let l = MINL + 1; l < LEVELS; l++) {
      const p = pyr[l - 1], c = p.cnt / 2, o = new Float32Array(c * c * 2);
      for (let j = 0; j < c; j++) for (let i = 0; i < c; i++) {
        let lo = 1e9, hi = -1e9;
        for (let k = 0; k < 4; k++) { const q = ((j * 2 + (k >> 1)) * p.cnt + i * 2 + (k & 1)) * 2; lo = Math.min(lo, p.mm[q]); hi = Math.max(hi, p.mm[q + 1]); }
        o[(j * c + i) * 2] = lo; o[(j * c + i) * 2 + 1] = hi;
      }
      pyr[l] = { cnt: c, mm: o };
    }
  }
  const ranges = Array.from({ length: LEVELS }, (_, l) => RANGE0 * 2 ** l);
  let cx = 0, cy = 0, cz = 0, nMain = 0, nCut = 0, scaleK = 1;
  const bb = [0, 0];
  const bounds = (l, i, j) => { let L = l; if (l < MINL) { i >>= MINL - l; j >>= MINL - l; L = MINL; } const p = pyr[L], q = (j * p.cnt + i) * 2; bb[0] = p.mm[q]; bb[1] = p.mm[q + 1]; };
  const inRange = (l, i, j, r) => {
    const s = LEAF * 2 ** l, x0 = org + i * s, z0 = org + j * s; bounds(l, i, j);
    const dx = Math.max(x0 - cx, 0, cx - x0 - s), dz = Math.max(z0 - cz, 0, cz - z0 - s), dy = Math.max(bb[0] - cy, 0, cy - bb[1]);
    return dx * dx + dy * dy + dz * dz <= r * r;
  };
  const emit = (l, x0, z0, s, quads) => {
    // quads = Q/2 marks a quarter node standing in for part of its parent
    let isCut = false;
    for (const v of vols) if (x0 < v.max[0] && x0 + s > v.min[0] && z0 < v.max[1] && z0 + s > v.min[1]) { isCut = true; break; }
    const b = isCut ? cut : main, idx = isCut ? nCut++ : nMain++;
    if (idx >= b.capacity) return;
    const F = b.data, o = b.dataOffset + idx * 24, sc = s / Q;
    const hy = (bb[0] + bb[1]) / 2, ext = Math.max(1, (bb[1] - bb[0]) / 2 / (Q * 0.6));
    F[o] = sc; F[o + 1] = 0; F[o + 2] = 0; F[o + 3] = x0;
    F[o + 4] = 0; F[o + 5] = Math.max(sc, ext); F[o + 6] = 0; F[o + 7] = hy;
    F[o + 8] = 0; F[o + 9] = 0; F[o + 10] = sc; F[o + 11] = z0;
    const r1 = ranges[l] * scaleK, r0 = l ? ranges[l - 1] * scaleK : 0;
    const ms = r0 + (r1 - r0) * 0.62, me = r0 + (r1 - r0) * 0.95;
    F[o + 16] = l === LEVELS - 1 ? 1e9 : ms; F[o + 17] = 1 / (me - ms); F[o + 18] = quads; F[o + 19] = l;
  };
  const select = (l, i, j) => {
    const s = LEAF * 2 ** l, x0 = org + i * s, z0 = org + j * s;
    if (!inRange(l, i, j, ranges[l] * scaleK)) return false;
    if (l === 0) { emit(0, x0, z0, s, Q); return true; }
    bounds(l, i, j);
    const dx = Math.max(x0 - cx, 0, cx - x0 - s), dz = Math.max(z0 - cz, 0, cz - z0 - s), dy = Math.max(bb[0] - cy, 0, cy - bb[1]), rr = ranges[l - 1] * scaleK;
    if (dx * dx + dy * dy + dz * dz > rr * rr) { emit(l, x0, z0, s, Q); return true; }
    for (let k = 0; k < 4; k++) {
      const ci = i * 2 + (k & 1), cj = j * 2 + (k >> 1);
      if (!select(l - 1, ci, cj)) { bounds(l - 1, ci, cj); emit(l, org + ci * s / 2, org + cj * s / 2, s / 2, Q / 2); }
    }
    return true;
  };

  let last = [1e9, 0, 0], lastK = 0;
  const api = {
    shader: sh, vols, ranges, quality: 1,
    get patches() { return nMain + nCut; },
    update(cam, force) {
      const p = cam.position;
      const k = api.quality * Math.min(1.6, Math.max(0.8, Math.sqrt(55 / (cam.fov || 55))));
      if (!force && Math.abs(p[0] - last[0]) + Math.abs(p[1] - last[1]) + Math.abs(p[2] - last[2]) < 0.5 && k === lastK) return false;
      last = [p[0], p[1], p[2]]; lastK = k; scaleK = k;
      cx = p[0]; cy = p[1]; cz = p[2]; nMain = nCut = 0;
      ranges[LEVELS - 1] = 1e7;
      select(LEVELS - 1, 0, 0);
      nMain = Math.min(nMain, main.capacity); nCut = Math.min(nCut, cut.capacity);
      main.setCount(nMain); main.markDirty(0, nMain); cut.setCount(nCut); cut.markDirty(0, nCut);
      return true;
    },
    setVisible(v) { main.visible = v; cut.visible = v; },
  };
  return api;
}
