// Carved serpents and the colossal face of the Chamber of Secrets.
import { sd, sdChain, sculpt, emitSculpt } from '../civic/common.js';
import { PI, lerp, curve, smooth, ell, cached } from './common.js';

const K = (p, k) => ((p.k = k), p);
const SUB = (p, k = 0.02) => ((p.sub = true), (p.k = k), p);
const both = (f) => { f(1); f(-1); };

/** Emit a sculpt with UVs scaled for large pieces. */
function emit(g, S, uv = 1, dark = 1) {
  const base = g.vcount;
  for (let i = 0; i < S.A.length; i++) {
    const x = S.P[i * 3], y = S.P[i * 3 + 1], z = S.P[i * 3 + 2];
    g.ao(Math.pow(S.A[i], dark)); g.vertex(x, y, z, S.N[i * 3], S.N[i * 3 + 1], S.N[i * 3 + 2], (x + z * 0.7) * uv, (y + z * 0.4) * uv);
  }
  g.ao(1);
  for (let i = 0; i < S.I.length; i += 3) g.tri(base + S.I[i], base + S.I[i + 1], base + S.I[i + 2]);
}

// ------------------------------------------------------------------ serpent head, about 1.4 m long, facing +Z
const JAW = 0.5;
const jaw = (x, y, z) => [x, -0.08 + y * Math.cos(JAW) - z * Math.sin(JAW), 0.15 + y * Math.sin(JAW) + z * Math.cos(JAW)];
function serpentMesh() {
  return sculpt('chamber_serpent', () => {
    const P = [];
    P.push(sd.cap([0, 0, -0.5], [0, 0.02, 0.1], 0.24, 0.27));
    P.push(sd.ell([0, 0.12, 0.3], [0.4, 0.22, 0.42]));
    P.push(sd.cap([0, 0.12, 0.45], [0, 0.1, 1.15], 0.24, 0.15));
    P.push(K(sd.box([0, 0.1, 0.85], [0.2, 0.1, 0.36], 0.08), 0.08));
    P.push(K(sd.cap([0, 0.3, 0.2], [0, 0.22, 1.1], 0.06, 0.04), 0.05)); // ridge
    // dropped jaw
    P.push(sd.cap([0, -0.05, 0.0], jaw(0, -0.05, 0.3), 0.2, 0.14));
    both((s) => {
      P.push(K(sd.cap(jaw(s * 0.26, -0.04, 0.1), jaw(s * 0.1, -0.04, 1.0), 0.09, 0.06), 0.06));
      P.push(K(sd.ell([s * 0.3, 0.02, 0.25], [0.16, 0.17, 0.26]), 0.08)); // jaw muscle
      P.push(K(sd.cap([s * 0.16, 0.27, 0.95], [s * 0.36, 0.33, 0.5], 0.05, 0.08), 0.04)); // brow
      P.push(K(sd.cap([s * 0.36, 0.33, 0.5], [s * 0.36, 0.3, 0.1], 0.08, 0.05), 0.04));
      sdChain(P, smooth([[s * 0.25, 0.25, 0.15], [s * 0.36, 0.42, -0.15], [s * 0.38, 0.5, -0.5]], 2), 0.09, 0.025, 0.03); // horn
      sdChain(P, [[s * 0.38, 0.05, 0.15], [s * 0.55, 0.08, -0.15], [s * 0.62, 0.1, -0.4]], 0.08, 0.025, 0.03);
      P.push(SUB(sd.sph([s * 0.33, 0.2, 0.62], 0.085), 0.02));
      P.push(SUB(sd.sph([s * 0.09, 0.2, 1.2], 0.04), 0.01));
    });
    P.push(K(sd.cap(jaw(0, -0.07, 0.2), jaw(0, -0.06, 0.95), 0.1, 0.06), 0.08));
    for (let i = 0; i < 4; i++) P.push(K(sd.cap([0, 0.28 - i * 0.02, 0.15 - i * 0.18], [0, 0.45 - i * 0.04, 0.0 - i * 0.2], 0.06, 0.02), 0.03));
    P.push(SUB(sd.ell([0, -0.12, 0.85], [0.17, 0.1, 0.45]), 0.03)); // palate
    return P;
  }, 0.065, 0.08);
}
export function serpentHead(g, s = 1) {
  const src = cached('chamber_shead', (q) => {
    q.m('dungeons_jade'); emit(q, serpentMesh(), 1.5, 1.5);
    q.m('dungeons_oldbone').c(0.7);
    both((k) => {
      q.tube(curve(5, (t) => [k * 0.15, 0.04 - t * 0.42, 1.02 + 0.06 * Math.sin(t * 2.5)]), (t) => 0.045 * (1 - t) + 0.004, { seg: 5 });
      for (let i = 0; i < 4; i++) { const z = 0.45 + i * 0.13, x = k * lerp(0.24, 0.19, i / 3); q.rod([x, 0.04, z], [x, -0.1, z], 0.025, 0.004, 4, false); q.rod(jaw(k * lerp(0.22, 0.13, i / 3), 0.0, z - 0.1), jaw(k * lerp(0.22, 0.13, i / 3), 0.12, z - 0.1), 0.022, 0.004, 4, false); }
    });
    q.m('dungeons_emerald').c(0.1, 0.5, 0.22); both((k) => ell(q, k * 0.29, 0.2, 0.62, 0.05, 0.04, 0.065, 8)); q.c(1);
  });
  g.in(0, 0, 0, 0, () => g.stamp(src), s);
}

