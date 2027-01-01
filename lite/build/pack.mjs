// Build-time reduction of the baked terrain caches into the compact formats read by ../codec.js.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { pathToFileURL } from 'node:url';
import { predict, MESH_STREAMS, forEachNewVertex } from '../codec.js';

const zz = (r) => ((r << 1) ^ (r >> 31)) >>> 0;
export const gzip = (b) => zlib.gzipSync(b, { level: 9, memLevel: 9 });

class Container {
  constructor() { this.parts = []; this.off = 0; }
  add(b) { const r = [this.off, b.length]; this.parts.push(Buffer.from(b.buffer, b.byteOffset, b.byteLength)); this.off += b.length; return r; }
  finish(head) {
    const h = Buffer.from(JSON.stringify(head)), len = Buffer.alloc(4); len.writeUInt32LE(h.length);
    return Buffer.concat([len, h, ...this.parts]);
  }
}

function enc16(q, w, h) {
  const N = w * h, o = new Uint8Array(N * 2);
  for (let j = 0, k = 0; j < h; j++) for (let i = 0; i < w; i++, k++) {
    const a = i ? q[k - 1] : j ? q[k - w] : 0, b = j ? q[k - w] : a, c = i && j ? q[k - w - 1] : b;
    const z = zz(q[k] - predict(a, b, c)); if (z > 65535) throw new Error('height residual overflow');
    o[k] = z & 255; o[N + k] = z >> 8;
  }
  return o;
}
function enc8(q, w, h) {
  const o = new Uint8Array(w * h);
  for (let j = 0, k = 0; j < h; j++) for (let i = 0; i < w; i++, k++) {
    const a = i ? q[k - 1] : j ? q[k - w] : 0, b = j ? q[k - w] : a, c = i && j ? q[k - w - 1] : b;
    let r = (q[k] - predict(a, b, c)) & 255; if (r > 127) r -= 256;
    o[k] = zz(r) & 255;
  }
  return o;
}
function quantH(a, step) {
  let lo = Infinity; for (const v of a) if (v < lo) lo = v;
  lo = Math.floor(lo);
  return { lo, q: Int32Array.from(a, (v) => Math.round((v - lo) / step)) };
}
const quant8 = (a, step) => Uint8Array.from(a, (v) => Math.min(Math.floor(255 / step + 0.5), Math.round(v / step)));

function downsample(a, n, f) {
  if (f === 1) return Float32Array.from(a);
  const m = (n - 1) / f + 1, o = new Float32Array(m * m);
  for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) {
    const ci = i * f, cj = j * f;
    let s = 0, w = 0; const r = f >> 1;
    for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) {
      const X = Math.min(n - 1, Math.max(0, ci + x)), Y = Math.min(n - 1, Math.max(0, cj + y)), k = (r + 1 - Math.abs(x)) * (r + 1 - Math.abs(y));
      s += a[Y * n + X] * k; w += k;
    }
    o[j * m + i] = s / w;
  }
  return o;
}

export async function loadTerrainLib(root) {
  const imp = (p) => import(pathToFileURL(path.join(root, p)).href);
  return { imp, ...(await imp('src/modules/terrain/cache.js')) };
}
export function readCache(lib, file) {
  const raw = new Uint8Array(zlib.gunzipSync(fs.readFileSync(file)));
  const hl = new DataView(raw.buffer, raw.byteOffset).getUint32(0, true);
  const { index } = JSON.parse(new TextDecoder().decode(raw.subarray(4, 4 + hl)));
  return { data: lib.unpack(raw), index };
}

// World rectangle [x0, z0, x1, z1] kept at full resolution: castle, grounds, lake, falls, village.
export const CORE = [-1792, -1536, 2304, 2304];

