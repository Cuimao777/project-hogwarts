// Self-contained forward renderer that draws into the engine's frame.
import { m4, M, norm, sub, add, mul, cross, len, DEG, clamp } from './util.js';
import { VLAYOUT } from './geo.js';
import { FU, MAXL, NSH, LIGHTING } from './common.js';
import { PROP_VS, PROP_FS } from './propShader.js';
import { TAG } from './gpu.js';

const OBJ = 32, MAXO = 256, MAXB = 1024, SHS = 2048;

const AO = /* wgsl */`
struct U { proj: vec4f, a: vec4f, b: vec4f, view: mat4x4f }; // proj: p00 p11 near aspect ; a: w h radius frame ; b: strength
@group(0) @binding(0) var<uniform> U_: U;
@group(0) @binding(1) var dT: texture_depth_2d;
@group(0) @binding(2) var nT: texture_2d<f32>;
fn ign(p: vec2f) -> f32 { return fract(52.9829189 * fract(dot(p, vec2f(0.06711056, 0.00583715)))); }
fn vpos(uv: vec2f, d: f32) -> vec3f { let z = U_.proj.z / max(d, 1e-7); return vec3f((uv.x * 2.0 - 1.0) / U_.proj.x * z, (1.0 - uv.y * 2.0) / U_.proj.y * z, -z); }
fn dAt(uv: vec2f) -> f32 { let dim = vec2f(textureDimensions(dT)); return textureLoad(dT, vec2i(clamp(uv, vec2f(0.0), vec2f(0.9999)) * dim), 0); }
@fragment fn fs(i: FullscreenOut) -> @location(0) vec4f {
  let d = dAt(i.uv);
  if (d <= 0.0) { return vec4f(1.0, 1e4, 0.0, 1.0); }
  let P = vpos(i.uv, d); let z = -P.z;
  if (z > 60.0) { return vec4f(1.0, z, 0.0, 1.0); }
  let dim = vec2f(textureDimensions(nT));
  let nw = textureLoad(nT, vec2i(i.uv * dim), 0).xyz;
  let N = normalize((U_.view * vec4f(nw, 0.0)).xyz + vec3f(0.0, 0.0, 1e-5));
  let j = ign(i.pos.xy + U_.a.w * 5.588);
  var occ = 0.0;
  let n = 12;
  for (var k = 0; k < n; k++) {
    let fk = (f32(k) + j) / f32(n);
    // two scales: fine contact and broad
    let R = select(U_.a.z, U_.a.z * 0.22, (k & 1) == 0) * clamp(z * 0.6, 0.5, 2.0);
    let th = f32(k) * 2.39996 + j * 6.2832;
    let r = R * (0.15 + 0.85 * fk);
    let o = vec2f(cos(th), sin(th)) * r;
    let uv = i.uv + vec2f(o.x * U_.proj.x, -o.y * U_.proj.y) * 0.5 / z;
    let Q = vpos(uv, dAt(uv));
    let v = Q - P; let l2 = dot(v, v); let l = sqrt(l2) + 1e-5;
    let c = max(dot(N, v / l) - 0.12, 0.0);
    occ += c * (1.0 - smoothstep(R * 0.5, R * 1.6, l));
  }
  let ao = clamp(1.0 - occ / f32(n) * U_.b.x, 0.0, 1.0);
  return vec4f(ao, z, 0.0, 1.0);
}`;
const AOB = /* wgsl */`
@group(0) @binding(0) var t: texture_2d<f32>;
@fragment fn fs(i: FullscreenOut) -> @location(0) vec4f {
  let p = vec2i(i.pos.xy); let dim = vec2i(textureDimensions(t)) - 1;
  let c = textureLoad(t, p, 0);
  var s = 0.0; var w = 0.0;
  for (var y = -2; y <= 2; y++) { for (var x = -2; x <= 2; x++) {
    let q = textureLoad(t, clamp(p + vec2i(x, y), vec2i(0), dim), 0);
    let ww = exp(-abs(q.y - c.y) / (c.y * 0.03 + 0.002)) * (1.0 - 0.12 * f32(abs(x) + abs(y)));
    s += q.x * ww; w += ww; } }
  return vec4f(s / w, c.y, 0.0, 1.0);
}`;

export function persp(fovy, aspect, n, f) {
  const t = 1 / Math.tan(fovy / 2), m = new Float32Array(16);
  m[0] = t / aspect; m[5] = t; m[10] = f / (n - f); m[11] = -1; m[14] = (n * f) / (n - f); return m;
}

