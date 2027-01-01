// Container for baked terrain data: gzip([u32 headerLen][json header][chunks]).
// 16-bit grids are stored as gradient-predicted residuals split into byte planes.

export function encode16(q, n) {
  const N = n * n, out = new Uint8Array(N * 2);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const k = j * n + i;
    const a = i ? q[k - 1] : j ? q[k - n] : 0, b = j ? q[k - n] : a, c = i && j ? q[k - n - 1] : b;
    let p = a + b - c; const lo = Math.min(a, b), hi = Math.max(a, b); p = p < lo ? lo : p > hi ? hi : p;
    let r = (q[k] - p) & 0xffff; if (r > 32767) r -= 65536;
    const z = ((r << 1) ^ (r >> 31)) & 0xffff;
    out[k] = z & 255; out[N + k] = z >> 8;
  }
  return out;
}
export function decode16(src, n) {
  const N = n * n, q = new Uint16Array(N);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const k = j * n + i;
    const a = i ? q[k - 1] : j ? q[k - n] : 0, b = j ? q[k - n] : a, c = i && j ? q[k - n - 1] : b;
    let p = a + b - c; const lo = a < b ? a : b, hi = a < b ? b : a; p = p < lo ? lo : p > hi ? hi : p;
    const z = src[k] | (src[N + k] << 8);
    q[k] = (p + ((z >>> 1) ^ -(z & 1))) & 0xffff;
  }
  return q;
}

export function pack(entries, meta = {}) {
  const chunks = [], index = []; let off = 0;
  for (const e of entries) {
    let bytes, info = { name: e.name, n: e.n, type: e.type };
    if (e.type === 'h16') {
      let lo = Infinity, hi = -Infinity; for (const v of e.data) { if (v < lo) lo = v; if (v > hi) hi = v; }
      const step = e.step || (hi - lo) / 65535 || 1;
      const q = new Uint16Array(e.data.length); for (let i = 0; i < q.length; i++) q[i] = Math.max(0, Math.min(65535, Math.round((e.data[i] - lo) / step)));
      bytes = encode16(q, e.n); info.lo = lo; info.step = step;
    } else if (e.type === 'u8') {
      bytes = new Uint8Array(e.data.length); for (let i = 0; i < bytes.length; i++) { const v = e.data[i]; bytes[i] = v <= 0 ? 0 : v >= 1 ? 255 : Math.round(v * 255); }
    } else { bytes = new Uint8Array(e.data.buffer, e.data.byteOffset, e.data.byteLength); }
    info.off = off; info.len = bytes.length; off += bytes.length; index.push(info); chunks.push(bytes);
  }
  const head = new TextEncoder().encode(JSON.stringify({ meta, index }));
  const pad = (4 - ((head.length + 4) % 4)) % 4;
  const out = new Uint8Array(4 + head.length + pad + off);
  new DataView(out.buffer).setUint32(0, head.length + pad, true);
  out.set(head, 4); out.fill(32, 4 + head.length, 4 + head.length + pad);
  let o = 4 + head.length + pad; for (const c of chunks) { out.set(c, o); o += c.length; }
  return out;
}

export function unpack(buf) {
  const u8 = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  const hl = new DataView(u8.buffer, u8.byteOffset).getUint32(0, true);
  const { meta, index } = JSON.parse(new TextDecoder().decode(u8.subarray(4, 4 + hl)));
  const base = 4 + hl, out = { meta };
  for (const e of index) {
    const src = u8.subarray(base + e.off, base + e.off + e.len);
    if (e.type === 'h16') { const q = decode16(src, e.n), f = new Float32Array(q.length); for (let i = 0; i < q.length; i++) f[i] = e.lo + q[i] * e.step; out[e.name] = f; }
    else if (e.type === 'u8') out[e.name] = src;
    else if (e.type === 'f32') out[e.name] = new Float32Array(src.slice().buffer);
    else if (e.type === 'u32') out[e.name] = new Uint32Array(src.slice().buffer);
    else if (e.type === 'u16') out[e.name] = new Uint16Array(src.slice().buffer);
    else if (e.type === 'i16') out[e.name] = new Int16Array(src.slice().buffer);
    else out[e.name] = src;
  }
  return out;
}

const early = new Map();
/** Start fetching a cache ahead of need; the next fetchCache for the same url collects it. */
export function prefetchCache(url) { const p = load(url); p.catch(() => {}); early.set(String(url), p); }
export function fetchCache(url) {
  const k = String(url), p = early.get(k);
  if (p) { early.delete(k); return p; }
  return load(url);
}
const HOSTED = {"cliffs.bin":"/__cursor/assets/terrain/cliffs-3045a9a768.bin","leaves.bin":"/__cursor/assets/terrain/leaves-308021926d.bin","terrain.bin":"/__cursor/assets/terrain/terrain-c82d67e63c.bin"};
async function load(url) {
  const r = await fetch(HOSTED[String(url).split('/').pop()] || url);
  if (!r.ok) throw new Error(`cache ${url}: ${r.status}`);
  const buf = await r.arrayBuffer(), b = new Uint8Array(buf);
  // A host that marks the file as gzip-encoded makes the browser unpack it first.
  if (b[0] !== 0x1f || b[1] !== 0x8b) return unpack(buf);
  const ds = new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'));
  return unpack(await new Response(ds).arrayBuffer());
}

/** Fingerprint of the base terrain so a stale cache is detected. */
export function fingerprint(T) {
  let s = 0;
  for (let i = 0; i < 64; i++) s += T.baseHeightAt(((i * 7919) % 6000) - 3000, ((i * 104729) % 6000) - 3000) * (i + 1);
  for (let i = 0; i < 16; i++) s += T.baseHeightAt(-200 + i * 31, 60 - i * 7);
  return Math.round(s);
}
