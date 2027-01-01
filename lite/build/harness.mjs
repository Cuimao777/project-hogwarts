// Drives the built file over file:// in headless Chrome.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { launchBrowser } from '../../tools/browser.mjs';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function open({ file = 'dist/hogwarts-lite.html', width = 1600, height = 900, query = '', init, wait = true, quiet = false } = {}) {
  const b = await launchBrowser({ width, height });
  const requests = [];
  await b.send('Network.enable');
  b.on('Network.requestWillBeSent', (p) => { const u = p.request.url; if (!/^(data|blob|about):/.test(u)) requests.push(u); });
  if (!quiet) b.onLog = (l) => { if (l.level !== 'log' && l.level !== 'info' && l.level !== 'debug') console.log(`  [${l.level}] ${l.text.slice(0, 600)}`); };
  if (init) await b.send('Page.addScriptToEvaluateOnNewDocument', { source: init });
  const url = pathToFileURL(path.resolve(ROOT, file)).href + (query ? '?' + query : '');
  const t0 = Date.now();
  await b.goto(url);
  const H = {
    b, url, requests, loadMs: 0,
    ev: (fn, ...a) => b.eval(typeof fn === 'string' ? fn : `(${fn})(...${JSON.stringify(a)})`),
    async shot(out, q = 90) { const f = path.resolve(ROOT, out); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, await b.screenshot({ format: out.endsWith('.png') ? 'png' : 'jpeg', quality: q })); return out; },
    async mouse(type, x, y, o = {}) { await b.send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1, ...o }); },
    async clickAt(x, y, button = 'left') {
      const buttons = button === 'left' ? 1 : 2;
      await H.mouse('mouseMoved', x, y, { button: 'none' });
      await H.mouse('mousePressed', x, y, { button, buttons }); await sleep(40);
      await H.mouse('mouseReleased', x, y, { button, buttons: 0 }); await sleep(60);
    },
    async drag(x0, y0, x1, y1, button = 'left', steps = 12) {
      const buttons = button === 'left' ? 1 : 2;
      await H.mouse('mouseMoved', x0, y0, { button: 'none' });
      await H.mouse('mousePressed', x0, y0, { button, buttons });
      for (let i = 1; i <= steps; i++) { await H.mouse('mouseMoved', x0 + ((x1 - x0) * i) / steps, y0 + ((y1 - y0) * i) / steps, { button, buttons }); await sleep(25); }
      await H.mouse('mouseReleased', x1, y1, { button, buttons: 0 }); await sleep(60);
    },
    async rect(id) {
      const r = await H.ev((id) => { const e = document.querySelector(`[data-id="${id}"]`); if (!e) return null; e.scrollIntoView({ block: 'nearest' }); const q = e.getBoundingClientRect(); return { x: q.left, y: q.top, w: q.width, h: q.height }; }, id);
      if (!r || !r.w) throw new Error('control not visible: ' + id);
      return r;
    },
    async click(id) { const r = await H.rect(id); await H.clickAt(r.x + r.w / 2, r.y + r.h / 2); },
    async slide(id, f) { const r = await H.rect(id); await H.clickAt(r.x + 6 + (r.w - 12) * f, r.y + r.h / 2); },
    async key(code, hold = 50, mods = 0) {
      const key = code.startsWith('Key') ? code.slice(3).toLowerCase() : code.startsWith('Digit') ? code.slice(5) : code === 'Space' ? ' ' : code === 'Slash' ? '/' : code;
      const vk = code.startsWith('Key') || code.startsWith('Digit') ? code.slice(-1).charCodeAt(0) : { Space: 32, Tab: 9, Escape: 27, Slash: 191, F3: 114 }[code] || 0;
      await b.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', code, key, windowsVirtualKeyCode: vk, modifiers: mods });
      await sleep(hold);
      await b.send('Input.dispatchKeyEvent', { type: 'keyUp', code, key, windowsVirtualKeyCode: vk, modifiers: mods });
      await sleep(40);
    },
    errors: () => b.logs.filter((l) => l.level === 'error' || l.level === 'exception'),
    close: () => b.close(),
  };
  if (wait) {
    for (;;) {
      const st = await b.eval('window.hogwarts ? window.hogwarts.status : (window.__hogwartsFatal ? "error" : "none")').catch(() => 'none');
      if (st === 'ready') break;
      if (st === 'error') { const f = await b.eval('window.__hogwartsFatal || window.hogwarts.fatal'); await b.close(); throw new Error('boot failed: ' + f); }
      if (Date.now() - t0 > 180000) { await b.close(); throw new Error('boot timed out'); }
      await sleep(200);
    }
    H.loadMs = Date.now() - t0;
  }
  return H;
}
