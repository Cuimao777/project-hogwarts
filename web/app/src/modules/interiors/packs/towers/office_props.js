// Signature furniture of the headmaster's office. Front faces +Z.
import { flameAt, CANDLE, candles, candelabra } from '../../lib.js';
import * as PHX from './phoenix.js';
import { TAU, PI, wrap, clamp, lerp, smoothstep, curve, smooth, v3, scaleProf, shift, archPts, turned, finial, ringV, swirlDisc, fitDisc, limb, frameRect, panel, wrapMould, starPts, blade, books, bookStack, sheet, scrollG, stampOf, put, mulc, mixc, fxAt, spriteI, follow, cloth } from './util.js';

const WOOD = 'towers_walnut', GILT = 'towers_gilt', SILVER = 'towers_silver', BRASS = 'towers_brass';

// ------------------------------------------------------------------ claw foot
/** Lion-paw foot gripping a ball, toes toward +Z, origin on the floor. */
export function clawFoot(g, s = 1, mat = WOOD) {
  put(g, stampOf('claw' + mat, (q) => {
    q.m(GILT).c(0.85); q.ball(0, 0.055, 0.02, 0.058, 10); q.c(1);
    q.m(mat);
    q.ball(0, 0.125, -0.005, 0.07, 10, 0.8, 1.05, 1.1);
    for (let i = -1; i <= 1; i++) {
      q.in(0, 0, 0.02, i * 0.75, () => {
        limb(q, [[0, 0.13, 0.0], [0, 0.125, 0.06], [0, 0.085, 0.085], [0, 0.04, 0.075]], 0.03, 0.02, 6, 3);
        q.ball(0, 0.118, 0.068, 0.03, 6);
        q.m(GILT).c(0.85); limb(q, [[0, 0.045, 0.078], [0, 0.02, 0.075], [0, 0.004, 0.062]], 0.016, 0.003, 5, 2); q.m(mat);
      });
    }
    limb(q, [[0, 0.12, -0.03], [0, 0.08, -0.07], [0, 0.03, -0.06]], 0.025, 0.012, 5, 2);
  }), 0, 0, 0, 0, s);
}
/** Heavy cabriole leg with claw foot, knee toward +Z. */
function cabriole(g, h, s = 1) {
  put(g, stampOf('cabr' + h, (q) => {
    q.in(0, 0, 0.03, 0, () => clawFoot(q, 1.15));
    q.m(WOOD);
    const path = smooth([[0, 0.15, 0.02], [0, h * 0.4, -0.01], [0, h * 0.68, 0.05], [0, h * 0.85, 0.07], [0, h, 0.02]], 4);
    q.tube(path, (t) => 0.05 + 0.055 * smoothstep(0.2, 0.85, t) + 0.012 * Math.sin(t * 3), { seg: 10 });
    // carved acanthus on the knee
    q.m(GILT).c(0.8);
    for (const k of [-1, 0, 1]) blade(q, smooth([[k * 0.03, h * 0.95, 0.1], [k * 0.05, h * 0.82, 0.175], [k * 0.04, h * 0.66, 0.15], [k * 0.02, h * 0.55, 0.1]], 3), 0.03, [1, 0, 0], { cupDir: [0, 0, 1], cup: -0.5 });
    q.c(1);
    q.m(WOOD); q.blk(0, h - 0.04, 0.02, 0.2, 0.08, 0.2, 0.02);
  }), 0, 0, 0, 0, s);
}

// ------------------------------------------------------------------ desk
export const DESK = { w: 2.7, d: 1.2, h: 0.8 };
export function desk(g) {
  const { w, d, h } = DESK, hw = w / 2, hd = d / 2;
  // shaped top with serpentine front
  const out = [];
  const N = 16;
  for (let i = 0; i <= N; i++) { const t = i / N, x = lerp(-hw, hw, t); out.push([x, hd + 0.05 * Math.sin(t * PI * 3) * Math.sin(t * PI) + 0.03 * Math.sin(t * PI)]); }
  out.push([hw + 0.04, hd - 0.08], [hw + 0.05, 0], [hw + 0.04, -hd + 0.08], [hw, -hd], [-hw, -hd], [-hw - 0.04, -hd + 0.08], [-hw - 0.05, 0], [-hw - 0.04, hd - 0.08]);
  g.m(WOOD); g.slab(out, h - 0.06, h, { bevel: 0.018, bottom: true, smooth: true });
  g.m(GILT).c(0.8); g.sweep([...out, out[0]].map((p) => [p[0] * 1.002, h - 0.04, p[1] * 1.004]), [[-0.006, -0.008], [0.008, 0], [-0.006, 0.008]], { closed: true, loop: true }); g.c(1);
  // leather inset
  g.m('leather_green'); g.hrect(-hw + 0.16, -hd + 0.12, hw - 0.16, hd - 0.14, h + 0.003);
  g.m(GILT).c(0.7); for (const [a, b, c, e] of [[-hw + 0.2, -hd + 0.16, hw - 0.2, -hd + 0.175], [-hw + 0.2, hd - 0.195, hw - 0.2, hd - 0.18], [-hw + 0.2, -hd + 0.16, -hw + 0.215, hd - 0.18], [hw - 0.215, -hd + 0.16, hw - 0.2, hd - 0.18]]) g.hrect(a, b, c, e, h + 0.005); g.c(1);

  // carcass: frieze and two pedestals
  const fy = h - 0.2, iw = hw - 0.1, id = hd - 0.1;
  g.m(WOOD);
  g.bmm(-iw, fy, -id, iw, h - 0.06, id, 0.015);
  wrapMould(g, iw, -id, id, h - 0.12, 'ovolo', 0.05, 0.06, true);
  // legs
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.in(sx * (iw - 0.08), 0, sz * (id - 0.08), Math.atan2(sx, sz), () => cabriole(g, fy + 0.02));
  for (const sx of [-1, 1]) g.in(sx * 0.5, 0, id - 0.1, 0, () => cabriole(g, 0.3, 1));
  // pedestals
  for (const sx of [-1, 1]) {
    const cx = sx * 0.86, pw = 0.72;
    g.m(WOOD); g.bmm(cx - pw / 2, 0.26, -id + 0.04, cx + pw / 2, fy + 0.01, id - 0.04, 0.015);
    g.in(cx, 0, 0, 0, () => wrapMould(g, pw / 2, -id + 0.04, id - 0.04, 0.22, 'ovolo', 0.04, 0.07, true));
    g.in(cx, 0, 0, 0, () => g.bmm(-pw / 2, 0.22, -id + 0.04, pw / 2, 0.27, id - 0.04, 0.01));
    // front: carved gothic panels
    for (const k of [-1, 1]) {
      const pts = shift(archPts('ogee', 0.24, 0.3, 5, { rise: 0.14 }), cx + k * 0.16, 0.3);
      g.m('towers_carved'); g.fill(pts, id - 0.035);
      g.m(GILT).c(0.75); g.archMould(pts, 'archivoltS', 0.025, 0.02, id - 0.04); g.c(1);
    }
    // back: drawers
    g.in(cx, 0, -id + 0.04, PI, () => { for (let i = 0; i < 2; i++) { g.m(WOOD); panel(g, 0, 0.36 + i * 0.17, 0, 0.6, 0.15); g.m(BRASS); g.ball(0, 0.36 + i * 0.17, 0.035, 0.018, 6); } });
    // outer side panel
    g.in(cx + sx * pw / 2, 0, 0, sx * PI / 2, () => { g.m('towers_carved'); g.vrect(-0.3, 0.32, 0.3, 0.56, 0.004); g.m(WOOD); frameRect(g, -0.3, 0.32, 0.3, 0.56, 0, 0.04, 0.025); });
  }
  // modesty panel with a carved crest
  g.m(WOOD);
  const apron = [[-0.52, fy], [-0.52, 0.3], ...curve(12, (t) => [lerp(-0.52, 0.52, t), 0.3 - 0.1 * Math.sin(t * PI) + 0.03 * Math.sin(t * PI * 5)]), [0.52, fy]];
  g.prism(apron, id - 0.16, id - 0.1, { bevel: 0.01 });
  g.m('towers_carved'); g.vrect(-0.44, 0.34, 0.44, fy - 0.04, id - 0.097);
  g.m(GILT).c(0.85);
  ringV(g, 0, 0.44, id - 0.085, 0.12, 0.015, 20, 5);
  g.prism(starPts(8, 0.05, 0.11).map((p) => [p[0], p[1] + 0.44]), id - 0.1, id - 0.08);
  for (const s of [-1, 1]) limb(g, [[s * 0.13, 0.44, id - 0.09], [s * 0.25, 0.5, id - 0.09], [s * 0.36, 0.42, id - 0.09], [s * 0.4, 0.47, id - 0.09]], 0.012, 0.006, 4, 4);
  g.c(1);
  // frieze drawers on the sitter side and gilt swags on the front
  g.in(0, 0, -id, PI, () => { for (const x of [-0.86, 0, 0.86]) { g.m(WOOD); g.bb(x, fy + 0.05, 0.01, x ? 0.62 : 0.8, 0.09, 0.02, 0.008); g.m(BRASS); g.bb(x, fy + 0.05, 0.03, 0.12, 0.015, 0.02, 0.005); } });
  g.m(GILT).c(0.8);
  for (let i = 0; i < 6; i++) { const x = lerp(-iw + 0.15, iw - 0.15, i / 5); g.ball(x, fy + 0.04, id + 0.01, 0.025, 6, 1, 1, 0.5); if (i < 5) g.sag([x, fy + 0.05, id + 0.012], [lerp(-iw + 0.15, iw - 0.15, (i + 1) / 5), fy + 0.05, id + 0.012], 0.04, 0.008, 6, 4); }
  g.c(1);
  // low gallery rail along the front edge ends
  for (const s of [-1, 1]) {
    g.m(GILT).c(0.8);
    const x = s * (hw - 0.06);
    g.rod([x, h + 0.07, -0.1], [x, h + 0.07, hd - 0.12], 0.008, 0.008, 5);
    for (let i = 0; i <= 5; i++) g.cyl(x, h, lerp(-0.1, hd - 0.12, i / 5), 0.007, 0.007, 0.07, 4, 0);
    g.c(1);
  }
}

