// Column capitals around Y, top at y=0, modelled for a shaft of radius 1.
import { Piece } from './piece.js';
import { TAU, PI, sat, lerp, ss, rng } from './util.js';

const piece = (seed) => new Piece({ seed, grime: 0.45, wear: 0.6, budget: [1500, 320, 90], ao: 1.1 });

/** Bell surface with radial relief fn(a, t) -> [offset, cavity]; t 0 at necking, 1 under the abacus. */
function carvedBell(pc, h, top, base, fn) {
  const y0 = -h + 0.27, y1 = -0.62;
  pc.solid({ lods: [1180, 200, 30], aw: 1 }, (b) => {
    const v0 = b.grid(128, 28, (u, v) => {
      const a = u * TAU, [d, c] = fn(a, v), e = ss(0, 0.06, v) * (1 - ss(0.94, 1, v)), r = base(v) + d * e;
      return [Math.sin(a) * r, lerp(y0, y1 + 0.02, v), Math.cos(a) * r, 1 - 0.6 * sat(c) * e];
    }, { wrap: true });
    for (let i = v0; i < b.nv; i++) b.A[i * 4 + 1] = (1 - b.A[i * 4]) * 0.5;
  });
  pc.mesh((b) => mouldings(b, h, top, y0, y1));
}
function mouldings(b, h, top, y0, y1) {
  if (b.lod === 2) { b.lathe([[1, -h], [1.15, -h + 0.2], [1.5, -h * 0.5], [top, -0.45], [top, 0], [0, 0]], 6); return; }
  const seg = b.L(16, 10, 6);
  b.lathe(b.lod ? [[1, -h], [1.2, -h + 0.13], [1.02, y0, 0.7]] : [[1, -h, 0.8], [1.17, -h + 0.06], [1.22, -h + 0.15], [1.02, y0, 0.6]], seg);
  b.lathe(b.lod ? [[1.45, y1 - 0.02, 0.6], [top, -0.42], [top, -0.08], [top - 0.1, 0], [0, 0]] : [[1.4, y1 - 0.03, 0.5], [top, -0.47, 0.9], [top - 0.1, -0.38, 0.6], [top + 0.04, -0.26], [top + 0.04, -0.05], [top - 0.03, 0], [0, 0]], seg);
}
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const bellR = (t) => 1.03 + 0.5 * t * t * t + 0.08 * t;

/** Early English stiff-leaf: two tiers of stems ending in overhanging trefoil knobs. */
function stiffleaf() {
  const pc = piece(71), h = 2.6;
  const tier = (a, t, n, ph, t0, t1, reach) => {
    const per = TAU / n, x = wrap(a - ph - Math.round((a - ph) / per) * per) / (per / 2); // -1..1 within the cell
    const s = (t - t0) / (t1 - t0); if (s < 0 || s > 1.15) return [0, 0];
    // stem widening upward, then a three-lobed head that overhangs
    const head = ss(0.45, 0.8, s), halfW = lerp(0.28, 0.95, head) * (1 - ss(0.92, 1.15, s) * 0.7);
    const q = Math.abs(x) / halfW; if (q >= 1) return [0, 0.3 * ss(1.4, 1, q)];
    const across = Math.sqrt(1 - q * q);
    const lobes = 1 - head * 0.45 * Math.exp(-(((Math.abs(x) - 0.36) / 0.13) ** 2));
    const along = Math.pow(sat(s / 0.8), 1.5) * Math.sqrt(Math.max(0, 1 - Math.max(0, (s - 0.8) / 0.3) ** 2));
    const keel = (1 - head) * 0.06 * across;
    return [(reach * along + keel + 0.05) * across * lobes, (1 - lobes) * 1.2 + (1 - across) * 0.5];
  };
  carvedBell(pc, h, 1.78, bellR, (a, t) => {
    const A = tier(a, t, 8, 0, 0.25, 0.9, 0.6), B = tier(a, t, 8, TAU / 16, 0.0, 0.48, 0.36);
    const d = Math.max(A[0], B[0]);
    return [d, Math.max(d < 0.08 ? 0.75 : 0, A[0] > B[0] ? A[1] : B[1])];
  });
  return pc;
}

