// Victorian iron-and-glass houses and the kitchen garden.
import { Geo, TAU, add, sub, mul, mad, cross, norm, lerp, clamp, smoothstep, noise2, rng, spline, dist, mix3, AN } from './geo.js';
import { setupGlass } from './glass.js';
import { PLANTS, CROPS } from './plants.js';
import { finial, gableRoof, sides, wall, hole, doorIn, windowIn, chimney, keep } from './arch.js';
import { pot, barrel, lantern, scroll, signBoard, track, patch, drystone, fence, placeLamp, placeBench, sack, crate, table, bush, hedge, cauldron, bucket } from './props.js';

// instanced plant catalogue: name -> [fn, potRadius]
const CAT = {
  fern: [(g, R) => PLANTS.fern(g, R, 0.8), 0.16], fernL: [(g, R) => PLANTS.fern(g, R, 1.6), 0.3],
  herb: [(g, R) => PLANTS.herb(g, R, 0.45), 0.13], herb2: [(g, R) => PLANTS.herb(g, R, 0.5, 'gh_card2'), 0.13],
  flowers: [(g, R) => PLANTS.flowers(g, R, 0.45), 0.14],
  broadleaf: [(g, R) => PLANTS.broadleaf(g, R, 0.6), 0.16], broadleafL: [(g, R) => PLANTS.broadleaf(g, R, 1.7, 'leaf_dark'), 0.4],
  varieg: [(g, R) => PLANTS.broadleaf(g, R, 0.9, 'leaf_var'), 0.22], redleaf: [(g, R) => PLANTS.broadleaf(g, R, 1.3, 'leaf_red'), 0.3],
  palm: [(g, R) => PLANTS.palm(g, R, 1.3), 0.5], palmS: [(g, R) => PLANTS.palm(g, R, 0.7), 0.35],
  mandrake: [(g, R) => PLANTS.mandrake(g, R, 1.1), 0.15],
  tentacula: [(g, R) => PLANTS.tentacula(g, R, 1.25), 0], tentS: [(g, R) => PLANTS.tentacula(g, R, 0.4), 0.2],
  pods: [(g, R) => PLANTS.puffpod(g, R, 0.8), 0.2], podsG: [(g, R) => PLANTS.puffpod(g, R, 1.2, 'glow_green'), 0.3], podsM: [(g, R) => PLANTS.puffpod(g, R, 1.3, 'glow_moon'), 0.28],
  umb: [(g, R) => PLANTS.umbrella(g, R, 1.0, 'petal'), -1], umb2: [(g, R) => PLANTS.umbrella(g, R, 0.8, 'petal_rose'), -1], umb3: [(g, R) => PLANTS.umbrella(g, R, 0.9, 'petal_cream'), -1], umbG: [(g, R) => PLANTS.umbrella(g, R, 0.9, 'petal_glow'), -1],
  spiral: [(g, R) => PLANTS.spiral(g, R, 1.0), 0.25], spiralA: [(g, R) => PLANTS.spiral(g, R, 0.6, 'glow_amber'), 0.18],
  cactus: [(g, R) => PLANTS.cactus(g, R, 0.8), 0.2], cactusL: [(g, R) => PLANTS.cactus(g, R, 2.2), 0],
  snapper: [(g, R) => PLANTS.snapper(g, R, 1.0), 0.25], snapS: [(g, R) => PLANTS.snapper(g, R, 0.5), 0.15],
  fungus: [(g, R) => PLANTS.fungus(g, R, 1.2), 0], fungusM: [(g, R) => PLANTS.fungus(g, R, 0.9, 'glow_moon'), 0], fungusA: [(g, R) => PLANTS.fungus(g, R, 0.5, 'glow_amber'), 0.18],
  moon: [(g, R) => PLANTS.moonflower(g, R, 1.1), 0.25],
  bulb: [(g, R) => PLANTS.bulb(g, R, 0.8), 0.2], bulbL: [(g, R) => PLANTS.bulb(g, R, 1.8), 0],
  snare: [(g, R) => PLANTS.snare(g, R, 1.3), 0],
  reeds: [(g, R) => PLANTS.reeds(g, R, 1.2), 0.25],
  vine: [(g, R) => PLANTS.hangingVine(g, R, 2.2), -1], vineR: [(g, R) => PLANTS.hangingVine(g, R, 1.8, 'gh_card2'), -1],
  basket: [(g, R) => { g.m('straw_old'); g.rev([[0, -0.75], [0.2, -0.7], [0.3, -0.5]], 8); g.m('iron'); for (let i = 0; i < 3; i++) g.rod([Math.cos(i * 2.1) * 0.3, -0.5, Math.sin(i * 2.1) * 0.3], [0, 0, 0], 0.006, 0.006, 3); g.push(); g.translate(0, -0.5, 0); PLANTS.fern(g, R, 0.7); PLANTS.hangingVine(g, R, 1.0); g.pop(); }, -1],
  shrub: [(g, R) => PLANTS.shrubIn(g, R, 1.5), 0.4], shrubR: [(g, R) => PLANTS.shrubIn(g, R, 1.3, 'gh_card2'), 0.35],
};

const THEMES = [
  { frame: 'paint_white', glass: 'glass1', base: 'brick', style: 'pitch', bench: ['herb', 'flowers', 'fern', 'herb', 'broadleaf', 'flowers', 'cactus', 'mandrake'], floor: ['shrub', 'fernL', 'broadleafL', 'palmS', 'reeds'], hang: ['basket', 'basket', 'vine'], light: [1, 0.7, 0.4] },
  { frame: 'paint_gh', glass: 'glass2', base: 'brick_old', style: 'curve', bench: ['mandrake', 'mandrake', 'bulb', 'pods', 'spiralA', 'varieg', 'fungusA', 'herb2', 'fern', 'broadleaf', 'herb'], floor: ['palm', 'bulbL', 'podsG', 'varieg', 'shrub', 'broadleafL', 'fernL', 'palmS'], hang: ['umb', 'vine', 'umb2', 'basket', 'umb3', 'vine'], light: [1, 0.68, 0.38] },
  { frame: 'paint_green', glass: 'glass3', base: 'rubble_dark', style: 'gothic', bench: ['tentS', 'snapS', 'cactus', 'herb2', 'snapper', 'bulb', 'fern', 'herb2'], floor: ['tentacula', 'snare', 'cactusL', 'redleaf', 'shrubR', 'snapper', 'fungus'], hang: ['vineR', 'vine', 'umb2'], light: [0.9, 0.75, 0.45] },
  { frame: 'paint_cream', glass: 'glass4', base: 'rubble', style: 'dome', bench: ['moon', 'spiralA', 'fern', 'fungusA', 'flowers', 'varieg'], floor: ['palm', 'podsM', 'spiral', 'moon', 'fungusM', 'fernL', 'fungus'], hang: ['umbG', 'vine', 'umbG'], light: [0.8, 0.8, 0.95] },
];

