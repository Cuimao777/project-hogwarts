// The Charms classroom: a bright hall of tiered benches facing across a practice floor.
import { flameAt, corbel } from '../../lib.js';
import * as C from './common.js';
import * as A from './arch.js';
import * as M from './charm.js';
import { masterDesk, masterChair } from './dark.js';
const { PI, HP, TAU, lerp, clamp, curve, smooth, v3, rng, opening, shift, archPts, tmpl, put, stampAt, fz, fzn, fy, fyn, rail, stile, field, panelling, gothicPanel, ell, limb, ringV, discV, cylV, hoop, annulus, stroke, circ, starPts, glyph, scribble, turned, finial, pinnacle, rosette, bracket, sidePrism, frameRect, wrap, bookStack, bookRun, booksTex, flatBook, openBook, feather, sheet, mul, jit, ease, cue, follow, IRON, BRASS, GILT, COAK, COAK2, AMBER, CANDLE, MOON, PALE, SPINES, CLOTHS } = C;

const X0 = -16.78, X1 = 16.56, Z0 = -5.85, Z1 = 6.25, CZ = 0.2;
const STONE = 'classes_cstone', TRIM = 'classes_ctrim';
const V = A.vaultRun([X0, -8.16, -1.03, 6.09, 11.3, X1], Z0, Z1, 6.5, 3.1, 0.6);

export function charmsPre(W) {
  const id = 'charms_classroom', S = W.L.get(id); if (!S) return;
  // the benches run beneath the middle window, so its sill is lifted clear of them (the head stays put)
  for (const w of S.windows) { const x = S.F.l(w.p[0], w.p[1])[0]; if (x > BX0 - 1 && x < BX1 + 1 && w.sill < SILL) { w.height -= SILL - w.sill; w.sill = SILL; } }
  W.addWindow(id, -4.6, Z1, { w: 2.4, h: 8.0 - SILL, sill: SILL, shape: 'gothic', depth: 1.2 });
  W.addWindow(id, 8.7, Z1, { w: 1.9, h: 7.8 - SILL, sill: SILL, shape: 'gothic', depth: 1.0 });
  W.addWindow(id, X0, CZ, { w: 3.2, h: 5.6, sill: 2.3, shape: 'gothic', depth: 1.2 });
}

export const charmsDef = C.pooled({
  style: { wall: STONE, trim: TRIM, floor: 'classes_cfloor', ceil: 'classes_cvault', ceiling: 'custom', wallTop: 9.6, ceilAt: V.at, dado: null, tint: [1, 1, 1], cornice: false, plinth: false, shafts: false, arch: 'gothic', glassTint: [1, 0.9, 0.75] },
  look: { min: 0.85, bounce: [0.075, 0.048, 0.026], day: 0.26, base: [0.008, 0.007, 0.007], haze: 0.003, topFall: 0.7, grime: 0.25 },
  reroute: true, fixtures: false, build,
}, 0.85, 1.15, 0.12);

// tiers
// Tiered banks: two blocks a side separated by a cross stair.
const SILL = 2.5;
const BLOCKS = [[-5.6, -0.4], [1.0, 6.2]];
const SEATS = [[3, 3, 2], [3, 3, 2]];   // 16 places a side
const BX0 = BLOCKS[0][0], BX1 = BLOCKS[1][1];
const FRONT = 2.4, TD = 1.2, TH = [0, 0.36, 0.72];
const DX = 10.4, DH = 0.4;


function structure(R) {
  R.geo((g) => {
    A.buildVault(g, V, { web: 'classes_csky', rib: TRIM, boss: GILT, rw: 0.26, lierne: true, stars: GILT, nStars: 70 });
    for (let i = 1; i < V.xs.length - 1; i++) for (const s of ['N', 'S']) A.gSide(g, R, s, V.xs[i], () => A.respond(g, 0, 0, V.ys, { mat: TRIM, corbel: true }));
    g.m(TRIM);
    for (const [x, z] of [[X0, Z0], [X1, Z0], [X0, Z1], [X1, Z1]]) g.lathe([[0.45, 0], [0.45, 0.5], [0.34, 0.62], [0.32, V.ys - 0.45], [0.5, V.ys - 0.1], [0.5, V.ys + 0.5]], { x, z, seg: 12 });
    for (const w of R.windows) {
      A.windowDress(R, g, w, { mat: TRIM, mw: 0.24 });
      if (w.nz < -0.7) g.in(w.x, 0, w.z, w.yaw, () => {
        // pelmet swags and short side falls, kept above the benches
        const hw = w.w / 2 + 0.5, top = Math.min(w.top - 0.6, 7.3);
        g.m(BRASS); g.rod([-hw - 0.5, top, 0.3], [hw + 0.5, top, 0.3], 0.025, 0.025, 6);
        for (const s of [-1, 1]) { g.ball(s * (hw + 0.55), top, 0.3, 0.05, 6); g.rod([s * hw, top, 0], [s * hw, top, 0.3], 0.015, 0.015, 4, false); }
        g.m('classes_blue');
        const n = w.w > 2.3 ? 3 : 2, W = hw * 2 + 0.8;
        for (let i = 0; i < n; i++) C.swag(g, -W / 2 + (W * i) / n, -W / 2 + (W * (i + 1)) / n, top + 0.06, 0.55, 0.36, { topSag: 0 });
        for (const s of [-1, 1]) {
          g.m('classes_blue');
          C.cloth(g, s < 0 ? -hw - 0.5 : hw - 0.25, s < 0 ? -hw + 0.25 : hw + 0.5, 2.35, top, 0.3, { amp: 0.08, folds: 5, nv: 12, twoSided: true, anchor: s < 0 ? 0 : 1, gather: (v) => 0.42 + 0.58 * Math.pow(Math.min(1, Math.abs(v - 0.35) * (v > 0.35 ? 1.8 : 2.8)), 0.8), hem: (u) => (s < 0 ? u : 1 - u) * 0.25 });
          const ty = lerp(2.35, top, 0.35), tw = 0.75 * 0.42;
          g.m('wool_gold').c(0.6); g.in(s * (hw + 0.5 - tw / 2), ty, 0.3, 0, () => g.torus(0, 0, 0, 1, 0.12, 16, 4), [tw / 2 + 0.01, 0.16, 0.16]); g.c(1);
          C.tassel(g, s * (hw + 0.5 - tw), ty, 0.4, 1.3);
        }
        for (let i = 0; i <= n; i++) C.tassel(g, -W / 2 + (W * i) / n, top, 0.45, 1.4);
      });
    }
    for (const d of R.doors) A.doorDress(R, g, d, { mat: TRIM, hood: true });
    A.wainscotAll(R, g, 1.3, { mat: COAK, pad: 0.6 });
  });
}

