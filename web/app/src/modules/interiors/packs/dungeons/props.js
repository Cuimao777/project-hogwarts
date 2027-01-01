// Instanced props for the dungeons pack. Origin at base centre, front faces +Z.
import { book } from '../../lib.js';
import { PI, TAU, lerp, curve, ell, limb, ring, FLESH, mul, mix, cached, shadeCol, glowDisc, clamp } from './common.js';

// ------------------------------------------------------------------ specimens (fit inside radius r, height h, centred on origin in xz, base y=0)
export const SPECIMENS = {
  eel(g, r, h, rnd) {
    const turns = 2.2, p = curve(g.lod ? 10 : 18, (t) => { const a = t * turns * TAU, rr = r * (0.55 - 0.15 * t); return [Math.cos(a) * rr, h * (0.1 + 0.78 * t), Math.sin(a) * rr]; });
    g.tube(p, (t) => r * (0.05 + 0.17 * Math.sin(Math.min(1, t * 1.1) * 2.2)), { seg: 5 });
    const e = p[p.length - 1]; ell(g, e[0], e[1], e[2], r * 0.2, r * 0.14, r * 0.16, 6);
  },
  eyes(g, r, h, rnd) {
    const n = g.lod ? 3 : 5, er = r * 0.34;
    for (let i = 0; i < n; i++) {
      const a = i * 2.4, rr = r * 0.5 * (i % 3 ? 1 : 0.4), x = Math.cos(a) * rr, z = Math.sin(a) * rr * 0.8, y = er + (i / n) * (h * 0.75);
      g.m('dungeons_spec').c(0.5, 0.45, 0.36); g.ball(x, y, z, er, 7);
      g.in(x, y, z, [(rnd() - 0.5) * 0.8, (rnd() - 0.5) * 1.6, 0], () => { g.m('gloss').c(rnd.pick([[0.3, 0.4, 0.1], [0.5, 0.3, 0.05], [0.2, 0.3, 0.4]])).in(0, 0, er * 0.97, [PI / 2, 0, 0], () => { g.disc(0, 0, 0, er * 0.5, 7); g.c(0.02).disc(0, er * 0.06, 0, er * 0.25, 6); }); });
    }
  },
  toad(g, r, h) {
    g.in(0, h * 0.5, 0, [-0.5, 0.3, 0.15], () => {
      ell(g, 0, 0, 0, r * 0.42, r * 0.3, r * 0.55, 8);
      ell(g, 0, r * 0.08, r * 0.45, r * 0.34, r * 0.2, r * 0.28, 8);
      for (const s of [-1, 1]) {
        g.ball(s * r * 0.18, r * 0.25, r * 0.5, r * 0.09, 5);
        limb(g, [[s * r * 0.3, 0, -r * 0.3], [s * r * 0.7, -r * 0.05, -r * 0.1], [s * r * 0.5, -r * 0.2, -r * 0.65], [s * r * 0.7, -r * 0.25, -r * 0.8]], r * 0.13, r * 0.05, 5, 2);
        limb(g, [[s * r * 0.3, -r * 0.05, r * 0.25], [s * r * 0.6, -r * 0.2, r * 0.35], [s * r * 0.55, -r * 0.3, r * 0.6]], r * 0.08, r * 0.04, 4, 2);
      }
    });
  },
  squid(g, r, h) {
    g.lathe([[0, h * 0.42], [r * 0.3, h * 0.45], [r * 0.42, h * 0.6], [r * 0.36, h * 0.78], [r * 0.15, h * 0.9], [0, h * 0.93]], { seg: 8, smooth: true });
    for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; g.tube(curve(6, (t) => { const rr = r * (0.22 + 0.4 * Math.sin(t * 2.6)), b = a + t * 1.2; return [Math.cos(b) * rr, h * (0.46 - 0.4 * t + 0.06 * t * t), Math.sin(b) * rr]; }), (t) => r * (0.1 - 0.08 * t), { seg: 4 }); }
    const c = g.tint, m = g.matName; g.m('gloss').c(0.05); for (const s of [-1, 1]) g.ball(s * r * 0.2, h * 0.52, r * 0.3, r * 0.08, 5); g.m(m).c(c);
  },
  fish(g, r, h) {
    g.in(0, h * 0.5, 0, [0, 0, 1.25], () => {
      const L = h * 0.36;
      ell(g, 0, 0, 0, L, r * 0.42, r * 0.2, 8);
      g.prism([[-L * 0.85, 0], [-L * 1.3, r * 0.4], [-L * 1.15, 0], [-L * 1.3, -r * 0.4]], -0.004, 0.004);
      g.prism([[-L * 0.3, r * 0.35], [L * 0.2, r * 0.38], [-L * 0.35, r * 0.65]], -0.004, 0.004);
      const c = g.tint, m = g.matName; g.m('gloss').c(0.03); for (const s of [-1, 1]) g.ball(L * 0.65, r * 0.1, s * r * 0.13, r * 0.07, 5); g.m(m).c(c);
    });
  },
  brain(g, r, h) {
    for (const s of [-1, 1]) g.in(s * r * 0.27, h * 0.5, 0, 0, () => g.lathe(curve(5, (t) => { const a = -PI / 2 + t * PI; return [t === 0 || t === 1 ? 0 : Math.cos(a), Math.sin(a)]; }), { seg: 10, smooth: true, rmod: (u, v) => 1 + 0.1 * Math.sin(u * TAU * 5 + v * 9) * Math.cos(v * 14) }), [r * 0.36, r * 0.48, r * 0.68]);
    limb(g, [[0, h * 0.5 - r * 0.2, -r * 0.2], [0, h * 0.5 - r * 0.6, -r * 0.3], [r * 0.1, h * 0.12, -r * 0.2]], r * 0.14, r * 0.07, 5, 2);
  },
  hand(g, r, h) {
    g.in(0, h * 0.12, 0, [0, 0.3, 0.08], () => {
      const k = h / 1;
      g.lathe([[0, 0], [r * 0.22, 0.01], [r * 0.24, k * 0.2], [r * 0.2, k * 0.36]], { seg: 7 });
      ell(g, 0, k * 0.45, 0, r * 0.36, k * 0.13, r * 0.15, 8);
      for (let i = 0; i < 4; i++) { const x = (i - 1.5) * r * 0.18, l = k * (0.2 + (i === 1 || i === 2 ? 0.06 : 0)); limb(g, [[x, k * 0.53, 0], [x * 1.3, k * 0.53 + l * 0.6, r * 0.05], [x * 1.4, k * 0.53 + l, r * 0.25]], r * 0.075, r * 0.05, 4, 2); }
      limb(g, [[r * 0.3, k * 0.42, 0], [r * 0.6, k * 0.5, r * 0.1], [r * 0.62, k * 0.6, r * 0.25]], r * 0.09, r * 0.05, 4, 2);
    });
  },
  root(g, r, h) { // mandrake-like root
    g.lathe([[0, h * 0.2], [r * 0.2, h * 0.3], [r * 0.36, h * 0.5], [r * 0.3, h * 0.65], [r * 0.34, h * 0.75], [r * 0.2, h * 0.86], [0, h * 0.88]], { seg: 8, smooth: true, rmod: (u, v) => 1 + 0.12 * Math.sin(u * 19 + v * 7) });
    for (const s of [-1, 1]) { limb(g, [[s * r * 0.12, h * 0.35, 0], [s * r * 0.35, h * 0.2, r * 0.1], [s * r * 0.4, h * 0.05, 0]], r * 0.14, r * 0.03, 5, 2); limb(g, [[s * r * 0.28, h * 0.6, 0], [s * r * 0.6, h * 0.52, r * 0.15], [s * r * 0.65, h * 0.38, r * 0.3]], r * 0.09, r * 0.03, 4, 2); }
  },
  newt(g, r, h) {
    const p = curve(10, (t) => [Math.sin(t * 5) * r * 0.3, h * (0.08 + 0.8 * t), Math.cos(t * 4) * r * 0.15]);
    g.tube(p, (t) => r * (0.03 + 0.2 * Math.pow(Math.sin(t * PI * 0.92), 1.5)), { seg: 6 });
    const e = p[10]; ell(g, e[0], e[1], e[2], r * 0.2, r * 0.24, r * 0.14, 6);
    for (const i of [5, 8]) for (const s of [-1, 1]) { const q = p[i]; limb(g, [q, [q[0] + s * r * 0.4, q[1] + h * 0.03, q[2] + r * 0.1], [q[0] + s * r * 0.5, q[1] + h * 0.1, q[2] + r * 0.3]], r * 0.07, r * 0.03, 4, 1); }
  },
  heart(g, r, h) {
    g.in(0, h * 0.45, 0, [0, 0, 0.35], () => {
      g.lathe([[0, -r * 0.6], [r * 0.25, -r * 0.4], [r * 0.48, 0], [r * 0.5, r * 0.25], [r * 0.3, r * 0.45], [0, r * 0.42]], { seg: 9, smooth: true });
      limb(g, [[0, r * 0.35, 0], [0, r * 0.8, 0], [-r * 0.35, r * 0.85, -r * 0.1], [-r * 0.45, r * 0.5, -r * 0.2]], r * 0.13, r * 0.1, 5, 2);
      limb(g, [[r * 0.2, r * 0.35, r * 0.1], [r * 0.35, r * 0.75, r * 0.15]], r * 0.1, r * 0.09, 5, 1);
    });
  },
  spawn(g, r, h, rnd) { // cluster of eggs
    const n = g.lod ? 5 : 9; for (let i = 0; i < n; i++) { const a = i * 2.4, rr = r * 0.55 * Math.sqrt((i % 5) / 5 + 0.1); g.ball(Math.cos(a) * rr, r * 0.25 + (i / n) * h * 0.65, Math.sin(a) * rr, r * 0.27, 5); }
  },
  kelp(g, r, h) {
    for (let i = 0; i < 5; i++) { const a = i * 1.3; g.tube(curve(7, (t) => [Math.cos(a + t * 3) * r * (0.2 + 0.4 * t), h * 0.9 * t, Math.sin(a + t * 3) * r * (0.2 + 0.4 * t)]), (t) => r * (0.1 * Math.sin(t * PI) + 0.03), { seg: 4 }); }
  },
};
export const SPEC_NAMES = Object.keys(SPECIMENS);

