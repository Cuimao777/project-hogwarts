// Entrances to the long secret passages out of the castle. The passages themselves are abstract:
// each entrance opens onto a short stretch of tunnel, and using it again carries the player to the far end.
import { m4, TAU, clamp, lerp, curve, smooth, rng, hashString, opening, shift } from '../../lib.js';
import * as G from '../../layout/poly.js';
import { addPortal, partOf, blockDist } from '../../layout/links.js';
import { stoneLeaf, panelLeaf, tapestryLeaf, tapestryRod, swing, slideX } from './leaves.js';
import { gateFrame, gateAt, vaultShafts, plinthFill } from './doors.js';
import { AMBER } from './util.js';

const DEFS = {
  passage_honeydukes: {
    kind: 'witch', w: 1.1, h: 1.9, shape: 'round', chute: true, glow: [1, 0.6, 0.45],
    open: '敲敲独眼女巫：左右分离 Tap the witch: Dissendium', go: '滑下密道，前往蜂蜜公爵 Slide down to Honeydukes',
    found: ['女巫的驼背裂开，露出一道向下的石滑梯', 'The witch grinds aside, revealing a stone slide'],
    arrive: ['穿过漫长的地道，你来到了蜂蜜公爵', 'A long way underground, you come up at Honeydukes'],
  },
  passage_gregory: {
    kind: 'gregory', w: 1.15, h: 2.1, shape: 'tudor',
    open: '推开谄媚者格雷戈里的雕像 Push Gregory the Smarmy', go: '钻进密道，前往北校场 Take the passage to the North Court',
    found: ['格雷戈里的雕像滑向一旁', 'Gregory the Smarmy slides aside'],
    arrive: ['你从密道钻出，来到北校场', 'You slip out of the passage into the North Court'],
  },
  passage_mirror: {
    kind: 'mirror', w: 1.3, h: 2.5, shape: 'round',
    open: '拉开大镜子 Swing the mirror aside', go: '查看坍塌的密道 Examine the cave-in',
    found: ['镜子后面的密道早已坍塌', 'The passage behind the mirror caved in long ago'],
  },
  passage_fifth: { kind: 'tapestry', w: 1.3, h: 2.3, shape: 'round', tint: [0.85, 1, 0.85], open: '掀开挂毯 Lift the tapestry', to: ['门前草坪', 'the front lawn'] },
  passage_sixth: { kind: 'stone', w: 1.25, h: 2.3, shape: 'flat', open: '按压松动的石块 Press the loose stone', to: ['门前草坪', 'the front lawn'] },
  passage_seventh: { kind: 'panel', w: 1.25, h: 2.3, shape: 'flat', open: '推开暗板 Slide the hidden panel', to: ['观湖台', 'the lake terrace'] },
};

// ------------------------------------------------------------------ siting
function inBuilding(L, x, y, z, m) {
  for (const b of (L._solids ||= L.plan.buildings.filter((q) => q.tier !== 'minor'))) if (y > b.foundationY && y < b.topY && Math.abs(x - b.center[0]) < 70 && Math.abs(z - b.center[1]) < 70 && L.plan.geom.shapeSDF(b, x, z) < -m) return true;
  return false;
}
/** Is this point free masonry? */
function solid(L, S, x, z, y0, y1) {
  if (!S.underground && !inBuilding(L, x, S.y + 1, z, 0.45)) return false;
  for (const o of L.index.near(x, z)) if (!o.dead && o !== S && o.y < y1 && o.y + o.h > y0 && o.has(x, z)) return false;
  for (const c of L.cores) if (c.polys && c.y0 < y1 && c.y1 + (c.H || 3) > y0 && x > c.bb[0] - 0.3 && x < c.bb[2] + 0.3 && z > c.bb[1] - 0.3 && z < c.bb[3] + 0.3 && c.polys.some((p) => G.sdf(p, x, z) < 0.3)) return false;
  return true;
}

