// Interior local lights: per-light shaping, leak masking for custom shaders and cached cube shadow maps
// for the few dominant lights around the camera. Applied inside the engine's lightAttenuation() hook,
// so every team's surface shader receives it.
import { LIGHT_BASE, LSH_BASE, MAX_LSH } from './common.js';
import { clamp, saturate } from './util.js';

export const LOCAL_WGSL = /* wgsl */`
const RX_LSH_K: f32 = 0.92; // cube faces are rendered slightly wider than 90 degrees
var<private> rxOwnLeak: bool = false;   // caller applies rxLeak itself
var<private> rxRecvRoom: u32 = 0xffffffffu;
var<private> rxNoShadow: bool = false;

fn rxLightIndex(l: Light) -> u32 { return bitcast<u32>(l.posRadius.w) & 0x3fffu; }

// Maps a direction from the light to (u, v, view depth, face).
fn rxCube(v: vec3f) -> vec4f {
  let a = abs(v);
  var q: vec3f; var f: f32;
  if (a.x >= a.y && a.x >= a.z) {
    if (v.x > 0.0) { q = vec3f(v.z, v.y, v.x); f = 0.0; } else { q = vec3f(-v.z, v.y, -v.x); f = 1.0; }
  } else if (a.y >= a.z) {
    if (v.y > 0.0) { q = vec3f(v.x, v.z, v.y); f = 2.0; } else { q = vec3f(v.x, -v.z, -v.y); f = 3.0; }
  } else {
    if (v.z > 0.0) { q = vec3f(-v.x, v.y, v.z); f = 4.0; } else { q = vec3f(v.x, v.y, -v.z); f = 5.0; }
  }
  let n = q.xy / max(q.z, 1e-5) * RX_LSH_K;
  return vec4f(n.x * 0.5 + 0.5, 0.5 - n.y * 0.5, q.z, f);
}

fn rxLocalShadow(slot: u32, p: vec3f) -> f32 {
  let b = RX_LSH_BASE + slot * 3u;
  let S0 = rxBuf[b]; let S1 = rxBuf[b + 1u]; let S2 = rxBuf[b + 2u];
  if (S1.z <= 0.0) { return 1.0; }
  let v0 = p - S0.xyz; let dist = length(v0);
  if (dist <= S2.x || dist >= S0.w) { return 1.0; }
  let D = v0 / dist;
  let surf = dot(gSurfN, gSurfN) > 0.5;
  let dim = f32(textureDimensions(rxShadow).x);
  let layer = i32(slot) * 6;
  let texel = 2.0 / RX_LSH_K / dim; // radians-ish per texel
  var N = -D; var ndl = 1.0;
  if (surf) {
    N = gSurfN; ndl = -dot(N, D);
    if (ndl < 0.0) {
      if (gSurfTrans <= 0.0 && ndl < -0.25) { return 1.0; } // facing away: the BRDF already removes it
      N = select(N, -N, gSurfTrans > 0.0); ndl = abs(ndl);
    }
  }
  let tw = texel * dist;
  var v = v0 - D * (tw * 1.0 + 0.012);
  if (surf) { v += N * (tw * (1.2 + 2.0 * (1.0 - ndl)) + 0.01); }
  let c0 = rxCube(v);
  var vis = 0.0;
  var taps = i32(rxP(RX_IN1).x);
  if (!surf || gMeshPass > 1u || view.info.x != 0u) { taps = 1; }
  if (taps <= 1) {
    vis = textureSampleCompareLevel(rxShadow, shadowSampler, c0.xy, layer + i32(c0.w), S1.x + S1.y / c0.z);
  } else {
    let T = normalize(cross(D, select(vec3f(0, 1, 0), vec3f(1, 0, 0), abs(D.y) > 0.9))); let B = cross(D, T);
    let ang = rxIGN(gSurfPix) * TAU;
    var dir = vec2f(cos(ang), sin(ang));
    let rot = mat2x2f(-0.73736, 0.67549, -0.67549, -0.73736);
    let vl = length(v); let V = v / vl;
    let pd = dot(N, v); // receiver plane
    let src = S1.w;
    // blocker search
    let search = clamp(src * 0.5, tw * 2.0, dist * 0.06);
    var bs = 0.0; var bc = 0.0;
    let nb = 4 + i32(rxP(RX_QUAL2).w);
    for (var k = 0; k < nb; k++) {
      let o = dir * sqrt((f32(k) + 0.5) / f32(nb)) * search; dir = rot * dir;
      let c = rxCube(v + T * o.x + B * o.y);
      let d = textureLoad(rxShadow, vec2i(clamp(c.xy * dim, vec2f(0.0), vec2f(dim - 1.0))), layer + i32(c.w), 0);
      let zb = S1.y / min(d - S1.x, -1e-6);
      if (zb < c.z - tw * 2.0 - search) { bs += zb / c.z; bc += 1.0; }
    }
    var rad = tw * 1.5;
    if (bc > 0.0) { let fr = bs / bc; rad = clamp(src * (1.0 - fr) / max(fr, 0.1), tw * 1.5, max(tw * 1.5, min(dist * 0.07, 0.45))); }
    else { taps = min(taps, 3); }
    for (var k = 0; k < taps; k++) {
      let o = dir * sqrt((f32(k) + 0.5) / f32(taps)) * rad; dir = rot * dir;
      var w = v + T * o.x + B * o.y;
      if (surf) {
        // follow the receiver plane so wide kernels do not self-shadow
        let dn = dot(N, w);
        let s = clamp(pd / min(dn, -1e-4), 0.8, 1.25);
        w *= select(1.0, s, dn < -0.05 * vl);
      }
      let c = rxCube(w);
      vis += textureSampleCompareLevel(rxShadow, shadowSampler, c.xy, layer + i32(c.w), S1.x + S1.y / c.z);
    }
    vis /= f32(taps);
  }
  // shadows thrown up onto the ceiling by the fixture itself stay faint
  let k = S1.z * smoothstep(S2.x, S2.x + 0.4, dist) * mix(1.0, 0.45, smoothstep(0.1, 0.7, D.y));
  return mix(1.0, vis, k) * mix(1.0, S2.y, S2.z);
}

fn lightHook(l: Light, p: vec3f, att0: f32) -> f32 {
  let I0 = rxP(RX_IN0);
  if (I0.x <= 0.0) { return att0; }
  let R = rxBuf[RX_LIGHT_BASE + rxLightIndex(l)];
  let fl = u32(R.w);
  if (fl == 0u) { return att0; }
  var att = att0;
  let d = l.posRadius.xyz - p; let d2 = dot(d, d);
  let surf = gMeshPass <= 4u;
  if ((fl & 1u) != 0u && surf && !rxOwnLeak) {
    if (rxRecvRoom == 0xffffffffu) { rxRecvRoom = rxRoomAt(p + gSurfN * 0.4, 0.0); }
    let lr = u32(R.x);
    if (rxRecvRoom != 0u && lr != rxRecvRoom) {
      att *= mix(1.0, rxLeak(lr, rxRecvRoom), rxP(RX_IN1).z);
      if (att <= 0.0) { return 0.0; }
    }
  }
  if (R.z > 0.0 && surf) {
    // gather light into pools: a little more near the source, less spill at the edge of its reach.
    // The pool is sized so that the floor beneath a high-hung light stays inside it.
    var r = l.posRadius.w;
    if (l.dir.w < -2.5 && l.dir.w > -3.5) { r = l.dir.x; }
    let dist = sqrt(d2);
    let hy = l.posRadius.y - rxRoom(u32(R.x), 0u).y;
    let piv = clamp(max(r * 0.3, hy * 0.95), 1.0, max(r * 0.6, 1.0));
    let t = saturate1((dist - piv * 0.6) / max(r - piv * 0.6, 0.5));
    var g: f32;
    if ((fl & 4u) != 0u) { g = rxP(RX_IN1).w * mix(1.15, 0.65, smoothstep(0.1, 0.9, t)); }
    else {
      g = mix(I0.y, I0.z, smoothstep(0.0, 0.85, t));
      // broad sources flatten the falloff; restore part of it around the pivot distance
      let s2 = l.color.w * l.color.w; let pv = piv * piv;
      g *= ((d2 + s2 + 0.01) / (d2 + s2 * 0.5 + 0.06)) * ((pv + s2 * 0.5 + 0.06) / (pv + s2 + 0.01));
      g = min(g, 1.7);
      if ((fl & 2u) != 0u) { g *= 1.0 - I0.w * smoothstep(0.15, 0.95, -d.y / max(dist, 1e-3)); }
    }
    att *= mix(1.0, g, R.z);
  }
  if (R.y > 0.5 && !rxNoShadow) {
    let e = att * max(l.color.r, max(l.color.g, l.color.b)) * world.world.y;
    if (e > 0.01) { att *= mix(1.0, rxLocalShadow(u32(R.y) - 1u, p), smoothstep(0.01, 0.04, e)); }
  }
  return att;
}
`;