/** Things on the desk. */
export function deskDressing(R) {
  const h = DESK.h + 0.004;
  R.geo((g, rnd) => {
    const d = R.d;
    // inkstand
    d.in(0.42, h, 0.22, -0.15, () => {
      d.m(SILVER); d.bb(0, 0.012, 0, 0.36, 0.024, 0.16, 0.008);
      for (const s of [-1, 1]) { d.m('glass_dark'); d.lathe([[0.035, 0.02], [0.045, 0.05], [0.03, 0.08]], { x: s * 0.1, seg: 10 }); d.m(SILVER); d.lathe([[0.032, 0.08], [0.03, 0.1], [0.01, 0.115], [0, 0.13]], { x: s * 0.1, seg: 10 }); }
      d.m('towers_plume').c(0.75, 0.12, 0.05);
      blade(d, smooth([[0.1, 0.1, 0], [0.14, 0.25, 0.02], [0.22, 0.38, 0.05], [0.3, 0.44, 0.08]], 3), 0.035, [0.3, 0, 1], { cupDir: [0, 1, 0], col: (v) => mixc([0.8, 0.5, 0.1], [0.7, 0.06, 0.03], v) });
      d.c(1);
    });
    // papers and letters
    for (let i = 0; i < 6; i++) sheet(d, -0.15 + (rnd() - 0.5) * 0.5, h + 0.002 + i * 0.003, -0.2 + (rnd() - 0.5) * 0.15, PI + (rnd() - 0.5) * 0.7);
    d.m('wax').c(0.6, 0.05, 0.04); d.cyl(-0.1, h + 0.02, -0.2, 0.018, 0.018, 0.006, 8); d.c(1);
    scrollG(d, 0.75, h, -0.05, 0.4); scrollG(d, 0.8, h, 0.03, 0.6, 0.26); scrollG(d, 0.78, h + 0.045, -0.01, 0.5, 0.28);
    // dish of sherbet lemons
    d.in(-0.55, h, 0.3, 0, () => {
      d.m(SILVER); d.lathe([[0.05, 0], [0.05, 0.01], [0.015, 0.03], [0.015, 0.07], [0.1, 0.1], [0.12, 0.13], [0.11, 0.13], [0, 0.095]], { seg: 14 });
      d.m('gloss').c(0.95, 0.75, 0.15); for (let i = 0; i < 9; i++) { const a = i * 2.4, r = i < 7 ? 0.055 : 0.015; d.ball(Math.cos(a) * r, 0.125 + (i < 7 ? 0 : 0.025), Math.sin(a) * r, 0.022, 6, 0.8, 1.2, 1); } d.c(1);
    });
    // half-moon spectacles
    d.in(0.12, h + 0.03, -0.32, 0.3, () => { d.m(GILT); for (const s of [-1, 1]) d.in(s * 0.035, 0, 0, [0.3, 0, 0], () => d.torus(0, 0, 0, 0.025, 0.003, 10, 3, PI, PI)); });
    // book stack and letter rack
    bookStack(d, 1.02, h, 0.25, 4, 1.1);
    d.in(-1.05, h, -0.25, 0.2, () => { d.m(WOOD); d.bb(0, 0.01, 0, 0.3, 0.02, 0.16, 0.005); for (let i = 0; i < 4; i++) { d.m(BRASS); d.bx(-0.14, 0.02, -0.07 + i * 0.045, 0.14, 0.1, -0.065 + i * 0.045); if (i < 3) { d.m('parchment'); d.in(0, 0.02, -0.05 + i * 0.045, [0.1 * (i - 1), 0, 0.05 * (i - 1)], () => d.bx(-0.11, 0, -0.004, 0.1 - i * 0.03, 0.15 + i * 0.02, 0.004)); } } });
    // goblet
    d.m(GILT); d.lathe([[0.04, 0], [0.04, 0.008], [0.01, 0.03], [0.012, 0.09], [0.04, 0.12], [0.045, 0.19], [0.04, 0.19], [0, 0.13]], { x: 0.55, y: h, z: -0.3, seg: 12 });
  }, 'deskdress');
  R.prop('book_open', -0.62, h, -0.12, PI + 0.25, { s: 1.15 });
  R.movable('tome', 0.98, h, -0.3, 0.3, { tint: [0.4, 0.08, 0.06] });
  R.movable('book', -0.95, h, 0.12, 1.2, { tint: [0.1, 0.13, 0.3] });
  candelabra(R, -1.08, h, 0.36, 0.5, { light: 7, r: 7 });
  candles(R, 0.72, h, 0.36, { light: 4, r: 6 });
}

// ------------------------------------------------------------------ high-backed chair
export function throne(g) {
  const sw = 0.36, sd = 0.32;
  g.m(WOOD);
  for (const sx of [-1, 1]) {
    g.in(sx * (sw - 0.04), 0, sd - 0.04, sx * 0.5, () => { clawFoot(g, 0.8); g.m(WOOD); turned(g, 0, 0.12, 0, 0.62, 0.04, 'bal', 8); });
    g.m(WOOD); g.blk(sx * sw, 0, -sd, 0.09, 1.75, 0.09, 0.015, { skip: 'y' });
    turned(g, sx * sw, 1.75, -sd, 0.2, 0.045, 'col', 8);
    g.m(GILT); finial(g, sx * sw, 1.95, -sd, 0.3, 0.05); g.torus(sx * sw, 1.2, -sd, 0.06, 0.015, 8, 4);
    // arm
    g.m(WOOD);
    g.sweep(smooth([[sx * sw, 0.86, -sd], [sx * (sw + 0.02), 0.76, -0.1], [sx * (sw + 0.03), 0.74, 0.2], [sx * (sw + 0.03), 0.72, 0.36], [sx * (sw + 0.03), 0.66, 0.38]], 4), scaleProf('rail', 0.09, 0.06, 0, -0.03), { closed: true, caps: true });
    g.m(GILT); g.ball(sx * (sw + 0.03), 0.68, 0.39, 0.045, 8);
    g.m('velvet_red'); g.soft(sx * (sw + 0.025), 0.79, 0.05, 0.08, 0.04, 0.3, 0.018, 0.005, 1);
  }
  g.m(WOOD);
  g.bmm(-sw, 0.34, -sd, sw, 0.44, sd + 0.02, 0.015);
  g.prism([[-sw, 0.36], ...curve(10, (t) => [lerp(-sw, sw, t), 0.3 - 0.05 * Math.abs(Math.sin(t * PI * 3))]), [sw, 0.36]], sd, sd + 0.03);
  g.rod([-sw + 0.04, 0.16, sd - 0.04], [sw - 0.04, 0.16, sd - 0.04], 0.02, 0.02, 6);
  for (const sx of [-1, 1]) g.rod([sx * (sw - 0.03), 0.18, -sd], [sx * (sw - 0.03), 0.18, sd - 0.04], 0.02, 0.02, 6);
  // back
  const back = archPts('ogee', sw * 2, 1.75, 8, { rise: 0.55 }).map((p) => [p[0], p[1] + 0.42]);
  g.prism(back, -sd - 0.04, -sd + 0.02, { bevel: 0.015 });
  const inner = archPts('ogee', sw * 2 - 0.2, 1.5, 8, { rise: 0.45 }).map((p) => [p[0], p[1] + 0.52]);
  g.m('velvet_red').c(0.75, 0.7, 0.7); g.prism(inner, -sd + 0.02, -sd + 0.07, { bevel: 0.03 });
  g.soft(0, 0.95, -sd + 0.07, 0.46, 0.8, 0.06, 0.03, 0.02, 2);
  g.soft(0, 0.49, 0.02, sw * 2 - 0.06, 0.11, sd * 2 - 0.02, 0.04, 0.02, 2);
  g.m(GILT).c(0.85);
  g.archMould(inner, 'archivoltS', 0.035, 0.04, -sd + 0.03);
  g.archMould(back, 'archivoltS', 0.04, 0.04, -sd + 0.0);
  for (let j = 0; j < 5; j++) for (let i = -1; i <= 1; i++) if ((i + j) % 2 === 0) g.ball(i * 0.13, 0.68 + j * 0.16, -sd + 0.115, 0.012, 5);
  // crest
  g.prism(starPts(8, 0.045, 0.1).map((p) => [p[0], p[1] + 1.62]), -sd + 0.07, -sd + 0.1);
  finial(g, 0, 2.15, -sd - 0.01, 0.32, 0.05);
  for (const s of [-1, 1]) limb(g, [[s * 0.05, 2.12, -sd], [s * 0.18, 2.05, -sd], [s * 0.26, 1.9, -sd], [s * 0.33, 1.86, -sd]], 0.02, 0.012, 5, 3);
  g.c(1);
  g.m('towers_carved'); g.fill(inner, -sd - 0.045, -1);
}

