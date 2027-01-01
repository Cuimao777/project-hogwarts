// Stone-to-sky dissolve for the Great Hall.
// A per-pixel solidity field drives two passes of one shader: fully solid fragments are drawn as cutout in the
// opaque pass (identical lighting, AO and light shafts to the rest of the hall); the soft fringe is blended
// over the rendered sky afterwards.
import { surfaceShaderDef } from '../shader.js';
import { Kit, saturate } from '../kit.js';

export const KEEP_BASE = 256;
export const MODE = { wall: 0, rib: 1, web: 2, solid: 3 };

// G18: x wall fade start, y wall fade end, z noise metres, w keeper count
// G19: x sky bleed, y vault noise, z composite mode, w fringe glow
// G21: rib fade start/end, web fade start/end (progress units)
// G22: x vault darkening, y shaft compensation, z sparkle, w ghost gain
// G28: x fade exponent, y log blend, z bleed onset
// user.x mode; user.y wall bias (m) or vault progress; color.a wall solidity or rib ghost floor
const FIELD = /* wgsl */`
const HF_CUT = 0.97;
fn hfArchDist(q: vec2f, hw: f32, sill: f32, spr: f32, rise: f32) -> f32 {
  // signed distance outside a two-centred opening (rise<0 => circle of radius hw centred at spr)
  if (rise < 0.0) { return length(q - vec2f(0.0, spr)) - hw; }
  let R = max(hw, (hw * hw + rise * rise) / (2.0 * hw));
  let c = R - hw;
  let x = abs(q.x);
  var d: f32;
  if (q.y > spr) { d = length(vec2f(x + c, q.y - spr)) - R; } else { d = x - hw; }
  return max(d, sill - q.y);
}
fn hfNoise(p: vec3f) -> f32 {
  return (tnoise3(p * vec3f(0.018, 0.014, 0.018)).r - 0.5) * 2.6 + (tnoise3(p * vec3f(0.06, 0.045, 0.06) + 0.31).g - 0.5) * 1.0;
}
fn hfField(P: vec3f, sol: f32, mode: f32, bias: f32) -> f32 {
  let o = hG(0u).xyz; let e = hG(1u).xyz; let F = hG(18u); let F2 = hG(19u);
  let lp = P - o;
  if (mode > 2.5) { return 1.0; }
  let n = hfNoise(P);
  if (mode > 0.5) {
    let V = hG(21u);
    let web = mode > 1.5;
    let r = select(V.xy, V.zw, web);
    let s = bias + n * F2.y * select(0.5, 1.0, web);
    let x = saturate1((s - r.x) / max(r.y - r.x, 1e-3));
    // long, even tail so the ribs thin into the sky without a visible tip
    let k = pow((1.0 - x) * (1.0 - x) * (1.0 + 1.6 * x), max(hG(28u).w, 0.1));
    let g = select(sol * hG(22u).w, 0.0, web);
    return g + (1.0 - g) * k;
  }
  // One continuous skyline per wall. It swells over the windows that must survive, so no masonry floats free.
  let west = 1.0 - smoothstep(-e.x + 3.0, -e.x + 10.0, lp.x);
  let cnt = u32(F.w);
  let endW = smoothstep(e.z - 12.0, e.z - 3.0, abs(lp.z));
  var lift = 0.0;
  var keep = 0.0;
  if (endW > 0.0) {
    for (var i = 0u; i < cnt; i++) {
      let A = hX(256u + i * 2u); let B = hX(257u + i * 2u);
      if (B.y < 1.5) { continue; }
      if ((B.y < 2.5) != (lp.z < 0.0)) { continue; }
      let q = vec2f(lp.x - A.x, lp.y);
      let crown = select(A.w + B.x, A.w + A.z, B.x < 0.0);
      // a broad gable rising from the full width of the wall
      let gable = (crown - F.x + 1.0) * (1.0 - smoothstep(A.z * 0.3, e.x + 8.0, abs(q.x)));
      lift = max(lift, gable * endW * 0.8);
      var d = hfArchDist(q, A.z, A.y, A.w, B.x);
      if (q.y < A.w) { d = min(d, abs(q.x) - A.z - max(A.w - q.y, 0.0) * 0.8); }
      keep = max(keep, 1.0 - smoothstep(B.z, B.z + B.w, d + n * 0.5));
    }
  }
  // the clerestory storey on the west wall stands as one band and melts above its windows
  let wl = hG(27u).w;
  let swell = 1.2 * cos((lp.z + 36.0) / 9.0 * 6.2831);
  let f0 = mix(F.x, wl + swell, west) + lift * (1.0 - west);
  let f1 = max(mix(F.y, e.y - 0.2, west) + lift * (1.0 - west), f0 + 3.0);
  let y = lp.y - bias * mix(0.4, 0.0, west) + n * F.z * mix(1.0, 0.5, west);
  let ramp = saturate1((y - f0) / (f1 - f0));
  // on the short west ramp, ease out early so the top never reads as an edge
  let kw = mix(1.0 - ramp * ramp * (3.0 - 2.0 * ramp), (1.0 - ramp) * (1.0 - ramp) * (1.0 + ramp), west);
  var k = max(kw, keep);
  // never expose the top edge of the box
  k *= 1.0 - smoothstep(e.y - 3.0, e.y - 0.3, lp.y + abs(n) * 0.4);
  return saturate1(k) * sol;
}
var<private> hfK: f32;
`;

