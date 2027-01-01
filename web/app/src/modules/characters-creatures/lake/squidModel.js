// The giant squid: ~50 m from fin tip to tentacle club. Mantle leads along +Z, arms trail toward -Z.
import { Geo, K, chainSkin } from '../core/geo.js';
import { Skeleton } from '../core/rig.js';
import { chainStops } from '../core/chain.js';
import { add, mul, mad, norm, lerp, smooth, gauss, curve, noise3, fbm3, TAU, PI, rng } from '../core/util.js';

export const SQ = { tip: 22, crown: -4.5, length: 50 };

// radius profile along z
const prof = curve([[-5.2, 1.5], [-4.2, 2.1], [-2.6, 2.5], [-1.0, 2.75], [0.6, 2.55], [1.6, 2.7], [2.4, 3.25], [5, 3.7], [9, 3.65], [13, 3.1], [16.5, 2.2], [19.5, 1.2], [21.3, 0.45], [22.2, 0.02]]);
export const bodyR = (z) => Math.max(0.02, prof(z));

export const armRadius = (tent) => (tent
  ? (t) => 0.62 - 0.25 * smooth(0, 0.5, t) + 0.42 * gauss(t, 0.86, 0.07) - 0.33 * smooth(0.9, 1, t)
  : (t) => 1.1 * (1 - t) ** 0.7 + 0.06);

