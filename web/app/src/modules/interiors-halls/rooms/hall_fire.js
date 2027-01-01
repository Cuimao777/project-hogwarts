// Hearth fire for the Great Hall: many separate tongues of flame licking up between the logs.
import { COMMON_WGSL } from '../shader.js';
import { Kit } from '../kit.js';

const N = 16;
// instParams follow room.setFx: x kind, y seed, z intensity, w flag. G27.x gain.
const VERT = /* wgsl */`
fn customVertex(v: ptr<function, VertexData>) {
  let M = (*v).model; let o = (*v).origin; let ip = (*v).instParams;
  let sx = length(M[0].xyz); let sy = length(M[1].xyz); let sz = length(M[2].xyz);
  let ax = M[0].xyz / sx; let az = M[2].xyz / sz;
  let i = (*v).user.x; let t = world.time.x;
  let h = hash33(vec3f(i * 7.31, ip.y * 3.1, 1.7));
  let u = (i + 0.5) / ${N}.0 - 0.5 + (h.x - 0.5) * 0.06;
  let mid = 1.0 - smoothstep(0.05, 0.55, abs(u));
  let c = o + ax * u * sx * 0.9 + az * (h.y - 0.5) * sz + vec3f(0, h.z * 0.18 * mid, 0);
  let toC = view.camPos.xyz - c;
  let right = normalize(cross(vec3f(0, 1, 0), toC) + vec3f(1e-5, 0, 0));
  let breathe = 0.85 + 0.15 * sin(t * (1.3 + h.x) + h.y * 30.0) + 0.08 * sin(t * 3.7 + h.z * 20.0);
  let ch = sy * (0.5 + 0.5 * mid) * (0.7 + 0.45 * h.z) * breathe;
  let cw = (0.95 + 0.5 * h.x) * (0.75 + 0.35 * mid);
  let q = (*v).localPos.xy;
  let g = hGust(c);
  var p = c + right * q.x * cw + vec3f(0, q.y * ch, 0) - ax * u * 0.5 * q.y * q.y + g * 0.03 * q.y * q.y;
  if (ip.z <= 0.002) { p = c; }
  (*v).worldPos = p;
  (*v).worldNormal = normalize(toC);
  (*v).uv = vec2f(q.x * 2.0, q.y);
  (*v).extra = vec4f(h.x * 13.0 + ip.y, cw / ch, 0.6 + 0.4 * mid, h.y);
}`;
const SHADE = /* wgsl */`
fn customShade(si: SurfaceInput, s: Surface) -> vec4f {
  let ip = si.instParams;
  let lvl = ip.z * max(hG(5u).w, 0.45);
  let t = world.time.x; let sd = si.extra.x; let asp = si.extra.y;
  let y = si.uv.y;
  let sp = 0.32 + si.extra.w * 0.14;
  let q = vec2f(si.uv.x * 0.11 * asp * 1.6 + sd, y * 0.16 - t * sp);
  let w = tnoise(vec2f(sd * 0.37 + si.uv.x * 0.05, y * 0.12 - t * sp * 0.6)).rg - 0.5;
  let n1 = tnoise(q + w * vec2f(0.25, 0.1) * (0.4 + y)).r;
  let n2 = tnoise(q * vec2f(2.1, 1.7) + vec2f(0.41, -t * 0.22) + w * 0.3).g;
  let n = (n1 * 0.62 + n2 * 0.38 - 0.5) * 3.4;
  let x = si.uv.x + w.x * 1.6 * y + sin(y * 4.0 - t * 5.0 + sd) * 0.12 * y;
  let width = mix(0.9, 0.2, pow(y, 1.2));
  let shape = 1.0 - smoothstep(width * 0.2, width, abs(x));
  var d = shape * (1.1 - y * 0.75) + n * (0.3 + 0.7 * y) - 0.18 - y * 0.2;
  d = saturate1(d * 2.0);
  d *= smoothstep(0.0, 0.14, y) * (1.0 - smoothstep(0.7, 1.0, abs(si.uv.x))) * (1.0 - smoothstep(0.8, 1.0, y));
  let temp = saturate1(d * (0.85 - y * 0.5) * si.extra.z + n * 0.1);
  var c = mix(vec3f(0.5, 0.04, 0.0), vec3f(1.0, 0.26, 0.02), smoothstep(0.05, 0.4, temp));
  c = mix(c, vec3f(1.0, 0.55, 0.12), smoothstep(0.4, 0.75, temp));
  c = mix(c, vec3f(1.0, 0.78, 0.4), smoothstep(0.78, 1.0, temp));
  c *= temp * temp * 1.5 + temp * 0.25;
  let fd = dot(si.worldPos - view.camPos.xyz, view.camFwd.xyz);
  let soft = saturate1((linearDepth(sceneDepthAt(si.fragCoord)) - fd) / 0.08);
  c *= soft * lvl * hG(27u).x;
  if (world.render.y > 0.5) { c *= fogEval(view.camPos.xyz, si.worldPos).a; }
  return vec4f(c, 0.0);
}`;

export const compileHearthFire = (W) => (W.hallFireP ||= W.ctx.renderer.createShader({ name: 'halls_hfire', code: COMMON_WGSL, vertex: VERT, surface: 'fn customSurface(si: SurfaceInput, s: ptr<function, Surface>) {}', shade: SHADE, bindings: [{ type: 'storage', resource: W.mats.buf }] }));

export async function createHearthFire(room, W, spots) {
  const ctx = W.ctx;
  const sh = await compileHearthFire(W);
  if (sh.failed) return null;
  const mat = ctx.materials.register('halls_hfire', { shader: sh, renderClass: 'additive', doubleSided: true, color: [1, 1, 1] });
  const k = new Kit(N * 6); k.material(mat);
  for (let i = 0; i < N; i++) {
    k.user(i, 0); const a = k.vcount;
    for (let j = 0; j <= 2; j++) for (let c = 0; c <= 1; c++) k.vertex(c - 0.5, j / 2, 0, 0, 0, 1, c, j / 2);
    for (let j = 0; j < 2; j++) k.quadIdx(a + j * 2, a + j * 2 + 1, a + j * 2 + 3, a + j * 2 + 2);
  }
  const list = spots.map((s, i) => ({ kind: 2, p: room.W(s.p), i: s.i ?? 1, flag: 3, seed: i * 1.73 + 0.4, on: true }));
  const b = ctx.scene.addInstances(ctx.scene.createMesh(k, { name: 'halls.hfire' }), { name: 'halls.hfire', layers: 'interior', castShadow: false, boundsPadding: 2, maxDistance: 200,
    instances: spots.map((s, i) => ({ position: list[i].p, rotation: s.yaw, scale: [s.w, s.h, s.d], params: [2, list[i].seed, list[i].i, 3] })) });
  list.forEach((e, i) => { e.batch = b; e.idx = i; });
  room.addBatch(b, 1);
  return list;
}
