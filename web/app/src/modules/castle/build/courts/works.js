// Larger one-off works: terraces on retaining walls, gateways, pavilions.
import { opening, PROF, voussoirs } from '../../kit/arch.js';
import * as KP from '../../kit/parts.js';
import * as L from '../kitlib.js';
import { clamp, lerp, hash, gbox, gquad, wood, plank, area2, stone } from './util.js';
import { useLight } from './cloister.js';
import { PM, patch } from './paving.js';
import { polyCollider } from './features.js';

const TAG = 'castle.court';
/** Enter a frame on edge a->b with +Z pointing outward (nx,nz). Returns length. */
export function edgeFrame(g, a, b, y, nx, nz) {
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
  g.wall((a[0] + b[0]) / 2, y, (a[1] + b[1]) / 2, nx, nz);
  return l;
}
export function outN(P, i) {
  const a = P[i], b = P[(i + 1) % P.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, sg = area2(P) > 0 ? 1 : -1;
  return [((b[1] - a[1]) / l) * sg, (-(b[0] - a[0]) / l) * sg];
}

/**
 * Terrace deck over polygon P at absolute height y.
 * kinds[i] per edge: 'steps' | 'retain' | 'edge' | 'none'
 */
export function terrace(K, P, y, kinds, o = {}) {
  const C = K.C, g = C.g, lod = g.lod, wm = o.wm || 'perpendicular', trim = o.trim || 'trim_pale', rise = y - K.fy;
  patch(g, P, y, o.top || 'flags', o.tone || [1.02, 1.01, 1], o.F || K.F, { uvs: o.uvs });
  g.reset();
  polyCollider(C, P, K.y - 3, y);
  for (let i = 0; i < P.length; i++) {
    const kind = kinds[i] || 'edge'; if (kind === 'none') continue;
    const a = P[i], b = P[(i + 1) % P.length], [nx, nz] = outN(P, i);
    if (Math.hypot(b[0] - a[0], b[1] - a[1]) < 0.1) continue;
    const l = edgeFrame(g, a, b, y, nx, nz), h = l / 2;
    if (kind === 'steps') {
      const n = Math.max(1, Math.round(rise / 0.16)), tr = o.tread ?? 0.42, run = n * tr;
      g.at(0, -rise, run);
      KP.steps(g, l, rise, { tread: tr, riser: rise / n, wear: 0.015 });
      C.ramp([0, 0, 0.05], [0, rise, -run], l, TAG);
      g.pop();
    } else {
      let lo = 0;
      for (let k = 0; k <= 6; k++) { const t = k / 6, x = lerp(a[0], b[0], t), z = lerp(a[1], b[1], t); lo = Math.min(lo, K.ground(x + nx * 1.5, z + nz * 1.5) - y, kind === 'retain' ? K.ground(x + nx * 5, z + nz * 5) - y : 0); }
      const D = kind === 'retain' ? clamp(-lo + 4, 3, o.maxD ?? 30) : Math.max(rise + 0.6, Math.min(-lo + 1, 6));
      // cornice under the deck edge
      g.mat(trim);
      g.mould(-h - 0.05, h + 0.05, lod ? [[-0.05, -0.5], [0.2, -0.25], [0.2, 0], [-0.5, 0]] : [[-0.05, -0.6, 0.6], [0.08, -0.5], [0.1, -0.38, 0.8], [0.22, -0.28], [0.24, -0.06], [0.18, 0], [-0.5, 0]]);
      if (kind === 'retain' && D > 6) {
        const nb = Math.max(1, Math.round(l / 5)), bw = l / nb, ah = Math.min(D - 3, 9);
        g.mat('footing');
        if (bw > 3 && ah > 4) {
          const op = opening('round', bw - 1.8, ah, g.L(7, 4, 2), { maxRise: ah * 0.5 });
          const holes = []; for (let k = 0; k < nb; k++) holes.push({ x: -h + (k + 0.5) * bw, y: -1.2 - ah, op });
          KP.wallWithHoles(g, -h, -1.2 - ah, h, -0.4, holes);
          for (const q of holes) {
            g.at(q.x, q.y, 0);
            g.mat('footing').sweep(op.path, [[0, -1.2, 0.4], [0, 0, 0.8]]);
            g.ao(0.55).damp(0.3).fill(op.path, -1.2).reset(); g.floor(-op.w / 2, -1.2, op.w / 2, 0, 0);
            if (lod === 0) { g.mat('trim_dark'); voussoirs(g, op, 0.6, -0.1, 0.12, 11, true); }
            g.pop();
          }
          g.mat('footing');
          const yb = -1.2 - ah;
          g.mould(-h - 0.3, h + 0.3, [[1.6, -D - 15], [1.2, yb - 1], [0.5, yb - 0.6], [0.5, yb], [-1.3, yb]]);
          for (let k = 0; k <= nb; k++) { const x = clamp(-h + k * bw, -h + 0.6, h - 0.6); g.taper(x, 0.6, -D - 10, yb, 1.8, 3.2, 1.4, 2.0, -0.4); g.taper(x, 0.2, yb, -1.4, 1.3, 1.8, 1.0, 0.6, -0.5); }
        } else g.mould(-h - 0.2, h + 0.2, [[1.2, -D - 12], [0.8, -D * 0.5], [0, -0.4]]);
        if (C.rec && o.ivy !== false && hash(a[0], a[1]) < 0.5 && l > 5) { const t = g.td(1, 0, 0); C.ivy.push({ o: g.tp(-h + 0.5, -7, 0.3), t: [t[0], t[2]], n: [nx, nz], w: l - 1, h: 6.6, seed: hash(a[0], 1), kind: 'hang', holes: [] }); }
      } else {
        g.mat(D > 2.5 && kind === 'retain' ? 'footing2' : wm);
        gquad(g, [-h, -D, 0], [h, -D, 0], [h, -0.4, 0], [-h, -0.4, 0], 0.6, 1, 0.3, 0);
        if ((D < 2.5 || kind === 'edge') && lod < 2) { g.mat(trim).mould(-h, h, [[0.1, -rise - 0.3], [0.1, -rise + 0.12], [0, -rise + 0.2]]); }
      }
    }
    g.pop();
  }
}

/** Gateway of two piers carrying braziers, spanning a->b. */
export function gateway(K, a, b, o = {}) {
  const C = K.C, g = C.g, l = Math.hypot(b[0] - a[0], b[1] - a[1]);
  g.at((a[0] + b[0]) / 2, K.fy, (a[1] + b[1]) / 2, Math.atan2(-(b[1] - a[1]), b[0] - a[0]));
  const wm = o.wm || 'rubble', trim = o.trim || 'trim', H = o.h ?? 3.2;
  for (const s of [-1, 1]) {
    const x = s * l / 2;
    g.at(x, 0, 0);
    g.mat(wm); gbox(g, -0.6, -1, -0.6, 0.6, H, 0.6, { damp: 0.3 });
    g.mat(trim);
    const sq = [[-0.6, 0.6], [0.6, 0.6], [0.6, -0.6], [-0.6, -0.6]];
    g.run(sq, PROF.plinth(-0.5, 0.6, 0.14, Math.max(g.lod, 1)), { closed: true });
    g.run(sq, PROF.cornice(H + 0.1, 0.18, Math.max(g.lod, 1), -0.1), { closed: true });
    g.floor(-0.7, -0.7, 0.7, 0.7, H + 0.1);
    if (g.lod === 0) for (let k = 0; k < 6; k++) { const yy = 0.7 + k * 0.38, w = k % 2 ? 0.35 : 0.22; for (const [cx, cz] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) g.box(cx * 0.62 - (cx > 0 ? w : 0), yy, cz * 0.62 - (cz > 0 ? 0.57 - w : 0), cx * 0.62 + (cx < 0 ? w : 0), yy + 0.34, cz * 0.62 + (cz < 0 ? 0.57 - w : 0), (cx > 0 ? 'x' : 'X') + (cz > 0 ? 'z' : 'Z')); }
    C.solid(-0.65, -0.5, -0.65, 0.65, H, 0.65, TAG);
    if (o.fire !== false) L.brazierAt(C, 0, H + 0.05, 0, { s: 0.9, col: false, light: s > 0 && useLight(K), i: 22, r: 15 });
    else L.beastAt(C, 0, H + 0.1, 0, 1.6, s > 0 ? 1 : 0, o.face || 0);
    // open timber gate leaf
    if (o.leaves !== false) {
      g.at(-s * 0.65, 0, 0, s * (o.swing ?? 1.25));
      const w = Math.min(2.4, l / 2 - 0.7);
      const x0 = s > 0 ? -w : 0, x1 = s > 0 ? 0 : w;
      g.mat('oak').box(x0, 0.15, -0.05, x1, 2.3, 0.05);
      if (g.lod < 2) { g.mat('iron'); for (const yy of [0.5, 1.9]) g.box(x0, yy, -0.07, x1, yy + 0.1, 0.07); }
      g.pop();
    }
    g.pop();
  }
  if (o.arch) {
    const w = l - 1.2, op = opening('round', w, H + w * 0.5 - 0.4, g.L(8, 5, 3));
    g.mat(wm);
    for (const z of [0.4, -0.4]) { g.at(0, 0, z, z < 0 ? Math.PI : 0); KP.wallWithHoles(g, -w / 2, 0, w / 2, op.h + 0.6, [{ x: 0, y: 0, op }]); g.pop(); }
    g.floor(-w / 2, -0.4, w / 2, 0.4, op.h + 0.6);
    g.mat(trim).sweep(op.head, [[0, -0.4, 0.7], [0, 0.4, 0.9]]);
    if (g.lod === 0) { voussoirs(g, op, 0.5, 0.35, 0.48, 13, true); g.at(0, 0, 0, Math.PI); voussoirs(g, op, 0.5, 0.35, 0.48, 13, true); g.pop(); }
    g.mould(-w / 2, w / 2, PROF.coping(op.h + 0.6, 0.8, 1), { z: 0.4 });
  }
  g.pop();
}

/** Open timber pavilion with a pyramidal roof, for spectators. */
export function pavilion(K, it) {
  const C = K.C, g = C.g, lod = g.lod, { hx, hz } = it, y0 = it.h ?? 0.5, eave = y0 + 2.9;
  g.at(it.x, K.fy, it.z, it.yaw);
  const n = Math.max(1, Math.round(hx / 1.8));
  for (let i = 0; i <= n * 2; i++) for (const s of [-1, 1]) {
    const x = -hx + (i / (n * 2)) * hx * 2;
    g.mat('trim'); stone(g, x - 0.2, -0.2, s * hz - 0.2, x + 0.2, y0 + 0.15, s * hz + 0.2);
    plank(g, x - 0.1, y0, s * hz - 0.1, x + 0.1, eave, s * hz + 0.1, 'oak');
    C.pillar(x, 0, s * hz, 0.15, eave, TAG);
    if (lod < 2) for (const k of [-1, 1]) if ((k > 0 && i < n * 2) || (k < 0 && i > 0)) wood(g, [x, eave - 0.8, s * hz], [x + k * 0.7, eave - 0.1, s * hz], 0.09, 0.1, { mat: 'oak' });
  }
  for (const s of [-1, 1]) { plank(g, -hx - 0.2, eave - 0.2, s * hz - 0.1, hx + 0.2, eave, s * hz + 0.1, 'oak'); plank(g, s * hx - 0.1, eave - 0.2, -hz, s * hx + 0.1, eave, hz, 'oak'); }
  // back rail
  if (lod < 2) { plank(g, -hx, y0 + 0.9, -hz - 0.04, hx, y0 + 1.0, -hz + 0.04); for (let x = -hx + 0.3; x < hx; x += lod ? 0.9 : 0.3) g.mat('timber').box(x - 0.03, y0, -hz - 0.02, x + 0.03, y0 + 0.9, -hz + 0.02, 'yY'); }
  C.solid(-hx, 0, -hz - 0.1, hx, y0 + 1, -hz + 0.1, TAG);
  const e = 0.6, rx = Math.max(0.3, hx - hz), ry = eave + hz * 1.1 + 0.4, X = hx + e, Z = hz + e, ey = eave - 0.15;
  g.mat(it.roof || 'slate');
  g.quad([-X, ey, Z], [X, ey, Z], [rx, ry, 0], [-rx, ry, 0]); g.quad([X, ey, -Z], [-X, ey, -Z], [-rx, ry, 0], [rx, ry, 0]);
  g.triangle([X, ey, Z], [X, ey, -Z], [rx, ry, 0]); g.triangle([-X, ey, -Z], [-X, ey, Z], [-rx, ry, 0]);
  g.mat('oak').ao(0.55); g.floor(-X, -Z, X, Z, ey, true); g.ao(1);
  g.mat('timber_h').box(-X, ey - 0.12, -Z, X, ey, Z, 'yY');
  g.mat('leadwork').box(-rx - 0.05, ry - 0.08, -0.08, rx + 0.05, ry + 0.08, 0.08);
  for (const s of [-1, 1]) L.fin(C, s * rx, ry, 0, 0.5);
  C.addFlag(0, ry + 2.4, 0, 1.8, it.house ?? 4); g.mat('iron').cyl(0, ry, 0, 0.04, 0.03, 2.5, 5);
  if (lod < 2) for (let i = 0; i < n * 2; i++) { const x = -hx + ((i + 0.5) / (n * 2)) * hx * 2; C.addBanner(x, eave - 0.2, hz + 0.14, 0.7, 0.9, (i + (it.house || 0)) % 4); }
  C.ice([-X, ey - 0.12, Z], [X, ey - 0.12, Z], 0.5);
  L.perch(C, rx, ry + 0.1, 0);
  g.pop();
}

/** Low timber-edged sand ring or rectangle is drawn by lawn(); this adds corner posts. */
export function ringPosts(K, P, o = {}) {
  const C = K.C, g = C.g;
  P.forEach((p, i) => {
    g.at(p[0], K.fy, p[1], hash(p[0], p[1]) * 3);
    plank(g, -0.09, -0.2, -0.09, 0.09, o.h ?? 1.3, 0.09, 'oak');
    g.mat('iron').cone(0, o.h ?? 1.3, 0, 0.1, 0.2, 4);
    C.pillar(0, 0, 0, 0.12, 1.3, TAG);
    g.pop();
    const q = P[(i + 1) % P.length];
    if (o.rope && g.lod === 0 && !(o.gap && o.gap(i))) {
      g.mat(PM('paint')).tint(0.4, 0.32, 0.2);
      const pts = []; for (let k = 0; k <= 6; k++) { const t = k / 6; pts.push([lerp(p[0], q[0], t), K.fy + 1.05 - Math.sin(t * Math.PI) * 0.25, lerp(p[1], q[1], t)]); }
      g.tube(pts, 0.025, 4); g.tint(1);
    }
  });
}
