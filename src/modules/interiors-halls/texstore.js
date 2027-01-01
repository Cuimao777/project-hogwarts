// Texture budgets per quality preset and storage for painted artwork arrays.
import { genMips } from './texgen.js';
import { compileBC7, createEncoder } from './bc7.js';

// tex: edge of the material arrays. art, ink: number of top mips dropped from artwork and desk ink.
const BUDGET = {
  low: { tex: 512, art: 1, ink: 1 },
  medium: { tex: 512, art: 0, ink: 1 },
  high: { tex: 1024, art: 0, ink: 0 },
  ultra: { tex: 1024, art: 0, ink: 0 },
};
export const budgetFor = (level) => BUDGET[level] || BUDGET.high;
export function qualityOf(ctx) {
  const q = ctx.renderer?.settings?.quality || ctx.params?.get?.('rq') || ctx.params?.get?.('quality');
  return BUDGET[q] ? q : 'high';
}

const mipCount = (s) => Math.log2(s) + 1;
const extent = (s, bc) => (bc ? Math.max(4, s) : s);

/** Copy every mip from `drop` down into a new, smaller texture of the same format. */
export function dropMips(gpu, tex, label, size, layers, drop, format = 'rgba8unorm', usage = 0) {
  const T = GPUTextureUsage, bc = format.startsWith('bc'), n = mipCount(size) - drop;
  const out = gpu.createTexture({ label, size: [size >> drop, size >> drop, layers], format, mipLevelCount: n, usage: T.TEXTURE_BINDING | T.COPY_DST | T.COPY_SRC | usage });
  const enc = gpu.device.createCommandEncoder();
  for (let m = 0; m < n; m++) {
    const e = extent(size >> (m + drop), bc);
    enc.copyTextureToTexture({ texture: tex, mipLevel: m + drop }, { texture: out, mipLevel: m }, [e, e, layers]);
  }
  gpu.device.queue.submit([enc.finish()]);
  return out;
}

/**
 * Owns the artwork texture arrays. Where the GPU supports it they are stored block-compressed (BC7);
 * otherwise they stay rgba8. Layers handed over before the encoder has compiled wait in memory.
 */
export function warmArtStore(ctx) { if (!ctx.params?.has?.('hallsraw') && ctx.gpu.has?.('texture-compression-bc')) compileBC7(ctx.gpu); }

