// The headmaster's office.
import { flameAt, candle, candles, CANDLE, WARM, corbel } from '../../lib.js';
import { TAU, PI, D2R, clamp, lerp, curve, shift, archPts, offset2, wrap, pol, p3, yawOut, ringMap, coreInfo, annulus, atRing, chordR, finial, pinnacle, ringV, hoop, globe, limb, frameRect, panel, wrapMould, starPts, books, bookStack, scrollG, fxAt, follow, pooled, LEATHERS, tassel } from './util.js';
import { buildDome, buildWalls, dressStair, officeCeil, domeY } from './office_arch.js';
import { DESK, desk, deskDressing, throne, sortingHat, swordCase, pensieve, phoenixPerch, telescope, orrery, clock, bookcase, torchere, clawFoot } from './office_props.js';
import { instrumentBank } from './instruments.js';
import { planGallery, buildGallery } from './mezzanine.js';

const WOOD = 'towers_walnut', GILT = 'towers_gilt', BRASS = 'towers_brass';
const rad = (d) => d * D2R;
const STAIR_AT = 168;

// ------------------------------------------------------------------ dais: the raised rear of the study
// In the stage frame the dais is the part of the room inside a circle centred at (0,-zc).
const DAIS = { h: 0.36, zc: 6.2, R: 7.75, step: 0.42 };
const onDais = (x, z, grow = 0) => Math.hypot(x, z + DAIS.zc) < DAIS.R + grow;

function daisArc(grow, wall) {
  // angular half-extent (about the dais centre, measured from +Z) where the edge meets the wall
  const { zc } = DAIS, r = DAIS.R + grow;
  const zi = (r * r - wall * wall - zc * zc) / (2 * zc); // z of intersection
  return Math.acos(clamp((zi + zc) / r, -1, 1));
}
function buildDais(R, wall) {
  const { h, zc, step } = DAIS;
  for (const [grow, y] of [[step, h / 2], [0, h]]) {
    const r = DAIS.R + grow, n = 22;
    for (let i = 0; i < n; i++) {
      const z1 = r - zc - (i * (wall + r - zc)) / n, z0 = r - zc - ((i + 1) * (wall + r - zc)) / n, zm = (z0 + z1) / 2;
      const hw = Math.min(Math.sqrt(Math.max(0, r * r - (zm + zc) ** 2)), Math.sqrt(Math.max(0, wall * wall - zm * zm)));
      if (hw > 0.2) R.floor(-hw, z0, hw, z1, y, { th: y, occ: false });
    }
  }
  R.geo((g) => {
    const edge = (grow, n = 48, ext = 0) => { const A = daisArc(grow, wall) + ext, r = DAIS.R + grow; return curve(n, (t) => { const a = lerp(-A, A, t); return [Math.sin(a) * r, -zc + Math.cos(a) * r]; }); };
    const shape = (grow) => {
      const e = edge(grow, 48, 0.01), p = e[e.length - 1], q = e[0];
      let b0 = Math.atan2(p[1], p[0]), b1 = Math.atan2(q[1], q[0]); // go round the back (-Z)
      if (b1 > b0) b1 -= TAU;
      const back = curve(32, (t) => pol(lerp(b0, b1, t), wall + 0.05)).slice(1, -1);
      return [...e, ...back];
    };
    // travelling from -X to +X across the front: t=+X, side=+Z (outward)
    const prof = (hh) => [[0, 0], [0, hh - 0.06], [0.03, hh - 0.045], [0.035, hh - 0.02], [0.02, hh], [-0.06, hh]];
    const fill = (poly, y) => { // triangle fan from an interior point
      const c = [0, y, -zc + 1.5];
      for (let i = 0; i < poly.length; i++) { const a = poly[i], b = poly[(i + 1) % poly.length]; g.face(c, [a[0], y, a[1]], [b[0], y, b[1]], null, [0, 1, 0]); }
    };
    g.m('towers_step');
    fill(shape(step), h / 2);
    g.sweep(edge(step, 64, 0.02).map((p) => [p[0], 0, p[1]]), prof(h / 2), { up: [0, 1, 0], center: [-0.2, h / 4] });
    g.sweep(edge(0, 64, 0.02).map((p) => [p[0], h / 2, p[1]]), prof(h / 2), { up: [0, 1, 0], center: [-0.2, h / 4] });
    g.m('towers_floor').c(0.95, 0.9, 0.88); fill(shape(0), h); g.c(1);
    const band = (g0, g1, y) => { const A = edge(g0, 64), B = edge(g1, 64); for (let i = 0; i < 64; i++) g.face([A[i][0], y, A[i][1]], [B[i][0], y, B[i][1]], [B[i + 1][0], y, B[i + 1][1]], [A[i + 1][0], y, A[i + 1][1]], [0, 1, 0]); };
    g.m('towers_inlay'); band(-0.42, -0.2, h + 0.003);
    g.m(GILT).c(0.7); band(-0.45, -0.42, h + 0.004); band(-0.2, -0.18, h + 0.004); g.c(1);
    roundRug(g, 0, h + 0.012, -1.2, 2.25, [0.9, 0.9, 0.9]);
  }, 'dais');
}
export function roundRug(g, x, y, z, r, tint = [1, 1, 1]) {
  g.m('towers_roundrug').c(tint);
  const c = g.vertex(x, y, z, 0, 1, 0, 0, 0), n = 48;
  for (let i = 0; i <= n; i++) { const a = (i / n) * TAU, u = Math.cos(a), v = -Math.sin(a); g.vertex(x + u * r, y, z + v * r, 0, 1, 0, u, v); }
  for (let i = 0; i < n; i++) g.tri(c, c + 1 + i, c + 2 + i);
  g.c(1).m('wool_brown').c(0.5); g.cyl(x, y - 0.012, z, r, r, 0.012, n, 0); g.c(1);
}

