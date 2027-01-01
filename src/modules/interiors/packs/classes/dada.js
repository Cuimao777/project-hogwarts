// Defence Against the Dark Arts: a long vaulted hall with a dragon skeleton slung over the duelling aisle.
import { flameAt, corbel } from '../../lib.js';
import * as C from './common.js';
import * as A from './arch.js';
import * as K from './dark.js';
import { dragonRig, dragonBody, dragonSkull, dragonJaw, JAW_HINGE } from './dragon.js';
import { DDESK } from './props.js';
const { PI, HP, TAU, lerp, clamp, curve, smooth, v3, m4, rng, opening, shift, archPts, stampAt, fz, fy, fyn, ell, limb, ringV, discV, cylV, hoop, annulus, stroke, circ, starPts, glyph, scribble, turned, finial, pinnacle, bracket, sidePrism, frameRect, wrap, gear, chain, hang, panelling, gothicPanel, field, gradPanel, glowDisc, mul, jit, ease, cue, follow, spriteOn, spriteI, railCol, IRON, BRASS, GILT, BONE, DOAK, DOAK2, AMBER, CANDLE, MOON, DSPINES, BRINES, HOUSE } = C;

const X0 = -16, X1 = 15.82, Z0 = -4.8, Z1 = 5.2, CZ = 0.2;
const STONE = 'classes_dstone', TRIM = 'classes_dtrim';
// bays centred on the three windows (and a fourth, blind bay over the dais)
const V = A.vaultRun([X0, -8.86, -1.0, 6.86, X1], Z0, Z1, 6.3, 4.1, 0.7);

const DH = 0.54, DX = 8.5;           // dais
const GY = 3.7, GX = 13.7, GZ = 1.0, RX = 10.6, RZ = 3.75; // L-shaped gallery
const ST = { x: 15.1, w: 1.3, z0: -3.45, z1: GZ };          // iron stair climbing across the east wall

export const dadaDef = C.pooled({
  style: { wall: STONE, trim: TRIM, floor: 'classes_dfloor', ceil: 'classes_dvault', ceiling: 'custom', wallTop: 10.4, ceilAt: V.at, dado: null, tint: [1, 1, 1], cornice: false, plinth: false, shafts: false, arch: 'gothic', glassTint: [0.78, 0.84, 0.95] },
  look: { min: 0.75, bounce: [0.014, 0.011, 0.01], day: 0.16, base: [0.003, 0.0045, 0.008], fill: [0.002, 0.003, 0.006], haze: 0.006, topFall: 0.4, grime: 0.9 },
  reroute: true, fixtures: false, build,
}, 0.68, 1.45, 0.1);

// ------------------------------------------------------------------ shell dressing
function structure(R) {
  R.geo((g, r) => {
    A.buildVault(g, V, { web: 'classes_dvault', rib: TRIM, boss: TRIM, rw: 0.3, lierne: true, tint: [0.9, 0.9, 0.92] });
    for (let i = 1; i < 4; i++) {
      const x = V.xs[i];
      A.gSide(g, R, 'N', x, () => A.respond(g, 0, 0, V.ys, { mat: TRIM, r: 0.17 }));
      A.gSide(g, R, 'S', x, () => A.respond(g, 0, 0, V.ys, { mat: TRIM, r: 0.17, corbel: i === 1 }));
    }
    g.m(TRIM);
    for (const [x, z] of [[X0, Z0], [X1, Z0], [X0, Z1], [X1, Z1]]) g.lathe([[0.5, 0], [0.5, 0.5], [0.38, 0.65], [0.36, V.ys - 0.5], [0.55, V.ys - 0.1], [0.55, V.ys + 0.5]], { x, z, seg: 12 });
    // heavier transverse arches
    for (let i = 1; i < 4; i++) g.rib(curve(20, (t) => { const v = t * 2 - 1; return [V.xs[i], V.ys + V.rise * 0.94 * V.f(v * 0.995) - 0.12, CZ + v * 5 * 0.97]; }), 0.42, 0.4);
    for (const w of R.windows) {
      A.windowDress(R, g, w, { mat: TRIM });
      g.in(w.x, 0, w.z, w.yaw, () => {
        C.drapes(g, w.w / 2 + 0.3, 7.6, { w: 0.6, mat: 'classes_drape', z: 0.3, tie: 0.32, drop: 0.6, bot: 0.05 });
      });
    }
    for (const d of R.doors) A.doorDress(R, g, d, { mat: TRIM, hood: true });
    A.wainscotAll(R, g, 1.5, { mat: DOAK, gothic: true, pitch: 0.5, pad: 0.75, sides: ['S', 'N', 'W'] });
    A.course(R, g, 4.75, { mat: TRIM, sides: ['S', 'W'], d: 0.12, h: 0.18, skip: { S: [[-10, -6.2]] } });
    // blind lancets high on the south wall, answering the windows opposite
    [-12.5, -4.93, 2.93].forEach((cx, i) => A.gSide(g, R, 'S', cx, () => {
      for (let k = -1; k <= 1; k++) {
        const h = k ? 2.3 : 3.1, w = 1.0, pts = shift(opening('lancet', w, h, 6, 1.0), k * 1.5, 5.4);
        g.m(TRIM); g.archMould(pts, 'archivolt', 0.16, 0.12, 0);
        g.m('classes_dcarve').c(0.6); g.fill(pts, 0.02); g.c(1);
        g.m(TRIM); g.bb(k * 1.5, 5.4 + (h - 0.9) / 2, 0.05, 0.07, h - 0.9, 0.08, 0.01); ringV(g, k * 1.5, 5.4 + h - 0.75, 0.06, 0.2, 0.035, 12, 4);
      }
      g.m(TRIM); g.bmm(-2.3, 5.25, 0, 2.3, 5.4, 0.25, 0.02);
      for (const s of [-2, 0, 2]) corbel(g, s, 5.25, 0.25, 0.3, 0.2);
      if (i === 1 || i === 2) A.banner(g, 0, 5.0, 0.28, 1.3, 3.0, i === 1 ? [0.05, 0.09, 0.07] : [0.16, 0.03, 0.03], [0.42, 0.3, 0.12], i === 1 ? 3 : 1);
    }));
  });
  for (let i = 1; i < 4; i++) { R.solid(V.xs[i], Z1 - 0.2, 0.8, 0.4, 3, 0, { shadow: false }); if (i > 1) R.solid(V.xs[i], Z0 + 0.2, 0.8, 0.4, 3, 0, { shadow: false }); }
}

// ------------------------------------------------------------------ duelling strip
function duellingStrip(R) {
  const a = -10.6, b = 6.8, hw = 1.35, mid = (a + b) / 2, E0 = (b - a) / 2 - 1.1;
  R.geo((g, r) => {
    g.m('classes_dstrip'); fy(g, a, CZ - hw, b, CZ + hw, 0.006);
    g.m(TRIM).c(0.75);
    for (const s of [-1, 1]) fy(g, a - 0.15, CZ + s * hw - (s > 0 ? 0 : 0.15), b + 0.15, CZ + s * hw + (s > 0 ? 0.15 : 0), 0.008);
    fy(g, a - 0.15, CZ - hw, a, CZ + hw, 0.008); fy(g, b, CZ - hw, b + 0.15, CZ + hw, 0.008);
    g.c(1);
    g.in(0, 0.011, CZ, [-HP, 0, 0], () => {
      // local y = -z
      g.m(BRASS).c(0.8);
      for (const s of [-1, 1]) stroke(g, [[a + 0.15, s * (hw - 0.15)], [b - 0.15, s * (hw - 0.15)]], 0.03, 0);
      for (const e of [a + 0.15, b - 0.15]) stroke(g, [[e, -hw + 0.15], [e, hw - 0.15]], 0.03, 0);
      // centre sigil
      stroke(g, circ(mid, 0, 1.1, 48), 0.04, 0); stroke(g, circ(mid, 0, 0.82, 40), 0.025, 0);
      const P = []; for (let i = 0; i <= 8; i++) { const t = (i * 3 * TAU) / 8; P.push([mid + Math.cos(t) * 0.82, Math.sin(t) * 0.82]); } stroke(g, P, 0.025, 0);
      for (let i = 0; i < 16; i++) { const t = (i / 16) * TAU; g.in(mid + Math.cos(t) * 0.96, Math.sin(t) * 0.96, 0, [0, 0, t - HP], () => glyph(g, 0, 0, 0.08, 0, i, 0.016)); }
      // duellists' marks and pace ticks
      for (const s of [-1, 1]) {
        const e = mid + s * E0;
        stroke(g, circ(e, 0, 0.7, 32), 0.035, 0); g.fill(starPts(4, 0.15, 0.6, 0, e, 0), 0);
        stroke(g, [[mid + s * 1.15, 0], [e - s * 0.75, 0]], 0.02, 0);
        for (let k = 1; k < 8; k++) { const x = mid + s * (1.2 + k * 0.85); if (Math.abs(x - mid) > E0 - 1.0) break; const l = k % 2 ? 0.18 : 0.35; stroke(g, [[x, -l], [x, l]], 0.025, 0);
          if (k % 2 === 0) { stroke(g, circ(x, 0, 0.5, 24), 0.02, 0); for (const e of [-1, 1]) glyph(g, x, e * 0.85, 0.14, 0, k + (s > 0 ? 20 : 40) + e, 0.025); } }
      }
      g.c(1);
    });
    for (let i = 0; i < 6; i++) R.fx.stain(lerp(a, b, r()), 0.008, CZ + jit(r, 1.0), 0.5 + r() * 0.5, 0.25);
    for (let i = 0; i < 10; i++) R.fx.stain(lerp(X0 + 1, DX, r()), 0, lerp(Z0 + 0.5, Z1 - 0.5, r()), 1.0 + r() * 1.5, 0.22);
  });
}