/** Serpent body with a ridged back. */
export function serpentBody(g, path, r0, r1, o = {}) {
  const n = path.length, rf = o.rf || ((t) => lerp(r0, r1, t));
  g.tube(path, (t) => rf(t) * (1 + 0.035 * Math.sin(t * (o.rings || 160))), { seg: o.seg || 10 });
  if (o.spine) {
    const every = Math.max(1, Math.round(n / o.spine));
    for (let i = every; i < n - 2; i += every) {
      const p = path[i], q = path[i + 1], r = rf(i / n), out = o.out ? o.out(p) : [0, 1, 0];
      const d = [q[0] - p[0], q[1] - p[1], q[2] - p[2]], l = Math.hypot(...d) || 1;
      g.rod([p[0] + out[0] * r * 0.8, p[1] + out[1] * r * 0.8, p[2] + out[2] * r * 0.8], [p[0] + out[0] * r * 1.3 - (d[0] / l) * r, p[1] + out[1] * r * 1.3 - (d[1] / l) * r, p[2] + out[2] * r * 1.3 - (d[2] / l) * r], r * 0.3, 0.01, 4, false);
    }
  }
}

// ------------------------------------------------------------------ the colossal face, in metres. Eyes at y=0, facing +Z.
function faceMesh() {
  return sculpt('chamber_face', () => {
    const P = [];
    // shoulders and chest emerging from the wall
    P.push(K(sd.ell([0, -9.5, -0.5], [6.2, 4.5, 2.6]), 1.2));
    P.push(K(sd.cap([0, -3, 0.5], [0, -7, 0.5], 2.0, 2.4), 0.8));
    for (let i = -5; i <= 5; i++) if (Math.abs(i) > 1) sdChain(P, curve(6, (t) => [i * 1.0 * (0.8 + t * 0.3), lerp(-6.5 - Math.abs(i) * 0.4, -11, t), 1.6 + (1 - Math.abs(i) / 6) * 0.8]), 0.35, 0.4, 0.3);
    // cranium and long gaunt face
    P.push(sd.ell([0, 1.8, 0.2], [3.0, 3.6, 3.0]));
    P.push(sd.ell([0, -0.8, 1.1], [2.5, 3.6, 2.2]));
    P.push(sd.ell([0, -3.0, 1.6], [1.9, 2.0, 1.7]));
    P.push(sd.ell([0, 0, -1.5], [3.8, 5.5, 1.6]));
    // long hooked nose
    P.push(K(sd.cap([0, 0.7, 3.05], [0, -1.6, 4.2], 0.28, 0.42), 0.35));
    P.push(K(sd.sph([0, -0.4, 3.85], 0.33), 0.3));
    P.push(K(sd.cap([0, -1.6, 4.2], [0, -2.0, 4.0], 0.4, 0.25), 0.2));
    both((s) => {
      P.push(K(sd.sph([s * 0.5, -1.85, 3.5], 0.32), 0.2));
      // severe brow
      P.push(K(sd.cap([s * 0.3, 0.55, 3.35], [s * 1.5, 1.05, 3.2], 0.34, 0.4), 0.25));
      P.push(K(sd.cap([s * 1.5, 1.05, 3.2], [s * 2.4, 0.8, 2.2], 0.38, 0.28), 0.3));
      P.push(K(sd.cap([s * 0.28, 0.8, 3.4], [s * 0.4, 2.0, 3.2], 0.15, 0.12), 0.2));
      // cheekbones and hollows
      P.push(K(sd.cap([s * 1.2, -0.95, 3.0], [s * 2.4, -0.6, 1.9], 0.4, 0.38), 0.35));
      P.push(SUB(sd.ell([s * 1.9, -2.2, 2.8], [0.6, 0.9, 0.6]), 0.5));
      // narrow deep-set eyes under heavy lids
      P.push(SUB(sd.ell([s * 1.25, 0.05, 3.2], [0.8, 0.5, 0.7]), 0.25));
      P.push(K(sd.cap([s * 0.8, -0.5, 3.0], [s * 1.8, -0.45, 2.7], 0.15, 0.13), 0.15));
      P.push(K(sd.cap([s * 0.85, -1.8, 3.3], [s * 1.55, -3.4, 2.9], 0.24, 0.28), 0.3));
      P.push(K(sd.ell([s * 2.95, -0.2, 0.4], [0.35, 0.9, 0.55]), 0.2));
      // moustache
      sdChain(P, smooth([[s * 0.15, -2.45, 3.55], [s * 1.2, -2.65, 3.5], [s * 1.9, -3.5, 3.3], [s * 2.1, -5.5, 3.4], [s * 1.7, -8, 3.6]], 3), 0.36, 0.22, 0.2);
    });
    for (let i = 0; i < 3; i++) { const y = 2.1 + i * 0.55; both((s) => P.push(SUB(sd.cap([s * 1.4, y - 0.1, 3.2 - i * 0.18], [0, y + 0.1, 3.5 - i * 0.2], 0.09), 0.1))); }
    // beard tapering in long locks toward the plinth
    P.push(K(sd.ell([0, -5.0, 1.9], [2.5, 2.4, 1.5]), 0.6));
    P.push(K(sd.cap([0, -5.5, 2.2], [0, -10, 2.8], 1.8, 0.7), 0.6));
    for (let i = -6; i <= 6; i++) {
      const a = i / 6, x0 = a * 2.5, y0 = -1.0 - (1 - Math.abs(a)) * 3.2, z0 = 1.7 + (1 - a * a) * 1.7, ph = Math.abs(i) * 1.3;
      const len = 11.2 - Math.abs(a) * 3.2;
      sdChain(P, curve(14, (t) => [lerp(x0, x0 * 0.6, t) + Math.sin(t * 5 + ph) * 0.22 * t * Math.sign(i || 1), lerp(y0, -len, t), lerp(z0, 3.9 - Math.abs(a) * 0.8, Math.sqrt(t)) + 0.25 * Math.sin(t * PI)]), 0.5, 0.16, 0.1);
    }
    // hair swept back from the temples
    both((s) => { for (let i = 0; i < 5; i++) { const ph = i * 2.1; sdChain(P, smooth([[s * (2.2 + i * 0.1), 3.4 - i * 0.5, 1.6 - i * 0.4], [s * 3.0, 1.8 - i * 0.4, 1.0 - i * 0.4], [s * (3.3 + i * 0.15), -1.5, 0.6 - i * 0.3], [s * (3.8 + i * 0.3) + Math.sin(ph) * 0.2, -5, 0.9 - i * 0.3], [s * (4.5 + i * 0.3), -8.5, 1.3 - i * 0.3]], 3), 0.45, 0.4, 0.2); } });
    // downturned mouth, open in a dark arch
    for (const [y, r] of [[-2.8, 0.2], [-4.05, 0.22]]) P.push(...curve(6, (t) => { const x = lerp(-1.4, 1.4, t); return [x, y - 0.35 * (x / 1.4) ** 2 * (y > -3 ? 1 : 0.3), 3.4 - 0.3 * (x / 1.4) ** 2]; }).slice(1).map((q, k, arr) => K(sd.cap(k ? arr[k - 1] : [-1.4, y - 0.35 * (y > -3 ? 1 : 0.3), 3.1], q, r), 0.2)));
    P.push(SUB(sd.ell([0, -3.45, 3.0], [1.4, 0.62, 2.4]), 0.12));
    both((s) => P.push(SUB(sd.cap([s * 0.8, -3.5, 3.2], [s * 1.45, -3.8, 3.0], 0.4, 0.12), 0.15)));
    return P;
  }, 0.2, 0.5);
}
export function colossalFace(g) {
  g.m('dungeons_face'); emit(g, faceMesh(), 1, 2.2);
  // blank stone eyes, half lidded
  g.m('dungeons_face').c(0.75);
  both((s) => ell(g, s * 1.25, 0.0, 2.6, 0.48, 0.24, 0.3, 14));
  g.c(1).m('void'); ell(g, 0, -3.5, 1.4, 1.5, 0.7, 0.8, 12);
}
