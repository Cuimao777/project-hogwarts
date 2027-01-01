// City backdrop, rain-streaked glass and falling rain outside the window.
import { FRAME, LIGHTING } from './common.js';
import { Geo } from './geo.js';
import { VLAYOUT } from './geo.js';
import { ROOM, FLOOR } from './layout.js';

const DOME = FRAME + /* wgsl */`
struct O { @builtin(position) clip: vec4f, @location(0) p: vec3f };
@vertex fn vs(@location(0) pos: vec3f) -> O { var o: O; o.p = pos; o.clip = F.vp * vec4f(pos, 1.0); return o; }
fn keep(p: vec3f) -> f32 {
  // the city lets go in drifting patches
  let k = F.extra2.y;
  if (k <= 0.0) { return 1.0; }
  let d = normalize(p - vec3f(0.0, 1.5, 0.0));
  let n = vol(d * 1.3 + 0.5).r * 0.7 + vol(d * 4.0).g * 0.3;
  return n - k * 1.3 + 0.15;
}
@fragment fn fsPre(i: O) -> @location(0) vec4f { if (keep(i.p) < 0.0) { discard; } return vec4f(0.0, 1.0, 0.0, 1.0); }
@fragment fn fs(i: O) -> @location(0) vec4f {
  let kp = keep(i.p); if (kp < 0.0) { discard; }
  // parallax-correct against a notional cylinder 150 m out
  let ro = F.cam.xyz; let rd = normalize(i.p - ro);
  let a = dot(rd.xz, rd.xz); let b = dot(ro.xz, rd.xz); let c = dot(ro.xz, ro.xz) - 150.0 * 150.0;
  let t = (-b + sqrt(max(b * b - a * c, 0.0))) / max(a, 1e-5);
  var d = normalize(ro + rd * t - vec3f(0.0, 1.6, 0.0));
  if (d.z > 0.3) { d.z = 0.3 - (d.z - 0.3); d = normalize(d); }
  var col = cityAt(d, F.extra2.z);
  // slow traffic shimmer far below
  let az = atan2(d.x, -d.z);
  let lane = floor(d.y * 160.0);
  let mv = fract(az * 3.0 + h1(lane * 2.3 + 0.7) + F.time.y * (0.01 + 0.02 * h1(lane)) * select(-1.0, 1.0, h1(lane + 3.0) > 0.5));
  let car = exp(-pow(abs(mv - 0.5) * 400.0, 2.0)) * step(0.8, h1(lane * 1.7)) * step(d.y, -0.03) * step(-0.3, d.y);
  col += mix(vec3f(1.0, 0.3, 0.2), vec3f(1.0, 0.85, 0.7), step(0.5, h1(lane + 9.0))) * car * 0.25 * F.city.x;
  // veils of rain
  let veil = vol(vec3f(az * 2.0 + F.time.y * 0.01, d.y * 0.6 + F.time.y * 0.05, 0.3)).r;
  col = col * (0.85 + 0.3 * veil) + vec3f(0.010, 0.012, 0.016) * veil * F.city.x;
  if (F.extra2.y > 0.0) { col = col * (1.0 - F.extra2.y * 0.7) + vec3f(1.0, 0.65, 0.3) * (1.0 - smoothstep(0.0, 0.03, kp)) * 0.25; }
  return outCol(col);
}`;

