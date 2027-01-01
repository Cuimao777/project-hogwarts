// The harbour mouth: a weathered water gate of three recessed orders set into a buttress of living rock.
import { TAU, clamp, lerp, sat, sstep, hash, rng, n2, fbm3, smax, boulder, Frame, M, TAG, FIRE, WARM, GROUP, landSkin } from './util.js';
import { stone, blockF, bx, archCurve, archPath, ring, jamb, soffit, rib, moorRing, chain, brazier, lantern, torch, outdoor } from './kit.js';
import { beddedFace, emitFace, faceDepth } from './crag.js';

export const THROAT = { hw: 5.7, spring: 4.4, rise: 5.3 };

export function planMouth(C, H) {
  const m = H.mouth, T = C.terrain;
  const F = new Frame(m.pos[0], m.pos[2], -m.dir[0], -m.dir[2]); // +z outward, +x right when looking in
  // heightfield in the portal frame
  const X0 = -40, Z0 = -24, NX = 81, NZ = 49, HG = new Float32Array(NX * NZ);
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) { const p = F.w(X0 + i, 0, Z0 + j); HG[j * NX + i] = T.heightAt(p[0], p[2]); }
  const hAt = (x, z) => {
    const fx = clamp(x - X0, 0, NX - 1.001), fz = clamp(z - Z0, 0, NZ - 1.001), i = fx | 0, j = fz | 0, u = fx - i, v = fz - j, k = j * NX + i;
    return lerp(lerp(HG[k], HG[k + 1], u), lerp(HG[k + NX], HG[k + NX + 1], u), v);
  };
  // front-most z of the cliff for each (x,y)
  const Y0 = -20, NY = 64, FG = new Float32Array(NX * NY);
  for (let i = 0; i < NX; i++) {
    let j = NZ - 1;
    for (let k = 0; k < NY; k++) {
      const y = Y0 + k;
      while (j > 0 && HG[j * NX + i] < y) j--;
      const a = HG[j * NX + i], b = j < NZ - 1 ? HG[(j + 1) * NX + i] : a - 1;
      FG[k * NX + i] = Z0 + j + (a > b ? sat((a - y) / (a - b)) : 0);
    }
  }
  const samp = (G, x, y) => { const fx = clamp(x - X0, 0, NX - 1.001), fy = clamp(y - Y0, 0, NY - 1.001), i = fx | 0, j = fy | 0, u = fx - i, v = fy - j, k = j * NX + i; return lerp(lerp(G[k], G[k + 1], u), lerp(G[k + NX], G[k + NX + 1], u), v); };
  // dilated and smoothed copies
  const filt = (G, r, fn) => { const O = new Float32Array(G.length); for (let k = 0; k < NY; k++) for (let i = 0; i < NX; i++) { let s = fn === 'max' ? -1e9 : 0, n = 0; for (let b = -r; b <= r; b++) for (let a = -r; a <= r; a++) { const v = G[clamp(k + b, 0, NY - 1) * NX + clamp(i + a, 0, NX - 1)]; if (fn === 'max') s = Math.max(s, v); else { s += v; n++; } } O[k * NX + i] = fn === 'max' ? s : s / n; } return O; };
  const DIL = filt(FG, 2, 'max'), SM = filt(filt(DIL, 3), 3);
  const front = (x, y) => samp(FG, x, y), frontMax = (x, y) => samp(DIL, x, y), frontSm = (x, y) => samp(SM, x, y);

  // how far up a coarse terrain mesh can tear the cut open
  let tear = m.height + 2, tearW = m.width / 2;
  const hole = C.plan.terrainHoles?.find((h) => h.id === 'harbour_mouth');
  // a sculpted landscape cuts the opening per pixel; the coarse fallback mesh tears it wider
  let fine = false; try { fine = !!C.ctx?.services?.get?.('landscape')?.biomeAt; } catch { fine = false; }
  if (hole && !fine) {
    const gx = Math.floor(m.pos[0] / 2) * 2, gz = Math.floor(m.pos[2] / 2) * 2;
    for (let x = gx - 24; x <= gx + 24; x += 2) for (let z = gz - 24; z <= gz + 24; z += 2) {
      const a = T.heightAt(x, z), c = T.heightAt(x + 2, z + 2);
      if (!hole.contains(x + 1, (a + c) / 2, z + 1)) continue;
      tear = Math.max(tear, a, c, T.heightAt(x + 2, z), T.heightAt(x, z + 2));
      for (const [u, v] of [[0, 0], [2, 0], [2, 2], [0, 2]]) tearW = Math.max(tearW, Math.abs(F.l(x + u, z + v)[0]));
    }
  }
  // seat the gate just proud of the cliff face across the opening
  let fz = -99, fs = 0, fn = 0; for (let x = -6; x <= 6; x += 1.5) for (let y = 2; y <= 12; y += 2) { const v = front(x, y); fz = Math.max(fz, v); fs += v; fn++; }
  // sit between the mean and the foremost point of the face; rock and piers take up the rest
  const zf = clamp(lerp(fs / fn, fz, 0.55), -6, 8); // front of the outer order
  const Mo = { F, hAt, front, frontMax, frontSm, tear: Math.min(tear, 34), tearW, zf, zBack: Math.min(-5, zf - 8.5), fine, grow: fine ? 2.5 : 0 };
  Mo.inner = archCurve(THROAT.hw, THROAT.rise, THROAT.spring);
  Mo.mid = archCurve(6.6, 6.2, 4.6);
  Mo.outer = archCurve(7.7, 7.2, 4.8);
  // Wherever the cliff beside the cut juts past the gate, a buttress swallows it. The heightfield is
  // only opened within the mouth's half width; a sculpted cliff stands up to ~1 m proud of it.
  const cut = (hole?.width || m.width) / 2;
  Mo.cheeks = {};
  for (const s of [-1, 1]) {
    const raw = (y0, y1) => { let v = -99; for (let y = y0; y <= y1 + 1e-6; y += 0.5) for (let x = cut; x <= cut + 3.5; x += 0.5) v = Math.max(v, front(s * x, y) - zf); return v; };
    const pad = fine ? 1.15 : 0.7;
    const need = (y0, y1) => raw(y0, y1) + pad;
    if (s > 0 && raw(0, 6) < -0.5) continue;
    const d1 = clamp(need(3.2, 4.5), 1.6, 4.6), d0 = clamp(Math.max(need(0.8, 2), d1 + 0.3), 2.0, 5.2);
    const d2 = clamp(need(5.2, 6.5), 0.6, d1 - 0.6), d3 = clamp(need(8, 9.5), -0.8, d2 - 0.8);
    Mo.cheeks[s] = { xi: Math.min(Mo.outer.hw + 0.12, cut - 0.18), xo: cut + 3.3, d0, d1, d2, d3 };
  }
  // beacon pier stands clear of the left buttress
  const ck = Mo.cheeks[-1];
  Mo.pier = { x: -(ck.xo + 2.3), z: Math.max(2.2, ck.d1 - 0.8) };
  return Mo;
}

