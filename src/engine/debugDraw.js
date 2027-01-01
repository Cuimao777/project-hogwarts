// Immediate-mode and retained debug lines.
import { VIEW_BLOCK } from './uniforms.js';

const WGSL = VIEW_BLOCK.wgsl + /* wgsl */`
@group(0) @binding(0) var<uniform> view: ViewUniforms;
struct O { @builtin(position) p: vec4f, @location(0) c: vec4f };
// pulled slightly toward the eye (reversed Z) so edges lying on a surface stay visible
@vertex fn vs(@location(0) p: vec3f, @location(1) c: vec4f) -> O { var o: O; o.p = view.viewProj * vec4f(p, 1); o.p.z = min(o.p.z * 1.012, o.p.w); o.c = c; return o; }
@fragment fn fs(i: O) -> @location(0) vec4f { let k = select(1.5 / max(view.params.x, 1e-3), 1.0, view.info.y != 0u); return vec4f(i.c.rgb * k, i.c.a); }
`;

class LineList {
  constructor(max = 4096) { this._alloc(max); this.n = 0; }
  _alloc(max) { const b = new ArrayBuffer(max * 32); if (this.buf) new Uint8Array(b).set(new Uint8Array(this.buf)); this.buf = b; this.f = new Float32Array(b); this.u = new Uint32Array(b); this.max = max; }
  clear() { this.n = 0; this.dirty = true; return this; }
  line(a, b, c = [1, 1, 0, 1]) {
    if (this.n >= this.max) { if (this.max > 1 << 20) return this; this._alloc(this.max * 2); }
    const col = ((Math.min(255, c[0] * 255) | 0) | ((Math.min(255, c[1] * 255) | 0) << 8) | ((Math.min(255, c[2] * 255) | 0) << 16) | ((Math.min(255, (c[3] ?? 1) * 255) | 0) << 24)) >>> 0;
    const o = this.n++ * 8, f = this.f;
    f[o] = a[0]; f[o + 1] = a[1]; f[o + 2] = a[2]; this.u[o + 3] = col;
    f[o + 4] = b[0]; f[o + 5] = b[1]; f[o + 6] = b[2]; this.u[o + 7] = col;
    this.dirty = true; return this;
  }
  path(pts, c, closed = false) { for (let i = 0; i < pts.length - 1; i++) this.line(pts[i], pts[i + 1], c); if (closed && pts.length > 2) this.line(pts[pts.length - 1], pts[0], c); return this; }
  box(min, max, c) {
    const [x0, y0, z0] = min, [x1, y1, z1] = max;
    const p = [[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]];
    for (let i = 0; i < 4; i++) { this.line(p[i], p[(i + 1) % 4], c); this.line(p[i + 4], p[4 + ((i + 1) % 4)], c); this.line(p[i], p[i + 4], c); }
    return this;
  }
  /** Oriented box: center, half extents, yaw. */
  obb(ctr, h, yaw, c) {
    const cs = Math.cos(yaw), sn = Math.sin(yaw);
    const P = (x, y, z) => [ctr[0] + x * cs + z * sn, ctr[1] + y, ctr[2] - x * sn + z * cs];
    const p = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
    for (let i = 0; i < 4; i++) {
      const a = p[i], b = p[(i + 1) % 4];
      const A0 = P(a[0] * h[0], -h[1], a[1] * h[2]), B0 = P(b[0] * h[0], -h[1], b[1] * h[2]), A1 = P(a[0] * h[0], h[1], a[1] * h[2]), B1 = P(b[0] * h[0], h[1], b[1] * h[2]);
      this.line(A0, B0, c); this.line(A1, B1, c); this.line(A0, A1, c);
    }
    return this;
  }
  circle(ctr, r, c, seg = 32, axis = 'y') {
    const P = (a) => { const u = Math.cos(a) * r, v = Math.sin(a) * r; return axis === 'y' ? [ctr[0] + u, ctr[1], ctr[2] + v] : axis === 'x' ? [ctr[0], ctr[1] + u, ctr[2] + v] : [ctr[0] + u, ctr[1] + v, ctr[2]]; };
    for (let i = 0; i < seg; i++) this.line(P((i / seg) * 6.2832), P(((i + 1) / seg) * 6.2832), c);
    return this;
  }
  sphere(ctr, r, c) { this.circle(ctr, r, c, 24, 'x'); this.circle(ctr, r, c, 24, 'y'); return this.circle(ctr, r, c, 24, 'z'); }
  cross(p, s = 0.5, c) { this.line([p[0] - s, p[1], p[2]], [p[0] + s, p[1], p[2]], c); this.line([p[0], p[1] - s, p[2]], [p[0], p[1] + s, p[2]], c); return this.line([p[0], p[1], p[2] - s], [p[0], p[1], p[2] + s], c); }
  arrow(a, b, c) { this.line(a, b, c); return this.cross(b, 0.15, c); }
}

