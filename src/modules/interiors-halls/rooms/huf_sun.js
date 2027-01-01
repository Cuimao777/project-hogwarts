// Hufflepuff common room: projected pools of sunlight, one per round window.
// A single screen-space pass brightens whatever the beams land on, with the shadow of the glazing bars
// and of the furniture (baked once into a small depth atlas). After dusk the same pass gathers the
// lamplight into warmer pools and lets the gaps between them fall into shade.
import { Kit, v3 } from '../kit.js';

const NB = 5, NG = 16, SM = 64, EXT = 1.25, DMAX = 16;
const HEAD = 6, G0 = HEAD + NB * 4, NU = G0 + NG;

const CODE = /* wgsl */`
// 0: room origin, gain   1: colour, softness   2: bounce gain, ref luminance, night amount, night depth
// 3: window glow, daylight wash, glow gain, night ref   4: wash colour, hold-back   5: window direction
// per beam: [origin, radius] [dir, length] [right, weight] [up, seed]
// per glow: [pos, radius]
@group(3) @binding(0) var<uniform> hU: array<vec4f, ${NU}>;
@group(3) @binding(1) var hSM: texture_2d<f32>;

fn hufDepth(i: i32, c: vec2i) -> f32 {
  let q = clamp(c, vec2i(0), vec2i(${SM - 1}));
  let t = textureLoad(hSM, vec2i(q.x + i * ${SM}, q.y), 0);
  return (t.r * 255.0 * 256.0 + t.g * 255.0) / 65535.0 * ${DMAX}.0;
}
fn hufVis(i: i32, q: vec2f, t: f32) -> f32 {
  let uv = (q / ${EXT.toFixed(2)} * 0.5 + 0.5) * ${SM}.0 - 0.5;
  var v = 0.0;
  for (var k = 0; k < 8; k++) {
    let a = f32(k) * 2.4; let r = 0.6 + f32(k) * 0.28;
    let c = vec2i(round(uv + vec2f(cos(a), sin(a)) * r));
    v += step(t - 0.14, hufDepth(i, c));
  }
  return v / 8.0;
}
fn hufCookie(q: vec2f, soft: f32, seed: f32) -> f32 {
  let r = length(q);
  var m = 1.0 - smoothstep(1.0 - soft, 1.0 + soft * 0.6, r);
  if (m <= 0.0) { return 0.0; }
  // shadow of the cross mullion
  let bw = 0.045;
  let bars = min(abs(q.x), abs(q.y));
  m *= mix(0.25, 1.0, smoothstep(bw - soft * 0.5, bw + soft * 0.8, bars));
  // faint diamond leading
  let lq = vec2f(q.x * 0.8 + q.y * 0.6, q.x * 0.8 - q.y * 0.6) * 5.0;
  let lf = abs(fract(lq) - 0.5);
  m *= mix(0.86, 1.0, smoothstep(0.0, 0.16, 0.5 - max(lf.x, lf.y)));
  // unevenness of old glass and leaves stirring outside
  let n = tnoise(q * 0.3 + vec2f(seed, seed * 0.7)).r;
  let leaf = tnoise(q * 0.8 + vec2f(seed * 3.1 + sin(world.time.x * 0.5 + seed) * 0.015, cos(world.time.x * 0.37 + seed) * 0.012)).g;
  let dapple = mix(1.0, 0.4 + 0.8 * smoothstep(0.38, 0.6, leaf), smoothstep(-0.2, -0.85, q.y));
  return m * (0.85 + 0.3 * n) * dapple;
}`;

const VERT = /* wgsl */`
fn customVertex(v: ptr<function, VertexData>) {
  let q = (*v).localPos.xy;
  let n = view.camPos.w * 1.5;
  let th = view.camFwd.w * 1.02;
  (*v).worldPos = view.camPos.xyz + view.camFwd.xyz * n + view.camRight.xyz * q.x * th * view.camRight.w * n + view.camUp.xyz * q.y * th * n;
}`;

