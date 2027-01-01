#!/usr/bin/env node
// Assembles the hosted site in web/out/. The dev server's helper endpoints are answered in the page
// from a manifest baked here, so any static host can serve the game.
//   node web/build.mjs [--out dir]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ROOT, discoverModules, sourceVersions, scopeHash } from '../tools/server.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const i = process.argv.indexOf('--out');
const OUT = path.resolve(i > 0 ? process.argv[i + 1] : path.join(HERE, 'out'));

fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });
const copy = (from, to, filter) => fs.cpSync(path.join(ROOT, from), path.join(OUT, to), { recursive: true, filter });

copy('src', 'src', (f) => !/[\\/]src[\\/](modules[\\/]_|engine[\\/]tools)/.test(f));
copy('assets/intro', 'assets/intro', (f) => !f.endsWith('intro.mp4'));
const introJs = path.join(OUT, 'src/intro/intro.js'), introSrc = fs.readFileSync(introJs, 'utf8');
const INTRO = "new URL('../../assets/intro/intro.mp4', import.meta.url).href";
if (!introSrc.includes(INTRO)) throw new Error('intro video path not found');
fs.writeFileSync(introJs, introSrc.replace(INTRO, "'/media/trailer.mp4'"));
copy('web/media/intro.mp4', 'media/trailer.mp4');
copy('web/media/og.jpg', 'media/og.jpg');
copy('web/media/poster.jpg', 'media/poster.jpg');
copy('dist/hogwarts-lite.html', 'lite.html');
copy('web/site', '.');

const versions = await sourceVersions();
const base = /const BASE = '([^']+)'/.exec(fs.readFileSync(path.join(ROOT, 'src/engine/precompile.js'), 'utf8'))?.[1];
if (base) versions.__baked.scopes[base] = await scopeHash(base);
versions.__baked.write = false;
const manifest = { modules: await discoverModules(), versions };

// Static import graph, preloaded in parallel instead of one level at a time.
const seen = new Set();
const walk = (rel) => {
  if (seen.has(rel) || !fs.existsSync(path.join(OUT, rel))) return;
  seen.add(rel);
  const src = fs.readFileSync(path.join(OUT, rel), 'utf8');
  for (const m of src.matchAll(/^\s*(?:import|export)\s[^'";]*?from\s*['"](\.{1,2}\/[^'"]+)['"]|^\s*import\s*['"](\.{1,2}\/[^'"]+)['"]/gm))
    walk(path.posix.normalize(path.posix.join(path.posix.dirname(rel), m[1] || m[2])));
};
for (const e of ['src/main.js', 'src/intro/intro.js', ...manifest.modules.map((m) => `src/modules/${m}/index.js`)]) walk(e);

const shim = fs.readFileSync(path.join(HERE, 'shim.js'), 'utf8').replace('/*MANIFEST*/null', JSON.stringify(manifest).replace(/</g, '\\u003c'));
fs.writeFileSync(path.join(OUT, 'src/hosted.js'), shim);
const preload = [...seen].map((f) => `<link rel="modulepreload" href="./${f}">`).join('\n');
const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
if (!html.includes('<head>')) throw new Error('index.html has no <head>');
fs.writeFileSync(path.join(OUT, 'play.html'), html.replace('<head>', '<head>\n<script src="./src/hosted.js"></script>').replace('</head>', preload + '\n</head>'));

let bytes = 0, files = 0;
(function size(d) { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const f = path.join(d, e.name); if (e.isDirectory()) size(f); else { bytes += fs.statSync(f).size; files++; } } })(OUT);
console.log(`built ${path.relative(ROOT, OUT) || OUT}: ${files} files, ${(bytes / 1048576).toFixed(0)} MB, ${seen.size} modules preloaded`);
