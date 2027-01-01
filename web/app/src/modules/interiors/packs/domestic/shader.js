// Derived shaders for the domestic pack: licking hearth flames, fire-lit brick, glowing embers, crackling
// and the packed earth of the Hufflepuff tunnels. Every material keeps a plain fallback if these fail.
import { defineMat, MATS } from '../../lib.js';

export const LIVE = { surf: false, fx: false, U: new Float32Array(16).fill(1), buf: null, ctx: null };
/** Gain of one fire (slot 1..15; slot 0 is always lit). */
export function setFire(i, v) { if (!i || Math.abs(LIVE.U[i] - v) < 0.01) return; LIVE.U[i] = v; if (LIVE.buf) LIVE.ctx.gpu.write(LIVE.buf, LIVE.U); }

defineMat('domestic_flame', null, [1, 0.5, 0.2], { mode: 'glassT', rough: 1, opacity: 0, cls: 'transparent' });
defineMat('domestic_vapour', null, [1, 1, 1], { mode: 'glassT', rough: 1, opacity: 0, cls: 'transparent' });
defineMat('domestic_log', 'bark', [0.03, 0.026, 0.024], { rough: 0.95, size: 0.8 });
defineMat('domestic_crackle', 'leather', [0.85, 0.85, 0.85], { rough: 0.42, size: 0.5, bump: 0.3, spec: 0.5 });
defineMat('domestic_firemouth', 'rock', [0.03, 0.03, 0.03], { mode: 'coals', emit: 2.0, size: 0.5, rough: 0.9 });

const COMMON = /* wgsl */`
@group(3) @binding(6) var<storage, read> dmU: array<f32>;
fn dmFire(slot: f32) -> f32 { return dmU[min(u32(max(slot, 0.0) + 0.5), 15u)]; }
fn dmRamp(t: f32) -> vec3f {
  let x = saturate1(t);
  var c = mix(vec3f(0.4, 0.03, 0.0), vec3f(1.0, 0.26, 0.025), smoothstep(0.0, 0.35, x));
  c = mix(c, vec3f(1.0, 0.56, 0.14), smoothstep(0.3, 0.72, x));
  c = mix(c, vec3f(1.0, 0.8, 0.46), smoothstep(0.78, 1.0, x));
  return c * (x * x * 1.25 + x * 0.12);
}
`;

const CODE = /* wgsl */`
fn dmTex(uv: vec2f, layer: i32, size: f32, fp: f32) -> vec4f {
  let lod = max(log2(max(fp * 1024.0 / size, 1e-4)) - 0.3, 0.0);
  let A = textureSampleLevel(itexA, ismp, vec2f(uv.x, -uv.y) / size, layer, lod);
  return vec4f(A.rgb * A.rgb * 2.0, A.a);
}
fn dmTexB(uv: vec2f, layer: i32, size: f32, fp: f32) -> vec4f {
  let lod = max(log2(max(fp * 1024.0 / size, 1e-4)) - 0.3, 0.0);
  return textureSampleLevel(itexB, ismp, vec2f(uv.x, -uv.y) / size, layer, lod);
}
// clods of packed earth, in metres
fn dmClod(p: vec3f, fine: f32) -> f32 {
  let a = tnoise3(p * 0.55);
  let b = tnoise3(p * 1.9 + (a.r - 0.5) * 0.4);
  return a.r * 0.55 + b.g * 0.33 + (b.b * 0.5 + b.a * 0.5) * 0.12 * fine + (1.0 - fine) * 0.06;
}
`;