function findSite(K, cell, def, hint) {
  const L = K.L, S = cell.S, hw = def.w / 2;
  const statue = def.kind === 'witch' || def.kind === 'gregory';
  const slide = statue ? 1.25 : 0;
  const margin = 0.45;
  let best = null;
  for (const e of S.edges) {
    if (e.len < def.w + 1.6) continue;
    const tx = e.n[1], tz = -e.n[0]; // +X of the frame facing into the room
    const at = (t, x, d) => [e.a[0] + e.d[0] * t + tx * x + e.n[0] * d, e.a[1] + e.d[1] * t + tz * x + e.n[1] * d];
    // occupied spans along the edge
    const busy = [];
    const mark = (q, w, tol = 1.3) => { const dx = q[0] - e.a[0], dz = q[1] - e.a[1]; if (Math.abs(dx * e.n[0] + dz * e.n[1]) > tol) return; const t = dx * e.d[0] + dz * e.d[1]; busy.push([t - w / 2, t + w / 2]); };
    for (const P of S.portals) if (!P.link.off) mark(P.p, P.width + 0.9);
    for (const w of cell.windows) mark(w.p, w.width + 0.7);
    for (const s of cell.slots) mark([s.pos[0], s.pos[2]], s.width + 0.5);
    for (const m of S.stairMouths || []) mark(m.p, 2.6, 2);
    // vault shafts
    const shafts = vaultShafts(cell, e).map((q) => (q[0] - e.a[0]) * e.d[0] + (q[1] - e.a[1]) * e.d[1]);
    const sg = e.d[0] * tx + e.d[1] * tz > 0 ? 1 : -1;
    const clear = (t, x0, x1) => { const a = Math.min(t + sg * x0, t + sg * x1), b = Math.max(t + sg * x0, t + sg * x1); return a > 0.5 && b < e.len - 0.5 && !busy.some(([p, q]) => b > p && a < q); };
    const onShaft = (t, x0, x1) => { const a = Math.min(t + sg * x0, t + sg * x1), b = Math.max(t + sg * x0, t + sg * x1); return shafts.some((s) => s > a && s < b); };
    const cands = [];
    for (let t = hw + 0.8; t <= e.len - hw - 0.8; t += 0.5) cands.push(t);
    for (let i = 1; i < shafts.length; i++) cands.push((shafts[i - 1] + shafts[i]) / 2);
    for (const t of cands) {
      if (!clear(t, -hw - margin, hw + margin)) continue;
      const sides = [1, -1].filter((s) => !slide || (clear(t, s * hw, s * (hw + slide + 0.2)) && !onShaft(t, s * hw, s * (hw + slide))));
      if (!sides.length) continue;
      const front = at(t, 0, 1.2);
      if (S.dist(front[0], front[1]) > -0.6 || S.blocks.some((b) => blockDist(b, front[0], front[1]) < 1)) continue;
      let pathD = 9;
      for (const x of [-hw, 0, hw]) { const q = at(t, x, statue ? 0.5 : 0.2); for (const pl of S.paths) for (let i = 1; i < pl.length; i++) pathD = Math.min(pathD, G.segDist(q[0], q[1], pl[i - 1], pl[i])); }
      if (statue && pathD < 1.0) continue;
      // depth of free masonry behind
      let depth = 0;
      for (let d = 0.1; d <= 4.2; d += 0.1) { if (![-hw - 0.15, 0, hw + 0.15].every((x) => { const q = at(t, x, -d); return solid(L, S, q[0], q[1], S.y - 0.3, S.y + def.h + 0.2); })) break; depth = d; }
      depth -= 0.12;
      if (depth < 0.15) continue;
      const p = at(t, 0, 0);
      let score = Math.min(depth, 3) * 4 - Math.hypot(p[0] - hint[0], p[1] - hint[1]) * 0.12 + Math.min(pathD, 2);
      if (depth >= 0.85 && depth < 2.2 && def.kind !== 'mirror') {
        const free = (s) => [0.8, 1.6, 2.4].every((x) => [-0.3, -Math.min(depth, 1.1)].every((z) => { const q = at(t, s * (hw + x), z); return solid(L, S, q[0], q[1], S.y - 1.6, S.y + def.h); }));
        if (sides.some(free)) score += 4;
      }
      if (depth >= 2.2) score += 3;
      if (onShaft(t, -hw - 0.4, hw + 0.4)) score -= 3;
      if (e.len < 8) score -= 1.5;
      if (!best || score > best.score) best = { score, e, t, p, n: [e.n[0], e.n[1]], depth, sides, at: (x, d) => at(t, x, d) };
    }
  }
  if (!best) return null;
  // sideways run inside the wall, and how far the floor may drop
  const sideRun = (s, d) => { let k = 0; for (let x = 0.2; x <= 3.4; x += 0.2) { if (![-0.3, -d].every((z) => { const q = best.at(s * (hw + x), z); return solid(L, S, q[0], q[1], S.y - 1.6, S.y + def.h); })) break; k = x; } return k; };
  const runs = best.sides.map((s) => [s, sideRun(s, Math.min(best.depth, 1.1))]).sort((a, b) => b[1] - a[1]);
  best.side = runs[0][0]; best.run = runs[0][1];
  let drop = 0;
  for (let d = 0.25; d <= 2.5; d += 0.25) { if (![-0.3, -Math.min(best.depth, 3)].every((z) => [-hw - 0.3, hw + 0.3].every((x) => { const q = best.at(x, z); return solid(L, S, q[0], q[1], S.y - d - 0.2, S.y - 0.05); }))) break; drop = d; }
  best.drop = drop;
  return best;
}

