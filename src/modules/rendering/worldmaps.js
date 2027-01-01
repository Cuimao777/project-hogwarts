// World-space lighting maps: far terrain height / shadow height / sky visibility, and a near
// height + sky-visibility map derived from the engine's top-down shelter map.
import { groups, all } from './common.js';

const N = 512;
const FAR = { x0: 64 - 6144, z0: -64 - 6144, size: 12288 };
const MID = { x0: 64 - 1536, z0: -64 - 1536, size: 3072 };

export const WORLDMAP_WGSL = /* wgsl */`
// r terrain height, g shadow height, b sky visibility, a smoothed (valley floor) height
fn rxTerrain(xz: vec2f) -> vec4f {
  let T = rxP(RX_TERR);
  if (T.w < 0.5) { return vec4f(0.0, -1000.0, 1.0, 0.0); }
  let M = rxP(RX_TERR2);
  let um = (xz - M.xy) * M.z;
  let e = min(min(um.x, um.y), min(1.0 - um.x, 1.0 - um.y));
  let uf = (xz - T.xy) * T.z;
  if (e > 0.06) { return textureSampleLevel(rxArr, linearClamp, um, 1, 0.0); }
  let f = textureSampleLevel(rxArr, linearClamp, uf, 0, 0.0);
  if (e <= 0.0) { return f; }
  return mix(f, textureSampleLevel(rxArr, linearClamp, um, 1, 0.0), e / 0.06);
}
fn rxTerrainFar(xz: vec2f) -> vec4f {
  let T = rxP(RX_TERR);
  if (T.w < 0.5) { return vec4f(0.0, -1000.0, 1.0, 0.0); }
  return textureSampleLevel(rxArr, linearClamp, (xz - T.xy) * T.z, 0, 0.0);
}
// Long-range terrain shadow from the baked shadow-height field.
fn rxFarShadow(p: vec3f) -> f32 {
  let k = rxP(RX_TERR2).w;
  if (k <= 0.0) { return 1.0; }
  let t = rxTerrain(p.xz);
  let soft = 6.0 + max(t.g - t.r, 0.0) * 0.08;
  let y = max(p.y, t.r) ;
  return mix(1.0, smoothstep(-soft, soft * 0.5, y - t.g + 4.0), k);
}
// Near map: r top height, g sky visibility at that height, b blurred height, a valid
fn rxNear(xz: vec2f) -> vec4f {
  let M = rxP(RX_NEAR);
  if (M.w < 0.5) { return vec4f(-1000.0, 1.0, -1000.0, 0.0); }
  let uv = (xz - M.xy) * M.z;
  let e = min(min(uv.x, uv.y), min(1.0 - uv.x, 1.0 - uv.y));
  if (e <= 0.0) { return vec4f(-1000.0, 1.0, -1000.0, 0.0); }
  var s = textureSampleLevel(gTexArray, linearClamp, uv, 0, 0.0);
  s.a = smoothstep(0.0, 0.08, e);
  return s;
}
// Height of the topmost sheltering surface above xz (from the shelter depth map), or -1e5.
fn rxShelterTop(xz: vec2f) -> f32 {
  if (world.shelterParams.x < 0.5) { return -1e5; }
  let q = world.shelterMat * vec4f(xz.x, 0.0, xz.y, 1.0);
  let uv = vec2f(q.x * 0.5 + 0.5, 0.5 - q.y * 0.5);
  if (any(uv < vec2f(0.0)) || any(uv > vec2f(1.0))) { return -1e5; }
  let dim = vec2f(textureDimensions(shelterMap));
  let d = textureLoad(shelterMap, vec2i(min(uv * dim, dim - 1.0)), 0);
  if (d >= 0.9999) { return -1e5; }
  return (d - q.z) / world.shelterMat[1][2];
}
`;