// ------------------------------------------------------------------ rock surround
/** Distance outside the intrados of the outer order. */
function archOut(f, x, y) {
  if (y < f.spring) return Math.abs(x) - f.hw;
  const k = Math.hypot(x / f.hw, (y - f.spring) / f.rise);
  return (k - 1) * (f.hw + f.rise) * 0.5;
}

const WALL_BACK = 0.9; // spandrel face behind the outer order

function rockFace(Mo) {
  const { zf, front, frontMax, frontSm, tear, grow } = Mo, f = Mo.outer;
  const zw = zf - WALL_BACK;
  const top = Math.max(36, tear + 10);
  // how far beyond the intrados the rock swallows the walling
  const margin = (x, y) => {
    const a = Math.atan2(y - f.spring, x);
    let m = 3.2 + 1.5 * n2(Math.cos(a) * 1.5 + 2, Math.sin(a) * 1.5, 3) + 0.5 * n2(x / 2.5, y / 2.5, 8);
    if (x > 0) m += 1.0 * sstep(5, 9, y) * sstep(16, 12, y); // more walling shows on the right shoulder
    else m -= 0.6 * sstep(14, 8, y);
    return clamp(m, 2.0, 4.4);
  };
  const reachL = 32, reachR = 24;
  const env = (x, y) => {
    const rx = x < 0 ? reachL : reachR, ry = (top - 3) * (x < 0 ? 1.0 : lerp(1.0, 0.8, sstep(0, 12, x)));
    const e = Math.pow(Math.pow(Math.abs(x) / rx, 2.4) + Math.pow(Math.max(0, y - 2) / ry, 2.4), 1 / 2.4) + 0.12 * n2(x / 10, y / 10, 12);
    return sstep(1.0, 0.6, e);
  };
  const body = (x, y, yb) => {
    const yy = lerp(y, yb, 0.6); // beds step as slabs
    const lobes = fbm3(x / 12, yy / 11, 1.7, 2) * 3.5;
    // a buttress of rock, heavier on the left where the cliff juts, dying back upward
    const crest = 15 + 4 * sstep(8, -10, x) + 2.5 * n2(x / 8, 3.1, 21);
    let h = zf + 0.3 + lobes * 0.8 - Math.max(0, yy - crest) * 0.7;
    h -= Math.max(0, -x - 13) * 0.6 + Math.max(0, x - 12) * 0.8;
    h += 2.4 * sstep(-13, -18, x) * sstep(-30, -20, x) * sstep(14, 1, yy);
    h -= 2.2 * sstep(10, 14, x) * sstep(13, 9, yy);
    // a spine climbing into the cliff above the left haunch
    h += 3.0 * Math.exp(-(((x + 7 + (yy - 15) * 0.3) / 5) ** 2)) * sstep(12, 20, yy);
    h += Math.max(0, -yy) * 0.25;
    return h;
  };
  const S = beddedFace({
    x0: -reachL - 3, x1: reachR + 3, y0: -12, y1: top + 2, step: 0.55, bed: 2.6, joint: 5, amp: 1.0, dip: 0.12, seed: 7,
    base: (x, y, yb) => {
      const ts = frontSm(x, y) + grow;
      return smax(ts + 0.6, body(x, y, yb), 2.5);
    },
    ampAt: (x, y) => 0.4 + 0.6 * env(x, y),
    fix: (x, y, z) => {
      const tf = front(x, y), tm = frontMax(x, y), ts = frontSm(x, y);
      const inCut = sstep(Mo.tearW + 5, Mo.tearW + 1.5, Math.abs(x)) * sstep(tear + 4, tear + 1, y);
      z = lerp(z, smax(z, tm + 1.0 + grow, 1.2), inCut);
      const E = Math.max(env(x, y), inCut);
      z = lerp(Math.min(tf, ts) - 3, z, E);
      // stay behind the walling close to the ring, break out beyond the margin
      const e = archOut(f, x, y), m = margin(x, y);
      // the lip of the hood stands proud of the walling
      const lip = sstep(9.5, 6.5, e) * sstep(-4, 2, y);
      z = lerp(z, smax(z, zw + 1.2 + 0.7 * n2(x / 5, y / 5, 17), 1.0), lip);
      // restrain the overhang of the brow
      z = lerp(z, Math.min(z, zf + 2.2 + 1.0 * n2(x / 6, 1, 4)), sstep(12, 8, Math.abs(x)) * sstep(10, 14, y));
      const em = sstep(m - 0.4, m + 1.4, e);
      z = lerp(Math.min(z, zw - 0.7), z, em);
      if (e < 1.2) z = Math.min(z, zw - 1.5);
      // clear the beacon pier and the bastion
      const kp = sstep(5.5, 2.8, Math.abs(x - Mo.pier.x)) * sstep(13, 8.5, y);
      z = lerp(z, Math.min(z, zf - 0.4), kp);
      const kb = sstep(6.5, 3.4, Math.abs(x - 13.6)) * sstep(15, 10.5, y);
      z = lerp(z, Math.min(z, zf - 2.2), kb);
      return z;
    },
    shade: (x, y, z, o) => {
      const wet = sstep(2.5, 0, y), e = archOut(f, x, y) - margin(x, y);
      o[0] *= lerp(0.6, 1, sstep(0, 1.8, e));
      o[1] *= lerp(1, 0.75, wet);
      o[2] = Math.max(wet, 0.2 * sat(n2(x / 6, y / 6, 2) + 0.3));
      o[3] += n2(x / 15, y / 8, 5) * 0.04;
    },
    skip: (x, y) => archOut(f, x, y) < 0.6 || (env(x, y) <= 0 && !(Math.abs(x) < Mo.tearW + 5 && y < tear + 4)) || y < -13,
  });
  S.cavity(1, 0.8, 0.35);
  return S;
}

