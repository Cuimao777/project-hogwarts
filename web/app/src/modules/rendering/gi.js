// Many-light handling and a dynamic irradiance volume.
// 1. Hierarchical light LOD: in dense regions each small light keeps only its near field; the far field of all
//    lights in a cell is merged into one aggregate light. Both go through the engine clusters, so every shader benefits.
// 2. A camera-centred irradiance volume gathers bounce light from all local lights and from sunlit surfaces.
import { groups, all } from './common.js';
import { clamp } from './util.js';

export const GILIB_WGSL = /* wgsl */`
fn rxVolUVW(p: vec3f) -> vec3f { let G = rxP(RX_GI2); return (p - G.xyz) * G.w / rxP(RX_GI3).xyz; }
fn rxVolFade(u: vec3f) -> f32 { let e = min(u, 1.0 - u); return saturate1(min(e.x, min(e.y, e.z)) * 10.0); }
// rgb = bounce irradiance, a = unused
fn rxLightVol(p: vec3f) -> vec4f {
  let k = rxP(RX_GI3).w;
  if (k <= 0.0) { return vec4f(0.0); }
  let u = rxVolUVW(p); let f = rxVolFade(u);
  if (f <= 0.0) { return vec4f(0.0); }
  return textureSampleLevel(rxVolB, linearClamp, u, 0.0) * (f * k);
}
fn rxLightVolN(p: vec3f, n: vec3f) -> vec3f {
  let k = rxP(RX_GI3).w;
  if (k <= 0.0) { return vec3f(0.0); }
  let cell = 1.0 / rxP(RX_GI2).w;
  let u = rxVolUVW(p + n * cell * 0.6); let f = rxVolFade(u);
  if (f <= 0.0) { return vec3f(0.0); }
  let c = textureSampleLevel(rxVolB, linearClamp, u, 0.0).rgb;
  let d = textureSampleLevel(gTex3D, linearClamp, u, 0.0);
  let I2 = rxP(RX_IN2).x;
  var w = max(1.0 + dot(n, d.xyz) * 0.9, 0.1);
  if (I2 > 0.0) {
    // indoors the bounce keeps more of the direction it came from, with a bias from above
    let dl = length(d.xyz);
    let dn = normalize(d.xyz / max(dl, 1e-3) * (0.4 + dl) + vec3f(0.0, 0.35, 0.0));
    let s = saturate1(dot(n, dn) * 0.75 + 0.3);
    w = mix(w, 0.12 + 1.75 * s * s * (1.4 - 0.4 * s), I2 * (0.55 + 0.45 * saturate1(dl * 2.0)));
  }
  return c * w * f * k;
}
`;

const VX = 48, VY = 24, VZ = 48, VCELL = 2;   // 96 x 48 x 96 m
const AX = 16, AY = 8, AZ = 16, ACELL = 6;    // aggregate grid
const NA = AX * AY * AZ;

// Splat lights into coarse aggregate cells (fixed point atomics).
const K_SPLAT = /* wgsl */`
@group(1) @binding(0) var<storage, read_write> acc: array<atomic<u32>>;
@group(1) @binding(1) var<uniform> GU: array<vec4f, 4>;
@compute @workgroup_size(64) fn main(@builtin(global_invocation_id) id: vec3u) {
  if (id.x >= world.counts.x) { return; }
  let l = lights[id.x];
  let G = rxP(RX_GI2);
  let c = (l.posRadius.xyz - G.xyz) / ${ACELL}.0;
  if (any(c < vec3f(0.0)) || c.x >= ${AX}.0 || c.y >= ${AY}.0 || c.z >= ${AZ}.0) { return; }
  if (l.dir.w < -2.5 && l.dir.w > -3.5) { return; } // near halves are represented by their aggregate
  let i = vec3u(c); let o = ((i.z * ${AY}u + i.y) * ${AX}u + i.x) * 8u;
  let reach = saturate1(l.posRadius.w / 12.0);
  let e = min(l.color.rgb * reach * reach * select(1.0, 0.4, l.dir.w > -1.5), vec3f(4000.0));
  let w = dot(e, vec3f(0.3, 0.5, 0.2));
  if (w <= 1e-4) { return; }
  let f = fract(c);
  let S = 64.0;
  atomicAdd(&acc[o], u32(e.r * S)); atomicAdd(&acc[o + 1u], u32(e.g * S)); atomicAdd(&acc[o + 2u], u32(e.b * S));
  let wq = min(w, 2000.0) * 16.0;
  atomicAdd(&acc[o + 3u], u32(wq));
  atomicAdd(&acc[o + 4u], u32(f.x * wq)); atomicAdd(&acc[o + 5u], u32(f.y * wq)); atomicAdd(&acc[o + 6u], u32(f.z * wq));
}`;