/**
 * Specimen jar. shape: 'cyl' | 'urn' | 'squat' | 'flask'. back: opaque glowing rear so the specimen reads in the dark.
 * If tintable, the fluid takes the instance tint.
 */
export function specimenJar(g, rnd, o = {}) {
  const r = o.r || 0.1, h = o.h || 0.3, shape = o.shape || 'cyl', seg = o.seg || 12;
  let prof, fill, neck;
  if (shape === 'urn') { prof = [[r * 0.6, 0], [r * 0.95, h * 0.15], [r, h * 0.45], [r * 0.85, h * 0.72], [r * 0.55, h * 0.84], [r * 0.6, h * 0.9]]; neck = r * 0.6; }
  else if (shape === 'flask') { prof = [[r * 0.5, 0], [r * 0.9, h * 0.1], [r, h * 0.3], [r * 0.85, h * 0.5], [r * 0.35, h * 0.68], [r * 0.3, h * 0.9], [r * 0.38, h * 0.93]]; neck = r * 0.32; }
  else prof = [[r * 0.9, 0], [r, h * 0.05], [r, h * 0.78], [r * 0.8, h * 0.87], [r * 0.82, h * 0.92]], neck = r * 0.82;
  const top = prof[prof.length - 1][1];
  fill = o.fill ?? (shape === 'flask' ? h * 0.55 : h * 0.74);
  const rAt = (y) => { for (let i = 1; i < prof.length; i++) if (y <= prof[i][1]) { const a = prof[i - 1], b = prof[i]; return lerp(a[0], b[0], (y - a[1]) / (b[1] - a[1] || 1)); } return neck; };
  const fluid = o.fluid || [1, 1, 1];
  const tintOn = () => { if (o.tintable) g.tintable(true); }, tintOff = () => { if (o.tintable) g.tintable(false); };
  const round = !!o.round;

  // specimen, shaded from above so it keeps form in the dark
  const kind = o.kind || rnd.pick(SPEC_NAMES);
  const sr = Math.min(r, rAt(fill * 0.5)) * 0.86;
  g.m(o.specMat || 'dungeons_spec').c(o.flesh || rnd.pick(FLESH));
  let v0 = g.vcount;
  g.in(0, h * 0.06, round ? 0 : r * 0.1, (rnd() - 0.5) * 0.8, () => SPECIMENS[kind](g, sr, fill - h * 0.1, rnd));
  shadeCol(g, v0, (x, y, z, nx, ny, nz) => 0.55 + 0.3 * ny + 0.25 * (round ? Math.abs(nz) : nz) + 0.1 * nx);
  g.c(1);
  const cut = prof.filter((p) => p[1] < fill - 0.01); cut.push([rAt(fill), fill]);
  const upper = [[rAt(fill), fill], ...prof.filter((p) => p[1] > fill + 0.005)];
  tintOn();
  if (o.back !== false && !round) {
    // soft oval of light in the fluid behind the specimen, dying to near black at the glass
    g.m(o.backMat || 'dungeons_lining');
    const A = PI * 1.15, P0 = PI / 2 - A / 2, K = 6, base = g.vcount, k0 = o.backK ?? 1;
    const rows = [0.04, 0.28, 0.58, 1.0];
    rows.forEach((t) => { const yy = fill * t, rr = rAt(yy) * 0.95; for (let i = 0; i <= K; i++) { const u = i / K, a = P0 + u * A, c = Math.cos(a), s = -Math.sin(a); const dx = (u - 0.5) * 2, dy = (t - 0.4) * 1.75, e = Math.max(0, 1 - dx * dx * 1.3 - dy * dy); g.c(mul(fluid, k0 * (0.04 + 0.96 * Math.pow(e, 1.6)))); g.vertex(c * rr, yy, s * rr, -c, 0, -s, u, yy); } });
    for (let j = 0; j < rows.length - 1; j++) for (let i = 0; i < K; i++) { const a = base + j * (K + 1) + i; g.quadIdx(a, a + K + 1, a + K + 2, a + 1); }
    g.c(mul(fluid, 0.12)).lathe([[rAt(fill * 0.04) * 0.96, fill * 0.04], [rAt(fill * 0.5) * 0.96, fill * 0.5], [rAt(fill) * 0.96, fill]], { seg: 5, arc: A, phase: P0 });
  }
  // glowing sediment and a meniscus line
  g.m('dungeons_lining');
  if (round) glowDisc(g, 0, 0.012, 0, rAt(0.012) * 0.95, 10, fluid, 0.25); else g.c(mul(fluid, 0.3)).disc(0, 0.012, 0, rAt(0.012) * 0.95, 8);
  if (round) { // a luminous core low in the fluid, visible from every side
    const rr = rAt(fill * 0.2) * 0.7; v0 = g.vcount; g.c(fluid).lathe([[rr, 0.012], [rr * 0.8, fill * 0.12], [0, fill * 0.2]], { seg: 8, smooth: true }); shadeCol(g, v0, (x, y) => 0.9 - (y / fill) * 2.5);
  }
  g.c(mul(fluid, 0.25)).lathe([[rAt(fill) * 0.99, fill - 0.005], [rAt(fill) * 0.99, fill + 0.001]], { seg: round ? seg : 6, arc: round ? TAU : PI * 1.2, phase: round ? 0 : -PI / 2 - PI * 0.6 });
  const shell = round ? { seg, smooth: true } : { seg: 6, smooth: true, arc: PI * 0.95, phase: -PI / 2 - PI * 0.475 };
  g.m(round ? 'dungeons_brine2' : 'dungeons_brine').c(fluid); v0 = g.vcount; g.lathe(cut, shell);
  if (!round) softenRim(g, v0);
  g.disc(0, fill, 0, rAt(fill), 8);
  tintOff();
  g.c(1).m('dungeons_glass'); v0 = g.vcount; g.lathe(upper, round ? { seg: Math.max(6, seg - 2), smooth: true } : shell);
  if (!round) softenRim(g, v0);
  if (!g.lod) { // thick glass foot and a fixed glint
    g.m('glass_dark').lathe([[prof[0][0] * 1.01, 0], [rAt(h * 0.035) * 1.01, h * 0.035]], { seg: round ? seg : 6, arc: round ? TAU : PI * 1.2, phase: round ? 0 : -PI / 2 - PI * 0.6 });
    g.m('dungeons_ember').c(0.1, 0.11, 0.1);
    const gl = (ph, y0, y1, w) => g.lathe([[rAt(y0) * 1.015, y0], [rAt((y0 + y1) / 2) * 1.015, (y0 + y1) / 2], [rAt(y1) * 1.015, y1]], { seg: 1, minSeg: 1, arc: w, phase: ph });
    gl(-PI / 2 - 0.62, h * 0.14, fill * 0.95, 0.09); if (round) gl(PI / 2 - 0.62, h * 0.14, fill * 0.95, 0.09);
    g.c(1);
  }

  // lid
  const lid = o.lid || 'glass';
  if (lid === 'cloth') {
    g.m('canvas').c(0.5, 0.45, 0.38).lathe([[neck * 1.22, top - h * 0.1], [neck * 1.06, top - h * 0.03], [neck * 1.1, top + h * 0.03], [neck * 0.6, top + h * 0.08], [0, top + h * 0.09]], { seg: 8, rmod: (u, v) => 1 + (v < 0.1 ? 0.1 * Math.sin(u * 40) : 0) });
    g.c(1).m('rope').cyl(0, top - h * 0.045, 0, neck * 1.1, neck * 1.1, h * 0.03, 8, 0);
  } else if (lid === 'brass') {
    g.m('dungeons_brass').lathe([[neck * 1.05, top - h * 0.03], [neck * 1.08, top + h * 0.04], [neck * 0.7, top + h * 0.07], [neck * 0.2, top + h * 0.08], [neck * 0.28, top + h * 0.13], [0, top + h * 0.16]], { seg });
    g.lathe([[r * 0.7, 0], [prof[0][0] * 1.08, 0.0], [prof[0][0] * 1.1, h * 0.04], [prof[1][0] * 0.98, h * 0.06]], { seg });
  } else if (lid === 'cork') {
    g.m('dungeons_cork').cyl(0, top - h * 0.04, 0, neck * 0.8, neck * 0.95, h * 0.12, 8);
  } else if (lid === 'wax') {
    g.m('wax').c(0.16, 0.05, 0.04).lathe([[neck * 1.12, top - h * 0.06], [neck * 1.1, top + h * 0.03], [neck * 0.7, top + h * 0.07], [0, top + h * 0.08]], { seg: 8, rmod: (u, v) => 1 + (v < 0.1 ? 0.12 * Math.sin(u * 31) : 0) }); g.c(1);
  } else {
    g.m('glass_dark').lathe([[neck * 0.9, top - 0.005], [neck * 1.12, top + h * 0.01], [neck * 1.1, top + h * 0.05], [neck * 0.3, top + h * 0.07], [neck * 0.35, top + h * 0.12], [0, top + h * 0.15]], { seg: 8 });
  }
  if (o.label) { g.m('parchment').c(0.45).lathe([[rAt(h * 0.08) * 1.02, h * 0.08], [rAt(h * 0.17) * 1.02, h * 0.17]], { seg: 3, arc: 0.8, phase: -PI / 2 + 0.1 }); g.c(1); }
}

