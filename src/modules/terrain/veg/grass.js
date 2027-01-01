// Dense GPU grass: instanced tiles of blades placed, shaped and animated entirely in the vertex shader.
import { Geo, pack4 } from '../util.js';
import { rng } from '../gen/noise.js';
import { LAND_COMMON } from '../shared.wgsl.js';
import { CANOPY_LIGHT } from '../light.js';
import { C } from '../util.js';

const TILE = 4;
// blades per tile and switch distance of each ring
const RINGS = [{ n: 1500, d: 11, seg: 3 }, { n: 540, d: 24, seg: 2 }, { n: 180, d: 48, seg: 1 }, { n: 64, d: 110, seg: 1 }];

function tileGeo(ring, mat) {
  const R = rng(777), { n, seg } = RINGS[ring];
  const g = new Geo(n * 7, n * 15); g.mat = mat;
  // blades gather loosely around tuft centres that share a height
  const tufts = Array.from({ length: 110 }, () => [R() * TILE, R() * TILE, R()]);
  const wrap = (v) => ((v % TILE) + TILE) % TILE;
  for (let i = 0; i < n; i++) {
    const T = tufts[i % tufts.length], free = R() < 0.7;
    const x = free ? R() * TILE : wrap(T[0] + R.gauss() * 0.22), z = free ? R() * TILE : wrap(T[1] + R.gauss() * 0.22);
    const r1 = R(), r2 = R(), r3 = free ? R() * 0.7 : Math.min(1, Math.max(0, T[2] * 0.75 + R() * 0.35)), r4 = R();
    g.col = pack4(r1, r2, r3, r4); g.u0 = i; g.u1 = ring;
    const base = g.n;
    for (let s = 0; s < seg; s++) { const t = s / seg; g.v(x, t, z, 0, 1, 0, -1, t); g.v(x, t, z, 0, 1, 0, 1, t); }
    g.v(x, 1, z, 0, 1, 0, 0, 1);
    for (let s = 0; s < seg - 1; s++) { const a = base + s * 2; g.quad(a, a + 1, a + 3, a + 2); }
    const a = base + (seg - 1) * 2; g.tri(a, a + 1, a + 2);
  }
  return g.build();
}

const CODE = LAND_COMMON + '//#ADAPTER\n' + CANOPY_LIGHT + /* wgsl */`
const RING_N = array<f32, 4>(${RINGS.map((r) => r.n + '.0').join(', ')});
const RING_D = array<f32, 4>(${RINGS.map((r) => r.d + '.0').join(', ')});
`;

