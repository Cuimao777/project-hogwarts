// Apparition models: robed figures whose hems dissolve into trailing wisps.
import { Geo, K, chainSkin } from '../core/geo.js';
import { Skeleton } from '../core/rig.js';
import { humanRig, buildHead, buildTorso, buildArms } from '../core/human.js';
import { chainStops } from '../core/chain.js';
import { rbox } from '../birds/mail.js';
import { exitOut } from '../core/sdf.js';
import { add, sub, mul, mad, norm, mix3, cross, lerp, smooth, gauss, sat, curve, noise3, rng, spline, TAU, PI } from '../core/util.js';

// sub: 0 skin, 1 cloth, 2 hair, 3 metal/trim, 4 eye, 5 wisp
export const GHOSTS = [
  { id: 'aldous', name: 'Brother Aldous Vey', nameZh: '阿尔德斯修士', title: 'The Lamplighter', fem: 0, bulk: 1.12, belly: 0.7, gaunt: 0.1, s: 1.0, hair: 'tonsure', beard: 0.6, hood: 'down', sleeves: 1.0, prop: 'lantern', robe: 1.1, tint: [0.78, 0.86, 1.0], haunt: 'hall', mood: 'kindly' },
  { id: 'ysolde', name: 'Lady Ysolde Marrow', nameZh: '伊索尔德夫人', title: 'The Veiled Astronomer', fem: 1, bulk: 0.92, gaunt: 0.25, s: 1.02, hair: 'long', veil: 1, sleeves: 1.3, prop: 'orb', robe: 1.25, tint: [0.74, 0.84, 1.0], haunt: 'stairs', mood: 'aloof', circlet: 1 },
  { id: 'corvane', name: 'Sir Corvane Ashgrove', nameZh: '科文爵士', title: 'The Oathless Knight', fem: 0, bulk: 1.15, gaunt: 0.8, s: 1.08, hair: 'mid', beard: 0.3, armour: 1, cape: 1, sleeves: 0.2, prop: 'sword', robe: 0.95, tint: [0.7, 0.82, 0.92], haunt: 'dungeon', mood: 'grim' },
  { id: 'hester', name: 'Mistress Hester Quill', nameZh: '赫斯特·奎尔女士', title: 'The Unfinished Scholar', fem: 1, bulk: 1.0, gaunt: 0.4, s: 0.95, hair: 'bun', hat: 'pointed', sleeves: 1.1, prop: 'book', robe: 1.05, shawl: 1, tint: [0.82, 0.86, 0.98], haunt: 'library', mood: 'fussy' },
  { id: 'tobin', name: 'Old Tobin Reed', nameZh: '老托宾·里德', title: 'The Ferryman', fem: 0, bulk: 1.0, gaunt: 0.9, s: 1.0, hair: 'wild', beard: 1.2, hood: 'up', sleeves: 0.8, prop: 'staff', robe: 1.0, tatter: 1, hunch: 0.25, tint: [0.72, 0.88, 0.9], haunt: 'corridors', mood: 'mournful' },
  { id: 'wren', name: 'Wren Halloway', nameZh: '雷恩·哈洛韦', title: 'The Chorister', fem: 0.6, bulk: 0.9, gaunt: 0.1, s: 0.9, hair: 'mid', sleeves: 0.9, cape: 0.7, prop: 'none', robe: 1.0, ruff: 1, tint: [0.86, 0.88, 1.0], haunt: 'hall2', mood: 'wistful' },
];