/** Bend glass normals toward the viewer so grazing edges do not flare white. */
function softenRim(g, from) {
  if (g.dry || !g._ident) return;
  const f = g.f32;
  for (let i = from; i < g.vcount; i++) { const o = i << 4, x = f[o + 4] * 0.6, y = f[o + 5] * 0.6, z = f[o + 6] * 0.6 + 0.5, l = Math.hypot(x, y, z) || 1; f[o + 4] = x / l; f[o + 5] = y / l; f[o + 6] = z / l; }
}

/** Opaque cheap jar for mass filling. */
export function cheapJar(g, kind, o = {}) {
  const seg = o.seg || 7, mat = o.mat || 'dungeons_dimjar';
  let v0 = 0;
  const T = (on, hh = 0.2, smudge = 0) => {
    if (on) { v0 = g.vcount; if (o.tintable) g.tintable(true); else g.c(o.col || [0.5, 0.45, 0.2]); return; }
    // murky fluid: brightest low down, dark at the shoulders, a shadowy shape suspended inside
    shadeCol(g, v0, (x, y, z) => { const t = y / hh; let k = 0.35 + 0.65 * Math.sin(clamp(t * 1.15 + 0.12, 0, 1) * PI); if (smudge) { const a = Math.atan2(x, z) - 0.5 * Math.sin(t * 7 + smudge); const d = Math.abs(Math.atan2(Math.sin(a * 1.0), Math.cos(a))); if (d < 0.6 && t > 0.2 && t < 0.85) k *= 0.3; } return k; });
    if (o.tintable) g.tintable(false); else g.c(1);
  };
  let r, h;
  switch (kind) {
    case 0: r = 0.075; h = 0.24; T(true); g.m(mat).lathe([[r * 0.95, 0], [r, h * 0.25], [r, h * 0.48], [r, h * 0.7]], { seg, smooth: true }); T(false, h * 0.7, 1); g.m('glass_dark').lathe([[r, h * 0.7], [r, h * 0.8], [r * 0.75, h * 0.9]], { seg }); g.m('dungeons_cork').cyl(0, h * 0.88, 0, r * 0.72, r * 0.78, h * 0.14, 6); break;
    case 1: r = 0.09; h = 0.17; T(true); g.m(mat).lathe([[r * 0.85, 0], [r, 0.03], [r, h * 0.45], [r, h * 0.75], [r * 0.8, h * 0.85]], { seg, smooth: true }); T(false, h * 0.8, 2); g.m('canvas').c(0.45, 0.4, 0.34).lathe([[r * 0.98, h * 0.76], [r * 0.9, h * 0.95], [0, h * 1.05]], { seg }); g.c(1); break;
    case 2: r = 0.05; h = 0.3; T(true); g.m(mat).lathe([[r, 0], [r, h * 0.25], [r, h * 0.55], [r * 0.35, h * 0.72], [r * 0.33, h * 0.95]], { seg }); T(false, h * 0.75); g.m('dungeons_cork').cyl(0, h * 0.94, 0, r * 0.3, r * 0.36, 0.03, 5); break;
    case 3: r = 0.08; h = 0.22; T(true); g.m(mat).lathe([[r * 0.5, 0], [r, h * 0.25], [r * 0.85, h * 0.5], [r * 0.28, h * 0.68], [r * 0.28, h * 0.95]], { seg, smooth: true }); T(false, h * 0.7); g.m('dungeons_cork').cyl(0, h * 0.93, 0, r * 0.25, r * 0.3, 0.03, 5); break;
    case 4: r = 0.06; h = 0.34; T(true); g.m(mat).lathe([[r * 1.1, 0], [r, h * 0.3], [r, h * 0.58], [r, h * 0.9]], { seg }); T(false, h * 0.9, 3); g.m('dungeons_brass').lathe([[r * 1.05, h * 0.88], [r * 1.05, h * 0.94], [r * 0.3, h * 0.97], [0, h * 1.06]], { seg }); break;
    default: r = 0.1; h = 0.26; g.m('dungeons_crock').c(0.6, 0.5, 0.42).lathe([[r * 0.7, 0], [r, h * 0.4], [r * 0.9, h * 0.75], [r * 0.6, h * 0.88], [r * 0.65, h], [0, h * 0.97]], { seg, smooth: true }); g.c(1); break;
  }
  if (kind === 2) { g.m('parchment').c(0.4).lathe([[r * 1.03, h * 0.2], [r * 1.03, h * 0.36]], { seg: 3, arc: 1.4, phase: -PI / 2 - 0.7 }); g.c(1); }
  return [r, h];
}