const VERTEX = /* wgsl */`
fn customVertex(v: ptr<function, VertexData>) {
  let lp = (*v).localPos; let rnd = (*v).color; let idx = (*v).user.x; let ring = i32((*v).user.y);
  let org = (*v).origin;
  // per-tile rotation keeps tiles from repeating
  let q = rot2((*v).instParams.x) * (lp.xz - ${TILE / 2}.0) ;
  var xz = org.xz + vec2f(${TILE / 2}.0) + q;
  let hsh = hash22(floor(xz * 37.0));
  let y = landHeight(xz);
  let root = vec3f(xz.x, y, xz.y);
  let dist = distance(root, land.cam.xyz);

  // ring handover: blades the next ring lacks shrink away first
  var keep = 1.0;
  if (ring < 3) {
    var rn = RING_N; var rd = RING_D;
    let nextN = rn[ring + 1]; let dEnd = rd[ring];
    if (idx >= nextN) { keep = 1.0 - smoothstep(dEnd * 0.5, dEnd * 0.95, dist + rnd.x * 2.0); }
  }
  keep *= 1.0 - smoothstep(land.tune.y * 0.4, land.tune.y * 0.97, dist + rnd.y * land.tune.y * 0.2);
  if (keep <= 0.01) { (*v).worldPos = root; (*v).color = vec4f(0.0); return; }
  (*v).worldPos = root; (*v).extra = vec4f(1, 0, 0, 0);

  let F = landFields(xz);
  let pth = landPath(xz);
  let CV = landCover(xz, y, F, pth, 0.0);
  let N = landNormal(xz, 1.5);
  let slope = length(N.xz) / max(N.y, 0.05);

  var dens = (1.0 - CV.path) * (1.0 - CV.shore) * (1.0 - smoothstep(0.2, 0.6, pth.w)) * smoothstep(0.0, 1.0 + CV.n3.g * 1.5, pth.z);
  dens *= 1.0 - smoothstep(0.7, 1.05, slope);
  dens *= 1.0 - F.rock * 0.8;
  dens *= 1.0 - smoothstep(700.0, 1000.0, y) * 0.8;
  dens *= 1.0 - F.scree * 0.8;
  let clump = lnoise(xz / 5.3, 0.0);
  // under trees grass survives only in scattered patches between litter and moss
  dens *= mix(1.0, 0.015 + 0.4 * smoothstep(0.55, 0.75, CV.n3.r * 0.6 + clump.g * 0.5 + (CV.n2.r - 0.5) * 0.5) * (1.0 - F.conifer * 0.5) * (1.0 - F.forbid * 0.6), CV.forest);
  dens *= 1.0 - CV.heath * 0.8;
  dens *= 1.0 - CV.bracken * 0.8;
  dens *= land.wind.x;
  let snow = world.weather2.y;
  dens *= 1.0 - smoothstep(0.2, 0.9, snow) * 0.93;
  let present = saturate1((dens - hsh.x * 0.95) * 8.0) * keep;
  if (present <= 0.01) { (*v).color = vec4f(0.0); return; }

  let S = landSeason((CV.n1.r - 0.5) * 0.05 + (CV.n2.g - 0.5) * 0.02);
  let wild = 1.0 - F.lawn;
  // height: short on lawns, tussocky in the wild, taller in damp ground
  var H = mix(0.13, 0.3, wild) * (0.6 + 0.85 * rnd.z) * mix(1.0, 0.65, CV.forest);
  // drifts of tall and grazed sward
  let sward = smoothstep(0.35, 0.68, clump.r * 0.55 + CV.n3.g * 0.45 + (CV.n2.r - 0.5) * 0.6);
  H *= mix(0.85 + 0.3 * sward, 0.8 + 0.7 * sward, wild);
  H *= 0.8 + CV.moist * 0.5 * wild;
  H *= mix(0.85, 1.1, max(S.lush, S.autumn * 0.8));
  H *= 1.0 - smoothstep(300.0, 800.0, y) * 0.5;
  H *= mix(0.5, 1.0, smoothstep(0.0, 2.0, pth.x));
  // small flower heads standing just proud of the sward
  var flw = vec4f(0.0); var isF = 0.0;
  let fr = fract(rnd.z * 13.7 + hsh.y * 3.1 + rnd.w);
  if (fr < 0.3 && ring < 3) {
    flw = landFlowers(xz, 0.0);
    let fa = flw.a * (1.0 - F.lawn * 0.6) * (1.0 - CV.forest) * (1.0 - smoothstep(300.0, 500.0, y)) * smoothstep(4.0, 12.0, y);
    if (fr < fa * select(0.3, 0.16, ring == 0)) { isF = 1.0; H = max(H, 0.26) * (1.1 + 0.35 * rnd.x); }
  }
  H *= present * (1.0 - snow * 0.4);


  let t = lp.y; let side = (*v).uv.x;
  let ang = rnd.w * TAU + hsh.y * 3.0;
  let face = vec2f(cos(ang), sin(ang));
  // widen with distance to hold coverage
  var W = (0.012 + 0.008 * rnd.x) * (1.0 + max(dist - 4.0, 0.0) * 0.14) * mix(0.85, 1.15, wild);
  W = min(W, 0.16);
  var prof = 1.0 - t * t * 0.8;
  // flower: a thin stem carrying a squat head. ft remaps the blade parameter.
  var ft = t; var head = 0.0;
  if (isF > 0.5) {
    W = 0.022 + 0.012 * rnd.y + dist * 0.0016;
    let hh = min(W * 1.3 / max(H, 0.05), 0.6);
    if (ring == 0) {
      if (t > 0.99) { ft = 1.0; prof = 0.0; head = 1.0; } else if (t > 0.6) { ft = 1.0 - hh * 0.5; prof = 1.0; head = 1.0; } else if (t > 0.3) { ft = 1.0 - hh; prof = 0.45; head = 1.0; } else { ft = 0.0; prof = 0.15; }
    } else if (ring == 1) {
      if (t > 0.99) { ft = 1.0; head = 1.0; } else if (t > 0.4) { ft = 1.0 - hh; prof = 1.0; head = 1.0; } else { ft = 1.0 - hh * 1.3; prof = 0.5; head = 1.0; }
    } else { ft = select(1.0 - hh * 1.4, 1.0, t > 0.99); prof = 1.0; head = 1.0; }
  }

  // wind
  let Wd = landWind(root);
  let wv = Wd.xz; let ws = min(length(wv), 12.0);
  let tm = world.time.x;
  let ph = dot(xz, vec2f(0.7, 0.4)) + rnd.x * 6.28;
  let sway = vec2f(sin(tm * 2.3 + ph), cos(tm * 1.9 + ph * 1.3)) * (0.04 + ws * 0.025) * land.tune.x;
  let lean = face * (0.15 + rnd.y * (0.45 + 0.35 * wild)) * (1.0 - isF * 0.7);
  let push = wv / max(length(wv), 1e-3) * min(ws * 0.11, 1.1) + sway;
  var bend = (lean + push) * H;
  let bl = length(bend); if (bl > H * 1.1) { bend *= H * 1.1 / bl; }
  let k = ft * ft;
  var off = vec3f(bend.x * k, H * ft * (1.0 - 0.35 * min(dot(bend, bend) / max(H * H, 1e-4), 1.2) * ft), bend.y * k);

  // face the camera partially so blades keep width, and keep winding front-facing
  let toCam = normalize(view.camPos.xz - xz + vec2f(1e-4, 0));
  var across = vec2f(-face.y, face.x);
  let camAcross = vec2f(toCam.y, -toCam.x);
  if (dot(across, camAcross) < 0.0) { across = -across; }
  let farK = smoothstep(15.0, land.tune.y * 0.8, dist);
  across = normalize(mix(across, camAcross, mix(0.6, 1.0, max(farK, isF))));
  var wp = root + off + vec3f(across.x, 0.0, across.y) * side * W * prof;
  wp.y -= 0.03;

  var col = mix(landGrassCol(S, CV.gv, CV.moist), landLawnCol(S, CV.gv), F.lawn);
  col *= mix(0.8 + 0.4 * rnd.x, 1.0, farK);
  col *= mix(1.0, mix(0.82, 1.14, sward), 1.0 - F.lawn * 0.7);
  // dry straw blades mixed in
  let dry = step(0.86 - S.dormant * 0.3 - S.autumn * 0.12 - (clump.g - 0.5) * 0.4, fract(rnd.w * 7.31 + hsh.y)) * (0.3 + 0.7 * wild);
  col = mix(col, ${C('#857a5e')} * (0.7 + 0.4 * rnd.y), dry * 0.6 * (1.0 - farK * 0.7) * (1.0 - S.spring * 0.7));
  col = mix(col, col * vec3f(1.1, 1.06, 0.92), t * 0.6 * (1.0 - farK));

  // bracken beds: the grass between fronds takes on their colour
  col = mix(col, landBrackenCol(S, CV.gv), CV.bracken * 0.6);
  if (isF > 0.5) { col = mix(flw.rgb, vec3f(luminance(flw.rgb)), 0.15) * (0.55 + 0.35 * rnd.x); }
  col *= mix(1.0, 0.85, F.forbid);
  col *= mix(1.0, 0.8, world.weather2.x);

  (*v).worldPos = wp;
  let bn = normalize(vec3f(face.x, 0.0, face.y) * 0.5 + vec3f(across.x, 0, across.y) * side * 0.35 + N * 1.2 - vec3f(bend.x, 0, bend.y) / max(H, 0.05) * 0.3);
  (*v).worldNormal = normalize(mix(bn, N, farK * 0.8));
  (*v).color = vec4f(col, Wd.w);
  (*v).localPos = vec3f(select(t, 0.8, isF > 0.5), select(0.0, 1.0 + head, isF > 0.5), farK);
  (*v).uv = vec2f(side, t);
}`;

