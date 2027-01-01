#!/usr/bin/env node
// Builds the pre-baked startup cache in src/engine/baked/.
//   node src/engine/tools/bake-cache.mjs [--fresh] [--capture] [--only live|capture] [--clean] [--info]
// Boots the world in headless Chrome and stores what the modules generate through ctx.cache, plus the list of
// GPU pipelines to compile ahead of time. --capture adds a second boot in capture mode.
// Entries whose sources are unchanged are kept; --fresh regenerates everything.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { startServer, enableBake, BAKE_DIR, sourceVersions, scopeHash } from '../../../tools/server.mjs';
import { launchBrowser } from '../../../tools/browser.mjs';

const args = process.argv.slice(2), flag = (k) => args.includes('--' + k), opt = (k) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : null; };
const LIMIT = 400 * 1048576;
const idxFile = path.join(BAKE_DIR, 'index.json');
const read = () => { try { return JSON.parse(fs.readFileSync(idxFile, 'utf8')).entries || {}; } catch { return {}; } };
const write = (entries) => { fs.mkdirSync(BAKE_DIR, { recursive: true }); fs.writeFileSync(idxFile + '.tmp', JSON.stringify({ built: new Date().toISOString(), entries }, null, 1)); fs.renameSync(idxFile + '.tmp', idxFile); };
const mb = (n) => (n / 1048576).toFixed(1) + ' MB';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function info() {
  const entries = read(), v = await sourceVersions();
  let total = 0;
  for (const [id, e] of Object.entries(entries)) {
    const owner = id.split('/')[0];
    const stale = e.v !== 'pipelines' && (e.scope ? !e.v.startsWith(v.__baked.scopes[e.scope] || '?') : !e.v.startsWith(`${v.core}.${v[owner] || ''}`));
    total += e.bytes || 0;
    console.log(`${mb(e.bytes || 0).padStart(10)}  ${String(e.ms || 0).padStart(6)} ms  ${id}${stale ? '  (stale)' : ''}`);
  }
  console.log(`${Object.keys(entries).length} entries, ${mb(total)} in ${BAKE_DIR}`);
}
if (flag('info')) { await info(); process.exit(0); }
if (flag('clean')) { fs.rmSync(BAKE_DIR, { recursive: true, force: true }); console.log('removed', BAKE_DIR); process.exit(0); }

const entries = read();
fs.mkdirSync(BAKE_DIR, { recursive: true });
enableBake(async ({ id, v, ms, scope }, body) => {
  const file = id.replace(/[^\w.-]+/g, '_') + '-' + crypto.createHash('sha1').update(body).digest('hex').slice(0, 8) + '.bin';
  fs.writeFileSync(path.join(BAKE_DIR, file), body);
  entries[id] = { v, file, ms: +ms || 0, bytes: body.length, ...(scope ? { scope } : {}) };
  write(entries);
  console.log(`  baked ${id}  ${mb(body.length)}  (${ms} ms)`);
  return { ok: true };
});

const server = await startServer({ random: true });
let failed = false;
const modes = opt('only') ? [opt('only')] : flag('capture') ? ['live', 'capture'] : ['live'];
for (const [n, mode] of modes.entries()) {
  const browser = await launchBrowser({ width: 1280, height: 720 });
  browser.onLog = (l) => { if (l.level === 'error' || l.level === 'exception' || /cannot bake/.test(l.text)) console.error(`  [${l.level}] ${l.text.slice(0, 300)}`); };
  try {
    const q = new URLSearchParams({ w: 1280, h: 720, bake: flag('fresh') && n === 0 ? 'fresh' : '1' });
    if (mode === 'capture') q.set('capture', '1'); else q.set('notitle', '1');
    console.log(`booting (${mode})…`);
    const t0 = Date.now();
    await browser.goto(server.url + '?' + q);
    for (;;) {
      const st = await browser.eval(`window.hogwarts ? window.hogwarts.status : 'none'`, 240000);
      if (st === 'ready') break;
      if (st === 'error') throw new Error(await browser.eval('window.hogwarts.fatal'));
      if (Date.now() - t0 > 600000) throw new Error('load timeout');
      await sleep(200);
    }
    await sleep(mode === 'live' ? 6000 : 1000); // deferred jobs write their entries after the first frame
    if (mode === 'live') await browser.eval(`(async () => {
      // also learn which pipelines the benchmark's opening view needs
      const h = hogwarts, E = h.engine, L = E._lazy, pc = E.gpu.precompile;
      if (!L || !pc || !E.viewpoints.has('establishing')) return;
      E.manual = true; h.service('gameplay')?.suspend?.(true); h.service('cinematics')?.stop?.();
      await h.apply({ view: 'establishing', time: 14, weather: 'partlycloudy', season: 'autumn' });
      for (let i = 0; i < 20; i++) E.frame(1 / 30, { render: false });
      const { openingKey } = await import('/src/engine/lazyPipes.js');
      pc.markOpening(openingKey(new URLSearchParams('view=establishing')), L.survey(E.camera, E.world.interior > 0.5));
    })()`, 60000).catch((e) => console.warn('  survey skipped:', e.message));
    const r = await browser.eval(`(async () => { const c = await import('/src/engine/cache.js'); await hogwarts.engine.gpu.precompile?.saveNow?.(); await c.flushCache(); await new Promise((r) => setTimeout(r, 500)); await c.flushCache(); return { cache: c.cacheStats, errors: hogwarts.getErrors().map((e) => e.source + ': ' + e.message.slice(0, 200)) }; })()`, 120000);
    console.log(`  done in ${((Date.now() - t0) / 1000).toFixed(1)} s`, JSON.stringify(r.cache));
    for (const e of r.errors) console.error('  error', e);
  } catch (e) { console.error(e); failed = true; }
  finally { await browser.close(); }
}
await server.close();

// drop stale entries and orphaned files
const v = await sourceVersions();
for (const [id, e] of Object.entries(entries)) {
  if (e.v === 'pipelines') continue;
  const owner = id.split('/')[0];
  const cur = e.scope ? await scopeHash(e.scope) : `${v.core}.${v[owner] || ''}`;
  if (!cur || !e.v.startsWith(cur)) { delete entries[id]; console.log('  dropped stale', id); }
}
write(entries);
const keep = new Set(Object.values(entries).map((e) => e.file));
for (const f of fs.readdirSync(BAKE_DIR)) if (f.endsWith('.bin') && !keep.has(f)) fs.rmSync(path.join(BAKE_DIR, f));
await info();
if (Object.values(entries).reduce((a, e) => a + e.bytes, 0) > LIMIT) console.warn('warning: cache exceeds', mb(LIMIT));
process.exitCode = failed ? 1 : 0;
