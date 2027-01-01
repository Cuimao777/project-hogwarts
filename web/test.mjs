#!/usr/bin/env node
// Checks the hosted build.  node web/build.mjs && node web/test.mjs [--browser] [--shots dir]
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createSite } from './server.mjs';

const args = process.argv.slice(2), shots = args.includes('--shots') ? args[args.indexOf('--shots') + 1] : null;
const ok = (m) => console.log('ok   ' + m);
const { server } = createSite();
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}`;
const get = (p, o) => fetch(base + p, o);

try {
  for (const p of ['/', '/play.html', '/lite.html', '/src/main.js', '/src/hosted.js', '/media/og.jpg']) assert.equal((await get(p, { method: 'HEAD' })).status, 200, p);
  assert.equal((await get('/media/trailer.mp4', { headers: { range: 'bytes=0-99' } })).status, 206);
  for (const p of ['/package.json', '/web/server.mjs', '/..%2fserver.mjs', '/src/..%2f..%2fserver.mjs']) assert.equal((await get(p)).status, 404, p);
  const html = await (await get('/play.html')).text();
  for (const m of html.matchAll(/(?:href|src)="\.\/([^"]+)"/g)) assert.equal((await get('/' + m[1], { method: 'HEAD' })).status, 200, m[1]);
  ok('all pages and referenced files are served');

  if (args.includes('--browser')) {
    const { launchBrowser } = await import('../tools/browser.mjs');
    const sleep = (ms) => new Promise((s) => setTimeout(s, ms));
    const b = await launchBrowser({ width: 1280, height: 720 });
    const shot = async (nm) => { if (shots) { fs.mkdirSync(shots, { recursive: true }); fs.writeFileSync(path.join(shots, nm + '.jpg'), await b.screenshot({ format: 'jpeg', quality: 85 })); } };
    const until = async (e, ms = 10000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await b.eval(e).catch(() => false)) return; await sleep(200); } throw new Error('timeout: ' + e); };
    try {
      await b.goto(base + '/'); await until(`!!document.querySelector('.card.rec')`); await sleep(400); await shot('home');
      await b.eval(`document.getElementById('lang').click()`); assert.match(await b.eval(`document.querySelector('.lede').textContent`), /城堡/);
      await b.eval(`document.getElementById('lang').click()`);
      await b.eval(`document.getElementById('watch').click()`); await until(`document.querySelector('video').currentTime>0.3`);
      await b.eval(`document.getElementById('close').click()`);
      ok('browser: landing page, language switch and trailer');
      await b.eval(`document.getElementById('full').click()`);
      await until(`location.pathname==='/play.html' && !!window.hogwarts`);
      await until(`hogwarts.status!=='loading'`, 180000);
      assert.equal(await b.eval('hogwarts.status'), 'ready', await b.eval('String(hogwarts.fatal||"")'));
      assert.equal(await b.eval('(hogwarts.getErrors?.()||[]).length'), 0);
      await until(`hogwartsIntro.state==='gate'`);
      ok('browser: full world loads from the hosted build');
    } finally { await b.close(); }
  }
  console.log('all passed');
} finally { server.closeAllConnections(); server.close(); }