const SURFACE = /* wgsl */`
fn customSurface(si: SurfaceInput, s: ptr<function, Surface>) {
  let t = si.localPos.x;
  var N = si.normal; if (!si.frontFacing) { N = -N; }
  let gust = si.color.a * saturate1(world.wind.z * 1.5);
  let far = si.localPos.z;
  var alb = si.color.rgb;
  if (si.localPos.y > 0.5 && si.localPos.y < 1.97) { alb = vec3f(0.06, 0.09, 0.03); }
  (*s).albedo = alb * mix(mix(0.68, 1.0, far), mix(1.22, 1.05, far), t) * (1.0 + gust * mix(0.2, 0.1, far) * t);
  (*s).normal = N;
  (*s).ao = mix(mix(0.5, 0.95, far), 1.0, smoothstep(0.0, 0.9, t));
  (*s).alpha = 1.0; (*s).snowMask = 0.0; (*s).wetMask = 0.0; (*s).interior = 1.0;
}`;
const SHADE = /* wgsl */`
fn customShade(si: SurfaceInput, s: Surface) -> vec4f {
  // settle into the lighting of the ground beneath toward the far edge
  let fk = smoothstep(0.2, 1.0, si.localPos.z);
  var c = vec3f(0.0);
  if (fk < 0.99) { c = canopyLight(si.worldPos, s.normal, si.V, si.fragCoord, s.albedo, s.ao, 0.25 * si.localPos.x, 0.25, 0.05, 1.0); }
  if (fk > 0.01) {
    var g = s; g.interior = 0.0; g.roughness = 0.92; g.specular = 0.25;
    c = mix(c, shadeSurface(si, g), select(fk, 1.0, fk >= 0.99));
  }
  return vec4f(applyFog(c, si.worldPos), 1.0);
}`;