// ------------------------------------------------------------------ tiered benches
/** One run of bench + desk in a local frame: x along the run, +z toward the floor, origin at the front edge of the tier. */
function benchRun(g, L, tier, seed) {
  const r = rng(seed), hw = L / 2;
  // desk
  const dz0 = -0.46, dz1 = -0.04, dh = 0.76;
  g.m(COAK2); g.wear(0.2); g.bmm(-hw, dh - 0.045, dz0, hw, dh, dz1 + 0.02, 0.014); g.wear(0);
  g.bmm(-hw, dh, dz1 - 0.03, hw, dh + 0.025, dz1 + 0.01, 0.008);
  // pierced gallery along the front edge of the upper desks
  if (tier > 0) {
    g.m(COAK); g.bmm(-hw, dh + 0.1, dz1 - 0.035, hw, dh + 0.125, dz1 + 0.005, 0.008);
    const m = Math.round(L / 0.32);
    for (let i = 0; i <= m; i++) { const x = lerp(-hw + 0.03, hw - 0.03, i / m); g.bx(x - 0.012, dh + 0.02, dz1 - 0.027, x + 0.012, dh + 0.1, dz1 - 0.003, 'yY'); if (i < m) g.tube(curve(5, (t) => [x + (t * (L - 0.06)) / m, dh + 0.05 + Math.sin(t * PI) * 0.045, dz1 - 0.015]), 0.008, { seg: 3 }); }
  }
  g.m(COAK);
  g.bx(-hw + 0.03, 0, dz1 - 0.06, hw - 0.03, dh - 0.045, dz1 - 0.02, 'yY');
  if (tier === 0) gothicPanel(g, -hw + 0.05, hw - 0.05, 0.08, dh - 0.08, dz1 - 0.02, { pitch: 0.42, d: 0.025 });
  else { panelling(g, -hw + 0.05, hw - 0.05, 0.3, dh - 0.06, dz1 - 0.02, { pitch: 0.8, ny: 1, d: 0.018 }); const m = Math.round((L - 0.1) / 0.8); for (let i = 0; i < m; i++) rosette(g, -hw + 0.05 + ((i + 0.5) * (L - 0.1)) / m, 0.48, dz1, 0.05); }
  if (tier === 0) { const m = Math.round((L - 0.1) / 0.42); for (let i = 1; i < m; i += 2) rosette(g, -hw + 0.05 + ((i + 0.5) * (L - 0.1)) / m, 0.36, dz1 - 0.015, 0.06); }
  g.m(COAK); g.mould(-hw, hw, dh - 0.12, 'ovolo', 0.05, 0.075, dz1 - 0.02);
  if (tier === 0) g.mould(-hw, hw, 0, 'plinth', 0.06, 0.1, dz1 - 0.02);
  g.bx(-hw + 0.05, dh - 0.24, dz0 + 0.06, hw - 0.05, dh - 0.215, dz1 - 0.06); // book shelf
  const n = Math.max(1, Math.round(L / 1.8));
  for (let i = 0; i <= n; i++) {
    const x = clamp(-hw + (L * i) / n, -hw + 0.04, hw - 0.04), end = i === 0 || i === n;
    g.m(COAK);
    if (end) {
      // carved pew end tying desk and bench together
      sidePrism(g, x, [[0.0, 0], [0.0, dh + 0.06], [-0.08, dh + 0.14], [-0.4, dh + 0.1], [-0.52, dh - 0.05], [-0.56, 0.62], [-0.7, 0.56], [-0.95, 0.6], [-1.06, 0.95], [-1.16, 1.05], [-1.2, 1.0], [-1.2, 0]], 0.07, 0.012);
      g.m(COAK2); finial(g, x, dh + 0.12, -0.1, 0.2, 0.04); finial(g, x, 1.03, -1.14, 0.18, 0.035);
      g.in(x + (i ? 0.036 : -0.036), 0, 0, i ? HP : -HP, () => { const u = i ? 1 : -1; g.m(COAK2); rosette(g, u * 0.25, 0.45, 0, 0.09, COAK2);
        g.m(COAK2); gothicPanel(g, Math.min(u * 0.08, u * 0.5), Math.max(u * 0.08, u * 0.5), 0.08, 0.3, 0, { n: 2, d: 0.012 });
        gothicPanel(g, Math.min(u * 0.6, u * 1.12), Math.max(u * 0.6, u * 1.12), 0.08, 0.5, 0, { n: 2, d: 0.012 });
      });
    } else {
      g.bx(x - 0.025, 0, dz0 + 0.04, x + 0.025, dh - 0.045, dz1 - 0.06, 'yY');
      sidePrism(g, x, [[-1.15, 0], [-0.82, 0], [-0.86, 0.42], [-1.15, 0.42]], 0.05);
    }
  }
  // bench
  g.m(COAK2); g.bmm(-hw + 0.05, 0.41, -1.16, hw - 0.05, 0.455, -0.8, 0.012);
  g.m(COAK);
  g.in(0, 0.45, -1.13, [-0.12, 0, 0], () => { g.bmm(-hw + 0.05, 0.12, -0.02, hw - 0.05, 0.5, 0.02, 0.01); g.m(COAK2); g.bmm(-hw + 0.03, 0.5, -0.035, hw - 0.03, 0.56, 0.035, 0.012);
    g.m(COAK2); panelling(g, -hw + 0.08, hw - 0.08, 0.13, 0.49, 0.02, { pitch: 0.6, ny: 1, d: 0.012, f: 0.05 }); });
  // squabs
  for (let i = 0; i < n; i++) { const a = -hw + (L * i) / n + 0.08, b = a + L / n - 0.16; g.m('classes_blue').c(0.85 + r() * 0.15); g.bmm(a, 0.455, -1.12, b, 0.49, -0.83, 0.015); }
  g.c(1);
  // books left on the shelf
  for (let i = 0; i < n * 2; i++) if (r() < 0.6) g.in(jit(r, hw - 0.4), dh - 0.215, -0.25, HP + jit(r, 0.3), () => flatBook(g, 0.18, 0.04 + r() * 0.03, 0.25, r.pick(SPINES)));
}