// ------------------------------------------------------------------ desks
const ROWS = 8, PITCH = 1.72, ROW0 = -6.15, OFF = 2.95;
function desks(R) {
  const r = R.sub('desks');
  let n = 0;
  for (let i = 0; i < ROWS; i++) for (const s of [-1, 1]) {
    // one pair at the back on the door side is left out to widen the entrance
    const x = ROW0 + i * PITCH + jit(r, 0.04), z = CZ + s * (OFF + jit(r, 0.04));
    if (i === 0 && s < 0) continue;
    R.at(x, 0, z, HP + jit(r, 0.025), () => {
      R.prop('cl_ddesk', 0, 0, 0, 0);
      const y = DDESK.h;
      for (const e of [-1, 1]) {
        const px = e * 0.47, cz = -0.68 - r() * 0.12;
        R.prop('cl_dchair', px + jit(r, 0.05), 0, cz, jit(r, 0.18), { seat: false });
        R.seat(px, cz, 0, 'chair', { height: 0.46 });
        if (!R.dry) R.fx.blob(px, 0, cz, 0.36, 0.4);
        const k = r();
        if (k < 0.3) R.prop(r() < 0.5 ? 'cl_openbook' : 'cl_openbook2', px, y, -0.06, PI + jit(r, 0.25), { s: 0.95 });
        else if (k < 0.62) { R.prop('cl_parch', px - 0.05, y, -0.08, PI + jit(r, 0.3)); R.prop('cl_quill', px + 0.24, y, 0.12, r() * 6); }
        else if (k < 0.8) { R.movable(r() < 0.5 ? 'cl_tome' : 'book', px, y, -0.05, HP + jit(r, 0.5), { tint: r.pick(DSPINES), s: 0.9 }); }
        else if (k < 0.9) R.prop('cl_scrolls', px, y, 0, jit(r, 0.6));
        else R.prop('papers', px, y, -0.05, r() * 6);
        if (r() < 0.55) R.prop('cl_wand', px + 0.3, y, -0.12, jit(r, 0.8));
        if (r() < 0.3) R.prop('cl_dstack0', px - 0.25, y, 0.14, r() * 6, { s: 0.75 });
        if (r() < 0.28) R.prop('cl_satchel', px + e * 0.05 + 0.36 * (e), 0, cz - 0.05, HP + jit(r, 0.5), { tint: r.pick([[0.25, 0.14, 0.07], [0.12, 0.09, 0.07], [0.3, 0.2, 0.1]]) });
        n++;
      }
      const c = (i * 2 + (s > 0 ? 1 : 0)) % 5;
      if (c === 0 || c === 3) A.candleGroup(R, 0, y, 0.17, { n: 3, s: 0.75, light: c === 0 && (i === 2 || i === 5 || i === 6) ? 3.5 : 0, r: 5 });
      else if (c === 1) R.prop('cl_skull', 0, y, 0.16, PI + jit(r, 0.6));
      else if (c === 2) R.breakable('cl_sjar', 0, y, 0.15, r() * 6, { s: 0.7, tint: r.pick(BRINES) });
      else R.prop('cl_sneak', 0, y, 0.16, 0, { s: 0.9 });
      if (!R.dry && r() < 0.5) R.fx.stain(jit(r, 0.6), y - 0.006, jit(r, 0.1), 0.18, 0.6);
    });
  }
  return n;
}

// ------------------------------------------------------------------ dais, iron stair, gallery
function ironRail(g, a, b, o = {}) {
  const L = Math.hypot(b[0] - a[0], b[2] - a[2]); if (L < 0.1) return;
  const h = o.h || 1.0, P = (t, dy) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t) + dy, lerp(a[2], b[2], t)];
  g.m(DOAK2); g.sweep([P(0, h), P(1, h)], C.scaleProf('rail', 0.08, 0.06, 0, -0.02), { closed: true, caps: true });
  g.m(IRON);
  const sq = [[-0.015, -0.015], [0.015, -0.015], [0.015, 0.015], [-0.015, 0.015]];
  g.sweep([P(0, 0.1), P(1, 0.1)], sq, { closed: true }); g.sweep([P(0, h - 0.2), P(1, h - 0.2)], sq, { closed: true });
  const n = Math.max(1, Math.round(L / 0.3)), yaw = Math.atan2(-(b[2] - a[2]), b[0] - a[0]);
  const panel = C.tmpl('irailp', (q) => {
    q.m(IRON);
    q.bx(-0.012, 0, -0.012, 0.012, 0.98, 0.012, 'yY');
    // gothic lancet infill and a ring
    const pts = shift(archPts('lancet', 0.26, 0.66, 4, { rise: 0.24 }), 0.15, 0.12);
    q.tube(pts.map(([x, y]) => [x, y, 0]), 0.009, { seg: 3 });
    ringV(q, 0.15, 0.89, 0, 0.065, 0.009, 10, 3);
    ringV(q, 0.15, 0.42, 0, 0.07, 0.008, 10, 3);
    q.bx(0.143, 0.12, -0.007, 0.157, 0.35, 0.007, 'yY');
  });
  for (let i = 0; i < n; i++) { const p = P(i / n, 0), q = P((i + 1) / n, 0); C.put(g, panel, p[0], (p[1] + q[1]) / 2, p[2], yaw, [L / n / 0.3, h, 1]); }
  const e = P(1, 0); g.bx(e[0] - 0.012, e[1], e[2] - 0.012, e[0] + 0.012, e[1] + h, e[2] + 0.012, 'yY');
}
function newel(g, x, y, z, h = 1.15, lamp = false) {
  g.m(IRON);
  g.lathe([[0.09, 0], [0.09, 0.12], [0.06, 0.18], [0.05, 0.5], [0.07, 0.55], [0.045, 0.6], [0.04, h - 0.1], [0.07, h - 0.05], [0.07, h], [0.03, h + 0.03]], { x, y, z, seg: 8 });
  if (!lamp) { g.m(BRASS); g.ball(x, y + h + 0.09, z, 0.07, 10); }
  else { g.cyl(x, y + h, z, 0.025, 0.02, 0.5, 6); }
}
function ironColumn(g, x, z, y0, y1) {
  g.m(IRON); const h = y1 - y0;
  g.lathe([[0.16, 0], [0.16, 0.15], [0.1, 0.25], [0.11, 0.32], [0.07, 0.4], [0.06, h - 0.5], [0.09, h - 0.45], [0.07, h - 0.4], [0.16, h - 0.1], [0.18, h - 0.08], [0.18, h]], { x, y: y0, z, seg: 10 });
}

