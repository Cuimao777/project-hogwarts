// Thousands of floating candles: placement, GPU drift, flames, clustered lighting and the baked light volume.
import { Kit, rng, v3, lerp, clamp, saturate, smoothstep, PI, TAU, noise2 } from '../kit.js';
import { COMMON_WGSL } from '../shader.js';
import { half } from '../materials.js';
import { HX, HZ, TOP } from './hall_layout.js';

// instParams: x seed, y threshold (candle goes out when level < threshold), z drift amplitude, w off (1 = extinguished)
// G16: x air strength, y flame gain, z wax gain, w time offset
// G17: xyz extra draught vector, w strength
// G23: x flame size, y far thinning, z halo gain, w wax ambient
// G24: x far start, y far end, z wax glow, w unlit wax visibility
const MOTION = COMMON_WGSL + /* wgsl */`
fn cAir(o: vec3f, t: f32) -> vec3f {
  let A = hG(16u);
  // slow currents wandering through the hall, with occasional travelling gusts
  let q = o * vec3f(0.035, 0.05, 0.03);
  let n = tnoise3(q + vec3f(t * 0.012, t * 0.004, t * 0.008)).rgb - 0.5;
  let wave = sin(o.z * 0.11 - t * 0.9 + o.x * 0.07) * 0.5 + 0.5;
  let gust = smoothstep(0.72, 1.0, wave) * (0.5 + 0.5 * sin(t * 0.13 + o.x * 0.2));
  let D = hG(17u);
  return n * 2.2 * A.x + vec3f(0.5, 0.15, 1.0) * gust * A.x * 0.9 + D.xyz * D.w * (0.6 + 0.8 * (n.x + 0.5));
}
fn cDrift(o: vec3f, seed: f32, amp: f32) -> vec3f {
  let t = world.time.x;
  let ph = seed * 6.2831;
  let sp = 0.3 + fract(seed * 7.13) * 0.45;
  var d = vec3f(sin(t * sp * 0.7 + ph) * 0.12, sin(t * sp + ph * 1.7) * 0.2 + sin(t * sp * 2.3 + ph) * 0.03, cos(t * sp * 0.6 + ph * 2.3) * 0.12);
  d += cAir(o, t) * 0.35;
  d *= amp;
  let g = hGust(o); let gl = length(g);
  if (gl > 0.001) { d += g / gl * min(gl * 0.14, 1.8) * min(amp, 1.0) + vec3f(sin(t * 11.0 + ph), cos(t * 13.0 + ph), sin(t * 9.0 + ph * 3.0)) * min(gl * 0.012, 0.08); }
  return d;
}
fn cLit(ip: vec4f) -> f32 {
  let L = hG(5u).w;
  return smoothstep(ip.y, ip.y + 0.1, L * 1.1) * (1.0 - ip.w);
}
// share of candles kept at a distance, so the far end of the hall stays legible
fn cKeep(seed: f32, dist: f32) -> f32 {
  let F = hG(24u);
  let thin = smoothstep(F.x, F.y, dist) * hG(23u).y;
  let r = fract(seed * 91.37 + 0.13);
  return 1.0 - smoothstep(r, r + 0.12, thin * 1.12);
}
// Looking steeply up, nearby candles would smear toward the frame edges: thin them out there.
fn cSteep(c: vec3f, seed: f32) -> f32 {
  let toV = c - view.camPos.xyz; let d = length(toV);
  let s = smoothstep(0.55, 0.9, view.camFwd.y) * (1.0 - smoothstep(5.0, 13.0, d));
  let r = fract(seed * 57.31 + 0.41);
  return 1.0 - smoothstep(r, r + 0.15, s * 0.85);
}
fn cWind(o: vec3f) -> vec3f { return cAir(o, world.time.x) * 0.5 + hGust(o) * 0.15; }
fn cTilt(w: vec3f, ip: vec4f) -> vec2f {
  let t = world.time.x;
  let a = vec2f(w.x, w.z) * 0.12 * ip.z;
  // each candle hangs at its own slight lean
  let la = fract(ip.x * 13.71) * 6.2831; let lm = fract(ip.x * 29.17);
  let rest = vec2f(cos(la), sin(la)) * (lm * lm * 0.16);
  return rest * 1.15 + a / max(length(a) / 0.5, 1.0) + vec2f(sin(t * 0.8 + ip.x * 40.0), cos(t * 0.7 + ip.x * 31.0)) * 0.025;
}
// up close the eye adapts: hold back intensity so the gradient in wax and flame stays readable
fn cNear(dist: f32) -> f32 { return 1.0 - smoothstep(2.0, 9.0, dist); }
fn cFlameK(seed: f32) -> f32 { return 0.65 + 0.75 * fract(seed * 41.93 + 0.27); }
`;