const SHADE = /* wgsl */`
fn customShade(si: SurfaceInput, s: Surface) -> vec4f {
  if (view.info.x != 0u) { discard; }
  let rawD = sceneDepthAt(si.fragCoord);
  if (rawD <= 0.0) { discard; }
  let suv = si.fragCoord * view.viewport.zw;
  let rd = viewRay(suv);
  let tEnd = linearDepth(rawD) / max(dot(rd, view.camFwd.xyz), 1e-3);
  let p = view.camPos.xyz - hU[0].xyz + rd * tEnd;
  let rr = length(p.xz);
  if (rr > 9.7 || p.y < -0.1 || p.y > 4.7) { discard; }
  let gain = hU[0].w; let night = hU[2].z;
  let nt = textureLoad(sceneNormalTex, vec2i(si.fragCoord), 0);
  let N = normalize(nt.xyz + vec3f(0.0, 1e-5, 0.0));
  let src = textureSampleLevel(sceneColorTex, linearClamp, suv, 0.0).rgb;
  let ao = select(1.0, textureSampleLevel(aoTex, linearClamp, suv, 0.0).r, world.render.x > 0.0);
  let lum = max(luminance(src), 1e-4);
  var add = vec3f(0.0); var keep = 1.0;

  if (gain > 0.001 || hU[3].y > 0.001) {
    var L = 0.0; var B = 0.0; var G = 0.0;
    for (var i = 0; i < ${NB}; i++) {
      let o = hU[${HEAD} + i * 4]; let d = hU[${HEAD + 1} + i * 4]; let X = hU[${HEAD + 2} + i * 4]; let Y = hU[${HEAD + 3} + i * 4];
      if (X.w <= 0.0) { continue; }
      let rel = p - o.xyz;
      let t = dot(rel, d.xyz);
      // bounce around the landing spot
      let land = o.xyz + d.xyz * d.w + vec3f(0.0, 0.6, 0.0);
      let bv = land - p; let bd = length(bv);
      B += X.w * exp(-bd * 0.6) * saturate1(dot(N, bv / max(bd, 1e-3)) * 0.6 + 0.4);
      // sky glow spilling over the reveal
      let gv = o.xyz - normalize(vec3f(o.x, 0.0, o.z)) * 0.5 - p; let gd = length(gv);
      G += exp(-gd * 1.3) * saturate1(dot(N, gv / max(gd, 1e-3)) * 0.7 + 0.3);
      if (t < -0.3 || t > d.w + 3.5 || gain <= 0.001) { continue; }
      let spread = o.w * (1.0 + max(t, 0.0) * 0.06);
      let q = vec2f(dot(rel, X.xyz), dot(rel, Y.xyz)) / spread;
      if (dot(q, q) > 1.5) { continue; }
      let soft = hU[1].w * (0.5 + max(t, 0.0) * 0.16);
      let c = hufCookie(q, soft, Y.w);
      if (c <= 0.0) { continue; }
      let nl = saturate1(dot(N, -d.xyz) * 1.15 + 0.08);
      L += c * nl * X.w * hufVis(i, q, t) * smoothstep(-0.3, 0.5, t);
    }
    // treat the lit colour as a stand-in for albedo, compressed so that dark and bright areas both respond
    let refl = hU[2].y;
    let chroma = mix(vec3f(1.0), src / lum, 0.85);
    let alb = chroma * clamp(pow(lum / refl, 0.7), 0.15, 2.0) * refl;
    let col = hU[1].rgb;
    add += alb * col * (L * gain * mix(1.0, ao, 0.5) + B * hU[2].x * ao);
    // broad wash of daylight from the window side
    let wd = normalize(vec3f(hU[5].x, 0.45, hU[5].y));
    let side = dot(p.xz, hU[5].xy);
    let wash = hU[3].y * (0.25 + 0.75 * smoothstep(-7.0, 6.0, side)) * (0.35 + 0.65 * saturate1(dot(N, wd) * 0.6 + 0.4));
    add += alb * hU[4].rgb * (wash + G * hU[3].x) * ao;
    // hold back the unlit parts a little so the pools carry
    keep *= 1.0 - hU[4].w * (1.0 - saturate1(L * 1.5)) * (1.0 - smoothstep(8.0, 8.6, rr)) * (1.0 - smoothstep(refl * 5.0, refl * 12.0, lum));
  }
  if (night > 0.001) {
    var g = 0.0;
    for (var i = 0; i < ${NG}; i++) {
      let c = hU[${G0} + i];
      if (c.w <= 0.0) { break; }
      let dv = c.xyz - p; let dd = length(dv * vec3f(1.0, 1.3, 1.0)) / c.w;
      g = max(g, exp(-dd * dd * 2.0) * (0.6 + 0.4 * saturate1(dot(N, normalize(dv + vec3f(0.0, 1e-3, 0.0))) * 0.7 + 0.4)));
    }
    let inside = 1.0 - smoothstep(8.2, 9.0, rr);
    // emissive surfaces stay bright
    let hot = smoothstep(hU[3].w * 6.0, hU[3].w * 18.0, lum);
    let k = night * inside * (1.0 - hot);
    keep *= 1.0 - hU[2].w * k * (1.0 - g);
    add += src * vec3f(1.0, 0.62, 0.3) * g * hU[3].z * k;
  }
  if (keep > 0.998 && max(add.r, max(add.g, add.b)) < 1e-4) { discard; }
  return vec4f(add, 1.0 - keep);
}`;