// ------------------------------------------------------------------ tunnel
/** A length of tunnel running toward -Z from z=0, its floor falling by `fall`. */
function tunnel(g, w, h, len, fall, o = {}) {
  const k0 = o.k0 ?? 0.7;
  const hw = w / 2, n = Math.max(2, Math.ceil(len / 0.5)), rise = Math.min(0.45, hw * 0.7);
  const yAt = (t) => -fall * clamp((t - 0.15) / 0.85, 0, 1);
  const prof = (u, t) => { // around the section
    const y = yAt(t), top = h - fall * 0.6 * t;
    if (u < 0.25) return [-hw, lerp(y - 0.1, top - rise, u / 0.25)];
    if (u > 0.75) return [hw, lerp(top - rise, y - 0.1, (u - 0.75) / 0.25)];
    const a = ((u - 0.25) / 0.5) * Math.PI; return [-Math.cos(a) * hw, top - rise + Math.sin(a) * rise];
  };
  const wob = (u, v) => (o.rough ? 0.05 * (1 + Math.sin(u * 23 + v * 9) * Math.sin(v * 17 + u * 5)) * Math.min(1, v * 4) : 0);
  g.m(o.wall || 'rubble_dark');
  g.surf(12, n, (u, v) => { const [x, y] = prof(u, v), k = wob(u, v); return [x * (1 + k), y + k, -v * len]; }, { toward: [0, h / 2, -len / 2], onVertex: (q, u, v) => { const k = k0 * Math.pow(1 - v, 1.6); q.c(k).ao(0.25 + 0.75 * (1 - v)); } });
  g.m(o.floor || 'flags_dark');
  if (o.chute || fall < 0.2) g.surf(6, n, (u, v) => { const x = lerp(-hw, hw, u); return [x, yAt(v) + (o.chute ? 0.22 * Math.pow(Math.abs(u * 2 - 1), 3) : 0) + 0.004, -v * len]; }, { facing: [0, 1, 0], onVertex: (q, u, v) => q.c(k0 * Math.pow(1 - v, 1.6)) });
  else {
    const m = Math.max(2, Math.round(fall / 0.22)), z0 = len * 0.15, run = (len - z0) / m;
    g.c(k0).hrect(-hw, -z0, hw, 0, 0.004);
    for (let i = 0; i < m; i++) { const y = (-fall * (i + 1)) / m, za = -z0 - i * run; g.c(k0 * Math.pow(1 - (i + 0.5) / m, 1.4)); g.hrect(-hw, za - run, hw, za, y); g.vrect(-hw, y, hw, y + fall / m, za, -1); }
  }
  g.c(1).ao(1);
  g.m('void').vrect(-hw - 0.3, -fall - 0.4, hw + 0.3, h + 0.3, -len + 0.01);
}

function rubbleFill(g, w, h, z, r, room) {
  const hw = w / 2, k = Math.min(1, room / 0.7);
  g.m('earth').c(0.6).vrect(-hw, 0, hw, h, z);
  for (let i = 0; i < 46; i++) {
    const y = Math.pow(r(), 1.3) * (h - 0.1), lim = y > h - hw ? Math.sqrt(Math.max(0, hw * hw - (y - (h - hw)) ** 2)) : hw;
    const s = 0.12 + r() * 0.2, x = (r() * 2 - 1) * Math.max(0, lim - s * 0.6);
    g.m(i % 3 ? 'rock' : 'rubble').jit(0.4, 1.1);
    g.in(x, y + 0.05, z + (0.1 + (1 - y / h) * 0.3) * k, [0, 0, r() * 3], () => g.in(0, 0, 0, [(r() - 0.5) * 0.6, (r() - 0.5) * 0.6, 0], () => g.bb(0, 0, 0, s * 1.5, s, s * 0.8 * k, 0.03)));
  }
  g.c(0.7).m('wood_grey');
  g.bar([-hw, 0.5, z + 0.45 * k], [hw * 0.6, h * 0.75, z + 0.3 * k], 0.14, 0.1); g.bar([hw, 1.1, z + 0.42 * k], [-hw * 0.3, 1.5, z + 0.42 * k], 0.12, 0.1);
  g.c(1);
}

function drawRecess(g, P) {
  const { spec, def, site, porch } = P, { w, h, pts } = spec, hw = w / 2, D = site.depth;
  const wall = def.chute ? 'rock' : 'rubble_dark', floor = def.chute ? 'trim_dark' : 'flags_dark';
  const r = rng(hashString(P.id));
  g.m(P.cell.style.wall === 'stone_big' ? 'stone_big_dark' : 'stone_dark').c(0.8);
  if (def.kind === 'mirror') {
    const d = Math.min(D, 1.2);
    g.reveal(pts, porch, -d, { aoIn: 0.6 }); g.m(floor).hrect(-hw, -d, hw, porch, 0.004);
    rubbleFill(g, w, h, -d, r, d + porch - 0.05); return;
  }
  const fall = (len) => clamp(Math.min(site.drop, len * 0.7), 0, 2.2);
  if (P.mode === 'run') {
    const lead = 0.35;
    g.reveal(pts, porch, -lead, { aoIn: 0.8 }); g.wallHole(-hw, hw, 0, h + 0.05, pts, -lead, { dir: -1 }); g.m(floor).hrect(-hw, -lead, hw, porch, 0.004);
    g.in(0, 0, -lead, 0, () => tunnel(g, w, h, D - lead, fall(D - lead), { wall, floor, chute: def.chute, rough: def.chute }));
    return;
  }
  // vestibule
  const back = -D, H = h + 0.05, s = site.side;
  const side = (k, z0, z1, y0 = 0) => g.face([k * hw, y0, z0], [k * hw, y0, z1], [k * hw, H, z1], [k * hw, H, z0], [-k, 0, 0]);
  const z1 = P.mode === 'turn' ? -0.25 : back;
  g.reveal(pts, porch, z1, { aoIn: 0.8 });
  if (P.mode === 'turn') {
    g.m(wall).c(def.chute ? 0.6 : 0.7).ao(0.7);
    side(-s, z1, back); g.vrect(-hw, -0.1, hw, H, back); g.hrect(-hw, back, hw, z1, H, false);
    g.face([s * hw, h - 0.6, z1], [s * hw, h - 0.6, back], [s * hw, H, back], [s * hw, H, z1], [-s, 0, 0]);
    // close above the arch on the vestibule side
    g.wallHole(-hw, hw, 0, H, pts, z1, { dir: -1 });
    g.m(floor).c(0.8).hrect(-hw, back, hw, porch, 0.004); g.c(1).ao(1);
    const len = site.run - 0.1, tw = D - 0.25;
    g.in(s * hw, 0, (z1 + back) / 2, -s * Math.PI / 2, () => tunnel(g, tw, h - 0.3, len, Math.min(1.5, len * 0.6), { wall, floor, chute: def.chute, rough: def.chute, k0: 0.7 }));
    return;
  }
  // thin wall: a shaft dropping away behind the sill, with iron rungs
  const pit = clamp(site.drop, 0.5, 1.6), lip = porch - 0.12;
  g.m(wall).c(0.55).ao(0.6);
  side(-1, lip, back, -pit); side(1, lip, back, -pit);
  g.fill(pts, back + 0.004); g.surf(1, 4, (u, v) => [lerp(-hw, hw, u), lerp(0.6, -pit, v), back + 0.008], { facing: [0, 0, 1], onVertex: (q, u, v) => q.c(lerp(0.55, 0.03, v)) });
  g.c(0.4).vrect(-hw, -pit, hw, 0, lip, -1);
  g.m(floor).c(0.9).hrect(-hw, lip, hw, porch, 0.004);
  g.c(1).ao(1); g.m('void').hrect(-hw, back, hw, lip, -pit);
  g.m('iron_rust');
  for (let y = -pit + 0.2; y < 1.7; y += 0.3) { const z = back + 0.1; g.rod([-0.22, y, z], [0.22, y, z], 0.016, 0.016, 5); for (const k of [-1, 1]) g.rod([k * 0.22, y, z], [k * 0.22, y, back], 0.014, 0.014, 4, false); }
}