const WAX_V = /* wgsl */`
fn customVertex(v: ptr<function, VertexData>) {
  let o = (*v).origin; let ip = (*v).instParams;
  let d = cDrift(o, ip.x, ip.z);
  let w = cWind(o);
  let t = world.time.x;
  var r = (*v).worldPos - o;
  let tilt = cTilt(w, ip);
  r = vec3f(r.x + tilt.x * r.y, r.y, r.z + tilt.y * r.y);
  let c = o + d;
  let cd = distance(c, view.camPos.xyz);
  let lit = cLit(ip);
  // snuffed candles withdraw into the dark
  let near = smoothstep(0.6, 1.4, cd) * mix(hG(24u).w, 1.0, saturate1(lit * 3.0 + ip.w)) * cSteep(c, ip.x);
  // foreshorten candles seen from far below
  r.y *= mix(1.0, 0.55, smoothstep(0.6, 0.95, view.camFwd.y));
  (*v).worldPos = c + r * near;
  // metres below the rim
  let hgt = (*v).model[1].y;
  (*v).extra = vec4f((1.0 - (*v).localPos.y) * hgt, (*v).localPos.y, length((*v).model[0].xyz), smoothstep(hG(24u).x, hG(24u).y, cd));
  (*v).user = vec2f((*v).user.x, lit);
}`;
const WAX_S = /* wgsl */`
@group(3) @binding(1) var cVol: texture_3d<f32>;
@group(3) @binding(2) var cVolD: texture_3d<f32>;
`;
const WAX_C = /* wgsl */`
fn customShade(si: SurfaceInput, s: Surface) -> vec4f {
  let o = hG(0u); let e = hG(1u);
  let P = si.worldPos; let N = si.normal; let V = si.V;
  let uvw = vec3f((P.x - o.x) / e.x * 0.5 + 0.5, (P.y - o.y) / e.y, (P.z - o.z) / e.z * 0.5 + 0.5);
  let vol = textureSampleLevel(cVol, linearClamp, uvw, 0.0);
  let vd = textureSampleLevel(cVolD, linearClamp, uvw, 0.0);
  let cand = hG(5u); let sky = hG(2u).rgb;
  let below = max(si.extra.x, 0.0); let lit = si.user.y; let rad = si.extra.z; let far = si.extra.w;
  let alb = vec3f(0.80, 0.70, 0.54) * si.color.rgb;
  let fl = 0.93 + 0.07 * sin(world.time.x * 11.0 + si.instParams.x * 60.0);
  let nv = saturate1(dot(N, V));
  // light of its own flame scattering down through the wax: slim tapers carry it further and glow in the core
  let drip = si.user.x;
  let nearK = cNear(si.dist);
  let reach = (0.03 + rad * 0.03) * mix(1.15, 0.85, saturate1((rad - 0.7) / 0.8));
  let stri = 0.9 + 0.2 * tnoise(vec2f(atan2(N.z, N.x) * 0.8 + si.instParams.x * 7.0, below * 3.0)).r;
  let s1 = exp(-below / reach); let s2 = exp(-below / (reach * 3.0));
  let glow = (s1 * 1.5 + s2 * 0.2) * stri;
  // the core is brightest; thin drips catch extra light
  let thick = mix(0.45, 1.1, pow(nv, 0.7)) * (1.0 + drip * 0.5);
  let top = saturate1(N.y) * step(below, 0.03);
  let gcol = mix(vec3f(1.0, 0.24, 0.04), vec3f(1.0, 0.5, 0.14), saturate1(s1 * 1.1));
  let selfL = (gcol * glow * thick + vec3f(1.0, 0.55, 0.2) * top * 0.6) * lit * fl * hG(24u).z * cFlameK(si.instParams.x) * mix(1.0, 0.32, nearK);
  let dirl = normalize(vd.xyz * 2.0 - 1.0 + vec3f(0.0, 0.8, 0.0));
  let wrap = saturate1(dot(N, dirl) * 0.6 + 0.4);
  let fd = normalize(vec3f(select(-0.8, 0.8, world.lightning.y > 0.0), 0.8, 0.0));
  let amb = vol.rgb * cand.rgb * cand.w * (0.06 + 0.45 * wrap) * hG(23u).w + sky * (0.55 + 0.45 * N.y) * mix(1.0, 0.6, nearK) + hG(2u).w * vec3f(0.55, 0.72, 1.0) * (0.05 + saturate1(dot(N, fd))) * 0.5;
  let key = hG(4u).rgb * saturate1(dot(N, hG(3u).xyz) * 0.6 + 0.4) * 0.1;
  // neighbours shine through the thin edges
  let rim = pow(1.0 - nv, 2.5) * (vol.rgb * cand.rgb * vec3f(1.0, 0.8, 0.6) * cand.w * 0.16 + sky * 0.3);
  var c = (alb * (amb + key) + rim * alb) * mix(1.0, 0.7, nearK) + selfL * si.color.rgb;
  // distant wax sinks into the warm air
  c = mix(c, c * 0.55 + cand.rgb * cand.w * 0.03, far);
  c *= hG(16u).z;
  return vec4f(applyFog(c, P), 1.0);
}`;

