#!/usr/bin/env node
// Builds dist/hogwarts-lite.html: a self-contained, single-file edition that runs from file://.
// Usage: node tools/build-lite.mjs [--out file] [--no-grounds] [--modules a,b] [--no-cache] [--dump dir]
// No dependencies. Sources under src/ are never modified; adjustments are applied here at bundle time.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { buildGraph, emitModule, closure } from '../lite/build/bundle.mjs';
import { loadTerrainLib, readCache, packTerrain, packCliffs, gzip } from '../lite/build/pack.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const flag = (k) => args.includes('--' + k);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
if (flag('help')) { console.log('node tools/build-lite.mjs [--out dist/hogwarts-lite.html] [--no-grounds] [--modules a,b,c] [--no-cache] [--dump dir]'); process.exit(0); }

const OUT = path.resolve(ROOT, opt('out', 'dist/hogwarts-lite.html'));
const MODULES = opt('modules') ? opt('modules').split(',') : ['rendering', 'terrain', ...(flag('no-grounds') ? [] : ['terrain-grounds']), 'castle', 'water', 'water-physics', 'water-magic'];
const ENTRY = 'lite/main.js';
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8').replace(/\r\n/g, '\n');
const mb = (n) => (n / 1048576).toFixed(2) + ' MB';
const t0 = Date.now();
const log = (...a) => console.log(`[${((Date.now() - t0) / 1000).toFixed(1).padStart(5)}s]`, ...a);

