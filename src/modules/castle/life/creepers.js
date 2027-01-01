// Ivy and Virginia creeper: grown on the CPU, drawn as instanced foliage tiles, curtain segments and stem chunks.
import { clamp, rawGeo, regMat, hash, noise2 } from './util.js';
import { bakeIvy } from './leafAtlas.js';
import { masonryLift } from './probe.js';
import { prepSite, sitePos, siteNormal, sampleGrid } from './ivyGrow.js';
import { growAll } from './ivyCache.js';
import { IVY_CODE, IVY_VERT, IVY_SURF, IVY_ALPHA, TILE, LODS, CLUMPS, E_MAT, E_LEAF, E_CARD, E_STEM, E_SLEAF, E_SCARD, E_SSTEM, E_TWIG, CHUNK, TWIGS, SEG, SUBS } from './leafShader.js';

const STEM_D = 110;

// cut = coverage trimmed from the edge, ao, relief = how far the mat stands off the wall
function matGrid(g, n, cut, ao, relief, lod) {
  g.user(0, E_MAT + 8 * lod);
  const b = g.nv, H = TILE / 2;
  for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) g.vraw(-H + (i / n) * TILE, -H + (j / n) * TILE, 0, cut, ao, relief, 0, 0);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = b + j * (n + 1) + i; g.qi(a, a + 1, a + n + 2, a + n + 1); }
}
function leaf(g, p, a) {
  const b = g.nv;
  for (const qy of [-1, 1]) for (const qx of [-1, 0, 1]) g.vraw(p[0], p[1], p[2], a, 0.5, 0.5, qx, qy);
  g.qi(b, b + 1, b + 4, b + 3); g.qi(b + 1, b + 2, b + 5, b + 4);
}
function card(g, p, a) {
  const b = g.nv;
  for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) g.vraw(p[0], p[1], p[2], a, 0.5, 0.5, x, y);
  g.qi(b, b + 1, b + 2, b + 3);
}
function tileMesh(mat, lod) {
  const g = rawGeo(mat, 4096), NC = CLUMPS * CLUMPS, K = 20, tag = 8 * lod;
  if (lod === 0) {
    // outer leaves first for early depth rejection
    for (let k = K - 1; k >= 0; k--) for (let c = 0; c < NC; c++) { g.user(c * K + k, E_LEAF + tag); leaf(g, [c, k / (K - 1), 0], 1); }
    matGrid(g, 2, 0.3, 0.5, 0.1, lod);
  } else if (lod === 1) {
    // a thinned, enlarged subset of the same leaves over a continuous mat
    for (let k = K - 1; k >= 2; k -= 2) for (let c = 0; c < NC; c++) { g.user(c * K + k, E_LEAF + tag); card(g, [c, k / (K - 1), 0], 1.3); }
    matGrid(g, 2, 0.12, 0.7, 0.35, lod);
  } else if (lod === 2) {
    for (let c = 0; c < NC; c++) if ((c + (c >> 2)) % 2 === 0) { g.user(c, E_CARD + tag); card(g, [c, 0, 0], 1.15); }
    matGrid(g, 3, 0.04, 0.9, 0.8, lod);
  } else matGrid(g, 2, 0.0, 0.95, 0.8, lod);
  return g.build();
}
function ribbon(g, k, type, part, rows, a = 1, yaw = 0) {
  g.user(k, type);
  const b = g.nv;
  for (let r = 0; r <= rows; r++) for (const x of [-1, 1]) g.vraw(k, r / rows, part, a, yaw, 0.5, x, 0);
  for (let r = 0; r < rows; r++) { const i = b + r * 2; g.qi(i, i + 2, i + 3, i + 1); }
}
function curtainMesh(mat, lod) {
  const g = rawGeo(mat, 2048);
  if (lod === 0) {
    for (let k = 0; k < SUBS; k++) {
      const K = 44;
      for (let i = 0; i < K; i++) { g.user(k * K + i, E_SLEAF); leaf(g, [k, i, K], 1); }
      ribbon(g, k, E_SSTEM, 0, 6);
    }
  } else if (lod === 1) {
    for (const part of [0, 1]) { ribbon(g, 0, E_SCARD, part, 3, 0.9, 0); ribbon(g, 1, E_SCARD, part, 3, 0.7, 0.9); }
  } else for (const part of [0, 1]) ribbon(g, 0, E_SCARD, part, 1, 1.0, 0);
  return g.build();
}
function stemMesh(mat, lod, twigs) {
  const g = rawGeo(mat, 128);
  const ring = lod === 0 ? [-1.9, -0.95, 0, 0.95, 1.9] : [-1.6, 0, 1.6];
  const rows = lod === 0 ? [0, 1, 2, 3, 4, 5, 6, 7] : [0, 2, 4, 7];
  for (const i of rows) { g.user(i, E_STEM); for (const a of ring) g.vraw(0, 0, 0, 0, 0, 1, Math.sin(a), Math.cos(a)); }
  const m = ring.length;
  for (let r = 0; r < rows.length - 1; r++) for (let s = 0; s < m - 1; s++) { const a = r * m + s; g.qi(a, a + 1, a + m + 1, a + m); }
  if (twigs) for (let i = 0; i < TWIGS; i++) { g.user(i, E_TWIG); card(g, [0, 0, 0], 1); }
  return g.build();
}

