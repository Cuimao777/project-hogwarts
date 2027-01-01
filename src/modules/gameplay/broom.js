// A hand-made flying broom: carved walnut shaft, stitched leather grip, brass fittings,
// iron stirrups and a withy-bound tail of individual birch twigs that shiver in the airstream.
// Model space: nose toward -Z, origin under the rider.
import { v3, rng, noise2, smoothstep, lerp, clamp } from './util.js';

const WOOD = 0, LEATHER = 1, BRASS = 2, IRON = 3, TWIG = 4, WITHY = 5, INLAY = 7;

const CODE = /* wgsl */`
fn gp_h(p: vec3f) -> f32 { return hash13(p); }
fn gp_n(p: vec3f) -> f32 { return vnoise3(p); }
fn gp_fbm(p: vec3f) -> f32 { return vnoise3(p) * 0.55 + vnoise3(p * 2.07 + 11.3) * 0.3 + vnoise3(p * 4.13 + 5.1) * 0.15; }
fn gp_bump(n: vec3f, q: vec3f, k: f32) -> vec3f { return normalize(n + (q - n * dot(q, n)) * k); }
`;

const VERTEX = /* wgsl */`
fn customVertex(v: ptr<function, VertexData>) {
  let w = (*v).user.y;
  if (w <= 0.0) { return; }
  let sp = (*v).instParams.x;          // 0..1 airspeed
  let t = world.time.x;
  let lp = (*v).localPos;
  let M = (*v).model;
  var off = vec3f(0.0);
  {
    let ph = dot(lp.xy, vec2f(91.0, 57.0));
    let a = (0.002 + 0.012 * sp) * w * w;
    off = vec3f(sin(t * 23.0 + ph) * a + (*v).instParams.z * 0.05 * w * w, cos(t * 19.0 + ph * 1.3) * a + (*v).instParams.w * 0.04 * w * w, 0.0);
  }
  (*v).worldPos += (M * vec4f(off, 0.0)).xyz;
}`;