const BACK = 6.05; // half depth of the room
function deskClutter(R, r, x, y, z, i, magic) {
  // reader sits at -z
  const k = (i * 7 + r.int(0, 6)) % 8;
  if (k < 3) { R.prop(k ? 'cl_openbook' : 'cl_openbook2', x - 0.1, y, z, PI + jit(r, 0.2), { s: 0.9 }); }
  else if (k < 5) { R.prop('cl_parch', x - 0.12, y, z, PI + HP + jit(r, 0.2), { s: 0.9 }); R.prop('cl_quill', x + 0.16, y, z + 0.08, r() * 6); }
  else if (k < 7) R.movable(k === 5 ? 'book' : 'cl_tome', x - 0.1, y, z, HP + jit(r, 0.4), { tint: r.pick(SPINES), s: k === 5 ? 1.1 : 0.85 });
  else R.prop('cl_scrolls', x - 0.1, y, z, jit(r, 0.4), { s: 0.9 });
  if (r() < 0.6) R.prop('cl_wand', x + 0.3, y, z - 0.05, 1.2 + jit(r, 0.5));
  // the lesson's feather
  const f = r();
  if (f < 0.3 && magic.n < 12) { magic.n++; M.floatFeathers(R, x + 0.42, y + 0.45 + r() * 0.35, z, { v: r.int(0, 3), st: magic, s: 1.2 }); }
  else if (f < 0.65) R.movable('cl_feather', x + 0.45, y, z, r() * 6, { s: 1.2 });
  else R.prop('cl_feather', x + 0.45, y, z, r() * 6, { s: 1.2 });
  if (r() < 0.5) R.prop(r() < 0.5 ? 'papers' : 'cl_stack0', x - 0.55, y, z + 0.02, r() * 6, { s: 0.8 });
  if (!R.dry && r() < 0.35) R.fx.stain(x + jit(r, 0.4), y - 0.007, z, 0.12 + r() * 0.06, 0.45); // scorch marks
}

function banks(R, magic) {
  const r = R.sub('banks');
  let idx = 0, lit = 0;
  for (const s of [-1, 1]) {
    // bank frame: origin on the front line at x=0, +z toward the central floor. For s<0 (south) yaw 0, local x = x.
    const yaw = s < 0 ? 0 : PI, sg = s < 0 ? 1 : -1;
    R.at(0, 0, CZ + s * FRONT, yaw, () => {
      const depth = BACK - FRONT;
      BLOCKS.forEach(([b0, b1], bi) => {
        const L = b1 - b0, cx = ((b0 + b1) / 2) * sg;
        for (let t = 1; t < 3; t++) R.floor(cx - L / 2, t === 2 ? -depth : -(t + 1) * TD, cx + L / 2, -t * TD, TH[t], { th: TH[t] });
        R.geo((g) => g.in(cx, 0, 0, 0, () => {
          for (let t = 1; t < 3; t++) {
            const z1 = -t * TD, z0 = t === 2 ? -depth : z1 - TD, y = TH[t];
            g.m('classes_cboards'); fy(g, -L / 2, z0, L / 2, z1, y);
            g.m(COAK); fz(g, -L / 2, 0, L / 2, y, z1);
            for (const e of [-1, 1]) g.in(e * L / 2, 0, (z0 + z1) / 2, e * HP, () => { g.m(COAK); panelling(g, -(z1 - z0) / 2, (z1 - z0) / 2, 0, y - 0.04, 0, { pitch: 0.6, ny: 1 }); });
            g.m(COAK2); g.bmm(-L / 2 - 0.02, y - 0.05, z1 - 0.06, L / 2 + 0.02, y + 0.003, z1 + 0.03, 0.012);
          }
          // panelled back against the wall
          g.m(COAK); panelling(g, -L / 2, L / 2, TH[2], 2.15, -depth + 0.03, { pitch: 0.65, ny: 1 });
          g.m(COAK2); g.mould(-L / 2, L / 2, 2.12, 'dado', 0.12, 0.12, -depth + 0.02);
        }));
        for (let t = 0; t < 3; t++) {
          const n = SEATS[bi][t], y = TH[t], z = -t * TD, len = L - 0.1;
          R.solid(cx, z - 0.25, len, 0.44, 0.76, 0, { y, walk: true });
          R.solid(cx, z - 1.0, len, 0.4, 0.46, 0, { y, walk: true, shadow: t ? false : 0.3 });
          R.geo((g) => g.in(cx, y, z, 0, () => benchRun(g, len, t, bi * 10 + t + (s > 0 ? 50 : 0))));
          if (t && !R.dry) R.fx.shadow(cx, y, z - 0.3, len, 0.5, 0.35);
          const pitch = (len - 0.3) / n;
          for (let i = 0; i < n; i++) {
            const x = cx - (len - 0.3) / 2 + (i + 0.5) * pitch - 0.15;
            R.seat(x, z - 0.98, 0, 'bench', { y, height: 0.48 });
            deskClutter(R, r, x, y + 0.76, z - 0.26, idx++, magic);
            // extras in the generous gaps between places
            const ex = x + pitch * 0.5 + 0.12, e = r();
            if (i < n - 1 || n === 2) {
              const px = Math.min(ex, cx + len / 2 - 0.3);
              if (e < 0.2) { const on = (lit++ % 4) === 1; A.candleGroup(R, px, y + 0.76, z - 0.2, { n: 3, s: 0.7, light: on ? 3.5 : 0, r: 5.5 }); }
              else if (e < 0.4) R.prop('cl_stack' + r.int(0, 1), px, y + 0.76, z - 0.24, r() * 6, { s: 0.9 });
              else if (e < 0.52) R.breakable('cl_wine', px, y + 0.76, z - 0.22, 0, { tint: r() < 0.5 ? [0.6, 0.05, 0.08] : [0.8, 0.7, 0.4], s: 1.1 });
              else if (e < 0.62) R.movable('cl_goblet', px, y + 0.76, z - 0.24, 0, { s: 1.2 });
              else if (e < 0.7) R.movable('cl_pineapple', px, y + 0.76, z - 0.24, r() * 6);
              else if (e < 0.78) R.prop('cl_teacup', px, y + 0.76, z - 0.26, r() * 6, { s: 1.2 });
              else if (e < 0.86) R.movable('cl_bell', px, y + 0.76, z - 0.24, 0, { s: 1.1 });
              else R.prop('cl_orb', px, y + 0.76, z - 0.22, 0, { tint: r.pick([[0.5, 0.65, 0.9], [0.9, 0.7, 0.4], [0.5, 0.8, 0.6]]) });
            }
            if (r() < 0.5) R.prop('cl_satchel', x + 0.55, y, z - 0.62, jit(r, 0.4), { tint: r.pick([[0.3, 0.17, 0.08], [0.16, 0.11, 0.08], [0.12, 0.14, 0.25]]) });
            if (r() < 0.55 && i > 0) R.prop('cl_cushion', x - 0.8, y + 0.49, z - 0.98, jit(r, 0.3), { tint: mul(r.pick(CLOTHS), 0.8), s: 0.7 });
            if (n === 2 && i === 0) { R.prop('cl_stack1', x + 1.0, y + 0.76, z - 0.26, r() * 6, { s: 0.85 }); R.prop('cl_openbook', x - 0.75 + 0.1, y + 0.49, z - 0.97, 0.4, { s: 0.8 }); }
          }
        }
      });
      // stairs: between the blocks and at both outer ends
      const flights = [[BLOCKS[0][1], BLOCKS[1][0]], [BX1, BX1 + 1.2]];
      for (const [f0, f1] of flights) {
        const w = f1 - f0, cx = ((f0 + f1) / 2) * sg;
        // half steps in front of each riser
        for (let t = 1; t < 3; t++) {
          const zr = -t * TD, y0 = TH[t - 1], y1 = TH[t];
          R.ramp([cx, y0, zr + 0.75], [cx, y1, zr - 0.05], w - 0.1);
          R.floor(cx - w / 2, t === 2 ? -depth : zr - TD, cx + w / 2, zr, y1, { th: y1 });
          R.geo((g) => {
            g.m('classes_cboards'); fy(g, cx - w / 2, t === 2 ? -depth : zr - TD, cx + w / 2, zr, y1);
            g.m(COAK); g.bx(cx - w / 2, y0, zr - 0.01, cx + w / 2, y1 - 0.01, zr, 'yYz');
            for (const e of [-1, 1]) g.bx(cx + e * w / 2 - 0.005, 0, t === 2 ? -depth : zr - TD, cx + e * w / 2 + 0.005, y1 - 0.005, zr, 'yY');
            A.flight(g, [cx, y0, zr + 0.6], [cx, y1, zr], w - 0.04, { mat: COAK, top: COAK2, n: 2 });
          });
        }
      }
    });
  }
}


