// Carved stone figures built from blended distance fields.
import { M, PI, HP, TAU, sd, sdChain, sculpt, emitSculpt, smooth, curve, lerp, blob, gem, v3 } from './common.js';

const K = (p, k) => ((p.k = k), p);
const SUB = (p, k = 0.02) => ((p.sub = true), (p.k = k), p);

/** Crouching winged gargoyle, about 1.25 m tall, facing +Z. */
export const GARG_EYE = [0.075, 1.0, 0.4];
export function gargoyleMesh() {
  return sculpt('gargoyle', () => {
    const P = [];
    const both = (f) => { f(1); f(-1); };
    // hunched torso
    P.push(sd.ell([0, 0.34, -0.14], [0.21, 0.2, 0.22]));
    P.push(sd.cap([0, 0.4, -0.12], [0, 0.7, 0.02], 0.17, 0.19));
    P.push(sd.ell([0, 0.76, 0.04], [0.25, 0.18, 0.19]));
    P.push(sd.ell([0, 0.84, -0.06], [0.17, 0.12, 0.15]));
    P.push(sd.ell([0, 0.54, 0.06], [0.14, 0.15, 0.12]));
    for (let i = 0; i < 5; i++) P.push(K(sd.cap([0, 0.5 + i * 0.1, -0.3 + i * 0.04], [0, 0.55 + i * 0.1, -0.37 + i * 0.05], 0.035, 0.012), 0.02));
    // neck and heavy head thrust forward
    P.push(sd.cap([0, 0.82, 0.1], [0, 0.94, 0.22], 0.12, 0.11));
    P.push(sd.ell([0, 0.99, 0.26], [0.15, 0.13, 0.15]));
    P.push(K(sd.box([0, 0.95, 0.42], [0.085, 0.05, 0.09], 0.035), 0.04)); // snout
    P.push(K(sd.box([0, 0.83, 0.37], [0.07, 0.03, 0.1], 0.025), 0.03)); // dropped jaw
    P.push(K(sd.cap([0, 0.9, 0.25], [0, 0.84, 0.3], 0.08, 0.06), 0.03));
    P.push(SUB(sd.box([0, 0.885, 0.45], [0.075, 0.028, 0.1], 0.01), 0.01));
    both((s) => {
      P.push(K(sd.cap([s * 0.02, 1.035, 0.41], [s * 0.13, 1.08, 0.33], 0.035, 0.04), 0.02)); // scowl
      P.push(K(sd.sph([s * 0.11, 0.94, 0.33], 0.05), 0.03)); // cheek
      P.push(SUB(sd.sph([s * 0.075, 1.0, 0.415], 0.034), 0.01));
      P.push(SUB(sd.sph([s * 0.035, 0.965, 0.515], 0.018), 0.005));
      sdChain(P, smooth([[s * 0.09, 1.08, 0.24], [s * 0.19, 1.16, 0.16], [s * 0.24, 1.27, 0.18], [s * 0.21, 1.35, 0.28]], 2), 0.05, 0.016, 0.02);
      P.push(K(sd.cap([s * 0.13, 0.99, 0.2], [s * 0.28, 1.05, 0.1], 0.045, 0.018), 0.02));
      // pectorals and forelegs
      P.push(K(sd.ell([s * 0.1, 0.72, 0.17], [0.1, 0.08, 0.06]), 0.03));
      P.push(sd.sph([s * 0.23, 0.78, 0.06], 0.1));
      sdChain(P, [[s * 0.24, 0.75, 0.07], [s * 0.29, 0.48, 0.12], [s * 0.19, 0.1, 0.26]], 0.08, 0.05, 0.04);
      P.push(sd.ell([s * 0.19, 0.055, 0.3], [0.08, 0.055, 0.1]));
      for (let c = -1; c <= 1; c++) P.push(K(sd.cap([s * 0.19 + c * 0.045, 0.05, 0.35], [s * 0.19 + c * 0.055, 0.015, 0.44], 0.024, 0.014), 0.015));
      // hind legs
      P.push(sd.cap([s * 0.17, 0.34, -0.15], [s * 0.3, 0.42, 0.08], 0.12, 0.085));
      P.push(sd.cap([s * 0.3, 0.4, 0.08], [s * 0.27, 0.1, -0.1], 0.065, 0.045));
      P.push(sd.ell([s * 0.28, 0.045, -0.02], [0.065, 0.045, 0.13]));
      // wing arm
      sdChain(P, [[s * 0.13, 0.82, -0.1], [s * 0.32, 1.14, -0.22], [s * 0.46, 1.4, -0.16]], 0.055, 0.032, 0.03);
      P.push(K(sd.cap([s * 0.46, 1.4, -0.16], [s * 0.48, 1.5, -0.09], 0.028, 0.012), 0.01));
    });
    sdChain(P, smooth([[0, 0.25, -0.3], [0.1, 0.08, -0.4], [0.34, 0.05, -0.3], [0.4, 0.05, -0.05], [0.36, 0.06, 0.15]], 2), 0.065, 0.022, 0.03);
    return P;
  }, 0.028, 0.05);
}
export function gargoyle(g, mirror = false) {
  emitSculpt(g, gargoyleMesh(), mirror);
  for (const s of [-1, 1]) {
    g.lathe([[0, -0.05], [0.014, 0]], { x: s * 0.05, y: 0.915, z: 0.48, seg: 5 });
    g.lathe([[0.012, 0], [0, 0.035]], { x: s * 0.03, y: 0.855, z: 0.45, seg: 5 });
    blob(g, s * GARG_EYE[0], GARG_EYE[1], GARG_EYE[2] - 0.012, 0.022);
  }
  for (const s of [-1, 1]) {
    const root = [s * 0.12, 0.6, -0.16], sh = [s * 0.13, 0.84, -0.12], el = [s * 0.32, 1.14, -0.22], wr = [s * 0.46, 1.4, -0.16];
    const tips = [[s * 0.7, 1.16, -0.3], [s * 0.68, 0.8, -0.36], [s * 0.5, 0.52, -0.34], root];
    for (let i = 0; i < 3; i++) g.tube([wr, v3.lerp(wr, tips[i], 0.5).map((v, k) => v + (k === 1 ? 0.03 : 0)), tips[i]], (t) => 0.026 - t * 0.014, { seg: 5 });
    for (let i = 0; i < 3; i++) {
      const A = tips[i], B = tips[i + 1];
      g.surf(5, 5, (u, v) => { const e = v3.lerp(A, B, u), pull = Math.sin(u * PI) * 0.22; const edge = v3.lerp(e, wr, pull); const p = v3.lerp(wr, edge, Math.max(v, 0.02)); p[2] -= Math.sin(u * PI) * Math.sin(v * PI) * 0.05; return p; }, { twoSided: true, facing: [0, 0, 1], ao: (u, v) => 0.7 + 0.3 * v });
    }
    g.surf(3, 4, (u, v) => { const top = u < 0.5 ? v3.lerp(sh, el, u * 2) : v3.lerp(el, wr, u * 2 - 1); return v3.lerp(root, top, Math.max(v, 0.02)); }, { twoSided: true, facing: [0, 0, 1], ao: () => 0.75 });
  }
}

