// Lake window of the Slytherin dormitories: thick glazing over the water and the soft pool of light it throws inside.
// One shared shader; per-window data travels in instance params. Local frame: origin at the sill centre on the glass,
// +z into the room, +x across.
import { Kit } from '../kit.js';

const f = (v) => v.toFixed(4);

function code(hw, wh) {
  return /* wgsl */`
const DL_HW = ${f(hw)};
const DL_H = ${f(wh)};
const DL_LD = vec3f(0.16, -0.52, 1.0); // direction lake light travels into the room

fn dlAperture(q: vec2f) -> f32 {
  let sy = DL_H - DL_HW;
  if (q.y > sy) { return DL_HW - length(vec2f(q.x, q.y - sy)); }
  return min(DL_HW - abs(q.x), q.y);
}
fn dlToLocal(v: vec3f, yaw: f32) -> vec3f { let c = cos(yaw); let s = sin(yaw); return vec3f(v.x * c - v.z * s, v.y, v.x * s + v.z * c); }

fn dlCaustic(p: vec2f, t: f32) -> f32 {
  let w = tnoise(p * 0.05 + vec2f(t * 0.006, t * 0.004)).rg - 0.5;
  let pp = fract((p + w * 1.5) * 0.12) * TAU - 250.0;
  var i = pp; var c = 1.0;
  for (var n = 0; n < 4; n++) {
    let tt = t * 0.45 * (1.0 - 3.5 / f32(n + 1));
    i = pp + vec2f(cos(tt - i.x) + sin(tt + i.y), sin(tt - i.y) + cos(tt + i.x));
    c += 1.0 / length(vec2f(pp.x / (sin(i.x + tt) / 0.005), pp.y / (cos(i.y + tt) / 0.005)));
  }
  c = 1.17 - pow(c / 4.0, 1.4);
  return min(pow(abs(c), 8.0), 3.0);
}
fn dlDay() -> f32 { return saturate1(world.groundColor.w); }
fn dlMedium(up: f32, day: f32) -> vec3f {
  var c = mix(vec3f(0.0015, 0.008, 0.008), vec3f(0.01, 0.055, 0.042), smoothstep(-0.3, 0.05, up));
  c = mix(c, vec3f(0.045, 0.19, 0.14), smoothstep(0.0, 0.4, up));
  let n = c * vec3f(0.14, 0.2, 0.26) + vec3f(0.001, 0.004, 0.005) * (0.7 + up);
  return mix(n, c, day);
}
// x mask, y depth into the room
fn dlBeam(p: vec3f, soft: f32) -> vec2f {
  let d = p.z;
  if (d < -0.05) { return vec2f(0.0); }
  let h = p - DL_LD * d;
  let fan = 1.0 + d * 0.05;
  let q = vec2f(h.x / fan, (h.y - 1.2) / fan + 1.2);
  let w = soft + d * 0.06;
  return vec2f(smoothstep(-w, w, dlAperture(q)), d);
}
`;
}

const VERT = /* wgsl */`
fn customVertex(v: ptr<function, VertexData>) {
  if ((*v).user.x > 0.5) {
    let ip = (*v).instParams;
    let cam = dlToLocal(view.camPos.xyz - (*v).origin, ip.x);
    let q = (*v).localPos.xy;
    let n = view.camPos.w * 1.5;
    let th = view.camFwd.w * 1.02;
    var p = view.camPos.xyz + view.camFwd.xyz * n + view.camRight.xyz * q.x * th * view.camRight.w * n + view.camUp.xyz * q.y * th * n;
    // only the room the viewer stands in (or looks into from its doorway)
    if (abs(cam.x) > ip.y + 0.3 || cam.z < -0.5 || cam.z > 17.0 || abs(cam.y) > 5.0) { p = view.camPos.xyz; }
    (*v).worldPos = p;
  }
}`;

