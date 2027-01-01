// Template meshes: K copies of a parametric block. The vertex shader places every vertex.
import { K } from './surfaces.js';

// Vertex encoding: pos = (xval, yval, xmode), normal = (ymode, 0, 4), uv = (slot, lod)
class TB {
  constructor() { this.v = []; this.i = []; }
  get n() { return this.v.length / 7; }
  vert(x, y) { this.v.push(x[1], y[1], x[0], y[0], 0, 0, 0); return this.n - 1; }
  tri(a, b, c) { this.i.push(a, b, c); }
  quad(a, b, c, d, flip) { // a b / d c  (a bottom-left, counter-clockwise)
    if (flip) this.i.push(a, b, d, b, c, d); else this.i.push(a, b, c, a, c, d);
  }
  /** Replicate the single template K times. */
  build(mat, lod) {
    const n1 = this.n, n = n1 * K, buf = new ArrayBuffer(n * 64), F = new Float32Array(buf), U = new Uint32Array(buf), v = this.v;
    for (let k = 0; k < n1; k++) {
      const s = k * 7, o = k * 16;
      F[o] = v[s]; F[o + 1] = v[s + 1]; F[o + 2] = v[s + 2]; U[o + 3] = mat;
      F[o + 4] = v[s + 3]; F[o + 5] = v[s + 4]; F[o + 6] = 4;
      U[o + 7] = 0xff; F[o + 9] = lod; U[o + 10] = 0xffffffff; U[o + 11] = 0x7f000000;
    }
    const I = new Uint32Array(this.i.length * K), m = this.i.length;
    for (let c = 0; c < K; c++) {
      if (c) U.copyWithin(c * n1 * 16, 0, n1 * 16);
      for (let k = 0; k < n1; k++) F[(c * n1 + k) * 16 + 8] = c;
      for (let j = 0; j < m; j++) I[c * m + j] = this.i[j] + c * n1;
    }
    return { vertices: buf, indices: I, vertexCount: n, bounds: { min: [-1, -1, -1], max: [1, 1, 1], center: [0, 0, 0], radius: 1 } };
  }
}

function grid(tb, AX, AY) {
  const base = tb.n, W = AX.length, H = AY.length;
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) tb.vert(AX[i], AY[j]);
  for (let j = 0; j < H - 1; j++) for (let i = 0; i < W - 1; i++) {
    const a = base + j * W + i;
    tb.quad(a, a + 1, a + W + 1, a + W, (i < (W - 1) / 2) !== (j < (H - 1) / 2));
  }
}

// Stone patch axis. mode -1/+1: band stop, val in [0,1] across the edge band. mode 0: interior fraction.
function stoneAxis(band, inner) {
  const a = [];
  for (const t of band) a.push([-1, t]);
  for (let i = 1; i <= inner; i++) a.push([0, i / (inner + 1)]);
  for (let i = band.length - 1; i >= 0; i--) a.push([1, band[i]]);
  return a;
}

export const STONE_LODS = {
  // dressed: crisp chamfer
  fine: [{ band: [0, 0.35, 1], ix: 1, iy: 0 }, { band: [0, 1], ix: 0, iy: 0 }, { band: [0, 1], ix: 0, iy: 0 }],
  // rough: denser sampling of the baked relief
  rough: [{ band: [0, 0.5, 1], ix: 3, iy: 1 }, { band: [0, 0.5, 1], ix: 1, iy: 0 }, { band: [0, 1], ix: 0, iy: 0 }],
  big: [{ band: [0, 0.3, 0.5, 1], ix: 5, iy: 3 }, { band: [0, 0.5, 1], ix: 2, iy: 1 }, { band: [0, 1], ix: 1, iy: 0 }],
};

export function stoneMesh(kind, lod, mat) {
  const D = STONE_LODS[kind][lod], tb = new TB();
  grid(tb, stoneAxis(D.band, D.ix), stoneAxis(D.band, D.iy));
  return tb.build(mat, lod);
}

// Slate. x: [-1,0] skirt, [-1,1] edge, [-1,2] end of corner chip, [0,t] interior, mirrored on the right.
// y: [-1,0] lip root, [-1,1] lip top, [-1,2] bevel, [0,t] knee, [1,1] upper end.
export const SLATE_LODS = {
  slate: [{ cols: 5, chip: true, side: true, bev: true, mid: true }, { cols: 2, chip: true, side: false }, { cols: 1 }],
  stone: [{ cols: 7, chip: true, side: true, bev: true, mid: true }, { cols: 3, chip: true, side: true }, { cols: 1 }],
  fish: [{ cols: 8, side: true, bev: true, mid: true }, { cols: 6, mid: true }, { cols: 4, mid: true }],
};

/** Stitch a dense lower row to a sparser upper row. Both rows are lists of [index, t]. */
function stitch(tb, A, B) {
  let i = 0, j = 0;
  while (i < A.length - 1 || j < B.length - 1) {
    const advA = j === B.length - 1 || (i < A.length - 1 && A[i + 1][1] <= B[j + 1][1] + 1e-6);
    if (advA && j < B.length - 1 && Math.abs(A[i + 1][1] - B[j + 1][1]) < 1e-6) { tb.quad(A[i][0], A[i + 1][0], B[j + 1][0], B[j][0], A[i][1] < 0.5); i++; j++; }
    else if (advA) { tb.tri(A[i][0], A[i + 1][0], B[j][0]); i++; }
    else { tb.tri(A[i][0], B[j + 1][0], B[j][0]); j++; }
  }
}

export function slateMesh(kind, lod, mat) {
  const D = SLATE_LODS[kind][lod], tb = new TB();
  const cols = [[[-1, 1], 0]];
  const c0 = D.chip ? 0.1 : 0;
  if (D.chip) cols.push([[-1, 2], c0]);
  for (let i = 1; i < D.cols; i++) cols.push([[0, i / D.cols], c0 + ((1 - 2 * c0) * i) / D.cols]);
  if (D.chip) cols.push([[1, 2], 1 - c0]);
  cols.push([[1, 1], 1]);
  const row = (y, cs = cols) => cs.map(([x, t]) => [tb.vert(x, y), t]);
  const rows = [row([-1, 0]), row([-1, 1])];
  if (D.bev) rows.push(row([-1, 2]));
  for (let r = 0; r < rows.length - 1; r++) stitch(tb, rows[r], rows[r + 1]);
  let last = rows[rows.length - 1];
  const ends = [cols[0], cols[cols.length - 1]];
  const upper = [];
  if (D.mid) { const m = row([0, 0.5], [cols[0], [[0, 0.5], 0.5], cols[cols.length - 1]]); stitch(tb, last, m); last = m; upper.push(m); }
  const top = row([1, 1], ends);
  stitch(tb, last, top); upper.push(top);
  if (D.side) {
    for (const s of [-1, 1]) {
      const pick = (r) => (s < 0 ? r[0][0] : r[r.length - 1][0]);
      const chain = [...rows.slice(1), ...upper].map(pick);
      const ys = [[-1, 1], ...(D.bev ? [[-1, 2]] : []), ...(D.mid ? [[0, 0.5]] : []), [1, 1]];
      // the root of the side skirt starts at the lip root
      let prevIn = chain[0], prevOut = pick(rows[0]);
      for (let k = 1; k < chain.length; k++) {
        const o = tb.vert([s, 0], ys[k]);
        if (s < 0) tb.quad(prevOut, prevIn, chain[k], o); else tb.quad(prevIn, prevOut, o, chain[k]);
        prevIn = chain[k]; prevOut = o;
      }
    }
  }
  return tb.build(mat, lod);
}
