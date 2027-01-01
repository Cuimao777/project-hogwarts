// The guardian: an original silver heron of the lochs, built and animated procedurally every frame.
import { COMMON } from './fxshaders.js';
import { ST, SP, SW, VO, DI } from './fx.js';
import { Trail, helix } from './kit.js';
import { R, rand, rng, v3, clamp, saturate, lerp, smoothstep, easeOut, easeInOut, easeOutBack, damp, basis, flat, randDir, randInSphere, catmullRom, TAU, PAL, wob, env } from './util.js';

const MAXV = 20000, MAXI = 80000, VS = 12;
const SILVER = [0.70, 0.83, 1.0], CORE = [0.93, 0.97, 1.0], DEEP = [0.42, 0.60, 0.95];

const SHADER = /* wgsl */`
struct PtU { a: vec4f, b: vec4f, c: vec4f, d: vec4f }; // a: center, reveal  b: fwd, dissolve  c: intensity, time, seed, scale  d: right, flap
@group(2) @binding(0) var<uniform> ptU: PtU;
struct PtI { @location(0) p: vec3f, @location(1) n: vec3f, @location(2) uv: vec2f, @location(3) at: vec4f };
struct PtO { @builtin(position) clip: vec4f, @location(0) wp: vec3f, @location(1) n: vec3f, @location(2) uv: vec2f, @location(3) at: vec4f, @location(4) lp: vec3f };

fn ptLocal(p: vec3f) -> vec3f {
  let r = (p - ptU.a.xyz) / ptU.c.w; let X = ptU.d.xyz; let Z = ptU.b.xyz; let Y = cross(Z, X);
  return vec3f(dot(r, X), dot(r, Y), dot(r, Z));
}
@vertex fn vsPt(i: PtI) -> PtO { var o: PtO; o.clip = view.viewProj * vec4f(i.p, 1.0); o.wp = i.p; o.n = i.n; o.uv = i.uv; o.at = i.at; o.lp = ptLocal(i.p); return o; }
@vertex fn vsPtGlow(i: PtI) -> PtO {
  var o: PtO; let p = i.p + i.n * 0.05 * ptU.c.w;
  o.clip = view.viewProj * vec4f(p, 1.0); o.wp = p; o.n = i.n; o.uv = i.uv; o.at = i.at; o.lp = ptLocal(i.p); return o;
}

// at.x kind: 0 body, 1 feather, 2 beak/leg, 3 covert, 4 plume, 5 wing web. at.y: order along the body 0 head .. 1 tail. at.z seed. at.w opacity
fn ptIsF(k: f32) -> f32 { return select(0.0, 1.0, (k > 0.5 && k < 1.5) || (k > 2.5 && k < 4.5)); }
fn ptMask(i: PtO) -> f32 {
  let n = tnoise3(i.lp * 0.9 + ptU.c.z).r * 0.7 + tnoise3(i.lp * 2.7).g * 0.3;
  let order = i.at.y * 0.75 + ptIsF(i.at.x) * i.uv.y * 0.25;
  let v = order * 0.65 + n * 0.55;
  let rev = ptU.a.w * 1.5 - 0.15 - v;          // >0 visible
  let dis = (1.0 - ptU.b.w) * 1.5 - 0.15 - (1.2 - v) ;
  return min(rev, dis);
}

@fragment fn fsPtDepth(i: PtO) {
  if (i.at.x > 3.5 && i.at.x < 4.5) { discard; }
  if (ptMask(i) < 0.0) { discard; }
}

// Long fibres of light streaming from head to tail through the whole creature.
fn ptFlow(lp: vec3f, t: f32) -> f32 {
  let q = vec3f(lp.x * 2.6, lp.y * 2.6, lp.z * 0.45 + t * 0.35);
  let w = tnoise3(q * 0.35 + 0.3).r;
  let f = tnoise3(q + vec3f(w * 0.25, w * 0.2, 0.0)).g;
  return smoothstep(0.45, 0.8, f);
}

fn ptShade(i: PtO, ff: bool) -> vec4f {
  let mask = ptMask(i);
  if (mask < 0.0) { discard; }
  let t = ptU.c.y; let k = i.at.x; let seed = i.at.z; let lp = i.lp;
  var N = normalize(i.n); let V = normalize(view.camPos.xyz - i.wp);
  let facing = dot(N, V);
  if (facing < 0.0) { N = -N; }
  let nv = saturate1(abs(facing));
  let rim = pow(1.0 - nv, 2.2);
  let edgeGlow = exp(-mask * 16.0);
  let silver = vec3f(0.66, 0.80, 1.0); let core = vec3f(0.96, 0.98, 1.0); let deep = vec3f(0.26, 0.42, 0.80);
  var e = 0.0; var a = 0.0; var hot = 0.0;
  let key = saturate1(dot(N, normalize(vec3f(0.3, 1.0, 0.2))) * 0.5 + 0.5);
  let flow = ptFlow(lp, t);
  // a slow pulse travelling outward from the heart
  let hr = length((lp - vec3f(0.0, 0.0, 0.1)) * vec3f(0.8, 1.2, 1.0));
  let heart = exp(-hr * hr * 5.0);
  let pulse = pow(0.5 + 0.5 * sin(hr * 4.0 - t * 2.6), 5.0);
  if (k < 0.5) {
    let q = vec2f(i.uv.x * 3.0, i.uv.y * 0.7 - t * 0.3);
    let n1 = tnoise(q).r;
    let fib = tnoise(vec2f(i.uv.x * 7.0 + n1 * 0.5, i.uv.y * 0.4 - t * 0.5)).g;
    let lines = pow(0.5 + 0.5 * sin(i.uv.x * TAU * 18.0 + n1 * 12.0 + i.uv.y * 5.0), 6.0) * smoothstep(0.35, 0.7, fib);
    // inner volume seen through the skin
    let X = ptU.d.xyz; let Z = ptU.b.xyz; let Y = cross(Z, X);
    let lv = vec3f(dot(V, X), dot(V, Y), dot(V, Z));
    let inner = tnoise3((lp - lv * 0.10) * vec3f(1.8, 1.8, 0.8) + vec3f(0, 0, t * 0.4)).r;
    let inner2 = tnoise3((lp - lv * 0.18) * vec3f(3.5, 3.5, 1.2) + vec3f(0.4, 0, t * 0.6)).g;
    let body = nv * nv;
    let rimS = pow(1.0 - nv, 3.5);
    e = 0.03 + 0.10 * key * key + rim * 0.3 + rimS * 1.0 + lines * 0.4 + (smoothstep(0.45, 0.8, inner) * 0.28 + smoothstep(0.55, 0.8, inner2) * 0.2) * body + heart * 0.25 * body + pulse * 0.08 + flow * 0.12;
    hot = rimS * 0.6 + heart * 0.5 + lines * 0.3 + inner * 0.2 * body;
    a = 0.3 + rim * 0.3 + body * 0.1;
  } else if (k > 4.5) { // web under the coverts
    let lead = exp(-i.uv.y * 7.0);
    e = 0.04 + 0.08 * key + lead * 0.6 + flow * 0.2 + rim * 0.15 + pulse * 0.08;
    hot = lead * 0.7; a = 0.35;
  } else if (k < 1.5 || k > 2.5) {
    let x = i.uv.x; let ax = abs(x); let y = i.uv.y;
    let rach = exp(-ax * ax * 500.0) * (1.0 - y * 0.8);
    let bq = y * 22.0 - ax * 5.0 + seed * 10.0;
    let barb = pow(0.5 + 0.5 * sin(bq * 3.0), 2.0);
    let fine = tnoise(vec2f(bq * 0.06 + seed, ax * 0.25 - t * 0.15)).r;
    let edge = smoothstep(0.6, 0.95, ax);
    let tip = smoothstep(0.4, 1.0, y);
    if (k > 3.5) { // plume: purely additive silk
      let soft = (1.0 - ax) * (1.0 - ax);
      e = (rach * 0.9 + soft * 0.5 * (0.4 + fine) + barb * 0.15 * soft) * (1.0 - y * 0.85) * (0.7 + pulse * 0.6 + flow * 0.4);
      hot = rach * 0.8; a = 0.0;
    } else {
      let cov = step(2.5, k);
      let vane = (1.0 - ax * 0.5) * (0.75 + 0.25 * step(0.0, x));
      let fl = (0.025 + 0.08 * key) * vane + barb * 0.11 * (0.3 + fine * 1.3) * (0.3 + y) + rach * 0.6 + edge * edge * (0.10 + 0.5 * tip) + tip * tip * (0.10 + 0.3 * fine) * (0.5 + 0.5 * barb);
      e = fl * mix(1.0, 0.6, cov) * (0.4 + 0.6 * smoothstep(0.0, 0.5, y)) + flow * 0.25 * (0.4 + tip) + pulse * 0.16 * (0.3 + barb) + rim * 0.10 + heart * 0.12;
      hot = rach * 0.6 + edge * tip * 0.8 + flow * 0.3 + pulse * 0.25;
      a = (0.32 + 0.18 * (1.0 - ax)) * (1.0 - tip * 0.5);
    }
  } else {
    e = 0.22 + rim * 0.8 + key * 0.3; hot = 0.5; a = 0.5;
  }
  e = e * i.at.w + edgeGlow * 2.2;
  var col = mix(deep, silver, saturate1(e * 1.7));
  col = mix(col, core, saturate1(hot));
  let I = ptU.c.x;
  let fog = mgFog(i.wp).a;
  let alpha = saturate1(a * i.at.w) * saturate1(I) * (0.6 + 0.5 * mgU.a.w);
  let gain = mgU.a.x / (1.0 + mgU.a.w * 1.1);
  return vec4f(mgHot(col * e * I) * gain * fog, alpha * fog);
}
@fragment fn fsPt(i: PtO, @builtin(front_facing) ff: bool) -> @location(0) vec4f {
  if (mgClipPlane(i.wp) || (i.at.x > 3.5 && i.at.x < 4.5)) { discard; }
  return ptShade(i, ff);
}
@fragment fn fsPtAdd(i: PtO, @builtin(front_facing) ff: bool) -> @location(0) vec4f {
  // faint x-ray of hidden layers + plumes
  if (mgClipPlane(i.wp)) { discard; }
  let plume = i.at.x > 3.5 && i.at.x < 4.5;
  if (!plume && i.at.x > 2.5) { discard; }
  let c = ptShade(i, ff);
  return vec4f(c.rgb * select(0.07, 0.9, plume), 0.0);
}
@fragment fn fsPtGlow(i: PtO) -> @location(0) vec4f {
  if (mgClipPlane(i.wp) || i.at.x > 0.5) { discard; }
  let mask = ptMask(i); if (mask < 0.0) { discard; }
  let V = normalize(view.camPos.xyz - i.wp);
  let nv = abs(dot(normalize(i.n), V));
  let g = nv * nv * nv * 0.16 * ptU.c.x * smoothstep(0.0, 0.2, mask);
  return vec4f(vec3f(0.55, 0.72, 1.0) * g * mgU.a.x * mgFog(i.wp).a, 0.0);
}
`;

