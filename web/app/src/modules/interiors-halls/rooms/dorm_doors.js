// Styled dormitory doors.
import { Kit, PROF, v3, lerp, clamp, PI, TAU, rng, offset2, circle2, arc2, opening, spline, bez, outlineTop } from '../kit.js';
import { T, numeral, artQuad } from './dorm_kit.js';

const cache = new Map();
function cached(key, fn) { let k = cache.get(key); if (!k) { k = new Kit(2048); k.R = rng(key); fn(k); cache.set(key, k); } return k; }

function clipX(pts, x0, x1) {
  const clip = (P, inside, cut) => { const r = []; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length], ia = inside(a), ib = inside(b); if (ia) r.push(a); if (ia !== ib) r.push(cut(a, b)); } return r; };
  const at = (x) => (a, b) => [x, a[1] + ((b[1] - a[1]) * (x - a[0])) / (b[0] - a[0])];
  return clip(clip(pts, (q) => q[0] >= x0, at(x0)), (q) => q[0] <= x1, at(x1));
}
function spanAt(poly, y) {
  let lo = Infinity, hi = -Infinity;
  for (let i = 0; i < poly.length; i++) { const a = poly[i], b = poly[(i + 1) % poly.length]; if ((y - a[1]) * (y - b[1]) <= 0 && a[1] !== b[1]) { const x = lerp(a[0], b[0], (y - a[1]) / (b[1] - a[1])); lo = Math.min(lo, x); hi = Math.max(hi, x); } }
  return [lo, hi];
}
function vspan(poly, x) {
  let lo = Infinity, hi = -Infinity;
  for (let i = 0; i < poly.length; i++) { const a = poly[i], b = poly[(i + 1) % poly.length]; if ((x - a[0]) * (x - b[0]) <= 0 && Math.abs(a[0] - b[0]) > 1e-9) { const y = lerp(a[1], b[1], (x - a[0]) / (b[0] - a[0])); lo = Math.min(lo, y); hi = Math.max(hi, y); } }
  return [lo, hi];
}
function boards(k, poly, wood, bw, z, tint = 1) {
  let x0 = Infinity, x1 = -Infinity; for (const p of poly) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); }
  const n = Math.max(3, Math.round((x1 - x0) / bw));
  for (let i = 0; i < n; i++) {
    const a = x0 + ((x1 - x0) * i) / n + 0.005, b = x0 + ((x1 - x0) * (i + 1)) / n - 0.005;
    const q = clipX(poly, a, b); if (q.length < 3) continue;
    k.m(wood, tint * (0.78 + k.R() * 0.22)); k.jitterUV();
    k.slab(q, z - 0.005, z + 0.012, { bevel: 0.008 });
  }
  k.uvOff = [0, 0];
}
function stud(k, x, y, z, r = 0.016) { k.tf(x, y, z, [PI / 2, 0, 0], () => k.lathe2(0, 0, 0, [[r, 0], [r * 0.7, r * 0.6], [0, r * 0.8]], { seg: 6, crease: 80 })); }
function pull(k, x, y, z, r, mat) {
  k.m(mat);
  k.slab(Array.from({ length: 16 }, (_, i) => { const a = (i / 16) * TAU, rr = r * (i % 2 ? 0.75 : 1.05); return [x + Math.cos(a) * rr, y + Math.sin(a) * rr]; }), z, z + 0.012);
  k.ball(x, y, z + 0.025, r * 0.3, 1, 8);
  k.tf(x, y - r * 0.8, z + 0.04, [PI / 2 - 0.12, 0, 0], () => k.torus(0, 0, 0, r * 0.85, r * 0.13, 14, 5));
}
/** Strap hinge from x=hx toward dir. */
function strap(k, hx, dir, y, L, w, z, curl = true) {
  const X = (u) => hx + dir * u;
  k.slab([[X(0), y - w / 2], [X(L * 0.8), y - w * 0.3], [X(L * 0.88), y - w * 0.9], [X(L), y], [X(L * 0.88), y + w * 0.9], [X(L * 0.8), y + w * 0.3], [X(0), y + w / 2]], z, z + 0.016);
  if (curl) for (const s of [-1, 1]) {
    const pts = []; for (let j = 0; j <= 10; j++) { const a = (j / 10) * 4.6, r = w * 1.5 * (1 - j / 15); pts.push([X(L * 0.5 + Math.sin(a) * r + j * 0.003), y + s * (w * 1.5 - Math.cos(a) * r), z + 0.01]); }
    k.pipe(pts, w * 0.14, 4);
  }
  for (let u = 0.08; u < L * 0.8; u += 0.16) stud(k, X(u), y, z + 0.016, w * 0.2);
}
function plaque(k, x, y, z, year, plate, ink, round = false) {
  k.tf(x, y, z, 0, () => {
    k.m(plate);
    if (round) k.slab(circle2(0, 0, 0.15, 20), 0, 0.015, { bevel: 0.006 });
    else k.slab([[-0.2, -0.1], [-0.22, 0], [-0.2, 0.1], [0.2, 0.1], [0.22, 0], [0.2, -0.1]], 0, 0.015, { bevel: 0.005 });
    k.m(ink); numeral(k, year, round ? 0.11 : 0.12, 0.015, 0.008);
  });
}

