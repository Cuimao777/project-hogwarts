// CDLOD quadtree selection for the water surface. Patches are morphed in the vertex shader.
import { sphereInFrustum } from '../../engine/math.js';

export const PATCH = 32;
const LEAF = 8;            // metres; 0.25 m spacing
const LEVELS = 10;         // root 4096 m
const RANGE0 = 22;
export const MAX_PATCHES = 1024;

export function createGrid(ctx, field, harbour) {
  const { gpu } = ctx;
  const idx = new Uint16Array(PATCH * PATCH * 6);
  let k = 0;
  for (let j = 0; j < PATCH; j++) for (let i = 0; i < PATCH; i++) {
    const a = j * (PATCH + 1) + i, b = a + 1, c = a + PATCH + 1, d = c + 1;
    if ((i + j) & 1) { idx.set([a, c, b, b, c, d], k); } else { idx.set([a, c, d, a, d, b], k); }
    k += 6;
  }
  const ibuf = gpu.createBuffer({ label: 'water.gridIdx', data: idx, usage: GPUBufferUsage.INDEX });
  const inst = new Float32Array(MAX_PATCHES * 8);
  const vbuf = gpu.createBuffer({ label: 'water.gridInst', size: inst.byteLength, usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST });

  const root = LEAF << (LEVELS - 1);
  const ox = field.x0 + field.w / 2 - root / 2, oz = field.z0 + field.h / 2 - root / 2;

  // occupancy pyramid: does a node contain any water?
  let occ;
  function buildOcc() {
    occ = [];
    const n0 = 1 << (LEVELS - 1); // 512
    let cur = new Uint8Array(n0 * n0);
    const { nx, nz, bed, x0, z0, w, h } = field;
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      if (bed[j * nx + i] > 2.5) continue;
      const x = x0 + ((i + 0.5) / nx) * w, z = z0 + ((j + 0.5) / nz) * h;
      const ci = Math.floor((x - ox) / LEAF), cj = Math.floor((z - oz) / LEAF);
      for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const u = ci + a, v = cj + b; if (u >= 0 && v >= 0 && u < n0 && v < n0) cur[v * n0 + u] = 1; }
    }
    for (let x = harbour.bb[0]; x < harbour.bb[2]; x += 4) for (let z = harbour.bb[1]; z < harbour.bb[3]; z += 4) if (harbour.sdf(x, z) < 14) cur[Math.floor((z - oz) / LEAF) * n0 + Math.floor((x - ox) / LEAF)] = 1;
    occ.push(cur);
    for (let l = 1, n = n0 >> 1; l < LEVELS; l++, n >>= 1) {
      const nx2 = new Uint8Array(n * n), p = n * 2;
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const q = j * 2 * p + i * 2; nx2[j * n + i] = cur[q] | cur[q + 1] | cur[q + p] | cur[q + p + 1]; }
      occ.push(nx2); cur = nx2;
    }
  }
  buildOcc();

  const ranges = []; for (let l = 0; l < LEVELS; l++) ranges.push(RANGE0 * (1 << l));
  let count = 0, cam, planes, scale, minLevel, yExt, level;

  const distTo = (x, z, s) => {
    const dx = Math.max(x - cam[0], 0, cam[0] - x - s), dz = Math.max(z - cam[2], 0, cam[2] - z - s), dy = Math.max(Math.abs(cam[1] - level) - yExt, 0);
    return Math.hypot(dx, dy, dz);
  };
  const emit = (x, z, s, l, full) => {
    if (count >= MAX_PATCHES) return;
    if (!sphereInFrustum(planes, x + s / 2, level, z + s / 2, s * 0.75 + yExt)) return;
    const r1 = ranges[l] * scale, r0 = l > 0 ? ranges[l - 1] * scale : 0;
    const o = count++ * 8;
    inst[o] = x; inst[o + 1] = z; inst[o + 2] = s; inst[o + 3] = (LEAF << l) / PATCH;
    inst[o + 4] = r0 + (r1 - r0) * 0.62; inst[o + 5] = r0 + (r1 - r0) * 0.95; inst[o + 6] = l; inst[o + 7] = full ? 1 : 0.5;
  };
  function select(l, i, j) {
    const n = 1 << (LEVELS - 1 - l);
    if (!occ[l][j * n + i]) return true;
    const s = LEAF << l, x = ox + i * s, z = oz + j * s;
    const d = distTo(x, z, s);
    if (l < LEVELS - 1 && d > ranges[l] * scale) return false;
    if (!sphereInFrustum(planes, x + s / 2, level, z + s / 2, s * 0.75 + yExt)) return true;
    if (l <= minLevel || d > ranges[l - 1] * scale) { emit(x, z, s, l, true); return true; }
    for (let c = 0; c < 4; c++) {
      const ci = i * 2 + (c & 1), cj = j * 2 + (c >> 1);
      if (!select(l - 1, ci, cj)) emit(x + (c & 1) * s / 2, z + (c >> 1) * s / 2, s / 2, l, false);
    }
    return true;
  }
  return {
    ibuf, vbuf, indexCount: idx.length, rebuild: buildOcc,
    get count() { return count; },
    update(c, pl, lvl, { quality = 1, min = 0, amp = 1 } = {}) {
      cam = c; planes = pl; scale = quality; minLevel = min; yExt = amp + 0.5; level = lvl; count = 0;
      select(LEVELS - 1, 0, 0);
      if (count) gpu.write(vbuf, inst, 0, count * 32);
      return count;
    },
  };
}

export const GRID_LAYOUT = { arrayStride: 32, stepMode: 'instance', attributes: [{ shaderLocation: 0, offset: 0, format: 'float32x4' }, { shaderLocation: 1, offset: 16, format: 'float32x4' }] };

export const GRID_WGSL = /* wgsl */`
// returns world xz and the effective spacing
fn lkGridVertex(vi: u32, a: vec4f, b: vec4f, cam: vec3f, lvl: f32, yExt: f32) -> vec3f {
  let g = vec2f(f32(vi % ${PATCH + 1}u), f32(vi / ${PATCH + 1}u));
  // quarter patches reuse the full index grid clamped to half
  let gq = min(g, vec2f(${PATCH}.0 * b.w));
  var p = a.xy + gq * a.w;
  let dy = max(abs(cam.y - lvl) - yExt, 0.0);
  let d = length(vec3f(p.x - cam.x, dy, p.y - cam.z));
  let m = clamp((d - b.x) / (b.y - b.x), 0.0, 1.0);
  let fr = fract(gq * 0.5) * 2.0;
  p -= fr * a.w * m;
  return vec3f(p, a.w * (1.0 + m));
}`;