// ------------------------------------------------------------------ figures
const limb = (g, pts, r0, r1, seg = 10) => g.tube(smooth(pts, 4), (t) => lerp(r0, r1, t), { seg });
const egg = (g, x, y, z, rx, ry, rz, seg = 14) => g.ball(x, y, z, ry, seg, 1, rx / ry, rz / ry);

function plinth(g, w, h, d, mat) {
  g.m(mat);
  g.blk(0, 0, 0, w + 0.1, 0.1, d + 0.08, 0.02, { skip: 'y' });
  g.blk(0, 0.1, 0, w - 0.04, h - 0.2, d - 0.04, 0.015);
  g.blk(0, h - 0.1, 0, w + 0.08, 0.1, d + 0.06, 0.025);
  g.m('bronze').c(0.7).bb(0, h / 2, (d - 0.04) / 2 + 0.005, w * 0.45, Math.min(0.12, h * 0.35), 0.015, 0.005); g.c(1);
}

/** Robed body. lean pushes the upper body forward. */
function robe(g, H, o = {}) {
  const lean = o.lean || 0, girth = o.girth || 1, ph = o.ph || 0;
  const R = (v) => { const k = [[0, 0.36], [0.08, 0.34], [0.4, 0.26], [0.62, 0.21], [0.8, 0.23], [0.92, 0.24], [0.97, 0.16], [1, 0.07]]; for (let i = 1; i < k.length; i++) if (v <= k[i][0]) return lerp(k[i - 1][1], k[i][1], (v - k[i - 1][0]) / (k[i][0] - k[i - 1][0])) * girth; return 0.07; };
  g.surf(40, 16, (u, v) => {
    const a = u * TAU, fold = (0.07 * (1 - v * 0.9)) * (Math.sin(a * 11 + ph + v * 2) + 0.5 * Math.sin(a * 17 - v * 3));
    const r = R(v) * (1 + fold), sx = 1 + 0.25 * clamp((v - 0.6) / 0.3, 0, 1);
    const belly = o.belly ? o.belly * Math.exp(-(((v - 0.64) / 0.13) ** 2)) * Math.max(0, Math.sin(a)) : 0;
    return [Math.cos(a) * r * sx, v * H, Math.sin(a) * r * 0.78 + lean * v * v + belly];
  }, { wrap: true, facing: [-1, 0, 0], ao: (u, v) => 0.72 + 0.2 * v + 0.08 * Math.sin(u * TAU * 11 + ph + v * 2) });
  return (v) => lean * v * v;
}

function head(g, o = {}) {
  egg(g, 0, 0, 0, 0.1, 0.13, 0.115, 16);
  egg(g, 0, -0.07, 0.035, 0.075, 0.07, 0.08, 10); // jaw
  g.rod([0, 0.03, 0.1], [0, -0.035 - (o.hook || 0) * 0.5, 0.14 + (o.hook || 0)], 0.016, 0.022, 6); // nose
  g.ball(0, -0.035 - (o.hook || 0) * 0.5, 0.14 + (o.hook || 0), 0.022, 6);
  for (const s of [-1, 1]) {
    g.rod([s * 0.015, 0.045, 0.108], [s * 0.07, 0.04 + (o.brow || 0) * (s > 0 ? 1 : -0.3), 0.085], 0.012, 0.01, 5);
    egg(g, s * 0.1, 0, 0, 0.015, 0.035, 0.025, 6);
    if (o.blind === s) { g.c(0.55); g.rod([s * 0.025, 0.012, 0.108], [s * 0.065, 0.008, 0.095], 0.008, 0.008, 4); g.rod([s * 0.05, 0.07, 0.1], [s * 0.04, -0.05, 0.105], 0.006, 0.006, 4); g.c(1); }
    else { g.c(0.6); egg(g, s * 0.043, 0.012, 0.1, 0.022, 0.013, 0.012, 8); g.c(1); g.ball(s * 0.043, 0.012, 0.108, 0.01, 6); }
  }
  const sm = o.smile || 0;
  g.c(0.6); g.tube([[-0.035, -0.075 + sm, 0.105], [0, -0.078, 0.118], [0.035, -0.075 + sm * 1.6, 0.105]], 0.007, { seg: 4 }); g.c(1);
}

