// Chimney smoke: stateless, wind-bent plumes of soft puffs.
import { list, num, clamp, sat, sstep, seedOf, rawGeo, regMat, LIFE_WGSL, NO_SURFACE, f, TAU } from './util.js';

// puffs per plume and cull distance for each LOD; opacity is scaled so density holds across LODs
const PUFFS = [32, 16, 12], DIST = [110, 320, 3500], MAX_D = 3500;

/** Global hearth activity 0..1 from season and hour. Mirrors castleLife_hearth. */
export function hearth(W) {
  const sw = W.seasonW, h = W.hour;
  const cold = sw[0] * 0.55 + sw[1] * 0.18 + sw[2] * 0.68 + sw[3] * 1.0;
  const g = (c, w) => { let d = Math.abs(h - c); d = Math.min(d, 24 - d); return Math.exp(-(d * d) / (w * w)); };
  const meal = Math.max(g(7.5, 1.8), g(19.5, 2.4));
  const night = sstep(0, 2.5, h) * (1 - sstep(3.5, 6, h));
  return sat(cold * (0.78 + 0.45 * meal - 0.25 * night) + 0.16 * meal + 0.08 * (W.weather.rain || 0));
}

const CODE = LIFE_WGSL + /* wgsl */`
fn castleLife_bump(h: f32, c: f32, w: f32) -> f32 { var d = abs(h - c); d = min(d, 24.0 - d); return exp(-(d * d) / (w * w)); }
fn castleLife_hearth() -> f32 {
  let h = world.clock.x;
  let cold = dot(world.seasonW, vec4f(0.55, 0.18, 0.68, 1.0));
  let meal = max(castleLife_bump(h, 7.5, 1.8), castleLife_bump(h, 19.5, 2.4));
  let night = smoothstep(0.0, 2.5, h) * (1.0 - smoothstep(3.5, 6.0, h));
  return saturate1(cold * (0.78 + 0.45 * meal - 0.25 * night) + 0.16 * meal + 0.08 * world.weather.y);
}
// centre line of the plume at age t (seconds)
fn castleLife_plume(t: f32, born: f32, w: vec2f, sc: f32, seed: f32) -> vec3f {
  let ws = length(w);
  let bend = saturate1(ws / 7.0);
  let rise = (9.0 * (1.0 - exp(-t * 0.25)) + 0.75 * t) * (1.0 - 0.45 * bend);
  let carry = (t - 1.8 * (1.0 - exp(-t / 1.8))) * 1.25;
  let wc = w * min(1.0, 6.0 / max(ws, 1e-3));
  let drift = wc * carry + world.wind.xy * t * 0.4;
  let dir = castleLife_dir(w);
  let side = vec2f(-dir.y, dir.x);
  let grow = smoothstep(0.0, 6.0, t) * (0.2 + t * 0.13);
  let m1 = sin(born * 0.43 + seed * 40.0) + 0.55 * sin(born * 1.07 + seed * 11.0) + 0.3 * sin(born * 2.3 + seed * 5.0);
  let m2 = sin(born * 0.31 + seed * 23.0) + 0.5 * sin(born * 0.89 + seed * 3.0);
  let off = side * m1 * grow * 1.3 + dir * m2 * grow * 0.5;
  return vec3f(drift.x + off.x * sc, (rise + m2 * grow * 0.7) * sc, drift.y + off.y * sc);
}
`;