// Each styler draws one face. poly in face coords; hx = hinge x, dir = toward the free edge.
const STYLES = {
  gryffindor: {
    wood: 'door_oak',
    face(k, poly, g, z) {
      boards(k, poly, 'oak_old', 0.17, z);
      k.m('dorm_iron');
      for (const y of [0.45, g.lim - 0.3]) strap(k, g.hx, g.dir, y, g.w * 0.85, 0.07, z + 0.012);
      k.m('gold_old'); for (let y = 0.8; y < g.lim - 0.5; y += 0.3) for (let u = 0.12; u < g.w - 0.08; u += 0.2) stud(k, g.hx + g.dir * u, y, z + 0.012, 0.014);
      pull(k, g.fx - g.dir * 0.14, 1.1, z + 0.012, 0.08, 'gold_old');
    },
  },
  ravenclaw: {
    wood: 'dorm_r_wood',
    face(k, poly, g, z) {
      const cx = (g.hx + g.fx) / 2, pw = g.w - 0.22;
      k.m('dorm_r_wood', 0.9);
      // frame stiles and two raised panels, the upper one arched
      const inner = offset2(g.cw, -0.03, true);
      k.mould(inner, [[-0.07, 0], [-0.06, 0.02], [0, 0.02], [0.01, 0]], z, { loop: true, inside: [-0.03, -0.05] });
      k.rb(cx, 0.55, z + 0.012, pw - 0.04, 0.7, 0.03, 0.014);
      k.rb(cx, 0.55, z + 0.03, pw - 0.18, 0.54, 0.02, 0.01);
      const top = Math.min(vspan(poly, cx - pw / 2)[1], vspan(poly, cx + pw / 2)[1]);
      const ph = Math.max(0.5, top - 1.15);
      k.tf(cx, 1.05, z, 0, () => {
        const out = opening(pw - 0.04, ph, 'rise', pw * 0.6, 6);
        k.m('paint', T('#26365c')); k.slab(out, 0, 0.012, { bevel: 0.005 });
        k.m('bronze'); k.archMould(out, [[0, 0], [0, 0.02], [0.015, 0.028], [0.03, 0.02], [0.035, 0]], 0);
        // eight-point star
        const star = Array.from({ length: 16 }, (_, i) => { const a = (i / 16) * TAU, r = i % 2 ? 0.05 : i % 4 ? 0.11 : 0.16; return [Math.cos(a) * r, ph * 0.55 + Math.sin(a) * r]; });
        k.slab(star, 0.012, 0.03);
      });
      pull(k, g.fx - g.dir * 0.1, 1.0, z + 0.02, 0.07, 'bronze');
    },
  },
  slytherin: {
    wood: 'dorm_s_wood',
    face(k, poly, g, z, year, main) {
      boards(k, poly, 'dorm_s_wood', 0.2, z);
      k.m('dorm_iron');
      for (const y of [0.4, 1.25, g.lim - 0.25]) {
        const [a, b] = spanAt(poly, y);
        k.rb((a + b) / 2, y, z + 0.022, b - a - 0.02, 0.09, 0.022, 0.006);
        for (let x = a + 0.1; x < b - 0.05; x += 0.18) stud(k, x, y, z + 0.033, 0.018);
      }
      // silver serpent on the meeting stile
      k.m('dorm_silver');
      const sx = g.fx - g.dir * 0.2;
      const pts = []; for (let i = 0; i <= 16; i++) { const t = i / 16; pts.push([sx + Math.sin(t * 9) * 0.05, 1.4 + t * 0.75, z + 0.03]); }
      k.pipe(pts, (t) => 0.008 + 0.016 * Math.sin(Math.min(1, t * 1.1) * PI * 0.8), 5);
      k.ell(pts[16][0], pts[16][1] + 0.03, z + 0.035, 0.03, 0.045, 0.02, 6);
      pull(k, g.fx - g.dir * 0.16, 1.08, z + 0.012, 0.1, 'dorm_silver');
      if (main) plaque(k, (g.hx + g.fx) / 2 - g.dir * 0.1, 1.75, z + 0.012, year, 'ebony', 'dorm_silver');
    },
  },
  hufflepuff: {
    wood: 'dorm_h_wood',
    face(k, poly, g, z, year) {
      boards(k, poly, 'dorm_h_wood', 0.2, z);
      // bent rim following the circle
      k.m('dorm_h_wood2');
      k.mould(offset2(g.cw, -0.02, true), [[-0.1, 0], [-0.09, 0.03], [-0.02, 0.035], [0.01, 0.02], [0.015, 0]], z, { loop: true, inside: [-0.05, -0.05], crease: 60 });
      // copper straps and a central boss
      k.m('dorm_copper');
      for (const y of [0.5, 1.5]) { const [a, b] = spanAt(poly, y); const hx = g.dir > 0 ? a : b; strap(k, hx + g.dir * 0.05, g.dir, y, (b - a) * 0.55, 0.07, z + 0.012); }
      const cx = (g.x0 + g.x1) / 2, cy = 1.0;
      k.tf(cx, cy, z + 0.012, [PI / 2, 0, 0], () => {
        k.lathe2(0, 0, 0, [[0.13, 0], [0.12, 0.015], [0.05, 0.03], [0.035, 0.06], [0.06, 0.09], [0.05, 0.12], [0, 0.13]], { seg: 16, crease: 60 });
      });
      k.m('brass'); for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; stud(k, cx + Math.cos(a) * 0.62, cy + Math.sin(a) * 0.62, z + 0.012, 0.016); }
      plaque(k, cx, 1.32, z + 0.012, year, 'dorm_h_wood2', 'brass', true);
    },
  },
};