// ---------------------------------------------------------------- dynamic mesh
class Geo {
  constructor() { this.v = new Float32Array(MAXV * VS); this.i = new Uint32Array(MAXI); this.nv = 0; this.ni = 0; this.M = null; }
  reset(o, x, y, z, s) { this.nv = 0; this.ni = 0; this.keep = this.built; this.o = o; this.X = x; this.Y = y; this.Z = z; this.s = s;
    const m = (this.m ||= new Float64Array(12)); for (let i = 0; i < 3; i++) { m[i * 4] = x[i]; m[i * 4 + 1] = y[i]; m[i * 4 + 2] = z[i]; m[i * 4 + 3] = o[i]; } }
  W(p) { const { o, X, Y, Z, s } = this; return [o[0] + (X[0] * p[0] + Y[0] * p[1] + Z[0] * p[2]) * s, o[1] + (X[1] * p[0] + Y[1] * p[1] + Z[1] * p[2]) * s, o[2] + (X[2] * p[0] + Y[2] * p[1] + Z[2] * p[2]) * s]; }
  Wi(x, y, z, out) { const { o, X, Y, Z, s } = this; out[0] = o[0] + (X[0] * x + Y[0] * y + Z[0] * z) * s; out[1] = o[1] + (X[1] * x + Y[1] * y + Z[1] * z) * s; out[2] = o[2] + (X[2] * x + Y[2] * y + Z[2] * z) * s; return out; }
  vert(px, py, pz, nx, ny, nz, u, v, k, ord, seed, al) {
    const d = this.v, m = this.m, s = this.s; if (this.nv >= MAXV) return MAXV - 1;
    const j = this.nv * VS;
    d[j] = m[3] + (m[0] * px + m[1] * py + m[2] * pz) * s; d[j + 1] = m[7] + (m[4] * px + m[5] * py + m[6] * pz) * s; d[j + 2] = m[11] + (m[8] * px + m[9] * py + m[10] * pz) * s;
    d[j + 3] = m[0] * nx + m[1] * ny + m[2] * nz; d[j + 4] = m[4] * nx + m[5] * ny + m[6] * nz; d[j + 5] = m[8] * nx + m[9] * ny + m[10] * nz;
    d[j + 6] = u; d[j + 7] = v; d[j + 8] = k; d[j + 9] = ord; d[j + 10] = seed; d[j + 11] = al;
    return this.nv++;
  }
  grid(base, nu, nv) {
    const I = this.i; if (this.ni + nu * nv * 6 > MAXI) return;
    if (this.keep) { this.ni += nu * nv * 6; return; } // topology never changes
    for (let a = 0; a < nv; a++) for (let b = 0; b < nu; b++) {
      const p = base + a * (nu + 1) + b, q = p + nu + 1;
      I[this.ni++] = p; I[this.ni++] = p + 1; I[this.ni++] = q + 1; I[this.ni++] = p; I[this.ni++] = q + 1; I[this.ni++] = q;
    }
  }
  /** Loft along points with elliptical radii [rx, ry]. */
  loft(pts, rad, seg, k, o0, o1, { up = [0, 1, 0], al = 1, vScale = 1, keel = 0 } = {}) {
    const base = this.nv, n = pts.length;
    for (let i = 0; i < n; i++) {
      const T = v3.norm(v3.sub(pts[Math.min(n - 1, i + 1)], pts[Math.max(0, i - 1)]));
      let S = v3.cross(up, T); if (v3.len(S) < 1e-4) S = [1, 0, 0]; S = v3.norm(S); const U = v3.cross(T, S);
      const [rx, ry] = rad[i], u = i / (n - 1), p = pts[i];
      const r0 = rad[Math.max(0, i - 1)], r1 = rad[Math.min(n - 1, i + 1)];
      const dl = v3.dist(pts[Math.min(n - 1, i + 1)], pts[Math.max(0, i - 1)]) || 1, slope = ((r1[0] + r1[1]) - (r0[0] + r0[1])) * 0.5 / dl;
      const tab = ringTab(seg);
      for (let j = 0; j <= seg; j++) {
        const c = tab[j * 2], s = tab[j * 2 + 1];
        const ky = s < 0 ? 1 + keel * -s : 1;
        let nx = (S[0] * c) / Math.max(rx, 1e-3) + (U[0] * s) / Math.max(ry, 1e-3), ny = (S[1] * c) / Math.max(rx, 1e-3) + (U[1] * s) / Math.max(ry, 1e-3), nz = (S[2] * c) / Math.max(rx, 1e-3) + (U[2] * s) / Math.max(ry, 1e-3);
        const l = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1; nx = nx / l - T[0] * slope; ny = ny / l - T[1] * slope; nz = nz / l - T[2] * slope;
        this.vert(p[0] + S[0] * c * rx + U[0] * s * ry * ky, p[1] + S[1] * c * rx + U[1] * s * ry * ky, p[2] + S[2] * c * rx + U[2] * s * ry * ky, nx, ny, nz, j / seg, u * vScale, k, lerp(o0, o1, u), 0.5, al);
      }
    }
    this.grid(base, seg, n - 1);
  }
  /** Feather from root along dir, width across `side`, facing nrm. bend curves the tip along nrm; curl along side. */
  feather(root, dir, side, nrm, len, wid, { k = 1, ord = 0.5, seed = 0.5, bend = 0, curl = 0, asym = 0.6, n = 6, al = 1, shape = 0, twist = 0 } = {}) {
    const base = this.nv, prof = featherProf(shape, n);
    for (let i = 0; i <= n; i++) {
      const u = prof[i * 2], w = prof[i * 2 + 1] * wid;
      const b = bend * u * u * len, c = curl * u * u * len, L = len * u;
      const cx = root[0] + dir[0] * L + nrm[0] * b + side[0] * c, cy = root[1] + dir[1] * L + nrm[1] * b + side[1] * c, cz = root[2] + dir[2] * L + nrm[2] * b + side[2] * c;
      const tw = twist * u;
      for (let j = -1; j <= 1; j++) {
        const ww = j < 0 ? w * asym : w, cam = j === 0 ? w * 0.12 : -w * 0.05 + j * tw * ww;
        const sx = side[0] * ww * j + nrm[0] * cam, sy = side[1] * ww * j + nrm[1] * cam, sz = side[2] * ww * j + nrm[2] * cam;
        const sl = -2 * bend * u;
        this.vert(cx + sx, cy + sy, cz + sz, nrm[0] + side[0] * j * 0.35 + dir[0] * sl, nrm[1] + side[1] * j * 0.35 + dir[1] * sl, nrm[2] + side[2] * j * 0.35 + dir[2] * sl, j, u, k, ord, seed, al);
      }
    }
    this.grid(base, 2, n);
    return [root[0] + dir[0] * len + nrm[0] * bend * len + side[0] * curl * len, root[1] + dir[1] * len + nrm[1] * bend * len + side[1] * curl * len, root[2] + dir[2] * len + nrm[2] * bend * len + side[2] * curl * len];
  }
}