const K_STATIC = /* wgsl */`
@group(0) @binding(0) var<storage, read> H: array<f32>;
@group(0) @binding(1) var outT: texture_storage_2d_array<rgba16float, write>;
fn hAt(c: vec2i, l: i32) -> f32 { let q = clamp(c, vec2i(0), vec2i(${N - 1})); return H[l * ${N * N} + q.y * ${N} + q.x]; }
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id: vec3u) {
  let c = vec2i(id.xy); let l = i32(id.z);
  let cell = select(${FAR.size / N}.0, ${MID.size / N}.0, l == 1);
  let h0 = max(hAt(c, l), 0.0);
  var vis = 0.0;
  for (var k = 0; k < 12; k++) {
    let a = f32(k) * 0.5236 + 0.2; let d = vec2f(cos(a), sin(a));
    var mx = 0.0; var s = 1.5;
    for (var i = 0; i < 14; i++) {
      let h = max(hAt(c + vec2i(round(d * s)), l), 0.0);
      mx = max(mx, (h - h0) / (s * cell)); s *= 1.32;
    }
    vis += 1.0 - mx / sqrt(1.0 + mx * mx);
  }
  vis /= 12.0;
  // broad low-pass of the terrain, biased toward valley floors
  var acc = 0.0; var ws = 0.0; var lo = h0;
  let R = select(10.0, 28.0, l == 1);
  for (var k = 0; k < 24; k++) {
    let a = f32(k) * 2.39996; let r = sqrt((f32(k) + 0.5) / 24.0) * R;
    let h = max(hAt(c + vec2i(round(vec2f(cos(a), sin(a)) * r)), l), 0.0);
    let w = 1.0 / (1.0 + max(h - h0, 0.0) * 0.02);
    acc += h * w; ws += w; lo = min(lo, h);
  }
  textureStore(outT, c, l, vec4f(hAt(c, l), -1000.0, vis, mix(acc / ws, lo, 0.4)));
}`;

const K_SHADOW = /* wgsl */`
@group(0) @binding(0) var<storage, read> H: array<f32>;
@group(0) @binding(1) var stat: texture_2d_array<f32>;
@group(0) @binding(2) var outT: texture_storage_2d_array<rgba16float, write>;
@group(0) @binding(3) var<uniform> L: vec4f;
fn hAt(p: vec2f, l: i32) -> f32 {
  let q = clamp(p, vec2f(0.0), vec2f(${N - 1}.0)); let i = vec2i(floor(q)); let f = fract(q); let j = min(i + 1, vec2i(${N - 1}));
  let o = l * ${N * N};
  return max(mix(mix(H[o + i.y * ${N} + i.x], H[o + i.y * ${N} + j.x], f.x), mix(H[o + j.y * ${N} + i.x], H[o + j.y * ${N} + j.x], f.x), f.y), 0.0);
}
fn farAt(xz: vec2f) -> f32 { return hAt((xz - vec2f(${FAR.x0}.0, ${FAR.z0}.0)) / ${FAR.size}.0 * ${N}.0 - 0.5, 0); }
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id: vec3u) {
  let c = vec2i(id.xy); let l = i32(id.z);
  let st = textureLoad(stat, c, l, 0);
  let size = select(${FAR.size}.0, ${MID.size}.0, l == 1);
  let o = select(vec2f(${FAR.x0}.0, ${FAR.z0}.0), vec2f(${MID.x0}.0, ${MID.z0}.0), l == 1);
  let xz = o + (vec2f(c) + 0.5) / ${N}.0 * size;
  let hl = max(length(L.xz), 1e-4); let d = L.xz / hl; let slope = max(L.y / hl, 0.05);
  var sh = -1000.0; var s = size / ${N}.0 * 1.5;
  for (var i = 0; i < 56; i++) {
    let q = xz + d * s;
    var h: f32;
    let m = (q - o) / size;
    if (l == 1 && all(m > vec2f(0.0)) && all(m < vec2f(1.0))) { h = hAt(m * ${N}.0 - 0.5, 1); } else { h = farAt(q); }
    // art direction: distant massifs would swallow the whole golden hour, so their reach is curtailed
    let cheat = max(s - 500.0, 0.0) * 0.16 * (1.0 - smoothstep(0.25, 0.6, slope));
    sh = max(sh, h - s * slope - cheat);
    s = s * 1.09 + 4.0;
    if (s > 7000.0) { break; }
  }
  textureStore(outT, c, l, vec4f(st.r, max(sh, -1000.0), st.b, st.a));
}`;