/** half cross-section from the top of the dwarf wall to the ridge: [[x,y],...] */
function profile(style, hw, y0, H, n) {
  const p = [];
  if (style === 'pitch') { const e = 3.0; for (let i = 0; i <= 2; i++) p.push([hw, lerp(y0, e, i / 2)]); for (let i = 1; i <= 4; i++) p.push([hw * (1 - i / 4), lerp(e, H, i / 4)]); }
  else if (style === 'curve') { const e = 2.2; p.push([hw, y0], [hw, e]); for (let i = 1; i <= n; i++) { const a = (i / n) * Math.PI / 2; p.push([hw * Math.cos(a), e + (H - e) * Math.sin(a)]); } }
  else if (style === 'gothic') { const e = 2.6; p.push([hw, y0], [hw, e]); const rise = H - e, r = (hw * hw + rise * rise) / (2 * hw), a1 = Math.acos((r - hw) / r); for (let i = 1; i <= n; i++) { const a = (i / n) * a1; p.push([Math.max(0, hw - r + r * Math.cos(a)), e + r * Math.sin(a)]); } }
  else { const e = 2.8; p.push([hw, y0], [hw, e]); for (let i = 1; i <= n; i++) { const t = i / n; p.push([hw * (1 - t), e + (H - e) * (1 - Math.pow(1 - t, 1.8)) ]); } }
  p[p.length - 1][0] = 0;
  return p;
}
const heightAt = (prof, x) => { x = Math.abs(x); for (let i = 1; i < prof.length; i++) if (prof[i][0] <= x && prof[i - 1][0] >= x && prof[i - 1][0] > prof[i][0]) return lerp(prof[i - 1][1], prof[i][1], (prof[i - 1][0] - x) / (prof[i - 1][0] - prof[i][0])); return prof[prof.length - 1][1]; };

function glassQuad(g, a, b, c, d, uv, pane) { g._u0 = pane[0]; g._u1 = pane[1]; g.quv(a, b, c, d, uv); g._u0 = g._u1 = 0; }