export class DebugDraw extends LineList {
  constructor(gpu) { super(); this.gpu = gpu; this.layers = new Map(); this.overlay = false; this.enabled = true; }
  async init() {
    const { module } = this.gpu.shader(WGSL, 'debugLines');
    this.bgl = this.gpu.device.createBindGroupLayout({ entries: [{ binding: 0, visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT, buffer: {} }] });
    const layout = this.gpu.device.createPipelineLayout({ bindGroupLayouts: [this.bgl] });
    const mk = (cmp) => this.gpu.renderPipeline({
      label: 'debugLines', layout,
      vertex: { module, entryPoint: 'vs', buffers: [{ arrayStride: 16, attributes: [{ shaderLocation: 0, offset: 0, format: 'float32x3' }, { shaderLocation: 1, offset: 12, format: 'unorm8x4' }] }] },
      fragment: { module, entryPoint: 'fs', targets: [{ format: 'rgba16float', blend: { color: { srcFactor: 'src-alpha', dstFactor: 'one-minus-src-alpha' }, alpha: { srcFactor: 'one', dstFactor: 'one' } } }] },
      primitive: { topology: 'line-list' },
      depthStencil: { format: 'depth32float', depthWriteEnabled: false, depthCompare: cmp },
    });
    [this.pipe, this.pipeTop] = await Promise.all([mk('greater-equal'), mk('always')]);
  }
  /** Retained layer. build(list) is called when enabled or invalidated. */
  /** `follow`: rebuild once the camera has moved this many metres. */
  layer(name, build, { enabled = false, onTop = false, dynamic = false, follow = 0 } = {}) {
    let L = this.layers.get(name);
    if (!L) { L = new LineList(1024); L.name = name; this.layers.set(name, L); L.invalidate = () => { L.stale = true; }; }
    Object.assign(L, { build, enabled, onTop, dynamic, follow, stale: true });
    return L;
  }
  toggle(name, on) { const L = this.layers.get(name); if (!L) return false; L.enabled = on ?? !L.enabled; if (L.enabled) L.stale = true; return L.enabled; }
  list() { return [...this.layers.values()].map((l) => ({ name: l.name, enabled: l.enabled })); }
  _upload(L) {
    if (!L.n) return;
    if (!L.gbuf || L.gbuf.size < L.buf.byteLength) { L.gbuf?.destroy(); L.gbuf = this.gpu.createBuffer({ label: 'lines', size: L.buf.byteLength, usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST, tag: 'engine' }); L.dirty = true; }
    if (L.dirty) { this.gpu.device.queue.writeBuffer(L.gbuf, 0, L.buf, 0, L.n * 32); L.dirty = false; }
  }
  render(enc, view) {
    const lists = [];
    if (this.enabled) {
      if (this.n) lists.push(this);
      for (const L of this.layers.values()) {
        if (!L.enabled) continue;
        if (L.follow && view.position) { const p = view.position, a = L.at; if (!a || L.stale || Math.hypot(p[0] - a[0], p[1] - a[1], p[2] - a[2]) > L.follow) { L.at = [p[0], p[1], p[2]]; L.stale = true; } }
        if ((L.stale || L.dynamic) && L.build) { L.clear(); try { L.build(L); } catch (e) { console.error(e); L.enabled = false; } L.stale = false; }
        if (L.n) lists.push(L);
      }
    }
    if (lists.length && this.pipe) {
      for (const L of lists) this._upload(L);
      view._dbgBG ||= this.gpu.bindGroup(this.bgl, [view.ubo]);
      const pass = this.gpu.beginRenderPass(enc, 'debugLines', { colorAttachments: [{ view: view.colorView, loadOp: 'load', storeOp: 'store' }], depthStencilAttachment: { view: view.depthView, depthReadOnly: true } });
      pass.setBindGroup(0, view._dbgBG);
      for (const L of lists) { pass.setPipeline(L.onTop || this.overlay ? this.pipeTop : this.pipe); pass.setVertexBuffer(0, L.gbuf); pass.draw(L.n * 2); this.gpu.countDraw(0); }
      pass.end();
    }
    this.n = 0;
  }
}