// ---------------------------------------------------------------- source patches
// Each `find` must match exactly once, or the build stops.
const T = 'src/modules/terrain/', M = 'src/modules/water-magic/';
const PATCHES = [
  { file: T + 'cache.js', why: 'serve reduced caches from the embedded data',
    find: /(async function \w+\((\w+)\) \{\s*)(const \w+ = await fetch\(\2\);)/,
    replace: (_, head, u, f) => `${head}const __liteJob = globalThis.__lite?.hooks.cache?.(${u}); if (__liteJob) return await __liteJob;\n  ${f}` },
  { file: T + 'data.js', why: 'confirm the refinement hook in lite/data.js still applies',
    find: 'T.setRefinement(makeRefinement(Dl.mid, Dl.far));',
    replace: 'T.setRefinement(raw.meta.lite ? null : makeRefinement(Dl.mid, Dl.far));' },
  { file: T + 'veg/leafTex.js', why: 'draw foliage tiles one at a time in workers',
    find: /export function drawLeafTiles\(n = 512\) \{\s*return NAMES\.map\(\(k, i\) => \{ (.*?) \}\);\s*\}/,
    replace: (all, body) => `${all}\nexport function __liteLeafTile(i, n = 512) { const k = NAMES[i]; ${body} }` },
  { file: T + 'rocks.js', why: 'confirm the cliff layout written by lite/codec.js',
    find: "const P = c[e.id + 'p'], N = new Int8Array(c[e.id + 'n'].buffer, c[e.id + 'n'].byteOffset, e.nv * 3), A = c[e.id + 'a'], I = c[e.id + 'i'], B = c[e.id + 'b'];",
    replace: (s) => s },
  { file: M + 'index.js', why: 'adapt player casts to the free camera',
    find: 'opts = opts || {};',
    replace: 'opts = opts || {};\n      if (globalThis.__lite?.hooks.cast && typeof spell === \'string\') opts = globalThis.__lite.hooks.cast(spell, opts);' },
  { file: M + 'patronus.js', why: 'keep the guardian near an airborne caster',
    find: 'center[1] = Math.max(W.surface(center, 5), g0) + 4.2;',
    replace: 'center[1] = Math.max(W.surface(center, 5), g0) + 4.2;\n    if (origin[1] - g0 > 8) { const k = scale / 1.25; loopR *= k; speed0 *= Math.sqrt(k) * 1.15; center = v3.mad(origin, fd, Math.min(15 * k, Math.max(1, ahead - loopR * 0.6))); center[1] = Math.max(W.surface(center, 5) + 4.2, origin[1] + dir[1] * 12 * k + 1); }' },
];

function applyPatches(file, src) {
  for (const p of PATCHES) {
    if (p.file !== file) continue;
    const count = typeof p.find === 'string' ? src.split(p.find).length - 1 : (src.match(new RegExp(p.find.source, 'g')) || []).length;
    if (count !== 1) throw new Error(`PATCH FAILED in ${file} (${p.why})\n  expected 1 match, found ${count} for: ${p.find}\n  The source has changed. Update PATCHES in tools/build-lite.mjs.`);
    src = src.replace(p.find, typeof p.replace === 'function' ? p.replace : () => p.replace);
    p.done = true;
  }
  return src;
}

// ---------------------------------------------------------------- code
for (const id of MODULES) if (!fs.existsSync(path.join(ROOT, 'src/modules', id, 'index.js'))) throw new Error(`module '${id}' not found`);
const hasTerrain = MODULES.includes('terrain');
const entries = MODULES.map((id) => `src/modules/${id}/index.js`);
const virtual = hasTerrain ? {} : { 'lite/data.js': 'export const timings = {}; export function prepareData() {} export function hookTerrain() {}' };
const warnings = [];
const G = buildGraph({
  root: ROOT, entries: [ENTRY, ...entries], patch: applyPatches, virtual,
  globRoots: (file) => (file === 'src/engine/modules.js' ? entries : null),
  warn: (w) => warnings.push(w),
});
for (const p of PATCHES) {
  const owner = /^src\/modules\/([^/]+)\//.exec(p.file)?.[1];
  if (!p.done && (!owner || MODULES.includes(owner))) throw new Error(`PATCH FAILED: ${p.file} (${p.why}) is no longer part of the bundle. Update PATCHES in tools/build-lite.mjs.`);
}

const pieces = new Map();
for (const m of G.mods.values()) pieces.set(m.file, `[${m.id},${JSON.stringify(m.file)},${emitModule(G, m, (w) => warnings.push(w))}]`);
for (const w of warnings) console.warn(w);
if (opt('dump')) for (const [f, c] of pieces) { const o = path.resolve(ROOT, opt('dump'), f); fs.mkdirSync(path.dirname(o), { recursive: true }); fs.writeFileSync(o, c); }

// Worker ranges are recorded in a fixed-width header line so offsets stay valid.
function assemble(header) {
  let code = '//' + header + '\n__lite.define([\n'; const at = new Map();
  for (const [f, c] of pieces) { at.set(f, [code.length, code.length + c.length]); code += c + ',\n'; }
  return { code: code + ']);\n', at };
}
const table = (at) => JSON.stringify(Object.fromEntries([...G.workers].map((w) => [w, closure(G, w).map((f) => at.get(f))])));
let width = 0, built;
for (;;) { built = assemble(' '.repeat(width)); const len = table(built.at).length; if (len === width) break; width = len; }
const code = assemble(table(built.at)).code;
const codeGz = gzip(Buffer.from(code));
log(`code: ${G.mods.size} files, ${G.workers.size} worker(s), ${mb(code.length)} -> ${mb(codeGz.length)}`);

// ---------------------------------------------------------------- data
const blobs = { code: codeGz }, data = {};
const sha = (...parts) => { const h = crypto.createHash('sha1'); for (const p of parts) h.update(p); return h.digest('hex').slice(0, 16); };
if (hasTerrain) {
  const lib = await loadTerrainLib(ROOT);
  const cacheDir = path.join(ROOT, 'tmp/lite/cache');
  const packer = sha(read('lite/build/pack.mjs'), read('lite/codec.js'), read(T + 'cache.js'));
  const cached = (name, fn, salt = '') => {
    const file = path.join(ROOT, T, 'cache', name + '.bin');
    if (!fs.existsSync(file)) throw new Error(`${T}cache/${name}.bin is missing. Bake it with the scripts in ${T}tools/.`);
    const st = fs.statSync(file), key = path.join(cacheDir, `${name}-${sha(packer, `${st.size}:${st.mtimeMs}:${salt}`)}.gz`);
    if (!flag('no-cache') && fs.existsSync(key)) { log(`${name}: ${mb(st.size)} -> ${mb(fs.statSync(key).size)} (cached)`); return fs.readFileSync(key); }
    const rep = {}, out = gzip(fn(readCache(lib, file), rep));
    log(`${name}: ${mb(st.size)} -> ${mb(out.length)}`);
    if (rep.regions) log('  cliff triangles: ' + Object.entries(rep.regions).map(([r, s]) => `${r} ${Math.round(s.tris / 1000)}k`).join(', '));
    fs.mkdirSync(cacheDir, { recursive: true });
    for (const f of fs.readdirSync(cacheDir)) if (f.startsWith(name + '-')) fs.rmSync(path.join(cacheDir, f));
    fs.writeFileSync(key, out);
    return out;
  };
  const { createWorld } = await lib.imp('src/world/index.js');
  const { CACHE_VERSION } = await lib.imp(T + 'layout.js');
  const fp = lib.fingerprint(createWorld({ emit() {} }).terrain);
  blobs.terrain = cached('terrain', (c, rep) => {
    const m = c.data.meta;
    if (m.version !== CACHE_VERSION || Math.abs(m.fingerprint - fp) >= 4) throw new Error(`terrain.bin is stale (version ${m.version}/${CACHE_VERSION}, fingerprint ${m.fingerprint}/${fp}). Run node ${T}tools/bake.mjs first.`);
    return packTerrain(c, rep);
  }, `${CACHE_VERSION}:${fp}`);
  blobs.cliffs = cached('cliffs', (c, rep) => packCliffs(c, { report: rep }));
  const forest = read(T + 'veg/forest.js');
  const lm = /function loadLeafAtlas[\s\S]*?const N = (\d+)[\s\S]*?leafMips\(t, N, ([\d.]+)\)/.exec(forest);
  if (!lm) throw new Error(`PATCH FAILED in ${T}veg/forest.js: cannot read the leaf atlas size and mip gain. Update tools/build-lite.mjs.`);
  Object.assign(data, { terrain: true, cliffs: true, leaves: { n: +lm[1], gain: +lm[2] } });
}

// ---------------------------------------------------------------- page
const build = sha(codeGz, ...Object.values(blobs));
const versions = { core: 'lite-' + build }; for (const id of MODULES) versions[id] = build;
const safe = (s) => s.replace(/<\/script/gi, '<\\/script').replace(/<!--/g, '<\\!--');
const config = `Object.assign(__lite, ${JSON.stringify({ modules: MODULES, versions, config: { entry: ENTRY, build, data } })});`;
const fill = {
  BUILD: build, CSS: read('lite/style.css'), RUNTIME: safe(read('lite/runtime.js')), CONFIG: safe(config), BOOT: safe(read('lite/boot.js')),
  BLOBS: Object.entries(blobs).map(([k, b]) => `<script type="application/octet-stream" id="lite-${k}">${b.toString('base64')}</script>`).join('\n'),
};
const html = read('lite/index.html').replace(/\{\{(\w+)\}\}/g, (_, k) => { if (!(k in fill)) throw new Error('unknown placeholder ' + k); return fill[k]; });
fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, html);
const size = fs.statSync(OUT).size;
log(`wrote ${path.relative(ROOT, OUT)} (${mb(size)}) with ${MODULES.join(', ')}`);
if (size > 25 * 1048576) console.warn('warning: output exceeds 25 MB; coarsen the settings in lite/build/pack.mjs');