// ------------------------------------------------------------------ cauldrons
/** Table cauldron. Rim at 0.40, liquid at 0.35, liquid radius 0.19. */
export const POT = { rim: 0.4, liq: 0.345, lr: 0.2 };
export function potGeo(g, mat = 'dungeons_castiron', o = {}) {
  const seg = o.seg || 14, y0 = o.lift ?? 0.1;
  g.in(0, y0, 0, 0, () => {
    g.m(mat);
    g.lathe([[0, 0], [0.1, 0.008], [0.19, 0.05], [0.245, 0.12], [0.255, 0.18], [0.235, 0.24], [0.205, 0.275], [0.215, 0.285], [0.228, 0.3], [0.222, 0.308], [0.2, 0.3], [0.198, 0.27], [0.215, 0.2]], { seg, smooth: true, ao: (t) => (t > 0.8 ? 0.7 : 1) });
    if (!g.lod) {
      g.torus(0, 0.2, 0, 0.252, 0.008, seg, 3);
      for (const s of [-1, 1]) { g.bb(s * 0.225, 0.255, 0, 0.04, 0.04, 0.05, 0.008); ring(g, s * 0.262, 0.225, 0, 0.04, 0.009, 10, 4, PI / 2); }
    }
    for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU + 0.5, c = Math.cos(a), s = Math.sin(a); limb(g, [[c * 0.15, 0.06, s * 0.15], [c * 0.19, -y0 * 0.4, s * 0.19], [c * 0.2, -y0, s * 0.2]], 0.028, 0.016, 5, 2); }
  });
}
export function burnerGeo(g) {
  g.m('dungeons_iron').lathe([[0, 0.0], [0.13, 0], [0.16, 0.035], [0.15, 0.04], [0.12, 0.015], [0, 0.015]], { seg: 12 });
  g.m('dungeons_coals').lathe([[0.13, 0.015], [0.08, 0.05], [0, 0.06]], { seg: 8, rmod: (u) => 1 + 0.15 * Math.sin(u * 30) });
}
export function ladleGeo(g, s = 1, mat = 'dungeons_woodtop') {
  g.in(0, 0, 0, 0, () => {
    g.m(mat);
    g.in(0.09, 0, 0, [0, 0, -0.32], () => { g.cyl(0, -0.08, 0, 0.011, 0.013, 0.5, 6, 3); g.ball(0, 0.42, 0, 0.018, 6); g.lathe([[0, -0.12], [0.04, -0.1], [0.05, -0.07], [0, -0.09]], { seg: 8 }); });
  }, s);
}

// ------------------------------------------------------------------ bones
export function skullGeo(g, lo = false, mat = 'dungeons_oldbone') {
  g.m(mat);
  if (lo) {
    g.lathe([[0.045, 0], [0.05, 0.05], [0.075, 0.1], [0.07, 0.15], [0.04, 0.185], [0, 0.19]], { seg: 6, smooth: true, arc: PI * 1.3, phase: -PI / 2 - PI * 0.65 });
    g.m('black'); for (const s of [-1, 1]) g.face([s * 0.012, 0.085, 0.079], [s * 0.045, 0.088, 0.066], [s * 0.043, 0.118, 0.066], [s * 0.014, 0.115, 0.08], [0, 0, 1]);
    g.face([-0.01, 0.055, 0.066], [0.01, 0.055, 0.066], [0, 0.082, 0.078], null, [0, 0.3, 1]);
    return;
  }
  ell(g, 0, 0.125, -0.015, 0.072, 0.075, 0.088, 12);
  ell(g, 0, 0.085, 0.035, 0.058, 0.05, 0.05, 8);
  for (const s of [-1, 1]) ell(g, s * 0.05, 0.085, 0.045, 0.018, 0.014, 0.03, 6);
  g.lathe([[0.04, 0.03], [0.045, 0.06]], { z: 0.035, seg: 8, arc: PI * 1.2, phase: -PI / 2 - PI * 0.6 });
  limb(g, [[-0.055, 0.08, -0.01], [-0.05, 0.02, 0.01], [-0.025, 0.012, 0.065], [0, 0.012, 0.075], [0.025, 0.012, 0.065], [0.05, 0.02, 0.01], [0.055, 0.08, -0.01]], 0.011, 0.011, 5, 2);
  g.m('bone').c(0.9).lathe([[0.043, 0.022], [0.044, 0.04]], { z: 0.035, seg: 8, arc: PI, phase: -PI }); g.c(1);
  g.m('black'); for (const s of [-1, 1]) ell(g, s * 0.028, 0.108, 0.066, 0.02, 0.019, 0.014, 6);
  ell(g, 0, 0.075, 0.083, 0.009, 0.015, 0.008, 5);
}
export function boneGeo(g, L = 0.42, r = 0.018, lo = false) { // lying along X
  g.in(0, r * 1.5, 0, [0, 0, -PI / 2], () => {
    if (lo) g.lathe([[r * 1.5, -L / 2], [r, -L * 0.3], [r, L * 0.3], [r * 1.5, L / 2]], { seg: 4 });
    else { g.lathe([[0, -L / 2], [r * 1.6, -L * 0.47], [r * 1.5, -L * 0.4], [r * 0.9, -L * 0.28], [r * 0.85, 0], [r * 0.9, L * 0.28], [r * 1.5, L * 0.4], [r * 1.7, L * 0.47], [0, L / 2]], { seg: 6, smooth: true }); }
  });
}