function house(g, S, F, th, idx, grp, spec) {
  const { hw, hl, H, y0, bays } = spec, bay = (hl * 2) / bays;
  const prof = profile(th.style, hw, y0, H, g.lo ? 3 : g.hi ? 8 : 5);
  const full = [...prof.map(([x, y]) => [x, y]), ...prof.slice(0, -1).reverse().map(([x, y]) => [-x, y])]; // +x bottom -> ridge -> -x bottom
  const acc = [0]; for (let i = 1; i < full.length; i++) acc.push(acc[i - 1] + Math.hypot(full[i][0] - full[i - 1][0], full[i][1] - full[i - 1][1]));
  const paneW = bay / 4, paneH = 0.9;
  const dome = th.style === 'dome' ? { r: hw * 0.95, z0: -bay * 1.5, z1: bay * 1.5 } : null;

  // ---- plinth & floor ----
  g.m(th.base); g.c(1);
  const t = 0.3, dw = 1.0;
  for (const s of [-1, 1]) {
    g.b(s * hw - t / 2, -1.5, -hl - t / 2, s * hw + t / 2, y0, hl + t / 2, { ch: 0.02, skip: 'y' });
    for (const e of [-1, 1]) g.b(e * dw, -1.5, s * hl - t / 2, e * (hw - t / 2), y0, s * hl + t / 2, { ch: 0.02, skip: 'y' });
  }
  if (!g.lo) { g.m('trim'); g.c(0.85); for (const s of [-1, 1]) { g.b(s * hw - 0.2, y0 - 0.02, -hl - 0.2, s * hw + 0.2, y0 + 0.08, hl + 0.2, 0.02); for (const e of [-1, 1]) g.b(e * dw, y0 - 0.02, s * hl - 0.2, e * (hw - 0.2), y0 + 0.08, s * hl + 0.2, 0.02); } }
  g.m('flags'); g.ex(0); g.c(0.8); g.q([-hw, 0.08, hl], [hw, 0.08, hl], [hw, 0.08, -hl], [-hw, 0.08, -hl]); g.ex(1); g.c(1);
  for (const s of [-1, 1]) { g.m('flags'); g.b(-dw - 0.3, -0.5, s * hl, dw + 0.3, 0.08, s * (hl + 1.2), { ch: 0.02, skip: 'y' }); }

  // ---- glazing ----
  g.m(th.glass); g.group = grp;
  const inDome = (z) => dome && z > dome.z0 - 0.01 && z < dome.z1 + 0.01;
  const wallTop = prof.findIndex((p, i) => i > 0 && prof[i + 1] && prof[i + 1][0] < hw - 0.01);
  for (let b = 0; b < bays; b++) {
    const z0 = -hl + b * bay, z1 = z0 + bay;
    for (let i = 0; i < full.length - 1; i++) {
      const isWall = i < wallTop || i >= full.length - 1 - wallTop;
      if (dome && inDome(z0) && inDome(z1) && !isWall) continue;
      const A = full[i], B = full[i + 1];
      // v runs up the slope on both halves
      const half = acc[acc.length - 1] / 2, va = acc[i] <= half + 1e-6 && i < prof.length - 1 ? acc[i] : acc[acc.length - 1] - acc[i], vb = i < prof.length - 1 ? acc[i + 1] : acc[acc.length - 1] - acc[i + 1];
      glassQuad(g, [A[0], A[1], z1], [A[0], A[1], z0], [B[0], B[1], z0], [B[0], B[1], z1], [-z1, va, -z0, va, -z0, vb, -z1, vb], [paneW, paneH]);
    }
  }
  // gable ends
  const doorH = 2.7;
  for (const s of [-1, 1]) {
    const z = s * hl, cols = g.lo ? 4 : 10;
    for (let i = 0; i < cols; i++) {
      let xa = lerp(-hw, hw, i / cols), xb = lerp(-hw, hw, (i + 1) / cols);
      const mid = (xa + xb) / 2, yb = Math.abs(mid) < dw ? doorH : y0;
      const ya = Math.max(yb, heightAt(prof, xa)), yc = Math.max(yb, heightAt(prof, xb));
      const P = [[xa, yb, z], [xb, yb, z], [xb, yc, z], [xa, ya, z]];
      if (s > 0) glassQuad(g, P[0], P[1], P[2], P[3], [xa, yb, xb, yb, xb, yc, xa, ya], [0.5, paneH]);
      else glassQuad(g, P[1], P[0], P[3], P[2], [-xb, yb, -xa, yb, -xa, ya, -xb, yc], [0.5, paneH]);
    }
  }
  g.group = 0;

  // ---- ironwork ----
  g.m(th.frame); g.c(1);
  const rib = (z, w) => {
    const path = full.map(([x, y]) => [x, y, z]);
    if (g.lo) return;
    const segs = dome && inDome(z) && Math.abs(Math.abs(z) - dome.z1) > 0.01 ? [path.slice(0, wallTop + 1), path.slice(full.length - 1 - wallTop)] : [path];
    for (const pth of segs) {
      if (g.hi) g.sweep(pth, [[w, -w * 1.6], [w, w * 0.6], [-w, w * 0.6], [-w, -w * 1.6]], { up: [0, 0, 1], closed: false });
      else g.tube(pth, w * 1.3, { seg: 3 });
    }
  };
  for (let b = 0; b <= bays; b++) rib(-hl + b * bay, b === 0 || b === bays ? 0.07 : 0.045);
  // purlins
  if (!g.lo) {
    const every = g.hi ? (prof.length > 8 ? 2 : 1) : 3;
    for (let i = 1; i < full.length - 1; i++) {
      const k = Math.min(i, full.length - 1 - i); if (k !== wallTop && k % every) continue; if (i === prof.length - 1) continue;
      const [x, y] = full[i];
      const runs = dome && k > wallTop ? [[-hl, dome.z0], [dome.z1, hl]] : [[-hl, hl]];
      for (const [a, b] of runs) g.beam([x, y, a], [x, y, b], 0.05, 0.06, { ch: 0, skip: 'yY' });
    }
    // gutter
    for (const s of [-1, 1]) { const y = prof[wallTop][1]; g.beam([s * (hw + 0.08), y, -hl - 0.1], [s * (hw + 0.08), y, hl + 0.1], 0.14, 0.12, { ch: 0.02 }); if (g.hi) for (const z of [-hl + 0.3, hl - 0.3]) g.rod([s * (hw + 0.2), 0, z], [s * (hw + 0.2), y, z], 0.045, 0.045, 6); }
  }
  // ridge + cresting
  const ridgeRuns = dome ? [[-hl, dome.z0 + 0.5], [dome.z1 - 0.5, hl]] : [[-hl, hl]];
  for (const [a, b] of ridgeRuns) {
    g.beam([0, H, a - 0.1], [0, H, b + 0.1], 0.16, 0.2, { ch: 0.02 });
    if (!g.lo) {
      g.beam([0, H + 0.42, a], [0, H + 0.42, b], 0.03, 0.03, { ch: 0 });
      if (g.hi) for (let z = a + 0.2; z < b; z += 0.4) { g.beam([0, H + 0.1, z], [0, H + 0.62, z], 0.025, 0.025, { ch: 0, skip: 'yY' }); g.beam([0, H + 0.12, z], [0, H + 0.42, z + 0.2], 0.018, 0.018, { ch: 0, skip: 'yY' }); g.beam([0, H + 0.42, z + 0.2], [0, H + 0.12, Math.min(b, z + 0.4)], 0.018, 0.018, { ch: 0, skip: 'yY' }); }
    }
  }
  for (const s of [-1, 1]) finial(g, 0, H, s * hl, 1.3, th.frame);
  // end framing and doors
  for (const s of [-1, 1]) {
    g.push(); g.transform([0, 0, s * hl], s > 0 ? 0 : Math.PI);
    g.m(th.frame);
    if (!g.lo) {
      for (let x = -hw + 1; x < hw - 0.1; x += 1) { if (Math.abs(x) < dw - 0.01) { g.beam([x, doorH, 0], [x, heightAt(prof, x), 0], 0.05, 0.06, { ch: 0 }); continue; } g.beam([x, Math.abs(Math.abs(x) - dw) < 0.01 ? 0 : y0, 0], [x, heightAt(prof, x), 0], Math.abs(Math.abs(x) - dw) < 0.01 ? 0.12 : 0.05, 0.08, { ch: 0 }); }
      g.beam([-hw, doorH, 0], [hw, doorH, 0], 0.08, 0.1, { ch: 0 });
      if (g.hi) { // fan tracery over the door
        const r = Math.min(1.6, H - doorH - 1.2), arc = []; for (let i = 0; i <= 12; i++) { const a = (i / 12) * Math.PI; arc.push([Math.cos(a) * r, doorH + Math.sin(a) * r, 0.02]); }
        g.tube(arc, 0.035, { seg: 4 }); for (let i = 1; i < 6; i++) { const a = (i / 6) * Math.PI; g.beam([0, doorH, 0.02], [Math.cos(a) * r, doorH + Math.sin(a) * r, 0.02], 0.03, 0.03, { ch: 0 }); }
      }
    }
    // door leaves: one open, one closed (house three keeps both nearly shut but passable)
    for (const e of [-1, 1]) {
      if (g.lo) break;
      g.push(); g.translate(e * dw, 0.08, 0.05); g.rotateY(e * (e > 0 ? -1.9 : -(idx === 2 ? 1.3 : 1.75)) );
      const w = dw - 0.05, X = (v) => -e * v;
      g.m(th.frame);
      g.b(X(0), 0, -0.03, X(w), 1.0, 0.03, 0.01);
      for (const v of [0.04, w - 0.04]) g.b(X(v - 0.04), 1.0, -0.03, X(v + 0.04), doorH - 0.1, 0.03, 0);
      g.b(X(0), doorH - 0.2, -0.03, X(w), doorH - 0.1, 0.03, 0);
      g.m(th.glass); g.group = grp; const xa = Math.min(X(0.08), X(w - 0.08)), xb = Math.max(X(0.08), X(w - 0.08));
      glassQuad(g, [xa, 1, 0], [xb, 1, 0], [xb, doorH - 0.2, 0], [xa, doorH - 0.2, 0], [0, 0, xb - xa, 0, xb - xa, 1.5, 0, 1.5], [(xb - xa) / 2, 0.5]);
      g.group = 0; g.pop();
    }
    g.m(th.frame);
    if (s > 0 && !g.lo) { signBoard(g, 'gh' + (idx + 1), 0, doorH + 0.32, 1.9, 0.12); if (idx === 2) signBoard(g, 'danger', 2.2, 1.6, 1.3, 0.1); }
    g.pop();
  }

  // ---- central dome ----
  if (dome) {
    const yb = prof[wallTop][1], R0 = hw + 0.25, drum = H - 1.2 - yb + 0.0, seg = g.lo ? 8 : 16, yd = yb + Math.max(2.5, drum);
    // octagonal-ish drum rising out of the roof, then an ogee dome
    const r = hw;
    const dprof = [[r, yb], [r, yd]]; const nd = g.lo ? 3 : 8;
    for (let i = 1; i <= nd; i++) { const a = (i / nd) * Math.PI / 2; dprof.push([Math.max(0.9, r * Math.cos(a)), yd + r * 0.95 * Math.sin(a)]); }
    const topY = dprof[dprof.length - 1][1];
    g.m(th.glass); g.group = grp; g._u0 = (TAU * r) / 32; g._u1 = paneH;
    const N = g.lo ? 8 : 16; let v = 0;
    for (let i = 0; i < dprof.length - 1; i++) {
      const [ra, ya] = dprof[i], [rb, yb2] = dprof[i + 1], l = Math.hypot(rb - ra, yb2 - ya), circ = TAU * r;
      for (let k = 0; k < N; k++) { const a0 = (k / N) * TAU, a1 = ((k + 1) / N) * TAU, P = (rr, y, a) => [Math.cos(a) * rr, y, -Math.sin(a) * rr];
        g.quv(P(ra, ya, a0), P(ra, ya, a1), P(rb, yb2, a1), P(rb, yb2, a0), [(k / N) * circ, v, ((k + 1) / N) * circ, v, ((k + 1) / N) * circ, v + l, (k / N) * circ, v + l]); }
      v += l;
    }
    g._u0 = g._u1 = 0; g.group = 0; g.m(th.frame);
    if (!g.lo) {
      for (let k = 0; k < N; k++) { const a = (k / N) * TAU; g.tube(dprof.map(([rr, y]) => [Math.cos(a) * rr, y, -Math.sin(a) * rr]), 0.05, { seg: g.hi ? 4 : 3 }); }
      for (const i of [0, 1, 4]) if (dprof[i]) g.torus(0, dprof[i][1], 0, dprof[i][0], i === 1 ? 0.1 : 0.06, N, 4);
      for (let k = 0; k < 8; k++) { const a = (k / 8) * TAU + 0.39; g.rod([Math.cos(a) * (r - 0.6), 0, Math.sin(a) * (r - 0.6)], [Math.cos(a) * (r - 0.6), yd + 0.8, Math.sin(a) * (r - 0.6)], 0.09, 0.07, 8); }
    }
    // closing the junction between nave roof and drum: skirts
    g.m('lead'); g.c(0.8);
    for (const sz of [-1, 1]) for (const sx of [-1, 1]) { const zz = sz * dome.z1; for (let i = wallTop; i < prof.length - 1; i++) { const A = [sx * prof[i][0], prof[i][1], zz], B = [sx * prof[i + 1][0], prof[i + 1][1], zz]; const zc = (x) => sz * Math.sqrt(Math.max(0, r * r - x * x)); const C = [B[0], B[1], Math.abs(zc(B[0])) < Math.abs(zz) ? zc(B[0]) : zz], D = [A[0], A[1], Math.abs(zc(A[0])) < Math.abs(zz) ? zc(A[0]) : zz]; g.qo(A, B, C, D, [0, 1, 0]); g.qo(A, B, C, D, [0, -1, 0]); } }
    // lantern cupola
    g.m(th.frame); g.c(1);
    g.rev([[1.1, topY - 0.1], [1.1, topY + 0.1], [0.8, topY + 0.15]], 12);
    g.m('lamp_soft'); g.group = grp; g.c(0.05, 0.05, 0.06); g.rev([[0.7, topY + 0.15], [0.7, topY + 1.1]], 8); g.group = 0; g.c(1);
    g.m('verdigris'); g.rev([[0.95, topY + 1.1], [0.8, topY + 1.4], [0.4, topY + 1.9], [0.1, topY + 2.6], [0, topY + 2.8]], g.seg(12, 6), { crease: 60 });
    finial(g, 0, topY + 2.7, 0, 1.4, 'gold');
  } else if (th.style === 'pitch' || th.style === 'gothic') {
    // ridge ventilator lantern
    const L = bay * 1.5; g.m(th.frame);
    const yb = heightAt(prof, 1.0);
    g.m(th.glass); g.group = grp;
    for (const s of [-1, 1]) { const z = s * L; s > 0 ? glassQuad(g, [1, yb, z], [1, yb, -z], [1, H + 0.5, -z], [1, H + 0.5, z], [0, 0, 2 * L, 0, 2 * L, 1.5, 0, 1.5], [0.5, 0.75]) : glassQuad(g, [-1, yb, z], [-1, yb, -z], [-1, H + 0.5, -z], [-1, H + 0.5, z], [0, 0, 2 * L, 0, 2 * L, 1.5, 0, 1.5], [0.5, 0.75]);
      glassQuad(g, [-s, yb, z], [s, yb, z], [s, H + 0.5, z], [-s, H + 0.5, z], [0, 0, 2, 0, 2, 1.5, 0, 1.5], [0.5, 0.75]); }
    g.group = 0; g.m(th.frame);
    if (!g.lo) for (let z = -L; z <= L + 0.01; z += L / 3) for (const s of [-1, 1]) g.beam([s, yb, z], [s, H + 0.5, z], 0.07, 0.07, { ch: 0 });
    g.in(0, 0, 0, Math.PI / 2, () => { g.m('verdigris'); const w = 1.3; for (const s of [-1, 1]) { g.qo([-L - 0.2, H + 0.45, s * w], [L + 0.2, H + 0.45, s * w], [L + 0.2, H + 1.3, 0], [-L - 0.2, H + 1.3, 0], [0, 1, s]); g.qo([-L - 0.2, H + 0.44, s * w], [L + 0.2, H + 0.44, s * w], [L + 0.2, H + 1.29, 0], [-L - 0.2, H + 1.29, 0], [0, -1, 0]); g.t3([s * L, H + 0.5, -1], [s * L, H + 0.5, 1], [s * L, H + 1.25, 0], [s, 0, 0]); } });
    for (const s of [-1, 1]) finial(g, 0, H + 1.25, s * L, 1.0, th.frame);
  }

  // ---- interior staging ----
  g.ex(0);
  if (!g.lo) {
    for (const bn of spec.benches) {
      const { x0, x1, z0, z1, h } = bn;
      if (bn.bed) {
        g.m(th.base); g.c(0.8); g.b(x0, 0, z0, x1, h, z1, { ch: 0.02, skip: 'yY' });
        g.m('soil'); g.c(0.9); g.surf(2, Math.ceil((z1 - z0) / 1.5), (u, v) => [lerp(x0 + 0.1, x1 - 0.1, u), h - 0.06 + Math.sin(u * Math.PI) * 0.1, lerp(z1 - 0.1, z0 + 0.1, v)]);
        g.m('trim'); for (const [a, b, c, d] of [[x0, z0, x1, z0 + 0.12], [x0, z1 - 0.12, x1, z1], [x0, z0, x0 + 0.12, z1], [x1 - 0.12, z0, x1, z1]]) g.b(a, h - 0.1, b, c, h, d, 0);
        continue;
      }
      g.m('planks_grey'); g.c(0.75);
      if (g.hi) { const n = 5; for (let i = 0; i < n; i++) { const a = lerp(x0, x1, i / n), b = lerp(x0, x1, (i + 0.85) / n); g.b(a, h - 0.04, z0, b, h, z1, { ch: 0, grain: true }); } g.b(x0 + 0.05, 0.3, z0, x1 - 0.05, 0.33, z1, { ch: 0, grain: true }); }
      else g.b(x0, h - 0.05, z0, x1, h, z1, 0);
      g.m(th.frame); g.c(0.8);
      for (let z = z0 + 0.1; z <= z1; z += (z1 - z0 - 0.2) / Math.ceil((z1 - z0) / 2)) for (const x of [x0 + 0.06, x1 - 0.06]) g.b(x - 0.03, 0, z - 0.03, x + 0.03, h - 0.04, z + 0.03, { ch: 0, skip: 'yY' });
      // heating pipes
      if (g.hi && bn.wall) { g.m('iron'); const x = bn.wall * (hw - 0.35); for (const y of [0.45, 0.62]) g.rod([x, y, z0], [x, y, z1], 0.05, 0.05, 6); }
    }
    // tie rods and hanging lamps
    g.m(th.frame); g.c(0.9);
    for (let b = 1; b < bays; b += 2) { const z = -hl + b * bay; if (dome && inDome(z)) continue; const y = spec.tie; let x = hw; for (let k = 0; k < 40 && heightAt(prof, x) < y; k++) x -= hw / 40; g.rod([-x, y, z], [x, y, z], 0.02, 0.02, 4); if (g.hi) for (const s of [-1, 1]) scroll(g, s * (x - 0.5), y + 0.3, 0.25, s > 0 ? 0 : Math.PI, 1, s, 0.015, z); }
    for (const z of spec.lamps) { g.m('iron'); g.rod([0, spec.tie + 1.5, z], [0, 3.6, z], 0.012, 0.012, 3); g.rod([0, spec.tie, z], [0, dome && inDome(z) ? H + 3 : H, z], 0.012, 0.012, 3); lantern(g, 0, 2.95, z, 0.9, grp, { glow: 'lamp_soft' }); }
    if (g.hi) { // clutter under and around benches
      const R = rng(idx + 5);
      for (let i = 0; i < 26; i++) { const bn = spec.benches[i % spec.benches.length]; if (bn.bed) continue; pot(g, lerp(bn.x0 + 0.2, bn.x1 - 0.2, R()), 0.33, lerp(bn.z0 + 0.2, bn.z1 - 0.2, R()), R.range(0.1, 0.16), 0.18, false); }
      g.in(hw - 2.2, 0.08, hl - 1.2, 0.4, () => { g.ex(0); sack(g, 0.9); }); g.in(hw - 2.8, 0.08, hl - 0.9, 1.4, () => sack(g, 0.8));
      bucket(g, -hw + 2.0, 0.08, -hl + 1.0, 1.1);
      // watering cans
      for (const [x, z] of [[1.6, 3], [-1.7, -6]]) { const bn = spec.benches.find((q) => !q.bed); if (!bn) break; g.in((bn.x0 + bn.x1) / 2 + x * 0.05, bn.h, clamp(z, bn.z0 + 0.3, bn.z1 - 0.3), z, () => { g.m('zinc'); g.c(0.8); g.rev([[0.11, 0], [0.1, 0.24], [0.05, 0.27]], 10); g.rod([0.08, 0.06, 0], [0.32, 0.3, 0], 0.02, 0.012, 5); g.tube(spline([[-0.1, 0.05, 0], [-0.2, 0.15, 0], [-0.1, 0.3, 0], [0.05, 0.27, 0]], 6), 0.01, { seg: 3 }); }); }
    }
  } else {
    // distant stand-in for the planting mass
    g.m('hedge_core'); g.c(1); g.ao(1);
    for (const s of [-1, 1]) g.surf(8, 2, (u, v) => [s * lerp(hw - 0.4, 1.2, v), 1 + Math.sin(v * Math.PI) * (1.2 + noise2(u * 5, s + idx) * 1.5), lerp(hl - 1, -hl + 1, s > 0 ? u : 1 - u)]);
  }
  g.ex(1); g.c(1);
}