function witch(g, mat) {
  plinth(g, 0.95, 0.4, 0.75, mat);
  g.in(0, 0.4, -0.02, 0, () => {
    g.m(mat);
    const z = robe(g, 1.25, { lean: 0.14, girth: 1.15, ph: 1 });
    // shawl over the shoulders
    g.surf(24, 6, (u, v) => { const a = lerp(-0.35, Math.PI + 0.35, u) + Math.PI, r = lerp(0.36, 0.1, v) * (1 + 0.05 * Math.sin(a * 9)); return [Math.cos(a) * r * 1.1, lerp(0.72, 1.27, v) + 0.05 * Math.sin(a * 5) * (1 - v), Math.sin(a) * r * 0.95 + z(lerp(0.6, 1, v)) - 0.04]; }, { facing: [0, 0.3, -1], twoSided: true });
    // head thrust forward
    g.rod([0, 1.2, 0.13], [0.02, 1.32, 0.2], 0.06, 0.05, 8);
    g.in(0.02, 1.4, 0.23, [-0.05, 0.2, 0.06], () => {
      head(g, { hook: 0.045, blind: -1, brow: 0.012, smile: -0.012 });
      for (const s of [-1, 1]) for (let i = 0; i < 3; i++) limb(g, [[s * 0.08, 0.06, 0.03 - i * 0.05], [s * 0.13, -0.08, 0.02 - i * 0.05], [s * (0.12 + i * 0.02), -0.3 - i * 0.04, 0.05 - i * 0.04]], 0.03, 0.012, 6);
      // crooked hat
      g.in(0, 0.1, -0.02, [-0.3, 0, -0.08], () => {
        g.surf(20, 3, (u, v) => { const a = u * TAU, r = lerp(0.1, 0.23, v); return [Math.cos(a) * r, -0.03 * v + 0.025 * Math.sin(a * 3) * v, Math.sin(a) * r]; }, { wrap: true, facing: [0, 1, 0], twoSided: true });
        limb(g, [[0, -0.01, 0], [0, 0.16, -0.01], [0.03, 0.3, -0.04], [0.1, 0.38, -0.1], [0.17, 0.36, -0.14]], 0.125, 0.012, 12);
        g.torus(0, 0.03, 0, 0.118, 0.014, 14, 4);
      });
    });
    // arms: one on a gnarled staff, one beckoning
    limb(g, [[0.24, 1.12, 0.1], [0.33, 0.9, 0.24], [0.34, 0.98, 0.42]], 0.075, 0.06);
    g.rod([0.335, 0.93, 0.3], [0.34, 0.96, 0.4], 0.07, 0.1, 10, false);
    g.ball(0.34, 0.99, 0.46, 0.045, 8);
    limb(g, [[0.36, 0, 0.4], [0.33, 0.5, 0.44], [0.345, 1.0, 0.47], [0.37, 1.4, 0.46], [0.33, 1.62, 0.44]], 0.026, 0.03, 7);
    g.ball(0.33, 1.65, 0.44, 0.055, 8, 1.2);
    limb(g, [[-0.24, 1.12, 0.1], [-0.32, 0.9, 0.28], [-0.14, 0.95, 0.42]], 0.075, 0.06);
    g.rod([-0.25, 0.92, 0.33], [-0.16, 0.945, 0.41], 0.07, 0.1, 10, false);
    g.ball(-0.1, 0.96, 0.45, 0.042, 8);
    // dark mouth under the hump
    g.m('void'); egg(g, 0, 1.02, -0.08, 0.2, 0.24, 0.16, 12);
  });
}
const HUMP = [0, 0.4 + 1.02, -0.02 - 0.08];
function hump(g, mat) {
  g.m(mat);
  g.surf(18, 10, (u, v) => { const a = lerp(-1.9, 1.9, u), b = lerp(0.04, 2.8, v), f = 1 + 0.04 * Math.sin(a * 8); return [Math.sin(a) * Math.sin(b) * 0.25 * f, Math.cos(b) * 0.29, -Math.cos(a) * Math.sin(b) * 0.23 * f]; }, { facing: [0, 0, -1], twoSided: true });
}