// ------------------------------------------------------------------ Sorting Hat
export function sortingHat(g) {
  const spine = smooth([[0, 0.02, 0], [0, 0.12, 0], [0.005, 0.23, -0.005], [0.02, 0.33, -0.015], [0.06, 0.42, -0.02], [0.12, 0.47, -0.01], [0.18, 0.46, 0.01], [0.215, 0.41, 0.03]], 5);
  const n = spine.length - 1;
  const rad = (t) => 0.16 * Math.pow(1 - t, 0.95) + 0.006;
  const frames = spine.map((p, i) => { const T = v3.norm(v3.sub(spine[Math.min(n, i + 1)], spine[Math.max(0, i - 1)])); const S = v3.norm(v3.cross(T, [0, 0, 1])); const F = v3.cross(S, T); return { p, T, S, F }; });
  const G = (x, w) => Math.exp(-((x / w) ** 2));
  // facial folds: [displacement, darkness]
  const face = (a, t) => {
    const aa = Math.abs(a);
    const mt = 0.115 + 0.01 * Math.sin(a * 6 + 1) + 0.012 * a;
    const span = smoothstep(0.7, 0.35, aa);
    const mouth = G(t - mt, 0.009 + 0.006 * G(a, 0.3)) * span;
    const lip = G(t - mt - 0.025, 0.016) * smoothstep(0.85, 0.4, aa) + G(t - mt + 0.022, 0.014) * span * 0.6;
    // eyes are slanted creases under heavy brows
    const et = 0.25 + 0.05 * (aa - 0.35);
    const eye = G(t - et, 0.011) * G(aa - 0.36, 0.2);
    const brow = G(t - et - 0.035, 0.02) * G(aa - 0.34, 0.3);
    const nose = G(a, 0.1) * smoothstep(0.15, 0.18, t) * smoothstep(0.26, 0.22, t);
    const crease = Math.sin(t * 34 + Math.sin(a * 2) * 2.0) * smoothstep(0.3, 0.5, t) * (1 - t) + 0.6 * Math.sin(t * 50 + a * 3) * (1 - span) * (1 - t);
    const d = -0.03 * mouth + 0.016 * lip - 0.02 * eye + 0.024 * brow + 0.016 * nose + 0.012 * crease;
    return [d, Math.min(1, mouth * 1.3 + eye * 0.8), crease];
  };
  const surfP = (a, t, extra = 0) => {
    const f = clamp(t, 0, 1) * n, i = Math.min(n - 1, Math.floor(f)), k = f - i, A = frames[i], B = frames[i + 1];
    const p = v3.lerp(A.p, B.p, k), S = v3.norm(v3.lerp(A.S, B.S, k)), F = v3.norm(v3.lerp(A.F, B.F, k));
    let r = rad(t) * (1 + 0.05 * Math.sin(a * 5 + t * 9) + 0.035 * Math.sin(a * 3 - t * 14));
    r = Math.max(0.003, r + face(wrap(a), t)[0] + extra);
    const c = Math.cos(a), s = Math.sin(a);
    return [p[0] + (F[0] * c + S[0] * s) * r, p[1] + (F[1] * c + S[1] * s) * r, p[2] + (F[2] * c + S[2] * s) * r];
  };
  // concentrate samples on the face
  const U = (u) => { const q = u * 2 - 1; return (Math.sign(q) * (0.55 * Math.abs(q) + 0.45 * Math.abs(q) ** 2)) * PI; };
  const V = (v) => (v < 0.6 ? (v / 0.6) * 0.36 : 0.36 + ((v - 0.6) / 0.4) * 0.64);
  g.m('towers_felt').c(1);
  g.surf(56, 60, (u, v) => surfP(U(u), V(v)), { wrap: true, uv: (u, v) => [U(u) * 0.15, V(v) * 0.7], ao: (u, v) => 1 - 0.8 * face(U(u), V(v))[1],
    onVertex: (q, u, v) => { const a = U(u), t = V(v), F = face(a, t), k = 1 - 0.88 * F[1]; const m = 0.82 + 0.12 * Math.sin(a * 7 + t * 13) + 0.08 * Math.sin(a * 13 - t * 31) + 0.15 * F[2]; q.c(k * m, k * m * 0.93, k * m * 0.86); } });
  g.c(0.9, 0.85, 0.8);
  const brim = (u, v) => { const a = u * TAU, r = lerp(0.15, 0.3, v) * (1 + 0.05 * Math.sin(a * 3 + 1) + 0.02 * Math.sin(a * 11)); const y = 0.055 - 0.04 * v + 0.02 * Math.sin(a * 3 + 0.5) * v + 0.01 * Math.sin(a * 7) * v * v + 0.03 * v * v * Math.max(0, Math.cos(a - 2)); return [Math.sin(a) * r, Math.max(0.004, y), Math.cos(a) * r]; };
  g.surf(48, 5, brim, { wrap: true, facing: [0, 1, 0], twoSided: true, uv: (u, v, p) => [p[0], p[2]], ao: (u, v) => 0.6 + 0.4 * v });
  g.c(0.6); g.tube(curve(48, (u) => brim(u, 1)), 0.007, { seg: 4 }); g.c(1);
  const patch = (a0, a1, t0, t1, col) => {
    g.m('burlap').c(col); g.surf(5, 5, (u, v) => surfP(lerp(a0, a1, u), lerp(t0, t1, v), 0.005), { su: 0.1, sv: 0.1 });
    g.m('black');
    for (let i = 0; i <= 5; i++) for (const t of [t0, t1]) { const a = lerp(a0, a1, i / 5); g.rod(surfP(a, t - 0.008, 0.007), surfP(a, t + 0.008, 0.007), 0.0018, 0.0018, 3, false); }
    g.c(1);
  };
  patch(1.25, 1.9, 0.16, 0.3, [0.55, 0.42, 0.36]); patch(-2.2, -1.5, 0.36, 0.48, [0.45, 0.42, 0.45]); patch(2.6, 3.4, 0.1, 0.25, [0.6, 0.5, 0.4]); patch(-1.45, -1.0, 0.3, 0.4, [0.5, 0.36, 0.32]);
}

// ------------------------------------------------------------------ sword
/** Sword hanging point-down; origin at the tip, blade along +Y. */
export function sword(g) {
  const L = 0.92;
  g.m(SILVER);
  // diamond-section blade
  const sec = (y, w, t) => [[-w, y, 0], [0, y, t], [w, y, 0], [0, y, -t]];
  const rows = [sec(0, 0.001, 0.001), sec(0.1, 0.026, 0.007), sec(L, 0.04, 0.01)];
  for (let j = 0; j < 2; j++) for (let i = 0; i < 4; i++) { const k = (i + 1) % 4; g.face(rows[j][i], rows[j][k], rows[j + 1][k], rows[j + 1][i]); }
  g.m('steel').c(0.6); g.vrect(-0.006, 0.3, 0.006, L - 0.04, 0.0105); g.c(1);
  // guard
  g.m(SILVER);
  for (const s of [-1, 1]) {
    limb(g, [[0, L + 0.02, 0], [s * 0.08, L + 0.02, 0], [s * 0.14, L - 0.01, 0], [s * 0.17, L - 0.05, 0]], 0.02, 0.012, 6, 3);
    limb(g, [[s * 0.03, L + 0.03, 0], [s * 0.09, L + 0.06, 0], [s * 0.13, L + 0.05, 0]], 0.01, 0.006, 5, 3);
    g.m('towers_ruby').c(0.9, 0.05, 0.05); g.ball(s * 0.172, L - 0.055, 0, 0.02, 8); g.ball(s * 0.08, L + 0.02, 0.018, 0.012, 6); g.c(1).m(SILVER);
  }
  g.bb(0, L + 0.02, 0, 0.08, 0.07, 0.04, 0.012);
  g.m('towers_ruby').c(1, 0.06, 0.06); g.ball(0, L + 0.02, 0.022, 0.026, 10, 1.2, 1, 0.6); g.ball(0, L + 0.02, -0.022, 0.022, 8, 1.2, 1, 0.6); g.c(1);
  // grip
  g.m('leather_red'); g.lathe([[0.018, 0], [0.022, 0.08], [0.018, 0.2]], { y: L + 0.05, seg: 8 });
  g.m(GILT); g.tube(curve(40, (t) => [Math.cos(t * 40) * 0.022, L + 0.06 + t * 0.18, Math.sin(t * 40) * 0.022]), 0.004, { seg: 3 });
  g.m(SILVER); g.lathe([[0.02, 0], [0.035, 0.02], [0.03, 0.04]], { y: L + 0.25, seg: 10 });
  g.m('towers_ruby').c(1, 0.06, 0.06); g.ball(0, L + 0.32, 0, 0.036, 10, 1.15); g.c(1);
  g.m(SILVER); finial(g, 0, L + 0.355, 0, 0.04, 0.015, 6);
}

