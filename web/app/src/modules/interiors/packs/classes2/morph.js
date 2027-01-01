// The demonstration piece: an object on a pedestal that transfigures when used.
import { PI, TAU, c2, clamp, lerp, ease, curve, ell, limb, ringY, annY, stroke, circ, fxAt, spriteI, moverGain, moverVis, HP } from './util.js';
import * as B from './beasts.js';

const FORMS = [
  { key: 'teapot', s: 2.6, build: (g) => {
    B.teapotBody(g, [0.8, 0.8, 0.78], { seg: 28 });
    // painted cobalt decoration
    g.m(c2('china')).c(0.08, 0.16, 0.5);
    const rad = (y) => { const P = [[0.01, 0.055], [0.04, 0.085], [0.075, 0.095], [0.11, 0.085], [0.135, 0.055]]; for (let i = 1; i < P.length; i++) if (y <= P[i][0]) return lerp(P[i - 1][1], P[i][1], (y - P[i - 1][0]) / (P[i][0] - P[i - 1][0])); return 0.055; };
    for (const [a, b] of [[0.02, 0.03], [0.118, 0.128]]) g.lathe([[rad(a) + 0.0012, a], [rad((a + b) / 2) + 0.0012, (a + b) / 2], [rad(b) + 0.0012, b]], { seg: 28 });
    for (let i = 0; i < 6; i++) { const an = (i / 6) * TAU + PI / 6; g.in(0, 0, 0, an, () => { for (let k = 0; k < 5; k++) { const b = (k / 5) * TAU, x = Math.cos(b) * 0.011, y = 0.062 + Math.sin(b) * 0.011; ell(g, x, y, rad(y) - 0.001 - x * x * 5, 0.008, 0.008, 0.003, 6); } ell(g, 0.03, 0.098, rad(0.098) - 0.006, 0.012, 0.004, 0.003, 6, [0, 0.3, 0.5]); }); }
    g.lathe([[0.046, 0.1505], [0.036, 0.1555]], { seg: 28 }); g.c(1);
  }, zh: '一只青花瓷茶壶，壶嘴还冒着热气。', en: 'A blue-and-white teapot, its spout still steaming.', snd: 'clink' },
  { key: 'tortoise', s: 2.5, build: (g) => g.in(0, 0, -0.03, 0, () => B.tortoise(g, { seg: 16, shell: [0.32, 0.3, 0.14] })), zh: '茶壶长出四条腿，变成了一只慢吞吞的陆龟。', en: 'The teapot sprouts four legs and becomes a plodding tortoise.', snd: 'creak' },
  { key: 'goblet', s: 2.7, build: (g) => { B.goblet(g, c2('gilt'), { seg: 24, band: false }); g.m(c2('silver')); g.torus(0, 0.17, 0, 0.051, 0.005, 24, 4); g.m('gloss').c(0.6, 0.03, 0.03); for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; ell(g, Math.cos(a) * 0.047, 0.145, Math.sin(a) * 0.047, 0.008, 0.01, 0.008, 6); } g.c(1); }, zh: '龟壳向上收拢，拉成一只镶宝石的金杯。', en: 'The shell draws upward into a jewelled golden goblet.', snd: 'clink' },
  { key: 'owl', s: 1.45, build: (g) => B.owl(g, [0.55, 0.4, 0.26], { seg: 16 }), zh: '金杯抖开羽毛——一只猫头鹰正瞪着你。', en: 'The goblet shakes out feathers. An owl is staring at you.', snd: 'owl' },
  { key: 'rabbit', s: 1.8, build: (g) => g.in(0, 0, -0.02, 0, () => B.rabbit(g)), zh: '羽毛收成绒毛，一只白兔竖起了耳朵。', en: 'Feathers soften to fur, and a white rabbit pricks up its ears.', snd: 'whoosh' },
  { key: 'cat', s: 1.35, build: (g) => B.cat(g, { seg: 16, col: [0.26, 0.23, 0.2] }), zh: '一只眼圈带方形斑纹的虎斑猫端坐着，神情严厉。', en: 'A tabby cat with square markings round its eyes sits very upright, looking stern.', snd: 'cat' },
];

