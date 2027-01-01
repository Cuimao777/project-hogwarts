// Background painter shared by the room artwork sets. Also packs and unpacks cached pixels.
const views = (v, out = []) => { if (ArrayBuffer.isView(v)) out.push(v); else if (v && typeof v === 'object') for (const k in v) views(v[k], out); return out; };
const pipe = async (data, stream) => new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(stream)).arrayBuffer());

async function mapViews(v, fn) {
  if (ArrayBuffer.isView(v) || v?.z) return fn(v);
  if (Array.isArray(v)) return Promise.all(v.map((x) => mapViews(x, fn)));
  if (v && typeof v === 'object') { const o = {}; for (const k in v) o[k] = await mapViews(v[k], fn); return o; }
  return v;
}

self.onmessage = async (e) => {
  const { url, fn, calls, pack, unpack } = e.data;
  try {
    let out, ms = 0;
    if (pack) out = await mapViews(pack, async (v) => ({ z: await pipe(v, new CompressionStream('deflate-raw')) }));
    else if (unpack) out = await mapViews(unpack, (v) => pipe(v.z, new DecompressionStream('deflate-raw')));
    else {
      const mod = await import(url), t = performance.now();
      out = calls.map((c) => mod[fn](...c));
      ms = performance.now() - t;
    }
    self.postMessage({ out, ms }, [...new Set(views(out).map((v) => v.buffer))]);
  } catch (err) { self.postMessage({ out: null, err: String(err) }); }
};