export async function createGrass(ctx, land) {
  const sh = await ctx.renderer.createShader({ name: 'land.grass', code: land.adapt(CODE), bindings: land.bindings(), vertex: VERTEX, surface: SURFACE, shade: SHADE });
  if (sh.failed) throw new Error('grass shader failed');
  const mat = ctx.materials.register('terrain_grass', { color: [1, 1, 1], roughness: 0.9, shader: sh, snow: 0, wet: 0, castShadow: false, foliage: true });
  const lods = RINGS.map((r, i) => ({ mesh: ctx.scene.createMesh(tileGeo(i, mat), { name: 'grass' + i }), distance: i < 3 ? r.d : 200 }));
  const MAXR = 120, cap = Math.ceil(((MAXR * 2) / TILE + 2) ** 2 * 0.8);
  const b = ctx.scene.addInstances(lods, { name: 'grass', capacity: cap, count: 0, dynamic: true, castShadow: false, layers: 'noReflect', bounds: [TILE / 2, 0, TILE / 2, 4] });
  let at = [1e9, 0, 1e9], range = 90;
  const api = {
    batch: b, get tiles() { return b.count; },
    setRange(r) { range = Math.min(MAXR, r); at = [1e9, 0, 1e9]; },
    setVisible(v) { b.visible = v; },
    update(p) {
      if (Math.hypot(p[0] - at[0], p[1] - at[1], p[2] - at[2]) < 3) return;
      at = [p[0], p[1], p[2]];
      let n = 0;
      const F = b.data, o0 = b.dataOffset;
      if (p[1] - Math.max(land.height(p[0], p[2]), 0) < range) {
        const R = range + 4, i0 = Math.floor((p[0] - R) / TILE), i1 = Math.floor((p[0] + R) / TILE), j0 = Math.floor((p[2] - R) / TILE), j1 = Math.floor((p[2] + R) / TILE);
        for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
          const x = i * TILE, z = j * TILE, cx = x + TILE / 2, cz = z + TILE / 2;
          const dx = cx - p[0], dz = cz - p[2]; if (dx * dx + dz * dz > R * R) continue;
          const h = land.height(cx, cz); if (h < -0.5 || Math.abs(h - p[1]) > range) continue;
          if (n >= cap) break;
          const o = o0 + n * 24;
          F[o] = 1; F[o + 1] = 0; F[o + 2] = 0; F[o + 3] = x; F[o + 4] = 0; F[o + 5] = 1; F[o + 6] = 0; F[o + 7] = h; F[o + 8] = 0; F[o + 9] = 0; F[o + 10] = 1; F[o + 11] = z;
          F[o + 16] = (((i * 73856093) ^ (j * 19349663)) & 3) * Math.PI / 2;
          n++;
        }
      }
      b.setCount(n); if (n) b.markDirty(0, n);
    },
  };
  return api;
}