const GLASS = FRAME + LIGHTING + /* wgsl */`
@group(2) @binding(0) var sceneT: texture_2d<f32>;
@group(2) @binding(1) var depthT: texture_depth_2d;
struct O { @builtin(position) clip: vec4f, @location(0) p: vec3f, @location(1) uv: vec2f, @location(2) n: vec3f, @location(3) q: vec2f, @location(4) @interpolate(flat) inst: u32 };

fn drops(uv: vec2f, t: f32, sc: f32, seed: f32) -> vec3f {
  // static beads that appear and slowly evaporate. xy = normal offset, z = mask
  let g = uv * sc; let id = floor(g); var f = fract(g) - 0.5;
  let r = h22(id + seed); let r3 = h2(id + seed + 7.7);
  let life = fract(t * 0.05 + r3 * 7.0);
  let c = (r - 0.5) * 0.6;
  var d = f - c; d.y *= 0.85;
  let rad = (0.08 + 0.2 * r3 * r3) * smoothstep(0.0, 0.02, life) * (1.0 - smoothstep(0.6, 1.0, life));
  let l = length(d);
  let m = (1.0 - smoothstep(rad * 0.7, rad, l)) * step(0.35, r.x + r.y * 0.5);
  return vec3f(d / max(rad, 1e-3) * m, m);
}
fn runners(uv: vec2f, t: f32, sc: f32, seed: f32) -> vec4f {
  // xy normal, z mask, w cleared trail
  let asp = vec2f(6.0, 1.0);
  var st = uv * sc;
  let col = floor(st.x * asp.x / 2.0);
  let cr = h1(col + seed);
  st.y += t * (0.25 + cr * 0.3) * 0.6 + cr * 10.0;
  let gs = vec2f(st.x * asp.x / 2.0, st.y * 0.5);
  let id = floor(gs); var f = fract(gs) - vec2f(0.5, 0.0);
  let r = h2(id + seed);
  if (r < 0.35) { return vec4f(0.0); }
  let y0 = uv.y * 20.0;
  let wig = sin(y0 + sin(y0 * 0.7 + r * 6.0)) * 0.18 * (0.5 - abs(f.x)) ;
  let x = (r - 0.5) * 0.5 + wig;
  // stick-slip descent inside the cell
  let tt = t * (0.5 + r * 0.5) + r * 6.28;
  let y = 0.5 + 0.0 * tt;
  let yy = fract(gs.y);
  let slip = 0.25 + 0.1 * sin(tt + sin(tt) * 0.8);
  let d = (vec2f(f.x, yy) - vec2f(x, slip)) * vec2f(1.0, 6.0);
  let l = length(d * vec2f(1.0, 0.8));
  let head = 1.0 - smoothstep(0.16, 0.26, l);
  let above = smoothstep(slip, slip + 0.05, yy);
  let fade = 1.0 - smoothstep(slip, 1.0, yy);
  let tw = 0.16 * fade;
  let trail = (1.0 - smoothstep(tw * 0.5, tw + 0.01, abs(f.x - x))) * above * fade;
  // beads left behind
  let by = fract(uv.y * sc * 14.0) - 0.5;
  let bd = vec2f((f.x - x) * 2.2, by * 1.6);
  let bead = (1.0 - smoothstep(0.15, 0.3, length(bd))) * above * fade;
  let n = d / 0.26 * head + vec2f((f.x - x) / max(tw, 0.02), 0.0) * trail * 0.5 + bd * bead * 2.0;
  let clear = (1.0 - smoothstep(0.15, 0.3, abs(f.x - x))) * above * fade;
  return vec4f(n, max(head, max(trail * 0.6, bead)), clear);
}

@vertex fn vs(@location(0) pos: vec3f, @location(1) nrm: vec3f, @location(2) uv: vec2f, @location(5) aux: vec4f, @builtin(instance_index) inst: u32) -> O {
  let o = objs[inst]; var r: O;
  r.p = (o.m * vec4f(pos, 1.0)).xyz; r.n = normalize((o.m * vec4f(nrm, 0.0)).xyz); r.uv = uv; r.q = aux.xy; r.inst = inst;
  r.clip = F.vp * vec4f(r.p, 1.0); return r;
}
@fragment fn fs(i: O) -> @location(0) vec4f {
  let o = objs[i.inst];
  let t = F.time.y; let wet = F.room.w;
  let suv = i.clip.xy * F.scr.zw;
  let V = normalize(F.cam.xyz - i.p); var N = normalize(i.n); if (dot(N, V) < 0.0) { N = -N; }
  let uv = i.uv + o.c.x;
  let r1 = runners(uv, t, 1.6, 1.0); let r2 = runners(uv + vec2f(0.37, 0.11), t * 0.8, 2.7, 5.0);
  let clr = max(r1.w, r2.w);
  let d1 = drops(uv, t, 38.0, 1.0); let d2 = drops(uv, t * 1.3, 85.0, 9.0); let d3 = drops(uv, t, 17.0, 4.0);
  let dk = (1.0 - clr);
  var n = r1.xy + r2.xy + (d1.xy + d2.xy * 0.6 + d3.xy) * dk;
  let m = saturate(max(max(r1.z, r2.z), max(max(d1.z, d2.z * 0.7), d3.z) * dk)) * wet;
  n *= wet;
  // knock ripple
  let kd = length(i.uv - o.c.yz); let kt = o.c.w;
  let rip = sin(kd * 90.0 - kt * 30.0) * exp(-kd * 14.0) * exp(-kt * 5.0) * step(0.0, kt);
  n += (i.uv - o.c.yz) / max(kd, 1e-3) * rip * 0.6;

  // condensation toward the lower edge
  let fogN = nz(i.uv * 0.9 + o.c.x).r;
  let mist = 0.7 * saturate((smoothstep(0.4, 0.0, i.q.y) * 0.6 + 0.08) * (0.7 + fogN * 0.6)) * (1.0 - clr * 0.9) * (1.0 - m) * wet;

  let asp = vec2f(F.scr.y * F.scr.z, 1.0);
  let off = -n * vec2f(1.0, -1.0) * 0.03 * asp;
  // is the thing behind near (the owl) or far? near things refract less
  let dz = F.cam.w / max(textureLoad(depthT, vec2i(i.clip.xy), 0), 1e-7);
  let myz = F.cam.w / i.clip.z;
  let gap = max(dz - myz, 0.0);
  let k = clamp(gap * 0.25, 0.08, 1.0);
  var sharp = textureSampleLevel(sceneT, sClp, suv + off * k, 0.0).rgb;
  // misted blur
  var bl = vec3f(0.0);
  let j = ign(i.clip.xy) * 6.28;
  let rad = (0.004 + 0.012 * mist) * asp;
  for (var s = 0; s < 8; s++) { let a = f32(s) * 2.4 + j; let rr = sqrt((f32(s) + 0.5) / 8.0); bl += textureSampleLevel(sceneT, sClp, suv + vec2f(cos(a), sin(a)) * rr * rad + off * 0.3, 0.0).rgb; }
  bl /= 8.0;
  var c = mix(sharp, bl, saturate(mist * 1.3) * 0.85) / F.time.z;
  c = c * 0.92 + vec3f(0.010, 0.012, 0.015) * mist * F.city.x;
  // droplets gather light and carry a dark rim with a bright lower lip
  let rim = saturate(length(n));
  c *= 1.0 + m * 0.35 - smoothstep(0.5, 1.1, rim) * 0.45 * m;
  c += vec3f(0.5, 0.6, 0.75) * pow(saturate(dot(normalize(vec3f(n, 1.0)), normalize(vec3f(0.3, -0.8, 0.6)))), 8.0) * m * 0.07 * (0.2 + F.city.x);

  // reflection of the room
  let Nw = normalize(N + vec3f(n * 0.15, 0.0));
  let R = reflect(-V, Nw);
  let fr = 0.04 + 0.96 * pow(1.0 - saturate(dot(N, V)), 5.0);
  var refl = F.ambSide.rgb * 1.5;
  let nl = i32(F.misc.x);
  for (var q = 0; q < nl; q++) {
    let l = F.lights[q];
    let ty = i32(l.dir.w + 0.5);
    let dl = l.pos.xyz - i.p; let dist = length(dl);
    if (ty == 2 && l.ext.x < 0.5) {
      let dn = dot(R, l.dir.xyz);
      if (dn < -0.01) { let tt = dot(dl, l.dir.xyz) / dn; if (tt > 0.0) { let h = i.p + R * tt - l.pos.xyz; let T = normalize(cross(vec3f(0, 1, 0), l.dir.xyz)); let e = abs(vec2f(dot(h, T), h.y)) - l.ext.xy; refl += l.col.rgb * 1.1 * (1.0 - smoothstep(-0.04, 0.05, max(e.x, e.y))); } }
    } else if (ty <= 1) {
      let a = saturate(dot(R, dl / dist)); refl += l.col.rgb * (pow(a, 900.0) * 30.0 + pow(a, 40.0) * 0.4) / (1.0 + dist);
    }
  }
  c = c * (1.0 - fr) + refl * (fr + 0.03);
  // grime at the frame
  let e = min(min(i.q.x, 1.0 - i.q.x), min(i.q.y, 1.0 - i.q.y));
  c *= mix(0.75, 1.0, smoothstep(0.0, 0.06, e + (fogN - 0.5) * 0.05));
  var a = o.a.w;
  if (F.dis2.x > 0.5) { a *= 1.0 - smoothstep(0.0, 2.5, F.dis.w - 0.5 - fogN * 2.0); }
  return vec4f(c * F.time.z * a, a);
}`;