const SHADE = /* wgsl */`
fn dlKelp(m: vec2f, t: f32, seed: f32, dens: f32) -> f32 {
  let cw = 1.7;
  let ci = floor(m.x / cw);
  var a = 0.0;
  for (var k = -1; k <= 1; k++) {
    let c = ci + f32(k);
    let h = hash22(vec2f(c, seed));
    if (h.x > dens) { continue; }
    let top = 2.0 + h.y * 7.0;
    let y = m.y + 8.0;
    let sway = sin(y * 0.55 + t * 0.5 + h.x * 20.0) * 0.35 * saturate1(y / 10.0) + sin(y * 1.7 + t * 0.9 + c) * 0.06;
    let x = (c + 0.3 + h.y * 0.4) * cw + sway;
    let leaf = 0.5 + 0.5 * sin(y * 5.0 + h.x * 9.0 + sign(m.x - x) * 1.5);
    let wid = (0.07 + 0.26 * leaf * leaf) * (1.0 - smoothstep(top - 2.0, top, m.y));
    a = max(a, 1.0 - smoothstep(wid * 0.6, wid + 0.03, abs(m.x - x)));
  }
  return a;
}
fn dlFish(m: vec2f, t: f32, seed: f32) -> f32 {
  var a = 0.0;
  let dir = select(-1.0, 1.0, fract(seed * 7.3) > 0.5);
  let span = 14.0;
  let cx = (fract(t * 0.03 + seed) - 0.5) * span * dir;
  let cy = 1.3 + sin(t * 0.13 + seed * 9.0) * 0.7;
  let r0 = m - vec2f(cx, cy);
  if (abs(r0.x) > 3.5 || abs(r0.y) > 2.0) { return 0.0; }
  for (var i = 0; i < 9; i++) {
    let h = hash22(vec2f(f32(i), seed * 31.0));
    var o = (h - 0.5) * vec2f(4.5, 1.8) + vec2f(sin(t * 0.7 + f32(i) * 2.0), cos(t * 0.9 + f32(i))) * 0.15;
    var q = r0 - o; q.x *= dir;
    let s = 0.8 + h.y * 0.6; q /= s;
    q.y += sin(t * 8.0 + f32(i) * 3.0 + q.x * 12.0) * 0.012 * saturate1(-q.x * 5.0);
    let body = length(q / vec2f(0.2, 0.055));
    let tx = -q.x - 0.15;
    let tail = step(0.0, tx) * step(tx, 0.13) * step(abs(q.y), tx * 0.6 + 0.008);
    a = max(a, max(1.0 - smoothstep(0.8, 1.05, body), tail));
  }
  return a;
}

fn dlGlass(si: SurfaceInput) -> vec4f {
  let P = si.worldPos; let q = si.localPos.xy; let t = world.time.x;
  let yaw = si.instParams.x; let seed = si.instParams.w;
  let rdW = -si.V; let rd = dlToLocal(rdW, yaw);
  let live = si.mat.params.x; let gain = si.mat.params.y;
  let day = dlDay();
  let wob = (tnoise(q * 0.4 + seed).rg - 0.5) * 0.06 + (tnoise(q * 1.4 + 0.3).rg - 0.5) * 0.015;
  let N = normalize(vec3f(wob, 1.0));
  let nv = saturate1(dot(N, -rd));
  let F = 0.04 + 0.96 * pow(1.0 - nv, 5.0);
  if (rd.z > 0.0) { return vec4f(vec3f(0.01, 0.035, 0.025), 0.15 + F * 0.3); }

  let suv = si.fragCoord * view.viewport.zw;
  let rawD = sceneDepthAt(si.fragCoord);
  let fd = max(dot(P - view.camPos.xyz, view.camFwd.xyz), 1e-3);
  var thick = 300.0;
  if (rawD > 0.0) { thick = max(linearDepth(rawD) - fd, 0.0) * (si.dist / fd); }
  let bg = sceneColorAt(suv + wob * 0.06);
  let edge = dlAperture(q);
  let grime = smoothstep(0.4, 0.0, edge) * (0.4 + tnoise(q * 0.9 + seed).r * 0.8) + smoothstep(0.5, 0.0, q.y) * 0.35 * tnoise(q * 2.2).g;
  let rayCol = mix(vec3f(0.006, 0.02, 0.026), vec3f(0.10, 0.36, 0.26), day);
  let inv = 1.0 / max(-rd.z, 0.12);
  let med = dlMedium(rd.y, day);

  var c: vec3f; var alpha = 0.94;
  var len = thick;
  if (live > 0.5) {
    // grade the real lake: tame highlights, deepen the green, keep its structure
    let l = max(luminance(bg), 1e-5);
    let cap = mix(0.03, 0.12, day);
    // lift local contrast so weed and rock read through the murk, then roll off
    let o = vec2f(0.12, 0.2) / max(si.dist, 2.0);
    var avg = 0.0; var wsum = 0.0;
    for (var i = 0; i < 4; i++) {
      let dir = vec2f(select(-1.0, 1.0, (i & 1) == 0), select(-1.0, 1.0, i < 2)) * o;
      let nd = sceneDepthAt(si.fragCoord + dir * view.viewport.xy);
      if (nd <= 0.0 || linearDepth(nd) - fd > 2.0) { avg += luminance(sceneColorAt(suv + dir)); wsum += 1.0; }
    }
    avg = select(l, avg / max(wsum, 1.0), wsum > 0.0);
    let e = l * clamp(pow(l / max(avg, 1e-5), 1.2), 0.45, 1.8);
    let lc = e / (1.0 + e / cap);
    let graded = mix(bg / l, vec3f(0.3, 1.25, 0.9), 0.7) * lc;
    let k = 1.0 - exp(-thick * 0.05);
    let grad = mix(0.55, 1.25, smoothstep(-0.3, 0.35, rd.y));
    c = graded * grad * mix(1.0, 0.7, k) + med * (0.15 + 0.35 * k);
    if (thick < 1.3) { c = bg * vec3f(0.5, 0.7, 0.62) * 0.8 + med * 0.1; alpha = 0.7; }
  } else {
    len = 60.0;
    let tq = P + rdW * 10.0;
    c = med * (0.75 + 0.5 * tnoise3(tq * 0.04 + vec3f(t * 0.004, 0.0, 0.0)).r);
    // layered silhouettes of weed and rock
    for (var k = 2; k >= 0; k--) {
      let dist = 4.0 + f32(k) * 5.0;
      let m = q + rd.xy * dist * inv + vec2f(seed * 40.0, 0.0);
      let fog = 1.0 - exp(-dist * 0.07);
      let rock = -0.6 + f32(k) * 0.4 + (tnoise(vec2f(m.x * 0.05, f32(k) * 0.3 + seed)).r - 0.5) * 6.0 + (tnoise(vec2f(m.x * 0.3, f32(k))).g - 0.5) * 0.8;
      let rm = 1.0 - smoothstep(rock - 0.05, rock + 0.05, m.y);
      let km = dlKelp(m, t, seed * 13.0 + f32(k) * 5.0, select(0.7, 0.45, k == 0));
      let sil = max(rm, km);
      let sc = mix(vec3f(0.0008, 0.0025, 0.003), vec3f(0.004, 0.014, 0.008), day) * (0.7 + 0.6 * saturate1(m.y * 0.15 + 0.5));
      c = mix(c, mix(sc, med, fog), sil * 0.95);
      if (k == 1) { let fm = dlFish(q + rd.xy * 8.0 * inv, t, seed); c = mix(c, mix(sc * 1.3, med, 0.3), fm); }
    }
    alpha = 1.0;
  }
  if (thick > 1.3 || live < 0.5) {
    // slanting shafts of light in the water
    var rays = 0.0;
    for (var k = 0; k < 4; k++) {
      let s = 3.0 + f32(k) * 5.0;
      if (s > len) { break; }
      let p = P + rdW * s;
      let sp = p.xz + vec2f(0.25, 0.2) * (p.y);
      let n = tnoise(sp * 0.045 + vec2f(t * 0.004, t * 0.003)).r;
      rays += smoothstep(0.5, 0.72, n) * exp(-s * 0.07);
    }
    c += rayCol * rays * select(0.16, 0.2, live > 0.5) * (0.5 + saturate1(rd.y + 0.5));
    // drifting motes
    var motes = 0.0;
    for (var k = 0; k < 3; k++) {
      let dist = 1.5 + f32(k) * 2.0; let tt = dist * inv;
      if (tt > len) { break; }
      let m = q + rd.xy * tt + vec2f(t * 0.05 * (1.0 + f32(k) * 0.3) + seed * 9.0, sin(t * 0.2 + f32(k)) * 0.2 - t * 0.015);
      let cs = 0.4 + f32(k) * 0.2; let cell = floor(m / cs); let h = hash22(cell + f32(k) * 17.0);
      let cp = (cell + 0.2 + h * 0.6) * cs;
      let r = (0.006 + h.y * 0.007) * (1.0 + f32(k) * 0.5);
      let px = max(r, si.footprint * (1.0 + tt / si.dist));
      motes += (1.0 - smoothstep(px * 0.3, px * 1.3, length(m - cp))) * step(0.7, hash12(cell + 3.3)) * (r * r) / (px * px);
    }
    // a thread of bubbles
    let by = q.y * 0.4 - t * 0.16 + seed * 5.0;
    let seg = floor(by); let fy = fract(by);
    let bx = (hash12(vec2f(seg, seed)) - 0.5) * 1.6 + sin(q.y * 9.0 + t * 3.0) * 0.02;
    var bub = 0.0;
    for (var j = 0; j < 3; j++) {
      let dd = length(vec2f(q.x - bx - (f32(j) - 1.0) * 0.03, (fy - 0.4 - f32(j) * 0.06) / 0.4));
      let rr = 0.012 + 0.006 * f32(j);
      bub += smoothstep(rr, rr * 0.7, dd) * (0.3 + smoothstep(rr * 0.4, rr, dd));
    }
    c += mix(vec3f(0.02, 0.06, 0.06), vec3f(0.3, 0.65, 0.5), day) * (motes * 0.6 + bub * 0.3);
  }
  // lapping shimmer along the head of the glass
  let lap = smoothstep(DL_H - 0.7, DL_H, q.y) * dlCaustic(q * 2.5, t * 1.3);
  c += rayCol * lap * 0.25;
  c *= gain * (1.0 - saturate1(grime) * 0.55);
  // faint reflection of the room
  let R = reflect(rd, N);
  let env = vec3f(0.02, 0.035, 0.028) * (1.0 + R.y * 0.6) + vec3f(0.3, 0.5, 0.35) * exp(-pow(length(vec2f(R.x * 6.0, (R.y - 0.12) * 6.0)), 2.0)) * 0.5;
  c = c * alpha + env * F * 1.5;
  return vec4f(c, saturate1(alpha + F * 0.5));
}

fn dlLight(si: SurfaceInput) -> vec4f {
  if (view.info.x != 0u) { discard; }
  let ip = si.instParams; let t = world.time.x; let day = dlDay();
  let suv = si.fragCoord * view.viewport.zw;
  let rawD = sceneDepthAt(si.fragCoord);
  let rdW = viewRay(suv); let rd = dlToLocal(rdW, ip.x);
  let cam = dlToLocal(view.camPos.xyz - si.instOrigin, ip.x);
  var tEnd = 40.0;
  if (rawD > 0.0) { tEnd = linearDepth(rawD) / max(dot(rdW, view.camFwd.xyz), 1e-3); }
  let k = mix(0.4, 1.0, day) * (1.0 - 0.3 * f32(world.counts.w) * 0.001 * day);
  let col = mix(vec3f(0.22, 0.62, 0.85), vec3f(0.3, 1.0, 0.7), day);
  let cg = si.mat.params.z * k; let sg = si.mat.params.w * k;
  let fy = -ip.z;
  var add = vec3f(0.0);
  let p = cam + rd * tEnd;
  if (rawD > 0.0 && abs(p.x) < ip.y + 0.2 && p.z > -0.05 && p.z < 12.0 && p.y > fy - 0.2) {
    let N = dlToLocal(normalize(textureLoad(sceneNormalTex, vec2i(si.fragCoord), 0).xyz + vec3f(0, 1e-5, 0)), ip.x);
    let src = sceneColorAt(suv);
    let ao = select(1.0, textureSampleLevel(aoTex, linearClamp, suv, 0.0).r, world.render.x > 0.0);
    let fp = tEnd * view.camFwd.w * 2.0 * view.viewport.w;
    var L = 0.0;
    let b = dlBeam(p, 0.08);
    if (b.x > 0.001) {
      let nl = saturate1(dot(N, normalize(-DL_LD)) * 0.85 + 0.15);
      let h = p - DL_LD * b.y;
      let cs = mix(dlCaustic(h.xy * 1.5 + ip.w * 10.0, t), 0.2, saturate1(fp * 8.0 - 0.15));
      // shadow of the glazing bars
      let fan = 1.0 + b.y * 0.05;
      let q = vec2f(h.x / fan, (h.y - 1.2) / fan + 1.2) - vec2f(0.0, DL_H - DL_HW);
      let w = 0.03 + b.y * 0.015;
      let rr = length(q);
      var bars = smoothstep(0.0, w * 2.0, abs(rr - DL_HW * 0.42));
      if (rr > DL_HW * 0.42) {
        let an = atan2(q.y, q.x) / (TAU / 8.0) - 0.5;
        bars = min(bars, smoothstep(0.0, w * 2.0, abs(fract(an + 0.5) - 0.5) * (TAU / 8.0) * rr));
      }
      bars = mix(bars, 1.0, saturate1(0.3 + b.y * 0.1));
      L += b.x * nl * exp(-b.y * 0.12) * (0.25 + cs * 2.6) * bars * mix(0.45, 1.0, saturate1(N.y));
    }
    // light bounced up onto the vault
    let wc = vec3f(0.0, 0.2, -1.2);
    let dv = wc - p; let dist = length(dv);
    let spread = 1.6 + p.z * 0.45;
    let up = (1.0 - smoothstep(spread * 0.4, spread * 1.3, abs(p.x))) * saturate1(dot(N, dv / dist) * 0.75 + 0.25) * exp(-max(p.z - 1.0, 0.0) * 0.22) * smoothstep(0.3, 1.8, p.y);
    if (up > 0.01) {
      let cs = mix(dlCaustic(vec2f(p.x, p.y * 0.8 + p.z * 0.9) * 0.9 + 3.7 + ip.w * 7.0, t * 0.8), 0.25, saturate1(fp * 10.0 - 0.1));
      L += up * (0.03 + cs * 0.9) * mix(0.5, 1.0, saturate1(-N.y * 1.5));
    }
    let lum = luminance(src);
    let tex = clamp(0.4 + lum / 0.02 * 0.6, 0.25, 1.8);
    add += col * L * cg * tex * mix(1.0, ao, 0.8);
  }
  if (sg > 0.0) {
    let bmin = vec3f(-2.6, fy, 0.0); let bmax = vec3f(3.2, DL_H, 8.0);
    let inv = 1.0 / select(rd, vec3f(1e-5), abs(rd) < vec3f(1e-5));
    let ta = (bmin - cam) * inv; let tb = (bmax - cam) * inv;
    let t0 = max(max(max(min(ta.x, tb.x), min(ta.y, tb.y)), min(ta.z, tb.z)), 0.0);
    let t1 = min(min(min(max(ta.x, tb.x), max(ta.y, tb.y)), max(ta.z, tb.z)), tEnd);
    if (t1 > t0) {
      let n = 10; let ds = (t1 - t0) / f32(n);
      let jit = ign(si.fragCoord + f32(view.info.w % 32u) * 5.588);
      var acc = 0.0;
      for (var i = 0; i < n; i++) {
        let s = cam + rd * (t0 + (f32(i) + jit) * ds);
        let b = dlBeam(s, 0.1);
        if (b.x > 0.01) {
          let h = s - DL_LD * b.y;
          let st = tnoise(vec2f(h.x * 0.25 + t * 0.01, h.y * 0.14 + t * 0.006)).r;
          acc += b.x * exp(-b.y * 0.2) * (0.15 + 1.6 * smoothstep(0.45, 0.7, st)) * smoothstep(0.0, 0.8, b.y);
        }
      }
      let mu = dot(rd, normalize(-DL_LD));
      add += col * acc * ds * sg * (0.6 + 1.2 * pow(saturate1(mu * 0.5 + 0.5), 3.0));
    }
  }
  return vec4f(add, 0.0);
}

fn customShade(si: SurfaceInput, s: Surface) -> vec4f {
  if (si.user.x < 0.5) { return dlGlass(si); }
  return dlLight(si);
}`;