/** Glass display case for the sword. Back at z=0 (or freestanding). */
export function swordCase(R, o = {}) {
  const w = 0.95, d = 0.5, b = 0.72, top = o.top || 2.25, cz = d / 2;
  R.solid(0, cz, w, d, top, 0);
  R.geo((g) => {
    g.m(WOOD);
    g.bmm(-w / 2, 0, 0, w / 2, 0.12, d, 0.02, { skip: 'y' });
    g.bmm(-w / 2 + 0.04, 0.12, 0.03, w / 2 - 0.04, b - 0.06, d - 0.04, 0.015);
    wrapMould(g, w / 2 - 0.04, 0.03, d - 0.04, b - 0.1, 'ovolo', 0.06, 0.08, true);
    g.bmm(-w / 2 - 0.02, b - 0.03, -0.01, w / 2 + 0.02, b + 0.02, d + 0.02, 0.012);
    g.m('towers_carved'); g.vrect(-0.32, 0.2, 0.32, b - 0.18, d - 0.036);
    g.m(GILT).c(0.8); frameRect(g, -0.32, 0.2, 0.32, b - 0.18, d - 0.04, 0.035, 0.02); g.c(1);
    // velvet back and floor
    g.m('towers_drape').c(0.13, 0.012, 0.016); cloth(g, -w / 2 + 0.05, w / 2 - 0.05, b + 0.02, top, 0.08, { folds: 6, amp: 0.02, nv: 2 }); g.hrect(-w / 2 + 0.04, 0.05, w / 2 - 0.04, d - 0.04, b + 0.025); g.c(1);
    g.m(WOOD); g.in(0, 0, 0.01, PI, () => { g.m('towers_carved'); g.vrect(-w / 2 + 0.12, b + 0.15, w / 2 - 0.12, top - 0.12, 0.003); g.m(WOOD); frameRect(g, -w / 2 + 0.12, b + 0.15, w / 2 - 0.12, top - 0.12, 0, 0.05, 0.02); });
    g.m(WOOD); g.bx(-w / 2 + 0.04, b, 0.01, w / 2 - 0.04, top, 0.03);
    // gilt frame
    g.m(GILT).c(0.9);
    for (const sx of [-1, 1]) for (const z of [0.05, d - 0.04]) { turned(g, sx * (w / 2 - 0.04), b + 0.02, z, top - b - 0.02, 0.018, 'col', 6); }
    for (const y of [b + 0.03, top - 0.02]) { g.bx(-w / 2 + 0.03, y - 0.015, d - 0.055, w / 2 - 0.03, y + 0.015, d - 0.025); for (const sx of [-1, 1]) g.bx(sx * (w / 2 - 0.04) - 0.015, y - 0.015, 0.04, sx * (w / 2 - 0.04) + 0.015, y + 0.015, d - 0.04); }
    // arched tracery in the head
    g.archMould(shift(archPts('gothic', w - 0.12, 0.45, 6, { sill: false, rise: 0.42 }), 0, top - 0.47), 'archivoltS', 0.025, 0.02, d - 0.05);
    g.c(1);
    g.m(WOOD); g.bmm(-w / 2 - 0.02, top, 0, w / 2 + 0.02, top + 0.06, d + 0.02, 0.015);
    wrapMould(g, w / 2, 0.0, d, top + 0.05, 'cornice', 0.05, 0.08, true);
    g.bx(-w / 2, top + 0.05, 0, w / 2, top + 0.13, d, 'y');
    g.m(GILT); for (const sx of [-1, 1]) finial(g, sx * (w / 2 - 0.04), top + 0.13, d - 0.04, 0.16, 0.03); finial(g, 0, top + 0.13, cz, 0.2, 0.045);
    // mounts
    const len = top - b - 0.14, s = Math.min(1.08, len / 1.32);
    g.m(BRASS); for (const y of [0.5, 1.05]) g.rod([0, b + 0.08 + y * s, 0.07], [0, b + 0.08 + y * s, cz - 0.02], 0.008, 0.008, 4);
    R.d.in(0, b + 0.08, cz, 0, () => sword(R.d), s);
    g.m('towers_glass');
    g.vrect(-w / 2 + 0.05, b + 0.03, w / 2 - 0.05, top - 0.02, d - 0.04);
    for (const sx of [-1, 1]) { const x = sx * (w / 2 - 0.04); g.face([x, b + 0.03, 0.06], [x, b + 0.03, d - 0.05], [x, top - 0.02, d - 0.05], [x, top - 0.02, 0.06], [sx, 0, 0]); }
  }, 'swordcase');
  R.light(0.2, top + 0.3, d + 1.0, { i: 4, r: 4, color: [1, 0.85, 0.7], flicker: 0.02, dir: [-0.15, -0.6, -0.8], angle: 35 });
  R.sprite('sparkle', 0, b + 0.9, cz + 0.1, 0.3, 0.3, { i: 0.35, color: [1, 0.85, 0.8], always: true });
}

