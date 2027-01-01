// Ahead-of-time pipeline compilation.
// The pipelines requested during one boot are recorded (WGSL source + descriptor) and kept in the on-disk cache or
// IndexedDB. On the next boot they start compiling as soon as the device exists, long before their modules ask.
// A recorded pipeline is handed out only when source and descriptor match exactly, so a stale record costs time at
// worst and can never change what is drawn. Speculative failures are silent; the real request then compiles normally.
import { hashString } from './pack.js';
import { loadVersions, rawStore, fetchBaked, writeBaked, isBaking, scopeVersion } from './cache.js';

const FORMAT = 2;
const STORE_KEY = 'engine/pipelines';
// sources that shape the WGSL shared by every scene shader
const BASE = 'engine/shaders,engine/uniforms.js,engine/materials.js,modules/rendering';
const STAGES = ['compute', 'fragment', 'vertex']; // key order of clean()
const MESH = /\.(main|pre|shadow|lshadow)\.\w+$/;
// Kernels whose results are collected later (ctx.background, warm hooks): needed before the first frame only.
const LATER = /^(land\.(tex|noise|bark|flowgen|mip)|grounds\.(tex|mip)|castle\.(bake|resolve|mip|detail)$|water\.(surface|bed|rays|comp|blur)$|ench_tex|interiors\.(bake|norm|down)|halls\.(tex|mip|bc7)|ench_skybake|creatures\.(bake|mip)|npcs_|(sky|env|particles)$)/;
// Work that live play finishes after the first frame.
const AFTER = /^ench_(sculpt|backdrop|figlight|brush|canvas)$/;
// Spell effects, which their module compiles through ctx.defer in live play: left until they are asked for.
const POST = /^(magic|pt)\.\w+$/;