export default async function buildGreenhouses(S, ctx) {
  await setupGlass(ctx);
  const GH = S.plan.grounds.greenhouses; if (!GH) return;
  for (const [k, [fn, pr]] of Object.entries(CAT)) {
    const big = pr === 0 || pr >= 0.28 || pr < 0;
    S.defProp('pl_' + k, (g) => { const R = rng(k); g.R = R; g.ex(0); if (pr > 0) { const h = pr * 1.15; pot(g, 0, 0, 0, pr, h); g.push(); g.translate(0, h * 0.86, 0); fn(g, R); g.pop(); } else fn(g, R); },
      { lods: big ? [45, 160] : [28, 90], shadow: big ? 50 : 25, cast: true, pad: 0.5, layers: 'noReflect' });
  }
  const GF = S.frame(GH.center[0], GH.center[1], GH.yaw, S.H(...GH.center));
  GH.houses.forEach((h, idx) => {
    const th = THEMES[idx % 4], F = S.frame(h.center[0], h.center[1], h.yaw, S.H(...h.center)); F.tag = 'grounds:' + h.id;
    const hw = h.size[0] / 2 - 0.2, hl = h.size[1] / 2 - 0.2, H = (h.height || 8) - (th.style === 'dome' ? 1.2 : th.style === 'pitch' ? 1.0 : 0.3);
    const grp = S.group('greenhouse' + (idx + 1), idx >= 2 ? 'always' : 'hearth');
    const bays = 10, spec = { hw, hl, H, y0: 0.9, bays, tie: 4.3, benches: [], lamps: [-9, -3, 3, 9] };
    // layout: staging along the walls, beds or trestles down the middle with two aisles
    const R = rng(h.id);
    const segs = th.style === 'dome' ? [[-hl + 1.5, -5.5], [5.5, hl - 1.5]] : [[-hl + 2.2, -1.2], [1.2, hl - 2.2]];
    for (const s of [-1, 1]) for (const [z0, z1] of segs) {
      const bed = idx === 2 || (idx === 3) || (idx === 1 && s > 0);
      const d = bed ? 1.9 : 1.2, xo = s * (hw - 0.25), xi = s * (hw - 0.25 - d);
      spec.benches.push({ x0: Math.min(xo, xi), x1: Math.max(xo, xi), z0, z1, h: bed ? 0.5 : 0.9, bed, wall: s });
    }
    if (idx !== 3) for (const [z0, z1] of [[-hl + 4, -2], [2, hl - 4]]) spec.benches.push(idx === 2 ? { x0: -1.1, x1: 1.1, z0, z1, h: 0.45, bed: true } : { x0: -0.8, x1: 0.8, z0, z1, h: 0.85 });
    if (idx === 3) spec.benches.push({ x0: -1.6, x1: 1.6, z0: -1.6, z1: 1.6, h: 0.55, bed: true });
    if (idx === 1) spec.benches[spec.benches.length - 1] = { x0: -1.1, x1: 1.1, z0: 2, z1: hl - 4, h: 0.45, bed: true };
    S.build(h.id, F, (g) => house(g, S, F, th, idx, grp, spec), { lods: [70, 260, 2500], shadow: 400 });
    S.buildings++;
    // collision: perimeter with door gaps, benches
    for (const s of [-1, 1]) { F.solid(s * hw - 0.15, -1, -hl, s * hw + 0.15, 3, hl); for (const e of [-1, 1]) F.solid(e * 1.0, -1, s * hl - 0.15, e * hw, 3, s * hl + 0.15); }
    F.solid(-hw, -1, -hl, hw, 0.08, hl);
    F.solid(-hw * 0.8, H - 2.5, -hl, hw * 0.8, H - 1.5, hl, { walkable: false });
    const prof = profile(th.style, hw, 0.9, H, 8);
    const plant = (k, x, y, z, s = 1) => S.fprop(F, 'pl_' + k, x, y, z, R() * TAU, s);
    for (const b of spec.benches) {
      F.solid(b.x0, 0, b.z0, b.x1, b.h, b.z1);
      const w = b.x1 - b.x0, L = b.z1 - b.z0;
      if (b.bed) {
        let z = b.z0 + 0.7; let last = '';
        if (L < 4) { plant('palm', 0, b.h, 0, 1.5); for (let i = 0; i < 6; i++) plant(R.pick(['moon', 'fungusM', 'fernL', 'spiral']), Math.cos(i) * 1.1, b.h, Math.sin(i) * 1.1, 0.9); continue; }
        while (z < b.z1 - 0.6) {
          let k = R.pick(th.floor); if (k === last) k = R.pick(th.floor); last = k;
          if (k === 'palm' && heightAt(prof, (b.x0 + b.x1) / 2) < 6.5) k = 'palmS';
          const cx = (b.x0 + b.x1) / 2 + R.range(-0.3, 0.3);
          plant(k, cx, b.h - 0.02, z, R.range(0.8, 1.15));
          for (let j = 0; j < 5; j++) plant(R.pick(th.bench), lerp(b.x0 + 0.3, b.x1 - 0.3, R()), b.h - 0.14, Math.min(b.z1 - 0.3, z + R.range(0.3, 1.3)), R.range(1, 1.5));
          z += R.range(1.3, 1.9);
        }
      } else {
        // runs of the same species, like a working potting house
        let z = b.z0 + 0.25;
        while (z < b.z1 - 0.3) {
          const k = R.pick(th.bench), pr = CAT[k][1], n = R.int(2, 6), rows = Math.max(1, Math.floor(w / (pr * 2.6)));
          for (let i = 0; i < n && z < b.z1 - 0.25; i++) { for (let r = 0; r < Math.min(rows, 3); r++) if (R() < 0.92) plant(k, b.x0 + ((r + 0.5) / Math.min(rows, 3)) * w + R.range(-0.04, 0.04), b.h, z + R.range(-0.05, 0.05), R.range(0.85, 1.2)); z += pr * 2.5 + 0.08; }
          z += R.range(0.02, 0.3);
        }
      }
    }
    // floor specimens in the corners and hanging plants
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const k = R.pick(th.floor.filter((q) => CAT[q][1] > 0)); if (k && idx !== 3) plant(k, sx * (hw - 2.6 + (idx === 2 ? -0.6 : 0.6)), 0.08, sz * (hl - 1.0), 0.9); }
    if (idx === 0 || idx === 1) for (const sx of [-1, 1]) plant(R.pick(['palmS', 'shrub', 'broadleafL']), sx * (hw - 2.3), 0.08, 0, 1);
    const nh = idx === 1 ? 18 : 16;
    for (let i = 0; i < nh; i++) {
      const k = th.hang[i % th.hang.length], x = (i % 2 ? 1 : -1) * R.range(1.3, 2.8), z = lerp(-hl + 2, hl - 2, (i + R() * 0.6) / nh);
      if (th.style === 'dome' && Math.abs(z) < 5) { plant(k, x, H + 2.5, z, 1.2); continue; }
      plant(k, x, heightAt(prof, x) - 0.05, z, R.range(0.85, 1.2));
    }
    for (const z of spec.lamps) S.light(F.w(0, 3.0, z), { i: 9, r: 12, color: th.light, group: grp, glow: 0, flicker: 0.03, far: 300 });
    S.light(F.w(0, 4, 0), { i: 0, group: grp, color: th.light, glow: 4, glowK: 0.12 });
    const door = F.w(0, 0, hl + 1.5);
    S.place(h.id, h.name, door, { kind: 'greenhouse', door, inside: F.w(1.9, 0.08, 0), radius: 14, yaw: h.yaw });
    S.occupy(F.x, F.z, 8);
    if (idx === 1) { S.view('greenhouse_in', F.w(-2.1, 1.75, hl - 1.5), F.w(0.2, 2.3, -3), 68); }
    if (idx === 2) S.view('greenhouse_in3', F.w(-2.0, 1.75, hl - 2), F.w(0, 1.6, 2), 68);
  });

  // ---- garden around the houses ----
  const R = rng('gh-garden');
  const front = 21.5, back = -22.5;
  const loc = GH.houses.map((h) => h.offset);
  S.build('gh_paths', GF, (g) => {
    const strip = (x0, z0, x1, z1, mat = 'gravel') => { g.m(mat); const alongX = x1 - x0 > z1 - z0; const n = Math.ceil(Math.max(x1 - x0, z1 - z0) / (g.hi ? 3 : 10));
      g.c(0.85); g.surf(alongX ? n : 4, alongX ? 4 : n, (u, v) => { const e = alongX ? v : u, edge = e === 0 || e === 1, w = edge && mat === 'gravel' ? noise2((alongX ? u : v) * 20, x0 + z0) * 0.35 : 0; const x = lerp(x0, x1, u) + (alongX ? 0 : w), z = lerp(z1, z0, v) + (alongX ? w : 0); return [x, GF.g(x, z) + (edge ? -0.08 : 0.06), z]; }, { uv: (u, v, p) => [p[0], -p[2]] });
      };
    strip(-40, front - 1.6, 40, front + 1.6); strip(-40, back - 1.3, 40, back + 1.3);
    for (const [x, z] of loc) { strip(x - 1.2, z + 14.5, x + 1.2, front - 1.6, 'flags'); strip(x - 1.1, back + 1.3, x + 1.1, z - 14.5, 'flags'); }
    for (let i = 0; i < 3; i++) { const x = (loc[i][0] + loc[i + 1][0]) / 2; strip(x - 1.2, back + 1.3, x + 1.2, front - 1.6); }
  }, { lods: [150, 700], ground: false, opts: { castShadow: false } });
  // link to the approach paths
  const endOf = (id, last) => { const p = S.plan.pathById[id]; return p && p.samples[last ? p.samples.length - 1 : 0]; };
  const a = endOf('to_greenhouses', true), b = endOf('to_willow', false);
  S.build('gh_links', null, (g) => { if (a) track(g, S, [[a[0], a[2]], GF.w2(GF.l(a[0], a[2])[0], front)], 3, { mat: 'gravel', step: 2 }); if (b) track(g, S, [[b[0], b[2]], GF.w2(GF.l(b[0], b[2])[0], back)], 2.2, { mat: 'gravel', step: 2 }); }, { lods: [400], ground: false, opts: { castShadow: false } });
  const nav = ctx.nav, mid = (loc[1][0] + loc[2][0]) / 2;
  const P3 = (x, z) => GF.w(x, GF.g(x, z), z);
  if (nav.getNode('ext:greenhouses')) {
    const e = nav.neighbors('ext:greenhouses')[0];
    S.renav('ext:greenhouses', P3(mid, 0), [P3(mid, back), P3(b ? GF.l(b[0], b[2])[0] : mid, back)]);
    const link = [...nav.edges.values()].find((q) => q.a.startsWith('to_willow') && q.b.startsWith('to_greenhouses'));
    if (link && a && b) { const ax = GF.l(a[0], a[2])[0], bx = GF.l(b[0], b[2])[0], cx = (loc[2][0] + loc[3][0]) / 2; nav.reconnect(link.id, { points: [P3(bx, back), P3(cx, back), P3(cx, front), P3(ax, front)] }); }
  }

  // potting shed with boiler chimney on the west flank
  const PS = GF.sub(-40.5, 0, -4, Math.PI / 2); PS.y = S.H(PS.x, PS.z); PS.tag = 'grounds:pottingshed';
  let flue;
  S.build('potting_shed', PS, (g) => {
    const w = 9, d = 4.5, H = 2.8;
    sides(g, w, d, (i, L) => { g.m('brick_old'); g.shift(); const hs = i === 0 ? [hole(-2, 0, 1.3, 2.2, { door: true }), hole(1.5, 1.1, 1.8, 1.1)] : [];
      if (g.lo) { wall(g, -L / 2, L / 2, -1.5, H); return; } wall(g, -L / 2, L / 2, -1.5, H, hs, 0.2); for (const h of hs) h.door ? doorIn(g, h, { depth: 0.2, mat: 'paint_green', tw: 0.12 }) : windowIn(g, h, { depth: 0.2, group: S.group('greenhouse1'), tw: 0.1 }); });
    gableRoof(g, w, d, H, 2.2, { mat: 'slate', gable: 'brick_old', mossy: 0.4 });
    flue = chimney(g, 3.6, -1.2, 0, 9.5, { mat: 'brick_old', w: 1.2, d: 1.2, pots: 1, potH: 0.8 });
      }, { lods: [70, 300, 1500] });
  PS.solid(-4.5, -1, -2.25, 4.5, 4, 2.25); S.buildings++;
  S.smoke(PS.w(...flue), { s: 0.8, k: 0.8, dark: 0.5 });
  // cold frames and compost bays west of house one and east of house four
    S.build('gh_extras', GF, (g) => {
    g.R = rng(9);
    for (let i = 0; i < 4; i++) coldFrame(g, 38.5, GF.g(38.5, -14 + i * 3), -14 + i * 3);
    // compost bays
    for (let i = 0; i < 3; i++) { const x = 38.5, z = 2 + i * 2.6, y = GF.g(x, z); g.in(x, y, z, -Math.PI / 2, () => { g.m('planks_grey'); g.jit(0.1, 0.8); g.b(-1.2, -0.3, -1.1, 1.2, 1.1, -1.0, { ch: 0, grain: true }); g.b(-1.25, -0.3, -1.1, -1.15, 1.1, 1.1, { ch: 0, grain: true }); if (i === 2) g.b(1.15, -0.3, -1.1, 1.25, 1.1, 1.1, { ch: 0, grain: true }); g.b(-1.2, -0.3, 1.0, 1.2, 0.5, 1.08, { ch: 0, grain: true });
      g.m(i === 1 ? 'straw_old' : 'soil'); g.c(0.8); g.surf(5, 5, (u, v) => [lerp(-1.15, 1.15, u), 0.4 + Math.sin(u * Math.PI) * 0.3 + v * 0.4 + noise2(u * 4 + i, v * 4) * 0.1, lerp(1, -1, v)]); }); }
  }, { lods: [60, 250], ground: false });
  GF.solid(37.3, -1, 0.7, 39.7, 1.1, 8.5); GF.solid(37.8, -1, -15, 39.2, 0.6, -4);
  for (const [x, z] of loc) { S.fput(GF, 'barrel_water', x + 5.6, z + 14.6, 0); S.fput(GF, 'pots', x - 2.2, z + 15.2, R() * 6); if (R() < 0.8) S.fput(GF, 'sacks', x + 3.2, z - 15.3, R() * 6); S.fput(GF, 'pots', x - 3, z - 15.2, R() * 6, 1.2); }
  S.fput(GF, 'barrow', 36, 4, 2.5); S.fput(GF, 'barrow', -36.5, 6, 0.5); S.fput(GF, 'cart_sacks', -37, 13, 0.3); S.fput(GF, 'crate_l', -37.5, -11, 1.57); S.fput(GF, 'barrel', -37.6, -9.5); S.fput(GF, 'table', 36.5, 12, 1.57);
  for (const x of [-34, 2, 34]) { const [wx, wz] = GF.w2(x, front + 2.6); placeLamp(S, wx, wz, GF.yaw + Math.PI, 'lamp'); }
  for (const x of [-20, 20]) { const [wx, wz] = GF.w2(x, front + 2.6); placeBench(S, wx, wz, GF.yaw + Math.PI); }
  // low boundary wall behind, open where the willow track leaves
  const bx = b ? GF.l(b[0], b[2])[0] : 0;
  drystone(S, [GF.w2(-44, 18), GF.w2(-44, -27), GF.w2(44, -27), GF.w2(44, 18)], { h: 1.3, gap: (x, z) => { const [lx, lz] = GF.l(x, z); return lz < -26 && Math.abs(lx - bx) < 2.5; } });
  for (let i = 0; i < 40; i++) { const x = R.range(-43, 43), z = R() < 0.5 ? R.range(24, 30) : R.range(-26.5, -24.5); const [wx, wz] = GF.w2(x, z); if (S.clear(wx, wz) < 1.5 || Math.abs(x - 12.6) < 3) continue; S.put(z < 0 && i % 3 === 0 ? 'bush' + (i % 2) : 'tuft', wx, wz, R() * 6, R.range(0.7, 1.3)); }
  S.place('greenhouses', GH.name, P3(mid, front), { radius: 45 });
  S.view('greenhouses', GF.w(30, 9, 48), GF.w(-2, 3, 0), 55);
  S.view('greenhouses_near', GF.w(loc[1][0] + 7, 2.0, loc[1][1] + 25), GF.w(loc[1][0] - 1, 3.5, loc[1][1] + 8), 60);
  S.view('greenhouses_air', GF.w(-70, 60, 80), GF.w(0, 0, 0), 50);

  if (S.plan.grounds.vegetable_patch) kitchenGarden(S);
}

