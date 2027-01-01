// Transparent glazing for see-through windows.
export const GLASS_VERTEX = /* wgsl */`
fn customVertex(v: ptr<function, VertexData>) {
  let t = (*v).worldTangent;
  if (dot(t, t) < 0.01) { (*v).worldTangent = c_frameT((*v).worldNormal); }
}`;

export const GLASS_SURFACE = /* wgsl */`fn customSurface(si: SurfaceInput, s: ptr<function, Surface>) { (*s).snowMask = 0.0; (*s).wetMask = 0.0; }`;

export const GLASS_SHADE = /* wgsl */`
fn customShade(si: SurfaceInput, s: Surface) -> vec4f {
  let wi = u32(select(si.user.x, si.instParams.y, si.instParams.y > 0.5) + 0.5);
  let W0 = c_win(wi, 0u); let W1 = c_win(wi, 1u); let W2 = c_fill(W0, c_win(wi, 2u)); let W3 = c_win(wi, 3u);
  let flags = u32(W2.w + 0.5);
  let outside = si.frontFacing;
  let N = si.normal; // faces the viewer
  let T = si.tangent.xyz; let B = vec3f(0.0, 1.0, 0.0);
  let p = si.uv; let fp = si.footprint;
  let grp = vec4f(c_grp(lightGroup(si.group).rgb, flags), 1.0);
  let night = c_night();
  let clear = (flags & 16u) != 0u; let stained = (flags & 2u) != 0u; let thick = (flags & 4u) != 0u;
  var lc = c_warm(W2.x);
  var gain = W2.y * ccfg.a.x * smoothstep(0.1, 0.7, night);
  if (thick) { lc = vec3f(0.35, 0.85, 0.6); gain = W2.y * ccfg.a.x; }
  let lit = lc * grp.rgb * gain;
  // strong per-window gains compose the long view; up close they stay in the old range
  let soft = lit * mix(min(1.0, 1.3 / max(W2.y, 0.01)), 1.0, smoothstep(60.0, 300.0, si.dist));
  // 0..1 when a real interior exists behind (eased in time); 2..3 = known to be streamed in
  let live = W3.w > 1.5;
  let built = saturate1(select(W3.w, W3.w - 2.0, live));
  let fadeK = select(1.0, 0.0, live);

  if ((flags & 1u) != 0u) { // unglazed opening: only an impostor while no interior is present
    if (!outside) { discard; }
    let d0 = ccfg.c.z * select(1.0, 2.5, (flags & 32u) != 0u);
    let k = max(1.0 - built, smoothstep(d0 * 0.85, d0 * 1.6, si.dist) * fadeK);
    if (k < 0.01) { discard; }
    let amb0 = ambientDiffuse(si.worldPos, N, 0.0);
    let dir0 = normalize(vec3f(-dot(si.V, T), -dot(si.V, B), -max(dot(si.V, N), 0.05)));
    let ic0 = c_room(p, dir0, W0, W1, W2, lit * 0.7, amb0 * 0.16, fp, W3.y);
    var f0 = vec4f(0.0, 0.0, 0.0, 1.0);
    if (world.render.y > 0.5) { f0 = fogEval(view.camPos.xyz, si.worldPos); }
    return vec4f((ic0 * f0.a + f0.rgb) * k, k);
  }
  var ld = c_lead(p, W3.x, fp, W0.z);
  if (clear || thick) { ld = vec4f(0.0, 0.5, 0.5, 0.0); }
  let wob = (ld.yz - 0.5) * select(0.025, 0.0, clear || thick) * saturate1(1.0 - fp * 20.0);
  let n = normalize(N + T * wob.x + B * wob.y);
  let nv = max(dot(n, si.V), 0.02);
  var F = 0.04 + 0.96 * pow(1.0 - nv, 5.0);
  let R = reflect(-si.V, n);
  var refl = ambientSpecular(si.worldPos, R, 0.05, select(1.0, 0.0, outside));
  // sun glint
  let L = world.lightDir.xyz;
  if (outside && dot(N, L) > 0.0) {
    let sp = pow(max(dot(R, L), 0.0), 600.0);
    if (sp > 0.001) { refl += world.lightColor.rgb * sp * 40.0 * sunShadow(si.worldPos, N, si.fragCoord); }
  }
  let suv = si.fragCoord * view.viewport.zw;
  var fog = vec4f(0.0, 0.0, 0.0, 1.0);
  if (world.render.y > 0.5) { fog = fogEval(view.camPos.xyz, si.worldPos); }

  // impostor weight: unbuilt rooms always, built rooms only far away
  var imp = 0.0;
  if (outside) {
    let d0 = ccfg.c.z * select(1.0, 2.5, (flags & 32u) != 0u);
    imp = max(1.0 - built, smoothstep(d0 * 0.85, d0 * 1.6, si.dist) * fadeK);
    if (clear) { imp = (1.0 - built); }
  }
  let amb = ambientDiffuse(si.worldPos, N, 0.0);

  if (stained) {
    let sg = c_stained(p, W0, W3, flags, fp);
    let tint = sg.rgb;
    let leadc = 1.0 - sg.a;
    var col: vec3f; var a: f32;
    if (outside) {
      // from outside: dark by day, glowing with the room's light at night
      let glow = (grp.rgb * ccfg.a.x * mix(0.04, 1.3, smoothstep(0.1, 0.7, night))) * vec3f(1.0, 0.85, 0.65) * c_stainedGlow(p, W0, W2, W3, flags, fp);
      let back = sceneColorAt(suv);
      col = tint * (glow * 1.3 + amb * 0.10) + back * tint * 0.6 * (1.0 - imp);
      col = col * (1.0 - leadc) + refl * F * 0.8 * (1.0 - leadc);
      a = 0.93;
    } else {
      // from inside: daylight transmitted through the coloured glass
      let sky = ambientDiffuse(si.worldPos, -N, 0.0) * 1.6 + world.lightColor.rgb * max(dot(-N, L), 0.0) * 0.25;
      let back = sceneColorAt(suv + wob * 0.05);
      let trans = mix(vec3f(luminance(back)), back, 0.3) * 0.8 + sky * 0.9 + world.lightning.x * vec3f(0.6, 0.7, 1.0);
      col = tint * trans * 1.5 * (1.0 - leadc) + tint * lc * grp.rgb * 0.05 + refl * F * 0.3;
      a = 0.97;
    }
    return vec4f((col * fog.a + fog.rgb) * a, a);
  }

  var cov = max(ld.x, ld.w);
  // reveals and tracery occlude part of the sky
  if (outside && !clear) { refl *= 0.85; }
  var col = refl * F * select(1.0, 0.45, clear);
  var a = F * select(1.0, 0.5, clear) + select(0.10, 0.015, clear);
  if (thick) { a = max(a, 0.08); col += vec3f(0.004, 0.012, 0.009); }
  if (!outside) { col = refl * F * 0.5 + lit * min(1.0, 1.3 / max(W2.y, 0.01)) * 0.01; a = select(0.06 + F * 0.5, 0.01 + F * 0.2, clear); }
  if (outside) {
    // faint body tint of old glass
    if (!clear) { col += vec3f(0.010, 0.013, 0.011) * amb * 2.0; }
    if (imp > 0.001) {
      let dir = normalize(vec3f(-dot(si.V, T), -dot(si.V, B), -max(dot(si.V, N), 0.05)) + vec3f(wob, 0.0));
      let ic = c_room(p, dir, W0, W1, W2, lit, amb * 0.16, fp, W3.y);
      col += ic * imp * (1.0 - F);
      a = mix(a, 1.0, imp);
    }
    // a whisper of the room's glow even over real interiors, so the group state always reads
    if (!clear && !thick) { col += soft * 0.06 * (1.0 - imp) * (0.6 + 0.4 * ld.y); }
    // real rooms are exposed for viewers indoors; lift them when seen from the night outside
    let lift = smoothstep(0.1, 0.7, night) * (1.0 - imp) * ccfg.c.w * select(1.0, 0.0, thick);
    if (lift > 0.001) {
      let behind = linearDepth(sceneDepthAt(si.fragCoord)) - dot(si.worldPos - view.camPos.xyz, view.camFwd.xyz);
      let inside = 1.0 - smoothstep(W1.y * 2.5 + 10.0, W1.y * 3.5 + 20.0, behind);
      let back = max(sceneColorAt(suv) - fog.rgb, vec3f(0.0)) / max(fog.a, 0.2);
      let l = luminance(back);
      // favour lamplight; leave cool sky and daylight seen through the room alone
      let warm = smoothstep(0.8, 1.6, back.r / max(back.b, 1e-4));
      let g = lift * inside * warm * saturate1(grp.r + grp.g) / (1.0 + l * 4.0);
      col += back * g * (1.0 - a) * vec3f(1.0, 0.92, 0.8);
    }
  }
  // frost creeping in from the edges in deep winter
  let frost = world.weather2.y * select(0.5, 0.35, clear);
  if (frost > 0.01 && !thick) {
    let e = min(W0.x * 0.5 - abs(p.x), min(p.y, W0.y - p.y));
    let fn1 = c_det(p * 1.3 + W0.z, 0, 0.0);
    let fm = smoothstep(0.35 * frost + 0.05, 0.0, e + (fn1.r - 0.5) * 0.4) * frost;
    col = mix(col, (amb + soft * 0.3) * 0.6, fm * 0.7); a = mix(a, max(a, 0.8), fm * 0.7);
  }
  let leadCol = vec3f(0.025) * (amb + world.lightColor.rgb * max(dot(N, L), 0.0) * 0.2) + select(lit * min(1.0, 1.3 / max(W2.y, 0.01)) * 0.01, vec3f(0.0), outside);
  col = mix(col, leadCol, cov); a = mix(a, 1.0, cov);
  return vec4f(col * fog.a + fog.rgb * a, a);
}`;