export function buildSquid() {
  const sk = new Skeleton();
  const R = { skel: sk };
  R.root = sk.add('root', null, [0, 0, 0]);
  R.spineZ = [3, 7.5, 12, 16.5];
  R.spine = R.spineZ.map((z, i) => sk.add('m' + i, i ? 'm' + (i - 1) : 'root', [0, 0, z]));
  R.fin = sk.pair('fin', 'm3', [1.2, 0.3, 17.5]);
  R.eye = sk.pair('eye', 'root', [2.55, 0.25, -1.2]);

  R.arms = [];
  const rnd = rng('squid');
  for (let i = 0; i < 10; i++) {
    const tent = i >= 8;
    const a = tent ? (i === 8 ? -0.55 : PI + 0.55) : (i / 8) * TAU + PI / 8;
    const out = [Math.cos(a), Math.sin(a), 0];
    const lower = -Math.sin(a);
    const L = tent ? 29 : 20 + lower * 1.5 + rnd.sym(1.2);
    const n = tent ? 16 : 13;
    const r0 = tent ? 1.0 : 1.55;
    const root = [out[0] * r0, out[1] * r0 * 0.9, SQ.crown + (tent ? 0.4 : 0)];
    const bones = [];
    for (let k = 0; k < n; k++) bones.push(sk.add(`a${i}_${k}`, k ? `a${i}_${k - 1}` : 'root', [root[0], root[1], root[2] - (k / n) * L]));
    const rad = armRadius(tent);
    R.arms.push({ i, tent, a, out, root, L, n, bones, rad, inward: mul(out, -1), seed: rnd() * 50 });
  }
  const g = new Geo(30000);
  const stops = [[0.5, R.root], ...R.spineZ.map((z, i) => [z + 2, R.spine[i]])];

  // ---- mantle + head
  g.kind(K.PLAIN, 0);
  const z0 = -5.4, z1 = 22.2;
  const surf = (z, th) => {
    const r = bodyR(z), c = Math.cos(th), s = Math.sin(th);
    let k = 1;
    // eye bulges and sockets
    const side = Math.abs(c) ** 6;
    k += 0.16 * gauss(z, -1.2, 1.5) * gauss(s, 0.1, 0.45) * side;
    k -= 0.2 * gauss(z, -1.2, 0.75) * gauss(s, 0.1, 0.24) * side;
    // brow ridge over the eye
    k += 0.06 * gauss(z, -1.2, 1.3) * gauss(s, 0.42, 0.12) * side;
    // mantle lip and dorsal point
    k += 0.05 * gauss(z, 2.5, 0.35);
    // muscular fluting on the crown
    k += 0.07 * Math.cos(th * 8 - PI) * smooth(-2.5, -5, z);
    // low dorsal keel
    k += 0.05 * gauss(s, 1, 0.12) * smooth(3, 8, z);
    const nz = (fbm3(c * 1.5 + 3, s * 1.5, z * 0.25, 3) - 0.5) * 0.07;
    k += nz;
    const lip = 0.9 * gauss(s, 1, 0.3) * gauss(z, 2.4, 0.8);
    return [c * r * k * 1.06, s * r * k * (s < 0 ? 0.9 : 0.96), z - lip];
  };
  g.patch(56, 90, (u, v) => surf(lerp(z0, z1, v), u * TAU - PI / 2), {
    wrap: true, inside: (u, v) => [0, 0, lerp(z0, z1, v)], uv: (u, v) => [u, v],
    attr: (pen, u, v, p, n) => {
      chainSkin(pen, p[2], stops);
      const th = u * TAU - PI / 2, s = Math.sin(th), c = Math.cos(th);
      const sock = gauss(p[2], -1.2, 1.1) * gauss(s, 0.1, 0.35) * Math.abs(c) ** 4;
      const lipAO = gauss(p[2], 1.7, 0.4);
      pen.c = [smooth(0.1, -0.8, s), 0, 0, 0];
      pen.e = [1 - 0.6 * sock - 0.5 * lipAO - 0.4 * smooth(-4, -5.4, p[2]), sock, 0, 0];
      pen.q = [smooth(3, 6, p[2]) * smooth(17, 10, p[2]), 0, 0, 0];
    },
  });
  // mouth
  g.kind(K.PLAIN, 3); g.bone(R.root);
  g.blob([0, 0, -5.3], [1.5, 1.35, 0.8], { seg: 16, rings: 6 });

  // ---- fins: broad rhomboid, thick at the root
  g.sym(() => {
    g.kind(K.PLAIN, 2);
    const finPt = (u, v, top) => {
      const z = lerp(12.5, 22.0, u);
      const span = 6.2 * Math.pow(Math.sin(PI * Math.min(1, u * 1.0) ** 0.75), 1.1) * (u < 0.4 ? smooth(0, 0.4, u) * 0.3 + 0.7 : 1);
      const r = bodyR(z) * 0.8;
      const x = r * 0.6 + v * (span + r * 0.4);
      const th = (0.55 * (1 - v) + 0.04) * Math.sin(PI * Math.min(0.98, 0.05 + u * 0.95));
      return [x, 0.35 + 0.25 * v * v - 0.1 * u + (top ? th : -th) * 0.6, z - v * 1.2 * (1 - u)];
    };
    for (const top of [true, false]) g.patch(18, 10, (u, v) => finPt(u, v, top), {
      inside: (u, v) => add(finPt(u, v, top), [0, top ? -1 : 1, 0]), uv: (u, v) => [u, v],
      attr: (pen, u, v, p) => {
        chainSkin(pen, p[2], stops);
        const w = smooth(0.05, 0.8, v);
        pen.bones = [pen.bones[0], pen.bones[1], R.fin, 0]; pen.w = [pen.w[0] * (1 - w), pen.w[1] * (1 - w), w, 0];
        pen.c = [top ? 0 : 1, v, 0, 0]; pen.e = [lerp(0.7, 1, v), 0, 0, 0];
      },
    });
  }, sk.map);

  // ---- eyes
  g.sym(() => { g.kind(K.EYE, 0); g.bone(R.eye); g.eye([2.3, 0.25, -1.2], 1.05, [1, 0.08, -0.12], [0, 1, 0], { seg: 28, rings: 10, maxA: 1.7, bulge: 0.12 }); }, sk.map);
  // siphon
  g.kind(K.PLAIN, 0); g.bone(R.root);
  g.loft([[0, -2.0, 2.6, 1.0, 0.7], [0, -2.5, 0.8, 0.75, 0.6], [0, -2.75, -1.2, 0.45, 0.4]], { seg: 12, rings: 8, attr: (pen, t) => { pen.c = [1, 0, 0, 0]; pen.e = [0.7, 0, 0, 0]; } });

  // ---- arms
  for (const A of R.arms) {
    const st = chainStops(A.bones, 0, 1, R.root);
    const inn = A.inward, side = [-inn[1], inn[0], 0];
    g.kind(K.PLAIN, 1);
    const rings = A.tent ? 80 : 56;
    const at = (t) => [A.root[0], A.root[1], A.root[2] - t * A.L];
    // u = 0.5 faces inward (sucker side)
    const pt = (u, v) => {
      const t = v * 1.03 - 0.03, th = (u - 0.5) * TAU, r = A.rad(Math.max(0, t)) * (t > 0.985 ? Math.max(0.05, (1 - t) / 0.015) : 1);
      const c = Math.cos(th), s = Math.sin(th);
      // flattened oral face, keeled aboral face
      let ci = c > 0 ? c * 0.72 : c * 1.1, si = s * (A.tent ? 1 + 0.5 * gauss(t, 0.86, 0.07) : 1.05);
      ci += 0.12 * gauss(Math.abs(th), PI, 0.3) * -1;
      const lump = 1 + (noise3(t * 30, A.seed, th) - 0.5) * 0.08;
      const p = at(t);
      return [p[0] + (inn[0] * ci + side[0] * si) * r * lump, p[1] + (inn[1] * ci + side[1] * si) * r * lump, p[2]];
    };
    g.patch(12, rings, pt, {
      wrap: true, inside: (u, v) => at(v), uv: (u, v) => [u, v * (A.tent ? 60 : 34)],
      attr: (pen, u, v) => {
        chainSkin(pen, v, st);
        pen.c = [A.tent ? smooth(0.74, 0.8, v) : 1, 0, 0, 0]; pen.e = [lerp(0.55, 1, smooth(0, 0.15, v)), 0, 0, 0]; pen.param = A.seed;
      },
    });
    // raised suckers on the thicker part
    const cnt = A.tent ? 16 : 26;
    for (let k = 0; k < cnt; k++) {
      const t = A.tent ? lerp(0.78, 0.95, k / cnt) : 0.06 + (k / cnt) ** 1.25 * 0.62;
      const r = A.rad(t), sr = r * (A.tent ? 0.3 : 0.3), sgn = k % 2 ? 1 : -1;
      const c = mad(mad(at(t), inn, r * 0.62), side, sgn * r * 0.4);
      g.kind(K.PLAIN, 4); chainSkin(g.pen, t, st);
      const d = norm(mad(inn, side, sgn * 0.35)), X = norm([-d[1], d[0], 0]);
      g.patch(8, 3, (u, v) => {
        const a = u * TAU, rr = [0.75, 1.0, 0.8, 0.0][Math.round(v * 3)], h = [-0.4, 0.35, 0.6, 0.1][Math.round(v * 3)];
        return mad(mad(mad(c, d, h * sr), X, Math.cos(a) * rr * sr), [0, 0, 1], Math.sin(a) * rr * sr);
      }, { inside: mad(c, d, -sr), attr: (pen, u, v) => { pen.c = [v, 0, 0, 0]; pen.e = [v > 0.9 ? 0.4 : 1, 0, 0, 0]; } });
    }
  }
  return { rig: R, skel: sk, geo: g };
}