const SURF = /* wgsl */`
    case 60u: { // fire-lit brickwork: vertex red carries the heat reaching this point
      let heat = saturate1((si.color.r - 0.08) / 0.92);
      let uv = si.uv;
      let A = dmTex(uv, 13, 2.2, si.footprint);
      let B = dmTexB(uv, 13, 2.2, si.footprint);
      let g = dmFire(si.user.y);
      let along = wp.x + wp.z;
      let n1 = tnoise(vec2f(along * 0.16, wp.y * 0.12 - t * 0.22)).r;
      let n2 = tnoise(vec2f(along * 0.45 + 0.3, wp.y * 0.3 - t * 0.4)).g;
      let soot = tnoise(vec2f(along * 0.3, wp.y * 0.08) + 0.6).r;
      let fl = 0.72 + (n1 - 0.5) * 1.6 + (n2 - 0.5) * 0.7 + 0.08 * sin(t * 9.0 + along * 1.3);
      let mortar = 1.0 - smoothstep(0.6, 0.95, B.a);
      var base = vec3f(0.2, 0.085, 0.05) * A.rgb;
      base = mix(base, vec3f(0.022, 0.018, 0.016) * A.rgb, saturate1(0.75 - heat * 0.9 + (soot - 0.5) * 1.6));
      (*s).albedo = base * m.params2.z;
      (*s).normal = perturbNormal(si, (B.rg - 0.5) * 6.0 * 0.8);
      (*s).roughness = 0.95; (*s).specular = 0.15; (*s).ao = si.extra.x * B.a;
      let k = heat * heat * max(fl, 0.3) * g;
      let glowc = mix(vec3f(1.0, 0.22, 0.04), vec3f(1.0, 0.42, 0.1), heat);
      (*s).emissive = (base * glowc * k * 5.0 + vec3f(1.0, 0.2, 0.03) * mortar * smoothstep(0.55, 1.0, heat) * (0.4 + n2) * 0.5 * g) * em * iComp();
    }
    case 61u: { // bed of embers (params2.y = 0) or charring log (1)
      let g = dmFire(si.user.y);
      let heat = si.color.r * (0.25 + 0.75 * min(g, 1.0)) * max(g, 1.0);
      let q = select(wp.xz, vec2f(wp.x + wp.z, wp.y), abs(si.normal.y) < 0.5);
      let breathe = tnoise(q * 0.35 + vec2f(t * 0.03, t * 0.02)).r;
      let pulse = 0.55 + (breathe - 0.5) * 2.4;
      var e: f32; var alb: vec3f;
      if (m.params2.y < 0.5) {
        let w = tnoise(q * 0.8).rg - 0.5;
        let v = voronoi2(q * 16.0 + w * 2.0);
        let v2 = tnoise(q * 2.1 + 0.4);
        let lump = smoothstep(0.0, 0.45, v.y);
        let hot = saturate1(heat * pulse * (0.35 + v.z * 1.1));
        e = hot * (0.35 + 0.65 * lump) * (0.55 + 0.9 * v2.g) + (1.0 - lump) * heat * 0.25;
        e *= smoothstep(0.1, 0.5, heat);
        alb = mix(vec3f(0.03, 0.026, 0.024), vec3f(0.12, 0.11, 0.1), lump * (1.0 - hot) * (0.4 + 0.6 * v.z));
        (*s).normal = normalize(si.normal + vec3f(w.x, 0.0, w.y) * 1.2);
      } else {
        let uv = si.uv;
        let B = dmTexB(uv * vec2f(1.0, 0.8), 30, 0.7, si.footprint);
        let chk = voronoi2(vec2f(uv.x * 22.0, uv.y * 12.0));
        let crack = (1.0 - smoothstep(0.0, 0.16, chk.y)) * 0.8 + (1.0 - smoothstep(0.15, 0.5, B.b)) * 0.5;
        let under = saturate1(0.55 - si.normal.y * 0.6);
        let hot = saturate1(heat * pulse * (0.35 + under));
        e = crack * hot * 0.9 + smoothstep(0.7, 1.0, chk.z) * hot * 0.5 + under * hot * 0.2;
        alb = mix(vec3f(0.02, 0.018, 0.017), vec3f(0.13, 0.12, 0.11), smoothstep(0.5, 0.9, B.b) * saturate1(si.normal.y) * 0.6);
        (*s).normal = perturbNormal(si, (B.rg - 0.5) * 6.0);
      }
      (*s).albedo = alb; (*s).roughness = 0.95; (*s).specular = 0.2;
      (*s).emissive = dmRamp(e * 0.85) * em * iComp();
    }
    case 62u: { // roasted crackling, in the object's own frame
      let p = si.localPos * m.params2.y;
      let a = tnoise3(p * 1.6); let b = tnoise3(p * 6.0 + 0.3); let c = tnoise3(p * 17.0);
      let blister = smoothstep(0.55, 0.85, c.b) * detailFade(si, 0.012);
      let burnt = smoothstep(0.5, 0.85, a.r * 0.6 + b.g * 0.4);
      var col = si.color.rgb * m.baseColor.rgb * (0.75 + 0.5 * b.r);
      col = mix(col, col * vec3f(0.55, 0.42, 0.36), burnt * 0.7);
      col = mix(col, col * vec3f(1.25, 1.1, 0.9), blister * 0.5);
      (*s).albedo = col;
      (*s).normal = normalize(si.normal + (b.rgb - 0.5) * 0.2 + (c.rgb - 0.5) * 0.2 * detailFade(si, 0.02));
      (*s).roughness = mix(0.45, 0.65, burnt) - blister * 0.08;
      (*s).specular = 0.3;
      (*s).emissive = vec3f(0.0);
    }
    case 63u: { // packed earth. extra.w = moss, extra.z = trodden path. params2.y = 1 on floors
      let floorK = m.params2.y;
      let fp = si.footprint;
      let fine = saturate1(1.0 - fp * 45.0);
      let big = tnoise3(wp * 0.11);
      let mid = tnoise3(wp * 0.42 + 0.37);
      // wavy strata of clay and loam
      let sy = wp.y * 2.2 + (big.r - 0.5) * 5.0 + (mid.g - 0.5) * 1.2;
      let band = (0.5 + 0.5 * sin(sy * 1.7)) * 0.6 + (0.5 + 0.5 * sin(sy * 4.3 + 1.0)) * 0.4;
      let clod = dmClod(wp, fine);
      let grit = tnoise3(wp * 7.0 + 0.1);
      var col = m.baseColor.rgb;
      col = mix(col, m.color2.rgb, smoothstep(0.35, 0.75, big.g * 0.6 + band * 0.4 * (1.0 - floorK) + mid.r * 0.4 * floorK));
      col *= max(0.3, 0.75 + 0.45 * mid.r + (clod - 0.5) * 0.8);
      col *= 1.0 + (grit.r - 0.5) * 0.55 * fine + (grit.a - 0.45) * 0.25 * fine;
      // sparse, half-buried flints
      let st = tnoise3(wp * 1.3 + (mid.rgb - 0.5) * 0.3);
      let flint = smoothstep(0.74, 0.8, st.b) * smoothstep(0.5, 0.65, big.r + (mid.g - 0.5));
      col = mix(col, col * vec3f(1.25, 1.25, 1.3) * (0.8 + 0.4 * grit.g), flint * 0.5);
      // hair roots
      let rq = wp * vec3f(0.5, 0.28, 0.5) + (mid.rgb - 0.5) * 0.5;
      let rn = tnoise3(rq).g;
      let root = (1.0 - smoothstep(0.0, 0.018 + fp * 0.6, abs(rn - 0.5))) * smoothstep(0.55, 0.7, tnoise3(wp * 0.23 + 0.7).r) * (1.0 - floorK) * fine;
      col = mix(col, vec3f(0.2, 0.14, 0.09), root * 0.4);
      col *= si.color.rgb;
      // worn, smoother path
      let worn = si.extra.z;
      col = mix(col, col * vec3f(1.12, 1.1, 1.08), worn * 0.6);
      // moss creeping up from the foot
      let mm = smoothstep(0.4, 0.65, si.extra.w * 0.8 + (mid.g - 0.5) * 0.6 + (clod - 0.5) * 0.8 + (grit.r - 0.5) * 0.3) * smoothstep(0.05, 0.3, si.extra.w);
      let mc = mix(vec3f(0.035, 0.05, 0.014), vec3f(0.085, 0.105, 0.03), saturate1(grit.g * 0.8 + mid.r * 0.4 - 0.1)) * (0.6 + clod * 0.8);
      (*s).albedo = mix(col, mc, mm * 0.75);
      // relief
      let e = 0.03;
      let h0 = clod;
      let grad = vec3f(dmClod(wp + vec3f(e, 0.0, 0.0), fine), dmClod(wp + vec3f(0.0, e, 0.0), fine), dmClod(wp + vec3f(0.0, 0.0, e), fine)) - h0;
      let gt = grad - si.normal * dot(grad, si.normal);
      let amp = m.params2.z * (1.0 - worn * 0.6) * (0.4 + 0.6 * saturate1(1.0 - fp * 20.0));
      (*s).normal = normalize(si.normal - gt * amp + (grit.rgb - 0.5) * 0.22 * fine * (1.0 - worn * 0.5));
      (*s).roughness = mix(0.96, 0.82, worn);
      (*s).specular = 0.25;
      (*s).ao = si.extra.x * mix(0.82, 1.0, smoothstep(0.35, 0.6, clod));
      (*s).emissive = vec3f(0.0);
    }
    default: {}`;