const TABS = {}, OFF = [0, 0, 0], PROFS = {};
function featherProf(shape, n) {
  const key = shape * 100 + n; if (PROFS[key]) return PROFS[key];
  const t = (PROFS[key] = new Float64Array((n + 1) * 2));
  for (let i = 0; i <= n; i++) {
    const u = shape === 3 ? i / n : 1 - (1 - i / n) ** 1.5;
    let w;
    const cap = (c) => (u < c ? 1 : Math.sqrt(Math.max(0, 1 - ((u - c) / (1 - c)) ** 2)));
    if (shape === 0) w = (0.6 + 0.4 * Math.min(1, u * 4)) * (u < 0.55 ? 1 : Math.max(0, 1 - ((u - 0.55) / 0.45) ** 1.8) ** 0.7); // flight feather
    else if (shape === 1) w = cap(0.68) * (0.6 + 0.4 * Math.min(1, u * 4)); // rounded
    else if (shape === 2) w = (0.6 + 0.4 * Math.min(1, u * 4)) * lerp(1, 0.6, smoothstep(0.45, 0.7, u)) * (u < 0.75 ? 1 : Math.max(0, 1 - ((u - 0.75) / 0.25) ** 1.6) ** 0.8); // emarginated primary
    else w = Math.sin(Math.PI * Math.min(1, u * 0.96 + 0.04)) ** 0.8; // plume
    if (i === n) w = 0.02;
    t[i * 2] = u; t[i * 2 + 1] = Math.max(0.02, w);
  }
  return t;
}
const ringTab = (seg) => { let t = TABS[seg]; if (!t) { t = TABS[seg] = []; for (let j = 0; j <= seg; j++) t.push(Math.cos((j / seg) * TAU), Math.sin((j / seg) * TAU)); } return t; };
const rotAround = (v, k, a) => { const c = Math.cos(a), s = Math.sin(a), d = v3.dot(k, v) * (1 - c), x = v3.cross(k, v); return [v[0] * c + x[0] * s + k[0] * d, v[1] * c + x[1] * s + k[1] * d, v[2] * c + x[2] * s + k[2] * d]; };
const spline = (ctrl, n) => {
  const out = [], N = ctrl.length - 1, D = ctrl[0].length;
  for (let i = 0; i <= n; i++) {
    const f = (i / n) * N, k = Math.min(Math.floor(f), N - 1), u = f - k, u2 = u * u, u3 = u2 * u;
    const a = ctrl[Math.max(0, k - 1)], b = ctrl[k], c = ctrl[k + 1], d = ctrl[Math.min(N, k + 2)];
    const w0 = 0.5 * (-u + 2 * u2 - u3), w1 = 0.5 * (2 - 5 * u2 + 3 * u3), w2 = 0.5 * (u + 4 * u2 - 3 * u3), w3 = 0.5 * (u3 - u2), o = [];
    for (let j = 0; j < D; j++) o.push(a[j] * w0 + b[j] * w1 + c[j] * w2 + d[j] * w3);
    out.push(o);
  }
  return out;
};
const SPINE_R = {};

