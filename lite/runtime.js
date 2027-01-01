// Module runtime, virtual file system and worker shim for the single-file build.
// Classic script: the same text is prepended to every worker.
(function (G) {
  'use strict';
  const ORIGIN = 'https://hogwarts.lite';
  const defs = [], paths = [], cache = [], byPath = new Map();
  const R = (G.__lite = { ORIGIN, files: {}, workers: {}, modules: [], versions: {}, hooks: {}, missing: [], stats: { workers: 0 } });

  G.__$g = (x, k, get) => Object.defineProperty(x, k, { get, enumerable: true, configurable: true });
  const starred = new WeakMap();
  G.__$s = (x, from, settle) => {
    let own = starred.get(x); if (!own) starred.set(x, (own = new Map()));
    for (const k of Object.keys(from)) {
      if (k === 'default') continue;
      const mine = own.get(k) === from;
      if (!mine && Object.prototype.hasOwnProperty.call(x, k)) continue;
      own.set(k, from);
      const d = Object.getOwnPropertyDescriptor(from, k);
      if (settle && d && 'value' in d) Object.defineProperty(x, k, { value: d.value, enumerable: true, configurable: true, writable: true });
      else if (!mine) G.__$g(x, k, () => from[k]);
    }
  };

  /** Resolve a specifier or URL to a project-relative path, or null when it points elsewhere. */
  function toPath(u, base) {
    let s = String(u && u.url !== undefined && !(u instanceof URL) ? u.url : u);
    let url;
    try {
      if (s.startsWith(ORIGIN)) url = new URL(s);
      else if (/^[a-z][a-z0-9+.-]*:/i.test(s)) return null;
      else url = new URL(s, base || ORIGIN + '/index.html');
    } catch { return null; }
    return url;
  }
  const rel = (url) => decodeURIComponent(url.pathname.slice(1));
  R.path = (u) => { const url = toPath(u); return url ? rel(url) : null; };

  function req(id) {
    let c = cache[id];
    if (c) { if (c.err) throw c.err; return c.p || c.x; }
    c = cache[id] = { x: {} };
    const href = ORIGIN + '/' + paths[id];
    const meta = {
      url: href,
      resolve: (s) => new URL(s, href).href,
      imp: (s) => new Promise((res) => {
        const url = toPath(s, href), i = url ? byPath.get(rel(url)) : undefined;
        if (i === undefined) { R.missing.push(String(s)); throw new TypeError(`Failed to fetch dynamically imported module: ${s}`); }
        res(req(i));
      }),
    };
    try {
      const r = defs[id](c.x, req, meta);
      if (r && typeof r.then === 'function') { c.p = r.then(() => { c.p = null; return c.x; }, (e) => { c.err = e; throw e; }); return c.p; }
    } catch (e) { c.err = e; throw e; }
    return c.x;
  }
  R.define = (table) => { for (const [id, p, fn] of table) { defs[id] = fn; paths[id] = p; byPath.set(p, id); } };
  R.load = (p) => { const i = byPath.get(p); if (i === undefined) throw new Error('module not bundled: ' + p); return req(i); };

  // ---------------------------------------------------------------- embedded data
  function b64(s) {
    if (Uint8Array.fromBase64) return Uint8Array.fromBase64(s);
    const bin = atob(s), out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }
  R.gunzip = async (bytes) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
  /** Compressed bytes of an embedded blob. */
  R.blob = (name) => {
    const el = G.document && G.document.getElementById('lite-' + name);
    if (!el) return null;
    const b = b64(el.textContent.trim()); el.remove(); return b;
  };

  // ---------------------------------------------------------------- fetch
  const realFetch = G.fetch && G.fetch.bind(G);
  const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json' } });
  G.fetch = async function (input, init) {
    const url = toPath(input);
    if (!url) {
      const s = String(input && input.url !== undefined ? input.url : input);
      if (/^(blob|data):/i.test(s)) return realFetch(input, init);
      throw new TypeError('Network access is disabled in the standalone build: ' + s);
    }
    const p = rel(url);
    if (p === '__modules') return json(R.modules);
    if (p === '__versions') return json(R.versions);
    if (p === '__hogwarts') return json({ app: 'project-hogwarts', lite: true });
    if (p === '__list') {
      const dir = (url.searchParams.get('dir') || '').replace(/^\/+|\/+$/g, '') + '/', seen = new Map();
      for (const f of [...byPath.keys(), ...Object.keys(R.files)]) if (f.startsWith(dir)) { const rest = f.slice(dir.length), k = rest.indexOf('/'); seen.set(k < 0 ? rest : rest.slice(0, k), k >= 0); }
      return json([...seen].map(([name, dir]) => ({ name, dir })));
    }
    if (p === '__save') return json({ error: 'no server' }, 404); // the engine falls back to a download
    const f = R.files[p];
    if (f) {
      const body = typeof f === 'function' ? await f() : f.body;
      return new Response(init && init.method === 'HEAD' ? null : body, { headers: { 'content-type': f.type || 'application/octet-stream' } });
    }
    if (byPath.has(p)) return new Response('', { headers: { 'content-type': 'text/javascript' } });
    R.missing.push(p);
    return new Response('not found: ' + p, { status: 404 });
  };

  // ---------------------------------------------------------------- workers
  const RealWorker = G.Worker;
  if (RealWorker && G.document) {
    const urls = {};
    class LiteWorker extends RealWorker {
      constructor(src, opts) {
        const url = toPath(src), p = url && rel(url);
        if (p && R.workers[p]) {
          urls[p] ||= URL.createObjectURL(new Blob([R.workers[p]], { type: 'text/javascript' }));
          super(urls[p], { name: (opts && opts.name) || p });
          R.stats.workers++;
        } else if (p) throw new Error('worker not bundled: ' + p);
        else super(src, opts);
      }
    }
    G.Worker = LiteWorker;
  }
})(globalThis);
