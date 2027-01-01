// Pearly translucent shading for apparitions, plus a refractive wake.
import { CR_VERTEX } from '../core/shader.js';

// instParams: x look, y fade, z phase, w speed.  D0.xy unused; look G0 = tint.rgb, intensity; G1 = trail dir (model space) * amount
export const GHOST_VERTEX = CR_VERTEX.replace(`if (q.z > 0.0) {`, `if (q.z > 0.0) {
    let tr = crLook(look, 21u);
    let tt = world.time.x * 1.1 + (*v).instParams.z;
    let a = q.z * q.z;
    let ph = rp.y * 5.0 + rp.x * 4.0 + rp.z * 3.0;
    lp += vec3f(sin(tt * 1.7 + ph), sin(tt * 1.3 + ph * 0.8) * 0.5, cos(tt * 1.5 + ph * 1.2)) * (a * 0.07);
    lp += tr.xyz * (a * (0.8 + 0.3 * sin(tt * 2.0 + ph)));
    lp.y += a * length(tr.xyz) * 0.25;
  }
  if (false) {`);

export const GHOST_SURFACE = `fn customSurface(si: SurfaceInput, s: ptr<function, Surface>) { (*s).alpha = 1.0; }`;

export const GHOST_SHADE = /* wgsl */`
fn customShade(si: SurfaceInput, s: Surface) -> vec4f {
  let sb = u32(si.user.x + 0.5) % 32u;
  let li = u32(si.instParams.x + 0.5);
  let T = crLook(li, 20u);
  let fade = si.instParams.y;
  let t = world.time.x + si.instParams.z;
  let rp = si.localPos;
  var N = si.normal;
  let m = si.color;
  let n1 = tnoise3(rp * 0.9 + vec3f(0.0, -t * 0.08, 0.0)).r;
  let n2 = tnoise3(rp * 2.6 + vec3f(t * 0.03, -t * 0.15, 0.0)).g;

  var detail = 1.0; var body = 0.5; var rimK = 1.0;
  if (sb == 1u) { // cloth weave and soft folds
    let w = tnoise(si.uv * vec2f(3.0, 0.6)).g;
    detail = 0.85 + 0.3 * w;
    N = perturbNormal(si, vec2f((w - 0.5) * 0.5, 0.0));
    body = 0.55 + si.extra.y * 0.5; detail += si.extra.y * 0.5;
  } else if (sb == 2u) {
    let h = tnoise(vec2f(si.uv.x * 6.0 + si.user.y, si.uv.y * 0.3)).g;
    detail = 0.6 + 0.8 * h; body = 0.5;
  } else if (sb == 3u) { body = 0.8; rimK = 1.5; detail = 1.25; }
  else if (sb == 0u) { body = 0.75; }

  let nv = saturate1(abs(dot(N, si.V)));
  let rim = pow(1.0 - nv, 3.0);
  // soft key fixed to the figure's upper front keeps the form readable
  let Lk = normalize(vec3f(0.35, 0.9, 0.25) + si.V * 0.35 + view.camRight.xyz * 0.3);
  let dif = saturate1(dot(N, Lk) * 0.55 + 0.45);
  let ao = si.extra.x;

  // dissolve toward the hem
  let dis = m.a + (n1 - 0.5) * 0.7 * (1.0 - m.a) + (n2 - 0.5) * 0.2;
  var mask = smoothstep(0.12, 0.6, dis);
  if (m.a > 0.99) { mask = 1.0; }

  let form = dif * dif * (0.35 + 0.65 * ao);
  var lum = (0.06 + 0.95 * form) * detail * (0.65 + 0.5 * m.r) + rim * 0.45 * rimK;
  var cov = 0.30 + 0.25 * body + rim * 0.15;
  lum *= 1.0 - 0.85 * max(m.g, m.b);
  lum *= 0.8 + 0.4 * n1;
  if (!si.frontFacing) { lum *= 0.45; cov *= 0.5; }

  // mother-of-pearl shift
  let pearl = 0.5 + 0.5 * cos(6.2831 * (vec3f(0.0, 0.33, 0.67) + nv * 0.8 + n1 * 0.6));
  var col = T.rgb * mix(vec3f(1.0), 0.75 + 0.5 * pearl, 0.3);

  if (sb == 4u) { let r = length(si.uv); lum = mix(1.3, 0.1, smoothstep(0.3, 0.65, r)); cov = 0.6; }
  if (sb == 5u) {
    let x = abs(si.uv.x); let st = tnoise(vec2f(si.uv.x * 0.5 + si.user.y, si.uv.y * 0.4 - t * 0.12)).r;
    mask = (1.0 - x * x) * m.a * smoothstep(0.3, 0.7, st); lum = 0.5; cov = 0.1;
  }
  if (sb == 6u) { lum = 2.2 + sin(t * 3.0) * 0.4; cov = 0.6; col = mix(T.rgb, vec3f(0.8, 0.95, 1.0), 0.5); }

  // appear / vanish through noise
  let vis = smoothstep(0.0, 0.25, fade * 1.3 - n1 * 0.6 - (1.0 - fade) * 0.3) * saturate1(fade * 3.0);
  let nearF = smoothstep(0.25, 1.2, si.dist);
  let k = mask * vis * nearF;
  // brightness relative to exposure so apparitions read alike by day and night
  let I = T.w / max(world.world.y, 0.05);
  let fog = fogEval(view.camPos.xyz, si.worldPos).a;
  let a = clamp(cov * 0.8, 0.0, 0.7) * k * fog;
  return vec4f(col * lum * I * k * fog, a);
}`;

