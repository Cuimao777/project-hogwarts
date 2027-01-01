// Translucent effects: flames, halos, smoke, light shafts, contact shadows, decals.
// One premultiplied shader serves both instanced sprites and merged static fx geometry.
import { Geo, m4, v3 } from './geo.js';
import { MeshBuilder } from '../../../engine/geometry.js';

export const SPRITE = { candle: 1, torch: 2, halo: 3, smoke: 4, fire: 5, sparkle: 6, steam: 7, orb: 8, wisp: 9 };
export const FXK = { shaft: 1, shadow: 2, glow: 3, web: 4, stain: 5, mist: 6, beam: 7, pool: 8, shadowRect: 9 };

const CODE = /* wgsl */`
@group(3) @binding(0) var<uniform> fcfg: vec4f; // x gain, y comp, z shaft gain, w 0
fn fComp() -> f32 { return mix(1.0, clamp(2.0 / max(world.world.y, 0.05), 0.25, 4.0), fcfg.y) * fcfg.x; }
fn fSoft(si: SurfaceInput, k: f32) -> f32 {
  let sd = linearDepth(sceneDepthAt(si.fragCoord));
  let d = dot(si.worldPos - view.camPos.xyz, view.camFwd.xyz);
  return saturate1((sd - d) / k);
}
fn fGroup(si: SurfaceInput) -> f32 { if (si.group == 0u) { return 1.0; } return lightGroup(si.group).a; }
fn fDay() -> vec3f { return mix(world.skyHorizon.rgb, world.skyZenith.rgb, 0.3) * world.skyZenith.w; }
`;

const VERT = /* wgsl */`
fn customVertex(v: ptr<function, VertexData>) {
  let kind = i32((*v).instParams.x + 0.5);
  if (kind == 0) {
    // static fx: shafts sway very slightly
    return;
  }
  let M = (*v).model; let o = M[3].xyz;
  let sx = length(M[0].xyz); let sy = length(M[1].xyz);
  let q = (*v).localPos.xy; // x -1..1, y 0..1
  let toC = view.camPos.xyz - o; let dist = length(toC); let tc = toC / max(dist, 1e-4);
  var right = normalize(cross(vec3f(0, 1, 0), tc) + vec3f(1e-5, 0, 0));
  var up = vec3f(0, 1, 0);
  var p: vec3f;
  let seed = (*v).instParams.y;
  if (kind == 3 || kind == 6 || kind == 8) {
    right = view.camRight.xyz; up = view.camUp.xyz;
    var s = sx;
    if (kind == 3) { s = max(sx, dist * 0.012); }
    p = o + (right * q.x + up * (q.y * 2.0 - 1.0)) * s + tc * min(s * 0.5, dist * 0.5) * select(0.0, 1.0, kind == 3);
  } else {
    // tilt toward camera when seen from steep angles
    let tilt = smoothstep(0.5, 0.95, abs(tc.y));
    up = normalize(mix(vec3f(0, 1, 0), view.camUp.xyz, tilt));
    var w = sx; var sway = 0.0;
    let t = world.time.x;
    if (kind <= 2) { sway = (sin(t * 5.0 + seed * 40.0) * 0.08 + sin(t * 11.3 + seed * 17.0) * 0.05) * q.y * q.y; w = max(sx, dist * 0.004); }
    if (kind == 4 || kind == 7 || kind == 9) { sway = sin(t * 0.7 + seed * 20.0 + q.y * 3.0) * 0.25 * q.y; }
    p = o + right * (q.x + sway) * w + up * q.y * sy;
  }
  (*v).worldPos = p;
  (*v).uv = q;
}`;

const SURF = `fn customSurface(si: SurfaceInput, s: ptr<function, Surface>) {}`;