function daisAndGallery(R) {
  const sx0 = ST.x - ST.w / 2, sx1 = ST.x + ST.w / 2;
  A.platform(R, DX, Z0, X1, Z1, DH, { side: DOAK, top: 'classes_dboards', nose: DOAK2, faces: 'x', gothic: true,
    steps: [{ a: [DX - 1.05, 0, CZ], b: [DX + 0.02, DH, CZ], w: 4.0, n: 3 }] });
  // L-shaped gallery: main deck over the north-east corner and a return along the north wall
  const decks = [[GX, GZ, X1, Z1], [RX, RZ, GX, Z1]];
  for (const [a, b, c, d] of decks) R.floor(a, b, c, d, GY, { th: 0.25 });
  R.ramp([ST.x, DH, ST.z0], [ST.x, GY, ST.z1 + 0.02], ST.w);
  const yAt = (z) => lerp(DH, GY, clamp((z - ST.z0) / (ST.z1 - ST.z0), 0, 1));
  const nseg = 8;
  for (let i = 0; i < nseg; i++) {
    const za = lerp(ST.z0, ST.z1, i / nseg), zb = lerp(ST.z0, ST.z1, (i + 1) / nseg);
    R.solid(sx0 - 0.05, (za + zb) / 2, 0.08, zb - za, yAt(zb) - DH + 1.1, 0, { y: DH, walk: false, shadow: false });
    if (i > 1) R.solid(ST.x, (za + zb) / 2, ST.w, zb - za, Math.max(0.2, yAt(za) - DH - 0.4), 0, { y: DH, walk: false, shadow: false });
  }
  const rails = [[[sx0, GY, GZ + 0.05], [GX + 0.05, GY, GZ + 0.05]], [[GX + 0.05, GY, GZ + 0.05], [GX + 0.05, GY, RZ + 0.05]], [[GX + 0.05, GY, RZ + 0.05], [RX + 0.05, GY, RZ + 0.05]], [[RX + 0.05, GY, RZ + 0.05], [RX + 0.05, GY, Z1 - 0.05]]];
  for (const [a, b] of rails) railCol(R, a, b, 1.2);
  const cols = [[sx0 - 0.05, GZ + 0.1], [GX + 0.1, GZ + 0.1], [GX + 0.1, RZ + 0.1], [(GX + RX) / 2, RZ + 0.1], [RX + 0.1, RZ + 0.1]];
  for (const [x, z] of cols) R.post(x, z, 0.14, GY - DH, { y: DH, walk: false });

  R.geo((g) => {
    for (const [a, b, c, d] of decks) {
      g.m('classes_dboards'); fy(g, a, b, c, d, GY); g.m(DOAK); fyn(g, a, b, c, d, GY - 0.2);
      for (let z = b + 0.4; z < d; z += 0.7) g.bx(a, GY - 0.32, z - 0.05, c, GY - 0.2, z + 0.05, 'Y');
    }
    // fascia and arched spandrels along each exposed edge
    const edge = (ax, az, bx, bz, spans) => {
      const L = Math.hypot(bx - ax, bz - az), yaw = Math.atan2(-(bz - az), bx - ax);
      g.in(ax, 0, az, yaw, () => {
        g.m(IRON); g.bb(L / 2, GY - 0.18, 0, L, 0.38, 0.1, 0.012);
        g.m(DOAK2); g.bb(L / 2, GY - 0.01, 0.02, L, 0.06, 0.16, 0.012);
        g.m(BRASS).c(0.8); for (let x = 0.25; x < L - 0.1; x += 0.45) ringV(g, x, GY - 0.19, 0.055, 0.09, 0.014, 10, 3);
        g.bx(0, GY - 0.36, 0.05, L, GY - 0.33, 0.065); g.c(1);
        g.m(IRON);
        for (const [a, b] of spans) {
          const w = b - a; if (w < 0.6) continue;
          const pts = shift(archPts('tudor', w, 0.8, 8, { rise: 0.7, sill: false }), (a + b) / 2, GY - 1.1);
          g.sweep(pts.map(([x, y]) => [x, y, -0.1]), [[-0.03, -0.04], [0.03, -0.04], [0.03, 0.04], [-0.03, 0.04]], { closed: true, side: [0, 0, 1] });
          for (const s of [0.12, 0.25]) for (const e of [a + w * s, b - w * s]) { const y = C.topAt(pts, e), rr = (GY - 0.38 - y) / 2; if (rr > 0.05) ringV(g, e, y + rr, -0.1, rr * 0.95, 0.014, 12, 3); }
        }
      });
    };
    // local +z of each edge must face outward: travelling (dx,dz) with yaw=atan2(-dz,dx) gives local +z = (-dz, dx)
    edge(GX, GZ, GX, RZ, [[0.1, RZ - GZ + 0.1]]);
    edge(GX, RZ, RX, RZ, [[-0.1, (GX - RX) / 2], [(GX - RX) / 2, GX - RX - 0.1]]);
    edge(RX, RZ, RX, Z1, [[0.1, Z1 - RZ - 0.1]]);
    edge(X1, GZ, GX, GZ, [[X1 - sx0, X1 - GX - 0.1]]);
    for (const [x, z] of cols) ironColumn(g, x, z, DH, GY - 0.35);
    for (const [a, b] of rails) ironRail(g, a, b);

    // the flight, built in a frame where local +x climbs
    g.in(ST.x, 0, ST.z0, -HP, () => {
      const run0 = ST.z1 - ST.z0, hw = ST.w / 2, n = 17, run = run0 / n, rise = (GY - DH) / n;
      const Y = (x) => lerp(DH, GY, clamp(x / run0, 0, 1));
      // local z = -x(room): +hw is the open side
      for (let i = 0; i < n; i++) {
        const x = i * run, y = DH + (i + 1) * rise - (i < n - 1 ? rise * 0.35 : 0);
        g.m(DOAK2).jit(0.15); g.wear(0.3); g.bmm(x - 0.03, y - 0.05, -hw + 0.03, x + run + 0.01, y, hw - 0.03, 0.012); g.wear(0); g.c(1);
        g.m(BRASS).c(0.7); g.bx(x - 0.035, y - 0.03, -hw + 0.05, x - 0.02, y - 0.005, hw - 0.05); g.c(1);
        g.m(IRON);
        for (let k = 0; k < 6; k++) ringV(g, x + 0.01, y - 0.05 - (rise - 0.05) / 2, lerp(-hw + 0.13, hw - 0.13, k / 5), (rise - 0.06) / 2, 0.009, 8, 3, HP);
        g.bx(x, y - rise, -hw, x + 0.025, y - rise + 0.02, hw);
      }
      for (const z of [-hw, hw]) {
        g.m(IRON); g.sweep([[-0.1, DH - 0.05, z], [run0 + 0.05, GY - 0.12, z]], [[-0.035, -0.24], [0.035, -0.24], [0.035, 0.12], [-0.035, 0.12]], { closed: true, caps: true, side: [0, 0, 1] });
        if (z > 0) {
          g.m(BRASS).c(0.8);
          for (let i = 1; i < n; i++) discV(g, i * run, Y(i * run) - 0.14, z + 0.038, 0.045, 8);
          for (const o of [0.02, -0.3]) g.rod([0.3, Y(0.3) + o, z + 0.04], [run0, Y(run0) + o, z + 0.04], 0.012, 0.012, 4, false);
          g.c(1);
        }
      }
      ironRail(g, [0.1, DH + 0.12, hw], [run0, GY, hw]);
      g.m(BRASS).c(0.7); g.rod([0, DH + 1.0, -hw - 0.03], [run0, GY + 0.95, -hw - 0.03], 0.025, 0.025, 6); g.c(1);
      for (const x of [run0 * 0.45, run0 * 0.75]) {
        ironColumn(g, x, hw - 0.08, DH, Y(x) - 0.28); g.m(IRON);
        limb(g, [[x, Y(x) - 1.1, hw - 0.08], [x + 0.2, Y(x) - 0.55, hw - 0.08], [x + 0.7, Y(x + 0.7) - 0.32, hw - 0.08]], 0.025, 0.02, 5, 3);
        ringV(g, x + 0.2, Y(x + 0.2) - 0.55, hw - 0.08, 0.13, 0.015, 12, 3);
      }
      newel(g, 0.05, DH, hw, 1.2, true);
      newel(g, run0 * 0.5, Y(run0 * 0.5) - 0.1, hw, 1.2);
    });
    newel(g, sx0, GY, GZ + 0.05, 1.15, true); newel(g, GX + 0.05, GY, GZ + 0.05, 1.15, true); newel(g, GX + 0.05, GY, RZ + 0.05, 1.15);
    newel(g, (GX + RX) / 2, GY, RZ + 0.05, 1.15); newel(g, RX + 0.05, GY, RZ + 0.05, 1.15, true);
  });
  for (const [x, y, z, l] of [[sx0, DH + 1.85, ST.z0 + 0.05, 7], [sx0, GY + 1.8, GZ + 0.05, 0], [GX + 0.05, GY + 1.8, GZ + 0.05, 7], [RX + 0.05, GY + 1.8, RZ + 0.05, 0]]) A.lantern(R, x, y, z, { s: 0.8, stand: true, light: l, r: 8 });
}