// ------------------------------------------------------------------ registry
export const JAR_DEFS = [
  ['dg_jar_a', { r: 0.1, h: 0.3, kind: 'eel', lid: 'glass', label: true }],
  ['dg_jar_b', { r: 0.12, h: 0.26, kind: 'eyes', lid: 'cloth' }],
  ['dg_jar_c', { r: 0.11, h: 0.3, kind: 'toad', shape: 'urn', lid: 'brass' }],
  ['dg_jar_d', { r: 0.09, h: 0.36, kind: 'squid', lid: 'wax', label: true }],
  ['dg_jar_e', { r: 0.1, h: 0.32, kind: 'fish', lid: 'glass' }],
  ['dg_jar_f', { r: 0.13, h: 0.24, kind: 'brain', lid: 'brass' }],
  ['dg_jar_g', { r: 0.1, h: 0.34, kind: 'hand', lid: 'wax' }],
  ['dg_jar_h', { r: 0.11, h: 0.32, kind: 'root', shape: 'urn', lid: 'cloth' }],
  ['dg_jar_i', { r: 0.075, h: 0.34, kind: 'newt', lid: 'cork', label: true }],
  ['dg_jar_j', { r: 0.1, h: 0.26, kind: 'heart', lid: 'glass', label: true }],
  ['dg_jar_k', { r: 0.12, h: 0.3, kind: 'spawn', shape: 'flask', lid: 'cork' }],
  ['dg_jar_l', { r: 0.08, h: 0.28, kind: 'kelp', lid: 'cloth' }],
];
export const JARS = JAR_DEFS.map((j) => j[0]);
/** Jars meant to be seen from all sides (on tables). */
const ROUND = [0, 1, 3, 5, 6, 9];
export const TJARS = ROUND.map((i) => 'dg_tjar_' + i);
export const JAR_R = Object.fromEntries(JAR_DEFS.map(([n, o]) => [n, o.r]));
export const JAR_H = Object.fromEntries(JAR_DEFS.map(([n, o]) => [n, o.h * 1.1]));
export const CHEAP = ['dg_cj0', 'dg_cj1', 'dg_cj2', 'dg_cj3', 'dg_cj4', 'dg_cj5'];
export const CHEAP_R = [0.075, 0.09, 0.05, 0.08, 0.07, 0.1];
export const CHEAP_H = [0.25, 0.18, 0.33, 0.24, 0.36, 0.26];