/** Reefs of fallen blocks flanking the approach. */
function reefs(Mo) {
  const { zf } = Mo, R = rng('harbour_reef'), L = [];
  const reef = (cx, cz, n, spread, big) => {
    for (let i = 0; i < n; i++) {
      const a = R() * TAU, d = i ? spread * Math.sqrt(R()) : 0;
      const s = i === 0 ? big : big * lerp(0.75, 0.22, d / spread) * R.range(0.7, 1.15);
      const x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d * 1.2;
      if (Math.abs(x) - s < 11) continue;
      if (Math.abs(x - Mo.pier.x) < 3.2 + s * 0.8 && z < zf + Mo.pier.z + 4.4 + s * 0.8) continue;
      L.push({ x, z, s, y: s * R.range(-0.15, 0.25), seed: 40 + L.length, sy: R.range(0.6, 0.95), sx: R.range(1.1, 1.5) });
    }
  };
  reef(Mo.pier.x - 7, zf + 6, 12, 6, 4.0);
  reef(Mo.pier.x - 4, zf + 13.5, 6, 3.5, 2.0);
  reef(Mo.pier.x - 11.5, zf + 1.5, 6, 4, 3.2);
  reef(21, zf + 4.5, 10, 5, 3.2);
  reef(19.5, zf + 10, 4, 2.5, 1.5);
  return L;
}