// ------------------------------------------------------------------ the dragon and its chandelier
const DR = { x: -2.6, y: 5.35, z: CZ, s: 1.0, hs: 1.2 };
function dragon(R) {
  const rig = dragonRig();
  rig.holds = [rig.hip - 0.12, rig.hip, (rig.hip + rig.sh) / 2, rig.sh, rig.sh + (1 - rig.sh) * 0.55];
  // rig frame: +Z (head) points to -X in the room
  const W = (p) => [DR.x - p[2] * DR.s, DR.y + p[1] * DR.s, DR.z + p[0] * DR.s];
  const ringY = DR.y + 2.75, rcx = DR.x + 0.9, ra = 4.4, rb = 1.15, N = 22;
  const E = (t, k = 1) => [rcx + Math.cos(t) * ra * k, ringY, CZ + Math.sin(t) * rb * k];
  R.geo((g) => {
    g.in(DR.x, DR.y, DR.z, -HP, () => {
      dragonBody(g, rig);
      C.inB(g, rig.head, rig.hd, () => dragonSkull(g), [0, 1, 0], DR.hs);
    }, DR.s);
    // great oval corona carrying the skeleton
    g.m(IRON);
    const loop = (dy, k = 1) => curve(64, (t) => { const p = E(t * TAU, k); p[1] += dy; return p; });
    g.sweep(loop(0), [[-0.025, -0.13], [0.025, -0.13], [0.025, 0.13], [-0.025, 0.13]], { closed: true, loop: true });
    g.tube(loop(0.15), 0.03, { seg: 5 }); g.tube(loop(-0.15), 0.03, { seg: 5 }); g.tube(loop(-0.42, 0.97), 0.02, { seg: 4 });
    g.sweep(loop(0.75, 0.55), [[-0.02, -0.08], [0.02, -0.08], [0.02, 0.08], [-0.02, 0.08]], { closed: true, loop: true });
    for (let i = 0; i < N; i++) {
      const t = (i / N) * TAU, p = E(t), q = E(t + PI / N);
      g.m(IRON);
      g.lathe([[0.02, 0.14], [0.03, 0.2], [0.09, 0.25], [0, 0.25]], { x: p[0], y: p[1], z: p[2], seg: 8 });
      g.rod([q[0], q[1] + 0.14, q[2]], [q[0], q[1] + 0.42, q[2]], 0.025, 0.003, 4, false);
      g.rod([p[0], p[1] - 0.14, p[2]], [p[0], p[1] - 0.62, p[2]], 0.02, 0.004, 4, false);
      const p2 = E(t + TAU / N, 0.97), p1 = E(t, 0.97); g.tube(curve(5, (u) => [lerp(p1[0], p2[0], u), ringY - 0.15 - Math.sin(u * PI) * 0.27, lerp(p1[2], p2[2], u)]), 0.012, { seg: 3 });
      g.m(BRASS).c(0.8); g.ball(q[0], q[1], q[2], 0.06, 6); g.c(1);
      A.waxCandle(g, p[0], p[1] + 0.25, p[2], 0.26, 0.035, false);
      if (i % 2 === 0) { const u = E(t, 0.55); A.waxCandle(g, u[0], u[1] + 0.83, u[2], 0.2, 0.028, false); }
    }
    g.m(IRON);
    // spine girder and cross ties
    g.bb(rcx, ringY, CZ, ra * 2, 0.12, 0.08, 0.01);
    for (const k of [-0.6, -0.2, 0.2, 0.6]) { const hw = rb * Math.sqrt(1 - k * k); g.bb(rcx + k * ra, ringY, CZ, 0.06, 0.08, hw * 2, 0.01); }
    for (let i = 0; i < 8; i++) { const t = (i / 8) * TAU + 0.39, p = E(t), u = E(t, 0.55); g.rod(p, [u[0], u[1] + 0.75, u[2]], 0.02, 0.02, 4, false); }
    for (const k of [-0.75, -0.25, 0.25, 0.75]) {
      const x = rcx + k * ra, hub = [x, ringY + 1.15, CZ];
      for (const s of [-1, 1]) chain(g, [x, ringY + 0.15, CZ + s * rb * Math.sqrt(1 - k * k)], hub, 0.13);
      g.ball(...hub, 0.1, 8); hang(g, x, hub[1], CZ, V.at(x, CZ) + 0.2, 1.0, 0.16);
    }
    // suspension chains down to the bones
    for (const t of rig.holds) {
      const p = W(rig.S(t)); p[1] += 0.15;
      const top = Math.abs(p[0] - rcx) < ra ? [p[0], ringY, CZ] : [p[0], V.at(p[0], p[2]) + 0.1, p[2]];
      if (Math.abs(p[0] - rcx) < ra) chain(g, p, top, 0.12); else hang(g, p[0], p[1], p[2], top[1], 2.5, 0.12);
    }
    for (const w of rig.wings) { const p = W(w.wrist); hang(g, p[0], p[1] + 0.1, p[2], V.at(p[0], p[2]) + 0.1, 2.0, 0.1); const m = W(v3.lerp(w.wrist, w.tips[1], 0.55)); m[1] += 0.15; g.rod(m, [m[0], V.at(m[0], m[2]) + 0.1, m[2]], 0.012, 0.012, 4, false); }
    const tp = W(rig.S(0.12)); hang(g, tp[0], tp[1], tp[2], V.at(tp[0], tp[2]) + 0.1, 2, 0.1);
  });
  for (let i = 0; i < N; i++) {
    const t = (i / N) * TAU, p = E(t); flameAt(R, p[0], p[1] + 0.51, p[2], { w: 0.045, h: 0.14 });
    if (i % 2 === 0) { const u = E(t, 0.55); flameAt(R, u[0], u[1] + 1.03, u[2], { w: 0.035, h: 0.1 }); }
  }
  for (const k of [-0.6, 0, 0.6]) R.sprite('halo', rcx + k * ra, ringY + 0.5, CZ, 2.6, 1, { i: 0.1, color: CANDLE });
  R.light(rcx - 2.6, ringY - 0.9, CZ, { i: 30, r: 14, color: CANDLE, flicker: 0.04, size: 1.5 });
  R.light(rcx + 2.6, ringY - 0.9, CZ, { i: 26, r: 14, color: CANDLE, flicker: 0.04, size: 1.5 });
  // uplight so the bones read from below
  R.light(DR.x - 8.5, 2.8, CZ + 1.5, { i: 16, r: 11, color: [1, 0.7, 0.45], flicker: 0.05, size: 1.2, dir: [0.8, 0.7, -0.5], angle: 50, vol: 0.03 });
  R.light(DR.x - 2.0, 2.6, CZ - 2.0, { i: 12, r: 9, color: [1, 0.7, 0.45], flicker: 0.05, size: 1.2, dir: [0.1, 1, 0.5], angle: 60, vol: 0.03 });
  R.light(DR.x + 3.5, 2.6, CZ + 1.8, { i: 12, r: 9, color: [1, 0.7, 0.45], flicker: 0.05, size: 1.2, dir: [-0.2, 1, -0.4], angle: 60, vol: 0.03 });

  // jaw and ember eyes: the skeleton can be woken from a winch
  const M = m4.multiply(m4.compose([DR.x, DR.y, DR.z], -HP, DR.s), C.basis(rig.head, rig.hd, [0, 1, 0], DR.hs));
  const H = (p) => m4.transformPoint(M, p);
  const hinge = H(JAW_HINGE), st = R.state('dragon', { k: 0, awake: 0 });
  const EMB = [1, 0.42, 0.12];
  const eyes = [-1, 1].map((s) => { const p = H([s * 0.4, 0.1, 0.72]); const e = R.sprite('orb', p[0], p[1], p[2], 0.16, 0.16, { color: EMB, i: 1.6, always: true }); e.on = st.awake ? 1 : 0; return e; });
  const mouth = H([0, -0.3, 1.6]), fwd = v3.norm(v3.sub(H([0, -0.3, 3]), mouth));
  const fire = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => { const p = v3.mad(mouth, fwd, 0.5 + i * 0.32); const s = 0.15 + i * 0.05; const f = R.sprite(i % 2 ? 'orb' : 'fire', p[0], p[1] - (i % 2 ? 0 : s * 0.8), p[2], s, i % 2 ? s : s * 1.8, { i: i % 2 ? 0.5 : 0.9, color: i % 2 ? EMB : undefined, always: true }); f.on = 0; return f; });
  const L = R.light(mouth[0] - 0.8, mouth[1] - 0.6, mouth[2], { i: 30, r: 14, color: EMB, mode: 'always', flicker: 0.25 }); L.on = st.awake ? 0.25 : 0;
  const base = m4.multiply(M, m4.compose(JAW_HINGE)); base[12] -= hinge[0]; base[13] -= hinge[1]; base[14] -= hinge[2];
  const out = new Float32Array(16), rot = new Float32Array(16), Wd = R.W; st.burn = false;
  const breath = { p: R.toWorld(...mouth) }; breath.v = v3.scale(v3.sub(R.toWorld(...v3.add(mouth, fwd)), breath.p), 4);
  R.mover(hinge[0], hinge[1], hinge[2], 0, (g) => dragonJaw(g), (t, dt) => {
    st.k = Math.max(0, st.k - dt * 0.22);
    const open = 0.3 + 0.03 * Math.sin(t * 0.7) + Math.sin(Math.min(1, st.k * 1.3) * PI) * 0.35 + (st.k > 0 ? Math.sin(t * 30) * 0.02 : 0);
    const burning = st.k > 0.25 && st.k < 0.85;
    if (burning !== !!st.burn) { st.burn = burning; for (const f of fire) spriteOn(Wd, f, burning); }
    if (burning && Wd.ctx?.particles) { try { Wd.ctx.particles.emit({ position: breath.p, count: 2, speed: 0.5, velocity: breath.v, life: 0.8, size: 0.15, sizeEnd: 0.55, color: [1, 0.5, 0.15], colorEnd: [0.8, 0.12, 0.03], alpha: 0.5, alphaEnd: 0, intensity: 1.2, gravity: -1, drag: 1.2, radius: 0.15, shape: 'glow' }); } catch (e) { /* optional */ } }
    L.on = burning ? 1 : st.awake ? 0.25 : 0;
    m4.multiply(base, m4.compose([0, 0, 0], [open, 0, 0], 1, rot), out);
    return { matrix: out };
  }, { pad: 3 });
  // winch on the wall by the entrance
  const wx = -6.2;
  A.onSide(R, 'S', wx, () => {
    R.solid(0, 0.3, 0.9, 0.6, 1.6, 0, { walk: false });
    R.geo((g) => {
      g.m(DOAK); for (const s of [-1, 1]) { g.bb(s * 0.38, 0.7, 0.3, 0.1, 1.4, 0.4, 0.015); g.bb(s * 0.38, 0.06, 0.3, 0.14, 0.12, 0.6, 0.015); }
      g.m(IRON); g.in(0, 1.05, 0.32, [0, 0, HP], () => { g.cyl(0, -0.33, 0, 0.14, 0.14, 0.66, 12, 3); for (let i = 0; i < 9; i++) g.torus(0, -0.28 + i * 0.07, 0, 0.15, 0.025, 12, 4); for (const s of [-1, 1]) g.cyl(0, s * 0.3 - 0.02, 0, 0.24, 0.24, 0.04, 14, 3); });
      g.in(0.47, 1.05, 0.32, HP, () => gear(g, 0.26, 16, 0.03, 3));
      hang(g, 0, 1.2, 0.2, V.alongX(wx) - 0.3, 2.5, 0.12);
      g.m(BRASS); g.bb(0, 1.75, 0.06, 0.5, 0.22, 0.03, 0.01);
    });
    const q = cue(R, 0, 1.2, 0.5);
    const head = { p: R.toWorld(...mouth) };
    const wake = (m, c, W2) => {
      st.awake = st.awake && st.k <= 0 ? 0 : 1; if (st.awake) st.k = 1;
      for (const e of eyes) spriteOn(W2, e, st.awake);
      q.sound('creak', 0.7); q.sound('stair_grind', 0.4);
      if (st.awake) { W2.ctx?.events.emit('audio:play', { name: 'ignite', position: head.p, volume: 1 }); W2.ctx?.events.emit('audio:play', { name: 'ghost', position: head.p, volume: 0.8 }); q.say('龙骨的眼窝里燃起了余烬。', 'Embers kindle in the sockets of the dragon skull.'); }
    };
    R.mover(-0.5, 1.05, 0.32, 0, (g) => { g.m(IRON); g.rod([0, 0, 0], [-0.08, 0, 0], 0.03); g.bar([-0.08, 0, 0], [-0.08, 0.4, 0], 0.04); g.m(DOAK2).rod([-0.08, 0.4, 0], [-0.3, 0.4, 0], 0.03); }, (t) => ({ rx: st.k > 0.8 ? (1 - st.k) * 30 : 0.4 }), { state: st, use: wake, useY: 0.2, r: 0.8, prompt: '唤醒龙骨 Wake the dragon bones', actions: { ignite: (c, s, W2) => { if (!st.awake) wake(null, c, W2); } } });
  });
}