function gregory(g, mat) {
  plinth(g, 0.9, 0.55, 0.7, mat);
  g.in(0, 0.55, 0, 0, () => {
    g.m(mat);
    robe(g, 1.5, { lean: -0.03, girth: 1.08, ph: 2, belly: 0.1 });
    g.tube(curve(24, (t) => { const a = t * TAU, s = Math.sin(a); return [Math.cos(a) * 0.245, 0.84 - Math.max(0, s) * 0.05, s * 0.19 + Math.max(0, s) * 0.075]; }), 0.025, { seg: 5 });
    // cloak
    g.surf(20, 10, (u, v) => { const a = lerp(Math.PI * 0.95, Math.PI * 2.05, u), r = lerp(0.44, 0.27, v) * (1 + 0.06 * Math.sin(a * 10) * (1 - v * 0.6)); return [Math.cos(a) * r * 1.1, lerp(0.05, 1.42, v), Math.sin(a) * r * 0.85 - 0.03]; }, { facing: [0, 0, -1], twoSided: true });
    g.lathe([[0.3, 1.36], [0.27, 1.44], [0.12, 1.52], [0.07, 1.53]], { seg: 18, smooth: true });
    g.cyl(0, 1.48, 0, 0.06, 0.055, 0.12, 10);
    g.in(0, 1.68, 0.01, [-0.12, -0.3, -0.1], () => {
      head(g, { smile: 0.018, brow: 0.015 });
      for (const s of [-1, 1]) limb(g, [[0, -0.055, 0.125], [s * 0.05, -0.06, 0.115], [s * 0.09, -0.035, 0.1]], 0.014, 0.006, 5); // moustache
      limb(g, [[0, -0.11, 0.1], [0, -0.18, 0.12], [0.01, -0.25, 0.13]], 0.04, 0.008, 8);
      egg(g, 0, 0.05, -0.03, 0.112, 0.11, 0.115);
      // soft cap with a plume
      g.lathe([[0.11, 0.07], [0.17, 0.11], [0.16, 0.15], [0.08, 0.18], [0, 0.185]], { seg: 16, smooth: true, x: 0.02 });
      limb(g, [[0.1, 0.12, 0.05], [0.2, 0.25, 0], [0.24, 0.36, -0.12]], 0.03, 0.008, 6);
    });
    // hand on heart, the other flourished outward
    limb(g, [[-0.27, 1.36, 0], [-0.36, 1.08, 0.12], [-0.12, 1.2, 0.22]], 0.08, 0.065);
    egg(g, -0.06, 1.23, 0.215, 0.06, 0.045, 0.025, 8);
    limb(g, [[0.27, 1.36, 0], [0.42, 1.12, 0.08], [0.5, 1.2, 0.3]], 0.08, 0.065);
    g.rod([0.45, 1.15, 0.17], [0.495, 1.19, 0.28], 0.07, 0.11, 10, false);
    egg(g, 0.53, 1.23, 0.37, 0.05, 0.02, 0.07, 8);
    // chain of office
    g.m('bronze').c(0.8); g.tube(curve(10, (t) => { const a = lerp(-1.2, 1.2, t); return [Math.sin(a) * 0.17, 1.47 - Math.cos(a) * 0.2, 0.08 + Math.cos(a) * 0.13]; }), 0.014, { seg: 5 });
    g.in(0, 1.25, 0.215, [Math.PI / 2, 0, 0], () => g.cyl(0, 0, 0, 0.045, 0.045, 0.02, 12, 3)); g.c(1);
  });
}

function statueLeaf(P, mat, wall) {
  const isW = P.def.kind === 'witch', s = P.site.side, dist = s * 1.25, z = 0.5;
  const a = new Float32Array(16), b = new Float32Array(16), o = new Float32Array(16);
  return {
    key: 'sp|statue|' + P.def.kind + mat + wall, parts: isW ? 3 : 2, z, dist,
    motion(e, _, i) {
      // part 1: the slab of wall behind the figure sinks away
      if (i === 1) return m4.compose([0, -(P.spec.h + 0.05) * clamp((e - 0.35) / 0.65, 0, 1), -0.12 * clamp(e / 0.35, 0, 1)], 0, 1, o);
      const k = clamp((e - (isW ? 0.25 : 0)) / (isW ? 0.75 : 1), 0, 1);
      m4.compose([dist * k, 0, z + 0.1 * Math.sin(k * Math.PI)], s * 0.4 * k, 1, a);
      if (!i) return a;
      // the hump sinks into the back
      const q = clamp(e / 0.4, 0, 1);
      m4.compose([HUMP[0], HUMP[1] - 0.4 * q, HUMP[2] + 0.12 * q], 0, 1 - 0.45 * q, b);
      return m4.multiply(a, b, o);
    },
    build(g, spec, i) {
      if (i === 1) { const pts = spec.pts.map(([x, y]) => [x * 0.996, Math.max(0.005, y * 0.998)]); g.m(wall); g.fill(pts, -0.004, 1, (p) => [p[0] + P.G.u, p[1]]); g.prism(pts, -0.15, -0.008, { front: false }); if (P.plinth) g.m(P.plinth).mould(-spec.w / 2 + 0.005, spec.w / 2 - 0.005, 0, 'plinth', 0.08, 0.35, 0); }
      else if (i > 1) hump(g, mat);
      else if (isW) witch(g, mat); else gregory(g, mat);
    },
  };
}

function mirrorLeaf(spec, side) {
  const w = spec.w + 0.3, h = spec.h + 0.2, hw = w / 2;
  const outer = shift(opening('round', w, h - 0.08, 10), 0, 0.08), inner = shift(opening('round', w - 0.3, h - 0.45, 10), 0, 0.28);
  return {
    key: 'sp|mirror', motion: swing(side * hw, 1.75, 0.06),
    build(g) {
      g.m('oak_dark').prism(outer, 0, 0.05);
      g.m('mirror').c(0.85, 0.85, 0.8).fill(inner, 0.056); g.c(1);
      g.m('gold').c(0.62, 0.55, 0.45);
      g.band(inner, outer, 0.05, 0.09, { back: false });
      g.archMould(inner, 'archivoltS', 0.1, 0.05, 0.09);
      g.bmm(-hw, 0.08, 0.05, hw, 0.28, 0.12, 0.02);
      for (const s of [-1, 1]) { g.blk(s * (hw - 0.1), 0, 0.06, 0.16, 0.1, 0.16, 0.02); g.ball(s * (hw - 0.07), h - hw, 0.11, 0.06, 8); }
      // crest
      g.in(0, h - 0.02, 0.08, 0, () => { egg(g, 0, 0.05, 0, 0.16, 0.1, 0.05); for (const s of [-1, 1]) limb(g, [[s * 0.1, 0.02, 0], [s * 0.3, 0.06, 0], [s * 0.42, -0.06, 0]], 0.04, 0.015, 6); g.ball(0, 0.18, 0, 0.04, 8); });
      g.c(1);
      // a hairline crack
      g.m('black'); const cr = [[-0.2, 1.9], [-0.05, 1.6], [-0.1, 1.4], [0.12, 1.15]];
      for (let i = 1; i < cr.length; i++) { const p = cr[i - 1], q = cr[i]; g.face([p[0], p[1], 0.058], [q[0], q[1], 0.058], [q[0] + 0.006, q[1], 0.058], [p[0] + 0.006, p[1], 0.058], [0, 0, 1]); }
    },
  };
}