// ------------------------------------------------------------------ the master's end
function tallCase(R, x0, x1, h, key, o = {}) {
  const d = o.d || 0.5;
  R.solid((x0 + x1) / 2, d / 2 + 0.06, x1 - x0, d + 0.12, 3);
  R.geo((g) => {
    const r = R.sub(key);
    const res = A.bookcase(g, x0, x1, h, r, { d, cup: o.cup ?? 0.85, arch: true, crest: 'urn', gilt: true, near: o.near ?? 2.3, mid: o.mid ?? 3.4, bay: o.bay || 1.25, shelf: 0.44, frieze: 'classes_cwood', ...o });
    if (o.rail !== false && h > 3.5) { g.m(BRASS); g.rod([x0 + 0.1, 3.3, d + 0.14], [x1 - 0.1, 3.3, d + 0.14], 0.018, 0.018, 6); for (let x = x0 + 0.15; x <= x1; x += (x1 - x0 - 0.3) / Math.max(1, Math.round((x1 - x0) / 1.5))) g.rod([x, 3.3, d], [x, 3.3, d + 0.14], 0.012, 0.012, 4, false); }
    if (o.ladder !== undefined) A.ladder(g, o.ladder, 3.3, d + 0.2, COAK2, 0.85);
    return res;
  });
  if (o.ladder !== undefined) R.solid(o.ladder, d + 0.75, 0.55, 0.7, 1.5, 0, { walk: false });
}