// ------------------------------------------------------------------ great armillary chandelier
function greatArmillary(R, x, y, z) {
  const top = domeY(1.5) - 0.75, rr = 1.9;
  const n = 16;
  R.geo((g) => {
    g.m(BRASS);
    g.rod([x, y + rr * 0.75, z], [x, top + 0.1, z], 0.03, 0.03, 6, false);
    for (let k = y + rr + 0.4; k < top - 0.3; k += 0.9) g.lathe([[0.03, -0.12], [0.09, 0], [0.03, 0.12]], { x, y: k, z, seg: 8 });
    // outer candle ring
    hoop(g, x, y - 0.5, z, rr + 0.35, 0.16, 0.05, 56);
    g.m(GILT); g.torus(x, y - 0.41, z, rr + 0.33, 0.03, 56, 4); g.torus(x, y - 0.59, z, rr + 0.33, 0.03, 56, 4);
    g.m(BRASS);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU;
      g.in(x, y, z, a, () => {
        limb(g, [[0, -0.5, rr + 0.33], [0, 0.6, rr + 0.1], [0, rr * 0.75 + 0.3, rr * 0.45], [0, rr * 0.75 + 0.7, 0]], 0.018, 0.018, 5, 5);
        g.m(GILT); g.in(0, -0.6, rr + 0.33, [PI, 0, 0], () => finial(g, 0, 0, 0, 0.35, 0.06)); g.m(BRASS);
      });
      const b = a + TAU / 8;
      g.sag([x + Math.sin(a) * (rr + 0.33), y - 0.6, z + Math.cos(a) * (rr + 0.33)], [x + Math.sin(b) * (rr + 0.33), y - 0.6, z + Math.cos(b) * (rr + 0.33)], 0.3, 0.012, 8, 4);
    }
    g.lathe([[0, rr * 0.75 - 0.1], [0.12, rr * 0.75], [0.08, rr * 0.75 + 0.3], [0.14, rr * 0.75 + 0.7], [0.04, rr * 0.75 + 0.9]], { x, y, z, seg: 10 });
    for (let i = 0; i < n; i++) { const a = ((i + 0.5) / n) * TAU, cx = x + Math.cos(a) * (rr + 0.33), cz = z + Math.sin(a) * (rr + 0.33); g.m(GILT).cyl(cx, y - 0.42, cz, 0.03, 0.07, 0.05, 8); g.m('wax').cyl(cx, y - 0.37, cz, 0.03, 0.028, 0.24, 6); }
    g.m('towers_sun').c(0.8, 0.4, 0.12); g.ball(x, y, z, 0.26, 18); g.c(1);
  }, 'armillary');
  for (let i = 0; i < n; i++) { const a = ((i + 0.5) / n) * TAU; flameAt(R, x + Math.cos(a) * (rr + 0.33), y - 0.13, z + Math.sin(a) * (rr + 0.33), { w: 0.04, h: 0.12 }); }
  R.sprite('halo', x, y, z, 1.3, 1.3, { i: 0.3, color: [1, 0.62, 0.28], always: true });
  R.sprite('halo', x, y - 0.1, z, 3.0, 3.0, { i: 0.05, color: CANDLE });
  const st = R.state('armil', { sp: 1, k: 1 });
  let ph = 0;
  const rings = [[1.75, 0.5, 0.10, 0.16], [1.4, -0.9, -0.16, 0.1], [1.08, 1.2, 0.24, 0.08], [0.78, 0.2, -0.35, 0.06]];
  rings.forEach(([r, tilt, w, bw], i) => R.mover(x, y, z, 0, (g) => {
    g.in(0, 0, 0, [tilt, 0, 0], () => {
      g.m(i % 2 ? GILT : BRASS); hoop(g, 0, 0, 0, r, bw, 0.025, 48);
      if (i === 0) { g.m(GILT); for (let k = 0; k < 36; k++) g.in(0, 0, 0, (k / 36) * TAU, () => g.bx(-0.008, -bw * 0.35, r, 0.008, bw * 0.35, r + 0.012, 'z')); }
      g.m(i % 2 ? 'towers_silver' : GILT); g.ball(r, 0, 0, 0.16 - i * 0.025, 12);
      if (i === 1) { g.in(r, 0, 0, [0.5, 0, 0], () => hoop(g, 0, 0, 0, 0.26, 0.01, 0.08, 20)); }
      g.m('towers_silver'); g.ball(-r * 0.7, 0, r * 0.7, 0.07, 8);
    });
  }, (t, dt) => { if (i === 0) { st.k = follow(st.k, st.sp, dt, 1); ph += dt * st.k; } return { ry: ph * w + i * 1.7 }; }, { key: 'towers_armil' + i, pad: 2.5 }));
  R.light(x, y - 0.8, z, { i: 110, r: 12, color: [1, 0.62, 0.32], flicker: 0.03, size: 0.8, dir: [0, -1, 0], angle: 38, keepR: true });
  R.light(x, y - 1.4, z, { i: 10, r: 11, color: [1, 0.58, 0.3], flicker: 0.04, size: 1.0, keepR: true });
  R.light(x, y + 2.2, z, { i: 12, r: 10, color: [1, 0.68, 0.4], flicker: 0.02, size: 1.0, keepR: true });
  return st;
}