// ------------------------------------------------------------------ setup
export function setupPassages(K) {
  const W = K.W, L = K.L, out = (K.passages = []);
  for (const plan of W.plan.passages || []) {
    const def0 = DEFS[plan.id]; if (!def0) continue;
    const node = K.nav.getNode(plan.from); if (!node || !K.nav.getNode(plan.to)) continue;
    const S = partOf(L, plan.from, node.pos), cell = S && W.bySpace.get(S);
    // rooms dressed by another pack are theirs to furnish
    if (!cell || cell.def || S.hero || S.external || S.shape === 'round') continue;
    const def = { ...def0 };
    if (def.to) { def.go = `钻进密道，前往${def.to[0]} Take the passage to ${def.to[1]}`; def.found = ['一股凉风从密道里吹出来', 'A cool draught breathes out of the hidden way']; def.arrive = [`你钻出密道，来到${def.to[0]}`, `You emerge from the passage onto ${def.to[1]}`]; }
    const site = findSite(K, cell, def, [node.pos[0], node.pos[2]]);
    if (!site) { W.warn('no site for ' + plan.id); continue; }
    const statue = def.kind === 'witch' || def.kind === 'gregory';
    const mode = def.kind === 'mirror' ? 'cave' : site.depth >= 2.2 ? 'run' : site.depth >= 0.85 && site.run >= 1.4 ? 'turn' : 'shaft';
    const porch = mode === 'shaft' ? (site.depth < 0.75 ? clamp(0.9 - site.depth, 0.2, 0.4) : 0) : mode === 'cave' && site.depth < 0.7 ? 0.35 : 0;
    if (mode === 'run') site.depth = Math.min(site.depth, 3.6);
    const pts = opening(def.shape, def.w, def.h, 8, def.w * 0.5);
    const spec = { w: def.w, h: def.h, shape: def.shape, kind: 'secret', pts, leaf: true, plain: true };
    const link = { id: plan.id, kind: 'secret', secret: true, width: def.w, height: def.h, A: S, B: S, portals: [], tunnels: [] };
    const portal = addPortal(S, link, site.p, { exact: true, n: site.n, width: def.w, height: def.h, kind: 'secret' });
    const G0 = gateFrame(W, Object.assign(portal, { spec }));
    const P = { id: plan.id, plan, def, kind: def.kind, cell, room: S.room?.id || S.id, site, spec, mode, porch, depth: site.depth, G: G0, pos: gateAt(G0, porch), open: false, door: null };
    portal.recess = { draw: (g) => drawRecess(g, P) };
    out.push(P);

    const st = cell.style, trim = st.trim || 'trim', stoneMat = /stone|rubble|brick/.test(st.wall) ? st.wall : 'stone';
    const yaw = Math.atan2(site.n[0], site.n[1]);
    const box = (x, d, w, dep, h, on = true) => { const c = gateAt(G0, d, x, h / 2); return W.C.addBox(c, [w / 2, h / 2, dep / 2], { yaw, tag: 'int:passage', walkable: false, enabled: on }); };
    const reserve = (x, d, w, dep) => { const c = gateAt(G0, d, x); const b = { poly: G.rectPoly(G.makeFrame(c[0], c[2], yaw), -w / 2, -dep / 2, w / 2, dep / 2) }; S.blocks.push(b); cell.blocks0.push(b); };
    const hw = def.w / 2;

    if (!porch && st.plinth && !st.dado) P.plinth = st.trim;
    if (statue) {
      P.leaf = statueLeaf(P, def.kind === 'witch' ? 'trim' : 'trim_pale', stoneMat);
      P.colA = box(0, 0.5, 0.9, 0.75, 2); P.colB = box(P.leaf.dist, 0.5, 0.9, 0.75, 2, false);
      reserve(P.leaf.dist / 2, 0.5, 2.4, 1.0);
    } else if (def.kind === 'mirror') P.leaf = mirrorLeaf(spec, site.side);
    else if (def.kind === 'tapestry') P.leaf = tapestryLeaf(spec, { over: 0.5, z: 0.12, side: site.side, tint: def.tint });
    else if (def.kind === 'stone') P.leaf = stoneLeaf(spec, { mat: stoneMat, tint: st.tint, trim, uv: [G0.u, 0], side: site.side, mark: 'p', plinth: !porch && st.plinth && !st.dado ? st.trim : null });
    else P.leaf = panelLeaf(spec, { side: site.side, motion: slideX(site.side * def.w * 0.97, 0.14) });

    if (porch) {
      for (const s of [-1, 1]) box(s * (hw + 0.16), porch / 2, 0.32, porch, def.h + 0.3);
      reserve(0, porch / 2, def.w + 0.7, porch);
    }
    K.dress(cell, (g, fx) => {
      g.onWall(G0.p[0], G0.y, G0.p[1], G0.n[0], G0.n[1], () => {
        if (porch) { // projecting breast of masonry
          const X = hw + 0.32, T = def.h + 0.35;
          g.m(stoneMat).c(st.tint || [1, 1, 1]); g.wallHole(-X, X, 0, T, pts, porch);
          for (const s of [-1, 1]) g.face([s * X, 0, 0], [s * X, 0, porch], [s * X, T, porch], [s * X, T, 0], [s, 0, 0]);
          g.c(1).m(trim); g.bmm(-X - 0.06, T, 0, X + 0.06, T + 0.12, porch + 0.06, 0.025); g.bmm(-X - 0.02, T - 0.08, 0, X + 0.02, T, porch + 0.025, 0.015);
          for (const s of [-1, 1]) g.bmm(s * (hw + 0.02), 0, 0, s * (X + 0.04), 0.3, porch + 0.04, 0.02, { skip: 'y' });
        }
        if (statue || def.kind === 'stone') { if (!porch) plinthFill(g, st, hw); } else if (def.kind === 'tapestry') g.in(0, 0, porch, 0, () => tapestryRod(g, def.w + 0.5, def.h + 0.15, 0.12));
        else if (def.kind === 'panel') { g.m('oak_dark'); for (const s of [-1, 1]) g.bmm(s * hw, 0, porch, s * (hw + 0.1), def.h, porch + 0.09, 0.01, { skip: 'y' }); g.bmm(-hw - 0.14, def.h, porch, hw + 0.14, def.h + 0.12, porch + 0.12, 0.012); g.mould(-hw - 0.18, hw + 0.18, def.h + 0.12, 'cornice', 0.16, 0.16, porch); }
      });
      if (fx && porch) { const c = gateAt(G0, porch / 2); fx.shadow(c[0], G0.y, c[2], def.w + 0.8, porch + 0.2, 0.45, 0.3, yaw); }
    });

    P.set = (open, instant) => {
      if (P.door) W.doors.set(P.door, open, instant ? 'instant' : 'force');
      else apply(P, open);
    };
    P.travel = () => travel(K, P);
  }
  K.inits.push(() => { for (const P of out) realise(K, P); });
  return out;
}