const SURFACE = /* wgsl */`
fn customSurface(si: SurfaceInput, s: ptr<function, Surface>) {
  let kind = i32(si.user.x + 0.5);
  let p = si.localPos;
  let tint = si.color.rgb;
  let wear = si.extra.z;
  let fine = detailFade(si, 0.004);
  (*s).interior = si.instParams.y;
  (*s).snowMask = 0.0;
  (*s).wetMask = 0.6 * (1.0 - si.instParams.y);
  switch (kind) {
    case 0: { // oiled walnut, grain running along the shaft
      let q = vec3f(p.x * 60.0, p.y * 60.0, p.z * 3.0);
      let warp = gp_fbm(q * 0.7);
      let ring = fract((length(p.xy - vec2f(0.05, 0.08)) * 260.0) + warp * 5.0);
      let late = smoothstep(0.55, 0.95, ring) * (1.0 - smoothstep(0.95, 1.0, ring));
      let fib = gp_n(vec3f(p.x * 900.0, p.y * 900.0, p.z * 40.0));
      let pore = smoothstep(0.72, 0.9, gp_n(vec3f(p.x * 1600.0, p.y * 1600.0, p.z * 160.0))) * fine;
      let figure = gp_fbm(vec3f(p.x * 25.0, p.y * 25.0, p.z * 6.0));
      var c = mix(vec3f(0.135, 0.070, 0.034), vec3f(0.058, 0.028, 0.014), late * 0.75 + (figure - 0.5) * 0.8);
      c *= 0.85 + 0.3 * mix(0.5, fib, fine);
      c *= 1.0 - pore * 0.35;
      // hand-polished wear lightens and smooths
      c = mix(c, c * vec3f(1.5, 1.4, 1.25), wear * 0.6);
      let scr = smoothstep(0.93, 1.0, gp_n(vec3f(p.x * 300.0 + p.z * 40.0, p.y * 300.0, p.z * 90.0))) * fine;
      (*s).albedo = max(c, vec3f(0.0)) * tint;
      (*s).roughness = clamp(0.30 + late * 0.12 + pore * 0.25 - wear * 0.1 + scr * 0.2 + (figure - 0.5) * 0.15, 0.12, 0.8);
      (*s).sheen = 0.5;
      let g = vec3f(gp_n(q * 6.0) - 0.5, gp_n(q * 6.0 + 3.7) - 0.5, (fib - 0.5));
      (*s).normal = gp_bump(si.normal, g + vec3f(late - 0.3) * 0.3, 0.10 * fine + 0.03);
    }
    case 1: { // wrapped leather
      let cell = gp_n(p * 700.0); let cell2 = gp_n(p * 260.0 + 4.0);
      let crease = smoothstep(0.45, 0.5, abs(gp_n(p * 180.0) - 0.5) + 0.42);
      var c = mix(vec3f(0.045, 0.026, 0.016), vec3f(0.085, 0.050, 0.030), cell2);
      c = mix(c, vec3f(0.14, 0.09, 0.055), wear * smoothstep(0.3, 0.8, gp_fbm(p * 90.0)));
      c *= 0.8 + 0.4 * mix(0.5, cell, fine);
      // saddle stitching along the wrap edge
      let st = step(0.5, fract(si.uv.x * 160.0)) * (1.0 - smoothstep(0.0006, 0.0012, abs(si.uv.y - 0.004)));
      c = mix(c, vec3f(0.26, 0.2, 0.13), st * fine * 0.6);
      (*s).albedo = c * tint;
      (*s).roughness = 0.52 - wear * 0.15 + (cell - 0.5) * 0.2;
      (*s).normal = gp_bump(si.normal, vec3f(cell - 0.5, cell2 - 0.5, crease - 0.5), 0.35 * fine);
    }
    case 2, 7: { // aged brass
      let tarn = gp_fbm(p * 120.0);
      let brush = gp_n(vec3f(p.x * 200.0, p.y * 200.0, p.z * 3000.0));
      let cav = 1.0 - si.extra.x;
      let age = saturate1(smoothstep(0.45, 0.75, tarn) * 0.7 + cav * 1.5 - wear * 0.5);
      var c = mix(vec3f(0.86, 0.62, 0.30), vec3f(0.30, 0.22, 0.12), age);
      var r = 0.24 + age * 0.3 + (brush - 0.5) * 0.1;
      if (kind == 7) { // engraved chevrons
        let e = abs(fract(si.uv.x * 90.0 + abs(fract(si.uv.y * 40.0) - 0.5)) - 0.5);
        let line = (1.0 - smoothstep(0.04, 0.12, e)) * fine;
        c *= 1.0 - line * 0.6; r += line * 0.2;
      }
      (*s).albedo = c * tint; (*s).metallic = 1.0; (*s).roughness = r;
    }
    case 3: { // forged iron
      let ham = vec3f(gp_n(p * 160.0), gp_n(p * 160.0 + 7.0), gp_n(p * 160.0 + 13.0)) - 0.5;
      let rust = smoothstep(0.55, 0.8, gp_fbm(p * 70.0));
      (*s).albedo = mix(mix(vec3f(0.16, 0.155, 0.15), vec3f(0.5, 0.48, 0.46), wear), vec3f(0.16, 0.07, 0.03), rust * (1.0 - wear)) * tint;
      (*s).metallic = 1.0 - rust * 0.7 * (1.0 - wear);
      (*s).roughness = 0.42 + rust * 0.3 - wear * 0.15;
      (*s).normal = gp_bump(si.normal, ham, 0.3);
    }
    case 4: { // birch twigs with pale lenticels
      let len = smoothstep(0.8, 0.86, gp_n(vec3f(si.uv.x * 400.0, si.uv.y * 90.0, p.x * 50.0)));
      let bark = gp_n(vec3f(si.uv * vec2f(600.0, 60.0), 1.0));
      var c = vec3f(0.16, 0.095, 0.055) * tint * (0.75 + 0.5 * bark);
      c = mix(c, vec3f(0.36, 0.31, 0.25), len * 0.5 * fine);
      (*s).albedo = c; (*s).roughness = 0.62 + (bark - 0.5) * 0.2; (*s).translucency = 0.15;
    }
    case 5: { // willow withy
      let f = gp_n(vec3f(si.uv.x * 500.0, si.uv.y * 30.0, 2.0));
      (*s).albedo = vec3f(0.30, 0.20, 0.10) * tint * (0.7 + 0.6 * f);
      (*s).roughness = 0.55;
    }
    default: {}
  }
}`;