/** Custom leaf builder for doors.js. */
export function doorLeaf(house, year, dbl, hingeSide = 1) {
  return ({ D, addLeaf, out, hw }) => {
    const S = STYLES[house];
    const inner = out.map(([x, y]) => [x * 0.995, Math.max(0.01, y * 0.997)]);
    const mk = (sgn, x0, x1, main) => {
      const hinge = sgn > 0 ? -hw : hw;
      const poly = clipX(inner, x0, x1).map(([x, y]) => [x - hinge, y]);
      const key = `${house}|${sgn}|${hw.toFixed(2)}|${D.h}|${house === 'slytherin' || house === 'hufflepuff' ? year : 0}`;
      const src = cached(key, (k) => {
        const t = 0.08;
        k.m(S.wood, 0.8); k.slab(poly, -t / 2, t / 2, { back: true, bevel: 0.01 });
        for (const s of [1, -1]) k.tf(0, 0, 0, s > 0 ? 0 : PI, () => {
          const P = poly.map(([x, y]) => [x * s, y]);
          let a = Infinity, b = -Infinity, top = 0; for (const p of P) { a = Math.min(a, p[0]); b = Math.max(b, p[0]); top = Math.max(top, p[1]); }
          const dir = sgn * s, hx = dir > 0 ? a : b, fx = dir > 0 ? b : a;
          let area = 0; for (let i = 0; i < P.length; i++) { const p = P[i], q = P[(i + 1) % P.length]; area += p[0] * q[1] - q[0] * p[1]; }
          const cw = area > 0 ? P.slice().reverse() : P;
          const lim = Math.min(vspan(P, hx + dir * 0.08)[1], vspan(P, fx - dir * 0.08)[1]);
          S.face(k, P, { hx, fx, dir, w: b - a, x0: a, x1: b, top, lim, cw }, t / 2, year, main);
        });
      });
      addLeaf((k) => k.put(src), [hinge, 0, 0], { type: 'swing', a: -sgn * (D.angle || 1.7) });
    };
    if (dbl) { mk(1, -hw - 1, -0.005, false); mk(-1, 0.005, hw + 1, true); } else mk(hingeSide, -hw - 1, hw + 1, true);
  };
}

export function dormDoors(W) {
  const plan = W.ctx.plan, out = {};
  for (const d of plan.doors) {
    const A = plan.room(d.a), B = plan.room(d.b);
    const R = A?.kind === 'dorm' ? A : B?.kind === 'dorm' ? B : null;
    if (!R) continue;
    const swing = R === B ? 1 : -1;
    if (R.house === 'slytherin') out[d.id] = { double: true, swing, angle: 1.65, wallMat: 'dorm_s_wall', floorMat: 'dorm_s_floor', trimMat: 'dorm_s_trim', leaf: { wood: 'ebony', handleMat: 'silver', full: true, studs: 0.4 }, custom: doorLeaf('slytherin', R.year || 1, true) };
    else if (R.house === 'hufflepuff') out[d.id] = { swing, leafAt: swing > 0 ? 0.92 : 0.08, angle: 1.75, wallMat: 'dorm_h_wall', floorMat: 'dorm_h_floor', trimMat: 'dorm_h_wood', ribs: 0.9, leaf: { wood: 'honey', handleMat: 'copper' }, custom: doorLeaf('hufflepuff', R.year || 1, false, (R.year || 1) % 2 ? -1 : 1) }; // hinge on the side of the coat pegs
    else if (STYLES[R.house]) out[d.id] = { swing, custom: doorLeaf(R.house, R.year || 1, d.width > 2) };
  }
  return out;
}