const SHAFTS_RX = /* wgsl */`
fn hfShadow(p: vec3f) -> f32 {
  let n = min(i32(world.shadowParams.y), 3);
  for (var i = 0; i < n; i++) {
    let q = (world.shadowMats[i] * vec4f(p, 1.0)).xyz;
    if (all(abs(q.xy) < vec2f(0.98)) && q.z > 0.0 && q.z < 1.0) {
      return textureSampleCompareLevel(shadowMap, shadowSampler, vec2f(q.x * 0.5 + 0.5, 0.5 - q.y * 0.5), i, q.z - 0.0002);
    }
  }
  return 0.0;
}
// The renderer adds interior light shafts only to opaque pixels; mirror them here so the fringe matches.
fn hfShafts(P: vec3f, frag: vec2f) -> vec3f {
  let g = hG(22u).y;
  let F6 = rxP(RX_FOG6).rgb;
  if (g <= 0.0 || view.info.x != 0u || world.lightDir.w <= 0.01 || rxP(RX_FOG4).w < 1.5 || dot(F6, vec3f(1.0)) < 1e-5) { return vec3f(0.0); }
  let room = u32(rxP(RX_CAMROOM).x);
  if (room == 0u) { return vec3f(0.0); }
  let ro = view.camPos.xyz; let v = P - ro; let dist = min(length(v), 90.0); let rd = normalize(v);
  let j = fract(ign(frag) + f32(view.info.w % 8u) * 0.618034);
  let N = 12; let ds = dist / f32(N);
  var acc = 0.0;
  for (var i = 0; i < N; i++) {
    let p = ro + rd * ((f32(i) + j) * ds);
    let s = hfShadow(p);
    if (s > 0.0 && rxRoomSDF(room, p) < 0.5) { acc += s; }
  }
  acc = 14.0 * (1.0 - exp(-acc * ds / 14.0));
  let ph = mix(rxHG(dot(rd, world.lightDir.xyz), 0.6), 0.0796, 0.5);
  return F6 * ph * acc * rxP(RX_FOG3).w * rxP(RX_FOG4).y * vec3f(1.0, 0.95, 0.88) * g;
}`;
const SHAFTS_NONE = `fn hfShafts(P: vec3f, frag: vec2f) -> vec3f { return vec3f(0.0); }`;

