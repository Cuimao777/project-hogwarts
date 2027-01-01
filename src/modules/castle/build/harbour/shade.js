// The lake's planar reflection clips everything below the waterline, so beyond the tunnel walls it
// holds open sky, which the blurred lookup smears along the foot of the far wall. A dark sheet facing
// down, just above that clip plane and only under solid ground, fills that region. Cameras above
// water see its back face, which is culled.
import { M } from './util.js';

const Y = -0.24;

/** Downward-facing quad from four [x,z] corners in either winding. */
function down(g, a, b, c, d) {
  const P = [a, b, c, d].map((p) => [p[0], Y, p[1]]);
  const ny = (c[1] - a[1]) * (d[0] - b[0]) - (c[0] - a[0]) * (d[1] - b[1]);
  if (ny < 0) g.quad(P[0], P[1], P[2], P[3]); else g.quad(P[3], P[2], P[1], P[0]);
}

export function buildShade(C, Mo, Tu, Ba) {
  const T = C.terrain, path = Tu.path, walls = Tu.walls;
  if (!walls) return;
  const xz = (p) => [p[0], p[2]];
  // distance outside the navigable water
  const samp = []; for (let s = -12; s <= Tu.L; s += 2) { const p = path.at(s); samp.push([p.x, p.z]); }
  const inBasin = (x, z, m) => { const [u, v] = Ba.F.l(x, z); return Math.abs(u) < Ba.ax + m && Math.abs(v) < Ba.az + m; };
  const nearTun = (x, z, m) => { for (const p of samp) { const dx = p[0] - x, dz = p[1] - z; if (dx * dx + dz * dz < m * m) return true; } return false; };
  const buried = (x, z) => T.heightAt(x, z) > 6 && Mo.F.l(x, z)[1] < Mo.zBack - 2;

  const quads = [];
  // skirts hugging the tunnel walls
  const reach = 26;
  for (let i = 0; i + 1 < walls.length; i++) {
    const A = walls[i], B = walls[i + 1];
    for (const k of [0, 1]) {
      const sd = k ? 1 : -1;
      const a = xz(path.p(A.s, sd * A.w[k], 0)), b = xz(path.p(B.s, sd * B.w[k], 0));
      for (let r = 0; r < 3; r++) {
        const r0 = (r * reach) / 3, r1 = ((r + 1) * reach) / 3;
        const q = [xz(path.p(A.s, sd * (A.w[k] + r0), 0)), xz(path.p(B.s, sd * (B.w[k] + r0), 0)), xz(path.p(B.s, sd * (B.w[k] + r1), 0)), xz(path.p(A.s, sd * (A.w[k] + r1), 0))];
        if (q.some((p) => inBasin(p[0], p[1], 5))) break;
        if (r > 0 && (nearTun(q[2][0], q[2][1], 11) || nearTun(q[3][0], q[3][1], 11) || !buried(q[2][0], q[2][1]) || !buried(q[3][0], q[3][1]))) break;
        if (r === 0 && (Mo.F.l(a[0], a[1])[1] > Mo.zBack + 1 || Mo.F.l(b[0], b[1])[1] > Mo.zBack + 1 || T.heightAt(q[2][0], q[2][1]) < 4)) break;
        quads.push(q);
      }
    }
  }
  // frame round the basin
  const ex = Ba.ax + 4, ez = Ba.az + 4, o = 30, W = (u, v) => xz(Ba.F.w(u, 0, v));
  const n = 12;
  for (let i = 0; i < n; i++) {
    const t0 = -1 + (2 * i) / n, t1 = -1 + (2 * (i + 1)) / n;
    for (const [f, g2] of [[[t0, -1], [t1, -1]], [[t0, 1], [t1, 1]], [[-1, t0], [-1, t1]], [[1, t0], [1, t1]]]) {
      const q = [W(f[0] * ex, f[1] * ez), W(g2[0] * ex, g2[1] * ez), W(g2[0] * (ex + o), g2[1] * (ez + o)), W(f[0] * (ex + o), f[1] * (ez + o))];
      const mid = [(q[0][0] + q[2][0]) / 2, (q[0][1] + q[2][1]) / 2];
      if ([...q, mid].some((p) => nearTun(p[0], p[1], 13))) continue;
      quads.push(q);
    }
  }
  // coarse fill under the surrounding hill, coarser with distance
  let cx = 0, cz = 0; for (const p of samp) { cx += p[0]; cz += p[1]; } cx = Math.round((cx / samp.length + Ba.F.x) / 2 / 64) * 64; cz = Math.round((cz / samp.length + Ba.F.z) / 2 / 64) * 64;
  const fill = (cell, R, hole) => {
    const ok = (x, z) => {
      const mx = x + cell / 2, mz = z + cell / 2;
      if (Math.max(Math.abs(mx - cx), Math.abs(mz - cz)) < hole) return false;
      return !inBasin(mx, mz, cell * 0.75 + 6) && !nearTun(mx, mz, cell * 0.75 + 12) && buried(x, z) && buried(x + cell, z) && buried(x, z + cell) && buried(x + cell, z + cell);
    };
    for (let z = cz - R; z < cz + R; z += cell) {
      let run = null;
      for (let x = cx - R; x <= cx + R; x += cell) {
        const good = x < cx + R && ok(x, z);
        if (good && run === null) run = x;
        if (!good && run !== null) { quads.push([[run, z], [x, z], [x, z + cell], [run, z + cell]]); run = null; }
      }
    }
  };
  fill(16, 128, 0); fill(64, 640, 128);
  C.each('harbour_shade', (g) => {
    g.mat(M('shade'));
    for (const q of quads) down(g, q[0], q[1], q[2], q[3]);
  }, { lods: 1, castShadow: false, shelter: false });
}