// Inject sunlit bounce: for each aggregate cell find where sunlight lands (floor of the room / terrain) .
const K_RESOLVE = /* wgsl */`
@group(1) @binding(0) var<storage, read_write> acc: array<u32>;
@group(1) @binding(1) var<storage, read_write> agg: array<vec4f>;
@group(1) @binding(2) var<uniform> GU: array<vec4f, 4>;
fn gShadow(p: vec3f) -> f32 {
  if (world.shadowParams.w < 0.5) { return 0.0; }
  let n = i32(world.shadowParams.y);
  for (var i = 0; i < n; i++) {
    let q = (world.shadowMats[i] * vec4f(p, 1.0)).xyz;
    if (all(abs(q.xy) < vec2f(0.98)) && q.z > 0.0 && q.z < 1.0) {
      return textureSampleCompareLevel(shadowMap, shadowSampler, vec2f(q.x * 0.5 + 0.5, 0.5 - q.y * 0.5), i, q.z - 0.0005);
    }
  }
  return 0.0;
}
@compute @workgroup_size(4, 4, 4) fn main(@builtin(global_invocation_id) id: vec3u) {
  let i = (id.z * ${AY}u + id.y) * ${AX}u + id.x; let o = i * 8u;
  let base = rxP(RX_GI2).xyz + vec3f(id) * ${ACELL}.0;
  let e = vec3f(f32(acc[o]), f32(acc[o + 1u]), f32(acc[o + 2u])) / 64.0;
  let w = f32(acc[o + 3u]);
  var f = vec3f(0.5);
  if (w > 0.0) { f = clamp(vec3f(f32(acc[o + 4u]), f32(acc[o + 5u]), f32(acc[o + 6u])) / w, vec3f(0.0), vec3f(1.0)); }
  for (var k = 0u; k < 8u; k++) { acc[o + k] = 0u; }
  let c = base + ${ACELL / 2}.0;
  var pos = base + f * ${ACELL}.0;
  var room = rxRoomAt(select(c, pos, w > 0.0), 0.3);
  var E = e * GU[0].x;
  // sun bounce off floors inside rooms
  let sun = world.lightColor.rgb * GU[0].y;
  if (room != 0u && dot(sun, vec3f(1.0)) > 1e-3 && rxRoomEnclosed(room) > 0.5) {
    let r0 = rxRoom(room, 0u);
    if (r0.y > base.y - ${ACELL}.0 && r0.y < base.y + ${ACELL}.0) {
      var s = 0.0; var sp = vec3f(0.0);
      for (var k = 0; k < 9; k++) {
        let q = vec3f(base.x + (f32(k % 3) + 0.5) * 2.0, r0.y + 0.4, base.z + (f32(k / 3) + 0.5) * 2.0);
        if (rxRoomSDF(room, q) < 0.0) { let v = gShadow(q); s += v; sp += q * v; }
      }
      if (s > 0.0) {
        // flux landing on the lit floor area, re-emitted as an equivalent point intensity
        let area = s / 9.0 * ${ACELL * ACELL}.0;
        let b = sun * max(world.lightDir.y, 0.1) * area * 0.3 / (2.0 * PI) * vec3f(1.0, 0.85, 0.7);
        let wb = dot(b, vec3f(0.33)); let we = dot(E, vec3f(0.33));
        pos = mix(pos, sp / s + vec3f(0, 1.0, 0), wb / max(wb + we, 1e-5));
        E += b;
      }
    }
  }
  agg[i * 2u] = vec4f(pos, f32(room));
  agg[i * 2u + 1u] = vec4f(E, 0.0);
}`;

