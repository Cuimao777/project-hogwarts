// Tiny zero-dependency static server for PROJECT HOGWARTS.
// Usage: node tools/server.mjs [--port 8740] [--open]
import http from 'node:http';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';
import crypto from 'node:crypto';
import os from 'node:os';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const PORT_MIN = 8740;
export const PORT_MAX = 8799;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.wgsl': 'text/plain; charset=utf-8',
  '.glsl': 'text/plain; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/plain; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.wasm': 'application/wasm',
  '.bin': 'application/octet-stream',
  '.wav': 'audio/wav',
  '.ogg': 'audio/ogg',
  '.mp3': 'audio/mpeg',
  '.mp4': 'video/mp4',
  '.m4a': 'audio/mp4',
  '.webm': 'video/webm',
  '.opus': 'audio/ogg',
  '.aac': 'audio/aac',
  '.ttf': 'font/ttf',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
};

/** Discover modules: every src/modules/<name>/index.js is a module. */
export async function discoverModules(root = ROOT) {
  const dir = path.join(root, 'src', 'modules');
  let entries = [];
  try { entries = await fsp.readdir(dir, { withFileTypes: true }); } catch { return []; }
  const out = [];
  for (const e of entries) {
    if (!e.isDirectory() || e.name.startsWith('_') || e.name.startsWith('.')) continue;
    if (fs.existsSync(path.join(dir, e.name, 'index.js'))) out.push(e.name);
  }
  return out.sort();
}