const FL_V = /* wgsl */`
fn customVertex(v: ptr<function, VertexData>) {
  let o = (*v).origin; let ip = (*v).instParams;
  let M = (*v).model; let s = length(M[0].xyz);
  let G23 = hG(23u);
  let t = world.time.x;
  let w = cWind(o);
  let tilt = cTilt(w, ip);
  let hgt = M[1].y;
  let base = o + cDrift(o, ip.x, ip.z);
  let c = base + vec3f(tilt.x * hgt, hgt * mix(1.0, 0.55, smoothstep(0.6, 0.95, view.camFwd.y)) - 0.004 * s, tilt.y * hgt);
  let toC = view.camPos.xyz - c; let dist = length(toC); let V = toC / max(dist, 1e-3);
  let lit = cLit(ip) * cKeep(ip.x, dist) * cSteep(base, ip.x);
  var right = cross(vec3f(0, 1, 0), V);
  let steep = smoothstep(0.6, 0.97, abs(V.y));
  right = normalize(mix(right / max(length(right), 1e-4), view.camRight.xyz, steep) + vec3f(1e-5, 0, 0));
  let upv = normalize(cross(V, right));
  let px = dist * view.camFwd.w * 2.0 * view.viewport.w;
  let fw = 0.036 * G23.x * (0.7 + 0.3 * s) * cFlameK(ip.x) * (0.5 + 0.5 * lit);
  let grow = max(1.0, px * 1.8 / fw);
  let q = vec2f((*v).localPos.x * 2.0, (*v).localPos.y * 2.0 - 1.0);
  let ext = 7.0;
  let size = fw * 0.5 * grow * ext;
  let lean = (w + vec3f(sin(t * 5.0 + ip.x * 40.0), 0.0, cos(t * 6.3 + ip.x * 23.0)) * 0.12) * 0.5;
  let ll = length(lean); let L = lean / max(ll, 1.0);
  let fore = mix(1.0, 0.4, smoothstep(0.45, 0.95, abs(V.y)));
  let soft = smoothstep(hG(24u).x * 0.7, hG(24u).y, dist);
  let fh = fw * mix((2.6 + 0.8 * fract(ip.x * 5.3)) * fore, 1.2, max(saturate1((grow - 1.0) * 0.6), soft)) * grow;
  let ctr = c + upv * fh * 0.45;
  let hy = max(size, fh * 1.4);
  var p = ctr + right * q.x * size + upv * q.y * hy + L * fh * max(q.y + 0.3, 0.0) * 0.8;
  p += V * 0.03 * s;
  if (lit < 0.01 || dist < 0.4) { p = c; }
  (*v).worldPos = p;
  (*v).worldNormal = V;
  (*v).uv = vec2f(q.x * ext, 0.45 + q.y * hy / fh);
  (*v).extra = vec4f(lit, 1.0 / (grow * grow), grow, hy / fh);
  (*v).user = vec2f(dot(L, right), soft);
}`;
const FL_C = /* wgsl */`
fn customShade(si: SurfaceInput, s: Surface) -> vec4f {
  let seed = si.instParams.x; let t = world.time.x;
  let lit = si.extra.x; let energy = si.extra.y; let grow = si.extra.z;
  let sp = 0.8 + fract(seed * 3.7) * 0.5;
  let fl = 0.84 + 0.16 * sin(t * 13.0 * sp + seed * 50.0) * sin(t * 7.1 * sp + seed * 31.0) + 0.06 * sin(t * 23.0 + seed * 90.0);
  let y = si.uv.y / (0.9 + 0.14 * sin(t * 9.0 * sp + seed * 70.0));
  let yy = clamp(y, 0.0, 1.0);
  let x = si.uv.x + sin(yy * 5.0 - t * 12.0 + seed * 20.0) * 0.14 * yy * yy - si.user.x * yy * yy * 2.0;
  // teardrop: round belly low down, drawn out to a fine tip
  let prof = 2.6 * pow(yy, 0.55) * pow(1.0 - yy, 1.15);
  let d = abs(x) / max(prof, 1e-3);
  let inside = smoothstep(-0.02, 0.03, y) * (1.0 - smoothstep(0.85, 1.0, y));
  let body = (1.0 - smoothstep(0.45, 1.25, d)) * inside;
  let core = (1.0 - smoothstep(0.1, 0.8, d)) * smoothstep(0.14, 0.32, yy) * (1.0 - smoothstep(0.45, 0.85, yy)) * inside;
  let dark = (1.0 - smoothstep(0.0, 0.6, d)) * (1.0 - smoothstep(0.08, 0.3, yy)) * inside;
  let blue = (1.0 - smoothstep(0.7, 1.25, d)) * mix(0.55, 1.0, smoothstep(0.1, 0.8, d)) * (1.0 - smoothstep(0.04, 0.24, yy)) * inside;
  let nearK = cNear(si.dist);
  let edgeC = mix(vec3f(1.0, 0.42, 0.1), vec3f(1.0, 0.28, 0.05), smoothstep(0.5, 1.0, yy));
  let fk = mix(1.0, 0.16, nearK);
  var f = (edgeC * body * 4.0 * (1.0 - dark * 0.6) + vec3f(1.0, 0.74, 0.42) * core * 10.0) * fk;
  f = f * (1.0 - blue * 0.85) + vec3f(0.12, 0.25, 1.0) * blue * mix(1.1, 0.36, nearK);
  let r = length(vec2f(si.uv.x / 7.0, (si.uv.y - 0.45) / si.extra.w));
  let halo = (exp(-r * r * 7.0) * 0.12 + exp(-r * r * 30.0) * 0.6) * (1.0 - smoothstep(0.55, 1.0, r));
  let far = max(saturate1((grow - 1.0) * 0.6), si.user.y);
  // distant flames soften into dim, round glows
  let pt = exp(-r * r * 45.0) * 0.8 + exp(-r * r * 12.0) * 0.12;
  let keep = mix(1.0, energy, 0.8) * mix(1.0, 0.5, si.user.y);
  var c = mix(f, vec3f(1.0, 0.5, 0.17) * pt * 8.0, far * 0.9) * keep;
  c += vec3f(1.0, 0.44, 0.12) * halo * hG(23u).z * mix(0.45, 0.9, far) * mix(1.0, energy, 0.7) * mix(1.0, 0.35, nearK);
  c *= fl * lit * hG(16u).y * si.color.rgb;
  c *= smoothstep(0.6, 1.6, si.dist);
  if (world.render.y > 0.5) { c *= fogEval(view.camPos.xyz, si.worldPos).a; }
  return vec4f(c, 0.0);
}`;