// ------------------------------------------------------------------ build
export function buildMouth(C, Mo) {
  const S = rockFace(Mo), RF = reefs(Mo);
  Mo.depth = faceDepth(S);
  C.each('harbour_mouth', (g, lod) => {
    Mo.F.push(g);
    g.mat(M('crag'));
    const v0 = g.nv;
    emitFace(g, S, { facet: 0.55 });
    landSkin(g, v0);
    for (const r of RF) {
      if (lod === 2 && r.s < 2) continue; if (lod === 1 && r.s < 1) continue;
      boulder(g, r.x, r.y, r.z, r.s, r.seed, { sy: r.sy, sx: r.sx, damp: 0.5, tilt: 0.25, sub: r.s > 2.5 ? 3 : r.s > 1 ? 2 : 1 });
      if (r.s > 1.5) C.pillar(r.x, -6, r.z, r.s * 0.85, 6 + r.y + r.s * r.sy * 0.7, TAG);
    }
    outdoor(true);
    try { gate(C, g, Mo, lod); } finally { outdoor(false); }
    g.pop();
  }, { dists: [80, 300] });
}

/** Loft between plan sections [[x,z],...] listed left to right seen from outside. */
function loft(g, A, y0, B, y1) { for (let i = 0; i < A.length - 1; i++) g.quad([A[i][0], y0, A[i][1]], [A[i + 1][0], y0, A[i + 1][1]], [B[i + 1][0], y1, B[i + 1][1]], [B[i][0], y1, B[i][1]]); }
const sec = (hw, d, back, c = 0.8) => [[-hw, back], [-hw, d - c], [-hw + c, d], [hw - c, d], [hw, d - c], [hw, back]];