export function buildGhost(D) {
  const sk = new Skeleton(), rnd = rng(D.id), s = D.s;
  const root = sk.add('root', null, [0, 0, 0]);
  const waist = 1.05 * s;
  const H = humanRig(sk, { at: [0, waist, 0], s, fem: D.fem, bulk: D.bulk, gaunt: D.gaunt, parent: root, armDrop: 1.2 });
  const { W, B, J } = H;
  const g = new Geo(16000);
  const G = { D, skel: sk, H, root, waist };

  // skirt chain
  const nS = 5; G.skirt = []; G.skirtLen = 1.15 * s;
  for (let i = 0; i < nS; i++) G.skirt.push(sk.add('sk' + i, i ? 'sk' + (i - 1) : B.pelvis, [0, waist - (i / nS) * G.skirtLen, 0]));
  const sStops = chainStops(G.skirt, 0, 1, B.pelvis);

  const paint = (tone) => (pen, part, p, n, I) => {
    pen.c = [tone, I.eye || 0, I.mouth || 0, 1]; pen.q = [0, 0, 0, 0];
    if (part === 'eye') pen.c = [1, 0, 0, 1];
  };
  buildHead(g, H, { kind: K.PLAIN, sub: 0, paint: paint(0.8), eyeKind: K.PLAIN, eyeSub: 4, ears: D.hood !== 'up' && D.hair !== 'long' });
  const L = H.headL;

  // ---- torso garment
  buildTorso(g, H, { kind: K.PLAIN, sub: D.armour ? 3 : 1, pad: 0.012 * s, belly: D.belly, y0: 0.04,
    warp: (p, n, v, th) => mad(p, n, D.armour ? 0.004 * Math.sin(v * 40) * smooth(0.5, 0.3, v) : 0.006 * s * Math.sin(th * 9 + v * 5) * smooth(0.7, 0.2, v)),
    paint: (pen, part, p, n, I) => { pen.c = [0.6, 0, 0, 1]; pen.e[1] = !D.armour && Math.abs(I.q[0]) < 0.02 && I.q[2] > 0 ? 1 : 0; pen.q = [0, 0, 0, 0]; } });
  buildArms(g, H, { kind: K.PLAIN, sub: D.armour ? 3 : 1, thick: 1.12, handsOnly: D.sleeves > 0.5, paint: (pen, part) => { pen.c = [part === 'hand' ? 0.85 : 0.6, 0, 0, 1]; pen.q = [0, 0, 0, 0]; }, curl: 0.4 });

  // ---- bell sleeves
  if (D.sleeves > 0.5) g.sym(() => {
    g.kind(K.PLAIN, 1);
    const a = J.sh, e = J.el, w = mix3(J.el, J.wr, 0.95), k = D.sleeves, b = 0.7 + 0.3 * k;
    g.loft([[...mad(a, H.armDir, -0.05 * s), 0.045 * s, 0.045 * s], [...a, 0.062 * s, 0.062 * s], [...mix3(a, e, 0.5), 0.056 * s, 0.056 * s], [...e, 0.058 * s, 0.062 * s], [...mix3(e, w, 0.6), 0.066 * s * b, 0.08 * s * b], [...w, 0.075 * s * b, 0.1 * s * b]], {
      seg: 16, rings: 18, side: [0, 0, 1], capStart: 0.05,
      shape: (th, t) => 1 + 0.08 * Math.sin(th * 7 + t * 3) * t,
      warp: (p, t) => { const q = smooth(0.5, 1, t); return [p[0], p[1] - 0.05 * s * k * q * sat(0.5 - (p[2] - e[2]) * 6), p[2]]; },
      attr: (pen, t) => { chainSkin(pen, t, [[0.02, B.chest], [0.18, B.arm], [0.52, B.arm], [0.68, B.fore]]); pen.c = [0.6, 0, 0, 1]; pen.e = [lerp(0.7, 1, t), smooth(0.85, 0.95, t), 0, 0]; pen.q = [0, 0, t * 0.6, 0]; },
    });
  }, sk.map);

  // ---- robe
  const rw = D.robe, bw = (0.85 + 0.15 * D.bulk) * (D.belly ? 1.15 : 1);
  const prof = curve([[0, 0.155], [0.12, 0.19], [0.4, 0.215 * rw], [0.75, 0.25 * rw], [1, 0.24 * rw]]);
  const folds = 9 + ((rnd() * 4) | 0), fph = rnd() * 6;
  const robePt = (u, v, grow = 0) => {
    const th = u * TAU;
    const tat = D.tatter ? 0.12 * noise3(u * 14, 3, 1) + 0.06 * Math.sin(th * 13) : 0.04 * Math.sin(th * 5 + fph);
    const vv = v * (1 - tat * smooth(0.6, 1, v));
    let r = prof(vv) * bw * s + grow;
    const fold = (Math.sin(th * folds + fph + vv * 1.5) * 0.6 + Math.sin(th * folds * 1.7 + 2 + vv * 3) * 0.4) * (0.02 + 0.13 * vv);
    r *= 1 + fold;
    const back = Math.max(0, -Math.cos(th));
    return [Math.sin(th) * r, waist + 0.08 * s - vv * (G.skirtLen + 0.1 * s) - back * vv * vv * 0.1, Math.cos(th) * r * lerp(0.74, 0.95, vv) - back * vv * vv * 0.18 * s];
  };
  g.kind(K.PLAIN, 1);
  g.patch(64, 26, (u, v) => robePt(u, v), {
    wrap: true, inside: (u, v) => [0, waist - v * G.skirtLen, -0.05], uv: (u, v) => [u * 3, v * 2],
    attr: (pen, u, v) => {
      chainSkin(pen, v * 1.05 - 0.08, sStops);
      const th = u * TAU, fold = Math.sin(th * folds + fph + v * 1.5);
      pen.c = [0.6, 0, 0, 1 - smooth(0.5, 1.0, v)]; pen.e = [0.75 + 0.25 * fold * v + 0.2 * (1 - v), (!D.tatter && Math.abs(((u + 0.5) % 1) - 0.5) < 0.012) ? 1 : 0, 0, 0];
      pen.q = [0, 0, smooth(0.2, 1, v), 0];
    },
  });
  // belt / girdle
  g.kind(K.PLAIN, 3);
  g.loft([[0, waist + 0.03 * s, 0, 0.168 * bw * s, 0.128 * bw * s], [0, waist + 0.06 * s, 0, 0.172 * bw * s, 0.132 * bw * s], [0, waist + 0.09 * s, 0, 0.165 * bw * s, 0.126 * bw * s]], { seg: 24, rings: 3, side: [1, 0, 0], fixedSide: true, attr: (pen, t, th, p) => { H.skinY(pen, p[1]); pen.c = [0.9, 0, 0, 1]; } });

  // trailing wisps
  for (let i = 0; i < 9; i++) {
    const u = i / 9 + rnd() * 0.05, v0 = 0.6 + rnd() * 0.15, p0 = robePt(u, v0, -0.02);
    const len = (0.5 + rnd() * 0.5) * s, out = norm([p0[0], 0, p0[2]]);
    g.kind(K.PLAIN, 5); g.pen.cls = 2;
    const sd = rnd() * 10;
    g.feather(p0, norm([out[0] * 0.15, -1, out[2] * 0.15 - 0.5]), out, { len, wid: 0.09 * s, segs: 8, cols: 2, bend: -0.1, sweep: rnd.sym(0.3), cup: 0,
      attr: (pen, x, v) => { chainSkin(pen, Math.min(1, v0 + v * 0.5), sStops); pen.c = [0.7, 0, 0, Math.sin(Math.min(1, v * 1.0) * PI) * 0.8]; pen.q = [0, 0, 0.5 + v * 0.5, 0]; pen.param = sd; } });
  }

  // ---- cape / shawl / veil
  const drape = (o) => {
    g.kind(K.PLAIN, o.sub || 1); g.pen.cls = 2;
    g.patch(o.nu || 28, o.nv || 18, o.pt, { inside: o.inside, uv: (u, v) => [u * 2, v * 2],
      attr: (pen, u, v, p) => { o.skin(pen, u, v, p); pen.c = [o.tone || 0.55, 0, 0, 1 - smooth(o.fade ?? 0.6, 1, v)]; pen.e = [0.8 + 0.2 * Math.sin(u * 40), 0, 0, 0]; pen.q = [0, 0, smooth(0.1, 1, v), 0]; } });
  };
  if (D.cape) drape({
    pt: (u, v) => { const a = (u - 0.5) * lerp(3.4, 2.6, v) + PI, r = lerp(0.2, 0.42, Math.sqrt(v)) * s * (1 + 0.08 * Math.sin(u * 38) * v) * (0.9 + 0.1 * D.bulk);
      const y = waist + 0.47 * s - v * 1.45 * s * D.cape - 0.04 * Math.cos((u - 0.5) * 3);
      return [Math.sin(a) * r * 1.15, y + 0.03 * (1 - v), Math.cos(a) * r * 0.8 - 0.03 - v * v * 0.25]; },
    inside: (u, v) => [0, waist + 0.4 - v * 1.4, 0.05],
    skin: (pen, u, v, p) => { if (p[1] > waist) H.skinY(pen, p[1]); else chainSkin(pen, (waist - p[1]) / G.skirtLen, sStops); },
  });
  if (D.shawl || D.hood) drape({ fade: 2, nv: 8, nu: 36,
    pt: (u, v) => { const a = lerp(0.25, TAU - 0.25, u), r = lerp(0.08, 0.27, Math.pow(v, 0.7)) * s * (0.85 + 0.15 * D.bulk) * (1 + 0.04 * Math.sin(u * 50) * v);
      return [Math.sin(a) * r * 1.12, waist + (0.53 - 0.2 * v * v - 0.03 * v - (D.shawl ? 0.12 * v * Math.max(0, -Math.cos(a)) : 0)) * s, Math.cos(a) * r * 0.78 - 0.015]; },
    inside: [0, waist + 0.3 * s, 0], skin: (pen) => { pen.bones = [B.chest, 0, 0, 0]; pen.w = [1, 0, 0, 0]; } });
  if (D.ruff) { g.kind(K.PLAIN, 1); g.pen.cls = 2; g.bone(B.chest);
    g.patch(96, 3, (u, v) => { const a = u * TAU, r = lerp(0.06, 0.15, v) * s; return [Math.sin(a) * r, waist + 0.52 * s + Math.sin(a * 24) * 0.018 * v * s, Math.cos(a) * r - 0.01]; }, { wrap: true, inside: [0, waist, 0], attr: (pen) => { pen.c = [0.9, 0, 0, 1]; } }); }
  if (D.armour) g.sym(() => {
    g.kind(K.PLAIN, 3); g.bone(B.arm, B.chest, 0.4); g.pen.c = [0.9, 0, 0, 1];
    for (let i = 0; i < 3; i++) g.blob(add(J.sh, [0.01 + i * 0.022, 0.02 - i * 0.045, 0]), [0.085 * s - i * 0.006, 0.06 * s, 0.09 * s - i * 0.005], { seg: 14, rings: 6, a0: -0.2 });
  }, sk.map);

  // ---- hair & headwear
  const scalp = (d, off) => mad(J.hc, d, Math.min(0.13 * s, exitOut(H.headField, J.hc, d, 0.14 * s)) + off);
  const hairCap = (lo, off, vol = 0) => {
    g.kind(K.PLAIN, 2); g.bone(B.head);
    g.patch(28, 10, (u, v) => {
      const a = u * TAU, front = Math.cos(a);
      const el = lerp(1.55, lo + 0.7 * smooth(0.3, 0.9, front) + 0.3 * smooth(-0.3, 0.4, front), v);
      const d = [Math.sin(a) * Math.cos(el), Math.sin(el), Math.cos(a) * Math.cos(el)];
      return scalp(d, (off + vol * (1 - v * 0.7)) * s * (1 - smooth(0.8, 1, v) * 0.8) + 0.002);
    }, { wrap: true, inside: J.hc, uv: (u, v) => [u * 4, v], attr: (pen) => { pen.c = [0.5, 0, 0, 1]; } });
  };
  const lock = (pts, w, o = {}) => {
    g.kind(K.PLAIN, 2);
    const n = pts.length, sd = rnd() * 10;
    const keys = pts.map((p, i) => { const t = i / (n - 1), r = w * (1 - t * 0.85) * (t === 0 ? 0.7 : 1); return [...p, r, r * 0.45]; });
    g.loft(keys, { seg: 6, rings: o.rings || 10, up: o.up || [0, 0, -1], capEnd: 0.1, uv: (u, v) => [u, v * 2],
      attr: (pen, t) => { chainSkin(pen, t, o.stops || [[0.15, B.head], [0.6, B.chest]]); pen.c = [0.55, 0, 0, 1 - smooth(0.6, 1, t) * 0.8]; pen.e = [lerp(0.7, 1, t), 0, 0, 0]; pen.q = [0, 0, t * (o.flut ?? 0.8), 0]; pen.param = sd; } });
  };
  if (D.hair === 'long' || D.hair === 'mid' || D.hair === 'wild') {
    hairCap(-0.5, 0.008, D.hair === 'wild' ? 0.02 : 0.012);
    const n = D.hair === 'long' ? 16 : 13, len = D.hair === 'long' ? 0.75 : D.hair === 'wild' ? 0.3 : 0.26;
    for (let i = 0; i < n; i++) {
      const a = lerp(1.35, TAU - 1.35, (i + rnd() * 0.6) / n), ca = Math.cos(a), sa = Math.sin(a);
      const l = len * rnd.range(0.75, 1.1) * s, r0 = 0.085 * s;
      const p0 = scalp(norm([sa, 0.5, ca]), 0.005), p1 = add(J.hc, [sa * r0 * 1.12, -0.03 * s, ca * r0 * 1.2 - 0.01]);
      const spread = (D.hair === 'wild' ? 0.12 : 0.07) * s;
      const backz = -Math.max(0.13 * s, -ca * 0.16 * s) ;
      const p2 = [sa * (r0 + spread), p1[1] - l * 0.45, ca > -0.2 ? lerp(p1[2], -0.02, 0.5) - 0.06 * (l > 0.4 ? 1 : 0) : Math.min(p1[2] - 0.03, backz)];
      const p3 = [p2[0] * 1.1 + rnd.sym(0.03), p1[1] - l, p2[2] - 0.04 - l * 0.15];
      lock([p0, p1, p2, p3], 0.036 * s);
    }
  } else if (D.hair === 'bun') {
    hairCap(-0.35, 0.008, 0.01);
    g.kind(K.PLAIN, 2); g.bone(B.head); g.pen.c = [0.5, 0, 0, 1]; g.blob(L(0, 0.03, -0.115), [0.045 * s, 0.045 * s, 0.04 * s], { seg: 12, rings: 8 });
  } else if (D.hair === 'tonsure') {
    g.kind(K.PLAIN, 2); g.bone(B.head); g.pen.cls = 2;
    g.patch(28, 4, (u, v) => { const a = lerp(1.1, TAU - 1.1, u), el = lerp(0.35, -0.3, v); return scalp([Math.sin(a) * Math.cos(el), Math.sin(el), Math.cos(a) * Math.cos(el)], 0.012 * s * Math.sin(v * PI) + 0.002); }, { inside: J.hc, attr: (pen) => { pen.c = [0.5, 0, 0, 1]; } });
  }
  if (D.beard) {
    const n = 14;
    for (let i = 0; i < n; i++) {
      const a = lerp(-1.5, 1.5, i / (n - 1)), mid = 1 - Math.abs(a) / 1.6;
      const p0 = scalp(norm([Math.sin(a), -0.75 - mid * 0.5, Math.cos(a) * 0.9 + 0.1]), -0.004);
      const l = (0.05 + 0.16 * D.beard * mid * mid) * s * rnd.range(0.85, 1.1);
      lock([p0, add(p0, [0, -l * 0.4, 0.02 * s]), add(p0, [-p0[0] * 0.4, -l, 0.035 * s])], 0.022 * s, { stops: [[0, B.head], [1, B.head]], rings: 6, flut: 0.3, up: [0, 0, 1] });
    }
    g.sym(() => lock([L(0.004, -0.05, 0.098), L(0.025, -0.058, 0.094), L(0.04, -0.09 - 0.03 * D.beard, 0.085)], 0.011 * s, { stops: [[0, B.head], [1, B.head]], rings: 5, flut: 0.1, up: [0, 0, 1] }), sk.map);
  }
  if (D.hood === 'up') drape({ fade: 3, nu: 28, nv: 14, tone: 0.55,
    pt: (u, v) => { // v: face opening -> back of hood
      const a = lerp(-2.5, 2.5, u), open = 1 - v;
      const el = lerp(0, 1, v);
      const r = 0.125 * s * Math.cos(el * 1.45) + 0.01;
      const z = lerp(0.1, -0.17, v) * s, droop = -0.08 * s * v * v;
      const x = Math.sin(a) * r * 0.95, y = Math.cos(a) * r * 1.15;
      return add(J.hc, [x, y * (y < 0 ? 1.5 : 1) + 0.01 + droop - (y < 0 ? 0.05 * v : 0), z + 0.03 * Math.cos(a) * open * s]); },
    inside: J.hc, skin: (pen, u, v) => { pen.bones = [B.head, B.chest, 0, 0]; const w = Math.abs(u - 0.5) > 0.38 ? 0.6 : 0.1 * v; pen.w = [1 - w, w, 0, 0]; } });
  if (D.hood === 'down') { g.kind(K.PLAIN, 1); g.bone(B.chest); g.pen.c = [0.55, 0, 0, 1];
    g.loft([[0, waist + 0.52 * s, -0.1 * s, 0.13 * s, 0.05 * s], [0, waist + 0.42 * s, -0.16 * s, 0.12 * s, 0.05 * s], [0, waist + 0.26 * s, -0.15 * s, 0.02 * s, 0.015 * s]], { seg: 14, rings: 8, side: [1, 0, 0], fixedSide: true, capStart: 0.15 }); }
  if (D.veil) drape({ fade: 0.5, nu: 24, nv: 16, tone: 0.8,
    pt: (u, v) => { const a = (u - 0.5) * lerp(2.6, 2.4, v) + PI, r = lerp(0.1, 0.32, Math.pow(v, 0.8)) * s * (1 + 0.07 * Math.sin(u * 30) * v);
      return [Math.sin(a) * r, J.hc[1] + 0.07 * s - v * 1.1 * s - (1 - Math.cos((u - 0.5) * 3)) * 0.03, Math.cos(a) * r * 0.9 - 0.04 - v * 0.14 - v * v * 0.2]; },
    inside: (u, v) => [0, J.hc[1] - v, 0.05], skin: (pen, u, v) => chainSkin(pen, v, [[0.05, B.head], [0.3, B.chest], [0.7, B.spine], [1, G.skirt[1]]]) });
  if (D.circlet) { g.kind(K.PLAIN, 3); g.bone(B.head); g.pen.c = [1, 0, 0, 1];
    const pts = []; for (let i = 0; i <= 24; i++) { const a = (i / 24) * TAU; pts.push(L(Math.sin(a) * 0.088, 0.055 + 0.012 * Math.cos(a), Math.cos(a) * 0.108 - 0.008)); }
    g.tube(pts, 0.006 * s, 0.006 * s, { seg: 5, rings: 32, round: false });
    g.blob(L(0, 0.075, 0.104), [0.012 * s, 0.02 * s, 0.008 * s], { seg: 8, rings: 6 }); }
  if (D.hat === 'pointed') {
    g.kind(K.PLAIN, 1); g.pen.cls = 2; g.bone(B.head); g.pen.c = [0.55, 0, 0, 1];
    g.patch(40, 5, (u, v) => { const a = u * TAU, r = lerp(0.09, 0.24, v); return L(Math.sin(a) * r, 0.06 - v * 0.03 + Math.sin(a * 3) * 0.015 * v, Math.cos(a) * r - 0.01); }, { wrap: true, inside: L(0, -0.2, 0) });
    g.kind(K.PLAIN, 1); g.bone(B.head); g.pen.c = [0.55, 0, 0, 1];
    g.loft([[...L(0, 0.05, -0.01), 0.1 * s, 0.115 * s], [...L(0, 0.16, -0.02), 0.07 * s, 0.075 * s], [...L(0.01, 0.27, -0.05), 0.04 * s, 0.04 * s], [...L(0.04, 0.33, -0.13), 0.015 * s, 0.015 * s], [...L(0.07, 0.31, -0.2), 0.003, 0.003]], { seg: 18, rings: 14, shape: (th, t) => 1 + 0.06 * Math.sin(th * 5 + t * 9) });
  }

  // ---- props, held in the right hand (-X). Built around the hand in bind space; G.hold describes the arm pose.
  const hand = [-J.wr[0], J.wr[1], J.wr[2]], hb = B.hand + 1;
  G.prop = sk.add('prop', hb, hand);
  const fd = [-H.foreDir[0], H.foreDir[1], H.foreDir[2]];
  const grip = add(mad(hand, fd, 0.07 * s), [0.025 * s, 0, 0]);
  G.grip = grip;
  // props are modelled upright in bind space at the grip; the poser keeps the prop bone upright.
  const P_ = (x, y, z) => [grip[0] + x, grip[1] + y, grip[2] + z];
  const solid = (sub = 3, tone = 0.9) => { g.kind(K.PLAIN, sub); g.bone(G.prop); g.pen.c = [tone, 0, 0, 1]; };
  if (D.prop === 'lantern') {
    solid(); g.tube([P_(0, 0.02, 0), P_(0, -0.12, 0)], 0.006, 0.006, { seg: 4, rings: 2 });
    g.loft([[...P_(0, -0.1, 0), 0.01, 0.01], [...P_(0, -0.16, 0), 0.075, 0.075]], { seg: 8, rings: 2 });
    g.loft([[...P_(0, -0.36, 0), 0.07, 0.07], [...P_(0, -0.39, 0), 0.05, 0.05], [...P_(0, -0.41, 0), 0.005, 0.005]], { seg: 8, rings: 3 });
    for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; g.tube([P_(Math.cos(a) * 0.068, -0.16, Math.sin(a) * 0.068), P_(Math.cos(a) * 0.065, -0.36, Math.sin(a) * 0.065)], 0.006, 0.006, { seg: 4, rings: 1 }); }
    solid(6, 1); g.blob(P_(0, -0.27, 0), [0.03, 0.05, 0.03], { seg: 10, rings: 6 });
    G.lightAt = P_(0, -0.27, 0);
  } else if (D.prop === 'orb') {
    solid(6, 1); g.blob(P_(0.02, 0.1, 0.03), 0.045, { seg: 14, rings: 10 });
    solid(); for (let k = 0; k < 2; k++) { const pts = []; for (let i = 0; i <= 20; i++) { const a = (i / 20) * TAU; pts.push(k ? P_(0.02 + Math.cos(a) * 0.075, 0.1 + Math.sin(a) * 0.075, 0.03) : P_(0.02, 0.1 + Math.sin(a) * 0.07, 0.03 + Math.cos(a) * 0.07)); } g.tube(pts, 0.004, 0.004, { seg: 4, rings: 24, round: false }); }
    G.lightAt = P_(0.02, 0.1, 0.03);
  } else if (D.prop === 'sword') {
    solid(); g.loft([[...P_(0, -0.08, 0), 0.028, 0.006], [...P_(0, -0.8, 0), 0.02, 0.005], [...P_(0, -0.95, 0), 0.002, 0.002]], { seg: 4, rings: 4 });
    g.tube([P_(-0.12, -0.08, 0), P_(0, -0.07, 0), P_(0.12, -0.08, 0)], 0.014, 0.014, { seg: 6, rings: 4 });
    g.tube([P_(0, -0.07, 0), P_(0, 0.12, 0)], 0.016, 0.016, { seg: 6, rings: 2 }); g.blob(P_(0, 0.14, 0), 0.026, { seg: 8, rings: 6 });
  } else if (D.prop === 'book') {
    solid(1, 0.8);
    for (const sd of [-1, 1]) { const v0 = g.n, c = P_(0.1, 0.03, 0.06); rbox(g, [c[0] + sd * 0.085, c[1], c[2]], [0.085, 0.012, 0.12], { e: 0.2, n: 2 }); g.transform(v0, (p) => [p[0], p[1] + Math.abs(p[0] - c[0]) * 0.25, p[2]]); }
  } else if (D.prop === 'staff') {
    solid(1, 0.6);
    g.tube([P_(0, -1.0, 0), P_(0.01, -0.4, 0.01), P_(0, 0, 0), P_(-0.015, 0.5, 0), P_(0, 0.75, 0.03), P_(0, 0.85, 0.12), P_(0, 0.8, 0.2)], (t) => 0.02 + 0.006 * Math.sin(t * 30), 0, { seg: 7, rings: 24 });
    solid(6, 1); g.blob(P_(0, 0.72, 0.2), 0.035, { seg: 10, rings: 8 }); G.lightAt = P_(0, 0.72, 0.2);
  }
  return { G, geo: g };
}