const RAIN = FRAME + /* wgsl */`
@group(1) @binding(0) var depthT: texture_depth_2d;
struct O { @builtin(position) clip: vec4f, @location(0) q: vec2f, @location(1) c: vec3f, @location(2) z: f32 };
@vertex fn vs(@builtin(vertex_index) vi: u32, @builtin(instance_index) ii: u32) -> O {
  var o: O;
  let r = vec3f(uf(ii * 3u + 1u), uf(ii * 3u + 2u), uf(ii * 3u + 3u)); let r4 = uf(ii * 7u + 5u);
  var cs = array<vec2f, 6>(vec2f(-1, 0), vec2f(1, 0), vec2f(1, 1), vec2f(-1, 0), vec2f(1, 1), vec2f(-1, 1)); let corner = cs[vi];
  let t = F.time.y;
  let sp = 7.0 + r4 * 3.0;
  let H = 9.0;
  let depth = 0.15 + r.z * r.z * 14.0;
  var p = vec3f((r.x - 0.5) * (5.0 + depth * 1.6) + 0.2, fract(r.y - t * sp / H) * H - 3.0, ${(ROOM.z0 - ROOM.wall).toFixed(3)} - depth + 0.05);
  let vel = normalize(vec3f(0.08, -1.0, 0.03));
  p.x += (p.y) * -0.08;
  let len = 0.08 + r4 * r4 * 0.22;
  let toC = normalize(F.cam.xyz - p);
  let side = normalize(cross(vel, toC));
  let dist = distance(F.cam.xyz, p);
  let w = max(0.0012, dist * F.misc.w * F.scr.w * 1.2);
  let wp = p + vel * corner.y * len + side * corner.x * w;
  o.clip = F.vp * vec4f(wp, 1.0); o.q = corner; o.z = o.clip.w;
  let bgc = cityAt(normalize(p - F.cam.xyz), 5.0);
  let energy = clamp(0.0012 / w, 0.15, 1.0);
  o.c = (bgc * 2.0 + vec3f(0.03, 0.036, 0.045) * F.city.x) * energy * F.extra2.w * (0.3 + r4 * 0.8) * smoothstep(0.3, 1.2, dist);
  return o;
}
@fragment fn fs(i: O) -> @location(0) vec4f {
  let d = textureLoad(depthT, vec2i(i.clip.xy), 0);
  if (F.cam.w / max(d, 1e-8) < i.z) { discard; }
  let a = (1.0 - abs(i.q.x)) * sin(i.q.y * 3.14159);
  return vec4f(i.c * a * F.time.z, 0.0);
}`;

