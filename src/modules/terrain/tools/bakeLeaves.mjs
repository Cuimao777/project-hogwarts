// Bakes the procedurally drawn foliage atlas with coverage-preserving mips. node tools/bakeLeaves.mjs
import fs from 'node:fs';
import zlib from 'node:zlib';
import { drawLeafTiles, leafMips, LEAF_VERSION } from '../veg/leafTex.js';
import { pack } from '../cache.js';
const N = 512, tiles = drawLeafTiles(N);
const chains = tiles.map((t) => leafMips(t, N, 1.04));
// stored mip-major so each level uploads in one call
const entries = chains[0].map((m, l) => { const d = new Uint8Array(m.length * tiles.length); chains.forEach((c, i) => d.set(c[l], i * m.length)); return { name: 'm' + l, type: 'raw', data: d }; });
fs.mkdirSync(new URL('../cache/', import.meta.url), { recursive: true });
const buf = zlib.gzipSync(pack(entries, { count: tiles.length, version: LEAF_VERSION, n: N }), { level: 9 });
fs.writeFileSync(new URL('../cache/leaves.bin', import.meta.url), buf);
console.log('leaves', (buf.length / 1048576).toFixed(1), 'MB');
