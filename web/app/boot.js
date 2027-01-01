(async () => {
  const V = 'e39d542be2', sw = navigator.serviceWorker;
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
  for (const src of ["./src/modules/gameplay-touch/preboot.js","./src/intro/intro.js","./src/main.js"]) {
    const s = document.createElement('script');
    s.type = 'module'; s.async = false; s.src = src;
    s.onerror = () => { window.__hogwartsFatal = 'Failed to load ' + src.slice(2); document.getElementById('bootmsg').textContent = window.__hogwartsFatal; };
    document.body.append(s);
  }
})();