// face bases: forward, right, up (right x up = -forward)
const FACES = [
  [[1, 0, 0], [0, 0, 1], [0, 1, 0]], [[-1, 0, 0], [0, 0, -1], [0, 1, 0]],
  [[0, 1, 0], [1, 0, 0], [0, 0, 1]], [[0, -1, 0], [1, 0, 0], [0, 0, -1]],
  [[0, 0, 1], [-1, 0, 0], [0, 1, 0]], [[0, 0, -1], [1, 0, 0], [0, 1, 0]],
];
const K = 0.92, NEAR = 0.1;
const L_INTERIOR = 2, L_DEFAULT = 1;

function faceView(f, o) {
  const [F, R, U] = FACES[f], m = new Float32Array(16);
  for (let i = 0; i < 3; i++) { m[i * 4] = R[i]; m[i * 4 + 1] = U[i]; m[i * 4 + 2] = -F[i]; }
  m[12] = -(R[0] * o[0] + R[1] * o[1] + R[2] * o[2]);
  m[13] = -(U[0] * o[0] + U[1] * o[1] + U[2] * o[2]);
  m[14] = F[0] * o[0] + F[1] * o[1] + F[2] * o[2];
  m[15] = 1;
  return m;
}
function faceProj(far) {
  const m = new Float32Array(16), A = far / (far - NEAR), B = (-NEAR * far) / (far - NEAR);
  m[0] = K; m[5] = K; m[10] = -A; m[11] = -1; m[14] = B;
  return { m, A, B };
}