const TERRAIN_PLAN = {
  'near.h': { f: 1, step: 0.02 },
  'mid.h': { f: 2, step: 0.25, win: { rect: CORE, step: 0.06, feather: 48 } },
  'far.h': { f: 2, step: 0.5, win: { rect: [-8192, -8192, 8192, 8192], step: 0.4, feather: 24 } },
  'near.rock': { f: 1, step: 4 },
};
const fieldPlan = (name) => {
  const [l, f] = name.split('.');
  const sharp = ['forbid', 'lawn', 'rock', 'canopy', 'scree'].includes(f);
  if (l === 'mid') return { f: 2, step: sharp ? 8 : 12, win: { rect: [-1536, -1280, 2048, 1792], step: sharp ? 8 : 10, feather: 16 } };
  return { f: 2, step: 12 };
};

export function packTerrain({ data, index }, report = {}) {
  const C = new Container(), layers = [], meta = { ...data.meta, lite: true };
  const sizes = {};
  for (const e of index) {
    const [lvl] = e.name.split('.');
    if (e.name === 'mid.d' || e.name === 'far.d') continue; // rebuilt from heights at runtime
    const a = data[e.name];
    if (e.type !== 'h16' && e.type !== 'u8') throw new Error(`terrain.bin: unexpected entry ${e.name} of type ${e.type}; update lite/build/pack.mjs`);
    const kind = e.type === 'h16' ? 'h' : 'f';
    const G = kind === 'h' || lvl === 'near' ? meta.levels[lvl] : meta.fields[lvl];
    const n = e.n || G.n;
    const plan = TERRAIN_PLAN[e.name] || (kind === 'h' ? { f: 1, step: e.step } : fieldPlan(e.name));
    const f = (n - 1) % plan.f === 0 ? plan.f : 1, m = (n - 1) / f + 1;
    const base = downsample(a, n, f);
    const L = { name: e.name, kind, n, f, step: plan.step };
    const enc = (arr, w, h, step) => {
      if (kind === 'h') { const { lo, q } = quantH(arr, step); return { lo, bytes: enc16(q, w, h) }; }
      return { lo: 0, bytes: enc8(quant8(arr, step), w, h) };
    };
    const b = enc(base, m, m, plan.step); L.lo = b.lo; L.base = C.add(b.bytes);
    let sz = report.detail ? zlib.deflateRawSync(b.bytes).length : 0;
    if (plan.win && f > 1) {
      const cell = G.size / (n - 1), [x0, z0, x1, z1] = plan.win.rect;
      const cl = (v) => Math.max(0, Math.min(n - 1, Math.round(v)));
      const i0 = cl((x0 - G.x0) / cell), j0 = cl((z0 - G.z0) / cell), w = cl((x1 - G.x0) / cell) - i0 + 1, h = cl((z1 - G.z0) / cell) - j0 + 1;
      const d = new Float32Array(w * h);
      for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) d[j * w + i] = a[(j0 + j) * n + i0 + i];
      const r = enc(d, w, h, plan.win.step);
      L.win = [{ i0, j0, w, h, feather: plan.win.feather, step: plan.win.step, lo: r.lo, r: C.add(r.bytes) }];
      if (report.detail) sz += zlib.deflateRawSync(r.bytes).length;
    }
    sizes[e.name] = sz;
    layers.push(L);
  }
  for (const k of ['near.h', 'mid.h', 'far.h', 'near.rock']) if (!data[k]) throw new Error(`terrain.bin lacks ${k}`);
  report.sizes = sizes;
  return C.finish({ meta, layers });
}

