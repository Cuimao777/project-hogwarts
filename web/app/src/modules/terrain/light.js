// Adapter to optional features of the active renderer, plus the canopy lighting model.

/** Inspect the installed renderer chunks. */
export function detectRenderer(r) {
  const lib = (r.extraLib || []).map((l) => l.code).join('\n');
  const ch = r.chunks || {};
  const all = lib + Object.values(ch).join('\n');
  const has = (s) => all.includes(s);
  return {
    farShadow: has('fn rxFarShadow'),
    weather: has('fn rxPrint') && has('fn rxPuddleMask'),
    gi: has('fn rxLightVolN') && /RX_GI\b/.test(all),
    ssgi: /RX_SCREEN2\b/.test(all),
    flash: /RX_FLASH3\b/.test(all) && /RX_FLASH2\b/.test(all),
  };
}

export function lightAdapter(F = {}) {
  return /* wgsl */`
fn landBounce(p: vec3f, n: vec3f, frag: vec2f) -> vec3f {
  var c = vec3f(0.0);
  ${F.gi ? 'c += rxLightVolN(p, n) * rxP(RX_GI).x;' : ''}
  ${F.ssgi ? 'if (view.info.x == 0u && gMeshPass <= 1u) { c += textureSampleLevel(gTex0, linearClamp, frag * view.viewport.zw, 0.0).rgb * rxP(RX_SCREEN2).x; }' : ''}
  return c;
}
fn landFlash(p: vec3f, n: vec3f) -> vec3f {
  ${F.flash ? `let F3 = rxP(RX_FLASH3);
  if (F3.w > 0.0) { let fd = normalize(rxP(RX_FLASH).xyz - p); return rxP(RX_FLASH2).rgb * F3.w * (0.4 + 0.6 * saturate1(dot(n, fd))) / PI; }` : ''}
  return vec3f(0.0);
}
// Cheaper sun visibility for dense foliage: no contact shadows, few taps.
fn landSoftShadow(p: vec3f, n: vec3f, frag: vec2f) -> f32 {
  let keep = gMeshPass; gMeshPass = 2u;
  let s = sunShadow(p, n, frag);
  gMeshPass = keep;
  return s;
}
`;
}

export const CANOPY_LIGHT = /* wgsl */`
// Wrapped diffuse + forward transmission for leaves and grass.
// selfShadow scales direct light (used by impostors, which have no geometric self shadowing).
var<private> gShSpread: f32 = 0.0;
fn canopyLight(P: vec3f, N: vec3f, V: vec3f, frag: vec2f, alb: vec3f, ao: f32, trans: f32, spec: f32, shOff: f32, selfShadow: f32) -> vec3f {
  let L = world.lightDir.xyz;
  var col = vec3f(0.0);
  if (dot(world.lightColor.rgb, vec3f(1.0)) > 1e-4) {
    var sh = landSoftShadow(P + L * shOff, L, frag);
    // light scattered through a crown softens the hard edges between leaf cards
    if (gShSpread > 0.0) { sh = 0.5 * (sh + landSoftShadow(P + L * (shOff + gShSpread) + N * gShSpread * 0.5, L, frag)); }
    sh *= selfShadow;
    let lc = world.lightColor.rgb * sh;
    let ndl = dot(N, L);
    let wrap = saturate1((ndl + 0.5) / 1.5);
    col = alb * lc * (wrap * wrap * 0.75 + wrap * 0.35) / PI * mix(1.0, ao, 0.5);
    let vl = saturate1(dot(V, -L));
    let back = pow(vl, 3.0) * 0.9 + pow(vl, 12.0) * 0.8;
    let tcol = alb * mix(vec3f(1.0), alb / max(max(alb.r, max(alb.g, alb.b)), 1e-3), 0.3) * vec3f(1.08, 1.05, 0.85);
    // thin outer foliage glows when backlit; the dense interior stays dark
    col += tcol * lc * trans * (back * 1.1 + saturate1(-ndl) * 0.35 + 0.06) * mix(0.35, 1.15, ao) / PI;
    let H = normalize(L + V);
    col += lc * pow(saturate1(dot(N, H)), 20.0) * 0.02 * spec * saturate1(ndl * 2.0);
  }
  col += alb * landFlash(P, N) * ao;
  var occ = ao;
  if (view.info.x == 0u && gMeshPass <= 1u && world.render.x > 0.0) { occ *= mix(1.0, textureSampleLevel(aoTex, linearClamp, frag * view.viewport.zw, 0.0).r, world.render.x * 0.5); }
  let an = normalize(N + vec3f(0, 0.6, 0));
  let amb = ambientDiffuse(P, an, 0.0) + landBounce(P, an, frag);
  // light filtered down through the leaves above keeps shaded crowns readable
  col += alb * amb * occ * (1.3 + min(trans, 0.6) * 0.4);
  let vd = dot(P - view.camPos.xyz, view.camFwd.xyz);
  let ci = clusterIndex(frag, vd); let cnt = min(clusterCount(ci), 12u);
  for (var i = 0u; i < cnt; i++) {
    let l = clusterLight(ci, i); let att = lightAttenuation(l, P);
    if (att > 0.0) { col += alb / PI * l.color.rgb * att * (0.3 + 0.7 * saturate1(dot(N, normalize(l.posRadius.xyz - P)) * 0.7 + 0.3)); }
  }
  return col;
}
`;