// ---------------------------------------------------------------- placement
export function placeCandles(lay, N = 2100) {
  const R = rng('hall-candles'), C = [];
  const clear = [[-3, 9, -25, 2.4], [0, 6, -6, 2.2], [0, 1.7, -40, 4], [-1.5, 6.5, -22, 1.3]];
  const avoid = lay.avoid || [];
  // the canopy keeps well above head height, lifts over the central aisle and in front of the dais
  const floorAt = (x, z) => 3.3 + 2.0 * (1 - smoothstep(0.8, 2.6, Math.abs(x))) + 1.8 * smoothstep(27, 33, z) + 1.0 * smoothstep(-34, -39, z);
  const ok = (x, y, z, low) => Math.abs(x) < 11.4 && z > -40 && z < 40 && y > (low ? 2.5 : floorAt(x, z)) && y < 15 && lay.railDist(x, y, z) > 1.6
    && !clear.some((c) => Math.hypot(c[0] - x, c[1] - y, c[2] - z) < c[3])
    && !avoid.some((b) => Math.abs(x - b[0]) < b[3] && y > b[1] - 0.6 && y < b[4] && Math.abs(z - b[2]) < 0.8);
  const add = (x, y, z, knot = -1, low = false) => {
    if (!ok(x, y, z, low)) return false;
    const v = R.int(0, 3);
    const s = lerp(0.7, 1.45, Math.pow(R(), 1.3)) * lerp(1, 1.25, smoothstep(6, 12, y));
    // slim tapers run long, stout pillars run short
    const h = (v === 2 ? R.range(0.08, 0.2) : v === 3 ? R.range(0.2, 0.42) : R.range(0.1, 0.34)) * (0.6 + 0.4 * s);
    C.push({ x, y, z, s, h, seed: R(), v, amp: R.range(0.5, 1.3), e: R.range(0.7, 1.25), knot });
    return true;
  };
  // slow swells running down each table
  const swell = (ti, z) => 4.9 + 0.7 * Math.sin(z * 0.13 + ti * 1.9) + 0.35 * Math.sin(z * 0.31 + ti * 0.7);
  const knots = [];
  // constellations over the tables, staggered so that pools of light alternate with shadow
  const pitch = 12.4;
  lay.tables.forEach((t, ti) => {
    const phase = [0.15, 0.6, 0.35, 0.85][ti % 4];
    for (let z = t.z0 + 1.5 + phase * pitch; z < t.z1 + 0.5; z += pitch * R.range(0.9, 1.1)) {
      const kz = z + R.range(-1, 1);
      knots.push({ x: t.x + R.range(-0.4, 0.4), y: swell(ti, kz) - 0.6, z: kz, r: R.range(1.0, 1.4), rz: R.range(2.0, 2.8), n: R.int(32, 42), sy: R.range(0.5, 0.8), main: true });
    }
  });
  for (const x of [-7.2, -2.5, 2.5, 7.2]) knots.push({ x, y: 5.6 + Math.abs(x) * 0.06, z: 37.4, r: 1.2, rz: 0.7, n: 22, sy: 0.5, main: true, dais: true });
  knots.forEach((k, ki) => {
    for (let i = 0, tries = 0; i < k.n && tries < k.n * 3; tries++) {
      const a = R() * TAU, d = Math.min(2.2, Math.abs(R.gauss()));
      // a loose lens, sagging in the middle, with a few strays above
      const y = k.y + R.gauss() * k.sy * 0.6 + (R() < 0.12 ? Math.abs(R.gauss()) * 1.3 : 0) + d * 0.3;
      if (add(k.x + Math.cos(a) * d * k.r, y, k.z + Math.sin(a) * d * k.rz, ki)) i++;
    }
    // a few accents hanging lower beneath some constellations
    if (!k.dais && R() < 0.5) for (let i = R.int(1, 3); i > 0; i--) add(k.x + R.gauss() * 0.3, R.range(2.6, 3.1), k.z + R.gauss() * 0.6, ki, true);
  });
  // a few foreground accents framing the hero cameras
  for (const [x, y, z] of [[-4.6, 8.6, -21.5], [-4.1, 9.4, -20.6], [0.6, 8.2, -21.0], [1.2, 9.0, -20.2], [-0.2, 7.6, -18.5], [-3.4, 6.6, -19.2], [-3.0, 7.3, -18.4], [0.9, 6.2, -19.0], [1.3, 7.0, -18.0], [-2.6, 5.6, -17.0]]) add(x, y, z);
  // a loose garland framing the camera rail
  for (let i = 0; i < 80; i++) {
    const a = lay.rail[2 + (i % 2)], b = lay.rail[3 + (i % 2)]; if (!a || !b) break;
    const p = v3.lerp(a, b, R()), an = R() * TAU, r = R.range(2.0, 4.0);
    add(p[0] + Math.cos(an) * r, p[1] + Math.sin(an) * r * 0.6, p[2] + R.gauss());
  }
  // layered canopy: drifting ribbons over the tables, broken by gaps, with a thinner tier above
  let guard = 0;
  while (C.length < N && guard++ < N * 60) {
    const u = R(), ti = R.int(0, 3), t = lay.tables[ti], z = R.range(-38, 36);
    const gap = noise2(ti * 3.1 + 0.5, z * 0.11, 7);
    const meander = 0.7 * Math.sin(z * 0.21 + ti * 2.3);
    if (u < 0.7) {
      if (R() > smoothstep(-0.25, 0.2, gap)) continue;
      const x = t.x + meander + R.gauss() * 0.85;
      add(x, swell(ti, z) + 0.5 + R.gauss() * 0.45 + Math.abs(x - t.x) * 0.25, z);
    } else if (u < 0.95) {
      const g2 = noise2(ti * 1.7 + 9, z * 0.08, 11);
      if (R() > smoothstep(-0.15, 0.25, g2)) continue;
      const x = t.x - meander + R.gauss() * 1.3;
      add(x, swell(ti, z) + 2.9 + 0.8 * Math.sin(z * 0.09 + ti) + R.gauss() * 0.6, z);
    } else {
      // rare strays rising toward the vault, mostly near the walls
      const x = (R() < 0.5 ? -1 : 1) * R.range(5, 11);
      add(x, 9.5 + Math.pow(R(), 1.5) * 4.0, z);
    }
  }
  C.knots = knots;
  // extinguish order: a ragged wave running down the hall
  for (const c of C) c.th = 0.45 * ((c.z + 42) / 84) + R() * 0.45 + noise2(c.x * 0.1, c.z * 0.1, 3) * 0.2 + (c.y - 6) * 0.012;
  // rank-normalise so that level L keeps roughly L of the candles lit
  C.slice().sort((a, b) => a.th - b.th).forEach((c, i, A) => (c.th = (i / A.length) * 0.98));
  return C;
}