// ---- content hashes of sources, used to invalidate cached generated data ----
// The pre-baked cache lives in src/engine/baked/ and is written only by src/engine/tools/bake-cache.mjs.
const SRC = path.join(ROOT, 'src');
export const BAKE_DIR = path.join(SRC, 'engine', 'baked');
const IMPORT_RE = /(?:\bfrom\s*|\bimport\s*\(?\s*|new URL\(\s*)['"](\.{1,2}\/[^'"\n]+)['"]/g;
const DYN_RE = /\bimport\(\s*[`'"](\.{1,2}\/[^`'"$\n]*)(?:\$\{|['"]\s*\+)/g;
const MEMO = path.join(os.tmpdir(), 'hogwarts-hashes3-' + crypto.createHash('sha1').update(ROOT).digest('hex').slice(0, 10) + '.json');
let fileHashes = null, memoDirty = false; // rel -> [size, mtime, hash, imports[]]
const relOf = (abs) => path.relative(SRC, abs).replace(/\\/g, '/');
function memo() {
  if (!fileHashes) { try { fileHashes = new Map(Object.entries(JSON.parse(fs.readFileSync(MEMO, 'utf8')))); } catch { fileHashes = new Map(); } }
  return fileHashes;
}
function saveMemo() { if (!memoDirty) return; memoDirty = false; try { fs.writeFileSync(MEMO, JSON.stringify(Object.fromEntries(fileHashes))); } catch {} }
function fileInfo(abs, scan) {
  if (scan?.has(abs)) return scan.get(abs);
  let f = null;
  try {
    const st = fs.statSync(abs);
    if (st.isFile()) {
      const rel = relOf(abs), M = memo();
      f = M.get(rel);
      if (!f || f[0] !== st.size || f[1] !== st.mtimeMs) {
        let buf = fs.readFileSync(abs); const imports = [];
        if (/\.m?js$/.test(abs)) {
          const text = buf.toString('utf8').replace(/\r\n/g, '\n');
          buf = text;
          for (const m of text.matchAll(IMPORT_RE)) imports.push(relOf(path.resolve(path.dirname(abs), m[1])));
          // computed imports: depend on the whole folder they point into
          for (const m of text.matchAll(DYN_RE)) imports.push(relOf(path.resolve(path.dirname(abs), m[1].replace(/[^/]*$/, '') || '.')) + '/');
        }
        f = [st.size, st.mtimeMs, crypto.createHash('sha1').update(buf).digest('hex'), imports];
        M.set(rel, f); memoDirty = true;
      }
    } else if (st.isDirectory()) f = 'dir';
  } catch { f = null; }
  scan?.set(abs, f);
  return f;
}
function listTree(dir, scan, out = []) {
  if (dir === BAKE_DIR) return out;
  let entries;
  try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return out; }
  entries.sort((a, b) => (a.name < b.name ? -1 : 1));
  for (const e of entries) {
    const abs = path.join(dir, e.name);
    if (e.isDirectory()) listTree(abs, scan, out);
    else if (Array.isArray(fileInfo(abs, scan))) out.push(abs);
  }
  return out;
}
function fingerprint(files, scan) {
  const h = crypto.createHash('sha1');
  for (const f of files) { const i = fileInfo(f, scan); if (Array.isArray(i)) h.update(`${relOf(f)}:${i[2]};`); }
  return h.digest('hex').slice(0, 16);
}
/** Hash of the given files or folders under src/ together with everything they import. */
export async function scopeHash(scope, scan = new Map()) {
  const seen = new Set(), todo = [];
  for (const s of String(scope).split(',').filter(Boolean)) {
    const abs = path.resolve(SRC, s);
    if (!abs.startsWith(SRC + path.sep)) return null;
    const i = fileInfo(abs, scan);
    if (!i) return null;
    if (i === 'dir') todo.push(...listTree(abs, scan)); else todo.push(abs);
  }
  while (todo.length) {
    const f = todo.pop();
    if (seen.has(f) || !f.startsWith(SRC + path.sep)) continue;
    seen.add(f);
    const i = fileInfo(f, scan);
    if (Array.isArray(i)) for (const d of i[3]) { if (d.endsWith('/')) todo.push(...listTree(path.join(SRC, d), scan)); else todo.push(path.join(SRC, d)); }
  }
  saveMemo();
  return fingerprint([...seen].sort(), scan);
}

let bakeSink = null;
export function enableBake(sink) { bakeSink = sink; }
function bakedIndex() {
  try { const j = JSON.parse(fs.readFileSync(path.join(BAKE_DIR, 'index.json'), 'utf8')); return j && j.entries && typeof j.entries === 'object' ? j.entries : null; } catch { return null; }
}

export async function sourceVersions() {
  const scan = new Map();
  const out = { core: fingerprint([...listTree(path.join(SRC, 'engine'), scan), ...listTree(path.join(SRC, 'world'), scan)], scan) };
  for (const id of await discoverModules()) out[id] = fingerprint(listTree(path.join(SRC, 'modules', id), scan), scan);
  const entries = {}, scopes = {};
  for (const [id, e] of Object.entries(bakedIndex() || {})) {
    if (!e || typeof e.file !== 'string' || !/^[\w.-]+$/.test(e.file) || !fs.existsSync(path.join(BAKE_DIR, e.file))) continue;
    entries[id] = e;
    if (e.scope && !(e.scope in scopes)) scopes[e.scope] = await scopeHash(e.scope, scan);
  }
  saveMemo();
  out.__baked = { entries, scopes, write: !!bakeSink };
  return out;
}

async function listDir(rel) {
  const abs = safeResolve(rel);
  if (!abs) return null;
  try {
    const entries = await fsp.readdir(abs, { withFileTypes: true });
    return entries.map((e) => ({ name: e.name, dir: e.isDirectory() }));
  } catch { return []; }
}

function safeResolve(rel) {
  const abs = path.resolve(ROOT, '.' + path.sep + rel.replace(/^[/\\]+/, ''));
  if (abs !== ROOT && !abs.startsWith(ROOT + path.sep)) return null;
  return abs;
}

function handler(req, res) {
  handle(req, res).catch((err) => {
    res.writeHead(500, { 'content-type': 'text/plain' });
    res.end(String(err));
  });
}

async function handle(req, res) {
  const url = new URL(req.url, 'http://localhost');
  let pathname;
  try { pathname = decodeURIComponent(url.pathname); } catch { res.writeHead(400); res.end(); return; }
  const json = (obj, code = 200) => {
    res.writeHead(code, { 'content-type': MIME['.json'], 'cache-control': 'no-store' });
    res.end(JSON.stringify(obj));
  };

  if (pathname === '/__hogwarts') return json({ app: 'project-hogwarts', root: ROOT });
  if (pathname === '/__modules') return json(await discoverModules());
  if (pathname === '/__versions') return json(url.searchParams.has('scope') ? { hash: await scopeHash(url.searchParams.get('scope')) } : await sourceVersions());
  if (pathname === '/__bake' && req.method === 'POST' && bakeSink) {
    const chunks = [];
    for await (const c of req) chunks.push(c);
    return json(await bakeSink(Object.fromEntries(url.searchParams), Buffer.concat(chunks)));
  }
  if (pathname === '/__list') {
    const l = await listDir(url.searchParams.get('dir') || '');
    return l ? json(l) : json({ error: 'forbidden' }, 403);
  }
  if (pathname === '/__save' && req.method === 'POST') {
    // Save a screenshot from the page into captures/ only.
    const name = (url.searchParams.get('name') || `shot-${Date.now()}.png`).replace(/[^\w.\-/]/g, '_');
    const base = path.join(ROOT, 'captures');
    const abs = path.resolve(base, name);
    if (!abs.startsWith(base + path.sep)) return json({ error: 'forbidden' }, 403);
    const chunks = [];
    for await (const c of req) chunks.push(c);
    await fsp.mkdir(path.dirname(abs), { recursive: true });
    await fsp.writeFile(abs, Buffer.concat(chunks));
    return json({ saved: abs });
  }
  if (pathname === '/favicon.ico') { res.writeHead(204); res.end(); return; }
  if (pathname === '/') pathname = '/index.html';
  const abs = safeResolve(pathname);
  if (!abs) { res.writeHead(403); res.end('forbidden'); return; }
  let st;
  try { st = await fsp.stat(abs); } catch { res.writeHead(404, { 'content-type': 'text/plain' }); res.end('not found: ' + pathname); return; }
  if (st.isDirectory()) { res.writeHead(404); res.end(); return; }
  const headers = {
    'content-type': MIME[path.extname(abs).toLowerCase()] || 'application/octet-stream',
    'content-length': st.size,
    'cache-control': 'no-store',
    'accept-ranges': 'bytes',
  };
  const range = parseRange(req.headers.range, st.size);
  if (range === false) {
    res.writeHead(416, { 'content-range': `bytes */${st.size}`, 'accept-ranges': 'bytes', 'cache-control': 'no-store' });
    res.end(); return;
  }
  if (range) {
    headers['content-range'] = `bytes ${range.start}-${range.end}/${st.size}`;
    headers['content-length'] = range.end - range.start + 1;
  }
  res.writeHead(range ? 206 : 200, headers);
  if (req.method === 'HEAD') { res.end(); return; }
  const stream = fs.createReadStream(abs, range || {});
  stream.on('error', () => res.destroy()).pipe(res);
  res.on('close', () => stream.destroy());
}

/** Single byte range. Returns {start, end}, false when unsatisfiable, or null to serve the whole file. */
function parseRange(h, size) {
  const m = h && /^bytes=\s*(\d*)\s*-\s*(\d*)\s*$/.exec(h);
  if (!m || (m[1] === '' && m[2] === '')) return null;
  if (m[1] === '') {
    const n = Number(m[2]);
    return n === 0 || size === 0 ? false : { start: Math.max(0, size - n), end: size - 1 };
  }
  const start = Number(m[1]), end = m[2] === '' ? size - 1 : Math.min(Number(m[2]), size - 1);
  if (m[2] !== '' && Number(m[2]) < start) return null;
  return start >= size ? false : { start, end };
}

function tryListen(port, host) {
  return new Promise((resolve, reject) => {
    const server = http.createServer(handler);
    server.once('error', reject);
    server.listen({ port, host, exclusive: true }, () => {
      server.removeListener('error', reject);
      resolve(server);
    });
  });
}

/** Start the server on the first free port in [8740, 8799]. */
export async function startServer({ port, random = false, host = '127.0.0.1' } = {}) {
  const ports = [];
  for (let p = PORT_MIN; p <= PORT_MAX; p++) ports.push(p);
  if (random) ports.sort(() => Math.random() - 0.5);
  if (port) ports.unshift(Number(port));
  for (const p of ports) {
    try {
      const server = await tryListen(p, host);
      return {
        server, port: p, url: `http://${host}:${p}/`,
        close: () => new Promise((r) => { server.closeAllConnections?.(); server.close(() => r()); }),
      };
    } catch (e) {
      if (e.code !== 'EADDRINUSE' && e.code !== 'EACCES') throw e;
    }
  }
  throw new Error(`No free port in ${PORT_MIN}-${PORT_MAX}`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const i = args.indexOf('--port');
  const s = await startServer({ port: i >= 0 ? args[i + 1] : undefined });
  console.log(`PROJECT HOGWARTS running at ${s.url}`);
  console.log('Press Ctrl+C to stop.');
  if (args.includes('--open')) {
    const cmd = process.platform === 'win32' ? ['cmd', ['/c', 'start', '', s.url]] : ['xdg-open', [s.url]];
    spawn(cmd[0], cmd[1], { stdio: 'ignore', detached: true }).unref();
  }
}
