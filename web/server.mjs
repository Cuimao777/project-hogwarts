#!/usr/bin/env node
// Production server for the hosted site: X sign-in plus the static build in web/out.
//   node web/build.mjs && PORT=8080 node web/server.mjs
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import zlib from 'node:zlib';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { createAuth, readConfig, isGated } from './auth.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.jpg': 'image/jpeg', '.png': 'image/png',
  '.svg': 'image/svg+xml', '.bin': 'application/octet-stream', '.mp4': 'video/mp4', '.m4a': 'audio/mp4', '.txt': 'text/plain; charset=utf-8',
};
const PAGES = { '/': 'index.html', '/play': 'play.html', '/lite': 'lite.html' };
const SECURITY = { 'x-content-type-options': 'nosniff', 'referrer-policy': 'strict-origin-when-cross-origin', 'x-frame-options': 'SAMEORIGIN' };

export function createSite({ root = path.join(HERE, 'out'), env = process.env, fetch, log } = {}) {
  const cfg = readConfig(env), auth = createAuth(cfg, { fetch, log });
  // Every servable file is indexed up front; request paths are only ever looked up in this map.
  const files = new Map();
  (function index(dir, rel) {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const abs = path.join(dir, e.name), r = rel + e.name;
      if (e.isDirectory()) index(abs, r + '/');
      else if (e.isFile()) {
        const st = fs.statSync(abs), ext = path.extname(e.name).toLowerCase();
        files.set(r, { abs, size: st.size, type: MIME[ext] || 'application/octet-stream', zip: /^\.(html|m?js|css|json|svg|txt)$/.test(ext) && st.size > 1024,
          etag: '"' + crypto.createHash('sha1').update(`${r}:${st.size}:${st.mtimeMs}`).digest('base64url').slice(0, 16) + '"' });
      }
    }
  })(root, '');

  const originOf = (req) => {
    if (cfg.publicUrl) return cfg.publicUrl;
    const first = (h) => String(req.headers[h] || '').split(',')[0].trim();
    const host = first('x-forwarded-host') || first('host') || 'localhost';
    const proto = first('x-forwarded-proto') || (/^(localhost|127\.|\[::1\])/.test(host) ? 'http' : 'https');
    return `${proto === 'http' ? 'http' : 'https'}://${/^[\w.:[\]-]+$/.test(host) ? host : 'localhost'}`;
  };
  const send = (res, code, body, h = {}) => { res.writeHead(code, { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store', ...SECURITY, ...h }); res.end(body); };
  const relay = async (res, r) => {
    const h = { ...SECURITY };
    r.headers.forEach((v, k) => { if (k !== 'set-cookie') h[k] = v; });
    const c = r.headers.getSetCookie(); if (c.length) h['set-cookie'] = c;
    res.writeHead(r.status, h); res.end(Buffer.from(await r.arrayBuffer()));
  };

  async function handle(req, res) {
    if (!req.url.startsWith('/')) return send(res, 400, 'bad request');
    const url = new URL(originOf(req) + req.url.replace(/^\/+/, '/'));
    let p; try { p = decodeURIComponent(url.pathname); } catch { return send(res, 400, 'bad request'); }
    const headers = {};
    for (const k of ['cookie', 'origin']) if (req.headers[k]) headers[k] = req.headers[k];
    const method = ['GET', 'HEAD', 'POST'].includes(req.method) ? req.method : 'PUT';
    const wreq = new Request(url, { method, headers });

    if (p === '/healthz') return send(res, 200, 'ok');
    const a = await auth.handle(wreq);
    if (a) return relay(res, a);
    if (method !== 'GET' && method !== 'HEAD') return send(res, 405, 'method not allowed', { allow: 'GET, HEAD' });

    const rel = PAGES[p] || p.slice(1), f = files.get(rel);
    if (!f) return send(res, 404, 'not found');
    const gated = isGated('/' + rel);
    if (gated) { const g = await auth.guard(wreq); if (g) return relay(res, g); }

    const h = { ...SECURITY, 'content-type': f.type, etag: f.etag, 'accept-ranges': 'bytes', vary: 'accept-encoding',
      'cache-control': `${gated ? 'private' : 'public'}, ${/\.(mp4|m4a|jpg|bin)$/.test(rel) ? 'max-age=86400' : 'no-cache'}` };
    if (req.headers['if-none-match'] === f.etag) { res.writeHead(304, h); return res.end(); }

    const m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
    if (m && (m[1] || m[2])) {
      const start = m[1] === '' ? Math.max(0, f.size - +m[2]) : +m[1];
      const end = m[1] !== '' && m[2] !== '' ? Math.min(+m[2], f.size - 1) : f.size - 1;
      if (start > end || start >= f.size) return send(res, 416, '', { 'content-range': `bytes */${f.size}` });
      res.writeHead(206, { ...h, 'content-range': `bytes ${start}-${end}/${f.size}`, 'content-length': end - start + 1 });
      if (method === 'HEAD') return res.end();
      return pipe(fs.createReadStream(f.abs, { start, end }), res);
    }
    if (f.zip && /\bgzip\b/.test(req.headers['accept-encoding'] || '')) {
      f.gz ||= await new Promise((ok, no) => fs.readFile(f.abs, (e, b) => (e ? no(e) : zlib.gzip(b, { level: 6 }, (e2, z) => (e2 ? no(e2) : ok(z))))));
      res.writeHead(200, { ...h, 'content-encoding': 'gzip', 'content-length': f.gz.length });
      return res.end(method === 'HEAD' ? undefined : f.gz);
    }
    res.writeHead(200, { ...h, 'content-length': f.size });
    if (method === 'HEAD') return res.end();
    pipe(fs.createReadStream(f.abs), res);
  }
  const pipe = (s, res) => { s.on('error', () => res.destroy()); res.on('close', () => s.destroy()); s.pipe(res); };

  const server = http.createServer((req, res) => handle(req, res).catch((e) => { console.error(e); if (res.headersSent) res.destroy(); else send(res, 500, 'server error'); }));
  return { server, auth };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { server, auth } = createSite();
  const port = +process.env.PORT || 8080;
  server.listen(port, process.env.HOST || '0.0.0.0', () => {
    console.log(`PROJECT HOGWARTS on port ${port}`);
    if (!auth.configured) console.warn('X sign-in is not configured: set X_CLIENT_ID and X_CLIENT_SECRET.');
  });
}