// ------------------------------------------------------------------ pensieve
const MEM = [0.62, 0.78, 1.0];
export function pensieve(R, o = {}) {
  const w = 1.7, d = 0.75, hw = w / 2, b = 0.82, top = o.top || 2.3;
  const E = 'towers_ebony';
  R.solid(0, d / 2, w, d, top, 0);
  const bz = d + 0.28, by = b + 0.02; // basin centre (slid out)
  R.post(0, bz, 0.42, 1.1, { shadow: 0.3 });
  R.geo((g, rnd) => {
    g.m(E);
    for (const sx of [-1, 1]) for (const z of [0.1, d - 0.1]) g.lathe([[0.05, 0], [0.08, 0.05], [0.06, 0.12]], { x: sx * (hw - 0.1), z, seg: 8 });
    g.bmm(-hw, 0.12, 0, hw, b, d, 0.02);
    wrapMould(g, hw, 0, d, 0.12, 'ovolo', 0.03, 0.08); wrapMould(g, hw, 0, d, b - 0.08, 'ovolo', 0.05, 0.08);
    g.bmm(-hw - 0.05, b - 0.01, 0, hw + 0.05, b + 0.02, d + 0.05, 0.01);
    for (const s of [-1, 1]) {
      const pts = shift(archPts('gothic', 0.56, 0.46, 5, { rise: 0.22 }), s * 0.4, 0.24);
      g.m('towers_carved_black'); g.fill(pts, d + 0.004);
      g.m(E).c(1); g.archMould(pts, 'archivoltS', 0.05, 0.03, d);
      g.m(SILVER); g.ball(s * 0.07, 0.5, d + 0.03, 0.02, 6);
    }
    // upper carcass
    g.m(E);
    for (const s of [-1, 1]) { g.bmm(s * hw - (s > 0 ? 0.07 : 0), b, 0, s * hw + (s < 0 ? 0.07 : 0), top, d, 0.012); turned(g, s * (hw - 0.035), b + 0.02, d + 0.01, top - b - 0.02, 0.04, 'col', 8); }
    g.bx(-hw, b, 0, hw, top, 0.04);
    g.bmm(-hw, top - 0.08, 0, hw, top, d, 0.012);
    wrapMould(g, hw, 0, d, top - 0.06, 'cornice', 0.1, 0.16);
    g.bx(-hw, top, 0, hw, top + 0.1, d, 'y');
    // cresting
    const crest = o.crest ?? 0.35;
    if (crest > 0.1) {
      g.prism([[-0.6, top + 0.1], ...curve(12, (t) => [lerp(-0.6, 0.6, t), top + 0.1 + crest * Math.pow(Math.sin(t * PI), 2)]), [0.6, top + 0.1]], d - 0.1, d - 0.04, { bevel: 0.01 });
      g.m(SILVER); ringV(g, 0, top + 0.1 + crest * 0.45, d - 0.03, crest * 0.25, 0.012, 16, 4);
      for (const s of [-1, 1]) finial(g, s * (hw - 0.04), top + 0.1, d - 0.04, crest * 0.7, 0.04);
    }
    // inner lining
    g.m('velvet_blue').c(0.7); g.vrect(-hw + 0.07, b + 0.02, hw - 0.07, top - 0.08, 0.045); g.c(1);
    // shelves of memory vials
    const vial = stampOf('vial', (q) => { q.m('towers_memory'); q.lathe([[0, 0], [0.022, 0.005], [0.025, 0.09], [0.01, 0.12], [0.01, 0.15]], { seg: 7, smooth: true }); q.m('wood_raw'); q.cyl(0, 0.15, 0, 0.011, 0.012, 0.02, 5); });
    const vial2 = stampOf('vial2', (q) => { q.m('towers_memory'); q.lathe([[0, 0], [0.03, 0.01], [0.04, 0.05], [0.012, 0.1], [0.012, 0.13]], { seg: 7, smooth: true }); q.m(SILVER); q.cyl(0, 0.13, 0, 0.014, 0.01, 0.025, 5); });
    const rows = Math.max(2, Math.floor((top - b - 0.55) / 0.27));
    for (let j = 0; j < rows; j++) {
      const y = b + 0.5 + j * 0.27;
      g.m(E); g.bmm(-hw + 0.07, y - 0.025, 0.04, hw - 0.07, y, 0.3, 0.006);
      g.m(SILVER).c(0.7); g.bx(-hw + 0.07, y + 0.03, 0.295, hw - 0.07, y + 0.04, 0.305); g.c(1);
      for (let x = -hw + 0.14; x < hw - 0.12; x += 0.075 + rnd() * 0.04) {
        if (rnd() < 0.1) continue;
        const k = 0.25 + rnd() * 0.5;
        put(R.d, rnd() < 0.3 ? vial2 : vial, x, y, 0.16 + rnd() * 0.08, 0, 0.8 + rnd() * 0.4, [0.55 * k + 0.1, 0.7 * k + 0.1, 0.95 * k + 0.05]);
      }
    }
    // slide-out shelf and bracket
    g.m(E); g.bmm(-0.5, b - 0.03, d - 0.1, 0.5, by, bz + 0.3, 0.012);
    g.in(0, b - 0.03, d, -PI / 2, () => g.prism([[0, -0.4], [0.05, -0.4], [0.15, -0.2], [0.45, -0.05], [0.5, 0], [0, 0]], -0.03, 0.03));
    // basin
    g.in(0, by, bz, 0, () => {
      g.m('trim').c(0.7, 0.72, 0.76);
      g.lathe([[0.16, 0], [0.17, 0.03], [0.12, 0.06], [0.13, 0.09], [0.26, 0.13], [0.36, 0.2]], { seg: 28, smooth: true });
      g.m('towers_rune'); g.lathe([[0.36, 0.2], [0.4, 0.25], [0.41, 0.31]], { seg: 28 });
      g.m('trim').c(0.7, 0.72, 0.76); g.lathe([[0.41, 0.31], [0.425, 0.32], [0.42, 0.345], [0.37, 0.345], [0.355, 0.32], [0.34, 0.28]], { seg: 28 });
      g.c(1);
      g.m('towers_pensieve').c(0.42, 0.55, 0.8); swirlDisc(g, 0, 0.315, 0, 0.358, 3.2, 32, 5); g.c(1);
    });
    R.glow(0, b + 0.7, 0.06, 0.7, [0, 0, 1], MEM, 0.15, { always: true });
    R.glow(0, 0.03, bz + 0.5, 1.6, [0, 1, 0], MEM, 0.08, { always: true });
  }, 'pensieve');

  const st = R.state('pensieve', { k: 1, stir: 0 });
  const dw = hw - 0.07, dh = top - b - 0.12;
  const door = (s) => (g) => {
    const x0 = s < 0 ? 0 : -dw, x1 = x0 + dw, cx = (x0 + x1) / 2;
    g.m(E); g.bmm(x0, 0, -0.025, x1, dh, 0.025, 0.01);
    for (const f of [1, -1]) g.in(cx, 0, f * 0.025, f > 0 ? 0 : PI, () => {
      const pts = shift(archPts('gothic', dw - 0.24, dh - 0.3, 6, { rise: 0.4 }), 0, 0.14);
      g.m('towers_carved_black'); g.fill(pts, 0.003); g.m(E); g.archMould(pts, 'archivoltS', 0.05, 0.025, 0);
      g.m(SILVER).c(0.8); g.fill(starPts(4, 0.03, 0.1).map((p) => [p[0], p[1] + dh * 0.5]), 0.008); g.c(1);
    });
    g.m(SILVER); g.ball(-s * (dw - 0.07), dh * 0.45, 0.05, 0.022, 6);
  };
  const sy = by + 0.33;
  const light = R.light(0, sy + 0.7, bz + 0.4, { i: 9, r: 7, color: [0.5, 0.7, 1.0], mode: 'always', flicker: 0.08, size: 0.5 });
  const wisp = R.sprite('wisp', 0, sy, bz, 0.32, 1.1, { color: MEM, i: 0.5, a: 0.9, always: true });
  const halo = R.sprite('halo', 0, sy + 0.15, bz, 0.9, 0.9, { color: MEM, i: 0.3, always: true });
  const sp = R.sprite('sparkle', 0, sy + 0.4, bz, 0.45, 0.45, { color: MEM, i: 0.6, always: true });
  const fx = fxAt(R, 0, sy, bz);
  R.geo((g) => { for (const s of [-1, 1]) g.in(s * (hw - 0.06), b + 0.03, d + 0.06, s * 1.7, () => door(s)(g)); }, 'pdoors');
  // spiralling memory threads
  const threads = (g) => {
    g.m('glow_soft');
    for (let k = 0; k < 3; k++) g.tube(curve(28, (t) => { const a = t * 7 + k * 2.1, r = 0.26 * (1 - t * 0.7); return [Math.cos(a) * r, t * 0.7, Math.sin(a) * r]; }), (t) => 0.012 * Math.sin(t * PI) + 0.002, { seg: 4, onRing: (q, t) => q.c(mulc(MEM, 0.9 * (1 - t) + 0.05)) });
  };
  let ph = 0;
  R.mover(0, sy, bz, 0, threads, (t, dt) => { ph += dt * (0.5 + st.stir * 3); const k = 0.55 + st.stir * 0.9; return { ry: ph, s: [0.8 + st.stir * 0.5, k * (0.3 + 0.7 * st.k), 0.8 + st.stir * 0.5] }; }, { key: 'towers_threads' });
  const lines = [['银色的记忆在石盆中缓缓旋转。', 'Silvery memories turn slowly in the stone basin.'], ['一张模糊的面孔浮上表面，又沉了下去。', 'A faint face rises to the surface, then sinks again.'], ['思绪太多的时候，就把它们抽出来放一放。', 'When one has too many thoughts, one simply siphons them off.']];
  R.use(0, sy + 0.1, bz + 0.1, '搅动冥想盆 Stir the Pensieve', (c, s) => { st.stir = 1; s.n = ((s.n ?? -1) + 1) % lines.length; fx.sound('magic_chime', 0.6); fx.burst('sparkle', MEM, 0.8, 0.2); fx.say(...lines[s.n]); }, { id: 'pensieve', r: 0.6, tags: ['pensieve'] });
  R.update((dt, t, W) => {
    st.stir = Math.max(0, st.stir - dt * 0.18);
    const k = 0.35 + 0.65 * st.k;
    light.on = k * (1 + st.stir * 1.5) * (0.92 + 0.08 * Math.sin(t * 1.3));
    spriteI(W, wisp, (0.5 + st.stir * 0.8) * k); spriteI(W, halo, (0.3 + st.stir * 0.4) * k); spriteI(W, sp, (0.6 + st.stir) * k);
  });
}

// ------------------------------------------------------------------ perch & phoenix
export const PERCH_H = 1.62;
export function perch(g) {
  g.m('gold').c(0.9, 0.85, 0.8);
  for (let i = 0; i < 3; i++) g.in(0, 0, 0, (i / 3) * TAU + 0.5, () => {
    limb(g, [[0, 0.42, 0.02], [0, 0.3, 0.14], [0, 0.12, 0.24], [0, 0.05, 0.36], [0, 0.06, 0.42]], 0.03, 0.018, 6, 4);
    limb(g, [[0, 0.2, 0.05], [0, 0.14, 0.14], [0, 0.18, 0.2], [0, 0.22, 0.17]], 0.012, 0.008, 4, 3);
    g.ball(0, 0.04, 0.4, 0.04, 8);
  });
  g.lathe([[0.03, 0.25], [0.06, 0.32], [0.07, 0.4], [0.04, 0.48], [0.03, 0.6], [0.05, 0.66], [0.028, 0.72], [0.024, 1.2], [0.045, 1.25], [0.025, 1.3], [0.022, PERCH_H - 0.05], [0.04, PERCH_H]], { seg: 10 });
  // ash tray
  g.lathe([[0.03, 0.98], [0.2, 1.02], [0.3, 1.08], [0.31, 1.1], [0.29, 1.1], [0.2, 1.05], [0.03, 1.03]], { seg: 20 });
  g.torus(0, 1.1, 0, 0.305, 0.012, 24, 4);
  // crossbar with scrolled ends
  g.rod([-0.42, PERCH_H, 0], [0.42, PERCH_H, 0], 0.024, 0.024, 8);
  for (const s of [-1, 1]) {
    limb(g, [[0, PERCH_H - 0.3, 0], [s * 0.1, PERCH_H - 0.15, 0], [s * 0.25, PERCH_H - 0.03, 0], [s * 0.3, PERCH_H, 0]], 0.014, 0.012, 5, 4);
    limb(g, [[s * 0.42, PERCH_H, 0], [s * 0.5, PERCH_H + 0.03, 0], [s * 0.52, PERCH_H + 0.12, 0], [s * 0.46, PERCH_H + 0.15, 0], [s * 0.44, PERCH_H + 0.1, 0]], 0.02, 0.01, 5, 3);
    g.lathe([[0.01, 0], [0.05, 0.03], [0.055, 0.06], [0.045, 0.06], [0, 0.03]], { x: s * 0.33, y: PERCH_H + 0.02, seg: 10 });
  }
  g.c(1);
  g.m('towers_ash').c(0.45); g.lathe([[0.24, 1.065], [0.15, 1.09], [0.05, 1.11], [0, 1.11]], { seg: 12, rmod: (t) => 1 + 0.1 * Math.sin(t * 30) }); g.c(1);
  g.m('towers_ember').c(1, 0.3, 0.05); for (let i = 0; i < 7; i++) g.ball(Math.cos(i * 2.4) * 0.12, 1.095, Math.sin(i * 2.4) * 0.12, 0.012, 4); g.c(1);
}