export function createArtStore(ctx, mipP) {
  const gpu = ctx.gpu, T = GPUTextureUsage;
  const wantBC = !ctx.params?.has?.('hallsraw') && !!gpu.has?.('texture-compression-bc');
  const bcP = wantBC ? compileBC7(gpu) : Promise.resolve(null);
  const arrays = [], pending = [], stale = new Map();
  let enc = null, idle = 0;
  const store = { drop: budgetFor(qualityOf(ctx)).art, mipPipe: null, bcPipe: null, bc: wantBC, settled: false, arrays, shader: null };

  store.ready = Promise.all([mipP, bcP]).then(([m, b]) => { store.mipPipe = m; store.bcPipe = m ? b : null; store.bc = !!store.bcPipe; store.settled = true; return store; });

  // each layer is encoded in one go, so the scratch encoder can be dropped whenever it has been idle for a moment
  const free = () => { clearTimeout(idle); if (enc) { enc.destroy(); enc = null; } };
  const encoder = (size) => {
    if (!enc || enc.size !== size) { free(); enc = createEncoder(gpu, store.bcPipe, store.mipPipe, size); enc.size = size; }
    clearTimeout(idle); idle = setTimeout(free, 400);
    return enc;
  };

  const alloc = (label, size, layers, drop, bc = store.bc) => {
    const s = size >> drop;
    const usage = T.TEXTURE_BINDING | T.COPY_DST | T.COPY_SRC | (bc ? 0 : T.STORAGE_BINDING);
    return { tex: gpu.createTexture({ label, size: [s, s, layers], format: bc ? 'bc7-rgba-unorm' : 'rgba8unorm', mipLevelCount: mipCount(s), usage }), drop, bc };
  };

  /** Writer that fills `target` one whole layer at a time. */
  const writer = (target, size, layers) => {
    const q = gpu.device.queue;
    let stage = !target.bc && target.drop ? gpu.device.createTexture({ size: [size, size, layers], format: 'rgba8unorm', mipLevelCount: mipCount(size), usage: T.TEXTURE_BINDING | T.STORAGE_BINDING | T.COPY_DST | T.COPY_SRC }) : null;
    return {
      put(i, data) {
        const E = target.bc ? encoder(size) : null;
        q.writeTexture({ texture: E ? E.src : stage || target.tex, origin: [0, 0, E ? 0 : i] }, data, { bytesPerRow: size * 4 }, [size, size, 1]);
        if (E) E.run(target.tex, i, target.drop);
      },
      end() {
        if (target.bc) { if (store.built) free(); return; }
        if (store.mipPipe) genMips(gpu, store.mipPipe, stage || target.tex, size, layers, mipCount(size));
        if (stage) {
          const c = gpu.device.createCommandEncoder();
          for (let m = target.drop; m < mipCount(size); m++) c.copyTextureToTexture({ texture: stage, mipLevel: m }, { texture: target.tex, mipLevel: m - target.drop }, [size >> m, size >> m, layers]);
          q.submit([c.finish()]);
          stage.destroy(); stage = null;
        }
      },
    };
  };

  /**
   * Create an array and call put(layer, rgba) for each layer, then finish().
   * `refill(writer)` repaints every layer; it is only used when the quality preset is raised.
   */
  store.create = (label, size, layers, { refill } = {}) => {
    let cur = alloc(label, size, layers, store.drop), w = null, held = [], done = false, busy = null;
    const groups = [];
    const swap = (next) => {
      const old = cur.tex; cur = next;
      A.view = cur.tex.createView({ dimension: '2d-array' });
      A.rebind(); A.onChange?.(A.view);
      old.destroy();
    };
    const open = () => {
      if (w || done) return;
      if (cur.bc !== store.bc) swap(alloc(label, size, layers, cur.drop));
      w = writer(cur, size, layers);
      for (const [i, d] of held) w.put(i, d);
      held = null;
    };
    if (store.settled) open(); else store.ready.then(open);

    const run = async () => {
      try {
        while (cur.drop !== store.drop) {
          const drop = store.drop;
          if (drop > cur.drop) { swap({ ...cur, drop, tex: dropMips(gpu, cur.tex, label, size >> cur.drop, layers, drop - cur.drop, cur.bc ? 'bc7-rgba-unorm' : 'rgba8unorm') }); continue; }
          if (!refill) break;
          const next = alloc(label, size, layers, drop), nw = writer(next, size, layers);
          try { await refill(nw); } catch (e) { nw.end(); next.tex.destroy(); throw e; }
          nw.end(); swap(next);
        }
      } catch (e) { console.warn('[halls] resizing', label, 'failed', e); }
    };

    const A = {
      label, size, layers, onChange: null, onRebind: null,
      get tex() { return cur.tex; },
      view: cur.tex.createView({ dimension: '2d-array' }),
      put(i, data) { if (done) return; if (w) w.put(i, data); else held.push([i, data]); },
      finish() {
        const close = () => { if (done) return A; open(); w.end(); w = null; done = true; if (cur.drop !== store.drop) A.resize(); return A; };
        if (store.settled) return close();
        pending.push(store.ready.then(close));
        return A;
      },
      /** Give up on an array whose painting failed. */
      abort() { if (done) return; w?.end(); w = null; held = null; done = true; cur.tex.destroy(); arrays.splice(arrays.indexOf(A), 1); },
      /** Bind group for the shared surface shader with this array in the artwork slot. */
      bind(sh = store.shader) {
        const g = { make() { const r = sh.bindings.slice(); r[3] = A.view; return sh.makeBindGroup(r); } };
        g.bg = g.make(); groups.push(g); return g.bg;
      },
      rebind() {
        for (const g of groups) {
          const old = g.bg; g.bg = g.make();
          for (const b of ctx.scene.batches || []) if (b && b.bindGroup === old) b.bindGroup = g.bg;
          if (!store.built) { for (const [k, v] of stale) if (v === old) stale.set(k, g.bg); stale.set(old, g.bg); }
          A.onRebind?.(old, g.bg);
        }
      },
      resize() {
        if (!done) return Promise.resolve();
        if (!busy && cur.drop !== store.drop) busy = run().then(() => { busy = null; });
        return busy || Promise.resolve();
      },
    };
    arrays.push(A);
    return A;
  };
  store.setDrop = (drop) => { store.drop = drop; return Promise.all(arrays.map((a) => a.resize())); };
  store.rebindAll = () => { for (const a of arrays) a.rebind(); };
  /** Resolves once every finished array is on the GPU. */
  store.settle = async () => {
    await store.ready; await Promise.all(pending.splice(0)); free();
    // a bind group handed out during loading may have been replaced before its batch existed
    if (stale.size) { for (const b of ctx.scene.batches || []) if (b && stale.has(b.bindGroup)) b.bindGroup = stale.get(b.bindGroup); stale.clear(); }
    store.built = true;
  };
  return store;
}
