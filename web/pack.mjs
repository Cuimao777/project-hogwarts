// The host answers a burst of several hundred requests with 429, and one missing module fails the whole
// import graph. So the hosted game downloads src/ as one file and a service worker serves it back at the
// original paths, which keeps import.meta.url and module workers working without a bundler.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

// The worker is only registered with this query, so it reads the pack that matches its own release.
const SW = `const V = new URL(location.href).searchParams.get('v');
const NAME = 'hogwarts-src-' + V;
self.addEventListener('install', (e) => e.waitUntil((async () => {
  const r = await fetch('/pack/src-' + V + '.json');
  if (!r.ok) throw new Error('pack ' + r.status);
  const cache = await caches.open(NAME);
  await Promise.all(Object.entries(await r.json()).map(([p, body]) => cache.put(p, new Response(body, {
    headers: { 'content-type': p.endsWith('.json') ? 'application/json' : 'text/javascript; charset=utf-8' } }))));
  await self.skipWaiting();
})()));
self.addEventListener('activate', (e) => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith('hogwarts-src-') && k !== NAME) await caches.delete(k);
  await self.clients.claim();
})()));
self.addEventListener('message', (e) => { if (e.data === 'claim') self.clients.claim(); });
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url), m = e.request.method;
  if (u.origin !== location.origin || !u.pathname.startsWith('/src/') || (m !== 'GET' && m !== 'HEAD')) return;
  e.respondWith((async () => {
    const hit = await (await caches.open(NAME)).match(u.pathname);
    if (!hit) return fetch(e.request);
    return m === 'HEAD' ? new Response(null, { headers: hit.headers }) : hit;
  })());
});
`;

const boot = (version, scripts) => `(async () => {
  const V = '${version}', sw = navigator.serviceWorker;
  const ours = () => !!sw.controller && sw.controller.scriptURL.endsWith('?v=' + V);
  if (sw && !ours()) {
    try {
      const controlled = new Promise((ok) => sw.addEventListener('controllerchange', () => ours() && ok()));
      const reg = await sw.register('/sw.js?v=' + V, { updateViaCache: 'none' });
      const next = reg.installing || reg.waiting;
      const failed = new Promise((_, no) => next && next.addEventListener('statechange', () => next.state === 'redundant' && no(new Error('service worker install failed'))));
      // A forced reload leaves an active worker that does not control the page.
      if (reg.active && reg.active.scriptURL.endsWith('?v=' + V)) reg.active.postMessage('claim');
      if (!ours()) await Promise.race([controlled, failed]);
    } catch (e) { console.warn('[boot] loading files one by one', e); }
  }
  for (const src of ${JSON.stringify(scripts)}) {
    const s = document.createElement('script');
    s.type = 'module'; s.async = false; s.src = src;
    s.onerror = () => { window.__hogwartsFatal = 'Failed to load ' + src.slice(2); document.getElementById('bootmsg').textContent = window.__hogwartsFatal; };
    document.body.append(s);
  }
})();
`;

export function packSources(out) {
  const files = {};
  (function read(rel) {
    for (const e of fs.readdirSync(path.join(out, rel), { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1))) {
      const r = `${rel}/${e.name}`;
      if (e.isDirectory()) read(r);
      else if (/\.(js|json)$/.test(e.name)) files['/' + r] = fs.readFileSync(path.join(out, r), 'utf8');
    }
  })('src');
  const pack = JSON.stringify(files);
  const version = crypto.createHash('sha256').update(pack).update(SW).digest('hex').slice(0, 10);

  const scripts = [];
  const html = fs.readFileSync(path.join(out, 'play.html'), 'utf8')
    .replace(/<link rel="modulepreload"[^>]*>\r?\n/g, '')
    .replace(/<script type="module" src="(\.\/[^"]+)"[^>]*><\/script>\r?\n/g, (_, src) => (scripts.push(src), ''));
  if (!scripts.includes('./src/main.js')) throw new Error('play.html: src/main.js script not found');

  fs.mkdirSync(path.join(out, 'pack'));
  fs.writeFileSync(path.join(out, `pack/src-${version}.json`), pack);
  fs.writeFileSync(path.join(out, 'sw.js'), SW);
  fs.writeFileSync(path.join(out, 'boot.js'), boot(version, scripts));
  fs.writeFileSync(path.join(out, 'play.html'), html.replace('</body>', '<script src="./boot.js"></script>\n</body>'));
}