function front(R, magic) {
  A.platform(R, DX, Z0, X1, Z1, DH, { side: COAK, top: 'classes_cboards', nose: COAK2, faces: 'x', gothic: true,
    steps: [{ a: [DX - 0.8, 0, CZ], b: [DX + 0.02, DH, CZ], w: 4.4, n: 2 }] });

  // great east wall of books around an arched recess
  A.onSide(R, 'E', CZ, () => {
    R.at(0, DH, 0, 0, () => {
      for (const s of [-1, 1]) tallCase(R, s < 0 ? -5.5 : 2.3, s < 0 ? -2.3 : 5.5, 5.3, 'e' + s, { nb: 3, ladder: s > 0 ? 4.6 : undefined, near: 2.6, mid: 3.8 });
      R.solid(0, 0.3, 4.6, 0.6, 3);
      R.geo((g, r) => {
        const w = 3.6, h = 6.0, d = 0.62, pts = opening('gothic', w, h, 10, 2.2);
        g.m(COAK); g.wallHole(-2.3, 2.3, 0, h + 0.5, pts, d, { depth: d, aoIn: 0.7 });
        for (const s of [-1, 1]) g.face([s * 2.3, 5.5, 0], [s * 2.3, 5.5, d], [s * 2.3, h + 0.5, d], [s * 2.3, h + 0.5, 0], [s, 0, 0]);
        g.m(COAK2); wrap(g, -2.3, 2.3, 0, d, h + 0.4, 'cornice', 0.16, 0.24); g.hrect(-2.46, 0, 2.46, d + 0.16, h + 0.64);
        for (const s of [-1, 1]) { rosette(g, s * 1.75, h - 0.1, d, 0.22); g.m(COAK2); stile(g, s * 2.3 - 0.08, s * 2.3 + 0.08, 0, h + 0.4, d - 0.05, d + 0.08, 0.02); }
        g.m(COAK2); g.archMould(pts, 'archivolt', 0.3, 0.14, d);
        g.m(GILT).c(0.85); g.archMould(C.offset2(pts, 0.32), 'archivoltS', 0.05, 0.05, d); g.c(1);
        g.m(COAK2); finial(g, 0, h + 0.64, d - 0.15, 0.7, 0.14, 10); for (const s of [-1, 1]) finial(g, s * 2.15, h + 0.64, d - 0.15, 0.6, 0.11, 10);
        // starry recess with a gilded orrery rose
        g.m('classes_stars'); g.fill(pts, 0.03);
        g.m(COAK); panelling(g, -w / 2, w / 2, 0, 1.0, 0.05, { nx: 5, ny: 1 });
        A.chalkboard(g, r, 0, 1.25, 3.0, 1.75, 0.06, (q, rr, cw, ch, z) => M.charmChalk(q, rr, cw, ch, z, 0), { mat: COAK2 });
        g.in(0, 4.3, 0.08, 0, () => {
          g.m(GILT); ringV(g, 0, 0, 0, 1.0, 0.035, 48, 5); ringV(g, 0, 0, 0, 0.72, 0.02, 40, 4);
          g.prism(starPts(16, 0.3, 0.68, 0), 0, 0.04, { bevel: 0.01 });
          for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; g.rod([Math.cos(a) * 0.72, Math.sin(a) * 0.72, 0], [Math.cos(a) * 1.0, Math.sin(a) * 1.0, 0], 0.012, 0.012, 4, false); ell(g, Math.cos(a + 0.26) * 0.86, Math.sin(a + 0.26) * 0.86, 0.02, 0.05, 0.05, 0.03, 6); }
          g.m('classes_ward').c(1, 0.75, 0.4); ell(g, 0, 0, 0.08, 0.24, 0.24, 0.12, 16); g.c(1);
        });
      });
      // orbiting gilt planets
      R.mover(0, 4.3, 0.3, 0, (g) => { g.m(GILT); [[1.0, 0.3, 0.09], [0.72, 2.5, 0.07], [1.0, 3.9, 0.06]].forEach(([rr, a, s]) => g.ball(Math.cos(a) * rr, Math.sin(a) * rr, 0, s, 10)); ringV(g, Math.cos(0.3), Math.sin(0.3), 0, 0.14, 0.01, 16, 3); }, (t) => ({ rz: t * 0.08 }), { key: 'cl_planets' });
      R.sprite('halo', 0, 4.3, 0.5, 1.3, 1, { i: 0.18, color: [1, 0.75, 0.4], always: true });
      // self-writing chalk
      R.mover(-0.8, 2.3, 0.16, 0, (g) => { g.m('classes_chalk').in(0, 0, 0, [1.2, 0, 0.3], () => g.cyl(0, 0, 0, 0.012, 0.01, 0.1, 6, 3)); }, (t) => { const k = (t * 0.05) % 1, line = Math.floor(k * 7), u = (k * 7) % 1; return { x: -0.5 + u * 1.0 + Math.sin(t * 23) * 0.01, y: 0.2 - line * 0.13 + Math.sin(t * 17) * 0.02, z: 0.01 }; }, { pad: 2, key: 'cl_chalk' });
      for (const s of [-1, 1]) A.wallLight(R, s * 2.05, 2.6, 0.62, { light: s > 0 ? 6 : 0, glow: false });
    });
  });

  R.at(0, DH, 0, 0, () => {
    // the famous pile of books, in full view, with a slender reading stand beside it
    const SH = 0.72;
    R.at(DX + 1.9, 0, CZ, -HP, () => {
      R.floor(-0.45, -0.38, 0.45, 0.38, SH, { th: SH });
      R.floor(-0.35, -0.95, 0.35, -0.38, 0.48, { th: 0.48 });
      R.floor(-0.3, -1.45, 0.3, -0.95, 0.24, { th: 0.24 });
      R.post(0.95, 0.35, 0.28, 1.4, { walk: false });
      R.geo((g) => {
        const r = R.sub('folios');
        M.folioStack(g, r, SH, 1.0, 0.8, 8);
        g.in(0.05, 0, -0.68, 0.15, () => M.folioStack(g, r, 0.48, 0.72, 0.55, 5));
        g.in(-0.05, 0, -1.2, -0.2, () => M.folioStack(g, r, 0.24, 0.64, 0.5, 3));
        g.in(0.95, 0, 0.35, -0.75, () => M.slimLectern(g, 1.45));
        // strays around the foot
        g.in(-0.95, 0, 0.25, 0.5, () => M.folioStack(g, r, 0.26, 0.6, 0.45, 3));
        g.in(-0.95, 0.26, 0.25, 0.9, () => openBook(g, 0.5, 0.36, SPINES[0]));
        g.in(0.75, 0, -0.5, 1.2, () => M.folio(g, 0.55, 0.1, 0.42, SPINES[2]));
      });
      R.shadow(0, 0, 1.15, 0.95, 0.5, 0, 0.035); R.shadow(0, -0.95, 0.8, 1.1, 0.4, 0, 0.035);
      R.spawn(0, 0, 0, { y: SH, teacher: true });
      R.prop('cl_bell', 0.75, 0.1, -0.5, 0, { s: 1.2 });
      // the lesson switch: every feather in the room rises
      const q = cue(R, 0.95, 1.5, 0.35);
      const go = () => { magic.on = !magic.on; magic.k = 1; q.sound('magic_cast', 0.7); q.sound('whoosh', 0.5); q.burst('sparkle', [1, 0.85, 0.55], 1.2, 0.3); if (magic.on) q.say('一挥一抖——羽加迪姆勒维奥萨！', 'Swish and flick! The feathers rise.'); };
      R.use(0.95, 1.45, 0.35, '念悬浮咒 Cast the Levitation Charm', go, { id: 'leviosa', r: 0.9, state: magic });
    });
    R.geo((g) => A.carpet(g, DX + 2.7, CZ, 4.8, 3.4));
    R.light(DX - 0.5, 3.6, CZ - 0.8, { i: 12, r: 7, color: PALE, dir: [1, -1, 0.3], angle: 35, flicker: 0.02, vol: 0.03 });

    // master's writing desk and chair to one side
    R.at(DX + 3.0, 0, CZ - 3.0, -HP - 0.35, () => {
      R.solid(0, 0, 1.9, 0.9, 0.8);
      R.geo((g) => { masterDesk(g, 1.9, 0.9, 0.8, { a: COAK, b: COAK2, top: 'classes_blue', plain: true }); g.in(0, 0, -0.95, -0.15, () => masterChair(g, { a: COAK, h: 1.5, cloth: [0.08, 0.13, 0.32], plain: true })); });
      R.seat(0, -0.95, 0, 'chair', { height: 0.5, teacher: true });
      R.shadow(0, 0, 2, 1, 0.45);
      const y = 0.804;
      R.prop('cl_stack1', -0.65, y, -0.1, 0.3); R.prop('papers', 0.05, y, -0.1, 0.2); R.prop('cl_quill', 0.35, y, 0.05, 1);
      R.movable('cl_tome', 0.6, y, -0.15, 1.2, { tint: SPINES[3] });
      R.prop('cl_hourglass', 0.1, y, 0.28, 0);
      A.candelabrum(R, -0.6, y, 0.25, 0, { light: 6, r: 7, s: 0.9 });
      R.prop('cl_globe_s', 0.68, y, 0.22, 0.5);
    });
    // demonstration table: summoning objects, vinegar into wine
    R.at(DX + 2.6, 0, CZ + 2.8, -HP + 0.4, () => {
      R.post(0, 0, 0.75, 0.8); R.shadow(0, 0, 1.5, 1.5, 0.4);
      R.geo((g) => M.roundTable(g, 0.78, 0.8, [0.2, 0.07, 0.05]));
      const y = 0.805;
      for (let i = 0; i < 5; i++) { const a = i * 1.256 + 0.3; R.breakable('cl_wine', Math.cos(a) * 0.5, y, Math.sin(a) * 0.5, 0, { tint: i % 2 ? [0.7, 0.04, 0.08] : [0.85, 0.75, 0.45], color: i % 2 ? [0.6, 0.05, 0.08] : [0.8, 0.7, 0.4], s: 1.3 }); }
      R.movable('cl_goblet', 0.15, y, 0.2, 0, { s: 1.4 }); R.movable('cl_pineapple', -0.2, y, -0.1, 1, { s: 1.2 });
      R.prop('cl_orb', 0.2, y, -0.22, 0, { tint: [0.9, 0.7, 0.4], s: 1.3 });
      M.floatFeathers(R, 0, y + 0.75, 0, { n: 5, rad: 0.5, hy: 0.2, v: 1, st: magic });
    });
    for (const s of [-1, 1]) A.torchere(R, DX + 0.45, CZ + s * 2.75 * (s < 0 ? 1.3 : 1.25), { mat: BRASS, light: s > 0 ? 8 : 0, r: 9 });
    // towers of books waiting their turn
    for (const [x, z, k] of [[DX + 1.2, CZ - 4.6, 2], [DX + 1.6, CZ - 4.9, 1], [DX + 0.9, CZ - 5.1, 0], [DX + 4.6, CZ + 1.9, 3], [DX + 4.7, CZ + 1.35, 1], [DX + 4.9, CZ - 1.6, 2], [DX + 4.5, CZ - 1.9, 0]]) { R.prop('cl_tower' + k, x, 0, z, x * 3); R.post(x, z, 0.22, 0.6 + k * 0.25, { walk: false }); }
  });
  for (const s of ['S', 'N']) A.onSide(R, s, 13.3, () => R.at(0, DH, 0, 0, () => {
    tallCase(R, -2.2, 2.2, 4.4, 'dais' + s, { nb: 4, near: 1.8, mid: 2.8, rail: false });
  }));
  R.light(DX - 1.5, 5.5, CZ, { i: 22, r: 12, color: PALE, dir: [1, -0.25, 0], angle: 45, flicker: 0.02, vol: 0.05, size: 1.5 });
}