export async function createWindow(stage, kit, info) {
  // dome
  const g = new Geo(2000);
  g.patch(48, 24, (u, v) => { const a = u * Math.PI * 2, e = (v - 0.5) * Math.PI; return [Math.cos(e) * Math.sin(a) * 30, 1.5 + Math.sin(e) * 30, -Math.cos(e) * Math.cos(a) * 30]; });
  const L2 = kit.layout(['t', 'd']);
  const L1 = kit.layout(['d']);
  const [gm, rm] = await Promise.all([kit.mod('glass', GLASS), kit.mod('rain', RAIN), stage.program('dome', DOME, { noShadow: true })]);
  const B = stage.ctx.BLEND;
  const [gp, rp] = await Promise.all([
    kit.pipe({ label: 'glass', layout: kit.pl(stage.L0, stage.L1, L2), vertex: { module: gm, entryPoint: 'vs', buffers: [VLAYOUT] }, fragment: { module: gm, entryPoint: 'fs', targets: [{ format: 'rgba16float', blend: B.premult }] }, primitive: { cullMode: 'none' }, depthStencil: { format: 'depth32float', depthWriteEnabled: false, depthCompare: 'greater' } }),
    kit.pipe({ label: 'rain', layout: kit.pl(stage.L0, L1), vertex: { module: rm, entryPoint: 'vs' }, fragment: { module: rm, entryPoint: 'fs', targets: [{ format: 'rgba16float', blend: B.additive }] }, primitive: { cullMode: 'none' } }),
  ]);
  const dome = stage.add('dome', g, { prog: 'dome', cast: false, reflect: false });
  const pane = (name, [ax, ay, bx, by, z], seed) => {
    const q = new Geo(8);
    const P = [[ax, ay, 0, 0], [bx, ay, 1, 0], [bx, by, 1, 1], [ax, by, 0, 1]];
    for (const [x, y, u, v] of P) { q.aux(u, v); q.v(x, y, z, 0, 0, 1, x, y); }
    q.qi(0, 1, 2, 3);
    const o = stage.add(name, q, { cast: false, prog: 'none' }); o.c = [seed, 0, 0, -1];
    return o;
  };
  stage.programs.none = {};
  const p1 = pane('glass1', info.glassFixed, 0.0), p2 = pane('glass2', info.glassSash, 3.1);

  const W = { dome, fixed: p1, sash: p2, on: true, rain: 1 };
  let cache = null;
  const pass = stage.ctx.renderer.addPass({ name: 'letter.glass', stage: 'afterTransparent', order: 110, owner: 'gameplay-letter', enabled: false, execute(c) {
    if (!W.on) return;
    if (!cache || cache.ver !== c.view.version) cache = { ver: c.view.version, g: kit.bg(L2, [c.colorCopyView, c.depthCopyView]), r: kit.bg(L1, [c.depthCopyView]) };
    c.copyDepth();
    if (W.rain > 0.001) {
      const p = c.beginPass('letter.rain', { depth: null });
      p.setPipeline(rp); p.setBindGroup(0, stage.views.main.bg); p.setBindGroup(1, cache.r); p.draw(6, 3500); p.end(); kit.gpu.countDraw(7000);
    }
    c.copyColor();
    const p = c.beginPass('letter.glass', { depth: 'read' });
    p.setPipeline(gp); p.setBindGroup(0, stage.views.main.bg); p.setBindGroup(1, stage.bgNoAO); p.setBindGroup(2, cache.g);
    for (const o of [p1, p2]) { if (o.alpha <= 0.001) continue; p.setVertexBuffer(0, o.mesh.vb); p.setIndexBuffer(o.mesh.ib, 'uint32'); p.drawIndexed(6, 1, 0, 0, o.i); }
    p.end();
  } });
  stage.passes.push(pass);
  return W;
}