export function registerKit(K) {
  const D = (n, size, f, o = {}) => K.def(n, f, { size, ...o });

  JAR_DEFS.forEach(([n, o], i) => D(n, [o.r * 2, o.h * 1.08, o.r * 2], (g, rnd) => specimenJar(g, rnd, { ...o, tintable: true, flesh: FLESH[i % FLESH.length], seg: 10 }), { dist: 32, cap: 128, color: [0.6, 0.55, 0.3] }));
  ROUND.forEach((i) => { const o = JAR_DEFS[i][1]; D('dg_tjar_' + i, [o.r * 2, o.h * 1.08, o.r * 2], (g, rnd) => specimenJar(g, rnd, { ...o, round: true, tintable: true, flesh: mul(FLESH[i % FLESH.length], 1.3), seg: 10 }), { dist: 28, cap: 64, color: [0.6, 0.55, 0.3] }); });
  CHEAP.forEach((n, i) => D(n, [CHEAP_R[i] * 2, CHEAP_H[i], CHEAP_R[i] * 2], (g) => cheapJar(g, i, { tintable: true }), { dist: 34, cap: 512 }));
  [0, 2, 3, 4].forEach((i) => D('dg_gj' + i, [CHEAP_R[i] * 2, CHEAP_H[i], CHEAP_R[i] * 2], (g) => cheapJar(g, i, { tintable: true, mat: 'dungeons_litjar' }), { dist: 34, cap: 256 }));

  // cauldrons
  D('dg_pot', [0.52, 0.41, 0.52], (g) => { potGeo(g); burnerGeo(g); }, { dist: 45 });
  D('dg_pot_pewter', [0.52, 0.41, 0.52], (g) => { potGeo(g, 'dungeons_pewter'); burnerGeo(g); }, { dist: 45 });
  D('dg_pot_brass', [0.52, 0.41, 0.52], (g) => { potGeo(g, 'dungeons_brass'); burnerGeo(g); }, { dist: 45 });
  D('dg_pot_cold', [0.52, 0.36, 0.52], (g) => { potGeo(g, 'dungeons_castiron', { lift: 0.05, seg: 12 }); g.m('black').disc(0, 0.26, 0, 0.215, 12); }, { dist: 40, kind: 'prop' });
  D('dg_brew', [0.42, 0.02, 0.42], (g) => { g.m('dungeons_brew').tintable(true); glowDisc(g, 0, 0, 0, POT.lr + 0.012, 16, [1, 1, 1], 0.35); g.tintable(false); }, { dist: 45 });

  // heavy work table 3.2 x 1.15 x 0.86. Students sit at -z.
  D('dg_table', [3.2, 0.86, 1.15], (g, rnd) => workTable(g, rnd, 3.2, 1.15, 0.86), { solid: { w: 3.2, d: 1.15, h: 0.86 }, dist: 60 });
  D('dg_table_s', [2.2, 0.86, 1.05], (g, rnd) => workTable(g, rnd, 2.2, 1.05, 0.86), { solid: { w: 2.2, d: 1.05, h: 0.86 }, dist: 60 });
  D('dg_island', [2.8, 1.5, 1.5], (g, rnd) => islandTable(g, rnd), { solid: { w: 2.8, d: 1.5, h: 0.88 }, dist: 60 });
  D('dg_stool', [0.4, 0.52, 0.4], (g) => {
    g.m('dungeons_woodtop').lathe([[0, 0.47], [0.17, 0.47], [0.19, 0.49], [0.185, 0.515], [0.16, 0.52], [0.08, 0.512], [0, 0.51]], { seg: 14 });
    g.m('dungeons_wood');
    const L = [0, 1, 2, 3].map((i) => { const a = (i / 4) * TAU + PI / 4; return [Math.cos(a), Math.sin(a)]; });
    for (const [c, s] of L) g.along([c * 0.2, 0, s * 0.2], [c * 0.11, 0.48, s * 0.11], (l) => g.lathe(g.lod ? [[0.022, 0], [0.025, l]] : [[0.018, 0], [0.026, l * 0.3], [0.02, l * 0.45], [0.03, l * 0.6], [0.022, l * 0.8], [0.026, l]], { seg: 6 }));
    for (let i = 0; i < 4; i++) { const a = L[i], b = L[(i + 1) % 4], k = 0.2 - 0.09 * 0.36; g.rod([a[0] * k, 0.17, a[1] * k], [b[0] * k, 0.17, b[1] * k], 0.013, 0.013, 5, false); }
  }, { seat: { kind: 'stool', h: 0.52 }, kind: 'seat', cap: 256 });

  // bench tools
  D('dg_scales', [0.42, 0.44, 0.18], (g) => {
    g.m('dungeons_blackwood').bb(0, 0.025, 0, 0.3, 0.05, 0.14, 0.01);
    g.m('dungeons_brass').lathe([[0.04, 0.05], [0.03, 0.07], [0.012, 0.1], [0.018, 0.2], [0.01, 0.24], [0.01, 0.4], [0.02, 0.41], [0, 0.45]], { seg: 8 });
    g.tube(curve(8, (t) => [lerp(-0.19, 0.19, t), 0.385 + 0.02 * Math.cos((t - 0.5) * TAU) + (t - 0.5) * 0.03, 0]), 0.007, { seg: 4 });
    for (const s of [-1, 1]) { const y = 0.385 + 0.02 + s * 0.015; g.lathe([[0, 0.15], [0.05, 0.155], [0.075, 0.175], [0.07, 0.177], [0.045, 0.162], [0, 0.158]], { x: s * 0.18, y: s * 0.015, seg: 12 }); for (let i = 0; i < 3; i++) { const a = i * 2.094; g.rod([s * 0.18, y, 0], [s * 0.18 + Math.cos(a) * 0.068, 0.175 + s * 0.015, Math.sin(a) * 0.068], 0.0025, 0.0025, 3, false); } }
    g.cyl(-0.18, 0.145, 0, 0.018, 0.014, 0.035, 8); g.cyl(0.1, 0.05, 0.03, 0.014, 0.012, 0.03, 6); g.cyl(0.07, 0.05, 0.04, 0.01, 0.009, 0.022, 6);
    g.m('matte').c(0.4, 0.35, 0.2).ball(0.18, 0.18, 0, 0.03, 6, 0.5);
  }, { dist: 26 });
  D('dg_mortar', [0.2, 0.2, 0.2], (g) => {
    g.m('dungeons_trim').lathe([[0, 0], [0.06, 0], [0.065, 0.015], [0.06, 0.025], [0.09, 0.07], [0.1, 0.11], [0.095, 0.12], [0.08, 0.115], [0.06, 0.06], [0, 0.04]], { seg: 12 });
    g.m('matte').c(0.35, 0.4, 0.2).disc(0, 0.065, 0, 0.062, 10); g.c(1);
    g.m('dungeons_trim').along([-0.01, 0.06, 0], [0.09, 0.21, 0.03], (l) => g.lathe([[0, 0], [0.025, 0.01], [0.016, l * 0.5], [0.02, l * 0.95], [0, l]], { seg: 6 }));
  }, { dist: 24 });
  D('dg_board', [0.42, 0.08, 0.28], (g, rnd) => {
    g.m('wood_raw').c(0.6).bb(0, 0.012, 0, 0.4, 0.024, 0.26, 0.008); g.c(1);
    g.in(0.04, 0.03, 0.07, 0.35, () => { g.m('silver').c(0.8).bx(-0.02, -0.004, -0.016, 0.13, 0.0, 0.016); g.c(1).m('dungeons_blackwood').bb(-0.07, 0.004, 0, 0.1, 0.02, 0.025, 0.006); });
    g.m('dungeons_flesh').c(0.55, 0.42, 0.28); limb(g, [[-0.15, 0.045, -0.05], [-0.08, 0.045, -0.07], [-0.02, 0.042, -0.04]], 0.022, 0.016, 6, 2);
    for (let i = 0; i < 5; i++) g.in(0.02 + i * 0.028, 0.03, -0.05 + (rnd() - 0.5) * 0.03, [0.2 * rnd(), rnd() * 3, 0.3], () => g.cyl(0, 0, 0, 0.018, 0.018, 0.01, 7, 3));
    g.c(0.25, 0.35, 0.15); for (let i = 0; i < 6; i++) ell(g, -0.12 + rnd() * 0.08, 0.03, 0.04 + rnd() * 0.05, 0.02, 0.006, 0.012, 5, rnd() * 3);
  }, { dist: 22 });
  D('dg_vials', [0.34, 0.24, 0.1], (g, rnd) => {
    g.m('dungeons_wood'); g.bb(0, 0.012, 0, 0.34, 0.024, 0.09, 0.005); g.bb(0, 0.13, 0, 0.34, 0.015, 0.08, 0.004); for (const s of [-1, 1]) g.bb(s * 0.16, 0.08, 0, 0.018, 0.16, 0.08, 0.004);
    for (let i = 0; i < 5; i++) { const x = -0.11 + i * 0.055, f = 0.06 + rnd() * 0.08; g.m('dungeons_litjar').tintable(true).lathe([[0, 0.025], [0.016, 0.035], [0.016, 0.03 + f], [0, 0.03 + f]], { x, seg: 6 }); g.tintable(false); g.m('dungeons_glass').cyl(x, 0.03 + f, 0, 0.017, 0.017, 0.17 - f, 6, 0); if (i % 2) g.m('dungeons_cork').cyl(x, 0.195, 0, 0.013, 0.016, 0.025, 5); }
  }, { dist: 24 });
  D('dg_stand', [0.36, 0.34, 0.26], (g) => { // book rest with open book, reader at -z
    g.m('dungeons_wood'); g.in(0, 0.1, 0, [-0.6, 0, 0], () => {
      g.bb(0, 0, 0, 0.4, 0.02, 0.3, 0.006); g.bb(0, 0.02, -0.15, 0.4, 0.04, 0.02, 0.005);
      g.m('leather_brown').bx(-0.19, 0.01, -0.135, 0.19, 0.018, 0.135);
      for (const s of [-1, 1]) { g.m('paper').c(0.45).surf(4, 1, (u, v) => [s * u * 0.18, 0.025 + 0.025 * Math.sin(Math.min(1, u * 1.3) * 2.2), -0.125 + v * 0.25], { facing: [0, 1, 0], uv: (u, v) => [(s > 0 ? 1 - u : u) * 0.5, v * 0.5] }); g.m('pages').c(0.6).bx(Math.min(s * 0.02, s * 0.18), 0.018, -0.125, Math.max(s * 0.02, s * 0.18), 0.035, 0.125, 'yY'); }
      g.c(1);
    });
    g.m('dungeons_wood').bar([0, 0, 0.12], [0, 0.16, 0.08], 0.04, 0.02); g.bb(0, 0.01, 0, 0.3, 0.02, 0.28, 0.005);
  }, { dist: 26 });
  D('dg_retort', [0.4, 0.45, 0.2], (g) => {
    g.m('dungeons_iron'); g.cyl(-0.08, 0, 0, 0.08, 0.08, 0.015, 10); g.cyl(-0.14, 0, 0, 0.007, 0.007, 0.42, 5); g.torus(-0.06, 0.16, 0, 0.06, 0.006, 10, 3); g.rod([-0.14, 0.16, 0], [-0.12, 0.16, 0], 0.006, 0.006, 4);
    g.m('dungeons_litjar').tintable(true).lathe([[0, 0.13], [0.05, 0.145], [0.075, 0.19], [0, 0.19]], { x: -0.06, seg: 10, smooth: true });
    g.lathe([[0, 0], [0.04, 0], [0.045, 0.05], [0, 0.05]], { x: 0.15, seg: 8 }); g.tintable(false);
    g.m('dungeons_glass').ball(-0.06, 0.2, 0, 0.078, 10); limb(g, [[-0.06, 0.26, 0], [-0.04, 0.34, 0], [0.06, 0.3, 0], [0.15, 0.14, 0]], 0.025, 0.008, 6, 3);
    g.lathe([[0.045, 0], [0.05, 0.06], [0.02, 0.12], [0.02, 0.16]], { x: 0.15, seg: 8 });
  }, { dist: 24 });
  D('dg_bowl', [0.2, 0.1, 0.2], (g, rnd) => {
    g.m('dungeons_wood').lathe([[0, 0], [0.05, 0], [0.1, 0.06], [0.092, 0.062], [0.05, 0.015], [0, 0.012]], { seg: 10 });
    g.m('dungeons_flesh').tintable(true); for (let i = 0; i < 7; i++) { const a = i * 2.4, r = i ? 0.045 : 0; g.ball(Math.cos(a) * r, 0.05 + (i ? 0 : 0.02), Math.sin(a) * r, 0.024, 6, 0.8); } g.tintable(false);
  }, { dist: 20 });
  D('dg_satchel', [0.4, 0.32, 0.18], (g) => {
    g.m('leather_brown').soft(0, 0.14, 0, 0.38, 0.28, 0.14, 0.04, 0.01, 1); g.c(0.75).bb(0, 0.2, 0.075, 0.38, 0.17, 0.02, 0.008); g.c(1);
    g.m('dungeons_brass'); for (const s of [-1, 1]) g.bx(s * 0.1 - 0.015, 0.12, 0.085, s * 0.1 + 0.015, 0.15, 0.092);
    g.m('leather_brown').tube(curve(8, (t) => [lerp(-0.19, 0.19, t), 0.24 * Math.abs(Math.cos(t * PI)) + 0.01, 0.02 + 0.15 * Math.sin(t * PI)]), 0.01, { seg: 4 });
  }, { dist: 24, kind: 'prop' });
  D('dg_herbs', [0.25, 0.6, 0.25], (g, rnd) => { // hangs down from origin
    g.m('rope').cyl(0, -0.14, 0, 0.006, 0.006, 0.14, 4, 0); g.cyl(0, -0.18, 0, 0.03, 0.03, 0.05, 6, 0);
    g.m('dungeons_herb').tintable(true);
    g.c(0.6).lathe([[0, -0.45], [0.035, -0.38], [0.04, -0.3], [0.02, -0.16], [0.015, -0.1]], { seg: 5 });
    for (let i = 0; i < (g.lod ? 6 : 13); i++) { const a = i * 2.4, l = 0.22 + rnd() * 0.3, o = 0.04 + rnd() * 0.08, w = 0.014 + rnd() * 0.012; g.c(0.6 + rnd() * 0.4); g.in(0, -0.16, 0, a, () => { g.card([0, 0, 0.015], [w, -l * 0.5, o], [0.0, -l, o * 1.15], [-w, -l * 0.55, o * 0.9]); if (i % 2) g.card([0, -l * 0.4, o * 0.8], [w * 2.2, -l * 0.6, o * 1.1], [w * 1.5, -l * 0.85, o * 1.3], [0, -l * 0.65, o]); }); }
    g.c(1);
    g.tintable(false);
  }, { dist: 30 });
  D('dg_crock', [0.4, 0.55, 0.4], (g) => {
    g.m('dungeons_crock').c(0.8, 0.7, 0.6).tintable(true).lathe([[0.13, 0], [0.19, 0.15], [0.2, 0.32], [0.14, 0.46], [0.12, 0.48], [0.135, 0.52], [0.11, 0.52]], { seg: 14, smooth: true }); g.tintable(false);
    g.m('dungeons_wood').lathe([[0.12, 0.51], [0.12, 0.54], [0.03, 0.55], [0.03, 0.58], [0, 0.58]], { seg: 10 });
  }, { dist: 36, color: [0.5, 0.42, 0.32] });
  D('dg_keg', [0.5, 0.6, 0.5], (g) => {
    g.m('dungeons_woodtop').lathe(curve(5, (t) => [0.2 + 0.05 * Math.sin(t * PI), t * 0.6]), { seg: 12, smooth: true }); g.m('dungeons_wood').disc(0, 0.58, 0, 0.2, 12); g.disc(0, 0.6, 0, 0.2, 12);
    g.m('dungeons_iron'); for (const t of [0.15, 0.5, 0.85]) { const r = 0.205 + 0.05 * Math.sin(t * PI); g.cyl(0, t * 0.6 - 0.02, 0, r, r, 0.04, 12, 0); }
  }, { dist: 40, solid: { r: 0.25, h: 0.6 } });

  // bones
  D('dg_skull', [0.16, 0.2, 0.2], (g) => skullGeo(g), { dist: 26, cap: 256 });
  D('dg_skull_lo', [0.16, 0.2, 0.16], (g) => skullGeo(g, true), { dist: 30, cap: 1024 });
  D('dg_bones', [0.8, 0.2, 0.6], (g, rnd) => {
    g.m('dungeons_oldbone');
    for (let i = 0; i < 9; i++) { g.jit(0.3); g.in((rnd() - 0.5) * 0.5, (i / 9) * 0.08, (rnd() - 0.5) * 0.35, [(rnd() - 0.5) * 0.3, rnd() * 3, (rnd() - 0.5) * 0.3], () => boneGeo(g, 0.3 + rnd() * 0.15)); }
    for (let i = 0; i < 4; i++) g.in((rnd() - 0.5) * 0.5, 0.02, (rnd() - 0.5) * 0.4, rnd() * 6, () => g.tube(curve(6, (t) => [Math.cos(t * 2.6) * 0.13, 0.01 * t, Math.sin(t * 2.6) * 0.1]), 0.009, { seg: 4 }));
    g.c(1);
  }, { dist: 28 });

  // melted candle cluster
  D('dg_candles', [0.3, 0.3, 0.3], (g) => {
    g.m('wax').c(0.7, 0.64, 0.54).lathe([[0.15, 0], [0.13, 0.012], [0, 0.02]], { seg: 10, rmod: (u) => 1 + 0.2 * Math.sin(u * 19) });
    for (const [x, z, h, r] of CANDLE_SET) { g.lathe([[r * 1.3, 0], [r, 0.03], [r, h - 0.01], [r * 0.85, h], [0, h - 0.012]], { x, z, seg: 8 }); if (!g.lod) for (let i = 0; i < 2; i++) { const a = i * 2.5 + x * 40; ell(g, x + Math.cos(a) * r, h - 0.04 - i * 0.03, z + Math.sin(a) * r, 0.008, 0.035, 0.008, 4); } }
  }, { dist: 30, cap: 256 });
  D('dg_blackcandles', [0.3, 0.5, 0.3], (g) => {
    g.m('dungeons_iron').lathe([[0.16, 0], [0.17, 0.02], [0, 0.015]], { seg: 10 });
    g.m('gloss').c(0.03, 0.03, 0.035); for (const [x, z, h, r] of CANDLE_SET) g.lathe([[r * 0.8, 0], [r * 0.7, h * 1.6], [0, h * 1.6 - 0.01]], { x, z, seg: 7 });
  }, { dist: 36, cap: 256 });
}
export const CANDLE_SET = [[-0.06, 0.03, 0.26, 0.035], [0.05, 0.05, 0.17, 0.03], [0.02, -0.06, 0.21, 0.032], [-0.03, -0.01, 0.1, 0.028], [0.09, -0.03, 0.09, 0.025]];