export class Stage {
  constructor(ctx, kit) {
    this.ctx = ctx; this.kit = kit;
    this.origin = [0, 0, 0]; this.yaw = 0;
    this.setFrame([0, 0, 0], 0);
    this.objects = []; this.programs = {}; this.extra = []; this.passes = [];
    this.objData = new Float32Array(MAXO * OBJ); this.boneData = new Float32Array(MAXB * 16); this.nBones = 0;
    this.lights = []; this.shadows = new Array(NSH).fill(null);
    this.F = new Float32Array(FU.count * 4);
    this.enabled = false; this.on = { reflect: true };
    this.aoStrength = 1; this.aoRadius = 0.35;
  }
  /** Stage frame: rotation about Y then translation. */
  setFrame(o, yaw) {
    this.origin = o.slice(); this.yaw = yaw; this.cy = Math.cos(yaw); this.sy = Math.sin(yaw);
    this.toWorldM = m4.compose(o, yaw);
  }
  toWorld(p) { const c = this.cy, s = this.sy, o = this.origin; return [o[0] + c * p[0] + s * p[2], o[1] + p[1], o[2] - s * p[0] + c * p[2]]; }
  toLocal(p) { const c = this.cy, s = this.sy, o = this.origin, x = p[0] - o[0], z = p[2] - o[2]; return [c * x - s * z, p[1] - o[1], s * x + c * z]; }
  dirW(d) { const c = this.cy, s = this.sy; return [c * d[0] + s * d[2], d[1], -s * d[0] + c * d[2]]; }
  dirL(d) { const c = this.cy, s = this.sy; return [c * d[0] - s * d[2], d[1], s * d[0] + c * d[2]]; }

  set(k, a = 0, b = 0, c = 0, d = 0) { const o = FU[k] * 4, F = this.F; F[o] = a; F[o + 1] = b; F[o + 2] = c; F[o + 3] = d; }
  set3(k, v, w = 0) { this.set(k, v[0], v[1], v[2], w); }
  get(k) { return this.F.subarray(FU[k] * 4, FU[k] * 4 + 4); }

  async init(tex) {
    const K = this.kit; this.tex = tex;
    this.L0 = K.layout(['u', 'ta', 'ta', 's', 's', 't3', 't', 't', 'b', 'b', 't', 't']);
    this.L1 = K.layout(['da', 'sc', 't']);
    this.PL = K.pl(this.L0, this.L1); this.PL0 = K.pl(this.L0);
    this.objBuf = K.buf('objs', this.objData.byteLength, GPUBufferUsage.STORAGE);
    this.boneBuf = K.buf('bones', this.boneData.byteLength, GPUBufferUsage.STORAGE);
    const mkView = (n) => { const buf = K.buf('frame.' + n, this.F.byteLength, GPUBufferUsage.UNIFORM); return { buf, data: new Float32Array(this.F.length), bg: null }; };
    this.views = { main: mkView('main'), refl: mkView('refl'), post: mkView('post') };
    this.shViews = Array.from({ length: NSH }, (_, i) => mkView('sh' + i));
    this.rebind();
    this.shTex = K.tex('shadow', SHS, SHS, { format: 'depth32float', layers: NSH, usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING });
    this.shArr = this.shTex.createView({ dimension: '2d-array' });
    this.shLayer = Array.from({ length: NSH }, (_, i) => this.shTex.createView({ dimension: '2d', baseArrayLayer: i, arrayLayerCount: 1 }));
    this.bgNoAO = K.bg(this.L1, [this.shArr, K.sCmp, this.ctx.renderer.dummy.white]);
    this.aoL = K.layout(['u', 'd', 't'], GPUShaderStage.FRAGMENT); this.aobL = K.layout(['t'], GPUShaderStage.FRAGMENT);
    this.aoU = K.ubo('ao', 28);
    [this.aoP, this.aobP] = await Promise.all([
      K.fs('ao', AO, K.pl(this.aoL), { format: 'rg16float' }), K.fs('aob', AOB, K.pl(this.aobL), { format: 'rg16float' }),
      this.program('prop', PROP_VS + LIGHTING + PROP_FS),
    ]);
  }
  rebind() {
    const K = this.kit, t = this.tex;
    for (const v of [...Object.values(this.views), ...this.shViews]) v.bg = K.bg(this.L0, [v.buf, t.A, t.B, K.sRepeat, K.sClamp, t.vol, t.atlas, t.city, this.objBuf, this.boneBuf, t.ink, t.ink2]);
  }

