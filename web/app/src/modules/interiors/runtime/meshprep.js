// Faster equivalent of MeshBuilder.build() for large generated meshes: same tangents and bounds,
// computed without per-triangle Math.hypot and in slices so that streaming does not stall a frame.

let T = new Float32Array(3 * 4096), Sg = new Float32Array(4096);
const s8 = (x) => (Math.round(x < -1 ? -127 : x > 1 ? 127 : x * 127) & 255);

function* steps(g, slice) {
  const vc = g.vcount, vertices = g.buf.slice(0, vc * 64), I = g.idx.slice(0, g.icount);
  if (slice) yield;
  const f = new Float32Array(vertices), w = new Uint32Array(vertices);
  // private scratch when sliced, shared otherwise
  let t3, sg;
  if (slice) { t3 = new Float32Array(vc * 3); sg = new Float32Array(vc); }
  else { if (Sg.length < vc) { T = new Float32Array(vc * 3); Sg = new Float32Array(vc); } else { T.fill(0, 0, vc * 3); Sg.fill(0, 0, vc); } t3 = T; sg = Sg; }
  const n = I.length, chunk = slice || n + 3;
  for (let s0 = 0; s0 < n; s0 += chunk) {
    const s1 = Math.min(n, s0 + chunk);
    for (let i = s0; i < s1; i += 3) {
      const ia = I[i], ib = I[i + 1], ic = I[i + 2], a = ia << 4, b = ib << 4, c = ic << 4;
      const u1 = f[b + 8] - f[a + 8], v1 = f[b + 9] - f[a + 9], u2 = f[c + 8] - f[a + 8], v2 = f[c + 9] - f[a + 9];
      const det = u1 * v2 - u2 * v1;
      if (det < 1e-12 && det > -1e-12) continue;
      const e1x = f[b] - f[a], e1y = f[b + 1] - f[a + 1], e1z = f[b + 2] - f[a + 2], e2x = f[c] - f[a], e2y = f[c + 1] - f[a + 1], e2z = f[c + 2] - f[a + 2];
      const r = 1 / det;
      let tx = (v2 * e1x - v1 * e2x) * r, ty = (v2 * e1y - v1 * e2y) * r, tz = (v2 * e1z - v1 * e2z) * r;
      const l = 1 / (Math.sqrt(tx * tx + ty * ty + tz * tz) || 1); tx *= l; ty *= l; tz *= l;
      const bx = (u1 * e2x - u2 * e1x) * r, by = (u1 * e2y - u2 * e1y) * r, bz = (u1 * e2z - u2 * e1z) * r;
      const nx = f[a + 4], ny = f[a + 5], nz = f[a + 6];
      const k = (ny * tz - nz * ty) * bx + (nz * tx - nx * tz) * by + (nx * ty - ny * tx) * bz < 0 ? -1 : 1;
      let o = ia * 3; t3[o] += tx; t3[o + 1] += ty; t3[o + 2] += tz; sg[ia] += k;
      o = ib * 3; t3[o] += tx; t3[o + 1] += ty; t3[o + 2] += tz; sg[ib] += k;
      o = ic * 3; t3[o] += tx; t3[o + 1] += ty; t3[o + 2] += tz; sg[ic] += k;
    }
    if (slice) yield;
  }
  let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
  const vchunk = slice ? slice >> 1 : vc + 1;
  for (let s0 = 0; s0 < vc; s0 += vchunk) {
    const s1 = Math.min(vc, s0 + vchunk);
    for (let i = s0; i < s1; i++) {
      const o = i << 4, x = f[o], y = f[o + 1], z = f[o + 2];
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; if (z < z0) z0 = z; if (z > z1) z1 = z;
      if (w[o + 11] !== 0) continue;
      const nx = f[o + 4], ny = f[o + 5], nz = f[o + 6];
      let tx = t3[i * 3], ty = t3[i * 3 + 1], tz = t3[i * 3 + 2];
      const d = nx * tx + ny * ty + nz * tz; tx -= nx * d; ty -= ny * d; tz -= nz * d;
      let l = Math.sqrt(tx * tx + ty * ty + tz * tz);
      if (l < 1e-6) { if (ny < 0.99 && ny > -0.99) { tx = nz; ty = 0; tz = -nx; } else { tx = 1; ty = 0; tz = 0; } l = Math.sqrt(tx * tx + ty * ty + tz * tz) || 1; }
      l = 1 / l;
      w[o + 11] = (s8(tx * l) | (s8(ty * l) << 8) | (s8(tz * l) << 16) | ((sg[i] < 0 ? 129 : 127) << 24)) >>> 0;
    }
    if (slice) yield;
  }
  if (!vc) x0 = y0 = z0 = x1 = y1 = z1 = 0;
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, cz = (z0 + z1) / 2;
  let r2 = 0;
  for (let i = 0, o = 0; i < vc; i++, o += 16) { const x = f[o] - cx, y = f[o + 1] - cy, z = f[o + 2] - cz, d = x * x + y * y + z * z; if (d > r2) r2 = d; }
  return { vertices, indices: I, vertexCount: vc, bounds: { min: [x0, y0, z0], max: [x1, y1, z1], center: [cx, cy, cz], radius: Math.sqrt(r2) } };
}

export function prepMesh(g) { const it = steps(g, 0); return it.next().value; }
export const prepMeshSteps = (g) => steps(g, 90000);
