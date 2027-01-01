// Falling autumn leaves (and spring petals) drifting around the camera, animated statelessly on the GPU.
import { Geo, C, sstep } from '../util.js';
import { LAND_COMMON } from '../shared.wgsl.js';
import { CANOPY_LIGHT } from '../light.js';

const COUNT = 1600, BOX = 30;

const CODE = LAND_COMMON + '//#ADAPTER\n' + CANOPY_LIGHT;

const VERTEX = /* wgsl */`
fn customVertex(v: ptr<function, VertexData>) {
  let id = (*v).instParams.x;
  let r = hash33(vec3f(id, 1.7, 3.1)); let r2 = hash33(vec3f(id * 1.31, 7.7, 0.3));
  let life = 9.0 + r.x * 7.0;
  let tt = world.time.x / life + r.y * 10.0;
  let cyc = floor(tt); let age = fract(tt);
  let rc = hash33(vec3f(id, cyc, 5.3));
  // wrap spawn points in a box around the camera so leaves stay anchored in the world
  let B = ${BOX}.0;
  let cam = land.cam.xyz;
  let base = rc.xy * B;
  let rel = (fract((base - cam.xz) / B + 0.5) - 0.5) * B;
  let sp = cam.xz + rel;
  let gy = landHeight(sp);
  let F = landFieldRaw(sp, 1);
  let p = landGrow(fract(world.season.x + (r.z - 0.5) * 0.06 + 1.0));
  let fall = landWin(p, 0.55, 0.66, 0.72, 0.78) * (0.5 + 0.5 * smoothstep(0.58, 0.68, p));
  let petal = landWin(p, 0.1, 0.13, 0.17, 0.2) * 0.25;
  let amount = max(fall, petal) * smoothstep(0.1, 0.5, F.x) * (1.0 - F.y * 0.85) * land.misc.x;
  let corner = (*v).localPos.xy;
  if (r2.x > amount) { (*v).worldPos = vec3f(sp.x, gy - 5.0, sp.y); (*v).color = vec4f(0.0); return; }

  let H = 4.0 + r2.y * 8.0;
  let drop = age * 1.25;                       // last fifth rests on the ground
  let d = min(drop, 1.0);
  let tsec = d * life * 0.8;
  let wind = world.wind.xy * (0.4 + world.wind.z * 2.2) * land.tune.x;
  let sw = tsec * (1.6 + r2.z * 1.5) + r.x * 20.0;
  let flutter = vec2f(sin(sw), cos(sw * 0.8 + 1.0)) * (0.35 + r.z * 0.4);
  var pos = vec3f(sp.x, gy + H * (1.0 - d) + sin(sw * 2.0) * 0.08, sp.y);
  pos += vec3f(wind.x * tsec * 0.6 + flutter.x, 0.0, wind.y * tsec * 0.6 + flutter.y);
  let g2 = landHeight(pos.xz);
  pos.y = max(pos.y, g2 + 0.04);
  let landed = step(pos.y, g2 + 0.05);

  // tumbling frame
  let a1 = sw * 0.9; let a2 = sw * 0.63 + r2.x * 6.0;
  var ax = normalize(vec3f(cos(a1), sin(a2) * 0.8, sin(a1)));
  var ay = normalize(cross(ax, normalize(vec3f(sin(a2), cos(a2 * 0.7) + 0.3, cos(a1 * 0.5)))));
  if (landed > 0.5) { ax = vec3f(cos(a1), 0, sin(a1)); ay = vec3f(-sin(a1), 0, cos(a1)); }
  let isPetal = petal > fall;
  let fade = smoothstep(0.0, 0.05, age) * (1.0 - smoothstep(0.9, 1.0, age)) * (1.0 - smoothstep(B * 0.38, B * 0.5, length(rel)));
  let size = select(0.05 + r2.z * 0.03, 0.026, isPetal) * fade * smoothstep(1.5, 3.5, distance(pos, cam));
  (*v).worldPos = pos + (ax * corner.x * 0.7 + ay * corner.y) * size;
  (*v).worldNormal = normalize(cross(ax, ay) + vec3f(0, 0.8, 0));
  var col = mix(mix(${C('#b08a3a')}, ${C('#9a5a2c')}, smoothstep(0.2, 0.6, r.z)), ${C('#8a3a26')}, smoothstep(0.7, 0.95, rc.z));
  col = mix(col, ${C('#7a7a3a')}, step(0.85, r2.y) * 0.7);
  if (isPetal) { col = ${C('#e4d8d8')}; }
  (*v).color = vec4f(col * (0.8 + 0.4 * r.y), 1.0);
  (*v).uv = corner;
  (*v).extra = vec4f(1, 0, 0, 0);
}`;
const ALPHA = `fn leafShape(uv: vec2f) -> f32 { let w = (1.0 - uv.y * uv.y) * 0.95; return select(0.0, 1.0, abs(uv.x) < w); }
fn customAlpha(uv: vec2f, color: vec4f, worldPos: vec3f, matId: u32, user: vec2f) -> f32 { return leafShape(uv); }`;
const SURFACE = `fn customSurface(si: SurfaceInput, s: ptr<function, Surface>) {
  (*s).alpha = leafShape(si.uv); (*s).albedo = si.color.rgb * (0.85 + 0.3 * abs(si.uv.x));
  var N = si.normal; if (!si.frontFacing) { N = -N; } (*s).normal = N; (*s).snowMask = 0.0; (*s).wetMask = 0.0; (*s).interior = 1.0; (*s).ao = 1.0;
}`;
const SHADE = `fn customShade(si: SurfaceInput, s: Surface) -> vec4f { return vec4f(applyFog(canopyLight(si.worldPos, s.normal, si.V, si.fragCoord, s.albedo, 1.0, 0.8, 0.3, 0.1, 1.0), si.worldPos), 1.0); }`;