// ---------------------------------------------------------------- cliffs
function readMesh(c, e) {
  const P = c[e.id + 'p'], N = c[e.id + 'n'], A = c[e.id + 'a'], I = c[e.id + 'i'], B = c[e.id + 'b'];
  if (!(P instanceof Uint16Array) || !N || !A || !I || P.length !== e.nv * 3 || A.length !== e.nv * 4) throw new Error(`cliffs.bin: unexpected layout in ${e.id}; update lite/build/pack.mjs`);
    const mask = I instanceof Uint16Array ? 0xffff : 0xffffffff;
  const idx = new Uint32Array(I.length); let prev = 0;
  for (let i = 0; i < I.length; i++) { prev = ((prev + I[i]) & mask) >>> 0; idx[i] = prev; }
  // weld split vertices
  const map = new Map(), remap = new Int32Array(e.nv), pos = [], attr = [];
  const s = [0, 1, 2].map((k) => (e.mx[k] - e.mn[k]) / 65535);
  for (let i = 0; i < e.nv; i++) {
    const key = P[i * 3] * 4294967296 + P[i * 3 + 1] * 65536 + P[i * 3 + 2];
    let w = map.get(key);
    if (w === undefined) {
      w = pos.length / 3; map.set(key, w);
      for (let k = 0; k < 3; k++) pos.push(e.mn[k] + P[i * 3 + k] * s[k]);
      attr.push(A[i * 4], A[i * 4 + 1], A[i * 4 + 2], A[i * 4 + 3], B ? B[i * 4] : 0, B ? B[i * 4 + 1] : 0);
    }
    remap[i] = w;
  }
  const out = [];
  for (let t = 0; t < idx.length; t += 3) { const a = remap[idx[t]], b = remap[idx[t + 1]], d = remap[idx[t + 2]]; if (a !== b && b !== d && a !== d) out.push(a, b, d); }
  return { pos: Float64Array.from(pos), attr: Uint8Array.from(attr), idx: Uint32Array.from(out), b: !!B };
}

/** Reorder triangles greedily along the frontier so indices and predictions stay local. */
function reorder(M) {
  const nv = M.pos.length / 3, I = M.idx, nt = I.length / 3;
  const start = new Int32Array(nv + 1); for (const v of I) start[v + 1]++;
  for (let i = 0; i < nv; i++) start[i + 1] += start[i];
  const fill = start.slice(0, nv), adj = new Int32Array(I.length);
  for (let t = 0; t < nt; t++) for (let e = 0; e < 3; e++) adj[fill[I[t * 3 + e]]++] = t;
  const used = new Uint8Array(nt), remap = new Int32Array(nv).fill(-1), order = new Int32Array(nv), O = new Uint32Array(I.length);
  let n = 0, o = 0;
  const emit = (t) => {
    used[t] = 1;
    // rotate so that already emitted vertices come first
    let r = 0; for (let e = 0; e < 3; e++) if (remap[I[t * 3 + e]] >= 0 && remap[I[t * 3 + ((e + 1) % 3)]] >= 0) { r = e; break; } else if (remap[I[t * 3 + e]] >= 0) r = e;
    for (let e = 0; e < 3; e++) { const v = I[t * 3 + ((r + e) % 3)]; if (remap[v] < 0) { remap[v] = n; order[n++] = v; } O[o++] = remap[v]; }
  };
  let cur = 0;
  for (let t = 0; t < nt; t++) {
    if (used[t]) continue;
    emit(t);
    while (cur < n) { const v = order[cur++]; for (let k = start[v]; k < start[v + 1]; k++) if (!used[adj[k]]) emit(adj[k]); }
  }
  const pos = new Float64Array(n * 3), attr = new Uint8Array(n * 6);
  for (let i = 0; i < n; i++) { const v = order[i]; for (let k = 0; k < 3; k++) pos[i * 3 + k] = M.pos[v * 3 + k]; for (let k = 0; k < 6; k++) attr[i * 6 + k] = M.attr[v * 6 + k]; }
  return { pos, attr, idx: O, b: M.b };
}

class Bytes { constructor() { this.b = new Uint8Array(1 << 16); this.n = 0; } push(v) { if (this.n === this.b.length) { const nb = new Uint8Array(this.n * 2); nb.set(this.b); this.b = nb; } this.b[this.n++] = v; } out() { return this.b.subarray(0, this.n); } }

// Per-region policy: q = position step in metres; lo = also embed the distant LOD.
export function cliffPolicy(r) {
  if (r === 'castle' || r === 'gorge') return { q: 0.03, lo: true };
  if (r === 'stacks') return { q: 0.05, lo: false };
  return { q: 0.08, lo: false };
}