function fill(batch, list) {
  const F = batch.data; let o = batch.dataOffset;
  for (const t of list) {
    const c = Math.cos(t.yaw), s = Math.sin(t.yaw);
    F[o] = c; F[o + 2] = s; F[o + 3] = t.p[0]; F[o + 7] = t.p[1]; F[o + 8] = -s; F[o + 10] = c; F[o + 11] = t.p[2];
    F[o + 16] = t.params[0]; F[o + 17] = t.params[1]; F[o + 18] = t.params[2]; F[o + 19] = t.params[3];
    o += 24;
  }
  batch.markDirty(0, list.length);
  return batch;
}

export async function createIvy(C, ctx) {
  const out = { sites: 0, creeper: 0, tiles: 0, area: 0, stems: 0, curtains: 0, batches: [], tris: [], setVisible() {} };
  const seen = new Set();
  const sites = (Array.isArray(C.ivy) ? C.ivy : []).map(prepSite).filter((s) => {
    if (!s) return false;
    const key = [s.o[0], s.o[1], s.o[2], s.w, s.h, s.n[0], s.n[1]].map((v) => v.toFixed(1)).join() + s.hang;
    if (seen.has(key)) return false; seen.add(key); return true;
  });
  if (!sites.length) return out;
  const bakeP = bakeIvy(ctx.gpu);

  let total = 0; for (const s of sites) total += s.w * s.h;
  const cell = clamp(Math.sqrt(total / 600000), 0.2, 0.8);
  await growAll(ctx, sites, cell);
  const live = sites.filter((s) => s.area > 0.2);
  const lifts = await masonryLift(C, live).catch(() => []);
  const atlas = await bakeP;
  if (!live.length) return out;

  // ---- pack coverage masks ----
  const PAD = 2;
  let texels = 0, widest = 0;
  for (const s of live) { texels += (s.gw + PAD * 2) * (s.gh + PAD * 2); widest = Math.max(widest, s.gw + PAD * 2); }
  let AW = 256; while ((AW * AW < texels * 1.3 || AW < widest) && AW < 8192) AW *= 2;
  let x = 0, y = 0, rowH = 0;
  for (const s of [...live].sort((a, b) => b.gh - a.gh)) {
    const w = s.gw + PAD * 2, h = s.gh + PAD * 2;
    if (x + w > AW) { x = 0; y += rowH; rowH = 0; }
    s.ax = x + PAD; s.ay = y + PAD; x += w; rowH = Math.max(rowH, h);
  }
  const AH = Math.max(4, y + rowH), img = new Uint8Array(AW * AH * 4);
  for (const s of live) for (let j = -PAD; j < s.gh + PAD; j++) {
    const sj = clamp(j, 0, s.gh - 1);
    for (let i = -PAD; i < s.gw + PAD; i++) {
      const si = s.wrap ? ((i % s.gw) + s.gw) % s.gw : clamp(i, 0, s.gw - 1), a = (sj * s.gw + si) * 4, b = ((s.ay + j) * AW + s.ax + i) * 4;
      img[b] = s.data[a]; img[b + 1] = s.data[a + 1]; img[b + 2] = s.data[a + 2]; img[b + 3] = s.data[a + 3];
    }
  }

  // ---- tables and instances ----
  const D = new Array(live.length * 16).fill(0);
  const tiles = [], chunks = [], curtains = [];
  let anyTwigs = false;
  live.forEach((s, si) => {
    const hdr = [s.ax / AW, s.ay / AH, 1 / (s.cu * AW), 1 / (s.cv * AH), s.w, s.h, s.radius, (s.creeper ? 1 : 0) + (s.hang ? 2 : 0) + (s.wrap ? 4 : 0), (s.seed % 10007) / 10007, lifts[si] || 0];
    const lift = lifts[si] || 0; // clears near-field masonry relief
    hdr.forEach((v, i) => { D[si * 16 + i] = v; });
    out.area += s.area; if (s.creeper) out.creeper++;
    const yawAt = (u) => { const n = siteNormal(s, u); return Math.atan2(n[0], n[1]); };

    if (s.hang) for (const b of s.strands) {
      const first = D.length / 4, vary = clamp(0.5 + 0.9 * noise2(b.u * 0.35, (s.h - 0.8) * 0.35, (s.seed & 0xffff) + 91), 0.1, 0.9);
      D.push(0, b.len, b.d, b.s, b.top, b.bush, vary, b.u);
      for (let k = 0; k < SUBS; k++) { const q = b.subs[k]; if (q) D.push(q.dx, q.len, Math.max(0.04, q.d), q.s); else D.push(0, 0, 0, 0); }
      for (let d = 0; d < b.len - 0.05; d += SEG) curtains.push({ p: sitePos(s, b.u, s.h - d), yaw: yawAt(b.u), params: [si, first, d, b.s] });
    }

    const nu = Math.max(1, Math.ceil(s.w / TILE - 0.01)), nv = Math.max(1, Math.ceil(s.h / TILE - 0.01));
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      // hanging crowns hang their tile rows from the top edge
      const uc = (i + 0.5) * TILE, vc = s.hang ? s.h - (j + 0.5) * TILE + 0.01 : (j + 0.5) * TILE;
      let any = false;
      const i0 = Math.max(0, Math.floor((uc - 1.2) / s.cu)), i1 = Math.min(s.gw - 1, Math.ceil((uc + 1.2) / s.cu)), j0 = Math.max(0, Math.floor((vc - 1.2) / s.cv)), j1 = Math.min(s.gh - 1, Math.ceil((vc + 1.2) / s.cv));
      for (let b = j0; b <= j1 && !any; b++) for (let a = i0; a <= i1; a++) if (s.cov[b * s.gw + a] > 0.05) { any = true; break; }
      if (any) tiles.push({ p: sitePos(s, uc, vc), yaw: yawAt(uc), params: [si, uc, vc, hash(si, i, j)] });
    }
    for (const st of s.stems) {
      if (!s.creeper && (st.depth > 2 || st.r0 < 0.009)) continue;
      const src = st.pts, pts = [], skip = st.depth === 0 ? 1 : 2;
      for (let i = 0; i < src.length - 1; i += skip) pts.push(src[i]);
      pts.push(src[src.length - 1]);
      const r0 = Math.max(st.r0, 0.008), r1 = Math.min(r0, Math.max(st.r1, 0.005));
      const maxD = r0 > 0.03 ? STEM_D : r0 > 0.016 ? STEM_D * 0.65 : STEM_D * (s.creeper ? 0.5 : 0.35);
      for (let i0 = 0; i0 < pts.length - 1; i0 += CHUNK - 1) {
        const seg = pts.slice(i0, i0 + CHUNK), first = D.length / 4, c = [0, 0, 0];
        seg.forEach(([u, v], k) => {
          const t = (i0 + k) / (pts.length - 1), r = r0 + (r1 - r0) * Math.pow(t, 0.8);
          const p = sitePos(s, u, v, r * 0.5 + 0.012 + lift * 0.8), n = siteNormal(s, u);
          D.push(p[0], p[1], p[2], r, n[0], 0, n[1], sampleGrid(s, s.thick, u, v));
          c[0] += p[0] / seg.length; c[1] += p[1] / seg.length; c[2] += p[2] / seg.length;
        });
        chunks.push({ p: c, yaw: 0, params: [first, seg.length, si, maxD] });
      }
    }
    for (let i = 0; i < s.twigs.length; i += TWIGS) {
      const grp = s.twigs.slice(i, i + TWIGS), first = D.length / 4, c = [0, 0, 0];
      anyTwigs = true;
      for (const tw of grp) {
        const p = sitePos(s, tw.u, tw.v, 0.02 + tw.s * 0.015 + lift), n = siteNormal(s, tw.u);
        D.push(p[0], p[1], p[2], tw.a, n[0], n[1], tw.size, tw.s);
        c[0] += p[0] / grp.length; c[1] += p[1] / grp.length; c[2] += p[2] / grp.length;
      }
      chunks.push({ p: c, yaw: 0, params: [first, -grp.length, si, 70] });
    }
  });

  const gpu = ctx.gpu;
  const maskTex = gpu.createTexture({ label: 'castle.life.ivyMask', size: [AW, AH], format: 'rgba8unorm', usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST });
  gpu.device.queue.writeTexture({ texture: maskTex }, img, { bytesPerRow: AW * 4 }, [AW, AH]);
  const buf = gpu.createBuffer({ label: 'castle.life.ivyData', data: new Float32Array(D), usage: GPUBufferUsage.STORAGE });
  const smp = gpu.device.createSampler({ magFilter: 'linear', minFilter: 'linear', mipmapFilter: 'linear', addressModeU: 'repeat', addressModeV: 'repeat' });
  const sh = await ctx.renderer.createShader({
    name: 'castle_life_ivy', code: IVY_CODE, vertex: IVY_VERT, surface: IVY_SURF, alpha: IVY_ALPHA,
    bindings: [{ type: 'textureArray', resource: atlas.A }, { type: 'textureArray', resource: atlas.B }, { type: 'texture', resource: maskTex.createView() }, { type: 'storage', resource: buf }, { type: 'sampler', resource: smp }, { type: 'textureArray', resource: atlas.R }],
  });
  if (sh.failed) return out;
  const mat = regMat(ctx, 'ivy', sh, { color: [0.03, 0.05, 0.02], roughness: 0.7, renderClass: 'cutout', doubleSided: true, foliage: true, alphaCutoff: 0.5, translucency: 0.3, snow: 0, wet: 0, params: [1, 0, 0, 0] });
  const add = (name, lods, list, o) => out.batches.push(fill(ctx.scene.addInstances(lods, { name: 'castle.life.' + name, material: mat, count: list.length, castShadow: true, shelter: false, ...o }), list));

  if (tiles.length) { const lods = LODS.map((distance, i) => ({ mesh: tileMesh(mat, i), distance })); out.tris = lods.map((l) => l.mesh.indices.length / 3); add('ivy', lods, tiles, { bounds: [0, 0, 0.2, 1.7], shadowDistance: 45 }); }
  if (curtains.length) add('ivyCurtain', [16, 70, 1200].map((distance, i) => ({ mesh: curtainMesh(mat, i), distance })), curtains, { bounds: [0, -SEG / 2, 0.2, 1.8], shadowDistance: 45 });
  if (chunks.length) add('ivyStems', [{ mesh: stemMesh(mat, 0, anyTwigs), distance: 22 }, { mesh: stemMesh(mat, 1, anyTwigs), distance: STEM_D }], chunks, { bounds: [0, 0, 0, 4], shadowDistance: 24 });

  Object.assign(out, { sites: live.length, tiles: tiles.length, stems: chunks.length, curtains: curtains.length, area: Math.round(out.area) });
  out.setVisible = (v) => { for (const b of out.batches) b.visible = v; };
  out.siteList = live.map((s) => ({ o: s.o, n: s.n, t: s.t, w: s.w, h: s.h, creeper: s.creeper, hang: s.hang, radius: s.radius, area: s.area }));
  return out;
}