// ------------------------------------------------------------------ reliquary: hat shelf + sword
function hatCabinet(R, maxH) {
  // sideboard carrying an arched niche with the hat's shelf
  const w = 1.4, d = 0.55, b = 0.85, shelfY = 1.42, top = maxH;
  R.solid(0, d / 2, w, d, 1.0, 0);
  R.geo((g, rnd) => {
    g.m(WOOD);
    for (const sx of [-1, 1]) for (const z of [0.1, d - 0.1]) g.in(sx * (w / 2 - 0.1), 0, z, sx * 0.6, () => clawFoot(g, 0.8));
    g.m(WOOD); g.bmm(-w / 2, 0.14, 0, w / 2, b - 0.05, d, 0.015);
    wrapMould(g, w / 2, 0, d, b - 0.08, 'ovolo', 0.05, 0.06); g.bmm(-w / 2 - 0.05, b - 0.03, -0.02, w / 2 + 0.05, b + 0.02, d + 0.05, 0.012);
    for (let i = -1; i <= 1; i++) { const pts = shift(archPts('ogee', 0.34, 0.5, 5, { rise: 0.2 }), i * 0.44, 0.22); g.m('towers_carved'); g.fill(pts, d + 0.004); g.m(GILT).c(0.75); g.archMould(pts, 'archivoltS', 0.03, 0.02, d); g.c(1); }
    // arched back board
    const aw = 0.92, ah = top - b - 0.14;
    const pts = shift(archPts('gothic', aw, ah, 8, { rise: 0.62 }), 0, b);
    const outer = offset2(pts, 0.12);
    g.m(WOOD); g.prism(outer, 0, 0.06, { bevel: 0.015 });
    g.m('velvet_blue').c(0.8); g.fill(pts, 0.064); g.c(1);
    g.m(WOOD); g.archMould(pts, 'archivolt', 0.11, 0.07, 0.06);
    g.m(GILT).c(0.85); g.archMould(pts, 'archivoltS', 0.03, 0.085, 0.06);
    for (let i = 0; i < 14; i++) { const yy = b + 0.15 + rnd() * (ah - 0.55), xx = (rnd() - 0.5) * (aw - 0.2) * (yy > b + ah - 0.7 ? 0.6 : 1); g.fill(starPts(4, 0.008, 0.022 + rnd() * 0.015).map((p) => [p[0] + xx, p[1] + yy]), 0.068); }
    g.c(1);
    // finished reverse
    g.in(0, 0, 0, PI, () => { g.m('towers_carved'); g.fill(offset2(pts, -0.08).map((p) => [p[0], Math.max(p[1], b + 0.12)]), 0.004); g.m(WOOD); g.archMould(offset2(pts, -0.08), 'archivoltS', 0.05, 0.03, 0); g.m('towers_carved'); g.vrect(-0.55, 0.25, 0.55, 0.7, 0.004); g.m(WOOD); frameRect(g, -0.55, 0.25, 0.55, 0.7, 0, 0.04, 0.02); });
    // the shelf on brackets
    g.m(WOOD); g.bmm(-0.46, shelfY - 0.05, 0.06, 0.46, shelfY, 0.6, 0.012);
    g.mould(-0.46, 0.46, shelfY - 0.1, 'ovolo', 0.03, 0.06, 0.57);
    g.in(0, 0, 0.06, 0, () => { for (const s of [-1, 1]) corbel(g, s * 0.3, shelfY - 0.05, 0.06, 0.34, 0.42); });
    g.m('velvet_red').c(0.8); g.soft(0, shelfY + 0.025, 0.34, 0.68, 0.05, 0.48, 0.02, 0.01, 1); g.c(1);
    for (const s of [-1, 1]) tassel(g, s * 0.34, shelfY + 0.03, 0.58, 0.6);
    g.m(GILT); finial(g, 0, top - 0.06, 0.04, 0.3, 0.05);
    g.m(WOOD);
    for (const s of [-1, 1]) { const x = s * (aw / 2 + 0.14); g.blk(x, b, 0.08, 0.12, ah - 0.55, 0.12, 0.015); pinnacle(g, x, b + ah - 0.55, 0.08, 0.75, 0.12); }
    bookStack(R.d, -0.22, b + 0.02, 0.32, 3, 1);
    scrollG(R.d, 0.22, b + 0.02, 0.32, 0.3); scrollG(R.d, 0.25, b + 0.02, 0.4, 0.1);
  }, 'hatcab');
  const st = R.state('hat', { talk: 0, n: 0 });
  const fx = fxAt(R, 0, shelfY + 0.3, 0.27);
  const houses = [['嗯……难，非常难。勇气，我看出来了，还有不错的头脑。', 'Hmm, difficult. Very difficult. Plenty of courage, I see. Not a bad mind either.'], ['格兰芬多！', 'Gryffindor!'], ['拉文克劳！', 'Ravenclaw!'], ['赫奇帕奇！', 'Hufflepuff!'], ['斯莱特林！', 'Slytherin!']];
  const s = Math.min(1.4, (top - shelfY - 0.35) / 0.5);
  R.mover(0, shelfY + 0.05, 0.36, 0, sortingHat, (t, dt) => {
    st.talk = Math.max(0, st.talk - dt * 0.45);
    const k = Math.min(1, st.talk * 3), wob = Math.sin(t * 16) * k;
    return { rz: wob * 0.05 + Math.sin(t * 0.7) * 0.01, ry: Math.sin(t * 5) * 0.15 * k, y: Math.abs(wob) * 0.015, s: [s * (1 + wob * 0.03), s * (1 - wob * 0.04 + 0.01 * Math.sin(t * 1.2)), s] };
  }, { key: 'towers_hat', id: 'hat', useY: 0.25, r: 0.5, prompt: '询问分院帽 Ask the Sorting Hat', use: () => { st.talk = 1; const L = houses[st.n++ % houses.length]; fx.sound('creak', 0.4); fx.sound('magic_chime', 0.4); fx.burst('sparkle', [1, 0.8, 0.4], 0.5); fx.say(L[0], L[1]); } });
  R.light(0.5, shelfY + 0.9, 1.5, { i: 6, r: 4.5, color: [1, 0.75, 0.5], flicker: 0.03 });
  candle(R, -0.6, b + 0.02, 0.36, { light: false });
  R.breakable('jar', 0.55, b + 0.02, 0.4, 0, { tint: [0.3, 0.36, 0.5] });
}