// ------------------------------------------------------------------ walls and the practice end
function upperCase(g, r, x0, x1, y0, h) {
  // bookcase riding on a corbelled shelf above the benches
  g.m(COAK2); g.bmm(x0 - 0.12, y0 - 0.1, 0, x1 + 0.12, y0, 0.5, 0.02);
  g.m(COAK); for (let x = x0 + 0.1; x <= x1; x += (x1 - x0 - 0.2) / Math.max(1, Math.round((x1 - x0) / 1.3))) bracket(g, x, y0 - 0.1, 0.02, 0.4, 0.4, 0.09);
  A.bookcase(g, x0, x1, h, r, { y0, d: 0.36, base: 0.08, near: 0, mid: y0 + 1.0, arch: true, gilt: true, bay: 1.2, shelf: 0.42 });
}

function walls(R) {
  // south: books riding above the benches, a great clock dial between
  const mid = (BLOCKS[0][1] + BLOCKS[1][0]) / 2;
  R.geo((g) => {
    const r = R.sub('upper');
    for (const [a, b] of BLOCKS) A.gSide(g, R, 'S', (a + b) / 2, () => upperCase(g, r, -(b - a) / 2 + 0.3, (b - a) / 2 - 0.3, 2.75, 2.5));
    A.gSide(g, R, 'S', mid, () => {
      g.in(0, 4.3, 0.02, 0, () => {
        g.m(COAK); cylV(g, 0, 0, 0, 0.78, 0.12, 32); g.m(GILT); ringV(g, 0, 0, 0.13, 0.74, 0.05, 40, 6);
        g.m('classes_csky'); discV(g, 0, 0, 0.125, 0.7, 32);
        g.m(GILT); for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; g.in(Math.cos(a) * 0.58, Math.sin(a) * 0.58, 0.13, [0, 0, a], () => g.bx(-0.06, -0.015, 0, 0.06, 0.015, 0.015)); }
        g.fill(starPts(8, 0.1, 0.3), 0.13);
        for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU; g.rod([Math.cos(a) * 0.78, Math.sin(a) * 0.78, 0.06], [Math.cos(a) * (i % 2 ? 0.95 : 1.1), Math.sin(a) * (i % 2 ? 0.95 : 1.1), 0.06], 0.03, 0.002, 4, false); }
      });
    });
  });
  A.onSide(R, 'S', mid, () => {
    R.mover(0, 4.3, 0.19, 0, (g) => { g.m(GILT); g.prism([[-0.025, -0.1], [0.025, -0.1], [0.012, 0.5], [0, 0.58], [-0.012, 0.5]], 0, 0.012); g.prism([[0, -0.03], [0.36, -0.012], [0.4, 0], [0.36, 0.012], [0, 0.03]], 0.012, 0.024); ell(g, 0, 0, 0.03, 0.05, 0.05, 0.03, 8); }, (t) => ({ rz: -t * 0.05 - 1 }), { key: 'cl_hands' });
  });
    A.onSide(R, 'S', 8.9, () => {
    tallCase(R, -1.2, 1.2, 4.6, 's9', { nb: 2, near: 2.0, mid: 3.0 });
  });
  A.onSide(R, 'N', -1.03, () => R.geo((g) => A.banner(g, 0, 3.0, 0.05, 1.2, 2.4, [0.05, 0.08, 0.2], [0.5, 0.34, 0.12], 2)));
  A.onSide(R, 'N', 5.75, () => R.geo((g) => A.banner(g, 0, 3.0, 0.05, 1.2, 2.4, [0.05, 0.08, 0.2], [0.5, 0.34, 0.12], 0)));
  A.onSide(R, 'S', -11.1, () => A.wallLight(R, 0, 2.3, 0, { light: 7 }));
  A.onSide(R, 'S', -6.6, () => A.wallLight(R, 0, 2.6, 0, { light: 0 }));
  A.onSide(R, 'N', -8.16, () => A.wallLight(R, 0, 2.8, 0, { light: 7 }));
}