function coldFrame(g, x, y, z) {
  g.in(x, y, z, Math.PI / 2, () => {
    g.m('brick_old'); g.c(0.9); g.b(-1.3, -0.4, -0.6, 1.3, 0.6, -0.5, 0); g.b(-1.3, -0.4, 0.5, 1.3, 0.35, 0.6, 0); g.b(-1.3, -0.4, -0.5, -1.2, 0.45, 0.5, 0); g.b(1.2, -0.4, -0.5, 1.3, 0.45, 0.5, 0);
    g.m('soil'); g.q([-1.2, 0.25, 0.5], [1.2, 0.25, 0.5], [1.2, 0.25, -0.5], [-1.2, 0.25, -0.5]);
    if (g.hi) { g.m('leaf_out'); for (let i = 0; i < 12; i++) g.leaf([-1 + (i % 6) * 0.4, 0.25, i < 6 ? -0.2 : 0.2], i, 1, 0.18, 0.14, { n: 1, simple: true }); }
    g.m('paint_white'); g.c(0.8);
    for (const s of [-0.65, 0.65]) { g.push(); g.translate(s, 0.62, -0.6); g.rotateX(0.22 - (x > 0 && ((z | 0) % 2) && s > 0 ? 0.5 : 0));
      g.m('paint_white'); for (const e of [-0.62, 0.62]) g.b(e - 0.03, 0, 0, e + 0.03, 0.04, 1.25, 0); for (const e of [0, 1.22]) g.b(-0.65, 0, e, 0.65, 0.04, e + 0.05, 0);
      g.m('glass1'); glassQuad(g, [-0.6, 0.02, 1.22], [0.6, 0.02, 1.22], [0.6, 0.02, 0.05], [-0.6, 0.02, 0.05], [0, 0, 1.2, 0, 1.2, 1.17, 0, 1.17], [0.4, 0.6]); g.pop(); }
  });
}

