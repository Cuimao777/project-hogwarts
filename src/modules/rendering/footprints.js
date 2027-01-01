// Persistent footprints in snow. Prints live in a CPU ring and are stamped into a toroidal
// camera-following texture that the weathering chunk samples.
const RES = 1024, SIZE = 48, MAXP = 6000, BATCH = 256;

const K_STAMP = /* wgsl */`
struct St { a: vec4f, b: vec4f }; // a: x, y, z, yaw   b: length, width, depth, kind
@group(0) @binding(0) var<storage, read> st: array<St>;
@group(0) @binding(1) var<storage, read_write> acc: array<vec4f>;
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id: vec3u) {
  let s = st[id.z];
  let tpm = ${RES}.0 / ${SIZE}.0;
  let ext = s.b.x * 0.9;
  let n = i32(ceil(ext * 2.0 * tpm));
  if (i32(id.x) > n || i32(id.y) > n) { return; }
  let c = vec2i(floor((s.a.xz - ext) * tpm)) + vec2i(id.xy);
  let w = (vec2f(c) + 0.5) / tpm;
  let d = w - s.a.xz;
  let f = vec2f(sin(s.a.w), cos(s.a.w)); let r = vec2f(f.y, -f.x);
  let q = vec2f(dot(d, r) / (s.b.y * 0.5), dot(d, f) / (s.b.x * 0.5));
  var e: f32;
  if (s.b.w > 0.5) { e = length(q); } // round / paw
  else {
    // boot sole: forefoot + heel joined by a narrower waist
    let fore = length((q - vec2f(0.0, 0.35)) / vec2f(1.0, 0.65));
    let heel = length((q - vec2f(0.0, -0.62)) / vec2f(0.78, 0.38));
    let waist = length((q - vec2f(0.1, -0.15)) / vec2f(0.6, 0.5));
    e = min(fore, min(heel, waist));
  }
  let dep = (1.0 - smoothstep(0.65, 1.1, e)) * s.b.z;
  let rim = smoothstep(0.9, 1.2, e) * (1.0 - smoothstep(1.2, 1.7, e)) * s.b.z;
  if (dep + rim <= 0.002) { return; }
  let t = ((c % ${RES}) + ${RES}) % ${RES};
  let i = t.y * ${RES} + t.x;
  let o = acc[i];
  let same = abs(o.b - s.a.y) < 1.5;
  let prev = select(vec2f(0.0), o.rg, same);
  let dd = max(prev.x, dep);
  acc[i] = vec4f(dd, max(prev.y, rim) * (1.0 - dd), s.a.y, 1.0);
}`;
const K_RESOLVE = /* wgsl */`
@group(0) @binding(0) var<storage, read_write> acc: array<vec4f>;
@group(0) @binding(1) var outT: texture_storage_2d<rgba16float, write>;
@group(0) @binding(2) var<uniform> U: array<vec4f, 2>; // U0: old origin texels xy, new origin zw ; U1: x decay, y clear all, z moved
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id: vec3u) {
  let i = id.y * ${RES}u + id.x;
  var v = acc[i];
  if (U[1].y > 0.5) { v = vec4f(0.0); }
  else if (U[1].z > 0.5) {
    // world texel this slot now represents; clear if it was outside the old window
    let o = vec2i(U[0].xy); let n = vec2i(U[0].zw); let t = vec2i(id.xy);
    let w = n + (((t - n) % ${RES}) + ${RES}) % ${RES};
    if (any(w < o) || any(w >= o + ${RES})) { v = vec4f(0.0); }
  }
  v = vec4f(max(v.rg - U[1].x, vec2f(0.0)), v.b, v.a);
  acc[i] = v;
  textureStore(outT, id.xy, v);
}`;