/** Begin compiling early so the cost overlaps geometry building. */
export function prepareSun(W) {
  const ctx = W.ctx;
  if (!ctx.gpu || !ctx.renderer?.createShader) return null;
  const U = new Float32Array(NU * 4);
  const buf = ctx.gpu.createBuffer({ label: 'huf.sun', size: U.byteLength, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  const tex = ctx.gpu.createTexture({ label: 'huf.sunshadow', size: [SM * NB, SM], format: 'rgba8unorm', usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST });
  const shader = ctx.renderer.createShader({ name: 'huf_sun', code: CODE, vertex: VERT, surface: 'fn customSurface(si: SurfaceInput, s: ptr<function, Surface>) { (*s).alpha = 1.0; }', shade: SHADE, bindings: [{ type: 'uniform', resource: buf }, { type: 'texture', resource: tex.createView() }] });
  return { U, buf, tex, shader };
}

/** Rasterise casters into one depth tile per beam. casters: [{ kit, M? }] with world-space vertices or a matrix. */
function bakeShadows(room, beams, casters) {
  const out = new Uint8Array(SM * NB * SM * 4).fill(255);
  // static geometry: keep only triangles near the floor that any beam can reach
  for (const c of casters) {
    if (c.M || !c.kit) continue;
    const f = c.kit.f32, I = c.kit.idx, keep = [];
    for (let i = 0; i < c.kit.icount; i += 3) {
      const o = I[i] * 16, y = f[o + 1] - room.y; if (y < 0.08 || y > 2.2) continue;
      const x = f[o] - room.cx, z = f[o + 2] - room.cz; if (x * x + z * z > 62) continue;
      for (const b of beams) {
        const rx = x - b.o[0], ry = y - b.o[1], rz = z - b.o[2], t = rx * b.d[0] + ry * b.d[1] + rz * b.d[2];
        if (t < 0.8 || t > b.len + 3.5) continue;
        const px = rx - b.d[0] * t, py = ry - b.d[1] * t, pz = rz - b.d[2] * t;
        if (px * px + py * py + pz * pz < 2.6) { keep.push(I[i], I[i + 1], I[i + 2]); break; }
      }
    }
    c.idx = Uint32Array.from(keep);
  }
  beams.forEach((b, bi) => {
    const D = new Float32Array(SM * SM).fill(DMAX);
    const [ox, oy, oz] = b.o, [dx, dy, dz] = b.d, [xx, xy, xz] = b.X, [yx, yy, yz] = b.Y;
    const tmax = b.len + 3.5;
    for (const c of casters) {
      const k = c.kit; if (!k) continue;
      const M = c.M;
      if (M) { // quick reject
        const rx = M[12] - room.cx - ox, ry = M[13] - room.y - oy + 0.5, rz = M[14] - room.cz - oz;
        const t = rx * dx + ry * dy + rz * dz; if (t < -2 || t > tmax + 2) continue;
        const px = rx - dx * t, py = ry - dy * t, pz = rz - dz * t; if (px * px + py * py + pz * pz > 12) continue;
      }
      const f = k.f32, I = c.idx || k.idx, n = k.vcount, ni = c.idx ? c.idx.length : k.icount;
      const pr = c.cache && c.cache.length >= n * 3 ? c.cache : (c.cache = new Float32Array(n * 3));
      for (let i = 0; i < n; i++) {
        const o = i * 16; let x = f[o], y = f[o + 1], z = f[o + 2];
        if (M) { const a = M[0] * x + M[4] * y + M[8] * z + M[12], bb = M[1] * x + M[5] * y + M[9] * z + M[13]; z = M[2] * x + M[6] * y + M[10] * z + M[14]; x = a; y = bb; }
        const rx = x - room.cx - ox, ry = y - room.y - oy, rz = z - room.cz - oz;
        const t = rx * dx + ry * dy + rz * dz, s = (SM / 2 / EXT) / (b.r * (1 + Math.max(t, 0) * 0.06));
        pr[i * 3] = (rx * xx + ry * xy + rz * xz) * s + SM / 2; pr[i * 3 + 1] = (rx * yx + ry * yy + rz * yz) * s + SM / 2; pr[i * 3 + 2] = ry + oy < 0.06 ? -1 : t;
      }
      for (let i = 0; i < ni; i += 3) {
        const a = I[i] * 3, bb = I[i + 1] * 3, cc = I[i + 2] * 3;
        const t0 = pr[a + 2], t1 = pr[bb + 2], t2 = pr[cc + 2];
        if (t0 < 0.8 || t1 < 0.8 || t2 < 0.8 || t0 > tmax) continue;
        const x0 = pr[a], y0 = pr[a + 1], x1 = pr[bb], y1 = pr[bb + 1], x2 = pr[cc], y2 = pr[cc + 1];
        const mnx = Math.max(0, Math.floor(Math.min(x0, x1, x2))), mxx = Math.min(SM - 1, Math.floor(Math.max(x0, x1, x2)));
        if (mnx > mxx) continue;
        const mny = Math.max(0, Math.floor(Math.min(y0, y1, y2))), mxy = Math.min(SM - 1, Math.floor(Math.max(y0, y1, y2)));
        if (mny > mxy) continue;
        if (mnx === mxx && mny === mxy) { const j = mny * SM + mnx, t = Math.min(t0, t1, t2); if (t < D[j]) D[j] = t; continue; }
        const area = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0);
        if (Math.abs(area) < 1e-6) continue;
        const inv = 1 / area;
        for (let y = mny; y <= mxy; y++) for (let x = mnx; x <= mxx; x++) {
          const px = x + 0.5, py = y + 0.5;
          const w1 = ((px - x0) * (y2 - y0) - (x2 - x0) * (py - y0)) * inv, w2 = ((x1 - x0) * (py - y0) - (px - x0) * (y1 - y0)) * inv, w0 = 1 - w1 - w2;
          if (w0 < -0.05 || w1 < -0.05 || w2 < -0.05) continue;
          const t = w0 * t0 + w1 * t1 + w2 * t2, j = y * SM + x; if (t < D[j]) D[j] = t;
        }
        // keep thin members
        const j = Math.min(SM - 1, Math.max(0, y0 | 0)) * SM + Math.min(SM - 1, Math.max(0, x0 | 0)); if (x0 >= 0 && x0 < SM && y0 >= 0 && y0 < SM && t0 < D[j]) D[j] = t0;
      }
    }
    for (let y = 0; y < SM; y++) for (let x = 0; x < SM; x++) {
      const v = Math.round((Math.min(DMAX, D[y * SM + x]) / DMAX) * 65535), o = (y * SM * NB + bi * SM + x) * 4;
      out[o] = v >> 8; out[o + 1] = v & 255; out[o + 2] = 0; out[o + 3] = 255;
    }
  });
  return out;
}

/**
 * beams: [{ o:[x,y,z], d:[x,y,z], len, r, w }] in room space.
 * o: { casters, glows: [[x,y,z,r]], win: [x,z], tune }
 */
export async function createSunPools(room, W, prep, beams, o = {}) {
  if (!prep || !prep.U) return null;
  const ctx = W.ctx, { U, buf, tex } = prep;
  const wd = (v) => { const [x, z] = room.Wd(v[0], v[2]); return [x, v[1], z]; };
  const B = beams.slice(0, NB).map((b) => {
    const d = wd(b.d), X = v3.norm(v3.cross(d, [0, 1, 0])), Y = v3.cross(X, d);
    return { ...b, o: wd(b.o), d, X, Y };
  });
  const depth = bakeShadows(room, B, o.casters || []);
  ctx.gpu.device.queue.writeTexture({ texture: tex }, depth, { bytesPerRow: SM * NB * 4 }, [SM * NB, SM]);
  const shader = await prep.shader;
  if (shader.failed) return null;
  const id = ctx.materials.register('halls_huf_sun', { shader, castShadow: false, color: [1, 1, 1], renderClass: 'transparent', doubleSided: true, interior: true });
  W.mats.ids.set('huf_sun', id);
  const q = new Kit(8); q.material(id);
  for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) q.vertex(x, y, 0, 0, 0, 1, x, y);
  q.quadIdx(0, 1, 2, 3);
  const batch = room.addBatch(ctx.scene.add(q, { name: 'halls.huf.sun', layers: 'interior', castShadow: false, noCull: true, sortBias: -1000 }), 1);

  B.forEach((b, i) => U.set([...b.o, b.r, ...b.d, b.len, ...b.X, b.w ?? 1, ...b.Y, i * 1.37 + 0.3], (HEAD + i * 4) * 4));
  (o.glows || []).slice(0, NG).forEach((g, i) => U.set([...wd(g), g[3]], (G0 + i) * 4));
  const win = room.Wd(...(o.win || [0, 1]));
  U.set([win[0], win[1], 0, 0], 20);
  const T = { gain: 5.6, soft: 0.12, bounce: 0.9, ref: 0.08, glow: 0.95, wash: 0.5, washCol: [1, 0.9, 0.75], hold: 0.22, depth: 0.6, warm: 0.4, nref: 0.03, ...o.tune };
  let last = '';
  const api = {
    tune: T, batch, beams: B,
    /** s: { sun, day, night, col } */
    set(s) {
      const g = W.gain;
      const key = [s.sun, s.day, s.night, g, ...s.col, ...Object.values(T).flat()].map((v) => v.toFixed(3)).join();
      if (key === last) return; last = key;
      U.set([room.cx, room.y, room.cz, T.gain * s.sun * g], 0);
      U.set([s.col[0], s.col[1], s.col[2], T.soft], 4);
      U.set([T.bounce * s.sun * g, T.ref * g, s.night, T.depth], 8);
      U.set([T.glow * s.day * g, T.wash * s.day * g, T.warm, T.nref * g], 12);
      U.set([...T.washCol, T.hold * s.sun], 16);
      ctx.gpu.write(buf, U);
      const on = s.sun > 0.001 || s.day > 0.001 || s.night > 0.001;
      if (on !== api.on) { api.on = on; room.toggle(batch, on); }
    },
  };
  return api;
}