export function createLocalLights(kit, params, rooms) {
  const { r, gpu, ctx } = kit;
  if (!rooms || !r.setLocalShadowProvider) return null;
  const D = params.data;
  const SIZE = 512;
  let tex = null, layers = [];
  const slots = Array.from({ length: MAX_LSH }, (_, i) => ({ i, on: false, pos: [0, 0, 0], fade: 0, todo: 0, faces: 0, jobs: [], idx: -1 }));
  const ensure = () => {
    if (tex) return;
    tex = gpu.createTexture({ label: 'rxLocalShadow', size: [SIZE, SIZE, MAX_LSH * 6], format: 'depth32float', usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING, tag: 'rendering' });
    layers = Array.from({ length: MAX_LSH * 6 }, (_, i) => tex.createView({ dimension: '2d', baseArrayLayer: i, arrayLayerCount: 1 }));
    r.setExtResource('rxShadow', tex.createView({ dimension: '2d-array' }));
  };

  let bits = null, seen = new Map(), tick = 0, burst = 0, sceneKey = '', sceneSeq = 0, active = false, tagged = 0;
  const cands = [];
  const keyOf = (x, y, z) => `${Math.round(x * 20)},${Math.round(y * 20)},${Math.round(z * 20)}`;
  const usable = (e) => e && !e.pocket && !e.cave && !e.bare;
  const skipDraw = (d) => { const n = d.sub.shader?.name || ''; return !/cwax|candle|flame|fade/i.test(n); };

  const api = {
    enabled: true, shadows: true, count: 6, strength: 0.85, softness: 1, clear: 1, shape: 1, hallShape: 0.2, hallShadow: 0, comp: 1.12,
    slots, active: 0,
    /** Called from lights.filter: stamp each light with its index (low mantissa bits of the radius). */
    tag(d, n, cam) {
      tagged = 0;
      if (!api.enabled || !n) return;
      // seen back through a portal from a pocket room
      if (cam[2] < -5000) { const f = ctx.services.get('requirement')?.viewFocus; if (f) cam = f; else return; }
      // only worth doing when the camera is in or near a room
      if (!rooms.roomAt(cam[0], cam[1], cam[2], 2.4)) return;
      if (!bits || bits.buffer !== d.buffer) bits = new Uint32Array(d.buffer, d.byteOffset, d.length);
      for (let i = 0; i < n; i++) { const o = i * 16 + 3; bits[o] = ((bits[o] & ~0x3fff) | i) >>> 0; }
      tagged = n;
    },
    invalidate() { for (const s of slots) s.on = false; },
    prepare(camera, lights, camRoom, dt, snap) {
      tick++;
      const n = lights.count, L = lights.data;
      active = api.enabled && tagged > 0 && tagged === n;
      api.active = 0;
      if (!active) { for (const s of slots) { s.on = false; s.fade = 0; } return false; }
      const remote = camera.position[2] < -5000;
      const cam = (remote && ctx.services.get('requirement')?.viewFocus) || camera.position, fwd = camera.forward;
      const ce = camRoom ? rooms.get(camRoom) : null, cz = ce ? ce.zone : -1;
      cands.length = 0;
      const maxS = r.settings.shadows && api.shadows && !remote ? Math.min(api.count, MAX_LSH) : 0;
      for (let i = 0; i < n; i++) {
        const o = i * 16, q = (LIGHT_BASE + i) * 4, id = D[q];
        let fl = 0, sh = 0;
        const rad = L[o + 3], size = L[o + 7], w = L[o + 11], grp = L[o + 13];
        const dx = L[o] - cam[0], dy = L[o + 1] - cam[1], dz = L[o + 2] - cam[2], dc = Math.sqrt(dx * dx + dy * dy + dz * dz);
        if (dc - rad < 80) {
          const e = id ? rooms.get(id) : null, src = e && (e.link || e);
          // ungrouped lights have no zone mask of their own in custom shaders
          if (!grp && rad < 60 && (!e || usable(src))) fl |= 1;
          if (e && usable(src) && rad <= 24 && size <= 4 && !src.open) {
            const cr = L[o + 4], cg = L[o + 5], cb = L[o + 6];
            const warm = cr > cb * 1.6;
            const spot = w > -1.5;
            sh = api.shape * (src.sky ? api.hallShape : 1) * (spot ? 0.5 : 1);
            fl |= 8;
            if (warm && !spot) fl |= 2;
            if (size >= 1.75 && !spot) fl |= 4;
            const I = cr * 0.3 + cg * 0.55 + cb * 0.15;
            if (maxS && w > -2.5 && size <= 2.6 && rad >= 3.5 && I > 1.2 && dc < 45 && !(src.sky && api.hallShadow <= 0) && !(ce && e.zone !== cz && Math.abs(e.y0 - ce.y0) > 2.5)) {
              const facing = (dx * fwd[0] + dy * fwd[1] + dz * fwd[2]) / Math.max(dc, 1);
              let score = I * Math.min(rad, 14) / (dc * dc * 0.35 + 40);
              if (e.zone !== cz) score *= 0.15;
              if (size >= 1.75) score *= 0.7;
              if (facing < -0.2 && dc > rad * 0.6) score *= 0.3;
              if (!warm) score *= 0.6;
              cands.push({ i, o, score, I, e: src, key: keyOf(L[o], L[o + 1], L[o + 2]) });
            }
          }
        }
        D[q + 1] = 0; D[q + 2] = sh; D[q + 3] = fl;
      }

      // ---- choose shadow casters ----
      const next = new Map();
      for (const c of cands) { c.age = (seen.get(c.key) || 0) + 1; next.set(c.key, c.age); }
      seen = next;
      for (const s of slots) {
        s.idx = -1;
        if (!s.on) continue;
        const c = cands.find((c) => c.key === s.key);
        if (c) { s.idx = c.i; c.slot = s; c.score *= 1.6; s.lost = 0; }
        else if (++s.lost > 20 || snap) s.on = false;
      }
      if (snap || tick % 8 === 0 || burst > 0) {
        cands.sort((a, b) => b.score - a.score);
        const want = [];
        for (const c of cands) {
          if (want.length >= maxS) break;
          if (c.age < 6 && !snap && !ctx.isCapture && !c.slot) continue;
          // one shadow per cluster of nearby lights
          if (want.some((w) => Math.hypot(L[w.o] - L[c.o], L[w.o + 1] - L[c.o + 1], L[w.o + 2] - L[c.o + 2]) < 1.5)) continue;
          want.push(c);
        }
        for (const s of slots) if (s.on) s.keep = want.some((c) => c.slot === s);
        for (const s of slots) if (s.on && !s.keep && (snap || s.fade <= 0)) { s.on = false; if (s.idx >= 0) { const c = cands.find((c) => c.slot === s); if (c) c.slot = null; } }
        for (const c of want) {
          if (c.slot) continue;
          const s = slots.find((s, k) => !s.on && k < maxS); if (!s) break;
          ensure();
          const o = c.o, size = L[o + 7], rad = L[o + 3];
          Object.assign(s, { on: true, keep: true, key: c.key, idx: c.i, pos: [L[o], L[o + 1], L[o + 2]], fade: 0, lost: 0, ready: false, jobs: [], age: 0, last: 0, retry: 0, tries: 0, stale: false });
          s.far = Math.min(rad, 20) + 0.5;
          s.proj = faceProj(s.far);
          const low = L[o + 1] - c.e.y0 < 1.8;
          const fill = size >= 1.75;
          s.clear = clamp(0.3 + size * 0.55, 0.35, 1.3) * api.clear * (low ? 0.7 : 1);
          s.soft = clamp(0.05 + size * 0.2, 0.06, 0.5) * api.softness;
          s.k = api.strength * (c.e.sky ? api.hallShadow : 1) * (fill ? 0.7 : 1);
          s.faces = 63;
          s.todo = s.faces;
        }
      }
      if (snap) burst = 12; else if (burst > 0) burst--;

      // geometry streaming in around us invalidates cached maps
      const sc = r.scene;
      if (sc.changedNear) {
        // only changes inside a light's reach matter
        if (sceneSeq !== sc.changeSeq) { for (const s of slots) if (s.on && s.ready && sc.changedNear(sceneSeq, s.pos, s.far)) s.stale = true; sceneSeq = sc.changeSeq; }
      } else {
        const sk = `${sc.layoutVersion}|${sc.occluderEpoch || 0}|${sc.visEpoch || 0}`;
        if (sk !== sceneKey) { sceneKey = sk; for (const s of slots) if (s.on && s.ready) s.stale = true; }
      }

      for (const s of slots) {
        const b = (LSH_BASE + s.i * 3) * 4;
        if (!s.on) { D[b + 6] = 0; continue; }
        s.age++;
        let miss = false;
        for (const j of s.jobs) if (j.incomplete && s.tries < 40) { s.todo |= 1 << j.f; s.retry = ctx.isCapture ? 1 : 6; miss = true; }
        if (miss) s.tries++;
        s.jobs.length = 0;
        if (s.retry > 0) s.retry--;
        if (!s.todo && !s.ready) s.ready = true;
        // refresh a couple of times after assignment and occasionally afterwards (doors, movers)
        if (s.ready && !s.todo && ((s.stale && s.age - (s.last || 0) > (burst || ctx.isCapture ? 3 : 60)) || s.age === 120 || (s.age + s.i * 150) % (ctx.isCapture ? 900 : 1800) === 0)) { s.todo = s.faces; s.stale = false; s.last = s.age; }
        const target = s.ready && s.keep ? 1 : 0;
        s.fade = snap || (ctx.isCapture && target) ? target : saturate(s.fade + (target ? 1 : -1) * Math.max(dt, 1 / 120) * 2.5);
        if (s.idx >= 0 && s.fade > 0) { D[(LIGHT_BASE + s.idx) * 4 + 1] = s.i + 1; api.active++; }
        D[b] = s.pos[0]; D[b + 1] = s.pos[1]; D[b + 2] = s.pos[2]; D[b + 3] = s.far;
        D[b + 4] = s.proj.A; D[b + 5] = s.proj.B; D[b + 6] = s.k * s.fade; D[b + 7] = s.soft;
        D[b + 8] = s.clear; D[b + 9] = api.comp; D[b + 10] = s.fade; D[b + 11] = 0;
      }
      params.upload(LIGHT_BASE, n);
      params.upload(LSH_BASE, MAX_LSH * 3);
      return true;
    },
    update({ budget }) {
      if (!active || !tex) return [];
      const out = [];
      const lim = Math.min(budget, burst > 0 || ctx.isCapture ? 6 : 2);
      for (const pass of [0, 1]) for (const s of slots) {
        if (pass === 1 && !burst && !ctx.isCapture && (out.length || tick % 2)) return out; // background refreshes trickle in
        if (!s.on || !s.todo || s.retry > 0 || (pass === 0) === s.ready) continue;
        for (let f = 0; f < 6 && out.length < lim; f++) {
          if (!(s.todo & (1 << f))) continue;
          s.todo &= ~(1 << f);
          const j = { f, view: faceView(f, s.pos), proj: s.proj.m, position: s.pos, near: NEAR, target: layers[s.i * 6 + f], size: SIZE,
            clearance: s.clear, mask: L_INTERIOR | L_DEFAULT, force: L_INTERIOR, minRadius: 0.08, lodScale: 1.5, filter: skipDraw };
          s.jobs.push(j); out.push(j);
        }
        if (out.length >= lim) return out;
      }
      return out;
    },
  };
  r.setLocalShadowProvider(api);
  return api;
}
