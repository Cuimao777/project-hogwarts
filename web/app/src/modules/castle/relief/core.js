// Near-field geometric relief for castle masonry and roof slates.
// Blocks are generated lazily per tile on the CPU (a few floats each) into a fixed GPU pool and drawn as
// clusters through one preallocated instanced batch per template family. The vertex shader builds the shape.
import { MATS } from '../mat/materials.js';
import * as SC from '../mat/shaderCommon.js';
import * as BK from '../mat/bake.js';
import { TINT_SCALE } from '../core/geo.js';
import { buildSurfaces, indexHoles, genTile, toWorld, toLocal, K, BSTRIDE } from './surfaces.js';
import { PSTRIDE, defaultProfiles, warpAmp, compileExtractor, extractProfiles } from './profile.js';
import { stoneMesh, slateMesh } from './mesh.js';
import { deriveShader, SSTRIDE, FSTRIDE, HDR4 } from './shader.js';
import { scanOccluders } from './occluders.js';

const MAX_CLUSTERS = 4096;           // 131k blocks resident
const LOD_D = { fine: [7, 14], rough: [7, 14], big: [10, 20], slate: [7, 14], fish: [9, 18], stone: [8, 16] };
const FADE = 0.62;                   // fade starts at this fraction of the range

/** Infer binding types of group 3 from WGSL source. */
function inferBindings(code, n) {
  const types = new Array(n).fill(null);
  const re = /@group\(\s*3\s*\)\s*@binding\(\s*(\d+)\s*\)\s*var(\s*<[^>]*>)?\s*(\w+)\s*:\s*([\w]+)/g;
  let m;
  while ((m = re.exec(code))) {
    const i = +m[1], q = m[2] || '', t = m[4];
    if (i >= n) return null;
    let ty = null;
    if (q.includes('uniform')) ty = 'uniform';
    else if (q.includes('storage')) ty = q.includes('read_write') ? null : 'storage';
    else if (t === 'sampler') ty = 'sampler';
    else if (t === 'texture_2d_array') ty = 'textureArray';
    else if (t === 'texture_3d') ty = 'texture3d';
    else if (t === 'texture_cube') ty = 'cube';
    else if (t === 'texture_depth_2d') ty = 'depth';
    else if (t === 'texture_2d') ty = 'texture';
    types[i] = ty;
  }
  return types.every(Boolean) ? types : null;
}

/** Compile quietly so that a rejected derivation can fall back without raising an engine error. */
async function validates(ctx, def) {
  const r = ctx.renderer;
  if (typeof r._meshSource !== 'function') return true;
  try {
    const src = r._meshSource({ code: def.code, hooks: { vertex: def.vertex, surface: def.surface, shade: def.shade } });
    const dev = ctx.gpu.device;
    dev.pushErrorScope('validation');
    const module = dev.createShaderModule({ code: src });
    dev.popErrorScope().catch(() => {});
    const errs = (await module.getCompilationInfo()).messages.filter((x) => x.type === 'error');
    if (!errs.length) return true;
    const lines = src.split('\n');
    console.warn('[relief] derived shader rejected:', errs.slice(0, 4).map((e) => `${e.message} > ${(lines[e.lineNum - 1] || '').trim()}`).join(' | '));
    return false;
  } catch (e) { return true; }
}