// ---------------------------------------------------------------- flames and vapour
// Flames: uv in metres (x along, y up); extra = (envelope, height 0..1, seed, scale/2); user.y = fire slot.
// Vapour: camera-facing column. uv = (-1..1, 0..1); extra = (half width/4, height/8, seed, slot/15); user.y unused.
const FXV = /* wgsl */`
fn customVertex(v: ptr<function, VertexData>) {
  if ((*v).instParams.x > 0.5) { (*v).user.x = (*v).instParams.x; }
  if ((*v).user.y > 99.0) {
    let hw = (*v).extra.x * 4.0; let h = (*v).extra.y * 8.0; let q = (*v).uv;
    let ax = (*v).worldNormal;
    let c = (*v).worldPos - ax * q.x * hw - vec3f(0.0, q.y * h, 0.0);
    let toC = view.camPos.xyz - c;
    let right = normalize(cross(vec3f(0, 1, 0), toC) + vec3f(1e-5, 0, 0));
    let t = world.time.x; let seed = (*v).extra.z * 20.0;
    let sway = (sin(t * 0.6 + seed + q.y * 2.5) * 0.18 + sin(t * 1.1 + seed * 1.7) * 0.06) * q.y;
    (*v).worldPos = c + right * (q.x + sway) * hw + vec3f(0.0, q.y * h, 0.0);
    (*v).worldNormal = normalize(toC);
  }
}`;
const FXS = /* wgsl */`fn customSurface(si: SurfaceInput, s: ptr<function, Surface>) { i_room = u32(max(si.user.x, 0.0) + 0.5); }`;
const FXC = /* wgsl */`
fn dmSoft(si: SurfaceInput, k: f32) -> f32 {
  let sd = linearDepth(sceneDepthAt(si.fragCoord));
  let d = dot(si.worldPos - view.camPos.xyz, view.camFwd.xyz);
  return saturate1((sd - d) / k);
}
fn customShade(si: SurfaceInput, s: Surface) -> vec4f {
  let kind = i32(si.mat.params.z + 0.5);
  let t = world.time.x;
  let comp = iComp();
  if (kind == 2) { // vapour
    let uv = si.uv; let y = uv.y; let seed = si.extra.z;
    let hw = si.extra.x * 4.0; let h = si.extra.y * 8.0;
    let g = dmFire(floor(si.extra.w * 15.0 + 0.5));
    let sc = 0.5 / max(hw, 0.25);
    let p = vec2f(uv.x * hw, y * h) * sc;
    let q = vec3f(p.x * 0.35 + seed * 3.1, p.y * 0.28 - t * 0.09, seed * 1.7 + t * 0.015);
    let w = tnoise3(q * 0.7).rg - 0.5;
    let a1 = tnoise3(q + vec3f(w * 0.35, 0.0));
    let a2 = tnoise3(q * 2.4 + vec3f(a1.g * 0.3, -t * 0.05, 0.4));
    let n = a1.r * 0.62 + a2.g * 0.38;
    let wd = mix(0.35, 0.95, sqrt(y));
    let x = uv.x + w.x * 0.9 * (0.3 + y);
    var a = (1.0 - smoothstep(wd * 0.15, wd, abs(x))) * smoothstep(0.0, 0.18, y) * (1.0 - smoothstep(0.35, 1.0, y));
    a *= saturate1((n - 0.36) * 2.6) * (1.0 - smoothstep(0.75, 1.0, abs(uv.x)));
    a *= si.color.a * g * dmSoft(si, 0.35) * smoothstep(0.4, 1.8, si.dist);
    return vec4f(si.color.rgb * a * si.mat.emissive.a * comp * (1.0 - y * 0.5), a * 0.35);
  }
  // flames
  let g = dmFire(si.user.y);
  if (g < 0.01) { return vec4f(0.0); }
  let env = si.extra.x; let seed = si.extra.z * 13.0; let sc = max(si.extra.w * 2.0, 0.1);
  let boost = max(g - 1.0, 0.0);
  let y = si.extra.y;
  let yy = y / (clamp(env, 0.05, 1.0) * (0.82 + boost * 0.18) * mix(0.4, 1.0, min(g, 1.0)));
  let p = si.uv / sc;
  let q = vec2f(p.x * 0.3 + seed, p.y * 0.2 - t * 0.32 + seed * 0.37);
  let w1 = tnoise(q * 0.8 + vec2f(0.0, t * 0.05)).rg - 0.5;
  let n1 = tnoise(q + w1 * 0.2 * (0.5 + y)).r;
  let n2 = tnoise(q * vec2f(2.3, 1.9) + vec2f(0.3, -t * 0.25) + w1 * 0.3).g;
  let n3 = tnoise(q * 5.1 + vec2f(0.7, -t * 0.5)).r;
  let n = (n1 * 0.55 + n2 * 0.32 + n3 * 0.13 - 0.5) * 3.2;
  let lick = tnoise(vec2f(q.x * 2.4 + 0.2, q.y * 0.7 - t * 0.12) + w1 * 0.15).r - 0.5;
  let shape = smoothstep(0.0, 0.45, env);
  var d = shape * (1.1 - yy * 0.85) + n * (0.35 + yy * 0.65) + lick * 1.8 - 0.2 - yy * 0.12 - (1.0 - shape) * 0.6;
  d = saturate1(d * 1.8) * smoothstep(0.0, 0.08, y) * (1.0 - smoothstep(0.8, 1.0, y)) * smoothstep(0.0, 0.1, env);
  let temp = saturate1(d * (0.74 - yy * 0.45) + n * 0.14 + boost * 0.08);
  let face = smoothstep(0.08, 0.45, abs(dot(si.normal, si.V)));
  let k = face * dmSoft(si, 0.12) * min(g, 1.0) * (1.0 + boost * 0.4) * smoothstep(0.2, 0.7, si.dist);
  let c = dmRamp(temp) * si.color.rgb * si.color.a * si.mat.emissive.a * comp * k;
  return vec4f(c, d * 0.3 * k * si.color.a);
}`;