const isLive = (w) => !!(w && (w.state?.cameraMode !== undefined || w.settings?.interiorCaustics !== undefined || typeof w.addSwell === 'function'));

function state(W, G) {
  if (W.dormLake) return W.dormLake;
  const ctx = W.ctx;
  const S = (W.dormLake = { list: [], tune: { glass: 1.0, caustic: 0.13, shaft: 0.008 }, G, live: false });
  if (!ctx.renderer?.createShader) return S;
  let pending;
  try {
    pending = ctx.renderer.createShader({ name: 'dorm_lake', code: code(G.w / 2, G.h), vertex: VERT, surface: 'fn customSurface(si: SurfaceInput, s: ptr<function, Surface>) { (*s).alpha = 1.0; }', shade: SHADE });
  } catch { return S; }
  const params = () => [S.live ? 1 : 0, S.tune.glass * W.gain, S.tune.caustic * W.gain, S.tune.shaft * W.gain];
  S.apply = () => ctx.materials.update?.('halls_dorm_lakefx', { params: params() });
  const install = (shader) => {
    let w = null; try { w = ctx.services.get('water'); } catch { /* none */ }
    S.live = isLive(w);
    if (!shader || shader.failed) { for (const e of S.list) e.fallback(S.live); return; }
    const id = ctx.materials.register('halls_dorm_lakefx', { shader, castShadow: false, color: [1, 1, 1], renderClass: 'transparent', doubleSided: true, interior: true, params: params() });
    W.mats.ids.set('dorm_lakefx', id);
    const g = new Kit(64); g.material(id); g.user(0, 0);
    g.poly(G.outer.map(([x, y]) => [x * 1.03, y < 0.01 ? -0.03 : y + 0.02]), 0);
    const gm = ctx.scene.createMesh(g, { name: 'halls.dorm_lakeglass' });
    const q = new Kit(8); q.material(id); q.user(1, 0);
    for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) q.vertex(x, y, 0, 0, 0, 1, x, y);
    q.quadIdx(0, 1, 2, 3);
    const qm = ctx.scene.createMesh(q, { name: 'halls.dorm_lakelight' });
    for (const e of S.list) {
      const inst = [{ position: e.pos, rotation: e.yaw, params: [e.yaw, e.room.hx, e.sill, e.seed] }];
      e.room.addBatch(ctx.scene.addInstances(gm, { name: `halls.${e.room.id}.lakeglass`, instances: inst, layers: 'interior', castShadow: false, sortBias: -500, lightGroup: e.room.gid }), 0);
      e.room.addBatch(ctx.scene.addInstances(qm, { name: `halls.${e.room.id}.lakelight`, instances: inst, layers: 'interior', castShadow: false, noCull: true, sortBias: -1000, lightGroup: e.room.gid }), 1);
      e.room._visDirty = true;
    }
    let g0 = W.gain;
    W.updaters.push(() => { if (W.gain !== g0) { g0 = W.gain; S.apply(); } });
  };
  W.onStart.push(() => { Promise.resolve(pending).then(install, () => install(null)).catch((e) => ctx.error?.(e)); });
  return S;
}

/** Begin compiling early. */
export function prepareLake(W, G) { state(W, G); }

/** Register one window. pos = world position of the sill centre on the glass; yaw faces into the room. */
export function addLakeWindow(W, room, G, pos, yaw, sill, fallback) {
  const S = state(W, G);
  const e = { room, pos, yaw, sill, seed: (S.list.length * 0.137 + 0.21) % 1, fallback };
  S.list.push(e);
  if (!W.ctx.renderer?.createShader) fallback(false);
}

/** Shadow-only lid that keeps raw sunlight out of the drowned rooms. */
export function sunBlock(W, room) {
  const t = W.tpl('dorm_s_sunblock', (k) => {
    k.m('black');
    k.rectXY(-5, -1, 5, 6, 7.6, 1);
    k.rectXZ(-5, -7, 5, 7.6, 4.8, 1);
  });
  room.addBatch(W.ctx.scene.addInstances(W.tplMesh(t), { name: `halls.${room.id}.sunblock`, instances: [{ position: room.W(0, 0, 0), rotation: room.yaw }], layers: 'interior', castShadow: true, shadowOnly: true, shelter: false, shadowDistance: 120 }), 0);
}