export async function createBroom(ctx) {
  const shader = await ctx.renderer.createShader({ name: 'gameplay_broom', code: CODE, vertex: VERTEX, surface: SURFACE });
  ctx.materials.register('gameplay_broom', { color: [0.15, 0.07, 0.03], roughness: 0.4, snow: 0, doubleSided: true });
  const b = buildBroom(ctx);
  // the extra noReflect bit keeps the broom visible inside pocket rooms, whose view mask drops the default layer
  const batch = ctx.scene.add(b, { name: 'gameplay.broom', layers: ['default', 'noReflect'], dynamic: true, shader: shader.failed ? undefined : shader, visible: false, castShadow: true, shadowDistance: 60, boundsPadding: 0.5, noCull: true });
  return { batch, triangles: b.triangleCount };
}

// Centre line of the shaft. z from -1.25 (nose) to 0.55 (inside the tail).
const Z0 = -1.28, Z1 = 0.5;
function axis(z) {
  const u = (z - Z0) / (Z1 - Z0); // 0 nose .. 1 tail
  const y = 0.075 * Math.pow(saturateN(1 - u / 0.32), 2.2) + 0.018 * Math.sin(u * Math.PI * 1.6 + 0.4) - 0.012 * smoothstep(0.55, 0.8, u);
  const x = 0.008 * Math.sin(u * 7.0 + 1.0) * (1 - smoothstep(0.8, 1, u)) + 0.004 * noise2(u * 5, 3.3);
  return [x, y, z];
}
const saturateN = (x) => clamp(x, 0, 1);
function radius(z) {
  const u = (z - Z0) / (Z1 - Z0);
  let r = lerp(0.0165, 0.0215, smoothstep(0.0, 0.7, u));
  r += 0.004 * Math.exp(-(((z + 0.02) / 0.16) ** 2));       // swell under the seat
  r -= 0.0015 * Math.exp(-(((z + 0.62) / 0.12) ** 2));      // slimmer grip
  r *= 1 + 0.05 * noise2(z * 9, 1.7);
  // turned beads behind the nose
  for (const [c, a, w] of [[-1.16, 0.006, 0.012], [-1.125, 0.0035, 0.007], [-1.10, 0.0025, 0.006], [-0.80, 0.003, 0.01], [-0.44, 0.003, 0.01]]) r += a * Math.exp(-(((z - c) / w) ** 2));
  return r;
}
function frame(z) {
  const a = axis(z - 0.01), c = axis(z + 0.01), t = v3.norm(v3.sub(c, a));
  const x = v3.norm(v3.cross([0, 1, 0], t)), y = v3.cross(t, x);
  return { o: axis(z), t, x, y };
}
const ringPt = (F, ang, r, along = 0) => {
  const c = Math.cos(ang) * r, s = Math.sin(ang) * r;
  return [F.o[0] + F.x[0] * c + F.y[0] * s + F.t[0] * along, F.o[1] + F.x[1] * c + F.y[1] * s + F.t[1] * along, F.o[2] + F.x[2] * c + F.y[2] * s + F.t[2] * along];
};

/** Surface of revolution following the shaft. prof: [[dz, r]] relative to z. */
function turned(b, z, prof, seg = 20, aoFn) {
  const F = frame(z);
  let acc = 0; const vs = [0];
  for (let i = 1; i < prof.length; i++) { acc += Math.hypot(prof[i][0] - prof[i - 1][0], prof[i][1] - prof[i - 1][1]); vs.push(acc); }
  const maxR = Math.max(...prof.map((p) => p[1]));
  b.grid(seg, prof.length - 1, (u, v, i, j) => ringPt(F, u * Math.PI * 2, prof[j][1], prof[j][0]), {
    wrapU: true, uv: (u, v) => [u * maxR * 6.283, vs[Math.round(v * (prof.length - 1))]],
    onVertex: aoFn ? (bb, u, v) => bb.ao(aoFn(Math.round(v * (prof.length - 1)))) : undefined,
  });
  b.ao(1);
}
const collar = (b, z, w, r0, r1) => turned(b, z, [[-w / 2, r0 - 0.002], [-w / 2, r1 - 0.0015], [-w / 2 + 0.0015, r1], [w / 2 - 0.0015, r1], [w / 2, r1 - 0.0015], [w / 2, r0 - 0.002]], 24, (j) => (j === 0 || j === 5 ? 0.55 : 1));