export async function createFootprints(kit, params) {
  const { gpu, r } = kit; const g = { globals: false };
  const [kS, kR] = await Promise.all([
    kit.kernel('fp.stamp', K_STAMP, ['b', 'B'], g),
    kit.kernel('fp.resolve', K_RESOLVE, ['B', 'w:rgba16float', 'u'], g),
  ]);
  if (!kS || !kR) return null;
  const acc = gpu.createBuffer({ label: 'fpAcc', size: RES * RES * 16, usage: GPUBufferUsage.STORAGE, tag: 'rendering' });
  const tex = kit.tex('footprints', RES, RES);
  const sb = gpu.createBuffer({ label: 'fpStamps', size: BATCH * 32, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST, tag: 'rendering' });
  const sd = new Float32Array(BATCH * 8);
  const U = kit.ubo('fpU', 8);
  const gS = kS.bind(sb, acc), gR = kR.bind(acc, tex.view, U.buf);
  r.setGlobalResource('gTex2', tex.view);

  const prints = []; let queue = [];
  let org = null, decay = 0, clear = false;
  const tpm = RES / SIZE;
  const inside = (p, o) => p.x * tpm >= o[0] && p.z * tpm >= o[1] && p.x * tpm < o[0] + RES && p.z * tpm < o[1] + RES;

  const api = {
    get count() { return prints.length; },
    /** size: values < 0.6 are a length in metres (0.28 = boot); otherwise a scale where 1 = adult boot. */
    add(pos, yaw = 0, size = 1, o = {}) {
      if (!pos || !isFinite(pos[0] + pos[1] + pos[2])) return;
      size = +size || 1;
      const len = o.length || (size < 0.6 ? size : 0.32 * Math.min(size, 12));
      const round = o.round || o.kind === 'paw' || o.kind === 'hoof' || len > 0.6;
      const x = pos[0], z = pos[2];
      const p = { x, y: pos[1], z, yaw: yaw || 0, len, wid: o.width || (round ? len * 0.85 : len * 0.45), depth: o.depth ?? 1, kind: round ? 1 : 0 };
      prints.push(p); if (prints.length > MAXP) prints.splice(0, 500);
      if (org && inside(p, org)) queue.push(p);
    },
    clear() { prints.length = 0; queue = []; clear = true; },
    update(dt, W) {
      if (!prints.length) return;
      // fresh snowfall fills prints in; melting erases them
      const rate = W.weather.snowfall * 0.012 + (W.effectiveSnow < 0.05 ? 1 : 0);
      if (rate <= 0 || dt <= 0) return;
      api._pending = (api._pending || 0) + rate * dt;
      if (api._pending > 0.02) {
        decay += api._pending;
        for (const p of prints) p.depth -= api._pending;
        api._pending = 0;
        while (prints.length && prints[0].depth <= 0.02) prints.shift();
      }
    },
    prepare(cam) {
      const c = [Math.floor((cam[0] * tpm) / 128) * 128 - RES / 2, Math.floor((cam[2] * tpm) / 128) * 128 - RES / 2];
      api._move = null;
      if (!org) { org = c; clear = true; for (const p of prints) if (inside(p, org)) queue.push(p); }
      else if (Math.abs(c[0] - org[0]) >= 128 || Math.abs(c[1] - org[1]) >= 128) {
        api._move = org; const old = org; org = c;
        queue = queue.filter((p) => inside(p, org));
        for (const p of prints) if (inside(p, org) && !inside(p, old)) queue.push(p);
      }
      params.set('PRINT', (org[0] + RES / 2) / tpm, (org[1] + RES / 2) / tpm, 1 / SIZE, prints.length ? 1 : 0);
    },
    run(enc) {
      const mv = api._move;
      if (!mv && !clear && !decay && !queue.length) return;
      const pass = gpu.beginComputePass(enc, 'rx.footprints');
      const n = Math.min(queue.length, BATCH);
      let ext = 0;
      for (let i = 0; i < n; i++) { const p = queue[i]; sd.set([p.x, p.y, p.z, p.yaw, p.len, p.wid, p.depth, p.kind], i * 8); ext = Math.max(ext, p.len); }
      if (n) { gpu.write(sb, sd, 0, n * 32); queue = queue.slice(n); }
      const pre = mv || clear || decay;
      if (pre) {
        const o = mv || org;
        U.data.set([o[0], o[1], org[0], org[1], decay, clear ? 1 : 0, mv ? 1 : 0, 0]); U.upload();
        kR.run(pass, gR, RES / 8, RES / 8);
        // stamps must land after the clear; resolve them next frame
        if (n) { kS.run(pass, gS, Math.ceil((ext * 1.8 * tpm + 2) / 8), Math.ceil((ext * 1.8 * tpm + 2) / 8), n); api._flush = true; }
        clear = false; decay = 0; api._move = null;
      } else {
        kS.run(pass, gS, Math.ceil((ext * 1.8 * tpm + 2) / 8), Math.ceil((ext * 1.8 * tpm + 2) / 8), n);
        U.data.set([0, 0, 0, 0, 0, 0, 0, 0]); U.upload();
        kR.run(pass, gR, RES / 8, RES / 8); api._flush = false;
      }
      pass.end();
    },
  };
  const run0 = api.run;
  api.run = (enc) => {
    if (api._flush && !api._move && !clear && !decay && !queue.length) {
      U.data.fill(0); U.upload();
      const pass = gpu.beginComputePass(enc, 'rx.footprints'); kR.run(pass, gR, RES / 8, RES / 8); pass.end(); api._flush = false; return;
    }
    run0(enc);
  };
  return api;
}
