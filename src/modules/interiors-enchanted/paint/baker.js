import { SCULPT_WGSL, LIGHT_WGSL, PRIM_VEC4 } from './sculpt.js';
import { BRUSH_WGSL } from './brush.js';
import { BACKDROP_WGSL } from './backdrop.js';

// Figure-space windows [cx, cy, halfW, halfH]. One unit is roughly 10 cm; the origin is between the eyes.
export const HEAD_WIN = [0, 0.1, 2.6, 3.25];   // y -3.15 .. 3.35
export const BODY_WIN = [0, -4.4, 3.6, 4.5];   // y -8.9 .. 0.1

let pipesP = null;
export const compileTimes = {};
/** Start compiling the painter pipelines; safe to call early. */
export function warmBaker(gpu) {
  if (pipesP) return pipesP;
  const fmt = 'rgba8unorm', gf = 'rgba16float';
  const T = (k, p) => { const t = performance.now(); return p.then((r) => { compileTimes[k] = Math.round(performance.now() - t); return r; }); };
  const mod = async (code, label, targets) => { const { module, ok } = gpu.shader(code, label); if (!(await ok)) return null; return gpu.renderPipeline({ label, layout: 'auto', vertex: { module, entryPoint: 'vs' }, fragment: { module, entryPoint: 'fs', targets: targets.map((format) => ({ format })) }, primitive: { topology: 'triangle-list' } }); };
  pipesP = Promise.all([
    T('sculpt', mod(SCULPT_WGSL, 'ench_sculpt', [gf, gf, gf])),
    T('light', gpu.fullscreen('ench_figlight', LIGHT_WGSL, { targets: [{ format: fmt }, { format: fmt }] })),
    T('brush', gpu.fullscreen('ench_brush', BRUSH_WGSL, { format: fmt })),
    T('backdrop', mod(BACKDROP_WGSL, 'ench_backdrop', [fmt, fmt])),
  ]);
  return pipesP;
}