const K_GATHER = /* wgsl */`
@group(1) @binding(0) var<storage, read> agg: array<vec4f>;
@group(1) @binding(1) var outC: texture_storage_3d<rgba16float, write>;
@group(1) @binding(2) var outD: texture_storage_3d<rgba16float, write>;
@group(1) @binding(3) var<uniform> GU: array<vec4f, 4>;
@compute @workgroup_size(4, 4, 4) fn main(@builtin(global_invocation_id) id: vec3u) {
  let p = rxP(RX_GI2).xyz + (vec3f(id) + 0.5) * ${VCELL}.0;
  let room = rxRoomAt(p, 1.0);
  let ac = vec3i(id) / ${ACELL / VCELL};
  var E = vec3f(0.0); var D = vec3f(0.0); var W = 0.0;
  let tight = select(0.0, GU[0].w, room != 0u);
  let R = mix(15.0, 10.0, tight); let soft = mix(12.0, 5.0, tight);
  for (var z = -2; z <= 2; z++) { for (var y = -2; y <= 2; y++) { for (var x = -2; x <= 2; x++) {
    let c = ac + vec3i(x, y, z);
    if (any(c < vec3i(0)) || c.x >= ${AX} || c.y >= ${AY} || c.z >= ${AZ}) { continue; }
    let i = u32((c.z * ${AY} + c.y) * ${AX} + c.x);
    let e = agg[i * 2u + 1u].rgb;
    if (e.r + e.g + e.b <= 1e-5) { continue; }
    let a = agg[i * 2u];
    let v = a.xyz - p; let d2 = dot(v, v);
    if (d2 > R * R) { continue; }
    let x2 = d2 / (R * R); let win = (1.0 - x2) * (1.0 - x2);
    let k = win / (d2 + soft) * rxLeak(u32(a.w), room);
    let l = e * k; let lw = dot(l, vec3f(0.3, 0.5, 0.2));
    E += l; D += v * inverseSqrt(max(d2, 0.01)) * lw; W += lw;
  } } }
  // irradiance arriving at a surface, in the same units as ambientDiffuse (radiance-like, /pi applied)
  E = E / PI;
  let m = max(E.r, max(E.g, E.b));
  E /= 1.0 + m * GU[0].z;
  textureStore(outC, id, vec4f(E, 1.0));
  textureStore(outD, id, vec4f(D / max(W, 1e-6), 1.0));
}`;