function gate(C, g, Mo, lod) {
  const { zf, zBack, inner, mid, outer } = Mo;
  const yB = -10, zMid = zf - 1.3, zIn = zf - 2.5;
  const n = g.L(24, 14, 8);
  const DRESS = M('old'), WALL = M('oldwall');

  // ---- throat barrel back into the cliff
  const zs = Math.max(zIn - 3.2, zBack + 1.2);
  g.mat(M('block')); soffit(g, inner, zBack - 0.5, zs, n, -6, 0.7);
  g.mat(WALL); soffit(g, inner, zs, zIn - 1.2, n, -6, 0.75);
  for (const z of zIn - 3.2 - zBack > 3.5 ? [zIn - 3.2, zBack + 0.6] : [zBack + 0.6]) { g.mat(M('dressed')).tint(0.95); g.at(0, 0, z); rib(g, inner, 0.9, 0.28, g.L(16, 10, 6), -3, 0.3); g.pop(); }

  // ---- three receding orders
  g.mat(DRESS).tint(0.9);
  ring(g, inner, 1.05, zIn - 1.4, zIn, { n: 17, bev: 0.08, seed: 3, key: true, rough: 0.04, cheap: true, bulge: 0.04 });
  for (const s of [-1, 1]) jamb(g, s, inner.hw, 1.05, -3, inner.spring, zIn - 1.4, zIn, { course: 0.85, seed: 5, wet: true, bev: 0.08 });
  g.tint(0.97);
  ring(g, mid, 1.25, zIn - 0.2, zMid, { n: 19, bev: 0.11, seed: 8, key: true, rough: 0.06, alt: 0.9, bulge: 0.06, mid: true, grime: 0.6 });
  for (const s of [-1, 1]) jamb(g, s, mid.hw, 1.25, -3, mid.spring, zIn - 0.2, zMid, { course: 0.95, seed: 9, wet: true, bev: 0.1, alt: 0.85 });
  g.tint(1.04, 1.02, 1.0);
  ring(g, outer, 2.1, zMid - 0.3, zf, { n: 21, bev: 0.18, seed: 12, key: true, keyK: 1.3, keyOut: 0.35, rough: 0.1, jag: 0.14, alt: 0.86, bulge: 0.1, mid: true, vary: 0.2, gap: 0.03, grime: 0.7 });
  for (const s of [-1, 1]) jamb(g, s, outer.hw, 2.1, -4, outer.spring, zMid - 0.3, zf, { course: 1.2, seed: 14, wet: true, bev: 0.15, alt: 0.84, rough: 0.08, bulge: 0.08 });
  g.tint(1);
  // imposts and plinths stepping with each order
  const orders = [[inner, 1.05, zIn - 1.5, zIn], [mid, 1.25, zIn - 0.2, zMid], [outer, 2.1, zMid - 0.3, zf]];
  for (const s of [-1, 1]) {
    for (const [f, th, z0, z1] of orders) {
      g.mat(DRESS).tint(0.95);
      bx(g, s * (f.hw - 0.16), f.spring - 0.4, z0, s * (f.hw + th + 0.15), f.spring, z1 + 0.16, 0.07, '');
      if (lod < 2) bx(g, s * (f.hw - 0.07), f.spring - 0.65, z0, s * (f.hw + th + 0.05), f.spring - 0.4, z1 + 0.07, 0.05, 'Y');
      g.tint(1);
      g.mat(WALL).damp(0.8);
      bx(g, s * (f.hw - 0.3), yB, z0 - 0.1, s * (f.hw + th + 0.4), 0.9, z1 + 0.35, 0.15);
      g.damp(0);
    }
    g.mat(WALL).damp(0.8); bx(g, s * (inner.hw - 0.3), yB, zBack, s * (inner.hw + 3), 0.9, zIn - 1.4, 0.1, 'yZ'); g.damp(0);
  }
  // carved shield on the keystone
  if (lod < 2) {
    const ky = outer.spring + outer.rise + 1.35;
    g.mat(DRESS).tint(1.1);
    g.at(0, ky, zf + 0.42);
    stone(g, [[0, -1.0], [0.45, -0.7], [0.72, -0.1], [0.72, 0.75], [-0.72, 0.75], [-0.72, -0.1], [-0.45, -0.7]], -0.2, 0.2, 0.08, { bulge: 0.06 });
    if (!lod) { g.tint(0.85); stone(g, [[-0.1, -0.7], [0.1, -0.7], [0.1, 0.6], [-0.1, 0.6]], 0.15, 0.32, 0.03); stone(g, [[-0.58, 0.1], [0.58, 0.1], [0.58, 0.3], [-0.58, 0.3]], 0.15, 0.31, 0.03); }
    g.pop(); g.tint(1);
  }

  // ---- spandrel walling behind the outer order, its edges buried in the rock
  const zw = zf - WALL_BACK, band = 6.2;
  g.mat(WALL);
  {
    // an irregular band of walling round the ring; its rim lies inside the rock
    const m = g.L(28, 16, 10), inner2 = [], outer2 = [];
    const rim = (k) => band + 0.4 * n2(k * 0.4, 2.2, 5);
    inner2.push([-outer.hw - 0.6, yB]); outer2.push([-outer.hw - band, yB]);
    for (let i = 0; i <= m; i++) {
      const p = outer(i / m), r = rim(i * (28 / m));
      inner2.push([p[0] + p[2] * 0.6, p[1] + p[3] * 0.6]); outer2.push([p[0] + p[2] * r, p[1] + p[3] * r]);
    }
    inner2.push([outer.hw + 0.6, yB]); outer2.push([outer.hw + band, yB]);
    for (let i = 0; i < inner2.length - 1; i++) {
      const a = inner2[i], b = inner2[i + 1], c = outer2[i + 1], d = outer2[i];
      g.quad([a[0], a[1], zw], [b[0], b[1], zw], [c[0], c[1], zw], [d[0], d[1], zw]);
      g.quad([d[0], d[1], zw], [c[0], c[1], zw], [c[0], c[1], zBack], [d[0], d[1], zBack]);
    }
  }
  g.ao(0.6); g.sweep(archPath(inner, n, -4), [[0.5, zIn - 0.3], [4.5, zMid - 0.35]]); g.ao(1);
  // proud blocks scattered over the spandrels
  if (lod === 0) {
    const R = rng(77);
    for (let i = 0; i < 46; i++) {
      const x = R.range(-13, 13), y = R.range(1, 17), w = R.range(0.9, 1.9), h = R.range(0.6, 1.0);
      const e = archOut(outer, x, y);
      if (e < 2.7 || e > 4.6 || [[-1, 0], [1, 0], [-1, 1], [1, 1], [0, 0.5]].some(([u, v]) => Mo.depth(x + (u * w) / 2, y + v * h) > zw - 0.15)) continue;
      const k = R.range(0.82, 1.08); g.mat(DRESS).tint(k).damp(sstep(3, 0.5, y));
      blockF(g, x - w / 2, y, x + w / 2, y + h, zw - 0.1, zw + R.range(0.06, 0.18), 0.08, { bulge: 0.03 });
    }
    g.tint(1).damp(0);
  }

  // buttresses carrying the outer jamb forward over any nose of cliff that juts past the gate
  for (const s of [-1, 1]) {
    const K = Mo.cheeks[s]; if (!K) continue;
    const { xi, xo, d0, d1, d2, d3 } = K;
    // plan section from the inner face a to the outer face b, both distances from the axis
    const S2 = (a, b, d, c = 0.4) => { const P = [[a, -8], [a, d - c], [a + c, d], [b - c, d], [b, d - c], [b, -8]].map(([x, z]) => [s * x, zf + z]); return s > 0 ? P : P.reverse(); };
    const y1 = 3.3, y2 = 4.6, y3 = 6.0;
    g.mat(WALL).damp(0.8);
    loft(g, S2(xi - 0.35, xo + 0.4, d0 + 0.8), -13, S2(xi - 0.2, xo + 0.2, d0 + 0.2), 0.9);
    g.damp(0.3);
    loft(g, S2(xi - 0.2, xo + 0.2, d0 + 0.2), 0.9, S2(xi, xo, d0), 1.2);
    g.damp(0.1);
    loft(g, S2(xi, xo, d0), 1.2, S2(xi, xo, d1), y1);
    g.damp(0);
    // string course, then a weathering back to the upper stage
    g.mat(DRESS).tint(0.95);
    loft(g, S2(xi, xo, d1), y1, S2(xi - 0.14, xo + 0.14, d1 + 0.14), y1 + 0.12);
    loft(g, S2(xi - 0.14, xo + 0.14, d1 + 0.14), y1 + 0.12, S2(xi - 0.14, xo + 0.14, d1 + 0.14), y1 + 0.42);
    loft(g, S2(xi - 0.14, xo + 0.14, d1 + 0.14), y1 + 0.42, S2(xi + 0.05, xo - 0.1, d2, 0.35), y2);
    g.tint(1);
    g.mat(WALL);
    loft(g, S2(xi + 0.05, xo - 0.1, d2, 0.35), y2, S2(xi + 0.08, xo - 0.15, d2 - 0.1, 0.35), y3);
    g.mat(DRESS).tint(0.92);
    loft(g, S2(xi + 0.08, xo - 0.15, d2 - 0.1, 0.35), y3, S2(xi, xo - 0.05, d2, 0.35), y3 + 0.1);
    loft(g, S2(xi, xo - 0.05, d2, 0.35), y3 + 0.1, S2(xi, xo - 0.05, d2, 0.35), y3 + 0.32);
    loft(g, S2(xi, xo - 0.05, d2, 0.35), y3 + 0.32, S2(xi + 0.4, xo - 0.3, d3, 0.3), 7.8);
    loft(g, S2(xi + 0.4, xo - 0.3, d3, 0.3), 7.8, S2(xi + 1.2, xo - 0.5, Math.min(d3 - 0.6, -1.8), 0.3), 10.2);
    g.tint(1);
    if (lod === 0) {
      // courses of dressed stone lining the face toward the channel, like a deep jamb
      g.wall(s * xi, 0, zf, -s, 0); // local x = s * z
      const nc = 2, ch = (y1 - 1.2) / nc;
      for (let k = 0; k < nc; k++) {
        const ya = 1.2 + k * ch, len = lerp(d0, d1, (ya + ch - 1.2) / (y1 - 1.2)) - 0.45;
        let z = -0.6 - (k % 2) * 0.6, q = 0;
        while (z < len - 0.3) {
          const w = Math.min(len - z, 1.1 + hash(k, q, s) * 0.8), a = s * z, b = s * (z + w);
          g.mat(DRESS).tint(0.86 + hash(k, q, 7) * 0.22).damp(k ? 0 : 0.4);
          blockF(g, Math.min(a, b) + 0.01, ya + 0.01, Math.max(a, b) - 0.01, ya + ch - 0.01, -0.2, 0.07, 0.07, { bulge: 0.04 });
          z += w; q++;
        }
      }
      g.pop(); g.tint(1).damp(0);
    }
    const rz = zf + Math.min(1.6, d1 * 0.5);
    g.wall(s * xi, 2.6, rz, -s, 0); moorRing(g, 0, 0, 0.12, 1.8); g.pop();
    chain(g, [s * (xi - 0.3), 2.25, rz], [s * (xi - 1.3), -0.8, zf + d0 + 2.5], 0.6, 0.3);
    C.solid(s * (xi - 0.2), -6, zf - 6, s * (xo + 0.2), 4.5, zf + d0 + 0.2, TAG);
  }

  // ---- left: battered beacon pier rooted in the nose of the cliff
  {
    g.at(Mo.pier.x, 0, zf + Mo.pier.z, -0.1);
    const top = 4.0;
    g.mat(WALL).damp(0.7);
    loft(g, sec(3.4, 4.6, -8, 1.2), -14, sec(2.9, 4.0, -8, 1.1), 0.6);
    g.damp(0.2);
    loft(g, sec(3.05, 4.15, -8, 1.1), 0.6, sec(3.05, 4.15, -8, 1.1), 1.1);
    loft(g, sec(3.05, 4.15, -8, 1.1), 1.1, sec(2.75, 3.8, -8, 1.0), 1.5);
    g.damp(0);
    loft(g, sec(2.75, 3.8, -8, 1.0), 1.5, sec(2.55, 3.55, -8, 0.95), top - 0.6);
    g.mat(DRESS);
    loft(g, sec(2.55, 3.55, -8, 0.95), top - 0.6, sec(2.8, 3.8, -8, 1.0), top - 0.3);
    loft(g, sec(2.8, 3.8, -8, 1.0), top - 0.3, sec(2.8, 3.8, -8, 1.0), top);
    g.poly(sec(2.8, 3.8, -8, 1.0).map((p) => [p[0], top, p[1]]));
    // broken kerb
    if (lod < 2) {
      const K = sec(2.45, 3.45, -1, 0.9);
      for (let i = 0; i < K.length - 1; i++) {
        const a = K[i], b = K[i + 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]), m = Math.max(1, Math.round(l / 1.3));
        for (let k = 0; k < m; k++) {
          const h = hash(i, k, 4); if (h < 0.2) continue;
          const t = (k + 0.5) / m; g.at(lerp(a[0], b[0], t), top, lerp(a[1], b[1], t), Math.atan2(-(b[1] - a[1]), b[0] - a[0]));
          g.tint(0.88 + h * 0.2); bx(g, -l / m / 2 + 0.03, 0, -0.25, l / m / 2 - 0.03, 0.35 + h * 0.3, 0.25, 0.06); g.pop();
        }
      }
      g.tint(1);
    }
    g.mat(DRESS).lathe([[1.3, top], [1.3, top + 0.45], [1.05, top + 0.65], [0, top + 0.65]], { x: -0.3, z: 1.7, seg: 8, flat: true });
    brazier(C, -0.3, top + 0.65, 1.7, { s: 1.6, i: 0, col: false, k: 1.5 });
    outLight(C, 1.5, top + 3.6, 5.0, 60, 26);
    moorRing(g, -1.0, 2.5, 3.72, 1.7); moorRing(g, 1.0, 2.5, 3.72, 1.7);
    C.solid(-2.9, -10, -6, 2.9, 4, 4.2, TAG);
    g.pop();
  }
  // ---- right: squat round bastion where the cliff falls away
  {
    const x = 13.6, z = zf + 0.2, r = 3.6, top = 6.2, seg = g.L(20, 12, 8);
    g.at(x, 0, z);
    g.mat(WALL);
    g.lathe([[r + 1.6, -14], [r + 0.9, -1], [r + 0.6, 1.5], [r, 4], [r, top]], { seg, uv: 'y', onRing: (q, i) => q.damp(i < 3 ? 0.8 : 0.1) }); g.damp(0);
    g.mat(DRESS);
    g.lathe([[r - 0.05, top - 0.7], [r + 0.25, top - 0.4], [r + 0.4, top - 0.1], [r + 0.4, top + 0.15], [r - 0.6, top + 0.15]], { seg, crease: 35 });
    if (lod < 2) g.lathe([[r + 0.55, 1.4], [r + 0.8, 1.5], [r + 0.8, 1.85], [r + 0.45, 2.1]], { seg });
    g.mat('flags').tint(0.8).lathe([[r - 0.5, top + 0.1], [0, top + 0.1]], { seg }); g.tint(1);
    // broken parapet
    const nm = 11;
    for (let i = 0; i < nm; i++) {
      const a = (i / nm) * TAU, h = hash(i, 4.4);
      g.at(Math.sin(a) * (r + 0.05), top + 0.1, Math.cos(a) * (r + 0.05), a);
      g.mat(WALL); bx(g, -1.1, 0, -0.35, 1.1, 0.7, 0.3, 0.06);
      if (h > 0.3) { g.mat(DRESS).tint(0.88 + h * 0.2); bx(g, -0.7, 0.7, -0.33, 0.7, 0.7 + (h > 0.8 ? 0.4 : 0.95), 0.28, 0.08); g.tint(1); }
      g.pop();
    }
    g.mat(DRESS).lathe([[1.3, top], [1.3, top + 0.5], [1.0, top + 0.7], [1.0, top + 1.2], [0, top + 1.2]], { seg: 8, flat: true });
    brazier(C, 0, top + 1.2, 0, { s: 1.8, i: 0, col: false, k: 1.7 });
    outLight(C, -1.5, top + 4.2, 3.5, 65, 28);
    for (const a of [-1.3, -0.5, 0.4, 1.2]) { g.at(Math.sin(a) * (r + 0.72), 1.15, Math.cos(a) * (r + 0.72), a); moorRing(g, 0, 0, 0.02, 1.7); g.pop(); }
    if (lod < 2) for (const a of [-0.9, 0.1, 1.0]) { g.at(Math.sin(a) * (r + 0.12), 2.6, Math.cos(a) * (r + 0.12), a); g.mat('dark').rect(-0.14, 0.2, 0.14, 1.9, 0.12); g.mat(DRESS); blockF(g, -0.45, 1.9, 0.45, 2.25, -0.4, 0.2); blockF(g, -0.45, -0.1, 0.45, 0.2, -0.4, 0.25); blockF(g, -0.42, 0.2, -0.14, 1.9, -0.4, 0.16); blockF(g, 0.14, 0.2, 0.42, 1.9, -0.4, 0.16); g.pop(); }
    C.pillar(0, -10, 0, r + 0.8, 10 + top, TAG);
    C.anchor('harbour_perch_bastion', Math.sin(0.57) * r, top + 1.75, Math.cos(0.57) * r, ['perch', 'harbour']);
    g.pop();
    // curtain stub tying the bastion back to the cliff
    g.at(x + 1, 0, z - 2, 0.5);
    g.mat(WALL).taper(1, -5, -12, 4.6, 6, 10, 5, 9, -0.5, 0, '');
    g.mat(DRESS); bx(g, -1.7, 4.6, -10, 3.7, 5.0, -0.3, 0.1, '');
    g.pop();
  }

  // ---- ironwork
  for (const s of [-1, 1]) {
    for (const z of [zIn - 2.2, zBack + 2]) { g.wall(s * inner.hw, 1.5, z, -s, 0); moorRing(g, 0, 0, 0, 1.5); g.pop(); }
    if (Mo.cheeks[s]) continue;
    moorRing(g, s * (outer.hw + 1.0), 2.6, zf + 0.1, 2.0);
    chain(g, [s * (outer.hw + 1.0), 2.2, zf + 0.35], [s * (outer.hw + 0.4), -0.8, zf + 4.2], 0.6, 0.3);
  }
  // great lantern hung inside the throat
  const lz = zIn - 1.7, ly = 7.3;
  lantern(C, 0, ly, lz, { s: 2.6, hang: inner.spring + inner.rise - ly - 1.3 + 0.2, i: 70, r: 22, dy: -0.8, max: 400 });
  if (C.rec) C.glows.push({ p: g.tp(0, ly, lz), c: WARM, s: 2.2, group: GROUP });
  outdoor(false);
  for (const s of [-1, 1]) { g.wall(s * (inner.hw - 0.28), 3.2, zBack + 0.6, -s, 0); torch(C, 0, 0, 0, { s: 1.5, k: 0.7, i: s > 0 ? 40 : 0, r: 16, out: 2.5 }); g.pop(); }
  outdoor(true);

  for (const s of [-1, 1]) C.solid(s * (inner.hw - 0.3), -6, zBack, s * (outer.hw + 4), 6, zf + 0.5, TAG);

  // ---- ivy curtain
  if (C.rec) {
    const F = Mo.F, t = F.d(1, 0), nn = F.d(0, 1);
    const hang = (x0, x1, y0, y1, z, seed) => C.ivy.push({ o: F.w(x0, y0, z), t, n: nn, w: x1 - x0, h: y1 - y0, seed, kind: 'hang', holes: [], species: 'ivy' });
    // main curtain inside the outer order, following the intrados in strips
    const zc = zMid + 0.55, strips = 9, span = outer.hw - 0.1;
    for (let i = 0; i < strips; i++) {
      const x0 = lerp(-span, span, i / strips) - 0.15, x1 = lerp(-span, span, (i + 1) / strips) + 0.15, xc = (x0 + x1) / 2, e = Math.abs(xc) / span;
      const top = Math.max(outer.top(x0), outer.top(x1), outer.top(xc)) + 0.25;
      const bot = lerp(4.2, 0.8, sstep(0.5, 0.95, e)) + (hash(i, 9.1) - 0.5) * 1.0 + (xc < 0 ? -0.3 * e : 0.3);
      hang(x0, x1, Math.min(top - 1.5, Math.max(e < 0.6 ? 3.6 : 0.5, bot)), top, zc + (hash(i, 3.3) - 0.5) * 0.3, [7, 12, 15, 17, 9, 8, 13, 6, 11][i]);
    }
    // strands spilling from the rock brow over the haunches of the ring
    [[-8.2, -6.2, 5.5, 19], [-6.2, -4.2, 4.0, 21], [4.6, 6.6, 3.6, 23], [6.6, 8.4, 5.0, 27]].forEach(([x0, x1, len, seed]) => {
      const xc = (x0 + x1) / 2;
      let y = outer.top(xc) + 1.5;
      while (y < 22 && Mo.depth(xc, y) < zf + 0.2) y += 0.25;
      if (y >= 22) return;
      const top = y + 0.8;
      let z = zf + 0.25; for (let yy = top - len; yy < top - 1.5; yy += 0.5) for (const xx of [x0, xc, x1]) z = Math.max(z, Mo.depth(xx, yy) + 0.15);
      if (z > zf + 2.5) return;
      hang(x0, x1, top - len, top, z, seed);
    });
    C.anchor('harbour_perch_gate', 0, outer.spring + outer.rise + 2.7, zf, ['perch', 'harbour']);
    C.anchor('harbour_gate', 0, 0, zf, ['harbour', 'entrance'], { yaw: Math.PI });
  }
  for (let i = 0; i < 8; i++) { const p = outer(0.2 + i * 0.075), q = outer(0.275 + i * 0.075); C.ice([p[0], p[1], zf - 0.1], [q[0], q[1], zf - 0.1], 0.8); }
}

function outLight(C, x, y, z, i, r) {
  if (!C.rec) return;
  C.light(x, y, z, { i, r, color: FIRE, flicker: 0.14, max: 900, size: 1.8 });
  C.glows.push({ p: C.W(x, y - 1, z), c: FIRE, s: 2.4, group: 'castle:lamps' });
}