const SHADE = /* wgsl */`
fn fireRamp(h: f32) -> vec3f { return mix(mix(vec3f(0.5, 0.05, 0.0), vec3f(1.0, 0.38, 0.06), smoothstep(0.0, 0.5, h)), vec3f(1.0, 0.82, 0.5), smoothstep(0.5, 1.0, h)); }
fn customShade(si: SurfaceInput, s: Surface) -> vec4f {
  let kind = i32(si.instParams.x + 0.5);
  let t = world.time.x; let comp = fComp();
  let uv = si.uv;
  if (kind > 0) {
    let seed = si.instParams.y; var I = si.instParams.z;
    let floorK = si.instParams.w;
    let g = max(fGroup(si), floorK);
    if (g < 0.01 || I <= 0.0) { discard; }
    let tint = si.color.rgb;
    let near = smoothstep(0.15, 0.6, si.dist);
    switch kind {
      case 1: { // candle
        let y = uv.y; let x = uv.x + sin(t * 9.0 + seed * 30.0 + y * 4.0) * 0.08 * y;
        let w = 0.55 * sin(PI * pow(saturate1(y), 0.6)) * (1.0 - y * 0.5);
        let d = abs(x) / max(w, 1e-3);
        let a = (1.0 - smoothstep(0.4, 1.0, d)) * smoothstep(0.0, 0.12, y);
        let core = (1.0 - smoothstep(0.0, 0.8, d)) * (1.0 - smoothstep(0.3, 0.9, y));
        var c = fireRamp(0.35 + core * 0.65) * a;
        c += vec3f(0.1, 0.15, 0.6) * a * (1.0 - smoothstep(0.05, 0.25, y)) * 0.5;
        let fl = 0.9 + 0.1 * sin(t * 13.0 + seed * 50.0);
        return vec4f(c * tint * I * 6.0 * fl * saturate1(g * 3.0) * comp, 0.0);
      }
      case 2, 5: { // torch / hearth fire
        let y = uv.y; let big = kind == 5;
        let sp = select(1.6, 1.1, big);
        let n1 = tnoise(vec2f(uv.x * 0.35 + seed * 7.0, y * 0.45 - t * sp * 0.35)).r;
        let n2 = tnoise(vec2f(uv.x * 0.8 + seed * 3.0, y * 0.9 - t * sp * 0.6)).g;
        let n = n1 * 0.65 + n2 * 0.35;
        let x = uv.x + (n - 0.5) * 0.9 * y;
        var body: f32;
        if (big) { let n3 = tnoise(vec2f(uv.x * 1.3 + seed, y * 0.5 - t * 0.55)).r; body = (1.0 - smoothstep(0.2, 1.0, abs(x))) * pow(1.0 - y, 1.3); body *= 0.35 + 1.3 * smoothstep(0.3, 0.7, n3); }
        else { let w = 0.75 * sin(PI * pow(saturate1(y * 0.9 + 0.1), 0.7)); body = saturate1(1.0 - abs(x) / max(w, 0.05)) * (1.0 - y * 0.8); }
        let h = saturate1(body * 1.5 - (1.0 - n) * (0.5 + y * 1.3) + 0.1);
        let a = smoothstep(0.02, 0.3, h) * smoothstep(0.0, 0.1, y);
        var soft = 1.0; if (big) { soft = fSoft(si, 0.15); }
        return vec4f(fireRamp(h) * tint * a * I * 5.0 * saturate1(g * 3.0) * comp * soft * near, 0.0);
      }
      case 3: { // halo
        let q = vec2f(uv.x, uv.y * 2.0 - 1.0); let r = length(q);
        let a = exp(-r * r * 6.0) * 0.5 + exp(-r * r * 30.0) * 0.5;
        let fl = 0.92 + 0.08 * sin(t * 8.0 + seed * 60.0);
        return vec4f(tint * a * (1.0 - smoothstep(0.7, 1.0, r)) * I * g * fl * comp * fSoft(si, 0.4) * near, 0.0);
      }
      case 8: { // orb
        let q = vec2f(uv.x, uv.y * 2.0 - 1.0); let r = length(q);
        let n = tnoise(q * 0.3 + vec2f(t * 0.05, seed)).r;
        let a = exp(-r * r * 5.0) * (0.6 + 0.8 * n) + (1.0 - smoothstep(0.0, 0.25, r));
        return vec4f(tint * a * (1.0 - smoothstep(0.7, 1.0, r)) * I * g * comp, 0.0);
      }
      case 4, 7, 9: { // smoke column / steam / wisp
        let y = uv.y;
        let sp = select(0.12, 0.2, kind == 7);
        let n1 = tnoise(vec2f(uv.x * 0.25 + seed * 5.0, y * 0.5 - t * sp)).r;
        let n2 = tnoise(vec2f(uv.x * 0.6 - seed * 3.0 + n1 * 0.3, y * 1.1 - t * sp * 1.7)).g;
        let w = mix(0.25, 0.85, y);
        let x = uv.x + (n1 - 0.5) * 0.8 * y;
        var a = (1.0 - smoothstep(w * 0.2, w, abs(x))) * smoothstep(0.0, 0.15, y) * (1.0 - smoothstep(0.45, 1.0, y));
        a *= smoothstep(0.3, 0.75, n1 * 0.6 + n2 * 0.5);
        a *= si.color.a * fSoft(si, 0.3) * smoothstep(0.3, 1.5, si.dist) * (1.0 - smoothstep(0.8, 1.0, abs(uv.x)));
        if (kind == 9) { return vec4f(tint * a * I * g * comp * (1.0 - y * 0.6), 0.0); }
        let c = tint * I * comp * (0.4 + 0.6 * g);
        return vec4f(c * a, a);
      }
      case 6: { // sparkles
        let q = vec2f(uv.x, uv.y * 2.0 - 1.0);
        var acc = 0.0;
        for (var i = 0; i < 10; i++) {
          let h = hash22(vec2f(f32(i), seed * 91.0));
          let ph = fract(t * (0.15 + h.x * 0.2) + h.y);
          let c = vec2f((h.x - 0.5) * 1.5 + sin(t + h.y * 9.0) * 0.1, ph * 1.8 - 0.9);
          let d = length(q - c);
          acc += exp(-d * d * 900.0) * sin(ph * PI) * (0.5 + 0.5 * sin(t * 6.0 + h.x * 30.0));
        }
        return vec4f(tint * acc * I * 4.0 * g * comp, 0.0);
      }
      default: { return vec4f(0.0); }
    }
  }
  // ---- static fx. extra.y*... kind in si.user.y ; si.extra: x strength
  let k = i32(si.mat.params.x + 0.5);
  let str = si.color.a; let tint = si.color.rgb;
  switch k {
    case 1, 7: { // light shaft: uv.x across 0..1, uv.y along 0..1. si.user.x packs nothing; normal = facing of card
      let day = world.groundColor.w;
      var src: vec3f;
      if (k == 1) {
        let sun = world.lightColor.rgb * (1.0 - world.weather.x * 0.5);
        // si.extra.zw encode outward window normal
        let wn = vec2f(si.extra.z, si.extra.w) * 2.0 - 1.0;
        let facing = saturate1(dot(normalize(world.lightDir.xz + 1e-5), wn) * 1.5 + 0.2);
        src = sun * (0.25 + 0.75 * facing) * 0.05 + fDay() * 0.05 * day;
        src *= fcfg.z;
        src += vec3f(0.5, 0.6, 0.9) * world.lightning.x * 0.1;
      } else { src = vec3f(0.05) * max(fGroup(si), si.extra.y) * comp; }
      let edge = smoothstep(0.0, 0.3, uv.x) * smoothstep(1.0, 0.7, uv.x);
      let along = smoothstep(0.0, 0.08, uv.y) * pow(1.0 - saturate1(uv.y), 1.5);
      let rays = 0.55 + 0.9 * tnoise(vec2f(uv.x * 0.6 + si.worldPos.x * 0.01, t * 0.004)).r * (0.6 + 0.8 * tnoise(vec2f(uv.x * 2.3, 0.3 + t * 0.01)).g);
      let dust = 0.75 + 0.5 * tnoise3(si.worldPos * 0.08 + vec3f(t * 0.01, -t * 0.006, 0.0)).r;
      let graze = smoothstep(0.05, 0.5, abs(dot(si.normal, si.V)));
      let a = edge * along * rays * dust * graze * str * fSoft(si, 1.5) * smoothstep(0.5, 4.0, si.dist);
      return vec4f(src * tint * a, 0.0);
    }
    case 2: { // round contact shadow
      let r = length(uv * 2.0 - 1.0); let a = (1.0 - smoothstep(0.2, 1.0, r)) * str;
      return vec4f(0, 0, 0, a * a * (3.0 - 2.0 * a) );
    }
    case 9: { // rect contact shadow; uv in -1..1 scaled; extra.zw = softness fraction
      let q = abs(uv * 2.0 - 1.0); let sf = max(si.extra.zw, vec2f(0.02));
      let e = smoothstep(vec2f(0.0), sf, 1.0 - q);
      return vec4f(0, 0, 0, e.x * e.y * str);
    }
    case 3: { // additive glow card
      let r = length(uv * 2.0 - 1.0); let a = exp(-r * r * 4.0) * (1.0 - smoothstep(0.6, 1.0, r));
      return vec4f(tint * a * str * 2.0 * max(fGroup(si), si.extra.y) * comp, 0.0);
    }
    case 8: { // light pool on floor from a window (fake bounce)
      let q = uv * 2.0 - 1.0; let a = (1.0 - smoothstep(0.2, 1.0, abs(q.x))) * (1.0 - smoothstep(0.0, 1.0, abs(q.y)));
      return vec4f((fDay() * 0.12 + world.lightColor.rgb * 0.01) * tint * a * str, 0.0);
    }
    case 4: { // cobweb in a corner: uv origin at the corner
      let r = length(uv); let ang = atan2(uv.y, uv.x);
      let spokes = 7.0; let sa = ang / (PI * 0.5) * spokes; let fs = abs(fract(sa) - 0.5);
      let px = max(si.footprint * 1.5, 0.004);
      let spoke = 1.0 - smoothstep(0.0, px * 1.5 / max(r, 0.05) * 4.0 + 0.01, 0.5 - fs);
      let rr = r * 9.0 + fs * fs * 1.5; let ring = 1.0 - smoothstep(0.0, px * 14.0 + 0.04, abs(fract(rr) - 0.5) );
      let ringm = 1.0 - smoothstep(0.02, 0.06 + px * 12.0, min(fract(rr), 1.0 - fract(rr)));
      let holes = smoothstep(0.35, 0.6, tnoise(uv * 0.7 + si.worldPos.xy * 0.1).r);
      let a = max(spoke, ringm * holes) * (1.0 - smoothstep(0.6, 1.0, r)) * str * 0.5 * saturate1(1.5 - si.footprint * 60.0);
      let c = tint * (0.12 + 0.2 * fGroup(si)) * comp + fDay() * 0.05;
      return vec4f(c * a + vec3f(ring * 0.0), a);
    }
    case 5: { // stain / grime decal
      let q = uv * 2.0 - 1.0; let n = tnoise(si.worldPos.xz * 0.4 + si.worldPos.y * 0.3).r;
      let a = saturate1((1.0 - length(q)) * 1.8 - (1.0 - n) * 0.9) * str;
      return vec4f(tint * a * 0.05 * comp, a);
    }
    case 6: { // ground mist
      let q = uv * 2.0 - 1.0;
      let n = tnoise(si.worldPos.xz * 0.05 + vec2f(t * 0.006, t * 0.004)).r * 0.6 + tnoise(si.worldPos.xz * 0.13 - vec2f(t * 0.01, 0.0)).g * 0.4;
      let a = saturate1((n - 0.3) * 2.0) * (1.0 - smoothstep(0.5, 1.0, max(abs(q.x), abs(q.y)))) * str * fSoft(si, 0.8) * smoothstep(0.5, 3.0, si.dist);
      return vec4f(tint * a * 0.25 * comp, a * 0.6);
    }
    default: { return vec4f(0.0); }
  }
}`;