/** Decorated capital: two staggered tiers of broad lobed leaves hugging the bell, tips curling outward. */
function foliage() {
  const pc = piece(72), h = 2.4, y0 = -h + 0.27, y1 = -0.62, R = rng(11), H = y1 - y0;
  const J = Array.from({ length: 16 }, () => [R.r(-0.08, 0.08), R.r(0.92, 1.08)]);
  pc.mesh((b) => {
    mouldings(b, h, 1.75, y0, y1);
    if (b.lod === 2) return;
    b.lathe([[1.03, y0, 0.55], [1.14, y0 + H * 0.5, 0.45], [1.5, y1 + 0.02, 0.45]], b.L(10, 6, 6));
    // rows [along, half width]; columns across the leaf
    const rows = b.lod ? [[0, 0.5], [0.55, 1], [1, 0.15]] : [[0, 0.4], [0.2, 0.9], [0.36, 1], [0.48, 0.76], [0.68, 1.02], [0.86, 0.72], [1, 0.2]];
    const cols = b.lod ? [-1.1, -1, 0, 1, 1.1] : [-1.1, -1, -0.5, 0, 0.5, 1, 1.1];
    const tier = (n, ph, t0, len, w, lift, lean) => {
      for (let i = 0; i < n; i++) {
        const [j, k] = J[i + (ph ? 8 : 0)], a0 = ((i + ph) / n) * TAU;
        b.grid(cols.length - 1, rows.length, (u, v, ci, ri) => {
          const under = ri === rows.length, [s, hw] = rows[Math.min(ri, rows.length - 1)], x = cols[ci];
          const t = t0 + (s * len) / H, r0 = bellR(Math.min(1, t));
          const a = a0 + lean * s * s + j * s + (Math.max(-1, Math.min(1, x)) * hw * w * k) / r0;
          const ax = Math.abs(x), sk = ax > 1.05;
          // body swells off the bell; the midrib is sunk between two swelling halves
          const out = lift * (0.25 + 0.75 * s * s) * k;
          const prof = ax > 0.9 ? 0.0 : ax > 0.1 ? 1 : b.lod ? 1 : 0.5;
          const r = under || sk ? 1.0 + 0.3 * Math.min(1, t) : r0 + 0.02 + out * (0.35 + 0.65 * prof) * (ax > 0.9 ? 0.6 : 1);
          return [Math.sin(a) * r, y0 + t * H - (under ? 0.12 : 0) - 0.1 * s * s * s, Math.cos(a) * r, under || sk ? 0.5 : lerp(0.6, 1, sat(s * 1.6)) * (ax > 0.9 ? 0.7 : ax > 0.1 ? 1 : 0.65)];
        });
      }
    };
    if (b.lod) { tier(6, 0, 0.0, 1.5, 0.8, 0.3, 0.15); return; }
    tier(6, 0.5, 0.25, 1.2, 0.74, 0.36, -0.18);
    tier(6, 0, 0.0, 1.05, 0.64, 0.44, 0.18);
  });
  return pc;
}

/** Norman cushion capital. */
function cushion() {
  const pc = piece(73), h = 2.4;
  pc.mesh((b) => {
    const A = 1.55, yb = -h + 0.3, yt = -0.5, per = b.L(10, 4, 2), rows = b.L(10, 4, 2);
    b.lathe(b.lod ? [[1, -h], [1.18, -h + 0.15], [1.02, yb]] : [[1, -h, 0.8], [1.14, -h + 0.06], [1.2, -h + 0.15], [1.14, -h + 0.25], [1.02, yb, 0.7]], b.L(16, 10, 8));
    const Rs = A * 1.47;
    for (let f = 0; f < 4; f++) b.at([0, 0, 0], { rot: [0, (f * PI) / 2, 0] }, () => {
      b.grid(per, rows, (u, v) => {
        const a = (u - 0.5) * PI * 0.5, y = lerp(yb, yt, v);
        // swelling cushion trimmed by four vertical planes
        const rc = 1.02 + (Rs - 1.02) * Math.pow(Math.sin(Math.min(1, v * 1.1) * PI * 0.5), 1.5);
        const sq = A / Math.cos(a), r = Math.min(rc, sq), x = Math.sin(a) * r, z = Math.cos(a) * r, ao = lerp(0.75, 1, sat(v * 1.5));
        return [x, y, z, ao];
      });
    });
    const prof = b.lod === 2 ? [[A, yt, 0.7], [A + 0.2, 0, 1]] : b.lod ? [[A, yt, 0.7], [A + 0.22, yt + 0.22, 1], [A + 0.22, 0, 1]] : [[A - 0.02, yt, 0.7], [A + 0.06, yt + 0.03, 0.75], [A + 0.22, yt + 0.22, 1], [A + 0.22, -0.05, 1], [A + 0.17, 0, 1]];
    for (let j = 0; j < prof.length - 1; j++) for (let f = 0; f < 4; f++) b.at([0, 0, 0], { rot: [0, (f * PI) / 2, 0] }, () => {
      const [r0, y0, a0] = prof[j], [r1, y1, a1] = prof[j + 1];
      b.grid(1, 1, (u, v) => { const r = v ? r1 : r0; return [(u * 2 - 1) * r, v ? y1 : y0, r, v ? a1 : a0]; });
    });
    const T = prof[prof.length - 1][0];
    b.quad([-T, 0, T], [T, 0, T], [T, 0, -T], [-T, 0, -T]);
  });
  return pc;
}

export const CAPITALS = [stiffleaf, foliage, cushion];