const NEAR_N = 512;
const K_NEAR_H = /* wgsl */`
@group(1) @binding(0) var outT: texture_storage_2d<rgba16float, write>;
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id: vec3u) {
  let M = rxP(RX_NEAR);
  let cell = 1.0 / (M.z * ${NEAR_N}.0);
  let xz = M.xy + (vec2f(id.xy) + 0.5) * cell;
  var h = -1e5; var hs = 0.0; var n = 0.0;
  for (var k = 0; k < 4; k++) {
    let o = (vec2f(f32(k & 1), f32(k >> 1)) - 0.5) * cell * 0.5;
    let t = rxShelterTop(xz + o);
    if (t > -1e4) { h = max(h, t); hs += t; n += 1.0; }
  }
  if (n == 0.0) { h = rxTerrain(xz).r; hs = h; n = 1.0; }
  textureStore(outT, id.xy, vec4f(max(hs / n, world.world.x), h, 0.0, 1.0));
}`;
const K_NEAR_V = /* wgsl */`
@group(1) @binding(0) var src: texture_2d<f32>;
@group(1) @binding(1) var outT: texture_storage_2d<rgba16float, write>;
fn nh(c: vec2f) -> f32 { return textureLoad(src, clamp(vec2i(c), vec2i(0), vec2i(${NEAR_N - 1})), 0).r; }
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id: vec3u) {
  let c = vec2f(id.xy) + 0.5;
  let cell = 1.0 / (rxP(RX_NEAR).z * ${NEAR_N}.0);
  let h0 = nh(c);
  var vis = 0.0; var avg = 0.0;
  let rot = ign(c) * 0.6;
  for (var k = 0; k < 10; k++) {
    let a = f32(k) * 0.6283 + rot; let d = vec2f(cos(a), sin(a));
    var mx = 0.0; var s = 1.5;
    for (var i = 0; i < 9; i++) { mx = max(mx, (nh(c + d * s) - h0 - 0.3) / (s * cell)); s *= 1.5; }
    vis += 1.0 - mx / sqrt(1.0 + mx * mx);
    avg += nh(c + d * 8.0);
  }
  textureStore(outT, id.xy, vec4f(h0, vis / 10.0, avg / 10.0, 1.0));
}`;