// ---------------- CPU light LOD ----------------
export function createLightLOD() {
  const HB = 4096, MAXA = 1024;
  const head = new Int32Array(HB), cellOf = new Int32Array(16384);
  const A = new Float32Array(MAXA * 12); // x y z w r g b radius count group vol key
  const keys = new Float64Array(MAXA), next = new Int32Array(MAXA);
  const tmp = new Float32Array(16384 * 16);
  const lod = { enabled: true, threshold: 160, target: 12, active: false, aggregates: 0, cell: 6 };

  lod.filter = (d, n, cam) => {
    lod.active = false; lod.aggregates = 0;
    if (!lod.enabled || n < lod.threshold) return n;
    // estimate overlap: sum of (r^3) of candidate lights near the camera
    // cell size follows the typical radius so only a handful of aggregates overlap any point
    let rs = 0, rc = 0;
    for (let i = 0; i < n; i += Math.max(1, n >> 6)) { const r = d[i * 16 + 3]; if (r <= 30) { rs += r; rc++; } }
    const C = (lod.cell = clamp(Math.round(((rc ? rs / rc : 8) * 0.75) / 2) * 2, 4, 16));
    head.fill(-1); let na = 0;
    for (let i = 0; i < n; i++) {
      const o = i * 16; cellOf[i] = -1;
      const r = d[o + 3], I = d[o + 4] + d[o + 5] + d[o + 6];
      if (d[o + 11] > -1.5 || r > 30 || I > 150 || d[o + 7] > 2) continue;
      const cx = Math.floor(d[o] / C), cy = Math.floor(d[o + 1] / C), cz = Math.floor(d[o + 2] / C), g = d[o + 13];
      const key = (((cx + 4096) * 8192 + (cz + 4096)) * 1024 + (cy + 512)) * 1 + 0;
      const h = (Math.imul(cx, 73856093) ^ Math.imul(cy, 19349663) ^ Math.imul(cz, 83492791) ^ Math.imul(g, 2654435761)) & (HB - 1);
      let a = head[h];
      while (a >= 0 && (keys[a] !== key || A[a * 12 + 9] !== g)) a = next[a];
      if (a < 0) {
        if (na >= MAXA) continue;
        a = na++; keys[a] = key; next[a] = head[h]; head[h] = a; A.fill(0, a * 12, a * 12 + 12); A[a * 12 + 9] = g;
      }
      const q = a * 12, w = I + 1e-4;
      A[q] += d[o] * w; A[q + 1] += d[o + 1] * w; A[q + 2] += d[o + 2] * w; A[q + 3] += w;
      A[q + 4] += d[o + 4]; A[q + 5] += d[o + 5]; A[q + 6] += d[o + 6]; A[q + 7] += r * w; A[q + 8]++; A[q + 10] += d[o + 14] * w; A[q + 11] += d[o + 7] * w;
      cellOf[i] = a;
    }
    // decide per cell
    let any = false;
    for (let a = 0; a < na; a++) {
      const q = a * 12, w = A[q + 3], cnt = A[q + 8];
      A[q] /= w; A[q + 1] /= w; A[q + 2] /= w; A[q + 7] /= w; A[q + 10] /= w; A[q + 11] /= w;
      const R = A[q + 7];
      // expected overlapping lights ~ density * sphere volume (lights usually fill a slab, so use area-ish scaling)
      const overlap = cnt * Math.min(12, (4.19 * R * R * R) / (C * C * C)) * 0.5;
      const dc = Math.hypot(A[q] - cam[0], A[q + 1] - cam[1], A[q + 2] - cam[2]);
      if (cnt < 4 || overlap < lod.target * 1.5) { A[q + 3] = -1; continue; }
      let rn = R * Math.cbrt(lod.target / overlap);
      rn = Math.max(rn, Math.min(R, 2.0));
      // far from the camera the aggregate alone is enough
      const far = Math.min(1, Math.max(0, (dc - 30) / 25));
      rn *= 1 - far;
      if (rn >= R * 0.9) { A[q + 3] = -1; continue; }
      A[q + 3] = rn < 0.75 ? 0 : rn; any = true;
    }
    if (!any) return n;
    let m = 0;
    const put = (o) => { const b = m++ * 16; for (let k = 0; k < 16; k++) tmp[b + k] = d[o + k]; };
    // priority: untouched lights and aggregates first
    for (let i = 0; i < n; i++) { const a = cellOf[i]; if (a < 0 || A[a * 12 + 3] < 0) put(i * 16); }
    for (let a = 0; a < na && m < 16384; a++) {
      const q = a * 12; if (A[q + 3] < 0) continue;
      const o = m++ * 16;
      tmp[o] = A[q]; tmp[o + 1] = A[q + 1]; tmp[o + 2] = A[q + 2]; tmp[o + 3] = A[q + 7];
      tmp[o + 4] = A[q + 4]; tmp[o + 5] = A[q + 5]; tmp[o + 6] = A[q + 6]; tmp[o + 7] = Math.max(A[q + 11], C * 0.4);
      tmp[o + 8] = A[q + 3]; tmp[o + 9] = 0; tmp[o + 10] = 0; tmp[o + 11] = -4;
      tmp[o + 12] = -1; tmp[o + 13] = A[q + 9]; tmp[o + 14] = A[q + 10]; tmp[o + 15] = 0.4;
      lod.aggregates++;
    }
    lod.priority = m;
    for (let i = 0; i < n && m < 16384; i++) {
      const a = cellOf[i]; if (a < 0) continue;
      const rn = A[a * 12 + 3]; if (rn <= 0) continue;
      const o = m * 16; put(i * 16);
      tmp[o + 8] = tmp[o + 3]; tmp[o + 3] = Math.min(rn, tmp[o + 3]); tmp[o + 11] = -3;
    }
    d.set(tmp.subarray(0, m * 16));
    lod.active = true;
    return m;
  };
  return lod;
}