// ------------------------------------------------------------------ magic-lantern projector
/** Filled silhouette helpers for lantern slides. */
function slide(g, kind, R0) {
  const [hi, lo] = [[[1, 0.82, 0.5], [0.55, 0.25, 0.1]], [[0.7, 0.85, 1], [0.12, 0.2, 0.4]], [[1, 0.7, 0.45], [0.5, 0.12, 0.06]], [[0.75, 0.95, 0.7], [0.1, 0.3, 0.22]]][kind];
  g.m('classes_screen');
  g.surf(40, 6, (u, v) => { const a = u * TAU, r = Math.max(0.001, v) * R0; return [Math.cos(a) * r, Math.sin(a) * r, 0]; }, { facing: [0, 0, 1], onVertex: (q, u, v, p) => { const k = clamp(0.5 + p[1] / R0 * 0.4 - v * 0.3, 0, 1); q.c(mul(C.mix(lo, hi, k), 1 - 0.55 * v ** 4)); } });
  g.c(1);
  const z = 0.006, S = R0 * 0.8;
  const ink = (k = 0) => { g.m('classes_screen').c(mul(lo, 0.08 + k)); };
  const P = (pts) => pts.map(([a, b]) => [a * S, b * S]);
  const F = (pts, dz = 0) => g.fill(P(pts), z + dz);
  const L = (pts, w, dz = 0) => stroke(g, P(smooth(pts, 4)), w * S, z + dz);
  const O = (x, y, r, ry = r, dz = 0) => F(circ(x, y, r, 20, 0, TAU, ry).slice(0, 20), dz);
  const ground = (y) => { const rr = 1.1, a0 = Math.asin(y / rr), p = []; for (let i = 0; i <= 16; i++) { const a = lerp(-PI - a0, a0, i / 16); p.push([Math.cos(a) * rr, Math.sin(a) * rr]); } const e = p[16][0]; for (let i = 11; i > 0; i--) p.push([lerp(-e, e, i / 12), y + 0.06 * Math.sin(i * 1.3 + kind)]); F(p); };
  ink(0.25); stroke(g, circ(0, 0, R0 * 0.93, 48), 0.02, z); stroke(g, circ(0, 0, R0 * 0.89, 48), 0.008, z);
  for (let i = 0; i < 36; i++) { const a = (i / 36) * TAU; stroke(g, [[Math.cos(a) * R0 * 0.89, Math.sin(a) * R0 * 0.89], [Math.cos(a) * R0 * 0.93, Math.sin(a) * R0 * 0.93]], 0.008, z); }
  const lit = (k = 1) => g.c(mul(hi, k));
  if (kind === 0) { // werewolf howling at the moon
    lit(); O(0.3, 0.4, 0.36);
    ink(0.5); O(0.2, 0.5, 0.07, 0.06, 0.002); O(0.42, 0.3, 0.1, 0.08, 0.002); O(0.38, 0.55, 0.04, 0.04, 0.002);
    ink(); ground(-0.62);
    F([[-0.75, -0.7], [-0.2, -0.45], [0.1, -0.5], [0.4, -0.7]]);
    // body
    F([[-0.5, -0.55], [-0.55, -0.3], [-0.45, -0.05], [-0.3, 0.15], [-0.22, 0.3], [-0.25, 0.45], [-0.15, 0.38], [-0.05, 0.45], [0.12, 0.62], [0.16, 0.58], [0.05, 0.42], [0.14, 0.44], [0.0, 0.3], [-0.05, 0.15], [-0.08, -0.05], [-0.02, -0.3], [0.02, -0.52], [-0.08, -0.52], [-0.15, -0.25], [-0.25, -0.3], [-0.22, -0.52]], 0.004);
    L([[-0.52, -0.4], [-0.75, -0.4], [-0.9, -0.25]], 0.08, 0.004);
    for (let i = 0; i < 6; i++) { const t = i / 5, x = lerp(-0.5, -0.25, t), y = lerp(-0.15, 0.3, t); F([[x + 0.03, y - 0.05], [x - 0.08, y + 0.02], [x + 0.05, y + 0.06]], 0.004); }
    // pines
    for (const [x, h] of [[0.6, 0.5], [0.8, 0.35]]) for (let i = 0; i < 3; i++) F([[x - 0.14 + i * 0.03, -0.6 + i * h * 0.28], [x + 0.14 - i * 0.03, -0.6 + i * h * 0.28], [x, -0.6 + h * 0.45 + i * h * 0.28]]);
  } else if (kind === 1) { // dementor
    ink(0.6); for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU; L([[Math.cos(a) * 0.6, Math.sin(a) * 0.6], [Math.cos(a + 0.3) * 0.85, Math.sin(a + 0.3) * 0.85], [Math.cos(a + 0.5) * 1.05, Math.sin(a + 0.5) * 1.05]], 0.03); }
    ink();
    F([[0, 0.95], [0.16, 0.88], [0.24, 0.68], [0.25, 0.55], [0.42, 0.42], [0.62, 0.2], [0.7, 0.05], [0.6, 0.08], [0.58, -0.05], [0.48, 0.05], [0.4, 0.12], [0.38, -0.3], [0.5, -0.85], [0.35, -0.7], [0.28, -1.0], [0.15, -0.75], [0.02, -1.05], [-0.1, -0.78], [-0.25, -0.98], [-0.32, -0.72], [-0.5, -0.85], [-0.38, -0.3], [-0.4, 0.12], [-0.5, 0.02], [-0.6, -0.08], [-0.62, 0.08], [-0.72, 0.1], [-0.6, 0.25], [-0.42, 0.42], [-0.25, 0.55], [-0.24, 0.68], [-0.16, 0.88]], 0.003);
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) L([[s * 0.66, 0.12], [s * 0.8, 0.16 - i * 0.05], [s * 0.88, 0.12 - i * 0.08]], 0.018, 0.003);
    ink(0.5); for (const x of [-0.2, 0, 0.2]) L([[x * 0.6, 0.3], [x, -0.2], [x * 1.5, -0.7]], 0.02, 0.005);
    stroke(g, P(circ(0, 0.68, 0.12, 16, 0, TAU, 0.17)), 0.02, z + 0.005);
  } else if (kind === 2) { // dragon in flight
    lit(0.95); O(0, 0.05, 0.55);
    ink(0.6); ground(-0.75);
    ink();
    for (const s of [-1, 1]) {
      F([[s * 0.08, 0.15], [s * 0.35, 0.55], [s * 0.6, 0.7], [s * 1.05, 0.45], [s * 0.85, 0.3], [s * 0.88, 0.05], [s * 0.68, 0.1], [s * 0.62, -0.15], [s * 0.45, -0.02], [s * 0.35, -0.25], [s * 0.22, -0.1], [s * 0.08, -0.2]], 0.003);
      ink(0.5); for (const [a, b] of [[1.0, 0.45], [0.86, 0.08], [0.61, -0.12], [0.35, -0.22]]) stroke(g, P([[s * 0.58, 0.66], [s * a, b]]), 0.012, z + 0.005); ink();
    }
    O(0, -0.05, 0.13, 0.3, 0.003);
    L([[0, 0.2], [0.05, 0.4], [-0.02, 0.55], [0.05, 0.68]], 0.09, 0.003);
    F([[-0.04, 0.65], [0.1, 0.62], [0.3, 0.7], [0.28, 0.76], [0.08, 0.8], [-0.12, 0.88], [-0.02, 0.76]], 0.003);
    L([[0, -0.3], [0.12, -0.55], [-0.1, -0.75], [0.05, -0.95]], 0.07, 0.003);
    F([[0.05, -0.9], [0.15, -0.98], [0.05, -1.08], [-0.05, -0.98]], 0.003);
    for (const s of [-1, 1]) L([[s * 0.08, -0.2], [s * 0.2, -0.35], [s * 0.15, -0.48]], 0.05, 0.003);
  } else { // grindylow among weed
    ink(0.5); for (let i = 0; i < 9; i++) { const x = -0.9 + i * 0.22, b = -Math.sqrt(Math.max(0, 1.2 - x * x)) + 0.05; L([[x, b], [x + 0.08, b + 0.25], [x - 0.05, b + 0.45], [x + 0.05, b + 0.6 + (i % 3) * 0.15]], 0.035); }
    lit(0.9); for (let i = 0; i < 10; i++) O(Math.sin(i * 7.1) * 0.8, Math.cos(i * 3.3) * 0.7, 0.02 + (i % 3) * 0.015, undefined, 0.002);
    ink();
    O(0, 0.45, 0.24, 0.21, 0.004); O(0, 0.05, 0.17, 0.26, 0.004);
    for (const s of [-1, 1]) {
      F([[s * 0.08, 0.6], [s * 0.26, 0.92], [s * 0.2, 0.55]], 0.004); F([[s * 0.2, 0.5], [s * 0.42, 0.6], [s * 0.36, 0.4], [s * 0.2, 0.38]], 0.004);
      L([[s * 0.12, 0.18], [s * 0.45, 0.1], [s * 0.6, 0.32]], 0.07, 0.004);
      for (let i = 0; i < 4; i++) L([[s * 0.6, 0.32], [s * (0.62 + i * 0.06), 0.48 - i * 0.04], [s * (0.6 + i * 0.1), 0.62 - i * 0.1]], 0.022, 0.004);
    }
    for (let i = -3; i <= 3; i++) L([[i * 0.04, -0.15], [i * 0.12, -0.4], [i * 0.1 + 0.1, -0.65], [i * 0.17, -0.9 + Math.abs(i) * 0.05]], 0.05, 0.004);
    lit(); for (const s of [-1, 1]) O(s * 0.09, 0.48, 0.05, 0.035, 0.007);
    stroke(g, P([[-0.12, 0.36], [-0.06, 0.4], [0, 0.35], [0.06, 0.4], [0.12, 0.36]]), 0.02, z + 0.007);
  }
  g.c(1);
}
function projector(R, px, pz, sx, sy, sz, syaw) {
  const yaw = Math.atan2(sx - px, sz - pz), ly = 1.55 + DH;
  const st = R.state('proj', { i: 0, k: 0 }), sw = 3.4, sh = 2.5;
  // screen
  R.at(sx, 0, sz, syaw, () => {
    R.geo((g) => {
      g.m(DOAK); g.rod([-sw / 2 - 0.15, sy + sh / 2 + 0.1, 0.2], [sw / 2 + 0.15, sy + sh / 2 + 0.1, 0.2], 0.1, 0.1, 10);
      g.m(BRASS); for (const s of [-1, 1]) { g.rod([s * (sw / 2 + 0.15), sy + sh / 2 + 0.1, 0.2], [s * (sw / 2 + 0.22), sy + sh / 2 + 0.1, 0.2], 0.13, 0.13, 10); g.m(IRON).bar([s * (sw / 2), sy + sh / 2 + 0.1, 0], [s * (sw / 2), sy + sh / 2 + 0.1, 0.2], 0.05); g.m(BRASS); }
      g.m('linen').c(0.22); fz(g, -sw / 2, sy - sh / 2, sw / 2, sy + sh / 2 + 0.05, 0.28); g.c(1);
      g.m('cloth_black'); for (const s of [-1, 1]) { fz(g, s * sw / 2 - 0.06, sy - sh / 2, s * sw / 2 + 0.06, sy + sh / 2 + 0.05, 0.283); fz(g, -sw / 2, sy + s * sh / 2 - 0.06, sw / 2, sy + s * sh / 2 + 0.06, 0.284); }
      g.m(DOAK2); g.rod([-sw / 2 - 0.05, sy - sh / 2 - 0.06, 0.28], [sw / 2 + 0.05, sy - sh / 2 - 0.06, 0.28], 0.03, 0.03, 6);
      g.m('rope'); g.rod([0, sy - sh / 2 - 0.06, 0.28], [0, sy - sh / 2 - 0.5, 0.28], 0.006, 0.006, 3); ringV(g, 0, sy - sh / 2 - 0.55, 0.28, 0.05, 0.008, 8, 3);
    });
    for (let i = 0; i < 4; i++) R.mover(0, sy, 0.29, 0, (g) => slide(g, i, 1.12), (t, dt) => { if (!i) st.k = Math.max(0, st.k - dt * 2.5); const on = st.i === i; const k = on ? 1 - st.k * 0.6 : 0.0001; return { s: [k, on ? 1 : 0.0001, 1], x: on ? st.k * 0.5 : 0 }; }, { key: 'cl_slide' + i });
  });
  const n = [Math.sin(syaw), Math.cos(syaw)];
  R.light(sx + n[0] * 0.6, sy - 0.3, sz + n[1] * 0.6, { i: 8, r: 7, color: [1, 0.8, 0.6], mode: 'always', flicker: 0.06, size: 1, dir: [n[0], -0.4, n[1]], angle: 75 });
  // projector body
  const dist = Math.hypot(sx - px, sz - pz), pitch = Math.atan2(sy - ly, dist);
  R.post(px, pz, 0.4, 1.9, { walk: false, y: DH });
  const q = cue(R, px, ly, pz);
  R.at(px, DH, pz, yaw, () => {
    R.geo((g) => {
      g.m(DOAK2); for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU + 0.5; g.bar([Math.cos(a) * 0.42, 0, Math.sin(a) * 0.42], [Math.cos(a) * 0.08, 1.15, Math.sin(a) * 0.08], 0.05, 0.05); g.m(BRASS).ball(Math.cos(a) * 0.42, 0.03, Math.sin(a) * 0.42, 0.04, 6); g.m(DOAK2); }
      g.m(BRASS); g.torus(0, 0.45, 0, 0.29, 0.012, 3, 4, TAU, -0.5 + 0); turned(g, 0, 1.05, 0, 0.25, 0.07, 'vase', 10);
      g.m(DOAK); g.bb(0, 1.3, 0, 0.5, 0.05, 0.7, 0.01);
      g.in(0, 1.55, 0, [-pitch * 0.6, 0, 0], () => {
        g.m('mahogany'); g.bb(0, 0, -0.05, 0.4, 0.42, 0.5, 0.02);
        g.m(BRASS); for (const s of [-1, 1]) for (const k of [-1, 1]) g.bb(s * 0.2, k * 0.21, -0.05, 0.03, 0.03, 0.52, 0.005);
        for (const s of [-1, 1]) { g.in(s * 0.205, 0, -0.05, s * HP, () => { ringV(g, 0, 0, 0, 0.11, 0.015, 16, 4); g.m('classes_lamp').c(1, 0.6, 0.25); discV(g, 0, 0, 0.002, 0.1, 16); g.c(1).m(BRASS); }); }
        // chimney
        g.m(IRON); g.lathe([[0.16, 0.21], [0.12, 0.28], [0.06, 0.33], [0.06, 0.55], [0.1, 0.58], [0.1, 0.61], [0, 0.68]], { z: -0.08, seg: 12 });
        // bellows and lens
        g.m('leather_black'); for (let i = 0; i < 6; i++) g.bb(0, 0, 0.22 + i * 0.035, 0.28 - (i % 2) * 0.04 - i * 0.012, 0.28 - (i % 2) * 0.04 - i * 0.012, 0.035, 0.01);
        g.m(BRASS); g.in(0, 0, 0.42, [HP, 0, 0], () => { g.lathe([[0.12, 0], [0.12, 0.03], [0.08, 0.05], [0.08, 0.2], [0.1, 0.24], [0.11, 0.3], [0.095, 0.3]], { seg: 16 }); g.m('classes_ember').c(1, 0.85, 0.6).disc(0, 0.28, 0, 0.095, 16); g.c(1); });
        g.m(BRASS); g.rod([0.08, 0.06, 0.52], [0.16, 0.06, 0.52], 0.01); g.in(0.16, 0.06, 0.52, [0, 0, HP], () => g.cyl(0, -0.02, 0, 0.035, 0.035, 0.03, 10, 3));
        // slide carrier
        g.m(DOAK2); g.bb(0.1, 0, 0.215, 0.9, 0.2, 0.02, 0.005);
      });
      // box of slides on the lower shelf
      g.m(DOAK); g.cyl(0, 0.44, 0, 0.27, 0.27, 0.03, 12, 3); g.m(DOAK2).bb(0, 0.55, 0, 0.3, 0.16, 0.2, 0.01);
    });
    R.geo(() => {
      const a = [0, 1.55 + Math.sin(pitch * 0.6) * 0.72, 0.7], d = [0, sy - DH - a[1], dist - 0.7 - 0.3];
      R.fx.shaft(a, [0.1, 0, 0], [0, 0.1, 0], d, { kind: 'beam', color: [1, 0.82, 0.58], a: 0.22, minK: 1, layers: 4, spread: 10 });
    });
    R.sprite('halo', 0, 1.55 + Math.sin(pitch * 0.6) * 0.75, 0.75, 0.5, 1, { i: 0.3, color: [1, 0.85, 0.6], always: true });
    const next = (c, s, W) => { st.i = (st.i + 1) % 4; st.k = 1; q.sound('tick', 0.8); q.sound('clink', 0.4); };
    R.use(0, 1.55, 0, '切换幻灯片 Change the lantern slide', next, { id: 'proj', r: 0.6, state: st, actions: { hit: next } });
  });
}