// ---------------------------------------------------------------- clustering
export function clusterCandles(C) {
  const cells = new Map();
  const knots = C.knots || [];
  for (const c of C) {
    const kn = knots[c.knot];
    let key, band;
    if (kn?.main) { key = 'k' + c.knot; band = 0; }
    else { band = c.y < 7.0 ? 1 : 2; key = band + '|' + Math.floor((c.x + 15) / (band === 1 ? 7.5 : 10)) + '|' + Math.floor((c.z + 45) / (band === 1 ? 11.25 : 15)); }
    let g = cells.get(key); if (!g) cells.set(key, (g = { x: 0, y: 0, z: 0, n: 0, band, list: [], knot: kn?.main ? kn : null }));
    g.x += c.x; g.y += c.y; g.z += c.z; g.n++; g.list.push(c);
  }
  const out = [];
  for (const g of cells.values()) {
    g.x /= g.n; g.y /= g.n; g.z /= g.n;
    g.th = Float32Array.from(g.list.map((c) => c.th).sort((a, b) => a - b));
    g.seed = out.length * 1.37;
    g.gain = g.knot ? (g.knot.dais ? 1.3 : 1.12) : 1;
    g.lit = (L) => { if (L >= 0.999) return 1; const x = L * 1.1 - 0.05; let lo = 0, hi = g.n; while (lo < hi) { const m = (lo + hi) >> 1; if (g.th[m] < x) lo = m + 1; else hi = m; } return lo / g.n; };
    g.list.forEach((c, i) => { c.cl = g; c.rep = i % 3 === 0; });
    g.list = null;
    if (g.n >= 4) out.push(g);
  }
  return out;
}