function rear(R, magic) {
  const r = R.sub('rear'), PX = -11.6;
  R.geo((g) => {
    M.floorRose(g, PX, CZ, 2.6);
    M.floorRose(g, 0.1, CZ, 1.9);
    // inlaid borders down the practice floor
    g.m('classes_inlayd');
    for (const s of [-1, 1]) { fy(g, BX0 - 0.5, CZ + s * 2.05 - 0.06, DX - 1.2, CZ + s * 2.05 + 0.06, 0.005); }
    g.m('classes_inlay'); for (const s of [-1, 1]) fy(g, BX0 - 0.5, CZ + s * 1.93 - 0.015, DX - 1.2, CZ + s * 1.93 + 0.015, 0.006);
    for (const x of [-4.2, 4.6]) { g.m('classes_inlayd'); annulus(g, x, 0.006, CZ, 0.7, 0.76, 40); g.m('classes_inlay').c(0.8); g.hfill(starPts(8, 0.25, 0.66, 0, x, CZ), 0.006); g.c(1).m('classes_inlayd'); g.hfill(starPts(8, 0.12, 0.36, 0.39, x, CZ), 0.008); }
    g.m('classes_inlayd'); for (const [a, b] of [[BX0 - 0.5, -4.96], [-3.44, -1.8], [2.0, 3.84], [5.36, DX - 1.2]]) fy(g, a, CZ - 0.03, b, CZ + 0.03, 0.005);
  });

  // west wall: window seat under the great window, bookcases either side
  A.onSide(R, 'W', CZ, () => {
    for (const s of [-1, 1]) tallCase(R, s < 0 ? -5.4 : 2.6, s < 0 ? -2.6 : 5.4, 5.0, 'w' + s, { nb: 2, ladder: s > 0 ? 3.6 : undefined, near: 2.2, mid: 3.4 });
    R.solid(0, 0.4, 4.0, 0.8, 0.5);
    R.geo((g) => {
      g.m(COAK); g.bx(-2, 0, 0, 2, 0.42, 0.75, 'yz'); panelling(g, -2, 2, 0.05, 0.4, 0.75, { nx: 5, ny: 1 });
      g.m(COAK2); g.bmm(-2.05, 0.42, 0, 2.05, 0.47, 0.8, 0.015);
      for (const s of [-1, 1]) { g.m(COAK); g.bmm(s * 2.05 - 0.06, 0, 0, s * 2.05 + 0.06, 0.85, 0.82, 0.02); g.m(COAK2); finial(g, s * 2.05, 0.85, 0.75, 0.2, 0.05); }
      g.m('classes_blue'); g.soft(0, 0.52, 0.4, 3.9, 0.1, 0.68, 0.04, 0.01, 1);
      C.drapes(g, 1.95, 8.25, { w: 0.5, mat: 'classes_blue', rod: BRASS, z: 0.3, bot: 1.0, tie: 0.3, drop: 0.7 });
    });
    for (let i = 0; i < 6; i++) R.prop('cl_cushion', -1.6 + i * 0.64 + jit(r, 0.1), 0.8, 0.14, jit(r, 0.3), { tint: CLOTHS[(i * 3) % 7], rot: [1.25, 0, 0], s: 0.95 });
    R.movable('cl_tome', 0.7, 0.58, 0.55, 1.3, { tint: SPINES[0] }); R.prop('cl_openbook', -0.8, 0.58, 0.55, 0.3);
  });


  // south-west: more books and the banishing cushions
  A.onSide(R, 'S', -13.9, () => tallCase(R, -1.8, 1.8, 4.6, 'sw', { nb: 3, near: 2.0, mid: 3.0 }));
  M.cushionHamper(R, -11.0, Z0 + 0.6, 0.08, 'h1');
  R.geo((g) => A.gSide(g, R, 'S', -11.0, () => A.banner(g, -0.1, 3.3, 0.02, 1.1, 2.3, [0.3, 0.06, 0.05], [0.55, 0.38, 0.12], 0)));

  // north-west: summoning practice — a dresser of oddments and target hoops
  A.onSide(R, 'N', -14.6, () => {
    R.solid(0, 0.3, 2.2, 0.6, 2.4);
    R.geo((g) => {
      A.bookcase(g, -1.1, 1.1, 2.6, R.sub('nw'), { d: 0.45, cup: 0.9, nb: 2, shelf: 0.55, fill: () => true, crest: 'urn' });
    });
    const items = ['cl_goblet', 'cl_bell', 'cl_pineapple', 'cl_teapot', 'cl_trophy', 'vase', 'cl_hourglass', 'cl_orb', 'jug', 'cl_globe_s'];
    // shelf heights follow bookcase(): inner = 2.6-0.9-0.06, 4 shelves
    const sh = (2.6 - 0.9 - 0.06) / 4; let k = 0;
    for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) {
      const n = items[(k++ * 3 + j) % items.length], x = -0.78 + i * 0.52, y = 0.9 + j * sh;
      const o = { s: n === 'vase' ? 0.7 : n === 'cl_trophy' ? 0.75 : 1.15, tint: n === 'vase' || n === 'jug' || n === 'cl_orb' ? mul(r.pick(CLOTHS), 2) : undefined };
      if (j === 0 && (n === 'vase' || n === 'jug')) R.breakable(n, x, y, 0.3, 0, o);
      else if (j < 2 && /goblet|bell|pine|teapot/.test(n)) R.movable(n, x, y, 0.3, jit(r, 1), o);
      else R.prop(n, x, y, 0.3, jit(r, 1), o);
    }
  });
  // banishing targets: painted boards on stands with hoops
  [[-13.6, Z1 - 1.5, 2.6], [-9.6, Z1 - 1.2, -2.7]].forEach(([x, z, yaw], i) => {
    R.post(x, z, 0.35, 2.2, { walk: false });
    const st = { k: 0, a: 0 }, q = cue(R, x, 1.6, z), hit = () => { st.k = 1; q.sound('bell', 0.35); q.burst('sparkle', [1, 0.8, 0.4], 0.8); };
    R.geo((g) => g.in(x, 0, z, yaw, () => { g.m(COAK); C.tripod(g, 0, 0, 0, 0.4, 0.4, 0.03); turned(g, 0, 0.3, 0, 0.8, 0.04, 'col'); g.m(BRASS); ringV(g, 0, 1.62, 0, 0.55, 0.03, 32, 6); }));
    R.mover(x, 1.62, z, yaw, (g) => g.in(0, 0, -0.02, [HP, 0, 0], () => {
      g.m(COAK2); g.cyl(0, 0, 0, 0.46, 0.46, 0.04, 28, 3);
      [[0.44, [0.08, 0.12, 0.3]], [0.34, [0.7, 0.62, 0.48]], [0.24, [0.4, 0.07, 0.05]], [0.14, [0.7, 0.62, 0.48]], [0.07, [0.75, 0.5, 0.12]]].forEach(([rr, c], j) => { g.m('paint').c(c); g.disc(0, 0.042 + j * 0.002, 0, rr, 28); g.disc(0, -0.002 - j * 0.002, 0, rr, 28, -1); });
    }), (t, dt) => { st.k = Math.max(0, st.k - dt * 0.5); st.a += dt * st.k * 14; if (st.k === 0) st.a += (Math.round(st.a / PI) * PI - st.a) * Math.min(1, dt * 4); return { ry: st.a + Math.sin(t + i) * 0.05 }; },
    { key: 'cl_target', state: st, use: hit, useY: 0, r: 0.6, kind: 'target', tags: ['target'], prompt: '击中靶心 Hit the target', actions: { hit } });
  });
  // cushions strewn where practice left them
  for (const [x, z] of [[-13.0, 2.6], [-12.2, 3.3], [-10.4, 3.6], [-13.9, -1.9], [-10.0, -2.6]]) R.movable('cl_cushion', x, 0.01, z, r() * 6, { tint: r.pick(CLOTHS) });
  R.movable('cl_stool', -9.9, 0, 2.2, 0.3);
  R.movable('cl_cchair', -14.6, 0, -2.9, 1.9);

  // a reading corner by the north-west window
  R.at(-8.2, 0, Z1 - 1.6, 0, () => {
    R.post(0, 0, 0.55, 0.75); R.geo((g) => M.roundTable(g, 0.55, 0.74));
    M.teaService(R, 0, 0.74, 0, { id: 'c' });
    R.prop('cl_stack0', 0.25, 0.74, 0.2, 1, { s: 0.8 });
  });
  R.prop('globe', -6.6, 0, Z1 - 0.9, 0.5);
  A.easelBoard(R, 8.6, CZ + 3.6, -HP - 0.6, 1.8, 1.2, (g, rr, w, h, z) => M.charmChalk(g, rr, w, h, z, 1));
  // enchanted objects circling over the practice rose
  M.floatFeathers(R, PX - 0.8, 3.3, CZ, { n: 9, rad: 1.4, hy: 0.8, v: 0, st: magic, s: 1.6 });
  let tt = 0;
  R.mover(PX - 0.8, 3.0, CZ, 0, (g) => {
    const tr = rng(8);
    for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; g.in(Math.cos(a) * 1.5, Math.sin(i * 2.1) * 0.4, Math.sin(a) * 1.5, [tr() * 2, tr() * 6, tr()], () => { if (i % 2) flatBook(g, 0.26, 0.07, 0.34, mul(SPINES[i * 2], 1.3), true); else g.in(0, 0, 0, [0, 0, 0.3], () => openBook(g, 0.5, 0.34, SPINES[i + 3])); }); }
  }, (t, dt) => { tt += dt * (0.12 + magic.k * 1.2); return { ry: tt, y: Math.sin(t * 0.5) * 0.15 + magic.lift * 0.6 }; }, { key: 'cl_orbit', pad: 3 });
  R.sprite('sparkle', PX, 2.6, CZ, 2.2, 1, { color: [1, 0.85, 0.55], i: 0.5, always: true });
}

