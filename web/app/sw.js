const V = new URL(location.href).searchParams.get('v');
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