export const litCPU = (c, L) => smoothstep(c.th, c.th + 0.1, L * 1.1);
const _d = [0, 0, 0];
/** CPU mirror of the individual part of cDrift. */
export function driftCPU(c, t) {
  const ph = c.seed * 6.2831, f = c.seed * 7.13, sp = 0.3 + (f - Math.floor(f)) * 0.45;
  _d[0] = Math.sin(t * sp * 0.7 + ph) * 0.12 * c.amp; _d[1] = (Math.sin(t * sp + ph * 1.7) * 0.2 + Math.sin(t * sp * 2.3 + ph) * 0.03) * c.amp; _d[2] = Math.cos(t * sp * 0.6 + ph * 2.3) * 0.12 * c.amp;
  return _d;
}

// ---------------------------------------------------------------- baked volume
export function bakeVolume(W, C, extra = []) {
  const nx = 16, ny = 20, nz = 44;
  // splat candles into a coarse emitter grid
  const em = new Map();
  for (const c of C) {
    const key = ((c.x + 16) / 3 | 0) + ',' + ((c.y / 3) | 0) + ',' + ((c.z + 45) / 3 | 0);
    let e = em.get(key); if (!e) em.set(key, (e = [0, 0, 0, 0]));
    e[0] += c.x; e[1] += c.y; e[2] += c.z; e[3]++;
  }
  const E = [...em.values()].map((e) => [e[0] / e[3], e[1] / e[3], e[2] / e[3], e[3]]);
  const A = new Float32Array(nx * ny * nz * 4), D = new Float32Array(nx * ny * nz * 4);
  let mx = 0;
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const x = ((i + 0.5) / nx * 2 - 1) * HX, y = ((j + 0.5) / ny) * TOP, z = ((k + 0.5) / nz * 2 - 1) * HZ;
    let s = 0, dx = 0, dy = 0, dz = 0;
    for (const e of E) {
      const ax = e[0] - x, ay = e[1] - y, az = e[2] - z, d2 = ax * ax + ay * ay + az * az;
      if (d2 > 400) continue;
      const w = (e[3] / (d2 + 5)) * (1 - d2 / 400) * (1 - d2 / 400), il = 1 / Math.sqrt(d2 + 0.01);
      s += w; dx += ax * il * w; dy += ay * il * w; dz += az * il * w;
    }
    const o = ((k * ny + j) * nx + i) * 4;
    A[o] = s; mx = Math.max(mx, s);
    const l = Math.hypot(dx, dy, dz) || 1;
    D[o] = dx / l; D[o + 1] = dy / l; D[o + 2] = dz / l; D[o + 3] = s > 0 ? saturate((l / s) * 1.3) : 0;
    // sky visibility: falls off toward the walls and under the gallery
    const wd = Math.min(HX - Math.abs(x), HZ - Math.abs(z));
    let vis = lerp(0.55, 1, smoothstep(0, 7, wd + y * 0.12));
    if (y < 5.5 && HX - Math.abs(x) < 2.5) vis *= 0.6;
    A[o + 3] = vis;
  }
  const a16 = new Uint16Array(A.length), d16 = new Uint16Array(A.length);
  const norm = 1 / (mx * 0.6);
  for (let o = 0; o < A.length; o += 4) {
    const v = Math.pow(Math.min(1.6, A[o] * norm), 1.5);
    a16[o] = half(v); a16[o + 1] = half(v * 0.92); a16[o + 2] = half(v * 0.85); a16[o + 3] = half(A[o + 3]);
    d16[o] = half(D[o] * 0.5 + 0.5); d16[o + 1] = half(D[o + 1] * 0.5 + 0.5); d16[o + 2] = half(D[o + 2] * 0.5 + 0.5); d16[o + 3] = half(D[o + 3]);
  }
  W.mats.setVolume(nx, ny, nz, a16, d16);
}