const RED = [0.45, 0.04, 0.015], GOLD = [0.85, 0.5, 0.08];
export function phoenixPerch(R) {
  R.post(0, 0, 0.35, 2.2, { walk: false });
  R.geo((g, rnd) => {
    perch(g);
    const d = R.d; d.m('towers_plume');
    for (let i = 0; i < 4; i++) { const a = rnd() * TAU, r = 0.45 + rnd() * 0.4; d.in(Math.cos(a) * r, 0.012, Math.sin(a) * r, rnd() * TAU, () => blade(d, [[0, 0, -0.12], [0.01, 0.01, 0], [0, 0, 0.14]], 0.025, [1, 0, 0], { col: (v) => mixc(RED, GOLD, v) })); }
    d.c(1);
  }, 'perch');
  const st = R.state('phoenix', { flap: 0 });
  const y = PERCH_H + 0.01, S = 1.35, N = PHX.NECK, SH = PHX.SHOULDER;
  const breathe = (t) => Math.sin(t * 1.6) * 0.006;
  const spread = () => { const f = st.flap; return Math.sin(clamp(f, 0, 1) * PI); };
  R.mover(0, y, 0, 0, PHX.body, (t) => ({ y: breathe(t) + spread() * 0.06, s: S }), { key: 'towers_phx_body', pad: 2 });
  R.mover(0, y + N[1] * S, N[2] * S, 0, PHX.head, (t) => {
    const look = Math.sin(t * 0.37) * 0.6 + Math.sin(t * 0.91) * 0.2, k = spread();
    return { y: breathe(t) + k * 0.06, ry: look * (1 - k), rx: 0.08 * Math.sin(t * 0.53) - k * 0.35, rz: 0.08 * Math.sin(t * 0.29), s: S };
  }, { key: 'towers_phx_head' });
  for (const s of [-1, 1]) R.mover(s * SH[0] * S, y + SH[1] * S, SH[2] * S, 0, (g) => PHX.wing(g, s), (t) => {
    const k = spread(), beat = k * (1.3 + 0.5 * Math.sin(t * 14));
    return { y: breathe(t) + k * 0.06, rz: s * (beat + 0.015 * Math.sin(t * 1.6)), ry: -s * k * 0.5, s: S };
  }, { key: 'towers_phx_wing' + s, pad: 1.5 });
  const light = R.light(0.6, y + 1.4, 1.4, { i: 2.5, r: 6, color: [1, 0.62, 0.38], mode: 'always', flicker: 0.06, size: 0.5 });
  const halo = R.sprite('halo', 0, y + 0.3, -0.1, 0.9, 0.9, { i: 0.06, color: [1, 0.4, 0.12], always: true });
  R.sprite('sparkle', 0, y - 0.6, -0.55, 0.35, 0.35, { i: 0.35, color: [1, 0.55, 0.15], always: true });
  R.emit(0, y + 0.2, -0.1, { rate: 3, velocity: [0, 0.35, 0], speed: 0.15, life: 2.5, size: 0.018, sizeEnd: 0.004, color: [1, 0.55, 0.15], colorEnd: [1, 0.2, 0.05], alpha: 1, alphaEnd: 0, intensity: 3, radius: 0.25, turbulence: 0.3, shape: 'glow' });
  const fx = fxAt(R, 0, y + 0.4, 0);
  R.use(0, y + 0.3, 0, '问候凤凰 Greet the phoenix', () => { if (st.flap <= 0) { st.flap = 1; fx.sound('wings', 0.7); fx.sound('magic_chime', 0.4); fx.burst('embers', [1, 0.55, 0.15], 0.7); fx.say('凤凰展开赤金色的双翼，发出一声清越的鸣叫。', 'The phoenix spreads its scarlet and gold wings and gives a single clear note.'); } }, { id: 'phoenix', r: 0.6 });
  R.update((dt, t, W) => { if (st.flap > 0) st.flap = Math.max(0, st.flap - dt * 0.4); const k = spread(); light.on = 1 + k * 2; spriteI(W, halo, 0.06 + k * 0.5); });
  R.anchor('towers.phoenix_perch', 0, y, 0, ['phoenix', 'bird_perch']);
}

// ------------------------------------------------------------------ telescope
export function telescope(R) {
  R.post(0, 0, 0.6, 1.8, { walk: false });
  const py = 1.45;
  R.geo((g) => {
    for (let i = 0; i < 3; i++) g.in(0, 0, 0, (i / 3) * TAU + PI, () => {
      g.m(WOOD);
      for (const s of [-1, 1]) g.bar([s * 0.07, py - 0.2, 0.1], [s * 0.025, 0.35, 0.52], 0.04, 0.05, 0.008);
      g.bar([0, 0.6, 0.45], [0, 0.05, 0.62], 0.045, 0.05, 0.008);
      g.m(BRASS); g.bb(0, 0.5, 0.475, 0.12, 0.08, 0.09, 0.01); g.cyl(0, 0, 0.63, 0.015, 0.03, 0.08, 6);
      g.rod([0, 0.62, 0.44], [0, 0.62, 0.05], 0.01, 0.01, 4);
    });
    g.m(BRASS); g.lathe([[0.05, 0.58], [0.16, 0.6], [0.16, 0.63], [0, 0.63]], { seg: 3 * 4 });
    g.lathe([[0.1, py - 0.3], [0.16, py - 0.25], [0.16, py - 0.18], [0.08, py - 0.12], [0.06, py - 0.05]], { seg: 14 });
    g.m(WOOD); g.cyl(0, 0.6, 0, 0.04, 0.05, py - 0.85, 8);
  }, 'telescope');
  const st = R.state('scope', { a: 0, k: 0 });
  const fx = fxAt(R, 0, py, 0);
  R.mover(0, py, 0, 0, (g) => {
    g.m(BRASS);
    g.cyl(0, -0.06, 0, 0.07, 0.07, 0.06, 12, 3);
    for (const s of [-1, 1]) g.bb(s * 0.17, 0.08, 0, 0.03, 0.3, 0.08, 0.01);
    g.bb(0, -0.01, 0, 0.38, 0.03, 0.1, 0.01);
    g.rod([-0.2, 0.2, 0], [0.2, 0.2, 0], 0.03, 0.03, 8);
    g.in(0, 0.2, 0, [PI / 2 - 0.5, 0, 0], () => {
      g.m(BRASS);
      g.lathe([[0.0, -0.75], [0.1, -0.75], [0.11, -0.7], [0.14, 0.9], [0.16, 0.95], [0.165, 1.25], [0.15, 1.25], [0.15, 1.15]], { seg: 18 });
      g.m('leather_red'); g.lathe([[0.118, -0.45], [0.135, 0.5]], { seg: 18 });
      g.m(GILT); for (const [y, r] of [[-0.7, 0.112], [-0.45, 0.12], [0, 0.13], [0.5, 0.137], [0.92, 0.155], [1.24, 0.168]]) g.torus(0, y, 0, r, 0.014, 18, 4);
      g.m('glass_dark'); g.disc(0, 1.16, 0, 0.15, 18);
      g.m(BRASS); g.lathe([[0, -1.05], [0.03, -1.05], [0.03, -0.98], [0.022, -0.97], [0.022, -0.9], [0.045, -0.9], [0.045, -0.75]], { seg: 10 });
      g.rod([0.04, -0.85, 0], [0.1, -0.85, 0], 0.01, 0.01, 5); g.ball(0.11, -0.85, 0, 0.025, 6);
      // finder
      g.cyl(0, -0.5, -0.22, 0.03, 0.035, 0.6, 8, 3); for (const y of [-0.35, 0]) g.rod([0, y, -0.12], [0, y, -0.22], 0.01, 0.01, 4);
      // setting circle
      g.in(0.2, 0, 0, [0, 0, PI / 2], () => { g.torus(0, 0, 0, 0.16, 0.012, 20, 4); });
    });
  }, (t, dt) => { st.k = follow(st.k, st.a, dt, 1.5); return { ry: st.k + Math.sin(t * 0.1) * 0.05 }; }, { key: 'towers_scope', pad: 2, id: 'scope', useY: 0.2, r: 0.8, prompt: '转动望远镜 Turn the telescope', use: () => { st.a = st.a > 0.3 ? -0.6 : st.a + 0.6; fx.sound('tick', 0.6); fx.sound('creak', 0.3); } });
}