const VERT = /* wgsl */`
fn customVertex(v: ptr<function, VertexData>) {
  let ip = (*v).instParams; // x k, y seed, z threshold, w soot
  let o = (*v).origin;
  let corner = (*v).localPos.xy;
  let slot = (*v).user.x; let N = (*v).user.y;
  let m = castleLife_vmat((*v).instIndex);
  let amount = m.params.x;
  let act = castleLife_hearth();
  // each hearth lights at its own threshold; big kitchen flues (k > 1) burn most of the day
  let thr = ip.z * mix(1.0, 0.35, saturate1(ip.x - 1.0));
  let on = smoothstep(thr - 0.12, thr + 0.12, act * 1.15 + 0.02);
  let dens = on * mix(0.5, 1.0, act) * amount * clamp(0.62 + 0.4 * ip.x, 0.4, 1.6);
  (*v).worldPos = o;
  (*v).color = vec4f(0.0);
  if (dens < 0.01) { return; }

  let sc = clamp(0.3 + 0.8 * sqrt(ip.x), 0.5, 2.2) * mix(0.8, 1.1, act);
  let life = 20.0;
  let tt = world.time.x / life + ip.y * 7.0;
  // slot 0 is always the oldest puff
  let ph = tt * N;
  let fr = fract(ph);
  let u = 1.0 - (slot + 1.0 - fr) / N;
  // spend more puffs near the pot, where they are small
  let age = u * (0.45 + 0.55 * u);
  let spacing = (0.45 + 1.1 * u) * life / N;
  let id = floor(ph) - (N - 1.0 - slot);
  let idw = id - 4096.0 * floor(id / 4096.0);
  let r1 = castleLife_h2(vec2f(idw, ip.y * 311.0));
  let r2 = castleLife_h2(vec2f(idw + 71.0, ip.y * 173.0));
  let r3 = castleLife_h2(vec2f(idw + 13.0, ip.y * 97.0 + 5.0));
  let t = age * life;
  let born = world.time.x - t;
  let w = castleLife_wind(o + vec3f(0.0, 4.0, 0.0));
  let c0 = o + castleLife_plume(t, born, w, sc, ip.y);
  let c1 = o + castleLife_plume(t + 0.6, born, w, sc, ip.y);
  let lodK = ${f(PUFFS[0])} / N;
  var size = (0.6 + 0.26 * t + 0.72 * sqrt(t)) * sc * (0.85 + 0.3 * r2) * (1.0 + (lodK - 1.0) * 0.12);
  let jit = (vec3f(r1, r2, r3) - 0.5) * size * 0.5 * smoothstep(0.0, 0.15, age);
  let c = c0 + jit;

  let toC = view.camPos.xyz - c; let d = length(toC); let V = toC / max(d, 1e-3);
  let R = castleLife_right(V); let U = cross(V, R);
  // stretch along the flow to bridge the gap between puffs
  let fl = c1 - c0;
  let f2 = vec2f(dot(fl, R), dot(fl, U));
  let fl2 = length(f2);
  let along = select(vec2f(0.0, 1.0), f2 / max(fl2, 1e-5), fl2 > 1e-4);
  let gap = fl2 / 0.6 * spacing;
  let stretch = clamp(1.2 + gap / size * 0.7, 1.2, 2.3);
  let A = R * along.x + U * along.y; let B = cross(V, A);

  let pulse = 0.72 + 0.28 * sin(born * 0.7 + ip.y * 30.0) * sin(born * 0.23 + ip.y * 9.0 + 1.0) + 0.1;
  let farK = smoothstep(200.0, 650.0, d);
  var a = smoothstep(0.0, 0.008, age) * pow(1.0 - age, mix(1.45, 1.25, farK)) * (1.0 - smoothstep(0.55, 0.95, age));
  // opacity per puff follows the time it stands for, so every LOD and age keeps the same density
  let share = spacing / 0.39;
  // young smoke is concentrated up close; distant plumes are held a little denser to stay legible
  let young = (1.0 - farK * 0.6) * (1.0 - smoothstep(0.0, 0.3, age));
  let od = 0.28 * (1.0 + 0.9 * young) * dens * pulse * a * (0.8 + 0.4 * r3) * pow(share, 0.85) * (1.0 + 0.4 * farK);
  a = 1.0 - exp(-od);
  a *= smoothstep(size * 0.8, size * 3.0 + 2.0, d);
  a *= 1.0 - smoothstep(${f(MAX_D * 0.75)}, ${f(MAX_D)}, d);
  size = max(size, castleLife_px(d) * 2.5);
  if (a < 0.004) { return; }
  (*v).worldPos = c + (A * corner.y * stretch + B * corner.x) * size;

  // lighting, evaluated per vertex
  let L = world.lightDir.xyz;
  let sh = sunShadow(c + L * size * 0.6, L, vec2f(0.5));
  let mu = dot(-V, L);
  let g = 0.55;
  let hg = (1.0 - g * g) / pow(1.0 + g * g - 2.0 * g * mu, 1.5) / (4.0 * PI);
  let phase = 0.17 + min(hg, 0.8) * 0.45;
  // wood smoke: grey-brown at the pot, paling to blue-grey; colder air makes it whiter
  let cold = world.seasonW.w + world.seasonW.z * 0.3;
  let alb0 = mix(vec3f(0.46, 0.45, 0.44), vec3f(0.22, 0.21, 0.20), ip.w);
  let alb = mix(alb0, vec3f(0.60, 0.62, 0.65), saturate1(age * 1.3 + cold * 0.15));
  let amb = ambientDiffuse(c, vec3f(0.0, 1.0, 0.0), 0.0) * 1.05 + ambientDiffuse(c, vec3f(0.0, -1.0, 0.0), 0.0) * 0.35;
  var loc = vec3f(0.0);
  if (world.skyHorizon.w > 0.05 && d < 300.0) {
    let cp = view.viewProj * vec4f(c, 1.0);
    if (cp.w > 0.1) {
      let suv = vec2f(cp.x / cp.w * 0.5 + 0.5, 0.5 - cp.y / cp.w * 0.5);
      let ci = clusterIndex(clamp(suv, vec2f(0.0), vec2f(0.999)) * view.viewport.xy, cp.w);
      let cnt = min(clusterCount(ci), 4u);
      for (var i = 0u; i < cnt; i++) { let Lg = clusterLight(ci, i); loc += Lg.color.rgb * lightAttenuation(Lg, c); }
      loc = min(loc, vec3f(6.0)) * 0.12;
    }
  }
  let fog = castleLife_fog(c);
  let dark = alb * (amb * mix(1.0, 0.6, world.skyHorizon.w) + loc) + vec3f(0.6, 0.7, 1.0) * world.lightning.x * 0.15;
  let sun = alb * world.lightColor.rgb * phase * sh;
  let l = vec3f(dot(L, B), dot(L, A), dot(L, V));
  let nrm = normalize(vec3f(corner * 1.1, 0.7));
  let wrapd = saturate1(dot(nrm, l) * 0.55 + 0.55);
  let back = saturate1(-l.z);
  let lit = mix(wrapd, 0.7 + 0.35 * min(length(corner), 1.0), back * 0.8);
  (*v).color = vec4f((dark + sun * lit) * fog.a + fog.rgb, a);
  let ang = r1 * 6.283 + age * 2.5 * (r3 - 0.5);
  let nuv = rot2(ang) * corner * 0.17 + vec2f(fract(r1 * 7.37), fract(r3 * 7.91)) + vec2f(0.0, age * 0.08);
  let lod = clamp(log2(max(castleLife_px(d) / size * 170.0, 1.0)), 0.0, 6.0);
  (*v).extra = vec4f(nuv, lod, age);
  (*v).worldNormal = V;
  (*v).uv = corner;
  (*v).user = vec2f(1.0 / max(size * 0.6, 0.15), 0.0);
}`;

