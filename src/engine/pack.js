// Binary serialisation for cached data: typed arrays, ArrayBuffers, Maps, Sets, plain objects and arrays,
// with shared references, undefined, NaN, infinities and -0 preserved. Throws on anything else (functions, class instances).

const TYPES = [Int8Array, Uint8Array, Uint8ClampedArray, Int16Array, Uint16Array, Int32Array, Uint32Array, Float32Array, Float64Array];
const MAGIC = 0x324b5048;

/** Fast 32-bit checksum over a byte range. */
export function checksum(u8, seed = 0x811c9dc5) {
  let h = seed >>> 0, i = 0;
  const n = u8.byteLength;
  if (u8.byteOffset % 4 === 0) {
    const w = new Uint32Array(u8.buffer, u8.byteOffset, n >>> 2);
    for (let k = 0; k < w.length; k++) { h = Math.imul(h ^ w[k], 0x01000193); h ^= h >>> 15; }
    i = w.length * 4;
  }
  for (; i < n; i++) h = Math.imul(h ^ u8[i], 0x01000193);
  return h >>> 0;
}
export function hashString(s) {
  let a = 0x811c9dc5, b = 0x9e3779b9;
  for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 0x01000193); b = Math.imul(b ^ c, 0x85ebca6b) ^ (b >>> 13); }
  return (a >>> 0).toString(36) + '.' + (b >>> 0).toString(36) + '.' + s.length.toString(36);
}

const plainNum = (v) => Number.isFinite(v) && (v !== 0 || 1 / v > 0);
const isLeaf = (v) => (typeof v === 'number' ? plainNum(v) : typeof v === 'string' || typeof v === 'boolean' || v === null);

// Encoding: leaves inline; arrays of leaves that occur once inline; other references as {"$": id}.
export function pack(value) {
  // count references so that singly used leaf arrays can be inlined
  const count = new Map();
  const visit = (v) => {
    if (v === null || typeof v !== 'object') return;
    const c = count.get(v);
    if (c) { count.set(v, c + 1); return; }
    count.set(v, 1);
    if (Array.isArray(v)) { for (let i = 0; i < v.length; i++) visit(v[i]); }
    else if (ArrayBuffer.isView(v) || v instanceof ArrayBuffer) return;
    else if (v instanceof Map) for (const [k, x] of v) { visit(k); visit(x); }
    else if (v instanceof Set) for (const x of v) visit(x);
    else for (const k of Object.keys(v)) visit(v[k]);
  };
  visit(value);
  const nodes = [], seen = new Map(), blobs = [];
  let size = 0;
  const blob = (u8) => { const off = size; blobs.push([off, u8]); size += (u8.byteLength + 7) & ~7; return off; };
  const enc = (v) => {
    switch (typeof v) {
      case 'string': case 'boolean': return v;
      case 'undefined': return { u: 1 };
      case 'number': return plainNum(v) ? v : { n: Object.is(v, -0) ? '-0' : String(v) };
      case 'object': break;
      default: throw new Error('pack: unsupported ' + typeof v);
    }
    if (v === null) return null;
    if (Array.isArray(v) && count.get(v) === 1) {
      let leaf = true;
      for (let i = 0; i < v.length; i++) if (!isLeaf(v[i])) { leaf = false; break; }
      if (leaf) return v;
    }
    let id = seen.get(v);
    if (id !== undefined) return { $: id };
    id = nodes.length; seen.set(v, id); nodes.push(null);
    let node;
    if (ArrayBuffer.isView(v)) {
      const t = TYPES.indexOf(v.constructor);
      if (t < 0) throw new Error('pack: unsupported view');
      node = [3, t, blob(new Uint8Array(v.buffer, v.byteOffset, v.byteLength)), v.length];
    } else if (v instanceof ArrayBuffer) node = [4, blob(new Uint8Array(v)), v.byteLength];
    else if (Array.isArray(v)) { const a = new Array(v.length); for (let i = 0; i < v.length; i++) a[i] = enc(v[i]); node = [0, a]; }
    else if (v instanceof Map) { const a = []; for (const [k, x] of v) a.push(enc(k), enc(x)); node = [5, a]; }
    else if (v instanceof Set) { const a = []; for (const x of v) a.push(enc(x)); node = [6, a]; }
    else {
      const p = Object.getPrototypeOf(v);
      if (p !== Object.prototype && p !== null) throw new Error('pack: unsupported object ' + (v.constructor?.name || ''));
      const o = {}; for (const k of Object.keys(v)) o[k] = enc(v[k]);
      node = [p === null ? 2 : 1, o];
    }
    nodes[id] = node;
    return { $: id };
  };
  const root = enc(value);
  const head = new TextEncoder().encode(JSON.stringify([root, nodes]));
  const start = (16 + head.length + 7) & ~7;
  const out = new Uint8Array(start + size);
  out.set(head, 16);
  for (const [off, b] of blobs) out.set(b, start + off);
  const H = new Uint32Array(out.buffer, 0, 4);
  H[0] = MAGIC; H[1] = head.length; H[2] = out.length; H[3] = checksum(out.subarray(16));
  return out;
}