// ------------------------------------------------------------------ assembly
function front(R) {
  // master's desk
  R.at(11.0, DH, CZ + 0.6, -HP, () => {
    R.solid(0, 0, 2.7, 1.15, 0.86, 0, { walk: true });
    R.geo((g) => { K.masterDesk(g, 2.7, 1.15, 0.86, { top: 'leather_red' }); g.in(0.1, 0, -1.1, 0.12, () => K.masterChair(g, { h: 1.9 })); A.carpet(g, 0, -0.4, 4.4, 3.0, { mat: 'classes_drape' }); });
    R.seat(0.1, -1.1, 0, 'chair', { height: 0.5, teacher: true });
    R.shadow(0, 0, 2.8, 1.3, 0.5, 0, 0.035); R.shadow(0.1, -1.1, 0.7, 0.7, 0.4, 0, 0.035);
    const y = 0.864;
    R.prop('cl_openbook2', 0.1, y, -0.2, PI + 0.1, { s: 1.2 });
    R.prop('cl_quill', 0.55, y, -0.25, 1); R.prop('cl_parch', -0.5, y, -0.25, PI - 0.2);
    R.prop('cl_dstack1', -1.05, y, -0.22, 0.4); R.movable('cl_tome', -0.5, y, 0.27, 1.3, { tint: DSPINES[1] });
    R.prop('cl_skull', 0.72, y, 0.28, -0.4, { s: 1.2 });
    K.bigSneak(R, 0.2, y, 0.3, 1.5, { use: true });
    R.prop('cl_hand', 1.1, y, -0.15, -0.6, { s: 1.2 });
    R.prop('cl_hourglass', -0.15, y, 0.34, 0);
    R.breakable('cl_sjar2', 1.12, y, 0.3, 0, { tint: BRINES[2], s: 0.9 });
    A.candelabrum(R, -1.0, y, 0.28, 0.2, { light: 8, r: 7, mat: IRON });
  });
  R.spawn(9.7, CZ + 2.3 - 0.6, -HP, { y: DH, teacher: true });

  R.at(0, DH, 0, 0, () => {
    // beneath the gallery: blackboard, and a curio press under the return
    R.at(X1, 0, 2.6, -HP, () => {
      R.geo((g, r) => {
        g.m(DOAK); panelling(g, -1.6, 2.6, 0, 2.8, 0.01, { nx: 5, ny: 3 });
        A.chalkboard(g, r, -0.1, 0.8, 2.7, 1.55, 0.05, (q, rr, w, h, z) => {
          K.beastSketch(q, 2, -0.8, 0.8, 0.52, z, 0.012); K.beastSketch(q, 4, 0.5, 1.02, 0.48, z, 0.012);
          scribble(q, rr, 0.0, 1.1, 0.42, 3, 0.12, z, 0.008);
        }, { mat: DOAK2 });
      });
      R.solid(0, 0.1, 3.2, 0.2, 2.8, 0, { shadow: false });
      R.light(0, 2.3, 1.6, { i: 6, r: 6, color: AMBER, flicker: 0.05 });
    });
    R.at((RX + GX) / 2, 0, Z1, PI, () => K.curioCase(R, -1.3, 1.3, 2.45, 'under', { cup: 0.65, arch: false, brk: 2 }));
    K.tank(R, 15.15, 4.55, { kind: 'kappa', color: [0.42, 0.66, 0.4], r: 0.38, h: 1.5, b: 0.6, yaw: -2.2, light: 6, lx: -0.9, lz: -0.5, use: true });
    // under the high end of the stair
    R.prop('cl_crate', 15.2, 0, 0.3, 1.5); R.prop('cl_dstack2', 15.2, 0.6, 0.3, 1); R.prop('cl_crate', 15.25, 0, -0.7, 1.7, { s: 0.8 });
    // demonstration table of dark detectors on the south side
    R.at(11.6, 0, Z0 + 0.7, 0, () => {
      R.solid(0, 0, 2.4, 0.85, 0.86); R.shadow(0, 0, 2.5, 0.95, 0.5);
      R.geo((g) => demoTable(g, 2.4, 0.85));
      const y = 0.866;
      K.detectorEngine(R, -0.6, y, 0, 0.6, { use: true, color: [0.95, 0.55, 0.25] });
      R.prop('cl_sensor', 0.15, y, -0.15, 0, { s: 1.2 }); R.prop('cl_probity', 0.45, y, 0.1, 0, { s: 1.2 }); R.prop('cl_probity', 0.62, y, -0.18, 0, { s: 1.0 });
      R.prop('cl_sneak', 0.1, y, 0.22, 0, { s: 1.3 }); R.prop('cl_claw', 0.95, y, 0.1, -0.5, { s: 1.3 });
      R.breakable('cl_sjar', 0.95, y, -0.2, 0, { tint: BRINES[0], s: 0.9 });
      R.prop('cl_dstack2', -0.6, 0.22, 0, 0.3); R.prop('cl_bones', 0.4, 0.22, 0, 0.5, { s: 1.3 });
    });
    A.torchere(R, DX + 0.4, CZ + 2.45, { light: 8, r: 8 });
    A.torchere(R, DX + 0.4, CZ - 2.45, { light: 6, r: 8 });
    R.prop('globe', 9.6, 0, Z1 - 0.9, 2);
  });

  // east wall over the stair: great blind arch with a trophy of arms and grim pictures climbing beside the flight
  R.geo((g, r) => g.in(X1, 0, 0, -HP, () => {
    // panelling following the stair
    g.m('classes_dpanel');
    g.fill([[Z0, DH], [GZ, DH], [GZ, GY + 1.1], [ST.z1, GY + 1.1], [ST.z0, DH + 1.1], [Z0, DH + 1.1]], 0.02);
    g.m(DOAK2); g.sweep([[Z0, DH + 1.1, 0.05], [ST.z0, DH + 1.1, 0.05], [ST.z1, GY + 1.1, 0.05], [GZ, GY + 1.1, 0.05]], [[-0.04, -0.05], [0.04, -0.05], [0.04, 0.05], [-0.04, 0.05]], { closed: true, side: [0, 0, 1] });
    g.m(DOAK); for (let x = Z0 + 0.5; x < GZ - 0.2; x += 0.6) { const top = lerp(DH, GY, clamp((x - ST.z0) / (ST.z1 - ST.z0), 0, 1)) + 1.05; g.bx(x - 0.03, DH, 0.02, x + 0.03, top, 0.05, 'yz'); }
    // blind arch
    const cx = -1.7, pts = shift(opening('gothic', 3.8, 4.2, 10, 2.3), cx, 4.6);
    g.m(TRIM); g.archMould(pts, 'archivolt', 0.32, 0.2, 0);
    g.m('classes_dcarve').c(0.55); g.fill(pts, 0.015); g.c(1);
    g.m(TRIM); g.bmm(cx - 2.3, 4.45, 0, cx + 2.3, 4.6, 0.3, 0.02);
    for (const k of [-1.9, 0, 1.9]) corbel(g, cx + k, 4.45, 0.3, 0.4, 0.25);
    // mounted lesser skull and arms
    g.m(DOAK); g.in(cx, 6.3, 0.03, 0, () => g.prism([[-0.8, 0.8], [0.8, 0.8], [0.7, -0.3], [0, -0.95], [-0.7, -0.3]], 0, 0.1, { bevel: 0.03 }));
    g.m(GILT).c(0.6); g.in(cx, 6.3, 0.13, 0, () => stroke(g, [[-0.7, 0.7], [0.7, 0.7], [0.61, -0.27], [0, -0.83], [-0.61, -0.27], [-0.7, 0.7]], 0.03, 0.005)); g.c(1);
    g.in(cx, 6.35, 0.2, [0.4, 0, 0], () => { dragonSkull(g, { lo: true }); g.in(...JAW_HINGE, [0.3, 0, 0], () => dragonJaw(g, { lo: true })); }, 0.62);
    for (const s of [-1, 1]) K.crossedArms(g, cx + s * 1.3, 5.6, 0.04, 0.7, s < 0 ? [0.22, 0.05, 0.04] : [0.06, 0.12, 0.08], 1);
    K.grimPicture(g, r, -3.75, 2.95, 0.03, 0.8, 1.0, 1);
    K.grimPicture(g, r, -2.55, 3.3, 0.03, 0.7, 0.8, 2);
  }));

  // on the gallery
  R.at(0, GY, 0, 0, () => {
    R.at(X1, 0, 2.85, -HP, () => {
      R.geo((g) => {
        const pts = opening('gothic', 3.0, 4.2, 10, 1.9);
        g.m(TRIM); g.archMould(pts, 'archivolt', 0.28, 0.18, 0);
        g.m('classes_dpanel'); fz(g, -1.5, 0, 1.5, 2.4, 0.02); g.m(DOAK2); g.mould(-1.5, 1.5, 2.36, 'dado', 0.08, 0.1);
        const dp = opening('pointed', 1.25, 2.35, 8, 0.7);
        g.m(DOAK2); g.prism(dp, 0.02, 0.1, { bevel: 0.02 });
        g.m(TRIM); g.archMould(dp, 'archivolt', 0.16, 0.14, 0.02);
        g.m(IRON); for (const y of [0.5, 1.2, 1.75]) { g.bx(-0.6, y - 0.04, 0.1, 0.3, y + 0.04, 0.12); g.fill([[0.3, y - 0.08], [0.45, y], [0.3, y + 0.08]], 0.121); }
        for (let i = -2; i <= 2; i++) g.bx(i * 0.24 - 0.005, 0, 0.1, i * 0.24 + 0.005, 1.85, 0.104);
        ringV(g, 0.4, 1.05, 0.14, 0.08, 0.015, 10, 4);
        // rose over the door
        g.in(0, 3.25, 0.03, 0, () => { g.m(TRIM); ringV(g, 0, 0, 0.05, 0.55, 0.07, 28, 5); for (let i = 0; i < 6; i++) ringV(g, Math.cos(i * 1.047) * 0.3, Math.sin(i * 1.047) * 0.3, 0.05, 0.18, 0.03, 12, 4); g.m('classes_ward').c(0.5, 0.22, 0.08); discV(g, 0, 0, 0.01, 0.55, 24); g.c(1); });
      });
      A.wallLight(R, -1.15, 1.7, 0.03, { kind: 'iron', light: 9, r: 9, stain: false });
    });
    R.at((RX + GX) / 2 + 0.2, 0, Z1, PI, () => {
      R.solid(0, 0.2, 2.6, 0.4, 2.4);
      R.geo((g) => { A.bookcase(g, -1.3, 1.3, 2.3, R.sub('gal'), { d: 0.36, mat: DOAK, mat2: DOAK2, dark: true, arch: true, nb: 2, near: 0, mid: 1.5 }); A.banner(g, 2.6, 0.6, 0, 1.1, 2.6, [0.16, 0.03, 0.03], [0.4, 0.28, 0.1], 1); });
    });
    R.prop('cl_crate', 15.3, 0, 4.75, 1.4, { s: 0.8 });
    K.pixieCage(R, 15.3, 0.48, 4.75, { r: 0.28, h: 0.75, n: 2 });
  });
  R.geo((g) => {
    A.gSide(g, R, 'S', 9.4, () => A.banner(g, 0, 3.0, 0, 1.1, 2.6, [0.16, 0.03, 0.03], [0.4, 0.28, 0.1], 3));
    A.gSide(g, R, 'S', 14.2, () => A.banner(g, 0, 3.0, 0, 1.1, 2.6, [0.05, 0.09, 0.07], [0.4, 0.28, 0.1], 1));
  });
  R.light(9.5, 6.8, -0.5, { i: 22, r: 11, color: [1, 0.72, 0.48], dir: [1, -0.2, 0], angle: 45, flicker: 0.03, vol: 0.03 });
  R.light(12.3, 2.6, -1.6, { i: 7, r: 6, color: AMBER, flicker: 0.06 });
}