// ---------------------------------------------------------------- meshes
function candleMesh(ctx, mat, v, lo) {
  // built at nominal height 0.3 and normalised in y; instance scales y by height
  const k = new Kit(512), R = rng('c' + v); k.material(mat);
  const H = 0.3, r = [0.021, 0.027, 0.036, 0.016][v];
  k.user(0, 0);
  if (lo) {
    k.lathe2(0, 0, 0, [[0, 0], [r, 0.005], [r, H * 0.75], [r, H * 0.92], [r, H], [0, H]], { seg: 5, fixed: true, crease: 80 });
  } else {
    const P = [[0, 0], [r * 0.8, 0], [r, 0.008], [r, H * 0.4], [r, H * 0.7], [r, H * 0.85], [r * 1.02, H * 0.94], [r * 1.08, H - 0.008], [r * 0.95, H], [r * 0.6, H - 0.008], [0, H - 0.012]];
    k.lathe2(0, 0, 0, P, { seg: 12, fixed: true, crease: 75, mod: (a, t, i) => (i >= 6 && i <= 8 ? 1 + 0.07 * Math.sin(a * 3 + v) : 1) });
    k.user(1, 0);
    const n = 3 + v;
    for (let i = 0; i < n; i++) {
      const a = R() * TAU, L = R.range(0.04, 0.22), w = r * R.range(0.16, 0.28), wob = R() * 6;
      const pts = []; for (let j = 0; j <= 8; j++) { const t = j / 8, e = r * (0.96 + 0.06 * t), aa = a + Math.sin(t * 5 + wob) * 0.08; pts.push([Math.cos(aa) * e, H - 0.006 - L * t, Math.sin(aa) * e]); }
      k.pipe(pts, (t) => w * (0.8 + 0.2 * Math.sin(t * 11 + i) + 0.55 * Math.exp(-(((t - 0.9) / 0.07) ** 2))) * (t > 0.97 ? 0.3 : 1), 5);
    }
    if (v % 2) k.lathe2(r * 0.3, -0.035, 0, [[0, 0], [r * 0.22, 0.006], [r * 0.26, 0.012], [r * 0.18, 0.022], [r * 0.5, 0.037]], { seg: 6, fixed: true, crease: 80 });
    k.user(0, 0); k.c(0.02); k.cyl(0, H - 0.012, 0, 0.0018, 0.0014, 0.024, 4, 0);
  }
  k.edit(0, (p) => { p[1] /= H; });
  return ctx.scene.createMesh(k, { name: 'halls.candle' + v + (lo ? 'lo' : '') });
}