function overhead(R, magic) {
  const spots = [[-13.5, 4.8, -1.6, 16], [-11.5, 5.4, 2.4, 0], [-3.6, 4.7, 1.2, 16], [-2.2, 5.3, -2.4, 0], [0.2, 4.3, -0.6, 14], [3.0, 5.1, 2.3, 0], [4.6, 4.5, -1.0, 16], [8.6, 4.6, 1.0, 16], [12.6, 5.4, -1.5, 0], [-14.6, 5.4, 1.8, 0]];
  spots.forEach(([x, y, z, l], i) => M.floatCandles(R, x, y - 0.3, CZ + z, { per: 8, v: i % 4, s: 1.25, spread: [1.7, 0.7, 1.4], light: l, r: 12, key: 'c' + i, interact: i === 4 }));
  // lower strays within reach
  for (const [x, z] of [[-12.5, -3.6], [8.0, -2.6]]) M.floatCandles(R, x, 2.4, CZ + z, { per: 3, v: 1, spread: [0.4, 0.2, 0.4], amp: [0.15, 0.1, 0.15], interact: true, key: 'lo' + x });
  M.floatFeathers(R, -3.0, 2.9, CZ + 0.4, { n: 9, rad: 1.7, hy: 0.7, v: 2, st: magic, s: 1.35 });
  M.floatFeathers(R, 3.6, 3.1, CZ - 0.3, { n: 9, rad: 1.7, hy: 0.7, v: 1, st: magic, s: 1.35 });
  M.floatFeathers(R, 9.6, 3.4, CZ + 0.6, { n: 7, rad: 1.3, hy: 0.5, v: 3, st: magic, s: 1.25 });
  const loop = (cx, cy, ax, az, sp) => (t) => [cx + Math.sin(t * sp) * ax, cy + Math.sin(t * sp * 2) * 0.4, CZ + Math.sin(t * sp * 2) * az];
  M.flyingBook(R, [2, 4.0, CZ], loop(1, 4.0, 5, 1.6, 0.16), { v: 0, ph: 3 });
  M.flyingBook(R, [2, 4.0, CZ], loop(0.5, 4.6, 4.5, 1.8, -0.13), { v: 1, ph: 9 });
  // practice cushions bobbing over the smaller floor roses
  [[-4.2, 0], [4.6, 1]].forEach(([x, k]) => {
    for (let i = 0; i < 3; i++) R.movable('cl_cushion', x + Math.cos(i * 2.1 + k) * 0.55, 0.012 + (i === 2 ? 0.15 : 0), CZ + Math.sin(i * 2.1 + k) * (i === 2 ? 0.1 : 0.5), i * 1.3 + k, { tint: mul(CLOTHS[(i * 2 + k * 3) % 7], 0.85) });
    R.mover(x, 1.5 + k * 0.3, CZ, 0, (g) => { g.m('classes_velvet').c(mul(CLOTHS[k ? 2 : 0], 1.1)); g.soft(0, 0, 0, 0.46, 0.15, 0.46, 0.07, 0.05, 2); g.c(1).m('wool_gold'); for (const a of [-1, 1]) for (const b of [-1, 1]) g.ball(a * 0.23, 0, b * 0.23, 0.025, 6); },
      (t) => ({ y: Math.sin(t * 1.1 + k * 2) * 0.12 + magic.lift * 0.8, ry: t * 0.4 + k, rx: Math.sin(t * 0.8 + k) * 0.2, rz: Math.cos(t * 0.6) * 0.15 }), { key: 'cl_fcush' + k, pad: 2 });
    R.sprite('sparkle', x, 1.4 + k * 0.3, CZ, 0.5, 1, { color: [1, 0.85, 0.55], i: 0.35, always: true });
  });
  M.flyingBook(R, [-12.5, 4.4, CZ], (t) => [-13.0 + Math.cos(t * 0.4) * 1.8, 4.4 + Math.sin(t * 0.8) * 0.3, CZ + Math.sin(t * 0.4) * 2.4], { v: 2, ph: 2 });
}

function build(R) {
  const magic = R.state('leviosa', { on: false, k: 0, lift: 0 }); magic.n = 0; magic.k ||= 0; magic.lift ||= 0;
  R.update((dt) => { magic.k = Math.max(0, magic.k - dt * 0.3); magic.lift += ((magic.on ? 1.2 : 0) - magic.lift) * Math.min(1, dt * 1.5); });
  structure(R);
  banks(R, magic);
  front(R, magic);
  walls(R);
  rear(R, magic);
  overhead(R, magic);
  R.windows.forEach((w, i) => {
    R.light(w.x + w.nx * 2.2, 5.0, w.z + w.nz * 2.2, { mode: 'day', keep: true, color: [1, 0.84, 0.62], i: 42, r: 14, size: 2.5, flicker: 0, vol: 0.12 });
    if (i % 2 === 0) R.light(w.x + w.nx, 6.5, w.z + w.nz, { mode: 'night', i: 16, r: 12, color: MOON, size: 1.5, flicker: 0, vol: 0.3, dir: [w.nx, -0.9, w.nz], angle: 40 });
  });
  R.emit(0, 3.5, CZ, { rate: 8, box: [12, 2.5, 3.5], velocity: [0.03, 0.02, -0.02], speed: 0.05, life: 8, size: 0.016, sizeEnd: 0.016, color: [1, 0.85, 0.6], intensity: 0.8, alpha: 0.5, alphaEnd: 0, fadeIn: 2, turbulence: 0.05, shape: 'glow' });
  R.node(0, CZ, 0); R.node(-8.39, CZ, 1); R.node(8.4, CZ, 2);
  R.view([-9.0, 2.7, CZ - 1.0], [8, 2.7, CZ + 0.5], 70);
  R.view([11.2, 3.3, CZ + 1.4], [-6, 2.0, CZ - 0.5], 72);
  R.view([8.9, 2.0, CZ - 1.3], [12.6, 1.45, CZ + 0.3], 62);
  R.view([-3.5, 3.3, Z0 + 0.9], [4, 1.0, CZ + 3], 72);
}
