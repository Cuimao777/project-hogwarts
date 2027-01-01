// Greenhouse glazing: old wavy glass with condensation, runnels, grime and glazing bars drawn in the shader.
import { M } from './shading.js';

const CODE = /* wgsl */`
fn ggHash(p: vec2f) -> f32 { return hash12(p + 17.0); }
`;
const SURF = /* wgsl */`fn customSurface(si: SurfaceInput, s: ptr<function, Surface>) {}`;
const SHADE = /* wgsl */`
fn customShade(si: SurfaceInput, s: Surface) -> vec4f {
  // uv in meters; user = pane size; params: x fog amount, y grime, z bar width, w warmth
  let m = si.mat; let pane = max(si.user, vec2f(0.2));
  let cell = floor(si.uv / pane); let f = fract(si.uv / pane); let fm = f * pane;
  let seed = ggHash(cell + floor(si.instOrigin.xz));
  let seed2 = ggHash(cell * 1.7 + 3.1);
  let fp = si.footprint; let near = 1.0 - smoothstep(0.01, 0.06, fp);
  let T = si.tangent.xyz; let B = cross(si.normal, T) * si.tangent.w;
  let e = min(min(fm.x, pane.x - fm.x), min(fm.y, pane.y - fm.y));

  // glazing bars
  let bw = m.params.z; let aa = max(fp * 0.75, 0.002);
  let bwe = max(bw, aa * 0.5);
  var bar = (1.0 - smoothstep(bwe - aa, bwe + aa, e)) * (bw / bwe);
  if (bw <= 0.0) { bar = 0.0; }

  // per-pane tilt and waviness
  let wav = tnoise(si.uv * 0.35 + seed * 7.0).rg - 0.5;
  let tilt = (vec2f(seed, seed2) - 0.5) * 0.035;
  let N = normalize(si.normal + (T * (tilt.x + wav.x * 0.08) + B * (tilt.y + wav.y * 0.08)) * mix(0.4, 1.0, near));
  let nv = saturate1(abs(dot(N, si.V)));
  let fres = 0.04 + 0.96 * pow(1.0 - nv, 5.0);

  // condensation: heavier low in each pane and in broad patches, cut by runnels
  let big = saturate1((tnoise(si.uv * 0.03 + si.instOrigin.xz * 0.01).r - 0.5) * 1.8 + 0.5);
  let mid = tnoise(si.uv * 0.4 + seed).g;
  var fogA = m.params.x * (0.35 + 1.1 * big) * (0.8 + 0.4 * seed2) + (1.0 - f.y) * (1.0 - f.y) * 0.45 * m.params.x + (1.0 - smoothstep(0.0, 0.08, e)) * 0.12;
  fogA += (mid - 0.5) * 0.5 + world.seasonW.w * 0.25 - world.seasonW.y * 0.1;
  let colx = si.uv.x * 22.0; let ci = floor(colx); let cr = hash11(ci + seed * 31.0);
  let run = (1.0 - smoothstep(0.05, 0.22, abs(fract(colx) - 0.5 + sin(si.uv.y * 9.0 + cr * 20.0) * 0.12))) * step(0.72, cr) * step(cr * 0.9 - 0.3, f.y + (seed - 0.5));
  fogA = saturate1(fogA - run * 0.8 * near);
  // droplets
  var drop = 0.0;
  if (near > 0.0) {
    let dq = si.uv * 55.0; let dc = floor(dq); let dh = hash22(dc);
    let dd = length(fract(dq) - 0.5 - (dh - 0.5) * 0.5);
    drop = (1.0 - smoothstep(0.12, 0.25, dd)) * step(0.55, dh.x) * near * saturate1(fogA * 2.0);
  }
  // grime and algae in the corners
  let grime = saturate1(((1.0 - smoothstep(0.0, 0.10 + seed * 0.1, e)) * 0.8 + smoothstep(0.55, 0.8, mid) * 0.4 + (1.0 - smoothstep(0.0, 0.3, f.y)) * 0.3) * m.params.y);

  // lighting
  let L = world.lightDir.xyz;
  let outside = si.frontFacing;
  let sh = sunShadow(si.worldPos + si.normal * 0.05, si.normal, si.fragCoord);
  let ndl = dot(si.normal, L);
  let amb = ambientDiffuse(si.worldPos, si.normal, 0.0);
  let R = reflect(-si.V, N);
  var refl = ambientSpecular(si.worldPos, R, 0.06 + fogA * 0.3, 0.0);
  // cheap ground/horizon occlusion for reflections
  refl *= mix(0.35, 1.0, smoothstep(-0.1, 0.25, R.y)) * mix(1.0, 0.5, world.skyHorizon.w);
  let H = normalize(L + si.V);
  let spec = pow(saturate1(dot(N, H)), mix(600.0, 60.0, fogA)) * mix(8.0, 1.0, fogA) * sh * step(0.0, ndl);

  let night = world.skyHorizon.w;
  let glowIn = lightGroup(si.group).rgb * m.emissive.rgb * m.emissive.a * night;
  let diff = amb + world.lightColor.rgb * (max(ndl, 0.0) * sh * 0.22 + max(-ndl, 0.0) * 0.08);
  // misted glass scatters light; from outside at night it carries the interior glow
  let pool = 0.55 + 0.45 * sin(si.uv.x * 0.9 + si.instOrigin.x) ; let mistC = vec3f(0.7, 0.76, 0.74) * diff * mix(0.7, 0.3, night) + glowIn * (0.3 + 1.0 * big) * (0.4 + 0.8 * pool) * select(0.15, 1.0, outside);
  let grimeC = vec3f(0.10, 0.11, 0.06) * diff;

  // premultiplied compositing: C = added radiance, A = coverage of what lies behind
  let suv = si.fragCoord * view.viewport.zw;
  let cover = saturate1(fogA * fogA * 0.6 + fogA * 0.12 + drop * 0.12);
  var C = vec3f(0.0); var A = 0.10;
  if (fogA > 0.08 && si.dist < 60.0) {
    // soften the view through misted panes using the opaque scene copy
    let blur = fogA * 0.010; let r = ign(si.fragCoord) * 6.283; var tr = vec3f(0.0);
    for (var i = 0; i < 5; i++) { let a = r + f32(i) * 2.4; let rr = sqrt((f32(i) + 0.5) / 5.0) * blur; tr += sceneColorAt(suv + wav * 0.01 + vec2f(cos(a), sin(a)) * rr); }
    let k = 0.5 * fogA * (1.0 - smoothstep(30.0, 60.0, si.dist));
    C = min(tr / 5.0, vec3f(20.0)) * m.baseColor.rgb * k; A = k + 0.1 * (1.0 - k);
  }
  var S = mistC * cover; var SA = cover;
  let fr = fres * (1.0 - cover * 0.6) * select(0.4, 1.0, outside);
  S = S * (1.0 - fr) + refl * fr + world.lightColor.rgb * min(spec, 30.0) + drop * diff * 0.12 + glowIn * 0.12 * pool * select(0.0, 1.0, outside);
  SA = SA + fr * (1.0 - SA);
  let gk = grime * 0.7; S = mix(S, grimeC, gk); SA = mix(SA, 1.0, gk);
  let up = select(-si.normal.y, si.normal.y, outside);
  let snow = world.weather2.y * smoothstep(0.25, 0.6, up);
  if (snow > 0.01) {
    let sm = smoothstep(0.45, 0.6, snow * 0.7 + (1.0 - smoothstep(0.0, 0.25, e)) * 0.35 + (mid - 0.5) * 0.6 + (1.0 - f.y) * 0.15 - 0.25 * seed) * 0.92;
    let sc = vec3f(0.8, 0.83, 0.88) * (ambientDiffuse(si.worldPos, vec3f(0, 1, 0), 0.0) + world.lightColor.rgb * max(L.y, 0.0) * sh * 0.32);
    S = mix(S, select(sc * 0.4 + glowIn, sc, outside), sm); SA = mix(SA, 1.0, sm);
  }
  let barC = m.color2.rgb * (amb + world.lightColor.rgb * max(ndl, 0.0) * sh * 0.32);
  S = mix(S, barC, bar); SA = mix(SA, 1.0, bar);
  if (world.render.y > 0.5) { let fg = fogEval(view.camPos.xyz, si.worldPos); S = S * fg.a + fg.rgb * SA; }
  return vec4f(C * (1.0 - SA) + S, 1.0 - (1.0 - A) * (1.0 - SA));
}`;

export async function setupGlass(ctx) {
  const sh = await ctx.renderer.createShader({ name: 'grounds.glass', code: CODE, surface: SURF, shade: SHADE });
    const G = (n, fog, grime, bar, frame, o = {}) => (M[n] = ctx.materials.register('grounds_' + n, { shader: sh.failed ? undefined : sh, renderClass: 'transparent', opacity: sh.failed ? 0.25 : 1, doubleSided: true, castShadow: false,
    color: o.tint || [0.86, 0.93, 0.88], color2: frame, params: [fog, grime, bar, 0], emissive: o.glow || [1.0, 0.5, 0.18], emissiveIntensity: o.ei ?? 0.24, roughness: 0.1 }));
  G('glass1', 0.3, 0.45, 0.012, [0.5, 0.5, 0.46]);
  G('glass2', 0.42, 0.5, 0.012, [0.3, 0.36, 0.31]);
  G('glass3', 0.5, 0.8, 0.014, [0.05, 0.07, 0.06], { glow: [1.0, 0.62, 0.25], ei: 0.18, tint: [0.8, 0.9, 0.8] });
  G('glass4', 0.38, 0.45, 0.012, [0.5, 0.5, 0.46], { glow: [0.7, 0.8, 1.0], ei: 0.14 });
}