// ---- compact storage of many sources sharing long runs of text ----
function splitSource(s) {
  const parts = []; let a = 0;
  const re = /\n(?=\/\/ (?:lib|chunk) |const ALPHA_FROM_SURFACE|override PASS_KIND|@group\()/g;
  let m;
  while ((m = re.exec(s))) { if (m.index - a > 2000) { parts.push(s.slice(a, m.index)); a = m.index; } }
  parts.push(s.slice(a));
  return parts;
}

/** Rough compile cost: size of the code reachable from an entry point, counting each call site (calls are inlined). */
function costModel(src) {
  const fns = new Map(), re = /\bfn\s+(\w+)\s*\(/g; let m;
  const text = src.replace(/\/\/[^\n]*/g, '');
  while ((m = re.exec(text))) {
    const a = text.indexOf('{', m.index); if (a < 0) break;
    let d = 0, i = a;
    for (; i < text.length; i++) { const c = text.charCodeAt(i); if (c === 123) d++; else if (c === 125 && --d === 0) break; }
    fns.set(m[1], text.slice(a, i)); re.lastIndex = i;
  }
  const memo = new Map();
  const size = (n, depth = 0) => {
    let s = memo.get(n); if (s !== undefined) return s;
    const b = fns.get(n); if (b === undefined || depth > 40) return 0;
    s = b.length;
    for (const c of b.matchAll(/\b([A-Za-z_]\w*)\s*\(/g)) if (fns.has(c[1]) && c[1] !== 'skyBackground' && c[1] !== 'cutoutAlpha') s += size(c[1], depth + 1);
    s = Math.min(s, 2e6); memo.set(n, s); return s;
  };
  return (entry) => size(entry);
}

const after0 = (P) => !P.has('capture') && !P.has('enchsync');

export function installPrecompiler(gpu, params) {
  if (!params || params.has('noprecompile') || params.has('nocache')) return null;
  try { return new Precompiler(gpu, params); } catch (e) { console.warn('[precompile] disabled:', e); return null; }
}

class Precompiler {
  constructor(gpu, params) {
    this.gpu = gpu; this.params = params;
    const d = (this.device = gpu.device);
    this.raw = {};
    for (const m of ['createShaderModule', 'createBindGroupLayout', 'createPipelineLayout', 'createRenderPipelineAsync', 'createComputePipelineAsync']) this.raw[m] = d[m].bind(d);
    this.mods = new WeakMap();   // GPUShaderModule -> { code, h, known }
    this.bgls = new WeakMap();   // -> { desc, key }
    this.pls = new WeakMap();
    this.jobs = new Map();       // key -> [job]
    this.known = new Map();      // hash -> { B, i, code }
    this.byLabel = new Map();    // label -> [job]
    this.queue = [];
    this.active = 0;
    const cores = (typeof navigator !== 'undefined' && navigator.hardwareConcurrency) || 8;
    // leave a few cores to the page itself
    this.limit = +params.get('precompile') || Math.max(3, Math.min(10, Math.round(cores * 0.6)));
    this.family = new Map();     // shader-stage key -> promise of the first compile
    this.recorded = []; this.recKeys = new Map();
    this.recording = true;
    this.capture = params.has('capture');
    this.stats = { source: 'none', recorded: 0, started: 0, hits: 0, misses: 0, failed: 0, skipped: 0, loadMs: 0 };
    this.ownerHint = null;
    this.t0 = performance.now();

    d.createShaderModule = (desc) => {
      if (!desc || typeof desc.code !== 'string' || desc.compilationHints) return this.raw.createShaderModule(desc);
      if (this.known.size) {
        const h = hashString(desc.code), k = this.known.get(h);
        if (k && k.code === desc.code) {
          // identical text that compiled before: share the module and skip the validation round trip
          const m = this.module(k.B, k.i);
          if (!this.mods.has(m)) this.mods.set(m, { code: k.code, h, known: true });
          return m;
        }
        const m = this.raw.createShaderModule(desc);
        this.mods.set(m, { code: desc.code, h });
        return m;
      }
      const m = this.raw.createShaderModule(desc);
      this.mods.set(m, { code: desc.code, h: null });
      return m;
    };
    d.createBindGroupLayout = (desc) => {
      const l = this.raw.createBindGroupLayout(desc);
      try { const c = this.clean(desc); this.bgls.set(l, { desc: c, key: JSON.stringify(c) }); } catch {}
      return l;
    };
    d.createPipelineLayout = (desc) => {
      const l = this.raw.createPipelineLayout(desc);
      try {
        const c = this.clean(desc, (v) => { const b = this.bgls.get(v); if (!b) throw 0; return b.desc; });
        this.pls.set(l, { desc: c, key: JSON.stringify(c) });
      } catch {}
      return l;
    };
    d.createRenderPipelineAsync = (desc) => this.request(desc, 0);
    d.createComputePipelineAsync = (desc) => this.request(desc, 1);
    this.ready = this.load().catch((e) => { console.warn('[precompile] manifest ignored:', e?.message || e); this.jobs.clear(); this.known.clear(); this.byLabel.clear(); this.queue.length = 0; });
  }

  /** True for a module whose exact source produced a working pipeline on an earlier visit. */
  trusted(module) { return !!this.mods.get(module)?.known; }

  /** Canonical plain copy of a descriptor. Throws on anything it cannot represent. */
  clean(v, ref) {
    if (v === null || v === undefined) return v === undefined ? undefined : null;
    const t = typeof v;
    if (t === 'number') { if (!Number.isFinite(v)) throw 0; return v; }
    if (t === 'string' || t === 'boolean') return v;
    if (t !== 'object') throw 0;
    if (Array.isArray(v)) return v.map((x) => (x === undefined ? null : this.clean(x, ref)));
    const p = Object.getPrototypeOf(v);
    if (p !== Object.prototype && p !== null) { if (ref) return ref(v); throw 0; }
    const o = {};
    for (const k of Object.keys(v).sort()) { if (k === 'label' || v[k] === undefined) continue; o[k] = this.clean(v[k], ref); }
    return o;
  }
  hashOf(m) { return (m.h ||= hashString(m.code)); }

  describe(desc, c) {
    const srcs = [];
    const d = this.clean(desc, (v) => {
      const m = this.mods.get(v);
      if (m) { const h = this.hashOf(m); srcs.push(m); return { $s: h }; }
      const l = this.pls.get(v);
      if (l) return { $l: l.key };
      throw 0;
    });
    if (!srcs.length) throw 0;
    const st = (s) => (s ? [s.module.$s, s.entryPoint, s.constants] : 0);
    return { d, srcs, key: c + JSON.stringify(d), fam: JSON.stringify([c, st(d.compute), st(d.vertex), st(d.fragment), d.layout?.$l ? d.layout.$l.length : 0]) };
  }

  record(desc, c, D, owner) {
    if (!this.recording) return null;
    let rec = this.recKeys.get(D.key);
    if (rec) return rec;
    rec = { c, key: D.key, label: desc.label || '', owner: owner || this.ownerHint || this.gpu.owner || 'engine', t: Math.round(performance.now() - this.t0), d: D.d, fam: D.fam, srcs: D.srcs };
    this.recKeys.set(D.key, rec); this.recorded.push(rec);
    return rec;
  }
  find(D) {
    const list = this.jobs.get(D.key);
    return list ? list.findIndex((j) => j.srcs.every((s, k) => s === D.srcs[k]?.code)) : -1;
  }

  /** Remember a pipeline that will be compiled after loading. */
  note(desc, owner) {
    try { const D = this.describe(desc, 0), rec = this.record(desc, 0, D, owner); if (rec) { rec.noted = 1; if (this.find(D) >= 0) rec.hit = 1; } } catch {}
  }

  request(desc, c) {
    const make = () => (c ? this.raw.createComputePipelineAsync(desc) : this.raw.createRenderPipelineAsync(desc));
    if (!this.recording && !this.jobs.size) return make();
    let D;
    try { D = this.describe(desc, c); } catch { return make(); }
    const rec = this.record(desc, c, D);
    const i = this.find(D);
    if (i >= 0) {
      const list = this.jobs.get(D.key), job = list.splice(i, 1)[0];
      if (!list.length) this.jobs.delete(D.key);
      this.stats.hits++;
      if (rec) rec.hit = 1;
      if (!job.p) {
        // requests for deferred work join the queue instead of jumping it
        if (job.after && !this.unblocked) { this.deferred.push(job); job.gate = new Promise((res) => (job.open = res)); return job.gate.then(() => job.p).then((p) => p || make()); }
        this.start(job);
      }
      return job.p.then((p) => p || make());
    }
    this.stats.misses++;
    const p = this.compile(D.fam, make);
    if (rec) p.then(() => {}, () => { rec.fail = 1; });
    return p;
  }

  /** Pipelines that differ only in fixed-function state wait for the first, so the driver compiles their shaders once. */
  compile(fam, make) {
    const first = this.family.get(fam);
    if (first) return first.then(make);
    const p = make();
    const done = p.then(() => {}, () => {}).then(() => { this.family.delete(fam); });
    this.family.set(fam, done);
    return p;
  }

  // ------------------------------------------------------------------ hints for lazyPipes
  lateFor(key) { return this.late?.[key] ? (this._lateMap ||= new Map(Object.entries(this.late[key]))) : null; }
  markLate(key, set) { this.lateNow = { key, set }; }
  /** Record another opening: `needed` lists the labels it uses. */
  markOpening(key, needed) { (this.moreLate ||= []).push({ key, needed: new Set(needed) }); }
  isDone(label) { const l = this.byLabel.get(label); return !!l && l.every((j) => j.done); }
  costOf(label) { return this.byLabel.get(label)?.[0]?.e.cost || 0; }

  // ------------------------------------------------------------------ manifest
  async load() {
    this.deferred = [];
    const t = performance.now();
    const [vers, local] = await Promise.all([loadVersions(), rawStore.get(STORE_KEY)]);
    this.bake = await isBaking();
    this.vers = vers ? { ...vers, __base: vers.__baked ? await scopeVersion(BASE) : vers.core } : null;
    delete this.vers?.__baked;
    const valid = (m) => m && m.format === FORMAT && ['pipes', 'parts', 'srcs', 'bgls', 'pls'].every((k) => Array.isArray(m[k]));
    const e = vers?.__baked?.entries?.[STORE_KEY];
    const fresh = this.bake && this.params.get('bake') === 'fresh';
    const disk = e && !fresh ? await fetchBaked(e) : null;
    const mans = [];
    if (valid(local) && !this.bake) mans.push(local);
    if (valid(disk)) mans.push(disk);
    // the manifest matching the current shared shaders goes first
    mans.sort((x, y) => (this.stale(x) ? 1 : 0) - (this.stale(y) ? 1 : 0));
    this.mans = mans;
    this.stats.source = this.bake ? 'bake' : !mans.length ? 'none' : mans[0] === disk ? 'disk' : 'browser';
    if (this.bake || !mans.length) return;
    const P = this.params, list = (k) => (P.get(k) || '').split(',').filter(Boolean);
    const only = P.has('modules') ? new Set([...list('modules'), ...(P.has('nocore') ? [] : ['rendering'])]) : null, excl = new Set(list('exclude'));
    const capture = this.capture, seen = new Set();
    this.late = {};
    for (const M of [...mans].reverse()) Object.assign(this.late, M.late || {});
    const lazy = !capture && this.lazyKey !== undefined;
    // an unseen opening borrows the guess of a similar one; being wrong only costs time
    const lateMap = !lazy ? null : this.late[this.lazyKey] || (/^view=|^&cam=/.test(this.lazyKey) ? null : this.late['&&&']) || null;
    // portraits load in the background in live play; keep their long compiles out of the way when the opening is outdoors
    const after = after0(P) && !!lateMap && lateMap['ench_world.main.opaque'] === 1;
    for (const M of mans) {
      const srcs = M.srcs.map((ix) => ix.map((i) => { const s = M.parts[i]; if (typeof s !== 'string') throw new Error('bad part'); return s; }).join(''));
      const B = { M, srcs, mods: new Map(), pls: new Map(), bgls: new Map() };
      const baseStale = this.stale(M);
      for (const e of M.pipes) {
        const o = e.owner;
        if (seen.has(e.key)) continue;
        if (o !== 'engine' && (excl.has(o) || (only && !only.has(o)) || (vers && !vers[o]))) { this.stats.skipped++; continue; }
        if ((baseStale && e.shared) || (e.mode && e.mode !== (capture ? 'c' : 'l'))) { this.stats.skipped++; continue; }
        seen.add(e.key);
        // an owner edited since recording may still use the same shaders; try them after the certain ones
        const job = { e, B, srcs: e.s.map((i) => srcs[i]), p: null, doubt: !!vers && o !== 'engine' && M.vers?.[o] !== vers[o] };
        if (job.srcs.some((s) => s === undefined)) throw new Error('bad source');
        job.after = after && AFTER.test(e.label);
        job.far = !!lateMap && !!e.mesh && lateMap[e.label] === 1;
        let n = 0;
        for (const k of STAGES) if (e.d[k]) { const i = e.s[n++], h = M.hashes?.[i]; if (h && !this.known.has(h)) this.known.set(h, { B, i, code: srcs[i] }); }
        this.jobs.set(e.key, [job]);
        (this.byLabel.get(e.label) || this.byLabel.set(e.label, []).get(e.label)).push(job);
        if (!job.after && !job.far && (capture || !POST.test(e.label))) this.queue.push(job);
      }
    }
    // 0: what modules wait for during init, in the order they ask. 1: everything due by the first frame, costliest first.
    const rank = ({ e, doubt }) => {
      const later = e.mesh || LATER.test(e.label);
      return (later ? 1e9 - (e.cost || 0) : e.t) + (doubt ? 2e9 : 0);
    };
    this.queue.sort((a, b) => rank(a) - rank(b));
    this.stats.recorded = this.queue.length;
    this.stats.loadMs = Math.round(performance.now() - t);
    if (this.settled) this.queue.length = 0;
    this.pump();
  }
  stale(M) { return !!this.vers && M.vers?.__base !== this.vers.__base; }

  pump() {
    while (this.active < this.limit && this.queue.length) {
      const j = this.queue.shift();
      if (!j.p) this.start(j);
    }
  }

  module(B, i) { let m = B.mods.get(i); if (!m) B.mods.set(i, (m = this.raw.createShaderModule({ code: B.srcs[i] }))); return m; }
  build(e, B) {
    const M = B.M;
    const bgl = (i) => { let b = B.bgls.get(i); if (!b) B.bgls.set(i, (b = this.raw.createBindGroupLayout(M.bgls[i]))); return b; };
    const pl = (i) => { let l = B.pls.get(i); if (!l) { const { g, ...rest } = M.pls[i]; B.pls.set(i, (l = this.raw.createPipelineLayout({ ...rest, bindGroupLayouts: g.map((x) => (x === null ? null : bgl(x))) }))); } return l; };
    const d = { ...e.d, label: e.label };
    if (d.layout && d.layout.$l !== undefined) d.layout = pl(d.layout.$l);
    for (const k of ['compute', 'vertex', 'fragment']) if (d[k]) d[k] = { ...d[k], module: this.module(B, d[k].module.$s) };
    return d;
  }

  start(job) {
    const e = job.e;
    this.active++; this.stats.started++;
    let p;
    try {
      const make = () => {
        this.device.pushErrorScope('validation');
        let desc;
        try { desc = this.build(e, job.B); } finally { this.device.popErrorScope().catch(() => {}); }
        return e.c ? this.raw.createComputePipelineAsync(desc) : this.raw.createRenderPipelineAsync(desc);
      };
      p = this.compile(e.fam, make);
    } catch (err) { p = Promise.reject(err); }
    job.p = p.then((r) => { job.done = true; return r; }, () => { this.stats.failed++; return null; }).finally(() => { this.active--; this.pump(); });
  }

  /** Let held-back requests through. */
  unblock() {
    this.unblocked = true;
    for (const j of this.deferred || []) { this.start(j); j.open(); }
    this.deferred = [];
  }
  /** Stop speculating: whatever has not been asked for by now is unlikely to be needed. */
  settle() { this.settled = true; this.queue.length = 0; this.unblock(); }

  /** Persist what this boot used, merged with earlier records. */
  save() {
    return (this.saving ||= this._save().finally(() => {
      this.mans = null; this.byLabel.clear();
      // unclaimed records are of no further use once deferred pipelines have been collected
      setTimeout(() => { this.jobs.clear(); this.known.clear(); }, 120000);
    }));
  }
  async _save() {
    this.recording = false;
    this.settle();
    await this.ready;
    const recs = this.recorded.filter((r) => !r.fail);
    const misses = recs.filter((r) => !r.hit).length;
    const late = { ...(this.late || {}) };
    if (this.bake) for (const M of this.mans || []) Object.assign(late, M.late || {});
    let lateNew = false;
    if (this.lateNow) {
      const { key, set } = this.lateNow, map = {};
      for (const r of recs) if (MESH.test(r.label)) map[r.label] = set.has(r.label) ? 1 : 0;
      const old = late[key];
      lateNew = !old || Object.keys(map).filter((k) => old[k] !== map[k]).length > 6;
      if (lateNew || misses || this.bake) { delete late[key]; late[key] = map; }
      for (const o of this.moreLate || []) { const m2 = {}; for (const k in map) m2[k] = o.needed.has(k) ? 0 : 1; delete late[o.key]; late[o.key] = m2; }
      const ks = Object.keys(late); while (ks.length > 6) delete late[ks.shift()];
    }
    if (!this.bake && ((!misses && !lateNew) || !recs.length)) { this.recorded = []; this.recKeys.clear(); return; }
    const vers = this.vers || {};
    const mode = this.capture ? 'c' : 'l';
    const parts = [], pidx = new Map(), srcs = [], hashes = [], sidx = new Map(), bgls = [], bidx = new Map(), pls = [], lidx = new Map();
    const intern = (map, arr, k, v) => { let i = map.get(k); if (i === undefined) { i = arr.length; arr.push(v()); map.set(k, i); } return i; };
    const src = (code, h) => intern(sidx, srcs, h, () => { hashes.push(h); return splitSource(code).map((s) => intern(pidx, parts, s, () => s)); });
    const lay = (key) => intern(lidx, pls, key, () => { const { bindGroupLayouts, ...rest } = JSON.parse(key); return { ...rest, g: bindGroupLayouts.map((b) => (b === null ? null : intern(bidx, bgls, JSON.stringify(b), () => b))) }; });
    const pipes = [], keys = new Set();
    const add = (e, keyDesc, codes) => {
      keys.add(e.key);
      const d = { ...keyDesc }, s = []; let shared = 0, n = 0;
      if (d.layout && d.layout.$l !== undefined) d.layout = { $l: lay(d.layout.$l) };
      for (const k of STAGES) if (d[k]) {
        const code = codes[n++], i = src(code, d[k].module.$s);
        if (code.includes('// lib ')) shared = 1;
        s.push(i); d[k] = { ...d[k], module: { $s: i } };
      }
      pipes.push({ ...e, d, s, shared });
    };
    const modes = new Set([mode]), prev = new Map();
    for (const M of this.mans || []) { for (const m of M.modes || []) modes.add(m); for (const e of M.pipes) if (!prev.has(e.key)) prev.set(e.key, { e, M }); }
    const both = modes.size > 1;
    const models = new Map();
    let slice = performance.now();
    for (const r of recs) {
      const p = prev.get(r.key)?.e;
      let cost = p?.cost;
      if (cost === undefined) {
        if (!this.bake && performance.now() - slice > 6) { await new Promise((res) => setTimeout(res, 20)); slice = performance.now(); }
        cost = 0; let n = 0;
        for (const k of STAGES) if (r.d[k]) {
          const m = r.srcs[n++], h = this.hashOf(m);
          let f = models.get(h); if (!f) models.set(h, (f = costModel(m.code)));
          const ep = r.d[k].entryPoint;
          cost += ep === 'fsPrepass' || ep === 'fsShadowClip' ? 1500 : ep ? f(ep) : m.code.length;
        }
      }
      add({ c: r.c, key: r.key, fam: r.fam, label: r.label, owner: r.owner, t: r.t, cost,
        mesh: MESH.test(r.label) ? 1 : 0, seen: (p?.seen || '').includes(mode) ? p.seen : (p?.seen || '') + mode }, r.d, r.srcs.map((m) => m.code));
    }
    // keep records of the other boot mode and of modules this boot did not load
    const owners = new Set(recs.map((r) => r.owner)), full = !this.params.has('modules') && !this.params.has('exclude');
    for (const { e, M } of prev.values()) {
      if (keys.has(e.key)) continue;
      if (this.vers && ((e.owner !== 'engine' && M.vers?.[e.owner] !== vers[e.owner]) || (e.shared && this.stale(M)))) continue;
      const seen = owners.has(e.owner) || full ? (e.seen || '').replace(mode, '') : e.seen;
      if (!seen) continue;
      add({ ...e, seen }, JSON.parse(e.key.slice(1)), e.s.map((i) => M.srcs[i].map((k) => M.parts[k]).join('')));
    }
    for (const p of pipes) p.mode = both && p.seen.length === 1 ? p.seen : '';
    const M = { format: FORMAT, vers, modes: [...modes], late, parts, srcs, hashes, bgls, pls, pipes };
    if (this.bake) await writeBaked(STORE_KEY, 'pipelines', M, { ms: 0, scope: BASE });
    else await rawStore.put(STORE_KEY, M);
    this.stats.saved = pipes.length;
    this.recorded = []; this.recKeys.clear();
  }
}