function kitchenGarden(S) {
  const V = S.plan.grounds.vegetable_patch, F = S.frame(V.center[0], V.center[1], V.yaw, S.H(...V.center));
  for (const k in CROPS) S.defProp('crop_' + k, (g) => { const R = rng(k); g.R = R; CROPS[k](g, R); }, { lods: k === 'beans' ? [40, 160] : [30, 110], shadow: 40, cast: k === 'beans' || k === 'marrow' });
  const hw = V.size[0] / 2, hd = V.size[1] / 2, R = rng('veg');
  const clearAt = (x, z, m) => { const [wx, wz] = F.w2(x, z); return S.clear(wx, wz) > m && Math.hypot(x, z) > 3.5; };
  // keep the nav approach open
  const nn = S.ctx.nav.neighbors('ext:vegetable_patch')[0]; if (nn) S.addClear([[F.x, F.z], [nn.node.pos[0], nn.node.pos[2]]], 1.2, 'vegnav');
  const beds = [];
  const kinds = ['cabbage', 'leek', 'carrot', 'kale', 'marrow', 'beans', 'cabbage', 'carrot'];
  let bi = 0;
  for (let z = -hd + 3; z <= hd - 3; z += 4.2) for (let x = -hw + 5; x <= hw - 5; x += 10.5) {
    // trim each bed to stay off the path
    let x0 = x - 4.5, x1 = x + 4.5; const ok = (xx) => clearAt(xx, z - 1.4, 1.2) && clearAt(xx, z + 1.4, 1.2) && clearAt(xx, z, 1.2);
    while (x0 < x1 && !ok(x0)) x0 += 0.5; while (x1 > x0 && !ok(x1)) x1 -= 0.5;
    if (x1 - x0 < 3 || !ok((x0 + x1) / 2)) continue;
    beds.push({ x0, x1, z, kind: kinds[bi++ % kinds.length] });
  }
  S.build('veg_beds', F, (g) => {
    for (const b of beds) {
      const L = b.x1 - b.x0, y = F.g((b.x0 + b.x1) / 2, b.z);
      g.m('soil'); g.c(1);
      g.surf(g.hi ? Math.ceil(L) : 1, g.hi ? 12 : 1, (u, v) => { const x = lerp(b.x0, b.x1, u), z = b.z + lerp(1.4, -1.4, v); return [x, F.g(x, z) + 0.22 + (g.hi ? 0.05 * Math.cos((z - b.z) * 6.98) : 0), z]; }, { uv: (u, v, p) => [p[0], -p[2]] });
      g.m('timber_grey'); g.jit(0.12, 0.8);
      const yy = y + 0.28;
      for (const s of [-1, 1]) { g.b(b.x0 - 0.05, y - 0.4, b.z + s * 1.42 - 0.04, b.x1 + 0.05, yy, b.z + s * 1.42 + 0.04, { ch: 0.01, grain: true, skip: 'y' }); const x = s < 0 ? b.x0 : b.x1; g.b(x - 0.04, y - 0.4, b.z - 1.4, x + 0.04, yy, b.z + 1.4, { ch: 0.01, grain: true, skip: 'y' }); }
    }
  }, { lods: [80, 500], ground: false, shadow: 100 });
  const spacing = { cabbage: [0.62, 4], leek: [1.1, 5], carrot: [1.0, 5], kale: [0.62, 4], marrow: [1.15, 3], beans: [1.4, 2] };
  for (const b of beds) {
    const [sp, rows] = spacing[b.kind];
    for (let r = 0; r < rows; r++) for (let x = b.x0 + sp / 2 + 0.1; x < b.x1 - sp / 2 + 0.05; x += sp) {
      if (R() < 0.08) continue;
      const z = b.z + (rows === 1 ? 0 : lerp(-0.95, 0.95, r / (rows - 1))) * (rows === 2 ? 0.7 : 1);
      const row = b.kind === 'leek' || b.kind === 'carrot';
      S.fprop(F, 'crop_' + b.kind, x + R.range(-0.05, 0.05), F.g(x, z) + 0.22, z + R.range(-0.05, 0.05), row ? R.range(-0.05, 0.05) : R() * 6, R.range(1.0, 1.35));
    }
  }
  const c = 0.5; fence(S, [F.w2(-hw - c, -hd - c), F.w2(hw + c, -hd - c), F.w2(hw + c, hd + c), F.w2(-hw - c, hd + c), F.w2(-hw - c, -hd - c)], { h: 1.1, rails: 3, round: true, rough: 1.4, step: 2.4, gap: (x, z) => S.clear(x, z) < 2.5 });
  S.fput(F, 'barrow', 1.5, 1.0, 0.8); S.fput(F, 'crate', -1.5, 1.8, 0.3, 0.8); S.fput(F, 'crate', -2.1, 1.2, 1, 0.7); S.fput(F, 'sacks', 2.2, -1.5, 2); S.fput(F, 'barrel_water', -hw + 1.2, hd - 1.2); S.fput(F, 'bucket', 0.5, 2.2);
  S.place('vegetable_patch', V.name, F.w(0, 0, 0), { radius: 20 });
  S.view('veg', F.w(-hw - 3, 3.2, hd + 5), F.w(-4, 0, 0), 55);
}
