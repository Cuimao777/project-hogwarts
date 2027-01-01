// Camera-wrapped GPU precipitation. Positions are a pure function of sim time, so freezing just works.
const WGSL = /* wgsl */`
struct VO { @builtin(position) clip: vec4f, @location(0) uv: vec2f, @location(1) a: f32, @location(2) col: vec3f };
const BOX = vec3f(48.0, 32.0, 48.0);
@vertex fn vs(@builtin(vertex_index) vi: u32, @builtin(instance_index) ii: u32) -> VO {
  var o: VO;
  let snow = world.weather.z > world.weather.y;
  let amount = max(world.weather.y, world.weather.z);
  let h = vec3f(uhashf(ii * 3u + 1u), uhashf(ii * 3u + 2u), uhashf(ii * 3u + 3u));
  let h2 = uhashf(ii * 7u + 11u);
  if (h2 > amount) { o.clip = vec4f(2, 2, 2, 1); return o; }
  let t = world.time.x;
  let fall = select(11.0, 1.4, snow) * (0.8 + 0.4 * h.x);
  let wind = vec3f(world.wind.x, 0.0, world.wind.y) * world.wind.z * select(5.0, 6.0, snow);
  let vel = wind + vec3f(0, -fall, 0);
  var p = h * BOX + vel * t;
  if (snow) { p += vec3f(sin(t * 1.3 + h.y * 40.0), 0.0, cos(t * 1.1 + h.z * 40.0)) * 0.4; }
  let cam = view.camPos.xyz;
  let rel = (fract((p - cam) / BOX) - 0.5) * BOX;
  let wp = cam + rel + view.camFwd.xyz * 8.0 * vec3f(1, 0, 1);
  var cs = array<vec2f, 6>(vec2f(-1, -1), vec2f(1, -1), vec2f(1, 1), vec2f(-1, -1), vec2f(1, 1), vec2f(-1, 1)); let c = cs[vi];
  let toCam = normalize(cam - wp);
  var pos: vec3f;
  let dist = length(wp - cam);
  if (snow) {
    let s = 0.018 + 0.02 * h.z + dist * 0.0012;
    pos = wp + (view.camRight.xyz * c.x + view.camUp.xyz * c.y) * s;
  } else {
    let ax = normalize(vel); let rt = normalize(cross(ax, toCam));
    let wdt = 0.004 + dist * 0.0006;
    pos = wp + rt * c.x * wdt + ax * c.y * 0.3;
  }
  o.clip = view.viewProj * vec4f(pos, 1.0);
  o.uv = c;
  let edge = 1.0 - smoothstep(14.0, 24.0, length(rel.xz));
  o.a = edge * smoothstep(0.3, 1.5, dist) * skyExposure(wp, vec3f(0, 1, 0)) * select(0.10, 0.8, snow);
  o.col = (world.skyHorizon.rgb * 1.2 + world.lightColor.rgb * 0.1) * select(1.0, 1.5, snow);
  return o;
}
@fragment fn fs(i: VO) -> @location(0) vec4f {
  let snow = world.weather.z > world.weather.y;
  var a = select((1.0 - abs(i.uv.x)) * (1.0 - abs(i.uv.y)), smoothstep(1.0, 0.2, length(i.uv)), snow) * i.a;
  return vec4f(i.col * a, a);
}`;

export async function createPrecipitation(ctx) {
  const { gpu, renderer } = ctx;
  const { module, ok } = gpu.shader(renderer.libraryWGSL({ lighting: false }) + WGSL, 'precipitation');
  if (!(await ok)) return;
  const pipe = await gpu.renderPipeline({
    label: 'precipitation', layout: renderer.createPipelineLayout(),
    vertex: { module, entryPoint: 'vs' },
    fragment: { module, entryPoint: 'fs', targets: [{ format: ctx.formats.hdr, blend: ctx.BLEND.premult }] },
    depthStencil: { format: ctx.formats.depth, depthWriteEnabled: false, depthCompare: 'greater' },
  });
  if (!pipe) return;
  const N = 40000;
  const count = () => Math.floor(N * Math.max(ctx.world.weather.rain, ctx.world.weather.snowfall));
  renderer.addPass({ name: 'precipitation', stage: 'transparent', order: 10, execute(c) {
    if (count() < 1 || renderer.debugMode) return;
    c.pass.setPipeline(pipe); c.pass.setBindGroup(0, c.globalBG); c.pass.draw(6, N); gpu.countDraw(count() * 2);
  } });
  ctx.stats('extraParticles', count);
}