export function unpack(buf) {
  const u8 = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  if (u8.byteLength < 16 || u8.byteOffset) throw new Error('unpack: bad buffer');
  const H = new Uint32Array(u8.buffer, 0, 4);
  if (H[0] !== MAGIC || H[2] !== u8.length) throw new Error('unpack: bad header');
  if (H[3] !== checksum(u8.subarray(16))) throw new Error('unpack: checksum mismatch');
  const [root, nodes] = JSON.parse(new TextDecoder().decode(u8.subarray(16, 16 + H[1])));
  const start = (16 + H[1] + 7) & ~7, ab = u8.buffer;
  const objs = new Array(nodes.length);
  for (let i = 0; i < nodes.length; i++) {
    const n = nodes[i];
    switch (n[0]) {
      case 0: case 1: objs[i] = n[1]; break;
      case 2: objs[i] = Object.assign(Object.create(null), n[1]); break;
      case 3: { // each array owns its buffer, as freshly generated data would
        const T = TYPES[n[1]], a = start + n[2], b = a + n[3] * T.BYTES_PER_ELEMENT;
        if (b > u8.length) throw new Error('unpack: range');
        objs[i] = new T(ab.slice(a, b)); break;
      }
      case 4: if (start + n[1] + n[2] > u8.length) throw new Error('unpack: range'); objs[i] = ab.slice(start + n[1], start + n[1] + n[2]); break;
      case 5: objs[i] = new Map(); break;
      case 6: objs[i] = new Set(); break;
      default: throw new Error('unpack: bad node');
    }
  }
  const dec = (v) => {
    if (v === null || typeof v !== 'object' || Array.isArray(v)) return v;
    if (v.$ !== undefined) { const o = objs[v.$]; if (o === undefined) throw new Error('unpack: bad ref'); return o; }
    if (v.u) return undefined;
    if (v.n === undefined) throw new Error('unpack: bad value');
    return v.n === '-0' ? -0 : Number(v.n);
  };
  for (let i = 0; i < nodes.length; i++) {
    const n = nodes[i], o = objs[i], a = n[1];
    if (n[0] === 0) { for (let k = 0; k < o.length; k++) { const x = o[k]; if (x !== null && typeof x === 'object') o[k] = dec(x); } }
    else if (n[0] === 1 || n[0] === 2) { for (const k in o) { const x = o[k]; if (x !== null && typeof x === 'object') o[k] = dec(x); } }
    else if (n[0] === 5) for (let k = 0; k < a.length; k += 2) o.set(dec(a[k]), dec(a[k + 1]));
    else if (n[0] === 6) for (const x of a) o.add(dec(x));
  }
  return dec(root);
}