const SHADE = /* wgsl */`
fn customShade(si: SurfaceInput, s: Surface) -> vec4f {
  let mode = si.user.x;
  let k = hfK;
  let G22 = hG(22u);
  var c = hShade(si, s);
  if (mode > 0.5 && mode < 2.5) {
    c *= G22.x;
    // where ribs stand free against the sky they pale toward it as they dissolve
    let free = 1.0 - smoothstep(hG(1u).x - 7.0, hG(1u).x - 3.0, abs(si.worldPos.x - hG(0u).x));
    c = mix(c, hG(15u).rgb * 0.5 + c * 0.5, hG(31u).z * free * (1.0 - saturate1(k)));
  }
  // by day the upper stone is veiled in sky light before it dissolves
  let veil = hG(27u).z;
  if (veil > 0.0) {
    let lq = si.worldPos - hG(0u).xyz;
    let up = smoothstep(20.0, 35.0, lq.y);
    let wv = (1.0 - smoothstep(-hG(1u).x + 3.0, -hG(1u).x + 8.0, lq.x)) * smoothstep(27.0, 36.0, lq.y);
    c = mix(c, hG(15u).rgb * 0.55 + c * 0.4, saturate1(veil * (up * up * (3.0 - 2.0 * up) + wv * 2.0)));
  }
  c = hFinish(si, c);
  if (PASS_KIND == 1u) { return vec4f(c, 1.0); }
  let F2 = hG(19u);
  let a0 = saturate1(k / HF_CUT);
  let uv = si.fragCoord * view.viewport.zw;
  let bg = sceneColorAt(uv);
  let melt = 1.0 - a0;
  // dissolving stone takes on the colour of what lies behind it
  let skyT = hG(15u).rgb;
  let G28 = hG(28u);
  c = mix(c, bg * 0.8 + c * 0.35, saturate1(smoothstep(G28.z, 1.0, melt) * F2.x));
  let band = melt * a0 * 4.0;
  c += skyT * F2.w * band * melt;
  c += hfShafts(si.worldPos, si.fragCoord);
  // shape coverage so the ramp reads evenly to the eye whether stone is darker or lighter than the sky
  let lc = luminance(c) + 1e-4; let lb = luminance(bg) + 1e-4;
  var a = a0;
  if (F2.z < 2.5) {
    let ex = G28.x;
    let wg = pow(mix(pow(lb, ex), pow(lc, ex), a0), 1.0 / ex);
    let fl0 = max(lc, lb) * 0.02;
    let wl = exp2(mix(log2(lb + fl0), log2(lc + fl0), a0)) - fl0;
    let want = mix(wg, wl, G28.y);
    let ap = saturate1((want - lb) / select(lc - lb, 1e-4, abs(lc - lb) < 1e-4));
    a = mix(a0, ap, smoothstep(0.05, 0.5, abs(log2(lc / lb))));
  }
  // faint motes where the masonry turns to sky
  var mote = vec3f(0.0);
  if (G22.z > 0.0) {
    let q = si.worldPos * 2.2; let cell = floor(q); let h = hash33(cell);
    let d = length(fract(q) - 0.2 - h * 0.6);
    let tw = 0.5 + 0.5 * sin(world.time.x * (0.8 + h.x * 1.5) + h.y * 40.0);
    let r = max(0.05, si.footprint * 2.2);
    mote = mix(vec3f(0.7, 0.8, 1.0), vec3f(1.0, 0.85, 0.6), h.z) * (1.0 - smoothstep(0.0, r, d)) * step(0.86, hash13(cell + 7.0)) * tw * tw * band * G22.z * (0.05 / r);
  }
  if (F2.z > 0.5 && (mode < 0.5 || F2.z > 1.5)) { return vec4f(mix(bg, c, a) + mote, 1.0); }
  return vec4f(c * a + mote, a);
}`;

const ALPHA = /* wgsl */`
fn customAlpha(uv: vec2f, color: vec4f, worldPos: vec3f, matId: u32, user: vec2f) -> f32 {
  return select(0.0, 1.0, hfField(worldPos, color.a, user.x, user.y) >= HF_CUT);
}`;

/** `early` holds the bindings known before the shared textures exist; rebind() fills in the rest. */
export async function createFade(W, early) {
  const M = W.mats, ctx = W.ctx;
  const base = surfaceShaderDef(null);
  const b = early || M.shader.bindings;
  const bindings = ['storage', 'textureArray', 'textureArray', 'textureArray', 'sampler', 'texture3d', 'texture3d'].map((type, i) => ({ type, resource: i >= 5 ? M.vol[i - 5] : b[i] }));
  const cut = base.shade.indexOf('fn customShade');
  const surface = base.surface.replace('fn customSurface(', 'fn hfSurface(') + /* wgsl */`
fn customSurface(si: SurfaceInput, s: ptr<function, Surface>) {
  hfK = hfField(si.worldPos, si.color.a, si.user.x, si.user.y);
  if (PASS_KIND == 1u) { if (hfK < HF_CUT) { (*s).alpha = 0.0; return; } }
  else if (hfK <= 0.004 || hfK > HF_CUT + 0.03) { discard; }
  hfSurface(si, s);
}`;
  let lib = '';
  try { lib = ctx.renderer.libraryWGSL({ lighting: false }); } catch { /* none */ }
  const rx = ['RX_FOG6', 'RX_FOG4', 'RX_FOG3', 'RX_CAMROOM', 'fn rxHG', 'fn rxRoomSDF'].every((t) => lib.includes(t));
  const mk = (shafts) => ctx.renderer.createShader({ name: 'halls_hfade', code: base.code + FIELD + shafts, vertex: 'fn customVertex(v: ptr<function, VertexData>) {}', surface, alpha: ALPHA, shade: base.shade.slice(0, cut) + SHADE, bindings, blend: 'premult', depthWrite: true });
  let sh = await mk(rx ? SHAFTS_RX : SHAFTS_NONE);
  if (sh.failed && rx) sh = await mk(SHAFTS_NONE);
  return { sh, rebind: () => {
    if (!sh.setBinding) return;
    const mats = W.mats;
    for (let i = 1; i <= 3; i++) sh.bindings[i] = mats.shader.bindings[i];
    sh.bindings[5] = mats.vol[0]; sh.setBinding(6, mats.vol[1]);
    if (mats.followers && !mats.followers.includes(sh)) mats.followers.push(sh);
  } };
}