function buildBroom(ctx) {
  const b = ctx.mesh(30000), R = rng('gameplay-broom');
  b.material('gameplay_broom');
  const kind = (k, w = 0) => b.user(k, w);

  // ---- shaft ----
  kind(WOOD);
  const N = 220;
  b.grid(20, N, (u, v) => {
    const z = lerp(Z0, Z1, v), F = frame(z), a = u * Math.PI * 2;
    let r = radius(z);
    // adze facets and a couple of knots keep it hand-made
    r *= 1 + 0.035 * Math.sin(a * 5 + z * 3) * smoothstep(-0.4, 0.2, z) + 0.02 * noise2(Math.cos(a) * 2 + z * 14, Math.sin(a) * 2);
    for (const [kz, ka] of [[-0.95, 1.2], [-0.28, 4.0], [0.22, 2.2]]) { const da = Math.atan2(Math.sin(a - ka), Math.cos(a - ka)); r += 0.0045 * Math.exp(-((z - kz) ** 2) / 0.0006 - (da * da) / 0.25); }
    return ringPt(F, a, r);
  }, { wrapU: true, uvScale: [0.12, Z1 - Z0], onVertex: (bb, u, v) => { const z = lerp(Z0, Z1, v); bb.wear(saturateN(Math.exp(-(((z + 0.0) / 0.2) ** 2)) + 0.6 * Math.exp(-(((z + 0.95) / 0.1) ** 2)))); } });
  b.wear(0);

  // ---- brass nose cap ----
  kind(BRASS); b.wear(0.5);
  const rn = radius(Z0 + 0.05);
  turned(b, Z0 + 0.05, [[-0.105, 0.0005], [-0.103, 0.004], [-0.098, 0.0065], [-0.092, 0.006], [-0.088, 0.0045], [-0.084, 0.006], [-0.075, 0.012], [-0.062, rn + 0.001], [-0.05, rn + 0.0025], [-0.046, rn + 0.004], [-0.042, rn + 0.0025], [-0.004, rn + 0.002], [0, rn + 0.0035], [0.004, rn + 0.0035], [0.006, rn - 0.002]], 24, (j) => (j === 4 || j === 10 ? 0.6 : 1));

  // ---- leather grip: overlapping helical wrap ----
  kind(LEATHER);
  {
    const za = -0.785, zb = -0.455, turns = 11, per = 16, wdt = (zb - za) / turns;
    const n = turns * per;
    b.grid(4, n, (u, v) => {
      const a = v * turns * Math.PI * 2, z = za + (v * (turns - 1) + u * 1.25) * wdt;
      const r = radius(z) + 0.0016 + 0.0014 * (1 - u) + 0.0008 * Math.sin(u * Math.PI) + 0.0005 * noise2(v * 30, u);
      return ringPt(frame(z), a, r);
    }, { uv: (u, v) => [v * turns * 0.12, u * wdt * 1.25], onVertex: (bb, u, v) => { bb.ao(lerp(1, 0.7, smoothstep(0.6, 1, u))); bb.wear(Math.sin(v * Math.PI) * 0.9); } });
    b.ao(1).wear(0);
  }
  kind(BRASS); b.wear(0.3);
  collar(b, -0.79, 0.014, radius(-0.79), radius(-0.79) + 0.0055);
  collar(b, -0.452, 0.014, radius(-0.452), radius(-0.452) + 0.0055);
  // engraved maker's band
  kind(INLAY); b.wear(0.2);
  collar(b, -0.86, 0.05, radius(-0.86), radius(-0.86) + 0.0022);
  kind(BRASS);
  collar(b, -0.888, 0.006, radius(-0.888), radius(-0.888) + 0.004);
  collar(b, -0.832, 0.006, radius(-0.832), radius(-0.832) + 0.004);
  for (const z of [-1.02, -0.99, -0.30]) collar(b, z, 0.005, radius(z), radius(z) + 0.0025);
  // inlaid brass wire spiralling down the fore-shaft
  {
    const pts = [];
    for (let i = 0; i <= 120; i++) { const t = i / 120, z = lerp(-0.985, -0.893, t); pts.push(ringPt(frame(z), t * Math.PI * 6, radius(z) + 0.0004)); }
    b.tube(pts, 0.0013, { seg: 5 });
  }
  // rivets on the grip collars
  for (const z of [-0.79, -0.452]) for (let i = 0; i < 6; i++) { const p = ringPt(frame(z), (i / 6) * 6.283 + 0.3, radius(z) + 0.0055); b.sphere(p[0], p[1], p[2], 0.0022, 6, 4); }

  // ---- tail ----
  const TZ = 0.30, TL = 0.78;
  const tailAxis = (t) => { const o = axis(Math.min(TZ + t * TL, Z1)); return [o[0] * (1 - t), o[1] - 0.05 * t * t, TZ + t * TL]; };
  const tailR = (t) => 0.03 + 0.085 * Math.sin(Math.min(1, t / 0.42) * Math.PI * 0.5) * (1 - 0.72 * smoothstep(0.45, 1.05, t)) ;
  // dark core so the bundle never looks hollow
  kind(TWIG); b.color(0.45, 0.4, 0.38).ao(0.35);
  b.grid(14, 12, (u, v) => { const t = v * 0.86, c = tailAxis(t), r = tailR(t) * 0.72 * (1 - smoothstep(0.7, 1, v) * 0.8), a = u * 6.283; return [c[0] + Math.cos(a) * r, c[1] + Math.sin(a) * r, c[2]]; }, { wrapU: true, uvScale: [0.5, 0.7] });

  const twigs = 190;
  for (let i = 0; i < twigs; i++) {
    const layer = Math.sqrt(R.range(0.25, 1)), a0 = R() * 6.283, len = R.range(0.78, 1.08) * (1.08 - layer * 0.18);
    const t0 = R.range(0.0, 0.08), twist = R.range(-0.25, 0.25), wob = R() * 10, stray = R.chance(0.12) ? R.range(0.02, 0.06) : 0;
    const th = R.range(0.0032, 0.0055);
    const pts = [];
    for (let k = 0; k <= 7; k++) {
      const s = k / 7, t = lerp(t0, len, s), c = tailAxis(t), a = a0 + twist * s;
      const r = tailR(Math.min(t, 1)) * layer + stray * s * s + 0.006 * noise2(wob, s * 3);
      pts.push([c[0] + Math.cos(a) * r, c[1] + Math.sin(a) * r - stray * 0.4 * s * s, c[2]]);
    }
    const shade = R.range(0.65, 1.0);
    b.color(shade, shade * R.range(0.85, 1), shade * R.range(0.75, 0.95));
    b.tube(pts, (s) => th * (1 - 0.75 * s), { seg: 4, onRing: (bb, s) => { bb.ao(lerp(0.35, 1, saturateN(layer * 0.8 + s * 0.4))); kind(TWIG, s * s); } });
    if (R.chance(0.45)) { // side shoot
      const k = R.int(3, 5), o = pts[k], d = v3.norm(v3.sub(pts[k + 1], o)), out = v3.norm([Math.cos(a0), Math.sin(a0), 0]);
      const L = R.range(0.1, 0.2), e = v3.add(o, v3.add(v3.scale(d, L), v3.scale(out, L * R.range(0.15, 0.4))));
      const s0 = (k / 7) ** 2;
      b.tube([o, v3.lerp(o, e, 0.5), e], (s) => 0.0022 * (1 - 0.7 * s), { seg: 3, onRing: (bb, s) => kind(TWIG, lerp(s0, 1, s)) });
    }
  }
  b.color(1).ao(1);

  // withy bindings
  kind(WITHY);
  const bind = (t, n, pitch) => {
    const pts = [], seg = n * 20;
    for (let i = 0; i <= seg; i++) {
      const u = i / seg, a = u * n * 6.283, tt = t + (u - 0.5) * n * pitch / TL, c = tailAxis(tt), r = tailR(tt) * 1.0 + 0.004;
      pts.push([c[0] + Math.cos(a) * r, c[1] + Math.sin(a) * r, c[2]]);
    }
    b.tube(pts, 0.0055, { seg: 6, onRing: (bb, s) => { const k = 0.8 + 0.2 * Math.sin(s * 40); bb.color(k, k, k); } });
  };
  bind(0.07, 6, 0.011); bind(0.2, 4, 0.011); bind(0.36, 2, 0.012);
  // cross lacing between the bindings
  for (let i = 0; i < 8; i++) {
    const pts = [];
    for (let k = 0; k <= 8; k++) { const s = k / 8, tt = lerp(0.1, 0.36, s), a = (i / 8) * 6.283 + (i % 2 ? 0.8 : -0.8) * s, c = tailAxis(tt), r = tailR(tt) + 0.006; pts.push([c[0] + Math.cos(a) * r, c[1] + Math.sin(a) * r, c[2]]); }
    b.tube(pts, 0.0035, { seg: 5 });
  }
  b.color(1);

  // brass ferrule where shaft meets tail
  kind(BRASS); b.wear(0.2);
  const rf = radius(TZ);
  turned(b, TZ - 0.02, [[-0.07, rf - 0.002], [-0.07, rf + 0.004], [-0.066, rf + 0.006], [-0.06, rf + 0.004], [-0.03, rf + 0.004], [-0.026, rf + 0.007], [-0.02, rf + 0.007], [-0.016, rf + 0.005], [0.02, 0.036], [0.05, 0.05], [0.056, 0.054], [0.062, 0.052], [0.062, 0.044]], 28, (j) => (j === 3 || j === 7 || j === 12 ? 0.6 : 1));

  // ---- iron stirrups ----
  kind(IRON); b.wear(0.1);
  const sz = 0.2;
  collar(b, sz, 0.03, radius(sz), radius(sz) + 0.006);
  const so = axis(sz);
  for (const sd of [-1, 1]) {
    const P = (x, y, z) => [so[0] + x * sd, so[1] + y, so[2] + z];
    const arm = [];
    for (let i = 0; i <= 14; i++) {
      const t = i / 14;
      arm.push(P(0.02 + 0.15 * Math.sin(t * 1.9) * (t < 0.8 ? 1 : 1) + (t > 0.75 ? (t - 0.75) * 0.5 : 0), -0.01 - 0.30 * Math.sin(Math.min(t, 0.78) / 0.78 * 1.5708) + (t > 0.78 ? (t - 0.78) * 0.12 : 0), 0.10 * t));
    }
    b.tube(arm, (t) => lerp(0.009, 0.0065, t), { seg: 8, onRing: (bb, t) => bb.wear(smoothstep(0.7, 0.85, t) * 0.8) });
    b.wear(0.1);
    const e = arm[14];
    b.sphere(e[0], e[1], e[2], 0.011, 10, 6);
    // brace strut with a scroll
    const brace = [];
    for (let i = 0; i <= 10; i++) { const t = i / 10; brace.push(v3.add(v3.lerp(P(0.015, -0.015, -0.12), arm[7], t), [0.01 * sd * Math.sin(t * 3.14), 0, 0])); }
    b.tube(brace, 0.005, { seg: 6 });
    const scroll = [];
    const sc = v3.lerp(arm[3], arm[8], 0.5);
    for (let i = 0; i <= 24; i++) { const t = i / 24, a = t * 9, r = 0.035 * (1 - t * 0.8); scroll.push([sc[0] - 0.03 * sd + Math.cos(a) * r * 0.5 * sd, sc[1] + Math.sin(a) * r, sc[2] + Math.cos(a) * r]); }
    b.tube(scroll, 0.003, { seg: 5 });
  }
  collar(b, sz - 0.12, 0.016, radius(sz - 0.12), radius(sz - 0.12) + 0.005);
  b.wear(0);

  // ---- turned finial rings and a leather thong loop under the nose ----
  kind(LEATHER);
  collar(b, -1.06, 0.022, radius(-1.06), radius(-1.06) + 0.003);
  kind(0);
  return b;
}