const CUSTOM = {
  domestic_fireback: { mode: 60, emit: 1.0, p: [0, 0.55, 0] },
  domestic_ovenin: { mode: 60, emit: 1.6, p: [0, 0.6, 0] },
  domestic_coals: { mode: 61, emit: 1.8, p: [0, 0, 0] },
  domestic_firemouth: { mode: 61, emit: 2.6, p: [0, 0, 0] },
  domestic_log: { mode: 61, emit: 2.4, p: [1, 0, 0] },
  domestic_crackle: { mode: 62, emit: 0, p: [1, 0, 0] },
  domestic_earth: { mode: 63, emit: 0, p: [0, 5.5, 0], patch: { color: [0.15, 0.095, 0.056], color2: [0.21, 0.15, 0.092] } },
  domestic_earth2: { mode: 63, emit: 0, p: [1, 4, 0], patch: { color: [0.13, 0.092, 0.062], color2: [0.15, 0.115, 0.082] } },
};

export async function installShader(W, ctx) {
  const M = W.mats; if (!M?.shader?.hooks?.surface || !ctx?.gpu || ctx.params?.has?.('domnoshader')) return;
  const src = M.shader.hooks.surface, at = src.lastIndexOf('default: {}');
  if (at < 0) return;
  let surface = src.slice(0, at) + SURF.trim() + src.slice(at + 'default: {}'.length);
  surface = surface.replace('let damp = max(si.extra.w,', 'let damp = max(select(si.extra.w, 0.0, mode >= 60u),');
  LIVE.ctx = ctx; LIVE.U.fill(1);
  LIVE.buf = ctx.gpu.createBuffer({ label: 'domestic.u', data: LIVE.U, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
  const bindings = [...M.bindings, { type: 'storage', resource: LIVE.buf }];
  const [sh, fx] = await Promise.all([
    ctx.renderer.createShader({ name: 'interiors_domestic', code: M.code + COMMON + CODE, bindings, vertex: M.shader.hooks.vertex, surface, shade: M.shader.hooks.shade }),
    ctx.renderer.createShader({ name: 'interiors_domestic_fx', code: M.code + COMMON, bindings, vertex: FXV, surface: FXS, shade: FXC }),
  ]);
  if (sh && !sh.failed) {
    for (const [name, c] of Object.entries(CUSTOM)) {
      const d = MATS[name], cur = d && ctx.materials.get(d.full); if (!cur) continue;
      const p = cur.def.params, p2 = cur.def.params2;
      ctx.materials.update(d.full, { shader: sh, emissive: [1, 1, 1], emissiveIntensity: c.emit, params: [-1, p[1], c.mode, 0], params2: [p2[0], ...c.p], ...(c.patch || {}) });
    }
    LIVE.surf = true;
  } else console.warn('[domestic] surface shader unavailable');
  if (fx && !fx.failed) {
    ctx.materials.update('int_domestic_flame', { shader: fx, params: [-1, 1, 1, 0], emissive: [1, 1, 1], emissiveIntensity: 2.3, doubleSided: true, castShadow: false, opacity: 1 });
    ctx.materials.update('int_domestic_vapour', { shader: fx, params: [-1, 1, 2, 0], emissive: [1, 1, 1], emissiveIntensity: 0.15, doubleSided: true, castShadow: false, opacity: 1 });
    LIVE.fx = true;
  } else console.warn('[domestic] flame shader unavailable');
  W.api.domestic = { LIVE, setFire };
}

/**
 * A sheet of flame standing on the segment a..b ([x,y,z]). env(u) gives the relative height 0..1 along it.
 * o: {slot, seed, scale, gain, lean:[dx,dz]}
 */
export function flameSheet(g, a, b, h, env, o = {}) {
  if (!LIVE.fx || g.dry) return;
  const dx = b[0] - a[0], dz = b[2] - a[2], L = Math.hypot(dx, dz) || 1, nx = -dz / L, nz = dx / L;
  const n = Math.max(4, Math.ceil(L / 0.25)), rows = 3, base = g.vcount, lean = o.lean || [0, 0];
  g.m('domestic_flame'); g._u1 = o.slot || 0;
  const c = o.color || [1, 1, 1]; g.color(c[0], c[1], c[2], o.gain ?? 1);
  const seed = o.seed ?? 0.3, sc = (o.scale || 1) / 2;
  for (let j = 0; j <= rows; j++) for (let i = 0; i <= n; i++) {
    const u = i / n, v = j / rows, e = Math.max(0, Math.min(1, env(u)));
    g.extra(e, v, seed, sc);
    g.vertex(a[0] + dx * u + lean[0] * v, a[1] + (b[1] - a[1]) * u + h * v, a[2] + dz * u + lean[1] * v, nx, 0, nz, u * L, v * h);
  }
  for (let j = 0; j < rows; j++) for (let i = 0; i < n; i++) { const k = base + j * (n + 1) + i; g.quadIdx(k, k + 1, k + n + 2, k + n + 1); }
  g._u1 = 0; g.reset();
}
/** Camera-facing column of vapour. */
export function vapour(g, x, y, z, hw, h, a = 0.5, o = {}) {
  if (!LIVE.fx || g.dry) return false;
  if (hw > 4 || h > 8) return false;
  hw = Math.round((hw / 4) * 255) / 255 * 4; h = Math.round((h / 8) * 255) / 255 * 8;
  const c = o.color || [1, 0.78, 0.58], seed = o.seed ?? ((Math.abs(x * 0.731 + z * 0.377 + y * 0.19)) % 1);
  g.m('domestic_vapour'); g._u1 = 100; g.color(c[0], c[1], c[2], a); g.extra(hw / 4, h / 8, seed, (o.slot || 0) / 15);
  // built along world X so the vertex shader can recover the centre
  const d = g.xfDir(1, 0, 0), e = g.xfDir(0, 0, 1); // local -> world
  const lx = d[0], lz = e[0]; // world +X expressed in local axes
  const rows = 4, base = g.vcount;
  for (let j = 0; j <= rows; j++) for (const s of [-1, 1]) { const v = j / rows; g.vertex(x + lx * s * hw, y + v * h, z + lz * s * hw, lx, 0, lz, s, v); }
  for (let j = 0; j < rows; j++) { const k = base + j * 2; g.quadIdx(k, k + 1, k + 3, k + 2); }
  g._u1 = 0; g.reset();
  return true;
}