function demoTable(g, w, d) {
  g.m(DOAK2); g.bb(0, 0.83, 0, w, 0.06, d, 0.015); g.m(DOAK);
  for (const s of [-1, 1]) for (const k of [-1, 1]) turned(g, s * (w / 2 - 0.1), 0, k * (d / 2 - 0.1), 0.8, 0.045, 'leg');
  g.bx(-w / 2 + 0.08, 0.66, -d / 2 + 0.08, w / 2 - 0.08, 0.8, d / 2 - 0.08); g.bb(0, 0.2, 0, w - 0.2, 0.04, d - 0.2, 0.01);
  g.m('classes_drape'); g.bx(-w * 0.3, 0.86, -d / 2 - 0.01, w * 0.3, 0.866, d / 2 + 0.01, 'y');
  for (const k of [-1, 1]) { g.bx(-w * 0.3, 0.55, k * (d / 2 + 0.01) - 0.005, w * 0.3, 0.866, k * (d / 2 + 0.01) + 0.005); }
  g.m('wool_gold').c(0.6); for (const k of [-1, 1]) g.bx(-w * 0.3, 0.55, k * (d / 2 + 0.01) - 0.008, w * 0.3, 0.59, k * (d / 2 + 0.01) + 0.008); g.c(1);
}


function walls(R) {
  // ---- south wall beside the desks
  A.onSide(R, 'S', -3.55, () => {
    K.curioCase(R, -1.75, 1.75, 3.3, 's1', { d: 0.4, cup: 0.75, brk: 3, crest: 'pin' });
    R.light(0, 2.6, 1.6, { i: 5, r: 6, color: AMBER, flicker: 0.05 });
  });
  A.onSide(R, 'S', 1.0, () => {
    R.solid(0, 0.22, 2.6, 0.44, 3);
    R.geo((g) => A.bookcase(g, -1.3, 1.3, 3.3, R.sub('s2'), { d: 0.4, mat: DOAK, mat2: DOAK2, dark: true, cup: 0.75, arch: true, crest: 'pin' }));
  });
  A.onSide(R, 'S', 4.4, () => {
    R.geo((g, q) => {
      K.chartScroll(g, q, -1.2, 1.9, 0.02, 1.0, 1.7, 1); K.chartScroll(g, q, 1.25, 1.9, 0.02, 1.0, 1.7, 0);
      // low press beneath
      g.m(DOAK); g.bx(-1.7, 0, 0, 1.7, 0.85, 0.45, 'yz'); panelling(g, -1.7, 1.7, 0.12, 0.8, 0.45, { nx: 5, ny: 1 });
      g.m(DOAK2); g.bmm(-1.75, 0.85, 0, 1.75, 0.9, 0.5, 0.012);
      g.m(BRASS); for (let i = 0; i < 5; i++) g.ball(-1.36 + i * 0.68, 0.6, 0.5, 0.022, 6);
    });
    R.solid(0, 0.25, 3.5, 0.5, 0.9);
    K.foeGlass(R, 0.02, 1.75, 0.02, 1.05, 2.1, { id: 'c' });
    R.prop('cl_skull', -1.3, 0.9, 0.25, 0.3, { s: 1.2 }); R.prop('cl_dstack1', -0.8, 0.9, 0.25, 0.2);
    R.breakable('cl_sjar', -0.3, 0.9, 0.25, 0, { tint: BRINES[1] }); R.breakable('jar', 0.0, 0.9, 0.28, 0, { tint: [0.4, 0.3, 0.1] });
    A.candleGroup(R, 0.45, 0.9, 0.25, { light: 4, r: 6 });
    R.movable('cl_tome', 1.0, 0.9, 0.26, 1.4, { tint: DSPINES[2] }); R.prop('cl_claw', 1.45, 0.9, 0.25, -0.6, { s: 1.2 });
  });
  // ---- north wall between the windows
  const piers = [[-9.95, 0], [-7.7, 1], [-2.15, 2], [0.2, 3], [5.65, 4]];
  for (const [x, k] of piers) A.onSide(R, 'N', x, () => R.geo((g, q) => {
    if (k === 3) K.grimPicture(g, q, 0, 2.9, 0.02, 1.0, 1.5, k);
    else if (k === 1) K.grimPicture(g, q, 0, 4.4, 0.02, 1.0, 1.2, k);
    else if (k === 0) K.grimPicture(g, q, 0, 3.5, 0.02, 1.0, 1.3, 0);
    else if (k === 4) K.chartScroll(g, q, 0, 1.9, 0.02, 1.2, 1.8, 5);
    else K.crossedArms(g, 0, 3.0, 0.02, 0.95, [0.06, 0.12, 0.08], 1);
  }));
  // cressets on the responds
  A.onSide(R, 'N', V.xs[1], () => A.wallLight(R, 0, 3.0, 0.3, { kind: 'iron', light: 10, stain: false }), 0);
  A.onSide(R, 'N', V.xs[2], () => A.wallLight(R, 0, 3.0, 0.3, { kind: 'iron', light: 10, stain: false }));
  A.onSide(R, 'N', V.xs[3], () => A.wallLight(R, 0, 3.0, 0.3, { kind: 'iron', light: 10, stain: false }));
  A.onSide(R, 'S', V.xs[2], () => A.wallLight(R, 0, 3.0, 0.3, { kind: 'iron', light: 10, stain: false }));
  A.onSide(R, 'S', V.xs[3], () => A.wallLight(R, 0, 3.0, 0.3, { kind: 'iron', light: 8, stain: false }));
  // garlic left over from a former tenant
  for (const [x, s] of [[-9.9, 1], [-10.15, 0.8]]) R.prop('cl_garlic', x, 3.3, Z0 + 0.25, x, { s: 1.3 * s });
  R.geo((g) => { g.m(IRON); g.rod([-10.3, 3.3, Z0 + 0.25], [-9.75, 3.3, Z0 + 0.25], 0.012, 0.012, 4); for (const x of [-10.25, -9.8]) g.rod([x, 3.3, Z0], [x, 3.3, Z0 + 0.25], 0.012, 0.012, 4); });
}