export function compileCandles(ctx, buf, vol) {
  const b0 = { type: 'storage', resource: buf };
  return Promise.all([
    ctx.renderer.createShader({ name: 'halls_cwax', code: MOTION + WAX_S, vertex: WAX_V, surface: 'fn customSurface(si: SurfaceInput, s: ptr<function, Surface>) {}', shade: WAX_C, bindings: [b0, { type: 'texture3d', resource: vol[0] }, { type: 'texture3d', resource: vol[1] }] }),
    ctx.renderer.createShader({ name: 'halls_cflame', code: MOTION, vertex: FL_V, surface: 'fn customSurface(si: SurfaceInput, s: ptr<function, Surface>) {}', shade: FL_C, bindings: [b0] }),
  ]);
}

export async function createCandles(room, W, lay, compiled) {
  const ctx = W.ctx, M = W.mats;
  const C = placeCandles(lay);
  const clusters = clusterCandles(C);
  bakeVolume(W, C);
  const [wax, fl] = await (compiled || compileCandles(ctx, M.buf, M.vol));
  if (compiled && wax.setBinding) { wax.bindings[1] = M.vol[0]; wax.setBinding(2, M.vol[1]); }
  const wm = ctx.materials.register('halls_cwax', { shader: wax, interior: true, castShadow: false, color: [1, 1, 1] });
  const fm = ctx.materials.register('halls_cflame', { shader: fl, renderClass: 'additive', doubleSided: true, color: [1, 1, 1] });
  const R = rng('cc');
  for (const c of C) { c.w = room.W(c.x, c.y, c.z); c.on = true; c.tint = [1, R.range(0.9, 1), R.range(0.78, 0.95), 1]; }
  const batches = [];
  for (let v = 0; v < 4; v++) {
    const list = C.filter((c) => c.v === v);
    const lods = [{ mesh: candleMesh(ctx, wm, v, false), distance: 8 }, { mesh: candleMesh(ctx, wm, v, true), distance: 260 }];
    const b = ctx.scene.addInstances(lods, { name: 'halls.candles' + v, castShadow: false, layers: 'interior', boundsPadding: 1.5, maxDistance: 260,
      instances: list.map((c) => ({ position: c.w, rotation: c.seed * 6.28, scale: [c.s, c.h, c.s], color: c.tint, params: [c.seed, c.th, c.amp, 0] })) });
    list.forEach((c, i) => { c.wb = b; c.wi = i; });
    room.addBatch(b, 0); batches.push(b);
  }
  const q = new Kit(8); q.material(fm);
  for (const [x, y] of [[-0.5, 0], [0.5, 0], [0.5, 1], [-0.5, 1]]) q.vertex(x, y, 0, 0, 0, 1, x + 0.5, y);
  q.quadIdx(0, 1, 2, 3);
  const fb = ctx.scene.addInstances(ctx.scene.createMesh(q, { name: 'halls.cflame' }), { name: 'halls.cflames', castShadow: false, layers: 'interior', boundsPadding: 2, maxDistance: 300,
    instances: C.map((c) => ({ position: c.w, scale: [c.s, c.h, c.s], color: [1, 0.86 + c.seed * 0.14, 0.75 + (c.e - 0.7) * 0.45, 1], params: [c.seed, c.th, c.amp, 0] })) });
  C.forEach((c, i) => (c.fi = i));
  room.addBatch(fb, 0);
  W.stats.instances += C.length;
  const setOn = (c, on) => { c.on = on; c.wb.setParams(c.wi, c.seed, c.th, c.amp, on ? 0 : 1); fb.setParams(c.fi, c.seed, c.th, c.amp, on ? 0 : 1); };
  for (const g of clusters) g.w = room.W(g.x, g.y, g.z);
  // world-space view for other systems (the magic module reads debug.hall.candles.C)
  const world = C.map((c) => ({ x: c.w[0], y: c.w[1], z: c.w[2], w: c.w, h: c.h, th: c.th }));
  return { C, list: C, world, clusters, setOn, fb, batches: [...batches, fb] };
}