export async function createGI(kit, params, lib) {
  const { r, gpu } = kit;
  const o = { lib };
  const [kS, kR, kG] = await Promise.all([
    kit.kernel('gi.splat', K_SPLAT, ['B', 'u'], o),
    kit.kernel('gi.resolve', K_RESOLVE, ['B', 'B', 'u'], o),
    kit.kernel('gi.gather', K_GATHER, ['b', 'W:rgba16float', 'W:rgba16float', 'u'], o),
  ]);
  if (!all(kS, kR, kG)) return null;
  const acc = gpu.createBuffer({ label: 'giAcc', size: NA * 32, usage: GPUBufferUsage.STORAGE, tag: 'rendering' });
  const agg = gpu.createBuffer({ label: 'giAgg', size: NA * 32, usage: GPUBufferUsage.STORAGE, tag: 'rendering' });
  const vc = kit.tex('giC', VX, VY, 'rgba16float', { d: VZ }), vd = kit.tex('giD', VX, VY, 'rgba16float', { d: VZ });
  const U = kit.ubo('giU', 16);
  const gS = kS.bind(acc, U.buf), gR = kR.bind(acc, agg, U.buf), gG = kG.bind(agg, vc.view, vd.view, U.buf);
  r.setExtResource('rxVolB', vc.view); r.setGlobalResource('gTex3D', vd);
  let last = '', tick = 0, run = false, idle = 0;
  const api = {
    strength: 1, lightGain: 0.5, sunGain: 1.0, tight: 0,
    prepare(cam, nLights, force, indoorish) {
      const on = api.strength > 0 && (nLights > 0 || indoorish);
      if (!on) { if (idle++ > 2) { params.set('GI3', VX, VY, VZ, 0); run = false; return; } } else idle = 0;
      const f = cam.forward;
      const c = [cam.position[0] + f[0] * 24, cam.position[1] + 6, cam.position[2] + f[2] * 24];
      const org = [Math.round(c[0] / ACELL) * ACELL - (VX * VCELL) / 2, Math.round(c[1] / ACELL) * ACELL - (VY * VCELL) / 2, Math.round(c[2] / ACELL) * ACELL - (VZ * VCELL) / 2];
      const key = org.join();
      run = force || key !== last || tick++ % 3 === 0;
      if (run) last = key;
      params.set('GI2', ...org, 1 / VCELL);
      params.set('GI3', VX, VY, VZ, api.strength);
      U.data.set([api.lightGain, api.sunGain, 1.5, api.tight]); U.upload();
      api.n = nLights;
    },
    run(enc, view) {
      if (!run) return;
      const g0 = r.extBindGroup(view, ['rxVolB', 'gTex3D', 'rxViewA', 'rxViewB', 'gTex0', 'rxViewVol']);
      const p = gpu.beginComputePass(enc, 'rx.gi');
      if (api.n) kS.run(p, gS, groups(api.n, 64), 1, 1, g0);
      kR.run(p, gR, AX / 4, AY / 4, AZ / 4, g0);
      kG.run(p, gG, VX / 4, VY / 4, VZ / 4, g0);
      p.end();
    },
  };
  return api;
}