// ------------------------------------------------------------------ floor orrery
export function orrery(R) {
  R.post(0, 0, 0.75, 1.6, { walk: false });
  const top = 0.95;
  R.geo((g) => {
    g.m(WOOD);
    g.lathe([[0.62, 0], [0.62, 0.08], [0.55, 0.12], [0.5, 0.2], [0.2, 0.3], [0.14, 0.45], [0.2, 0.55], [0.12, 0.7], [0.16, 0.8], [0.5, 0.86]], { seg: 8, phase: PI / 8, flat: true });
    g.lathe([[0.5, 0.85], [0.78, 0.88], [0.8, top - 0.02], [0.78, top], [0, top]], { seg: 32 });
    g.m('chart').c(0.35, 0.38, 0.48); fitDisc(g, 0, top + 0.004, 0, 0.72, 32, 0.47); g.c(1);
    g.m(BRASS); g.torus(0, top, 0, 0.76, 0.025, 36, 5);
    for (let i = 0; i < 48; i++) g.in(0, top + 0.006, 0, (i / 48) * TAU, () => g.hrect(-0.006, 0.64, 0.006, i % 4 ? 0.69 : 0.72, 0));
    // outer meridian cage
    for (let i = 0; i < 4; i++) g.in(0, top, 0, (i / 4) * TAU + PI / 4, () => limb(g, [[0, 0, 0.78], [0, 0.5, 0.98], [0, 1.05, 0.8], [0, 1.4, 0.35], [0, 1.48, 0]], 0.016, 0.014, 5, 5));
    g.torus(0, top + 0.62, 0, 0.97, 0.014, 40, 4);
    g.m(GILT); finial(g, 0, top + 1.46, 0, 0.3, 0.05);
    g.m(BRASS); g.lathe([[0.12, top], [0.1, top + 0.04], [0.04, top + 0.08], [0.025, top + 0.6]], { seg: 12 });
    g.m('towers_sun').c(1, 0.62, 0.25); g.ball(0, top + 0.68, 0, 0.13, 16); g.c(1);
  }, 'orrery');
  const st = R.state('orrery', { sp: 1, k: 1, ph: 0 });
  const planets = [[0.24, 0.03, [0.6, 0.5, 0.45], 1.6], [0.34, 0.045, [0.8, 0.65, 0.4], 1.1], [0.45, 0.05, [0.2, 0.4, 0.7], 0.8], [0.55, 0.04, [0.7, 0.25, 0.12], 0.6], [0.68, 0.085, [0.75, 0.55, 0.38], 0.35], [0.82, 0.07, [0.8, 0.7, 0.45], 0.25]];
  planets.forEach(([r, s, col, w], i) => {
    const y0 = top + 0.42 - i * 0.055, y1 = top + 0.68;
    R.mover(0, 0, 0, 0, (g) => {
      g.m(BRASS); g.cyl(0, y0 - 0.015, 0, 0.04, 0.04, 0.03, 8, 3);
      g.rod([0, y0, 0], [r, y0, 0], 0.008, 0.008, 4, false); g.rod([r, y0, 0], [r, y1 - s, 0], 0.007, 0.007, 4, false);
      g.m('gloss').c(col); g.ball(r, y1, 0, s, 12); g.c(1);
      if (i === 5) { g.m(GILT); g.in(r, y1, 0, [0.4, 0, 0.2], () => { g.lathe([[s * 1.3, 0], [s * 2, 0.004]], { seg: 20 }); g.lathe([[s * 2, 0.004], [s * 1.3, 0]], { seg: 20 }); }); }
      if (i === 2) { g.m('paint').c(0.8); g.ball(r + 0.09, y1 + 0.03, 0, 0.016, 6); g.c(1); }
    }, () => ({ ry: st.ph * w + i * 2.1 }), { key: 'towers_planet' + i, pad: 1.2 });
  });
  const fx = fxAt(R, 0, top + 0.7, 0);
  R.use(0, top + 0.5, 0, '加速太阳系仪 Spin the orrery', () => { st.sp = st.sp > 2 ? 1 : 8; fx.sound('tick', 0.7); fx.sound('magic_chime', 0.3); }, { id: 'orrery', r: 0.9 });
  R.update((dt) => { st.k = follow(st.k, st.sp, dt, 1.2); st.ph += dt * 0.25 * st.k; });
  R.light(0, top + 0.7, 0, { i: 4, r: 5.5, color: [1, 0.65, 0.3], mode: 'always', flicker: 0.03 });
  R.sprite('halo', 0, top + 0.68, 0, 0.45, 0.45, { i: 0.35, color: [1, 0.6, 0.25], always: true });
}

// ------------------------------------------------------------------ longcase astronomical clock
export function clock(R, H = 3.0) {
  const w = 0.8, d = 0.45;
  R.solid(0, d / 2, w, d, H, 0);
  const fy = H - 0.62;
  R.geo((g) => {
    g.m(WOOD);
    g.bmm(-w / 2, 0, 0, w / 2, 0.14, d + 0.04, 0.02, { skip: 'y' });
    g.bmm(-w / 2 + 0.04, 0.14, 0, w / 2 - 0.04, 0.7, d, 0.015);
    g.m('towers_carved'); g.vrect(-0.26, 0.24, 0.26, 0.6, d + 0.004); g.m(GILT).c(0.8); frameRect(g, -0.26, 0.24, 0.26, 0.6, d, 0.03, 0.02); g.c(1);
    g.m(WOOD); wrapMould(g, w / 2 - 0.04, 0, d, 0.68, 'ovolo', 0.04, 0.08); g.bx(-w / 2 + 0.04, 0.68, 0, w / 2 - 0.04, 0.76, d);
    // trunk with open front
    const tw = 0.28, td = d - 0.06, t1 = fy - 0.42;
    g.bx(-tw, 0.76, 0, tw, t1, 0.05);
    for (const s of [-1, 1]) { g.bmm(s * tw - 0.04, 0.76, 0, s * tw + 0.04, t1, td, 0.01); g.m(GILT).c(0.85); turned(g, s * (tw + 0.02), 0.76, td, t1 - 0.76, 0.025, 'col', 6); g.c(1).m(WOOD); }
    g.m('velvet_blue').c(0.6); g.vrect(-tw + 0.04, 0.76, tw - 0.04, t1, 0.055); g.c(1);
    g.m(BRASS); for (const s of [-1, 1]) { g.cyl(s * 0.15, t1 - 0.75 - (s > 0 ? 0.2 : 0), 0.14, 0.035, 0.035, 0.22, 10, 3); g.rod([s * 0.15, t1 - 0.6, 0.14], [s * 0.15, t1, 0.14], 0.004, 0.004, 3, false); }
    g.m('towers_glass'); g.vrect(-tw + 0.04, 0.8, tw - 0.04, t1 - 0.04, td - 0.02);
    // hood
    g.m(WOOD); wrapMould(g, tw + 0.04, 0, td, t1 - 0.06, 'cavetto', 0.08, 0.1);
    g.bmm(-w / 2, t1 + 0.02, 0, w / 2, H - 0.2, d, 0.015);
    wrapMould(g, w / 2, 0, d, H - 0.24, 'cornice', 0.08, 0.14); g.bx(-w / 2, H - 0.24, 0, w / 2, H - 0.1, d, 'y');
    g.prism(curve(10, (t) => [lerp(-0.36, 0.36, t), H - 0.1 + 0.22 * Math.sin(t * PI)]), d - 0.12, d - 0.06);
    g.m(GILT); finial(g, 0, H + 0.1, d - 0.09, 0.25, 0.04); for (const s of [-1, 1]) { finial(g, s * 0.36, H - 0.1, d - 0.04, 0.2, 0.035); turned(g, s * 0.35, t1 + 0.04, d + 0.02, H - 0.28 - t1, 0.022, 'col', 6); }
    // dial
    g.in(0, fy, d + 0.005, [PI / 2, 0, 0], () => {
      g.m('towers_vault').c(1); g.disc(0, 0.004, 0, 0.3, 28);
      g.m('parchment'); g.lathe([[0.3, 0.008], [0.22, 0.008]], { seg: 28 });
      g.m(GILT); g.torus(0, 0.01, 0, 0.305, 0.018, 28, 4); g.torus(0, 0.01, 0, 0.22, 0.008, 28, 3); g.torus(0, 0.01, 0, 0.12, 0.005, 20, 3);
      g.m('black'); for (let i = 0; i < 12; i++) g.in(0, 0.011, 0, (i / 12) * TAU, () => g.hrect(-0.008, 0.235, 0.008, 0.285, 0));
    });
  }, 'clock');
  R.mover(0, fy - 0.45, 0.2, 0, (g) => { g.m(BRASS); g.rod([0, 0, 0], [0, -0.85, 0], 0.008, 0.008, 4); g.in(0, -0.9, 0, [PI / 2, 0, 0], () => { g.m(GILT); g.lathe([[0, -0.02], [0.1, 0], [0, 0.025]], { seg: 16, smooth: true }); }); }, (t) => ({ rz: Math.sin(t * PI) * 0.12 }), { key: 'towers_pend' });
  const fx = fxAt(R, 0, fy, d);
  R.mover(0, fy, d + 0.03, 0, (g) => {
    g.m(GILT);
    for (let i = 0; i < 5; i++) g.in(0, 0, i * 0.004, [0, 0, i * 1.3], () => { g.bx(-0.004, 0, 0, 0.004, 0.12 + i * 0.035, 0.004); g.ball(0, 0.12 + i * 0.035, 0.004, 0.018 + (i % 2) * 0.01, 6); });
    g.ball(0, 0, 0.02, 0.03, 8);
  }, (t) => ({ rz: -t * 0.05 }), { key: 'towers_hands', id: 'clock', useY: 0, r: 0.6, prompt: '聆听天文钟 Listen to the clock', use: () => { fx.sound('bell', 0.35); fx.say('钟面上没有数字，只有行星沿着边缘缓缓运行。', 'There are no numbers on the dial, only planets circling its edge.'); } });
}