export function packCliffs({ data }, { policy = cliffPolicy, report = {} } = {}) {
  if (!Array.isArray(data.meta?.chunks)) throw new Error('cliffs.bin: no chunk list; update lite/build/pack.mjs');
  const S = Object.fromEntries(MESH_STREAMS.map((k) => [k, new Bytes()]));
  const wr = (lo, hi, z) => { if (z < 255) return lo.push(z); lo.push(255); z -= 255; while (z > 127) { hi.push((z & 127) | 128); z >>>= 7; } hi.push(z); };
  const PS = [S.px, S.py, S.pz], AS = [S.a0, S.a1, S.a2, S.a3, S.a4, S.a5];
  const AQ = [8, 8, 1, 16, 4, 4];
  const stats = (report.regions = {});

  const one = (M, pol, st) => {
    M = reorder(M);
    const nv = M.pos.length / 3, I = M.idx, q = pol.q;
    // shared world lattice per region keeps chunk seams closed
    const G = Int32Array.from(M.pos, (v) => Math.round(v / q)), g0 = [1e9, 1e9, 1e9], g1 = [-1e9, -1e9, -1e9];
    for (let i = 0; i < G.length; i++) { const k = i % 3; if (G[i] < g0[k]) g0[k] = G[i]; if (G[i] > g1[k]) g1[k] = G[i]; }
    for (let i = 0; i < G.length; i++) G[i] -= g0[i % 3];
    const A = Int32Array.from(M.attr, (v, i) => Math.min(255, Math.round(v / AQ[i % 6])));
    let next = 0;
    for (let i = 0; i < I.length; i++) { if (I[i] === next) { wr(S.idx, S.idxHi, 0); next++; } else wr(S.idx, S.idxHi, next - I[i]); }
    forEachNewVertex(I, nv, (v, a, b, c) => {
      for (let k = 0; k < 3; k++) {
        const p = c >= 0 ? G[a * 3 + k] + G[b * 3 + k] - G[c * 3 + k] : b >= 0 ? (G[a * 3 + k] + G[b * 3 + k]) >> 1 : a >= 0 ? G[a * 3 + k] : 0;
        wr(PS[k], S.pHi, zz(G[v * 3 + k] - p));
      }
      for (let k = 0; k < 6; k++) {
        const p = k === 4 || k === 5 ? (a >= 0 ? A[a * 6 + k] : 0) : b >= 0 ? (A[a * 6 + k] + A[b * 6 + k]) >> 1 : a >= 0 ? A[a * 6 + k] : 0;
        let r = (A[v * 6 + k] - p) & 255; if (r > 127) r -= 256;
        AS[k].push(zz(r) & 255);
      }
    });
    st.tris += I.length / 3; st.verts += nv;
    return { nv, nt: I.length / 3, o: g0.map((g) => +(g * q).toFixed(4)), ext: g0.map((g, k) => +((g1[k] - g) * q).toFixed(4)), q, aq: AQ, b: M.b, crease: 0.8 };
  };

  const chunks = [];
  for (const ch of data.meta.chunks) {
    const pol = policy(ch.r, ch), st = (stats[ch.r] ||= { src: 0, tris: 0, verts: 0 });
    const M = readMesh(data, ch.hi); st.src += M.idx.length / 3;
    const { r, hi, lo, ...extra } = ch;
    chunks.push({ r, extra, hi: one(M, pol, st), lo: pol.lo && lo ? one(readMesh(data, lo), pol, st) : null });
  }
  const C = new Container(), streams = {}; report.streams = {};
  for (const k of MESH_STREAMS) { streams[k] = C.add(S[k].out()); if (report.detail) report.streams[k] = Math.round(zlib.deflateRawSync(S[k].out()).length / 1024); }
  const { chunks: _, ...meta } = data.meta;
  return C.finish({ meta, streams, chunks });
}