  /** Register a mesh program with entry points vs, fsPre, fs. */
  async program(name, code, o = {}) {
    const K = this.kit, mod = await K.mod(name, 'diagnostic(off, derivative_uniformity);\n' + code);
    const buffers = o.buffers || [VLAYOUT];
    const vertex = { module: mod, entryPoint: 'vs', buffers };
    const cull = o.cull || 'none';
    const [pre, main, sh] = await Promise.all([
      K.pipe({ label: name + '.pre', layout: this.PL0, vertex, fragment: { module: mod, entryPoint: 'fsPre', targets: [{ format: 'rgba16float' }] }, primitive: { cullMode: cull }, depthStencil: { format: 'depth32float', depthWriteEnabled: true, depthCompare: 'greater' } }),
      K.pipe({ label: name + '.main', layout: this.PL, vertex, fragment: { module: mod, entryPoint: 'fs', targets: [{ format: 'rgba16float' }] }, primitive: { cullMode: cull }, depthStencil: { format: 'depth32float', depthWriteEnabled: false, depthCompare: 'greater-equal' } }),
      o.noShadow ? null : K.pipe({ label: name + '.sh', layout: this.PL0, vertex, ...(o.shadowCut ? { fragment: { module: mod, entryPoint: 'fsCut', targets: [] } } : {}), primitive: { cullMode: 'none' }, depthStencil: { format: 'depth32float', depthWriteEnabled: true, depthCompare: 'less-equal', depthBias: 2, depthBiasSlopeScale: 2 } }),
    ]);
    return (this.programs[name] = { name, pre, main, sh, mod });
  }

  allocBones(n) { const b = this.nBones; this.nBones += n; for (let i = 0; i < n; i++) this.boneData.set(m4.create(), (b + i) * 16); return b; }
  setBone(i, m) { this.boneData.set(m, i * 16); }

  add(name, geo, o = {}) {
    const mesh = geo.vb ? geo : this.kit.mesh(name, geo);
    const ob = { name, mesh, i: this.objects.length, prog: o.prog || 'prop', m: o.m || m4.create(), visible: o.visible ?? true, bones: o.bones ?? -1, mode: o.mode || 0, grp: o.grp ?? 7, alpha: 1,
      b: [o.worldCells ? 1 : 0, 1, o.outK ?? -1, 0], c: [0, 0, 0, 0], d: [0, 0, 0, 0], cast: o.cast ?? true, reflect: o.reflect ?? true, shadowMask: o.shadowMask ?? 0xff };
    if (ob.i >= MAXO) throw new Error('too many objects');
    this.objects.push(ob); return ob;
  }

  // ---- lights ----
  /** {type:'point'|'spot'|'rect'|'dir', pos, col, I, range, size, dir, outer, inner (deg), hw, hh, shadow, spec, rain} */
  light(o) { const l = { type: 'point', pos: [0, 0, 0], col: [1, 1, 1], I: 1, range: 8, size: 0.05, dir: [0, -1, 0], outer: 50, inner: 25, hw: 0.3, hh: 0.2, shadow: -1, spec: 1, rain: false, on: true, ...o }; this.lights.push(l); return l; }
  spotShadow(i, pos, target, fov, n = 0.05, f = 8) { this.shadows[i] = { vp: m4.multiply(persp(fov * DEG, 1, n, f), m4.lookAt(pos, target, Math.abs(norm(sub(target, pos))[1]) > 0.98 ? [0, 0, 1] : [0, 1, 0])), on: true }; }
  orthoShadow(i, center, dir, r, depth = 10) {
    const d = norm(dir), eye = add(center, mul(d, -depth));
    this.shadows[i] = { vp: m4.multiply(m4.ortho(-r, r, -r, r, 0.1, depth * 2), m4.lookAt(eye, center, Math.abs(d[1]) > 0.98 ? [0, 0, 1] : [0, 1, 0])), on: true };
  }

  attach() {
    const r = this.ctx.renderer;
    const P = (name, stage, order, views, fn) => this.passes.push(r.addPass({ name: 'letter.' + name, stage, order, views, owner: TAG, enabled: false, execute: (c) => fn(c) }));
    P('shadow', 'afterShadows', 10, 'main', (c) => this.drawShadows(c));
    P('pre', 'afterPrepass', -200, ['main', 'reflection'], (c) => this.drawPre(c));
    P('main', 'afterOpaque', -200, ['main', 'reflection'], (c) => this.drawMain(c));
    this.off = r.onBeforeRender((c) => { if (this.enabled) this.prepare(c); });
  }
  enable(on) { this.enabled = on; for (const p of this.passes) p.enabled = on; }