let fxIds = {};
export const fxMat = (k) => fxIds[k] ?? 0;

export async function createFx(ctx) {
  const cfg = new Float32Array([1, 0.3, 1, 0]);
  const buf = ctx.gpu.createBuffer({ label: 'interiors.fxcfg', data: cfg, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  const shader = await ctx.renderer.createShader({ name: 'interiors_fx', code: CODE, bindings: [{ type: 'uniform', resource: buf }], vertex: VERT, surface: SURF, shade: SHADE });
  const reg = (n, k) => ctx.materials.register('int_fx_' + n, { shader, renderClass: 'transparent', doubleSided: true, castShadow: false, params: [k, 0, 0, 0], color: [1, 1, 1], interior: true });
  for (const [n, k] of Object.entries(FXK)) fxIds[n] = reg(n, k);
  const spriteMat = reg('sprite', 0);
  // sprite quad
  const q = new MeshBuilder(8); q.mat = spriteMat;
  const a = q.vertex(-1, 0, 0, 0, 0, 1, -1, 0); q.vertex(1, 0, 0, 0, 0, 1, 1, 0); q.vertex(1, 1, 0, 0, 0, 1, 1, 1); q.vertex(-1, 1, 0, 0, 0, 1, -1, 1);
  q.quadIdx(a, a + 1, a + 2, a + 3);
  return { shader, cfg, setCfg(i, v) { cfg[i] = v; ctx.gpu.write(buf, cfg); }, spriteMesh: q, spriteMat };
}

/** Builder for merged static fx. Shares transforms with its parent Geo through `follow`. */
export class FxGeo extends Geo {
  constructor(cap = 1024) { super(cap); }
  k(name, r = 1, g = 1, b = 1, a = 1) { this.mat = fxMat(name); this.color(r, g, b, a); this.extra(1, 0, 0, 0); this.group = 0; return this; }
  _q(p, n, uv = [[0, 0], [1, 0], [1, 1], [0, 1]]) { const b = this.vcount; for (let i = 0; i < 4; i++) this.vertex(p[i][0], p[i][1], p[i][2], n[0], n[1], n[2], uv[i][0], uv[i][1]); this.quadIdx(b, b + 1, b + 2, b + 3); return this; }
  /** Soft contact shadow under an object of footprint w x d centred at (x,y,z). */
  shadow(x, y, z, w, d, a = 0.5, soft = 0.25, yaw = 0) {
    this.k('shadowRect', 0, 0, 0, a);
    const W = w + soft * 2, D = d + soft * 2;
    this.extra(1, 0, Math.min(1, (soft * 2.2) / (W / 2)), Math.min(1, (soft * 2.2) / (D / 2)));
    const c = Math.cos(yaw), s = Math.sin(yaw), P = (u, v) => [x + u * c + v * s, y + 0.012, z - u * s + v * c];
    return this._q([P(-W / 2, -D / 2), P(W / 2, -D / 2), P(W / 2, D / 2), P(-W / 2, D / 2)], [0, 1, 0]);
  }
  blob(x, y, z, r, a = 0.5) { this.k('shadow', 0, 0, 0, a); return this._q([[x - r, y + 0.012, z - r], [x + r, y + 0.012, z - r], [x + r, y + 0.012, z + r], [x - r, y + 0.012, z + r]], [0, 1, 0]); }
  stain(x, y, z, r, a = 0.5, col = [0, 0, 0]) { this.k('stain', col[0], col[1], col[2], a); return this._q([[x - r, y + 0.01, z - r], [x + r, y + 0.01, z - r], [x + r, y + 0.01, z + r], [x - r, y + 0.01, z + r]], [0, 1, 0]); }
  /** Vertical stain on local XY wall plane. */
  wallStain(x, y, z, w, h, a = 0.5, col = [0, 0, 0]) { this.k('stain', col[0], col[1], col[2], a); return this._q([[x - w / 2, y - h / 2, z], [x + w / 2, y - h / 2, z], [x + w / 2, y + h / 2, z], [x - w / 2, y + h / 2, z]], [0, 0, 1]); }
  /** Additive glow on a plane. n = plane normal. */
  glow(p, r, n, col = [1, 0.6, 0.3], a = 0.5, group = 0, minK = 0) {
    this.k('glow', col[0], col[1], col[2], a); this.extra(1, minK, 0, 0); if (group) this.lightGroup(group);
    const t = v3.norm(v3.cross(n, Math.abs(n[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0])), b = v3.cross(n, t);
    const P = (u, v) => v3.mad(v3.mad(p, t, u * r), b, v * r);
    return this._q([P(-1, -1), P(1, -1), P(1, 1), P(-1, 1)], n);
  }
  mist(x, y, z, w, d, col = [0.6, 0.7, 0.8], a = 0.5) { this.k('mist', col[0], col[1], col[2], a); return this._q([[x - w / 2, y, z - d / 2], [x + w / 2, y, z - d / 2], [x + w / 2, y, z + d / 2], [x - w / 2, y, z + d / 2]], [0, 1, 0]); }
  pool(x, y, z, w, d, a = 0.5, col = [1, 1, 1]) { this.k('pool', col[0], col[1], col[2], a); return this._q([[x - w / 2, y + 0.015, z - d / 2], [x + w / 2, y + 0.015, z - d / 2], [x + w / 2, y + 0.015, z + d / 2], [x - w / 2, y + 0.015, z + d / 2]], [0, 1, 0]); }
  /** Cobweb spanning from corner c along unit vectors u and v. */
  web(c, u, v, r = 0.6, a = 0.8) { this.k('web', 0.8, 0.8, 0.8, a); const n = v3.norm(v3.cross(u, v)); return this._q([c, v3.mad(c, u, r), v3.mad(v3.mad(c, u, r), v, r), v3.mad(c, v, r)], n); }
  /**
   * Volumetric-looking shaft from an opening. c = centre of opening, right = half-width vector, up = half-height vector,
   * dir = full travel vector. o.kind 'shaft' (daylight, needs o.out = outward [x,z] in local) or 'beam' (artificial).
   */
  shaft(c, right, up, dir, o = {}) {
    const kind = o.kind || 'shaft', col = o.color || [1, 0.95, 0.85], a = o.a ?? 0.6, spread = o.spread ?? 1.25, n = o.layers ?? 5;
    this.k(kind, col[0], col[1], col[2], a);
    if (kind === 'shaft') { const w = this.xfDir(o.out?.[0] ?? -dir[0], 0, o.out?.[1] ?? -dir[2]); const l = Math.hypot(w[0], w[2]) || 1; this.extra(1, 0, (w[0] / l) * 0.5 + 0.5, (w[2] / l) * 0.5 + 0.5); }
    else { this.extra(1, o.minK ?? 0, 0, 0); if (o.group) this.lightGroup(o.group); }
    const end = v3.add(c, dir);
    const card = (axis, offAxis, f) => {
      const s0 = v3.mad(c, offAxis, f), s1 = v3.mad(end, offAxis, f * spread);
      const nn = v3.norm(v3.cross(axis, dir));
      this._q([v3.mad(s0, axis, -1), v3.mad(s0, axis, 1), v3.mad(s1, axis, spread), v3.mad(s1, axis, -spread)], nn);
    };
    for (let i = 0; i < n; i++) { const f = n === 1 ? 0 : (i / (n - 1)) * 1.6 - 0.8; card(right, up, f); }
    const m = Math.max(2, n - 2);
    for (let i = 0; i < m; i++) { const f = (i / (m - 1)) * 1.4 - 0.7; card(up, right, f); }
    return this;
  }
}
