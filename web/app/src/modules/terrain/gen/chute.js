// Shared layout of the great falls: a gully between rock shoulders, with ledges that break the water.
// Coordinates: al = metres downstream of the lip, ac = metres across (positive toward (-dz, dx)), y absolute.
import { sat, rng } from './noise.js';
import { Crags, planes, faceBlock } from './crags.js';

const cache = new Map();
export function chuteFor(plan, st) {
  const f = plan.waterfalls.find((w) => w.stream === st.id);
  if (!st.lip || !f) return null;
  if (cache.has(f)) return cache.get(f);
  const L = st.lip, W = f.width, H = L.y, seed = st.id.length * 7 + Math.round(L.x);
  const R = rng(seed * 131 + 5);
  const hw = W * 0.5, k = H / 90;
  const toLocal = (x, z) => { const rx = x - L.x, rz = z - L.z; return [rx * L.dx + rz * L.dz, -rx * L.dz + rz * L.dx]; };
  const toWorld = (al, ac) => [L.x + L.dx * al - L.dz * ac, L.z + L.dz * al + L.dx * ac];
  // half width of the gully, flaring toward the foot
  const gully = (y) => hw * (1.3 + 1.3 * sat(1 - y / H)) + 3;
  const sway = () => 0;
  R(); const flip = 1; // the first shelf lies on the side away from the usual viewpoint

  // ledges: shelf height, reach of the lip, lateral extent, sideways throw given to water landing on it
  const ledges = [
    { y: H * 0.70, out: 10 * k, a0: -hw * 3, a1: hw * 0.35, push: 0.3 },
    { y: H * 0.47, out: 15.5 * k, a0: -hw * 0.9, a1: hw * 3, push: -0.25 },
    { y: H * 0.25, out: 21 * k, a0: -hw * 3.2, a1: hw * 1.6, push: 0.2 },
  ].map((g) => (flip > 0 ? g : { ...g, a0: -g.a1, a1: -g.a0, push: -g.push }));
  // a tooth of rock on the lowest shelf splits the water
  const tooth = { ac: -flip * hw * 0.35, y: ledges[2].y, r: Math.max(2.2, hw * 0.38), al: ledges[2].out - 3.5 * k };

  const ext = 150;
  const crags = new Crags(L.x - ext, L.z - ext, L.x + ext, L.z + ext, 12, 18);
  // plane in chute coordinates: normal (na, nc, ny) through (al, ac, y)
  const mk = () => {
    const P = planes();
    const q = (na, nc, ny, al, ac, y) => { const [x, z] = toWorld(al, ac); P(L.dx * na - L.dz * nc, ny, L.dz * na + L.dx * nc, x, y, z); return q; };
    q.add = (al, ac, r, top, bot) => { const [x, z] = toWorld(al, ac); q(0, 0, -1, al, ac, bot); return crags.add({ x, z, r, y1: top + r * 0.5, y0: bot, p: P.done(), id: R(), bed: R(), open: true }); };
    return q;
  };
  const BOT = -14;

  // back wall of the gully, in upright slabs
  for (let ac = -hw * 3.4; ac < hw * 3.4; ac += 7) {
    for (let y = H - 3; y > 10;) {
      const t = R.range(12, 24), c = ac + R.range(-2, 2), out = 2.5 + (1 - y / H) * 7 * k + R.range(-0.8, 1.2);
      const [x, z] = toWorld(out, c);
      crags.add(faceBlock(R, x, y - t / 2, z, L.dx, L.dz, { w: 6, h: t / 2, down: t / 2 + 2, out: 0, deep: 14, lay: 0.06, chip: 0.6 }));
      y -= t * 0.8;
    }
  }
  // shelves
  for (const g of ledges) {
    const mid = (g.a0 + g.a1) / 2, half = (g.a1 - g.a0) / 2;
    const q = mk();
    q(0.12, g.push * 0.3, 1, g.out - 4, mid, g.y);          // shelf top, draining outward and sideways
    q(1, R.range(-0.15, 0.15), 0.12, g.out, mid, g.y);
    q(1, 0.5, 0.1, g.out - 0.5, mid + half * 0.45, g.y);
    q(1, -0.5, 0.1, g.out - 0.5, mid - half * 0.45, g.y);
    q(0.5, 1, 0.12, g.out - 4, g.a1, g.y);
    q(0.5, -1, 0.12, g.out - 4, g.a0, g.y);
    q(1, R.range(-0.3, 0.3), 1.2, g.out - 0.6, mid, g.y - 0.8);
    q(-1, 0, 0, -15, mid, g.y);
    q.add(g.out / 2 - 6, mid, Math.hypot(half + 8, g.out / 2 + 14), g.y, BOT);
    // buttressing blocks under the shelf
    for (let c = g.a0 + 5; c < g.a1 - 5; c += R.range(5, 8)) {
      const t = R.range(8, 16), [x, z] = toWorld(g.out + 0.5, c);
      crags.add(faceBlock(R, x, g.y - 6 - t / 2, z, L.dx, L.dz, { w: R.range(3.5, 5), h: t / 2, down: t, out: R.range(-1, 1), deep: 10, lay: 0.1 }));
    }
  }
  {
    const q = mk(), t = tooth, top = t.y + 5 * k + 1;
    q(0.3, 0.2, 1, t.al, t.ac, top);
    q(1, 0.7, 0.35, t.al + t.r, t.ac, t.y); q(1, -0.7, 0.35, t.al + t.r, t.ac, t.y);
    q(-0.6, 1, 0.3, t.al - 1, t.ac + t.r, t.y); q(-0.6, -1, 0.3, t.al - 1, t.ac - t.r, t.y);
    q(-1, 0, 0.3, t.al - t.r * 1.3, t.ac, t.y);
    q.add(t.al, t.ac, t.r * 2 + 6, top, t.y - 8);
  }

  // shoulders: tiered buttresses either side, tallest beside the gully
  for (const sd of [-1, 1]) {
    const reach0 = (sd < 0 ? 24 : 17) * k + W * 0.3;
    for (let e = 0; e < 80;) {
      const w = R.range(6, 11), c = sd * (gully(H) + e + w * 0.8);
      const fall = sat(e / 80);
      const reach = reach0 * (1 - fall * 0.7) + R.range(-4, 4);
      let top = H + (e < 20 ? R.range(-3, 6) : R.range(-8, 3)) - fall * fall * 50;
      let out = reach * R.range(0.35, 0.6);
      const bias = R.range(-2, 2);
      while (top > 4) {
        const t = R.range(10, 22) * (0.7 + 0.3 * k);
        const yb = top - t;
        // the inner wall of the gully steps outward as it descends
        const inner = gully(yb) + e + R.range(-1, 1.5);
        const cc = sd * Math.max(Math.abs(c), inner + w * 0.75);
        const [x, z] = toWorld(out + bias, cc);
        // turn the innermost blocks toward the water
        const turn = (e < 1 ? -sd * 0.6 : sd * fall * 0.5) + R.range(-0.2, 0.2);
        const ca = Math.cos(turn), sa = Math.sin(turn);
        const fx = L.dx * ca - L.dz * sa, fz = L.dz * ca + L.dx * sa;
        const b = faceBlock(R, x, (top + yb) / 2, z, fx, fz, { w, h: t / 2, down: t / 2 + 6, out: 0, deep: 14, dip: [0.12, 0.08], lay: 0.1, joint: R.range(-0.3, 0.3) });
        // trim anything that would lean into the gully
        const q = planes(), [gx, gz] = toWorld(out, sd * inner), nx = L.dz * sd + L.dx * 0.25, nz = -L.dx * sd + L.dz * 0.25;
        q(nx, 0.1, nz, gx, yb, gz);
        const P = new Float64Array(b.p.length + 4); P.set(q.done()); P.set(b.p, 4); b.p = P;
        crags.add(b);
        top = yb; out = Math.min(reach * 1.25, out + R.range(2, 6) * k + 1);
      }
      // solid backing behind the buttress
      const q = mk(), c0 = sd * (gully(H * 0.5) + e + 3), c1 = sd * (gully(H * 0.5) + e + w * 1.6 + 3), bt = H - 14 - fall * fall * 50;
      q(0.5, 0, 1, reach * 0.3, c0, bt);
      q(1, 0, 0.25, reach * 0.3, c0, bt);
      q(0, -sd, 0.12, 0, c0, bt); q(0, sd, 0.1, 0, c1, bt);
      q(-1, 0, 0, -25, c0, bt);
      q.add(0, (c0 + c1) / 2, 42, bt + 10, BOT);
      e += w * 1.3;
    }
  }

  const sdf = (x, y, z, rough = 0) => crags.sdf(x, y, z) - rough;
  const ch = { id: f.id, L, W, H, hw, k, flip, ledges, tooth, toLocal, toWorld, gully, sway, sdf, crags, seed };
  cache.set(f, ch);
  return ch;
}
export const chutes = (plan) => plan.streams.map((s) => chuteFor(plan, s)).filter(Boolean);