export async function create(C, ctx, M) {
  const t0 = performance.now();
  const KIND = SC.KIND;
  const { surfaces, styles } = buildSurfaces(C.relief, MATS, KIND);
  const state = { enabled: true, range: 32, strength: 1, debug: 0 };
  const P = ctx.params;
  if (P?.get?.('relief') === '0') state.enabled = false;
  if (+P?.get?.('reliefRange') > 0) state.range = +P.get('reliefRange');

  const api = {
    state, surfaces, styles, stats: { clusters: 0, blocks: 0, tiles: 0, resident: 0, genMs: 0, cpuLoadMs: 0, waitMs: 0, ready: false },
    after() {}, start() {}, update() {},
    setEnabled(v) { state.enabled = !!v; api._dirty = true; },
    setRange(v) { state.range = Math.max(4, Math.min(80, +v || 32)); api._dirty = true; },
    setStrength(v) { state.strength = Math.max(0, Math.min(3, +v || 0)); api._dirty = true; },
    info: () => ({ ...api.stats, surfaces: surfaces.length, enabled: state.enabled, range: state.range, strength: state.strength }),
  };
  globalThis.__relief = api;
  ctx.control?.('relief', { type: 'toggle', label: 'Near relief (stone & slate)', get: () => state.enabled, set: (v) => api.setEnabled(v) });
  ctx.control?.('reliefRange', { type: 'range', label: 'Relief distance (m)', min: 8, max: 60, step: 1, get: () => state.range, set: (v) => api.setRange(v) });
  ctx.control?.('reliefDepth', { type: 'range', label: 'Relief depth', min: 0, max: 2, step: 0.05, get: () => state.strength, set: (v) => api.setStrength(v) });
  if (!surfaces.length || !M?.main || M.main.failed) return api;

  // ---- shader (compiled while the rest of setup and commit run)
  const mainCode = M.main.code || '';
  const src = { MAIN_CODE: M.code?.MAIN_CODE ?? '', MAIN_VERTEX: M.code?.MAIN_VERTEX ?? M.main.hooks?.vertex, MAIN_SURFACE: M.code?.MAIN_SURFACE ?? M.main.hooks?.surface };
  let common = SC.COMMON || '';
  if (mainCode && src.MAIN_CODE && mainCode.endsWith(src.MAIN_CODE)) common = mainCode.slice(0, mainCode.length - src.MAIN_CODE.length);
  else if (mainCode && !src.MAIN_CODE) common = mainCode;
  const nb = M.main.bindings?.length || 0;
  const types = inferBindings(common + src.MAIN_CODE, nb);
  if (!types) { console.warn('[relief] unrecognised castle bindings; relief disabled'); return api; }

  // ---- static tables
  const layouts = [], byName = new Map();
  let nProf = 0;
  for (const st of styles) {
    let l = byName.get(st.name);
    if (!l) { l = { X: st.X, layer: st.layer, base: nProf, li: layouts.length }; nProf += st.X.n * PSTRIDE; byName.set(st.name, l); layouts.push(l); }
    st.lay = l;
  }
  for (const l of layouts) l.base += layouts.length; // per-layout stats come first
  nProf += layouts.length;
  const styleBase = HDR4, surfBase = styleBase + styles.length * SSTRIDE, profBase = surfBase + surfaces.length * FSTRIDE, blockBase = profBase + nProf;
  const total = blockBase + MAX_CLUSTERS * K * 3;

  const gpu = ctx.gpu;
  const buf = gpu.createBuffer({ label: 'castle.relief.data', size: total * 16, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST | GPUBufferUsage.COPY_SRC });

  const build = async () => {
    const tb = performance.now();
    const extractor = compileExtractor(gpu);
    const decl = `@group(3) @binding(${nb}) var<storage, read> rlBuf: array<vec4f>;\nfn rlD(i: u32) -> vec4f { return rlBuf[i]; }`;
    for (const level of [2, 1]) {
      const d = deriveShader(src, common, KIND, { decl }, level);
      if (!d) continue;
      const def = { name: 'castle_relief', code: common + d.code, vertex: d.vertex, surface: d.surface, shade: d.shade };
      if (!(await validates(ctx, def))) continue;
      def.bindings = [...types.map((type, i) => ({ type, resource: M.main.bindings[i] })), { type: 'storage', resource: buf }];
      const sh = await ctx.renderer.createShader(def);
      if (sh.failed) continue;
      api.shaderInfo = d.info;
      const ex = await extractor;
      api.stats.shaderMs = Math.round(performance.now() - tb);
      return { sh, extractor: ex, info: d.info };
    }
    return null;
  };
  const building = build().catch((e) => { console.warn('[relief] shader build failed', e); return null; });

  let scan = null;
  if (P?.get?.('reliefOcc') !== '0') try { scan = scanOccluders(C, surfaces, MATS, KIND, M); } catch (e) { console.warn('[relief] occluder scan skipped', e); }

  const D = new Float32Array(blockBase * 4);
  // tune: [stone normal, self shadow, slate tilt, occlusion] [lit normal mix, extra slope, chisel, slate gap cleaning]
  const tune = [1.0, 0.9, 1.0, 1.0, 0.3, 0.6, 0.8, 0.3, 1, 0, 0, 0];
  api.tune = tune;
  const TEX = BK.TEX || 1024;
  for (const st of styles) {
    const o = (styleBase + st.index * SSTRIDE) * 4, L = st.X.L, pb = profBase + st.lay.base, sb = profBase + st.lay.li;
    const ld = LOD_D[st.fam], span = L.size * st.scale;
    if (st.kind === 'stone') {
      D.set([st.hMin, st.hMax, st.tilt, st.odd, st.joint, st.bevel, st.band, st.para, st.cap, warpAmp(L), st.nk, st.rough01,
        st.scale, st.layer, pb, 0, L.size, st.range, sb, Math.min(st.aw, st.ah), ld[0], ld[1], 1 / span, TEX / span,
        st.feather, st.cutW, 0.5 * (st.hMin + st.hMax), st.steep || 0], o);
    } else {
      D.set([st.lipMin, st.lipMax, st.tilt, st.jit, st.gap, st.bev, st.rough, st.chip, st.fish, st.joint, st.zEnd, st.heavy,
        st.scale, st.layer, pb, 1, L.size, st.range, sb, st.ah, ld[0], ld[1], 1 / span, TEX / span,
        st.ext, st.inset, st.maxLift, ((L.depth || 0.014) * st.scale) / st.ah], o);
    }
  }
  const q8 = (x) => Math.round(Math.max(0, Math.min(1, x)) * 255) / 255;
  const writeSurfaces = () => {
    for (const s of surfaces) {
      const o = (surfBase + s.index * FSTRIDE) * 4;
      const col = s.col || [q8(s.tint[0] * TINT_SCALE), q8(s.tint[1] * TINT_SCALE), q8(s.tint[2] * TINT_SCALE), 1];
      const seed = (Math.imul(s.index + 1, 2654435761) >>> 12) & 0xfffff;
      if (s.round) D.set([s.c[0], 0, s.c[1], 1, s.r, s.R, s.a0, s.st.index, 0, 1, 0, s.facade, 0, 0, 1, seed], o);
      else D.set([...s.O, 0, ...s.T, s.st.index, ...s.B, s.facade, ...s.N, seed], o);
      D.set([...col, ...s.extra, s.uo, s.vo, s.user2 || 0, 0, s.u0, s.v0, s.u1, s.v1], o + 16);
    }
  };
  defaultProfiles(layouts, D.subarray(profBase * 4), 0);
  api.buf = buf; api.layout = { styleBase, surfBase, profBase, blockBase };
  let cpuLoad = performance.now() - t0;

  // ---- runtime
  const fams = {}, famList = [];
  let ready = false, dead = false, bound = null;
  const rebind = (sh) => {
    const cur = M.main.bindings;
    if (bound && bound.length === cur.length) { let same = true; for (let i = 0; i < cur.length; i++) if (bound[i] !== cur[i]) { same = false; break; } if (same) return; }
    bound = cur.slice();
    sh.bindings = [...bound, buf];
    sh.bindGroup = sh.makeBindGroup(sh.bindings);
  };

  const free = []; for (let i = MAX_CLUSTERS - 1; i >= 0; i--) free.push(i);
  const resident = new Set();
  let stamp = 0, effRange = state.range, pending = false;
  const last = [1e9, 1e9, 1e9], lastHdr = [1e9, 0, 0];
  const hdr = new Float32Array(HDR4 * 4);

  const writeHdr = (cam) => {
    const end = effRange, start = end * FADE;
    hdr[0] = start; hdr[1] = end; hdr[2] = state.strength; hdr[3] = state.debug;
    hdr[4] = cam[0]; hdr[5] = cam[1]; hdr[6] = cam[2];
    hdr[8] = surfBase; hdr[9] = styleBase; hdr[10] = profBase; hdr[11] = blockBase;
    hdr[12] = api.taps ?? 5;
    hdr.set(tune, 16);
    gpu.write(buf, hdr);
    lastHdr[0] = cam[0]; lastHdr[1] = cam[1]; lastHdr[2] = cam[2];
    if (M.cfg && M.cfg.length > 5) {
      const on = state.enabled && state.strength > 0, a = on ? start : 0, b = on ? end : 0;
      if (M.cfg[4] !== Math.fround(a) || M.cfg[5] !== Math.fround(b)) { M.cfg[4] = a; M.cfg[5] = b; M.flushCfg?.(); }
    }
  };

  const setup = (R) => {
    if (!R || dead) return;
    api.shader = R.sh;
    rebind(R.sh);
    try { extractProfiles(gpu, R.extractor, M.tex, layouts, buf, profBase, 0); } catch (e) { console.warn('[relief] profile extraction failed', e); }
    for (const st of styles) {
      const base = ctx.materials.get(M.id(st.mat))?.def || { moss: 0, ...MATS[st.mat] };
      const def = { ...base, shader: R.sh, castShadow: false };
      delete def._glass;
      if (st.kind === 'stone') def.userId = R.info.stoneKind ?? KIND.masonry;
      else { def.params = [...(base.params || [st.layer, 0, 0, 0])]; def.params[1] = 1; }
      st.matId = ctx.materials.register('castle_relief_' + st.mat, def);
      if (!fams[st.fam]) { fams[st.fam] = { name: st.fam, kind: st.kind, mat: st.matId, n: 0 }; famList.push(fams[st.fam]); }
    }
    for (const F of famList) {
      const mk = F.kind === 'stone' ? stoneMesh : slateMesh;
      const lods = [0, 1, 2].map((l) => ({ mesh: mk(F.name, l, F.mat), distance: l < 2 ? LOD_D[F.name][l] : Infinity }));
      F.tris = lods.map((l) => l.mesh.indices.length / 3 / K);
      F.cap = MAX_CLUSTERS / 2;
      F.batch = ctx.scene.addInstances(lods, { name: 'castle.relief.' + F.name, capacity: F.cap, count: 0, dynamic: true, castShadow: false, shelter: false, shader: R.sh, bounds: [0, 0, 0, 1], layers: 'noReflect', material: F.mat });
    }
    api.fams = fams;
    api.stats.trisPerBlock = Object.fromEntries(famList.map((F) => [F.name, F.tris]));
    ctx.stats?.('castle_reliefBlocks', () => api.stats.blocks);
    writeHdr(ctx.camera.position);
    ready = true; api.stats.ready = true; api._dirty = true;
  };

  api.after = async () => {
    const t1 = performance.now();
    if (scan) { try { api.stats.occluders = scan.finish(); } catch (e) { console.warn('[relief] occluder scan failed', e); } scan = null; }
    for (const s of surfaces) indexHoles(s);
    writeSurfaces();
    gpu.write(buf, D);
    cpuLoad += performance.now() - t1;
    const done = building.then((R) => { const t2 = performance.now(); setup(R); cpuLoad += performance.now() - t2; api.stats.cpuLoadMs = Math.round(cpuLoad); })
      .catch((e) => { console.warn('[relief] setup failed', e); api.kill(); });
    const t2 = performance.now();
    await done;
    api.stats.waitMs = Math.round(performance.now() - t2);
  };

  const release = (t) => { for (const c of t.cl) free.push(c.slot); t.s.tiles[t.i] = undefined; resident.delete(t); };
  const evict = (need) => {
    const old = [...resident].filter((t) => t.stamp !== stamp).sort((a, b) => a.stamp - b.stamp);
    for (const t of old) { if (free.length >= need) break; release(t); }
  };

  const tmp = [0, 0, 0], loc = [0, 0, 0];
  function makeTile(s, ti, tj) {
    const out = genTile(s, ti, tj);
    const nc = Math.ceil(out.n / K);
    if (free.length < nc) { evict(nc + 64); if (free.length < nc) return null; }
    const t = { s, i: tj * s.nu + ti, cl: [], stamp, n: out.n };
    const f = out.f;
    for (let c = 0; c < nc; c++) {
      const slot = free.pop(), a = c * K, n = Math.min(K, out.n - a);
      let u0 = 1e9, u1 = -1e9, v0 = 1e9, v1 = -1e9;
      for (let k = 0; k < n; k++) {
        const o = (a + k) * BSTRIDE;
        u0 = Math.min(u0, f[o], f[o + 2]); u1 = Math.max(u1, f[o + 1], f[o + 3]); v0 = Math.min(v0, f[o + 4]); v1 = Math.max(v1, f[o + 5]);
      }
      toWorld(s, (u0 + u1) / 2, (v0 + v1) / 2, 0, tmp);
      const r = Math.max(0.5, Math.hypot(u1 - u0, v1 - v0) / 2 + 0.3);
      t.cl.push({ slot, n, x: tmp[0], y: tmp[1], z: tmp[2], r });
      gpu.device.queue.writeBuffer(buf, (blockBase + slot * K * 3) * 16, f.buffer, a * BSTRIDE * 4, n * BSTRIDE * 4);
    }
    s.tiles[t.i] = t; resident.add(t);
    return t;
  }

  const cand = [];
  function gather(cam, R) {
    cand.length = 0;
    const cx = cam[0], cy = cam[1], cz = cam[2];
    for (let si = 0; si < surfaces.length; si++) {
      const s = surfaces[si], mn = s.min, mx = s.max;
      const dx = Math.max(mn[0] - cx, 0, cx - mx[0]), dy = Math.max(mn[1] - cy, 0, cy - mx[1]), dz = Math.max(mn[2] - cz, 0, cz - mx[2]);
      if (dx * dx + dy * dy + dz * dz > R * R) continue;
      toLocal(s, cx, cy, cz, loc);
      const h = loc[2];
      if (h < -1.0 || h > R) continue;
      const rr = Math.sqrt(Math.max(0, R * R - Math.max(h, 0) ** 2));
      const j0 = Math.max(0, Math.floor((loc[1] - rr - s.v0) / s.th)), j1 = Math.min(s.nv - 1, Math.floor((loc[1] + rr - s.v0) / s.th));
      if (j1 < j0) continue;
      let i0 = 0, i1 = s.nu - 1;
      if (!s.round) { i0 = Math.max(0, Math.floor((loc[0] - rr - s.u0) / s.tw)); i1 = Math.min(s.nu - 1, Math.floor((loc[0] + rr - s.u0) / s.tw)); }
      const tr = Math.hypot(s.tw, s.th) / 2;
      for (let j = j0; j <= j1; j++) {
        const v = s.v0 + (j + 0.5) * s.th;
        for (let i = i0; i <= i1; i++) {
          toWorld(s, s.u0 + (i + 0.5) * s.tw, v, 0, tmp);
          const ex = cx - tmp[0], ey = cy - tmp[1], ez = cz - tmp[2];
          const d = Math.sqrt(ex * ex + ey * ey + ez * ez) - tr;
          if (d > R) continue;
          if (s.round) { const nx = tmp[0] - s.c[0], nz = tmp[2] - s.c[1]; if ((nx * ex + nz * ez) / s.R < -tr - 1.0) continue; }
          cand.push({ s, i, j, d });
        }
      }
    }
  }

  function refresh(cam, budgetMs) {
    const tA = performance.now();
    stamp++;
    gather(cam, state.range + 1.5);
    cand.sort((a, b) => a.d - b.d);
    for (const F of famList) F.n = 0;
    // mark resident first so they are not evicted mid-pass
    for (const c of cand) { const t = c.s.tiles[c.j * c.s.nu + c.i]; if (t) t.stamp = stamp; }
    let blocks = 0, clusters = 0, limit = state.range; pending = false;
    const U = ctx.scene.instances.u32;
    for (const c of cand) {
      const s = c.s, F = fams[s.st.fam];
      let t = s.tiles[c.j * s.nu + c.i];
      if (!t) {
        if (budgetMs !== Infinity && c.d > 6 && performance.now() - tA > budgetMs) { pending = true; continue; }
        t = makeTile(s, c.i, c.j);
        if (!t) { limit = Math.min(limit, Math.max(6, c.d)); break; }
      }
      if (F.n + t.cl.length > F.cap) { limit = Math.min(limit, Math.max(6, c.d)); break; }
      const A = F.batch.data; let o = F.batch.dataOffset + F.n * 24;
      for (const cl of t.cl) {
        A[o] = cl.r; A[o + 3] = cl.x; A[o + 5] = cl.r; A[o + 7] = cl.y; A[o + 10] = cl.r; A[o + 11] = cl.z;
        A[o + 16] = cl.slot * K; A[o + 17] = s.index; A[o + 18] = cl.n; A[o + 19] = cl.r;
        U[o + 21] = s.st.matId;
        o += 24;
      }
      F.n += t.cl.length; blocks += t.n; clusters += t.cl.length;
    }
    for (const F of famList) { F.batch.setCount(F.n); if (F.n) F.batch.markDirty(0, F.n); }
    effRange = limit;
    Object.assign(api.stats, { clusters, blocks, tiles: cand.length, resident: resident.size, genMs: +(performance.now() - tA).toFixed(2), effRange });
  }
  api.refresh = () => { api._dirty = true; };

  let shown = true;
  api.update = (dt, c) => {
    if (!ready) return;
    const cam = (c || ctx).camera.position;
    rebind(api.shader);
    if (!state.enabled || state.strength <= 0) {
      if (shown || api._dirty) { for (const F of famList) { F.batch.setCount(0); F.n = 0; } shown = false; api._dirty = false; api.stats.blocks = api.stats.clusters = 0; writeHdr(cam); }
      return;
    }
    const mv = Math.hypot(cam[0] - last[0], cam[1] - last[1], cam[2] - last[2]);
    if (!shown || api._dirty || pending || mv > 0.75) {
      const all = ctx.isCapture || mv > 8 || !shown || api._dirty;
      refresh(cam, all ? Infinity : 1.0);
      last[0] = cam[0]; last[1] = cam[1]; last[2] = cam[2];
      shown = true; api._dirty = false;
      writeHdr(cam);
    } else if (api.stats.clusters && (cam[0] !== lastHdr[0] || cam[1] !== lastHdr[1] || cam[2] !== lastHdr[2])) writeHdr(cam);
  };
  api.start = () => { api._dirty = true; };
  api.kill = () => { dead = true; ready = false; for (const F of famList) F.batch?.remove(); };
  return api;
}