function apply(P, open) {
  P.open = open;
  if (P.colA) { P.colA.enabled = !open; P.colB.enabled = open; }
  if (P.lamp) P.lamp.on = open ? 1 : 0;
  if (P.motes) P.motes.set(open ? 0.7 : 0);
}

function travel(K, P) {
  if (P.plan.blocked) { K.toast('碎石堵死了去路，纹丝不动', 'Fallen rock chokes the way. Nothing moves'); K.sound('knock', P.pos, 0.6); K.burst('dust', gateAt(P.G, P.porch, 0, 1.2)); return false; }
  const gp = K.ctx?.services.get('gameplay');
  if (!gp?.teleport) return false;
  K.sound('whoosh', P.pos, 0.7);
  const ok = gp.teleport(P.plan.to, { fade: true });
  if (ok === false) return false;
  K.ctx.events.emit('passage:used', { id: P.id, from: P.plan.from, to: P.plan.to });
  P.leave = 0.6;
  K.toast(P.def.arrive[0], P.def.arrive[1], 4);
  return true;
}

function realise(K, P) {
  const { def, G: G0, porch } = P, statue = !!P.colA, W = K.W;
  const off = statue ? 0 : def.kind === 'mirror' ? 0.02 : def.kind === 'panel' ? 0.06 : def.kind === 'stone' ? -0.004 : 0;
  P.lamp = K.light(P.cell, gateAt(G0, porch - Math.min(0.5, (P.depth + porch) * 0.5), 0, 1.5), { color: def.glow || AMBER, i: P.mode === 'cave' ? 1.5 : P.mode === 'run' ? 2.2 : 1.2, r: 4, on: 0, flicker: 0.12 });
  if (def.chute) P.motes = K.sprite('sparkle', P.cell, gateAt(G0, porch - 0.4, 0, 0.5), 0.4, 0.8, { color: def.glow, i: 0.6 });
  const d = (P.door = W.doors.add({
    id: P.id, pos: gateAt(G0, porch + off), dir: G0.n, spec: P.spec, style: 'secret', leaf: P.leaf, cell: P.cell, room: P.room, secret: true, hardLock: true,
    prompt: def.open, tags: ['passage', P.id], autoClose: 20, speed: statue ? 0.45 : 0.7, sound: statue ? 'stair_grind' : def.kind === 'tapestry' ? 'whoosh' : undefined,
    onChange: (open) => { apply(P, open); if (open && K.near(P.pos, 6) && !K.ctx.isCapture) K.toast(def.found[0], def.found[1]); },
    canClose: (c) => { if (c.source && c.source !== 'player') return true; if (d.t < 0.5) return false; travel(K, P); return false; },
  }));
  if (d.item) {
    d.item.prompt = () => (d.open ? def.go : def.open);
    if (statue) d.item.position = gateAt(G0, 0.7, 0, 1.3);
  }
  K.ticks.push((dt) => { if (P.leave > 0 && (P.leave -= dt) <= 0) W.doors.set(d, false, 'instant'); });
}