/** Heavy plank work table with square legs, stretchers, drawers and iron straps. */
export function workTable(g, rnd, w, d, h, o = {}) {
  const hw = w / 2, hd = d / 2, top = o.top || 'dungeons_woodtop', wood = o.wood || 'dungeons_wood';
  const n = Math.max(3, Math.round(d / 0.28));
  g.m(top);
  for (let i = 0; i < n; i++) { g.jit(0.22); g.uvOff = [rnd() * 3, rnd() * 3]; const z = -hd + (i + 0.5) * (d / n); g.bb((rnd() - 0.5) * 0.01, h - 0.045, z, w - rnd() * 0.015, 0.09, d / n - 0.004, 0.014); }
  g.uvOff = [0, 0]; g.c(1);
  // breadboard ends
  g.m(wood); for (const s of [-1, 1]) g.bb(s * (hw + 0.03), h - 0.047, 0, 0.07, 0.085, d + 0.005, 0.015);
  const lx = hw - 0.16, lz = hd - 0.14, lh = h - 0.09;
  const xs = w > 2.8 ? [-lx, lx] : [-lx, lx];
  for (const x of xs) for (const s of [-1, 1]) {
    g.jit(0.15); g.bb(x, lh / 2, s * lz, 0.13, lh, 0.13, 0.018);
    g.bb(x, 0.05, s * lz, 0.16, 0.1, 0.16, 0.02);
    if (!g.lod) g.bb(x, lh - 0.2, s * lz, 0.15, 0.05, 0.15, 0.012);
  }
  g.c(1);
  for (const s of [-1, 1]) { g.bb(0, lh - 0.08, s * lz, lx * 2, 0.16, 0.05, 0.01); g.bb(s * lx, lh - 0.08, 0, 0.05, 0.16, lz * 2, 0.01); g.bb(s * lx, 0.2, 0, 0.08, 0.1, lz * 2, 0.012); }
  g.bb(0, 0.2, 0, lx * 2 + 0.24, 0.09, 0.1, 0.012);
  for (const s of [-1, 1]) g.bb(s * (lx + 0.08), 0.2, 0, 0.03, 0.16, 0.04, 0.006); // tusk tenons
  if (!g.lod) {
    // lower slatted shelf on the far half
    for (let i = 0; i < 2; i++) g.bb(0, 0.26, 0.12 + i * 0.17, lx * 2 - 0.1, 0.03, 0.15, 0.006);
    const nd = Math.max(2, Math.round(w / 1.05));
    for (let i = 0; i < nd; i++) { const x = lerp(-lx, lx, (i + 0.5) / nd), dw = (lx * 2) / nd - 0.16; g.m(top).c(0.8).bb(x, lh - 0.08, -lz - 0.03, dw, 0.12, 0.025, 0.008); g.c(1).m('dungeons_iron'); ring(g, x, lh - 0.1, -lz - 0.05, 0.028, 0.006, 8, 3); g.bx(x - 0.015, lh - 0.085, -lz - 0.055, x + 0.015, lh - 0.06, -lz - 0.04); }
    g.m('dungeons_iron');
    for (const x of xs) for (const s of [-1, 1]) { g.bx(x - 0.07, lh - 0.12, s * lz - 0.07, x + 0.07, lh - 0.07, s * lz + 0.07, 'yY'); }
    for (const s of [-1, 1]) for (const q of [-1, 1]) g.bx(s * (hw - 0.25) - 0.03, h - 0.095, q * hd - 0.006, s * (hw - 0.25) + 0.03, h + 0.003, q * hd + 0.006);
  }
}
void book; void mix; void cached;