export async function createFallingLeaves(ctx, land) {
  const sh = await ctx.renderer.createShader({ name: 'land.fallingLeaves', code: land.adapt(CODE), bindings: land.bindings(), vertex: VERTEX, alpha: ALPHA, surface: SURFACE, shade: SHADE });
  if (sh.failed) throw new Error('falling leaf shader failed');
  const mat = ctx.materials.register('terrain_fallingleaf', { color: [1, 1, 1], shader: sh, renderClass: 'cutout', doubleSided: true, foliage: true, castShadow: false, snow: 0, wet: 0 });
  const g = new Geo(4, 6); g.mat = mat;
  g.v(-1, -1, 0, 0, 0, 1); g.v(1, -1, 0, 0, 0, 1); g.v(1, 1, 0, 0, 0, 1); g.v(-1, 1, 0, 0, 0, 1); g.quad(0, 1, 2, 3);
  const b = ctx.scene.addInstances(g.build(), { name: 'falling_leaves', count: COUNT, dynamic: true, noCull: true, castShadow: false, layers: 'noReflect' });
  for (let i = 0; i < COUNT; i++) b.data[b.dataOffset + i * 24 + 16] = i + 1;
  b.markDirty(0, COUNT);
  const api = {
    gain: 1, count: 0,
    update(p) {
      let ph = ctx.world.season; if (ph > 0.9) ph -= 1;
      const win = (a, b_, c, d) => sstep(a, b_, ph) * (1 - sstep(c, d, ph));
      const amt = Math.max(win(0.5, 0.6, 0.75, 0.82), win(0.07, 0.12, 0.2, 0.24) * 0.25);
      let can = 0;
      if (amt > 0 && p[1] - land.height(p[0], p[2]) < 40) for (let k = 0; k < 5; k++) { const x = p[0] + [0, 12, -12, 0, 0][k], z = p[2] + [0, 0, 0, 12, -12][k]; can = Math.max(can, land.field('canopy', x, z) * (1 - land.field('conifer', x, z) * 0.85)); }
      const on = amt * can * api.gain > 0.01;
      if (b.visible !== on) b.visible = on;
      api.count = on ? Math.round(COUNT * Math.min(1, amt * can * api.gain)) : 0;
    },
  };
  return api;
}
