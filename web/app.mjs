#!/usr/bin/env node
// Assembles the static site for Grok Build Apps in web/app/.
// The upload is capped at 50 MB gzipped, so the trailer, music and .bin caches go to the
// gitignored assets folder, which the platform serves at /__cursor/assets/.
//   node web/app.mjs
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { packSources } from './pack.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(HERE, 'app');
const ASSETS = '__cursor/assets';
const at = (rel) => path.join(OUT, rel);

execFileSync(process.execPath, [path.join(HERE, 'build.mjs'), '--out', OUT], { stdio: 'inherit' });

const patch = (rel, from, to) => {
  const src = fs.readFileSync(at(rel), 'utf8');
  if (!src.includes(from)) throw new Error(`${rel}: expected text not found: ${from}`);
  fs.writeFileSync(at(rel), src.replace(from, () => to));
};
const move = (rel, to) => {
  const dest = at(`${ASSETS}/${to}`);
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.renameSync(at(rel), dest);
  return `/${ASSETS}/${to}`;
};
// Content hash in the name, so a page never reads a cache or clip from another release.
const hashed = (rel) => {
  const h = crypto.createHash('sha256').update(fs.readFileSync(at(rel))).digest('hex').slice(0, 10);
  const ext = path.extname(rel);
  return `${path.basename(rel, ext)}-${h}${ext}`;
};

// Media
const trailer = move('media/trailer.mp4', 'media/' + hashed('media/trailer.mp4'));
patch('site.js', "'/media/trailer.mp4'", `'${trailer}'`);
patch('src/intro/intro.js', "'/media/trailer.mp4'", `'${trailer}'`);
const music = move('assets/intro/loading.m4a', 'media/' + hashed('assets/intro/loading.m4a'));
patch('src/intro/loading.js', "new URL('../../assets/intro/loading.m4a', import.meta.url).href", `'${music}'`);

// Baked engine caches (names already carry a hash)
for (const f of fs.readdirSync(at('src/engine/baked'))) if (f.endsWith('.bin')) move(`src/engine/baked/${f}`, `baked/${f}`);
patch('src/engine/cache.js', "new URL('./baked/', import.meta.url)", `new URL('/${ASSETS}/baked/', import.meta.url)`);

// Terrain caches
const terrain = {};
for (const f of fs.readdirSync(at('src/modules/terrain/cache')).sort()) {
  if (!f.endsWith('.bin')) continue;
  const rel = `src/modules/terrain/cache/${f}`;
  terrain[f] = move(rel, 'terrain/' + hashed(rel));
}
fs.rmdirSync(at('src/modules/terrain/cache'));
const loader = fs.readFileSync(at('src/modules/terrain/cache.js'), 'utf8').replace(/\r\n/g, '\n');
fs.writeFileSync(at('src/modules/terrain/cache.js'), loader);
patch('src/modules/terrain/cache.js', `async function load(url) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(\`cache \${url}: \${r.status}\`);
  const ds = r.body.pipeThrough(new DecompressionStream('gzip'));
  return unpack(await new Response(ds).arrayBuffer());
}`, `const HOSTED = ${JSON.stringify(terrain)};
async function load(url) {
  const r = await fetch(HOSTED[String(url).split('/').pop()] || url);
  if (!r.ok) throw new Error(\`cache \${url}: \${r.status}\`);
  const buf = await r.arrayBuffer(), b = new Uint8Array(buf);
  // A host that marks the file as gzip-encoded makes the browser unpack it first.
  if (b[0] !== 0x1f || b[1] !== 0x8b) return unpack(buf);
  const ds = new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'));
  return unpack(await new Response(ds).arrayBuffer());
}`);

// Offline bake and test scripts are not used by the game.
(function prune(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const f = path.join(dir, e.name);
    if (e.isDirectory()) prune(f);
    else if (e.name.endsWith('.mjs')) fs.rmSync(f);
    else if (/\.(bin|mp4)$/.test(e.name) && !f.startsWith(at(ASSETS))) throw new Error(`large file left in the upload: ${f}`);
  }
})(OUT);

packSources(OUT);

// Link preview. The platform turns the relative path into an absolute URL.
patch('index.html', '<meta property="og:image" content="/media/og.jpg">',
  '<meta property="og:image" content="/media/og.jpg">\n<meta property="og:image:type" content="image/jpeg">\n<meta property="og:image:width" content="1200">\n<meta property="og:image:height" content="676">');

// /play and /lite. The rewrite serves the page in place; the stub covers hosts that ignore rewrites.
const pages = ['play', 'lite'];
for (const p of pages) {
  fs.mkdirSync(at(p));
  fs.writeFileSync(at(`${p}/index.html`), `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>PROJECT HOGWARTS</title>
<script>location.replace('/${p}.html' + location.search + location.hash);</script>
<noscript><meta http-equiv="refresh" content="0;url=/${p}.html"></noscript>
</head><body style="background:#07080b;color:#c9a961"><a href="/${p}.html">PROJECT HOGWARTS</a></body></html>
`);
}

const json = (rel, o) => fs.writeFileSync(at(rel), JSON.stringify(o, null, 2) + '\n');
json('cursor-app.json', { assets: ASSETS });
const day = [{ key: 'Cache-Control', value: 'public, max-age=86400' }];
json('vercel.json', {
  rewrites: pages.map((p) => ({ source: `/${p}`, destination: `/${p}.html` })),
  headers: [
    { source: '/media/(.*)', headers: day },
    { source: '/assets/(.*)', headers: day },
  ],
});
console.log(`prepared web/app: large files are in web/app/${ASSETS}`);