// Wake: a camera-facing ribbon through recent positions. color.r = strength along the ribbon.
export const WAKE_VERTEX = /* wgsl */`
fn customVertex(v: ptr<function, VertexData>) {
  let inst = instances[(*v).instIndex];
  let i = u32((*v).user.x + 0.5);
  let b = inst.ids.w;
  let M0 = boneMatrix(b + i); let M1 = boneMatrix(b + min(i + 1u, 11u)); let Mm = boneMatrix(b + max(i, 1u) - 1u);
  let c = M0[3].xyz; let str = M0[0].x; let wid = M0[1].y;
  var T = M1[3].xyz - Mm[3].xyz; if (dot(T, T) < 1e-8) { T = vec3f(0, 0, 1); } T = normalize(T);
  let V = normalize(view.camPos.xyz - c);
  var S = cross(T, V); if (dot(S, S) < 1e-6) { S = view.camUp.xyz; } S = normalize(S);
  let side = (*v).uv.x;
  (*v).worldPos = c + S * side * wid - T * 0.0;
  (*v).worldNormal = V;
  (*v).color = vec4f(str, 0, 0, 1);
  (*v).localPos = c;
}`;
export const WAKE_SHADE = /* wgsl */`
fn customShade(si: SurfaceInput, s: Surface) -> vec4f {
  let x = si.uv.x; let y = si.uv.y; let t = world.time.x;
  let q = vec2f(x * 0.35, y * 1.5 - t * 0.25) + si.instParams.z;
  let n = tnoise(q).rg - 0.5; let n2 = tnoise(q * 2.3 + 0.4).rg - 0.5;
  var m = (1.0 - x * x); m = m * m * smoothstep(0.0, 0.15, y) * (1.0 - smoothstep(0.4, 1.0, y)) * si.color.r * si.instParams.y;
  let uv = si.fragCoord * view.viewport.zw;
  let myD = dot(si.worldPos - view.camPos.xyz, view.camFwd.xyz);
  let sd = linearDepth(sceneDepthAt(si.fragCoord));
  m *= saturate1((sd - myD) * 2.0) * smoothstep(0.5, 2.0, si.dist);
  let off = (n + n2 * 0.5) * 0.022 * m / (1.0 + si.dist * 0.08);
  let uv2 = clamp(uv + off, vec2f(0.001), vec2f(0.999));
  let ok = step(myD, linearDepth(sceneDepthAt(uv2 * view.viewport.xy)));
  let bg = sceneColorAt(mix(uv, uv2, ok));
  let I = 1.0 / max(world.world.y, 0.05);
  let mist = smoothstep(0.45, 0.8, tnoise(vec2f(x * 0.6, y * 0.8 - t * 0.1) + n * 0.3).r) * m;
  let a = saturate1(m * 1.5) * 0.85;
  return vec4f(bg * a + vec3f(0.6, 0.75, 1.0) * mist * 0.05 * I, a);
}`;