export const SQUID_SURFACE = /* wgsl */`
fn sqH(p: vec3f) -> f32 { return tnoise3(p).r; }
fn customSurface(si: SurfaceInput, s: ptr<function, Surface>) {
  let code = u32(si.user.x + 0.5); let kind = code / 32u; let sb = code % 32u;
  let rp = si.localPos; let m = si.color; let t = world.time.x;
  let glow = si.instParams.z; let darken = select(si.instParams.w, 0.0, view.camPos.y < world.world.x);
  var alb = vec3f(0.1); var rough = 0.32; var ao = si.extra.x; var N = si.normal; var emis = vec3f(0.0); var spec = 0.55; var trans = 0.1;
  let dorsal = vec3f(0.07, 0.027, 0.022); let flank = vec3f(0.14, 0.062, 0.046); let belly = vec3f(0.24, 0.19, 0.165);
  let fp = si.footprint; let fine = 1.0 - smoothstep(0.02, 0.12, fp);
  if (kind == CR_EYE) {
    let p = si.uv; let r = length(p);
    let ang = atan2(p.y, p.x);
    let stri = vnoise2(vec2f(ang * 14.0, r * 4.0));
    var ic = mix(vec3f(0.36, 0.30, 0.16), vec3f(0.10, 0.10, 0.08), crSS(0.35, 0.75, r)) * (0.6 + 0.7 * stri);
    let pupil = crSS(0.46, 0.42, length(p * vec2f(0.95, 1.08)));
    alb = mix(ic, vec3f(0.004), pupil);
    alb = mix(alb, vec3f(0.03, 0.012, 0.01), crSS(0.68, 0.8, r));
    let lidm = crSS(0.42, 0.5, abs(p.y) + p.x * p.x * 0.5);
    alb = mix(alb, vec3f(0.06, 0.022, 0.018), lidm);
    rough = 0.08; spec = 0.8;
    emis = vec3f(0.9, 0.75, 0.4) * (1.0 - pupil) * (1.0 - lidm) * crSS(0.75, 0.4, r) * (0.04 + 0.5 * glow) * (0.6 + 0.6 * stri);
    ao *= 1.0 - 0.6 * crSS(0.2, 0.8, p.y);
  } else if (sb == 3u) {
    alb = vec3f(0.03, 0.01, 0.01); ao = 0.3;
  } else if (sb == 4u) {
    alb = mix(vec3f(0.18, 0.11, 0.09), vec3f(0.30, 0.25, 0.22), crSS(0.3, 0.6, m.r));
    alb = mix(alb, vec3f(0.12, 0.05, 0.04), crSS(0.75, 1.0, m.r)); rough = 0.3;
  } else {
    let q = rp * 0.045;
    let n1 = tnoise3(q).r; let n2 = tnoise3(q * 3.1 + 0.3).g; let n3 = tnoise3(q * 11.0).r;
    // slow chromatophore waves travel down the body
    let wave = sin(rp.z * 0.35 - t * 0.8 + n1 * 7.0) * 0.5 + 0.5;
    let mott = crSS(0.42, 0.62, n1 * 0.6 + n2 * 0.4 + (wave - 0.5) * 0.12);
    var vent = m.r;
    if (sb == 1u) { vent = crSS(0.32, 0.12, abs(si.uv.x - 0.5)); }
    alb = mix(mix(dorsal, flank, mott), belly, crSS(0.2, 0.9, vent + (n2 - 0.5) * 0.4));
    // pale flecks and old scars
    let fl = tnoise3(rp * 0.9).b * 0.6 + n2 * 0.5;
    alb = mix(alb, vec3f(0.30, 0.22, 0.19), crSS(0.68, 0.85, fl) * 0.35 * fine * (1.0 - vent));
    let sq = rp * vec3f(0.05, 0.09, 0.025) + vec3f(n2 * 0.08, n3 * 0.02, 0.0);
    let scar = crSS(0.02, 0.0, abs(tnoise3(sq + 1.7).g - 0.5)) * crSS(0.55, 0.65, tnoise3(rp * 0.08 + 3.0).r);
    alb = mix(alb, vec3f(0.30, 0.23, 0.21), scar * 0.35);
    alb *= 0.8 + 0.4 * n3;
    // bump from noise gradient
    let bq = rp * vec3f(0.5, 0.5, 0.22);
    let e = 0.02;
    let h0 = tnoise3(bq * 0.5).g;
    let gr = vec3f(tnoise3(bq * 0.5 + vec3f(e, 0, 0)).g - h0, tnoise3(bq * 0.5 + vec3f(0, e, 0)).g - h0, tnoise3(bq * 0.5 + vec3f(0, 0, e)).g - h0);
    let rn = normalize(vec3f(rp.x, rp.y, 0.2));
    var g = crRotAB(gr - rn * dot(gr, rn), rn, si.normal) * 3.0 * (0.3 + 0.7 * fine);
    if (sb == 1u) {
      // two staggered rows of suckers in the shader beyond the modelled ones
      let x = (si.uv.x - 0.5) * 6.2831;
      let row = select(-1.0, 1.0, x > 0.0);
      let cy = fract(si.uv.y * 1.6 + select(0.0, 0.5, x > 0.0)) - 0.5;
      let d = length(vec2f((abs(x) - 0.42) * 1.3, cy * 1.25));
      let on = m.r * (1.0 - smoothstep(0.1, 0.4, fp));
      let ring = crSS(0.42, 0.34, d) * on;
      alb = mix(alb, mix(vec3f(0.14, 0.06, 0.05), vec3f(0.38, 0.32, 0.28), crSS(0.15, 0.3, d)), ring * 0.8);
      g += vec3f(0.0, cy, 0.0) * ring * 0.8;
      trans = 0.25;
    }
    if (sb == 2u) { trans = 0.5 * m.g; alb = mix(alb, flank * 1.2, m.g * 0.5); }
    if (sb == 0u) { alb = mix(alb, vec3f(0.05, 0.015, 0.012), si.extra.y * 0.8); }
    N = normalize(si.normal - g);
    rough = 0.26 + 0.2 * n2;
    // sparse photophores
    let ph = crSS(0.80, 0.86, tnoise3(rp * 0.21 + 4.0).b) * (0.5 + 0.5 * sin(t * 1.3 + rp.z * 0.5));
    emis = vec3f(0.25, 0.75, 0.8) * ph * glow * 0.6;
  }
  (*s).albedo = alb * (1.0 - darken * 0.7);
  emis *= 1.0 - darken;
  (*s).normal = N; (*s).roughness = rough; (*s).specular = spec; (*s).ao = ao; (*s).emissive = emis;
  (*s).translucency = trans; (*s).sheen = 0.0; (*s).alpha = 1.0; (*s).snowMask = 0.0; (*s).wetMask = 0.0; (*s).interior = 1.0;
}`;