// ------------------------------------------------------------------ reading corner
function readingTable(g) {
  g.m(WOOD);
  g.lathe([[0, 0.7], [0.6, 0.7], [0.63, 0.73], [0.61, 0.76], [0, 0.76]], { seg: 28 });
  g.lathe([[0.1, 0.15], [0.14, 0.25], [0.08, 0.4], [0.1, 0.5], [0.06, 0.62], [0.2, 0.7]], { seg: 10 });
  for (let i = 0; i < 4; i++) g.in(0, 0, 0, (i / 4) * TAU + 0.78, () => { limb(g, [[0, 0.25, 0.05], [0, 0.2, 0.25], [0, 0.1, 0.4]], 0.05, 0.035, 6, 3); g.in(0, 0, 0.42, 0, () => clawFoot(g, 0.7)); g.m(WOOD); });
  g.m(GILT).c(0.8); g.torus(0, 0.73, 0, 0.63, 0.01, 28, 3); g.c(1);
}

function windowSeat(R, w) {
  const len = Math.min(2.2, w.ww - 0.5);
  R.solid(0, 0.3, len, 0.55, 0.45, 0);
  R.seat(-0.5, 0.32, 0, 'bench', { height: 0.5 }); R.seat(0.5, 0.32, 0, 'bench', { height: 0.5 });
  R.geo((g, rnd) => {
    g.m(WOOD); g.bmm(-len / 2, 0, 0.05, len / 2, 0.4, 0.55, 0.015, { skip: 'y' });
    g.bmm(-len / 2 - 0.03, 0.38, 0.05, len / 2 + 0.03, 0.43, 0.59, 0.012);
    for (let i = 0; i < 3; i++) panel(g, (i - 1) * (len / 3), 0.2, 0.55, len / 3 - 0.12, 0.26);
    for (const s of [-1, 1]) { g.in(s * len / 2, 0, 0, -PI / 2, () => g.prism([[0.05, 0], [0.6, 0], [0.62, 0.55], [0.55, 0.66], [0.4, 0.62], [0.15, 0.8], [0.05, 0.85]], -0.03, 0.03, { bevel: 0.01 })); }
    g.m('velvet').c(0.12, 0.16, 0.3); g.soft(0, 0.48, 0.32, len - 0.08, 0.1, 0.48, 0.04, 0.015, 2);
    g.c(0.5, 0.36, 0.14); g.in(-len / 2 + 0.3, 0.68, 0.2, [0.35, 0.3, 0.1], () => g.soft(0, 0, 0, 0.38, 0.36, 0.12, 0.06, 0.03, 2));
    g.c(0.4, 0.1, 0.08); g.in(len / 2 - 0.32, 0.68, 0.2, [0.35, -0.4, -0.1], () => g.soft(0, 0, 0, 0.38, 0.36, 0.12, 0.06, 0.03, 2));
    g.c(1);
  });
}

