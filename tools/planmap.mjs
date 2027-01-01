// Render top-down maps of the master plan: node tools/planmap.mjs [outDir]
import fs from 'node:fs';
import path from 'node:path';
import { encodePNG } from './png.mjs';
import { createWorld } from '../src/world/index.js';

const out = process.argv[2] || 'docs/maps';
fs.mkdirSync(out, { recursive: true });
const { plan, terrain: T } = createWorld({ emit() {} });

function render(file, cx, cz, size, n) {
  const s = size / (n - 1), x0 = cx - size / 2, z0 = cz - size / 2, info = {};
  const H = new Float32Array(n * n), P = new Float32Array(n * n);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { H[j * n + i] = T.sample(x0 + i * s, z0 + j * s, info); P[j * n + i] = info.path; }
  const img = new Uint8Array(n * n * 3);
  const blds = plan.buildings.filter((b) => !b.underground);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const k = j * n + i, h = H[k], x = x0 + i * s, z = z0 + j * s;
    const sh = Math.max(0.45, Math.min(1.5, 1 + ((H[j * n + Math.min(n - 1, i + 1)] - h) + (H[Math.min(n - 1, j + 1) * n + i] - h)) / s * 0.7));
    let c;
    if (h < 0) { const d = Math.min(1, -h / 70); c = [70 - 50 * d, 120 - 80 * d, 160 - 80 * d]; }
    else {
      const e = Math.min(1, h / 700), f = T.forestAt(x, z);
      c = [120 + 60 * e, 140 + 30 * e, 90 + 80 * e].map((v, q) => v * (1 - f * 0.7) + [40, 80, 45][q] * f * 0.7);
      if (Math.floor(h / 25) !== Math.floor(H[j * n + Math.min(n - 1, i + 1)] / 25)) c = c.map((v) => v * 0.85);
      c = c.map((v, q) => (v * (1 - P[k]) + [215, 190, 140][q] * P[k]) * sh);
    }
    if (size < 2000 || T.buildingDistance(x, z) < 0) for (const b of blds) {
      if (Math.abs(b.center[0] - x) > 60 || Math.abs(b.center[1] - z) > 60 || !plan.contains(b, x, z)) continue;
      const t = Math.min(1, (b.apexY - plan.G) / 180); c = b.kind === 'tower' ? [150 + 100 * t, 60 + 60 * t, 50] : b.kind === 'turret' ? [230, 170, 60] : [120 + 80 * t, 90 + 40 * t, 80 + 30 * t];
      if (b.id === 'great_hall') c = [200, 60, 160]; if (b.id === 'stair_tower') c = [80, 160, 240];
    }
    img.set(c.map((v) => Math.max(0, Math.min(255, v))), k * 3);
  }
  const dot = (x, z, c, r = 1) => { const i = Math.round((x - x0) / s), j = Math.round((z - z0) / s); for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) { const u = i + a, v = j + b; if (u >= 0 && v >= 0 && u < n && v < n) img.set(c, (v * n + u) * 3); } };
  const line = (pts, c, r = 0) => { for (let i = 0; i < pts.length - 1; i++) { const a = pts[i], b = pts[i + 1], az = a[a.length - 1], bz = b[b.length - 1], m = Math.ceil(Math.hypot(b[0] - a[0], bz - az) / s) + 1; for (let q = 0; q <= m; q++) dot(a[0] + ((b[0] - a[0]) * q) / m, az + ((bz - az) * q) / m, c, r); } };
  if (size > 2000) for (const p of plan.paths) line(p.samples, [230, 200, 140]);
  for (const st of plan.streams) line(st.points, [90, 170, 255]);
  line(plan.railway.points, [20, 20, 20], 1);
  line(plan.boatRoute.path, [255, 230, 0], 1);
  line(plan.harbour.tunnel.path, [255, 120, 0], 1); line(plan.harbour.passage.path, [255, 120, 0], 1);
  for (const b of plan.bridges) line([b.from, b.to], [255, 255, 255], 1);
  for (const g of Object.values(plan.grounds)) if (g.center) dot(g.center[0], g.center[1], [255, 255, 255], 3);
  fs.writeFileSync(path.join(out, file), encodePNG(n, n, img));
  console.log(path.join(out, file), `x ${x0}..${x0 + size}, z ${z0}..${z0 + size} (north up)`);
}
render('world.png', 100, 200, 4800, 1000);
render('grounds.png', 50, -200, 1500, 1000);
render('castle.png', 55, -50, 560, 1000);