/** Pedestal with the morphing object. */
export function morphPedestal(R, x, z, yaw, o = {}) {
  const H = o.h || 1.0, id = o.id || 'morph', forms = o.forms ? o.forms.map((k) => FORMS.find((f) => f.key === k)) : FORMS, K = o.scale || 1;
  const st = R.state('morph:' + id, { i: 0, from: 0, t: 1, spin: 0 });
  R.at(x, o.y || 0, z, yaw, () => {
    if (o.pedestal !== false) {
      R.post(0, 0, 0.5, H + 0.4, { walk: false });
      R.geo((g) => {
        g.m(c2('trim'));
        g.lathe([[0.62, 0], [0.62, 0.1], [0.56, 0.14], [0.5, 0.16], [0.5, 0.24], [0.4, 0.3], [0, 0.3]], { seg: 8, flat: true, phase: PI / 8 });
        g.m(c2('oakd'));
        g.lathe([[0.36, 0.3], [0.36, 0.36], [0.26, 0.42], [0.2, 0.55], [0.24, 0.68], [0.17, H - 0.2], [0.3, H - 0.1], [0.44, H - 0.06], [0.46, H - 0.02], [0.44, H], [0, H]], { seg: 16, rmod: (t, v) => (v > 0.2 && v < 0.6 ? 1 + 0.06 * Math.cos(t * TAU * 8) : 1) });
        g.m(c2('gilt')); ringY(g, 0.44, 0.475, H - 0.07, H - 0.01, 32, 0.01); g.torus(0, 0.42, 0, 0.265, 0.015, 20, 4); g.torus(0, H - 0.2, 0, 0.18, 0.015, 20, 4);
        for (let i = 0; i < 4; i++) g.in(0, 0, 0, (i / 4) * TAU + PI / 4, () => limb(g, [[0, 0.3, 0.42], [0, 0.45, 0.36], [0, 0.6, 0.26], [0, H - 0.25, 0.3], [0, H - 0.07, 0.42]], 0.018, 0.014, 5, 3));
        g.m(c2('velvet')).c(0.05, 0.13, 0.08); g.lathe([[0.4, H], [0.41, H + 0.02], [0.38, H + 0.035], [0, H + 0.035]], { seg: 24 }); g.c(1);
        // inlaid circle on the floor
        if (o.circle !== false) {
          g.m('marble_dark'); g.disc(0, 0.006, 0, 1.45, 48);
          g.m(c2('brass')); annY(g, 1.4, 1.47, 0.01, 64); annY(g, 1.12, 1.15, 0.01, 64); annY(g, 0.78, 0.8, 0.01, 48);
          g.in(0, 0.01, 0, [-HP, 0, 0], () => {
            for (let k = 0; k < 2; k++) stroke(g, [0, 1, 2, 3, 4].map((i) => { const a = (i / 4) * TAU + k * PI / 4; return [Math.cos(a) * 1.12, Math.sin(a) * 1.12]; }), 0.025);
            for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU; g.in(Math.cos(a) * 1.275, Math.sin(a) * 1.275, 0, [0, 0, a], () => { if (i % 2) stroke(g, circ(0, 0, 0.06, 12), 0.018); else stroke(g, [[-0.07, -0.06], [0.07, 0], [-0.07, 0.06], [-0.07, -0.06]], 0.018); }); }
          });
        }
      });
    }
    const y0 = H + (o.pedestal !== false ? 0.035 : 0);
    const fx = fxAt(R, 0, y0 + 0.3 * K, 0);
    const DUR = 1.5;
    const col = [1.0, 0.72, 0.35];
    const spark = R.sprite('sparkle', 0, y0 + 0.35 * K, 0, 0.55 * K, 1, { i: 0.25, color: col, always: true });
    const halo = R.sprite('halo', 0, y0 + 0.3 * K, 0, 0.9 * K, 1, { i: 0.06, color: col, always: true });
    const L = R.light(0.6, y0 + 1.8, 1.0, { i: o.light || 7, r: 6, color: [1, 0.78, 0.52], mode: 'always', flicker: 0.03 });
    const base = L.i;

    forms.forEach((f, i) => {
      const out = { y: 0, ry: 0, s: [1, 1, 1] };
      R.mover(0, y0, 0, 0, (g) => g.in(0, 0, 0, 0, () => f.build(g), f.s * K), (t, dt, m) => {
        const k = st.t, live = i === st.i, old = i === st.from && k < 1 && st.from !== st.i;
        if (!live && !old) { moverVis(m, false); out.s[0] = out.s[1] = out.s[2] = 0.001; return out; }
        moverVis(m, true);
        let a = 1, sy = 1, sxz = 1, lift = 0;
        if (k < 1) {
          lift = Math.sin(k * PI) * 0.28 * K;
          if (old) { const u = clamp(k / 0.55, 0, 1); a = 1 - ease(u); sy = 1 + u * 1.3; sxz = 1 - u * 0.6; }
          else { const u = clamp((k - 0.4) / 0.6, 0, 1); a = u <= 0 ? 0.001 : 1 + 2.2 * Math.pow(u - 1, 3) + 1.2 * Math.pow(u - 1, 2); sy = 1 + (1 - u) * 1.2; sxz = 0.4 + 0.6 * u; }
        }
        const breathe = f.key === 'teapot' || f.key === 'goblet' ? 0 : Math.sin(t * 2.2) * 0.012;
        const s = Math.max(0.001, a);
        out.s[0] = out.s[2] = s * sxz * (1 + breathe * 0.5); out.s[1] = s * sy * (1 + breathe);
        out.y = lift; out.ry = st.spin + Math.sin(t * 0.4) * 0.5;
        return out;
      }, { key: 'c2_morph_' + f.key + K, pad: 1.5 });
    });
    // shimmering shell and orbiting motes during the change
    const sh = { y: 0, ry: 0, s: [1, 1, 1] };
    R.mover(0, y0, 0, 0, (g) => {
      g.m(c2('magic')).c(0.7, 0.38, 0.12); ell(g, 0, 0, 0, 0.36, 0.42, 0.36, 24); g.c(1.0, 0.6, 0.22);
      for (let j = 0; j < 3; j++) g.tube(curve(40, (t) => { const a = t * TAU * 1.5 + j * 2.1, r = 0.42 * Math.sin(t * PI) + 0.08; return [Math.cos(a) * r, (t - 0.5) * 1.0, Math.sin(a) * r]; }), (t) => 0.012 * Math.sin(t * PI) + 0.002, { seg: 4 });
    }, (t, dt, m) => {
      const k = st.t, on = k < 1; moverVis(m, on);
      const e = on ? Math.sin(k * PI) : 0; moverGain(m, e * 0.45);
      sh.y = 0.3 * K + e * 0.28 * K; sh.ry = t * 7; const s = Math.max(0.001, (0.5 + e * 0.7) * K); sh.s[0] = sh.s[2] = s; sh.s[1] = s * (1 + 0.3 * e);
      return sh;
    }, { key: 'c2_morph_shell', pad: 1.5 });

    R.update((dt, t, W) => {
      if (st.t < 1) { st.t = Math.min(1, st.t + dt / DUR); st.spin = st.t < 1 ? ease(st.t) * TAU * 2 : 0; }
      const e = st.t < 1 ? Math.sin(st.t * PI) : 0;
      spriteI(W, spark, 0.25 + e * 1.0); spriteI(W, halo, 0.06 + e * 0.25); L.i = base * (1 + e * 0.8);
    });
    const go = () => {
      if (st.t < 0.6) return false;
      st.from = st.i; st.i = (st.i + 1) % forms.length; st.t = 0;
      const f = forms[st.i];
      fx.sound('magic_cast', 0.5); fx.sound('magic_chime', 0.5); fx.sound(f.snd, 0.45);
      fx.burst('sparkle', col, 0.8 * K); fx.burst('poof', [0.9, 0.85, 0.75], 0.4 * K);
      fx.say(f.zh, f.en, 4);
      return true;
    };
    R.use(0, y0 + 0.3 * K, 0, '施展变形术 Transfigure', go, { id, r: 0.6, state: st, tags: ['transfigure'], actions: { hit: () => go() } });
  });
  return st;
}