/** Massive shared brewing bench, 2.8 x 1.5, top 0.88. Slate hearth strip down the middle. */
export const ISLAND = { w: 2.8, d: 1.5, h: 0.88 };
function islandTable(g, rnd) {
  const { w, d, h } = ISLAND, hw = w / 2, hd = d / 2;
  g.m('dungeons_woodtop');
  for (const s of [-1, 1]) for (let i = 0; i < 2; i++) { g.jit(0.25); g.uvOff = [rnd() * 3, rnd() * 3]; g.bb(0, h - 0.06, s * (0.36 + 0.1 + i * 0.195), w, 0.12, 0.192, 0.016); }
  g.uvOff = [0, 0]; g.c(1);
  g.m('dungeons_slate'); for (let i = 0; i < 4; i++) { g.jit(0.3); g.bb(-hw + (i + 0.5) * (w / 4), h - 0.055, 0, w / 4 - 0.008, 0.12, 0.72, 0.012); } g.c(1);
  g.m('dungeons_wood');
  for (const s of [-1, 1]) g.bb(s * (hw + 0.04), h - 0.065, 0, 0.09, 0.115, d + 0.01, 0.02);
  const lh = h - 0.12;
  for (const x of [-1.05, 1.05]) {
    // slab trestle with a cut arch
    g.in(x, 0, 0, PI / 2, () => {
      const p = [[-0.62, 0], [-0.3, 0], ...curve(8, (t) => [-Math.cos(t * PI) * 0.3, 0.12 + Math.sin(t * PI) * 0.3]), [0.3, 0], [0.62, 0], [0.62, 0.1], [0.5, 0.16], [0.46, lh - 0.16], [0.64, lh - 0.08], [0.64, lh], [-0.64, lh], [-0.64, lh - 0.08], [-0.46, lh - 0.16], [-0.5, 0.16], [-0.62, 0.1]];
      g.prism(p, -0.07, 0.07, { bevel: 0.015 });
    });
    g.m('dungeons_iron'); for (const s of [-1, 1]) g.bx(x - 0.075, lh - 0.3, s * 0.47 - 0.01, x + 0.075, lh - 0.24, s * 0.47 + 0.01); g.m('dungeons_wood');
  }
  g.bb(0, 0.52, 0, 2.5, 0.12, 0.1, 0.015);
  for (const s of [-1, 1]) { g.bb(s * 1.18, 0.52, 0, 0.04, 0.22, 0.05, 0.008); g.bb(0, lh - 0.07, s * 0.6, 2.5, 0.14, 0.05, 0.01); }
  g.bb(0, lh - 0.02, 0, 2.6, 0.04, 1.2, 0.005);
  for (let i = 0; i < 3; i++) g.bb(0, 0.2, -0.2 + i * 0.2, 2.0, 0.035, 0.18, 0.006);
  if (!g.lod) for (const s of [-1, 1]) for (let i = 0; i < 3; i++) {
    const x = (i - 1) * 0.8; g.m('dungeons_woodtop').c(0.75).bb(x, lh - 0.07, s * 0.635, 0.68, 0.1, 0.025, 0.008);
    g.c(1).m('dungeons_iron').bx(x - 0.06, lh - 0.08, s * 0.66 - 0.012, x + 0.06, lh - 0.06, s * 0.66 + 0.012);
  }
  g.m('dungeons_iron'); for (const s of [-1, 1]) for (const q of [-1, 1]) { g.bx(s * 1.2 - 0.035, h - 0.125, q * hd - 0.006, s * 1.2 + 0.035, h + 0.004, q * hd + 0.006); g.bx(s * 1.2 - 0.035, h, Math.min(q * hd, q * (hd - 0.12)), s * 1.2 + 0.035, h + 0.004, Math.max(q * hd, q * (hd - 0.12))); }
}