/** Collects dissolving geometry in layers drawn back to front. */
export class Fader {
  constructor(room, layers = ['fadeA', 'fadeB', 'fadeC']) {
    this.room = room; this.layers = layers; this.keepers = [];
    for (const l of layers) { room.kit(l); room.kitCfg[l] = { tier: 0, shadow: false }; }
    this.k = room.kit(layers[0]);
  }
  use(i) { this.k = this.room.kit(this.layers[i]); return this.k; }
  /** Build into the current layer. o: {mode, bias, sol(x,y,z,io)->0..1 in the frame of M} */
  add(M, o, fn) {
    const k = this.k, v0 = k.vcount, r = this.room;
    if (M) k.tm(M, () => fn(k)); else fn(k);
    const mode = o.mode ?? 0, bias = o.bias ?? 0, sol = o.sol;
    k.edit(v0, (p, n, io) => {
      io.u0 = mode; io.u1 = typeof bias === 'number' ? bias : 0;
      if (sol || typeof bias === 'function') {
        let x = p[0] - r.cx, y = p[1] - r.y, z = p[2] - r.cz;
        if (M) { const dx = x - M[12], dy = y - M[13], dz = z - M[14]; x = dx * M[0] + dy * M[1] + dz * M[2]; y = dx * M[4] + dy * M[5] + dz * M[6]; z = dx * M[8] + dy * M[9] + dz * M[10]; }
        if (typeof bias === 'function') io.u1 = bias(x, y, z);
        if (sol) io.a = saturate(sol(x, y, z, io));
      }
    });
  }
  /** wall: 0 west, 1 east, 2 north, 3 south. rise<0 for a circle centred at spr. */
  keep(wall, u, sill, hw, spr, rise, solid = 1.0, halo = 3.0) { this.keepers.push([u, sill, hw, spr, rise, wall, solid, halo]); }
  finish(W, fade) {
    this.keepers.forEach((q, i) => { W.mats.X(KEEP_BASE + i * 2, q[0], q[1], q[2], q[3]); W.mats.X(KEEP_BASE + i * 2 + 1, q[4], q[5], q[6], q[7]); });
    W.mats.flushExtra();
    const room = this.room, sc = W.ctx.scene;
    for (const l of this.layers) {
      const k = room.kits[l];
      delete room.kits[l];
      if (!k.icount) continue;
      W.stats.verts += k.vcount; W.stats.tris += k.triangleCount;
      const o = { layers: 'interior', castShadow: false, lightGroup: room.gid, shader: fade.sh, shelter: false };
      const name = `halls.${room.id}.${l}`;
      const solid = sc.createMesh(k, { name: name + '.solid', shader: fade.sh, renderClass: 'cutout' });
      // both passes draw the same geometry: share its buffers
      const soft = Object.assign(Object.create(Object.getPrototypeOf(solid)), solid, { name, submeshes: solid.submeshes.map((s) => ({ ...s, renderClass: 'water', castShadow: false })) });
      sc.meshes?.add(soft);
      room.addBatch(sc.add(solid, { ...o, name: name + '.solid', renderClass: 'cutout' }), 0);
      room.addBatch(sc.add(soft, { ...o, name, renderClass: 'water' }), 0);
    }
    return this.keepers.length;
  }
}

/** Split template T at height `split`: below goes to the opaque kit, above to the fader. */
export function splitPut(k, F, M, T, split, o = {}) {
  const lo = new Kit(1024), hi = new Kit(1024);
  const parts = [lo, hi].map((q) => ({ q, map: new Int32Array(T.vcount).fill(-1) }));
  for (let i = 0; i < T.icount; i += 3) {
    const a = T.idx[i], b = T.idx[i + 1], c = T.idx[i + 2];
    const y = Math.max(T.f32[a * 16 + 1], T.f32[b * 16 + 1], T.f32[c * 16 + 1]);
    const { q, map } = parts[y <= split ? 0 : 1];
    const tri = [a, b, c].map((v) => {
      if (map[v] < 0) {
        if (q.vcount >= q.cap) q._allocV(q.cap * 2);
        q.u32.set(T.u32.subarray(v * 16, v * 16 + 16), q.vcount * 16); q.vmat[q.vcount] = T.vmat[v]; map[v] = q.vcount++;
      }
      return map[v];
    });
    q.tri(tri[0], tri[1], tri[2]);
  }
  if (lo.icount) k.tm(M, () => k.put(lo));
  if (hi.icount) F.add(M, o, (f) => f.put(hi));
}