// ------------------------------------------------------------------ bookcases
/** Gothic bookcase, back at z=0, centred on x=0. */
export function bookcase(g, w, h, o = {}) {
  const d = o.d || 0.42, hw = w / 2, mat = o.mat || WOOD, base = o.base ?? 0.5;
  g.m(mat);
  g.ao(0.55); g.vrect(-hw, 0, hw, h, 0.03); g.ao(1);
  g.bmm(-hw - 0.02, 0, 0, hw + 0.02, 0.1, d + 0.06, 0.015, { skip: 'y' });
  if (base > 0.2) {
    g.bmm(-hw, 0.1, 0, hw, base, d + 0.03, 0.012, { skip: 'y' });
    const n = Math.max(1, Math.round(w / 0.6));
    for (let i = 0; i < n; i++) { const cx = -hw + (w / n) * (i + 0.5), pw = w / n - 0.12; g.m('towers_carved'); g.vrect(cx - pw / 2, 0.17, cx + pw / 2, base - 0.08, d + 0.034); g.m(mat); frameRect(g, cx - pw / 2, 0.17, cx + pw / 2, base - 0.08, d + 0.03, 0.03, 0.02); g.m(BRASS); g.ball(cx + (i % 2 ? -1 : 1) * (pw / 2 - 0.05), (base + 0.1) / 2, d + 0.05, 0.016, 6); g.m(mat); }
    wrapMould(g, hw, 0, d + 0.03, base - 0.04, 'ovolo', 0.04, 0.06); g.bx(-hw, base - 0.04, 0, hw, base + 0.02, d + 0.03, 'y');
  }
  const y0 = base > 0.2 ? base + 0.02 : 0.1;
  const nb = Math.max(1, Math.round(w / 1.1)), bw = w / nb;
  for (let i = 0; i <= nb; i++) {
    const x = -hw + i * bw;
    g.m(mat); g.bmm(x - 0.035, y0, 0, x + 0.035, h, d, 0.01);
    turned(g, x, y0, d + 0.005, h - y0, 0.028, 'col', 6);
  }
  const ns = Math.max(1, Math.round((h - y0) / 0.4)), sh = (h - y0) / ns;
  for (let j = 1; j <= ns; j++) { const y = y0 + j * sh; g.m(mat); g.bx(-hw, y - 0.03, 0.03, hw, y, d - 0.01, 'z'); }
  for (let i = 0; i < nb; i++) {
    const xa = -hw + i * bw + 0.035, xb = xa + bw - 0.07;
    // arched head in the top shelf
    g.m(mat);
    const ah = Math.min(0.3, sh * 0.8), pts = shift(archPts('tudor', xb - xa, ah, 4, { sill: false, rise: ah * 0.8 }), (xa + xb) / 2, h - 0.03 - ah);
    g.wallHole(xa, xb, h - 0.03 - ah, h - 0.03, pts, d - 0.012, { depth: 0.03 });
    for (let j = 0; j < ns; j++) {
      const y = y0 + j * sh;
      if (o.skip && o.skip(i, j)) continue;
      if (o.fine && y < 2.2) books(g, xa, xb, y, d - 0.07, sh - 0.07, { fine: true });
      else if (o.fine) books(g, xa, xb, y, d - 0.07, sh - 0.07);
      else { g.m('books').ao(0.85).jit(0.25, 0.9); g.shelfRow(xa, xb, y, sh - 0.04, d - 0.1, (g.R() * 4) | 0, g.R() * 5); g.ao(1).c(1); }
    }
  }
  g.m(mat);
  wrapMould(g, hw + 0.035, 0, d, h, 'cornice', 0.09, 0.15);
  g.bx(-hw - 0.035, h, 0, hw + 0.035, h + 0.15, d, 'yz');
  if (o.crest) { g.m(GILT).c(0.85); for (let i = 0; i <= nb; i++) finial(g, -hw + i * bw, h + 0.15, d - 0.03, 0.22, 0.04); g.c(1); }
  return h + 0.15;
}

/** Tall floor candelabrum. */
export function torchere(R, x, z, o = {}) {
  const y = o.y || 0, H = 1.55;
  R.prop('towers_torchere', x, y, z, o.yaw || 0);
  const fs = [];
  for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU + (o.yaw || 0); fs.push(flameAt(R, x + Math.sin(a) * 0.24, y + H + 0.2, z + Math.cos(a) * 0.24, { w: 0.026, h: 0.08 })); }
  fs.push(flameAt(R, x, y + H + 0.36, z, { w: 0.028, h: 0.085 }));
  R.sprite('halo', x, y + H + 0.3, z, 0.7, 0.7, { i: 0.18, color: CANDLE });
  const l = o.light === false ? null : R.light(x, y + H + 0.6, z, { i: o.light || 10, r: o.r || 9, color: CANDLE, flicker: 0.1 });
  R.flame(fs, { light: l });
  return l;
}

export function registerOfficeProps(K) {
  K.def('towers_torchere', (g) => {
    const H = 1.55;
    g.m(BRASS);
    for (let i = 0; i < 3; i++) g.in(0, 0, 0, (i / 3) * TAU, () => { limb(g, [[0, 0.3, 0], [0, 0.18, 0.12], [0, 0.04, 0.22], [0, 0.03, 0.27]], 0.025, 0.016, 5, 3); g.ball(0, 0.03, 0.27, 0.03, 6); });
    g.lathe([[0.03, 0.2], [0.07, 0.3], [0.035, 0.42], [0.025, 0.8], [0.05, 0.86], [0.025, 0.92], [0.02, H - 0.15], [0.06, H - 0.08], [0.03, H], [0.015, H + 0.15], [0.04, H + 0.18], [0, H + 0.18]], { seg: 8 });
    for (let i = 0; i < 5; i++) g.in(0, 0, 0, (i / 5) * TAU, () => { g.m(BRASS); limb(g, [[0, H - 0.1, 0.03], [0, H - 0.14, 0.14], [0, H - 0.04, 0.24], [0, H, 0.24]], 0.012, 0.01, 4, 3); g.lathe([[0.01, H - 0.01], [0.045, H + 0.02], [0, H + 0.02]], { z: 0.24, seg: 8 }); g.m('wax'); g.cyl(0, H + 0.02, 0.24, 0.018, 0.017, 0.18, 6); });
    g.m('wax'); g.cyl(0, H + 0.18, 0, 0.022, 0.02, 0.18, 6);
  }, { size: [0.6, 1.9, 0.6], solid: { r: 0.22, h: 1.8 }, shadow: 0.3 });

  K.def('towers_visitor', (g) => {
    g.m(WOOD);
    for (const sx of [-1, 1]) { turned(g, sx * 0.25, 0, 0.22, 0.66, 0.03, 'bal', 8); g.blk(sx * 0.25, 0, -0.23, 0.055, 1.15, 0.055, 0.01); g.sweep(smooth([[sx * 0.25, 0.72, -0.23], [sx * 0.27, 0.67, 0], [sx * 0.26, 0.67, 0.26]], 3), scaleProf('rail', 0.07, 0.045, 0, -0.02), { closed: true, caps: true }); g.m(GILT); finial(g, sx * 0.25, 1.15, -0.23, 0.12, 0.03, 6); g.m(WOOD); g.rod([sx * 0.25, 0.15, -0.23], [sx * 0.25, 0.15, 0.22], 0.015, 0.015, 5); }
    g.bmm(-0.27, 0.36, -0.25, 0.27, 0.43, 0.25, 0.012);
    const back = shift(archPts('tudor', 0.5, 0.62, 4, { rise: 0.15 }), 0, 0.55);
    g.prism(back, -0.26, -0.21, { bevel: 0.01 });
    g.m('velvet').tintable(true);
    g.soft(0, 0.47, 0.01, 0.48, 0.09, 0.46, 0.035, 0.015, 2);
    g.prism(shift(archPts('tudor', 0.38, 0.48, 4, { rise: 0.12 }), 0, 0.62), -0.21, -0.17, { bevel: 0.02 });
    g.tintable(false);
  }, { size: [0.6, 1.25, 0.56], seat: { kind: 'chair', h: 0.5 }, solid: { w: 0.55, d: 0.52, h: 1.0 }, kind: 'seat' });

  K.def('towers_bookpile', (g, R) => { bookStack(g, 0, 0, 0, 7, 1.3, R); bookStack(g, 0.36, 0, 0.08, 4, 1.2, R); bookStack(g, 0.12, 0, 0.4, 2, 1.2, R); }, { size: [0.8, 0.55, 0.8], solid: { r: 0.35, h: 0.5 }, shadow: 0.35 });
}