// ---------------------------------------------------------------- renderer hook
class PatronusRenderer {
  constructor(M) {
    this.M = M; this.ctx = M.ctx; this.list = []; this.slots = [];
    const { gpu, device } = this.ctx;
    this.bgl = device.createBindGroupLayout({ entries: [{ binding: 0, visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT, buffer: { type: 'uniform' } }] });
    this.layout = this.ctx.renderer.createPipelineLayout(M.fx.bgl, this.bgl);
    for (let i = 0; i < 3; i++) {
      const u = new Float32Array(16), ub = gpu.createBuffer({ size: 64, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
      this.slots.push({ geo: new Geo(), u, ub, bg: gpu.bindGroup(this.bgl, [ub]), vb: gpu.createBuffer({ label: 'patronus.vb', size: MAXV * VS * 4, usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST }), ib: gpu.createBuffer({ label: 'patronus.ib', size: MAXI * 4, usage: GPUBufferUsage.INDEX | GPUBufferUsage.COPY_DST }), owner: null });
    }
  }
  async build() {
    const { gpu, renderer, formats, BLEND, id } = this.ctx;
    const { module, ok } = gpu.shader(renderer.libraryWGSL() + COMMON + SHADER, 'magic.patronus', id);
    if (!(await ok)) return;
    const buffers = [{ arrayStride: VS * 4, attributes: [{ shaderLocation: 0, offset: 0, format: 'float32x3' }, { shaderLocation: 1, offset: 12, format: 'float32x3' }, { shaderLocation: 2, offset: 24, format: 'float32x2' }, { shaderLocation: 3, offset: 32, format: 'float32x4' }] }];
    const mk = (label, vs, fs, cmp, write, color = true) => gpu.renderPipeline({ label, layout: this.layout, vertex: { module, entryPoint: vs, buffers },
      fragment: { module, entryPoint: fs, targets: color ? [{ format: formats.hdr, blend: BLEND.premult }] : [] },
      primitive: { topology: 'triangle-list', cullMode: 'none' }, depthStencil: { format: formats.depth, depthWriteEnabled: write, depthCompare: cmp } }, id);
    const [depth, main, add, glow] = await Promise.all([
      mk('pt.depth', 'vsPt', 'fsPtDepth', 'greater', true, false), mk('pt.main', 'vsPt', 'fsPt', 'greater-equal', false),
      mk('pt.add', 'vsPt', 'fsPtAdd', 'greater', false), mk('pt.glow', 'vsPtGlow', 'fsPtGlow', 'greater', false)]);
    this.p = { depth, main, add, glow };
  }
  rebuild() { this.build(); }
  active() { return !!this.p?.main && this.slots.some((s) => s.owner && s.geo.ni > 0); }
  upload(s) { const g = this.ctx.gpu; g.write(s.vb, s.geo.v, 0, s.geo.nv * VS * 4); if (!s.geo.built && s.geo.ni) { g.write(s.ib, s.geo.i, 0, s.geo.ni * 4); s.geo.built = true; } g.write(s.ub, s.u); }
  _each(pass, pipe) { pass.setPipeline(pipe); for (const s of this.slots) if (s.owner && s.geo.ni) { pass.setBindGroup(2, s.bg); pass.setVertexBuffer(0, s.vb); pass.setIndexBuffer(s.ib, 'uint32'); pass.drawIndexed(s.geo.ni); this.ctx.gpu.countDraw(s.geo.ni / 3); } }
  pre(c, bg) {
    if (c.view.kind !== 'main') return;
    const v = c.view;
    if (!this.dt || this.dw !== v.width || this.dh !== v.height) {
      this.dt?.destroy(); this.dw = v.width; this.dh = v.height;
      this.dt = this.ctx.gpu.createTexture({ label: 'patronus.depth', size: [v.width, v.height], format: this.ctx.formats.depth, usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_DST });
      this.dv = this.dt.createView();
    }
    c.encoder.copyTextureToTexture({ texture: v.depth }, { texture: this.dt }, [v.width, v.height]);
    let pass = this.ctx.gpu.beginRenderPass(c.encoder, 'magic.patronus', { colorAttachments: [], depthStencilAttachment: { view: this.dv, depthLoadOp: 'load', depthStoreOp: 'store' } });
    pass.setBindGroup(0, c.globalBG); pass.setBindGroup(1, bg); this._each(pass, this.p.depth); pass.end();
    pass = this.ctx.gpu.beginRenderPass(c.encoder, 'magic.patronus', { colorAttachments: [{ view: c.colorView, loadOp: 'load', storeOp: 'store' }], depthStencilAttachment: { view: this.dv, depthReadOnly: true } });
    pass.setBindGroup(0, c.globalBG); pass.setBindGroup(1, bg); this._each(pass, this.p.main); pass.end();
  }
  draw(pass, c) {
    this._each(pass, this.p.glow);
    this._each(pass, this.p.add);
    if (c.view.kind !== 'main') this._each(pass, this.p.main);
  }
}

export async function createPatronus(M) {
  const pr = new PatronusRenderer(M);
  if (M.ctx.defer && !M.ctx.isCapture) M.ctx.defer(() => pr.build()); else await pr.build();
  M.fx.extra.push(pr);
  return { spawn: (o) => spawnHeron(M, pr, o), renderer: pr };
}

// ---------------------------------------------------------------- the creature
const hash1 = (i) => { const x = Math.sin(i * 12.9898 + 4.1) * 43758.5453; return x - Math.floor(x); };

function buildHeron(G, A) {
  // A: {t, phase, flap (0 glide..1 full), fold, bank, look, pitchLag}
  const t = A.t, out = { tips: [[], []], crest: [], tail: [], spine: null, feet: [], edge: [[], []] };
  const ph = A.phase, F = A.flap;
  const bob = -Math.sin(ph - 0.5) * 0.045 * F;
  const B = (x, y, z) => [x, y + bob, z];

  // ---- neck & head: the heron's S, loosened in flight ----
  const sway = Math.sin(t * 1.1) * 0.025, nod = Math.sin(ph - 1.2) * 0.02 * F;
  const ext = A.neck ?? 0.6;
  const head = [A.look * 0.12 + sway, lerp(0.25, 0.2, ext) + nod + bob * 0.3, lerp(0.70, 0.86, ext)];
  const hx = (k) => head[0] * k;
  const neckCtrl = [B(0, 0.03, 0.28), B(hx(0.1), -0.005, 0.42), [hx(0.3), -0.005 + bob * 0.7, lerp(0.56, 0.57, ext)], [hx(0.55), 0.07 + bob * 0.5, lerp(0.60, 0.66, ext)], [hx(0.75), head[1] - 0.07, head[2] - lerp(0.15, 0.17, ext)], [hx(0.9), head[1] - 0.005, head[2] - 0.10], head];
  const hd = v3.norm([A.look * 0.5 + sway * 2, -0.16 + (A.headPitch || 0), 1]);
  const hS = v3.norm(v3.cross([0, 1, 0], hd)), hU = v3.cross(hd, hS);
  const H = (x, y, z) => [head[0] + hS[0] * x + hU[0] * y + hd[0] * z, head[1] + hS[1] * x + hU[1] * y + hd[1] * z, head[2] + hS[2] * x + hU[2] * y + hd[2] * z];

  const ctrl = [H(0, -0.004, 0.09), H(0, 0.004, 0.055), H(0, 0.01, 0.005), H(0, 0.006, -0.05), ...neckCtrl.slice(0, 6).reverse(), B(0, 0.025, 0.14), B(0, 0.005, -0.04), B(0, 0.0, -0.22), B(0, 0.005, -0.38), B(0, 0.015, -0.5)];
  const rc = [[0.017, 0.022], [0.036, 0.043], [0.047, 0.054], [0.038, 0.044], [0.027, 0.032], [0.026, 0.031], [0.029, 0.035], [0.036, 0.044], [0.05, 0.062], [0.082, 0.105], [0.115, 0.14], [0.122, 0.142], [0.104, 0.112], [0.066, 0.062], [0.022, 0.016]];
  const NS = 48, sp = spline(ctrl, NS), sr = (SPINE_R.v ||= spline(rc, NS).map((r) => [Math.max(0.004, r[0]), Math.max(0.004, r[1])]));
  G.loft(sp, sr, 18, 0, 0.0, 0.7, { keel: 0.15, vScale: 2.0 });
  out.spine = sp; out.spineR = sr;
  G.loft([H(0, -0.002, 0.07), H(0, -0.004, 0.13), H(0, -0.008, 0.22), H(0, -0.014, 0.32)], [[0.018, 0.024], [0.014, 0.017], [0.008, 0.009], [0.001, 0.001]], 8, 2, 0, 0);
  out.eyes = [H(0.037, 0.016, 0.04), H(-0.037, 0.016, 0.04)]; out.beak = H(0, -0.014, 0.32); out.head = head;

  // crest plumes
  for (let i = 0; i < 6; i++) {
    const s = (i - 2.5) / 2.5, len = 0.38 + (1 - Math.abs(s)) * 0.42 + hash1(i) * 0.08;
    const pts = [];
    for (let j = 0; j <= 14; j++) {
      const u = j / 14, w = Math.sin(t * 4.2 - u * 5 + i * 1.3) * 0.04 * u * u;
      pts.push(H(s * (0.012 + u * 0.09) + w * 0.7, 0.042 + Math.sin(Math.min(1, u * 1.3) * 2.4) * (0.06 + 0.03 * (1 - Math.abs(s))) - u * u * 0.08 + w, -0.02 - u * len));
    }
    ribbon(G, pts, hS, 0.014, 0.1, i * 0.21, 0);
    out.crest.push(pts);
  }
  // breast hackles hanging from the base of the neck
  for (let i = 0; i < 11; i++) {
    const s = (i / 10 - 0.5) * 2, c = sp[29], root = v3.add(c, [s * 0.045, -0.04 + Math.abs(s) * 0.02, 0.03]);
    const len = 0.22 + 0.16 * hash1(i + 3) * (1 - Math.abs(s) * 0.5), pts = [];
    for (let j = 0; j <= 6; j++) { const u = j / 6; pts.push([root[0] + s * 0.06 * u, root[1] - Math.sin(u * 1.8) * 0.13 * (1 - Math.abs(s) * 0.4) + Math.sin(t * 5 + i - u * 3) * 0.012 * u, root[2] + 0.03 * Math.sin(u * 3) - u * len]); }
    ribbon(G, pts, [1, 0, 0], 0.018, 0.4, i * 0.17, 0);
  }

  // ---- wings ----
  // A continuous leading edge integrated outward; feathers hang from it on a shared, smoothly varying frame.
  const upstroke = smoothstep(-0.2, 0.9, Math.cos(ph));
  const flex = saturate(upstroke * F * 0.55 + A.fold);
  const load = -Math.cos(ph - 0.3) * F;
  const wave = (x) => Math.sin(x) + 0.18 * Math.sin(2 * x + 0.4);
  const breathe = Math.sin(t * 1.1) * 0.03;
  const elev = (s) => {
    const glide = lerp(0.42, -0.30, smoothstep(0.0, 1.0, s)) + 0.10 * Math.sin(s * 3.1) + breathe;
    const amp = 0.48 + 0.36 * s, fl = 0.22 + wave(ph - s * 1.4) * amp - 0.08 * s;
    return lerp(glide, fl, F) + A.fold * 0.6;
  };
  const sweepA = (s) => {
    // forward toward the wrist, then swept back along the hand
    const g = lerp(0.10, 0.32, smoothstep(0, 0.35, s)) * (1 - smoothstep(0.45, 0.75, s)) - 0.55 * smoothstep(0.5, 1.0, s);
    return g + flex * lerp(0.35, -0.9, smoothstep(0.35, 0.8, s));
  };
  const SPAN = 1.22, NW = 24;
  for (let w = 0; w < 2; w++) {
    const sg = w === 0 ? 1 : -1;
    const LE = [], TT = [], NN = [], CC = [];
    let p = B(sg * 0.07, 0.075, 0.15);
    for (let i = 0; i <= NW; i++) {
      const s = i / NW, th = elev(s), ps = sweepA(s);
      const d = [sg * Math.cos(th) * Math.cos(ps), Math.sin(th), Math.sin(ps) * Math.cos(th)];
      if (i) p = v3.mad(p, d, SPAN / NW);
      let n = v3.norm([-sg * Math.sin(th), Math.cos(th), 0]);
      // pitch of the aerofoil: leading edge up on the upstroke
      const tw = 0.08 + 0.22 * Math.cos(ph - s * 1.2) * F * (0.3 + s);
      n = v3.norm([n[0], n[1] * Math.cos(tw), -Math.sin(tw)]);
      n = v3.norm(v3.mad(n, d, -v3.dot(n, d)));
      LE.push(p); TT.push(d); NN.push(n);
      // chord direction: straight back near the body, fanning out along the hand
      const back = v3.norm(v3.mad([0, 0, -1], n, n[2]));
      const outw = v3.norm(v3.cross(back, n)); const o2 = v3.dot(outw, d) < 0 ? v3.scale(outw, -1) : outw;
      const fan = (0.05 + 0.25 * s + 0.95 * smoothstep(0.55, 1.05, s)) * (1 - flex * 0.45);
      CC.push(v3.norm(v3.add(v3.scale(back, Math.cos(fan)), v3.scale(o2, Math.sin(fan)))));
    }
    const at = (s) => {
      const f = clamp(s, 0, 1) * NW, i = Math.min(NW - 1, Math.floor(f)), u = f - i;
      return { p: v3.lerp(LE[i], LE[i + 1], u), d: v3.norm(v3.lerp(TT[i], TT[i + 1], u)), n: v3.norm(v3.lerp(NN[i], NN[i + 1], u)), c: v3.norm(v3.lerp(CC[i], CC[i + 1], u)) };
    };
    // chord length of the whole wing at s
    const chord = (s) => lerp(0.46, 0.66, smoothstep(0, 0.3, s)) + 0.24 * smoothstep(0.5, 0.85, s) - 0.2 * smoothstep(0.88, 1.0, s);
    const jit = (i) => hash1(i + w * 131);

    // arm
    const armP = [], armR = [];
    for (let i = 0; i <= NW; i += 2) { const s = i / NW, r = lerp(0.06, 0.006, s ** 0.7); armP.push(v3.mad(LE[i], CC[i], r * 1.1)); armR.push([r * 1.4, r * 0.6]); }
    armP.unshift(v3.add(armP[0], [-sg * 0.06, -0.01, 0])); armR.unshift([0.07, 0.04]);
    G.loft(armP, armR, 8, 0, 0.4, 0.75, { vScale: 1.5 });
    // web filling the inner wing so no gaps open between feathers
    {
      const base = G.nv, M = 4;
      for (let j = 0; j <= M; j++) for (let i = 0; i <= NW; i++) {
        const s = i / NW, v = j / M, L = chord(s) * lerp(0.62, 0.3, smoothstep(0.55, 1, s)) * v, cam = Math.sin(v * Math.PI) * 0.02 * (1 - s);
        const q = v3.mad(v3.mad(LE[i], CC[i], L), NN[i], cam);
        G.vert(q[0], q[1], q[2], NN[i][0], NN[i][1], NN[i][2], s, v, 5, 0.4 + s * 0.35, 0.5, 1);
      }
      G.grid(base, NW, M);
    }
    const place = (s, len, wid, o) => {
      const fr = at(s);
      let dir = fr.c;
      if (o.fan) { const ax = v3.dot(v3.cross(fr.c, fr.d), fr.n) < 0 ? v3.scale(fr.n, -1) : fr.n; dir = rotAround(dir, ax, o.fan); }
      if (o.droop) dir = v3.norm(v3.mad(dir, fr.n, o.droop));
      let side = v3.norm(v3.cross(fr.n, dir)); const nrm = v3.cross(dir, side);
      if (v3.dot(side, fr.d) > 0) side = v3.scale(side, -1); // -j (narrow vane) faces outward
      const root = v3.mad(v3.mad(fr.p, fr.n, o.lift || 0), fr.c, o.back || 0);
      return G.feather(root, dir, side, nrm, len, wid, o);
    };
    // primaries: broad, overlapping at the root, parting into fingers at the tip
    const NP = 11;
    for (let i = 0; i < NP; i++) {
      const f = i / (NP - 1), s = lerp(0.6, 1.0, f);
      const len = chord(s) * (0.97 + jit(i) * 0.06) - 0.04;
      const flut = Math.sin(t * 7 + i * 1.7 + w) * 0.012;
      const tip = place(s, len, lerp(0.085, 0.068, f), { k: 1, ord: 0.6 + f * 0.3, seed: jit(i), bend: 0.10 * load * (0.4 + f) + 0.05 * f * (1 - F) - 0.03 + flut, curl: 0.10 * f, asym: 0.55, shape: f > 0.35 ? 2 : 0, n: 10, lift: -0.004 - i * 0.0015, back: 0.04, twist: 0.35 * load + 0.15, fan: f * 0.12 });
      out.tips[w].push(tip);
    }
    const NSc = 17;
    for (let i = 0; i < NSc; i++) {
      const f = i / (NSc - 1), s = lerp(0.03, 0.6, f);
      const tip = place(s, chord(s) * (0.97 + jit(i + 20) * 0.05) - 0.05, 0.085, { k: 1, ord: 0.45 + f * 0.15, seed: jit(i + 20), bend: -0.07 + 0.06 * load + Math.sin(t * 6 + i) * 0.008, asym: 0.75, shape: 1, n: 7, lift: -0.004 + (NSc - i) * 0.0008, back: 0.05 });
      if (i % 3 === 1) out.tips[w].push(tip);
    }
    // covert rows above and below
    const rows = [[0.52, 20, 0.022, 0.07], [0.34, 20, 0.034, 0.062], [0.2, 18, 0.042, 0.055]];
    rows.forEach(([ln, cnt, lift, wid], r) => {
      for (let i = 0; i < cnt; i++) {
        const s = lerp(0.02, r === 2 ? 0.85 : 0.97, (i + (r % 2) * 0.5) / cnt);
        place(s, chord(s) * ln * (0.92 + jit(i + r * 30) * 0.14), wid * (1 - s * 0.25), { k: 3, ord: 0.45 + s * 0.3, seed: jit(i + r * 40), bend: -0.10, asym: 0.9, shape: 1, n: 4, lift: lift * (1 - s * 0.7), back: 0.0 });
      }
    });
    for (let r = 0; r < 2; r++) for (let i = 0; i < 16; i++) {
      const s = lerp(0.03, 0.95, (i + r * 0.5) / 16);
      place(s, chord(s) * (r ? 0.3 : 0.5) * (0.92 + jit(i + 90 + r * 20) * 0.14), 0.075, { k: 3, ord: 0.5 + s * 0.3, seed: jit(i + 90 + r * 20), bend: 0.08, asym: 0.9, shape: 1, n: 3, lift: -(0.02 + r * 0.012) * (1 - s * 0.7) });
    }
    // scapulars and long aigrette plumes over the back
    for (let i = 0; i < 6; i++) {
      const root = B(sg * (0.05 + i * 0.02), 0.135 - i * 0.012, 0.17 - i * 0.035);
      const dir = v3.norm(v3.add([sg * 0.22, -0.16, -1], v3.scale(TT[3], 0.2)));
      const side = v3.norm(v3.cross([0, 1, 0], dir));
      G.feather(root, dir, side, v3.cross(dir, side), 0.32 + i * 0.03, 0.05, { k: 3, ord: 0.5, seed: jit(i + 70), bend: -0.1, shape: 0, asym: 1, n: 5 });
    }
    for (let i = 0; i < 5; i++) {
      const len = 0.7 + hash1(i + 50) * 0.5, pts = [], r0 = B(sg * (0.03 + i * 0.018), 0.14 - i * 0.01, 0.08 - i * 0.05);
      for (let j = 0; j <= 10; j++) { const u = j / 10; pts.push([r0[0] + sg * u * (0.08 + i * 0.05) + Math.sin(t * 3 - u * 4 + i) * 0.03 * u, r0[1] + Math.sin(u * 2.5) * 0.06 - u * u * 0.1 + Math.sin(t * 3.6 - u * 5 + i * 2) * 0.03 * u - A.pitchLag * u * 0.5, r0[2] - u * len]); }
      ribbon(G, pts, [1, 0, 0], 0.02, 0.7, i * 0.31 + w * 0.1, 0);
    }
    out['wrist' + w] = LE[14]; out['elbow' + w] = LE[7]; out['hand' + w] = LE[NW];
    for (let i = 2; i <= NW; i += 2) out.edge[w].push(v3.mad(LE[i], NN[i], 0.01));
  }

  // ---- tail ----
  for (let i = 0; i < 12; i++) {
    const s = (i - 5.5) / 5.5, dir = v3.norm([s * 0.5, -0.05 + Math.sin(t * 3 + i) * 0.02 - A.pitchLag * 0.3, -1]);
    const side = v3.norm(v3.cross([0, 1, 0], dir));
    G.feather(B(s * 0.04, 0.012 + (1 - Math.abs(s)) * 0.014, -0.38), dir, side, v3.cross(dir, side), 0.36 - Math.abs(s) * 0.08, 0.05, { k: 1, ord: 0.75, seed: (i * 0.37) % 1, bend: -0.06, shape: 1, asym: 1, n: 5 });
  }
  // long ornamental streamers
  for (let i = 0; i < 4; i++) {
    const s = i < 2 ? (i ? 1 : -1) : (i === 2 ? 0.45 : -0.45), len = i < 2 ? 1.9 : 1.3, pts = [];
    for (let j = 0; j <= 22; j++) {
      const u = j / 22;
      pts.push(B(s * (0.03 + u * u * 0.4 + u * 0.08) + Math.sin(t * 2.4 - u * 4.5 + i * 2) * 0.12 * u - A.bank * u * u * 0.6, 0.03 - u * 0.1 + Math.sin(t * 3.0 - u * 5.5 + i) * 0.08 * u + Math.sin(u * 3) * 0.06 - A.pitchLag * u - Math.sin(ph - 2 - u * 3) * 0.05 * F * u, -0.36 - u * len));
    }
    ribbon(G, pts, [1, 0, 0], i < 2 ? 0.04 : 0.03, 0.85, i * 0.29, 1);
    out.tail.push(pts);
  }
  // ---- legs trailing ----
  for (const sg of [1, -1]) {
    const sw = Math.sin(t * 2 + sg) * 0.012 - bob * 0.5;
    const hip = B(sg * 0.05, -0.06, -0.2), knee = B(sg * 0.045, -0.11 + sw, -0.55), ank = B(sg * 0.03, -0.13 + sw * 1.6 - A.pitchLag * 0.4, -1.0);
    G.loft([hip, v3.lerp(hip, knee, 0.4), knee], [[0.04, 0.045], [0.024, 0.026], [0.011, 0.011]], 6, 0, 0.65, 0.8);
    G.loft([knee, v3.mad(knee, [0, 0, -1], 0.02), v3.lerp(knee, ank, 0.5), ank], [[0.012, 0.012], [0.01, 0.01], [0.007, 0.007], [0.007, 0.007]], 5, 2, 0.8, 0.95, { al: 0.8 });
    for (let k = -1; k <= 1; k++) G.loft([ank, v3.add(ank, [k * 0.02, -0.01, -0.08]), v3.add(ank, [k * 0.03, -0.025, -0.15 + Math.abs(k) * 0.03])], [[0.007, 0.007], [0.005, 0.005], [0.001, 0.001]], 4, 2, 0.95, 1, { al: 0.7 });
    out.feet.push(ank);
  }
  return out;
}

function ribbon(G, pts, sideHint, wid, ord, seed, eye = 1) {
  const base = G.nv, n = pts.length - 1;
  for (let i = 0; i <= n; i++) {
    const u = i / n, T = v3.norm(v3.sub(pts[Math.min(n, i + 1)], pts[Math.max(0, i - 1)]));
    let S = v3.norm(v3.mad(sideHint, T, -v3.dot(sideHint, T))); S = rotAround(S, T, 0.6 * Math.sin(u * 3 + seed * 9) + 0.4);
    const N = v3.cross(T, S), w = wid * (Math.sin(Math.PI * Math.min(1, 0.1 + u * 0.9)) ** 0.7) * (1 + eye * 0.7 * Math.exp(-(((u - 0.78) / 0.1) ** 2)));
    for (let j = -1; j <= 1; j++) G.vert(pts[i][0] + S[0] * w * j, pts[i][1] + S[1] * w * j, pts[i][2] + S[2] * w * j, N[0], N[1], N[2], j, u, 4, ord, seed, 1);
  }
  G.grid(base, 2, n);
}


// ---------------------------------------------------------------- behaviour
function spawnHeron(M, pr, o) {
  const { fx, world: W, ctx } = M;
  let slot = pr.slots.find((s) => !s.owner);
  if (!slot) { const old = pr.slots.map((s) => s.owner).sort((a, b) => b.t - a.t)[0]; old.kill(); slot = pr.slots.find((s) => !s.owner); }

  const origin = o.origin.slice(), dir = v3.norm(o.dir), home = (o.home || origin).slice();
  const room = W.room(origin);
  // measure free space
  const fd = flat(dir);
  let free = 40;
  const probe = (d, m = 40) => { const h = W.ray(origin, d, m); return h ? h.distance : m; };
  const ahead = probe(v3.norm([fd[0], 0.1, fd[2]]));
  const ceil = W.ceiling(origin, 30);
  let span = 0; for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; span += Math.min(20, probe([Math.cos(a), 0.05, Math.sin(a)], 20)); }
  free = span / 8;
  const indoor = !!room || ceil < 14;
  const dur = o.duration ?? 16;
  const g0 = W.surface(origin);
  let scale, loopR, speed0, center, loopL = 1, axis = fd, best_big = false;
  if (!indoor) {
    scale = o.scale ?? 1.25; loopR = 11; speed0 = 8.5;
    center = o.center ? o.center.slice() : v3.mad(origin, fd, Math.min(15, Math.max(1, ahead - loopR * 0.6)));
    center[1] = Math.max(W.surface(center, 5), g0) + 4.2;
  } else {
    // Indoors: look for the roomiest patch of air in front of the caster, a little above eye height.
    const head = Math.min(ceil, room ? Math.max(0.5, room.y + room.height - origin[1]) : ceil);
    const y = Math.max(g0 + 1.2, Math.min(origin[1] + clamp(head * 0.25, 0.2, 1.3), origin[1] + head - 1.0));
    const lift = (p) => W.clampTo(p, [p[0], y, p[2]], 0.5);
    const measure = (c) => { const d = []; for (let i = 0; i < 12; i++) { const an = (i / 12) * TAU, h = W.ray(c, [Math.cos(an), 0, Math.sin(an)], 16); d.push(h ? h.distance : 16); } return d; };
    const start = lift(origin), cands = [];
    if (o.center) cands.push(o.center.slice());
    else {
      for (const k of [0.3, 0.5, 0.7]) cands.push(W.clampTo(start, v3.mad(start, fd, clamp(ahead * k, 1.5, 6.5)), 0.8));
      if (room) { const rc = [room.center[0], start[1], room.center[1]]; if (v3.dist(rc, start) < 9 && v3.dot(flat(v3.sub(rc, start)), fd) > 0.3 && W.visible(start, rc)) cands.push(rc); }
    }
    let best = null;
    for (let c of cands) {
      let d = measure(c);
      if (!o.center) { // drift toward the middle of the free space
        for (let it = 0; it < 2; it++) { let ox = 0, oz = 0; for (let i = 0; i < 6; i++) { const an = (i / 12) * TAU, m = (d[i] - d[i + 6]) * 0.5; ox += Math.cos(an) * m; oz += Math.sin(an) * m; } c = W.clampTo(c, [c[0] + ox / 3, c[1], c[2] + oz / 3], 0.6); d = measure(c); }
        if (v3.dist(c, start) > 7) c = W.clampTo(start, v3.mad(start, v3.norm(v3.sub(c, start)), 7), 0.6), d = measure(c);
      }
      const sorted = d.slice().sort((p, q) => p - q), r = sorted[1];
      let li = 0; for (let i = 1; i < 6; i++) if (Math.min(d[i], d[i + 6]) > Math.min(d[li], d[li + 6])) li = i;
      const score = Math.min(r, 7) + Math.min(d[li], d[li + 6], 10) * 0.3 - Math.abs(v3.dist(c, start) - 5) * 0.2;
      if (!best || score > best.score) best = { c, r, long: Math.min(d[li], d[li + 6]), li, score };
    }
    center = best.c; best_big = best.r > 9;
    const up = Math.min(W.ceiling(center, 20), room ? Math.max(0.5, room.y + room.height - center[1]) : 20), down = center[1] - W.ground(center, 0.2);
    scale = o.scale ?? clamp(Math.min((best.r + 1) / 6.5, (up + down) / 5), 0.38, best.r > 9 ? 1.2 : 1.0);
    const margin = 1.5 * scale + 0.6;
    loopR = clamp(best.r - margin, 0.8, 4);
    // long halls and corridors get an elongated circuit
    loopL = clamp((best.long - margin) / loopR, 1, Math.max(1, Math.min(2.5, 5 / loopR)));
    axis = [Math.cos((best.li / 12) * TAU), 0, Math.sin((best.li / 12) * TAU)];
    if (up < 1.4 * scale + 0.4) center[1] = Math.max(center[1] - (1.4 * scale + 0.4 - up), center[1] - down + 1.0);
    speed0 = clamp(2.2 + loopR * loopL * 0.45 + loopR * 0.3, 2.6, 6.5);
  }
  if (o.speed > 0) speed0 = clamp(+o.speed, 1, 40);
  const side = [-axis[2], 0, axis[0]];
  const loopAt = (an, k = 1) => { const u = Math.cos(an) * loopR * loopL * k, v = Math.sin(an) * loopR * k; return [center[0] + axis[0] * u + side[0] * v, center[1], center[2] + axis[2] * u + side[2] * v]; };
  const loopAng = (p) => { const r = [p[0] - center[0], p[2] - center[2]]; return Math.atan2(r[0] * side[0] + r[1] * side[2], (r[0] * axis[0] + r[1] * axis[2]) / loopL); };

  // scripted flight: a function (t, state) => point, or a list of waypoints flown in order
  let path = typeof o.path === 'function' ? o.path : null;
  if (Array.isArray(o.path) && o.path.length) {
    const wp = o.path.map((p) => [p[0], p[1], p[2]]); let wi = 0;
    path = (t, s) => { while (wi < wp.length - 1 && v3.dist(wp[wi], s.pos) < Math.max(2, speed0 * 0.5)) wi++; if (wi === wp.length - 1 && v3.dist(wp[wi], s.pos) < 3) { center = wp[wi].slice(); path = null; } return wp[wi]; };
  }
  const turn = o.turn ?? (R() < 0.5 ? 1 : -1);
  const st = { pos: v3.mad(origin, dir, 0.6 * scale), vel: v3.scale(vdir(dir), speed0 * 1.3), phase: 1.2, flap: 1, bank: 0, fold: 1, ang: 0, mode: 'launch', avoid: [0, 0, 0], avoidT: 0, glideT: 2.5, gliding: false, look: 0, pitchLag: 0 };
  function vdir(d) { return v3.norm([d[0], clamp(d[1], -0.1, 0.5) + 0.15, d[2]]); }
  if (o.hold) { st.pos[0] = origin[0]; st.pos[1] = origin[1]; st.pos[2] = origin[2]; st.vel = v3.scale(dir, 5); }
  st.ang = Math.atan2(st.pos[2] - center[2], st.pos[0] - center[0]);

  const trails = [0, 1, 2, 3, 4, 5].map((i) => { const tr = new Trail(i < 2 ? 1.2 : 1.0, 0.14 * scale, 90); tr.drift = [0, 0.25, 0]; return tr; });
  const tsrc = [];
  const rr = rng(Math.floor(R() * 1e6));
  const fibres = [...Array(18)].map((_, i) => ({ a: rr() * TAU, u0: 0.15 + rr() * 0.5, len: 0.3 + rr() * 0.4, off: 1.03 + rr() * 0.25, sp: 0.5 + rr(), seed: rr() * 10, tw: (rr() - 0.5) * 1.6 }));
  const streamers = [...Array(2)].map(() => [...Array(17)].map(() => ({ len: 0.4 + rr() ** 1.5 * 1.6, seed: rr() * 10, w: 0.005 + rr() * 0.008, on: rr() < 0.6 })));
  let geo = null, emitAcc = 0;
  const A = { t: rr() * 10, phase: 0, flap: 1, fold: 1, bank: 0, look: 0, pitchLag: 0, neck: 1 };

  const mist = fx.swarm({ mode: SW.DRIFT, pos: st.pos, axis: [1.6 * scale, 0.8 * scale, 1.6 * scale], count: 160, kind: SP.MIX, color: SILVER, color2: CORE, mix: true, intensity: 2.2, size: 0.022 * Math.max(0.7, scale), p: [0.4, 0.4], life: 2.5, duration: dur, fadeIn: 1, fadeOut: 2 });

  const frame = () => {
    const Z = v3.norm(st.vel); let X = v3.cross([0, 1, 0], Z); X = v3.len(X) < 1e-3 ? [1, 0, 0] : v3.norm(X); let Y = v3.cross(Z, X);
    X = rotAround(X, Z, st.bank); Y = rotAround(Y, Z, st.bank);
    return [X, Y, Z];
  };

  const e = M.effects.add({ dur: dur + 2.5, tag: 'patronus', pos: st.pos, scale,
    update(dt, e) {
      const t = e.t; A.t += dt;
      const ending = t > dur - 2.5;
      // ---- steering ----
      let target;
      const curA = loopAng(st.pos);
      if (path) target = path(t, st);
      else if (t < (indoor ? 0.35 : 0.9)) target = indoor ? v3.lerp(origin, center, 0.8) : v3.add(v3.mad(origin, fd, 20), [0, 4, 0]);
      else if (t < (indoor ? 1.2 : 2.2)) {
        // head for the tangent point of the loop
        target = loopAt(loopAng(origin) + turn * (indoor ? 1.6 : 2.0)); target[1] = lerp(origin[1], center[1], 0.8) + 0.2;
      }
      else {
        const a = curA + turn * 0.75, breathe = indoor ? 0.88 + 0.12 * Math.sin(t * 0.45 + 1) : 1 + 0.25 * Math.sin(t * 0.45 + 1);
        // lemniscate-like variation so the loop never looks mechanical
        target = loopAt(a, breathe * (ending ? 0.7 : 1));
        target[1] = center[1] + Math.sin(t * 0.7) * (indoor ? 0.35 * scale : 1.6) + Math.sin(a * 2) * (indoor ? 0.15 : 0.8);
        if (ending) target[1] += indoor ? 0.3 : 6;
        if (!indoor && o.follow && !o.center && !o.path) { const h = o.follow(); if (h && v3.dist(h, home) < 200) { const c2 = v3.mad(h, fd, 10); center[0] = damp(center[0], c2[0], 0.3, dt); center[2] = damp(center[2], c2[2], 0.3, dt); } }
      }
      if (o.hold) { target = v3.add(st.pos, st.vel); }
      let want = v3.norm(v3.sub(target, st.pos));
      const sp = v3.len(st.vel) || 1, fwd = v3.scale(st.vel, 1 / sp);
      // obstacle avoidance
      st.avoidT -= dt;
      if (st.avoidT <= 0 && !o.hold) {
        st.avoidT = 0.12; st.avoid = [0, 0, 0];
        const look = Math.max(3, sp * 0.9) * Math.max(0.6, scale), [X, Y] = frame();
        const hC = W.ray(st.pos, fwd, look);
        for (const [dx, dy, wgt] of [[0.6, 0, 1], [-0.6, 0, 1], [0, 0.5, 0.8], [0, -0.5, 1], [0.25, 0.1, 1.2], [-0.25, 0.1, 1.2]]) {
          const d = v3.norm(v3.add(fwd, v3.add(v3.scale(X, dx), v3.scale(Y, dy)))), h = W.ray(st.pos, d, look * (Math.abs(dx) > 0.5 || dy ? 0.6 : 1));
          if (h) { const k = (1 - h.distance / look) * wgt; st.avoid = v3.add(st.avoid, v3.add(v3.scale(h.normal, k * 1.5), v3.scale(v3.sub(d, fwd), -k * 2))); }
        }
        if (indoor) { // keep a wing's breadth from walls and ceiling
          let near = 9;
          for (const d of [[1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [0, 1, 0]]) { const m = 1.3 * scale + 0.5, h = W.ray(st.pos, d, Math.max(m, 4)); if (h) { near = Math.min(near, h.distance); if (h.distance < m) st.avoid = v3.mad(st.avoid, d, -(1 - h.distance / m) * 1.6); } }
          st.clear = near;
        }
        if (hC) { const k = 1 - hC.distance / look; const sideV = v3.dot(hC.normal, X) >= 0 ? 1 : -1; st.avoid = v3.add(st.avoid, v3.add(v3.scale(X, sideV * (0.8 + k * 2)), v3.scale(hC.normal, 1 + k * 2))); if (Math.sign(sideV) && k > 0.3) st.avoid[1] += indoor ? 0 : 0.5; }
      }
      want = v3.norm(v3.add(want, st.avoid));
      const gy = W.surface(st.pos, 1.0), minY = gy + (indoor ? 0.9 : 1.8) * Math.max(scale, 0.6);
      if (st.pos[1] < minY && t > 0.8) want = v3.norm(v3.add(want, [0, (minY - st.pos[1]) * 1.5, 0]));
      want[1] = clamp(want[1], -0.45, ending && !indoor ? 0.8 : 0.55); want = v3.norm(want);

      // flap / glide rhythm
      st.glideT -= dt;
      if (st.glideT <= 0) { st.gliding = !st.gliding; st.glideT = st.gliding ? rand(1.4, 2.8) : rand(2.2, 3.6); }
      const climbing = want[1] > 0.18;
      const flapT = o.flap ?? ((st.gliding && !climbing && t > 2 && !ending) || (want[1] < -0.25) ? 0.08 : 1);
      st.flap = damp(st.flap, flapT, flapT > st.flap ? 4 : 2.2, dt);
      st.phase += dt * TAU * lerp(1.9, 1.25, saturate(scale - 0.3)) * (0.35 + 0.65 * st.flap) * (t < 1.5 ? 1.3 : 1);
      st.fold = 1 - easeOut(saturate(t / 0.9));

      const spd = speed0 * (t < 1.2 ? (indoor ? 1.05 : 1.25) : 1) * (0.9 + 0.15 * st.flap) * (v3.len(st.avoid) > 0.5 ? 0.75 : 1);
      const maxTurn = (indoor ? Math.max(2.6, (sp / loopR) * 1.8) : 1.5) * dt * (v3.len(st.avoid) > 0.3 ? 1.8 : 1);
      const cosA = clamp(v3.dot(fwd, want), -1, 1), ang = Math.acos(cosA);
      let nf = fwd;
      if (ang > 1e-4) { let ax = v3.cross(fwd, want); ax = v3.len(ax) < 1e-4 ? [0, 1, 0] : v3.norm(ax); nf = rotAround(fwd, ax, Math.min(ang, maxTurn)); }
      const yawRate = (fwd[2] * nf[0] - fwd[0] * nf[2]) / Math.max(dt, 1e-4); // >0 turning toward +X side (left turn when... ) 
      if (!o.hold) {
        st.bank = damp(st.bank, clamp(-yawRate * (indoor ? 0.4 : 0.5), indoor ? -0.6 : -0.8, indoor ? 0.6 : 0.8), 3, dt);
        st.look = damp(st.look, clamp(yawRate * 0.8, -1, 1), 3, dt);
        st.pitchLag = damp(st.pitchLag, (nf[1] - fwd[1]) / Math.max(dt, 1e-4) * 0.3, 2, dt);
        const ns = damp(sp, spd, 1.5, dt);
        st.vel = v3.scale(nf, ns);
        const step = v3.scale(st.vel, dt), L = v3.len(step);
        const hit = L > 0 && t > 0.3 ? W.ray(st.pos, nf, L + 0.4 * scale) : null;
        if (hit) { st.vel = v3.scale(v3.norm(v3.add(v3.mad(nf, hit.normal, -1.5 * v3.dot(nf, hit.normal)), indoor ? v3.scale(v3.norm(v3.sub(center, st.pos)), 0.8) : [0, 0.3, 0])), ns * 0.6); }
        else { st.pos[0] += step[0]; st.pos[1] += step[1]; st.pos[2] += step[2]; }
      } else if (o.bank !== undefined) st.bank = o.bank;

      Object.assign(A, { phase: st.phase, flap: st.flap, fold: st.fold * 0.9, bank: st.bank, look: st.look, pitchLag: clamp(st.pitchLag, -0.4, 0.4), neck: 0.55 + 0.3 * Math.sin(A.t * 0.5) });
      // beyond speaking distance the mesh is rebuilt at a lower rate
      const far = v3.dist(st.pos, ctx.camera.position) > 60;
      if (!far || (e.skip = !e.skip)) pose(e);
      const alive = t < dur - 0.6;
      const G = slot.geo;
      const src = [v3.lerp(geo.tips[0][9], geo.wrist0, 0.35), v3.lerp(geo.tips[1][9], geo.wrist1, 0.35), geo.tail[0][22], geo.tail[1][22], geo.tips[0][4], geo.tips[1][4]];
      trails.forEach((tr, i) => {
        // low-pass the source in body space: the wake keeps a hint of the wingbeat without tracing every stroke
        const q = src[i], m = (tsrc[i] ||= q.slice()), k = 1 - Math.exp(-1.6 * dt);
        for (let c = 0; c < 3; c++) m[c] += (q[c] - m[c]) * k;
        tr.push(alive && t > 0.25 && !o.hold ? G.W(v3.lerp(m, q, 0.22)) : null, dt);
      });
      // shed motes
      if (t < dur) {
        emitAcc += dt * (ending ? 160 : 55) * fx.density;
        while (emitAcc > 1) {
          emitAcc--;
          const pick = R(); let lp;
          if (pick < 0.6) { const w = geo.tips[R() < 0.5 ? 0 : 1]; lp = v3.lerp(w[Math.floor(R() * w.length)], [0, 0, 0], R() * 0.5); }
          else if (pick < 0.8) lp = geo.spine[Math.floor(R() * geo.spine.length)]; else { const tl = geo.tail[Math.floor(R() * 4)]; lp = tl[Math.floor(R() * tl.length)]; }
          fx.emit({ p: G.W(lp), v: v3.add(v3.scale(st.vel, rand(0.05, 0.3)), v3.add(v3.scale(randDir(), ending ? 0.9 : 0.3), [0, 0.15, 0])), life: rand(1.2, 3.2), size: rand(0.012, 0.03) * Math.max(0.7, scale), size1: 0.004, c: CORE, c1: DEEP, a: rand(1.5, 3.5), kind: R() < 0.08 ? SP.GLINT : SP.MOTE, drag: 1.2, turb: 0.8, twinkle: 0.5 });
          const q = fx.parts[fx.parts.length - 1]; if (q && q.kind === SP.GLINT) { q.s0 *= 3; q.s1 *= 3; }
        }
      }
      mist.pos[0] = st.pos[0]; mist.pos[1] = st.pos[1]; mist.pos[2] = st.pos[2];
      if (t > dur - 2.2 && !e.fading) {
        e.fading = true; M.audio?.('magic_chime', st.pos, 0.5);
        fx.swarm({ mode: SW.BURST, pos: st.pos, count: 500, kind: SP.MIX, color: CORE, color2: DEEP, intensity: 2.5, size: 0.025, p: [1.2 * scale, 0, 1, 1.0], speed: 1.6, drag: 1.2, gravity: -0.5, life: 3, stagger: 1.8, aux: v3.scale(st.vel, 0.3) });
      }
      // skim light over water
      if (!indoor && st.pos[1] - gy < 5 && W.waterDepth(st.pos[0], st.pos[2]) > 0 && (e.wt = (e.wt || 0) - dt) <= 0) { e.wt = 0.25; try { ctx.services.get('water')?.disturb?.({ position: [st.pos[0], gy, st.pos[2]], radius: 2.5, strength: 0.25 }); } catch {} }
      e.gy = gy;
      if (indoor) st.lk = damp(st.lk ?? 1, clamp(((st.clear ?? 4) / 4) ** 1.3, 0.3, 1), 3, dt);
    },
    draw(fx, e) {
      if (!geo) return;
      const t = e.t, G = slot.geo, I = intensity(t), s = scale;
      const dis = smoothstep(dur - 2.6, dur, t);
      // trails
      const ta = smoothstep(0.3, 1.2, t);
      trails.forEach((tr, i) => {
        const big = i < 2, fadeIn = 0.12;
        tr.draw(fx, ST.WISP, (big ? 0.16 : 0.12) * s, SILVER, (big ? 0.75 : 0.5) * ta, { c1: DEEP, seed: i * 1.7, grow: 3.5, fadePow: 1.6, fadeIn });
        if (big) tr.draw(fx, ST.SOFT, 0.2 * s, DEEP, 0.25 * ta, { grow: 3, fadePow: 2, fadeIn });
        const nk = big ? 3 : 1;
        for (let k = 0; k < nk; k++) tr.draw(fx, ST.FIL, (k ? 0.007 : 0.011) * s, k ? SILVER : CORE, (k ? 0.55 : big ? 0.8 : 0.5) * ta, { c1: DEEP, seed: k + i * 3, fadePow: 3 + k * 0.5, fadeIn, off: (u, tt) => { const a = tt * (2.2 + k * 0.9) + k * 2.1 + Math.sin(tt * 1.7 + k) * 2, r = (u * u * 0.8 + u * 0.15) * s * (0.5 + k * 0.4); OFF[0] = Math.cos(a) * r; OFF[1] = Math.sin(a * 1.3) * r + u * u * 0.25 * k * s; OFF[2] = Math.sin(a) * r; return OFF; } });
      });
      if (I <= 0.001) return;
      const vis = I * smoothstep(0.1, 0.8, t) * (1 - dis * 0.7);
      // fibres flowing over the body and peeling away behind
      const sp = geo.spine, sr = geo.spineR, n = sp.length - 1;
      for (const f of fibres) {
        fx.curve(14, ST.FIL, f.seed, SILVER, (u, q) => {
          const along = f.u0 + 0.08 + u * (f.len + 0.35), idx = Math.min(n, along * n), i0 = Math.min(n - 1, Math.floor(idx)), fr = idx - i0;
          const c0 = sp[i0], c1 = sp[i0 + 1], r = lerp(sr[i0][0], sr[i0 + 1][0], fr), r2 = lerp(sr[i0][1], sr[i0 + 1][1], fr);
          const over = Math.max(0, along - 1), a = f.a + u * f.tw + A.t * 0.3 * f.sp;
          const peel = f.off + u * u * 0.8 + Math.max(0, along - 0.75) * 2;
          const rad = Math.max(r, 0.03) * peel + over * 0.3, rad2 = Math.max(r2, 0.03) * peel + over * 0.3;
          const wv = Math.sin(A.t * 4 * f.sp - u * 6 + f.seed) * 0.03 * u;
          G.Wi(lerp(c0[0], c1[0], fr) + Math.cos(a) * rad + wv, lerp(c0[1], c1[1], fr) + Math.sin(a) * rad2 + wv, lerp(c0[2], c1[2], fr) - over * 1.6 - u * u * 0.25, q.p);
          const k = Math.sin(Math.PI * u); q.w = 0.006 * s * (0.5 + k); q.a = 0.55 * k * vis;
        });
      }
      // streamers off the flight feathers
      const back = v3.scale(G.Z, -1);
      for (let w = 0; w < 2; w++) {
        // light running along the leading edge
        const E2 = geo.edge[w];
        if (fx.strand(ST.FIL, w + 3)) E2.forEach((p, i) => { const u = i / (E2.length - 1); fx.ptv(G.W(p), 0.012 * s, CORE, 0.7 * Math.sin(Math.PI * u) * vis * (0.6 + 0.4 * Math.sin(u * 8 - A.t * 3))); });
      }
      for (let w = 0; w < 2; w++) geo.tips[w].forEach((tip, i) => {
        const S = streamers[w][i % 17]; if (!S.on) return;
        const p0 = G.W(tip), outward = v3.scale(G.X, w ? -1 : 1);
        const len = S.len * s * (i < 11 ? 1.2 : 0.7) * (1 + dis);
        // leave along the feather, then bend into the airstream
        const fd0 = v3.norm(v3.sub(p0, G.W(geo['wrist' + w])));
        fx.curve(12, i % 3 === 0 ? ST.WISP : ST.FIL, S.seed, i % 2 ? SILVER : CORE, (u, q) => {
          const wv = Math.sin(A.t * 4.5 - u * 5 + S.seed) * 0.09 * u * s + (Math.sin(st.phase - 1.5 - u * 2.5) * 0.12 * st.flap * u * s), wv2 = Math.cos(A.t * 3.3 - u * 4 + S.seed * 2) * 0.07 * u * s;
          const lead = (1 - Math.exp(-u * 2.5)) * 0.08 * len, L = len * u * (0.7 + 0.3 * u), o2 = -0.04 * len * u * u;
          const bx = p0[0] + fd0[0] * lead, by = p0[1] + fd0[1] * lead, bz = p0[2] + fd0[2] * lead;
          q.p[0] = bx + back[0] * L + G.Y[0] * wv + outward[0] * (o2 + wv2); q.p[1] = by + back[1] * L + G.Y[1] * wv + outward[1] * (o2 + wv2); q.p[2] = bz + back[2] * L + G.Y[2] * wv + outward[2] * (o2 + wv2);
          const wisp = i % 3 === 0; q.w = (wisp ? 0.08 * (0.5 + u * 1.5) : S.w * (1 - u * 0.8)) * s; q.a = (wisp ? 0.45 : 0.75) * (1 - u) ** 1.5 * vis * smoothstep(0, 0.1, u + 0.02);
        });
      });
      for (const c of [...geo.crest, ...geo.tail]) { if (fx.strand(ST.FIL, 1)) c.forEach((p, i) => { const u = i / (c.length - 1); fx.ptv(G.W(p), 0.007 * s * (1 - u * 0.7), CORE, 0.9 * (1 - u) * vis); }); }
      for (const ey of geo.eyes) fx.mote(G.W(ey), 0.022 * s, CORE, 5 * vis);
      // aura
      const c = st.pos;
      fx.halo(c, 4.5 * s, DEEP, (indoor && !best_big ? 0.16 : 0.26) * I * (1 - fx.day * 0.6), 0.8 * s);
      fx.halo(c, 1.4 * s, SILVER, 0.16 * I, 0.3 * s);
      fx.beam(G.W(geo.hand0), G.W(geo.hand1), 1.0 * s, DEEP, 0.2 * I * (1 - fx.day * 0.6), 0.35 * s, 1);
      fx.volume(VO.MIST, v3.mad(c, G.Z, -0.5 * s), 1.9 * s, SILVER, 0.10 * I * (1 - fx.day * 0.7), [1, 0.55, 1], [0.9, 0.55 / s, 0.6, 3.1], [G.Z[0] * 0.8, G.Z[1] * 0.8 - 0.1, G.Z[2] * 0.8, 0.05], [0, 0.5, 0, 0]);
      const fl = 0.92 + 0.08 * Math.sin(st.phase);
      // indoors the light is gentler and broader, and eases off near walls so the creature stays the brightest thing in view
      const LK = indoor ? (best_big ? 0.9 : 0.45) * (st.lk ?? 1) : 1, LS = indoor ? 1.8 : 1;
      fx.light(v3.mad(c, G.Y, 0.3 * s), [0.68, 0.8, 1.0], 30 * I * fl * LK * (0.45 + 0.55 * Math.min(1, s)), (best_big ? 30 : 22) * Math.max(0.6, s), 0.8 * s * LS);
      fx.light(G.W(geo.wrist0), [0.6, 0.75, 1.0], 8 * I * LK, 9 * s, 0.5 * LS);
      fx.light(G.W(geo.wrist1), [0.6, 0.75, 1.0], 8 * I * LK, 9 * s, 0.5 * LS);
      if (e.gy !== undefined && c[1] - e.gy < 9) fx.volume(VO.CAUSTIC, [c[0], e.gy, c[2]], 4 * s, SILVER, 0.35 * I * (1 - smoothstep(3, 9, c[1] - e.gy)), [0, 1, 0], [0, 0, 1.5, 2.0]);
    },
    end() { slot.owner = null; slot.geo.ni = 0; mist.stop(1.5); },
  });
  const intensity = (t) => smoothstep(0, 0.5, t) * (1 - smoothstep(dur - 1.2, dur, t)) * (1 + 1.5 * Math.exp(-t * 2.5));
  function pose(e) {
    const [X, Y, Z] = frame(), t = e.t;
    const grow = lerp(0.35, 1, easeOut(saturate(t / 1.1)));
    slot.geo.reset(st.pos, X, Y, Z, scale * grow);
    geo = buildHeron(slot.geo, A);
    const u = slot.u;
    u.set([st.pos[0], st.pos[1], st.pos[2], saturate(t / 1.3), Z[0], Z[1], Z[2], smoothstep(dur - 2.8, dur - 0.2, t), (o.intensity ?? 1.0) * 1.6 * Math.min(1.6, 0.4 + intensity(t) * 0.75) * (t < dur ? 1 : 0), A.t, 0.37, scale * grow, X[0], X[1], X[2], st.flap]);
    if (t >= dur) slot.geo.ni = 0;
    pr.upload(slot);
    e.forward = Z;
  }
  slot.owner = e; e.state = st; e.anim = A;
  e.dismiss = () => { if (e.t < dur - 2.8) { const shift = dur - 2.8 - e.t; e.t += shift; mist.stop(2.5); } };
  pose(e);
  return e;
}