const SHADE = /* wgsl */`
fn customShade(si: SurfaceInput, s: Surface) -> vec4f {
  let r2 = dot(si.uv, si.uv);
  let age = si.extra.w;
  let n1 = c_det(si.extra.xy, 0, si.extra.z);
  let n = (n1.r - 0.5) * 1.9 + (n1.g - 0.5) * 1.3;
  var d = saturate1((1.0 - r2) * 1.3 - 0.12 + n * (0.6 + age * 1.2) - age * 0.2);
  d = d * d * (3.0 - 2.0 * d) * (1.0 - smoothstep(0.5, 0.95, r2));
  var a = d * si.color.a;
  if (a < 0.003) { discard; }
  let sd = linearDepth(sceneDepthAt(si.fragCoord));
  let pd = dot(si.worldPos - view.camPos.xyz, view.camFwd.xyz);
  a *= saturate1((sd - pd) * si.user.x);
  let c = si.color.rgb * (0.82 + 0.36 * n1.g);
  return vec4f(c * a, a);
}`;

// hexagonal puffs trim the empty corners of a quad
function puffMesh(mat, n) {
  const g = rawGeo(mat, n * 7);
  for (let i = 0; i < n; i++) {
    g.user(i, n);
    const b = g.vraw(0, 0, 0, 0, 0, 1, 0, 0);
    for (let k = 0; k < 6; k++) { const a = (k / 6) * TAU, x = Math.cos(a) * 1.08, y = Math.sin(a) * 1.08; g.vraw(x, y, 0, 0, 0, 1, x, y); }
    for (let k = 0; k < 6; k++) g.tri(b, b + 1 + k, b + 1 + ((k + 1) % 6));
  }
  return g.build();
}

export async function createSmoke(C, ctx, M, S) {
  const recs = list(C.smoke);
  const out = { count: recs.length, batch: null, particles: () => 0, set() {} };
  if (!recs.length) return out;
  const sh = await M.makeShader({ name: 'castle_life_smoke', code: CODE, vertex: VERT, surface: NO_SURFACE, shade: SHADE });
  if (sh.failed) return out;
  const mat = regMat(ctx, 'smoke', sh, { renderClass: 'transparent', doubleSided: true, castShadow: false, wet: 0, snow: 0, params: [S.smoke, 0, 0, 0] });
  const inst = recs.map((r) => {
    const k = clamp(num(r.k, 1), 0.1, 4);
    return { position: r.p, params: [k, seedOf(r.p, 1), 0.1 + seedOf(r.p, 2) * 0.68, seedOf(r.p, 3) ** 1.5] };
  });
  out.batch = ctx.scene.addInstances(PUFFS.map((n, i) => ({ mesh: puffMesh(mat, n), distance: DIST[i] })),
    { name: 'castle.life.smoke', instances: inst, material: mat, bounds: [0, 15, 0, 80], castShadow: false, layers: 'fx', shelter: false });
  out.set = (v) => { ctx.materials.update(mat, { params: [v, 0, 0, 0] }); out.batch.visible = v > 0.001; };
  out.particles = () => {
    if (!out.batch.visible) return 0;
    const act = hearth(ctx.world) * 1.15 + 0.02; let n = 0;
    for (const i of inst) { const thr = i.params[2] * (1 - 0.65 * sat(i.params[0] - 1)); if (act > thr) n++; }
    return n * PUFFS[0];
  };
  return out;
}