function back(R) {
  // practice floor at the rear
  K.dummy(R, -14.4, CZ - 2.3, HP + 0.5, 0, 'a');
  K.dummy(R, -14.9, CZ - 0.9, HP + 0.2, 1, 'b');
  K.dummy(R, -14.9, CZ + 2.6, HP - 0.6, 2, 'c');
  A.onSide(R, 'W', CZ, () => {
    R.geo((g) => {
      const pts = opening('gothic', 4.6, 7.8, 10, 3.0);
      g.m(TRIM); g.archMould(pts, 'archivolt', 0.32, 0.2, 0);
      for (const s of [-1, 1]) g.in(s * 1.1, 0, 0.02, 0, () => K.weaponRack(g, 1.9));
      K.crossedArms(g, 0, 4.1, 0.03, 1.5, [0.22, 0.05, 0.04], 1);
      for (const s of [-1, 1]) { K.shieldG(g, s * 1.55, 3.6, 0.03, 0.95, s < 0 ? [0.06, 0.1, 0.2] : [0.3, 0.22, 0.05], 0); K.shieldG(g, s * 1.3, 5.2, 0.03, 0.75, [0.08, 0.14, 0.09], 1); }
      g.in(0, 6.4, 0.03, 0, () => { g.m(TRIM); ringV(g, 0, 0, 0.05, 0.62, 0.07, 28, 5); for (let i = 0; i < 6; i++) ringV(g, Math.cos(i * 1.047) * 0.34, Math.sin(i * 1.047) * 0.34, 0.05, 0.2, 0.03, 12, 4); g.m('classes_dcarve'); discV(g, 0, 0, 0.01, 0.62, 24); });
    });
    R.solid(0, 0.2, 4.4, 0.4, 2.2);
    for (const s of [-1, 1]) A.wallLight(R, s * 3.0, 3.4, 0, { kind: 'iron', light: s < 0 ? 11 : 0, r: 11 });
  });
  R.geo((g, q) => {
    g.m('straw').c(0.55);
    for (let i = 0; i < 60; i++) { const x = -13.5 + jit(q, 1.2), z = CZ + jit(q, 2.8); g.in(x, 0.012, z, q() * 3, () => fy(g, -0.08, -0.006, 0.08, 0.006, 0)); }
    g.c(1);
  });
  // south-west: the rattling wardrobe and the beast cages
  K.boggartWardrobe(R, -14.6, Z0 + 0.05, 0);
  R.at(-12.5, 0, Z0 + 0.7, 0.06, () => {
    R.solid(0, 0, 1.7, 1.1, 2.1, 0, { walk: false });
    R.geo((g) => {
      K.boxCageG(g, 1.6, 1.3, 1.0);
      g.in(-0.2, 0.1, 0, 0.4, () => K.redcap(g), 1.05);
      g.in(0.25, 1.3, 0, -0.15, () => { K.boxCageG(g, 0.9, 0.7, 0.7, { pitch: 0.1, t: 0.008 }); g.m('classes_flesh').c(0.25, 0.2, 0.18); ell(g, 0, 0.25, 0, 0.18, 0.13, 0.14, 8); for (let i = 0; i < 8; i++) { const a = i * 0.785; limb(g, [[0, 0.25, 0], [Math.cos(a) * 0.22, 0.4, Math.sin(a) * 0.2], [Math.cos(a) * 0.34, 0.1, Math.sin(a) * 0.27]], 0.02, 0.008, 4, 2); } g.c(1); });
    });
  });
  R.prop('cl_crate', -10.95, 0, Z0 + 0.55, 0.1, { s: 1.1 });
  K.pixieCage(R, -10.95, 0.66, Z0 + 0.55, { r: 0.34, h: 0.9, n: 3, use: true });
  // north-west: tanks
  A.onSide(R, 'N', -10.3, () => K.aquarium(R, 1.8, { kinds: ['grindylow'], color: [0.3, 0.62, 0.52], light: 6, h: 1.25 }));
  K.tank(R, -15.1, Z1 - 0.95, { kind: 'serpent', color: [0.85, 0.55, 0.22], r: 0.42, h: 1.7, b: 0.8, yaw: 2.4, light: 5, lx: 0.8, lz: -0.6 });
  K.tank(R, -7.75, Z1 - 0.75, { kind: 'drifter', color: [0.4, 0.55, 0.85], r: 0.4, h: 1.6, b: 0.8, yaw: PI, light: 4, lz: -0.9 });
  // hanging cages
  K.pixieCage(R, -14.6, 3.8, CZ - 3.2, { hang: true, r: 0.42, h: 1.1, n: 3 });
  K.pixieCage(R, -14.4, 4.2, CZ + 3.3, { hang: true, r: 0.36, h: 0.95, n: 2 });
  K.pixieCage(R, 7.4, 4.0, CZ + 3.4, { hang: true, r: 0.4, h: 1.05, n: 3 });
  for (const [x, y, z] of [[-3.0, 3.3, CZ - 4.1], [3.6, 3.3, CZ + 4.1]]) {
    R.geo((g) => { stampAt(g, 'cageB', (t) => K.cageG(t, 0.38, 1.0, { hang: true }), x, y, z); g.m(IRON); hang(g, x, y + 1.2, z, V.at(x, z) + 0.1, 1.2, 0.09); });
    R.prop('cl_skull', x, y + 0.02, z, x, { s: 1.5 }); R.prop('cl_bones', x + 0.05, y + 0.02, z + 0.12, z, { s: 0.8 });
  }
  R.movable('cl_dchair', -11.0, 0, CZ + 3.4, 2.4);
  R.movable('stool', -11.6, 0, CZ - 3.0, 0.4);
  R.movable('cauldron', -15.4, 0, CZ - 3.4, 0.3);
  // practice circle and scattered kit on the rear floor
  R.geo((g) => {
    const cx = -13.4;
    g.m('classes_dstrip'); g.disc(cx, 0.005, CZ, 2.5, 48);
    g.m(BRASS).c(0.6); annulus(g, cx, 0.009, CZ, 2.42, 2.5, 64); annulus(g, cx, 0.009, CZ, 2.1, 2.13, 64);
    g.in(cx, 0.01, CZ, [-HP, 0, 0], () => { for (let i = 0; i < 28; i++) { const a = (i / 28) * TAU; g.in(Math.cos(a) * 2.27, Math.sin(a) * 2.27, 0, [0, 0, a - HP], () => glyph(g, 0, 0, 0.12, 0, i + 200, 0.022)); } });
    g.c(1);
  });
  R.prop('sack', -14.2, 0, CZ + 3.6, 1.2);
  // a bench of spectators' things along the north side of the practice floor
  R.prop('bench', -12.8, 0, Z1 - 0.75, PI, { seat: false });
  R.prop('cl_dstack1', -13.3, 0.46, Z1 - 0.75, 0.5); R.prop('cl_satchel', -12.3, 0.46, Z1 - 0.75, PI + 0.3, { tint: [0.25, 0.14, 0.07] });
  R.light(-11.5, 4.5, CZ, { i: 10, r: 9, color: [1, 0.68, 0.42], flicker: 0.05, dir: [-0.5, -1, 0], angle: 55, vol: 0.03 });
}

function build(R) {
  structure(R);
  duellingStrip(R);
  desks(R);
  daisAndGallery(R);
  dragon(R);
  front(R);
  walls(R);
  back(R);
  projector(R, 10.3, -1.9, 11.8, 3.75, Z0, 0);
  // spare tank by the front on the north side
  K.tank(R, 7.75, Z1 - 0.8, { kind: 'fish', color: [0.75, 0.62, 0.3], r: 0.4, h: 1.6, b: 0.8, yaw: PI, light: 4, lz: -0.9 });

  R.windows.forEach((w, i) => {
    R.light(w.x, 5.0, w.z - 1.5, { mode: 'day', i: 30, r: 11, size: 2, flicker: 0, vol: 0.15, dir: [0.1, -0.6, -1], angle: 70 });
    R.light(w.x, 7.0, w.z - 0.6, { mode: 'night', i: 70, r: 15, color: [0.4, 0.58, 1.0], size: 1.2, flicker: 0, vol: 0.3, dir: [0.25, -0.9, -0.6], angle: 30 });
    R.geo(() => R.fx.shaft([w.x, 5.2, w.z - 0.3], [w.w * 0.4, 0, 0], [0, 2.4, 0], [1.4, -5.0, -3.6], { kind: 'beam', color: [0.45, 0.6, 1.0], a: 0.3, minK: 1, layers: 4, spread: 1.3 }));
  });
  R.emit(-3, 4, CZ + 1, { rate: 6, box: [10, 3, 3], velocity: [0.03, 0.01, -0.02], speed: 0.05, life: 8, size: 0.015, sizeEnd: 0.015, color: [1, 0.85, 0.65], intensity: 0.6, alpha: 0.5, alphaEnd: 0, fadeIn: 2, turbulence: 0.05, shape: 'glow' });

  R.node(0, CZ, 0); R.node(-8.11, CZ, 1); R.node(6.6, CZ, 2);
  R.view([-15.2, 3.3, CZ + 1.2], [-2, 4.6, CZ - 0.8], 76);
  R.view([9.4, 3.3, CZ - 0.9], [-6, 4.0, CZ + 0.5], 72);
  R.view([-13.2, 3.4, CZ + 2.6], [-8.5, 5.2, CZ - 1.0], 66);
  R.view([5.2, 2.3, CZ - 1.2], [14, 3.2, CZ + 0.6], 72);
}