export const SQUID_SHADE = /* wgsl */`
fn customShade(si: SurfaceInput, s0: Surface) -> vec4f {
  var s = s0; s.interior = 0.0;
  var c = shadeSurface(si, s);
  let depth = world.world.x - si.worldPos.y;
  let nv = saturate1(dot(s.normal, si.V));
  if (depth > 0.0 && si.instParams.w > 0.0 && view.camPos.y < world.world.x) {
    // seen through submerged glazing: modelled by light from above and a soft fill from the room side
    let code = u32(si.user.x + 0.5); let kind = code / 32u; let sb = code % 32u;
    let G0 = crLook(0u, 20u);
    let med = G0.rgb * si.instParams.w * 0.9;
    let ml = luminance(med);
    let lightC = mix(vec3f(ml), med, 0.55);
    let n = s.normal;
    let Ld = normalize(vec3f(0.2, 0.9, -0.4));
    let key = crSS(0.0, 0.9, dot(n, Ld));
    let dap = crDapple(si.worldPos * 0.6);
    let g = 1.0 - nv;
    let rim = g * g * g * crSS(-0.3, 0.7, si.normal.y);
    // lift the dark hide into a readable range while keeping its mottling
    let al = luminance(s.albedo);
    let alb = mix(vec3f(al), s.albedo, 0.7) / 0.1;
    let tex = clamp(pow(max(alb, vec3f(0.0)), vec3f(0.8)), vec3f(0.2), vec3f(2.6));
    // the water flattens everything, so push the range of the mottling and the light
    let tex2 = max(mix(vec3f(1.0), tex, 1.4), vec3f(0.1));
    var o = tex2 * lightC * (0.015 + 3.6 * key * key * key * dap) * mix(0.4, 1.0, s.ao);
    o += lightC * rim * 2.6 * dap;
    if (kind == CR_EYE) {
      let er = length(si.uv);
      let glint = pow(saturate1(dot(reflect(-si.V, si.normal), normalize(vec3f(0.2, 0.6, -0.75)))), 40.0);
      let lid = crSS(0.5, -0.3, si.uv.y);
      o = tex * lightC * 0.3 + s.emissive * ml * 6.0 * crSS(0.75, 0.45, er) * (0.45 + 0.55 * lid) + lightC * glint * 6.0;
    } else {
      o += s.emissive * ml * mix(4.0, 1.0, crLook(0u, 21u).x);
      if (sb == 4u) { o *= 1.25; }
    }
    // give back part of the contrast the water takes over the longer path
    let path = max(si.worldPos.z - G0.w, 0.0);
    o *= 1.0 + min(path, 20.0) * 0.03;
    return vec4f(o, 1.0);
  }
  if (depth > 0.0) {
    // keep the mass legible in the gloom: cool top light and a faint rim
    let amb = max(ambientDiffuse(vec3f(si.worldPos.x, world.world.x + 1.0, si.worldPos.z), vec3f(0, 1, 0), 0.0), vec3f(0.02, 0.03, 0.035));
    let top = saturate1(s.normal.y * 0.6 + 0.4);
    let fill = (s.albedo * 2.2 + vec3f(0.02)) * amb * vec3f(0.55, 0.9, 0.95) * top * s.ao;
    let keep = 1.0 - 0.85 * si.instParams.w;
    c += (fill * si.instParams.y + amb * vec3f(0.3, 0.6, 0.65) * pow(1.0 - nv, 3.0) * 0.12 * si.instParams.y) * keep;
  } else {
    // water sheeting off exposed skin
    let R = reflect(-si.V, s.normal);
    let streak = tnoise(vec2f(si.worldPos.x * 0.8 + si.worldPos.z * 0.6, si.worldPos.y * 0.15 + world.time.x * 0.5)).g;
    c += sampleEnv(R, 0.15) * (0.03 + 0.4 * pow(1.0 - nv, 5.0)) * (0.6 + 0.8 * streak) * 0.5;
  }
  return vec4f(applyFog(c, si.worldPos), 1.0);
}`;