export async function createBaker(gpu) {
  const d = gpu.device, U = GPUTextureUsage, fmt = 'rgba8unorm', gf = 'rgba16float';
  const [sculptPipe, lightPipe, brushPipe, bgPipe] = await warmBaker(gpu);
  if (!sculptPipe || !lightPipe || !brushPipe || !bgPipe) throw new Error('painter pipelines failed');
  const trash = [];
  const ubo = (arr) => { const b = gpu.createBuffer({ data: new Float32Array(arr), usage: GPUBufferUsage.UNIFORM }); trash.push(b); return b; };
  const mk = (w, h, format) => { const t = gpu.createTexture({ size: [w, h], format, usage: U.RENDER_ATTACHMENT | U.TEXTURE_BINDING | U.COPY_SRC }); return { t, v: t.createView() }; };
  const pool = new Map();
  const scratch = (w, h) => {
    const k = w + 'x' + h;
    if (!pool.has(k)) pool.set(k, { g: [mk(w, h, gf), mk(w, h, gf), mk(w, h, gf)], c: mk(w, h, fmt), a: mk(w, h, fmt), o: mk(w, h, fmt) });
    return pool.get(k);
  };
  const att = (x) => ({ view: x.v, loadOp: 'clear', storeOp: 'store', clearValue: [0, 0, 0, 0] });
  const flush = (enc) => { d.queue.submit([enc.finish()]); for (const b of trash) b.destroy(); trash.length = 0; };

  const baker = {
    scratch, att, ubo, flush, mk,
    /** parts: array of {d:number[], n}; lits: array of 16 floats per part */
    setParts(parts, lits) {
      let total = 0; for (const p of parts) total += p.n;
      const data = new Float32Array(Math.max(1, total) * PRIM_VEC4 * 4), rg = new Uint32Array(parts.length * 4), li = new Float32Array(parts.length * 16);
      let o = 0;
      parts.forEach((p, i) => { data.set(p.d, o * PRIM_VEC4 * 4); rg.set([o, p.n, 0, 0], i * 4); li.set(lits[i], i * 16); o += p.n; });
      baker.free();
      baker.prims = gpu.createBuffer({ data, usage: GPUBufferUsage.STORAGE });
      baker.ranges = gpu.createBuffer({ data: rg, usage: GPUBufferUsage.STORAGE });
      baker.lits = gpu.createBuffer({ data: li, usage: GPUBufferUsage.STORAGE });
    },
    free() { for (const k of ['prims', 'ranges', 'lits']) { baker[k]?.destroy(); baker[k] = null; } },
    brush(enc, S, cols, rows, cw, ch, scale, seed, strength, opaque) {
      const p = enc.beginRenderPass({ colorAttachments: [att(S.o)] });
      p.setPipeline(brushPipe); p.setBindGroup(0, gpu.bindGroup(brushPipe, [S.c.v, S.a.v, gpu.samplers.linear, ubo([cols, rows, cw, ch, scale, seed, strength, opaque])])); p.draw(3); p.end();
      return S.o.t;
    },
    copyOut(enc, src, first, count, cols, cw, ch, dest) {
      for (let i = 0; i < count; i++) {
        const t = dest(first + i); if (!t) continue;
        enc.copyTextureToTexture({ texture: src, origin: [(i % cols) * cw, Math.floor(i / cols) * ch, 0] }, { texture: t.tex, origin: [t.x, t.y, t.layer || 0] }, [cw, ch]);
      }
    },
    figures({ first, count, cols, rows, cw, ch, win, openBottom = false, strength = 0.8, brush = 1, dest, raw = false }) {
      const S = scratch(cols * cw, rows * ch), enc = d.createCommandEncoder();
      const px = (win[3] * 2) / ch;
      const ju = ubo([0, 0, 0, 0, ...win, px, cw, ch, openBottom ? 1 : 0, first, cols, rows, count]);
      let p = enc.beginRenderPass({ colorAttachments: S.g.map(att) });
      p.setPipeline(sculptPipe); p.setBindGroup(0, gpu.bindGroup(sculptPipe, [baker.prims, baker.ranges, ju])); p.draw(6, count); p.end();
      p = enc.beginRenderPass({ colorAttachments: [att(S.c), att(S.a)] });
      p.setPipeline(lightPipe); p.setBindGroup(0, gpu.bindGroup(lightPipe, [S.g[0].v, S.g[1].v, S.g[2].v, ju, baker.lits])); p.draw(3); p.end();
      const out = raw ? S.c.t : baker.brush(enc, S, cols, rows, cw, ch, (brush * 0.022) / px, first * 1.37, strength, 0);
      baker.copyOut(enc, out, first, count, cols, cw, ch, dest);
      flush(enc);
    },
    setBackdrops(list) { const a = new Float32Array(list.length * 24); list.forEach((b, i) => a.set(b.data, i * 24)); baker.bgBuf?.destroy(); baker.bgBuf = gpu.createBuffer({ data: a, usage: GPUBufferUsage.STORAGE }); },
    backdrops({ first, count, cols, rows, cw, ch, strength = 0.9, dest, raw = false }) {
      const S = scratch(cols * cw, rows * ch), enc = d.createCommandEncoder();
      const p = enc.beginRenderPass({ colorAttachments: [att(S.c), att(S.a)] });
      p.setPipeline(bgPipe); p.setBindGroup(0, gpu.bindGroup(bgPipe, [baker.bgBuf, ubo([first, cols, rows, count])])); p.draw(6, count); p.end();
      const out = raw ? S.c.t : baker.brush(enc, S, cols, rows, cw, ch, ch / 300, first * 2.11, strength, 1);
      baker.copyOut(enc, out, first, count, cols, cw, ch, dest);
      flush(enc);
    },
    release() { for (const s of pool.values()) for (const x of [...s.g, s.c, s.a, s.o]) x.t.destroy(); pool.clear(); },
  };
  return baker;
}