export async function createWorldMaps(kit, params, lib) {
  const { ctx, gpu, r } = kit;
  const T = ctx.terrain; if (!T) return null;
  const g = { globals: false };
  const [kSt, kSh, kNH, kNV] = await Promise.all([
    kit.kernel('wm.static', K_STATIC, ['b', 'A:rgba16float'], g),
    kit.kernel('wm.shadow', K_SHADOW, ['b', 'a', 'A:rgba16float', 'u'], g),
    kit.kernel('wm.nearH', K_NEAR_H, ['w:rgba16float'], { lib }),
    kit.kernel('wm.nearV', K_NEAR_V, ['t', 'w:rgba16float'], { lib }),
  ]);
  if (!all(kSt, kSh, kNH, kNV)) return null;
  const H = new Float32Array(N * N * 2);
  const hb = gpu.createBuffer({ label: 'wmH', size: H.byteLength, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST, tag: 'rendering' });
  const stat = kit.tex('wmStatic', N, N, 'rgba16float', { layers: 2 }), out = kit.tex('wmOut', N, N, 'rgba16float', { layers: 2 });
  const U = kit.ubo('wmU', 4);
  const gSt = kSt.bind(hb, stat.view), gSh = kSh.bind(hb, stat.view, out.view, U.buf);
  const nh = kit.tex('nearH', NEAR_N, NEAR_N), nv = kit.tex('nearV', NEAR_N, NEAR_N);
  const gNH = kNH.bind(nh.view), gNV = kNV.bind(nh.view, nv.view);
  r.setExtResource('rxArr', out.view); r.setGlobalResource('gTexArray', nv);

  let baked = false, lastL = [0, 0, 0], dirty = true, nearState = null, nearDirty = false, ver = -1;
  const api = {
    strength: 1,
    bake() {
      [FAR, MID].forEach((R, l) => {
        const s = R.size / N;
        // sample the far layer at half resolution and upsample: the base generator is the costly part
        if (l === 0) {
          const n = N / 2, tmp = new Float32Array((n + 1) * (n + 1));
          for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) tmp[j * (n + 1) + i] = T.heightFast(R.x0 + i * 2 * s, R.z0 + j * 2 * s);
          for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
            const x = (i + 0.5) / 2, y = (j + 0.5) / 2, xi = x | 0, yi = y | 0, fx = x - xi, fy = y - yi, o = yi * (n + 1) + xi;
            H[j * N + i] = (tmp[o] * (1 - fx) + tmp[o + 1] * fx) * (1 - fy) + (tmp[o + n + 1] * (1 - fx) + tmp[o + n + 2] * fx) * fy;
          }
        } else {
          const n = N / 2, tmp = new Float32Array((n + 1) * (n + 1));
          for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) tmp[j * (n + 1) + i] = T.heightFast(R.x0 + i * 2 * s, R.z0 + j * 2 * s);
          for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
            const x = (i + 0.5) / 2, y = (j + 0.5) / 2, xi = x | 0, yi = y | 0, fx = x - xi, fy = y - yi, o = yi * (n + 1) + xi;
            H[N * N + j * N + i] = (tmp[o] * (1 - fx) + tmp[o + 1] * fx) * (1 - fy) + (tmp[o + n + 1] * (1 - fx) + tmp[o + n + 2] * fx) * fy;
          }
        }
      });
      gpu.write(hb, H);
      const enc = kit.device.createCommandEncoder(); const p = enc.beginComputePass();
      kSt.run(p, gSt, N / 8, N / 8, 2); p.end(); kit.device.queue.submit([enc.finish()]);
      baked = true; dirty = true; ver = T.version;
    },
    prepare(L) {
      if (!baked || ver !== T.version) api.bake();
      params.set('TERR', FAR.x0, FAR.z0, 1 / FAR.size, 1);
      params.set('TERR2', MID.x0, MID.z0, 1 / MID.size, api.strength);
      const st = r.shelterState;
      if (st && r.settings.shelter) {
        const ext = r.settings.shelterExtent;
        params.set('NEAR', st.x - ext / 2, st.z - ext / 2, 1 / ext, 1);
        if (st !== nearState) { nearState = st; nearDirty = true; }
      } else params.set('NEAR', 0, 0, 1, 0);
      const d = L[0] * lastL[0] + L[1] * lastL[1] + L[2] * lastL[2];
      if (d < 0.99999) { lastL = [...L]; dirty = true; U.data.set([L[0], L[1], L[2], 0]); U.upload(); }
    },
    run(enc, view) {
      if (!dirty && !nearDirty) return;
      const p = gpu.beginComputePass(enc, 'rx.worldmaps');
      if (dirty) { kSh.run(p, gSh, N / 8, N / 8, 2); dirty = false; }
      if (nearDirty) {
        const g0 = r.extBindGroup(view, ['gTexArray', 'rxViewA', 'rxViewB', 'gTex0', 'rxViewVol']);
        kNH.run(p, gNH, groups(NEAR_N), groups(NEAR_N), 1, g0);
        kNV.run(p, gNV, groups(NEAR_N), groups(NEAR_N), 1, g0);
        nearDirty = false;
      }
      p.end();
    },
  };
  return api;
}