  /** View matrix from stage space, computed in double precision. */
  viewLocal(view) {
    const V = view.view, c = this.cy, s = this.sy, o = this.origin;
    // W = T(o) * Ry ; out = V * W
    const W = [c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, o[0], o[1], o[2], 1];
    return mul64(V, W);
  }
  fillView(dst, view, kind, jitter = true) {
    const F = dst.data; F.set(this.F);
    const V = this.viewLocal(view), Pm = jitter ? view.projJ || view.proj : view.proj;
    const vp = mul64(Pm, V), ivp = inv64(vp);
    F.set(vp, 0); F.set(ivp, 16); F.set(V, 32);
    const cam = this.toLocal(view.position);
    F.set([cam[0], cam[1], cam[2], view.near], FU.cam * 4);
    F.set([view.width, view.height, 1 / view.width, 1 / view.height], FU.scr * 4);
    F[FU.misc * 4 + 1] = kind; F[FU.misc * 4 + 3] = 1 / Math.abs(Pm[5]);
    if (kind === 1) F.set([0, 1, 0, 0.02], FU.clip * 4); else F.set([0, 0, 0, 0], FU.clip * 4);
    dst.vp = vp; dst.V = V; dst.cam = cam;
    this.kit.gpu.write(dst.buf, F);
  }
  prepare({ mainView, views }) {
    const F = this.F;
    // lights
    let n = 0;
    const TY = { point: 0, spot: 1, rect: 2, dir: 3 };
    for (const l of this.lights) {
      if (!l.on || l.I <= 1e-5 || n >= MAXL) continue;
      const o = (FU.lights + n * 4) * 4, d = norm(l.dir);
      F.set([l.pos[0], l.pos[1], l.pos[2], l.range, l.col[0] * l.I, l.col[1] * l.I, l.col[2] * l.I, l.size, d[0], d[1], d[2], TY[l.type] + (l.rain ? 8 : 0) + (l.only === 'hero' ? 16 : l.only === 'set' ? 32 : 0),
        l.type === 'rect' ? l.hw : Math.cos(l.outer * DEG), l.type === 'rect' ? l.hh : Math.cos(l.inner * DEG), l.shadow, l.spec], o);
      n++;
    }
    F[FU.misc * 4] = n; F[FU.misc * 4 + 2] = this.aoStrength;
    F[FU.time * 4 + 3] = this.ctx.renderer.frameIndex % 64;
    F[FU.extra * 4] = 10;
    F.set(this.toWorldM, FU.toWorld * 4);
    for (let i = 0; i < NSH; i++) if (this.shadows[i]) F.set(this.shadows[i].vp, (FU.sh + i * 4) * 4);
    // objects
    for (const ob of this.objects) {
      const o = ob.i * OBJ, D = this.objData;
      D.set(ob.m, o); D[o + 16] = ob.bones; D[o + 17] = ob.mode; D[o + 18] = ob.grp; D[o + 19] = ob.alpha;
      D.set(ob.b, o + 20); D.set(ob.c, o + 24); D.set(ob.d, o + 28);
    }
    const g = this.kit.gpu;
    g.write(this.objBuf, this.objData, 0, Math.max(1, this.objects.length) * OBJ * 4);
    if (this.nBones) g.write(this.boneBuf, this.boneData, 0, this.nBones * 64);
    this.fillView(this.views.main, mainView, 0);
    this.fillView(this.views.post, mainView, 0, false);
    const rv = views.find((v) => v.kind === 'reflection');
    this.reflView = rv && this.on.reflect ? rv : null;
    if (this.reflView) this.fillView(this.views.refl, rv, 1);
    for (let i = 0; i < NSH; i++) {
      const s = this.shadows[i]; if (!s || !s.on) continue;
      const v = this.shViews[i]; v.data.set(F); v.data.set(s.vp, 0); v.data[FU.misc * 4 + 1] = 2; g.write(v.buf, v.data);
    }
    for (const e of this.extra) e.prepare?.();
  }
  drawList(p, kind, filter) {
    let cur = null;
    for (const ob of this.objects) {
      if (!ob.visible || !filter(ob)) continue;
      const pr = this.programs[ob.prog], pipe = pr[kind]; if (!pipe) continue;
      if (pipe !== cur) { p.setPipeline(pipe); cur = pipe; }
      p.setVertexBuffer(0, ob.mesh.vb); p.setIndexBuffer(ob.mesh.ib, 'uint32');
      p.drawIndexed(ob.mesh.n, 1, 0, 0, ob.i);
      this.kit.gpu.countDraw(ob.mesh.n / 3);
    }
  }
  drawShadows(c) {
    for (let i = 0; i < NSH; i++) {
      const s = this.shadows[i]; if (!s || !s.on) continue;
      if (s.cached && s.done) continue;
      const p = this.kit.gpu.beginRenderPass(c.encoder, 'letter.shadow', { colorAttachments: [], depthStencilAttachment: { view: this.shLayer[i], depthClearValue: 1, depthLoadOp: 'clear', depthStoreOp: 'store' } });
      p.setBindGroup(0, this.shViews[i].bg);
      this.drawList(p, 'sh', (o) => o.cast && (o.shadowMask & (1 << i)));
      p.end(); s.done = true;
    }
  }
  viewFor(c) { return c.view.kind === 'main' ? this.views.main : c.view === this.reflView ? this.views.refl : null; }
  drawPre(c) {
    const v = this.viewFor(c); if (!v) return;
    const refl = v !== this.views.main;
    const p = this.kit.gpu.beginRenderPass(c.encoder, 'letter.pre', { colorAttachments: [{ view: c.normalView, loadOp: 'load', storeOp: 'store' }], depthStencilAttachment: { view: c.depthView, depthLoadOp: 'load', depthStoreOp: 'store' } });
    p.setBindGroup(0, v.bg);
    this.drawList(p, 'pre', (o) => !refl || o.reflect);
    for (const e of this.extra) e.pre?.(p, refl);
    p.end();
    if (!refl) this.drawAO(c, v);
  }
  drawAO(c, v) {
    const K = this.kit, w = Math.max(1, c.width >> 1), h = Math.max(1, c.height >> 1);
    if (!this.ao || this.ao.ver !== c.view.version) {
      if (this.ao) { this.ao.a.destroy(); this.ao.b.destroy(); }
      const mk = () => K.gpu.createTexture({ label: 'letter.ao', size: [w, h], format: 'rg16float', usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING, tag: TAG });
      const a = mk(), b = mk();
      this.ao = { ver: c.view.version, a, b, av: a.createView(), bv: b.createView() };
      this.ao.g1 = K.bg(this.aoL, [this.aoU.buf, c.depthView, c.normalView]); this.ao.g2 = K.bg(this.aobL, [this.ao.av]);
      this.ao.g3 = K.bg(this.L1, [this.shArr, K.sCmp, this.ao.bv]);
    }
    const P = c.view.proj, U = this.aoU;
    U.set(0, P[0], P[5], c.view.near, c.width / c.height); U.set(1, w, h, this.aoRadius, this.ctx.renderer.frameIndex % 16); U.set(2, 2.6, 0, 0, 0);
    U.data.set(c.view.view, 12); U.up();
    K.draw(c.encoder, 'ao', this.ao.av, this.aoP, [this.ao.g1]);
    K.draw(c.encoder, 'ao', this.ao.bv, this.aobP, [this.ao.g2]);
  }
  drawMain(c) {
    const v = this.viewFor(c); if (!v) return;
    const refl = v !== this.views.main;
    const p = c.beginPass('letter.main', { depth: 'read' });
    p.setBindGroup(0, v.bg); p.setBindGroup(1, refl ? this.bgNoAO : this.ao.g3);
    this.drawList(p, 'main', (o) => !refl || o.reflect);
    for (const e of this.extra) e.main?.(p, refl);
    p.end();
  }
  destroy() { this.off?.(); for (const p of this.passes) p.remove(); this.passes = []; if (this.ao) { this.ao.a.destroy(); this.ao.b.destroy(); this.ao = null; } }
}

export function mul64(a, b) { const o = new Float64Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3]; return o; }
export function inv64(m) {
  // general inverse via Gauss-Jordan
  const a = []; for (let r = 0; r < 4; r++) a.push([m[r], m[4 + r], m[8 + r], m[12 + r], +(r === 0), +(r === 1), +(r === 2), +(r === 3)]);
  for (let i = 0; i < 4; i++) {
    let p = i; for (let r = i + 1; r < 4; r++) if (Math.abs(a[r][i]) > Math.abs(a[p][i])) p = r;
    [a[i], a[p]] = [a[p], a[i]];
    const d = a[i][i] || 1e-30; for (let k = 0; k < 8; k++) a[i][k] /= d;
    for (let r = 0; r < 4; r++) if (r !== i) { const f = a[r][i]; if (f) for (let k = 0; k < 8; k++) a[r][k] -= f * a[i][k]; }
  }
  const o = new Float64Array(16); for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) o[c * 4 + r] = a[r][4 + c]; return o;
}