// ------------------------------------------------------------------ main
export function buildOffice(R) {
  const map = ringMap(R), C = coreInfo(R);
  const coreA = C ? Math.atan2(C.z, C.x) : rad(45);
  const backBay = map.bayAt(coreA + rad(212));
  const B = backBay.a, F = wrap(B + PI), YAW = yawOut(F);
  const cs = Math.cos(YAW), sn = Math.sin(YAW);
  const L = (x, z) => [x * cs + z * sn, -x * sn + z * cs];
  const L3 = (x, y, z) => { const p = L(x, z); return [p[0], y, p[1]]; };
  const toS = (x, z) => [x * cs - z * sn, x * sn + z * cs];
  /** room angle for a stage-relative bearing: 0 = straight ahead of the desk, +deg toward stage +X */
  const bear = (deg) => F - rad(deg);
  const ground = (x, z) => { const s = toS(x, z); return onDais(s[0], s[1]) ? DAIS.h : onDais(s[0], s[1], DAIS.step) ? DAIS.h / 2 : 0; };
  const stage = (fn, y = 0) => R.at(0, y, 0, YAW, fn);
  const nearCore = (x, z, m) => !!C && C.dist(x, z) < C.R + m;

  buildDome(R, C, map);
  buildWalls(R, C, map, (x, z) => ground(x, z) > 0);
  dressStair(R, C);

  stage(() => buildDais(R, R.r));

  // ---- gallery wrapping the room from one flank of the stair to the other
  const ga0 = coreA + rad(27), ga1 = coreA + TAU - rad(27);
  const un = (a) => ga0 + ((((a - ga0) % TAU) + TAU) % TAU);
  // stair climbs from the dais on the +X flank toward the back
  const G = planGallery(R, map, { a0: ga0, a1: ga1, depth: 1.4, ground, arrive: un(bear(STAIR_AT)), dir: -1, y0: DAIS.h });
  buildGallery(R, map, G, { lamps: 6, lampI: 7 });
  const underStair = (a, m = 0.05) => { const k = un(a); return k > G.stair.lo - m && k < G.stair.hi + m; };

  // ---- desk group
  const bank = instrumentBank(R);
  stage(() => {
    R.solid(0, 0, DESK.w, DESK.d, DESK.h, 0, { walk: false, force: true });
    R.geo((g) => desk(g), 'desk');
    deskDressing(R);
    bank.add(9, 0.05, DESK.h + 0.004, 0.36, 0.2, 0.85);
    R.at(0, 0, -1.15, 0, () => { R.geo((g) => throne(g), 'throne'); R.solid(0, -0.05, 0.8, 0.7, 1.6, 0, { walk: false, force: true }); });
    R.seat(0, -1.1, 0, 'chair', { height: 0.54, staff: true, teacher: true });
    torchere(R, -3.4, -3.2, { light: 8, r: 8 });
    torchere(R, 3.2, -3.3, { light: 8, r: 8 });
    R.prop('towers_bookpile', 1.2, 0, -2.8, 0.6);
    R.movable('tome', -1.85, 0.012, -1.3, 0.8, { tint: [0.1, 0.22, 0.12] });
    R.prop('books', -1.9, 0.1, -1.32, 1.3);
  }, DAIS.h);
  const armil = greatArmillary(R, 0, 6.4, 0);
  { const p = L(-0.6, 3.3); R.node(p[0], p[1]); }
  if (C) { const m = C.P(C.mouth, C.R + 1.2, 0); R.reserve(m[0], m[2], 2.6, 2.6, yawOut(C.mouth)); }
  stage(() => { R.reserve(0, 2.6, 2.4, 2.0); R.reserve(0, -5.3, 5, 1.2); });

  // ---- wall furniture
  const wallY = (a) => ground(...pol(a, R.r - 0.6));
  const limit = (a, w) => Math.min(map.ceilOver(a, w / 2, 0.2) - 0.15, G.y - G.th - 0.35) - wallY(a);
  const place = (a, w, h, fn, o = {}) => {
    const r = chordR(R.r - 0.12, w) - (o.off || 0), y = wallY(a);
    map.take(a, w / 2 + (o.pad ?? 0.1), 0, y + h);
    atRing(R, a, r, y, fn);
    return a;
  };
  const seek = (pref, w, h, o = {}) => {
    const range = o.range ?? 1.0;
    for (let k = 0; k < 400; k++) {
      const off = (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.01; if (Math.abs(off) > range) break;
      const a = pref + off, y = wallY(a);
      if (y > 0 && y < DAIS.h) continue;
      if (wallY(a - w / 2 / R.r) !== wallY(a + w / 2 / R.r)) continue;
      if (!map.free(a, w / 2, 0, y + h, { m: o.m ?? 0.15, wm: o.wm ?? 0.3 })) continue;
      if (nearCore(...pol(a, R.r - 0.8), 0.6 + w / 2)) continue;
      if (o.avoid && o.avoid(a)) continue;
      return a;
    }
    return null;
  };

  // the hat's shelf and the sword case flank a low credenza behind the throne, joined by an open carved arch
  stage(() => R.at(0, 0, -4.1, 0, () => {
    R.at(-2.05, 0, -0.15, 0.25, () => hatCabinet(R, 2.75));
    R.at(1.9, 0, -0.12, -0.25, () => swordCase(R, { top: 2.2 }));
    R.solid(0, 0, 2.3, 0.8, 1.05, 0);
    R.geo((g) => {
      for (const f of [0, PI]) g.in(0, 0, 0, f, () => bookcase(g, 2.1, 0.9, { fine: true, base: 0.1, d: 0.36 }));
      g.m(WOOD); g.bmm(-1.2, 1.04, -0.48, 1.2, 1.09, 0.48, 0.015);
      // open arch spanning between the two cases
      const aw = 2.3, y0 = 1.09, ah = 2.25;
      const pts = shift(archPts('gothic', aw, ah, 10, { rise: 1.0 }), 0, y0);
      for (const s of [-1, 1]) { const x = s * (aw / 2 + 0.06); g.m(WOOD); g.blk(x, 0, 0, 0.16, y0, 0.3, 0.015); g.lathe([[0.07, 0], [0.07, 0.06], [0.045, 0.1], [0.055, 0.14], [0.04, 0.2], [0.036, ah - 1.2], [0.05, ah - 1.15], [0.04, ah - 1.1], [0.075, ah - 1.0], [0.075, ah - 0.97]], { x, y: y0, seg: 10 }); g.m(GILT); g.torus(x, y0 + ah - 1.15, 0, 0.052, 0.012, 12, 4); g.torus(x, y0 + 0.14, 0, 0.056, 0.012, 12, 4); }
      g.m(WOOD);
      const head = pts.filter((p) => p[1] > y0 + 0.1);
      g.archMould(head, 'archivolt', 0.16, 0.1, 0);
      g.in(0, 0, 0, PI, () => g.archMould(head, 'archivolt', 0.16, 0.1, 0));
      g.m(GILT).c(0.85); g.archMould(head, 'archivoltS', 0.035, 0.12, 0); g.in(0, 0, 0, PI, () => g.archMould(head, 'archivoltS', 0.035, 0.12, 0));
      // pendant sunburst in the apex
      const cy = y0 + ah - 0.38;
      g.rod([0, cy + 0.1, 0], [0, y0 + ah + 0.05, 0], 0.012, 0.012, 5);
      g.prism(starPts(12, 0.11, 0.24).map((p) => [p[0], p[1] + cy]), -0.015, 0.015);
      ringV(g, 0, cy, 0, 0.27, 0.012, 28, 4);
      g.ball(0, cy, 0, 0.08, 12, 1, 1, 0.6);
      finial(g, 0, y0 + ah + 0.12, 0, 0.35, 0.06);
      g.c(1);
    }, 'screen');
    bank.add(7, -0.62, 1.09, 0.05, 0.3, 1.3);
    bank.add(0, 0.62, 1.09, 0.05, -0.2, 1.3);
    bank.add(5, 0, 1.09, -0.1, 0, 1.1);
    R.breakable('flask', 0.3, 1.09, 0.25, 0, { tint: [0.3, 0.45, 0.6] });
    R.movable('book', -0.25, 1.09, 0.25, 0.5, { tint: [0.4, 0.1, 0.08] });
  }), DAIS.h);

  // pensieve
  { const blocked = (q) => underStair(q) || G.cols.some((c) => Math.abs(wrap(c.a - q)) * 7.7 < 1.6);
    const a = seek(bear(-150), 2.4, 2.0, { range: 0.7, wm: 0.1, avoid: blocked }) ?? seek(bear(-100), 2.4, 2.2, { range: 3, avoid: blocked }) ?? seek(bear(-150), 2.4, 2.0, { range: 3, avoid: underStair });
    if (a !== null) { const lim = limit(a, 1.8); place(a, 2.4, 2.0, () => pensieve(R, { top: clamp(lim - 0.35, 1.85, 2.3), crest: lim > 2.3 ? 0.3 : 0.12 })); } }
  // clock in the tallest gap
  { let a = seek(bear(-95), 0.9, 3.3, { range: 3.2, m: 0.2, avoid: (q) => underStair(q, 0.1) });
    if (a !== null) place(a, 0.9, 3.3, () => clock(R, 2.9));
    else { a = seek(bear(-95), 0.9, 2.3, { range: 3.2 }); if (a !== null) place(a, 0.9, 2.3, () => clock(R, 2.2)); } }

  // bookcases around the walls
  let nLow = 0;
  for (const b of map.bays) {
    if (C && Math.abs(wrap(b.a - coreA)) < 0.5) continue;
    // tall cases in gaps clear up to the gallery
    for (const [p, q] of map.spans(b.a0 + 0.05, b.a1 - 0.05, 0, G.y - 0.3, { m: 0.3, min: 1.15 })) {
      const a = (p + q) / 2, w = Math.min(2.4, (q - p) * (R.r - 0.3) - 0.1), yy = wallY(a);
      if (wallY(p) !== wallY(q) || (yy > 0 && yy < DAIS.h)) continue;
      const h = Math.min(3.3, G.y - G.th - 0.75 - yy);
      place(a, w, h + 0.3, () => { R.solid(0, 0.22, w, 0.45, h, 0); R.geo((g) => bookcase(g, w, h, { fine: true, crest: true }), 'cases'); });
    }
    for (const [p, q] of map.spans(b.a0 + 0.05, b.a1 - 0.05, 0, 1.0, { m: 0.2, min: 1.0 })) {
      const len = (q - p) * (R.r - 0.3), n = Math.max(1, Math.round(len / 1.9));
      for (let i = 0; i < n; i++) {
        const a = lerp(p, q, (i + 0.5) / n), w = Math.min(2.2, len / n - 0.14), yy = wallY(a);
        if (w < 0.85 || (yy > 0 && yy < DAIS.h) || wallY(a - w / 18) !== wallY(a + w / 18)) continue;
        const k = nLow++, lim = limit(a, w);
        const low = k % 3 === 1;
        const h = low ? 0.95 : Math.min(1.7, lim - 0.55);
        place(a, w, h + 0.2, () => {
          R.solid(0, 0.22, w, 0.45, h + 0.15, 0);
          R.geo((g) => bookcase(g, w, h, { fine: true, base: h > 1.2 ? 0.45 : 0.1 }), 'cases');
          const top = h + 0.15;
          if (low) {
            bank.add(k + 2, -w * 0.22, top, 0.22, 0, 1.15);
            candles(R, w * 0.27, top, 0.22, { light: k % 2 ? 3.5 : false, r: 5.5 });
            if (k % 2) R.movable('book', w * 0.05, top, 0.24, 0.4, { tint: LEATHERS[k % 8] }); else R.breakable('jar', w * 0.06, top, 0.22, 0, { tint: [0.5, 0.35, 0.2] });
          } else if (lim - top > 0.45) {
            if (k % 3 === 0) R.prop('bust', 0, top, 0.2, 0, { s: 0.6 }); else R.breakable('vase', w * 0.25, top, 0.2, 0, { s: 0.65, tint: [0.7, 0.62, 0.5] });
          }
        }, { pad: 0.02 });
      }
    }
  }

  // ---- windows
  const wins = map.wins.filter((w) => !nearCore(...pol(w.a, R.r - 1), 1.6));
  const winNear = (a, f = () => true) => wins.filter(f).sort((p, q) => Math.abs(wrap(p.a - a)) - Math.abs(wrap(q.a - a)))[0];
  const wScope = winNear(bear(-52), (w) => !underStair(w.a, 0.1));
  if (wScope) {
    const p = pol(wScope.a, R.r - 2.3), y = ground(...p);
    R.at(p[0], y, p[1], yawOut(wScope.a) + 0.3, () => telescope(R));
  }
  let seats = 0;
  for (const w of wins) {
    if (w === wScope || seats >= 3) continue;
    const y = wallY(w.a); if (wallY(w.a - 0.13) !== wallY(w.a + 0.13) || (y > 0 && y < DAIS.h)) continue;
    if (Math.abs(wrap(w.a - bear(60))) < 0.2) continue;
    atRing(R, w.a, w.chord - 0.02, y, () => { windowSeat(R, w); if (seats === 1) R.movable('book', 0.1, 0.54, 0.35, 0.7, { tint: [0.45, 0.08, 0.06] }); });
    seats++;
  }

  // ---- floor groups, hand placed in the stage frame
  const ok = (x, z, r, gap = 0.4) => {
    const p = L(x, z);
    if (Math.hypot(x, z) > R.r - r - 0.5 || nearCore(p[0], p[1], r + 0.7)) return false;
    if (onDais(x, z, -r - 0.1) !== onDais(x, z, DAIS.step + r + 0.1)) return false;
    return R.fits(p[0], p[1], r * 1.8, r * 1.8, 0, { gap });
  };
  const spot = (x, z, r, gap) => { for (let k = 0; k < 80; k++) { const a = k * 2.4, d = k ? 0.25 + k * 0.04 : 0, px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d; if (ok(px, pz, r, gap)) return [px, pz]; } return null; };
  const group = (x, z, r, yaw, fn, gap) => { const s = spot(x, z, r, gap); if (!s) return null; const p = L(...s); R.at(p[0], ground(...p), p[1], YAW + (typeof yaw === 'function' ? yaw(s[0], s[1]) : yaw), fn); return s; };
  const faceTo = (tx, tz) => (x, z) => Math.atan2(tx - x, tz - z);

  // perch near the way in
  group(3.5, -1.2, 0.5, faceTo(-3, -0.6), () => phoenixPerch(R));
  // orrery on the open floor
  group(-4.9, 0.9, 1.0, 0.4, () => { orrery(R); R.geo((g) => { g.m('towers_inlay'); annulus(g, 0.95, 1.3, 0.006, { n: 40 }); g.m(GILT).c(0.75); annulus(g, 1.3, 1.34, 0.007, { n: 40 }); annulus(g, 0.92, 0.95, 0.007, { n: 40 }); for (let i = 0; i < 16; i++) g.in(0, 0.008, 0, (i / 16) * TAU, () => g.face([-0.05, 0, 1.0], [0.05, 0, 1.0], [0, 0, i % 2 ? 1.17 : 1.27], null, [0, 1, 0])); g.c(1); }); });

  // reading corner on the dais
  group(-4.9, -2.6, 1.15, faceTo(0, 0), () => {
    R.geo((g) => { roundRug(g, 0, 0.012, 0, 1.9, [0.8, 0.85, 0.8]); readingTable(g); const d = R.d; d.m('chart').c(0.9); d.in(0.1, 0.765, 0.05, 0.4, () => d.fit([-0.3, 0, 0.25], [0.3, 0, 0.25], [0.3, 0, -0.25], [-0.3, 0, -0.25], [0, 1, 0])); d.c(1); scrollG(d, -0.3, 0.76, 0.25, 1.0); bookStack(d, 0.3, 0.76, -0.3, 3); }, 'rtable');
    R.post(0, 0, 0.6, 0.76);
    candles(R, -0.25, 0.76, -0.25, { light: 6, r: 7 });
    R.prop('teapot', 0.25, 0.765, 0.3, 1, { tint: [0.8, 0.75, 0.7] });
    R.breakable('flask', -0.05, 0.765, 0.42, 0, { tint: [0.6, 0.3, 0.15] });
    for (const s of [-1, 1]) R.prop('armchair', s * 1.2, 0, -0.4, -s * 1.2, { tint: s < 0 ? [0.24, 0.05, 0.045] : [0.2, 0.11, 0.05] });
    R.occupy(0, -0.2, 3, 2);
  }, 0.1);

  // instrument tables in loose constellations
  const groups = [
    [4.7, -2.4, 1, [0, 3, 5]], [3.9, -3.9, 2, [1]], [5.2, -1.0, 0, [2]],
    [-2.9, -1.3, 0, [8]], [-3.6, 2.9, 0, [4]],
    [-2.4, 6.4, 1, [8, 4, 6]], [-1.0, 7.0, 2, [2]], [-3.7, 6.5, 0, [7]],
    [-6.8, 2.6, 0, [4]], [-1.2, -7.0, 1, [3, 7, 9]], [0.6, -7.2, 0, [5]], [-6.6, -0.6, 2, [3]], [6.9, 0.4, 2, [1]], [5.9, 1.6, 0, [3]],
  ];
  let gi = 0;
  for (const [x, z, k, list] of groups) {
    const s = spot(x, z, k === 1 ? 0.7 : 0.4, 0.35); if (!s) continue;
    const p = L(...s), y = ground(...p), yaw = R.face(p[0], p[1], 0, 0) + ((gi * 0.7) % 0.8) - 0.4;
    bank.table(k, p[0], p[1], yaw, list, y);
    if (gi === 0) bank.use(p[0], y + 1.2, p[1]);
    if (k === 1 || gi === 3) R.light(p[0] * 0.93, y + 2.4, p[1] * 0.93, { i: 5, r: 4.5, color: [1, 0.74, 0.48], flicker: 0.05 });
    if (gi % 3 === 2) { const q = spot(s[0] + 0.8, s[1] + 0.3, 0.3, 0.05); if (q && Math.hypot(q[0] - s[0], q[1] - s[1]) < 1.6) { const w = L(...q); R.prop('towers_bookpile', w[0], ground(...w), w[1], gi, { s: 0.8 }); } }
    gi++;
  }

  // ---- life on the gallery
  G.cases.forEach((c, i) => {
    if (i % 3 !== 0) return;
    atRing(R, c.a + (c.w / 2 + 0.45) / R.r, R.r - 0.45, G.y, () => { if (map.free(c.a + (c.w / 2 + 0.45) / R.r, 0.3, G.y, G.y + 1.2, { m: 0.1, ignoreWins: true })) R.prop(i % 2 ? 'globe' : 'towers_bookpile', 0, 0, 0, i, { s: 0.9 }); });
  });
  for (let i = 0; i < 3; i++) { const p = pol(lerp(ga0, ga1, 0.2 + i * 0.3), G.r0 + 0.3); R.light(p[0], G.y + 2.0, p[1], { i: 7, r: 7, color: WARM, flicker: 0.04 }); }

  // ---- daylight and moonlight
  map.wins.forEach((w, i) => {
    const p = pol(w.a, R.r - 2.0);
    if (i % 2 === 0) R.light(p[0], 3.6, p[1], { mode: 'day', i: 22, r: 11, size: 1.5, flicker: 0 });
    if (i % 2 === 1) R.geo(() => { const c = p3(w.a, R.r - 0.3, 5.6), t = [-Math.sin(w.a) * 1.0, 0, Math.cos(w.a) * 1.0]; R.fx.shaft(c, t, [0, 1.4, 0], [-Math.cos(w.a) * 5.5, -5.2, -Math.sin(w.a) * 5.5], { kind: 'beam', color: [0.45, 0.6, 1.0], a: 0.45, layers: 4, spread: 1.5, minK: 1 }); });
    if (i % 2 === 1) { const q = pol(w.a, R.r - 0.6); R.light(q[0], 3.6, q[1], { mode: 'night', i: 24, r: 10, keepR: true, color: [0.4, 0.55, 1.0], size: 1.2, flicker: 0, dir: [-Math.cos(w.a), -0.7, -Math.sin(w.a)], angle: 50 }); }
  });

  { const p = L(1.6, 0.9), fx = fxAt(R, 0, 6.4, 0); R.use(p[0], 1.3, p[1], '转动天球仪 Turn the great armillary', () => { armil.sp = armil.sp > 2 ? 1 : 7; fx.sound('magic_chime', 0.6); fx.burst('sparkle', [1, 0.8, 0.4], 2); }, { id: 'armil', r: 0.5 }); }
  R.geo(() => { if (C) { const m = C.P(C.mouth, C.R + 1.6, 0); R.fx.stain(m[0], 0.01, m[2], 1.4, 0.25); } });

  { const p = L(-1.5, 3.6); R.spawn(p[0], p[1], R.face(p[0], p[1], 0, 0)); }
  R.view(L3(-0.9, 2.35, 5.0), L3(0.2, 2.75, -2), 78);
  R.view(L3(-4.6, 2.6, -0.9), L3(3.0, 3.2, 4.5), 74);
  R.view(L3(1.6, 2.0, 3.0), L3(-0.3, 1.6, -1.2), 62);
  { const p = pol(un(bear(-120)), G.r0 + 0.45); R.view([p[0], G.y + 1.6, p[1]], L3(1, 1.5, 0), 74); }
}

export const officeDef = pooled({
  style: { wall: 'towers_stone', trim: 'towers_trim', floor: 'towers_floor', ceiling: 'custom', forceCeil: true, wallTop: 11.4, ceilAt: officeCeil, cornice: false, plinth: false, dado: null, tint: [1, 1, 1], arch: 'gothic' },
  look: { min: 0.75, bounce: [0.05, 0.032, 0.02], day: 0.3, base: [0.006, 0.008, 0.014], haze: 0.008, topFall: 0.55, grime: 0.45 },
  reroute: true, fixtures: false,
  build: buildOffice,
}, 0.55, 2.0, 0.15);
